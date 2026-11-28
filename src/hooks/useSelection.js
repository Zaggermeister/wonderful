import { useState } from 'react';
import { FIELDS } from '../review/data.mjs';
import { fieldById, firstFlaggedId, highlightFor } from '../review/selectors.js';

export default function useSelection(review) {
  const [selected, setSelected] = useState(firstFlaggedId);
  const [draft, setDraft] = useState(null);
  const [focusSource, setFocusSource] = useState(null);
  const [activeDoc, setActiveDoc] = useState(() => highlightFor(review, firstFlaggedId(), null).document);
  // Counters, not booleans: bumping one tells DocumentPane / TermRow to scroll into view.
  // Clicking a clause in the document selects its term without scrolling the document.
  const [revealTick, setRevealTick] = useState(1);
  const [rowRevealTick, setRowRevealTick] = useState(0);

  const reveal = () => setRevealTick(tick => tick + 1);

  // `review` is passed when the caller has just computed a new state that React hasn't applied yet.
  // `draft` undefined means keep the open editor if it's for this field, otherwise close it.
  function select(fieldId, { scroll = true, review: current = review, draft: nextDraft } = {}) {
    const kept = nextDraft !== undefined ? nextDraft : draft?.fieldId === fieldId ? draft : null;
    setDraft(kept);
    setSelected(fieldId);
    setFocusSource(null);
    setActiveDoc(highlightFor(current, fieldId, kept).document);
    if (scroll) reveal();
  }

  function showSource(fieldId, index) {
    const src = fieldById(fieldId).sources[index];
    if (draft?.fieldId !== fieldId) setDraft(null);
    setSelected(fieldId);
    setFocusSource(src);
    setActiveDoc(src.document);
    reveal();
  }

  function selectFromClause(paragraphId) {
    const match = FIELDS.find(field => field.sources.some(src => src.document === activeDoc && src.paragraph === paragraphId));
    if (!match) return;
    select(match.id, { scroll: false });
    setRowRevealTick(tick => tick + 1);
  }

  function openEditor(fieldId) {
    const { value, note, resolution } = review.fields[fieldId];
    select(fieldId, { draft: { fieldId, value, note, resolution, error: '' } });
  }

  function changeDraft(key, value) {
    const next = { ...draft, [key]: value };
    setDraft(next);
    if (key === 'resolution') {
      setFocusSource(null);
      setActiveDoc(highlightFor(review, next.fieldId, next).document);
      reveal();
    }
  }

  return {
    selected,
    draft,
    activeDoc,
    target: focusSource ?? highlightFor(review, selected, draft),
    revealTick,
    rowRevealTick,
    setActiveDoc,
    select,
    showSource,
    selectFromClause,
    openEditor,
    changeDraft,
    closeEditor: () => setDraft(null),
    setDraftError: error => setDraft(current => ({ ...current, error })),
  };
}
