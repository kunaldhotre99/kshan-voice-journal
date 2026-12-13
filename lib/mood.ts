import type { Mood } from "./types";
import { MOODS } from "./types";
import { normalize } from "./normalize";

export function parseMood(value: unknown): Mood | null {
  if (typeof value !== "string") return null;
  const found = MOODS.find((mood) => mood.toLowerCase() === value.trim().toLowerCase());
  return found ?? null;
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
