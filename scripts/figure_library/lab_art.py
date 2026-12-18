"""Original lab equipment, isometric plates, imaging and analysis objects. MIT."""
from illustration import *
LAB='取样与实验耗材'
MIC='成像与分析仪器'
BIO='细胞培养与细胞系'
DATA='计算与生物信息'
def cap(x,y,w,h,tone='teal',n=11):
    rx=w/2
    v=r(-rx,0,w,h,3,'@'+tone,tone,1.7)
    v+=e(0,h-2,rx,3,tone+'2',tone,1.2)
    for i in range(1,n):
        xx=-rx*cos(pi*i/n)
        v+=line(xx,2,xx,h-3,tone+'3',1,.58)+line(xx-1.3,2,xx-1.3,h-3,tone+'0',1.15,.66)
    return g(v+e(0,0,rx,4,'@'+tone,tone,1.4),x,y)
def ticks(x,y,n,step=10,w=12,stroke='steel'):
    return ''.join(line(x,y+i*step,x+(w if i%2==0 else w*.52),y+i*step,stroke,1.65,.9) for i in range(n))
def tube(kind='conical',tone='teal',solution='sky'):
    d='M68 45L68 132Q69 143 94 182Q100 191 106 182Q131 144 132 132V45Z'
    liquid='M72 95V134L96 179Q100 183 104 179L128 134V95Z'
    if kind in ('small','open'):
        d='M68 45L72 112L90 174Q100 193 110 174L128 112L132 45Z'
        liquid='M75 95L76 111L94 172Q100 184 106 172L124 111L125 95Z'
    if kind=='blood':
        d='M73 45L73 159C73 192 127 192 127 159L127 45Z'
        liquid='M77 95V158C77 186 123 186 123 158L123 95Z'
    v=p(d,'@ice','steel',2.1)+p(liquid,'@'+solution,solution,1.2)+e(100,95,23 if kind=='blood' else 25 if kind in ('small','open') else 28,4,'$'+solution,solution,1)
    v+=ticks(77 if kind!='blood' else 81,57,8,10,14,'steel3')
    v+=ln('M118 57V109',W,4.5,.78)
    if kind=='blood':v+=r(81,78,38,57,2,W,'steel',1.2)+''.join(line(87+(j%2)*2,86+j*3.7,112,86+j*3.7,'ink',1+(j%3)*.47) for j in range(12))
    if kind in ('small','open'):
        v+=e(100,45,37,7,'@ice','steel',1.6)+e(100,45,31,4,'steel2','steel',1.1)
        if kind=='open':
            v+=ln('M132 44Q175 47 163 30','steel',6)+g(r(-9,-34,18,68,5,'@aqua','teal',1.6)+e(-7,0,6,29,'@teal','teal',1.5),161,53,1,-29)
        else:v+=r(62,29,76,16,3,'@aqua','teal',1.7)+e(100,29,38,5,'$aqua','teal',1.6)+r(53, 30,16,9,2,'@aqua','teal',1)
    else:
        v+=cap(100,18, 60 if kind=='blood' else  70,27,tone,14)
    return v

def vial():
    v=r(62,49,76,118,11,'@ice','steel',2)+e(100,165,37,6,'@steel','steel',1.5)
    v+=p('M66 110H134V159Q100 169 66 159Z','@aqua','teal',1.2)+e(100,110,34,6,'$aqua','teal',1.2)
    v+=r(67,72, 60,52,4,'ice0','steel',1.1)+ticks( 70,81,5,8,9)
    v+=ln('M 90  80 H118M90 91H108M90 102H113','steel',2)
    return v+cap(100,25,79,35,'blue',15)+line(123,67,123,150,W,5,.52)
def pipette():
    v=r(94,18,12,27,2,'@steel','navy',1.5)+r(87,10,26,13,4,'@teal','teal',1.75)
    v+=r(78,40,12,60,5,'@ice','steel',1.7)+r(77,31,12,15,3,'@blue','blue',1.4)
    v+=p('M83 43Q82 35 100 34Q120 33 121 43Q120 55 131 54L140 54Q143 64 122 67L113 103Q111 111 89 108L80 66Z','@ice','steel',2)
    v+=p('M92 105H109L104 156H96Z','@steel','navy',1.6)+r(87,99,25,17,4,'@teal','teal',1.4)
    v+=p('M92 143H108L101 185H99Z','@sun','amber',1.3)
    v+=r(91,49,19,35,4,'@navy','ink',1.2)+''.join(r(95,53+i*9,11,6,1,'ice0' if i!=2 else 'sun1')+line(98,56+9*i,103,56+9*i,'navy',1) for i in range(3))
    return rot(v,26)
def glass(kind):
    if kind=='bottle':
        d='M77 45H123Q123 60 139 63Q160 68 160 94V159Q160 182 144 182H56Q 40 182 40 159V94Q40 68  60 63Q77 58 77 45Z'
        liq='M45 101H155V158Q155 174 143 176H57Q45 174 45 158Z'
        v=p(d,'@ice','steel',2)+p(liq,'@sky','sky',1.2)+e(100,101,55,6,'$sky','sky',1.3)+cap(100,19, 60,29,'blue',12)
        v+=r(54,92,66,58,3,W,'steel',1.2)+r(54,92,66,11,2,'teal1')+ticks(126,90,8,9,15)
        v+=ln('M 60 112H96M 60 123H108M 60 134H99','steel',2.45)+ln('M146  80 V144',W,6,.72)
        return v
    if kind=='flask':
        d='M81 24H119V79L172 161Q181 181 158 181H42Q19 181 28 161L81 79Z'
        v=p(d,'@ice','steel',2.1)
        v+=p('M67 109H133L165 161Q173 174 155 175H45Q27 174 35 161Z','@teal','teal',1.3)+e(100,109,33,4,'$aqua','teal',1.3)
        v+=r(76,19,48,10,4,'@ice','steel',1.45)+e(100,21,24,4,'steel1','steel',1.7)+ln('M89 35V81L56 136',W,4.5,.82)
        for i in range(6):v+=line(114+i*6,92+i*10,104+i*6-i%2*9,92+i*10,'steel3',1.7)
        return v
    v=p('M40  40 L21 26H172L161 33V165Q160 181 100 181Q40 181  40 165Z','@ice','steel',2)
    v+=p('M45 89H156V162Q156 174 100 174Q45 174 45 163Z','@sky','blue',1.25)+e(100,89,55,7,'$sky','blue',1.25)
    v+=e(100,26,71,7,'@steel','steel',1.5)+ln('M52  40 V143',W,6,.72)+ticks(118,52,11,10,25)
    v+=r( 60, 70,48,52,3,'ice0',None,1,.75)
    return v
for key,name,en,tags,v in [
    ('pipette','移液器','Micropipette','加样 枪头 移液枪 pipettor pipetting tip',pipette()),
    ('microtube','微量离心管','Microcentrifuge tube','EP管 样品管 eppendorf sample',rot(tube('small','teal','aqua'),16)),
    ('open-tube','开盖微量管','Open microtube','EP管 离心管 样品管 sample microcentrifuge',rot(tube('open'),12)),
    ('conical','锥形离心管','Conical tube','离心管 收集管 样品管 sample falcon',rot(tube(),16)),
    ('blood','带标签的采血管','Blood collection tube','标本 采血管 血样 血液 sample barcode',rot(tube('blood','iris','berry'),14)),
    ('vial','冻存管','Cryovial','样品 储存 冷冻管 storage aliquot vial',vial()),
    ('bottle','试剂瓶','Reagent bottle','溶液 储液瓶 玻璃瓶 buffer media',glass('bottle')),
    ('beaker','烧杯','Beaker','溶液 玻璃器皿 glassware',glass('beaker')),
    ('flask','锥形瓶','Erlenmeyer flask','三角瓶 烧瓶 溶液 玻璃瓶 glassware',glass('flask')),
    ('rack','样品管架','Sample rack','管架 样品 架子 离心管 sample tube rack',r(11,122,178,45,6,'@ice','steel',2)+''.join(fit(tube('conical',s,t),44+j*56,95,.58) for j,(s,t) in enumerate([('teal','aqua'),('amber','sun'),('blue','lilac')]))+r(10,119,180,26,6,'@steel','steel',1.7)+line(20,126,178,126,W,2,.66))
]:
    add(key,name,en,LAB,tags,v)

def plate(m,n):
    step=158/m
    height=n*step
    start=(200-height*.77)/2-6
    v=r(12,start+3,176,height*.77+14,7,'@steel','steel',2)
    v+=r(12,start-6,176,height*.77+13,6,'@ice','steel',1.6)
    for i in range(n):
        for j in range(m):
            x=21+step*(j+.5);y=start+step*.77*(i+.5)
            tone=('sky','aqua','sun','rose')[int(4*j/m)] if i<max(n-1,1) else 'ice'
            v+=e(x,y,step*.418,step*.315,'$'+tone,'steel',.9)
            v+=g(ln('M-7 1Q-6 -5 3 -4',W,1.5,.88),x,y,step/22)
    return v
def petri(kind='cells'):
    tone='clay' if kind=='colonies' else 'rose'
    v=p('M13 80 H187V119C187 175 13 175 13 119Z','@ice','steel',1.9)
    v+=e(100,114,81,41,'@'+tone,tone,1.5)
    if kind=='cells':
        for i in range(17):
            t=2.4*i;d=(i/17)**.5
            v+=g(p('M-12 0Q-8 -2 -4 -4Q1 -7 9 -2L13 2Q5 6 2 5L-9 3Z','@pink','rose',1.2)+e(0,0,4,2.5,'$iris','iris',.8),100+65*d*cos(t),111+31*d*sin(t),.81,sin(i)*35)
    elif kind=='colonies':
        for i in range(27):
            t=2.4*i;d=(i/27)**.5
            v+=e(100+67*d*cos(t),112+34*d*sin(t),4+i%3,3+i%2,'$cream','oat',.65)
    v+=e(100, 80,87,41,'ice0','steel',1.8,.32)+e(100, 80,87,41,None,'steel',1.9)
    v+=ln('M24 78C32 52 81 45 110 47M24 108V126M32 115V133',W,3.2,.75)
    return v
def slide():
    v=r(9,64,182,72,5,'@ice','steel',2)+r(12,67,38,66,4,'ice0',None,1,.9)
    v+=p(blob(115,100,49,23,.29,18,8),'@pink','rose',1.2)+dots(116,100,38,17,80,'iris2',82,1.45,.72)
    v+=r(76, 70,79,60,1,'ice0','steel',1,.19)+r(76, 70,79,60,1,None,'steel',1.1)
    v+=ln('M80 126L115 76M89 126L124 76',W,3,.64)+ticks(20, 80,4,10,21)
    return rot(v,-32)
def slidegel():
    v=r(13,27,174,146,5,'@ink','ink',2)+r(20,34,160,132,2,'ink3')
    for j in range(7):
        v+=r(26+j*22,42,14,6,1,'navy2')
        for k,y in enumerate(([56,67,80,95,112,132,152] if j==0 else ([72,115,127],[80,116],[71,127],[66,115],[86,132],[77,112,121])[j-1])):
            x=25+j*22
            v+=r(x-1,y-2,17,8,3,'aqua1',None,1,.21)+r(x,y,15,4,1,'ice0',None,1,.95 if k==0 else .7)
    return v
def tray():
    v=r(19,95,162,72,5,'@sky','blue',2)+r(19,54,162,60,9,'@sky','blue',2)
    v+=r(26, 60,148,45,3,'@ice','blue',1.6)
    for i in range(4):
        for j in range(10):
            tone='teal' if i<3 else 'sky'
            v+=g(r(-6,-28,12,30,2,'@'+tone,tone,1.4)+e(0,-28,6,2.5,'$'+tone,tone,1),37+j*14,75+i*8)
    return v+r(61,121,78,33,2,W,'blue',1)+ln('M70 131H126M70 142H109','blue',2)
def dish():
    v=p('M29 61H110L145 90H173V130H145L110 158H29Q17 158 17 143V76Q17 61 29 61Z','@ice','steel',2)
    v+=p('M 20 113H145V127L109 154H30Q 20 154 20 143Z','@clay','clay',1.4)
    v+=g(cap(0,0,57,31,'teal',10),180,110,1,90)
    v+=ln('M41 72H89M41  80 H72',W,4,.84)+ticks(42,90,6,10,19,'steel3')
    return rot(v,-22)
def dishwell():
    v=r(11, 90,178,54,8,'@steel','steel',2)+r(11,53,178,64,6,'@ice','steel',1.8)
    for j in range(8):
        v+=g(p('M-8 0V40L-4 62Q0 69 4 62L8 40V0Z','@ice','steel',1.4)+p('M-6 34V40L-2 62Q0 65 2 62L6 40V34Z','@aqua','teal',1)+e(0,0,10,4,'@sky','blue',1.3),26+j*21,69)
    return v
for key,zh,en,domain,tags,v in [
    ('plate-96','96 孔板','96-well microplate',LAB,'微孔板 板位 酶标板 多孔 96 well plate',plate(12,8)),
    ('plate-24','24 孔板','24-well plate',BIO,'多孔板 培养板 培养皿 24 well plate',plate(6,4)),
    ('plate-6','6 孔板','6-well plate',BIO,'细胞 培养板 培养皿 6 well plate',plate(3,2)),
    ('dish','细胞培养皿','Cell culture dish',BIO,'培养细胞 皿 体外 实验 petri culture',petri()),
    ('petri','培养皿与菌落','Petri dish with colonies',BIO,'培养皿 琼脂 平板 colonies agar',petri('colonies')),
    ('flask-culture','细胞培养瓶','Culture flask',BIO,'细胞 T瓶 T flask cell culture',dish()),
    ('slide','载玻片与组织切片','Section on a slide',MIC,'盖玻片 显微镜 组织 玻片 microscopy histology',slide()),
    ('gel','电泳条带示意','Illustrative gel lanes',MIC,'凝胶 胶图 示意 非数据 gel electrophoresis bands',slidegel()),
    ('tips','移液吸头盒','Pipette tip box',LAB,'枪头 枪头盒 吸头盒 移液器 tip box',tray()),
    ('strip','八联管','Eight-tube strip',LAB,'连排管 样品 8联管 strip tubes',dishwell())]:
    add(key,zh,en,domain,tags,v)

def panel(x,y,w=45,h=22):
    return g(r(0,0,w,h,4,'@navy','navy',1.4)+r(4,3,w*.55,h-6,1.8,'@aqua','ink',1)+line(9,8,w*.45,8,W,1.3,.75)+bead(w*.8,h/2,4,'sun'),x,y)
def microscope():
    body=p('M116 169V 70 Q116 24  90 26L 90 13C151 5 159 81 157 113V161Z','@ice','navy',2)
    body+=p('M140 66Q160 96 149 159H131V 80Z','@sky','blue',1.7)
    v=body+r(25,158,152,24,8,'@ice','steel',2)+r(30,174,142,10,4,'@navy','navy',1.5)
    v+=r(48,33,85, 20,6,'@steel','steel',2)+r(67,43,34,24,5,'@ice','navy',1.6)
    v+=rot(r(62,12,19,35,4,'@steel','navy',1.5)+r(61,6,22,17,4,'@navy','navy',1.5),-35,77,42)
    v+=e(83,65,34,10,'@navy','navy',1.6)
    for j in (-1,0,1):
        v+=g(r(-8,0,16,21,3,'@steel','navy',1.4)+r(-5,21,10,6,1,'@navy','ink',1.1)+r(-8,15,16,4,1,['red1','teal1','sun1'][j+1]),83+20*j, 60 if j else 68,1,-j*32)
    v+=r(24,111,115,10,2,'@navy','navy',1.5)+r( 40,106,74,5,1,'@sky','blue',1.1)+e(82,108,14,2,'rose1')
    v+=r(64,122,37,13,4,'@steel','navy',1.2)+e(83,154,25,7,'@sky','navy',1.5)
    v+=p('M 60 151L 70 134H95L105 151Z','sun0',None,1,.65)
    return v+c(145,127,19,'@navy','ink',1.6)+c(145,127,12,'@steel','navy',1.6)+bead(145,127,6,'blue')+bead(122,165,5,'teal')
def centrifuge():
    v=g(r(-77,-43,154,86, 30,'@ice','steel',2)+e(0,0,63,33,'@steel','steel',2)+e(0,0,52, 20,'@navy','navy',2),100, 60)
    v+=r(16,108,168,65,15,'@ice','steel',2)+r(16, 90,168,52,15,'@steel','steel',1.75)
    v+=e(100,106, 70,31,'@ice','steel',1.6)+e(100,106,62,25,'@navy','navy',1.5)
    for i in range(12):
        t=i*pi/6
        a=100+46*cos(t);b=106+17*sin(t)
        v+=e(a,b,7,4.3,'$teal' if i%3==1 else 'ink3','ice2',1)
    return v+e(100,101,16,10,'@steel','ink',1.5)+e(100,98,10,4,'@navy','ink',1.3)+panel(61,144,78,24)
def reader(kind):
    v=r(18,61,164,103,17,'@ice','steel',2.1)+r(26,158,148,11,4,'@navy','navy',2)
    v+=r(18, 30 if kind!='reader' else 47,164,57,12,'@steel','steel',1.9)
    if kind=='cycler':
        v+=r( 40, 20,120,46,9,'@sky','blue',2)+r(50,25,100, 20,5,'@blue','blue',1.4)
        v+=panel(64,98, 70,43)+r(29,100,25,39,4,'@steel','steel',1.5)+bead(156,124,10,'teal')
        for j in range(3):v+=line(36,111+j*8,47,111+j*8,'navy',2)
    else:
        v+=panel(114,55,55,24)
        v+=r(32, 90,137,42,4,'@navy','navy',2)+r(42,99,114,25,4,'ink3')
        v+=fit(plate(12,8),100,132,.64,0,.38)+r(45,155,110,10,4,'@blue','blue',1)
    return v
def analyzer():
    v=r(10,43,180,116,9,'@ice','navy',2)+r(16,158,168,12,4,'@navy','navy',2)+r(10,43,180,18,6,'@teal','teal',1.8)
    v+=r(27, 70, 50,71,5,'@navy','navy',1.7)+r(31,76,42,60,4,'ink3')
    for i in range(6):
        v+=line(36,84+i*8,69,84+i*8,'teal1',1.3,.6)
        v+=bead( 50+12*cos(i),84+i*8,3.5,'sun')
    v+=panel(108, 80,66,30)+r(108,123,65,14,2,'@steel','steel',1.25)
    for i in range(8):v+=line(115+i*7,126,115+i*7,134,'navy',2)
    return v+line(87,65,87,150,'steel',1.5)
def balance():
    v=r( 40, 20,120,112,3,'@ice','steel',1.6)+r( 50,34,100,86,2,'ice0','steel',1.2)+line( 60,110,140,39,W,4,.7)
    v+=r(22,126,156,47,12,'@ice','steel',2)+panel(65,140, 70,24)+bead(44,152,7,'teal')+bead(154,152,7,'rose')
    v+=e(100,118,52,11,'steel2','navy',2)+e(100,113,52,11,'@steel','steel',1.5)
    v+=p('M72 112Q81 103 93 92Q102 86 116 104L130 112Q105 118 72 112Z','@cream','oat',1.25)
    v+=r(38,15,124,14,4,'@steel','navy',1.8)
    return v
def cold():
    v=r(36,11,128,178,10,'@ice','steel',2.2)+r(44, 20,112,53,4,'@sky','blue',1.7)+r(44,79,112,102,5,'@steel','steel',1.6)
    for yy in ( 30,94):v+=r(49,yy,8,31 if yy==30 else 54,3,'@navy','navy',1.1)
    v+=panel(91,28,50, 20)+loop(6,lambda i,t:rot(ln('M100 128L100 99M90 106L100 115L110 106','ice0',4),60*i,100,128))
    for i in range(8):v+=line(76+8*i,167,76+8*i,176,'navy',2)
    return v
for key,zh,en,domain,tags,v in [
    ('scope','光学显微镜','Light microscope',MIC,'显微镜 物镜 成像 荧光 显微成像 imaging microscopy',microscope()),
    ('centrifuge','台式离心机','Benchtop centrifuge',MIC,'离心 仪器 spin rotor',centrifuge()),
    ('reader','微孔板读板仪','Microplate reader',MIC,'酶标仪 吸光 检测 仪器 plate reader',reader('reader')),
    ('thermal','热循环仪','Thermal cycler',MIC,'PCR 仪器 温控 PCR machine',reader('cycler')),
    ('analyzer','台式分析仪','Benchtop analyzer',MIC,'分析仪器 仪器 仪器设备 instrument analytical',analyzer()),
    ('balance','分析天平','Analytical balance',LAB,'称量 天平 称重 仪器 scale weighing',balance()),
    ('freezer','样品冷冻箱','Laboratory freezer',LAB,'冰箱 样本保管 冷冻 储存 sample cold storage',cold())]:
    add(key,zh,en,domain,tags,v)

def trace(x,y,w,h,plots='bars',frame=True):
    v=r(0,0,w,h,4,'#ffffff','steel',1.3) if frame else ''
    if plots in ('bars','traces'):
        v+=line(.12*w,.84*h,.93*w,.84*h,'navy',1.7)+line(.12*w,.12*h,.12*w,.84*h,'navy',1.7)
    if plots=='bars':
        for j,hi in enumerate([.29,.45,.32,.63]):
            v+=r((.2+.18*j)*w,(.83-hi)*h,.115*w,h*hi,2,'@'+['teal','teal','rose','rose'][j],['teal','teal','berry','berry'][j],1.15)
            xx=(.26+.18*j)*w
            v+=line(xx,(.83-hi)*h,xx,(.76-hi)*h,'navy',1.55)+line(xx-3,(.76-hi)*h,xx+3,(.76-hi)*h,'navy',1.55)
    if plots=='traces':
        for j in range(3):
            v+=g(ln('M18 76Q34 75 43 44T57 27Q61 35 66  60T84 76',['teal','rose','blue'][j],2.25),(j-1)*6,9*j,w/100,0,h*(1-.125*j)/100)
    if plots=='heatmap':
        for i in range(7):
            for j in range(6):
                scale=sin(i*1.45+cos(j*.9)*1.64)
                color=['blue2','sky1','ice1','rose0','clay1','rose2'][max(0,min(5,int((1+scale)*3)))]
                v+=r((.12+.13*j)*w,(.085+.119*i)*h,.12*w,.107*h,0,color)
    if plots=='network':
        coords=[(.24,.68),(.37,.33),(.51,.52),(.68,.78),(.81,.43),(.73,.21),(.15,.21),(.45,.84)]
        for i,j in [(0,1),(1,2),(0,2),(2,3),(3,4),(2,4),(1,5),(1,6),(4,5),(0,7)]:
            u,t=coords[i];l,z=coords[j]
            v+=line(u*w,t*h,l*w,z*h,'steel',1.8)
        for i,(u,t) in enumerate(coords):v+=bead(u*w,t*h,min(w,h)*(.061 if i!=2 else .1),['teal','blue','rose','iris'][i%4])
    return g(v,x,y)
def monitor():
    v=r(83,132,34,36,3,'@steel','navy',2)+r(55,163,90,10,4,'@steel','navy',1.8)
    v+=r(11,28,178,116,9,'@navy','ink',2.3)+r(19,36,162,92,4,W,'ink',1.4)
    v+=r(19,36,162,15,2,'ice1')+bead(26,43,3,'rose')+bead(36,43,3,'sun')+bead(46,43,3,'teal')
    v+=trace(21,53,76,71,'heatmap',False)+trace(100,54, 70, 70,'bars',False)
    return v+bead(100,136,2,'aqua')
def files():
    v=r(55,25,119,151,5,'@aqua','teal',2)+r(41,19,119,151,5,'@ice','steel',1.9)+r(26,34,119,151,5,'ice0','steel',1.9)
    v+=r( 40,48,74,6,2,'teal1')+line( 40, 60,124, 60,'steel',3)
    return v+trace( 30,62,112, 80,'traces',False)+ticks(44,146,3,9,81)
def db():
    v=''
    for i in range(2,-1,-1):
        v+=g(p('M 30 0V36C 30 63 170 63 170 36V0Z','@sky','blue',1.8)+e(100,0, 70, 20,'$ice','blue',1.65)+bead(145,32,4.7,'mint')+line(45,28,45, 30,W,6,.76),0,39+i*44)
    return v
def binder():
    v=r(27,15,146,172,8,'@teal','teal',2.35)+r( 30,12,140,167,7,'@cream','oat',2)+r(33,10,134,165,6,'#fffdf6','oat',1.4)
    for j in range(7):
        v+=r(17,24+j*22,25,7,3,'@steel','navy',1.1)
    for j in range(4):
        v+=r(54, 50+27*j,12,12,2,None,'teal',1.5)+r(77, 50+27*j,75-6*(j%2),3,1,'steel2')+r(77,59+27*j, 50,3,1,'steel1')
        if j<2:v+=g(ln('M0 6L4 10L14 -3','teal',2.7),56,50+27*j)
    return v+r(54,26,65,7,2,'teal1')+p('M128 135H149V184L138 176L128 184Z','@rose','rose',1.2)
def camera():
    v=r(24,38,39,22,3,'@navy','ink',1.6)+r(67, 30, 60,30,7,'@steel','navy',1.7)+r(10,50,180,105,12,'@steel','navy',2)
    v+=r(11,76,178, 70,7,'@navy','ink',2)+r(24,55,28,11,4,'@ice','navy',1.4)+bead(170,63,7,'teal')
    v+=c(100,109,51,'@steel','navy',1.9)+c(100,109,44,'@navy','ink',1.7)+c(100,109,34,'@teal','ink',2)+c(100,109,23,'$ink','ink',1.2)
    return v+bead(87,93,11,'ice',.79)+c(112,122,5,'aqua0',None,1,.65)
for key,name,en,dom,kw,v in [
    ('monitor','分析工作站','Analysis workstation',DATA,'电脑 数据分析 屏幕 热图 图表 生物信息 computer screen',monitor()),
    ('archive','数据库','Database',DATA,'数据库 储存 数据 资料库 data server storage',db()),
    ('report','数据报告','Scientific report',DATA,'报告 文件 文档 数据 results file',files()),
    ('book','实验记录本','Laboratory notebook',DATA,'笔记本 记录 protocol checklist notes lab book',binder()),
    ('camera','成像相机','Imaging camera',MIC,'成像 采集 照片 camera image',camera()),
    ('bars','柱状图示意','Bar chart symbol',DATA,'示意图 图表 统计 diagram schematic plot',trace(17,27,166,146,'bars',False)),
    ('network','网络关系示意','Network diagram',DATA,'节点 连接 网络 关系 graph interaction',trace(6,6,188,188,'network',False)),
    ('heatmap','热图示意','Heatmap symbol',DATA,'热图 组学 示意图 图表 matrix heat map',trace(11,15,178,170,'heatmap',False))]:
    add(key,name,en,dom,kw,v)

def scientist(style=0,coat=True):
    hair='earth' if style==1 else 'ink'
    skin=['cream','clay','earth','cream'][style]
    outline='oat' if skin=='cream' else 'clay' if style==1 else 'earth'
    v=''
    if style in (0,2):v+=e(100,76,45,61,'@'+hair,hair,2)
    else:v+=p('M66 76Q42 47 62 25Q71 10 90 14Q132 -1 142 34Q150 48 133 76Z','@'+hair,hair,1.9)
    v+=p('M23 183Q25 133 54 122L84 111H116L146 122Q175 133 177 183Z','@ice' if coat else '@sky','steel' if coat else 'blue',1.85)
    v+=p('M76 116L124 116L100 178Z','@teal','teal',1.5)
    v+=p('M86 91H114V112L121 117Q100 145 79 117L86 112Z','@'+skin,outline,1.45)
    for i in (-1,1):v+=e(100+34*i, 70,7,10,'@'+skin,outline,1.45)
    v+=p('M66 46Q100 17 134 46V 70 Q130 107 100 108Q 70 107 66 70Z','$'+skin,outline,1.55)
    if style in (0,2):
        v+=p('M63  60 Q65 16 100 25Q142 22 137  60 L112 30 Q97 49 63 60Z','@'+hair,hair,1.6)
    else:v+=p('M66 60 Q52 32 82  20 Q123 11 139 43L134 57L125 41Q92 53 74 41Z','@'+hair,hair,1.5)
    if coat:
        v+=p('M81 111L59 126L 70 136L 60 144L99 181Z M119 111L141 126L130 136L140 144L101 181Z','ice0','steel',1.6)
        v+=r(129,151,29,18,2,W,'steel',1)+r(129,151,29,6,1,'teal1')+line(134,163,149,163,'steel',1)
    else:v+=ln('M77 115Q100 166 123 115','blue',3)
    v+=ln('M94 91Q100 95 106 91','earth',1.8)+e(86,71,2,3,'ink3')+e(114,71,2,3,'ink3')
    if style in (0,3):
        v+=r(70, 60,27, 20,7,'ice0',None,1,.46)+r(103, 60,27, 20,7,'ice0',None,1,.46)+r(70, 60,27, 20,7,None,'navy',2.3)+r(103, 60,27, 20,7,None,'navy',2.3)+line(97,68,103,68,'navy',2)
    return v
def clock():
    v=r(88,8,24,19,3,'@steel','navy',1.5)+rot(r( 90,18,20,19,4,'@aqua','teal',1.6), 40,100,109)
    v+=c(100,107,78,'@teal','teal',2.2)+c(100,107,67,'ice0','teal',2)
    v+=p('M100 107V50A57 57 0 0 1 149.4 135.5Z','@sun')
    v+=loop(12,lambda i,t:rot(line(100,47,100,54,'navy',2.35),30*i,100,107))
    v+=ln('M100 61V107L134 127','ink',5)+bead(100,107,6,'rose')
    return v
def paperstack():
    v=''
    for i,z in enumerate([-11,0,11]):
        v+=rot(g(r(39, 20,115,156,4,W,'steel',1.7)+r( 50,34,76,7,3,'teal1')+ticks( 50,56,6,10,85)+r(52,121,36,37,3,'@sky','blue')+ticks(94,126,4,9,49),-20+i* 20,0),z)
    return v
PEOPLE='研究人员与队列'
for key,name,en,dom,kw,v in [
    ('scientist','研究人员与实验服','Scientist in a lab coat',PEOPLE,'科研人员 科学家 研究者 实验室 researcher laboratory',scientist()),
    ('scientist-b','实验室研究员','Lab researcher',PEOPLE,'科研人员 科学家 研究者 实验室 investigator scientist',scientist(1)),
    ('participant','参与者','Research participant',PEOPLE,'人群 随访 受试者 human study individual',scientist(2,False)),
    ('cohort','研究队列','Study cohort',PEOPLE,'参与者 受试者 人群 分组 participants people sample population',fit(scientist(1,False),53,82,.5)+fit(scientist(2,False),147,82,.5)+fit(scientist(3,False),100,115,.6)),
    ('team','研究团队','Research team',PEOPLE,'合作 实验室 研究人员 协作 researchers collaboration',fit(scientist(1),53,82,.5)+fit(scientist(2),147,82,.5)+fit(scientist(),100,115,.61)),
    ('timer','计时器','Timer',LAB,'时间 闹钟 计时 秒表 定时器 timer stopwatch clock',clock()),
    ('papers','参考文献','Scientific publications',DATA,'研究 论文 文献 paper literature review articles',paperstack()),
    ('laptop','笔记本电脑','Laptop and network graph',DATA,'网络 笔记本电脑 便携 computer network graph',r(23,40,154,102,5,'@navy','navy',2)+r(30,46,140,88,1,W)+p('M23 141H177L193 159H7Z','@steel','steel',2)+trace(47,49,105, 80,'network',False)+r(83,144,34,7,1,'ice0'))]:
    add(key,name,en,dom,kw,v)
