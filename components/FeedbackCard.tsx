"use client";

import { useState } from "react";
import { trackBetaFeedback } from "@/components/analytics";
import { copyFor } from "@/lib/i18n";
import type { PreferredLanguage } from "@/lib/language";
import { DAILY_OPTIONS, FEEDBACK_NOTE_MAX, HELPFUL_OPTIONS, PAY_OPTIONS, parseBetaFeedback } from "@/lib/feedback";

function toggle(current: string[], value: string): string[] {
  return current.includes(value) ? current.filter((item) => item !== value) : [...current, value];
}

export function FeedbackCard({ preferredLanguage }: { preferredLanguage: PreferredLanguage }) {
  const copy = copyFor(preferredLanguage);
  const [helpful, setHelpful] = useState<string[]>([]);
  const [daily, setDaily] = useState<string[]>([]);
  const [pay, setPay] = useState<string | null>(null);
  const [note, setNote] = useState("");
  const [thanks, setThanks] = useState(false);
  const parsed = parseBetaFeedback({ helpful, daily, would_pay: pay, note });

  const helpfulLabels: Record<(typeof HELPFUL_OPTIONS)[number], string> = {
    "60-sec check-in": copy.helpfulCheckin,
    "The matched shloka": copy.helpfulShloka,
    "Personal reflection": copy.helpfulReflection,
    "Alternate verses": copy.helpfulAlternates,
    "Mood trends": copy.helpfulTrends,
  };
  const dailyLabels: Record<(typeof DAILY_OPTIONS)[number], string> = {
    "Home-screen widget": copy.dailyWidget,
    "Daily reminder": copy.dailyReminder,
    "Audio verse recitation": copy.dailyAudio,
    "More verse variety": copy.dailyVariety,
    "Already would": copy.dailyAlready,
  };
  const payLabels: Record<(typeof PAY_OPTIONS)[number], string> = {
    Yes: copy.payYes,
    Maybe: copy.payMaybe,
    "Free only": copy.payFree,
  };

  function send() {
    if (!parsed.ok) return;
    trackBetaFeedback({ helpful, daily, would_pay: pay, note });
    setThanks(true);
  }

  return (
    <section className="feedback" aria-labelledby="send-feedback-title" data-testid="send-feedback">
      <p className="eyebrow">{copy.feedbackEyebrow}</p>
      <h2 id="send-feedback-title" className="feedback-title">{copy.sendFeedback}</h2>
      <p className="feedback-lede">{copy.feedbackLede}</p>

      <fieldset>
        <legend>{copy.feedbackHelpful}</legend>
        <div className="choices">
          {HELPFUL_OPTIONS.map((option) => (
            <button
              key={option}
              type="button"
              className={helpful.includes(option) ? "choice on" : "choice"}
              aria-pressed={helpful.includes(option)}
              onClick={() => setHelpful((current) => toggle(current, option))}
            >
              {helpfulLabels[option]}
            </button>
          ))}
        </div>
      </fieldset>

      <fieldset>
        <legend>{copy.feedbackDaily}</legend>
        <div className="choices">
          {DAILY_OPTIONS.map((option) => (
            <button
              key={option}
              type="button"
              className={daily.includes(option) ? "choice on" : "choice"}
              aria-pressed={daily.includes(option)}
              onClick={() => setDaily((current) => toggle(current, option))}
            >
              {dailyLabels[option]}
            </button>
          ))}
        </div>
      </fieldset>

      <fieldset>
        <legend>{copy.feedbackPay}</legend>
        <div className="choices">
          {PAY_OPTIONS.map((option) => (
            <button
              key={option}
              type="button"
              className={pay === option ? "choice on" : "choice"}
              aria-pressed={pay === option}
              onClick={() => setPay(option)}
            >
              {payLabels[option]}
            </button>
          ))}
        </div>
      </fieldset>

      <label className="feedback-label">
        {copy.feedbackNote}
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

      <button type="button" className="btn primary wide" data-testid="send-feedback-submit" disabled={!parsed.ok} onClick={send}>
        {copy.sendFeedback}
      </button>
      {thanks ? (
        <p className="feedback-thanks" role="status" data-testid="send-feedback-thanks">
          {copy.feedbackThanks}
        </p>
      ) : null}
    </section>
  );
}
