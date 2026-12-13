# Kshan

A phone-first journal. One minute of voice or writing is matched to a verified Bhagavad Gita verse, with a reflection written for that minute, mood trends, and a home-screen line.

Nothing is billed in this prototype. There is no account. The web app keeps entries in `localStorage`. The Expo app keeps them in AsyncStorage.

## Web

```bash
npm install
npm run dev
```

Open it on a phone, or in a narrow browser window. Chrome can transcribe the minute. Any browser can use **Write instead** or one of the four sample days. The **Gita** tab reads all 700 verses.

```bash
npm test
npm run typecheck
npm run build
```

## Reflection

With no API key, the phone writes the reflection from the verse library. It names the situation in its own words. It does not paste the raw minute back.

To let a small model choose the verse and write the note, set one variable on Vercel (Project → Settings → Environment Variables). If several are set, the first match in this order is used:

```bash
OPENAI_API_KEY=...   # gpt-4o-mini
GEMINI_API_KEY=...   # gemini-2.0-flash — free tier at https://aistudio.google.com/apikey
XAI_API_KEY=...      # grok-3-mini
```

`POST /api/reflect` sends the minute, verse ids from the last 30 days, and about twelve fresh guidance neighbours. The model must return one of those ids. Any other id is rejected. A verse shown in that window sinks below the other neighbours, so several similar days do not repeat the same shloka. The card keeps one hero verse, with two alternates underneath. The home-screen widget holds the five or six closest neighbours and rotates through them. Under the verse, the screen says whether the note came from live AI or was written on the phone.

## The 700 verses

`data/corpus.json` holds all 700 shlokas. Sanskrit and the continuous transliteration are the public-domain verse text from the [vedicscriptures corpus](https://vedicscriptures.github.io). Chapter-end colophons are omitted. Chapter 13 uses the 34-verse count of the 700-verse canon, so `13.1` is *idaṃ śarīraṃ* and there is no `13.35`. Every other chapter keeps the standard verse numbers. A household Gita Press copy prints an extra opening question as 13.1, and from there that chapter is one number higher.

Speaker lines and editorial variant notes were removed. In 3.8 the corpus typo `प्रसिद्ध्येद` is corrected to `प्रसिध्येद`. English is an original plain-language rendering.

Each verse is tagged `guidance` or `narrative`. The daily matcher only recommends guidance. Battlefield setup, questions, and the vision’s stage directions stay in the reader. Sanjaya’s closing line, 18.78, is guidance. When a key is set, the model may choose among the verified candidates for that minute. It cannot invent a shloka. With no key, the same library is used on the phone.

To rebuild the file after a fresh download of the Sanskrit:

```bash
python3 scripts/fetch_gita.py
python3 scripts/build_corpus.py
```

## Expo app

The app in `mobile/` uses the same corpus, matcher, reflection builder, and mood-trend logic.

### Expo Go, today

Install [Expo Go](https://expo.dev/go) on the iPhone or Android phone. Then, from this repo:

```bash
cd mobile
npm install
npx expo start
```

Scan the QR code with the iPhone camera or the Android Expo Go app. Both phones need to reach the computer running Expo.

What works in Expo Go:

- The 60-second ring, **Write instead**, and the four sample days.
- Live speech where the phone’s recognizer is available (`expo-speech-recognition`). If it is not, the ring still runs and the minute can be typed.
- The matched guidance verse, the personal reflection, and one-tap mood changes.
- Trends, including **Load 14-day sample**.
- The Gita reader for all 700 verses.
- The in-app iOS and Android widget preview, and share.
- The $1.99 Pro screen in sandbox mode. **Try Pro in the sandbox** flips a local flag. Nothing is charged, and the rest of the app stays open either way.

### Store billing and the real home-screen widgets

Those need a native build. Expo Go does not include this app’s widget extension.

```bash
npm install -g eas-cli
cd mobile
eas login
eas init
eas build --profile development --platform android
eas build --profile development --platform ios
```

`eas.json` has `development`, `preview`, and `production` profiles. Install the development build on the phone, then run `npx expo start` and open the project in that build rather than Expo Go.

The widget bridge:

- iOS writes today’s line to the App Group `group.com.kshan.journal` and asks WidgetKit to reload. The WidgetKit source is `mobile/modules/kshan-widget/ios/widget/KshanWidget.swift`. Prebuild copies it to `ios/KshanWidget/`. Add that folder as a Widget Extension target in Xcode (or keep it as the extension source for the EAS iOS build) with the same App Group.
- Android writes SharedPreferences `kshan_widget`. The config plugin copies `KshanWidgetProvider` into the app and registers it as an AppWidget. After the build, long-press the home screen and add **Kshan**.

RevenueCat, when you are ready:

```bash
# mobile/.env
EXPO_PUBLIC_REVENUECAT_IOS_KEY=appl_...
EXPO_PUBLIC_REVENUECAT_ANDROID_KEY=goog_...
```

Create an entitlement named `pro` and a $1.99 monthly package in RevenueCat. With the keys empty, the app stays in sandbox mode.

An optional reflection server, same contract as the web route:

```bash
EXPO_PUBLIC_REFLECT_URL=https://your-host/api/reflect
```

The phone still writes a full reflection on its own. When this URL is set, the server may choose one verified guidance verse from the candidates and replace the note. It cannot invent a shloka.

Check the native project before a store build:

```bash
cd mobile
npm run typecheck
npm run export:web
```
