"""Nucleic acids and macromolecular symbols. Schematic illustrations, MIT."""
from illustration import *
MOL='核酸与蛋白'
GEN='基因组与表观遗传'
def dna():
    # A ribbon runs in front at every other crossing. Each half uses the same mean line.
    ribs='';near='';far=''
    def point(t,phase):
        return (11+178*t,100+29*sin(t*4*pi+phase))
    for i in range(4):
        for j in range(1,6):
            x,y=point((i+j/6)/4,0);colors=['sun2','clay2','iris1','aqua2']
            ribs+=line(x,min(y,200-y),x,99,colors[(i+j)%4],3.35)+line(x,101,x,max(y,200-y),colors[(i+j+1)%4],3.35)
    for phase,tone in [(0,'teal'),(pi,'blue')]:
        for i in range(5):
            ts=[max(0,min(1,(i+(q-10)/20)/4)) for q in range(21)]
            path='M'+' L'.join(num(x)+' '+num(y) for x,y in (point(t,phase) for t in ts))
            part=ln(path,tone,10.5)+ln(path,tone+'1',7.4)+g(ln(path,tone+'0',1.7,.74),0,-1.7)
            if (i+(phase>0))%2:far+=part
            else:near+=part
    return rot(far+ribs+near,-31)
def rna():
    def xy(t):return 12+176*t,100+25*sin(t*3.6*pi)
    v=''
    for i in range(22):
        t=i/21;x,y=xy(t);angle=(cos(t*3.6*pi)*32)
        v+=g(r(-2.5,-26,5,24,2,'@'+['rose','teal','sun','iris'][i%4],['rose','teal','sun','iris'][i%4],.9),x,y,1,angle)
    path='M'+' L'.join(num(x)+' '+num(y) for x,y in (xy(i/62) for i in range(63)))
    return rot(v+ln(path,'blue',9)+ln(path,'sky1',6)+g(ln(path,W,1.6,.75),0,-1.4),-23)
def chromosome(dual=True):
    v=''
    for i in (-1,1) if dual else [1]:
        d='M52 29Q66 57 87 75Q95 87 88 98Q68 123 54 169'
        if i>0:d='M148 29Q134 57 113 75Q105 87 112 98Q132 123 146 169'
        tone='iris' if i<0 else 'blue'
        t=ln(d,tone,33)+ln(d,'@'+tone,29)
        for y in (33,45,59,116,141,154,170):
            xx=100+i*(11+.63*abs(y-89) if y<89 else 12+.455*(y-89))
            t+=g(ln('M-10 1Q0 3 11 0',tone,3,.33),xx,y,1,(34*i if y<89 else -25*i))
        v+=t+g(ln(d,W,3.5,.45),-4,-4)
    return v+e(100,87,17,10,'$plum','iris',1.4)
def nucleosome():
    v=''
    for x,y in [(78,75),(117,78),(80,118),(116,117)]:
        v+=c(x,y,32,'$iris','iris',1.7)
    for x,y in [(65,95),(106,95),(137,99),(92,131)]:v+=c(x,y,26,'$lilac','iris',1.5)
    d='M11 168Q36 176 59 147Q113 171 152 133C173 107 172 97 145 103Q101 125 63 103C24 81 31 55 65 61Q111 86 150 60Q176 48 186 31'
    return v+ln(d,'teal',12)+ln(d,'aqua1',8)+g(ln(d,W,1.9,.75),0,-2)
def ig(mode):
    v=''
    def pair(tone):
        return r(-9,1,18,36,8,'@'+tone,tone,1.65)+r(-9,40,18,33,8,'@'+tone,tone,1.65)+line(0,36,0,41,tone,2)+ln('M-4 24V10Q-3 6 3 7M-4 49V64',W,2,.66)
    if mode!='fab':
        v+=line(94,137,106,137,'blue',2)+line(94,141,106,141,'blue',2)
        for x in (89,111):v+=g(pair('blue'),x,105)
    if mode!='fc':
        for a in (-1,1):
            arm=g(pair('blue'),0,-71)+g(pair('aqua'),-22,-71)
            arm+=ln('M-8 -49H-14M-8 -22H-14','teal',2)+p('M-8 -62Q0 -75 8 -62 M-31 -62Q-22 -75 -13 -62',None,'sun2',4)
            if mode=='bound':arm+=g(p(blob(-11,-82,16,17,.33),'$rose','rose',1.8))
            if mode=='fab' and a>0:break
            v+=g(arm,86 if a<0 else 114,93,1 if a<0 else -1,-36 if a<0 else 36,1)
        if mode!='fab':v+=ln('M85 91L89 107 M115 91L111 107 M90 99H110 M90 103H110','blue',3.4)
    if mode=='fab':v=fit(v,177,172,1.68)
    if mode=='fc':v=fit(v,100,33,1.62)
    if mode=='bound':v=fit(v,100,106,.89)
    return v
def protein():
    v=''
    for i,(x,y,k) in enumerate([(81,83,44),(130,66,42),(121,133,47),(62,124,41),(60,79,29)]):
        v+=p(blob(x,y,k,k,.3,17,i+2),'$sky','blue',1.6)
    v+=ln('M37 74Q76 67 98 96Q141 78 127 56 M110 149Q89 131 102 112Q73 120 60 104','blue',2,.56)
    return v
for key,name,en,kw,body in [
    ('dna','DNA 双螺旋','DNA double helix','核酸 基因 遗传 genome dsDNA',dna()),
    ('rna','单链 RNA','Single-stranded RNA','核糖核酸 mRNA transcript message',rna()),
    ('chromosome','复制后的染色体','Replicated chromosome','染色单体 细胞分裂 姐妹染色单体 DNA chromatid',chromosome()),
    ('nucleosome','核小体与 DNA','Nucleosome','组蛋白 染色质 核小体 histone chromatin',nucleosome()),
    ('protein','球状蛋白','Globular protein','折叠 结构 酶 分子 enzyme protein',protein()),
    ('igg','IgG 抗体','IgG antibody','免疫球蛋白 抗体 蛋白 immunoglobulin',ig('full')),
    ('bound-igg','抗原与抗体结合','Antigen-bound antibody','免疫 抗原抗体 复合物 IgG',ig('bound')),
    ('fab','抗体 Fab 片段','Fab fragment','免疫 抗原结合 抗体 immunoglobulin antibody',ig('fab')),
    ('fc','抗体 Fc 片段','Fc fragment','免疫 恒定区 抗体 immunoglobulin antibody',ig('fc'))]:
    add(key,name,en,GEN if key in ('chromosome','nucleosome') else MOL,kw,body)

def binding(complexed=False):
    v=p('M35 76C46 54 75 46 74 66C72 85 86 90 100 79C114 68 119 81 133 75C151 67 127 50 146 50C164 53 192 82 178 107C190 139 158 171 128 161Q90 196 62 164C18 166 9 121 22 100Q12 78 35 76Z','$teal','teal',2.1)
    v+=ln('M22 100Q40 123 71 115M36 79Q61 86 64 97M178 107Q148 93 125 115Q105 149 89 126M127 159Q134 143 125 130','teal',2,.61)
    v+=ln('M29 88Q36 79 47 83M46 70Q56 60 62 61M32 118Q41 141 60 141',W,3,.6)
    sub=p('M82 33Q94 14 117 29Q137 24 135  40L136 60Q133 72 118 69Q101 69 94 76Q73 83 79 61Z','$amber','amber',2)
    return v+g(sub,0,3 if complexed else -15)
def folded():
    v=''
    for i,angle in enumerate([-9,9,-9]):
        strip=''
        for j in reversed(range(4)):
            s=35*j
            strip+=g(p('M-23 -10Q10 -28 22 -13L22 3Q-2 10 -22 24L-22 5Q-9 -2 13 -9Q-3 -4 -23 6Z','@blue','blue',1.35),0,s,1,0,.98)
            strip+=g(p('M-23 -10L22 13Q28 18 21 29L-23 6Q-30 1 -23 -10Z','@sky','blue',1.45),0,s)
        v+=g(strip,34+i*59, 47+i%2*9,.87,angle)
    return v
def receptor():
    v=''
    for i in range(17):
        for mult in (-1,1):
            point=11+i*11
            v+=g(ln('M-2 0V19M2 0V19','oat',1.6)+c(0,0,4.4,'$aqua','teal',1),point,109+mult*20,1,0 if mult<0 else 180)
    for i in range(7):
        x= 50+i*16
        y=78 if i%2 else 139
        if i<6:v+=ln(f'M{x} {y}q8 {(-27 if i%2 else 27)} 16 0','iris',4.6)
        v+=g(r(-6,0,12,66,6,'@lilac','iris',1.7)+line(-2,8,-2,52,W,1.7,.73),x-2,75,1,-4 if i%2 else 3)
    v+=ln('M47 78Q25 53 48 37Q63 39 75 28M145 137Q151 152 148 161Q135 184 123 165','iris',4.3)
    return v+bead(75,28,5,'iris')
def lipids():
    v=c(100,100,76,'$sun','amber',2)
    for i in range(13):
        d=i*tau/13
        v+=g(r(-6,-21,12,42,6,'@amber','amber',1.1),100+52*sin(d),100-52*cos(d),1,i*360/13)
    v+=c(100,100,44,'$cream','amber',1.4)+loop(36,lambda i,t:rot(c(100,23,6,'$aqua','teal',1),10*i))
    return v+dots(100,100,39,39,36,'amber2',4,3,.6)
add('enzyme','酶与底物','Enzyme and substrate',MOL,'蛋白活性位点 substrate binding protein',binding())
add('complex','酶与底物复合物','Enzyme substrate complex',MOL,'蛋白结合 活性位点 complex binding',binding(True))
add('helices','蛋白螺旋结构域','Helical protein domains',MOL,'蛋白质 二级结构 α 螺旋 helix ribbon folding',folded())
add('gpcr','七次跨膜受体','Seven-pass transmembrane receptor',MOL,'膜蛋白 受体 信号通路 GPCR receptor',receptor())
add('micelle','胶束剖面','Spherical micelle', '软物质与纳米材料','脂质 纳米 生物材料 lipid particle',lipids())
