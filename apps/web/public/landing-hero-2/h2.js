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

  /* ---------- how it works: auto-advancing steps ---------- */
  const steps = $$('#lhSteps .lh-step');
  if (steps.length) {
    let cur = 0, timer = 0;
    const show = (i) => { cur = i; steps.forEach((s, k) => { const on = k === i; s.classList.remove('on'); void s.offsetWidth; s.classList.toggle('on', on); s.setAttribute('aria-selected', on); }); };
    const auto = () => { clearInterval(timer); if (reduce) return; timer = setInterval(() => show((cur + 1) % steps.length), 5000); };
    steps.forEach((s, i) => s.addEventListener('click', () => { show(i); auto(); }));
    const box = $('.lh-how'); if (box && 'IntersectionObserver' in window) new IntersectionObserver((es) => es.forEach((e) => (e.isIntersecting ? auto() : clearInterval(timer)))).observe(box); else auto();
  }

  /* ---------- prices: mobile tabs ---------- */
  const cards = $$('#lhCards .lh-pc'), tabs = $$('#lhTabs button'), thumb = $('#lhTabs i');
  const pick = (i) => { cards.forEach((c, k) => c.classList.toggle('on', k === i)); tabs.forEach((t, k) => { t.classList.toggle('on', k === i); t.setAttribute('aria-selected', k === i); }); if (thumb) thumb.style.transform = `translateX(${i * 100}%)`; };
  tabs.forEach((t) => t.addEventListener('click', () => pick(+t.dataset.i))); if (tabs.length) pick(2);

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
    out.set('lp', VARIANT); out.set('offer', OFFER); out.set('from', '/clear-aligners-london');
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

  /* ---------- stories: tile opens the Drive video in the shared lightbox (.vsl-modal styles) ---------- */
  // Order = tile order. Confirm each Drive id belongs to the person named on its tile.
  const VIDEOS = ['1BuYxjdrcBfwAYxDeIRgJS7uoFW31eiSU', '1loIP2t7vziPUnALhZJqdcx6-XBlfA9yZ', '1jdUAaSyVYZ0Vmq-Z6Q5ajn_BxlvhcB4i', '1V-y8HP602xdsDvRe3MzjkbwqMKzLmjJN', '1862_8Zy8V1k-vBi5xQ2nfKxUqBhRoeD0'];
  let modal, frame, opener;
  const closeVideo = () => { if (!modal) return; modal.classList.remove('open'); modal.setAttribute('aria-hidden', 'true'); document.body.style.overflow = ''; const f = $('iframe', frame); if (f) f.remove(); if (opener) opener.focus({ preventScroll: true }); };
  const openVideo = (i, btn) => {
    if (!modal) {
      modal = document.createElement('div'); modal.className = 'vsl-modal'; modal.setAttribute('role', 'dialog'); modal.setAttribute('aria-modal', 'true'); modal.setAttribute('aria-hidden', 'true');
      modal.innerHTML = '<div class="vsl-frame"><span class="vsl-spin" aria-hidden="true"></span><button type="button" class="vsl-x" aria-label="Close video"><svg viewBox="0 0 20 20" aria-hidden="true"><path d="M5 5l10 10M15 5L5 15" stroke="currentColor" stroke-width="1.9" stroke-linecap="round"/></svg></button></div>';
      document.body.appendChild(modal); frame = $('.vsl-frame', modal);
      modal.addEventListener('click', (e) => { if (e.target === modal || e.target.closest('.vsl-x')) closeVideo(); });
      document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && modal.classList.contains('open')) closeVideo(); });
    }
    opener = btn; const old = $('iframe', frame); if (old) old.remove();
    frame.style.backgroundImage = `url(/video-slider/posters/video-${i + 1}.webp)`; frame.classList.add('is-loading');
    const f = document.createElement('iframe'); f.addEventListener('load', () => frame.classList.remove('is-loading'));
    f.src = `https://drive.google.com/file/d/${VIDEOS[i]}/preview`; f.title = 'MOVES video'; f.allow = 'autoplay; fullscreen; encrypted-media'; f.setAttribute('allowfullscreen', ''); frame.appendChild(f);
    modal.classList.add('open'); modal.setAttribute('aria-hidden', 'false'); document.body.style.overflow = 'hidden';
    const x = $('.vsl-x', modal); if (x) x.focus({ preventScroll: true });
    track2('video_open', { video_name: btn.dataset.name });
  };
  $$('.lh-story').forEach((b) => b.addEventListener('click', () => openVideo(+b.dataset.v, b)));
})();
