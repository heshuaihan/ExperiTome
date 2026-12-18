"""Original anatomical diagrams and tissue sections, MIT. Schematic orientation."""
from illustration import *
from cell_art import biconcave
BODY='人体与器官'
TISSUE='组织学与细胞连接'
def heart():
    v=''
    for x,y,a in [(84,16,7),(106,9,4),(130,13,18)]:
        v+=g(r(-6,0,12,38,2,'@red','red',1.8)+e(0,0,6,2.3,'red2','red',1.4),x,y,1,a)
    v+=p('M74 84Q50 43 89 31C127 17 152 34 151 62L153 112L123 120L128 65C123 40 91 45 97 78Z','@red','red',2.4)
    v+=ln('M79 54Q91 31 119 36','clay0',3.5,.65)
    for i,(x,y,a,tone) in enumerate([(50,25,-5,'blue'),(20,68,-68,'blue'),(27,82,-75,'red'),(27,97,-82,'red'),(169,74,70,'red'),(178,87,64,'red'),(66,149,164,'blue')]):
        w=11 if i in (0,1,6) else 7
        v+=g(r(-w,0,2*w,49,2,'@'+tone,tone,1.8)+e(0,0,w,3,tone+'2',tone,1.6)+line(-w*.46,7,-w*.46,35,W,2,.6),x,y,1,a)
    v+=p('M57 65C72 46 92 65 96 85Q108 100 72 131Q32 134  30 103Q23 78 57 65Z','$rose','berry',2.1)
    v+=p('M104 89Q123 67 145 75Q175 87 154 133L129 121Z','$berry','berry',1.9)
    v+=p('M35 118C41 84 76 93 97 93C122 77 150 90 159 123C169 154 151 188 135 189C106 188 77 165 57 151Q35 138 35 118Z','@red','red',2.2)
    v+=p('M35 117Q38 95 66 94Q91 98 102 103Q124 126 135 185Q111 184 67 156Q32 137 35 117Z','$clay','clay',1.7)
    v+=p('M88 98Q99 71 84 57Q102 53 111 69Q127 57 163 49L169 67C137 68 122 83 113 108Z','@blue','blue',2.2)
    v+=e(166,58,6,9,'blue2','blue',1.4)+ln('M104 95Q110 69 148 61','sky0',3,.61)
    v+=p('M40 81C52 59 64 62 84 76C96 99 81 106 73 92Q58 83 40 90Z','@rose','berry',1.6)
    v+=p('M115 86Q123 69 137 73C151 80 135 90 127 96Q122 109 115 98Z','@rose','berry',1.5)
    d='M109 102Q115 113 119 125L128 151Q132 159 130 174M117 120Q127 116 139 121L149 136M125 143L106 139L92 129M109 107Q93 110 82 105L65 111L52 124'
    v+=ln(d,'red',4.5)+ln(d,'sun1',2.2)
    v+=ln('M112 104Q107 120 119 139Q123 152 120 165M114 134Q100 136 90 123M104 110L72 116L60 128','blue',2.35)
    return v+ln('M47 116Q53 99 71 100M139 97Q153 106 155 132',W,3,.57)

def lung():
    v=r(90,11,20,69,7,'@ice','steel',2)
    for y in range(19,74,7):v+=r(88,y,24,5,2,'@steel','steel',1.1)
    for i in (0,1):
        side=p('M84 43C67 22 28 85 20 104C5 136 6 188 27 183C43 178 84 164 89 151C97 132 89 113 92 91Q96 55 84 43Z','$pink','rose',2.15)
        side+=p('M17 119Q48 154 88 92Q97 132 88 152Q78 166 28 181Q5 184 17 119Z','@clay',None,1,.63)
        side+=ln('M16 119Q42 140 73 112L89 95','rose',1.7,.7)
        if not i:side+=ln('M25 97Q47 103 62 96','rose',1.7,.65)
        side+=ln('M23 111Q45 60 74 47','pink0',4,.86)
        side+=dots(54,118,31,46,32,'rose2',5,1.4,.34)
        d='M100 76L70 95Q55 106 57 129L43 150'
        side+=ln(d,'steel',12)+ln(d,'ice1',8.5)
        for dx in ['M68 96L62 74L66 63M59 111L40 108L34 113M57 130L71 141L71 151M48 142L 30 150M55 127L38 128L28 142M71 89L80 79']:
            side+=ln(dx,'steel',5.8)+ln(dx,'ice1',3.6)
        side+=ln('M36 128L30 122M42 110L46 97M71 141L81 137M63 75L56  70','steel',2.65)
        v+=g(side,200,0,-1,0,1) if i else side
    return v

def kidney():
    outer='M131 26C74 -12 15 51 25 111C35 181 104 201 134 177C166 150 133 136 117 126C105 119 105 93 124 82C151 67 154 42 131 26Z'
    v=p(outer,'@red','red',2.5)+fit(p(outer,'@clay','red',1.6),94,100,.835)
    v+=p('M145 184Q145 144 118 127Q103 131 88 114L74 102L93 72Q134 72 122 101Q125 119 147 144Q157 157 157 186Z','@sun','oat',1.8)
    for i,(x,y,a) in enumerate([(104, 40,8),(74,51,-42),(52, 80,-78),(51,113,-108),(68,144,-134),(102,158,-174)]):
        v+=g(p('M-17 2Q-4 -9 17 2L6 34Q0 38 -6 34Z','@berry','red',1.3)+ln('M-8 5L-3 27M0 5V31M9 6L3 25','rose0',1,.55)+ln('M-8 31Q-9 39 0 42Q9 39 8 31','sun0',4),x,y,1,a)
    v+=ln('M175 74C153 81 142 89 116 95L94 91M118 94Q97 94 90 114','red',14)+ln('M175 74C153 81 142 89 116 95L94 91M118 94Q97 94 90 114','red1',9)
    v+=ln('M178 112L125 109L99 102','blue',15)+ln('M178 112L125 109L99 102','sky1',10)
    return v+ln('M38 73Q55 22 98 22',W,2.7,.62)
def liver():
    v=p('M65 102Q55 138 84 164Q101 171 94 147L88 114Z','@pine','pine',1.8)
    v+=p('M15 101C13 52 45 31 83 35Q109 44 138 54Q158 56 184 51C204 83 153 128 117 117C91 116 79 143 43 150Q15 161 15 101Z','@berry','berry',2.3)
    v+=p('M119 51Q102 86 120 117Q171 125 186  70 Q191 46 181 51Q151 61 119 51Z','@clay','red',1.65)
    v+=p('M18 117C54 146 78 90 112 100L116 116C79 120 67 155  30 148Z','berry2',None,1,.5)
    return v+ln('M26 95Q31  40 78 44M131  60 Q159 69 177 60','clay0',3.5,.63)+ln('M113 52Q102 87 115 112','sun1',3.25)
for key,zh,en,tags,val in [
    ('heart','心脏与大血管','Heart and great vessels','心血管 心脏 解剖 cardiac cardiovascular',heart()),
    ('lung','肺与支气管','Lungs and bronchi','呼吸系统 气管 肺脏 lung respiratory airway',lung()),
    ('kidney','肾脏剖面','Kidney section','泌尿系统 肾皮质 髓质 renal nephrology',kidney()),
    ('liver','肝脏与胆囊','Liver and gallbladder','肝胆 消化系统 hepatic digestive',liver())]:
    add(key,zh,en,BODY,tags,val)

def brain():
    v=p('M87 121L126 130Q124 157 146 180L134 187Q114 158 99 157Q87 154 87 121Z','@clay','clay',1.9)
    v+=p('M108 116C120 104 152 109 173 125C189 139 163 169 133 156Q107 155 108 116Z','@rose','berry',2)
    for j in range(5):v+=g(ln('M121 129Q149 148 173 128','berry',1.4,.7),-j,4*j)
    v+=p('M21 107C9 100 4 79 17 68Q14 47 40 41C48 19 64 19 78 22Q91 9 111 22Q135 15 143 33Q165 30 172 54C189 61 195  80 184 94C192 113 173 131 151 119Q138 130 124 121Q114 142 96 137Q73 153 61 128Q 30 132 21 107Z','$pink','clay',2.3)
    for d in ['M66 120Q64 100 90 91Q103 90 118 70L139 64','M111 24C100 50 127 51 110 72Q101 86 85 82','M75 22Q84 36 69 45Q58 56 78 66Q96 74 89 83','M41 42Q38 68 53 63Q 60 60 54 48','M17 68Q34 59 42 77Q45 96 61 84','M24 106Q38 106 44 97M49 113Q 60 104 50  90','M141 33Q149  50 134  50 Q124 43 132 38','M172 55Q151 52 152 76Q157  90 141 91Q121 85 120 102','M77 128Q80 107 103 105Q114 105 105 119','M124 121Q132 106 151 119M184 94Q169 99 170 82M44  70 Q60 82 73  70 M84 43Q84 58 98 60']:
        v+=ln(d,'clay',3,.7)+g(ln(d,'pink0',2.3,.9),2,2)
    return v+ln('M24 56Q32 46 41 48M52 36Q63 26 73 30M83 26Q90 20 99 24M150 39Q162 42 164 51',W,3,.62)
def eye():
    v=rot(r(147,86,51,23,8,'@sun','amber',2),21,150,100)
    v+=c(103,100,78,'@ice','steel',2.2)+c(103,100,71,'@berry','clay',1)+c(103,100,64,'$aqua','sun',4)
    v+=p('M 50 47Q14 53 12 100Q12 148 52 153Q29 112 50 47Z','$ice','steel',2)
    for i in [1,-1]:
        v+=g(p('M49 0L34 38L36 48L45 32L59 18Z','@teal','teal',1.8)+ln('M52 12L59 30 M63 19L66 34','oat',2),0, 50 if i>0 else 150,1,0,i)
    v+=e( 60,100,16, 30,'$ice','teal',2)
    d='M193 116L155 101Q135 90 117 92 M164 102Q139 104 139 117L120 127 M141 96Q149 78 143  60 M142 110L157 127L146 137'
    v+=ln(d,'red',2.5)+g(ln(d,'blue',1.6),0,4)
    return v+ln('M21 80 Q26 65 37 63',W,3,.76)
def gut():
    v=p('M61 151C22 125 36 68 65 65C130 34 165  70 157 136L135 156Z','@cream','clay',2)
    d='M47 114C46 58 86 60 107 66C143 72 140  90 126 90L83 84Q65 82 66  90 Q63 99 88 98Q142 96 143 115Q145 134 116 135L 70 122Q59 119 57 129C54 144 93 132 96 154'
    v+=ln(d,'clay',17)+ln(d,'clay1',13)+g(ln(d,'clay0',2.4,.85),-1,-2)
    path='M28 142Q20 108 25  50 Q17 24 53 35Q101 60 146 31Q180 19 178 54L168 126Q170 155 140 153Q114 147 114 180'
    v+=ln(path,'berry', 30)+ln(path,'pink1',25)
    for i,j,a in [(26,119,-6),(24, 90,4),(25, 60,1),(48, 30,12),( 70,43,5),(93,46,0),(119,43,-5),(145,34,-12),(176,59,8),(173,87,7),(169,116,7),(160,145,45),(134,151,84)]:
        v+=g(r(-14,-12,28,26,8,'@pink','rose',1.5),i,j,1,a+(90 if j<50 else 0))
    return v+ln('M116 175Q119 159 127 157',W,2.5,.7)
def artery():
    v=p('M49  40 L164 40C206 48 205 149 164 160H49V40Z','@rose','berry',2.1)
    v+=ln('M70  50 H163Q181 54 183  70',W,3.6,.47)
    for y in ( 60,140):
        v+=''.join(g(e(i,y,9,3,'berry2',None,1,.51),0,0,1) for i in range(90,174,27))
    for s,f,st in [(1,'@pink','berry'),(.84,'@red','red'),(.66,'@cream','amber'),(.56,'@berry','berry')]:
        v+=e(54,100,42*s,60*s,f,st,1.8)
    return v+biconcave(58,89,.126,32)+biconcave( 50,111,.11,-40)
def bone():
    v=p('M27 56C10 39 29 17 50 24C69 -1 92 20 82 42Q78 61 117  90 L148 120Q166 125 179 122C198 130 187 158 170 162C165 191 125 196 121 170Q119 146 80 117Q40  80 31 80Q6 78 12 60Q16 54 27 56Z','@cream','oat',2.2)
    v+=p('M43  70 Q 50 66 64 50Q75 83 136 130Q145 141 167 139Q148 149 142 168Q126 142 94 120Q77 100 43  70Z','@clay','amber',1.6)
    for x,y in [(48,43),(155,152)]:v+=dots(x,y,22,16,38,'oat3',x,2,.59)
    return v+ln('M22 53Q20 32 40 31M77 64Q93 82 115 99',W,3,.8)
for key,zh,en,tags,val in [
    ('brain','脑侧面观','Brain lateral view','大脑 小脑 神经 神经系统 皮层 neural cortex cerebellum',brain()),
    ('eye','眼球剖面','Eye section','视网膜 视神经 眼睛 眼科 晶体 retina optic vision',fit(eye(),96,100,.94)),
    ('bowel','小肠与结肠','Intestines and colon','大肠 肠道 消化道 胃肠 intestine gut',gut()),
    ('artery','动脉壁与管腔','Artery cross section','血管 红细胞 管壁 血液 vessel blood',artery()),
    ('bone','长骨剖面','Long bone cutaway','骨髓 皮质骨 松质骨 解剖 skeleton marrow',bone())]:
    add(key,zh,en,BODY,tags,val)

def tissue(n,skin=False,ciliated=False):
    v=r(10,145,180,25,4,'@pink','rose',1.6)+ln('M12 151H188','rose',3)
    for i in range(9):
        v+=g(e(0,0,7,2.5,'@iris','iris',.8),22+i*19,157+i%3*3,1,28*(-1)**i)
    ht=92/n
    for j in range(n):
        for i in range(6):
            x=25+30*i
            y=52+ht*j
            u=r(-14.65,1,29.3,ht,6,'@clay' if skin else '@aqua','clay' if skin else 'teal',1.4)
            u+=e(0,ht*.61,8,min(ht*.28,17),'$iris','iris',1.2)+c(2,ht*.58,2.5,'iris2')
            if ciliated:
                for t in range(6):u+=g(ln('M0 3Q-4 -10 0 -21','teal',1.65),-10+4*t,0,1,10*cos(t))
            if skin and j==0:
                u+=r(-15,-14,29,14,6,'@cream','clay',1)
            v+=g(u,x,y)
    return v
def alveoli():
    v=''
    for i in (1,-1):
        d='M86 12Q89 56 63 81L33 123'
        v+=g(ln(d,'steel',25)+ln(d,'ice1',21)+ln('M75 54L93 65M71 64L87 77M62 75L79 88','steel',4),0 if i==1 else 200,0,i,0,1)
    for i,(x,y,k) in enumerate([(39,104,.88),(70,94,1),(160,90,.85),(127,94,.94),(30,134,.7),(154,136,1.22),(60,145,1.25),(104,155,1.25),(95,119,1),(126,127,.8)]):
        v+=g(c(0,0,24,'$pink','rose',1.6)+ln('M-15 3Q-21 -6 -5 -15',W,2.7,.7),x,y,k)
    for d,s in [('M66 16V41Q60 62 38 75Q7 92 24 119C62 142 82 69 116 105Q124 136 93 143','blue'),('M137 16V35Q142 57 164 71C201 109 167 149 138 159Q86 183 88 132Q88 100 116 100','red')]:
        v+=ln(d,s,7)+ln(d,s+'1',3.6)
    return v
def villus():
    v=p('M53 185V58C53 -1 147 -1 147 58V185','@cream','clay',2)
    v+=ln('M100 185V 70 Q100 54 108 54','pine',16)+ln('M100 185V 70 Q100 54 108 54','mint1',12)
    v+=ln('M78 185V 80 Q74 52 96 47Q127 44 123 79V185','red',7)
    v+=ln('M119 185V90Q123 70 96 80L82 96L84 181','blue',6)
    v+=ln('M80 107Q100 122 121 96M123 136Q103 126  80 155','red',4)
    u=r(-8,-13,16,26,6,'@pink','rose',1.3)+e(0,6,3.7,4.5,'$iris','iris',.8)
    for i in range(10):
        v+=rot(g(u,100,24),-81+18*i,100,78)
    for i in range(7):
        for a in (-1,1):v+=g(u,100+54*a, 80+i*16,1,a*90)
    return v
def muscle():
    v=''
    for i in range(4):
        x=21-i%2*6
        part=r(x,0,162,27,10,'@rose','berry',1.75)
        for j in range(12):part+=line(x+7+j*13,2,x+7+j*13,25,'berry2',3.4,.53)+line(x+11+j*13,2,x+11+j*13,25,'berry2',.83,.83)
        for j in range(3):part+=e(x+21+j*55,6,7.6,2.6,'$iris','iris',.72)
        v+=g(part,0,44+i*29)
    return rot(v,-25)
for key,zh,en,tags,val in [
    ('epithelium','单层柱状上皮','Simple columnar epithelium','上皮细胞 组织 肠道 cells tissue epithelium',tissue(1)),
    ('ciliated','纤毛上皮','Ciliated epithelium','纤毛细胞 气道 组织 cilia tissue cell',tissue(1,False,True)),
    ('skin','复层上皮','Stratified epithelium','皮肤 表皮 组织 skin tissue',tissue(3,True)),
    ('alveoli','肺泡簇','Alveolar cluster','肺泡 肺 气体交换 呼吸系统 lung alveolus',fit(alveoli(),100,106,.93)),
    ('villus','小肠绒毛','Intestinal villus','肠道 消化系统 绒毛 毛细血管 villi gut intestine',villus()),
    ('muscle','骨骼肌纤维','Skeletal muscle fibers','肌细胞 骨骼肌 肌纤维 myofiber muscle',muscle())]:
    add(key,zh,en,TISSUE,tags,val)
