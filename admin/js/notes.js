// Client notebook: next meeting, questions to ask (with answers) and a diary of notes.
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
export const openQuestions = (c) => notebook(c).questions.filter((q) => !q.done);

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

/* ---------- Card in the client page ---------- */
export function notebookCard(c) {
  const nb = notebook(c);
  const open = nb.questions.filter((q) => !q.done);
  const answered = nb.questions.filter((q) => q.done);
  const m = nb.meeting;
  const log = [...nb.log].sort((a, b) => (b.date || '').localeCompare(a.date || '') || (b.at || '').localeCompare(a.at || ''));
  const qItem = (q) => `<li class="${q.done ? 'is-done' : ''}" data-q="${esc(q.id)}">
      <label class="tick"><input type="checkbox" data-qdone${q.done ? ' checked' : ''}><span class="sr-only">Risposta avuta</span></label>
      <span class="nb-q-body"><span class="nb-q-text">${esc(q.text)}</span>
        <label class="mat-note"><span class="sr-only">Risposta</span><input data-qans value="${esc(q.answer || '')}" placeholder="Risposta o appunto"></label></span>
      <span class="nb-q-acts"><button type="button" class="btn-text" data-nb="qEdit" data-id="${esc(q.id)}">Modifica</button><button type="button" class="item-del" data-nb="qDel" data-id="${esc(q.id)}" aria-label="Rimuovi domanda">×</button></span>
    </li>`;
  const groups = (list) => byTopic(list).map(([t, xs]) => `<div class="nb-group">${t !== NO_TOPIC || byTopic(list).length > 1 ? `<h4>${esc(t)}</h4>` : ''}<ul class="nb-qs" role="list">${xs.map(qItem).join('')}</ul></div>`).join('');
  return `<section class="card nb" id="appunti">
    <div class="card-head"><h2>Appunti e riunioni</h2><span class="card-meta">${open.length} ${open.length === 1 ? 'domanda aperta' : 'domande aperte'}</span></div>
    <div class="nb-meet${m ? '' : ' nb-meet--empty'}">
      ${m ? `<div class="nb-meet-body"><span class="kpi-label">Prossima riunione</span><b>${meetingWhen(m)}</b><small>${esc(relDays(m.date))}</small>${m.goal ? `<p>${esc(m.goal)}</p>` : ''}</div>
        <div class="nb-meet-acts"><a class="btn btn-sm" href="#/clienti/${esc(c.id)}/riunione">Prepara la riunione</a><button type="button" class="btn btn-sm btn-secondary" data-nb="meetDone">Riunione fatta</button><button type="button" class="btn-text" data-nb="meetEdit">Modifica</button><button type="button" class="btn-text" data-nb="meetAgendly">→ Agendly</button></div>`
        : `<p class="muted">Nessuna riunione fissata. Segna data e obiettivo: le domande aperte finiscono nella scheda da stampare.</p><div class="nb-meet-acts"><button type="button" class="btn btn-sm" data-nb="meetEdit">Fissa una riunione</button><a class="btn-text" href="#/clienti/${esc(c.id)}/riunione">Scheda riunione</a></div>`}
    </div>
    <div class="nb-cols">
      <div class="nb-col">
        <div class="nb-col-head"><h3>Domande da fare</h3><button type="button" class="btn-text" data-nb="qPaste">Incolla un elenco</button></div>
        ${open.length ? groups(open) : `<p class="muted">${nb.questions.length ? 'Tutte le domande hanno una risposta.' : 'Scrivi qui cosa chiedere al cliente. Spunta quando hai la risposta.'}</p>`}
        <form class="add-line nb-add" data-nbform="q">
          <label class="nb-add-main"><span class="sr-only">Nuova domanda</span><input name="t" placeholder="Nuova domanda, es. Quanti autisti avete?" autocomplete="off"></label>
          <label class="nb-add-topic"><span class="sr-only">Argomento</span><input name="topic" placeholder="Argomento" autocomplete="off" list="nb-topics"></label>
          <datalist id="nb-topics">${topics(nb).map((t) => `<option value="${esc(t)}"></option>`).join('')}</datalist>
          <button class="btn btn-sm">Aggiungi</button>
        </form>
        ${answered.length ? `<details class="nb-answered"><summary>Risposte avute (${answered.length})</summary>${groups(answered)}</details>` : ''}
      </div>
      <div class="nb-col">
        <div class="nb-col-head"><h3>Diario</h3><span class="card-meta">${log.length ? `${log.length} ${log.length === 1 ? 'nota' : 'note'}` : ''}</span></div>
        <form class="nb-note-form" data-nbform="note">
          <label><span class="sr-only">Nuovo appunto</span><textarea name="text" rows="2" placeholder="Appunto veloce: cosa ti hanno detto, un'idea, cosa ricordare"></textarea></label>
          <div class="nb-note-row"><label><span class="sr-only">Tipo</span><select name="kind">${NOTE_KINDS.map(([v, l]) => `<option value="${v}">${esc(l)}</option>`).join('')}</select></label><button class="btn btn-sm">Salva appunto</button></div>
        </form>
        ${log.length ? `<ul class="nb-log" role="list">${log.map((n) => `<li>
            <div class="nb-log-head"><span class="st st--${n.kind === 'riunione' ? 'info' : n.kind === 'da-fare' ? 'warn' : 'muted'}">${esc(kindLabel(n.kind))}</span><small>${fdate(n.date)}</small>${n.title ? `<b>${esc(n.title)}</b>` : ''}
              <span class="nb-log-acts"><button type="button" class="btn-text" data-nb="noteEdit" data-id="${esc(n.id)}">Modifica</button><button type="button" class="item-del" data-nb="noteDel" data-id="${esc(n.id)}" aria-label="Elimina appunto">×</button></span></div>
            <p>${esc(n.text)}</p></li>`).join('')}</ul>` : '<p class="muted">Ancora nessun appunto.</p>'}
      </div>
    </div>
  </section>`;
}

/* ---------- Behaviour ---------- */
// getC: current client; upd(patch, msg, quiet) saves the client; appt(pre) opens the Agendly dialog.
export function bindNotebook(view, getC, upd, appt) {
  const root = $('#appunti', view);
  if (!root) return;
  const nb = () => notebook(getC());
  const save = (n, msg, quiet) => upd({ notebook: n }, msg, quiet);
  const meetFields = [
    { k: 'date', label: 'Giorno', type: 'date', required: true, def: today() },
    { k: 'time', label: 'Ora', type: 'time' },
    { k: 'place', label: 'Dove', full: true, placeholder: 'es. Da loro in sede, videochiamata, in ufficio' },
    { k: 'goal', label: 'Obiettivo', type: 'textarea', full: true, rows: 3, placeholder: 'Cosa devi portare a casa da questa riunione' },
  ];
  const qFields = (n) => [
    { k: 'text', label: 'Domanda', type: 'textarea', required: true, full: true, rows: 2 },
    { k: 'topic', label: 'Argomento', full: true, list: topics(n) },
    { k: 'answer', label: 'Risposta', type: 'textarea', full: true, rows: 2 },
    { k: 'done', label: 'Risposta avuta', type: 'checkbox' },
  ];
  const noteFields = [
    { k: 'kind', label: 'Tipo', type: 'select', required: true, options: NOTE_KINDS, def: 'appunto' },
    { k: 'date', label: 'Data', type: 'date', required: true, def: today() },
    { k: 'title', label: 'Titolo', full: true, placeholder: 'Facoltativo' },
    { k: 'text', label: 'Testo', type: 'textarea', required: true, full: true, rows: 6 },
  ];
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
      const fresh = n.questions.filter((q) => q.done && q.answer && !q.logged);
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
      const n = nb();
      n.questions.push(...list);
      await save(n, `${list.length} ${list.length === 1 ? 'domanda aggiunta' : 'domande aggiunte'}`);
    },
    qEdit: async (d) => {
      const n = nb();
      const q = n.questions.find((x) => x.id === d.id);
      if (!q) return;
      const data = await formDialog({ title: 'Modifica domanda', fields: qFields(n), data: q });
      if (!data) return;
      Object.assign(q, data);
      await save(n, 'Domanda aggiornata');
    },
    qDel: async (d) => {
      const n = nb();
      n.questions = n.questions.filter((x) => x.id !== d.id);
      await save(n);
    },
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
  root.addEventListener('click', async (e) => {
    const b = e.target.closest('[data-nb]');
    if (!b || !map[b.dataset.nb]) return;
    e.preventDefault();
    try { await map[b.dataset.nb](b.dataset); } catch (err) { toast(err.message || 'Operazione non riuscita', 'bad'); }
  });
  root.addEventListener('change', async (e) => {
    const li = e.target.closest('[data-q]');
    if (!li) return;
    const n = nb();
    const q = n.questions.find((x) => x.id === li.dataset.q);
    if (!q) return;
    try {
      if (e.target.matches('[data-qdone]')) {
        q.done = e.target.checked;
        const ans = $('[data-qans]', li);
        if (ans) q.answer = ans.value.trim();
        await save(n, q.done ? 'Segnata come risposta' : null);
      } else if (e.target.matches('[data-qans]')) {
        q.answer = e.target.value.trim();
        await save(n, null, true);
      }
    } catch (err) { toast(err.message || 'Salvataggio non riuscito', 'bad'); }
  });
  $$('[data-nbform]', root).forEach((form) => form.addEventListener('submit', async (e) => {
    e.preventDefault();
    const n = nb();
    try {
      if (form.dataset.nbform === 'q') {
        const text = form.t.value.trim();
        if (!text) return;
        n.questions.push({ id: uid(), text, topic: form.topic.value.trim(), answer: '', done: false });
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

/* ---------- Printable meeting sheet ---------- */
export function meetingSheet(c, company) {
  const nb = notebook(c);
  const m = nb.meeting || {};
  const open = nb.questions.filter((q) => !q.done);
  const answered = nb.questions.filter((q) => q.done);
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
