import fs from 'fs';
import { createRequire } from 'module';
const require = createRequire(import.meta.url);
const BP = require('/home/claude/deps/node_modules/@spotify/basic-pitch');
import { prepScore, analyze, measureLevels } from '../src/engine.mjs';
function readWav(f){const b=fs.readFileSync(f);let o=12;let data;while(o<b.length){const id=b.toString('ascii',o,o+4),sz=b.readUInt32LE(o+4);if(id==='data'){data=new Float32Array(sz/2);for(let i=0;i<sz/2;i++)data[i]=b.readInt16LE(o+8+2*i)/32768;}o+=8+sz;}return data;}
const S = prepScore(JSON.parse(fs.readFileSync('../public/pieces/fur-elise/score.json')));
const { frames, onsets, k = 1 } = JSON.parse(fs.readFileSync(process.argv[2]));
const raw = BP.noteFramesToTime(BP.outputToNotesPoly(frames, onsets, 0.5, 0.3, 5, true, null, null, true, 11))
  .map(n => ({ on: n.startTimeSeconds, off: n.startTimeSeconds + n.durationSeconds, p: n.pitchMidi, v: n.amplitude })).map(n=>({...n,on:n.on*k,off:n.off*k})).sort((a,b)=>a.on-b.on);
const wavf=process.argv[2].replace('c_post.json','_post.json').replace('_post.json','.wav').replace('clean.wav','clean.wav'); if(fs.existsSync(wavf)) measureLevels(readWav(wavf),22050,raw,-1200*Math.log2(k));
const t0=Date.now();
const r = analyze(S, raw);
console.log('notes', raw.length, 'ghosts', 'ms', Date.now()-t0, 'coverage', r.coverage, 'matched', r.matchedCount, '/', r.expectedCount, 'spw', r.spw?.toFixed(2));
if (process.argv[3]) { const tr = JSON.parse(fs.readFileSync(process.argv[3])); const tp = tr.notes.sort((a,b)=>a.on-b.on);
  // transcription accuracy vs truth
  let hit=0; for (const n of tp) if (raw.some(m=>m.p===n.p && Math.abs(m.on-n.on)<0.06)) hit++;
  let fp=0; for (const m of raw) if (!tp.some(n=>n.p===m.p && Math.abs(m.on-n.on)<0.06)) fp++;
  console.log('transcription recall', (hit/tp.length).toFixed(3), 'false pos', fp, 'of', raw.length);
  console.log('truth', JSON.stringify(tr.truth)); }
for (const m of r.mistakes) console.log(m.type.padEnd(18), 'bar', String(m.bar).padStart(3), 'u', String(m.ubar).padStart(3), 't', (m.t??0).toFixed(1).padStart(5), 'sev', m.sev.toFixed(2), 'conf', m.conf.toFixed(2), m.text);
console.log('PRIORITIES', r.priorities.map(p=>p.label+' x'+p.items.length).join(' | '));
