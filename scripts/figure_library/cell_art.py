"""Hand-drawn cell and tissue elements. SPDX-License-Identifier: MIT."""
from illustration import *

CELL='细胞与细胞器'
IMM='免疫与血液'
NEU='神经与组织'
MEM='细胞膜与囊泡'

def nucleus(x=100,y=100,k=1,pores=True):
    v=c(100,100,75,'@lilac','iris',2.5)+c(100,100,68,'$lilac','iris',1.6)
    v+=p('M45 82Q58 47 96 43Q64 60 65 110Q52 100 45 82','lilac0',None,1,.56)
    for i,(cx,cy,s) in enumerate([(75,78,19),(114,121,22),(125,79,15),(73,125,11)]):
        v+=p(blob(cx,cy,s,s*.94,.62,14,i+2),'iris1',None,1,.54)
    v+=dots(100,100,59,59,45,'iris2',5,1.8,.55)
    v+=c(111,105,20,'$iris','iris',1.6)+dots(111,105,16,16,20,'iris3',6,1.5,.45)
    if pores:
        v+=loop(18,lambda i,t:rot(e(100,28,5,4,'@iris','iris',1)+e(100,28,2.8,1.7,'iris3'),i*20))
    else:v+=ln('M37 64Q54 32 91 29',W,2,.75)
    return fit(v,x,y,k)
def mito(x=100,y=100,k=1,angle=-21):
    out='M12 116C6 71 53 47 90 50C122 52 128 68 157 70C191 72 198 115 174 136C146 160 117 133 87 131C47 128 19 155 12 116Z'
    inner='M21 112C21 77 55 55 90 59C122 62 130 78 157 79C183 81 187 114 168 129C145 148 118 124 89 122C50 119 22 143 21 112Z'
    v=p(out,'@amber','clay',2.4)+p(inner,'$sun','amber',1.6)
    zig='M28 92Q31 91 39 107Q44 114 47 108C52 102 32 81 45 74C58 67 60 111 72 107C84 103 61 63 77 62C93 61 82 106 96 108C110 110 99 66 113 70C127 74 105 118 120 121C134 124 126 83 140 81C154 79 133 125 146 128C159 131 151 88 168 87'
    v+=ln(zig,'clay',6.6)+ln(zig,'amber1',4)+g(ln(zig,'sun0',1.3),-.7,-.8)
    v+=ln('M19 97Q34 54 84 54M129 66Q141 73 157 74','cream0',2.5,.86)
    v+=dots(70,94,40,23,15,'clay3',4,1.1,.46)+dots(145,104,22,17,7,'clay3',1,1,.5)
    return fit(v,x,y,k,angle)
def golgi(x=100,y=100,k=1,angle=0):
    v=''
    for i,(yy,sz) in enumerate([(150,.69),(127,.81),(103,.91),(79,.94),(54,.83)]):
        d='M-89 -7C-90 -28 -72 -23 -59 -14Q-7 26 62 -12C81 -23 95 -12 88 3Q83 12 69 9Q61 6 47 11C11 25 -17 25 -56 9Q-62 6 -71 7Q-86 12 -89 -7Z'
        v+=g(p(d,'@teal' if i<2 else '@aqua','teal',2)+ln('M-81 -11Q-78 -18 -65 -12Q-9 30 62 -8Q80 -18 82 -8',W,2.6,.54)+ln('M-44 10Q0 28 42 10','teal2',2,.5),100,yy,sz)
    v+=''.join(bead(i,j,s,'aqua' if s>5 else 'teal') for i,j,s in [(19,52,6),(37,23,9),(58,41,4),(54,20,4),(86,43,6),(157,28,7),(182,36,5),(184,123,8),(171,152,4),(39,170,6),(17,141,9),(31,119,3),(148,164,6)])
    return fit(v,x,y,k,angle)
def er(x=100,y=100,k=1,rough=True,angle=0):
    v=''
    for i in range(4):
        s='M-21 44Q-49 14 -63 -10C-87 -57 -8 -30 -3 -54C3 -76 43 -56 57 -21Q64 -1 83 5C106 17 81 35 67 20C49 1 49 -19 23 -8Q-4 8 -22 -6C-36 -16 -49 -6 -34 17Q-27 26 -14 35Q-8 45 -21 44Z'
        path=p(s,'@sky' if rough else '@lilac','sky' if rough else 'iris',2.2)
        path+=ln('M-57 0C-88 -49 -10 -22 0 -49C5 -62 31 -53 48 -25',W,3,.64)
        path+=e(74,15,8,4,'blue3' if rough else 'iris3',None,1,.62)
        if rough:
            path+=''.join(c(i,j,3.1,'$blue','blue',1) for i,j in [(-58,-18),(-66,-27),(-36,-34),(-23,-22),(4,-43),(12,-59),(25,-50),(45,-31),(56,-22),(65,0),(18,-17),(-17,-10)])
        v+=g(path,92,141-i*22,.86,-8)
    return fit(v,x,y,k,angle)
def cell_body():
    outer='M22 57C46 6 93 13 123 18C156 24 195 59 185 109C175 161 138 188 87 184Q36 180 19 136C10 112 4 91 22 57Z'
    v=p(outer,'@aqua','teal',2.35)+fit(p(outer,'$ice','teal2',1.5,.76),100,100,.935)
    v+=ln('M23 64Q50 8 121 23M23 131Q18 119 18 111',W,2.2,.96)
    v+=dots(100,99,77,77,128,'teal2',42,1.1,.48)
    v+=nucleus(88,97,.495,False)+er(124,81,.39,True,54)+golgi(89,150,.34,-8)
    v+=mito(60,45,.26,-22)+mito(146,139,.24,-34)+mito(39,112,.21,72)
    for i,j,s in [(93,41,11),(51,146,8),(148,104,7),(78,146,4),(159,74,6),(29,82,5),(157,91,4)]:
        v+=bead(i,j,s,'sun' if s<7 else 'rose')
    return v
add('animal-cell','动物细胞剖面','Animal cell cutaway',CELL,'细胞器 真核 细胞核 线粒体 高尔基体 cytoplasm cell organelles nucleus',cell_body())
add('mitochondrion','线粒体与嵴','Mitochondrion with cristae',CELL,'线粒体 内膜 嵴 外膜 mitochondria respiration',mito())
add('nucleus','细胞核与核孔','Nucleus and nuclear pores',CELL,'核仁 染色质 细胞器 nuclei chromatin nucleolus',nucleus(k=1.12))
add('golgi','高尔基体与囊泡','Golgi apparatus',CELL,'高尔基复合体 囊泡 细胞器 vesicle stack',golgi())
add('rough-er','粗面内质网','Rough endoplasmic reticulum',CELL,'内质网 细胞器 RER 核糖体 ribosome',er(k=1.05))
add('smooth-er','滑面内质网','Smooth endoplasmic reticulum',CELL,'内质网 细胞器 SER',er(k=1.05,rough=False))
# Bilayers and intracellular compartments

def lipid(x,y,angle=0,k=1):
    v=ln('M-2 0L-2 10L-4 14L-4 22M2 1L3 22','oat',1.65)+c(0,0,4.7,'$aqua','teal',1)
    return g(v,x,y,k,angle)
def bilayer(channel='',y=100):
    v=r(7,y-24,186,48,7,'sun0',None,1,.75)
    for j in range(17):
        for direction in (-1,1):v+=lipid(12+j*11,y+direction*24,0 if direction<0 else 180,1.03)
    if channel:
        v+=ln(f'M100 {y-38}v76','aqua0',40)
        unit=p('M-10 -35C-11 -49 -32 -51 -38 -37C-43 -26 -29 -19 -32 -6C-36 10 -47 22 -35 39C-27 50 -10 44 -11 33L-16 21Q-18 7 -11 0Q-3 -7 -9 -18Z','@iris','iris',1.9)
        unit+=ln('M-32 -35Q-26 -44 -19 -37M-26 -24Q-18 -12 -25 1Q-31 18 -29 24',W,3,.46)
        v+=g(unit,100,y)+g(unit,100,y,-1,0,1)
        if channel=='ion':
            for xx,yy in [(91,15),(113,35),(100,75),(101,137),(76,175),(130,182)]:
                v+=bead(xx,yy,7,'amber')+line(xx-3,yy,xx+3,yy,W,1.6)+line(xx,yy-3,xx,yy+3,W,1.6)
        else:
            v+=g(p('M-7 -35Q-1 -24 -9 -4Q-8 9 -7 35C-2 44 11 43 12 28Q6 5 10 -28Q7 -42 -7 -35Z','@lilac','iris',1.6),100,y)
    return v
def vesicle(cargo):
    v=c(100,100,79,'$ice','teal',2)
    if cargo:
        for i,(xx,yy,rad) in enumerate([(100,96,12),(73,89,9),(76,115,7),(116,70,6),(131,108,9),(109,130,8),(90,60,6)]):
            v+=bead(xx,yy,rad,['rose','sun','iris'][i%3])
    v+=loop(72,lambda i,t:rot(lipid(100,17,0,.64),i*5))
    v+=loop(48,lambda i,t:rot(lipid(100,43,180,.64),i*7.5))
    return v
def lysosome():
    v=c(100,100,79,'@pink','rose',2.2)+c(100,100,72,'$pink','rose',1.5)
    v+=dots(100,100,64,64,36,'rose2',25,2,.68)
    a=p('M-9 -6Q-2 -15 7 -9L0 -2L10 2Q8 14 -5 10Q-14 6 -9 -6Z','@iris','iris',1.2)
    for i,(x,y,k) in enumerate([(103,44,.65),(75,67,.9),(110,80,1.25),(95,137,1.2),(62,115,.7),(141,126,.9),(145,74,.7),(119,146,.8)]):v+=g(a,x,y,k,i*48)
    v+=ln('M49 97q14 15 22 -4t28 6M108 113q9 -13 15 -7t21 4','clay3',3.4)
    return v+ln('M39 73Q52 45 79 37',W,3,.75)
def ribosome():
    v=p('M38 95C14 77 43 50 57 54C59 21 112 15 122 43C147 36 179 63 167 94Q153 128 110 108Q74 131 38 95Z','$aqua','teal',2.2)
    v+=ln('M43 74Q55 63 66 71M61 56Q73 58 77 69M126 44Q131 56 119 67 M137 79Q147 65 161 73','teal',2,.6)
    v+=ln('M8 121C59 140 67 93 107 115S157 111 191 117','clay',7)+ln('M8 121C59 140 67 93 107 115S157 111 191 117','sun1',3)
    v+=p('M42 136Q48 121 70 121Q94 109 119 127Q156 112 161 138Q165 160 132 161Q110 182 91 168Q56 177 52 153Q39 152 42 136Z','$sky','blue',2)
    return v+ln('M55 149Q73 151 78 142M132 161Q110 162 112 141','sky',2,.64)
def centriole():
    def part():
        val=''
        for i in sorted(range(9),key=lambda i:sin(tau*i/9)):
            t=tau*i/9
            for a in [-.16,0,.16]:
                x=28*cos(t+a);y=13*sin(t+a)
                val+=r(x-3.5,y-52,7,104,3.5,'@aqua','teal',.8)
        val+=e(0,-52,26,11,'teal2','teal',.9)
        for i in range(9):
            t=tau*i/9
            for a in [-.16,0,.16]:val+=e(28*cos(t+a),13*sin(t+a)-52,3.6,2.5,'aqua0','teal',.8)
        return val
    return g(part(),65,74,.86,-26)+g(part(),123,127,.87,61)
add('membrane','磷脂双分子层','Phospholipid bilayer',MEM,'膜脂 双层 质膜 细胞膜 lipid membrane',bilayer())
add('channel','离子通道','Ion channel',MEM,'膜蛋白 阳离子 通道蛋白 membrane ion',bilayer('ion'))
add('transmembrane','跨膜蛋白','Integral membrane protein',MEM,'膜蛋白 质膜 双层 蛋白 membrane lipid receptor',bilayer('protein'))
add('vesicle','脂质双层囊泡','Lipid bilayer vesicle',MEM,'细胞膜 脂质体 脂质 磷脂 liposome membrane',vesicle(False))
add('cargo','含内容物的囊泡','Vesicle with cargo',MEM,'细胞膜 细胞器 囊泡 分泌 vesicular transport',vesicle(True))
add('lysosome','溶酶体与水解酶','Lysosome',CELL,'溶酶体 水解酶 囊泡 细胞器 lysosomal',lysosome())
add('ribosome','核糖体与信使 RNA','Ribosome and messenger RNA',CELL,'大亚基 小亚基 翻译 蛋白 mRNA translation',ribosome())
add('centriole','中心粒对','Centriole pair',CELL,'中心体 中心粒 微管 centrosome microtubule',centriole())

def antibody(x,y,k,ang=0,tone='iris'):
    d='M0 0V-15L-11 -29M0 -15L11 -29'
    return g(ln(d,tone,6)+ln(d,tone+'1',3.6)+ln('M-13 -22L-7 -15M13 -22L7 -15',tone,2.6),x,y,k,ang)

def biconcave(x=100,y=100,k=1,ang=-26):
    v=e(100,106,83,57,'@red','red',2.1)+e(100,96,82,53,'$red','red',2.1)
    v+=e(100,97,47,27,'@berry',None,1,.83)+e(100,95,42,22,'red2',None,1,.68)
    v+=p('M61 100C67 76 126 71 140 97Q120 89 110 101Q81 116 61 100Z','red3',None,1,.38)
    v+=ln('M30 85C42 56 94 46 131 55','red0',4.5,.87)+ln('M65 117Q91 136 130 119','clay0',2.5,.58)
    return fit(v,x,y,k,ang)

def immune(kind,tone,granules=0):
    rng=random.Random(709)
    v=''
    if kind=='macrophage':
        outline='M40 38Q49 49 50 33C50 15 62 9 68 16C81 41 103 11 117 18C132 23 121 35 150 30C188 27 160 51 180 57C202 66 174 73 182 94Q194 112 171 123Q158 128 174 141C192 159 177 168 142 157C121 152 143 187 118 185C90 189 90 170 70 181Q45 194 49 169Q53 146 26 152C12 151 8 135 27 121Q40 109 20 104C-2 91 21 86 22 67C21 52 1 47 13 34Q26 28 40 38Z'
        v=p(outline,'$mint','pine',2.4)+fit(p(outline,None,'pine2',1.8,.64),100,100,.925)
    else:
        if kind=='b':v+=loop(13,lambda i,t:rot(antibody(100,35,.72,0,'teal'),360*i/13))
        if kind=='t':
            receptor=r(96,12,8,26,4,'@rose','rose',1.2)+r(90,12,6,15,3,'@iris','iris',1.2)
            v+=loop(15,lambda i,t:rot(receptor,i*24))
        if kind=='nk':
            unit=r(98,17,4,18,2,'@teal','teal',1)+e(100,17,5,4,'@amber','amber',1)
            v+=loop(12,lambda i,t:rot(unit,i*30))
        shape=blob(100,100,74 if kind in ('b','t','nk') else 84,74 if kind in ('b','t','nk') else 84,.052,35,22)
        v+=p(shape,'$'+tone,tone,2.2)
        v+=fit(p(shape,None,tone+'0',2.8,.68),100,100,.94)+ln('M49 73Q59 53 84 44',W,3,.65)
    v+=dots(100,100,61,61,74,tone+'2',3,1.5,.53)
    if granules:
        for i in range(granules):
            t=rng.random()*tau;d=rng.random()**.5*73
            v+=bead(100+cos(t)*d,100+sin(t)*d,rng.uniform(2,4.7),'rose' if kind=='eos' else 'iris',.83)
    if kind in ('b','t','nk'):
        v+=p(blob(94,103,53,51,.09,13,4),'$iris','iris',1.6)+dots(92,103,44,40,54,'iris3',98,2,.5)
        v+=p('M56 100Q68 72 99 66Q75 62 64 75Z','lilac0',None,1,.55)
        if kind=='nk':
            for i in range(8):
                t=-.79+i*.26;v+=bead(100+59*cos(t),100+59*sin(t),3.8,'berry')
    elif kind=='neutro':
        v+=ln('M74 74Q76 96 100 105T124 128Q128 88 139 80','iris',10)
        for i,j,a in [(66,81,-26),(94,127,-55),(136,83,25)]:
            v+=rot(e(i,j,22,31,'$iris','iris',1.8),a,i,j)+dots(i,j,16,21,15,'iris3',i,1.6,.55)
    elif kind=='eos':
        v+=ln('M74 116Q104 135 127 112','iris',12)
        for i in (70,130):v+=rot(e(i,98,22,37,'$iris','iris',1.9),(-20 if i>100 else 20),i,98)
    else:
        v+=p('M58 70C82 40 153 62 126 81C105 94 96 91 104 114C120 159 67 155 54 125Q42 92 58 70Z','$iris','iris',1.8)
        v+=dots(74,98,15,30,23,'iris3',39,1.7,.42)+dots(104,73,19,10,9,'iris3',5,1,.5)
        for i,j,s in [(134,123,12),(76,51,6),(138,78,5),(117,145,8),(40,93,6),(55,146,5)]:
            v+=bead(i,j,s,'amber' if kind=='macrophage' else 'sky')
    return v

def dendritic():
    v=''
    for i in range(11):
        d='M-16 -23C-20 -35 1 -44 -13 -61Q-28 -78 -27 -83Q-24 -83 -17 -76Q-7 -65 -11 -83L-12 -92Q-3 -87 -4 -67Q1 -50 2 -63Q6 -86 19 -89C9 -81 7 -66 11 -61Q17 -75 24 -72Q12 -62 11 -52Q7 -41 16 -28Z'
        v+=rot(g(p(d,'@mint','pine',1.4),100,100,1,0,(.97 if i%2==0 else .82)),i*32.7)
    return v+p(blob(100,100,42,42,.16,22,7),'$mint')+nucleus(100,102,.35,False)

add('erythrocyte','红细胞','Red blood cell',IMM,'红血球 红细胞 血液 erythrocyte rbc blood',biconcave())
add('platelets','血小板','Platelets',IMM,'凝血 platelet thrombocyte', ''.join(g(p(blob(0,0,38,25,.17,10,i),'$lilac','iris',1.8)+dots(0,0,23,13,22,'iris2',i,2.8,.78),x,y,k,ang) for i,(x,y,k,ang) in enumerate([(58,75,1,-25),(139,52,.8,41),(135,125,1.3,-38),(62,148,.65,-19)])))
for key,zh,en,kw,tone,n in [
    ('b','B 淋巴细胞','B cell','B细胞 B淋巴细胞 B cell 抗体 BCR','mint',0),
    ('t','T 淋巴细胞','T cell','T细胞 T淋巴细胞 T cell TCR','sky',0),
    ('nk','自然杀伤细胞','Natural killer cell','NK细胞 天然杀伤细胞 NK cell','aqua',0),
    ('neutro','中性粒细胞','Neutrophil','中性粒细胞 多形核 白细胞 granulocyte','ice',112),
    ('eos','嗜酸性粒细胞','Eosinophil','嗜酸粒细胞 粗颗粒 双叶核 granulocyte','pink',200),
    ('mono','单核细胞','Monocyte','单核细胞 monocytes','sky',0),
    ('macrophage','巨噬细胞','Macrophage','吞噬细胞 巨噬细胞 phagocyte','mint',0)]:
    add(key+'-cell',zh,en,IMM,'免疫 白细胞 immune blood '+kw,immune(key,tone,n))
add('dendritic','树突状细胞','Dendritic cell',IMM,'DC 免疫 抗原提呈 antigen presenting cell',dendritic())

def junction():
    v=p('M72 11Q80 46 56 54C10 74 19 123 60 123H142C177 121 188 74 147 57Q124 46 128 11','@sky','blue',2.2)
    v+=ln('M79 11Q87 45 57 61Q27 78 35 97',W,3,.79)
    for x,y in [(54,84),(87,75),(116,82),(142,74),(67,108),(126,109)]:
        v+=c(x,y,11,'$ice','blue',1.2)
        for ax,ay in [(0,-5),(-4,2),(4,3)]:v+=bead(x+ax,y+ay,2.5,'rose')
    v+=mito(101,45,.24,33)
    v+=p('M82 122Q91 121 87 111C85 93 113 92 110 111Q106 123 119 122','ice0','blue',2)
    for x,y in [(99,109),(101,119),(104,130),(87,135),(117,142),(59,134),(128,131)]:v+=bead(x,y,3.3,'rose')
    v+=p('M13 167C31 141 70 154 106 154Q174 147 187 166L187 188H13Z','@mint','pine',2)
    for x in (47,78,116,151):
        v+=g(p('M-10 -9Q-9 -15 -4 -9Q0 -4 4 -9Q9 -16 10 -10L7 13Q0 17 -7 13Z','@iris','iris',1.4),x,154)
    return v

def neuron():
    v=''
    for i,(x,y,angle,k) in enumerate([(47,66,-48,.82),(56,60,-8,.83),(65,66,36,.89),(66,77,78,.87),(48,78,-107,.76),(51,81,-157,.74)]):
        limb='M-5 0C-1 -20 -14 -28 -13 -39Q-18 -50 -30 -54M-12 -37L-9 -54M-13 -24Q6 -31 11 -47L21 -55M11 -47L10 -61M-22 -49L-19 -57'
        v+=g(ln(limb,'blue',3.2)+ln(limb,'sky1',1.8)+p('M-8 2Q-3 -13 -14 -30Q-4 -25 -2 -14L3 1Z','sky2'),x,y,k,angle)
    v+=ln('M64 80C117 87 78 148 143 151Q157 149 166 166L180 173M152 154L165 142L180 143M163 162L171 156M165 141L168 130M162 162L159 179','blue',4.8)
    v+=ln('M64 80C117 87 78 148 143 151Q157 149 166 166L180 173M152 154L165 142L180 143M163 162L171 156M165 141L168 130M162 162L159 179','sky1',2.6)
    for x,y in [(180,173),(180,143),(171,156),(168,130),(159,179)]:v+=bead(x,y,4.2,'sky')
    for x,y,angle,w in [(87,99,65,24),(99,127,63,24),(126,148,14,27)]:
        v+=g(r(-w/2,-7,w,14,6,'@sun','amber',1.4)+line(-w/2+6,-3,w/2-5,-3,W,2,.7),x,y,1,angle)
    v+=p('M34 61Q49 66 56 46Q57 65 77 57Q65 68 83 76Q68 75 80 91Q60 81 49 97Q54 82 32 86Q46 75 34 61Z','$sky','blue',1.7)
    return v+c(57,73,10,'$iris','iris',1.3)+bead(60,73,3,'iris')

def glial(kind):
    n=9 if kind=='astro' else 6
    v=''
    for i in range(n):
        a=i*360/n
        if kind=='astro':
            v+=rot(g(p('M-13 -17Q-10 -31 -19 -46L-23 -54L-29 -61L-23 -59L-11 -50L-18 -70Q-18 -83 -12 -84Q-8 -65 -2 -61L0 -82L9 -91L5 -60L13 -69Q26 -77 26 -73Q11 -56 11 -46Q4 -34 12 -8Z','@aqua','teal',1.6),100,100,1,0,1-i%3*.08),a)
        else:
            d='M100 87Q83 77 99 54L90 34L73 28M95 45L112 33L118 17M112 33L128 26M88 33L95 12M98 62L115 54L128 39M95 67L76 56L63 50'
            v+=rot(ln(d,'iris',3)+ln(d,'lilac1',1.45),a,100,100)
    s=37 if kind=='astro' else 27
    return v+p(blob(100,100,s,s,.15),'$aqua' if kind=='astro' else '$lilac')+nucleus(100,100,s/138,False)

def myelin():
    v=r(9,90,182,20,8,'@amber','amber',2)
    for x in (25,106):
        v+=r(x,69,69,62,16,'@teal','teal',2)
        for d in range(4):v+=e(x+58,100,13-1.9*d,31-5*d,'@aqua' if d%2==0 else '@teal','teal',1.4)
        v+=r(x+58,90,18,20,7,'@amber','amber',1.3)+e(x+75,100,4,9,'sun1','amber',1)
        v+=line(x+10,80,x+40,80,W,4,.67)
    return rot(v,-25)

add('neuron','髓鞘化神经元','Myelinated neuron',NEU,'神经细胞 树突 轴突 髓鞘 neuron axon dendrites',fit(neuron(),108,102,.94))
add('synapse','化学突触','Chemical synapse',NEU,'突触前 突触后 囊泡 神经递质 vesicle neurotransmitter synaptic terminal',junction())
add('astrocyte','星形胶质细胞','Astrocyte',NEU,'星形胶质 神经胶质 星型 glia neural glial',glial('astro'))
add('microglia','小胶质细胞','Microglia',NEU,'胶质 神经免疫 小胶质 microglial brain immune',glial('micro'))
add('myelin','轴突与髓鞘','Axon with myelin sheath',NEU,'有髓神经纤维 郎飞结 神经元 myelinated nodes of Ranvier sheath',myelin())
