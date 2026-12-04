# Piano coach: Für Elise

Listens to a student play Beethoven's Für Elise through the microphone, follows along in the score,
stops them right after a big mistake, saves small ones for the end, and explains every mistake by its
core cause (a struck-twice note is a repeat, the same wrong note every time a figure returns is a note
learned wrong, a run of notes off by the same interval is a hand out of position, and so on).
Students can chat with Claude about their playing and have phrases looped slower or played correctly.

## Lessons (v0.9)

Tap **Lesson** and the app runs a lesson the way a teacher would. You talk to the teacher out loud (mic
button: it listens between turns and pauses while the teacher talks or the piano is being heard) or type.

- **Opening:** the teacher asks where you are with the piece, your level, what you're aiming for (a
  recital, an exam, just learning it) and how long you have today, and remembers it for next time.
  Returning students get asked about their homework.
- **Hearing you play:** the teacher picks the stop rule for the purpose: no stopping for a performance
  run, big mistakes only for a working run, only breakdowns for a secure piece.
- **Teaching:** the teacher sets a short agenda, demonstrates, and runs drills the app listens to
  (hands separately, slow with a click, four bars at a time, backward chaining, stepping the tempo up),
  or gives exercises the app can't check (rhythm variations, blocking, mental practice) with a Done button.
- **Homework:** repetition that only needs time goes into homework instead of lesson time. Homework and
  the teacher's notes are saved on this device and read at the start of the next lesson.

Claude runs the lesson through tools in `src/main.mjs` (`lessonTools`): each activity starts, the
teacher waits, and the app reports the result back as an `[App: ...]` message. `test/ui_lesson.py`
runs a whole lesson in Chrome against a scripted stand-in for the API.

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
- `src/main.mjs`: UI, lessons, chat (Claude via the artifact runtime, or the Anthropic API with the owner's key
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
