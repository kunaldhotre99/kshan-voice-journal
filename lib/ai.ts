import { acceptModelReflection } from "./guard";
import type { CandidateBrief } from "./match";
import { parseMood } from "./mood";
import { getShloka } from "./shlokas";
import type { Mood } from "./types";

export type ProviderId = "openai" | "gemini" | "xai";

export type ProviderConfig = {
  id: ProviderId;
  model: string;
  apiKey: string;
};

export const REFLECTION_SYSTEM_PROMPT = `You write the reflection for Kshan, a one-minute journal. You are given the person's own words and a list of verified Bhagavad Gita verses. Choose exactly one verseId from that list. Never invent a verse, a chapter, or Sanskrit. Do not output Devanagari.

Choose the verse whose meaning meets this minute. For a high-stakes exam, test, interview, performance, or any moment where the person is clinging to an outcome (a licence, a job, a move, a result), prefer 2.47, 2.48, or 6.5 when that id is in the list. 2.47 is the right to act without owning the fruit. 2.48 is evenness in success and in failure. 6.5 is refusing to side with the voice that sinks you. If the minute has no clear situation, choose 2.14 when it is listed.

Return JSON only, with this shape:
{"verseId":"2.47","takeaway":"...","reflection":"...","mood":"Anxious"}

takeaway: one line, under 140 characters, no line break, specific to their situation, the line they can carry.
reflection: 3 or 4 warm, grounded sentences. Weave their concrete situation into the verse in your own words. Never paste their raw text, and never begin with "This minute was specific". No greeting. Do not say you are a model.
mood: exactly one of Calm, Stressed, Anxious, Grateful, Frustrated, Hopeful, Overwhelmed, Energised, Sad, Peaceful.`;

/** Tried in order when the preferred OpenAI model is missing or rejects the request. */
export const OPENAI_REFLECTION_FALLBACKS = ["gpt-6.1-sol", "gpt-6.1-terra", "gpt-4o-mini"] as const;

const DEFAULT_MODEL: Record<ProviderId, string> = {
  openai: OPENAI_REFLECTION_FALLBACKS[0],
  gemini: "gemini-2.0-flash",
  xai: "grok-3-mini",
};

/** GPT-5 and GPT-6 reasoning models reject a non-default temperature and `max_tokens`. */
export function isReasoningChatModel(model: string): boolean {
  return /^gpt-(5|6)([.-]|$)/i.test(model.trim());
}

export function openaiModelChain(selected: string): string[] {
  const chain: string[] = [];
  for (const model of [selected.trim(), ...OPENAI_REFLECTION_FALLBACKS]) {
    if (model && !chain.includes(model)) chain.push(model);
  }
  return chain;
}

export async function isRetryableModelError(response: Response): Promise<boolean> {
  if (response.status === 404) return true;
  if (response.status !== 400 && response.status !== 403) return false;
  let message = "";
  let code = "";
  let param = "";
  try {
    const payload = (await response.json()) as {
      error?: { message?: unknown; code?: unknown; param?: unknown };
    };
    const error = payload?.error;
    if (error && typeof error === "object") {
      if (typeof error.message === "string") message = error.message;
      if (typeof error.code === "string") code = error.code;
      if (typeof error.param === "string") param = error.param;
    }
  } catch {
    return false;
  }
  if (code === "model_not_found" || code === "unsupported_parameter" || code === "unsupported_value") return true;
  if (param === "temperature" || param === "max_tokens" || param === "max_completion_tokens") return true;
  return /does not exist|do not have access|model_not_found|unsupported parameter|unsupported value|unknown parameter|not supported with this model/i.test(
    message,
  );
}

export function resolveProvider(env: Record<string, string | undefined>): ProviderConfig | null {
  const openai = env.OPENAI_API_KEY?.trim();
  if (openai) {
    return { id: "openai", model: env.OPENAI_MODEL?.trim() || DEFAULT_MODEL.openai, apiKey: openai };
  }
  const gemini = env.GEMINI_API_KEY?.trim();
  if (gemini) {
    return { id: "gemini", model: env.GEMINI_MODEL?.trim() || DEFAULT_MODEL.gemini, apiKey: gemini };
  }
  const xai = env.XAI_API_KEY?.trim();
  if (xai) {
    return { id: "xai", model: env.XAI_MODEL?.trim() || DEFAULT_MODEL.xai, apiKey: xai };
  }
  return null;
}

export function providerRequest(
  provider: ProviderConfig,
  system: string,
  user: string,
): { url: string; init: RequestInit } {
  if (provider.id === "gemini") {
    return {
      url: `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(provider.model)}:generateContent`,
      init: {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "x-goog-api-key": provider.apiKey,
        },
        body: JSON.stringify({
          systemInstruction: { parts: [{ text: system }] },
          contents: [{ role: "user", parts: [{ text: user }] }],
          generationConfig: { temperature: 0.4, responseMimeType: "application/json" },
        }),
      },
    };
  }

  const url =
    provider.id === "xai" ? "https://api.x.ai/v1/chat/completions" : "https://api.openai.com/v1/chat/completions";
  const body: Record<string, unknown> = {
    model: provider.model,
    response_format: { type: "json_object" },
    messages: [
      { role: "system", content: system },
      { role: "user", content: user },
    ],
  };
  if (provider.id === "openai") {
    body.max_completion_tokens = isReasoningChatModel(provider.model) ? 4096 : 800;
    if (!isReasoningChatModel(provider.model)) body.temperature = 0.4;
  } else {
    body.temperature = 0.4;
  }
  return {
    url,
    init: {
      method: "POST",
      headers: {
        Authorization: `Bearer ${provider.apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
    },
  };
}

export function extractCompletion(providerId: ProviderId, payload: unknown): string | null {
  if (!payload || typeof payload !== "object") return null;
  if (providerId === "gemini") {
    const candidates = (payload as { candidates?: unknown }).candidates;
    if (!Array.isArray(candidates)) return null;
    const parts = (candidates[0] as { content?: { parts?: unknown } } | undefined)?.content?.parts;
    if (!Array.isArray(parts)) return null;
    const text = parts
      .map((part) => (part && typeof part === "object" && typeof (part as { text?: unknown }).text === "string"
        ? (part as { text: string }).text
        : ""))
      .join("")
      .trim();
    return text || null;
  }

  const choices = (payload as { choices?: unknown }).choices;
  if (!Array.isArray(choices)) return null;
  const content = (choices[0] as { message?: { content?: unknown } } | undefined)?.message?.content;
  if (typeof content === "string" && content.trim()) return content.trim();
  if (Array.isArray(content)) {
    const text = content
      .map((part) => (part && typeof part === "object" && typeof (part as { text?: unknown }).text === "string"
        ? (part as { text: string }).text
        : ""))
      .join("")
      .trim();
    return text || null;
  }
  return null;
}

export function parseModelJson(content: string): Record<string, unknown> | null {
  const trimmed = content.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  const read = (value: string): Record<string, unknown> | null => {
    try {
      const parsed = JSON.parse(value) as unknown;
      if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) return null;
      return parsed as Record<string, unknown>;
    } catch {
      return null;
    }
  };
  const direct = read(trimmed);
  if (direct) return direct;
  const start = trimmed.indexOf("{");
  const end = trimmed.lastIndexOf("}");
  if (start >= 0 && end > start) return read(trimmed.slice(start, end + 1));
  return null;
}

export type ChosenReflection = {
  verseId: string;
  explanation: string;
  takeaway: string;
  mood: Mood | null;
};

export function acceptChosenReflection(input: {
  content: string;
  candidateIds: string[];
  userText: string;
}): { ok: true; reflection: ChosenReflection } | { ok: false; reason: string } {
  const parsed = parseModelJson(input.content);
  if (!parsed) return { ok: false, reason: "shape" };

  const rawId = typeof parsed.verseId === "string" ? parsed.verseId : typeof parsed.verse_id === "string" ? parsed.verse_id : "";
  const verseId = rawId.replace(/^["']|["']$/g, "").trim();
  const explanationSource = typeof parsed.reflection === "string" ? parsed.reflection : parsed.explanation;
  const explanation = typeof explanationSource === "string" ? explanationSource.trim() : "";
  const takeaway = typeof parsed.takeaway === "string" ? parsed.takeaway.trim() : "";
  if (!verseId || !explanation || !takeaway) return { ok: false, reason: "shape" };

  const verse = getShloka(verseId);
  if (!verse) return { ok: false, reason: "not_in_corpus" };
  if (verse.kind !== "guidance") return { ok: false, reason: "not_guidance" };
  if (!input.candidateIds.includes(verse.id)) return { ok: false, reason: "not_candidate" };

  const verdict = acceptModelReflection({
    explanation,
    takeaway,
    verseId: verse.id,
    devanagari: verse.devanagari,
    userText: input.userText,
  });
  if (!verdict.ok) return verdict;

  return {
    ok: true,
    reflection: {
      verseId: verse.id,
      explanation,
      takeaway,
      mood: parseMood(parsed.mood),
    },
  };
}

export type Completion =
  | { ok: true; content: string; model: string }
  | { ok: false; reason: "upstream" | "empty" | "error" };

export function reflectionUserPayload(text: string, candidates: CandidateBrief[]): string {
  return JSON.stringify({ words: text, candidates });
}

export async function completeReflection(
  provider: ProviderConfig,
  text: string,
  briefs: CandidateBrief[],
  signal: AbortSignal,
): Promise<Completion> {
  const models = provider.id === "openai" ? openaiModelChain(provider.model) : [provider.model];
  for (let index = 0; index < models.length; index += 1) {
    const model = models[index];
    const request = providerRequest(
      { ...provider, model },
      REFLECTION_SYSTEM_PROMPT,
      reflectionUserPayload(text, briefs),
    );
    try {
      const response = await fetch(request.url, { ...request.init, signal });
      if (!response.ok) {
        const retry = provider.id === "openai" && index < models.length - 1 && (await isRetryableModelError(response));
        if (retry) continue;
        return { ok: false, reason: "upstream" };
      }
      const payload = (await response.json()) as unknown;
      const content = extractCompletion(provider.id, payload);
      if (!content) return { ok: false, reason: "empty" };
      return { ok: true, content, model };
    } catch {
      return { ok: false, reason: "error" };
    }
  }
  return { ok: false, reason: "upstream" };
}
