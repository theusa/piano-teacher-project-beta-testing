import fs from 'fs'; import { createRequire } from 'module'; const require = createRequire(import.meta.url);
const BP = require('../node_modules/@spotify/basic-pitch');
import { prepScore, analyze, measureLevels } from '../src/engine.mjs';
function readWav(f){const b=fs.readFileSync(f);let o=12,data;while(o<b.length){const id=b.toString('ascii',o,o+4),sz=b.readUInt32LE(o+4);if(id==='data'){data=new Float32Array(sz/2);for(let i=0;i<sz/2;i++)data[i]=b.readInt16LE(o+8+2*i)/32768;}o+=8+sz;}return data;}
const tr = JSON.parse(fs.readFileSync('m2_truth.json')).notes;
const { frames, onsets } = JSON.parse(fs.readFileSync('m2_post.json'));
const raw = BP.noteFramesToTime(BP.outputToNotesPoly(frames, onsets, 0.5, 0.3, 5, true, null, null, true, 11)).map(n=>({on:n.startTimeSeconds,off:n.startTimeSeconds+n.durationSeconds,p:n.pitchMidi,v:n.amplitude})).sort((a,b)=>a.on-b.on);
measureLevels(readWav('m2.wav'),22050,raw);
console.log(raw.filter(n=>n.on>26.5&&n.on<29.6).map(n=>n.on.toFixed(2)+':'+n.p+':'+n.db.toFixed(0)).join(' '));
console.log('---'); console.log(raw.filter(n=>n.on>29.5&&n.on<33).map(n=>n.on.toFixed(2)+':'+n.p+':'+n.db.toFixed(0)).join(' '));
