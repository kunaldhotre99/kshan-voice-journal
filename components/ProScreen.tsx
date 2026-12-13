import { BetaFeedback } from "./BetaFeedback";

export function ProScreen({ onContinue }: { onContinue: () => void }) {
  return (
    <section className="screen" data-screen="pro">
      <p className="eyebrow">Pro preview</p>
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
        Keep using the preview
      </button>
      <p className="fine">
        Nothing is billed here, and no card is taken. On the real app the free minute would save the voice note; Pro would be the verse, the trends, and the widget. This preview leaves every door open so the full day can be felt.
      </p>
      <BetaFeedback />
    </section>
  );
}
