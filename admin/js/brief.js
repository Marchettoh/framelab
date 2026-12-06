// Site brief for a project: palette proposals with live previews, and the materials the client must provide.
import { $, $$, esc, toast, fdateLong, today } from './ui.js';

/* ---------- Palettes ---------- */
// Roles: c1 primary, c2 accent, c3 background, c4 dark, c5 text.
export const PRESETS = [
  { name: 'Blu fiducia', c: ['#1D4ED8', '#F59E0B', '#F8FAFC', '#0F172A', '#334155'], mood: 'solido, professionale' },
  { name: 'Terracotta', c: ['#C2410C', '#FDBA74', '#FFF7ED', '#431407', '#44403C'], mood: 'caldo, accogliente' },
  { name: 'Salvia', c: ['#4D7C0F', '#A3B18A', '#F7F7F2', '#1C2A1A', '#3F3F46'], mood: 'naturale, calmo' },
  { name: 'Notte e oro', c: ['#B8860B', '#E9C46A', '#FAF7F0', '#111111', '#2B2B2B'], mood: 'elegante, di pregio' },
  { name: 'Mare', c: ['#0E7490', '#2DD4BF', '#F0FDFA', '#083344', '#334155'], mood: 'fresco, pulito' },
  { name: 'Corallo', c: ['#E11D48', '#FB7185', '#FFF1F2', '#1F1235', '#3F3F46'], mood: 'vivace, giovane' },
  { name: 'Ardesia e lime', c: ['#334155', '#A3E635', '#F8FAFC', '#0F172A', '#1E293B'], mood: 'tecnico, moderno' },
  { name: 'Lavanda', c: ['#7C3AED', '#F0ABFC', '#FAF5FF', '#2E1065', '#3F3F46'], mood: 'creativo, morbido' },
  { name: 'Sabbia', c: ['#A16207', '#D6C7A1', '#FBF8F1', '#292524', '#44403C'], mood: 'sobrio, artigianale' },
  { name: 'Verde bosco', c: ['#166534', '#FBBF24', '#F0FDF4', '#052E16', '#374151'], mood: 'affidabile, territoriale' },
];
export const ROLES = ['Principale', 'Accento', 'Sfondo', 'Scuro', 'Testo'];
export const FONTS = [['moderno', 'Moderno (senza grazie)'], ['elegante', 'Elegante (con grazie)'], ['morbido', 'Morbido (arrotondato)']];
const MAX_CANDIDATES = 3;
const HEX = /^#[0-9a-f]{6}$/i;

function lum(hex) {
  const v = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((x) => (x <= 0.03928 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4));
  return 0.2126 * v[0] + 0.7152 * v[1] + 0.0722 * v[2];
}
const onColor = (hex) => (lum(hex) > 0.45 ? '#111111' : '#FFFFFF');

// Sets the palette CSS variables (CSP forbids inline style attributes).
export function applyPalettes(root = document) {
  $$('[data-pal]', root).forEach((el) => {
    const c = el.dataset.pal.split(',');
    if (c.length !== 5 || !c.every((x) => HEX.test(x))) return;
    c.forEach((x, i) => el.style.setProperty(`--c${i + 1}`, x));
    el.style.setProperty('--on1', onColor(c[0]));
    el.style.setProperty('--on2', onColor(c[1]));
  });
}

// A small website (desktop and phone) painted with the palette.
export function mockHtml(pal, brand) {
  const b = esc(brand || 'Il tuo marchio');
  const host = esc((brand || 'sito').toLowerCase().replace(/[^a-z0-9]+/g, '').slice(0, 18) || 'sito');
  return `<div class="mock mk-font--${esc(pal.font || 'moderno')}" data-pal="${esc(pal.c.join(','))}" aria-hidden="true">
    <div class="mk-browser">
      <div class="mk-bar"><i></i><i></i><i></i><span>www.${host}.it</span></div>
      <div class="mk-page">
        <div class="mk-nav"><b class="mk-logo"><i></i>${b}</b><span>Chi siamo</span><span>Servizi</span><span>Contatti</span><em class="mk-btn mk-btn--sm">Contattaci</em></div>
        <div class="mk-hero">
          <div class="mk-copy"><small class="mk-kicker">Benvenuti</small><strong class="mk-h">Il titolo principale del sito</strong>
            <p>Una frase che racconta cosa fate e per chi, in modo chiaro.</p>
            <span class="mk-cta"><em class="mk-btn">Scopri di più</em><em class="mk-btn mk-btn--ghost">Chiamaci</em></span></div>
          <div class="mk-art"><i class="mk-blob"></i><i class="mk-card"><b></b><s></s><s></s></i><i class="mk-dot"></i></div>
        </div>
        <div class="mk-cards">${[1, 2, 3].map(() => '<div><i></i><b>Servizio</b><s></s><s></s></div>').join('')}</div>
        <div class="mk-band"><strong class="mk-h2">Parliamo del tuo progetto</strong><em class="mk-btn mk-btn--accent">Scrivici</em></div>
      </div>
    </div>
    <div class="mk-phone"><div class="mk-notch"></div>
      <div class="mk-page">
        <div class="mk-nav"><b class="mk-logo"><i></i>${b}</b><span class="mk-burger"></span></div>
        <div class="mk-hero"><div class="mk-copy"><small class="mk-kicker">Benvenuti</small><strong class="mk-h">Il titolo principale</strong><em class="mk-btn">Scopri di più</em></div></div>
        <div class="mk-cards"><div><i></i><b>Servizio</b><s></s></div><div><i></i><b>Servizio</b><s></s></div></div>
      </div>
    </div>
  </div>`;
}

const chips = (c) => `<span class="pal-chips">${c.map((x, i) => `<span class="pal-chip" data-pal="${esc([x, x, x, x, x].join(','))}" title="${esc(ROLES[i])} ${esc(x)}"></span>`).join('')}</span>`;

/* ---------- Materials checklist ---------- */
export const MATERIALS = [
  ['Obiettivi e gusti', [
    ['goal', 'Obiettivo del sito', 'Cosa deve ottenere: contatti, prenotazioni, vendite, immagine.'],
    ['audience', 'A chi si rivolge', 'Tipo di clienti, zona, età, cosa cercano.'],
    ['likes', '3 siti che piacciono (e perché)', 'Anche di altri settori: stile, colori, cose da imitare.'],
    ['competitors', 'Concorrenti principali', 'Per distinguersi da loro.'],
    ['pages', 'Pagine e sezioni desiderate', 'Es. home, chi siamo, servizi, galleria, contatti.'],
    ['cta', 'Azione principale', 'Chiamare, scrivere su WhatsApp, prenotare, chiedere un preventivo.'],
    ['langs', 'Lingue', 'Solo italiano o anche altre.'],
  ]],
  ['Identità visiva', [
    ['logo', 'Logo in alta qualità', 'Meglio vettoriale (SVG, AI, PDF o EPS), più la versione per sfondi scuri.'],
    ['brand', 'Colori e font del marchio', 'Se esiste un manuale del marchio o un biglietto da visita da seguire.'],
    ['slogan', 'Slogan o frase di presentazione', ''],
  ]],
  ['Contenuti', [
    ['texts', 'Testi delle pagine', 'Oppure ok a farli scrivere a me (copywriting).'],
    ['about', 'Storia e presentazione', 'Chi siete, da quando, cosa vi rende diversi.'],
    ['services', 'Servizi o prodotti', 'Nomi, descrizioni, eventuali prezzi.'],
    ['photos', 'Foto in alta risoluzione', 'Lavori, sede, prodotti. Con il diritto di usarle.'],
    ['team', 'Foto del team o del titolare', ''],
    ['reviews', 'Recensioni vere di clienti', 'Con il permesso di pubblicarle.'],
    ['faq', 'Domande frequenti', 'Quelle che i clienti fanno più spesso.'],
  ]],
  ['Dati aziendali e legali', [
    ['company', 'Ragione sociale, sede e P.IVA', 'Vanno nel sito per legge (pié di pagina).'],
    ['legal', 'PEC, REA e capitale sociale', 'Se società: richiesti nel sito.'],
    ['contacts', 'Telefono, email, WhatsApp', 'Quelli da mostrare ai clienti.'],
    ['hours', 'Orari e indirizzo per la mappa', ''],
    ['social', 'Link ai profili social', ''],
    ['privacy', 'Dati per privacy e cookie', 'Titolare del trattamento, servizi usati (moduli, mappe, statistiche).'],
  ]],
  ['Accessi tecnici', [
    ['domain', 'Dominio', 'Nome, registrar e accesso, oppure codice di trasferimento.'],
    ['email', 'Caselle email esistenti', 'Per non perderle quando si sposta il dominio.'],
    ['oldsite', 'Sito attuale', 'Accessi o elenco pagine, per non perdere le posizioni su Google.'],
    ['gbp', 'Scheda Google Business', 'Accesso o invito come gestore.'],
    ['analytics', 'Google Analytics e Search Console', 'Se esistono già.'],
  ]],
];
export const STATES = [['todo', 'Da chiedere', 'muted'], ['asked', 'Richiesto', 'info'], ['ok', 'Ricevuto', 'ok'], ['na', 'Non serve', 'muted']];
const stateInfo = (s) => STATES.find(([v]) => v === s) || STATES[0];

function allItems(brief) {
  const out = MATERIALS.map(([g, items]) => [g, items.map(([k, label, help]) => ({ k, label, help }))]);
  const extra = (brief.extra || []).map((x) => ({ k: x.k, label: x.label, help: '', custom: true }));
  if (extra.length) out.push(['Altro', extra]);
  return out;
}
export function materialsProgress(brief = {}) {
  const st = brief.items || {};
  const all = allItems(brief).flatMap(([, xs]) => xs).filter((x) => (st[x.k]?.s || 'todo') !== 'na');
  const done = all.filter((x) => st[x.k]?.s === 'ok').length;
  return { done, total: all.length, pct: all.length ? Math.round(done / all.length * 100) : 0 };
}
function missingText(brief, client, project) {
  const st = brief.items || {};
  const lines = [];
  for (const [g, xs] of allItems(brief)) {
    const miss = xs.filter((x) => !['ok', 'na'].includes(st[x.k]?.s || 'todo'));
    if (!miss.length) continue;
    lines.push(`\n${g.toUpperCase()}`);
    for (const x of miss) lines.push(`- ${x.label}${x.help ? `: ${x.help}` : ''}`);
  }
  const hello = client.contact ? `Ciao ${client.contact.split(' ')[0]},` : 'Buongiorno,';
  return `${hello}\nper preparare al meglio ${project.title ? `"${project.title}"` : 'il sito'} mi servono questi materiali:\n${lines.join('\n')}\n\nPuoi mandarli anche un po' alla volta. Grazie!\nMarco, Frame Lab`;
}

/* ---------- Cards in the project page ---------- */
export function briefCards(p, client) {
  const brief = p.brief || {};
  const cands = brief.palettes || [];
  const brand = client.name || p.title;
  const prog = materialsProgress(brief);
  const st = brief.items || {};
  return `<section class="card brief-card" id="palette">
      <div class="card-head"><h2>Stile e palette</h2><span class="card-meta">${cands.length}/${MAX_CANDIDATES} proposte${brief.chosen !== undefined && cands[brief.chosen] ? ` · scelta: ${esc(cands[brief.chosen].name)}` : ''}</span></div>
      <p class="muted">Scegli fino a ${MAX_CANDIDATES} palette da proporre: l'anteprima mostra il sito con quei colori. Poi apri la presentazione e falla vedere al cliente.</p>
      <div class="pal-grid" role="list">${PRESETS.map((x, i) => `<button type="button" class="pal-pick" role="listitem" data-act="palAdd" data-i="${i}"${cands.length >= MAX_CANDIDATES ? ' disabled' : ''}>
        <span class="pal-sw" data-pal="${esc(x.c.join(','))}"><i></i><i></i><i></i><i></i></span><b>${esc(x.name)}</b><small>${esc(x.mood)}</small></button>`).join('')}
        <button type="button" class="pal-pick pal-pick--custom" data-act="palCustom"${cands.length >= MAX_CANDIDATES ? ' disabled' : ''}><span class="pal-plus">+</span><b>Personalizzata</b><small>parti dai colori del cliente</small></button>
      </div>
      ${cands.length ? `<div class="cands">${cands.map((c, i) => `<article class="cand${brief.chosen === i ? ' is-chosen' : ''}" data-cand="${i}">
          <div class="cand-head">
            <label class="cand-name"><span class="sr-only">Nome della proposta</span><input data-k="name" value="${esc(c.name)}"></label>
            <span class="cand-acts">${brief.chosen === i ? '<span class="st st--ok">Scelta dal cliente</span>' : `<button type="button" class="btn-text" data-act="palChoose" data-i="${i}">Scelta dal cliente</button>`}<button type="button" class="item-del" data-act="palDel" data-i="${i}" aria-label="Rimuovi proposta">×</button></span>
          </div>
          ${mockHtml(c, brand)}
          <div class="cand-ctrl">
            ${c.c.map((x, j) => `<label class="cc"><input type="color" data-j="${j}" value="${esc(x)}"><span>${esc(ROLES[j])}<small>${esc(x.toUpperCase())}</small></span></label>`).join('')}
            <label class="cc cc--font"><span class="sr-only">Stile dei titoli</span><select data-k="font">${FONTS.map(([v, l]) => `<option value="${v}"${(c.font || 'moderno') === v ? ' selected' : ''}>${esc(l)}</option>`).join('')}</select></label>
          </div>
        </article>`).join('')}</div>
        <div class="card-foot"><a class="btn btn-sm" href="#/lavori/${esc(p.id)}/presentazione">Apri la presentazione per il cliente</a></div>` : ''}
    </section>
    <section class="card brief-card" id="materiali">
      <div class="card-head"><h2>Materiali dal cliente</h2><span class="card-meta">${prog.done}/${prog.total} ricevuti</span></div>
      <span class="bar bar--big" data-pct="${prog.pct}" role="img" aria-label="${prog.pct}%"><i></i></span>
      <div class="mat-groups">${allItems(brief).map(([g, xs]) => `<div class="mat-group"><h3>${esc(g)}</h3><ul class="mat" role="list">${xs.map((x) => {
        const s = stateInfo(st[x.k]?.s);
        return `<li class="mat-${s[0]}"><button type="button" class="st st--${s[2]} mat-st" data-act="matCycle" data-k="${esc(x.k)}" title="Cambia stato">${esc(s[1])}</button>
          <span class="mat-body"><b>${esc(x.label)}</b>${x.help ? `<small>${esc(x.help)}</small>` : ''}
          <label class="mat-note"><span class="sr-only">Nota su ${esc(x.label)}</span><input data-note="${esc(x.k)}" value="${esc(st[x.k]?.n || '')}" placeholder="Nota, link o dove si trova"></label></span>
          ${x.custom ? `<button type="button" class="item-del" data-act="matDel" data-k="${esc(x.k)}" aria-label="Rimuovi">×</button>` : ''}</li>`;
      }).join('')}</ul></div>`).join('')}</div>
      <form class="add-line" id="matForm"><label><span class="sr-only">Altro materiale</span><input name="m" placeholder="Altro da chiedere, es. Menu in PDF" autocomplete="off"></label><button class="btn btn-sm">Aggiungi</button></form>
      <div class="card-foot"><button type="button" class="btn btn-sm" data-act="matCopy">Copia la richiesta</button>${client.phone ? '<button type="button" class="btn btn-sm btn-secondary" data-act="matWa">Invia su WhatsApp</button>' : ''}${client.email ? '<button type="button" class="btn btn-sm btn-secondary" data-act="matMail">Invia per email</button>' : ''}<a class="btn-text" href="#/lavori/${esc(p.id)}/presentazione">Mostra nella presentazione</a></div>
    </section>`;
}

export function bindBrief(view, getP, getClient, upd) {
  applyPalettes(view);
  const brief = () => structuredClone(getP().brief || {});
  const save = (b, msg) => upd({ brief: b }, msg);
  const map = {
    palAdd: (d) => { const b = brief(); const x = PRESETS[Number(d.i)]; (b.palettes ||= []).push({ name: x.name, c: [...x.c], font: 'moderno' }); return save(b, 'Proposta aggiunta'); },
    palCustom: () => { const b = brief(); (b.palettes ||= []).push({ name: 'Colori del cliente', c: ['#2563EB', '#F97316', '#FFFFFF', '#111827', '#374151'], font: 'moderno' }); return save(b, 'Proposta aggiunta: cambia i colori sotto l\'anteprima'); },
    palDel: (d) => { const b = brief(); const i = Number(d.i); b.palettes.splice(i, 1); if (b.chosen === i) delete b.chosen; else if (b.chosen > i) b.chosen -= 1; return save(b); },
    palChoose: (d) => { const b = brief(); b.chosen = Number(d.i); return save(b, 'Palette scelta'); },
    matCycle: (d) => { const b = brief(); const it = ((b.items ||= {})[d.k] ||= {}); const i = STATES.findIndex(([v]) => v === (it.s || 'todo')); it.s = STATES[(i + 1) % STATES.length][0]; if (it.s === 'asked') it.at = today(); return save(b); },
    matDel: (d) => { const b = brief(); b.extra = (b.extra || []).filter((x) => x.k !== d.k); delete (b.items || {})[d.k]; return save(b); },
    matCopy: async () => { const t = missingText(brief(), getClient(), getP()); try { await navigator.clipboard.writeText(t); toast('Richiesta copiata: incollala dove vuoi'); } catch { toast('Copia non riuscita dal browser', 'bad'); } },
    matWa: () => { const c = getClient(); const n = String(c.phone || '').replace(/[^\d]/g, ''); window.open(`https://wa.me/${n.length <= 10 ? `39${n}` : n}?text=${encodeURIComponent(missingText(brief(), c, getP()))}`, '_blank', 'noopener'); },
    matMail: () => { const c = getClient(); location.href = `mailto:${encodeURIComponent(c.email)}?subject=${encodeURIComponent(`Materiali per ${getP().title || 'il sito'}`)}&body=${encodeURIComponent(missingText(brief(), c, getP()))}`; },
  };
  view.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-act]');
    if (!b || !map[b.dataset.act]) return;
    e.preventDefault();
    try { await map[b.dataset.act](b.dataset); } catch (err) { toast(err.message || 'Operazione non riuscita', 'bad'); }
  });
  // Colours: preview updates live, saved when the picker closes.
  view.addEventListener('input', (e) => {
    const inp = e.target.closest('.cand input[type=color]');
    if (!inp) return;
    const card = inp.closest('.cand');
    const mock = $('.mock', card);
    const c = mock.dataset.pal.split(',');
    c[Number(inp.dataset.j)] = inp.value.toUpperCase();
    mock.dataset.pal = c.join(',');
    inp.nextElementSibling.querySelector('small').textContent = inp.value.toUpperCase();
    applyPalettes(card);
  });
  view.addEventListener('change', (e) => {
    const t = e.target;
    const card = t.closest('.cand');
    if (card) {
      const b = brief();
      const pal = b.palettes[Number(card.dataset.cand)];
      if (t.type === 'color') pal.c[Number(t.dataset.j)] = t.value.toUpperCase();
      else if (t.dataset.k === 'name') pal.name = t.value.trim() || pal.name;
      else if (t.dataset.k === 'font') pal.font = t.value;
      save(b);
      return;
    }
    if (t.dataset.note) {
      const b = brief();
      ((b.items ||= {})[t.dataset.note] ||= {}).n = t.value.trim();
      upd({ brief: b }, null, true);
    }
  });
  const form = $('#matForm', view);
  form.addEventListener('submit', (e) => {
    e.preventDefault();
    const v = form.m.value.trim();
    if (!v) return;
    const b = brief();
    (b.extra ||= []).push({ k: `x${Date.now().toString(36)}`, label: v });
    save(b);
  });
}

/* ---------- Presentation for the client ---------- */
export function presentation(p, client, company) {
  const brief = p.brief || {};
  const cands = brief.palettes || [];
  const st = brief.items || {};
  const brand = client.name || p.title;
  const missing = allItems(brief).map(([g, xs]) => [g, xs.filter((x) => !['ok', 'na'].includes(st[x.k]?.s || 'todo'))]).filter(([, xs]) => xs.length);
  return `<div class="print-bar no-print"><a class="crumb" href="#/lavori/${esc(p.id)}">← Torna al lavoro</a><button class="btn" data-act="print">Stampa o salva PDF</button></div>
  <article class="pres">
    <header class="pres-cover on-dark">
      <div class="glow glow-1" aria-hidden="true"></div><div class="glow glow-2" aria-hidden="true"></div>
      <div class="pres-brand"><svg class="brand-mark" aria-hidden="true"><use href="#fl-mark"/></svg><span class="brand-word">FRAME LAB</span></div>
      <p class="index"><span class="index-num">//</span> Proposta di stile</p>
      <h1>${esc(brand)}<span class="accent"> · ${esc(p.title || 'nuovo sito')}</span></h1>
      <p class="pres-lead">${cands.length ? `${cands.length === 1 ? 'Una proposta' : `${cands.length} proposte`} di colori per il sito, con un'anteprima di come apparirà su computer e telefono.` : 'Proposta in preparazione.'} ${esc(fdateLong(today()))}</p>
    </header>
    ${cands.map((c, i) => `<section class="pres-pal${brief.chosen === i ? ' is-chosen' : ''}">
      <div class="pres-pal-head"><span class="pres-num">${String(i + 1).padStart(2, '0')}</span><h2>${esc(c.name)}</h2>${brief.chosen === i ? '<span class="st st--ok">Scelta</span>' : ''}</div>
      ${mockHtml(c, brand)}
      <ul class="pres-sw" role="list">${c.c.map((x, j) => `<li><span class="pres-chip" data-pal="${esc([x, x, x, x, x].join(','))}"></span><b>${esc(ROLES[j])}</b><small>${esc(x.toUpperCase())}</small></li>`).join('')}</ul>
    </section>`).join('')}
    ${missing.length ? `<section class="pres-mat"><h2>Cosa mi serve da te</h2><p class="muted">Per costruire il sito al meglio. Puoi mandarmi tutto anche un po' alla volta.</p>
      <div class="pres-mat-grid">${missing.map(([g, xs]) => `<div><h3>${esc(g)}</h3><ul role="list">${xs.map((x) => `<li><b>${esc(x.label)}</b>${x.help ? `<small>${esc(x.help)}</small>` : ''}</li>`).join('')}</ul></div>`).join('')}</div></section>` : ''}
    <p class="doc-foot">${esc(company.company)} · ${esc(company.website)} · ${esc(company.email)} · ${esc(company.phone)}</p>
  </article>`;
}
export function bindPresentation(view) {
  applyPalettes(view);
  view.addEventListener('click', (e) => { if (e.target.closest('[data-act=print]')) window.print(); });
}
