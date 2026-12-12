import { describe, expect, it } from "vitest";
import { createLocalEntry } from "@/lib/entries";
import { matchVerse } from "@/lib/match";
import { composeReflection } from "@/lib/reflect";
import { SAMPLE_MINUTES } from "@/lib/samples";
import { sharePlainText } from "@/lib/share";
import { getShloka } from "@/lib/shlokas";

describe("personal reflection", () => {
  it("quotes the minute and stays with the matched verse", () => {
    for (const sample of SAMPLE_MINUTES) {
      const verse = matchVerse(sample.text).verse;
      const reflection = composeReflection(sample.text, verse);
      const token = sample.text.split(/\s+/).find((word) => word.length >= 5)?.replace(/[^a-z]/gi, "");
      expect(reflection.explanation.toLowerCase()).toContain((token ?? "minute").toLowerCase());
      expect(reflection.explanation).toContain(verse.id);
      expect(reflection.explanation).not.toMatch(/[\u0900-\u097F]/);
      expect(reflection.takeaway).not.toMatch(/[\r\n]/);
      expect(reflection.takeaway.length).toBeLessThanOrEqual(140);
      expect(reflection.takeaway.length).toBeGreaterThan(12);
    }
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
});
