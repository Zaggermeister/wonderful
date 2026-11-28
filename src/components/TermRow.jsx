import { useEffect, useRef } from 'react';
import { formatValue, sourceLabel } from '../format.js';
import Editor from './Editor.jsx';

const FLAG_REASONS = {
  conflict: 'Two documents give different values. Choose which one applies.',
  check: 'Low extraction confidence. Compare with the clause before accepting.',
  missing: 'Not found by the extractor. Enter it from the source.',
};
const FLAG_ACTIONS = { conflict: 'Resolve', check: 'Check', missing: 'Enter' };

function Value({ field, value }) {
  if (!value) return <span className="empty">Not found</span>;
  const corrected = field.initial && value !== field.initial;
  return (
    <>
      {formatValue(field, value)}
      {corrected && <span className="was">AI: {formatValue(field, field.initial)}</span>}
    </>
  );
}

function RowAction({ field, item, locked, editing, actions }) {
  if (locked) return <span className="ok">✓</span>;
  if (editing) return null;
  if (item.confirmed) {
    return (
      <>
        <span className="ok">✓ Accepted</span>
        <button className="link" onClick={() => actions.undo(field.id)}>Undo</button>
      </>
    );
  }
  if (field.issue) return <button className="btn" onClick={() => actions.edit(field.id)}>{FLAG_ACTIONS[field.issue]}</button>;
  return (
    <>
      <button className="btn" onClick={() => actions.accept(field.id)}>Accept</button>
      <button className="link" onClick={() => actions.edit(field.id)}>Edit</button>
    </>
  );
}

export default function TermRow({ field, item, selected, flagged, locked, draft, rowRevealTick, actions }) {
  const ref = useRef(null);
  const editing = draft?.fieldId === field.id;

  useEffect(() => {
    if (selected && rowRevealTick) ref.current?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
  }, [rowRevealTick]);

  const classes = ['row', selected && 'sel', flagged && 'flagged', item.confirmed && 'done'].filter(Boolean).join(' ');
  return (
    <li className={classes} ref={ref}>
      <div className="row-main">
        <button className="row-label" onClick={() => actions.select(field.id)}>{field.label}</button>
        <div className="row-value"><Value field={field} value={item.value} /></div>
        <div className="row-src">
          {field.sources.map((src, i) => (
            <button key={i} className="src" onClick={() => actions.showSource(field.id, i)}>{sourceLabel(src)}</button>
          ))}
        </div>
        <div className="row-act">
          <RowAction field={field} item={item} locked={locked} editing={editing} actions={actions} />
        </div>
      </div>
      {flagged && <p className="flag">{FLAG_REASONS[field.issue]}</p>}
      {item.note && !editing && <p className="note">Note: {item.note}</p>}
      {editing && (
        <Editor field={field} draft={draft} onChange={actions.changeDraft} onSave={actions.save} onCancel={actions.cancel} />
      )}
    </li>
  );
}
