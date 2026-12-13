"use client";

import { useState } from "react";
import { trackBetaFeedback } from "@/components/analytics";
import { DAILY_OPTIONS, FEEDBACK_NOTE_MAX, HELPFUL_OPTIONS, PAY_OPTIONS, parseBetaFeedback } from "@/lib/feedback";

function toggle(current: string[], value: string): string[] {
  return current.includes(value) ? current.filter((item) => item !== value) : [...current, value];
}

export function BetaFeedback() {
  const [helpful, setHelpful] = useState<string[]>([]);
  const [daily, setDaily] = useState<string[]>([]);
  const [pay, setPay] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [thanks, setThanks] = useState(false);
  const parsed = parseBetaFeedback({ helpful, daily, would_pay: pay, note });

  function send() {
    if (!parsed.ok) return;
    trackBetaFeedback({ helpful, daily, would_pay: pay, note });
    setThanks(true);
  }

  return (
    <section className="feedback" aria-labelledby="beta-feedback-title" data-testid="beta-feedback">
      <p className="eyebrow">For this week together</p>
      <h2 id="beta-feedback-title" className="feedback-title">How is Kshan feeling?</h2>
      <p className="feedback-lede">Only if you feel like saying. The moment itself stays uninterrupted.</p>

      <fieldset>
        <legend>What felt most helpful?</legend>
        <div className="choices">
          {HELPFUL_OPTIONS.map((option) => (
            <button
              key={option}
              type="button"
              className={helpful.includes(option) ? "choice on" : "choice"}
              aria-pressed={helpful.includes(option)}
              onClick={() => setHelpful((current) => toggle(current, option))}
            >
              {option}
            </button>
          ))}
        </div>
      </fieldset>

      <fieldset>
        <legend>What would make you open Kshan daily?</legend>
        <div className="choices">
          {DAILY_OPTIONS.map((option) => (
            <button
              key={option}
              type="button"
              className={daily.includes(option) ? "choice on" : "choice"}
              aria-pressed={daily.includes(option)}
              onClick={() => setDaily((current) => toggle(current, option))}
            >
              {option}
            </button>
          ))}
        </div>
      </fieldset>

      <fieldset>
        <legend>Would you pay $1.99 a month once the home-screen widget is ready?</legend>
        <div className="choices">
          {PAY_OPTIONS.map((option) => (
            <button
              key={option}
              type="button"
              className={pay === option ? "choice on" : "choice"}
              aria-pressed={pay === option}
              onClick={() => setPay(option)}
            >
              {option}
            </button>
          ))}
        </div>
      </fieldset>

      <label className="feedback-label">
        Anything else on your mind? (optional)
        <input
          className="feedback-note ph-no-capture"
          data-ph-no-capture="true"
          value={note}
          maxLength={FEEDBACK_NOTE_MAX}
          autoComplete="off"
          enterKeyHint="done"
          onChange={(event) => setNote(event.target.value.replace(/[\r\n]/g, " "))}
        />
      </label>

      <button type="button" className="btn primary wide" data-testid="beta-feedback-send" disabled={!parsed.ok} onClick={send}>
        Send feedback
      </button>
      {thanks ? (
        <p className="feedback-thanks" role="status" data-testid="beta-feedback-thanks">
          Thank you. It helps to hear it.
        </p>
      ) : null}
    </section>
  );
}
