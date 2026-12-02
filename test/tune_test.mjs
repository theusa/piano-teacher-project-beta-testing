import fs from 'fs';
import { measureHeldNote } from '../src/engine.mjs';
function readWav(f){const b=fs.readFileSync(f);let o=12,data;while(o<b.length){const id=b.toString('ascii',o,o+4),sz=b.readUInt32LE(o+4);if(id==='data'){data=new Float32Array(sz/2);for(let i=0;i<sz/2;i++)data[i]=b.readInt16LE(o+8+2*i)/32768;}o+=8+sz;}return data;}
for (const c of [-45,-70,30]) console.log('held A4 detuned', c, '-> measured', measureHeldNote(readWav(`a4_${c}.wav`), 22050));
