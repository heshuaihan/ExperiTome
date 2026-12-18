"""Model organisms, ecology and plant illustrations. Original shapes, MIT."""
from illustration import *
from cell_art import nucleus,mito
ORG='模式动物与胚胎'
PLANT='植物与藻类'
MICRO='微生物与真菌'
ECO='生态与生物多样性'
def mouse(pale=True):
    tone='ice' if pale else 'ash'
    v=ln('M143 122C186 121 204 70 169 48C146 35 120 57 125 75','clay',6)+ln('M143 122C186 121 204 70 169 48C146 35 120 57 125 75','pink1',3.25)
    v+=p('M75 140Q64 151 42 148Q36 152 45 154L58 156Q65 155 83 146M145 134Q143 149 109 152Q98 159 119 159L152 156Q163 152 155 126Z','@clay','clay',1.3)
    v+=e(53,84,16,18,'@pink','steel',1.8)
    v+=p('M12 120C23 115 31 93 58 94Q80 76 111  70 C139 64 167 82 168 111C181 161 119 145 101 146Q81 149 66 136Q42 140 12 126Z','$'+tone,'steel',2)
    v+=p('M22 126Q50 134  60 125Q105 142 145 136Q135 143 103 144Q83 150 65 135Q37 140 22 126Z','ice0',None,1,.8)
    v+=p('M68 105C54 93 61  60 82  70 C99 76 96 100 79 106','@'+tone,'steel',1.8)
    v+=p('M69 97C58 79 76  60 85  80 Q91 95 77 99Z','@pink','clay',1.1)
    v+=c(43,112,5.1,'ink3','ink',1.2)+c(41.3,110,1.55,W)+e(13,124,4.8,3.78,'@rose','clay',1.2)
    v+=ln('M28 121L10 115M28 124L6 127M29 126L12 133','steel',.9)
    v+=p('M125 110Q106 138 133 141Q112 145 102 151Q92 160 106 161L132 158Q160 151 153 139','@'+tone,'steel',1.55)
    v+=p('M96 124Q89 146  70 147Q63 155 72 156L81 156Q93 154 104 136','@'+tone,'steel',1.6)
    return v+ln('M78 151Q72 146 59 154Q63 159 77 156M114 153Q96 150 91 160Q95 164 110 160','clay',3)
def fish():
    v=p('M121  80 Q86 39 67 52L68 71M121 119L89 150L86 122 M39 100C33 72 14 79 8 65Q18 100 8 138Q30 128 39 100Z','@sun','oat',1.8)
    v+=p('M27 95C82 84 103 42 169 77Q180 80 191 97C173 133 103 145  60 113Q 40 105 27 105Z','@sky','navy',1.8)
    v+=p('M30 103Q89 122 149 105L186 99Q175 122 129 129Q100 138  60 111Z','cream0')
    for i in range(-2,3):
        d=f'M32 {100+i*2}Q 60 {100+i*4}  90 {97+i*9}Q122 {96+i*12} 144 {95+i*11}'
        v+=ln(d,'blue',4.1 if abs(i)<2 else 2.75)
    v+=p('M149  70 Q133 90 151 123Q164 116 165 109','@aqua','navy',1.55)
    v+=p('M141 104Q124 112 112 139Q143 133 147 114Z','@sun','oat',1.1)
    v+=ln('M144 112L121 132M70 63L86  70 M11 74L34 98M12 126L33 103M177 103L188 100','oat',1.25)
    return v+c(165,90,10,'$sun','navy',1.5)+c(165,90,6.4,'ink3')+c(163,88,2.3,W)
def worm():
    d='M20 56C49 4 123 32 96 74C80 100 10 128  50 155C92 184 98  90 139 96Q162 96 163 129Q164 151 186 161'
    v=ln(d,'teal',18)+ln(d,'@aqua',15)+ln(d,'teal2',6)+ln(d,'sun0',3.6)
    v+=c(20,56,7,'$mint','teal',1)+e(34,39,4,4,'$amber','amber',.9)+c(50, 30,4,'$amber','amber',1.2)
    for x,y,a in [(89,82,-43),(74,96,-34),(61,106,-39),(47,119,-40),( 40,133,-73),(43,145,44)]:
        v+=rot(e(x,y,6.8,3.7,'$pink','rose',.8),a,x,y)
    v+=ln('M60 155Q69 164 85 143Q105 113 117 108','iris',2.1)
    v+=p('M161 153Q170 175 198 165Q186 155 173 144','@aqua','teal',1.35)
    return fit(v,100,100,.96)
def fly():
    v=''
    for s in (-1,1):
        side=ln('M98 76L59 60L58 28L41 12M88 88L 40 80 L27 60L10 52M89 102L58 114L37 158L12 172','earth',4)
        v+=g(side,0 if s==1 else 200,0,s,0,1)
    v+=p('M74 102Q62 158 100 181Q136 160 125 103Z','@sun','earth',2)
    for i in range(4):v+=g(ln('M78 113Q100 127 122 113','earth',5.4),0,14*i,1)
    v+=e(100, 90, 30,36,'$amber','earth',2)
    for s in (-1,1):
        side=p('M91 89C52 87 2 129 24 151C38 165 94 121 91 89Z','@ice','steel',1.45,.92)+ln('M24 147Q 60 109 88 94L48 147M45 126L59 131M53 118L47 103','steel',1.15)
        side+=ln('M91 29L79 18L 60 11','earth',2.3)
        v+=g(side,0 if s==1 else 200,0,s,0,1)
    v+=e(100,44,29, 20,'$oat','earth',1.6)
    for x in [80,120]:v+=e(x,43,13,18,'$red','red',1.75)+dots(x,43,10,15,27,'red3',x,1,.52)
    return fit(v,100,100,.84,-12)
for key,zh,en,kw,v in [
    ('mouse','实验小鼠','Laboratory mouse','老鼠 鼠 小鼠 动物模型 白鼠 Mus musculus rodent mice',mouse()),
    ('zebrafish','斑马鱼','Zebrafish','鱼 斑马鱼 Danio rerio fish',fish()),
    ('nematode','秀丽隐杆线虫','Caenorhabditis elegans','线虫 Caenorhabditis elegans C.elegans C elegans nematode worm',worm()),
    ('fly','果蝇','Fruit fly','黑腹果蝇 模式昆虫 Drosophila melanogaster fly',fly())]:
    add(key,zh,en,ORG,kw+' model organism',v)

def embryo(n):
    v=c(100,100,84,'$cream','clay',2)+c(100,100,78,'$ice','clay',1.5)
    def cell(x,y,k):
        return c(x,y,k,'$pink','clay',1.6)+bead(x+3,y-4,k*.37,'lilac')+dots(x,y,k*.81,k*.81,22,'clay3',int(x),1,.34)
    if n==1:v+=cell(100,100, 70)
    if n==2:v+=g(cell(63,100,36)+cell(137,100,36),0,-55,1,0,1.55)
    if n==4:
        for x in [68,132]:
            for y in [68,132]:v+=cell(x,y,31)
    if n==8:
        v+=loop(6,lambda i,t:cell(100+50*cos(t),100+50*sin(t),24))+cell(100,87,21)+cell(100,117,21)
    return v+ln('M27 75Q40 39 76 27',W,3,.89)
for n,label in [(1,'受精卵'),(2,'二细胞胚'),(4,'四细胞胚'),(8,'八细胞胚')]:
    add(f'embryo-{n}',label,f'{n}-cell embryo',ORG,f'胚胎 发育 卵裂 胚 细胞 分裂 {n} cell cleavage development',embryo(n))
def leaf(x=100,y=100,k=1,a=0,tone='leaf'):
    v=p('M0 4Q-3 -21 -20 -33C-50 -54 -45 -100 0 -145C44 -118 59 -57  20 -29Q3 -17 0 4Z','$'+tone,'pine',2.2)
    v+=p('M0 -5Q4 -27 26 -38C56 -72 29 -126 0 -145Z',tone+'2',None,1,.5)
    v+=ln('M0 22V-139','pine',4.2)+ln('M0 22V-136','leaf0',1.85)
    for i in range(4):
        for s in (-1,1):
            v+=g(ln('M0 0Q23 -13 35 -38','leaf0',2.5,.88),0,-31-i*24,s*[.81,.97,.81,.43][i],0,[.88,.89,.78,.61][i])
    return g(v,x,y,k,a)
def seedling():
    v=ln('M99 97Q93 131 105 190M99 110L63 140L48 171M99 119L126 142L136 178M98 143L73 163L70 181M99 162L115 175L119 187','oat',3.7)
    v+=ln('M70 134L56 134M122 137L129 155L112 163 M73 164L64 163M56 153L59 172M99 136L89 143','oat',1.8)
    return v+ln('M100 110L100 59','pine',5)+leaf(99,84,.6,-60)+leaf(102,71,.62,53)+leaf(97,58,.33,-15,'pine')
def plantcell():
    v=r(13,21,174,158,24,'@leaf','pine',2.3)+r(21,29,158,142,18,'$mint','pine',1.5)+r(24,32,152,136,16,'$mint','teal',1.5)
    v+=p('M81 51H136Q152 51 152 76V126Q152 151 124 149H84Q68 148 79 133Q97 105 68 86Q40 60 81 51Z','$ice','teal',1.6)
    v+=nucleus(54,115,.32,False)+mito(47,63,.16,-49)+mito(144,150,.17,-33)
    for x,y,a in [(99, 40,8),( 50,145,22),(158,87,73),(151,50,38),(96,157,-9),(165,125,90)]:v+=g(e(0,0,15,6,'$leaf','pine',1)+ln('M-8 0H10','pine',1.6,.65),x,y,1,a)
    return v
def chloroplast():
    v=e(100,100,92,55,'@leaf','pine',2.2)+e(100,100,86,49,'$leaf','pine',1.2)
    for i in range(3):v+=ln(f'M32 { 90+i*11}Q100 {114-i*11} 167 { 90+i*11}','pine',3.4)
    for x,y,n in [( 40,110,4),( 70, 90,5),( 80,132,5),(110,102,6),(140,128,6),(159,93,3)]:
        for i in range(n):
            v+=e(x,y-i*4.6,15,4,'@pine','pine',1.2)
    v+=dots(100,100,73,41,26,'pine3',117,1.2,.5)
    return rot(v,-26)
def stoma():
    v=e(100,100,53,82,'$mint','pine',1.7)+e(100,100,22,53,'pine2','pine',1.7)
    for a in [1,-1]:
        x=p('M88 25C47 11 -2 104 42 161Q79 207 97 165C106 137 65 135 87  80C96 65 107 40 88 25Z','$mint','pine',2.3)
        x+=e(55,100,13,18,'$lilac','iris',1.5)
        for i,j,k in [( 60,65, 30),(78,50,10),( 40,84,-76),(50,126,42),( 70,144,65),( 80,167,27)]:x+=rot(e(i,j,10,5,'$leaf','pine',1.2),k,i,j)
        v+=g(x,196 if a<0 else 4,0,a,0,1)
    return rot(v, 20)
def rosette():
    return ''.join(leaf(100,100,k,i*137.5,'pine' if k>.5 else 'leaf') for i,k in enumerate([.63,.61,.58,.56,.53,.5,.44,.39,.32,.28,.22]))+bead(100,100,7,'sun')
for key,name,en,kw,v in [
    ('leaf','叶片与叶脉','Leaf and veins','植物 叶脉 leaf plant veins',leaf( 60,155,.98,36)),
    ('plant','双子叶幼苗','Seedling with roots','根系 栽培 植物 seedling root plant',seedling()),
    ('rosette','拟南芥莲座叶','Arabidopsis rosette','拟南芥 叶子 model plant Arabidopsis thaliana',rosette()),
    ('plant-cell','植物细胞剖面','Plant cell section','细胞器 细胞壁 液泡 植物 plant cell vacuole',plantcell()),
    ('chloroplast','叶绿体剖面','Chloroplast section','光合作用 基粒 类囊体 细胞器 photosynthesis thylakoid',chloroplast()),
    ('stomata','气孔与保卫细胞','Stoma with guard cells','表皮 保卫细胞 叶片 气孔 stomata leaf epidermis',stoma())]:
    add(key,name,en,PLANT,kw,v)

def yeast():
    v=rot(e(142,50,39, 30,'@cream','oat',2.1)+e(142,50,33,24,'$sun','oat',1.25)+e(153,45,12,14,'$iris','iris',1.3),-30,142,50)
    v+=e( 80,112, 60, 70,'@cream','oat',2.2)+e( 80,112,54, 60,'$sun','oat',1.4)
    v+=nucleus( 90,94,.26,False)+e(64,131,27,31,'$ice','steel',1.5)+mito( 50, 80,.14,-59)+mito(109,134,.16,-62)
    return v+dots( 80,114, 50,59,46,'oat3',19,1,.39)+ln('M32 79Q48  50  70 48',W,3,.73)
def bacillus():
    d='M145 123Q167 113 161  90 Q166  50 121  60 L48  70Q16  80 24 117Q30 147 62 141Z'
    v=ln('M150  90 Q204 120 163 147T166 184M150 98Q188 113 171 142T182 175','teal',2)
    for i in range(12):
        x= 40+9*i
        v+=line(x,74-i,x-6, 50-i,'teal',1.65)+line(x,134-i,x+9,153-i,'teal',1.7)
    v+=p(d,'$mint','teal',2.1)+fit(p(d,'$aqua','teal',1.3),99,100,.91)
    v+=ln('M65 114C82  90 82  70 111  90 S127 105 109 105S73  70 74 96S100 127 107 116S97  70 92  90 Q74 129  60 104','iris',3.1)
    v+=dots(91,101,59,24,42,'teal3',8,1.9,.68)+e(131,85,9,6,None,'amber',2)
    return fit(v,97,99,.85,-18)
def fungus():
    v=''
    for x,y,a in [(45,143,-10),(94,77,8),(141,66,27),(118,146,135)]:
        v+=g(ln('M0 0Q3 -34 25 -43M10 -27L2 -62M18 -38L39 -47','teal',11)+ln('M0 0Q3 -34 25 -43M10 -27L2 -62M18 -38L39 -47','aqua1',8)+ln('M-3 -14L8 -11M2 -42L11 -44','teal',1.6),x,y,1,a)
    v+=ln('M15 154Q62 147 76 96Q109  40 184  80M60 126Q 100 117 147 176','teal',18)+ln('M15 154Q62 147 76 96Q109  40 184  80M60 126Q 100 117 147 176','aqua1',14)
    return v+ln('M37 139L42 158M56 128L 60 140M66 102L80 111 M96  80 L104 90 M116  60 L119  70 M146  60 L145  70 M92 123L88 135M119 134L110 144','teal',1.42)
def tree():
    v=p('M93 62L95 124L58 77L54 89L91 145L79 182H115L105 145L145  90 L135 85L106 121L105 62Z','@earth','earth',1.8)
    for i,(x,y,s) in enumerate([(52,86,37),(125,62,44),(156, 90,28),(83, 50,39),(98,97,32),(57, 60,26),(134,104,22),( 90, 70,24)]):
        v+=p(blob(x,y,s,s,.24,18,i),'$pine' if i<3 else '$leaf','pine',1.4)
    return v+ln('M95 150L93 171M101 140L111 121','cream1',2,.65)
def habitat():
    v=p('M9 156L53 61L73 78L112 23L175 145Z','@sky','steel',1.8)+p('M84 62L112 24L141 81L119 66L105 74L103 53Z','ice0')
    v+=p('M9 156Q61 64 142 109L187 155L134 176H47Z','@leaf','pine',1.7)
    v+=p('M134 117Q78 122 95 135Q138 158  60 176H126Q155 159 112 138Q90 128 134 117Z','@sky','blue',1.25)
    v+=fit(tree(),154,111,.44)+fit(tree(), 40,144,.32)
    return v+bead(47,39,17,'sun')
for key,name,en,dom,kw,v in [
    ('yeast','出芽酵母','Budding yeast',MICRO,'酵母菌 真菌 酿酒酵母 芽殖 fungal Saccharomyces',yeast()),
    ('bacillus','杆状细菌示意','Rod-shaped bacterial cell',MICRO,'原核 微生物 细菌 鞭毛 prokaryote bacteria flagellum',bacillus()),
    ('fungus','分枝菌丝','Branched hyphae',MICRO,'真菌 菌丝 丝状 hypha fungus fungi',fit(fungus(),100,95,.86)),
    ('tree','阔叶乔木','Broadleaf tree',ECO,'森林 树木 植物 林地 forest environment',tree()),
    ('watershed','流域生境','Watershed habitat',ECO,'生态 水文 环境 群落 生境 环境生态 habitat watershed ecology river',habitat())]:
    add(key,name,en,dom,kw,v)
