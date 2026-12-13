import { SHLOKAS } from "./shlokas";
import type { Shloka, VerseKind } from "./types";

export type BrowseQuery = {
  chapter?: number | "all";
  kind?: VerseKind | "all";
  text?: string;
};

function haystack(verse: Shloka): string {
  return `${verse.devanagari}\n${verse.transliteration}\n${verse.reading}\n${verse.translation}\n${verse.id}`.toLowerCase();
}

export function searchShlokas(query: BrowseQuery): Shloka[] {
  const needle = query.text?.trim().toLowerCase() ?? "";
  return SHLOKAS.filter((verse) => {
    if (query.chapter && query.chapter !== "all" && verse.chapter !== query.chapter) return false;
    if (query.kind && query.kind !== "all" && verse.kind !== query.kind) return false;
    if (needle && !haystack(verse).includes(needle)) return false;
    return true;
  });
}
