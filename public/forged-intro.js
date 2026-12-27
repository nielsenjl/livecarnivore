/* LIVE CARNIVORE™ "Forged in Fire" entrance. Loaded only when the small gate in index.html decides to play it.
 *
 * - Draws the original logo (forged-logo.webp) as hot metal that cools to cream, then burns it away over the live homepage.
 * - Self-contained: one fixed overlay, Canvas 2D only, no sound, no libraries, no requests besides the logo.
 * - It never changes the globe, only when it starts. Short version: behind the dark curtain, before the first spark (see warm).
 *   Full version: LC_INTRO.startMap() is called in the still moment between forging and burning,
 *   because starting the globe freezes the page briefly. The last sparks may ask window.LCPins() where the real pins are (read-only).
 * - Fails open: any problem here just calls end(), and the gate's own timer removes everything even if this file breaks.
 * Settings (on/off, tagline, version) live in LC_INTRO in index.html. When it plays: LC_INTRO.playbackMode. The short version plays by itself; the full one plays on request.
 */
(function () {
  'use strict';
  var cfg = window.LC_INTRO, root = document.documentElement;
  if (!cfg || !cfg.playing || !root.classList.contains('lc-forging')) return;

  var phone = cfg.phone, W = phone ? 600 : 900, H = Math.round(W * 498 / 900), S = W / 600;   // logo canvas; artwork units are 600 wide
  // Three versions of the same scene. Times are in ms on the entrance's own clock: forging runs to HOLD, everything stands still while the
  // globe starts (REST, at most REST_MAX), then it burns until END. In the short versions the forging, lettering and burning overlap more and
  // the still moment is shorter, but every spark and ember still flies at its natural speed.
  //   path: [start, pace] of the molten edge   letters: [start, pace]   cool: how long metal glows   burn: [start, pace, length of the flash]
  var full = !!cfg.full, P = full ? {
    path: [0, 1], letters: [2620, 1], cool: 1, light: [270, 2850, 360], tagIn: [3240, 720], still: [3750, 4020], HOLD: 4000, REST: phone ? 350 : 500, REST_MAX: phone ? 1300 : 1800,
    tagOut: [4080, 620], burn: [4330, 1, 150], cover: [4900, 1400], pull: 5100, gone: 6700, skipOut: 6500, LIFE: 1.8, END: 7600
  } : phone ? {
    path: [-94, .4], letters: [430, .78], cool: .6, light: [115, 1145, 310], tagIn: [680, 290], still: [1169, 1171], HOLD: 1170, REST: 150, REST_MAX: 300, WARM: 600,
    tagOut: [1210, 310], burn: [1250, .35, 130], cover: [1390, 650], pull: 1590, gone: 2150, skipOut: 1760, LIFE: 1.05, END: 2580
  } : {
    path: [-116, .585], letters: [676, 1.17], cool: .8, light: [180, 1610, 360], tagIn: [1040, 420], still: [1819, 1821], HOLD: 1820, REST: 200, REST_MAX: 380, WARM: 700,
    tagOut: [1900, 400], burn: [1940, .52, 150], cover: [2160, 920], pull: 2450, gone: 3130, skipOut: 2750, LIFE: 1.4, END: 3800
  };
  var HOLD = P.HOLD, END = P.END, LIFE = P.LIFE, FLASH = P.burn[2], DPR = 1;
  var SPARKS = phone ? 110 : 245, DUST = phone ? 700 : 2600;
  var box, cover, wrap, logo, fx, tag, skip, g, f, raf = 0, last = 0, t = 0, held = 0, calm = 0, busy = 0, still = 0, open = false, done = false, ready = false, seed = 7, vw = 0, vh = 0, timers = [];
  var px, arrive, burn, frame, buf, dust = [], sparks = [], pins = null, rect;

  function rand() { return (seed = seed * 16807 % 2147483647) / 2147483647; }
  function clamp(x) { return x < 0 ? 0 : x > 1 ? 1 : x; }
  function smooth(x) { x = clamp(x); return x * x * (3 - 2 * x); }

  // The path of the molten edge: down the L and along the base, then up the C and out to the tip of the horn. [x, y, ms]
  var PATHS = [
    [[175, 12, 280], [225, 34, 430], [145, 210, 1090], [268, 212, 1390], [414, 222, 1680], [449, 188, 1770]],
    [[265, 158, 1340], [302, 86, 1760], [349, 79, 1910], [442, 79, 2190], [489, 52, 2350], [510, 5, 2490]]
  ];
  function onPath(ms) { return P.path[0] + P.path[1] * ms; }        // artwork time to clock time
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
    // sharp on dense screens, but never more than about 4 million dots, which slows large monitors down
    DPR = Math.min(window.devicePixelRatio || 1, phone ? 1.5 : 2, Math.max(1, Math.sqrt(4e6 / (vw * vh)))); pins = null;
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
      var stop = performance.now() + (full ? 9 : 24);
      for (; k < px.length; k++) {
        if (!(k & 255) && performance.now() > stop) { timers.push(setTimeout(slice, 0)); return; }
        i = px[k]; alpha[k] = src[i * 4 + 3];
        var x = i % W / S, y = Math.floor(i / W) / S;
        burn[k] = P.burn[0] + P.burn[1] * ((510 - x) * 2.45 + y * 1.45 + 35 * Math.sin(y * .12 + x * .06) + 18 * Math.cos(x * .25) + rand() * 72);
        if (rand() < keep) dust.push([x, y, burn[k], rand() * 112 - 30, 34 + rand() * 150, rand() * 2 + .55, rand()]);
        if (y > 270) { arrive[k] = P.letters[0] + P.letters[1] * (x * .65 + y * .35); continue; }     // the LIVE CARNIVORE™ lettering, left to right
        var best = Infinity;
        for (var p = 0; p < 2; p++) for (var j = 1; j < PATHS[p].length; j++) {
          var A = PATHS[p][j - 1], B = PATHS[p][j], dx = B[0] - A[0], dy = B[1] - A[1];
          var u = clamp(((x - A[0]) * dx + (y - A[1]) * dy) / (dx * dx + dy * dy)), d = Math.hypot(x - A[0] - u * dx, y - A[1] - u * dy);
          if (d < best) { best = d; arrive[k] = A[2] + u * (B[2] - A[2]) + d * 1.7; }
        }
        arrive[k] = onPath(arrive[k] + rand() * 18 + 6 * Math.sin(x * .21 + y * .3));
      }
      for (i = 0; i < SPARKS; i++) {
        var birth = i < SPARKS * .8 ? 280 + rand() * 2200 : 2480 + rand() * 75;
        sparks.push({ b: onPath(birth), p: edge(birth), vx: (rand() - .45) * 105, vy: -26 - rand() * 125, life: .3 + rand() * 1.25, r: .35 + rand() * 1.25 });
      }
      px.alpha = alpha; next();
    })();
  }

  // Short version: starting the globe freezes the browser for a moment, so it happens behind the dark curtain, before anything moves.
  // If the globe isn't up within WARM ms (slow connection), it stops drawing until the entrance is over and appears right after it.
  function warm(from, next) {
    if (done) return;
    var now = performance.now(), late = now - from > P.WARM;
    if (cfg.startMap) cfg.startMap();
    if (globeReady() || late) {
      if (!globeReady() && cfg.quietMap) cfg.quietMap(true);
      requestAnimationFrame(function () { requestAnimationFrame(next); });   // let the globe's own first picture finish
    } else timers.push(setTimeout(function () { warm(from, next); }, 30));
  }

  function metal(t) {
    // nothing left to change: fully cooled and not yet burning, or burnt away
    var now = t > P.still[0] && t < P.still[1] ? 1 : t > P.gone ? 2 : 0;
    if (now && now === still) return; still = now;
    var a = px.alpha;
    for (var n = 0; n < px.length; n++) {
      var k = px[n] * 4, age = (t - arrive[n]) / P.cool;
      if (age < -40) { buf[k + 3] = 0; continue; }
      var left = burn[n] - t;
      if (left <= 0) { buf[k + 3] = 0; continue; }
      if (age > 570 && left >= FLASH) { buf[k] = 245; buf[k + 1] = 241; buf[k + 2] = 232; buf[k + 3] = a[n]; continue; }
      var heat = clamp(1 - age / 570), hot = clamp(1 - age / 115), cool = smooth((age - 130) / 420), o = a[n] * smooth((age + 40) / 65);
      if (left < FLASH) {
        var h = 1 - left / FLASH;
        buf[k] = 255; buf[k + 1] = 190 - 116 * Math.sin(h * 3.14); buf[k + 2] = 50 * (1 - h); buf[k + 3] = o * smooth(left / 42);
      } else {
        buf[k] = 245 * cool + (1 - cool) * (174 + 120 * heat); buf[k + 1] = 241 * cool + (1 - cool) * (26 + 64 * heat + 155 * hot);
        buf[k + 2] = 232 * cool + (1 - cool) * (5 + 176 * hot); buf[k + 3] = o;
      }
    }
    g.putImageData(frame, 0, 0);
  }

  // Where the last sparks drift: real pins if the globe can say, otherwise the visible globe itself, otherwise nowhere in particular.
  // Asked once, as the burning starts: the globe is standing still then.
  function aim() {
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
    tag.style.opacity = smooth((t - P.tagIn[0]) / P.tagIn[1]) * (1 - smooth((t - P.tagOut[0]) / P.tagOut[1]));
    var veil = 1 - smooth((t - P.cover[0]) / P.cover[1]); cover.style.opacity = veil;
    // Once the homepage shows through, it answers to clicks and taps. Only the last embers are still in front of it.
    if (veil < .3 && !open) { open = true; box.style.pointerEvents = 'none'; }
    if (t > HOLD && !pins) aim();
    f.setTransform(DPR, 0, 0, DPR, 0, 0); f.globalAlpha = 1; f.clearRect(0, 0, vw, vh);
    f.setTransform(DPR * s, 0, 0, DPR * s, DPR * rect.left, DPR * rect.top); f.globalCompositeOperation = 'lighter';
    var n, u, x, y;
    if (t > HOLD) for (n = 0; n < dust.length; n++) {
      var d = dust[n]; u = (t - d[2]) / 1000; if (u < 0 || u > LIFE) continue;
      x = d[0] + d[3] * u + Math.sin(u * 3.6 + d[3]) * u * 18; y = d[1] - d[4] * u + 20 * u * u;
      if (d[6] > .965 && pins.length) {
        var q = pins[n % pins.length], from = Math.max(d[2], P.pull), w = smooth((t - from) / (END - 250 - from));
        x += w * ((q[0] - rect.left) / s - x); y += w * ((q[1] - rect.top) / s - y);
      }
      f.globalAlpha = clamp(1 - u / LIFE) * clamp((END - t) / 500);
      f.fillStyle = d[6] < .28 ? '#eedac2' : d[6] < .8 ? '#ee5612' : '#ffbb48'; f.fillRect(x, y, d[5], d[5] * .75);
      if (d[6] > .85) glow(EMBER, x, y, 5 * d[5]);
    }
    if (t < P.light[1]) {
      var e = edge(Math.max(280, (t - P.path[0]) / P.path[1])); f.globalAlpha = smooth(t / P.light[0]) * smooth((P.light[1] - t) / P.light[2]);
      glow(HALO, e[0], e[1], 126); glow(HOT, e[0], e[1], 34); glow(CORE, e[0], e[1], 9);
    }
    if (t < HOLD) for (n = 0; n < sparks.length; n++) {
      var a = sparks[n]; u = (t - a.b) / 1000; if (u < 0 || u > a.life) continue;
      x = a.p[0] + a.vx * u; y = a.p[1] + a.vy * u + 34 * u * u; f.globalAlpha = Math.pow(1 - u / a.life, 1.4);
      glow(EMBER, x, y, 6 * a.r); f.strokeStyle = '#ffb458'; f.lineWidth = a.r;
      f.beginPath(); f.moveTo(x, y); f.lineTo(x - a.vx * .026, y - (a.vy + 68 * u) * .026); f.stroke();
    }
    f.globalCompositeOperation = 'source-over';
    if (t > P.skipOut) { skip.style.opacity = 1 - smooth((t - P.skipOut) / 300); if (t > P.skipOut + 300) skip.style.visibility = 'hidden'; }
  }
  // The globe is on screen, or can't be shown at all.
  function globeReady() { var m = document.getElementById('globe'); return !m || /ready|no-map/.test(m.className); }
  function tick(now) {
    if (done) return;
    // If the browser is busy for a moment the full entrance waits with it, instead of skipping ahead. The short one keeps to its time.
    var gap = last ? now - last : 0, step = Math.min(gap, full ? 50 : 120); last = now;
    if (gap > 40) busy = now;
    if (t < HOLD) t = Math.min(HOLD, t + step);
    else {
      // Burning starts once the globe is up and the browser has been smooth for a moment, or after REST_MAX whatever happens.
      if (!held) { held = now; if (full && cfg.startMap) timers.push(setTimeout(cfg.startMap, 0)); }
      else if (!calm && (now - held > P.REST_MAX || (now - held > P.REST && now - busy > (full ? 220 : 60) && (!full || globeReady())))) calm = now;
      if (calm) t += step;
    }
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
  // After a refresh some browsers still jump back down the page. Until the first spark, that is undone instead of counting as a skip.
  function top() { if (cfg.top && window.scrollY > 0) window.scrollTo({ top: 0, behavior: 'instant' }); }
  function moved() { if (cfg.top && !t) top(); else end(true); }
  function now() { end(); }
  function hidden() { if (document.hidden) end(); }
  function motion(e) { if (e.matches) end(); }
  function tap(e) { e.preventDefault(); e.stopPropagation(); end(true); }
  var mq = window.matchMedia('(prefers-reduced-motion: reduce)');
  var ON = [[window, 'keydown', stopKeys, true], [window, 'wheel', quick, { passive: true }], [window, 'touchmove', quick, { passive: true }], [window, 'scroll', moved, { passive: true }],
    [window, 'pagehide', now], [window, 'hashchange', now], [window, 'popstate', now], [window, 'resize', size], [document, 'visibilitychange', hidden]];

  function end(fade) {
    if (done) return; done = true;
    cancelAnimationFrame(raf); timers.forEach(clearTimeout);
    ON.forEach(function (l) { l[0].removeEventListener(l[1], l[2], l[3]); });
    if (mq.removeEventListener) mq.removeEventListener('change', motion);
    var b = box; box = null; px = arrive = burn = frame = buf = null; dust = sparks = []; pins = null; skip = null;
    root.classList.remove('lc-forging'); clearTimeout(cfg.timer);
    // cfg.stop() starts the globe if it hasn't started, so it comes after the fade
    if (!b || !fade) { if (b) b.remove(); cfg.stop(); return; }
    b.removeEventListener('click', tap); b.className = 'leaving'; setTimeout(function () { b.remove(); cfg.stop(); }, 260);
  }
  cfg.end = end;     // the gate's own timer calls this

  function begin() {
    if (done) return;
    var born = performance.now();
    try {
      build();
      root.classList.add('lc-forge-on'); top();
      ON.forEach(function (l) { l[0].addEventListener(l[1], l[2], l[3]); });
      if (mq.addEventListener) mq.addEventListener('change', motion);
      box.addEventListener('click', tap);
      var img = cfg.logo;
      var go = function () {
        if (done || ready) return; ready = true;
        try { prepare(img, function () { if (done) return; cfg.began = true; if (full) raf = requestAnimationFrame(tick); else warm(born, function () { if (done) return; t = 100; raf = requestAnimationFrame(tick); }); }); } catch (e) { end(true); }
      };
      if (img.complete) { if (img.naturalWidth) go(); else end(true); }
      else { img.onload = go; img.onerror = quick; }
      // Slow connection: if the logo isn't here soon, show the site instead of a blank screen.
      timers.push(setTimeout(function () { if (!ready) end(true); }, full ? 3000 : 1400));
    } catch (e) { end(); }
  }
  if (document.body) begin(); else document.addEventListener('DOMContentLoaded', begin);
})();
