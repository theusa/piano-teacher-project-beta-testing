import fs from 'fs';
function readWav(f){const b=fs.readFileSync(f);let o=12,data;while(o<b.length){const id=b.toString('ascii',o,o+4),sz=b.readUInt32LE(o+4);if(id==='data'){data=new Float32Array(sz/2);for(let i=0;i<sz/2;i++)data[i]=b.readInt16LE(o+8+2*i)/32768;}o+=8+sz;}return data;}
const a=readWav('ed_fast.wav'), sr=22050, N=2048; const win=Float32Array.from({length:N},(_,i)=>0.5-0.5*Math.cos(2*Math.PI*i/(N-1)));
const g=(st,f)=>{const w=2*Math.PI*f/sr,c=2*Math.cos(w);let s1=0,s2=0;for(let i=0;i<N;i++){const s0=(a[st+i]||0)*win[i]+c*s1-s2;s2=s1;s1=s0;}return Math.sqrt(Math.max(0,s1*s1+s2*s2-c*s1*s2));};
for (let i=4;i<8;i++){ const on=0.3+i*0.2, p=i%2?75:76, f=440*2**((p-69)/12); const st=Math.round((on+0.02)*sr), pre=Math.round((on-0.005)*sr)-N;
 console.log(p, 'post f0', g(st,f).toFixed(1), '2f0', g(st,2*f).toFixed(1), '3f0', g(st,3*f).toFixed(1), '| pre f0', g(pre,f).toFixed(1), '2f0', g(pre,2*f).toFixed(1)); }
