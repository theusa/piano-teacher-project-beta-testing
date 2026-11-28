# Piano coach: Für Elise

Listens to a student play Beethoven's Für Elise through the microphone, follows along in the score,
stops them right after a big mistake, saves small ones for the end, and explains every mistake by its
core cause (a struck-twice note is a repeat, the same wrong note every time a figure returns is a note
learned wrong, a run of notes off by the same interval is a hand out of position, and so on).
Students can chat with Claude about their playing and have phrases looped slower or played correctly.

Live site: GitHub Pages serves the `docs/` folder.

## Run it on your own computer

```
npm install
npm run serve        # builds, then serves docs/ at http://localhost:8765
```

Microphones work on `localhost` and on any `https://` site. They do not work inside Claude's artifact viewer.

## How it works

- `src/live.mjs`: microphone capture (AudioWorklet), a 2 s window re-transcribed every ~100 ms with
  Spotify's Basic Pitch; notes are committed ~0.1–0.2 s after they're played.
- `src/engine.mjs`: aligns notes to the score (Viterbi over score positions with skips, insertions,
  jumps and tempo tracking), classifies mistakes by core cause, scores severity and confidence, and
  decides live stops (`pickLiveStop`: confirmed by a later note and by two consecutive analyses).
- `src/main.mjs`: UI, chat (Claude via the artifact runtime, or the Anthropic API with the owner's key
  stored in the browser), phrase loops, settings, developer view.
- `public/`: page, score (`score.svg`, `score.json`) and the Basic Pitch model weights (`model.js`).
- `score-source/`: how the score data was made from the Mutopia Project's public-domain LilyPond
  edition (Breitkopf & Härtel 1888): LilyPond dumps every note with its bar and source position.

## Developer view

Settings → Developer view (or add `?dev` to the URL) shows how long the model takes per window, how
long after being played notes reach the app, analysis time, and how many seconds after the mistake the
last stop happened. **Save last take** downloads the recording (WAV) and everything the app detected
(JSON). Send both back to Claude when the feedback is wrong.

## Tests

`test/synth.py` renders the score with injected mistakes; `test/transcribe.cjs` + `test/run.mjs` check
the offline analysis; `test/live_sim2.mjs` simulates the live loop and prints how quickly each stop fires.

## Before students use it

The API key in the browser is fine for testing only. Put a small server in front of the Anthropic API
before sharing the site.
