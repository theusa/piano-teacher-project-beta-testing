import fs from 'fs'; import { createRequire } from 'module'; const require = createRequire(import.meta.url);
const BP = require('/home/claude/deps/node_modules/@spotify/basic-pitch');
import { cleanNotes } from '/home/claude/app/engine.mjs';
const { frames, onsets } = JSON.parse(fs.readFileSync(process.argv[2]));
const raw = BP.noteFramesToTime(BP.outputToNotesPoly(frames, onsets, 0.5, 0.3, 5, true, null, null, true, 11)).map(n=>({on:n.startTimeSeconds,off:n.startTimeSeconds+n.durationSeconds,p:n.pitchMidi,v:n.amplitude})).sort((a,b)=>a.on-b.on);
const c=cleanNotes(raw); const tp=JSON.parse(fs.readFileSync(process.argv[3])).notes.sort((a,b)=>a.on-b.on);
const [a,b]=[+process.argv[4],+process.argv[5]];
console.log('TRUTH',tp.filter(n=>n.on>=a&&n.on<b).map(n=>n.on.toFixed(2)+':'+n.p).join(' '));
console.log('CLEAN',c.filter(n=>n.on>=a&&n.on<b).map(n=>n.on.toFixed(2)+':'+n.p+(n.ghost?'g':'')+'('+n.v.toFixed(2)+')').join(' '));
