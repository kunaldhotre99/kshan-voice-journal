import { describe, expect, it } from "vitest";
import { acceptModelReflection } from "@/lib/guard";
import { getShloka } from "@/lib/shlokas";

const verse = getShloka("2.47")!;
const userText = "My manager will probably change the review and I cannot tell if it was good enough.";

function check(explanation: string, takeaway: string, user = userText) {
  return acceptModelReflection({
    explanation,
    takeaway,
    verseId: verse.id,
    devanagari: verse.devanagari,
    userText: user,
  });
}

describe("model reflection guard", () => {
  it("accepts a personal note that stays with the given verse", () => {
    const verdict = check(
      "You stayed with the review and your manager. Bhagavad Gita 2.47 asks you to do the work without owning how the review comes back.",
      "Do the work, and let the review sit outside your worth.",
    );
    expect(verdict.ok).toBe(true);
  });

  it("rejects a different verse, foreign Sanskrit, and a generic note", () => {
    expect(check("This is long enough to pass the length rule and then it cites Bhagavad Gita 18.66 as if that were the match for the manager review.", "Do not grieve about the review today.").ok).toBe(false);
    expect(
      check(
        "You mentioned the review. Here is a verse I invented: कर्मण्येवाधिकारस्तेमाफलेषुकदाचनमाकर्मफलहेतुर्भूर्मातेसङ्गोस्त्वकर्मणिनवम् extra.",
        "Let the review be enough for today.",
      ).ok,
    ).toBe(false);
    expect(
      check(
        "Everyone should remember to breathe and trust the process of life, staying present with whatever arises in a general way today.",
        "Stay present with whatever arises.",
      ).ok,
    ).toBe(false);
    expect(check("Short.", "Too short really.")).toEqual({ ok: false, reason: "explanation_length" });
  });

  it("rejects a reflection that pastes the raw minute", () => {
    const raw = "I am a beginner learner driver and i have an exam tomorrow. The drive test in vicroads. I urgently need the licence.";
    const dumped = `This minute was specific: "${raw}" Bhagavad Gita 2.47 says to stay with the action rather than the outcome of the driving test.`;
    expect(check(dumped, "Do the drive in front of you, and let the result sit outside your worth.", raw).ok).toBe(false);
    expect(check(dumped, "Do the drive in front of you, and let the result sit outside your worth.", raw)).toEqual({
      ok: false,
      reason: "verbatim",
    });
  });
});
