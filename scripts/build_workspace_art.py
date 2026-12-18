"""Render the original, illustrative workspace plates. No user material is read."""
from pathlib import Path
from html import escape
import base64, json, math, random
ROOT = Path(__file__).resolve().parents[1]
assets = ROOT / "assets"
dest = assets / "lab/art"
catalog = json.loads((assets/'lab/catalog.js').read_text('utf8').split(' = ',1)[1].strip().rstrip(';'))
ink='#123d3f'; dim='#51706e'; white='#fffef9'; gold='#db963d'; coral='#ce674d'; green='#167b70'; blue='#467ab2'
def el(tag,content='',**kw):
 return '<'+tag+' '+' '.join(f'{k.replace("_","-")}="{v}"' for k,v in kw.items())+'>'+content+'</'+tag+'>'
def paint(x): layers.append(x)
def group(params=''):paint('<g '+params+'>')
def end():paint('</g>')
def box(x,y,w,h,c=white,r=8,b='none',**kw):
 paint(el('rect',x=x,y=y,width=w,height=h,fill=c,rx=r,stroke=b,**kw))
def dot(x,y,r,c,b='none',width=1,**kw):
 paint(el('circle',cx=x,cy=y,r=r,fill=c,stroke=b,stroke_width=width,**kw))
def line(x,y,X,Y,c=ink,w=2,**kw):path(f'M{x} {y}L{X} {Y}',c,w,**kw)
def path(d,c=ink,w=2,fill='none',**kw):
 paint(el('path',d=d,stroke=c,stroke_width=w,fill=fill,stroke_linecap='round',stroke_linejoin='round',**kw))
def txt(x,y,s,z=18,c=ink,w=530,a='start',font='Arial,sans-serif',**kw):
 paint(el('text',escape(s),x=x,y=y,fill=c,font_size=z,font_weight=w,text_anchor=a,font_family=font,**kw))
def label(x,y,s,c=dim,z=14):txt(x,y,s,z,c,650,letter_spacing=1.75)
def paper(x,y,w,h,c=white,a=0,r=10):
 group(f'transform="translate({x} {y}) rotate({a} {w/2} {h/2})"')
 box(0,0,w,h,c,r,filter="url(#shadow)")
def ticks(x,y,lens,dy=16,c='#c2d2cb'):
 for i,l in enumerate(lens):box(x,y+dy*i,l,4,c,2)
def plot(points,c,w=3,markers=False):
 path('M'+' L'.join(f'{x:.1f} {y:.1f}' for x,y in points),c,w)
 if markers:
  for x,y in points:dot(x,y,4.5,c,white,1.5)
def protocol():
 paper(112,48,392,257,'#14635e',-8,14)
 for i in range(3):box(369,40+i*58,43,36,[gold,coral,green][i],7)
 box(9,6,372,244,'#f5efda',10)
 box(9,5,369,241,'#fdfcf5',8)
 end()
 paper(119,25,393,265,white,-3,8)
 box(8,5,38,253,'#f2eee0',5)
 for y in range(22,258,28):
  dot(27,y,5,'#836437')
  path(f'M28 {y}q-34 2 -43 -3q-5 -9 10 -9','#916632',5)
  path(f'M28 {y-1}q-35 2 -42 -3','#f2cc89',2)
 label(68,36,'METHODS   /   04')
 txt(67,78,'Lab notebook',32,ink,600,font='Georgia,serif')
 line(68,95,357,95,'#c2d2cb',1.25)
 for i,(l,c) in enumerate([(197,green),(235,green),(112,coral)]):
  y=116+44*i
  box(68,y,19,19,'#ecf5ed' if i<2 else '#f9eed4',5)
  if i<2:path(f'M72 {y+9}l4 5 8 -10',c,2.6)
  else:line(73,y+10,82,y+10,coral,2)
  ticks(100,y+2,[l,int(l*.63)],11)
 end()
 paper(412,90,216,195,'#fff8df',7,5)
 box(55,-12,106,24,'#e9d7a8',2,opacity=.7)
 label(23,40,'REVISION   02','#996124')
 txt(23,80,'What changed?',23,ink,600,font='Georgia,serif')
 ticks(24,99,[161,139],14,'#dfcfac')
 txt(23,161,'Keep the original',18,green,600,font='Georgia,serif',font_style='italic')
 path('M23 170 Q80 162 159 169',coral,2.2)
 end()
 group('transform="translate(532 304) rotate(-42)"')
 path('M-25 6L0 0H159V13H0Z','#935f24',1,'#f7d49b');box(0,0,152,13,'#145f57',1)
 box(120,0,10,13,'#dca756',0);line(-27,6,-20,6,ink,3);line(0,3,149,3,'#589b8f',2);end()
def tool():
 paper(108,53,398,245,'#e9f0e9',-6,17)
 box(8,7,382,229,'#fafcf7',14,'#b8cdc7')
 label(45,34,'PLATE   A',ink);label(289,34,'48  SLOTS','#947035',12)
 for i in range(8):
  x=73+i*40
  txt(x,58,str(i+1),13,dim,600,'middle')
  for j in range(6):
   y=78+j*26
   if not i:txt(38,y+5,chr(65+j),13,dim,600,'middle')
   dot(x,y,11,'#edf3ec','#bdd1cb')
   if i in (6,7) and j>=2:continue
   dot(x,y,9,[green,'#69afa3','#e1a64b','#d8765b'][i//2])
   path(f'M{x-6} {y} q1 -6 7 -6','#ffffff',1.7,opacity=.66)
 box(218,117,30,28,'none',5,ink,stroke_width=2.5)
 end()
 paper(448,160,190,120,white,6,7)
 label(19,32,'BOX 02   /   C5',dim,13)
 txt(18,62,'SAMPLE  021',21,ink,700)
 for i in range(31):box(19+i*5,75,(1,3,2,4,2)[i%5],26,ink,0)
 end()
 group('transform="translate(548 94)"')
 box(-9,-72,18,17,'#a16c27',3);box(-19,-75,38,9,'#bb853f',3)
 dot(0,0,62,white,'#bd8a43',6,filter="url(#shadow)")
 dot(0,0,50,'none','#e0eee7',8)
 path('M0 -50 A50 50 0 1 1 -50 0',green,8)
 for k in range(12):
  a=k*math.pi/6;line(40*math.sin(a),40*math.cos(a),34*math.sin(a),34*math.cos(a),'#8ba099',2)
 path('M-16 7L0 0L11 -28',ink,4);dot(0,0,5,coral);end()
def sequence():
 paper(93,29,316,280,white,-5,12)
 line(157,11,157,37,dim,1.2)
 dot(157,140,108,'none','#d4e5de',2);dot(157,140,105,'none',ink,1.4)
 for i in range(60):
  a=i*math.pi/30
  line(157+111*math.sin(a),140+111*math.cos(a),157+(114+5*(not i%5))*math.sin(a),140+(114+5*(not i%5))*math.cos(a),'#7b948d',1)
 for start,span,r,col in [(0,93,96,green),(110,39,97,coral),(162,103,97,blue),(275,62,96,gold),(165,54,77,gold),(300,54,77,'#66a999')]:
  def xy(theta,r=r):a=math.radians(theta);return f'{157+r*math.sin(a):.2f} {140-r*math.cos(a):.2f}'
  path(f'M{xy(start)} A{r} {r} 0 0 1 {xy(start+span)}',col,12)
  path('M'+xy(start+span,r+10)+'L'+xy(start+span+10)+'L'+xy(start+span,r-10)+'Z',col,1,col)
 txt(157,136,'Map  A',26,ink,700,'middle',font='Georgia,serif');txt(157,161,'2,400 bp',18,dim,500,'middle')
 end()
 paper(378,80,259,190,white,4,9)
 label(23,34,'FEATURES   /   06')
 for i,c in enumerate([green,blue,gold]):
  y=77+39*i
  txt(24,y+3,'0'+str(i+1),14,dim,500)
  line(59,y,236,y,'#afc0b7',1.5)
  for j in range(15):line(59+j*12,y-4,59+j*12,y+4,'#b0c5bb',1.2)
  for k in range(2):
   x=63+i*18+k*88;w=[55,47,34][i]
   path(f'M{x} {y-9}h{w}l10 9 -10 9h-{w}Z',c,0,c)
 end()
def image():
 paper(105,38,401,254,'#142e36',-5,12)
 pic=base64.b64encode((assets/'experiimage/field-2.png').read_bytes()).decode('ascii')
 paint(f'<image href="data:image/png;base64,{pic}" x="10" y="11" width="381" height="228.6" preserveAspectRatio="xMidYMid slice" />')
 box(195.74,84.82,73.82,61.91,'none',1,'#f5da91',stroke_width=3)
 label(201,76,'ROI 02','#ffe5a6',13)
 path('M47 155L134 99','#faf8ef',2)
 dot(47,155,4,coral);dot(134,99,4,coral)
 end()
 paper(427,113,201,181,white,6,11)
 label(19,31,'CHANNELS',ink,14)
 for i,c in enumerate([green,blue]):
  dot(27+i*82,52,5,c);txt(37+i*82,57,['Green','Blue'][i],15,dim,500)
 line(20,156,183,156,dim,1)
 for i,c in enumerate([blue,green]):
  pts=[(20+j*2,151-(14*math.sin(j/.9)*math.sin(j/19)**2+73*math.exp(-.004*(j-31-i*17)**2)+24*math.exp(-.035*(j-69+i*58)**2))*(.69+.3*i)) for j in range(82)]
  plot(pts,c,2.8)
 end()
def analysis():
 paper(117,30,314,278,white,-5,10)
 label(27,35,'SAMPLE  MATRIX',ink)
 for i in range(12):
  x=29+i*21
  box(x,53,18,8,[green,coral,blue][i//4],2)
  for j in range(10):
   v=math.sin(j*.94+i*.25)+.24*math.cos(j*4+i)
   color=['#287b78','#5fa59f','#a3c8bf','#d2e3db','#f1e8d4','#f4c390','#e69469','#c85845'][max(0,min(7,int(4+v*3.5)))]
   box(x,67+j*18,18,16,color,1.6)
 for i,c in enumerate(['#287b78','#5fa59f','#a3c8bf','#d2e3db','#f1e8d4','#f4c390','#e69469','#c85845']):box(28+i*17,257,17,6,c,0)
 end()
 paper(386,67,256,207,white,5)
 label(23,34,'DISTRIBUTION')
 for k,c in enumerate([green,'#66a695',coral,gold,blue,'#719abe']):
  x=41+k*35;y=[124,134,89,104,109,97][k]
  line(x,y-31,x,y+37,c,2)
  for v in [-31,37]:line(x-5,y+v,x+5,y+v,c,1.5)
  box(x-11,y-11,22,30,c,2,opacity=.86)
  line(x-11,y+2,x+11,y+2,white,3)
  if k in [1,2,4]:dot(x,y-46,3.5,white,c,1.6)
 line(21,182,235,182,dim,1.2)
 end()
def atlas():
 paper(128,35,349,267,'#2f647e',-7,11)
 for i in range(3):
  box(24+i*97,-14,94,38,['#d89d50','#7cbab0','#7b9bc5'][i],6)
 box(9,8,331,249,'#fffaf1',10)
 label(40,56,'DATA   INDEX',ink)
 for j,(s,col) in enumerate([('Expression',green),('Proteins',blue),('Imaging',coral)]):
  y=99+55*j
  box(27,y-25,289,46,'#f3f4ec',6)
  for i in range(3):box(47+8*i,y-6-(i%2)*6,5,14+(i%2)*6,col,1.4)
  txt(90,y+5,s,21,ink,600)
  ticks(224,y-11,[65,43],13)
 end()
 paper(429,72,183,210,white,7)
 label(22,33,'SOURCES',ink,14)
 for j,c in enumerate([green,blue,coral]):
  dot(33,64+j*43,9,c);ticks(56,58+j*43,[102-j*14,78-j*12],11)
 end()
 group('transform="translate(436 205) rotate(-7)"')
 path('M39 44L104 112','#20536a',19);line(51,56,60,66,'#e4aa61',20)
 dot(0,0,66,'#ecf7f4',ink,7)
 dot(0,0,58,'none','#98c1b4',2)
 for i in range(3):
  path(f'M-35 {-19+i*19}v12c0 16 70 16 70 0v-12',green,1.5,['#89c6b1','#509f97','#28857a'][i])
  paint(el('ellipse',cx=0,cy=-19+i*19,rx=35,ry=11,fill='#c9e5d9',stroke=green,stroke_width=1.4))
 end()
def pathway():
 paper(90,33,529,266,'#fdfef7',-3,13)
 label(27,36,'PATHWAY   /   NETWORK',ink)
 box(365,22,13,13,green,3);txt(386,34,'Set A',14,dim)
 box(432,22,13,13,gold,3);txt(453,34,'Set B',14,dim)
 box(24,56,481,187,'#f4f5e9',45)
 paint(el('ellipse',cx=193,cy=149,rx=135,ry=82,fill='#a4dac9',opacity=.48))
 paint(el('ellipse',cx=339,cy=149,rx=135,ry=82,fill='#eac681',opacity=.46))
 points=[(84,133),(151,90),(162,188),(230,129),(308,160),(369,98),(430,152),(370,207)]
 for i,j in [(0,1),(0,2),(1,3),(2,3),(3,4),(4,5),(5,6),(4,7),(7,6),(4,6)]:
  x,y=points[i];X,Y=points[j];a=math.atan2(Y-y,X-x)
  line(x,y,X,Y,'#5e8074',2.2)
  group(f'transform="translate({X-25*math.cos(a)} {Y-25*math.sin(a)}) rotate({math.degrees(a)})"')
  path('M0 0l-8 -4 0 8 Z','#5e8074',1,'#5e8074');end()
 for i,(x,y) in enumerate(points):
  c=green if i<3 else '#4a7358' if i<5 else '#b87828'
  dot(x,y,20,white,c,2.5);dot(x,y,11,c)
  if i in (3,4):dot(x,y,25,'none','#527058',1.3,stroke_dasharray='3 4')
 end()
 paper(481,206,157,80,'#255a4f',6,8)
 label(16,30,'SHARED',white,13)
 txt(16,60,'02',24,white,600)
 dot(101,43,21,'none','#8cc9b7',3);dot(120,43,21,'none','#ffd386',3);end()
def visualization():
 paper(134,36,416,270,'#ac6572',-6)
 end()
 paper(155,19,413,284,white,2,7)
 for x in [22,208,390]:
  for y in [18,140,266]:
   line(x-7,y,x+7,y,'#b8c5bf',1)
   line(x,y-7,x,y+7,'#b8c5bf',1)
 for x,y,s in [(34,43,'A'),(220,43,'B'),(34,165,'C'),(220,165,'D')]:
  txt(x,y,s,19,ink,700)
  if s!='D':path(f'M{x+22} {y-9}v89h130',dim,1.5)
 for k,c in enumerate([green,coral,blue]):
  x=77+k*43;y=88-17*k
  box(x-11,y,24,34,c,3,opacity=.25);line(x-12,y+16,x+13,y+16,c,2.2)
  for i in range(9):dot(x+7*math.sin(i*7+k),y+17*math.cos(i)+14,3.4,c)
 for k,c in enumerate([coral,green]):
  plot([(248+i*24,[104,86,95,74,83,58][i]-k*(i*3+9)) for i in range(6)],c,2.8,True)
 for k,c in enumerate([green,coral,blue]):
  x=74+k*43;h=[49,75,36][k]
  box(x,245-h,25,h,c,1)
  path(f'M{x+6} {235-h}h12m-6 0 v20 m-6 0h12',ink,1.6)
 for i,c in enumerate([green,blue,coral,gold]):
  path(f'M310 203L{276+68*(i%2)} {178+46*(i//2)}',dim,2)
  dot(276+68*(i%2),178+46*(i//2),14,c,white,2)
 dot(310,203,17,white,ink,2)
 end()
 paper(535,102,70,166,'#f6f4ee',10,5)
 for i,c in enumerate([green,coral,blue,gold]):box(13,13+i*36,44,32,c,3)
 end()
def build(item,draw):
 global layers
 layers=[]
 tint=['#e1efe5','#fbedd0','#d9efec','#eee9f7','#f7e3d6','#dfecf4','#e6efda','#f6e5e8'][catalog.index(item)]
 paint('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 720 340" width="720" height="340" role="img" aria-labelledby="subject">')
 paint('<title id="subject">'+escape(item['alt'])+'</title>')
 paint('''<defs><filter id="shadow" x="-40%" y="-45%" width="185%" height="205%">
 <feDropShadow dx="1.4" dy="3" stdDeviation="2" flood-color="#28443f" flood-opacity=".09"/>
 <feDropShadow dx="5" dy="12" stdDeviation="10" flood-color="#19332e" flood-opacity=".14"/>
 </filter><radialGradient id="glow" r=".68"><stop stop-color="#fffffb" offset="0"/><stop stop-color="'''+tint+'''" offset="1"/></radialGradient></defs>''')
 box(0,0,720,340,'url(#glow)',0)
 draw()
 paint('</svg>')
 (dest/(item['key']+'.svg')).write_text('\n'.join(layers)+'\n',encoding='utf8',newline='\n')
if __name__=='__main__':
 dest.mkdir(parents=True,exist_ok=True)
 for row,func in zip(catalog,[protocol,tool,sequence,image,analysis,atlas,pathway,visualization],strict=True):build(row,func)
