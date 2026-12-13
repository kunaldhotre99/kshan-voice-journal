import type { Entry, EntrySource } from "./types";
import { detectMood, parseMood } from "./mood";
import { matchVerse } from "./match";
import { composeReflection } from "./reflect";
import { getShloka } from "./shlokas";
import { acceptModelReflection } from "./guard";
import { SAMPLE_HISTORY } from "./samples";

export function createLocalEntry(input: {
  text: string;
  source: EntrySource;
  id?: string;
  createdAt?: string;
  durationSec?: number;
}): Entry {
  const text = input.text.trim();
  const match = matchVerse(text);
  const reflection = composeReflection(text, match.verse);
  return {
    id: input.id ?? `m-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
    createdAt: input.createdAt ?? new Date().toISOString(),
    text,
    source: input.source,
    durationSec: input.durationSec,
    mood: detectMood(text),
    moodSource: "auto",
    verseId: match.verse.id,
    explanation: reflection.explanation,
    takeaway: reflection.takeaway,
    themes: match.verse.themes,
    reflectionSource: "local",
  };
}

export function sortEntries(entries: Entry[]): Entry[] {
  return [...entries].sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.id.localeCompare(a.id));
}

export function buildSampleHistory(now = new Date()): Entry[] {
  return SAMPLE_HISTORY.map((seed) => {
    const created = new Date(now);
    created.setDate(created.getDate() - seed.daysAgo);
    created.setHours(seed.hour, 12, 0, 0);
    return createLocalEntry({
      id: `sample-${seed.daysAgo}`,
      text: seed.text,
      source: "sample",
      createdAt: created.toISOString(),
    });
  });
}

export function applyModelReflection(
  local: Entry,
  data: {
    verseId?: unknown;
    explanation?: unknown;
    reflection?: unknown;
    takeaway?: unknown;
    mood?: unknown;
  },
): Entry | null {
  const verseId = typeof data.verseId === "string" ? data.verseId.trim() : "";
  const explanation = (typeof data.explanation === "string"
    ? data.explanation
    : typeof data.reflection === "string"
      ? data.reflection
      : ""
  ).trim();
  const takeaway = (typeof data.takeaway === "string" ? data.takeaway : "").trim();
  if (!verseId || !explanation || !takeaway) return null;
  const verse = getShloka(verseId);
  if (!verse || verse.kind !== "guidance") return null;
  const verdict = acceptModelReflection({
    explanation,
    takeaway,
    verseId: verse.id,
    devanagari: verse.devanagari,
    userText: local.text,
  });
  if (!verdict.ok) return null;
  const mood = parseMood(data.mood);
  return {
    ...local,
    verseId: verse.id,
    themes: verse.themes,
    explanation,
    takeaway,
    mood: mood ?? local.mood,
    reflectionSource: "model",
  };
}

export async function createEntry(input: {
  text: string;
  source: EntrySource;
  durationSec?: number;
}): Promise<Entry> {
  const local = createLocalEntry(input);
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 15000);
    const response = await fetch("/api/reflect", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: local.text }),
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (!response.ok) return local;
    const data = (await response.json()) as {
      verseId?: unknown;
      explanation?: unknown;
      reflection?: unknown;
      takeaway?: unknown;
      mood?: unknown;
    };
    return applyModelReflection(local, data) ?? local;
  } catch {
    return local;
  }
}
