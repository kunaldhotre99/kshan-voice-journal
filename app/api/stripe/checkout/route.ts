import {
  TRIAL_PERIOD_DAYS,
  billingConfigured,
  hadPriorTrialOrSubscription,
  priceForRequest,
} from "@/lib/billing";
import { authenticateJournalRequest } from "@/lib/journalServer";
import { getStripeClient } from "@/lib/stripeClient";
import { createServiceClient, readSubscriptionByUserId, upsertSubscription } from "@/lib/subscriptionStore";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function jsonError(error: string, status: number) {
  return Response.json({ error }, { status });
}

function originOf(request: Request): string {
  const header = request.headers.get("origin")?.trim();
  if (header) return header.replace(/\/$/, "");
  const url = new URL(request.url);
  return url.origin;
}

export async function POST(request: Request) {
  if (!billingConfigured()) return jsonError("coming_soon", 503);
  const auth = await authenticateJournalRequest(request);
  if (!auth.ok) return jsonError(auth.error, auth.status);
  const stripe = getStripeClient();
  const service = createServiceClient();
  if (!stripe || !service) return jsonError("coming_soon", 503);

  const price = priceForRequest(request);
  if (!price.priceId) return jsonError("coming_soon", 503);

  try {
    const existing = await readSubscriptionByUserId(service, auth.user.id);
    if (existing && (existing.status === "trialing" || existing.status === "active" || existing.status === "past_due")) {
      return jsonError("already_subscribed", 409);
    }

    let customerId = existing?.stripeCustomerId ?? null;
    if (!customerId) {
      const customer = await stripe.customers.create({
        email: auth.user.email ?? undefined,
        metadata: { supabase_user_id: auth.user.id },
      });
      customerId = customer.id;
      await upsertSubscription(service, {
        userId: auth.user.id,
        stripeCustomerId: customerId,
        stripeSubscriptionId: existing?.stripeSubscriptionId ?? null,
        status: existing?.status ?? "none",
        priceId: existing?.priceId ?? null,
        currency: existing?.currency ?? price.currency,
        trialEnd: existing?.trialEnd ?? null,
        currentPeriodEnd: existing?.currentPeriodEnd ?? null,
        cancelAtPeriodEnd: existing?.cancelAtPeriodEnd ?? false,
        trialWillEndAt: existing?.trialWillEndAt ?? null,
      });
    }

    const origin = originOf(request);
    const giveTrial = !hadPriorTrialOrSubscription(existing);
    const session = await stripe.checkout.sessions.create({
      mode: "subscription",
      customer: customerId,
      client_reference_id: auth.user.id,
      success_url: `${origin}/?billing=success`,
      cancel_url: `${origin}/?billing=cancel`,
      payment_method_collection: "always",
      line_items: [{ price: price.priceId, quantity: 1 }],
      metadata: { supabase_user_id: auth.user.id },
      subscription_data: {
        metadata: { supabase_user_id: auth.user.id },
        ...(giveTrial ? { trial_period_days: TRIAL_PERIOD_DAYS } : {}),
      },
    });
    if (!session.url) return jsonError("unavailable", 503);
    return Response.json({ url: session.url, currency: price.currency, amountLabel: price.amountLabel });
  } catch {
    return jsonError("unavailable", 503);
  }
}
