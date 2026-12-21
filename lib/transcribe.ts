import { audioFilename, classifyAudioMime, type AudioKind } from "./audio";
import { looksLikeEnglish, needsEnglishMatch, parsePreferredLanguage, type PreferredLanguage } from "./language";

export const TRANSCRIBE_MODELS = ["gpt-transcribe", "gpt-4o-mini-transcribe", "whisper-1"] as const;
export const TRANSLATE_MODEL = "gpt-4o-mini";

export type TranscriptResult = {
  transcript: string;
  matchingText: string;
  languages: string[];
};

type FetchLike = typeof fetch;

function openaiKey(env: Record<string, string | undefined> = process.env): string | null {
  const key = env.OPENAI_API_KEY?.trim();
  return key || null;
}

function languageHints(preferred?: PreferredLanguage | null): string[] {
  const hints = ["en", "hi", "mr", "kn", "gu", "ta"];
  if (preferred && !hints.includes(preferred)) hints.unshift(preferred);
  return hints;
}

function readLanguages(payload: unknown): string[] {
  if (!payload || typeof payload !== "object") return [];
  const record = payload as { languages?: unknown; language?: unknown };
  const out: string[] = [];
  if (Array.isArray(record.languages)) {
    for (const item of record.languages) {
      if (typeof item === "string" && item.trim()) out.push(item.trim().toLowerCase());
      else if (item && typeof item === "object" && typeof (item as { code?: unknown }).code === "string") {
        const code = (item as { code: string }).code.trim().toLowerCase();
        if (code) out.push(code);
      }
    }
  }
  if (typeof record.language === "string" && record.language.trim()) {
    out.push(record.language.trim().toLowerCase());
  }
  return [...new Set(out)];
}

function readTranscript(payload: unknown): string {
  if (!payload || typeof payload !== "object") return "";
  const text = (payload as { text?: unknown }).text;
  return typeof text === "string" ? text.trim() : "";
}

async function postTranscription(input: {
  apiKey: string;
  bytes: Uint8Array;
  kind: AudioKind;
  model: string;
  preferredLanguage?: PreferredLanguage | null;
  fetchImpl: FetchLike;
  signal?: AbortSignal;
}): Promise<{ ok: true; text: string; languages: string[] } | { ok: false; retry: boolean }> {
  const form = new FormData();
  const copy = new Uint8Array(input.bytes.byteLength);
  copy.set(input.bytes);
  const blob = new Blob([copy], { type: input.kind.openaiType });
  form.set("file", blob, audioFilename(input.kind));
  form.set("model", input.model);
  form.set("response_format", "json");
  form.set(
    "prompt",
    "A private one-minute journal. The speaker may use English, Hindi, Marathi, Kannada, Gujarati, Tamil, or mixed speech such as Hinglish. Keep the original spoken words.",
  );
  if (input.model === "gpt-transcribe") {
    for (const code of languageHints(input.preferredLanguage)) form.append("languages[]", code);
  } else if (input.preferredLanguage && input.preferredLanguage !== "en") {
    form.set("language", input.preferredLanguage);
  }

  try {
    const response = await input.fetchImpl("https://api.openai.com/v1/audio/transcriptions", {
      method: "POST",
      headers: { Authorization: `Bearer ${input.apiKey}` },
      body: form,
      signal: input.signal,
    });
    if (!response.ok) {
      const retry = response.status === 400 || response.status === 404;
      return { ok: false, retry };
    }
    const payload = (await response.json()) as unknown;
    const text = readTranscript(payload);
    if (!text) return { ok: false, retry: false };
    return { ok: true, text, languages: readLanguages(payload) };
  } catch {
    return { ok: false, retry: false };
  }
}

export async function translateToEnglish(input: {
  text: string;
  apiKey: string;
  fetchImpl?: FetchLike;
  signal?: AbortSignal;
}): Promise<string | null> {
  const fetchImpl = input.fetchImpl ?? fetch;
  try {
    const response = await fetchImpl("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${input.apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: TRANSLATE_MODEL,
        temperature: 0,
        max_completion_tokens: 700,
        messages: [
          {
            role: "system",
            content:
              "Translate the journal moment into clear English. Keep names and facts. Return only the English translation, with no preface.",
          },
          { role: "user", content: input.text },
        ],
      }),
      signal: input.signal,
    });
    if (!response.ok) return null;
    const payload = (await response.json()) as {
      choices?: Array<{ message?: { content?: unknown } }>;
    };
    const content = payload.choices?.[0]?.message?.content;
    if (typeof content !== "string") return null;
    const text = content.trim();
    return text || null;
  } catch {
    return null;
  }
}

export async function transcribeMoment(input: {
  bytes: Uint8Array;
  mimeType: string;
  preferredLanguage?: unknown;
  env?: Record<string, string | undefined>;
  fetchImpl?: FetchLike;
  signal?: AbortSignal;
}): Promise<{ ok: true; result: TranscriptResult } | { ok: false; reason: "no_key" | "upstream" | "empty" | "mime" }> {
  const kind = classifyAudioMime(input.mimeType);
  if (!kind) return { ok: false, reason: "mime" };
  const apiKey = openaiKey(input.env);
  if (!apiKey) return { ok: false, reason: "no_key" };
  const fetchImpl = input.fetchImpl ?? fetch;
  const preferred = parsePreferredLanguage(input.preferredLanguage);

  let transcript = "";
  let languages: string[] = [];
  for (const model of TRANSCRIBE_MODELS) {
    const attempt = await postTranscription({
      apiKey,
      bytes: input.bytes,
      kind,
      model,
      preferredLanguage: preferred,
      fetchImpl,
      signal: input.signal,
    });
    if (attempt.ok) {
      transcript = attempt.text;
      languages = attempt.languages;
      break;
    }
    if (!attempt.retry) return { ok: false, reason: "upstream" };
  }
  if (!transcript) return { ok: false, reason: "empty" };

  let matchingText = transcript;
  if (needsEnglishMatch(transcript, languages) || !looksLikeEnglish(transcript, languages)) {
    const translated = await translateToEnglish({
      text: transcript,
      apiKey,
      fetchImpl,
      signal: input.signal,
    });
    if (translated) matchingText = translated;
  }

  return { ok: true, result: { transcript, matchingText, languages } };
}

export async function englishMatchingText(input: {
  text: string;
  matchingText?: unknown;
  env?: Record<string, string | undefined>;
  fetchImpl?: FetchLike;
  signal?: AbortSignal;
}): Promise<string> {
  const provided = typeof input.matchingText === "string" ? input.matchingText.trim() : "";
  if (provided.length >= 2) return provided;
  const text = input.text.trim();
  if (!needsEnglishMatch(text)) return text;
  const apiKey = openaiKey(input.env);
  if (!apiKey) return text;
  const translated = await translateToEnglish({
    text,
    apiKey,
    fetchImpl: input.fetchImpl,
    signal: input.signal,
  });
  return translated || text;
}
