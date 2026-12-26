import { afterEach, describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/reflect/route";
import { reflectionUserPayload } from "@/lib/ai";
import { createLocalEntry } from "@/lib/entries";
import { acceptModelReflection } from "@/lib/guard";
import {
  HISTORY_LIMIT,
  HISTORY_SUMMARY_MAX,
  avoidedVerseIds,
  buildRecentHistory,
  detectEmotionalArc,
  detectFollowUp,
  detectRecurringTheme,
  readHistoryMemory,
  recurringPromptBlock,
  sanitizeRecentHistory,
} from "@/lib/history";
import { canonicalEntry } from "@/lib/journalSync";
import { matchNeighbourhood, selectCandidates } from "@/lib/match";
import { getShloka } from "@/lib/shlokas";
import type { Entry } from "@/lib/types";

const EXAM = "I am anxious about the exam tomorrow and I cannot stop studying.";
const EXAM_AGAIN = "The exam is still on my mind and I keep worrying about studying tonight.";
const EXAM_THIRD = "I woke up thinking about the exam again and the studying does not feel like enough.";
const WALK = "The evening walk was quiet and good, and I feel grateful for the ordinary day.";
const DASH = /[\u2013\u2014]/;

function historyItem(overrides: Record<string, unknown> = {}) {
  return {
    summary: EXAM,
    daysAgo: 1,
    recency: "1 day ago",
    mood: "Anxious",
    verseId: "2.47",
    takeaway: "Do the study in front of you, and let the result sit outside your worth.",
    alternateIds: ["2.48", "6.5"],
    ...overrides,
  };
}

describe("recent history sanitization", () => {
  it("treats omitted, empty, and malformed history as empty", () => {
    expect(sanitizeRecentHistory(undefined)).toEqual([]);
    expect(sanitizeRecentHistory(null)).toEqual([]);
    expect(sanitizeRecentHistory("exam")).toEqual([]);
    expect(sanitizeRecentHistory({})).toEqual([]);
    expect(sanitizeRecentHistory([null, "2.47", { verseId: "nope" }, { summary: EXAM }])).toEqual([]);
  });

  it("caps history length, summary size, and takeaway size", () => {
    const long = `${"exam worry ".repeat(40)}end`;
    const items = Array.from({ length: 12 }, (_, index) => historyItem({
      verseId: index % 2 === 0 ? "2.47" : "2.48",
      summary: long,
      takeaway: long,
      daysAgo: index,
    }));
    const clean = sanitizeRecentHistory(items);
    expect(clean).toHaveLength(HISTORY_LIMIT);
    expect(clean[0]?.summary.length).toBeLessThanOrEqual(HISTORY_SUMMARY_MAX);
    expect(clean[0]?.takeaway.length).toBeLessThanOrEqual(140);
    expect(clean.every((item) => item.verseId === "2.47" || item.verseId === "2.48")).toBe(true);
  });

  it("builds a compact history from saved moments without the full journal text", () => {
    const now = new Date(2026, 11, 21, 9, 0, 0);
    const older = createLocalEntry({
      text: `${EXAM} ${"and the same worry keeps returning. ".repeat(12)}`,
      source: "text",
      id: "older",
      createdAt: new Date(2026, 11, 20, 9, 0, 0).toISOString(),
    });
    const history = buildRecentHistory([older], now);
    expect(history).toHaveLength(1);
    expect(history[0]?.verseId).toBe(older.verseId);
    expect(history[0]?.summary.length).toBeLessThanOrEqual(HISTORY_SUMMARY_MAX);
    expect(history[0]?.summary).not.toBe(older.text);
    expect(history[0]?.takeaway).toBe(older.takeaway);
    expect(history[0]?.mood).toBe(older.mood);
    expect(history[0]?.daysAgo).toBe(1);
  });
});

describe("recurring theme detection", () => {
  it("flags repeated exam anxiety and ignores unrelated moments", () => {
    const history = sanitizeRecentHistory([
      historyItem({ summary: EXAM, verseId: "2.47" }),
      historyItem({ summary: EXAM_AGAIN, verseId: "2.48", daysAgo: 0, recency: "today" }),
      historyItem({ summary: WALK, verseId: "9.26", mood: "Grateful", takeaway: "Keep the walk." }),
    ]);
    const recurring = detectRecurringTheme(EXAM_THIRD, history);
    expect(recurring).toBeTruthy();
    expect(recurring?.count).toBe(2);
    expect(recurring?.priorVerseIds).toEqual(expect.arrayContaining(["2.47", "2.48"]));
    expect(detectRecurringTheme(WALK, history.filter((item) => item.summary.includes("exam")))).toBeNull();
    expect(detectRecurringTheme(EXAM, sanitizeRecentHistory([historyItem({ summary: WALK, verseId: "9.26" })]))).toBeNull();
  });

  it("uses English matching summaries so a later English minute can still match", () => {
    const history = sanitizeRecentHistory([
      historyItem({
        summary: "I am anxious about the exam tomorrow.",
        matchingSummary: "I am anxious about the exam tomorrow.",
      }),
    ]);
    expect(detectRecurringTheme("The exam is tomorrow and I cannot settle.", history)?.count).toBe(1);
  });
});

describe("verse non-repetition for a recurring worry", () => {
  it("keeps a fresh offline verse across three similar exam moments", () => {
    const first = createLocalEntry({ text: EXAM, source: "text", id: "exam-1" });
    const second = createLocalEntry({
      text: EXAM_AGAIN,
      source: "text",
      id: "exam-2",
      recentHistory: buildRecentHistory([first]),
    });
    const third = createLocalEntry({
      text: EXAM_THIRD,
      source: "text",
      id: "exam-3",
      recentHistory: buildRecentHistory([second, first]),
    });
    expect(first.verseId).toBe("2.47");
    expect(second.verseId).not.toBe(first.verseId);
    expect(third.verseId).not.toBe(first.verseId);
    expect(third.verseId).not.toBe(second.verseId);
    expect(new Set([first.verseId, second.verseId, third.verseId]).size).toBe(3);
    expect(second.explanation.toLowerCase()).toContain("still weighing");
    expect(third.explanation.toLowerCase()).toContain("fresh angle");
    expect(second.explanation).not.toBe(first.explanation);
    expect(third.explanation).not.toBe(second.explanation);
    expect(third.explanation).not.toMatch(DASH);
    expect(third.takeaway).not.toMatch(DASH);
    expect(getShloka(second.verseId)?.kind).toBe("guidance");
    expect(getShloka(third.verseId)?.kind).toBe("guidance");
    expect(third.explanation.toLowerCase()).not.toContain("stands with the doing of the exam");
    expect(third.explanation).toContain(getShloka(third.verseId)!.takeaway.replace(/\s+/g, " ").trim());
  });

  it("filters previously offered verses from neural candidates when the theme returns", () => {
    const history = sanitizeRecentHistory([
      historyItem({ verseId: "2.47", alternateIds: ["2.48", "6.5"] }),
    ]);
    const recurring = detectRecurringTheme(EXAM_AGAIN, history);
    const avoid = avoidedVerseIds({ history, recurring, recentVerseIds: ["2.47"] });
    expect(avoid).toEqual(expect.arrayContaining(["2.47", "2.48", "6.5"]));
    const open = selectCandidates(EXAM_AGAIN).map((verse) => verse.id);
    const filtered = selectCandidates(EXAM_AGAIN, { avoidVerseIds: avoid }).map((verse) => verse.id);
    expect(open).toEqual(expect.arrayContaining(["2.47", "2.48", "6.5"]));
    expect(filtered).not.toContain("2.47");
    expect(filtered).not.toContain("2.48");
    expect(filtered).not.toContain("6.5");
    expect(filtered.length).toBeGreaterThanOrEqual(12);
    expect(matchNeighbourhood(EXAM_AGAIN, { avoidVerseIds: avoid }).primary.id).not.toBe("2.47");
  });

  it("still accepts a reflect request when recentHistory is omitted", async () => {
    delete process.env.OPENAI_API_KEY;
    delete process.env.GEMINI_API_KEY;
    delete process.env.XAI_API_KEY;
    const response = await POST(new Request("http://local/api/reflect", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: EXAM }),
    }));
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ fallback: true, reason: "no_key", retrievalEngine: "tfidf" });
  });
});

describe("continuity prompt and guard", () => {
  afterEach(() => {
    vi.unstubAllGlobals();
    delete process.env.OPENAI_API_KEY;
  });

  it("builds a recurring prompt with prior advice and no long dashes", () => {
    const history = sanitizeRecentHistory([historyItem()]);
    const recurring = detectRecurringTheme(EXAM_AGAIN, history);
    expect(recurring).toBeTruthy();
    const block = recurringPromptBlock(recurring!);
    expect(block).toContain("returned to the same worry");
    expect(block).toContain("2.47");
    expect(block).toContain("Do not repeat the earlier teaching");
    expect(block).not.toMatch(DASH);
    const payload = reflectionUserPayload(EXAM_AGAIN, [{ id: "2.14", meaning: "Pleasure and pain come and go.", themes: ["equanimity"] }], [{ verseId: "2.47", daysAgo: 1 }], undefined, {
      preferredLanguage: "en",
      matchingText: EXAM_AGAIN,
      recurring,
    });
    expect(payload).toContain("recurringTheme");
    expect(payload).toContain("still weighing");
    expect(payload).toContain("Do not choose those verses as the primary verse");
    expect(payload).not.toMatch(DASH);
  });

  it("lets continuity reflections pass the guard in each preferred language", () => {
    const verse = getShloka("2.14")!;
    const samples: Array<{ language: string; explanation: string; takeaway: string }> = [
      {
        language: "en",
        explanation:
          "The exam is still weighing on you, and that is allowed. This line does not repeat the earlier advice about the result. Let the studying stay one honest step, and take a calmer breath before the next page.",
        takeaway: "Let the exam stay one step, and take a calmer breath.",
      },
      {
        language: "hi",
        explanation:
          "परीक्षा की चिंता अभी भी साथ है, और यह बात कोमलता से कही जा सकती है। पिछली सलाह को दोहराए बिना, आज का अध्ययन एक छोटा कदम रह सकता है। एक शांत सांस लें और परिणाम को थोड़ी देर बाहर रखें।",
        takeaway: "परीक्षा को एक कदम रहने दें, और एक शांत सांस लें।",
      },
      {
        language: "mr",
        explanation:
          "परीक्षेची काळजी अजूनही मनात आहे, आणि ती हळुवारपणे मान्य करता येते. आधीचा सल्ला न पुन्हा सांगता, आजचा अभ्यास एक छोटा कदम राहू शकतो. एक शांत श्वास घ्या आणि निकाल थोडा वेळ बाजूला ठेवा.",
        takeaway: "परीक्षा एक कदम राहू द्या, आणि एक शांत श्वास घ्या.",
      },
      {
        language: "kn",
        explanation:
          "ಪರೀಕ್ಷೆಯ ಚಿಂತೆ ಇನ್ನೂ ನಿಮ್ಮೊಂದಿಗೆ ಇದೆ, ಮತ್ತು ಅದನ್ನು ಮೃದುವಾಗಿ ಒಪ್ಪಬಹುದು. ಹಿಂದಿನ ಸಲಹೆಯನ್ನು ಮತ್ತೆ ಹೇಳದೆ, ಇಂದಿನ ಓದು ಒಂದು ಸಣ್ಣ ಹೆಜ್ಜೆ ಆಗಬಹುದು. ಒಂದು ಶಾಂತ ಉಸಿರು ತೆಗೆದುಕೊಳ್ಳಿ.",
        takeaway: "ಪರೀಕ್ಷೆಯನ್ನು ಒಂದು ಹೆಜ್ಜೆ ಆಗಿರಲಿ, ಶಾಂತ ಉಸಿರು ತೆಗೆದುಕೊಳ್ಳಿ.",
      },
      {
        language: "gu",
        explanation:
          "પરીક્ષાની ચિંતા હજુ પણ સાથે છે, અને તેને નમ્રતાથી સ્વીકારી શકાય. પહેલાની સલાહ ફરી કહ્યા વગર, આજનું વાંચન એક નાનું પગલું રહી શકે. એક શાંત શ્વાસ લો અને પરિણામ થોડી વાર બહાર રાખો.",
        takeaway: "પરીક્ષાને એક પગલું રહેવા દો, અને શાંત શ્વાસ લો.",
      },
      {
        language: "ta",
        explanation:
          "தேர்வு கவலை இன்னும் உங்களுடன் இருக்கிறது, அதை மென்மையாக ஏற்கலாம். முந்தைய அறிவுரையை மீண்டும் சொல்லாமல், இன்றைய படிப்பு ஒரு சிறிய அடி ஆகலாம். ஒரு அமைதியான மூச்சு எடுங்கள்.",
        takeaway: "தேர்வை ஒரு அடியாக இருக்க விடுங்கள், அமைதியான மூச்சு எடுங்கள்.",
      },
    ];
    for (const sample of samples) {
      expect(sample.explanation).not.toMatch(DASH);
      expect(sample.takeaway).not.toMatch(DASH);
      const verdict = acceptModelReflection({
        explanation: sample.explanation,
        takeaway: sample.takeaway,
        verseId: verse.id,
        devanagari: verse.devanagari,
        userText: EXAM,
        preferredLanguage: sample.language,
      });
      expect(verdict, sample.language).toEqual({ ok: true });
    }
  });

  it("sends recurring history to the model and keeps omitted history working", async () => {
    process.env.OPENAI_API_KEY = "sk-test";
    const bodies: string[] = [];
    vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      if (url.includes("/embeddings")) return new Response("unavailable", { status: 503 });
      bodies.push(String(init?.body ?? ""));
      const user = JSON.parse(String(init?.body ?? "{}")) as { messages?: Array<{ content?: string }> };
      const payload = JSON.parse(user.messages?.[1]?.content ?? "{}") as { candidates?: Array<{ id: string }> };
      const ids = (payload.candidates ?? []).map((item) => item.id);
      const primary = ids[0] ?? "2.14";
      const alternates = ids.filter((id) => id !== primary).slice(0, 2);
      return Response.json({
        choices: [{
          message: {
            content: JSON.stringify({
              verseId: primary,
              reflection:
                "The exam is still weighing on you, and that worry can sit here without becoming the whole day. This note leaves the earlier advice aside and stays with one honest hour of studying. Take a calmer breath, then return to the page in front of you.",
              takeaway: "Stay with the exam as one hour of studying, then breathe.",
              mood: "Anxious",
              alternates: [
                {
                  verseId: alternates[0],
                  reflection:
                    "Coming back to the exam does not mean the earlier step failed. You can meet the same worry with a steadier mind and keep the result outside this hour of studying.",
                  takeaway: "Meet the exam with a steadier mind, not a new verdict.",
                },
                {
                  verseId: alternates[1],
                  reflection:
                    "The exam can stay important without asking you to carry the whole result tonight. Offer yourself a little self-compassion, then take the next small piece of studying.",
                  takeaway: "Offer yourself some self-compassion before the next page.",
                },
              ],
            }),
          },
        }],
      });
    });

    const omitted = await POST(new Request("http://local/api/reflect", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: EXAM }),
    }));
    expect(omitted.status).toBe(200);
    expect(bodies[0]).not.toContain("recurringTheme");

    const repeated = await POST(new Request("http://local/api/reflect", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        text: EXAM_AGAIN,
        matchingText: EXAM_AGAIN,
        recentHistory: [historyItem()],
      }),
    }));
    expect(repeated.status).toBe(200);
    const payload = (await repeated.json()) as { verseId: string };
    expect(payload.verseId).not.toBe("2.47");
    expect(bodies[1]).toContain("recurringTheme");
    expect(bodies[1]).toContain("2.47");
    const user = JSON.parse(bodies[1] ?? "{}") as { messages?: Array<{ content?: string }> };
    const prompt = JSON.parse(user.messages?.[1]?.content ?? "{}") as { candidates?: Array<{ id: string }> };
    expect((prompt.candidates ?? []).map((item) => item.id)).not.toContain("2.47");
  });
});

describe("emotional arc and short follow-up memory", () => {
  it("recognizes relief on the same thread after a heavy week", () => {
    const history = sanitizeRecentHistory([
      historyItem({ summary: EXAM, mood: "Anxious", daysAgo: 2, recency: "2 days ago" }),
      historyItem({ summary: EXAM_AGAIN, mood: "Stressed", verseId: "2.48", daysAgo: 1 }),
    ]);
    const arc = detectEmotionalArc("The exam is over and I feel grateful I got through it.", history);
    expect(arc).toBeTruthy();
    expect(arc?.topic).toMatch(/exam/);
    expect(arc?.earlierMoods).toEqual(expect.arrayContaining(["Anxious"]));
    expect(detectEmotionalArc(WALK, history)).toBeNull();
    expect(detectRecurringTheme("The exam is over and I feel grateful I got through it.", history)).toBeTruthy();
    expect(readHistoryMemory("The exam is over and I feel grateful I got through it.", history).recurring).toBeNull();
    expect(readHistoryMemory("The exam is over and I feel grateful I got through it.", history).arc).toBeTruthy();
  });

  it("connects a vague follow-up only when recent history fits", () => {
    const history = sanitizeRecentHistory([historyItem({ daysAgo: 1 })]);
    const followUp = detectFollowUp("Still feeling drained from it.", history);
    expect(followUp).toBeTruthy();
    expect(followUp?.summaries[0]?.toLowerCase()).toContain("exam");
    expect(detectFollowUp("Need to buy milk and bread.", history)).toBeNull();
    expect(detectFollowUp(WALK, history)).toBeNull();
    expect(detectFollowUp("Still feeling drained from it.", sanitizeRecentHistory([
      historyItem({ summary: WALK, verseId: "9.26", mood: "Grateful", daysAgo: 8, recency: "8 days ago" }),
    ]))).toBeNull();
    const memory = readHistoryMemory("Still feeling drained from it.", history);
    expect(memory.retrievalText.toLowerCase()).toContain("exam");
    expect(memory.followUp).toBeTruthy();
  });

  it("lets offline notes recognize an arc and a fitting follow-up", () => {
    const heavy = createLocalEntry({ text: EXAM, source: "text", id: "heavy" });
    const relief = createLocalEntry({
      text: "The exam is over and I feel grateful I got through it.",
      source: "text",
      id: "relief",
      recentHistory: buildRecentHistory([heavy]),
    });
    expect(relief.explanation.toLowerCase()).toContain("came through a heavy stretch");
    expect(relief.explanation).toContain("with the exam");
    expect(relief.explanation).not.toContain("with The exam");
    expect(relief.mood).toBe("Grateful");
    expect(relief.explanation).not.toMatch(DASH);
    const follow = createLocalEntry({
      text: "Still feeling drained from it.",
      source: "text",
      id: "follow",
      recentHistory: buildRecentHistory([heavy]),
    });
    expect(follow.explanation.toLowerCase()).toContain("still sounds close to the exam");
    expect(follow.explanation.toLowerCase()).toContain("drained");
    expect(follow.verseId).not.toBe(heavy.verseId);
    const unrelated = createLocalEntry({
      text: WALK,
      source: "text",
      id: "walk",
      recentHistory: buildRecentHistory([heavy]),
    });
    expect(unrelated.explanation.toLowerCase()).not.toContain("came through a heavy stretch");
    expect(unrelated.explanation.toLowerCase()).not.toContain("still weighing");
  });

  it("puts arc and follow-up context in the prompt without long dashes", () => {
    const history = sanitizeRecentHistory([historyItem()]);
    const relief = readHistoryMemory("The exam is over and I feel grateful I got through it.", history);
    const follow = readHistoryMemory("Finally got through it.", history);
    const reliefPayload = reflectionUserPayload(
      "The exam is over and I feel grateful I got through it.",
      [{ id: "12.14", meaning: "Contentment.", themes: ["gratitude"] }],
      [],
      undefined,
      { preferredLanguage: "en", matchingText: "The exam is over and I feel grateful I got through it.", arc: relief.arc },
    );
    const followPayload = reflectionUserPayload(
      "Finally got through it.",
      [{ id: "2.14", meaning: "Pleasure and pain come and go.", themes: ["equanimity"] }],
      [],
      undefined,
      { preferredLanguage: "en", matchingText: follow.retrievalText, followUp: follow.followUp, arc: follow.arc },
    );
    expect(reliefPayload).toContain("emotionalArc");
    expect(reliefPayload).toContain("came through a heavy week");
    expect(reliefPayload).not.toContain("recurringTheme");
    expect(followPayload).toContain("followUpContext");
    expect(followPayload.toLowerCase()).toContain("exam");
    expect(reliefPayload).not.toMatch(DASH);
    expect(followPayload).not.toMatch(DASH);
  });
});

describe("matching text stays compatible with saved entries", () => {
  it("round-trips an English matching copy through the cloud row", () => {
    const entry = createLocalEntry({
      text: "कल परीक्षा है और मैं घबराया हुआ हूँ।",
      matchingText: EXAM,
      source: "text",
      id: "hi-exam",
    });
    expect(entry.matchingText).toBe(EXAM);
    const restored = canonicalEntry(entry);
    expect(restored?.matchingText).toBe(EXAM);
    expect(restored?.text).toBe(entry.text);
    const history = buildRecentHistory([entry as Entry]);
    expect(history[0]?.summary.toLowerCase()).toContain("exam");
  });
});
