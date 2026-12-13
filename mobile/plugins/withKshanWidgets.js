const fs = require("fs");
const path = require("path");
const { AndroidConfig, withAndroidManifest, withDangerousMod, withEntitlementsPlist } = require("expo/config-plugins");

const PROVIDER = "com.kshan.journal.KshanWidgetProvider";

function copy(from, to) {
  fs.mkdirSync(path.dirname(to), { recursive: true });
  fs.copyFileSync(from, to);
}

/** Wires the home-screen widget during prebuild. Expo Go uses the in-app preview instead. */
function withKshanWidgets(config) {
  config = withEntitlementsPlist(config, (mod) => {
    mod.modResults["com.apple.security.application-groups"] = ["group.com.kshan.journal"];
    return mod;
  });

  config = withDangerousMod(config, [
    "ios",
    (mod) => {
      const dest = path.join(mod.modRequest.platformProjectRoot, "KshanWidget", "KshanWidget.swift");
      copy(path.join(__dirname, "../modules/kshan-widget/ios/widget/KshanWidget.swift"), dest);
      return mod;
    },
  ]);

  config = withDangerousMod(config, [
    "android",
    (mod) => {
      const main = path.join(mod.modRequest.platformProjectRoot, "app", "src", "main");
      copy(
        path.join(__dirname, "../widgets/android/KshanWidgetProvider.kt"),
        path.join(main, "java/com/kshan/journal/KshanWidgetProvider.kt"),
      );
      copy(
        path.join(__dirname, "../widgets/android/res/layout/kshan_widget.xml"),
        path.join(main, "res/layout/kshan_widget.xml"),
      );
      copy(
        path.join(__dirname, "../widgets/android/res/xml/kshan_widget_info.xml"),
        path.join(main, "res/xml/kshan_widget_info.xml"),
      );
      return mod;
    },
  ]);

  config = withAndroidManifest(config, (mod) => {
    const app = AndroidConfig.Manifest.getMainApplicationOrThrow(mod.modResults);
    app.receiver = app.receiver ?? [];
    const present = app.receiver.some((item) => item.$?.["android:name"] === PROVIDER);
    if (!present) {
      app.receiver.push({
        $: { "android:name": PROVIDER, "android:exported": "true" },
        "intent-filter": [{
          action: [
            { $: { "android:name": "android.appwidget.action.APPWIDGET_UPDATE" } },
            { $: { "android:name": "com.kshan.journal.NEXT_VERSE" } },
          ],
        }],
        "meta-data": [{ $: { "android:name": "android.appwidget.provider", "android:resource": "@xml/kshan_widget_info" } }],
      });
    }
    return mod;
  });

  return config;
}

module.exports = withKshanWidgets;
