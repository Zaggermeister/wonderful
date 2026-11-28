import { FIELDS } from '../review/data.mjs';
import { reviewProgress } from '../review/model.mjs';
import { isCleanPending, isOpenFlag } from '../review/selectors.js';
import { dateTimeLabel } from '../format.js';
import TermRow from './TermRow.jsx';

function ApprovedBanner({ approval, actions }) {
  return (
    <div className="banner ok-banner">
      <p>
        <strong>Approved</strong> by {approval.reviewer}, {dateTimeLabel(approval.at)}. Sent to the loan booking system (simulated).
      </p>
      <p>
        <button className="link" onClick={actions.exportRecord}>Download record (JSON)</button>
        {' · '}
        <button className="link" onClick={actions.reopen}>Reopen review</button>
      </p>
    </div>
  );
}

function Footer({ review, actions }) {
  const progress = reviewProgress(review);
  const cleanCount = FIELDS.filter(field => isCleanPending(review, field)).length;
  const remaining = progress.total - progress.confirmed;
  return (
    <footer className="terms-foot">
      <p className="progress">
        <strong>{progress.confirmed} of {progress.total}</strong> accepted · {remaining ? `${remaining} to go` : 'ready to approve'}
      </p>
      <div className="foot-actions">
        {cleanCount > 1 && <button className="btn" onClick={actions.acceptClean}>Accept {cleanCount} unflagged</button>}
        <button
          className="btn primary"
          disabled={!progress.canApprove}
          title={progress.canApprove ? undefined : 'Accept every term first'}
          onClick={actions.approve}
        >
          Approve and send
        </button>
      </div>
    </footer>
  );
}

export default function TermsPane({ review, selected, draft, rowRevealTick, actions }) {
  const approved = review.status === 'approved';
  const flagged = approved ? [] : FIELDS.filter(field => isOpenFlag(review, field));
  const others = FIELDS.filter(field => !flagged.includes(field));
  const title = approved ? 'Approved terms' : flagged.length ? 'Other extracted terms' : 'Extracted terms';

  const row = field => (
    <TermRow
      key={field.id}
      field={field}
      item={review.fields[field.id]}
      selected={selected === field.id}
      flagged={flagged.includes(field)}
      locked={approved}
      draft={draft}
      rowRevealTick={rowRevealTick}
      actions={actions}
    />
  );

  return (
    <section className="terms-pane" aria-label="Extracted terms">
      <div className="terms-scroll">
        {approved && <ApprovedBanner approval={review.approval} actions={actions} />}
        {flagged.length > 0 && (
          <>
            <h2 className="section-title">Needs your attention <span className="count">{flagged.length}</span></h2>
            <ul className="rows">{flagged.map(row)}</ul>
          </>
        )}
        <h2 className="section-title">{title}</h2>
        <ul className="rows">{others.map(row)}</ul>
      </div>
      {!approved && <Footer review={review} actions={actions} />}
    </section>
  );
}
