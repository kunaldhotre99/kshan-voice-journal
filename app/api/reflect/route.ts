import { acceptChosenReflection, completeReflection, guardRetryHint, parseModelJson, REFLECT_SERVER_TIMEOUT_MS, resolveProvider } from "@/lib/ai";
import { neuralMatch } from "@/lib/embeddings";
import {
  avoidedVerseIds,
  englishRecentHistory,
  mergeRecentHeroes,
  readHistoryMemory,
  sanitizeRecentHistory,
} from "@/lib/history";
import { parsePreferredLanguage } from "@/lib/language";
import { briefCandidates, DISTRESS_ANCHORS, matchNeighbourhood, normalizeRecent, selectCandidates } from "@/lib/match";
import type { MatchOptions, Neighbourhood } from "@/lib/match";
import { paidAccessResponse, requirePaidAccess } from "@/lib/entitlement";
import { clientAddress, consumeDailyReflect } from "@/lib/rateLimit";
import { composeReflection } from "@/lib/reflect";
import { detectsAcuteDistress, readAcuteDistressFlag } from "@/lib/safety";
import { getShloka } from "@/lib/shlokas";
import { countryFromRequest, supportResourceForCountry } from "@/lib/support";
import { englishMatchingText } from "@/lib/transcribe";
import type { RetrievalEngine, Shloka } from "@/lib/types";

const HARSH_IN_DISTRESS = new Set(["2.2", "2.3"]);
const CALM_DISTRESS_VERSES = new Set<string>(DISTRESS_ANCHORS);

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
  let support: { showSupportResources?: true; supportResource?: ReturnType<typeof supportResourceForCountry> } = distress
    ? { showSupportResources: true as const, supportResource: supportResourceForCountry(countryFromRequest(request)) }
    : {};
  const markSupport = () => {
    distress = true;
    support = {
      showSupportResources: true,
      supportResource: supportResourceForCountry(countryFromRequest(request)),
    };
  };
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
      markSupport();
    }
    const englishHistory = await englishRecentHistory(history, { signal: controller.signal });
    const memory = readHistoryMemory(matchingText, englishHistory);
    const avoidVerseIds = avoidedVerseIds({ recent, history: englishHistory, recurring: memory.recurring });
    const matchOptions: MatchOptions = { recent, avoidVerseIds, distress };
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
    const flagFrom = (content: string) => {
      const parsed = parseModelJson(content);
      if (readAcuteDistressFlag(parsed?.acuteDistress) && !distress) markSupport();
    };
    flagFrom(completion.content);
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
      flagFrom(completion.content);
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
    if (verdict.reflection.acuteDistress && !distress) markSupport();
    let { verseId, explanation, takeaway, mood, alternates, verseTranslation } = verdict.reflection;
    if (distress && (!CALM_DISTRESS_VERSES.has(verseId) || HARSH_IN_DISTRESS.has(verseId))) {
      if (preferredLanguage !== "en") {
        return Response.json({ fallback: true, reason: "distress_verse", retrievalEngine: retrieved.engine, ...support });
      }
      const calm = getShloka("2.14");
      if (calm) {
        const note = composeReflection(guardText, calm, 0, undefined, true);
        verseId = calm.id;
        explanation = note.explanation;
        takeaway = note.takeaway;
        verseTranslation = undefined;
        alternates = alternates.filter((item) => !HARSH_IN_DISTRESS.has(item.verseId) && item.verseId !== verseId);
      }
    } else if (distress) {
      alternates = alternates.filter((item) => !HARSH_IN_DISTRESS.has(item.verseId));
    }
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
