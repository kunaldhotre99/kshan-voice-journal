import { billingConfigured, planFromSubscription, priceForRequest } from "@/lib/billing";
import { authenticateJournalRequest } from "@/lib/journalServer";
import { createServiceClient, readSubscriptionByUserId } from "@/lib/subscriptionStore";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  const price = priceForRequest(request);
  if (!billingConfigured()) {
    return Response.json(planFromSubscription(null, { billingEnabled: false, price }));
  }

  const auth = await authenticateJournalRequest(request);
  if (!auth.ok) {
    return Response.json({
      ...planFromSubscription(null, { billingEnabled: true, price }),
      signedIn: false,
    });
  }

  const service = createServiceClient();
  if (!service) {
    return Response.json(planFromSubscription(null, { billingEnabled: false, price }));
  }

  try {
    const record = await readSubscriptionByUserId(service, auth.user.id);
    return Response.json({
      ...planFromSubscription(record, { billingEnabled: true, price }),
      signedIn: true,
    });
  } catch {
    return Response.json({ error: "unavailable" }, { status: 503 });
  }
}
