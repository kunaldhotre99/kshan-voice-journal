import { readFile } from "node:fs/promises";
import path from "node:path";
import { matchNeighbourhood, rankGuidanceByScores, selectCandidates, type RecentHero } from "./match";
import type { Neighbourhood } from "./match";
import { GUIDANCE } from "./shlokas";
import type { Shloka } from "./types";

/**
 * Neural nearest neighbour over the 570 guidance verses.
 * A static `data/guidance-embeddings.json` is used when it matches the model.
 * Otherwise the corpus is embedded once per warm server process.
 */

export const DEFAULT_EMBEDDING_MODEL = "text-embedding-3-large";
export const EMBEDDING_DIMENSIONS = 1024;
const CORPUS_TIMEOUT_MS = 12000;
const QUERY_TIMEOUT_MS = 8000;

export type GuidanceEmbeddingFile = {
  model: string;
  dimensions: number;
  quantization: "int8";
  ids: string[];
  /** Absolute max of each raw vector, used to undo int8 quantization. */
  scales: number[];
  /** Base64 row-major int8 values, length = ids.length * dimensions. */
  data: string;
};

type CorpusVectors = {
  key: string;
  model: string;
  dimensions: number;
  ids: string[];
  matrix: Float32Array;
};

export type NeuralMatch = {
  engine: "openai-embeddings";
  neighbourhood: Neighbourhood;
  candidates: Shloka[];
};

type EmbedOptions = {
  apiKey: string;
  model?: string;
  fetchImpl?: typeof fetch;
  signal?: AbortSignal;
  filePath?: string;
  recent?: readonly RecentHero[];
  recentVerseIds?: readonly string[];
};

let memory: CorpusVectors | null = null;
let generation = 0;
const inflight = new Map<string, Promise<CorpusVectors>>();

export function resolveEmbeddingModel(env: Record<string, string | undefined> = process.env): string {
  return env.OPENAI_EMBEDDING_MODEL?.trim() || DEFAULT_EMBEDDING_MODEL;
}

export function defaultEmbeddingPath(): string {
  return path.join(process.cwd(), "data", "guidance-embeddings.json");
}

export function resetEmbeddingCache(): void {
  generation += 1;
  memory = null;
  inflight.clear();
}

/** Translation, plain-English commentary, themes, and keyword tags. No Sanskrit. */
export function guidanceEmbeddingText(verse: Shloka): string {
  const commentary = [verse.bridge, verse.practice, verse.takeaway]
    .map((line) => line.replaceAll("{topic}", verse.topicFallback))
    .join(" ");
  const themes = verse.themes.join(", ");
  const tags = verse.keywords.map((keyword) => keyword.term).filter(Boolean).join(", ");
  return [
    `Bhagavad Gita ${verse.id}. ${verse.translation}`,
    commentary,
    themes ? `Themes: ${themes}.` : "",
    tags ? `Tags: ${tags}.` : "",
  ]
    .filter(Boolean)
    .join(" ");
}

export function packEmbeddingFile(input: {
  model: string;
  dimensions: number;
  ids: string[];
  vectors: ArrayLike<number>[];
}): GuidanceEmbeddingFile {
  const { model, dimensions, ids, vectors } = input;
  if (ids.length !== vectors.length) throw new Error("embeddings count");
  const scales: number[] = [];
  const packed = new Int8Array(ids.length * dimensions);
  for (let row = 0; row < ids.length; row += 1) {
    const vector = vectors[row];
    if (!vector || vector.length !== dimensions) throw new Error("embeddings dim");
    let max = 0;
    for (let dim = 0; dim < dimensions; dim += 1) max = Math.max(max, Math.abs(vector[dim] ?? 0));
    const scale = max || 1;
    scales.push(scale);
    const offset = row * dimensions;
    for (let dim = 0; dim < dimensions; dim += 1) {
      const quantized = Math.round(((vector[dim] ?? 0) / scale) * 127);
      packed[offset + dim] = Math.max(-127, Math.min(127, quantized));
    }
  }
  return {
    model,
    dimensions,
    quantization: "int8",
    ids,
    scales,
    data: Buffer.from(packed).toString("base64"),
  };
}

function idsMatchGuidance(ids: string[]): boolean {
  if (ids.length !== GUIDANCE.length) return false;
  for (let i = 0; i < ids.length; i += 1) {
    if (ids[i] !== GUIDANCE[i]?.id) return false;
  }
  return true;
}

export function decodeEmbeddingFile(file: GuidanceEmbeddingFile): Float32Array {
  if (file.quantization !== "int8") throw new Error("embeddings quantization");
  if (!Array.isArray(file.ids) || !Array.isArray(file.scales) || file.scales.length !== file.ids.length) {
    throw new Error("embeddings shape");
  }
  const packed = Buffer.from(file.data, "base64");
  const count = file.ids.length;
  const dimensions = file.dimensions;
  if (packed.length !== count * dimensions) throw new Error("embeddings length");
  const quant = new Int8Array(packed.buffer, packed.byteOffset, packed.byteLength);
  const matrix = new Float32Array(count * dimensions);
  for (let row = 0; row < count; row += 1) {
    const scale = file.scales[row] || 1;
    const offset = row * dimensions;
    let norm = 0;
    for (let dim = 0; dim < dimensions; dim += 1) {
      const value = (quant[offset + dim] / 127) * scale;
      matrix[offset + dim] = value;
      norm += value * value;
    }
    const denom = Math.sqrt(norm) || 1;
    for (let dim = 0; dim < dimensions; dim += 1) matrix[offset + dim] /= denom;
  }
  return matrix;
}

function normalizeRows(vectors: ArrayLike<number>[], dimensions: number): Float32Array {
  const matrix = new Float32Array(vectors.length * dimensions);
  for (let row = 0; row < vectors.length; row += 1) {
    const vector = vectors[row];
    const offset = row * dimensions;
    let norm = 0;
    for (let dim = 0; dim < dimensions; dim += 1) {
      const value = vector?.[dim] ?? 0;
      matrix[offset + dim] = value;
      norm += value * value;
    }
    const denom = Math.sqrt(norm) || 1;
    for (let dim = 0; dim < dimensions; dim += 1) matrix[offset + dim] /= denom;
  }
  return matrix;
}

function normalizeVector(values: ArrayLike<number>): Float32Array {
  const out = new Float32Array(values.length);
  let norm = 0;
  for (let i = 0; i < values.length; i += 1) {
    out[i] = values[i] ?? 0;
    norm += out[i] * out[i];
  }
  const denom = Math.sqrt(norm) || 1;
  for (let i = 0; i < out.length; i += 1) out[i] /= denom;
  return out;
}

function cosineScores(query: Float32Array, matrix: Float32Array, dimensions: number, count: number): Float32Array {
  const scores = new Float32Array(count);
  for (let row = 0; row < count; row += 1) {
    let dot = 0;
    const offset = row * dimensions;
    for (let dim = 0; dim < dimensions; dim += 1) dot += query[dim] * matrix[offset + dim];
    scores[row] = dot;
  }
  return scores;
}

async function requestEmbeddings(
  inputs: string[],
  options: { apiKey: string; model: string; fetchImpl?: typeof fetch; signal?: AbortSignal },
): Promise<number[][]> {
  const call = options.fetchImpl ?? fetch;
  const response = await call("https://api.openai.com/v1/embeddings", {
    method: "POST",
    signal: options.signal,
    headers: {
      Authorization: `Bearer ${options.apiKey}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      model: options.model,
      dimensions: EMBEDDING_DIMENSIONS,
      input: inputs,
    }),
  });
  if (!response.ok) throw new Error(`embeddings ${response.status}`);
  const payload = (await response.json()) as { data?: Array<{ index?: number; embedding?: unknown }> };
  const data = payload.data;
  if (!Array.isArray(data) || data.length !== inputs.length) throw new Error("embeddings shape");
  const ordered: number[][] = new Array(inputs.length);
  for (const row of data) {
    if (!row || typeof row.index !== "number" || !Array.isArray(row.embedding)) throw new Error("embeddings shape");
    if (row.embedding.length !== EMBEDDING_DIMENSIONS) throw new Error("embeddings dim");
    if (row.embedding.some((value) => typeof value !== "number")) throw new Error("embeddings shape");
    ordered[row.index] = row.embedding as number[];
  }
  if (ordered.some((vector) => !vector)) throw new Error("embeddings index");
  return ordered;
}

async function readStatic(filePath: string, model: string): Promise<CorpusVectors | null> {
  let raw: string;
  try {
    raw = await readFile(filePath, "utf8");
  } catch {
    return null;
  }
  try {
    const parsed = JSON.parse(raw) as GuidanceEmbeddingFile;
    if (parsed.model !== model || parsed.dimensions !== EMBEDDING_DIMENSIONS) return null;
    if (!idsMatchGuidance(parsed.ids)) return null;
    return {
      key: `${model}:${EMBEDDING_DIMENSIONS}`,
      model,
      dimensions: EMBEDDING_DIMENSIONS,
      ids: parsed.ids,
      matrix: decodeEmbeddingFile(parsed),
    };
  } catch {
    return null;
  }
}

export function loadGuidanceEmbeddings(options: EmbedOptions): Promise<CorpusVectors> {
  const model = options.model?.trim() || resolveEmbeddingModel();
  const key = `${model}:${EMBEDDING_DIMENSIONS}`;
  if (memory && memory.key === key) return Promise.resolve(memory);
  const pending = inflight.get(key);
  if (pending) return pending;
  const gen = generation;
  const promise = (async () => {
    const fromFile = await readStatic(options.filePath ?? defaultEmbeddingPath(), model);
    if (fromFile) return fromFile;
    const vectors = await requestEmbeddings(GUIDANCE.map(guidanceEmbeddingText), {
      apiKey: options.apiKey,
      model,
      fetchImpl: options.fetchImpl,
      signal: options.signal ?? AbortSignal.timeout(CORPUS_TIMEOUT_MS),
    });
    if (vectors.length !== GUIDANCE.length) throw new Error("embeddings count");
    return {
      key,
      model,
      dimensions: EMBEDDING_DIMENSIONS,
      ids: GUIDANCE.map((verse) => verse.id),
      matrix: normalizeRows(vectors, EMBEDDING_DIMENSIONS),
    };
  })()
    .then((result) => {
      if (gen === generation) memory = result;
      return result;
    })
    .finally(() => {
      if (inflight.get(key) === promise) inflight.delete(key);
    });
  inflight.set(key, promise);
  return promise;
}

export async function buildGuidanceEmbeddingFile(options: {
  apiKey: string;
  model?: string;
  fetchImpl?: typeof fetch;
  signal?: AbortSignal;
}): Promise<GuidanceEmbeddingFile> {
  const model = options.model?.trim() || resolveEmbeddingModel();
  const vectors = await requestEmbeddings(GUIDANCE.map(guidanceEmbeddingText), {
    apiKey: options.apiKey,
    model,
    fetchImpl: options.fetchImpl,
    signal: options.signal ?? AbortSignal.timeout(CORPUS_TIMEOUT_MS),
  });
  return packEmbeddingFile({
    model,
    dimensions: EMBEDDING_DIMENSIONS,
    ids: GUIDANCE.map((verse) => verse.id),
    vectors,
  });
}

export async function neuralMatch(text: string, options: EmbedOptions): Promise<NeuralMatch> {
  const apiKey = options.apiKey.trim();
  if (!apiKey) throw new Error("missing embeddings key");
  const model = options.model?.trim() || resolveEmbeddingModel();
  // The corpus fetch is shared across requests, so it keeps its own timeout
  // instead of the caller's abort signal.
  const corpus = await loadGuidanceEmbeddings({
    apiKey,
    model,
    fetchImpl: options.fetchImpl,
    filePath: options.filePath,
  });
  const querySignal = options.signal
    ? AbortSignal.any([options.signal, AbortSignal.timeout(QUERY_TIMEOUT_MS)])
    : AbortSignal.timeout(QUERY_TIMEOUT_MS);
  const [query] = await requestEmbeddings([text], {
    apiKey,
    model,
    fetchImpl: options.fetchImpl,
    signal: querySignal,
  });
  const scores = cosineScores(normalizeVector(query), corpus.matrix, corpus.dimensions, corpus.ids.length);
  const ranked = rankGuidanceByScores(scores);
  const matchOptions = { recent: options.recent, recentVerseIds: options.recentVerseIds, ranked };
  return {
    engine: "openai-embeddings",
    neighbourhood: matchNeighbourhood(text, matchOptions),
    candidates: selectCandidates(text, matchOptions),
  };
}
