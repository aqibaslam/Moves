/**
 * Next.js 16 renamed the `middleware` file convention to `proxy` — same
 * capability, clearer name. The exported function must be called `proxy`.
 *
 * Jobs:
 *   1. the pre-launch password wall on public pages
 *   2. a cheap signed-out redirect for /admin (the Moves staff dashboard)
 *
 * The dashboard check here only looks for the presence of Payload's auth
 * cookie. It is a fast path to avoid rendering a page we know will bounce —
 * NOT a security boundary. The real verification is payload.auth() in
 * app/(dashboard)/dashboard/layout.tsx, which validates the token against the
 * database. Never rely on this cookie check alone.
 */
import { NextResponse, type NextRequest } from 'next/server';

/** Shared with app/(frontend)/password/gate.ts. */
const GATE_COOKIE = 'moves_gate';
const GATE_TOKEN = 'unlocked';

/** Payload's default auth cookie (no cookiePrefix is configured). */
const AUTH_COOKIE = 'payload-token';
/** Storefront customer session — see lib/customer-session.ts (same name). */
const CUSTOMER_COOKIE = 'moves_customer';

function isGateExempt(pathname: string): boolean {
  return (
    pathname === '/password' ||
    pathname.startsWith('/password/') ||
    pathname === '/signup' ||
    pathname.startsWith('/signup/') ||
    pathname === '/pages/clear-aligners' ||
    // Styles and interaction bundles used by the two public acquisition
    // routes. Without these exemptions a fresh ad visitor receives the HTML
    // but the password page in place of the CSS/JS responses.
    pathname.startsWith('/results-a/') ||
    pathname.startsWith('/booking-v2/') ||
    // The paid lander's conversion path must remain reachable without the
    // review password. Its server actions are covered by the /api exemption.
    pathname === '/book' ||
    // Public ad landing page (updated design) and its static bundle.
    pathname === '/landing-page' ||
    pathname === '/bf-sale-pdp' ||
    pathname === '/landing-hero-2' ||
    pathname === '/clear-aligners-uk' ||
    // Crawlers must be able to read these without the review password.
    pathname === '/robots.txt' ||
    pathname === '/sitemap.xml' ||
    pathname.startsWith('/landing-hero-2/') ||
    pathname === '/aligner-lander' ||
    pathname === '/black-friday' ||
    pathname.startsWith('/landing-ads/') ||
    pathname.startsWith('/landing-bf/') ||
    pathname.startsWith('/video-slider/') ||
    pathname.startsWith('/zoom/') ||
    // Keep the compliance destinations linked in the paid lander's footer
    // available to visitors and ad-platform reviewers.
    pathname === '/terms' ||
    pathname === '/privacy' ||
    pathname === '/privacy-policy' ||
    pathname === '/contact' ||
    pathname === '/contact-us' ||
    pathname === '/lock' ||
    pathname.startsWith('/api') ||
    pathname.startsWith('/cms') ||
    pathname === '/login' ||
    pathname.startsWith('/admin') ||
    pathname.startsWith('/_next') ||
    pathname === '/favicon.ico'
  );
}

/**
 * The Black Friday offer ends at 23:59:59 UK time on 30 Nov 2026 (UK is on GMT in November, so that is
 * 23:59:59 UTC). From then on the campaign URLs show the standard full-price landing page.
 */
const BLACK_FRIDAY_ENDS_AT = Date.parse('2026-11-30T23:59:59Z');

export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if ((pathname === '/bf-sale-pdp' || pathname === '/aligner-lander' || pathname === '/black-friday') && Date.now() > BLACK_FRIDAY_ENDS_AT) {
    const to = request.nextUrl.clone();
    to.pathname = '/landing-page';
    return NextResponse.redirect(to);
  }

  if (pathname === '/privacy' || pathname === '/contact') {
    const to = request.nextUrl.clone();
    to.pathname = pathname === '/privacy' ? '/privacy-policy' : '/contact-us';
    return NextResponse.redirect(to);
  }

  /*
   * The public home entry is the clear aligners landing page. Preserve campaign
   * query parameters when redirecting so acquisition attribution is not lost.
   * After signup, the customer cookie allows the intended welcome return.
   */
  if (pathname === '/') {
    const justSignedUp = request.nextUrl.searchParams.get('welcome') === '1' && Boolean(request.cookies.get(CUSTOMER_COOKIE));
    if (!justSignedUp) {
      const to = request.nextUrl.clone();
      to.pathname = '/clear-aligners-uk';
      return NextResponse.redirect(to);
    }
  }

  if (!isGateExempt(pathname)) {
    const unlocked = request.cookies.get(GATE_COOKIE)?.value === GATE_TOKEN;
    if (!unlocked) {
      const to = request.nextUrl.clone();
      to.pathname = '/password';
      to.search = '';
      to.searchParams.set('from', pathname + request.nextUrl.search);
      return NextResponse.redirect(to);
    }
  }

  if (pathname.startsWith('/admin') && !request.cookies.get(AUTH_COOKIE)) {
    const to = request.nextUrl.clone();
    to.pathname = '/login';
    to.search = '';
    to.searchParams.set('next', pathname);
    return NextResponse.redirect(to);
  }

  const response = NextResponse.next();

  // Paid acquisition pages should never enter a search index. Metadata adds a
  // robots meta tag; this response header also protects non-HTML fetches and
  // remains effective if the page markup changes later.
  if (pathname === '/pages/clear-aligners' || pathname === '/book') {
    response.headers.set('X-Robots-Tag', 'noindex, nofollow, noarchive, nosnippet');
  }

  return response;
}

export const config = {
  matcher: [
    /*
     * Everything except static assets and images — those never need a session
     * and running this on them wastes latency on every page load.
     */
    '/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp|avif|woff2?)$).*)',
  ],
};
