"use client";

import { useState, type FormEvent } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import {
  interpretSignIn,
  interpretSignUp,
  validateAccountForm,
  type AccountProfile,
} from "@/lib/account";
import { Mark } from "./Mark";

export function AuthScreen({
  client,
  onSignedIn,
}: {
  client: SupabaseClient;
  onSignedIn: (account: AccountProfile) => void;
}) {
  const [mode, setMode] = useState<"sign-in" | "sign-up">("sign-in");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [pendingEmail, setPendingEmail] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  function switchMode(next: "sign-in" | "sign-up") {
    setMode(next);
    setError(null);
    setPendingEmail(null);
  }

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (busy) return;
    const parsed = validateAccountForm({ mode, name, email, password });
    if (!parsed.ok) {
      setError(parsed.message);
      return;
    }
    setBusy(true);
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
    setBusy(false);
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
            <button type="button" className={!creating ? "on" : ""} onClick={() => switchMode("sign-in")}>
              Sign in
            </button>
            <button type="button" className={creating ? "on" : ""} onClick={() => switchMode("sign-up")}>
              Create account
            </button>
          </div>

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
              />
            </label>
            {creating && <p className="fine field-hint">At least 6 characters.</p>}
            {error && (
              <p className="note" role="alert" data-testid="auth-error">
                {error}
              </p>
            )}
            <button type="submit" className="btn primary wide" data-testid="auth-submit" disabled={busy}>
              {busy ? (creating ? "Creating account" : "Signing in") : creating ? "Create account" : "Sign in"}
            </button>
          </form>
        </>
      )}
    </section>
  );
}
