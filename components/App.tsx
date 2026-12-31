"use client";

import { useEffect, useRef, useState } from "react";
import type { SupabaseClient } from "@supabase/supabase-js";
import { accountFromAuthUser, readAuthCallback, settleAuthCallback, type AccountProfile } from "@/lib/account";
import { buildRecentHistory, chooseAlternate, createEntry, recentHeroes, sortEntries } from "@/lib/entries";
import { toggleEntryMood } from "@/lib/mood";
import {
  deleteAllCloudEntries,
  deleteCloudEntries,
  openAccountJournal,
  pushPendingJournal,
  refreshAccountJournal,
  upsertCloudEntries,
} from "@/lib/journalCloud";
import { applyLoadedJournal, mergeAccountEntries, syncPlan } from "@/lib/journalSync";
import {
  DEFAULT_PREFERRED_LANGUAGE,
  hasChosenLanguage,
  preferredLanguageFromMetadata,
  readPreferredLanguage,
  savePreferredLanguage,
  type PreferredLanguage,
} from "@/lib/language";
import {
  closeRegisteredOverlay,
  currentHistoryState,
  goBackOr,
  openReflectState,
  pushNav,
  replaceNav,
  seedAppHistory,
  tabChangeState,
  todayState,
  type AppView,
} from "@/lib/appNav";
import { gitaVerseHref, readGitaVerseId } from "@/lib/gitaNav";
import { copyFor, fillCopy } from "@/lib/i18n";
import { stopVerseAudio } from "@/lib/verseAudio";
import type { PlanSnapshot } from "@/lib/billing";
import { fetchPlanStatus } from "@/lib/billingClient";
import { getSupabaseBrowserClient } from "@/lib/supabase";
import {
  addPendingDeletes,
  clearAccountCache,
  clearPendingDeletes,
  clearPendingSync,
  loadEntries,
  loadUserEntries,
  markPendingSync,
  readPendingSync,
  removeEntriesByIds,
  saveEntries,
  saveUserEntries,
} from "@/lib/storage";
import type { Entry, EntrySource, Mood } from "@/lib/types";
import { identifyAccount, initAnalytics, resetAccountAnalytics, trackAlternateSelected, trackMinuteCompleted, trackTabViewed } from "./analytics";
import { AuthScreen } from "./AuthScreen";
import { BrowseScreen } from "./BrowseScreen";
import { LanguageScreen } from "./LanguagePicker";
import { Mark } from "./Mark";
import { ProScreen } from "./ProScreen";
import { ReflectScreen } from "./ReflectScreen";
import { TabBar, type Tab } from "./TabBar";
import { TodayScreen } from "./TodayScreen";
import { TrendsScreen } from "./TrendsScreen";
import { WidgetScreen } from "./WidgetScreen";

type View = AppView;
type Phase = "boot" | "auth" | "ready";

export function App() {
  const [phase, setPhase] = useState<Phase>("boot");
  const [client, setClient] = useState<SupabaseClient | null>(null);
  const [account, setAccount] = useState<AccountProfile | null>(null);
  const [entries, setEntries] = useState<Entry[]>([]);
  const [view, setView] = useState<View>("today");
  const [activeId, setActiveId] = useState<string | null>(null);
  const [now, setNow] = useState(() => new Date());
  const [saving, setSaving] = useState(false);
  const [toast, setToast] = useState<string | null>(null);
  const [authError, setAuthError] = useState<string | null>(null);
  const [preferredLanguage, setPreferredLanguage] = useState<PreferredLanguage>(DEFAULT_PREFERRED_LANGUAGE);
  const [needLanguage, setNeedLanguage] = useState(false);
  const [plan, setPlan] = useState<PlanSnapshot | null>(null);
  const entitled = plan?.entitled !== false;
  const entitledRef = useRef(entitled);
  entitledRef.current = entitled;

  const entriesRef = useRef(entries);
  const accountRef = useRef(account);
  const clientRef = useRef(client);
  const savingRef = useRef(false);
  const persistCount = useRef(0);
  const syncChain = useRef<Promise<void>>(Promise.resolve());
  const loadedFor = useRef<string | null>(null);
  const loadingFor = useRef<string | null>(null);
  const toastTimer = useRef<number | null>(null);
  const viewRef = useRef(view);
  const historySeeded = useRef(false);
  viewRef.current = view;
  entriesRef.current = entries;
  accountRef.current = account;
  clientRef.current = client;
  savingRef.current = saving;

  function notify(message: string) {
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    setToast(message);
    toastTimer.current = window.setTimeout(() => setToast(null), 2400);
  }

  function applyLanguageChoice(language: PreferredLanguage) {
    const next = savePreferredLanguage(language);
    setPreferredLanguage(next);
    setNeedLanguage(false);
    const supabase = clientRef.current;
    if (!supabase || !accountRef.current) return;
    void supabase.auth.updateUser({ data: { preferred_language: next } }).catch(() => undefined);
  }

  function hydrateLanguage(meta?: Record<string, unknown> | null) {
    const fromAccount = preferredLanguageFromMetadata(meta);
    if (fromAccount) {
      savePreferredLanguage(fromAccount);
      setPreferredLanguage(fromAccount);
      setNeedLanguage(false);
      return;
    }
    const local = readPreferredLanguage();
    setPreferredLanguage(local);
    setNeedLanguage(!hasChosenLanguage());
  }

  async function enterAccount(next: AccountProfile, supabase: SupabaseClient) {
    accountRef.current = next;
    setAccount(next);
    identifyAccount({ id: next.id, name: next.fullName, email: next.email });
    try {
      const session = await supabase.auth.getUser();
      hydrateLanguage(session.data.user?.user_metadata ?? null);
    } catch {
      hydrateLanguage(null);
    }
    if (loadedFor.current === next.id) {
      setPhase("ready");
      return;
    }
    if (loadingFor.current === next.id) return;
    loadingFor.current = next.id;
    const pending = readPendingSync(next.id);
    const baseline = pending === "clear" ? [] : sortEntries(mergeAccountEntries(loadUserEntries(next.id), loadEntries()));
    entriesRef.current = baseline;
    setEntries(baseline);
    setNow(new Date());
    setPhase("ready");
    const status = await fetchPlanStatus();
    if (accountRef.current?.id === next.id) setPlan(status);
    const result = await openAccountJournal(supabase, next.id, { syncWrites: status?.entitled !== false });
    if (accountRef.current?.id !== next.id) {
      clearAccountCache(next.id);
      return;
    }
    loadedFor.current = next.id;
    loadingFor.current = null;
    const merged = applyLoadedJournal(result.entries, baseline, entriesRef.current);
    entriesRef.current = merged.entries;
    setEntries(merged.entries);
    saveUserEntries(next.id, merged.entries);
    if (merged.upload.length > 0) {
      if (result.offline) markPendingSync(next.id, "sync");
      else {
        try {
          await upsertCloudEntries(supabase, next.id, merged.upload);
        } catch {
          markPendingSync(next.id, "sync");
        }
      }
    }
    if (result.offline) notify(copyFor(readPreferredLanguage()).offlineAccount);
  }

  useEffect(() => {
    let cancelled = false;
    const supabase = getSupabaseBrowserClient();
    initAnalytics();
    hydrateLanguage(null);
    if (!supabase) {
      const local = sortEntries(loadEntries());
      entriesRef.current = local;
      setEntries(local);
      setNow(new Date());
      hydrateLanguage(null);
      setPhase("ready");
      void fetchPlanStatus().then((status) => setPlan(status));
      return;
    }
    clientRef.current = supabase;
    setClient(supabase);
    void fetchPlanStatus().then((status) => setPlan(status));
    const callback = readAuthCallback(window.location.href);
    let settling = callback.kind !== "none";
    const slowBoot = window.setTimeout(() => {
      if (cancelled || settling || loadingFor.current || loadedFor.current) return;
      setPhase((current) => (current === "boot" ? "auth" : current));
    }, 8000);
    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      window.setTimeout(() => {
        if (cancelled) return;
        if (event === "TOKEN_REFRESHED") return;
        const next = session?.user ? accountFromAuthUser(session.user) : null;
        if (event === "USER_UPDATED" && next) {
          accountRef.current = next;
          setAccount(next);
          identifyAccount({ id: next.id, name: next.fullName, email: next.email });
          const fromMeta = preferredLanguageFromMetadata(session?.user?.user_metadata ?? null);
          if (fromMeta) {
            savePreferredLanguage(fromMeta);
            setPreferredLanguage(fromMeta);
            setNeedLanguage(false);
          }
          return;
        }
        if (!next) {
          if (settling) return;
          if (event === "SIGNED_OUT") {
            const id = accountRef.current?.id;
            if (id) clearAccountCache(id);
            resetAccountAnalytics();
          }
          loadedFor.current = null;
          loadingFor.current = null;
          accountRef.current = null;
          entriesRef.current = [];
          setAccount(null);
          setEntries([]);
          setActiveId(null);
          setPhase("auth");
          return;
        }
        if (event === "INITIAL_SESSION" || event === "SIGNED_IN") void enterAccount(next, supabase);
      }, 0);
    });
    if (settling) {
      void settleAuthCallback(supabase, window.location.href)
        .then((result) => {
          if (cancelled) return;
          settling = false;
          const current = `${window.location.pathname}${window.location.search}${window.location.hash}`;
          if (result.href !== current) window.history.replaceState(window.history.state, "", result.href);
          if (result.status === "signed-in") {
            void enterAccount(result.account, supabase);
            return;
          }
          if (result.status === "error") setAuthError(result.message);
          setPhase("auth");
        })
        .catch(() => {
          if (cancelled) return;
          settling = false;
          setAuthError(copyFor(readPreferredLanguage()).googleFailed);
          setPhase("auth");
        });
    }
    return () => {
      cancelled = true;
      window.clearTimeout(slowBoot);
      data.subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    if (phase !== "ready" || !account) return;
    const onVisible = () => {
      if (document.visibilityState !== "visible") return;
      const current = clientRef.current;
      const id = accountRef.current?.id;
      if (!current || !id || savingRef.current || persistCount.current > 0) return;
      void refreshAccountJournal(current, id, entriesRef.current, { syncWrites: entitledRef.current })
        .then((next) => {
          if (accountRef.current?.id !== id) return;
          entriesRef.current = next;
          setEntries(next);
        })
        .catch(() => undefined);
    };
    document.addEventListener("visibilitychange", onVisible);
    return () => document.removeEventListener("visibilitychange", onVisible);
  }, [phase, account?.id]);

  useEffect(() => {
    if (phase !== "ready" || view === "reflect") return;
    trackTabViewed(view);
  }, [phase, view]);

  useEffect(() => {
    window.scrollTo(0, 0);
  }, [view, activeId]);

  useEffect(() => {
    if (phase !== "ready") return;
    if (!historySeeded.current) {
      const existing = currentHistoryState();
      const seeded = existing ?? seedAppHistory(window.location.search);
      historySeeded.current = true;
      if (seeded.view === "gita" || readGitaVerseId(window.location.search)) setView("gita");
      if (seeded.view === "reflect" && seeded.entryId) {
        setActiveId(seeded.entryId);
        setView("reflect");
      }
    }
    const onPop = () => {
      stopVerseAudio();
      if (
        closeRegisteredOverlay("compose")
        || closeRegisteredOverlay("moment")
        || closeRegisteredOverlay("journal-select")
      ) {
        return;
      }
      const verse = readGitaVerseId(window.location.search);
      if (verse) {
        setView("gita");
        return;
      }
      const leaving = viewRef.current;
      const state = currentHistoryState();
      if (leaving === "gita" && state?.view === "gita" && !state.verseId) {
        setView("gita");
        return;
      }
      if (leaving === "reflect") {
        const backTo = state?.view === "trends" ? "trends" : "today";
        setView(backTo);
        setActiveId(null);
        if (backTo === "today") replaceNav(todayState());
        return;
      }
      if (leaving !== "today") {
        setView("today");
        setActiveId(null);
        replaceNav(todayState());
      }
    };
    window.addEventListener("popstate", onPop);
    return () => window.removeEventListener("popstate", onPop);
  }, [phase]);

  useEffect(() => {
    if (phase !== "ready") return;
    const params = new URLSearchParams(window.location.search);
    if (params.get("billing") !== "success" && params.get("billing") !== "cancel") return;
    void fetchPlanStatus().then((status) => {
      setPlan(status);
      params.delete("billing");
      const next = `${window.location.pathname}${params.toString() ? `?${params}` : ""}${window.location.hash}`;
      window.history.replaceState(window.history.state, "", next);
    });
  }, [phase]);

  useEffect(() => {
    document.documentElement.lang = preferredLanguage;
  }, [preferredLanguage]);

  function commit(next: Entry[]) {
    const sorted = sortEntries(next);
    const previous = entriesRef.current;
    entriesRef.current = sorted;
    setEntries(sorted);
    const id = accountRef.current?.id;
    const supabase = clientRef.current;
    if (!id || !supabase) {
      saveEntries(sorted);
      return;
    }
    saveUserEntries(id, sorted);
    if (!entitledRef.current) return;
    const plan = syncPlan(previous, sorted);
    if (!plan.clearAll && plan.upsert.length === 0 && plan.removeIds.length === 0) return;
    persistCount.current += 1;
    syncChain.current = syncChain.current.then(async () => {
      try {
        if (plan.clearAll || readPendingSync(id) === "clear") await deleteAllCloudEntries(supabase, id);
        if (!plan.clearAll) {
          await upsertCloudEntries(supabase, id, plan.upsert);
          await deleteCloudEntries(supabase, id, plan.removeIds);
        }
        clearPendingSync(id);
        if (plan.clearAll) clearPendingDeletes(id);
        else if (plan.removeIds.length > 0) clearPendingDeletes(id, plan.removeIds);
      } catch {
        markPendingSync(id, plan.clearAll ? "clear" : "sync");
        if (!plan.clearAll && plan.removeIds.length > 0) addPendingDeletes(id, plan.removeIds);
        notify(plan.clearAll
          ? copyFor(readPreferredLanguage()).clearedOffline
          : copyFor(readPreferredLanguage()).savedOffline);
      }
    }).finally(() => {
      persistCount.current -= 1;
    });
  }

  async function onCreate(text: string, source: EntrySource, durationSec?: number, matchingText?: string) {
    const trimmed = text.trim();
    if (!trimmed || saving) return;
    setSaving(true);
    const begun = Date.now();
    try {
      const entry = await createEntry({
        text: trimmed,
        source,
        durationSec,
        matchingText,
        preferredLanguage,
        recent: recentHeroes(entries, now),
        recentHistory: buildRecentHistory(entries, now),
        entitled,
      });
      trackMinuteCompleted(entry);
      const wait = 480 - (Date.now() - begun);
      if (wait > 0) await new Promise((resolve) => setTimeout(resolve, wait));
      commit([entry, ...entries.filter((item) => item.id !== entry.id)]);
      setActiveId(entry.id);
      setView("reflect");
      pushNav(openReflectState("today", entry.id));
    } finally {
      setSaving(false);
    }
  }

  function onMood(id: string, mood: Mood) {
    commit(entries.map((entry) => (entry.id === id ? toggleEntryMood(entry, mood) : entry)));
  }

  function onDelete(ids: string[]) {
    if (ids.length === 0) return;
    const next = removeEntriesByIds(entries, ids);
    commit(next);
    if (activeId && ids.includes(activeId)) setActiveId(null);
    notify(ids.length === 1 ? copyFor(preferredLanguage).momentDeleted : fillCopy(copyFor(preferredLanguage).momentsDeleted, { count: ids.length }));
  }

  function onChoose(id: string, verseId: string) {
    const current = entries.find((entry) => entry.id === id);
    const next = current ? chooseAlternate(current, verseId) : null;
    if (!current || !next) return;
    const slotIndex = current.alternates?.findIndex((item) => item.verseId === verseId) ?? -1;
    if (slotIndex === 0 || slotIndex === 1) trackAlternateSelected(current.verseId, verseId, slotIndex === 0 ? 1 : 2);
    commit(entries.map((entry) => (entry.id === id ? next : entry)));
  }

  function onClear() {
    commit([]);
    setActiveId(null);
    notify(copyFor(preferredLanguage).historyCleared);
  }

  async function onSignOut() {
    const id = accountRef.current?.id;
    const supabase = clientRef.current;
    const snapshot = entriesRef.current;
    const pending = id ? readPendingSync(id) : null;
    loadedFor.current = null;
    loadingFor.current = null;
    accountRef.current = null;
    entriesRef.current = [];
    setAccount(null);
    setEntries([]);
    setActiveId(null);
    setView("today");
    setNeedLanguage(false);
    resetAccountAnalytics();
    if (id) clearAccountCache(id);
    setPhase(supabase ? "auth" : "ready");
    if (supabase && id && pending) {
      try {
        await pushPendingJournal(supabase, id, snapshot, pending);
      } catch {
        // The phone is already clear. The account keeps whatever last landed.
      }
    }
    try {
      await supabase?.auth.signOut({ scope: "local" });
    } catch {
      // The sign-in screen is already up, and this phone no longer holds the journal.
    }
  }

  const active = entries.find((entry) => entry.id === activeId) ?? null;
  const tab: Tab = view === "reflect" ? "today" : view;

  if (phase === "boot") {
    return (
      <div className="app boot">
        <Mark />
        <p>Kshan</p>
      </div>
    );
  }

  if (phase === "auth" && client) {
    return (
      <div className="app">
        <main className="main auth-main">
          <AuthScreen
            client={client}
            initialError={authError}
            preferredLanguage={preferredLanguage}
            onSignedIn={(next) => void enterAccount(next, client)}
          />
        </main>
      </div>
    );
  }

  return (
    <div className="app">
      <main className="main">
        {view === "today" && (
          <TodayScreen
            now={now}
            entries={entries}
            saving={saving}
            onCreate={onCreate}
            onOpen={(id) => {
              setActiveId(id);
              setView("reflect");
              pushNav(openReflectState("today", id));
            }}
            firstName={account?.firstName}
            signedIn={Boolean(account)}
            preferredLanguage={preferredLanguage}
            entitled={entitled}
          />
        )}
        {view === "reflect" && active && (
          <ReflectScreen entry={active} now={now} onBack={() => goBackOr(() => setView("today"))} onMood={onMood} onChoose={onChoose} notify={notify} preferredLanguage={preferredLanguage} entitled={entitled} onUnlock={() => {
              setView("pro");
              replaceNav(tabChangeState(currentHistoryState() ?? todayState(), "pro").state);
            }} />
        )}
        {view === "reflect" && !active && (
          <TodayScreen
            now={now}
            entries={entries}
            saving={saving}
            onCreate={onCreate}
            onOpen={(id) => {
              setActiveId(id);
              setView("reflect");
              pushNav(openReflectState("today", id));
            }}
            firstName={account?.firstName}
            signedIn={Boolean(account)}
            preferredLanguage={preferredLanguage}
            entitled={entitled}
          />
        )}
        {view === "trends" && (
          <TrendsScreen
            entries={entries}
            now={now}
            onClear={onClear}
            onDelete={onDelete}
            onOpen={(id) => {
              setActiveId(id);
              setView("reflect");
              pushNav(openReflectState("trends", id));
            }}
            signedIn={Boolean(account)}
            preferredLanguage={preferredLanguage}
            entitled={entitled}
            onUnlock={() => {
              setView("pro");
              replaceNav(tabChangeState(currentHistoryState() ?? todayState(), "pro").state);
            }}
          />
        )}
        {view === "gita" && <BrowseScreen preferredLanguage={preferredLanguage} entitled={entitled} onUnlock={() => {
          setView("pro");
          replaceNav(tabChangeState(currentHistoryState() ?? todayState(), "pro").state);
        }} />}
        {view === "widget" && <WidgetScreen entries={entries} now={now} notify={notify} onRecord={() => {
          setView("today");
          replaceNav(todayState());
        }} preferredLanguage={preferredLanguage} entitled={entitled} onUnlock={() => {
          setView("pro");
          replaceNav(tabChangeState(currentHistoryState() ?? todayState(), "pro").state);
        }} />}
        {view === "pro" && (
          <ProScreen
            onContinue={() => {
              setView("today");
              replaceNav(todayState());
            }}
            account={account}
            onSignOut={() => void onSignOut()}
            preferredLanguage={preferredLanguage}
            onPreferredLanguage={applyLanguageChoice}
            plan={plan}
            signedIn={Boolean(account)}
          />
        )}
      </main>
      {needLanguage ? (
        <div className="language-veil">
          <LanguageScreen value={preferredLanguage} onContinue={applyLanguageChoice} />
        </div>
      ) : (
        <TabBar
          current={tab}
          onChange={(next) => {
            stopVerseAudio();
            const current = currentHistoryState() ?? todayState();
            const change = tabChangeState(current, next);
            setView(next);
            if (next !== "gita") setActiveId(null);
            if (change.mode === "push") pushNav(change.state);
            else if (change.mode === "replace") replaceNav(change.state);
            else if (next !== "gita") {
              const href = gitaVerseHref(null, window.location.href);
              const here = `${window.location.pathname}${window.location.search}${window.location.hash}`;
              if (href !== here) window.history.replaceState(window.history.state, "", href);
            }
          }}
          preferredLanguage={preferredLanguage}
        />
      )}
      {saving && (
        <div className="veil" role="status">
          <span className="veil-ring" />
          <p>{copyFor(preferredLanguage).sittingWith}</p>
        </div>
      )}
      {toast && <p className="toast" role="status">{toast}</p>}
    </div>
  );
}
