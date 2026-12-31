import { getShloka } from "./shlokas";

export const PRONOUNCE_CACHE_CONTROL = "public, s-maxage=31536000, max-age=86400, immutable";
export const PRONOUNCE_CACHE_VERSION = "2";
export const TTS_MODELS = ["gpt-4o-mini-tts-2025-12-15", "gpt-4o-mini-tts", "tts-1"] as const;
export const SANSKRIT_RECITATION_INSTRUCTIONS =
  "Recite this Bhagavad Gita verse in Sanskrit slowly, reverently, and melodically, like a quiet temple recitation. Pronounce each syllable with care. Pause gently at every danda and at the closing double danda. Keep a calm, devotional tone. Do not add commentary, translation, humming, or extra words.";

export type TtsModel = (typeof TTS_MODELS)[number];

export type VerseIdCheck =
  | { ok: true; verseId: string; devanagari: string }
  | { ok: false; status: 400 | 404; reason: "missing" | "invalid" | "unknown" };

const audioCache = new Map<string, Uint8Array>();

function cacheKey(verseId: string): string {
  return `${PRONOUNCE_CACHE_VERSION}:${verseId}`;
}

export function pronounceRequestPath(verseId: string): string {
  return `/api/pronounce?verseId=${encodeURIComponent(verseId)}&v=${encodeURIComponent(PRONOUNCE_CACHE_VERSION)}`;
}

export function parsePronounceVerseId(raw: string | null | undefined): VerseIdCheck {
  const verseId = raw?.trim() ?? "";
  if (!verseId) return { ok: false, status: 400, reason: "missing" };
  if (!/^\d{1,2}\.\d{1,3}$/.test(verseId)) return { ok: false, status: 400, reason: "invalid" };
  const verse = getShloka(verseId);
  if (!verse) return { ok: false, status: 404, reason: "unknown" };
  return { ok: true, verseId: verse.id, devanagari: verse.devanagari };
}

export function cachedPronunciation(verseId: string): Uint8Array | null {
  const hit = audioCache.get(cacheKey(verseId));
  return hit ? new Uint8Array(hit) : null;
}

export function storePronunciation(verseId: string, bytes: Uint8Array): void {
  audioCache.set(cacheKey(verseId), new Uint8Array(bytes));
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

function supportsInstructions(model: TtsModel): boolean {
  return model !== "tts-1";
}

async function requestSpeech(input: {
  apiKey: string;
  model: TtsModel;
  text: string;
  fetchImpl: FetchLike;
  signal?: AbortSignal;
}): Promise<Uint8Array | null> {
  const body: Record<string, string | number> = {
    model: input.model,
    voice: input.model === "tts-1" ? "alloy" : "marin",
    input: input.text,
    response_format: "mp3",
  };
  if (supportsInstructions(input.model)) {
    body.instructions = SANSKRIT_RECITATION_INSTRUCTIONS;
    body.speed = 0.88;
  }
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

/** Calls the latest instruction-capable TTS model first, then earlier speech models if needed. */
export async function synthesizeVerseAudio(input: {
  text: string;
  apiKey: string;
  fetchImpl?: FetchLike;
  signal?: AbortSignal;
}): Promise<{ ok: true; bytes: Uint8Array; model: TtsModel } | { ok: false }> {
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
