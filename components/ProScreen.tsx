import { BetaFeedback } from "./BetaFeedback";

export function ProScreen({ onContinue }: { onContinue: () => void }) {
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
            <li>Kept on this phone, with no account</li>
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
      <BetaFeedback />
    </section>
  );
}
