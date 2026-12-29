import type { PlanSnapshot } from "./billing";
import { getSupabaseBrowserClient } from "./supabase";

export async function billingAccessToken(): Promise<string | null> {
  const client = getSupabaseBrowserClient();
  if (!client) return null;
  try {
    const { data } = await client.auth.getSession();
    const token = data.session?.access_token?.trim() ?? "";
    return token || null;
  } catch {
    return null;
  }
}

export async function billingAuthHeaders(extra?: HeadersInit): Promise<Headers> {
  const headers = new Headers(extra);
  const token = await billingAccessToken();
  if (token) headers.set("Authorization", `Bearer ${token}`);
  return headers;
}

export async function paidFetch(input: RequestInfo | URL, init: RequestInit = {}): Promise<Response> {
  const headers = await billingAuthHeaders(init.headers);
  return fetch(input, { ...init, headers });
}

export async function fetchPlanStatus(): Promise<PlanSnapshot | null> {
  try {
    const headers = await billingAuthHeaders();
    const response = await fetch("/api/billing/status", { headers });
    if (!response.ok) return null;
    return (await response.json()) as PlanSnapshot;
  } catch {
    return null;
  }
}

export async function startCheckout(): Promise<{ url: string } | { error: string }> {
  try {
    const headers = await billingAuthHeaders({ "Content-Type": "application/json" });
    const response = await fetch("/api/stripe/checkout", { method: "POST", headers });
    const data = (await response.json()) as { url?: unknown; error?: unknown };
    if (!response.ok || typeof data.url !== "string") {
      return { error: typeof data.error === "string" ? data.error : "unavailable" };
    }
    return { url: data.url };
  } catch {
    return { error: "unavailable" };
  }
}

export async function openCustomerPortal(): Promise<{ url: string } | { error: string }> {
  try {
    const headers = await billingAuthHeaders({ "Content-Type": "application/json" });
    const response = await fetch("/api/stripe/portal", { method: "POST", headers });
    const data = (await response.json()) as { url?: unknown; error?: unknown };
    if (!response.ok || typeof data.url !== "string") {
      return { error: typeof data.error === "string" ? data.error : "unavailable" };
    }
    return { url: data.url };
  } catch {
    return { error: "unavailable" };
  }
}
