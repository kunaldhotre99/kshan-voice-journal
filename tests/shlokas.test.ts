import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { searchShlokas } from "@/lib/browse";
import { CANON_COUNTS, getShloka, SHLOKAS } from "@/lib/shlokas";
import { matchVerse } from "@/lib/match";

const UVACA_LINE = /(?:धृतराष्ट्र उवाच|सञ्जय उवाच|अर्जुन उवाच|श्रीभगवानुवाच)/;

describe("the 700-verse library", () => {
  it("matches the Bhagavad Gita canon verse by verse", () => {
    expect(CANON_COUNTS.reduce((sum, count) => sum + count, 0)).toBe(700);
    expect(SHLOKAS).toHaveLength(700);
    CANON_COUNTS.forEach((count, index) => {
      const chapter = index + 1;
      const rows = SHLOKAS.filter((verse) => verse.chapter === chapter);
      expect(rows).toHaveLength(count);
      expect(rows[0]?.verse).toBe(1);
      expect(rows[rows.length - 1]?.verse).toBe(count);
    });
    const blob = SHLOKAS.map((verse) => verse.devanagari).join("\n");
    const hash = createHash("sha256").update(blob).digest("hex");
    expect(hash).toMatch(/^[a-f0-9]{64}$/);
    expect(hash).toBe("a104d2d732a73352ab2fe38aeb9db4e344f09b87a747b3338a8b470ed83bfdc5");
  });

  it("keeps every record complete, and separates guidance from narrative", () => {
    const ids = new Set<string>();
    let guidance = 0;
    for (const verse of SHLOKAS) {
      expect(ids.has(verse.id)).toBe(false);
      ids.add(verse.id);
      expect(verse.id).toBe(`${verse.chapter}.${verse.verse}`);
      expect(verse.devanagari.endsWith("॥")).toBe(true);
      expect(verse.devanagari).not.toMatch(UVACA_LINE);
      expect(verse.devanagari.includes("(")).toBe(false);
      expect(verse.transliteration.length).toBeGreaterThan(10);
      expect(verse.reading.length).toBeGreaterThan(10);
      expect(verse.translation.length).toBeGreaterThan(20);
      expect(verse.translation.toLowerCase()).not.toMatch(/\bthy\b/);
      expect(verse.themes.length).toBeGreaterThan(0);
      expect(verse.takeaway.length).toBeGreaterThan(8);
      expect(["guidance", "narrative"]).toContain(verse.kind);
      if (verse.kind === "guidance") guidance += 1;
      if (verse.chapter === 1) expect(verse.kind).toBe("narrative");
      const cited = verse.bridge.match(/\d+\.\d+/g) ?? [];
      expect(cited).toEqual([verse.id]);
    }
    expect(getShloka("1.1")?.speaker).toBe("Dhritarashtra");
    expect(getShloka("1.1")?.kind).toBe("narrative");
    expect(getShloka("18.78")?.speaker).toBe("Sanjaya");
    expect(getShloka("18.78")?.kind).toBe("guidance");
    expect(getShloka("11.32")?.kind).toBe("guidance");
    expect(getShloka("11.5")?.kind).toBe("narrative");
    expect(guidance).toBeGreaterThan(500);
    expect(SHLOKAS.length - guidance).toBeGreaterThan(100);
  });

  it("anchors famous verses to the standard reading", () => {
    const gita = (id: string) => {
      const verse = getShloka(id);
      expect(verse).toBeTruthy();
      return verse!;
    };
    expect(gita("2.47").devanagari.replace(/\s/g, "")).toContain("कर्मण्येवाधिकारस्ते");
    expect(gita("2.47").reading).toContain("karmaṇy-evādhikāras te");
    expect(gita("2.47").kind).toBe("guidance");
    expect(gita("6.26").devanagari).toContain("निश्चरति");
    expect(gita("6.26").devanagari).not.toContain("निश्चलति");
    expect(gita("6.26").reading).toContain("niścarati");
    expect(gita("18.66").devanagari).toContain("मोक्षयिष्यामि");
    expect(gita("18.66").reading).toContain("mā śucaḥ");
    expect(gita("13.1").devanagari).toContain("इदं शरीरं");
    expect(gita("13.34").devanagari).toContain("क्षेत्रक्षेत्रज्ञयोरेवमन्तरं");
    expect(getShloka("13.35")).toBeUndefined();
    expect(gita("2.64").devanagari).toContain("रागद्वेषविमुक्तैस्तु");
    expect(gita("3.8").devanagari).toContain("प्रसिध्येदकर्मणः");
    expect(gita("3.8").devanagari).not.toContain("प्रसिद्ध्येद");
    expect(gita("2.11").devanagari.startsWith("अशोच्यान")).toBe(true);
  });

  it("searches the whole text and never matches a narrative verse to a minute", () => {
    expect(searchShlokas({ text: "कर्मण्येवाधिकारस्ते" }).map((verse) => verse.id)).toContain("2.47");
    expect(searchShlokas({ chapter: 12, kind: "guidance" }).every((verse) => verse.chapter === 12)).toBe(true);
    expect(searchShlokas({ chapter: 1 })).toHaveLength(47);
    const battlefield = matchVerse("The armies are arrayed on the field and the conches are blowing.");
    expect(battlefield.verse.kind).toBe("guidance");
    expect(battlefield.verse.chapter).not.toBe(1);
  });
});
