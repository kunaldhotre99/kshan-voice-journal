"use client";

import {
  durationBucket,
  identifyPayload,
  posthogHost,
  posthogInitOptions,
  productEvent,
  readOrCreateDeviceId,
  shapePosthogCapture,
  type AnalyticsIdentity,
  type ProductEvent,
} from "@/lib/analytics";
import type { Entry } from "@/lib/types";

type CaptureClient = {
  capture: (event: string, properties?: Record<string, unknown>) => void;
  identify: (distinctId: string, properties?: { name?: string; email?: string }) => void;
  reset: () => void;
};

let started = false;
let client: CaptureClient | null = null;
let bootGeneration = 0;
let pendingIdentity: AnalyticsIdentity = null;
const queue: ProductEvent[] = [];

function send(event: ProductEvent | null) {
  if (!event) return;
  const key = process.env.NEXT_PUBLIC_POSTHOG_KEY?.trim();
  if (!key) return;
  if (client) {
    client.capture(event.event, event.properties);
    return;
  }
  queue.push(event);
  initAnalytics();
}

export function initAnalytics() {
  if (started || typeof window === "undefined") return;
  const key = process.env.NEXT_PUBLIC_POSTHOG_KEY?.trim();
  if (!key) return;
  started = true;
  const host = posthogHost(process.env.NEXT_PUBLIC_POSTHOG_HOST);
  const deviceId = readOrCreateDeviceId(window.localStorage, () => crypto.randomUUID());
  const generation = bootGeneration;
  void import("posthog-js")
    .then(({ default: posthog }) => {
      posthog.init(key, {
        ...posthogInitOptions(deviceId, host),
        before_send: (event) => {
          if (!event) return null;
          const next = shapePosthogCapture(event);
          if (!next) return null;
          return next as typeof event;
        },
      });
      client = posthog;
      for (const item of queue) posthog.capture(item.event, item.properties);
      queue.length = 0;
      if (generation !== bootGeneration) {
        posthog.reset();
        return;
      }
      if (pendingIdentity) posthog.identify(pendingIdentity.distinctId, pendingIdentity.properties);
    })
    .catch(() => {
      started = false;
    });
}

/** Name and email only. The moment and the reflection are not person properties. */
export function identifyAccount(user: { id: string; name?: string | null; email?: string | null }) {
  const payload = identifyPayload(user);
  pendingIdentity = payload;
  if (!payload) return;
  const key = process.env.NEXT_PUBLIC_POSTHOG_KEY?.trim();
  if (!key || typeof window === "undefined") return;
  if (client) {
    client.identify(payload.distinctId, payload.properties);
    return;
  }
  initAnalytics();
}

export function resetAccountAnalytics() {
  bootGeneration += 1;
  pendingIdentity = null;
  client?.reset();
}

export function trackMinuteCompleted(entry: Pick<Entry, "source" | "mood" | "verseId" | "retrievalEngine" | "durationSec">) {
  if (entry.source !== "voice" && entry.source !== "text") return;
  send(productEvent({
    event: "minute_completed",
    input_mode: entry.source,
    mood: entry.mood,
    verse_id: entry.verseId,
    retrieval_engine: entry.retrievalEngine ?? "local",
    duration_bucket: durationBucket(entry.durationSec),
  }));
}

export function trackAlternateSelected(fromVerseId: string, toVerseId: string, slot: 1 | 2) {
  send(productEvent({
    event: "alternate_verse_selected",
    from_verse_id: fromVerseId,
    to_verse_id: toVerseId,
    slot,
  }));
}

export function trackWidgetCycled(verseId: string, clusterIndex: number) {
  send(productEvent({ event: "widget_verse_cycled", verse_id: verseId, cluster_index: clusterIndex }));
}

export function trackVerseShared(action: "share" | "save_image", verseId: string) {
  send(productEvent({ event: "verse_shared", action, verse_id: verseId }));
}

export function trackTabViewed(tab: "today" | "trends" | "gita" | "widget" | "pro") {
  send(productEvent({ event: "tab_viewed", tab }));
}

export function trackBetaFeedback(input: { helpful?: string[]; daily?: string[]; would_pay?: string | null; note?: string }) {
  send(productEvent({
    event: "beta_feedback_submitted",
    helpful: input.helpful,
    daily: input.daily,
    would_pay: input.would_pay,
    note: input.note,
  }));
}

export function trackVoiceError(input: {
  error_category: string;
  browser_family: string;
  os_family: string;
  media_recorder: boolean | "yes" | "no";
}) {
  send(productEvent({
    event: "voice_error",
    error_category: input.error_category,
    browser_family: input.browser_family,
    os_family: input.os_family,
    media_recorder: input.media_recorder,
  }));
}
