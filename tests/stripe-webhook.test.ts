import { describe, expect, it } from "vitest";
import type Stripe from "stripe";
import type { SubscriptionRecord } from "@/lib/billing";
import { subscriptionIsEntitled } from "@/lib/billing";
import { applyStripeEvent, invoiceSubscriptionId, recordFromStripeSubscription, type StripeEventStore } from "@/lib/stripeEvents";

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
    expect(mapped.currentPeriodEnd).toBe(new Date(1_798_675_200 * 1000).toISOString());
  });

  it("reads item-level period ends from newer Stripe payloads", () => {
    const mapped = recordFromStripeSubscription({
      id: "sub_123",
      object: "subscription",
      customer: "cus_123",
      status: "active",
      trial_end: null,
      cancel_at_period_end: false,
      currency: "usd",
      metadata: { supabase_user_id: "user-1" },
      items: {
        data: [
          { current_period_end: 1_801_353_600, price: { id: "price_usd", currency: "usd" } },
          { current_period_end: 1_801_440_000, price: { id: "price_addon", currency: "usd" } },
        ],
      },
    } as unknown as Stripe.Subscription, "user-1");
    expect(mapped.currentPeriodEnd).toBe(new Date(1_801_440_000 * 1000).toISOString());
  });

  it("keeps access after a trial converts and after a renewal, in both payload shapes", async () => {
    const trialEnd = 1_798_675_200;
    const renewedEnd = 1_801_353_600;
    const nowAfterTrial = new Date((trialEnd + 60) * 1000);

    for (const shape of ["legacy", "item"] as const) {
      const store = memoryStore();
      const stripe = { subscriptions: { retrieve: async () => subscription() } };
      const trialPayload = shape === "legacy"
        ? subscription({ status: "trialing", trial_end: trialEnd, current_period_end: trialEnd })
        : ({
          ...subscription({ status: "trialing", trial_end: trialEnd }),
          current_period_end: undefined,
          items: { data: [{ current_period_end: trialEnd, price: { id: "price_usd", currency: "usd" } }] },
        } as unknown as Stripe.Subscription);
      await applyStripeEvent({
        type: "customer.subscription.created",
        data: { object: trialPayload },
      } as unknown as Stripe.Event, store, stripe);

      const activePayload = shape === "legacy"
        ? subscription({ status: "active", trial_end: trialEnd, current_period_end: renewedEnd })
        : ({
          ...subscription({ status: "active", trial_end: trialEnd }),
          current_period_end: undefined,
          items: { data: [{ current_period_end: renewedEnd, price: { id: "price_usd", currency: "usd" } }] },
        } as unknown as Stripe.Subscription);
      await applyStripeEvent({
        type: "customer.subscription.updated",
        data: { object: activePayload },
      } as unknown as Stripe.Event, store, stripe);

      const converted = store.rows.get("user-1");
      expect(converted?.status).toBe("active");
      expect(converted?.currentPeriodEnd).toBe(new Date(renewedEnd * 1000).toISOString());
      expect(subscriptionIsEntitled(converted, nowAfterTrial)).toBe(true);

      const laterRenewal = renewedEnd + 2_592_000;
      const renewalPayload = shape === "legacy"
        ? subscription({ status: "active", trial_end: null, current_period_end: laterRenewal })
        : ({
          ...subscription({ status: "active", trial_end: null }),
          current_period_end: undefined,
          items: { data: [{ current_period_end: laterRenewal, price: { id: "price_usd", currency: "usd" } }] },
        } as unknown as Stripe.Subscription);
      await applyStripeEvent({
        type: "customer.subscription.updated",
        data: { object: renewalPayload },
      } as unknown as Stripe.Event, store, stripe);
      const renewed = store.rows.get("user-1");
      expect(renewed?.currentPeriodEnd).toBe(new Date(laterRenewal * 1000).toISOString());
      expect(subscriptionIsEntitled(renewed, new Date((renewedEnd + 60) * 1000))).toBe(true);
    }
  });

  it("finds the subscription id on both invoice shapes", async () => {
    expect(invoiceSubscriptionId({ subscription: "sub_legacy" })).toBe("sub_legacy");
    expect(invoiceSubscriptionId({
      parent: { type: "subscription_details", subscription_details: { subscription: "sub_parent" } },
    })).toBe("sub_parent");

    const store = memoryStore([{
      userId: "user-1",
      stripeCustomerId: "cus_123",
      stripeSubscriptionId: "sub_123",
      status: "active",
      priceId: "price_usd",
      currency: "usd",
      trialEnd: null,
      currentPeriodEnd: "2026-12-31T00:00:00.000Z",
      cancelAtPeriodEnd: false,
      trialWillEndAt: null,
    }]);
    const stripe = { subscriptions: { retrieve: async () => subscription({ status: "past_due" }) } };
    await applyStripeEvent({
      type: "invoice.payment_failed",
      data: {
        object: {
          parent: { type: "subscription_details", subscription_details: { subscription: "sub_123" } },
        },
      },
    } as unknown as Stripe.Event, store, stripe);
    expect(store.rows.get("user-1")?.status).toBe("past_due");
  });
});
