import { afterEach, describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/reflect/route";
import { applyReflectPayload, createLocalEntry } from "@/lib/entries";
import {
  DEFAULT_DAILY_REFLECT_LIMIT,
  REFLECT_WINDOW_MS,
  clientAddress,
  dailyReflectLimit,
  resetDailyReflectQuota,
  takeReflectSlot,
} from "@/lib/rateLimit";

const DRIVING_TEST =
  "I am a beginner learner driver and i have an exam tomorrow. The drive test in vicroads. I urgently need to get the driving licence as its a requirement for my rmo role when i move to tas in 3 weeks so need to pass...";

const GOOD_REFLECTION =
  "A driving test is tomorrow, and the licence is part of a move for work. Your claim is on the drive itself, not on whether the examiner passes you. Take the next honest action as a beginner, and let the result arrive without becoming your worth.";

const GOOD_TAKEAWAY = "Do the drive in front of you, and let the result sit outside your worth.";

const ALT_A_REFLECTION =
  "The licence and the move can sit beside the driving test without becoming the same task. Evenness means the examiner's result does not get to rewrite the drive you are about to take. Stay with the next honest action, and let both outcomes be allowed.";

const ALT_A_TAKEAWAY = "Let the driving test stay a drive, not a verdict on the move.";

const ALT_B_REFLECTION =
  "A beginner can hear a voice that says the driving test will expose them. That voice is not the one to follow into the car. Lift the next small action of practice, and leave the fear of failing the licence outside the minute.";

const ALT_B_TAKEAWAY = "Do not follow the voice that says the drive will undo you.";

const ENV_KEYS = ["OPENAI_API_KEY", "GEMINI_API_KEY", "XAI_API_KEY", "DAILY_REFLECT_LIMIT"] as const;
const savedEnv = Object.fromEntries(ENV_KEYS.map((key) => [key, process.env[key]])) as Partial<
  Record<(typeof ENV_KEYS)[number], string | undefined>
>;

function restoreEnv() {
  for (const key of ENV_KEYS) {
    if (savedEnv[key] === undefined) delete process.env[key];
    else process.env[key] = savedEnv[key];
  }
  vi.unstubAllGlobals();
  resetDailyReflectQuota();
}

function goodJson() {
  return JSON.stringify({
    verseId: "2.47",
    reflection: GOOD_REFLECTION,
    takeaway: GOOD_TAKEAWAY,
    mood: "Anxious",
    alternates: [
      { verseId: "2.48", reflection: ALT_A_REFLECTION, takeaway: ALT_A_TAKEAWAY },
      { verseId: "6.5", reflection: ALT_B_REFLECTION, takeaway: ALT_B_TAKEAWAY },
    ],
  });
}

function request(text: string, ip = "203.0.113.8") {
  return new Request("http://local/api/reflect", {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-forwarded-for": ip },
    body: JSON.stringify({ text }),
  });
}

describe("daily reflect limit", () => {
  afterEach(() => {
    restoreEnv();
  });

  it("allows up to the daily limit, then falls back for that IP only", () => {
    expect(dailyReflectLimit("")).toBe(DEFAULT_DAILY_REFLECT_LIMIT);
    expect(dailyReflectLimit("7")).toBe(7);
    expect(dailyReflectLimit("0")).toBe(DEFAULT_DAILY_REFLECT_LIMIT);
    expect(dailyReflectLimit("nope")).toBe(DEFAULT_DAILY_REFLECT_LIMIT);

    const store = new Map();
    const start = 1_700_000_000_000;
    for (let i = 0; i < 20; i += 1) {
      expect(takeReflectSlot(store, "203.0.113.4", start, 20).allowed).toBe(true);
    }
    expect(takeReflectSlot(store, "203.0.113.4", start + 1_000, 20)).toEqual({ allowed: false, limit: 20, remaining: 0 });
    expect(takeReflectSlot(store, "198.51.100.9", start, 20).allowed).toBe(true);
    expect(takeReflectSlot(store, "203.0.113.4", start + REFLECT_WINDOW_MS, 20).allowed).toBe(true);
    expect(clientAddress(new Request("http://local", { headers: { "x-forwarded-for": "203.0.113.4, 10.0.0.8" } }))).toBe(
      "203.0.113.4",
    );
  });

  it("skips the model once the IP is over the cap and keeps the on-phone verse", async () => {
    delete process.env.OPENAI_API_KEY;
    delete process.env.XAI_API_KEY;
    delete process.env.GEMINI_API_KEY;
    resetDailyReflectQuota();
    process.env.DAILY_REFLECT_LIMIT = "1";
    const offline = await POST(request(DRIVING_TEST));
    expect(await offline.json()).toEqual({ fallback: true, reason: "no_key", retrievalEngine: "tfidf" });

    process.env.GEMINI_API_KEY = "gm-test";
    process.env.DAILY_REFLECT_LIMIT = "2";
    resetDailyReflectQuota();
    let calls = 0;
    vi.stubGlobal("fetch", async () => {
      calls += 1;
      return Response.json({ candidates: [{ content: { parts: [{ text: goodJson() }] } }] });
    });

    const bad = await POST(new Request("http://local/api/reflect", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-forwarded-for": "203.0.113.8" },
      body: "{",
    }));
    expect(bad.status).toBe(400);
    expect(calls).toBe(0);

    const first = await POST(request(DRIVING_TEST));
    const second = await POST(request(DRIVING_TEST, "203.0.113.8, 10.0.0.1"));
    expect(first.status).toBe(200);
    expect(second.status).toBe(200);
    expect((await first.json()) as { rateLimited?: boolean }).not.toHaveProperty("rateLimited");
    expect(calls).toBe(2);

    const third = await POST(request(DRIVING_TEST));
    const thirdBody = await third.json();
    expect(thirdBody).toEqual({
      fallback: true,
      reason: "rate_limited",
      rateLimited: true,
      retrievalEngine: "tfidf",
    });
    expect(JSON.stringify(thirdBody)).not.toContain("vicroads");
    expect(calls).toBe(2);

    const other = await POST(request(DRIVING_TEST, "198.51.100.20"));
    expect(calls).toBe(3);
    expect((await other.json()) as { verseId: string }).toHaveProperty("verseId");

    const local = createLocalEntry({ text: DRIVING_TEST, source: "text", id: "capped" });
    const limited = applyReflectPayload(local, {
      fallback: true,
      reason: "rate_limited",
      rateLimited: true,
      retrievalEngine: "tfidf",
    });
    expect(limited.rateLimited).toBe(true);
    expect(limited.reflectionSource).toBe("local");
    expect(limited.verseId).toBe(local.verseId);
    expect(limited.text).toBe(local.text);
    expect(JSON.stringify(limited.explanation)).not.toContain(DRIVING_TEST.slice(0, 48));
  });
});
