import { useState } from 'react';
import { DEAL, FIELDS } from './review/data.mjs';
import {
  createState, updateField, resolveConflict, confirmField, unconfirmField, approve, reopen, exportReview,
} from './review/model.mjs';
import { changedFields, fieldById, firstFlaggedId, isCleanPending, nextOpenFlag } from './review/selectors.js';
import useStoredReview from './hooks/useStoredReview.js';
import useSelection from './hooks/useSelection.js';
import { downloadJson } from './download.js';
import TopBar from './components/TopBar.jsx';
import DocumentPane from './components/DocumentPane.jsx';
import TermsPane from './components/TermsPane.jsx';
import ConfirmDialog from './components/ConfirmDialog.jsx';
import Toast from './components/Toast.jsx';
import { AcceptCleanBody, ApproveBody } from './components/DialogBodies.jsx';

export default function App() {
  const [review, setReview, storageOk] = useStoredReview();
  const view = useSelection(review);
  const [dialog, setDialog] = useState(null);
  const [toast, setToast] = useState(null);

  const notify = message => setToast({ message, at: Date.now() });
  const run = action => {
    try { action(); } catch (error) { notify(error.message); }
  };

  function saveDraft() {
    const { draft } = view;
    const field = fieldById(draft.fieldId);
    try {
      const note = draft.note.trim();
      if (field.options && !draft.resolution) throw new Error('Choose which value applies.');
      const edited = field.options
        ? resolveConflict(review, field.id, draft.resolution, note)
        : updateField(review, field.id, { value: draft.value.trim(), note });
      const next = confirmField(edited, field.id);
      setReview(next);
      const nextFlag = nextOpenFlag(next);
      view.select(nextFlag?.id ?? field.id, { scroll: Boolean(nextFlag), review: next, draft: null });
    } catch (error) {
      view.setDraftError(error.message);
    }
  }

  const actions = {
    select: view.select,
    showSource: view.showSource,
    edit: view.openEditor,
    changeDraft: view.changeDraft,
    cancel: view.closeEditor,
    save: saveDraft,

    accept: fieldId => run(() => {
      const next = confirmField(review, fieldId);
      setReview(next);
      view.select(fieldId, { scroll: false, review: next });
    }),

    undo: fieldId => run(() => setReview(unconfirmField(review, fieldId))),

    acceptClean() {
      const clean = FIELDS.filter(field => isCleanPending(review, field));
      setDialog({
        title: `Accept ${clean.length} unflagged terms?`,
        body: <AcceptCleanBody review={review} fields={clean} />,
        confirmLabel: `Accept ${clean.length}`,
        onConfirm: () => run(() => {
          setReview(clean.reduce((next, field) => confirmField(next, field.id), review));
          notify(`${clean.length} terms accepted.`);
        }),
      });
    },

    approve() {
      setDialog({
        title: 'Approve and send to loan booking?',
        body: <ApproveBody review={review} changed={changedFields(review)} />,
        confirmLabel: 'Approve and send',
        onConfirm: () => run(() => {
          setReview(approve(review));
          view.closeEditor();
          notify('Approved and sent.');
        }),
      });
    },

    exportRecord: () => downloadJson(exportReview(review), `${DEAL.id}-review.json`),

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
          view.select(firstFlaggedId(), { review: fresh, draft: null });
        },
      });
    },
  };

  const status = review.status === 'approved' ? 'Approved' : storageOk ? 'Draft saved' : 'Draft (not saved)';

  return (
    <>
      <TopBar status={status} onReset={actions.reset} />
      <main id="main" className="split">
        <DocumentPane
          activeDoc={view.activeDoc}
          target={view.target}
          revealTick={view.revealTick}
          onSelectDoc={view.setActiveDoc}
          onClauseClick={view.selectFromClause}
        />
        <TermsPane
          review={review}
          selected={view.selected}
          draft={view.draft}
          rowRevealTick={view.rowRevealTick}
          actions={actions}
        />
      </main>
      <ConfirmDialog dialog={dialog} onClose={() => setDialog(null)} />
      <Toast toast={toast} />
    </>
  );
}
