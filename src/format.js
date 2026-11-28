import { DOCUMENTS } from './review/data.mjs';

export function formatValue(field, value) {
  if (!value) return 'Not extracted';
  if (field.type === 'money') return `R ${Number(value).toLocaleString('en-ZA')}`;
  if (field.type === 'percent') return `${value}% p.a.`;
  if (field.type === 'date') {
    // Midday UTC so the date doesn't shift a day in timezones behind or ahead of UTC.
    return new Date(`${value}T12:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
  }
  return value;
}

export function sourceLabel(src) {
  const doc = DOCUMENTS.find(d => d.id === src.document);
  const clause = src.clause.replace(/^(\d[\d.]*?)\.?\s.*$/, '§$1');
  return `${doc.short}, p.${src.page}, ${clause}`;
}

export const dateTimeLabel = iso =>
  new Date(iso).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });

export const sameSource = (a, b) =>
  Boolean(a && b) && a.document === b.document && a.page === b.page && a.paragraph === b.paragraph;
