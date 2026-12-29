import { validateAudioUpload } from "@/lib/audio";
import { paidAccessResponse, requirePaidAccess } from "@/lib/entitlement";
import { parsePreferredLanguage } from "@/lib/language";
import { clientAddress, consumeDailyTranscribe } from "@/lib/rateLimit";
import { transcribeMoment } from "@/lib/transcribe";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 30;

function errorResponse(reason: string, status: number) {
  return Response.json({ error: reason }, { status });
}

/**
 * Turns a short in-memory recording into the original transcript and an English
 * matching copy. Audio is never written to disk, a database, or logs.
 */
export async function POST(request: Request) {
  const access = await requirePaidAccess(request);
  if (!access.ok) return paidAccessResponse(access);

  if (!process.env.OPENAI_API_KEY?.trim()) return errorResponse("no_key", 503);

  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return errorResponse("bad_request", 400);
  }

  const file = form.get("audio") ?? form.get("file");
  if (!(file instanceof Blob)) return errorResponse("missing_audio", 400);

  const mimeType = (typeof form.get("mimeType") === "string" ? String(form.get("mimeType")) : "") || file.type;
  const bytes = new Uint8Array(await file.arrayBuffer());
  const checked = validateAudioUpload({ mimeType, byteLength: bytes.byteLength });
  if (!checked.ok) {
    bytes.fill(0);
    return errorResponse(checked.reason, 400);
  }

  const quota = consumeDailyTranscribe(clientAddress(request));
  if (!quota.allowed) {
    bytes.fill(0);
    return errorResponse("rate_limited", 429);
  }

  const preferredLanguage = parsePreferredLanguage(form.get("preferredLanguage"));
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 25000);

  try {
    const result = await transcribeMoment({
      bytes,
      mimeType: checked.kind.mime,
      preferredLanguage,
      signal: controller.signal,
    });
    bytes.fill(0);
    if (!result.ok) {
      if (result.reason === "no_key") return errorResponse("no_key", 503);
      if (result.reason === "empty") return errorResponse("empty", 422);
      return errorResponse("upstream", 502);
    }
    return Response.json({
      transcript: result.result.transcript,
      matchingText: result.result.matchingText,
      languages: result.result.languages,
    });
  } catch {
    bytes.fill(0);
    return errorResponse("error", 502);
  } finally {
    clearTimeout(timer);
  }
}
