import type { Entry, EntrySource } from "./types";
import { detectMood } from "./mood";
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

export async function createEntry(input: {
  text: string;
  source: EntrySource;
  durationSec?: number;
}): Promise<Entry> {
  const local = createLocalEntry(input);
  const verse = getShloka(local.verseId);
  if (!verse) return local;
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 8000);
    const response = await fetch("/api/reflect", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: local.text, verseId: local.verseId }),
      signal: controller.signal,
    });
    clearTimeout(timer);
    if (!response.ok) return local;
    const data = (await response.json()) as { explanation?: string; takeaway?: string };
    if (typeof data.explanation !== "string" || typeof data.takeaway !== "string") return local;
    const verdict = acceptModelReflection({
      explanation: data.explanation,
      takeaway: data.takeaway,
      verseId: verse.id,
      devanagari: verse.devanagari,
      userText: local.text,
    });
    if (!verdict.ok) return local;
    return {
      ...local,
      explanation: data.explanation.trim(),
      takeaway: data.takeaway.trim(),
      reflectionSource: "model",
    };
  } catch {
    return local;
  }
}
