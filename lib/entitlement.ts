import { authenticateJournalRequest } from "./journalServer";
import { billingConfigured, planFromSubscription, priceForRequest, subscriptionIsEntitled } from "./billing";
import { createServiceClient, readSubscriptionByUserId } from "./subscriptionStore";

export type PaidAccess =
  | { ok: true; billingEnabled: false }
  | { ok: true; billingEnabled: true; userId: string }
  | { ok: false; status: number; error: string };

/**
 * Paid routes stay open while Stripe is unset, so the friends beta keeps working.
 * Once billing is live, the signed-in user must have a trial or Kshan Plus.
 */
export async function requirePaidAccess(request: Request): Promise<PaidAccess> {
  if (!billingConfigured()) return { ok: true, billingEnabled: false };
  const auth = await authenticateJournalRequest(request);
  if (!auth.ok) return { ok: false, status: auth.status, error: auth.error };
  const service = createServiceClient();
  if (!service) return { ok: false, status: 503, error: "unconfigured" };
  try {
    const record = await readSubscriptionByUserId(service, auth.user.id);
    if (!subscriptionIsEntitled(record)) return { ok: false, status: 402, error: "plus_required" };
    return { ok: true, billingEnabled: true, userId: auth.user.id };
  } catch {
    return { ok: false, status: 503, error: "unavailable" };
  }
}

export function paidAccessResponse(access: Extract<PaidAccess, { ok: false }>): Response {
  return Response.json({ error: access.error }, { status: access.status });
}

export async function readPlanForUser(request: Request, userId: string | null) {
  const price = priceForRequest(request);
  if (!billingConfigured()) {
    return planFromSubscription(null, { billingEnabled: false, price });
  }
  if (!userId) {
    return planFromSubscription(null, { billingEnabled: true, price });
  }
  const service = createServiceClient();
  if (!service) {
    return planFromSubscription(null, { billingEnabled: false, price });
  }
  const record = await readSubscriptionByUserId(service, userId);
  return planFromSubscription(record, { billingEnabled: true, price });
}
