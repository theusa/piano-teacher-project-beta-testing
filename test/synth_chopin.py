"""Synthesized takes of Chopin Op. 10 No. 3 for testing the learning plan and the new checks.
Usage: python3 synth_chopin.py scenario out.wav truth.json
Scenarios:
  rh18       right hand alone, bars 1-8, slow (♪ = 50), melody voiced
  clean121   both hands, bars 1-21, ♪ = 70, melody voiced over the inner notes
  buried18   both hands, bars 1-8, ♪ = 60, inner notes as loud as the melody
  mist18     both hands, bars 1-8, ♪ = 60: D instead of the key's D♯ (twice, same figure), a stop-and-go
"""
import json, sys
import numpy as np
from scipy.io import wavfile
import synth as S

score = json.load(open('/home/claude/piano-teacher-project-beta-testing/public/pieces/chopin-10-3/score.json'))
EV = score['events']
rng = np.random.default_rng(11)

def perform(events, bpm, mel=0.85, inner=0.42, lh=0.4, jitter=0.01):
    spw = 8 * 60 / bpm
    out = []
    for e in events:
        t, p, d, h, bar, k, grace, ubar, role = e
        v = lh if h == 1 else (mel if role == 1 else inner)
        out.append(dict(on=t * spw + rng.normal(0, jitter), p=p, dur=max(0.12, d * spw), v=max(0.05, v + rng.normal(0, 0.03)), bar=bar, h=h, role=role, t=t))
    return out

def scenario(name):
    truth = []
    if name == 'rh18':
        ev = [e for e in EV if e[4] <= 8 and e[3] == 0]
        notes = perform(ev, 50)
    elif name == 'clean121':
        ev = [e for e in EV if e[4] <= 21]
        notes = perform(ev, 70)
    elif name == 'buried18':
        ev = [e for e in EV if e[4] <= 8]
        notes = perform(ev, 60, mel=0.5, inner=0.62)
        truth.append(('voicing', 'bars 1-8'))
    elif name == 'mist18':
        ev = [e for e in EV if e[4] <= 8]
        notes = perform(ev, 60)
        # the key's D♯ played as D in the right hand, once (bar 2)
        ds = [n for n in notes if n['h'] == 0 and n['p'] % 12 == 3 and n['bar'] == 2]
        if ds: ds[0]['p'] -= 1; truth.append(('missed_key_sig', ds[0]['bar']))
        # stop-and-go: two long pauses mid-phrase (bars 4 and 6)
        for bar in (4, 6):
            t0 = min(n['on'] for n in notes if n['bar'] == bar) + 0.6
            for n in notes:
                if n['on'] >= t0: n['on'] += 2.2
            truth.append(('stop_and_go', bar))
    elif name.startswith('bars'):  # bars<from>-<to>: both hands, ♪ = 50, starting right away
        a, b = map(int, name[4:].split('-'))
        ev = [e for e in EV if a <= e[4] <= b and not (e[4] == a and e[0] < min(x[0] for x in EV if x[4] == a) - 1e-9)]
        notes = perform(ev, 50)
        t0 = min(n['on'] for n in notes) - 0.5
        for n in notes: n['on'] -= t0
    else:
        raise SystemExit('unknown scenario')
    return notes, truth

if __name__ == '__main__':
    name, out, tj = sys.argv[1:4]
    notes, truth = scenario(name)
    y = S.render(notes)
    wavfile.write(out, S.SR, (y * 32767).astype(np.int16))
    json.dump(dict(truth=truth, notes=[dict(on=n['on'], p=n['p']) for n in notes]), open(tj, 'w'))
    print(out, round(len(y) / S.SR, 1), 's', truth)
