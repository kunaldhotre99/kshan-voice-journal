import { needsEnglishMatch } from "./language";
import { heroRecencyLabel, type RecentHero } from "./match";
import { entryMoods, parseMood } from "./mood";
import { normalize } from "./normalize";
import { humanizeDashes, pickTopic } from "./reflect";
import { getShloka } from "./shlokas";
import { englishMatchingText } from "./transcribe";
import { startOfDay } from "./trends";
import type { Entry, Mood } from "./types";

export const HISTORY_LIMIT = 8;
export const HISTORY_SUMMARY_MAX = 140;
export const HISTORY_TAKEAWAY_MAX = 140;
const VERSE_ID = /^\d{1,2}\.\d{1,3}$/;

const STOP = new Set([
  "about",
  "after",
  "again",
  "also",
  "been",
  "before",
  "being",
  "could",
  "feel",
  "felt",
  "from",
  "have",
  "just",
  "keep",
  "like",
  "more",
  "much",
  "need",
  "really",
  "still",
  "that",
  "this",
  "today",
  "very",
  "want",
  "were",
  "what",
  "when",
  "with",
  "would",
  "anxious",
  "anxiety",
  "worried",
  "worry",
  "stressed",
  "stress",
]);

const DISTINCTIVE = new Set([
  "exam",
  "exams",
  "interview",
  "interviews",
  "study",
  "studying",
  "studies",
  "manager",
  "review",
  "deadline",
  "deadlines",
  "funeral",
  "grief",
  "diagnosis",
  "habit",
  "money",
  "invoice",
  "rent",
  "licence",
  "license",
  "driving",
]);

const TOPIC_CUES: Array<{ id: string; pattern: RegExp }> = [
  { id: "driving", pattern: /vicroads|drive test|driving test|learner driver|driving licen/ },
  { id: "exam", pattern: /\bexams?\b|\binterviews?\b|need to pass|\btests?\b|\bstudying\b|\bstudies\b|\bstudy\b/ },
  { id: "review", pattern: /the review|\breview\b|\bmanager\b|\bboss\b/ },
  { id: "deadline", pattern: /deadlines?/ },
  { id: "health", pattern: /diagnosis|\bafraid\b|\bscared\b|\bterrified\b/ },
  { id: "money", pattern: /invoice|\brent\b|\bmoney\b|\bbills\b/ },
  { id: "grief", pattern: /funeral|passed away|\bgrief\b|miss dad|\bfather\b/ },
  { id: "conflict", pattern: /snapped|argument|\bfought\b|furious|lost my temper/ },
  { id: "relationship", pattern: /each other|\bwife\b|\bhusband\b|marriage/ },
  { id: "sleep", pattern: /3am|3 am|woke up|mind racing|cannot sleep/ },
  { id: "habit", pattern: /habit|day three|discipline|procrastinat/ },
  { id: "choice", pattern: /decision|\bchoose\b|\bchoice\b/ },
  { id: "overwhelm", pattern: /where to start|on the list|everything landed|overwhelm/ },
  { id: "work", pattern: /\bwork\b|\bjob\b|\boffice\b/ },
];

export type RecentHistoryItem = {
  summary: string;
  daysAgo: number;
  recency: string;
  mood?: Mood;
  moods?: Mood[];
  verseId: string;
  takeaway: string;
  alternateIds?: string[];
};

export type RecurringTheme = {
  topic: string;
  count: number;
  matches: RecentHistoryItem[];
  priorVerseIds: string[];
  priorAdvice: Array<{ verseId: string; takeaway: string; recency: string }>;
};

export type EmotionalArc = {
  topic: string;
  earlierMoods: Mood[];
  matches: RecentHistoryItem[];
};

export type FollowUpContext = {
  topic: string;
  summaries: string[];
  matches: RecentHistoryItem[];
};

export type HistoryMemory = {
  recurring: RecurringTheme | null;
  arc: EmotionalArc | null;
  followUp: FollowUpContext | null;
  retrievalText: string;
};

const HEAVY_MOODS = new Set<Mood>(["Stressed", "Anxious", "Overwhelmed", "Sad", "Frustrated"]);
const WEEK_DAYS = 7;
const FOLLOW_UP_DAYS = 4;
const RELIEF_SIGNAL =
  /grateful|gratitude|thankful|relieved|relief|feel better|feeling better|lighter|at ease|got through|finally|it is over|resolved|calm now|peaceful|glad|came through/;
const HEAVY_SIGNAL = /anxious|anxiety|stressed|stress|overwhelm|overwhelmed|worried|worry|drained|rough day|afraid|scared|terrified/;
const IMPLICIT_FOLLOW_UP =
  /\bstill\b|\bagain\b|same thing|from it|through it|about it|with it|that thing|the same|another rough|got through it|drained from|rough day/;
const VAGUE_WORDS = new Set([
  "still",
  "feeling",
  "drained",
  "rough",
  "finally",
  "through",
  "another",
  "same",
  "thing",
  "day",
  "days",
]);

export function clipHistoryText(value: string, max: number): string {
  const cleaned = humanizeDashes(value.replace(/[\u0000-\u001F\u007F]/g, " ").replace(/\s+/g, " ").trim());
  if (cleaned.length <= max) return cleaned;
  const cut = cleaned.slice(0, max);
  const space = cut.lastIndexOf(" ");
  return (space > Math.floor(max * 0.6) ? cut.slice(0, space) : cut).trim();
}

function verseIdOf(value: unknown): string {
  if (typeof value !== "string") return "";
  const verseId = value.trim();
  if (!VERSE_ID.test(verseId)) return "";
  const verse = getShloka(verseId);
  if (!verse || verse.kind !== "guidance") return "";
  return verse.id;
}

function daysAgoOf(record: Record<string, unknown>): number {
  if (typeof record.daysAgo === "number" && Number.isFinite(record.daysAgo)) {
    return Math.max(0, Math.round(record.daysAgo));
  }
  if (typeof record.createdAt === "string") {
    const created = new Date(record.createdAt);
    if (Number.isFinite(created.getTime())) {
      const today = startOfDay(new Date()).getTime();
      return Math.max(0, Math.round((today - startOfDay(created).getTime()) / 86_400_000));
    }
  }
  return 0;
}

function moodsOf(record: Record<string, unknown>): Mood[] {
  const moods: Mood[] = [];
  const primary = parseMood(record.mood);
  if (primary) moods.push(primary);
  if (Array.isArray(record.moods)) {
    for (const item of record.moods) {
      const mood = parseMood(item);
      if (!mood || moods.includes(mood)) continue;
      moods.push(mood);
    }
  }
  return moods;
}

function alternateIdsOf(value: unknown): string[] {
  if (!Array.isArray(value)) return [];
  const ids: string[] = [];
  for (const item of value) {
    const verseId = verseIdOf(item);
    if (!verseId || ids.includes(verseId)) continue;
    ids.push(verseId);
    if (ids.length >= 2) break;
  }
  return ids;
}

/** Drop missing, empty, or malformed history. Older clients can omit the field. */
export function sanitizeRecentHistory(value: unknown): RecentHistoryItem[] {
  if (!Array.isArray(value)) return [];
  const items: RecentHistoryItem[] = [];
  for (const raw of value) {
    if (items.length >= HISTORY_LIMIT) break;
    if (!raw || typeof raw !== "object") continue;
    const record = raw as Record<string, unknown>;
    const verseId = verseIdOf(record.verseId);
    if (!verseId) continue;
    const summarySource =
      typeof record.matchingSummary === "string" && record.matchingSummary.trim()
        ? record.matchingSummary
        : typeof record.summary === "string"
          ? record.summary
          : typeof record.snippet === "string"
            ? record.snippet
            : typeof record.text === "string"
              ? record.text
              : "";
    const summary = clipHistoryText(summarySource, HISTORY_SUMMARY_MAX);
    const takeaway = clipHistoryText(typeof record.takeaway === "string" ? record.takeaway : "", HISTORY_TAKEAWAY_MAX);
    const daysAgo = daysAgoOf(record);
    const moods = moodsOf(record);
    const alternateIds = alternateIdsOf(record.alternateIds);
    items.push({
      summary,
      daysAgo,
      recency: typeof record.recency === "string" && record.recency.trim()
        ? clipHistoryText(record.recency, 32)
        : heroRecencyLabel(daysAgo),
      ...(moods[0] ? { mood: moods[0] } : {}),
      ...(moods.length > 1 ? { moods } : {}),
      verseId,
      takeaway,
      ...(alternateIds.length ? { alternateIds } : {}),
    });
  }
  return items;
}

export function historyMatchText(item: RecentHistoryItem): string {
  return item.summary;
}

function topicsOf(text: string): string[] {
  const norm = normalize(text);
  const topics: string[] = [];
  for (const cue of TOPIC_CUES) {
    if (cue.pattern.test(norm) && !topics.includes(cue.id)) topics.push(cue.id);
  }
  const named = pickTopic(text);
  if (named && !topics.includes(named)) topics.push(named);
  return topics;
}

function keywordsOf(text: string): string[] {
  return normalize(text)
    .split(" ")
    .filter((word) => word.length >= 4 && !STOP.has(word));
}

function sharesTheme(current: string, previous: string): boolean {
  const currentTopics = topicsOf(current);
  const previousTopics = topicsOf(previous);
  if (currentTopics.some((topic) => previousTopics.includes(topic))) return true;
  const currentWords = new Set(keywordsOf(current));
  const shared = keywordsOf(previous).filter((word) => currentWords.has(word));
  if (shared.some((word) => DISTINCTIVE.has(word))) return true;
  return shared.length >= 2;
}

function topicLabel(text: string, matches: RecentHistoryItem[]): string {
  const named = pickTopic(text);
  if (named) return named;
  for (const item of matches) {
    const previous = pickTopic(item.summary);
    if (previous) return previous;
  }
  const topics = topicsOf(text);
  if (topics[0] === "exam") return "the exam";
  if (topics[0]) return topics[0];
  return "this same worry";
}

/** True when the current English matching text returns to a worry already in history. */
export function detectRecurringTheme(currentMatchingText: string, history: readonly RecentHistoryItem[]): RecurringTheme | null {
  const current = currentMatchingText.trim();
  if (current.length < 2 || history.length === 0) return null;
  const matches = history.filter((item) => item.summary && sharesTheme(current, item.summary));
  if (matches.length === 0) return null;
  const priorVerseIds: string[] = [];
  for (const item of matches) {
    if (!priorVerseIds.includes(item.verseId)) priorVerseIds.push(item.verseId);
    for (const alternateId of item.alternateIds ?? []) {
      if (!priorVerseIds.includes(alternateId)) priorVerseIds.push(alternateId);
    }
  }
  return {
    topic: topicLabel(current, matches),
    count: matches.length,
    matches,
    priorVerseIds,
    priorAdvice: matches.map((item) => ({
      verseId: item.verseId,
      takeaway: item.takeaway,
      recency: item.recency,
    })),
  };
}

export function historyVerseIds(history: readonly RecentHistoryItem[]): string[] {
  const ids: string[] = [];
  for (const item of history) {
    if (!ids.includes(item.verseId)) ids.push(item.verseId);
    for (const alternateId of item.alternateIds ?? []) {
      if (!ids.includes(alternateId)) ids.push(alternateId);
    }
  }
  return ids;
}

/**
 * Verses to keep off a recurring theme. Empty when history is missing or the
 * current minute is not returning to an earlier worry.
 */
export function avoidedVerseIds(input: {
  recent?: readonly RecentHero[];
  recentVerseIds?: readonly string[];
  history: readonly RecentHistoryItem[];
  recurring: RecurringTheme | null;
}): string[] {
  if (!input.recurring) return [];
  const ids = [...input.recurring.priorVerseIds];
  for (const item of input.recent ?? []) {
    if (item.verseId && !ids.includes(item.verseId)) ids.push(item.verseId);
  }
  for (const verseId of input.recentVerseIds ?? []) {
    if (verseId && !ids.includes(verseId)) ids.push(verseId);
  }
  return ids;
}

export function mergeRecentHeroes(recent: readonly RecentHero[], history: readonly RecentHistoryItem[]): RecentHero[] {
  const merged: RecentHero[] = [];
  const seen = new Set<string>();
  for (const item of recent) {
    if (!item.verseId || seen.has(item.verseId)) continue;
    seen.add(item.verseId);
    merged.push({ verseId: item.verseId, daysAgo: item.daysAgo });
  }
  for (const item of history) {
    if (seen.has(item.verseId)) continue;
    seen.add(item.verseId);
    merged.push({ verseId: item.verseId, daysAgo: item.daysAgo });
  }
  return merged.slice(0, HISTORY_LIMIT);
}

export function buildRecentHistory(entries: readonly Entry[], now = new Date()): RecentHistoryItem[] {
  const today = startOfDay(now).getTime();
  return [...entries]
    .filter((entry) => Number.isFinite(new Date(entry.createdAt).getTime()))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.id.localeCompare(a.id))
    .slice(0, HISTORY_LIMIT)
    .flatMap((entry) => {
      const verseId = verseIdOf(entry.verseId);
      if (!verseId) return [];
      const matching = entry.matchingText?.trim() || "";
      const summary = clipHistoryText(matching || entry.text, HISTORY_SUMMARY_MAX);
      const daysAgo = Math.max(0, Math.round((today - startOfDay(new Date(entry.createdAt)).getTime()) / 86_400_000));
      const moods = entryMoods(entry);
      const alternateIds = (entry.alternates ?? []).map((item) => item.verseId).filter((id) => verseIdOf(id));
      return [{
        summary,
        daysAgo,
        recency: heroRecencyLabel(daysAgo),
        mood: moods[0],
        ...(moods.length > 1 ? { moods } : {}),
        verseId,
        takeaway: clipHistoryText(entry.takeaway, HISTORY_TAKEAWAY_MAX),
        ...(alternateIds.length ? { alternateIds: alternateIds.slice(0, 2) } : {}),
      } satisfies RecentHistoryItem];
    });
}

function moodsOfItem(item: RecentHistoryItem): Mood[] {
  if (item.moods?.length) return item.moods;
  return item.mood ? [item.mood] : [];
}

function isHeavyMoment(item: RecentHistoryItem): boolean {
  if (moodsOfItem(item).some((mood) => HEAVY_MOODS.has(mood))) return true;
  return HEAVY_SIGNAL.test(normalize(item.summary));
}

function showsRelief(text: string): boolean {
  const norm = normalize(text);
  if (!RELIEF_SIGNAL.test(norm)) return false;
  if (HEAVY_SIGNAL.test(norm) && !/grateful|thankful|relieved|got through|finally|it is over|feel better|feeling better/.test(norm)) {
    return false;
  }
  return true;
}

function isShortOrImplicit(text: string): boolean {
  const norm = normalize(text);
  if (IMPLICIT_FOLLOW_UP.test(norm)) return true;
  const words = norm.split(" ").filter(Boolean);
  return text.trim().length <= 72 || words.length <= 10;
}

function namedTopic(text: string, matches: RecentHistoryItem[]): string {
  return topicLabel(text, matches);
}

/** Short or implicit check-ins can borrow recent history, but only when the thread fits. */
export function detectFollowUp(currentMatchingText: string, history: readonly RecentHistoryItem[]): FollowUpContext | null {
  const current = currentMatchingText.trim();
  if (current.length < 2 || history.length === 0 || !isShortOrImplicit(current)) return null;
  const recent = history.filter((item) => item.summary && item.daysAgo <= FOLLOW_UP_DAYS);
  if (recent.length === 0) return null;

  const currentTopics = topicsOf(current);
  const distinctive = keywordsOf(current).filter((word) => DISTINCTIVE.has(word));
  if (currentTopics.length > 0 || distinctive.length > 0) {
    const fitting = recent.filter((item) => sharesTheme(current, item.summary));
    if (fitting.length === 0) return null;
    return {
      topic: namedTopic(current, fitting),
      summaries: fitting.slice(0, 3).map((item) => item.summary),
      matches: fitting.slice(0, 3),
    };
  }

  const currentWords = keywordsOf(current).filter((word) => !VAGUE_WORDS.has(word));
  if (currentWords.length >= 2) {
    const fitting = recent.filter((item) => {
      const previous = new Set(keywordsOf(item.summary));
      return currentWords.some((word) => previous.has(word));
    });
    if (fitting.length === 0) return null;
    return {
      topic: namedTopic(current, fitting),
      summaries: fitting.slice(0, 3).map((item) => item.summary),
      matches: fitting.slice(0, 3),
    };
  }

  const latest = recent.slice(0, 3);
  return {
    topic: namedTopic(current, latest),
    summaries: latest.map((item) => item.summary),
    matches: latest,
  };
}

export function expandMatchingText(current: string, followUp: FollowUpContext | null): string {
  if (!followUp || followUp.summaries.length === 0) return current;
  return `${current} ${followUp.summaries.join(" ")}`.replace(/\s+/g, " ").trim();
}

/** Earlier heavy moments plus today's relief on the same thread. */
export function detectEmotionalArc(
  currentMatchingText: string,
  history: readonly RecentHistoryItem[],
  followUp: FollowUpContext | null = null,
): EmotionalArc | null {
  const current = currentMatchingText.trim();
  if (current.length < 2 || history.length === 0 || !showsRelief(current)) return null;
  const week = history.filter((item) => item.summary && item.daysAgo <= WEEK_DAYS && isHeavyMoment(item));
  if (week.length === 0) return null;
  const matches = week.filter((item) => {
    if (sharesTheme(current, item.summary)) return true;
    return Boolean(followUp?.matches.some((match) => match.verseId === item.verseId && match.summary === item.summary));
  });
  if (matches.length === 0) return null;
  const earlierMoods: Mood[] = [];
  for (const item of matches) {
    for (const mood of moodsOfItem(item)) {
      if (HEAVY_MOODS.has(mood) && !earlierMoods.includes(mood)) earlierMoods.push(mood);
    }
  }
  return {
    topic: namedTopic(current, matches),
    earlierMoods,
    matches,
  };
}

export function readHistoryMemory(currentMatchingText: string, history: readonly RecentHistoryItem[]): HistoryMemory {
  const followUp = detectFollowUp(currentMatchingText, history);
  const retrievalText = expandMatchingText(currentMatchingText, followUp);
  const arc = detectEmotionalArc(currentMatchingText, history, followUp);
  const recurring = arc ? null : detectRecurringTheme(retrievalText, history);
  return { recurring, arc, followUp, retrievalText };
}

export function arcPromptBlock(arc: EmotionalArc): string {
  const moods = arc.earlierMoods.length ? arc.earlierMoods.join(", ") : "heavy";
  const earlier = arc.matches
    .slice(0, 3)
    .map((item) => `${item.recency}: ${item.summary}`)
    .join(" ");
  return [
    `Earlier this week the user was carrying a heavy stretch with ${arc.topic}. Earlier moods included ${moods}.`,
    "Today's moment shows relief, calm, gratitude, or resolution on that same thread.",
    "Gently recognize that shift, for example that they came through a heavy week.",
    "Do not treat today as if nothing came before. Do not invent details beyond today's words and these recent summaries.",
    "Stay warm and supportive. Do not sound clinical or robotic.",
    earlier ? `Recent context: ${earlier}` : "",
  ]
    .filter(Boolean)
    .join(" ");
}

export function followUpPromptBlock(followUp: FollowUpContext): string {
  const context = followUp.matches
    .slice(0, 3)
    .map((item) => `${item.recency}: ${item.summary}`)
    .join(" ");
  return [
    "Today's check-in is short or refers back to something recent.",
    `Recent context that fits this thread, ${followUp.topic}: ${context}`,
    "Connect the dots naturally. Do not sound generic. Do not invent facts that are not in today's words or these summaries.",
    "If the connection is thin, stay with today's words.",
  ].join(" ");
}

export function memoryPromptBlocks(memory: Pick<HistoryMemory, "recurring" | "arc" | "followUp">): string[] {
  const blocks: string[] = [];
  if (memory.followUp) blocks.push(followUpPromptBlock(memory.followUp));
  if (memory.arc) blocks.push(arcPromptBlock(memory.arc));
  if (memory.recurring) blocks.push(recurringPromptBlock(memory.recurring));
  return blocks;
}

export function recurringPromptBlock(theme: RecurringTheme): string {
  const times = theme.count === 1 ? "once" : `${theme.count} times`;
  const advice = theme.priorAdvice
    .map((item) => {
      const takeaway = item.takeaway ? ` Takeaway already offered: ${item.takeaway}` : "";
      return `${item.verseId} (${item.recency}).${takeaway}`;
    })
    .join(" ");
  return [
    `The user has returned to the same worry, ${theme.topic}, ${times} over recent check-ins.`,
    "Gently acknowledge that this is still weighing on them. Stay warm and supportive. Do not sound clinical or robotic.",
    "Do not repeat the earlier advice or the earlier framing.",
    "Offer a genuinely fresh angle rooted in the newly matched shloka.",
    "You may gently ask whether the earlier step felt tough to try, or offer a complementary Gita perspective such as steadiness, self-compassion, letting go of outcomes, or taking a calmer breath.",
    "Do not choose a verse already offered for this same worry when another candidate fits.",
    advice ? `Verses and advice already offered: ${advice}` : "",
  ]
    .filter(Boolean)
    .join(" ");
}

export function historyNeedsEnglish(history: readonly RecentHistoryItem[]): boolean {
  return history.some((item) => item.summary && needsEnglishMatch(item.summary));
}

/** Translate non-English history snippets so theme overlap can use English matching text. */
export async function englishRecentHistory(
  history: readonly RecentHistoryItem[],
  options: { signal?: AbortSignal } = {},
): Promise<RecentHistoryItem[]> {
  return Promise.all(
    history.map(async (item) => {
      if (!item.summary || !needsEnglishMatch(item.summary)) return item;
      const english = await englishMatchingText({
        text: item.summary,
        signal: options.signal,
      });
      return { ...item, summary: clipHistoryText(english || item.summary, HISTORY_SUMMARY_MAX) };
    }),
  );
}
