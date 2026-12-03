// Link to Agendly (separate Firebase project): sign in with the Agendly account and
// read/write its items through the REST APIs. Agendly's own Firestore rules apply:
// the admin can only touch what that account can touch in the Agendly app.
import { agendlyConfig } from './config.js';

const KEY = 'fl-agendly-session';
const PREF = 'fl-agendly-target';
const IDT = 'https://identitytoolkit.googleapis.com/v1';
const STS = 'https://securetoken.googleapis.com/v1/token';
export const APP_URL = 'https://agendly-372bf.web.app';
export const TZ = 'Europe/Rome';

let session = null; // { uid, email, idToken, refreshToken, exp }
let cache = { items: [], agendas: [], loaded: false, error: '' };
const listeners = new Set();
export const onAgendlyChange = (fn) => listeners.add(fn);
const emit = () => listeners.forEach((fn) => fn());

const ERR = {
  EMAIL_NOT_FOUND: 'Email o password di Agendly non corretti.',
  INVALID_PASSWORD: 'Email o password di Agendly non corretti.',
  INVALID_LOGIN_CREDENTIALS: 'Email o password di Agendly non corretti. Se in Agendly entri con Google, usa "Crea una password".',
  TOO_MANY_ATTEMPTS_TRY_LATER: 'Troppi tentativi. Riprova tra qualche minuto.',
  USER_DISABLED: 'Account Agendly disattivato.',
};

function save() {
  try { if (session) localStorage.setItem(KEY, JSON.stringify(session)); else localStorage.removeItem(KEY); } catch { /* ignore */ }
}
export function restoreAgendly() {
  try { session = JSON.parse(localStorage.getItem(KEY)); } catch { session = null; }
  return session;
}
export const agendlySession = () => session;
export const agendlyState = () => cache;

async function post(url, body, form = false) {
  let res;
  try {
    res = await fetch(url, { method: 'POST', headers: { 'Content-Type': form ? 'application/x-www-form-urlencoded' : 'application/json' }, body: form ? new URLSearchParams(body) : JSON.stringify(body) });
  } catch { throw new Error('Agendly non raggiungibile. Controlla la connessione.'); }
  const json = await res.json().catch(() => ({}));
  if (!res.ok) { const code = (json.error?.message || '').split(' ')[0]; throw new Error(ERR[code] || 'Collegamento ad Agendly non riuscito.'); }
  return json;
}

export async function connectAgendly(email, password) {
  const r = await post(`${IDT}/accounts:signInWithPassword?key=${agendlyConfig.apiKey}`, { email, password, returnSecureToken: true });
  session = { uid: r.localId, email: r.email, idToken: r.idToken, refreshToken: r.refreshToken, exp: Date.now() + Number(r.expiresIn) * 1000 };
  save();
  await loadAgendly();
}
export async function agendlyPasswordEmail(email) {
  await post(`${IDT}/accounts:sendOobCode?key=${agendlyConfig.apiKey}`, { requestType: 'PASSWORD_RESET', email });
}
export function disconnectAgendly() {
  session = null; save();
  try { localStorage.removeItem(PREF); } catch { /* ignore */ }
  cache = { items: [], agendas: [], loaded: false, error: '' };
  emit();
}

async function token() {
  if (Date.now() > session.exp - 60000) {
    const r = await post(`${STS}?key=${agendlyConfig.apiKey}`, { grant_type: 'refresh_token', refresh_token: session.refreshToken }, true);
    session = { ...session, idToken: r.id_token, refreshToken: r.refresh_token, exp: Date.now() + Number(r.expires_in) * 1000 };
    save();
  }
  return session.idToken;
}

const base = () => `https://firestore.googleapis.com/v1/projects/${agendlyConfig.projectId}/databases/(default)/documents`;
async function call(path, opts = {}) {
  const res = await fetch(base() + path, { ...opts, headers: { Authorization: `Bearer ${await token()}`, 'Content-Type': 'application/json' } });
  if (res.status === 401 || res.status === 403) throw new Error('Agendly ha rifiutato la richiesta: ricollega l\'account in Impostazioni.');
  if (!res.ok) throw new Error(`Errore di Agendly (${res.status}).`);
  return res.json();
}

/* ---------- Firestore values ---------- */
class Ts { constructor(d) { this.d = d; } }
const ts = (d) => (d ? new Ts(d) : null);
function enc(v) {
  if (v instanceof Ts) return { timestampValue: v.d.toISOString() };
  if (v === null || v === undefined) return { nullValue: null };
  if (typeof v === 'boolean') return { booleanValue: v };
  if (typeof v === 'number') return Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v };
  if (typeof v === 'string') return { stringValue: v };
  if (Array.isArray(v)) return { arrayValue: { values: v.map(enc) } };
  return { mapValue: { fields: Object.fromEntries(Object.entries(v).map(([k, x]) => [k, enc(x)])) } };
}
function dec(v) {
  if ('stringValue' in v) return v.stringValue;
  if ('integerValue' in v) return Number(v.integerValue);
  if ('doubleValue' in v) return v.doubleValue;
  if ('booleanValue' in v) return v.booleanValue;
  if ('timestampValue' in v) return v.timestampValue;
  if ('arrayValue' in v) return (v.arrayValue.values || []).map(dec);
  if ('mapValue' in v) return Object.fromEntries(Object.entries(v.mapValue.fields || {}).map(([k, x]) => [k, dec(x)]));
  return null;
}
const docOut = (d, agendaId) => ({ ...Object.fromEntries(Object.entries(d.fields || {}).map(([k, x]) => [k, dec(x)])), id: d.name.split('/').pop(), agendaId });

/* ---------- Time zone (Europe/Rome, DST aware) ---------- */
function tzOffsetMs(instant) {
  const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: TZ, hourCycle: 'h23', year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit' })
    .formatToParts(instant).filter((x) => x.type !== 'literal').map((x) => [x.type, Number(x.value)]));
  return Date.UTC(p.year, p.month - 1, p.day, p.hour, p.minute, p.second) - instant.getTime();
}
export function romeToUtc(date, time) {
  const [y, m, d] = date.split('-').map(Number);
  const [hh, mm] = (time || '00:00').split(':').map(Number);
  const guess = Date.UTC(y, m - 1, d, hh, mm);
  let t = guess - tzOffsetMs(new Date(guess));
  t = guess - tzOffsetMs(new Date(t));
  return new Date(t);
}

/* ---------- Reads ---------- */
async function listAll(path, agendaId) {
  const out = [];
  let pageToken = '';
  do {
    const r = await call(`${path}?pageSize=300${pageToken ? `&pageToken=${encodeURIComponent(pageToken)}` : ''}`);
    for (const d of r.documents || []) out.push(docOut(d, agendaId));
    pageToken = r.nextPageToken;
  } while (pageToken);
  return out;
}

export async function loadAgendly() {
  if (!session) return;
  try {
    const q = await call(':runQuery', { method: 'POST', body: JSON.stringify({ structuredQuery: { from: [{ collectionId: 'agendas' }], where: { fieldFilter: { field: { fieldPath: 'members' }, op: 'ARRAY_CONTAINS', value: { stringValue: session.uid } } } } }) });
    const agendas = q.filter((r) => r.document).map((r) => docOut(r.document, null))
      .map((a) => ({ id: a.id, name: a.name, kind: a.kind || 'casa', titolare: a.kind === 'lavoro' && (a.admins || []).includes(session.uid), ownerName: (a.memberNames || {})[session.uid] || '' }));
    const t = target();
    const lists = [listAll(`/users/${session.uid}/items`, null)];
    // Work spaces: as titolare we can read every item; otherwise only the personal agenda and the chosen one.
    for (const a of agendas) if (a.kind === 'lavoro' ? a.titolare : a.id === t) lists.push(listAll(`/agendas/${a.id}/items`, a.id).catch(() => []));
    const items = (await Promise.all(lists)).flat();
    let profileName = '';
    try { const p = await call(`/users/${session.uid}`); profileName = dec({ mapValue: { fields: p.fields || {} } }).displayName || ''; } catch { /* optional */ }
    cache = { items, agendas, loaded: true, error: '', profileName };
  } catch (e) {
    cache = { ...cache, loaded: true, error: e.message };
  }
  emit();
}

export function target() {
  try { return localStorage.getItem(PREF) || ''; } catch { return ''; }
}
export function setTarget(id) {
  try { localStorage.setItem(PREF, id || ''); } catch { /* ignore */ }
}
export const targetName = () => {
  const t = target();
  if (!t) return 'Agenda personale';
  const a = cache.agendas.find((x) => x.id === t);
  return a ? `${a.name} (${a.kind === 'lavoro' ? 'Lavoro' : 'Casa'})` : 'Agenda personale';
};

/* ---------- Writes ---------- */
// input: { type, title, description, date, time, endTime, reminderMinutes, priority }
export async function createAgendlyItem(input) {
  const tId = target();
  const agenda = tId ? cache.agendas.find((a) => a.id === tId) : null;
  const time = input.time || null;
  const startAt = romeToUtc(input.date, time);
  const endTime = input.endTime || null;
  const endAt = endTime ? romeToUtc(input.date, endTime) : null;
  const minutes = input.reminderMinutes ? Number(input.reminderMinutes) : null;
  let remindAt = null;
  if (minutes) {
    const at = new Date(romeToUtc(input.date, time || '09:00').getTime() - minutes * 60000);
    if (at > new Date()) remindAt = at;
  }
  const now = new Date();
  const data = {
    type: input.type || 'evento', title: input.title.trim().slice(0, 140), description: (input.description || '').trim().slice(0, 2000),
    date: input.date, time, timezone: TZ, startAt: ts(startAt), category: 'lavoro', priority: input.priority || 'media',
    status: 'da_fare', reminderMinutes: minutes, remindAt: ts(remindAt), recurrence: 'none', anchorDate: input.date,
    endDate: null, endTime, endAt: ts(endAt), completedAt: null, createdAt: ts(now), updatedAt: ts(now),
    // Origine: Agendly manda l'avviso urgente anche sul telefono di chi lo crea da qui.
    source: 'framelab',
  };
  if (agenda) {
    data.createdBy = session.uid;
    data.createdByName = (agenda.ownerName || cache.profileName || session.email || 'Frame Lab').slice(0, 80);
    if (agenda.kind === 'lavoro') { data.assignees = [session.uid]; data.visibility = 'assegnati'; }
  }
  const path = agenda ? `/agendas/${agenda.id}/items` : `/users/${session.uid}/items`;
  const r = await call(path, { method: 'POST', body: JSON.stringify({ fields: Object.fromEntries(Object.entries(data).map(([k, v]) => [k, enc(v)])) }) });
  const item = docOut(r, agenda ? agenda.id : null);
  cache.items.push(item);
  emit();
  return item;
}

export const itemUrl = (item) => `${APP_URL}/voce/${encodeURIComponent(item.id)}`;
