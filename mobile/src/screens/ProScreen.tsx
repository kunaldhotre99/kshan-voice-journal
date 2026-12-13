import { useEffect, useState } from "react";
import { Pressable, StyleSheet, Text, View } from "react-native";
import { getProState, purchasePro, restorePro, type ProState } from "../purchases";
import { colors, serif } from "../theme";

const ROWS: Array<{ feature: string; free: boolean; pro: boolean }> = [
  { feature: "One 60-second voice note, every day", free: true, pro: true },
  { feature: "Kept on this phone, with no account", free: true, pro: false },
  { feature: "A verse chosen for what you actually said", free: false, pro: true },
  { feature: "A reflection in ordinary language", free: false, pro: true },
  { feature: "Mood trends and a weekly insight", free: false, pro: true },
  { feature: "A home-screen widget with today’s line", free: false, pro: true },
];

export function ProScreen() {
  const [state, setState] = useState<ProState | null>(null);
  const [message, setMessage] = useState<string | null>(null);

  useEffect(() => {
    void getProState().then(setState);
  }, []);

  async function buy() {
    try {
      const next = await purchasePro();
      setState(next);
      setMessage(next.mode === "sandbox" ? "Pro is on for this phone. Nothing was charged." : "Pro is on for this store account.");
    } catch {
      setMessage("The store did not complete. The app stays open either way.");
    }
  }

  return (
    <View>
      <Text style={styles.eyebrow}>Profile</Text>
      <Text style={styles.display}>Daily journaling stays free.</Text>
      <Text style={styles.lede}>A quiet subscription for the part that answers back. About the price of a cup of chai.</Text>
      <Text style={styles.price}>$1.99 <Text style={styles.per}>per month</Text></Text>
      <View style={styles.compare}>
        <Text style={styles.compareLabel}>Free vs Pro</Text>
        <Text style={styles.proTitle}>Pro · $1.99 / month</Text>
        <View style={styles.head}>
          <Text style={styles.headFeature}>Feature</Text>
          <Text style={styles.headTier}>Free</Text>
          <Text style={styles.headTier}>Pro</Text>
        </View>
        {ROWS.map((row) => (
          <View key={row.feature} style={styles.row}>
            <Text style={styles.feature}>{row.feature}</Text>
            <Text style={row.free ? styles.yes : styles.no} accessibilityLabel={row.free ? "Included" : "Not included"}>{row.free ? "✓" : "-"}</Text>
            <Text style={row.pro ? styles.yes : styles.no} accessibilityLabel={row.pro ? "Included" : "Not included"}>{row.pro ? "✓" : "-"}</Text>
          </View>
        ))}
      </View>
      <Pressable style={styles.button} onPress={() => void buy()}>
        <Text style={styles.buttonLabel}>{state?.active ? "Pro is on" : "Go Pro"}</Text>
      </Pressable>
      <Pressable onPress={() => void restorePro().then(setState)}><Text style={styles.link}>Restore</Text></Pressable>
      <Text style={styles.fine}>
        {message ?? "Nothing is charged yet. The verse, the trends, and the widget stay open with daily journaling."}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  eyebrow: { marginTop: 18, letterSpacing: 1.4, textTransform: "uppercase", color: colors.muted, fontSize: 12 },
  display: { fontFamily: serif, fontSize: 34, lineHeight: 38, color: colors.ink, marginTop: 8 },
  lede: { marginTop: 8, color: "#4e4338", lineHeight: 22 },
  price: { fontFamily: serif, fontSize: 48, color: colors.ink, marginTop: 12 },
  per: { fontSize: 16, color: colors.muted },
  compare: { marginTop: 16, backgroundColor: colors.paper, borderRadius: 22, padding: 16 },
  compareLabel: { letterSpacing: 1.2, textTransform: "uppercase", color: colors.muted, fontSize: 12 },
  proTitle: { color: colors.ink, fontWeight: "600", marginTop: 8 },
  head: { flexDirection: "row", alignItems: "center", marginTop: 12, paddingBottom: 4 },
  headFeature: { flex: 1, color: colors.muted, fontSize: 11, letterSpacing: 1.1, textTransform: "uppercase" },
  headTier: { width: 48, textAlign: "center", color: colors.muted, fontSize: 11, letterSpacing: 1.1, textTransform: "uppercase" },
  row: { flexDirection: "row", alignItems: "center", paddingVertical: 7, borderTopWidth: 1, borderTopColor: colors.line },
  feature: { flex: 1, color: colors.ink, lineHeight: 18, fontSize: 14, paddingRight: 8 },
  yes: { width: 48, textAlign: "center", color: colors.saffronDeep, fontSize: 16 },
  no: { width: 48, textAlign: "center", color: "rgba(116, 104, 92, 0.55)", fontSize: 16 },
  button: { marginTop: 16, backgroundColor: colors.saffronDeep, borderRadius: 999, paddingVertical: 14, alignItems: "center" },
  buttonLabel: { color: "#fffaf4", fontSize: 16 },
  link: { textAlign: "center", color: colors.saffronDeep, marginTop: 12 },
  fine: { marginTop: 12, color: colors.muted, lineHeight: 20 },
});
