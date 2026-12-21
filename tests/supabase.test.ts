import { describe, expect, it } from "vitest";
import {
  accountFromAuthUser,
  authPickupPlan,
  firstNameFrom,
  friendlyAuthMessage,
  friendlyGoogleMessage,
  GOOGLE_CONTINUE_LABEL,
  GOOGLE_CONTINUE_PENDING,
  googleOAuthRequest,
  interpretGoogleOAuth,
  interpretSignIn,
  interpretSignUp,
  nameFromEmailPrefix,
  readAuthCallback,
  settleAuthCallback,
  stripAuthCallback,
  validateAccountForm,
  type AuthRedirectClient,
  type AuthUserShape,
} from "@/lib/account";
import { identifyPayload, nextAnalyticsIdentity } from "@/lib/analytics";
import { adoptCloud, applyLoadedJournal, canonicalEntry, entryFromRow, entryToRow, journalAfterSignOut, reconcileEntries, syncPlan } from "@/lib/journalSync";
import { readSupabasePublicConfig } from "@/lib/supabase";
import { ANONYMOUS_ENTRIES_KEY, forgetAccountCache, pendingDeletesKey, pendingSyncKey, userEntriesKey } from "@/lib/storage";
import type { Entry } from "@/lib/types";

const JOURNAL =
  "I am a beginner learner driver and i have an exam tomorrow. The drive test in vicroads. I urgently need to get the driving licence.";

const USER = "11111111-1111-4111-8111-111111111111";

function entry(id: string, overrides: Partial<Entry> = {}): Entry {
  return {
    id,
    createdAt: "2026-12-01T10:00:00.000Z",
    text: "The evening walk was quiet and good.",
    source: "text",
    mood: "Grateful",
    moodSource: "auto",
    verseId: "2.47",
    explanation: "A short note for the walk.",
    takeaway: "Keep the walk.",
    themes: ["gratitude"],
    reflectionSource: "local",
    alternates: [{
      verseId: "2.48",
      explanation: "Another note.",
      takeaway: "Stay even.",
      themes: ["equanimity"],
    }],
    widgetCluster: [{ verseId: "2.47", meaning: "You may work.", takeaway: "Keep the walk." }],
    ...overrides,
  };
}

const DASH = /[\u2013\u2014]/;

describe("supabase fallback", () => {
  it("stays local when the url or key is missing, and accepts the publishable key name", () => {
    expect(readSupabasePublicConfig({})).toBeNull();
    expect(readSupabasePublicConfig({ NEXT_PUBLIC_SUPABASE_URL: "https://kshan.supabase.co" })).toBeNull();
    expect(readSupabasePublicConfig({ NEXT_PUBLIC_SUPABASE_ANON_KEY: "anon" })).toBeNull();
    expect(readSupabasePublicConfig({
      NEXT_PUBLIC_SUPABASE_URL: "   ",
      NEXT_PUBLIC_SUPABASE_ANON_KEY: "anon",
    })).toBeNull();
    expect(readSupabasePublicConfig({
      NEXT_PUBLIC_SUPABASE_URL: "https://kshan.supabase.co",
      NEXT_PUBLIC_SUPABASE_ANON_KEY: "   ",
      NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "   ",
    })).toBeNull();
    expect(readSupabasePublicConfig({ NEXT_PUBLIC_SUPABASE_URL: "not a url", NEXT_PUBLIC_SUPABASE_ANON_KEY: "anon" })).toBeNull();

    expect(readSupabasePublicConfig({
      NEXT_PUBLIC_SUPABASE_URL: "https://kshan.supabase.co",
      NEXT_PUBLIC_SUPABASE_ANON_KEY: "anon-key",
    })).toEqual({ url: "https://kshan.supabase.co", anonKey: "anon-key" });

    expect(readSupabasePublicConfig({
      NEXT_PUBLIC_SUPABASE_URL: "https://kshan.supabase.co/",
      NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "publishable-key",
    })).toEqual({ url: "https://kshan.supabase.co/", anonKey: "publishable-key" });

    expect(readSupabasePublicConfig({
      NEXT_PUBLIC_SUPABASE_URL: "http://127.0.0.1:54321",
      NEXT_PUBLIC_SUPABASE_ANON_KEY: "local-anon",
      NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY: "ignored",
    })).toEqual({ url: "http://127.0.0.1:54321", anonKey: "local-anon" });
  });
});

describe("account sign-in", () => {
  it("keeps a first name, an immediate session, and a confirmation email", () => {
    expect(firstNameFrom("  Saanika   Shah ")).toBe("Saanika");
    expect(accountFromAuthUser({
      id: USER,
      email: "Saanika@Example.com",
      user_metadata: { full_name: "Saanika Shah" },
    })).toEqual({
      id: USER,
      email: "saanika@example.com",
      fullName: "Saanika Shah",
      firstName: "Saanika",
    });

    const sessionUser = { id: USER, email: "saanika@example.com", user_metadata: { full_name: "Saanika Shah" } };
    expect(interpretSignUp({
      email: "saanika@example.com",
      error: null,
      user: sessionUser,
      sessionUser,
    })).toEqual({
      status: "signed-in",
      account: { id: USER, email: "saanika@example.com", fullName: "Saanika Shah", firstName: "Saanika" },
    });

    expect(interpretSignUp({
      email: "saanika@example.com",
      error: null,
      user: { id: USER, email: "saanika@example.com", identities: [{ id: "identity" }] },
      sessionUser: null,
    })).toEqual({ status: "confirm-email", email: "saanika@example.com" });

    expect(interpretSignUp({
      email: "saanika@example.com",
      error: null,
      user: { id: USER, identities: [] },
      sessionUser: null,
    })).toEqual({ status: "error", message: "That email already has an account. Sign in instead." });

    expect(interpretSignIn({
      error: { message: "Email not confirmed" },
      sessionUser: null,
    }).status).toBe("error");
    const denied = interpretSignIn({
      error: { message: "Invalid login credentials" },
      sessionUser: null,
    });
    expect(denied.status === "error" ? denied.message : "").toBe("That email and password did not match. Try again, or create an account.");

    const messages = [
      validateAccountForm({ mode: "sign-up", name: "", email: "", password: "" }),
      validateAccountForm({ mode: "sign-in", email: "saanika", password: "secret" }),
      validateAccountForm({ mode: "sign-up", name: "Saanika", email: "saanika@example.com", password: "short" }),
      { message: friendlyAuthMessage("Email not confirmed", "sign-in") },
      { message: friendlyAuthMessage("Password should be at least 6 characters", "sign-up") },
    ];
    for (const item of messages) {
      if ("message" in item && item.message) expect(item.message).not.toMatch(DASH);
    }
    expect(validateAccountForm({
      mode: "sign-up",
      name: " Saanika Shah ",
      email: "Saanika@Example.com",
      password: "correct-horse",
    })).toEqual({ ok: true, name: "Saanika Shah", email: "saanika@example.com", password: "correct-horse" });
  });
});

function redirectClient(options: {
  session?: AuthUserShape | null;
  exchanged?: AuthUserShape | null;
  implicit?: AuthUserShape | null;
  failure?: string;
  onExchange?: () => void;
  onSetSession?: () => void;
}): AuthRedirectClient {
  const sessionOf = (user?: AuthUserShape | null) => ({ data: { session: user ? { user } : null }, error: null });
  return {
    auth: {
      getSession: async () => sessionOf(options.session),
      exchangeCodeForSession: async () => {
        options.onExchange?.();
        if (!options.exchanged) return { data: { session: null }, error: { message: options.failure ?? "bad code" } };
        return sessionOf(options.exchanged);
      },
      setSession: async () => {
        options.onSetSession?.();
        if (!options.implicit) return { data: { session: null }, error: { message: options.failure ?? "bad token" } };
        return sessionOf(options.implicit);
      },
    },
  };
}

describe("google sign-in", () => {
  it("starts Google OAuth back at this site, and explains a failure without a long dash", () => {
    expect(googleOAuthRequest("https://kshan.example")).toEqual({
      provider: "google",
      options: { redirectTo: "https://kshan.example" },
    });
    expect(interpretGoogleOAuth({
      error: null,
      url: "https://example.supabase.co/auth/v1/authorize?provider=google",
    })).toEqual({ status: "redirect" });
    const missing = interpretGoogleOAuth({ error: null, url: null });
    const disabled = interpretGoogleOAuth({ error: { message: "Provider (google) is not enabled" }, url: null });
    const cancelled = interpretGoogleOAuth({ error: { message: "access_denied" }, url: null });
    expect(missing).toEqual({ status: "error", message: "Google sign-in did not start. Try again in a moment." });
    expect(disabled).toEqual({ status: "error", message: "Google sign-in is not turned on for this Kshan project yet." });
    expect(cancelled).toEqual({ status: "error", message: "Google sign-in was cancelled. You can try again, or use your email." });
    for (const copy of [
      GOOGLE_CONTINUE_LABEL,
      GOOGLE_CONTINUE_PENDING,
      missing.status === "error" ? missing.message : "",
      disabled.status === "error" ? disabled.message : "",
      cancelled.status === "error" ? cancelled.message : "",
      friendlyGoogleMessage(""),
    ]) {
      expect(copy).not.toMatch(DASH);
    }
  });

  it("reads the Google name from full_name or name, then the email prefix, for the greeting and PostHog", () => {
    expect(nameFromEmailPrefix("Ada.Lovelace+journal@Gmail.com")).toBe("Ada Lovelace");
    expect(accountFromAuthUser({
      id: USER,
      email: "ada@gmail.com",
      user_metadata: { full_name: "Ada Lovelace", name: "Someone Else" },
    })).toMatchObject({ fullName: "Ada Lovelace", firstName: "Ada", email: "ada@gmail.com" });

    const fromName = accountFromAuthUser({
      id: USER,
      email: "grace@gmail.com",
      user_metadata: { full_name: "  ", name: "Grace Hopper" },
    });
    expect(fromName).toMatchObject({ fullName: "Grace Hopper", firstName: "Grace" });

    const fromEmail = accountFromAuthUser({
      id: USER,
      email: "ada.lovelace@gmail.com",
      user_metadata: { full_name: "", name: "ada.lovelace@gmail.com" },
    });
    expect(fromEmail).toMatchObject({
      fullName: "Ada Lovelace",
      firstName: "Ada",
      email: "ada.lovelace@gmail.com",
    });
    expect(identifyPayload({
      id: fromEmail?.id,
      name: fromEmail?.fullName,
      email: fromEmail?.email,
    })).toEqual({
      distinctId: USER,
      properties: { name: "Ada Lovelace", email: "ada.lovelace@gmail.com" },
    });
    expect(identifyPayload({
      id: fromName?.id,
      name: fromName?.fullName,
      email: fromName?.email,
    })?.properties).toEqual({ name: "Grace Hopper", email: "grace@gmail.com" });
  });

  it("uses a stored session, exchanges a PKCE code, or applies an implicit hash", async () => {
    const googleUser = {
      id: USER,
      email: "ada@gmail.com",
      user_metadata: { full_name: "Ada Lovelace" },
    };
    expect(readAuthCallback("https://kshan.example/?code=abc-123")).toEqual({ kind: "code", code: "abc-123" });
    expect(readAuthCallback("https://kshan.example/#access_token=tok&refresh_token=ref&token_type=bearer")).toEqual({
      kind: "implicit",
      accessToken: "tok",
      refreshToken: "ref",
    });
    const denied = readAuthCallback("https://kshan.example/?error=access_denied&error_description=User%20denied");
    expect(denied.kind).toBe("error");
    if (denied.kind === "error") expect(denied.message).not.toMatch(DASH);
    expect(readAuthCallback("https://kshan.example/")).toEqual({ kind: "none" });
    expect(stripAuthCallback("https://kshan.example/?code=abc-123&keep=1")).toBe("/?keep=1");
    expect(stripAuthCallback("https://kshan.example/#access_token=tok&refresh_token=ref")).toBe("/");

    expect(authPickupPlan({ kind: "code", code: "abc" }, true)).toBe("use-session");
    expect(authPickupPlan({ kind: "code", code: "abc" }, false)).toBe("exchange-code");
    expect(authPickupPlan({ kind: "implicit", accessToken: "tok", refreshToken: "ref" }, false)).toBe("set-implicit");
    expect(authPickupPlan({ kind: "error", message: "nope" }, false)).toBe("show-error");

    let exchanged = 0;
    const already = await settleAuthCallback(
      redirectClient({ session: googleUser, onExchange: () => { exchanged += 1; } }),
      "https://kshan.example/?code=abc-123",
    );
    expect(exchanged).toBe(0);
    expect(already).toMatchObject({
      status: "signed-in",
      href: "/",
      account: { firstName: "Ada", fullName: "Ada Lovelace" },
    });

    const fromCode = await settleAuthCallback(
      redirectClient({ exchanged: { id: USER, email: "ada.lovelace@gmail.com", user_metadata: {} } }),
      "https://kshan.example/?code=abc-123",
    );
    expect(fromCode).toMatchObject({
      status: "signed-in",
      href: "/",
      account: { firstName: "Ada", fullName: "Ada Lovelace", email: "ada.lovelace@gmail.com" },
    });

    let setHash = 0;
    const fromHash = await settleAuthCallback(
      redirectClient({
        implicit: { id: USER, email: "grace@gmail.com", user_metadata: { name: "Grace Hopper" } },
        onSetSession: () => { setHash += 1; },
      }),
      "https://kshan.example/#access_token=tok&refresh_token=ref",
    );
    expect(setHash).toBe(1);
    expect(fromHash).toMatchObject({
      status: "signed-in",
      href: "/",
      account: { firstName: "Grace", fullName: "Grace Hopper" },
    });

    const storedHash = await settleAuthCallback(
      redirectClient({
        session: googleUser,
        onSetSession: () => { setHash += 1; },
      }),
      "https://kshan.example/#access_token=tok&refresh_token=ref",
    );
    expect(setHash).toBe(1);
    expect(storedHash.status).toBe("signed-in");

    const failed = await settleAuthCallback(redirectClient({ failure: "access_denied" }), "https://kshan.example/?code=nope");
    expect(failed).toMatchObject({
      status: "error",
      href: "/",
      message: "Google sign-in was cancelled. You can try again, or use your email.",
    });
    const callbackError = await settleAuthCallback(
      redirectClient({ session: googleUser }),
      "https://kshan.example/?error=server_error&error_description=unavailable",
    );
    expect(callbackError.status).toBe("error");
    if (callbackError.status === "error") expect(callbackError.message).not.toMatch(DASH);
  });
});

describe("journal sync", () => {
  it("round-trips a minute and migrates only what the account does not have", () => {
    const saved = entry("m-1");
    const row = entryToRow(saved, USER);
    expect(row.user_id).toBe(USER);
    expect(row.body).toBe(saved.text);
    expect(row.verse_id).toBe("2.47");
    expect(row.alternates).toHaveLength(1);
    expect(entryFromRow({ ...row, created_at: "2026-12-01T10:00:00+00:00" }, USER)).toEqual(saved);
    expect(entryFromRow({ ...row, user_id: "someone-else" }, USER)).toBeNull();
    expect(entryFromRow({ ...row, mood: "Fine" })).toBeNull();
    expect(canonicalEntry(saved)).toEqual(saved);

    const other = entry("m-2", { text: "Another quiet minute.", createdAt: "2026-12-02T10:00:00.000Z" });
    const adopted = adoptCloud([saved], [saved, other]);
    expect(adopted.upload.map((item) => item.id)).toEqual(["m-2"]);
    expect(adopted.entries.map((item) => item.id)).toEqual(["m-2", "m-1"]);

    const changed = entry("m-1", { mood: "Calm", moodSource: "user" });
    const reconciled = reconcileEntries([saved], [changed]);
    expect(reconciled.upload.map((item) => item.mood)).toEqual(["Calm"]);
    expect(reconciled.entries[0]?.mood).toBe("Calm");

    const stale = [saved];
    const fromCloud = [entry("m-1", { mood: "Calm", moodSource: "user" })];
    expect(applyLoadedJournal(fromCloud, stale, stale).entries[0]?.mood).toBe("Calm");
    expect(applyLoadedJournal(fromCloud, stale, stale).upload).toEqual([]);
    const created = entry("m-3", { createdAt: "2026-12-03T10:00:00.000Z" });
    const duringLoad = applyLoadedJournal(fromCloud, stale, [...stale, created]);
    expect(duringLoad.upload.map((item) => item.id)).toEqual(["m-3"]);
    expect(duringLoad.entries.map((item) => item.id)).toEqual(["m-3", "m-1"]);

    expect(syncPlan([saved, other], []).clearAll).toBe(true);
    expect(syncPlan([saved], [changed]).upsert.map((item) => item.id)).toEqual(["m-1"]);
    expect(syncPlan([saved], [changed]).removeIds).toEqual([]);
  });

  it("clears cached journal keys on sign-out and leaves nothing to show", () => {
    const removed: string[] = [];
    forgetAccountCache({ removeItem: (key) => removed.push(key) }, USER);
    expect(removed).toEqual([
      ANONYMOUS_ENTRIES_KEY,
      userEntriesKey(USER),
      pendingSyncKey(USER),
      pendingDeletesKey(USER),
    ]);
    expect(journalAfterSignOut()).toEqual([]);
    expect(userEntriesKey(USER)).not.toBe(userEntriesKey("22222222-2222-4222-8222-222222222222"));
  });

  it("keeps the minute in the account row and out of the PostHog identity", () => {
    const saved = entry("m-1", { text: JOURNAL });
    expect(entryToRow(saved, USER).body).toContain("vicroads");
    const user = {
      id: USER,
      name: "Saanika Shah",
      email: "saanika@example.com",
      text: JOURNAL,
      transcript: JOURNAL,
      explanation: JOURNAL,
      reflection: JOURNAL,
    };
    let identity = nextAnalyticsIdentity(null, { type: "identify", user });
    expect(identity).toEqual({
      distinctId: USER,
      properties: { name: "Saanika Shah", email: "saanika@example.com" },
    });
    expect(JSON.stringify(identity)).not.toContain("vicroads");
    expect(identifyPayload({ id: USER, name: JOURNAL, email: "saanika@example.com" })?.properties.name).toBeUndefined();
    identity = nextAnalyticsIdentity(identity, { type: "reset" });
    expect(identity).toBeNull();
  });
});
