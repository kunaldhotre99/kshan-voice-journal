import corpus from "../data/corpus.json";
import { THEME_LABEL } from "./types";
import type { Shloka, Speaker, Theme, VerseKind } from "./types";
import { VERSE_COPY } from "./verseMeta";

type RawVerse = {
  id: string;
  chapter: number;
  verse: number;
  speaker: Speaker;
  kind: VerseKind;
  devanagari: string;
  transliteration: string;
  translation: string;
  takeaway: string;
  themes: Theme[];
};

const file = corpus as {
  source: string;
  sourceUrl: string;
  canon: number[];
  verses: RawVerse[];
};

export const CORPUS_NOTE = file.source;
export const CANON_COUNTS = file.canon;

function parseKeywords(raw: string[]): Shloka["keywords"] {
  return raw.map((row) => {
    const match = /^(\d+):([\s\S]+)$/.exec(row);
    if (!match) return { term: row.trim(), weight: 3 };
    return { term: match[2].trim(), weight: Number(match[1]) };
  });
}

function plainVerse(raw: RawVerse): Shloka {
  const topicFallback = THEME_LABEL[raw.themes[0]] ?? "this";
  return {
    id: raw.id,
    chapter: raw.chapter,
    verse: raw.verse,
    speaker: raw.speaker,
    kind: raw.kind,
    devanagari: raw.devanagari,
    transliteration: raw.transliteration,
    reading: raw.transliteration,
    translation: raw.translation,
    themes: raw.themes,
    keywords: [],
    bridge: `Bhagavad Gita ${raw.id} is the line for this minute. ${raw.translation}`,
    practice: `Hold {topic} beside that, and keep the one step it makes possible today.`,
    takeaway: raw.takeaway,
    topicFallback,
  };
}

export const SHLOKAS: Shloka[] = file.verses
  .map((raw) => {
    const copy = VERSE_COPY[raw.id];
    if (!copy) return plainVerse(raw);
    return {
      ...plainVerse(raw),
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

export const GUIDANCE = SHLOKAS.filter((verse) => verse.kind === "guidance");

/** Used when a minute has no usable theme signal. 2.14 is about feelings that come and go. */
export const FALLBACK_VERSE_ID = "2.14";

export function citation(verse: Pick<Shloka, "chapter" | "verse">): string {
  return `Bhagavad Gita ${verse.chapter}.${verse.verse}`;
}

export function versesInChapter(chapter: number): Shloka[] {
  return SHLOKAS.filter((verse) => verse.chapter === chapter);
}
