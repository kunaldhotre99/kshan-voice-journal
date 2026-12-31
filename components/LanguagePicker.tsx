"use client";

import { useState } from "react";
import { copyFor } from "@/lib/i18n";
import { LANGUAGE_OPTIONS, type PreferredLanguage } from "@/lib/language";
import { LegalLinks } from "./LegalLinks";

export function LanguagePicker({
  value,
  onChange,
  labelledBy,
  preferredLanguage,
}: {
  value: PreferredLanguage;
  onChange: (language: PreferredLanguage) => void;
  labelledBy?: string;
  preferredLanguage?: PreferredLanguage;
}) {
  const copy = copyFor(preferredLanguage ?? value);
  return (
    <div className="lang-grid" role="listbox" aria-labelledby={labelledBy} aria-label={labelledBy ? undefined : copy.preferredLanguage}>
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
          {(preferredLanguage ?? value) === "en" ? <span>{option.label}</span> : null}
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
  const copy = copyFor(selected);
  return (
    <section className="screen language-screen" data-testid="language-screen">
      <p className="eyebrow">{copy.preferredLanguage}</p>
      <h1 className="display">{copy.languageTitle}</h1>
      <p className="lede">{copy.languageLede}</p>
      <LanguagePicker value={selected} onChange={setSelected} labelledBy="language-first-title" preferredLanguage={selected} />
      <p id="language-first-title" className="fine">{copy.languageHint}</p>
      <button type="button" className="btn primary wide" data-testid="language-continue" onClick={() => onContinue(selected)}>
        {copy.continueLabel}
      </button>
      <p className="fine boundary-footer" data-testid="boundary-footer">{copy.boundaryFooter}</p>
      <LegalLinks preferredLanguage={selected} />
    </section>
  );
}
