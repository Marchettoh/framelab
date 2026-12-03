// FRAME LAB — main.js (v2)
// Ogni funzione è un miglioramento progressivo: senza JS il sito resta completo e leggibile.
(function () {
  'use strict';

  var root = document.documentElement;
  root.classList.add('js');

  var reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  function ready(fn) {
    if (document.readyState !== 'loading') fn();
    else document.addEventListener('DOMContentLoaded', fn);
  }

  ready(function () {
    initHeader();
    initMenu();
    prepareMotion();
    initReveal();
    initHeroMotion();
    initShowcase();
    initQuote();
    initActiveNav();
    initCarousel();
    initForm();
    initSpotlight();
    initTimeline();
    initCounters();
    initToTop();
    initNotice();
    initPrices();
    initBilling();
    initCalculator();
    var y = document.querySelectorAll('[data-year]');
    for (var i = 0; i < y.length; i++) y[i].textContent = String(new Date().getFullYear());
  });

  // Header: sfondo pieno dopo il primo scroll, barra di avanzamento,
  // si nasconde scendendo e ricompare risalendo (mai con il focus dentro o il menu aperto)
  function initHeader() {
    var header = document.getElementById('header');
    if (!header) return;
    var bar = document.createElement('span');
    bar.className = 'scroll-progress';
    bar.setAttribute('aria-hidden', 'true');
    header.appendChild(bar);
    var lastY = window.scrollY;
    var raf = 0;
    function update() {
      raf = 0;
      var y = window.scrollY;
      var max = document.documentElement.scrollHeight - window.innerHeight;
      header.classList.toggle('is-solid', y > 24);
      bar.style.setProperty('--sp', max > 0 ? Math.min(1, y / max).toFixed(4) : 0);
      if (!reduceMotion) {
        var busy = header.contains(document.activeElement) || document.body.classList.contains('menu-open');
        if (busy || y < 240 || y < lastY - 4) header.classList.remove('is-hidden');
        else if (y > lastY + 4) header.classList.add('is-hidden');
      }
      if (Math.abs(y - lastY) > 4) lastY = y;
    }
    window.addEventListener('scroll', function () { if (!raf) raf = requestAnimationFrame(update); }, { passive: true });
    header.addEventListener('focusin', function () { header.classList.remove('is-hidden'); });
    update();
  }

  // Prepara gli elementi animati prima che parta l'osservatore dei reveal
  function prepareMotion() {
    if (reduceMotion) return;
    // Titoli: ogni parola in un contenitore che la nasconde, poi sale
    var titles = document.querySelectorAll('.hero-title, .product-title, .section-title, .contact-title, .policy-hero h1, .cta-band h2, .notfound h1');
    for (var i = 0; i < titles.length; i++) splitWords(titles[i]);
    // Sequenza d'ingresso degli elementi della hero
    var seqs = document.querySelectorAll('.hero-content, .product-hero-grid > div:first-child');
    for (var s = 0; s < seqs.length; s++) {
      seqs[s].classList.add('hero-seq');
      var kids = seqs[s].children;
      for (var k = 0; k < kids.length; k++) kids[k].style.setProperty('--si', k);
    }
    // Schede del carosello: entrano da destra a cascata
    var cards = document.querySelectorAll('.carousel-track > li');
    for (var c = 0; c < cards.length; c++) cards[c].setAttribute('data-reveal', '');
  }

  function splitWords(el) {
    var n = 0;
    (function walk(node) {
      var children = Array.prototype.slice.call(node.childNodes);
      children.forEach(function (child) {
        if (child.nodeType === 3) {
          var parts = child.textContent.split(/(\s+)/);
          var frag = document.createDocumentFragment();
          parts.forEach(function (part) {
            if (!part) return;
            if (/^\s+$/.test(part)) { frag.appendChild(document.createTextNode(part)); return; }
            var w = document.createElement('span');
            w.className = 'w';
            var inner = document.createElement('span');
            inner.className = 'w-in';
            inner.textContent = part;
            inner.style.setProperty('--wi', Math.min(n++, 14));
            w.appendChild(inner);
            frag.appendChild(w);
          });
          node.replaceChild(frag, child);
        } else if (child.nodeType === 1 && child.tagName !== 'BR') {
          walk(child);
        }
      });
    })(el);
    el.classList.add('words');
    if (!el.hasAttribute('data-reveal')) el.setAttribute('data-reveal', '');
  }

  // Hero: parallasse del marchio con lo scroll e, col mouse, verso il puntatore
  function initHeroMotion() {
    if (reduceMotion) return;
    var hero = document.querySelector('.hero');
    if (!hero) return;
    var raf = 0;
    function onScroll() {
      raf = 0;
      var y = window.scrollY;
      if (y > hero.offsetHeight * 1.2) return;
      hero.style.setProperty('--hy', y.toFixed(1));
    }
    window.addEventListener('scroll', function () { if (!raf) raf = requestAnimationFrame(onScroll); }, { passive: true });
    if (window.matchMedia('(hover: hover) and (pointer: fine)').matches) {
      hero.addEventListener('pointermove', function (e) {
        var r = hero.getBoundingClientRect();
        hero.style.setProperty('--mx', ((e.clientX - r.left) / r.width - 0.5).toFixed(3));
        hero.style.setProperty('--my', ((e.clientY - r.top) / r.height - 0.5).toFixed(3));
      });
      hero.addEventListener('pointerleave', function () {
        hero.style.setProperty('--mx', 0);
        hero.style.setProperty('--my', 0);
      });
    }
  }

  // Vetrina prodotto: la pagina scorre dentro il browser mentre scorri la hero,
  // con un breve "assaggio" iniziale; inclinazione 3D che segue il mouse.
  // Senza JS o con movimento ridotto la schermata resta scorribile a mano.
  function initShowcase() {
    var figs = document.querySelectorAll('[data-showcase]');
    if (!figs.length || reduceMotion) return;
    var fine = window.matchMedia('(hover: hover) and (pointer: fine)').matches;
    Array.prototype.forEach.call(figs, function (fig) {
      var stage = fig.querySelector('.showcase-stage');
      var screen = fig.querySelector('.showcase-screen');
      var img = fig.querySelector('.showcase-page');

      if (fine && stage) {
        fig.addEventListener('pointermove', function (e) {
          var r = fig.getBoundingClientRect();
          var x = (e.clientX - r.left) / r.width - 0.5;
          var y = (e.clientY - r.top) / r.height - 0.5;
          stage.style.setProperty('--ry', (-8 + x * 10).toFixed(2) + 'deg');
          stage.style.setProperty('--rx', (3 - y * 7).toFixed(2) + 'deg');
        });
        fig.addEventListener('pointerleave', function () {
          stage.style.removeProperty('--ry');
          stage.style.removeProperty('--rx');
        });
      }

      if (!img || !screen) return;
      fig.classList.add('js-pan');
      screen.removeAttribute('tabindex');
      screen.removeAttribute('role');
      screen.removeAttribute('aria-label');

      var travel = 0, current = 0, target = 0, teaser = null, scrolled = false, raf = 0;
      function measure() { travel = Math.max(0, img.offsetHeight - screen.clientHeight); fromScroll(); }
      function fromScroll() {
        if (teaser !== null) return;
        var r = fig.getBoundingClientRect();
        var end = r.bottom + window.scrollY - window.innerHeight * 0.15;
        var p = Math.min(1, Math.max(0, window.scrollY / Math.max(1, end)));
        target = p * travel;
        loop();
      }
      function loop() {
        if (raf) return;
        raf = requestAnimationFrame(function step() {
          current += (target - current) * 0.1;
          if (Math.abs(target - current) < 0.5) current = target;
          img.style.setProperty('--pan', current.toFixed(1));
          raf = current === target ? 0 : requestAnimationFrame(step);
        });
      }
      window.addEventListener('scroll', function () {
        scrolled = true;
        if (teaser !== null) { clearTimeout(teaser); teaser = null; }
        fromScroll();
      }, { passive: true });
      window.addEventListener('resize', measure);
      if (img.complete) measure(); else img.addEventListener('load', measure);

      // Assaggio: se nessuno scorre, la pagina scende un poco e risale
      setTimeout(function () {
        if (scrolled || !travel) return;
        teaser = setTimeout(function () { teaser = null; fromScroll(); }, 1600);
        target = Math.min(travel, screen.clientHeight * 0.9);
        loop();
      }, 1500);
    });
  }

  // Citazione dello studio: le parole si accendono mentre attraversa lo schermo
  function initQuote() {
    var q = document.querySelector('.studio-quote');
    if (!q || reduceMotion) return;
    var words = q.textContent.trim().split(/\s+/);
    q.textContent = '';
    var spans = words.map(function (w, i) {
      var s = document.createElement('span');
      s.className = 'qw';
      s.textContent = w;
      q.appendChild(s);
      if (i < words.length - 1) q.appendChild(document.createTextNode(' '));
      return s;
    });
    q.classList.add('quote-lit');
    var raf = 0;
    function update() {
      raf = 0;
      var r = q.getBoundingClientRect();
      var vh = window.innerHeight;
      var p = (vh * 0.9 - r.top) / (vh * 0.5);
      var lit = Math.round(Math.min(1, Math.max(0, p)) * spans.length);
      for (var i = 0; i < spans.length; i++) spans[i].classList.toggle('lit', i < lit);
    }
    window.addEventListener('scroll', function () { if (!raf) raf = requestAnimationFrame(update); }, { passive: true });
    update();
  }

  // Menu mobile: Esc per chiudere, focus gestito, resto della pagina inerte
  function initMenu() {
    var toggle = document.getElementById('navToggle');
    var menu = document.getElementById('mobileMenu');
    if (!toggle || !menu) return;
    var label = toggle.querySelector('.sr-only');
    function others() { return [document.getElementById('main'), document.querySelector('.site-footer'), document.querySelector('.wa-fab'), document.querySelector('.to-top'), document.querySelector('.notice-bar')].filter(Boolean); }
    var items = menu.querySelectorAll('.mobile-menu-list li');
    for (var i = 0; i < items.length; i++) items[i].style.setProperty('--i', i);

    menu.inert = true;

    function setOpen(open, returnFocus) {
      toggle.setAttribute('aria-expanded', String(open));
      if (label) label.textContent = open ? 'Chiudi menu' : 'Menu';
      menu.classList.toggle('is-open', open);
      menu.inert = !open;
      document.body.classList.toggle('menu-open', open);
      others().forEach(function (el) { el.inert = open; });
      if (open) {
        var first = menu.querySelector('a');
        if (first) first.focus({ preventScroll: true });
      } else if (returnFocus) {
        toggle.focus();
      }
    }

    toggle.addEventListener('click', function () {
      setOpen(toggle.getAttribute('aria-expanded') !== 'true', true);
    });
    menu.addEventListener('click', function (e) {
      if (e.target.closest('a')) setOpen(false, false);
    });
    document.addEventListener('keydown', function (e) {
      if (e.key === 'Escape' && toggle.getAttribute('aria-expanded') === 'true') setOpen(false, true);
    });
    // Se si torna a schermo largo con il menu aperto, lo chiudo
    window.matchMedia('(min-width: 901px)').addEventListener('change', function (mq) {
      if (mq.matches) setOpen(false, false);
    });
  }

  // Ingressi progressivi, una sola volta per elemento
  function initReveal() {
    var els = document.querySelectorAll('[data-reveal]');
    if (!els.length) return;
    if (reduceMotion || !('IntersectionObserver' in window)) {
      for (var i = 0; i < els.length; i++) els[i].classList.add('is-in');
      return;
    }
    // Ritardo a cascata tra fratelli
    for (var j = 0; j < els.length; j++) {
      var el = els[j];
      var sibs = el.parentElement.querySelectorAll(':scope > [data-reveal]');
      var idx = Array.prototype.indexOf.call(sibs, el);
      if (idx > 0) el.style.setProperty('--i', Math.min(idx, 5));
    }
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (entry.isIntersecting) {
          entry.target.classList.add('is-in');
          io.unobserve(entry.target);
        }
      });
    }, { rootMargin: '0px 0px -8% 0px', threshold: 0.08 });
    for (var k = 0; k < els.length; k++) io.observe(els[k]);
  }

  // Voce di menu attiva in base alla sezione visibile
  function initActiveNav() {
    var links = document.querySelectorAll('.nav-list a[href^="#"]');
    if (!links.length || !('IntersectionObserver' in window)) return;
    var map = {};
    links.forEach(function (a) {
      var s = document.querySelector(a.getAttribute('href'));
      if (s) map[s.id] = a;
    });
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        var a = map[entry.target.id];
        if (!a) return;
        if (entry.isIntersecting) {
          links.forEach(function (l) { l.classList.remove('is-active'); l.removeAttribute('aria-current'); });
          a.classList.add('is-active');
          a.setAttribute('aria-current', 'true');
        } else if (a.classList.contains('is-active')) {
          a.classList.remove('is-active');
          a.removeAttribute('aria-current');
        }
      });
    }, { rootMargin: '-45% 0px -50% 0px' });
    Object.keys(map).forEach(function (id) { io.observe(document.getElementById(id)); });
  }

  // Carosello: lo scorrimento è nativo (scroll-snap); qui solo frecce, contatore e barra di avanzamento
  function initCarousel() {
    var track = document.getElementById('workTrack');
    if (!track) return;
    var controls = document.querySelector('[data-carousel-controls="work"]');
    var cards = track.children;
    var prev = controls && controls.querySelector('[data-dir="-1"]');
    var next = controls && controls.querySelector('[data-dir="1"]');
    var cur = controls && controls.querySelector('[data-carousel-current]');
    var tot = controls && controls.querySelector('[data-carousel-total]');
    var bar = track.parentElement.querySelector('.carousel-progress span');
    var pad = function (n) { return (n < 10 ? '0' : '') + n; };
    if (tot) tot.textContent = pad(cards.length);

    function step() {
      if (cards.length < 2) return track.clientWidth;
      return cards[1].offsetLeft - cards[0].offsetLeft;
    }
    function update() {
      var max = track.scrollWidth - track.clientWidth;
      var x = track.scrollLeft;
      if (prev) prev.disabled = x <= 2;
      if (next) next.disabled = x >= max - 2;
      var idx = Math.min(cards.length - 1, Math.round(x / step()));
      if (x >= max - 2) idx = cards.length - 1;
      if (cur) cur.textContent = pad(idx + 1);
      if (bar) {
        var visible = track.clientWidth / track.scrollWidth;
        var p = max > 0 ? visible + (1 - visible) * (x / max) : 1;
        bar.style.setProperty('--p', p.toFixed(3));
      }
    }
    function go(dir) {
      track.scrollBy({ left: dir * step(), behavior: reduceMotion ? 'auto' : 'smooth' });
    }
    if (prev) prev.addEventListener('click', function () { go(-1); });
    if (next) next.addEventListener('click', function () { go(1); });
    var raf = 0;
    track.addEventListener('scroll', function () {
      if (raf) return;
      raf = requestAnimationFrame(function () { raf = 0; update(); });
    }, { passive: true });
    window.addEventListener('resize', update);
    update();

    // Trascinamento col mouse (touch e trackpad usano già lo scroll nativo)
    var dragX = 0, dragLeft = 0, moved = 0, dragging = false;
    track.addEventListener('pointerdown', function (e) {
      if (e.pointerType !== 'mouse' || e.button !== 0) return;
      dragging = true; moved = 0;
      dragX = e.clientX; dragLeft = track.scrollLeft;
    });
    window.addEventListener('pointermove', function (e) {
      if (!dragging) return;
      var dx = e.clientX - dragX;
      if (!moved && Math.abs(dx) < 6) return;
      if (!moved) track.classList.add('is-dragging');
      moved = Math.abs(dx);
      track.scrollLeft = dragLeft - dx;
    });
    window.addEventListener('pointerup', function () {
      if (!dragging) return;
      dragging = false;
      if (!moved) return;
      // Riaggancio dolce alla scheda più vicina
      var s = step();
      var to = Math.round(track.scrollLeft / s) * s;
      track.classList.remove('is-dragging');
      track.scrollTo({ left: to, behavior: reduceMotion ? 'auto' : 'smooth' });
    });
    track.addEventListener('click', function (e) { if (moved > 6) { e.preventDefault(); e.stopPropagation(); moved = 0; } }, true);
    track.addEventListener('dragstart', function (e) { e.preventDefault(); });
  }

  // Form contatti: validazione con messaggi chiari, stato di invio, conferma dopo il ritorno da FormSubmit
  function initForm() {
    var form = document.getElementById('contactForm');
    if (!form) return;

    if (new URLSearchParams(location.search).has('inviato')) {
      var ok = document.createElement('div');
      ok.className = 'form-success';
      ok.setAttribute('role', 'status');
      ok.tabIndex = -1;
      ok.innerHTML = '<h3>Messaggio inviato</h3><p>Grazie, abbiamo ricevuto la tua richiesta. Ti risponderemo all\'indirizzo email che hai indicato.</p>';
      form.replaceWith(ok);
      ok.focus({ preventScroll: true });
      return;
    }

    form.noValidate = true;
    var messages = {
      nome: 'Scrivi il tuo nome.',
      email: { valueMissing: 'Scrivi la tua email.', typeMismatch: 'Controlla l\'email: sembra incompleta (es. nome@azienda.it).' },
      messaggio: 'Raccontaci in breve di cosa hai bisogno.'
    };

    function check(input) {
      var field = input.closest('.field');
      var err = field && field.querySelector('.field-error');
      if (!field || !err) return true;
      var v = input.validity;
      var msg = '';
      if (!v.valid) {
        var m = messages[input.name];
        msg = typeof m === 'string' ? m : (v.valueMissing ? m.valueMissing : m.typeMismatch);
      }
      if (msg) {
        field.setAttribute('data-invalid', '');
        input.setAttribute('aria-invalid', 'true');
      } else {
        field.removeAttribute('data-invalid');
        input.removeAttribute('aria-invalid');
      }
      err.textContent = msg;
      return !msg;
    }

    var inputs = form.querySelectorAll('.field input, .field textarea');
    inputs.forEach(function (input) {
      input.addEventListener('blur', function () { if (input.value) check(input); });
      input.addEventListener('input', function () {
        if (input.closest('.field').hasAttribute('data-invalid')) check(input);
      });
    });

    form.addEventListener('submit', function (e) {
      var firstBad = null;
      inputs.forEach(function (input) { if (!check(input) && !firstBad) firstBad = input; });
      if (firstBad) {
        e.preventDefault();
        firstBad.focus();
        return;
      }
      var btn = form.querySelector('button[type="submit"]');
      if (btn) {
        btn.setAttribute('aria-disabled', 'true');
        btn.textContent = 'Invio in corso…';
      }
      // Evita doppi invii
      form.addEventListener('submit', function (ev) { ev.preventDefault(); }, { once: true });
    });
  }

  // Card con luce che segue il puntatore (solo mouse/trackpad)
  function initSpotlight() {
    if (reduceMotion || !window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;
    var cards = document.querySelectorAll('.spot');
    Array.prototype.forEach.call(cards, function (card) {
      card.addEventListener('pointermove', function (e) {
        var r = card.getBoundingClientRect();
        card.style.setProperty('--mx', (e.clientX - r.left).toFixed(0) + 'px');
        card.style.setProperty('--my', (e.clientY - r.top).toFixed(0) + 'px');
      });
    });
  }

  // Metodo: la linea si riempie scorrendo e i passaggi si accendono.
  // Senza JS la linea resta piena e i passaggi accesi.
  function initTimeline() {
    var tl = document.getElementById('timeline');
    if (!tl) return;
    var steps = tl.querySelectorAll('.tl-step');
    if (reduceMotion) {
      tl.style.setProperty('--p', 1);
      for (var s = 0; s < steps.length; s++) steps[s].classList.add('lit');
      return;
    }
    tl.classList.add('tl-live');
    var raf = 0;
    function update() {
      raf = 0;
      var r = tl.getBoundingClientRect();
      var vh = window.innerHeight;
      var p = Math.min(1, Math.max(0, (vh * 0.8 - r.top) / (r.height + vh * 0.25)));
      tl.style.setProperty('--p', p.toFixed(3));
      for (var i = 0; i < steps.length; i++) {
        steps[i].classList.toggle('lit', p >= (i / steps.length) + 0.02 || p >= 0.999);
      }
    }
    window.addEventListener('scroll', function () { if (!raf) raf = requestAnimationFrame(update); }, { passive: true });
    window.addEventListener('resize', update);
    update();
  }

  // Numeri che contano fino al valore reale scritto nell'HTML
  function initCounters() {
    var els = document.querySelectorAll('[data-count]');
    if (!els.length || reduceMotion || !('IntersectionObserver' in window)) return;
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        io.unobserve(entry.target);
        var el = entry.target;
        var to = parseInt(el.getAttribute('data-count'), 10) || 0;
        var t0 = performance.now();
        var dur = 1200;
        el.textContent = '0';
        (function tick(now) {
          var k = Math.min(1, (now - t0) / dur);
          el.textContent = String(Math.round(to * (1 - Math.pow(1 - k, 3))));
          if (k < 1) requestAnimationFrame(tick);
        })(t0);
      });
    }, { threshold: 0.6 });
    for (var i = 0; i < els.length; i++) io.observe(els[i]);
  }

  // Pulsante "torna su"
  function initToTop() {
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.className = 'to-top';
    btn.setAttribute('aria-label', 'Torna su');
    btn.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 19V5M5 12l7-7 7 7" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"/></svg>';
    document.body.appendChild(btn);
    var raf = 0;
    function update() { raf = 0; btn.classList.toggle('is-on', window.scrollY > window.innerHeight * 0.9); }
    window.addEventListener('scroll', function () { if (!raf) raf = requestAnimationFrame(update); }, { passive: true });
    btn.addEventListener('click', function () {
      window.scrollTo({ top: 0, behavior: reduceMotion ? 'auto' : 'smooth' });
      var target = document.getElementById('main');
      if (target) target.focus({ preventScroll: true });
    });
    update();
  }

  // Banner informativo: solo cookie/storage tecnici, nessun consenso da raccogliere.
  // Si può riaprire dal footer ("Preferenze cookie").
  function initNotice() {
    var KEY = 'fl_notice_seen';
    var policyLink = document.querySelector('.site-footer a[href$="cookie-policy.html"]');
    var href = policyLink ? policyLink.getAttribute('href') : (/\/prodotti\//.test(location.pathname) ? '../' : '') + 'cookie-policy.html';
    var bar = null;

    function setOffset() {
      root.style.setProperty('--notice-h', bar ? (bar.offsetHeight + 16) + 'px' : '0px');
      document.body.classList.toggle('notice-open', !!bar);
    }
    function close() {
      try { localStorage.setItem(KEY, '1'); } catch (e) { /* storage non disponibile */ }
      if (!bar) return;
      var b = bar;
      bar = null;
      setOffset();
      if (reduceMotion) { b.remove(); return; }
      b.classList.add('is-leaving');
      setTimeout(function () { b.remove(); }, 260);
    }
    function open(focus) {
      if (bar) { if (focus) bar.querySelector('button').focus(); return; }
      bar = document.createElement('div');
      bar.className = 'notice-bar on-dark';
      bar.setAttribute('role', 'region');
      bar.setAttribute('aria-label', 'Informativa cookie');
      bar.innerHTML = '<p class="notice-title"><span class="notice-dot" aria-hidden="true"></span>Solo cookie tecnici</p>' +
        '<p>Questo sito usa solo strumenti tecnici necessari al funzionamento: nessun tracciamento e nessuna profilazione. <a href="' + href + '">Cookie policy</a></p>' +
        '<button type="button" class="btn btn-sm">Ho capito</button>';
      document.body.appendChild(bar);
      bar.querySelector('button').addEventListener('click', close);
      setOffset();
      if (focus) bar.querySelector('button').focus();
    }

    var openers = document.querySelectorAll('[data-cookie-open]');
    for (var i = 0; i < openers.length; i++) {
      openers[i].hidden = false;
      openers[i].addEventListener('click', function () { open(true); });
    }
    window.addEventListener('resize', function () { if (bar) setOffset(); });

    try {
      if (localStorage.getItem(KEY) || localStorage.getItem('fl_cookie_consent')) return;
    } catch (e) { return; }
    open(false);
  }

  // ---------- Prezzi ----------
  // Formato italiano: 1200 -> "1.200"
  function euro(n) {
    return String(Math.round(n)).replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  }

  // Le cifre dei pacchetti salgono fino al prezzo reale scritto nell'HTML
  function initPrices() {
    var els = document.querySelectorAll('[data-price]');
    if (!els.length || reduceMotion || !('IntersectionObserver' in window)) return;
    var io = new IntersectionObserver(function (entries) {
      entries.forEach(function (entry) {
        if (!entry.isIntersecting) return;
        io.unobserve(entry.target);
        var el = entry.target;
        var to = parseInt(el.getAttribute('data-price'), 10) || 0;
        var t0 = performance.now();
        var dur = 1400;
        (function tick(now) {
          var k = Math.min(1, (now - t0) / dur);
          el.textContent = euro(to * (1 - Math.pow(1 - k, 4)));
          if (k < 1) requestAnimationFrame(tick);
          else el.textContent = euro(to);
        })(t0);
      });
    }, { threshold: 0.6 });
    for (var i = 0; i < els.length; i++) io.observe(els[i]);
  }

  // Manutenzione: interruttore "al mese / all'anno" (senza JS resta il prezzo mensile)
  function initBilling() {
    var groups = document.querySelectorAll('[data-billing]');
    Array.prototype.forEach.call(groups, function (g) {
      var scope = g.closest('.pricing') || document;
      var btns = g.querySelectorAll('button[data-mode]');
      g.hidden = false;
      g.setAttribute('data-mode', 'month');
      Array.prototype.forEach.call(btns, function (b) {
        b.addEventListener('click', function () {
          var mode = b.getAttribute('data-mode');
          if (g.getAttribute('data-mode') === mode) return;
          g.setAttribute('data-mode', mode);
          Array.prototype.forEach.call(btns, function (o) { o.setAttribute('aria-pressed', String(o === b)); });
          var nums = scope.querySelectorAll('.care-num[data-per-month]');
          Array.prototype.forEach.call(nums, function (n) {
            n.textContent = euro(parseInt(n.getAttribute('data-per-' + mode), 10) || 0);
            var per = n.parentNode.querySelector('[data-per]');
            if (per) per.textContent = mode === 'year' ? '/anno' : '/mese';
            var save = n.closest('.care-head') && n.closest('.care-head').querySelector('[data-save]');
            if (save) save.hidden = mode !== 'year';
            if (!reduceMotion) {
              n.classList.remove('is-swap');
              void n.offsetWidth;
              n.classList.add('is-swap');
            }
          });
        });
      });
    });
  }

  // Calcolatore della pagina prezzi: senza JS la sezione resta nascosta
  function initCalculator() {
    var form = document.getElementById('calcForm');
    if (!form) return;
    var section = form.closest('[data-calc]');
    if (section) section.hidden = false;
    var out = {
      site: document.getElementById('calcSite'),
      extra: document.getElementById('calcExtra'),
      care: document.getElementById('calcCare'),
      total: document.getElementById('calcTotal'),
      month: document.getElementById('calcMonth'),
      wa: document.getElementById('calcWa'),
      mail: document.getElementById('calcMail'),
      land: document.getElementById('calcLand'),
      landRow: document.getElementById('calcLandRow'),
      landLabel: document.getElementById('calcLandLabel')
    };
    var PAGE = 120, COPY = 60, LANG = 0.3, MONTHS = 12, ADS_MIN = 3, YEAR_OFF = 0.1;

    function num(name, max) {
      var el = form.elements[name];
      var v = parseInt(el.value, 10);
      if (isNaN(v) || v < 0) v = 0;
      if (v > max) v = max;
      return v;
    }
    function checked(name) {
      var el = form.querySelector('input[name="' + name + '"]:checked');
      return el;
    }
    function update(animate) {
      var pk = checked('pacchetto');
      var cr = checked('manutenzione');
      var base = parseInt(pk.value, 10);
      var pages = num('pagine', 30), langs = num('lingue', 5), copy = num('testi', 40);
      var lg = checked('logo');
      var logo = lg ? parseInt(lg.value, 10) : 0;
      var extra = pages * PAGE + copy * COPY + Math.round(base * LANG * langs) + logo;
      var site = base + extra;
      var monthly = parseInt(cr.value, 10);
      var pay = checked('pagamento');
      var yearly = !!pay && pay.value === 'year';
      var care = yearly ? Math.round(monthly * MONTHS * (1 - YEAR_OFF)) : monthly * MONTHS;
      // Landing e annunci: avvio una tantum, annunci conteggiati per i 3 mesi minimi
      var ld = checked('landing');
      var landBase = ld ? parseInt(ld.value, 10) : 0;
      var ads = ld && ld.hasAttribute('data-ads') ? parseInt(ld.getAttribute('data-ads'), 10) : 0;
      var land = landBase + ads * ADS_MIN;
      if (out.landRow) {
        out.landRow.hidden = !land;
        out.landLabel.textContent = ads ? 'Landing + annunci, 3 mesi' : 'Landing page';
        out.land.textContent = euro(land) + ' €';
      }
      var total = site + care + land;
      out.site.textContent = (pk.hasAttribute('data-from') ? 'da ' : '') + euro(base) + ' €';
      out.extra.textContent = extra ? euro(extra) + ' €' : '0 €';
      out.care.textContent = euro(care) + ' €';
      out.total.textContent = euro(total);
      var from = pk.hasAttribute('data-from');
      var lbl = document.getElementById('calcTotalLabel');
      if (lbl) lbl.textContent = from ? 'Totale primo anno, a partire da' : 'Totale primo anno';
      out.month.textContent = (yearly ? 'Poi ' + euro(care) + ' € l\'anno di manutenzione ' + cr.getAttribute('data-name') + ', pagati in anticipo con lo sconto del 10%' : 'Poi ' + monthly + ' €/mese di manutenzione ' + cr.getAttribute('data-name')) +
        (ads ? ' e ' + ads + ' €/mese di annunci (minimo 3 mesi, budget Meta a parte).' : '.');
      if (animate && !reduceMotion) {
        out.total.classList.remove('is-swap');
        void out.total.offsetWidth;
        out.total.classList.add('is-swap');
      }
      var parts = ['pacchetto ' + pk.getAttribute('data-name') + ' (' + (pk.hasAttribute('data-from') ? 'da ' : '') + euro(base) + ' €)'];
      if (pages) parts.push(pages + (pages === 1 ? ' pagina in più' : ' pagine in più'));
      if (langs) parts.push(langs + (langs === 1 ? ' lingua aggiuntiva' : ' lingue aggiuntive'));
      if (copy) parts.push('testi scritti da voi per ' + copy + (copy === 1 ? ' pagina' : ' pagine'));
      if (logo) parts.push(lg.getAttribute('data-name'));
      parts.push('manutenzione ' + cr.getAttribute('data-name') + (yearly ? ' pagata l\'anno in anticipo (' + euro(care) + ' €/anno, sconto 10%)' : ' (' + monthly + ' €/mese)'));
      if (land) parts.push(ld.getAttribute('data-name'));
      var msg = 'Ciao Frame Lab, vorrei un preventivo per un sito: ' + parts.join(', ') +
        '. Stima dal vostro calcolatore: ' + (pk.hasAttribute('data-from') ? 'da ' : '') + euro(total) + ' € il primo anno (senza IVA, regime forfettario).';
      out.wa.href = 'https://wa.me/393755206422?text=' + encodeURIComponent(msg);
      out.mail.href = 'mailto:info@framelabweb.it?subject=' + encodeURIComponent('Preventivo sito web') + '&body=' + encodeURIComponent(msg);
    }

    form.addEventListener('change', function () { update(true); });
    form.addEventListener('input', function (e) { if (e.target.type === 'number') update(true); });
    form.addEventListener('submit', function (e) { e.preventDefault(); });
    var steps = form.querySelectorAll('[data-step]');
    Array.prototype.forEach.call(steps, function (b) {
      b.addEventListener('click', function () {
        var input = document.getElementById(b.getAttribute('data-target'));
        var max = parseInt(input.getAttribute('max'), 10);
        var v = (parseInt(input.value, 10) || 0) + parseInt(b.getAttribute('data-step'), 10);
        input.value = String(Math.max(0, Math.min(max, v)));
        update(true);
      });
    });
    update(false);
  }
})();
