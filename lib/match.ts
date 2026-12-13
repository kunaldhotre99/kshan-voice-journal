import { normalize } from "./normalize";
import { neighbourBoost } from "./similarity";
import { FALLBACK_VERSE_ID, getShloka, GUIDANCE } from "./shlokas";
import type { Shloka, Theme } from "./types";

const THEME_RULES: Array<{ theme: Theme; weight: number; pattern: RegExp }> = [
  { theme: "work", weight: 3, pattern: /\bwork\b|\bjob\b|\boffice\b|\bmanager\b|\bboss\b|deadline|\bmeeting\b|\bdeck\b|the review|colleague/ },
  { theme: "work", weight: 4, pattern: /\bexam\b|\btest\b|\binterview\b|driving|vicroads|licen[cs]e|learner driver|\bperformance\b/ },
  { theme: "attachment", weight: 4, pattern: /good enough|outcome|credit|recognition|change half|the result/ },
  { theme: "attachment", weight: 5, pattern: /need to pass|have to pass|must pass|so need to pass/ },
  { theme: "anxiety", weight: 4, pattern: /anxious|anxiety|mind racing|3am|3 am|chest feels tight|chest is tight|what ifs|cannot sleep|worried|worry|\burgently\b|exam tomorrow|test tomorrow|interview tomorrow/ },
  { theme: "anger", weight: 4, pattern: /angry|anger|furious|snapped|\brage\b|temper|resent/ },
  { theme: "self-doubt", weight: 4, pattern: /fraud|impostor|imposter|everyone else seems|doubt myself|not cut out|worst enemy|\bbeginner\b|\blearner\b|not ready/ },
  { theme: "relationships", weight: 3, pattern: /each other|\bwife\b|\bhusband\b|marriage|snapped at|with her|with him|\bsister\b/ },
  { theme: "grief", weight: 4, pattern: /funeral|grief|passed away|miss dad|expecting him|expecting her|feels empty/ },
  { theme: "gratitude", weight: 4, pattern: /grateful|gratitude|thankful|evening walk|mango/ },
  { theme: "discipline", weight: 3, pattern: /habit|day three|discipline|keep breaking/ },
  { theme: "fear", weight: 4, pattern: /afraid|scared|terrified|diagnosis|cannot carry/ },
  { theme: "decisions", weight: 3, pattern: /decision|choose|choice|comparing my path/ },
  { theme: "peace", weight: 3, pattern: /nothing is wrong|peaceful|at dusk|at peace/ },
  { theme: "overwhelm", weight: 4, pattern: /overwhelm|where to start|too much on the list|everything landed/ },
  { theme: "equanimity", weight: 3, pattern: /success and failure|praise and blame|ups and downs|under pressure|high stakes|win or lose/ },
  { theme: "hope", weight: 3, pattern: /hopeful|a small hope|kinder than/ },
  { theme: "ego", weight: 3, pattern: /all on me|i am the only one|if i do not do it no one will|cannot control everything/ },
  { theme: "change", weight: 2, pattern: /used to be|everything changed|will not last|come and go/ },
];

/** Included whenever the minute is an exam, a performance, work, or an outcome. */
export const PRESSURE_ANCHORS = ["2.47", "2.48", "6.5"] as const;

const PRESSURE_SIGNAL =
  /\bexam\b|\btest\b|\binterview\b|deadline|\burgent\b|need to pass|driving|vicroads|licen[cs]e|\bperformance\b|\boutcome\b|\bwork\b|\bjob\b|\brole\b|\bcareer\b|good enough|the review/;

const BROAD_GUIDANCE = [
  "2.14",
  "2.38",
  "2.47",
  "2.48",
  "2.50",
  "2.56",
  "3.8",
  "3.19",
  "3.35",
  "4.10",
  "5.10",
  "6.5",
  "6.26",
  "6.35",
  "9.22",
  "12.13",
  "18.63",
];

const CANDIDATE_MIN = 12;
const CANDIDATE_MAX = 15;

function escapeReg(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function includesTerm(textNorm: string, term: string): boolean {
  const normalized = normalize(term);
  if (!normalized) return false;
  if (normalized.includes(" ") || /\d/.test(normalized)) return textNorm.includes(normalized);
  return new RegExp(`\\b${escapeReg(normalized)}\\b`, "i").test(textNorm);
}

export type ScoredVerse = { verse: Shloka; score: number; hits: string[] };

/** A verse that was the active hero of a saved minute. */
export type RecentHero = {
  verseId: string;
  /** Calendar days since that minute. 0 is today. */
  daysAgo: number;
};

export type MatchOptions = {
  /** Heroes from the last 14 days, with how long ago each was shown. */
  recent?: readonly RecentHero[];
  /**
   * Hero ids whose age is unknown. Each is treated as shown today,
   * which takes the strong end of the recency penalty.
   */
  recentVerseIds?: readonly string[];
  /**
   * Full guidance ranking, best first. When it covers every guidance verse,
   * the TF-IDF score is skipped and recency plus diversity still apply.
   */
  ranked?: readonly ScoredVerse[];
};

export type MatchResult = {
  verse: Shloka;
  score: number;
  hits: string[];
  ranked: Array<{ id: string; score: number }>;
};

export type Neighbourhood = {
  primary: Shloka;
  alternates: Shloka[];
  cluster: Shloka[];
  score: number;
  hits: string[];
  ranked: Array<{ id: string; score: number }>;
};

export type CandidateBrief = {
  id: string;
  meaning: string;
  themes: Theme[];
  /** Set when this verse was the hero within the 14-day recency window. */
  shownDaysAgo?: number;
};

type Scored = ScoredVerse;

function rowsFor(text: string, options?: MatchOptions): Scored[] {
  if (options?.ranked && options.ranked.length === GUIDANCE.length) return [...options.ranked];
  return scoreGuidance(text);
}

/** Highest score first. `scores` is aligned with `GUIDANCE`. */
export function rankGuidanceByScores(scores: ArrayLike<number>): ScoredVerse[] {
  const rows: ScoredVerse[] = GUIDANCE.map((verse, index) => ({
    verse,
    score: Number.isFinite(scores[index]) ? Number(scores[index]) : 0,
    hits: [],
  }));
  rows.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    if (a.verse.chapter !== b.verse.chapter) return a.verse.chapter - b.verse.chapter;
    return a.verse.verse - b.verse.verse;
  });
  return rows;
}

export function hasPressureSignal(text: string): boolean {
  return PRESSURE_SIGNAL.test(normalize(text));
}

const CLUSTER_SIZE = 6;
const RECENCY_WINDOW_DAYS = 14;
const VERSE_ID = /^\d{1,2}\.\d{1,3}$/;

/**
 * Similarity points removed for a hero shown `daysAgo` ago.
 * Days 0–3 stay strong (0.28 down to 0.22). Days 4–14 fade from 0.12 to 0.
 */
export function recencyPenalty(daysAgo: number): number {
  if (!Number.isFinite(daysAgo) || daysAgo >= RECENCY_WINDOW_DAYS) return 0;
  const day = Math.max(0, daysAgo);
  if (day <= 3) return 0.28 - day * 0.02;
  return 0.12 * ((RECENCY_WINDOW_DAYS - day) / 10);
}

export function normalizeRecent(value: unknown): RecentHero[] {
  if (!Array.isArray(value)) return [];
  const best = new Map<string, number>();
  for (const item of value) {
    let verseId = "";
    let daysAgo = 0;
    if (typeof item === "string") {
      verseId = item.trim();
    } else if (item && typeof item === "object") {
      const record = item as Record<string, unknown>;
      verseId = typeof record.verseId === "string" ? record.verseId.trim() : "";
      if (typeof record.daysAgo === "number" && Number.isFinite(record.daysAgo)) {
        daysAgo = Math.max(0, record.daysAgo);
      }
    }
    if (!VERSE_ID.test(verseId) || daysAgo >= RECENCY_WINDOW_DAYS) continue;
    const current = best.get(verseId);
    if (current === undefined || daysAgo < current) best.set(verseId, daysAgo);
  }
  return [...best.entries()].map(([verseId, daysAgo]) => ({ verseId, daysAgo }));
}

function recentMap(options?: MatchOptions): Map<string, number> {
  const best = new Map<string, number>();
  const remember = (verseId: string, daysAgo: number) => {
    if (!VERSE_ID.test(verseId) || !Number.isFinite(daysAgo) || daysAgo >= RECENCY_WINDOW_DAYS) return;
    const day = Math.max(0, daysAgo);
    const current = best.get(verseId);
    if (current === undefined || day < current) best.set(verseId, day);
  };
  for (const item of options?.recent ?? []) remember(item.verseId, item.daysAgo);
  for (const id of options?.recentVerseIds ?? []) {
    if (typeof id === "string") remember(id, 0);
  }
  return best;
}

/**
 * Cosine scores stay near 1, so the penalty is applied as written.
 * Keyword scores run much higher. There the same curve is scaled to the
 * gap between the best verse and the next, which rotates a back-to-back
 * hero and still lets a much stronger verse return after the first few days.
 */
function penaltyScale(rows: Scored[]): number {
  let max = 0;
  for (const row of rows) if (row.score > max) max = row.score;
  if (max <= 1.5) return 1;
  let first = Number.NEGATIVE_INFINITY;
  let second = Number.NEGATIVE_INFINITY;
  for (const row of rows) {
    if (row.score > first) {
      second = first;
      first = row.score;
    } else if (row.score > second) {
      second = row.score;
    }
  }
  const gap = first - (Number.isFinite(second) ? second : 0);
  return Math.max(1, gap / 0.18);
}

function penalize(scored: Scored[], recent: Map<string, number>): Scored[] {
  if (recent.size === 0) return scored;
  const scale = penaltyScale(scored);
  const adjusted = scored.map((row) => {
    const days = recent.get(row.verse.id);
    if (days === undefined) return row;
    return { ...row, score: row.score - recencyPenalty(days) * scale };
  });
  adjusted.sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    if (b.hits.length !== a.hits.length) return b.hits.length - a.hits.length;
    if (a.verse.chapter !== b.verse.chapter) return a.verse.chapter - b.verse.chapter;
    return a.verse.verse - b.verse.verse;
  });
  return adjusted;
}

function strongIds(recent: Map<string, number>): Set<string> {
  const ids = new Set<string>();
  for (const [id, days] of recent) if (days <= 3) ids.add(id);
  return ids;
}

function scoreGuidance(text: string): Scored[] {
  const norm = normalize(text);
  const themes: Partial<Record<Theme, number>> = {};
  for (const rule of THEME_RULES) {
    if (rule.pattern.test(norm)) themes[rule.theme] = Math.max(themes[rule.theme] ?? 0, rule.weight);
  }
  const boost = neighbourBoost(norm);

  return GUIDANCE.map((verse, index) => {
    let score = boost[index] ?? 0;
    const hits: string[] = [];
    for (const theme of verse.themes) score += themes[theme] ?? 0;
    for (const keyword of verse.keywords) {
      if (includesTerm(norm, keyword.term)) {
        score += keyword.weight;
        hits.push(keyword.term);
      }
    }
    return { verse, score, hits };
  }).sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    if (b.hits.length !== a.hits.length) return b.hits.length - a.hits.length;
    if (a.verse.chapter !== b.verse.chapter) return a.verse.chapter - b.verse.chapter;
    return a.verse.verse - b.verse.verse;
  });
}

function fallbackVerse(blocked: Set<string>): Shloka {
  const preferred = getShloka(FALLBACK_VERSE_ID);
  if (preferred && preferred.kind === "guidance" && !blocked.has(preferred.id)) return preferred;
  for (const id of BROAD_GUIDANCE) {
    const verse = getShloka(id);
    if (verse && verse.kind === "guidance" && !blocked.has(verse.id)) return verse;
  }
  const anyFresh = GUIDANCE.find((verse) => !blocked.has(verse.id));
  if (anyFresh) return anyFresh;
  if (preferred) return preferred;
  throw new Error(`Missing fallback verse ${FALLBACK_VERSE_ID}`);
}

function choosePrimary(ordered: Scored[], blocked: Set<string>): Scored {
  const fresh = ordered.find((row) => row.score > 0);
  if (fresh) return fresh;
  const verse = fallbackVerse(blocked);
  return { verse, score: 0, hits: [] };
}

function buildCluster(primary: Shloka, ordered: Scored[], blocked: Set<string>): Shloka[] {
  const picked: Shloka[] = [primary];
  const nearest = ordered.filter((row) => row.verse.id !== primary.id && row.score > 0);

  for (const row of nearest) {
    if (picked.length >= 3) break;
    picked.push(row.verse);
  }

  const rest = nearest.filter((row) => !picked.some((verse) => verse.id === row.verse.id));
  for (const relax of [false, true]) {
    for (const row of rest) {
      if (picked.length >= CLUSTER_SIZE) break;
      if (picked.some((verse) => verse.id === row.verse.id)) continue;
      const sameChapter = picked.filter((verse) => verse.chapter === row.verse.chapter).length;
      if (!relax && sameChapter >= 2) continue;
      picked.push(row.verse);
    }
  }

  if (picked.length < CLUSTER_SIZE) {
    for (const verse of GUIDANCE) {
      if (picked.length >= CLUSTER_SIZE) break;
      if (verse.kind !== "guidance" || blocked.has(verse.id)) continue;
      if (picked.some((item) => item.id === verse.id)) continue;
      picked.push(verse);
    }
  }

  return picked.slice(0, CLUSTER_SIZE);
}

export function matchNeighbourhood(text: string, options?: MatchOptions): Neighbourhood {
  const recent = recentMap(options);
  const blocked = strongIds(recent);
  const ordered = penalize(rowsFor(text, options), recent);
  const chosen = choosePrimary(ordered, blocked);
  const cluster = buildCluster(chosen.verse, ordered, blocked).filter((verse) => verse.kind === "guidance");
  const alternates = cluster.filter((verse) => verse.id !== chosen.verse.id).slice(0, 2);
  return {
    primary: chosen.verse,
    alternates,
    cluster,
    score: chosen.score,
    hits: chosen.hits,
    ranked: ordered.slice(0, 8).map((row) => ({ id: row.verse.id, score: row.score })),
  };
}

export function matchVerse(text: string, options?: MatchOptions): MatchResult {
  const neighbourhood = matchNeighbourhood(text, options);
  return {
    verse: neighbourhood.primary,
    score: neighbourhood.score,
    hits: neighbourhood.hits,
    ranked: neighbourhood.ranked.slice(0, 5),
  };
}

function themeKey(verse: Shloka): string {
  return verse.themes[0] ?? "other";
}

/**
 * Top guidance verses for the model to choose from. Diverse by primary theme.
 * High-pressure, exam, work, and outcome minutes always include 2.47, 2.48, and 6.5.
 */
export function selectCandidates(text: string, options?: MatchOptions): Shloka[] {
  const recent = recentMap(options);
  const blocked = strongIds(recent);
  const ordered = penalize(rowsFor(text, options), recent);
  const picked: Shloka[] = [];
  const themeCount = new Map<string, number>();

  function add(verse: Shloka | undefined, force: boolean): void {
    if (!verse || verse.kind !== "guidance") return;
    if (picked.some((item) => item.id === verse.id)) return;
    if (picked.length >= CANDIDATE_MAX) return;
    const theme = themeKey(verse);
    const count = themeCount.get(theme) ?? 0;
    if (!force && count >= 2) return;
    picked.push(verse);
    themeCount.set(theme, count + 1);
  }

  if (hasPressureSignal(text)) {
    for (const id of PRESSURE_ANCHORS) {
      if (!blocked.has(id)) add(getShloka(id), true);
    }
  }

  const best = ordered.find((row) => row.score > 0);
  if (best) add(best.verse, true);
  else add(fallbackVerse(blocked), true);

  for (const row of ordered) {
    if (row.score <= 0) break;
    add(row.verse, false);
  }

  if (picked.length < CANDIDATE_MIN) {
    for (const row of ordered) {
      if (picked.length >= CANDIDATE_MIN) break;
      if (row.score <= 0) continue;
      add(row.verse, true);
    }
  }

  if (picked.length < CANDIDATE_MIN) {
    for (const id of BROAD_GUIDANCE) {
      if (picked.length >= CANDIDATE_MIN) break;
      if (blocked.has(id)) continue;
      add(getShloka(id), true);
    }
  }

  for (const row of ordered) {
    if (picked.length >= CANDIDATE_MIN) break;
    if (row.score <= 0) continue;
    add(row.verse, true);
  }

  return picked.slice(0, CANDIDATE_MAX);
}

export function briefCandidates(verses: Shloka[], recent: readonly RecentHero[] = []): CandidateBrief[] {
  const shown = new Map(recent.map((item) => [item.verseId, item.daysAgo]));
  return verses.map((verse) => {
    const days = shown.get(verse.id);
    return {
      id: verse.id,
      meaning: verse.translation.length > 280 ? `${verse.translation.slice(0, 277).trimEnd()}…` : verse.translation,
      themes: verse.themes,
      ...(days !== undefined && days < RECENCY_WINDOW_DAYS ? { shownDaysAgo: Math.round(days) } : {}),
    };
  });
}
