import type { AccountProfile } from "@/lib/account";
import type { PreferredLanguage } from "@/lib/language";
import { BetaFeedback } from "./BetaFeedback";
import { LanguagePicker } from "./LanguagePicker";

const PRO_FEATURES = [
  "A verse chosen for what you actually said",
  "A reflection in ordinary language",
  "Mood trends and a weekly insight",
  "A home-screen widget with today’s line",
] as const;

function TierMark({ included }: { included: boolean }) {
  if (included) return <span className="compare-yes" role="img" aria-label="Included" />;
  return (
    <span className="compare-no" aria-label="Not included">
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
  const rows = [
    { feature: "One 60-second voice note, every day", free: true, pro: true },
    { feature: "Saved privately to your account", free: true, pro: true },
    ...PRO_FEATURES.map((feature) => ({ feature, free: false, pro: true })),
  ];

  return (
    <section className="screen" data-screen="profile" aria-labelledby="profile-title">
      <h1 id="profile-title" className="eyebrow profile-heading">Profile</h1>

      {account && onSignOut && (
        <section className="account" data-testid="account" aria-labelledby="account-title">
          <p className="eyebrow">Account</p>
          <h2 id="account-title" className="account-name">{account.fullName || "Signed in"}</h2>
          {account.email ? <p className="account-email">{account.email}</p> : null}
          <p className="fine">Your journal stays with this account on every phone you open.</p>
          <button type="button" className="btn ghost wide" data-testid="sign-out" onClick={onSignOut}>
            Sign out
          </button>
        </section>
      )}

      <section className="account language-card" data-testid="preferred-language" aria-labelledby="language-title">
        <p className="eyebrow">Preferred language</p>
        <h2 id="language-title" className="account-name">Reflections in your words.</h2>
        <p className="fine">Speak or write in English, Hindi, Marathi, Kannada, Gujarati, or Tamil. The verse stays in Sanskrit, with the English translation.</p>
        <LanguagePicker value={preferredLanguage} onChange={onPreferredLanguage} labelledBy="language-title" />
      </section>

      <section className="membership" aria-labelledby="membership-title">
        <h2 id="membership-title" className="display">Daily journaling stays free.</h2>
        <p className="lede">A quiet subscription for the part that answers back. About the price of a cup of chai.</p>

        <div className="price">
          <span>$1.99</span>
          <em>per month</em>
        </div>

        <div className="compare">
          <h3 id="compare-title" className="section-label">Free vs Pro</h3>
          <p className="compare-plan">Pro · $1.99 / month</p>
          <table aria-labelledby="compare-title">
            <thead>
              <tr>
                <th scope="col">Feature</th>
                <th scope="col">Free</th>
                <th scope="col">Pro</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.feature}>
                  <th scope="row">{row.feature}</th>
                  <td><TierMark included={row.free} /></td>
                  <td><TierMark included={row.pro} /></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <button type="button" className="btn primary wide pro-cta" data-testid="go-pro" onClick={onContinue}>
          Go Pro
        </button>
        <p className="fine">
          Nothing is charged this week. The verse, the trends, and the widget stay open with daily journaling, so you can live with the whole day.
        </p>
      </section>

      <BetaFeedback />
    </section>
  );
}
