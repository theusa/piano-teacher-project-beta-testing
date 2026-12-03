// Simulate the live loop with instant inference (fast device) using precomputed sliding windows,
// to measure how long after a mistake the app decides to stop.
import fs from 'fs';
import { prepScore, analyze, shouldStop } from '../src/engine.mjs';
const S = prepScore(JSON.parse(fs.readFileSync('public/pieces/fur-elise/score.json')));
const wins = JSON.parse(fs.readFileSync('test/stream_out.json'));
const level = process.argv[2] || 'balanced';
const settings = { level, overrides: {} };
const notes = []; const sess = {}; const stopped = new Set(); let prevT = null;
for (const w of wins) {
  const T = w.T, recent = Math.min(1.85, Math.max(1.2, T - (prevT ?? T) + 0.4)); prevT = T;
  let fresh = 0;
  for (const n of w.notes) { if (n.on > T - 0.06 || n.on < T - recent || n.on < 0) continue; if (notes.some(m => m.p === n.p && Math.abs(m.on - n.on) < 0.08)) continue; notes.push({ ...n, off: n.on + 0.2 }); fresh++; }
  if (!fresh) continue;
  notes.sort((a, b) => a.on - b.on);
  const rec = notes.filter(n => n.on > T - 14); if (rec.length < 4) continue;
  const hist = {}; for (const [k, set] of Object.entries(sess)) hist[k] = { n: 0, ubars: [...set] };
  const r = analyze(S, rec, hist);
  for (const m of r.mistakes) if (m.ctx) (sess[m.ctx] ||= new Set()).add(m.ubar);
  const lastOn = rec[rec.length - 1].on;
  for (const m of r.mistakes) {
    if (m.t == null || m.t < T - 4 || m.t >= lastOn - 0.03 || stopped.has(m.type + ':' + m.ubar) || !shouldStop(m, settings)) continue;
    stopped.add(m.type + ':' + m.ubar);
    console.log(`STOP at audio ${T.toFixed(2)}s  ${m.type.padEnd(16)} bar ${m.bar}  mistake at ${m.t.toFixed(2)}s  delay ${(T - m.t).toFixed(2)}s  | ${m.text.slice(0, 70)}`);
  }
}
