import { normalize } from "./normalize";
import type { Shloka, Theme } from "./types";

const TOPIC_CUES: Array<{ label: string; pattern: RegExp }> = [
  { label: "the review", pattern: /the review|\breview\b/ },
  { label: "your manager", pattern: /\bmanager\b|\bboss\b/ },
  { label: "the deadline", pattern: /deadline/ },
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

export function excerptOf(text: string): string {
  const clean = text.replace(/\s+/g, " ").trim();
  if (!clean) return "a quiet, unfinished minute";
  if (clean.length <= 220) return clean;
  const cut = clean.slice(0, 217);
  const space = cut.lastIndexOf(" ");
  const trimmed = (space > 120 ? cut.slice(0, space) : cut).trim();
  return `${trimmed}…`;
}

function fill(template: string, topic: string): string {
  return template.replaceAll("{topic}", topic);
}

function openerIndex(text: string): number {
  let hash = 0;
  for (let i = 0; i < text.length; i += 1) hash = (hash + text.charCodeAt(i) * (i + 1)) % 997;
  return hash % 3;
}

export type Reflection = {
  explanation: string;
  takeaway: string;
  topic: string;
  themes: Theme[];
};

export function composeReflection(text: string, verse: Shloka): Reflection {
  const topic = pickTopic(text) ?? verse.topicFallback;
  const excerpt = excerptOf(text);
  const openers = [
    `You said, “${excerpt}”`,
    `This minute was specific: “${excerpt}”`,
    `What you set down was this: “${excerpt}”`,
  ];
  const explanation = `${openers[openerIndex(text)]} ${fill(verse.bridge, topic)} ${fill(verse.practice, topic)}`
    .replace(/\s+/g, " ")
    .trim();
  let takeaway = fill(verse.takeaway, topic).replace(/\s+/g, " ").trim();
  if (takeaway.length > 140) {
    takeaway = fill(verse.takeaway, verse.topicFallback).replace(/\s+/g, " ").trim();
  }
  if (takeaway.length > 140) takeaway = `${takeaway.slice(0, 139).trimEnd()}…`;
  return { explanation, takeaway, topic, themes: verse.themes };
}
