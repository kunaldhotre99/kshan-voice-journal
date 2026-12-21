import { describe, expect, it } from "vitest";
import {
  DEFAULT_POSTHOG_HOST,
  DEVICE_ID_KEY,
  durationBucket,
  identifyPayload,
  nextAnalyticsIdentity,
  posthogHost,
  posthogInitOptions,
  prepareCapture,
  productEvent,
  readOrCreateDeviceId,
  shapePosthogCapture,
  type DeviceStorage,
} from "@/lib/analytics";
import { parseBetaFeedback } from "@/lib/feedback";

const JOURNAL =
  "I am a beginner learner driver and i have an exam tomorrow. The drive test in vicroads. I urgently need to get the driving licence as its a requirement for my rmo role when i move to tas in 3 weeks so need to pass...";

function memory(initial?: Record<string, string>): DeviceStorage & { dump(): Record<string, string> } {
  const values = { ...initial };
  return {
    getItem: (key) => values[key] ?? null,
    setItem: (key, value) => {
      values[key] = value;
    },
    dump: () => ({ ...values }),
  };
}

describe("product analytics privacy", () => {
  it("never includes raw journal text, names, or unknown fields in event properties", () => {
    const event = productEvent({
      event: "minute_completed",
      input_mode: "voice",
      mood: "Anxious",
      verse_id: "2.47",
      retrieval_engine: "local",
      duration_bucket: "45-60s",
      text: JOURNAL,
      transcript: JOURNAL,
      journal: JOURNAL,
      name: "Kunal",
      explanation: JOURNAL,
      reflection: JOURNAL,
      userText: JOURNAL,
    });
    expect(event).toEqual({
      event: "minute_completed",
      properties: {
        input_mode: "voice",
        mood: "Anxious",
        verse_id: "2.47",
        retrieval_engine: "local",
        duration_bucket: "45-60s",
      },
    });
    const packed = JSON.stringify(event);
    expect(packed).not.toContain("vicroads");
    expect(packed).not.toContain("Kunal");
    expect(packed).not.toContain(JOURNAL.slice(0, 48));

    expect(productEvent({
      event: "minute_completed",
      input_mode: "voice",
      mood: JOURNAL,
      verse_id: JOURNAL,
      retrieval_engine: "local",
      duration_bucket: "45-60s",
      text: JOURNAL,
    })).toBeNull();

    const prepared = prepareCapture({
      event: "minute_completed",
      properties: {
        input_mode: "text",
        mood: "Calm",
        verse_id: "2.48",
        retrieval_engine: "tfidf",
        duration_bucket: "unknown",
        text: JOURNAL,
        name: "Kunal",
        $input_value: JOURNAL,
        $session_id: "sess-anonymous",
      },
    });
    expect(JSON.stringify(prepared)).not.toContain("vicroads");
    expect(JSON.stringify(prepared)).not.toContain("Kunal");
    expect(prepared?.properties).toMatchObject({
      input_mode: "text",
      mood: "Calm",
      verse_id: "2.48",
      retrieval_engine: "tfidf",
      duration_bucket: "unknown",
      $session_id: "sess-anonymous",
    });
    expect(prepareCapture({ event: "$autocapture", properties: { text: JOURNAL, $el_text: JOURNAL } })).toBeNull();
    expect(prepareCapture({ event: "$snapshot", properties: { text: JOURNAL } })).toBeNull();
  });

  it("keeps an anonymous device id in localStorage and refuses a stored name", () => {
    const fresh = memory();
    const created = "123e4567-e89b-42d3-a456-426614174000";
    expect(readOrCreateDeviceId(fresh, () => created)).toBe(created);
    expect(readOrCreateDeviceId(fresh, () => "ffffffff-ffff-4fff-8fff-ffffffffffff")).toBe(created);

    const poisoned = memory({ [DEVICE_ID_KEY]: "Kunal" });
    expect(readOrCreateDeviceId(poisoned, () => created)).toBe(created);
    expect(poisoned.dump()[DEVICE_ID_KEY]).toBe(created);
  });

  it("initializes PostHog only with the privacy flags and the anonymous id", () => {
    const options = posthogInitOptions("123e4567-e89b-42d3-a456-426614174000", posthogHost(undefined));
    expect(options.autocapture).toBe(false);
    expect(options.disable_session_recording).toBe(true);
    expect(options.capture_pageview).toBe(true);
    expect(options.persistence).toBe("localStorage");
    expect(options.person_profiles).toBe("always");
    expect(options.api_host).toBe(DEFAULT_POSTHOG_HOST);
    expect(options.bootstrap).toEqual({
      distinctID: "123e4567-e89b-42d3-a456-426614174000",
      isIdentifiedID: false,
    });
    expect(posthogHost("https://eu.i.posthog.com/capture")).toBe("https://eu.i.posthog.com");
    expect(posthogHost("http://example.com")).toBe(DEFAULT_POSTHOG_HOST);
    expect(durationBucket(60)).toBe("45-60s");
    expect(durationBucket(undefined)).toBe("unknown");
    expect(durationBucket(90)).toBe("60s+");
  });

  it("identifies a person by name and email, then reset drops that identity", () => {
    const user = {
      id: "11111111-1111-4111-8111-111111111111",
      name: "Saanika Shah",
      email: "saanika@example.com",
      text: JOURNAL,
      transcript: JOURNAL,
      explanation: "Be kind to the part of you that is learning.",
      reflection: JOURNAL,
    };
    let identity = nextAnalyticsIdentity(null, { type: "identify", user });
    expect(identity).toEqual({
      distinctId: user.id,
      properties: { name: "Saanika Shah", email: "saanika@example.com" },
    });
    expect(JSON.stringify(identity)).not.toContain("vicroads");
    expect(JSON.stringify(identifyPayload(user))).not.toContain("Be kind");
    identity = nextAnalyticsIdentity(identity, { type: "reset" });
    expect(identity).toBeNull();

    const identified = prepareCapture({
      event: "$identify",
      properties: {
        distinct_id: user.id,
        text: JOURNAL,
        $set: {
          name: "Saanika Shah",
          email: "saanika@example.com",
          text: JOURNAL,
          explanation: "Be kind to the part of you that is learning.",
          reflection: JOURNAL,
        },
      },
    });
    expect(identified?.properties.$set).toEqual({ name: "Saanika Shah", email: "saanika@example.com" });
    expect(JSON.stringify(identified)).not.toContain("vicroads");
    expect(JSON.stringify(identified)).not.toContain("Be kind");

    const shaped = shapePosthogCapture({
      event: "$identify",
      properties: { distinct_id: user.id, text: JOURNAL },
      $set: {
        name: "Kunal",
        email: "kunal@example.com",
        takeaway: JOURNAL,
        $initial_referrer: "https://kshan.app",
      },
    });
    expect(shaped?.$set).toEqual({
      name: "Kunal",
      email: "kunal@example.com",
      $initial_referrer: "https://kshan.app",
    });
    expect(shaped?.properties).not.toHaveProperty("text");
    expect(JSON.stringify(shaped)).not.toContain("vicroads");

    const product = shapePosthogCapture({
      event: "minute_completed",
      properties: {
        input_mode: "text",
        mood: "Calm",
        verse_id: "2.47",
        retrieval_engine: "local",
        duration_bucket: "unknown",
        name: "Kunal",
        text: JOURNAL,
      },
      $set: { name: "Kunal", email: "kunal@example.com", text: JOURNAL, $initial_referrer: "https://kshan.app" },
    });
    expect(JSON.stringify(product)).not.toContain("Kunal");
    expect(JSON.stringify(product)).not.toContain("kunal@example.com");
    expect(JSON.stringify(product)).not.toContain("vicroads");
    expect(product?.$set).toEqual({ $initial_referrer: "https://kshan.app" });
    expect(product?.properties).toMatchObject({
      input_mode: "text",
      mood: "Calm",
      verse_id: "2.47",
    });
  });
});

describe("beta feedback", () => {
  it("accepts the selected options and one optional line, in a stable order", () => {
    expect(parseBetaFeedback({
      helpful: ["Mood trends", "60-sec check-in", "60-sec check-in"],
      daily: ["Already would", "Home-screen widget"],
      would_pay: "Maybe",
      note: "  A little quieter in the morning.  ",
    })).toEqual({
      ok: true,
      properties: {
        helpful: ["60-sec check-in", "Mood trends"],
        daily: ["Home-screen widget", "Already would"],
        would_pay: "Maybe",
        note: "A little quieter in the morning.",
      },
    });

    const event = productEvent({
      event: "beta_feedback_submitted",
      helpful: ["The matched shloka"],
      daily: ["Audio verse recitation"],
      would_pay: "Free only",
      note: "The widget, please.",
      text: JOURNAL,
      transcript: JOURNAL,
      name: "Kunal",
    });
    expect(event).toEqual({
      event: "beta_feedback_submitted",
      properties: {
        helpful: ["The matched shloka"],
        daily: ["Audio verse recitation"],
        would_pay: "Free only",
        note: "The widget, please.",
      },
    });
    expect(JSON.stringify(event)).not.toContain("vicroads");
    expect(JSON.stringify(event)).not.toContain("Kunal");
  });

  it("rejects an empty form, an unknown chip, a second pay choice, and a journal pasted into the note", () => {
    expect(parseBetaFeedback({})).toEqual({ ok: false, reason: "empty" });
    expect(parseBetaFeedback({ helpful: [], daily: [], note: "   " })).toEqual({ ok: false, reason: "empty" });
    expect(parseBetaFeedback({ helpful: ["Not a real option"] })).toEqual({ ok: false, reason: "invalid" });
    expect(parseBetaFeedback({ helpful: "60-sec check-in" })).toEqual({ ok: false, reason: "invalid" });
    expect(parseBetaFeedback({ would_pay: "Absolutely" })).toEqual({ ok: false, reason: "invalid" });
    expect(parseBetaFeedback({ would_pay: ["Yes", "Maybe"] })).toEqual({ ok: false, reason: "invalid" });
    expect(parseBetaFeedback({ note: "One line.\nAnd another." })).toEqual({ ok: false, reason: "invalid" });
    expect(parseBetaFeedback({ note: "x".repeat(141), helpful: ["Personal reflection"] })).toEqual({
      ok: false,
      reason: "invalid",
    });
    expect(productEvent({
      event: "beta_feedback_submitted",
      helpful: ["Alternate verses"],
      note: JOURNAL,
      text: JOURNAL,
      name: "Kunal",
    })).toBeNull();
    expect(parseBetaFeedback({ note: "Already would come back." })).toEqual({
      ok: true,
      properties: { note: "Already would come back." },
    });
    expect(parseBetaFeedback({ would_pay: "Yes" })).toEqual({
      ok: true,
      properties: { would_pay: "Yes" },
    });
  });
});

describe("voice error analytics", () => {
  it("keeps only the error category, browser family, OS family, and MediaRecorder support", () => {
    const event = productEvent({
      event: "voice_error",
      error_category: "permission_denied",
      browser_family: "chrome",
      os_family: "android",
      media_recorder: true,
      text: JOURNAL,
      transcript: JOURNAL,
      audio: JOURNAL,
      journal: JOURNAL,
    });
    expect(event).toEqual({
      event: "voice_error",
      properties: {
        error_category: "permission_denied",
        browser_family: "chrome",
        os_family: "android",
        media_recorder: "yes",
      },
    });
    expect(JSON.stringify(event)).not.toContain("vicroads");
    expect(JSON.stringify(event)).not.toContain(JOURNAL.slice(0, 24));

    expect(productEvent({
      event: "voice_error",
      error_category: JOURNAL,
      browser_family: "chrome",
      os_family: "android",
      media_recorder: "yes",
    })).toBeNull();

    const prepared = prepareCapture({
      event: "voice_error",
      properties: {
        error_category: "in_app_blocked",
        browser_family: "safari",
        os_family: "ios",
        media_recorder: "no",
        transcript: JOURNAL,
        audio: JOURNAL,
        $input_value: JOURNAL,
      },
    });
    expect(prepared?.properties).toMatchObject({
      error_category: "in_app_blocked",
      browser_family: "safari",
      os_family: "ios",
      media_recorder: "no",
    });
    expect(JSON.stringify(prepared)).not.toContain("vicroads");
    expect(prepared?.properties).not.toHaveProperty("transcript");
    expect(prepared?.properties).not.toHaveProperty("audio");
  });
});
