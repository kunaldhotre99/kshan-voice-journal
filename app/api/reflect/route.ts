import { acceptChosenReflection, completeReflection, guardRetryHint, REFLECT_SERVER_TIMEOUT_MS, resolveProvider } from "@/lib/ai";
import { neuralMatch } from "@/lib/embeddings";
import {
  avoidedVerseIds,
  englishRecentHistory,
  mergeRecentHeroes,
  readHistoryMemory,
  sanitizeRecentHistory,
} from "@/lib/history";
import { parsePreferredLanguage } from "@/lib/language";
import { briefCandidates, matchNeighbourhood, normalizeRecent, selectCandidates } from "@/lib/match";
import type { MatchOptions, Neighbourhood } from "@/lib/match";
import { paidAccessResponse, requirePaidAccess } from "@/lib/entitlement";
import { clientAddress, consumeDailyReflect } from "@/lib/rateLimit";
import { detectsAcuteDistress } from "@/lib/safety";
import { countryFromRequest, supportResourceForCountry } from "@/lib/support";
import { englishMatchingText } from "@/lib/transcribe";
import type { RetrievalEngine, Shloka } from "@/lib/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 60;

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
  const access = await requirePaidAccess(request);
  if (!access.ok) return paidAccessResponse(access);

  const provider = resolveProvider(process.env);
  if (!provider) return Response.json({ fallback: true, reason: "no_key", retrievalEngine: "tfidf" });

  let body: {
    text?: unknown;
    matchingText?: unknown;
    preferredLanguage?: unknown;
    recent?: unknown;
    recentVerseIds?: unknown;
    recentHistory?: unknown;
  };
  try {
    body = (await request.json()) as {
      text?: unknown;
      matchingText?: unknown;
      preferredLanguage?: unknown;
      recent?: unknown;
      recentVerseIds?: unknown;
      recentHistory?: unknown;
    };
  } catch {
    return Response.json({ error: "bad_json" }, { status: 400 });
  }

  const text = typeof body.text === "string" ? body.text.trim() : "";
  if (text.length < 2) return Response.json({ error: "bad_request" }, { status: 400 });
  const preferredLanguage = parsePreferredLanguage(body.preferredLanguage) ?? "en";
  const matchingHint = typeof body.matchingText === "string" ? body.matchingText : "";
  let distress = detectsAcuteDistress(text, matchingHint);
  let support = distress
    ? { showSupportResources: true as const, supportResource: supportResourceForCountry(countryFromRequest(request)) }
    : {};
  const quota = consumeDailyReflect(clientAddress(request));
  if (!quota.allowed) {
    return Response.json({
      fallback: true,
      reason: "rate_limited",
      rateLimited: true,
      retrievalEngine: "tfidf",
      ...support,
    });
  }
  const history = sanitizeRecentHistory(body.recentHistory);
  const recent = mergeRecentHeroes(
    normalizeRecent([...(Array.isArray(body.recent) ? body.recent : []), ...(Array.isArray(body.recentVerseIds) ? body.recentVerseIds : [])]),
    history,
  );

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), REFLECT_SERVER_TIMEOUT_MS);

  try {
    const matchingText = await englishMatchingText({
      text,
      matchingText: body.matchingText,
      signal: controller.signal,
    });
    if (!distress && detectsAcuteDistress(text, matchingText)) {
      distress = true;
      support = {
        showSupportResources: true,
        supportResource: supportResourceForCountry(countryFromRequest(request)),
      };
    }
    const englishHistory = await englishRecentHistory(history, { signal: controller.signal });
    const memory = readHistoryMemory(matchingText, englishHistory);
    const avoidVerseIds = avoidedVerseIds({ recent, history: englishHistory, recurring: memory.recurring });
    const matchOptions: MatchOptions = { recent, avoidVerseIds };
    const retrieved = await retrieve(memory.retrievalText, matchOptions);
    const ids = retrieved.candidates.map((verse) => verse.id);
    const briefs = briefCandidates(retrieved.candidates);
    const guardText = memory.followUp ? memory.retrievalText : matchingText;
    const options = {
      preferredLanguage,
      matchingText: guardText,
      recurring: memory.recurring,
      arc: memory.arc,
      followUp: memory.followUp,
      distress,
    };
    let completion = await completeReflection(provider, text, briefs, controller.signal, recent, undefined, options);
    if (!completion.ok) {
      return Response.json({ fallback: true, reason: completion.reason, retrievalEngine: retrieved.engine, ...support }, { status: 502 });
    }
    let verdict = acceptChosenReflection({
      content: completion.content,
      candidateIds: ids,
      userText: guardText,
      preferredLanguage,
    });
    if (!verdict.ok && !controller.signal.aborted) {
      const retry = await completeReflection(
        provider,
        text,
        briefs,
        controller.signal,
        recent,
        guardRetryHint(verdict.reason, preferredLanguage),
        options,
      );
      if (!retry.ok) {
        return Response.json({ fallback: true, reason: retry.reason, retrievalEngine: retrieved.engine, ...support }, { status: 502 });
      }
      completion = retry;
      verdict = acceptChosenReflection({
        content: retry.content,
        candidateIds: ids,
        userText: guardText,
        preferredLanguage,
      });
    }
    if (!verdict.ok) {
      return Response.json({ fallback: true, reason: verdict.reason, retrievalEngine: retrieved.engine, ...support }, { status: 422 });
    }
    const { verseId, explanation, takeaway, mood, alternates, verseTranslation } = verdict.reflection;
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
      ...(verseTranslation ? { verseTranslation } : {}),
      ...(mood ? { mood } : {}),
      provider: provider.id,
      model: completion.model,
      retrievalEngine: retrieved.engine,
      alternates: alternates.map((note) => ({
        verseId: note.verseId,
        takeaway: note.takeaway,
        explanation: note.explanation,
        reflection: note.explanation,
        ...(note.verseTranslation ? { verseTranslation: note.verseTranslation } : {}),
      })),
      alternateIds: alternates.map((note) => note.verseId),
      clusterIds,
      ...support,
    });
  } catch {
    return Response.json({ fallback: true, reason: "error", retrievalEngine: "tfidf", ...support }, { status: 502 });
  } finally {
    clearTimeout(timer);
  }
}

async function retrieve(text: string, match: MatchOptions): Promise<Retrieved> {
  const tfidf = (): Retrieved => ({
    engine: "tfidf",
    candidates: selectCandidates(text, match),
    neighbourhood: matchNeighbourhood(text, match),
  });
  const apiKey = process.env.OPENAI_API_KEY?.trim();
  if (!apiKey) return tfidf();
  try {
    const neural = await neuralMatch(text, {
      apiKey,
      model: process.env.OPENAI_EMBEDDING_MODEL,
      match,
    });
    return { engine: neural.engine, candidates: neural.candidates, neighbourhood: neural.neighbourhood };
  } catch {
    return tfidf();
  }
}
