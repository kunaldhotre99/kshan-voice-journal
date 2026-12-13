import { acceptChosenReflection, completeReflection, resolveProvider } from "@/lib/ai";
import { briefCandidates, selectCandidates } from "@/lib/match";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Optional live reflection. The model may choose one verse, and only from the
 * verified guidance candidates for this minute. A missing key, a bad id, or any
 * upstream failure leaves the phone engine in place.
 */
export async function POST(request: Request) {
  const provider = resolveProvider(process.env);
  if (!provider) return Response.json({ fallback: true, reason: "no_key" });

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

  const candidates = selectCandidates(text, { recentVerseIds });
  const ids = candidates.map((verse) => verse.id);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);

  try {
    const completion = await completeReflection(provider, text, briefCandidates(candidates), controller.signal);
    if (!completion.ok) return Response.json({ fallback: true, reason: completion.reason }, { status: 502 });
    const verdict = acceptChosenReflection({ content: completion.content, candidateIds: ids, userText: text });
    if (!verdict.ok) return Response.json({ fallback: true, reason: verdict.reason }, { status: 422 });
    const { verseId, explanation, takeaway, mood } = verdict.reflection;
    return Response.json({
      verseId,
      takeaway,
      explanation,
      reflection: explanation,
      ...(mood ? { mood } : {}),
      provider: provider.id,
    });
  } catch {
    return Response.json({ fallback: true, reason: "error" }, { status: 502 });
  } finally {
    clearTimeout(timer);
  }
}
