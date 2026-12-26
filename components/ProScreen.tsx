import type { AccountProfile } from "@/lib/account";
import { copyFor } from "@/lib/i18n";
import type { PreferredLanguage } from "@/lib/language";
import { BetaFeedback } from "./BetaFeedback";
import { LanguagePicker } from "./LanguagePicker";

function TierMark({ included, yes, no }: { included: boolean; yes: string; no: string }) {
  if (included) return <span className="compare-yes" role="img" aria-label={yes} />;
  return (
    <span className="compare-no" aria-label={no}>
      -
    </span>
  );
}

export function ProScreen({
  onContinue,
  account,
  onSignOut,
  preferredLanguage,
  onPreferredLanguage,
}: {
  onContinue: () => void;
  account?: AccountProfile | null;
  onSignOut?: () => void;
  preferredLanguage: PreferredLanguage;
  onPreferredLanguage: (language: PreferredLanguage) => void;
}) {
  const copy = copyFor(preferredLanguage);
  const rows = [
    { feature: copy.featureVoice, free: true, pro: true },
    { feature: copy.featurePrivate, free: true, pro: true },
    { feature: copy.featureVerse, free: false, pro: true },
    { feature: copy.featureReflection, free: false, pro: true },
    { feature: copy.featureTrends, free: false, pro: true },
    { feature: copy.featureWidget, free: false, pro: true },
  ];

  return (
    <section className="screen" data-screen="profile" aria-labelledby="profile-title">
      <h1 id="profile-title" className="eyebrow profile-heading">{copy.profile}</h1>

      {account && onSignOut && (
        <section className="account" data-testid="account" aria-labelledby="account-title">
          <p className="eyebrow">{copy.account}</p>
          <h2 id="account-title" className="account-name">{account.fullName || copy.signedIn}</h2>
          {account.email ? <p className="account-email">{account.email}</p> : null}
          <p className="fine">{copy.journalStays}</p>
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

      <section className="membership" aria-labelledby="membership-title">
        <h2 id="membership-title" className="display">{copy.dailyFree}</h2>
        <p className="lede">{copy.quietSubscription}</p>

        <div className="price">
          <span>$1.99</span>
          <em>{copy.perMonth}</em>
        </div>

        <div className="compare">
          <h3 id="compare-title" className="section-label">{copy.freeVsPro}</h3>
          <p className="compare-plan">{copy.proPrice}</p>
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

        <button type="button" className="btn primary wide pro-cta" data-testid="go-pro" onClick={onContinue}>
          {copy.goPro}
        </button>
        <p className="fine">{copy.nothingCharged}</p>
      </section>

      <BetaFeedback preferredLanguage={preferredLanguage} />

      <section className="account" data-testid="privacy-note" aria-labelledby="privacy-title">
        <p className="eyebrow">{copy.privacyTitle}</p>
        <h2 id="privacy-title" className="account-name">{copy.privacyTitle}</h2>
        <p className="fine">{copy.privacyBody}</p>
      </section>

      <p className="fine boundary-note" data-testid="boundary-note">{copy.boundaryNote}</p>
    </section>
  );
}
