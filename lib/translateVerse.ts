import { acceptVerseTranslation } from "./guard";
import { languageName, parsePreferredLanguage, type PreferredLanguage } from "./language";
import { humanizeDashes } from "./reflect";
import { getShloka } from "./shlokas";

export const TRANSLATE_CACHE_CONTROL =
  "public, max-age=86400, s-maxage=2592000, stale-while-revalidate=86400";

/** Bump when the translation prompt changes so old cached wording is not reused. */
export const TRANSLATE_CACHE_VERSION = "v2";

export const TRANSLATE_LANGS = ["hi", "mr", "kn", "gu", "ta"] as const;
export type TranslateLanguage = (typeof TRANSLATE_LANGS)[number];

export type TranslateCheck =
  | { ok: true; verseId: string; lang: TranslateLanguage; english: string }
  | { ok: false; status: 400 | 404; reason: "missing" | "invalid" | "unknown" | "bad_lang" };

const translationCache = new Map<string, string>();

export function isTranslateLanguage(value: unknown): value is TranslateLanguage {
  return typeof value === "string" && (TRANSLATE_LANGS as readonly string[]).includes(value);
}

export function parseTranslateQuery(verseIdRaw: string | null | undefined, langRaw: string | null | undefined): TranslateCheck {
  const verseId = verseIdRaw?.trim() ?? "";
  const lang = langRaw?.trim().toLowerCase() ?? "";
  if (!verseId || !lang) return { ok: false, status: 400, reason: "missing" };
  if (!/^\d{1,2}\.\d{1,3}$/.test(verseId)) return { ok: false, status: 400, reason: "invalid" };
  if (!isTranslateLanguage(lang)) return { ok: false, status: 400, reason: "bad_lang" };
  const verse = getShloka(verseId);
  if (!verse) return { ok: false, status: 404, reason: "unknown" };
  return { ok: true, verseId: verse.id, lang, english: verse.translation };
}

export function translateCacheKey(verseId: string, lang: TranslateLanguage): string {
  return `${TRANSLATE_CACHE_VERSION}:${verseId}:${lang}`;
}

export function cachedVerseTranslation(verseId: string, lang: TranslateLanguage): string | null {
  return translationCache.get(translateCacheKey(verseId, lang)) ?? null;
}

export function storeVerseTranslation(verseId: string, lang: TranslateLanguage, translation: string): void {
  translationCache.set(translateCacheKey(verseId, lang), translation);
}

export function resetTranslateCache(): void {
  translationCache.clear();
}

export function translateHeaders(): HeadersInit {
  return {
    "Content-Type": "application/json",
    "Cache-Control": TRANSLATE_CACHE_CONTROL,
  };
}

function nativeScriptLabel(language: PreferredLanguage): string {
  if (language === "hi" || language === "mr") return "Devanagari script";
  if (language === "kn") return "Kannada script";
  if (language === "gu") return "Gujarati script";
  if (language === "ta") return "Tamil script";
  return "English";
}

function everydayTranslationGuidance(language: TranslateLanguage): string {
  if (language === "mr") {
    return "Write natural everyday Marathi, the way people actually speak at home. Prefer simple words such as काम, फळ, and अडकू नका. Do not use stiff or overly formal wording. For example, write क्रियेवर rather than क्रियावर, and do not write phrases like निष्क्रियतेवर चिकटू नका. A natural rendering of verse 2.47 is close to: तुझा अधिकार फक्त कामावर आहे, फळावर कधीच नाही. फळासाठी काम करू नकोस, आणि हात बांधून बसण्यातही अडकू नकोस.";
  }
  if (language === "hi") {
    return "Write natural everyday Hindi, the way people actually speak. Prefer simple words over stiff or overly Sanskritized phrasing.";
  }
  if (language === "kn") {
    return "Write natural everyday Kannada, the way people actually speak. Prefer simple words over stiff or overly formal phrasing.";
  }
  if (language === "gu") {
    return "Write natural everyday Gujarati, the way people actually speak. Prefer simple words over stiff or overly formal phrasing.";
  }
  return "Write natural everyday Tamil, the way people actually speak. Prefer simple words over stiff or overly formal phrasing.";
}

export function translateSystemPrompt(language: TranslateLanguage): string {
  const name = languageName(language);
  return `Translate the given verified English meaning of one Bhagavad Gita verse into ${name} using ${nativeScriptLabel(language)}. Stay faithful to that English meaning. ${everydayTranslationGuidance(language)} Do not invent scripture. Do not add commentary. Do not quote Sanskrit. Never use Romanized ${name} or Latin letters. Never use an em dash or an en dash. Return JSON only: {"verseTranslation":"..."}.`;
}

type FetchLike = typeof fetch;

export async function translateVerifiedVerse(input: {
  english: string;
  lang: TranslateLanguage;
  apiKey: string;
  signal?: AbortSignal;
  fetchImpl?: FetchLike;
}): Promise<{ ok: true; translation: string } | { ok: false; reason: string }> {
  const fetchImpl = input.fetchImpl ?? fetch;
  try {
    const response = await fetchImpl("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${input.apiKey}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model: "gpt-4o-mini",
        temperature: 0.2,
        response_format: { type: "json_object" },
        messages: [
          { role: "system", content: translateSystemPrompt(input.lang) },
          { role: "user", content: JSON.stringify({ english: input.english, lang: input.lang }) },
        ],
      }),
      signal: input.signal,
    });
    if (!response.ok) return { ok: false, reason: "upstream" };
    const payload = (await response.json()) as { choices?: Array<{ message?: { content?: string } }> };
    const content = payload.choices?.[0]?.message?.content?.trim() ?? "";
    let parsed: { verseTranslation?: unknown } | null = null;
    try {
      parsed = JSON.parse(content) as { verseTranslation?: unknown };
    } catch {
      parsed = null;
    }
    const raw = typeof parsed?.verseTranslation === "string" ? humanizeDashes(parsed.verseTranslation.trim()) : "";
    const verdict = acceptVerseTranslation(raw, input.lang);
    if (!verdict.ok || !verdict.translation) return { ok: false, reason: verdict.ok ? "empty" : verdict.reason };
    return { ok: true, translation: verdict.translation };
  } catch {
    return { ok: false, reason: "error" };
  }
}

export function parseTranslateLanguage(value: unknown): TranslateLanguage | null {
  const parsed = parsePreferredLanguage(value);
  return parsed && isTranslateLanguage(parsed) ? parsed : null;
}
