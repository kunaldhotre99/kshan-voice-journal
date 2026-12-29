import { paidAccessResponse, requirePaidAccess } from "@/lib/entitlement";
import { clientAddress, consumeDailyPronounce } from "@/lib/rateLimit";
import {
  cachedPronunciation,
  parsePronounceVerseId,
  pronounceHeaders,
  storePronunciation,
  synthesizeVerseAudio,
} from "@/lib/pronounce";

export const runtime = "nodejs";

function errorResponse(reason: string, status: number) {
  return Response.json({ error: reason }, { status, headers: { "Cache-Control": "no-store" } });
}

function audioResponse(bytes: Uint8Array) {
  const copy = new Uint8Array(bytes.byteLength);
  copy.set(bytes);
  return new Response(copy, { status: 200, headers: pronounceHeaders() });
}

/**
 * Serves a cached Sanskrit recitation for one verified verse id.
 * The route never accepts free text, so it cannot be used as a general TTS proxy.
 */
export async function GET(request: Request) {
  const access = await requirePaidAccess(request);
  if (!access.ok) return paidAccessResponse(access);

  const verseId = new URL(request.url).searchParams.get("verseId");
  const checked = parsePronounceVerseId(verseId);
  if (!checked.ok) return errorResponse(checked.reason, checked.status);

  const cached = cachedPronunciation(checked.verseId);
  if (cached) return audioResponse(cached);

  if (!process.env.OPENAI_API_KEY?.trim()) return errorResponse("no_key", 503);

  const quota = consumeDailyPronounce(clientAddress(request));
  if (!quota.allowed) return errorResponse("rate_limited", 429);

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 20000);
  try {
    const spoken = await synthesizeVerseAudio({
      text: checked.devanagari,
      apiKey: process.env.OPENAI_API_KEY.trim(),
      signal: controller.signal,
    });
    if (!spoken.ok) return errorResponse("upstream", 502);
    storePronunciation(checked.verseId, spoken.bytes);
    return audioResponse(spoken.bytes);
  } catch {
    return errorResponse("error", 502);
  } finally {
    clearTimeout(timer);
  }
}
