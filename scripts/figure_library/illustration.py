"""Shared drawing primitives for ExperiVisualization's original colour collection (MIT).
200-unit artboards, transparent background. Geometry only, no external references.
"""
from math import sin,cos,tau,pi,radians
import random
import re
from pathlib import Path
from html import escape
from xml.etree import ElementTree as ET

# Highlight, midtone, shadow, contour. Each family retains its own outline colour.
PALETTE = {
    'clay':'ffebe1 f9b29c df7c6b 9f514e', 'rose':'ffe4e8 f69aa6 dc647e 9e425c',
    'berry':'f9c5d4 e25d78 b53656 782d4b', 'red':'ffc4ae e96156 be3f3d 833031',
    'sun':'fff8d0 ffd47c e89d3d ac6b29', 'amber':'ffe7c3 f5a659 e57432 ab5131',
    'ice':'ffffff e4f2f8 bdd4e4 6687a0', 'steel':'f9fcff c9d9e7 88a4c2 4b6786',
    'navy':'96b5cc 537594 354f71 203955', 'ink':'6e93a7 345870 1d384c 142838',
    'aqua':'e0fcfa 93ddd9 4ab8bd 307e89', 'teal':'a6ede2 4bb8b2 258991 216578',
    'mint':'eefff0 a5e1bc 67c49a 34866b', 'leaf':'e7f9c4 abd96b 6eb451 478537',
    'pine':'c4edbf 77bc83 469762 31664c', 'oat':'fff8de e9d3a2 b99b6b 866e49',
    'sky':'e5f6ff 9ed2fa 5c9de1 426db1', 'blue':'bcdffd 699ce0 4069ba 2d518b',
    'lilac':'f4efff d5c2f2 a28bd7 705599', 'iris':'e4d9ff a392df 7964bf 514084',
    'plum':'f8d7ef d891c7 b559a2 863c7b', 'pink':'ffedf4 f9c2d4 ec8da7 bc5675',
    'ash':'f4f6fc c3c8d2 939fb3 5b6576','earth':'fce4d0 d6a787 b77d68 8c5749',
    'cream':'fffef5 fbe9ca f1c898 be9369','jade':'d3faf8 80d4c7 4ba2a7 367886'
}
P={k:['#'+c for c in v.split()] for k,v in PALETTE.items()}
TILES={}
white='#ffffff'
W=white
ink=P['ink'][3]
def num(x):
    return f'{float(x):.2f}'.rstrip('0').rstrip('.') if isinstance(x,(int,float)) else x
def col(v, index=3):
    if not v:return 'none'
    if v[0] in '@$': return f'url(#{v[0].replace("@","l").replace("$","r")}{v[1:]})'
    if v[-1].isdigit() and v[:-1] in P:return P[v[:-1]][int(v[-1])]
    if v in P:return P[v][index]
    if v not in ('none','white','black') and v[0]!='#':raise ValueError(v)
    return v
def styl(fill,stroke,width,opacity):
    return (' fill="'+col(fill,1)+'"'+(f' stroke="{col(stroke)}" stroke-width="{num(width)}"' if stroke else '')+
            (f' opacity="{num(opacity)}"' if opacity!=1 else ''))
def p(d,f=None,s=None,w=1.5,a=1):
    return f'<path d="{d}"{styl(f,s,w,a)}/>'
def ln(d,s='navy',w=1.5,a=1):return p(d,None,s,w,a)
def line(x,y,u,v,s='navy',w=1.5,a=1):return ln(f'M{num(x)} {num(y)}L{num(u)} {num(v)}',s,w,a)
def e(x,y,rx,ry,f,s=None,w=1.5,a=1):
    return f'<ellipse cx="{num(x)}" cy="{num(y)}" rx="{num(rx)}" ry="{num(ry)}"{styl(f,s,w,a)}/>'
def c(x,y,r,f,s=None,w=1.5,a=1):return e(x,y,r,r,f,s,w,a)
def r(x,y,width,height,rad,f,s=None,w=1.5,a=1):
    return f'<rect x="{num(x)}" y="{num(y)}" width="{num(width)}" height="{num(height)}" rx="{num(rad)}"{styl(f,s,w,a)}/>'
def g(v,x=0,y=0,k=1,ang=0,ky=None,alpha=1):
    k2=k if ky is None else ky
    t=(f'translate({num(x)} {num(y)}) ' if x or y else '')+(f'rotate({num(ang)}) ' if ang else '')+(f'scale({num(k)} {num(k2)})' if k!=1 or k2!=1 else '')
    return f'<g transform="{t.strip()}"'+(f' opacity="{num(alpha)}"' if alpha!=1 else '')+'>'+v+'</g>'
def rot(v,a,x=100,y=100):return f'<g transform="rotate({num(a)} {num(x)} {num(y)})">{v}</g>'
def fit(v,x=100,y=100,k=1,ang=0,ky=None):return g(g(v,-100,-100),x,y,k,ang,ky)
def loop(n,fn):return ''.join(fn(i, i*tau/n) for i in range(n))
def bead(x,y,rad,tone='rose',a=1):
    return c(x,y,rad,'$'+tone,tone,max(.55,rad*.06),a)+e(x-rad*.29,y-rad*.43,rad*.31,rad*.14,W,None,1,.46*a)
def dots(x,y,rx,ry,n=16,color='plum',rng=10,rad=1.5,a=.5):
    rnd=random.Random(rng)
    def one():
        t=rnd.random()*tau; k=rnd.random()**.5
        return c(x+rx*k*cos(t),y+ry*k*sin(t),min(rad,.56)+rnd.random()*rad,color,None,1,a)
    return ''.join(one() for _ in range(n))
def blob(x,y,rx,ry,amount=.09,n=12,rng=4):
    z=random.Random(rng);v=[]
    for i in range(n):
        t=tau*i/n;k=1+z.uniform(-amount,amount)
        v.append((x+rx*k*cos(t),y+ry*k*sin(t)))
    def mid(a,b):return ' '.join(num((u+v)/2) for u,v in zip(a,b))
    d='M'+mid(v[-1],v[0])
    for i,(a,b) in enumerate(v): d+=f' Q{num(a)} {num(b)} '+mid(v[i],v[(i+1)%n])
    return d+'Z'
def grad(ident):
    rad=ident.startswith('r')
    stops=P[ident[1:]]
    vals=([(0,stops[0]),(.66,stops[1]),(1,stops[2])] if rad else [(0,stops[0]),(.53,stops[1]),(1,stops[2])])
    kind='radialGradient' if rad else 'linearGradient'
    axis='cx="36%" cy="29%" r="74%"' if rad else 'x1="12%" y1="2%" x2="54%" y2="100%"'
    return f'<{kind} id="{ident}" {axis}>'+''.join(f'<stop offset="{num(i)}" stop-color="{color}"/>' for i,color in vals)+f'</{kind}>'
def add(key,zh,en,domain,tags,body,box='0 0 200 200'):
    assert key not in TILES and re.fullmatch('[a-z0-9-]+',key),key
    defs=''.join(grad(v) for v in sorted(set(re.findall(r'url\(#([a-z]+)\)',body))))
    source=(f'<svg xmlns="http://www.w3.org/2000/svg" viewBox="{box}" stroke-linecap="round" stroke-linejoin="round">\n'
        f'<title>{escape(zh)} · {escape(en)}</title><desc>ExperiVisualization · Original illustration · Schematic, not to scale · SPDX-License-Identifier: MIT</desc>\n'
        f'<defs>{defs}</defs>\n{body}\n</svg>\n')
    doc=ET.fromstring(source)
    for path in doc.iter('{http://www.w3.org/2000/svg}path'):
        if re.search('[^aAcChHlLmMqQsStTvVzZ0-9e .,-]',path.get('d','')):
            raise ValueError((key,path.get('d')))
    TILES[key]=(zh,en,domain,tags,source)
def render(folder):
    folder=Path(folder)
    folder.mkdir(exist_ok=True,parents=True)
    for key,(zh,en,domain,tags,source) in TILES.items():
        name=folder/f'evf-{key}.svg'
        if not name.is_file() or name.read_bytes()!=source.encode():name.write_bytes(source.encode())
    print(len(TILES),'illustrations')
