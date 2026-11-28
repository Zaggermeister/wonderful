import { useEffect, useState } from 'react';
import { DEAL, FIELDS } from './review/data.mjs';
import {
  STORAGE_KEY, createState, restoreState, serializeState,
  updateField, resolveConflict, confirmField, unconfirmField,
  approve, reopen, exportReview,
} from './review/model.mjs';
import { formatValue } from './format.js';
import TopBar from './components/TopBar.jsx';
import DocumentPane from './components/DocumentPane.jsx';
import TermsPane from './components/TermsPane.jsx';
import ConfirmDialog from './components/ConfirmDialog.jsx';
import Toast from './components/Toast.jsx';

const fieldById = id => FIELDS.find(field => field.id === id);
const firstFlagged = () => FIELDS.find(field => field.issue)?.id ?? FIELDS[0].id;

function loadReview() {
  try {
    return { review: restoreState(localStorage.getItem(STORAGE_KEY) || '') || createState(), storageOk: true };
  } catch {
    return { review: createState(), storageOk: false };
  }
}

function highlightFor(review, fieldId, draft) {
  const field = fieldById(fieldId);
  if (!field) return null;
  const option = draft?.fieldId === fieldId && field.options?.find(candidate => candidate.key === draft.resolution);
  return field.sources[option ? option.sourceIndex : review.fields[fieldId].sourceIndex] ?? field.sources[0];
}

function ChangesTable({ review, changed }) {
  if (!changed.length) return <p>No values were changed from the extraction.</p>;
  return (
    <table className="changes">
      <thead><tr><th>Term</th><th>AI extracted</th><th>Approved value</th></tr></thead>
      <tbody>
        {changed.map(field => {
          const { value, note } = review.fields[field.id];
          return (
            <tr key={field.id}>
              <td>{field.label}</td>
              <td className="muted">{formatValue(field, field.initial)}</td>
              <td>{formatValue(field, value)}{note && <div className="muted small">{note}</div>}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

export default function App() {
  const [initial] = useState(loadReview);
  const [review, setReview] = useState(initial.review);
  const [storageOk, setStorageOk] = useState(initial.storageOk);
  const [selected, setSelected] = useState(firstFlagged);
  const [draft, setDraft] = useState(null);
  const [focusSource, setFocusSource] = useState(null);
  const [activeDoc, setActiveDoc] = useState(() => highlightFor(initial.review, firstFlagged(), null).document);
  const [revealTick, setRevealTick] = useState(1);
  const [rowRevealTick, setRowRevealTick] = useState(0);
  const [dialog, setDialog] = useState(null);
  const [toast, setToast] = useState(null);

  useEffect(() => {
    try { localStorage.setItem(STORAGE_KEY, serializeState(review)); } catch { setStorageOk(false); }
  }, [review]);

  const isOpenFlag = field => Boolean(field.issue) && !review.fields[field.id].confirmed;
  const isCleanPending = field => {
    const item = review.fields[field.id];
    return !field.issue && !item.confirmed && item.value === field.initial;
  };
  const target = focusSource ?? highlightFor(review, selected, draft);
  const notify = message => setToast({ message, at: Date.now() });

  function run(action) {
    try { action(); } catch (error) { notify(error.message); }
  }

  function select(fieldId, { reveal = true, review: current = review, draft: nextDraft } = {}) {
    const keptDraft = nextDraft !== undefined ? nextDraft : draft?.fieldId === fieldId ? draft : null;
    setDraft(keptDraft);
    setSelected(fieldId);
    setFocusSource(null);
    setActiveDoc(highlightFor(current, fieldId, keptDraft).document);
    if (reveal) setRevealTick(tick => tick + 1);
  }

  const actions = {
    select,

    showSource(fieldId, index) {
      const src = fieldById(fieldId).sources[index];
      if (draft && draft.fieldId !== fieldId) setDraft(null);
      setSelected(fieldId);
      setFocusSource(src);
      setActiveDoc(src.document);
      setRevealTick(tick => tick + 1);
    },

    edit(fieldId) {
      const { value, note, resolution } = review.fields[fieldId];
      select(fieldId, { draft: { fieldId, value, note, resolution, error: '' } });
    },

    changeDraft(key, value) {
      const next = { ...draft, [key]: value };
      setDraft(next);
      if (key === 'resolution') {
        setFocusSource(null);
        setActiveDoc(highlightFor(review, next.fieldId, next).document);
        setRevealTick(tick => tick + 1);
      }
    },

    save() {
      const field = fieldById(draft.fieldId);
      try {
        const note = draft.note.trim();
        let next;
        if (field.options) {
          if (!draft.resolution) throw new Error('Choose which value applies.');
          next = resolveConflict(review, field.id, draft.resolution, note);
        } else {
          next = updateField(review, field.id, { value: draft.value.trim(), note });
        }
        next = confirmField(next, field.id);
        setReview(next);
        const nextFlag = FIELDS.find(candidate => candidate.issue && !next.fields[candidate.id].confirmed);
        select(nextFlag?.id ?? field.id, { reveal: Boolean(nextFlag), review: next, draft: null });
      } catch (error) {
        setDraft({ ...draft, error: error.message });
      }
    },

    cancel() {
      setDraft(null);
    },

    accept(fieldId) {
      run(() => {
        const next = confirmField(review, fieldId);
        setReview(next);
        select(fieldId, { reveal: false, review: next });
      });
    },

    undo(fieldId) {
      run(() => setReview(unconfirmField(review, fieldId)));
    },

    acceptClean() {
      const clean = FIELDS.filter(isCleanPending);
      setDialog({
        title: `Accept ${clean.length} unflagged terms?`,
        body: (
          <>
            <p>Only do this if you've checked them against the documents.</p>
            <ul className="plain">
              {clean.map(field => (
                <li key={field.id}><span>{field.label}</span><span>{formatValue(field, review.fields[field.id].value)}</span></li>
              ))}
            </ul>
          </>
        ),
        confirmLabel: `Accept ${clean.length}`,
        onConfirm: () => run(() => {
          setReview(clean.reduce((next, field) => confirmField(next, field.id), review));
          notify(`${clean.length} terms accepted.`);
        }),
      });
    },

    approve() {
      const changed = FIELDS.filter(field => review.fields[field.id].value !== field.initial);
      setDialog({
        title: 'Approve and send to loan booking?',
        body: (
          <>
            <p>All {FIELDS.length} terms are accepted. {changed.length > 0 && `You changed ${changed.length} from what the AI extracted:`}</p>
            <ChangesTable review={review} changed={changed} />
            <p className="muted small">The record locks once it's sent. Reopening it later means accepting every term again.</p>
          </>
        ),
        confirmLabel: 'Approve and send',
        onConfirm: () => run(() => {
          setReview(approve(review));
          setDraft(null);
          notify('Approved and sent.');
        }),
      });
    },

    exportRecord() {
      const blob = new Blob([JSON.stringify(exportReview(review), null, 2)], { type: 'application/json' });
      const link = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: `${DEAL.id}-review.json` });
      link.click();
      setTimeout(() => URL.revokeObjectURL(link.href), 1000);
    },

    reopen() {
      setDialog({
        title: 'Reopen this review?',
        body: <p>Values are kept, but every term will need accepting again before it can be re-approved.</p>,
        confirmLabel: 'Reopen',
        onConfirm: () => setReview(reopen(review)),
      });
    },

    reset() {
      setDialog({
        title: 'Reset the demo?',
        body: <p>This puts the deal back to the original AI extraction, with every flag open again.</p>,
        confirmLabel: 'Reset',
        danger: true,
        onConfirm: () => {
          const fresh = createState();
          setReview(fresh);
          select(firstFlagged(), { review: fresh, draft: null });
        },
      });
    },
  };

  function selectFromClause(paragraphId) {
    const match = FIELDS.find(field => field.sources.some(src => src.document === activeDoc && src.paragraph === paragraphId));
    if (!match) return;
    select(match.id, { reveal: false });
    setRowRevealTick(tick => tick + 1);
  }

  const status = review.status === 'approved' ? 'Approved' : storageOk ? 'Draft saved' : 'Draft (not saved)';

  return (
    <>
      <TopBar status={status} onReset={actions.reset} />
      <main id="main" className="split">
        <DocumentPane
          activeDoc={activeDoc}
          target={target}
          revealTick={revealTick}
          onSelectDoc={setActiveDoc}
          onClauseClick={selectFromClause}
        />
        <TermsPane
          review={review}
          selected={selected}
          draft={draft}
          rowRevealTick={rowRevealTick}
          isOpenFlag={isOpenFlag}
          cleanCount={FIELDS.filter(isCleanPending).length}
          actions={actions}
        />
      </main>
      <ConfirmDialog dialog={dialog} onClose={() => setDialog(null)} />
      <Toast toast={toast} />
    </>
  );
}
