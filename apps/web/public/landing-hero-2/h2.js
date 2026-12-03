(() => {
  'use strict';
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => Array.from(r.querySelectorAll(s));
  const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;
  const root = $('.lh') || document.body;

  /* ---------- teeth icons ---------- */
  const TW = [14, 15, 17, 17, 15, 14];
  $$('svg[data-teeth]').forEach((svg) => {
    const hl = (svg.dataset.teeth || '').split(',').filter(Boolean).map(Number);
    const vb = svg.viewBox.baseVal;
    const gap = 3, total = TW.reduce((a, b) => a + b, 0) + gap * 5, sc = (vb.width - 4) / total;
    let x = 2, out = '';
    TW.forEach((w, i) => {
      const ww = w * sc, h = vb.height - 6;
      out += `<rect class="${hl.includes(i) ? 'hl' : ''}" x="${x.toFixed(1)}" y="3" width="${ww.toFixed(1)}" height="${h}" rx="${(ww / 2.6).toFixed(1)}" style="animation-delay:${i * 120}ms"/>`;
      x += ww + gap * sc;
    });
    svg.innerHTML = out;
    if (!svg.closest('.lh-opt') && !hl.length) svg.querySelectorAll('rect').forEach((r) => (r.style.strokeDasharray = '2 2'));
    if (svg.closest('.lh-opt') && !hl.length) svg.querySelectorAll('rect').forEach((r) => (r.style.strokeDasharray = '2 2'));
  });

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

  /* ---------- how it works: auto-advancing steps ---------- */
  const steps = $$('#lhSteps .lh-step');
  if (steps.length) {
    let cur = 0, timer = 0;
    const show = (i) => { cur = i; steps.forEach((s, k) => { const on = k === i; s.classList.remove('on'); void s.offsetWidth; s.classList.toggle('on', on); s.setAttribute('aria-selected', on); }); };
    const auto = () => { clearInterval(timer); if (reduce) return; timer = setInterval(() => show((cur + 1) % steps.length), 5000); };
    steps.forEach((s, i) => s.addEventListener('click', () => { show(i); auto(); }));
    const box = $('.lh-how'); if (box && 'IntersectionObserver' in window) new IntersectionObserver((es) => es.forEach((e) => (e.isIntersecting ? auto() : clearInterval(timer)))).observe(box); else auto();
  }

  /* ---------- prices: mobile tabs + countdown ---------- */
  const cards = $$('#lhCards .lh-pc'), tabs = $$('#lhTabs button'), thumb = $('#lhTabs i');
  const pick = (i) => { cards.forEach((c, k) => c.classList.toggle('on', k === i)); tabs.forEach((t, k) => { t.classList.toggle('on', k === i); t.setAttribute('aria-selected', k === i); }); if (thumb) thumb.style.transform = `translateX(${i * 100}%)`; };
  tabs.forEach((t) => t.addEventListener('click', () => pick(+t.dataset.i))); if (tabs.length) pick(2);
  const END = Date.parse('2026-12-31T23:59:59Z'), pad = (n) => String(n).padStart(2, '0');
  const cd = $('#lhCd');
  const tick = () => { if (!cd) return; let s = Math.max(0, Math.floor((END - Date.now()) / 1000));
    const d = Math.floor(s / 86400); s -= d * 86400; const h = Math.floor(s / 3600); s -= h * 3600; const m = Math.floor(s / 60); s -= m * 60;
    [['d', d], ['h', h], ['m', m], ['s', s]].forEach(([k, v]) => { const el = $(`[data-u="${k}"]`, cd); if (el) el.textContent = pad(v); }); };
  tick(); setInterval(tick, 1000);

  /* ---------- bento: "included" list cycles the highlight ---------- */
  const ev = $$('#lhEv li');
  if (ev.length && !reduce) { let n = 0; setInterval(() => { ev.forEach((l, i) => l.classList.toggle('hi', i === n % ev.length)); n++; }, 1800); }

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
    out.set('lp', VARIANT); out.set('offer', OFFER); out.set('from', '/landing-hero-2');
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
    ['/booking-v2/styles.v4.css', '/booking-v2/interactions.v5.js?v=4'].forEach((h) => { const l = document.createElement('link'); l.rel = 'prefetch'; l.href = h; document.head.appendChild(l); });
  }, { passive: true, capture: true });
})();
