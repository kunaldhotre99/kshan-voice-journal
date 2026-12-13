export type AccountProfile = {
  id: string;
  email: string;
  fullName: string;
  firstName: string;
};

export type AuthUserShape = {
  id?: string | null;
  email?: string | null;
  identities?: unknown[] | null;
  user_metadata?: Record<string, unknown> | null;
};

export type AuthOutcome =
  | { status: "signed-in"; account: AccountProfile }
  | { status: "confirm-email"; email: string }
  | { status: "error"; message: string };

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function firstNameFrom(fullName: string): string {
  const name = fullName.trim().replace(/\s+/g, " ");
  if (!name) return "";
  return name.split(" ")[0] ?? "";
}

/** A metadata string that can greet someone. An email address is not a name. */
function metadataName(value: unknown): string {
  if (typeof value !== "string") return "";
  const name = value.trim().replace(/\s+/g, " ");
  if (!name || name.includes("@")) return "";
  return name;
}

/**
 * Display name taken from the email prefix when Google sends no profile name.
 * Dots and underscores become spaces, and a plus-tag is left off.
 */
export function nameFromEmailPrefix(email: string): string {
  const local = email.trim().toLowerCase().split("@")[0] ?? "";
  const bare = (local.split("+")[0] ?? "").replace(/[._]+/g, " ").replace(/\s+/g, " ").trim();
  if (!bare) return "";
  return bare
    .split(" ")
    .map((word) => (word ? word.charAt(0).toUpperCase() + word.slice(1) : ""))
    .filter(Boolean)
    .join(" ");
}

export function accountFromAuthUser(user: AuthUserShape | null | undefined): AccountProfile | null {
  const id = user?.id?.trim() ?? "";
  if (!id) return null;
  const meta = user?.user_metadata;
  const fromFull = metadataName(meta?.full_name);
  const fromName = metadataName(meta?.name);
  const email = user?.email?.trim().toLowerCase() ?? "";
  const fullName = fromFull || fromName || nameFromEmailPrefix(email);
  return {
    id,
    email,
    fullName,
    firstName: firstNameFrom(fullName),
  };
}

export const GOOGLE_CONTINUE_LABEL = "Continue with Google";
export const GOOGLE_CONTINUE_PENDING = "Continuing with Google";

export function googleOAuthRequest(origin: string): {
  provider: "google";
  options: { redirectTo: string };
} {
  return { provider: "google", options: { redirectTo: origin } };
}

export function friendlyGoogleMessage(raw: string): string {
  const message = raw.toLowerCase();
  if (
    message.includes("cancel")
    || message.includes("access_denied")
    || message.includes("access denied")
    || message.includes("user denied")
  ) {
    return "Google sign-in was cancelled. You can try again, or use your email.";
  }
  if (message.includes("not enabled") || message.includes("unsupported provider")) {
    return "Google sign-in is not turned on for this Kshan project yet.";
  }
  return "We could not sign you in with Google just now. Try again in a moment.";
}

export function interpretGoogleOAuth(input: {
  error: { message?: string } | null;
  url?: string | null;
}): { status: "redirect" } | { status: "error"; message: string } {
  if (input.error) return { status: "error", message: friendlyGoogleMessage(input.error.message ?? "") };
  if (!input.url?.trim()) {
    return { status: "error", message: "Google sign-in did not start. Try again in a moment." };
  }
  return { status: "redirect" };
}

export type AuthCallback =
  | { kind: "none" }
  | { kind: "code"; code: string }
  | { kind: "implicit"; accessToken: string; refreshToken: string }
  | { kind: "error"; message: string };

function callbackParams(href: string): { search: URLSearchParams; hash: URLSearchParams } | null {
  try {
    const url = new URL(href);
    const hash = url.hash.startsWith("#") ? url.hash.slice(1) : url.hash;
    return { search: url.searchParams, hash: new URLSearchParams(hash) };
  } catch {
    return null;
  }
}

/** Reads a Google return: PKCE `code`, an implicit hash, or an error. */
export function readAuthCallback(href: string): AuthCallback {
  const parts = callbackParams(href);
  if (!parts) return { kind: "none" };
  const error = parts.search.get("error_description")
    || parts.hash.get("error_description")
    || parts.search.get("error")
    || parts.hash.get("error")
    || "";
  if (error.trim()) return { kind: "error", message: friendlyGoogleMessage(error) };
  const code = parts.search.get("code")?.trim() ?? "";
  if (code) return { kind: "code", code };
  const accessToken = parts.hash.get("access_token")?.trim() ?? "";
  const refreshToken = parts.hash.get("refresh_token")?.trim() ?? "";
  if (accessToken && refreshToken) return { kind: "implicit", accessToken, refreshToken };
  return { kind: "none" };
}

const AUTH_QUERY_KEYS = ["code", "error", "error_code", "error_description", "sb_flow_id"];
const AUTH_HASH_KEYS = [
  "access_token",
  "refresh_token",
  "expires_in",
  "expires_at",
  "token_type",
  "type",
  "provider_token",
  "provider_refresh_token",
  "error",
  "error_code",
  "error_description",
];

/** Path to show after the auth params are gone, so a refresh does not reuse a code. */
export function stripAuthCallback(href: string): string {
  const url = new URL(href);
  for (const key of AUTH_QUERY_KEYS) url.searchParams.delete(key);
  const hash = new URLSearchParams(url.hash.startsWith("#") ? url.hash.slice(1) : "");
  if (AUTH_HASH_KEYS.some((key) => hash.has(key))) url.hash = "";
  const search = url.searchParams.toString();
  return `${url.pathname}${search ? `?${search}` : ""}${url.hash}`;
}

export type AuthPickupPlan = "use-session" | "exchange-code" | "set-implicit" | "show-error" | "show-auth";

/** What to do after Google returns, once we know whether a session is already stored. */
export function authPickupPlan(callback: AuthCallback, hasSession: boolean): AuthPickupPlan {
  if (callback.kind === "error") return "show-error";
  if (hasSession) return "use-session";
  if (callback.kind === "code") return "exchange-code";
  if (callback.kind === "implicit") return "set-implicit";
  return "show-auth";
}

type RedirectSession = { user: AuthUserShape | null } | null;

export type AuthRedirectClient = {
  auth: {
    getSession(): Promise<{ data: { session: RedirectSession }; error: { message?: string } | null }>;
    exchangeCodeForSession(code: string): Promise<{ data: { session: RedirectSession }; error: { message?: string } | null }>;
    setSession(tokens: { access_token: string; refresh_token: string }): Promise<{ data: { session: RedirectSession }; error: { message?: string } | null }>;
  };
};

export type AuthRedirectResult =
  | { status: "signed-in"; account: AccountProfile; href: string }
  | { status: "error"; message: string; href: string }
  | { status: "signed-out"; href: string };

/**
 * Picks up the session after Google returns.
 * `detectSessionInUrl` may already have stored an implicit hash.
 * A leftover PKCE `code` is exchanged here, and a leftover hash is applied with `setSession`.
 */
export async function settleAuthCallback(client: AuthRedirectClient, href: string): Promise<AuthRedirectResult> {
  const callback = readAuthCallback(href);
  const nextHref = stripAuthCallback(href);
  if (callback.kind === "error") return { status: "error", message: callback.message, href: nextHref };
  const existing = await client.auth.getSession();
  const existingAccount = accountFromAuthUser(existing.data.session?.user);
  const plan = authPickupPlan(callback, Boolean(existingAccount));
  if (plan === "use-session" && existingAccount) {
    return { status: "signed-in", account: existingAccount, href: nextHref };
  }
  if (plan === "exchange-code" && callback.kind === "code") {
    const exchanged = await client.auth.exchangeCodeForSession(callback.code);
    const account = accountFromAuthUser(exchanged.data.session?.user);
    if (account) return { status: "signed-in", account, href: nextHref };
    return { status: "error", message: friendlyGoogleMessage(exchanged.error?.message ?? ""), href: nextHref };
  }
  if (plan === "set-implicit" && callback.kind === "implicit") {
    const set = await client.auth.setSession({
      access_token: callback.accessToken,
      refresh_token: callback.refreshToken,
    });
    const account = accountFromAuthUser(set.data.session?.user);
    if (account) return { status: "signed-in", account, href: nextHref };
    return { status: "error", message: friendlyGoogleMessage(set.error?.message ?? ""), href: nextHref };
  }
  return { status: "signed-out", href: nextHref };
}

export function validateAccountForm(input: {
  mode: "sign-in" | "sign-up";
  name?: string;
  email: string;
  password: string;
}): { ok: true; name: string; email: string; password: string } | { ok: false; message: string } {
  const email = input.email.trim().toLowerCase();
  const password = input.password;
  const name = (input.name ?? "").trim().replace(/\s+/g, " ");
  if (input.mode === "sign-up" && !name) {
    return { ok: false, message: "Add your name so Kshan knows how to greet you." };
  }
  if (input.mode === "sign-up" && name.length > 80) {
    return { ok: false, message: "That name is a little long. Use the name you go by." };
  }
  if (!email || !password) {
    return {
      ok: false,
      message: input.mode === "sign-up" ? "Add your email and a password." : "Add your email and password.",
    };
  }
  if (!EMAIL.test(email) || email.length > 180) {
    return { ok: false, message: "That email does not look complete." };
  }
  if (password.length < 6) {
    return { ok: false, message: "Choose a password of at least 6 characters." };
  }
  return { ok: true, name, email, password };
}

export function friendlyAuthMessage(raw: string, mode: "sign-in" | "sign-up"): string {
  const message = raw.toLowerCase();
  if (message.includes("email not confirmed")) {
    return "Open the confirmation link in your email, then sign in.";
  }
  if (message.includes("invalid login") || message.includes("invalid credentials")) {
    return "That email and password did not match. Try again, or create an account.";
  }
  if (message.includes("already registered") || message.includes("user already exists")) {
    return "That email already has an account. Sign in instead.";
  }
  if (message.includes("password")) {
    return "Choose a password of at least 6 characters.";
  }
  if (message.includes("invalid email") || message.includes("unable to validate email")) {
    return "That email does not look complete.";
  }
  if (mode === "sign-up") return "We could not create the account just now. Try again in a moment.";
  return "We could not sign you in just now. Try again in a moment.";
}

export function interpretSignUp(input: {
  email: string;
  error: { message?: string } | null;
  user: AuthUserShape | null;
  sessionUser: AuthUserShape | null;
}): AuthOutcome {
  if (input.error?.message) return { status: "error", message: friendlyAuthMessage(input.error.message, "sign-up") };
  const signedIn = accountFromAuthUser(input.sessionUser);
  if (signedIn) return { status: "signed-in", account: signedIn };
  const identities = input.user?.identities;
  if (Array.isArray(identities) && identities.length === 0) {
    return { status: "error", message: "That email already has an account. Sign in instead." };
  }
  if (input.user) return { status: "confirm-email", email: input.email.trim().toLowerCase() };
  return { status: "error", message: "We could not create the account just now. Try again in a moment." };
}

export function interpretSignIn(input: {
  error: { message?: string } | null;
  sessionUser: AuthUserShape | null;
}): AuthOutcome {
  if (input.error?.message) return { status: "error", message: friendlyAuthMessage(input.error.message, "sign-in") };
  const account = accountFromAuthUser(input.sessionUser);
  if (account) return { status: "signed-in", account };
  return { status: "error", message: "We could not sign you in just now. Try again in a moment." };
}
