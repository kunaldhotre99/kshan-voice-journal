import { mkdtemp, writeFile } from "node:fs/promises";
import os from "node:os";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { POST } from "@/app/api/reflect/route";
import {
  buildGuidanceEmbeddingFile,
  decodeEmbeddingFile,
  EMBEDDING_DIMENSIONS,
  guidanceEmbeddingText,
  loadGuidanceEmbeddings,
  neuralMatch,
  packEmbeddingFile,
  resetEmbeddingCache,
} from "@/lib/embeddings";
import { containsVerbatimPassage } from "@/lib/guard";
import { applyModelReflection, createLocalEntry } from "@/lib/entries";
import { selectCandidates } from "@/lib/match";
import { reflectionSourceLine } from "@/lib/reflect";
import { getShloka, GUIDANCE, SHLOKAS } from "@/lib/shlokas";

const JOURNAL = "I feel restless in the garden before sunrise and cannot settle.";
const EXPLANATION =
  "The garden before sunrise feels restless, and settling will not come by force. Stay with the one act this minute actually holds, and leave the rest of the day outside your worth.";
const TAKEAWAY = "Stay with the garden, and let the rest of the morning wait.";
const DIM = EMBEDDING_DIMENSIONS;
const MISSING = path.join(os.tmpdir(), "kshan-guidance-embeddings-missing.json");
const LADDER = ["2.47", "2.48", "6.5", "3.8", "6.26", "12.13", "4.10", "18.63", "2.14", "6.35", "9.22", "3.35", "5.10", "2.50", "2.56", "3.19"];

const ENV_KEYS = ["OPENAI_API_KEY", "OPENAI_MODEL", "OPENAI_EMBEDDING_MODEL", "GEMINI_API_KEY", "XAI_API_KEY"] as const;
const savedEnv = Object.fromEntries(ENV_KEYS.map((key) => [key, process.env[key]])) as Partial<
  Record<(typeof ENV_KEYS)[number], string | undefined>
>;

function restoreEnv() {
  for (const key of ENV_KEYS) {
    if (savedEnv[key] === undefined) delete process.env[key];
    else process.env[key] = savedEnv[key];
  }
  resetEmbeddingCache();
  vi.unstubAllGlobals();
}

function vectorFor(id: string): number[] {
  const vector = new Array<number>(DIM).fill(0);
  const rank = LADDER.indexOf(id);
  if (rank === -1) {
    let hash = 0;
    for (let i = 0; i < id.length; i += 1) hash = (hash * 33 + id.charCodeAt(i)) >>> 0;
    vector[20 + (hash % (DIM - 20))] = 1;
    return vector;
  }
  const closeness = 1 - rank * 0.04;
  vector[0] = closeness;
  vector[1 + rank] = Math.sqrt(Math.max(0, 1 - closeness * closeness));
  return vector;
}

function queryVector(): number[] {
  const vector = new Array<number>(DIM).fill(0);
  vector[0] = 1;
  return vector;
}

function embeddingResponse(inputs: string[], model: string) {
  return Response.json({
    model,
    data: inputs.map((input, index) => {
      const id = /^Bhagavad Gita (\d+\.\d+)/.exec(input)?.[1];
      return { object: "embedding", index, embedding: id ? vectorFor(id) : queryVector() };
    }),
  });
}

function chatResponse(verseId: string, alternateIds: string[]) {
  return Response.json({
    choices: [
      {
        message: {
          content: JSON.stringify({
            verseId,
            reflection: EXPLANATION,
            takeaway: TAKEAWAY,
            mood: "Anxious",
            alternates: [
              {
                verseId: alternateIds[0],
                reflection:
                  "Restlessness in the garden can be met without turning sunrise into a task list. The mind may keep moving. You can still choose one small act and let the rest of the morning arrive on its own.",
                takeaway: "Let the garden stay a garden, and pick only one next act.",
              },
              {
                verseId: alternateIds[1],
                reflection:
                  "Before sunrise the garden does not need a verdict. Settling is not the same as finishing every worry. Stand with the minute you have, and leave the fear of an unfinished day outside it.",
                takeaway: "The garden before sunrise only asks for this one minute.",
              },
            ],
          }),
        },
      },
    ],
  });
}

function request(text: string, recent: Array<string | { verseId: string; daysAgo: number }> = []) {
  const recentVerseIds = recent.filter((item): item is string => typeof item === "string");
  const detailed = recent.filter((item): item is { verseId: string; daysAgo: number } => typeof item !== "string");
  return new Request("http://local/api/reflect", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ text, recentVerseIds, recent: detailed }),
  });
}

describe("openai neural neighbours", () => {
  beforeEach(() => {
    restoreEnv();
    delete process.env.GEMINI_API_KEY;
    delete process.env.XAI_API_KEY;
    delete process.env.OPENAI_MODEL;
    delete process.env.OPENAI_EMBEDDING_MODEL;
  });

  afterEach(() => {
    restoreEnv();
  });

  it("batch-embeds every guidance verse once and reuses the cache", async () => {
    process.env.OPENAI_API_KEY = "sk-test";
    let corpus = 0;
    let queries = 0;
    const prompted: string[] = [];
    const shortlists: string[][] = [];
    vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const body = JSON.parse(String(init?.body ?? "{}")) as {
        model?: string;
        dimensions?: number;
        input?: string | string[];
        messages?: Array<{ content?: string }>;
      };
      if (url.includes("/embeddings")) {
        const inputs = Array.isArray(body.input) ? body.input : [body.input ?? ""];
        expect(body.model).toBe("text-embedding-3-large");
        expect(body.dimensions).toBe(1024);
        if (inputs.length > 1) {
          corpus += 1;
          expect(inputs).toHaveLength(570);
          expect(GUIDANCE).toHaveLength(570);
          expect(inputs).toEqual(GUIDANCE.map(guidanceEmbeddingText));
          const narrative = new Set(SHLOKAS.filter((verse) => verse.kind === "narrative").map((verse) => verse.id));
          expect(narrative.size).toBeGreaterThan(0);
          for (const row of inputs) {
            const id = /^Bhagavad Gita (\d+\.\d+)/.exec(row)?.[1] ?? "";
            expect(narrative.has(id)).toBe(false);
            expect(getShloka(id)?.kind).toBe("guidance");
          }
        } else {
          queries += 1;
        }
        return embeddingResponse(inputs, body.model ?? "");
      }
      const rawUser = body.messages?.[1]?.content ?? "{}";
      prompted.push(rawUser);
      const user = JSON.parse(rawUser) as { candidates?: Array<{ id: string }> };
      const candidates = user.candidates ?? [];
      shortlists.push(candidates.map((item) => item.id));
      expect(candidates.length).toBeGreaterThanOrEqual(12);
      expect(candidates.length).toBeLessThanOrEqual(15);
      expect(candidates.every((item) => getShloka(item.id)?.kind === "guidance")).toBe(true);
      const primary = candidates[0]?.id ?? "2.47";
      const alternateIds = candidates.map((item) => item.id).filter((id) => id !== primary).slice(0, 2);
      return chatResponse(primary, alternateIds);
    });

    const first = await POST(request(JOURNAL));
    const second = await POST(request(JOURNAL));
    expect(first.status).toBe(200);
    expect(second.status).toBe(200);
    expect(corpus).toBe(1);
    expect(queries).toBe(2);

    const fresh = (await first.json()) as {
      retrievalEngine: string;
      model: string;
      verseId: string;
      explanation: string;
      takeaway: string;
      alternateIds: string[];
      alternates: Array<{ verseId: string; explanation: string; takeaway: string }>;
      clusterIds: string[];
    };
    expect(fresh.retrievalEngine).toBe("openai-embeddings");
    expect(fresh.model).toBe("gpt-6.1-sol");
    expect(fresh.verseId).toBe("2.47");
    expect(fresh.alternates).toHaveLength(2);
    expect(fresh.alternateIds).toEqual(fresh.alternates.map((note) => note.verseId));
    expect(new Set([fresh.verseId, ...fresh.alternateIds]).size).toBe(3);
    const trio = [
      { verseId: fresh.verseId, explanation: fresh.explanation, takeaway: fresh.takeaway },
      ...fresh.alternates,
    ];
    expect(new Set(trio.map((note) => note.explanation.slice(0, 40))).size).toBe(3);
    expect(new Set(trio.map((note) => note.takeaway)).size).toBe(3);
    for (const note of trio) {
      const verse = getShloka(note.verseId)!;
      expect(verse.kind).toBe("guidance");
      expect(containsVerbatimPassage(note.explanation, verse.translation)).toBe(false);
    }
    expect(fresh.clusterIds[0]).toBe(fresh.verseId);
    expect(fresh.clusterIds).toEqual(expect.arrayContaining(fresh.alternateIds));
    expect(new Set(fresh.clusterIds).size).toBe(6);
    expect(new Set(fresh.clusterIds.map((id) => getShloka(id)?.chapter)).size).toBeGreaterThanOrEqual(3);
    expect(fresh.alternateIds.every((id) => id !== fresh.verseId)).toBe(true);

    const cooled = await POST(request(JOURNAL, ["2.47", "2.48", "6.5"]));
    expect(cooled.status).toBe(200);
    expect(corpus).toBe(1);
    expect(queries).toBe(3);
    const skipped = (await cooled.json()) as { verseId: string; alternateIds: string[]; clusterIds: string[] };
    expect(skipped.verseId).toBe("2.47");
    expect(skipped.clusterIds[0]).toBe("2.47");
    expect(shortlists[2]).toEqual(shortlists[0]);
    expect(shortlists[2]?.[0]).toBe("2.47");
    expect(shortlists[2]).toEqual(expect.arrayContaining(["2.47", "2.48", "6.5"]));
    const note = prompted[2] ?? "";
    expect(note).toContain("Recently shown hero verses (for context only, NOT a ban): 2.47 (today), 2.48 (1 day ago), 6.5 (2 days ago).");
    expect(note).toContain("Prefer a fresh angle from the candidates when another verse fits the user's situation just as well.");
    expect(note).toContain("you may still choose it as the primary verse or include it as one of the two alternates.");

    const aged = await POST(request(JOURNAL, [{ verseId: "2.47", daysAgo: 0 }, { verseId: "3.8", daysAgo: 3 }]));
    expect(aged.status).toBe(200);
    const returned = (await aged.json()) as { verseId: string };
    expect(returned.verseId).toBe("2.47");
    expect(prompted[3]).toContain("2.47 (today)");
    expect(prompted[3]).toContain("3.8 (3 days ago)");
    expect(shortlists[3]).toEqual(shortlists[0]);
  });

  it("deduplicates an in-flight corpus embed", async () => {
    let corpus = 0;
    let release: () => void = () => {};
    const gate = new Promise<void>((resolve) => {
      release = resolve;
    });
    const fetchImpl: typeof fetch = async (_input, init) => {
      const body = JSON.parse(String(init?.body ?? "{}")) as { input?: string | string[]; model?: string };
      const inputs = Array.isArray(body.input) ? body.input : [body.input ?? ""];
      if (inputs.length > 1) {
        corpus += 1;
        await gate;
      }
      return embeddingResponse(inputs, body.model ?? "text-embedding-3-large");
    };
    const first = loadGuidanceEmbeddings({ apiKey: "sk-test", fetchImpl, filePath: MISSING });
    const second = loadGuidanceEmbeddings({ apiKey: "sk-test", fetchImpl, filePath: MISSING });
    await vi.waitFor(() => expect(corpus).toBe(1));
    release();
    const [left, right] = await Promise.all([first, second]);
    expect(left).toBe(right);
    expect(corpus).toBe(1);
    expect(left.ids).toHaveLength(570);
  });

  it("reads a quantized static file instead of embedding the corpus again", async () => {
    const dir = await mkdtemp(path.join(os.tmpdir(), "kshan-emb-"));
    const filePath = path.join(dir, "guidance-embeddings.json");
    const file = packEmbeddingFile({
      model: "text-embedding-3-large",
      dimensions: DIM,
      ids: GUIDANCE.map((verse) => verse.id),
      vectors: GUIDANCE.map((verse) => vectorFor(verse.id)),
    });
    await writeFile(filePath, JSON.stringify(file));
    const matrix = decodeEmbeddingFile(file);
    expect(matrix.length).toBe(570 * DIM);

    let corpus = 0;
    const fetchImpl: typeof fetch = async (_input, init) => {
      const body = JSON.parse(String(init?.body ?? "{}")) as { input?: string | string[]; model?: string };
      const inputs = Array.isArray(body.input) ? body.input : [body.input ?? ""];
      if (inputs.length > 1) corpus += 1;
      return embeddingResponse(inputs, "text-embedding-3-large");
    };
    const ranked = await neuralMatch(JOURNAL, { apiKey: "sk-test", fetchImpl, filePath });
    expect(corpus).toBe(0);
    expect(ranked.engine).toBe("openai-embeddings");
    expect(ranked.neighbourhood.primary.id).toBe("2.47");
    expect(ranked.neighbourhood.alternates.map((verse) => verse.id)).toEqual(["2.48", "6.5"]);
    expect(ranked.neighbourhood.cluster).toHaveLength(6);
    expect(ranked.candidates.length).toBeGreaterThanOrEqual(12);
    expect(ranked.candidates.every((verse) => verse.kind === "guidance")).toBe(true);
  });

  it("honours OPENAI_EMBEDDING_MODEL when baking and when calling the API", async () => {
    process.env.OPENAI_EMBEDDING_MODEL = "text-embedding-3-small";
    const fetchImpl: typeof fetch = async (_input, init) => {
      const body = JSON.parse(String(init?.body ?? "{}")) as { model?: string; dimensions?: number; input?: string[] };
      expect(body.model).toBe("text-embedding-3-small");
      expect(body.dimensions).toBe(1024);
      const inputs = body.input ?? [];
      return embeddingResponse(inputs, body.model ?? "");
    };
    const baked = await buildGuidanceEmbeddingFile({ apiKey: "sk-test", fetchImpl });
    expect(baked.model).toBe("text-embedding-3-small");
    expect(baked.dimensions).toBe(1024);
    expect(baked.quantization).toBe("int8");
    expect(baked.ids).toEqual(GUIDANCE.map((verse) => verse.id));
    expect(baked.ids).not.toContain("1.1");
    expect(getShloka("1.1")?.kind).toBe("narrative");
  });

  it("falls back to tf-idf when the key is missing or the embeddings call fails", async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal("fetch", fetchMock);
    const offline = await POST(request(JOURNAL));
    expect(offline.status).toBe(200);
    expect(await offline.json()).toEqual({ fallback: true, reason: "no_key", retrievalEngine: "tfidf" });
    expect(fetchMock).not.toHaveBeenCalled();

    process.env.OPENAI_API_KEY = "sk-test";
    let sawEmbeddings = false;
    let chatCandidates: string[] = [];
    vi.stubGlobal("fetch", async (input: RequestInfo | URL, init?: RequestInit) => {
      const url = String(input);
      const body = JSON.parse(String(init?.body ?? "{}")) as { messages?: Array<{ content?: string }> };
      if (url.includes("/embeddings")) {
        sawEmbeddings = true;
        return new Response("timeout", { status: 504 });
      }
      const user = JSON.parse(body.messages?.[1]?.content ?? "{}") as { candidates?: Array<{ id: string }> };
      chatCandidates = (user.candidates ?? []).map((item) => item.id);
      const primary = chatCandidates[0] ?? "2.47";
      return chatResponse(primary, chatCandidates.filter((id) => id !== primary).slice(0, 2));
    });
    const failed = await POST(request(JOURNAL));
    expect(failed.status).toBe(200);
    const payload = (await failed.json()) as { retrievalEngine: string; verseId: string; model: string };
    expect(sawEmbeddings).toBe(true);
    expect(payload.retrievalEngine).toBe("tfidf");
    expect(payload.model).toBe("gpt-6.1-sol");
    expect(chatCandidates).toEqual(selectCandidates(JOURNAL).map((verse) => verse.id));
    expect(chatCandidates.every((id) => getShloka(id)?.kind === "guidance")).toBe(true);
  });

  it("installs the neural cluster on the saved entry", () => {
    const local = createLocalEntry({ text: JOURNAL, source: "text", id: "garden" });
    const applied = applyModelReflection(local, {
      verseId: "6.5",
      explanation: EXPLANATION,
      takeaway: TAKEAWAY,
      mood: "Anxious",
      retrievalEngine: "openai-embeddings",
      clusterIds: ["2.47", "2.48", "6.5", "3.8", "6.26", "12.13"],
    });
    expect(applied?.verseId).toBe("6.5");
    expect(applied?.reflectionSource).toBe("model");
    expect(applied?.retrievalEngine).toBe("openai-embeddings");
    expect(applied?.widgetCluster?.map((item) => item.verseId)).toEqual(["6.5", "2.47", "2.48", "3.8", "6.26", "12.13"]);
    expect(applied?.alternates?.map((item) => item.verseId)).toEqual(["2.47", "2.48"]);
    expect(new Set(applied?.widgetCluster?.map((item) => item.verseId)).size).toBe(6);
    expect(applied?.alternates?.every((item) => item.explanation.length > 60)).toBe(true);
    expect(reflectionSourceLine(applied!.reflectionSource, applied!.retrievalEngine)).toBe(
      "Verified verse from the Gita library · live AI + neural match",
    );
    expect(reflectionSourceLine("local")).toMatch(/written on this phone/);

    const written = applyModelReflection(local, {
      verseId: "2.47",
      explanation: EXPLANATION,
      takeaway: TAKEAWAY,
      mood: "Anxious",
      retrievalEngine: "openai-embeddings",
      clusterIds: ["2.47", "2.48", "6.5", "3.8", "6.26", "12.13"],
      alternates: [
        {
          verseId: "2.48",
          explanation:
            "Restlessness in the garden can be met without turning sunrise into a task list. The mind may keep moving. You can still choose one small act and let the rest of the morning arrive on its own.",
          takeaway: "Let the garden stay a garden, and pick only one next act.",
        },
        {
          verseId: "6.5",
          explanation:
            "Before sunrise the garden does not need a verdict. Settling is not the same as finishing every worry. Stand with the minute you have, and leave the fear of an unfinished day outside it.",
          takeaway: "The garden before sunrise only asks for this one minute.",
        },
      ],
    });
    expect(written?.verseId).toBe("2.47");
    expect(written?.alternates?.map((item) => item.verseId)).toEqual(["2.48", "6.5"]);
    expect(written?.alternates?.[0]?.explanation).toMatch(/garden/);
    expect(written?.alternates?.[0]?.explanation).not.toMatch(/is the line for this minute/i);
    expect(written?.alternates?.[1]?.explanation).not.toBe(written?.explanation);
    expect(written?.alternates?.[1]?.explanation).not.toBe(written?.alternates?.[0]?.explanation);
    expect(new Set([written?.explanation, ...((written?.alternates ?? []).map((item) => item.explanation))].map((note) => note?.slice(0, 40))).size).toBe(3);
    for (const note of written?.alternates ?? []) {
      expect(containsVerbatimPassage(note.explanation, getShloka(note.verseId)!.translation)).toBe(false);
    }
  });
});
