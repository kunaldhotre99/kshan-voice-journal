"use client";

import { trackVerseShared } from "@/components/analytics";
import { MomentPreview } from "@/components/MomentPreview";
import { PronounceButton } from "@/components/PronounceButton";
import { downloadShareCard } from "@/components/shareImage";
import { dayLabel, formatTime } from "@/lib/format";
import { copyFor, fillCopy, moodCopy, speakerCopy, themeCopy } from "@/lib/i18n";
import type { PreferredLanguage } from "@/lib/language";
import { entryMoods } from "@/lib/mood";
import { getShloka } from "@/lib/shlokas";
import { sharePlainText } from "@/lib/share";
import type { Entry, Mood } from "@/lib/types";
import { MOOD_COLOR, MOODS } from "@/lib/types";
import { entryShowsSupport, lockedMomentShowsSubscribe } from "@/lib/entries";
import { detectClientCountry, supportResourceForCountry } from "@/lib/support";
import { displayedVerseTranslation } from "@/lib/verseTranslationCache";
import { LockedPlusCard } from "./LockedPlusCard";

export function ReflectScreen({
  entry,
  now,
  onBack,
  onMood,
  onChoose,
  notify,
  preferredLanguage,
  entitled = true,
  onUnlock,
}: {
  entry: Entry;
  now: Date;
  onBack: () => void;
  onMood: (id: string, mood: Mood) => void;
  onChoose: (id: string, verseId: string) => void;
  notify: (message: string) => void;
  preferredLanguage: PreferredLanguage;
  entitled?: boolean;
  onUnlock?: () => void;
}) {
  const copy = copyFor(preferredLanguage);
  const verse = getShloka(entry.verseId);
  const selected = entryMoods(entry);
  const locked = !entitled || entry.verseLocked === true;
  const showSupport = entryShowsSupport(entry);
  const showSubscribe = lockedMomentShowsSubscribe({
    entitled,
    verseLocked: entry.verseLocked,
    text: entry.text,
    matchingText: entry.matchingText,
    showSupportResources: entry.showSupportResources,
  });
  const support = supportResourceForCountry(entry.supportCountry ?? detectClientCountry());

  if (locked) {
    return (
      <section className="screen" data-screen="reflect">
        <button type="button" className="back" onClick={onBack}>
          <span aria-hidden="true">‹</span> {copy.today}
        </button>
        <p className="eyebrow">
          {dayLabel(entry.createdAt, now, preferredLanguage)} · {formatTime(entry.createdAt, preferredLanguage)}
        </p>
        <MomentPreview text={entry.text} preferredLanguage={preferredLanguage} />
        <p className="mood-hint">{copy.moodHint}</p>
        <div className="moods" role="listbox" aria-label={copy.moodAria} aria-multiselectable="true">
          {MOODS.map((mood) => {
            const on = selected.includes(mood);
            const primary = entry.mood === mood;
            return (
              <button
                key={mood}
                type="button"
                role="option"
                aria-selected={on}
                className={on ? (primary ? "pill on primary" : "pill on") : "pill"}
                style={{ ["--mood" as string]: MOOD_COLOR[mood] }}
                onClick={() => onMood(entry.id, mood)}
              >
                <i />
                {moodCopy(preferredLanguage, mood)}
              </button>
            );
          })}
        </div>
        {showSupport ? (
          <aside className="support-card" data-testid="support-card" role="complementary" aria-labelledby="support-title">
            <p className="kicker" id="support-title">{copy.supportTitle}</p>
            <p>{copy.supportBody}</p>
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
        ) : showSubscribe ? (
          <LockedPlusCard preferredLanguage={preferredLanguage} onUnlock={() => onUnlock?.()} />
        ) : null}
      </section>
    );
  }

  if (!verse) {
    return (
      <section className="screen" data-screen="reflect">
        <button type="button" className="back" onClick={onBack}>{copy.today}</button>
        <p>{copy.verseMissing}</p>
      </section>
    );
  }

  const translation = displayedVerseTranslation(verse.translation, preferredLanguage, entry.verseTranslation);

  async function share() {
    const text = sharePlainText(verse!, entry.takeaway, translation, preferredLanguage);
    try {
      if (navigator.share) {
        await navigator.share({ title: copy.brandName, text });
        trackVerseShared("share", verse!.id);
        return;
      }
    } catch (error) {
      if (error instanceof DOMException && error.name === "AbortError") return;
    }
    await navigator.clipboard.writeText(text);
    trackVerseShared("share", verse!.id);
    notify(copy.copiedWhatsApp);
  }

  return (
    <section className="screen" data-screen="reflect">
      <button type="button" className="back" onClick={onBack}>
        <span aria-hidden="true">‹</span> {copy.today}
      </button>
      <p className="eyebrow">
        {dayLabel(entry.createdAt, now, preferredLanguage)} · {formatTime(entry.createdAt, preferredLanguage)}
        {entry.source === "voice" ? ` · ${copy.voiceSuffix}` : ""}
      </p>

      <MomentPreview text={entry.text} preferredLanguage={preferredLanguage} />

      <p className="mood-hint">{copy.moodHint}</p>
      <div className="moods" role="listbox" aria-label={copy.moodAria} aria-multiselectable="true">
        {MOODS.map((mood) => {
          const on = selected.includes(mood);
          const primary = entry.mood === mood;
          return (
            <button
              key={mood}
              type="button"
              role="option"
              aria-selected={on}
              className={on ? (primary ? "pill on primary" : "pill on") : "pill"}
              style={{ ["--mood" as string]: MOOD_COLOR[mood] }}
              onClick={() => onMood(entry.id, mood)}
            >
              <i />
              {moodCopy(preferredLanguage, mood)}
            </button>
          );
        })}
      </div>

      <article className="verse">
        <p className="kicker">
          {fillCopy(copy.chapterVerse, { chapter: verse.chapter, verse: verse.verse })}
          <span> · {speakerCopy(preferredLanguage, verse.speaker)}</span>
        </p>
        <h1 className="display verse-title">{copy.todaysVerse}</h1>
        <div className="deva-row">
          <p className="deva" lang="sa">
            {verse.devanagari}
          </p>
          <PronounceButton verseId={verse.id} preferredLanguage={preferredLanguage} />
        </div>
        <p className="reading">{verse.reading}</p>
        <p className="translation">{translation}</p>
      </article>

      {entry.alternates && entry.alternates.length > 0 ? (
        <div className="more-verses">
          <p className="kicker">{copy.moreVerses}</p>
          <div className="alt-row">
            {entry.alternates.slice(0, 2).map((alternate) => {
              const neighbour = getShloka(alternate.verseId);
              if (!neighbour) return null;
              const theme = themeCopy(preferredLanguage, neighbour.themes[0]);
              return (
                <div key={alternate.verseId} className="alt-card">
                  <button
                    type="button"
                    className="alt-chip"
                    data-testid={`alternate-${alternate.verseId}`}
                    onClick={() => onChoose(entry.id, alternate.verseId)}
                  >
                    <strong>{neighbour.chapter}.{neighbour.verse}</strong>
                    <span>{theme}</span>
                    <span className="alt-deva" lang="sa">{neighbour.devanagari}</span>
                  </button>
                  <div className="alt-speak">
                    <PronounceButton
                      verseId={neighbour.id}
                      preferredLanguage={preferredLanguage}
                      label={fillCopy(copy.hearVerse, { id: neighbour.id })}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : null}

      <blockquote className="carry">
        <p className="kicker">{copy.toCarry}</p>
        <p>{entry.takeaway}</p>
      </blockquote>

      <div className="explain">
        <p className="kicker">{copy.forThisMoment}</p>
        <p>{entry.explanation}</p>
      </div>

      <p className="badge">{entry.reflectionSource === "model" ? copy.sourceModel : copy.sourceLocal}</p>
      {entry.rateLimited ? <p className="fine rate-note">{copy.rateLimitNote}</p> : null}

      {showSupport ? (
        <aside className="support-card" data-testid="support-card" role="complementary" aria-labelledby="support-title">
          <p className="kicker" id="support-title">{copy.supportTitle}</p>
          <p>{copy.supportBody}</p>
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
      ) : null}

      <div className="row-actions">
        <button type="button" className="btn primary" onClick={() => void share()}>
          {copy.shareVerse}
        </button>
        <button
          type="button"
          className="btn ghost"
          onClick={() => void downloadShareCard(verse, entry.takeaway, {
            translation,
            tagline: copy.tagline,
            speaker: speakerCopy(preferredLanguage, verse.speaker),
          }).then(() => {
            trackVerseShared("save_image", verse.id);
            notify(copy.cardSaved);
          })}
        >
          {copy.saveImage}
        </button>
      </div>
    </section>
  );
}
