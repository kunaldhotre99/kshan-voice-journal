import { normalize } from "./normalize";
import { FALLBACK_VERSE_ID, getShloka, GUIDANCE } from "./shlokas";
import type { Shloka, Theme } from "./types";

const THEME_RULES: Array<{ theme: Theme; weight: number; pattern: RegExp }> = [
  { theme: "work", weight: 3, pattern: /\bwork\b|\bjob\b|\boffice\b|\bmanager\b|\bboss\b|deadline|\bmeeting\b|\bdeck\b|the review|colleague/ },
  { theme: "attachment", weight: 4, pattern: /good enough|outcome|credit|recognition|change half|the result/ },
  { theme: "anxiety", weight: 4, pattern: /anxious|anxiety|mind racing|3am|3 am|chest feels tight|chest is tight|what ifs|cannot sleep|worried|worry/ },
  { theme: "anger", weight: 4, pattern: /angry|anger|furious|snapped|\brage\b|temper|resent/ },
  { theme: "self-doubt", weight: 4, pattern: /fraud|impostor|imposter|everyone else seems|doubt myself|not cut out|worst enemy/ },
  { theme: "relationships", weight: 3, pattern: /each other|\bwife\b|\bhusband\b|marriage|snapped at|with her|with him|\bsister\b/ },
  { theme: "grief", weight: 4, pattern: /funeral|grief|passed away|miss dad|expecting him|expecting her|feels empty/ },
  { theme: "gratitude", weight: 4, pattern: /grateful|gratitude|thankful|evening walk|mango/ },
  { theme: "discipline", weight: 3, pattern: /habit|day three|discipline|keep breaking/ },
  { theme: "fear", weight: 4, pattern: /afraid|scared|terrified|diagnosis|cannot carry/ },
  { theme: "decisions", weight: 3, pattern: /decision|choose|choice|comparing my path/ },
  { theme: "peace", weight: 3, pattern: /nothing is wrong|peaceful|at dusk|at peace/ },
  { theme: "overwhelm", weight: 4, pattern: /overwhelm|where to start|too much on the list|everything landed/ },
  { theme: "equanimity", weight: 3, pattern: /success and failure|praise and blame|ups and downs/ },
  { theme: "hope", weight: 3, pattern: /hopeful|a small hope|kinder than/ },
  { theme: "ego", weight: 3, pattern: /all on me|i am the only one|if i do not do it no one will|cannot control everything/ },
  { theme: "change", weight: 2, pattern: /used to be|everything changed|will not last|come and go/ },
];

function escapeReg(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function includesTerm(textNorm: string, term: string): boolean {
  const normalized = normalize(term);
  if (!normalized) return false;
  if (normalized.includes(" ") || /\d/.test(normalized)) return textNorm.includes(normalized);
  return new RegExp(`\\b${escapeReg(normalized)}\\b`, "i").test(textNorm);
}

export type MatchResult = {
  verse: Shloka;
  score: number;
  hits: string[];
  ranked: Array<{ id: string; score: number }>;
};

export function matchVerse(text: string): MatchResult {
  const norm = normalize(text);
  const themes: Partial<Record<Theme, number>> = {};
  for (const rule of THEME_RULES) {
    if (rule.pattern.test(norm)) themes[rule.theme] = Math.max(themes[rule.theme] ?? 0, rule.weight);
  }

  const scored = GUIDANCE.map((verse) => {
    let score = 0;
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

  const best = scored[0];
  const fallback = getShloka(FALLBACK_VERSE_ID);
  if (!fallback) throw new Error(`Missing fallback verse ${FALLBACK_VERSE_ID}`);
  const chosen = best && best.score > 0 ? best : { verse: fallback, score: 0, hits: [] as string[] };

  return {
    verse: chosen.verse,
    score: chosen.score,
    hits: chosen.hits,
    ranked: scored.slice(0, 5).map((row) => ({ id: row.verse.id, score: row.score })),
  };
}
