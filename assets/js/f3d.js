/* FRAME LAB - F del logo in 3D per la landing /inizia/
   WebGL puro, nessuna libreria. Il modello (assets/3d/f3d.bin, ~25 KB)
   e' la F della landing estrusa con smusso. Se WebGL o il file mancano,
   resta la F al neon in SVG. Con prefers-reduced-motion: immagine ferma. */
(function () {
  'use strict';
  var host = document.querySelector('[data-f3d]');
  if (!host || !window.WebGLRenderingContext || !window.fetch) return;

  var reduce = window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  var canvas = document.createElement('canvas');
  canvas.className = 'lp-f3d';
  canvas.setAttribute('aria-hidden', 'true');
  var gl = canvas.getContext('webgl', { alpha: true, antialias: true, premultipliedAlpha: true, powerPreference: 'low-power' });
  if (!gl) return;

  var VS = [
    'attribute vec4 aPos; attribute vec4 aNor;',
    'uniform mat4 uModel, uView, uProj; uniform float uScale, uMirror, uFloor;',
    'varying vec3 vN, vLN, vW; varying float vPart, vLy;',
    'void main(){',
    ' vec3 p = aPos.xyz * uScale; vPart = aPos.w; vLN = aNor.xyz / 127.0; vLy = p.y;',
    ' vec4 w = uModel * vec4(p, 1.0); vN = mat3(uModel[0].xyz, uModel[1].xyz, uModel[2].xyz) * vLN;',
    ' if (uMirror > 0.5) { w.y = 2.0 * uFloor - w.y; vN.y = -vN.y; }',
    ' vW = w.xyz; gl_Position = uProj * uView * w; }'
  ].join('\n');

  var FS = [
    '#ifdef GL_FRAGMENT_PRECISION_HIGH', 'precision highp float;', '#else', 'precision mediump float;', '#endif',
    'uniform vec3 uEye; uniform float uTime, uMirror, uFloor, uFade;',
    'varying vec3 vN, vLN, vW; varying float vPart, vLy;',
    // studio "finto": soffitto chiaro, orizzonte viola, due softbox che girano piano
    'vec3 env(vec3 r){',
    ' float y = r.y; vec3 c = mix(vec3(.03,.04,.10), vec3(.16,.08,.38), smoothstep(-.6,.1,y));',
    ' c = mix(c, vec3(.55,.45,.95), smoothstep(.05,.9,y) * .6);',
    ' float a = atan(r.z, r.x) + uTime * .15;',
    ' c += vec3(1.0,.96,1.0) * 2.2 * smoothstep(.93,.99,cos(a)) * smoothstep(-.2,.3,y) * (1.0 - smoothstep(.55,.8,y));',
    ' c += vec3(.75,.6,1.0) * 1.4 * smoothstep(.96,.995,cos(a*1.0 + 2.6)) * smoothstep(-.1,.2,y);',
    ' c += vec3(1.0) * 1.6 * smoothstep(.985,1.0,y);',
    ' return c; }',
    'void main(){',
    ' vec3 n = normalize(vN); vec3 v = normalize(uEye - vW); if (!gl_FrontFacing) n = -n;',
    ' vec3 r = reflect(-v, n); float ndv = clamp(dot(n, v), 0.0, 1.0);',
    ' float fr = pow(1.0 - ndv, 4.0);',
    ' vec3 L = normalize(vec3(-.4, .8, .6)); float dif = clamp(dot(n, L), 0.0, 1.0) * .6 + .45;',
    ' vec3 e = env(normalize(r + vec3(vW.x * .35, vW.y * .3, 0.0))); vec3 col;',
    ' float nz = abs(vLN.z);',
    ' float edge = smoothstep(.12,.45,nz) * (1.0 - smoothstep(.82,.97,nz));',
    ' float sweep = smoothstep(.0,.06, .06 - abs(fract((vW.x * .6 + vLy * .35) * .25 - uTime * .18) - .5));',
    ' vec3 H = normalize(L + v); float sp = pow(clamp(dot(n, H), 0.0, 1.0), 70.0);',
    ' vec3 H2 = normalize(normalize(vec3(.9, .2, .5)) + v); float sp2 = pow(clamp(dot(n, H2), 0.0, 1.0), 40.0);',
    ' float pulse = .85 + .15 * sin(uTime * 2.2);',
    ' if (vPart < .5) {',
    '  vec3 base = mix(vec3(.80,.76,.98), vec3(1.0,.99,1.0), smoothstep(-.2,.9,vLy));',
    '  col = base * dif * 1.05 + e * mix(vec3(.75,.68,1.0), vec3(1.0), fr) * .45;',
    '  col += vec3(1.0) * sp * 1.6 + vec3(.7,.55,1.0) * sp2 * .9;',
    '  col += vec3(.80,.72,1.0) * edge * 1.3 * pulse;',
    ' } else {',
    '  vec3 base = mix(vec3(.30,.10,.70), vec3(.60,.36,1.0), smoothstep(-1.0,-.1,vLy));',
    '  col = base * dif * 1.05 + e * mix(vec3(.45,.3,.9), vec3(1.0), fr) * .4;',
    '  col += vec3(1.0,.9,1.0) * sp * 1.3 + vec3(.8,.5,1.0) * sp2 * .8;',
    '  col += vec3(.70,.45,1.0) * edge * 1.5 * pulse;',
    ' }',
    ' col += vec3(.8,.7,1.0) * fr * .5 + vec3(1.0,.95,1.0) * sweep * 1.1;',
    ' col = 1.0 - exp(-col * 1.25);',
    ' float al = 1.0;',
    ' if (uMirror > 0.5) { al = .3 * (1.0 - smoothstep(0.0, .6, uFloor - vW.y)); col *= .75; }',
    ' al *= uFade;',
    ' gl_FragColor = vec4(col * al, al); }'
  ].join('\n');

  function sh(type, src) {
    var s = gl.createShader(type); gl.shaderSource(s, src); gl.compileShader(s);
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s));
    return s;
  }
  var prog, U = {}, count = 0, scale = 1;
  try {
    prog = gl.createProgram();
    gl.attachShader(prog, sh(gl.VERTEX_SHADER, VS)); gl.attachShader(prog, sh(gl.FRAGMENT_SHADER, FS));
    gl.bindAttribLocation(prog, 0, 'aPos'); gl.bindAttribLocation(prog, 1, 'aNor');
    gl.linkProgram(prog);
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) return;
  } catch (e) { return; }
  ['uModel', 'uView', 'uProj', 'uScale', 'uMirror', 'uFloor', 'uEye', 'uTime', 'uFade'].forEach(function (k) { U[k] = gl.getUniformLocation(prog, k); });

  /* ---- matrici (column-major) ---- */
  function persp(fov, asp, n, f) {
    var t = 1 / Math.tan(fov / 2), nf = 1 / (n - f);
    return [t / asp, 0, 0, 0, 0, t, 0, 0, 0, 0, (f + n) * nf, -1, 0, 0, 2 * f * n * nf, 0];
  }
  function mul(a, b) {
    var o = new Array(16);
    for (var c = 0; c < 4; c++) for (var r = 0; r < 4; r++) {
      o[c * 4 + r] = a[r] * b[c * 4] + a[4 + r] * b[c * 4 + 1] + a[8 + r] * b[c * 4 + 2] + a[12 + r] * b[c * 4 + 3];
    }
    return o;
  }
  function rotY(a) { var c = Math.cos(a), s = Math.sin(a); return [c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, 0, 0, 0, 1]; }
  function rotX(a) { var c = Math.cos(a), s = Math.sin(a); return [1, 0, 0, 0, 0, c, s, 0, 0, -s, c, 0, 0, 0, 0, 1]; }
  function trs(x, y, z, k) { return [k, 0, 0, 0, 0, k, 0, 0, 0, 0, k, 0, x, y, z, 1]; }

  var EYE = [0, .35, 6.4], FLOOR = -.98;
  var VIEW = mul(rotX(.055), trs(0, -.35, -6.4, 1));

  /* ---- stato animazione ---- */
  // oscillazione morbida + ogni tanto un giro completo; trascinando la giri tu
  var angle = -.42, off = 0, offV = 0, offT = 0, nextSpin = 6, tiltX = 0, ty = 0;
  var t0 = 0, last = 0, running = false, visible = true, raf = 0, intro = reduce ? 1 : 0;
  var dragging = false, lastX = 0;

  function size() {
    var dpr = Math.min(window.devicePixelRatio || 1, 2);
    var w = Math.round(canvas.clientWidth * dpr), h = Math.round(canvas.clientHeight * dpr);
    if (w && h && (canvas.width !== w || canvas.height !== h)) { canvas.width = w; canvas.height = h; }
  }

  function draw(time) {
    size();
    var w = canvas.width, h = canvas.height; if (!w || !h) return;
    gl.viewport(0, 0, w, h);
    gl.clearColor(0, 0, 0, 0); gl.clear(gl.COLOR_BUFFER_BIT | gl.DEPTH_BUFFER_BIT);
    var k = 1 - Math.pow(1 - intro, 3);
    var bob = reduce ? 0 : Math.sin(time * 1.1) * .06;
    var model = mul(trs(0, bob + (1 - k) * -.25, 0, (.55 + .45 * k) * .9), mul(rotX(tiltX), rotY(angle - (1 - k) * 4.2)));
    gl.useProgram(prog);
    gl.uniformMatrix4fv(U.uModel, false, new Float32Array(model));
    gl.uniformMatrix4fv(U.uView, false, new Float32Array(VIEW));
    gl.uniformMatrix4fv(U.uProj, false, new Float32Array(persp(.52, w / h, .1, 30)));
    gl.uniform1f(U.uScale, scale); gl.uniform1f(U.uFloor, FLOOR);
    gl.uniform3fv(U.uEye, EYE); gl.uniform1f(U.uTime, time);
    gl.uniform1f(U.uFade, Math.min(1, intro * 1.6));
    // riflesso sul pavimento
    gl.disable(gl.DEPTH_TEST); gl.enable(gl.BLEND); gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.uniform1f(U.uMirror, 1); gl.drawElements(gl.TRIANGLES, count, gl.UNSIGNED_SHORT, 0);
    gl.clear(gl.DEPTH_BUFFER_BIT); gl.enable(gl.DEPTH_TEST);
    gl.uniform1f(U.uMirror, 0); gl.drawElements(gl.TRIANGLES, count, gl.UNSIGNED_SHORT, 0);
  }

  function frame(now) {
    raf = 0;
    if (!running) return;
    var t = now / 1000; if (!t0) { t0 = t; last = t; }
    var dt = Math.min(t - last, .05); last = t;
    if (intro < 1) intro = Math.min(1, intro + dt / 1.8);
    var tt = t - t0;
    if (!dragging) {
      if (tt > nextSpin) { offT += Math.PI * 2; nextSpin = tt + 11; }
      offV += ((offT - off) * 9 - offV * 5.2) * dt; off += offV * dt;
    }
    angle = Math.sin(tt * .55) * .5 - .15 + off;
    tiltX += (ty - tiltX) * Math.min(1, dt * 4);
    draw(t - t0);
    raf = requestAnimationFrame(frame);
  }
  function play() { if (!running && visible && !document.hidden && !reduce) { running = true; t0 = t0 ? t0 : 0; last = performance.now() / 1000; raf = requestAnimationFrame(frame); } }
  function stop() { running = false; if (raf) cancelAnimationFrame(raf); raf = 0; }

  fetch(host.getAttribute('data-f3d')).then(function (r) { if (!r.ok) throw 0; return r.arrayBuffer(); }).then(function (buf) {
    var head = new Uint32Array(buf, 0, 2), vc = head[0]; count = head[1];
    scale = new Float32Array(buf, 8, 1)[0];
    var pos = new Int16Array(buf, 12, vc * 4), nor = new Int8Array(buf, 12 + vc * 8, vc * 4);
    var idx = new Uint16Array(buf, 12 + vc * 12, count);
    function vbo(data, loc, type, norm) {
      var b = gl.createBuffer(); gl.bindBuffer(gl.ARRAY_BUFFER, b); gl.bufferData(gl.ARRAY_BUFFER, data, gl.STATIC_DRAW);
      gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 4, type, norm, 0, 0);
    }
    vbo(pos, 0, gl.SHORT, false); vbo(nor, 1, gl.BYTE, false);
    var ib = gl.createBuffer(); gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER, ib); gl.bufferData(gl.ELEMENT_ARRAY_BUFFER, idx, gl.STATIC_DRAW);

    host.appendChild(canvas);
    host.classList.add('is-3d');
    if (reduce) { draw(0); window.addEventListener('resize', function () { draw(0); }); return; }

    if ('IntersectionObserver' in window) {
      new IntersectionObserver(function (en) { visible = en[0].isIntersecting; visible ? play() : stop(); }).observe(host);
    }
    document.addEventListener('visibilitychange', function () { document.hidden ? stop() : play(); });

    // inclinazione col mouse e trascinamento per farla girare
    var hero = host.closest('section') || document;
    hero.addEventListener('pointermove', function (e) {
      if (e.pointerType !== 'mouse') return;
      ty = ((e.clientY / window.innerHeight) - .5) * .35;
    });
    canvas.addEventListener('pointerdown', function (e) { dragging = true; lastX = e.clientX; offV = 0; canvas.setPointerCapture(e.pointerId); });
    canvas.addEventListener('pointermove', function (e) {
      if (!dragging) return;
      var dx = e.clientX - lastX; lastX = e.clientX;
      off += dx * .012; offV = dx * .7;
    });
    function up() {
      if (!dragging) return; dragging = false;
      var full = Math.PI * 2; offT = Math.round((off + offV * .25) / full) * full; nextSpin = (last - t0) + 9;
    }
    canvas.addEventListener('pointerup', up); canvas.addEventListener('pointercancel', up);
    play();
  }).catch(function () { /* resta la F al neon */ });
})();
