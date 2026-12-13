import { normalize } from "./normalize";

const STOP = new Set([
  "about",
  "after",
  "again",
  "being",
  "could",
  "every",
  "everything",
  "going",
  "have",
  "having",
  "just",
  "really",
  "still",
  "something",
  "their",
  "there",
  "these",
  "thing",
  "think",
  "those",
  "today",
  "would",
  "which",
  "while",
  "with",
  "your",
  "yourself",
  "because",
  "before",
  "through",
]);

export type GuardInput = {
  explanation: string;
  takeaway: string;
  verseId: string;
  devanagari: string;
  userText: string;
};

export function acceptModelReflection(input: GuardInput): { ok: true } | { ok: false; reason: string } {
  const explanation = input.explanation.trim();
  const takeaway = input.takeaway.trim();
  if (explanation.length < 60 || explanation.length > 1200) return { ok: false, reason: "explanation_length" };
  if (takeaway.length < 12 || takeaway.length > 160) return { ok: false, reason: "takeaway_length" };
  if (/[\r\n]/.test(takeaway)) return { ok: false, reason: "takeaway_newline" };
  if (isVerbatimDump(explanation, input.userText)) return { ok: false, reason: "verbatim" };

  const allowed = new Set([input.verseId, ...(input.userText.match(/\b\d{1,2}\.\d{1,3}\b/g) ?? [])]);
  const cited = `${explanation}\n${takeaway}`.match(/\b\d{1,2}\.\d{1,3}\b/g) ?? [];
  if (cited.some((id) => !allowed.has(id))) return { ok: false, reason: "foreign_verse" };

  const haystack = input.devanagari.replace(/\s/g, "");
  const sanskrit = `${explanation}\n${takeaway}`.match(/[\u0900-\u097F]{8,}/g) ?? [];
  if (sanskrit.some((chunk) => !haystack.includes(chunk))) return { ok: false, reason: "foreign_sanskrit" };

  if (!mentionsUser(explanation, input.userText)) return { ok: false, reason: "not_personal" };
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

function mentionsUser(explanation: string, userText: string): boolean {
  const haystack = normalize(explanation);
  const words = normalize(userText)
    .split(" ")
    .filter((word) => word.length >= 5 && !STOP.has(word));
  if (words.length === 0) return true;
  return words.some((word) => haystack.includes(word));
}
