import fs from 'node:fs';
import path from 'node:path';
import type { Metadata } from 'next';
import Script from 'next/script';

const URL = 'https://movesuk.com/clear-aligners-uk';
const TITLE = 'Clear Aligners UK | Dentist-Led, From £995 | MOVES';
const DESCRIPTION =
  'Dentist-led clear aligners in the UK from £995. Free video consultation, 3D scan and fitting in person in London, whitening and retainers included. Book with MOVES.';

export const metadata: Metadata = {
  title: TITLE,
  description: DESCRIPTION,
  keywords: [
    'clear aligners UK',
    'clear aligners London',
    'invisible braces UK',
    'dentist-led aligners',
    'teeth straightening London',
    'aligners from £995',
    'free aligner consultation',
    'MOVES aligners',
  ],
  alternates: { canonical: URL },
  robots: { index: true, follow: true, googleBot: { index: true, follow: true, 'max-image-preview': 'large' } },
  openGraph: {
    type: 'website',
    siteName: 'MOVES',
    locale: 'en_GB',
    url: URL,
    title: TITLE,
    description: DESCRIPTION,
    images: [{ url: 'https://movesuk.com/landing-hero-2/img/hero.webp', width: 1568, height: 882, alt: 'MOVES clear aligners: a confident smile' }],
  },
  twitter: { card: 'summary_large_image', title: TITLE, description: DESCRIPTION, images: ['https://movesuk.com/landing-hero-2/img/hero.webp'] },
};

/** Structured data. Every fact here is stated on the page itself (price, dentist, FAQ answers). */
const FAQ: Array<[string, string]> = [
  ['You’re new. Why should I trust you?', 'Every plan is signed by Dr Amir Hussain, a qualified dentist, every price is published, and the consultation is free. If aligners can’t do it, we’ll tell you before you pay a thing.'],
  ['How do I know if aligners are right for me?', 'Book a free video call with our team. If aligners could work, you’ll see the dentist in person for a scan. The dentist decides and signs your plan.'],
  ['How long does treatment take?', 'It depends on your teeth. Your dentist will tell you on the call.'],
  ['Do I need to see a dentist in person?', 'Yes. If aligners could work, you’ll see the dentist in person in London for your 3D scan and fitting. After that, we check in with every new tray.'],
  ['Do they hurt?', 'Expect some pressure for a day or two as each new tray settles in. It’s normal, and your team is there if it feels like more.'],
  ['What do I actually have to do?', 'Wear your trays around 22 hours a day, swap to the next tray on schedule, and reply to your check-ins.'],
  ['Is whitening really included?', 'Yes. Whitening and retainers are included in every Move, at every price.'],
  ['How do I start?', 'Book a free video consultation. It takes 2 minutes, and there’s no obligation.'],
];
const JSON_LD = {
  '@context': 'https://schema.org',
  '@graph': [
    { '@type': 'Organization', '@id': 'https://movesuk.com/#org', name: 'MOVES', url: 'https://movesuk.com', logo: 'https://movesuk.com/results-a/assets/logos/moves-logo-ink.svg', areaServed: { '@type': 'Country', name: 'United Kingdom' } },
    { '@type': 'WebPage', '@id': `${URL}#page`, url: URL, name: TITLE, description: DESCRIPTION, inLanguage: 'en-GB', isPartOf: { '@id': 'https://movesuk.com/#org' }, primaryImageOfPage: 'https://movesuk.com/landing-hero-2/img/hero.webp' },
    {
      '@type': 'Product',
      name: 'MOVES clear aligners',
      description: 'Dentist-led clear aligners with a free video consultation, 3D scan and fitting in London, whitening and retainers included.',
      brand: { '@type': 'Brand', name: 'MOVES' },
      image: 'https://movesuk.com/landing-hero-2/img/hero.webp',
      offers: { '@type': 'AggregateOffer', priceCurrency: 'GBP', lowPrice: '995', offerCount: 4, url: URL, availability: 'https://schema.org/InStock' },
    },
    { '@type': 'FAQPage', mainEntity: FAQ.map(([q, a]) => ({ '@type': 'Question', name: q, acceptedAnswer: { '@type': 'Answer', text: a } })) },
  ],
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
      <link rel="preload" as="font" type="font/woff2" href="/landing-hero-2/fonts/FunnelSans-var.woff2" crossOrigin="anonymous" />
      <link rel="stylesheet" href="/landing-hero-2/h2.css" />
      <link rel="preload" as="image" href="/landing-hero-2/img/hero.webp" type="image/webp" fetchPriority="high" />
      <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: JSON.stringify(JSON_LD).replace(/</g, '\\u003c') }} />
      <div id="main" className="lh" dangerouslySetInnerHTML={{ __html: markup }} />
      <Script src="/landing-hero-2/h2.js" strategy="afterInteractive" />
    </>
  );
}
