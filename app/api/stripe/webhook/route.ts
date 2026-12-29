import { webhookConfigured } from "@/lib/billing";
import { applyStripeEvent, type StripeEventStore } from "@/lib/stripeEvents";
import { getStripeClient } from "@/lib/stripeClient";
import {
  createServiceClient,
  readSubscriptionByCustomerId,
  readSubscriptionByUserId,
  upsertSubscription,
} from "@/lib/subscriptionStore";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function jsonError(error: string, status: number) {
  return Response.json({ error }, { status });
}

export async function POST(request: Request) {
  if (!webhookConfigured()) return jsonError("unconfigured", 503);
  const stripe = getStripeClient();
  const secret = process.env.STRIPE_WEBHOOK_SECRET?.trim() ?? "";
  const service = createServiceClient();
  if (!stripe || !secret || !service) return jsonError("unconfigured", 503);

  const signature = request.headers.get("stripe-signature");
  if (!signature) return jsonError("missing_signature", 400);

  const payload = await request.text();
  let event;
  try {
    event = stripe.webhooks.constructEvent(payload, signature, secret);
  } catch {
    return jsonError("invalid_signature", 400);
  }

  const store: StripeEventStore = {
    readByUserId: (userId) => readSubscriptionByUserId(service, userId),
    readByCustomerId: (customerId) => readSubscriptionByCustomerId(service, customerId),
    upsert: (record) => upsertSubscription(service, record),
  };

  try {
    await applyStripeEvent(event, store, stripe);
    return Response.json({ received: true });
  } catch {
    return jsonError("unavailable", 503);
  }
}
