// Money in, money out, and the taxes of the regime forfettario (estimates, not tax advice).
import * as db from './db.js';
import { settings, invoiceTotal, fiscal, STAMP_THRESHOLD, STAMP_AMOUNT } from './model.js';
import { today, round2, iso, parseDate } from './ui.js';

/* ---------- Expenses ---------- */
export const EXPENSE_CATS = [
  ['software', 'Software e abbonamenti'],
  ['hosting', 'Hosting e domini'],
  ['hardware', 'Computer e attrezzatura'],
  ['commercialista', 'Commercialista e consulenze'],
  ['marketing', 'Pubblicità e marketing'],
  ['formazione', 'Formazione'],
  ['telefono', 'Telefono e internet'],
  ['trasporti', 'Viaggi e trasporti'],
  ['banca', 'Banca e commissioni'],
  ['contributi', 'Contributi INPS'],
  ['imposte', 'Imposte (F24)'],
  ['bollo', 'Bollo fatture'],
  ['altro', 'Altro'],
];
export const catLabel = (k) => (EXPENSE_CATS.find(([v]) => v === k) || [, 'Altro'])[1];
export const FISCAL_CATS = ['contributi', 'imposte', 'bollo'];

export const expenseFields = () => [
  { k: 'description', label: 'Descrizione', required: true, full: true, placeholder: 'es. Abbonamento Figma' },
  { k: 'date', label: 'Data', type: 'date', required: true, def: today() },
  { k: 'amount', label: 'Importo pagato (€)', type: 'money', required: true, min: 0 },
  { k: 'category', label: 'Categoria', type: 'select', required: true, options: EXPENSE_CATS, def: 'software' },
  { k: 'supplier', label: 'Fornitore' },
  { k: 'notes', label: 'Note', type: 'textarea', full: true },
];

const yearOf = (d) => Number(String(d || '').slice(0, 4)) || 0;
const expensesIn = (y) => db.all('expenses').filter((e) => yearOf(e.date) === y);

/* ---------- Parameters ---------- */
// Defaults for a software developer in regime forfettario. All editable from the page.
export const TAX_DEFAULTS = {
  startYear: Number(today().slice(0, 4)),
  openDate: '',
  rate: 5,            // imposta sostitutiva: 5% for the first 5 years if requirements are met, then 15%
  coeff: 67,          // coefficiente di redditività (programmazione informatica)
  inps: 'separata',   // separata | artigiani | commercianti
  inpsRate: 26.07,    // Gestione Separata, professionisti senza cassa
  otherCover: true,   // already insured elsewhere (owner is an employee, confirmed 2026-12-03): Gestione Separata at 24%
  fixedContrib: 0,    // artigiani/commercianti: contributo minimale annuo
  minIncome: 0,       // artigiani/commercianti: reddito minimale
  reduction35: false, // riduzione 35% contributi artigiani/commercianti (su domanda)
  split: 50,          // primo acconto imposta % (secondo = resto)
  chamberFee: 0,      // diritto camerale annuale (solo imprese iscritte)
  dueJune: '06-30',
  dueNov: '11-30',
};
export function taxParams() {
  const p = { ...TAX_DEFAULTS, ...(settings().tax || {}) };
  if (p.openDate) p.startYear = yearOf(p.openDate);
  return p;
}
// Gestione Separata 2026 (INPS, 3 Feb 2026): 24% for professionals already covered by another
// compulsory pension scheme (employees, pensioners). No minimale to pay in that case either.
export const REDUCED_SEPARATA = 24;
export const EMPLOYEE_LIMIT = 35000; // forfettario: employee income of the previous year (2025 and 2026 rule)
const usesReduced = (p) => p.inps === 'separata' && !!p.otherCover;
export const inpsRateOf = (p = taxParams()) => (usesReduced(p) ? REDUCED_SEPARATA : Number(p.inpsRate));
export const INPS_TYPES = [['separata', 'Gestione Separata (libero professionista)'], ['artigiani', 'Artigiani'], ['commercianti', 'Commercianti']];

export const taxFields = () => [
  { k: 'openDate', label: 'Data di apertura della P.IVA', type: 'date', help: 'Serve per il limite di 85.000 € del primo anno, che va ridotto ai giorni di attività.' },
  { k: 'rate', label: 'Aliquota imposta sostitutiva', type: 'select', required: true, options: [['5', '5% (primi 5 anni, se hai i requisiti)'], ['15', '15%']], help: 'Con il 5% dal sesto anno il calcolo passa da solo al 15%.' },
  { k: 'coeff', label: 'Coefficiente di redditività %', type: 'number', min: 1, max: 100, step: '1', required: true, help: 'Dipende dal codice ATECO: 67% per la produzione di software.' },
  { k: 'inps', label: 'Cassa INPS', type: 'select', required: true, options: INPS_TYPES },
  { k: 'otherCover', label: 'Sono anche dipendente (altra previdenza obbligatoria): Gestione Separata al 24%', type: 'checkbox', full: true, help: `Vale solo per la Gestione Separata e finché il rapporto di lavoro c'è. Il forfettario resta possibile se l'anno prima i redditi da dipendente non superano ${EMPLOYEE_LIMIT.toLocaleString('it-IT')} € (regola 2025 e 2026), salvo rapporto cessato.` },
  { k: 'inpsRate', label: 'Aliquota contributi %', type: 'number', min: 0, max: 50, step: '0.01', required: true, help: 'Gestione Separata 26,07% (24% se hai spuntato la casella sopra: la usa da sola). Artigiani e commercianti: aliquota sul reddito oltre il minimale.' },
  { k: 'fixedContrib', label: 'Contributo fisso annuo (€)', type: 'money', help: 'Solo artigiani e commercianti: il minimale della circolare INPS dell\'anno.' },
  { k: 'minIncome', label: 'Reddito minimale (€)', type: 'money', help: 'Solo artigiani e commercianti.' },
  { k: 'reduction35', label: 'Riduzione del 35% dei contributi (artigiani e commercianti, va chiesta all\'INPS)', type: 'checkbox', full: true },
  { k: 'split', label: 'Primo acconto imposta %', type: 'number', min: 0, max: 100, step: '1', required: true, help: 'Il secondo acconto è il resto. Chiedi al commercialista se 50/50 o 40/60.' },
  { k: 'chamberFee', label: 'Diritto camerale annuo (€)', type: 'money', help: 'Solo se sei iscritto al Registro imprese.' },
];

/* ---------- Income ---------- */
// Cash principle: an invoice counts in the year it was paid. Stamp duty charged to the client is revenue too.
export function revenue(y) {
  let total = 0;
  for (const i of db.all('invoices')) {
    if (i.status !== 'pagata' || yearOf(i.paidDate || i.date) !== y) continue;
    const f = fiscal(i);
    total += f.forf ? invoiceTotal(i) : Number(i.amount) || 0;
  }
  return round2(total);
}

const LIMIT = 85000;
const LIMIT_OUT = 100000;
export function limitInfo(y) {
  const p = taxParams();
  let limit = LIMIT;
  if (y === p.startYear) {
    // First year: limit proportional to the days of activity, from 1 January if the opening date is unknown.
    const open = p.openDate;
    const d = parseDate(open);
    if (d && d.getFullYear() === y) {
      const days = Math.round((new Date(y, 11, 31) - d) / 86400000) + 1;
      limit = round2(LIMIT * days / (new Date(y, 1, 29).getMonth() === 1 ? 366 : 365));
    }
  }
  const rev = revenue(y);
  return { limit, rev, pct: Math.min(100, rev / limit * 100), over: rev > limit, out: rev > LIMIT_OUT };
}

/* ---------- Taxes and contributions of a tax year ---------- */
const active = (y) => y >= taxParams().startYear;
const rateFor = (y) => { const p = taxParams(); return Number(p.rate) === 5 && y - p.startYear >= 5 ? 15 : Number(p.rate); };
const red = () => (taxParams().reduction35 ? 0.65 : 1);

export function grossIncome(y) {
  return active(y) ? round2(revenue(y) * Number(taxParams().coeff) / 100) : 0;
}
// INPS contributions owed for the income of year y.
export function contribution(y) {
  if (!active(y)) return { fixed: 0, variable: 0, total: 0 };
  const p = taxParams();
  const gross = grossIncome(y);
  if (p.inps === 'separata') {
    const v = round2(gross * inpsRateOf(p) / 100);
    return { fixed: 0, variable: v, total: v };
  }
  const fixed = round2((Number(p.fixedContrib) || 0) * red());
  const variable = round2(Math.max(0, gross - (Number(p.minIncome) || 0)) * Number(p.inpsRate) / 100 * red());
  return { fixed, variable, total: round2(fixed + variable) };
}

/* ---------- F24 schedule ---------- */
// Moves a date falling on Saturday or Sunday to the next Monday.
function workday(dateIso) {
  const d = parseDate(dateIso);
  while (d.getDay() === 0 || d.getDay() === 6) d.setDate(d.getDate() + 1);
  return iso(d);
}
const at = (y, md) => workday(`${y}-${md}`);
const lastFeb = (y) => iso(new Date(y, 2, 0));

// Acconti of the imposta sostitutiva paid during year y (historical method: based on the tax of y-1).
function taxAcconti(y) {
  const base = taxDue(y - 1);
  const split = Number(taxParams().split) / 100;
  if (base < 51.65) return [0, 0];
  if (base < 257.52) return [0, round2(base)];
  return [round2(base * split), round2(base - round2(base * split))];
}
function variableAcconti(y) {
  const p = taxParams();
  const base = contribution(y - 1).variable;
  if (!base) return [0, 0];
  if (p.inps === 'separata') return [round2(base * 0.4), round2(base * 0.4)];
  const split = Number(p.split) / 100;
  return [round2(base * split), round2(base - round2(base * split))];
}

// INPS paid in calendar year y: recorded payments plus scheduled ones not recorded yet. Deductible in y.
function inpsPaidIn(y) {
  const recorded = expensesIn(y).filter((e) => e.category === 'contributi').reduce((a, e) => a + (Number(e.amount) || 0), 0);
  const planned = inpsSchedule(y).filter((x) => !paymentDone(x.key)).reduce((a, x) => a + Math.max(0, x.amount), 0);
  return round2(recorded + planned);
}

export function taxDue(y) {
  if (!active(y)) return 0;
  const taxable = Math.max(0, grossIncome(y) - inpsPaidIn(y));
  return round2(taxable * rateFor(y) / 100);
}
export function taxBreakdown(y) {
  const p = taxParams();
  const rev = revenue(y);
  const gross = grossIncome(y);
  const inps = inpsPaidIn(y);
  const taxable = Math.max(0, round2(gross - inps));
  return { rev, coeff: Number(p.coeff), gross, inps, taxable, rate: rateFor(y), tax: taxDue(y), contrib: contribution(y) };
}

// INPS items due in calendar year y (no taxes): used both for the schedule and for the deduction.
function inpsSchedule(y) {
  const p = taxParams();
  const out = [];
  const add = (date, what, code, amount, key) => { if (amount > 0.005) out.push({ date, what, code, amount: round2(amount), kind: 'contributi', key: `${key}-${y}` }); };
  const cPrev = contribution(y - 1);
  const [a1prev, a2prev] = variableAcconti(y - 1);
  const [a1, a2] = variableAcconti(y);
  const label = p.inps === 'separata' ? 'Gestione Separata' : p.inps === 'artigiani' ? 'Artigiani' : 'Commercianti';
  const code = p.inps === 'separata' ? 'INPS P10' : p.inps === 'artigiani' ? 'INPS AP' : 'INPS CP';
  const fixCode = p.inps === 'artigiani' ? 'INPS AF' : 'INPS CF';
  if (active(y - 1)) add(at(y, p.dueJune), `${label}: saldo contributi ${y - 1}`, code, cPrev.variable - a1prev - a2prev, 'inps-saldo');
  add(at(y, p.dueJune), `${label}: primo acconto ${y}`, code, a1, 'inps-acc1');
  add(at(y, p.dueNov), `${label}: secondo acconto ${y}`, code, a2, 'inps-acc2');
  if (p.inps !== 'separata') {
    const cur = contribution(y).fixed / 4;
    if (active(y - 1)) add(at(y, '02-16'), `${label}: quarta rata fissa ${y - 1}`, fixCode, contribution(y - 1).fixed / 4, 'inps-fix4');
    add(at(y, '05-16'), `${label}: prima rata fissa ${y}`, fixCode, cur, 'inps-fix1');
    add(at(y, '08-20'), `${label}: seconda rata fissa ${y}`, fixCode, cur, 'inps-fix2');
    add(at(y, '11-16'), `${label}: terza rata fissa ${y}`, fixCode, cur, 'inps-fix3');
  }
  return out;
}

// Stamp duty on electronic invoices issued in each quarter of year y.
function stampByQuarter(y) {
  const q = [0, 0, 0, 0];
  for (const i of db.all('invoices')) {
    if (!['emessa', 'pagata'].includes(i.status) || yearOf(i.date) !== y) continue;
    const f = fiscal(i);
    if (f.forf && (Number(i.amount) || 0) > STAMP_THRESHOLD) q[Math.floor((Number(i.date.slice(5, 7)) - 1) / 3)] += STAMP_AMOUNT;
  }
  return q;
}

// Every payment due in calendar year y, sorted by date.
export function schedule(y) {
  const p = taxParams();
  const out = [];
  const add = (date, what, code, amount, kind, key) => { if (amount > 0.005) out.push({ date, what, code, amount: round2(amount), kind, key: `${key}-${y}` }); };

  // Imposta sostitutiva
  const [t1prev, t2prev] = taxAcconti(y - 1);
  const [t1, t2] = taxAcconti(y);
  if (active(y - 1)) add(at(y, p.dueJune), `Imposta sostitutiva: saldo ${y - 1}`, '1792', taxDue(y - 1) - t1prev - t2prev, 'imposte', 'tax-saldo');
  add(at(y, p.dueJune), `Imposta sostitutiva: primo acconto ${y}`, '1790', t1, 'imposte', 'tax-acc1');
  add(at(y, p.dueNov), `Imposta sostitutiva: ${t1 ? 'secondo acconto' : 'acconto unico'} ${y}`, '1791', t2, 'imposte', 'tax-acc2');

  out.push(...inpsSchedule(y));

  // Diritto camerale
  if (active(y) && Number(p.chamberFee) > 0) add(at(y, p.dueJune), `Diritto camerale ${y}`, '3850', Number(p.chamberFee), 'imposte', 'camera');

  // Bollo fatture elettroniche: Q1 and Q2 can slide when small, Q4 of last year in February.
  const sq = stampByQuarter(y);
  const prevQ4 = stampByQuarter(y - 1)[3];
  if (prevQ4) add(lastFeb(y), `Bollo fatture elettroniche, ottobre-dicembre ${y - 1}`, '2524', prevQ4, 'bollo', 'bollo-q4');
  const q1Late = sq[0] < 5000;
  const q12Late = sq[0] + sq[1] < 5000;
  if (!q1Late) add(at(y, '05-31'), `Bollo fatture elettroniche, gennaio-marzo ${y}`, '2521', sq[0], 'bollo', 'bollo-q1');
  if (q12Late) {
    add(at(y, '11-30'), `Bollo fatture elettroniche, gennaio-giugno ${y}`, '2521 e 2522', sq[0] + sq[1], 'bollo', 'bollo-q12');
  } else {
    add(at(y, '09-30'), `Bollo fatture elettroniche, ${q1Late ? 'gennaio-giugno' : 'aprile-giugno'} ${y}`, q1Late ? '2521 e 2522' : '2522', (q1Late ? sq[0] : 0) + sq[1], 'bollo', 'bollo-q2');
  }
  add(at(y, '11-30'), `Bollo fatture elettroniche, luglio-settembre ${y}`, '2523', sq[2], 'bollo', 'bollo-q3');

  return out.sort((a, b) => a.date.localeCompare(b.date) || a.what.localeCompare(b.what))
    .map((x) => ({ ...x, done: paymentDone(x.key) }));
}

export const paymentDone = (key) => db.all('expenses').some((e) => e.f24Key === key);

/* ---------- Summaries ---------- */
export function monthly(y) {
  const months = Array.from({ length: 12 }, (_, m) => ({
    key: `${y}-${String(m + 1).padStart(2, '0')}`,
    label: new Date(y, m, 1).toLocaleDateString('it-IT', { month: 'short' }).replace('.', ''),
    inc: 0, out: 0,
  }));
  for (const i of db.all('invoices')) {
    if (i.status !== 'pagata') continue;
    const m = months.find((x) => x.key === (i.paidDate || i.date || '').slice(0, 7));
    if (m) m.inc += fiscal(i).forf ? invoiceTotal(i) : Number(i.amount) || 0;
  }
  for (const e of db.all('expenses')) {
    const m = months.find((x) => x.key === (e.date || '').slice(0, 7));
    if (m) m.out += Number(e.amount) || 0;
  }
  return months;
}

export function byCategory(y) {
  const map = new Map();
  for (const e of expensesIn(y)) map.set(e.category || 'altro', (map.get(e.category || 'altro') || 0) + (Number(e.amount) || 0));
  return [...map.entries()].map(([k, v]) => ({ k, label: catLabel(k), value: round2(v) })).sort((a, b) => b.value - a.value);
}

export function summary(y) {
  const rev = revenue(y);
  const exp = expensesIn(y);
  const out = round2(exp.reduce((a, e) => a + (Number(e.amount) || 0), 0));
  const costs = round2(exp.filter((e) => !FISCAL_CATS.includes(e.category)).reduce((a, e) => a + (Number(e.amount) || 0), 0));
  const tax = taxDue(y);
  const contrib = contribution(y).total;
  const p = taxParams();
  // Share of each euro collected to set aside: contributions plus tax on the income net of contributions.
  const inpsK = inpsRateOf(p) * (p.inps === 'separata' ? 1 : red()) / 100;
  const reservePct = round2(Number(p.coeff) * (inpsK + rateFor(y) / 100 * (1 - inpsK)));
  return { rev, out, costs, tax, contrib, net: round2(rev - costs - tax - contrib), cash: round2(rev - out), reservePct };
}

export function years() {
  const set = new Set([Number(today().slice(0, 4)), Number(today().slice(0, 4)) + 1, taxParams().startYear]);
  for (const i of db.all('invoices')) if (yearOf(i.paidDate || i.date)) set.add(yearOf(i.paidDate || i.date));
  for (const e of db.all('expenses')) if (yearOf(e.date)) set.add(yearOf(e.date));
  return [...set].filter((y) => y > 1999).sort();
}
