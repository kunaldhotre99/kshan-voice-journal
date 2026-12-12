import corpus from "@/data/corpus.json";
import type { Shloka, Speaker } from "./types";
import { VERSE_COPY } from "./verseMeta";

type RawVerse = {
  id: string;
  chapter: number;
  verse: number;
  speaker: Speaker;
  devanagari: string;
  transliteration: string;
};

const file = corpus as {
  source: string;
  sourceUrl: string;
  verses: Record<string, RawVerse>;
};

export const CORPUS_NOTE = file.source;

function parseKeywords(raw: string[]): Shloka["keywords"] {
  return raw.map((row) => {
    const match = /^(\d+):([\s\S]+)$/.exec(row);
    if (!match) return { term: row.trim(), weight: 3 };
    return { term: match[2].trim(), weight: Number(match[1]) };
  });
}

const copyIds = Object.keys(VERSE_COPY);
const corpusIds = Object.keys(file.verses);
for (const id of corpusIds) {
  if (!VERSE_COPY[id]) throw new Error(`Missing verse copy for ${id}`);
}
for (const id of copyIds) {
  if (!file.verses[id]) throw new Error(`Verse copy has no corpus text for ${id}`);
}

export const SHLOKAS: Shloka[] = corpusIds
  .map((id) => {
    const raw = file.verses[id];
    const copy = VERSE_COPY[id];
    return {
      id: raw.id,
      chapter: raw.chapter,
      verse: raw.verse,
      speaker: raw.speaker,
      devanagari: raw.devanagari,
      transliteration: raw.transliteration,
      reading: copy.reading,
      translation: copy.translation,
      themes: copy.themes,
      keywords: parseKeywords(copy.keywords),
      bridge: copy.bridge,
      practice: copy.practice,
      takeaway: copy.takeaway,
      topicFallback: copy.topicFallback,
    };
  })
  .sort((a, b) => a.chapter - b.chapter || a.verse - b.verse);

const byId = new Map(SHLOKAS.map((verse) => [verse.id, verse]));

export function getShloka(id: string): Shloka | undefined {
  return byId.get(id);
}

/** Used when a minute has no usable theme signal. 2.14 is about feelings that come and go. */
export const FALLBACK_VERSE_ID = "2.14";

export function citation(verse: Pick<Shloka, "chapter" | "verse">): string {
  return `Bhagavad Gita ${verse.chapter}.${verse.verse}`;
}
