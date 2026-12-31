(() => {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const root = $('.lh') || document.body;

  /* ---------- marquee (duplicate once for a seamless loop) ---------- */
  const track = $('#lhStrip');
  if (track) { const kids = Array.from(track.children); [...kids, ...kids, ...kids].forEach((k) => { const c = k.cloneNode(true); c.setAttribute('aria-hidden', 'true'); track.appendChild(c); });
    track.style.setProperty('--n', '1'); track.style.animationDuration = '60s'; track.style.setProperty('transform', 'translateX(0)');
    // loop distance = original set + first clone group (half after cloning 2x)
    const half = track.scrollWidth / 2; track.style.animationName = 'none'; void track.offsetWidth;
    const style = document.createElement('style'); style.textContent = `@keyframes lh-marquee{to{transform:translateX(-${Math.round(track.scrollWidth / 2)}px)}}`; document.head.appendChild(style); track.style.animationName = ''; }

  /* ---------- reveal on scroll ---------- */
  const rvEls = $$('[data-rv]');
  if (reduce || !('IntersectionObserver' in window)) rvEls.forEach((e) => e.classList.add('is-in'));
  else {
    const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add('is-in'); io.unobserve(e.target); } }), { threshold: 0.12, rootMargin: '0px 0px -6% 0px' });
    rvEls.forEach((e) => io.observe(e));
  }
  // hero is visible at load
  requestAnimationFrame(() => $$('.lh-hero [data-rv]').forEach((e) => e.classList.add('is-in')));

  /* ---------- pause loops off-screen ---------- */
  if ('IntersectionObserver' in window) {
    const po = new IntersectionObserver((es) => es.forEach((e) => e.target.classList.toggle('lh-offscreen', !e.isIntersecting)));
    $$('.lh-hero').forEach((e) => po.observe(e));
  }

  /* ---------- nav goes solid after the hero starts scrolling ---------- */
  const nav = $('#lhNav');
  const onScroll = () => nav && nav.classList.toggle('is-solid', scrollY > 40);
  addEventListener('scroll', onScroll, { passive: true }); onScroll();

  /* ---------- quiz ---------- */
  const MOVES = {
    refresh: ['Your Move', 'MOVES REFRESH', '£995', '£1,990', 1],
    lite: ['Your Move', 'MOVES LITE', '£1,995', '£3,990', 2],
    core: ['Your Move', 'MOVES CORE', '£2,795', '£5,590', 3],
    complete: ['Your Move', 'MOVES COMPLETE', '£3,695', '£7,390', 4],
    unsure: ['Where you could start', 'MOVES REFRESH', '£995', '£1,990', 1],
  };
  const opts = $('#lhOpts'), res = $('#lhRes');
  if (opts && res) {
    opts.addEventListener('change', (e) => {
      const m = MOVES[e.target.value]; if (!m) return;
      res.classList.add('is-swap');
      setTimeout(() => {
        $('#lhResK').textContent = m[0]; $('#lhResN').textContent = m[1]; $('#lhResP').textContent = m[2]; $('#lhResW').textContent = m[3];
        $$('#lhBars i').forEach((b, i) => b.classList.toggle('on', i < m[4]));
        res.classList.remove('is-swap');
      }, reduce ? 0 : 180);
      try { localStorage.setItem('mv-fx', e.target.value); } catch (x) {}
    });
  }

  /* ---------- how it works: sticky stage, scroll position picks the step ---------- */
  const steps = $$('#lhSteps .lh-step'), how = $('.lh-how'), howImgs = $$('.lh-how-media img');
  if (steps.length && how) {
    let cur = -1;
    const show = (i) => { if (i === cur) return; cur = i; steps.forEach((s, k) => { s.classList.toggle('on', k === i); s.setAttribute('aria-selected', k === i); }); howImgs.forEach((m, k) => m.classList.toggle('on', k === i)); };
    const span = () => Math.max(1, how.offsetHeight - innerHeight);
    let tick = 0;
    const mob = () => matchMedia('(max-width: 760px)').matches;
    const sync = () => { tick = 0; if (mob()) { if (cur < 0) show(0); return; } const p = Math.min(0.9999, Math.max(0, -how.getBoundingClientRect().top / span())); show(Math.floor(p * steps.length)); };
    addEventListener('scroll', () => { if (!tick) tick = requestAnimationFrame(sync); }, { passive: true }); addEventListener('resize', sync); sync();
    steps.forEach((s, i) => s.addEventListener('click', () => mob() ? show(i) : scrollTo({ top: how.getBoundingClientRect().top + scrollY + ((i + 0.5) / steps.length) * span(), behavior: reduce ? 'auto' : 'smooth' })));
  }

  /* ---------- prices: mobile tabs ---------- */
  const cards = $$('#lhCards .lh-pc'), tabs = $$('#lhTabs button'), thumb = $('#lhTabs i');
  const pick = (i) => { cards.forEach((c, k) => c.classList.toggle('on', k === i)); tabs.forEach((t, k) => { t.classList.toggle('on', k === i); t.setAttribute('aria-selected', k === i); }); if (thumb) thumb.style.transform = `translateX(${i * 100}%)`; };
  tabs.forEach((t) => t.addEventListener('click', () => pick(+t.dataset.i))); if (tabs.length) pick(2);

  /* ---------- bento: "included" list matches Figma (rows 1, 4, 5 highlighted) ---------- */
  $$('#lhEv li').forEach((l, i) => l.classList.toggle('hi', i === 0 || i === 3 || i === 4));

  /* ---------- FAQ: one open at a time ---------- */
  $$('#lhFaq .lh-q > button').forEach((b) => b.addEventListener('click', () => {
    const q = b.parentElement, will = !q.classList.contains('open');
    $$('#lhFaq .lh-q').forEach((o) => { o.classList.remove('open'); $('button', o).setAttribute('aria-expanded', 'false'); });
    if (will) { q.classList.add('open'); b.setAttribute('aria-expanded', 'true'); }
  }));

  /* ---------- sticky mobile CTA (hidden over hero, final CTA and footer) ---------- */
  const st = $('#lhSticky'), hero = $('.lh-hero'), fin = $('#book'), ftr = $('.lh-ft');
  if (st && hero && 'IntersectionObserver' in window) {
    const vis = new Map();
    const o = new IntersectionObserver((es) => { es.forEach((e) => vis.set(e.target, e.isIntersecting)); st.classList.toggle('is-on', ![...vis.values()].some(Boolean)); });
    [hero, fin, ftr].filter(Boolean).forEach((e) => o.observe(e));
  }

  /* ---------- booking: every [data-book] goes to the live /book wizard ---------- */
  const OFFER = 'hero-2-2026', VARIANT = 'landing-hero-2';
  const cookie = (n) => document.cookie.split('; ').find((r) => r.startsWith(n + '='))?.split('=').slice(1).join('=') || '';
  const track2 = (event, detail = {}) => { window.dataLayer = window.dataLayer || []; window.dataLayer.push({ event, ...detail }); };
  const bookUrl = () => {
    const q = new URLSearchParams(location.search), out = new URLSearchParams();
    let saved = {}; try { saved = JSON.parse(localStorage.getItem('mv-attribution') || '{}'); } catch (e) {}
    ['utm_source', 'utm_medium', 'utm_campaign', 'utm_content', 'utm_term', 'fbclid'].forEach((k) => { const v = (q.get(k) || saved[k] || '').slice(0, 200); if (v) out.set(k, v); });
    try { localStorage.setItem('mv-attribution', JSON.stringify({ ...saved, ...Object.fromEntries(out), landing_page_variant: VARIANT })); } catch (e) {}
    out.set('lp', VARIANT); out.set('offer', OFFER); out.set('from', '/clear-aligners-uk');
    let fx = ''; try { fx = localStorage.getItem('mv-fx') || ''; } catch (e) {} if (fx) out.set('fx', fx);
    return '/book?' + out.toString();
  };
  document.addEventListener('click', (e) => {
    const b = e.target.closest && e.target.closest('[data-book]'); if (!b) return;
    e.preventDefault(); track2('book_click', { offer: OFFER }); location.href = bookUrl();
  }, true);
  let warmed = false;
  document.addEventListener('pointerdown', (e) => {
    if (warmed || !(e.target.closest && e.target.closest('[data-book]'))) return; warmed = true;
    ['/booking-v2/styles.v4.css', '/booking-v2/interactions.v5.js?v=10'].forEach((h) => { const l = document.createElement('link'); l.rel = 'prefetch'; l.href = h; document.head.appendChild(l); });
  }, { passive: true, capture: true });

  /* ---------- before/after row: dots follow the swipe position and jump to a pair ---------- */
  const baRow = $('#lhStories'), baDots = $('#lhBaDots');
  if (baRow && baDots) {
    const pairs = $$('li', baRow);
    pairs.forEach((li, i) => { const d = document.createElement('button'); d.type = 'button'; d.setAttribute('aria-label', 'Show result ' + (i + 1)); baDots.appendChild(d); d.addEventListener('click', () => baRow.scrollTo({ left: pairs[i].offsetLeft - pairs[0].offsetLeft, behavior: reduce ? 'auto' : 'smooth' })); });
    const dots = $$('button', baDots);
    const baSync = () => {
      const max = baRow.scrollWidth - baRow.clientWidth, base = pairs[0].offsetLeft;
      let best = 0, bd = 1e9;
      pairs.forEach((li, i) => { const d = Math.abs(li.offsetLeft - base - baRow.scrollLeft); if (d < bd) { bd = d; best = i; } });
      if (max > 0 && baRow.scrollLeft >= max - 2) best = pairs.length - 1;
      dots.forEach((d, i) => { d.classList.toggle('on', i === best); d.setAttribute('aria-current', i === best ? 'true' : 'false'); });
    };
    baRow.addEventListener('scroll', baSync, { passive: true }); window.addEventListener('resize', baSync); baSync();
  }

  /* ---------- quiz: line-art teeth that shift on hover / selection (same behaviour as movesuk.com/pages/clear-aligners) ---------- */
  const qOpts = $('#lhOpts');
  if (qOpts) {
    const T = [['c1', 15.3, 13, 17, 24, 1], ['l1', 29.8, 12, 18.5, 21.5, 0], ['i1', 43.3, 16, 16, 26, 0], ['i2', 60.8, 16, 16, 26, 0], ['l2', 78.3, 12, 18.5, 21.5, 0], ['c2', 91.8, 13, 17, 24, 1]];
    const LOW = [38.5, 49.5, 60.5, 71.5];
    const C = { drift: { l2: [4, 1.5, 9, 1], c2: [2, 0, 0] }, gaps: { c1: [-3, 0, 0], l1: [-2.2, 0, 0], i1: [-1.6, 0, 0, 1], i2: [1.6, 0, 0, 1], l2: [2.2, 0, 0], c2: [3, 0, 0] }, crowd: { l1: [2.5, 1, -10, 1], i1: [0, 0, -3], i2: [-1.5, 1.5, 7, 1] }, bite: { i1: [0, 0, -3], l2: [-1, 0, 5], low: [-5, -3, 0, 1] }, unsure: {} };
    const f = (n) => Math.round(n * 10) / 10;
    const up = (x, m, w, hh, can) => { const y0 = m - 8, y1 = m + hh, t = 0.6, r = 3;
      return can ? 'M' + f(x) + ' ' + f(y0) + 'H' + f(x + w) + 'L' + f(x + w - t) + ' ' + f(y1 - 6) + 'Q' + f(x + w - 1) + ' ' + f(y1 - 2) + ' ' + f(x + w / 2 + 1) + ' ' + f(y1) + 'Q' + f(x + w / 2) + ' ' + f(y1 + 0.6) + ' ' + f(x + w / 2 - 1) + ' ' + f(y1) + 'Q' + f(x + 1) + ' ' + f(y1 - 2) + ' ' + f(x + t) + ' ' + f(y1 - 6) + 'Z'
        : 'M' + f(x) + ' ' + f(y0) + 'H' + f(x + w) + 'L' + f(x + w - t) + ' ' + f(y1 - r) + 'Q' + f(x + w - t) + ' ' + f(y1) + ' ' + f(x + w - t - r) + ' ' + f(y1) + 'H' + f(x + t + r) + 'Q' + f(x + t) + ' ' + f(y1) + ' ' + f(x + t) + ' ' + f(y1 - r) + 'Z'; };
    const lo = (x) => { const y = 36, w = 10, r = 3; return 'M' + x + ' 60V' + (y + r) + 'Q' + x + ' ' + y + ' ' + (x + r) + ' ' + y + 'H' + (x + w - r) + 'Q' + (x + w) + ' ' + y + ' ' + (x + w) + ' ' + (y + r) + 'V60Z'; };
    const gumLine = 'M15.3 20.5' + T.map((t) => 'L' + f(t[1]) + ' ' + f(t[3] + 3.5) + 'Q' + f(t[1] + t[2] / 2) + ' ' + f(t[3] - 4.5) + ' ' + f(t[1] + t[2]) + ' ' + f(t[3] + 3.5)).join('');
    const svg = (c) => { const m = C[c] || {}, bite = c === 'bite'; const st = (v) => (v && v[3] ? ' data-hl' : '') + (v ? ' style="--x:' + v[0] + ';--y:' + v[1] + ';--r:' + v[2] + '"' : '');
      let h = '<svg viewBox="8 4 104 52" preserveAspectRatio="xMaxYMid meet" class="lh-tth' + (c === 'unsure' ? ' is-scan' : '') + '" aria-hidden="true" focusable="false">';
      if (bite) h += '<g class="tt"' + st(m.low) + '>' + LOW.map((x) => '<path d="' + lo(x) + '"/>').join('') + '</g><path class="gum" d="M0 70V49Q60 58 120 49V70Z"/><path class="gl" d="M30 51.5Q60 56 90 51.5"/>';
      h += T.map((t) => '<g class="tt"' + st(m[t[0]]) + '><path d="' + up(t[1], t[3], t[2], t[4], t[5]) + '"/></g>').join('');
      h += '<path class="gum" d="M0 22L' + gumLine.slice(1) + 'L120 22V0H0Z"/><path class="gl" d="' + gumLine + '"/>';
      if (c === 'unsure') h += '<line class="scan" x1="0" y1="12" x2="0" y2="46"/>';
      return h + '</svg>'; };
    const KIND = { refresh: 'drift', lite: 'gaps', core: 'crowd', complete: 'bite', unsure: 'unsure' };
    $$('.lh-opt', qOpts).forEach((o) => {
      const old = $('.lh-teeth', o); if (old) old.remove();
      const t = document.createElement('span'); t.className = 'lh-tv'; t.setAttribute('aria-hidden', 'true');
      t.innerHTML = svg(KIND[$('input', o).value] || 'unsure'); o.appendChild(t);
    });
    // idle: the teeth "breathe" one after another until the visitor interacts; paused while off-screen
    if (!reduce) {
      let seen = true, woke = false; const sync = () => qOpts.classList.toggle('is-idle', seen && !woke);
      const wake = () => { woke = true; sync(); };
      ['pointerenter', 'focusin', 'change'].forEach((ev) => qOpts.addEventListener(ev, wake, { once: true }));
      if ('IntersectionObserver' in window) new IntersectionObserver(([e]) => { seen = e.isIntersecting; sync(); }).observe(qOpts);
      sync();
    }
  }
})();
