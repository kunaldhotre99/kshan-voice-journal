import { normalize } from "./normalize";
import { detectsAcuteDistress } from "./safety";
import { neighbourBoost } from "./similarity";
import { FALLBACK_VERSE_ID, getShloka, GUIDANCE } from "./shlokas";
import type { Shloka, Theme } from "./types";

const THEME_RULES: Array<{ theme: Theme; weight: number; pattern: RegExp }> = [
  { theme: "work", weight: 3, pattern: /\bwork\b|\bjob\b|\boffice\b|\bmanager\b|\bboss\b|deadline|\bmeeting\b|\bdeck\b|the review|colleague/ },
  { theme: "work", weight: 4, pattern: /\bexams?\b|\btests?\b|\binterviews?\b|driving|vicroads|licen[cs]e|learner driver|\bperformance\b|\bstudying\b|\bstudies\b|\bstudy\b/ },
  { theme: "attachment", weight: 4, pattern: /good enough|outcome|credit|recognition|change half|the result/ },
  { theme: "attachment", weight: 5, pattern: /need to pass|have to pass|must pass|so need to pass/ },
  { theme: "anxiety", weight: 4, pattern: /anxious|anxiety|mind racing|3am|3 am|chest feels tight|chest is tight|what ifs|cannot sleep|worried|worry|\burgently\b|\bexams?\b|\btests?\b|exam tomorrow|test tomorrow|interview tomorrow|\bstudying\b|\bstudies\b/ },
  { theme: "anger", weight: 4, pattern: /angry|anger|furious|snapped|\brage\b|temper|resent/ },
  { theme: "self-doubt", weight: 4, pattern: /fraud|impostor|imposter|everyone else seems|doubt myself|not cut out|worst enemy|\bbeginner\b|\blearner\b|not ready/ },
  { theme: "relationships", weight: 3, pattern: /each other|\bwife\b|\bhusband\b|marriage|with her|with him|\bsister\b/ },
  { theme: "grief", weight: 4, pattern: /funeral|grief|passed away|miss dad|expecting him|expecting her|feels empty/ },
  { theme: "gratitude", weight: 4, pattern: /grateful|gratitude|thankful|evening walk|mango|contentment|contented|\bfamily\b|\bi love\b|closeness/ },
  { theme: "discipline", weight: 3, pattern: /habit|day three|discipline|keep breaking|procrastinat|putting off|\bput off\b/ },
  { theme: "fear", weight: 4, pattern: /afraid|scared|terrified|diagnosis|cannot carry/ },
  { theme: "decisions", weight: 3, pattern: /decision|choose|choice|comparing my path/ },
  { theme: "peace", weight: 3, pattern: /nothing is wrong|peaceful|at dusk|at peace|contentment|at ease/ },
  { theme: "overwhelm", weight: 4, pattern: /overwhelm|where to start|too much on the list|everything landed/ },
  { theme: "equanimity", weight: 3, pattern: /success and failure|praise and blame|ups and downs|under pressure|high stakes|win or lose/ },
  { theme: "hope", weight: 3, pattern: /hopeful|a small hope|kinder than/ },
  { theme: "ego", weight: 3, pattern: /all on me|i am the only one|if i do not do it no one will|cannot control everything/ },
  { theme: "change", weight: 2, pattern: /used to be|everything changed|will not last|come and go/ },
];

/** Included whenever the minute is an exam, a performance, work, or an outcome. */
export const PRESSURE_ANCHORS = ["2.47", "2.48", "6.5"] as const;

/** Contentment and steady peace, preferred over renunciation for warm gratitude. */
export const CONTENTMENT_ANCHORS = ["12.14", "6.19", "2.64", "2.65"] as const;

/** Calm verses for acute distress. 2.14 leads. 2.3 is kept out of this set. */
export const DISTRESS_ANCHORS = ["2.14", "2.15", "6.5"] as const;

/** Verses that call a person weak or tell them to stand up. Not offered in crisis. */
const HARSH_IN_DISTRESS = new Set(["2.2", "2.3"]);

const PRESSURE_SIGNAL =
  /\bexams?\b|\btests?\b|\binterviews?\b|deadlines?|\burgent\b|need to pass|driving|vicroads|licen[cs]e|\bperformance\b|\boutcome\b|\bwork\b|\bjob\b|\brole\b|\bcareer\b|good enough|the review|\bstudying\b|\bstudies\b|\bstudy\b/;

const CONTENTMENT_SIGNAL =
  /grateful|gratitude|thankful|contentment|contented|\bcontent\b|\bfamily\b|\bi love\b|loved ones|closeness|quiet and good|nothing is wrong|at peace|peaceful|at ease/;

const RENUNCIATION_SIGNAL = /let go|letting go|renounc|craving|no desire|without desire|giving up|detach/;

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
  return new RegExp(`\\b${escapeReg(normalized)}(?:s|es|ed|ing|er|est|ly)?\\b`, "i").test(textNorm);
}

export function hasContentmentSignal(text: string): boolean {
  return CONTENTMENT_SIGNAL.test(normalize(text));
}

export type ScoredVerse = { verse: Shloka; score: number; hits: string[] };

/** A verse that was the active hero of a saved minute. */
export type RecentHero = {
  verseId: string;
  /** Calendar days since that minute. 0 is today. */
  daysAgo: number;
};

export type MatchOptions = {
  /** Newest hero verses first. Used only as an offline tie-break, never to change cosine rank. */
  recent?: readonly RecentHero[];
  /** Hero ids whose age is unknown. The first is treated as the immediately previous verse. */
  recentVerseIds?: readonly string[];
  /**
   * Verse ids already offered for a recurring theme. They are skipped when
   * another good candidate exists. Cosine scores themselves stay unchanged.
   */
  avoidVerseIds?: readonly string[];
  /**
   * Full guidance ranking, best first. When it covers every guidance verse,
   * the TF-IDF score is skipped. Cosine scores are left unchanged.
   */
  ranked?: readonly ScoredVerse[];
  /** When true, keep calm crisis verses even if this retrieval string missed the wording. */
  distress?: boolean;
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
};

type Scored = ScoredVerse;

function rowsFor(text: string, options?: MatchOptions): Scored[] {
  const rows = options?.ranked && options.ranked.length === GUIDANCE.length ? [...options.ranked] : scoreGuidance(text);
  return [...rows].sort(compareScored);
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
const RECENT_LIMIT = 5;
const VERSE_ID = /^\d{1,2}\.\d{1,3}$/;
/** Smaller than any keyword weight, so it only moves a genuine tie. */
const OFFLINE_TIE_NUDGE = 0.05;

export function heroRecencyLabel(daysAgo: number): string {
  if (!Number.isFinite(daysAgo) || daysAgo <= 0) return "today";
  const days = Math.round(daysAgo);
  if (days === 1) return "1 day ago";
  return `${days} days ago`;
}

export function normalizeRecent(value: unknown): RecentHero[] {
  if (!Array.isArray(value)) return [];
  const heroes: RecentHero[] = [];
  for (const item of value) {
    if (heroes.length >= RECENT_LIMIT) break;
    if (typeof item === "string") {
      const verseId = item.trim();
      if (!VERSE_ID.test(verseId)) continue;
      heroes.push({ verseId, daysAgo: heroes.length });
      continue;
    }
    if (!item || typeof item !== "object") continue;
    const record = item as Record<string, unknown>;
    const verseId = typeof record.verseId === "string" ? record.verseId.trim() : "";
    if (!VERSE_ID.test(verseId)) continue;
    const daysAgo = typeof record.daysAgo === "number" && Number.isFinite(record.daysAgo) ? Math.max(0, record.daysAgo) : 0;
    heroes.push({ verseId, daysAgo });
  }
  return heroes;
}

function listedRecent(options?: MatchOptions): RecentHero[] {
  return normalizeRecent([...(options?.recent ?? []), ...(options?.recentVerseIds ?? [])]);
}

function avoidedIds(options?: MatchOptions): Set<string> {
  const ids = new Set<string>();
  for (const verseId of options?.avoidVerseIds ?? []) {
    if (typeof verseId === "string" && VERSE_ID.test(verseId.trim())) ids.add(verseId.trim());
  }
  return ids;
}

function withoutAvoided(ordered: Scored[], avoid: Set<string>): Scored[] {
  if (avoid.size === 0) return ordered;
  const kept = ordered.filter((row) => !avoid.has(row.verse.id));
  return kept.length > 0 ? kept : ordered;
}

function previousVerseId(options?: MatchOptions): string | undefined {
  const recent = listedRecent(options);
  if (recent.length === 0) return undefined;
  return recent.reduce((best, item) => (item.daysAgo < best.daysAgo ? item : best)).verseId;
}

function compareScored(a: Scored, b: Scored): number {
  if (b.score !== a.score) return b.score - a.score;
  if (b.hits.length !== a.hits.length) return b.hits.length - a.hits.length;
  if (a.verse.chapter !== b.verse.chapter) return a.verse.chapter - b.verse.chapter;
  return a.verse.verse - b.verse.verse;
}

/**
 * Offline keyword scores only. Cosine scores stay at or below 1 and are not touched.
 * The immediately previous hero loses a tie, and a clearly better match still wins.
 */
function nudgePrevious(scored: Scored[], previousId: string | undefined): Scored[] {
  if (!previousId) return scored;
  let max = 0;
  for (const row of scored) if (row.score > max) max = row.score;
  if (max <= 1.5) return scored;
  let touched = false;
  const adjusted = scored.map((row) => {
    if (row.verse.id !== previousId) return row;
    touched = true;
    return { ...row, score: row.score - OFFLINE_TIE_NUDGE };
  });
  if (!touched) return scored;
  adjusted.sort(compareScored);
  return adjusted;
}

function scoreGuidance(text: string): Scored[] {
  const norm = normalize(text);
  const themes: Partial<Record<Theme, number>> = {};
  for (const rule of THEME_RULES) {
    if (rule.pattern.test(norm)) themes[rule.theme] = Math.max(themes[rule.theme] ?? 0, rule.weight);
  }
  const boost = neighbourBoost(norm);
  const contentment = CONTENTMENT_SIGNAL.test(norm);
  const renouncing = RENUNCIATION_SIGNAL.test(norm);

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
    if (contentment && (CONTENTMENT_ANCHORS as readonly string[]).includes(verse.id)) score += 8;
    if (contentment && !renouncing && verse.id === "2.71") score -= 12;
    return { verse, score, hits };
  }).sort((a, b) => {
    if (b.score !== a.score) return b.score - a.score;
    if (b.hits.length !== a.hits.length) return b.hits.length - a.hits.length;
    if (a.verse.chapter !== b.verse.chapter) return a.verse.chapter - b.verse.chapter;
    return a.verse.verse - b.verse.verse;
  });
}

function fallbackVerse(): Shloka {
  const preferred = getShloka(FALLBACK_VERSE_ID);
  if (preferred && preferred.kind === "guidance") return preferred;
  const broad = BROAD_GUIDANCE.map((id) => getShloka(id)).find((verse) => verse && verse.kind === "guidance");
  if (broad) return broad;
  const any = GUIDANCE[0];
  if (any) return any;
  throw new Error(`Missing fallback verse ${FALLBACK_VERSE_ID}`);
}

function choosePrimary(ordered: Scored[], avoid: Set<string> = new Set()): Scored {
  const pool = withoutAvoided(ordered, avoid);
  const fresh = pool.find((row) => row.score > 0);
  if (fresh) return fresh;
  if (pool[0] && pool[0].score > 0) return pool[0];
  const fallback = fallbackVerse();
  if (!avoid.has(fallback.id)) return { verse: fallback, score: 0, hits: [] };
  const other = pool.find((row) => row.verse.id !== fallback.id) ?? ordered.find((row) => !avoid.has(row.verse.id));
  if (other) return other;
  return { verse: fallback, score: 0, hits: [] };
}

function buildCluster(primary: Shloka, ordered: Scored[]): Shloka[] {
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
      if (verse.kind !== "guidance") continue;
      if (picked.some((item) => item.id === verse.id)) continue;
      picked.push(verse);
    }
  }

  return picked.slice(0, CLUSTER_SIZE);
}

function distressPrimary(avoid: Set<string>): Scored | null {
  for (const id of DISTRESS_ANCHORS) {
    if (avoid.has(id)) continue;
    const verse = getShloka(id);
    if (verse && verse.kind === "guidance") return { verse, score: 1, hits: [] };
  }
  return null;
}

function calmCluster(primary: Shloka, ordered: Scored[]): Shloka[] {
  const picked: Shloka[] = [primary];
  for (const id of DISTRESS_ANCHORS) {
    const verse = getShloka(id);
    if (!verse || verse.kind !== "guidance" || HARSH_IN_DISTRESS.has(verse.id)) continue;
    if (picked.some((item) => item.id === verse.id)) continue;
    picked.push(verse);
  }
  for (const row of ordered) {
    if (picked.length >= CLUSTER_SIZE) break;
    if (row.verse.kind !== "guidance" || HARSH_IN_DISTRESS.has(row.verse.id)) continue;
    if (picked.some((item) => item.id === row.verse.id)) continue;
    picked.push(row.verse);
  }
  return picked.slice(0, CLUSTER_SIZE);
}

export function matchNeighbourhood(text: string, options?: MatchOptions): Neighbourhood {
  const avoid = avoidedIds(options);
  const ordered = nudgePrevious(rowsFor(text, options), previousVerseId(options));
  const distress = options?.distress === true || detectsAcuteDistress(text);
  const chosen = (distress ? distressPrimary(avoid) : null) ?? choosePrimary(ordered, avoid);
  const clusterSource = withoutAvoided(ordered, avoid);
  const cluster = (distress ? calmCluster(chosen.verse, clusterSource) : buildCluster(chosen.verse, clusterSource))
    .filter((verse) => verse.kind === "guidance");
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
  const avoid = avoidedIds(options);
  const ordered = nudgePrevious(rowsFor(text, options), previousVerseId(options));
  const picked: Shloka[] = [];
  const themeCount = new Map<string, number>();

  const distress = options?.distress === true || detectsAcuteDistress(text);
  function add(verse: Shloka | undefined, force: boolean, allowAvoided = false): void {
    if (!verse || verse.kind !== "guidance") return;
    if (distress && HARSH_IN_DISTRESS.has(verse.id)) return;
    if (!allowAvoided && avoid.has(verse.id)) return;
    if (picked.some((item) => item.id === verse.id)) return;
    if (picked.length >= CANDIDATE_MAX) return;
    const theme = themeKey(verse);
    const count = themeCount.get(theme) ?? 0;
    if (!force && count >= 2) return;
    picked.push(verse);
    themeCount.set(theme, count + 1);
  }

  if (distress) {
    for (const id of DISTRESS_ANCHORS) add(getShloka(id), true);
  } else if (hasPressureSignal(text)) {
    for (const id of PRESSURE_ANCHORS) add(getShloka(id), true);
  }
  if (!distress && hasContentmentSignal(text)) {
    for (const id of CONTENTMENT_ANCHORS) add(getShloka(id), true);
  }

  const ranked = withoutAvoided(ordered, avoid);
  const best = ranked.find((row) => row.score > 0);
  if (best) add(best.verse, true);
  else add(fallbackVerse(), true);

  for (const row of ranked) {
    if (row.score <= 0) break;
    add(row.verse, false);
  }

  if (picked.length < CANDIDATE_MIN) {
    for (const row of ranked) {
      if (picked.length >= CANDIDATE_MIN) break;
      if (row.score <= 0) continue;
      add(row.verse, true);
    }
  }

  if (picked.length < CANDIDATE_MIN) {
    for (const id of BROAD_GUIDANCE) {
      if (picked.length >= CANDIDATE_MIN) break;
      add(getShloka(id), true);
    }
  }

  for (const row of ranked) {
    if (picked.length >= CANDIDATE_MIN) break;
    if (row.score <= 0) continue;
    add(row.verse, true);
  }

  if (picked.length < CANDIDATE_MIN) {
    for (const row of ordered) {
      if (picked.length >= CANDIDATE_MIN) break;
      add(row.verse, true, true);
    }
  }

  return picked.slice(0, CANDIDATE_MAX);
}

export function briefCandidates(verses: Shloka[]): CandidateBrief[] {
  return verses.map((verse) => ({
    id: verse.id,
    meaning: verse.translation.length > 280 ? `${verse.translation.slice(0, 277).trimEnd()}…` : verse.translation,
    themes: verse.themes,
  }));
}
