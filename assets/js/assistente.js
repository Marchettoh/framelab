// FRAME LAB - Diego, "l'assistente di Marco": chat sul sito che risponde prima di WhatsApp.
// Miglioramento progressivo: senza JS resta il pulsante WhatsApp della pagina.
// Configurazione dal tag <script>: data-endpoint (funzione server) oppure data-demo (anteprima).
// Nessun tracciamento: la conversazione resta nel sessionStorage della scheda.
(function () {
  'use strict';

  var script = document.currentScript;
  var ENDPOINT = script && script.getAttribute('data-endpoint');
  var DEMO = script && script.hasAttribute('data-demo');
  if (!ENDPOINT && !DEMO) return;

  var WA_NUMBER = '393755206422';
  var STORE = 'fl_assistente_v1';
  var MAX_KEEP = 24;
  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  var CHIPS = [
    'Quanto costa un sito?',
    'Cosa include la manutenzione?',
    'Come funziona la promo fondatori?',
    'Cosa fa Gestora?'
  ];
  var GREETING = 'Ciao! Sono Diego, l\'assistente virtuale di Marco: sono un\'intelligenza artificiale, non una persona. Ti dico subito prezzi, cosa è incluso e come funzionano i prodotti di Frame Lab. Quando vuoi, ti passo a Marco su WhatsApp con un messaggio già pronto.';

  var state = { messages: [], busy: false, open: false };
  var els = {};

  function ready(fn) {
    if (document.readyState !== 'loading') fn();
    else document.addEventListener('DOMContentLoaded', fn);
  }

  function el(tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  }

  function svg(paths, viewBox) {
    var NS = 'http://www.w3.org/2000/svg';
    var s = document.createElementNS(NS, 'svg');
    s.setAttribute('viewBox', viewBox || '0 0 24 24');
    s.setAttribute('aria-hidden', 'true');
    s.setAttribute('focusable', 'false');
    paths.forEach(function (d) {
      var p = document.createElementNS(NS, 'path');
      p.setAttribute('d', d);
      s.appendChild(p);
    });
    return s;
  }

  // Simbolo F di Frame Lab (stesso disegno del logo), per avatar e pulsante
  function mark() {
    var NS = 'http://www.w3.org/2000/svg';
    var s = document.createElementNS(NS, 'svg');
    s.setAttribute('viewBox', '0 0 64 64');
    s.setAttribute('aria-hidden', 'true');
    s.setAttribute('focusable', 'false');
    s.setAttribute('class', 'fla-mark');
    var g = document.createElementNS(NS, 'g');
    g.setAttribute('transform', 'skewX(-10)');
    g.setAttribute('fill', 'none');
    g.setAttribute('stroke-width', '12');
    g.setAttribute('stroke-linejoin', 'round');
    [['M58 14H32Q18 14 18 26V33', 'fla-mark-a'], ['M46 41H18V56', 'fla-mark-b']].forEach(function (d) {
      var p = document.createElementNS(NS, 'path');
      p.setAttribute('d', d[0]);
      p.setAttribute('class', d[1]);
      g.appendChild(p);
    });
    s.appendChild(g);
    return s;
  }

  function waLink(text) {
    return 'https://wa.me/' + WA_NUMBER + (text ? '?text=' + encodeURIComponent(text) : '');
  }

  function privacyHref() {
    var a = document.querySelector('.site-footer a[href$="privacy-policy.html"]');
    return a ? a.getAttribute('href') : '/privacy-policy.html';
  }

  // ---------- memoria della scheda ----------
  function load() {
    try {
      var raw = sessionStorage.getItem(STORE);
      var data = raw ? JSON.parse(raw) : null;
      if (data && Array.isArray(data.messages)) state.messages = data.messages.slice(-MAX_KEEP);
    } catch (e) { /* storage non disponibile: si riparte vuoti */ }
  }
  function save() {
    try { sessionStorage.setItem(STORE, JSON.stringify({ messages: state.messages.slice(-MAX_KEEP) })); } catch (e) {}
  }

  // ---------- testo della risposta: paragrafi, elenchi, link ai siti Frame Lab ----------
  var LINK_RE = /((?:https?:\/\/)?(?:[a-z0-9-]+\.)?framelabweb\.it(?:\/[^\s,;:)]*)?|info@framelabweb\.it)/gi;

  function appendInline(parent, text) {
    var last = 0;
    text.replace(LINK_RE, function (match, _g, offset) {
      if (offset > last) parent.appendChild(document.createTextNode(text.slice(last, offset)));
      var clean = match.replace(/[.]+$/, '');
      var a = el('a', null, clean);
      if (clean.indexOf('@') > -1) a.href = 'mailto:' + clean;
      else {
        a.href = /^https?:/i.test(clean) ? clean : 'https://' + clean;
        a.target = '_blank';
        a.rel = 'noopener';
      }
      parent.appendChild(a);
      if (clean.length < match.length) parent.appendChild(document.createTextNode(match.slice(clean.length)));
      last = offset + match.length;
      return match;
    });
    if (last < text.length) parent.appendChild(document.createTextNode(text.slice(last)));
  }

  function renderText(container, text) {
    var blocks = String(text).split(/\n{2,}/);
    blocks.forEach(function (block) {
      var lines = block.split('\n').filter(function (l) { return l.trim(); });
      var list = null;
      var para = null;
      lines.forEach(function (line) {
        var m = line.match(/^\s*[-•]\s+(.*)$/);
        if (m) {
          if (!list) { list = el('ul'); container.appendChild(list); para = null; }
          var li = el('li');
          appendInline(li, m[1]);
          list.appendChild(li);
        } else {
          list = null;
          if (!para) { para = el('p'); container.appendChild(para); }
          else para.appendChild(document.createElement('br'));
          appendInline(para, line.trim());
        }
      });
    });
  }

  // ---------- costruzione dell'interfaccia ----------
  function build() {
    var root = el('div', 'fla');
    root.setAttribute('data-open', 'false');

    // Pulsante di apertura
    var fab = el('button', 'fla-fab');
    fab.type = 'button';
    fab.setAttribute('aria-expanded', 'false');
    fab.setAttribute('aria-controls', 'fla-panel');
    var fabRing = el('span', 'fla-fab-ring');
    fabRing.setAttribute('aria-hidden', 'true');
    var fabCore = el('span', 'fla-fab-core');
    fabCore.appendChild(mark());
    fabCore.appendChild(el('span', 'fla-online'));
    var fabLabel = el('span', 'fla-fab-label');
    fabLabel.appendChild(el('small', null, 'Assistente di Marco'));
    fabLabel.appendChild(el('b', null, 'Chiedi a Diego'));
    var fabSr = el('span', 'sr-only', 'Apri la chat con Diego, l\'assistente virtuale (intelligenza artificiale) di Marco');
    fab.appendChild(fabRing);
    fab.appendChild(fabCore);
    fab.appendChild(fabLabel);
    fab.appendChild(fabSr);

    // Fumetto di invito (una volta per scheda)
    var teaser = el('button', 'fla-teaser');
    teaser.type = 'button';
    teaser.appendChild(el('b', null, 'Hai una domanda su prezzi o prodotti?'));
    teaser.appendChild(el('span', null, 'Sono Diego, l\'assistente IA di Marco: ti rispondo subito, poi se vuoi ti passo a lui.'));

    // Pannello
    var panel = el('section', 'fla-panel');
    panel.id = 'fla-panel';
    panel.setAttribute('role', 'dialog');
    panel.setAttribute('aria-modal', 'false');
    panel.setAttribute('aria-labelledby', 'fla-title');
    panel.hidden = true;
    panel.tabIndex = -1;

    var head = el('header', 'fla-head');
    var aurora = el('span', 'fla-aurora');
    aurora.setAttribute('aria-hidden', 'true');
    aurora.appendChild(el('span', 'fla-blob fla-blob--a'));
    aurora.appendChild(el('span', 'fla-blob fla-blob--b'));
    var avatar = el('span', 'fla-avatar');
    avatar.setAttribute('aria-hidden', 'true');
    avatar.appendChild(el('span', 'fla-avatar-ring'));
    var avatarCore = el('span', 'fla-avatar-core');
    avatarCore.appendChild(mark());
    avatar.appendChild(avatarCore);
    avatar.appendChild(el('span', 'fla-online'));
    var titles = el('div', 'fla-titles');
    var title = el('h2', 'fla-title', 'Diego');
    title.id = 'fla-title';
    var sub = el('p', 'fla-sub');
    sub.appendChild(document.createTextNode(DEMO ? 'Anteprima con risposte di esempio' : 'Assistente IA, risponde subito'));
    titles.appendChild(el('p', 'fla-eyebrow', 'Assistente di Marco'));
    titles.appendChild(title);
    titles.appendChild(sub);
    var waTop = el('a', 'fla-wa-top', 'WhatsApp');
    waTop.href = waLink('Ciao Marco, ');
    waTop.target = '_blank';
    waTop.rel = 'noopener';
    waTop.setAttribute('aria-label', 'Scrivi a Marco su WhatsApp (si apre in una nuova scheda)');
    var close = el('button', 'fla-close');
    close.type = 'button';
    close.setAttribute('aria-label', 'Chiudi la chat');
    close.appendChild(svg(['M6.4 5 5 6.4 10.6 12 5 17.6 6.4 19l5.6-5.6 5.6 5.6 1.4-1.4-5.6-5.6L19 6.4 17.6 5 12 10.6z']));
    head.appendChild(aurora);
    head.appendChild(avatar);
    head.appendChild(titles);
    head.appendChild(waTop);
    head.appendChild(close);

    var log = el('div', 'fla-log');
    log.setAttribute('role', 'log');
    log.setAttribute('aria-live', 'polite');
    log.setAttribute('aria-relevant', 'additions');
    log.tabIndex = 0;

    var chips = el('div', 'fla-chips');
    chips.setAttribute('aria-label', 'Domande frequenti');
    CHIPS.forEach(function (q) {
      var b = el('button', 'fla-chip', q);
      b.style.setProperty('--i', String(CHIPS.indexOf(q)));
      b.type = 'button';
      b.addEventListener('click', function () { send(q); });
      chips.appendChild(b);
    });

    var form = el('form', 'fla-form');
    form.setAttribute('novalidate', '');
    var label = el('label', 'sr-only', 'Scrivi la tua domanda');
    label.setAttribute('for', 'fla-input');
    var input = el('textarea', 'fla-input');
    input.id = 'fla-input';
    input.rows = 1;
    input.maxLength = 600;
    input.placeholder = 'Scrivi la tua domanda...';
    input.setAttribute('enterkeyhint', 'send');
    var sendBtn = el('button', 'fla-send');
    sendBtn.type = 'submit';
    sendBtn.setAttribute('aria-label', 'Invia');
    sendBtn.appendChild(svg(['M3.4 20.4 21 12 3.4 3.6 3.3 10l12.6 2-12.6 2z']));
    form.appendChild(label);
    form.appendChild(input);
    form.appendChild(sendBtn);

    var note = el('p', 'fla-note');
    note.appendChild(document.createTextNode('Risposte generate dall\'intelligenza artificiale: prezzi e tempi definitivi li conferma Marco. '));
    var pl = el('a', null, 'Privacy');
    pl.href = privacyHref() + '#assistente';
    note.appendChild(pl);

    panel.appendChild(head);
    panel.appendChild(log);
    panel.appendChild(chips);
    panel.appendChild(form);
    panel.appendChild(note);

    root.appendChild(panel);
    root.appendChild(teaser);
    root.appendChild(fab);
    document.body.appendChild(root);
    document.body.classList.add('has-assistant');

    els = { root: root, fab: fab, panel: panel, log: log, chips: chips, form: form, input: input, send: sendBtn, teaser: teaser };

    fab.addEventListener('click', function () { toggle(); });
    teaser.addEventListener('click', function () { hideTeaser(); toggle(true); });
    close.addEventListener('click', function () { toggle(false); });
    form.addEventListener('submit', function (e) { e.preventDefault(); send(input.value); });
    input.addEventListener('keydown', function (e) {
      if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); send(input.value); }
    });
    input.addEventListener('input', autosize);
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && state.open) { toggle(false); }
    });
  }

  function autosize() {
    var i = els.input;
    i.style.setProperty('height', 'auto');
    i.style.setProperty('height', Math.min(i.scrollHeight, 120) + 'px');
  }

  // ---------- messaggi ----------
  function bubble(role, text, opts) {
    opts = opts || {};
    var row = el('div', 'fla-msg fla-msg--' + role);
    if (role === 'assistant') row.appendChild(miniAvatar());
    var b = el('div', 'fla-bubble');
    if (role === 'assistant') renderText(b, text);
    else b.textContent = text;
    row.appendChild(b);
    if (opts.whatsapp) row.appendChild(waCard(opts.whatsapp));
    if (opts.animate && !reduceMotion) row.classList.add('is-new');
    els.log.appendChild(row);
    scrollDown();
    return row;
  }

  function miniAvatar() {
    var m = el('span', 'fla-mini');
    m.setAttribute('aria-hidden', 'true');
    m.appendChild(mark());
    return m;
  }

  function waCard(text) {
    var card = el('div', 'fla-wa');
    card.appendChild(el('p', 'fla-wa-label', 'Messaggio pronto per Marco'));
    card.appendChild(el('p', 'fla-wa-text', text));
    var a = el('a', 'fla-wa-btn');
    a.href = waLink(text);
    a.target = '_blank';
    a.rel = 'noopener';
    a.appendChild(svg(['M12 2a10 10 0 0 0-8.6 15.1L2 22l5-1.3A10 10 0 1 0 12 2Zm0 18.2a8.2 8.2 0 0 1-4.2-1.2l-.3-.2-3 .8.8-2.9-.2-.3A8.2 8.2 0 1 1 12 20.2Zm4.5-6.1c-.2-.1-1.5-.7-1.7-.8-.2-.1-.4-.1-.6.1l-.8 1c-.1.2-.3.2-.5.1a6.7 6.7 0 0 1-3.3-2.9c-.3-.4.2-.4.7-1.3.1-.2 0-.3 0-.4l-.8-1.8c-.2-.5-.4-.4-.6-.4h-.5a1 1 0 0 0-.7.3 3 3 0 0 0-.9 2.2 5.2 5.2 0 0 0 1.1 2.8 11.9 11.9 0 0 0 4.6 4c1.7.7 2.4.8 3.2.7.5-.1 1.5-.6 1.8-1.2.2-.6.2-1.1.1-1.2l-.5-.2Z']));
    a.appendChild(document.createTextNode('Continua su WhatsApp'));
    a.appendChild(el('span', 'sr-only', ' (si apre in una nuova scheda)'));
    card.appendChild(a);
    return card;
  }

  function typing(on) {
    if (on) {
      var row = el('div', 'fla-msg fla-msg--assistant fla-typing');
      row.appendChild(miniAvatar());
      var b = el('div', 'fla-bubble');
      b.setAttribute('aria-label', 'Diego sta scrivendo');
      for (var i = 0; i < 3; i++) b.appendChild(el('span', 'fla-typing-dot'));
      row.appendChild(b);
      els.log.appendChild(row);
      els.typing = row;
      scrollDown();
    } else if (els.typing) {
      els.typing.remove();
      els.typing = null;
    }
  }

  function scrollDown() {
    els.log.scrollTop = els.log.scrollHeight;
  }

  function renderAll() {
    els.log.textContent = '';
    bubble('assistant', GREETING);
    state.messages.forEach(function (m) {
      bubble(m.role, m.content, { whatsapp: m.whatsapp });
    });
    els.chips.hidden = state.messages.length > 0;
  }

  function setBusy(b) {
    state.busy = b;
    els.send.disabled = b;
    els.root.classList.toggle('is-busy', b);
  }

  var ERRORS = {
    ip: 'Hai fatto tante domande in poco tempo. Per continuare scrivi direttamente a Marco: ti risponde lui.',
    day: 'Oggi Diego ha già risposto a tantissime domande. Scrivi direttamente a Marco: ti risponde lui.',
    generic: 'Non riesco a rispondere in questo momento. Scrivi direttamente a Marco su WhatsApp: ti risponde lui.'
  };

  function lastUserText() {
    for (var i = state.messages.length - 1; i >= 0; i--) if (state.messages[i].role === 'user') return state.messages[i].content;
    return '';
  }

  function send(raw) {
    var text = String(raw || '').trim();
    if (!text || state.busy) return;
    els.input.value = '';
    autosize();
    els.chips.hidden = true;
    state.messages.push({ role: 'user', content: text.slice(0, 600) });
    save();
    bubble('user', text, { animate: true });
    setBusy(true);
    typing(true);

    var payload = { messages: state.messages.map(function (m) { return { role: m.role, content: m.content }; }) };
    ask(payload).then(function (data) {
      typing(false);
      var msg = { role: 'assistant', content: data.reply, whatsapp: data.whatsapp || null };
      state.messages.push(msg);
      save();
      bubble('assistant', msg.content, { whatsapp: msg.whatsapp, animate: true });
    }).catch(function (err) {
      typing(false);
      var key = err && ERRORS[err.code] ? err.code : 'generic';
      // L'errore non entra nella conversazione inviata al server.
      bubble('assistant', ERRORS[key], { whatsapp: 'Ciao Marco, ' + lastUserText(), animate: true });
    }).then(function () {
      setBusy(false);
      if (state.open && !matchMedia('(pointer: coarse)').matches) els.input.focus();
    });
  }

  function ask(payload) {
    if (DEMO) return window.FLAssistenteDemo(payload);
    var ctrl = 'AbortController' in window ? new AbortController() : null;
    var timer = setTimeout(function () { if (ctrl) ctrl.abort(); }, 25000);
    return fetch(ENDPOINT, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
      signal: ctrl ? ctrl.signal : undefined,
      credentials: 'omit'
    }).then(function (res) {
      clearTimeout(timer);
      return res.json().catch(function () { return {}; }).then(function (data) {
        if (!res.ok || !data || typeof data.reply !== 'string') {
          var e = new Error('assistente'); e.code = data && data.error; throw e;
        }
        return data;
      });
    }, function (e) { clearTimeout(timer); throw e; });
  }

  // ---------- apertura e chiusura ----------
  function toggle(force) {
    var open = typeof force === 'boolean' ? force : !state.open;
    if (open === state.open) return;
    state.open = open;
    hideTeaser();
    els.fab.setAttribute('aria-expanded', String(open));
    els.root.setAttribute('data-open', String(open));
    document.body.classList.toggle('fla-open', open);
    if (open) {
      els.panel.hidden = false;
      // il frame dopo, per far partire la transizione
      requestAnimationFrame(function () { els.panel.classList.add('is-open'); });
      scrollDown();
      if (!matchMedia('(pointer: coarse)').matches) els.input.focus();
      else els.panel.focus();
    } else {
      els.panel.classList.remove('is-open');
      var done = function () { if (!state.open) els.panel.hidden = true; };
      if (reduceMotion) done(); else setTimeout(done, 260);
      els.fab.focus();
    }
  }

  function hideTeaser() {
    if (els.teaser) els.teaser.classList.remove('is-on');
    try { sessionStorage.setItem(STORE + '_teaser', '1'); } catch (e) {}
  }

  function scheduleTeaser() {
    var seen = false;
    try { seen = !!sessionStorage.getItem(STORE + '_teaser'); } catch (e) {}
    if (seen || state.messages.length) return;
    setTimeout(function () {
      if (state.open) return;
      els.teaser.classList.add('is-on');
      setTimeout(function () { els.teaser.classList.remove('is-on'); }, 9000);
    }, 7000);
  }

  // Quando il footer è visibile il fumetto di invito si toglie di mezzo
  function watchFooter() {
    var footer = document.querySelector('.site-footer');
    if (!footer || !('IntersectionObserver' in window)) return;
    new IntersectionObserver(function (entries) {
      els.root.classList.toggle('is-at-footer', entries[0].isIntersecting);
    }).observe(footer);
  }

  ready(function () {
    load();
    build();
    watchFooter();
    renderAll();
    scheduleTeaser();
  });
})();
