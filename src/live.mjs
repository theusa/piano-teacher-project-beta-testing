// Low-latency microphone transcription: a 2 s window slides over the live audio and is
// re-transcribed every ~100 ms; notes are committed as soon as they appear (≈0.1–0.2 s after
// the key is struck), de-duplicated across overlapping windows.
import * as tf from '@tensorflow/tfjs';
import { outputToNotesPoly, noteFramesToTime } from '@spotify/basic-pitch';

export const SR = 22050;
const N = 43844; // Basic Pitch window: 2 s at 22050 Hz minus one hop
const LOOKAHEAD = 0.06; // don't trust onsets closer than this to the newest audio
const RECENT = 1.2; // look for new notes in the last 1.2 s of each window (more if the device is slow)

const WORKLET = `class Rec extends AudioWorkletProcessor{constructor(){super();this.b=new Float32Array(512);this.i=0}
process(inp){const x=inp[0]&&inp[0][0];if(x){for(let k=0;k<x.length;k++){this.b[this.i++]=x[k];if(this.i===512){this.port.postMessage(this.b.slice());this.i=0}}}return true}}
registerProcessor('rec',Rec);`;

export class LiveListener {
  // model: Basic Pitch graph model, or null to only record. cents: how far the piano is from
  // concert pitch (negative = flat); audio is pitch-corrected before transcription.
  constructor(model, { onNotes, onTick, onLevel, cents = 0 } = {}) {
    this.model = model; this.onNotes = onNotes; this.onTick = onTick; this.onLevel = onLevel;
    this.k = 2 ** (-cents / 1200);
    this.buf = new Float32Array(SR * 900); this.len = 0;
    this.notes = []; this.on = false; this.stats = { inferMs: [], lagMs: [] }; this.quiet = [];
  }
  get time() { return this.len / SR; }
  // ignore what the microphone hears while the coach is talking (its own voice through the speaker)
  hush(on) {
    const q = this.quiet, last = q[q.length - 1];
    if (on) { if (!last || last[1] !== Infinity) q.push([this.time - 0.05, Infinity]); }
    else if (last && last[1] === Infinity) last[1] = this.time + 0.35;
  }
  async start() {
    this.stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } });
    const Ctx = window.AudioContext || window.webkitAudioContext;
    try { this.ctx = new Ctx({ sampleRate: SR }); this.src = this.ctx.createMediaStreamSource(this.stream); }
    catch { try { this.ctx?.close(); } catch {} this.ctx = new Ctx(); this.src = this.ctx.createMediaStreamSource(this.stream); }
    await this.ctx.resume?.();
    this.ratio = this.ctx.sampleRate / SR; this.frac = 0; this.prevSample = 0;
    const push = (x) => this.push(x);
    if (this.ctx.audioWorklet) {
      const url = URL.createObjectURL(new Blob([WORKLET], { type: 'application/javascript' }));
      await this.ctx.audioWorklet.addModule(url);
      this.node = new AudioWorkletNode(this.ctx, 'rec');
      this.node.port.onmessage = (e) => push(e.data);
    } else {
      this.node = this.ctx.createScriptProcessor(1024, 1, 1);
      this.node.onaudioprocess = (e) => push(new Float32Array(e.inputBuffer.getChannelData(0)));
    }
    this.mute = this.ctx.createGain(); this.mute.gain.value = 0;
    this.src.connect(this.node); this.node.connect(this.mute); this.mute.connect(this.ctx.destination);
    this.on = true; this.t0 = performance.now();
    if (this.model) this.loop();
  }
  push(x) {
    if (this.ratio === 1) { if (this.len + x.length <= this.buf.length) { this.buf.set(x, this.len); this.len += x.length; } }
    else { // linear-interpolation resampler
      let f = this.frac;
      for (; f < x.length; f += this.ratio) {
        const i = Math.floor(f), a = i === 0 ? this.prevSample : x[i - 1], b = x[i], w = f - i;
        if (this.len < this.buf.length) this.buf[this.len++] = a * (1 - w) + b * w;
      }
      this.frac = f - x.length; this.prevSample = x[x.length - 1];
    }
    this.lastPush = performance.now();
    if (this.onLevel) { let e = 0; for (let i = 0; i < x.length; i++) e += x[i] * x[i]; this.onLevel(Math.sqrt(e / x.length)); }
  }
  async loop() {
    while (this.on) {
      const t = performance.now();
      try { await this.step(); } catch (e) { console.error(e); }
      const dt = performance.now() - t;
      await new Promise((r) => setTimeout(r, Math.max(15, 100 - dt)));
    }
  }
  async step() {
    const end = this.len; if (end < SR * 0.3) return;
    const T = end / SR, k = this.k, M = Math.ceil(N * k), w0 = (end - M) / SR;
    // the 2 s model window, resampled so an out-of-tune piano lands on the right keys
    const x = new Float32Array(N);
    for (let j = 0; j < N; j++) { const pos = end - M + j * k, i = Math.floor(pos); if (i < 0) continue; const w = pos - i; x[j] = this.buf[i] * (1 - w) + (i + 1 < end ? this.buf[i + 1] : 0) * w; }
    // normalise quiet microphones so thresholds behave
    let peak = 0; for (let i = 0; i < N; i++) { const a = Math.abs(x[i]); if (a > peak) peak = a; }
    if (peak > 0.002 && peak < 0.4) { const g = Math.min(30, 0.6 / peak); for (let i = 0; i < N; i++) x[i] *= g; }
    const ti = performance.now();
    const res = tf.tidy(() => this.model.execute(tf.tensor(x, [1, N, 1]), ['Identity_1', 'Identity_2']));
    const [fr, on] = await Promise.all(res.map((r) => r.array()));
    res.forEach((r) => r.dispose());
    this.stats.inferMs.push(performance.now() - ti); if (this.stats.inferMs.length > 50) this.stats.inferMs.shift();
    const recent = Math.min(1.85, Math.max(RECENT, T - (this.prevT ?? T) + 0.4));
    this.prevT = T;
    const raw = noteFramesToTime(outputToNotesPoly(fr[0], on[0], 0.5, 0.3, 5, true, null, null, true, 11));
    const fresh = [];
    for (const n of raw) {
      const onT = n.startTimeSeconds * k + w0;
      if (onT > T - LOOKAHEAD || onT < T - recent || onT < 0) continue;
      if (this.quiet.some(([a, b]) => onT >= a && onT <= b)) continue;
      if (this.notes.some((m) => m.p === n.pitchMidi && Math.abs(m.on - onT) < 0.08)) continue;
      const note = { on: onT, off: onT + n.durationSeconds * k, p: n.pitchMidi, v: n.amplitude, seenAt: T };
      this.notes.push(note); fresh.push(note);
      this.stats.lagMs.push((T - onT) * 1000); if (this.stats.lagMs.length > 50) this.stats.lagMs.shift();
    }
    // keep offsets growing for notes still sounding
    for (const n of raw) { const onT = n.startTimeSeconds * k + w0; const m = this.notes.find((m) => m.p === n.pitchMidi && Math.abs(m.on - onT) < 0.08); if (m) m.off = Math.max(m.off, onT + n.durationSeconds * k); }
    if (fresh.length) { this.notes.sort((a, b) => a.on - b.on); fresh.sort((a, b) => a.on - b.on); this.onNotes?.(fresh, T); }
    this.onTick?.(T);
  }
  async stop() {
    this.on = false;
    try { this.src.disconnect(); this.node.disconnect(); this.stream.getTracks().forEach((t) => t.stop()); await this.ctx.close(); } catch {}
    return { audio: this.buf.slice(0, this.len), notes: this.notes };
  }
}

export async function warmUp(model) {
  const r = tf.tidy(() => model.execute(tf.zeros([1, N, 1]), ['Identity_1', 'Identity_2']));
  await Promise.all(r.map((t) => t.data())); r.forEach((t) => t.dispose());
}

export function encodeWav(audio, sr = SR) {
  const b = new ArrayBuffer(44 + audio.length * 2), v = new DataView(b);
  const s = (o, t) => [...t].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  s(0, 'RIFF'); v.setUint32(4, 36 + audio.length * 2, true); s(8, 'WAVE'); s(12, 'fmt ');
  v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, sr, true); v.setUint32(28, sr * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
  s(36, 'data'); v.setUint32(40, audio.length * 2, true);
  for (let i = 0; i < audio.length; i++) v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, audio[i])) * 32767, true);
  return new Blob([b], { type: 'audio/wav' });
}
