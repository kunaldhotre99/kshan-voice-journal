import { countryFromRequest, parseCountryCode } from "./support";
import { readSupabasePublicConfig } from "./supabase";

export const TRIAL_PERIOD_DAYS = 7;

export type BillingCurrency = "usd" | "inr";

export type PlanKind = "beta" | "free" | "trial" | "plus";

export type BillingEnv = {
  STRIPE_SECRET_KEY?: string;
  STRIPE_WEBHOOK_SECRET?: string;
  STRIPE_PRICE_USD_MONTHLY?: string;
  STRIPE_PRICE_INR_MONTHLY?: string;
  NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY?: string;
  NEXT_PUBLIC_SUPABASE_URL?: string;
  NEXT_PUBLIC_SUPABASE_ANON_KEY?: string;
  NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY?: string;
  SUPABASE_SERVICE_ROLE_KEY?: string;
  [key: string]: string | undefined;
};

export type PriceChoice = {
  country: string | null;
  currency: BillingCurrency;
  priceId: string;
  amountLabel: string;
};

export type SubscriptionRecord = {
  userId: string;
  stripeCustomerId: string | null;
  stripeSubscriptionId: string | null;
  status: string;
  priceId: string | null;
  currency: string | null;
  trialEnd: string | null;
  currentPeriodEnd: string | null;
  cancelAtPeriodEnd: boolean;
  trialWillEndAt: string | null;
};

export type PlanSnapshot = {
  billingEnabled: boolean;
  entitled: boolean;
  plan: PlanKind;
  trialDaysLeft: number | null;
  cancelAtPeriodEnd: boolean;
  canManage: boolean;
  currency: BillingCurrency;
  amountLabel: string;
  country: string | null;
};

const ENTITLED_STATUSES = new Set(["trialing", "active", "past_due"]);

function trim(value: string | undefined): string {
  return value?.trim() ?? "";
}

/** True when Stripe, prices, and the service role are all present. */
export function billingConfigured(env: BillingEnv = process.env): boolean {
  const supabase = readSupabasePublicConfig(env);
  return Boolean(
    trim(env.STRIPE_SECRET_KEY)
    && trim(env.STRIPE_PRICE_USD_MONTHLY)
    && trim(env.STRIPE_PRICE_INR_MONTHLY)
    && trim(env.SUPABASE_SERVICE_ROLE_KEY)
    && supabase,
  );
}

export function webhookConfigured(env: BillingEnv = process.env): boolean {
  return billingConfigured(env) && Boolean(trim(env.STRIPE_WEBHOOK_SECRET));
}

/**
 * India pays in rupees. Every other country, and a missing Vercel country
 * header, pays in US dollars. Price ids always come from env.
 */
export function priceForCountry(country: string | null | undefined, env: BillingEnv = process.env): PriceChoice {
  const code = parseCountryCode(country ?? null);
  if (code === "IN") {
    return {
      country: code,
      currency: "inr",
      priceId: trim(env.STRIPE_PRICE_INR_MONTHLY),
      amountLabel: "₹99",
    };
  }
  return {
    country: code,
    currency: "usd",
    priceId: trim(env.STRIPE_PRICE_USD_MONTHLY),
    amountLabel: "$1.99",
  };
}

export function priceForRequest(request: { headers: { get(name: string): string | null } }, env: BillingEnv = process.env): PriceChoice {
  return priceForCountry(countryFromRequest(request), env);
}

export function trialDaysLeft(trialEnd: string | null | undefined, now = new Date()): number | null {
  if (!trialEnd) return null;
  const end = new Date(trialEnd).getTime();
  if (!Number.isFinite(end)) return null;
  const ms = end - now.getTime();
  if (ms <= 0) return 0;
  return Math.max(1, Math.ceil(ms / 86_400_000));
}

export function subscriptionIsEntitled(record: SubscriptionRecord | null | undefined, now = new Date()): boolean {
  if (!record) return false;
  if (!ENTITLED_STATUSES.has(record.status)) return false;
  if (record.status === "trialing" && record.trialEnd) {
    const end = new Date(record.trialEnd).getTime();
    if (Number.isFinite(end) && end <= now.getTime()) return false;
  }
  if (record.currentPeriodEnd) {
    const end = new Date(record.currentPeriodEnd).getTime();
    if (Number.isFinite(end) && end <= now.getTime() && record.status !== "past_due") return false;
  }
  return true;
}

export function planFromSubscription(
  record: SubscriptionRecord | null | undefined,
  options: { billingEnabled: boolean; price: PriceChoice; now?: Date },
): PlanSnapshot {
  const now = options.now ?? new Date();
  if (!options.billingEnabled) {
    return {
      billingEnabled: false,
      entitled: true,
      plan: "beta",
      trialDaysLeft: null,
      cancelAtPeriodEnd: false,
      canManage: false,
      currency: options.price.currency,
      amountLabel: options.price.amountLabel,
      country: options.price.country,
    };
  }
  const entitled = subscriptionIsEntitled(record, now);
  const trial = entitled && record?.status === "trialing";
  return {
    billingEnabled: true,
    entitled,
    plan: trial ? "trial" : entitled ? "plus" : "free",
    trialDaysLeft: trial ? trialDaysLeft(record?.trialEnd, now) : null,
    cancelAtPeriodEnd: record?.cancelAtPeriodEnd === true,
    canManage: Boolean(record?.stripeCustomerId),
    currency: options.price.currency,
    amountLabel: options.price.amountLabel,
    country: options.price.country,
  };
}

export function hadPriorTrialOrSubscription(record: SubscriptionRecord | null | undefined): boolean {
  if (!record) return false;
  if (record.stripeSubscriptionId || record.trialEnd) return true;
  return Boolean(record.status && record.status !== "none");
}
