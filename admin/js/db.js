// Data layer: an in-memory cache loaded at login, written through to the backend.
// Backend = Cloud Firestore (REST) in production, or the browser's localStorage in local demo mode.
import { firebaseConfig } from './config.js';
import { getToken, signOut } from './auth.js';
import { uid } from './ui.js';

export const COLLECTIONS = ['clients', 'quotes', 'projects', 'maintenances', 'invoices', 'deadlines', 'appointments', 'expenses', 'settings', 'prospects'];
// Collections added after the first rules: if the published rules do not know them yet,
// the rest of the area keeps working and only that section asks to republish the rules.
const OPTIONAL = new Set(['prospects']);
const blocked = new Set();
export const isBlocked = (col) => blocked.has(col);
export const RULES_MSG = 'Per usare questa sezione ripubblica le regole Firestore (admin/firestore.rules).';

/* ---------- Firestore value encoding ---------- */
function enc(v) {
  if (v === null || v === undefined) return { nullValue: null };
  if (typeof v === 'boolean') return { booleanValue: v };
  if (typeof v === 'number') return Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v };
  if (typeof v === 'string') return { stringValue: v };
  if (Array.isArray(v)) return { arrayValue: { values: v.map(enc) } };
  return { mapValue: { fields: encFields(v) } };
}
function encFields(o) {
  const f = {};
  for (const [k, v] of Object.entries(o)) if (v !== undefined) f[k] = enc(v);
  return f;
}
function dec(v) {
  if ('stringValue' in v) return v.stringValue;
  if ('integerValue' in v) return Number(v.integerValue);
  if ('doubleValue' in v) return Number(v.doubleValue);
  if ('booleanValue' in v) return v.booleanValue;
  if ('nullValue' in v) return null;
  if ('timestampValue' in v) return v.timestampValue;
  if ('arrayValue' in v) return (v.arrayValue.values || []).map(dec);
  if ('mapValue' in v) return decFields(v.mapValue.fields || {});
  return null;
}
function decFields(f) {
  const o = {};
  for (const [k, v] of Object.entries(f || {})) o[k] = dec(v);
  return o;
}

export class AccessError extends Error {}

function firestoreBackend() {
  const base = `https://firestore.googleapis.com/v1/projects/${firebaseConfig.projectId}/databases/(default)/documents`;
  async function call(path, opts = {}, retry = true) {
    const token = await getToken();
    const res = await fetch(base + path, {
      ...opts,
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
    });
    if (res.status === 401 && retry) { await getToken(true); return call(path, opts, false); }
    if (res.status === 403) throw new AccessError('Questo account non è autorizzato all\'area riservata.');
    if (res.status === 404 && opts.allow404) return null;
    if (!res.ok) throw new Error(`Errore del database (${res.status}).`);
    return res.status === 204 ? null : res.json();
  }
  return {
    async checkAdmin(uidValue) {
      const r = await call(`/admins/${uidValue}`, { allow404: true });
      if (!r) throw new AccessError('Questo account non è autorizzato all\'area riservata.');
    },
    async list(col) {
      const out = [];
      let token = '';
      do {
        const r = await call(`/${col}?pageSize=300${token ? `&pageToken=${encodeURIComponent(token)}` : ''}`);
        for (const doc of (r && r.documents) || []) out.push({ ...decFields(doc.fields), id: doc.name.split('/').pop() });
        token = r && r.nextPageToken;
      } while (token);
      return out;
    },
    async put(col, id, data) {
      const { id: _drop, ...rest } = data;
      await call(`/${col}/${encodeURIComponent(id)}`, { method: 'PATCH', body: JSON.stringify({ fields: encFields(rest) }) });
    },
    async remove(col, id) {
      await call(`/${col}/${encodeURIComponent(id)}`, { method: 'DELETE' });
    },
  };
}

const DEMO_KEY = 'fl-admin-demo-data';
function localBackend() {
  const read = () => { try { return JSON.parse(localStorage.getItem(DEMO_KEY)) || {}; } catch { return {}; } };
  const write = (all) => { try { localStorage.setItem(DEMO_KEY, JSON.stringify(all)); } catch { /* full or blocked */ } };
  return {
    async checkAdmin() {},
    async list(col) { return Object.values(read()[col] || {}); },
    async put(col, id, data) { const all = read(); (all[col] ||= {})[id] = { ...data, id }; write(all); },
    async remove(col, id) { const all = read(); if (all[col]) delete all[col][id]; write(all); },
  };
}

/* ---------- Store ---------- */
let backend = null;
const cache = {};
const listeners = new Set();
export let demoMode = false;

export async function connect({ demo, uid: userId }) {
  demoMode = demo;
  backend = demo ? localBackend() : firestoreBackend();
  await backend.checkAdmin(userId);
  blocked.clear();
  const lists = await Promise.all(COLLECTIONS.map((c) => backend.list(c).catch((e) => {
    if (OPTIONAL.has(c) && e instanceof AccessError) { blocked.add(c); return []; }
    throw e;
  })));
  COLLECTIONS.forEach((c, i) => { cache[c] = new Map(lists[i].map((d) => [d.id, d])); });
}

export const onChange = (fn) => listeners.add(fn);
const emit = (col) => listeners.forEach((fn) => fn(col));

export const all = (col) => Array.from((cache[col] || new Map()).values());
export const get = (col, id) => (cache[col] && cache[col].get(id)) || null;

export async function save(col, data) {
  const now = new Date().toISOString();
  if (blocked.has(col)) throw new Error(RULES_MSG);
  const doc = { ...data, id: data.id || uid(), updatedAt: now, createdAt: data.createdAt || now };
  try {
    await backend.put(col, doc.id, doc);
  } catch (e) {
    handle(e);
    throw e;
  }
  cache[col].set(doc.id, doc);
  emit(col);
  return doc;
}

export async function remove(col, id) {
  if (blocked.has(col)) throw new Error(RULES_MSG);
  try { await backend.remove(col, id); } catch (e) { handle(e); throw e; }
  cache[col].delete(id);
  emit(col);
}

function handle(e) {
  if (e instanceof AccessError) { signOut(); location.reload(); }
}

export function exportAll() {
  const out = { exportedAt: new Date().toISOString(), app: 'framelab-admin', version: 1 };
  for (const c of COLLECTIONS) out[c] = all(c);
  return out;
}

export async function importAll(data) {
  let n = 0;
  for (const c of COLLECTIONS) {
    if (blocked.has(c)) continue;
    for (const doc of data[c] || []) {
      if (!doc || !doc.id) continue;
      await backend.put(c, doc.id, doc);
      cache[c].set(doc.id, doc);
      n++;
    }
  }
  emit('*');
  return n;
}

export function clearDemo() {
  try { localStorage.removeItem(DEMO_KEY); } catch { /* ignore */ }
}
