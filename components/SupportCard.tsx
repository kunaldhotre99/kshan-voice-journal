"use client";

import { copyFor, fillCopy } from "@/lib/i18n";
import type { PreferredLanguage } from "@/lib/language";
import type { SupportResource } from "@/lib/support";

export function SupportCard({
  support,
  preferredLanguage,
}: {
  support: SupportResource;
  preferredLanguage: PreferredLanguage;
}) {
  const copy = copyFor(preferredLanguage);
  const emergency = support.emergency;
  return (
    <aside className="support-card" data-testid="support-card" role="complementary" aria-labelledby="support-title">
      <p className="kicker" id="support-title">{copy.supportTitle}</p>
      <p>{copy.supportBody}</p>
      <p className="support-emergency" data-testid="support-emergency">
        {emergency ? (
          <a href={`tel:${emergency.tel}`}>{fillCopy(copy.supportEmergency, { number: emergency.phone })}</a>
        ) : (
          copy.supportEmergencyFallback
        )}
      </p>
      {support.lines.length > 0 ? (
        <ul className="support-lines">
          {support.lines.map((line) => (
            <li key={`${line.name}-${line.tel}`}>
              <a href={`tel:${line.tel}`}>{line.name} {line.phone}</a>
            </li>
          ))}
        </ul>
      ) : null}
      <p className="support-directory">
        <a href={support.directoryUrl} rel="noreferrer" target="_blank">{copy.supportDirectory}</a>
      </p>
    </aside>
  );
}
