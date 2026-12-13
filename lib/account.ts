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

export function accountFromAuthUser(user: AuthUserShape | null | undefined): AccountProfile | null {
  const id = user?.id?.trim() ?? "";
  if (!id) return null;
  const meta = user?.user_metadata;
  const fromFull = typeof meta?.full_name === "string" ? meta.full_name : "";
  const fromName = typeof meta?.name === "string" ? meta.name : "";
  const fullName = (fromFull || fromName).trim().replace(/\s+/g, " ");
  const email = user?.email?.trim().toLowerCase() ?? "";
  return {
    id,
    email,
    fullName,
    firstName: firstNameFrom(fullName),
  };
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
