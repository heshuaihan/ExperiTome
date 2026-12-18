"""Build original illustrations and import verified, static icons (no network).

Regenerate after extend_catalog.py. Only the sources explicitly listed here are read.
Releases preserve the previous artwork IDs. Use --check to verify the embedded
bundles and source maps from any checkout, including the offline edition.
"""
import argparse
import base64
import csv
import gzip
import hashlib
import json
import re
import xml.etree.ElementTree as ET
from collections import Counter
from pathlib import Path
from zipfile import ZipFile
from build_catalog import HERE, ROOT, LIBRARY, SITE, MIT, LICENSES, compact, write_catalog
from illustration import TILES
import cell_art, molecule_art, tissue_art, lab_art, nature_art  # register illustrated collection

RX = "1515550198fb4001936dc3e69d50cb796d2af46b"
RX_BASE = "https://github.com/reactome/reactome_illustrations"
R_LICENSE = "https://reactome.org/icon-lib"
ORIGINS = {
    "Reactome": {
        "url": f"https://codeload.github.com/reactome/reactome_illustrations/zip/{RX}",
        "source": RX_BASE+"/tree/"+RX+"/icons",
        "revision": RX,
        "sha256": "b794a0669f8f9f681bceb53e803f72ba30c1771c4b01c1899a0a713c81acbebe",
        "notice": R_LICENSE,
        "repositoryLicense": RX_BASE+"/blob/"+RX+"/LICENSE",
        "credit": "Reactome Icon Library, CSHL, OICR and EBI. Original designer identified for each illustration."
    },
    "Health Icons": {
        "url":"https://healthicons.org/icons.zip",
        "source":"https://healthicons.org/how-to-use",
        "notice":"https://healthicons.org/licenses",
        "sha256":"ad04fd0fd5113fda2f0ff25074547d4d0aa69a51693c45672b4d65b02e5dc8ce",
        "credit":"Health Icons · Resolve to Save Lives and contributors · CC0 1.0"
    },
}
TOPICS = {
    "cell_type":"细胞类型与分化", "cell_element":"细胞与细胞器", "human_tissue":"人体与器官",
    "protein":"蛋白质与复合物", "compound":"代谢物与化合物", "receptor":"受体与信号",
    "transporter":"跨膜转运", "therapeutic":"药物示意", "background":"组织与区室", "arrow":"流程与关系"
}
CLINIC = {
    "body":"人体与器官", "blood":"免疫与血液", "people":"研究人员与队列",
    "devices":"医疗器械", "diagnostics":"医学检查", "specialties":"专科与诊疗",
    "places":"机构与场所", "objects":"日常物品与环境", "ppe":"个人防护",
    "nutrition":"营养与饮食", "medications":"药物示意", "exercise":"运动与行为",
    "conditions":"症状与健康", "emotions":"运动与行为", "graphs":"流程与关系"
}
WORDS = {
    'mouse':'小鼠','zebrafish':'斑马鱼','nematode':'线虫','t cell':'T 细胞','b cell':'B 细胞','eosinophil':'嗜酸性粒细胞',
    'breast':'乳房','heart':'心脏','liver':'肝脏','stomach':'胃','lymph nodes':'淋巴结','joint':'关节','kidney':'肾脏',
    'kidneys':'肾脏','brain':'脑','colon':'结肠','eye':'眼睛','gut':'肠道','lung':'肺','lungs':'肺','intestine':'肠道',
    'nerve':'神经','neurology':'神经科','blood':'血液','blood vessel':'血管','spine':'脊柱','tissue':'组织','cell':'细胞',
    'epithelial':'上皮','cornea':'角膜','glia':'胶质细胞','glial':'胶质细胞','plasma':'血浆','receptor':'受体',
    'bone':'骨骼','muscle':'肌肉','heart organ':'心脏','gallbladder':'胆囊','pancreas':'胰腺','skull':'颅骨',
    'macrophage':'巨噬细胞','lymphocyte':'淋巴细胞','neutrophil':'中性粒细胞','spleen':'脾脏','thyroid':'甲状腺',
    'bladder':'膀胱','endosome':'内体','golgi apparatus':'高尔基体','centriole':'中心粒','centromere':'着丝粒',
    'exosome':'外泌体','vesicle':'囊泡','autophagosome':'自噬体','actin':'肌动蛋白','amyloid':'淀粉样蛋白',
    'hepatocyte':'肝细胞','antigen':'抗原','antibody':'抗体','endoplasmic reticulum':'内质网','ribosome':'核糖体',
    'tubulin':'微管蛋白','skin':'皮肤','fat':'脂肪','kinase':'激酶','phosphatase':'磷酸酶','mitochondrial':'线粒体',
    'plasma membrane':'细胞膜','chromosome':'染色体','filament':'丝状结构','degradation':'降解','intron':'内含子',
    'ion channel':'离子通道','calcium':'钙','cytokine':'细胞因子','collagen':'胶原','glucose':'葡萄糖',
    'nucleus':'细胞核','lipid':'脂质','endothelial':'内皮','transport':'转运','histone':'组蛋白','enzyme':'酶',
    'hospital':'医院','doctor':'医生','patient':'患者','person':'人物','people':'人群','test':'检测','blood test':'血液检测',
    'nurse':'护士','mask':'口罩','stethoscope':'听诊器','laboratory':'实验室','microscope':'显微镜','sample':'样品',
    'child':'儿童','family':'家庭','woman':'女性','man':'男性','xray':'影像检查','walking':'步行','water':'水',
    'mitochondrion':'线粒体','mitochondria':'线粒体','chromatin':'染色质','stem cell':'干细胞','synapse':'突触',
    'lipoprotein':'脂蛋白','neuronal':'神经元','plasma cell':'浆细胞','red blood cell':'红细胞'
}
with (HERE/"search_terms.tsv").open(encoding="utf-8-sig") as f:
    EXTRA = {row["token"].lower():row["zh"] for row in csv.DictReader(f,delimiter="\t")}
TERMS = [(" "+k+" ",v) for k,v in (EXTRA|WORDS).items()]
def keywords(name,extra):
    normalized = re.sub(r'[^a-z0-9]+',' ',name.lower()).strip()
    text=" "+normalized+" "
    return WORDS.get(normalized,name),list(dict.fromkeys([*extra, *(v for k,v in TERMS if k in text)]))
def digest(data):
    return hashlib.sha256(data).hexdigest()
def checked(path,provider):
    if digest(path.read_bytes()) != ORIGINS[provider]['sha256']:
        raise ValueError(f"{provider} archive changed. Review version, licenses and hashes before refreshing the manifest.")
    return ZipFile(path)
def passive(raw):
    if re.search(rb'<!ENTITY|<!DOCTYPE|<\?xml-stylesheet',raw,re.I):raise ValueError('Not static artwork')
    root=ET.fromstring(raw)
    if root.tag!='{http://www.w3.org/2000/svg}svg':raise ValueError('Invalid SVG')
    for node in root.iter():
        tag=node.tag.rsplit('}',1)[-1]
        if tag not in ('svg g path ellipse circle line polyline polygon rect defs linearGradient radialGradient stop mask clipPath use title desc').split():
            raise ValueError('Unsupported SVG element '+tag)
        for name,value in node.attrib.items():
            k=name.rsplit('}',1)[-1].lower()
            if k.startswith('on') or (k=='href' and not value.startswith('#')) or '@import' in value.lower():
                raise ValueError('External content')
            for ref in re.findall(r'url\s*\((.*?)\)',value,re.I):
                if not ref.startswith('#'):raise ValueError('Not a local reference')
    box=root.get('viewBox','')
    nums=[float(x) for x in re.split('[ ,]+',box)]
    if len(nums)!=4 or min(nums[2:])<=0:raise ValueError('Invalid artwork size')
    return box
def clean(s):
    return ' '.join((s or '').strip().split())
def reactome(path,credits,audit,register):
    with checked(path,"Reactome") as z:
        base="reactome_illustrations-"+RX+"/"
        notice=z.read(base+"LICENSE").decode("utf8")
        credits['reactome']=notice
        (ROOT/"upstream-licenses/reactome.txt").write_bytes(notice.encode())
        paths=sorted(n for n in z.namelist() if n.startswith(base+'icons/') and n.endswith('.xml'))
        assert len(paths)==2571
        for n in paths:
            xml=z.read(n)
            data=ET.fromstring(xml)
            sid=Path(n).stem
            if not re.fullmatch(r'R-ICO-\d+',sid):raise ValueError(sid)
            if data.findtext("skip")=="true":
                audit["upstreamSkipped"].append(sid)
                continue
            group=data.findtext('categories/category')
            label=clean(data.findtext("name"))
            if not label or group not in TOPICS:raise ValueError((sid,group,label))
            names=data.findall("person[@role='designer']")
            link=names[0].get('url','')
            link=link if link.startswith(('https://graphsolutions.co.uk','https://orcid.org/')) else R_LICENSE
            people=', '.join(clean(a.text) for a in names)
            refs=[clean(r.findtext('db'))+':'+clean(r.findtext('id')) for r in data.findall('references/reference') if r.findtext('id')]
            title,terms=keywords(label,[sid,group.replace('_',' '),*refs])
            item=dict(id='rx-'+sid[6:],name=title,originalName=label,category=TOPICS[group],tags=terms,series='reactome',
                      collection="Reactome",author=people+" · Reactome (CSHL, OICR and EBI)",authorUrl=link,
                      license="CC BY 4.0",licenseUrl=LICENSES['cc-by-4.0'][1],noticeKey='reactome',
                      upstreamCategory=group,url=RX_BASE+"/blob/"+RX+"/icons/"+sid+".svg",sourceId=sid)
            audit['metadataHashes'][sid]=digest(xml)
            register(item,z.read(n[:-3]+'svg'))

def health(path,audit,register):
    with checked(path,'Health Icons') as z:
        rawmeta=z.read('icons/meta-data.json')
        audit['healthIndex']=digest(rawmeta)
        meta=json.loads(rawmeta)
        assert len(meta)==775
        for record in sorted(meta,key=lambda o:o['path']):
            topic=record['category']
            if topic not in CLINIC:
                audit['healthOmitted'].append(record['path'])
                continue
            key=record['path']
            if not re.fullmatch('[a-zA-Z_0-9./-]+',key):raise ValueError(key)
            slug=re.sub('[^a-z0-9]+','-',key.lower()).strip('-')
            label=clean(record["title"]) or record['id'].replace('-',' ')
            terms=[s for s in record['tags'] if ':' not in s and len(s)<=60]
            title,terms=keywords(label,[record['id'],*terms[:9]])
            for style in ('outline','filled'):
                n=f'icons/svg/{style}/{key}.svg'
                item=dict(id=f'hi-{style}-{slug}',name=title,originalName=label,category=CLINIC[topic],
                          tags=[*terms,'线框' if style=='outline' else '实心'],series='health-'+style,
                          collection='Health Icons',author='Health Icons · Resolve to Save Lives and contributors',
                          authorUrl='https://healthicons.org/',license='CC0 1.0',licenseUrl=LICENSES['cc-0'][1],
                          upstreamCategory=topic,url='https://healthicons.org/icons.zip#'+n,sourceId=key)
                register(item,z.read(n))

def add_art(rx,healthzip):
    catalog=json.loads((ROOT/'catalog.json').read_bytes())
    original=[i for i in catalog['items'] if not i.get('series')]
    ids={i['id'] for i in original}
    hashes={i['sha256']:i['id'] for i in original}
    if any(int(i['bundle'][5:-3])>=2000 for i in original):raise ValueError('Original bundle overlaps extension')
    additions=[]
    audit=dict(origins=ORIGINS,upstreamSkipped=[],healthOmitted=[],metadataHashes={},duplicates={})
    chunks=[{}]
    size=0
    def register(item,raw):
        nonlocal size
        identifier=item['id']
        if identifier in ids or not re.fullmatch('[a-z0-9_-]+',identifier): raise ValueError(identifier)
        sha=digest(raw)
        if sha in hashes:
            audit["duplicates"][identifier]=hashes[sha]
            return
        ids.add(identifier)
        hashes[sha]=identifier
        try:box=passive(raw)
        except Exception as exc:raise ValueError((identifier,exc)) from exc
        packed=base64.b64encode(gzip.compress(raw,compresslevel=6,mtime=0)).decode()
        if size and size+len(packed)>480_000:
            chunks.append({})
            size=0
        chunks[-1][identifier]=packed
        size+=len(packed)
        item.update(svg=f'icons/{identifier}.svg',bundle=f'data/{1999+len(chunks)}.js',
                    sha256=sha,bytes=len(raw),viewBox=box)
        additions.append(item)
        svg=ROOT/item['svg']
        if not svg.exists() or svg.read_bytes()!=raw:svg.write_bytes(raw)
    for key,(name,en,category,tags,source) in TILES.items():
        item=dict(id='evf-'+key,name=name,originalName=en,category=category,tags=tags.split(),
                  series='drawn',collection=LIBRARY,author=LIBRARY,authorUrl=SITE,license="MIT",
                  licenseUrl=MIT,url=SITE+'/tree/main/assets/scientific-elements/icons/evf-'+key+'.svg',
                  upstreamCategory=category,noticeKey='mit-art')
        register(item,source.encode())
    text=(ROOT.parents[1]/'LICENSES/MIT.txt').read_text(encoding='utf8')
    catalog['licenseTexts']['mit-art']=text
    (ROOT/'upstream-licenses/mit-art.txt').write_bytes(text.encode())
    reactome(rx,catalog['licenseTexts'],audit,register)
    health(healthzip,audit,register)
    for i,records in enumerate(chunks):
        source="Object.assign(window.ExperiElementGzip || (window.ExperiElementGzip = Object.create(null)), "
        (ROOT/'data'/f'{2000+i}.js').write_bytes((source+compact(records)+");\n").encode())
    featured='animal-cell mitochondrion igg mouse scope heart dna neuron lung plant-cell dish brain t-cell kidney membrane pipette chloroplast synapse'.split()
    order={'evf-'+key:i for i,key in enumerate(featured)}
    priority={'drawn':0,'reactome':2,'health-outline':3,'health-filled':4}
    all_items=sorted([*original,*additions],key=lambda x:(priority.get(x.get('series'),1),order.get(x['id'],999)))
    audit['counts']=dict(Counter(i['series']for i in additions))
    (ROOT/'illustration-origins.json').write_bytes((compact(audit)+'\n').encode())
    catalog['illustrationOrigins']=ORIGINS
    write_catalog(catalog,all_items)
    print('kept',len(original),'new',audit['counts'],'identical files',len(audit['duplicates']),'topics',
          len({i['category'] for i in all_items}),'total',len(all_items))
def check():
    catalog=json.loads((ROOT/'catalog.json').read_bytes())
    counts=Counter()
    seen=set()
    bundles={}
    for i in catalog['items']:
        if i['id'] in seen:raise ValueError("Duplicate ID")
        seen.add(i['id'])
        bundles.setdefault(i['bundle'],[]).append(i)
    # A text read can translate CRLF to LF. Check the exact offline bytes for
    # every generation, including the original uncompressed JavaScript files.
    for bundle,items in bundles.items():
        path=ROOT/bundle
        payload=path.read_text(encoding='utf8').strip()
        packed="ExperiElementGzip" in payload[:100]
        if not packed and "ExperiElementSVGs" not in payload[:100]:
            raise ValueError("Unknown bundle format "+bundle)
        data=json.loads(payload[payload.index('{'):payload.rindex('}')+1])
        for i in items:
            raw=(ROOT/i['svg']).read_bytes()
            value=data[i['id']]
            original=gzip.decompress(base64.b64decode(value,validate=True)) if packed else value.encode('utf8')
            if digest(raw)!=i['sha256'] or len(raw)!=i['bytes'] or original!=raw:
                raise ValueError('SHA or bundle mismatch '+i['id'])
            if not i.get('series'):continue
            counts[i['series']]+=1
            if i['series']=='drawn' and TILES[i['id'][4:]][4].encode()!=raw:raise ValueError(i['id'])
            if i.get('noticeKey'):
                key=i['noticeKey']
                assert catalog['licenseTexts'][key]==(ROOT/'upstream-licenses'/f'{key}.txt').read_text(encoding='utf8')
            passive(raw)
    audit=json.loads((ROOT/'illustration-origins.json').read_bytes())
    assert counts==audit['counts'] and counts['drawn']==len(TILES)
    assert catalog['revision']==digest(compact(catalog['items']).encode())
    assert len(audit['upstreamSkipped'])+len(audit['metadataHashes'])==2571
    print("Verified",len(seen),"SVGs in",len(bundles),"offline bundles including",sum(counts.values()),"new items with source metadata")
if __name__=='__main__':
    parser=argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--reactome',type=Path)
    parser.add_argument('--health',type=Path)
    parser.add_argument('--check',action='store_true')
    args=parser.parse_args()
    if not args.check:
        if not args.reactome or not args.health:parser.error('provide --reactome and --health, or --check')
        add_art(args.reactome,args.health)
    check()
