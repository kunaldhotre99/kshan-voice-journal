import { createClient, type SupabaseClient } from "@supabase/supabase-js";
import type { SubscriptionRecord } from "./billing";
import { readSupabasePublicConfig } from "./supabase";

const TABLE = "subscriptions";

export type SubscriptionRow = {
  user_id: string;
  stripe_customer_id: string | null;
  stripe_subscription_id: string | null;
  status: string;
  price_id: string | null;
  currency: string | null;
  trial_end: string | null;
  current_period_end: string | null;
  cancel_at_period_end: boolean;
  trial_will_end_at: string | null;
};

export function recordFromRow(row: SubscriptionRow): SubscriptionRecord {
  return {
    userId: row.user_id,
    stripeCustomerId: row.stripe_customer_id,
    stripeSubscriptionId: row.stripe_subscription_id,
    status: row.status,
    priceId: row.price_id,
    currency: row.currency,
    trialEnd: row.trial_end,
    currentPeriodEnd: row.current_period_end,
    cancelAtPeriodEnd: row.cancel_at_period_end === true,
    trialWillEndAt: row.trial_will_end_at,
  };
}

export function rowFromRecord(record: SubscriptionRecord): SubscriptionRow {
  return {
    user_id: record.userId,
    stripe_customer_id: record.stripeCustomerId,
    stripe_subscription_id: record.stripeSubscriptionId,
    status: record.status,
    price_id: record.priceId,
    currency: record.currency,
    trial_end: record.trialEnd,
    current_period_end: record.currentPeriodEnd,
    cancel_at_period_end: record.cancelAtPeriodEnd,
    trial_will_end_at: record.trialWillEndAt,
  };
}

export function createServiceClient(env: NodeJS.ProcessEnv = process.env): SupabaseClient | null {
  const config = readSupabasePublicConfig({
    NEXT_PUBLIC_SUPABASE_URL: env.NEXT_PUBLIC_SUPABASE_URL,
    NEXT_PUBLIC_SUPABASE_ANON_KEY: env.NEXT_PUBLIC_SUPABASE_ANON_KEY,
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY,
  });
  const serviceRole = env.SUPABASE_SERVICE_ROLE_KEY?.trim() ?? "";
  if (!config || !serviceRole) return null;
  return createClient(config.url, serviceRole, {
    auth: { persistSession: false, autoRefreshToken: false, detectSessionInUrl: false },
  });
}

export async function readSubscriptionByUserId(
  client: SupabaseClient,
  userId: string,
): Promise<SubscriptionRecord | null> {
  const { data, error } = await client.from(TABLE).select("*").eq("user_id", userId).maybeSingle();
  if (error) throw new Error("Could not read the subscription");
  if (!data) return null;
  return recordFromRow(data as SubscriptionRow);
}

export async function readSubscriptionByCustomerId(
  client: SupabaseClient,
  customerId: string,
): Promise<SubscriptionRecord | null> {
  const { data, error } = await client.from(TABLE).select("*").eq("stripe_customer_id", customerId).maybeSingle();
  if (error) throw new Error("Could not read the subscription");
  if (!data) return null;
  return recordFromRow(data as SubscriptionRow);
}

export async function upsertSubscription(client: SupabaseClient, record: SubscriptionRecord): Promise<void> {
  const { error } = await client.from(TABLE).upsert(rowFromRecord(record), { onConflict: "user_id" });
  if (error) throw new Error("Could not save the subscription");
}
