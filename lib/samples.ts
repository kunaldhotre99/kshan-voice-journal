import type { Mood } from "./types";

export type SampleMinute = {
  id: string;
  label: string;
  detail: string;
  text: string;
};

export const SAMPLE_MINUTES: SampleMinute[] = [
  {
    id: "work",
    label: "The review moved",
    detail: "Work, and the result",
    text: "I stayed late again trying to finish the deck before the review. My manager will probably change half of it anyway, and I can't stop thinking about whether it was good enough.",
  },
  {
    id: "night",
    label: "Awake at 3am",
    detail: "A racing mind",
    text: "I woke up at 3am with my mind racing about everything I haven't done. My chest feels tight and I can't tell what's actually urgent.",
  },
  {
    id: "snap",
    label: "After we snapped",
    detail: "The two of you",
    text: "We snapped at each other over something small this morning and I haven't been able to let it go. I miss how easy we used to be.",
  },
  {
    id: "walk",
    label: "The evening walk",
    detail: "A small good thing",
    text: "The evening walk with her was quiet and good. I feel grateful that not every day has to be a problem to solve.",
  },
];

export type HistorySeed = {
  daysAgo: number;
  hour: number;
  text: string;
  expectMood: Mood;
};

/** Fourteen realistic days, oldest first. expectMood is the spec the tagger must meet; it is not written into the saved entry. */
export const SAMPLE_HISTORY: HistorySeed[] = [
  { daysAgo: 13, hour: 8, expectMood: "Calm", text: "I felt calm this morning. Tea, a slow start, nothing pulling at me." },
  { daysAgo: 12, hour: 18, expectMood: "Stressed", text: "The deadline moved up and I worked through lunch. My shoulders have not come down." },
  { daysAgo: 11, hour: 3, expectMood: "Anxious", text: "I woke anxious at 3am and could not slow my mind. Too many what-ifs." },
  { daysAgo: 10, hour: 16, expectMood: "Frustrated", text: "I am frustrated with how the meeting went. I snapped and I am still hot about it." },
  { daysAgo: 9, hour: 12, expectMood: "Hopeful", text: "A small hope today. The conversation with my sister was kinder than I expected." },
  { daysAgo: 8, hour: 19, expectMood: "Overwhelmed", text: "Everything landed at once — inbox, school forms, the leaking tap. I feel overwhelmed." },
  { daysAgo: 7, hour: 15, expectMood: "Grateful", text: "I am grateful she saved me the last piece of mango. Such a small thing, and it changed the afternoon." },
  { daysAgo: 6, hour: 21, expectMood: "Sad", text: "I miss Dad tonight. The house is loud, and still his chair feels empty." },
  { daysAgo: 5, hour: 7, expectMood: "Energised", text: "I woke with real energy, went for a run, and I want to aim it at one piece of work." },
  { daysAgo: 4, hour: 18, expectMood: "Peaceful", text: "I sat outside at dusk and felt peaceful. The day can end without me finishing it." },
  { daysAgo: 3, hour: 22, expectMood: "Anxious", text: "Anxious about tomorrow's presentation. My chest is tight and I keep imagining it going wrong." },
  { daysAgo: 2, hour: 11, expectMood: "Stressed", text: "Stressed about money again. The invoice is late and I do not want to ask." },
  { daysAgo: 1, hour: 20, expectMood: "Grateful", text: "We laughed in the kitchen and I feel grateful we found our way back." },
  { daysAgo: 0, hour: 9, expectMood: "Hopeful", text: "I am hopeful about the choice I made. It is not the safe one, and it still feels like mine." },
];
