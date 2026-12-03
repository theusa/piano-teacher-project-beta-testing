"""Synthesize a piano-like performance of the score with injected mistakes, for testing.
Usage: python3 synth.py scenario out.wav truth.json
"""
import json, sys, numpy as np
from scipy.io import wavfile
from scipy.signal import fftconvolve

SR = 22050
rng = np.random.default_rng(7)
score = json.load(open('/home/claude/piano-teacher-project-beta-testing/public/pieces/fur-elise/score.json'))
EV = score['events']

def tone(midi, dur, vel):
    f0 = 440 * 2 ** ((midi - 69) / 12 + float(__import__("os").environ.get("DETUNE", "0")) / 1200)
    L = int(SR * (dur + 1.2))
    t = np.arange(L) / SR
    B = 0.0004
    out = np.zeros(L)
    for k in range(1, 12):
        fk = k * f0 * np.sqrt(1 + B * k * k)
        if fk > SR / 2 - 500: break
        amp = (1 / k ** 1.1) * (0.6 + 0.4 * vel)
        decay = 1.2 + 0.9 * k + f0 / 300
        out += amp * np.sin(2 * np.pi * fk * t + rng.uniform(0, 6.28)) * np.exp(-decay * t)
    att = np.minimum(1, t / 0.004)
    rel = np.where(t > dur, np.exp(-(t - dur) * 12), 1)
    hammer = rng.normal(0, 1, L) * np.exp(-t * 300) * 0.15
    return (out * att * rel + hammer) * (vel ** 1.6)

def render(notes, total=None):
    end = max(n['on'] + n['dur'] for n in notes) + 2
    y = np.zeros(int(SR * end))
    for n in notes:
        s = tone(n['p'], n['dur'], n['v'])
        i = max(0, int(n['on'] * SR))
        y[i:i + len(s)] += s[:len(y) - i]
    ir = rng.normal(0, 1, int(SR * 0.4)) * np.exp(-np.arange(int(SR * 0.4)) / SR * 14) * 0.08
    ir[0] = 1
    y = fftconvolve(y, ir)[:len(y)]
    y += rng.normal(0, 0.003, len(y))  # room noise
    y /= (float(__import__('os').environ['FIXGAIN']) if __import__('os').environ.get('FIXGAIN') else np.abs(y).max() * 1.1)
    return y

def perform(events, sec_per_whole=3.2, jitter=0.012):
    notes = []
    for e in events:
        t, p, d, h = e[0], e[1], e[2], e[3]
        v = 0.45 if h == 1 else 0.62
        notes.append(dict(on=t * sec_per_whole + rng.normal(0, jitter), p=p,
                          dur=max(0.12, d * sec_per_whole), v=v + rng.normal(0, 0.04), src=e[5], bar=e[4]))
    return notes

def scenario(name, seconds_limit=None):
    ev = [e for e in EV if e[7] <= 23]  # first 23 unfolded bars (A section with repeat)
    notes = perform(ev)
    truth = []
    def find(ubar, nth, hand=0):
        c = [n for n, e in zip(notes, ev) if e[7] == ubar and e[3] == hand]
        return notes.index(c[nth])
    if name == 'mistakes2':
        ev = [e for e in EV if e[7] <= 31]
        notes = perform(ev)
        idx = lambda cond: [k for k, e in enumerate(ev) if cond(e)]
        for k in idx(lambda e: e[7] == 2 and e[3] == 1): notes[k]['p'] += 2
        truth.append(('position_shift', 'u2 LH'))
        k = idx(lambda e: e[7] == 6 and e[3] == 0)[1]; notes[k]['p'] += 12; truth.append(('octave', 'u6'))
        for k in idx(lambda e: e[7] == 3 and e[1] == 68): notes[k]['p'] = 67
        truth.append(('missed_accidental', 'u3 G#'))
        k = idx(lambda e: e[7] == 7 and e[3] == 0)[2]; n = dict(notes[k]); n['on'] += 0.14; notes.append(n); truth.append(('stutter', 'u7'))
        # dotted rhythm flattened in u10-u12: shorten the dotted note
        for k in idx(lambda e: 16 <= e[7] <= 18 and e[3] == 0 and abs(e[2] - 0.1875) < 1e-6):
            nxt = [j for j, e in enumerate(ev) if e[3] == 0 and e[0] > ev[k][0]][0]
            notes[nxt]['on'] -= 0.25
        truth.append(('rhythm', 'u16-18 = bars 8-10'))
        # rushed u17-20
        t17 = min(n['on'] for n, e in zip(notes, ev) if e[7] == 17)
        t21 = min(n['on'] for n, e in zip(notes, ev) if e[7] == 21)
        for n, e in zip(notes, ev):
            if 17 <= e[7] <= 20: n['on'] = t17 + (n['on'] - t17) * 0.75
            elif e[7] >= 21: n['on'] -= (t21 - t17) * 0.25
        truth.append(('rushed', 'u17-20'))
        for k in idx(lambda e: e[7] in (9, 10, 11, 12) and e[3] == 1): notes[k]['on'] += 0.11
        truth.append(('hands_apart', 'u9-12 = bars 1-4'))
        k = idx(lambda e: e[7] == 24 and e[3] == 0)[2]; notes[k]['v'] = 1.15; truth.append(('accent', 'u24'))
        for k in idx(lambda e: 27 <= e[7] <= 30):
            notes[k]['v'] = 0.85 if ev[k][3] == 1 else 0.42
        truth.append(('voicing', 'u27-30'))
        # lost place: skip u25-26
        t25 = min(n['on'] for n, e in zip(notes, ev) if e[7] == 25); t27 = min(n['on'] for n, e in zip(notes, ev) if e[7] == 27)
        keep = []
        for n, e in zip(notes, ev):
            if 25 <= e[7] <= 26: continue
            if e[7] >= 27: n['on'] -= (t27 - t25) - 0.3
            keep.append(n)
        notes = keep + notes[len(ev):]
        truth.append(('lost_place', 'skip u25-26'))
    if name.startswith('extratrill'):
        extra = int(name[-1])  # how many extra E-D# pairs after bar 13's figure
        ev = [e for e in EV if e[7] <= 24]
        notes = perform(ev)
        # the last D#5 of unfolded bar 21 (display 13), then bar 14 starts with E5
        k = max(i for i, e in enumerate(ev) if e[7] == 21 and e[1] == 75)
        t = notes[k]['on']; ioi = 0.0625 * 3.2
        add = []
        for r in range(extra):
            add += [dict(notes[k - 1], on=t + ioi * (2 * r + 1)), dict(notes[k], on=t + ioi * (2 * r + 2))]
        shift = ioi * 2 * extra
        for n, e in zip(notes, ev):
            if n['on'] > t + 0.01: n['on'] += shift
        notes += add
        truth.append(('repeated E-D# extra times', extra, 'after bar 13'))
    if name == 'skiprepeat':
        # bars 1-7, second ending (bar 8), straight on to bar 9-12: no repeat
        ev = [e for e in EV if e[7] <= 7 or 16 <= e[7] <= 20]
        notes = perform(ev)
        t7 = max(n['on'] for n, e in zip(notes, ev) if e[7] <= 7); t16 = min(n['on'] for n, e in zip(notes, ev) if e[7] >= 16)
        for n, e in zip(notes, ev):
            if e[7] >= 16: n['on'] -= (t16 - t7) - 0.2
        truth.append(('skipped repeat', 'went to bar 9 after one pass of 1-8'))
    if name == 'stopgo':
        # a student who doesn't know the notes yet: little pauses every bar or two, slow hard bars
        ev = [e for e in EV if e[7] <= 16]
        notes = perform(ev)
        import random; random.seed(3)
        shift = 0.0; pausebars = {3, 4, 6, 7, 10, 12, 13}
        last = None
        for n, e in zip(notes, ev):
            if e[7] != last and e[7] in pausebars: shift += random.uniform(0.45, 0.9)
            last = e[7]
            n['on'] += shift
        truth.append(('stop and go', sorted(pausebars)))
    if name == 'from22':
        ev = [e for e in EV if 43 <= e[7] <= 50]
        t0 = min(e[0] for e in ev)
        notes = perform([[e[0] - t0 + 0.3] + e[1:] for e in ev])
    if name == 'clean':
        pass
    elif name == 'mistakes':
        # 1) wrong note slip in unfolded bar 3 (RH 2nd note)
        i = find(3, 1); notes[i]['p'] += 2; truth.append(('wrong_note', notes[i]['bar']))
        # 2) stutter: re-strike in bar 5
        i = find(5, 2); n = dict(notes[i]); n['on'] += 0.09; notes.append(n); truth.append(('stutter', n['bar']))
        # 3) missed accidental: G# -> G in bar 4 (RH gis')
        c = [k for k, e in enumerate(ev) if e[7] == 4 and e[1] == 68]
        if c: notes[c[0]]['p'] = 67; truth.append(('missed_accidental', notes[c[0]]['bar']))
        # 4) hesitation before bar 12
        sh = 1.4
        for n, e in zip(notes, ev):
            if e[7] >= 12: n['on'] += sh
        truth.append(('hesitation', 12))
        # 5) restart: after bar 15 RH, go back and replay bars 14-15 (inserted copy)
        seg = [(n, e) for n, e in zip(notes, ev) if e[7] in (14, 15)]
        t0 = min(n['on'] for n, e in seg); t1 = max(n['on'] for n, e in seg) + 0.5
        dur = t1 - t0
        for n, e in zip(notes, ev):
            if e[7] >= 16: n['on'] += dur
        notes += [dict(n, on=n['on'] - t0 + t1) for n, e in seg]
        truth.append(('restart', 14))
        # 6) smudge: neighbor key with RH note in bar 18
        i = find(18, 0); n = dict(notes[i]); n['p'] += 1; n['v'] = 0.3; n['on'] += 0.01; notes.append(n); truth.append(('smudge', n['bar']))
        # 7) misread: in both passes of bar "E D# E B D C" use D# instead of D (the 'd' natural)
        for k, e in enumerate(ev):
            if e[1] == 74 and e[3] == 0 and e[7] in (1, 5, 9, 13):
                notes[k]['p'] = 75
        truth.append(('misread', 'every E-D#-E-B-D-C figure'))
        # 8) missing LH note
        i = find(20, 1, hand=1); notes[i]['v'] = 0; truth.append(('missed_note', notes[i]['bar']))
        notes = [n for n in notes if n['v'] > 0]
    return notes, truth

if __name__ == '__main__':
    name, out, tj = sys.argv[1:4]
    notes, truth = scenario(name)
    y = render(notes)
    wavfile.write(out, SR, (y * 32767).astype(np.int16))
    json.dump(dict(truth=truth, notes=[dict(on=n['on'], p=n['p']) for n in notes]), open(tj, 'w'))
    print(out, len(y) / SR, 's', truth)
