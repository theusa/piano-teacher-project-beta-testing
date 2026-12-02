import fs from 'fs'; import { createRequire } from 'module'; const require = createRequire(import.meta.url);
const BP = require('../node_modules/@spotify/basic-pitch');
import { estimateTuning, cleanNotes } from '../src/engine.mjs';
function readWav(f){const b=fs.readFileSync(f);let o=12,data;while(o<b.length){const id=b.toString('ascii',o,o+4),sz=b.readUInt32LE(o+4);if(id==='data'){data=new Float32Array(sz/2);for(let i=0;i<sz/2;i++)data[i]=b.readInt16LE(o+8+2*i)/32768;}o+=8+sz;}return data;}
for (const [post, wav, cents] of [['clean_post.json','clean.wav',0],['flat45_post.json','flat45.wav',0],['flat45c_post.json','flat45.wav',-45],['flat70_post.json','flat70.wav',0],['flat70c_post.json','flat70.wav',-70]]) {
  const { frames, onsets, k = 1 } = JSON.parse(fs.readFileSync(post));
  const raw = BP.noteFramesToTime(BP.outputToNotesPoly(frames, onsets, 0.5, 0.3, 5, true, null, null, true, 11)).map(n=>({on:n.startTimeSeconds*k,off:(n.startTimeSeconds+n.durationSeconds)*k,p:n.pitchMidi,v:n.amplitude}));
  console.log(post, 'assumed', cents, 'residual', estimateTuning(readWav(wav), 22050, cleanNotes(raw), cents));
}
