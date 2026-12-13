import { afterEach, describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/reflect/route";
import {
  acceptChosenReflection,
  extractCompletion,
  parseModelJson,
  providerRequest,
  resolveProvider,
} from "@/lib/ai";
import { applyModelReflection, createLocalEntry } from "@/lib/entries";
import { selectCandidates } from "@/lib/match";
import { getShloka, GUIDANCE } from "@/lib/shlokas";

const DRIVING_TEST =
  "I am a beginner learner driver and i have an exam tomorrow. The drive test in vicroads. I urgently need to get the driving licence as its a requirement for my rmo role when i move to tas in 3 weeks so need to pass...";

const GOOD_REFLECTION =
  "A driving test is tomorrow, and the licence is part of a move for work. Your claim is on the drive itself, not on whether the examiner passes you. Take the next honest action as a beginner, and let the result arrive without becoming your worth.";

const GOOD_TAKEAWAY = "Do the drive in front of you, and let the result sit outside your worth.";

const ENV_KEYS = ["OPENAI_API_KEY", "GEMINI_API_KEY", "XAI_API_KEY", "OPENAI_MODEL", "GEMINI_MODEL", "XAI_MODEL"] as const;

function goodJson(verseId: string, mood = "Anxious") {
  return JSON.stringify({
    verseId,
    reflection: GOOD_REFLECTION,
    takeaway: GOOD_TAKEAWAY,
    mood,
  });
}

function openaiPayload(content: string) {
  return { choices: [{ message: { content } }] };
}

function geminiPayload(content: string) {
  return { candidates: [{ content: { parts: [{ text: content }] } }] };
}

const savedEnv = Object.fromEntries(ENV_KEYS.map((key) => [key, process.env[key]])) as Partial<
  Record<(typeof ENV_KEYS)[number], string | undefined>
>;

function restoreEnv() {
  for (const key of ENV_KEYS) {
    if (savedEnv[key] === undefined) delete process.env[key];
    else process.env[key] = savedEnv[key];
  }
  vi.unstubAllGlobals();
}

describe("multi-provider reflection", () => {
  afterEach(() => {
    restoreEnv();
  });

  it("picks the first configured key, in OpenAI, Gemini, then xAI order", () => {
    expect(resolveProvider({ OPENAI_API_KEY: "sk", GEMINI_API_KEY: "gm", XAI_API_KEY: "x" })).toEqual({
      id: "openai",
      model: "gpt-4o-mini",
      apiKey: "sk",
    });
    expect(resolveProvider({ OPENAI_API_KEY: "  ", GEMINI_API_KEY: "gm", XAI_API_KEY: "x" })?.id).toBe("gemini");
    expect(resolveProvider({ GEMINI_API_KEY: "gm", XAI_API_KEY: "x" })).toMatchObject({
      id: "gemini",
      model: "gemini-2.0-flash",
    });
    expect(resolveProvider({ XAI_API_KEY: "x" })).toMatchObject({ id: "xai", model: "grok-3-mini" });
    expect(resolveProvider({ OPENAI_MODEL: "gpt-4o-mini-custom", OPENAI_API_KEY: "sk" })?.model).toBe(
      "gpt-4o-mini-custom",
    );
    expect(resolveProvider({})).toBeNull();
  });

  it("parses OpenAI, Gemini, and xAI payloads, including fenced JSON", () => {
    const fenced = "```json\n" + goodJson("2.47") + "\n```";
    expect(extractCompletion("openai", openaiPayload(fenced))).toBe(fenced);
    expect(extractCompletion("xai", openaiPayload(goodJson("2.48")))).toBe(goodJson("2.48"));
    expect(extractCompletion("gemini", geminiPayload(goodJson("6.5")))).toBe(goodJson("6.5"));
    expect(extractCompletion("gemini", { candidates: [] })).toBeNull();
    expect(extractCompletion("openai", { choices: [{ message: { content: "" } }] })).toBeNull();
    expect(extractCompletion("openai", { choices: [{ message: { content: [{ text: "alpha" }, { text: "beta" }] } }] })).toBe(
      "alphabeta",
    );

    const parsed = parseModelJson(fenced);
    expect(parsed?.verseId).toBe("2.47");
    expect(parseModelJson("here you go {\"verseId\":\"2.48\",\"takeaway\":\"Stay even.\"}")?.verseId).toBe("2.48");

    const openai = providerRequest(
      { id: "openai", model: "gpt-4o-mini", apiKey: "sk-test" },
      "system",
      "{}",
    );
    expect(openai.url).toBe("https://api.openai.com/v1/chat/completions");
    expect(String(openai.init.body)).toContain("gpt-4o-mini");
    expect((openai.init.headers as Record<string, string>).Authorization).toBe("Bearer sk-test");

    const gemini = providerRequest(
      { id: "gemini", model: "gemini-2.0-flash", apiKey: "gm-test" },
      "system",
      "{}",
    );
    expect(gemini.url).toContain("generativelanguage.googleapis.com");
    expect(gemini.url).toContain("gemini-2.0-flash");
    expect((gemini.init.headers as Record<string, string>)["x-goog-api-key"]).toBe("gm-test");

    const xai = providerRequest({ id: "xai", model: "grok-3-mini", apiKey: "x-test" }, "system", "{}");
    expect(xai.url).toBe("https://api.x.ai/v1/chat/completions");
    expect(String(xai.init.body)).toContain("grok-3-mini");
  });

  it("accepts one candidate verse and rejects anything outside the corpus", () => {
    const candidates = selectCandidates(DRIVING_TEST);
    const ids = candidates.map((verse) => verse.id);
    expect(ids).toEqual(expect.arrayContaining(["2.47", "2.48", "6.5"]));

    const accepted = acceptChosenReflection({
      content: goodJson("2.48", "Stressed"),
      candidateIds: ids,
      userText: DRIVING_TEST,
    });
    expect(accepted.ok).toBe(true);
    if (accepted.ok) {
      expect(accepted.reflection.verseId).toBe("2.48");
      expect(accepted.reflection.mood).toBe("Stressed");
      expect(getShloka(accepted.reflection.verseId)?.kind).toBe("guidance");
    }

    const missing = acceptChosenReflection({
      content: goodJson("19.1"),
      candidateIds: ids,
      userText: DRIVING_TEST,
    });
    expect(missing).toEqual({ ok: false, reason: "not_in_corpus" });

    const narrative = acceptChosenReflection({
      content: goodJson("1.1"),
      candidateIds: [...ids, "1.1"],
      userText: DRIVING_TEST,
    });
    expect(narrative).toEqual({ ok: false, reason: "not_guidance" });
    expect(getShloka("1.1")?.kind).toBe("narrative");

    const outsider = GUIDANCE.find((verse) => !ids.includes(verse.id));
    expect(outsider).toBeTruthy();
    const notCandidate = acceptChosenReflection({
      content: goodJson(outsider!.id),
      candidateIds: ids,
      userText: DRIVING_TEST,
    });
    expect(notCandidate).toEqual({ ok: false, reason: "not_candidate" });

    const quoted = acceptChosenReflection({
      content: JSON.stringify({
        verseId: "2.47",
        reflection: `This minute was specific: "${DRIVING_TEST}" Stay with the driving test and the licence.`,
        takeaway: GOOD_TAKEAWAY,
        mood: "Anxious",
      }),
      candidateIds: ids,
      userText: DRIVING_TEST,
    });
    expect(quoted).toEqual({ ok: false, reason: "verbatim" });
  });

  it("applies a validated model choice onto the local entry and drops a bad verse", () => {
    const local = createLocalEntry({ text: DRIVING_TEST, source: "text", id: "kunal" });
    expect(local.verseId).toBe("2.47");
    const updated = applyModelReflection(local, {
      verseId: "2.48",
      reflection: GOOD_REFLECTION,
      takeaway: GOOD_TAKEAWAY,
      mood: "stressed",
    });
    expect(updated?.verseId).toBe("2.48");
    expect(updated?.mood).toBe("Stressed");
    expect(updated?.reflectionSource).toBe("model");
    expect(updated?.themes).toEqual(getShloka("2.48")?.themes);
    expect(applyModelReflection(local, { verseId: "19.1", explanation: GOOD_REFLECTION, takeaway: GOOD_TAKEAWAY })).toBeNull();
    expect(applyModelReflection(local, { verseId: "1.1", explanation: GOOD_REFLECTION, takeaway: GOOD_TAKEAWAY })).toBeNull();
  });

  it("calls the configured provider and rejects a verse the model invented", async () => {
    delete process.env.OPENAI_API_KEY;
    delete process.env.GEMINI_API_KEY;
    delete process.env.XAI_API_KEY;
    const offline = await POST(request(DRIVING_TEST));
    expect(offline.status).toBe(200);
    expect(await offline.json()).toEqual({ fallback: true, reason: "no_key" });

    let url = "";
    let body = "";
    vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
      url = String(input);
      body = String(init?.body ?? "");
      return new Response(JSON.stringify(openaiPayload(goodJson("2.47"))), { status: 200 });
    });

    process.env.OPENAI_API_KEY = "sk-test";
    process.env.GEMINI_API_KEY = "gm-test";
    const live = await POST(request(DRIVING_TEST));
    expect(live.status).toBe(200);
    const liveBody = (await live.json()) as { verseId: string; provider: string; explanation: string; mood: string };
    expect(url).toContain("api.openai.com");
    expect(body).toContain("gpt-4o-mini");
    expect(body).toContain("2.47");
    expect(liveBody.verseId).toBe("2.47");
    expect(liveBody.provider).toBe("openai");
    expect(liveBody.mood).toBe("Anxious");
    expect(liveBody.explanation).toContain("driving");
    expect(getShloka(liveBody.verseId)?.kind).toBe("guidance");

    vi.stubGlobal("fetch", async () => new Response(JSON.stringify(openaiPayload(goodJson("19.1"))), { status: 200 }));
    const invented = await POST(request(DRIVING_TEST));
    expect(invented.status).toBe(422);
    expect(await invented.json()).toEqual({ fallback: true, reason: "not_in_corpus" });

    delete process.env.OPENAI_API_KEY;
    process.env.GEMINI_API_KEY = "gm-test";
    vi.stubGlobal("fetch", async (input: RequestInfo | URL) => {
      url = String(input);
      return new Response(JSON.stringify(geminiPayload(goodJson("6.5", "Anxious"))), { status: 200 });
    });
    const gemini = await POST(request(DRIVING_TEST));
    expect(gemini.status).toBe(200);
    expect(url).toContain("generativelanguage.googleapis.com");
    expect(url).toContain("gemini-2.0-flash");
    expect(((await gemini.json()) as { verseId: string; provider: string }).provider).toBe("gemini");

    delete process.env.GEMINI_API_KEY;
    process.env.XAI_API_KEY = "x-test";
    vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
      url = String(input);
      body = String(init?.body ?? "");
      return new Response(JSON.stringify(openaiPayload(goodJson("2.48"))), { status: 200 });
    });
    const xai = await POST(request(DRIVING_TEST));
    expect(xai.status).toBe(200);
    expect(url).toBe("https://api.x.ai/v1/chat/completions");
    expect(body).toContain("grok-3-mini");
    expect(((await xai.json()) as { provider: string }).provider).toBe("xai");

    vi.stubGlobal("fetch", async () => new Response("nope", { status: 500 }));
    const upstream = await POST(request(DRIVING_TEST));
    expect(upstream.status).toBe(502);
    expect(await upstream.json()).toEqual({ fallback: true, reason: "upstream" });
  });
});

function request(text: string) {
  return new Request("http://local/api/reflect", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text }),
  });
}
