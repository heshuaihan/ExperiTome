'use strict';
(() => {
  const el = key => document.getElementById('sm-'+key);
  const formats=window.ExperiSequenceFiles;
  const ns='http://www.w3.org/2000/svg';
  const status=text=>{el('status').textContent=text;};
  let layout='wrap', anchor=1, cursor=0;
  const reader=window.ExperiSequenceReader(el('bases'),select);
  let doc, active=-1, view='circular', dirty=false, request=0, linked=null, tab='map';
  const build=window.ExperiConstruct({current:()=>doc, change:()=>{dirty=true;select(-1,false);build.render();}, locate:i=>{setTab('seq');select(i);},fork:forkConstruct});
  for(const [type,name] of Object.entries(formats.featureTypes))el('type').add(new Option(name+' · '+type,type));
  function demo(){
    const features=[
      ['参照区 A',120,460,'#267d69',1],['对照区段',650,1030,'#bb7744',-1],
      ['读段覆盖区',1245,1680,'#537aa3',1],['复核区 B',1830,2150,'#977799',0]
    ].map(([name,start,end,color,strand])=>({name,parts:[[start,end]],strand,color,type:'misc_feature'}));
    const sequence='ACGTTGCA'.repeat(300);
    const relations=[{id:'demo-parent',name:'原始模板 A',role:'parent',source:'合成教学记录',sequence:sequence.slice(0,1800)},
      {id:'demo-f',name:'读段引物 F',role:'primer',sequence:sequence.slice(122,145)},
      {id:'demo-r',name:'读段引物 R',role:'primer',sequence:formats.revcomp(sequence.slice(150,169))},
      {id:'demo-read',name:'S01 · 读段',role:'read',sample:'S01',sequence:sequence.slice(1244,1680)}];
    features[2].relationId='demo-read';
    for(const [i,a,b,strand] of [[1,123,145,1],[2,151,169,-1]])features.push({name:relations[i].name,type:'primer_bind',parts:[[a,b]],color:'#86449f',strand,oligo:relations[i].sequence,relationId:relations[i].id});
    return formats.validate({name:'示例环形序列',source:'合成教学示例',topology:'circular',sequence,features,relations});
  }
  function install(value){
    doc=value;active=-1;anchor=1;cursor=0;view=doc.topology;dirty=false;
    el('name').textContent=doc.name;
    el('meta').textContent=doc.sequence.length.toLocaleString()+' bp　·　'+(doc.topology==='circular'?'环形分子':'线性分子')+'　·　'+doc.source;
    el('start').max=el('end').max=el('goto').max=doc.sequence.length;
    el('cds').hidden=!doc.reference || !doc.features.some(f=>f.type==='CDS');
    build.reset();select(doc.features.length?0:-1,false,1);
    if(tab==='build')build.render();
  }
  function svg(tag,attrs,text){
    const node=document.createElementNS(ns,tag);
    for(const [k,v] of Object.entries(attrs))node.setAttribute(k,v);
    if(text!==undefined)node.textContent=text;
    return node;
  }
  function draw(){
    const stage=el('svg'), n=doc.sequence.length, ring=view==='circular';
    stage.setAttribute('viewBox',ring && matchMedia('(max-width:760px)').matches ? '155 0 370 355' : '0 0 680 355');
    const point=(p,r)=>{const a=2*Math.PI*p/n-Math.PI/2;return [340+r*Math.cos(a),175+r*Math.sin(a)];};
    stage.replaceChildren();
    el('ring').setAttribute('aria-pressed',String(ring));el('line').setAttribute('aria-pressed',String(!ring));
    if(!ring){
      stage.parentElement.querySelector('.sm-key')?.remove();
      window.ExperiSequenceLinear(stage,doc,active,select,svg);return;
    }
    stage.append(svg('circle',{cx:340,cy:175,r:109,fill:'none',stroke:'#9bb4a5','stroke-width':2}));
    for(let i=0;i<8;i++){
      const p=Math.round(n*i/8), [x,y]=point(p,148);
      stage.append(svg('text',{x,y,'text-anchor':'middle',fill:'#61776b','font-size':12},String(Math.max(1,p))));
    }
    stage.append(svg('text',{x:340,y:167,'text-anchor':'middle',fill:'#204a3d','font-size':20,'font-weight':650},n.toLocaleString()+' bp'));
      stage.append(svg('text',{x:340,y:191,'text-anchor':'middle',fill:'#607a68'},doc.features.length+' 个标注'));
    const visible=doc.features.map((feature,i)=>({feature,i})).slice(0,100);
    if(active>=100)visible[99]={feature:doc.features[active],i:active};
    if(doc.features.length>100)stage.append(svg('text',{x:14,y:345,'font-size':11},'图上显示 100 项，可在列表定位其余标注'));
    const lanes=[[],[],[],[]];
    for(const {feature:f,i} of visible){
      const track=lanes.findIndex(occupied=>!f.parts.some(([a,b])=>occupied.some(([c,d])=>a<=d && c<=b)));
      const level=track<0?i%4:track;
      lanes[level].push(...f.parts);
      const group=svg('g',{class:'sm-feature',tabindex:0,role:'button','aria-label':f.name+' '+f.parts.map(p=>p.join('–')).join(', ')});
      group.append(svg('title',{},f.name+' · '+f.parts.map(p=>p.join('–')).join(', ')+' bp'));
      group.onclick=()=>select(i);group.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();select(i);}};
      const r=110-level*13;
      for(const [a,b] of f.parts){
          const from=point(a-1,r),to=point(b-(b-a+1===n ? .001 : 0),r);
          group.append(svg('path',{d:'M '+from.join(' ')+' A '+r+' '+r+' 0 '+(b-a+1>n/2?1:0)+' 1 '+to.join(' '),
            stroke:f.color,'stroke-width':i===active?13:9,fill:'none','stroke-linecap':'round'}));
          if(f.strand && b-a>n*.03){
            const endpoint=f.strand===1?b:a-1;
            const angle=endpoint*360/n+(f.strand===1?0:180);
            group.append(svg('path',{d:'M -7 -4 L 0 0 L -7 4',transform:'translate('+point(endpoint,r).join(' ')+') rotate('+angle+')',stroke:'white','stroke-width':1.7,fill:'none'}));
          }
      }
      stage.append(group);
    }
    const legend = document.createElement('div');
    legend.className='sm-key'; legend.setAttribute('aria-label','图谱区段');
    const examples=visible.slice(0,12);
    if(active>=0 && !examples.some(entry=>entry.i===active))examples.push({i:active,feature:doc.features[active]});
    for(const {i,feature} of examples){
      const button=document.createElement('button'), dot=document.createElement('span');
      button.type='button';button.setAttribute('aria-pressed',String(i===active));dot.style.backgroundColor=feature.color;
      button.append(dot,document.createTextNode(feature.name));button.onclick=()=>select(i);legend.append(button);
    }
    const previous=stage.parentElement.querySelector('.sm-key');if(previous)previous.replaceWith(legend);else stage.after(legend);
    if(active>=0)stage.append(svg('text',{x:340,y:347,'text-anchor':'middle',fill:'#28513f','font-weight':600},doc.features[active].name.slice(0,36)));
  }
  function bases(pos=anchor,align='start'){
    if(tab!=='seq')return;
    anchor=pos;
    for(const mode of ['wrap','single'])el(mode).setAttribute('aria-pressed',String(layout===mode));
    reader.render(doc,active,layout,pos,cursor,align);
    el('goto').value=cursor||pos;
  }
  for(const mode of ['wrap','single']){
    el(mode).onclick=()=>{
      if(mode===layout)return;
      anchor=reader.position();layout=mode;bases(anchor);
    };
  }
  function select(index,go=true,position) {
    active=index;const f=doc.features[index];
    el('list').replaceChildren(new Option('新增区段…','-1'),...doc.features.map((v,i)=>new Option(v.name+' · '+v.parts.map(p=>p.join('–')).join(', '),i)));
    const type=f?.type||'misc_feature';
    if(!Array.from(el('type').options).some(o=>o.value===type))el('type').add(new Option(type,type));
    el('type').value=type;el('oligo').value=f?.oligo||'';el('oligo-field').hidden=type!=='primer_bind';
    el('list').value=index;el('label').value=f?.name||'';el('color').value=f?.color||'#238477';el('strand').value=f?.strand??1;
    el('start').value=f?.parts[0][0]||1;el('end').value=f?.parts.at(-1)[1]||1;
    el('parts').textContent=f ? f.type+'　'+f.parts.map(p=>p.join('–')).join('，')+' bp' : '';
    el('delete').disabled=!f;
    const badge=el('selected');
    badge.replaceChildren();badge.style.setProperty('--feature',f?.color||'#85968c');
    if(f){
      const title=document.createElement('strong'),detail=document.createElement('small');
      const length=f.parts.reduce((sum,[a,b])=>sum+b-a+1,0);
      title.textContent=f.name;
      detail.textContent=[formats.featureTypes[f.type]||f.type,length.toLocaleString()+' bp',f.strand<0?'反链 ←':f.strand>0?'正链 →':'方向未指定'].join(' · ');
      badge.append(title,detail);
    }else badge.textContent='新标注';
    cursor=0;
    if(tab==='seq')bases(position??(go && f?f.parts[0][0]:reader.position()),go?'nearest':'start');
    if(tab==='map')draw();
  }
  function selectedPosition(node,offset){
    if(!node)return null;
    const code=(node.nodeType===1?node:node.parentElement)?.closest('code[data-start]');
    if(!code)return null;
    const range=document.createRange();range.selectNodeContents(code);range.setEnd(node,offset);
    return +code.dataset.start+range.toString().length;
  }
  el('bases').onpointerup=()=>{
    const selection=getSelection();
    if(!selection.rangeCount||selection.isCollapsed)return;
    const range=selection.getRangeAt(0),a=selectedPosition(range.startContainer,range.startOffset),b=selectedPosition(range.endContainer,range.endOffset);
    if(a!==null && b!==null && b>a){select(-1,false);el('start').value=a;el('end').value=b-1;el('label').focus();status('已选择 '+a+'–'+(b-1)+' bp，输入名称即可保存。');}
  };
  function setTab(next){
    if(tab==='seq')anchor=reader.position();
    tab=next;
    for(const mode of ['map','seq','build']){el('tab-'+mode).setAttribute('aria-pressed',String(next===mode));el(mode+'-pane').hidden=next!==mode;}
    el('inspect').hidden=next==='build';
    if(next==='build'){build.render();build.records();}
    else if(next==='seq')bases();else draw();
  }
  for(const mode of ['map','seq','build'])el('tab-'+mode).onclick=()=>setTab(mode);
  el('type').onchange=()=>{el('oligo-field').hidden=el('type').value!=='primer_bind';};
  function forkConstruct(name){
    const parent={id:crypto.randomUUID(),role:'parent',name:doc.name,source:doc.source,library:linked?.library||'',recordId:linked?.id||'',version:linked?.version||0,sequence:doc.sequence};
    const copy=formats.validate({...doc,name,relations:[parent],features:doc.features.map(f=>{const {relationId,...rest}=f;return rest;})});
    ++request;linked=null;install(copy);dirty=true;setTab('build');status('已建立构建副本，可继续关联材料和测序结果。');
  }
  el('list').onchange=e=>select(+e.target.value);
  el('new').onclick=()=>{select(-1,false);el('label').focus();};
  el('delete').onclick=()=>{if(active>=0 && confirm('删除选中的区段标注？')){doc.features.splice(active,1);dirty=true;select(-1,false);}};
  el('form').onsubmit=e=>{
    e.preventDefault();
    const a=+el('start').value,b=+el('end').value,label=el('label').value.trim();
    if(!label)return status('请输入标注名称。');
    if(a>b && doc.topology!=='circular')return status('线性分子的终点应大于或等于起点。');
    const old=doc.features[active],unchanged=old && a===old.parts[0][0] && b===old.parts.at(-1)[1];
    if(old && old.parts.length>1 && !unchanged && !confirm('坐标已更改，将已有多段位置替换为当前起止区间？'))return;
    const type=el('type').value,oligo=type==='primer_bind'?el('oligo').value.replace(/\s/g,'').toUpperCase():'';
    if(oligo && (!/^[ACGTURYSWKMBDHVN]+$/.test(oligo)||oligo.length>5000))return status('请核对实际引物序列。');
    const linkedPrimerChanged=old?.relationId && old.type==='primer_bind' && (type!=='primer_bind' || oligo!==(old.oligo||''));
    const f={...(old?.relationId && !linkedPrimerChanged?{relationId:old.relationId}:{}),...(oligo?{oligo}:{}),type,name:label,strand:+el('strand').value,color:el('color').value,
      parts:unchanged?old.parts:formats.ranges(a,b,doc.sequence.length,doc.topology==='circular')};
    if(!old && doc.features.length>=4000)return status('已经达到 4,000 项标注上限。');
    const index=old?active:doc.features.length;doc.features[index]=f;dirty=true;select(index);
    status(linkedPrimerChanged?'已更新标注。原引物快照留在构建关联中，可按原序列重新定位。':'已更新图谱中的标注。导出文件或登记到资料库以保留修改。');
  };
  el('ring').onclick=()=>{view='circular';draw();};el('line').onclick=()=>{view='linear';draw();};
  el('navigation').onsubmit=e=>{
    e.preventDefault();const pos=el('goto').valueAsNumber;
    if(!Number.isInteger(pos)||pos<1||pos>doc.sequence.length)return status('请输入有效的碱基位置。');
    cursor=pos;bases(pos,'nearest');
  };
  const replace=()=>!dirty || confirm('当前标注尚未导出或登记，仍要切换图谱吗？');
  el('file').onchange=async e=>{
    const file=e.target.files[0];e.target.value='';if(!file||!replace())return;
    const serial=++request;
    try{const parsed=await formats.read(file);if(serial!==request)return;linked=null;install(parsed);status('已读取 '+file.name+'。'+parsed.warnings.join(' '));}
    catch(err){if(serial===request)status('导入失败。'+err.message);}
  };
  el('demo').onclick=()=>{if(replace()){request++;linked=null;install(demo());status('教学示例已载入，可点击区段或拖选碱基。');}};
  function download(text,ext,type){
    const a=document.createElement('a'),url=URL.createObjectURL(new Blob([text],{type}));
    a.href=url;a.download=doc.name.replace(/[<>:"/\\|?*]/g,'_')+ext;a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);
  }
  el('fa').onclick=()=>download('>'+doc.name+'\n'+doc.sequence.match(/.{1,70}/g).join('\n')+'\n','.fa','text/plain');
  el('cds').onclick=()=>{
    const f=doc.features.find(x=>x.type==='CDS');
    if(!f)return;
    let seq=f.parts.map(([a,b])=>doc.sequence.slice(a-1,b)).join('');
    if(f.strand===-1)seq=formats.revcomp(seq);
    download('>'+doc.name+' | '+f.name+'\n'+seq.match(/.{1,70}/g).join('\n')+'\n','-CDS.fa','text/plain');
  };
  el('json').onclick=()=>{download(JSON.stringify({format:'ExperiSequence.map.v1',document:doc},null,2),'.json','application/json');dirty=false;status('已导出可重新打开的图谱 JSON。');};
  el('gb').onclick=()=>{download(formats.writeGenbank(doc),'.gb','text/plain');status('已导出碱基、拓扑和当前图谱标注。原文件请另行保管。');};
  el('register').onclick=()=>{
    try{
      const library=linked?.library || (doc.topology==='circular'?'plasmids':'sequences');
      sessionStorage.setItem('experisequence.transfer',JSON.stringify({doc,library,id:linked?.id || '',legacy:linked?.legacy || '',version:linked?.version || 0}));
      location.href='../tools/'+library+'.html';
    }catch{status('当前浏览器暂存空间不足，请先导出图谱 JSON。');}
  };
  let readerWidth=0;
  new ResizeObserver(()=>{
    const width=el('bases').clientWidth;
    if(width && width!==readerWidth){readerWidth=width;if(tab==='seq' && doc)bases(reader.position());}
  }).observe(el('bases'));
  matchMedia('(max-width:760px)').addEventListener('change',()=>{if(tab==='map')draw();});
  install(demo());
  window.ExperiWormReference.attach(value=>{
    if(!replace())return false;
    ++request;linked=null;install(value);setTab('seq');status(value.source+' · 实际上游 '+value.reference.upstream+' bp / 下游 '+value.reference.downstream+' bp');return true;
  });
  const panel=new URL(location.href).searchParams.get('panel');
  setTab(panel==='construct'?'build':panel==='sequence'?'seq':'map');
  if(panel==='reference')document.getElementById('ref-panel').open=true;
  try{
    const raw=sessionStorage.getItem('experisequence.view');
    if(raw){sessionStorage.removeItem('experisequence.view');const data=JSON.parse(raw);install(formats.validate(data.doc));linked=data;status('已打开资料库中的图谱。'+doc.warnings.join(' '));}
    else status('当前显示合成教学示例。可打开自己的 SnapGene、ApE、GenBank 或 FASTA 文件。');
  }catch(err){status('无法打开记录图谱。'+err.message);}
})();