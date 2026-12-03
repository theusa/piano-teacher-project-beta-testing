import fs from 'fs'; import { createRequire } from 'module'; const require = createRequire(import.meta.url);
const BP = require('../node_modules/@spotify/basic-pitch');
import { prepScore, analyze, measureLevels } from '../src/engine.mjs';
function readWav(f){const b=fs.readFileSync(f);let o=12,data;while(o<b.length){const id=b.toString('ascii',o,o+4),sz=b.readUInt32LE(o+4);if(id==='data'){data=new Float32Array(sz/2);for(let i=0;i<sz/2;i++)data[i]=b.readInt16LE(o+8+2*i)/32768;}o+=8+sz;}return data;}
const S = prepScore(JSON.parse(fs.readFileSync('../public/pieces/fur-elise/score.json')));
const med=a=>{a=[...a].sort((x,y)=>x-y);return a[a.length>>1]};
const vol={}; for (const w of ['soft','loud']) { const n=JSON.parse(fs.readFileSync(`cal_${w}.json`)); measureLevels(readWav(`cal_${w}.wav`),22050,n); vol[w]=med(n.map(x=>x.db)); }
console.log('calibration', vol);
for (const [post,wav,marks] of [['mf_take_post.json','mf_take.wav',{}],['pp_take_post.json','pp_take.wav',{}],['pp_take_post.json','pp_take.wav',{5:'f'}]]) {
  const { frames, onsets } = JSON.parse(fs.readFileSync(post));
  const raw = BP.noteFramesToTime(BP.outputToNotesPoly(frames, onsets, 0.5, 0.3, 5, true, null, null, true, 11)).map(n=>({on:n.startTimeSeconds,off:n.startTimeSeconds+n.durationSeconds,p:n.pitchMidi,v:n.amplitude}));
  measureLevels(readWav(wav),22050,raw);
  const r = analyze(S, raw, {}, { vol, marks });
  console.log('==', post, JSON.stringify(marks)); for (const m of r.mistakes.filter(m=>m.cat==='touch')) console.log(' ', m.type, m.text);
  console.log('  sections', r.dyn.sections.map(s=>s.name+' '+s.b0+'-'+s.b1+' cal '+(s.cal??0).toFixed(2)).join(' | '));
}
