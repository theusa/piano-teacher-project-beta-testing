// Decision-latency sim from an offline transcription: each note becomes available 0.15 s after its onset.
import fs from 'fs'; import { createRequire } from 'module'; const require = createRequire(import.meta.url);
const BP = require('../node_modules/@spotify/basic-pitch');
import { prepScore, analyze, shouldStop, pickLiveStop, liveBreakdown } from '../src/engine.mjs';
const S = prepScore(JSON.parse(fs.readFileSync('public/pieces/fur-elise/score.json')));
const [post, level, gapAt] = [process.argv[2], process.argv[3] || 'balanced', +(process.argv[4] || 0)];
const { frames, onsets } = JSON.parse(fs.readFileSync(post));
let all = BP.noteFramesToTime(BP.outputToNotesPoly(frames, onsets, 0.5, 0.3, 5, true, null, null, true, 11)).map(n => ({ on: n.startTimeSeconds, off: n.startTimeSeconds + n.durationSeconds, p: n.pitchMidi, v: n.amplitude })).sort((a, b) => a.on - b.on);
if (gapAt) all = all.map(n => n.on > gapAt ? { ...n, on: n.on + 3, off: n.off + 3 } : n); // a 3 s breakdown
const settings = { level, overrides: {} }, sess = {}, state = { stopped: new Set() };
const end = all[all.length - 1].on + 3;
for (let T = 0.5; T < end; T += 0.1) {
  const notes = all.filter(n => n.on + 0.15 <= T); if (notes.length < 4) continue;
  const lastOn = notes[notes.length - 1].on;
  if (!state.stopped.has('breakdown') && state.last) { const b = liveBreakdown(state.last, T, lastOn, notes.length); if (b) { state.stopped.add('breakdown'); console.log(`STOP at ${T.toFixed(2)}s breakdown bar ${b} (silence since ${lastOn.toFixed(2)}s)`); } }
  if (T - lastOn > 0.25) continue;
  const rec = notes.filter(n => n.on > T - 14);
  const hist = {}; for (const [k, set] of Object.entries(sess)) hist[k] = { n: 0, ubars: [...set] };
  const r = analyze(S, rec, hist, { prevSteps: state.steps || [] }); state.steps = r.steps || state.steps;
  for (const m of r.mistakes) if (m.ctx) (sess[m.ctx] ||= new Set()).add(m.ubar);
  state.last = r;
  const m = pickLiveStop(r, T, lastOn, settings, state);
  if (m) console.log(`STOP at ${T.toFixed(2)}s ${m.type.padEnd(16)} bar ${m.bar}  mistake at ${m.t.toFixed(2)}s  delay ${(T - m.t).toFixed(2)}s`);
}
