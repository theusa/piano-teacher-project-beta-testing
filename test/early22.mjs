// The live case: analyse after each new note from the very first notes of bar 22, with and without a chosen start bar
import fs from 'fs'; import { createRequire } from 'module'; const require = createRequire(import.meta.url);
const BP = require('../node_modules/@spotify/basic-pitch');
import { prepScore, analyze, pickLiveStop } from '../src/engine.mjs';
const S = prepScore(JSON.parse(fs.readFileSync('public/pieces/fur-elise/score.json')));
const { frames, onsets } = JSON.parse(fs.readFileSync('test/f22_post.json'));
const all = BP.noteFramesToTime(BP.outputToNotesPoly(frames, onsets, 0.5, 0.3, 5, true, null, null, true, 11)).map(n=>({on:n.startTimeSeconds,off:n.startTimeSeconds+n.durationSeconds,p:n.pitchMidi,v:n.amplitude})).sort((a,b)=>a.on-b.on);
for (const startBar of [null, 22]) {
  const state = { stopped: new Set() }; let steps = []; const found = [];
  for (let k = 4; k <= all.length; k++) {
    const ns = all.slice(0, k);
    const opts = { prevSteps: steps, startBar }; if (startBar) opts.startTimes = S.groups.filter(g => g.bar === startBar).map(g => g.t);
    const r = analyze(S, ns, {}, opts); steps = r.steps || steps;
    for (const m of r.mistakes) if (m.type === 'skipped_repeat') found.push(k);
    const st = pickLiveStop(r, ns[k-1].on + 0.15, ns[k-1].on, { level: 'balanced', overrides: {} }, state);
    if (st) console.log('  STOP', st.type, 'bar', st.bar, 'after', k, 'notes');
  }
  console.log('start bar', startBar, '-> skipped_repeat seen in windows:', found.length ? found.slice(0, 8).join(',') : 'none');
}
