import re, json
s=open('disp.svg').read()
pos={}
for m in re.finditer(r'<a style="color:inherit;" xlink:href="textedit://[^"]*music\.ly:(\d+):(\d+):\d+">\s*<g transform="translate\(([-\d.]+), ([-\d.]+)\)">',s):
    pos[f"{m.group(1)}:{m.group(2)}"]=(float(m.group(3)),float(m.group(4)))
def parse(fn):
    out=[];ped=[]
    for l in open(fn):
        p=l.split()
        if p[0]=='N':
            t,g,midi,dur,staff,bar,mpos,loc,nn=p[1:]
            key=':'.join(loc.split(':')[:2])
            out.append(dict(t=float(t),g=float(g),p=int(midi),d=float(dur),h=0 if staff=='up' else 1,bar=int(bar),mp=float(mpos),k=key))
        elif p[0]=='P': ped.append((float(p[1]),int(p[2])))
    return out,ped
fold,_=parse('folded.txt'); unf,ped=parse('unfolded.txt')
kbar={n['k']:n['bar'] for n in fold}
missing=[n['k'] for n in fold if n['k'] not in pos]
print('fold',len(fold),'unf',len(unf),'nopos',len(missing))
ys=sorted(set(round(v[1]) for v in pos.values()))
print(ys[:30], max(v[1] for v in pos.values()))
json.dump(dict(fold=fold,unf=unf,ped=ped,kbar=kbar,pos=pos),open('raw.json','w'))
