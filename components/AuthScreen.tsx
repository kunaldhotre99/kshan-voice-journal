"use client";

import { useEffect, useState, type FormEvent } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  GOOGLE_CONTINUE_LABEL,
  GOOGLE_CONTINUE_PENDING,
  googleOAuthRequest,
  interpretGoogleOAuth,
  interpretSignIn,
  interpretSignUp,
  validateAccountForm,
  type AccountProfile,
} from "@/lib/account";
import { Mark } from "./Mark";

function GoogleGlyph() {
  return (
    <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
      <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
      <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
      <path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
      <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
    </svg>
  );
}

export function AuthScreen({
  client,
  onSignedIn,
  initialError = null,
}: {
  client: SupabaseClient;
  onSignedIn: (account: AccountProfile) => void;
  initialError?: string | null;
}) {
  const [mode, setMode] = useState<"sign-in" | "sign-up">("sign-in");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(initialError);
  const [pendingEmail, setPendingEmail] = useState<string | null>(null);
  const [busy, setBusy] = useState<"form" | "google" | null>(null);

  useEffect(() => {
    if (initialError) setError(initialError);
  }, [initialError]);

  function switchMode(next: "sign-in" | "sign-up") {
    setMode(next);
    setError(null);
    setPendingEmail(null);
  }

  async function continueWithGoogle() {
    if (busy) return;
    setBusy("google");
    setError(null);
    try {
      const { data, error: oauthError } = await client.auth.signInWithOAuth(
        googleOAuthRequest(window.location.origin),
      );
      const outcome = interpretGoogleOAuth({ error: oauthError, url: data?.url ?? null });
      if (outcome.status === "error") {
        setError(outcome.message);
        setBusy(null);
      }
    } catch {
      setError("We could not sign you in with Google just now. Try again in a moment.");
      setBusy(null);
    }
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    const parsed = validateAccountForm({ mode, name, email, password });
    if (!parsed.ok) {
      setError(parsed.message);
      return;
    }
    setBusy("form");
    setError(null);
    try {
      if (mode === "sign-up") {
        const { data, error: signError } = await client.auth.signUp({
          email: parsed.email,
          password: parsed.password,
          options: {
            data: { full_name: parsed.name },
            emailRedirectTo: window.location.origin,
          },
        });
        const outcome = interpretSignUp({
          email: parsed.email,
          error: signError,
          user: data.user,
          sessionUser: data.session?.user ?? null,
        });
        if (outcome.status === "signed-in") {
          onSignedIn(outcome.account);
          return;
        }
        if (outcome.status === "confirm-email") {
          setPendingEmail(outcome.email);
          setPassword("");
        } else {
          setError(outcome.message);
        }
      } else {
        const { data, error: signError } = await client.auth.signInWithPassword({
          email: parsed.email,
          password: parsed.password,
        });
        const outcome = interpretSignIn({
          error: signError,
          sessionUser: data.session?.user ?? null,
        });
        if (outcome.status === "signed-in") {
          onSignedIn(outcome.account);
          return;
        }
        if (outcome.status === "error") setError(outcome.message);
      }
    } catch {
      setError(mode === "sign-up"
        ? "We could not create the account just now. Try again in a moment."
        : "We could not sign you in just now. Try again in a moment.");
    }
    setBusy(null);
  }

  const creating = mode === "sign-up";

  return (
    <section className="screen auth-screen" data-testid="auth-screen" data-mode={mode}>
      <header className="top">
        <div className="brand">
          <Mark />
          <div>
            <p className="brand-name">Kshan</p>
            <p className="brand-sub">A minute with the Gita</p>
          </div>
        </div>
      </header>

      {pendingEmail ? (
        <div data-testid="auth-confirm">
          <p className="eyebrow">Almost there</p>
          <h1 className="display">Check your email.</h1>
          <p className="lede">We sent a confirmation link to {pendingEmail}. Open it, then come back and sign in.</p>
          <button type="button" className="btn primary wide" onClick={() => switchMode("sign-in")}>
            Back to sign in
          </button>
        </div>
      ) : (
        <>
          <p className="eyebrow">{creating ? "Create account" : "Welcome back"}</p>
          <h1 className="display">{creating ? "A place with your name." : "Sign in to your minutes."}</h1>
          <p className="lede">
            {creating
              ? "Add your name and email. Your minutes can then meet you on the next phone."
              : "The same account opens your week on any phone."}
          </p>

          <div className="seg auth-switch" role="tablist" aria-label="Account">
            <button type="button" className={!creating ? "on" : ""} disabled={busy !== null} onClick={() => switchMode("sign-in")}>
              Sign in
            </button>
            <button type="button" className={creating ? "on" : ""} disabled={busy !== null} onClick={() => switchMode("sign-up")}>
              Create account
            </button>
          </div>

          <button
            type="button"
            className="btn google wide"
            data-testid="auth-google"
            disabled={busy !== null}
            aria-busy={busy === "google"}
            onClick={() => void continueWithGoogle()}
          >
            <GoogleGlyph />
            {busy === "google" ? GOOGLE_CONTINUE_PENDING : GOOGLE_CONTINUE_LABEL}
          </button>
          <p className="auth-or" data-testid="auth-or">or</p>

          <form className="auth-form" onSubmit={(event) => void submit(event)} noValidate>
            {creating && (
              <label className="field">
                <span>Name</span>
                <input
                  data-testid="auth-name"
                  className="ph-no-capture"
                  data-ph-no-capture="true"
                  value={name}
                  onChange={(event) => setName(event.target.value)}
                  autoComplete="name"
                  autoCapitalize="words"
                  maxLength={80}
                  placeholder="First name"
                  enterKeyHint="next"
                  disabled={busy !== null}
                />
              </label>
            )}
            <label className="field">
              <span>Email</span>
              <input
                data-testid="auth-email"
                className="ph-no-capture"
                data-ph-no-capture="true"
                type="email"
                inputMode="email"
                value={email}
                onChange={(event) => setEmail(event.target.value)}
                autoComplete="email"
                autoCapitalize="none"
                spellCheck={false}
                maxLength={180}
                placeholder="you@example.com"
                enterKeyHint="next"
                disabled={busy !== null}
              />
            </label>
            <label className="field">
              <span>Password</span>
              <input
                data-testid="auth-password"
                className="ph-no-capture"
                data-ph-no-capture="true"
                type="password"
                value={password}
                onChange={(event) => setPassword(event.target.value)}
                autoComplete={creating ? "new-password" : "current-password"}
                minLength={6}
                maxLength={72}
                enterKeyHint="done"
                disabled={busy !== null}
              />
            </label>
            {creating && <p className="fine field-hint">At least 6 characters.</p>}
            {error && (
              <p className="note" role="alert" data-testid="auth-error">
                {error}
              </p>
            )}
            <button type="submit" className="btn primary wide" data-testid="auth-submit" disabled={busy !== null}>
              {busy === "form" ? (creating ? "Creating account" : "Signing in") : creating ? "Create account" : "Sign in"}
            </button>
          </form>
        </>
      )}
    </section>
  );
}
