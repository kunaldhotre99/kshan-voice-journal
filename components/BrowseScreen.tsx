"use client";

import { useEffect, useMemo, useRef, useState, type PointerEvent as ReactPointerEvent } from "react";
import { PronounceButton } from "@/components/PronounceButton";
import { searchShlokas } from "@/lib/browse";
import { goBackOr, navState, openVerseState } from "@/lib/appNav";
import { gitaVerseHref, neighbourVerseId, readGitaVerseId, swipeStep } from "@/lib/gitaNav";
import { chapterCopy, copyFor, fillCopy, kindCopy, speakerCopy } from "@/lib/i18n";
import type { PreferredLanguage } from "@/lib/language";
import { getShloka } from "@/lib/shlokas";
import type { Shloka, VerseKind } from "@/lib/types";
import { stopVerseAudio } from "@/lib/verseAudio";
import { displayedVerseTranslation, fetchVerseTranslation, readCachedVerseTranslation } from "@/lib/verseTranslationCache";
import { LockedPlusCard } from "./LockedPlusCard";

function writeVerseUrl(verseId: string | null, mode: "push" | "replace") {
  if (typeof window === "undefined") return;
  const href = gitaVerseHref(verseId, window.location.href);
  const current = `${window.location.pathname}${window.location.search}${window.location.hash}`;
  if (href === current) return;
  const state = verseId ? openVerseState(verseId) : navState({ view: "gita" });
  if (mode === "push") window.history.pushState(state, "", href);
  else window.history.replaceState(state, "", href);
}

export function BrowseScreen({
  preferredLanguage,
  entitled = true,
  onUnlock,
}: {
  preferredLanguage: PreferredLanguage;
  entitled?: boolean;
  onUnlock?: () => void;
}) {
  const copy = copyFor(preferredLanguage);
  const [text, setText] = useState("");
  const [chapter, setChapter] = useState<number | "all">("all");
  const [kind, setKind] = useState<VerseKind | "all">("all");
  const [openId, setOpenId] = useState<string | null>(null);

  const results = useMemo(() => searchShlokas({ text, chapter, kind }), [text, chapter, kind]);
  const open = openId ? getShloka(openId) ?? null : null;
  const [translations, setTranslations] = useState<Record<string, string>>({});

  useEffect(() => {
    const fromUrl = readGitaVerseId(window.location.search);
    if (fromUrl) setOpenId(fromUrl);
    const onPop = () => {
      setOpenId(readGitaVerseId(window.location.search));
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, []);

  useEffect(() => {
    if (preferredLanguage === "en") {
      setTranslations({});
      return;
    }
    let cancelled = false;
    const visible = results.slice(0, 40);
    const seeded: Record<string, string> = {};
    for (const verse of visible) {
      const cached = readCachedVerseTranslation(verse.id, preferredLanguage);
      if (cached) seeded[verse.id] = cached;
    }
    setTranslations(seeded);
    const missing = visible.filter((verse) => !seeded[verse.id]);
    void (async () => {
      for (const verse of missing) {
        if (cancelled) return;
        const next = await fetchVerseTranslation(verse.id, preferredLanguage);
        if (cancelled || !next) continue;
        setTranslations((current) => ({ ...current, [verse.id]: next }));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [preferredLanguage, results]);

  function openVerse(id: string) {
    stopVerseAudio();
    setOpenId(id);
    writeVerseUrl(id, "push");
    window.scrollTo(0, 0);
  }

  function closeVerse() {
    stopVerseAudio();
    goBackOr(() => {
      setOpenId(null);
      writeVerseUrl(null, "replace");
      window.scrollTo(0, 0);
    });
  }

  function goToVerse(id: string) {
    stopVerseAudio();
    setOpenId(id);
    writeVerseUrl(id, "replace");
    window.scrollTo(0, 0);
  }

  if (!entitled) {
    return (
      <section className="screen" data-screen="gita">
        <p className="eyebrow">{copy.gitaEyebrow}</p>
        <h1 className="display">{copy.gitaTitle}</h1>
        <LockedPlusCard
          preferredLanguage={preferredLanguage}
          onUnlock={() => onUnlock?.()}
          title={copy.gitaTitle}
          body={copy.lockedFeatureBody}
        />
      </section>
    );
  }

  return (
    <section className="screen" data-screen="gita">
      <p className="eyebrow">{copy.gitaEyebrow}</p>
      <h1 className="display">{copy.gitaTitle}</h1>
      <p className="lede">{copy.gitaLede}</p>
      {!open && (
      <label className="search">
        <span className="section-label">{copy.search}</span>
        <input
          className="ph-no-capture"
          data-ph-no-capture="true"
          value={text}
          onChange={(event) => {
            setText(event.target.value);
            setOpenId(null);
          }}
          placeholder={copy.searchPlaceholder}
          enterKeyHint="search"
        />
      </label>
      )}
      {!open && (
      <div className="seg three" role="tablist" aria-label={copy.kindOfVerse}>
        <button type="button" className={kind === "all" ? "on" : ""} onClick={() => setKind("all")}>{copy.all}</button>
        <button type="button" className={kind === "guidance" ? "on" : ""} onClick={() => setKind("guidance")}>{copy.guidance}</button>
        <button type="button" className={kind === "narrative" ? "on" : ""} onClick={() => setKind("narrative")}>{copy.narrative}</button>
      </div>
      )}
      {!open && (
      <div className="scroller chapters" aria-label={copy.chapters}>
        <button type="button" className={chapter === "all" ? "chip on" : "chip"} onClick={() => setChapter("all")}>{copy.all}</button>
        {Array.from({ length: 18 }, (_, index) => {
          const number = index + 1;
          return (
            <button
              key={number}
              type="button"
              className={chapter === number ? "chip on" : "chip"}
              onClick={() => setChapter(number)}
            >
              {number} {chapterCopy(preferredLanguage, number)}
            </button>
          );
        })}
      </div>
      )}
      {open ? <VerseReading verse={open} preferredLanguage={preferredLanguage} onBack={closeVerse} onGo={goToVerse} /> : (
        <>
      <p className="hint count-line">
        {fillCopy(results.length === 1 ? copy.verseCountOne : copy.verseCountMany, { count: results.length })}
      </p>
        <div className="stack">
          {results.slice(0, 40).map((verse) => (
            <VerseRow
              key={verse.id}
              verse={verse}
              preferredLanguage={preferredLanguage}
              localized={translations[verse.id]}
              onOpen={() => openVerse(verse.id)}
            />
          ))}
          {results.length > 40 && <p className="hint">{copy.showingFirst40}</p>}
          {results.length === 0 && (
            <div className="card empty-card">
              <p className="empty-title">{copy.nothingMatches}</p>
              <p>{copy.tryAnotherSearch}</p>
            </div>
          )}
        </div>
        </>
      )}
    </section>
  );
}

function VerseRow({
  verse,
  preferredLanguage,
  localized,
  onOpen,
}: {
  verse: Shloka;
  preferredLanguage: PreferredLanguage;
  localized?: string;
  onOpen: () => void;
}) {
  return (
    <button type="button" className="row" onClick={onOpen}>
      <span className="row-body">
        <span className="row-kicker">{verse.id} · {kindCopy(preferredLanguage, verse.kind)} · {speakerCopy(preferredLanguage, verse.speaker)}</span>
        <span className="row-title">{displayedVerseTranslation(verse.translation, preferredLanguage, localized)}</span>
      </span>
      <span className="chev" aria-hidden="true">›</span>
    </button>
  );
}

function VerseReading({
  verse,
  preferredLanguage,
  onBack,
  onGo,
}: {
  verse: Shloka;
  preferredLanguage: PreferredLanguage;
  onBack: () => void;
  onGo: (id: string) => void;
}) {
  const copy = copyFor(preferredLanguage);
  const previousId = neighbourVerseId(verse.id, -1);
  const nextId = neighbourVerseId(verse.id, 1);
  const swipeStart = useRef<{ x: number; y: number; ignore: boolean } | null>(null);
  const [localized, setLocalized] = useState<string | null>(() =>
    preferredLanguage === "en" ? null : readCachedVerseTranslation(verse.id, preferredLanguage),
  );

  useEffect(() => {
    if (preferredLanguage === "en") {
      setLocalized(null);
      return;
    }
    const cached = readCachedVerseTranslation(verse.id, preferredLanguage);
    if (cached) {
      setLocalized(cached);
      return;
    }
    let cancelled = false;
    void fetchVerseTranslation(verse.id, preferredLanguage).then((next) => {
      if (!cancelled && next) setLocalized(next);
    });
    return () => {
      cancelled = true;
    };
  }, [preferredLanguage, verse.id]);

  useEffect(() => {
    window.scrollTo(0, 0);
    stopVerseAudio();
  }, [verse.id]);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.defaultPrevented || event.altKey || event.ctrlKey || event.metaKey) return;
      const target = event.target;
      if (target instanceof HTMLElement) {
        const tag = target.tagName;
        if (tag === "INPUT" || tag === "TEXTAREA" || target.isContentEditable) return;
      }
      if (event.key === "ArrowLeft" && previousId) {
        event.preventDefault();
        onGo(previousId);
      }
      if (event.key === "ArrowRight" && nextId) {
        event.preventDefault();
        onGo(nextId);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [nextId, onGo, previousId]);

  function onPointerDown(event: ReactPointerEvent<HTMLDivElement>) {
    if (event.pointerType === "mouse") return;
    const target = event.target;
    const ignore = target instanceof Element && Boolean(target.closest("button, a, input, textarea"));
    swipeStart.current = { x: event.clientX, y: event.clientY, ignore };
    if (!ignore) event.currentTarget.setPointerCapture(event.pointerId);
  }

  function onPointerUp(event: ReactPointerEvent<HTMLDivElement>) {
    const start = swipeStart.current;
    swipeStart.current = null;
    if (!start || start.ignore) return;
    const selected = window.getSelection()?.toString().trim();
    if (selected) return;
    const step = swipeStep(event.clientX - start.x, event.clientY - start.y);
    if (step === 1 && nextId) onGo(nextId);
    if (step === -1 && previousId) onGo(previousId);
  }

  return (
    <div
      className="verse-reader"
      data-testid="verse-reader"
      onPointerDown={onPointerDown}
      onPointerUp={onPointerUp}
      onPointerCancel={() => {
        swipeStart.current = null;
      }}
    >
      <button type="button" className="back" onClick={onBack}><span aria-hidden="true">‹</span> {copy.library}</button>
      <article className="card verse">
        <div className="verse-nav">
          <button
            type="button"
            className="verse-step"
            data-testid="verse-prev"
            aria-label={copy.previousVerse}
            disabled={!previousId}
            onClick={() => previousId && onGo(previousId)}
          >
            <span aria-hidden="true">‹</span>
          </button>
          <p className="kicker" data-testid="verse-kicker">{copy.tabGita} {verse.chapter}.{verse.verse} · {speakerCopy(preferredLanguage, verse.speaker)} · {kindCopy(preferredLanguage, verse.kind)}</p>
          <button
            type="button"
            className="verse-step"
            data-testid="verse-next"
            aria-label={copy.followingVerse}
            disabled={!nextId}
            onClick={() => nextId && onGo(nextId)}
          >
            <span aria-hidden="true">›</span>
          </button>
        </div>
        <div className="deva-row">
          <p className="deva" lang="sa">{verse.devanagari}</p>
          <PronounceButton verseId={verse.id} preferredLanguage={preferredLanguage} />
        </div>
        <p className="reading">{verse.reading}</p>
        <p className="translation">{displayedVerseTranslation(verse.translation, preferredLanguage, localized)}</p>
      </article>
      <article className="card carry">
        <p className="kicker">{copy.toCarry}</p>
        <p>{verse.takeaway.replaceAll("{topic}", verse.topicFallback)}</p>
      </article>
    </div>
  );
}
