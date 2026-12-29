import { describe, expect, it } from "vitest";
import {
  billingConfigured,
  planFromSubscription,
  priceForCountry,
  priceForRequest,
  subscriptionIsEntitled,
  trialDaysLeft,
  type SubscriptionRecord,
} from "@/lib/billing";
import { createFreeEntry } from "@/lib/entries";
import { detectsAcuteDistress } from "@/lib/safety";

const ENV = {
  STRIPE_SECRET_KEY: "sk_test_123",
  STRIPE_PRICE_USD_MONTHLY: "price_usd",
  STRIPE_PRICE_INR_MONTHLY: "price_inr",
  SUPABASE_SERVICE_ROLE_KEY: "service-role",
  NEXT_PUBLIC_SUPABASE_URL: "https://example.supabase.co",
  NEXT_PUBLIC_SUPABASE_ANON_KEY: "anon",
};

function record(overrides: Partial<SubscriptionRecord> = {}): SubscriptionRecord {
  return {
    userId: "11111111-1111-4111-8111-111111111111",
    stripeCustomerId: "cus_1",
    stripeSubscriptionId: "sub_1",
    status: "trialing",
    priceId: "price_usd",
    currency: "usd",
    trialEnd: "2026-12-31T00:00:00.000Z",
    currentPeriodEnd: "2026-12-31T00:00:00.000Z",
    cancelAtPeriodEnd: false,
    trialWillEndAt: null,
    ...overrides,
  };
}

describe("country pricing", () => {
  it("uses rupees only for India and dollars everywhere else", () => {
    expect(priceForCountry("IN", ENV)).toMatchObject({ currency: "inr", priceId: "price_inr", amountLabel: "₹99" });
    expect(priceForCountry("in", ENV).currency).toBe("inr");
    expect(priceForCountry("US", ENV)).toMatchObject({ currency: "usd", priceId: "price_usd", amountLabel: "$1.99" });
    expect(priceForCountry("GB", ENV).currency).toBe("usd");
    expect(priceForCountry(null, ENV).currency).toBe("usd");
  });

  it("reads the Vercel country header on the request", () => {
    const india = priceForRequest({ headers: { get: (name) => (name === "x-vercel-ip-country" ? "IN" : null) } }, ENV);
    const other = priceForRequest({ headers: { get: () => null } }, ENV);
    expect(india.priceId).toBe("price_inr");
    expect(other.priceId).toBe("price_usd");
  });
});

describe("billing configuration and entitlement", () => {
  it("stays unconfigured when Stripe keys are missing", () => {
    expect(billingConfigured({})).toBe(false);
    expect(billingConfigured({ ...ENV, STRIPE_SECRET_KEY: "" })).toBe(false);
    expect(billingConfigured(ENV)).toBe(true);
  });

  it("treats trial and active subscriptions as entitled", () => {
    const now = new Date("2026-12-29T00:00:00.000Z");
    expect(subscriptionIsEntitled(record(), now)).toBe(true);
    expect(subscriptionIsEntitled(record({ status: "active", trialEnd: null }), now)).toBe(true);
    expect(subscriptionIsEntitled(record({ status: "canceled" }), now)).toBe(false);
    expect(subscriptionIsEntitled(record({ status: "unpaid" }), now)).toBe(false);
    expect(subscriptionIsEntitled(null, now)).toBe(false);
  });

  it("keeps an active or trialing subscription entitled when the stored period end is stale", () => {
    const now = new Date("2026-12-29T00:00:00.000Z");
    expect(subscriptionIsEntitled(record({
      status: "active",
      trialEnd: null,
      currentPeriodEnd: "2026-12-01T00:00:00.000Z",
    }), now)).toBe(true);
    expect(subscriptionIsEntitled(record({
      status: "trialing",
      trialEnd: "2026-12-01T00:00:00.000Z",
      currentPeriodEnd: "2026-12-01T00:00:00.000Z",
    }), now)).toBe(true);
  });

  it("counts trial days left and maps plan labels", () => {
    const now = new Date("2026-12-29T00:00:00.000Z");
    expect(trialDaysLeft("2026-12-31T00:00:00.000Z", now)).toBe(2);
    const price = priceForCountry("US", ENV);
    expect(planFromSubscription(record(), { billingEnabled: true, price, now }).plan).toBe("trial");
    expect(planFromSubscription(record({ status: "active" }), { billingEnabled: true, price, now }).plan).toBe("plus");
    expect(planFromSubscription(null, { billingEnabled: true, price, now })).toMatchObject({ plan: "free", entitled: false });
    expect(planFromSubscription(null, { billingEnabled: false, price, now })).toMatchObject({ plan: "beta", entitled: true });
  });
});

describe("free moments", () => {
  it("saves a typed moment without a verse and still flags crisis language", () => {
    const calm = createFreeEntry({ text: "The evening walk was quiet and good.", source: "text", id: "free-1" });
    expect(calm.verseLocked).toBe(true);
    expect(calm.verseId).toBe("locked");
    expect(calm.mood).toBeTruthy();
    const crisis = createFreeEntry({ text: "I want to kill myself tonight.", source: "text", id: "free-2" });
    expect(detectsAcuteDistress(crisis.text)).toBe(true);
    expect(crisis.showSupportResources).toBe(true);
    expect(crisis.verseLocked).toBe(true);
  });
});
