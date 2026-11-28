import { DEAL, DOCUMENTS, FIELDS, formatValue } from './data.mjs';
import { STORAGE_KEY, createState, restoreState, serializeState, updateField, resolveConflict, confirmField, unconfirmField, reviewProgress, approve, reopen, exportReview } from './model.mjs';

const esc = value => String(value ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const docById = id => DOCUMENTS.find(doc => doc.id === id);
const fieldById = id => FIELDS.find(field => field.id === id);
const FREQUENCIES = ['Monthly', 'Quarterly', 'Semi-annually', 'Annually'];

// Why the extractor flagged each item. Written as the extraction service would report it.
const FLAGS = {
  conflict: 'Two documents give different amounts. Choose which one applies.',
  check: 'Low extraction confidence. Compare with the clause before accepting.',
  missing: 'Not found by the extractor. Enter it from the source.',
};

let storageOk = true;
let state;
try {
  state = restoreState(localStorage.getItem(STORAGE_KEY) || '') || createState();
} catch { state = createState(); storageOk = false; }

let selected = 'amount';
let activeDoc = 'agreement';
let draft = null; // { fieldId, value, note, resolution, error }
const root = document.querySelector('#app');
const modal = document.querySelector('#modal');

function save(next) {
  state = next;
  try { localStorage.setItem(STORAGE_KEY, serializeState(state)); } catch { storageOk = false; }
}

function toast(message) {
  const el = document.querySelector('#toast');
  el.textContent = message;
  el.classList.add('visible');
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => el.classList.remove('visible'), 3000);
}

const item = field => state.fields[field.id];
const isOpenFlag = field => field.issue && !item(field).confirmed;
const currentSource = field => field.sources[item(field).sourceIndex] || field.sources[0];
const sourceLabel = src => `${docById(src.document).short}, p.${src.page}, ${src.clause.replace(/^(\d[\d.]*?)\.?\s.*$/, '§$1')}`;
const dateLabel = iso => new Date(iso).toLocaleString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' });

/* ---------- Document pane ---------- */

function highlightTarget() {
  const field = fieldById(selected);
  if (!field) return null;
  if (draft?.fieldId === 'amount' && draft.resolution) return field.sources[draft.resolution === 'amended' ? 1 : 0];
  return currentSource(field);
}

function documentPane() {
  const target = highlightTarget();
  const doc = docById(activeDoc);
  return `<section class="doc-pane" aria-label="Source documents">
    <div class="doc-tabs" role="tablist">${DOCUMENTS.map(d => `<button role="tab" aria-selected="${d.id === activeDoc}" data-doc="${d.id}">${esc(d.title)}<span>${esc(d.date)}</span></button>`).join('')}</div>
    <div class="doc-scroll" id="doc-scroll">
      ${doc.pages.map(page => `<article class="page" aria-label="${esc(doc.title)}, page ${page.number}">
        <h3>${esc(page.heading)}</h3>
        <p class="page-section">${esc(page.section)}</p>
        ${page.paragraphs.map(p => {
          const hit = target && target.document === doc.id && target.page === page.number && target.paragraph === p.id;
          const linked = FIELDS.some(f => f.sources.some(s => s.document === doc.id && s.paragraph === p.id));
          return `<div class="clause${hit ? ' hit' : ''}${linked ? ' linked' : ''}" data-paragraph="${p.id}" data-page="${page.number}"${hit ? ' id="hit"' : ''}>
            <p class="clause-label">${esc(p.label)}</p><p>${esc(p.text)}</p></div>`;
        }).join('')}
        <p class="page-foot">${esc(doc.title)} · page ${page.number} of ${doc.pages.length}</p>
      </article>`).join('')}
      <p class="doc-note">Fictional excerpts standing in for the PDFs.</p>
    </div>
  </section>`;
}

/* ---------- Terms pane ---------- */

function sourceLinks(field) {
  return field.sources.map((src, i) => `<button class="src" data-source="${field.id}:${i}">${esc(sourceLabel(src))}</button>`).join('');
}

function valueCell(field) {
  const it = item(field);
  if (!it.value) return '<span class="empty">Not found</span>';
  const changed = field.initial && it.value !== field.initial;
  return `${esc(formatValue(field, it.value))}${changed ? `<span class="was">AI: ${esc(formatValue(field, field.initial))}</span>` : ''}`;
}

function inputFor(field, value) {
  const attrs = `id="edit-value" class="input" data-draft="value"`;
  if (field.type === 'frequency') return `<select ${attrs}><option value="">Choose…</option>${FREQUENCIES.map(f => `<option${f === value ? ' selected' : ''}>${f}</option>`).join('')}</select>`;
  if (field.type === 'date') return `<input type="date" ${attrs} value="${esc(value)}">`;
  const hint = field.type === 'money' ? ' inputmode="decimal" placeholder="e.g. 250000000"' : field.type === 'percent' ? ' inputmode="decimal" placeholder="e.g. 2.50"' : '';
  return `<input type="text" ${attrs} value="${esc(value)}"${hint}>`;
}

function editor(field) {
  const d = draft;
  const err = d.error ? `<p class="error" role="alert">${esc(d.error)}</p>` : '';
  if (field.issue === 'conflict') {
    const option = (key, amount, src, extra) => `<label class="choice${d.resolution === key ? ' on' : ''}">
      <input type="radio" name="resolution" value="${key}" data-draft="resolution"${d.resolution === key ? ' checked' : ''}>
      <span><strong>${esc(formatValue(field, amount))}</strong> <span class="muted">${esc(sourceLabel(src))}${extra}</span></span></label>`;
    return `<div class="editor">
      ${option('original', field.initial, field.sources[0], ', signed 12 Jun 2026')}
      ${option('amended', field.amendment, field.sources[1], ', effective 1 Jul 2026')}
      <label class="lbl" for="edit-note">Reason <span class="muted">(kept with the record)</span></label>
      <textarea id="edit-note" class="input" rows="2" data-draft="note" placeholder="e.g. Amendment §3 replaces §2.2 from 1 Jul 2026">${esc(d.note)}</textarea>
      ${err}
      <div class="editor-actions"><button class="btn primary" data-act="save">Accept</button><button class="btn" data-act="cancel">Cancel</button></div>
    </div>`;
  }
  return `<div class="editor">
    <label class="lbl" for="edit-value">${esc(field.label)}${field.type === 'money' ? ' (ZAR)' : field.type === 'percent' ? ' (% p.a.)' : ''}</label>
    ${inputFor(field, d.value)}
    <label class="lbl" for="edit-note">Note <span class="muted">(optional)</span></label>
    <input id="edit-note" class="input" type="text" data-draft="note" value="${esc(d.note)}">
    ${err}
    <div class="editor-actions"><button class="btn primary" data-act="save">Accept</button><button class="btn" data-act="cancel">Cancel</button></div>
  </div>`;
}

function row(field) {
  const it = item(field);
  const locked = state.status === 'approved';
  const editing = draft?.fieldId === field.id;
  const flag = isOpenFlag(field);
  let action = '';
  if (!locked && !editing) {
    if (it.confirmed) action = `<span class="ok">✓ Accepted</span><button class="link" data-act="undo" data-id="${field.id}">Undo</button>`;
    else if (field.issue) action = `<button class="btn" data-act="edit" data-id="${field.id}">${field.issue === 'missing' ? 'Enter' : field.issue === 'conflict' ? 'Resolve' : 'Check'}</button>`;
    else action = `<button class="btn" data-act="accept" data-id="${field.id}">Accept</button><button class="link" data-act="edit" data-id="${field.id}">Edit</button>`;
  } else if (locked) action = '<span class="ok">✓</span>';
  return `<li class="row${selected === field.id ? ' sel' : ''}${flag ? ' flagged' : ''}${it.confirmed ? ' done' : ''}" data-row="${field.id}">
    <div class="row-main">
      <button class="row-label" data-select="${field.id}">${esc(field.label)}</button>
      <div class="row-value">${valueCell(field)}</div>
      <div class="row-src">${sourceLinks(field)}</div>
      <div class="row-act">${action}</div>
    </div>
    ${flag ? `<p class="flag">${esc(FLAGS[field.issue])}</p>` : ''}
    ${it.note && !editing ? `<p class="note">Note: ${esc(it.note)}</p>` : ''}
    ${editing ? editor(field) : ''}
  </li>`;
}

function termsPane() {
  const progress = reviewProgress(state);
  const approved = state.status === 'approved';
  const flagged = FIELDS.filter(isOpenFlag);
  const rest = FIELDS.filter(f => !isOpenFlag(f));
  const cleanPending = FIELDS.filter(f => !f.issue && !item(f).confirmed && item(f).value === f.initial);
  const left = progress.total - progress.confirmed;

  const top = approved
    ? `<div class="banner ok-banner"><p><strong>Approved</strong> by ${esc(state.approval.reviewer)}, ${esc(dateLabel(state.approval.at))}. Sent to the loan booking system (simulated).</p>
        <p><button class="link" data-act="export">Download record (JSON)</button> · <button class="link" data-act="reopen">Reopen review</button></p></div>`
    : flagged.length
      ? `<h2 class="section-title">Needs your attention <span class="count">${flagged.length}</span></h2><ul class="rows">${flagged.map(row).join('')}</ul>`
      : '';

  return `<section class="terms-pane" aria-label="Extracted terms">
    <div class="terms-scroll">
      ${top}
      <h2 class="section-title">${approved ? 'Approved terms' : flagged.length ? 'Other extracted terms' : 'Extracted terms'}</h2>
      <ul class="rows">${(approved ? FIELDS : rest).map(row).join('')}</ul>
    </div>
    ${approved ? '' : `<footer class="terms-foot">
      <p class="progress"><strong>${progress.confirmed} of ${progress.total}</strong> accepted${left ? ` · ${left} to go` : ' · ready to approve'}</p>
      <div class="foot-actions">
        ${cleanPending.length > 1 ? `<button class="btn" data-act="accept-clean">Accept ${cleanPending.length} unflagged</button>` : ''}
        <button class="btn primary" data-act="approve" ${progress.canApprove ? '' : 'disabled'} title="${progress.canApprove ? '' : 'Accept every term first'}">Approve and send</button>
      </div>
    </footer>`}
  </section>`;
}

/* ---------- Layout ---------- */

function render() {
  const scroll = document.querySelector('.terms-scroll')?.scrollTop ?? 0;
  root.innerHTML = `<header class="topbar">
      <div class="who"><span class="bank">Aurora Bank</span><span class="sep">/</span><span>Loan extraction review</span></div>
      <div class="deal"><strong>${esc(DEAL.borrower)}</strong> <span class="muted">${esc(DEAL.subtitle)} · ${esc(DEAL.id)}</span></div>
      <div class="meta"><span>${esc(DEAL.reviewer)}, ${esc(DEAL.role)}</span><span class="sep">·</span><span class="muted">${state.status === 'approved' ? 'Approved' : storageOk ? 'Draft saved' : 'Draft (not saved)'}</span><button class="link" data-act="reset">Reset demo</button></div>
    </header>
    <main id="main" class="split">${documentPane()}${termsPane()}</main>`;
  const termsScroll = document.querySelector('.terms-scroll');
  if (termsScroll) termsScroll.scrollTop = scroll;
}

function revealHit() {
  const hit = document.getElementById('hit');
  const pane = document.getElementById('doc-scroll');
  if (!hit || !pane) return;
  const top = hit.offsetTop - pane.offsetTop - 80;
  pane.scrollTo({ top: Math.max(0, top), behavior: 'smooth' });
}

function select(fieldId, { show = true } = {}) {
  selected = fieldId;
  const src = highlightTarget();
  if (src) activeDoc = src.document;
  render();
  if (show) revealHit();
}

function openEditor(fieldId) {
  const field = fieldById(fieldId);
  const it = item(field);
  draft = { fieldId, value: it.value, note: it.note, resolution: it.resolution, error: '' };
  select(fieldId);
  const focus = document.querySelector(field.issue === 'conflict' ? '.choice input' : '#edit-value');
  focus?.focus();
  focus?.select?.();
}

function saveDraft() {
  const field = fieldById(draft.fieldId);
  try {
    let next;
    if (field.issue === 'conflict') {
      if (!draft.resolution) throw new Error('Choose which amount applies.');
      next = resolveConflict(state, draft.resolution, draft.note.trim());
    } else {
      next = updateField(state, field.id, { value: draft.value.trim(), note: draft.note.trim() });
    }
    next = confirmField(next, field.id);
    save(next);
    draft = null;
    const nextFlag = FIELDS.find(isOpenFlag);
    select(nextFlag ? nextFlag.id : field.id, { show: Boolean(nextFlag) });
  } catch (error) {
    draft.error = error.message;
    render();
  }
}

/* ---------- Dialogs ---------- */

function dialog(title, body, confirmLabel, onConfirm, danger = false) {
  modal.innerHTML = `<form method="dialog" class="dlg"><h2 id="modal-title">${esc(title)}</h2>${body}
    <div class="dlg-actions"><button class="btn" value="cancel">Cancel</button><button class="btn ${danger ? 'danger' : 'primary'}" value="ok">${esc(confirmLabel)}</button></div></form>`;
  modal.onclose = () => { if (modal.returnValue === 'ok') onConfirm(); };
  modal.showModal();
}

function approveDialog() {
  const changes = FIELDS.filter(f => item(f).value !== f.initial);
  const list = changes.length
    ? `<table class="changes"><thead><tr><th>Term</th><th>AI extracted</th><th>Approved value</th></tr></thead><tbody>${changes.map(f => `<tr><td>${esc(f.label)}</td><td class="muted">${esc(formatValue(f, f.initial))}</td><td>${esc(formatValue(f, item(f).value))}${item(f).note ? `<div class="muted small">${esc(item(f).note)}</div>` : ''}</td></tr>`).join('')}</tbody></table>`
    : '<p>No values were changed from the extraction.</p>';
  dialog('Approve and send to loan booking?',
    `<p>All ${FIELDS.length} terms are accepted. ${changes.length ? `You changed ${changes.length} from what the AI extracted:` : ''}</p>${list}
     <p class="muted small">The record locks once it's sent. Reopening it later means accepting every term again.</p>`,
    'Approve and send', () => { save(approve(state)); draft = null; render(); toast('Approved and sent.'); });
}

function download() {
  const blob = new Blob([JSON.stringify(exportReview(state), null, 2)], { type: 'application/json' });
  const a = Object.assign(document.createElement('a'), { href: URL.createObjectURL(blob), download: `${DEAL.id}-review.json` });
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

/* ---------- Events ---------- */

root.addEventListener('click', event => {
  const t = event.target.closest('button, .clause');
  if (!t) return;

  if (t.dataset.doc) { activeDoc = t.dataset.doc; render(); document.getElementById('doc-scroll').scrollTop = 0; return; }
  if (t.dataset.select) { if (draft && draft.fieldId !== t.dataset.select) draft = null; select(t.dataset.select); return; }
  if (t.dataset.source) {
    const [id, i] = t.dataset.source.split(':');
    const src = fieldById(id).sources[Number(i)];
    selected = id; activeDoc = src.document; render();
    const el = document.querySelector(`.clause[data-paragraph="${src.paragraph}"][data-page="${src.page}"]`);
    if (el) { el.classList.add('hit'); el.id = 'hit'; revealHit(); }
    return;
  }
  if (t.classList.contains('clause')) {
    const match = FIELDS.find(f => f.sources.some(s => s.document === activeDoc && s.paragraph === t.dataset.paragraph));
    if (match) { if (draft && draft.fieldId !== match.id) draft = null; select(match.id, { show: false }); document.querySelector(`[data-row="${match.id}"]`)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }
    return;
  }

  const act = t.dataset.act;
  const id = t.dataset.id;
  try {
    if (act === 'accept') { save(confirmField(state, id)); select(id, { show: false }); }
    else if (act === 'undo') { save(unconfirmField(state, id)); render(); }
    else if (act === 'edit') openEditor(id);
    else if (act === 'cancel') { draft = null; render(); }
    else if (act === 'save') saveDraft();
    else if (act === 'accept-clean') {
      const clean = FIELDS.filter(f => !f.issue && !item(f).confirmed && item(f).value === f.initial);
      dialog(`Accept ${clean.length} unflagged terms?`,
        `<p>Only do this if you've checked them against the documents.</p><ul class="plain">${clean.map(f => `<li><span>${esc(f.label)}</span><span>${esc(formatValue(f, item(f).value))}</span></li>`).join('')}</ul>`,
        `Accept ${clean.length}`, () => { let next = state; for (const f of clean) next = confirmField(next, f.id); save(next); render(); toast(`${clean.length} terms accepted.`); });
    }
    else if (act === 'approve') approveDialog();
    else if (act === 'export') download();
    else if (act === 'reopen') dialog('Reopen this review?', '<p>Values are kept, but every term will need accepting again before it can be re-approved.</p>', 'Reopen', () => { save(reopen(state)); render(); });
    else if (act === 'reset') dialog('Reset the demo?', '<p>This puts the deal back to the original AI extraction, with all three flags open.</p>', 'Reset', () => { save(createState()); draft = null; select('amount'); }, true);
  } catch (error) { toast(error.message); }
});

root.addEventListener('input', event => {
  const key = event.target.dataset.draft;
  if (!draft || !key) return;
  draft[key] = event.target.value;
  if (key === 'resolution') { // show the chosen clause and update the option styling
    const scroll = document.querySelector('.terms-scroll').scrollTop;
    const src = highlightTarget(); activeDoc = src.document; render(); revealHit();
    document.querySelector('.terms-scroll').scrollTop = scroll;
    document.querySelector(`.choice input[value="${draft.resolution}"]`)?.focus();
  }
});

root.addEventListener('keydown', event => {
  if (event.key === 'Enter' && draft && event.target.matches('input.input')) { event.preventDefault(); saveDraft(); }
  if (event.key === 'Escape' && draft) { draft = null; render(); }
});

render();
revealHit();
