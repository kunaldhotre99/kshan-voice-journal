# Kshan

A phone-first journal. One minute of voice or writing is matched to a verified Bhagavad Gita verse, with a reflection written for that minute, mood trends, and a home-screen line.

Kshan Plus is a monthly subscription. Until the Stripe variables below are set, the friends beta stays open and Profile shows that billing is coming soon. After those variables are live, a signed-in person without a trial or Kshan Plus can keep a typed journal on the phone. Voice, verses, reflections, trends, the Gita reader, and encrypted cloud sync wait for the trial. Crisis helplines stay on for everyone.

With Supabase configured, each person signs in with a name and email and the journal is stored in Postgres. Without those variables, the web app keeps entries in `localStorage`. The Expo app keeps them in AsyncStorage.

## Web

```bash
npm install
npm run dev
```

Open it on a phone, or in a narrow browser window. Voice recording uses the microphone, then the server transcribes the minute in memory and discards the audio. Any browser can use **Write instead**. The **Gita** tab reads all 700 verses.

You can speak or write in English, Hindi, Marathi, Kannada, Gujarati, or Tamil. After the first sign-in, Kshan asks for a preferred language. Headings, buttons, and most of the app then use that language in its native script. Bottom tab labels stay the English words Today, Trends, Gita, Widget, and Profile, written in that language's script, such as टुडे and ट्रेंड्स. You can change the language later on the Profile tab. Terms of Use and the Privacy Policy live at `/terms` and `/privacy`. Verse matching uses an English rendering of the moment. The verse card still shows Sanskrit and the plain transliteration. When the preferred language is not English, the verse meaning is shown in that language.

```bash
npm test
npm run typecheck
npm run build
```

## Reflection

With no API key, the phone writes the reflection from the verse library. It names the situation in its own words. It does not paste the raw minute back.

To let a small model choose the verse and write the note, set one variable on Vercel (Project → Settings → Environment Variables). If several are set, the first match in this order is used:

```bash
OPENAI_API_KEY=...   # gpt-6.1-sol, then the neighbours below
GEMINI_API_KEY=...   # gemini-2.0-flash, free tier at https://aistudio.google.com/apikey
XAI_API_KEY=...      # grok-3-mini
```

`OPENAI_MODEL` overrides the reflection model (`gpt-6.2-sol`, `gpt-6.1-terra`, or anything else the account can call). The default is `gpt-6.1-sol`. GPT-6 requests omit a custom temperature and send `max_completion_tokens`, which those models accept. If the account answers that the model is missing or a parameter is unsupported, the server tries `gpt-6.1-terra` and then `gpt-4o-mini` before it gives the minute back to the phone.

When `OPENAI_API_KEY` is set, `POST /api/reflect` ranks the 570 guidance verses with OpenAI `text-embedding-3-large` at 1024 dimensions (`OPENAI_EMBEDDING_MODEL` can name a different embeddings model). The user's minute is embedded the same way and compared with exact cosine similarity. Those scores are not adjusted for recency. A chapter and theme pass keeps the shortlist varied, and the model then chooses one primary verse and two alternates from about twelve candidates. The last few hero verses are passed along as a non-binding note, so a fresh angle is welcome when it fits equally well, and a recently shown verse can still be chosen when it is the best fit. The phone also sends a compact recent history of saved moments. When the current minute returns to the same worry, Kshan keeps the earlier verses off the shortlist and asks for a fresh angle instead of repeating the same shloka and the same advice. If the week moved from a heavy stretch into relief on the same thread, the reflection can recognize that shift. A short follow-up check-in can use recent summaries when they genuinely fit, and stays with today's words when they do not. The model writes a different takeaway and a 3 or 4 sentence note for each of the three. It does not paste the verse translation into the note. The response carries those three notes and a six-verse widget cluster. `retrievalEngine` is `openai-embeddings` or `tfidf`. If the key is missing, or the embeddings call errors or times out, the same route uses the TF-IDF and concept-vector matcher and still asks the model to write.

The card keeps one hero verse, with two alternates underneath. The home-screen widget holds the five or six closest neighbours and rotates through them. Under the verse, a matched minute says “A verse from the Gita, written for this minute.” A minute that never left the phone says “kept on this phone.” Reflections and takeaways are written without em dashes or en dashes. The prompt asks for periods and commas, and a sanitizer rewrites any long dash that still comes back.

Live reflections are capped so a forwarded link cannot spend the API credit. `DAILY_REFLECT_LIMIT` defaults to 20 per IP per 24 hours, counted in memory on each server instance. When that cap is reached, `POST /api/reflect` skips the model and returns `rateLimited: true`. The phone still writes the verse, and a short note under the card says today’s reflections are full.

`POST /api/transcribe` uses the same kind of IP cap. `DAILY_TRANSCRIBE_LIMIT` defaults to 20. The route accepts a compact recording, asks OpenAI for the original transcript, and adds an English matching copy when the speech is not English. Audio is not saved to disk, a database, or logs.

`GET /api/pronounce?verseId=2.47` recites one verified verse. The id must exist in `data/corpus.json`. The route never accepts free text. The server sends that verse's Sanskrit to OpenAI `gpt-4o-mini-tts-2025-12-15` with instructions to recite slowly, reverently, and melodically, pausing at each danda. If that model is unavailable, it tries `gpt-4o-mini-tts`, then `tts-1`. Successful audio is cached at the edge. The phone asks with cache version `v=2`, so a new recitation is generated after this change. On the phone, a synthesized temple bell and a quiet tanpura drone are mixed around that voice-only file. See `docs/sounds.md`. `DAILY_PRONOUNCE_LIMIT` defaults to 60 uncached requests per IP.

Profile has a Theme setting: Light, Dark, or System. System follows the phone. The choice stays on that device. Dark mode keeps the warm cream and saffron palette on a deep brown ground.

`GET /api/translate-verse?verseId=2.47&lang=hi` returns a native-script translation of one verified verse. The id must exist in `data/corpus.json`, and `lang` must be `hi`, `mr`, `kn`, `gu`, or `ta`. The model translates only from the verified English meaning in the corpus. Successful translations are cached at the edge. `DAILY_TRANSLATE_LIMIT` defaults to 60 uncached requests per IP.

To bake the vectors into the deploy so a cold start does not wait on the embeddings API:

```bash
OPENAI_API_KEY=sk-... npm run build:embeddings
```

That writes quantized `data/guidance-embeddings.json`. Commit it when you want the file in the repo. Until then the server embeds the library once and keeps the vectors in memory for later requests.

## Anonymous analytics

The web app can send product events to PostHog. Nothing is sent until a key is set. The minute, the transcript, and the reflection are never included in an event. Autocapture and session recording stay off. After sign-in, PostHog receives the account id, name, and email so you can see who is using Kshan. Signing out calls `posthog.reset()`.

On Vercel: Project → Settings → Environment Variables. Add the project API key from PostHog (Project Settings → Project API key), then redeploy so the client can see it:

```bash
NEXT_PUBLIC_POSTHOG_KEY=phc_...
```

The host defaults to `https://us.i.posthog.com`. Set `NEXT_PUBLIC_POSTHOG_HOST` only if the project uses another PostHog host.

Each phone keeps an anonymous id in `localStorage` until someone signs in. PostHog uses that id for returning visitors. After sign-in it uses the account id, with the person's name and email. People can leave a note from the **Send feedback** card on the Profile tab. That one optional line is the only free text analytics will accept.

## Accounts

Friends sign in with Google, or with a name and email, when Supabase is configured. Their minutes, verse, reflection, mood, and 7-day and 30-day trends then follow them across browsers and devices. With the variables unset, entries stay in `localStorage`, so local development, tests, and CI keep working.

1. Create a project at https://supabase.com.
2. Open the SQL Editor, paste the whole of `supabase/schema.sql`, and run it.
3. In Authentication, set the Site URL to your Vercel address so a confirmation link can return to Kshan.
4. For an instant friends beta, you can turn off email confirmation: Authentication, then Providers, then Email, then disable Confirm email. Leave it on if you want each person to open a link before the first sign-in. Kshan explains either path.
5. For **Continue with Google**, open Authentication, then Providers, then Google, and enable it. Add the web client id and secret from Google Cloud. Allow the site origin in the redirect URLs, the same Site URL from step 3. Kshan sends Google back to that origin. Either a hash session or a `?code=` return opens Today, and the greeting uses the Google name.
6. On Vercel, add these variables and redeploy:

```bash
NEXT_PUBLIC_SUPABASE_URL=https://YOUR_PROJECT.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=YOUR_ANON_KEY
```

Newer Supabase dashboards call the anon key a publishable key. You can set `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` instead of `NEXT_PUBLIC_SUPABASE_ANON_KEY`.

Each person can only read and write their own rows. The SQL enables row level security and adds select, insert, update, and delete policies where `auth.uid()` must match `user_id`. Deleting the auth user removes their journal. Signing out clears the journal cached on that phone, so the next person starts clean. A signed-in person can delete one moment or several from the Journal list. Those rows are removed for that account. Extra emotions stay on the existing row: `mood` remains the primary feeling, and any added feelings travel with the widget cluster JSON so an older table does not need a new column.

Cloud journal reads and writes go through `GET`, `POST`, and `DELETE /api/journal`. The route checks the signed-in Supabase access token and then talks to Postgres with that same user JWT, so the existing row level security policies still apply. Set `JOURNAL_ENCRYPTION_KEY` on Vercel to a 32-byte key, either 64 hex characters or base64. Sensitive text is then stored as `enc:v1:...` ciphertext, so the Table Editor cannot read the minute, the matching copy, the reflection, or the takeaway. Older plaintext rows still open. If the key is unset, local development keeps working and rows stay readable. Google sign-in does not ask for an extra passphrase. Voice audio is deleted after transcription, and journal text is never sent to analytics.

## Kshan Plus

The web app uses Stripe Checkout in test mode. A card is collected up front. The trial lasts 7 days, then renews as Kshan Plus unless the person cancels. India pays ₹99 a month. Every other country pays US$1.99. The server chooses the price from the Vercel `x-vercel-ip-country` header. Price ids stay in environment variables.

Until `STRIPE_SECRET_KEY`, both price ids, and `SUPABASE_SERVICE_ROLE_KEY` are set, billing stays off. Existing beta users keep the full journal, and the paywall says coming soon. After billing is live, anyone without an active trial or subscription moves to the free typed journal. Moments already in the cloud can still be read. New free moments stay on the phone.

1. In the Supabase SQL Editor, run `supabase/subscriptions.sql` (also included at the end of `supabase/schema.sql`).
2. In Stripe test mode, create a product named Kshan Plus with two monthly prices: USD 1.99 and INR 99.
3. Add a webhook endpoint at `https://YOUR_DOMAIN/api/stripe/webhook` for `checkout.session.completed`, `customer.subscription.created`, `customer.subscription.updated`, `customer.subscription.deleted`, `customer.subscription.trial_will_end`, and `invoice.payment_failed`. Set the webhook endpoint API version to `2025-02-24.acacia`, which matches the pinned `stripe` SDK `17.7.0`. The handler also accepts newer payloads that put `current_period_end` on subscription items and the subscription id on `invoice.parent.subscription_details.subscription`.
4. Turn on the Customer Portal, including cancel anytime.
5. Turn on Stripe emails for trials that are about to end.
6. On Vercel, add:

```bash
STRIPE_SECRET_KEY=sk_test_...
STRIPE_WEBHOOK_SECRET=whsec_...
STRIPE_PRICE_USD_MONTHLY=price_...
STRIPE_PRICE_INR_MONTHLY=price_...
SUPABASE_SERVICE_ROLE_KEY=...
# Optional in the browser. Checkout itself is hosted by Stripe.
NEXT_PUBLIC_STRIPE_PUBLISHABLE_KEY=pk_test_...
```

Paid routes check the signed-in user on the server: `/api/reflect`, `/api/transcribe`, `/api/pronounce`, `/api/translate-verse`, and cloud journal writes. Free users never call those routes from the phone. After a free moment is saved, the card says a verse matched and offers Kshan Plus, without showing the verse or calling a paid model.

## The 700 verses

`data/corpus.json` holds all 700 shlokas. The Sanskrit is the public-domain verse text from the [vedicscriptures corpus](https://vedicscriptures.github.io), and the transliteration is a plain English spelling (no diacritics) generated from its IAST by `scripts/simple_translit.py`. Chapter-end colophons are omitted. Chapter 13 uses the 34-verse count of the 700-verse canon, so `13.1` is *idaṃ śarīraṃ* and there is no `13.35`. Every other chapter keeps the standard verse numbers. A household Gita Press copy prints an extra opening question as 13.1, and from there that chapter is one number higher.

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

- The 60-second ring and **Write instead**.
- Live speech where the phone’s recognizer is available (`expo-speech-recognition`). If it is not, the ring still runs and the minute can be typed.
- The matched guidance verse, the personal reflection, and one-tap mood changes.
- Trends for the minutes kept on the phone.
- The Gita reader for all 700 verses.
- The in-app iOS and Android widget preview, and share.
- The Profile tab, with the $1.99 Pro offer. With store keys empty, **Go Pro** flips a local flag. Nothing is charged, and the rest of the app stays open either way.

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
