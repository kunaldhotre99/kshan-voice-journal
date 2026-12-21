export const PREFERRED_LANGUAGES = ["en", "hi", "mr", "kn", "gu", "ta"] as const;
export type PreferredLanguage = (typeof PREFERRED_LANGUAGES)[number];

export const DEFAULT_PREFERRED_LANGUAGE: PreferredLanguage = "en";
export const PREFERRED_LANGUAGE_KEY = "kshan.preferred_language";
export const LANGUAGE_CHOSEN_KEY = "kshan.language_chosen";

export const LANGUAGE_OPTIONS: Array<{
  id: PreferredLanguage;
  label: string;
  nativeLabel: string;
}> = [
  { id: "en", label: "English", nativeLabel: "English" },
  { id: "hi", label: "Hindi", nativeLabel: "हिन्दी" },
  { id: "mr", label: "Marathi", nativeLabel: "मराठी" },
  { id: "kn", label: "Kannada", nativeLabel: "ಕನ್ನಡ" },
  { id: "gu", label: "Gujarati", nativeLabel: "ગુજરાતી" },
  { id: "ta", label: "Tamil", nativeLabel: "தமிழ்" },
];

export const LANGUAGE_NAMES: Record<PreferredLanguage, string> = {
  en: "English",
  hi: "Hindi",
  mr: "Marathi",
  kn: "Kannada",
  gu: "Gujarati",
  ta: "Tamil",
};

export type LanguageStore = {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
};

const INDIC_SCRIPT = /[\u0900-\u097F\u0A80-\u0AFF\u0B80-\u0BFF\u0C80-\u0CFF]/;

export function isPreferredLanguage(value: unknown): value is PreferredLanguage {
  return typeof value === "string" && (PREFERRED_LANGUAGES as readonly string[]).includes(value);
}

export function parsePreferredLanguage(value: unknown): PreferredLanguage | null {
  if (typeof value !== "string") return null;
  const code = value.trim().toLowerCase();
  return isPreferredLanguage(code) ? code : null;
}

export function languageName(code: PreferredLanguage): string {
  return LANGUAGE_NAMES[code];
}

function browserStore(): LanguageStore | null {
  if (typeof window === "undefined") return null;
  return window.localStorage;
}

export function readPreferredLanguage(store: LanguageStore | null = browserStore()): PreferredLanguage {
  if (!store) return DEFAULT_PREFERRED_LANGUAGE;
  return parsePreferredLanguage(store.getItem(PREFERRED_LANGUAGE_KEY)) ?? DEFAULT_PREFERRED_LANGUAGE;
}

export function hasChosenLanguage(store: LanguageStore | null = browserStore()): boolean {
  if (!store) return false;
  return store.getItem(LANGUAGE_CHOSEN_KEY) === "1" && parsePreferredLanguage(store.getItem(PREFERRED_LANGUAGE_KEY)) !== null;
}

export function savePreferredLanguage(
  language: PreferredLanguage,
  store: LanguageStore | null = browserStore(),
): PreferredLanguage {
  const next = parsePreferredLanguage(language) ?? DEFAULT_PREFERRED_LANGUAGE;
  if (!store) return next;
  store.setItem(PREFERRED_LANGUAGE_KEY, next);
  store.setItem(LANGUAGE_CHOSEN_KEY, "1");
  return next;
}

export function preferredLanguageFromMetadata(meta: Record<string, unknown> | null | undefined): PreferredLanguage | null {
  if (!meta) return null;
  return parsePreferredLanguage(meta.preferred_language);
}

/** True when the text is not plain English and needs an English matching copy. */
export function needsEnglishMatch(text: string, languages: readonly string[] = []): boolean {
  if (INDIC_SCRIPT.test(text)) return true;
  const codes = languages
    .map((code) => code.trim().toLowerCase().slice(0, 2))
    .filter(Boolean);
  if (codes.some((code) => code !== "en")) return true;
  return false;
}

export function looksLikeEnglish(text: string, languages: readonly string[] = []): boolean {
  return !needsEnglishMatch(text, languages);
}
