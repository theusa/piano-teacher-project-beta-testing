const fs=require('fs');
const out=JSON.parse(fs.readFileSync('stream_out.json'));
const truth=JSON.parse(fs.readFileSync('mist_truth.json')).notes.filter(n=>n.on>0.5&&n.on<15.5);
for (const L of [0.06,0.1,0.14,0.18,0.25,0.35]) {
  // commit notes with onset in (prevBoundary, T-L]
  let boundary=0; const got=[];
  for (const w of out) { const B=w.T-L; for (const n of w.notes) if (n.on>boundary && n.on<=B) got.push(n); boundary=B; }
  const g=got.filter(n=>n.on>0.5&&n.on<15.5);
  let hit=0; for(const t of truth) if(g.some(n=>n.p===t.p&&Math.abs(n.on-t.on)<0.07)) hit++;
  let fp=g.filter(n=>!truth.some(t=>t.p===n.p&&Math.abs(n.on-t.on)<0.07)).length;
  console.log('lookahead',L,'recall',(hit/truth.length).toFixed(3),'false+',fp,'of',g.length);
}
