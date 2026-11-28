import { useEffect, useRef } from 'react';
import { FREQUENCIES } from '../review/data.mjs';
import { formatValue, sourceLabel } from '../format.js';

const UNITS = { money: ' (ZAR)', percent: ' (% p.a.)' };
const PLACEHOLDERS = { money: 'e.g. 250000000', percent: 'e.g. 2.50' };

function ValueInput({ field, value, onChange, inputRef }) {
  const common = { id: 'edit-value', className: 'input', value, ref: inputRef, onChange: e => onChange(e.target.value) };
  if (field.type === 'frequency') {
    return (
      <select {...common}>
        <option value="">Choose…</option>
        {FREQUENCIES.map(f => <option key={f}>{f}</option>)}
      </select>
    );
  }
  if (field.type === 'date') return <input type="date" {...common} />;
  const placeholder = PLACEHOLDERS[field.type];
  return <input type="text" {...common} placeholder={placeholder} inputMode={placeholder ? 'decimal' : undefined} />;
}

function ConflictChoices({ field, draft, onChange, inputRef }) {
  return field.options.map((option, i) => {
    const on = draft.resolution === option.key;
    return (
      <label key={option.key} className={`choice${on ? ' on' : ''}`}>
        <input
          type="radio"
          name="resolution"
          value={option.key}
          checked={on}
          ref={i === 0 ? inputRef : undefined}
          onChange={() => onChange('resolution', option.key)}
        />
        <span>
          <strong>{formatValue(field, option.value)}</strong>{' '}
          <span className="muted">{sourceLabel(field.sources[option.sourceIndex])}, {option.context}</span>
        </span>
      </label>
    );
  });
}

export default function Editor({ field, draft, onChange, onSave, onCancel }) {
  const firstInput = useRef(null);

  useEffect(() => {
    const input = firstInput.current;
    input?.focus();
    if (input?.type === 'text') input.select();
  }, []);

  function handleKeyDown(event) {
    if (event.key === 'Escape') onCancel();
    // Enter saves from single-line inputs only, so the conflict reason textarea can still take new lines.
    if (event.key === 'Enter' && event.target.matches('input.input')) {
      event.preventDefault();
      onSave();
    }
  }

  return (
    <div className="editor" onKeyDown={handleKeyDown}>
      {field.options ? (
        <>
          <ConflictChoices field={field} draft={draft} onChange={onChange} inputRef={firstInput} />
          <label className="lbl" htmlFor="edit-note">Reason <span className="muted">(kept with the record)</span></label>
          <textarea
            id="edit-note"
            className="input"
            rows={2}
            value={draft.note}
            placeholder="e.g. Amendment §3 replaces §2.2 from 1 Jul 2026"
            onChange={e => onChange('note', e.target.value)}
          />
        </>
      ) : (
        <>
          <label className="lbl" htmlFor="edit-value">{field.label}{UNITS[field.type] ?? ''}</label>
          <ValueInput field={field} value={draft.value} onChange={value => onChange('value', value)} inputRef={firstInput} />
          <label className="lbl" htmlFor="edit-note">Note <span className="muted">(optional)</span></label>
          <input id="edit-note" className="input" type="text" value={draft.note} onChange={e => onChange('note', e.target.value)} />
        </>
      )}
      {draft.error && <p className="error" role="alert">{draft.error}</p>}
      <div className="editor-actions">
        <button className="btn primary" onClick={onSave}>Accept</button>
        <button className="btn" onClick={onCancel}>Cancel</button>
      </div>
    </div>
  );
}
