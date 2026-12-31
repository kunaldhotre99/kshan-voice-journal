import { paidFetch } from "./billingClient";
import type { PreferredLanguage } from "./language";
import { isTranslateLanguage, TRANSLATE_CACHE_VERSION } from "./translateVerse";

const memory = new Map<string, string>();

function storageKey(verseId: string, lang: PreferredLanguage): string {
  return `kshan.verseTranslation.${TRANSLATE_CACHE_VERSION}.${lang}.${verseId}`;
}

export function readCachedVerseTranslation(verseId: string, lang: PreferredLanguage): string | null {
  if (!isTranslateLanguage(lang)) return null;
  const key = storageKey(verseId, lang);
  const hit = memory.get(key);
  if (hit) return hit;
  if (typeof window === "undefined") return null;
  try {
    const stored = window.localStorage.getItem(key);
    if (stored?.trim()) {
      memory.set(key, stored);
      return stored;
    }
  } catch {
    return null;
  }
  return null;
}

export function writeCachedVerseTranslation(verseId: string, lang: PreferredLanguage, translation: string): void {
  if (!isTranslateLanguage(lang) || !translation.trim()) return;
  const key = storageKey(verseId, lang);
  memory.set(key, translation);
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(key, translation);
  } catch {
    /* private mode can refuse storage */
  }
}

export async function fetchVerseTranslation(verseId: string, lang: PreferredLanguage): Promise<string | null> {
  if (!isTranslateLanguage(lang)) return null;
  const cached = readCachedVerseTranslation(verseId, lang);
  if (cached) return cached;
  try {
    const response = await paidFetch(`/api/translate-verse?verseId=${encodeURIComponent(verseId)}&lang=${encodeURIComponent(lang)}&v=${encodeURIComponent(TRANSLATE_CACHE_VERSION)}`);
    if (!response.ok) return null;
    const data = (await response.json()) as { verseTranslation?: unknown };
    const translation = typeof data.verseTranslation === "string" ? data.verseTranslation.trim() : "";
    if (!translation) return null;
    writeCachedVerseTranslation(verseId, lang, translation);
    return translation;
  } catch {
    return null;
  }
}

export function displayedVerseTranslation(
  english: string,
  language: PreferredLanguage,
  localized?: string | null,
): string {
  if (language === "en") return english;
  const text = localized?.trim();
  return text || english;
}
