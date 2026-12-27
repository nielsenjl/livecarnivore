/* LIVE CARNIVORE™ "Forged in Fire" entrance. Loaded only when the small gate in index.html decides to play it.
 *
 * - Draws the original logo (forged-logo.webp) as hot metal that cools to cream, then burns it away over the live homepage.
 * - Self-contained: one fixed overlay, Canvas 2D only, no sound, no libraries, no requests besides the logo.
 * - It never touches the globe. The last sparks may ask window.LCPins() where the real pins are on screen (read-only).
 * - Fails open: any problem here just calls end(), and the gate's own timer removes everything even if this file breaks.
 * Settings (on/off, tagline, timings) live in LC_INTRO in index.html.
 */
(function () {
  'use strict';
  var cfg = window.LC_INTRO, root = document.documentElement;
  if (!cfg || !cfg.playing || !root.classList.contains('lc-forging')) return;

  var phone = cfg.phone, W = phone ? 600 : 900, H = Math.round(W * 498 / 900), S = W / 600;   // logo canvas; artwork units are 600 wide
  var SPEED = phone ? 1.8 : 1, END = 7000, DPR = Math.min(window.devicePixelRatio || 1, phone ? 1.5 : 2);
  var SPARKS = phone ? 110 : 245, DUST = phone ? 700 : 2600;
  var box, cover, wrap, logo, fx, tag, skip, g, f, raf = 0, start = 0, done = false, ready = false, seed = 7, vw = 0, vh = 0, timers = [];
  var px, arrive, burn, frame, buf, dust = [], sparks = [], pins = [], pinsAt = -1e9, rect;

  function rand() { return (seed = seed * 16807 % 2147483647) / 2147483647; }
  function clamp(x) { return x < 0 ? 0 : x > 1 ? 1 : x; }
  function smooth(x) { x = clamp(x); return x * x * (3 - 2 * x); }

  // The path of the molten edge: down the L and along the base, then up the C and out to the tip of the horn. [x, y, ms]
  var PATHS = [
    [[175, 12, 280], [225, 34, 430], [145, 210, 1090], [268, 212, 1390], [414, 222, 1680], [449, 188, 1770]],
    [[265, 158, 1340], [302, 86, 1760], [349, 79, 1910], [442, 79, 2190], [489, 52, 2350], [510, 5, 2490]]
  ];
  function edge(t) {
    var p = PATHS[t < 1680 ? 0 : 1];
    for (var j = 1; j < p.length; j++) if (t >= p[j - 1][2] && t <= p[j][2]) {
      var u = (t - p[j - 1][2]) / (p[j][2] - p[j - 1][2]);
      return [p[j - 1][0] + u * (p[j][0] - p[j - 1][0]), p[j - 1][1] + u * (p[j][1] - p[j - 1][1])];
    }
    return [510, 5];
  }

  // Soft round glows are drawn once and reused, which is much cheaper than making gradients every frame.
  function sprite(stops) {
    var c = document.createElement('canvas'); c.width = c.height = 64;
    var x = c.getContext('2d'), r = x.createRadialGradient(32, 32, 0, 32, 32, 32);
    stops.forEach(function (s) { r.addColorStop(s[0], s[1]); });
    x.fillStyle = r; x.fillRect(0, 0, 64, 64); return c;
  }
  var HALO, HOT, CORE, EMBER;
  function glow(s, x, y, r) { f.drawImage(s, x - r, y - r, 2 * r, 2 * r); }

  function build() {
    box = document.createElement('div'); box.id = 'lc-forge'; box.setAttribute('translate', 'no');
    cover = document.createElement('div'); cover.className = 'cover';
    fx = document.createElement('canvas'); fx.className = 'fx';
    wrap = document.createElement('div'); wrap.className = 'mark-box';
    logo = document.createElement('canvas'); logo.width = W; logo.height = H;
    tag = document.createElement('p'); tag.textContent = cfg.tagline;
    [cover, fx, wrap].forEach(function (e) { e.setAttribute('aria-hidden', 'true'); });
    wrap.appendChild(logo); wrap.appendChild(tag);
    skip = document.createElement('button'); skip.type = 'button';
    [cover, wrap, fx, skip].forEach(function (e) { box.appendChild(e); });
    label(); if (window.LC && LC.onChange) LC.onChange(label);
    document.body.insertBefore(box, document.body.firstChild);
    g = logo.getContext('2d'); f = fx.getContext('2d');
    if (!g || !f) throw new Error('no canvas');
    HALO = sprite([[0, 'rgba(227,65,0,.44)'], [1, 'rgba(227,65,0,0)']]);
    HOT = sprite([[0, 'rgba(255,105,0,1)'], [1, 'rgba(255,105,0,0)']]);
    CORE = sprite([[0, 'rgba(255,244,191,1)'], [1, 'rgba(255,244,191,0)']]);
    EMBER = sprite([[0, 'rgba(255,75,0,.55)'], [1, 'rgba(255,75,0,0)']]);
    size();
  }
  function label() { if (skip) skip.textContent = window.LC ? LC.t('Skip intro') : 'Skip intro'; }
  function size() {
    if (done || !box) return;
    vw = window.innerWidth; vh = window.innerHeight;
    fx.width = Math.round(vw * DPR); fx.height = Math.round(vh * DPR);
    rect = logo.getBoundingClientRect();     // measured here only, never inside the drawing loop
  }

  // Work out when every opaque pixel of the logo is forged and when it burns. Done in short slices so the page keeps loading smoothly.
  function prepare(img, next) {
    g.drawImage(img, 0, 0, W, H);
    var src = g.getImageData(0, 0, W, H).data, list = [], i, n = W * H;
    g.clearRect(0, 0, W, H);
    for (i = 0; i < n; i++) if (src[i * 4 + 3]) list.push(i);
    px = new Uint32Array(list); arrive = new Float32Array(px.length); burn = new Float32Array(px.length);
    var alpha = new Uint8Array(px.length), keep = DUST / px.length, k = 0;
    frame = g.createImageData(W, H); buf = frame.data;
    (function slice() {
      if (done) return;
      var stop = performance.now() + 9;
      for (; k < px.length; k++) {
        if (!(k & 255) && performance.now() > stop) { timers.push(setTimeout(slice, 0)); return; }
        i = px[k]; alpha[k] = src[i * 4 + 3];
        var x = i % W / S, y = Math.floor(i / W) / S;
        burn[k] = 4750 + (510 - x) * 1.97 + y * 1.18 + 35 * Math.sin(y * .12 + x * .06) + 18 * Math.cos(x * .25) + rand() * 72;
        if (rand() < keep) dust.push([x, y, burn[k], rand() * 170 - 45, 50 + rand() * 230, rand() * 2 + .55, rand()]);
        if (y > 270) { arrive[k] = 2620 + x * .65 + y * .35; continue; }     // the LIVE CARNIVORE™ lettering, left to right
        var best = Infinity;
        for (var p = 0; p < 2; p++) for (var j = 1; j < PATHS[p].length; j++) {
          var A = PATHS[p][j - 1], B = PATHS[p][j], dx = B[0] - A[0], dy = B[1] - A[1];
          var u = clamp(((x - A[0]) * dx + (y - A[1]) * dy) / (dx * dx + dy * dy)), d = Math.hypot(x - A[0] - u * dx, y - A[1] - u * dy);
          if (d < best) { best = d; arrive[k] = A[2] + u * (B[2] - A[2]) + d * 1.7; }
        }
        arrive[k] += rand() * 18 + 6 * Math.sin(x * .21 + y * .3);
      }
      for (i = 0; i < SPARKS; i++) {
        var birth = i < SPARKS * .8 ? 280 + rand() * 2200 : 2480 + rand() * 75;
        sparks.push({ b: birth, p: edge(birth), vx: (rand() - .45) * 150, vy: -35 - rand() * 180, life: .22 + rand() * .98, r: .35 + rand() * 1.25 });
      }
      px.alpha = alpha; next();
    })();
  }

  function metal(t) {
    var a = px.alpha;
    for (var n = 0; n < px.length; n++) {
      var k = px[n] * 4, age = t - arrive[n];
      if (age < -40) { buf[k + 3] = 0; continue; }
      var left = burn[n] - t;
      if (left <= 0) { buf[k + 3] = 0; continue; }
      if (age > 570 && left >= 150) { buf[k] = 245; buf[k + 1] = 241; buf[k + 2] = 232; buf[k + 3] = a[n]; continue; }
      var heat = clamp(1 - age / 570), hot = clamp(1 - age / 115), cool = smooth((age - 130) / 420), o = a[n] * smooth((age + 40) / 65);
      if (left < 150) {
        var h = 1 - left / 150;
        buf[k] = 255; buf[k + 1] = 190 - 116 * Math.sin(h * 3.14); buf[k + 2] = 50 * (1 - h); buf[k + 3] = o * smooth(left / 42);
      } else {
        buf[k] = 245 * cool + (1 - cool) * (174 + 120 * heat); buf[k + 1] = 241 * cool + (1 - cool) * (26 + 64 * heat + 155 * hot);
        buf[k + 2] = 232 * cool + (1 - cool) * (5 + 176 * hot); buf[k + 3] = o;
      }
    }
    g.putImageData(frame, 0, 0);
  }

  // Where the last sparks drift: real pins if the globe can say, otherwise the visible globe itself, otherwise nowhere in particular.
  function aim(t) {
    if (t - pinsAt < 400) return; pinsAt = t;
    var p = []; try { p = window.LCPins ? LCPins() : []; } catch (e) {}
    p = p.filter(function (q) { return q[0] > 0 && q[0] < vw && q[1] > 0 && q[1] < vh; });
    if (!p.length) {
      var m = document.getElementById('globe'), b = m && m.getBoundingClientRect();
      if (b && b.top < vh && b.bottom > 0) for (var i = 0; i < 6; i++) p.push([b.left + b.width * (.3 + .08 * i), Math.min(vh, b.top + b.height * (.35 + .06 * (i % 4)))]);
    }
    pins = p;
  }

  function draw(t) {
    var s = rect.width / 600;
    metal(t);
    tag.style.opacity = smooth((t - 3240) / 720) * (1 - smooth((t - 4750) / 520));
    cover.style.opacity = 1 - smooth((t - 5240) / 1100);
    if (t > 5000) aim(t);
    f.setTransform(DPR, 0, 0, DPR, 0, 0); f.globalAlpha = 1; f.clearRect(0, 0, vw, vh);
    f.setTransform(DPR * s, 0, 0, DPR * s, DPR * rect.left, DPR * rect.top); f.globalCompositeOperation = 'lighter';
    var n, u, x, y;
    if (t > 4650) for (n = 0; n < dust.length; n++) {
      var d = dust[n]; u = (t - d[2]) / 1000; if (u < 0 || u > 1.32) continue;
      x = d[0] + d[3] * u + Math.sin(u * 6 + d[3]) * u * 26; y = d[1] - d[4] * u + 45 * u * u;
      if (d[6] > .965 && pins.length) {
        var q = pins[n % pins.length], from = Math.max(d[2], 5300), w = smooth((t - from) / (6770 - from));
        x += w * ((q[0] - rect.left) / s - x); y += w * ((q[1] - rect.top) / s - y);
      }
      f.globalAlpha = clamp(1 - u / 1.32) * clamp((END - t) / 350);
      f.fillStyle = d[6] < .28 ? '#eedac2' : d[6] < .8 ? '#ee5612' : '#ffbb48'; f.fillRect(x, y, d[5], d[5] * .75);
      if (d[6] > .85) glow(EMBER, x, y, 5 * d[5]);
    }
    if (t < 2850) {
      var e = edge(Math.max(280, t)); f.globalAlpha = smooth(t / 270) * smooth((2850 - t) / 360);
      glow(HALO, e[0], e[1], 126); glow(HOT, e[0], e[1], 34); glow(CORE, e[0], e[1], 9);
    }
    if (t < 3800) for (n = 0; n < sparks.length; n++) {
      var a = sparks[n]; u = (t - a.b) / 1000; if (u < 0 || u > a.life) continue;
      x = a.p[0] + a.vx * u; y = a.p[1] + a.vy * u + 50 * u * u; f.globalAlpha = Math.pow(1 - u / a.life, 1.4);
      glow(EMBER, x, y, 6 * a.r); f.strokeStyle = '#ffb458'; f.lineWidth = a.r;
      f.beginPath(); f.moveTo(x, y); f.lineTo(x - a.vx * .018, y - (a.vy + 100 * u) * .018); f.stroke();
    }
    f.globalCompositeOperation = 'source-over';
    if (t > 5900) skip.style.opacity = 1 - smooth((t - 5900) / 400);
  }
  function tick(now) {
    if (done) return;
    if (!start) start = now;
    var t = (now - start) * SPEED;
    if (t >= END) return end();
    try { draw(t); } catch (e) { return end(); }
    raf = requestAnimationFrame(tick);
  }

  // ---------- leaving ----------
  function stopKeys(e) {
    if (e.key === 'Escape') { e.preventDefault(); end(true); }
    else if (e.key === 'Tab') end();       // removed at once, so focus moves to the page itself and is never hidden
  }
  function quick() { end(true); }
  function now() { end(); }
  function hidden() { if (document.hidden) end(); }
  function motion(e) { if (e.matches) end(); }
  function tap(e) { e.preventDefault(); e.stopPropagation(); end(true); }
  var mq = window.matchMedia('(prefers-reduced-motion: reduce)');
  var ON = [[window, 'keydown', stopKeys, true], [window, 'wheel', quick, { passive: true }], [window, 'touchmove', quick, { passive: true }], [window, 'scroll', quick, { passive: true }],
    [window, 'pagehide', now], [window, 'hashchange', now], [window, 'popstate', now], [window, 'resize', size], [document, 'visibilitychange', hidden]];

  function end(fade) {
    if (done) return; done = true;
    cancelAnimationFrame(raf); timers.forEach(clearTimeout);
    ON.forEach(function (l) { l[0].removeEventListener(l[1], l[2], l[3]); });
    if (mq.removeEventListener) mq.removeEventListener('change', motion);
    root.classList.remove('lc-forging'); cfg.playing = false; clearTimeout(cfg.timer);
    var b = box; box = null; px = arrive = burn = frame = buf = null; dust = sparks = pins = []; skip = null;
    if (!b) return;
    if (!fade) { b.remove(); return; }
    b.removeEventListener('click', tap); b.className = 'leaving'; setTimeout(function () { b.remove(); }, 260);
  }
  cfg.end = end;     // the gate's own timer calls this

  function begin() {
    if (done) return;
    try {
      build();
      root.classList.add('lc-forge-on');
      ON.forEach(function (l) { l[0].addEventListener(l[1], l[2], l[3]); });
      if (mq.addEventListener) mq.addEventListener('change', motion);
      box.addEventListener('click', tap);
      var img = cfg.logo;
      var go = function () {
        if (done || ready) return; ready = true;
        try { prepare(img, function () { if (!done) raf = requestAnimationFrame(tick); }); } catch (e) { end(true); }
      };
      if (img.complete) { if (img.naturalWidth) go(); else end(true); }
      else { img.onload = go; img.onerror = quick; }
      // Slow connection: if the logo isn't here soon, show the site instead of a blank screen.
      timers.push(setTimeout(function () { if (!ready) end(true); }, 1400));
    } catch (e) { end(); }
  }
  if (document.body) begin(); else document.addEventListener('DOMContentLoaded', begin);
})();
