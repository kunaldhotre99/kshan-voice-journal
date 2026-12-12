import { createHash } from "node:crypto";
import { describe, expect, it } from "vitest";
import { getShloka, SHLOKAS } from "@/lib/shlokas";

const DEVANAGARI_HASH = "5f791ce85f6238fd92d0add6f0ffb2b1671a4bc00c63d36e491b90fd9226d223";
const UVACA = "\u0941\u0935\u093e\u091a";

describe("verified shloka library", () => {
  it("holds 40 to 60 authentic records and a stable Devanagari hash", () => {
    expect(SHLOKAS.length).toBeGreaterThanOrEqual(40);
    expect(SHLOKAS.length).toBeLessThanOrEqual(60);
    const blob = SHLOKAS.map((verse) => verse.devanagari).join("\n");
    expect(createHash("sha256").update(blob).digest("hex")).toBe(DEVANAGARI_HASH);
  });

  it("keeps ids, speakers, and text clean", () => {
    const ids = new Set<string>();
    for (const verse of SHLOKAS) {
      expect(ids.has(verse.id)).toBe(false);
      ids.add(verse.id);
      expect(verse.id).toBe(`${verse.chapter}.${verse.verse}`);
      expect(verse.devanagari.endsWith("॥")).toBe(true);
      expect(verse.devanagari.includes(UVACA)).toBe(false);
      expect(verse.devanagari.includes("(")).toBe(false);
      expect(verse.transliteration.toLowerCase().includes("uvaca")).toBe(false);
      expect(verse.reading.length).toBeGreaterThan(20);
      expect(verse.translation.length).toBeGreaterThan(40);
      expect(verse.translation.toLowerCase()).not.toMatch(/\bthy\b/);
      expect(verse.themes.length).toBeGreaterThan(0);
      expect(["Krishna", "Sanjaya"]).toContain(verse.speaker);
      const cited = verse.bridge.match(/\d+\.\d+/g) ?? [];
      expect(cited).toEqual([verse.id]);
    }
    expect(getShloka("18.78")?.speaker).toBe("Sanjaya");
  });

  it("anchors famous verses to the standard reading", () => {
    const gita = (id: string) => {
      const verse = getShloka(id);
      expect(verse).toBeTruthy();
      return verse!;
    };
    expect(gita("2.47").devanagari.replace(/\s/g, "")).toContain("कर्मण्येवाधिकारस्ते");
    expect(gita("2.47").reading).toContain("karmaṇy-evādhikāras te");
    expect(gita("2.47").devanagari).toContain("फलेषु");
    expect(gita("6.26").devanagari).toContain("निश्चरति");
    expect(gita("6.26").devanagari).not.toContain("निश्चलति");
    expect(gita("6.26").reading).toContain("niścarati");
    expect(gita("6.26").reading).not.toContain("niścalati");
    expect(gita("18.66").devanagari).toContain("मोक्षयिष्यामि");
    expect(gita("18.66").reading).toContain("mā śucaḥ");
    expect(gita("9.26").devanagari).toContain("पत्रं पुष्पं फलं तोयं");
    expect(gita("2.64").devanagari).toContain("रागद्वेषविमुक्तैस्तु");
    expect(gita("2.64").reading.toLowerCase()).not.toContain("viyukta");
    expect(gita("3.8").devanagari).toContain("प्रसिध्येदकर्मणः");
    expect(gita("3.8").devanagari).not.toContain("प्रसिद्ध्येद");
    expect(gita("2.11").devanagari.startsWith("अशोच्यान")).toBe(true);
  });
});
