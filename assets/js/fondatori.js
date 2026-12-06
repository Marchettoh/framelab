/* Promo clienti fondatori: il pass si inclina seguendo il puntatore.
   Solo mouse/trackpad, rispetta prefers-reduced-motion. Variabili via setProperty (CSP). */
(function () {
  'use strict';
  if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
  if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;
  var stage = document.querySelector('.fd-stage');
  var pass = document.getElementById('fd-pass');
  if (!stage || !pass) return;
  var raf = 0, ev = null;
  function apply() {
    raf = 0;
    var r = stage.getBoundingClientRect();
    var x = Math.min(1, Math.max(0, (ev.clientX - r.left) / r.width));
    var y = Math.min(1, Math.max(0, (ev.clientY - r.top) / r.height));
    pass.style.setProperty('--ry', ((x - .5) * 26).toFixed(2) + 'deg');
    pass.style.setProperty('--rx', ((.5 - y) * 20).toFixed(2) + 'deg');
    pass.style.setProperty('--px', (x * 100).toFixed(1) + '%');
    pass.style.setProperty('--py', (y * 100).toFixed(1) + '%');
  }
  stage.addEventListener('pointerenter', function () { stage.classList.add('is-hover'); pass.classList.add('is-live'); });
  stage.addEventListener('pointermove', function (e) { ev = e; if (!raf) raf = requestAnimationFrame(apply); });
  stage.addEventListener('pointerleave', function () {
    stage.classList.remove('is-hover'); pass.classList.remove('is-live');
    pass.style.setProperty('--rx', '0deg'); pass.style.setProperty('--ry', '0deg');
    pass.style.setProperty('--px', '50%'); pass.style.setProperty('--py', '30%');
  });
})();
