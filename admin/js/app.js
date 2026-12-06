// Frame Lab admin: boot, login, shell and router.
import * as auth from './auth.js';
import * as db from './db.js';
import { adminEmailHint } from './config.js';
import { $, $$, esc, toast } from './ui.js';
import { routes, notFound } from './views.js';
import { seedDemo } from './demo.js';
import { restoreAgendly, loadAgendly, onAgendlyChange } from './agendly.js';

const root = document.documentElement;
root.classList.add('js');
const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/* ---------- Login ---------- */
function showLogin(message = '') {
  document.body.dataset.state = 'login';
  const form = $('#loginForm');
  const err = $('#loginError');
  err.textContent = message;
  err.hidden = !message;
  const demo = !auth.isConfigured();
  $('#loginSetup').hidden = !demo || auth.isLocalHost();
  $('#demoBox').hidden = !(demo && auth.isLocalHost());
  form.hidden = demo;
  if (!demo) {
    if (adminEmailHint && !form.email.value) form.email.placeholder = adminEmailHint;
    setTimeout(() => form.email.focus(), 50);
  }
}

function bindLogin() {
  const form = $('#loginForm');
  const btn = form.querySelector('button[type=submit]');
  form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const err = $('#loginError');
    err.hidden = true;
    if (!form.email.value || !form.password.value) { err.textContent = 'Inserisci email e password.'; err.hidden = false; shake(); return; }
    btn.disabled = true;
    btn.dataset.busy = '';
    try {
      const s = await auth.signIn(form.email.value.trim(), form.password.value, form.remember.checked);
      form.password.value = '';
      await enter({ demo: false, uid: s.uid });
    } catch (ex) {
      auth.signOut();
      err.textContent = ex.message || 'Accesso non riuscito.';
      err.hidden = false;
      shake();
    } finally {
      btn.disabled = false;
      delete btn.dataset.busy;
    }
  });
  $('#forgot').addEventListener('click', async () => {
    const email = form.email.value.trim();
    const err = $('#loginError');
    if (!email) { err.textContent = 'Scrivi la tua email, poi premi di nuovo "Password dimenticata".'; err.hidden = false; return; }
    try { await auth.sendReset(email); } catch { /* same message either way */ }
    err.textContent = 'Se l\'indirizzo è registrato, riceverai un link per reimpostare la password.';
    err.hidden = false;
  });
  $('#pwToggle').addEventListener('click', (e) => {
    const p = form.password;
    const show = p.type === 'password';
    p.type = show ? 'text' : 'password';
    e.currentTarget.setAttribute('aria-pressed', String(show));
    e.currentTarget.textContent = show ? 'Nascondi' : 'Mostra';
  });
  $('#demoEnter').addEventListener('click', () => enter({ demo: true, uid: 'demo' }));
  $('#demoSeed').addEventListener('click', async () => { db.clearDemo(); await enter({ demo: true, uid: 'demo' }); await seedDemo(); render(); toast('Dati di esempio caricati'); });
}

function shake() {
  const card = $('.login-card');
  card.classList.remove('is-shaking');
  void card.offsetWidth;
  card.classList.add('is-shaking');
}

/* ---------- App shell ---------- */
async function enter({ demo, uid }) {
  document.body.dataset.state = 'loading';
  try {
    await db.connect({ demo, uid });
  } catch (e) {
    auth.signOut();
    showLogin(e.message || 'Impossibile caricare i dati.');
    return;
  }
  document.body.dataset.state = 'app';
  $('#userEmail').textContent = demo ? 'Modalità prova' : (auth.currentUser()?.email || '');
  $('#demoBadge').hidden = !demo;
  if (!location.hash) location.hash = '#/';
  render();
  if (restoreAgendly()) loadAgendly();
}

function logout() {
  auth.signOut();
  location.hash = '';
  location.reload();
}

let current = null;
export function render() {
  if (document.body.dataset.state !== 'app') return;
  const hash = location.hash.replace(/^#/, '') || '/';
  const [path] = hash.split('?');
  const parts = path.split('/').filter(Boolean);
  let match = null;
  for (const r of routes) {
    const rp = r.path.split('/').filter(Boolean);
    if (rp.length !== parts.length) continue;
    const params = {};
    if (rp.every((seg, i) => (seg.startsWith(':') ? ((params[seg.slice(1)] = decodeURIComponent(parts[i])), true) : seg === parts[i]))) { match = { r, params }; break; }
  }
  // Fresh element on every render, so listeners from the previous page never pile up.
  const old = $('#view');
  const view = old.cloneNode(false);
  old.replaceWith(view);
  const r = match ? match.r : { nav: '', title: 'Pagina non trovata', render: notFound };
  const changed = current !== hash;
  current = hash;
  $$('.side-nav a').forEach((a) => a.classList.toggle('is-active', a.dataset.nav === r.nav));
  document.title = `${r.title} · Area riservata Frame Lab`;
  view.innerHTML = '';
  const out = r.render(view, match ? match.params : {});
  if (typeof out === 'string') view.innerHTML = out;
  if (r.bind) r.bind(view, match ? match.params : {});
  view.classList.remove('is-entering');
  if (changed) {
    if (!reduceMotion) { void view.offsetWidth; view.classList.add('is-entering'); }
    window.scrollTo(0, 0);
    closeMenu();
    const h = view.querySelector('h1');
    if (h) { h.setAttribute('tabindex', '-1'); h.focus({ preventScroll: true }); }
  }
}

function closeMenu() {
  document.body.classList.remove('menu-open');
  $('#menuToggle').setAttribute('aria-expanded', 'false');
}

/* ---------- Global search ---------- */
function bindSearch() {
  const input = $('#globalSearch');
  const box = $('#searchResults');
  const close = () => { box.hidden = true; box.innerHTML = ''; };
  input.addEventListener('input', () => {
    const q = input.value.trim().toLowerCase();
    if (q.length < 2) return close();
    const hits = [];
    const has = (...xs) => xs.some((x) => String(x || '').toLowerCase().includes(q));
    for (const c of db.all('clients')) if (has(c.name, c.contact, c.email, c.vat, c.city)) hits.push(['Cliente', c.name, `#/clienti/${c.id}`]);
    for (const p of db.all('prospects')) if (has(p.name, p.sector, p.offer, p.phone)) hits.push(['Potenziale', `${p.name}${p.sector ? ` · ${p.sector}` : ''}`, `#/potenziali/${p.id}`]);
    for (const x of db.all('quotes')) if (has(x.number, x.title)) hits.push(['Preventivo', `${x.number} · ${x.title || ''}`, `#/preventivi/${x.id}`]);
    for (const p of db.all('projects')) if (has(p.title, p.url)) hits.push(['Lavoro', p.title, `#/lavori/${p.id}`]);
    for (const i of db.all('invoices')) if (has(i.number, i.description)) hits.push(['Fattura', `${i.number} · ${i.description || ''}`, '#/fatture']);
    box.innerHTML = hits.length
      ? hits.slice(0, 8).map(([k, t, h]) => `<a href="${h}" class="sr-hit"><small>${esc(k)}</small>${esc(t)}</a>`).join('')
      : '<p class="sr-empty">Nessun risultato</p>';
    box.hidden = false;
  });
  input.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') { input.value = ''; close(); }
    if (e.key === 'Enter') { const a = box.querySelector('a'); if (a) { location.hash = a.getAttribute('href'); input.value = ''; close(); } }
  });
  box.addEventListener('click', () => { input.value = ''; close(); });
  document.addEventListener('click', (e) => { if (!e.target.closest('.search')) close(); });
  document.addEventListener('keydown', (e) => {
    if (e.key === '/' && document.body.dataset.state === 'app' && !e.target.closest('input,textarea,select,dialog')) { e.preventDefault(); input.focus(); }
  });
}

/* ---------- Pointer light on cards (same effect as the public site) ---------- */
function bindSpotlight() {
  if (reduceMotion || !window.matchMedia('(hover: hover)').matches) return;
  document.addEventListener('pointermove', (e) => {
    const card = e.target.closest && e.target.closest('.card, .kpi');
    if (!card) return;
    const r = card.getBoundingClientRect();
    card.style.setProperty('--mx', `${e.clientX - r.left}px`);
    card.style.setProperty('--my', `${e.clientY - r.top}px`);
  }, { passive: true });
}

/* ---------- Boot ---------- */
function boot() {
  bindLogin();
  bindSearch();
  bindSpotlight();
  $('#logout').addEventListener('click', logout);
  $('#menuToggle').addEventListener('click', () => {
    const open = !document.body.classList.contains('menu-open');
    document.body.classList.toggle('menu-open', open);
    $('#menuToggle').setAttribute('aria-expanded', String(open));
  });
  $('#scrim').addEventListener('click', closeMenu);
  window.addEventListener('hashchange', render);
  db.onChange(() => { /* views re-render explicitly after saving */ });
  // Agendly data arrives after the page: refresh the views that show it (never the quote editor or an open dialog).
  onAgendlyChange(() => {
    if (/^#\/preventivi\//.test(location.hash) || document.querySelector('dialog[open]')) return;
    render();
  });
  $('#year').textContent = new Date().getFullYear();

  const s = auth.isConfigured() ? auth.restore() : null;
  if (s) enter({ demo: false, uid: s.uid });
  else showLogin();
}

if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
else boot();
