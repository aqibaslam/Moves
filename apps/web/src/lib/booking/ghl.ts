/**
 * GoHighLevel (HighLevel) API v2 client — SERVER ONLY.
 *
 * Holds the Private Integration Token and talks to the LeadConnector API on
 * behalf of the booking flow. Never import this from a client component; the
 * `server-only` guard makes that a build error.
 *
 * When the GHL_* env vars are absent the client runs in STUB mode and returns
 * realistic mock availability so the whole wizard is demoable before the CRM
 * is wired in. Drop the three env vars in and it switches to live with no code
 * change.
 */
import 'server-only';

import {
  CONSULT_MINUTES,
  type AvailabilityDay,
  type BookingConfirmation,
  type BookingLead,
  type BookingSubmit,
  type SlotTime,
} from './types';

const BASE = 'https://services.leadconnectorhq.com';
const API_VERSION = '2021-04-15';
const CLINIC_TZ = 'Europe/London';

/** How far ahead to offer slots, and the earliest notice we require. */
const WINDOW_DAYS = 21;
const MIN_NOTICE_MINUTES = 90;

// HighLevel requires the custom-field id in contact writes. These ids belong
// to the MOVES location and deliberately keep paid-click attribution on the
// contact record, where the CRM and reporting workflows can use it.
const CONTACT_FIELDS = {
  age: 'VYxeTGV3eF44hoa5RhW3',
  concern: '2Fz3hkmcnfOSXPBAqjka',
  referralCode: '6hF8nEQmt1iF52WRPZVV',
  landingPageVariant: 'x0zJThFPdbLAgf4yvWym',
  utmSource: 'XxBJvQy4MctoR418cTI3',
  utmMedium: 'RT21TVHaBBers7PzJYQi',
  utmCampaign: 'EK10nCzAMHJ2eMHkh6T2',
  utmContent: 'wAQyQShzU40wjkRxIwTG',
  utmTerm: 'cJxwx2hkW7fOih2Gz8oy',
  fbclid: 'MIKFJGvvpy2AeYWMHuaV',
} as const;

const OPTIONAL_META_FIELDS = {
  fbc: () => process.env.GHL_META_FBC_FIELD_ID,
  fbp: () => process.env.GHL_META_FBP_FIELD_ID,
  sourceUrl: () => process.env.GHL_META_SOURCE_URL_FIELD_ID,
} as const;

interface GhlConfig {
  token?: string;
  calendarId?: string;
  locationId?: string;
  live: boolean;
}

function config(): GhlConfig {
  const token = process.env.GHL_API_TOKEN;
  const calendarId = process.env.GHL_CALENDAR_ID;
  const locationId = process.env.GHL_LOCATION_ID;
  return { token, calendarId, locationId, live: Boolean(token && calendarId && locationId) };
}

/** True when real GHL credentials are configured. */
export function isLive(): boolean {
  return config().live;
}

export class BookingConflictError extends Error {
  constructor() {
    super('The selected time is no longer available.');
    this.name = 'BookingConflictError';
  }
}

export function isBookingConflict(error: unknown): error is BookingConflictError {
  return error instanceof BookingConflictError;
}

// ── Label formatting (always in clinic tz) ───────────────────────────────────

const timeFmt = new Intl.DateTimeFormat('en-GB', {
  timeZone: CLINIC_TZ,
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
});
const weekdayFmt = new Intl.DateTimeFormat('en-GB', { timeZone: CLINIC_TZ, weekday: 'short' });
const dayFmt = new Intl.DateTimeFormat('en-GB', { timeZone: CLINIC_TZ, day: 'numeric', month: 'short' });
const longFmt = new Intl.DateTimeFormat('en-GB', {
  timeZone: CLINIC_TZ,
  weekday: 'long',
  day: 'numeric',
  month: 'long',
});

function timeLabel(d: Date): string {
  return timeFmt.format(d);
}

/** "YYYY-MM-DD" for a given instant, in clinic tz. */
function dateKey(d: Date): string {
  // en-CA formats as YYYY-MM-DD.
  return new Intl.DateTimeFormat('en-CA', { timeZone: CLINIC_TZ }).format(d);
}

/** Human summary, e.g. "Wednesday 12 August at 09:00". */
export function describeWhen(startISO: string): string {
  const d = new Date(startISO);
  return `${longFmt.format(d)} at ${timeLabel(d)}`;
}

// ── Public API ────────────────────────────────────────────────────────────────

/**
 * Available consultation slots for the next {@link WINDOW_DAYS} days, grouped
 * by day. Falls back to mock data when GHL is not configured.
 */
export async function getFreeSlots(): Promise<AvailabilityDay[]> {
  const now = new Date();
  const start = new Date(now.getTime() + MIN_NOTICE_MINUTES * 60 * 1000);
  const end = new Date(now.getTime() + WINDOW_DAYS * 24 * 60 * 60 * 1000);

  const { live } = config();
  const instants = live ? await fetchLiveSlots(start, end) : buildStubSlots(start, end);
  return groupByDay(instants).slice(0, 3);
}

/**
 * Upsert the contact and book the appointment. Returns a confirmation. In stub
 * mode this succeeds without touching any network.
 */
export async function createBooking(input: BookingSubmit): Promise<BookingConfirmation> {
  const startISO = input.slotStart;
  const endISO = new Date(new Date(startISO).getTime() + CONSULT_MINUTES * 60 * 1000).toISOString();
  const when = describeWhen(startISO);

  if (!config().live) {
    return {
      appointmentId: `stub-${dateKey(new Date(startISO))}-${new Date(startISO).getTime()}`,
      startISO,
      when,
      meetingUrl: null,
      stub: true,
    };
  }

  const contactId = await upsertContact(input);
  const appointment = await createAppointment(contactId, startISO, endISO);

  return {
    appointmentId: appointment.id,
    contactId,
    startISO,
    when,
    meetingUrl: appointment.meetingUrl ?? null,
    stub: false,
  };
}

/** GHL tags for a campaign/offer id: lowercase slug only, so a hostile value
 *  can never inject arbitrary tags. */
function offerTags(offer?: string): string[] {
  const slug = (offer ?? '').toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 60);
  return slug ? [slug] : [];
}

export interface LeadInput {
  email: string;
  /** Campaign/offer id, e.g. "black-friday-2026". */
  offer?: string;
  utmSource?: string;
  utmMedium?: string;
  utmCampaign?: string;
  utmContent?: string;
  utmTerm?: string;
  fbclid?: string;
  fbc?: string;
  fbp?: string;
  eventSourceUrl?: string;
  landingPageVariant?: string;
  trackingConsent?: boolean;
  /** Welcome email to send (once per contact) after the lead is saved. */
  welcome?: ContactEmail;
}

/**
 * Email-only lead capture (e.g. the Black Friday popup). Upserts the contact
 * by email in GoHighLevel and tags it so a workflow can send the offer email.
 * In stub mode (no GHL_* env vars) it succeeds without touching the network.
 */
export async function createLead(
  input: LeadInput,
): Promise<{ stub: boolean; contactId?: string; emailed?: boolean }> {
  const { locationId, live } = config();
  if (!live) return { stub: true };

  const customFields = [
    field(CONTACT_FIELDS.landingPageVariant, input.landingPageVariant),
    field(CONTACT_FIELDS.utmSource, input.utmSource),
    field(CONTACT_FIELDS.utmMedium, input.utmMedium),
    field(CONTACT_FIELDS.utmCampaign, input.utmCampaign),
    field(CONTACT_FIELDS.utmContent, input.utmContent),
    field(CONTACT_FIELDS.utmTerm, input.utmTerm),
    field(CONTACT_FIELDS.fbclid, input.fbclid),
    optionalField(OPTIONAL_META_FIELDS.fbc(), input.fbc),
    optionalField(OPTIONAL_META_FIELDS.fbp(), input.fbp),
    optionalField(OPTIONAL_META_FIELDS.sourceUrl(), input.eventSourceUrl),
  ].filter((value): value is { id: string; field_value: string } => Boolean(value));

  // Retried (network errors, 429, 5xx) so a brief GHL hiccup doesn't lose a signup.
  const res = await fetchWithRetry(`${BASE}/contacts/upsert`, {
    method: 'POST',
    headers: headers(),
    cache: 'no-store',
    body: JSON.stringify({
      locationId,
      email: input.email,
      source: input.utmSource ? `MOVES paid landing · ${input.utmSource}` : 'MOVES website email capture',
      tags: [
        'email-lead',
        'marketing-email-consent',
        input.utmSource ? 'paid-landing' : 'website',
        ...(input.trackingConsent ? ['meta-consented'] : []),
        ...offerTags(input.offer),
      ],
      customFields,
    }),
  });
  if (!res.ok) {
    throw new Error(`GHL lead upsert failed: ${res.status} ${await safeText(res)}`);
  }
  const data = (await res.json()) as { contact?: { id?: string; tags?: string[] }; id?: string; new?: boolean };
  const contactId = data.contact?.id ?? data.id;

  // The GHL welcome-email workflow starts when the tag `email-lead` is *added*. For someone who already
  // has the tag (a repeat signup, or a contact that was created before the workflow existed) nothing
  // would fire, so take the tag off and put it back on to start the workflow again.
  if (contactId && data.new === false) {
    try {
      await removeContactTags(contactId, [LEAD_TRIGGER_TAG]);
      // GHL ignores a tag that is removed and re-added within the same instant, so give it a moment.
      await new Promise((r) => setTimeout(r, 2500));
      await addContactTags(contactId, [LEAD_TRIGGER_TAG]);
    } catch (err) {
      console.error('[lead] could not re-trigger the welcome workflow', err);
    }
  }

  let emailed = false;
  if (input.welcome && contactId && !(data.contact?.tags ?? []).includes(WELCOME_SENT_TAG)) {
    // Best-effort: the lead is already saved, so a mail problem must not fail
    // the signup. The outcome is tagged on the contact so it is visible in GHL.
    try {
      await sendContactEmail(contactId, input.welcome);
      emailed = true;
      await addContactTags(contactId, [WELCOME_SENT_TAG]);
    } catch (err) {
      console.error('[lead] welcome email failed', err);
      await addContactTags(contactId, [WELCOME_FAILED_TAG]).catch(() => undefined);
    }
  }
  return { stub: false, contactId, emailed };
}

/** fetch with up to 3 attempts on network errors, 429 and 5xx (short backoff). */
async function fetchWithRetry(url: string, init: RequestInit, attempts = 3): Promise<Response> {
  let lastError: unknown;
  for (let i = 0; i < attempts; i++) {
    try {
      const res = await fetch(url, init);
      if (res.status !== 429 && res.status < 500) return res;
      lastError = new Error(`HTTP ${res.status}`);
      if (i === attempts - 1) return res;
    } catch (err) {
      lastError = err;
      if (i === attempts - 1) throw err;
    }
    await new Promise((r) => setTimeout(r, 400 * (i + 1)));
  }
  throw lastError;
}

const LEAD_TRIGGER_TAG = 'email-lead';
const WELCOME_SENT_TAG = 'welcome-email-sent';
const WELCOME_FAILED_TAG = 'welcome-email-failed';

export interface ContactEmail {
  subject: string;
  html: string;
  text: string;
}

/**
 * Send an email to a contact through GoHighLevel (Conversations API), so it
 * lands in the contact's conversation history and uses the sub-account's own
 * sending domain. Needs the conversations/message.write scope on the token.
 */
async function sendContactEmail(contactId: string, email: ContactEmail): Promise<void> {
  const from = process.env.GHL_EMAIL_FROM?.trim();
  const res = await fetch(`${BASE}/conversations/messages`, {
    method: 'POST',
    headers: headers(),
    cache: 'no-store',
    body: JSON.stringify({
      type: 'Email',
      contactId,
      subject: email.subject,
      html: email.html,
      message: email.text,
      ...(from ? { emailFrom: from } : {}),
    }),
  });
  if (!res.ok) {
    throw new Error(`GHL send email failed: ${res.status} ${await safeText(res)}`);
  }
}

async function addContactTags(contactId: string, tags: string[]): Promise<void> {
  const res = await fetch(`${BASE}/contacts/${encodeURIComponent(contactId)}/tags`, {
    method: 'POST',
    headers: headers(),
    cache: 'no-store',
    body: JSON.stringify({ tags }),
  });
  if (!res.ok) {
    throw new Error(`GHL tag write failed: ${res.status} ${await safeText(res)}`);
  }
}

async function removeContactTags(contactId: string, tags: string[]): Promise<void> {
  const res = await fetch(`${BASE}/contacts/${encodeURIComponent(contactId)}/tags`, {
    method: 'DELETE',
    headers: headers(),
    cache: 'no-store',
    body: JSON.stringify({ tags }),
  });
  if (!res.ok) {
    throw new Error(`GHL tag remove failed: ${res.status} ${await safeText(res)}`);
  }
}

export interface LiveAppointment {
  id: string;
  contactId: string | null;
  startISO: string;
  endISO: string | null;
  meetingUrl: string | null;
  status: string;
}

export interface LifecycleContact {
  id: string;
  email: string | null;
  phone: string | null;
  firstName: string | null;
  lastName: string | null;
  trackingConsent: boolean;
  fbc: string | null;
  fbp: string | null;
  sourceUrl: string | null;
}

/** Read the minimum consent and match data required for CRM-to-Meta outcomes. */
export async function getLifecycleContact(contactId: string): Promise<LifecycleContact | null> {
  if (!config().live) return null;
  const response = await fetch(`${BASE}/contacts/${encodeURIComponent(contactId)}`, {
    headers: headers(),
    cache: 'no-store',
  });
  if (response.status === 404) return null;
  if (!response.ok) {
    throw new Error(`GHL contact read failed: ${response.status} ${await safeText(response)}`);
  }
  const payload = (await response.json()) as { contact?: Record<string, unknown> };
  const contact = payload.contact;
  if (!contact) return null;
  const customFields = Array.isArray(contact.customFields)
    ? (contact.customFields as Array<{ id?: string; value?: unknown }>)
    : [];
  const customValue = (id?: string): string | null => {
    if (!id) return null;
    const value = customFields.find((entry) => entry.id === id)?.value;
    return typeof value === 'string' && value.trim() ? value.trim() : null;
  };
  const fbclid = customValue(CONTACT_FIELDS.fbclid);
  const addedAt = typeof contact.dateAdded === 'string' ? new Date(contact.dateAdded).getTime() : NaN;
  const reconstructedFbc =
    fbclid && Number.isFinite(addedAt) ? `fb.1.${Math.floor(addedAt)}.${fbclid}` : null;

  return {
    id: contactId,
    email: typeof contact.email === 'string' ? contact.email : null,
    phone: typeof contact.phone === 'string' ? contact.phone : null,
    firstName: typeof contact.firstName === 'string' ? contact.firstName : null,
    lastName: typeof contact.lastName === 'string' ? contact.lastName : null,
    trackingConsent:
      Array.isArray(contact.tags) && (contact.tags as unknown[]).includes('meta-consented'),
    fbc: customValue(OPTIONAL_META_FIELDS.fbc()) ?? reconstructedFbc,
    fbp: customValue(OPTIONAL_META_FIELDS.fbp()),
    sourceUrl: customValue(OPTIONAL_META_FIELDS.sourceUrl()),
  };
}

/** Read the current GHL event before a Wallet update so moved/cancelled calls never get stale reminders. */
export async function getLiveAppointment(appointmentId: string): Promise<LiveAppointment | null> {
  if (!config().live) return null;
  const res = await fetch(`${BASE}/calendars/events/appointments/${encodeURIComponent(appointmentId)}`, {
    headers: headers(),
    cache: 'no-store',
  });
  if (res.status === 404) return null;
  if (!res.ok) throw new Error(`GHL appointment read failed: ${res.status} ${await safeText(res)}`);
  const data = (await res.json()) as {
    id?: string;
    event?: Record<string, unknown>;
    appointment?: Record<string, unknown>;
  } & Record<string, unknown>;
  const value = (data.appointment ?? data.event ?? data) as Record<string, unknown>;
  const start = value.startTime;
  if (typeof start !== 'string') return null;
  const end = value.endTime;
  const address = value.address;
  return {
    id: typeof value.id === 'string' ? value.id : appointmentId,
    contactId: typeof value.contactId === 'string' ? value.contactId : null,
    startISO: new Date(start).toISOString(),
    endISO: typeof end === 'string' ? new Date(end).toISOString() : null,
    meetingUrl: typeof address === 'string' && isUrl(address) ? address : null,
    status: String(value.appointmentStatus ?? value.status ?? 'confirmed').toLowerCase(),
  };
}

export type WalletContactEvent = 'clicked' | 'added' | 'removed';

/** Make Wallet engagement visible on the GHL contact without exposing CRM credentials to the browser. */
export async function syncWalletContact(
  contactId: string | null,
  platform: 'apple' | 'google',
  event: WalletContactEvent,
): Promise<void> {
  if (!contactId || !config().live) return;
  const tags = [
    'wallet-engaged',
    `wallet-${platform}-${event}`,
    ...(event === 'added' ? ['wallet-added'] : []),
  ];
  const response = await fetch(`${BASE}/contacts/${encodeURIComponent(contactId)}/tags`, {
    method: 'POST',
    headers: headers(),
    cache: 'no-store',
    body: JSON.stringify({ tags }),
  });
  if (!response.ok) {
    throw new Error(`GHL Wallet tag sync failed: ${response.status} ${await safeText(response)}`);
  }
}

// ── Live GHL calls ──────────────────────────────────────────────────────────

function headers(): HeadersInit {
  const { token } = config();
  return {
    Authorization: `Bearer ${token}`,
    Version: API_VERSION,
    Accept: 'application/json',
    'Content-Type': 'application/json',
  };
}

async function fetchLiveSlots(start: Date, end: Date): Promise<Date[]> {
  const { calendarId } = config();
  const url = new URL(`${BASE}/calendars/${calendarId}/free-slots`);
  // GHL expects epoch millis for the date range.
  url.searchParams.set('startDate', String(start.getTime()));
  url.searchParams.set('endDate', String(end.getTime()));
  url.searchParams.set('timezone', CLINIC_TZ);

  const res = await fetch(url, { headers: headers(), cache: 'no-store' });
  if (!res.ok) {
    throw new Error(`GHL free-slots failed: ${res.status} ${await safeText(res)}`);
  }
  const data: unknown = await res.json();
  return parseFreeSlots(data);
}

/**
 * GHL returns an availability map keyed by date:
 *   { "2026-08-12": { slots: ["2026-08-12T09:00:00+01:00", ...] }, traceId: "…" }
 * Iterate the date-shaped keys defensively and flatten to instants.
 */
function parseFreeSlots(data: unknown): Date[] {
  if (!data || typeof data !== 'object') return [];
  const out: Date[] = [];
  for (const [key, value] of Object.entries(data as Record<string, unknown>)) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(key)) continue;
    const slots = (value as { slots?: unknown })?.slots;
    if (!Array.isArray(slots)) continue;
    for (const s of slots) {
      if (typeof s !== 'string') continue;
      const d = new Date(s);
      if (!Number.isNaN(d.getTime())) out.push(d);
    }
  }
  return out.sort((a, b) => a.getTime() - b.getTime());
}

async function upsertContact(input: BookingSubmit): Promise<string> {
  const { locationId } = config();
  const customFields = [
    { id: CONTACT_FIELDS.age, field_value: String(input.age) },
    field(CONTACT_FIELDS.concern, input.concern),
    field(CONTACT_FIELDS.referralCode, input.referralCode),
    field(CONTACT_FIELDS.landingPageVariant, input.landingPageVariant),
    field(CONTACT_FIELDS.utmSource, input.utmSource),
    field(CONTACT_FIELDS.utmMedium, input.utmMedium),
    field(CONTACT_FIELDS.utmCampaign, input.utmCampaign),
    field(CONTACT_FIELDS.utmContent, input.utmContent),
    field(CONTACT_FIELDS.utmTerm, input.utmTerm),
    field(CONTACT_FIELDS.fbclid, input.fbclid),
    optionalField(OPTIONAL_META_FIELDS.fbc(), input.fbc),
    optionalField(OPTIONAL_META_FIELDS.fbp(), input.fbp),
    optionalField(OPTIONAL_META_FIELDS.sourceUrl(), input.eventSourceUrl),
  ].filter((value): value is { id: string; field_value: string } => Boolean(value));
  const res = await fetch(`${BASE}/contacts/upsert`, {
    method: 'POST',
    headers: headers(),
    cache: 'no-store',
    body: JSON.stringify({
      locationId,
      firstName: input.firstName,
      lastName: input.lastName,
      email: input.email,
      phone: normalisePhone(input.phone),
      source: input.utmSource ? `MOVES paid landing · ${input.utmSource}` : 'MOVES website consultation',
      customFields,
    }),
  });
  if (!res.ok) {
    throw new Error(`GHL contact upsert failed: ${res.status} ${await safeText(res)}`);
  }
  const data = (await res.json()) as { contact?: { id?: string }; id?: string };
  const id = data.contact?.id ?? data.id;
  if (!id) throw new Error('GHL contact upsert returned no id');
  // Added, not sent with the upsert: upsert `tags` would replace every tag on the contact.
  // Best-effort, so a tag failure never blocks the appointment.
  try {
    await addContactTags(id, [
      'consultation-lead',
      input.utmSource ? 'paid-landing' : 'website',
      ...(input.trackingConsent ? ['meta-consented'] : []),
      ...offerTags(input.offer),
    ]);
    await removeContactTags(id, [BOOKING_STARTED_TAG]);
  } catch (err) {
    console.error('[booking] contact tagging failed', err);
  }
  return id;
}

// ── Opportunities (MOVES — Consultation pipeline) ────────────────────────────

const OPPORTUNITY_API_VERSION = '2021-07-28';
const PIPELINE_NAME = 'MOVES — Consultation';
const STAGE_STARTED = 'Booking started';
const STAGE_BOOKED = 'Booked';
const BOOKING_STARTED_TAG = 'booking-started';

interface Pipeline {
  id: string;
  startedStageId: string;
  bookedStageId: string;
}

let pipelineCache: Pipeline | null = null;

/** Match names whatever dash or spacing was typed in the CRM. */
function sameName(a: string, b: string): boolean {
  const clean = (v: string) =>
    v.toLowerCase().replace(/[\u2012-\u2015-]/g, '-').replace(/\s+/g, ' ').trim();
  return clean(a) === clean(b);
}

async function opportunityRequest<T>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    ...init,
    headers: { ...headers(), Version: OPPORTUNITY_API_VERSION },
    cache: 'no-store',
  });
  if (!res.ok) {
    throw new Error(`GHL opportunity request failed: ${res.status} ${await safeText(res)}`);
  }
  return (await res.json()) as T;
}

async function getPipeline(): Promise<Pipeline> {
  if (pipelineCache) return pipelineCache;
  const { locationId } = config();
  const data = await opportunityRequest<{
    pipelines?: Array<{ id: string; name: string; stages?: Array<{ id: string; name: string }> }>;
  }>(`/opportunities/pipelines?locationId=${encodeURIComponent(locationId!)}`);
  const pipeline = data.pipelines?.find((p) => sameName(p.name, PIPELINE_NAME));
  const started = pipeline?.stages?.find((s) => sameName(s.name, STAGE_STARTED));
  const booked = pipeline?.stages?.find((s) => sameName(s.name, STAGE_BOOKED));
  if (!pipeline || !started || !booked) {
    throw new Error(
      `GHL pipeline "${PIPELINE_NAME}" needs stages "${STAGE_STARTED}" and "${STAGE_BOOKED}"`,
    );
  }
  pipelineCache = { id: pipeline.id, startedStageId: started.id, bookedStageId: booked.id };
  return pipelineCache;
}

async function findOpenOpportunity(contactId: string, pipelineId: string): Promise<string | null> {
  const { locationId } = config();
  const query = new URLSearchParams({
    location_id: locationId!,
    contact_id: contactId,
    pipeline_id: pipelineId,
    status: 'open',
  });
  const data = await opportunityRequest<{ opportunities?: Array<{ id: string }> }>(
    `/opportunities/search?${query}`,
  );
  return data.opportunities?.[0]?.id ?? null;
}

async function createOpportunity(
  contactId: string,
  name: string,
  pipelineId: string,
  pipelineStageId: string,
): Promise<string> {
  const { locationId } = config();
  const data = await opportunityRequest<{ opportunity?: { id?: string }; id?: string }>(
    '/opportunities/',
    {
      method: 'POST',
      body: JSON.stringify({ locationId, pipelineId, pipelineStageId, contactId, name, status: 'open' }),
    },
  );
  const id = data.opportunity?.id ?? data.id;
  if (!id) throw new Error('GHL opportunity create returned no id');
  return id;
}

/** True when `id` is an opportunity of this contact in this pipeline. */
async function ownsOpportunity(id: string, contactId: string, pipelineId: string): Promise<boolean> {
  try {
    const data = await opportunityRequest<{
      opportunity?: { contactId?: string; pipelineId?: string };
    }>(`/opportunities/${encodeURIComponent(id)}`);
    return data.opportunity?.contactId === contactId && data.opportunity?.pipelineId === pipelineId;
  } catch {
    return false;
  }
}

const leadWrites = new Map<string, Promise<unknown>>();

/**
 * Save what the visitor has typed so far. Writes for the same person run one
 * after another, so quick successive saves cannot create two opportunities.
 */
export async function saveBookingLead(
  input: BookingLead,
): Promise<{ stub: boolean; opportunityId?: string }> {
  const key = input.email || input.phone || '';
  const run = (leadWrites.get(key) ?? Promise.resolve())
    .catch(() => undefined)
    .then(() => writeBookingLead(input));
  leadWrites.set(key, run);
  try {
    return await run;
  } finally {
    if (leadWrites.get(key) === run) leadWrites.delete(key);
  }
}

/** Add a contact note once; repeated saves of the same text are skipped. */
async function saveContactNote(contactId: string, note: string): Promise<void> {
  const url = `${BASE}/contacts/${encodeURIComponent(contactId)}/notes`;
  const list = await fetchWithRetry(url, { headers: headers(), cache: 'no-store' });
  if (!list.ok) throw new Error(`GHL notes read failed: ${list.status} ${await safeText(list)}`);
  const data = (await list.json()) as { notes?: { body?: string }[] };
  if (data.notes?.some((n) => n.body === note)) return;
  const res = await fetch(url, {
    method: 'POST',
    headers: headers(),
    cache: 'no-store',
    body: JSON.stringify({ body: note }),
  });
  if (!res.ok) throw new Error(`GHL note failed: ${res.status} ${await safeText(res)}`);
}

async function writeBookingLead(
  input: BookingLead,
): Promise<{ stub: boolean; opportunityId?: string }> {
  const { locationId, live } = config();
  if (!live) return { stub: true };

  const customFields = [
    field(CONTACT_FIELDS.age, input.age ? String(input.age) : ''),
    field(CONTACT_FIELDS.concern, input.concern),
    field(CONTACT_FIELDS.referralCode, input.referralCode),
    field(CONTACT_FIELDS.landingPageVariant, input.landingPageVariant),
    field(CONTACT_FIELDS.utmSource, input.utmSource),
    field(CONTACT_FIELDS.utmMedium, input.utmMedium),
    field(CONTACT_FIELDS.utmCampaign, input.utmCampaign),
    field(CONTACT_FIELDS.utmContent, input.utmContent),
    field(CONTACT_FIELDS.utmTerm, input.utmTerm),
    field(CONTACT_FIELDS.fbclid, input.fbclid),
    optionalField(OPTIONAL_META_FIELDS.fbc(), input.fbc),
    optionalField(OPTIONAL_META_FIELDS.fbp(), input.fbp),
    optionalField(OPTIONAL_META_FIELDS.sourceUrl(), input.eventSourceUrl),
  ].filter((value): value is { id: string; field_value: string } => Boolean(value));

  const res = await fetchWithRetry(`${BASE}/contacts/upsert`, {
    method: 'POST',
    headers: headers(),
    cache: 'no-store',
    body: JSON.stringify({
      locationId,
      firstName: input.firstName,
      lastName: input.lastName,
      email: input.email,
      phone: input.phone ? normalisePhone(input.phone) : undefined,
      source: input.utmSource ? `MOVES paid landing · ${input.utmSource}` : 'MOVES website consultation',
      customFields,
    }),
  });
  if (!res.ok) throw new Error(`GHL lead upsert failed: ${res.status} ${await safeText(res)}`);
  const data = (await res.json()) as { contact?: { id?: string }; id?: string };
  const contactId = data.contact?.id ?? data.id;
  if (!contactId) throw new Error('GHL lead upsert returned no id');

  if (input.note) {
    await saveContactNote(contactId, `Note from patient: ${input.note}`).catch((err) =>
      console.error('[booking] saving the note failed', err),
    );
  }

  const markStarted = () =>
    addContactTags(contactId, [BOOKING_STARTED_TAG]).catch((err) =>
      console.error('[booking] booking-started tag failed', err),
    );

  // Still tag the contact when the pipeline cannot be read, so unfinished
  // bookings can be found even if opportunities are failing.
  let pipeline: Awaited<ReturnType<typeof getPipeline>>;
  let existing: Awaited<ReturnType<typeof findOpenOpportunity>>;
  try {
    pipeline = await getPipeline();
    existing = await findOpenOpportunity(contactId, pipeline.id);
  } catch (err) {
    await markStarted();
    throw err;
  }
  if (existing) return { stub: false, opportunityId: existing };

  await markStarted();
  const opportunityId = await createOpportunity(
    contactId,
    [input.firstName, input.lastName].filter(Boolean).join(' ') || input.email || input.phone || '',
    pipeline.id,
    pipeline.startedStageId,
  );
  return { stub: false, opportunityId };
}

/**
 * Move the lead's opportunity to "Booked" once the appointment exists. Prefers the
 * one created at the first step, then any open one, and only then creates one.
 */
export async function markOpportunityBooked(
  contactId: string,
  name: string,
  hintId?: string,
): Promise<void> {
  if (!config().live) return;
  const pipeline = await getPipeline();
  const id =
    hintId && (await ownsOpportunity(hintId, contactId, pipeline.id))
      ? hintId
      : await findOpenOpportunity(contactId, pipeline.id);
  if (!id) {
    await createOpportunity(contactId, name, pipeline.id, pipeline.bookedStageId);
    return;
  }
  await opportunityRequest(`/opportunities/${encodeURIComponent(id)}`, {
    method: 'PUT',
    body: JSON.stringify({ pipelineId: pipeline.id, pipelineStageId: pipeline.bookedStageId }),
  });
}

function optionalField(
  id: string | undefined,
  value?: string,
): { id: string; field_value: string } | null {
  return id ? field(id, value) : null;
}

function field(id: string, value?: string): { id: string; field_value: string } | null {
  const clean = value?.trim();
  return clean ? { id, field_value: clean } : null;
}

async function createAppointment(
  contactId: string,
  startISO: string,
  endISO: string,
): Promise<{ id: string; meetingUrl?: string }> {
  const { calendarId, locationId } = config();
  const res = await fetch(`${BASE}/calendars/events/appointments`, {
    method: 'POST',
    headers: headers(),
    cache: 'no-store',
    body: JSON.stringify({
      calendarId,
      locationId,
      contactId,
      startTime: startISO,
      endTime: endISO,
      title: 'Moves — Free online consultation',
      appointmentStatus: 'confirmed',
      ignoreDateRange: false,
      toNotify: true,
    }),
  });
  if (!res.ok) {
    const details = await safeText(res);
    if (res.status === 409) throw new BookingConflictError();
    throw new Error(`GHL appointment create failed: ${res.status} ${details}`);
  }
  const data = (await res.json()) as {
    id?: string;
    appointment?: { id?: string; address?: string };
    address?: string;
  };
  const id = data.appointment?.id ?? data.id;
  if (!id) throw new Error('GHL appointment create returned no id');
  // For Google Meet / Zoom calendars GHL puts the join link in `address`.
  const meetingUrl = data.appointment?.address ?? data.address;
  return { id, meetingUrl: isUrl(meetingUrl) ? meetingUrl : undefined };
}

// ── Stub data ─────────────────────────────────────────────────────────────────

/**
 * Deterministic mock availability: Monday–Saturday, 45-minute starts from
 * 9am–8pm, and a few slots dropped per day so it reads as
 * partially-booked. No randomness, so the demo is stable across renders.
 */
function buildStubSlots(start: Date, end: Date): Date[] {
  const out: Date[] = [];
  const STARTS = Array.from({ length: 14 }, (_, index) => {
    const totalMinutes = 9 * 60 + index * CONSULT_MINUTES;
    return { hour: Math.floor(totalMinutes / 60), minute: totalMinutes % 60 };
  });
  const cursor = new Date(Date.UTC(start.getUTCFullYear(), start.getUTCMonth(), start.getUTCDate()));

  for (let day = 0; cursor <= end && day < WINDOW_DAYS + 2; day++) {
    const dow = cursor.getUTCDay();
    if (dow !== 0) {
      STARTS.forEach(({ hour, minute }) => {
        const instant = londonWallTime(
          cursor.getUTCFullYear(),
          cursor.getUTCMonth() + 1,
          cursor.getUTCDate(),
          hour,
          minute,
        );
        // Match the approved prototype's stable 40%-open demo density.
        const demoDate = new Date(
          Date.UTC(cursor.getUTCFullYear(), cursor.getUTCMonth(), cursor.getUTCDate()),
        ).toDateString();
        if (stableHash(`${demoDate}|${hour * 60 + minute}`) % 10 >= 4) return;
        if (instant.getTime() >= start.getTime() && instant.getTime() <= end.getTime()) {
          out.push(instant);
        }
      });
    }
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  return out;
}

function stableHash(value: string): number {
  let hash = 2166136261;
  for (const char of value) {
    hash ^= char.charCodeAt(0);
    hash = Math.imul(hash, 16777619);
  }
  hash ^= hash >>> 15;
  hash = Math.imul(hash, 2246822507);
  hash ^= hash >>> 13;
  return hash >>> 0;
}

/** Convert a London wall-clock time into its UTC instant, including BST. */
function londonWallTime(year: number, month: number, day: number, hour: number, minute: number): Date {
  const guess = Date.UTC(year, month - 1, day, hour, minute);
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: CLINIC_TZ,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(new Date(guess));
  const value = (type: Intl.DateTimeFormatPartTypes) =>
    Number(parts.find((part) => part.type === type)?.value ?? 0);
  const renderedAsUtc = Date.UTC(
    value('year'),
    value('month') - 1,
    value('day'),
    value('hour'),
    value('minute'),
  );
  return new Date(guess - (renderedAsUtc - guess));
}

// ── Helpers ─────────────────────────────────────────────────────────────────

function groupByDay(instants: Date[]): AvailabilityDay[] {
  const byDay = new Map<string, SlotTime[]>();
  for (const d of instants) {
    if (weekdayFmt.format(d) === 'Sun') continue;
    const minutes = clinicMinutes(d);
    if (minutes < 9 * 60 || minutes + CONSULT_MINUTES > 20 * 60) continue;
    const key = dateKey(d);
    const list = byDay.get(key) ?? [];
    list.push({ startISO: d.toISOString(), label: timeLabel(d) });
    byDay.set(key, list);
  }
  return [...byDay.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([date, times]) => {
      const ref = new Date(times[0].startISO);
      return {
        date,
        weekdayLabel: weekdayFmt.format(ref),
        dayLabel: dayFmt.format(ref),
        times: times.sort((a, b) => a.startISO.localeCompare(b.startISO)),
      };
    });
}

function clinicMinutes(date: Date): number {
  const parts = new Intl.DateTimeFormat('en-GB', {
    timeZone: CLINIC_TZ,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).formatToParts(date);
  const value = (type: 'hour' | 'minute') =>
    Number(parts.find((part) => part.type === type)?.value ?? 0);
  return value('hour') * 60 + value('minute');
}

function normalisePhone(phone: string): string {
  const digits = phone.replace(/[^\d+]/g, '');
  if (digits.startsWith('+')) return digits;
  if (digits.startsWith('0')) return `+44${digits.slice(1)}`;
  return digits;
}

function isUrl(v: unknown): v is string {
  return typeof v === 'string' && /^https?:\/\//.test(v);
}

async function safeText(res: Response): Promise<string> {
  try {
    return (await res.text()).slice(0, 300);
  } catch {
    return '';
  }
}
