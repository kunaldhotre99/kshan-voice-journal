import { normalize } from "./normalize";

const STOP = new Set([
  "about",
  "after",
  "again",
  "also",
  "back",
  "because",
  "been",
  "before",
  "being",
  "came",
  "cant",
  "come",
  "could",
  "days",
  "does",
  "done",
  "dont",
  "down",
  "even",
  "every",
  "everything",
  "feel",
  "felt",
  "from",
  "going",
  "good",
  "have",
  "having",
  "here",
  "im",
  "into",
  "ive",
  "just",
  "keep",
  "kept",
  "know",
  "like",
  "made",
  "make",
  "more",
  "much",
  "need",
  "only",
  "over",
  "really",
  "said",
  "says",
  "some",
  "something",
  "still",
  "such",
  "take",
  "than",
  "that",
  "their",
  "them",
  "then",
  "there",
  "these",
  "they",
  "thing",
  "think",
  "this",
  "those",
  "through",
  "time",
  "today",
  "told",
  "took",
  "very",
  "want",
  "well",
  "were",
  "what",
  "when",
  "which",
  "while",
  "will",
  "with",
  "wont",
  "would",
  "your",
  "yourself",
]);

/** Longest suffixes first. `-ies` becomes `-y`; the rest are dropped. */
const SUFFIXES: Array<[string, string]> = [
  ["tion", ""],
  ["ment", ""],
  ["ing", ""],
  ["ies", "y"],
  ["est", ""],
  ["ly", ""],
  ["ed", ""],
  ["er", ""],
  ["es", ""],
  ["s", ""],
];

function stemWord(word: string): string | null {
  for (const [suffix, replacement] of SUFFIXES) {
    if (!word.endsWith(suffix) || word.length <= suffix.length) continue;
    const stem = `${word.slice(0, -suffix.length)}${replacement}`;
    if (stem.length >= 4) return stem;
  }
  return null;
}

export type GuardInput = {
  explanation: string;
  takeaway: string;
  verseId: string;
  devanagari: string;
  userText: string;
  preferredLanguage?: string;
  verseTranslation?: string;
};

function hasLongDash(text: string): boolean {
  return /[\u2014\u2013]/.test(text);
}

function skipEnglishOverlap(preferredLanguage: string | undefined, userText: string, explanation: string, takeaway: string): boolean {
  const language = preferredLanguage?.trim().toLowerCase() ?? "";
  if (language && language !== "en") return true;
  const combined = `${userText}\n${explanation}\n${takeaway}`;
  return /[\u0900-\u097F\u0A80-\u0AFF\u0B80-\u0BFF\u0C80-\u0CFF]/.test(combined);
}

const NATIVE_SCRIPT_RANGE: Record<string, RegExp> = {
  hi: /[\u0900-\u097F]/,
  mr: /[\u0900-\u097F]/,
  kn: /[\u0C80-\u0CFF]/,
  gu: /[\u0A80-\u0AFF]/,
  ta: /[\u0B80-\u0BFF]/,
};

const NATIVE_SCRIPT_MIN_RATIO = 0.5;

function alphabeticChars(text: string): string[] {
  return Array.from(text).filter((ch) => /\p{L}/u.test(ch));
}

function nativeScriptRatio(text: string, range: RegExp): number {
  const letters = alphabeticChars(text);
  if (letters.length === 0) return 0;
  const native = letters.filter((ch) => range.test(ch)).length;
  return native / letters.length;
}

function failsNativeScript(language: string, ...texts: string[]): boolean {
  const range = NATIVE_SCRIPT_RANGE[language];
  if (!range) return false;
  return texts.some((text) => nativeScriptRatio(text, range) < NATIVE_SCRIPT_MIN_RATIO);
}

export function nativeScriptRange(language: string): RegExp | null {
  return NATIVE_SCRIPT_RANGE[language] ?? null;
}

export function textUsesNativeScript(text: string, language: string): boolean {
  const range = NATIVE_SCRIPT_RANGE[language];
  if (!range) return language === "en";
  return nativeScriptRatio(text, range) >= NATIVE_SCRIPT_MIN_RATIO;
}

/** Optional localized verse meaning. Omitted translations stay valid for older clients. */
export function acceptVerseTranslation(
  translation: string | undefined,
  preferredLanguage?: string,
): { ok: true; translation?: string } | { ok: false; reason: string } {
  const language = preferredLanguage?.trim().toLowerCase() ?? "";
  if (!language || language === "en") return { ok: true };
  if (translation == null || translation.trim() === "") return { ok: true };
  const text = translation.trim();
  if (text.length < 12 || text.length > 800) return { ok: false, reason: "translation_length" };
  if (hasLongDash(text)) return { ok: false, reason: "dash" };
  if (failsNativeScript(language, text)) return { ok: false, reason: "wrong_script" };
  return { ok: true, translation: text };
}

function compactDevanagari(text: string): string {
  return text.replace(/[^\u0900-\u097F]/g, "");
}

/** True when the note copies a long stretch of the verse's Sanskrit Devanagari. */
export function echoesSanskritShloka(text: string, devanagari: string, span = 16): boolean {
  const hay = compactDevanagari(text);
  const needle = compactDevanagari(devanagari);
  if (!needle) return false;
  if (needle.length <= span) return hay.includes(needle);
  for (let i = 0; i + span <= needle.length; i += 1) {
    if (hay.includes(needle.slice(i, i + span))) return true;
  }
  return false;
}

export function acceptModelReflection(input: GuardInput): { ok: true } | { ok: false; reason: string } {
  const explanation = input.explanation.trim();
  const takeaway = input.takeaway.trim();
  if (!explanation || !takeaway) return { ok: false, reason: "empty" };
  if (explanation.length < 60 || explanation.length > 1200) return { ok: false, reason: "explanation_length" };
  if (takeaway.length < 12 || takeaway.length > 160) return { ok: false, reason: "takeaway_length" };
  if (/[\r\n]/.test(takeaway)) return { ok: false, reason: "takeaway_newline" };
  if (hasLongDash(explanation) || hasLongDash(takeaway)) return { ok: false, reason: "dash" };
  if (isVerbatimDump(explanation, input.userText)) return { ok: false, reason: "verbatim" };

  const allowed = new Set([input.verseId, ...(input.userText.match(/\b\d{1,2}\.\d{1,3}\b/g) ?? [])]);
  const cited = `${explanation}\n${takeaway}`.match(/\b\d{1,2}\.\d{1,3}\b/g) ?? [];
  if (cited.some((id) => !allowed.has(id))) return { ok: false, reason: "foreign_verse" };

  const language = input.preferredLanguage?.trim().toLowerCase() ?? "";
  if (failsNativeScript(language, explanation, takeaway)) return { ok: false, reason: "wrong_script" };
  const translated = acceptVerseTranslation(input.verseTranslation, language);
  if (!translated.ok) return translated;

  const allowDevanagariNote = language === "hi" || language === "mr";
  if (allowDevanagariNote) {
    if (echoesSanskritShloka(`${explanation}\n${takeaway}`, input.devanagari)) {
      return { ok: false, reason: "foreign_sanskrit" };
    }
  } else {
    const haystack = input.devanagari.replace(/\s/g, "");
    const sanskrit = `${explanation}\n${takeaway}`.match(/[\u0900-\u097F]{8,}/g) ?? [];
    if (sanskrit.some((chunk) => !haystack.includes(chunk))) return { ok: false, reason: "foreign_sanskrit" };
  }

  if (!skipEnglishOverlap(input.preferredLanguage, input.userText, explanation, takeaway)
    && !mentionsUser(explanation, input.userText, takeaway)) {
    return { ok: false, reason: "not_personal" };
  }
  return { ok: true };
}

/** True when `text` contains a long unbroken stretch of `source`. */
export function containsVerbatimPassage(text: string, source: string, span = 40): boolean {
  const hay = normalize(text);
  const needle = normalize(source);
  if (needle.length < 24) return needle.length >= 12 && hay.includes(needle);
  const width = Math.min(span, needle.length);
  if (needle.length <= width) return hay.includes(needle);
  for (let i = 0; i + width <= needle.length; i += 1) {
    if (hay.includes(needle.slice(i, i + width))) return true;
  }
  return false;
}

export function isVerbatimDump(explanation: string, userText: string): boolean {
  if (/this minute was specific/i.test(explanation)) return true;
  if (/you said,\s*[“"']/i.test(explanation)) return true;
  if (/what you set down was this/i.test(explanation)) return true;
  const hay = normalize(explanation);
  const needle = normalize(userText);
  const span = 40;
  if (needle.length < span) return false;
  for (let i = 0; i + span <= needle.length; i += 1) {
    if (hay.includes(needle.slice(i, i + span))) return true;
  }
  return false;
}

function wordInHaystack(word: string, haystack: string, hayWords: string[]): boolean {
  if (haystack.includes(word) || hayWords.some((hay) => hay.startsWith(word))) return true;
  const stem = stemWord(word);
  if (!stem) return false;
  if (haystack.includes(stem)) return true;
  return hayWords.some((hay) => hay.startsWith(stem));
}

/**
 * True when the explanation or takeaway uses the person's own situation.
 * Four-letter words count, and a stem covers study/studying or exam/exams.
 */
export function mentionsUser(explanation: string, userText: string, takeaway = ""): boolean {
  const haystack = normalize(`${explanation} ${takeaway}`);
  const hayWords = haystack.split(" ").filter((word) => word.length > 0);
  const words = normalize(userText)
    .split(" ")
    .filter((word) => word.length >= 4 && !STOP.has(word));
  if (words.length === 0) return true;
  return words.some((word) => wordInHaystack(word, haystack, hayWords));
}
