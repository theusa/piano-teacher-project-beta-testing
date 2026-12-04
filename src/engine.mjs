// Piano feedback engine: align transcribed notes to the score, then explain mistakes by core cause.
// Pure functions; used by the browser app and the Node test harness.

// Dynamic markings in force: the edition's, overridden by the player's own (bar -> mark).
export function dynamicMarks(S, user = {}) {
  const byBar = {};
  for (const [t, mark] of S.score.dynamics || []) { const g = S.groups.find((g) => g.t >= t - 1e-6); if (g) byBar[g.bar] = { mark, user: false }; }
  for (const [bar, mark] of Object.entries(user || {})) { if (mark) byBar[+bar] = { mark, user: true }; else delete byBar[+bar]; }
  const bars = Object.keys(byBar).map(Number).sort((a, b) => a - b);
  return bars.map((bar, i) => {
    const sec = SECTIONS.find((s) => bar >= s.from && bar <= s.to);
    const next = bars[i + 1] ?? 1e9;
    return { from: bar, to: Math.min(next - 1, sec ? sec.to : next - 1), mark: byBar[bar].mark, user: byBar[bar].user };
  });
}

// Sections of the piece being played (printed bar numbers). Für Elise's by default; the app
// replaces them with the loaded piece's own (setPiece).
export let SECTIONS = [
  { name: 'A theme', from: 1, to: 22 }, { name: 'B section (F major)', from: 23, to: 37 }, { name: 'A theme (return)', from: 38, to: 58 },
  { name: 'C section (over low A)', from: 59, to: 76 }, { name: 'Transition', from: 77, to: 81 }, { name: 'A theme (final)', from: 82, to: 103 },
];
// piece-specific knowledge: key signature, which piece-specific checks apply, wording
export let PIECE = { id: 'fur-elise', title: 'Für Elise', keySig: [], checks: { edRipple: true, contrast: { quiet: 'A', loud: 'C', loudFrom: 59 } },
  flatText: 'Für Elise needs contrast. Keep the opening theme quiet and give the louder passages real weight.' };
export function setPiece(meta) {
  PIECE = { keySig: [], checks: {}, ...meta };
  SECTIONS = (meta.sections || []).map((s) => ({ id: s.id, name: s.name, from: s.from, to: s.to }));
}

export const CATS = {
  pitch: 'Wrong notes',
  missing: 'Missing & extra notes',
  repeat: 'Repeats & restarts',
  flow: 'Continuity',
  rhythm: 'Rhythm & tempo',
  touch: 'Dynamics & touch',
};

// base severity (0-1), category, whether it can trigger a stop at all
export const TYPES = {
  breakdown:        { sev: .95, cat: 'flow',    label: 'Stopped' },
  stop_and_go:      { sev: .75, cat: 'flow',    label: 'Stopping and starting' },
  going_back:       { sev: .70, cat: 'repeat',  label: 'Going back to fix mistakes' },
  unsteady_tempo:   { sev: .45, cat: 'rhythm',  label: 'Unsteady tempo' },
  lost_place:       { sev: .90, cat: 'flow',    label: 'Lost your place' },
  misread:          { sev: .85, cat: 'pitch',   label: 'Learned a wrong note' },
  position_shift:   { sev: .80, cat: 'pitch',   label: 'Hand shifted out of position' },
  hand_dropout:     { sev: .70, cat: 'missing', label: 'Hand dropped out' },
  missed_accidental:{ sev: .60, cat: 'pitch',   label: 'Missed accidental' },
  carried_accidental:{sev: .60, cat: 'pitch',   label: 'Carried a sharp too far' },
  missed_key_sig:   { sev: .65, cat: 'pitch',   label: 'Forgot the key signature' },
  restart:          { sev: .55, cat: 'repeat',  label: 'Went back and restarted' },
  wrong_note:       { sev: .50, cat: 'pitch',   label: 'Wrong note' },
  rhythm:           { sev: .50, cat: 'rhythm',  label: 'Rhythm figure off' },
  hesitation:       { sev: .45, cat: 'flow',    label: 'Hesitation' },
  repeated_fragment:{ sev: .40, cat: 'repeat',  label: 'Repeated a fragment' },
  octave:           { sev: .35, cat: 'pitch',   label: 'Wrong octave' },
  missed_note:      { sev: .35, cat: 'missing', label: 'Skipped note' },
  added_note:       { sev: .35, cat: 'missing', label: 'Extra note' },
  rushed:           { sev: .35, cat: 'rhythm',  label: 'Rushed' },
  dragged:          { sev: .35, cat: 'rhythm',  label: 'Dragged' },
  stutter:          { sev: .30, cat: 'repeat',  label: 'Struck a note twice' },
  dropped_chord_tone:{sev: .30, cat: 'missing', label: 'Dropped a chord note' },
  hands_apart:      { sev: .30, cat: 'rhythm',  label: 'Hands not together' },
  self_corrected:   { sev: .20, cat: 'repeat',  label: 'Caught and fixed a wrong note' },
  uneven:           { sev: .25, cat: 'rhythm',  label: 'Uneven sixteenths' },
  voicing:          { sev: .25, cat: 'touch',   label: 'Melody buried' },
  smudge:           { sev: .20, cat: 'touch',   label: 'Caught a neighboring key' },
  accent:           { sev: .20, cat: 'touch',   label: 'Bumped note' },
  dynamics:         { sev: .30, cat: 'touch',   label: 'Dynamic marking missed' },
  flat_dynamics:    { sev: .30, cat: 'touch',   label: 'All one volume' },
  section_contrast: { sev: .30, cat: 'touch',   label: 'No contrast between sections' },
  uneven_volume:    { sev: .25, cat: 'touch',   label: 'Uneven E–D♯ figure' },
  heavy_ending:     { sev: .25, cat: 'touch',   label: 'Heavy phrase endings' },
  skipped_repeat:   { sev: .70, cat: 'repeat',  label: 'Skipped the repeat' },
};

const NAMES = ['C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯', 'G', 'G♯', 'A', 'B♭', 'B'];
export const noteName = (p) => NAMES[((p % 12) + 12) % 12] + (Math.floor(p / 12) - 1);
const pc = (p) => ((p % 12) + 12) % 12;
const BLACK = new Set([1, 3, 6, 8, 10]);
const hand = (h) => (h === 0 ? 'right hand' : 'left hand');

// ---------- score preparation ----------
export function prepScore(score) {
  const ev = score.events.map((e, i) => ({ i, t: e[0], p: e[1], d: e[2], h: e[3], bar: e[4], k: e[5], grace: !!e[6], ubar: e[7], role: e[8] ?? null }));
  const groups = [];
  for (const e of ev) {
    const g = groups[groups.length - 1];
    if (g && Math.abs(g.t - e.t) < 1e-6) { g.ev.push(e); } else groups.push({ t: e.t, ev: [e] });
  }
  groups.forEach((g, gi) => { g.gi = gi; g.bar = g.ev[0].bar; g.ubar = g.ev[0].ubar; g.ev.forEach((e) => (e.gi = gi)); });
  // per-hand sequences, for context keys
  for (const h of [0, 1]) {
    const seq = ev.filter((e) => e.h === h);
    seq.forEach((e, j) => {
      e.prevSame = seq[j - 1] || null; e.nextSame = seq[j + 1] || null;
      e.ctx = [seq[j - 2]?.p, seq[j - 1]?.p, e.p, seq[j + 1]?.p, seq[j + 2]?.p].join(',');
    });
  }
  // accidentals per display bar: pitches with black keys appearing in the bar (A minor has none)
  // written repeats: where the playthrough jumps back in printed bar numbers
  const ubars = [...new Set(ev.map((e) => e.ubar))].sort((a, b) => a - b);
  const dbar = {};
  for (const u of ubars) { const c = {}; for (const e of ev) if (e.ubar === u) c[e.bar] = (c[e.bar] || 0) + 1; dbar[u] = +Object.entries(c).sort((a, b) => b[1] - a[1])[0][0]; }
  const repeats = [];
  for (let i = 1; i < ubars.length; i++) {
    const r = ubars[i], prev = ubars[i - 1];
    if (dbar[r] >= dbar[prev]) continue;
    const after = ubars.find((u) => u > r && dbar[u] > dbar[prev]);
    let p1 = prev; while (dbar[p1 - 1] != null && dbar[p1 - 1] < dbar[p1] && dbar[p1 - 1] >= dbar[r]) p1--;
    repeats.push({ p1: [p1, prev], p2: [r, after - 1], after, fromBar: dbar[r], toBar: dbar[prev], afterBar: dbar[after] });
  }
  const ubarStart = {};
  for (const [b, t] of Object.entries(score.ubarStart)) ubarStart[b] = t;
  return { score, ev, groups, ubarStart, barLen: score.barLen, repeats, dbar };
}

// ---------- transcription cleanup ----------
export function cleanNotes(raw) {
  // raw: [{on, off, p, v}] sorted by onset. Mark likely overtone ghosts and resonance re-detections.
  let notes = raw.filter((n) => n.p >= 21 && n.p <= 108).map((n) => ({ ...n, ghost: false })).sort((a, b) => a.on - b.on);
  // 0) a short, weaker blip that ends exactly where a stronger note of the same pitch begins is the
  //    transcriber firing early on the same key, not a second strike
  {
    const drop = new Set();
    for (let i = 0; i < notes.length; i++) {
      const n = notes[i];
      for (let j = i + 1; j < notes.length && notes[j].on < n.off + 0.03; j++) {
        const m = notes[j];
        if (m.p === n.p && Math.abs(m.on - n.off) < 0.02 && n.off - n.on < 0.15 && n.v < m.v) drop.add(n);
      }
    }
    notes = notes.filter((n) => !drop.has(n));
  }
  // 1) a sustained note split in two by the transcriber: same pitch restarting the instant the last one ended, no louder
  const lastBy = {};
  const kept = [];
  for (const n of notes) {
    const prev = lastBy[n.p];
    if (prev && Math.abs(n.on - prev.off) < 0.04 && n.on - prev.on > 0.12 && n.on - prev.on < 0.6 && n.v <= prev.v * 0.95) { prev.off = Math.max(prev.off, n.off); continue; }
    // picking up exactly where the last one stopped, no louder: the transcriber split one sustained note
    if (prev && Math.abs(n.on - prev.off) < 0.012 && n.on - prev.on > 0.05 && n.on - prev.on < 0.6 && n.v <= prev.v * 1.05) { prev.off = Math.max(prev.off, n.off); continue; }
    if (prev && n.on < prev.off) prev.off = n.on;
    kept.push(n); lastBy[n.p] = n;
  }
  notes = kept.map((n, i) => ({ ...n, id: i }));
  // 2) quiet detections relative to this recording are unreliable
  const vs = notes.map((n) => n.v).sort((a, b) => a - b);
  const medV = vs[Math.floor(vs.length / 2)] || 0.5;
  for (const n of notes) if (n.v < medV * 0.68) n.ghost = true;
  // 3) overtones and undertones of a note sounding at the same moment
  for (const n of notes) {
    for (const m of notes) {
      if (m === n || Math.abs(m.on - n.on) > 0.07) continue;
      const d = Math.abs(n.p - m.p);
      if ((d === 12 || d === 19 || d === 24 || d === 28) && m.v >= n.v * 0.9) n.ghost = true;
    }
  }
  notes.medV = medV;
  return notes;
}

function groupPerf(notes, tol = 0.045) {
  const gs = [];
  for (const n of notes) {
    const g = gs[gs.length - 1];
    if (g && n.on - g.t0 < tol) g.notes.push(n); else gs.push({ t0: n.on, notes: [n] });
  }
  gs.forEach((g) => { g.t = g.notes.reduce((s, n) => s + n.on, 0) / g.notes.length; });
  return gs;
}

// ---------- alignment (Viterbi over score positions, with skips, insertions and jumps) ----------
const C = { ins: 1.0, del: 1.0, sub: 1.25, split: 0.35, back: 1.4, jump: 6, start: 1.5, ghost: 0.15, maxSkip: 6 };

function matchCost(pg, sg) {
  const sp = sg.ev.map((e) => e.p);
  const used = new Array(sp.length).fill(false);
  let extra = 0, ghostExtra = 0;
  for (const n of pg.notes) {
    const j = sp.findIndex((p, k) => !used[k] && p === n.p);
    if (j >= 0) used[j] = true; else if (n.ghost) ghostExtra++; else extra++;
  }
  const miss = used.filter((u) => !u).length;
  const s = Math.min(extra, miss);
  return s * C.sub + (extra - s) * C.ins + (miss - s) * C.del + ghostExtra * C.ghost;
}
function stayCost(pg, sg) {
  const set = new Set(sg.ev.map((e) => e.p));
  let c = 0;
  for (const n of pg.notes) c += n.ghost ? C.ghost : set.has(n.p) ? C.split : C.ins;
  return c;
}

export function align(S, notes, opts = {}) {
  const G = S.groups, NS = G.length;
  const P = groupPerf(notes.filter((n) => !(n.ghost && n.v < 0.3)));
  if (!P.length) return { P, path: [] };
  const skipC = G.map((g) => g.ev.length * C.del * (g.ev.every((e) => e.grace) ? 0.3 : 1));
  const cum = [0]; for (let i = 0; i < NS; i++) cum.push(cum[i] + skipC[i]);
  const INF = 1e18;
  const UG = G.slice(0, -1).map((g, i) => ({ ev: [...g.ev, ...G[i + 1].ev] }));
  let D = new Float64Array(NS).fill(INF);
  // per-state timing memory of the best path into it
  let LT = new Float64Array(NS), LS = new Float64Array(NS), SPW = new Float64Array(NS).fill(S.score.nominalWholeSec), NM = new Int32Array(NS), LB = new Float64Array(NS).fill(-99);
  const back = [];
  const tcost = (ds, dp, spw, n) => {
    if (ds <= 0) return 0;
    const exp = ds * spw;
    const r = Math.abs(Math.log((dp + 0.04) / (exp + 0.04)));
    const w = n < 3 ? 0.3 : 1.0;
    return w * Math.min(r, 1.3);
  };
  {
    const bp = new Int32Array(NS).fill(-1), bt = new Int8Array(NS).fill(3);
    // where the player is expected to start: a chosen bar, or where the last live analysis left off
    const near = opts.startTimes?.length ? (i) => opts.startTimes.some((t) => Math.abs(G[i].t - t) <= S.barLen * 1.5) : null;
    for (let i = 0; i < NS; i++) { D[i] = C.start + (near ? (near(i) ? 0 : (opts.priorCost ?? 3)) : Math.min(cum[i] * 0.02, 3)) + matchCost(P[0], G[i]); LT[i] = P[0].t; LS[i] = G[i].t; NM[i] = 1; }
    back.push([bp, bt]);
  }
  for (let g = 1; g < P.length; g++) {
    const N = new Float64Array(NS).fill(INF);
    const nLT = new Float64Array(NS), nLS = new Float64Array(NS), nSPW = new Float64Array(NS), nNM = new Int32Array(NS), nLB = new Float64Array(NS);
    const bp = new Int32Array(NS), bt = new Int8Array(NS);
    let best = INF, bestJ = 0;
    for (let j = 0; j < NS; j++) if (D[j] < best) { best = D[j]; bestJ = j; }
    const mc = new Float64Array(NS), mu = new Float64Array(NS).fill(INF);
    for (let i = 0; i < NS; i++) mc[i] = matchCost(P[g], G[i]);
    if (P[g].notes.length >= 2) for (let i = 0; i + 1 < NS; i++) if (mc[i] > 0.5 && mc[i + 1] > 0.5) mu[i + 1] = matchCost(P[g], UG[i]) + 0.4;
    const tg = P[g].t;
    // only real notes (not faint detections) can move the player backwards or far away in the score
    const real = P[g].notes.some((n) => !n.ghost);
    for (let j = 0; j < NS; j++) {
      const d = D[j]; if (d >= INF) continue;
      const dp = tg - LT[j];
      // stay (insertion / split chord / restrike): cheap only when close in time to the last matched onset
      const st = d + stayCost(P[g], G[j]) + (dp > 0.25 ? 1.3 : 0);
      if (st < N[j]) { N[j] = st; bp[j] = j; bt[j] = 0; nLT[j] = LT[j]; nLS[j] = LS[j]; nSPW[j] = SPW[j]; nNM[j] = NM[j]; nLB[j] = LB[j]; }
      // played a short stretch again (an extra time through a figure): go back up to a bar, cheaply
      // (going back again right after a jump is not cheap: chains of short hops must not fake a restart)
      const backC = C.back + (tg - LB[j] < 1.2 ? 4 : 0);
      if (real) for (let i = j - 1; i >= 0 && G[j].t - G[i].t <= S.barLen * 1.05; i--) {
        const v = d + backC + mc[i];
        if (v < N[i]) { N[i] = v; bp[i] = j; bt[i] = 5; nLT[i] = tg; nLS[i] = G[i].t; nSPW[i] = SPW[j]; nNM[i] = NM[j] + 1; nLB[i] = tg; }
      }
      // one played chord covering two consecutive score onsets (e.g. a short note landing early)
      if (j + 2 < NS && mu[j + 2] < INF) {
        const i = j + 2, ds = G[j + 1].t - LS[j];
        const v = d + mu[i] + tcost(ds, dp, SPW[j], NM[j]);
        if (v < N[i]) { N[i] = v; bp[i] = j; bt[i] = 4; nLT[i] = tg; nLS[i] = G[i].t; nSPW[i] = SPW[j]; nNM[i] = NM[j] + 1; nLB[i] = LB[j]; }
      }
      for (let i = j + 1; i <= Math.min(NS - 1, j + 1 + C.maxSkip); i++) {
        const ds = G[i].t - LS[j];
        const v = d + (cum[i] - cum[j + 1]) + mc[i] + tcost(ds, dp, SPW[j], NM[j]);
        if (v < N[i]) {
          N[i] = v; bp[i] = j; bt[i] = 1; nLT[i] = tg; nLS[i] = G[i].t; nNM[i] = NM[j] + 1; nLB[i] = LB[j];
          let est = ds > 0 ? dp / ds : SPW[j];
          est = Math.max(SPW[j] * 0.6, Math.min(SPW[j] * 1.6, est));
          // a long gap is a pause, not a tempo change
          if (dp > ds * SPW[j] * 1.6) est = SPW[j];
          const a = NM[j] < 4 ? 0.5 : 0.2;
          nSPW[i] = SPW[j] * (1 - a) + est * a;
        }
      }
    }
    const bt0 = G[bestJ].t;
    if (real) for (let i = 0; i < NS; i++) {
      const dt = (G[i].t - bt0) / S.barLen;
      const jc = C.jump + 0.08 * Math.min(Math.abs(dt), 40);
      const v = best + jc + mc[i];
      if (v < N[i]) { N[i] = v; bp[i] = bestJ; bt[i] = 2; nLT[i] = tg; nLS[i] = G[i].t; nSPW[i] = SPW[bestJ]; nNM[i] = 1; nLB[i] = tg; }
    }
    back.push([bp, bt]); D = N; LT = nLT; LS = nLS; SPW = nSPW; NM = nNM; LB = nLB;
  }
  let end = 0; for (let i = 1; i < NS; i++) if (D[i] < D[end]) end = i;
  const path = new Array(P.length);
  let s = end;
  for (let g = P.length - 1; g >= 0; g--) {
    const [bp, bt] = back[g];
    path[g] = { pg: g, sg: s, type: ['stay', 'adv', 'jump', 'start', 'merge', 'back'][bt[s]], from: bp[s] };
    s = bp[s];
  }
  return { P, path, cost: D[end] };
}

// ---------- note-level pairing ----------
function pairNotes(S, P, path) {
  const G = S.groups;
  const st = G.map(() => null); // per score group: {matched: Map(evIndex->note)}
  const extras = [], subs = [], jumps = [], skipped = [];
  const matched = new Map(); // ev.i -> perf note
  const restrikes = [];
  let prevS = -1, prevT = null;
  for (const step of path) {
    const pg = P[step.pg], sg = step.type === 'merge' ? { ev: [...G[step.sg - 1].ev, ...G[step.sg].ev] } : G[step.sg];
    if (step.type === 'merge') st[step.sg - 1] = { got: new Map() };
    if (step.type === 'jump' || step.type === 'start' || step.type === 'back') {
      if (step.type !== 'start') jumps.push({ from: prevS, to: step.sg, t: pg.t, gap: prevT == null ? 0 : pg.t - prevT, local: step.type === 'back' });
    } else if (step.type === 'adv') {
      for (let k = step.from + 1; k < step.sg; k++) skipped.push(k);
    }
    if (step.type === 'stay') {
      // notes in a stay step: late chord tones, restrikes, or extras
      const rec = st[step.sg] || (st[step.sg] = { got: new Map() });
      for (const n of pg.notes) {
        if (n.ghost) continue;
        const e = sg.ev.find((e) => e.p === n.p && !rec.got.has(e.i));
        const subbed = sg.ev.find((e) => e.p === n.p && rec.got.has(e.i) && rec.got.get(e.i).p !== e.p);
        if (e) { rec.got.set(e.i, n); matched.set(e.i, n); }
        else if (subbed) { // corrected a wrong note
          const wrong = rec.got.get(subbed.i);
          rec.got.set(subbed.i, n); matched.set(subbed.i, n);
          const si = subs.findIndex((s) => s.e === subbed); if (si >= 0) subs.splice(si, 1);
          extras.push({ n: wrong, near: subbed, corrected: true, g: step.sg });
        } else if (sg.ev.some((e) => e.p === n.p)) restrikes.push({ n, e: sg.ev.find((e) => e.p === n.p), g: step.sg });
        else extras.push({ n, near: sg.ev[0], g: step.sg, stay: true });
      }
    } else {
      const rec = (st[step.sg] = { got: new Map() });
      const free = [...pg.notes];
      for (const e of sg.ev) {
        const j = free.findIndex((n) => n.p === e.p);
        if (j >= 0) { rec.got.set(e.i, free[j]); matched.set(e.i, free[j]); free.splice(j, 1); }
      }
      const missE = sg.ev.filter((e) => !rec.got.has(e.i));
      const fr = free.filter((n) => !n.ghost);
      // pair substitutions by nearest pitch
      while (missE.length && fr.length) {
        let bi = 0, bj = 0, bd = 1e9;
        missE.forEach((e, i) => fr.forEach((n, j) => { const d = Math.abs(e.p - n.p); if (d < bd) { bd = d; bi = i; bj = j; } }));
        if (bd > 14) break;
        const e = missE.splice(bi, 1)[0], n = fr.splice(bj, 1)[0];
        rec.got.set(e.i, n); matched.set(e.i, n); subs.push({ e, n, g: step.sg });
      }
      for (const n of fr) extras.push({ n, near: sg.ev[0], g: step.sg });
      for (const n of free) if (n.ghost && n.v > 0.2 && sg.ev.some((e) => e.p !== n.p && Math.abs(e.p - n.p) <= 2) && !sg.ev.some((e) => e.p === n.p)) extras.push({ n, near: sg.ev[0], g: step.sg, quiet: true });
    }
    prevS = step.sg; prevT = pg.t;
  }
  // how much the playing after each jump actually agrees with where it jumped to
  for (const j of jumps) {
    const k = path.findIndex((st) => P[st.pg].t === j.t);
    let support = 0;
    for (let q = k; q >= 0 && q < path.length && q < k + 4; q++) {
      if (q > k && (path[q].type === 'jump' || path[q].type === 'back')) break;
      const set = new Set(G[path[q].sg].ev.map((e) => e.p));
      support += P[path[q].pg].notes.filter((n) => !n.ghost && set.has(n.p)).length;
    }
    j.support = support;
  }
  // missing: score events in visited range not matched (skipped groups + partially matched groups)
  const visited = new Set(path.map((s) => s.sg));
  for (const s of path) if (s.type === 'merge') visited.add(s.sg - 1);
  const missing = [];
  for (const gi of new Set([...visited, ...skipped])) for (const e of G[gi].ev) if (!matched.has(e.i)) missing.push(e);
  missing.sort((a, b) => a.t - b.t);
  return { matched, subs, extras, restrikes, missing, jumps, skipped };
}

// ---------- tempo ----------
function tempoModel(S, matched, path, P) {
  // anchor points: per score group, mean onset of matched notes
  const pts = [];
  const seen = new Set();
  for (const step of path) {
    if (step.type === 'stay') continue;
    const g = S.groups[step.sg];
    const gp = new Set(g.ev.map((e) => e.p));
    const ons = P[step.pg].notes.filter((n) => gp.has(n.p)).map((n) => n.on);
    if (!ons.length || g.ev.every((e) => e.grace)) continue;
    pts.push({ ts: g.t, tp: ons.reduce((a, b) => a + b, 0) / ons.length, g, jump: step.type === 'jump' || step.type === 'start' || step.type === 'back', pg: step.pg });
  }
  // split into continuous runs
  const runs = []; let cur = [];
  for (const p of pts) {
    const last = cur[cur.length - 1];
    if (p.jump || (last && (p.ts <= last.ts || p.ts - last.ts > 1.2))) { if (cur.length) runs.push(cur); cur = []; }
    cur.push(p);
  }
  if (cur.length) runs.push(cur);
  // local seconds-per-whole: median of slopes within ±0.4 whole notes
  for (const r of runs) {
    const slopes = [];
    for (let i = 1; i < r.length; i++) { const ds = r[i].ts - r[i - 1].ts; if (ds > 0) slopes.push({ t: r[i].ts, s: (r[i].tp - r[i - 1].tp) / ds, ds }); }
    for (const p of r) {
      const w = slopes.filter((s) => Math.abs(s.t - p.ts) < 0.4).map((s) => s.s).sort((a, b) => a - b);
      p.spw = w.length ? w[Math.floor(w.length / 2)] : null;
    }
  }
  const all = runs.flat().map((p) => p.spw).filter((x) => x > 0).sort((a, b) => a - b);
  const spw = all.length ? all[Math.floor(all.length / 2)] : S.score.nominalWholeSec;
  return { runs, spw };
}

// ---------- classification ----------
let MID = 0;
function mk(type, o) {
  const T = TYPES[type];
  return { id: ++MID, type, cat: T.cat, label: T.label, sev: Math.min(1, o.sev ?? T.sev), conf: o.conf ?? 0.8, bar: o.bar, ubar: o.ubar, t: o.t, keys: o.keys || [], played: o.played || [], text: o.text, hand: o.hand, recurring: o.recurring || 0, ctx: o.ctx, span: o.span };
}

export function analyze(S, rawNotes, history = {}, opts = {}) {
  MID = 0;
  const notes = cleanNotes(rawNotes);
  const { P, path } = align(S, notes, opts);
  const out = { mistakes: [], notesPlayed: notes.length, P, path };
  if (!path.length) { out.coverage = null; return out; }
  const pr = pairNotes(S, P, path);
  const medV = notes.medV || 0.5;
  const strong = (n) => n.v >= medV * 0.85;
  const tm = tempoModel(S, pr.matched, path, P);
  out.spw = tm.spw;
  const M = out.mistakes;
  const G = S.groups;
  const visitedBars = new Set(path.filter((s) => s.type !== 'stay').map((s) => G[s.sg].bar));
  const firstG = G[path[0].sg], lastG = G[path[path.length - 1].sg];
  out.coverage = { fromBar: firstG.bar, toBar: lastG.bar, fromU: firstG.ubar, toU: lastG.ubar, bars: visitedBars.size, startT: P[0].t, endT: P[P.length - 1].t };

  // --- jumps: restart / lost place / skipped repeat
  // consecutive short back-jumps to the same spot = the same figure played several extra times
  const reps = [];
  for (const j of pr.jumps) {
    if (j.from < 0) continue;
    if (j.support < 3) { j.done = true; continue; } // a stray note is not a jump
    const a = G[j.from], b = G[j.to];
    // in tempo (no pause before going back) = an extra time through a figure; a pause = a restart
    const ioi = Math.max(0.12, (G[Math.min(G.length - 1, j.from + 1)].t - a.t) * (S.score.nominalWholeSec));
    if (b.t < a.t && (a.t - b.t) <= S.barLen * 1.05 && j.gap < Math.max(0.45, ioi * 2.2)) {
      const last = reps[reps.length - 1];
      if (last && last.to === j.to && last.from === j.from && j.t - last.t1 < 2.5) { last.n++; last.t1 = j.t; }
      else reps.push({ ...j, n: 1, t1: j.t });
      j.done = true;
    }
  }
  for (const r of reps) {
    const a = G[r.from], b = G[r.to];
    let fig = G.slice(r.to, r.from + 1).map((g) => g.ev.filter((e) => e.h === 0)[0] || g.ev[0]).map((e) => noteName(e.p).replace(/\d+$/, ''));
    let n = r.n;
    // E–D♯–E–D♯ played once extra is E–D♯ played twice extra
    for (let per = 1; per < fig.length; per++) {
      if (fig.length % per === 0 && fig.every((x, i) => x === fig[i % per])) { n *= fig.length / per; fig = fig.slice(0, per); break; }
    }
    // name a back-and-forth figure from the note it starts on in the score (E–D♯, not D♯–E)
    if (fig.length === 2) { const first = G.find((g) => g.ubar === b.ubar && g.ev.some((e) => noteName(e.p).replace(/\d+$/, '') === fig[0] || noteName(e.p).replace(/\d+$/, '') === fig[1])); const f0 = first && noteName((first.ev.find((e) => e.h === 0) || first.ev[0]).p).replace(/\d+$/, ''); if (f0 === fig[1]) fig = [fig[1], fig[0]]; }
    const figTxt = fig.length <= 6 ? fig.join('–') : fig.slice(0, 5).join('–') + '…';
    const times = n === 1 ? 'one extra time' : `${n} extra times`;
    M.push(mk('repeated_fragment', { bar: b.bar, ubar: b.ubar, t: r.t, sev: TYPES.repeated_fragment.sev + (n > 1 ? 0.1 : 0), conf: 0.8, keys: G.slice(r.to, r.from + 1).flatMap((g) => g.ev.map((e) => e.k)),
      text: `Bar ${b.bar}: you played the ${figTxt} figure ${times}. The notes were right; there were just too many of them. Count how many times the figure goes around before you move on.` }));
  }
  for (const j of pr.jumps) {
    if (j.from < 0 || j.done) continue;
    const a = G[j.from], b = G[j.to];
    if (b.t < a.t) {
      const back = (a.t - b.t) / S.barLen;
      const same = M.filter((m) => m.type === 'restart' && m.bar === b.bar).length;
      M.push(mk('restart', { bar: b.bar, ubar: b.ubar, t: j.t, sev: TYPES.restart.sev + (same ? 0.2 : 0), recurring: same,
        text: back < 3 ? `You went back to bar ${b.bar} and played it again from there.` : `You restarted from bar ${b.bar} after reaching bar ${a.bar}.`, keys: b.ev.map((e) => e.k) }));
    } else {
      const fwdBars = (b.t - a.t) / S.barLen;
      if (b.bar <= a.bar + 1 && fwdBars > 4) { /* a skipped repeat: reported by the repeat check below */ }
      else if (fwdBars > 1.5) M.push(mk('lost_place', { bar: b.bar, ubar: b.ubar, t: j.t, text: `You jumped from bar ${a.bar} to bar ${b.bar}, skipping ${Math.round(fwdBars)} bars.`, keys: b.ev.map((e) => e.k) }));
    }
  }

  // --- written repeats: went on without playing the section a second time
  if (opts.repeats !== false) {
    // live analysis sees only the last few seconds: include what was played earlier in the take
    const steps = [...(opts.prevSteps || []).filter((x) => x.t < (P[0]?.t ?? 0)),
      ...path.filter((st) => st.type !== 'stay').map((st) => ({ u: G[st.sg].ubar, bar: G[st.sg].bar, t: P[st.pg].t }))];
    out.steps = steps;
    for (const R of S.repeats) {
      const firstAfter = steps.find((x) => x.u >= R.after);
      if (!firstAfter) continue;
      const before = steps.filter((x) => x.t < firstAfter.t && x.u < R.after);
      if (!before.length) continue; // started after the repeat
      // count a pass only from notes of its own bars (an upbeat printed in another bar doesn't count)
      const own = (x) => x.bar === S.dbar[x.u];
      // a pass counts only if the player really went through the section: notes from 3+ of its bars
      // (a couple of notes that merely sound like the first ending don't count)
      const barsIn = (lo, hi, notIn) => new Set(before.filter((x) => own(x) && x.u >= lo && x.u <= hi && !(notIn && x.u >= notIn[0] && x.u <= notIn[1])).map((x) => x.bar)).size;
      const inP1 = barsIn(R.p1[0], R.p1[1], R.p2) >= 3;
      const inP2 = barsIn(R.p2[0], R.p2[1]) >= 3;
      if (!inP1 && !inP2) continue;
      // and they must arrive in the next section from the end of this one (not from a stray match)
      const lastBefore = before[before.length - 1];
      if (!lastBefore || lastBefore.bar < R.toBar - 1) continue;
      if (opts.startBar && opts.startBar >= R.afterBar) continue; // the player said they start after this repeat
      if (inP1 && inP2) continue; // played it twice
      const startBar = before[0].bar;
      if (startBar > R.toBar) continue;
      M.push(mk('skipped_repeat', { bar: R.afterBar, ubar: firstAfter.u, t: firstAfter.t, conf: 0.8,
        keys: G.filter((g) => g.ubar === R.p2[1]).flatMap((g) => g.ev.map((e) => e.k)),
        text: `You went on to bar ${R.afterBar} without taking the repeat. The score repeats bars ${R.fromBar}–${R.toBar}: at the repeat sign, go back to bar ${R.fromBar}, play the section again with the second ending, then go on.` }));
    }
  }

  // --- substitutions: octave, accidentals, position shifts, misreads, slips
  const subs = pr.subs.sort((a, b) => a.e.t - b.e.t);
  const usedInShift = new Set();
  for (const h of [0, 1]) {
    const hs = subs.filter((s) => s.e.h === h);
    let run = [];
    const flush = () => {
      if (run.length >= 3) {
        const d = run[0].n.p - run[0].e.p;
        M.push(mk('position_shift', { bar: run[0].e.bar, ubar: run[0].e.ubar, t: run[0].n.on, hand: h, keys: run.map((s) => s.e.k), played: run.map((s) => s.n.p),
          text: `Your ${hand(h)} played ${run.length} notes in a row ${Math.abs(d)} semitone${Math.abs(d) > 1 ? 's' : ''} ${d > 0 ? 'too high' : 'too low'} starting in bar ${run[0].e.bar}: the hand moved out of position, the notes themselves weren't misread.` }));
        run.forEach((s) => usedInShift.add(s));
      }
      run = [];
    };
    for (const s of hs) {
      const last = run[run.length - 1];
      const d = s.n.p - s.e.p;
      if (last && last.e.nextSame === s.e && last.n.p - last.e.p === d && Math.abs(d) <= 7 && Math.abs(d) !== 12) run.push(s);
      else { flush(); run = [s]; }
    }
    flush();
  }
  // recurrence of the same substitution in the same musical context
  const ctxCount = {};
  for (const s of subs) { const k = s.e.ctx + '>' + s.n.p; ctxCount[k] = (ctxCount[k] || 0) + 1; }
  const misreadDone = new Set();
  for (const s of subs) {
    if (usedInShift.has(s)) continue;
    const { e, n } = s, d = n.p - e.p, ck = e.ctx + '>' + n.p;
    const base = { bar: e.bar, ubar: e.ubar, t: n.on, hand: e.h, keys: [e.k], played: [n.p], ctx: ck };
    const lowConf = n.v < 0.3 ? 0.55 : 0.85;
    const h = history[ck];
    const here = new Set(subs.filter((x) => x.e.ctx + '>' + x.n.p === ck).map((x) => x.e.ubar));
    const times = ctxCount[ck] + (typeof h === 'number' ? h : h ? (h.n || 0) + (h.ubars || []).filter((u) => !here.has(u)).length : 0);
    if (Math.abs(d) === 12 || Math.abs(d) === 24) {
      M.push(mk('octave', { ...base, conf: lowConf * 0.85, text: `Bar ${e.bar}: right note (${NAMES[pc(e.p)]}) in the wrong octave, ${d > 0 ? 'too high' : 'too low'}.` }));
      continue;
    }
    if (times >= 2) {
      if (misreadDone.has(ck)) { continue; }
      misreadDone.add(ck);
      const occ = subs.filter((x) => x.e.ctx + '>' + x.n.p === ck);
      const where = occ.map((x) => x.e.bar);
      const last = occ[occ.length - 1];
      M.push(mk('misread', { ...base, bar: last.e.bar, ubar: last.e.ubar, t: last.n.on, conf: Math.min(0.95, lowConf + 0.05), recurring: times,
        keys: subs.filter((x) => x.e.ctx + '>' + x.n.p === ck).map((x) => x.e.k),
        text: `You play ${noteName(n.p)} instead of ${noteName(e.p)} every time this figure comes around (bar${where.length > 1 ? "s" : ""} ${[...new Set(where)].sort((a, b) => a - b).join(", ")}${times > ctxCount[ck] ? ', and earlier' : ''}). That's a note learned wrong, not a slip.` +
          (S.ev.some((x) => x.ubar === e.ubar && x.t < e.t && x.p === n.p) ? ` The ${noteName(n.p).replace(/\d+$/, '')} earlier in the bar doesn't carry over: this one is ${noteName(e.p).replace(/\d+$/, '')}.` : '') }));
      continue;
    }
    const KS = PIECE.keySig || [];
    if (Math.abs(d) === 1 && KS.includes(pc(e.p)) && !BLACK.has(pc(n.p)) && !S.ev.some((x) => x.ubar === e.ubar && x.t < e.t && pc(x.p) === pc(n.p))) {
      M.push(mk('missed_key_sig', { ...base, conf: lowConf, text: `Bar ${e.bar}: ${noteName(n.p)} instead of ${noteName(e.p)}. ${NAMES[pc(e.p)]} is in the key signature${PIECE.keyName ? ` (${PIECE.keyName})` : ''}, so every ${NAMES[pc(n.p)]} is sharp unless the score says otherwise.` }));
      continue;
    }
    if (Math.abs(d) === 1 && KS.includes(pc(n.p)) && !BLACK.has(pc(e.p))) {
      M.push(mk('missed_accidental', { ...base, conf: lowConf, text: `Bar ${e.bar}: the score has a natural here, ${noteName(e.p)}; you played the key signature's ${noteName(n.p)}.` }));
      continue;
    }
    if (Math.abs(d) <= 2 && BLACK.has(pc(e.p)) && !BLACK.has(pc(n.p)) && Math.abs(d) === 1) {
      M.push(mk('missed_accidental', { ...base, conf: lowConf, text: `Bar ${e.bar}: the score has ${noteName(e.p)}; you played ${noteName(n.p)}. The accidental was missed.` }));
      continue;
    }
    if (Math.abs(d) === 1 && BLACK.has(pc(n.p)) && !BLACK.has(pc(e.p))) {
      // was the sharp version played earlier in the same bar?
      const earlier = S.ev.some((x) => x.bar === e.bar && x.ubar === e.ubar && x.t < e.t && x.p === n.p);
      if (earlier) {
        M.push(mk('carried_accidental', { ...base, conf: lowConf, text: `Bar ${e.bar}: you played ${noteName(n.p)} where the score goes back to ${noteName(e.p)}. The sharp from earlier in the bar doesn't carry here.` }));
        continue;
      }
    }
    // dissonance with what's sounding
    const conc = S.groups[e.gi].ev.filter((x) => x !== e).map((x) => x.p);
    const clash = conc.some((p) => [1, 2, 6, 10, 11].includes(Math.abs(pc(p - n.p))));
    M.push(mk('wrong_note', { ...base, conf: lowConf, sev: TYPES.wrong_note.sev + (clash ? 0.1 : 0),
      text: `Bar ${e.bar}, ${hand(e.h)}: ${noteName(n.p)} instead of ${noteName(e.p)}.` }));
  }

  // --- extras: self-corrections, smudges, repeated fragments, stutters, added notes
  const extras = pr.extras.sort((a, b) => a.n.on - b.n.on);
  const handled = new Set();
  for (const x of extras) {
    if (x.corrected) {
      handled.add(x);
      M.push(mk('self_corrected', { bar: x.near.bar, ubar: x.near.ubar, t: x.n.on, keys: [x.near.k], played: [x.n.p], conf: 0.75,
        text: `Bar ${x.near.bar}: you hit ${noteName(x.n.p)}, then fixed it to ${noteName(x.near.p)}. Good catch, but it shows the spot isn't secure yet.` }));
    }
  }
  // repeated fragment: run of extras whose pitches replay just-played score notes
  for (let i = 0; i < extras.length; i++) {
    if (handled.has(extras[i]) || extras[i].quiet) continue;
    const run = [extras[i]];
    for (let j = i + 1; j < extras.length && extras[j].n.on - run[run.length - 1].n.on < 0.6 && !handled.has(extras[j]); j++) run.push(extras[j]);
    if (run.length < 2) continue;
    const g = S.groups[run[0].g];
    const recent = S.ev.filter((e) => e.t <= g.t + 1e-6 && e.t > g.t - S.barLen * 1.5).map((e) => e.p);
    const hits = run.filter((x) => recent.includes(x.n.p)).length;
    if (hits >= Math.max(2, run.length * 0.75)) {
      run.forEach((x) => handled.add(x));
      M.push(mk('repeated_fragment', { bar: g.bar, ubar: g.ubar, t: run[0].n.on, played: run.map((x) => x.n.p), conf: 0.75,
        text: `Bar ${g.bar}: you replayed ${run.length} notes you'd just played (${run.map((x) => noteName(x.n.p)).join(' ')}) before moving on.` }));
    }
  }
  for (const x of extras) {
    if (handled.has(x)) continue;
    const g = S.groups[x.g];
    if (x.quiet) {
      const nb = g.ev.find((e) => Math.abs(e.p - x.n.p) <= 2);
      M.push(mk('smudge', { bar: g.bar, ubar: g.ubar, t: x.n.on, played: [x.n.p], keys: g.ev.map((e) => e.k), conf: 0.5,
        text: `Bar ${g.bar}: it sounds like a finger brushed ${noteName(x.n.p)} next to ${noteName(nb.p)}. Aim for the center of the key.` }));
      continue;
    }
    const sounding = g.ev.map((e) => e.p);
    const neighbor = sounding.find((p) => Math.abs(p - x.n.p) <= 2 && Math.abs(p - x.n.p) > 0);
    const matchedOn = g.ev.map((e) => pr.matched.get(e.i)).filter(Boolean);
    const simult = matchedOn.some((m) => Math.abs(m.on - x.n.on) < 0.06);
    if (neighbor !== undefined && simult) {
      M.push(mk('smudge', { bar: g.bar, ubar: g.ubar, t: x.n.on, played: [x.n.p], keys: g.ev.map((e) => e.k), conf: x.n.v < 0.25 ? 0.5 : 0.65,
        text: `Bar ${g.bar}: a finger caught ${noteName(x.n.p)} next to ${noteName(neighbor)}. Aim for the center of the key.` }));
      continue;
    }
    // stutter = same pitch as a just-played score note
    const prevMatch = [...g.ev, ...(S.groups[x.g - 1]?.ev || [])].find((e) => e.p === x.n.p);
    if (prevMatch) {
      M.push(mk('stutter', { bar: g.bar, ubar: g.ubar, t: x.n.on, played: [x.n.p], keys: [prevMatch.k], conf: strong(x.n) ? 0.7 : 0.45,
        text: `Bar ${g.bar}: ${noteName(x.n.p)} was struck twice. That's a repeated note, not a wrong one.` }));
      continue;
    }
    const harmonic = notes.some((m) => m !== x.n && Math.abs(m.on - x.n.on) < 0.08 && [12, 19, 24].includes(x.n.p - m.p));
    M.push(mk('added_note', { bar: g.bar, ubar: g.ubar, t: x.n.on, played: [x.n.p], conf: harmonic ? 0.35 : (strong(x.n) ? 0.7 : 0.45),
      text: `Bar ${g.bar}: an extra ${noteName(x.n.p)} that isn't in the score.` }));
  }
  for (const r of pr.restrikes) {
    const g = S.groups[r.g];
    M.push(mk('stutter', { bar: g.bar, ubar: g.ubar, t: r.n.on, played: [r.n.p], keys: [r.e.k], conf: strong(r.n) ? 0.65 : 0.45,
      text: `Bar ${g.bar}: ${noteName(r.n.p)} was struck twice. That's a repeated note, not a wrong one.` }));
  }

  // --- missing notes: hand dropouts, chord tones, single notes
  const miss = pr.missing.filter((e) => !e.grace);
  const usedMiss = new Set();
  for (const h of [0, 1]) {
    const hm = miss.filter((e) => e.h === h);
    let run = [];
    const flush = () => {
      if (run.length >= 5) {
        run.forEach((e) => usedMiss.add(e));
        M.push(mk('hand_dropout', { bar: run[0].bar, ubar: run[0].ubar, keys: run.map((e) => e.k), hand: h, conf: 0.7,
          t: tAt(run[0]), text: `Your ${hand(h)} dropped out from bar ${run[0].bar} to bar ${run[run.length - 1].bar} (${run.length} notes missing).` }));
      }
      run = [];
    };
    for (const e of hm) { const l = run[run.length - 1]; if (l && l.nextSame === e) run.push(e); else { flush(); run = [e]; } }
    flush();
  }
  function tAt(e) { // estimate performance time of a score event
    const r = tm.runs.flat(); let best = null;
    for (const p of r) if (!best || Math.abs(p.ts - e.t) < Math.abs(best.ts - e.t)) best = p;
    return best ? best.tp + (e.t - best.ts) * tm.spw : 0;
  }
  const skippedBig = new Set();
  for (const e of miss) {
    if (usedMiss.has(e)) continue;
    const g = S.groups[e.gi];
    const chord = g.ev.filter((x) => x.h === e.h).length > 1;
    const othersPlayed = g.ev.some((x) => x !== e && pr.matched.has(x.i));
    if (chord && othersPlayed) {
      M.push(mk('dropped_chord_tone', { bar: e.bar, ubar: e.ubar, t: tAt(e), keys: [e.k], hand: e.h, conf: 0.55, text: `Bar ${e.bar}: ${noteName(e.p)} was missing from the chord.` }));
    } else {
      M.push(mk('missed_note', { bar: e.bar, ubar: e.ubar, t: tAt(e), keys: [e.k], hand: e.h, conf: e.h === 1 ? 0.5 : 0.58, text: `Bar ${e.bar}, ${hand(e.h)}: ${noteName(e.p)} was left out.` }));
    }
  }

  // --- timing: hesitations, breakdowns, rushing/dragging, uneven runs, rhythm figures, hands together
  const allPts = [], pauses = [];
  for (const r of tm.runs) {
    for (let i = 2; i < r.length; i++) {
      const a = r[i - 1], b = r[i];
      // expected gap at the player's typical tempo (a local estimate would absorb the pause itself)
      const exp = (b.ts - a.ts) * Math.min(a.spw || tm.spw, tm.spw * 1.15);
      const act = b.tp - a.tp;
      if (act > exp * 1.7 && act - exp > 0.2 && act - exp <= 2.5) pauses.push({ bar: b.g.bar, ubar: b.g.ubar, t: a.tp + exp, gap: act - exp, keys: b.g.ev.map((e) => e.k) });
      if (act - exp > 2.5 && b.g.bar < S.groups[S.groups.length - 1].bar) {
        M.push(mk('breakdown', { bar: b.g.bar, ubar: b.g.ubar, t: a.tp + 0.3, keys: b.g.ev.map((e) => e.k), conf: 0.85, text: `You stopped for ${act.toFixed(1)} seconds before bar ${b.g.bar}.` }));
      } else if (act - exp > Math.max(0.35, exp * 1.0)) {
        M.push(mk('hesitation', { bar: b.g.bar, ubar: b.g.ubar, t: a.tp + exp, keys: b.g.ev.map((e) => e.k), conf: 0.75, sev: TYPES.hesitation.sev + Math.min(0.15, (act - exp) / 8),
          text: `You paused about ${(act - exp).toFixed(1)}s before ${noteName(b.g.ev[0].p)} in bar ${b.g.bar}. Hesitations like this usually mark the spot that isn't secure yet.` }));
      }
    }
    allPts.push(...r);
  }
  // stop-and-go: several pauses close together is a habit, not one hard spot
  {
    pauses.sort((a, b) => a.t - b.t);
    let i = 0;
    while (i < pauses.length) {
      let j = i; while (j + 1 < pauses.length && pauses[j + 1].ubar - pauses[i].ubar <= 6) j++;
      if (j - i + 1 >= 3) {
        const c = pauses.slice(i, j + 1);
        const bars = [...new Set(c.map((x) => x.bar))];
        M.push(mk('stop_and_go', { bar: c[0].bar, ubar: c[0].ubar, t: c[2].t, conf: 0.75, span: [c[0].ubar, c[c.length - 1].ubar], keys: c.flatMap((x) => x.keys), sev: TYPES.stop_and_go.sev + (c.length >= 5 ? 0.1 : 0),
          text: `You're stopping and starting: ${c.length} pauses between bar ${c[0].bar} and bar ${c[c.length - 1].bar} (at bar${bars.length > 1 ? 's' : ''} ${bars.slice(0, 6).join(', ')}). The tempo is faster than your hands know the notes yet. Slow down until you can keep a steady beat through these bars, even if a note goes wrong.` }));
        // the individual hesitations are now part of this
        for (let k = M.length - 2; k >= 0; k--) if (M[k].type === 'hesitation' && M[k].ubar >= c[0].ubar && M[k].ubar <= c[c.length - 1].ubar) M.splice(k, 1);
        i = j + 1;
      } else i++;
    }
  }
  // rushing / dragging per display bar (within runs)
  const barRate = {};
  for (const r of tm.runs) for (const p of r) if (p.spw) (barRate[p.g.ubar] ||= { bar: p.g.bar, v: [], t: p.tp }).v.push(p.spw);
  const ub = Object.keys(barRate).map(Number).sort((a, b) => a - b);
  let stretch = [];
  const lastU = S.groups[S.groups.length - 1].ubar;
  const flushStretch = () => {
    if (stretch.length >= 2) {
      const fast = stretch[0].r < 1;
      const pct = Math.round(Math.abs(1 - stretch.reduce((s, x) => s + x.r, 0) / stretch.length) * 100);
      const b0 = barRate[stretch[0].u].bar, b1 = barRate[stretch[stretch.length - 1].u].bar;
      M.push(mk(fast ? 'rushed' : 'dragged', { bar: b0, ubar: stretch[0].u, t: barRate[stretch[0].u].t, conf: 0.7,
        text: `Bars ${b0}–${b1} were about ${pct}% ${fast ? 'faster' : 'slower'} than your tempo for the rest of the piece.` }));
    }
    stretch = [];
  };
  for (const u of ub) {
    const v = barRate[u].v.sort((a, b) => a - b); const med = v[Math.floor(v.length / 2)];
    const r = med / tm.spw;
    if (u >= lastU - 1) { flushStretch(); continue; }
    if (Math.abs(Math.log(r)) > Math.log(1.2) && (!stretch.length || (stretch[0].r < 1) === (r < 1)) && (!stretch.length || u - stretch[stretch.length - 1].u === 1)) stretch.push({ u, r });
    else { flushStretch(); if (Math.abs(Math.log(r)) > Math.log(1.2)) stretch.push({ u, r }); }
  }
  flushStretch();
  // unsteady tempo overall: easy bars fast, hard bars slow
  {
    const pauseU = new Set(pauses.map((x) => x.ubar));
    const rates = ub.filter((u) => !pauseU.has(u) && u < lastU - 1).map((u) => { const v = [...barRate[u].v].sort((a, b) => a - b); return { u, bar: barRate[u].bar, spw: v[v.length >> 1] }; });
    if (rates.length >= 6) {
      const sorted = [...rates].sort((a, b) => a.spw - b.spw);
      const fast = sorted[Math.floor(sorted.length * 0.1)], slow = sorted[Math.floor(sorted.length * 0.9)];
      if (slow.spw / fast.spw > 1.45) {
        const bpm = (spw) => Math.round(60 / (spw / 8)); // eighth notes per minute (3/8 time)
        M.push(mk('unsteady_tempo', { bar: slow.bar, ubar: slow.u, t: barRate[slow.u].t, conf: 0.65,
          text: `Your tempo swung from about ♪ = ${bpm(slow.spw)} (bar ${slow.bar}) to ♪ = ${bpm(fast.spw)} (bar ${fast.bar}): fast where it's easy, slow where it's hard. Pick the tempo of your hardest bar and play everything at that speed, with a metronome.` }));
      }
    }
  }
  // uneven sixteenths & rhythm figures (single-hand consecutive matched notes)
  for (const h of [0, 1]) {
    const seq = S.ev.filter((e) => e.h === h && !e.grace && pr.matched.has(e.i) && pr.matched.get(e.i).p === e.p);
    const byU = {};
    for (const e of seq) (byU[e.ubar] ||= []).push(e);
    for (const [u, es] of Object.entries(byU)) {
      const iois = [];
      for (let i = 1; i < es.length; i++) {
        const ds = es[i].t - es[i - 1].t, dp = pr.matched.get(es[i].i).on - pr.matched.get(es[i - 1].i).on;
        if (ds > 0) iois.push({ ds, dp, a: es[i - 1], b: es[i] });
      }
      // a gap several times the others is a pause (reported as a hesitation), not unevenness
      const sx0 = iois.filter((x) => Math.abs(x.ds - 0.0625) < 1e-6).map((x) => x.dp);
      const sxm = [...sx0].sort((a, b) => a - b)[sx0.length >> 1];
      const sx = sx0.filter((d) => d < sxm * 3);
      if (sx.length >= 4) {
        const m = sx.reduce((a, b) => a + b, 0) / sx.length;
        const cv = Math.sqrt(sx.reduce((a, b) => a + (b - m) ** 2, 0) / sx.length) / m;
        if (cv > 0.3) M.push(mk('uneven', { bar: es[0].bar, ubar: +u, t: pr.matched.get(es[0].i).on, hand: h, conf: 0.6, keys: es.map((e) => e.k),
          text: `Bar ${es[0].bar}, ${hand(h)}: the sixteenths were uneven, some notes rushed, others held.` }));
      }
      for (let i = 1; i < iois.length; i++) {
        const re = iois[i - 1].ds / iois[i].ds, rp = iois[i - 1].dp / iois[i].dp;
        if (re >= 2.5 && rp > 0 && Math.log2(re / rp) > 0.9) {
          M.push(mk('rhythm', { bar: iois[i].b.bar, ubar: +u, t: pr.matched.get(iois[i].a.i).on, hand: h, conf: 0.65, keys: [iois[i - 1].a.k, iois[i].a.k, iois[i].b.k],
            text: `Bar ${iois[i].b.bar}: the dotted rhythm (long–short) came out closer to even. Hold the dotted note its full length.` }));
          break;
        }
      }
    }
  }
  // hands together
  const apart = {}, together = {};
  for (const g of S.groups) {
    const r = g.ev.find((e) => e.h === 0 && pr.matched.get(e.i)?.p === e.p), l = g.ev.find((e) => e.h === 1 && pr.matched.get(e.i)?.p === e.p);
    if (r && l) {
      const w = Math.floor((g.ubar - 1) / 4); together[w] = (together[w] || 0) + 1;
      const d = pr.matched.get(l.i).on - pr.matched.get(r.i).on; if (Math.abs(d) > 0.075) (apart[w] ||= []).push({ g, d, t: pr.matched.get(r.i).on });
    }
  }
  // a habit, not a stray pairing: at least two, and at least a quarter of the places the hands meet in those bars
  for (const [w, v] of Object.entries(apart)) if (v.length >= 2 && v.length >= together[w] * 0.25) {
    const late = v.filter((x) => x.d > 0).length >= v.length / 2 ? 'left' : 'right';
    const avg = Math.round(v.reduce((a, x) => a + Math.abs(x.d), 0) / v.length * 1000);
    M.push(mk('hands_apart', { bar: v[0].g.bar, ubar: v[0].g.ubar, t: v[0].t, conf: 0.65, keys: v.flatMap((x) => x.g.ev.map((e) => e.k)),
      text: `Bars ${v[0].g.bar}–${v[v.length - 1].g.bar}: your ${late} hand landed about ${avg} ms late on notes that should sound together.` }));
  }

  // --- touch: voicing (melody under accompaniment) and bumped notes
  const lev = (n) => (n.db != null ? n.db : 20 * Math.log10(n.v + 1e-3) * 2.5);
  const ampBy = {}; // ubar -> {r:[], l:[]}
  const solo = (e) => S.groups[e.gi].ev.every((x) => x.h === e.h);
  for (const e of S.ev) { const n = pr.matched.get(e.i); if (n && n.p === e.p && solo(e)) { const o = (ampBy[e.ubar] ||= { bar: e.bar, r: [], l: [], t: n.on }); (e.h === 0 ? o.r : o.l).push(lev(n)); } }
  const med = (a) => { const s = [...a].sort((x, y) => x - y); return s[Math.floor(s.length / 2)]; };
  let vrun = [];
  const flushV = () => { if (vrun.length >= 4) M.push(mk('voicing', { bar: ampBy[vrun[0]].bar, ubar: vrun[0], t: ampBy[vrun[0]].t, conf: 0.55, text: `For ${vrun.length} bars starting at bar ${ampBy[vrun[0]].bar}, your left-hand accompaniment was as loud as the melody or louder. Let the right hand sing over it.` })); vrun = []; };
  for (const u of Object.keys(ampBy).map(Number).sort((a, b) => a - b)) {
    const o = ampBy[u];
    if (o.r.length >= 2 && o.l.length >= 2 && med(o.l) > med(o.r) + 3) { if (vrun.length && u - vrun[vrun.length - 1] > 1) flushV(); vrun.push(u); } else flushV();
  }
  flushV();
  {
    const rh = S.ev.filter((e) => e.h === 0 && pr.matched.get(e.i)?.p === e.p && solo(e));
    for (let j = 0; j < rh.length; j++) {
      const e = rh[j], n = pr.matched.get(e.i);
      const nb = rh.slice(Math.max(0, j - 6), j + 7).filter((x) => x !== e).map((x) => lev(pr.matched.get(x.i)));
      if (nb.length < 6) continue;
      if (lev(n) > med(nb) + 7) M.push(mk('accent', { bar: e.bar, ubar: e.ubar, t: n.on, keys: [e.k], conf: 0.55, text: `Bar ${e.bar}: ${noteName(e.p)} jumped out much louder than the notes around it.` }));
    }
  }

  // --- melody over the inner voice in the same hand (scores that mark which notes are the melody)
  if (S.ev.some((e) => e.role === 1)) {
    const win = {};
    for (const g of S.groups) {
      if (g.ev.some((e) => e.h === 1) || g.ubar < out.coverage.fromU || g.ubar > out.coverage.toU) continue; // a left-hand strike would mix in
      const rh = g.ev.filter((e) => e.h === 0 && !e.grace); if (!rh.length) continue;
      const n = rh.map((e) => pr.matched.get(e.i)).find((n) => n && n.db != null && n.db > -100 && !n.ghost); if (!n) continue;
      const w = (win[Math.floor((g.ubar - 1) / 4)] ||= { mel: [], inn: [], g });
      if (rh.some((e) => e.role === 1 && pr.matched.get(e.i)?.p === e.p)) w.mel.push(n.db); else if (rh.every((e) => e.role === 2)) w.inn.push(n.db);
    }
    let run = null;
    const flush = () => { if (run) M.push(mk('voicing', { bar: run.g.bar, ubar: run.g.ubar, t: pr.matched.get(run.g.ev[0].i)?.on, conf: 0.6, span: [run.g.ubar, run.lastU],
      text: `Bars ${run.g.bar}–${run.lastBar}: the melody didn't sing above the inner voice. The melody notes came out ${run.diff < 0.5 ? 'no louder than' : 'only about ' + run.diff.toFixed(0) + ' dB louder than'} the inner notes in between. Put the weight of the hand into the fingers playing the melody and keep the inner notes light and close to the keys.` })); run = null; };
    for (const k of Object.keys(win).map(Number).sort((a, b) => a - b)) {
      const w = win[k];
      if (w.mel.length < 3 || w.inn.length < 3) { flush(); continue; }
      const diff = med(w.mel) - med(w.inn);
      const lastG = S.groups.filter((g) => Math.floor((g.ubar - 1) / 4) === k).pop();
      if (diff < 1.5) { if (run && k === run.k + 1) { run.k = k; run.lastU = lastG.ubar; run.lastBar = lastG.bar; run.diff = Math.min(run.diff, diff); } else { flush(); run = { k, g: w.g, lastU: lastG.ubar, lastBar: lastG.bar, diff }; } }
      else flush();
    }
    flush();
  }

  // --- dynamics against the score's markings, using this piano's calibrated soft/loud levels
  // Each marking holds until the next one, or to the end of its section if nothing follows.
  // Levels are placed on the soft→loud scale this player calibrated for this piano and microphone.
  if (opts.vol && opts.vol.loud > opts.vol.soft + 3) {
    const target = { pp: 0.08, p: 0.28, mp: 0.45, mf: 0.6, f: 0.78, ff: 0.95 };
    const name = (L) => (L < 0.18 ? 'pp' : L < 0.37 ? 'p' : L < 0.52 ? 'mp' : L < 0.69 ? 'mf' : L < 0.87 ? 'f' : 'ff');
    const marks = dynamicMarks(S, opts.marks);
    const lvOf = (e) => { const n = pr.matched.get(e.i); return n && n.p === e.p && n.db > -100 ? (n.db - opts.vol.soft) / (opts.vol.loud - opts.vol.soft) : null; };
    // judge each 2-bar stretch of the playthrough against the marking in force there
    const chunks = {};
    for (const e of S.ev) {
      const L = lvOf(e); if (L == null) continue;
      const m = marks.find((x) => e.bar >= x.from && e.bar <= x.to); if (!m) continue;
      const key = m.from + '|' + Math.floor((e.ubar - 1) / 2);
      (chunks[key] ||= { m, es: [], Ls: [] }).es.push(e); chunks[key].Ls.push(L);
    }
    const off = Object.values(chunks).filter((c) => c.Ls.length >= 5).map((c) => {
      const L = [...c.Ls].sort((x, y) => x - y)[c.Ls.length >> 1];
      return { ...c, L, d: L - target[c.m.mark] };
    }).sort((x, y) => x.es[0].t - y.es[0].t);
    // join neighbouring stretches that miss the same way
    const runs = [];
    for (const c of off) {
      const bad = Math.abs(c.d) > (c.d > 0 ? 0.27 : 0.3);
      const last = runs[runs.length - 1];
      if (bad && last && last.m === c.m && Math.sign(last.d) === Math.sign(c.d) && c.es[0].ubar - last.lastU <= 3) { last.cs.push(c); last.lastU = c.es[c.es.length - 1].ubar; last.d = Math.max(Math.abs(last.d), Math.abs(c.d)) * Math.sign(c.d); }
      else if (bad) runs.push({ m: c.m, d: c.d, cs: [c], lastU: c.es[c.es.length - 1].ubar });
    }
    for (const r of runs) {
      const es = r.cs.flatMap((c) => c.es), Ls = r.cs.flatMap((c) => c.Ls).sort((x, y) => x - y), L = Ls[Ls.length >> 1];
      const b0 = Math.min(...es.map((e) => e.bar)), b1 = Math.max(...es.map((e) => e.bar));
      const first = es.reduce((a, e) => (e.t < a.t ? e : a));
      const loud = r.d > 0, big = Math.abs(r.d) > 0.45;
      M.push(mk('dynamics', { bar: b0, ubar: first.ubar, t: pr.matched.get(first.i).on, conf: 0.7, sev: big ? 0.5 : 0.35, keys: es.slice(0, 8).map((e) => e.k),
        text: `Bar${b0 === b1 ? '' : 's'} ${b0}${b0 === b1 ? '' : '–' + b1} ${b0 === b1 ? 'is' : 'are'} marked ${r.m.mark}${r.m.user ? ' (your marking)' : ''}; you played ${loud ? 'too loud, about' : 'too soft, about'} ${name(L)} on this piano. ` +
          (loud ? 'Play closer to the keys with less arm weight.' : 'Use more arm weight and let the sound carry.') }));
    }
  }

  // going back to fix things, again and again: a practice habit worth breaking
  {
    const backs = M.filter((m) => m.type === 'restart' || m.type === 'self_corrected').sort((a, b) => a.t - b.t);
    if (backs.length >= 3) M.push(mk('going_back', { bar: backs[2].bar, ubar: backs[2].ubar, t: backs[2].t, conf: 0.75, sev: TYPES.going_back.sev,
      text: `You went back to fix a mistake ${backs.length} times (bars ${[...new Set(backs.map((m) => m.bar))].slice(0, 6).join(', ')}). Each time you go back you practice stopping. Keep the beat going through a wrong note, then fix that spot separately afterwards.` }));
  }

  // --- dynamic control (relative to the player's own range; no calibration needed)
  {
    const lv = [];
    for (const e of S.ev) { const n = pr.matched.get(e.i); if (n && n.p === e.p && !n.ghost && n.db != null && n.db > -100) lv.push({ e, n, L: lev(n) }); }
    const pct = (a, q) => { const x = [...a].sort((u, v) => u - v); return x[Math.min(x.length - 1, Math.floor(q * x.length))]; };
    const secOf = (bar) => SECTIONS.find((sec) => bar >= sec.from && bar <= sec.to);
    const dyn = { notes: lv.length, sections: [] };
    if (lv.length >= 20) {
      const rh = lv.filter((x) => x.e.h === 0).map((x) => x.L);
      dyn.range = pct(rh, 0.9) - pct(rh, 0.1);
      // sections the player covered, with their typical loudness
      const bySec = {};
      for (const x of lv) { const sec = secOf(x.e.bar); if (sec) { const o = (bySec[sec.name + x.e.ubar] ||= { sec, ubar: x.e.ubar, L: [], bars: [] }); o.L.push(x.L); o.bars.push(x.e.bar); } }
      const merged = [];
      for (const v of Object.values(bySec).sort((a, b) => a.ubar - b.ubar)) { const l = merged[merged.length - 1]; if (l && l.sec === v.sec && v.ubar - l.lastU <= 1) { l.L.push(...v.L); l.bars.push(...v.bars); l.lastU = v.ubar; } else merged.push({ sec: v.sec, L: [...v.L], bars: [...v.bars], lastU: v.ubar, firstU: v.ubar }); }
      dyn.sections = merged.filter((m) => m.L.length >= 12).map((m) => ({ name: m.sec.name, from: m.sec.from, to: m.sec.to, b0: Math.min(...m.bars), b1: Math.max(...m.bars), level: pct(m.L, 0.5), cal: opts.vol && opts.vol.loud > opts.vol.soft + 3 ? Math.max(0, Math.min(1, (pct(m.L, 0.5) - opts.vol.soft) / (opts.vol.loud - opts.vol.soft))) : null }));
      const t0 = lv[0].n.on;
      if (dyn.range < 5 && rh.length >= 30) M.push(mk('flat_dynamics', { bar: lv[0].e.bar, ubar: lv[0].e.ubar, t: t0, conf: 0.6,
        text: `Almost everything came out at one volume: only about ${dyn.range.toFixed(0)} dB between your softer and louder notes. ${PIECE.flatText || 'Follow the markings: let the soft passages be really soft and give the loud ones real weight.'}` }));
      const CT = PIECE.checks?.contrast;
      const A = CT ? dyn.sections.filter((x) => x.name.startsWith(CT.quiet)) : [], Cs = CT ? dyn.sections.filter((x) => x.name.startsWith(CT.loud)) : [];
      if (A.length && Cs.length && Cs[0].level - A[0].level < 2) M.push(mk('section_contrast', { bar: Cs[0].from, ubar: lv.find((x) => x.e.bar >= Cs[0].from)?.e.ubar, t: lv.find((x) => x.e.bar >= Cs[0].from)?.n.on, conf: 0.6,
        text: `The stormy section from bar ${Cs[0].from} came out ${Cs[0].level <= A[0].level ? 'no louder than' : 'barely louder than'} the opening theme. Pianists generally play the theme quietly and let this section build to forte.` }));
      // E–D♯ ripple: both notes should be the same, quiet level
      const eL = lv.filter((x) => x.e.h === 0 && x.e.p === 76 && (x.e.nextSame?.p === 75 || x.e.prevSame?.p === 75)).map((x) => x.n.db);
      const dL = lv.filter((x) => x.e.h === 0 && x.e.p === 75).map((x) => x.n.db);
      if (PIECE.checks?.edRipple && eL.length >= 6 && dL.length >= 6) {
        const diff = pct(eL, 0.5) - pct(dL, 0.5) - 0.1; // pitch tilt between E and D♯ is negligible
        if (Math.abs(diff) > 5) { const x = lv.find((x) => x.e.p === 75); M.push(mk('uneven_volume', { bar: x.e.bar, ubar: x.e.ubar, t: x.n.on, conf: 0.6,
          text: `In the E–D♯ figure the ${diff > 0 ? 'D♯' : 'E'} came out about ${Math.abs(diff).toFixed(0)} dB softer than the ${diff > 0 ? 'E' : 'D♯'}. Aim for an even, quiet ripple: keep the hand still and let both fingers drop the same distance.` })); }
      }
      // phrase endings landing harder than the notes leading into them
      const rhl = lv.filter((x) => x.e.h === 0);
      const heavy = [];
      for (let i = 4; i < rhl.length; i++) {
        const x = rhl[i];
        if (x.e.d < 0.125 || rhl[i - 1].e.d > 0.0625) continue; // a longer note after a run of sixteenths
        if (S.groups[x.e.gi].ev.some((e) => e.h === 1)) continue; // struck with the left hand: can't separate the two
        const before = rhl.slice(i - 4, i).map((y) => y.L);
        if (x.L - pct(before, 0.5) > 4) heavy.push(x);
      }
      if (heavy.length >= 2) M.push(mk('heavy_ending', { bar: heavy[0].e.bar, ubar: heavy[0].e.ubar, t: heavy[0].n.on, conf: 0.6, keys: heavy.slice(0, 6).map((x) => x.e.k),
        text: `You landed on the long notes that end phrases (bar${heavy.length > 1 ? 's' : ''} ${[...new Set(heavy.map((x) => x.e.bar))].slice(0, 4).join(', ')}) louder than the run leading into them. Let the phrase fall away: lighten the arm as you arrive.` }));
    }
    out.dyn = dyn;
  }

  // de-duplicate by (type, ubar)
  const seenK = new Set();
  out.mistakes = M.filter((m) => { const k = m.type + '|' + m.ubar + '|' + (m.played[0] ?? ''); if (seenK.has(k)) return false; seenK.add(k); return true; })
    .sort((a, b) => (a.t ?? 0) - (b.t ?? 0));
  out.matchedCount = [...pr.matched.values()].length;
  // per playthrough bar: notes expected and played right, by hand (the learning plan reads this)
  out.barStats = {};
  for (const e of S.ev) {
    if (e.grace || e.ubar < out.coverage.fromU || e.ubar > out.coverage.toU) continue;
    const o = (out.barStats[e.ubar] ||= { bar: e.bar, exp: [0, 0], hit: [0, 0] });
    o.exp[e.h]++;
    const n = pr.matched.get(e.i); if (n && n.p === e.p) o.hit[e.h]++;
  }
  out.expectedCount = S.ev.filter((e) => e.ubar >= out.coverage.fromU && e.ubar <= out.coverage.toU).length;
  out.priorities = priorities(out.mistakes);
  out.ctxHistory = {};
  for (const m of out.mistakes) if ((m.type === 'misread' || m.type === 'wrong_note') && m.ctx) out.ctxHistory[m.ctx] = 1;
  return out;
}

// group mistakes into the few things worth practicing
export function priorities(M) {
  const reportable = M.filter((m) => m.conf >= 0.6 && m.type !== 'self_corrected');
  const clusters = {};
  for (const m of reportable) {
    const key = ['rushed', 'dragged', 'voicing'].includes(m.type) ? m.type : m.type + ':' + (m.type === 'misread' ? m.ctx : Math.floor((m.bar - 1) / 4));
    const c = (clusters[key] ||= { key, type: m.type, label: m.label, items: [], score: 0 });
    c.items.push(m); c.score += m.sev * m.conf;
  }
  return Object.values(clusters).sort((a, b) => b.score - a.score).slice(0, 3);
}

// ---------- interrupt policy ----------
export const LEVELS = { strict: 0.4, balanced: 0.65, flow: 0.88, none: 99 }; // none: a performance run, never stop
export function shouldStop(m, settings) {
  const ov = settings.overrides?.[m.cat] || 'auto';
  if (ov === 'never') return false;
  if (m.type === 'self_corrected') return false;
  if (m.conf < 0.65) return false;
  if (ov === 'always') return m.sev >= 0.3;
  // "match my stage": what to stop for depends on how far along this passage is (see journey.mjs)
  if (settings.level === 'auto' && settings.policyFor) {
    const pol = settings.policyFor(m.bar);
    if (pol?.stop) return pol.stop.includes(m.type);
    if (pol?.level) return m.sev >= LEVELS[pol.level];
  }
  return m.sev >= (LEVELS[settings.level] ?? 0.65);
}

// loop window: 4 unfolded bars around a mistake
export function loopWindow(S, ubar) {
  const maxU = S.groups[S.groups.length - 1].ubar;
  const start = Math.max(1, ubar - 1), end = Math.min(maxU, start + 3);
  const ts = S.ubarStart[start] ?? 0, te = S.ubarStart[end + 1] ?? (S.ev[S.ev.length - 1].t + 0.2);
  const ev = S.ev.filter((e) => e.t >= ts - 1e-6 && e.t < te - 1e-6);
  return { startU: start, endU: end, ts, te, ev, fromBar: ev[0]?.bar, toBar: ev[ev.length - 1]?.bar };
}

// ---------- loudness of each note, measured from the audio (relative dB) ----------
// The energy a strike adds: short-time power just after the onset minus just before it, on a
// gently high-passed signal (so bass doesn't dominate). Notes struck together share a level.
export function measureLevels(audio, sr, notes, cents = 0) {
  const pw = (a, b) => {
    a = Math.max(1, a); b = Math.min(audio.length, b); if (b <= a) return 0;
    let e = 0; for (let i = a; i < b; i++) { const x = audio[i] - 0.9 * audio[i - 1]; e += x * x; } return e / (b - a);
  };
  for (const n of notes) {
    // the transcriber's onset can be off by a few tens of ms (more for soft notes): find the
    // actual attack nearby, where the energy jumps most
    let post = 0, pre = 0, best = -1;
    for (let d = -0.06; d <= 0.04001; d += 0.005) {
      const o = Math.round((n.on + d) * sr);
      const a = pw(o + Math.round(0.005 * sr), o + Math.round(0.05 * sr)), b = pw(o - Math.round(0.045 * sr), o - Math.round(0.005 * sr));
      if (a - b > best) { best = a - b; post = a; pre = b; }
    }
    // undo the high-pass's tilt at this note's pitch so high notes don't read louder than they are
    const w = (2 * Math.PI * 440 * 2 ** ((n.p - 69) / 12 + cents / 1200)) / sr;
    const tilt = 20 * Math.log10(Math.hypot(1 - 0.9 * Math.cos(w), 0.9 * Math.sin(w)));
    n.db = 10 * Math.log10(Math.max(post - pre, post * 0.1) + 1e-12) + 100 - tilt;
  }
  return notes;
}

// ---------- live: which mistake (if any) to stop for right now ----------
// m must be confirmed by later notes; a wrong note waits while following notes are also wrong
// (so a hand shift is reported as a shift); and the same finding must appear in two
// consecutive analyses, so the aligner isn't caught mid-way between two readings.
export function pickLiveStop(r, T, lastOn, settings, state) {
  const prev = state.cands || new Set();
  const cands = new Set();
  let pick = null;
  for (const m of r.mistakes) {
    if (m.t == null || m.t < T - 4 || m.t >= lastOn - 0.03) continue;
    const key = m.type + ':' + m.ubar;
    if (state.stopped.has(key) || !shouldStop(m, settings)) continue;
    if (m.cat === 'pitch' && m.type !== 'misread' && m.type !== 'position_shift' &&
        r.mistakes.some((x) => x !== m && x.cat === 'pitch' && x.t > m.t && x.t <= lastOn)) continue;
    cands.add(key);
    if (prev.has(key) && !pick) pick = m;
  }
  state.cands = cands;
  if (pick) state.stopped.add(pick.type + ':' + pick.ubar);
  return pick;
}
// stopped playing mid-piece right after trouble
export function liveBreakdown(r, T, lastOn, nNotes) {
  if (!r?.coverage || nNotes < 8 || T - lastOn < 2.2) return null;
  if (r.coverage.toU >= r.path.length && false) return null;
  const trouble = r.mistakes.some((m) => m.t != null && m.t > lastOn - 3 && m.conf >= 0.6 && m.sev >= 0.3);
  return trouble ? r.coverage.toBar : null;
}

// ---------- tuning ----------
// Magnitude of one frequency over a Hann window (Goertzel with a non-integer bin).
function tone(audio, start, N, f, sr, win) {
  const w = (2 * Math.PI * f) / sr, c = 2 * Math.cos(w);
  let s1 = 0, s2 = 0;
  for (let i = 0; i < N; i++) { const s0 = (audio[start + i] || 0) * win[i] + c * s1 - s2; s2 = s1; s1 = s0; }
  return Math.sqrt(Math.max(0, s1 * s1 + s2 * s2 - c * s1 * s2));
}
const hann = (N) => { const w = new Float32Array(N); for (let i = 0; i < N; i++) w[i] = 0.5 - 0.5 * Math.cos((2 * Math.PI * i) / (N - 1)); return w; };

// Quick tune: the player holds one known note (A4 by default). Returns how far the piano is from
// concert pitch in cents (negative = flat), or null if no clear note was heard.
export function measureHeldNote(audio, sr, midi = 69) {
  const N = 16384, win = hann(N), f0 = 440 * 2 ** ((midi - 69) / 12);
  // loudest stretch of the recording
  let best = 0, bestI = 0;
  for (let i = 0; i + N < audio.length; i += 2048) { let e = 0; for (let j = 0; j < N; j += 8) e += audio[i + j] ** 2; if (e > best) { best = e; bestI = i; } }
  if (best === 0) return null;
  const starts = [bestI, bestI + 4096, bestI - 4096].filter((s) => s >= 0 && s + N < audio.length);
  const res = [];
  for (const s of starts) {
    let bc = 0, bm = 0, sum = 0, n = 0;
    for (let c = -110; c <= 110; c++) { const m = tone(audio, s, N, f0 * 2 ** (c / 1200), sr, win); sum += m; n++; if (m > bm) { bm = m; bc = c; } }
    if (bm > 4 * (sum / n)) res.push(bc); // a clear peak, not noise
  }
  if (!res.length) return null;
  res.sort((a, b) => a - b);
  return res[res.length >> 1];
}

// After a take: how far (in cents) the played notes sit from where we think they are.
export function estimateTuning(audio, sr, notes, cents = 0) {
  const N = 4096, win = hann(N);
  const cand = notes.filter((n) => n.p >= 55 && n.p <= 88 && !n.ghost && n.off - n.on > 0.15).sort((a, b) => b.v - a.v).slice(0, 40);
  const out = [];
  for (const n of cand) {
    const s = Math.round((n.on + 0.04) * sr); if (s + N > audio.length) continue;
    const f0 = 440 * 2 ** ((n.p - 69) / 12 + cents / 1200);
    let bc = 0, bm = 0;
    for (let c = -60; c <= 60; c += 2) { const m = tone(audio, s, N, f0 * 2 ** (c / 1200), sr, win); if (m > bm) { bm = m; bc = c; } }
    out.push(bc);
  }
  if (out.length < 6) return null;
  out.sort((a, b) => a - b);
  return out[out.length >> 1];
}

// Shift pitch by resampling (also changes speed by the same tiny ratio). Returns the new audio and
// the factor k: a time t in the shifted audio is t*k in the original.
export function shiftPitch(audio, corrCents) {
  const k = 2 ** (corrCents / 1200);
  if (Math.abs(corrCents) < 1) return { audio, k: 1 };
  const n = Math.floor(audio.length / k), out = new Float32Array(n);
  for (let j = 0; j < n; j++) { const x = j * k, i = Math.floor(x), w = x - i; out[j] = audio[i] * (1 - w) + (audio[i + 1] || 0) * w; }
  return { audio: out, k };
}
