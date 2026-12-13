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

export type MatchOptions = {
  /** Verse ids shown in the last 30 days. They sink below any fresh neighbour. */
  recentVerseIds?: readonly string[];
  /**
   * Full guidance ranking, best first. When it covers every guidance verse,
   * the TF-IDF score is skipped and cooldown plus diversity still apply.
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

function recentSet(options?: MatchOptions): Set<string> {
  return new Set((options?.recentVerseIds ?? []).filter((id) => typeof id === "string" && id.length > 0));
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

/** Fresh neighbours first. A verse shown in the last 30 days waits behind them. */
function orderFresh(scored: Scored[], recent: Set<string>): Scored[] {
  if (recent.size === 0) return scored;
  const fresh: Scored[] = [];
  const cooled: Scored[] = [];
  for (const row of scored) {
    if (recent.has(row.verse.id)) cooled.push(row);
    else fresh.push(row);
  }
  return [...fresh, ...cooled];
}

function fallbackVerse(recent: Set<string>): Shloka {
  const preferred = getShloka(FALLBACK_VERSE_ID);
  if (preferred && preferred.kind === "guidance" && !recent.has(preferred.id)) return preferred;
  for (const id of BROAD_GUIDANCE) {
    const verse = getShloka(id);
    if (verse && verse.kind === "guidance" && !recent.has(verse.id)) return verse;
  }
  const anyFresh = GUIDANCE.find((verse) => !recent.has(verse.id));
  if (anyFresh) return anyFresh;
  if (preferred) return preferred;
  throw new Error(`Missing fallback verse ${FALLBACK_VERSE_ID}`);
}

function choosePrimary(ordered: Scored[], recent: Set<string>): Scored {
  const fresh = ordered.find((row) => !recent.has(row.verse.id) && row.score > 0);
  if (fresh) return fresh;
  const verse = fallbackVerse(recent);
  return { verse, score: 0, hits: [] };
}

function buildCluster(primary: Shloka, ordered: Scored[], recent: Set<string>): Shloka[] {
  const picked: Shloka[] = [primary];
  const nearest = ordered.filter((row) => row.verse.id !== primary.id && row.score > 0 && !recent.has(row.verse.id));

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
      if (verse.kind !== "guidance" || recent.has(verse.id)) continue;
      if (picked.some((item) => item.id === verse.id)) continue;
      picked.push(verse);
    }
  }

  return picked.slice(0, CLUSTER_SIZE);
}

export function matchNeighbourhood(text: string, options?: MatchOptions): Neighbourhood {
  const recent = recentSet(options);
  const ordered = orderFresh(rowsFor(text, options), recent);
  const chosen = choosePrimary(ordered, recent);
  const cluster = buildCluster(chosen.verse, ordered, recent).filter((verse) => verse.kind === "guidance");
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
  const recent = recentSet(options);
  const ordered = orderFresh(rowsFor(text, options), recent);
  const picked: Shloka[] = [];
  const themeCount = new Map<string, number>();

  function add(verse: Shloka | undefined, force: boolean): void {
    if (!verse || verse.kind !== "guidance") return;
    if (recent.has(verse.id) && picked.length < CANDIDATE_MIN) return;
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
      if (!recent.has(id)) add(getShloka(id), true);
    }
  }

  const best = ordered.find((row) => row.score > 0 && !recent.has(row.verse.id));
  if (best) add(best.verse, true);
  else add(fallbackVerse(recent), true);

  for (const row of ordered) {
    if (row.score <= 0) break;
    if (recent.has(row.verse.id)) continue;
    add(row.verse, false);
  }

  if (picked.length < CANDIDATE_MIN) {
    for (const row of ordered) {
      if (picked.length >= CANDIDATE_MIN) break;
      if (row.score <= 0 || recent.has(row.verse.id)) continue;
      add(row.verse, true);
    }
  }

  if (picked.length < CANDIDATE_MIN) {
    for (const id of BROAD_GUIDANCE) {
      if (picked.length >= CANDIDATE_MIN) break;
      if (recent.has(id)) continue;
      add(getShloka(id), true);
    }
  }

  for (const row of ordered) {
    if (picked.length >= CANDIDATE_MIN) break;
    if (recent.has(row.verse.id)) continue;
    add(row.verse, true);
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
