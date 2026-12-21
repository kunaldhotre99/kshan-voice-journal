import { useEffect, useState } from "react";
import { Pressable, SafeAreaView, ScrollView, StyleSheet, Text, View } from "react-native";
import { StatusBar } from "expo-status-bar";
import { applyReflectPayload, buildRecentHistory, chooseAlternate, recentHeroes } from "../lib/entries";
import { widgetPayload } from "../lib/widgetData";
import type { Entry, Mood } from "../lib/types";
import { BrowseScreen } from "./src/screens/BrowseScreen";
import { ProScreen } from "./src/screens/ProScreen";
import { ReflectScreen } from "./src/screens/ReflectScreen";
import { TodayScreen } from "./src/screens/TodayScreen";
import { TrendsScreen } from "./src/screens/TrendsScreen";
import { WidgetScreen } from "./src/screens/WidgetScreen";
import { loadEntries, saveEntries } from "./src/storage";
import { colors } from "./src/theme";
import { loadWidget, publishWidget, type WidgetToday } from "./src/widget";

type Tab = "today" | "trends" | "gita" | "widget" | "pro";

export default function App() {
  const [tab, setTab] = useState<Tab>("today");
  const [entries, setEntries] = useState<Entry[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [widget, setWidget] = useState<WidgetToday | null>(null);
  const [now] = useState(() => new Date());

  useEffect(() => {
    void loadEntries().then(setEntries);
    void loadWidget().then(setWidget);
  }, []);

  function commit(next: Entry[]) {
    const sorted = [...next].sort((a, b) => b.createdAt.localeCompare(a.createdAt));
    setEntries(sorted);
    void saveEntries(sorted);
  }

  async function openEntry(entry: Entry) {
    let saved = entry;
    const url = process.env.EXPO_PUBLIC_REFLECT_URL;
    if (url) {
      const controller = new AbortController();
      const timer = setTimeout(() => controller.abort(), 24000);
      try {
        const response = await fetch(url, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            text: entry.text,
            recent: recentHeroes(entries, now),
            recentHistory: buildRecentHistory(entries, now),
            ...(entry.matchingText ? { matchingText: entry.matchingText } : {}),
          }),
          signal: controller.signal,
        });
        if (response.ok) {
          const data = (await response.json()) as {
            rateLimited?: unknown;
            verseId?: unknown;
            explanation?: unknown;
            reflection?: unknown;
            takeaway?: unknown;
            mood?: unknown;
            retrievalEngine?: unknown;
            clusterIds?: unknown;
            alternates?: unknown;
          };
          saved = applyReflectPayload(entry, data);
        }
      } catch {
        saved = entry;
      } finally {
        clearTimeout(timer);
      }
    }
    const today = widgetPayload(saved);
    if (today) {
      setWidget(today);
      void publishWidget(today);
    }
    commit([saved, ...entries.filter((item) => item.id !== saved.id)]);
    setActiveId(saved.id);
    setTab("today");
  }

  const active = entries.find((entry) => entry.id === activeId) ?? null;
  const showReflect = tab === "today" && active;

  return (
    <SafeAreaView style={styles.safe}>
      <StatusBar style="dark" />
      <ScrollView contentContainerStyle={styles.scroll}>
        {showReflect && active ? (
          <ReflectScreen
            entry={active}
            onBack={() => setActiveId(null)}
            onMood={(mood: Mood) => commit(entries.map((entry) => (entry.id === active.id ? { ...entry, mood, moodSource: "user" } : entry)))}
            onChoose={(verseId) => {
              const next = chooseAlternate(active, verseId);
              if (!next) return;
              commit(entries.map((entry) => (entry.id === active.id ? next : entry)));
              const today = widgetPayload(next);
              if (today) {
                setWidget(today);
                void publishWidget(today);
              }
            }}
          />
        ) : null}
        {tab === "today" && !showReflect ? (
          <TodayScreen
            now={now}
            recent={recentHeroes(entries, now)}
            recentHistory={buildRecentHistory(entries, now)}
            onSave={openEntry}
          />
        ) : null}
        {tab === "trends" ? (
          <TrendsScreen
            entries={entries}
            now={now}
            onClear={() => {
              commit([]);
              setActiveId(null);
            }}
            onOpen={(id) => {
              setActiveId(id);
              setTab("today");
            }}
          />
        ) : null}
        {tab === "gita" ? <BrowseScreen /> : null}
        {tab === "widget" ? <WidgetScreen entry={entries[0] ?? null} preview={widget} now={now} /> : null}
        {tab === "pro" ? <ProScreen /> : null}
      </ScrollView>
      <View style={styles.tabs}>
        {([
          ["today", "Today"],
          ["trends", "Trends"],
          ["gita", "Gita"],
          ["widget", "Widget"],
          ["pro", "Profile"],
        ] as const).map(([id, label]) => (
          <Pressable key={id} style={styles.tab} onPress={() => setTab(id)}>
            <Text style={[styles.tabLabel, tab === id && styles.tabOn]}>{label}</Text>
          </Pressable>
        ))}
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  scroll: { paddingHorizontal: 20, paddingBottom: 120 },
  tabs: {
    flexDirection: "row",
    borderTopWidth: 1,
    borderTopColor: colors.line,
    backgroundColor: "rgba(244,239,230,0.96)",
    paddingBottom: 10,
    paddingTop: 8,
  },
  tab: { flex: 1, alignItems: "center" },
  tabLabel: { color: colors.muted, fontSize: 12 },
  tabOn: { color: colors.saffronDeep },
});
