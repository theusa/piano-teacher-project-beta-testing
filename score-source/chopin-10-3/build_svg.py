import re, json
s=open('disp.svg').read()
pos={}
def nh(m):
    k=f"{m.group(1)}:{m.group(2)}"; pos[k]=(float(m.group(3)),float(m.group(4)))
    return f'<g class="nh" id="n{m.group(1)}_{m.group(2)}">\n<g transform="translate({m.group(3)}, {m.group(4)})">'
s=re.sub(r'<g class="nh">\s*<a style="color:inherit;" xlink:href="textedit://[^"]*music\.ly:(\d+):(\d+):\d+">\s*<g transform="translate\(([-\d.]+), ([-\d.]+)\)">',nh,s)
# remove remaining anchors
s=re.sub(r'<a style="color:inherit;" xlink:href="[^"]*">','',s); s=s.replace('</a>','')
# fix nh groups: they had <g class=nh><a><g>..</g></a></g> -> now <g nh><g>..</g></g> ok
s=re.sub(r'translate\(([-\d.]+), ([-\d.]+)\)',lambda m:'translate(%.2f,%.2f)'%(float(m.group(1)),float(m.group(2))),s)
maxy=max(y for x,y in pos.values())+8
vbw=float(re.search(r'viewBox="[-\d.]+ [-\d.]+ ([\d.]+) ',open('disp.svg').read()).group(1))
s=re.sub(r'<svg [^>]*>',f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 {vbw:.2f} {maxy:.1f}" id="scoreSvg">',s,1)
s=re.sub(r'<\?xml[^>]*\?>','',s)
s=re.sub(r'<!--.*?-->','',s,flags=re.S)
from collections import Counter
paths=re.findall(r'<path[^>]*?d="[^"]{40,}"[^>]*/>', s)
cnt=Counter(paths); defs=[]; ids={}
for i,(pth,c) in enumerate(cnt.most_common()):
    if c<3: break
    ids[pth]='g%d'%i; defs.append(pth.replace('<path','<path id="g%d"'%i,1))
s=re.sub(r'<path[^>]*?d="[^"]{40,}"[^>]*/>', lambda m: '<use href="#%s"/>'%ids[m.group(0)] if m.group(0) in ids else m.group(0), s)
s=s.replace('id="scoreSvg">','id="scoreSvg"><defs>'+''.join(defs)+'</defs>',1)
# LilyPond writes a few zero-thickness rects with negative heights; browsers reject those
def _posrect(m):
    tag = m.group(0); h = float(re.search(r'height="(-[0-9.]+)"', tag).group(1)); y = re.search(r'\by="([-0-9.]+)"', tag)
    tag = re.sub(r'height="-[0-9.]+"', 'height="%.4f"' % (-h), tag)
    return tag.replace(y.group(0), 'y="%.4f"' % (float(y.group(1)) + h), 1) if y else tag
s = re.sub(r'<rect[^>]*height="-[0-9.]+"[^>]*>', _posrect, s)
open(__import__('sys').argv[1] if len(__import__('sys').argv)>1 else 'score.svg','w').write(s.strip())
print(len(s), len(pos), maxy)
json.dump(pos,open('pos.json','w'))
