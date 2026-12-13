import { describe, expect, it } from "vitest";
import { createLocalEntry } from "@/lib/entries";
import { isVerbatimDump } from "@/lib/guard";
import { matchVerse, selectCandidates } from "@/lib/match";
import { composeReflection, describeSituation, humanizeDashes, reflectionSourceLine } from "@/lib/reflect";
import { SAMPLE_MINUTES } from "@/lib/samples";
import { sharePlainText } from "@/lib/share";
import { containsVerbatimPassage } from "@/lib/guard";
import { getShloka, GUIDANCE } from "@/lib/shlokas";

const DRIVING_TEST =
  "I am a beginner learner driver and i have an exam tomorrow. The drive test in vicroads. I urgently need to get the driving licence as its a requirement for my rmo role when i move to tas in 3 weeks so need to pass...";

describe("personal reflection", () => {
  it("names the minute without pasting it, and stays with the matched verse", () => {
    for (const sample of SAMPLE_MINUTES) {
      const verse = matchVerse(sample.text).verse;
      const reflection = composeReflection(sample.text, verse);
      const token = sample.text.split(/\s+/).find((word) => word.length >= 5)?.replace(/[^a-z]/gi, "");
      expect(reflection.explanation.toLowerCase()).toContain((token ?? "minute").toLowerCase());
      expect(reflection.explanation).toContain(verse.id);
      expect(reflection.explanation).not.toMatch(/[\u0900-\u097F]/);
      expect(reflection.explanation).not.toMatch(/This minute was specific/i);
      expect(reflection.explanation).not.toContain(sample.text.slice(0, 48));
      expect(isVerbatimDump(reflection.explanation, sample.text)).toBe(false);
      expect(isVerbatimDump(reflection.takeaway, sample.text)).toBe(false);
      expect(reflection.takeaway).not.toMatch(/[\r\n]/);
      expect(reflection.explanation).not.toMatch(/[—–]/);
      expect(reflection.takeaway).not.toMatch(/[—–]/);
      expect(reflection.takeaway.length).toBeLessThanOrEqual(140);
      expect(reflection.takeaway.length).toBeGreaterThan(12);
    }
  });

  it("writes Kunal's driving test without quoting the raw minute", () => {
    const verse = matchVerse(DRIVING_TEST).verse;
    const reflection = composeReflection(DRIVING_TEST, verse);
    const entry = createLocalEntry({ text: DRIVING_TEST, source: "text", id: "driving-test" });
    expect(verse.id).toBe("2.47");
    expect(entry.verseId).toBe("2.47");
    expect(entry.mood).toBe("Anxious");
    expect(entry.reflectionSource).toBe("local");
    expect(reflection.explanation).toContain("2.47");
    expect(reflection.explanation.toLowerCase()).toMatch(/driving/);
    expect(reflection.explanation.toLowerCase()).toMatch(/licen[cs]e/);
    expect(reflection.explanation).not.toMatch(/This minute was specific/i);
    expect(reflection.explanation.toLowerCase()).not.toContain("beginner learner driver and i have an exam tomorrow");
    expect(reflection.takeaway.toLowerCase()).not.toContain("beginner learner");
    expect(reflection.takeaway.toLowerCase()).toContain("driving test");
    expect(isVerbatimDump(reflection.explanation, DRIVING_TEST)).toBe(false);
    expect(selectCandidates(DRIVING_TEST).map((item) => item.id)).toEqual(
      expect.arrayContaining(["2.47", "2.48", "6.5"]),
    );
    expect(reflectionSourceLine("local")).toMatch(/kept on this phone/);
    expect(reflectionSourceLine("model")).toBe("A verse from the Gita, written for this moment.");
    expect(reflectionSourceLine("model", "openai-embeddings")).toBe(
      "A verse from the Gita, written for this moment.",
    );
    expect(reflection.explanation).not.toMatch(/[—–]/);
    expect(reflection.takeaway).not.toMatch(/[—–]/);
  });

  it("names the review in the work-day takeaway", () => {
    const sample = SAMPLE_MINUTES.find((item) => item.id === "work")!;
    const entry = createLocalEntry({ text: sample.text, source: "sample", id: "work-day" });
    expect(entry.verseId).toBe("2.47");
    expect(entry.takeaway.toLowerCase()).toContain("review");
    expect(entry.explanation.toLowerCase()).toContain("manager");
    const verse = getShloka("2.47")!;
    const card = sharePlainText(verse, entry.takeaway);
    expect(card).toContain("कर्मण्येवाधिकारस्ते");
    expect(card).toContain("2.47");
    expect(card).toContain(entry.takeaway);
    expect(card).not.toContain("निश्चरति");
  });

  it("writes three offline notes without pasting a translation or the same opening", () => {
    const entry = createLocalEntry({ text: DRIVING_TEST, source: "text", id: "alts" });
    expect(entry.alternates).toHaveLength(2);
    const notes = [entry.explanation, ...(entry.alternates ?? []).map((item) => item.explanation)];
    const takeaways = [entry.takeaway, ...(entry.alternates ?? []).map((item) => item.takeaway)];
    expect(new Set(notes.map((note) => note.slice(0, 40))).size).toBe(3);
    expect(new Set(takeaways).size).toBe(3);
    for (const note of [entry, ...(entry.alternates ?? [])]) {
      const verse = getShloka(note.verseId)!;
      expect(containsVerbatimPassage(note.explanation, verse.translation)).toBe(false);
      expect(note.explanation.toLowerCase()).not.toContain("is the line for this minute");
      expect(note.explanation.toLowerCase()).toMatch(/driving/);
    }

    const plain = getShloka("7.16");
    expect(plain?.kind).toBe("guidance");
    expect(plain!.bridge).toContain(plain!.translation);
    for (const slot of [0, 1, 2]) {
      const note = composeReflection(DRIVING_TEST, plain!, slot);
      expect(containsVerbatimPassage(note.explanation, plain!.translation)).toBe(false);
      expect(note.explanation.toLowerCase()).not.toContain("is the line for this minute");
      expect(note.explanation).toContain("7.16");
    }
    const framed = [0, 1, 2].map((slot) => composeReflection(DRIVING_TEST, plain!, slot).explanation.slice(0, 40));
    expect(new Set(framed).size).toBe(3);
    for (const note of [entry.explanation, entry.takeaway, ...(entry.alternates ?? []).flatMap((item) => [item.explanation, item.takeaway]), ...(entry.widgetCluster ?? []).map((item) => item.takeaway)]) {
      expect(note).not.toMatch(/[—–]/);
    }
  });

  it("does not treat a snap as a couple's argument", () => {
    const text = "I snapped at my colleague in the standup and I am still hot about it.";
    const situation = describeSituation(text);
    expect(situation.toLowerCase()).toContain("snapped");
    expect(situation.toLowerCase()).not.toMatch(/couple|wife|husband|partner|the two of you/);
    const reflection = composeReflection(text, matchVerse(text).verse);
    expect(reflection.explanation.toLowerCase()).not.toMatch(/couple|wife|husband|partner|the two of you/);
  });

  it("turns editorial dashes into ordinary punctuation and keeps them out of reflections", () => {
    expect(humanizeDashes("The day moved — and the result can wait.")).toBe("The day moved, and the result can wait.");
    expect(humanizeDashes("A pause — Then the next step.")).toBe("A pause. Then the next step.");
    expect(humanizeDashes("Chapters 2–6 stay with the work.")).toBe("Chapters 2 to 6 stay with the work.");
    expect(humanizeDashes("Too much — food, sleep — are the same.")).toBe("Too much, food, sleep, are the same.");
    expect(humanizeDashes("Already plain.")).toBe("Already plain.");
    expect(humanizeDashes("A 60-second minute stays hyphenated.")).toBe("A 60-second minute stays hyphenated.");

    const minute = "The review with my manager is tomorrow and I am anxious about the result.";
    for (const verse of GUIDANCE) {
      for (const slot of [0, 1, 2]) {
        const note = composeReflection(minute, verse, slot);
        expect(note.explanation).not.toMatch(/[—–]/);
        expect(note.takeaway).not.toMatch(/[—–]/);
      }
    }
  });
});
