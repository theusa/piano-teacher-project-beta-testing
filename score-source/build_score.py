import json
raw=json.load(open('raw.json'))
kbar=raw['kbar']
ev=[]
for n in raw['unf']:
    t=n['t']+ (n['g']*0.35 if n['g']<0 else 0)
    ev.append([round(t,5), n['p'], round(n['d'],5), n['h'], kbar[n['k']], n['k'].replace(':','_'), 1 if n['g']<0 else 0, n['bar']])
ev.sort(key=lambda e:(e[0],e[1]))
# unfolded bar start times
ubars={}
for n in raw['unf']:
    ubars.setdefault(n['bar'],[]).append(n['t']-n['mp'])
ustart={b:round(min(v),5) for b,v in ubars.items()}
ped=[[round(t,5),d] for t,d in raw['ped']]
out=dict(title="Für Elise",composer="Ludwig van Beethoven",catalog="WoO 59",
  source="Breitkopf & Härtel 1888 edition, typeset by the Mutopia Project (public domain)",
  meter=[3,8], barLen=0.375, nominalWholeSec=3.2,
  dynamics=[[0,"pp"]], events=ev, ubarStart=ustart, pedal=ped)
json.dump(out,open('/home/claude/app/score.json','w'),separators=(',',':'),ensure_ascii=False)
print(len(ev), ev[:3], max(ustart), ev[-1])
# section map by display bar
