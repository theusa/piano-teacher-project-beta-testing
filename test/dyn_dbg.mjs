import fs from 'fs'; import { createRequire } from 'module'; const require = createRequire(import.meta.url);
const BP = require('../node_modules/@spotify/basic-pitch');
import { prepScore, analyze, measureLevels } from '../src/engine.mjs';
function readWav(f){const b=fs.readFileSync(f);let o=12,data;while(o<b.length){const id=b.toString('ascii',o,o+4),sz=b.readUInt32LE(o+4);if(id==='data'){data=new Float32Array(sz/2);for(let i=0;i<sz/2;i++)data[i]=b.readInt16LE(o+8+2*i)/32768;}o+=8+sz;}return data;}
const S = prepScore(JSON.parse(fs.readFileSync('../public/pieces/fur-elise/score.json')));
for (const f of ['clean','pp_take','mf_take']) {
  const { frames, onsets } = JSON.parse(fs.readFileSync(f+'_post.json'));
  const raw = BP.noteFramesToTime(BP.outputToNotesPoly(frames, onsets, 0.5, 0.3, 5, true, null, null, true, 11)).map(n=>({on:n.startTimeSeconds,off:n.startTimeSeconds+n.durationSeconds,p:n.pitchMidi,v:n.amplitude})).sort((a,b)=>a.on-b.on);
  measureLevels(readWav(f+'.wav'),22050,raw);
  const e=raw.filter(n=>n.p===76).map(n=>n.db), d=raw.filter(n=>n.p===75).map(n=>n.db);
  const med=a=>{a=[...a].sort((x,y)=>x-y);return a[a.length>>1]};
  console.log(f,'E5 n',e.length,'med',med(e).toFixed(1),'D#5 n',d.length,'med',med(d).toFixed(1), 'sd', (Math.sqrt(e.reduce((s,x)=>s+(x-med(e))**2,0)/e.length)).toFixed(1));
}
