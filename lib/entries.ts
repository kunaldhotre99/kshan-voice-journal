import type { AlternateVerse, Entry, EntrySource, Mood, RetrievalEngine, Theme, WidgetClusterItem } from "./types";
import { detectMood, parseMood } from "./mood";
import {
  avoidedVerseIds,
  buildRecentHistory,
  mergeRecentHeroes,
  readHistoryMemory,
  sanitizeRecentHistory,
  type RecentHistoryItem,
} from "./history";
import { matchNeighbourhood, type RecentHero } from "./match";
import { composeReflection, humanizeDashes, pickTopic } from "./reflect";
import { getShloka } from "./shlokas";
import { acceptModelReflection, acceptVerseTranslation, containsVerbatimPassage } from "./guard";
import { parsePreferredLanguage, type PreferredLanguage } from "./language";
import { normalize } from "./normalize";
import { paidFetch } from "./billingClient";
import { detectsAcuteDistress } from "./safety";
import { SAMPLE_HISTORY } from "./samples";
import { parseCountryCode } from "./support";
import { startOfDay } from "./trends";

function shortMeaning(translation: string): string {
  const text = translation.replace(/\s+/g, " ").trim();
  if (text.length <= 140) return text;
  const cut = text.slice(0, 137);
  const space = cut.lastIndexOf(" ");
  return `${(space > 80 ? cut.slice(0, space) : cut).trim()}…`;
}

function namedTopic(text: string, fallback: string): string {
  const topic = pickTopic(text) ?? fallback;
  return topic.charAt(0).toUpperCase() + topic.slice(1);
}

function recurringLead(text: string, count: number): string {
  const named = namedTopic(text, "This worry");
  if (count <= 1) {
    return `${named} has come back, and it is still weighing on you. A different verse can meet it without repeating the earlier teaching.`;
  }
  return `${named} is still with you. This minute can take a fresh angle, without repeating the advice already offered.`;
}

function arcLead(topic: string): string {
  return `You came through a heavy stretch with ${topic}, and today feels lighter.`;
}

function followUpLead(topic: string, today: string): string {
  const feeling = /drain/.test(today.toLowerCase())
    ? " Feeling drained can be named here without asking this minute to settle the whole thread."
    : "";
  return `This still sounds close to ${topic} from the last few days.${feeling}`;
}

function entryMood(text: string, matchingText?: string): Mood {
  if (detectsAcuteDistress(text, matchingText)) return "Sad";
  const detected = detectMood(text);
  const norm = text.toLowerCase();
  if (/grateful|thankful/.test(norm) && /got through|it is over|finally|relieved|relief/.test(norm)) return "Grateful";
  if (/drain/.test(norm) && detected === "Calm") return "Stressed";
  return detected;
}

function noteFor(text: string, verseId: string, slot = 0, continuity?: string, distress?: boolean): AlternateVerse | null {
  const verse = getShloka(verseId);
  if (!verse || verse.kind !== "guidance") return null;
  const reflection = composeReflection(text, verse, slot, continuity, distress);
  return {
    verseId: verse.id,
    explanation: reflection.explanation,
    takeaway: reflection.takeaway,
    themes: verse.themes,
  };
}

/** The last five saved minutes, newest first, each by its active hero verse. */
export function recentHeroes(entries: Entry[], now = new Date()): RecentHero[] {
  const today = startOfDay(now).getTime();
  return [...entries]
    .filter((entry) => Number.isFinite(new Date(entry.createdAt).getTime()))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.id.localeCompare(a.id))
    .slice(0, 5)
    .map((entry) => ({
      verseId: entry.verseId,
      daysAgo: Math.max(0, Math.round((today - startOfDay(new Date(entry.createdAt)).getTime()) / 86_400_000)),
    }));
}

export function recentVerseIds(entries: Entry[], now = new Date()): string[] {
  return recentHeroes(entries, now).map((item) => item.verseId);
}

export { buildRecentHistory };

export function createLocalEntry(input: {
  text: string;
  source: EntrySource;
  id?: string;
  createdAt?: string;
  durationSec?: number;
  recent?: readonly RecentHero[];
  recentVerseIds?: readonly string[];
  recentHistory?: unknown;
  matchingText?: string;
}): Entry {
  const text = input.text.trim();
  const matchText = input.matchingText?.trim() || text;
  const history = sanitizeRecentHistory(input.recentHistory);
  const memory = readHistoryMemory(matchText, history);
  const recent = mergeRecentHeroes(
    input.recent ?? (input.recentVerseIds ?? []).map((verseId) => ({ verseId, daysAgo: 0 })),
    history,
  );
  const avoid = avoidedVerseIds({
    recent,
    recentVerseIds: input.recentVerseIds,
    history,
    recurring: memory.recurring,
  });
  const retrievalText = memory.retrievalText;
  const distress = detectsAcuteDistress(text, matchText);
  const neighbourhood = matchNeighbourhood(retrievalText, {
    recent,
    recentVerseIds: input.recentVerseIds,
    avoidVerseIds: avoid,
    distress,
  });
  const continuity = memory.arc
    ? arcLead(memory.arc.topic)
    : memory.followUp && !pickTopic(matchText)
      ? followUpLead(memory.followUp.topic, text)
      : memory.recurring
        ? recurringLead(retrievalText, memory.recurring.count)
        : memory.followUp
          ? followUpLead(memory.followUp.topic, text)
          : undefined;
  const primary = noteFor(retrievalText, neighbourhood.primary.id, 0, continuity, distress);
  if (!primary) throw new Error(`Missing guidance verse ${neighbourhood.primary.id}`);
  const alternates = neighbourhood.alternates
    .map((verse, index) => noteFor(retrievalText, verse.id, index + 1, continuity, distress))
    .filter((note): note is AlternateVerse => note !== null)
    .slice(0, 2);
  const widgetCluster: WidgetClusterItem[] = neighbourhood.cluster.map((verse, index) => {
    const note = verse.id === primary.verseId ? primary : alternates.find((item) => item.verseId === verse.id);
    return {
      verseId: verse.id,
      meaning: shortMeaning(verse.translation),
      takeaway: note?.takeaway ?? composeReflection(retrievalText, verse, index, undefined, distress).takeaway,
    };
  });
  return {
    id: input.id ?? `m-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
    createdAt: input.createdAt ?? new Date().toISOString(),
    text,
    source: input.source,
    durationSec: input.durationSec,
    mood: entryMood(text, matchText),
    moodSource: "auto",
    verseId: primary.verseId,
    explanation: primary.explanation,
    takeaway: primary.takeaway,
    themes: primary.themes,
    ...(matchText ? { matchingText: matchText } : {}),
    reflectionSource: "local",
    alternates,
    widgetCluster,
    ...(distress ? { showSupportResources: true } : {}),
  };
}

/**
 * Free-tier moment. Mood is local, crisis language still raises support, and
 * no verse matching or paid API runs.
 */
export function createFreeEntry(input: {
  text: string;
  source: EntrySource;
  id?: string;
  createdAt?: string;
  durationSec?: number;
  matchingText?: string;
}): Entry {
  const text = input.text.trim();
  const matchText = input.matchingText?.trim() || text;
  return {
    id: input.id ?? `m-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
    createdAt: input.createdAt ?? new Date().toISOString(),
    text,
    source: input.source,
    durationSec: input.durationSec,
    mood: entryMood(text, matchText),
    moodSource: "auto",
    verseId: "locked",
    explanation: text,
    takeaway: text.slice(0, 140),
    themes: [],
    ...(matchText ? { matchingText: matchText } : {}),
    reflectionSource: "local",
    verseLocked: true,
    ...(detectsAcuteDistress(text, matchText) ? { showSupportResources: true } : {}),
  };
}

/**
 * Moves a neighbour into the hero card and leads the widget cluster with it.
 * The previous hero becomes one of the two alternates.
 */
export function chooseAlternate(entry: Entry, verseId: string): Entry | null {
  const alt = entry.alternates?.find((item) => item.verseId === verseId);
  if (!alt || alt.verseId === entry.verseId) return null;
  return focusVerse(entry, verseId, {
    explanation: alt.explanation,
    takeaway: alt.takeaway,
    themes: alt.themes,
    ...(alt.verseTranslation ? { verseTranslation: alt.verseTranslation } : {}),
  });
}

export function focusVerse(
  entry: Entry,
  verseId: string,
  note: { explanation: string; takeaway: string; themes: Theme[]; verseTranslation?: string },
  extra?: { mood?: Mood; reflectionSource?: Entry["reflectionSource"] },
): Entry | null {
  const verse = getShloka(verseId);
  if (!verse || verse.kind !== "guidance") return null;
  const current: AlternateVerse = {
    verseId: entry.verseId,
    explanation: entry.explanation,
    takeaway: entry.takeaway,
    themes: entry.themes,
    ...(entry.verseTranslation ? { verseTranslation: entry.verseTranslation } : {}),
  };
  const alternates = verseId === entry.verseId
    ? (entry.alternates ?? []).slice(0, 2)
    : [current, ...(entry.alternates ?? []).filter((item) => item.verseId !== verseId && item.verseId !== entry.verseId)].slice(0, 2);
  const lead: WidgetClusterItem = {
    verseId: verse.id,
    meaning: shortMeaning(verse.translation),
    takeaway: note.takeaway,
  };
  const widgetCluster = [lead, ...(entry.widgetCluster ?? []).filter((item) => item.verseId !== verse.id)].slice(0, 6);
  const next: Entry = {
    ...entry,
    verseId: verse.id,
    explanation: note.explanation,
    takeaway: note.takeaway,
    themes: note.themes,
    alternates,
    widgetCluster,
    ...(extra?.mood ? { mood: extra.mood, moods: undefined } : {}),
    ...(extra?.reflectionSource ? { reflectionSource: extra.reflectionSource } : {}),
  };
  if (note.verseTranslation) next.verseTranslation = note.verseTranslation;
  else delete next.verseTranslation;
  return next;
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

function guidanceIds(value: unknown, limit: number): string[] {
  if (!Array.isArray(value)) return [];
  const ids: string[] = [];
  for (const item of value) {
    if (typeof item !== "string") continue;
    const verse = getShloka(item);
    if (!verse || verse.kind !== "guidance" || ids.includes(verse.id)) continue;
    ids.push(verse.id);
    if (ids.length >= limit) break;
  }
  return ids;
}

function entryFromCluster(local: Entry, clusterIds: string[]): Entry {
  const notes = clusterIds
    .map((id) => noteFor(local.text, id))
    .filter((note): note is AlternateVerse => note !== null);
  if (notes.length === 0) return local;
  const [hero, ...rest] = notes;
  const widgetCluster: WidgetClusterItem[] = notes.map((note) => {
    const verse = getShloka(note.verseId);
    return {
      verseId: note.verseId,
      meaning: shortMeaning(verse?.translation ?? ""),
      takeaway: note.takeaway,
    };
  });
  return {
    ...local,
    verseId: hero.verseId,
    explanation: hero.explanation,
    takeaway: hero.takeaway,
    themes: hero.themes,
    alternates: rest.slice(0, 2),
    widgetCluster,
  };
}

export function applyModelReflection(
  local: Entry,
  data: {
    verseId?: unknown;
    explanation?: unknown;
    reflection?: unknown;
    takeaway?: unknown;
    mood?: unknown;
    retrievalEngine?: unknown;
    clusterIds?: unknown;
    alternates?: unknown;
    verseTranslation?: unknown;
    showSupportResources?: unknown;
    supportResource?: unknown;
  },
  options: { preferredLanguage?: PreferredLanguage; matchingText?: string } = {},
): Entry | null {
  const verseId = typeof data.verseId === "string" ? data.verseId.trim() : "";
  const explanation = humanizeDashes((typeof data.explanation === "string"
    ? data.explanation
    : typeof data.reflection === "string"
      ? data.reflection
      : ""
  ).trim());
  const takeaway = humanizeDashes((typeof data.takeaway === "string" ? data.takeaway : "").trim());
  if (!verseId || !explanation || !takeaway) return null;
  const verse = getShloka(verseId);
  if (!verse || verse.kind !== "guidance") return null;
  const guardText = options.matchingText?.trim() || local.text;
  const preferredLanguage = parsePreferredLanguage(options.preferredLanguage) ?? undefined;
  const rawTranslation = typeof data.verseTranslation === "string" ? humanizeDashes(data.verseTranslation.trim()) : undefined;
  const verdict = acceptModelReflection({
    explanation,
    takeaway,
    verseId: verse.id,
    devanagari: verse.devanagari,
    userText: guardText,
    preferredLanguage,
    verseTranslation: rawTranslation,
  });
  if (!verdict.ok) return null;
  const translated = acceptVerseTranslation(rawTranslation, preferredLanguage);
  if (!translated.ok) return null;
  const verseTranslation = translated.translation;
  const mood = parseMood(data.mood);
  const retrievalEngine: RetrievalEngine | undefined =
    data.retrievalEngine === "openai-embeddings" || data.retrievalEngine === "tfidf" ? data.retrievalEngine : undefined;
  const written = readWrittenAlternates(data.alternates, guardText, verse.id, preferredLanguage);
  if (written && written.length > 0) {
    const primary: AlternateVerse = {
      verseId: verse.id,
      explanation,
      takeaway,
      themes: verse.themes,
      ...(verseTranslation ? { verseTranslation } : {}),
    };
    const writtenIds = written.map((item) => item.verseId);
    if (sameOpening([primary.explanation, ...written.map((item) => item.explanation)])) return null;
    const clusterIds = guidanceIds(data.clusterIds, 6);
    const ordered = [verse.id, ...writtenIds, ...clusterIds.filter((id) => id !== verse.id && !writtenIds.includes(id))].slice(0, 6);
    const notes = [primary, ...written];
    const widgetCluster: WidgetClusterItem[] = ordered.map((id, index) => {
      const note = notes.find((item) => item.verseId === id);
      const shloka = getShloka(id);
      return {
        verseId: id,
        meaning: shortMeaning(shloka?.translation ?? ""),
        takeaway: note?.takeaway ?? (shloka ? composeReflection(local.text, shloka, index).takeaway : takeaway),
      };
    });
    return withSupportFlags({
      ...local,
      verseId: verse.id,
      explanation,
      takeaway,
      themes: verse.themes,
      ...(verseTranslation ? { verseTranslation } : {}),
      alternates: written,
      widgetCluster,
      reflectionSource: "model",
      ...(mood ? { mood, moods: undefined } : {}),
      ...(retrievalEngine ? { retrievalEngine } : {}),
    }, data, options.matchingText);
  }
  const clusterIds = retrievalEngine === "openai-embeddings" ? guidanceIds(data.clusterIds, 6) : [];
  const base = clusterIds.length >= 3 ? entryFromCluster(local, clusterIds) : local;
  const focused = focusVerse(
    base,
    verse.id,
    { explanation, takeaway, themes: verse.themes, ...(verseTranslation ? { verseTranslation } : {}) },
    { mood: mood ?? undefined, reflectionSource: "model" },
  );
  if (!focused) return null;
  return withSupportFlags(retrievalEngine ? { ...focused, retrievalEngine } : focused, data, options.matchingText);
}

function supportCountryFromPayload(value: unknown): string | undefined {
  if (!value || typeof value !== "object") return undefined;
  const country = parseCountryCode((value as { country?: unknown }).country);
  return country ?? undefined;
}

/** Support stays on when the saved flag is set or local detection still matches. */
export function entryShowsSupport(entry: {
  text: string;
  matchingText?: string;
  showSupportResources?: boolean;
}): boolean {
  return entry.showSupportResources === true
    || detectsAcuteDistress(entry.text, entry.matchingText);
}

/**
 * Free or locked moments show the subscribe card only when support is off.
 * Crisis moments keep the helpline card and hide the paywall.
 */
export function lockedMomentShowsSubscribe(input: {
  entitled: boolean;
  verseLocked?: boolean;
  text: string;
  matchingText?: string;
  showSupportResources?: boolean;
}): boolean {
  const locked = !input.entitled || input.verseLocked === true;
  return locked && !entryShowsSupport(input);
}

function withSupportFlags(
  entry: Entry,
  data: { showSupportResources?: unknown; supportResource?: unknown },
  matchingText?: string,
): Entry {
  const flagged = data.showSupportResources === true
    || entry.showSupportResources === true
    || detectsAcuteDistress(entry.text, matchingText, entry.matchingText);
  const supportCountry = supportCountryFromPayload(data.supportResource) ?? entry.supportCountry;
  if (!flagged && !supportCountry) return entry;
  return {
    ...entry,
    ...(flagged ? { showSupportResources: true } : {}),
    ...(supportCountry ? { supportCountry } : {}),
  };
}

/** Keeps the on-phone verse when the server asks the client to fall back. */
export function applyReflectPayload(
  local: Entry,
  data: Record<string, unknown>,
  options: { preferredLanguage?: PreferredLanguage; matchingText?: string } = {},
): Entry {
  if (data.rateLimited === true) return withSupportFlags({ ...local, rateLimited: true }, data, options.matchingText);
  return withSupportFlags(applyModelReflection(local, data, options) ?? local, data, options.matchingText);
}

function sameOpening(notes: string[]): boolean {
  const openings = notes.map((note) => {
    const latin = normalize(note).slice(0, 48);
    return latin || note.trim().slice(0, 48);
  });
  return new Set(openings).size !== notes.length;
}

function readWrittenAlternates(
  value: unknown,
  userText: string,
  primaryId: string,
  preferredLanguage?: PreferredLanguage,
): AlternateVerse[] | null {
  if (!Array.isArray(value)) return null;
  const notes: AlternateVerse[] = [];
  const seen = new Set<string>([primaryId]);
  for (const item of value) {
    if (!item || typeof item !== "object") return null;
    const record = item as Record<string, unknown>;
    const verseId = typeof record.verseId === "string" ? record.verseId.trim() : "";
    const explanation = humanizeDashes((typeof record.explanation === "string"
      ? record.explanation
      : typeof record.reflection === "string"
        ? record.reflection
        : ""
    ).trim());
    const takeaway = humanizeDashes(typeof record.takeaway === "string" ? record.takeaway.trim() : "");
    if (!verseId || !explanation || !takeaway || seen.has(verseId)) return null;
    const verse = getShloka(verseId);
    if (!verse || verse.kind !== "guidance") return null;
    if (containsVerbatimPassage(explanation, verse.translation) || containsVerbatimPassage(takeaway, verse.translation)) return null;
    const rawTranslation = typeof record.verseTranslation === "string" ? humanizeDashes(record.verseTranslation.trim()) : undefined;
    const verdict = acceptModelReflection({
      explanation,
      takeaway,
      verseId: verse.id,
      devanagari: verse.devanagari,
      userText,
      preferredLanguage,
      verseTranslation: rawTranslation,
    });
    if (!verdict.ok) return null;
    const translated = acceptVerseTranslation(rawTranslation, preferredLanguage);
    if (!translated.ok) return null;
    seen.add(verse.id);
    notes.push({
      verseId: verse.id,
      explanation,
      takeaway,
      themes: verse.themes,
      ...(translated.translation ? { verseTranslation: translated.translation } : {}),
    });
    if (notes.length === 2) break;
  }
  if (notes.length === 0) return null;
  return notes;
}

export const REFLECT_CLIENT_TIMEOUT_MS = 52000;

export async function createEntry(input: {
  text: string;
  source: EntrySource;
  durationSec?: number;
  recent?: readonly RecentHero[];
  recentVerseIds?: readonly string[];
  recentHistory?: readonly RecentHistoryItem[] | unknown;
  matchingText?: string;
  preferredLanguage?: PreferredLanguage;
  entitled?: boolean;
}): Promise<Entry> {
  if (input.entitled === false) {
    return createFreeEntry(input);
  }
  const history = sanitizeRecentHistory(input.recentHistory);
  const local = createLocalEntry({ ...input, recentHistory: history });
  const recent = mergeRecentHeroes(
    input.recent ?? (input.recentVerseIds ?? []).map((verseId) => ({ verseId, daysAgo: 0 })),
    history,
  );
  const preferredLanguage = parsePreferredLanguage(input.preferredLanguage) ?? "en";
  const matchingText = input.matchingText?.trim() || undefined;
  try {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), REFLECT_CLIENT_TIMEOUT_MS);
    const response = await paidFetch("/api/reflect", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        text: local.text,
        recent,
        preferredLanguage,
        ...(history.length ? { recentHistory: history } : {}),
        ...(matchingText ? { matchingText } : {}),
      }),
      signal: controller.signal,
    });
    clearTimeout(timer);
    const data = (await response.json()) as {
      rateLimited?: unknown;
      verseId?: unknown;
      explanation?: unknown;
      reflection?: unknown;
      takeaway?: unknown;
      mood?: unknown;
      retrievalEngine?: unknown;
      clusterIds?: unknown;
      alternates?: unknown;
      verseTranslation?: unknown;
      showSupportResources?: unknown;
      supportResource?: unknown;
    };
    if (!response.ok) return withSupportFlags(local, data, matchingText);
    return applyReflectPayload(local, data, { preferredLanguage, matchingText });
  } catch {
    return withSupportFlags(local, {}, matchingText);
  }
}
