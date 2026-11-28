import test from 'node:test';
import assert from 'node:assert/strict';
import { FIELDS } from '../src/review/data.mjs';
import { createState, confirmField, resolveConflict, updateField } from '../src/review/model.mjs';
import { changedFields, highlightFor, isCleanPending, isOpenFlag, nextOpenFlag } from '../src/review/selectors.js';

const amount = FIELDS.find(field => field.id === 'amount');

test('highlight follows the conflict option being considered, then the chosen source', () => {
  const state = createState();
  assert.equal(highlightFor(state, 'amount', null).document, 'agreement');
  assert.equal(highlightFor(state, 'amount', { fieldId: 'amount', resolution: 'amended' }).document, 'amendment');
  const resolved = resolveConflict(state, 'amount', 'amended', 'Amendment replaces 2.2');
  assert.equal(highlightFor(resolved, 'amount', null).document, 'amendment');
});

test('flags stay open until accepted, and the next one is found in order', () => {
  let state = createState();
  assert.equal(isOpenFlag(state, amount), true);
  assert.equal(nextOpenFlag(state).id, 'amount');
  state = confirmField(resolveConflict(state, 'amount', 'original', 'Original applies'), 'amount');
  assert.equal(isOpenFlag(state, amount), false);
  assert.equal(nextOpenFlag(state).id, 'margin');
});

test('only unflagged, unedited, unaccepted terms count for bulk accept', () => {
  let state = createState();
  assert.equal(FIELDS.filter(field => isCleanPending(state, field)).length, 9);
  state = confirmField(state, 'lender');
  state = updateField(state, 'borrower', { value: 'Northstar Renewables (Pty) Limited' });
  assert.equal(FIELDS.filter(field => isCleanPending(state, field)).length, 7);
  assert.deepEqual(changedFields(state).map(field => field.id), ['borrower']);
});
