import { copyFor, fillCopy, localeFor, moodCopy, themeCopy } from "./i18n";
import type { PreferredLanguage } from "./language";
import { entryMoods } from "./mood";
import type { Entry, Mood, Theme } from "./types";
import { MOOD_VALENCE } from "./types";

export function startOfDay(date: Date): Date {
  const copy = new Date(date);
  copy.setHours(0, 0, 0, 0);
  return copy;
}

export function dayKey(date: Date): string {
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

export function entriesInRange(entries: Entry[], now: Date, days: number): Entry[] {
  const start = startOfDay(now).getTime() - (days - 1) * 86_400_000;
  const end = startOfDay(now).getTime() + 86_400_000;
  return entries.filter((entry) => {
    const time = new Date(entry.createdAt).getTime();
    return time >= start && time < end;
  });
}

export type DayPoint = {
  key: string;
  label: string;
  mood: Mood | null;
  count: number;
};

export function dailySeries(entries: Entry[], now: Date, days: number, language: PreferredLanguage = "en"): DayPoint[] {
  const points: DayPoint[] = [];
  const locale = localeFor(language);
  for (let ago = days - 1; ago >= 0; ago -= 1) {
    const date = startOfDay(now);
    date.setDate(date.getDate() - ago);
    const key = dayKey(date);
    const onDay = entries
      .filter((entry) => dayKey(new Date(entry.createdAt)) === key)
      .sort((a, b) => a.createdAt.localeCompare(b.createdAt));
    points.push({
      key,
      label: days <= 7 ? date.toLocaleDateString(locale, { weekday: "short" }) : String(date.getDate()),
      mood: onDay.length ? onDay[onDay.length - 1].mood : null,
      count: onDay.length,
    });
  }
  return points;
}

export function topMoods(entries: Entry[]): Array<{ mood: Mood; count: number }> {
  const counts = new Map<Mood, number>();
  for (const entry of entries) {
    for (const mood of entryMoods(entry)) counts.set(mood, (counts.get(mood) ?? 0) + 1);
  }
  return [...counts.entries()]
    .map(([mood, count]) => ({ mood, count }))
    .sort((a, b) => b.count - a.count || a.mood.localeCompare(b.mood));
}

export function topThemes(
  entries: Entry[],
  language: PreferredLanguage = "en",
): Array<{ theme: Theme; label: string; count: number }> {
  const counts = new Map<Theme, number>();
  for (const entry of entries) {
    for (const theme of entry.themes) counts.set(theme, (counts.get(theme) ?? 0) + 1);
  }
  return [...counts.entries()]
    .map(([theme, count]) => ({ theme, label: themeCopy(language, theme), count }))
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label));
}

function valenceShift(entries: Entry[], now: Date, days: number): "lighter" | "heavier" | "steady" {
  const lived = dailySeries(entries, now, days).filter((point) => point.mood);
  if (lived.length < 4) return "steady";
  const mid = Math.floor(lived.length / 2);
  const average = (slice: DayPoint[]) =>
    slice.reduce((sum, point) => sum + MOOD_VALENCE[point.mood as Mood], 0) / slice.length;
  const delta = average(lived.slice(mid)) - average(lived.slice(0, mid));
  if (delta >= 0.6) return "lighter";
  if (delta <= -0.6) return "heavier";
  return "steady";
}

export function weeklyInsight(
  entries: Entry[],
  now: Date,
  days: 7 | 30,
  language: PreferredLanguage = "en",
): string {
  const copy = copyFor(language);
  const ranged = entriesInRange(entries, now, days);
  if (ranged.length === 0) {
    return copy.insightEmpty;
  }
  if (ranged.length === 1) {
    const felt = entryMoods(ranged[0])
      .map((mood) => (language === "en" ? moodCopy(language, mood).toLowerCase() : moodCopy(language, mood)))
      .join(language === "en" ? " and " : ", ");
    return fillCopy(copy.insightOne, { felt });
  }
  const moods = topMoods(ranged);
  const themes = topThemes(ranged, language);
  const top = moods[0]?.mood ?? "Calm";
  const themeBit = themes[0] ? fillCopy(copy.themeMost, { theme: themes[0].label }) : "";
  const shift = valenceShift(ranged, now, days);
  const shiftBit =
    shift === "lighter" ? copy.shiftLighter : shift === "heavier" ? copy.shiftHeavier : copy.shiftSteady;
  const span = days === 7 ? copy.span7 : copy.span30;
  return fillCopy(copy.insightMany, { span, mood: moodCopy(language, top), theme: themeBit, shift: shiftBit });
}
