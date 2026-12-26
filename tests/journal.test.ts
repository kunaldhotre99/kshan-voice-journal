import { describe, expect, it } from "vitest";
import { entryMoods, moodLabel, normalizeMoodList, toggleEntryMood } from "@/lib/mood";
import { flattenMoment, momentNeedsExpand, nextPreviewOpen } from "@/lib/preview";
import { canonicalEntry, entryFromRow, entryToRow, packWidgetCluster, syncPlan } from "@/lib/journalSync";
import {
  ANONYMOUS_ENTRIES_KEY,
  deleteEntriesFromStore,
  forgetAccountCache,
  pendingDeletesKey,
  readEntryList,
  readIdList,
  removeEntriesByIds,
  writePendingDeletes,
  type EntryStore,
} from "@/lib/storage";
import { topMoods, weeklyInsight } from "@/lib/trends";
import type { Entry } from "@/lib/types";

const USER = "11111111-1111-4111-8111-111111111111";

function entry(id: string, overrides: Partial<Entry> = {}): Entry {
  return {
    id,
    createdAt: "2026-12-01T10:00:00.000Z",
    text: "The evening walk was quiet and good.",
    source: "text",
    mood: "Grateful",
    moodSource: "auto",
    verseId: "2.47",
    explanation: "A short note for the walk.",
    takeaway: "Keep the walk.",
    themes: ["gratitude"],
    reflectionSource: "local",
    widgetCluster: [{ verseId: "2.47", meaning: "You may work.", takeaway: "Keep the walk." }],
    ...overrides,
  };
}

function memoryStore(initial: Record<string, string> = {}): EntryStore & { data: Record<string, string> } {
  const data = { ...initial };
  return {
    data,
    getItem: (key) => data[key] ?? null,
    setItem: (key, value) => {
      data[key] = value;
    },
    removeItem: (key) => {
      delete data[key];
    },
  };
}

describe("moment deletion", () => {
  it("removes one moment or several from a list and from local storage", () => {
    const first = entry("m-1");
    const second = entry("m-2", { createdAt: "2026-12-02T10:00:00.000Z" });
    const third = entry("m-3", { createdAt: "2026-12-03T10:00:00.000Z" });
    expect(removeEntriesByIds([first, second, third], ["m-2"]).map((item) => item.id)).toEqual(["m-1", "m-3"]);
    expect(removeEntriesByIds([first, second, third], ["m-1", "m-3"]).map((item) => item.id)).toEqual(["m-2"]);

    const store = memoryStore({
      [ANONYMOUS_ENTRIES_KEY]: JSON.stringify([first, second, third]),
    });
    expect(deleteEntriesFromStore(store, ANONYMOUS_ENTRIES_KEY, ["m-2"]).map((item) => item.id)).toEqual(["m-1", "m-3"]);
    expect(readEntryList(store.getItem(ANONYMOUS_ENTRIES_KEY)).map((item) => item.id)).toEqual(["m-1", "m-3"]);
    expect(deleteEntriesFromStore(store, ANONYMOUS_ENTRIES_KEY, ["m-1", "m-3"])).toEqual([]);
  });

  it("plans a cloud delete for one id or a batch, and keeps pending delete ids", () => {
    const first = entry("m-1");
    const second = entry("m-2");
    const third = entry("m-3");
    expect(syncPlan([first, second, third], [first, third]).removeIds).toEqual(["m-2"]);
    expect(syncPlan([first, second, third], [third]).removeIds.sort()).toEqual(["m-1", "m-2"]);
    expect(syncPlan([first, second], []).clearAll).toBe(true);

    const store = memoryStore();
    writePendingDeletes(store, USER, ["m-2", "m-2", " m-1 "]);
    expect(readIdList(store.getItem(pendingDeletesKey(USER)))).toEqual(["m-2", "m-1"]);
    const removed: string[] = [];
    forgetAccountCache({ removeItem: (key) => removed.push(key) }, USER);
    expect(removed).toContain(pendingDeletesKey(USER));
  });
});

describe("multi emotion moods", () => {
  it("keeps a single mood entry compatible and normalizes extra emotions", () => {
    expect(normalizeMoodList("Grateful")).toEqual(["Grateful"]);
    expect(normalizeMoodList("Grateful", ["Calm", "Grateful", "Nope", "Anxious"])).toEqual(["Grateful", "Calm", "Anxious"]);
    expect(entryMoods(entry("m-1"))).toEqual(["Grateful"]);
    expect(moodLabel(entry("m-1", { moods: ["Grateful", "Calm"] }))).toBe("Grateful, Calm");
    expect(canonicalEntry(entry("m-tr", { verseTranslation: "कर्म पर अधिकार है, फल पर नहीं।" }))?.verseTranslation).toBe(
      "कर्म पर अधिकार है, फल पर नहीं।",
    );

    const loaded = readEntryList(JSON.stringify([entry("old")]));
    expect(loaded[0]?.mood).toBe("Grateful");
    expect(loaded[0]?.moods).toBeUndefined();

    const toggled = toggleEntryMood(entry("m-1"), "Calm");
    expect(toggled.mood).toBe("Grateful");
    expect(toggled.moods).toEqual(["Grateful", "Calm"]);
    expect(toggled.moodSource).toBe("user");
    expect(toggleEntryMood(toggled, "Calm").moods).toBeUndefined();
    expect(toggleEntryMood(entry("m-1"), "Grateful").mood).toBe("Grateful");
  });

  it("stores extra moods on the existing widget cluster payload and reads them back", () => {
    const saved = entry("m-1");
    const row = entryToRow(saved, USER);
    expect(row.mood).toBe("Grateful");
    expect(row).not.toHaveProperty("moods");
    expect(entryFromRow(row, USER)).toEqual(saved);

    const multi = entry("m-2", { mood: "Anxious", moods: ["Anxious", "Stressed"], moodSource: "user" });
    const packed = packWidgetCluster(multi);
    expect(packed[0]?.moods).toEqual(["Anxious", "Stressed"]);
    const multiRow = entryToRow(multi, USER);
    expect(multiRow.mood).toBe("Anxious");
    expect(entryFromRow(multiRow, USER)?.moods).toEqual(["Anxious", "Stressed"]);
    expect(canonicalEntry(multi)?.moods).toEqual(["Anxious", "Stressed"]);
    expect(entryFromRow({ ...multiRow, moods: ["Anxious", "Hopeful"] }, USER)?.moods).toEqual(["Anxious", "Hopeful"]);
  });

  it("counts every selected emotion in mood trends", () => {
    const now = new Date(2026, 11, 12, 15, 0, 0);
    const mixed = entry("m-1", {
      createdAt: now.toISOString(),
      mood: "Anxious",
      moods: ["Anxious", "Stressed"],
    });
    const single = entry("m-2", { createdAt: now.toISOString(), mood: "Calm" });
    expect(topMoods([mixed, single])).toEqual([
      { mood: "Anxious", count: 1 },
      { mood: "Calm", count: 1 },
      { mood: "Stressed", count: 1 },
    ]);
    expect(weeklyInsight([mixed], now, 7)).toMatch(/anxious and stressed/i);
    expect(weeklyInsight([mixed], now, 7)).not.toMatch(/[—–]/);
  });
});

describe("collapsible moment preview", () => {
  it("flattens a moment to one line and toggles the open state", () => {
    expect(flattenMoment("  A quiet walk.\nThen tea.  ")).toBe("A quiet walk. Then tea.");
    expect(momentNeedsExpand("Short moment.")).toBe(false);
    expect(momentNeedsExpand("A longer moment that keeps going past the compact preview line on a phone screen.")).toBe(true);
    expect(nextPreviewOpen(false)).toBe(true);
    expect(nextPreviewOpen(true)).toBe(false);
  });
});
