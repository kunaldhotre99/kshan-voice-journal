import { acceptModelReflection } from "@/lib/guard";
import { getShloka } from "@/lib/shlokas";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Body = { text?: string; verseId?: string };

/**
 * Optional wording pass. The verse is always looked up from the local library.
 * The model is not allowed to choose or invent a shloka.
 */
export async function POST(request: Request) {
  const key = process.env.OPENAI_API_KEY;
  if (!key) return Response.json({ fallback: true, reason: "no_key" });

  let body: Body;
  try {
    body = (await request.json()) as Body;
  } catch {
    return Response.json({ error: "bad_json" }, { status: 400 });
  }

  const text = typeof body.text === "string" ? body.text.trim() : "";
  const verseId = typeof body.verseId === "string" ? body.verseId : "";
  const verse = getShloka(verseId);
  if (!verse || text.length < 2) return Response.json({ error: "bad_request" }, { status: 400 });

  const model = process.env.OPENAI_MODEL || "gpt-4o-mini";
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 12000);

  try {
    const response = await fetch("https://api.openai.com/v1/chat/completions", {
      method: "POST",
      signal: controller.signal,
      headers: {
        Authorization: `Bearer ${key}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        model,
        temperature: 0.4,
        response_format: { type: "json_object" },
        messages: [
          {
            role: "system",
            content:
              "You write a short personal reflection for a one-minute voice journal. You are given ONE verified Bhagavad Gita verse and the user's own words. Use only this verse. Never quote, cite, or invent any other verse, Sanskrit, or chapter number. Do not output Devanagari. The explanation is 2 to 4 sentences and must refer to concrete details from the user's words. The takeaway is one sentence under 140 characters, specific to their situation, with no line break. Do not moralise, do not begin with a greeting, and do not mention that you are a model. Return JSON: {\"explanation\":\"...\",\"takeaway\":\"...\"}",
          },
          {
            role: "user",
            content: JSON.stringify({
              verseId: verse.id,
              speaker: verse.speaker,
              translation: verse.translation,
              themes: verse.themes,
              words: text,
            }),
          },
        ],
      }),
    });

    if (!response.ok) return Response.json({ fallback: true, reason: "upstream" }, { status: 502 });
    const payload = (await response.json()) as { choices?: Array<{ message?: { content?: string } }> };
    const content = payload.choices?.[0]?.message?.content;
    if (!content) return Response.json({ fallback: true, reason: "empty" }, { status: 502 });
    const parsed = JSON.parse(content) as { explanation?: string; takeaway?: string };
    if (typeof parsed.explanation !== "string" || typeof parsed.takeaway !== "string") {
      return Response.json({ fallback: true, reason: "shape" }, { status: 422 });
    }
    const verdict = acceptModelReflection({
      explanation: parsed.explanation,
      takeaway: parsed.takeaway,
      verseId: verse.id,
      devanagari: verse.devanagari,
      userText: text,
    });
    if (!verdict.ok) return Response.json({ fallback: true, reason: verdict.reason }, { status: 422 });
    return Response.json({ explanation: parsed.explanation.trim(), takeaway: parsed.takeaway.trim() });
  } catch {
    return Response.json({ fallback: true, reason: "error" }, { status: 502 });
  } finally {
    clearTimeout(timer);
  }
}
