import { afterEach, describe, expect, it, vi } from "vitest";
import { GET } from "@/app/api/translate-verse/route";
import { resetDailyTranslateQuota } from "@/lib/rateLimit";
import {
  TRANSLATE_CACHE_CONTROL,
  TRANSLATE_CACHE_VERSION,
  parseTranslateQuery,
  resetTranslateCache,
  translateCacheKey,
  translateSystemPrompt,
} from "@/lib/translateVerse";
import { getShloka } from "@/lib/shlokas";

const ENV_KEYS = ["OPENAI_API_KEY", "DAILY_TRANSLATE_LIMIT"] as const;
const savedEnv = Object.fromEntries(ENV_KEYS.map((key) => [key, process.env[key]])) as Partial<
  Record<(typeof ENV_KEYS)[number], string | undefined>
>;

function restoreEnv() {
  for (const key of ENV_KEYS) {
    if (savedEnv[key] === undefined) delete process.env[key];
    else process.env[key] = savedEnv[key];
  }
  vi.unstubAllGlobals();
  resetDailyTranslateQuota();
  resetTranslateCache();
}

function request(query = "", ip = "203.0.113.9") {
  return new Request(`http://local/api/translate-verse${query}`, { headers: { "x-forwarded-for": ip } });
}

const HINDI =
  "कर्म पर तुम्हारा अधिकार है, फल पर कभी नहीं। फल को कर्म का कारण मत बनाओ, और अकर्म में भी मत अटको।";

describe("translate verse query", () => {
  it("accepts only verified corpus ids and supported languages", () => {
    expect(parseTranslateQuery(null, "hi")).toEqual({ ok: false, status: 400, reason: "missing" });
    expect(parseTranslateQuery("2.47", null)).toEqual({ ok: false, status: 400, reason: "missing" });
    expect(parseTranslateQuery("not-a-verse", "hi")).toEqual({ ok: false, status: 400, reason: "invalid" });
    expect(parseTranslateQuery("2.47", "en")).toEqual({ ok: false, status: 400, reason: "bad_lang" });
    expect(parseTranslateQuery("2.47", "fr")).toEqual({ ok: false, status: 400, reason: "bad_lang" });
    expect(parseTranslateQuery("99.1", "hi")).toEqual({ ok: false, status: 404, reason: "unknown" });
    const checked = parseTranslateQuery("2.47", "hi");
    expect(checked.ok).toBe(true);
    if (checked.ok) {
      expect(checked.english).toBe(getShloka("2.47")?.translation);
    }
  });

  it("asks for natural everyday Marathi and versions the cache", () => {
    const prompt = translateSystemPrompt("mr");
    expect(prompt).toMatch(/everyday Marathi/);
    expect(prompt).toContain("क्रियेवर");
    expect(prompt).toContain("निष्क्रियतेवर चिकटू नका");
    expect(prompt).not.toMatch(/[—–]/);
    expect(translateSystemPrompt("hi")).toMatch(/everyday Hindi/);
    expect(translateSystemPrompt("kn")).toMatch(/everyday Kannada/);
    expect(translateSystemPrompt("gu")).toMatch(/everyday Gujarati/);
    expect(translateSystemPrompt("ta")).toMatch(/everyday Tamil/);
    expect(TRANSLATE_CACHE_VERSION).toBe("v2");
    expect(translateCacheKey("2.47", "mr")).toBe("v2:2.47:mr");
  });
});

describe("translate verse route", () => {
  afterEach(() => {
    restoreEnv();
  });

  it("rejects invalid verse ids and languages before calling a model", async () => {
    process.env.OPENAI_API_KEY = "sk-test";
    let calls = 0;
    vi.stubGlobal("fetch", async () => {
      calls += 1;
      return Response.json({});
    });
    expect((await GET(request())).status).toBe(400);
    expect((await GET(request("?verseId=drop&lang=hi"))).status).toBe(400);
    expect((await GET(request("?verseId=2.47&lang=en"))).status).toBe(400);
    expect((await GET(request("?verseId=99.1&lang=hi"))).status).toBe(404);
    expect(calls).toBe(0);
  });

  it("translates from the verified English meaning and caches the result", async () => {
    process.env.OPENAI_API_KEY = "sk-test";
    let calls = 0;
    vi.stubGlobal("fetch", async (_input: RequestInfo | URL, init?: RequestInit) => {
      calls += 1;
      const body = JSON.parse(String(init?.body ?? "{}")) as { model?: string; messages?: Array<{ content?: string }> };
      expect(body.model).toBe("gpt-4o-mini");
      expect(JSON.stringify(body)).toContain(getShloka("2.47")?.translation ?? "");
      expect(JSON.stringify(body)).not.toMatch(/[—–]/);
      return Response.json({
        choices: [{ message: { content: JSON.stringify({ verseTranslation: HINDI }) } }],
      });
    });

    const first = await GET(request("?verseId=2.47&lang=hi"));
    expect(first.status).toBe(200);
    expect(first.headers.get("Cache-Control")).toBe(TRANSLATE_CACHE_CONTROL);
    expect(await first.json()).toEqual({ verseId: "2.47", lang: "hi", verseTranslation: HINDI });

    const second = await GET(request("?verseId=2.47&lang=hi"));
    expect(second.status).toBe(200);
    expect(calls).toBe(1);
  });

  it("rate limits uncached requests for one IP", async () => {
    process.env.OPENAI_API_KEY = "sk-test";
    process.env.DAILY_TRANSLATE_LIMIT = "1";
    vi.stubGlobal("fetch", async () =>
      Response.json({
        choices: [{ message: { content: JSON.stringify({ verseTranslation: HINDI }) } }],
      }),
    );
    expect((await GET(request("?verseId=2.47&lang=hi"))).status).toBe(200);
    expect((await GET(request("?verseId=2.48&lang=hi"))).status).toBe(429);
    expect((await GET(request("?verseId=2.47&lang=hi"))).status).toBe(200);
  });
});
