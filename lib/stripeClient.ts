import Stripe from "stripe";

let cached: { key: string; client: Stripe } | null = null;

export function getStripeClient(secret = process.env.STRIPE_SECRET_KEY): Stripe | null {
  const key = secret?.trim() ?? "";
  if (!key) return null;
  if (cached?.key === key) return cached.client;
  const client = new Stripe(key, { apiVersion: "2025-02-24.acacia" });
  cached = { key, client };
  return client;
}

export function resetStripeClientForTests(): void {
  cached = null;
}
