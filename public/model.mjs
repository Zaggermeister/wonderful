import { DEAL, FIELDS } from './data.mjs';

export const STORAGE_KEY = 'aurora-review-za-v1';
export function createState() {
  return { version: 1, dealId: DEAL.id, status: 'draft', fields: Object.fromEntries(FIELDS.map(field => [field.id, { value: field.initial, sourceIndex: 0, confirmed: false, resolution: '', note: '' }])), activity: [], approval: null };
}
const clone = value => JSON.parse(JSON.stringify(value));
function log(state, action, fieldId, detail = '') {
  if (action === 'updated' && state.activity[0]?.action === action && state.activity[0]?.fieldId === fieldId) state.activity.shift();
  state.activity.unshift({ action, fieldId, detail, at: new Date().toISOString() });
  state.activity = state.activity.slice(0, 100);
}
function editable(state) {
  if (state.status === 'approved') throw new Error('Reopen this review before making changes.');
}
export function validateField(state, fieldId) {
  const field = FIELDS.find(item => item.id === fieldId);
  const item = state.fields[fieldId];
  if (!field || !item) return 'Unknown field.';
  if (!item.value.trim()) return 'Enter a value supported by the source document.';
  if (field.type === 'currency' && item.value !== 'ZAR') return 'This fictional facility is denominated in ZAR. Verify the currency in clause 2.1.';
  if (field.type === 'money' && (!/^\d+(\.\d{1,2})?$/.test(item.value) || !Number.isFinite(Number(item.value)) || Number(item.value) <= 0)) return 'Enter a positive amount with up to two decimal places.';
  if (field.type === 'percent' && (!/^\d+(\.\d{1,4})?$/.test(item.value) || Number(item.value) <= 0 || Number(item.value) > 100)) return 'Enter a margin greater than 0 and no more than 100.';
  if (field.type === 'date' && (!/^\d{4}-\d{2}-\d{2}$/.test(item.value) || Number.isNaN(Date.parse(item.value)) || new Date(item.value).toISOString().slice(0, 10) !== item.value)) return 'Enter a valid date.';
  if (field.type === 'frequency' && !['Monthly', 'Quarterly', 'Semi-annually', 'Annually'].includes(item.value)) return 'Select a payment frequency.';
  if (!Number.isInteger(item.sourceIndex) || !field.sources[item.sourceIndex]) return 'Select supporting evidence.';
  if (field.issue === 'conflict') {
    if (!['amended', 'original'].includes(item.resolution)) return 'Resolve the conflicting amounts before confirming.';
    if (item.resolution === 'amended' && (item.value !== field.amendment || item.sourceIndex !== 1)) return 'The amendment decision must use ZAR 300,000,000 and the amendment source.';
    if (item.resolution === 'original' && (item.value !== field.initial || item.sourceIndex !== 0)) return 'The original decision must use ZAR 250,000,000 and the original source.';
    if (!item.note.trim()) return 'Record a reason for your conflict decision.';
  }
  if (fieldId === 'maturity' && item.value <= state.fields.signingDate.value) return 'Maturity must fall after the agreement date.';
  if (fieldId === 'effectiveDate' && item.value < state.fields.signingDate.value) return 'The amendment effective date must not precede the agreement date.';
  return '';
}
export function updateField(state, fieldId, patch) {
  editable(state);
  const next = clone(state);
  const current = next.fields[fieldId];
  if (!current) throw new Error('Unknown field.');
  const allowed = Object.fromEntries(Object.entries(patch).filter(([key]) => ['value', 'sourceIndex', 'resolution', 'note'].includes(key)));
  if (Object.entries(allowed).every(([key, value]) => current[key] === value)) return next;
  Object.assign(current, allowed, { confirmed: false });
  if (fieldId === 'signingDate') {
    next.fields.maturity.confirmed = false;
    next.fields.effectiveDate.confirmed = false;
  }
  log(next, 'updated', fieldId, current.value);
  return next;
}
export function resolveConflict(state, decision, note) {
  const field = FIELDS.find(item => item.id === 'amount');
  return updateField(state, 'amount', { resolution: decision, value: decision === 'amended' ? field.amendment : field.initial, sourceIndex: decision === 'amended' ? 1 : 0, note });
}
export function confirmField(state, fieldId) {
  editable(state);
  const error = validateField(state, fieldId);
  if (error) throw new Error(error);
  const next = clone(state);
  if (!next.fields[fieldId].confirmed) log(next, 'confirmed', fieldId, next.fields[fieldId].value);
  next.fields[fieldId].confirmed = true;
  return next;
}
export function unconfirmField(state, fieldId) {
  editable(state);
  const next = clone(state);
  if (!next.fields[fieldId]) throw new Error('Unknown field.');
  next.fields[fieldId].confirmed = false;
  return next;
}
export function reviewProgress(state) {
  const confirmed = FIELDS.filter(field => state.fields[field.id].confirmed && !validateField(state, field.id)).length;
  const outstanding = FIELDS.filter(field => !state.fields[field.id].confirmed || validateField(state, field.id));
  return { confirmed, total: FIELDS.length, outstanding, canApprove: confirmed === FIELDS.length && state.status === 'draft' };
}
export function approve(state) {
  if (!reviewProgress(state).canApprove) throw new Error('Confirm every required field before approval.');
  const next = clone(state);
  const at = new Date().toISOString();
  next.status = 'approved';
  next.approval = { at, reviewer: DEAL.reviewer, fields: clone(next.fields) };
  log(next, 'approved', null, 'Approved snapshot locked');
  return next;
}
export function reopen(state) {
  if (state.status !== 'approved') return clone(state);
  const next = clone(state);
  next.status = 'draft';
  next.approval = null;
  for (const field of Object.values(next.fields)) field.confirmed = false;
  log(next, 'reopened', null, 'All fields require confirmation for a new approval');
  return next;
}
export function exportReview(state) {
  const fields = state.status === 'approved' ? state.approval.fields : state.fields;
  return {
    schemaVersion: 1, dealId: DEAL.id, dealName: DEAL.name, status: state.status,
    exportedAt: new Date().toISOString(), prototype: true,
    approval: state.approval ? { at: state.approval.at, reviewer: state.approval.reviewer } : null,
    fields: FIELDS.map(field => ({ id: field.id, label: field.label, value: fields[field.id].value, reviewed: fields[field.id].confirmed, source: field.sources[fields[field.id].sourceIndex], originalExtraction: field.initial, resolution: fields[field.id].resolution || null, reviewerNote: fields[field.id].note || null })),
    activity: clone(state.activity),
  };
}
export function serializeState(state) { return JSON.stringify(state); }
export function restoreState(raw) {
  try {
    const state = JSON.parse(raw);
    if (state.version !== 1 || state.dealId !== DEAL.id || !['draft', 'approved'].includes(state.status) || !Array.isArray(state.activity)) return null;
    if (state.activity.some(event => !event || !['updated', 'confirmed', 'approved', 'reopened'].includes(event.action) || typeof event.detail !== 'string' || typeof event.at !== 'string' || Number.isNaN(Date.parse(event.at)) || (event.fieldId !== null && !FIELDS.some(field => field.id === event.fieldId)))) return null;
    if (!FIELDS.every(field => {
      const item = state.fields?.[field.id];
      return item && typeof item.value === 'string' && typeof item.note === 'string' && typeof item.confirmed === 'boolean' && typeof item.resolution === 'string' && Number.isInteger(item.sourceIndex) && Boolean(field.sources[item.sourceIndex]);
    })) return null;
    if (state.status === 'approved' && (typeof state.approval?.at !== 'string' || Number.isNaN(Date.parse(state.approval.at)) || state.approval.reviewer !== DEAL.reviewer || JSON.stringify(state.approval.fields) !== JSON.stringify(state.fields) || FIELDS.some(field => !state.fields[field.id].confirmed || validateField(state, field.id)))) return null;
    if (state.status === 'draft') state.approval = null;
    return state;
  } catch { return null; }
}
