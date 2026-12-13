import { useEffect, useState } from "react";
import { Pressable, Share, StyleSheet, Text, View } from "react-native";
import { formatLongDate } from "../../../lib/format";
import { sharePlainText } from "../../../lib/share";
import { getShloka } from "../../../lib/shlokas";
import type { Entry } from "../../../lib/types";
import { colors, serif } from "../theme";
import type { WidgetToday } from "../widget";

export function WidgetScreen({
  entry,
  preview,
  now,
}: {
  entry: Entry | null;
  preview: WidgetToday | null;
  now: Date;
}) {
  const [platform, setPlatform] = useState<"ios" | "android">("ios");
  const [cursor, setCursor] = useState(0);
  const cluster = entry?.widgetCluster?.length
    ? entry.widgetCluster
    : preview?.cluster?.length
      ? preview.cluster.map((item) => ({ verseId: item.verseId, meaning: item.meaning, takeaway: item.takeaway }))
      : entry
        ? [{ verseId: entry.verseId, meaning: "", takeaway: entry.takeaway }]
        : preview
          ? [{ verseId: preview.verseId, meaning: "", takeaway: preview.takeaway }]
          : [];
  const shown = cluster.length > 0 ? cluster[cursor % cluster.length] : null;
  const verse = getShloka(shown?.verseId ?? entry?.verseId ?? preview?.verseId ?? "2.47");
  const takeaway = shown?.takeaway ?? entry?.takeaway ?? preview?.takeaway ?? "One quiet minute is enough to begin.";
  const personal = Boolean(entry || preview);

  useEffect(() => {
    setCursor(0);
  }, [entry?.id, entry?.verseId, preview?.verseId]);

  if (!verse) return null;
  const line = verse.devanagari.split("\n")[0] ?? verse.devanagari;

  async function share() {
    await Share.share({ message: sharePlainText(verse!, takeaway) });
  }

  return (
    <View>
      <Text style={styles.eyebrow}>Home screen</Text>
      <Text style={styles.display}>Today’s line, on the glass.</Text>
      <Text style={styles.lede}>{personal ? "This is today’s line, the way a home screen holds it." : "Save a minute, and today’s line will be waiting here."}</Text>
      <View style={styles.seg}>
        <Pressable style={[styles.segBtn, platform === "ios" && styles.segOn]} onPress={() => setPlatform("ios")}><Text>iOS</Text></Pressable>
        <Pressable style={[styles.segBtn, platform === "android" && styles.segOn]} onPress={() => setPlatform("android")}><Text>Android</Text></Pressable>
      </View>
      <View style={styles.phone}>
        <Text style={styles.clock}>9:41</Text>
        <Text style={styles.when}>{platform === "ios" ? formatLongDate(now) : now.toLocaleDateString("en-GB", { weekday: "short", day: "numeric", month: "short" })}</Text>
        <View style={styles.widget}>
          <Text style={styles.kicker}>KSHAN · {verse.chapter}.{verse.verse}</Text>
          {platform === "android" ? <Text style={styles.deva}>{line}</Text> : null}
          <Text style={styles.takeaway}>{takeaway}</Text>
          {cluster.length > 1 ? (
            <Pressable style={styles.cycle} onPress={() => setCursor((value) => value + 1)}>
              <Text style={styles.cycleLabel}>Next verse · {(cursor % cluster.length) + 1} of {cluster.length}</Text>
            </Pressable>
          ) : null}
        </View>
      </View>
      <Pressable style={styles.primary} onPress={() => void share()}><Text style={styles.primaryLabel}>Share verse</Text></Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  eyebrow: { marginTop: 18, letterSpacing: 1.4, textTransform: "uppercase", color: colors.muted, fontSize: 12 },
  display: { fontFamily: serif, fontSize: 34, lineHeight: 38, color: colors.ink, marginTop: 8 },
  lede: { marginTop: 8, color: "#4e4338", lineHeight: 22 },
  seg: { flexDirection: "row", backgroundColor: "#e7dccb", borderRadius: 999, padding: 4, marginTop: 16 },
  segBtn: { flex: 1, alignItems: "center", paddingVertical: 8, borderRadius: 999 },
  segOn: { backgroundColor: colors.paper },
  phone: { marginTop: 16, borderRadius: 28, padding: 18, backgroundColor: "#e7c4a4", minHeight: 280 },
  clock: { fontFamily: serif, fontSize: 42, color: "#fffaf4" },
  when: { color: "#fffaf4", marginBottom: 16 },
  widget: { backgroundColor: "rgba(255,250,244,0.92)", borderRadius: 18, padding: 14 },
  kicker: { color: colors.saffronDeep, letterSpacing: 1, fontSize: 12 },
  deva: { marginTop: 8, fontSize: 18, lineHeight: 28, color: colors.ink },
  takeaway: { marginTop: 8, fontFamily: serif, fontSize: 20, lineHeight: 26, color: colors.ink },
  cycle: { marginTop: 14, alignItems: "center" },
  cycleLabel: { color: colors.saffronDeep, fontSize: 15 },
  primary: { marginTop: 16, backgroundColor: colors.ink, borderRadius: 999, paddingVertical: 12, alignItems: "center" },
  primaryLabel: { color: "#f8f1e8" },
});
