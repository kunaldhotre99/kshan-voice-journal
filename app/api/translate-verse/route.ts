import { paidAccessResponse, requirePaidAccess } from "@/lib/entitlement";
import { clientAddress, consumeDailyTranslate } from "@/lib/rateLimit";
import {
  cachedVerseTranslation,
  parseTranslateQuery,
  storeVerseTranslation,
  translateHeaders,
  translateVerifiedVerse,
} from "@/lib/translateVerse";

export const runtime = "nodejs";

function errorResponse(reason: string, status: number) {
  return Response.json({ error: reason }, { status, headers: { "Cache-Control": "no-store" } });
}

function translationResponse(verseId: string, lang: string, verseTranslation: string) {
  return Response.json({ verseId, lang, verseTranslation }, { status: 200, headers: translateHeaders() });
}

/**
 * Serves a cached native-script translation of one verified verse.
 * The route never accepts free text, so it cannot be used as a general translator.
 */
export async function GET(request: Request) {
  const access = await requirePaidAccess(request);
  if (!access.ok) return paidAccessResponse(access);

  const params = new URL(request.url).searchParams;
  const checked = parseTranslateQuery(params.get("verseId"), params.get("lang"));
  if (!checked.ok) return errorResponse(checked.reason, checked.status);

  const cached = cachedVerseTranslation(checked.verseId, checked.lang);
  if (cached) return translationResponse(checked.verseId, checked.lang, cached);

  if (!process.env.OPENAI_API_KEY?.trim()) return errorResponse("no_key", 503);

  const quota = consumeDailyTranslate(clientAddress(request));
  if (!quota.allowed) return errorResponse("rate_limited", 429);

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 20000);
  try {
    const translated = await translateVerifiedVerse({
      english: checked.english,
      lang: checked.lang,
      apiKey: process.env.OPENAI_API_KEY.trim(),
      signal: controller.signal,
    });
    if (!translated.ok) return errorResponse("upstream", 502);
    storeVerseTranslation(checked.verseId, checked.lang, translated.translation);
    return translationResponse(checked.verseId, checked.lang, translated.translation);
  } catch {
    return errorResponse("error", 502);
  } finally {
    clearTimeout(timer);
  }
}
