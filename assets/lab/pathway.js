/* SPDX-License-Identifier: MIT. Local membership counts for the bundled WikiPathways release. */
((g)=>{
 'use strict';
 const U=g.ETData||(typeof require!=='undefined'?require('./core.js'):null);
 const {esc,check,key,fmt,csvText,parse}=U;
 const norm=v=>g.ExperiPathwayCore.keyOf(v);
 function tokenize(s){
  check(typeof s==='string'&&s.length<=640000,'每组请控制在 64 万字符以内。');
  const ids=new Map();let duplicates=0,skipped=0;
  for(const v of s.split(/[\t\r\n,;，；]+/)){
   const k=norm(v);
   if(!k)continue;
   if(/^(?:NA|N\/A|NAN|NULL|\.)$/.test(k)){skipped++;continue}
   if(ids.has(k))duplicates++;else ids.set(k,v.trim())
  }
  check(ids.size<=20000,'每组上限为 20,000 个不同编号。');return {ids,duplicates,skipped}
 }
 function build(maps,coverage){
  return maps.map(map=>{
   const [version,nodes]=coverage[map.id]||[];
   check(version===map.version&&nodes?.length===map.nodeCount,'目录与成员索引版本不一致，请刷新页面。');
   const byKey=new Map(),ambiguous=new Set();
   for(const [i,n] of nodes.entries())for(let k=1;k<n.length;k++){
    const id=norm(n[k]);if(!id)continue;
    if(byKey.has(id)&&byKey.get(id)!==i)ambiguous.add(id);
    else byKey.set(id,i)
   }
   const haystack=key([map.id,map.title,map.displayName].join(' '));
   return {map,nodes,byKey,ambiguous,haystack}
  })
 }
 function rank(maps,a,b){
  const lists=[a,b],found=lists.map(()=>new Set()),unclear=lists.map(()=>new Set());
  const results=maps.map(d=>{
   const hit=[new Map(),new Map()],amb=[[],[]];
   for(const [j,ids] of lists.entries()){
    const add=k=>{
     if(d.ambiguous.has(k)){amb[j].push(ids.get(k));unclear[j].add(k);return}
     const n=d.byKey.get(k);
     if(n===undefined)return;
     found[j].add(k);
     if(!hit[j].has(n))hit[j].set(n,[]);
     hit[j].get(n).push(ids.get(k))
    };
    if(ids.size<d.byKey.size){for(const k of ids.keys())add(k)}
    else if(ids.size){for(const k of d.byKey.keys())if(ids.has(k))add(k)}
   }
   const left=hit[0].size,right=hit[1].size,both=[...hit[0].keys()].filter(i=>hit[1].has(i)).length;
   const total=left+right-both;
   return {...d,left,right,both,total,pct:d.nodes.length?100*total/d.nodes.length:null,hit,amb}
  });
  return {results,found,unclear,unknown:lists.map((ids,i)=>Array.from(ids).filter(([k])=>!found[i].has(k)).map(([k,id])=>[id,unclear[i].has(k)?'仅多义匹配':'未找到']))}
 }
 function identifier(n,reference){return reference?n.slice(2).map(norm).find(k=>/^(?:\d+|ENS[A-Z]*G\d+|WBGENE\d+)$/.test(k)):norm(n[1])}
 function compare(first,second,mode){
  const reference=mode==='stable';
  const sets=[first,second].map(d=>{
   const matched=new Map(),absent=[];
   d.nodes.forEach((n,i)=>{
    const tag=identifier(n,reference);
    if(!tag){absent.push(i);return}
    if(!matched.has(tag))matched.set(tag,[]);
    matched.get(tag).push(i)
   });
   return {matched,absent}
  });
  const labels=new Set(sets.flatMap(s=>[...s.matched.keys()]));
  const rows=Array.from(labels,k=>{
   const ref=sets.map(x=>x.matched.get(k)||[]);
   return {k,ref,flag:ref[0].length&&ref[1].length?'both':ref[0].length?'left':'right'}
  }).sort((a,b)=>a.k.localeCompare(b.k,'en'));
  const counts=Object.fromEntries(['both','left','right'].map(flag=>[flag,rows.filter(r=>r.flag===flag).length]));
  return {rows,counts,absent:sets.map(x=>x.absent),jaccard:labels.size?counts.both/labels.size:null}
 }
 if(typeof module!=='undefined'){g.ExperiPathwayCore=require('../experipathway/core.js');module.exports={tokenize,build,rank,compare};return}
 const {$,root,act,on,dialog,close,notify,mark,own,opts,metrics,table,csv,picked,asText,begin,transfer,include,query}=Lab;
 let model,index,scores,lists,shown,turn=0,page=0,detailPage=0,memberPage=0,resultFilter='',cache;
 const taxa={mouse:'小鼠',human:'人',worm:'秀丽隐杆线虫'};
 const buttons={all:'全部',both:'共有',left:'仅第一张',right:'仅第二张'};
 const size=12,block=36;
 const mapName=m=>m.displayName||m.title;
 const init=(species='mouse')=>({species,a:'',b:'',query:'',filter:'all',sort:'total',left:'',right:'',mode:'label',tab:'rank',focus:'',notes:''});
 const href=(m,n='')=>'../experipathway/index.html?map='+encodeURIComponent(m.id)+'&amp;view=members'+(n?'&amp;node='+encodeURIComponent(n):'');
 const external=(m,text)=>'<a target="_blank" rel="noopener noreferrer" href="'+esc(m.source)+'">'+esc(text)+' ↗</a>';
 const original=(m,n,text='查看图谱')=>'<a target="_blank" rel="noopener" href="'+href(m,n)+'">'+esc(text)+' ↗</a>';
 const entries=s=>g.ExperiMaps.filter(m=>m.species===s);
 async function getIndex(species){
  if(cache?.species===species)return cache.data;
  check(g.DecompressionStream,'需要支持 gzip 的现代浏览器。');
  if(!g.ExperiCoverage?.[species])await include('../experipathway/coverage-'+species+'.js');
  const data=g.ExperiCoverage[species];
  const raw=Uint8Array.from(atob(data),c=>c.charCodeAt(0));
  const rows=await new Response(new Blob([raw]).stream().pipeThrough(new DecompressionStream('gzip'))).json();
  const out=build(entries(species),rows);cache={species,data:out};return out
 }
 async function load(m){
  check(m&&Object.hasOwn(taxa,m.species)&&['a','b','left','right','query','focus','notes'].every(k=>typeof m[k]==='string')&&m.query.length<=160&&m.notes.length<=3000&&
   ['all','both','hits','empty'].includes(m.filter)&&['total','both','pct','left','right','name'].includes(m.sort)&&['rank','compare','many'].includes(m.tab)&&['label','stable'].includes(m.mode),'通路比较项目格式有误。');
  const next=[tokenize(m.a),tokenize(m.b)],token=++turn,idx=await getIndex(m.species);
  if(turn!==token)return;
  const a=rank(idx,next[0].ids,next[1].ids),ids=new Set(idx.map(d=>d.map.id));
  const best=a.results.slice().sort((x,y)=>y.total-x.total);
  const missing=[];
  for(const k of ['left','right','focus'])if(m[k]&&!ids.has(m[k])){missing.push(m[k]);m[k]=''}
  m.left=m.left||best[0].map.id;
  if(!m.right||m.right===m.left)m.right=best.find(d=>d.map.id!==m.left).map.id;
  m.focus=m.focus||best[0].map.id;
  check(!m.extra||Array.isArray(m.extra)&&m.extra.length<=10&&m.extra.every(v=>typeof v==='string'&&/^WP[0-9]+$/.test(v)),'补充图谱清单无效。');
  m.extra=Array.from(new Set((m.extra||[]).filter(k=>{if(!ids.has(k)){missing.push(k);return false}return k!==m.left&&k!==m.right})));
  model=m;index=idx;scores=a;lists=next;page=0;memberPage=0;resultFilter='';detailPage=0;
  render();if(missing.length)notify('已找不到 '+missing.join('、')+'，请复核图谱版本。',true)
 }
 function example(){
  return load({...init(),...(query.get('view')==='many'?{tab:'many',extra:['WP1248']}:{}),a:'Ctnnb1\nApc\nWnt3\nFzd2\nTbp',b:'Apc\nWnt2\nFzd2\nMagi3\nDemo-unknown',left:'WP539',right:'WP403',focus:'WP539'})
 }
 function several(){
  const maps=new Map(index.map(d=>[d.map.id,d]));
  const current=()=>[model.left,model.right,...(model.extra||[])].filter((id,i,a)=>a.indexOf(id)===i);
  const choices=index.filter(d=>d.nodes.length&&!current().includes(d.map.id));
  const selected=current().map(k=>maps.get(k));
  const template=()=>'<div class="stack"><section class="panel stack dense"><div class="head"><h2>多图比较</h2><select aria-label="多图比较依据" id="many-mode">'+opts([['label','按图中标签'],['stable','按主要编号']],model.mode)+'</select></div>'+
    '<p class="small">前两项来自「比较两张图」。同一物种下可再加 10 张。按标签时沿用图中标准化文字，按主要编号时每个节点取首个可识别的数字、Ensembl Gene 或 WBGene 标识。缺少标识的节点不参与比较。</p>'+
    '<div id="group-selected" class="stack dense">'+selected.map((d,i)=>'<div class="head"><span><b>'+String.fromCharCode(65+i)+'　'+esc(d.map.id)+'</b>　'+esc(mapName(d.map))+' <small>· '+esc(d.map.version)+' · '+d.nodes.length+' 个索引节点</small></span>'+(i<2?'<button class="sm" data-pair="'+i+'">更换</button>':'<button class="sm" data-drop="'+d.map.id+'">移除</button>')+'</div>').join('')+'</div>'+
    '<div class="head"><div class="row"><input id="group-text" type="search" maxlength="150" aria-label="按标题或编号筛选通路" placeholder="按编号或标题过滤"><select id="group-select" aria-label="新增图谱"></select><button id="group-add">＋ 加入</button></div>'+
    '<button class="primary" id="group-atlas">所有成员表去 Atlas ↗</button></div></section><div id="many-output"></div></div>';
  $('pw').innerHTML=template();
  function updateOptions(){
   const q=key($('group-text').value),c=choices.filter(d=>!q||d.haystack.includes(q));
   $('group-select').innerHTML=opts(c.map(d=>[d.map.id,d.map.id+' · '+mapName(d.map)]));
   $('group-add').disabled=!c.length||selected.length>=12;
   if(!c.length)$('group-select').innerHTML='<option>无匹配图谱</option>'
  }
  on('group-text','input',updateOptions);updateOptions();
  on('many-mode','change',e=>{model.mode=e.target.value;mark();several()});
  act('group-selected',e=>{
   const b=e.target.closest('button');if(!b)return;
   if('pair'in b.dataset){model.tab='compare';render();$('pick-'+(+b.dataset.pair?'right':'left')).focus();return}
   model.extra=model.extra.filter(id=>id!==b.dataset.drop);mark();several()
  });
  act('group-add',()=>{
   const id=$('group-select').value;
   check(id&&choices.some(d=>d.map.id===id)&&selected.length<12,'请另选一张图。');
   model.extra=[...current().slice(2),id];mark();several()
  });
  const byStable=model.mode==='stable';
  const group=selected.map(d=>({name:d.map.id+' · '+mapName(d.map),reference:d.map.source+' · '+d.map.version,
   ids:d.nodes.map(n=>identifier(n,byStable))}));
  if(selected.some(d=>!d.nodes.length)){
   $('many-output').innerHTML='<section class="panel empty">有图谱未收录成员，无法评估重叠。请更换后再试。</section>';
   $('group-atlas').disabled=true;return
  }
  const rule=(byStable?'按主要编号':'按图中标签')+'，不代表富集或通路活性。';
  g.ETOverlap.show($('many-output'),group,{source:'WikiPathways',note:rule+'点击标识回原图。',inspect:id=>{
    const rows=selected.flatMap((d,i)=>d.nodes.flatMap((n,j)=>group[i].ids[j]===id?[[d.map.id,d.map.version,n[1],n[0]]]:[]));
    dialog('在图中查看 · '+id,'<p>共 '+rows.length+' 条原图节点记录。</p>'+table(['图谱','版本','原始标签','节点'],rows,(v,i,j)=>j===3?original(maps.get(rows[i][0]).map,v,v):null))
  }});
  act('group-atlas',()=>{
   const datasets=group.map((s,i)=>{
    const d=selected[i],ids=d.nodes.flatMap((n,j)=>s.ids[j]?[[s.ids[j],n[1],n[0],d.map.id,d.map.version]]:[]);
    check(ids.length,'图 '+d.map.id+' 没有可用标识，请切换比较方式。');
    return {name:s.name,species:model.species,reference:d.map.source,memo:'WikiPathways '+d.map.version+' · '+rule,table:csvText([['identifier','label','node_id','map','revision'],...ids],false)}
   });
   transfer('atlas',{datasets})
  })
 }

 function render(){
  const all=g.ExperiMaps,usable=index.filter(d=>d.nodes.length).length;
  root.innerHTML='<div class="stack"><div class="head"><div class="row"><select id="taxon" aria-label="物种">'+opts(Object.entries(taxa).map(([k,v])=>[k,v+' · '+entries(k).length+' 张']),model.species)+'</select><p id="indexed" class="small">有成员索引 '+usable+' / '+index.length+' 张 · 全库 '+all.length.toLocaleString('en')+' 张</p></div>'+
   '<div class="tabs"><button id="rank" aria-pressed="'+(model.tab==='rank')+'">清单与图谱</button><button id="compare" aria-pressed="'+(model.tab==='compare')+'">比较两张图</button><button id="many" aria-pressed="'+(model.tab==='many')+'">多图重叠</button></div></div><div id="pw"></div>'+
   '<div class="panel stack dense"><label>核对记录<textarea rows="2" id="pw-notes" maxlength="3000">'+esc(model.notes)+'</textarea></label><p class="small">来源　<a href="https://www.wikipathways.org/" target="_blank" rel="noreferrer noopener">WikiPathways ↗</a> · 本地快照 '+esc(index[0].map.release)+'。导出保留修订号。按物种和原图标注浏览，覆盖比例不代表富集程度或通路活性。</p></div></div>';
  on('pw-notes','input',e=>{model.notes=e.target.value;mark()});
  on('taxon','change',async e=>{
   const s=e.target.value;
   e.target.value=model.species;if(s===model.species)return;
   if((model.a||model.b||model.notes||$('compare').disabled)&&!await Lab.ask('切换物种将清空当前两组编号和比较记录。建议先保存项目。','更换物种','切换'))return;
   $('taxon').disabled=true;notify('正在读取本地成员索引…');
   try{await load(init(s));own('已切换到'+taxa[s]+'。')}finally{$('taxon').disabled=false}
  });
  act('rank',()=>{if(model.tab!=='rank'){model.tab='rank';render()}});
  act('compare',()=>{model.tab='compare';render()});
  act('many',()=>{model.tab='many';model.extra=(model.extra||[]).filter(id=>id!==model.left&&id!==model.right);render()});
  if(model.tab==='compare')compareView();else if(model.tab==='many')several();else rankView()
 }
 function indexReport(){
  const tableRows=[['list','input','status','maps_with_unique_match','maps_with_ambiguous_match']];
  for(const [i,l] of lists.entries()){
   const counts=new Map();
   for(const r of scores.results){
    for(const vals of r.hit[i].values())for(const id of vals){
     if(!counts.has(id))counts.set(id,[0,0]);counts.get(id)[0]++
    }
    for(const id of r.amb[i]){if(!counts.has(id))counts.set(id,[0,0]);counts.get(id)[1]++}
   }
   for(const id of l.ids.values()){
    const c=counts.get(id)||[0,0];
    tableRows.push([i?'B':'A',id,c[0]?'matched':c[1]?'ambiguous':'unmatched',...c])
   }
  }
  check(tableRows.length>1,'当前清单为空。');csv('ExperiPathway-input-check',tableRows)
 }
 function listStats(){
  $('list-summary').innerHTML=lists.map((l,i)=>{
   const issues=scores.unknown[i],amb=scores.unclear[i].size;
   return '<div class="pw-stat"><b>'+(i?'B':'A')+'　'+scores.found[i].size+' / '+l.ids.size+' 匹配</b><p class="small">'+l.duplicates+' 重复 · '+l.skipped+' 空标记 · '+amb+' 曾有多义</p>'+
    (issues.length?'<details><summary>没有唯一匹配 · '+issues.length+'</summary><p class="small wrap">'+esc(issues.slice(0,18).map(a=>a.join(' ')).join('、'))+(issues.length>18?' …':'')+'</p></details>':'')+'</div>'
  }).join('')
 }
 function rankView(){
  $('pw').innerHTML='<div class="panels"><aside class="panel stack"><div class="head"><h2>两组编号</h2><button class="sm" id="audit">匹配清单 CSV</button></div>'+
   '<form id="submit-sets" class="stack dense">'+['a','b'].map(v=>'<div class="stack dense"><div class="head"><label for="list-'+v+'">清单 '+v.toUpperCase()+'</label><button type="button" class="sm" id="import-'+v+'">从文件选列</button><input hidden type="file" id="file-'+v+'" accept=".csv,.tsv,.txt"></div><textarea id="list-'+v+'" maxlength="640000" rows="4" placeholder="每行一个标识" class="mono">'+esc(model[v])+'</textarea></div>').join('')+
   '<button id="run" class="primary">检查成员</button></form><div class="stack dense" id="list-summary"></div>'+
   '<p class="small">逗号或换行分隔。按图中名称或编号完整匹配，忽略大小写。单张图内一对多的编号单列复核，多个编号对应同一节点只计一次。</p></aside>'+
   '<div class="stack"><section class="panel stack dense"><div class="head"><h2>通路目录</h2><div class="row"><button id="maps-csv" class="sm">导出筛选结果</button></div></div>'+
   '<div class="row search"><input id="lookup" aria-label="查通路或成员" maxlength="160" type="search" placeholder="通路名称、WP 编号或成员" value="'+esc(model.query)+'">'+
   '<select id="filter" aria-label="筛选">'+opts([['all','全部图谱'],['hits','有命中'],['both','有共同命中'],['empty','无成员索引']],model.filter)+'</select>'+
   '<select id="order" aria-label="排序">'+opts([['total','按命中数'],['both','按共同数'],['left','按 A'],['right','按 B'],['pct','按覆盖比例'],['name','按名称']],model.sort)+'</select></div>'+
   '<div id="maps" class="stack dense"></div></section><section class="panel stack" id="inspect"></section></div></div>';
  on('submit-sets','submit',async e=>{e.preventDefault();
   await load({...model,a:$('list-a').value,b:$('list-b').value,focus:'',query:'',filter:'all',sort:'total'});own('已按当前物种检查两份清单。')
  });
  for(const v of ['a','b']){
   act('import-'+v,()=>$('file-'+v).click());
   picked('file-'+v,async f=>{
    const s=await asText(f,6),tb=parse(s,{grid:true}),cols=Math.max(...tb.rows.slice(0,1000).map(r=>r.length));
    check(cols<=1500,'表格列数过多。');
    dialog('取出一个编号列','<div class="stack"><label>数据列<select id="id-col">'+opts(Array.from({length:cols},(_,j)=>[j,(j+1)+' · '+(tb.rows[0][j]||'').slice(0,80)]),0)+'</select></label><label class="row"><input id="exclude-head" type="checkbox" '+(cols>1?'checked':'')+'>第一行是表头</label>'+table(Array.from({length:cols},(_,i)=>i+1),tb.rows.slice(0,5))+'<button class="primary" id="use-ids">使用本列</button></div>',()=>{
     act('use-ids',()=>{const i=+$('id-col').value;
      const raw=tb.rows.slice(+$('exclude-head').checked).map(r=>r[i]||'').join('\n');
      tokenize(raw);check(raw.trim(),'所选列没有编号。');$('list-'+v).value=raw;close();pending()
     })
    })
   });on('list-'+v,'input',pending)
  }
  act('audit',indexReport);act('maps-csv',exportMaps);
  for(const id of ['lookup','filter','order'])on(id,id==='lookup'?'input':'change',()=>{model.query=$('lookup').value;model.filter=$('filter').value;model.sort=$('order').value;page=0;drawMaps()});
  listStats();drawMaps();inspect()
 }
 function pending(){
  const pending=$('list-a').value!==model.a||$('list-b').value!==model.b;
  $('run').textContent=pending?'应用修改并检查':'检查成员';
  for(const k of ['audit','maps-csv','compare','many'])$(k).disabled=pending;
  $('maps').inert=pending;$('inspect').inert=pending;
  if(pending)own('已修改清单。请点击“应用修改并检查”更新图谱与项目。')
 }
 function pages(n,i,step,id){
  const total=Math.max(1,Math.ceil(n/step));
  return '<div class="row"><button class="sm" id="'+id+'-prev" '+(i<=0?'disabled':'')+'>上一页</button><span class="small">'+(i+1)+' / '+total+'</span><button class="sm" id="'+id+'-next" '+(i+1>=total?'disabled':'')+'>下一页</button></div>'
 }
 function paging(id,fn){act(id+'-prev',()=>fn(-1));act(id+'-next',()=>fn(1))}
 function drawMaps(){
  const q=key(model.query),id=norm(model.query),s=model.sort;
  shown=scores.results.filter(m=>(!q||m.haystack.includes(q)||m.byKey.has(id))&&({all:true,hits:m.total>0,both:m.both>0,empty:!m.nodes.length}[model.filter]));
  shown.sort((x,y)=> (s==='name'?0:(y[s]??-1)-(x[s]??-1))||x.map.title.localeCompare(y.map.title,'en'));
  const seg=shown.slice(page*size,(page+1)*size);
  $('maps').innerHTML='<div class="head"><p class="small">'+shown.length+' 张图 · 覆盖为 A 或 B 命中节点 / 可查节点</p>'+pages(shown.length,page,size,'map')+'</div>'+
   table(['图谱','A','B','共有','覆盖','加入比较'],seg.map(o=>[mapName(o.map),o.left,o.right,o.both,o.pct,o.map.id]),(v,i,j)=>{
    const m=seg[i],attr=' data-index="'+i+'"';
    if(j===0)return '<button class="map-title link"'+attr+' aria-pressed="'+(model.focus===m.map.id)+'">'+esc(v)+'</button><div class="small">'+esc(m.map.id+' · '+m.map.version)+'</div>';
    if(j===5)return '<div class="row">'+['left','right'].map((f,k)=>'<button class="sm" data-slot="'+f+'"'+attr+' aria-label="将 '+esc(v)+' 选为第 '+(k+1)+' 张" aria-pressed="'+(model[f]===v)+'">'+(k+1)+'</button>').join('')+'</div>';
    if(!m.nodes.length)return j===4?'无索引':'—';
    if(j===4)return '<div class="frac"><span style="width:'+v.toFixed(3)+'%"></span></div>'+m.total+' / '+m.nodes.length+' · '+fmt(v,1)+'%';
    return v?'<b>'+v+'</b>':'0'
   },'map-table')+'<div class="head"><span class="small">已选 '+esc(model.left+' 和 '+model.right)+'</span><button class="soft" id="compare-now">比较选中图谱 →</button></div>';
  paging('map',n=>{page+=n;drawMaps()});
  act('compare-now',()=>{model.tab='compare';render()});
  $('maps').querySelector('.scroll').onclick=e=>{
   const b=e.target.closest('[data-index]');if(!b)return;
   const d=seg[+b.dataset.index],k=b.dataset.slot;
   if(k){const other=k==='left'?'right':'left';if(model[other]===d.map.id)model[other]=model[k];model[k]=d.map.id;mark();drawMaps();return}
   model.focus=d.map.id;resultFilter='';detailPage=0;drawMaps();inspect();$('inspect').scrollIntoView({block:'nearest'})
  }
 }
 function exportMaps(){
  check(shown.length,'当前筛选没有图谱。');
  csv('ExperiPathway-coverage',[['wp_id','title','species','version','release','nodes','A_nodes','B_nodes','both','union','pct','A_ambiguous','B_ambiguous','source'],...shown.map(d=>{
   const m=d.map;return [m.id,m.title,m.species,m.version,m.release,m.nodeCount,...(d.nodes.length?[d.left,d.right,d.both,d.total,d.pct,d.amb[0].length,d.amb[1].length]:Array(7).fill(null)),m.source]
  })])
 }
 function inspect(){
  const d=scores.results.find(v=>v.map.id===model.focus),m=d.map;
  const issue=d.amb.flat();
  $('inspect').innerHTML='<div class="head"><div><h2>'+esc(mapName(m))+'</h2><p class="small">'+esc(m.title+' · '+m.id+' · '+m.version)+'</p></div><div class="row">'+original(m)+' '+external(m,'原始来源')+'</div></div>'+
   (issue.length?'<p class="warn wrap">图内多义编号，未计入命中　'+esc(issue.join('、'))+'</p>':'')+
   (d.nodes.length?'<div class="row"><input id="filter-node" placeholder="筛选图中节点" aria-label="筛选图中节点" value="'+esc(resultFilter)+'"><button id="all-nodes" class="sm">全部节点 CSV</button></div><div id="nodes" class="stack dense"></div>':'<p>此图可查看原图，尚无可匹配节点。</p>');
  if(!d.nodes.length)return;
  act('all-nodes',()=>csv('ExperiPathway-'+m.id,[['map','version','species','node','label','A','B','identifiers','source'],...d.nodes.map((n,i)=>[m.id,m.version,m.species,n[0],n[1],...d.hit.map(h=>h.get(i)?.join(' | ')||''),n.slice(2).join(' | '),m.source])]));
  function nodes(){
   const matches=d.nodes.map((n,i)=>({n,i,rank:d.hit.filter(h=>h.has(i)).length})).filter(r=>r.n.slice(1).some(v=>key(v).includes(key(resultFilter)))).sort((x,y)=>y.rank-x.rank);
   const seg=matches.slice(detailPage*block,(detailPage+1)*block);
   $('nodes').innerHTML='<div class="head"><span class="small">图中 '+matches.length+' 个节点 · 点击名称定位原图</span>'+pages(matches.length,detailPage,block,'node')+'</div>'+
    table(['图中名称','清单 A','清单 B','索引标识'],seg.map(({n,i})=>[n[1],...d.hit.map(h=>h.get(i)?.join('、')||'—'),n.slice(2).join(' · ')]),(v,i,j)=>j===0?original(m,seg[i].n[0],v):null,'member-table');
   paging('node',n=>{detailPage+=n;nodes()})
  }
  on('filter-node','input',e=>{resultFilter=e.target.value;detailPage=0;nodes()});nodes()
 }
 function compareView(){
  const maps=index.map(d=>[d.map.id,d.map.id+' · '+mapName(d.map)]);
  $('pw').innerHTML='<div class="stack"><section class="panel stack"><div class="head"><h2>成员交集</h2><select aria-label="比较依据" id="compare-mode">'+opts([['label','按图中标签'],['stable','按主要编号']],model.mode)+'</select></div>'+
   '<div class="two">'+['left','right'].map((k,i)=>'<div class="stack dense choose-map"><label>第 '+(i+1)+' 张图<select id="pick-'+k+'">'+opts(maps,model[k])+'</select></label><div id="info-'+k+'"></div></div>').join('')+'</div>'+
   '<div class="compare-ribbon" id="ribbon"></div><p class="small" id="criteria"></p></section>'+
   '<section class="panel stack"><div class="head"><div class="row"><select id="subset" aria-label="成员范围">'+opts(Object.entries(buttons),'all')+'</select><input id="filter-member" type="search" placeholder="成员或编号" aria-label="筛选成员"></div><div class="row"><button id="to-atlas">两张表去 Atlas ↗</button><button class="primary" id="comparison-csv">比较结果 CSV</button></div></div><div id="members" class="stack dense"></div></section></div>';
  for(const k of ['left','right'])on('pick-'+k,'change',e=>{
   const other=k==='left'?'right':'left';if(e.target.value===model[other]){model[other]=model[k];$('pick-'+other).value=model[other]}
   model[k]=e.target.value;mark();drawComparison()
  });
  on('compare-mode','change',e=>{model.mode=e.target.value;mark();drawComparison()});
  drawComparison()
 }
 function drawComparison(){
  memberPage=0;
  const sides=[model.left,model.right].map(id=>index.find(x=>x.map.id===id)),res=compare(...sides,model.mode);
  const {counts,jaccard}=res,comparable=sides.every(s=>s.nodes.length);
  ['left','right'].forEach((k,j)=>{
   const m=sides[j].map;
   $('info-'+k).innerHTML='<p>'+esc(m.title)+'</p><div class="row small"><span>'+esc(m.version)+' · '+m.nodeCount+' 节点 · '+res.absent[j].length+' 缺比较编号</span>'+original(m)+' '+external(m,'来源')+'</div>'
  });
  const ratio=(x)=>counts[x]/Math.max(1,res.rows.length)*100;
  $('ribbon').innerHTML=comparable?
   '<div class="pw-bar" aria-hidden="true">'+['left','both','right'].map(k=>'<div class="bar-'+k+'" style="width:'+ratio(k).toFixed(5)+'%"></div>').join('')+'</div>'+
    '<div class="pw-counts">'+['left','both','right'].map(k=>'<button data-slice="'+k+'"><i class="bar-'+k+'"></i>'+buttons[k]+' <b>'+counts[k]+'</b></button>').join('')+
    '<span>交并比 <b>'+(jaccard===null?'—':fmt(jaccard*100,1)+'%')+'</b></span></div>':'<p class="warn">有图谱缺少成员索引。请换一张图后再比较。</p>';
  $('criteria').textContent=(model.mode==='label'?'按图上标签逐字比较，忽略大小写。同名节点合并计数，保留节点明细。同名不保证是同一基因。':'每个节点取索引中首个数字型、Ensembl Gene 或 WBGene 编号。只比较完全相同的编号，无此编号的节点单列。不同编号体系可能漏掉同一成员。')+' 交并比为共有标识数除以两图不同标识总数。';
  for(const k of ['comparison-csv','to-atlas','filter-member','subset'])$(k).disabled=!comparable;
  const list=(z,j,col=1)=>z.ref[j].map(i=>sides[j].nodes[i][col]).join(' | ');
  const raw=(z,j)=>z.ref[j].map(i=>sides[j].nodes[i].slice(1).join(' ')).join(' ');
  $('comparison-csv').onclick=Lab.safe(()=>{
   csv('ExperiPathway-'+model.left+'-'+model.right,[['comparison','identifier','subset',...sides.flatMap((s,i)=>['map_'+i,'version_'+i,'source_'+i,'labels_'+i,'node_ids_'+i])],
    ...[...res.rows,...res.absent.flatMap((v,j)=>v.map(i=>({k:'',flag:'no_id',ref:j?[[],[i]]:[[i],[]]})))].map(z=>[model.mode,z.k,z.flag,...sides.flatMap((s,j)=>[s.map.id,s.map.version,s.map.source,list(z,j),list(z,j,0)])])])
  });
  $('to-atlas').onclick=Lab.safe(()=>{
   const docs=sides.map((d,i)=>({name:d.map.id+' · '+mapName(d.map),species:model.species,reference:d.map.source,memo:'WikiPathways '+d.map.version+' · '+(model.mode==='label'?'按图中标签':'按主要编号'),
    table:csvText([['identifier','label','node_id','map','revision'],...res.rows.flatMap(z=>z.ref[i].map(k=>[z.k,d.nodes[k][1],d.nodes[k][0],d.map.id,d.map.version]))],false)}));
   check(sides.every((s,j)=>res.absent[j].length<s.nodes.length),'有图谱没有可比较的编号。');transfer('atlas',{datasets:docs})
  });
  function members(){
   if(!comparable){$('members').innerHTML='';return}
   const filter=$('subset').value,q=key($('filter-member').value);
   const rows=res.rows.filter(z=>(filter==='all'||filter===z.flag)&&(!q||key(z.k+' '+raw(z,0)+' '+raw(z,1)).includes(q)));
   const seg=rows.slice(memberPage*block,(memberPage+1)*block);
   $('members').innerHTML='<div class="head"><span>'+rows.length+' 个标识 · 点击节点名称可回到图中</span>'+pages(rows.length,memberPage,block,'member')+'</div>'+
    table(['范围','比较标识',model.left,model.right],seg.map(z=>[buttons[z.flag],z.k,list(z,0),list(z,1)]),(v,i,j)=>{
     if(j===0)return '<i class="bar-'+seg[i].flag+'"></i>'+esc(v);
     if(j<2)return null;
     const s=sides[j-2];return seg[i].ref[j-2].map(k=>original(s.map,s.nodes[k][0],s.nodes[k][1])).join('、')||'—'
    },'compare-table');
   paging('member',n=>{memberPage+=n;members()})
  }
  const filter=()=>{memberPage=0;members()};
  $('subset').onchange=filter;$('filter-member').oninput=filter;
  $('ribbon').onclick=e=>{const b=e.target.closest('[data-slice]');if(b){$('subset').value=b.dataset.slice;filter()}};
  members()
 }
 Lab.safe(async()=>{
  await Promise.all([include('overlap.js'),...['core','maps'].map(f=>include('../experipathway/'+f+'.js'))]);
  function fresh(){
   const map=g.ExperiMaps.find(m=>m.id===query.get('map'));return map?load({...init(map.species),focus:map.id,left:map.id,query:map.id}):load(init())
  }
  await begin({example:query.has('map')?fresh:example,blank:()=>load(init()),load,save:()=>{
    check(!$('compare')?.disabled,'请先应用修改的编号清单。');return model
   },receive:async m=>{
    check(Array.isArray(m.ids)&&m.ids.length<=20000&&m.ids.every(v=>typeof v==='string'&&!/[,;，；\t\r\n]/.test(v)),'编号有多值分隔符或格式有误，请先核对。');
    return load({...init(m.species),a:m.ids.join('\n')})
   },summary:()=>{
    check(!$('compare')?.disabled,'请先应用修改的编号清单。');
    const s=index.filter(v=>v.nodes.length).length;
    const [l,r]=[model.left,model.right].map(id=>index.find(d=>d.map.id===id));
    if(model.tab==='many')return {title:taxa[model.species]+' · 多图重叠',context:[l.map.id,r.map.id,...model.extra].join('、')+' · '+(model.mode==='label'?'按标签':'按主要编号')+'。仅表示标识重叠。',change:model.notes};
    const comp=compare(l,r,model.mode);
    return {title:taxa[model.species]+' · 通路探索',context:model.tab==='compare'?
     [l,r].map(d=>d.map.id+' '+d.map.version).join(' 与 ')+' · '+(model.mode==='label'?'按标签':'按主要编号')+' · '+(l.nodes.length&&r.nodes.length?'共有 '+comp.counts.both+' 个标识。':'缺成员索引。'):
     '可查 '+s+' 张图 · A 匹配 '+scores.found[0].size+' / '+lists[0].ids.size+' · B 匹配 '+scores.found[1].size+' / '+lists[1].ids.size+'。未附清单。',change:model.notes}
   }
  })
 })()
})(globalThis);
