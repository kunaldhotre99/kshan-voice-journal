import { billingConfigured } from "@/lib/billing";
import { authenticateJournalRequest } from "@/lib/journalServer";
import { getStripeClient } from "@/lib/stripeClient";
import { createServiceClient, readSubscriptionByUserId } from "@/lib/subscriptionStore";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function jsonError(error: string, status: number) {
  return Response.json({ error }, { status });
}

function originOf(request: Request): string {
  const header = request.headers.get("origin")?.trim();
  if (header) return header.replace(/\/$/, "");
  return new URL(request.url).origin;
}

export async function POST(request: Request) {
  if (!billingConfigured()) return jsonError("coming_soon", 503);
  const auth = await authenticateJournalRequest(request);
  if (!auth.ok) return jsonError(auth.error, auth.status);
  const stripe = getStripeClient();
  const service = createServiceClient();
  if (!stripe || !service) return jsonError("coming_soon", 503);

  try {
    const existing = await readSubscriptionByUserId(service, auth.user.id);
    if (!existing?.stripeCustomerId) return jsonError("no_customer", 404);
    const portal = await stripe.billingPortal.sessions.create({
      customer: existing.stripeCustomerId,
      return_url: `${originOf(request)}/`,
    });
    return Response.json({ url: portal.url });
  } catch {
    return jsonError("unavailable", 503);
  }
}
