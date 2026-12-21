import { afterEach, describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/transcribe/route";
import { MAX_AUDIO_BYTES } from "@/lib/audio";
import { resetDailyTranscribeQuota } from "@/lib/rateLimit";
import { transcribeMoment } from "@/lib/transcribe";

const ENV_KEYS = ["OPENAI_API_KEY", "DAILY_TRANSCRIBE_LIMIT"] as const;
const savedEnv = Object.fromEntries(ENV_KEYS.map((key) => [key, process.env[key]])) as Partial<
  Record<(typeof ENV_KEYS)[number], string | undefined>
>;

function restoreEnv() {
  for (const key of ENV_KEYS) {
    if (savedEnv[key] === undefined) delete process.env[key];
    else process.env[key] = savedEnv[key];
  }
  vi.unstubAllGlobals();
  resetDailyTranscribeQuota();
}

function audioBytes(size = 800): Uint8Array {
  return new Uint8Array(size).fill(7);
}

function request(input: {
  bytes?: Uint8Array;
  type?: string;
  mimeType?: string;
  ip?: string;
  omitFile?: boolean;
}): Request {
  const form = new FormData();
  if (!input.omitFile) {
    const bytes = input.bytes ?? audioBytes();
    const copy = new Uint8Array(bytes.byteLength);
    copy.set(bytes);
    form.set("audio", new Blob([copy], { type: input.type ?? "audio/webm" }), "moment.webm");
  }
  if (input.mimeType) form.set("mimeType", input.mimeType);
  form.set("preferredLanguage", "hi");
  return new Request("http://local/api/transcribe", {
    method: "POST",
    headers: { "x-forwarded-for": input.ip ?? "203.0.113.8" },
    body: form,
  });
}

describe("transcribe route", () => {
  afterEach(() => {
    restoreEnv();
  });

  it("rejects a missing key, missing audio, a bad mime type, and an oversized body", async () => {
    delete process.env.OPENAI_API_KEY;
    const noKey = await POST(request({}));
    expect(noKey.status).toBe(503);
    expect(await noKey.json()).toEqual({ error: "no_key" });

    process.env.OPENAI_API_KEY = "sk-test";
    const missing = await POST(request({ omitFile: true }));
    expect(missing.status).toBe(400);
    expect(await missing.json()).toEqual({ error: "missing_audio" });

    const badMime = await POST(request({ type: "application/json", mimeType: "application/json" }));
    expect(badMime.status).toBe(400);
    expect(await badMime.json()).toEqual({ error: "mime" });

    const huge = await POST(request({ bytes: audioBytes(MAX_AUDIO_BYTES + 8) }));
    expect(huge.status).toBe(400);
    expect(await huge.json()).toEqual({ error: "too_large" });
  });

  it("accepts Safari mp4 and Chrome webm, and returns original plus English text", async () => {
    process.env.OPENAI_API_KEY = "sk-test";
    const calls: string[] = [];
    vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      calls.push(url);
      if (url.includes("/audio/transcriptions")) {
        const body = init?.body;
        expect(body).toBeInstanceOf(FormData);
        const form = body as FormData;
        expect(form.get("model")).toBe("gpt-transcribe");
        return Response.json({
          text: "आज परीक्षा है और मैं घबराया हुआ हूँ",
          languages: [{ code: "hi" }],
        });
      }
      if (url.includes("/chat/completions")) {
        return Response.json({
          choices: [{ message: { content: "I have an exam today and I feel nervous." } }],
        });
      }
      return new Response("nope", { status: 500 });
    });

    const webm = await POST(request({ type: "audio/webm;codecs=opus", mimeType: "audio/webm;codecs=opus" }));
    expect(webm.status).toBe(200);
    expect(await webm.json()).toEqual({
      transcript: "आज परीक्षा है और मैं घबराया हुआ हूँ",
      matchingText: "I have an exam today and I feel nervous.",
      languages: ["hi"],
    });

    const mp4 = await POST(request({ type: "audio/mp4", mimeType: "audio/mp4", ip: "198.51.100.4" }));
    expect(mp4.status).toBe(200);
    expect(calls.some((url) => url.includes("/audio/transcriptions"))).toBe(true);
  });

  it("rate limits transcription the same way as reflections", async () => {
    process.env.OPENAI_API_KEY = "sk-test";
    process.env.DAILY_TRANSCRIBE_LIMIT = "1";
    resetDailyTranscribeQuota();
    vi.stubGlobal("fetch", async (input: RequestInfo | URL) => {
      if (String(input).includes("/audio/transcriptions")) {
        return Response.json({ text: "The evening walk was quiet and good.", languages: [{ code: "en" }] });
      }
      return new Response("nope", { status: 500 });
    });

    const first = await POST(request({ type: "audio/webm" }));
    expect(first.status).toBe(200);
    const second = await POST(request({ type: "audio/webm" }));
    expect(second.status).toBe(429);
    expect(await second.json()).toEqual({ error: "rate_limited" });
  });

  it("falls back across transcription models and never needs to persist audio", async () => {
    const models: string[] = [];
    const result = await transcribeMoment({
      bytes: audioBytes(),
      mimeType: "audio/mp4",
      preferredLanguage: "ta",
      env: { OPENAI_API_KEY: "sk-test" },
      fetchImpl: (async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        if (url.includes("/audio/transcriptions")) {
          const form = init?.body as FormData;
          models.push(String(form.get("model")));
          if (form.get("model") === "gpt-transcribe") {
            return Response.json({ error: { message: "model missing" } }, { status: 404 });
          }
          return Response.json({ text: "The review with my manager is tomorrow.", languages: [{ code: "en" }] });
        }
        return new Response("nope", { status: 500 });
      }) as typeof fetch,
    });
    expect(models).toEqual(["gpt-transcribe", "gpt-4o-mini-transcribe"]);
    expect(result).toEqual({
      ok: true,
      result: {
        transcript: "The review with my manager is tomorrow.",
        matchingText: "The review with my manager is tomorrow.",
        languages: ["en"],
      },
    });
  });
});
