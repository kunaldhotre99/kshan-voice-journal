import { describe, expect, it } from "vitest";
import type Stripe from "stripe";
import type { SubscriptionRecord } from "@/lib/billing";
import { applyStripeEvent, recordFromStripeSubscription, type StripeEventStore } from "@/lib/stripeEvents";

function memoryStore(initial: SubscriptionRecord[] = []): StripeEventStore & { rows: Map<string, SubscriptionRecord> } {
  const rows = new Map(initial.map((row) => [row.userId, row]));
  return {
    rows,
    async readByUserId(userId) {
      return rows.get(userId) ?? null;
    },
    async readByCustomerId(customerId) {
      return [...rows.values()].find((row) => row.stripeCustomerId === customerId) ?? null;
    },
    async upsert(record) {
      rows.set(record.userId, record);
    },
  };
}

function subscription(overrides: Partial<Stripe.Subscription> = {}): Stripe.Subscription {
  return {
    id: "sub_123",
    object: "subscription",
    customer: "cus_123",
    status: "trialing",
    trial_end: 1_798_675_200,
    current_period_end: 1_798_675_200,
    cancel_at_period_end: false,
    currency: "usd",
    metadata: { supabase_user_id: "user-1" },
    items: { data: [{ price: { id: "price_usd", currency: "usd" } }] },
    ...overrides,
  } as Stripe.Subscription;
}

describe("stripe webhook events", () => {
  it("stores checkout completion against the Supabase user", async () => {
    const store = memoryStore();
    const event = {
      type: "checkout.session.completed",
      data: {
        object: {
          mode: "subscription",
          customer: "cus_123",
          client_reference_id: "user-1",
          metadata: { supabase_user_id: "user-1" },
          subscription: "sub_123",
        },
      },
    } as unknown as Stripe.Event;
    const stripe = { subscriptions: { retrieve: async () => subscription() } };
    await applyStripeEvent(event, store, stripe);
    expect(store.rows.get("user-1")).toMatchObject({
      stripeCustomerId: "cus_123",
      stripeSubscriptionId: "sub_123",
      status: "trialing",
    });
  });

  it("updates, cancels, and records a trial reminder", async () => {
    const store = memoryStore();
    const stripe = { subscriptions: { retrieve: async () => subscription({ status: "past_due" }) } };
    await applyStripeEvent({
      type: "customer.subscription.updated",
      data: { object: subscription({ status: "active", trial_end: null }) },
    } as unknown as Stripe.Event, store, stripe);
    expect(store.rows.get("user-1")?.status).toBe("active");

    await applyStripeEvent({
      type: "customer.subscription.trial_will_end",
      data: { object: subscription() },
    } as unknown as Stripe.Event, store, stripe);
    expect(store.rows.get("user-1")?.trialWillEndAt).toBeTruthy();

    await applyStripeEvent({
      type: "invoice.payment_failed",
      data: { object: { subscription: "sub_123" } },
    } as unknown as Stripe.Event, store, stripe);
    expect(store.rows.get("user-1")?.status).toBe("past_due");

    await applyStripeEvent({
      type: "customer.subscription.deleted",
      data: { object: subscription({ status: "canceled" }) },
    } as unknown as Stripe.Event, store, stripe);
    expect(store.rows.get("user-1")?.status).toBe("canceled");
  });

  it("maps Stripe subscription fields onto the stored row", () => {
    const mapped = recordFromStripeSubscription(subscription(), "user-1");
    expect(mapped.priceId).toBe("price_usd");
    expect(mapped.currency).toBe("usd");
    expect(mapped.trialEnd).toBeTruthy();
  });
});
