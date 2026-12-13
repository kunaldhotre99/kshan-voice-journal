import { describe, expect, it } from "vitest";
import { chooseAlternate, createLocalEntry, recentVerseIds } from "@/lib/entries";
import { composeReflection } from "@/lib/reflect";
import { getShloka } from "@/lib/shlokas";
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

  it("keeps a driving test off the same verse for consecutive days", () => {
    const seen: string[] = [];
    for (let day = 0; day < 5; day += 1) {
      const neighbourhood = matchNeighbourhood(DRIVING_TEST, { recentVerseIds: seen });
      expect(neighbourhood.primary.kind).toBe("guidance");
      expect(seen).not.toContain(neighbourhood.primary.id);
      expect(neighbourhood.cluster.every((verse) => !seen.includes(verse.id))).toBe(true);
      const candidates = selectCandidates(DRIVING_TEST, { recentVerseIds: seen }).map((verse) => verse.id);
      for (const id of seen) expect(candidates).not.toContain(id);
      seen.push(neighbourhood.primary.id);
    }
    expect(new Set(seen).size).toBe(5);
    expect(seen[0]).toBe("2.47");
    expect(matchVerse(DRIVING_TEST, { recentVerseIds: ["2.47"] }).verse.id).not.toBe("2.47");
    expect(selectCandidates(DRIVING_TEST, { recentVerseIds: ["2.47"] }).some((verse) => verse.id === "2.47")).toBe(false);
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
      recentVerseIds: recentVerseIds([older], now),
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
