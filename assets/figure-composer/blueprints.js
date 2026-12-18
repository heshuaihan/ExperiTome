/* SPDX-License-Identifier: MIT. The gallery, editor and offline studio share editable blueprints. */
(function(host){
  'use strict';
  const rows=[
    ['cell-portrait','动物细胞与细胞器','细胞生物学','spot','animal-cell nucleus mitochondrion golgi','动物细胞|细胞核|线粒体|高尔基体','Animal cell|Nucleus|Mitochondrion|Golgi apparatus'],
    ['neural-closeup','神经元与突触','神经科学','detail','neuron synapse','神经元|化学突触','Neuron|Chemical synapse'],
    ['study-overview','从研究对象到图形摘要','图形摘要','journey','mouse slide scope monitor','研究对象|组织图像|显微观察|图像与数据','Model|Specimen|Microscopy|Analysis'],
    ['organelle-atlas','细胞器图鉴','细胞生物学','matrix','nucleus mitochondrion rough-er golgi lysosome ribosome','细胞核|线粒体|粗面内质网|高尔基体|溶酶体|核糖体','Nucleus|Mitochondrion|Rough ER|Golgi apparatus|Lysosome|Ribosome'],
    ['immune-atlas','免疫细胞图鉴','免疫学','matrix','b-cell t-cell nk-cell neutro-cell macrophage-cell dendritic','B 细胞|T 细胞|自然杀伤细胞|中性粒细胞|巨噬细胞|树突状细胞','B cell|T cell|NK cell|Neutrophil|Macrophage|Dendritic cell'],
    ['recognition','抗体的结构与识别','免疫学','spot','igg fab fc bound-igg','IgG 抗体|Fab 片段|Fc 片段|抗原结合','Immunoglobulin G|Fab fragment|Fc fragment|Antigen binding'],
    ['membrane-compare','膜上的通道与受体','分子生物学','detail','channel gpcr','离子通道|七次跨膜受体','Ion channel|Seven-pass receptor'],
    ['layers-of-dna','遗传物质的组织层次','分子生物学','journey','dna nucleosome chromosome nucleus','双螺旋|核小体|染色体|细胞核','Double helix|Nucleosome|Chromosome|Nucleus'],
    ['expression','遗传信息的表达','分子生物学','flow','dna rna protein','DNA|RNA|蛋白质','DNA|RNA|Protein'],
    ['enzyme-binding','酶与底物的结合','分子生物学','detail','enzyme complex','游离状态|结合状态','Free substrate|Bound substrate'],
    ['neural-cells','神经系统的细胞','神经科学','spot','brain neuron astrocyte microglia','大脑|神经元|星形胶质细胞|小胶质细胞','Brain|Neuron|Astrocyte|Microglia'],
    ['vascular','循环系统的结构层次','人体与组织','spot','heart artery erythrocyte platelets','心脏|动脉|红细胞|血小板','Heart|Artery|Red blood cell|Platelets'],
    ['alveolar','呼吸系统的交换界面','人体与组织','detail','lung alveoli','呼吸系统|肺泡簇','Lungs and bronchi|Alveoli'],
    ['bowel-tissue','从肠道到上皮','人体与组织','flow','bowel villus epithelium','肠道|小肠绒毛|单层柱状上皮','Intestine|Villus|Columnar epithelium'],
    ['anatomy','主要器官概览','人体与组织','matrix','brain heart lung liver kidney bowel','脑|心脏|肺|肝脏|肾脏|肠道','Brain|Heart|Lungs|Liver|Kidney|Intestine'],
    ['animal-models','常见模式动物','动物与发育','row','mouse zebrafish nematode fly','小鼠|斑马鱼|秀丽隐杆线虫|果蝇','Mus musculus|Danio rerio|C. elegans|D. melanogaster'],
    ['early-embryo','早期胚胎的卵裂','动物与发育','journey','embryo-1 embryo-2 embryo-4 embryo-8','受精卵|二细胞胚|四细胞胚|八细胞胚','Zygote|2-cell stage|4-cell stage|8-cell stage'],
    ['model-plants','从叶片到叶绿体','植物学','spot','leaf stomata plant-cell chloroplast','叶片|气孔|植物细胞|叶绿体','Leaf|Stoma|Plant cell|Chloroplast'],
    ['ecosystem','从生境到个体','生态与环境','journey','watershed tree leaf stomata','流域|植株|叶片|气孔','Watershed|Tree|Leaf|Stoma'],
    ['microbes','微生物形态比较','微生物','triptych','bacillus yeast fungus','杆状细菌|出芽酵母|分枝菌丝','Bacterial cell|Budding yeast|Hyphae'],
    ['imaging-study','显微成像与记录','图形摘要','journey','slide scope camera book','玻片|显微观察|图像采集|研究记录','Slide|Microscopy|Image capture|Notebook'],
    ['research-story','队列研究概览','图形摘要','journey','cohort archive monitor report','研究队列|数据管理|数据分析|结果报告','Cohort|Database|Analysis|Report'],
    ['comparison','两组资料的并行比较','图形摘要','parallel','participant book participant book monitor report','队列 A|随访记录|队列 B|随访记录|组间比较|研究报告','Group A|Records|Group B|Records|Comparison|Report'],
    ['data-views','同一数据的不同视图','图形摘要','spot','archive heatmap network bars','数据集|矩阵视图|关系网络|分组比较','Dataset|Heatmap|Network|Comparison'],
    ['lab-inventory','实验材料与存放位置','实验室','row','vial rack freezer book','样品编号|位置索引|存放设备|库存记录','Sample|Rack|Storage|Inventory'],
    ['glassware','实验室常用器皿','实验室','matrix','beaker flask bottle conical microtube vial','烧杯|锥形瓶|试剂瓶|离心管|微量管|冻存管','Beaker|Flask|Reagent bottle|Conical tube|Microtube|Cryovial'],
    ['plates','多孔板的尺寸比较','实验室','triptych','plate-6 plate-24 plate-96','6 孔板|24 孔板|96 孔板','6 wells|24 wells|96 wells'],
    ['cell-interfaces','细胞膜与囊泡','细胞生物学','spot','animal-cell membrane vesicle cargo','动物细胞|磷脂双层|囊泡|含内容物的囊泡','Animal cell|Lipid bilayer|Vesicle|Vesicle with cargo']
  ];
  const headings={
    'cell-portrait':'The animal cell and its organelles',
    'neural-closeup':'Neurons and synapses',
    'study-overview':'From specimen to figure',
    'organelle-atlas':'Cell organelles',
    'immune-atlas':'Immune cells',
    'recognition':'Antibody structure and recognition',
    'membrane-compare':'Membrane channels and receptors',
    'layers-of-dna':'Levels of DNA organization',
    'expression':'Gene expression',
    'enzyme-binding':'Enzyme and substrate binding',
    'neural-cells':'Cells of the nervous system',
    'vascular':'The circulatory system',
    'alveolar':'Respiratory surfaces',
    'bowel-tissue':'From the intestine to the epithelium',
    'anatomy':'Major organs',
    'animal-models':'Model organisms',
    'early-embryo':'Early embryonic cleavage',
    'model-plants':'From leaf to chloroplast',
    'ecosystem':'From habitat to individual',
    'microbes':'Microbial morphology',
    'imaging-study':'Microscopy and documentation',
    'research-story':'A cohort study',
    'comparison':'Comparing two groups',
    'data-views':'Different views of one dataset',
    'lab-inventory':'Samples and storage',
    'glassware':'Laboratory vessels',
    'plates':'Multiwell plate formats',
    'cell-interfaces':'Cell membranes and vesicles'
  };
  const translations={
    'classic-1':['Plant structures and organelles','Arabidopsis|Stoma|Chloroplast'],
    'classic-2':['B cell differentiation and antibody secretion','B cell|Plasmablast|Plasma cell|Antibody'],
    'classic-3':['Early embryonic cleavage','2-cell stage|4-cell stage|8-cell stage|Morula'],
    'classic-4':['Field sampling','Quadrat|Water sample|Sediment core'],
    'classic-5':['Molecular geometry','Bond|Bond angle|Dihedral angle'],
    'classic-6':['Cardiovascular structures','Cardiac cycle|Cardiomyocyte|Capillary section'],
    antibody:['Fab and Fc fragments of IgG','IgG monomer|Fab fragment|Fc fragment','|Antigen binding|Fc receptor binding'],
    'classic-8':['Exchange and filtration in tissues','Alveoli|Intestinal villus|Glomerulus|Capillary','Gas exchange|Nutrient uptake|Plasma filtration|Tissue exchange'],
    plant:['Water transport in plants','Root hairs|Xylem|Transpiration'],
    eco:['Environmental records in natural samples','Sediment core|Soil profile|Tree rings','Sediment layers|Soil horizons|Growth rings'],
    'classic-11':['Sample holders for absorbance measurements','Cuvette|96-well plate','Optical path through the sample|Individual well readings'],
    'classic-12':['Vesicles and their contents','Membrane vesicle|Vesicle with cargo','Lipid bilayer and aqueous lumen|Cargo inside the lumen'],
    fungi:['Yeast and filamentous fungi','Budding yeast|Septate hypha','Bud and mother cell|Compartments separated by septa'],
    neuron:['Structures in neural tissue','Dendritic spine|Myelinated axon|Axon terminal'],
    leaf:['Leaf cells and organelles','Guard cells|Palisade tissue|Chloroplast'],
    water:['Freshwater habitat survey','Stream transect|Quadrat|Water sampler']
  };
  const language=mode=>['en','zh','bi'].includes(mode)?mode:'';
  function localize(t,mode){
    const lang=language(mode);
    if(!lang)return t;
    if(lang==='en')return {...t,title:t.heading,labels:t.english,notes:t.enNotes};
    if(lang==='bi')return {...t,notes:t.english};
    return t.drawn?{...t,notes:undefined}:t;
  }
  function keywords(t){
    return [t.title,t.heading,t.domain,t.key,...t.labels,...t.english,...(t.notes||[]),...(t.enNotes||[]),t.drawn?'精绘':'经典'].join(' ');
  }
  const custom=rows.map(([key,title,domain,layout,keys,names,english])=>({
    key,title,heading:headings[key],english:english.split('|'),domain,layout,ids:keys.split(' ').map(k=>'evf-'+k),labels:names.split('|'),notes:english.split('|'),drawn:true
  }));
  const all=[...custom,...(host.ExperiDrawingPresets||[]).map((t,i)=>{
    const key=t.key||'classic-'+(i+1),[heading,labels,notes]=translations[key];
    return {...t,key,heading,english:labels.split('|'),enNotes:notes?.split('|')};
  })];
  const text=(value,x,y,size,color='#183b47',bold=false)=>({kind:'text',x,y,size,text:value,rotation:0,color,bold});
  const box=(x,y,size,height,color,round=false)=>({kind:'panel',x,y,size,height,color,round,rotation:0});
  const icon=(id,x,y,size)=>({kind:'icon',id,x,y,size,rotation:0});
  function link(x,y,u,v,arrow=false){
    const size=Math.round(Math.hypot(u-x,v-y));
    return {kind:arrow?'arrow':'line',x:Math.round((x+u)/2),y:Math.round((y+v)/2),size,rotation:Math.round(Math.atan2(v-y,u-x)*180/Math.PI),color:arrow?'#438784':'#88a7ad'};
  }
  const pale=['#e9f5f3','#eef3fb','#fcf0e8','#f2effb','#fbf0f4','#eaf6ed'];
  function make(source,mode){
    const template=localize(source,mode);
    if(!template.drawn)return legacy(template);
    const {ids,labels,notes,title,layout}=template;
    const layer=[text(title,450,52,31,'#173842',true)];
    layer.push(box(450,86,40,4,'#328886'));
    function caption(i,x,y,s=21){
      const both=notes?.[i]&&notes[i]!==labels[i];
      const pixels=layout==='row'||layout==='journey'?188:layout==='parallel'?172:layout==='spot'?245:253;
      const size=/^[\x00-\x7f]+$/.test(labels[i])?Math.min(s,Math.floor(pixels/(.58*labels[i].length))):s;
      layer.push(text(labels[i],x,y+(both?0:11),size,'#1d4252',true));
      if(both)layer.push(text(notes[i],x,y+28,16,'#526b7b'));
    }
    if(layout==='spot'){
      layer.push(box(219,264,304,304,'#eff7f7',true));
      for(const [x,y,u,v] of [[343,188,448,158],[370,269,448,285],[350,339,448,413]])layer.push(link(x,y,u,v));
      layer.push(icon(ids[0],219,264,304));caption(0,219,449,23);
      for(let i=1;i<4;i++){
        const y=157+(i-1)*133;
        layer.push(box(510,y,116,116,pale[i],true),icon(ids[i],510,y,103));caption(i,714,y-12,21);
      }
    }else if(layout==='detail'){
      for(let i=0;i<2;i++){
        const x=244+i*412;
        layer.push(box(x,279,369,318,pale[i]),icon(ids[i],x,256,244));caption(i,x,390,22);
      }
    }else if(layout==='matrix'){
      for(let i=0;i<6;i++){
        const x=167+i%3*283,y=177+Math.floor(i/3)*198;
        layer.push(icon(ids[i],x,y,142));caption(i,x,y+83,20);
      }
    }else if(layout==='parallel'){
      for(let i=0;i<2;i++){
        const y=192+i*198;
        layer.push(box(235,y+6,398,183,pale[i]),link(189,y-15,255,y-15,true));
        layer.push(link(420,y,499,268+42*i,true)); 
        for(let j=0;j<2;j++){
          const x=127+j*194;
          layer.push(icon(ids[i*2+j],x,y-24,106));caption(i*2+j,x,y+44,18);
        }
      }
      layer.push(link(638,264,693,264,true));
      for(let i=4;i<6;i++){
        const x=561+(i-4)*206;
        layer.push(icon(ids[i],x,259,148));caption(i,x,365);
      }
    }else{
      const n=ids.length,step=830/n,flow=layout==='flow'||layout==='journey';
      for(let i=0;i<n;i++){
        const x=Math.round(450+step*(i-(n-1)/2)),sz=n===3?205:155;
        layer.push(box(x,252,sz,sz,pale[i],true),icon(ids[i],x,252,sz-4));
        caption(i,x,390,n===4?20:22);
        if(flow&&i<n-1)layer.push(link(x+sz/2+6,252,x+step-sz/2-6,252,true));
      }
    }
    return layer;
  }
  function legacy(template) {
    const label = (text,x,y,size) => ({kind:'text',text,x,y,size,rotation:0});
    const list = [label(template.title,450,template.layout ? 61 : 102,template.title.length>38?28:32)];
    const step = 800 / template.ids.length;
    template.ids.forEach((id,index) => {
      let x = Math.round(50 + step * (index + .5)), y = 255;
      let size = Math.min(165,step*.65), labelX = x, labelY = 379;
      switch (template.layout) {
        case 'focus':
          x = index ? 513 : 245; y = index ? 171 + (index-1)*183 : 261;
          size = index ? 140 : 275; labelX = index ? 717 : 245; labelY = index ? y-13 : 425;
          break;
        case 'grid':
          x = 123 + (index%2)*438; y = 174 + Math.floor(index/2)*197;
          size = 142; labelX = x+163; labelY = y-15;
          break;
        case 'pair':
          x = 247 + index*405; y = 237; size = 220; labelX = x; labelY = 379;
          break;
      }
      list.push({kind:'icon',id,x,y,size,rotation:0},label(template.labels[index],labelX,labelY,template.labels[index].length>13?19:22));
      if (template.notes?.[index]) list.push(label(template.notes[index],labelX,labelY+35,16));
      if (template.sequence && index+1 < template.ids.length) {
        list.push({kind:'arrow',x:Math.round(x+step/2),y:255,size:Math.round(step*.21),rotation:0});
      }
    });
    return list;
  }
  const NS='http://www.w3.org/2000/svg';
  function svg(tag,attrs,content){
    const node=document.createElementNS(NS,tag);
    for(const [key,v] of Object.entries(attrs))node.setAttribute(key,v);
    if(content!==undefined)node.textContent=content;
    return node;
  }
  function transform(o){
    return 'translate('+o.x+' '+o.y+') rotate('+o.rotation+')'+(o.flip?' scale(-1 1)':'');
  }
  function object(o,src){
    const g=svg('g',{transform:transform(o)});
    if(o.kind==='icon'){
      const image=svg('image',{x:-o.size/2,y:-o.size/2,width:o.size,height:o.size,preserveAspectRatio:'xMidYMid meet'});
      image.setAttributeNS('http://www.w3.org/1999/xlink','xlink:href',src);
      g.append(image);
    }else if(o.kind==='text'){
      g.append(svg('text',{'text-anchor':'middle',dy:'.34em','font-size':o.size,
        'font-weight':o.bold?'600':'400','font-family':'Arial, Microsoft YaHei, PingFang SC, sans-serif',
        fill:o.color||'#203640'},o.text));
    }else if(o.kind==='panel'){
      g.append(svg('rect',{x:-o.size/2,y:-o.height/2,width:o.size,height:o.height,rx:o.round?o.size/2:Math.min(16,o.height/2),
        ry:o.round?o.height/2:Math.min(16,o.height/2),fill:o.color||'#e9f5f3'}));
    }else{
      const end=o.size/2,head=Math.max(3,Math.min(16,o.size*.23));
      const tip=o.kind==='line'?'':' M '+(end-head)+' '+(-head*.56)+' L '+end+' 0 '+(end-head)+' '+(head*.56);
      g.append(svg('path',{d:'M '+(-end)+' 0 H '+end+tip,fill:'none',stroke:o.color||'#344e5b',
        'stroke-width':o.kind==='line'?1.75:Math.max(2.75,Math.min(6,o.size/25)),'stroke-linecap':'round','stroke-linejoin':'round'}));
    }
    return g;
  }
  function preview(t,resolve,mode){
    const card=svg('svg',{viewBox:'0 0 900 520',class:'fc-template-art','aria-hidden':'true'});
    for(const o of make(t,mode))card.append(object(o,o.kind==='icon'?resolve(o.id):null));
    return card;
  }
  const api={all,make,object,transform,preview,localize,keywords,language};
  if(typeof module==='object'&&module.exports)module.exports=api;
  else host.ExperiLayouts=api;
})(globalThis);
