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
s=re.sub(r'<svg [^>]*>',f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 83.86 {maxy:.1f}" id="scoreSvg">',s,1)
s=re.sub(r'<\?xml[^>]*\?>','',s)
s=re.sub(r'<!--.*?-->','',s,flags=re.S)
open('score.svg','w').write(s.strip())
print(len(s), len(pos), maxy)
json.dump(pos,open('pos.json','w'))
