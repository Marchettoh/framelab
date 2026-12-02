// Firebase Authentication through its REST API (no SDK, no third-party scripts).
import { firebaseConfig } from './config.js';

const KEY = 'fl-admin-session';
const IDT = 'https://identitytoolkit.googleapis.com/v1';
const STS = 'https://securetoken.googleapis.com/v1/token';

let session = null; // { uid, email, idToken, refreshToken, exp, remember }

export const isConfigured = () => Boolean(firebaseConfig.apiKey && firebaseConfig.projectId);
export const isLocalHost = () => ['localhost', '127.0.0.1', '[::1]', ''].includes(location.hostname);

function storage(remember) {
  return remember ? localStorage : sessionStorage;
}
function persist() {
  try {
    localStorage.removeItem(KEY);
    sessionStorage.removeItem(KEY);
    if (session) storage(session.remember).setItem(KEY, JSON.stringify(session));
  } catch { /* storage blocked: session stays in memory */ }
}
export function restore() {
  try {
    const raw = sessionStorage.getItem(KEY) || localStorage.getItem(KEY);
    session = raw ? JSON.parse(raw) : null;
  } catch { session = null; }
  return session;
}
export const currentUser = () => session;

const MESSAGES = {
  EMAIL_NOT_FOUND: 'Email o password non corretti.',
  INVALID_PASSWORD: 'Email o password non corretti.',
  INVALID_LOGIN_CREDENTIALS: 'Email o password non corretti.',
  INVALID_EMAIL: 'L\'indirizzo email non è valido.',
  USER_DISABLED: 'Questo account è stato disattivato.',
  TOO_MANY_ATTEMPTS_TRY_LATER: 'Troppi tentativi. Riprova tra qualche minuto.',
  MISSING_PASSWORD: 'Inserisci la password.',
};
export class AuthError extends Error {}

async function post(url, body, form = false) {
  let res;
  try {
    res = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': form ? 'application/x-www-form-urlencoded' : 'application/json' },
      body: form ? new URLSearchParams(body) : JSON.stringify(body),
    });
  } catch {
    throw new AuthError('Connessione non riuscita. Controlla la rete e riprova.');
  }
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    const code = (json.error && json.error.message || '').split(' ')[0];
    throw new AuthError(MESSAGES[code] || 'Accesso non riuscito. Riprova.');
  }
  return json;
}

export async function signIn(email, password, remember) {
  const r = await post(`${IDT}/accounts:signInWithPassword?key=${firebaseConfig.apiKey}`, {
    email, password, returnSecureToken: true,
  });
  session = {
    uid: r.localId, email: r.email, idToken: r.idToken, refreshToken: r.refreshToken,
    exp: Date.now() + Number(r.expiresIn) * 1000, remember: Boolean(remember),
  };
  persist();
  return session;
}

export async function sendReset(email) {
  await post(`${IDT}/accounts:sendOobCode?key=${firebaseConfig.apiKey}`, { requestType: 'PASSWORD_RESET', email });
}

async function refresh() {
  const r = await post(`${STS}?key=${firebaseConfig.apiKey}`, { grant_type: 'refresh_token', refresh_token: session.refreshToken }, true);
  session = { ...session, idToken: r.id_token, refreshToken: r.refresh_token, exp: Date.now() + Number(r.expires_in) * 1000 };
  persist();
}

export async function getToken(force = false) {
  if (!session) throw new AuthError('Sessione scaduta.');
  if (force || Date.now() > session.exp - 60000) await refresh();
  return session.idToken;
}

export function signOut() {
  session = null;
  persist();
}
