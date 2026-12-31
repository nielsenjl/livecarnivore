/* Live Carnivore translations.
 *
 * How it works
 * - The page is written in English. Each language file in /i18n/ maps an English string to its translation:
 *   { "Join the map": "Unirme al mapa", ... }. Missing entries simply stay in English.
 * - Static text is found by walking the page (no markup changes needed): any element with its own text becomes one
 *   unit, inline tags and links included. Elements that hold form fields or ids get only their bare text translated,
 *   so nothing the page script holds on to is replaced.
 * - Text built by the page script goes through LC.t('English {name}', {name: ...}).
 * - Participant names, social handles, business names and sponsor blurbs are never translated.
 * - tools/i18n-extract.mjs uses LC.collect() to list every English string into /i18n/en.json.
 */
(function () {
  'use strict';
  var LANGS = [
    ['en', 'English'], ['es', 'Español'], ['pt', 'Português'], ['fr', 'Français'], ['de', 'Deutsch'], ['it', 'Italiano'],
    ['nl', 'Nederlands'], ['pl', 'Polski'], ['sv', 'Svenska'], ['ja', '日本語'], ['ko', '한국어'], ['zh-Hans', '简体中文']
  ];
  var KEY = 'livecarnivore.language';
  // Containers the page script fills in itself, and names that must stay as written.
  var SKIP = 'script,style,svg,noscript,template,.lang,[translate=no],.brand,#f-cc,#l-cc,#ledger,#cbars,#results,#sp-now,' +
    '#feat-row,#clock,#map,#map-note,#form-msg,#where,#ledger-empty,#when,#cf-turnstile,.hp,#t-people,#t-countries,#t-regions,' +
    '.voice:not(.add)>h3:not(.tr)';
  var HOLDS = 'input,select,textarea,button,iframe,[id]';
  var ATTRS = ['placeholder', 'aria-label', 'title', 'alt'];

  function norm(s) { return String(s).replace(/\s+/g, ' ').trim(); }
  function fill(s, v) {
    if (!v) return s;
    return s.replace(/\{(\w+)\}/g, function (m, k) { return Object.prototype.hasOwnProperty.call(v, k) ? v[k] : m; });
  }

  var dict = {}, lang = 'en', units = null, listeners = [];

  // Every translatable piece of static text, in page order.
  function collect(doc) {
    var out = [];
    function walk(el) {
      if (el.matches && el.matches(SKIP)) return;
      var own = false;
      for (var n = el.firstChild; n; n = n.nextSibling) if (n.nodeType === 3 && norm(n.data)) { own = true; break; }
      if (own && !el.querySelector(HOLDS) && !el.querySelector(SKIP)) {
        var src = norm(el.innerHTML);
        out.push({ kind: 'html', node: el, key: el.getAttribute('data-i18n') || src, src: el.innerHTML });
        return;
      }
      for (var c = el.firstChild; c; c = c.nextSibling) {
        if (c.nodeType === 3 && own && norm(c.data)) out.push({ kind: 'text', node: c, key: norm(c.data), src: c.data });
        else if (c.nodeType === 1) walk(c);
      }
    }
    walk(doc.body);
    var all = doc.body.querySelectorAll('*');
    for (var i = 0; i < all.length; i++) {
      var el = all[i];
      if (el.closest('script,style,.lang,[translate=no]')) continue;
      for (var a = 0; a < ATTRS.length; a++) {
        var v = el.getAttribute(ATTRS[a]);
        if (v && norm(v) && /[A-Za-z]{2}/.test(v)) out.push({ kind: 'attr', node: el, attr: ATTRS[a], key: norm(v), src: v });
      }
    }
    out.push({ kind: 'title', node: doc, key: norm(doc.title), src: doc.title });
    var md = doc.querySelector('meta[name="description"]');
    if (md) out.push({ kind: 'attr', node: md, attr: 'content', key: norm(md.content), src: md.content });
    return out;
  }

  function apply() {
    if (!units) units = collect(document);
    units.forEach(function (u) {
      var tr = lang === 'en' ? null : dict[u.key];
      if (u.kind === 'html') u.node.innerHTML = tr || u.src;
      else if (u.kind === 'text') u.node.data = tr ? u.src.replace(norm(u.src), tr) : u.src;
      else if (u.kind === 'attr') u.node.setAttribute(u.attr, tr || u.src);
      else if (u.kind === 'title') document.title = tr || u.src;
    });
    document.documentElement.lang = lang;
    var full = document.getElementById('lang-full'), code = document.getElementById('lang-code'), pick = document.getElementById('language');
    var name = LANGS.filter(function (l) { return l[0] === lang; })[0][1];
    if (full) full.textContent = name;
    if (code) code.textContent = lang === 'zh-Hans' ? '中文' : lang.toUpperCase();
    if (pick) { pick.value = lang; pick.setAttribute('aria-label', lang === 'en' ? 'Language' : (dict.Language || 'Language')); }
    listeners.forEach(function (f) { try { f(lang); } catch (e) { console.error(e); } });
  }

  var loading = 0;
  function setLang(code, save) {
    if (!LANGS.some(function (l) { return l[0] === code; })) code = 'en';
    if (save) try { localStorage.setItem(KEY, code); } catch (e) {}
    var my = ++loading;
    if (code === 'en') { lang = 'en'; dict = {}; apply(); return Promise.resolve(); }
    return fetch('/i18n/' + code + '.json').then(function (r) { if (!r.ok) throw new Error(r.status); return r.json(); })
      .then(function (d) { if (my !== loading) return; dict = d; lang = code; apply(); })
      .catch(function (e) { console.warn('Translation not available:', code, e); if (my === loading) { lang = 'en'; dict = {}; apply(); } });
  }

  // Saved choice first, then the browser's languages. Traditional Chinese (TW, HK, MO, Hant) falls back to English.
  function detect() {
    var saved; try { saved = localStorage.getItem(KEY); } catch (e) {}
    var prefs = (navigator.languages || [navigator.language || '']).map(function (tag) {
      var t = String(tag).toLowerCase();
      if (t.indexOf('zh') === 0) return /^zh(-hans|-cn|-sg)?(-|$)/.test(t) && !/hant|-tw|-hk|-mo/.test(t) ? 'zh-Hans' : '';
      return t.split('-')[0];
    });
    var all = [saved].concat(prefs, ['en']);
    for (var i = 0; i < all.length; i++) if (LANGS.some(function (l) { return l[0] === all[i]; })) return all[i];
    return 'en';
  }

  window.LC = {
    languages: LANGS,
    get lang() { return lang; },
    t: function (s, v) { return fill(lang === 'en' ? s : (dict[norm(s)] || s), v); },
    onChange: function (f) { listeners.push(f); },
    set: setLang,
    collect: collect
  };

  function start() {
    var pick = document.getElementById('language');
    if (pick) {
      LANGS.forEach(function (l) { var o = document.createElement('option'); o.value = l[0]; o.textContent = l[1]; o.lang = l[0]; pick.appendChild(o); });
      pick.addEventListener('change', function () { setLang(pick.value, true); });
    }
    units = collect(document);
    var code = detect();
    if (code !== 'en') setLang(code); else apply();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', start); else start();
})();
