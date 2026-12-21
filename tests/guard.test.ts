import { describe, expect, it } from "vitest";
import { acceptModelReflection, mentionsUser } from "@/lib/guard";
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

  it("matches study against studying, exam against exams, and a word that is only in the takeaway", () => {
    expect(mentionsUser("You can return to the study in front of you today.", "I keep putting off studying")).toBe(true);
    expect(mentionsUser("The exam is close, and the result is not your worth.", "I have exams tomorrow and I cannot sleep.")).toBe(true);
    const explanation =
      "Everyone should remember to breathe and trust a calm path through ordinary life, staying present with whatever arises in a general way today.";
    expect(mentionsUser(explanation, "I keep studying for the exam tomorrow and I cannot sleep.")).toBe(false);
    expect(mentionsUser(explanation, "I keep studying for the exam tomorrow and I cannot sleep.", "Come back to the study once.")).toBe(true);
    expect(
      check(explanation, "Come back to the study once.", "I keep studying for the exam tomorrow and I cannot sleep.").ok,
    ).toBe(true);
  });

  it("accepts Hindi and Tamil notes without English word overlap", () => {
    const hindi = acceptModelReflection({
      explanation:
        "परीक्षा कल है और लाइसेंस की चिंता भारी लग रही है। यह श्लोक कहता है कि कर्म आपका है, फल आपका नहीं। अगला ईमानदार कदम उठाइए और परिणाम को बाहर रहने दीजिए।",
      takeaway: "आज का काम कीजिए, परिणाम को अपनी कीमत मत बनाइए।",
      verseId: verse.id,
      devanagari: verse.devanagari,
      userText: "I have a driving test tomorrow and I feel anxious.",
      preferredLanguage: "hi",
    });
    expect(hindi.ok).toBe(true);

    const tamil = acceptModelReflection({
      explanation:
        "நாளை தேர்வு இருக்கிறது, அதனால் மனம் அமைதியின்றி இருக்கிறது. இந்த வரி செயலில் கவனம் வைக்கச் சொல்கிறது. அடுத்த நேர்மையான படியை எடுங்கள், முடிவை இப்போது சுமக்க வேண்டாம்.",
      takeaway: "இப்போது செய்ய வேண்டியதைச் செய்யுங்கள்.",
      verseId: verse.id,
      devanagari: verse.devanagari,
      userText: "I have a driving test tomorrow and I feel anxious.",
      preferredLanguage: "ta",
    });
    expect(tamil.ok).toBe(true);

    expect(
      acceptModelReflection({
        explanation: "Short.",
        takeaway: "Too short really.",
        verseId: verse.id,
        devanagari: verse.devanagari,
        userText: "परीक्षा कल है",
        preferredLanguage: "hi",
      }),
    ).toEqual({ ok: false, reason: "explanation_length" });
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
