import fs from 'node:fs';
import path from 'node:path';
import type { Metadata } from 'next';
import Script from 'next/script';

export const metadata: Metadata = {
  title: 'Clear Aligners UK | Dentist-Led, From £995 | MOVES',
  description:
    'Dentist-led clear aligners in the UK from £995. Free video consultation, 3D scan and fitting in person, whitening and retainers included. Book with MOVES.',
  alternates: { canonical: 'https://movesuk.com/clear-aligners-uk' },
  robots: { index: true, follow: true },
};

/**
 * Ads landing page "Hero 2", built from the Figma file "Development – Ads
 * landings" (node 1:2160, desktop 1440 + mobile 390). Static markup +
 * public/landing-hero-2/{markup.html,h2.css,h2.js} to match the house pattern
 * of /bf-sale-pdp and /landing-page. Booking goes to /book (GoHighLevel).
 * Publicly reachable: see isGateExempt in src/proxy.ts.
 *
 * Display font: Season Mix once licensed (see the note at the top of h2.css);
 * until then Glacial Indifference from the (campaign) layout.
 */
export default function LandingHero2Page() {
  const markup = fs.readFileSync(path.join(process.cwd(), 'public', 'landing-hero-2', 'markup.html'), 'utf8');
  return (
    <>
      <link rel="preload" as="font" type="font/woff2" href="/landing-hero-2/fonts/SeasonMix-Regular.woff2" crossOrigin="anonymous" />
      <link rel="preload" as="font" type="font/woff2" href="/landing-hero-2/fonts/SeasonMix-Medium.woff2" crossOrigin="anonymous" />
      <link rel="preload" as="font" type="font/woff2" href="/landing-hero-2/fonts/SeasonMix-SemiBold.woff2" crossOrigin="anonymous" />
      <link rel="preload" as="font" type="font/woff2" href="/landing-hero-2/fonts/SeasonMix-Bold.woff2" crossOrigin="anonymous" />
      <link rel="stylesheet" href="/landing-hero-2/h2.css" />
      <link rel="preload" as="image" href="/landing-hero-2/img/hero.png" fetchPriority="high" />
      <link rel="stylesheet" href="/video-slider/video-slider.css" />
      <div id="main" className="lh" dangerouslySetInnerHTML={{ __html: markup }} />
      <Script src="/landing-hero-2/h2.js" strategy="afterInteractive" />
    </>
  );
}
