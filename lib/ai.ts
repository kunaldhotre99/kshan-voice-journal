import { acceptModelReflection, acceptVerseTranslation, containsVerbatimPassage } from "./guard";
import {
  arcPromptBlock,
  followUpPromptBlock,
  memoryPromptBlocks,
  recurringPromptBlock,
  type EmotionalArc,
  type FollowUpContext,
  type RecurringTheme,
} from "./history";
import { languageName, parsePreferredLanguage, type PreferredLanguage } from "./language";
import { heroRecencyLabel, type CandidateBrief, type RecentHero } from "./match";
import { parseMood } from "./mood";
import { normalize } from "./normalize";
import { humanizeDashes } from "./reflect";
import { readAcuteDistressFlag } from "./safety";
import { getShloka } from "./shlokas";
import type { Mood } from "./types";

export type ProviderId = "openai" | "gemini" | "xai";

export type ProviderConfig = {
  id: ProviderId;
  model: string;
  apiKey: string;
};

export const REFLECT_SERVER_TIMEOUT_MS = 48000;

export const REFLECTION_SYSTEM_PROMPT = `You write the reflection for Kshan, a one-minute journal with the Bhagavad Gita. You are a quiet companion to the verse, never a counsellor, therapist, or life coach. You are given the person's own words and a list of verified Bhagavad Gita verses. Choose a primary verseId and exactly two alternate verseIds from that list. All three ids must be different. Never invent a verse, a chapter, or Sanskrit. Never quote or echo the Sanskrit shloka text itself in Devanagari or transliteration.

Choose the primary verse whose meaning meets this minute. For a high-stakes exam, test, interview, performance, or any moment where the person is clinging to an outcome (a licence, a job, a move, a result), prefer 2.47, 2.48, or 6.5 as the primary when that id is in the list. 2.47 is the right to act without owning the fruit. 2.48 is evenness in success and in failure. 6.5 is refusing to side with the voice that sinks you. If the minute has no clear situation, choose 2.14 when it is listed. If the minute expresses acute distress, prefer 2.14, then 2.15, then 6.5, when that id is in the list. Do not choose a verse that calls the person weak or tells them to stand up. Always include acuteDistress in the JSON as true or false. Set acuteDistress to true only when the person's meaning is that they may want to die, end their life, disappear, never wake up, or not go on living, including indirect or euphemistic wording. Ordinary stress, exam worry, grief, tiredness, overwhelm, and frustration are not acute distress. If acuteDistress is true, prefer 2.14, then 2.15, then 6.5, keep the reflection brief, and do not choose 2.2 or 2.3. When the entry expresses warm gratitude, love, family closeness, or quiet contentment, prefer verses about contentment, peace, and steady equanimity (such as 12.14, 6.19, 2.64, or 2.65 when that id is in the list) over a renunciation verse such as 2.71 (giving up all desires and the sense of mine). The two alternates must be two other ids from the list. Each of the three verses must offer a genuinely different angle on this same situation. Do not repeat the same opening sentence, or the same teaching, across the three notes.

Return JSON only, with this shape:
{"verseId":"2.47","takeaway":"...","reflection":"...","mood":"Anxious","acuteDistress":false,"alternates":[{"verseId":"2.48","takeaway":"...","reflection":"..."},{"verseId":"6.5","takeaway":"...","reflection":"..."}]}
When the preferred language is not English, also include verseTranslation on the primary and on each alternate. Translate the verified English meaning given in that candidate, faithfully, into the requested language and native script, using natural everyday speech rather than stiff or overly formal wording. Do not invent scripture. Do not copy the Sanskrit.

For the primary and for each alternate:
Explain what the shloka teaches, and how that teaching meets what the person shared, in warm, grounded, everyday language.
takeaway: one line, under 140 characters, no line break, drawn directly from the verse's teaching for this moment. It is not a behavioral tip, a task, or a coping instruction.
reflection: 3 or 4 warm, grounded sentences. Stay with the verse's perspective on this moment.
Do not use therapist or counsellor phrasing, clinical reassurance, diagnosis, or step-by-step practical life-coaching tips. Do not tell the person to write a list, talk to a manager, take deep breaths, set boundaries, put the phone down, or follow any other action plan.
Never paste their raw text, and never begin with "This minute was specific".
Never copy, quote, or paraphrase the verse translation inside reflection. The translation is already shown above the note.
No greeting. Do not say you are a model.
Never use an em dash or an en dash in a takeaway or a reflection. Write with periods, commas, and clean sentence breaks. A hyphen inside a word is fine. Those long dashes are not.
Write the takeaway and the reflection in the requested preferred language, in warm everyday speech. If that language is not English, do not switch back to English.
mood: exactly one of Calm, Stressed, Anxious, Grateful, Frustrated, Hopeful, Overwhelmed, Energised, Sad, Peaceful. Put mood only on the primary.`;

export const DISTRESS_REFLECTION_PROMPT =
  "This moment may involve acute distress. Keep the reflection brief, calm, and strictly with the verse. Do not counsel, diagnose, or try to talk the person through a crisis. Do not offer a plan, a breathing exercise, or clinical reassurance. Do not include phone numbers. The app will show real human support separately.";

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

type ModelError = {
  status: number;
  message: string;
  code: string;
  param: string;
};

async function readModelError(response: Response): Promise<ModelError> {
  const empty: ModelError = { status: response.status, message: "", code: "", param: "" };
  if (response.status === 404) return empty;
  if (response.status !== 400 && response.status !== 403) return empty;
  try {
    const payload = (await response.json()) as {
      error?: { message?: unknown; code?: unknown; param?: unknown };
    };
    const error = payload?.error;
    if (error && typeof error === "object") {
      return {
        status: response.status,
        message: typeof error.message === "string" ? error.message : "",
        code: typeof error.code === "string" ? error.code : "",
        param: typeof error.param === "string" ? error.param : "",
      };
    }
  } catch {
    return empty;
  }
  return empty;
}

function rejectsReasoningEffort(error: ModelError): boolean {
  if (error.param === "reasoning_effort") return true;
  return /reasoning_effort/i.test(error.message)
    && /unsupported|unknown parameter|not supported|unrecognized/i.test(error.message);
}

function isRetryableParsedError(error: ModelError): boolean {
  if (error.status === 404) return true;
  if (error.status !== 400 && error.status !== 403) return false;
  if (error.code === "model_not_found" || error.code === "unsupported_parameter" || error.code === "unsupported_value") {
    return true;
  }
  if (
    error.param === "temperature"
    || error.param === "max_tokens"
    || error.param === "max_completion_tokens"
    || error.param === "reasoning_effort"
  ) {
    return true;
  }
  return /does not exist|do not have access|model_not_found|unsupported parameter|unsupported value|unknown parameter|not supported with this model/i.test(
    error.message,
  );
}

export async function isRetryableModelError(response: Response): Promise<boolean> {
  return isRetryableParsedError(await readModelError(response));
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

export type ProviderRequestOptions = {
  omitReasoningEffort?: boolean;
};

export function providerRequest(
  provider: ProviderConfig,
  system: string,
  user: string,
  options: ProviderRequestOptions = {},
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
    body.max_completion_tokens = isReasoningChatModel(provider.model) ? 4096 : 1600;
    if (isReasoningChatModel(provider.model)) {
      if (!options.omitReasoningEffort) body.reasoning_effort = "low";
    } else {
      body.temperature = 0.4;
    }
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

export type VerseNote = {
  verseId: string;
  explanation: string;
  takeaway: string;
  verseTranslation?: string;
};

export type ChosenReflection = {
  verseId: string;
  explanation: string;
  takeaway: string;
  verseTranslation?: string;
  mood: Mood | null;
  acuteDistress: boolean;
  alternates: VerseNote[];
};

/** Reasons from `acceptModelReflection`. A failing alternate with one of these is dropped, not fatal. */
const GUARD_REASONS = new Set([
  "explanation_length",
  "takeaway_length",
  "takeaway_newline",
  "verbatim",
  "foreign_verse",
  "foreign_sanskrit",
  "not_personal",
]);

export const GUARD_RETRY_HINT =
  "Your previous reflection was rejected. Directly reference the user's specific situation and words in the explanation and the takeaway. Stay within the length and format rules. Do not paste their raw entry.";

function nativeScriptLabel(language: PreferredLanguage): string {
  if (language === "hi" || language === "mr") return "Devanagari script";
  if (language === "kn") return "Kannada script";
  if (language === "gu") return "Gujarati script";
  if (language === "ta") return "Tamil script";
  return "English";
}

export function reflectionLanguageInstruction(language: PreferredLanguage): string {
  if (language === "en") {
    return "Write the takeaway and the reflection in English. Use warm, natural everyday language.";
  }
  const name = languageName(language);
  const verseHint = language === "mr"
    ? " For Marathi verseTranslation, use natural everyday Marathi. Write क्रियेवर rather than क्रियावर, and do not use stiff phrases such as निष्क्रियतेवर चिकटू नका."
    : " Keep verseTranslation in simple everyday speech, not stiff or overly formal wording.";
  return `Write both \`takeaway\` and \`reflection\` (for the primary verse and both alternates) strictly in ${name} using ${nativeScriptLabel(language)}. Do not use Romanized ${name} or Latin letters. Use warm, natural everyday language. Also return \`verseTranslation\` for the primary verse and for each alternate, translating that candidate's verified English meaning faithfully into ${name} using ${nativeScriptLabel(language)}.${verseHint}`;
}

export function nativeScriptRetryHint(language: PreferredLanguage): string {
  return `Write strictly in ${nativeScriptLabel(language)}, never Romanized Latin letters.`;
}

export function guardRetryHint(reason: string, language: PreferredLanguage): string {
  if (reason === "wrong_script" && language !== "en") return nativeScriptRetryHint(language);
  return GUARD_RETRY_HINT;
}

function openingKey(text: string): string {
  const latin = normalize(text).slice(0, 48);
  if (latin) return latin;
  return text.trim().slice(0, 48);
}

function readNote(value: unknown): { verseId: string; explanation: string; takeaway: string; verseTranslation?: string } | null {
  if (!value || typeof value !== "object") return null;
  const record = value as Record<string, unknown>;
  const rawId = typeof record.verseId === "string" ? record.verseId : typeof record.verse_id === "string" ? record.verse_id : "";
  const verseId = rawId.replace(/^["']|["']$/g, "").trim();
  const explanationSource = typeof record.reflection === "string" ? record.reflection : record.explanation;
  const explanation = typeof explanationSource === "string" ? humanizeDashes(explanationSource.trim()) : "";
  const takeaway = typeof record.takeaway === "string" ? humanizeDashes(record.takeaway.trim()) : "";
  const verseTranslation = typeof record.verseTranslation === "string" ? humanizeDashes(record.verseTranslation.trim()) : undefined;
  if (!verseId || !explanation || !takeaway) return null;
  return { verseId, explanation, takeaway, ...(verseTranslation ? { verseTranslation } : {}) };
}

function acceptVerseNote(
  note: { verseId: string; explanation: string; takeaway: string; verseTranslation?: string },
  candidateIds: string[],
  userText: string,
  preferredLanguage?: string,
): { ok: true; verseId: string; explanation: string; takeaway: string; verseTranslation?: string } | { ok: false; reason: string } {
  const verse = getShloka(note.verseId);
  if (!verse) return { ok: false, reason: "not_in_corpus" };
  if (verse.kind !== "guidance") return { ok: false, reason: "not_guidance" };
  if (!candidateIds.includes(verse.id)) return { ok: false, reason: "not_candidate" };
  if (containsVerbatimPassage(note.explanation, verse.translation) || containsVerbatimPassage(note.takeaway, verse.translation)) {
    return { ok: false, reason: "verbatim_translation" };
  }
  const verdict = acceptModelReflection({
    explanation: note.explanation,
    takeaway: note.takeaway,
    verseId: verse.id,
    devanagari: verse.devanagari,
    userText,
    preferredLanguage,
    verseTranslation: note.verseTranslation,
  });
  if (!verdict.ok) return verdict;
  const translated = acceptVerseTranslation(note.verseTranslation, preferredLanguage);
  if (!translated.ok) return translated;
  return {
    ok: true,
    verseId: verse.id,
    explanation: note.explanation,
    takeaway: note.takeaway,
    ...(translated.translation ? { verseTranslation: translated.translation } : {}),
  };
}

export function acceptChosenReflection(input: {
  content: string;
  candidateIds: string[];
  userText: string;
  preferredLanguage?: string;
}): { ok: true; reflection: ChosenReflection } | { ok: false; reason: string } {
  const parsed = parseModelJson(input.content);
  if (!parsed) return { ok: false, reason: "shape" };

  const primary = readNote(parsed);
  if (!primary) return { ok: false, reason: "shape" };
  const acceptedPrimary = acceptVerseNote(primary, input.candidateIds, input.userText, input.preferredLanguage);
  if (!acceptedPrimary.ok) return acceptedPrimary;

  const rawAlternates = Array.isArray(parsed.alternates) ? parsed.alternates : [];
  const alternates: VerseNote[] = [];
  const seen = new Set<string>([acceptedPrimary.verseId]);
  let guardDropped = 0;
  for (const item of rawAlternates) {
    const note = readNote(item);
    if (!note) return { ok: false, reason: "alternates" };
    if (seen.has(note.verseId)) return { ok: false, reason: "duplicate" };
    const accepted = acceptVerseNote(note, input.candidateIds, input.userText, input.preferredLanguage);
    if (!accepted.ok) {
      if (GUARD_REASONS.has(accepted.reason)) {
        guardDropped += 1;
        continue;
      }
      return accepted;
    }
    seen.add(accepted.verseId);
    alternates.push(accepted);
    if (alternates.length === 2) break;
  }
  if (alternates.length < 2 && guardDropped === 0) return { ok: false, reason: "alternates" };

  const notes = [acceptedPrimary, ...alternates];
  const openings = notes.map((note) => openingKey(note.explanation));
  if (new Set(openings).size !== notes.length) return { ok: false, reason: "repetitive" };
  for (let i = 0; i < notes.length; i += 1) {
    for (let j = i + 1; j < notes.length; j += 1) {
      if (containsVerbatimPassage(notes[i].explanation, notes[j].explanation, 48)) {
        return { ok: false, reason: "repetitive" };
      }
    }
  }

  return {
    ok: true,
    reflection: {
      verseId: acceptedPrimary.verseId,
      explanation: acceptedPrimary.explanation,
      takeaway: acceptedPrimary.takeaway,
      ...(acceptedPrimary.verseTranslation ? { verseTranslation: acceptedPrimary.verseTranslation } : {}),
      mood: parseMood(parsed.mood),
      acuteDistress: readAcuteDistressFlag(parsed.acuteDistress),
      alternates,
    },
  };
}

export type Completion =
  | { ok: true; content: string; model: string }
  | { ok: false; reason: "upstream" | "empty" | "error" };

export function recentHeroNote(recent: readonly RecentHero[], recurring = false): string | undefined {
  if (recent.length === 0) return undefined;
  const list = recent
    .slice(0, 5)
    .map((item) => `${item.verseId} (${heroRecencyLabel(item.daysAgo)})`)
    .join(", ");
  if (recurring) {
    return `Recently shown hero verses for this recurring worry: ${list}. Do not choose those verses as the primary verse when another candidate fits. Offer a fresh angle from the remaining candidates.`;
  }
  return `Recently shown hero verses (for context only, NOT a ban): ${list}. Prefer a fresh angle from the candidates when another verse fits the user's situation just as well. If a recently shown verse is genuinely the single best fit for this moment, you may still choose it as the primary verse or include it as one of the two alternates.`;
}

export function reflectionUserPayload(
  text: string,
  candidates: CandidateBrief[],
  recent: readonly RecentHero[] = [],
  retryHint?: string,
  options: {
    preferredLanguage?: PreferredLanguage;
    matchingText?: string;
    recurring?: RecurringTheme | null;
    arc?: EmotionalArc | null;
    followUp?: FollowUpContext | null;
    distress?: boolean;
  } = {},
): string {
  const preferredLanguage = options.preferredLanguage ?? "en";
  const recurring = options.recurring ? recurringPromptBlock(options.recurring) : undefined;
  const arc = options.arc ? arcPromptBlock(options.arc) : undefined;
  const followUp = options.followUp ? followUpPromptBlock(options.followUp) : undefined;
  const note = recentHeroNote(recent, Boolean(options.recurring));
  return JSON.stringify({
    style:
      "Write the takeaway and the reflection in natural sentences. Explain what the verse teaches and how it meets this moment. Do not give practical life-coaching tips. Never use an em dash or an en dash. Use periods, commas, and clean sentence breaks instead.",
    words: text,
    matchingText: options.matchingText?.trim() || text,
    preferredLanguage,
    preferredLanguageName: languageName(preferredLanguage),
    candidates,
    ...(note ? { recentHeroes: note } : {}),
    ...(recurring ? { recurringTheme: recurring } : {}),
    ...(arc ? { emotionalArc: arc } : {}),
    ...(followUp ? { followUpContext: followUp } : {}),
    ...(options.distress ? { distress: DISTRESS_REFLECTION_PROMPT } : {}),
    ...(retryHint ? { retry: retryHint } : {}),
  });
}

export async function completeReflection(
  provider: ProviderConfig,
  text: string,
  briefs: CandidateBrief[],
  signal: AbortSignal,
  recent: readonly RecentHero[] = [],
  retryHint?: string,
  options: {
    preferredLanguage?: PreferredLanguage;
    matchingText?: string;
    recurring?: RecurringTheme | null;
    arc?: EmotionalArc | null;
    followUp?: FollowUpContext | null;
    distress?: boolean;
  } = {},
): Promise<Completion> {
  const models = provider.id === "openai" ? openaiModelChain(provider.model) : [provider.model];
  const preferredLanguage = parsePreferredLanguage(options.preferredLanguage) ?? "en";
  const languageLine = reflectionLanguageInstruction(preferredLanguage);
  const memoryLine = memoryPromptBlocks({
    recurring: options.recurring ?? null,
    arc: options.arc ?? null,
    followUp: options.followUp ?? null,
  }).join("\n\n");
  const distressLine = options.distress ? DISTRESS_REFLECTION_PROMPT : "";
  const system = retryHint
    ? `${REFLECTION_SYSTEM_PROMPT}\n\n${languageLine}${memoryLine ? `\n\n${memoryLine}` : ""}${distressLine ? `\n\n${distressLine}` : ""}\n\nRetry: ${retryHint}`
    : `${REFLECTION_SYSTEM_PROMPT}\n\n${languageLine}${memoryLine ? `\n\n${memoryLine}` : ""}${distressLine ? `\n\n${distressLine}` : ""}`;
  const user = reflectionUserPayload(text, briefs, recent, retryHint, { ...options, preferredLanguage });
  for (let index = 0; index < models.length; index += 1) {
    const model = models[index];
    let omitReasoningEffort = false;
    for (let attempt = 0; attempt < 2; attempt += 1) {
      const request = providerRequest({ ...provider, model }, system, user, { omitReasoningEffort });
      try {
        const response = await fetch(request.url, { ...request.init, signal });
        if (!response.ok) {
          const error = await readModelError(response);
          const canStripReasoning =
            provider.id === "openai"
            && isReasoningChatModel(model)
            && !omitReasoningEffort
            && rejectsReasoningEffort(error);
          if (canStripReasoning) {
            omitReasoningEffort = true;
            continue;
          }
          const retry = provider.id === "openai" && index < models.length - 1 && isRetryableParsedError(error);
          if (retry) break;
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
  }
  return { ok: false, reason: "upstream" };
}
