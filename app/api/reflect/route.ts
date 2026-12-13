import { acceptChosenReflection, completeReflection, resolveProvider } from "@/lib/ai";
import { neuralMatch } from "@/lib/embeddings";
import { briefCandidates, matchNeighbourhood, selectCandidates } from "@/lib/match";
import type { Neighbourhood } from "@/lib/match";
import type { RetrievalEngine, Shloka } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Retrieved = {
  engine: RetrievalEngine;
  candidates: Shloka[];
  neighbourhood: Neighbourhood;
};

/**
 * Optional live reflection. When `OPENAI_API_KEY` is set, neighbours come from
 * text-embedding-3-large cosine search. Any embeddings failure falls back to
 * the on-device TF-IDF matcher. The model may choose one verse, and only from
 * the verified guidance candidates for this minute.
 */
export async function POST(request: Request) {
  const provider = resolveProvider(process.env);
  if (!provider) return Response.json({ fallback: true, reason: "no_key", retrievalEngine: "tfidf" });

  let body: { text?: unknown; recentVerseIds?: unknown };
  try {
    body = (await request.json()) as { text?: unknown; recentVerseIds?: unknown };
  } catch {
    return Response.json({ error: "bad_json" }, { status: 400 });
  }

  const text = typeof body.text === "string" ? body.text.trim() : "";
  if (text.length < 2) return Response.json({ error: "bad_request" }, { status: 400 });
  const recentVerseIds = Array.isArray(body.recentVerseIds)
    ? body.recentVerseIds.filter((id): id is string => typeof id === "string" && /^\d{1,2}\.\d{1,3}$/.test(id)).slice(0, 80)
    : [];

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 25000);

  try {
    const retrieved = await retrieve(text, recentVerseIds);
    const ids = retrieved.candidates.map((verse) => verse.id);
    const completion = await completeReflection(provider, text, briefCandidates(retrieved.candidates), controller.signal);
    if (!completion.ok) {
      return Response.json({ fallback: true, reason: completion.reason, retrievalEngine: retrieved.engine }, { status: 502 });
    }
    const verdict = acceptChosenReflection({ content: completion.content, candidateIds: ids, userText: text });
    if (!verdict.ok) {
      return Response.json({ fallback: true, reason: verdict.reason, retrievalEngine: retrieved.engine }, { status: 422 });
    }
    const { verseId, explanation, takeaway, mood, alternates } = verdict.reflection;
    const chosen = [verseId, ...alternates.map((note) => note.verseId)];
    const clusterIds = [
      ...chosen,
      ...retrieved.neighbourhood.cluster.map((verse) => verse.id).filter((id) => !chosen.includes(id)),
    ].slice(0, 6);
    return Response.json({
      verseId,
      takeaway,
      explanation,
      reflection: explanation,
      ...(mood ? { mood } : {}),
      provider: provider.id,
      model: completion.model,
      retrievalEngine: retrieved.engine,
      alternates: alternates.map((note) => ({
        verseId: note.verseId,
        takeaway: note.takeaway,
        explanation: note.explanation,
        reflection: note.explanation,
      })),
      alternateIds: alternates.map((note) => note.verseId),
      clusterIds,
    });
  } catch {
    return Response.json({ fallback: true, reason: "error", retrievalEngine: "tfidf" }, { status: 502 });
  } finally {
    clearTimeout(timer);
  }
}

async function retrieve(text: string, recentVerseIds: string[]): Promise<Retrieved> {
  const tfidf = (): Retrieved => ({
    engine: "tfidf",
    candidates: selectCandidates(text, { recentVerseIds }),
    neighbourhood: matchNeighbourhood(text, { recentVerseIds }),
  });
  const apiKey = process.env.OPENAI_API_KEY?.trim();
  if (!apiKey) return tfidf();
  try {
    const neural = await neuralMatch(text, {
      apiKey,
      recentVerseIds,
      model: process.env.OPENAI_EMBEDDING_MODEL,
    });
    return { engine: neural.engine, candidates: neural.candidates, neighbourhood: neural.neighbourhood };
  } catch {
    return tfidf();
  }
}
