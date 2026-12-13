"use client";

import { useEffect, useState } from "react";
import { buildSampleHistory, chooseAlternate, createEntry, recentHeroes, sortEntries } from "@/lib/entries";
import { clearStoredEntries, loadEntries, saveEntries } from "@/lib/storage";
import type { Entry, EntrySource, Mood } from "@/lib/types";
import { initAnalytics, trackAlternateSelected, trackMinuteCompleted, trackTabViewed } from "./analytics";
import { BrowseScreen } from "./BrowseScreen";
import { Mark } from "./Mark";
import { ProScreen } from "./ProScreen";
import { ReflectScreen } from "./ReflectScreen";
import { TabBar, type Tab } from "./TabBar";
import { TodayScreen } from "./TodayScreen";
import { TrendsScreen } from "./TrendsScreen";
import { WidgetScreen } from "./WidgetScreen";

type View = Tab | "reflect";

export function App() {
  const [ready, setReady] = useState(false);
  const [entries, setEntries] = useState<Entry[]>([]);
  const [view, setView] = useState<View>("today");
  const [activeId, setActiveId] = useState<string | null>(null);
  const [now, setNow] = useState(() => new Date());
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<string | null>(null);

  useEffect(() => {
    setEntries(sortEntries(loadEntries()));
    setNow(new Date());
    setReady(true);
    initAnalytics();
  }, []);

  useEffect(() => {
    if (!ready || view === "reflect") return;
    trackTabViewed(view);
  }, [ready, view]);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [view, activeId]);

  function notify(message: string) {
    setToast(message);
    window.setTimeout(() => setToast(null), 2400);
  }

  function commit(next: Entry[]) {
    const sorted = sortEntries(next);
    saveEntries(sorted);
    setEntries(sorted);
  }

  async function onCreate(text: string, source: EntrySource, durationSec?: number) {
    const trimmed = text.trim();
    if (!trimmed || saving) return;
    setSaving(true);
    const begun = Date.now();
    try {
      const entry = await createEntry({ text: trimmed, source, durationSec, recent: recentHeroes(entries, now) });
      trackMinuteCompleted(entry);
      const wait = 480 - (Date.now() - begun);
      if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));
      commit([entry, ...entries.filter((item) => item.id !== entry.id)]);
      setActiveId(entry.id);
      setView("reflect");
    } finally {
      setSaving(false);
    }
  }

  function onMood(id: string, mood: Mood) {
    commit(entries.map((entry) => (entry.id === id ? { ...entry, mood, moodSource: "user" } : entry)));
  }

  function onChoose(id: string, verseId: string) {
    const current = entries.find((entry) => entry.id === id);
    const next = current ? chooseAlternate(current, verseId) : null;
    if (!current || !next) return;
    const slotIndex = current.alternates?.findIndex((item) => item.verseId === verseId) ?? -1;
    if (slotIndex === 0 || slotIndex === 1) trackAlternateSelected(current.verseId, verseId, slotIndex === 0 ? 1 : 2);
    commit(entries.map((entry) => (entry.id === id ? next : entry)));
  }

  function onLoadSample() {
    const real = entries.filter((entry) => !entry.id.startsWith("sample-"));
    commit([...buildSampleHistory(new Date()), ...real]);
    setNow(new Date());
    setView("trends");
    notify("14 sample days are on this phone");
  }

  function onClear() {
    clearStoredEntries();
    setEntries([]);
    setActiveId(null);
    notify("History cleared");
  }

  const active = entries.find((entry) => entry.id === activeId) ?? null;
  const tab: Tab = view === "reflect" ? "today" : view;

  if (!ready) {
    return (
      <div className="app boot">
        <Mark />
        <p>Kshan</p>
      </div>
    );
  }

  return (
    <div className="app">
      <main className="main">
        {view === "today" && (
          <TodayScreen now={now} entries={entries} saving={saving} onCreate={onCreate} onOpen={(id) => { setActiveId(id); setView("reflect"); }} onLoadSample={onLoadSample} />
        )}
        {view === "reflect" && active && (
          <ReflectScreen entry={active} now={now} onBack={() => setView("today")} onMood={onMood} onChoose={onChoose} notify={notify} />
        )}
        {view === "reflect" && !active && (
          <TodayScreen now={now} entries={entries} saving={saving} onCreate={onCreate} onOpen={(id) => { setActiveId(id); setView("reflect"); }} onLoadSample={onLoadSample} />
        )}
        {view === "trends" && <TrendsScreen entries={entries} now={now} onLoadSample={onLoadSample} onClear={onClear} onOpen={(id) => { setActiveId(id); setView("reflect"); }} />}
        {view === "gita" && <BrowseScreen />}
        {view === "widget" && <WidgetScreen entries={entries} now={now} notify={notify} onRecord={() => setView("today")} />}
        {view === "pro" && <ProScreen onContinue={() => setView("today")} />}
      </main>
      <TabBar current={tab} onChange={setView} />
      {saving && (
        <div className="veil" role="status">
          <span className="veil-ring" />
          <p>Sitting with what you said</p>
        </div>
      )}
      {toast && <p className="toast" role="status">{toast}</p>}
    </div>
  );
}
