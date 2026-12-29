import { copyFor } from "@/lib/i18n";
import type { PreferredLanguage } from "@/lib/language";

export function LockedPlusCard({
  preferredLanguage,
  onUnlock,
  title,
  body,
}: {
  preferredLanguage: PreferredLanguage;
  onUnlock: () => void;
  title?: string;
  body?: string;
}) {
  const copy = copyFor(preferredLanguage);
  return (
    <aside className="locked-plus" data-testid="locked-plus" aria-labelledby="locked-plus-title">
      <p className="kicker">{copy.planPlus}</p>
      <h2 id="locked-plus-title" className="locked-plus-title">{title ?? copy.lockedVerseTitle}</h2>
      <p>{body ?? copy.lockedVerseBody}</p>
      <button type="button" className="btn primary wide" data-testid="unlock-plus" onClick={onUnlock}>
        {copy.unlockPlus}
      </button>
    </aside>
  );
}
