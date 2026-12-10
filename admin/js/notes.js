// Client notebook: questions and answers (with shared templates), next meeting and a diary of notes.
// Saved in the `notebook` field of the client document: no new collection, Firestore rules unchanged.
import { $, $$, esc, toast, fdate, fdateLong, relDays, today, uid, formDialog, confirmDialog } from './ui.js';

export const NOTE_KINDS = [['appunto', 'Appunto'], ['riunione', 'Riunione'], ['telefonata', 'Telefonata'], ['idea', 'Idea'], ['da-fare', 'Da fare']];
const kindLabel = (k) => (NOTE_KINDS.find(([v]) => v === k) || [k, 'Appunto'])[1];
const NO_TOPIC = 'Senza argomento';

export const notebook = (c) => {
  const nb = structuredClone((c && c.notebook) || {});
  nb.questions ||= [];
  nb.log ||= [];
  nb.meeting ||= null;
  return nb;
};
export const isAnswered = (q) => Boolean(q.done || (q.answer && String(q.answer).trim()));
export const openQuestions = (c) => notebook(c).questions.filter((q) => !isAnswered(q));

// Questions grouped by topic, keeping the order in which topics first appear.
function byTopic(list) {
  const groups = new Map();
  for (const q of list) {
    const t = q.topic || NO_TOPIC;
    if (!groups.has(t)) groups.set(t, []);
    groups.get(t).push(q);
  }
  return Array.from(groups);
}
const topics = (nb) => Array.from(new Set(nb.questions.map((q) => q.topic).filter(Boolean)));

// Pasted list: one question per line. A line ending with ":" (or starting with "#") starts a topic.
export function parseList(text) {
  const out = [];
  let topic = '';
  for (const raw of String(text || '').split(/\r?\n/)) {
    const line = raw.replace(/^\s*(?:[-*•·]|\d+[.)])\s+/, '').trim();
    if (!line) continue;
    if (/^#+\s*/.test(raw.trim()) || (/:$/.test(line) && !/\?/.test(line))) {
      topic = line.replace(/^#+\s*/, '').replace(/:$/, '').trim();
      continue;
    }
    out.push({ id: uid(), text: line, topic, answer: '', done: false });
  }
  return out;
}

const meetingWhen = (m) => [fdateLong(m.date), m.time, m.place].filter(Boolean).map(esc).join(' · ');

/* ---------- Question templates (saved in settings, shared by every client) ---------- */
export const DEFAULT_TEMPLATES = [
  { id: 'sito', name: 'Primo incontro: sito web', text: `Attività:
Cosa fate, in due frasi, e cosa vi distingue dai concorrenti?
Chi sono i vostri clienti tipo e da dove arrivano oggi?
Quali sono i servizi o prodotti che rendono di più?

Obiettivi del sito:
Cosa deve ottenere il sito: chiamate, messaggi WhatsApp, prenotazioni, vendite, immagine?
Qual è l'azione principale che deve fare chi visita il sito?
Avete già un sito? Cosa non vi piace di quello attuale?

Gusti e contenuti:
Ci sono 3 siti che vi piacciono, anche di altri settori? Perché?
Avete logo, colori, foto e testi o vanno preparati?
Quali pagine servono (chi siamo, servizi, galleria, contatti, blog)?
Serve in altre lingue?

Tecnica:
Avete già un dominio e delle email? Con quale fornitore?
Chi aggiornerà i contenuti dopo la consegna?
Vi serve la manutenzione mensile?

Tempi e budget:
Entro quando vorreste andare online? C'è una data importante?
Avete un budget indicativo?
Chi decide e chi mi manderà i materiali?` },
  { id: 'gestionale', name: 'Gestionale o web app su misura', text: `Come lavorate oggi:
Come gestite oggi questo lavoro (carta, Excel, WhatsApp, un altro programma)?
Dove perdete più tempo o nascono più errori?
Cosa deve assolutamente fare il nuovo sistema dal primo giorno?

Persone e ruoli:
Chi userà il sistema e con che ruoli (titolare, ufficio, collaboratori, clienti)?
Da computer, tablet o telefono? Serve che funzioni anche senza rete?
Quante persone lo useranno all'inizio e tra un anno?

Dati e collegamenti:
Che dati avete già e in che formato (Excel, altro gestionale)? Vanno importati?
Deve parlare con altri programmi (fatturazione, cassa, calendario, e-commerce)?
Servono notifiche (email, WhatsApp, push)?
Servono stampe, PDF o export Excel?

Volumi e tempi:
Quanti clienti, ordini o pratiche gestite al giorno o al mese?
Entro quando vorreste partire? Si può fare una prova con pochi utenti?
Avete un budget indicativo? Bandi o crediti d'imposta?
Chi segue il progetto dal vostro lato e chi decide?` },
  { id: 'landing', name: 'Landing e annunci', text: `Offerta:
Cosa volete promuovere esattamente e a che prezzo?
Che cosa rende l'offerta interessante (sconto, regalo, scadenza)?

Pubblico:
A chi vi rivolgete (età, zona, interessi)?
Avete già fatto pubblicità? Com'è andata?

Contatti:
Come volete essere contattati: modulo, WhatsApp, telefono, prenotazione?
Chi risponde ai contatti e in quanto tempo?

Budget:
Quanto volete investire al mese in annunci, oltre alla gestione?
Per quanto tempo volete provare (minimo 3 mesi)?
Avete accesso alla pagina Facebook e Instagram e al Business Manager?` },
  { id: 'consegna', name: 'Prima della consegna', text: `Controlli:
Avete controllato testi, prezzi, orari e contatti in tutte le pagine?
Le foto vanno bene o ne volete cambiare qualcuna?
Il modulo contatti arriva all'email giusta?

Messa online:
Chi ha le credenziali del dominio?
Volete collegare Google Business, Analytics o il pixel di Meta?

Dopo:
Chi aggiorna i contenuti e serve una piccola guida?
Attiviamo la manutenzione mensile o annuale?` },
];

const tplToList = (t) => parseList(t.text || '');
export function templates(s) {
  return Array.isArray(s.qTemplates) ? s.qTemplates : DEFAULT_TEMPLATES;
}
// Questions -> pasted-list text (topics as "Topic:" lines).
export function listText(questions) {
  const out = [];
  for (const [t, xs] of byTopic(questions)) {
    if (t !== NO_TOPIC) out.push(`${out.length ? '\n' : ''}${t}:`);
    for (const q of xs) out.push(q.text);
  }
  return out.join('\n');
}

/* ---------- Card: domande e risposte ---------- */
const QA_FILTERS = [['all', 'Tutte'], ['open', 'Da chiedere'], ['done', 'Con risposta'], ['star', 'Importanti']];
const qaFilter = {}; // per client, while the tab is open
const passes = (q, f) => (f === 'open' ? !isAnswered(q) : f === 'done' ? isAnswered(q) : f === 'star' ? Boolean(q.star) : true);

export function qaCard(c, s) {
  const nb = notebook(c);
  const qs = nb.questions;
  const f = qaFilter[c.id] || 'all';
  const shown = qs.filter((q) => passes(q, f));
  const nDone = qs.filter(isAnswered).length;
  const pct = qs.length ? Math.round((nDone / qs.length) * 100) : 0;
  const row = (q) => {
    const ans = isAnswered(q);
    return `<div class="qa-row${ans ? ' is-done' : ''}${q.star ? ' is-star' : ''}" data-q="${esc(q.id)}" role="listitem">
      <div class="qa-q">
        <button type="button" class="qa-star" data-nb="qStar" data-id="${esc(q.id)}" aria-pressed="${q.star ? 'true' : 'false'}" title="${q.star ? 'Togli da importanti' : 'Segna come importante'}">${q.star ? '★' : '☆'}<span class="sr-only"> Importante</span></button>
        <span class="qa-text">${esc(q.text)}</span>
      </div>
      <label class="qa-a"><span class="sr-only">Risposta a: ${esc(q.text)}</span><textarea data-qans rows="1" placeholder="Scrivi la risposta">${esc(q.answer || '')}</textarea></label>
      <div class="qa-acts">
        <span class="st st--${ans ? 'ok' : 'muted'} qa-st">${ans ? 'Risposta' : 'Da chiedere'}</span>
        <button type="button" class="btn-text" data-nb="qEdit" data-id="${esc(q.id)}">Modifica</button>
        <button type="button" class="item-del" data-nb="qDel" data-id="${esc(q.id)}" aria-label="Rimuovi domanda">×</button>
      </div>
    </div>`;
  };
  const groups = byTopic(shown);
  return `<section class="card qa" id="domande">
    <div class="card-head"><h2>Domande e risposte</h2><span class="card-meta">${qs.length ? `${nDone}/${qs.length} con risposta` : ''}</span></div>
    ${qs.length ? `<span class="bar bar--big" data-pct="${pct}" role="img" aria-label="${pct}% con risposta"><i></i></span>` : ''}
    <div class="qa-tools">
      ${qs.length ? `<div class="chips" role="group" aria-label="Filtro domande">${QA_FILTERS.map(([v, l]) => `<button type="button" class="chip${v === f ? ' is-on' : ''}" data-qafilter="${v}" aria-pressed="${v === f}">${esc(l)} <b>${qs.filter((q) => passes(q, v)).length}</b></button>`).join('')}</div>` : '<span></span>'}
      <div class="qa-tool-btns"><button type="button" class="btn btn-sm btn-secondary" data-nb="tplUse">Usa un modello</button><button type="button" class="btn-text" data-nb="qPaste">Incolla un elenco</button></div>
    </div>
    ${qs.length ? `<div class="qa-head" aria-hidden="true"><span>Domanda</span><span>Risposta</span><span></span></div>
      ${groups.length ? groups.map(([t, xs]) => `<div class="qa-group">${t !== NO_TOPIC || groups.length > 1 ? `<h3>${esc(t)} <small>${xs.filter(isAnswered).length}/${xs.length}</small></h3>` : ''}<div class="qa-list" role="list">${xs.map(row).join('')}</div></div>`).join('') : '<p class="muted">Nessuna domanda con questo filtro.</p>'}`
      : `<div class="qa-empty"><p>Scrivi le domande da fare a questo cliente e, quando ti rispondono, scrivi la risposta a fianco.</p><p class="muted">Per partire veloce scegli un modello: ${templates(s).map((t) => `<button type="button" class="btn-text" data-nb="tplUse" data-tpl="${esc(t.id)}">${esc(t.name)}</button>`).join(' · ')}</p></div>`}
    <form class="add-line nb-add" data-nbform="q">
      <label class="nb-add-main"><span class="sr-only">Nuova domanda</span><input name="t" placeholder="Nuova domanda, es. Quanti autisti avete?" autocomplete="off"></label>
      <label class="nb-add-topic"><span class="sr-only">Argomento</span><input name="topic" placeholder="Argomento" autocomplete="off" list="nb-topics" value="${esc(qaLastTopic[c.id] || '')}"></label>
      <datalist id="nb-topics">${topics(nb).map((t) => `<option value="${esc(t)}"></option>`).join('')}</datalist>
      <button class="btn btn-sm">Aggiungi</button>
    </form>
    ${qs.length ? `<div class="card-foot">
      <button type="button" class="btn btn-sm" data-nb="qaCopy">Copia domande e risposte</button>
      ${qs.some((q) => !isAnswered(q)) ? `<button type="button" class="btn btn-sm btn-secondary" data-nb="qaAsk">Copia le domande aperte</button>${c.phone ? '<button type="button" class="btn-text" data-nb="qaWa">Mandale su WhatsApp</button>' : ''}${c.email ? '<button type="button" class="btn-text" data-nb="qaMail">Mandale per email</button>' : ''}` : ''}
      <button type="button" class="btn-text" data-nb="tplSave">Salva come modello</button>
      <a class="btn-text" href="#/clienti/${esc(c.id)}/riunione">Scheda da stampare</a>
    </div>` : ''}
  </section>`;
}
const qaLastTopic = {};

/* ---------- Card: appunti e riunioni ---------- */
export function notebookCard(c) {
  const nb = notebook(c);
  const open = nb.questions.filter((q) => !isAnswered(q));
  const m = nb.meeting;
  const log = [...nb.log].sort((a, b) => (b.date || '').localeCompare(a.date || '') || (b.at || '').localeCompare(a.at || ''));
  return `<section class="card nb" id="appunti">
    <div class="card-head"><h2>Appunti e riunioni</h2><span class="card-meta">${log.length ? `${log.length} ${log.length === 1 ? 'nota' : 'note'}` : ''}</span></div>
    <div class="nb-meet${m ? '' : ' nb-meet--empty'}">
      ${m ? `<div class="nb-meet-body"><span class="kpi-label">Prossima riunione</span><b>${meetingWhen(m)}</b><small>${esc(relDays(m.date))}${open.length ? ` · ${open.length} ${open.length === 1 ? 'domanda aperta' : 'domande aperte'}` : ''}</small>${m.goal ? `<p>${esc(m.goal)}</p>` : ''}</div>
        <div class="nb-meet-acts"><a class="btn btn-sm" href="#/clienti/${esc(c.id)}/riunione">Prepara la riunione</a><button type="button" class="btn btn-sm btn-secondary" data-nb="meetDone">Riunione fatta</button><button type="button" class="btn-text" data-nb="meetEdit">Modifica</button><button type="button" class="btn-text" data-nb="meetAgendly">→ Agendly</button></div>`
        : `<p class="muted">Nessuna riunione fissata. Segna data e obiettivo: le domande aperte finiscono nella scheda da stampare.</p><div class="nb-meet-acts"><button type="button" class="btn btn-sm" data-nb="meetEdit">Fissa una riunione</button><a class="btn-text" href="#/clienti/${esc(c.id)}/riunione">Scheda riunione</a></div>`}
    </div>
    <div class="nb-cols">
      <form class="nb-note-form" data-nbform="note">
        <h3>Nuovo appunto</h3>
        <label><span class="sr-only">Nuovo appunto</span><textarea name="text" rows="3" placeholder="Appunto veloce: cosa ti hanno detto, un'idea, cosa ricordare"></textarea></label>
        <div class="nb-note-row"><label><span class="sr-only">Tipo</span><select name="kind">${NOTE_KINDS.map(([v, l]) => `<option value="${v}">${esc(l)}</option>`).join('')}</select></label><button class="btn btn-sm">Salva appunto</button></div>
      </form>
      <div class="nb-col">
        <h3>Diario</h3>
        ${log.length ? `<ul class="nb-log" role="list">${log.map((n) => `<li>
            <div class="nb-log-head"><span class="st st--${n.kind === 'riunione' ? 'info' : n.kind === 'da-fare' ? 'warn' : 'muted'}">${esc(kindLabel(n.kind))}</span><small>${fdate(n.date)}</small>${n.title ? `<b>${esc(n.title)}</b>` : ''}
              <span class="nb-log-acts"><button type="button" class="btn-text" data-nb="noteEdit" data-id="${esc(n.id)}">Modifica</button><button type="button" class="item-del" data-nb="noteDel" data-id="${esc(n.id)}" aria-label="Elimina appunto">×</button></span></div>
            <p>${esc(n.text)}</p></li>`).join('')}</ul>` : '<p class="muted">Ancora nessun appunto.</p>'}
      </div>
    </div>
  </section>`;
}

/* ---------- Behaviour ---------- */
const autoSize = (el) => { el.style.setProperty('height', 'auto'); el.style.setProperty('height', `${el.scrollHeight + 2}px`); };
const qaText = (c, qs, withAnswers) => {
  const out = [withAnswers ? `Domande e risposte · ${c.name}` : `Ciao${c.contact ? ` ${c.contact.split(' ')[0]}` : ''}, per preparare al meglio il lavoro mi servirebbero queste informazioni:`];
  for (const [t, xs] of byTopic(qs)) {
    out.push('');
    if (t !== NO_TOPIC) out.push(withAnswers ? t.toUpperCase() : `${t}:`);
    xs.forEach((q) => out.push(withAnswers ? `- ${q.text}\n  ${q.answer ? q.answer : '(da chiedere)'}` : `- ${q.text}`));
  }
  if (!withAnswers) out.push('', 'Puoi rispondermi anche a voce o un po\' alla volta. Grazie!');
  return out.join('\n');
};

// getC: current client; upd(patch, msg, quiet) saves the client; appt(pre) opens the Agendly dialog;
// getS / saveS read and save the settings (for the shared templates); rerender redraws the page.
export function bindNotebook(view, { getC, upd, appt, getS, saveS, rerender }) {
  const nb = () => notebook(getC());
  const save = (n, msg, quiet) => upd({ notebook: n }, msg, quiet);
  $$('[data-qans]', view).forEach(autoSize);
  const meetFields = [
    { k: 'date', label: 'Giorno', type: 'date', required: true, def: today() },
    { k: 'time', label: 'Ora', type: 'time' },
    { k: 'place', label: 'Dove', full: true, placeholder: 'es. Da loro in sede, videochiamata, in ufficio' },
    { k: 'goal', label: 'Obiettivo', type: 'textarea', full: true, rows: 3, placeholder: 'Cosa devi portare a casa da questa riunione' },
  ];
  const qFields = (n) => [
    { k: 'text', label: 'Domanda', type: 'textarea', required: true, full: true, rows: 2 },
    { k: 'topic', label: 'Argomento', full: true, list: topics(n) },
    { k: 'answer', label: 'Risposta', type: 'textarea', full: true, rows: 3 },
    { k: 'star', label: 'Importante', type: 'checkbox' },
  ];
  const noteFields = [
    { k: 'kind', label: 'Tipo', type: 'select', required: true, options: NOTE_KINDS, def: 'appunto' },
    { k: 'date', label: 'Data', type: 'date', required: true, def: today() },
    { k: 'title', label: 'Titolo', full: true, placeholder: 'Facoltativo' },
    { k: 'text', label: 'Testo', type: 'textarea', required: true, full: true, rows: 6 },
  ];
  // Adds questions, skipping the ones already in the list (same text).
  const addQuestions = async (list, from) => {
    const n = nb();
    const have = new Set(n.questions.map((q) => q.text.trim().toLowerCase()));
    const fresh = list.filter((q) => !have.has(q.text.trim().toLowerCase()));
    if (!fresh.length) return toast('Queste domande ci sono già', 'warn');
    n.questions.push(...fresh.map((q) => ({ id: uid(), text: q.text, topic: q.topic || '', answer: '', done: false })));
    const skipped = list.length - fresh.length;
    await save(n, `${fresh.length} ${fresh.length === 1 ? 'domanda aggiunta' : 'domande aggiunte'}${from ? ` da "${from}"` : ''}${skipped ? ` (${skipped} già presenti)` : ''}`);
  };
  const copy = async (text, msg) => { try { await navigator.clipboard.writeText(text); toast(msg); } catch { toast('Copia non riuscita dal browser', 'bad'); } };
  const openQs = () => nb().questions.filter((q) => !isAnswered(q));
  const map = {
    meetEdit: async () => {
      const n = nb();
      const data = await formDialog({ title: n.meeting ? 'Modifica riunione' : 'Fissa una riunione', fields: meetFields, data: n.meeting || {} });
      if (!data) return;
      n.meeting = { ...(n.meeting || {}), ...data };
      await save(n, 'Riunione salvata');
    },
    meetAgendly: () => {
      const m = nb().meeting;
      if (m) appt({ clientId: getC().id, title: `Riunione con ${getC().name}`, date: m.date, time: m.time || '', description: m.goal || '' });
    },
    meetDone: async () => {
      const n = nb();
      const fresh = n.questions.filter((q) => isAnswered(q) && q.answer && !q.logged);
      const fields = [
        { k: 'date', label: 'Data', type: 'date', required: true, def: n.meeting?.date || today() },
        { k: 'title', label: 'Titolo', full: true, def: 'Riunione' },
        { k: 'text', label: 'Com\'è andata', type: 'textarea', full: true, rows: 6, placeholder: 'Decisioni prese, cosa ti hanno chiesto, prossimi passi' },
        ...(fresh.length ? [{ k: 'withAnswers', label: `Aggiungi le ${fresh.length === 1 ? 'risposta avuta' : `${fresh.length} risposte avute`}`, type: 'checkbox', def: true }] : []),
      ];
      const data = await formDialog({ title: 'Riunione fatta', fields, okLabel: 'Salva nel diario', extra: '<p class="f-note">Finisce nel diario del cliente. Le domande senza risposta restano per la prossima volta.</p>' });
      if (!data) return;
      const parts = [data.text];
      if (data.withAnswers) {
        parts.push(['Risposte:', ...fresh.map((q) => `- ${q.text}\n  ${q.answer}`)].join('\n'));
        fresh.forEach((q) => { q.logged = true; });
      }
      n.log.push({ id: uid(), at: new Date().toISOString(), kind: 'riunione', date: data.date, title: data.title, text: parts.filter(Boolean).join('\n\n') || 'Riunione fatta.' });
      n.meeting = null;
      await save(n, 'Riunione salvata nel diario');
    },
    qPaste: async () => {
      const data = await formDialog({
        title: 'Incolla un elenco di domande',
        fields: [{ k: 'text', label: 'Una domanda per riga', type: 'textarea', required: true, full: true, rows: 12, placeholder: 'Clienti e volumi:\nQuanti B&B servite oggi?\nQuante camere in totale?\n\nConsegne:\nQuanti autisti avete?' }],
        okLabel: 'Aggiungi',
        extra: '<p class="f-note">Una riga che finisce con i due punti (es. "Consegne:") diventa l\'argomento delle domande sotto. Elenchi puntati e numeri iniziali vengono tolti.</p>',
      });
      if (!data) return;
      const list = parseList(data.text);
      if (!list.length) return toast('Nessuna domanda trovata', 'warn');
      await addQuestions(list);
    },
    tplUse: async (d) => {
      const tpls = templates(getS());
      if (!tpls.length) return toast('Nessun modello: creane uno in Impostazioni', 'warn');
      let id = d.tpl;
      if (!id) {
        const data = await formDialog({
          title: 'Usa un modello di domande',
          fields: [{ k: 'tpl', label: 'Modello', type: 'select', required: true, full: true, options: tpls.map((t) => [t.id, `${t.name} (${tplToList(t).length} domande)`]) }],
          okLabel: 'Aggiungi le domande',
          extra: '<p class="f-note">Le domande già presenti non vengono duplicate. I modelli si modificano in Impostazioni.</p>',
        });
        if (!data) return;
        id = data.tpl;
      }
      const t = tpls.find((x) => x.id === id);
      if (t) await addQuestions(tplToList(t), t.name);
    },
    tplSave: async () => {
      const n = nb();
      if (!n.questions.length) return;
      const data = await formDialog({ title: 'Salva come modello', fields: [{ k: 'name', label: 'Nome del modello', required: true, full: true, placeholder: 'es. Lavanderie e B&B' }], okLabel: 'Salva modello', extra: `<p class="f-note">Salva le ${n.questions.length} domande (senza risposte) per usarle con altri clienti.</p>` });
      if (!data) return;
      const tpls = [...templates(getS())];
      tpls.push({ id: uid(), name: data.name, text: listText(n.questions) });
      await saveS({ qTemplates: tpls });
      toast(`Modello "${data.name}" salvato`);
    },
    qStar: async (d) => {
      const n = nb();
      const q = n.questions.find((x) => x.id === d.id);
      if (!q) return;
      q.star = !q.star;
      await save(n);
    },
    qEdit: async (d) => {
      const n = nb();
      const q = n.questions.find((x) => x.id === d.id);
      if (!q) return;
      const data = await formDialog({ title: 'Modifica domanda', fields: qFields(n), data: q });
      if (!data) return;
      Object.assign(q, data, { done: Boolean(data.answer) });
      await save(n, 'Domanda aggiornata');
    },
    qDel: async (d) => {
      const n = nb();
      n.questions = n.questions.filter((x) => x.id !== d.id);
      await save(n);
    },
    qaCopy: () => copy(qaText(getC(), nb().questions, true), 'Domande e risposte copiate'),
    qaAsk: () => copy(qaText(getC(), openQs(), false), 'Domande copiate: incollale dove vuoi'),
    qaWa: () => { const c = getC(); const num = String(c.phone || '').replace(/[^\d]/g, ''); window.open(`https://wa.me/${num.length <= 10 ? `39${num}` : num}?text=${encodeURIComponent(qaText(c, openQs(), false))}`, '_blank', 'noopener'); },
    qaMail: () => { const c = getC(); location.href = `mailto:${encodeURIComponent(c.email)}?subject=${encodeURIComponent('Qualche domanda per preparare il lavoro')}&body=${encodeURIComponent(qaText(c, openQs(), false))}`; },
    noteEdit: async (d) => {
      const n = nb();
      const x = n.log.find((y) => y.id === d.id);
      if (!x) return;
      const data = await formDialog({ title: 'Modifica appunto', fields: noteFields, data: x });
      if (!data) return;
      Object.assign(x, data);
      await save(n, 'Appunto aggiornato');
    },
    noteDel: async (d) => {
      if (!(await confirmDialog('Eliminare questo appunto?', { okLabel: 'Elimina', danger: true }))) return;
      const n = nb();
      n.log = n.log.filter((y) => y.id !== d.id);
      await save(n, 'Appunto eliminato');
    },
  };
  for (const root of [$('#domande', view), $('#appunti', view)].filter(Boolean)) {
    root.addEventListener('click', async (e) => {
      const chip = e.target.closest('[data-qafilter]');
      if (chip) { qaFilter[getC().id] = chip.dataset.qafilter; rerender(); return; }
      const b = e.target.closest('[data-nb]');
      if (!b || !map[b.dataset.nb]) return;
      e.preventDefault();
      try { await map[b.dataset.nb](b.dataset); } catch (err) { toast(err.message || 'Operazione non riuscita', 'bad'); }
    });
    root.addEventListener('input', (e) => { if (e.target.matches('[data-qans]')) autoSize(e.target); });
    // Answers save when the field loses focus; the row status updates without redrawing the page.
    root.addEventListener('change', async (e) => {
      if (!e.target.matches('[data-qans]')) return;
      const row = e.target.closest('[data-q]');
      const n = nb();
      const q = n.questions.find((x) => x.id === row.dataset.q);
      if (!q) return;
      q.answer = e.target.value.trim();
      q.done = Boolean(q.answer);
      try {
        await save(n, null, true);
        row.classList.toggle('is-done', q.done);
        const st = $('.qa-st', row);
        st.className = `st st--${q.done ? 'ok' : 'muted'} qa-st`;
        st.textContent = q.done ? 'Risposta' : 'Da chiedere';
      } catch (err) { toast(err.message || 'Salvataggio non riuscito', 'bad'); }
    });
    $$('[data-nbform]', root).forEach((form) => form.addEventListener('submit', async (e) => {
      e.preventDefault();
      const n = nb();
      try {
        if (form.dataset.nbform === 'q') {
          const text = form.t.value.trim();
          if (!text) return;
          const topic = form.topic.value.trim();
          qaLastTopic[getC().id] = topic;
          n.questions.push({ id: uid(), text, topic, answer: '', done: false });
          await save(n);
          const again = $('[data-nbform=q] input[name=t]', view);
          if (again) again.focus();
        } else {
          const text = form.text.value.trim();
          if (!text) return;
          n.log.push({ id: uid(), at: new Date().toISOString(), kind: form.kind.value, date: today(), title: '', text });
          await save(n, 'Appunto salvato');
        }
      } catch (err) { toast(err.message || 'Salvataggio non riuscito', 'bad'); }
    }));
  }
}

/* ---------- Templates manager (Impostazioni) ---------- */
export function templatesCard(s) {
  const tpls = templates(s);
  return `<section class="card" id="modelli"><div class="card-head"><h2>Modelli di domande</h2><span class="card-meta">${tpls.length} ${tpls.length === 1 ? 'modello' : 'modelli'}</span></div>
    <p class="muted">Elenchi di domande pronti da aggiungere nella scheda di un cliente con "Usa un modello". Puoi anche salvare come modello le domande di un cliente.</p>
    ${tpls.length ? `<ul class="list-mini" role="list">${tpls.map((t) => `<li><button type="button" data-tplact="edit" data-id="${esc(t.id)}"><span><b>${esc(t.name)}</b><small>${tplToList(t).length} domande · ${byTopic(tplToList(t)).length} argomenti</small></span><span class="lm-right">Modifica</span></button></li>`).join('')}</ul>` : '<p class="muted">Nessun modello.</p>'}
    <div class="card-foot"><button type="button" class="btn btn-sm" data-tplact="new">Nuovo modello</button>${Array.isArray(s.qTemplates) ? '<button type="button" class="btn-text" data-tplact="reset">Ripristina i modelli di partenza</button>' : ''}</div>
  </section>`;
}
export function bindTemplates(view, getS, saveS, rerender) {
  const root = $('#modelli', view);
  if (!root) return;
  const fields = [
    { k: 'name', label: 'Nome', required: true, full: true },
    { k: 'text', label: 'Domande, una per riga', type: 'textarea', required: true, full: true, rows: 16, help: 'Una riga che finisce con i due punti (es. "Consegne:") diventa l\'argomento delle domande sotto.' },
  ];
  root.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-tplact]');
    if (!b) return;
    try {
      const tpls = [...templates(getS())];
      if (b.dataset.tplact === 'reset') {
        if (!(await confirmDialog('Ripristinare i modelli di partenza? I modelli che hai creato o modificato vengono sostituiti.', { okLabel: 'Ripristina', danger: true }))) return;
        await saveS({ qTemplates: structuredClone(DEFAULT_TEMPLATES) });
        toast('Modelli ripristinati');
        return rerender();
      }
      const i = tpls.findIndex((t) => t.id === b.dataset.id);
      const cur = i >= 0 ? tpls[i] : { name: '', text: '' };
      const data = await formDialog({ title: i >= 0 ? 'Modifica modello' : 'Nuovo modello', fields, data: cur, extra: i >= 0 ? '<div class="dlg-extra"><button type="button" class="btn-text btn-text--danger" data-dlg-act="delete">Elimina modello</button></div>' : '' });
      if (!data) return;
      if (data._act === 'delete') {
        if (!(await confirmDialog(`Eliminare il modello "${cur.name}"?`, { okLabel: 'Elimina', danger: true }))) return;
        tpls.splice(i, 1);
      } else if (!parseList(data.text).length) {
        return toast('Il modello non ha domande', 'warn');
      } else if (i >= 0) tpls[i] = { ...cur, ...data };
      else tpls.push({ id: uid(), ...data });
      await saveS({ qTemplates: tpls });
      toast('Modelli salvati');
      rerender();
    } catch (err) { toast(err.message || 'Operazione non riuscita', 'bad'); }
  });
}

/* ---------- Printable meeting sheet ---------- */
export function meetingSheet(c, company) {
  const nb = notebook(c);
  const m = nb.meeting || {};
  const open = nb.questions.filter((q) => !isAnswered(q));
  const answered = nb.questions.filter(isAnswered);
  const recent = [...nb.log].sort((a, b) => (b.date || '').localeCompare(a.date || '')).slice(0, 5);
  let n = 0;
  return `<div class="print-bar no-print"><a class="crumb" href="#/clienti/${esc(c.id)}">← Torna al cliente</a><button class="btn" data-act="print">Stampa o salva PDF</button></div>
  <article class="doc nb-sheet" aria-label="Scheda della riunione">
    <header class="doc-head">
      <div class="doc-brand"><svg class="brand-mark" aria-hidden="true"><use href="#fl-mark"/></svg><span class="brand-word">FRAME LAB</span></div>
      <div class="doc-company"><b>Scheda riunione</b><br>uso interno, non da consegnare</div>
    </header>
    <div class="doc-meta">
      <div><p class="doc-kicker">Riunione con</p><h1 class="doc-title">${esc(c.name)}</h1>
        <p class="doc-num">${m.date ? meetingWhen(m) : 'Data da fissare'}</p></div>
      <div class="doc-to"><p class="doc-kicker">Contatti</p>${[c.contact && `<b>${esc(c.contact)}</b>`, c.phone && esc(c.phone), c.email && esc(c.email), [c.address, c.city].filter(Boolean).map(esc).join(', ')].filter(Boolean).join('<br>') || '<span class="muted">Nessun contatto salvato</span>'}</div>
    </div>
    ${m.goal ? `<section class="doc-sec"><h2>Obiettivo</h2><p class="nb-pre">${esc(m.goal)}</p></section>` : ''}
    <section class="doc-sec"><h2>Domande da fare (${open.length})</h2>
      ${open.length ? byTopic(open).map(([t, xs]) => `<div class="nb-sheet-group">${t !== NO_TOPIC || byTopic(open).length > 1 ? `<h3>${esc(t)}</h3>` : ''}<ol class="nb-sheet-qs" start="${n + 1}">${xs.map((q) => { n += 1; return `<li><b>${esc(q.text)}</b>${q.answer ? `<span class="nb-sheet-a">${esc(q.answer)}</span>` : ''}<span class="nb-lines" aria-hidden="true"></span></li>`; }).join('')}</ol></div>`).join('') : '<p class="muted">Nessuna domanda aperta.</p>'}
    </section>
    ${answered.length ? `<section class="doc-sec"><h2>Già sappiamo</h2><ul class="nb-sheet-known">${answered.map((q) => `<li><b>${esc(q.text)}</b>${q.answer ? ` ${esc(q.answer)}` : ''}</li>`).join('')}</ul></section>` : ''}
    ${recent.length ? `<section class="doc-sec"><h2>Ultimi appunti</h2>${recent.map((x) => `<div class="nb-sheet-note"><p class="doc-kicker">${esc(kindLabel(x.kind))} · ${fdate(x.date)}${x.title ? ` · ${esc(x.title)}` : ''}</p><p class="nb-pre">${esc(x.text)}</p></div>`).join('')}</section>` : ''}
    ${c.notes ? `<section class="doc-sec"><h2>Note sul cliente</h2><p class="nb-pre">${esc(c.notes)}</p></section>` : ''}
    <section class="doc-sec nb-free"><h2>Appunti della riunione</h2><span class="nb-lines nb-lines--big" aria-hidden="true"></span></section>
    <p class="doc-foot">${esc(company.company || 'Frame Lab')} · ${esc(fdateLong(today()))}</p>
  </article>`;
}
