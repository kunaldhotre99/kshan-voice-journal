"use client";

import { useEffect, useState } from "react";
import { legalFor, type LegalDocument } from "@/lib/legal";
import {
  DEFAULT_PREFERRED_LANGUAGE,
  parsePreferredLanguage,
  readPreferredLanguage,
  type PreferredLanguage,
} from "@/lib/language";
import { Mark } from "./Mark";

export function LegalPage({ kind }: { kind: "terms" | "privacy" }) {
  const [language, setLanguage] = useState<PreferredLanguage>(DEFAULT_PREFERRED_LANGUAGE);

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const fromQuery = parsePreferredLanguage(params.get("lang"));
    setLanguage(fromQuery ?? readPreferredLanguage());
  }, []);

  const copy = legalFor(language);
  const doc: LegalDocument = kind === "terms" ? copy.terms : copy.privacy;

  return (
    <div className="app">
      <main className="main legal-main">
        <article className="screen legal-page" data-testid={kind === "terms" ? "terms-page" : "privacy-page"} lang={language}>
          <header className="top">
            <a className="brand legal-brand" href="/">
              <Mark />
              <div>
                <p className="brand-name">Kshan</p>
                <p className="brand-sub">A minute with the Gita</p>
              </div>
            </a>
          </header>
          <p className="eyebrow">{doc.updatedLabel}</p>
          <h1 className="display">{doc.title}</h1>
          <p className="fine legal-updated" data-testid="legal-updated">
            {doc.updatedLabel}: {doc.updated}
          </p>
          <p className="lede">{doc.intro}</p>
          {doc.sections.map((section) => (
            <section key={section.heading} className="legal-section">
              <h2>{section.heading}</h2>
              {section.paragraphs.map((paragraph) => (
                <p key={paragraph}>{paragraph}</p>
              ))}
            </section>
          ))}
          <p className="fine">
            <a href="/">{copy.backHome}</a>
          </p>
        </article>
      </main>
    </div>
  );
}
