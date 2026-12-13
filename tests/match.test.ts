import { describe, expect, it } from "vitest";
import { matchVerse, selectCandidates } from "@/lib/match";
import { SAMPLE_MINUTES } from "@/lib/samples";
import { getShloka, GUIDANCE } from "@/lib/shlokas";

const DRIVING_TEST =
  "I am a beginner learner driver and i have an exam tomorrow. The drive test in vicroads. I urgently need to get the driving licence as its a requirement for my rmo role when i move to tas in 3 weeks so need to pass...";

function expectVerse(text: string, id: string) {
  const result = matchVerse(text);
  expect(result.verse.id, JSON.stringify(result.ranked)).toBe(id);
  expect(getShloka(result.verse.id)?.devanagari).toBeTruthy();
}

describe("verse matching", () => {
  it("is deterministic and stays inside the library", () => {
    const text = SAMPLE_MINUTES[0].text;
    expect(matchVerse(text).verse.id).toBe(matchVerse(text).verse.id);
    for (const sample of ["asdf qwerty zzz", "", "   ", "I like mangoes and rain"]) {
      const result = matchVerse(sample);
      expect(getShloka(result.verse.id)).toBeTruthy();
    }
  });

  it("falls back to 2.14 when nothing in the minute is recognisable", () => {
    expect(matchVerse("asdf qwerty zzz").verse.id).toBe("2.14");
    expect(matchVerse("   ").verse.id).toBe("2.14");
  });

  it("matches the four one-tap sample minutes", () => {
    expectVerse(SAMPLE_MINUTES.find((sample) => sample.id === "work")!.text, "2.47");
    expectVerse(SAMPLE_MINUTES.find((sample) => sample.id === "night")!.text, "6.26");
    expectVerse(SAMPLE_MINUTES.find((sample) => sample.id === "snap")!.text, "12.13");
    expectVerse(SAMPLE_MINUTES.find((sample) => sample.id === "walk")!.text, "9.26");
  });

  it("matches a high-stakes driving test to action, not to passing weather", () => {
    const result = matchVerse(DRIVING_TEST);
    expect(result.verse.id).toBe("2.47");
    expect(result.verse.id).not.toBe("2.14");
    expect(result.ranked[0]?.id).toBe("2.47");
    expectVerse("I have a job interview tomorrow and I need to pass. I keep rehearsing the outcome.", "2.47");

    const candidates = selectCandidates(DRIVING_TEST);
    expect(candidates.length).toBeGreaterThanOrEqual(12);
    expect(candidates.length).toBeLessThanOrEqual(15);
    expect(new Set(candidates.map((verse) => verse.id)).size).toBe(candidates.length);
    const themes = new Set(candidates.map((verse) => verse.themes[0]));
    expect(themes.size).toBeGreaterThanOrEqual(4);
    for (const verse of candidates) {
      expect(verse.kind).toBe("guidance");
      expect(getShloka(verse.id)?.kind).toBe("guidance");
      expect(GUIDANCE.some((item) => item.id === verse.id)).toBe(true);
    }
    expect(candidates.map((verse) => verse.id)).toEqual(expect.arrayContaining(["2.47", "2.48", "6.5"]));

    const gratitude = "I feel grateful for my family tonight. There is a quiet contentment in being together, and I love them.";
    const gratitudeCandidates = selectCandidates(gratitude).map((verse) => verse.id);
    expect(gratitudeCandidates).toEqual(expect.arrayContaining(["12.14", "6.19"]));
    expect(matchVerse(gratitude).verse.id).not.toBe("2.71");
    expect(selectCandidates("asdf qwerty zzz").every((verse) => verse.kind === "guidance")).toBe(true);
    expect(selectCandidates("asdf qwerty zzz").length).toBeGreaterThanOrEqual(12);
  });

  it("matches other everyday situations to a single verified verse", () => {
    expectVerse("I was furious and I sent a message I regret. I could feel my judgment leave the room.", "2.63");
    expectVerse("Since the funeral I keep expecting him to walk in, and the missing hits in the middle of ordinary things.", "2.27");
    expectVerse("Everyone else seems sure of their work, and I feel like a fraud who will be found out.", "6.5");
    expectVerse("I have been turning the decision over all week. I need to think it through and then choose, instead of waiting for certainty.", "18.63");
    expectVerse("I'm afraid of the diagnosis and what it will mean for our ordinary days.", "4.10");
    expectVerse("There is too much on the list and I don't know where to start, so I keep doing nothing.", "3.8");
    expectVerse("I keep breaking the habit on day three. I am tired of starting again and calling it discipline.", "6.35");
    expectVerse("I sat with tea by the window and nothing is wrong. I feel peaceful and steady.", "6.19");
    expectVerse("I am stressed about money again. The invoice is late and I do not want to ask.", "9.22");
    expectVerse("I keep comparing my path with my friend's career and wondering if I should just do what they're doing.", "3.35");
  });
});
