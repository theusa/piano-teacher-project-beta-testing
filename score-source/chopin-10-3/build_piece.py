"""Build app data for a piece from LilyPond dumps: score.json (unfolded note timeline) + score.svg.
usage: python3 build_piece.py OUTDIR RH_STAFF_ID NOMINAL_WHOLE_SEC BARLEN"""
import json, re, sys
out, rh, nominal, barlen = sys.argv[1], sys.argv[2], float(sys.argv[3]), float(sys.argv[4])
def parse(fn):
    notes, ped, dyn = [], [], []
    for l in open(fn):
        p = l.split()
        if p[0] == 'N':
            t, g, midi, dur, staff, bar, mpos, loc, nn = p[1:10]
            vid = p[10] if len(p) > 10 else ''
            # voice role: 1 = right-hand melody (first voice), 2 = right-hand inner voice, 0 = left hand / unknown
            role = 0 if staff != rh else (1 if vid.endswith('VoiceOne') else 2 if vid else 0)
            notes.append(dict(t=float(t), g=float(g), p=int(midi), d=float(dur), h=0 if staff == rh else 1, bar=int(bar), mp=float(mpos), k=':'.join(loc.split(':')[:2]), v=role))
        elif p[0] == 'P': ped.append((float(p[1]), int(p[2])))
        elif p[0] == 'D': dyn.append((float(p[1]), ' '.join(p[2:])))
    return notes, ped, dyn
fold, _, _ = parse('folded.txt'); unf, ped, dyn = parse('unfolded.txt')
kbar = {n['k']: n['bar'] for n in fold}
ev = []
for n in unf:
    t = n['t'] + (n['g'] * 0.35 if n['g'] < 0 else 0)
    ev.append([round(t, 5), n['p'], round(n['d'], 5), n['h'], kbar[n['k']], n['k'].replace(':', '_'), 1 if n['g'] < 0 else 0, n['bar'], n['v']])
ev.sort(key=lambda e: (e[0], e[1]))
ub = {}
for n in unf: ub.setdefault(n['bar'], []).append(n['t'] - n['mp'])
std = {'ppp', 'pp', 'p', 'mp', 'mf', 'f', 'ff', 'fff'}
dmarks = []
for t, d in dyn:
    d = d.strip()
    if d in std and not (dmarks and abs(dmarks[-1][0] - t) < 1e-6): dmarks.append([round(t, 5), d])
# two voices on the same key at the same moment are one key press: keep the longer note
_best = {}
for e in ev:
    k = (round(e[0], 6), e[1], e[3])
    if k not in _best or e[2] > _best[k][2]: _best[k] = e
ev = [e for e in ev if _best[(round(e[0], 6), e[1], e[3])] is e]
json.dump(dict(meter=[2, 4], barLen=barlen, nominalWholeSec=nominal, dynamics=dmarks, events=ev, ubarStart={b: round(min(v), 5) for b, v in ub.items()}, pedal=[[round(t, 5), d] for t, d in ped]),
          open(out + '/score.json', 'w'), separators=(',', ':'))
print('events', len(ev), 'bars', max(e[4] for e in ev), 'dynamics', len(dmarks), dmarks[:6])
