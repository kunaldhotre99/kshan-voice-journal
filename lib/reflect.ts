import { containsVerbatimPassage } from "./guard";
import { normalize } from "./normalize";
import { detectsAcuteDistress } from "./safety";
import type { ReflectionSource, RetrievalEngine, Shloka, Theme } from "./types";

const TOPIC_CUES: Array<{ label: string; pattern: RegExp }> = [
  { label: "the driving test", pattern: /vicroads|drive test|driving test|learner driver|driving licen/ },
  { label: "the exam", pattern: /\bexams?\b|\binterviews?\b|need to pass|\btests?\b|\bstudying\b|\bstudies\b|\bstudy\b/ },
  { label: "the review", pattern: /the review|\breview\b/ },
  { label: "your manager", pattern: /\bmanager\b|\bboss\b/ },
  { label: "the deadline", pattern: /deadlines?/ },
  { label: "the diagnosis", pattern: /diagnosis/ },
  { label: "money", pattern: /invoice|\brent\b|\bmoney\b|\bbills\b/ },
  { label: "your father", pattern: /miss dad|\bfather\b/ },
  { label: "the funeral", pattern: /funeral/ },
  { label: "the loss", pattern: /passed away|\bgrief\b/ },
  { label: "the argument", pattern: /snapped|argument|\bfought\b/ },
  { label: "the two of you", pattern: /each other|\bwife\b|\bhusband\b|marriage/ },
  { label: "the walk", pattern: /\bwalk\b/ },
  { label: "what woke you", pattern: /3am|3 am|woke up/ },
  { label: "the habit", pattern: /habit|day three/ },
  { label: "the choice", pattern: /decision|\bchoose\b|\bchoice\b/ },
  { label: "the list", pattern: /where to start|on the list|everything landed/ },
  { label: "work", pattern: /\bwork\b|\bjob\b/ },
];

export function pickTopic(text: string): string | null {
  const norm = normalize(text);
  for (const cue of TOPIC_CUES) {
    if (cue.pattern.test(norm)) return cue.label;
  }
  return null;
}

function fill(template: string, topic: string): string {
  return template.replaceAll("{topic}", topic);
}

/**
 * Editorial dashes read as generated prose. Turn them into a comma, a sentence
 * break, or "to" for a numeric range, and leave ordinary hyphens alone.
 */
export function humanizeDashes(input: string): string {
  if (!/[\u2014\u2013]/.test(input)) return input;
  return input
    .split(/(\n)/)
    .map((part) => (part === "\n" ? part : humanizeDashLine(part)))
    .join("");
}

function humanizeDashLine(line: string): string {
  let out = "";
  for (let index = 0; index < line.length; index += 1) {
    const char = line[index];
    if (char !== "\u2014" && char !== "\u2013") {
      out += char;
      continue;
    }
    const before = out.replace(/[ \t]+$/, "");
    let nextIndex = index + 1;
    while (nextIndex < line.length && /[ \t]/.test(line[nextIndex] ?? "")) nextIndex += 1;
    const next = line[nextIndex] ?? "";
    const prev = before.slice(-1);
    if (!before || !next) {
      out = before;
      index = nextIndex - 1;
      continue;
    }
    let replacement = ", ";
    if (/[.!?,;:]/.test(prev)) replacement = " ";
    else if (/\d/.test(prev) && /\d/.test(next)) replacement = " to ";
    else if (/[A-Z]/.test(next)) replacement = ". ";
    out = before + replacement;
    index = nextIndex - 1;
  }
  return out
    .replace(/[ \t]{2,}/g, " ")
    .replace(/[ \t]+([,.;:!?])/g, "$1")
    .replace(/([.!?])\s*,/g, "$1 ")
    .replace(/,\s*,+/g, ", ")
    .replace(/\.\s*\./g, ".")
    .trim();
}

/**
 * A short situational sentence in our own words.
 * It names what the minute is about and does not paste the raw entry.
 */
export function describeSituation(text: string): string {
  const norm = normalize(text);

  if (/vicroads|drive test|driving test|learner driver|driving licen/.test(norm)) {
    return "A driving test is close, and the licence is tied to a move and to work that depends on passing. The pressure is real. The result is being asked to carry more than the drive in front of you.";
  }
  if (/\bexams?\b|\binterviews?\b|need to pass|\bstudying\b|\bstudies\b|\bstudy\b/.test(norm)) {
    return "An exam is close, and passing has started to feel like the only door. What you can actually do is smaller, and more yours, than the outcome you are holding.";
  }
  if (/\bmanager\b/.test(norm) && /review/.test(norm)) {
    const opening = /\bstayed\b/.test(norm)
      ? "You stayed with the work ahead of the review"
      : "The review is still ahead of you";
    return `${opening}, and your manager is still in the picture. Whether it was good enough has started to feel larger than the work itself.`;
  }
  if (/mind racing|\b3am\b|3 am|woke up at/.test(norm)) {
    if (/racing/.test(norm)) {
      return "Your mind is racing, and it is hard to tell which unfinished thing is actually urgent.";
    }
    return "You are awake when you meant to be asleep, and it is hard to tell which unfinished thing is actually urgent.";
  }
  if (/\bsnapped\b/.test(norm)) {
    return "You snapped, and it is still with you. The words came out hotter than the moment called for.";
  }
  if (/\bwalk\b/.test(norm) && /evening|grateful/.test(norm)) {
    return "The evening was quiet and good, and the walk did not need to solve anything. Gratitude is already enough for this minute.";
  }
  if (/funeral|passed away|miss dad|\bgrief\b/.test(norm)) {
    return "Someone you love is missing from the ordinary parts of the day, and the missing keeps arriving in the middle of small things.";
  }
  if (/furious|message i regret|so angry|lost my temper/.test(norm)) {
    return "The heat rose, and something was said or sent that you already wish you could take back. Judgment left for a moment.";
  }
  if (/fraud|impostor|imposter|not cut out/.test(norm)) {
    return "People around you look sure, and a voice in you is calling you a fraud. That voice is not the whole of the work.";
  }
  if (/diagnosis|\bafraid\b|\bscared\b|\bterrified\b/.test(norm)) {
    return "Fear is here about what a hard unknown will do to ordinary days. The fear is information. It is not a command.";
  }
  if (/where to start|too much on the list|overwhelm|everything landed/.test(norm)) {
    return "Too much landed at once, and the first step is hard to see. The pile is real. The next action is smaller than the pile.";
  }
  if (/habit|day three|discipline/.test(norm)) {
    return "A habit broke again, and starting over feels thinner each time. Coming back is still the practice, including on the day it fails.";
  }
  if (/nothing is wrong|peaceful|at dusk|at peace/.test(norm)) {
    return "Nothing is wrong in this minute. The quiet does not need to be improved.";
  }
  if (/invoice|\brent\b|\bmoney\b|\bbills\b/.test(norm)) {
    return "Money is tight, and asking for what is owed feels heavier than the sum. The worry is practical, and it is still only one part of the day.";
  }
  if (/comparing my path|friend's career/.test(norm)) {
    return "Someone else's path looks cleaner from here, and your own looks unfinished beside it. Comparison is loud. It is not a map.";
  }
  if (/decision|\bchoose\b|\bchoice\b|waiting for certainty/.test(norm)) {
    return "A choice has been turning over, and certainty is not arriving on its own. It can be made with the light you already have.";
  }
  if (/deadlines?/.test(norm)) {
    return "A deadline moved, and the rush is still in the body. The work is real. The panic does not have to set the standard.";
  }
  if (/procrastinat|putting off|\bput off\b/.test(norm)) {
    return "You have been putting this off, and the delay is starting to weigh more than the task itself.";
  }

  const topic = pickTopic(text);
  if (topic) return `What is asking for attention is ${topic}.`;
  return "This minute is particular, even if it is small.";
}

export type Reflection = {
  explanation: string;
  takeaway: string;
  topic: string;
  themes: Theme[];
};

function plainAngle(verse: Shloka, topic: string, slot: number): string {
  const takeaway = verse.takeaway.replace(/\s+/g, " ").trim();
  const safe = containsVerbatimPassage(takeaway, verse.translation)
    ? fill(verse.practice, topic)
    : takeaway;
  if (slot === 1) return `Bhagavad Gita ${verse.id} meets ${topic} with this line: ${safe}`;
  if (slot === 2) return `Bhagavad Gita ${verse.id} keeps ${topic} beside this line: ${safe}`;
  return `Bhagavad Gita ${verse.id} offers this for ${topic}: ${safe}`;
}

function alternateLead(topic: string, slot: number): string {
  if (slot === 1) return `Another angle on ${topic} does not have to repeat the first advice.`;
  return `A third reading of ${topic} looks at the same minute from a different side.`;
}

function practiceLine(text: string, verse: Shloka, topic: string): string {
  const norm = normalize(text);
  if (verse.id === "2.47" && /vicroads|drive test|driving test|learner driver|driving licen/.test(norm)) {
    return "The drive in front of you only has to be honest. It does not have to secure the licence, the move, or how the result comes back.";
  }
  if (verse.id === "2.47" && /\bexams?\b|\binterviews?\b|need to pass|\bstudying\b|\bstudies\b/.test(norm)) {
    return "The action in front of you only has to be honest. It does not have to secure the outcome, or how it will be received.";
  }
  if (verse.id === "6.5" && !/fraud|impostor|imposter|not cut out/.test(norm)) {
    return `About ${topic}, do not side with the part of you that says you are not ready. Lift the next honest action, and leave the verdict outside this minute.`;
  }
  return fill(verse.practice, topic);
}

function distressReflection(verse: Shloka): Reflection {
  const teaching = verse.takeaway.replace(/\s+/g, " ").trim();
  const explanation = humanizeDashes(
    `This minute is heavier than a plan can hold. Bhagavad Gita ${verse.id} stays with that weight and does not try to manage it. ${teaching}`,
  );
  let takeaway = humanizeDashes(teaching);
  if (takeaway.length > 140) takeaway = `${takeaway.slice(0, 139).trimEnd()}…`;
  return { explanation, takeaway, topic: verse.topicFallback, themes: verse.themes };
}

export function composeReflection(
  text: string,
  verse: Shloka,
  slot = 0,
  continuity?: string,
  distress = detectsAcuteDistress(text),
): Reflection {
  if (distress) return distressReflection(verse);
  const topic = pickTopic(text) ?? verse.topicFallback;
  const place = ((slot % 3) + 3) % 3;
  const bridge = fill(verse.bridge, topic);
  const plain = bridge.startsWith(`Bhagavad Gita ${verse.id} is the line for this minute.`);
  const angle = plain ? plainAngle(verse, topic, place) : bridge;
  const lead = place === 0 ? (continuity?.trim() || describeSituation(text)) : alternateLead(topic, place);
  const opening = lead;
  const close = plain ? fill(verse.practice, topic) : practiceLine(text, verse, topic);
  const translation = verse.translation.replace(/\s+/g, " ").trim();
  let explanation = humanizeDashes(`${opening} ${angle} ${close}`.replace(/\s+/g, " ").trim());
  if (translation.length >= 24) explanation = humanizeDashes(explanation.replace(translation, "").replace(/\s+/g, " ").trim());
  let takeaway = humanizeDashes(fill(verse.takeaway, topic).replace(/\s+/g, " ").trim());
  if (takeaway.length > 140) {
    takeaway = humanizeDashes(fill(verse.takeaway, verse.topicFallback).replace(/\s+/g, " ").trim());
  }
  if (takeaway.length > 140) takeaway = `${takeaway.slice(0, 139).trimEnd()}…`;
  return { explanation, takeaway, topic, themes: verse.themes };
}

/** Shown under the verse when this IP has used its live reflections for the day. */
export const RATE_LIMIT_NOTE =
  "Today's reflections are full, so this one was written on this phone.";

export function reflectionSourceLine(source: ReflectionSource, _retrieval?: RetrievalEngine | null): string {
  if (source === "model") return "A verse from the Gita, written for this moment.";
  return "A verse from the Gita, kept on this phone.";
}
