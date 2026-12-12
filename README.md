# Kshan

A mobile-first prototype of a $1.99/month, 60-second voice journal. Each minute is matched to one verified Bhagavad Gita verse, with a situation-specific reflection, mood trends, and an iOS/Android home-screen widget preview.

No account. Entries stay in `localStorage` on the phone.

## Run

```bash
npm install
npm run dev
```

Open the app on a phone, or in a narrow browser window. Chrome supports live speech-to-text. Other browsers can write the minute, or tap one of the four sample days.

```bash
npm test
npm run typecheck
npm run build
```

## Verses

Sanskrit and the continuous transliteration come from the public-domain verse text in the [vedicscriptures corpus](https://vedicscriptures.github.io). Speaker lines and one editorial note were removed. Bhagavad Gita 3.8 uses the standard reading `प्रसिध्येद`, correcting a typo in that corpus. English translations and the reflections are original. The matcher only returns ids from `data/corpus.json`.

Without `OPENAI_API_KEY`, reflections are written on the device from that library. If the key is set, `POST /api/reflect` may rephrase the reflection, but it cannot choose or invent a verse.

## Preview the week

On Trends, **Load 14-day sample** fills a fortnight so the chart, themes, and widget can be seen immediately. **Clear history** removes it.
