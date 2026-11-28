import { DEAL, FIELDS, FREQUENCIES } from './data.mjs';

// Bump this whenever the saved state's shape changes, so old drafts are ignored.
export const STORAGE_KEY = 'aurora-review-za-v1';

const EDITABLE_KEYS = ['value', 'sourceIndex', 'resolution', 'note'];
const EVENT_ACTIONS = ['updated', 'confirmed', 'approved', 'reopened'];
const MAX_EVENTS = 100;

const clone = value => structuredClone(value);
const fieldById = id => FIELDS.find(field => field.id === id);

export function createState() {
  const fields = {};
  for (const field of FIELDS) {
    fields[field.id] = { value: field.initial, sourceIndex: 0, confirmed: false, resolution: '', note: '' };
  }
  return { version: 1, dealId: DEAL.id, status: 'draft', fields, activity: [], approval: null };
}

function assertEditable(state) {
  if (state.status === 'approved') throw new Error('Reopen this review before making changes.');
}

function record(state, action, fieldId, detail = '') {
  const last = state.activity[0];
  // Typing in one field shouldn't flood the history, so repeat edits replace the last event.
  if (action === 'updated' && last?.action === 'updated' && last.fieldId === fieldId) state.activity.shift();
  state.activity.unshift({ action, fieldId, detail, at: new Date().toISOString() });
  state.activity.length = Math.min(state.activity.length, MAX_EVENTS);
}

const isIsoDate = value =>
  /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value)) &&
  new Date(value).toISOString().slice(0, 10) === value;

const isDecimal = (value, places) =>
  new RegExp(`^\\d+(\\.\\d{1,${places}})?$`).test(value) && Number.isFinite(Number(value));

const TYPE_CHECKS = {
  text: () => '',
  money: value => isDecimal(value, 2) && Number(value) > 0
    ? '' : 'Enter a positive amount with up to two decimal places.',
  percent: value => isDecimal(value, 4) && Number(value) > 0 && Number(value) <= 100
    ? '' : 'Enter a rate greater than 0 and no more than 100.',
  date: value => isIsoDate(value) ? '' : 'Enter a valid date.',
  currency: value => /^[A-Z]{3}$/.test(value) ? '' : 'Enter a three-letter ISO currency code, e.g. ZAR.',
  frequency: value => FREQUENCIES.includes(value) ? '' : 'Select a payment frequency.',
};

function checkConflict(field, item) {
  const option = field.options.find(candidate => candidate.key === item.resolution);
  if (!option) return 'Resolve the conflicting values before confirming.';
  if (item.value !== option.value || item.sourceIndex !== option.sourceIndex) {
    return `This choice must use ${Number(option.value).toLocaleString('en-GB')} and its matching source.`;
  }
  if (!item.note.trim()) return 'Record a reason for your conflict decision.';
  return '';
}

function checkDateOrder(state, field, item) {
  if (field.after) {
    const other = fieldById(field.after);
    if (item.value <= state.fields[other.id].value) return `${field.label} must fall after the ${other.label.toLowerCase()}.`;
  }
  if (field.notBefore) {
    const other = fieldById(field.notBefore);
    if (item.value < state.fields[other.id].value) return `${field.label} must not precede the ${other.label.toLowerCase()}.`;
  }
  return '';
}

export function validateField(state, fieldId) {
  const field = fieldById(fieldId);
  const item = state.fields[fieldId];
  if (!field || !item) return 'Unknown field.';
  if (!item.value.trim()) return 'Enter a value supported by the source document.';
  if (!Number.isInteger(item.sourceIndex) || !field.sources[item.sourceIndex]) return 'Select supporting evidence.';

  return TYPE_CHECKS[field.type](item.value)
    || (field.issue === 'conflict' ? checkConflict(field, item) : '')
    || checkDateOrder(state, field, item);
}

// Changing the agreement date can make maturity or the effective date invalid,
// so their acceptance is cleared too.
const dependentsOf = fieldId => FIELDS.filter(field => field.after === fieldId || field.notBefore === fieldId);

export function updateField(state, fieldId, patch) {
  assertEditable(state);
  const next = clone(state);
  const item = next.fields[fieldId];
  if (!item) throw new Error('Unknown field.');

  const changes = Object.fromEntries(Object.entries(patch).filter(([key]) => EDITABLE_KEYS.includes(key)));
  if (Object.entries(changes).every(([key, value]) => item[key] === value)) return next;

  Object.assign(item, changes, { confirmed: false });
  for (const dependent of dependentsOf(fieldId)) next.fields[dependent.id].confirmed = false;
  record(next, 'updated', fieldId, item.value);
  return next;
}

export function resolveConflict(state, fieldId, optionKey, note) {
  const option = fieldById(fieldId)?.options?.find(candidate => candidate.key === optionKey);
  if (!option) throw new Error('Choose one of the conflicting values.');
  return updateField(state, fieldId, { resolution: option.key, value: option.value, sourceIndex: option.sourceIndex, note });
}

export function confirmField(state, fieldId) {
  assertEditable(state);
  const error = validateField(state, fieldId);
  if (error) throw new Error(error);

  const next = clone(state);
  if (!next.fields[fieldId].confirmed) record(next, 'confirmed', fieldId, next.fields[fieldId].value);
  next.fields[fieldId].confirmed = true;
  return next;
}

export function unconfirmField(state, fieldId) {
  assertEditable(state);
  const next = clone(state);
  if (!next.fields[fieldId]) throw new Error('Unknown field.');
  next.fields[fieldId].confirmed = false;
  return next;
}

export function reviewProgress(state) {
  const isDone = field => state.fields[field.id].confirmed && !validateField(state, field.id);
  const outstanding = FIELDS.filter(field => !isDone(field));
  const confirmed = FIELDS.length - outstanding.length;
  return { confirmed, total: FIELDS.length, outstanding, canApprove: outstanding.length === 0 && state.status === 'draft' };
}

export function approve(state) {
  if (!reviewProgress(state).canApprove) throw new Error('Confirm every required field before approval.');
  const next = clone(state);
  next.status = 'approved';
  next.approval = { at: new Date().toISOString(), reviewer: DEAL.reviewer, fields: clone(next.fields) };
  record(next, 'approved', null, 'Approved snapshot locked');
  return next;
}

export function reopen(state) {
  const next = clone(state);
  if (state.status !== 'approved') return next;
  next.status = 'draft';
  next.approval = null;
  for (const item of Object.values(next.fields)) item.confirmed = false;
  record(next, 'reopened', null, 'All fields require confirmation for a new approval');
  return next;
}

export function exportReview(state) {
  const fields = state.status === 'approved' ? state.approval.fields : state.fields;
  return {
    schemaVersion: 1,
    dealId: DEAL.id,
    dealName: DEAL.name,
    status: state.status,
    exportedAt: new Date().toISOString(),
    prototype: true,
    approval: state.approval ? { at: state.approval.at, reviewer: state.approval.reviewer } : null,
    fields: FIELDS.map(field => {
      const item = fields[field.id];
      return {
        id: field.id,
        label: field.label,
        value: item.value,
        reviewed: item.confirmed,
        source: field.sources[item.sourceIndex],
        originalExtraction: field.initial,
        resolution: item.resolution || null,
        reviewerNote: item.note || null,
      };
    }),
    activity: clone(state.activity),
  };
}

export const serializeState = state => JSON.stringify(state);

const isTimestamp = value => typeof value === 'string' && !Number.isNaN(Date.parse(value));

const isValidEvent = event =>
  event && EVENT_ACTIONS.includes(event.action) && typeof event.detail === 'string' && isTimestamp(event.at) &&
  (event.fieldId === null || Boolean(fieldById(event.fieldId)));

const isValidItem = (field, item) =>
  item && typeof item.value === 'string' && typeof item.note === 'string' &&
  typeof item.confirmed === 'boolean' && typeof item.resolution === 'string' &&
  Number.isInteger(item.sourceIndex) && Boolean(field.sources[item.sourceIndex]);

// A saved "approved" review is only trusted if the snapshot still matches and every
// field is still valid, so editing localStorage can't fake an approval.
const isValidApproval = state =>
  isTimestamp(state.approval?.at) &&
  state.approval.reviewer === DEAL.reviewer &&
  JSON.stringify(state.approval.fields) === JSON.stringify(state.fields) &&
  FIELDS.every(field => state.fields[field.id].confirmed && !validateField(state, field.id));

export function restoreState(raw) {
  let state;
  try { state = JSON.parse(raw); } catch { return null; }

  if (state?.version !== 1 || state.dealId !== DEAL.id) return null;
  if (!['draft', 'approved'].includes(state.status)) return null;
  if (!Array.isArray(state.activity) || !state.activity.every(isValidEvent)) return null;
  if (!FIELDS.every(field => isValidItem(field, state.fields?.[field.id]))) return null;
  if (state.status === 'approved' && !isValidApproval(state)) return null;
  if (state.status === 'draft') state.approval = null;
  return state;
}
