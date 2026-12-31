"use client";

import { useState } from "react";
import type { AccountProfile } from "@/lib/account";
import type { PlanSnapshot } from "@/lib/billing";
import { openCustomerPortal, startCheckout } from "@/lib/billingClient";
import { copyFor, fillCopy } from "@/lib/i18n";
import type { PreferredLanguage } from "@/lib/language";
import {
  applyThemePreference,
  readThemePreference,
  saveThemePreference,
  type ThemePreference,
} from "@/lib/theme";
import { FeedbackCard } from "./FeedbackCard";
import { LanguagePicker } from "./LanguagePicker";
import { LegalLinks } from "./LegalLinks";
import { ThemePicker } from "./ThemePicker";

function TierMark({ included, yes, no }: { included: boolean; yes: string; no: string }) {
  if (included) return <span className="compare-yes" role="img" aria-label={yes} />;
  return (
    <span className="compare-no" aria-label={no}>
      -
    </span>
  );
}

function planLabel(plan: PlanSnapshot | null, copy: ReturnType<typeof copyFor>): string {
  if (!plan || !plan.billingEnabled) return copy.planPlus;
  if (plan.plan === "trial") return copy.planTrial;
  if (plan.plan === "plus") return copy.planPlus;
  return copy.planFree;
}

export function ProScreen({
  onContinue,
  account,
  onSignOut,
  preferredLanguage,
  onPreferredLanguage,
  plan,
  signedIn,
}: {
  onContinue: () => void;
  account?: AccountProfile | null;
  onSignOut?: () => void;
  preferredLanguage: PreferredLanguage;
  onPreferredLanguage: (language: PreferredLanguage) => void;
  plan: PlanSnapshot | null;
  signedIn: boolean;
}) {
  const copy = copyFor(preferredLanguage);
  const [busy, setBusy] = useState<"checkout" | "portal" | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const [theme, setTheme] = useState<ThemePreference>(() => readThemePreference());
  const billingEnabled = plan?.billingEnabled === true;
  const entitled = plan?.entitled !== false;
  const amount = plan?.amountLabel ?? "$1.99";
  const rows = [
    { feature: copy.featureTyped, free: true, pro: true },
    { feature: copy.featurePrivate, free: true, pro: true },
    { feature: copy.featureCrisis, free: true, pro: true },
    { feature: copy.featureVoice, free: false, pro: true },
    { feature: copy.featureVerse, free: false, pro: true },
    { feature: copy.featureReflection, free: false, pro: true },
    { feature: copy.featureTrends, free: false, pro: true },
    { feature: copy.featureCloud, free: false, pro: true },
    { feature: copy.featureWidget, free: false, pro: true },
  ];

  async function onCheckout() {
    if (!billingEnabled) return;
    if (!signedIn) {
      setNote(copy.signInToSubscribe);
      return;
    }
    setBusy("checkout");
    setNote(null);
    const result = await startCheckout();
    setBusy(null);
    if ("url" in result) {
      window.location.assign(result.url);
      return;
    }
    setNote(copy.checkoutFailed);
  }

  async function onPortal() {
    setBusy("portal");
    setNote(null);
    const result = await openCustomerPortal();
    setBusy(null);
    if ("url" in result) {
      window.location.assign(result.url);
      return;
    }
    setNote(copy.checkoutFailed);
  }

  return (
    <section className="screen" data-screen="profile" aria-labelledby="profile-title">
      <h1 id="profile-title" className="eyebrow profile-heading">{copy.profile}</h1>

      {account && onSignOut && (
        <section className="account" data-testid="account" aria-labelledby="account-title">
          <p className="eyebrow">{copy.account}</p>
          <h2 id="account-title" className="account-name">{account.fullName || copy.signedIn}</h2>
          {account.email ? <p className="account-email">{account.email}</p> : null}
          <p className="fine">{entitled ? copy.journalStays : copy.featurePrivate}</p>
          <button type="button" className="btn ghost wide" data-testid="sign-out" onClick={onSignOut}>
            {copy.signOut}
          </button>
        </section>
      )}

      <section className="account language-card" data-testid="preferred-language" aria-labelledby="language-title">
        <p className="eyebrow">{copy.preferredLanguage}</p>
        <h2 id="language-title" className="account-name">{copy.reflectionsInWords}</h2>
        <p className="fine">{copy.languageCardBody}</p>
        <LanguagePicker value={preferredLanguage} onChange={onPreferredLanguage} labelledBy="language-title" preferredLanguage={preferredLanguage} />
      </section>

      <section className="account theme-card" data-testid="theme-setting" aria-labelledby="theme-title">
        <p className="eyebrow">{copy.theme}</p>
        <h2 id="theme-title" className="account-name">{copy.theme}</h2>
        <p className="fine">{copy.themeCardBody}</p>
        <ThemePicker
          value={theme}
          labelledBy="theme-title"
          preferredLanguage={preferredLanguage}
          onChange={(next) => {
            const saved = saveThemePreference(next);
            setTheme(saved);
            applyThemePreference(saved);
          }}
        />
      </section>

      <section className="membership" data-testid="plan-section" aria-labelledby="membership-title">
        <p className="eyebrow">{copy.planEyebrow}</p>
        <h2 id="membership-title" className="display">{planLabel(plan, copy)}</h2>
        {plan?.plan === "trial" && plan.trialDaysLeft != null ? (
          <p className="lede" data-testid="trial-days">{fillCopy(copy.trialDaysLeft, { count: plan.trialDaysLeft })}</p>
        ) : (
          <p className="lede">{copy.quietSubscription}</p>
        )}

        <div className="price">
          <span>{amount}</span>
          <em>{copy.perMonth}</em>
        </div>

        <div className="compare">
          <h3 id="compare-title" className="section-label">{copy.freeVsPro}</h3>
          <p className="compare-plan">{copy.proPrice} · {amount} {copy.perMonth}</p>
          <table aria-labelledby="compare-title">
            <thead>
              <tr>
                <th scope="col">{copy.feature}</th>
                <th scope="col">{copy.free}</th>
                <th scope="col">{copy.pro}</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.feature}>
                  <th scope="row">{row.feature}</th>
                  <td><TierMark included={row.free} yes={copy.included} no={copy.notIncluded} /></td>
                  <td><TierMark included={row.pro} yes={copy.included} no={copy.notIncluded} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {!billingEnabled ? (
          <p className="fine" data-testid="billing-coming-soon">{copy.billingComingSoon}</p>
        ) : entitled && plan?.canManage ? (
          <>
            <button type="button" className="btn primary wide pro-cta" data-testid="manage-subscription" disabled={busy !== null} onClick={() => void onPortal()}>
              {copy.manageSubscription}
            </button>
            <p className="fine">{copy.cancelAnytime}</p>
          </>
        ) : (
          <>
            <button type="button" className="btn primary wide pro-cta" data-testid="go-pro" disabled={busy !== null} onClick={() => void onCheckout()}>
              {copy.startTrial}
            </button>
            <p className="fine">{copy.trialReminder}</p>
          </>
        )}
        {note ? <p className="fine" role="status">{note}</p> : null}
      </section>

      <FeedbackCard preferredLanguage={preferredLanguage} />

      <section className="account" data-testid="privacy-note" aria-labelledby="privacy-title">
        <p className="eyebrow">{copy.privacyTitle}</p>
        <h2 id="privacy-title" className="account-name">{copy.privacyTitle}</h2>
        <p className="fine">{copy.privacyBody}</p>
        <LegalLinks preferredLanguage={preferredLanguage} />
      </section>

      <p className="fine boundary-note" data-testid="boundary-note">{copy.boundaryNote}</p>
    </section>
  );
}
