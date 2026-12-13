import { describe, expect, it } from "vitest";
import { chooseAlternate, createLocalEntry, recentHeroes } from "@/lib/entries";
import { composeReflection } from "@/lib/reflect";
import { getShloka, GUIDANCE } from "@/lib/shlokas";
import { matchNeighbourhood, matchVerse, recencyPenalty, selectCandidates } from "@/lib/match";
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

  it("rotates a back-to-back hero and lets a stronger verse return inside 14 days", () => {
    expect(recencyPenalty(0)).toBeCloseTo(0.28);
    expect(recencyPenalty(1)).toBeCloseTo(0.26);
    expect(recencyPenalty(3)).toBeCloseTo(0.22);
    expect(recencyPenalty(4)).toBeCloseTo(0.12);
    expect(recencyPenalty(14)).toBe(0);
    expect(recencyPenalty(30)).toBe(0);

    const first = matchNeighbourhood(DRIVING_TEST);
    expect(first.primary.id).toBe("2.47");
    const again = matchNeighbourhood(DRIVING_TEST, { recent: [{ verseId: "2.47", daysAgo: 0 }] });
    expect(again.primary.id).not.toBe("2.47");
    expect(again.primary.kind).toBe("guidance");
    const yesterday = matchVerse(DRIVING_TEST, { recent: [{ verseId: "2.47", daysAgo: 1 }] });
    expect(yesterday.verse.id).not.toBe("2.47");

    const tenDays = matchNeighbourhood(DRIVING_TEST, { recent: [{ verseId: "2.47", daysAgo: 10 }] });
    expect(tenDays.primary.id).toBe("2.47");
    const twelveDays = matchVerse(DRIVING_TEST, { recent: [{ verseId: "2.47", daysAgo: 12 }] });
    expect(twelveDays.verse.id).toBe("2.47");
    expect(selectCandidates(DRIVING_TEST, { recent: [{ verseId: "2.47", daysAgo: 12 }] }).some((verse) => verse.id === "2.47")).toBe(true);
    expect(matchVerse(DRIVING_TEST, { recent: [{ verseId: "2.47", daysAgo: 30 }] }).verse.id).toBe("2.47");

    const close = GUIDANCE.map((verse) => ({
      verse,
      score: verse.id === "2.47" ? 0.8 : verse.id === "3.8" ? 0.74 : 0.2,
      hits: [] as string[],
    }));
    expect(matchVerse("the same minute", { ranked: close, recent: [{ verseId: "2.47", daysAgo: 0 }] }).verse.id).toBe("3.8");
    expect(matchVerse("the same minute", { ranked: close, recent: [{ verseId: "2.47", daysAgo: 12 }] }).verse.id).toBe("2.47");

    const dominant = GUIDANCE.map((verse) => ({
      verse,
      score: verse.id === "2.47" ? 0.91 : verse.id === "3.8" ? 0.55 : 0.2,
      hits: [] as string[],
    }));
    expect(matchVerse("a much closer minute", { ranked: dominant, recent: [{ verseId: "2.47", daysAgo: 1 }] }).verse.id).toBe("2.47");
    expect(matchNeighbourhood("a much closer minute", { ranked: dominant, recent: [{ verseId: "2.47", daysAgo: 7 }] }).alternates.map((verse) => verse.id)).toContain("3.8");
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
    expect(entry.verseId).not.toBe(older.verseId);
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
