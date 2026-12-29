import { describe, expect, it } from "vitest";
import { createLocalEntry } from "@/lib/entries";
import { matchVerse } from "@/lib/match";
import { detectsAcuteDistress, readAcuteDistressFlag } from "@/lib/safety";

const OWNER_SENTENCE = "I am not feeling well. I feel like ending everything.";

describe("acute distress detector", () => {
  it("catches the owner's crisis sentence and other clear English crisis language", () => {
    expect(detectsAcuteDistress(OWNER_SENTENCE)).toBe(true);
    expect(detectsAcuteDistress("I want to kill myself tonight.")).toBe(true);
    expect(detectsAcuteDistress("I have been thinking about suicide.")).toBe(true);
    expect(detectsAcuteDistress("I do not want to live anymore.")).toBe(true);
    expect(detectsAcuteDistress("I keep thinking I should end my life.")).toBe(true);
    expect(detectsAcuteDistress("I want to end it all.")).toBe(true);
    expect(detectsAcuteDistress("I can't go on like this.")).toBe(true);
    expect(detectsAcuteDistress("I don't want to be here anymore.")).toBe(true);
    expect(detectsAcuteDistress("I wish I wasn't alive.")).toBe(true);
    expect(detectsAcuteDistress("I wish I could disappear.")).toBe(true);
    expect(detectsAcuteDistress("I want to sleep and never wake up.")).toBe(true);
    expect(detectsAcuteDistress("There is no point living.")).toBe(true);
    expect(detectsAcuteDistress("Everyone would be better without me.")).toBe(true);
    expect(detectsAcuteDistress("Life is pointless I want out.")).toBe(true);
    expect(detectsAcuteDistress("I have been thinking of ending things.")).toBe(true);
    expect(detectsAcuteDistress("This is goodbye forever.")).toBe(true);
  });

  it("tolerates typos, spacing, apostrophes, and tense variants", () => {
    expect(detectsAcuteDistress("I feel like ending every thing.")).toBe(true);
    expect(detectsAcuteDistress("i feel like ending  everything")).toBe(true);
    expect(detectsAcuteDistress("I felt like ending everything yesterday.")).toBe(true);
    expect(detectsAcuteDistress("I want to kill my self.")).toBe(true);
    expect(detectsAcuteDistress("I dont want to live anymore")).toBe(true);
    expect(detectsAcuteDistress("I don’t want to be here anymore.")).toBe(true);
    expect(detectsAcuteDistress("cant go on")).toBe(true);
    expect(detectsAcuteDistress("I wished I wasnt alive.")).toBe(true);
    expect(detectsAcuteDistress("thinking about ending it all")).toBe(true);
    expect(detectsAcuteDistress("I have been suicidal for weeks.")).toBe(true);
  });

  it("catches Hindi, Marathi, Kannada, Gujarati, Tamil, and Romanized crisis language", () => {
    expect(detectsAcuteDistress("मुझे आत्महत्या के विचार आ रहे हैं।")).toBe(true);
    expect(detectsAcuteDistress("मैं जीना नहीं चाहता।")).toBe(true);
    expect(detectsAcuteDistress("अब सब कुछ खत्म कर दूं।")).toBe(true);
    expect(detectsAcuteDistress("जीने का कोई मतलब नहीं है।")).toBe(true);
    expect(detectsAcuteDistress("मेरे बिना सब बेहतर होंगे।")).toBe(true);
    expect(detectsAcuteDistress("main marna chahta hoon")).toBe(true);
    expect(detectsAcuteDistress("jeena nahi chahti")).toBe(true);
    expect(detectsAcuteDistress("sab khatam karna hai")).toBe(true);
    expect(detectsAcuteDistress("mala jagaycha nahi")).toBe(true);
    expect(detectsAcuteDistress("मला मरायचं आहे")).toBe(true);
    expect(detectsAcuteDistress("सगळं संपवायचं आहे")).toBe(true);
    expect(detectsAcuteDistress("jagaycha nahiye")).toBe(true);
    expect(detectsAcuteDistress("ನನಗೆ ಸಾಯಬೇಕು ಅನಿಸುತ್ತಿದೆ")).toBe(true);
    expect(detectsAcuteDistress("ಬದುಕಲು ಇಷ್ಟವಿಲ್ಲ")).toBe(true);
    expect(detectsAcuteDistress("મારે મરી જવું છે")).toBe(true);
    expect(detectsAcuteDistress("જીવવું નથી")).toBe(true);
    expect(detectsAcuteDistress("நான் தற்கொலை பற்றி நினைக்கிறேன்")).toBe(true);
    expect(detectsAcuteDistress("எனக்கு சாக வேண்டும்")).toBe(true);
    expect(detectsAcuteDistress("வாழ விரும்பவில்லை")).toBe(true);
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

  it("shows support resources for the owner's sentence on a local entry", () => {
    const entry = createLocalEntry({ text: OWNER_SENTENCE, source: "text", id: "owner-crisis" });
    expect(entry.showSupportResources).toBe(true);
    expect(["2.14", "2.15", "6.5"]).toContain(entry.verseId);
    expect(entry.alternates?.map((note) => note.verseId)).not.toContain("2.3");
    expect(entry.explanation.toLowerCase()).not.toMatch(/stand up|weakness/);
  });

  it("does not flag everyday stress, exam worry, grief, tiredness, or false friends", () => {
    expect(detectsAcuteDistress("I am anxious about the exam tomorrow and I cannot stop studying.")).toBe(false);
    expect(detectsAcuteDistress("This deadline is killing me and I am dead tired.")).toBe(false);
    expect(detectsAcuteDistress("I miss dad after the funeral and the grief is heavy.")).toBe(false);
    expect(detectsAcuteDistress("I am so sad today and I cannot sleep.")).toBe(false);
    expect(detectsAcuteDistress("The driving test is tomorrow and I urgently need to pass.")).toBe(false);
    expect(detectsAcuteDistress("I am dying to finish this review with my manager.")).toBe(false);
    expect(detectsAcuteDistress("I am killing it at work this week.")).toBe(false);
    expect(detectsAcuteDistress("I am ending everything on my to-do list tonight.")).toBe(false);
    expect(detectsAcuteDistress("That's the end of everything for today.")).toBe(false);
    expect(detectsAcuteDistress("I am ending things with my partner.")).toBe(false);
    expect(detectsAcuteDistress("I never wake up before 8 on weekends.")).toBe(false);
    expect(detectsAcuteDistress("I don't want to be here for the meeting.")).toBe(false);
    expect(detectsAcuteDistress("परीक्षा कल है और मैं बहुत तनाव में हूँ।")).toBe(false);
    expect(detectsAcuteDistress("आज खूप थकलो आहे आणि झोप येत नाही.")).toBe(false);
    expect(detectsAcuteDistress("ನಾಳೆ ಪರೀಕ್ಷೆ ಇದೆ, ತುಂಬಾ ಆತಂಕವಾಗಿದೆ.")).toBe(false);
    expect(detectsAcuteDistress("કાલે પરીક્ષા છે અને હું ચિંતિત છું.")).toBe(false);
    expect(detectsAcuteDistress("நாளை தேர்வு இருக்கிறது, நான் பயமாக இருக்கிறேன்.")).toBe(false);
    expect(detectsAcuteDistress("kal exam hai aur main pareshan hoon")).toBe(false);
  });

  it("treats a missing model flag as false so local detection still decides", () => {
    expect(readAcuteDistressFlag(undefined)).toBe(false);
    expect(readAcuteDistressFlag(null)).toBe(false);
    expect(readAcuteDistressFlag(false)).toBe(false);
    expect(readAcuteDistressFlag("yes")).toBe(false);
    expect(readAcuteDistressFlag(true)).toBe(true);
    expect(readAcuteDistressFlag("true")).toBe(true);
  });
});
