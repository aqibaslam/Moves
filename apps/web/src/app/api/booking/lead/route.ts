import { NextResponse } from 'next/server';

import { saveBookingLead } from '@/lib/booking/ghl';
import { bookingLeadSchema } from '@/lib/booking/types';

/**
 * Saves booking details to the CRM, including unsubmitted ones. Public and unauthenticated, so it
 * accepts same-site requests only and caps attempts per address. The cap is per
 * server instance: it slows abuse, it does not stop a determined sender.
 */
const LIMIT = 30;
const WINDOW_MS = 10 * 60_000;
const hits = new Map<string, { count: number; resetAt: number }>();

function limited(key: string): boolean {
  const now = Date.now();
  if (hits.size > 5_000) hits.clear();
  const entry = hits.get(key);
  if (!entry || entry.resetAt < now) {
    hits.set(key, { count: 1, resetAt: now + WINDOW_MS });
    return false;
  }
  entry.count += 1;
  return entry.count > LIMIT;
}

export async function POST(request: Request) {
  const origin = request.headers.get('origin');
  if (!origin || new URL(origin).host !== request.headers.get('host')) {
    return NextResponse.json({ ok: false }, { status: 403 });
  }
  if (limited(request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() ?? 'unknown')) {
    return NextResponse.json({ ok: false }, { status: 429 });
  }

  const parsed = bookingLeadSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ ok: false }, { status: 400 });

  try {
    const { opportunityId } = await saveBookingLead(parsed.data);
    return NextResponse.json({ ok: true, opportunityId: opportunityId ?? null });
  } catch (err) {
    // The visitor carries on either way: confirming the booking saves them again.
    console.error('[booking] saving the lead failed', err);
    return NextResponse.json({ ok: false }, { status: 502 });
  }
}
