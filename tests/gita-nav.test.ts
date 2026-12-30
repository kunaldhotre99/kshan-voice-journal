import { describe, expect, it } from "vitest";
import { gitaVerseHref, neighbourVerseId, readGitaVerseId, swipeStep } from "@/lib/gitaNav";
import { CANON_COUNTS, getShloka, SHLOKAS } from "@/lib/shlokas";

describe("Gita reader verse navigation", () => {
  it("walks the 700-verse corpus in Gita Press order, including chapter edges", () => {
    expect(SHLOKAS).toHaveLength(700);
    expect(CANON_COUNTS[12]).toBe(34);
    expect(neighbourVerseId("1.1", -1)).toBeNull();
    expect(neighbourVerseId("1.1", 1)).toBe("1.2");
    expect(neighbourVerseId("1.47", 1)).toBe("2.1");
    expect(neighbourVerseId("2.1", -1)).toBe("1.47");
    expect(neighbourVerseId("13.34", 1)).toBe("14.1");
    expect(neighbourVerseId("14.1", -1)).toBe("13.34");
    expect(neighbourVerseId("18.78", 1)).toBeNull();
    expect(neighbourVerseId("18.78", -1)).toBe("18.77");
    expect(neighbourVerseId("13.35", 1)).toBeNull();
    expect(getShloka("13.35")).toBeUndefined();
  });

  it("reads and writes a shareable verse query without dropping other params", () => {
    expect(readGitaVerseId("?verse=1.47")).toBe("1.47");
    expect(readGitaVerseId("verse=2.1&billing=success")).toBe("2.1");
    expect(readGitaVerseId("?verse=13.35")).toBeNull();
    expect(readGitaVerseId("?verse=nope")).toBeNull();
    expect(gitaVerseHref("1.47", "https://kshan.example/?billing=success#keep")).toBe("/?billing=success&verse=1.47#keep");
    expect(gitaVerseHref(null, "https://kshan.example/?verse=2.1&billing=cancel")).toBe("/?billing=cancel");
    expect(gitaVerseHref("99.1", "https://kshan.example/?verse=1.1")).toBe("/");
  });

  it("treats a mostly horizontal swipe as previous or next", () => {
    expect(swipeStep(-80, 10)).toBe(1);
    expect(swipeStep(80, -8)).toBe(-1);
    expect(swipeStep(-20, 0)).toBeNull();
    expect(swipeStep(-80, 90)).toBeNull();
    expect(swipeStep(40, 4)).toBeNull();
  });
});
