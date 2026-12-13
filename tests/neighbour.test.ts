import { describe, expect, it } from "vitest";
import { chooseAlternate, createLocalEntry, recentHeroes } from "@/lib/entries";
import { composeReflection } from "@/lib/reflect";
import { getShloka, GUIDANCE } from "@/lib/shlokas";
import { matchNeighbourhood, matchVerse, selectCandidates } from "@/lib/match";
import { widgetPayload } from "@/lib/widgetData";
import type { Entry } from "@/lib/types";

const DRIVING_TEST =
  "I am a beginner learner driver and i have an exam tomorrow. The drive test in vicroads. I urgently need to get the driving licence as its a requirement for my rmo role when i move to tas in 3 weeks so need to pass...";

describe("nearest-neighbour cluster", () => {
  it("returns distinct guidance verses, with two alternates and a widget cluster", () => {
    const neighbourhood = matchNeighbourhood(DRIVING_TEST);
    const ids = [neighbourhood.primary.id, ...neighbourhood.cluster.map((verse) => verse.id)];
    expect(neighbourhood.primary.id).toBe("2.47");
    expect(neighbourhood.primary.kind).toBe("guidance");
    expect(neighbourhood.alternates).toHaveLength(2);
    expect(neighbourhood.cluster.length).toBeGreaterThanOrEqual(5);
    expect(neighbourhood.cluster.length).toBeLessThanOrEqual(6);
    expect(neighbourhood.cluster[0]?.id).toBe(neighbourhood.primary.id);
    expect(new Set(ids).size).toBe(neighbourhood.cluster.length);
    for (const verse of neighbourhood.cluster) expect(verse.kind).toBe("guidance");
    expect(neighbourhood.alternates.every((verse) => verse.id !== neighbourhood.primary.id)).toBe(true);
    const neighbourNote = composeReflection(DRIVING_TEST, getShloka("6.5")!);
    expect(neighbourNote.explanation.toLowerCase()).toMatch(/driving/);
    expect(neighbourNote.explanation.toLowerCase()).not.toContain("fraud");
    const fraudNote = composeReflection(
      "Everyone else seems sure of their work, and I feel like a fraud who will be found out.",
      getShloka("6.5")!,
    );
    expect(fraudNote.explanation.toLowerCase()).toContain("fraud");

    const battlefield = matchNeighbourhood("The armies are arrayed on the field and the conches are blowing.");
    expect(battlefield.primary.kind).toBe("guidance");
    expect(battlefield.primary.chapter).not.toBe(1);
    expect(battlefield.cluster.every((verse) => verse.kind === "guidance")).toBe(true);
  });

  it("keeps a strong match and only nudges an offline tie with the previous verse", () => {
    const first = matchNeighbourhood(DRIVING_TEST);
    expect(first.primary.id).toBe("2.47");
    const again = matchNeighbourhood(DRIVING_TEST, { recent: [{ verseId: "2.47", daysAgo: 0 }] });
    expect(again.primary.id).toBe("2.47");
    expect(again.primary.kind).toBe("guidance");
    expect(selectCandidates(DRIVING_TEST, { recent: [{ verseId: "2.47", daysAgo: 0 }] }).some((verse) => verse.id === "2.47")).toBe(true);

    const close = GUIDANCE.map((verse) => ({
      verse,
      score: verse.id === "2.47" ? 0.8 : verse.id === "3.8" ? 0.74 : 0.2,
      hits: [] as string[],
    }));
    const pure = matchVerse("the same minute", { ranked: close });
    const shown = matchVerse("the same minute", { ranked: close, recent: [{ verseId: "2.47", daysAgo: 0 }] });
    expect(pure.verse.id).toBe("2.47");
    expect(shown.verse.id).toBe("2.47");
    expect(shown.ranked.map((row) => row.score)).toEqual(pure.ranked.map((row) => row.score));

    const tied = GUIDANCE.map((verse) => ({
      verse,
      score: verse.id === "2.47" || verse.id === "6.5" ? 12 : 1,
      hits: [] as string[],
    }));
    expect(matchVerse("a tie", { ranked: tied }).verse.id).toBe("2.47");
    expect(matchVerse("a tie", { ranked: tied, recent: [{ verseId: "2.47", daysAgo: 0 }] }).verse.id).toBe("6.5");
    expect(matchVerse("a tie", { ranked: tied, recent: [{ verseId: "6.5", daysAgo: 1 }, { verseId: "2.47", daysAgo: 3 }] }).verse.id).toBe("2.47");
  });

  it("swaps an alternate into the saved entry and leads the widget with it", () => {
    const now = new Date(2026, 11, 13, 9, 0, 0);
    const yesterday = new Date(now);
    yesterday.setDate(yesterday.getDate() - 1);
    const older = createLocalEntry({
      text: DRIVING_TEST,
      source: "text",
      id: "older",
      createdAt: yesterday.toISOString(),
    });
    const entry = createLocalEntry({
      text: DRIVING_TEST,
      source: "text",
      id: "today",
      createdAt: now.toISOString(),
      recent: recentHeroes([older], now),
    });
    expect(entry.verseId).toBe("2.47");
    expect(entry.verseId).toBe(older.verseId);
    expect(entry.alternates).toHaveLength(2);
    expect(entry.widgetCluster?.length).toBeGreaterThanOrEqual(5);
    expect(entry.widgetCluster?.[0]?.verseId).toBe(entry.verseId);
    const alternate = entry.alternates?.[0];
    expect(alternate).toBeTruthy();
    expect(alternate?.explanation.length).toBeGreaterThan(60);
    expect(alternate?.takeaway.length).toBeGreaterThan(12);
    expect(alternate?.explanation).not.toContain("This minute was specific");

    const chosen = chooseAlternate(entry, alternate!.verseId);
    expect(chosen?.verseId).toBe(alternate?.verseId);
    expect(chosen?.explanation).toBe(alternate?.explanation);
    expect(chosen?.takeaway).toBe(alternate?.takeaway);
    expect(chosen?.widgetCluster?.[0]?.verseId).toBe(alternate?.verseId);
    expect(chosen?.widgetCluster?.[0]?.takeaway).toBe(alternate?.takeaway);
    expect(chosen?.alternates?.map((item) => item.verseId)).toContain(entry.verseId);
    expect(chosen?.alternates).toHaveLength(2);

    const payload = widgetPayload(chosen as Entry);
    expect(payload?.verseId).toBe(alternate?.verseId);
    expect(payload?.cluster[0]?.verseId).toBe(alternate?.verseId);
    expect(payload?.cluster.every((item) => item.citation.startsWith("Bhagavad Gita"))).toBe(true);
    expect(payload?.cluster.length).toBeGreaterThanOrEqual(5);
    expect(payload?.cluster.length).toBeLessThanOrEqual(6);
  });
});
