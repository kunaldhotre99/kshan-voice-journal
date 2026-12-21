import { getShloka } from "./shlokas";

export const PRONOUNCE_CACHE_CONTROL = "public, s-maxage=31536000, max-age=86400, immutable";
export const TTS_MODELS = ["gpt-4o-mini-tts", "tts-1"] as const;
export const SANSKRIT_RECITATION_INSTRUCTIONS =
  "Recite this Bhagavad Gita verse in Sanskrit. Speak calmly, clearly, and at a measured pace. Pronounce each syllable with care. Do not add commentary, translation, or extra words.";

export type VerseIdCheck =
  | { ok: true; verseId: string; devanagari: string }
  | { ok: false; status: 400 | 404; reason: "missing" | "invalid" | "unknown" };

const audioCache = new Map<string, Uint8Array>();

export function parsePronounceVerseId(raw: string | null | undefined): VerseIdCheck {
  const verseId = raw?.trim() ?? "";
  if (!verseId) return { ok: false, status: 400, reason: "missing" };
  if (!/^\d{1,2}\.\d{1,3}$/.test(verseId)) return { ok: false, status: 400, reason: "invalid" };
  const verse = getShloka(verseId);
  if (!verse) return { ok: false, status: 404, reason: "unknown" };
  return { ok: true, verseId: verse.id, devanagari: verse.devanagari };
}

export function cachedPronunciation(verseId: string): Uint8Array | null {
  const hit = audioCache.get(verseId);
  return hit ? new Uint8Array(hit) : null;
}

export function storePronunciation(verseId: string, bytes: Uint8Array): void {
  audioCache.set(verseId, new Uint8Array(bytes));
}

export function resetPronounceCache(): void {
  audioCache.clear();
}

export function pronounceHeaders(): HeadersInit {
  return {
    "Content-Type": "audio/mpeg",
    "Cache-Control": PRONOUNCE_CACHE_CONTROL,
  };
}

type FetchLike = typeof fetch;

async function requestSpeech(input: {
  apiKey: string;
  model: (typeof TTS_MODELS)[number];
  text: string;
  fetchImpl: FetchLike;
  signal?: AbortSignal;
}): Promise<Uint8Array | null> {
  const body: Record<string, string> = {
    model: input.model,
    voice: input.model === "tts-1" ? "alloy" : "sage",
    input: input.text,
    response_format: "mp3",
  };
  if (input.model === "gpt-4o-mini-tts") body.instructions = SANSKRIT_RECITATION_INSTRUCTIONS;
  try {
    const response = await input.fetchImpl("https://api.openai.com/v1/audio/speech", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${input.apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify(body),
      signal: input.signal,
    });
    if (!response.ok) return null;
    const buffer = new Uint8Array(await response.arrayBuffer());
    return buffer.byteLength > 0 ? buffer : null;
  } catch {
    return null;
  }
}

/** Calls gpt-4o-mini-tts first, then tts-1 if the first model is unavailable. */
export async function synthesizeVerseAudio(input: {
  text: string;
  apiKey: string;
  fetchImpl?: FetchLike;
  signal?: AbortSignal;
}): Promise<{ ok: true; bytes: Uint8Array; model: (typeof TTS_MODELS)[number] } | { ok: false }> {
  const fetchImpl = input.fetchImpl ?? fetch;
  for (const model of TTS_MODELS) {
    const bytes = await requestSpeech({
      apiKey: input.apiKey,
      model,
      text: input.text,
      fetchImpl,
      signal: input.signal,
    });
    if (bytes) return { ok: true, bytes, model };
  }
  return { ok: false };
}
