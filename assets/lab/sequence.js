/* SPDX-License-Identifier: MIT. An index of local files and annotation snapshots, not an aligner. */
Lab.safe(async()=>{
 const {$,esc,key,check,clone,hash,id,root,act,on,dialog,close,ask,notify,mark,own,opts,csv,json,download,picked,asText,table,metrics,include,begin}=Lab;
 await Promise.all([include('../sequence/formats.js'),include('map-example.js'),include('connections.js')]);
 const formats=window.ExperiSequenceFiles;
 let state,filter='',duplicates=false,active=0,compare=-1,sort='time',pending=false;
 const roles=['主记录','历史版本','来源文件','相关资料','测序记录','参考序列'];
 const channels=new Set();
 const blank=()=>({project:'',items:[],links:[]});
 const records=()=>state.items,now=()=>records()[active];
 const label=x=>x.title||x.doc.name;
 const recordLabel=(x,i)=>'#'+(i+1)+'　'+label(x)+(x.tag?' · '+x.tag:'');
 const related=x=>x.doc.relations||[];
 const signature=f=>JSON.stringify([f.type,f.name,f.parts,f.strand,f.color,f.oligo||'',f.relationId||'']);
 const where=f=>f.parts.map(q=>q.join('–')).join(', ');
 const summary=x=>[x.doc.sequence.length.toLocaleString()+' bp',x.doc.topology==='circular'?'环形':'线性',x.doc.features.length+' 项标注'].join(' · ');
 async function entry(doc,meta={}){
  const v=formats.validate(doc);
  const fingerprint=await hash(v.sequence);
  const x={title:'',file:'',tag:'',note:'',role:roles[0],sample:'',...meta,hash:fingerprint,doc:v};
  check(roles.includes(x.role)&&['title','file','tag','note','sample'].every(k=>typeof x[k]==='string'&&x[k].length<=(k==='note'?1800:360)),'项目的记录信息不完整。');
  return x
 }
 function budget(items){
  check(items.length<=150,'单项目最多 150 条，请拆分大集合。');
  let bp=0,f=0;
  for(const x of items){
   bp+=x.doc.sequence.length;f+=x.doc.features.length;
   for(const r of related(x))bp+=r.sequence?.length||0
  }
  check(bp<=12000000&&f<=30000&&JSON.stringify(items).length<26500000,'项目过大，请分拆后再保存。')
 }
 function verifyLinks(links,items){
  check(Array.isArray(links)&&links.length<=1500,'关联清单无效。');
  for(const r of links)check(r&&[r.from,r.to].every(k=>Number.isInteger(k)&&k>=0&&k<items.length)&&r.from!==r.to&&typeof r.kind==='string'&&r.kind.length<=100,'文件间关联无效。')
 }
 async function load(s){
  check(s&&Array.isArray(s.items)&&typeof s.project==='string'&&s.project.length<=180&&s.items.length<=150,'项目结构有误。');
  const items=[];
  for(const row of s.items){
   const next=await entry(row.doc,row);
   check(!row.hash||row.hash===next.hash,'序列指纹不符，请核实原项目。');
   items.push(next)
  }
  budget(items);verifyLinks(s.links,items);
  for(const c of channels)c.close();channels.clear();
  state={project:s.project,items,links:s.links};active=items[s.active]?s.active:0;compare=items[s.compare]&&active!==s.compare?s.compare:-1;
  filter='';duplicates=false;render()
 }
 async function example(){
  const current=clone(window.ExperiMapExample),previous=clone(current);
  previous.features.splice(3,1);previous.features[0].name='区段 A';
  const read=current.relations.find(x=>x.role==='read');
  const item={name:'图谱附件 · S01',sequence:read.sequence,source:'合成教学示例',topology:'linear',features:[]};
  await load({project:'图谱文件归档示例',active:1,compare:0,
   items:[{doc:previous,title:'示例环形序列',file:'archive.gb',tag:'v1',role:'历史版本'},
   {doc:current,file:'reviewed.json',tag:'v2',sample:'S01',note:'两个版本的碱基文本相同，标注不同。'},
   {doc:item,file:'read.fa',sample:'S01',role:'测序记录'}],
   links:[{from:0,to:1,kind:'下一版'},{from:2,to:1,kind:'关联文件'}]})
 }
 function render(){
  root.innerHTML='<div class="seq-columns"><aside class="panel stack collection"><label>项目名称<input id="collection-name" maxlength="180" value="'+esc(state.project)+'" placeholder="输入项目名"></label>'+
   '<div class="row"><button id="import-seq" class="primary">＋ 添加文件</button><input id="many" type="file" multiple accept=".gb,.gbk,.genbank,.ape,.dna,.fasta,.fa,.fna,.json" hidden><button id="inventory-export">目录 CSV</button></div>'+
   '<p class="small">支持多条 FASTA、单记录 GenBank、ApE、SnapGene DNA 和本站图谱 JSON。请另存原文件。</p>'+
   '<input id="find" type="search" aria-label="搜索项目" placeholder="名称、标注、样本或文件名" value="'+esc(filter)+'">'+
   '<div class="head"><label class="check"><input type="checkbox" id="dups" '+(duplicates?'checked':'')+'>仅同序列</label><select id="order" aria-label="排序">'+opts([['time','添加顺序'],['label','按名称'],['size','长至短']],sort)+'</select></div><div id="size" class="small"></div><div id="records" class="stack dense"></div></aside>'+
   '<section id="selected" class="stack"></section></div>';
  on('collection-name','input',()=>{state.project=$('collection-name').value;mark()});
  on('find','input',()=>{filter=$('find').value;list()});on('dups','change',()=>{duplicates=$('dups').checked;list()});
  on('order','change',()=>{sort=$('order').value;list()});
  act('import-seq',()=>$('many').click());picked('many',importFiles);
  act('records',e=>{const k=e.target.closest('[data-i]')?.dataset.i;if(k!=null)choose(+k)});
  act('inventory-export',()=>{
   csv('Collection',[['Index','Record','Role','Sample','File','Version','Length','Topology','Features','Linked records','Sequence SHA256','Source','Note','Related files'],
    ...records().map((r,i)=>[i+1,label(r),r.role,r.sample,r.file,r.tag,r.doc.sequence.length,r.doc.topology,r.doc.features.length,related(r).length,r.hash,r.doc.source,r.note,state.links.filter(t=>t.from===i||t.to===i).map(l=>(l.from+1)+' '+l.kind+' '+(l.to+1)).join(' | ')])]);
  });
  list();detail()
 }
 function choose(i){
  if(i===active)return;
  const was=active;active=i;compare=was;list();detail();
  if(innerWidth<850)$('selected').scrollIntoView({block:'start'})
 }
 function list(){
  const count=new Map();for(const r of records())count.set(r.hash,(count.get(r.hash)||0)+1);
  const words=key(filter).split(/\s+/);
  const results=records().map((r,i)=>({r,i})).filter(({r})=>{
   if(duplicates&&count.get(r.hash)<2)return false;
   const hay=key([r.file,r.title,r.doc.name,r.sample,r.note,r.tag,r.role,r.doc.source,r.hash,...r.doc.features.map(f=>f.name+' '+f.type),...related(r).map(q=>q.name+' '+q.file)].join(' '));
   return words.every(w=>hay.includes(w))
  });
  if(sort==='label')results.sort((a,b)=>label(a.r).localeCompare(label(b.r)));
  if(sort==='size')results.sort((a,b)=>b.r.doc.sequence.length-a.r.doc.sequence.length);
  $('size').textContent='匹配 '+results.length+' / '+records().length+' 条 · '+count.size+' 种碱基文本';
  $('records').innerHTML=results.map(({r,i})=>'<button data-i="'+i+'" aria-pressed="'+(i===active)+'"><strong>'+esc(recordLabel(r,i))+'</strong><small>'+esc(r.role)+' · '+esc(summary(r))+'</small>'+(count.get(r.hash)>1?'<span class="pill">同序列 × '+count.get(r.hash)+'</span>':'')+'</button>').join('')||'<p class="empty">暂无匹配记录。</p>';
  $('inventory-export').disabled=!records().length
 }
 function track(r,k){
  const n=r.doc.sequence.length,features=r.doc.features,ends=[];
  let art='',hidden=0;
  for(const [i,f] of features.entries()){
   const a=Math.min(...f.parts.map(q=>q[0])),b=Math.max(...f.parts.map(q=>q[1]));
   let row=ends.findIndex(v=>v<a);
   if(row<0)row=ends.length;
   if(row>4){hidden++;continue}
   ends[row]=b;const y=32+row*17;
   for(const [lo,hi] of f.parts){
    const x=16+728*(lo-1)/n,w=Math.max(1,728*(hi-lo+1)/n),tip=Math.min(w/2,7);
    const area=f.strand>0?'M'+x+' '+y+'h'+(w-tip)+'l'+tip+' 6 -'+tip+' 6H'+x+'Z':f.strand<0?'M'+(x+w)+' '+y+'h-'+(w-tip)+'l-'+tip+' 6 '+tip+' 6H'+(x+w)+'Z':'M'+x+' '+y+'h'+w+'v12h-'+w+'Z';
    art+='<path fill="'+esc(f.color)+'" d="'+area+'"><title>'+esc(f.name+' · '+where(f))+'</title></path>'
   }
  }
  return '<div class="seq-track"><div class="head"><b>'+esc(recordLabel(r,k))+'</b><small>'+esc(summary(r))+'</small></div><svg viewBox="0 0 760 '+(40+Math.max(1,ends.length)*17)+'" class="plot" role="img" aria-label="标注概览"><path d="M16 24 H744" stroke="#729b93"/><g font-size="13" fill="#536d69"><text x="16" y="17">1</text><text x="744" text-anchor="end" y="17">'+n+' bp</text></g>'+art+'</svg>'+(hidden?'<small>有 '+hidden+' 项标注未在缩略图中展开，请打开完整图谱。</small>':'')+'</div>'
 }
 function delta(a,b){
  const copy=new Map();
  for(const f of a.doc.features)copy.set(signature(f),(copy.get(signature(f))||0)+1);
  const extra=[];
  for(const f of b.doc.features){
   const k=signature(f),n=copy.get(k)||0;if(n)copy.set(k,n-1);else extra.push(['当前独有',f.name,f.type,where(f)])
  }
  const old=[];
  for(const f of a.doc.features){
   const k=signature(f),n=copy.get(k)||0;if(!n)continue;
   copy.set(k,n-1);old.push(['对照独有',f.name,f.type,where(f)])
  }
  return [...extra,...old]
 }
 function detail(){
  const x=now();
  if(!x){$('selected').innerHTML='<div class="panel empty"><h2>建立一个序列项目</h2><p>选择一批文件。每条记录保留名称、出处和标注。相同文本也能分开保留不同版本。</p><button id="initial">添加首批文件</button></div>';act('initial',()=>$('many').click());return}
  const choices=records().map((r,i)=>[i,recordLabel(r,i)]).filter(([i])=>i!==active);
  const pairs=state.links.map((e,i)=>({...e,i})).filter(e=>e.from===active||e.to===active);
  $('selected').innerHTML='<div class="panel stack"><div class="head"><div><h2>'+esc(label(x))+'</h2><p class="small">'+esc([x.file,x.tag,x.sample,x.doc.source].filter(Boolean).join(' · '))+'</p></div>'+
   '<div class="row"><button id="view-graph">项目关系图</button><button id="metadata">编辑资料</button><button id="file-map">图谱 JSON</button><button class="primary" id="edit-map">在图谱中打开 ↗</button></div></div>'+
   (x.note?'<p>'+esc(x.note)+'</p>':'')+
   (x.doc.warnings.length?'<div class="callout warn">'+esc(x.doc.warnings.join(' '))+'</div>':'')+
   '<div class="head"><label class="fit">与另一份文件比较<select id="vers">'+opts([[-1,'只看当前文件'],...choices],compare)+'</select></label><button id="crosslink" '+(!choices.length?'disabled':'')+'>关联文件</button></div>'+
   '<div id="compare-area"></div><details><summary>指纹与出处</summary><p class="small">SHA-256 按导入后大写碱基文本计算。相同文本可能来自不同样品，保留独立条目。未对不同起点、方向或序列进行比对。</p><p class="mono">'+esc(x.hash)+'</p></details></div>'+
   '<section class="panel stack dense"><div class="head"><h2>文件关联 · '+pairs.length+'</h2><button id="unlink-item" class="sm danger">移出项目</button></div><div id="links" class="stack dense">'+(pairs.map(t=>'<div class="seq-link"><button class="link" data-j="'+t.from+'">'+esc(recordLabel(records()[t.from],t.from))+'</button><span>'+esc(t.kind)+' →</span><button class="link" data-j="'+t.to+'">'+esc(recordLabel(records()[t.to],t.to))+'</button><button class="sm" data-x="'+t.i+'">取消关联</button></div>').join('')||'<p class="small">可关联来源文件、历史版本和相关资料。</p>')+'</div>'+
   '<details '+(related(x).length?'open':'')+'><summary>图谱内的关联条目 · '+related(x).length+'</summary>'+table(['类别','名称','样本','来源文件'],related(x).map(r=>[formats.roles[r.role],r.name,r.sample,r.file]))+'</details></section>'+
   '<section class="panel stack dense"><div class="head"><h2>当前文件的标注</h2><button id="regions">标注清单 CSV</button></div><div id="features"></div></section>';
  const ft=x.doc.features.map(f=>[f.name,f.type,where(f),f.strand===1?'＋':f.strand===-1?'−':'—']);
  const heads=['名称','类别','原坐标 · 1 起算','方向'];
  $('features').innerHTML=table(heads,ft.slice(0,250))+(ft.length>250?'<p>预览前 250 项，导出包含全部。</p>':'');
  act('view-graph',()=>ETConnections.open({state,active,choose,label,related,roles:formats.roles}));
  act('regions',()=>csv('Features',[heads,...ft]));
  act('file-map',()=>json('ExperiSequence-map',{format:'ExperiSequence.map.v1',document:x.doc}));
  act('edit-map',()=>openMap(x,active));
  act('metadata',()=>metadata(x));
  on('vers','change',()=>{compare=Number($('vers').value);comparison()});
  act('crosslink',()=>dialog('关联文件','<form id="link-form" class="stack"><p>从「'+esc(label(x))+'」指向以下文件</p><label>目标文件<select id="target">'+opts(choices,compare)+'</select></label><label>关系<select id="relation">'+opts(['下一版','来源于','关联文件','同一样本','参考资料'])+'</select></label><button class="primary">建立关联</button></form>',()=>{
   on('link-form','submit',e=>{e.preventDefault();const to=Number($('target').value),kind=$('relation').value;check(!state.links.some(r=>r.from===active&&r.to===to&&r.kind===kind),'已有相同关联。');check(state.links.length<1500,'关联条目过多。');state.links.push({from:active,to,kind});compare=to;close();mark();detail()})
  }));
  act('links',async e=>{
   const b=e.target.closest('button');if(!b)return;
   if(b.dataset.j!=null)choose(+b.dataset.j);
   else if(await ask('只解除文件关系，保留双方原有记录。','取消关联')){state.links.splice(+b.dataset.x,1);mark();detail()}
  });
  act('unlink-item',async()=>{
   if(!await ask('此操作会移除当前条目和与它有关的项目关联，磁盘原件不变。','移出项目','移出'))return;
   const remap=i=>i>active?i-1:i;
   state.links=state.links.filter(t=>t.from!==active&&t.to!==active).map(t=>({...t,from:remap(t.from),to:remap(t.to)}));
   records().splice(active,1);active=0;compare=-1;mark();render()
  });
  comparison()
 }
 function comparison(){
  const x=now(),other=records()[compare],same=other&&x.hash===other.hash;
  let html=track(x,active);
  if(other){
   html+=track(other,compare);
   if(same){
    const deltaRows=delta(other,x);
    html+='<div class="head"><b>碱基文本相同 · '+deltaRows.length+' 项标注只出现在其中一版</b><button id="delta" class="sm">差异 CSV</button></div><p class="small">按名称、类别、方向、原始坐标、颜色及关联信息逐项匹配，改名会列出两条。</p>';
    const heads=['归属','标注','类型','原坐标'];
    if(deltaRows.length)html+=table(heads,deltaRows.slice(0,120))+(deltaRows.length>120?'<small>预览前 120 条，导出全部。</small>':'');
    $('compare-area').innerHTML=html;act('delta',()=>csv('Annotation-diff',[heads,...deltaRows]));return
   }
   html+='<p class="callout">两份碱基文本不同。各自按完整长度绘制，坐标不共用，仅展示文件概览。</p>'
  }
  $('compare-area').innerHTML=html
 }
 function metadata(x){
  dialog('项目资料','<form id="record-meta" class="stack"><label>集合显示名<input id="name" maxlength="360" value="'+esc(label(x))+'"></label><div class="two"><label>类别<select id="role">'+opts(roles,x.role)+'</select></label><label>版本<input id="tag" maxlength="360" value="'+esc(x.tag)+'"></label></div><label>样品编号<input id="sample" maxlength="360" value="'+esc(x.sample)+'"></label><label>说明<textarea id="note" rows="4" maxlength="1800">'+esc(x.note)+'</textarea></label><p class="small">这里的资料随集合保存，图谱原文、已有标注和源文件不变。</p><button class="primary">保存资料</button></form>',()=>{
   on('record-meta','submit',e=>{e.preventDefault();x.title=$('name').value.trim();for(const k of ['tag','role','sample','note'])x[k]=$(k).value.trim();close();mark();render()})
  })
 }
 async function importFiles(files){
  check(files.length<=150&&files.reduce((s,f)=>s+f.size,0)<=50*1048576,'请分批导入，每批 50 MB 以内。');
  check(!pending,'正在读取文件。');pending=true;$('import-seq').disabled=true;
  const base=state;
  const fresh=[],skipped=[];
  try{
   for(const file of files){
    try{
     const docs=[];
     const first=new Uint8Array(await file.slice(0,1).arrayBuffer())[0];
     if(first!==9&&file.size<=24*1048576){
      const text=await file.text(),lines=text.replace(/\r\n?/g,'\n').trim();
      if(lines.startsWith('>')){
       const parts=lines.split(/^>/m).slice(1);
       check(parts.length<=150,'一份文件最多导入 150 条。');
       for(const part of parts){
        const [name,...seq]=part.split('\n');
        check(name.trim(),'FASTA 标题为空。');
        docs.push({name,source:file.name,topology:'linear',sequence:seq.join('').replace(/\s/g,''),features:[]})
       }
      }else if((text.match(/^LOCUS\s/gm)||[]).length>1)throw Error('多记录 GenBank 请先分为单条文件。')
     }
     if(!docs.length)docs.push(await formats.read(file));
     const parsed=[];for(const item of docs)parsed.push(await entry(item,{file:file.name}));
     budget([...records(),...fresh,...parsed]);fresh.push(...parsed)
    }catch(e){skipped.push(file.name+' · '+e.message)}
   }
   check(state===base,'项目已更换，未添加旧文件。');
   const existing=new Set(records().map(x=>x.hash));let same=0;
   for(const x of fresh){if(existing.has(x.hash))same++;existing.add(x.hash)}
   dialog('核对导入清单','<p>'+fresh.length+' 条可加入，其中 '+same+' 条与已读文本相同。各版本分开保留。</p>'+
    (skipped.length?'<p class="warn" id="skip-files">以下文件未导入，其他文件仍可加入。<br>'+skipped.map(esc).join('<br>')+'</p>':'')+
    table(['文件','记录','长度','标注提示'],fresh.map(x=>[x.file,x.doc.name,x.doc.sequence.length,x.doc.warnings.join(' ')]))+
    '<p class="small">序列项目文件包含碱基及标注，请保留原文件，分享前检查内容。</p><button class="primary" id="append" '+(!fresh.length?'disabled':'')+'>加入当前项目</button>',()=>{
     act('append',()=>{
      check(state===base,'项目已更换，请重新导入。');budget([...records(),...fresh]);
      const start=records().length;
      records().push(...fresh);active=start;compare=-1;filter='';duplicates=false;
      close();own('已加入 '+fresh.length+' 条记录。');render()
     })
    })
  }finally{pending=false;$('import-seq').disabled=false}
 }
 function openMap(x,i){
  check(location.protocol.startsWith('http'),'在完整网站内才能直接打开图谱。也可导出图谱 JSON 后手动打开。');
  const token=id(),source=state;
  const ch=typeof BroadcastChannel==='undefined'?null:new BroadcastChannel('et.collection.'+token);
  let busy=false;
  if(ch){
   channels.add(ch);
   ch.onmessage=async e=>{
    if(e.data?.type!=='save-copy'||busy)return;
    let ok=false;busy=true;
    try{
     check(source===state&&records().includes(x),'来源记录已被移除。');
     const copy=await entry(e.data.document,{file:x.file,sample:x.sample,tag:'修订 '+(records().length+1),role:'历史版本',note:'从图谱编辑器另存的项目版本。'});
     check(x.hash===copy.hash&&source===state&&records().includes(x),'文件已变化或不是原先打开的记录。');
     budget([...records(),copy]);check(state.links.length<1500,'关联条目过多。');
     const from=records().indexOf(x);
     state.links.push({from,to:records().length,kind:'下一版'});
     records().push(copy);active=records().length-1;compare=from;filter='';duplicates=false;mark('已接收新版本。请保存项目。');render();ok=true
    }catch(err){notify(err.message,true)}
    finally{busy=false;if(channels.has(ch))ch.postMessage({type:'receipt',serial:e.data.serial,ok})}
   }
  }
  const win=window.open('about:blank','_blank');
  if(!win){ch?.close();channels.delete(ch);throw Error('请允许打开新标签页，或先导出图谱 JSON。')}
  try{
   win.opener=null;
   win.sessionStorage.setItem('experisequence.view',JSON.stringify({doc:x.doc,collection:token}));
   win.location.replace(new URL('../../sequence/map.html',location.href).href);
   notify(ch?'图谱已打开。保留本页，使用图谱中的“存为集合新版本”返回。':'当前浏览器可通过图谱 JSON 转回集合。')
  }catch{ch?.close();channels.delete(ch);win.close();throw Error('没有足够的临时空间。请导出图谱 JSON，再手动打开。')}
 }
 await begin({example,blank:()=>load(blank()),load,save:()=>{check(!pending,'正在导入文件，请稍后保存。');return {...state,active,compare}},
  summary:()=>({title:state.project||'序列集合',context:records().length+' 条记录 · '+new Set(records().map(x=>x.hash)).size+' 种碱基文本 · '+state.links.length+' 项文件关联。\n记录仅含计数，不包含碱基、标注或样品编号。'})})
 if(Lab.query.get('panel')==='links'&&Lab.demo&&now())$('view-graph').click();
})();
