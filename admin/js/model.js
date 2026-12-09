// Domain model: statuses, form schemas, defaults and calculations.
import * as db from './db.js';
import { today, addDays, addMonths, round2, daysBetween, parseDate } from './ui.js';
import { agendlyState, agendlySession, itemUrl } from './agendly.js';
import * as F from './finance.js';

/* ---------- Status catalogues: [value, label, tone] ---------- */
export const STATUS = {
  client: [['lead', 'Contatto', 'info'], ['attivo', 'Attivo', 'ok'], ['inattivo', 'Inattivo', 'muted']],
  quote: [['bozza', 'Bozza', 'muted'], ['inviato', 'Inviato', 'info'], ['accettato', 'Accettato', 'ok'], ['rifiutato', 'Rifiutato', 'bad'], ['scaduto', 'Scaduto', 'warn']],
  project: [['da-iniziare', 'Da iniziare', 'muted'], ['in-corso', 'In corso', 'info'], ['in-revisione', 'In revisione', 'warn'], ['consegnato', 'Consegnato', 'ok'], ['in-pausa', 'In pausa', 'muted'], ['annullato', 'Annullato', 'bad']],
  maintenance: [['attivo', 'Attivo', 'ok'], ['sospeso', 'Sospeso', 'warn'], ['disdetto', 'Disdetto', 'muted']],
  prospect: [['da-contattare', 'Da contattare', 'muted'], ['contattato', 'Contattato', 'info'], ['interessato', 'Interessato', 'warn'], ['cliente', 'Diventato cliente', 'ok'], ['non-interessato', 'Non interessato', 'bad']],
  invoice: [['da-emettere', 'Da emettere', 'muted'], ['emessa', 'Emessa', 'info'], ['pagata', 'Pagata', 'ok'], ['annullata', 'Annullata', 'muted']],
};
export const statusOpts = (k) => STATUS[k].map(([v, l]) => [v, l]);
export function statusInfo(kind, value) {
  const s = STATUS[kind].find(([v]) => v === value);
  return s ? { label: s[1], tone: s[2] } : { label: value || '-', tone: 'muted' };
}

export const PROJECT_KINDS = ['Sito web', 'Sito + gestionale', 'Web app', 'Gestionale', 'Prodotto SaaS', 'App mobile', 'Integrazione', 'Altro'];
export const DEADLINE_KINDS = ['Rinnovo dominio', 'Pagamento', 'Consegna', 'Fiscale', 'Appuntamento', 'Altro'];

/* ---------- Settings & price list ---------- */
// Price list approved on 2026-12-01 (VAT excluded). Editable in Impostazioni.
export const DEFAULT_PRICELIST = [
  { id: 'start', name: 'Sito Start (fino a 3 pagine, 2 giri di modifiche)', price: 800 },
  { id: 'business', name: 'Sito Business (fino a 7 pagine, blog, Google Business, 3 giri)', price: 1200 },
  { id: 'pro', name: 'Sito Pro (prenotazioni, catalogo o multilingua)', price: 1800 },
  { id: 'su-misura', name: 'Sito + gestionale su misura (da)', price: 2000 },
  { id: 'pagina', name: 'Pagina aggiuntiva', price: 120 },
  { id: 'copy', name: 'Testi (copywriting) per pagina', price: 60 },
  { id: 'ora', name: 'Ora di lavoro extra', price: 45 },
  // Prepaid hours, added 2026-12-08: 5 hours at 40 €/h, valid 6 months.
  { id: 'pacchetto-5h', name: 'Pacchetto 5 ore di lavoro (40 €/ora, da usare entro 6 mesi)', price: 200 },
  { id: 'base', name: 'Manutenzione Base (mese)', price: 30 },
  { id: 'plus', name: 'Manutenzione Plus (mese)', price: 60 },
  // Landing pages, added 2026-12-03 (same prices as prezzi.html).
  { id: 'landing', name: 'Landing page (una pagina per campagna)', price: 490 },
  { id: 'landing-ads', name: 'Landing + annunci Meta (avvio)', price: 890 },
  { id: 'ads', name: 'Gestione annunci Meta (mese, minimo 3 mesi, budget a parte)', price: 290 },
  // Logo, added 2026-12-03.
  { id: 'logo', name: 'Logo (2 proposte, 2 giri, file web e stampa chiaro/scuro)', price: 100 },
  { id: 'logo-kit', name: 'Logo + mini kit (palette, font, grafiche social)', price: 200 },
  // Yearly maintenance paid in advance, 10% off (added 2026-12-03).
  { id: 'base-anno', name: 'Manutenzione Base (anno, pagato in anticipo, -10%)', price: 324 },
  { id: 'plus-anno', name: 'Manutenzione Plus (anno, pagato in anticipo, -10%)', price: 648 },
];
// Bump when DEFAULT_PRICELIST gains items: saved lists get the new ones once.
export const PRICELIST_REV = 5;
const PRICELIST_ADDED = { 2: ['landing', 'landing-ads', 'ads'], 3: ['logo', 'logo-kit'], 4: ['base-anno', 'plus-anno'], 5: ['pacchetto-5h'] };
const PRICELIST_AFTER = { 'pacchetto-5h': 'ora' };
export const PLANS = {
  base: { label: 'Base', fee: 30, minutes: 30 },
  plus: { label: 'Plus', fee: 60, minutes: 120 },
  custom: { label: 'Personalizzato', fee: 0, minutes: 0 },
};

/* ---------- Tax regime ---------- */
// Regime forfettario: no VAT, legal wording on documents, 2 € stamp duty above 77,47 €.
export const FORFETTARIO_NOTE = 'Operazione senza applicazione dell\'IVA ai sensi dell\'art. 1, commi 54-89, Legge 190/2014 - regime forfettario.';
export const STAMP_THRESHOLD = 77.47;
export const STAMP_AMOUNT = 2;
export const TAX_REGIMES = [['forfettario', 'Forfettario (senza IVA)'], ['ordinario', 'Ordinario (con IVA)']];

// Fiscal context of a quote or invoice. Documents keep the regime they were made with.
export function fiscal(doc = {}) {
  const s = settings();
  const regime = doc.regime || s.taxRegime || 'forfettario';
  const forf = regime === 'forfettario';
  return {
    regime, forf,
    rate: forf ? 0 : Number(doc.vatRate ?? s.vatRate ?? 22),
    stampCharge: doc.stampCharge ?? s.stampCharge ?? true,
    note: forf ? (s.forfettarioNote || FORFETTARIO_NOTE) : '',
  };
}
// Stamp duty: due in forfettario when the amount is over 77,47 €; added to the total only if charged to the client.
function stampFor(f, taxable) {
  const due = f.forf && taxable > STAMP_THRESHOLD;
  return { stampDue: due, stamp: due && f.stampCharge ? STAMP_AMOUNT : 0 };
}
// Labels that change with the regime.
export const isForfettario = () => settings().taxRegime !== 'ordinario';
export const netLabel = (base) => (isForfettario() ? base : `${base} (IVA esclusa)`);

// What the client receives: the finished work, not source code and working files.
export const QUOTE_DELIVERY = 'Consegno il lavoro finito e pronto all\'uso. Codice sorgente e file di lavoro restano di proprietà di Frame Lab di Dalla Via Marco e possono essere ceduti su richiesta con un costo a parte.';
// Quotes saved before the delivery clause existed get the default one.
export const quoteDelivery = (q) => (q.delivery === undefined ? settings().quoteDelivery : q.delivery);

export function settings() {
  const s = db.get('settings', 'main') || {};
  const out = {
    id: 'main',
    company: 'Frame Lab di Dalla Via Marco', owner: 'Marco Dalla Via', rea: '',
    vat: '', taxCode: '', address: 'Verona', email: 'info@framelabweb.it', phone: '+39 375 520 6422',
    pec: '', iban: '', website: 'www.framelabweb.it',
    taxRegime: 'forfettario', vatRate: 22, stampCharge: true,
    forfettarioNote: FORFETTARIO_NOTE,
    quoteValidityDays: 30, invoiceDueDays: 30,
    paymentTerms: '20% all\'accettazione del preventivo, 80% a lavoro finito.',
    quoteNotes: 'La manutenzione ha una durata minima di 12 mesi.',
    quoteDelivery: QUOTE_DELIVERY,
    pricelist: DEFAULT_PRICELIST,
    ...s,
  };
  // The business is a sole proprietorship: old saves with the short brand name get the legal name.
  if (out.company === 'Frame Lab') out.company = 'Frame Lab di Dalla Via Marco';
  // Payment terms changed to 20/80: old saves with the previous default get the new one.
  if (out.paymentTerms === '40% all\'accettazione del preventivo, 30% a metà lavori, 30% alla consegna.') out.paymentTerms = '20% all\'accettazione del preventivo, 80% a lavoro finito.';
  // Saved price lists predate new default items: add the missing ones once.
  const rev = Number(s.pricelistRev) || 1;
  if (rev < PRICELIST_REV && Array.isArray(s.pricelist)) {
    const list = [...s.pricelist];
    for (let r = rev + 1; r <= PRICELIST_REV; r++) {
      for (const id of PRICELIST_ADDED[r] || []) {
        const item = DEFAULT_PRICELIST.find((x) => x.id === id);
        if (!item || list.some((x) => x.id === id || x.name === item.name)) continue;
        // Keep the item next to the one it belongs with (e.g. prepaid hours after the hourly rate).
        const after = PRICELIST_AFTER[id] ? list.findIndex((x) => x.id === PRICELIST_AFTER[id]) : -1;
        if (after >= 0) list.splice(after + 1, 0, item); else list.push(item);
      }
    }
    out.pricelist = list;
  }
  out.pricelistRev = PRICELIST_REV;
  // Old default note said "Prezzi IVA esclusa": not true in regime forfettario.
  if (out.taxRegime !== 'ordinario' && typeof out.quoteNotes === 'string') out.quoteNotes = out.quoteNotes.replace(/^Prezzi IVA esclusa\.\s*/, '');
  return out;
}

/* ---------- Numbering ---------- */
export function nextNumber(col, prefix, date = today()) {
  const year = (date || today()).slice(0, 4);
  const re = new RegExp(`^${prefix}-${year}-(\\d+)$`);
  let max = 0;
  for (const d of db.all(col)) {
    const m = re.exec(d.number || '');
    if (m) max = Math.max(max, Number(m[1]));
  }
  return `${prefix}-${year}-${String(max + 1).padStart(3, '0')}`;
}

/* ---------- Calculations ---------- */
export function quoteTotals(q) {
  const lines = (q.items || []).map((it) => round2((Number(it.qty) || 0) * (Number(it.price) || 0)));
  const subtotal = round2(lines.reduce((a, b) => a + b, 0));
  const discount = round2(Number(q.discount) || 0);
  const taxable = round2(Math.max(0, subtotal - discount));
  const f = fiscal(q);
  const rate = f.rate;
  const vat = round2(taxable * rate / 100);
  const { stamp, stampDue } = stampFor(f, taxable);
  return { lines, subtotal, discount, taxable, rate, vat, stamp, stampDue, forf: f.forf, note: f.note, total: round2(taxable + vat + stamp) };
}
export function quoteEffectiveStatus(q) {
  if (q.status === 'inviato' && q.validUntil && q.validUntil < today()) return 'scaduto';
  return q.status || 'bozza';
}

export function invoiceTotal(i) {
  const amount = Number(i.amount) || 0;
  const f = fiscal(i);
  return round2(amount + amount * f.rate / 100 + stampFor(f, amount).stamp);
}
export const invoiceOverdue = (i) => i.status === 'emessa' && i.dueDate && i.dueDate < today();

export function projectPaid(p) {
  return round2((p.tranches || []).filter((t) => t.paid).reduce((a, t) => a + (Number(t.amount) || 0), 0));
}

// Next renewal date of a maintenance contract: start + N*12 months, first one after today.
export function maintenanceRenewal(m) {
  if (!m.startDate) return null;
  const months = Number(m.minMonths) || 12;
  let d = addMonths(m.startDate, months);
  let guard = 0;
  while (d < today() && guard++ < 50) d = addMonths(d, 12);
  return d;
}
export function maintenanceMinutesThisMonth(m) {
  const ym = today().slice(0, 7);
  return (m.logs || []).filter((l) => (l.date || '').startsWith(ym)).reduce((a, l) => a + (Number(l.minutes) || 0), 0);
}

export const clientName = (id) => (db.get('clients', id) || {}).name || 'Cliente rimosso';
export const clientOpts = () => db.all('clients').sort((a, b) => (a.name || '').localeCompare(b.name || '')).map((c) => [c.id, c.name]);
export const projectOpts = (clientId) => db.all('projects').filter((p) => !clientId || p.clientId === clientId).map((p) => [p.id, `${p.title} · ${clientName(p.clientId)}`]);

/* ---------- Agenda: every dated thing in one list ---------- */
export function agenda({ from = addDays(today(), -60), to = addDays(today(), 120) } = {}) {
  const ev = [];
  const push = (e) => { if (e.date && e.date >= from && e.date <= to) ev.push(e); };
  for (const d of db.all('deadlines')) {
    push({ date: d.date, title: d.title, kind: d.kind || 'Altro', clientId: d.clientId, done: Boolean(d.done), href: null, src: 'deadline', id: d.id });
  }
  for (const i of db.all('invoices')) {
    if (i.status === 'emessa') push({ date: i.dueDate, title: `Incasso fattura ${i.number || ''}`.trim(), kind: 'Pagamento', clientId: i.clientId, href: '#/fatture', amount: invoiceTotal(i), src: 'invoice' });
  }
  for (const p of db.all('projects')) {
    if (!['consegnato', 'annullato'].includes(p.status)) push({ date: p.dueDate, title: `Consegna: ${p.title}`, kind: 'Consegna', clientId: p.clientId, href: `#/lavori/${p.id}`, src: 'project' });
    for (const t of p.tranches || []) if (!t.paid && t.dueDate) push({ date: t.dueDate, title: `${t.label} · ${p.title}`, kind: 'Pagamento', clientId: p.clientId, href: `#/lavori/${p.id}`, amount: t.amount, src: 'tranche' });
  }
  for (const m of db.all('maintenances')) {
    if (m.status !== 'attivo') continue;
    push({ date: maintenanceRenewal(m), title: `Rinnovo manutenzione ${PLANS[m.plan]?.label || ''}`.trim(), kind: 'Rinnovo', clientId: m.clientId, href: `#/manutenzioni/${m.id}`, src: 'maintenance' });
    if (m.domainExpiry) push({ date: m.domainExpiry, title: `Scadenza dominio ${m.domain || ''}`.trim(), kind: 'Rinnovo dominio', clientId: m.clientId, href: `#/manutenzioni/${m.id}`, src: 'domain' });
  }
  // F24 payments (taxes, INPS, stamp duty) of the years in range.
  for (let y = Number(from.slice(0, 4)); y <= Number(to.slice(0, 4)); y++) {
    for (const x of F.schedule(y)) push({ date: x.date, title: `F24: ${x.what}`, kind: 'Fiscale', href: '#/conti', amount: x.amount, done: x.done, src: 'f24' });
  }
  // Next meeting saved in the client's notebook (Appunti e riunioni).
  for (const c of db.all('clients')) {
    const m = c.notebook && c.notebook.meeting;
    if (m && m.date) push({ date: m.date, time: m.time || '', title: `Riunione con ${c.name}`, kind: 'Appuntamento', clientId: c.id, href: `#/clienti/${c.id}/riunione`, src: 'meeting' });
  }
  for (const q of db.all('quotes')) {
    if (q.status === 'inviato') push({ date: q.validUntil, title: `Validità preventivo ${q.number}`, kind: 'Preventivo', clientId: q.clientId, href: `#/preventivi/${q.id}`, src: 'quote' });
  }
  // Agendly appointments (linked to a client when created from the admin).
  if (agendlySession()) {
    const links = new Map(db.all('appointments').map((a) => [a.itemId, a]));
    for (const it of agendlyState().items) {
      if (it.status === 'completato') continue;
      const l = links.get(it.id) || {};
      push({ date: it.date, time: it.time || '', title: it.title, kind: 'Agendly', clientId: l.clientId, href: itemUrl(it), external: true, src: 'agendly' });
    }
  }
  return ev.sort((a, b) => (a.date + (a.time || '')).localeCompare(b.date + (b.time || '')));
}

/* ---------- Potenziali clienti ---------- */
// What Frame Lab can offer (products in the showcase + services on the price list).
export const OFFERS = ['Sito web', 'Sito + gestionale', 'Landing e annunci', 'Web app su misura', 'Nexogo', 'Gestora', 'Bloom', 'Agendly', 'Kairo', 'FoodCost', 'Segreti in cucina', 'Da valutare'];
export const SECTORS = ['Ristorante', 'Pizzeria', 'Bar', 'Pasticceria', 'Panificio', 'Hotel e B&B', 'Negozio', 'Parrucchiere', 'Centro estetico', 'Palestra', 'Studio professionale', 'Agenzia immobiliare', 'Artigiano', 'Officina', 'Associazione'];
// Sector suggestions: the defaults plus whatever has already been typed.
export const sectorList = () => Array.from(new Set([...SECTORS, ...db.all('prospects').map((p) => p.sector).filter(Boolean)])).sort((a, b) => a.localeCompare(b, 'it'));
export const prospectFields = () => [
  { k: 'name', label: 'Nome dell\'azienda', required: true, full: true },
  { k: 'maps', label: 'Posizione su Google Maps', full: true, placeholder: 'Incolla il link di Maps (Condividi > Copia link) o scrivi l\'indirizzo', help: 'Va bene anche solo via e città: il pulsante "Maps" lo cerca per te.' },
  { k: 'sector', label: 'Ramo', required: true, list: sectorList, placeholder: 'Es. Ristorante' },
  { k: 'offer', label: 'Prodotto da proporre', type: 'select', required: true, options: OFFERS.map((o) => [o, o]), def: 'Sito web' },
  { k: 'status', label: 'Stato', type: 'select', required: true, options: statusOpts('prospect'), def: 'da-contattare' },
  { k: 'phone', label: 'Telefono', type: 'tel', help: 'Facoltativo' },
  { k: 'notes', label: 'Note', type: 'textarea', full: true, rows: 2, placeholder: 'Facoltativo: chi hai sentito, cosa hanno detto, quando richiamare' },
];
// Link to open the place: the pasted Maps link, or a Maps search for whatever text was written.
export function mapsHref(v) {
  const t = String(v || '').trim();
  if (!t) return '';
  if (/^https:\/\/\S+$/i.test(t)) return t;
  return `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(t)}`;
}

/* ---------- Form schemas ---------- */
export const clientFields = [
  { k: 'name', label: 'Ragione sociale o nome', required: true, full: true },
  { k: 'kind', label: 'Tipo', type: 'select', required: true, options: [['azienda', 'Azienda'], ['professionista', 'Professionista'], ['privato', 'Privato'], ['ente', 'Ente o associazione']], def: 'azienda' },
  { k: 'status', label: 'Stato', type: 'select', required: true, options: statusOpts('client'), def: 'attivo' },
  { k: 'contact', label: 'Referente' },
  { k: 'email', label: 'Email', type: 'email' },
  { k: 'phone', label: 'Telefono', type: 'tel' },
  { k: 'website', label: 'Sito web', placeholder: 'www.esempio.it' },
  { k: 'vat', label: 'Partita IVA' },
  { k: 'taxCode', label: 'Codice fiscale' },
  { k: 'sdi', label: 'Codice SDI' },
  { k: 'pec', label: 'PEC', type: 'email' },
  { k: 'address', label: 'Indirizzo', full: true },
  { k: 'zip', label: 'CAP' },
  { k: 'city', label: 'Città' },
  { k: 'province', label: 'Provincia' },
  { k: 'source', label: 'Come ci ha conosciuto', type: 'select', options: [['passaparola', 'Passaparola'], ['sito', 'Sito web'], ['social', 'Social'], ['whatsapp', 'WhatsApp'], ['evento', 'Evento'], ['contatto-diretto', 'Contatto diretto (potenziali clienti)'], ['altro', 'Altro']] },
  { k: 'notes', label: 'Note', type: 'textarea', full: true },
];

export const projectFields = () => [
  { k: 'title', label: 'Nome del lavoro', required: true, full: true },
  { k: 'clientId', label: 'Cliente', type: 'select', required: true, options: clientOpts },
  { k: 'kind', label: 'Tipo', type: 'select', required: true, options: PROJECT_KINDS.map((k) => [k, k]), def: 'Sito web' },
  { k: 'status', label: 'Stato', type: 'select', required: true, options: statusOpts('project'), def: 'da-iniziare' },
  { k: 'progress', label: 'Avanzamento %', type: 'number', min: 0, max: 100, def: 0 },
  { k: 'startDate', label: 'Inizio', type: 'date', def: today() },
  { k: 'dueDate', label: 'Consegna prevista', type: 'date' },
  { k: 'amount', label: netLabel('Importo'), type: 'money' },
  { k: 'url', label: 'Indirizzo online', placeholder: 'https://' },
  { k: 'repo', label: 'Repository o cartella' },
  { k: 'notes', label: 'Note', type: 'textarea', full: true },
];

export const maintenanceFields = () => [
  { k: 'clientId', label: 'Cliente', type: 'select', required: true, options: clientOpts },
  { k: 'projectId', label: 'Sito o progetto collegato', type: 'select', options: () => projectOpts() },
  { k: 'plan', label: 'Piano', type: 'select', required: true, options: [['base', 'Base · 30 €/mese'], ['plus', 'Plus · 60 €/mese'], ['custom', 'Personalizzato']], def: 'base' },
  { k: 'monthlyFee', label: netLabel('Canone mensile'), type: 'money', help: 'Lascia vuoto per usare il prezzo del piano' },
  { k: 'status', label: 'Stato', type: 'select', required: true, options: statusOpts('maintenance'), def: 'attivo' },
  { k: 'billing', label: 'Fatturazione', type: 'select', required: true, options: [['mensile', 'Mensile'], ['trimestrale', 'Trimestrale'], ['semestrale', 'Semestrale'], ['annuale', 'Annuale']], def: 'annuale' },
  { k: 'startDate', label: 'Data di inizio', type: 'date', required: true, def: today() },
  { k: 'minMonths', label: 'Durata minima (mesi)', type: 'number', min: 1, def: 12 },
  { k: 'siteUrl', label: 'Sito', placeholder: 'https://' },
  { k: 'domain', label: 'Dominio', placeholder: 'esempio.it' },
  { k: 'domainExpiry', label: 'Scadenza dominio', type: 'date' },
  { k: 'hosting', label: 'Hosting', placeholder: 'es. GitHub Pages, Aruba…' },
  { k: 'notes', label: 'Note', type: 'textarea', full: true },
];

export const invoiceFields = (doc = {}) => [
  { k: 'number', label: 'Numero', required: true },
  { k: 'clientId', label: 'Cliente', type: 'select', required: true, options: clientOpts },
  { k: 'description', label: 'Descrizione', required: true, full: true },
  { k: 'date', label: 'Data', type: 'date', required: true, def: today() },
  { k: 'dueDate', label: 'Scadenza pagamento', type: 'date' },
  { k: 'amount', label: fiscal(doc).forf ? 'Importo' : 'Imponibile', type: 'money', required: true },
  ...(fiscal(doc).forf ? [] : [{ k: 'vatRate', label: 'IVA %', type: 'number', min: 0, max: 100, def: settings().vatRate }]),
  { k: 'status', label: 'Stato', type: 'select', required: true, options: statusOpts('invoice'), def: 'da-emettere' },
  { k: 'paidDate', label: 'Data incasso', type: 'date' },
  { k: 'notes', label: 'Note', type: 'textarea', full: true },
];

export const deadlineFields = () => [
  { k: 'title', label: 'Cosa', required: true, full: true },
  { k: 'date', label: 'Data', type: 'date', required: true, def: today() },
  { k: 'kind', label: 'Tipo', type: 'select', required: true, options: DEADLINE_KINDS.map((k) => [k, k]), def: 'Altro' },
  { k: 'clientId', label: 'Cliente', type: 'select', options: clientOpts },
  { k: 'done', label: 'Fatto', type: 'checkbox' },
  { k: 'notes', label: 'Note', type: 'textarea', full: true },
];

/* ---------- Cross-entity actions ---------- */
export async function projectFromQuote(q) {
  const t = quoteTotals(q);
  const split = [['Acconto 20%', 20], ['Saldo a lavoro finito 80%', 80]];
  const project = await db.save('projects', {
    title: q.title || `Lavoro da ${q.number}`,
    clientId: q.clientId, quoteId: q.id, kind: q.kind || 'Sito web',
    status: 'da-iniziare', progress: 0, startDate: today(), amount: t.taxable,
    tranches: split.map(([label, pct], i) => ({ label, pct, amount: round2(t.taxable * pct / 100), paid: false, dueDate: i === 0 ? today() : '' })),
    tasks: [], notes: '',
  });
  await db.save('quotes', { ...q, projectId: project.id, status: 'accettato' });
  return project;
}

export async function invoiceFor({ clientId, description, amount, source, refId, extra = {} }) {
  const s = settings();
  const date = today();
  return db.save('invoices', {
    number: nextNumber('invoices', 'FT', date), clientId, description, amount: round2(amount),
    regime: s.taxRegime, vatRate: s.vatRate, stampCharge: s.stampCharge, date, dueDate: addDays(date, s.invoiceDueDays), status: 'da-emettere',
    source, refId, paidDate: '', notes: '', ...extra,
  });
}

export const BILLING_MONTHS = { mensile: 1, trimestrale: 3, semestrale: 6, annuale: 12 };
export const maintenanceFee = (m) => (m.monthlyFee || m.monthlyFee === 0 ? Number(m.monthlyFee) : PLANS[m.plan]?.fee || 0);

/* ---------- Dashboard numbers ---------- */
export function kpis() {
  const t = today();
  const activeM = db.all('maintenances').filter((m) => m.status === 'attivo');
  const mrr = activeM.reduce((a, m) => a + maintenanceFee(m), 0);
  const quotes = db.all('quotes');
  const open = quotes.filter((q) => ['bozza', 'inviato'].includes(quoteEffectiveStatus(q)));
  const decided = quotes.filter((q) => ['accettato', 'rifiutato'].includes(q.status));
  const accepted = decided.filter((q) => q.status === 'accettato').length;
  const invoices = db.all('invoices');
  const toCollect = invoices.filter((i) => i.status === 'emessa');
  const overdue = toCollect.filter(invoiceOverdue);
  const year = t.slice(0, 4);
  const paidYear = invoices.filter((i) => i.status === 'pagata' && (i.paidDate || i.date || '').startsWith(year));
  const projects = db.all('projects');
  return {
    clients: db.all('clients').filter((c) => c.status === 'attivo').length,
    leads: db.all('clients').filter((c) => c.status === 'lead').length,
    mrr, arr: mrr * 12, activeMaint: activeM.length,
    openQuotes: open.length, openQuotesValue: open.reduce((a, q) => a + quoteTotals(q).taxable, 0),
    winRate: decided.length ? Math.round(accepted / decided.length * 100) : null,
    activeProjects: projects.filter((p) => ['in-corso', 'in-revisione', 'da-iniziare'].includes(p.status)).length,
    toCollect: toCollect.reduce((a, i) => a + invoiceTotal(i), 0),
    overdue: overdue.reduce((a, i) => a + invoiceTotal(i), 0), overdueCount: overdue.length,
    paidYear: paidYear.reduce((a, i) => a + (Number(i.amount) || 0), 0),
    toIssue: invoices.filter((i) => i.status === 'da-emettere').length,
  };
}

// Revenue (taxable, invoices paid) for the last 12 months.
export function revenueByMonth() {
  const now = parseDate(today());
  const months = [];
  for (let k = 11; k >= 0; k--) {
    const d = new Date(now.getFullYear(), now.getMonth() - k, 1);
    months.push({ key: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`, label: d.toLocaleDateString('it-IT', { month: 'short' }).replace('.', ''), value: 0 });
  }
  for (const i of db.all('invoices')) {
    if (i.status !== 'pagata') continue;
    const m = months.find((x) => x.key === (i.paidDate || i.date || '').slice(0, 7));
    if (m) m.value += Number(i.amount) || 0;
  }
  return months;
}

export const isSoon = (date, days = 14) => { const n = daysBetween(today(), date); return n !== null && n >= 0 && n <= days; };
