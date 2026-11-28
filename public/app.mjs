import { DEAL, DOCUMENTS, FIELDS, FREQUENCIES } from './data.mjs';
import {
  STORAGE_KEY, createState, restoreState, serializeState,
  updateField, resolveConflict, confirmField, unconfirmField,
  reviewProgress, approve, reopen, exportReview,
} from './model.mjs';

const FLAG_REASONS = {
  conflict: 'Two documents give different values. Choose which one applies.',
  check: 'Low extraction confidence. Compare with the clause before accepting.',
  missing: 'Not found by the extractor. Enter it from the source.',
};
const FLAG_ACTIONS = { conflict: 'Resolve', check: 'Check', missing: 'Enter' };

const root = document.querySelector('#app');
const modal = document.querySelector('#modal');
const toastEl = document.querySelector('#toast');

let storageOk = true;
let state;
try {
  state = restoreState(localStorage.getItem(STORAGE_KEY) || '') || createState();
} catch {
  state = createState();
  storageOk = false;
}

let selected = FIELDS.find(field => field.issue)?.id ?? FIELDS[0].id;
let activeDoc = DOCUMENTS[0].id;
let draft = null;
let toastTimer;

const ESCAPES = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
const esc = value => String(value ?? '').replace(/[&<>"']/g, char => ESCAPES[char]);

const docById = id => DOCUMENTS.find(doc => doc.id === id);
const fieldById = id => FIELDS.find(field => field.id === id);
const itemOf = field => state.fields[field.id];
const isOpenFlag = field => Boolean(field.issue) && !itemOf(field).confirmed;
const isCleanPending = field => !field.issue && !itemOf(field).confirmed && itemOf(field).value === field.initial;

function formatValue(field, value) {
  if (!value) return 'Not extracted';
  if (field.type === 'money') return `R ${Number(value).toLocaleString('en-ZA')}`;
  if (field.type === 'percent') return `${value}% p.a.`;
  if (field.type === 'date') {
    return new Date(`${value}T12:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
  }
  return value;
}

function sourceLabel(src) {
  const clause = src.clause.replace(/^(\d[\d.]*?)\.?\s.*$/, '§$1');
  return `${docById(src.document).short}, p.${src.page}, ${clause}`;
}

const dateTimeLabel = iso =>
  new Date(iso).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });

function save(next) {
  state = next;
  try { localStorage.setItem(STORAGE_KEY, serializeState(state)); } catch { storageOk = false; }
}

function toast(message) {
  toastEl.textContent = message;
  toastEl.classList.add('visible');
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => toastEl.classList.remove('visible'), 3000);
}

function highlightTarget() {
  const field = fieldById(selected);
  if (!field) return null;
  const option = draft?.fieldId === field.id && field.options?.find(candidate => candidate.key === draft.resolution);
  return field.sources[option ? option.sourceIndex : itemOf(field).sourceIndex] ?? field.sources[0];
}

function clause(doc, page, paragraph, target) {
  const hit = target?.document === doc.id && target.page === page.number && target.paragraph === paragraph.id;
  const linked = FIELDS.some(field => field.sources.some(src => src.document === doc.id && src.paragraph === paragraph.id));
  const classes = ['clause', hit && 'hit', linked && 'linked'].filter(Boolean).join(' ');
  return `<div class="${classes}" data-paragraph="${paragraph.id}" data-page="${page.number}"${hit ? ' id="hit"' : ''}>
    <p class="clause-label">${esc(paragraph.label)}</p><p>${esc(paragraph.text)}</p>
  </div>`;
}

function documentPane() {
  const target = highlightTarget();
  const doc = docById(activeDoc);
  const tabs = DOCUMENTS.map(d =>
    `<button role="tab" aria-selected="${d.id === activeDoc}" data-doc="${d.id}">${esc(d.title)}<span>${esc(d.date)}</span></button>`).join('');
  const pages = doc.pages.map(page => `<article class="page" aria-label="${esc(doc.title)}, page ${page.number}">
      <h3>${esc(page.heading)}</h3>
      <p class="page-section">${esc(page.section)}</p>
      ${page.paragraphs.map(paragraph => clause(doc, page, paragraph, target)).join('')}
      <p class="page-foot">${esc(doc.title)} · page ${page.number} of ${doc.pages.length}</p>
    </article>`).join('');

  return `<section class="doc-pane" aria-label="Source documents">
    <div class="doc-tabs" role="tablist">${tabs}</div>
    <div class="doc-scroll" id="doc-scroll">
      ${pages}
      <p class="doc-note">Fictional excerpts standing in for the PDFs.</p>
    </div>
  </section>`;
}

function valueCell(field) {
  const { value } = itemOf(field);
  if (!value) return '<span class="empty">Not found</span>';
  const corrected = field.initial && value !== field.initial;
  const was = corrected ? `<span class="was">AI: ${esc(formatValue(field, field.initial))}</span>` : '';
  return esc(formatValue(field, value)) + was;
}

function valueInput(field, value) {
  const attrs = 'id="edit-value" class="input" data-draft="value"';
  if (field.type === 'frequency') {
    const options = FREQUENCIES.map(f => `<option${f === value ? ' selected' : ''}>${f}</option>`).join('');
    return `<select ${attrs}><option value="">Choose…</option>${options}</select>`;
  }
  if (field.type === 'date') return `<input type="date" ${attrs} value="${esc(value)}">`;
  const placeholder = { money: 'e.g. 250000000', percent: 'e.g. 2.50' }[field.type];
  const extra = placeholder ? ` inputmode="decimal" placeholder="${placeholder}"` : '';
  return `<input type="text" ${attrs} value="${esc(value)}"${extra}>`;
}

const editorActions = `<div class="editor-actions">
  <button class="btn primary" data-act="save">Accept</button><button class="btn" data-act="cancel">Cancel</button>
</div>`;

function conflictEditor(field) {
  const choices = field.options.map(option => {
    const on = draft.resolution === option.key;
    const where = `${sourceLabel(field.sources[option.sourceIndex])}, ${option.context}`;
    return `<label class="choice${on ? ' on' : ''}">
      <input type="radio" name="resolution" value="${option.key}" data-draft="resolution"${on ? ' checked' : ''}>
      <span><strong>${esc(formatValue(field, option.value))}</strong> <span class="muted">${esc(where)}</span></span>
    </label>`;
  }).join('');
  return `${choices}
    <label class="lbl" for="edit-note">Reason <span class="muted">(kept with the record)</span></label>
    <textarea id="edit-note" class="input" rows="2" data-draft="note"
      placeholder="e.g. Amendment §3 replaces §2.2 from 1 Jul 2026">${esc(draft.note)}</textarea>`;
}

function valueEditor(field) {
  const unit = { money: ' (ZAR)', percent: ' (% p.a.)' }[field.type] ?? '';
  return `<label class="lbl" for="edit-value">${esc(field.label)}${unit}</label>
    ${valueInput(field, draft.value)}
    <label class="lbl" for="edit-note">Note <span class="muted">(optional)</span></label>
    <input id="edit-note" class="input" type="text" data-draft="note" value="${esc(draft.note)}">`;
}

function editor(field) {
  const error = draft.error ? `<p class="error" role="alert">${esc(draft.error)}</p>` : '';
  const body = field.options ? conflictEditor(field) : valueEditor(field);
  return `<div class="editor">${body}${error}${editorActions}</div>`;
}

function rowAction(field) {
  const id = field.id;
  if (state.status === 'approved') return '<span class="ok">✓</span>';
  if (draft?.fieldId === id) return '';
  if (itemOf(field).confirmed) return `<span class="ok">✓ Accepted</span><button class="link" data-act="undo" data-id="${id}">Undo</button>`;
  if (field.issue) return `<button class="btn" data-act="edit" data-id="${id}">${FLAG_ACTIONS[field.issue]}</button>`;
  return `<button class="btn" data-act="accept" data-id="${id}">Accept</button><button class="link" data-act="edit" data-id="${id}">Edit</button>`;
}

function row(field) {
  const item = itemOf(field);
  const editing = draft?.fieldId === field.id;
  const flagged = isOpenFlag(field);
  const classes = ['row', selected === field.id && 'sel', flagged && 'flagged', item.confirmed && 'done'].filter(Boolean).join(' ');
  const sources = field.sources
    .map((src, i) => `<button class="src" data-source="${field.id}:${i}">${esc(sourceLabel(src))}</button>`).join('');

  return `<li class="${classes}" data-row="${field.id}">
    <div class="row-main">
      <button class="row-label" data-select="${field.id}">${esc(field.label)}</button>
      <div class="row-value">${valueCell(field)}</div>
      <div class="row-src">${sources}</div>
      <div class="row-act">${rowAction(field)}</div>
    </div>
    ${flagged ? `<p class="flag">${esc(FLAG_REASONS[field.issue])}</p>` : ''}
    ${item.note && !editing ? `<p class="note">Note: ${esc(item.note)}</p>` : ''}
    ${editing ? editor(field) : ''}
  </li>`;
}

function approvedBanner() {
  return `<div class="banner ok-banner">
    <p><strong>Approved</strong> by ${esc(state.approval.reviewer)}, ${esc(dateTimeLabel(state.approval.at))}.
      Sent to the loan booking system (simulated).</p>
    <p><button class="link" data-act="export">Download record (JSON)</button> ·
      <button class="link" data-act="reopen">Reopen review</button></p>
  </div>`;
}

function footer() {
  const progress = reviewProgress(state);
  const remaining = progress.total - progress.confirmed;
  const clean = FIELDS.filter(isCleanPending).length;
  return `<footer class="terms-foot">
    <p class="progress"><strong>${progress.confirmed} of ${progress.total}</strong> accepted
      · ${remaining ? `${remaining} to go` : 'ready to approve'}</p>
    <div class="foot-actions">
      ${clean > 1 ? `<button class="btn" data-act="accept-clean">Accept ${clean} unflagged</button>` : ''}
      <button class="btn primary" data-act="approve" ${progress.canApprove ? '' : 'disabled title="Accept every term first"'}>Approve and send</button>
    </div>
  </footer>`;
}

function termsPane() {
  const approved = state.status === 'approved';
  const flagged = approved ? [] : FIELDS.filter(isOpenFlag);
  const others = FIELDS.filter(field => !flagged.includes(field));
  const attention = flagged.length
    ? `<h2 class="section-title">Needs your attention <span class="count">${flagged.length}</span></h2>
       <ul class="rows">${flagged.map(row).join('')}</ul>`
    : '';
  const title = approved ? 'Approved terms' : flagged.length ? 'Other extracted terms' : 'Extracted terms';

  return `<section class="terms-pane" aria-label="Extracted terms">
    <div class="terms-scroll">
      ${approved ? approvedBanner() : attention}
      <h2 class="section-title">${title}</h2>
      <ul class="rows">${others.map(row).join('')}</ul>
    </div>
    ${approved ? '' : footer()}
  </section>`;
}

function render() {
  const scrollTop = document.querySelector('.terms-scroll')?.scrollTop ?? 0;
  const status = state.status === 'approved' ? 'Approved' : storageOk ? 'Draft saved' : 'Draft (not saved)';
  root.innerHTML = `<header class="topbar">
      <div class="who"><span class="bank">Aurora Bank</span><span class="sep">/</span><span>Loan extraction review</span></div>
      <div class="deal"><strong>${esc(DEAL.borrower)}</strong> <span class="muted">${esc(DEAL.subtitle)} · ${esc(DEAL.id)}</span></div>
      <div class="meta">
        <span>${esc(DEAL.reviewer)}, ${esc(DEAL.role)}</span><span class="sep">·</span><span class="muted">${status}</span>
        <button class="link" data-act="reset">Reset demo</button>
      </div>
    </header>
    <main id="main" class="split">${documentPane()}${termsPane()}</main>`;
  document.querySelector('.terms-scroll').scrollTop = scrollTop;
}

function revealHit() {
  const hit = document.getElementById('hit');
  const pane = document.getElementById('doc-scroll');
  if (hit && pane) pane.scrollTo({ top: Math.max(0, hit.offsetTop - pane.offsetTop - 80), behavior: 'smooth' });
}

function select(fieldId, { reveal = true } = {}) {
  if (draft && draft.fieldId !== fieldId) draft = null;
  selected = fieldId;
  const target = highlightTarget();
  if (target) activeDoc = target.document;
  render();
  if (reveal) revealHit();
}

function openEditor(fieldId) {
  const field = fieldById(fieldId);
  const { value, note, resolution } = itemOf(field);
  draft = { fieldId, value, note, resolution, error: '' };
  select(fieldId);
  const input = document.querySelector(field.options ? '.choice input' : '#edit-value');
  input?.focus();
  if (input instanceof HTMLInputElement && input.type === 'text') input.select();
}

function saveDraft() {
  const field = fieldById(draft.fieldId);
  try {
    const note = draft.note.trim();
    let next;
    if (field.options) {
      if (!draft.resolution) throw new Error('Choose which value applies.');
      next = resolveConflict(state, field.id, draft.resolution, note);
    } else {
      next = updateField(state, field.id, { value: draft.value.trim(), note });
    }
    save(confirmField(next, field.id));
    draft = null;
    const nextFlag = FIELDS.find(isOpenFlag);
    select(nextFlag?.id ?? field.id, { reveal: Boolean(nextFlag) });
  } catch (error) {
    draft.error = error.message;
    render();
  }
}

function confirmDialog({ title, body, confirmLabel, danger = false, onConfirm }) {
  modal.innerHTML = `<form method="dialog" class="dlg">
    <h2 id="modal-title">${esc(title)}</h2>${body}
    <div class="dlg-actions">
      <button class="btn" value="cancel">Cancel</button>
      <button class="btn ${danger ? 'danger' : 'primary'}" value="ok">${esc(confirmLabel)}</button>
    </div>
  </form>`;
  modal.querySelector('form').addEventListener('submit', event => {
    if (event.submitter?.value === 'ok') onConfirm();
  });
  modal.showModal();
}

function changesTable(changed) {
  if (!changed.length) return '<p>No values were changed from the extraction.</p>';
  const rows = changed.map(field => {
    const { value, note } = itemOf(field);
    return `<tr>
      <td>${esc(field.label)}</td>
      <td class="muted">${esc(formatValue(field, field.initial))}</td>
      <td>${esc(formatValue(field, value))}${note ? `<div class="muted small">${esc(note)}</div>` : ''}</td>
    </tr>`;
  }).join('');
  return `<table class="changes"><thead><tr><th>Term</th><th>AI extracted</th><th>Approved value</th></tr></thead>
    <tbody>${rows}</tbody></table>`;
}

const ACTIONS = {
  accept(id) {
    save(confirmField(state, id));
    select(id, { reveal: false });
  },
  undo(id) {
    save(unconfirmField(state, id));
    render();
  },
  edit: openEditor,
  save: saveDraft,
  cancel() {
    draft = null;
    render();
  },
  'accept-clean'() {
    const clean = FIELDS.filter(isCleanPending);
    const list = clean.map(field => `<li><span>${esc(field.label)}</span><span>${esc(formatValue(field, itemOf(field).value))}</span></li>`).join('');
    confirmDialog({
      title: `Accept ${clean.length} unflagged terms?`,
      body: `<p>Only do this if you've checked them against the documents.</p><ul class="plain">${list}</ul>`,
      confirmLabel: `Accept ${clean.length}`,
      onConfirm() {
        save(clean.reduce((next, field) => confirmField(next, field.id), state));
        render();
        toast(`${clean.length} terms accepted.`);
      },
    });
  },
  approve() {
    const changed = FIELDS.filter(field => itemOf(field).value !== field.initial);
    const summary = changed.length ? `You changed ${changed.length} from what the AI extracted:` : '';
    confirmDialog({
      title: 'Approve and send to loan booking?',
      body: `<p>All ${FIELDS.length} terms are accepted. ${summary}</p>${changesTable(changed)}
        <p class="muted small">The record locks once it's sent. Reopening it later means accepting every term again.</p>`,
      confirmLabel: 'Approve and send',
      onConfirm() {
        save(approve(state));
        draft = null;
        render();
        toast('Approved and sent.');
      },
    });
  },
  export() {
    const blob = new Blob([JSON.stringify(exportReview(state), null, 2)], { type: 'application/json' });
    const link = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: `${DEAL.id}-review.json` });
    link.click();
    setTimeout(() => URL.revokeObjectURL(link.href), 1000);
  },
  reopen() {
    confirmDialog({
      title: 'Reopen this review?',
      body: '<p>Values are kept, but every term will need accepting again before it can be re-approved.</p>',
      confirmLabel: 'Reopen',
      onConfirm() {
        save(reopen(state));
        render();
      },
    });
  },
  reset() {
    confirmDialog({
      title: 'Reset the demo?',
      body: '<p>This puts the deal back to the original AI extraction, with every flag open again.</p>',
      confirmLabel: 'Reset',
      danger: true,
      onConfirm() {
        save(createState());
        draft = null;
        select(FIELDS.find(field => field.issue)?.id ?? FIELDS[0].id);
      },
    });
  },
};

function showSource(fieldId, index) {
  const src = fieldById(fieldId).sources[index];
  selected = fieldId;
  activeDoc = src.document;
  render();
  const target = document.querySelector(`.clause[data-paragraph="${src.paragraph}"][data-page="${src.page}"]`);
  if (target) {
    document.getElementById('hit')?.classList.remove('hit');
    document.getElementById('hit')?.removeAttribute('id');
    target.classList.add('hit');
    target.id = 'hit';
    revealHit();
  }
}

function selectFromClause(paragraphId) {
  const match = FIELDS.find(field => field.sources.some(src => src.document === activeDoc && src.paragraph === paragraphId));
  if (!match) return;
  select(match.id, { reveal: false });
  document.querySelector(`[data-row="${match.id}"]`)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
}

root.addEventListener('click', event => {
  const target = event.target.closest('button, .clause');
  if (!target) return;
  const { doc, select: fieldId, source, act, id, paragraph } = target.dataset;

  if (doc) {
    activeDoc = doc;
    render();
    document.getElementById('doc-scroll').scrollTop = 0;
  } else if (fieldId) {
    select(fieldId);
  } else if (source) {
    const [sourceField, index] = source.split(':');
    showSource(sourceField, Number(index));
  } else if (paragraph) {
    selectFromClause(paragraph);
  } else if (ACTIONS[act]) {
    try { ACTIONS[act](id); } catch (error) { toast(error.message); }
  }
});

root.addEventListener('input', event => {
  const key = event.target.dataset.draft;
  if (!draft || !key) return;
  draft[key] = event.target.value;
  if (key === 'resolution') {
    activeDoc = highlightTarget().document;
    render();
    revealHit();
    document.querySelector(`.choice input[value="${draft.resolution}"]`)?.focus();
  }
});

root.addEventListener('keydown', event => {
  if (!draft) return;
  if (event.key === 'Enter' && event.target.matches('input.input')) {
    event.preventDefault();
    saveDraft();
  } else if (event.key === 'Escape') {
    draft = null;
    render();
  }
});

render();
revealHit();
