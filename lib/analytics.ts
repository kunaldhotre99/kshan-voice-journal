import { parseBetaFeedback, type BetaFeedbackProperties } from "./feedback";
import { MOODS, type Mood } from "./types";

export const DEFAULT_POSTHOG_HOST = "https://us.i.posthog.com";
export const DEVICE_ID_KEY = "kshan.device_id";

const DEVICE_ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const VERSE_ID = /^\d{1,2}\.\d{1,3}$/;

export const DURATION_BUCKETS = ["0-15s", "15-30s", "30-45s", "45-60s", "60s+", "unknown"] as const;
export type DurationBucket = (typeof DURATION_BUCKETS)[number];

export const PRODUCT_EVENTS = [
  "minute_completed",
  "alternate_verse_selected",
  "widget_verse_cycled",
  "verse_shared",
  "tab_viewed",
  "beta_feedback_submitted",
  "voice_error",
] as const;

export const VOICE_ERROR_CATEGORIES = [
  "permission_denied",
  "unavailable",
  "unsupported",
  "transcribe_failed",
  "empty",
  "rate_limited",
  "in_app_blocked",
] as const;
export type VoiceErrorCategory = (typeof VOICE_ERROR_CATEGORIES)[number];

const BROWSER_FAMILIES = new Set(["chrome", "safari", "firefox", "samsung", "edge", "other"]);
const OS_FAMILIES = new Set(["android", "ios", "windows", "macos", "linux", "other"]);
const YES_NO = new Set(["yes", "no"]);

export type ProductEventName = (typeof PRODUCT_EVENTS)[number];

const RETRIEVAL = new Set(["openai-embeddings", "tfidf", "local"]);
const TABS = new Set(["today", "trends", "gita", "widget", "pro"]);
const SHARE_ACTIONS = new Set(["share", "save_image"]);
const BLOCKED_EVENTS = new Set(["$snapshot", "$autocapture", "$rageclick", "$dead_click", "$exception", "$$heatmap"]);
const SENSITIVE_KEYS = new Set([
  "text",
  "transcript",
  "journal",
  "entry",
  "explanation",
  "reflection",
  "takeaway",
  "name",
  "user",
  "username",
  "usertext",
  "email",
  "content",
  "prompt",
  "message",
  "body",
  "input",
  "audio",
  "blob",
  "recording",
  "$elements",
  "$el_text",
  "$input_value",
  "$elements_chain",
  "$set",
  "$set_once",
  "$unset",
  "$snapshot",
]);

export type DeviceStorage = {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
};

export type AnalyticsProperties = Record<string, string | number | string[]>;

export type ProductEvent = {
  event: ProductEventName;
  properties: AnalyticsProperties;
};

type EventInput = { event: string } & Record<string, unknown>;

export function durationBucket(seconds?: number): DurationBucket {
  if (seconds == null || !Number.isFinite(seconds) || seconds < 0) return "unknown";
  if (seconds < 15) return "0-15s";
  if (seconds < 30) return "15-30s";
  if (seconds < 45) return "30-45s";
  if (seconds <= 60) return "45-60s";
  return "60s+";
}

export function posthogHost(configured?: string): string {
  const host = configured?.trim();
  if (!host) return DEFAULT_POSTHOG_HOST;
  try {
    const url = new URL(host);
    if (url.protocol !== "https:") return DEFAULT_POSTHOG_HOST;
    return url.origin;
  } catch {
    return DEFAULT_POSTHOG_HOST;
  }
}

/**
 * Anonymous device ids need person processing, or PostHog cannot count a
 * phone that comes back later in the week. A name is attached only after
 * sign-in, through posthog.identify, and never through this bootstrap.
 */
export function posthogInitOptions(deviceId: string, host: string) {
  return {
    api_host: host,
    autocapture: false as const,
    capture_pageview: true as const,
    capture_pageleave: false as const,
    disable_session_recording: true as const,
    persistence: "localStorage" as const,
    person_profiles: "always" as const,
    bootstrap: { distinctID: deviceId, isIdentifiedID: false as const },
    disable_cookie: true,
    disable_surveys: true,
    disable_product_tours: true,
    disable_conversations: true,
    capture_exceptions: false,
    enable_heatmaps: false,
    capture_dead_clicks: false,
    rageclick: false,
    mask_all_text: true,
    mask_all_element_attributes: true,
    respect_dnt: true,
    advanced_disable_feature_flags: true,
    property_denylist: [
      "text",
      "transcript",
      "journal",
      "explanation",
      "reflection",
      "takeaway",
      "name",
      "email",
      "userText",
      "$elements",
      "$el_text",
      "$input_value",
    ],
  };
}

export function readOrCreateDeviceId(storage: DeviceStorage, createId: () => string): string {
  const existing = storage.getItem(DEVICE_ID_KEY);
  if (existing && DEVICE_ID.test(existing)) return existing;
  const next = createId();
  if (!DEVICE_ID.test(next)) throw new Error("Anonymous device id must be a UUID");
  storage.setItem(DEVICE_ID_KEY, next);
  return next;
}

function verseId(value: unknown): string | null {
  if (typeof value !== "string" || !VERSE_ID.test(value)) return null;
  return value;
}

function mood(value: unknown): Mood | null {
  if (typeof value !== "string" || !MOODS.includes(value as Mood)) return null;
  return value as Mood;
}

function isSensitiveKey(key: string): boolean {
  return SENSITIVE_KEYS.has(key.toLowerCase());
}

/**
 * Builds one product event from known fields only.
 * Journal text, names, and any other property are left out.
 */
export function productEvent(input: EventInput): ProductEvent | null {
  switch (input.event) {
    case "minute_completed": {
      const inputMode = input.input_mode === "voice" || input.input_mode === "text" ? input.input_mode : null;
      const moodValue = mood(input.mood);
      const verse = verseId(input.verse_id);
      const retrieval = typeof input.retrieval_engine === "string" && RETRIEVAL.has(input.retrieval_engine)
        ? input.retrieval_engine
        : null;
      const bucket = typeof input.duration_bucket === "string" && DURATION_BUCKETS.includes(input.duration_bucket as DurationBucket)
        ? input.duration_bucket
        : null;
      if (!inputMode || !moodValue || !verse || !retrieval || !bucket) return null;
      return {
        event: "minute_completed",
        properties: {
          input_mode: inputMode,
          mood: moodValue,
          verse_id: verse,
          retrieval_engine: retrieval,
          duration_bucket: bucket,
        },
      };
    }
    case "alternate_verse_selected": {
      const from = verseId(input.from_verse_id);
      const to = verseId(input.to_verse_id);
      const slot = input.slot === 1 || input.slot === 2 ? input.slot : null;
      if (!from || !to || !slot) return null;
      return { event: "alternate_verse_selected", properties: { from_verse_id: from, to_verse_id: to, slot } };
    }
    case "widget_verse_cycled": {
      const verse = verseId(input.verse_id);
      const index = input.cluster_index;
      if (!verse || typeof index !== "number" || !Number.isInteger(index) || index < 0 || index > 5) return null;
      return { event: "widget_verse_cycled", properties: { verse_id: verse, cluster_index: index } };
    }
    case "verse_shared": {
      const verse = verseId(input.verse_id);
      const action = typeof input.action === "string" && SHARE_ACTIONS.has(input.action) ? input.action : null;
      if (!verse || !action) return null;
      return { event: "verse_shared", properties: { action, verse_id: verse } };
    }
    case "tab_viewed": {
      const tab = typeof input.tab === "string" && TABS.has(input.tab) ? input.tab : null;
      if (!tab) return null;
      return { event: "tab_viewed", properties: { tab } };
    }
    case "beta_feedback_submitted": {
      const parsed = parseBetaFeedback({
        helpful: input.helpful,
        daily: input.daily,
        would_pay: input.would_pay,
        note: input.note,
      });
      if (!parsed.ok) return null;
      return { event: "beta_feedback_submitted", properties: feedbackProperties(parsed.properties) };
    }
    case "voice_error": {
      const category = typeof input.error_category === "string"
        && VOICE_ERROR_CATEGORIES.includes(input.error_category as VoiceErrorCategory)
        ? input.error_category
        : null;
      const browser = typeof input.browser_family === "string" && BROWSER_FAMILIES.has(input.browser_family)
        ? input.browser_family
        : null;
      const os = typeof input.os_family === "string" && OS_FAMILIES.has(input.os_family) ? input.os_family : null;
      const mediaRecorder = typeof input.media_recorder === "string" && YES_NO.has(input.media_recorder)
        ? input.media_recorder
        : typeof input.media_recorder === "boolean"
          ? (input.media_recorder ? "yes" : "no")
          : null;
      if (!category || !browser || !os || !mediaRecorder) return null;
      return {
        event: "voice_error",
        properties: {
          error_category: category,
          browser_family: browser,
          os_family: os,
          media_recorder: mediaRecorder,
        },
      };
    }
    default:
      return null;
  }
}

function feedbackProperties(properties: BetaFeedbackProperties): AnalyticsProperties {
  const out: AnalyticsProperties = {};
  if (properties.helpful) out.helpful = properties.helpful;
  if (properties.daily) out.daily = properties.daily;
  if (properties.would_pay) out.would_pay = properties.would_pay;
  if (properties.note) out.note = properties.note;
  return out;
}

function safeMeta(key: string, value: unknown): string | number | boolean | undefined {
  if (!key.startsWith("$") || isSensitiveKey(key)) return undefined;
  if (typeof value === "number" || typeof value === "boolean") return value;
  if (typeof value === "string" && value.length <= 300 && !/[\r\n]/.test(value)) return value;
  return undefined;
}

/**
 * Last gate before an event leaves the browser.
 * Product events are rebuilt from the allowlist. Snapshots and autocapture are dropped.
 */
export function prepareCapture(event: {
  event: string;
  properties?: Record<string, unknown> | null;
}): { event: string; properties: Record<string, unknown> } | null {
  if (BLOCKED_EVENTS.has(event.event)) return null;
  const incoming = event.properties ?? {};
  const meta: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(incoming)) {
    const kept = safeMeta(key, value);
    if (kept !== undefined) meta[key] = kept;
  }
  if (PRODUCT_EVENTS.includes(event.event as ProductEventName)) {
    const built = productEvent({ event: event.event, ...incoming });
    if (!built) return null;
    return { event: built.event, properties: { ...meta, ...built.properties } };
  }
  const properties: Record<string, unknown> = { ...meta };
  for (const [key, value] of Object.entries(incoming)) {
    if (key.startsWith("$") || isSensitiveKey(key)) continue;
    if (typeof value === "number" || typeof value === "boolean") properties[key] = value;
    else if (typeof value === "string" && value.length <= 180 && !/[\r\n]/.test(value)) properties[key] = value;
  }
  const identified = event.event === "$identify" || event.event === "$set";
  const set = sanitizePersonProperties(incoming.$set, identified);
  const setOnce = sanitizePersonProperties(incoming.$set_once, identified);
  if (set) properties.$set = set;
  if (setOnce) properties.$set_once = setOnce;
  return { event: event.event, properties };
}

const JOURNAL_PERSON_KEYS = new Set([
  "text",
  "transcript",
  "journal",
  "entry",
  "explanation",
  "reflection",
  "takeaway",
  "usertext",
  "content",
  "prompt",
  "message",
  "body",
  "input",
  "username",
]);

/** Person properties may carry a name and email. Journal fields are removed. */
export function sanitizePersonProperties(value: unknown, allowNameEmail: boolean): Record<string, string | number | boolean> | undefined {
  if (!value || typeof value !== "object" || Array.isArray(value)) return undefined;
  const out: Record<string, string | number | boolean> = {};
  for (const [key, raw] of Object.entries(value as Record<string, unknown>)) {
    if (JOURNAL_PERSON_KEYS.has(key.toLowerCase())) continue;
    if (key === "name" || key === "email") {
      if (!allowNameEmail || typeof raw !== "string") continue;
      const cleaned = raw.trim();
      if (!cleaned || /[\r\n]/.test(cleaned)) continue;
      if (key === "name" && cleaned.length <= 80) out.name = cleaned;
      if (key === "email" && cleaned.length <= 180 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleaned)) out.email = cleaned;
      continue;
    }
    if (!key.startsWith("$")) continue;
    if (typeof raw === "number" || typeof raw === "boolean") {
      out[key] = raw;
      continue;
    }
    if (typeof raw === "string" && raw.length <= 300 && !/[\r\n]/.test(raw)) out[key] = raw;
  }
  return Object.keys(out).length > 0 ? out : undefined;
}

type CaptureLike = {
  event: string;
  properties?: Record<string, unknown> | null;
  $set?: unknown;
  $set_once?: unknown;
};

/**
 * Last step before PostHog sends. Product events stay on the allowlist.
 * Identify may include name and email. Journal text never leaves.
 */
export function shapePosthogCapture<T extends CaptureLike>(event: T): T | null {
  const incoming: Record<string, unknown> = { ...(event.properties ?? {}) };
  if (event.$set !== undefined) incoming.$set = event.$set;
  if (event.$set_once !== undefined) incoming.$set_once = event.$set_once;
  const next = prepareCapture({ event: event.event, properties: incoming });
  if (!next) return null;
  const allowNameEmail = next.event === "$identify" || next.event === "$set";
  const set = sanitizePersonProperties(next.properties.$set ?? event.$set, allowNameEmail);
  const setOnce = sanitizePersonProperties(next.properties.$set_once ?? event.$set_once, allowNameEmail);
  const properties = { ...next.properties };
  delete properties.$set;
  delete properties.$set_once;
  const outgoing: Record<string, unknown> = { ...event, event: next.event, properties };
  if (set) outgoing.$set = set;
  else delete outgoing.$set;
  if (setOnce) outgoing.$set_once = setOnce;
  else delete outgoing.$set_once;
  return outgoing as T;
}

export type PersonTraits = { name?: string; email?: string };

export type AnalyticsIdentity = { distinctId: string; properties: PersonTraits } | null;

/** The only person fields PostHog may store for a signed-in account. */
export function identifyPayload(user: {
  id?: string | null;
  name?: string | null;
  email?: string | null;
}): AnalyticsIdentity {
  const distinctId = user.id?.trim() ?? "";
  if (!distinctId) return null;
  const cleaned = sanitizePersonProperties({ name: user.name ?? undefined, email: user.email ?? undefined }, true);
  if (!cleaned) return null;
  const properties: PersonTraits = {};
  if (typeof cleaned.name === "string") properties.name = cleaned.name;
  if (typeof cleaned.email === "string") properties.email = cleaned.email;
  if (!properties.name && !properties.email) return null;
  return { distinctId, properties };
}

export function nextAnalyticsIdentity(
  _current: AnalyticsIdentity,
  action:
    | { type: "identify"; user: { id?: string | null; name?: string | null; email?: string | null } }
    | { type: "reset" },
): AnalyticsIdentity {
  if (action.type === "reset") return null;
  return identifyPayload(action.user);
}
