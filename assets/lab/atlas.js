/* SPDX-License-Identifier: MIT. An independent catalogue and local evidence browser. */
((g)=>{
 'use strict';
 const U=g.ETData||(typeof require!=='undefined'?require('./core.js'):null);
 const {parse,check,esc,clean,key,number}=U;
 const taxa={unknown:'未指定物种',human:'人',mouse:'小鼠',worm:'线虫',fly:'果蝇',fish:'斑马鱼',yeast:'酵母',plant:'拟南芥',other:'其他 / 不适用'};
 const namespaces={local:'自定义编号',symbol:'基因符号',uniprot:'UniProt 登录号',ensembl:'Ensembl ID',ncbi:'NCBI Gene ID',sample:'样品编号',accession:'数据集编号',wikipathways:'WikiPathways 编号'};
 const classify=(t,k)=>{
  const col=key(t.heads[k]);
  if(['sample','sample_id','样品编号','样本编号'].includes(col))return 'sample';
  if(col==='pathway_id')return 'wikipathways';
  return ['symbol','gene_symbol','基因符号'].includes(col)?'symbol':col.includes('uniprot')?'uniprot':col.includes('ensembl')?'ensembl':'local'
 };
 function prepare(text,name,options={}){
  const t=parse(text);
  const find=(regex)=>t.heads.findIndex(h=>regex.test(h));
  const k=options.k??Math.max(0,find(/^(id|gene_symbol|symbol|uniprot|accession|样品编号|编号)$/i));
  const primary=find(/^(value|log2fc|score|measurement|数值)$/i);
  const metric=primary>=0?primary:t.heads.findIndex((h,i)=>i!==k&&t.rows.slice(0,12).some(r=>number(r[i])!==null));
  const sourceRow=find(/^(source_row|来源行|原表行)$/i);
  return {text,name:name.slice(0,200),k,namespace:classify(t,k),species:'unknown',metric,sourceRow,reference:'',memo:'',enabled:true,...options}
 }
 function validate(m){
  check(m&&typeof m.text==='string'&&typeof m.name==='string'&&m.name.trim()&&m.name.length<=200&&typeof m.reference==='string'&&m.reference.length<=900&&typeof m.memo==='string'&&m.memo.length<=1400,'请填写数据集名称，并检查出处与备注。');
  check(Object.hasOwn(taxa,m.species)&&Object.hasOwn(namespaces,m.namespace)&&typeof m.enabled==='boolean','物种、编号类型或勾选状态无效。');
  const t=parse(m.text);
  for(const i of [m.k,m.metric,m.sourceRow])check(Number.isInteger(i)&&i>=-1&&i<t.heads.length,'列号不在表内。');
  check(m.k>=0,'请选择编号列。');return t
 }
 const identifier=(s,fold)=>fold?key(s):clean(s).normalize('NFC');
 const noID=s=>!clean(s)||/^(?:na|n\/a|nan|null|\.)$/i.test(clean(s));
 function terms(q,fold){
  return Array.from(new Set(q.split(/[\r\n,，;；\t]+/).map(s=>identifier(s,fold)).filter(Boolean)))
 }
 function search(docs,tables,config){
  const {q,mode,fold,intersection}=config;
  const list=terms(q,fold);check(list.length<=20000,'请一次查询不超过 20,000 个编号。');
  const ids=new Set(list),matches=[],common=new Map(),sources=new Map(),found=new Set();
  const full=mode==='text';
  check(!full||list.length<=20,'全文检索最多输入 20 个关键词。');
  const active=docs.map((d,i)=>d.enabled?i:-1).filter(i=>i>=0);
  const domains=new Set(active.map(i=>docs[i].species+':'+docs[i].namespace));
  const compatible=domains.size===1;
  if(intersection&&active.length>1)check(compatible,'物种或编号类型不同，请统一设置或单独检索。');
  for(const i of active){
   const t=tables[i],cfg=docs[i],seen=new Map(),stat={blank:0,repeat:0,shown:0,unique:0,matched:new Set()};
   sources.set(i,stat);
   const prefix=cfg.species+':'+cfg.namespace+':';
   for(let r=0;r<t.rows.length;r++){
    const cells=t.rows[r],v=cells[cfg.k],id=identifier(v,fold),empty=noID(id);
    const domain=prefix+id;
    if(empty)stat.blank++;
    else seen.set(id,1+(seen.get(id)||0));
    let hit=false;
    if(!ids.size)hit=true;
    else if(!full)hit=!empty&&ids.has(id);
    else{
     const data=identifier(cells.join('\t'),fold);
     for(const s of ids)if(data.includes(s)){found.add(s);hit=true}
    }
    if(!hit)continue;
    if(!empty){
     if(!full&&ids.has(id))found.add(id);
     if(!common.has(domain))common.set(domain,new Set());
     common.get(domain).add(i);
    }
    matches.push({i,r,domain,id:empty?null:id,seen})
   }
   stat.unique=seen.size;stat.repeat=t.rows.length-stat.blank-seen.size;
  }
  const rows=[],distinct=new Set();
  for(const m of matches){
   const refs=m.id===null?0:common.get(m.domain).size;
   if(intersection&&active.length>1&&refs<active.length)continue;
   const s=sources.get(m.i);s.shown++;
   if(m.id!==null){distinct.add(m.domain);s.matched.add(m.id)}
   rows.push({i:m.i,r:m.r,id:m.id,refs,copies:m.id===null?0:m.seen.get(m.id)})
  }
  const unshared=intersection&&active.length>1&&!full?list.filter(id=>found.has(id)&&!sources.get(active[0]).matched.has(id)):[];
  return {active,sources,rows,count:distinct.size,compatible,unshared,miss:list.filter(x=>!found.has(x))}
 }
 if(typeof module!=='undefined'){module.exports={prepare,validate,terms,search};return}
 const {$,root,act,on,dialog,close,notify,mark,own,ask,opts,metrics,table,csv,asText,begin,transfer,include,showPrint,query}=Lab;
 let model,tables,result,section='directory',per=40,page=0;
 const filter={topic:'',species:'',q:'',favorite:false};
 let resources;
 const initial=()=>({docs:[],pins:[],q:'',mode:'id',fold:false,intersection:false});
 function example(){
  const d=initial();
  d.docs=[
   prepare('ID,score,region\nT-01,0,A\nT-02,2.8,A\nT-03,,B\nT-04,4.1,B','测量记录 · 演示',{species:'other',reference:'教学数据 A',memo:'包含 0 与一个空单元。'}),
   prepare('ID,region,score,note\nT-01,A,1.4,首轮\nT-01,A,1.6,复核\nT-03,B,2.0,\nT-05,C,NA,','复核记录 · 演示',{species:'other',reference:'教学数据 B',memo:'同一标识对应多条原记录。'})
  ];
  load(d,['tables','overlap'].includes(query.get('view'))?query.get('view'):'directory')
 }
 function load(m,dest=m.docs?.length?'tables':'directory'){
  check(Array.isArray(m.docs)&&m.docs.length<=24&&Array.isArray(m.pins)&&m.pins.every(n=>resources.some(r=>r.name===n))&&typeof m.q==='string'&&m.q.length<=300000&&['text','id'].includes(m.mode)&&typeof m.fold==='boolean'&&typeof m.intersection==='boolean','请载入有效的数据资源项目。');
  check(m.docs.reduce((n,v)=>n+v.text.length,0)<=40000000,'表格总量超过当前项目的限制。请分开保存。');
  const parsed=m.docs.map(validate),s=search(m.docs,parsed,m);
  model=m;tables=parsed;result=s;section=dest;page=0;render()
 }
 function render(){
  root.innerHTML='<div class="stack"><div class="tabs"><button id="directory" aria-pressed="'+(section==='directory')+'">数据库导航 · '+resources.length+'</button><button id="tables" aria-pressed="'+(section==='tables')+'">多表检索 · '+model.docs.length+'</button><button id="overlap" aria-pressed="'+(section==='overlap')+'">集合重叠</button></div><div id="atlas-work"></div></div>';
  for(const k of ['directory','tables','overlap'])act(k,()=>{section=k;render()});
  if(section==='directory')directory();else if(section==='overlap')overlap();else workspace()
 }
 async function mapTable(){
  const task=model,button=$('atlas-catalog');
  button.disabled=true;
  try{
   if(!g.ExperiMaps)await include('../experipathway/maps.js');
   if(task!==model||!button.isConnected)return;
   const maps=g.ExperiMaps;
   check(maps?.length&&new Set(maps.map(m=>m.id)).size===maps.length,'目录中有重复的通路编号。');
   check(!model.docs.some(d=>d.namespace==='wikipathways'&&d.reference==='https://www.wikipathways.org/'),'已加入图谱目录。请检查左侧的表。');
   const t=U.csvText([['pathway_id','title','display','species','node_count','revision','release','source','source_svg_sha256'],...maps.map(m=>[m.id,m.title,m.displayName||'',m.species,m.nodeCount,m.version,m.release,m.source,m.sourceSha256])],false);
   const d=prepare(t,'WikiPathways · 站内图谱目录',{k:0,metric:4,species:'other',namespace:'wikipathways',reference:'https://www.wikipathways.org/',memo:'本站收录的人、小鼠与线虫图谱。每行一个 WP 编号，版本、来源与原图散列按行保留。节点计数为 0 表示没有可索引节点。'});
   const docs=[...model.docs.map(d=>({...d,enabled:false})),d];
   check(docs.length<=24,'表格数已到上限。');
   load({...model,docs,q:'',mode:'id',intersection:false,fold:false});
   mark('已载入 '+maps.length.toLocaleString('en')+' 张图的目录。其他表仍保留，暂时只勾选本表。可以按 WP 编号查询，或选“任意列包含”查标题。')
  }finally{button.disabled=false}
 }
 function overlap(){
  const active=model.docs.map((d,i)=>d.enabled?i:-1).filter(i=>i>=0);
  $('atlas-work').innerHTML='<div class="stack"><div class="panel stack dense"><div class="head"><h2>比较各表的编号</h2><button id="back-to-tables">选择表格与列 →</button></div>'+
   '<p>比较多表检索中勾选的完整编号列。关键词、当前页和结果筛选不影响此处。要比较的表须使用相同的物种和编号类型，区分大小写的设置与检索共用。</p>'+
   '<div id="overlap-stats" class="small"></div></div><div id="atlas-overlap"></div></div>';
  act('back-to-tables',()=>{section='tables';render()});
  const box=$('overlap-stats');
  if(active.length<2||active.length>12){box.textContent='请先勾选 2–12 张表。当前勾选 '+active.length+' 张。';return}
  if(!result.compatible){box.textContent='物种或编号类型不同，请先在各表的设置中核实列映射。';return}
  const d=model.docs[active[0]];
  box.textContent=taxa[d.species]+' · '+namespaces[d.namespace]+(model.fold?' · 忽略大小写。':' · 区分大小写。')+'请确认各表同名标识的含义一致。';
  const idAt=(i,cells)=>noID(cells[model.docs[i].k])?'':identifier(cells[model.docs[i].k],model.fold);
  const input=active.map(i=>({name:model.docs[i].name,reference:model.docs[i].reference,ids:tables[i].rows.map(row=>idAt(i,row))}));
  try{
   g.ETOverlap.show($('atlas-overlap'),input,{source:'Atlas',note:'每张表按指定列去重计数，空标识排除。'+(model.fold?'忽略大小写。':'区分大小写。')+'点击下方标识查看各表原始行。',
    inspect:id=>{
     const rows=[];
     for(const i of active)tables[i].rows.forEach((r,j)=>{if(idAt(i,r)===id)rows.push([i,j])});
     dialog('原始行 · '+id,'<p>共有 '+rows.length+' 条记录，重复项逐条保留。最多预览前 250 条。</p>'+table(['来源','表内行','原标识','所选字段'],rows.slice(0,250).map(([i,j])=>[model.docs[i].name,tables[i].positions[j],tables[i].rows[j][model.docs[i].k],tables[i].rows[j][model.docs[i].metric]??'']), (v,i,j)=>j===1?'<button class="link" data-raw="'+i+'">'+v+' ↗</button>':null));
     $('dialog-body').querySelectorAll('[data-raw]').forEach(btn=>act(btn,()=>detail(...rows[+btn.dataset.raw])))
    }})
  }catch(err){box.textContent=err.message}
 }

 function directory(){
  $('atlas-work').innerHTML='<div class="stack"><div class="panel stack" id="directory-filters"><div class="row"><label class="stretch">搜索数据库<input id="find-db" type="search" placeholder="名称、关键词或数据类型" value="'+esc(filter.q)+'"></label><label>物种侧重<select id="db-species">'+opts([['','全部物种'],...Object.entries(taxa).filter(([k])=>!['other','unknown'].includes(k))],filter.species)+'</select></label><button id="favorites" aria-pressed="'+filter.favorite+'">仅看收藏</button><button id="reset-db">重置</button></div><div class="row" id="db-topics">'+['',...new Set(resources.map(r=>r.topic))].map(t=>'<button class="sm" data-topic="'+esc(t)+'" aria-pressed="'+(filter.topic===t)+'">'+esc(t||'全部主题')+'</button>').join('')+'</div></div>'+
    '<div class="head"><p class="small" id="db-total"></p><div class="row"><button id="atlas-catalog" class="sm">检索站内图谱目录</button><button id="pins-csv" class="sm">收藏清单 CSV</button><button class="sm primary" id="switch-tables">导入下载的数据表</button></div></div><div id="resources"></div></div>';
  on('find-db','input',e=>{filter.q=e.target.value;list()});on('db-species','change',e=>{filter.species=e.target.value;list()});
  act('db-topics',e=>{const b=e.target.closest('[data-topic]');if(!b)return;filter.topic=b.dataset.topic;for(const t of $('db-topics').children)t.ariaPressed=String(t===b);list()});
  act('favorites',()=>{filter.favorite=!filter.favorite;$('favorites').ariaPressed=String(filter.favorite);list()});
  act('reset-db',()=>{Object.assign(filter,{q:'',topic:'',species:'',favorite:false});directory()});
  act('switch-tables',()=>{section='tables';render()});
  act('atlas-catalog',mapTable);
  act('pins-csv',()=>{check(model.pins.length,'请先收藏资源。');csv('ExperiAtlas-resources',[['资源','主题','用途','官网'],...resources.filter(r=>model.pins.includes(r.name)).map(r=>[r.name,r.topic,r.desc,r.url])])});
  act('resources',e=>{const b=e.target.closest('[data-pin]');if(!b)return;
   const name=b.dataset.pin;
   if(model.pins.includes(name))model.pins=model.pins.filter(r=>r!==name);else model.pins.push(name);
   mark('已更新收藏。保存项目后，可在其他设备恢复。');list();
   Array.from($('resources').querySelectorAll('[data-pin]')).find(x=>x.dataset.pin===name)?.focus({preventScroll:true})
  });list()
 }
 function list(){
  const items=resources.filter(r=>(!filter.favorite||model.pins.includes(r.name))&&(!filter.topic||r.topic===filter.topic)&&(!filter.species||r.taxa==='*'||r.taxa.split(' ').includes(filter.species))&&
    key(filter.q).split(/\s+/).every(k=>key([r.name,r.topic,r.desc,r.hint,r.tags,r.taxa].join(' ')).includes(k)));
  $('db-total').textContent=items.length+' 个资源 · 收藏 '+model.pins.length+' 个。含跨物种资源，具体覆盖以各库为准。只在本站筛选，点击名称才访问外部网站。';
  $('resources').innerHTML=items.map(r=>{
    const pinned=model.pins.includes(r.name);
    return '<article class="panel stack dense"><div class="head"><span class="db-topic">'+esc(r.topic)+'</span><button class="sm pin" aria-label="收藏 '+esc(r.name)+'" title="收藏到本项目" data-pin="'+esc(r.name)+'" aria-pressed="'+pinned+'">'+(pinned?'★':'☆')+'</button></div><a class="db-title" rel="noopener noreferrer" target="_blank" href="'+esc(r.url)+'">'+esc(r.name)+' ↗</a><p>'+esc(r.desc)+'</p><p class="small">检索线索　'+esc(r.hint)+'</p></article>'
  }).join('')||'<p class="panel">没有符合筛选的数据库。可以取消主题或物种限制。</p>';
 }
 function update(docs,message,personal=true){
  const total=docs.reduce((n,v)=>n+v.text.length,0);
  check(docs.length<=24&&total<=40000000,'请把数据拆分为较小的项目，每个项目上限为 24 张表、共 4,000 万字符。');
  const next={...model,docs,intersection:false};
  load(next);
  personal?own(message):mark(message)
 }
 function importForm(){
  dialog('导入本地数据表','<form class="stack" id="add-data"><p>选择一张或多张 CSV、TSV 表。也可以直接从电子表格粘贴。第一行为列名，编号列和来源可在导入后指定。</p><input id="local-tables" type="file" accept=".csv,.tsv,.txt" multiple><label>粘贴的表名<input maxlength="200" id="paste-name" value="本地数据"></label><label>表格内容<textarea rows="7" id="paste" class="mono"></textarea></label><button class="primary">检查并添加</button></form>',()=>{
   on('add-data','submit',async e=>{
    e.preventDefault();const docs=[],files=Array.from($('local-tables').files),s=$('paste').value,title=$('paste-name').value.trim();
    check(files.length+Number(!!s.trim())+model.docs.length<=24,'每个项目最多放 24 张表。');
    check(files.reduce((n,f)=>n+f.size,0)<=64000000,'单次导入文件合计上限为 64 MB。');
    const current=model;
    for(const file of files){try{docs.push(prepare(await asText(file),file.name))}catch(e){throw Error(file.name+'　'+e.message)}}
    if(s.trim())docs.push(prepare(s,title||'本地数据'));
    check(docs.length,'没有选中文件或粘贴表格。');
    if(!$('editor').open||current!==model||!$('paste'))return;
    update([...model.docs,...docs],'已添加 '+docs.length+' 张表。请核对列映射、物种和标识类型。');
    close();if(docs.length===1)configure(model.docs.length-1)
   })
  })
 }
 async function reference(){
  const ref='10.1038/s41598-023-45570-w';
  check(!model.docs.some(d=>d.reference===ref),'此研究表已经在列表中。');
  const here=model;$('reference').disabled=true;
  try{
   const response=await fetch('../../data/reference-examples/tsumagari-2023-hippocampus.tsv',{credentials:'omit'});
   check(response.ok,'本地参考表未打包。');
   const doc=prepare(await response.text(),'Tsumagari et al. (2023)',{k:1,metric:2,species:'mouse',namespace:'symbol',reference:ref,memo:'公开研究 · 小鼠海马，24 月龄相对 3 月龄。source_row 为来源表行号；gene_symbol 可能重复或缺失。'});
   const t=validate(doc);check(t.heads[1]==='gene_symbol'&&t.heads[2]==='log2FC'&&t.heads[4]==='source_row'&&t.rows.length===6910,'本地参考表已变化，需复核版本。');
   if(here!==model)return;
   update([...model.docs,doc],'已加载站内收录的公开比较表，6,910 行。',false)
  }finally{if($('reference'))$('reference').disabled=false}
 }
 function configure(i){
  const d=model.docs[i],t=tables[i],heads=t.heads.map((v,j)=>[j,v]);
  dialog('列映射与来源','<form class="stack" id="map-table"><label>表名<input required maxlength="200" value="'+esc(d.name)+'" id="ds-name"></label>'+
   '<div class="two"><label>物种<select id="ds-species">'+opts(Object.entries(taxa),d.species)+'</select></label><label>编号体系<select id="ds-namespace">'+opts(Object.entries(namespaces),d.namespace)+'</select></label></div>'+
   '<div class="three"><label>查找编号<select id="ds-k">'+opts(heads,d.k)+'</select></label><label>关注的列<select id="ds-metric">'+opts([[-1,'无'],...heads],d.metric)+'</select></label><label>来源行号列<select id="ds-sourceRow">'+opts([[-1,'无'],...heads],d.sourceRow)+'</select></label></div>'+
   '<label>出处、登录号或 DOI<input id="ds-reference" maxlength="900" value="'+esc(d.reference)+'"></label><label>备注与比较方向<textarea id="ds-memo" rows="2" maxlength="1400">'+esc(d.memo)+'</textarea></label>'+
   table(t.heads,t.rows.slice(0,3))+'<p class="small">预览前三条记录。对照时请先确认同物种、同一编号体系和可比的单位。</p><div class="row"><button class="primary">保存设置</button><button type="button" id="send-matrix">整表去数据探索 ↗</button><button type="button" id="remove" class="danger">移除此表</button></div></form>',()=>{
    on('map-table','submit',e=>{e.preventDefault();const v={...d};
     for(const f of ['name','species','namespace','reference','memo'])v[f]=$('ds-'+f).value.trim();
     for(const f of ['k','metric','sourceRow'])v[f]=+$('ds-'+f).value;
     validate(v);const docs=model.docs.slice();docs[i]=v;
     update(docs,'列映射已更新。',false);close()
    });
    act('send-matrix',()=>transfer('analysis',{table:d.text,label:d.name,source:'atlas',unit:''}));
    act('remove',async()=>{if(!await ask('只移除项目中的这份副本。原始文件会保留。','移除 '+d.name,'移除'))return;
     update(model.docs.filter((v,k)=>i!==k),'已移除此表。',false);close()
    })
   })
 }
 function workspace(){
  $('atlas-work').innerHTML='<div class="panels"><aside class="panel stack"><div class="head"><h2>数据集</h2><button id="add" class="primary">添加表格</button></div>'+
   '<div id="doc-list" class="stack dense"></div><button class="soft" id="atlas-catalog">加入 WikiPathways 图谱目录</button><button class="soft" id="reference">加入一份公开研究数据</button><p class="small">本站收录 · Tsumagari et al. (2023) · 小鼠海马，6,910 行。<a href="https://doi.org/10.1038/s41598-023-45570-w" target="_blank" rel="noopener noreferrer">来源 ↗</a></p>'+
   '<hr><nav class="stack dense"><a href="../../data/paper-datasets.html">研究与数据集目录 →</a><a href="../../data/study-compare.html">比较已有研究 →</a><a href="../../atlas/index.html">物种间的编号映射 →</a></nav></aside>'+
   '<div class="stack"><form class="panel stack dense" id="query-form"><div class="head"><h2>在勾选的表中检索</h2><div class="row"><select id="match" aria-label="检索方式">'+opts([['id','编号完全匹配'],['text','任意列包含']],model.mode)+'</select><label class="row"><input type="checkbox" id="fold" '+(model.fold?'checked':'')+'>忽略大小写</label></div></div>'+
   '<textarea id="search-ids" rows="2" maxlength="300000" placeholder="用逗号或换行分隔多个编号，留空显示全部记录" aria-label="待查编号或文字">'+esc(model.q)+'</textarea>'+
   '<div class="head"><label class="row"><input type="checkbox" id="intersect" '+(model.intersection?'checked':'')+'>仅显示所有已选表共有的编号</label><div class="row"><button type="button" id="clear">清空</button><button class="primary" id="search">检索</button></div></div></form>'+
   '<section id="hits" class="panel stack"></section></div></div>';
  act('atlas-catalog',mapTable);
  act('add',importForm);act('reference',reference);
  on('query-form','submit',e=>{e.preventDefault();apply()});
  act('clear',()=>{$('search-ids').value='';$('intersect').checked=false;apply()});
  act('doc-list',e=>{const b=e.target.closest('[data-edit]');if(b)configure(+b.dataset.edit)});
  on('doc-list','change',e=>{if(e.target.dataset.enabled===undefined)return;
   const d=model.docs[+e.target.dataset.enabled];d.enabled=e.target.checked;$('intersect').checked=false;
   try{apply()}catch(err){d.enabled=!d.enabled;e.target.checked=d.enabled;throw err}
  });refresh()
 }
 function apply(){
  const cfg={...model,q:$('search-ids').value,fold:$('fold').checked,mode:$('match').value,intersection:$('intersect').checked};
  const s=search(model.docs,tables,cfg);model=cfg;result=s;page=0;refresh();mark('已按当前条件重新检索。')
 }
 function refresh(){
  $('doc-list').innerHTML=model.docs.map((d,i)=>{
   const s=result.sources.get(i);
   return '<div class="doc"><div class="head"><label class="row"><input type="checkbox" data-enabled="'+i+'" '+(d.enabled?'checked':'')+'><b>'+(i+1)+' · '+esc(d.name)+'</b></label><button class="sm" data-edit="'+i+'">设置</button></div><p class="small">'+esc(taxa[d.species]+' / '+namespaces[d.namespace]+' · '+tables[i].heads[d.k])+'</p><p class="small">'+tables[i].rows.length+' 行'+(s?'　'+s.shown+' 命中　'+s.blank+' 空编号　'+s.repeat+' 额外重复行':'')+'</p></div>'
  }).join('')||'<p class="small">添加一张或多张带表头的表格，也可以从站内公开数据开始。</p>';
  hits()
 }
 function detail(i,r){
  const doc=model.docs[i],t=tables[i],line=doc.sourceRow<0?'':t.rows[r][doc.sourceRow];
  const source=doc.reference.trim();
  const ref=/^10\.\d{4,9}\/[-a-z0-9.()_;/]+$/i.test(source)?'<a rel="noopener noreferrer" target="_blank" href="https://doi.org/'+esc(source)+'">'+esc(source)+' ↗</a>':esc(source||'未记录出处');
  const id=t.rows[r][doc.k];
  const extra=doc.namespace==='wikipathways'&&/^WP[0-9]+$/.test(id)?'<a class="button" href="index.html?space=pathway&amp;map='+id+'" target="_blank" rel="noopener">在本站查看 '+id+' ↗</a>':'';
  dialog('原始记录','<div class="stack">'+extra+'<h3>'+esc(doc.name)+'</h3><p>表内行 '+t.positions[r]+' · 文件起始行 '+t.lines[r]+(line?' · 来源行 '+esc(line):'')+'</p><p>'+ref+'</p><p>'+esc(doc.memo)+'</p>'+table(['字段','原值'],t.heads.map((h,j)=>[h,t.rows[r][j]]),(v,a,b)=>b===1&&!v?'<span class="small">空白</span>':null,'raw-row')+'</div>')
 }
 function evidence(m){
  const d=model.docs[m.i],t=tables[m.i],r=t.rows[m.r],cell=i=>i<0?'':r[i];
  return [m.i+1,d.name,d.reference,d.species,d.namespace,t.heads[d.k],cell(d.k),m.copies,m.refs,t.positions[m.r],t.lines[m.r],cell(d.sourceRow),t.heads[d.metric]||'',cell(d.metric),d.memo]
 }
 function rowsCSV(){
  check(result.rows.length,'没有可导出的命中行。');
  csv('ExperiAtlas-evidence',[['table_no','dataset','reference','species','id_type','id_column','id','copies_in_table','matched_tables','table_row','file_line','source_row','field','raw_value','notes'],...result.rows.map(evidence)])
 }
 function send(){
  const [idx]=result.active,doc=model.docs[idx];
  check(doc&&result.compatible&&['mouse','worm','human'].includes(doc.species)&&['symbol','uniprot','ncbi','ensembl'].includes(doc.namespace),'请在数据集设置中指定同一物种（人、小鼠或线虫）和相同的基因或蛋白编号体系。');
  const ids=[...new Set(result.rows.filter(m=>m.id!==null).map(m=>tables[m.i].rows[m.r][model.docs[m.i].k].trim()))];
  check(ids.length&&ids.length<=20000,'请选择 1 至 20,000 个编号。');
  transfer('pathway',{species:doc.species,namespace:doc.namespace,ids})
 }
 function hits(){
  const m=result,max=Math.max(1,Math.ceil(m.rows.length/per)),rows=m.rows.slice(page*per,(page+1)*per);
  const highlight=m.rows.length?(m.active.length>1&&m.compatible?'可按编号查看各表的命中数。':'可点击行号查看完整字段。'):'可更换列映射或放宽条件。';
  const summary=m.active.map(i=>{
   const d=model.docs[i],s=m.sources.get(i);
   return [d.name,s.unique,s.matched.size,s.shown,s.blank,s.repeat]
  });
  const issues=m.miss.length+m.unshared.length;
  $('hits').innerHTML=metrics([['已选表',m.active.length],['命中行',m.rows.length],['不同编号',m.count],['未找到',m.miss.length]])+
   (m.active.length>1?'<p class="callout">'+(!m.compatible?'物种或编号类型不同，已分别计数。':m.active.some(i=>['unknown','other'].includes(model.docs[i].species)||model.docs[i].namespace==='local')?'含自定义编号或未明确的物种，请确认这些编号在各表中含义一致。':'相同物种与编号类型。仅按给定名称匹配，不进行别名归并。')+'</p>':'')+
   (issues?'<details open><summary>未命中 '+m.miss.length+' · 非共有 '+m.unshared.length+'</summary><p class="small wrap-text">'+esc(m.miss.concat(m.unshared).slice(0,15).join('、'))+(issues>15?' …':'')+'</p><button id="export-unmatched" class="sm">导出未匹配原因</button></details>':'')+
   '<div class="head"><h2>命中记录</h2><span class="small">'+highlight+'</span></div>'+
   table(['编号','来源表','关注字段','原值','表内行','同表次数','命中表数'],rows.map(z=>{
    const d=model.docs[z.i],t=tables[z.i],r=t.rows[z.r];return [r[d.k],z.i+1+' · '+d.name,t.heads[d.metric]??'',r[d.metric]??'',t.positions[z.r],z.copies,z.refs]
   }),(v,i,j)=>j===4?'<button class="link" data-detail="'+i+'">'+v+' ↗</button>':v===''?'<span class="small">—</span>':null,'hits-table')+
   '<div class="head"><div class="row"><button class="sm" id="prev-hit" '+(page===0?'disabled':'')+'>上一页</button><span>'+(page+1)+' / '+max+'</span><button class="sm" id="next-hit" '+(page+1===max?'disabled':'')+'>下一页</button></div><div class="row"><button id="csv-hits">命中记录 CSV</button><button id="send-path">编号去通路探索 ↗</button></div></div>'+
   '<details><summary>逐表汇总与出处</summary>'+table(['表名','原表编号数','命中编号','命中行','空编号','额外重复行'],summary)+
   '<div class="stack dense">'+m.active.map(i=>'<p class="small wrap-text">'+esc([model.docs[i].name,model.docs[i].reference||'未记录出处',model.docs[i].memo].filter(Boolean).join('　'))+'</p>').join('')+'</div><button id="print-table" class="sm">打印汇总</button></details>'+
   '<p class="small">空白、NA、N/A、NaN、null 和单独的点不参与编号匹配。额外重复行按当前编号列计算。空白值显示为短横线，导出保留原值。</p>';
  act('csv-hits',rowsCSV);act('send-path',send);
  if($('export-unmatched'))act('export-unmatched',()=>csv('ExperiAtlas-unmatched',[['query','reason'],...m.miss.map(k=>[k,'no_match']),...m.unshared.map(k=>[k,'not_in_every_table'])]));
  $('hits').querySelector('.hits-table').onclick=e=>{const b=e.target.closest('[data-detail]');if(b){const h=rows[+b.dataset.detail];detail(h.i,h.r)}};
  for(const [name,n] of [['prev-hit',-1],['next-hit',1]])act(name,()=>{page+=n;hits();$('hits').scrollIntoView({block:'start'})});
  act('print-table',()=>showPrint('<h2>ExperiAtlas · 检索汇总</h2><p>'+esc(model.q||'全部记录')+'</p><p>'+esc(model.mode==='id'?'编号匹配':'全文包含')+'　'+(model.intersection?'共有编号':'全部命中')+'　'+(model.fold?'忽略':'区分')+'大小写</p>'+$('hits').querySelector('details:last-of-type .scroll').outerHTML+$('hits').querySelector('details:last-of-type .stack').outerHTML))
 }
 Lab.safe(async()=>{
  await Promise.all([include('databases.js'),include('overlap.js')]);resources=g.ETDatabases;
  await begin({example,blank:()=>load(initial(),'tables'),save:()=>model,load,receive:m=>{
   if(Array.isArray(m.datasets)){
    check(m.datasets.length>=2&&m.datasets.length<=12&&m.datasets.every(d=>typeof d.name==='string'&&typeof d.table==='string'&&d.table.length<=2500000),'比较表格式无效。');
    return load({...initial(),docs:m.datasets.map(d=>prepare(d.table,d.name,{k:0,metric:1,species:d.species,reference:d.reference,memo:d.memo}))})
   }
   check(typeof m.table==='string'&&typeof m.name==='string','没有收到表格。');
   load({...initial(),docs:[prepare(m.table,m.name,{k:m.key})]})
  },summary:()=>section==='overlap'?{title:'集合重叠',context:'已选择 '+result.active.length+' 张完整表。按唯一标识计数，空编号不计入。仅保存设置，未附成员。'}:section==='directory'?{title:'数据库收藏',context:'收藏 '+model.pins.length+' 个公开资源。',change:model.pins.join('、')}:
   {title:'多表检索',context:'选中 '+result.active.length+' 个数据集 · '+result.rows.length+' 行 · '+result.count+' 个不同编号，'+result.miss.length+' 个未命中。未附原表和查询编号。',change:model.intersection?'仅看各表共有编号':'保留每条命中记录'}
  })
 })()
})(globalThis);
