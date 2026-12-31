# Recitation sounds

Kshan mixes a short temple bell and a quiet tanpura drone on the phone, around the cached Sanskrit recitation from `/api/pronounce`. The cached MP3 stays voice-only.

## Source and license

The bell and drone are synthesized in the browser with the Web Audio API (`lib/chantSounds.ts`). No third-party audio files are stored in this repository.

The synthesis code is original to Kshan and is covered by the same license as the rest of this project. There is no CC0 sample to attribute.

## Playback

- The tap handler creates the AudioContext, calls `resume()`, and unlocks an HTML audio element before any fetch.
- The verse itself plays through that HTML audio element. Bell and drone stay on Web Audio when the context is running.
- If Web Audio fails, decoding fails, or the context is not running, the voice still plays through the HTML audio element.
- Where the browser allows it, `navigator.audioSession.type` is set to `playback`.
- A gentle bell rings at the start of each recitation.
- A softer bell rings after the verse.
- A low tanpura drone fades in under the chant and fades out with it.
- Stopping playback, changing verse, or leaving the reader stops the voice, both bells, and the drone together.
- There is no separate switch for the bell or the drone.
