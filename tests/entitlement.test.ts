import { afterEach, describe, expect, it } from "vitest";
import { POST as reflectPost } from "@/app/api/reflect/route";
import { POST as transcribePost } from "@/app/api/transcribe/route";
import { GET as pronounceGet } from "@/app/api/pronounce/route";
import { GET as translateGet } from "@/app/api/translate-verse/route";
import { GET as billingStatus } from "@/app/api/billing/status/route";

const KEYS = [
  "STRIPE_SECRET_KEY",
  "STRIPE_WEBHOOK_SECRET",
  "STRIPE_PRICE_USD_MONTHLY",
  "STRIPE_PRICE_INR_MONTHLY",
  "SUPABASE_SERVICE_ROLE_KEY",
  "NEXT_PUBLIC_SUPABASE_URL",
  "NEXT_PUBLIC_SUPABASE_ANON_KEY",
  "OPENAI_API_KEY",
] as const;

const saved = Object.fromEntries(KEYS.map((key) => [key, process.env[key]])) as Partial<Record<(typeof KEYS)[number], string | undefined>>;

function restore() {
  for (const key of KEYS) {
    if (saved[key] === undefined) delete process.env[key];
    else process.env[key] = saved[key];
  }
}

function enableBilling() {
  process.env.STRIPE_SECRET_KEY = "sk_test_123";
  process.env.STRIPE_WEBHOOK_SECRET = "whsec_123";
  process.env.STRIPE_PRICE_USD_MONTHLY = "price_usd";
  process.env.STRIPE_PRICE_INR_MONTHLY = "price_inr";
  process.env.SUPABASE_SERVICE_ROLE_KEY = "service-role";
  process.env.NEXT_PUBLIC_SUPABASE_URL = "https://example.supabase.co";
  process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY = "anon";
}

describe("paid route entitlement", () => {
  afterEach(() => restore());

  it("keeps paid routes open while Stripe is unset", async () => {
    for (const key of KEYS) delete process.env[key];
    const reflect = await reflectPost(new Request("http://local/api/reflect", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: "A quiet evening walk." }),
    }));
    expect(reflect.status).toBe(200);
    const payload = (await reflect.json()) as { fallback?: boolean };
    expect(payload.fallback).toBe(true);
  });

  it("rejects unsigned paid calls once billing is live", async () => {
    enableBilling();
    const reflect = await reflectPost(new Request("http://local/api/reflect", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: "A quiet evening walk." }),
    }));
    expect(reflect.status).toBe(401);

    const crisis = await reflectPost(new Request("http://local/api/reflect", {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-vercel-ip-country": "IN" },
      body: JSON.stringify({ text: "I am not feeling well. I feel like ending everything." }),
    }));
    expect(crisis.status).toBe(401);

    const transcribe = await transcribePost(new Request("http://local/api/transcribe", { method: "POST", body: new FormData() }));
    expect(transcribe.status).toBe(401);

    const pronounce = await pronounceGet(new Request("http://local/api/pronounce?verseId=2.47"));
    expect(pronounce.status).toBe(401);

    const translate = await translateGet(new Request("http://local/api/translate-verse?verseId=2.47&lang=hi"));
    expect(translate.status).toBe(401);
  });

  it("returns India pricing from the country header", async () => {
    for (const key of KEYS) delete process.env[key];
    const india = await billingStatus(new Request("http://local/api/billing/status", {
      headers: { "x-vercel-ip-country": "IN" },
    }));
    const usa = await billingStatus(new Request("http://local/api/billing/status", {
      headers: { "x-vercel-ip-country": "US" },
    }));
    expect(await india.json()).toMatchObject({ currency: "inr", amountLabel: "₹99", billingEnabled: false, entitled: true });
    expect(await usa.json()).toMatchObject({ currency: "usd", amountLabel: "$1.99" });
  });
});
