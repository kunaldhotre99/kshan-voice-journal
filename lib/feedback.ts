export const HELPFUL_OPTIONS = [
  "60-sec check-in",
  "The matched shloka",
  "Personal reflection",
  "Alternate verses",
  "Mood trends",
] as const;

export const DAILY_OPTIONS = [
  "Home-screen widget",
  "Daily reminder",
  "Audio verse recitation",
  "More verse variety",
  "Already would",
] as const;

export const PAY_OPTIONS = ["Yes", "Maybe", "Free only"] as const;

export const FEEDBACK_NOTE_MAX = 140;

export type HelpfulOption = (typeof HELPFUL_OPTIONS)[number];
export type DailyOption = (typeof DAILY_OPTIONS)[number];
export type PayOption = (typeof PAY_OPTIONS)[number];

export type BetaFeedbackProperties = {
  helpful?: HelpfulOption[];
  daily?: DailyOption[];
  would_pay?: PayOption;
  note?: string;
};

export type BetaFeedbackResult =
  | { ok: true; properties: BetaFeedbackProperties }
  | { ok: false; reason: "empty" | "invalid" };

function asList<T extends string>(value: unknown, allowed: readonly T[]): T[] | null {
  if (value == null) return [];
  if (!Array.isArray(value)) return null;
  const picked = new Set<T>();
  for (const item of value) {
    if (typeof item !== "string" || !allowed.includes(item as T)) return null;
    picked.add(item as T);
  }
  return allowed.filter((item) => picked.has(item));
}

function asPay(value: unknown): PayOption | null | undefined {
  if (value == null || value === "") return undefined;
  if (typeof value !== "string" || !PAY_OPTIONS.includes(value as PayOption)) return null;
  return value as PayOption;
}

/** One optional line. A paragraph, or anything over the cap, is rejected. */
export function cleanFeedbackNote(value: unknown): string | null | undefined {
  if (value == null || value === "") return undefined;
  if (typeof value !== "string") return null;
  const note = value.trim();
  if (!note) return undefined;
  if (note.length > FEEDBACK_NOTE_MAX) return null;
  if (/[\r\n]/.test(note)) return null;
  return note;
}

export function parseBetaFeedback(input: {
  helpful?: unknown;
  daily?: unknown;
  would_pay?: unknown;
  note?: unknown;
}): BetaFeedbackResult {
  const helpful = asList(input.helpful, HELPFUL_OPTIONS);
  const daily = asList(input.daily, DAILY_OPTIONS);
  const wouldPay = asPay(input.would_pay);
  const note = cleanFeedbackNote(input.note);
  if (helpful === null || daily === null || wouldPay === null || note === null) {
    return { ok: false, reason: "invalid" };
  }
  const properties: BetaFeedbackProperties = {};
  if (helpful.length > 0) properties.helpful = helpful;
  if (daily.length > 0) properties.daily = daily;
  if (wouldPay) properties.would_pay = wouldPay;
  if (note) properties.note = note;
  if (Object.keys(properties).length === 0) return { ok: false, reason: "empty" };
  return { ok: true, properties };
}
