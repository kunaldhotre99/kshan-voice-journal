import { useMemo, useState } from "react";
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from "react-native";
import { searchShlokas } from "../../../lib/browse";
import { citation } from "../../../lib/shlokas";
import type { Shloka, VerseKind } from "../../../lib/types";
import { colors, serif } from "../theme";

export function BrowseScreen() {
  const [text, setText] = useState("");
  const [chapter, setChapter] = useState<number | "all">("all");
  const [kind, setKind] = useState<VerseKind | "all">("all");
  const [openId, setOpenId] = useState<string | null>(null);
  const results = useMemo(() => searchShlokas({ text, chapter, kind }), [text, chapter, kind]);
  const open = results.find((verse) => verse.id === openId) ?? null;

  return (
    <View>
      <Text style={styles.eyebrow}>All 700</Text>
      <Text style={styles.display}>Read the Gita.</Text>
      <TextInput
        style={styles.input}
        value={text}
        onChangeText={(value) => {
          setText(value);
          setOpenId(null);
        }}
        placeholder="A word, or 2.47"
        placeholderTextColor={colors.muted}
      />
      <View style={styles.seg}>
        {(["all", "guidance", "narrative"] as const).map((value) => (
          <Pressable key={value} style={[styles.segBtn, kind === value && styles.segOn]} onPress={() => setKind(value)}>
            <Text>{value === "all" ? "All" : value === "guidance" ? "Guidance" : "Narrative"}</Text>
          </Pressable>
        ))}
      </View>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.chapters}>
        <Pressable style={[styles.chip, chapter === "all" && styles.chipOn]} onPress={() => setChapter("all")}><Text>All</Text></Pressable>
        {Array.from({ length: 18 }, (_, index) => index + 1).map((number) => (
          <Pressable key={number} style={[styles.chip, chapter === number && styles.chipOn]} onPress={() => setChapter(number)}>
            <Text>{number}</Text>
          </Pressable>
        ))}
      </ScrollView>
      <Text style={styles.count}>{results.length} {results.length === 1 ? "verse" : "verses"}</Text>
      {results.length === 0 && !open ? (
        <Text style={styles.body}>No verse matches that. Try another word, or a number like 2.47.</Text>
      ) : null}
      {open ? <Reading verse={open} onBack={() => setOpenId(null)} /> : results.slice(0, 30).map((verse) => (
        <Pressable key={verse.id} style={styles.row} onPress={() => setOpenId(verse.id)}>
          <Text style={styles.kicker}>{verse.id} · {verse.kind}</Text>
          <Text numberOfLines={2} style={styles.body}>{verse.translation}</Text>
        </Pressable>
      ))}
    </View>
  );
}

function Reading({ verse, onBack }: { verse: Shloka; onBack: () => void }) {
  return (
    <View>
      <Pressable onPress={onBack}><Text style={styles.back}>‹ Library</Text></Pressable>
      <View style={styles.card}>
        <Text style={styles.kicker}>{citation(verse)} · {verse.speaker} · {verse.kind}</Text>
        <Text style={styles.deva}>{verse.devanagari}</Text>
        <Text style={styles.reading}>{verse.reading}</Text>
        <Text style={styles.body}>{verse.translation}</Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  eyebrow: { marginTop: 18, letterSpacing: 1.4, textTransform: "uppercase", color: colors.muted, fontSize: 12 },
  display: { fontFamily: serif, fontSize: 34, lineHeight: 38, color: colors.ink, marginTop: 8 },
  input: { marginTop: 14, backgroundColor: colors.paper, borderRadius: 16, padding: 12, color: colors.ink },
  seg: { flexDirection: "row", backgroundColor: "#e7dccb", borderRadius: 999, padding: 4, marginTop: 12 },
  segBtn: { flex: 1, alignItems: "center", paddingVertical: 8, borderRadius: 999 },
  segOn: { backgroundColor: colors.paper },
  chapters: { marginTop: 12 },
  chip: { borderRadius: 999, paddingHorizontal: 12, paddingVertical: 8, marginRight: 8, backgroundColor: "transparent", borderWidth: 1, borderColor: colors.line },
  chipOn: { backgroundColor: colors.paper },
  count: { color: colors.muted, marginTop: 10 },
  row: { marginTop: 8, backgroundColor: colors.paper, borderRadius: 16, padding: 12 },
  kicker: { color: colors.muted, fontSize: 12, letterSpacing: 0.6 },
  body: { color: colors.ink, marginTop: 4, lineHeight: 20 },
  back: { color: colors.saffronDeep, marginTop: 8 },
  card: { marginTop: 10, backgroundColor: colors.paper, borderRadius: 22, padding: 16 },
  deva: { fontSize: 22, lineHeight: 34, color: colors.ink, marginTop: 8 },
  reading: { marginTop: 8, color: "#5c4d40", lineHeight: 22 },
});
