import { afterEach, describe, expect, it, vi } from "vitest";
import { GET } from "@/app/api/pronounce/route";
import {
  PRONOUNCE_CACHE_CONTROL,
  parsePronounceVerseId,
  resetPronounceCache,
  synthesizeVerseAudio,
} from "@/lib/pronounce";
import { resetDailyPronounceQuota } from "@/lib/rateLimit";
import { getShloka } from "@/lib/shlokas";

const ENV_KEYS = ["OPENAI_API_KEY", "DAILY_PRONOUNCE_LIMIT"] as const;
const savedEnv = Object.fromEntries(ENV_KEYS.map((key) => [key, process.env[key]])) as Partial<
  Record<(typeof ENV_KEYS)[number], string | undefined>
>;

function restoreEnv() {
  for (const key of ENV_KEYS) {
    if (savedEnv[key] === undefined) delete process.env[key];
    else process.env[key] = savedEnv[key];
  }
  vi.unstubAllGlobals();
  resetDailyPronounceQuota();
  resetPronounceCache();
}

function request(verseId?: string, ip = "203.0.113.8") {
  const url = verseId == null ? "http://local/api/pronounce" : `http://local/api/pronounce?verseId=${encodeURIComponent(verseId)}`;
  return new Request(url, { headers: { "x-forwarded-for": ip } });
}

function audioResponse(bytes = new Uint8Array([1, 2, 3, 4])) {
  return new Response(bytes, { status: 200, headers: { "Content-Type": "audio/mpeg" } });
}

describe("pronounce verse id", () => {
  it("accepts only ids that exist in the verified corpus", () => {
    expect(parsePronounceVerseId(null)).toEqual({ ok: false, status: 400, reason: "missing" });
    expect(parsePronounceVerseId("not-a-verse")).toEqual({ ok: false, status: 400, reason: "invalid" });
    expect(parsePronounceVerseId("99.1")).toEqual({ ok: false, status: 404, reason: "unknown" });
    const checked = parsePronounceVerseId("2.47");
    expect(checked.ok).toBe(true);
    if (checked.ok) {
      expect(checked.devanagari).toBe(getShloka("2.47")?.devanagari);
      expect(checked.devanagari).toContain("कर्मण्येवाधिकारस्ते");
    }
  });
});

describe("pronounce route", () => {
  afterEach(() => {
    restoreEnv();
  });

  it("rejects a missing, invalid, or unknown verse id before calling a model", async () => {
    process.env.OPENAI_API_KEY = "sk-test";
    let calls = 0;
    vi.stubGlobal("fetch", async () => {
      calls += 1;
      return audioResponse();
    });
    expect((await GET(request())).status).toBe(400);
    expect((await GET(request("drop table"))).status).toBe(400);
    expect((await GET(request("99.1"))).status).toBe(404);
    expect(calls).toBe(0);
  });

  it("falls back through instruction-capable TTS models and caches the audio", async () => {
    process.env.OPENAI_API_KEY = "sk-test";
    const models: string[] = [];
    const inputs: string[] = [];
    vi.stubGlobal("fetch", async (_input: RequestInfo | URL, init?: RequestInit) => {
      const body = JSON.parse(String(init?.body ?? "{}")) as { model?: string; input?: string; instructions?: string; speed?: number };
      models.push(body.model ?? "");
      inputs.push(body.input ?? "");
      if (body.model === "gpt-4o-mini-tts-2025-12-15" || body.model === "gpt-4o-mini-tts") {
        expect(body.instructions).toMatch(/Sanskrit/);
        expect(body.instructions).toMatch(/danda/);
        expect(body.instructions).toMatch(/reverently/);
        expect(body.instructions).not.toMatch(/[—–]/);
        expect(body.speed).toBe(0.88);
        return new Response("nope", { status: 404 });
      }
      expect(body.model).toBe("tts-1");
      expect(body.instructions).toBeUndefined();
      return audioResponse(new Uint8Array([9, 8, 7]));
    });

    const first = await GET(request("2.47"));
    expect(first.status).toBe(200);
    expect(first.headers.get("Cache-Control")).toBe(PRONOUNCE_CACHE_CONTROL);
    expect(first.headers.get("Content-Type")).toBe("audio/mpeg");
    expect(new Uint8Array(await first.arrayBuffer())).toEqual(new Uint8Array([9, 8, 7]));
    expect(models).toEqual(["gpt-4o-mini-tts-2025-12-15", "gpt-4o-mini-tts", "tts-1"]);
    expect(inputs[0]).toBe(getShloka("2.47")?.devanagari);

    const second = await GET(request("2.47"));
    expect(second.status).toBe(200);
    expect(models).toHaveLength(3);
  });

  it("rate limits uncached requests for one IP", async () => {
    process.env.OPENAI_API_KEY = "sk-test";
    process.env.DAILY_PRONOUNCE_LIMIT = "1";
    vi.stubGlobal("fetch", async () => audioResponse());
    expect((await GET(request("2.47"))).status).toBe(200);
    expect((await GET(request("2.48"))).status).toBe(429);
    expect((await GET(request("2.47"))).status).toBe(200);
  });

  it("returns no audio when the key is missing and the verse is uncached", async () => {
    delete process.env.OPENAI_API_KEY;
    const missing = await GET(request("2.47"));
    expect(missing.status).toBe(503);
    expect(await missing.json()).toEqual({ error: "no_key" });
  });

  it("asks the speech helper to try both models", async () => {
    const models: string[] = [];
    const spoken = await synthesizeVerseAudio({
      text: "कर्म",
      apiKey: "sk-test",
      fetchImpl: async (_input, init) => {
        const body = JSON.parse(String(init?.body ?? "{}")) as { model?: string };
        models.push(body.model ?? "");
        if (body.model !== "tts-1") return new Response("no", { status: 500 });
        return audioResponse(new Uint8Array([5]));
      },
    });
    expect(spoken.ok).toBe(true);
    expect(models).toEqual(["gpt-4o-mini-tts-2025-12-15", "gpt-4o-mini-tts", "tts-1"]);
  });
});
