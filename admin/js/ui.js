// Small UI helpers shared by every admin view. No dependencies.

const ESC = { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' };
export const esc = (v) => String(v ?? '').replace(/[&<>"']/g, (c) => ESC[c]);

export const $ = (sel, root = document) => root.querySelector(sel);
export const $$ = (sel, root = document) => Array.from(root.querySelectorAll(sel));

const eurFmt = new Intl.NumberFormat('it-IT', { style: 'currency', currency: 'EUR', useGrouping: 'always' });
const eurFmt0 = new Intl.NumberFormat('it-IT', { style: 'currency', currency: 'EUR', maximumFractionDigits: 0, useGrouping: 'always' });
export const eur = (n) => eurFmt.format(Number(n) || 0);
export const eur0 = (n) => eurFmt0.format(Math.round(Number(n) || 0));
export const round2 = (n) => Math.round((Number(n) || 0) * 100) / 100;

export function today() {
  const d = new Date();
  return iso(d);
}
export function iso(d) {
  const p = (x) => String(x).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}
export function addDays(isoDate, days) {
  const d = parseDate(isoDate) || new Date();
  d.setDate(d.getDate() + days);
  return iso(d);
}
export function addMonths(isoDate, months) {
  const d = parseDate(isoDate) || new Date();
  const day = d.getDate();
  d.setDate(1);
  d.setMonth(d.getMonth() + months);
  const last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate();
  d.setDate(Math.min(day, last));
  return iso(d);
}
export function parseDate(s) {
  if (!s || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return null;
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
}
export function daysBetween(a, b) {
  const da = parseDate(a), db = parseDate(b);
  if (!da || !db) return null;
  return Math.round((db - da) / 86400000);
}
export function fdate(s) {
  const d = parseDate(s);
  return d ? d.toLocaleDateString('it-IT', { day: '2-digit', month: '2-digit', year: 'numeric' }) : '';
}
export function fdateLong(s) {
  const d = parseDate(s);
  return d ? d.toLocaleDateString('it-IT', { day: 'numeric', month: 'long', year: 'numeric' }) : '';
}
export function relDays(s) {
  const n = daysBetween(today(), s);
  if (n === null) return '';
  if (n === 0) return 'oggi';
  if (n === 1) return 'domani';
  if (n === -1) return 'ieri';
  return n > 0 ? `tra ${n} giorni` : `${-n} giorni fa`;
}

export function uid() {
  const a = new Uint8Array(10);
  crypto.getRandomValues(a);
  return Array.from(a, (b) => 'abcdefghijklmnopqrstuvwxyz0123456789'[b % 36]).join('');
}

// Elements with data-pct / data-h get a CSS variable (CSP forbids inline style attributes).
export function applyVars(root = document) {
  $$('[data-pct]', root).forEach((el) => el.style.setProperty('--p', Math.max(0, Math.min(100, Number(el.dataset.pct) || 0)) / 100));
  $$('[data-h]', root).forEach((el) => el.style.setProperty('--h', Math.max(0, Math.min(1, Number(el.dataset.h) || 0))));
  $$('[data-i]', root).forEach((el) => el.style.setProperty('--i', Number(el.dataset.i) || 0));
}

/* ---------- Toast ---------- */
export function toast(msg, kind = 'ok') {
  let host = $('#toasts');
  if (!host) {
    host = document.createElement('div');
    host.id = 'toasts';
    host.className = 'toasts';
    host.setAttribute('role', 'status');
    host.setAttribute('aria-live', 'polite');
    document.body.append(host);
  }
  const t = document.createElement('div');
  t.className = `toast toast--${kind}`;
  t.textContent = msg;
  host.append(t);
  setTimeout(() => t.classList.add('is-out'), 3200);
  setTimeout(() => t.remove(), 3700);
}

/* ---------- Dialogs ---------- */
export function confirmDialog(message, { okLabel = 'Conferma', danger = false } = {}) {
  return new Promise((resolve) => {
    const d = document.createElement('dialog');
    d.className = 'dlg dlg--small';
    d.innerHTML = `<form method="dialog" class="dlg-body">
      <p class="dlg-msg">${esc(message)}</p>
      <div class="dlg-actions">
        <button class="btn btn-ghost" value="no">Annulla</button>
        <button class="btn ${danger ? 'btn-danger' : ''}" value="yes">${esc(okLabel)}</button>
      </div></form>`;
    document.body.append(d);
    d.addEventListener('close', () => { resolve(d.returnValue === 'yes'); d.remove(); });
    d.showModal();
  });
}

/* ---------- Schema-driven forms ---------- */
// field: { k, label, type, options, required, full, help, min, max, step, placeholder }
export function fieldHtml(f, value) {
  const v = value ?? f.def ?? '';
  const id = `f-${f.k}`;
  const req = f.required ? ' required' : '';
  const cls = `f${f.full ? ' f--full' : ''}${f.type === 'checkbox' ? ' f--check' : ''}`;
  const help = f.help ? `<small class="f-help">${esc(f.help)}</small>` : '';
  let input;
  switch (f.type) {
    case 'textarea':
      input = `<textarea id="${id}" name="${f.k}" rows="${f.rows || 3}"${req} placeholder="${esc(f.placeholder || '')}">${esc(v)}</textarea>`;
      break;
    case 'select': {
      const opts = (typeof f.options === 'function' ? f.options() : f.options) || [];
      input = `<select id="${id}" name="${f.k}"${req}>${f.required ? '' : '<option value="">-</option>'}${opts
        .map(([ov, ol]) => `<option value="${esc(ov)}"${String(ov) === String(v) ? ' selected' : ''}>${esc(ol)}</option>`)
        .join('')}</select>`;
      break;
    }
    case 'checkbox':
      return `<label class="${cls}" for="${id}"><input type="checkbox" id="${id}" name="${f.k}"${v ? ' checked' : ''}><span>${esc(f.label)}</span>${help}</label>`;
    case 'number':
    case 'money':
      input = `<input type="number" inputmode="decimal" id="${id}" name="${f.k}" value="${esc(v)}" step="${f.step || (f.type === 'money' ? '0.01' : '1')}"${f.min !== undefined ? ` min="${f.min}"` : ''}${f.max !== undefined ? ` max="${f.max}"` : ''}${req}>`;
      break;
    default: {
      // Optional suggestions: f.list = array or function returning an array of strings.
      const list = typeof f.list === 'function' ? f.list() : f.list;
      const dl = list && list.length ? `<datalist id="${id}-list">${list.map((o) => `<option value="${esc(o)}"></option>`).join('')}</datalist>` : '';
      input = `<input type="${f.type || 'text'}" id="${id}" name="${f.k}" value="${esc(v)}"${req} placeholder="${esc(f.placeholder || '')}" autocomplete="off"${dl ? ` list="${id}-list"` : ''}>${dl}`;
    }
  }
  return `<label class="${cls}" for="${id}"><span class="f-label">${esc(f.label)}${f.required ? ' <i aria-hidden="true">*</i>' : ''}</span>${input}${help}</label>`;
}

export function readForm(form, fields) {
  const out = {};
  for (const f of fields) {
    const el = form.elements[f.k];
    if (!el) continue;
    if (f.type === 'checkbox') out[f.k] = el.checked;
    else if (f.type === 'number' || f.type === 'money') out[f.k] = el.value === '' ? null : Number(el.value);
    else out[f.k] = el.value.trim();
  }
  return out;
}

// Opens a modal form. Resolves with the data object or null if cancelled.
export function formDialog({ title, fields, data = {}, okLabel = 'Salva', extra = '' }) {
  return new Promise((resolve) => {
    const d = document.createElement('dialog');
    d.className = 'dlg';
    d.innerHTML = `<form class="dlg-body" novalidate>
      <header class="dlg-head"><h2>${esc(title)}</h2><button type="button" class="dlg-x" data-x aria-label="Chiudi">×</button></header>
      <div class="form-grid">${fields.map((f) => fieldHtml(f, data[f.k])).join('')}</div>
      ${extra}
      <div class="dlg-actions">
        <button type="button" class="btn btn-ghost" data-x>Annulla</button>
        <button type="submit" class="btn">${esc(okLabel)}</button>
      </div></form>`;
    document.body.append(d);
    const form = d.querySelector('form');
    let result = null;
    d.querySelectorAll('[data-x]').forEach((b) => b.addEventListener('click', () => d.close()));
    // Extra buttons (e.g. "Elimina") resolve with { _act: name } instead of the form data.
    d.querySelectorAll('[data-dlg-act]').forEach((b) => b.addEventListener('click', () => { result = { _act: b.dataset.dlgAct }; d.close(); }));
    form.addEventListener('submit', (e) => {
      e.preventDefault();
      if (!form.reportValidity()) return;
      result = readForm(form, fields);
      d.close();
    });
    d.addEventListener('close', () => { resolve(result); d.remove(); });
    d.showModal();
    const first = form.querySelector('input:not([type=checkbox]),select,textarea');
    if (first) first.focus();
  });
}
