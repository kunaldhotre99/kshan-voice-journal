import { moodCopy } from "./i18n";
import type { PreferredLanguage } from "./language";
import type { Mood } from "./types";
import { MOODS } from "./types";
import { normalize } from "./normalize";

export function parseMood(value: unknown): Mood | null {
  if (typeof value !== "string") return null;
  const found = MOODS.find((mood) => mood.toLowerCase() === value.trim().toLowerCase());
  return found ?? null;
}

/** Primary mood first, then any extra valid moods, with duplicates removed. */
export function normalizeMoodList(primary: unknown, extra?: unknown): Mood[] {
  const moods: Mood[] = [];
  const first = parseMood(primary);
  if (first) moods.push(first);
  const rest = Array.isArray(extra) ? extra : [];
  for (const item of rest) {
    const mood = parseMood(item);
    if (!mood || moods.includes(mood)) continue;
    moods.push(mood);
  }
  if (moods.length === 0) moods.push("Calm");
  return moods;
}

export function entryMoods(entry: { mood: Mood; moods?: readonly Mood[] | null }): Mood[] {
  return normalizeMoodList(entry.mood, entry.moods ?? []);
}

export function moodLabel(
  entry: { mood: Mood; moods?: readonly Mood[] | null },
  language: PreferredLanguage = "en",
): string {
  return entryMoods(entry).map((mood) => moodCopy(language, mood)).join(", ");
}

export function withMoods<T extends { mood: Mood; moods?: Mood[] }>(entry: T, moods: readonly Mood[]): T {
  const next = normalizeMoodList(moods[0] ?? entry.mood, moods);
  if (next.length <= 1) {
    const { moods: _dropped, ...rest } = entry;
    return { ...rest, mood: next[0] } as T;
  }
  return { ...entry, mood: next[0], moods: next };
}

/** Toggle one emotion. The last remaining emotion stays selected. */
export function toggleEntryMood<T extends { mood: Mood; moods?: Mood[]; moodSource: "auto" | "user" }>(
  entry: T,
  tapped: Mood,
): T {
  const current = entryMoods(entry);
  const selected = current.includes(tapped);
  let next: Mood[];
  if (selected) {
    next = current.filter((mood) => mood !== tapped);
    if (next.length === 0) next = [tapped];
  } else {
    next = [...current, tapped];
  }
  return { ...withMoods(entry, next), moodSource: "user" };
}

const RULES: Array<{ mood: Mood; weight: number; pattern: RegExp }> = [
  { mood: "Overwhelmed", weight: 6, pattern: /overwhelm|everything landed|where to start|too much on the list/ },
  { mood: "Anxious", weight: 6, pattern: /anxious|anxiety|what ifs|chest is tight|chest feels tight|mind racing|3am|3 am|afraid|scared|terrified|\bexams?\b|\btests?\b|\bstudying\b|\bstudies\b|\bstudy\b|drive test|driving test|\binterviews?\b|need to pass|\burgently\b|learner driver|performance anxiety/ },
  { mood: "Anxious", weight: 5, pattern: /fraud|impostor|imposter/ },
  { mood: "Frustrated", weight: 6, pattern: /frustrat|snapped|furious|so angry|\brage\b|temper|procrastinat|putting off|\bput off\b/ },
  { mood: "Grateful", weight: 6, pattern: /grateful|gratitude|thankful/ },
  { mood: "Hopeful", weight: 6, pattern: /hopeful|a small hope/ },
  { mood: "Energised", weight: 6, pattern: /\benergy\b|energised|energized|went for a run/ },
  { mood: "Peaceful", weight: 6, pattern: /peaceful|at dusk|at peace|nothing is wrong/ },
  { mood: "Sad", weight: 5, pattern: /funeral|\bgrief\b|passed away|\bmiss\b|feels empty|empty chair/ },
  { mood: "Stressed", weight: 5, pattern: /stayed late|\bmanager\b|\bboss\b|deadlines?|shoulders|\bstressed\b|invoice/ },
  { mood: "Calm", weight: 5, pattern: /\bcalm\b|slow start/ },
];

const PRIORITY: Mood[] = [
  "Overwhelmed",
  "Anxious",
  "Frustrated",
  "Sad",
  "Stressed",
  "Grateful",
  "Hopeful",
  "Energised",
  "Peaceful",
  "Calm",
];

export function detectMood(text: string): Mood {
  const norm = normalize(text);
  const scores = new Map<Mood, number>(MOODS.map((mood) => [mood, 0]));
  for (const rule of RULES) {
    if (rule.pattern.test(norm)) {
      scores.set(rule.mood, (scores.get(rule.mood) ?? 0) + rule.weight);
    }
  }
  let best: Mood = "Calm";
  let bestScore = 0;
  for (const mood of PRIORITY) {
    const score = scores.get(mood) ?? 0;
    if (score > bestScore) {
      best = mood;
      bestScore = score;
    }
  }
  return bestScore > 0 ? best : "Calm";
}
