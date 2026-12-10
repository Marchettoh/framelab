// All admin pages. Each route: { path, nav, title, render(view, params) -> html, bind(view, params) }.
import * as db from './db.js';
import * as M from './model.js';
import { render } from './app.js';
import {
  $, $$, esc, eur, eur0, fdate, fdateLong, relDays, today, addDays, round2, daysBetween,
  applyVars, toast, confirmDialog, formDialog, fieldHtml, readForm, uid,
} from './ui.js';
import * as AG from './agendly.js';
import * as F from './finance.js';
import * as BR from './brief.js';
import * as CT from './contract.js';
import * as NB from './notes.js';

/* =========================================================
   Shared bits
   ========================================================= */
const pill = (kind, value) => {
  const s = M.statusInfo(kind, value);
  return `<span class="st st--${s.tone}">${esc(s.label)}</span>`;
};
const pl = (n, one, many) => `${n} ${n === 1 ? one : many}`;
const tag = (text, tone = 'muted') => `<span class="st st--${tone}">${esc(text)}</span>`;

function head({ kicker, title, lead = '', actions = '' }) {
  return `<header class="page-head">
    <div>
      <p class="index"><span class="index-num">${esc(kicker[0])}</span> ${esc(kicker[1])}</p>
      <h1>${title}</h1>
      ${lead ? `<p class="page-lead">${lead}</p>` : ''}
    </div>
    ${actions ? `<div class="page-actions">${actions}</div>` : ''}
  </header>`;
}

const empty = (text, action = '') => `<div class="empty"><svg class="empty-mark" aria-hidden="true"><use href="#fl-mark"/></svg><p>${text}</p>${action}</div>`;

// Table that turns into stacked cards on small screens (labels via data-label).
function table(cols, rows, { rowHref, emptyText = 'Niente da mostrare.' } = {}) {
  if (!rows.length) return empty(emptyText);
  return `<div class="tbl-wrap"><table class="tbl">
    <thead><tr>${cols.map((c) => `<th scope="col" class="${c.cls || ''}">${esc(c.label)}</th>`).join('')}</tr></thead>
    <tbody>${rows.map((r, i) => `<tr${rowHref ? ` data-href="${esc(rowHref(r))}" tabindex="0"` : ''} data-i="${Math.min(i, 12)}">${cols
      .map((c) => `<td class="${c.cls || ''}" data-label="${esc(c.label)}">${c.get(r)}</td>`).join('')}</tr>`).join('')}</tbody>
  </table></div>`;
}

function chips(name, options, active) {
  return `<div class="chips" role="group" aria-label="Filtro">${options
    .map(([v, l, n]) => `<button type="button" class="chip${v === active ? ' is-on' : ''}" data-chip="${name}" data-val="${esc(v)}" aria-pressed="${v === active}">${esc(l)}${n !== undefined ? ` <b>${n}</b>` : ''}</button>`)
    .join('')}</div>`;
}

const filters = {}; // remembered per page while the tab is open
function bindListUi(view, page) {
  $$('[data-chip]', view).forEach((b) => b.addEventListener('click', () => { (filters[page] ||= {})[b.dataset.chip] = b.dataset.val; render(); }));
  const s = $('[data-search]', view);
  if (s) {
    s.addEventListener('input', () => {
      (filters[page] ||= {}).q = s.value;
      const q = s.value.trim().toLowerCase();
      $$('tbody tr', view).forEach((tr) => { tr.hidden = q && !tr.textContent.toLowerCase().includes(q); });
    });
    if (s.value) s.dispatchEvent(new Event('input'));
  }
}
const searchBox = (page, label) => `<label class="find"><span class="sr-only">${esc(label)}</span><input type="search" data-search placeholder="${esc(label)}" value="${esc((filters[page] || {}).q || '')}"></label>`;

function bindRows(view) {
  $$('tr[data-href]', view).forEach((tr) => {
    const go = (e) => { if (e.target.closest('button,a,input,select')) return; location.hash = tr.dataset.href; };
    tr.addEventListener('click', go);
    tr.addEventListener('keydown', (e) => { if (e.key === 'Enter') go(e); });
  });
}

function actions(view, map) {
  view.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-act]');
    if (!b || !view.contains(b)) return;
    const fn = map[b.dataset.act];
    if (!fn) return;
    e.preventDefault();
    try { await fn(b.dataset, b); } catch (err) { toast(err.message || 'Operazione non riuscita', 'bad'); }
  });
}

const clientLink = (id) => (db.get('clients', id) ? `<a class="lnk" href="#/clienti/${esc(id)}">${esc(M.clientName(id))}</a>` : '<span class="muted">-</span>');
const due = (date) => {
  if (!date) return '<span class="muted">-</span>';
  const n = daysBetween(today(), date);
  const cls = n < 0 ? 'due due--late' : n <= 7 ? 'due due--soon' : 'due';
  return `<span class="${cls}">${fdate(date)}<small>${relDays(date)}</small></span>`;
};
const bar = (pct, cls = '') => `<span class="bar ${cls}" data-pct="${Number(pct) || 0}" role="img" aria-label="${Math.round(Number(pct) || 0)}%"><i></i></span>`;

/* ---------- Quick-create helpers ---------- */
async function newClient() {
  const data = await formDialog({ title: 'Nuovo cliente', fields: M.clientFields });
  if (!data) return null;
  const c = await db.save('clients', data);
  toast('Cliente salvato');
  return c;
}
async function editClient(id) {
  const c = db.get('clients', id);
  const data = await formDialog({ title: 'Modifica cliente', fields: M.clientFields, data: c });
  if (!data) return;
  await db.save('clients', { ...c, ...data });
  toast('Cliente aggiornato');
  render();
}
function needClients() {
  if (db.all('clients').length) return true;
  toast('Prima aggiungi almeno un cliente', 'warn');
  return false;
}
async function newProject(defaults = {}) {
  if (!needClients()) return;
  const data = await formDialog({ title: 'Nuovo lavoro', fields: M.projectFields(), data: defaults });
  if (!data) return;
  const p = await db.save('projects', { ...data, tranches: [], tasks: [] });
  toast('Lavoro creato');
  location.hash = `#/lavori/${p.id}`;
}
async function newMaintenance(defaults = {}) {
  if (!needClients()) return;
  const data = await formDialog({ title: 'Nuovo contratto di manutenzione', fields: M.maintenanceFields(), data: defaults });
  if (!data) return;
  const m = await db.save('maintenances', { ...data, logs: [] });
  toast('Contratto salvato');
  location.hash = `#/manutenzioni/${m.id}`;
}
async function editInvoice(id, defaults = {}) {
  if (!needClients()) return;
  const s = M.settings();
  const inv = id ? db.get('invoices', id) : { number: M.nextNumber('invoices', 'FT'), dueDate: addDays(today(), s.invoiceDueDays), regime: s.taxRegime, stampCharge: s.stampCharge, ...defaults };
  const f = M.fiscal(inv);
  const fields = M.invoiceFields(inv);
  const pl = s.pricelist || [];
  const pending = formDialog({
    title: id ? `Fattura ${inv.number}` : 'Nuova fattura', fields, data: inv,
    extra: `${pl.length ? `<div class="pick pick--inv"><label for="invFromList" class="sr-only">Compila dal listino</label><select id="invFromList"><option value="">+ Compila dal listino</option>${pl.map((p, i) => `<option value="${i}">${esc(p.name)} · ${eur0(p.price)}</option>`).join('')}</select></div>` : ''}<p class="f-note">Questo è il registro per seguire incassi e scadenze. La fattura elettronica va emessa e inviata allo SdI con il tuo software di fatturazione.${f.forf ? ` Regime forfettario: niente IVA, e sopra ${eur(M.STAMP_THRESHOLD)} va la marca da bollo da 2 €${f.stampCharge ? ', che qui viene addebitata al cliente' : ''}. Dicitura da riportare: "${esc(f.note)}"` : ''}</p>`,
  });
  // Picking a price list item fills description and amount (both stay editable).
  const pick = document.getElementById('invFromList');
  // Shown above the fields, so it is the first thing to use on a new invoice.
  pick?.closest('form').querySelector('.form-grid').before(pick.parentElement);
  pick?.addEventListener('change', () => {
    const p = pl[Number(pick.value)];
    if (!p) return;
    const form = pick.closest('form');
    form.elements.description.value = p.name;
    form.elements.amount.value = p.price;
    pick.value = '';
    form.elements.amount.focus();
  });
  const data = await pending;
  if (!data) return;
  if (data.status === 'pagata' && !data.paidDate) data.paidDate = today();
  await db.save('invoices', { ...inv, ...data });
  toast('Fattura salvata');
  render();
}
async function editDeadline(id, defaults = {}) {
  const d = id ? db.get('deadlines', id) : defaults;
  const data = await formDialog({ title: id ? 'Modifica scadenza' : 'Nuova scadenza', fields: M.deadlineFields(), data: d });
  if (!data) return;
  await db.save('deadlines', { ...d, ...data });
  toast('Scadenza salvata');
  render();
}
async function del(col, id, label, back) {
  if (!(await confirmDialog(`Eliminare ${label}? L'operazione non si può annullare.`, { okLabel: 'Elimina', danger: true }))) return;
  await db.remove(col, id);
  toast('Eliminato');
  if (back) location.hash = back; else render();
}

/* ---------- Agendly ---------- */
const extLink = (e) => (e.href ? `<a href="${e.href}"${e.external ? ' target="_blank" rel="noopener noreferrer"' : ''}>${esc(e.title)}${e.external ? '<span class="sr-only"> (apre Agendly)</span>' : ''}</a>` : `<b>${esc(e.title)}</b>`);
const agTag = '<span class="ag-badge">Agendly</span>';

async function newAppointment(pre = {}) {
  if (!AG.agendlySession()) {
    toast('Prima collega Agendly in Impostazioni', 'warn');
    location.hash = '#/impostazioni';
    return;
  }
  const fields = [
    { k: 'title', label: 'Titolo', required: true, full: true, placeholder: 'es. Call con il cliente' },
    { k: 'type', label: 'Tipo', type: 'select', required: true, options: [['evento', 'Evento (appuntamento)'], ['attivita', 'Attività'], ['promemoria', 'Promemoria']], def: 'evento' },
    { k: 'priority', label: 'Priorità', type: 'select', required: true, options: [['bassa', 'Bassa'], ['media', 'Media'], ['alta', 'Alta'], ['urgente', 'Urgente']], def: 'media' },
    { k: 'date', label: 'Giorno', type: 'date', required: true, def: today() },
    { k: 'time', label: 'Ora di inizio', type: 'time', help: 'Vuota = tutto il giorno' },
    { k: 'endTime', label: 'Ora di fine', type: 'time' },
    { k: 'reminderMinutes', label: 'Notifica', type: 'select', options: [['10', '10 minuti prima'], ['30', '30 minuti prima'], ['60', '1 ora prima'], ['1440', '1 giorno prima']], def: '30' },
    { k: 'clientId', label: 'Cliente', type: 'select', options: M.clientOpts },
    { k: 'description', label: 'Note', type: 'textarea', full: true },
  ];
  const data = await formDialog({
    title: 'Nuovo impegno in Agendly', fields, data: pre, okLabel: 'Aggiungi ad Agendly',
    extra: `<p class="f-note">Va in <b>${esc(AG.targetName())}</b> di Agendly, con la notifica sul telefono. Puoi cambiare agenda in Impostazioni.</p>`,
  });
  if (!data) return;
  if (data.endTime && data.time && data.endTime < data.time) throw new Error('L\'ora di fine è prima dell\'inizio.');
  const c = data.clientId && db.get('clients', data.clientId);
  const lines = [data.description, c && `Cliente: ${c.name}`, c && c.contact && `Referente: ${c.contact}`, c && c.phone && `Tel: ${c.phone}`].filter(Boolean);
  const item = await AG.createAgendlyItem({ ...data, description: lines.join('\n') });
  await db.save('appointments', { itemId: item.id, agendaId: item.agendaId || '', title: item.title, date: item.date, time: item.time || '', clientId: data.clientId || '', projectId: pre.projectId || '', maintenanceId: pre.maintenanceId || '' });
  toast('Impegno aggiunto ad Agendly');
  render();
}

function appointmentsCard(filter) {
  const list = db.all('appointments').filter(filter).sort((a, b) => (b.date + b.time).localeCompare(a.date + a.time));
  const items = new Map(AG.agendlyState().items.map((i) => [i.id, i]));
  return `<section class="card"><div class="card-head"><h2>Impegni ${agTag}</h2><button class="btn-text" data-act="appt">+ Nuovo</button></div>
    ${list.length ? `<ul class="list-mini" role="list">${list.map((a) => {
      const it = items.get(a.itemId);
      const done = it && it.status === 'completato';
      return `<li><a href="${AG.itemUrl({ id: a.itemId })}" target="_blank" rel="noopener noreferrer"><span><b>${esc(it ? it.title : a.title)}</b><small>${fdate(a.date)}${a.time ? ` · ${esc(a.time)}` : ''} · ${relDays(a.date)}</small></span><span class="lm-right">${done ? tag('Fatto', 'ok') : a.date < today() ? tag('Passato', 'muted') : tag('In agenda', 'info')}</span></a></li>`;
    }).join('')}</ul>` : `<p class="muted">${AG.agendlySession() ? 'Nessun impegno.' : 'Collega Agendly in Impostazioni per fissare impegni con notifica.'}</p>`}
  </section>`;
}

/* =========================================================
   Dashboard
   ========================================================= */
function greeting() {
  const h = new Date().getHours();
  return h < 6 ? 'Buonanotte' : h < 13 ? 'Buongiorno' : h < 18 ? 'Buon pomeriggio' : 'Buonasera';
}

function dashboard() {
  const k = M.kpis();
  const months = M.revenueByMonth();
  const max = Math.max(...months.map((m) => m.value), 1);
  const yearTotal = months.reduce((a, m) => a + m.value, 0);
  const upcoming = M.agenda({ from: addDays(today(), -30), to: addDays(today(), 21) }).filter((e) => !e.done).slice(0, 7);
  const working = db.all('projects').filter((p) => ['in-corso', 'in-revisione', 'da-iniziare'].includes(p.status))
    .sort((a, b) => (a.dueDate || '9').localeCompare(b.dueDate || '9')).slice(0, 5);
  const openQ = db.all('quotes').filter((q) => ['bozza', 'inviato'].includes(M.quoteEffectiveStatus(q)))
    .sort((a, b) => (b.date || '').localeCompare(a.date || '')).slice(0, 5);

  const kpi = (label, value, sub, tone = '', href = '') => `<a class="kpi ${tone}" href="${href}"><span class="kpi-label">${label}</span><strong class="kpi-value">${value}</strong><span class="kpi-sub">${sub}</span></a>`;

  return `
  <section class="hero-band on-dark">
    <div class="glow glow-1" aria-hidden="true"></div><div class="glow glow-2" aria-hidden="true"></div>
    <div class="hero-band-grid" aria-hidden="true"></div>
    <div class="hero-band-inner">
      <p class="index"><span class="index-num">00</span> Panoramica</p>
      <h1>${greeting()}. <span class="accent">Ecco lo studio oggi.</span></h1>
      <p class="page-lead">${esc(fdateLong(today()))} · ${pl(k.activeProjects, 'lavoro aperto', 'lavori aperti')}, ${pl(k.openQuotes, 'preventivo in attesa', 'preventivi in attesa')}, ${pl(upcoming.filter((e) => e.date <= addDays(today(), 7)).length, 'scadenza', 'scadenze')} entro 7 giorni.</p>
      <div class="hero-band-actions">
        <a class="btn btn-glow" href="#/preventivi/nuovo">Nuovo preventivo <span class="arrow" aria-hidden="true">→</span></a>
        <button class="btn btn-secondary" data-act="newClient">Nuovo cliente</button>
        <button class="btn btn-secondary" data-act="appt">Nuovo impegno</button>
      </div>
    </div>
  </section>

  <section class="kpis kpis--6" aria-label="Numeri principali">
    ${kpi('Canoni mensili attivi', eur0(k.mrr), `${pl(k.activeMaint, 'contratto', 'contratti')} · ${eur0(k.arr)} l'anno`, 'kpi--accent', '#/manutenzioni')}
    ${kpi('Da incassare', eur0(k.toCollect), k.overdueCount ? `${k.overdueCount} scadute · ${eur0(k.overdue)}` : 'nessuna fattura scaduta', k.overdueCount ? 'kpi--warn' : '', '#/fatture')}
    ${kpi('Incassato quest\'anno', eur0(k.paidYear), 'imponibile, fatture pagate', '', '#/fatture')}
    ${kpi('Preventivi aperti', eur0(k.openQuotesValue), `${k.openQuotes} in attesa${k.winRate !== null ? ` · ${k.winRate}% accettati` : ''}`, '', '#/preventivi')}
    ${kpi('Lavori in corso', String(k.activeProjects), `${pl(k.toIssue, 'fattura', 'fatture')} da emettere`, '', '#/lavori')}
    ${kpi('Clienti attivi', String(k.clients), `${pl(k.leads, 'contatto', 'contatti')} da seguire`, '', '#/clienti')}
  </section>

  <div class="dash-grid">
    <section class="card chart-card" aria-labelledby="ch-t">
      <div class="card-head"><h2 id="ch-t">Incassi ultimi 12 mesi</h2><span class="card-meta">${eur0(yearTotal)} imponibile</span></div>
      ${yearTotal ? `<div class="chart" role="img" aria-label="Grafico degli incassi mensili">${months.map((m, i) => `<div class="col" data-i="${i}"><span class="col-bar" data-h="${m.value / max}"><b>${m.value ? eur0(m.value) : ''}</b></span><small>${esc(m.label)}</small></div>`).join('')}</div>`
        : empty('Quando segni una fattura come pagata, qui compare l\'andamento degli incassi.')}
    </section>

    <section class="card" aria-labelledby="sc-t">
      <div class="card-head"><h2 id="sc-t">Prossime scadenze</h2><a class="lnk" href="#/scadenze">Agenda</a></div>
      ${upcoming.length ? `<ul class="agenda-mini" role="list">${upcoming.map((e) => `<li class="${e.date < today() ? 'is-late' : ''}">
        <span class="ag-date"><b>${e.date.slice(8, 10)}</b>${esc(new Date(e.date).toLocaleDateString('it-IT', { month: 'short' }))}</span>
        <span class="ag-body">${extLink(e)}<small>${e.src === 'agendly' ? `${agTag} ` : ''}${e.time ? `${esc(e.time)} · ` : ''}${esc(e.clientId ? M.clientName(e.clientId) : e.kind)} · ${relDays(e.date)}${e.amount ? ` · ${eur(e.amount)}` : ''}</small></span></li>`).join('')}</ul>`
        : empty('Nessuna scadenza nelle prossime tre settimane.')}
    </section>

    <section class="card" aria-labelledby="lv-t">
      <div class="card-head"><h2 id="lv-t">Lavori aperti</h2><a class="lnk" href="#/lavori">Tutti</a></div>
      ${working.length ? `<ul class="proj-mini" role="list">${working.map((p) => `<li><a href="#/lavori/${p.id}"><span class="pm-top"><b>${esc(p.title)}</b>${pill('project', p.status)}</span>
        <span class="pm-sub">${esc(M.clientName(p.clientId))}${p.dueDate ? ` · consegna ${fdate(p.dueDate)}` : ''}</span>${bar(p.progress)}</a></li>`).join('')}</ul>`
        : empty('Nessun lavoro aperto.', '<button class="btn btn-sm" data-act="newProject">Nuovo lavoro</button>')}
    </section>

    <section class="card" aria-labelledby="pv-t">
      <div class="card-head"><h2 id="pv-t">Preventivi in attesa</h2><a class="lnk" href="#/preventivi">Tutti</a></div>
      ${openQ.length ? `<ul class="list-mini" role="list">${openQ.map((q) => `<li><a href="#/preventivi/${q.id}"><span><b>${esc(q.number)}</b> ${esc(q.title || '')}<small>${esc(M.clientName(q.clientId))} · ${fdate(q.date)}</small></span><span class="lm-right">${eur0(M.quoteTotals(q).taxable)}${pill('quote', M.quoteEffectiveStatus(q))}</span></a></li>`).join('')}</ul>`
        : empty('Nessun preventivo in attesa.', '<a class="btn btn-sm" href="#/preventivi/nuovo">Crea un preventivo</a>')}
    </section>
  </div>`;
}
function bindDashboard(view) {
  applyVars(view);
  actions(view, {
    newClient: async () => { const c = await newClient(); if (c) location.hash = `#/clienti/${c.id}`; },
    newProject: () => newProject(),
    appt: () => newAppointment(),
  });
}

/* =========================================================
   Clienti
   ========================================================= */
function clientsList() {
  const f = filters.clients || {};
  const st = f.status || 'all';
  const all = db.all('clients');
  const rows = all.filter((c) => st === 'all' || c.status === st).sort((a, b) => (a.name || '').localeCompare(b.name || ''));
  const count = (s) => all.filter((c) => c.status === s).length;
  const billed = (id) => db.all('invoices').filter((i) => i.clientId === id && i.status === 'pagata').reduce((a, i) => a + (Number(i.amount) || 0), 0);
  const mrr = (id) => db.all('maintenances').filter((m) => m.clientId === id && m.status === 'attivo').reduce((a, m) => a + M.maintenanceFee(m), 0);
  return head({ kicker: ['01', 'Anagrafiche'], title: 'Clienti', lead: 'Aziende, professionisti e contatti da seguire, con tutto quello che avete fatto insieme.', actions: '<button class="btn" data-act="new">Nuovo cliente</button>' })
    + `<div class="toolbar">${chips('status', [['all', 'Tutti', all.length], ['attivo', 'Attivi', count('attivo')], ['lead', 'Contatti', count('lead')], ['inattivo', 'Inattivi', count('inattivo')]], st)}${searchBox('clients', 'Cerca per nome, città, P.IVA…')}</div>`
    + table([
      { label: 'Cliente', get: (c) => `<b class="cell-title">${esc(c.name)}</b><small class="cell-sub">${esc([c.contact, c.city].filter(Boolean).join(' · '))}</small>` },
      { label: 'Contatti', get: (c) => `${c.email ? `<a class="lnk" href="mailto:${esc(c.email)}">${esc(c.email)}</a>` : ''}${c.phone ? `<small class="cell-sub">${esc(c.phone)}</small>` : ''}` || '-' },
      { label: 'Stato', get: (c) => pill('client', c.status) },
      { label: 'Canone', cls: 'num', get: (c) => (mrr(c.id) ? `${eur0(mrr(c.id))}/mese` : '<span class="muted">-</span>') },
      { label: 'Incassato', cls: 'num', get: (c) => eur0(billed(c.id)) },
    ], rows, { rowHref: (c) => `#/clienti/${c.id}`, emptyText: all.length ? 'Nessun cliente con questo filtro.' : 'Ancora nessun cliente. Aggiungi il primo.' });
}
function bindClients(view) {
  bindListUi(view, 'clients'); bindRows(view);
  actions(view, { new: async () => { const c = await newClient(); if (c) location.hash = `#/clienti/${c.id}`; } });
}

function clientDetail(view, { id }) {
  const c = db.get('clients', id);
  if (!c) return notFound();
  const quotes = db.all('quotes').filter((q) => q.clientId === id).sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  const projects = db.all('projects').filter((p) => p.clientId === id);
  const maint = db.all('maintenances').filter((m) => m.clientId === id);
  const inv = db.all('invoices').filter((i) => i.clientId === id).sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  const paid = inv.filter((i) => i.status === 'pagata').reduce((a, i) => a + (Number(i.amount) || 0), 0);
  const open = inv.filter((i) => i.status === 'emessa').reduce((a, i) => a + M.invoiceTotal(i), 0);
  const info = [
    ['Tipo', c.kind], ['Referente', c.contact], ['Email', c.email && `<a class="lnk" href="mailto:${esc(c.email)}">${esc(c.email)}</a>`],
    ['Telefono', c.phone && `<a class="lnk" href="tel:${esc(c.phone.replace(/\s/g, ''))}">${esc(c.phone)}</a>`],
    ['Sito', c.website && esc(c.website)], ['P.IVA', c.vat], ['Codice fiscale', c.taxCode], ['SDI', c.sdi], ['PEC', c.pec],
    ['Indirizzo', [c.address, [c.zip, c.city, c.province && `(${c.province})`].filter(Boolean).join(' ')].filter(Boolean).join(', ')],
    ['Provenienza', c.source],
  ].filter(([, v]) => v);
  const raw = new Set(['Email', 'Telefono', 'Sito']);
  return `<a class="crumb" href="#/clienti">← Clienti</a>`
    + head({
      kicker: ['01', 'Scheda cliente'], title: esc(c.name), lead: `${pill('client', c.status)}`,
      actions: '<button class="btn btn-secondary" data-act="edit">Modifica</button><button class="btn btn-secondary" data-act="appt">Impegno</button><a class="btn" href="#/preventivi/nuovo?cliente=' + esc(id) + '">Preventivo</a>',
    })
    + `<section class="kpis kpis--3">
        <div class="kpi"><span class="kpi-label">Incassato</span><strong class="kpi-value">${eur0(paid)}</strong><span class="kpi-sub">imponibile</span></div>
        <div class="kpi ${open ? 'kpi--warn' : ''}"><span class="kpi-label">Da incassare</span><strong class="kpi-value">${eur0(open)}</strong><span class="kpi-sub">${M.isForfettario() ? 'totale da ricevere' : 'IVA inclusa'}</span></div>
        <div class="kpi kpi--accent"><span class="kpi-label">Canone</span><strong class="kpi-value">${eur0(maint.filter((m) => m.status === 'attivo').reduce((a, m) => a + M.maintenanceFee(m), 0))}</strong><span class="kpi-sub">al mese</span></div>
      </section>
      ${NB.qaCard(c, M.settings())}
      ${NB.notebookCard(c)}
      <div class="detail-grid">
        <section class="card"><div class="card-head"><h2>Dati</h2></div>
          <dl class="dl">${info.map(([k, v]) => `<div><dt>${k}</dt><dd>${raw.has(k) ? v : esc(v)}</dd></div>`).join('') || '<p class="muted">Nessun dato.</p>'}</dl>
          ${c.notes ? `<p class="notes">${esc(c.notes)}</p>` : ''}
          <div class="card-foot"><button class="btn-text btn-text--danger" data-act="delete">Elimina cliente</button></div>
        </section>
        <div class="stack">
          ${appointmentsCard((a) => a.clientId === id)}
          <section class="card"><div class="card-head"><h2>Lavori</h2><button class="btn-text" data-act="newProject">+ Nuovo</button></div>
            ${projects.length ? `<ul class="proj-mini" role="list">${projects.map((p) => `<li><a href="#/lavori/${p.id}"><span class="pm-top"><b>${esc(p.title)}</b>${pill('project', p.status)}</span><span class="pm-sub">${esc(p.kind || '')}${p.amount ? ` · ${eur0(p.amount)}` : ''}</span>${bar(p.progress)}</a></li>`).join('')}</ul>` : '<p class="muted">Nessun lavoro.</p>'}
          </section>
          <section class="card"><div class="card-head"><h2>Preventivi</h2><a class="btn-text" href="#/preventivi/nuovo?cliente=${esc(id)}">+ Nuovo</a></div>
            ${quotes.length ? `<ul class="list-mini" role="list">${quotes.map((q) => `<li><a href="#/preventivi/${q.id}"><span><b>${esc(q.number)}</b> ${esc(q.title || '')}<small>${fdate(q.date)}</small></span><span class="lm-right">${eur0(M.quoteTotals(q).taxable)}${pill('quote', M.quoteEffectiveStatus(q))}</span></a></li>`).join('')}</ul>` : '<p class="muted">Nessun preventivo.</p>'}
          </section>
          <section class="card"><div class="card-head"><h2>Manutenzioni</h2><button class="btn-text" data-act="newMaint">+ Nuova</button></div>
            ${maint.length ? `<ul class="list-mini" role="list">${maint.map((m) => `<li><a href="#/manutenzioni/${m.id}"><span><b>Piano ${esc(M.PLANS[m.plan]?.label || '')}</b> ${esc(m.domain || m.siteUrl || '')}<small>dal ${fdate(m.startDate)}</small></span><span class="lm-right">${eur0(M.maintenanceFee(m))}/mese${pill('maintenance', m.status)}</span></a></li>`).join('')}</ul>` : '<p class="muted">Nessun contratto.</p>'}
          </section>
          <section class="card"><div class="card-head"><h2>Fatture</h2><button class="btn-text" data-act="newInvoice">+ Nuova</button></div>
            ${inv.length ? `<ul class="list-mini" role="list">${inv.map((i) => `<li><button type="button" data-act="invoice" data-id="${i.id}"><span><b>${esc(i.number)}</b> ${esc(i.description || '')}<small>${fdate(i.date)}</small></span><span class="lm-right">${eur(M.invoiceTotal(i))}${M.invoiceOverdue(i) ? tag('Scaduta', 'bad') : pill('invoice', i.status)}</span></button></li>`).join('')}</ul>` : '<p class="muted">Nessuna fattura.</p>'}
          </section>
        </div>
      </div>`;
}
function bindClient(view, { id }) {
  applyVars(view);
  const cur = () => db.get('clients', id);
  NB.bindNotebook(view, {
    getC: cur,
    upd: async (patch, msg, quiet) => { await db.save('clients', { ...cur(), ...patch }); if (msg) toast(msg); if (!quiet) render(); },
    appt: (pre) => newAppointment(pre),
    getS: M.settings,
    saveS: (patch) => db.save('settings', { ...M.settings(), ...patch }),
    rerender: render,
  });
  actions(view, {
    edit: () => editClient(id),
    delete: () => {
      const linked = ['quotes', 'projects', 'maintenances', 'invoices'].some((c) => db.all(c).some((x) => x.clientId === id));
      if (linked) return toast('Il cliente ha preventivi, lavori o fatture collegati: mettilo "Inattivo" invece di eliminarlo.', 'warn');
      return del('clients', id, 'questo cliente', '#/clienti');
    },
    newProject: () => newProject({ clientId: id }),
    newMaint: () => newMaintenance({ clientId: id }),
    newInvoice: () => editInvoice(null, { clientId: id }),
    invoice: (d) => editInvoice(d.id),
    appt: () => newAppointment({ clientId: id }),
  });
}

/* =========================================================
   Potenziali clienti
   ========================================================= */
const mapsBtn = (p) => {
  const h = M.mapsHref(p.maps);
  return h ? `<a class="maps-btn" href="${esc(h)}" target="_blank" rel="noopener noreferrer">Maps<span class="sr-only"> (apre Google Maps per ${esc(p.name)})</span></a>` : '<span class="muted">-</span>';
};
function prospectsList() {
  const f = filters.prospects || {};
  const st = f.status || 'aperti';
  const all = db.all('prospects');
  const open = (p) => !['cliente', 'non-interessato'].includes(p.status);
  const rows = all.filter((p) => (st === 'all' ? true : st === 'aperti' ? open(p) : p.status === st))
    .sort((a, b) => (a.sector || '').localeCompare(b.sector || '', 'it') || (a.name || '').localeCompare(b.name || '', 'it'));
  const n = (s) => all.filter((p) => p.status === s).length;
  return head({ kicker: ['02', 'Commerciale'], title: 'Potenziali clienti', lead: 'Le attività da contattare: nome, posizione su Maps, ramo e cosa proporre. Quando uno accetta, diventa cliente con un clic.', actions: '<button class="btn" data-act="new">Nuovo potenziale</button>' })
    + (db.isBlocked('prospects') ? `<p class="f-note f-note--warn">${esc(db.RULES_MSG)} Firebase console &gt; Firestore &gt; Regole: incolla il file e premi Pubblica.</p>` : '')
    + `<section class="kpis kpis--3">
        <div class="kpi"><span class="kpi-label">Da contattare</span><strong class="kpi-value">${n('da-contattare')}</strong><span class="kpi-sub">in lista</span></div>
        <div class="kpi kpi--accent"><span class="kpi-label">Interessati</span><strong class="kpi-value">${n('interessato')}</strong><span class="kpi-sub">${pl(n('contattato'), 'contattato', 'contattati')} in attesa</span></div>
        <div class="kpi"><span class="kpi-label">Diventati clienti</span><strong class="kpi-value">${n('cliente')}</strong><span class="kpi-sub">su ${all.length} in lista</span></div>
      </section>`
    + `<div class="toolbar">${chips('status', [['aperti', 'Da seguire', all.filter(open).length], ...M.STATUS.prospect.map(([v, l]) => [v, l, n(v)]), ['all', 'Tutti', all.length]], st)}${searchBox('prospects', 'Cerca nome, ramo, prodotto…')}</div>`
    + table([
      { label: 'Azienda', get: (p) => `<b class="cell-title">${esc(p.name)}</b><small class="cell-sub">${esc(p.sector || '')}${p.phone ? ` · ${esc(p.phone)}` : ''}</small>` },
      { label: 'Da proporre', get: (p) => `<span class="offer">${esc(p.offer || '-')}</span>` },
      { label: 'Stato', get: (p) => pill('prospect', p.status) },
      { label: 'Posizione', get: mapsBtn },
      { label: '', cls: 'act', get: (p) => (p.status === 'cliente' && db.get('clients', p.clientId) ? `<a class="btn-text" href="#/clienti/${esc(p.clientId)}">Scheda cliente</a>` : p.status === 'non-interessato' ? '' : `<button class="btn-text" data-act="convert" data-id="${esc(p.id)}">Diventa cliente</button>`) },
    ], rows, { rowHref: (p) => `#/potenziali/${p.id}`, emptyText: all.length ? 'Nessuno con questo filtro.' : 'Ancora nessun potenziale cliente. Aggiungi il primo: bastano nome, ramo e cosa proporre.' });
}
async function editProspect(id) {
  const p = id ? db.get('prospects', id) : {};
  if (id && !p) return;
  const data = await formDialog({
    title: id ? 'Modifica potenziale cliente' : 'Nuovo potenziale cliente', fields: M.prospectFields(), data: p,
    extra: id ? '<div class="dlg-extra"><button type="button" class="btn-text btn-text--danger" data-dlg-act="delete">Elimina dalla lista</button></div>' : '',
  });
  if (!data) return;
  if (data._act === 'delete') return del('prospects', id, `"${p.name}" dalla lista`);
  await db.save('prospects', { ...p, ...data });
  toast(id ? 'Aggiornato' : 'Aggiunto alla lista');
  render();
}
async function convertProspect(id) {
  const p = db.get('prospects', id);
  if (!p) return;
  const isUrl = /^https?:\/\//i.test(p.maps || '');
  const notes = [`Ramo: ${p.sector || '-'}. Proposto: ${p.offer || '-'}.`, isUrl ? `Maps: ${p.maps}` : '', p.notes || ''].filter(Boolean).join('\n');
  const data = await formDialog({
    title: `${p.name} diventa cliente`, fields: M.clientFields, okLabel: 'Crea cliente',
    data: { name: p.name, phone: p.phone, address: isUrl ? '' : p.maps, status: 'attivo', source: 'contatto-diretto', notes },
  });
  if (!data) return;
  const c = await db.save('clients', data);
  await db.save('prospects', { ...p, status: 'cliente', clientId: c.id });
  toast('Cliente creato');
  location.hash = `#/clienti/${c.id}`;
}
function bindProspects(view, { id } = {}) {
  bindListUi(view, 'prospects');
  $$('tr[data-href]', view).forEach((tr) => {
    const go = (e) => { if (e.target.closest('button,a')) return; editProspect(tr.dataset.href.split('/').pop()); };
    tr.addEventListener('click', go);
    tr.addEventListener('keydown', (e) => { if (e.key === 'Enter') go(e); });
  });
  actions(view, { new: () => editProspect(null), convert: (d) => convertProspect(d.id) });
  if (id && db.get('prospects', id)) { history.replaceState(null, '', '#/potenziali'); editProspect(id); }
}

/* =========================================================
   Preventivi
   ========================================================= */
function quotesList() {
  const f = filters.quotes || {};
  const st = f.status || 'all';
  const all = db.all('quotes');
  const eff = (q) => M.quoteEffectiveStatus(q);
  const rows = all.filter((q) => st === 'all' || eff(q) === st).sort((a, b) => (b.number || '').localeCompare(a.number || ''));
  const n = (s) => all.filter((q) => eff(q) === s).length;
  const value = (s) => all.filter((q) => eff(q) === s).reduce((a, q) => a + M.quoteTotals(q).taxable, 0);
  return head({ kicker: ['03', 'Commerciale'], title: 'Preventivi', lead: 'Dal listino al PDF in pochi clic. Quando il cliente accetta, il preventivo diventa un lavoro con le rate 20/80.', actions: '<a class="btn" href="#/preventivi/nuovo">Nuovo preventivo</a>' })
    + `<section class="kpis kpis--3">
        <div class="kpi"><span class="kpi-label">In attesa di risposta</span><strong class="kpi-value">${eur0(value('inviato'))}</strong><span class="kpi-sub">${n('inviato')} preventivi inviati</span></div>
        <div class="kpi kpi--accent"><span class="kpi-label">Accettati</span><strong class="kpi-value">${eur0(value('accettato'))}</strong><span class="kpi-sub">${n('accettato')} preventivi</span></div>
        <div class="kpi"><span class="kpi-label">In bozza</span><strong class="kpi-value">${eur0(value('bozza'))}</strong><span class="kpi-sub">${n('bozza')} da completare</span></div>
      </section>`
    + `<div class="toolbar">${chips('status', [['all', 'Tutti', all.length], ...M.STATUS.quote.map(([v, l]) => [v, l, n(v)])], st)}${searchBox('quotes', 'Cerca numero, cliente, oggetto…')}</div>`
    + table([
      { label: 'Numero', get: (q) => `<b class="cell-title mono">${esc(q.number)}</b><small class="cell-sub">${fdate(q.date)}</small>` },
      { label: 'Oggetto', get: (q) => `${esc(q.title || '-')}<small class="cell-sub">${esc(M.clientName(q.clientId))}</small>` },
      { label: 'Stato', get: (q) => pill('quote', eff(q)) },
      { label: 'Valido fino al', get: (q) => (eff(q) === 'inviato' ? due(q.validUntil) : `<span class="muted">${fdate(q.validUntil) || '-'}</span>`) },
      { label: 'Imponibile', cls: 'num', get: (q) => `<b>${eur(M.quoteTotals(q).taxable)}</b>` },
    ], rows, { rowHref: (q) => `#/preventivi/${q.id}`, emptyText: all.length ? 'Nessun preventivo con questo filtro.' : 'Ancora nessun preventivo.' });
}
function bindQuotes(view) { bindListUi(view, 'quotes'); bindRows(view); }

let draft = null; // quote being edited
function quoteEditor(view, { id }) {
  const s = M.settings();
  if (id === 'nuovo') {
    if (!db.all('clients').length) {
      draft = null;
      return `<a class="crumb" href="#/preventivi">← Preventivi</a>` + head({ kicker: ['03', 'Nuovo preventivo'], title: 'Prima serve un cliente' })
        + empty('Per creare un preventivo aggiungi prima il cliente.', '<button class="btn" data-act="newClientQ">Nuovo cliente</button>');
    }
    const params = new URLSearchParams(location.hash.split('?')[1] || '');
    if (!draft || draft.id) {
      draft = {
        number: M.nextNumber('quotes', 'PREV'), clientId: params.get('cliente') || '', title: '', kind: 'Sito web',
        date: today(), validUntil: addDays(today(), s.quoteValidityDays), status: 'bozza',
        items: [], discount: 0, regime: s.taxRegime, vatRate: s.vatRate, stampCharge: s.stampCharge, paymentTerms: s.paymentTerms, delivery: s.quoteDelivery, notes: s.quoteNotes,
      };
    } else if (params.get('cliente')) draft.clientId = params.get('cliente');
  } else {
    const q = db.get('quotes', id);
    if (!q) return notFound();
    if (!draft || draft.id !== id) draft = structuredClone(q);
  }
  const q = draft;
  const t = M.quoteTotals(q);
  const isNew = !q.id;
  const fields = [
    { k: 'clientId', label: 'Cliente', type: 'select', required: true, options: M.clientOpts },
    { k: 'title', label: 'Oggetto', required: true, placeholder: 'es. Nuovo sito web aziendale' },
    { k: 'kind', label: 'Tipo di lavoro', type: 'select', required: true, options: M.PROJECT_KINDS.map((k) => [k, k]) },
    { k: 'status', label: 'Stato', type: 'select', required: true, options: M.statusOpts('quote') },
    { k: 'date', label: 'Data', type: 'date', required: true },
    { k: 'validUntil', label: 'Valido fino al', type: 'date' },
  ];
  const pl = s.pricelist || [];
  return `<a class="crumb" href="#/preventivi">← Preventivi</a>`
    + head({
      kicker: ['03', isNew ? 'Nuovo preventivo' : 'Preventivo'], title: `<span class="mono">${esc(q.number)}</span>`,
      lead: isNew ? 'Compila i dati, aggiungi le voci dal listino e salva.' : `${pill('quote', M.quoteEffectiveStatus(q))}${q.projectId && db.get('projects', q.projectId) ? ` <a class="lnk" href="#/lavori/${q.projectId}">Vai al lavoro collegato →</a>` : ''}`,
      actions: `${isNew ? '' : `<a class="btn btn-secondary" href="#/preventivi/${q.id}/stampa">Anteprima e PDF</a>`}<button class="btn" data-act="save">Salva</button>`,
    })
    + `<form id="quoteForm" class="quote-layout" novalidate>
      <section class="card"><div class="card-head"><h2>Dati</h2></div>
        <div class="form-grid">${fields.map((f) => fieldHtml(f, q[f.k])).join('')}</div>
      </section>

      <section class="card items-card"><div class="card-head"><h2>Voci</h2>
        <label class="pick"><span class="sr-only">Aggiungi dal listino</span><select id="fromList"><option value="">+ Aggiungi dal listino</option>${pl.map((p, i) => `<option value="${i}">${esc(p.name)} · ${eur0(p.price)}</option>`).join('')}</select></label></div>
        <div class="items" id="items">
          <div class="items-head" aria-hidden="true"><span>Descrizione</span><span>Q.tà</span><span>Prezzo</span><span>Totale</span><span></span></div>
          ${(q.items || []).map((it, i) => `<div class="item" data-row="${i}">
            <label><span class="sr-only">Descrizione</span><textarea rows="1" data-k="desc" placeholder="Descrizione">${esc(it.desc)}</textarea></label>
            <label><span class="sr-only">Quantità</span><input type="number" step="0.5" min="0" data-k="qty" value="${esc(it.qty)}"></label>
            <label><span class="sr-only">Prezzo unitario</span><input type="number" step="0.01" data-k="price" value="${esc(it.price)}"></label>
            <span class="item-total" data-total>${eur(t.lines[i])}</span>
            <button type="button" class="item-del" data-act="delItem" data-i="${i}" aria-label="Rimuovi voce">×</button>
          </div>`).join('') || '<p class="muted items-empty">Nessuna voce. Aggiungine una dal listino o una libera.</p>'}
        </div>
        <button type="button" class="btn-text" data-act="addItem">+ Voce libera</button>
        <div class="totals">
          <label class="tot-row"><span>Sconto (€)</span><input type="number" step="0.01" min="0" id="discount" value="${esc(q.discount || 0)}"></label>
          <div class="tot-row"><span>Imponibile</span><b id="tTaxable">${eur(t.taxable)}</b></div>
          <label class="tot-row"><span>Regime</span><select id="regime">${M.TAX_REGIMES.map(([v, l]) => `<option value="${v}"${v === M.fiscal(q).regime ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select></label>
          ${t.forf ? `<label class="tot-row tot-check"><span>Bollo a carico del cliente</span><input type="checkbox" id="stampCharge"${M.fiscal(q).stampCharge ? ' checked' : ''}></label>
          <div class="tot-row"><span>Marca da bollo</span><b id="tStamp">${stampText(t)}</b></div>
          <p class="tot-note">Senza IVA, regime forfettario. Il bollo da 2 € serve sopra ${eur(M.STAMP_THRESHOLD)}.</p>`
          : `<label class="tot-row"><span>IVA %</span><input type="number" step="1" min="0" max="100" id="vatRate" value="${esc(q.vatRate ?? 22)}"></label>
          <div class="tot-row"><span>IVA</span><b id="tVat">${eur(t.vat)}</b></div>`}
          <div class="tot-row tot-row--grand"><span>Totale</span><b id="tTotal">${eur(t.total)}</b></div>
        </div>
      </section>

      <section class="card"><div class="card-head"><h2>Condizioni</h2></div>
        <div class="form-grid">
          ${fieldHtml({ k: 'paymentTerms', label: 'Pagamento', type: 'textarea', full: true, rows: 2 }, q.paymentTerms)}
          ${fieldHtml({ k: 'delivery', label: 'Cosa consegno (file sorgente)', type: 'textarea', full: true, rows: 2 }, M.quoteDelivery(q))}
          ${fieldHtml({ k: 'notes', label: 'Note per il cliente', type: 'textarea', full: true, rows: 3 }, q.notes)}
        </div>
        ${isNew ? '' : `<div class="card-foot">
          ${q.status === 'accettato' ? (q.contract ? `<a class="btn btn-sm" href="#/preventivi/${q.id}/contratto">Apri il contratto ${q.contract.status === 'firmato' ? '(firmato)' : ''}</a>` : '<button class="btn btn-sm" data-act="newContract">Crea il contratto</button>') : ''}
          ${q.status === 'accettato' && !(q.projectId && db.get('projects', q.projectId)) ? '<button class="btn btn-sm btn-secondary" data-act="toProject">Crea il lavoro con rate 20/80</button>' : ''}
          ${q.status !== 'accettato' ? '<button class="btn btn-sm btn-secondary" data-act="accept">Segna come accettato</button>' : ''}
          <button class="btn-text" data-act="duplicate">Duplica</button>
          <button class="btn-text btn-text--danger" data-act="delete">Elimina</button>
        </div>`}
      </section>
    </form>`;
}
function stampText(t) {
  if (!t.stampDue) return 'non serve';
  return t.stamp ? eur(t.stamp) : 'a carico tuo';
}
function bindQuote(view, { id }) {
  if (!draft) {
    actions(view, { newClientQ: async () => { const c = await newClient(); if (c) { draft = null; location.hash = `#/preventivi/nuovo?cliente=${c.id}`; render(); } } });
    return;
  }
  const form = $('#quoteForm', view);
  const q = draft;
  const headFields = ['clientId', 'title', 'kind', 'status', 'date', 'validUntil', 'paymentTerms', 'delivery', 'notes'];
  const sync = () => {
    for (const k of headFields) if (form.elements[k]) q[k] = form.elements[k].value;
    q.discount = Number($('#discount', view).value) || 0;
    if ($('#vatRate', view)) q.vatRate = Number($('#vatRate', view).value);
    if ($('#stampCharge', view)) q.stampCharge = $('#stampCharge', view).checked;
    $$('.item', view).forEach((row) => {
      const it = q.items[Number(row.dataset.row)];
      it.desc = row.querySelector('[data-k=desc]').value;
      it.qty = Number(row.querySelector('[data-k=qty]').value) || 0;
      it.price = Number(row.querySelector('[data-k=price]').value) || 0;
    });
    const t = M.quoteTotals(q);
    $$('.item', view).forEach((row, i) => { row.querySelector('[data-total]').textContent = eur(t.lines[i]); });
    $('#tTaxable', view).textContent = eur(t.taxable);
    if ($('#tVat', view)) $('#tVat', view).textContent = eur(t.vat);
    if ($('#tStamp', view)) $('#tStamp', view).textContent = stampText(t);
    $('#tTotal', view).textContent = eur(t.total);
  };
  form.addEventListener('input', sync);
  $('#regime', view).addEventListener('change', (e) => { sync(); q.regime = e.target.value; render(); });
  form.addEventListener('submit', (e) => e.preventDefault());
  $$('textarea[data-k=desc]', view).forEach(autoGrow);
  view.addEventListener('input', (e) => { if (e.target.matches('textarea[data-k=desc]')) autoGrow(e.target); });
  $('#fromList', view).addEventListener('change', (e) => {
    const p = (M.settings().pricelist || [])[Number(e.target.value)];
    if (!p) return;
    sync();
    q.items.push({ desc: p.name, qty: 1, price: p.price });
    render();
    const rows = $$('.item', $('#view'));
    rows[rows.length - 1]?.querySelector('[data-k=qty]')?.focus();
  });
  const persist = async (extra = {}) => {
    sync();
    if (!q.clientId) throw new Error('Scegli il cliente.');
    if (!q.title.trim()) throw new Error('Scrivi l\'oggetto del preventivo.');
    q.items = q.items.filter((it) => it.desc.trim() || it.price);
    const saved = await db.save('quotes', { ...q, ...extra });
    draft = structuredClone(saved);
    return saved;
  };
  actions(view, {
    addItem: () => { sync(); q.items.push({ desc: '', qty: 1, price: 0 }); render(); const rows = $$('.item textarea', $('#view')); rows[rows.length - 1]?.focus(); },
    delItem: (d) => { sync(); q.items.splice(Number(d.i), 1); render(); },
    save: async () => { const s = await persist(); toast('Preventivo salvato'); if (id === 'nuovo') location.hash = `#/preventivi/${s.id}`; else render(); },
    accept: async () => { await persist({ status: 'accettato' }); toast('Preventivo accettato: ora puoi creare il contratto'); render(); },
    newContract: async () => { const s = await persist(); if (await createContract(s)) location.hash = `#/preventivi/${s.id}/contratto`; },
    toProject: async () => { const s = await persist(); const p = await M.projectFromQuote(s); draft = null; toast('Lavoro creato con le rate 20/80'); location.hash = `#/lavori/${p.id}`; },
    duplicate: async () => {
      sync();
      const copy = { ...structuredClone(q), id: undefined, createdAt: undefined, projectId: '', number: M.nextNumber('quotes', 'PREV'), status: 'bozza', date: today(), validUntil: addDays(today(), M.settings().quoteValidityDays) };
      const s = await db.save('quotes', copy);
      toast('Preventivo duplicato');
      location.hash = `#/preventivi/${s.id}`;
    },
    delete: () => del('quotes', id, `il preventivo ${q.number}`, '#/preventivi'),
  });
}
function autoGrow(el) { el.style.setProperty('height', 'auto'); el.style.setProperty('height', `${el.scrollHeight}px`); }

function quotePrint(view, { id }) {
  const q = db.get('quotes', id);
  if (!q) return notFound();
  const s = M.settings();
  const c = db.get('clients', q.clientId) || {};
  const t = M.quoteTotals(q);
  const miss = (v, label) => (v ? esc(v) : `<span class="todo">[${label} da inserire in Impostazioni]</span>`);
  return `<div class="print-bar no-print"><a class="crumb" href="#/preventivi/${esc(id)}">← Torna al preventivo</a><button class="btn" data-act="print">Stampa o salva PDF</button></div>
  <article class="doc" aria-label="Anteprima del preventivo">
    <header class="doc-head">
      <div class="doc-brand"><svg class="brand-mark" aria-hidden="true"><use href="#fl-mark"/></svg><span class="brand-word">FRAME LAB</span></div>
      <div class="doc-company">
        <b>${esc(s.company)}</b><br>${esc(s.address)}<br>P.IVA ${miss(s.vat, 'P.IVA')}<br>${esc(s.email)} · ${esc(s.phone)}${s.pec ? `<br>PEC ${esc(s.pec)}` : ''}
      </div>
    </header>
    <div class="doc-meta">
      <div><p class="doc-kicker">Preventivo</p><h1 class="doc-title">${esc(q.title || '')}</h1>
        <p class="doc-num">N. <b>${esc(q.number)}</b> · ${fdateLong(q.date)}${q.validUntil ? ` · valido fino al ${fdateLong(q.validUntil)}` : ''}</p></div>
      <div class="doc-to"><p class="doc-kicker">Spettabile</p><b>${esc(c.name || '')}</b>${c.contact ? `<br>c.a. ${esc(c.contact)}` : ''}${c.address ? `<br>${esc(c.address)}` : ''}${c.city ? `<br>${esc([c.zip, c.city, c.province && `(${c.province})`].filter(Boolean).join(' '))}` : ''}${c.vat ? `<br>P.IVA ${esc(c.vat)}` : ''}${c.taxCode && !c.vat ? `<br>C.F. ${esc(c.taxCode)}` : ''}</div>
    </div>
    <table class="doc-table">
      <thead><tr><th scope="col">Descrizione</th><th scope="col" class="num">Q.tà</th><th scope="col" class="num">Prezzo</th><th scope="col" class="num">Totale</th></tr></thead>
      <tbody>${(q.items || []).map((it, i) => `<tr><td>${esc(it.desc).replace(/\n/g, '<br>')}</td><td class="num">${esc(it.qty)}</td><td class="num">${eur(it.price)}</td><td class="num">${eur(t.lines[i])}</td></tr>`).join('')}</tbody>
    </table>
    <div class="doc-totals">
      ${t.discount ? `<div><span>Subtotale</span><b>${eur(t.subtotal)}</b></div><div><span>Sconto</span><b>- ${eur(t.discount)}</b></div>` : ''}
      <div><span>Imponibile</span><b>${eur(t.taxable)}</b></div>
      ${t.forf ? (t.stamp ? `<div><span>Marca da bollo</span><b>${eur(t.stamp)}</b></div>` : '') : `<div><span>IVA ${esc(t.rate)}%</span><b>${eur(t.vat)}</b></div>`}
      <div class="doc-grand"><span>Totale</span><b>${eur(t.total)}</b></div>
    </div>
    ${t.forf ? `<p class="doc-legal">${esc(t.note)}${t.stampDue ? ' Imposta di bollo da 2 € assolta in modo virtuale sulla fattura.' : ''}</p>` : ''}
    ${q.paymentTerms ? `<section class="doc-sec"><h2>Pagamento</h2><p>${esc(q.paymentTerms)}</p>${s.iban ? `<p>IBAN ${esc(s.iban)}</p>` : ''}</section>` : ''}
    ${M.quoteDelivery(q) ? `<section class="doc-sec"><h2>Cosa consegno</h2><p>${esc(M.quoteDelivery(q)).replace(/\n/g, '<br>')}</p></section>` : ''}
    ${q.notes ? `<section class="doc-sec"><h2>Note</h2><p>${esc(q.notes).replace(/\n/g, '<br>')}</p></section>` : ''}
    <footer class="doc-sign"><div><p class="doc-kicker">Per Frame Lab</p><span class="sign-line"></span></div><div><p class="doc-kicker">Per accettazione</p><span class="sign-line"></span></div></footer>
    <p class="doc-foot">${esc(s.company)} · ${esc(s.website)} · Ideas into reality.</p>
  </article>`;
}
function bindPrint(view) { actions(view, { print: () => window.print() }); }

/* =========================================================
   Contratto dal preventivo
   ========================================================= */
async function contractParams(q, title) {
  const client = db.get('clients', q.clientId) || {};
  const cur = { ...CT.contractDefaults(q, client), ...(q.contract?.params || {}) };
  const data = await formDialog({ title, fields: CT.contractFields(), data: cur, okLabel: 'Genera il contratto',
    extra: '<p class="f-note">Il testo parte dalle bozze di contratto di Frame Lab ed è da far rivedere a un avvocato prima di usarlo. Dati dello studio da Impostazioni, prezzi e voci dal preventivo.</p>' });
  return data;
}
async function createContract(q) {
  const params = await contractParams(q, `Contratto per ${q.number}`);
  if (!params) return false;
  await db.save('quotes', { ...db.get('quotes', q.id), contract: { number: CT.nextContractNumber(), date: today(), status: 'bozza', params } });
  toast('Contratto creato');
  return true;
}
function contractPage(view, { id }) {
  const q = db.get('quotes', id);
  if (!q || !q.contract) return notFound();
  const client = db.get('clients', q.clientId) || {};
  const c = q.contract;
  const st = CT.STATUS.find(([v]) => v === c.status) || CT.STATUS[0];
  return `<div class="print-bar no-print"><a class="crumb" href="#/preventivi/${esc(id)}">← Torna al preventivo</a>
      <span class="ct-actions"><span class="st st--${st[2]}">${esc(st[1])}${c.status === 'firmato' && c.signedDate ? ` il ${fdate(c.signedDate)}` : ''}</span>
      <button class="btn btn-secondary" data-act="params">Modifica le condizioni</button>
      ${c.status === 'bozza' ? '<button class="btn btn-secondary" data-act="sent">Segna come inviato</button>' : ''}
      ${c.status !== 'firmato' ? '<button class="btn btn-secondary" data-act="signed">Segna come firmato</button>' : '<button class="btn btn-secondary" data-act="unsign">Riapri</button>'}
      <button class="btn" data-act="print">Stampa o salva PDF</button></span></div>
    <p class="f-note no-print">Bozza da far rivedere a un avvocato. Per firmare: salva il PDF e mandalo al cliente; si firma a mano (due firme: contratto e clausole) oppure con firma digitale o firma elettronica avanzata. ${c.signMethod ? `Firmato con: ${esc((CT.SIGN_METHODS.find(([v]) => v === c.signMethod) || [, ''])[1])}.` : ''}</p>`
    + CT.contractDoc(q, client);
}
function bindContract(view, { id }) {
  const q = () => db.get('quotes', id);
  const upd = async (patch, msg) => { const cur = q(); await db.save('quotes', { ...cur, contract: { ...cur.contract, ...patch } }); if (msg) toast(msg); render(); };
  actions(view, {
    print: () => window.print(),
    params: async () => { const p = await contractParams(q(), 'Condizioni del contratto'); if (p) await upd({ params: p }, 'Contratto aggiornato'); },
    sent: () => upd({ status: 'inviato', sentDate: today() }, 'Segnato come inviato'),
    unsign: () => upd({ status: 'inviato', signedDate: '', signMethod: '' }),
    signed: async () => {
      const d = await formDialog({ title: 'Contratto firmato', okLabel: 'Salva', data: { signedDate: today(), signMethod: 'digitale' }, fields: [
        { k: 'signedDate', label: 'Data della firma', type: 'date', required: true },
        { k: 'signMethod', label: 'Come è stato firmato', type: 'select', required: true, options: CT.SIGN_METHODS },
        { k: 'signNote', label: 'Dove si trova il file firmato', full: true, placeholder: 'es. cartella del cliente sul PC, e-mail del 5 dicembre' },
      ] });
      if (d) await upd({ status: 'firmato', ...d }, 'Contratto firmato');
    },
  });
}

/* =========================================================
   Lavori
   ========================================================= */
function projectsList() {
  const f = filters.projects || {};
  const st = f.status || 'aperti';
  const all = db.all('projects');
  const openSet = ['da-iniziare', 'in-corso', 'in-revisione'];
  const rows = all.filter((p) => st === 'all' || (st === 'aperti' ? openSet.includes(p.status) : p.status === st))
    .sort((a, b) => (a.dueDate || '9999').localeCompare(b.dueDate || '9999'));
  const n = (s) => all.filter((p) => p.status === s).length;
  return head({ kicker: ['04', 'Produzione'], title: 'Lavori', lead: 'Siti, web app e gestionali in corso: avanzamento, consegne, attività e rate di pagamento.', actions: '<button class="btn" data-act="new">Nuovo lavoro</button>' })
    + `<div class="toolbar">${chips('status', [['aperti', 'Aperti', all.filter((p) => openSet.includes(p.status)).length], ...M.STATUS.project.map(([v, l]) => [v, l, n(v)]), ['all', 'Tutti', all.length]], st)}${searchBox('projects', 'Cerca lavoro o cliente…')}</div>`
    + (rows.length ? `<div class="proj-grid">${rows.map((p, i) => {
      const paid = M.projectPaid(p);
      const tasks = p.tasks || [];
      return `<a class="card proj-card" href="#/lavori/${p.id}" data-i="${Math.min(i, 12)}">
        <span class="pc-top"><small>${esc(p.kind || '')}</small>${pill('project', p.status)}</span>
        <b class="pc-title">${esc(p.title)}</b>
        <span class="pc-client">${esc(M.clientName(p.clientId))}</span>
        ${bar(p.progress)}
        <span class="pc-meta"><span>${Math.round(p.progress || 0)}%${tasks.length ? ` · ${tasks.filter((x) => x.done).length}/${tasks.length} attività` : ''}</span><span>${p.dueDate ? `consegna ${fdate(p.dueDate)}` : ''}</span></span>
        ${p.amount ? `<span class="pc-money"><span>${eur0(paid)} incassati</span><span>su ${eur0(p.amount)}</span></span>` : ''}
      </a>`;
    }).join('')}</div>` : empty(all.length ? 'Nessun lavoro con questo filtro.' : 'Ancora nessun lavoro. Crealo da un preventivo accettato o da qui.'));
}
function bindProjects(view) {
  bindListUi(view, 'projects'); applyVars(view);
  const s = $('[data-search]', view);
  s.addEventListener('input', () => { const q = s.value.trim().toLowerCase(); $$('.proj-card', view).forEach((c) => { c.hidden = q && !c.textContent.toLowerCase().includes(q); }); });
  actions(view, { new: () => newProject() });
}

function projectDetail(view, { id }) {
  const p = db.get('projects', id);
  if (!p) return notFound();
  const tr = p.tranches || [];
  const tasks = p.tasks || [];
  const paid = M.projectPaid(p);
  const quote = p.quoteId && db.get('quotes', p.quoteId);
  const maint = db.all('maintenances').filter((m) => m.projectId === id);
  return `<a class="crumb" href="#/lavori">← Lavori</a>`
    + head({
      kicker: ['04', esc(p.kind || 'Lavoro')], title: esc(p.title),
      lead: `${pill('project', p.status)} ${clientLink(p.clientId)}${quote ? ` · da <a class="lnk" href="#/preventivi/${quote.id}">${esc(quote.number)}</a>` : ''}${quote?.contract ? ` · <a class="lnk" href="#/preventivi/${quote.id}/contratto">contratto ${quote.contract.status === 'firmato' ? 'firmato' : 'da firmare'}</a>` : ''}`,
      actions: '<button class="btn btn-secondary" data-act="appt">Impegno</button><button class="btn btn-secondary" data-act="edit">Modifica</button>',
    })
    + `<section class="card progress-card">
        <div class="pg-row"><div><span class="kpi-label">Avanzamento</span><strong class="pg-num">${Math.round(p.progress || 0)}%</strong></div>
          <label class="pg-range"><span class="sr-only">Avanzamento</span><input type="range" min="0" max="100" step="5" value="${Number(p.progress) || 0}" id="progress"></label></div>
        ${bar(p.progress, 'bar--big')}
        <dl class="dl dl--inline">
          <div><dt>Inizio</dt><dd>${fdate(p.startDate) || '-'}</dd></div>
          <div><dt>Consegna prevista</dt><dd>${p.dueDate ? due(p.dueDate) : '-'}</dd></div>
          <div><dt>Importo</dt><dd>${p.amount ? eur(p.amount) : '-'}</dd></div>
          <div><dt>Incassato</dt><dd>${eur(paid)}</dd></div>
          ${p.url ? `<div><dt>Online</dt><dd><a class="lnk" href="${esc(/^https?:\/\//.test(p.url) ? p.url : `https://${p.url}`)}" target="_blank" rel="noopener noreferrer">${esc(p.url)}</a></dd></div>` : ''}
          ${p.repo ? `<div><dt>Repository</dt><dd>${esc(p.repo)}</dd></div>` : ''}
        </dl>
        ${p.status !== 'consegnato' ? '<div class="card-foot"><button class="btn btn-sm" data-act="deliver">Segna come consegnato</button></div>' : ''}
      </section>
      <div class="detail-grid detail-grid--even">
        <section class="card"><div class="card-head"><h2>Rate di pagamento</h2><button class="btn-text" data-act="addTranche">+ Rata</button></div>
          ${tr.length ? `<ul class="tranches" role="list">${tr.map((t, i) => {
            const inv = t.invoiceId && db.get('invoices', t.invoiceId);
            return `<li class="${t.paid ? 'is-paid' : ''}">
              <label class="tick"><input type="checkbox" data-act="payTranche" data-i="${i}"${t.paid ? ' checked' : ''}><span class="sr-only">Pagata</span></label>
              <span class="tr-body"><b>${esc(t.label)}</b><small>${t.dueDate ? `entro ${fdate(t.dueDate)}` : 'data da definire'}${inv ? ` · fattura ${esc(inv.number)}` : ''}</small></span>
              <span class="tr-amt">${eur(t.amount)}</span>
              <span class="tr-acts">${!inv ? `<button class="btn-text" data-act="invoiceTranche" data-i="${i}">Fattura</button>` : ''}<button class="btn-text" data-act="editTranche" data-i="${i}">Modifica</button><button class="item-del" data-act="delTranche" data-i="${i}" aria-label="Rimuovi rata">×</button></span>
            </li>`;
          }).join('')}</ul>` : '<p class="muted">Nessuna rata. Aggiungile o crea il lavoro da un preventivo accettato.</p>'}
        </section>
        <section class="card"><div class="card-head"><h2>Attività</h2><span class="card-meta">${tasks.filter((x) => x.done).length}/${tasks.length}</span></div>
          <ul class="tasks" role="list">${tasks.map((x, i) => `<li class="${x.done ? 'is-done' : ''}"><label class="tick"><input type="checkbox" data-act="toggleTask" data-i="${i}"${x.done ? ' checked' : ''}><span>${esc(x.text)}</span></label><button class="item-del" data-act="delTask" data-i="${i}" aria-label="Rimuovi attività">×</button></li>`).join('')}</ul>
          <form class="add-line" id="taskForm"><label><span class="sr-only">Nuova attività</span><input name="t" placeholder="Nuova attività, es. Bozza grafica home" autocomplete="off"></label><button class="btn btn-sm">Aggiungi</button></form>
        </section>
      </div>
      ${BR.briefCards(p, db.get('clients', p.clientId) || {})}
      ${p.notes ? `<section class="card"><div class="card-head"><h2>Note</h2></div><p class="notes">${esc(p.notes)}</p></section>` : ''}
      ${appointmentsCard((a) => a.projectId === id)}
      <section class="card"><div class="card-head"><h2>Dopo la consegna</h2></div>
        ${maint.length ? `<ul class="list-mini" role="list">${maint.map((m) => `<li><a href="#/manutenzioni/${m.id}"><span><b>Manutenzione ${esc(M.PLANS[m.plan]?.label || '')}</b><small>dal ${fdate(m.startDate)}</small></span><span class="lm-right">${eur0(M.maintenanceFee(m))}/mese${pill('maintenance', m.status)}</span></a></li>`).join('')}</ul>`
          : '<p class="muted">Nessun contratto di manutenzione collegato.</p><div class="card-foot"><button class="btn btn-sm btn-secondary" data-act="newMaint">Attiva la manutenzione</button></div>'}
        <div class="card-foot"><button class="btn-text btn-text--danger" data-act="delete">Elimina lavoro</button></div>
      </section>`;
}
function bindProject(view, { id }) {
  applyVars(view);
  const p = () => db.get('projects', id);
  const upd = async (patch, msg, quiet) => { await db.save('projects', { ...p(), ...patch }); if (msg) toast(msg); if (!quiet) render(); };
  BR.bindBrief(view, p, () => db.get('clients', p().clientId) || {}, upd);
  const trancheFields = [
    { k: 'label', label: 'Descrizione', required: true, full: true },
    { k: 'amount', label: M.netLabel('Importo'), type: 'money', required: true },
    { k: 'dueDate', label: 'Scadenza', type: 'date' },
    { k: 'paid', label: 'Pagata', type: 'checkbox' },
  ];
  $('#progress', view).addEventListener('change', (e) => upd({ progress: Number(e.target.value) }, 'Avanzamento aggiornato'));
  $('#progress', view).addEventListener('input', (e) => { $('.pg-num', view).textContent = `${e.target.value}%`; const b = $('.bar--big', view); b.dataset.pct = e.target.value; applyVars(b.parentNode); });
  $('#taskForm', view).addEventListener('submit', (e) => {
    e.preventDefault();
    const v = e.target.t.value.trim();
    if (v) upd({ tasks: [...(p().tasks || []), { text: v, done: false }] });
  });
  view.addEventListener('change', (e) => {
    const b = e.target.closest('[data-act=toggleTask],[data-act=payTranche]');
    if (!b) return;
    const i = Number(b.dataset.i);
    if (b.dataset.act === 'toggleTask') { const tasks = structuredClone(p().tasks || []); tasks[i].done = b.checked; upd({ tasks }); }
    else { const tranches = structuredClone(p().tranches || []); tranches[i].paid = b.checked; upd({ tranches }, b.checked ? 'Rata segnata come pagata' : null); }
  });
  actions(view, {
    edit: async () => { const data = await formDialog({ title: 'Modifica lavoro', fields: M.projectFields(), data: p() }); if (data) upd(data, 'Lavoro aggiornato'); },
    deliver: () => upd({ status: 'consegnato', progress: 100, deliveredDate: today() }, 'Lavoro consegnato. Ottimo!'),
    delTask: (d) => { const tasks = structuredClone(p().tasks || []); tasks.splice(Number(d.i), 1); upd({ tasks }); },
    addTranche: async () => { const t = await formDialog({ title: 'Nuova rata', fields: trancheFields }); if (t) upd({ tranches: [...(p().tranches || []), t] }, 'Rata aggiunta'); },
    editTranche: async (d) => {
      const tranches = structuredClone(p().tranches || []);
      const t = await formDialog({ title: 'Modifica rata', fields: trancheFields, data: tranches[d.i] });
      if (t) { tranches[d.i] = { ...tranches[d.i], ...t }; upd({ tranches }, 'Rata aggiornata'); }
    },
    delTranche: async (d) => {
      if (!(await confirmDialog('Rimuovere questa rata?', { okLabel: 'Rimuovi', danger: true }))) return;
      const tranches = structuredClone(p().tranches || []); tranches.splice(Number(d.i), 1); upd({ tranches }, 'Rata rimossa');
    },
    invoiceTranche: async (d) => {
      const pr = p();
      const tranches = structuredClone(pr.tranches || []);
      const t = tranches[d.i];
      const inv = await M.invoiceFor({ clientId: pr.clientId, description: `${pr.title}: ${t.label}`, amount: t.amount, source: 'lavoro', refId: pr.id });
      tranches[d.i].invoiceId = inv.id;
      await upd({ tranches }, `Fattura ${inv.number} creata (da emettere)`);
    },
    newMaint: () => newMaintenance({ clientId: p().clientId, projectId: id, siteUrl: p().url || '' }),
    appt: () => newAppointment({ clientId: p().clientId, projectId: id, title: `${p().title}: ` }),
    delete: () => del('projects', id, 'questo lavoro', '#/lavori'),
  });
}

/* =========================================================
   Manutenzioni
   ========================================================= */
function maintList() {
  const f = filters.maint || {};
  const st = f.status || 'attivo';
  const all = db.all('maintenances');
  const rows = all.filter((m) => st === 'all' || m.status === st).sort((a, b) => (M.maintenanceRenewal(a) || '').localeCompare(M.maintenanceRenewal(b) || ''));
  const active = all.filter((m) => m.status === 'attivo');
  const mrr = active.reduce((a, m) => a + M.maintenanceFee(m), 0);
  const base = active.filter((m) => m.plan === 'base').length;
  const plus = active.filter((m) => m.plan === 'plus').length;
  return head({ kicker: ['05', 'Ricorrenti'], title: 'Manutenzioni', lead: 'Canoni Base (30 €/mese) e Plus (60 €/mese), minimo 12 mesi. Rinnovi, domini, ore usate e interventi.', actions: '<button class="btn" data-act="new">Nuovo contratto</button>' })
    + `<section class="kpis kpis--3">
        <div class="kpi kpi--accent"><span class="kpi-label">Entrate ricorrenti</span><strong class="kpi-value">${eur0(mrr)}<small>/mese</small></strong><span class="kpi-sub">${eur0(mrr * 12)} l'anno</span></div>
        <div class="kpi"><span class="kpi-label">Contratti attivi</span><strong class="kpi-value">${active.length}</strong><span class="kpi-sub">${base} Base · ${plus} Plus · ${active.length - base - plus} altri</span></div>
        <div class="kpi"><span class="kpi-label">Rinnovi entro 60 giorni</span><strong class="kpi-value">${active.filter((m) => M.isSoon(M.maintenanceRenewal(m), 60)).length}</strong><span class="kpi-sub">domini in scadenza: ${active.filter((m) => M.isSoon(m.domainExpiry, 60)).length}</span></div>
      </section>`
    + `<div class="toolbar">${chips('status', [...M.STATUS.maintenance.map(([v, l]) => [v, l, all.filter((m) => m.status === v).length]), ['all', 'Tutti', all.length]], st)}${searchBox('maint', 'Cerca cliente o dominio…')}</div>`
    + table([
      { label: 'Cliente', get: (m) => `<b class="cell-title">${esc(M.clientName(m.clientId))}</b><small class="cell-sub">${esc(m.domain || m.siteUrl || '')}</small>` },
      { label: 'Piano', get: (m) => `${tag(M.PLANS[m.plan]?.label || m.plan, m.plan === 'plus' ? 'accent' : 'info')}<small class="cell-sub">fattura ${esc(m.billing || '')}</small>` },
      { label: 'Ore del mese', get: (m) => { const inc = M.PLANS[m.plan]?.minutes || 0; const used = M.maintenanceMinutesThisMonth(m); return inc ? `${bar(used / inc * 100, used > inc ? 'bar--over' : '')}<small class="cell-sub">${fmtMin(used)} di ${fmtMin(inc)}</small>` : `<small class="cell-sub">${fmtMin(used)}</small>`; } },
      { label: 'Rinnovo', get: (m) => due(M.maintenanceRenewal(m)) },
      { label: 'Canone', cls: 'num', get: (m) => `<b>${eur0(M.maintenanceFee(m))}</b><small class="cell-sub">al mese</small>` },
    ], rows, { rowHref: (m) => `#/manutenzioni/${m.id}`, emptyText: all.length ? 'Nessun contratto con questo filtro.' : 'Ancora nessun contratto di manutenzione.' });
}
const fmtMin = (m) => { m = Math.round(Number(m) || 0); const h = Math.floor(m / 60); return h ? `${h} h${m % 60 ? ` ${m % 60} min` : ''}` : `${m} min`; };
function bindMaintList(view) { bindListUi(view, 'maint'); bindRows(view); applyVars(view); actions(view, { new: () => newMaintenance() }); }

function maintDetail(view, { id }) {
  const m = db.get('maintenances', id);
  if (!m) return notFound();
  const plan = M.PLANS[m.plan] || M.PLANS.custom;
  const used = M.maintenanceMinutesThisMonth(m);
  const fee = M.maintenanceFee(m);
  const months = M.BILLING_MONTHS[m.billing] || 12;
  const logs = (m.logs || []).slice().sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  const inv = db.all('invoices').filter((i) => i.source === 'manutenzione' && i.refId === id).sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  const proj = m.projectId && db.get('projects', m.projectId);
  return `<a class="crumb" href="#/manutenzioni">← Manutenzioni</a>`
    + head({
      kicker: ['05', 'Contratto di manutenzione'], title: `Piano ${esc(plan.label)} · ${esc(M.clientName(m.clientId))}`,
      lead: `${pill('maintenance', m.status)} ${clientLink(m.clientId)}${proj ? ` · <a class="lnk" href="#/lavori/${proj.id}">${esc(proj.title)}</a>` : ''}`,
      actions: '<button class="btn btn-secondary" data-act="edit">Modifica</button><button class="btn btn-secondary" data-act="appt">Impegno</button><button class="btn" data-act="log">Registra intervento</button>',
    })
    + `<section class="kpis kpis--3">
        <div class="kpi kpi--accent"><span class="kpi-label">Canone</span><strong class="kpi-value">${eur(fee)}<small>/mese</small></strong><span class="kpi-sub">fattura ${esc(m.billing)}: ${eur(fee * months)}</span></div>
        <div class="kpi ${plan.minutes && used > plan.minutes ? 'kpi--warn' : ''}"><span class="kpi-label">Modifiche questo mese</span><strong class="kpi-value">${fmtMin(used)}</strong><span class="kpi-sub">${plan.minutes ? `incluse ${fmtMin(plan.minutes)}${used > plan.minutes ? ` · extra ${fmtMin(used - plan.minutes)} (${eur(Math.ceil((used - plan.minutes) / 60 * 2) / 2 * 45)})` : ''}` : 'nessun monte ore incluso'}</span>${plan.minutes ? bar(used / plan.minutes * 100, used > plan.minutes ? 'bar--over' : '') : ''}</div>
        <div class="kpi"><span class="kpi-label">Prossimo rinnovo</span><strong class="kpi-value kpi-value--sm">${fdate(M.maintenanceRenewal(m)) || '-'}</strong><span class="kpi-sub">dal ${fdate(m.startDate)} · minimo ${esc(m.minMonths || 12)} mesi</span></div>
      </section>
      <div class="detail-grid">
        <section class="card"><div class="card-head"><h2>Dettagli</h2></div>
          <dl class="dl">
            <div><dt>Sito</dt><dd>${esc(m.siteUrl || '-')}</dd></div>
            <div><dt>Dominio</dt><dd>${esc(m.domain || '-')}</dd></div>
            <div><dt>Scadenza dominio</dt><dd>${m.domainExpiry ? due(m.domainExpiry) : '-'}</dd></div>
            <div><dt>Hosting</dt><dd>${esc(m.hosting || '-')}</dd></div>
            <div><dt>Incluso</dt><dd>${m.plan === 'plus' ? 'Hosting, SSL, backup, aggiornamenti, 2 h di modifiche al mese, report, assistenza entro 24 h, dominio ed email' : m.plan === 'base' ? 'Hosting, SSL, backup, aggiornamenti, 30 min di modifiche al mese' : 'Personalizzato'}</dd></div>
          </dl>
          ${m.notes ? `<p class="notes">${esc(m.notes)}</p>` : ''}
          <div class="card-foot"><button class="btn btn-sm btn-secondary" data-act="invoice">Crea fattura del periodo (${eur(fee * months)})</button><button class="btn-text btn-text--danger" data-act="delete">Elimina</button></div>
        </section>
        <div class="stack">
          <section class="card"><div class="card-head"><h2>Interventi</h2><button class="btn-text" data-act="log">+ Registra</button></div>
            ${logs.length ? `<ul class="log" role="list">${logs.map((l) => `<li><span class="log-date">${fdate(l.date)}</span><span class="log-body">${esc(l.desc)}</span><span class="log-min">${fmtMin(l.minutes)}</span><button class="item-del" data-act="delLog" data-lid="${esc(l.id)}" aria-label="Rimuovi intervento">×</button></li>`).join('')}</ul>` : '<p class="muted">Nessun intervento registrato.</p>'}
          </section>
          <section class="card"><div class="card-head"><h2>Fatture del contratto</h2></div>
            ${inv.length ? `<ul class="list-mini" role="list">${inv.map((i) => `<li><button type="button" data-act="openInvoice" data-id="${i.id}"><span><b>${esc(i.number)}</b> ${esc(i.description)}<small>${fdate(i.date)}</small></span><span class="lm-right">${eur(M.invoiceTotal(i))}${M.invoiceOverdue(i) ? tag('Scaduta', 'bad') : pill('invoice', i.status)}</span></button></li>`).join('')}</ul>` : '<p class="muted">Nessuna fattura.</p>'}
          </section>
        </div>
      </div>`;
}
function bindMaint(view, { id }) {
  applyVars(view);
  const m = () => db.get('maintenances', id);
  const upd = async (patch, msg) => { await db.save('maintenances', { ...m(), ...patch }); if (msg) toast(msg); render(); };
  actions(view, {
    edit: async () => { const data = await formDialog({ title: 'Modifica contratto', fields: M.maintenanceFields(), data: m() }); if (data) upd(data, 'Contratto aggiornato'); },
    log: async () => {
      const l = await formDialog({ title: 'Registra intervento', fields: [
        { k: 'date', label: 'Data', type: 'date', required: true, def: today() },
        { k: 'minutes', label: 'Durata (minuti)', type: 'number', min: 0, step: 5, required: true, def: 30 },
        { k: 'desc', label: 'Cosa è stato fatto', type: 'textarea', required: true, full: true },
      ] });
      if (l) upd({ logs: [...(m().logs || []), { ...l, id: uid() }] }, 'Intervento registrato');
    },
    delLog: (d) => upd({ logs: (m().logs || []).filter((l) => l.id !== d.lid) }, 'Intervento rimosso'),
    invoice: async () => {
      const x = m();
      const months = M.BILLING_MONTHS[x.billing] || 12;
      const inv = await M.invoiceFor({ clientId: x.clientId, description: `Manutenzione ${M.PLANS[x.plan]?.label || ''} · ${months} ${months === 1 ? 'mese' : 'mesi'}${x.domain ? ` · ${x.domain}` : ''}`, amount: M.maintenanceFee(x) * months, source: 'manutenzione', refId: id });
      toast(`Fattura ${inv.number} creata (da emettere)`);
      render();
    },
    openInvoice: (d) => editInvoice(d.id),
    appt: () => newAppointment({ clientId: m().clientId, maintenanceId: id, title: `Manutenzione ${m().domain || M.clientName(m().clientId)}: ` }),
    delete: () => del('maintenances', id, 'questo contratto', '#/manutenzioni'),
  });
}

/* =========================================================
   Fatture
   ========================================================= */
function invoicesList() {
  const f = filters.inv || {};
  const st = f.status || 'aperte';
  const all = db.all('invoices');
  const yr = f.year || today().slice(0, 4);
  const pick = (i) => (st === 'all' ? true : st === 'aperte' ? ['da-emettere', 'emessa'].includes(i.status) : st === 'scadute' ? M.invoiceOverdue(i) : i.status === st);
  const rows = all.filter(pick).sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  const inYear = all.filter((i) => (i.date || '').startsWith(yr) && i.status !== 'annullata');
  const sum = (xs) => xs.reduce((a, i) => a + (Number(i.amount) || 0), 0);
  return head({ kicker: ['06', 'Amministrazione'], title: 'Fatture e incassi', lead: 'Il registro per sapere chi deve pagare e quando. La fattura elettronica si emette con il tuo software SdI: qui segui numeri, scadenze e incassi.', actions: '<button class="btn" data-act="new">Nuova fattura</button>' })
    + `<section class="kpis kpis--3">
        <div class="kpi"><span class="kpi-label">Fatturato ${esc(yr)}</span><strong class="kpi-value">${eur0(sum(inYear.filter((i) => i.status !== 'da-emettere')))}</strong><span class="kpi-sub">imponibile emesso</span></div>
        <div class="kpi kpi--accent"><span class="kpi-label">Incassato ${esc(yr)}</span><strong class="kpi-value">${eur0(sum(inYear.filter((i) => i.status === 'pagata')))}</strong><span class="kpi-sub">imponibile</span></div>
        <div class="kpi ${all.some(M.invoiceOverdue) ? 'kpi--warn' : ''}"><span class="kpi-label">Scadute</span><strong class="kpi-value">${eur0(all.filter(M.invoiceOverdue).reduce((a, i) => a + M.invoiceTotal(i), 0))}</strong><span class="kpi-sub">${all.filter(M.invoiceOverdue).length} da sollecitare</span></div>
      </section>`
    + `<div class="toolbar">${chips('status', [['aperte', 'Aperte', all.filter((i) => ['da-emettere', 'emessa'].includes(i.status)).length], ['scadute', 'Scadute', all.filter(M.invoiceOverdue).length], ...M.STATUS.invoice.map(([v, l]) => [v, l, all.filter((i) => i.status === v).length]), ['all', 'Tutte', all.length]], st)}${searchBox('inv', 'Cerca numero, cliente, descrizione…')}</div>`
    + table([
      { label: 'Numero', get: (i) => `<b class="cell-title mono">${esc(i.number)}</b><small class="cell-sub">${fdate(i.date)}</small>` },
      { label: 'Cliente e descrizione', get: (i) => `${esc(M.clientName(i.clientId))}<small class="cell-sub">${esc(i.description || '')}</small>` },
      { label: 'Stato', get: (i) => (M.invoiceOverdue(i) ? tag('Scaduta', 'bad') : pill('invoice', i.status)) },
      { label: 'Scadenza', get: (i) => (i.status === 'pagata' ? `<small class="cell-sub">pagata il ${fdate(i.paidDate)}</small>` : i.status === 'emessa' ? due(i.dueDate) : `<span class="muted">${fdate(i.dueDate) || '-'}</span>`) },
      { label: 'Totale', cls: 'num', get: (i) => `<b>${eur(M.invoiceTotal(i))}</b><small class="cell-sub">${M.fiscal(i).forf ? (M.invoiceTotal(i) > (Number(i.amount) || 0) ? `${eur(i.amount)} + bollo` : 'senza IVA') : `${eur(i.amount)} + IVA`}</small>` },
      { label: '', cls: 'act', get: (i) => (i.status === 'emessa' ? `<button class="btn-text" data-act="paid" data-id="${i.id}">Pagata</button>` : i.status === 'da-emettere' ? `<button class="btn-text" data-act="issued" data-id="${i.id}">Emessa</button>` : '') },
    ], rows, { rowHref: (i) => `#/fatture/${i.id}`, emptyText: all.length ? 'Nessuna fattura con questo filtro.' : 'Ancora nessuna fattura.' });
}
function bindInvoices(view, { id } = {}) {
  bindListUi(view, 'inv');
  $$('tr[data-href]', view).forEach((tr) => {
    const go = (e) => { if (e.target.closest('button,a')) return; editInvoice(tr.dataset.href.split('/').pop()); };
    tr.addEventListener('click', go);
    tr.addEventListener('keydown', (e) => { if (e.key === 'Enter') go(e); });
  });
  const set = async (iid, patch, msg) => { await db.save('invoices', { ...db.get('invoices', iid), ...patch }); toast(msg); render(); };
  actions(view, {
    new: () => editInvoice(null),
    paid: (d) => set(d.id, { status: 'pagata', paidDate: today() }, 'Incasso registrato'),
    issued: (d) => set(d.id, { status: 'emessa' }, 'Fattura segnata come emessa'),
  });
  if (id && db.get('invoices', id)) { history.replaceState(null, '', '#/fatture'); editInvoice(id); }
}

/* =========================================================
   Scadenze (agenda)
   ========================================================= */
function deadlines() {
  const ev = M.agenda({ from: addDays(today(), -90), to: addDays(today(), 365) });
  const f = filters.dl || {};
  const show = f.show || 'todo';
  const list = ev.filter((e) => (show === 'all' ? true : !e.done));
  const late = list.filter((e) => e.date < today() && !e.done);
  const next = list.filter((e) => e.date >= today() || e.done);
  const byMonth = {};
  for (const e of next) (byMonth[e.date.slice(0, 7)] ||= []).push(e);
  const row = (e) => `<li class="${e.done ? 'is-done' : ''} ${e.date < today() && !e.done ? 'is-late' : ''}">
      <span class="ag-date"><b>${e.date.slice(8, 10)}</b>${esc(new Date(e.date).toLocaleDateString('it-IT', { weekday: 'short' }))}</span>
      <span class="ag-body">${extLink(e)}<small>${e.src === 'agendly' ? `${agTag} ` : `${esc(e.kind)} · `}${e.time ? `${esc(e.time)} · ` : ''}${e.clientId ? `${esc(M.clientName(e.clientId))} · ` : ''}${relDays(e.date)}${e.amount ? ` · ${eur(e.amount)}` : ''}</small></span>
      ${e.src === 'deadline' ? `<span class="ag-acts"><button class="btn-text" data-act="done" data-id="${e.id}">${e.done ? 'Riapri' : 'Fatto'}</button><button class="btn-text" data-act="edit" data-id="${e.id}">Modifica</button>${toAg(e)}</span>`
        : e.src === 'agendly' ? '' : `<span class="ag-acts"><span class="ag-src">${esc({ invoice: 'da fattura', project: 'da lavoro', tranche: 'da lavoro', maintenance: 'da contratto', domain: 'da contratto', quote: 'da preventivo', f24: 'da imposte', meeting: 'da cliente' }[e.src] || '')}</span>${toAg(e)}</span>`}
    </li>`;
  const toAg = (e) => (e.date >= today() && !e.done ? `<button class="btn-text" data-act="toAg" data-date="${esc(e.date)}" data-title="${esc(e.title)}" data-client="${esc(e.clientId || '')}">→ Agendly</button>` : '');
  return head({ kicker: ['08', 'Agenda'], title: 'Scadenze', lead: `Consegne, rate, fatture, rinnovi e domini raccolti in automatico, le scadenze che aggiungi tu${AG.agendlySession() ? ' e i tuoi impegni di Agendly' : ''}.`, actions: '<button class="btn btn-secondary" data-act="appt">Impegno in Agendly</button><button class="btn" data-act="new">Nuova scadenza</button>' })
    + (AG.agendlySession() ? (AG.agendlyState().error ? `<p class="f-note">${esc(AG.agendlyState().error)}</p>` : '') : '<p class="f-note">Collega Agendly in <a class="lnk" href="#/impostazioni">Impostazioni</a> per vedere qui anche i tuoi appuntamenti e fissarne di nuovi con la notifica.</p>')
    + `<div class="toolbar">${chips('show', [['todo', 'Da fare'], ['all', 'Tutte']], show)}</div>`
    + (late.length ? `<section class="card card--late"><div class="card-head"><h2>In ritardo</h2><span class="card-meta">${late.length}</span></div><ul class="agenda" role="list">${late.map(row).join('')}</ul></section>` : '')
    + (Object.keys(byMonth).length ? Object.entries(byMonth).map(([k, xs]) => `<section class="card"><div class="card-head"><h2>${esc(new Date(`${k}-01T12:00`).toLocaleDateString('it-IT', { month: 'long', year: 'numeric' }))}</h2><span class="card-meta">${xs.length}</span></div><ul class="agenda" role="list">${xs.map(row).join('')}</ul></section>`).join('')
      : empty('Niente in programma. Le scadenze di lavori, fatture e contratti compaiono qui da sole.'));
}
function bindDeadlines(view) {
  bindListUi(view, 'dl');
  actions(view, {
    new: () => editDeadline(null),
    edit: (d) => editDeadline(d.id),
    done: async (d) => { const x = db.get('deadlines', d.id); await db.save('deadlines', { ...x, done: !x.done }); render(); },
    appt: () => newAppointment(),
    toAg: (d) => newAppointment({ date: d.date, title: d.title, clientId: d.client, type: 'promemoria', reminderMinutes: '1440' }),
  });
}

/* =========================================================
   Conti e imposte
   ========================================================= */
async function editExpense(id, defaults = {}) {
  const ex = id ? db.get('expenses', id) : { ...defaults };
  const data = await formDialog({
    title: id ? 'Modifica spesa' : 'Nuova spesa', fields: F.expenseFields(), data: ex,
    extra: '<p class="f-note">In regime forfettario le spese non abbassano le tasse: le tasse si calcolano sugli incassi con il coefficiente. Fanno eccezione i contributi INPS versati, che si deducono.</p>',
  });
  if (!data) return;
  await db.save('expenses', { ...ex, ...data });
  toast('Spesa salvata');
  render();
}

function conti() {
  const ys = F.years();
  const f = filters.conti || {};
  const now = Number(today().slice(0, 4));
  const y = Number(f.year) || now;
  const sm = F.summary(y);
  const tb = F.taxBreakdown(y);
  const lim = F.limitInfo(y);
  const p = F.taxParams();
  const months = F.monthly(y);
  const max = Math.max(...months.map((m) => Math.max(m.inc, m.out)), 1);
  const cats = F.byCategory(y);
  const catMax = Math.max(...cats.map((c) => c.value), 1);
  const sched = F.schedule(y);
  const nextSched = F.schedule(y + 1);
  const expenses = db.all('expenses').filter((e) => (e.date || '').startsWith(String(y))).sort((a, b) => (b.date || '').localeCompare(a.date || ''));
  const incomes = db.all('invoices').filter((i) => i.status === 'pagata' && (i.paidDate || i.date || '').startsWith(String(y))).sort((a, b) => (b.paidDate || '').localeCompare(a.paidDate || ''));
  const toPay = sched.filter((x) => !x.done).reduce((a, x) => a + x.amount, 0);
  const kpi = (label, value, sub, tone = '') => `<div class="kpi ${tone}"><span class="kpi-label">${label}</span><strong class="kpi-value">${value}</strong><span class="kpi-sub">${sub}</span></div>`;
  const pRow = (x) => `<li class="${x.done ? 'is-done' : ''} ${x.date < today() && !x.done ? 'is-late' : ''}">
      <span class="ag-date"><b>${x.date.slice(8, 10)}</b>${esc(new Date(`${x.date}T12:00`).toLocaleDateString('it-IT', { month: 'short' }))}</span>
      <span class="ag-body"><b>${esc(x.what)}</b><small>F24 · codice ${esc(x.code)} · ${x.done ? 'pagato' : relDays(x.date)}</small></span>
      <span class="ag-acts"><b class="f24-amt">${eur(x.amount)}</b>${x.done ? tag('Pagato', 'ok') : `<button class="btn-text" data-act="payF24" data-key="${esc(x.key)}" data-y="${x.date.slice(0, 4)}">Segna pagato</button>`}</span>
    </li>`;
  const regimeWarn = !M.isForfettario() ? '<p class="f-note">Il regime fiscale in Impostazioni è ordinario: questa pagina calcola le imposte del forfettario.</p>' : '';

  return head({
    kicker: ['07', 'Amministrazione'], title: 'Conti e imposte',
    lead: 'Entrate e uscite dell\'anno, quanto mettere da parte e quando pagare gli F24 del regime forfettario. Sono stime: falle controllare al commercialista.',
    actions: '<button class="btn btn-secondary" data-act="params">Parametri fiscali</button><button class="btn" data-act="newExp">Nuova spesa</button>',
  })
  + regimeWarn
  + `<div class="toolbar">${chips('year', ys.map((v) => [String(v), String(v)]), String(y))}</div>`
  + `<section class="kpis kpis--6" aria-label="Numeri dell'anno">
      ${kpi(`Entrate ${y}`, eur0(sm.rev), 'fatture incassate', 'kpi--accent')}
      ${kpi(`Uscite ${y}`, eur0(sm.out), `di cui ${eur0(sm.costs)} spese di lavoro`)}
      ${kpi('Saldo di cassa', eur0(sm.cash), 'entrate meno uscite pagate', sm.cash < 0 ? 'kpi--warn' : '')}
      ${kpi('Tasse e contributi', eur0(sm.tax + sm.contrib), `imposta ${eur0(sm.tax)} · INPS ${eur0(sm.contrib)}`)}
      ${kpi('Da mettere da parte', `${String(sm.reservePct).replace('.', ',')}%`, 'di ogni euro incassato')}
      ${kpi('Netto stimato', eur0(sm.net), 'entrate meno spese, tasse e INPS', sm.net < 0 ? 'kpi--warn' : '')}
    </section>`
  + `<div class="dash-grid">
    <section class="card chart-card" aria-labelledby="io-t">
      <div class="card-head"><h2 id="io-t">Entrate e uscite ${y}</h2><span class="card-meta"><i class="lg lg--in"></i>entrate <i class="lg lg--out"></i>uscite</span></div>
      ${sm.rev || sm.out ? `<div class="chart chart--io" role="img" aria-label="Entrate e uscite mese per mese">${months.map((m, i) => `<div class="col" data-i="${i}"><span class="col-pair"><span class="col-bar" data-h="${m.inc / max}"><b>${m.inc ? eur0(m.inc) : ''}</b></span><span class="col-bar col-bar--out" data-h="${m.out / max}"><b>${m.out ? eur0(m.out) : ''}</b></span></span><small>${esc(m.label)}</small></div>`).join('')}</div>`
        : empty('Quando segni le fatture come pagate e registri le spese, qui vedi l\'andamento mese per mese.')}
    </section>
    <section class="card" aria-labelledby="ct-t">
      <div class="card-head"><h2 id="ct-t">Uscite per categoria</h2><span class="card-meta">${eur0(sm.out)}</span></div>
      ${cats.length ? `<ul class="cat-list" role="list">${cats.map((c) => `<li><span class="cat-top"><span>${esc(c.label)}</span><b>${eur(c.value)}</b></span>${bar(c.value / catMax * 100)}</li>`).join('')}</ul>`
        : empty('Nessuna spesa registrata.', '<button class="btn btn-sm" data-act="newExp">Aggiungi una spesa</button>')}
    </section>
  </div>`
  + `<div class="detail-grid detail-grid--even">
    <section class="card" aria-labelledby="tx-t">
      <div class="card-head"><h2 id="tx-t">Come si calcolano le tasse ${y}</h2><span class="card-meta">regime forfettario</span></div>
      <dl class="calc">
        <div><dt>Incassi dell'anno</dt><dd>${eur(tb.rev)}</dd></div>
        <div><dt>× coefficiente ${tb.coeff}%</dt><dd>${eur(tb.gross)}</dd></div>
        <div><dt>- contributi INPS versati nell'anno</dt><dd>${eur(tb.inps)}</dd></div>
        <div><dt>Reddito imponibile</dt><dd>${eur(tb.taxable)}</dd></div>
        <div class="calc-tot"><dt>Imposta sostitutiva ${tb.rate}%</dt><dd>${eur(tb.tax)}</dd></div>
        <div class="calc-tot"><dt>Contributi INPS sul reddito ${y}${p.inps === 'separata' ? ` (${String(F.inpsRateOf(p)).replace('.', ',')}%)` : ''}</dt><dd>${eur(tb.contrib.total)}</dd></div>
      </dl>
      <div class="limit">
        <span class="cat-top"><span>Limite del forfettario</span><b>${eur0(lim.rev)} su ${eur0(lim.limit)}</b></span>${bar(lim.pct, lim.over ? 'bar--over' : '')}
        <small class="muted">${lim.out ? 'Oltre 100.000 € si esce dal forfettario subito, dalla fattura che supera la soglia.' : lim.over ? 'Superati gli 85.000 €: dall\'anno prossimo si passa al regime ordinario.' : `Mancano ${eur0(Math.max(0, lim.limit - lim.rev))} al limite di quest'anno.`}</small>
      </div>
      <p class="muted calc-note">Le spese non si scaricano: il coefficiente ${tb.coeff}% le considera già in modo forfettario. ${p.inps === 'separata' && p.otherCover ? 'Aliquota ridotta al 24% perché hai già un\'altra previdenza obbligatoria (lavoro dipendente): se il rapporto finisce, togli la spunta nei Parametri fiscali. ' : ''}${y === p.startYear ? 'Primo anno: non si pagano acconti, il conto arriva tutto a giugno dell\'anno dopo insieme al primo acconto.' : ''}</p>
    </section>
    <section class="card" aria-labelledby="f24-t">
      <div class="card-head"><h2 id="f24-t">F24 da pagare nel ${y}</h2><span class="card-meta">${toPay ? `${eur0(toPay)} da pagare` : 'tutto pagato'}</span></div>
      ${sched.length ? `<ul class="agenda f24" role="list">${sched.map(pRow).join('')}</ul>` : empty(`Nessun F24 previsto nel ${y} con i dati di oggi.`)}
      ${nextSched.length && y >= now ? `<details class="f24-next"><summary>Anteprima ${y + 1}: ${eur0(nextSched.reduce((a, x) => a + x.amount, 0))}</summary><ul class="agenda f24" role="list">${nextSched.map(pRow).join('')}</ul></details>` : ''}
    </section>
  </div>`
  + `<section class="card"><div class="card-head"><h2>Uscite ${y}</h2><span class="card-meta">${pl(expenses.length, 'spesa', 'spese')}</span></div>
      ${table([
        { label: 'Data', get: (e) => `<span class="mono">${fdate(e.date)}</span>` },
        { label: 'Descrizione', get: (e) => `<b class="cell-title">${esc(e.description)}</b><small class="cell-sub">${esc(e.supplier || '')}</small>` },
        { label: 'Categoria', get: (e) => tag(F.catLabel(e.category), F.FISCAL_CATS.includes(e.category) ? 'info' : 'muted') },
        { label: 'Importo', cls: 'num', get: (e) => `<b>${eur(e.amount)}</b>` },
        { label: '', cls: 'act', get: (e) => `<span class="row-acts"><button class="btn-text" data-act="editExp" data-id="${e.id}">Modifica</button><button class="btn-text" data-act="dupExp" data-id="${e.id}">Duplica</button><button class="btn-text btn-text--danger" data-act="delExp" data-id="${e.id}">Elimina</button></span>` },
      ], expenses, { emptyText: `Nessuna spesa nel ${y}. Registra abbonamenti, hosting, attrezzatura e gli F24 pagati.` })}
    </section>`
  + `<section class="card"><div class="card-head"><h2>Entrate ${y}</h2><a class="lnk" href="#/fatture">Fatture</a></div>
      ${table([
        { label: 'Incassata il', get: (i) => `<span class="mono">${fdate(i.paidDate || i.date)}</span>` },
        { label: 'Cliente e descrizione', get: (i) => `<b class="cell-title">${esc(M.clientName(i.clientId))}</b><small class="cell-sub">${esc(i.number || '')} · ${esc(i.description || '')}</small>` },
        { label: 'Importo', cls: 'num', get: (i) => `<b>${eur(M.invoiceTotal(i))}</b>` },
      ], incomes, { rowHref: () => '#/fatture', emptyText: 'Le entrate sono le fatture segnate come pagate: compaiono qui da sole.' })}
    </section>`
  + `<section class="card rules"><div class="card-head"><h2>Cosa prevede la legge, in breve</h2><span class="card-meta">regime forfettario, L. 190/2014</span></div>
      <ul class="rules-list" role="list">
        <li><b>Niente IVA</b> sulle fatture, con la dicitura dell'art. 1, commi 54-89, L. 190/2014. Sulle fatture sopra 77,47 € va la marca da bollo da 2 €, versata con F24 per trimestre (codici 2521-2524).</li>
        <li><b>Tasse sugli incassi</b>: incassi × coefficiente di redditività (67% per il software) meno i contributi INPS versati, per l'aliquota del 5% nei primi 5 anni (se non avevi già la stessa attività nei 3 anni prima) o del 15%.</li>
        <li><b>Limiti</b>: fino a 85.000 € di incassi l'anno (il primo anno in proporzione ai giorni). Oltre 100.000 € si esce subito.</li>
        <li><b>Quando si paga</b>: entro il 30 giugno saldo dell'anno prima e primo acconto, entro il 30 novembre secondo acconto (codici 1792, 1790, 1791). Si può pagare a luglio con lo 0,40% in più. Acconti zero sotto 51,65 €, in un'unica rata a novembre sotto 257,52 €.</li>
        <li><b>Se sei anche dipendente</b>: il forfettario si può usare se l'anno prima i redditi da lavoro dipendente o pensione non hanno superato 35.000 € (soglia confermata per il 2025 e il 2026, il controllo si ripete ogni anno; non conta se il rapporto è cessato). Non puoi fatturare soprattutto al tuo datore di lavoro, o a chi lo è stato negli ultimi 2 anni. La Gestione Separata scende al 24%.</li>
        <li><b>INPS</b>: con la Gestione Separata il 26,07% del reddito (24% se hai già un'altra previdenza obbligatoria, per esempio da dipendente), con saldo e acconti (40% + 40%) alle stesse date delle tasse. Artigiani e commercianti: rate fisse il 16 maggio, 20 agosto, 16 novembre e 16 febbraio più la parte sul reddito oltre il minimale; si può chiedere la riduzione del 35%.</li>
        <li><b>Primo anno</b>: nessun acconto. A giugno dell'anno dopo arrivano insieme il saldo del primo anno e il primo acconto del secondo: conviene accantonare da subito.</li>
        <li><b>Dichiarazione</b>: Modello Redditi PF (quadro LM) entro il 31 ottobre. Le date che cadono di sabato o domenica slittano al lunedì.</li>
      </ul>
      <p class="muted">Le fonti consultate non sono tutte d'accordo sulla divisione degli acconti (50/50 o 40/60) e ogni anno i decreti possono spostare le date: nei Parametri fiscali puoi cambiare percentuali e aliquote. Le cifre di questa pagina sono stime da verificare con il commercialista.</p>
    </section>`;
}
function bindConti(view) {
  bindListUi(view, 'conti');
  bindRows(view);
  applyVars(view);
  actions(view, {
    newExp: () => editExpense(null, { date: today() }),
    editExp: (d) => editExpense(d.id),
    dupExp: (d) => { const e = db.get('expenses', d.id); return editExpense(null, { ...e, id: undefined, createdAt: undefined, f24Key: undefined, date: today() }); },
    delExp: (d) => del('expenses', d.id, 'questa spesa', '#/conti'),
    params: async () => {
      const cur = F.taxParams();
      const data = await formDialog({ title: 'Parametri fiscali', fields: F.taxFields(), data: { ...cur, rate: String(cur.rate) }, extra: '<p class="f-note">Valori iniziali per chi sviluppa software in Gestione Separata. Se ti iscrivi come artigiano o commerciante, inserisci il contributo fisso e il reddito minimale della circolare INPS dell\'anno.</p>' });
      if (!data) return;
      data.rate = Number(data.rate);
      await db.save('settings', { ...M.settings(), tax: { ...(M.settings().tax || {}), ...data } });
      toast('Parametri salvati');
      render();
    },
    payF24: async (d) => {
      const x = F.schedule(Number(d.y)).find((s) => s.key === d.key);
      if (!x) return;
      await editExpense(null, { description: `F24 ${x.what}`, date: x.date < today() ? x.date : today(), amount: x.amount, category: x.kind, supplier: 'Agenzia delle Entrate', notes: `Codice ${x.code}`, f24Key: x.key });
    },
  });
}

/* =========================================================
   Impostazioni
   ========================================================= */
const settingsFields = [
  { k: 'company', label: 'Nome dell\'attività', required: true },
  { k: 'owner', label: 'Titolare (firma i contratti)' },
  { k: 'rea', label: 'Numero REA (se iscritto al Registro imprese)' },
  { k: 'vat', label: 'Partita IVA' },
  { k: 'taxCode', label: 'Codice fiscale' },
  { k: 'address', label: 'Sede', full: true },
  { k: 'email', label: 'Email', type: 'email' },
  { k: 'phone', label: 'Telefono' },
  { k: 'pec', label: 'PEC' },
  { k: 'iban', label: 'IBAN' },
  { k: 'website', label: 'Sito' },
  { k: 'taxRegime', label: 'Regime fiscale', type: 'select', required: true, options: M.TAX_REGIMES, help: 'Vale per i nuovi preventivi e le nuove fatture. Quelli già fatti restano come sono.' },
  { k: 'vatRate', label: 'IVA % (solo regime ordinario)', type: 'number', min: 0, max: 100 },
  { k: 'stampCharge', label: 'Addebita al cliente la marca da bollo da 2 € (forfettario, sopra 77,47 €)', type: 'checkbox', full: true },
  { k: 'forfettarioNote', label: 'Dicitura del regime forfettario sui documenti', type: 'textarea', full: true, rows: 2 },
  { k: 'quoteValidityDays', label: 'Validità preventivi (giorni)', type: 'number', min: 1 },
  { k: 'invoiceDueDays', label: 'Scadenza fatture (giorni)', type: 'number', min: 0 },
  { k: 'paymentTerms', label: 'Condizioni di pagamento predefinite', type: 'textarea', full: true, rows: 2 },
  { k: 'quoteNotes', label: 'Note predefinite dei preventivi', type: 'textarea', full: true, rows: 2 },
  { k: 'quoteDelivery', label: 'Cosa consegno (file sorgente), testo predefinito dei preventivi', type: 'textarea', full: true, rows: 3 },
];
function settingsPage() {
  const s = M.settings();
  return head({ kicker: ['09', 'Studio'], title: 'Impostazioni', lead: 'Dati che compaiono sui preventivi, listino e copie di sicurezza.' })
    + `<form class="card" id="setForm" novalidate><div class="card-head"><h2>Dati dello studio</h2></div>
        <div class="form-grid">${settingsFields.map((f) => fieldHtml(f, s[f.k])).join('')}</div>
        <div class="card-foot"><button class="btn">Salva i dati</button></div></form>
      <section class="card"><div class="card-head"><h2>Listino</h2><span class="card-meta">${M.isForfettario() ? 'Senza IVA, regime forfettario' : 'IVA esclusa'}</span></div>
        <div class="items" id="plist">
          <div class="items-head items-head--pl" aria-hidden="true"><span>Voce</span><span>Prezzo</span><span></span></div>
          ${(s.pricelist || []).map((p, i) => `<div class="item item--pl" data-row="${i}" data-id="${esc(p.id || '')}">
            <label><span class="sr-only">Voce</span><input data-k="name" value="${esc(p.name)}"></label>
            <label><span class="sr-only">Prezzo</span><input type="number" step="0.01" data-k="price" value="${esc(p.price)}"></label>
            <button type="button" class="item-del" data-act="plDel" data-i="${i}" aria-label="Rimuovi voce">×</button></div>`).join('')}
        </div>
        <div class="card-foot"><button class="btn-text" data-act="plAdd">+ Voce</button><button class="btn btn-sm" data-act="plSave">Salva il listino</button><button class="btn-text" data-act="plReset">Ripristina listino 2026</button></div>
      </section>
      ${NB.templatesCard(s)}
      ${agendlyCard()}
      <section class="card"><div class="card-head"><h2>Copia di sicurezza</h2></div>
        <p class="muted">Scarica tutti i dati in un file JSON da conservare, o ripristinali da un file scaricato prima. L'importazione aggiunge e sovrascrive, non cancella niente.</p>
        <div class="card-foot"><button class="btn btn-sm" data-act="export">Scarica i dati</button>
          <label class="btn btn-sm btn-secondary file-btn">Importa da file<input type="file" accept="application/json,.json" id="importFile" class="sr-only"></label>
          ${db.demoMode ? '<button class="btn-text btn-text--danger" data-act="resetDemo">Svuota i dati di prova</button>' : ''}</div>
      </section>`;
}
function agendlyCard() {
  const sess = AG.agendlySession();
  const st = AG.agendlyState();
  if (!sess) {
    return `<section class="card ag-card" id="agendly"><div class="card-head"><h2>Collega Agendly ${agTag}</h2></div>
      <p class="muted">Entra con il tuo account Agendly: gli impegni che fissi qui per clienti e lavori finiscono nella tua agenda, con la notifica sul telefono, e quelli di Agendly compaiono in Scadenze e Panoramica.</p>
      <form id="agForm" class="form-grid ag-form" novalidate>
        ${fieldHtml({ k: 'agEmail', label: 'Email di Agendly', type: 'email', required: true }, AG.agendlySession()?.email || '')}
        ${fieldHtml({ k: 'agPassword', label: 'Password di Agendly', type: 'password', required: true })}
        <div class="f--full ag-form-foot"><button class="btn btn-sm">Collega Agendly</button><button type="button" class="btn-text" data-act="agPwd">Entri in Agendly con Google? Crea una password</button></div>
      </form></section>`;
  }
  const opts = [['', 'Agenda personale'], ...st.agendas.map((a) => [a.id, `${a.name} · ${a.kind === 'lavoro' ? 'Lavoro' : 'Casa'}`])];
  return `<section class="card ag-card" id="agendly"><div class="card-head"><h2>Agendly ${agTag}</h2><span class="card-meta">${esc(sess.email)}</span></div>
    ${st.error ? `<p class="f-note">${esc(st.error)}</p>` : `<p class="muted">${st.loaded ? `Collegato: ${st.items.length} impegni letti.` : 'Leggo gli impegni…'}</p>`}
    <div class="form-grid">
      <label class="f" for="agTarget"><span class="f-label">I nuovi impegni vanno in</span><select id="agTarget">${opts.map(([v, l]) => `<option value="${esc(v)}"${v === AG.target() ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select>
        <small class="f-help">In uno spazio Lavoro l'impegno è assegnato a te e lo vedono anche gli altri titolari.</small></label>
    </div>
    <div class="card-foot"><a class="btn btn-sm btn-secondary" href="${AG.APP_URL}/agenda" target="_blank" rel="noopener noreferrer">Apri Agendly</a><button class="btn-text" data-act="agReload">Aggiorna</button><button class="btn-text btn-text--danger" data-act="agOff">Scollega</button></div>
  </section>`;
}

function bindSettings(view) {
  NB.bindTemplates(view, M.settings, (patch) => db.save('settings', { ...M.settings(), ...patch }), render);
  const agForm = $('#agForm', view);
  if (agForm) {
    agForm.addEventListener('submit', async (e) => {
      e.preventDefault();
      if (!agForm.reportValidity()) return;
      const btn = agForm.querySelector('button.btn');
      btn.disabled = true;
      try { await AG.connectAgendly(agForm.agEmail.value.trim(), agForm.agPassword.value); toast('Agendly collegato'); render(); }
      catch (err) { toast(err.message, 'bad'); btn.disabled = false; }
    });
  }
  const sel = $('#agTarget', view);
  if (sel) sel.addEventListener('change', () => { AG.setTarget(sel.value); AG.loadAgendly(); toast('Agenda scelta'); });
  const form = $('#setForm', view);
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    await db.save('settings', { ...M.settings(), ...readForm(form, settingsFields) });
    toast('Dati salvati');
    render();
  });
  const readList = () => $$('.item--pl', view).map((r) => ({ id: r.dataset.id || uid(), name: r.querySelector('[data-k=name]').value.trim(), price: Number(r.querySelector('[data-k=price]').value) || 0 })).filter((p) => p.name);
  const saveList = async (pricelist, msg) => { await db.save('settings', { ...M.settings(), pricelist }); toast(msg); render(); };
  actions(view, {
    plAdd: () => saveList([...readList(), { id: uid(), name: 'Nuova voce', price: 0 }], 'Voce aggiunta'),
    plDel: (d) => { const l = readList(); l.splice(Number(d.i), 1); return saveList(l, 'Voce rimossa'); },
    plSave: () => saveList(readList(), 'Listino salvato'),
    plReset: async () => { if (await confirmDialog('Ripristinare il listino approvato a dicembre 2026?')) saveList(M.DEFAULT_PRICELIST, 'Listino ripristinato'); },
    export: () => {
      const blob = new Blob([JSON.stringify(db.exportAll(), null, 2)], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob);
      a.download = `framelab-gestionale-${today()}.json`;
      document.body.append(a); a.click(); a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 2000);
    },
    agPwd: async () => {
      const email = agForm && agForm.agEmail.value.trim();
      if (!email) throw new Error('Scrivi prima la tua email di Agendly.');
      await AG.agendlyPasswordEmail(email);
      toast('Email inviata: segui il link per impostare la password di Agendly');
    },
    agReload: async () => { await AG.loadAgendly(); toast('Agendly aggiornato'); },
    agOff: async () => { if (await confirmDialog('Scollegare Agendly da questo browser? Gli impegni restano in Agendly.')) { AG.disconnectAgendly(); render(); } },
    resetDemo: async () => { if (await confirmDialog('Svuotare tutti i dati di prova di questo browser?', { danger: true, okLabel: 'Svuota' })) { db.clearDemo(); location.reload(); } },
  });
  $('#importFile', view).addEventListener('change', async (e) => {
    const file = e.target.files[0];
    if (!file) return;
    try {
      const data = JSON.parse(await file.text());
      if (data.app !== 'framelab-admin') throw new Error('Il file non è una copia del gestionale.');
      if (!(await confirmDialog(`Importare i dati del ${fdate((data.exportedAt || '').slice(0, 10))}?`))) return;
      const n = await db.importAll(data);
      toast(`${n} elementi importati`);
      render();
    } catch (err) { toast(err.message || 'File non valido', 'bad'); }
  });
}

/* =========================================================
   Routes
   ========================================================= */
export function notFound() {
  return `<div class="empty empty--big"><svg class="empty-mark" aria-hidden="true"><use href="#fl-mark"/></svg><h1>Qui non c'è niente</h1><p>L'elemento potrebbe essere stato eliminato.</p><a class="btn" href="#/">Torna alla panoramica</a></div>`;
}
const resetDraft = (fn) => (v, p) => { if (!location.hash.startsWith('#/preventivi/')) draft = null; return fn(v, p); };

export const routes = [
  { path: '/', nav: 'home', title: 'Panoramica', render: resetDraft(dashboard), bind: bindDashboard },
  { path: '/clienti', nav: 'clienti', title: 'Clienti', render: resetDraft(clientsList), bind: bindClients },
  { path: '/clienti/:id', nav: 'clienti', title: 'Cliente', render: resetDraft(clientDetail), bind: bindClient },
  { path: '/clienti/:id/riunione', nav: 'clienti', title: 'Scheda riunione', render: (v, { id }) => { const c = db.get('clients', id); return c ? NB.meetingSheet(c, M.settings()) : notFound(); }, bind: bindPrint },
  { path: '/potenziali', nav: 'potenziali', title: 'Potenziali clienti', render: resetDraft(prospectsList), bind: bindProspects },
  { path: '/potenziali/:id', nav: 'potenziali', title: 'Potenziali clienti', render: resetDraft(prospectsList), bind: bindProspects },
  { path: '/preventivi', nav: 'preventivi', title: 'Preventivi', render: (v, p) => { draft = null; return quotesList(v, p); }, bind: bindQuotes },
  { path: '/preventivi/:id', nav: 'preventivi', title: 'Preventivo', render: quoteEditor, bind: bindQuote },
  { path: '/preventivi/:id/contratto', nav: 'preventivi', title: 'Contratto', render: contractPage, bind: bindContract },
  { path: '/preventivi/:id/stampa', nav: 'preventivi', title: 'Stampa preventivo', render: quotePrint, bind: bindPrint },
  { path: '/lavori', nav: 'lavori', title: 'Lavori', render: resetDraft(projectsList), bind: bindProjects },
  { path: '/lavori/:id', nav: 'lavori', title: 'Lavoro', render: resetDraft(projectDetail), bind: bindProject },
  { path: '/lavori/:id/presentazione', nav: 'lavori', title: 'Presentazione per il cliente', render: (v, { id }) => { const p = db.get('projects', id); return p ? BR.presentation(p, db.get('clients', p.clientId) || {}, M.settings()) : notFound(); }, bind: (v) => BR.bindPresentation(v) },
  { path: '/manutenzioni', nav: 'manutenzioni', title: 'Manutenzioni', render: resetDraft(maintList), bind: bindMaintList },
  { path: '/manutenzioni/:id', nav: 'manutenzioni', title: 'Manutenzione', render: resetDraft(maintDetail), bind: bindMaint },
  { path: '/fatture', nav: 'fatture', title: 'Fatture e incassi', render: resetDraft(invoicesList), bind: bindInvoices },
  { path: '/fatture/:id', nav: 'fatture', title: 'Fatture e incassi', render: resetDraft(invoicesList), bind: bindInvoices },
  { path: '/conti', nav: 'conti', title: 'Conti e imposte', render: resetDraft(conti), bind: bindConti },
  { path: '/scadenze', nav: 'scadenze', title: 'Scadenze', render: resetDraft(deadlines), bind: bindDeadlines },
  { path: '/impostazioni', nav: 'impostazioni', title: 'Impostazioni', render: resetDraft(settingsPage), bind: bindSettings },
];
