import type { AccountProfile } from "@/lib/account";
import { BetaFeedback } from "./BetaFeedback";

export function ProScreen({
  onContinue,
  account,
  onSignOut,
}: {
  onContinue: () => void;
  account?: AccountProfile | null;
  onSignOut?: () => void;
}) {
  return (
    <section className="screen" data-screen="pro">
      <p className="eyebrow">Pro</p>
      <h1 className="display">The minute stays free.</h1>
      <p className="lede">A quiet subscription for the part that answers back. About the price of a cup of chai.</p>

      <div className="price">
        <span>$1.99</span>
        <em>per month</em>
      </div>

      <div className="plans">
        <article className="plan">
          <h2>Free</h2>
          <ul>
            <li>One 60-second voice note, every day</li>
            <li>{account ? "Kept with your account, on every phone" : "Kept on this phone, with no account"}</li>
          </ul>
        </article>
        <article className="plan pro">
          <h2>Pro · $1.99 / month</h2>
          <ul>
            <li>A verse chosen for what you actually said</li>
            <li>A reflection in ordinary language</li>
            <li>Mood trends and a weekly insight</li>
            <li>A home-screen widget with today’s line</li>
          </ul>
        </article>
      </div>

      <button type="button" className="btn primary wide pro-cta" onClick={onContinue}>
        Continue journaling
      </button>
      <p className="fine">
        Nothing is charged this week. The verse, the trends, and the widget stay open with the free minute, so you can live with the whole day.
      </p>
      {account && onSignOut && (
        <section className="account" data-testid="account" aria-labelledby="account-title">
          <p className="eyebrow">Account</p>
          <h2 id="account-title" className="account-name">{account.fullName || "Signed in"}</h2>
          {account.email ? <p className="account-email">{account.email}</p> : null}
          <p className="fine">Your minutes stay with this account on every phone you open.</p>
          <button type="button" className="btn ghost wide" data-testid="sign-out" onClick={onSignOut}>
            Sign out
          </button>
        </section>
      )}
      <BetaFeedback />
    </section>
  );
}
