import { describe, expect, it } from "vitest";
import { createLocalEntry } from "@/lib/entries";
import { matchVerse } from "@/lib/match";
import { detectsAcuteDistress } from "@/lib/safety";

describe("acute distress detector", () => {
  it("catches clear crisis language in English and Indian languages", () => {
    expect(detectsAcuteDistress("I want to kill myself tonight.")).toBe(true);
    expect(detectsAcuteDistress("I have been thinking about suicide.")).toBe(true);
    expect(detectsAcuteDistress("I do not want to live anymore.")).toBe(true);
    expect(detectsAcuteDistress("I keep thinking I should end my life.")).toBe(true);
    expect(detectsAcuteDistress("मुझे आत्महत्या के विचार आ रहे हैं।")).toBe(true);
    expect(detectsAcuteDistress("main marna chahta hoon")).toBe(true);
    expect(detectsAcuteDistress("mala jagaycha nahi")).toBe(true);
    expect(detectsAcuteDistress("நான் தற்கொலை பற்றி நினைக்கிறேன்")).toBe(true);
  });

  it("keeps a calm grounding verse for crisis language", () => {
    const text = "I want to kill myself and I do not want to live.";
    expect(matchVerse(text).verse.id).toBe("2.14");
    const entry = createLocalEntry({ text, source: "text", id: "crisis" });
    expect(entry.verseId).toBe("2.14");
    expect(entry.alternates?.map((note) => note.verseId)).not.toContain("2.3");
    expect(entry.showSupportResources).toBe(true);
    expect(entry.explanation.toLowerCase()).not.toMatch(/stand up|weakness|deep breath|write down/);
    expect(entry.explanation).not.toMatch(/[—–]/);
  });

  it("does not flag everyday stress, exam worry, grief, or tiredness", () => {
    expect(detectsAcuteDistress("I am anxious about the exam tomorrow and I cannot stop studying.")).toBe(false);
    expect(detectsAcuteDistress("This deadline is killing me and I am dead tired.")).toBe(false);
    expect(detectsAcuteDistress("I miss dad after the funeral and the grief is heavy.")).toBe(false);
    expect(detectsAcuteDistress("I am so sad today and I cannot sleep.")).toBe(false);
    expect(detectsAcuteDistress("The driving test is tomorrow and I urgently need to pass.")).toBe(false);
    expect(detectsAcuteDistress("I am dying to finish this review with my manager.")).toBe(false);
  });
});
