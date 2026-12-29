import type Stripe from "stripe";
import type { SubscriptionRecord } from "./billing";

export type StripeEventStore = {
  readByUserId(userId: string): Promise<SubscriptionRecord | null>;
  readByCustomerId(customerId: string): Promise<SubscriptionRecord | null>;
  upsert(record: SubscriptionRecord): Promise<void>;
};

function isoFromUnix(value: number | null | undefined): string | null {
  if (typeof value !== "number" || !Number.isFinite(value) || value <= 0) return null;
  return new Date(value * 1000).toISOString();
}

function customerIdOf(value: string | Stripe.Customer | Stripe.DeletedCustomer | null | undefined): string | null {
  if (!value) return null;
  if (typeof value === "string") return value;
  if ("deleted" in value && value.deleted) return value.id;
  return value.id;
}

type PeriodItem = {
  current_period_end?: number | null;
  price?: string | { id?: string; currency?: string | null } | null;
};

type SubscriptionLike = Omit<Stripe.Subscription, "items"> & {
  current_period_end?: number | null;
  items?: { data?: PeriodItem[] | null } | null;
};

type InvoiceLike = {
  subscription?: string | { id?: string } | null;
  parent?: {
    type?: string | null;
    subscription_details?: {
      subscription?: string | { id?: string } | null;
    } | null;
  } | null;
};

function idOf(value: string | { id?: string } | null | undefined): string | null {
  if (!value) return null;
  if (typeof value === "string") return value.trim() || null;
  const id = value.id?.trim() ?? "";
  return id || null;
}

function unixPeriodEnd(subscription: SubscriptionLike): number | null {
  const top = subscription.current_period_end;
  if (typeof top === "number" && Number.isFinite(top) && top > 0) return top;
  const ends = (subscription.items?.data ?? [])
    .map((item) => item.current_period_end)
    .filter((value): value is number => typeof value === "number" && Number.isFinite(value) && value > 0);
  if (ends.length === 0) return null;
  return Math.max(...ends);
}

export function invoiceSubscriptionId(invoice: InvoiceLike): string | null {
  const top = idOf(invoice.subscription ?? null);
  if (top) return top;
  return idOf(invoice.parent?.subscription_details?.subscription ?? null);
}

function priceIdOf(subscription: SubscriptionLike): string | null {
  const item = subscription.items?.data?.[0];
  const price = item?.price;
  if (!price) return null;
  return typeof price === "string" ? price : price.id ?? null;
}

function currencyOf(subscription: SubscriptionLike): string | null {
  const item = subscription.items?.data?.[0];
  const price = item?.price;
  if (!price || typeof price === "string") return subscription.currency ?? null;
  return price.currency ?? subscription.currency ?? null;
}

function userIdFromMetadata(meta: Stripe.Metadata | null | undefined): string | null {
  const id = meta?.supabase_user_id?.trim() || meta?.user_id?.trim() || "";
  return id || null;
}

export function recordFromStripeSubscription(
  subscription: Stripe.Subscription,
  userId: string,
  previous?: SubscriptionRecord | null,
): SubscriptionRecord {
  return {
    userId,
    stripeCustomerId: customerIdOf(subscription.customer) ?? previous?.stripeCustomerId ?? null,
    stripeSubscriptionId: subscription.id,
    status: subscription.status,
    priceId: priceIdOf(subscription) ?? previous?.priceId ?? null,
    currency: currencyOf(subscription) ?? previous?.currency ?? null,
    trialEnd: isoFromUnix(subscription.trial_end) ?? previous?.trialEnd ?? null,
    currentPeriodEnd: isoFromUnix(unixPeriodEnd(subscription as SubscriptionLike)) ?? previous?.currentPeriodEnd ?? null,
    cancelAtPeriodEnd: subscription.cancel_at_period_end === true,
    trialWillEndAt: previous?.trialWillEndAt ?? null,
  };
}

async function resolveUserId(
  store: StripeEventStore,
  input: { metadata?: Stripe.Metadata | null; customerId?: string | null; clientReferenceId?: string | null },
): Promise<string | null> {
  const fromMeta = userIdFromMetadata(input.metadata);
  if (fromMeta) return fromMeta;
  const fromRef = input.clientReferenceId?.trim() ?? "";
  if (fromRef) return fromRef;
  if (input.customerId) {
    const existing = await store.readByCustomerId(input.customerId);
    if (existing) return existing.userId;
  }
  return null;
}

async function saveSubscription(
  store: StripeEventStore,
  subscription: Stripe.Subscription,
  hintUserId?: string | null,
): Promise<void> {
  const customerId = customerIdOf(subscription.customer);
  const userId = hintUserId
    || userIdFromMetadata(subscription.metadata)
    || (customerId ? (await store.readByCustomerId(customerId))?.userId : null)
    || null;
  if (!userId) return;
  const previous = await store.readByUserId(userId);
  await store.upsert(recordFromStripeSubscription(subscription, userId, previous));
}

export async function applyStripeEvent(
  event: Stripe.Event,
  store: StripeEventStore,
  stripe: { subscriptions: { retrieve(id: string): Promise<Stripe.Subscription> } },
): Promise<{ handled: boolean }> {
  switch (event.type) {
    case "checkout.session.completed": {
      const session = event.data.object as Stripe.Checkout.Session;
      if (session.mode !== "subscription") return { handled: true };
      const customerId = customerIdOf(session.customer);
      const userId = await resolveUserId(store, {
        metadata: session.metadata,
        customerId,
        clientReferenceId: session.client_reference_id,
      });
      const subscriptionId = typeof session.subscription === "string"
        ? session.subscription
        : session.subscription?.id ?? null;
      if (!userId || !subscriptionId) return { handled: true };
      const subscription = await stripe.subscriptions.retrieve(subscriptionId);
      await saveSubscription(store, subscription, userId);
      return { handled: true };
    }
    case "customer.subscription.created":
    case "customer.subscription.updated":
    case "customer.subscription.deleted": {
      const subscription = event.data.object as Stripe.Subscription;
      await saveSubscription(store, subscription);
      return { handled: true };
    }
    case "customer.subscription.trial_will_end": {
      const subscription = event.data.object as Stripe.Subscription;
      const customerId = customerIdOf(subscription.customer);
      const userId = await resolveUserId(store, {
        metadata: subscription.metadata,
        customerId,
      });
      if (!userId) return { handled: true };
      const previous = await store.readByUserId(userId);
      const next = recordFromStripeSubscription(subscription, userId, previous);
      next.trialWillEndAt = new Date().toISOString();
      await store.upsert(next);
      return { handled: true };
    }
    case "invoice.payment_failed": {
      const invoice = event.data.object as Stripe.Invoice;
      const subscriptionId = invoiceSubscriptionId(invoice as InvoiceLike);
      if (!subscriptionId) return { handled: true };
      const subscription = await stripe.subscriptions.retrieve(subscriptionId);
      await saveSubscription(store, subscription);
      return { handled: true };
    }
    default:
      return { handled: false };
  }
}
