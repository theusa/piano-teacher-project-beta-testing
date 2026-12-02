import fs from 'fs'; import { measureLevels } from '../src/engine.mjs';
function readWav(f){const b=fs.readFileSync(f);let o=12,data;while(o<b.length){const id=b.toString('ascii',o,o+4),sz=b.readUInt32LE(o+4);if(id==='data'){data=new Float32Array(sz/2);for(let i=0;i<sz/2;i++)data[i]=b.readInt16LE(o+8+2*i)/32768;}o+=8+sz;}return data;}
for (const f of ['pp_take','mf_take']) { const t=JSON.parse(fs.readFileSync(f+'_truth.json')).notes; measureLevels(readWav(f+'.wav'),22050,t);
 const m=a=>{a=[...a].sort((x,y)=>x-y);return a[a.length>>1]}; console.log(f,'truth-onset E',m(t.filter(n=>n.p==76).map(n=>n.db)).toFixed(1),'D#',m(t.filter(n=>n.p==75).map(n=>n.db)).toFixed(1)); }
