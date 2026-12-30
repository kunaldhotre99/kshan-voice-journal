import { getShloka, SHLOKAS } from "./shlokas";

export const GITA_VERSE_PARAM = "verse";

const SWIPE_MIN_DISTANCE = 56;

export function neighbourVerseId(id: string, step: -1 | 1): string | null {
  const index = SHLOKAS.findIndex((verse) => verse.id === id);
  if (index < 0) return null;
  return SHLOKAS[index + step]?.id ?? null;
}

export function readGitaVerseId(search: string): string | null {
  const raw = new URLSearchParams(search.startsWith("?") ? search.slice(1) : search).get(GITA_VERSE_PARAM);
  if (!raw) return null;
  return getShloka(raw) ? raw : null;
}

export function gitaVerseHref(verseId: string | null, href: string): string {
  const url = new URL(href, "http://local.invalid");
  if (verseId && getShloka(verseId)) url.searchParams.set(GITA_VERSE_PARAM, verseId);
  else url.searchParams.delete(GITA_VERSE_PARAM);
  const search = url.searchParams.toString();
  return `${url.pathname}${search ? `?${search}` : ""}${url.hash}`;
}

export function swipeStep(dx: number, dy: number, minDistance = SWIPE_MIN_DISTANCE): -1 | 1 | null {
  if (Math.abs(dx) < minDistance) return null;
  if (Math.abs(dx) <= Math.abs(dy) * 1.15) return null;
  return dx < 0 ? 1 : -1;
}
