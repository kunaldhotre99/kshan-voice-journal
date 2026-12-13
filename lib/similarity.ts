import { normalize } from "./normalize";
import { GUIDANCE } from "./shlokas";
import type { Shloka, Theme } from "./types";

/**
 * Zero-dependency nearest-neighbour index over every guidance verse.
 * A query is compared with TF-IDF cosine similarity and with a small set of
 * life-situation concept vectors. The lexical matcher adds this boost on top
 * of keyword hits, so a strong keyword match stays first and the neighbours
 * around it still come from the whole library.
 */

const STOP = new Set([
  "about", "after", "again", "also", "and", "are", "because", "been", "before",
  "being", "but", "can", "could", "does", "doing", "for", "from", "had", "has",
  "have", "her", "here", "him", "his", "into", "its", "just", "let", "not",
  "one", "our", "out", "she", "that", "the", "their", "them", "then", "there",
  "these", "they", "this", "those", "through", "was", "were", "what", "when",
  "which", "who", "will", "with", "you", "your",
]);

type Concept = {
  id: string;
  pattern: RegExp;
  themes: Theme[];
  lexicon: string[];
};

const CONCEPTS: Concept[] = [
  {
    id: "exam",
    pattern: /\bexams?\b|\btests?\b|\binterviews?\b|vicroads|licen[cs]e|learner driver|need to pass|driving test|drive test|\bperformance\b|deadlines?|\burgent|\bstudying\b|\bstudies\b|\bstudy\b/,
    themes: ["work", "attachment", "equanimity", "anxiety"],
    lexicon: ["exam", "test", "interview", "outcome", "fruit", "action", "result", "duty", "licence", "license", "pressure", "success", "failure"],
  },
  {
    id: "move",
    pattern: /\bmove\b|\bmoving\b|relocat|transition|new role|new city|\bcareer\b/,
    themes: ["change", "decisions", "work"],
    lexicon: ["move", "change", "path", "duty", "season", "choice"],
  },
  {
    id: "grief",
    pattern: /funeral|\bgrief\b|passed away|miss dad|miss mum|mourning/,
    themes: ["grief"],
    lexicon: ["grief", "death", "funeral", "loss", "mourn"],
  },
  {
    id: "anger",
    pattern: /angry|anger|furious|snapped|\brage\b|temper|resent/,
    themes: ["anger"],
    lexicon: ["anger", "rage", "temper", "heat"],
  },
  {
    id: "burnout",
    pattern: /burnout|overwhelm|exhausted|too much|where to start|everything landed/,
    themes: ["overwhelm", "discipline", "work"],
    lexicon: ["overwhelm", "exhausted", "duty", "rest", "work"],
  },
  {
    id: "relationship",
    pattern: /each other|\bwife\b|\bhusband\b|marriage|\bpartner\b/,
    themes: ["relationships"],
    lexicon: ["friend", "love", "quarrel", "kindness"],
  },
  {
    id: "doubt",
    pattern: /fraud|impostor|imposter|not cut out|self-doubt|\bbeginner\b|not ready/,
    themes: ["self-doubt"],
    lexicon: ["doubt", "fraud", "enemy", "self"],
  },
  {
    id: "discipline",
    pattern: /\bhabit\b|day three|discipline|keep breaking|\bpractice\b/,
    themes: ["discipline"],
    lexicon: ["practice", "habit", "mind", "discipline"],
  },
  {
    id: "gratitude",
    pattern: /grateful|gratitude|thankful|evening walk|contentment|contented|\bfamily\b|\bi love\b|closeness/,
    themes: ["gratitude", "peace"],
    lexicon: ["grateful", "offering", "gift", "peace", "content", "contentment"],
  },
  {
    id: "anxiety",
    pattern: /anxious|anxiety|mind racing|3am|cannot sleep|worried|worry/,
    themes: ["anxiety"],
    lexicon: ["mind", "racing", "worry", "restless", "sleep"],
  },
];

type Posting = { doc: number; weight: number };

type Index = {
  idf: Map<string, number>;
  postings: Map<string, Posting[]>;
  docNorms: Float64Array;
  conceptWeights: Array<Map<string, number>>;
  conceptNorms: Float64Array;
};

let cached: Index | null = null;

function tokensOf(text: string): string[] {
  return normalize(text)
    .split(" ")
    .filter((word) => word.length >= 3 && !STOP.has(word));
}

function verseDocument(verse: Shloka): string {
  const keywords = verse.keywords.map((keyword) => keyword.term).join(" ");
  return `${verse.translation} ${verse.themes.join(" ")} ${keywords} ${verse.bridge} ${verse.takeaway}`;
}

function buildIndex(): Index {
  const docs = GUIDANCE.map((verse) => tokensOf(verseDocument(verse)));
  const df = new Map<string, number>();
  for (const doc of docs) {
    for (const term of new Set(doc)) df.set(term, (df.get(term) ?? 0) + 1);
  }
  const total = docs.length;
  const idf = new Map<string, number>();
  for (const [term, count] of df) idf.set(term, Math.log((total + 1) / (count + 1)) + 1);

  const postings = new Map<string, Posting[]>();
  const docNorms = new Float64Array(total);
  docs.forEach((doc, index) => {
    const tf = new Map<string, number>();
    for (const term of doc) tf.set(term, (tf.get(term) ?? 0) + 1);
    let maxTf = 1;
    for (const count of tf.values()) maxTf = Math.max(maxTf, count);
    let norm = 0;
    for (const [term, count] of tf) {
      const weight = (0.5 + 0.5 * (count / maxTf)) * (idf.get(term) ?? 1);
      const list = postings.get(term);
      if (list) list.push({ doc: index, weight });
      else postings.set(term, [{ doc: index, weight }]);
      norm += weight * weight;
    }
    docNorms[index] = Math.sqrt(norm);
  });

  const conceptWeights = GUIDANCE.map((verse) => {
    const doc = normalize(verseDocument(verse));
    const weights = new Map<string, number>();
    for (const concept of CONCEPTS) {
      let weight = 0;
      for (const theme of verse.themes) {
        if (concept.themes.includes(theme)) weight += 1;
      }
      for (const word of concept.lexicon) {
        if (doc.includes(word)) weight += 0.35;
      }
      if (weight > 0) weights.set(concept.id, weight);
    }
    return weights;
  });
  const conceptNorms = new Float64Array(conceptWeights.length);
  conceptWeights.forEach((weights, index) => {
    let norm = 0;
    for (const weight of weights.values()) norm += weight * weight;
    conceptNorms[index] = Math.sqrt(norm);
  });

  return { idf, postings, docNorms, conceptWeights, conceptNorms };
}

function index(): Index {
  if (!cached) cached = buildIndex();
  return cached;
}

function cosineQuery(text: string, table: Index): Float64Array {
  const scores = new Float64Array(GUIDANCE.length);
  const docTokens = tokensOf(text);
  if (docTokens.length === 0) return scores;
  const tf = new Map<string, number>();
  for (const term of docTokens) tf.set(term, (tf.get(term) ?? 0) + 1);
  let maxTf = 1;
  for (const count of tf.values()) maxTf = Math.max(maxTf, count);
  const query = new Map<string, number>();
  let norm = 0;
  for (const [term, count] of tf) {
    const weight = (0.5 + 0.5 * (count / maxTf)) * (table.idf.get(term) ?? Math.log(GUIDANCE.length + 1) + 1);
    query.set(term, weight);
    norm += weight * weight;
  }
  const queryNorm = Math.sqrt(norm);
  if (queryNorm === 0) return scores;
  const dots = new Float64Array(GUIDANCE.length);
  for (const [term, weight] of query) {
    const list = table.postings.get(term);
    if (!list) continue;
    for (const posting of list) dots[posting.doc] += posting.weight * weight;
  }
  for (let i = 0; i < scores.length; i += 1) {
    const denom = queryNorm * table.docNorms[i];
    scores[i] = denom > 0 ? dots[i] / denom : 0;
  }
  return scores;
}

function conceptQuery(text: string, table: Index): Float64Array {
  const scores = new Float64Array(GUIDANCE.length);
  const normText = normalize(text);
  const query = new Map<string, number>();
  for (const concept of CONCEPTS) {
    let weight = 0;
    if (concept.pattern.test(normText)) weight += 2;
    for (const word of concept.lexicon) {
      if (normText.includes(word)) weight += 0.4;
    }
    if (weight > 0) query.set(concept.id, weight);
  }
  if (query.size === 0) return scores;
  let norm = 0;
  for (const weight of query.values()) norm += weight * weight;
  const queryNorm = Math.sqrt(norm);
  for (let i = 0; i < GUIDANCE.length; i += 1) {
    let dot = 0;
    const weights = table.conceptWeights[i];
    for (const [id, weight] of query) dot += weight * (weights.get(id) ?? 0);
    const denom = queryNorm * table.conceptNorms[i];
    scores[i] = denom > 0 ? dot / denom : 0;
  }
  return scores;
}

/** Small additive boost, aligned with `GUIDANCE`. Keyword hits stay decisive. */
export function neighbourBoost(text: string): Float64Array {
  const table = index();
  const lexical = cosineQuery(text, table);
  const concepts = conceptQuery(text, table);
  const boost = new Float64Array(GUIDANCE.length);
  for (let i = 0; i < boost.length; i += 1) boost[i] = lexical[i] * 4 + concepts[i] * 3;
  return boost;
}
