import AsyncStorage from "@react-native-async-storage/async-storage";

export type WidgetToday = {
  verseId: string;
  citation: string;
  devanagari: string;
  takeaway: string;
};

const KEY = "kshan.widget.v1";

export async function loadWidget(): Promise<WidgetToday | null> {
  const raw = await AsyncStorage.getItem(KEY);
  if (!raw) return null;
  try {
    return JSON.parse(raw) as WidgetToday;
  } catch {
    return null;
  }
}

/** Writes the in-app preview and, in a dev/EAS build, the home-screen widget. */
export async function publishWidget(today: WidgetToday): Promise<void> {
  const json = JSON.stringify(today);
  await AsyncStorage.setItem(KEY, json);
  try {
    const { requireNativeModule } = await import("expo");
    const native = requireNativeModule("KshanWidget");
    await native.setToday(json);
  } catch {
    // Expo Go has no custom native widget. The preview screen still reads AsyncStorage.
  }
}
