import { useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { dailySeries, entriesInRange, topMoods, weeklyInsight } from "../../../lib/trends";
import type { Entry } from "../../../lib/types";
import { MOOD_COLOR, MOOD_LIFT } from "../../../lib/types";
import { colors, serif } from "../theme";

export function TrendsScreen({
  entries,
  now,
  onClear,
  onOpen,
}: {
  entries: Entry[];
  now: Date;
  onClear: () => void;
  onOpen: (id: string) => void;
}) {
  const [days, setDays] = useState<7 | 30>(7);
  const [armed, setArmed] = useState(false);
  const series = dailySeries(entries, now, days);
  const ranged = entriesInRange(entries, now, days);
  const moods = topMoods(ranged);
  const max = Math.max(1, ...moods.map((row) => row.count));
  const livedDays = series.filter((point) => point.count > 0).length;
  return (
    <View>
      <Text style={styles.eyebrow}>Trends</Text>
      <Text style={styles.display}>How the days have felt.</Text>
      {entries.length === 0 ? (
        <View style={styles.card}>
          <Text style={styles.kicker}>A quiet start</Text>
          <Text style={styles.body}>The week is still open. One honest moment is enough for the first mark, and the shape of the days will gather as you return.</Text>
        </View>
      ) : (
        <>
          <View style={styles.seg}>
            <Pressable style={[styles.segBtn, days === 7 && styles.segOn]} onPress={() => setDays(7)}><Text>7 days</Text></Pressable>
            <Pressable style={[styles.segBtn, days === 30 && styles.segOn]} onPress={() => setDays(30)}><Text>30 days</Text></Pressable>
          </View>
          {ranged.length === 0 ? (
            <View style={styles.card}>
              <Text style={styles.kicker}>This stretch</Text>
              <Text style={styles.body}>Nothing from these days yet. A moment today would start the line again. The days you already kept are still in your journal.</Text>
            </View>
          ) : (
            <>
              <View style={styles.chart}>
                {series.filter((_, index) => days === 7 || index % 2 === 0).map((point) => (
                  <View key={point.key} style={styles.col}>
                    <View style={styles.track}>
                      <View
                        style={{
                          height: point.mood ? 12 + MOOD_LIFT[point.mood] * 8 : 4,
                          backgroundColor: point.mood ? MOOD_COLOR[point.mood] : "#e4d8c8",
                          borderRadius: 99,
                        }}
                      />
                    </View>
                    <Text style={styles.tick}>{point.label}</Text>
                  </View>
                ))}
              </View>
              {livedDays === 1 ? <Text style={styles.note}>One day is marked. The rest of this stretch is still open.</Text> : null}
              <View style={styles.card}>
                <Text style={styles.kicker}>This stretch</Text>
                <Text style={styles.body}>{weeklyInsight(entries, now, days)}</Text>
              </View>
              <Text style={styles.kicker}>Top moods</Text>
              {moods.slice(0, 6).map((row) => (
                <View key={row.mood} style={styles.barRow}>
                  <Text style={styles.barLabel}>{row.mood}</Text>
                  <View style={styles.barTrack}>
                    <View style={{ width: `${(row.count / max) * 100}%`, backgroundColor: MOOD_COLOR[row.mood], height: 8, borderRadius: 99 }} />
                  </View>
                  <Text style={styles.barCount}>{row.count}</Text>
                </View>
              ))}
              {ranged.slice(0, 5).map((entry) => (
                <Pressable key={entry.id} style={styles.row} onPress={() => onOpen(entry.id)}>
                  <Text style={styles.barLabel}>{entry.mood}</Text>
                  <Text numberOfLines={2} style={styles.body}>{entry.text}</Text>
                </Pressable>
              ))}
            </>
          )}
          <Pressable onPress={() => (armed ? onClear() : setArmed(true))}>
            <Text style={styles.link}>{armed ? "Clear history for good" : "Clear history"}</Text>
          </Pressable>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  eyebrow: { marginTop: 18, letterSpacing: 1.4, textTransform: "uppercase", color: colors.muted, fontSize: 12 },
  display: { fontFamily: serif, fontSize: 34, lineHeight: 38, color: colors.ink, marginTop: 8 },
  seg: { flexDirection: "row", backgroundColor: "#e7dccb", borderRadius: 999, padding: 4, marginTop: 16 },
  segBtn: { flex: 1, alignItems: "center", paddingVertical: 8, borderRadius: 999 },
  segOn: { backgroundColor: colors.paper },
  chart: { flexDirection: "row", alignItems: "flex-end", gap: 6, marginTop: 16, backgroundColor: colors.paper, borderRadius: 22, padding: 12, minHeight: 140 },
  col: { flex: 1, alignItems: "center" },
  track: { height: 100, justifyContent: "flex-end", width: "70%" },
  tick: { color: colors.muted, fontSize: 10, marginTop: 6 },
  card: { marginTop: 14, backgroundColor: colors.paper, borderRadius: 22, padding: 16 },
  kicker: { color: colors.muted, letterSpacing: 1, textTransform: "uppercase", fontSize: 12, marginTop: 16 },
  body: { color: colors.ink, lineHeight: 22, marginTop: 6 },
  note: { color: colors.muted, lineHeight: 20, marginTop: 10 },
  barRow: { flexDirection: "row", alignItems: "center", gap: 8, marginTop: 8 },
  barLabel: { width: 96, color: colors.ink },
  barTrack: { flex: 1, backgroundColor: "#eadfce", height: 8, borderRadius: 99 },
  barCount: { width: 20, color: colors.muted, textAlign: "right" },
  link: { textAlign: "center", color: colors.saffronDeep, marginTop: 14 },
  row: { marginTop: 10, backgroundColor: colors.paper, borderRadius: 16, padding: 12 },
});
