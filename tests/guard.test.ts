import { describe, expect, it } from "vitest";
import { acceptModelReflection, acceptVerseTranslation, mentionsUser } from "@/lib/guard";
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

  it("rejects Romanized notes and accepts native script in each preferred language", () => {
    const native: Array<{ language: string; explanation: string; takeaway: string }> = [
      {
        language: "hi",
        explanation:
          "परीक्षा कल है और लाइसेंस की चिंता भारी लग रही है। यह श्लोक कहता है कि कर्म आपका है, फल आपका नहीं। अगला ईमानदार कदम उठाइए और परिणाम को बाहर रहने दीजिए।",
        takeaway: "आज का काम कीजिए, परिणाम को अपनी कीमत मत बनाइए।",
      },
      {
        language: "mr",
        explanation:
          "परीक्षा उद्या आहे आणि परवान्याची काळजी जड वाटते. हा श्लोक सांगतो की कर्म तुमचे आहे, फळ तुमचे नाही. पुढचे प्रामाणिक पाऊल टाका आणि निकाल बाजूला ठेवा.",
        takeaway: "आजचे काम करा, निकालाला स्वतःची किंमत बनवू नका.",
      },
      {
        language: "kn",
        explanation:
          "ಪರೀಕ್ಷೆ ನಾಳೆ ಇದೆ, ಆದ್ದರಿಂದ ಪರವಾನಗಿಯ ಚಿಂತೆ ಭಾರವಾಗಿದೆ. ಈ ಸಾಲು ಕೆಲಸ ನಿಮ್ಮದು, ಫಲ ನಿಮ್ಮದಲ್ಲ ಎಂದು ಹೇಳುತ್ತದೆ. ಮುಂದಿನ ಪ್ರಾಮಾಣಿಕ ಹೆಜ್ಜೆ ಇಡಿ ಮತ್ತು ಫಲಿತಾಂಶವನ್ನು ಹೊರಗೆ ಬಿಡಿ.",
        takeaway: "ಇಂದಿನ ಕೆಲಸ ಮಾಡಿ, ಫಲಿತಾಂಶವನ್ನು ನಿಮ್ಮ ಬೆಲೆ ಮಾಡಬೇಡಿ.",
      },
      {
        language: "gu",
        explanation:
          "પરીક્ષા કાલે છે અને લાઇસન્સની ચિંતા ભારે લાગે છે. આ શ્લોક કહે છે કે કર્મ તમારું છે, ફળ તમારું નથી. આગળનું પ્રામાણિક પગલું ભરો અને પરિણામ બહાર રહેવા દો.",
        takeaway: "આજનું કામ કરો, પરિણામને પોતાની કિંમત ન બનાવો.",
      },
      {
        language: "ta",
        explanation:
          "நாளை தேர்வு இருக்கிறது, அதனால் மனம் அமைதியின்றி இருக்கிறது. இந்த வரி செயலில் கவனம் வைக்கச் சொல்கிறது. அடுத்த நேர்மையான படியை எடுங்கள், முடிவை இப்போது சுமக்க வேண்டாம்.",
        takeaway: "இப்போது செய்ய வேண்டியதைச் செய்யுங்கள்.",
      },
    ];
    const romanized: Array<{ language: string; explanation: string; takeaway: string }> = [
      {
        language: "hi",
        explanation:
          "Kal ki poori baatcheet ke baad bhi driving test ki chinta saath hai. Aaj ka kaam drive karna hai, result ko apni keemat mat banaiye. Agla imaandaar kadam uthaiye.",
        takeaway: "Saamne wali drive kijiye, result ko apni keemat mat banaiye.",
      },
      {
        language: "mr",
        explanation:
          "Kalchi poori batchit nantarhi driving test chi kalji sobat aahe. Aajche kaam drive karne aahe, nikala la swatahchi kimmat banavu naka. Pudhche pramanik paul taka.",
        takeaway: "Samorchya drive kara, nikala la kimmat banavu naka.",
      },
      {
        language: "kn",
        explanation:
          "Ninneya maathina nantara kooda driving test chinte jothe ide. Indina kelasa drive maaduvudu, phalithamsha nimage bele alla. Mundina pramanika hejje haaki.",
        takeaway: "Munde iruva drive maadi, phalithamshavannu bele maadabedi.",
      },
      {
        language: "gu",
        explanation:
          "Kal ni poori vaat pachhi pan driving test ni chinta sathe chhe. Aaj nu kaam drive karvanu chhe, parinaam ne potani kimmat na banavo. Aagal nu pramanik paglu bharo.",
        takeaway: "Samena drive karo, parinaam ne kimmat na banavo.",
      },
      {
        language: "ta",
        explanation:
          "Netru muzhu pesiyadhum driving test kavali udan irukkiradhu. Indru seyal drive seivadhu, mudivu ungalukku vilai alla. Adutha nermayana padi edungal.",
        takeaway: "Mun irukkum drive seiyungal, mudivai vilai aakkadheergal.",
      },
    ];

    for (const sample of native) {
      expect(
        acceptModelReflection({
          explanation: sample.explanation,
          takeaway: sample.takeaway,
          verseId: verse.id,
          devanagari: verse.devanagari,
          userText: "I have a driving test tomorrow and I feel anxious.",
          preferredLanguage: sample.language,
        }),
        sample.language,
      ).toEqual({ ok: true });
    }

    for (const sample of romanized) {
      expect(
        acceptModelReflection({
          explanation: sample.explanation,
          takeaway: sample.takeaway,
          verseId: verse.id,
          devanagari: verse.devanagari,
          userText: "I have a driving test tomorrow and I feel anxious.",
          preferredLanguage: sample.language,
        }),
        sample.language,
      ).toEqual({ ok: false, reason: "wrong_script" });
    }
  });

  it("keeps Hindi and Marathi prose while still blocking a copied Sanskrit shloka", () => {
    const hindi = acceptModelReflection({
      explanation:
        "परीक्षा कल है और लाइसेंस की चिंता भारी लग रही है। यह श्लोक कहता है कि कर्म आपका है, फल आपका नहीं। अगला ईमानदार कदम उठाइए और परिणाम को बाहर रहने दीजिए।",
      takeaway: "आज का काम कीजिए, परिणाम को अपनी कीमत मत बनाइए।",
      verseId: verse.id,
      devanagari: verse.devanagari,
      userText: "I have a driving test tomorrow and I feel anxious.",
      preferredLanguage: "hi",
    });
    expect(hindi).toEqual({ ok: true });

    const marathi = acceptModelReflection({
      explanation:
        "परीक्षा उद्या आहे आणि परवान्याची काळजी जड वाटते. हा श्लोक सांगतो की कर्म तुमचे आहे, फळ तुमचे नाही. पुढचे प्रामाणिक पाऊल टाका आणि निकाल बाजूला ठेवा.",
      takeaway: "आजचे काम करा, निकालाला स्वतःची किंमत बनवू नका.",
      verseId: verse.id,
      devanagari: verse.devanagari,
      userText: "I have a driving test tomorrow and I feel anxious.",
      preferredLanguage: "mr",
    });
    expect(marathi).toEqual({ ok: true });

    const copied = acceptModelReflection({
      explanation:
        `परीक्षा कल है और लाइसेंस की चिंता भारी लग रही है। ${verse.devanagari} अगला ईमानदार कदम उठाइए और परिणाम को बाहर रहने दीजिए।`,
      takeaway: "आज का काम कीजिए, परिणाम को अपनी कीमत मत बनाइए।",
      verseId: verse.id,
      devanagari: verse.devanagari,
      userText: "I have a driving test tomorrow and I feel anxious.",
      preferredLanguage: "hi",
    });
    expect(copied).toEqual({ ok: false, reason: "foreign_sanskrit" });
  });

  it("checks localized verse translations for native script and long dashes", () => {
    expect(acceptVerseTranslation(undefined, "hi")).toEqual({ ok: true });
    expect(acceptVerseTranslation("You have a right to the work, never to its fruit.", "en")).toEqual({ ok: true });
    expect(
      acceptVerseTranslation(
        "कर्म पर तुम्हारा अधिकार है, फल पर कभी नहीं। फल को कर्म का कारण मत बनाओ।",
        "hi",
      ).ok,
    ).toBe(true);
    expect(acceptVerseTranslation("Karma par tumhara adhikar hai, phal par kabhi nahi.", "hi")).toEqual({
      ok: false,
      reason: "wrong_script",
    });
    expect(
      acceptVerseTranslation("कर्म पर तुम्हारा अधिकार है — फल पर कभी नहीं। फल को कर्म का कारण मत बनाओ।", "hi"),
    ).toEqual({ ok: false, reason: "dash" });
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
