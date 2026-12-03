// Analyze synthesized Chopin takes, then feed them to the learning plan and print stages and the next step.
import fs from 'fs';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const BP = require('/home/claude/deps/node_modules/@spotify/basic-pitch');
import { prepScore, analyze, measureLevels, setPiece, shouldStop } from '../src/engine.mjs';
import { newJourney, recordTake, allStates, buildPlan, currentStep, policyFor } from '../src/journey.mjs';
function readWav(f){const b=fs.readFileSync(f);let o=12;let data;while(o<b.length){const id=b.toString('ascii',o,o+4),sz=b.readUInt32LE(o+4);if(id==='data'){data=new Float32Array(sz/2);for(let i=0;i<sz/2;i++)data[i]=b.readInt16LE(o+8+2*i)/32768;}o+=8+sz;}return data;}
const meta = JSON.parse(fs.readFileSync('../public/pieces/chopin-10-3/piece.json'));
setPiece(meta);
const S = prepScore(JSON.parse(fs.readFileSync('../public/pieces/chopin-10-3/score.json')));
const J = newJourney(); J.declared = 'new';
const goalSpw = 4.8;
for (const name of process.argv.slice(2)) {
  const { frames, onsets } = JSON.parse(fs.readFileSync(`ch_${name}_post.json`));
  const raw = BP.noteFramesToTime(BP.outputToNotesPoly(frames, onsets, 0.5, 0.3, 5, true, null, null, true, 11))
    .map(n => ({ on: n.startTimeSeconds, off: n.startTimeSeconds + n.durationSeconds, p: n.pitchMidi, v: n.amplitude })).sort((a,b)=>a.on-b.on);
  measureLevels(readWav(`ch_${name}.wav`), 22050, raw, 0);
  const r = analyze(S, raw, {}, {});
  r.at = Date.now();
  const truth = JSON.parse(fs.readFileSync(`ch_${name}_truth.json`)).truth;
  console.log(`\n=== ${name}: truth ${JSON.stringify(truth)}`);
  console.log('coverage', r.coverage?.fromBar, '-', r.coverage?.toBar, 'matched', r.matchedCount, '/', r.expectedCount, 'tempo ♪ =', Math.round(60 / (r.spw / 8)));
  const ctx = { volCal: false };
  const eff = { level: 'auto', overrides: {}, policyFor: (bar) => policyFor(meta, J, ctx, bar) };
  for (const m of r.mistakes) console.log(' ', m.type.padEnd(16), 'bar', String(m.bar).padStart(2), 'conf', m.conf.toFixed(2), shouldStop(m, eff) ? 'STOP' : '    ', m.text.slice(0, 150));
  recordTake(J, meta, r, goalSpw);
  console.log('stages:', allStates(meta, J, ctx).filter((s) => s.m.takes || s.m.hsR).map((s) => `${s.sec.id}:${s.stage} acc=${s.m.acc.toFixed(2)} hsR=${s.m.hsR.toFixed(2)} flow=${s.m.flow?.toFixed(2)} tempo=${s.m.tempo?.toFixed(2)}`).join(' | '));
  console.log('next step:', currentStep(buildPlan(meta, J, ctx))?.title);
}
