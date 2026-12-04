// Piano coach app: listens, follows the score, explains mistakes, loops phrases, guides the student
// from a first look at a piece to performing it, and talks with them (in text, or out loud).
import { BasicPitch, outputToNotesPoly, addPitchBendsToNoteEvents, noteFramesToTime } from '@spotify/basic-pitch';
import * as tf from '@tensorflow/tfjs';
import { LiveListener, warmUp, encodeWav } from './live.mjs';
import { pickLiveStop, liveBreakdown } from './engine.mjs';
import { measureHeldNote, estimateTuning, shiftPitch, dynamicMarks } from './engine.mjs';
import { prepScore, analyze, measureLevels, shouldStop, loopWindow, priorities, TYPES, CATS, LEVELS, noteName, setPiece } from './engine.mjs';
import { newJourney, recordTake, recordPractice, buildPlan, currentStep, allStates, policyFor, POLICY, PHASES, STAGE_LABEL, STAGES } from './journey.mjs';

const $ = (s, r = document) => r.querySelector(s);
const SR = 22050;
const VERSION = '0.9.0';
const cents = () => app.settings.tune?.cents || 0; // this piano vs concert pitch (negative = flat)
const app = { S: null, take: null, takes: [], settings: null, chat: [], busy: false, sample: null, tts: null, dict: null, piece: null, J: null };

// ---------- persistence (this device only) ----------
// Settings and calibration belong to this device and piano; takes, markings and the plan belong to a piece.
// (Für Elise keeps the keys it had before there were other pieces.)
const GLOBAL = new Set(['settings', 'dev', 'ver', 'piece', 'student']);
const keyOf = (k) => (GLOBAL.has(k) || !app.pieceId || app.pieceId === 'fur-elise' ? 'fe.' + k : `p.${app.pieceId}.${k}`);
const store = {
  get(k, d) { try { const v = localStorage.getItem(keyOf(k)); return v ? JSON.parse(v) : d; } catch { return d; } },
  set(k, v) { try { localStorage.setItem(keyOf(k), JSON.stringify(v)); } catch {} },
};
app.settings = store.get('settings', { level: 'auto', overrides: {}, voice: false });

// ---------- score ----------
async function loadScore() {
  const dir = `pieces/${app.pieceId}/`;
  const [meta, js, svg] = await Promise.all([fetch(dir + 'piece.json').then((r) => r.json()), fetch(dir + 'score.json').then((r) => r.json()), fetch(dir + 'score.svg').then((r) => r.text())]);
  app.piece = meta; setPiece(meta);
  document.title = `${meta.title} · piano coach`;
  $('#pieceTitle').textContent = meta.title + (meta.id === 'chopin-10-3' ? ', Op. 10 No. 3' : '');
  $('#pieceBy').textContent = `${meta.composer.split(' ').pop()}, ${meta.catalog} · your piano coach`;
  app.S = prepScore(js);
  const box = $('#score');
  box.innerHTML = svg; // our own file, rendered by LilyPond
  app.svg = $('#scoreSvg');
  const ns = 'http://www.w3.org/2000/svg';
  app.layer = document.createElementNS(ns, 'g'); app.layer.id = 'marks';
  app.under = document.createElementNS(ns, 'g'); app.under.id = 'under';
  app.svg.insertBefore(app.under, app.svg.firstChild);
  app.svg.appendChild(app.layer);
  // notehead positions per display bar -> bar boxes grouped into systems
  const pos = {};
  for (const g of app.svg.querySelectorAll('.nh')) {
    const tr = g.firstElementChild.getAttribute('transform').match(/translate\(([-\d.]+),([-\d.]+)\)/);
    pos[g.id.slice(1)] = [+tr[1], +tr[2]];
  }
  app.pos = pos;
  const bars = {};
  for (const e of app.S.ev) {
    const p = pos[e.k]; if (!p) continue;
    const b = (bars[e.bar] ||= { x0: 1e9, x1: -1e9, y0: 1e9, y1: -1e9 });
    b.x0 = Math.min(b.x0, p[0]); b.x1 = Math.max(b.x1, p[0]); b.y0 = Math.min(b.y0, p[1]); b.y1 = Math.max(b.y1, p[1]);
  }
  // systems: bars whose y ranges overlap
  const list = Object.entries(bars).map(([n, b]) => ((b.n = +n), b)).sort((a, b) => a.y0 - b.y0);
  const systems = [];
  for (const b of list) {
    const s = systems.find((s) => b.y0 < s.y1 + 2 && b.y1 > s.y0 - 2);
    if (s) { s.y0 = Math.min(s.y0, b.y0); s.y1 = Math.max(s.y1, b.y1); s.bars.push(b); } else systems.push({ y0: b.y0, y1: b.y1, bars: [b] });
  }
  for (const s of systems) for (const b of s.bars) { b.sy0 = s.y0 - 5; b.sy1 = s.y1 + 4; }
  app.bars = bars;
}

function clearMarks() { app.layer.replaceChildren(); app.under.replaceChildren(); app.svg.querySelectorAll('.nh').forEach((g) => g.removeAttribute('data-s')); }
function svgEl(tag, attrs, parent) {
  const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [k, v] of Object.entries(attrs)) el.setAttribute(k, v);
  (parent || app.layer).appendChild(el); return el;
}
const SHORT = { wrong_note: (m) => noteName(m.played[0]).replace(/\d+$/, '') + '?', misread: (m) => noteName(m.played[0]).replace(/\d+$/, '') + ' again', missed_accidental: () => '♯!', missed_key_sig: () => 'key ♯', carried_accidental: () => '♮!',
  octave: () => '8ve', position_shift: () => 'shift', stutter: () => '×2', repeated_fragment: () => 'again', restart: () => 'restart', lost_place: () => 'lost', hesitation: () => 'pause',
  breakdown: () => 'stop', rushed: () => 'rushing', dragged: () => 'dragging', uneven: () => 'even!', rhythm: () => 'dotted', hands_apart: () => 'together', missed_note: () => 'missed',
  dropped_chord_tone: () => 'chord', added_note: () => 'extra', hand_dropout: () => 'LH?', smudge: () => 'smudge', accent: () => 'bump', voicing: () => 'melody', self_corrected: () => 'fixed', skipped_repeat: () => 'repeat' };

function markTake(take, focus) {
  clearMarks();
  if (!take) return;
  for (const m of take.mistakes) {
    const on = focus && focus.id === m.id;
    if (m.conf < 0.6 && !on) continue;
    const keys = m.keys.length ? m.keys.slice(0, 6) : [];
    let anchor = null;
    for (const k of keys) {
      const p = app.pos[k]; if (!p) continue;
      anchor ||= p;
      const g = $('#n' + k, app.svg); if (g) g.setAttribute('data-s', m.type === 'self_corrected' ? 'ok' : m.type === 'missed_note' || m.type === 'dropped_chord_tone' || m.type === 'hand_dropout' ? 'miss' : 'bad');
      svgEl('ellipse', { cx: p[0] + 0.6, cy: p[1], rx: 1.25, ry: 1.0, class: 'ring' + (m.type === 'self_corrected' ? ' ok' : '') + (on ? ' focus' : '') });
    }
    if (!anchor && app.bars[m.bar]) { const b = app.bars[m.bar]; anchor = [b.x0, b.sy0 + 4]; }
    if (!anchor) continue;
    const t = svgEl('text', { x: anchor[0] - 0.5, y: Math.max(2.5, (app.bars[m.bar]?.sy0 ?? anchor[1] - 6) + 1.4), class: 'pencil' + (m.type === 'self_corrected' ? ' ok' : '') + (on ? ' focus' : '') });
    t.textContent = (SHORT[m.type] || (() => '!'))(m);
  }
  if (focus) showBar(focus.bar, true);
}

function showBar(bar, scroll = true, cls = 'barhi') {
  app.under.querySelectorAll('.' + cls).forEach((r) => r.remove());
  const b = app.bars[bar]; if (!b) return;
  svgEl('rect', { x: b.x0 - 2.2, y: b.sy0, width: b.x1 - b.x0 + 5, height: b.sy1 - b.sy0, rx: 1, class: cls }, app.under);
  if (scroll) {
    const box = $('#score'), r = app.svg.getBoundingClientRect(), scale = r.width / app.svg.viewBox.baseVal.width;
    const y = b.sy0 * scale + app.svg.getBoundingClientRect().top - box.getBoundingClientRect().top + box.scrollTop;
    box.scrollTo({ top: Math.max(0, y - 24), behavior: 'smooth' });
  }
}

// ---------- audio in ----------
let bpPromise = null;
function getBP() {
  if (bpPromise) return bpPromise;
  bpPromise = (async () => {
    await loadScript('model.js');
    const M = window.BP_MODEL;
    const bin = Uint8Array.from(atob(M.w64), (c) => c.charCodeAt(0));
    const model = tf.loadGraphModel(tf.io.fromMemory({ modelTopology: M.modelTopology, weightSpecs: M.weightSpecs, weightData: bin.buffer, format: M.format, generatedBy: M.generatedBy, convertedBy: M.convertedBy }));
    await model;
    return new BasicPitch(model);
  })();
  return bpPromise;
}
function loadScript(src) { return new Promise((res, rej) => { if (window.BP_MODEL) return res(); const s = document.createElement('script'); s.src = src; s.onload = res; s.onerror = rej; document.head.appendChild(s); }); }

async function transcribe(audio, onPct) {
  const bp = await getBP();
  let peak = 0; for (let i = 0; i < audio.length; i++) peak = Math.max(peak, Math.abs(audio[i]));
  const norm = peak > 0 && peak < 0.5 ? audio.map((x) => (x / peak) * 0.7) : audio;
  const { audio: a, k } = shiftPitch(norm, -cents()); // pull an out-of-tune piano onto the right keys
  const frames = [], onsets = [], contours = [];
  await bp.evaluateModel(a, (f, o, c) => { frames.push(...f); onsets.push(...o); contours.push(...c); }, (p) => onPct && onPct(p));
  const notes = noteFramesToTime(addPitchBendsToNoteEvents(contours, outputToNotesPoly(frames, onsets, 0.5, 0.3, 5, true, null, null, true, 11)));
  return notes.map((n) => ({ on: n.startTimeSeconds * k, off: (n.startTimeSeconds + n.durationSeconds) * k, p: n.pitchMidi, v: n.amplitude })).sort((x, y) => x.on - y.on);
}

async function decodeFile(file) {
  const ab = await file.arrayBuffer();
  const Ctx = window.AudioContext || window.webkitAudioContext;
  const ctx = new Ctx();
  const buf = await new Promise((res, rej) => ctx.decodeAudioData(ab, res, rej));
  ctx.close?.();
  const len = Math.ceil(buf.duration * SR);
  const off = new OfflineAudioContext(1, len, SR);
  const src = off.createBufferSource(); src.buffer = buf; src.connect(off.destination); src.start();
  return (await off.startRendering()).getChannelData(0);
}

// ---------- taking a recording (upload / phone recorder) ----------
async function handleFile(file, phrase) {
  if (!file) return;
  if (app.busy) return;
  app.busy = true; setMode('working');
  const msg = coach('', { status: 'Listening to your recording…' });
  try {
    const audio = await decodeFile(file);
    if (audio.length < SR * 1.5) throw new Error('short');
    setStatus(msg, 'Hearing the notes… 0%');
    const notes = await transcribe(audio, (p) => setStatus(msg, `Hearing the notes… ${Math.round(p * 100)}%`));
    measureLevels(audio, SR, notes, cents());
    setStatus(msg, 'Following along in the score…');
    await new Promise((r) => setTimeout(r, 30));
    const take = runAnalysis(notes, audio, 'recording', phrase);
    msg.remove();
    await reportTake(take, { live: false });
  } catch (e) {
    console.error(e);
    msg.remove();
    coach(e.message === 'short' ? "That recording is too short for me to follow. Record at least a phrase (10 seconds or so)." : "I couldn't read that file. Try a video or voice memo recorded on your phone (MP4, M4A, MOV, WAV or MP3).");
  } finally { app.busy = false; setMode('idle'); }
}

function analysisOpts() {
  const o = { vol: app.settings.vol, marks: store.get('marks', {}), repeats: app.settings.repeats !== false, startBar: app.startBar };
  if (app.startBar) o.startTimes = app.S.groups.filter((g) => g.bar === app.startBar).map((g) => g.t);
  return o;
}
function runAnalysis(notes, audio, kind, phrase) {
  const hist = store.get('ctx', {});
  const r = analyze(app.S, notes, hist, analysisOpts());
  const take = { ...r, notes, audio, kind, at: Date.now(), phrase, id: app.takes.length + 1 };
  // remember wrong notes in context, so a repeat next session counts as "learned wrong"
  for (const k of Object.keys(r.ctxHistory || {})) hist[k] = (hist[k] || 0) + 1;
  store.set('ctx', hist);
  const sessions = store.get('sessions', []);
  sessions.push({ at: take.at, kind, from: r.coverage?.fromBar, to: r.coverage?.toBar, n: r.mistakes.filter((m) => m.conf >= 0.6).length, top: (r.priorities || []).map((p) => p.label) });
  store.set('sessions', sessions.slice(-30));
  app.takes.push(take); app.take = take;
  const blind = app.act?.kind === 'selfcheck' && app.act.phase === 'play'; // the student says where it went wrong before seeing anything
  if (!blind) markTake(take);
  if (!phrase) noteTakeForPlan(take);
  // does the piano sound out of tune compared with what we assume?
  try { take.tuneResidual = estimateTuning(audio, SR, notes, cents()); } catch {}
  return take;
}

// ---------- live listening ----------
let live = null;
const sessOcc = {}; // wrong-note contexts heard this session: ctx -> Set(ubar)
function liveHistory() {
  const stored = store.get('ctx', {});
  const h = {};
  for (const [k, n] of Object.entries(stored)) h[k] = { n, ubars: [] };
  for (const [k, set] of Object.entries(sessOcc)) (h[k] ||= { n: 0, ubars: [] }).ubars = [...set];
  return h;
}
async function startLive(phrase) {
  if (live?.on || app.busy) return;
  let L;
  try {
    const bp = await getBP();
    L = new LiveListener(await bp.model, { cents: cents() });
    await L.start();
  } catch (e) {
    console.error(e);
    app.liveOK = false; document.body.classList.add('nolive'); setMode('idle');
    coach(e?.name === 'NotAllowedError' ? "I need microphone access to listen. Allow it in your browser's site settings, then tap Listen again. Or record yourself and upload the file." : "I couldn't start the microphone here. Record yourself with your phone's camera or voice recorder and send me the file instead.", { actions: [{ label: 'Record or upload', fn: () => $('#file').click(), primary: true }] });
    return;
  }
  live = L;
  Object.assign(live, { phrase, stopped: new Set(), lastAnalysis: null, analysing: false, began: null, stopInfo: null, track: [] });
  app.followBar = null;
  live.onNotes = (fresh, T) => { if (live.began == null) live.began = fresh[0].on; liveCheck(T); };
  live.onTick = (T) => { liveSilence(T); devTick(); };
  setMode('live');
  coach(phrase ? `Go ahead: bars ${phrase.fromBar}–${phrase.toBar}. I'm listening.` : app.startBar ? `I'm listening. Start at bar ${app.startBar}.` : "I'm listening. Start whenever you're ready, from anywhere in the piece.", { quiet: true });
}

// run the analysis on the last few seconds each time new notes arrive; stop for egregious mistakes
function liveCheck(T) {
  if (!live?.on || live.analysing) return;
  live.analysing = true;
  const ta = performance.now();
  try {
    const recent = live.notes.filter((n) => n.on > T - 14);
    if (recent.length < 4) return;
    // where should this window start in the score? where we last placed the player at that moment,
    // or, at the beginning of the take, the bar they chose
    const opts = { vol: app.settings.vol, marks: store.get('marks', {}) };
    const w0 = recent[0].on;
    const known = live.track.filter((x) => x.t <= w0 + 0.05);
    if (known.length) { opts.startTimes = [known[known.length - 1].st]; opts.priorCost = 4; }
    else if (live.phrase) opts.startTimes = app.S.groups.filter((g) => g.ubar === live.phrase.startU).map((g) => g.t);
    else if (app.startBar) opts.startTimes = app.S.groups.filter((g) => g.bar === app.startBar).map((g) => g.t);
    opts.prevSteps = live.steps || [];
    opts.startBar = live.phrase?.fromBar || app.startBar;
    opts.repeats = app.settings.repeats !== false;
    const r = analyze(app.S, recent, liveHistory(), opts);
    live.steps = r.steps || live.steps;
    live.lastAnalysis = r; live.analyseMs = performance.now() - ta;
    live.track = r.path.filter((st) => st.type !== 'stay').map((st) => ({ t: r.P[st.pg].t, st: app.S.groups[st.sg].t }));
    follow(r);
    for (const m of r.mistakes) if (m.ctx) (sessOcc[m.ctx] ||= new Set()).add(m.ubar);
    const lastOn = recent[recent.length - 1].on;
    const stopper = pickLiveStop(r, T, lastOn, eff(), live);
    if (live.phrase && r.coverage && r.coverage.toU >= live.phrase.endU) live.phraseDoneAt ||= T;
    if (stopper) { chime(); live.stopInfo = { m: stopper, heardAt: T, delay: T - stopper.t }; stopLive('stop', stopper); }
  } catch (e) { console.error(e); } finally { if (live) live.analysing = false; }
}
function liveSilence(T) {
  if (!live?.on || !live.notes.length) return;
  const lastOn = live.notes[live.notes.length - 1].on;
  const gap = T - lastOn;
  if (live.phraseDoneAt && gap > 1.0) { stopLive('phrase'); return; }
  const r = live.lastAnalysis;
  const atEnd = r?.coverage && r.coverage.toU >= app.S.groups[app.S.groups.length - 1].ubar - 1;
  // stopped mid-piece right after trouble: say so right away instead of waiting for the next note
  const bar = !atEnd && !live.stopped.has('breakdown') ? liveBreakdown(r, T, lastOn, live.notes.length) : null;
  if (bar) {
    const m = { id: -1, type: 'breakdown', cat: 'flow', label: TYPES.breakdown.label, sev: TYPES.breakdown.sev, conf: 0.85, bar, ubar: r.coverage.toU, t: lastOn, keys: [], played: [], text: `You stopped in bar ${bar}. Take it from two bars earlier, slowly, and keep going through the spot.` };
    if (shouldStop(m, eff())) { chime(); live.stopped.add('breakdown'); live.stopInfo = { m, heardAt: T, delay: gap }; stopLive('stop', m); return; }
  }
  if (gap > 4.5) stopLive('silence');
}

async function stopLive(reason, stopper) {
  if (!live?.on) return;
  const L = live;
  setMode('working');
  const { audio, notes } = await L.stop();
  live = null;
  setMode('idle');
  if (notes.length < 4) {
    if (app.lesson) { lessonNoTake(); return; }
    coach("I didn't hear enough piano to follow. Put the device near the piano, then try again."); return;
  }
  measureLevels(audio, SR, notes, cents());
  const take = runAnalysis(notes, audio, 'live', L.phrase);
  app.svg.querySelectorAll('.barlive').forEach((x) => x.remove());
  take.liveStats = { ...L.stats, analyseMs: L.analyseMs, stopInfo: L.stopInfo && { type: L.stopInfo.m.type, bar: L.stopInfo.m.bar, delay: L.stopInfo.delay } };
  devTick(take);
  if (app.lesson) { lessonTakeDone(take, { stopper, reason }); return; }
  if (reason === 'stop' && stopper) {
    const m = take.mistakes.find((x) => x.type === stopper.type && x.bar === stopper.bar) || stopper;
    if (app.act?.kind === 'selfcheck') { coach(`I stopped you at bar ${m.bar}: it sounded like you lost your place.`, { quiet: true }); app.act.onTake(take); return; }
    markTake(take, m);
    interruptCard(m, take, L.stopInfo);
    if (app.act?.onTake) { app.act.onTake(take); return; }
    if (voiceOn()) {
      // talk them through it, then go straight into practicing the spot
      await speak(`Let's stop there. ${m.label}. ${m.text} ${practiceTip(m)} I'll play it for you, then you play it with the click.`);
      if (!live && !prac && app.take === take) practice(m);
    }
  } else if (reason === 'phrase' && L.phrase) {
    const W = L.phrase;
    const inW = take.mistakes.filter((m) => m.conf >= 0.6 && m.sev >= 0.3 && m.ubar >= W.startU && m.ubar <= W.endU);
    if (!inW.length) coach(`Bars ${W.fromBar}–${W.toBar} were clean that time. Do it twice more in a row, then try it at full speed.`, { actions: [{ label: 'Again', primary: true, fn: () => startLive(W) }, { label: 'Play the whole piece', fn: () => startLive() }] });
    else { markTake(take, inW[0]); coach(`Not yet: ${inW[0].text}`, { actions: [...phraseActions(inW[0])] }); }
  } else await reportTake(take, { live: true });
}

// follow the player through the score while they play
function follow(r) {
  const st = [...r.path].reverse().find((x) => x.type !== 'stay');
  if (!st) return;
  const g = app.S.groups[st.sg];
  if (g.bar !== app.followBar) { app.followBar = g.bar; showBar(g.bar, false, 'barlive'); ensureVisible(g.bar); }
  for (const e of g.ev) { const n = $('#n' + e.k, app.svg); if (n) { n.classList.add('sound'); setTimeout(() => n.classList.remove('sound'), 350); } }
}
function ensureVisible(bar) {
  const b = app.bars[bar]; if (!b) return;
  const box = $('#score'), r = app.svg.getBoundingClientRect(), scale = r.width / app.svg.viewBox.baseVal.width;
  const top = b.sy0 * scale + r.top - box.getBoundingClientRect().top + box.scrollTop, bottom = b.sy1 * scale + r.top - box.getBoundingClientRect().top + box.scrollTop;
  if (top < box.scrollTop + 8 || bottom > box.scrollTop + box.clientHeight - 8) box.scrollTo({ top: Math.max(0, top - box.clientHeight * 0.25), behavior: 'smooth' });
}
// a sound that means "stop", unlike any piano note, for players looking at their own music
function chime() {
  if (app.settings.stopSound === false) return;
  try {
    const ctx = outCtx(), t = ctx.currentTime + 0.01;
    for (const [f, d] of [[1568, 0], [1175, 0.16]]) {
      const o = ctx.createOscillator(), g = ctx.createGain();
      o.type = 'triangle'; o.frequency.value = f;
      g.gain.setValueAtTime(0, t + d); g.gain.linearRampToValueAtTime(0.35, t + d + 0.01); g.gain.exponentialRampToValueAtTime(0.001, t + d + 0.5);
      o.connect(g); g.connect(ctx.destination); o.start(t + d); o.stop(t + d + 0.55);
    }
    navigator.vibrate?.([120, 60, 120]);
  } catch {}
}

// ---------- playback (phrase loops) ----------
let audioOut = null, playing = null;
function outCtx() { const Ctx = window.AudioContext || window.webkitAudioContext; audioOut ||= new Ctx(); audioOut.resume?.(); return audioOut; }
function pianoNote(ctx, dest, p, t, dur, vel) {
  const f = 440 * 2 ** ((p - 69) / 12 + cents() / 1200); // in this piano's tuning
  const g = ctx.createGain(), lp = ctx.createBiquadFilter();
  lp.type = 'lowpass'; lp.frequency.setValueAtTime(Math.min(9000, f * 9), t); lp.frequency.exponentialRampToValueAtTime(Math.max(400, f * 2.5), t + 1.2);
  const decay = Math.max(0.5, 2.6 - (p - 40) * 0.035);
  const a = 0.18 * vel;
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(a, t + 0.005);
  g.gain.setTargetAtTime(a * 0.25, t + 0.005, decay * 0.35);
  g.gain.setTargetAtTime(0.0001, t + Math.max(dur, 0.08), 0.12);
  [[1, 1], [2, 0.42], [3, 0.2], [4, 0.1], [5, 0.05]].forEach(([k, amp]) => {
    const o = ctx.createOscillator(), og = ctx.createGain();
    o.frequency.value = f * k * (1 + 0.0004 * k * k); og.gain.value = amp;
    o.connect(og); og.connect(lp); o.start(t); o.stop(t + dur + 1.2);
  });
  lp.connect(g); g.connect(dest);
}
function stopPlayback() { if (playing) { playing.cancel = true; playing.timers.forEach(clearTimeout); playing.gain.gain.setTargetAtTime(0, outCtx().currentTime, 0.03); playing = null; } setPlayUI(null); app.svg?.querySelectorAll('.nh.sound').forEach((g) => g.classList.remove('sound')); }

async function playPhrase(ubar, mode = 'slow', opts = {}) {
  stopPlayback();
  let W = loopWindow(app.S, ubar);
  if (opts.startU) { // an exact span of the playthrough (practice chunks)
    const ts = app.S.ubarStart[opts.startU] ?? 0, te = app.S.ubarStart[opts.endU + 1] ?? (app.S.ev[app.S.ev.length - 1].t + 0.2);
    const ev = app.S.ev.filter((e) => e.t >= ts - 1e-6 && e.t < te - 1e-6);
    W = { startU: opts.startU, endU: opts.endU, ts, te, ev, fromBar: ev[0]?.bar, toBar: ev[ev.length - 1]?.bar };
  }
  const ctx = outCtx();
  const gain = ctx.createGain(); gain.gain.value = 1; gain.connect(ctx.destination);
  const spw = opts.spw || app.take?.spw || app.S.score.nominalWholeSec;
  if (opts.hands && opts.hands !== 'both') W = { ...W, ev: W.ev.filter((e) => e.h === (opts.hands === 'R' ? 0 : 1)) };
  const pct = opts.pct ?? (mode === 'slow' ? 0.6 : 1);
  const repeats = opts.repeats ?? (mode === 'slow' ? 3 : 1);
  const P = (playing = { cancel: false, timers: [], gain });
  const seqCorrect = W.ev.map((e) => ({ t: (e.t - W.ts) * spw / pct, p: e.p, d: Math.max(0.1, e.d * spw / pct), v: e.h === 0 ? 0.9 : 0.6, k: e.k }));
  // "you": the actual recording of this phrase, not a re-synthesis of what we detected
  let clip = null;
  if (mode === 'compare' && app.take?.audio) {
    const gs = new Set(app.S.groups.filter((g) => g.ubar >= W.startU && g.ubar <= W.endU).map((g) => g.gi));
    const times = app.take.path.filter((st) => gs.has(st.sg)).map((st) => app.take.P[st.pg].t).sort((a, b) => a - b);
    const run = []; for (const t of times) { if (run.length && t - run[run.length - 1] > 3) break; run.push(t); }
    if (run.length) {
      const a = Math.max(0, Math.floor((run[0] - 0.15) * SR)), b = Math.min(app.take.audio.length, Math.ceil((run[run.length - 1] + 0.9) * SR));
      if (b > a) { const buf = ctx.createBuffer(1, b - a, SR); buf.copyToChannel(app.take.audio.slice(a, b), 0); clip = buf; }
    }
  }
  const label = mode === 'slow' ? `Bars ${W.fromBar}–${W.toBar} at ${Math.round(pct * 100)}% speed` : mode === 'correct' ? `Bars ${W.fromBar}–${W.toBar}, the way it's written` : `Bars ${W.fromBar}–${W.toBar}: you, then the score`;
  setPlayUI(label);
  showBar(W.fromBar, true);
  const schedule = (seq, start, light) => {
    for (const n of seq) {
      pianoNote(ctx, gain, n.p, start + n.t, n.d, n.v);
      if (light && n.k) {
        const ms = (start + n.t - ctx.currentTime) * 1000;
        P.timers.push(setTimeout(() => { const g = $('#n' + n.k, app.svg); if (g) { g.classList.add('sound'); P.timers.push(setTimeout(() => g.classList.remove('sound'), Math.max(120, n.d * 900))); } }, ms));
        const e = app.S.ev.find((x) => x.k === n.k);
        if (e) P.timers.push(setTimeout(() => showBar(e.bar, false, 'barplay'), ms));
      }
    }
    return Math.max(...seq.map((n) => n.t + n.d));
  };
  let t = ctx.currentTime + 0.15;
  if (mode === 'compare' && clip) {
    const src = ctx.createBufferSource(); src.buffer = clip;
    const cg = ctx.createGain(); let pk = 0; const d = clip.getChannelData(0); for (let i = 0; i < d.length; i += 4) pk = Math.max(pk, Math.abs(d[i]));
    cg.gain.value = pk > 0 ? Math.min(8, 0.8 / pk) : 1; // bring quiet recordings up to a comfortable level
    src.connect(cg); cg.connect(gain); src.start(t);
    const len = clip.duration;
    P.timers.push(setTimeout(() => setPlayUI('Now the score'), (len + 0.6) * 1000));
    t += len + 0.9;
  }
  for (let r = 0; r < repeats; r++) {
    const len = schedule(seqCorrect, t, true);
    t += len + 0.6;
  }
  P.timers.push(setTimeout(() => { if (!P.cancel) { setPlayUI(null); app.under.querySelectorAll('.barplay').forEach((x) => x.remove()); if (playing === P) playing = null; } }, (t - ctx.currentTime) * 1000));
  W.durationSec = t - ctx.currentTime;
  return W;
}

// ---------- chat UI ----------
function el(tag, cls, text) { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; }
function addMsg(role, text, opts = {}) {
  const m = el('div', 'msg ' + role);
  const b = el('div', 'bubble'); if (text) b.textContent = text; m.appendChild(b);
  if (opts.status) { const s = el('div', 'status', opts.status); m.appendChild(s); m._status = s; }
  if (opts.actions) m.appendChild(actionsRow(opts.actions));
  $('#log').appendChild(m); m.scrollIntoView({ block: 'end', behavior: 'smooth' });
  m._bubble = b;
  return m;
}
function coach(text, opts = {}) {
  const m = addMsg('coach', text, opts);
  if (text) app.chat.push({ role: 'assistant', content: text });
  if (text && !opts.quiet) say(text);
  return m;
}
function setStatus(m, t) { if (m._status) m._status.textContent = t; }
function actionsRow(actions) {
  const r = el('div', 'actions');
  for (const a of actions) { const b = el('button', a.primary ? 'btn primary' : 'btn', a.label); b.type = 'button'; b.onclick = a.fn; r.appendChild(b); }
  return r;
}
function phraseActions(m) {
  return [
    { label: 'Hear it slower', fn: () => playPhrase(m.ubar, 'slow') },
    { label: 'Hear it right', fn: () => playPhrase(m.ubar, 'correct') },
    ...(app.take?.path ? [{ label: 'You vs. score', fn: () => playPhrase(m.ubar, 'compare') }] : []),
    { label: 'Practice with me', primary: true, fn: () => practice(m) },
  ];
}
function tryPhrase(ubar) {
  const W = loopWindow(app.S, ubar);
  stopPlayback();
  if (app.liveOK === false) {
    coach(`Record just bars ${W.fromBar}–${W.toBar} and send it. I'll check only that phrase.`, { actions: [{ label: 'Record or upload', primary: true, fn: () => { app.pendingPhrase = W; $('#file').click(); } }], quiet: true });
  } else startLive(W);
}

// ---------- guided practice: a teacher's loop on one trouble spot ----------
// Hear it slowly; play it with the click; three clean in a row earns a faster tempo; at full tempo,
// put it back in context. Misses make it slower, then shorter, then one hand at a time.
let prac = null;
const handScores = {};
function scoreFor(hands) {
  if (hands === 'both') return app.S;
  return (handScores[hands] ||= prepScore({ ...app.S.score, events: app.S.score.events.filter((e) => e[3] === (hands === 'R' ? 0 : 1)) }));
}
function eighthBpm(spw) { return Math.round(60 / (spw / 8)); }
function chunkFor(m) {
  const maxU = app.S.groups[app.S.groups.length - 1].ubar;
  let a, b;
  if (m.span) { a = m.span[0]; b = Math.min(m.span[1], m.span[0] + 3); }
  else { a = Math.max(1, m.ubar - 1); b = Math.min(maxU, m.ubar + 1); }
  return { startU: a, endU: b };
}
function chunkBars(c) {
  const bars = app.S.groups.filter((g) => g.ubar >= c.startU && g.ubar <= c.endU && !g.ev.every((e) => e.grace)).map((g) => g.bar);
  return { fromBar: bars[0], toBar: bars[bars.length - 1] };
}
// opts (from the learning plan): { startU, endU, hands, pct, plan: { step, chunks, ramp } }
async function practice(m, opts = {}) {
  if (app.liveOK === false) { tryPhrase(m.ubar); return; }
  if (live?.on) await stopLive('user');
  await stopPractice(true);
  stopPlayback();
  const goal = opts.plan || opts.lesson ? goalSpw() : app.take?.spw || app.S.score.nominalWholeSec;
  const span = opts.startU ? { startU: opts.startU, endU: opts.endU } : chunkFor(m);
  const hands = opts.hands || 'both';
  prac = { ...span, focus: m, goalSpw: goal, pct: opts.pct ?? 0.7, streak: 0, need: 3, fails: 0, hands, baseHands: hands, phase: 'chunk', metro: app.settings.metro !== false, notes: [], att: null, clicks: [], results: [], misses: [], plan: opts.plan || null, lesson: opts.lesson || null };
  if (opts.need) prac.need = opts.need;
  if (prac.plan) [prac.startU, prac.endU] = prac.plan.chunks[0];
  if (prac.lesson) [prac.startU, prac.endU] = prac.lesson.chunks[0];
  Object.assign(prac, chunkBars(prac));
  renderPractice();
  const handTxt = hands === 'R' ? 'right hand alone' : hands === 'L' ? 'left hand alone' : '';
  if (prac.lesson) { // the teacher has already said what this is; show the card, play it once, listen
    showRange(prac.fromBar, prac.toBar);
    coach(`${prac.lesson.title || 'Practice'}: bars ${prac.fromBar}–${prac.toBar}${hands === 'R' ? ', right hand' : hands === 'L' ? ', left hand' : ''}, ♪ = ${eighthBpm(goal / prac.pct)}. ${prac.need} clean in a row.`, { quiet: true });
    await playChunk(true);
    if (!prac) return;
    await startPracListening();
    return;
  }
  const intro = prac.plan
    ? `${prac.plan.step.title}. ` + (prac.plan.chunks.length > 1 ? `We'll take it a few bars at a time, starting with bars ${prac.fromBar}–${prac.toBar}. ` : '') +
      `Listen once, then play ${handTxt ? 'with your ' + handTxt + ' ' : ''}with the click at ♪ = ${eighthBpm(goal / prac.pct)}. Pause for a second between tries and I'll check each one. Three clean in a row to move on.`
    : `Let's fix bars ${prac.fromBar}–${prac.toBar}. Here's how: listen to it once slowly, then play it with the click at ♪ = ${eighthBpm(goal / prac.pct)}. Pause for a second or two between tries and I'll check each one. Three clean in a row and we speed up.`;
  coach(intro, { quiet: true });
  if (m.ubar && app.take && !prac.plan) markTake(app.take, m); else showRange(prac.fromBar, prac.toBar);
  await speak(intro);
  if (!prac) return;
  await playChunk(true);
  if (!prac) return;
  await startPracListening();
}
async function playChunk(wait) {
  const W = await playPhrase(prac.startU, 'slow', { pct: prac.pct, repeats: 1, startU: prac.startU, endU: prac.endU, spw: prac.goalSpw, hands: prac.hands });
  if (wait) await new Promise((r) => setTimeout(r, (W.durationSec || 4) * 1000 + 400));
}
async function startPracListening() {
  const bp = await getBP();
  const L = new LiveListener(await bp.model, { cents: cents() });
  prac.L = L;
  L.onNotes = (fresh) => {
    for (const n of fresh) {
      // the click is not a note
      if (n.p >= 96 && prac.clicks.some((c) => Math.abs(c - n.on) < 0.05)) continue;
      // a clear gap before this note: the previous try is over (judge it on its own notes)
      if (prac.att?.last != null && n.on - prac.att.last > tryGap()) endTry();
      prac.notes.push(n);
      if (!prac.att) prac.att = { t0: n.on, ons: [] };
      prac.att.ons.push(n.on);
      prac.att.last = Math.max(prac.att.last ?? 0, n.on);
    }
    pracCheck(L.time);
  };
  L.onTick = (T) => { pracSilence(T); };
  try { await L.start(); } catch (e) { coach("I couldn't start the microphone. Allow microphone access and try again."); prac = null; renderPractice(); return; }
  prac.t0Audio = performance.now() / 1000 - L.time;
  setMode('live'); $('#listen').textContent = 'Stop practicing';
  startMetronome();
}
function pracAnalyze(att = prac.att) {
  const S = scoreFor(prac.hands);
  const ns = prac.notes.filter((n) => n.on >= att.t0 - 0.05 && n.on <= (att.last ?? 1e9) + 0.01);
  if (ns.length < 3) return null;
  const startTimes = S.groups.filter((g) => g.ubar === prac.startU).map((g) => g.t);
  return analyze(S, ns, liveHistory(), { startTimes, priorCost: 5, repeats: false, vol: app.settings.vol, marks: store.get('marks', {}) });
}
function pracCheck(T) {
  if (!prac?.att || prac.att.ons.length % 3) return; // follow along every few notes
  const r = pracAnalyze(); if (!r) return;
  prac.att.r = r;
  const st = [...r.path].reverse().find((x) => x.type !== 'stay');
  if (st) { const g = scoreFor(prac.hands).groups[st.sg]; if (g.bar !== app.followBar) { app.followBar = g.bar; showBar(g.bar, false, 'barlive'); } }
}
// a try ends at a pause clearly longer than any rest in the music: 4.5 of the player's
// typical note gaps (rests in these bars are at most three sixteenths), and at least a second
function tryGap() {
  const o = [...(prac.att?.ons || [])].sort((a, b) => a - b), d = [];
  for (let i = 1; i < o.length; i++) if (o[i] - o[i - 1] > 0.06) d.push(o[i] - o[i - 1]);
  d.sort((a, b) => a - b);
  const med = d.length >= 3 ? d[d.length >> 1] : (prac.goalSpw / prac.pct) / 16;
  return Math.max(1.0, med * 4.5);
}
function endTry() {
  const att = prac.att; prac.att = null;
  att.r = pracAnalyze(att);
  evaluateAttempt(att, !!(att.r?.coverage && att.r.coverage.toU >= prac.endU));
}
function pracSilence(T) {
  if (!prac?.att?.last) return;
  if (T - prac.att.last > tryGap()) endTry();
}
function evaluateAttempt(att, reached) {
  const r = att.r;
  if (!r || !r.coverage) return;
  const inChunk = (m) => m.ubar >= prac.startU && m.ubar <= prac.endU;
  const skip = new Set(['flat_dynamics', 'unsteady_tempo', 'skipped_repeat', 'self_corrected', 'voicing', 'section_contrast']);
  const problems = r.mistakes.filter((m) => inChunk(m) && m.conf >= 0.6 && (m.sev >= 0.3 || m.type === 'hesitation') && !skip.has(m.type));
  const startedLate = r.coverage.fromU > prac.startU;
  const target = prac.goalSpw / prac.pct;
  const tooFast = r.spw && target / r.spw > 1.15;
  let msg, ok = false;
  if (!reached) msg = `You stopped at bar ${r.coverage.toBar}. Go from bar ${prac.fromBar} again, slower if you need to, and keep going through it.`;
  else if (problems.length) msg = problems[0].text.replace(/^Bar \d+(, (right|left) hand)?: /, (x) => x) + (problems.length > 1 ? ` (and ${problems.length - 1} more)` : '');
  else if (tooFast) msg = `Right notes, but faster than the click (about ♪ = ${eighthBpm(r.spw)} instead of ${eighthBpm(target)}). Stay with the click; speed comes from the clean repetitions.`;
  else { ok = true; }
  prac.results.push(ok);
  if (startedLate && ok) msg = null;
  if (ok) {
    prac.streak++; prac.fails = 0;
    if (prac.streak < prac.need) { pracSay(`Clean. ${prac.streak} of ${prac.need}.`); }
    else levelUp();
  } else {
    prac.streak = 0; prac.fails++;
    markTake({ mistakes: problems }, problems[0]);
    prac.misses.push(reached ? (problems[0] ? `bar ${problems[0].bar} ${problems[0].label.toLowerCase()}` : tooFast ? 'faster than the click' : 'other') : `stopped at bar ${r.coverage.toBar}`);
    if (prac.fails === 2 && prac.pct > 0.5) { prac.pct = Math.max(0.5, prac.pct - 0.1); restartMetronome(); msg += ` Let's slow down to ♪ = ${eighthBpm(prac.goalSpw / prac.pct)}.`; }
    else if (prac.fails === 4 && prac.endU > prac.startU && problems[0]) { prac.shrunk = true; prac.startU = Math.max(prac.startU, problems[0].ubar - 1); prac.endU = Math.min(prac.endU, problems[0].ubar + 1); if (prac.endU - prac.startU > 1) prac.startU = problems[0].ubar; Object.assign(prac, chunkBars(prac)); msg += ` Let's make it smaller: just bars ${prac.fromBar}–${prac.toBar}.`; }
    else if (prac.fails === 6 && prac.hands === 'both') {
      const h = problems[0]?.hand ?? 0; prac.hands = h === 1 ? 'L' : 'R'; prac.fails = 0;
      msg += ` Let's take the ${h === 1 ? 'left' : 'right'} hand alone until it's automatic.`;
    }
    pracSay(msg);
  }
  renderPractice();
}
function levelUp() {
  prac.streak = 0;
  if (prac.hands !== prac.baseHands) { prac.hands = prac.baseHands; pracSay(`Three clean with one hand. Now hands together, same tempo.`); return; }
  recordPractice(app.J, { fromBar: prac.fromBar, toBar: prac.toBar, hands: prac.hands, pct: Math.min(1.2, prac.pct * goalSpw() / prac.goalSpw) }); saveJ();
  if (prac.plan) { planLevelUp(); return; }
  if (prac.lesson) { lessonLevelUp(); return; }
  if (prac.phase === 'chunk' && prac.pct < 0.999) {
    prac.pct = Math.min(1, prac.pct + 0.1); restartMetronome();
    pracSay(`Three clean in a row. Speeding up to ♪ = ${eighthBpm(prac.goalSpw / prac.pct)}.`); return;
  }
  if (prac.phase === 'chunk') {
    const maxU = app.S.groups[app.S.groups.length - 1].ubar;
    prac.phase = 'connect'; prac.startU = Math.max(1, prac.startU - 2); prac.endU = Math.min(maxU, prac.endU + 1); Object.assign(prac, chunkBars(prac));
    pracSay(`Three clean at your tempo. Now put it back in context: from bar ${prac.fromBar} to bar ${prac.toBar}.`); return;
  }
  pracSay(`Bars ${prac.fromBar}–${prac.toBar} are solid: three clean in a row at your tempo, in context. Play the whole piece again and see if it holds.`);
  coach('', { actions: [{ label: 'Play the whole piece', primary: true, fn: async () => { await stopPractice(); startLive(); } }, { label: 'Keep practicing this', fn: () => { prac && (prac.need = 3); } }] });
  stopPractice();
}
function pracSay(text) { if (!text) return; coach(text, { quiet: true }); speak(text); }
// the plan's practice: phrase by phrase, then the whole section; tempo steps raise the click to the goal
function planLevelUp() {
  const P = prac.plan;
  if (prac.shrunk) { prac.shrunk = false; [prac.startU, prac.endU] = P.chunks[P.idx || 0]; Object.assign(prac, chunkBars(prac)); renderPractice(); pracSay(`That spot is fixed. Now all of bars ${prac.fromBar}–${prac.toBar} again.`); return; }
  if (P.ramp && prac.pct < 0.999) { prac.pct = Math.min(1, prac.pct + 0.1); restartMetronome(); renderPractice(); pracSay(`Three clean in a row. Click up to ♪ = ${eighthBpm(prac.goalSpw / prac.pct)}.`); return; }
  P.idx = (P.idx || 0) + 1;
  if (P.idx < P.chunks.length) {
    [prac.startU, prac.endU] = P.chunks[P.idx]; Object.assign(prac, chunkBars(prac)); renderPractice(); showRange(prac.fromBar, prac.toBar);
    const whole = !P.alternate && P.idx === P.chunks.length - 1 && P.chunks.length > 2;
    if (P.alternate) { pracSay(`Three clean. Switch: bars ${prac.fromBar}–${prac.toBar}.`); return; }
    pracSay(whole ? `Three clean. Now the whole passage, bars ${prac.fromBar}–${prac.toBar}, same tempo.` : `Three clean. Next: bars ${prac.fromBar}–${prac.toBar}.`);
    return;
  }
  const step = P.step;
  app.J.done[step.id] = Date.now(); saveJ();
  stopPractice(true);
  coach(`Done: ${step.title.replace(/^Bars/, 'bars')}. Three clean in a row.`, { quiet: true });
  afterPlanChange(true);
}
async function stopPractice(silent) {
  if (!prac) return;
  stopMetronome();
  const p = prac; prac = null;
  if (p.L?.on) await p.L.stop();
  if (p.lesson?.cb) { const cb = p.lesson.cb; p.lesson.cb = null; cb(pracResult(p, false)); }
  app.under?.querySelectorAll('.barlive').forEach((x) => x.remove());
  setMode('idle'); renderPractice();
  if (!silent && p.results.length) coach(`Practice summary: ${p.results.filter(Boolean).length} clean out of ${p.results.length} tries on bars ${p.fromBar}–${p.toBar}.`, { quiet: true });
}
function renderPractice() {
  const box = $('#practice');
  if (!prac) { box.hidden = true; return; }
  box.hidden = false;
  $('#pracBars').textContent = `Bars ${prac.fromBar}–${prac.toBar}` + (prac.hands !== 'both' ? (prac.hands === 'R' ? ' · right hand' : ' · left hand') : '') + (prac.phase === 'connect' ? ' · in context' : '') + (prac.plan?.chunks.length > 1 ? ` · part ${(prac.plan.idx || 0) + 1} of ${prac.plan.chunks.length}` : '');
  $('#pracTempo').textContent = `♪ = ${eighthBpm(prac.goalSpw / prac.pct)}` + (prac.pct < 0.999 ? ` → ${eighthBpm(prac.goalSpw)}` : '');
  $('#pracDots').textContent = '●'.repeat(prac.streak) + '○'.repeat(Math.max(0, prac.need - prac.streak));
  $('#pracClick').setAttribute('aria-pressed', String(prac.metro));
  $('#pracHands').value = prac.hands;
}
// metronome: eighth-note clicks, accented on each bar; a high, short tick the transcriber ignores
let metro = null;
function startMetronome() {
  stopMetronome();
  if (!prac?.metro) return;
  const ctx = outCtx(), interval = prac.goalSpw / prac.pct / 8;
  let next = ctx.currentTime + 0.1, n = 0;
  metro = setInterval(() => {
    while (next < ctx.currentTime + 0.15) {
      const len = 0.012, buf = ctx.createBuffer(1, Math.ceil(ctx.sampleRate * len), ctx.sampleRate), d = buf.getChannelData(0);
      for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length);
      const src = ctx.createBufferSource(); src.buffer = buf;
      const hp = ctx.createBiquadFilter(); hp.type = 'highpass'; hp.frequency.value = 6000;
      const g = ctx.createGain(); g.gain.value = n % 3 === 0 ? 0.5 : 0.22;
      src.connect(hp); hp.connect(g); g.connect(ctx.destination); src.start(next);
      if (prac?.L) prac.clicks.push(prac.L.time + (next - ctx.currentTime)); if (prac && prac.clicks.length > 200) prac.clicks.shift();
      next += interval; n++;
    }
  }, 25);
}
function stopMetronome() { if (metro) clearInterval(metro); metro = null; }
function restartMetronome() { if (prac?.metro) startMetronome(); }

function interruptCard(m, take, info) {
  const box = addMsg('coach stop', '');
  const b = box._bubble; b.replaceChildren();
  b.appendChild(el('div', 'kicker', `Stopped at bar ${m.bar}` + (info && app.dev ? ` · ${info.delay.toFixed(2)} s after the mistake` : '')));
  b.appendChild(el('div', 'big', m.label));
  b.appendChild(el('p', '', m.text));
  box.appendChild(actionsRow([...phraseActions(m), { label: 'Keep going', fn: () => startLive() }]));
  // everything else heard in this take up to the stop: other big mistakes first, then the small ones
  const same = (x) => x.type === m.type && x.bar === m.bar;
  const earlier = (take?.mistakes || []).filter((x) => x.conf >= 0.6 && !same(x) && x.type !== 'self_corrected' && isShown(x) && (x.t == null || m.t == null || x.t <= m.t + 0.5));
  const major = earlier.filter((x) => shouldStop(x, eff())).sort((a, c) => a.t - c.t);
  const minor = earlier.filter((x) => !major.includes(x)).sort((a, c) => a.t - c.t);
  const list = (title, ms, cls) => {
    if (!ms.length) return;
    const sec = el('div', 'before ' + cls);
    sec.appendChild(el('div', 'h', title));
    for (const x of ms) {
      const row = el('button', 'mrow'); row.type = 'button';
      row.appendChild(el('span', 'mb', 'Bar ' + x.bar)); row.appendChild(el('span', '', x.text));
      row.onclick = () => markTake(app.take, x);
      sec.appendChild(row);
    }
    b.appendChild(sec);
  };
  list(major.length === 1 ? 'Another big one before that' : `Other big mistakes before that (${major.length})`, major, 'major');
  list(minor.length === 1 ? 'One smaller thing before that' : `Smaller things before that (${minor.length})`, minor, 'minor');
  if (!major.length && !minor.length) b.appendChild(el('p', 'muted', 'Everything before that was clean.'));
  const fixed = (take?.mistakes || []).filter((x) => x.type === 'self_corrected' && (m.t == null || x.t <= m.t)).length;
  if (fixed) b.appendChild(el('p', 'muted', `You also caught and fixed ${fixed} wrong note${fixed > 1 ? 's' : ''} yourself.`));
  box.scrollIntoView({ block: 'end', behavior: 'smooth' });
  app.chat.push({ role: 'assistant', content: `[Stopped the student at bar ${m.bar}: ${m.text}` + (earlier.length ? ` Earlier in the take: ${earlier.map((x) => `bar ${x.bar} ${x.label}`).join('; ')}.` : '') + ']' });
}

// at early stages of learning a passage, only some kinds of mistake are worth mentioning (journey.mjs POLICY)
function isShown(m) { const pol = autoPolicy(m.bar); return !pol?.show || pol.show.includes(m.cat) || shouldStop(m, eff()); }
function stillUnsure(take) { return take.mistakes.filter((m) => m.conf >= 0.45 && m.conf < 0.6); }

async function reportTake(take, { live }) {
  const cov = take.coverage;
  setTimeout(() => suggestTuning(take), 400);
  if (app.lesson) { lessonTakeDone(take, { reason: live ? 'end' : 'upload' }); return; }
  if (!cov) { coach(`I couldn't match what I heard to ${app.piece.title}. Is the piano close to the microphone? Try again a little closer.`); return; }
  if (app.act?.onTake && app.act.onTake(take)) return;
  // at early stages, only what matters now; the rest is listed as saved for later
  const shown = isShown;
  const later = take.mistakes.filter((m) => m.conf >= 0.6 && m.type !== 'self_corrected' && !shown(m));
  const confident = take.mistakes.filter((m) => m.conf >= 0.6 && shown(m));
  const pri = later.length ? priorities(take.mistakes.filter(shown)) : take.priorities;
  take.shownPriorities = pri;
  const card = addMsg('coach report', '');
  const b = card._bubble; b.replaceChildren();
  b.appendChild(el('div', 'kicker', `Take ${take.id} · bars ${cov.fromBar}–${cov.toBar} · ${Math.round(cov.endT - cov.startT)}s`));
  const summary = el('p', 'lead', 'Thinking about how to put this…'); b.appendChild(summary);
  // would-have-stopped (recording mode)
  const stops = take.mistakes.filter((m) => shouldStop(m, eff()));
  if (!live && stops.length) {
    const s = stops[0];
    const w = el('div', 'wouldstop');
    w.appendChild(el('strong', '', `Live, I'd have stopped you at bar ${s.bar}. `));
    w.appendChild(document.createTextNode(s.text));
    b.appendChild(w);
  }
  if (pri.length) {
    b.appendChild(el('div', 'h', pri.length === 1 ? 'The one thing to fix' : `The ${pri.length} things to fix, in order`));
    pri.forEach((p, i) => {
      const m = p.items[0];
      const item = el('div', 'pri');
      const head = el('button', 'prihead'); head.type = 'button';
      head.appendChild(el('span', 'num', String(i + 1)));
      const tx = el('span', 'pt'); tx.appendChild(el('strong', '', p.label + (p.items.length > 1 ? ` (${p.items.length}×)` : '')));
      tx.appendChild(el('span', 'where', ` bar ${[...new Set(p.items.map((x) => x.bar))].slice(0, 4).join(', ')}`));
      head.appendChild(tx);
      head.onclick = () => markTake(app.take, m);
      item.appendChild(head);
      item.appendChild(el('p', '', m.text));
      item.appendChild(actionsRow(phraseActions(m)));
      b.appendChild(item);
    });
  }
  const others = confident.filter((m) => !pri.some((p) => p.items.includes(m)) && m.cat !== 'touch');
  if (others.length) b.appendChild(detailsList(`Also noticed (${others.length})`, others));
  const unsure = stillUnsure(take).filter(shown);
  if (unsure.length) b.appendChild(detailsList(`Not sure, I may have misheard (${unsure.length})`, unsure));
  if (later.length) {
    const why = [...new Set(later.map((m) => autoPolicy(m.bar)?.later).filter(Boolean))][0];
    b.appendChild(detailsList(`Saved for later (${later.length})${why ? ': ' + why : ''}`, later));
  } else if (autoPolicy(cov.fromBar)?.show && !autoPolicy(cov.fromBar).show.includes('touch')) {
    b.appendChild(el('p', 'muted', 'Dynamics and touch come later in your plan, once the notes are secure.'));
  } else b.appendChild(dynamicsBlock(take));
  const good = goodNews(take);
  if (good) { const g = el('div', 'good'); g.textContent = good; b.appendChild(g); }
  card.appendChild(actionsRow([{ label: 'Play again', primary: true, fn: () => listen() }]));
  card.scrollIntoView({ block: 'end', behavior: 'smooth' });
  // conversational summary from Claude (falls back to a written one)
  const text = await coachSummary(take);
  summary.textContent = text;
  app.chat.push({ role: 'assistant', content: text });
  const step = app.planAnnounce; app.planAnnounce = null;
  if (step) card.appendChild(planNudge(step));
  if (voiceOn()) await speak(text + (step ? ` Next in your plan: ${step.title}.` : ''));
}

// Dynamics, always shown: how loud each section was, and what to do about it
function dynamicsBlock(take) {
  const d = el('div', 'dyn');
  d.appendChild(el('div', 'h', 'Dynamics'));
  const dyn = take.dyn;
  const finds = take.mistakes.filter((m) => m.cat === 'touch' && m.conf >= 0.55);
  if (!dyn || !dyn.sections?.length) { d.appendChild(el('p', 'muted', 'Not enough clean notes to judge loudness on this take.')); return d; }
  const cal = dyn.sections[0].cal != null;
  const names = (L) => (L < 0.2 ? 'pp' : L < 0.38 ? 'p' : L < 0.52 ? 'mp' : L < 0.7 ? 'mf' : L < 0.88 ? 'f' : 'ff');
  const lo = Math.min(...dyn.sections.map((x) => x.level)) - 4, hi = Math.max(...dyn.sections.map((x) => x.level)) + 4;
  for (const sec of dyn.sections) {
    const row = el('div', 'dynrow');
    const seen = dyn.sections.filter((x) => x.name === sec.name && x.b0 === sec.b0).indexOf(sec);
    row.appendChild(el('span', 'dn', `${sec.name}, bars ${sec.b0}–${sec.b1}${dyn.sections.filter((x) => x.name === sec.name && x.b0 === sec.b0).length > 1 ? (seen ? ' (repeat)' : '') : ''}`));
    const bar = el('span', 'db'); const fill = el('i'); fill.style.width = Math.round(cal ? sec.cal * 100 : ((sec.level - lo) / Math.max(1, hi - lo)) * 100) + '%'; bar.appendChild(fill); row.appendChild(bar);
    const mk = dynamicMarks(app.S, store.get('marks', {})).find((m) => sec.b0 >= m.from && sec.b0 <= m.to);
    row.appendChild(el('span', 'dv', cal ? names(sec.cal) : ''));
    row.title = mk ? `Marked ${mk.mark}` : '';
    if (mk) row.querySelector('.dn').textContent += ` · marked ${mk.mark}`;
    d.appendChild(row);
  }
  if (dyn.range != null) d.appendChild(el('p', 'muted', `Range from your softer to louder right-hand notes: about ${Math.round(dyn.range)} dB.`));
  for (const m of finds) { const p = el('p', '', m.text); p.onclick = () => markTake(app.take, m); d.appendChild(p); }
  if (!finds.length) d.appendChild(el('p', '', 'No dynamic problems stood out.'));
  if (!cal) d.appendChild(actionsRow([{ label: 'Calibrate soft & loud to check pp and f', fn: () => openCal('vol') }]));
  return d;
}

function detailsList(title, ms) {
  const d = el('details', 'more'); d.appendChild(el('summary', '', title));
  for (const m of ms) {
    const row = el('button', 'mrow'); row.type = 'button';
    row.appendChild(el('span', 'mb', 'Bar ' + m.bar)); row.appendChild(el('span', '', m.text));
    row.onclick = () => { markTake(app.take, m); };
    d.appendChild(row);
  }
  return d;
}

function goodNews(take) {
  const bad = new Set(take.mistakes.filter((m) => m.conf >= 0.6 && m.sev >= 0.3).map((m) => m.ubar));
  let best = [0, 0], cur = 0, start = null;
  for (let u = take.coverage.fromU; u <= take.coverage.toU; u++) {
    if (!bad.has(u)) { if (cur === 0) start = u; cur++; if (cur > best[0]) best = [cur, start]; } else cur = 0;
  }
  const bar = (u) => app.S.groups.find((g) => g.ubar === u)?.bar;
  const fixed = take.mistakes.filter((m) => m.type === 'self_corrected').length;
  const pct = Math.round((take.matchedCount / Math.max(1, take.expectedCount)) * 100);
  const parts = [];
  if (best[0] >= 3) parts.push(`Bars ${bar(best[1])}–${bar(best[1] + best[0] - 1)} were clean.`);
  if (pct >= 85) parts.push(`About ${pct}% of the notes matched the score.`);
  if (fixed) parts.push(`You caught and fixed ${fixed} wrong note${fixed > 1 ? 's' : ''} on your own.`);
  return parts.join(' ');
}

// ---------- Claude ----------
function takeBrief(take) {
  if (!take) return 'No take yet.';
  const c = take.coverage;
  const fmt = (m) => `${m.label} | bar ${m.bar} (playthrough bar ${m.ubar}) | severity ${m.sev.toFixed(2)} | confidence ${m.conf.toFixed(2)} | ${m.text}`;
  return [
    `Take ${take.id} (${take.kind}), bars ${c?.fromBar}-${c?.toBar}, ${Math.round((c?.endT || 0) - (c?.startT || 0))}s, tempo ♪ = ${take.spw ? eighthBpm(take.spw) : '?'} (goal ♪ = ${goalBpm()}), ${take.matchedCount}/${take.expectedCount} notes matched.`,
    'PRIORITIES: ' + take.priorities.map((p, i) => `${i + 1}. ${p.label} x${p.items.length} at bars ${[...new Set(p.items.map((x) => x.bar))].join(',')}`).join('; '),
    'CONFIDENT FINDINGS:\n' + take.mistakes.filter((m) => m.conf >= 0.6).slice(0, 25).map(fmt).join('\n'),
    'UNSURE (may be transcription errors, mention only if asked):\n' + stillUnsure(take).slice(0, 10).map(fmt).join('\n'),
    'WENT WELL: ' + goodNews(take),
  ].join('\n');
}
function systemPrompt() {
  const sessions = store.get('sessions', []).slice(-6);
  const P = app.piece;
  const st = app.J?.declared ? currentStep(plan()) : null;
  const stages = app.J ? allStates(P, app.J, planCtx()).map((x) => `${x.sec.name} (bars ${x.sec.from}-${x.sec.to}): ${x.label}`).join('; ') : '';
  return `You are a piano teacher coaching a classical piano student through ${P.composer}'s ${P.title}${P.catalog ? ' (' + P.catalog + ')' : ''}${P.keyName ? ', ' + P.keyName.split(':')[0] : ''}, ${P.meter || ''}${P.tempo?.marking ? ', ' + P.tempo.marking : ''}. Sections: ${P.sections.map((x) => `${x.name} bars ${x.from}-${x.to}${x.about ? ' (' + x.about + ')' : ''}`).join('; ')}. You talk with the student in a chat beside the score. The app listens to them play, transcribes the audio, aligns it to the score and reports mistakes by their core cause (e.g. a repeated note is reported as a repeat, not a wrong note; the same wrong note every time a figure returns is a note learned wrong, not a slip).

The app also keeps a learning plan for this piece, from first listening through hands-separate and hands-together learning, tempo, musical shaping and performing. It works out each section's stage from what it hears.
Where the student is: ${app.J?.declared ? 'said they are ' + ({ new: 'new to the piece', some: 'partly into the piece', comfortable: 'able to play it through' })[app.J.declared] : 'not asked yet'}. Section stages: ${stages}.
Current plan step: ${st ? st.title + ' — ' + st.how : 'none'}.
Match your advice to the stage: while notes are being learned, focus on right notes, rhythm and fingering at a slow tempo, and don't raise dynamics or polish; later, add continuity, tempo and then musical shaping. When you cite research, only cite what the plan step's evidence line says; otherwise call it teacher practice.

How to coach:
- Be direct and warm, like a good teacher in a lesson. Short messages: 2-5 sentences unless asked for more. Plain text, no markdown headings or bullet symbols.
- Lead with the single most important fix and a concrete way to practice it (slow loop, hands separately, stop before the hard spot, etc). Name bar numbers.
- Only state mistakes listed in the findings. Never invent mistakes or claim to hear things not in the data. Findings marked unsure may be the app mishearing; say so if you mention them.
- The app cannot hear pedaling, fingering, posture, or hand tension. If asked, say so and suggest what to check themselves.
- Bar numbers follow the printed score (first full bar = bar 1). "Playthrough bar" counts bars including repeats; use it only for tools.
- The app has a guided practice loop (start_practice): slow tempo with a metronome, three clean in a row to speed up, then back in context. Offer it for spots that keep going wrong, and for stop-and-go playing.
- You can use the tools to play a phrase slowly, play it the right way, compare their playing to the score, highlight a bar, or change when the app interrupts them. Use a tool when the student asks for one of these or when it clearly helps.

Student settings: interrupt level "${app.settings.level}" (auto matches each passage's stage, strict stops for most mistakes, balanced for serious ones, flow only for breakdowns or getting lost); per-category overrides: ${JSON.stringify(app.settings.overrides)}.
Recent sessions on this device: ${JSON.stringify(sessions)}

Latest take:
${takeBrief(app.take)}`;
}
const tools = [
  { name: 'play_phrase', description: 'Play a 4-bar phrase around a bar through the speaker, highlighting notes in the score. mode: slow (loops 3 times at reduced speed), correct (once at the student\'s tempo, as written), compare (the student\'s own playing of that phrase, then the score).',
    inputSchema: { type: 'object', properties: { playthrough_bar: { type: 'integer', description: 'playthrough bar (counting repeats) from the findings, or a printed bar number if no take' }, mode: { type: 'string', enum: ['slow', 'correct', 'compare'] }, speed_percent: { type: 'integer', minimum: 30, maximum: 120 } }, required: ['playthrough_bar', 'mode'] },
    execute: async ({ playthrough_bar, mode, speed_percent }) => { const W = await playPhrase(playthrough_bar, mode, speed_percent ? { pct: speed_percent / 100 } : {}); return `Playing bars ${W.fromBar}-${W.toBar} (${mode}).`; } },
  { name: 'start_practice', description: 'Start a guided practice loop on a few bars: the app plays them slowly, runs a metronome, listens to each try, counts clean repetitions and raises the tempo after three clean in a row. Use when the student wants to work on a spot.',
    inputSchema: { type: 'object', properties: { bar: { type: 'integer', description: 'printed bar number to centre the practice on' } }, required: ['bar'] },
    execute: async ({ bar }) => { const g = (app.take?.path ? app.S.groups.find((x) => x.bar === bar && app.take.path.some((st) => app.S.groups[st.sg].ubar === x.ubar)) : null) || app.S.groups.find((x) => x.bar === bar); if (!g) return 'No such bar.'; practice({ ubar: g.ubar, bar }); return `Practice started on the bars around ${bar}.`; } },
  { name: 'set_start_bar', description: 'Set the bar the student will start playing from, so the app follows them from there (use when they say where they will start). bar = 0 clears it (back to automatic).',
    inputSchema: { type: 'object', properties: { bar: { type: 'integer' } }, required: ['bar'] },
    execute: async ({ bar }) => { if (!bar) { setStart(null); return 'Start bar cleared.'; } if (!app.bars[bar]) return 'No such bar.'; setStart(bar); ensureVisible(bar); return `Start set to bar ${bar}. The Listen button now says Listen from bar ${bar}.`; } },
  { name: 'show_bar', description: 'Scroll the score to a printed bar number and highlight it.', inputSchema: { type: 'object', properties: { bar: { type: 'integer' } }, required: ['bar'] },
    execute: async ({ bar }) => { showBar(bar); return `Showing bar ${bar}.`; } },
  { name: 'plan_step', description: 'Work with the learning plan: start the current step, skip it (move to the next), or open the list of all steps.',
    inputSchema: { type: 'object', properties: { action: { type: 'string', enum: ['start', 'skip', 'show_all'] } }, required: ['action'] },
    execute: async ({ action }) => { const st = currentStep(plan()); if (!st && action !== 'show_all') return 'The plan is finished.'; if (action === 'start') { startStep(st); return 'Started: ' + st.title; } if (action === 'skip') { skipStep(st); return 'Skipped. Now: ' + (currentStep(plan())?.title || 'nothing left'); } openPlan(); return 'Showing all steps.'; } },
  { name: 'set_interrupts', description: 'Change when the app stops the student mid-piece. level: auto (match each passage\'s learning stage) | strict | balanced | flow. overrides: per category (pitch, missing, repeat, flow, rhythm, touch) one of always | never | auto.',
    inputSchema: { type: 'object', properties: { level: { type: 'string', enum: ['auto', 'strict', 'balanced', 'flow'] }, overrides: { type: 'object', additionalProperties: { type: 'string', enum: ['always', 'never', 'auto'] } } } },
    execute: async ({ level, overrides }) => { if (level) app.settings.level = level; if (overrides) Object.assign(app.settings.overrides, overrides); saveSettings(); renderSettings(); return 'Settings updated: ' + JSON.stringify(app.settings); } },
];

// One way to ask Claude, whichever access this copy has: the artifact's built-in Claude,
// or the Anthropic API with the owner's key (kept in this browser only).
function aiAvailable() { return !!app.sample || !!app.settings.apiKey; }
async function askClaude(system, messages, { tools: tl = [], onText, onTool, maxTurns = 5, maxTokens = 700 } = {}) {
  if (app.sample) {
    const merged = [{ role: 'user', content: system + '\n\nConversation follows. Reply as the teacher.' }, { role: 'assistant', content: 'Understood.' }, ...messages];
    const out = [];
    for (const x of merged) { const l = out[out.length - 1]; if (l && l.role === x.role) l.content += '\n' + x.content; else out.push({ ...x }); }
    const r = await app.sample(out, { tools: tl, cache: false, onText });
    return (r.text || '').trim();
  }
  if (!app.settings.apiKey) throw { code: 'no_ai' };
  const msgs = [];
  for (const x of messages) { const l = msgs[msgs.length - 1]; if (l && l.role === x.role && typeof l.content === 'string') l.content += '\n' + x.content; else msgs.push({ ...x }); }
  if (msgs[0]?.role !== 'user') msgs.unshift({ role: 'user', content: '(session start)' });
  for (let turn = 0; turn < maxTurns; turn++) {
    const res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-api-key': app.settings.apiKey, 'anthropic-version': '2023-06-01', 'anthropic-dangerous-direct-browser-access': 'true' },
      body: JSON.stringify({ model: app.settings.model || 'claude-sonnet-5-5', max_tokens: maxTokens, system, messages: msgs,
        tools: tl.map((t) => ({ name: t.name, description: t.description, input_schema: t.inputSchema })) }),
    });
    if (!res.ok) { const e = await res.json().catch(() => ({})); throw { code: res.status === 401 ? 'bad_key' : res.status === 429 ? 'rate_limited' : 'api', message: e?.error?.message || res.statusText }; }
    const data = await res.json();
    const text = data.content.filter((c) => c.type === 'text').map((c) => c.text).join('').trim();
    if (text) onText?.({ text });
    if (data.stop_reason !== 'tool_use') return text;
    msgs.push({ role: 'assistant', content: data.content });
    const results = [];
    for (const c of data.content.filter((c) => c.type === 'tool_use')) {
      const t = tl.find((t) => t.name === c.name);
      let out; try { out = t ? await t.execute(c.input) : 'unknown tool'; } catch (e) { out = 'error: ' + (e.message || e); }
      onTool?.(c.name, c.input, out);
      results.push({ type: 'tool_result', tool_use_id: c.id, content: String(out) });
    }
    msgs.push({ role: 'user', content: results });
  }
  return '';
}

async function coachSummary(take) {
  const fallback = writtenSummary(take);
  if (!aiAvailable()) return fallback;
  try {
    const t = await askClaude(systemPrompt(), [{ role: 'user', content: `[The student just finished take ${take.id}${take.kind === 'live' ? ' while you listened live' : ' from a recording'}. Write your reaction: what went well in one clause, then the most important fix and exactly how to practice it. 2-4 sentences. The detailed list is shown below your message, so don't repeat it all.]` }]);
    return t || fallback;
  } catch (e) { aiError(e); return fallback; }
}
function aiError(e) {
  console.error(e);
  if (e?.code === 'not_granted') app.sample = null;
  if (e?.code === 'bad_key') coach('That Anthropic API key was rejected. Check it in settings.', { quiet: true });
}
function practiceTip(m) {
  return ({ stop_and_go: 'Practice those bars with me at a slower tempo, with the click, until you can play them three times in a row without stopping. Then speed up a notch.',
    going_back: 'Next time, keep playing through mistakes. Afterwards, practice just the spots where you went back.',
    unsteady_tempo: 'Set a metronome to the speed of your hardest bar and play the whole section at that speed.',
    skipped_repeat: 'At the end of the section, go back to the repeat sign and play it again with the second ending. Mark the repeat in your score so you see it coming.',
    misread: 'Look at the score for that note, say its name out loud, then play the figure slowly three times correctly before going back to tempo.',
    missed_key_sig: 'Circle that note in your score, say its name with the sharp as you play the bar slowly, three times correctly.',
    position_shift: 'Check where your hand lands before the passage. Play just the first note of each group, hands separately, then fill in.',
    lost_place: 'Practice the transition into that spot, starting two bars earlier, until you can play through it without looking away from the score.',
    breakdown: 'Start two bars before the spot, slowly, and stop before you would have stopped. Then add one note at a time.',
    restart: 'Start a bar earlier and play through the spot slowly, without going back, even if a note goes wrong.',
    hesitation: 'Loop the bar before and the bar after slowly, so the hand already knows where it goes next.',
    missed_accidental: 'Circle the accidental in your score and play the bar slowly, naming that note as you play it.',
    rhythm: 'Count it out loud in sixteenths, "1-e-and-a", and play it slowly with the click.',
    rushed: 'Practice those bars with a metronome a little slower than your tempo, then match the speed of the bars around them.',
    voicing: 'Play the right hand alone, melody loud and the inner notes almost silent, then bring the inner notes up just enough to hear them.',
    wrong_note: 'Play that bar slowly three times correctly, then the bars around it.',
  })[m.type] || 'Loop that phrase slowly until it is right three times in a row.';
}
function writtenSummary(take) {
  const p = (take.shownPriorities || take.priorities)[0];
  if (!p) return `That was clean as far as I can hear. ${goodNews(take)} Next, try it again a touch faster, or move on to the next section.`;
  const m = p.items[0];
  const tip = practiceTip(m);
  return `${goodNews(take) ? goodNews(take).split('.')[0] + '. ' : ''}The main thing is bar ${m.bar}: ${m.label.toLowerCase()}. ${tip}`;
}

async function sendChat(text) {
  if (!text.trim()) return;
  addMsg('student', text);
  app.chat.push({ role: 'user', content: text });
  if (app.lesson) { lessonPost(text); return; }
  if (!aiAvailable()) { coach(offlineReply(text)); return; }
  const m = addMsg('coach', '');
  m._bubble.classList.add('typing');
  try {
    const out = await askClaude(systemPrompt(), app.chat.slice(-16), { tools, onText: ({ text }) => { m._bubble.classList.remove('typing'); m._bubble.textContent = text; } });
    m._bubble.classList.remove('typing'); m._bubble.textContent = out || 'Done.';
    app.chat.push({ role: 'assistant', content: out || 'Done.' });
    say(out);
  } catch (e) {
    m._bubble.classList.remove('typing');
    aiError(e);
    m._bubble.textContent = e?.code === 'rate_limited' ? 'Give me a moment, then ask again.' : offlineReply(text);
  }
}
function offlineReply(text) {
  const t = text.toLowerCase();
  const m = app.take?.priorities[0]?.items[0];
  const bar = +(t.match(/bar\s*(\d+)/)?.[1] || 0);
  if (/(start|begin)/.test(t) && bar && app.bars[bar]) { setStart(bar); ensureVisible(bar); return `Got it: start at bar ${bar}. Tap Listen from bar ${bar} when you're ready.`; }
  if (/slow|loop/.test(t) && (bar || m)) { const u = bar ? app.S.groups.find((g) => g.bar === bar)?.ubar : m.ubar; playPhrase(u, 'slow'); return 'Here it is slowly, three times. Follow the highlighted notes.'; }
  if (/(right|correct|how should)/.test(t) && (bar || m)) { const u = bar ? app.S.groups.find((g) => g.bar === bar)?.ubar : m.ubar; playPhrase(u, 'correct'); return 'This is how it goes as written.'; }
  if (/(what.*next|next step|plan|where am i)/.test(t)) { const st = currentStep(plan()); if (st) { setTimeout(() => coach('', { actions: [{ label: 'Start', primary: true, fn: () => startStep(st) }, { label: 'Skip', fn: () => skipStep(st) }, { label: 'See all steps', fn: openPlan }] }), 50); return `Next: ${st.title}. ${st.how}`; } return 'Your plan is complete.'; }
  if (/skip/.test(t)) { const st = currentStep(plan()); if (st) { skipStep(st); return 'Skipped.'; } }
  if (/strict/.test(t)) { app.settings.level = 'strict'; saveSettings(); renderSettings(); return "Done. I'll stop you for most mistakes now."; }
  if (/(flow|don.?t stop|let me play)/.test(t)) { app.settings.level = 'flow'; saveSettings(); renderSettings(); return "Done. I'll only stop you if you break down or lose your place."; }
  if (/pedal|finger|posture|tension/.test(t)) return "I can't hear pedaling or see your hands yet, so I can't judge that. Watch for blur when the harmony changes (pedal) and keep your wrist loose in the sixteenths.";
  if (m) return `Start with bar ${m.bar}: ${m.text} Use the buttons on my last report to loop it slowly or hear it played right.`;
  return 'Play the piece (or any section) and I\'ll tell you what I hear. Tap Listen to start.';
}

// ---------- speech ----------
// Voice coach: reads out mistakes, what to practice and how each try went, so the student can keep
// their hands on the keys. While it talks, the microphone ignores what it hears (its own voice).
const voiceOn = () => !!(app.settings.voice || app.settings.speak || talk.on);
function say(text) { speak(text); }
function spoken(text) {
  return String(text).replace(/♪ = (\d+)/g, 'eighth note $1').replace(/♪/g, 'eighth note').replace(/([A-G])♯(\d?)/g, '$1 sharp $2').replace(/([A-G])♭(\d?)/g, '$1 flat $2')
    .replace(/([A-G])♮/g, '$1 natural').replace(/(\d)–(\d)/g, '$1 to $2').replace(/ – /g, ', ').replace(/\bpp\b/g, 'pianissimo').replace(/\bff\b/g, 'fortissimo').replace(/\bmf\b/g, 'mezzo forte').replace(/\bp\b(?=[ ,.)])/g, 'piano').replace(/\bf\b(?=[ ,.)])/g, 'forte')
    .replace(/\s+/g, ' ').replace(/ ([,.;:)])/g, '$1').trim();
}
function hushMics(on) { for (const L of [live, prac?.L]) if (L?.on) L.hush(on); }
let speechChain = Promise.resolve();
function speak(text) {
  if (!voiceOn() || !text) return Promise.resolve();
  const t = spoken(text).slice(0, 1200);
  const synth = window.speechSynthesis;
  const run = () => new Promise((res) => {
    let doneOnce = false; const done = () => { if (doneOnce) return; doneOnce = true; hushMics(false); app.speaking = false; res(); };
    app.speaking = true; hushMics(true); talkStop();
    if (synth && window.SpeechSynthesisUtterance) {
      const u = new SpeechSynthesisUtterance(t); u.rate = 1.03; u.lang = 'en-US';
      const v = synth.getVoices().find((v) => /en[-_]US/i.test(v.lang) && /natural|premium|enhanced|samantha|google us/i.test(v.name)) || synth.getVoices().find((v) => /^en/i.test(v.lang));
      if (v) u.voice = v;
      u.onend = done; u.onerror = done;
      synth.speak(u);
      setTimeout(done, 1500 + t.length * 90); // some browsers never fire onend
    } else if (app.tts) app.tts.speak(t).then(done, done);
    else done();
  });
  speechChain = speechChain.then(run, run);
  return speechChain;
}
function stopSpeaking() { try { window.speechSynthesis?.cancel(); } catch {} hushMics(false); app.speaking = false; }

// ---------- the learning plan ----------
// Where the student is with this piece, section by section, and the next thing a teacher would have
// them do. Steps can be started, skipped, or all seen at once.
function saveJ() { store.set('journey', app.J); }
function planCtx() { const v = app.settings.vol; return { volCal: v?.soft != null && v?.loud != null && v.loud - v.soft >= 6 }; }
function goalBpm() { return app.J?.goalBpm || app.piece?.tempo?.bpm || eighthBpm(app.S.score.nominalWholeSec); }
function goalSpw() { return app.S.score.nominalWholeSec * (app.piece?.tempo?.bpm || goalBpm()) / goalBpm(); }
function autoPolicy(bar) { return app.settings.level === 'auto' && app.J ? policyFor(app.piece, app.J, planCtx(), bar) : null; }
// settings as the engine should see them: in "match my stage" mode, what stops you depends on the passage
function eff() {
  const s = { ...app.settings, policyFor: (bar) => autoPolicy(bar) };
  if (app.performing) s.policyFor = () => POLICY.polished;
  // a lesson activity sets its own rule: none (a performance run), big, every, lost (only breakdowns), stage
  const ls = app.lessonStops;
  if (ls === 'none') return { ...s, level: 'none', overrides: {} };
  if (ls === 'big') return { ...s, level: 'balanced', policyFor: () => null };
  if (ls === 'every') return { ...s, level: 'strict', policyFor: () => null };
  if (ls === 'lost') return { ...s, level: 'flow', policyFor: () => null };
  return s;
}
function plan() { return buildPlan(app.piece, app.J, planCtx()); }
function ubarsFor(from, to) {
  const g0 = app.S.groups.find((g) => g.bar === from) || app.S.groups[0];
  const g1 = app.S.groups.find((g) => g.ubar >= g0.ubar && g.bar === to) || app.S.groups.filter((g) => g.ubar >= g0.ubar && g.bar <= to).pop();
  return { startU: g0.ubar, endU: g1.ubar };
}
function showRange(from, to, scroll = true) {
  app.under.querySelectorAll('.barhi').forEach((r) => r.remove());
  for (let b = from; b <= to; b++) { const B = app.bars[b]; if (B) svgEl('rect', { x: B.x0 - 2.2, y: B.sy0, width: B.x1 - B.x0 + 5, height: B.sy1 - B.sy0, rx: 1, class: 'barhi' }, app.under); }
  if (scroll) ensureVisible(from);
}
function noteTakeForPlan(take) {
  const before = currentStep(plan())?.id;
  recordTake(app.J, app.piece, take, goalSpw());
  // a full, unbroken run-through counts toward the performance step
  const total = new Set(app.S.ev.map((e) => e.bar)).size;
  if (take.coverage && take.coverage.bars >= total * 0.9 && !take.mistakes.some((m) => m.conf >= 0.6 && ['breakdown', 'stop_and_go', 'lost_place', 'restart'].includes(m.type))) {
    const day = new Date(take.at).toDateString(); app.J.runs = [...new Set([...(app.J.runs || []), day])];
  }
  saveJ();
  const now = currentStep(plan());
  renderPlan();
  if (now && now.id !== before) app.planAnnounce = now;
}
// something moved the plan on: say what's next
function afterPlanChange(fromPractice) {
  renderPlan();
  const st = currentStep(plan());
  if (!st) { coach(`That's the whole plan for ${app.piece.title}. Keep it alive with a run-through every few days.`); return; }
  const m = coach(`Next: ${st.title}.`, { quiet: true, actions: [{ label: 'Start', primary: true, fn: () => startStep(st) }, { label: 'Skip', fn: () => skipStep(st) }] });
  if (voiceOn()) speak(`Next: ${st.title}. ${st.how}`).then(() => { if (fromPractice && st.action.kind === 'practice' && !prac && !live) startStep(st); });
  return m;
}
function planNudge(st) {
  const d = el('div', 'nudge');
  d.appendChild(el('div', 'h', 'Your plan moved on'));
  d.appendChild(el('p', '', `Next: ${st.title}.`));
  d.appendChild(actionsRow([{ label: 'Start', primary: true, fn: () => startStep(st) }, { label: 'Skip', fn: () => skipStep(st) }]));
  return d;
}
function stepIndex(st) { const P = plan(); return [P.findIndex((x) => x.id === st.id) + 1, P.length]; }

function renderPlan() {
  const box = $('#plan'); if (!box || !app.J) return;
  const P = plan(), st = currentStep(P);
  box.hidden = !app.J.declared;
  if (!app.J.declared) return;
  box.replaceChildren();
  if (app.act) { box.hidden = false; actPanel(box); return; }
  const states = allStates(app.piece, app.J, planCtx());
  const head = el('button', 'phead'); head.type = 'button';
  const [i, n] = st ? stepIndex(st) : [P.length, P.length];
  head.appendChild(el('span', 'pk', st ? `Your plan · step ${i} of ${n}` : 'Your plan · all done'));
  const secSt = st?.sec ? states.find((x) => x.sec.id === st.sec) : null;
  if (secSt) head.appendChild(el('span', 'chip', secSt.label));
  head.appendChild(el('span', 'tw', app.planCollapsed ? '▸' : '▾'));
  head.onclick = () => { app.planCollapsed = !app.planCollapsed; renderPlan(); };
  box.appendChild(head);
  if (!st) { box.appendChild(el('p', 'pt', 'Every step is done. Play it through every few days to keep it.')); box.appendChild(actionsRow([{ label: 'See all', fn: openPlan }])); return; }
  box.appendChild(el('div', 'pt', st.title));
  if (app.planCollapsed) return;
  box.appendChild(el('p', 'ph', st.how));
  if (st.action.recordings) recordingLinks(box);
  const why = el('details', 'why'); why.appendChild(el('summary', '', 'Why this step'));
  why.appendChild(el('p', '', st.why));
  why.appendChild(evidenceEl(st.ev));
  box.appendChild(why);
  box.appendChild(actionsRow(stepButtons(st, true)));
}
function evidenceEl(ev) {
  const p = el('p', 'ev ' + ev.kind);
  if (ev.kind === 'study') {
    p.appendChild(el('b', '', 'Research: '));
    if (ev.url) { const a = el('a', '', ev.cite); a.href = ev.url; a.target = '_blank'; a.rel = 'noopener'; p.appendChild(a); } else p.appendChild(document.createTextNode(ev.cite));
    p.appendChild(document.createTextNode('. ' + ev.text));
  } else { p.appendChild(el('b', '', 'Basis: ')); p.appendChild(document.createTextNode(ev.text)); }
  return p;
}
function stepButtons(st, compact) {
  const k = st.action.kind, B = [];
  const startLabel = { practice: 'Start', play: 'Start playing', listen: null, quiz: st.action.quiz === 'listenQuiz' ? 'Start the listening check' : 'Start', tryout: 'Start', memory: 'Start', selfcheck: 'Start', sections: 'Show me the sections', show: 'Show me', goal: null, calibrate: 'Calibrate', alternate: 'Start', none: null }[k];
  if (startLabel) B.push({ label: startLabel, primary: true, fn: () => startStep(st) });
  if (k === 'goal') {
    const b0 = app.piece.tempo?.bpm || goalBpm();
    for (const f of [1, 0.9, 0.8, 0.7]) B.push({ label: `♪ = ${Math.round(b0 * f)}${f === 1 ? ' (marked)' : ''}`, primary: f === 1, fn: () => { app.J.goalBpm = Math.round(b0 * f); saveJ(); coach(`Goal tempo: ♪ = ${app.J.goalBpm}.`, { quiet: true }); afterPlanChange(); } });
  }
  if (st.manual || k === 'none' || k === 'listen' || k === 'sections' || k === 'show') B.push({ label: 'Done', primary: !startLabel, fn: () => markDone(st) });
  if (st.status === 'todo') B.push({ label: 'Skip', fn: () => skipStep(st) });
  if (compact) B.push({ label: 'See all steps', fn: openPlan });
  return B;
}
async function startStep(st) {
  const a = st.action;
  stopPlayback();
  if (app.act) endAct(false);
  if (a.kind === 'practice') {
    const u = ubarsFor(a.from, a.to);
    const chunks = [];
    if (!/^TEMPO|^join/.test(st.id)) for (let x = u.startU; x <= u.endU; x += 4) chunks.push([x, Math.min(u.endU, x + 3)]);
    if (chunks.length !== 1) chunks.push([u.startU, u.endU]);
    // a 5-bar section: one chunk of 4 and a 1-bar tail reads oddly; fold short tails into the last chunk
    if (chunks.length > 2 && chunks[chunks.length - 2][1] - chunks[chunks.length - 2][0] < 1) { chunks.splice(chunks.length - 2, 1); chunks[chunks.length - 2][1] = u.endU; }
    practice({ ubar: u.startU, bar: a.from }, { ...u, hands: a.hands, pct: a.pct, plan: { step: st, chunks, ramp: /^TEMPO/.test(st.id) } });
    return;
  }
  if (a.kind === 'play') {
    if (prac) await stopPractice(true);
    app.performing = !!a.perform;
    setStart(a.from > 1 ? a.from : null);
    const say0 = a.perform ? `Play it as if for an audience: top to bottom, no stopping. I'll only stop you if you get lost.` : a.to ? `Play bars ${a.from}–${a.to}, slowly and steadily, and keep going through mistakes.` : `Play from bar ${a.from}. Keep going through mistakes.`;
    coach(say0, { quiet: true }); await speak(say0);
    if (app.liveOK === false) { $('#file').click(); return; }
    startLive(); return;
  }
  if (live?.on && ['quiz', 'tryout', 'memory', 'selfcheck'].includes(a.kind)) await stopLive('user');
  if (prac && ['quiz', 'tryout', 'memory', 'selfcheck'].includes(a.kind)) await stopPractice(true);
  if (a.kind === 'quiz') { startQuiz(st); return; }
  if (a.kind === 'tryout') { startTryout(st); return; }
  if (a.kind === 'memory') { startMemory(st); return; }
  if (a.kind === 'selfcheck') { startSelfcheck(st); return; }
  if (a.kind === 'alternate') { startAlternate(st); return; }
  if (a.kind === 'sections') {
    let i = 0;
    const next = () => { if (i >= app.piece.sections.length) { app.under.querySelectorAll('.barhi').forEach((r) => r.remove()); return; } const s = app.piece.sections[i++]; showRange(s.from, s.to); setPlayUI(`${s.name}: bars ${s.from}–${s.to}`); setTimeout(next, 2600); };
    next(); setTimeout(() => setPlayUI(null), 2600 * app.piece.sections.length + 100); return;
  }
  if (a.kind === 'show') { showRange(a.bars[0], a.bars[1]); return; }
  if (a.kind === 'calibrate') { openCal('vol'); return; }
}
function markDone(st) { app.J.done[st.id] = Date.now(); delete app.J.skipped[st.id]; saveJ(); afterPlanChange(); if ($('#planDlg').open) renderPlanDlg(); }
function skipStep(st) { app.J.skipped[st.id] = Date.now(); saveJ(); if ($('#planDlg').open) renderPlanDlg(); afterPlanChange(); }
function openPlan() { renderPlanDlg(); $('#planDlg').showModal(); }
function renderPlanDlg() {
  const box = $('#planBody'); box.replaceChildren();
  const P = plan(), cur = currentStep(P);
  const states = allStates(app.piece, app.J, planCtx());
  const t = el('div', 'stages');
  for (const s of states) {
    const r = el('button', 'srow'); r.type = 'button';
    r.appendChild(el('span', 'sb', `${s.sec.from}–${s.sec.to}`)); r.appendChild(el('span', 'sn', s.sec.name));
    const c = el('span', 'chip st-' + s.stage, s.label); r.appendChild(c);
    r.title = s.sec.about || '';
    r.onclick = () => { $('#planDlg').close(); showRange(s.sec.from, s.sec.to); };
    t.appendChild(r);
  }
  box.appendChild(el('h3', '', 'Where you are'));
  box.appendChild(t);
  for (const [ph, name] of PHASES) {
    const steps = P.filter((x) => x.phase === ph); if (!steps.length) continue;
    box.appendChild(el('h3', '', name));
    for (const st of steps) {
      const row = el('details', 'srowd ' + st.status + (st === cur ? ' cur' : ''));
      const sum = el('summary', '');
      sum.appendChild(el('span', 'ic', st.status === 'done' ? '✓' : st.status === 'skipped' ? '–' : st === cur ? '▶' : '○'));
      sum.appendChild(el('span', '', st.title));
      if (st.status === 'skipped') sum.appendChild(el('span', 'tag', 'skipped'));
      row.appendChild(sum);
      row.appendChild(el('p', '', st.how));
      row.appendChild(el('p', 'muted', st.why));
      row.appendChild(evidenceEl(st.ev));
      const B = stepButtons(st, false).filter((b) => b.label !== 'See all steps').map((b) => ({ ...b, fn: () => { $('#planDlg').close(); b.fn(); } }));
      if (st.status === 'skipped') B.push({ label: 'Undo skip', fn: () => { delete app.J.skipped[st.id]; saveJ(); renderPlan(); renderPlanDlg(); } });
      if (st.status === 'done' && app.J.done[st.id]) B.push({ label: 'Not done yet', fn: () => { delete app.J.done[st.id]; saveJ(); renderPlan(); renderPlanDlg(); } });
      row.appendChild(actionsRow(B));
      if (st === cur) row.open = true;
      box.appendChild(row);
    }
  }
  const foot = el('div', 'muted');
  foot.appendChild(document.createTextNode(`Goal tempo ♪ = ${goalBpm()}. `));
  const reset = el('button', 'btn', 'Start this piece over'); reset.type = 'button';
  reset.onclick = () => { if (!confirm('Forget your progress on this piece and start the plan from the beginning?')) return; app.J = newJourney(); saveJ(); $('#planDlg').close(); renderPlan(); greet(); };
  foot.appendChild(reset);
  box.appendChild(foot);
}
// first time with a piece: where are you with it?
function greet() {
  const P = app.piece;
  if (lessonsLog().length || studentProfile()) {
    const hw = homework();
    coach(`Welcome back to ${P.title}.` + (hw.length ? ` Your homework: ${hw.map((h) => h.title.toLowerCase()).join(', ')}.` : '') + ' Ready for a lesson?', { quiet: true, actions: [{ label: 'Start a lesson', primary: true, fn: startLesson }, ...(app.J.declared && currentStep(plan()) ? [{ label: 'Practice on my own', fn: () => startStep(currentStep(plan())) }] : [])] });
    return;
  }
  coach(`I'm your piano teacher for ${P.composer.split(' ').pop()}'s ${P.title}. Start a lesson and tell me where you are with it and what you're aiming for, out loud or by typing, and I'll take it from there: hearing you play, working on the hard spots with you, and giving you practice for the week.`, { quiet: true, actions: [{ label: 'Start a lesson', primary: true, fn: startLesson }] });
  if (app.J.declared) {
    const st = currentStep(plan());
    if (st) coach(`Or carry on with your plan on your own. Next: ${st.title}.`, { quiet: true, actions: [{ label: 'Start', fn: () => startStep(st) }, { label: 'See all steps', fn: openPlan }] });
    return;
  }
  const m = coach(`Or work through it on your own: have you played ${P.title} before? I'll start where you are, from listening and reading through to performing. You can skip any step, or see them all at once.`, { quiet: true });
  const pick = (d, say) => async () => {
    app.J.declared = d; saveJ(); m.querySelector('.actions')?.remove();
    addMsg('student', say);
    renderPlan();
    const st = currentStep(plan());
    const txt = d === 'new' ? `Good. We'll start before you touch the keys. First: ${st.title.toLowerCase()}.` : `Then play it for me first, so I can hear where each section stands. I'll adjust the plan to what I hear.`;
    coach(txt, { quiet: true, actions: [{ label: 'Start', primary: true, fn: () => startStep(st) }, { label: 'See all steps', fn: openPlan }] });
    speak(txt);
  };
  m.appendChild(actionsRow([{ label: "It's new to me", primary: true, fn: pick('new', "It's new to me.") }, { label: "I've worked on parts", fn: pick('some', "I've worked on parts of it.") }, { label: 'I can play it through', fn: pick('comfortable', 'I can play it through.') }]));
}

// ---------- lessons: a teacher runs the session ----------
// The student opens a lesson and talks (or types) with the teacher. Claude is the teacher: it asks what
// they're working on, their level and goal, plans the lesson, and runs it with the app's tools: hear
// them play (with or without stopping), guided practice and drills that the app listens to, exercises
// the app can't check, demonstrations, homework. Activities run while the teacher waits; when one
// finishes, the app tells the teacher what happened and the teacher decides what comes next.
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const studentProfile = () => store.get('student', null);
const lessonsLog = () => store.get('lessons', []);
const homework = () => store.get('homework', []);
const lastBar = () => Math.max(...app.S.ev.map((e) => e.bar));
const clampBar = (b, d) => Math.min(lastBar(), Math.max(1, Math.round(+b || d)));
const STOPS_TXT = { none: 'no stopping at all (a performance run)', big: 'stop only for big mistakes', every: 'stop for most mistakes', lost: 'stop only if they break down or get lost', stage: "stop for what matters at this passage's learning stage" };

function startLesson() {
  if (app.lesson) return;
  if (!aiAvailable()) {
    coach('Lessons need Claude to run them. Add your Anthropic API key in Settings, then start the lesson again.', { quiet: true, actions: [{ label: 'Open settings', primary: true, fn: () => $('#settings').showModal() }] });
    return;
  }
  stopPlayback(); if (app.act) endAct(false);
  app.lesson = { at: Date.now(), msgs: [], agenda: [], current: -1, activity: null, busy: false, needs: false, minutes: null };
  document.body.classList.add('inlesson');
  renderLesson();
  const n = lessonsLog().length;
  lessonPost(`[App: The student opened a lesson. ${studentProfile() ? 'You have taught them before (see their profile).' : 'This is your first lesson with them.'} ${n ? `This is lesson ${n + 1} on this piece.` : 'This is the first lesson on this piece.'} Greet them and begin.]`);
}

function lessonPost(content) {
  const L = app.lesson; if (!L) return;
  L.msgs.push({ role: 'user', content });
  L.needs = true;
  lessonPump();
}
async function lessonPump() {
  const L = app.lesson;
  if (!L || L.busy) return;
  L.busy = true; renderLesson();
  try {
    while (app.lesson === L && L.needs) {
      L.needs = false;
      const did = [], said = [];
      let bubble = null;
      const onText = ({ text }) => {
        if (!text) return;
        if (app.sample) { bubble ||= addMsg('coach', ''); bubble._bubble.textContent = text; return; } // streaming, shown as it comes
        addMsg('coach', text); said.push(text); speak(text);
      };
      const onTool = (name, input) => did.push(name + ' ' + JSON.stringify(input));
      const out = await askClaude(lessonPrompt(), L.msgs.slice(-40), { tools: lessonTools, onText, onTool, maxTurns: 8, maxTokens: 600 });
      if (app.sample) { if (out) { bubble ||= addMsg('coach', ''); bubble._bubble.textContent = out; said.push(out); speak(out); } else bubble?.remove(); }
      const rec = said.join('\n') + (did.length ? `\n[Tools I used: ${did.join('; ')}]` : '');
      L.msgs.push({ role: 'assistant', content: rec || '(no reply)' });
      app.chat.push({ role: 'assistant', content: said.join('\n') });
    }
  } catch (e) {
    aiError(e);
    if (app.lesson === L) coach(e?.code === 'rate_limited' ? 'Give me a moment, then say something to carry on.' : `I lost the thread for a moment${e?.message ? ' (' + e.message + ')' : ''}. Say or type something to carry on.`, { quiet: true });
  } finally {
    L.busy = false; renderLesson();
  }
}

function lessonPrompt() {
  const L = app.lesson, P = app.piece, J = app.J;
  const prof = studentProfile();
  const past = lessonsLog().slice(-3);
  const hw = homework();
  const mins = Math.round((Date.now() - L.at) / 60000);
  const stages = allStates(P, J, planCtx()).map((x) => `${x.sec.name} (bars ${x.sec.from}-${x.sec.to}): ${x.label}`).join('; ');
  const st = J.declared ? currentStep(plan()) : null;
  const act = L.activity ? `${L.activity.kind}: ${L.activity.label}` : 'none';
  return `You are a piano teacher giving a one-to-one lesson. The student talks to you out loud or types; everything you write is shown in a chat and read aloud. The app you work through shows the score, listens to them play through the microphone, follows them in the score, and reports mistakes by their core cause (a struck-twice note is a repeat, the same wrong note every time a figure returns is a note learned wrong, a run of notes off by the same interval is a hand out of position).

THE PIECE: ${P.composer}, ${P.title}${P.catalog ? ' (' + P.catalog + ')' : ''}${P.keyName ? ', ' + P.keyName.split(':')[0] : ''}, ${P.meter || ''}${P.tempo?.marking ? ', ' + P.tempo.marking : ''}, ${lastBar()} bars. Sections: ${P.sections.map((x) => `${x.name} bars ${x.from}-${x.to}${x.about ? ' (' + x.about + ')' : ''}`).join('; ')}. Goal tempo: eighth note = ${goalBpm()}.
The app can only follow this piece. If they want to work on something else, say the app can't follow that piece yet and offer to work on this one.

RUN THE LESSON LIKE A GOOD TEACHER:
1. Opening. First lesson: find out, one or two questions at a time and conversationally, where they are with this piece (new, partly learned, can play it through), how long they've played and roughly what level, what they're aiming for (learning it, cleaning it up, a performance, exam or recital, and when), and how long they have today. Save it with save_student_profile as soon as you know it. A returning student: greet them, ask how the homework went, and confirm today's aim and time. Don't interrogate: if they volunteer enough, move on.
2. Hear them before you teach, unless the piece is brand new to them: ask them to play the passage they're working on (hear_playthrough). Pick the stop rule to fit the purpose: none for a performance run or to hear the whole thing as it is; big for a working run; lost for a mostly secure piece.
3. Plan: from what you heard and their goal, choose one to three priorities for today and set_lesson_plan. Keep the agenda short and update current as you move on.
4. Teach each priority: say in a sentence what the problem is and why it happens, demonstrate if it helps, then give them the right drill: practice_passage (the app listens and counts clean repetitions; use hands R or L for hands-separate work, method chunks for long passages, backward for a passage that falls apart toward the end or for memorising, a slow tempo_percent while notes are insecure, speed_up_to_goal to build tempo in steps), or guided_exercise for things the app can't check (rhythm variations, blocking chords, playing in their head, saying note names, marking the score). After a drill, check it holds in context with a short hear_playthrough of the surrounding bars.
5. Use the lesson for what needs a teacher: diagnosing, showing how, and checking that a fix works. Repetition that only needs time (dozens of slow clean reps, tempo building over days) goes in homework instead of eating the lesson. Assign homework with assign_homework before the end: specific bars, how, and minutes a day.
6. Performance preparation: include a full run with stops none, as if on stage. Afterwards, first praise what held up and how they recovered, then work on the spots that broke.
7. Watch the clock: they said ${L.minutes ? L.minutes + ' minutes' : 'nothing yet about time'}; ${mins} minutes have passed. Near the end, sum up in two or three sentences, assign homework, and call end_lesson.

MATCH THE STAGE: while notes are being learned, stick to right notes, rhythm and fingering at a slow tempo, and leave dynamics and polish for later. Then continuity and tempo, then musical shaping.

HONESTY: only mention mistakes the app reported. Findings marked unsure may be the app mishearing; if you mention one, say so. The app cannot hear pedaling or see fingering, posture or hand tension: if those come up, say so and tell them what to check themselves. Don't invent research; call teaching advice teacher practice.

ACTIVITIES: hear_playthrough, practice_passage and guided_exercise start something the student does at the piano. Start one at a time. After starting one, end your turn with at most a short cue ("Go ahead when you're ready."). The result arrives later as a message beginning [App: ...]. Messages beginning [App: ...] come from the app, not the student; never quote them back. If the student talks while an activity is running, answer briefly; use stop_activity if they want to stop or change plans. demonstrate plays bars through the speaker and waits until it finishes, so you can keep going after it.

HOW TO TALK: you are speaking, so write the way a teacher talks: warm, direct, one to three short sentences per message, no lists, no markdown, no emoji. Say bars as "bar 12" or "bars 12 to 16". Ask one question at a time. Use the student's words for their goal.

THE STUDENT: ${prof ? JSON.stringify(prof) : 'nothing saved yet'}.
Their goal for this piece: ${J.lessonGoal ? JSON.stringify(J.lessonGoal) : 'not saved yet'}.
Where they said they are: ${J.declared ? ({ new: 'new to the piece', some: 'partly into the piece', comfortable: 'able to play it through' })[J.declared] : 'not asked yet'}.
Section stages, from what the app has heard: ${stages}.
The app's step-by-step learning plan (for reference; you don't have to follow it): ${st ? st.title + ' — ' + st.how : 'not started'}.
Past lessons on this piece: ${past.length ? past.map((x) => `${new Date(x.at).toDateString()}: ${x.notes || x.summary}`).join(' | ') : 'none'}.
Homework from last time: ${hw.length ? hw.map((h) => `${h.title}${h.bars ? ' (bars ' + h.bars + ')' : ''}: ${h.how}${h.minutes_per_day ? ', ' + h.minutes_per_day + ' min a day' : ''}`).join(' | ') : 'none'}.
Today's agenda: ${L.agenda.length ? L.agenda.map((a, i) => `${i === L.current ? '>> ' : ''}${i + 1}. ${a}`).join('; ') : 'not set yet'}.
Activity running now: ${act}.
Latest take this lesson: ${L.lastTake ? takeBrief(L.lastTake) : 'none yet'}.`;
}

// ---- what the teacher can do ----
function activityRunning() { return app.lesson?.activity && ['playthrough', 'practice'].includes(app.lesson.activity.kind); }
function busyMsg() { return `Not started: an activity is still running (${app.lesson.activity.label}). Wait for its result, or call stop_activity first.`; }
function closeGuided() { const a = app.lesson?.activity; if (a?.kind === 'guided') { a.card?.querySelector('.actions')?.remove(); app.lesson.activity = null; } }
function rangeOf(from_bar, to_bar) {
  const from = clampBar(from_bar, 1), to = Math.max(from, clampBar(to_bar, lastBar()));
  return { from, to, ...ubarsFor(from, to) };
}

const lessonTools = [
  { name: 'save_student_profile', description: 'Save what you learned about the student, so later lessons remember it. Call it as soon as you know some of it; later calls add to or update earlier ones.',
    inputSchema: { type: 'object', properties: {
      level: { type: 'string', description: 'their level in their own words or yours, e.g. "intermediate, about grade 5"' },
      experience: { type: 'string', description: 'how long they have played, lessons before, etc.' },
      where_with_piece: { type: 'string', enum: ['new', 'some', 'comfortable'], description: 'new to it, worked on parts, or can play it through' },
      goal: { type: 'string', description: 'what they want from this piece, in their words' },
      deadline: { type: 'string', description: 'performance, exam or recital date if any' },
      goal_tempo_eighth_bpm: { type: 'integer', description: 'the tempo they are aiming for, eighth notes per minute, if they or you set one' },
      minutes_today: { type: 'integer', description: 'how long they have for today\'s lesson' },
      notes: { type: 'string', description: 'anything else worth remembering about them (how they like to work, physical issues they mentioned, etc.)' } } },
    execute: async (x) => {
      const L = app.lesson;
      const prof = { ...(studentProfile() || {}) };
      for (const k of ['level', 'experience', 'notes']) if (x[k]) prof[k] = x[k];
      store.set('student', prof);
      if (x.where_with_piece) app.J.declared = x.where_with_piece;
      if (x.goal || x.deadline) app.J.lessonGoal = { ...(app.J.lessonGoal || {}), ...(x.goal ? { goal: x.goal } : {}), ...(x.deadline ? { deadline: x.deadline } : {}) };
      if (x.goal_tempo_eighth_bpm) app.J.goalBpm = Math.max(30, Math.min(400, x.goal_tempo_eighth_bpm));
      saveJ();
      if (x.minutes_today && L) L.minutes = x.minutes_today;
      renderLesson();
      return 'Saved.';
    } },
  { name: 'set_lesson_plan', description: 'Set or update today\'s agenda, shown to the student beside the chat. items: the plan (short phrases, e.g. "Hear the A section", "Fix the left-hand jump in bars 12-13", "Run it as a performance"). current: index (0-based) of the item you are on now. Call again with just current when you move on.',
    inputSchema: { type: 'object', properties: { items: { type: 'array', items: { type: 'string' } }, current: { type: 'integer' } } },
    execute: async ({ items, current }) => { const L = app.lesson; if (items?.length) L.agenda = items.slice(0, 8); if (current != null) L.current = current; else if (items?.length && L.current < 0) L.current = 0; renderLesson(); return 'Agenda: ' + L.agenda.map((a, i) => (i === L.current ? '>> ' : '') + a).join('; '); } },
  { name: 'hear_playthrough', description: 'Listen to the student play bars from_bar to to_bar (omit to_bar for the end of the piece). stops: none (a performance run: never interrupt), big (stop only for serious mistakes), every (stop for most mistakes), lost (only if they break down or get lost), stage (what matters at this passage\'s learning stage). The app follows them in the score, and the result (what it heard, and where it stopped them if it did) arrives as an [App: ...] message.',
    inputSchema: { type: 'object', properties: { from_bar: { type: 'integer' }, to_bar: { type: 'integer' }, stops: { type: 'string', enum: ['none', 'big', 'every', 'lost', 'stage'] }, purpose: { type: 'string', description: 'why you want to hear it, e.g. "first hearing", "check the fix holds", "performance run"' } }, required: ['from_bar', 'stops'] },
    execute: async ({ from_bar, to_bar, stops, purpose }) => {
      const L = app.lesson;
      if (activityRunning()) return busyMsg();
      closeGuided();
      if (app.liveOK === false) return 'The microphone is not available on this device. Ask the student to record themselves playing those bars and upload it with the upload button; the result will arrive as a message.';
      const R = rangeOf(from_bar, to_bar);
      const whole = R.to >= lastBar();
      const phrase = whole ? null : { startU: R.startU, endU: R.endU, ...chunkBars(R) };
      const label = `${stops === 'none' ? 'Performance run' : 'Playing'}: bars ${R.from}–${R.to}`;
      const a = (L.activity = { kind: 'playthrough', label, ...R, stops, purpose });
      renderLesson();
      (async () => {
        await speechChain; await sleep(250);
        if (app.lesson?.activity !== a) return;
        if (prac) await stopPractice(true);
        app.lessonStops = stops;
        setStart(R.from > 1 ? R.from : null);
        showRange(R.from, R.to);
        await startLive(phrase);
        if (!live?.on && app.lesson?.activity === a) { L.activity = null; app.lessonStops = null; renderLesson(); lessonPost('[App: The microphone could not start, so nothing was heard. Suggest they allow microphone access, or record and upload instead.]'); }
      })();
      return `Listening for bars ${R.from} to ${R.to} (${STOPS_TXT[stops]}). End your turn now with a short cue; the result will arrive as a message.`;
    } },
  { name: 'practice_passage', description: 'A practice loop the app runs and listens to: it plays the passage once at the practice tempo, then clicks a metronome while the student plays it again and again, checking every try and counting clean ones in a row. Misses make it slower, then shorter, then one hand at a time; hands come back together once secure. The result arrives as an [App: ...] message.',
    inputSchema: { type: 'object', properties: {
      from_bar: { type: 'integer' }, to_bar: { type: 'integer' },
      hands: { type: 'string', enum: ['both', 'R', 'L'] },
      tempo_percent: { type: 'integer', minimum: 30, maximum: 110, description: 'starting tempo as a percent of the goal tempo (60-70 for notes still being learned)' },
      clean_reps: { type: 'integer', minimum: 1, maximum: 6, description: 'clean tries in a row needed (default 3)' },
      method: { type: 'string', enum: ['whole', 'chunks', 'backward'], description: 'whole: the passage as one; chunks: 4 bars at a time, then the whole; backward: the last bar, then the last two, and so on back to the start' },
      speed_up_to_goal: { type: 'boolean', description: 'after each success, raise the click 10% until the goal tempo' },
      focus: { type: 'string', description: 'a few words shown on the practice card, e.g. "Left-hand jump"' } },
      required: ['from_bar', 'to_bar'] },
    execute: async ({ from_bar, to_bar, hands = 'both', tempo_percent = 70, clean_reps = 3, method = 'whole', speed_up_to_goal = false, focus }) => {
      const L = app.lesson;
      if (activityRunning()) return busyMsg();
      closeGuided();
      if (app.liveOK === false) return 'The microphone is not available on this device, so the app cannot run a practice loop. Give the exercise as homework or a guided_exercise instead.';
      const R = rangeOf(from_bar, to_bar);
      let chunks = [[R.startU, R.endU]];
      if (method === 'chunks' && R.endU - R.startU >= 4) { chunks = []; for (let x = R.startU; x <= R.endU; x += 4) chunks.push([x, Math.min(R.endU, x + 3)]); if (chunks.length > 1 && chunks[chunks.length - 1][1] - chunks[chunks.length - 1][0] < 1) { chunks.pop(); chunks[chunks.length - 1][1] = R.endU; } if (chunks.length > 1) chunks.push([R.startU, R.endU]); }
      if (method === 'backward') { chunks = []; const n = R.endU - R.startU + 1, step = n > 8 ? 2 : 1; for (let x = R.endU; x > R.startU; x -= step) chunks.push([x, R.endU]); chunks.push([R.startU, R.endU]); }
      const label = `${focus || 'Practice'}: bars ${R.from}–${R.to}${hands !== 'both' ? (hands === 'R' ? ', right hand' : ', left hand') : ''}`;
      const a = (L.activity = { kind: 'practice', label, ...R, hands });
      renderLesson();
      (async () => {
        await speechChain; await sleep(250);
        if (app.lesson?.activity !== a) return;
        if (live?.on) { app.lesson.discard = true; await stopLive('user'); }
        practice({ ubar: R.startU, bar: R.from }, { startU: R.startU, endU: R.endU, hands, pct: tempo_percent / 100, need: clean_reps,
          lesson: { chunks, ramp: speed_up_to_goal, title: focus, cb: (res) => lessonPracticeDone(a, res) } });
      })();
      return `Practice loop starting on bars ${R.from} to ${R.to}${hands !== 'both' ? ' (' + (hands === 'R' ? 'right' : 'left') + ' hand)' : ''} at eighth note = ${eighthBpm(goalSpw() / (tempo_percent / 100))}${chunks.length > 1 ? `, in ${chunks.length} steps` : ''}. End your turn now with a short cue; the result will arrive as a message.`;
    } },
  { name: 'guided_exercise', description: 'Give the student an exercise the app cannot check by listening (rhythm variations, blocking chords, playing it in their head, saying note names, marking fingering or breaths in the score, listening to a recording). It shows a card with your instructions and a Done button; when they tap it, an [App: ...] message tells you.',
    inputSchema: { type: 'object', properties: { title: { type: 'string' }, instructions: { type: 'string', description: 'what to do, step by step, in plain sentences' }, from_bar: { type: 'integer' }, to_bar: { type: 'integer' } }, required: ['title', 'instructions'] },
    execute: async ({ title, instructions, from_bar, to_bar }) => {
      const L = app.lesson;
      if (activityRunning()) return busyMsg();
      closeGuided();
      const a = (L.activity = { kind: 'guided', label: title });
      const card = addMsg('coach lessoncard', '');
      const b = card._bubble; b.replaceChildren();
      b.appendChild(el('div', 'kicker', 'Exercise' + (from_bar ? ` · bars ${from_bar}–${to_bar || from_bar}` : '')));
      b.appendChild(el('div', 'big', title));
      b.appendChild(el('p', '', instructions));
      card.appendChild(actionsRow([{ label: 'Done', primary: true, fn: () => { if (app.lesson?.activity !== a) return; closeGuided(); renderLesson(); addMsg('student', 'Done.'); lessonPost(`[App: The student tapped Done on the exercise "${title}".]`); } }]));
      a.card = card;
      if (from_bar) showRange(clampBar(from_bar, 1), clampBar(to_bar || from_bar, 1));
      renderLesson();
      return 'Exercise card shown. End your turn; you will hear when they tap Done (or they may just tell you).';
    } },
  { name: 'demonstrate', description: 'Play bars through the speaker with the notes lit up in the score, then return when it has finished. mode: correct (as written), slow (at speed_percent, default 60), compare (the student\'s own last recording of those bars, then the score).',
    inputSchema: { type: 'object', properties: { from_bar: { type: 'integer' }, to_bar: { type: 'integer' }, mode: { type: 'string', enum: ['correct', 'slow', 'compare'] }, hands: { type: 'string', enum: ['both', 'R', 'L'] }, speed_percent: { type: 'integer', minimum: 30, maximum: 120 } }, required: ['from_bar', 'to_bar', 'mode'] },
    execute: async ({ from_bar, to_bar, mode, hands = 'both', speed_percent }) => {
      if (activityRunning()) return busyMsg();
      const R = rangeOf(from_bar, to_bar);
      if (R.endU - R.startU > 11) return 'That is too long to demonstrate; pick 12 bars or fewer.';
      if (mode === 'compare' && !app.take?.audio) return 'There is no recording of the student yet; use correct or slow.';
      await speechChain;
      const pct = speed_percent ? speed_percent / 100 : mode === 'slow' ? 0.6 : 1;
      const W = await playPhrase(R.startU, mode, { startU: R.startU, endU: R.endU, pct, repeats: 1, hands, spw: goalSpw() });
      const ms = (W.durationSec || 3) * 1000;
      for (let t = 0; t < ms + 400 && playing; t += 200) await sleep(200);
      return `Played bars ${W.fromBar} to ${W.toBar} (${mode}${hands !== 'both' ? ', ' + (hands === 'R' ? 'right' : 'left') + ' hand' : ''}).`;
    } },
  { name: 'show_bars', description: 'Highlight bars in the score and scroll to them, e.g. while you explain something.',
    inputSchema: { type: 'object', properties: { from_bar: { type: 'integer' }, to_bar: { type: 'integer' } }, required: ['from_bar'] },
    execute: async ({ from_bar, to_bar }) => { const a = clampBar(from_bar, 1), b = Math.max(a, clampBar(to_bar || from_bar, a)); showRange(a, b); return `Showing bars ${a} to ${b}.`; } },
  { name: 'stop_activity', description: 'Stop whatever the student is doing now (listening, practice loop, exercise card) without reporting a result, e.g. when they want to change plans.',
    inputSchema: { type: 'object', properties: {} },
    execute: async () => { const had = app.lesson.activity?.label; await lessonStopAll(); return had ? 'Stopped: ' + had : 'Nothing was running.'; } },
  { name: 'assign_homework', description: 'Assign practice for the days until the next lesson. Replaces any earlier homework. Shown to the student and remembered for next lesson.',
    inputSchema: { type: 'object', properties: { items: { type: 'array', items: { type: 'object', properties: { title: { type: 'string' }, bars: { type: 'string', description: 'e.g. "12-16"' }, how: { type: 'string', description: 'exactly how to practice it' }, minutes_per_day: { type: 'integer' } }, required: ['title', 'how'] } } }, required: ['items'] },
    execute: async ({ items }) => {
      const hw = items.slice(0, 6).map((h) => ({ ...h, at: Date.now() }));
      store.set('homework', hw);
      const card = addMsg('coach lessoncard', '');
      const b = card._bubble; b.replaceChildren();
      b.appendChild(el('div', 'kicker', 'Homework'));
      for (const h of hw) { const r = el('div', 'hw'); r.appendChild(el('b', '', h.title + (h.bars ? ` · bars ${h.bars}` : '') + (h.minutes_per_day ? ` · ${h.minutes_per_day} min a day` : ''))); r.appendChild(el('p', '', h.how)); b.appendChild(r); }
      renderLesson();
      return 'Homework saved and shown.';
    } },
  { name: 'end_lesson', description: 'End the lesson after you have summed up and assigned homework. Saves your notes for the next lesson.',
    inputSchema: { type: 'object', properties: { summary_for_student: { type: 'string', description: 'two or three sentences: what you worked on, what improved, what to focus on' }, notes_for_next_lesson: { type: 'string', description: 'notes for yourself: where they are, what worked, what to check first next time' } }, required: ['summary_for_student', 'notes_for_next_lesson'] },
    execute: async ({ summary_for_student, notes_for_next_lesson }) => {
      const L = app.lesson; if (!L) return 'No lesson running.';
      const log = lessonsLog(); log.push({ at: L.at, minutes: Math.round((Date.now() - L.at) / 60000), summary: summary_for_student, notes: notes_for_next_lesson, agenda: L.agenda });
      store.set('lessons', log.slice(-12));
      setTimeout(() => finishLesson(summary_for_student), 50);
      return 'Lesson ended and notes saved. Say goodbye in one short sentence, or nothing if you already did.';
    } },
];

async function lessonStopAll() {
  const L = app.lesson; if (!L) return;
  const a = L.activity; L.activity = null;
  closeGuided();
  if (a?.kind === 'practice' && prac) { if (prac.lesson) prac.lesson.cb = null; await stopPractice(true); }
  if (live?.on) { L.discard = true; await stopLive('user'); }
  app.lessonStops = null;
  renderLesson();
}
function finishLesson(summary) {
  const L = app.lesson; if (!L) return;
  lessonStopAll().then(() => {
    app.lesson = null; app.lessonStops = null;
    document.body.classList.remove('inlesson');
    setStart(null);
    const card = addMsg('coach lessoncard', '');
    const b = card._bubble; b.replaceChildren();
    b.appendChild(el('div', 'kicker', `Lesson finished · ${Math.max(1, Math.round((Date.now() - L.at) / 60000))} min`));
    if (summary) b.appendChild(el('p', '', summary));
    card.appendChild(actionsRow([{ label: 'New lesson', fn: startLesson }]));
    renderLesson(); renderPlan();
  });
}
function endLessonClick() {
  const L = app.lesson; if (!L) return;
  if (L.ending || L.busy && L.endAsked) { finishLesson(null); return; }
  L.ending = true; L.endAsked = true; renderLesson();
  addMsg('student', "Let's stop here for today.");
  lessonPost("[App: The student tapped End lesson. Stop any activity, sum up in two or three sentences, assign homework if you haven't, and call end_lesson.]");
  setTimeout(() => { if (app.lesson === L) { L.ending = false; renderLesson(); } }, 20000); // tapping again then ends at once
}

// a take heard during a lesson goes to the teacher, whatever started it
function lessonNoTake() {
  const L = app.lesson; app.lessonStops = null;
  if (L.discard) { L.discard = false; return; }
  if (L.activity?.kind === 'playthrough') L.activity = null;
  renderLesson();
  lessonPost("[App: The app heard almost no piano (fewer than 4 notes). The device may be too far from the piano, or they didn't start.]");
}
function lessonTakeDone(take, { stopper, reason }) {
  const L = app.lesson; app.lessonStops = null;
  if (L.discard) { L.discard = false; return; }
  const a = L.activity?.kind === 'playthrough' ? L.activity : null;
  if (a) L.activity = null;
  L.lastTake = take;
  renderLesson();
  const cov = take.coverage;
  if (!cov) { lessonPost(`[App: The app could not match what it heard to ${app.piece.title} (too quiet, too far from the microphone, or different music).]`); return; }
  const m = stopper ? take.mistakes.find((x) => x.type === stopper.type && x.bar === stopper.bar) || stopper : null;
  markTake(take, m || undefined);
  const card = addMsg('coach ' + (m ? 'stop' : 'report'), '');
  const b = card._bubble; b.replaceChildren();
  b.appendChild(el('div', 'kicker', (m ? `Stopped at bar ${m.bar} · ` : '') + `Take ${take.id} · bars ${cov.fromBar}–${cov.toBar} · ${Math.round(cov.endT - cov.startT)}s`));
  if (m) { b.appendChild(el('div', 'big', m.label)); b.appendChild(el('p', '', m.text)); }
  const conf = take.mistakes.filter((x) => x.conf >= 0.6 && x.type !== 'self_corrected' && x !== m);
  if (conf.length) b.appendChild(detailsList(`What I heard (${conf.length})`, conf));
  else if (!m) b.appendChild(el('p', 'muted', 'Clean as far as I could hear.'));
  const head = a ? `Result of the playthrough you asked for (bars ${a.from}-${a.to}, ${STOPS_TXT[a.stops]}${a.purpose ? ', purpose: ' + a.purpose : ''})` : 'The student played on their own (not an activity you started)';
  const how = m ? `The app stopped them at bar ${m.bar}: ${m.label}. ${m.text}` : reason === 'user' ? 'The student stopped the listening themselves.' : reason === 'upload' ? 'It came from a recording they uploaded.' : 'They played to the end of the passage, or paused for several seconds.';
  lessonPost(`[App: ${head}. ${how}\n${takeBrief(take)}]`);
}
function pracResult(p, done) {
  const n = p.results.length, ok = p.results.filter(Boolean).length;
  const counts = {}; for (const x of p.misses || []) counts[x] = (counts[x] || 0) + 1;
  const top = Object.entries(counts).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([k, v]) => `${k}${v > 1 ? ' ×' + v : ''}`);
  return { done, tries: n, clean: ok, bars: `${p.fromBar}-${p.toBar}`, hands: p.hands, bpm: eighthBpm(p.goalSpw / p.pct), goal: eighthBpm(p.goalSpw), top };
}
function lessonLevelUp() {
  const P = prac.lesson;
  if (prac.shrunk) { prac.shrunk = false; [prac.startU, prac.endU] = P.chunks[P.idx || 0]; Object.assign(prac, chunkBars(prac)); renderPractice(); pracSay(`That spot is fixed. Now all of bars ${prac.fromBar}–${prac.toBar} again.`); return; }
  if (P.ramp && prac.pct < 0.999) { prac.pct = Math.min(1, prac.pct + 0.1); restartMetronome(); renderPractice(); pracSay(`Clean ${prac.need} times. Click up to ♪ = ${eighthBpm(prac.goalSpw / prac.pct)}.`); return; }
  P.idx = (P.idx || 0) + 1;
  if (P.idx < P.chunks.length) {
    [prac.startU, prac.endU] = P.chunks[P.idx]; Object.assign(prac, chunkBars(prac)); renderPractice(); showRange(prac.fromBar, prac.toBar);
    pracSay(`Good. Now bars ${prac.fromBar}–${prac.toBar}.`); return;
  }
  const cb = P.cb; P.cb = null;
  const res = pracResult(prac, true);
  stopPractice(true).then(() => cb?.(res));
}
function lessonPracticeDone(a, res) {
  const L = app.lesson; if (!L) return;
  if (L.activity === a) L.activity = null;
  renderLesson();
  lessonPost(`[App: Practice loop ${res.done ? 'finished: they reached the goal' : 'stopped before the goal (they tapped Done, or it was stopped)'}. Bars ${res.bars}, ${res.hands === 'both' ? 'hands together' : res.hands === 'R' ? 'right hand' : 'left hand'}, ${res.clean} clean out of ${res.tries} tries, ending at eighth note = ${res.bpm} (goal ${res.goal}).${res.top.length ? ' What went wrong on the missed tries: ' + res.top.join('; ') + '.' : ''}]`);
}

function renderLesson() {
  const box = $('#lesson'); if (!box) return;
  const L = app.lesson;
  if (!talk.active) $('#input').placeholder = placeholder();
  $('#lessonBtn')?.setAttribute('aria-pressed', String(!!L));
  box.replaceChildren();
  if (!L) {
    const hw = homework();
    box.hidden = !hw.length;
    if (hw.length) {
      const d = el('details', 'hwbox'); d.appendChild(el('summary', '', `Your homework (${hw.length})`));
      for (const h of hw) { const r = el('div', 'hw'); r.appendChild(el('b', '', h.title + (h.bars ? ` · bars ${h.bars}` : '') + (h.minutes_per_day ? ` · ${h.minutes_per_day} min a day` : ''))); r.appendChild(el('p', '', h.how)); d.appendChild(r); }
      box.appendChild(d);
    }
    return;
  }
  box.hidden = false;
  const mins = Math.round((Date.now() - L.at) / 60000);
  const top = el('div', 'lrow');
  top.appendChild(el('b', '', 'Lesson'));
  top.appendChild(el('span', 'lmeta', `${mins} min${L.minutes ? ' of ' + L.minutes : ''}`));
  top.appendChild(el('span', 'sp'));
  const end = el('button', 'btn', L.ending ? 'End now' : 'End lesson'); end.type = 'button'; end.onclick = endLessonClick; top.appendChild(end);
  box.appendChild(top);
  const now = el('div', 'lnow', L.busy ? 'Your teacher is thinking…' : L.activity ? L.activity.label : talk.on ? 'Your turn: talk or type' : 'Your turn: type, or tap the mic to talk');
  if (L.busy) now.classList.add('typing');
  box.appendChild(now);
  if (L.agenda.length) {
    const ol = el('ol', 'agenda');
    L.agenda.forEach((t, i) => { const li = el('li', i < L.current ? 'done' : i === L.current ? 'cur' : '', t); ol.appendChild(li); });
    box.appendChild(ol);
  }
}
setInterval(() => { if (app.lesson) renderLesson(); }, 30000);

// ---------- talking with the teacher (speech recognition) ----------
// Talk mode: the mic stays open for the student's voice between turns, and pauses while the teacher
// talks, while the app listens to the piano, and while something plays.
const SRec = window.SpeechRecognition || window.webkitSpeechRecognition;
const talk = { on: false, rec: null, active: false, errs: 0 };
function talkReady() { return talk.on && !live?.on && !prac?.L?.on && !playing && !app.speaking && !document.hidden && !app.lesson?.busy && !app.busy; }
function talkStart() {
  if (!SRec || talk.active || !talkReady()) return;
  const r = new SRec();
  r.lang = 'en-US'; r.interimResults = true; r.continuous = false; r.maxAlternatives = 1;
  let fin = '';
  r.onresult = (e) => { talk.errs = 0; let interim = ''; fin = ''; for (const res of e.results) { if (res.isFinal) fin += res[0].transcript; else interim += res[0].transcript; } $('#input').placeholder = (fin + ' ' + interim).trim() || 'Listening…'; };
  r.onerror = (e) => {
    if (e.error === 'no-speech' || e.error === 'aborted') return;
    if (e.error === 'not-allowed' || e.error === 'service-not-allowed' || ++talk.errs >= 3) { setTalk(false); coach("I can't hear your voice in this browser right now. Type instead, or try Chrome or Safari.", { quiet: true }); }
  };
  r.onend = () => { if (talk.rec === r) { talk.active = false; talk.rec = null; } $('#input').placeholder = placeholder(); const t = fin.trim(); if (t && talk.on) sendChat(t); };
  try { r.start(); talk.rec = r; talk.active = true; } catch { talk.active = false; }
}
function talkStop() { const r = talk.rec; talk.rec = null; talk.active = false; try { r?.abort(); } catch {} }
function setTalk(on) {
  talk.on = on && !!SRec; talk.errs = 0;
  $('#dictate').setAttribute('aria-pressed', String(talk.on));
  if (!talk.on) { talkStop(); stopSpeaking(); }
  $('#input').placeholder = placeholder();
  renderLesson();
}
function placeholder() { return talk.on ? 'Listening… (or type)' : app.lesson ? 'Talk to your teacher…' : 'Ask your coach…'; }
setInterval(() => { if (!talk.on) return; if (talk.active && !talkReady()) talkStop(); else if (!talk.active) talkStart(); }, 350);

// ---------- activities: steps the student does and the app checks ----------
// app.act is the activity in progress: { kind, step, onBar(bar), onTake(take) -> true to hold the usual report, render(box) }
function endAct(done) {
  const a = app.act; app.act = null;
  $('#score').classList.remove('hidescore');
  app.under.querySelectorAll('.selfmark').forEach((r) => r.remove());
  if (a?.kind === 'selfcheck') app.performing = false;
  if (done && a?.step) { app.J.done[a.step.id] = Date.now(); delete app.J.skipped[a.step.id]; saveJ(); afterPlanChange(); }
  else renderPlan();
}
function actPanel(box) {
  const a = app.act;
  const head = el('div', 'phead'); head.appendChild(el('span', 'pk', a.title)); box.appendChild(head);
  a.render(box);
  const stop = el('button', 'btn', 'Stop this activity'); stop.type = 'button'; stop.onclick = () => endAct(false);
  const row = el('div', 'actions'); row.appendChild(stop); box.appendChild(row);
}
function markBar(bar, cls) {
  const B = app.bars[bar]; if (!B) return;
  svgEl('rect', { x: B.x0 - 2.2, y: B.sy0, width: B.x1 - B.x0 + 5, height: B.sy1 - B.sy0, rx: 1, class: cls, 'data-bar': bar }, app.under);
}
function recordingLinks(box) {
  const R = app.piece.recordings || [];
  if (!R.length) return;
  const wrap = el('div', 'recs');
  R.forEach((r, i) => {
    const d = el('div', 'rec');
    d.appendChild(el('b', '', (i === 0 ? 'Start with: ' : 'Then compare: ') + (r.label || r.who)));
    if (r.why) d.appendChild(el('div', 'muted', r.why));
    const L = el('div', 'links');
    for (const [name, url] of [['YouTube', 'https://www.youtube.com/results?search_query='], ['Spotify', 'https://open.spotify.com/search/'], ['Apple Music', 'https://music.apple.com/us/search?term=']]) {
      const a = el('a', '', name); a.href = url + encodeURIComponent(r.q); a.target = '_blank'; a.rel = 'noopener'; L.appendChild(a);
    }
    d.appendChild(L); wrap.appendChild(d);
  });
  box.appendChild(wrap);
}

// tap-the-bar questions: about what you heard, the sections, or the markings
function quizFor(st) {
  const P = app.piece;
  if (st.action.quiz === 'map') return P.sections.slice(1).map((s) => ({ q: `Where does "${s.name}" start? Tap the first bar.`, hint: s.look || s.about, bars: [s.from - 1, s.from, s.from + 1], answer: s.from, explain: `Bar ${s.from}. ${s.about || ''}` }));
  return P[st.action.quiz] || [];
}
function startQuiz(st) {
  const qs = quizFor(st);
  const A = app.act = { kind: 'quiz', step: st, title: st.action.quiz === 'map' ? 'Find the sections' : st.action.quiz === 'shapeQuiz' ? 'Shaping check' : 'Listening check', qs, i: 0, tries: 0, right: 0, fb: null, revealed: false };
  const ask = () => { app.under.querySelectorAll('.barhi,.quizok,.quizno').forEach((r) => r.remove()); A.tries = 0; A.fb = null; A.revealed = false; renderPlan(); speak(A.qs[A.i].q); };
  const next = () => { A.i++; if (A.i < A.qs.length) ask(); else finish(); };
  const finish = () => {
    app.J.quiz = app.J.quiz || {}; app.J.quiz[st.id] = { right: A.right, total: A.qs.length, at: Date.now() };
    const msg = `${A.title}: ${A.right} of ${A.qs.length} found on the first or second try.` + (A.right === A.qs.length ? ' You know your way around the score.' : ' Go back to the ones you missed when you listen next.');
    coach(msg, { quiet: true }); speak(msg); endAct(true);
  };
  A.onBar = (bar) => {
    const Q = A.qs[A.i]; if (A.revealed) return;
    if (Q.bars.includes(bar)) {
      if (A.tries < 2) A.right++;
      markBar(Q.answer, 'quizok'); ensureVisible(Q.answer);
      A.fb = { ok: true, text: `Yes. ${Q.explain}` }; A.revealed = true; renderPlan();
      const idx = A.i;
      speak('Yes. ' + Q.explain).then(() => setTimeout(() => { if (app.act === A && A.i === idx) next(); }, voiceOn() ? 800 : 2500));
    } else {
      A.tries++;
      markBar(bar, 'quizno');
      if (A.tries >= 2) { markBar(Q.answer, 'quizok'); ensureVisible(Q.answer); A.revealed = true; A.fb = { ok: false, text: `It's bar ${Q.answer}. ${Q.explain}` }; speak(`It's bar ${Q.answer}. ${Q.explain}`); }
      else A.fb = { ok: false, text: `Not bar ${bar}. ` + (Q.hint ? `Look for this: ${Q.hint}` : bar < Q.answer ? 'Later in the piece.' : 'Earlier in the piece.') };
      renderPlan();
    }
  };
  A.render = (box) => {
    const Q = A.qs[A.i];
    if (st.action.recordings && A.i === 0 && !A.fb) recordingLinks(box);
    box.appendChild(el('div', 'muted', `Question ${A.i + 1} of ${A.qs.length} · tap a bar in the score`));
    box.appendChild(el('div', 'pt', Q.q));
    if (A.fb) box.appendChild(el('p', A.fb.ok ? 'fb ok' : 'fb no', A.fb.text));
    const B = [];
    if (A.revealed) B.push({ label: A.i + 1 < A.qs.length ? 'Next question' : 'Finish', primary: true, fn: next });
    else B.push({ label: 'Show me', fn: () => { A.tries = 2; markBar(Q.answer, 'quizok'); ensureVisible(Q.answer); A.revealed = true; A.fb = { ok: false, text: `It's bar ${Q.answer}. ${Q.explain}` }; renderPlan(); } });
    box.appendChild(actionsRow(B));
  };
  app.planCollapsed = false;
  ask();
}

// try each hard passage once, slowly, and rank them
function startTryout(st) {
  const secs = st.action.secs.map((id) => app.piece.sections.find((s) => s.id === id));
  const A = app.act = { kind: 'tryout', step: st, title: 'Try the hard passages', i: 0, res: [] };
  const cur = () => { const s = secs[A.i]; return { s, from: s.from, to: Math.min(s.to, s.from + 3) }; };
  A.render = (box) => {
    const c = cur();
    box.appendChild(el('div', 'muted', `Passage ${A.i + 1} of ${secs.length}`));
    box.appendChild(el('div', 'pt', `Bars ${c.from}–${c.to}: sight-read once, slowly, both hands`));
    box.appendChild(el('p', 'ph', `Don't stop to fix anything. Stop playing after bar ${c.to}; I'll check it when you stop.`));
    if (A.last) box.appendChild(el('p', 'fb', A.last));
    box.appendChild(actionsRow([{ label: 'Start', primary: true, fn: async () => { setStart(c.from); await speak(`Bars ${c.from} to ${c.to}. Go when you're ready.`); startLive(); } }]));
  };
  A.onTake = (take) => {
    const c = cur();
    const st2 = Object.values(take.barStats || {}).filter((o) => o.bar >= c.from && o.bar <= c.to);
    const exp = st2.reduce((a, o) => a + o.exp[0] + o.exp[1], 0), hit = st2.reduce((a, o) => a + o.hit[0] + o.hit[1], 0);
    if (!exp || new Set(st2.map((o) => o.bar)).size < 2) { A.last = `I didn't hear bars ${c.from}–${c.to}. Try again, starting at bar ${c.from}.`; renderPlan(); return false; }
    const hes = take.mistakes.filter((m) => m.conf >= 0.6 && m.bar >= c.from && m.bar <= c.to && ['hesitation', 'stop_and_go', 'breakdown', 'restart'].includes(m.type)).length;
    const r = { id: c.s.id, name: c.s.name, from: c.from, to: c.to, acc: hit / exp, hes };
    A.res.push(r); app.J.tryout = app.J.tryout || {}; app.J.tryout[c.s.id] = { acc: r.acc, hes, at: Date.now() }; saveJ();
    A.last = `Bars ${c.from}–${c.to}: about ${Math.round(r.acc * 100)}% of the notes right, ${hes ? hes + ' stop' + (hes > 1 ? 's' : '') : 'no stops'}.`;
    A.i++;
    if (A.i >= secs.length) {
      const worst = [...A.res].sort((a, b) => (a.acc - a.hes * 0.05) - (b.acc - b.hes * 0.05))[0];
      const msg = A.res.map((x) => `Bars ${x.from}–${x.to}: ${Math.round(x.acc * 100)}% of notes, ${x.hes} stop${x.hes === 1 ? '' : 's'}`).join('. ') + `. The one that needs the most work is ${worst.name.toLowerCase()}, bars ${worst.from}–${worst.to}. We'll start on it early.`;
      coach(msg, { quiet: true }); speak(msg); endAct(true);
    } else { renderPlan(); speak(A.last + ` Next: bars ${cur().from} to ${cur().to}.`); }
    return false;
  };
  app.planCollapsed = false; renderPlan(); speak(`Bars ${cur().from} to ${cur().to}. Sight-read them once, slowly.`);
}

// picture it, then play from memory with the score hidden
function startMemory(st) {
  const { from, to } = st.action; const sec = app.piece.sections.find((s) => s.from === from);
  const A = app.act = { kind: 'memory', step: st, title: 'From memory', phase: 'picture' };
  A.render = (box) => {
    if (A.phase === 'picture') {
      box.appendChild(el('div', 'pt', `Picture bars ${from}–${to}`));
      box.appendChild(el('p', 'ph', `Hands off the keys. Read through bars ${from}–${to} and imagine playing them: hear each note, feel each finger. Take two or three minutes. When you can run it in your head without looking, I'll hide the score and you play.`));
      box.appendChild(actionsRow([{ label: 'Hide the score and play', primary: true, fn: async () => { A.phase = 'play'; $('#score').classList.add('hidescore'); setStart(from); renderPlan(); await speak(`Score hidden. Play bars ${from} to ${to}, slowly.`); startLive(); } }]));
    } else {
      box.appendChild(el('div', 'pt', `Play bars ${from}–${to} from memory`));
      if (A.last) box.appendChild(el('p', 'fb', A.last));
      box.appendChild(actionsRow([{ label: 'Show the score', fn: () => $('#score').classList.remove('hidescore') }, ...(A.last ? [{ label: 'Picture it again', primary: true, fn: () => { A.phase = 'picture'; A.last = null; $('#score').classList.remove('hidescore'); renderPlan(); } }] : [])]));
    }
  };
  A.onTake = (take) => {
    $('#score').classList.remove('hidescore');
    const st2 = Object.values(take.barStats || {}).filter((o) => o.bar >= from && o.bar <= to);
    const exp = st2.reduce((a, o) => a + o.exp[0] + o.exp[1], 0), hit = st2.reduce((a, o) => a + o.hit[0] + o.hit[1], 0);
    const covered = new Set(st2.map((o) => o.bar)).size;
    const acc = exp ? hit / exp : 0;
    if (covered >= (to - from + 1) * 0.75 && acc >= 0.8) {
      app.J.memory = app.J.memory || {}; app.J.memory[sec.id] = { acc, at: Date.now() }; saveJ();
      const msg = `From memory: about ${Math.round(acc * 100)}% of the notes. It stuck.`; coach(msg, { quiet: true }); speak(msg); endAct(true);
    } else {
      A.last = covered < (to - from + 1) * 0.75 ? `You got through ${covered} of ${to - from + 1} bars before it stopped. Look at where it broke, picture that part again, and retry.` : `About ${Math.round(acc * 100)}% of the notes. Look at the red notes on the score, picture those bars again, then retry.`;
      speak(A.last); renderPlan();
    }
    return false;
  };
  app.planCollapsed = false; renderPlan(); speak(`Picture bars ${from} to ${to} first. Hands off the keys.`);
}

// play, then say where you think it went wrong, then compare with what I heard
function startSelfcheck(st) {
  const A = app.act = { kind: 'selfcheck', step: st, title: 'Hear yourself', phase: 'play', taps: new Set() };
  app.performing = true;
  A.render = (box) => {
    if (A.phase === 'play') {
      box.appendChild(el('div', 'pt', 'Play the whole piece, no stopping'));
      box.appendChild(el('p', 'ph', `I won't stop you unless you get lost, and I won't show you anything afterwards until you've said where you think it went wrong.`));
      box.appendChild(actionsRow([{ label: 'Start playing', primary: true, fn: () => { setStart(null); startLive(); } }]));
    } else {
      box.appendChild(el('div', 'pt', 'Where did it go wrong?'));
      box.appendChild(el('p', 'ph', `Tap every bar where you heard a slip, a stumble, or something you didn't like. Tap again to unmark. ${A.taps.size ? `Marked: ${[...A.taps].sort((a, b) => a - b).join(', ')}.` : ''}`));
      box.appendChild(actionsRow([{ label: 'Compare with what I heard', primary: true, fn: compare }]));
    }
  };
  A.onBar = (bar) => {
    if (A.phase !== 'tap') return;
    if (A.taps.has(bar)) { A.taps.delete(bar); app.under.querySelectorAll(`.selfmark[data-bar="${bar}"]`).forEach((r) => r.remove()); }
    else { A.taps.add(bar); markBar(bar, 'selfmark'); }
    renderPlan();
  };
  A.onTake = (take) => { A.take = take; A.phase = 'tap'; renderPlan(); speak('Before I show you anything: tap every bar where you think something went wrong, then press compare.'); return true; };
  const compare = async () => {
    const take = A.take;
    const heard = [...new Set(take.mistakes.filter((m) => m.conf >= 0.6 && m.sev >= 0.3 && m.type !== 'self_corrected').map((m) => m.bar))].sort((a, b) => a - b);
    const near = (b, set) => [...set].some((x) => Math.abs(x - b) <= 1);
    const caught = heard.filter((b) => near(b, A.taps)), missed = heard.filter((b) => !near(b, A.taps)), extra = [...A.taps].filter((b) => !near(b, heard)).sort((a, b) => a - b);
    app.J.selfcheck = { caught: caught.length, heard: heard.length, extra: extra.length, at: Date.now() }; saveJ();
    const msg = heard.length
      ? `You caught ${caught.length} of the ${heard.length} places where I heard a problem.` + (missed.length ? ` You didn't notice bar${missed.length > 1 ? 's' : ''} ${missed.join(', ')}: listen for those next time.` : ' You heard every one.') + (extra.length ? ` You also marked bar${extra.length > 1 ? 's' : ''} ${extra.join(', ')}, where I didn't hear a clear mistake: maybe something you didn't like the sound of. Trust your ear there.` : '')
      : `I didn't hear any clear mistakes.` + (extra.length ? ` You marked bar${extra.length > 1 ? 's' : ''} ${extra.join(', ')}: if something there didn't sound how you want, that's worth working on.` : '');
    const tk = A.take;
    endAct(true);
    markTake(tk);
    coach(msg, { quiet: true }); speak(msg);
    await reportTake(tk, { live: true });
  };
  app.planCollapsed = false; renderPlan(); speak('Play the whole piece. I will only stop you if you get lost.');
}

// two sections, back and forth, three clean each time
function startAlternate(st) {
  const [a, b] = st.action.secs.map((id) => app.piece.sections.find((s) => s.id === id));
  const ua = ubarsFor(a.from, a.to), ub = ubarsFor(b.from, b.to);
  const pct = (s) => Math.max(0.5, Math.min(1, ...Array.from({ length: s.to - s.from + 1 }, (_, i) => app.J.bars[s.from + i]?.both || 0.5)));
  practice({ ubar: ua.startU, bar: a.from }, { ...ua, hands: 'both', pct: Math.min(pct(a), pct(b)), plan: { step: st, chunks: [[ua.startU, ua.endU], [ub.startU, ub.endU], [ua.startU, ua.endU], [ub.startU, ub.endU]], alternate: true } });
}

// ---------- settings ----------
function saveSettings() { store.set('settings', app.settings); }
function renderSettings() {
  for (const b of document.querySelectorAll('#level button')) b.setAttribute('aria-pressed', String(b.dataset.v === app.settings.level));
  const box = $('#cats'); box.replaceChildren();
  for (const [k, name] of Object.entries(CATS)) {
    const row = el('label', 'cat'); row.appendChild(el('span', '', name));
    const s = el('select'); s.id = 'cat-' + k;
    for (const [v, t] of [['auto', 'Use level'], ['always', 'Always stop me'], ['never', 'Never stop me']]) { const o = el('option', '', t); o.value = v; if ((app.settings.overrides[k] || 'auto') === v) o.selected = true; s.appendChild(o); }
    s.onchange = () => { app.settings.overrides[k] = s.value; saveSettings(); };
    row.appendChild(s); box.appendChild(row);
  }
  $('#voice').checked = voiceOn();
  $('#stopSound').checked = app.settings.stopSound !== false;
  $('#repeatsOn').checked = app.settings.repeats !== false;
  const t = app.settings.tune?.cents, v = app.settings.vol;
  $('#pianoStatus').textContent = t ? `${Math.abs(t)} cents ${t < 0 ? 'flat' : 'sharp'}, corrected` : 'Standard pitch';
  $('#volStatus').textContent = v?.soft != null && v?.loud != null ? `Calibrated ${when(v.at)} · ${Math.round(v.loud - v.soft)} dB between your pp and ff` : 'Not calibrated: I can\'t tell pp from ff yet';
  const mine = Object.keys(store.get('marks', {})).length;
  const ed = (app.S.score.dynamics || []).length;
  $('#marksStatus').textContent = (mine ? `${mine} of your own, plus the edition's ${ed}` : `The edition's ${ed}. Tap a bar in the score to add your own`);
  $('#tuneRes').textContent = app.settings.tune ? describeTune(t) : '';
  $('#apiKey').value = app.settings.apiKey || '';
  $('#model').value = app.settings.model || 'claude-sonnet-5-5';
  $('#devToggle').checked = !!app.dev;
  $('#aiRow').hidden = !!app.sample;
  $('#levelNote').textContent = { auto: 'Matches where you are with each passage: while you learn the notes I only stop you for notes learned wrong and getting lost; once the notes are in, for stops and restarts too; at tempo, for anything serious.', strict: 'Stops you for wrong notes, missed accidentals, restarts and rhythm slips.', balanced: 'Stops you for notes learned wrong, hand shifts, lost places and breakdowns. Everything else waits for the end.', flow: 'Only stops you if you break down or get lost. Everything else waits for the end.' }[app.settings.level];
}

// ---------- modes ----------
function setMode(m) {
  document.body.dataset.mode = m;
  const b = $('#listen');
  b.textContent = m === 'live' ? 'Stop' : m === 'working' ? 'Working…' : app.liveOK === false ? 'Record' : app.startBar ? `Listen from bar ${app.startBar}` : 'Listen';
  b.disabled = m === 'working';
}
function setPlayUI(label) { const p = $('#playing'); if (label) { p.hidden = false; $('#playingLabel').textContent = label; } else p.hidden = true; }
function listen() {
  outCtx(); // unlock sound now (a tap), so the stop chime can play later
  if (prac) { stopPractice(); return; }
  if (live?.on) { stopLive('user'); return; }
  if (app.liveOK === false) { $('#file').click(); return; }
  startLive();
}

// ---------- set up for this piano: tuning and soft/loud ----------
async function recordClip(seconds, meter) {
  const L = new LiveListener(null, { onLevel: (rms) => { if (meter) meter.style.width = Math.min(100, Math.round(Math.sqrt(rms) * 260)) + '%'; } });
  await L.start();
  await new Promise((r) => setTimeout(r, seconds * 1000));
  const { audio } = await L.stop();
  if (meter) meter.style.width = '0%';
  return audio;
}
function when(ts) {
  if (!ts) return 'earlier';
  const d = new Date(ts), now = new Date();
  const time = d.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
  return d.toDateString() === now.toDateString() ? `today at ${time}` : `${d.toLocaleDateString([], { month: 'short', day: 'numeric' })} at ${time}`;
}
function openCal(which) {
  $('#settings').close?.();
  $('#calTuneSec').hidden = which === 'vol'; $('#calVolSec').hidden = which === 'tune';
  $('#calTitle').textContent = which === 'vol' ? 'Calibrate soft & loud' : which === 'tune' ? 'Quick tune' : 'Set up for your piano';
  $('#calDlg').showModal();
}
function describeTune(c) {
  if (c == null) return 'Standard pitch (A = 440 Hz).';
  const a = Math.abs(c);
  if (a < 6) return `Your piano is in tune (${c > 0 ? '+' : ''}${c} cents). No correction needed.`;
  return `Your piano is ${a} cents ${c < 0 ? 'flat' : 'sharp'}${a >= 35 ? ' (close to half a semitone)' : ''}. I'll correct for it.`;
}
async function calTune() {
  const b = $('#calTune'); b.disabled = true; b.textContent = 'Listening… hold the A';
  try {
    const audio = await recordClip(3.2, $('#meterTune'));
    const c = measureHeldNote(audio, SR, 69);
    if (c == null || Math.abs(c) > 100) { $('#tuneRes').textContent = "I couldn't hear a clear A. Play the A above middle C firmly, hold it, and try again."; return; }
    app.settings.tune = { cents: c, at: Date.now() }; saveSettings(); renderSettings();
    $('#tuneRes').textContent = describeTune(c);
  } catch (e) { $('#tuneRes').textContent = "I couldn't use the microphone. Allow microphone access and try again."; }
  finally { b.disabled = false; b.textContent = 'Listen for the A'; }
}
async function calVol(which) {
  const b = which === 'soft' ? $('#calSoft') : $('#calLoud'), label = b.textContent;
  b.disabled = true; b.textContent = which === 'soft' ? 'Play softly…' : 'Play loudly…';
  try {
    const audio = await recordClip(5, $('#meterVol'));
    b.textContent = 'Measuring…';
    const notes = await transcribe(audio);
    measureLevels(audio, SR, notes, cents());
    const dbs = notes.map((n) => n.db).filter((x) => x > -100).sort((a, b) => a - b);
    if (dbs.length < 4) { $('#volRes').textContent = "I didn't hear enough notes. Play a few bars, then try again."; return; }
    const v = (app.settings.vol ||= {});
    v[which] = dbs[dbs.length >> 1]; v.at = Date.now(); saveSettings();
    if (v.soft != null && v.loud != null) {
      const range = v.loud - v.soft;
      $('#volRes').textContent = range < 6 ? `Your pp and ff only differ by ${range.toFixed(0)} dB from here. Move the device closer to the piano, or play the soft one softer, and record both again.` : range < 0 ? 'Your pp came out louder than your ff. Record both again.' : `Calibrated: ${range.toFixed(0)} dB between your pp and your ff. From now on I'll tell you when a passage doesn't match its marking.`;
    } else $('#volRes').textContent = which === 'soft' ? 'Your pp is saved. Now record your ff.' : 'Your ff is saved. Now record your pp.';
    renderSettings();
  } catch (e) { console.error(e); $('#volRes').textContent = "I couldn't use the microphone. Allow microphone access and try again."; }
  finally { b.disabled = false; b.textContent = label; }
}
function suggestTuning(take) {
  const r = take.tuneResidual;
  if (r == null || Math.abs(r) < 20 || app.tuneSuggested) return;
  app.tuneSuggested = true;
  const est = cents() + r;
  coach(`Your piano sounds about ${Math.abs(Math.round(est))} cents ${est < 0 ? 'flat' : 'sharp'} compared to what I'm assuming. That makes some right notes sound wrong to me. Run a quick tune so I hear it correctly.`, {
    actions: [{ label: 'Quick tune', primary: true, fn: () => openCal('vol') },
      ...(Math.abs(est) <= 45 ? [{ label: `Use ${Math.round(est)} cents`, fn: () => { app.settings.tune = { cents: Math.round(est), at: Date.now(), auto: true }; saveSettings(); renderSettings(); coach(describeTune(Math.round(est)) + ' Play it again and the false wrong notes should be gone.', { quiet: true }); } }] : [])] });
}

// ---------- choosing where to start ----------
function barAt(evt) {
  const pt = app.svg.createSVGPoint(); pt.x = evt.clientX; pt.y = evt.clientY;
  const p = pt.matrixTransform(app.svg.getScreenCTM().inverse());
  let best = null;
  for (const [n, b] of Object.entries(app.bars)) if (p.y >= b.sy0 && p.y <= b.sy1 && p.x >= b.x0 - 2.5 && p.x <= b.x1 + 3) best = +n;
  return best;
}
function setStart(bar) {
  app.startBar = bar;
  app.under.querySelectorAll('.barstart').forEach((x) => x.remove());
  if (bar) showBar(bar, false, 'barstart');
  $('#startChip').hidden = !bar; $('#startHere').hidden = true;
  if (bar) $('#startLabel').textContent = `Starting at bar ${bar}`;
  setMode(document.body.dataset.mode);
}
function drawMarks() {
  app.layer.parentNode && app.svg.querySelectorAll('.dynmark').forEach((x) => x.remove());
  const marks = dynamicMarks(app.S, store.get('marks', {}));
  for (const m of marks) {
    if (!m.user) continue;
    const b = app.bars[m.from]; if (!b) continue;
    const t = svgEl('text', { x: b.x0 - 1.5, y: b.sy1 - 0.6, class: 'dynmark' }, app.svg);
    t.textContent = m.mark;
  }
  renderSettings();
}
function offerStart(bar) {
  if (live?.on) return;
  const sel = $('#markSel'); sel.value = '';
  sel.onchange = () => {
    const marks = store.get('marks', {});
    if (sel.value === '-') delete marks[bar]; else if (sel.value) marks[bar] = sel.value;
    store.set('marks', marks); drawMarks();
    coach(sel.value === '-' ? `Removed your marking at bar ${bar}.` : `Bar ${bar} is now marked ${sel.value}. It holds until your next marking or the end of the section.` + (app.settings.vol?.loud != null ? '' : ' Calibrate soft & loud in settings so I can check it.'), { quiet: true });
    sel.value = '';
  };
  $('#startChip').hidden = false; $('#startHere').hidden = false;
  $('#startLabel').replaceChildren(document.createTextNode('Bar '), el('b', '', String(bar)));
  $('#startHere').onclick = () => { setStart(bar); if (app.liveOK !== false) startLive(); else coach(`Start your recording at bar ${bar}.`, { quiet: true }); };
}

// ---------- developer view: timing, and saving takes to send back for debugging ----------
function devTick(take) {
  if (!app.dev) return;
  const L = live, st = L?.stats || take?.liveStats || app.take?.liveStats;
  const med = (a) => (a && a.length ? [...a].sort((x, y) => x - y)[a.length >> 1] : null);
  const parts = [];
  if (L?.on) parts.push(`Listening ${L.time.toFixed(1)} s · ${L.notes.length} notes`);
  if (st) {
    const inf = med(st.inferMs), lag = med(st.lagMs);
    if (inf != null) parts.push(`model ${Math.round(inf)} ms/window`);
    if (lag != null) parts.push(`notes reach the app ${Math.round(lag)} ms after they're played`);
  }
  const an = L?.analyseMs ?? take?.liveStats?.analyseMs; if (an != null) parts.push(`analysis ${Math.round(an)} ms`);
  const si = L?.stopInfo || take?.liveStats?.stopInfo; if (si) parts.push(`last stop ${si.delay.toFixed(2)} s after the mistake (${si.m?.type || si.type}, bar ${si.m?.bar || si.bar})`);
  parts.push(`backend ${tf.getBackend()}`);
  $('#devStats').textContent = parts.join(' · ');
}
function download(blob, name) { const a = document.createElement('a'); a.href = URL.createObjectURL(blob); a.download = name; document.body.appendChild(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 5000); }
function saveTake() {
  const t = app.take; if (!t) { coach('Play something first, then save the take.', { quiet: true }); return; }
  const stamp = new Date(t.at).toISOString().replace(/[:.]/g, '-').slice(0, 19);
  download(encodeWav(t.audio), `${app.pieceId}-take-${stamp}.wav`);
  const strip = (m) => ({ type: m.type, bar: m.bar, ubar: m.ubar, t: m.t, sev: m.sev, conf: m.conf, text: m.text, played: m.played, keys: m.keys });
  const json = { version: VERSION, piece: app.pieceId, at: t.at, kind: t.kind, ua: navigator.userAgent, settings: { ...app.settings, apiKey: undefined }, coverage: t.coverage, spw: t.spw, liveStats: t.liveStats,
    notes: t.notes.map((n) => ({ on: +n.on.toFixed(3), off: +n.off.toFixed(3), p: n.p, v: +n.v.toFixed(3), db: n.db != null ? +n.db.toFixed(1) : null })), mistakes: t.mistakes.map(strip) };
  setTimeout(() => download(new Blob([JSON.stringify(json, null, 1)], { type: 'application/json' }), `${app.pieceId}-take-${stamp}.json`), 400);
}

// ---------- pieces ----------
function openPieces() {
  const box = $('#pieceList'); box.replaceChildren();
  for (const p of app.pieces) {
    const b = el('button', 'piece' + (p.id === app.pieceId ? ' on' : '')); b.type = 'button';
    const d = el('div'); d.appendChild(el('b', '', p.title)); d.appendChild(el('br')); d.appendChild(el('span', 'muted', `${p.composer}, ${p.catalog} · ${p.bars} bars`));
    b.appendChild(d); b.appendChild(el('span', 'tag', p.id === app.pieceId ? 'Open' : 'Ready'));
    b.onclick = () => { if (p.id === app.pieceId) { $('#piecesDlg').close(); return; } store.set('piece', p.id); location.href = location.pathname + '?piece=' + p.id; };
    box.appendChild(b);
  }
  $('#pieceSource').textContent = app.piece?.source ? `Score for ${app.piece.title}: ${app.piece.source}.` : '';
  $('#piecesDlg').showModal();
}

// ---------- boot ----------
async function boot() {
  // 0.5 fixed repeats being misread as wrong notes: forget wrong-note history recorded before that
  if ((store.get('ver', '0') || '0') < '0.5') store.set('ctx', {});
  // 0.8 added "match my stage" and makes it the default
  if ((store.get('ver', '0') || '0') < '0.8') { app.settings.level = 'auto'; saveSettings(); }
  store.set('ver', VERSION);
  const want = new URLSearchParams(location.search).get('piece');
  if (new URLSearchParams(location.search).has('debug')) window.__app = app; // for the browser tests
  app.pieces = await fetch('pieces/index.json').then((r) => r.json()).catch(() => [{ id: 'fur-elise', title: 'Für Elise' }]);
  app.pieceId = app.pieces.some((p) => p.id === want) ? want : app.pieces.some((p) => p.id === store.get('piece')) ? store.get('piece') : app.pieces[0].id;
  store.set('piece', app.pieceId);
  app.J = store.get('journey', null) || newJourney();
  app.dev = /[?&#]dev\b/.test(location.href) || store.get('dev', false);
  document.body.classList.toggle('dev', app.dev);
  $('#ver').textContent = 'v' + VERSION;
  await loadScore();
  renderSettings();
  drawMarks();
  app.liveOK = !!(navigator.mediaDevices?.getUserMedia) && !(window.self !== window.top && !document.featurePolicy?.allowsFeature?.('microphone'));
  document.body.classList.toggle('nolive', app.liveOK === false);
  setMode('idle');
  $('#listen').onclick = listen;
  $('#file').onchange = (e) => { const f = e.target.files[0]; e.target.value = ''; const ph = app.pendingPhrase; app.pendingPhrase = null; handleFile(f, ph); };
  $('#upload').onclick = () => $('#file').click();
  $('#form').onsubmit = (e) => { e.preventDefault(); const v = $('#input').value; $('#input').value = ''; sendChat(v); };
  $('#stopPlay').onclick = stopPlayback;
  $('#gear').onclick = () => $('#settings').showModal();
  $('#closeSettings').onclick = () => $('#settings').close();
  for (const b of document.querySelectorAll('#level button')) b.onclick = () => { app.settings.level = b.dataset.v; saveSettings(); renderSettings(); };
  $('#voice').onchange = (e) => { app.settings.voice = e.target.checked; app.settings.speak = false; saveSettings(); if (e.target.checked) speak("I'll talk you through mistakes and practice. You can keep your hands on the keys."); else stopSpeaking(); };
  $('#apiKey').onchange = (e) => { app.settings.apiKey = e.target.value.trim(); saveSettings(); };
  $('#model').onchange = (e) => { app.settings.model = e.target.value; saveSettings(); };
  $('#devToggle').onchange = (e) => { app.dev = e.target.checked; store.set('dev', app.dev); document.body.classList.toggle('dev', app.dev); devTick(); };
  $('#saveTake').onclick = saveTake;
  $('#stopSound').onchange = (e) => { app.settings.stopSound = e.target.checked; saveSettings(); if (e.target.checked) chime(); };
  $('#openCal').onclick = () => openCal('tune');
  $('#openVol').onclick = () => openCal('vol');
  $('#pracSlower').onclick = () => { if (!prac) return; prac.pct = Math.max(0.4, prac.pct - 0.1); prac.streak = 0; restartMetronome(); renderPractice(); };
  $('#pracFaster').onclick = () => { if (!prac) return; prac.pct = Math.min(1.1, prac.pct + 0.1); prac.streak = 0; restartMetronome(); renderPractice(); };
  $('#pracHear').onclick = () => { if (prac) playChunk(false); };
  $('#pracHands').onchange = (e) => { if (!prac) return; prac.hands = e.target.value; prac.streak = 0; renderPractice(); };
  $('#pracClick').onclick = () => { if (!prac) return; prac.metro = !prac.metro; app.settings.metro = prac.metro; saveSettings(); prac.metro ? startMetronome() : stopMetronome(); renderPractice(); };
  $('#pracDone').onclick = () => stopPractice();
  $('#repeatsOn').onchange = (e) => { app.settings.repeats = e.target.checked; saveSettings(); };
  $('#clearMarks').onclick = () => { store.set('marks', {}); drawMarks(); };
  $('#closeCal').onclick = () => $('#calDlg').close();
  $('#calTune').onclick = calTune;
  $('#calTuneReset').onclick = () => { app.settings.tune = null; saveSettings(); renderSettings(); $('#tuneRes').textContent = describeTune(null); };
  $('#calSoft').onclick = () => calVol('soft');
  $('#calLoud').onclick = () => calVol('loud');
  $('#startAuto').onclick = () => { setStart(null); $('#startChip').hidden = true; };
  $('#pieces').onclick = openPieces;
  $('#planBtn').onclick = openPlan;
  $('#lessonBtn').onclick = () => (app.lesson ? endLessonClick() : startLesson());
  if (SRec) { const b = $('#dictate'); b.hidden = false; b.title = 'Talk to your teacher'; b.onclick = () => setTalk(!talk.on); }
  $('#closePlan').onclick = () => $('#planDlg').close();
  $('#closePieces').onclick = () => $('#piecesDlg').close();
  $('#score').addEventListener('click', (e) => {
    // a marked mistake: show it; anywhere else on a bar: offer to start there
    const g = e.target.closest('.nh');
    const ev = g && app.S.ev.find((x) => 'n' + x.k === g.id);
    const m = ev && app.take?.mistakes.find((x) => x.keys.includes(ev.k) && x.conf >= 0.6);
    const bar0 = ev ? ev.bar : barAt(e);
    if (app.act?.onBar) { if (bar0) app.act.onBar(bar0); return; }
    if (m) { markTake(app.take, m); return; }
    const bar = bar0;
    if (bar) { showBar(bar, false); offerStart(bar); }
  });
  if (!app.liveOK) coach(`I can't use the microphone here, so record yourself playing with your phone's camera or voice recorder and send me the file. I'll follow along in the score and tell you what went wrong and why.`, { quiet: true, actions: [{ label: 'Record or upload', primary: true, fn: () => $('#file').click() }] });
  renderPlan();
  greet();
  // capabilities (window.claude may arrive a moment after load)
  for (let i = 0; i < 50 && !window.claude?.use; i++) await new Promise((r) => setTimeout(r, 100));
  window.claude?.use?.('sample').then((s) => { app.sample = s; document.body.classList.toggle('ai', !!s); }).catch(() => {});
  window.claude?.use?.('tts').then((t) => { app.tts = t; }).catch(() => {});
  window.claude?.use?.('dictation').then((d) => {
    app.dict = d; if (!d || SRec) return;
    const b = $('#dictate'); b.hidden = false;
    d.onFinal(({ text }) => { $('#input').value = ($('#input').value + ' ' + text).trim(); });
    d.onPartial(({ text }) => { $('#input').placeholder = text || 'Ask your coach…'; });
    d.onState(({ state }) => b.setAttribute('aria-pressed', String(state === 'listening')));
    b.onclick = () => { if (b.getAttribute('aria-pressed') === 'true') d.stop().then(() => sendChat($('#input').value)).then(() => ($('#input').value = '')); else d.start().catch(() => (b.hidden = true)); };
  }).catch(() => {});
  getBP().then(async (bp) => { await warmUp(await bp.model); devTick(); }).catch((e) => console.error('model', e)); // compile the model before the first note
}
boot();
