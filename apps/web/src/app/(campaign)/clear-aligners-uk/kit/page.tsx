import type { Metadata } from 'next';

export const metadata: Metadata = {
  title: 'Hero 2 — component kit',
  robots: { index: false, follow: false, nocache: true },
};

const BUTTONS: Array<{ label: string; cls: string; note: string }> = [
  { label: 'Book a free consultation', cls: 'lh-btn', note: 'Primary · coral · lift + sheen on hover, squish on press' },
  { label: 'Book a free consultation', cls: 'lh-btn" data-pulse="1', note: 'Primary with attention pulse (hero + final CTA)' },
  { label: 'Book a free consultation', cls: 'lh-btn lh-btn--dark', note: 'Dark' },
  { label: 'Book a free consultation', cls: 'lh-btn lh-btn--light', note: 'Light (on photography / nav)' },
  { label: 'Learn more', cls: 'lh-btn lh-btn--ghost', note: 'Ghost' },
  { label: 'Book a free consultation', cls: 'lh-btn lh-btn--sm', note: 'Small · 38px nav size' },
];

/**
 * Visual reference for every Hero 2 component style: buttons, pill, price
 * chip, accordion and the motion rules. Uses the same h2.css as the page.
 */
export default function Hero2KitPage() {
  const html = `
<div class="lh-in lh-sec">
  <p class="lh-eyebrow">Hero 2 · component kit</p>
  <h1 class="lh-h2">Buttons, pills and motion.</h1>
  <p class="lh-lede" style="margin-top:16px">Display font variable: <code>--lh-display</code> (Season Mix once licensed, Glacial Indifference until then). Body: Public Sans.</p>

  <h2 class="lh-h2" style="font-size:1.75rem;margin:56px 0 24px">Buttons</h2>
  <div style="display:grid;gap:20px">
    ${BUTTONS.map((b) => `<div style="display:flex;align-items:center;gap:24px;flex-wrap:wrap;padding:20px;border-radius:20px;background:${b.cls.includes('light') ? 'var(--lh-ink)' : 'var(--lh-stone)'}"><a href="#" class="${b.cls}">${b.label}</a><span style="font-size:.8125rem;color:${b.cls.includes('light') ? '#fff' : 'var(--lh-muted)'}">${b.note}</span></div>`).join('')}
  </div>

  <h2 class="lh-h2" style="font-size:1.75rem;margin:56px 0 24px">Pills and chips</h2>
  <div style="display:flex;gap:16px;flex-wrap:wrap;align-items:center">
    <span class="lh-pill"><i class="lh-dot"></i>Up to 50% off · Limited-time offer</span>
    <span class="lh-save">SAVE £995</span>
    <span class="lh-tag">We see you in person</span>
    <span class="lh-tick"><svg viewBox="0 0 12 12" aria-hidden="true"><path d="M2.5 6.4l2.3 2.3 4.7-5"/></svg></span>
    <span class="lh-ic lh-ic--y" style="transform:none"><svg viewBox="0 0 12 12" aria-hidden="true"><path d="M2.5 6.4l2.3 2.3 4.7-5"/></svg></span>
    <span class="lh-ic lh-ic--n" style="transform:none"><svg viewBox="0 0 12 12" aria-hidden="true"><path d="M3 3l6 6M9 3l-6 6"/></svg></span>
  </div>

  <h2 class="lh-h2" style="font-size:1.75rem;margin:56px 0 24px">Accordion</h2>
  <div id="lhFaq">
    <div class="lh-q open"><button type="button" aria-expanded="true">Do they hurt?<span class="lh-plus" aria-hidden="true"></span></button><div class="lh-qa"><div><p>Expect some pressure for a day or two as each new tray settles in.</p></div></div></div>
    <div class="lh-q"><button type="button" aria-expanded="false">How long does treatment take?<span class="lh-plus" aria-hidden="true"></span></button><div class="lh-qa"><div><p>It depends on your teeth. Your dentist will tell you on the call.</p></div></div></div>
  </div>

  <h2 class="lh-h2" style="font-size:1.75rem;margin:56px 0 24px">Motion rules</h2>
  <ul style="display:grid;gap:8px;font-size:.9375rem;color:var(--lh-muted);line-height:1.5">
    <li>Only <b>transform</b> and <b>opacity</b> animate (accordion height uses a grid-row transition).</li>
    <li>Durations: 180ms fast · 320ms base · 700ms slow. Easing: <code>cubic-bezier(0.22, 1, 0.36, 1)</code>.</li>
    <li>Scroll reveals fade up 28px, staggered 90ms. Loops pause when off-screen.</li>
    <li><code>prefers-reduced-motion</code> turns every animation off and shows content immediately.</li>
  </ul>
</div>`;
  return <div id="main" className="lh" dangerouslySetInnerHTML={{ __html: html }} />;
}
