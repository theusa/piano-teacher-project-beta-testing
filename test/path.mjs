import fs from 'fs'; import { createRequire } from 'module'; const require = createRequire(import.meta.url);
const BP = require('/home/claude/deps/node_modules/@spotify/basic-pitch');
import { prepScore, cleanNotes, align } from '/home/claude/app/engine.mjs';
const S = prepScore(JSON.parse(fs.readFileSync('/home/claude/app/score.json')));
const { frames, onsets } = JSON.parse(fs.readFileSync(process.argv[2]));
const raw = BP.noteFramesToTime(BP.outputToNotesPoly(frames, onsets, 0.5, 0.3, 5, true, null, null, true, 11)).map(n=>({on:n.startTimeSeconds,off:n.startTimeSeconds+n.durationSeconds,p:n.pitchMidi,v:n.amplitude})).sort((a,b)=>a.on-b.on);
const {P,path}=align(S,cleanNotes(raw));
const [a,b]=[+process.argv[3],+process.argv[4]];
for(const st of path){const pg=P[st.pg]; if(pg.t<a||pg.t>b)continue; const g=S.groups[st.sg]; console.log(pg.t.toFixed(2), pg.notes.map(n=>n.p+(n.ghost?'g':'')).join(','), '->', st.type, st.sg, 'S', g.t, g.ev.map(e=>e.p).join(','));}
