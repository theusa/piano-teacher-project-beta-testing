import fs from 'fs'; import { createRequire } from 'module'; const require = createRequire(import.meta.url);
const BP = require('../node_modules/@spotify/basic-pitch');
const { frames, onsets, k = 1 } = JSON.parse(fs.readFileSync(process.argv[2]));
const raw = BP.noteFramesToTime(BP.outputToNotesPoly(frames, onsets, 0.5, 0.3, 5, true, null, null, true, 11)).map(n=>({on:n.startTimeSeconds*k,off:(n.startTimeSeconds+n.durationSeconds)*k,p:n.pitchMidi,v:n.amplitude})).sort((a,b)=>a.on-b.on);
const p=+process.argv[3], a=+process.argv[4], b=+process.argv[5];
console.log(raw.filter(n=>n.p===p&&n.on>a&&n.on<b).map(n=>`on ${n.on.toFixed(3)} off ${n.off.toFixed(3)} v ${n.v.toFixed(2)}`).join('\n'));
const t=JSON.parse(fs.readFileSync(process.argv[6])).notes.filter(n=>n.p===p&&n.on>a&&n.on<b).map(n=>n.on.toFixed(3)); console.log('truth',t.join(' '));
