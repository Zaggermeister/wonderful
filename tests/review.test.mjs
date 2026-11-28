import test from 'node:test';
import assert from 'node:assert/strict';
import { FIELDS, DOCUMENTS } from '../src/review/data.mjs';
import { createState, updateField, resolveConflict, confirmField, unconfirmField, validateField, reviewProgress, approve, reopen, exportReview, restoreState, serializeState } from '../src/review/model.mjs';

function readyReview() {
  let state = resolveConflict(createState(), 'amount', 'amended', 'Clause 2 replaces clause 2.2 from 1 July 2026.');
  state = updateField(state, 'margin', { value: '2.50', note: 'Corrected against clause 8.1.' });
  state = updateField(state, 'frequency', { value: 'Quarterly' });
  for (const field of FIELDS) state = confirmField(state, field.id);
  return state;
}

test('fresh review has twelve unconfirmed fields, four documents and three exceptions', () => {
  const state = createState();
  assert.equal(FIELDS.length, 12);
  assert.equal(DOCUMENTS.length, 4);
  assert.equal(FIELDS.filter(field => field.issue).length, 3);
  assert.deepEqual(reviewProgress(state), { confirmed: 0, total: 12, outstanding: FIELDS, canApprove: false });
  assert.throws(() => approve(state), /Confirm every required field/);
});

test('every seeded citation resolves to a real page and paragraph', () => {
  for (const field of FIELDS) for (const source of field.sources) {
    const doc = DOCUMENTS.find(doc => doc.id === source.document);
    assert.ok(doc?.pages.find(page => page.number === source.page)?.paragraphs.some(paragraph => paragraph.id === source.paragraph), `${field.id} citation must exist`);
  }
});

test('a missing field cannot be confirmed and can be completed with scheduled frequency', () => {
  let state = createState();
  assert.throws(() => confirmField(state, 'frequency'), /Enter a value/);
  state = updateField(state, 'frequency', { value: 'Quarterly' });
  state = confirmField(state, 'frequency');
  assert.equal(state.fields.frequency.confirmed, true);
  assert.equal(exportReview(state).fields.find(field => field.id === 'frequency').source.document, 'schedule');
});

test('conflict requires an explicit decision and reviewer reason', () => {
  let state = createState();
  assert.throws(() => confirmField(state, 'amount'), /Resolve the conflicting/);
  state = resolveConflict(state, 'amount', 'amended', '');
  assert.throws(() => confirmField(state, 'amount'), /Record a reason/);
  state = updateField(state, 'amount', { note: 'Effective-date clause explicitly supersedes original.' });
  state = confirmField(state, 'amount');
  assert.equal(state.fields.amount.value, '300000000');
  assert.equal(state.fields.amount.sourceIndex, 1);
  assert.equal(state.fields.amount.confirmed, true);
});

test('changing a conflict value or citation away from its decision blocks confirmation', () => {
  const state = resolveConflict(createState(), 'amount', 'amended', 'Use effective replacement clause.');
  assert.match(validateField(updateField(state, 'amount', { sourceIndex: 0 }), 'amount'), /matching source/);
  assert.match(validateField(updateField(state, 'amount', { value: '310000000' }), 'amount'), /300,000,000/);
});

test('reviewer can retain original only with explicit reason and corresponding evidence', () => {
  let state = resolveConflict(createState(), 'amount', 'original', 'Review scope is original commitment; escalated amendment separately.');
  state = confirmField(state, 'amount');
  assert.equal(state.fields.amount.sourceIndex, 0);
  assert.equal(state.fields.amount.value, '250000000');
});

test('correction retains extraction and note, and clears prior confirmation', () => {
  let state = confirmField(createState(), 'margin');
  const previous = state;
  state = updateField(state, 'margin', { value: '2.50', note: 'Source says 2.50, not 2.75.' });
  assert.equal(state.fields.margin.confirmed, false);
  assert.equal(previous.fields.margin.value, '2.75', 'Updates do not mutate prior state');
  state = confirmField(state, 'margin');
  const exported = exportReview(state).fields.find(field => field.id === 'margin');
  assert.equal(exported.originalExtraction, '2.75');
  assert.equal(exported.value, '2.50');
  assert.equal(exported.reviewerNote, 'Source says 2.50, not 2.75.');
});

test('changing evidence or reviewer note clears a prior confirmation', () => {
  const state = confirmField(createState(), 'borrower');
  assert.equal(updateField(state, 'borrower', { sourceIndex: 1 }).fields.borrower.confirmed, false);
  assert.equal(updateField(state, 'borrower', { note: 'Checked certificate' }).fields.borrower.confirmed, false);
  assert.equal(updateField(state, 'borrower', { value: state.fields.borrower.value }).fields.borrower.confirmed, true, 'No-op edits preserve confirmation');
});

test('numeric, date, currency and frequency validation reject invalid values', () => {
  for (const [fieldId, values] of [
    ['amount', ['0', '-5', '1e7', 'NaN', '250,000,000', '1.234', '9'.repeat(400)]],
    ['margin', ['0', '-1', '101', '2,5', 'Infinity', '2.12345']],
    ['signingDate', ['2026-02-30', '2026-13-01', '2026-6-1', 'garbage']],
    ['currency', ['rand', 'za', 'ZA', 'ZARR']], ['frequency', ['Every so often']],
  ]) for (const value of values) assert.ok(validateField(updateField(createState(), fieldId, { value }), fieldId), `${fieldId} should reject ${value}`);
});

test('changing agreement date invalidates dependent confirmations and enforces chronology', () => {
  let state = readyReview();
  state = updateField(state, 'signingDate', { value: '2032-01-01' });
  assert.equal(state.fields.maturity.confirmed, false);
  assert.equal(state.fields.effectiveDate.confirmed, false);
  assert.match(validateField(state, 'maturity'), /after the agreement/);
  assert.match(validateField(state, 'effectiveDate'), /must not precede/);
  assert.equal(reviewProgress(state).canApprove, false);
});

test('approval requires every field, captures an independent locked snapshot and blocks edits', () => {
  let state = readyReview();
  assert.equal(reviewProgress(state).canApprove, true);
  state = approve(state);
  assert.equal(state.status, 'approved');
  assert.notEqual(state.approval.fields, state.fields);
  assert.equal(exportReview(state).approval.reviewer, 'Alex Morgan');
  assert.throws(() => updateField(state, 'margin', { value: '3' }), /Reopen/);
  assert.throws(() => confirmField(state, 'margin'), /Reopen/);
  assert.throws(() => approve(state), /Confirm every required/);
});

test('draft and approved data survive local persistence round trip', () => {
  for (const state of [readyReview(), approve(readyReview())]) assert.deepEqual(restoreState(serializeState(state)), state);
});

test('invalid and corrupt persisted state cannot produce an approved review', () => {
  assert.equal(restoreState('not json'), null);
  assert.equal(restoreState('{}'), null);
  const changedAmount = approve(readyReview()); changedAmount.fields.amount.value = '1';
  assert.equal(restoreState(serializeState(changedAmount)), null, 'Snapshot must match current values');
  const invalid = approve(readyReview()); invalid.fields.margin.value = 'NaN'; invalid.approval.fields.margin.value = 'NaN';
  assert.equal(restoreState(serializeState(invalid)), null, 'Matching snapshots still require valid fields');
  const incomplete = approve(readyReview()); incomplete.fields.borrower.confirmed = false; incomplete.approval.fields.borrower.confirmed = false;
  assert.equal(restoreState(serializeState(incomplete)), null);
  const wrongSource = createState(); wrongSource.fields.amount.sourceIndex = 999;
  assert.equal(restoreState(serializeState(wrongSource)), null);
  const brokenActivity = createState(); brokenActivity.activity.push(null);
  assert.equal(restoreState(serializeState(brokenActivity)), null);
  const brokenTimestamp = approve(readyReview()); brokenTimestamp.approval.at = 'not-a-date';
  assert.equal(restoreState(serializeState(brokenTimestamp)), null);
});

test('reopening retains values and history but clears approval and all confirmations', () => {
  const approved = approve(readyReview());
  let state = reopen(approved);
  assert.equal(state.status, 'draft');
  assert.equal(state.approval, null);
  assert.equal(state.fields.margin.value, '2.50');
  assert.equal(state.fields.amount.resolution, 'amended');
  assert.equal(reviewProgress(state).confirmed, 0);
  assert.equal(state.activity[0].action, 'reopened');
  assert.equal(exportReview(state).approval, null);
  assert.equal(approved.status, 'approved');
  for (const field of FIELDS) state = confirmField(state, field.id);
  assert.equal(approve(state).status, 'approved');
});

test('export identifies drafts clearly and contains typed provenance for every field', () => {
  const output = exportReview(createState());
  assert.equal(output.status, 'draft');
  assert.equal(output.approval, null);
  assert.equal(output.prototype, true);
  assert.equal(output.fields.length, 12);
  assert.equal(output.fields.filter(field => field.reviewed).length, 0);
  for (const field of output.fields) assert.ok(field.source.document && field.source.page && field.source.paragraph);
});

test('reset creates independent original data after an approved review', () => {
  const oldState = approve(readyReview());
  const fresh = createState();
  assert.equal(fresh.fields.margin.value, '2.75');
  assert.equal(fresh.fields.frequency.value, '');
  assert.equal(fresh.fields.amount.resolution, '');
  assert.equal(fresh.activity.length, 0);
  assert.equal(fresh.approval, null);
  assert.equal(oldState.fields.margin.value, '2.50');
});

test('undoing an acceptance returns the term to pending without changing its value', () => {
  let state = confirmField(createState(), 'lender');
  assert.equal(reviewProgress(state).confirmed, 1);
  state = unconfirmField(state, 'lender');
  assert.equal(state.fields.lender.confirmed, false);
  assert.equal(state.fields.lender.value, 'Aurora Bank Limited');
  assert.throws(() => unconfirmField(approve(readyReview()), 'lender'), /Reopen/);
});
