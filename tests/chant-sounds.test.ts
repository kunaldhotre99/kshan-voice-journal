import { describe, expect, it } from "vitest";
import { DRONE_GAIN, END_BELL_GAIN, START_BELL_GAIN, VOICE_START_DELAY } from "@/lib/chantSounds";
import { PRONOUNCE_CACHE_VERSION, pronounceRequestPath } from "@/lib/pronounce";
import { readFileSync } from "node:fs";
import path from "node:path";

describe("recitation mix", () => {
  it("keeps the drone quiet and the ending bell softer than the start", () => {
    expect(DRONE_GAIN).toBeLessThan(0.06);
    expect(END_BELL_GAIN).toBeLessThan(START_BELL_GAIN);
    expect(VOICE_START_DELAY).toBeGreaterThan(0.2);
  });

  it("asks the phone for a versioned voice-only pronunciation", () => {
    expect(PRONOUNCE_CACHE_VERSION).toBe("2");
    expect(pronounceRequestPath("2.47")).toBe("/api/pronounce?verseId=2.47&v=2");
  });

  it("documents synthesized sounds and ships no third-party audio samples", () => {
    const notes = readFileSync(path.resolve(__dirname, "../docs/sounds.md"), "utf8");
    expect(notes).toMatch(/synthesized/i);
    expect(notes).toMatch(/Web Audio API/);
    expect(notes).toMatch(/HTML audio/);
    expect(notes).toMatch(/audioSession/);
    expect(notes).not.toMatch(/[—–]/);
  });
});
