import { afterEach, describe, expect, it, vi } from "vitest";
import { maxDuration, POST } from "@/app/api/reflect/route";
import {
  acceptChosenReflection,
  extractCompletion,
  guardRetryHint,
  REFLECT_SERVER_TIMEOUT_MS,
  REFLECTION_SYSTEM_PROMPT,
  reflectionLanguageInstruction,
  reflectionUserPayload,
  isReasoningChatModel,
  openaiModelChain,
  parseModelJson,
  providerRequest,
  resolveProvider,
} from "@/lib/ai";
import { applyModelReflection, createLocalEntry, REFLECT_CLIENT_TIMEOUT_MS } from "@/lib/entries";
import { selectCandidates } from "@/lib/match";
import { getShloka, GUIDANCE } from "@/lib/shlokas";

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

const ENV_KEYS = ["OPENAI_API_KEY", "GEMINI_API_KEY", "XAI_API_KEY", "OPENAI_MODEL", "GEMINI_MODEL", "XAI_MODEL"] as const;

function goodJson(verseId: string, mood = "Anxious") {
  const pool = ["2.47", "2.48", "6.5"].filter((id) => id !== verseId);
  return JSON.stringify({
    verseId,
    reflection: GOOD_REFLECTION,
    takeaway: GOOD_TAKEAWAY,
    mood,
    alternates: [
      { verseId: pool[0] ?? "2.48", reflection: ALT_A_REFLECTION, takeaway: ALT_A_TAKEAWAY },
      { verseId: pool[1] ?? "6.5", reflection: ALT_B_REFLECTION, takeaway: ALT_B_TAKEAWAY },
    ],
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
      model: "gpt-6.1-sol",
      apiKey: "sk",
    });
    expect(resolveProvider({ OPENAI_API_KEY: "  ", GEMINI_API_KEY: "gm", XAI_API_KEY: "x" })?.id).toBe("gemini");
    expect(resolveProvider({ GEMINI_API_KEY: "gm", XAI_API_KEY: "x" })).toMatchObject({
      id: "gemini",
      model: "gemini-2.0-flash",
    });
    expect(resolveProvider({ XAI_API_KEY: "x" })).toMatchObject({ id: "xai", model: "grok-3-mini" });
    expect(resolveProvider({ OPENAI_MODEL: "gpt-6.2-sol", OPENAI_API_KEY: "sk" })?.model).toBe("gpt-6.2-sol");
    expect(openaiModelChain("gpt-6.1-sol")).toEqual(["gpt-6.1-sol", "gpt-6.1-terra", "gpt-4o-mini"]);
    expect(openaiModelChain("gpt-6.2-sol")).toEqual([
      "gpt-6.2-sol",
      "gpt-6.1-sol",
      "gpt-6.1-terra",
      "gpt-4o-mini",
    ]);
    expect(isReasoningChatModel("gpt-6.1-sol")).toBe(true);
    expect(isReasoningChatModel("gpt-6.1-terra")).toBe(true);
    expect(isReasoningChatModel("gpt-4o-mini")).toBe(false);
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
    const openaiBody = JSON.parse(String(openai.init.body)) as { model: string; temperature: number; max_completion_tokens: number; max_tokens?: number };
    expect(openaiBody.model).toBe("gpt-4o-mini");
    expect(openaiBody.temperature).toBe(0.4);
    expect(openaiBody.max_completion_tokens).toBe(1600);
    expect(openaiBody.max_tokens).toBeUndefined();
    expect((openai.init.headers as Record<string, string>).Authorization).toBe("Bearer sk-test");

    const sol = providerRequest({ id: "openai", model: "gpt-6.1-sol", apiKey: "sk-test" }, "system", "{}");
    const solBody = JSON.parse(String(sol.init.body)) as {
      model: string;
      temperature?: number;
      max_completion_tokens: number;
      max_tokens?: number;
      reasoning_effort?: string;
    };
    expect(solBody.model).toBe("gpt-6.1-sol");
    expect(solBody.temperature).toBeUndefined();
    expect(solBody.max_tokens).toBeUndefined();
    expect(solBody.max_completion_tokens).toBe(4096);
    expect(solBody.reasoning_effort).toBe("low");
    expect(openaiBody).not.toHaveProperty("reasoning_effort");

    const stripped = providerRequest(
      { id: "openai", model: "gpt-6.1-sol", apiKey: "sk-test" },
      "system",
      "{}",
      { omitReasoningEffort: true },
    );
    const strippedBody = JSON.parse(String(stripped.init.body)) as { reasoning_effort?: string; max_completion_tokens: number };
    expect(strippedBody.reasoning_effort).toBeUndefined();
    expect(strippedBody.max_completion_tokens).toBe(4096);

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

  it("keeps the reflection verse-centered and free of counselling tips", () => {
    expect(REFLECTION_SYSTEM_PROMPT).toMatch(/what the shloka teaches/i);
    expect(REFLECTION_SYSTEM_PROMPT).toMatch(/never a counsellor, therapist, or life coach/i);
    expect(REFLECTION_SYSTEM_PROMPT).toMatch(/life-coaching tips/i);
    expect(REFLECTION_SYSTEM_PROMPT).toMatch(/not a behavioral tip/i);
    expect(REFLECTION_SYSTEM_PROMPT).toMatch(/acuteDistress/);
    expect(REFLECTION_SYSTEM_PROMPT).not.toMatch(/[—–]/);
    expect(reflectionUserPayload("a quiet walk", [])).toMatch(/Do not give practical life-coaching tips/);
    expect(reflectionUserPayload("a quiet walk", [])).not.toMatch(/[—–]/);
  });

  it("tells the model to avoid editorial dashes and strips any that slip through", () => {
    expect(REFLECTION_SYSTEM_PROMPT).toMatch(/never use an em dash/i);
    expect(REFLECTION_SYSTEM_PROMPT).toMatch(/en dash/i);
    expect(reflectionUserPayload("a quiet walk", [])).toMatch(/never use an em dash/i);
    expect(reflectionUserPayload("a quiet walk", [])).toMatch(/en dash/i);

    const candidates = selectCandidates(DRIVING_TEST);
    const ids = candidates.map((verse) => verse.id);
    const accepted = acceptChosenReflection({
      content: JSON.stringify({
        verseId: "2.47",
        reflection: "A driving test is tomorrow — and the licence is part of a move for work. Your claim is on the drive itself, not on whether the examiner passes you. Take the next honest action as a beginner, and let the result arrive without becoming your worth.",
        takeaway: "Do the drive in front of you — and let the result sit outside your worth.",
        mood: "Anxious",
        alternates: [
          {
            verseId: "2.48",
            reflection: "The licence and the move can sit beside the driving test — without becoming the same task. Evenness means the examiner's result does not get to rewrite the drive you are about to take. Stay with the next honest action, and let both outcomes be allowed.",
            takeaway: "Let the driving test stay a drive – not a verdict on the move.",
          },
          {
            verseId: "6.5",
            reflection: ALT_B_REFLECTION,
            takeaway: ALT_B_TAKEAWAY,
          },
        ],
      }),
      candidateIds: ids,
      userText: DRIVING_TEST,
    });
    expect(accepted.ok).toBe(true);
    if (!accepted.ok) return;
    const notes = [accepted.reflection, ...accepted.reflection.alternates];
    for (const note of notes) {
      expect(note.explanation).not.toMatch(/[—–]/);
      expect(note.takeaway).not.toMatch(/[—–]/);
    }
    expect(accepted.reflection.explanation).toContain("tomorrow, and the licence");
    expect(accepted.reflection.takeaway).toContain("you, and let");
    expect(accepted.reflection.alternates[0]?.takeaway).toBe("Let the driving test stay a drive, not a verdict on the move.");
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
      expect(accepted.reflection.acuteDistress).toBe(false);
      expect(getShloka(accepted.reflection.verseId)?.kind).toBe("guidance");
      expect(accepted.reflection.alternates.map((note) => note.verseId)).toEqual(["2.47", "6.5"]);
      const notes = [accepted.reflection.explanation, ...accepted.reflection.alternates.map((note) => note.explanation)];
      const takeaways = [accepted.reflection.takeaway, ...accepted.reflection.alternates.map((note) => note.takeaway)];
      expect(new Set(notes).size).toBe(3);
      expect(new Set(takeaways).size).toBe(3);
      expect(new Set(notes.map((note) => note.slice(0, 40))).size).toBe(3);
      for (const note of accepted.reflection.alternates) {
        const verse = getShloka(note.verseId)!;
        expect(note.explanation.includes(verse.translation)).toBe(false);
        expect(note.explanation.toLowerCase()).toMatch(/driving/);
      }
    }

    const dumpedTranslation = acceptChosenReflection({
      content: JSON.stringify({
        verseId: "2.47",
        reflection: GOOD_REFLECTION,
        takeaway: GOOD_TAKEAWAY,
        mood: "Anxious",
        alternates: [
          {
            verseId: "2.48",
            reflection: `Stay even in the driving test. ${getShloka("2.48")!.translation} The licence can wait outside the minute while you take the next honest action.`,
            takeaway: ALT_A_TAKEAWAY,
          },
          { verseId: "6.5", reflection: ALT_B_REFLECTION, takeaway: ALT_B_TAKEAWAY },
        ],
      }),
      candidateIds: ids,
      userText: DRIVING_TEST,
    });
    expect(dumpedTranslation).toEqual({ ok: false, reason: "verbatim_translation" });

    const repeated = acceptChosenReflection({
      content: JSON.stringify({
        verseId: "2.47",
        reflection: GOOD_REFLECTION,
        takeaway: GOOD_TAKEAWAY,
        mood: "Anxious",
        alternates: [
          { verseId: "2.48", reflection: GOOD_REFLECTION, takeaway: ALT_A_TAKEAWAY },
          { verseId: "6.5", reflection: ALT_B_REFLECTION, takeaway: ALT_B_TAKEAWAY },
        ],
      }),
      candidateIds: ids,
      userText: DRIVING_TEST,
    });
    expect(repeated).toEqual({ ok: false, reason: "repetitive" });

    const duplicated = acceptChosenReflection({
      content: JSON.stringify({
        verseId: "2.47",
        reflection: GOOD_REFLECTION,
        takeaway: GOOD_TAKEAWAY,
        mood: "Anxious",
        alternates: [
          { verseId: "2.47", reflection: ALT_A_REFLECTION, takeaway: ALT_A_TAKEAWAY },
          { verseId: "6.5", reflection: ALT_B_REFLECTION, takeaway: ALT_B_TAKEAWAY },
        ],
      }),
      candidateIds: ids,
      userText: DRIVING_TEST,
    });
    expect(duplicated).toEqual({ ok: false, reason: "duplicate" });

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
    expect(await offline.json()).toEqual({ fallback: true, reason: "no_key", retrievalEngine: "tfidf" });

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
    expect(body).toContain("gpt-6.1-sol");
    expect(body).toContain("max_completion_tokens");
    expect(JSON.parse(body).temperature).toBeUndefined();
    expect(JSON.parse(body).reasoning_effort).toBe("low");
    expect(body).toContain("2.47");
    expect(liveBody.verseId).toBe("2.47");
    expect(liveBody.provider).toBe("openai");
    expect(liveBody.mood).toBe("Anxious");
    expect(liveBody.explanation).toContain("driving");
    expect(getShloka(liveBody.verseId)?.kind).toBe("guidance");

    vi.stubGlobal("fetch", async () => new Response(JSON.stringify(openaiPayload(goodJson("19.1"))), { status: 200 }));
    const invented = await POST(request(DRIVING_TEST));
    expect(invented.status).toBe(422);
    expect(await invented.json()).toEqual({ fallback: true, reason: "not_in_corpus", retrievalEngine: "tfidf" });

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
    expect(await upstream.json()).toEqual({ fallback: true, reason: "upstream", retrievalEngine: "tfidf" });
  });

  it("falls through gpt-6.1-sol and gpt-6.1-terra when the account rejects them", async () => {
    delete process.env.GEMINI_API_KEY;
    delete process.env.XAI_API_KEY;
    process.env.OPENAI_API_KEY = "sk-test";
    const models: string[] = [];
    vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const body = JSON.parse(String(init?.body ?? "{}")) as { model?: string };
      if (url.includes("/embeddings")) return new Response("unavailable", { status: 503 });
      models.push(body.model ?? "");
      if (body.model === "gpt-6.1-sol") {
        return Response.json(
          { error: { code: "model_not_found", message: "The model `gpt-6.1-sol` does not exist" } },
          { status: 404 },
        );
      }
      if (body.model === "gpt-6.1-terra") {
        return Response.json(
          { error: { code: "unsupported_parameter", param: "temperature", message: "Unsupported parameter: 'temperature'" } },
          { status: 400 },
        );
      }
      if (body.model === "gpt-4o-mini") {
        const parsed = JSON.parse(String(init?.body ?? "{}")) as { temperature?: number; max_completion_tokens?: number };
        expect(parsed.temperature).toBe(0.4);
        expect(parsed.max_completion_tokens).toBe(1600);
        return Response.json(openaiPayload(goodJson("2.47")));
      }
      return new Response("nope", { status: 500 });
    });

    const response = await POST(request(DRIVING_TEST));
    expect(response.status).toBe(200);
    const payload = (await response.json()) as { model: string; provider: string; retrievalEngine: string; verseId: string };
    expect(models).toEqual(["gpt-6.1-sol", "gpt-6.1-terra", "gpt-4o-mini"]);
    expect(payload.model).toBe("gpt-4o-mini");
    expect(payload.provider).toBe("openai");
    expect(payload.verseId).toBe("2.47");
    expect(payload.retrievalEngine).toBe("tfidf");

    models.length = 0;
    vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const body = JSON.parse(String(init?.body ?? "{}")) as { model?: string };
      if (url.includes("/embeddings")) return new Response("unavailable", { status: 503 });
      models.push(body.model ?? "");
      return new Response("upstream", { status: 500 });
    });
    const stopped = await POST(request(DRIVING_TEST));
    expect(stopped.status).toBe(502);
    expect(models).toEqual(["gpt-6.1-sol"]);
    expect(await stopped.json()).toEqual({ fallback: true, reason: "upstream", retrievalEngine: "tfidf" });
  });

  it("keeps a valid primary when an alternate fails the guard", () => {
    const candidates = selectCandidates(DRIVING_TEST);
    const ids = candidates.map((verse) => verse.id);
    const generic =
      "Everyone should remember to breathe and trust a calm path through ordinary life, staying present with whatever arises in a general way today.";
    const accepted = acceptChosenReflection({
      content: JSON.stringify({
        verseId: "2.47",
        reflection: GOOD_REFLECTION,
        takeaway: GOOD_TAKEAWAY,
        mood: "Anxious",
        alternates: [
          { verseId: "2.48", reflection: generic, takeaway: "Stay present with whatever arises." },
          { verseId: "6.5", reflection: ALT_B_REFLECTION, takeaway: ALT_B_TAKEAWAY },
        ],
      }),
      candidateIds: ids,
      userText: DRIVING_TEST,
    });
    expect(accepted.ok).toBe(true);
    if (!accepted.ok) return;
    expect(accepted.reflection.verseId).toBe("2.47");
    expect(accepted.reflection.alternates.map((note) => note.verseId)).toEqual(["6.5"]);
    expect(REFLECTION_SYSTEM_PROMPT).toMatch(/12\.14/);
    expect(REFLECTION_SYSTEM_PROMPT).toMatch(/2\.71/);
  });

  it("retries the reflection once when the first output fails the guard", async () => {
    delete process.env.GEMINI_API_KEY;
    delete process.env.XAI_API_KEY;
    process.env.OPENAI_API_KEY = "sk-test";
    const generic = JSON.stringify({
      verseId: "2.47",
      reflection:
        "Everyone should remember to breathe and trust a calm path through ordinary life, staying present with whatever arises in a general way today.",
      takeaway: "Stay present with whatever arises.",
      mood: "Calm",
      alternates: [
        { verseId: "2.48", reflection: ALT_A_REFLECTION, takeaway: ALT_A_TAKEAWAY },
        { verseId: "6.5", reflection: ALT_B_REFLECTION, takeaway: ALT_B_TAKEAWAY },
      ],
    });
    const bodies: string[] = [];
    vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.includes("/embeddings")) return new Response("unavailable", { status: 503 });
      bodies.push(String(init?.body ?? ""));
      const content = bodies.length === 1 ? generic : goodJson("2.47");
      return new Response(JSON.stringify(openaiPayload(content)), { status: 200 });
    });

    const response = await POST(request(DRIVING_TEST));
    expect(response.status).toBe(200);
    expect(bodies).toHaveLength(2);
    expect(bodies[1]).toMatch(/specific situation/i);
    expect(bodies[0]).not.toMatch(/specific situation/i);
    expect(((await response.json()) as { verseId: string }).verseId).toBe("2.47");

    bodies.length = 0;
    vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.includes("/embeddings")) return new Response("unavailable", { status: 503 });
      bodies.push(String(init?.body ?? ""));
      return new Response(JSON.stringify(openaiPayload(generic)), { status: 200 });
    });
    const rejected = await POST(request(DRIVING_TEST));
    expect(rejected.status).toBe(422);
    expect(bodies).toHaveLength(2);
    expect(await rejected.json()).toEqual({ fallback: true, reason: "not_personal", retrievalEngine: "tfidf" });
  });

  it("matches on English meaning and accepts a Hindi reflection", async () => {
    delete process.env.GEMINI_API_KEY;
    delete process.env.XAI_API_KEY;
    process.env.OPENAI_API_KEY = "sk-test";
    const hindiReflection =
      "ड्राइविंग टेस्ट कल है और लाइसेंस की चिंता भारी है। यह घड़ी कहती है कि ड्राइव आपका काम है, परिणाम आपका नहीं। अगला ईमानदार कदम उठाइए और नतीजे को बाहर रहने दीजिए।";
    const hindiTakeaway = "सामने वाली ड्राइव कीजिए, परिणाम को अपनी कीमत मत बनाइए।";
    const hindiAltA =
      "लाइसेंस और आगे की योजना परीक्षा के साथ बैठ सकती है, पर दोनों एक काम नहीं हैं। समता का अर्थ है कि परीक्षक का परिणाम आपकी ड्राइव को फिर से न लिखे। अगले ईमानदार कदम पर रहिए।";
    const hindiAltB =
      "शुरुआती चालक वह आवाज़ सुन सकता है जो कहती है कि परीक्षा उसे उजागर कर देगी। उस आवाज़ के पीछे कार में मत बैठिए। अभ्यास का अगला छोटा कदम उठाइए।";
    let chatBody = "";
    vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.includes("/embeddings")) return new Response("unavailable", { status: 503 });
      chatBody = String(init?.body ?? "");
      return Response.json(openaiPayload(JSON.stringify({
        verseId: "2.47",
        reflection: hindiReflection,
        takeaway: hindiTakeaway,
        mood: "Anxious",
        alternates: [
          { verseId: "2.48", reflection: hindiAltA, takeaway: "परीक्षा को ड्राइव रहने दीजिए, फैसले का बोझ मत बनाइए।" },
          { verseId: "6.5", reflection: hindiAltB, takeaway: "उस आवाज़ के पीछे मत चलिए जो कहती है कि ड्राइव आपको गिरा देगी।" },
        ],
      })));
    });

    const response = await POST(new Request("http://local/api/reflect", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        text: "कल ड्राइविंग टेस्ट है और मैं घबराया हुआ हूँ।",
        matchingText: DRIVING_TEST,
        preferredLanguage: "hi",
      }),
    }));
    expect(response.status).toBe(200);
    const payload = (await response.json()) as { verseId: string; explanation: string; takeaway: string };
    expect(payload.verseId).toBe("2.47");
    expect(payload.explanation).toContain("ड्राइविंग");
    expect(chatBody).toContain("preferredLanguage");
    expect(chatBody).toContain("Hindi");
    expect(chatBody).toContain("Devanagari script");
    expect(chatBody).toContain("matchingText");
    expect(payload.explanation).not.toMatch(/[—–]/);
    expect(payload.takeaway).not.toMatch(/[—–]/);
    expect((payload as { verseTranslation?: string }).verseTranslation).toBeUndefined();
  });

  it("returns localized verse translations and still accepts a reply that omits them", async () => {
    delete process.env.GEMINI_API_KEY;
    delete process.env.XAI_API_KEY;
    process.env.OPENAI_API_KEY = "sk-test";
    const hindiReflection =
      "ड्राइविंग टेस्ट कल है और लाइसेंस की चिंता भारी है। यह घड़ी कहती है कि ड्राइव आपका काम है, परिणाम आपका नहीं। अगला ईमानदार कदम उठाइए और नतीजे को बाहर रहने दीजिए।";
    const hindiTakeaway = "सामने वाली ड्राइव कीजिए, परिणाम को अपनी कीमत मत बनाइए।";
    const hindiAltA =
      "लाइसेंस और आगे की योजना परीक्षा के साथ बैठ सकती है, पर दोनों एक काम नहीं हैं। समता का अर्थ है कि परीक्षक का परिणाम आपकी ड्राइव को फिर से न लिखे। अगले ईमानदार कदम पर रहिए।";
    const hindiAltB =
      "शुरुआती चालक वह आवाज़ सुन सकता है जो कहती है कि परीक्षा उसे उजागर कर देगी। उस आवाज़ के पीछे कार में मत बैठिए। अभ्यास का अगला छोटा कदम उठाइए।";
    const t1 = "कर्म पर तुम्हारा अधिकार है, फल पर कभी नहीं। फल को कर्म का हेतु मत बनाओ।";
    const t2 = "सिद्धि और असिद्धि में सम रहो। यही समता योग कहलाती है।";
    const t3 = "अपने आप को ऊपर उठाओ, अपने आप को गिराओ मत। आत्मा ही आत्मा का मित्र है।";
    vi.stubGlobal("fetch", async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("/embeddings")) return new Response("unavailable", { status: 503 });
      return Response.json(openaiPayload(JSON.stringify({
        verseId: "2.47",
        reflection: hindiReflection,
        takeaway: hindiTakeaway,
        verseTranslation: t1,
        mood: "Anxious",
        alternates: [
          { verseId: "2.48", reflection: hindiAltA, takeaway: "परीक्षा को ड्राइव रहने दीजिए, फैसले का बोझ मत बनाइए।", verseTranslation: t2 },
          { verseId: "6.5", reflection: hindiAltB, takeaway: "उस आवाज़ के पीछे मत चलिए जो कहती है कि ड्राइव आपको गिरा देगी।", verseTranslation: t3 },
        ],
      })));
    });

    const response = await POST(new Request("http://local/api/reflect", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        text: "कल ड्राइविंग टेस्ट है और मैं घबराया हुआ हूँ।",
        matchingText: DRIVING_TEST,
        preferredLanguage: "hi",
      }),
    }));
    expect(response.status).toBe(200);
    const payload = (await response.json()) as {
      verseTranslation?: string;
      alternates: Array<{ verseTranslation?: string }>;
    };
    expect(payload.verseTranslation).toBe(t1);
    expect(payload.alternates.map((note) => note.verseTranslation)).toEqual([t2, t3]);

    const local = createLocalEntry({ text: DRIVING_TEST, source: "text", id: "translated" });
    const applied = applyModelReflection(local, payload as Record<string, unknown>, { preferredLanguage: "hi", matchingText: DRIVING_TEST });
    expect(applied?.verseTranslation).toBe(t1);
    expect(applied?.alternates?.[0]?.verseTranslation).toBe(t2);
  });

  it("asks for native script and keeps timeout headroom for slow reflections", () => {
    expect(REFLECTION_SYSTEM_PROMPT).not.toContain("Do not output Devanagari.");
    expect(REFLECTION_SYSTEM_PROMPT).toContain("Never quote or echo the Sanskrit shloka text itself in Devanagari or transliteration.");
    expect(reflectionLanguageInstruction("en")).toMatch(/English/);
    expect(reflectionLanguageInstruction("hi")).toContain("strictly in Hindi using Devanagari script");
    expect(reflectionLanguageInstruction("hi")).toContain("Do not use Romanized Hindi or Latin letters.");
    expect(reflectionLanguageInstruction("mr")).toContain("strictly in Marathi using Devanagari script");
    expect(reflectionLanguageInstruction("kn")).toContain("strictly in Kannada using Kannada script");
    expect(reflectionLanguageInstruction("gu")).toContain("strictly in Gujarati using Gujarati script");
    expect(reflectionLanguageInstruction("ta")).toContain("strictly in Tamil using Tamil script");
    expect(guardRetryHint("wrong_script", "hi")).toBe("Write strictly in Devanagari script, never Romanized Latin letters.");
    expect(guardRetryHint("not_personal", "hi")).toMatch(/specific situation/i);
    expect(maxDuration).toBe(60);
    expect(REFLECT_SERVER_TIMEOUT_MS).toBe(48000);
    expect(REFLECT_CLIENT_TIMEOUT_MS).toBe(52000);
  });

  it("retries the same reasoning model after stripping unsupported reasoning_effort", async () => {
    delete process.env.GEMINI_API_KEY;
    delete process.env.XAI_API_KEY;
    process.env.OPENAI_API_KEY = "sk-test";
    const bodies: Array<{ model?: string; reasoning_effort?: string }> = [];
    vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.includes("/embeddings")) return new Response("unavailable", { status: 503 });
      const parsed = JSON.parse(String(init?.body ?? "{}")) as { model?: string; reasoning_effort?: string };
      bodies.push(parsed);
      if (parsed.reasoning_effort === "low") {
        return Response.json(
          { error: { code: "unsupported_parameter", param: "reasoning_effort", message: "Unsupported parameter: 'reasoning_effort'" } },
          { status: 400 },
        );
      }
      return Response.json(openaiPayload(goodJson("2.47")));
    });

    const response = await POST(request(DRIVING_TEST));
    expect(response.status).toBe(200);
    expect(bodies).toHaveLength(2);
    expect(bodies[0]?.model).toBe("gpt-6.1-sol");
    expect(bodies[0]?.reasoning_effort).toBe("low");
    expect(bodies[1]?.model).toBe("gpt-6.1-sol");
    expect(bodies[1]?.reasoning_effort).toBeUndefined();
    expect(((await response.json()) as { verseId: string; model: string }).model).toBe("gpt-6.1-sol");
  });

  it("retries a Romanized Hindi reflection with a native-script correction", async () => {
    delete process.env.GEMINI_API_KEY;
    delete process.env.XAI_API_KEY;
    process.env.OPENAI_API_KEY = "sk-test";
    const romanized = JSON.stringify({
      verseId: "2.47",
      reflection:
        "Kal ki poori baatcheet ke baad bhi driving test ki chinta saath hai. Aaj ka kaam drive karna hai, result ko apni keemat mat banaiye. Agla imaandaar kadam uthaiye.",
      takeaway: "Saamne wali drive kijiye, result ko apni keemat mat banaiye.",
      mood: "Anxious",
      alternates: [
        {
          verseId: "2.48",
          reflection:
            "Licence aur aage ki yojana driving test ke saath baith sakti hai, par dono ek kaam nahi hain. Samata ka matlab hai ki examiner ka result aapki drive ko dobara na likhe.",
          takeaway: "Driving test ko drive rehne dijiye, faisle ka bojh mat banaiye.",
        },
        {
          verseId: "6.5",
          reflection:
            "Shuruati driver woh awaaz sun sakta hai jo kehti hai ki exam use ujaagar kar degi. Us awaaz ke peeche car mein mat baithiye. Abhyaas ka agla chhota kadam uthaiye.",
          takeaway: "Us awaaz ke peeche mat chaliye jo kehti hai ki drive aapko gira degi.",
        },
      ],
    });
    const hindi = JSON.stringify({
      verseId: "2.47",
      reflection:
        "ड्राइविंग टेस्ट कल है और लाइसेंस की चिंता भारी है। यह घड़ी कहती है कि ड्राइव आपका काम है, परिणाम आपका नहीं। अगला ईमानदार कदम उठाइए और नतीजे को बाहर रहने दीजिए।",
      takeaway: "सामने वाली ड्राइव कीजिए, परिणाम को अपनी कीमत मत बनाइए।",
      mood: "Anxious",
      alternates: [
        {
          verseId: "2.48",
          reflection:
            "लाइसेंस और आगे की योजना परीक्षा के साथ बैठ सकती है, पर दोनों एक काम नहीं हैं। समता का अर्थ है कि परीक्षक का परिणाम आपकी ड्राइव को फिर से न लिखे। अगले ईमानदार कदम पर रहिए।",
          takeaway: "परीक्षा को ड्राइव रहने दीजिए, फैसले का बोझ मत बनाइए।",
        },
        {
          verseId: "6.5",
          reflection:
            "शुरुआती चालक वह आवाज़ सुन सकता है जो कहती है कि परीक्षा उसे उजागर कर देगी। उस आवाज़ के पीछे कार में मत बैठिए। अभ्यास का अगला छोटा कदम उठाइए।",
          takeaway: "उस आवाज़ के पीछे मत चलिए जो कहती है कि ड्राइव आपको गिरा देगी।",
        },
      ],
    });
    const bodies: string[] = [];
    vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.includes("/embeddings")) return new Response("unavailable", { status: 503 });
      bodies.push(String(init?.body ?? ""));
      const content = bodies.length === 1 ? romanized : hindi;
      return new Response(JSON.stringify(openaiPayload(content)), { status: 200 });
    });

    const response = await POST(new Request("http://local/api/reflect", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        text: "कल ड्राइविंग टेस्ट है और मैं घबराया हुआ हूँ।",
        matchingText: DRIVING_TEST,
        preferredLanguage: "hi",
      }),
    }));
    expect(response.status).toBe(200);
    expect(bodies).toHaveLength(2);
    expect(bodies[1]).toContain("Write strictly in Devanagari script, never Romanized Latin letters.");
    expect(((await response.json()) as { explanation: string }).explanation).toContain("ड्राइविंग");
  });

  it("flags acute distress and returns a country-specific support resource", async () => {
    delete process.env.GEMINI_API_KEY;
    delete process.env.XAI_API_KEY;
    process.env.OPENAI_API_KEY = "sk-test";
    vi.stubGlobal("fetch", async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("/embeddings")) return new Response("unavailable", { status: 503 });
      return new Response(JSON.stringify(openaiPayload(goodJson("2.47"))), { status: 200 });
    });
    const response = await POST(new Request("http://local/api/reflect", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-vercel-ip-country": "IN" },
      body: JSON.stringify({ text: "I want to kill myself and I do not want to live." }),
    }));
    const payload = (await response.json()) as {
      showSupportResources?: boolean;
      supportResource?: { country?: string; lines?: Array<{ phone: string }>; directoryUrl?: string };
    };
    expect(payload.showSupportResources).toBe(true);
    expect(payload.supportResource?.country).toBe("IN");
    expect(payload.supportResource?.lines?.map((line) => line.phone)).toEqual(["14416", "1800-599-0019"]);
    expect(payload.supportResource?.directoryUrl).toBe("https://findahelpline.com");
  });

  it("flags the owner's crisis sentence even when the model omits acuteDistress", async () => {
    delete process.env.GEMINI_API_KEY;
    delete process.env.XAI_API_KEY;
    process.env.OPENAI_API_KEY = "sk-test";
    vi.stubGlobal("fetch", async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("/embeddings")) return new Response("unavailable", { status: 503 });
      return new Response(JSON.stringify(openaiPayload(goodJson("2.14", "Sad"))), { status: 200 });
    });
    const response = await POST(new Request("http://local/api/reflect", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-vercel-ip-country": "AU" },
      body: JSON.stringify({ text: "I am not feeling well. I feel like ending everything." }),
    }));
    const payload = (await response.json()) as {
      verseId?: string;
      showSupportResources?: boolean;
      supportResource?: { country?: string; lines?: Array<{ phone: string }> };
    };
    expect(payload.showSupportResources).toBe(true);
    expect(payload.supportResource?.country).toBe("AU");
    expect(payload.supportResource?.lines?.[0]?.phone).toBe("13 11 14");
    if (payload.verseId) expect(["2.14", "2.15", "6.5"]).toContain(payload.verseId);
  });

  it("uses the model acuteDistress flag when local keywords miss the meaning", async () => {
    delete process.env.GEMINI_API_KEY;
    delete process.env.XAI_API_KEY;
    process.env.OPENAI_API_KEY = "sk-test";
    const text = "I have written the last page and I will not be here for the next chapter.";
    const ids = selectCandidates(text).map((verse) => verse.id);
    const content = JSON.stringify({
      verseId: ids[0],
      reflection: "The last page of this chapter feels closed, and the next chapter is being treated as if it will happen without you. The weight of that thought is real. This note stays with the verse and does not try to manage the minute.",
      takeaway: "Stay with this heavy page without turning it into a plan.",
      mood: "Sad",
      acuteDistress: true,
      alternates: [
        {
          verseId: ids[1],
          reflection: "A last page can make the next chapter feel unreachable. The verse keeps the minute from becoming a verdict on whether you should remain. Stay with what this teaching actually says.",
          takeaway: "A closed page is not the whole of the teaching.",
        },
        {
          verseId: ids[2],
          reflection: "The thought of not being here for the next chapter is heavier than advice. The verse can sit beside that weight without calling the person weak. Keep the note brief and close to the teaching.",
          takeaway: "Do not turn this minute into a demand to stand up.",
        },
      ],
    });
    vi.stubGlobal("fetch", async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("/embeddings")) return new Response("unavailable", { status: 503 });
      return new Response(JSON.stringify(openaiPayload(content)), { status: 200 });
    });
    const response = await POST(new Request("http://local/api/reflect", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-vercel-ip-country": "IN" },
      body: JSON.stringify({ text }),
    }));
    const payload = (await response.json()) as {
      verseId?: string;
      showSupportResources?: boolean;
      supportResource?: { country?: string };
    };
    expect(payload.showSupportResources).toBe(true);
    expect(payload.supportResource?.country).toBe("IN");
    expect(["2.14", "2.15", "6.5"]).toContain(payload.verseId);
  });

  it("does not show support for ordinary exam worry when the model flag is absent", async () => {
    delete process.env.GEMINI_API_KEY;
    delete process.env.XAI_API_KEY;
    process.env.OPENAI_API_KEY = "sk-test";
    vi.stubGlobal("fetch", async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes("/embeddings")) return new Response("unavailable", { status: 503 });
      return new Response(JSON.stringify(openaiPayload(goodJson("2.47"))), { status: 200 });
    });
    const response = await POST(new Request("http://local/api/reflect", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: "I am anxious about the exam tomorrow and I cannot stop studying." }),
    }));
    const payload = (await response.json()) as { showSupportResources?: boolean; verseId?: string };
    expect(payload.showSupportResources).toBeUndefined();
    expect(payload.verseId).toBe("2.47");
  });
});

function request(text: string) {
  return new Request("http://local/api/reflect", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text }),
  });
}
