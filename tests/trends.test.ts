import { describe, expect, it } from "vitest";
import { buildSampleHistory } from "@/lib/entries";
import { dailySeries, entriesInRange, topMoods, topThemes, weeklyInsight } from "@/lib/trends";
import type { Entry, Mood } from "@/lib/types";

const now = new Date(2026, 11, 12, 15, 0, 0);

function entry(daysAgo: number, mood: Mood, themes: Entry["themes"] = ["work"]): Entry {
  const created = new Date(now);
  created.setDate(created.getDate() - daysAgo);
  created.setHours(10, 0, 0, 0);
  return {
    id: `t-${daysAgo}-${mood}`,
    createdAt: created.toISOString(),
    text: mood,
    source: "text",
    mood,
    moodSource: "auto",
    verseId: "2.47",
    explanation: "A reflection long enough to stand in for the real composer output in this chart test.",
    takeaway: "A short line for the day.",
    themes,
    reflectionSource: "local",
  };
}

describe("mood trends", () => {
  it("windows 7 and 30 days on calendar boundaries", () => {
    const entries = [entry(0, "Calm"), entry(6, "Anxious"), entry(7, "Sad"), entry(20, "Grateful")];
    expect(entriesInRange(entries, now, 7).map((item) => item.mood).sort()).toEqual(["Anxious", "Calm"]);
    expect(entriesInRange(entries, now, 30)).toHaveLength(4);
    expect(dailySeries(entries, now, 7)).toHaveLength(7);
    expect(dailySeries(entries, now, 30)).toHaveLength(30);
    expect(dailySeries(entries, now, 7).at(-1)?.mood).toBe("Calm");
  });

  it("uses the latest mood of a day and counts every entry in the totals", () => {
    const morning = entry(0, "Anxious");
    const evening = { ...entry(0, "Calm"), id: "later", createdAt: new Date(now.getTime() - 60_000).toISOString() };
    const series = dailySeries([morning, evening], now, 7);
    expect(series.at(-1)?.mood).toBe("Calm");
    expect(series.at(-1)?.count).toBe(2);
    expect(topMoods([morning, evening]).map((row) => row.mood).sort()).toEqual(["Anxious", "Calm"]);
  });

  it("writes a weekly insight from the dominant mood and the direction of the week", () => {
    expect(weeklyInsight([], now, 7)).toMatch(/still open/i);
    expect(weeklyInsight([], now, 7)).not.toMatch(/[—–]/);
    expect(weeklyInsight([entry(0, "Hopeful")], now, 7)).not.toMatch(/[—–]/);
    expect(weeklyInsight([entry(0, "Hopeful")], now, 7)).toMatch(/hopeful/i);

    const heavierThenLighter = [entry(6, "Anxious"), entry(5, "Anxious"), entry(1, "Calm"), entry(0, "Peaceful")];
    const insight = weeklyInsight(heavierThenLighter, now, 7);
    expect(insight).toMatch(/Anxious/);
    expect(insight).toMatch(/lighter/);

    const themes = topThemes([
      entry(0, "Calm", ["gratitude", "peace"]),
      entry(1, "Grateful", ["gratitude"]),
    ]);
    expect(themes[0].theme).toBe("gratitude");
  });

  it("turns the 14-day sample into a varied, fully verified history", () => {
    const history = buildSampleHistory(now);
    expect(history).toHaveLength(14);
    const moods = new Set(history.map((item) => item.mood));
    const verses = new Set(history.map((item) => item.verseId));
    expect(moods.size).toBeGreaterThanOrEqual(6);
    expect(verses.size).toBeGreaterThanOrEqual(6);
    for (const item of history) {
      expect(item.verseId).toMatch(/^\d+\.\d+$/);
      expect(item.explanation.length).toBeGreaterThan(80);
      expect(item.takeaway.length).toBeLessThanOrEqual(140);
      expect(item.reflectionSource).toBe("local");
    }
    expect(weeklyInsight(history, now, 7).length).toBeGreaterThan(40);
  });
});
