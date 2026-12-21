"use client";

import { useState } from "react";
import { LANGUAGE_OPTIONS, type PreferredLanguage } from "@/lib/language";

export function LanguagePicker({
  value,
  onChange,
  labelledBy,
}: {
  value: PreferredLanguage;
  onChange: (language: PreferredLanguage) => void;
  labelledBy?: string;
}) {
  return (
    <div className="lang-grid" role="listbox" aria-labelledby={labelledBy} aria-label={labelledBy ? undefined : "Preferred language"}>
      {LANGUAGE_OPTIONS.map((option) => (
        <button
          key={option.id}
          type="button"
          role="option"
          aria-selected={value === option.id}
          className={value === option.id ? "lang-chip on" : "lang-chip"}
          data-testid={`language-${option.id}`}
          onClick={() => onChange(option.id)}
        >
          <strong lang={option.id}>{option.nativeLabel}</strong>
          <span>{option.label}</span>
        </button>
      ))}
    </div>
  );
}

export function LanguageScreen({
  value,
  onContinue,
}: {
  value: PreferredLanguage;
  onContinue: (language: PreferredLanguage) => void;
}) {
  const [selected, setSelected] = useState<PreferredLanguage>(value);
  return (
    <section className="screen language-screen" data-testid="language-screen">
      <p className="eyebrow">Preferred language</p>
      <h1 className="display">How should Kshan speak with you?</h1>
      <p className="lede">You can talk or write in English, Hindi, Marathi, Kannada, Gujarati, or Tamil. Reflections will use the language you pick.</p>
      <LanguagePicker value={selected} onChange={setSelected} labelledBy="language-first-title" />
      <p id="language-first-title" className="fine">English is already selected. Tap Continue, or choose another language first.</p>
      <button type="button" className="btn primary wide" data-testid="language-continue" onClick={() => onContinue(selected)}>
        Continue
      </button>
    </section>
  );
}
