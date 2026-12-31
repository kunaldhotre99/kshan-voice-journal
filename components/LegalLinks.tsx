"use client";

import { copyFor } from "@/lib/i18n";
import type { PreferredLanguage } from "@/lib/language";

export function LegalLinks({ preferredLanguage }: { preferredLanguage: PreferredLanguage }) {
  const copy = copyFor(preferredLanguage);
  return (
    <p className="fine legal-links" data-testid="legal-links">
      <a href="/terms">{copy.termsLink}</a>
      <span aria-hidden="true"> · </span>
      <a href="/privacy">{copy.privacyLink}</a>
    </p>
  );
}
