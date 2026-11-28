import { FIELDS } from './data.mjs';

export const fieldById = id => FIELDS.find(field => field.id === id);

export const firstFlaggedId = () => FIELDS.find(field => field.issue)?.id ?? FIELDS[0].id;

export const isOpenFlag = (review, field) => Boolean(field.issue) && !review.fields[field.id].confirmed;

export function isCleanPending(review, field) {
  const item = review.fields[field.id];
  return !field.issue && !item.confirmed && item.value === field.initial;
}

export const nextOpenFlag = review => FIELDS.find(field => isOpenFlag(review, field));

export const changedFields = review => FIELDS.filter(field => review.fields[field.id].value !== field.initial);

// While a conflict editor is open, highlight the option being considered,
// not the source that was previously saved.
export function highlightFor(review, fieldId, draft) {
  const field = fieldById(fieldId);
  if (!field) return null;
  const option = draft?.fieldId === fieldId && field.options?.find(candidate => candidate.key === draft.resolution);
  return field.sources[option ? option.sourceIndex : review.fields[fieldId].sourceIndex] ?? field.sources[0];
}
