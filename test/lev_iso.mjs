import fs from 'fs'; import { measureLevels } from '../src/engine.mjs';
function readWav(f){const b=fs.readFileSync(f);let o=12,data;while(o<b.length){const id=b.toString('ascii',o,o+4),sz=b.readUInt32LE(o+4);if(id==='data'){data=new Float32Array(sz/2);for(let i=0;i<sz/2;i++)data[i]=b.readInt16LE(o+8+2*i)/32768;}o+=8+sz;}return data;}
for (const [f,step] of [['ed_iso.wav',0.6],['ed_fast.wav',0.2]]) { const notes=[...Array(16)].map((_,i)=>({on:0.3+i*step,p:i%2?75:76})); measureLevels(readWav(f),22050,notes);
 const e=notes.filter(n=>n.p===76).map(n=>n.db), d=notes.filter(n=>n.p===75).map(n=>n.db); const m=a=>a.reduce((x,y)=>x+y,0)/a.length; console.log(f,'E',m(e).toFixed(1),'D#',m(d).toFixed(1)); }
