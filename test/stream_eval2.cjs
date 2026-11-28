const fs=require('fs');
const out=JSON.parse(fs.readFileSync('stream_out.json'));
const truth=JSON.parse(fs.readFileSync('mist_truth.json')).notes.filter(n=>n.on>0.5&&n.on<15.5);
for (const L of [0.06,0.1,0.14,0.18,0.25]) for (const conf of [1,2]) {
  const got=[]; const seen=[]; // seen counts per candidate
  const lat=[];
  for (const w of out) { const B=w.T-L;
    for (const n of w.notes) { if (n.on>B || n.on<w.T-1.2) continue;
      if (got.some(m=>m.p===n.p&&Math.abs(m.on-n.on)<0.08)) continue;
      let s=seen.find(m=>m.p===n.p&&Math.abs(m.on-n.on)<0.08); if(!s){s={...n,c:0};seen.push(s);} s.c++;
      if (s.c>=conf){ got.push({...n,at:w.T}); }
    } }
  const g=got.filter(n=>n.on>0.5&&n.on<15.5);
  let hit=0; for(const t of truth){const m=g.find(n=>n.p===t.p&&Math.abs(n.on-t.on)<0.07); if(m){hit++;lat.push(m.at-t.on);}}
  const fp=g.filter(n=>!truth.some(t=>t.p===n.p&&Math.abs(n.on-t.on)<0.07)).length;
  lat.sort((a,b)=>a-b);
  console.log('L',L,'confirm',conf,'recall',(hit/truth.length).toFixed(3),'false+',fp,'of',g.length,'latency med',lat[lat.length>>1].toFixed(2),'p90',lat[Math.floor(lat.length*0.9)].toFixed(2));
}
