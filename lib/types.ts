export const THEMES = [
  "work",
  "attachment",
  "anxiety",
  "anger",
  "self-doubt",
  "relationships",
  "grief",
  "gratitude",
  "discipline",
  "fear",
  "decisions",
  "peace",
  "overwhelm",
  "equanimity",
  "hope",
  "ego",
  "change",
] as const;

export type Theme = (typeof THEMES)[number];

export const THEME_LABEL: Record<Theme, string> = {
  work: "work",
  attachment: "results and credit",
  anxiety: "a racing mind",
  anger: "anger",
  "self-doubt": "self-doubt",
  relationships: "relationships",
  grief: "grief",
  gratitude: "gratitude",
  discipline: "practice",
  fear: "fear",
  decisions: "a hard choice",
  peace: "peace",
  overwhelm: "too much at once",
  equanimity: "evenness",
  hope: "hope",
  ego: "the need to control",
  change: "change",
};

export const MOODS = [
  "Calm",
  "Stressed",
  "Anxious",
  "Grateful",
  "Frustrated",
  "Hopeful",
  "Overwhelmed",
  "Energised",
  "Sad",
  "Peaceful",
] as const;

export type Mood = (typeof MOODS)[number];

export const MOOD_COLOR: Record<Mood, string> = {
  Calm: "#6E947C",
  Stressed: "#C4623A",
  Anxious: "#A15D78",
  Grateful: "#C4922F",
  Frustrated: "#A33B32",
  Hopeful: "#D4844A",
  Overwhelmed: "#6E5A8C",
  Energised: "#E07A2F",
  Sad: "#5E7594",
  Peaceful: "#7E8F62",
};

/** Higher on the chart is lighter. */
export const MOOD_LIFT: Record<Mood, number> = {
  Overwhelmed: 0,
  Frustrated: 1,
  Anxious: 2,
  Sad: 3,
  Stressed: 4,
  Energised: 5,
  Hopeful: 6,
  Grateful: 7,
  Calm: 8,
  Peaceful: 9,
};

export const MOOD_VALENCE: Record<Mood, number> = {
  Peaceful: 2,
  Calm: 2,
  Grateful: 2,
  Hopeful: 1,
  Energised: 1,
  Stressed: -1,
  Sad: -1,
  Anxious: -2,
  Frustrated: -2,
  Overwhelmed: -2,
};

export type EntrySource = "voice" | "text" | "sample";
export type ReflectionSource = "local" | "model";
export type RetrievalEngine = "openai-embeddings" | "tfidf";

export type AlternateVerse = {
  verseId: string;
  explanation: string;
  takeaway: string;
  themes: Theme[];
  /** Localized verse meaning for the preferred language, when the model returned one. */
  verseTranslation?: string;
};

export type WidgetClusterItem = {
  verseId: string;
  meaning: string;
  takeaway: string;
};

export type Entry = {
  id: string;
  createdAt: string;
  text: string;
  source: EntrySource;
  durationSec?: number;
  mood: Mood;
  /** Extra emotions for this moment. `mood` stays the primary emotion. */
  moods?: Mood[];
  moodSource: "auto" | "user";
  verseId: string;
  explanation: string;
  takeaway: string;
  themes: Theme[];
  /** Localized verse meaning for the preferred language. Older entries fall back to the English corpus translation. */
  verseTranslation?: string;
  /** English matching copy of the moment, kept so later history can be compared across languages. */
  matchingText?: string;
  reflectionSource: ReflectionSource;
  /** Set when the server chose the verse. Kept off the card the reader sees. */
  retrievalEngine?: RetrievalEngine;
  /** This minute stayed on the phone because the IP had used its live reflections for the day. */
  rateLimited?: boolean;
  /** Two fresh neighbours the reader can swap into the hero card. */
  alternates?: AlternateVerse[];
  /** Five or six relatable shlokas, led by the verse on the card. */
  widgetCluster?: WidgetClusterItem[];
  /** Set when this moment used crisis language. The card then shows real human support. */
  showSupportResources?: boolean;
  /** ISO country used to choose a local helpline, when one is known. */
  supportCountry?: string;
  /** Free-tier moment. The verse stays locked and no paid matching ran. */
  verseLocked?: boolean;
};

export type Speaker = "Krishna" | "Sanjaya" | "Arjuna" | "Dhritarashtra";

export type VerseKind = "guidance" | "narrative";

export type Shloka = {
  id: string;
  chapter: number;
  verse: number;
  speaker: Speaker;
  /** Guidance verses can be matched to a minute. Narrative verses stay in the reader. */
  kind: VerseKind;
  devanagari: string;
  /** Plain English spelling (ASCII, no diacritics) generated from the source IAST. */
  transliteration: string;
  /** Word-divided reading for display. */
  reading: string;
  translation: string;
  themes: Theme[];
  keywords: { term: string; weight: number }[];
  bridge: string;
  practice: string;
  takeaway: string;
  topicFallback: string;
};
