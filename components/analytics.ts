"use client";

import {
  durationBucket,
  posthogHost,
  posthogInitOptions,
  prepareCapture,
  productEvent,
  readOrCreateDeviceId,
  type ProductEvent,
} from "@/lib/analytics";
import type { Entry } from "@/lib/types";

type CaptureClient = {
  capture: (event: string, properties?: Record<string, unknown>) => void;
};

let started = false;
let client: CaptureClient | null = null;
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
  void import("posthog-js")
    .then(({ default: posthog }) => {
      posthog.init(key, {
        ...posthogInitOptions(deviceId, host),
        before_send: (event) => {
          const next = prepareCapture(event);
          if (!next) return null;
          return { ...event, properties: next.properties as typeof event.properties };
        },
      });
      client = posthog;
      for (const item of queue) posthog.capture(item.event, item.properties);
      queue.length = 0;
    })
    .catch(() => {
      started = false;
    });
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
