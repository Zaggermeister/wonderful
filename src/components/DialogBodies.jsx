import { FIELDS } from '../review/data.mjs';
import { formatValue } from '../format.js';

export function AcceptCleanBody({ review, fields }) {
  return (
    <>
      <p>Only do this if you've checked them against the documents.</p>
      <ul className="plain">
        {fields.map(field => (
          <li key={field.id}><span>{field.label}</span><span>{formatValue(field, review.fields[field.id].value)}</span></li>
        ))}
      </ul>
    </>
  );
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

export function ApproveBody({ review, changed }) {
  return (
    <>
      <p>All {FIELDS.length} terms are accepted. {changed.length > 0 && `You changed ${changed.length} from what the AI extracted:`}</p>
      <ChangesTable review={review} changed={changed} />
      <p className="muted small">The record locks once it's sent. Reopening it later means accepting every term again.</p>
    </>
  );
}
