/* SPDX-License-Identifier: MIT. Descriptive diagnostics only. The existing configurable analysis workflow performs statistical tests. */
((g)=>{
 'use strict';
 const D=g.ETData||(typeof require!=='undefined'?require('./core.js'):null);
 const {esc,key,check,clone,finite,fmt,parse,number,missing,stats,pearson,csvText}=D;
 function identify(tab){
  const index=tab.heads.findIndex(h=>/^(?:id|gene|protein|feature|feature_id|identifier|metric|指标|编号|样本|样品|特征|名称)$/i.test(h));
  if(index!==-1)return index;
  return tab.rows.some(r=>number(r[0])!==null)?-1:0
 }
 function detect(t){
  const id=identify(t);
  return {id,design:t.heads.map((name,i)=>({name,group:'',bio:'',enabled:i!==id&&t.rows.some(r=>number(r[i])!==null)}))}
 }
 function summarize(t,d){
  check(Number.isInteger(d.id)&&d.id>=-1&&d.id<t.heads.length&&Array.isArray(d.design)&&d.design.length===t.heads.length,'设计表与输入表的列数不符。');
  const selected=[],skipped=[];
  const groups=new Map(),bioGroups=new Map(),conflicts=new Set();
  let measured=0,zeros=0,absent=0,invalid=0;
  for(const [i,col] of d.design.entries()){
   check(col&&col.name===t.heads[i]&&typeof col.enabled==='boolean'&&typeof col.group==='string'&&typeof col.bio==='string'&&col.group.length<=180&&col.bio.length<=180,'设计表的列名、分组或样本编号有误。');
   if(i===d.id)continue;
   if(!col.enabled){skipped.push(col.name);continue}
   const item={...col,group:col.group.trim(),bio:col.bio.trim(),i,bad:0,na:0,zero:0,values:[],examples:[]};
   const arr=item.values;
   for(const [row,r] of t.rows.entries()){
    const v=number(r[i]);arr.push(v);
    if(v===null){
     if(missing(r[i]))item.na++;
     else{item.bad++;if(item.examples.length<4)item.examples.push([t.positions[row],r[i]])}
    }else if(v===0)item.zero++;
   }
   item.summary=stats(arr);
   measured+=item.summary.n;zeros+=item.zero;absent+=item.na;invalid+=item.bad;
   selected.push(item);
   if(item.bio){
    if(!bioGroups.has(item.bio))bioGroups.set(item.bio,item.group);
    if(bioGroups.get(item.bio)!==item.group)conflicts.add(item.bio)
   }
   if(!groups.has(item.group))groups.set(item.group,[]);
   groups.get(item.group).push(item)
  }
  return {selected,skipped,measured,zeros,absent,invalid,groups,conflicts,total:t.rows.length*selected.length,
   ids:t.rows.map((r,i)=>(d.id<0?'':r[d.id].trim())||'Row '+t.positions[i])}
 }
 function resolveDesign(raw,design){
  const t=parse(raw),match=re=>t.heads.findIndex(h=>re.test(h));
  const ci=match(/^(run|sample|column|name|列名|数据列|样品列|样本列)$/i),cg=match(/^(group|condition|组别|分组|条件)$/i),cb=match(/^(biological_id|bio|bio_id|生物样本|生物样本编号|生物学样本)$/i);
  check(ci!==-1&&(cb!==-1||cg!==-1),'设计表需要 column、group 或 bio_id 列，按列名精确匹配。');
  const seen=new Set(),result=clone(design);
  for(const r of t.rows){
   const name=r[ci].trim(),item=result.find(d=>d.name===name);
   check(item&&!seen.has(name),'设计表中的名称不存在或重复　'+name);seen.add(name);
   if(cb!==-1)item.bio=r[cb].trim();if(cg!==-1)item.group=r[cg].trim();
   check(item.bio.length<=180&&item.group.length<=180,'分组或生物学样本编号超过 180 字。')
  }
  return result
 }
 function aggregate(columns,n){
  const byBio=new Map();
  for(const col of columns){
   check(col.bio,'先在设计表为每一列填写生物学样本编号。');
   if(!byBio.has(col.bio))byBio.set(col.bio,[]);
   byBio.get(col.bio).push(col)
  }
  return Array.from(byBio,([bio,items])=>{
   check(new Set(items.map(x=>x.group)).size===1,'同一生物学样本跨越多组。请先核实设计。');
   const values=Array.from({length:n},(_,i)=>{
    const vals=items.map(x=>x.values[i]).filter(finite);
    return vals.length?vals.reduce((a,b)=>a+b/vals.length,0):null
   });
   return {name:bio,group:items[0].group,values,n:items.length}
  })
 }
 // Pair only explicitly linked columns. Reused IDs spanning groups are never split
 // or repaired here. Keep the same rule for diagnostics and the mean export.
 function repeatGroups(data,source='table'){
  if(source==='image')return [];
  const sets=new Map();
  data.selected.forEach((c,i)=>{
   if(!c.bio||data.conflicts.has(c.bio))return;
   if(!sets.has(c.bio))sets.set(c.bio,{bio:c.bio,group:c.group,columns:[]});
   sets.get(c.bio).columns.push(i)
  });
  return [...sets.values()].filter(q=>q.columns.length>1)
 }
 function repeatStats(a,b){
  check(a!==b&&a.i!==b.i&&a.bio&&a.bio===b.bio&&a.group===b.group&&a.values.length===b.values.length,'请选择同一生物学样本下的两列不同读数。');
  const delta=[],abs=[];
  let aOnly=0,bOnly=0,neither=0,overflow=0;
  for(let i=0;i<a.values.length;i++){
   const x=a.values[i],y=b.values[i];
   if(finite(x)&&finite(y)){
    const d=y-x;
    if(finite(d)){delta.push(d);abs.push(Math.abs(d))}else overflow++;
   }else if(finite(x))aOnly++;
   else if(finite(y))bOnly++;
   else neither++
  }
  const {n:common,r}=pearson(a.values,b.values);
  const median=v=>D.quant(v.sort((a,b)=>a-b),.5);
  return {common,aOnly,bOnly,neither,r,overflow,median:overflow?null:median(delta),medianAbs:overflow?null:median(abs)}
 }
 const repeatHeader=['bio_id','group','column_A','column_B','unit','both_numeric','only_A','only_B','neither_numeric','invalid_A','invalid_B','missing_A','missing_B','pearson_r','median_B_minus_A','median_abs_gap','overflow'];
 function repeatSummary(a,b,unit=''){
  const q=repeatStats(a,b);
  return [a.bio,a.group,a.name,b.name,unit,q.common,q.aOnly,q.bOnly,q.neither,a.bad,b.bad,a.na,b.na,q.r,q.median,q.medianAbs,q.overflow]
 }
 const pairHead=['table_row','feature','raw_A','raw_B','status_A','status_B','mean_AB','B_minus_A','abs_gap'];
 function repeatRow(t,m,a,b,i){
  const x=a.values[i],y=b.values[i],xa=t.rows[i][a.i],yb=t.rows[i][b.i],both=finite(x)&&finite(y);
  const state=(v,s)=>finite(v)?'observed':missing(s)?'missing':'invalid';
  const d=both&&finite(y-x)?y-x:null;
  return [t.positions[i],m.ids[i],xa,yb,state(x,xa),state(y,yb),both?x/2+y/2:null,d,d===null?null:Math.abs(d)]
 }
 if(typeof module!=='undefined'){module.exports={detect,summarize,aggregate,resolveDesign,repeatGroups,repeatStats,repeatSummary,repeatRow,repeatHeader,pairHead};return}
 const {$,root,act,on,dialog,close,notify,mark,own,ask,guard,opts,metrics,table,csv,picked,asText,begin,transfer,showPrint}=Lab;
 const colors=['#166c67','#c96943','#456ba8','#92629a','#9a7a22','#667d41'];
 let pairStyle='delta';
 let model,tab,result,x=0,y=1,view='distribution',selectedRow=0,rowFilter='',lowLimit=20;
 const initial=()=>({text:'',label:'',source:'table',unit:'',id:-1,design:[],notes:''});
 function prepare(text,label='',source='table',unit=''){
  const t=parse(text);return {...initial(),...detect(t),text,label,source,unit}
 }
 function example(){
  const samples=['A1-1','A1-2','A2','A3','B1','B2','B3','B4'];
  const rows=Array.from({length:92},(_,i)=>['Row_'+(i+1),...samples.map((s,j)=>{
   const k=1+i*9+j;
   if(k%43===0||j===7&&i%3===0)return '';
   if(k%101===0)return 0;
   return (6.7+1.9*Math.sin(i*.21)+.53*Math.cos(i*2+j*.73)+(j>3?.95*Math.sin(i*.44):0)+(j===7?1.4:0)).toFixed(2)
  })]);
  const m=prepare(csvText([['feature_id',...samples],...rows],false),'合成数据 · 两组测量','table','a.u.');
  m.design.slice(1).forEach((col,j)=>{col.group=col.name[0];col.bio=col.name.split('-')[0]});
  load(m)
 }
 function load(input){
  check(input&&['text','label','source','unit','notes'].every(k=>typeof input[k]==='string')&&input.label.length<380&&input.notes.length<=4000&&input.unit.length<=82,'项目结构有误。');
  const t=input.text?parse(input.text):null;
  const stats=t?summarize(t,input):null;
  model=input;tab=t;result=stats;
  x=0;y=result?.selected.length>1?1:0;
  view='distribution';pairStyle='delta';selectedRow=0;rowFilter='';lowLimit=20;render()
 }
 function editor(){
  dialog('导入一张数据表','<form class="stack" id="matrix-form"><p class="small">第一行是列名，建议第一列放特征名。支持 CSV 或制表符分隔的表格，可直接从 Excel 复制。空白和 NA 保留为缺失，0 作为观测值。可在下一步调整数值列。</p><label>名称<input id="matrix-name" maxlength="370" value="'+esc(model.label)+'"></label><label>单位（选填）<input id="matrix-unit" maxlength="80" value="'+esc(model.unit)+'"></label><label>数据表<textarea class="mono" rows="10" required id="raw">'+esc(model.text)+'</textarea></label><div class="row"><button type="button" id="read-matrix">本机 CSV / TSV</button><input type="file" hidden id="matrix-file" accept=".csv,.tsv,.txt"><button class="primary">读取并检查</button></div></form>',()=>{
   act('read-matrix',()=>$('matrix-file').click());picked('matrix-file',async file=>{$('raw').value=await asText(file);$('matrix-name').value=file.name});
   on('matrix-form','submit',async e=>{
    e.preventDefault();const raw=$('raw').value;
    const title=$('matrix-name').value,unit=$('matrix-unit').value;
    if(raw.replace(/\r\n/g,'\n')===model.text.replace(/\r\n/g,'\n')){model.label=title;model.unit=unit;mark();render();close();return}
    const ready=prepare(raw,title,'table',unit);
    if(!await guard())return;
    load(ready);close();own('已读取数据。请核对选择的数值列与样本设计。')
   })
  })
 }
 const groupColor=group=>group?colors[Array.from(result.groups.keys()).indexOf(group)%colors.length]:'#6f8796';
 function design(){
  const copy=clone(model.design);let identifier=model.id;
  dialog('选择数值列与样本设计','<div class="stack"><div class="callout">每列代表一组读数。多次测量同一个生物学样本时，填写相同的 bio_id。留空时只统计数据列，不推断样本数。</div><div class="head"><label>行标识列<select id="identifier">'+opts([[-1,'使用行号'],...tab.heads.map((v,i)=>[i,v])],identifier)+'</select></label><div class="row"><button id="download-meta">设计表 CSV</button><button id="open-meta">导入设计表</button><input hidden type="file" id="design-file" accept=".csv,.tsv,.txt"></div></div><div id="plan"></div><div class="row"><button id="apply-design" class="primary">应用设计</button><button id="clear-group">清除分组与样本编号</button></div></div>',()=>{
   const plan=()=>{$('plan').innerHTML=table(['使用','数据列','组别 · group','生物学样本 · bio_id'],copy.map(r=>[r.enabled,r.name,r.group,r.bio]),(v,i,j)=>{
    if(j===1)return null;
    const attr='data-row="'+i+'" data-field="'+j+'" aria-label="'+esc(copy[i].name)+' '+['使用','','组别','样本编号'][j]+'" '+(i===identifier?' disabled ':'');
    if(j===0)return '<input type="checkbox" '+attr+(v&&i!==identifier?' checked':'')+'>';
    return '<input maxlength="180" '+attr+' value="'+esc(v)+'">'
   })};
   plan();
   on('plan','input',e=>{
    const d=e.target.dataset,r=copy[d.row];
    if(d.field==='0')r.enabled=e.target.checked;
    else r[d.field==='2'?'group':'bio']=e.target.value.trim()
   });
   on('identifier','change',()=>{identifier=+$('identifier').value;plan()});
   act('open-meta',()=>$('design-file').click());
   picked('design-file',async f=>{const next=resolveDesign(await asText(f),copy);copy.splice(0,copy.length,...next);plan()});
   act('download-meta',()=>csv('Design',[['column','group','bio_id'],...copy.filter((r,i)=>i!==identifier).map(r=>[r.name,r.group,r.bio])]));
   act('clear-group',()=>{copy.forEach(c=>{c.group='';c.bio=''});plan()});
   act('apply-design',()=>{
    const proposal={...model,design:copy,id:identifier},output=summarize(tab,proposal);
    check(output.selected.length>0,'请至少选择一列。');model=proposal;result=output;x=0;y=output.selected.length>1?1:0;
    close();mark('设计已更新。原始表未修改。');render()
   })
  })
 }
 function render(){
  if(!tab){
   root.innerHTML='<section class="panel empty"><h2>检查一张数值表</h2><p>导入一张有表头的文本表格，按列查看分布和缺失，保留原始行号。</p><button class="primary" id="edit-table">导入数据表</button></section>';
   act('edit-table',editor);return
  }
  const m=result,cols=m.selected;
  const isImage=model.source==='image',warnings=[];
  if(m.invalid)warnings.push(m.invalid+' 个非数值单元已单列，不参与计算。可在下方列摘要核对原始行。');
  if(m.skipped.length)warnings.push(m.skipped.length+' 列未选入，见样本设计。');
  if(m.conflicts.size)warnings.push('同一生物样本编号出现在多个分组，已停用合并，请核实。');
  if(model.source==='inventory')warnings.push('只收到与库存一一对应的数值列。分组来自样品清单，在样本设计中核实生物学样本后再统计重复。');
  if(model.source==='series')warnings.push('每列是一张已确认的图像，每行是同一坐标的选区。请核实样本编号和采集条件，切勿将同一样本的多个视野当作独立重复。');
  if(isImage)warnings.push('这是图像选区的描述统计。各行量纲不同，建议按行查看；选区不能当作生物学重复。');
  root.innerHTML='<div class="stack"><section class="panel stack dense"><div class="head"><h2>'+esc(model.label||'未命名数值表')+'</h2><div class="row"><button id="edit-table">导入或查看原表</button><button id="design" class="primary">样本与列设置</button><button id="report">打印概览</button></div></div>'+
   metrics([['数据行',tab.rows.length],['数值列',cols.length],['实测单元',m.measured,'/ '+m.total],['原始缺失',m.absent],['实测零值',m.zeros],['格式异常',m.invalid]])+
   (warnings.length?'<div class="small warn">'+warnings.map(esc).join('　')+'</div>':'')+'</section><div id="diagnostics" class="stack"></div></div>';
  act('edit-table',editor);act('design',design);act('report',report);
  if(!cols.length){$('diagnostics').innerHTML='<div class="panel empty">未自动识别数值列。请在设置中核对表头、标识及数据类型。</div>';return}
  const repeats=repeatGroups(result,model.source);
  const fullBio=!isImage&&cols.every(r=>r.bio)&&!m.conflicts.size&&!m.invalid;
  const groupRows=Array.from(m.groups,([group,items])=>{
   const n=new Set(items.filter(q=>q.bio).map(q=>q.bio)).size;
   return [group||'未分组',items.length,!isImage&&items.every(q=>q.bio)&&!m.conflicts.size?n:'待核实',items.reduce((a,c)=>a+c.summary.n,0)]
  });
  $('diagnostics').innerHTML='<div class="columns"><section class="panel stack dense"><div id="modes" class="tabs">'+[['distribution','各列分布'],['missing','缺失概况'],['corr','相关矩阵'],['pairs','两列散点'],['row','单行查看'],['repeats','技术重复']].filter(([k])=>!isImage||['missing','row'].includes(k)).map(([k,t])=>'<button data-view="'+k+'" id="mode-'+k+'">'+t+'</button>').join('')+'</div><div id="viz" class="stack dense"></div></section>'+
   '<aside class="stack"><section class="panel stack dense"><div class="head"><h2>分组与重复</h2><button class="sm" id="edit-design">编辑</button></div>'+
   table(['组别','列','生物样本','观测'],groupRows,(v,i,j)=>j===0?'<i class="dot" style="--color:'+groupColor(Array.from(m.groups.keys())[i])+'"></i>'+esc(v):null)+
   '<p class="small">'+(fullBio?'按已填入的样本编号计数。导出合并表时，按行取相同样本的实测均值，并另存有效次数。':'仅按已填写的生物学编号计数。没有代表样本的列可留空。')+'</p><div class="row"><button id="collapse" '+(fullBio?'':'disabled')+'>按样本合并 CSV</button><button id="counts" '+(fullBio?'':'disabled')+'>有效次数</button></div>'+
   (repeats.length?'<button class="soft" id="repeat-jump">核对技术重复 · '+repeats.length+' 个样本 →</button>':'')+'</section>'+ 
   '<section class="panel stack dense"><h2>作图与交接</h2><div class="row"><select id="chart" aria-label="图型">'+opts(isImage?[['groups','单行分组图']]:[['scatter','两列散点图'],['correlation','相关热图'],['expression','表达热图'],['pca','主成分图'],['groups','单行分组图']])+'</select><button id="send-plot" class="primary">去绘图室 ↗</button></div><p class="small" id="send-tip"></p><button id="send-atlas">按行标识查本地数据集 ↗</button></section>'+
   '<label class="panel">复核意见<textarea id="review" rows="3" maxlength="4000" placeholder="需要核对的样本和理由">'+esc(model.notes)+'</textarea></label></aside></div>'+
   '<section class="panel stack dense"><div class="head"><h2>数值列摘要</h2><div class="row"><label class="row">缺失提醒 ≥ <input id="limit" type="number" value="'+lowLimit+'" min="0" max="100" step="1">%</label><button id="columns-csv">导出列摘要</button></div></div><div id="summary"></div>'+
   '<p class="small">按列计算，标准差使用 n − 1。缺失和格式异常不填补。提醒只做标记，不剔除数据。列的量纲必须相同才适合横向比较。</p></section>'+
   '<section class="panel stack dense"><div class="head"><h2>回到输入行</h2><input type="search" id="find" value="'+esc(rowFilter)+'" placeholder="搜索行标识" aria-label="搜索行标识"></div><div id="rows"></div></section>';
  if(isImage&&!['missing','row'].includes(view))view='row';
  act('edit-design',design);
  if($('repeat-jump'))act('repeat-jump',()=>{view='repeats';plot();$('modes').scrollIntoView({block:'start'})});
  on('review','input',()=>{model.notes=$('review').value;mark()});
  on('limit','input',()=>{const v=number($('limit').value);if(v!==null&&v>=0&&v<=100){lowLimit=v;summaries();if(view==='missing')plot()}});
  act('modes',e=>{const v=e.target.closest('[data-view]')?.dataset.view;if(v){view=v;plot()}});
  act('columns-csv',()=>csv('Column-diagnostics',matrixStats(false)));
  act('collapse',()=>aggregateExport(false));act('counts',()=>aggregateExport(true));
  act('send-plot',sendPlot);on('chart','change',tips);
  act('send-atlas',()=>transfer('atlas',{table:model.text,name:model.label||'数据探索',key:model.id>=0?model.id:0}));
  on('find','input',()=>{rowFilter=$('find').value;showRows()});
  act('rows',e=>{const v=e.target.closest('[data-focus]')?.dataset.focus;if(v!=null){selectedRow=+v;view='row';plot();$('viz').scrollIntoView({block:'center'})}});
  plot();summaries();showRows();tips()
 }
 function aggregateExport(count){
  const groups=aggregate(result.selected,tab.rows.length);
  const rows=result.ids.map((id,i)=>[id,...groups.map(r=>count?result.selected.filter(c=>c.bio===r.name&&finite(c.values[i])).length:r.values[i])]);
  csv(count?'Observed-Runs':'Observed-Means',[['feature_id',...groups.map(g=>g.name)],...rows])
 }
 function matrixStats(display){
  const head=['列名','组别','样本编号','实测','零值','缺失','缺失 %','异常','均值','SD','中位数','最小','最大','异常示例 / 表内行'];
  return [head,...result.selected.map(c=>[c.name,c.group,c.bio,c.summary.n,c.zero,c.na,c.na*100/tab.rows.length,c.bad,c.summary.mean,c.summary.sd,c.summary.median,c.summary.min,c.summary.max,c.examples.map(([r,v])=>r+' · '+v.slice(0,35)).join(' / ')].map(v=>display&&(finite(v)||v===null)?fmt(v):v))]
 }
 function summaries(){
  const [h,...r]=matrixStats(true);
  $('summary').innerHTML=table(h,r,(v,i,j)=>j===6&&result.selected[i].na*100/tab.rows.length>=lowLimit?'<b class="warn">'+esc(v)+'%</b>':null)
 }
 function showRows(){
  const indexes=[];
  for(const [i,id] of result.ids.entries()){if(!key(id).includes(key(rowFilter)))continue;indexes.push(i);if(indexes.length>=150)break}
  const range=result.selected.slice(0,20);
  $('rows').innerHTML='<small>匹配时预览前 150 行和前 20 个已选列。点击行号可检查这一行的各个值。</small>'+table(['表内行','标识',...range.map(c=>c.name)],indexes.map(i=>[tab.positions[i],result.ids[i],...range.map(c=>tab.rows[i][c.i])]),(v,i,j)=>j===0?'<button class="link" data-focus="'+indexes[i]+'">'+v+'</button>':null)
 }
 function text(x,y,value,size=13,anchor='middle',color='#263e3d',attr=''){
  return '<text x="'+x+'" y="'+y+'" font-size="'+size+'" fill="'+color+'" text-anchor="'+anchor+'" '+attr+'>'+esc(value)+'</text>'
 }
 function rect(x,y,w,h,fill,extra=''){
  return '<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'" fill="'+fill+'" '+extra+'/>'
 }
 function line(x,y,a,b,color='#45534f',width=1.2,extra=''){
  return '<line x1="'+x+'" x2="'+a+'" y1="'+y+'" y2="'+b+'" stroke="'+color+'" stroke-width="'+width+'" '+extra+'/>'
 }
 const shorten=(s,n=14)=>String(s).length>n?String(s).slice(0,n-1)+'…':s;
 const frame=(w,h,body,title)=>'<div class="chart-overflow"><svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 '+w+' '+h+'" width="'+w+'" height="'+h+'" style="--canvas:'+w+'px" class="chart" role="group" aria-label="'+esc(title)+'">'+rect(0,0,w,h,'white')+body+'</svg></div>';
 function extent(vals){
  let a=Infinity,b=-Infinity;
  for(const v of vals)if(finite(v)){a=Math.min(a,v);b=Math.max(b,v)}
  if(!finite(a))return [0,1];const pad=b===a?(Math.abs(a)||1)*.1:(b-a)*.085;
  check(finite(b-a)&&finite(a-pad)&&finite(b+pad),'范围过大，请统一数值量纲。');
  return [a-pad,b+pad]
 }
 function palette(r){
  if(!finite(r))return '#e8ebe9';
  const end=r<0?[47,108,159]:[178,68,46];return 'rgb('+[247,246,240].map((v,i)=>Math.round(v+(end[i]-v)*Math.abs(r))).join(',')+')'
 }
 function correlation(cols){
  const n=cols.length,step=Math.max(24,Math.min(60,Math.floor(405/n))),left=117,top=36;
  let body='';
  for(const [i,a] of cols.entries()){
   const cy=top+(i+.5)*step,cx=left+(i+.5)*step;
   body+=text(left-13,cy+5,shorten(a.name,13),13,'end')+text(cx,top+step*n+15,shorten(a.name),12,'end','#263e3d','transform="rotate(-40 '+cx+' '+(top+step*n+15)+')"');
   body+=rect(left-8,cy-step/2,5,step-1,groupColor(a.group))+rect(cx-step/2,top-8,step-1,5,groupColor(a.group));
   for(let j=0;j<n;j++){
    const d=pearson(a.values,cols[j].values),label=a.name+' / '+cols[j].name+' · r = '+fmt(d.r)+' · n = '+d.n;
    const highlight=(i===x&&j===y)||(i===y&&j===x);
    body+='<g data-left="'+i+'" data-right="'+j+'" tabindex="0" role="button" aria-label="'+esc(label)+'"><title>'+esc(label)+'</title>'+rect(left+step*j,top+step*i,step-1,step-1,palette(d.r),highlight?'stroke="#132f35" stroke-width="2.5"':'');
    if(step>=35)body+=text(left+(j+.5)*step,cy+4,finite(d.r)?d.r.toFixed(2):'—',Math.min(14,step*.28),'middle',Math.abs(d.r)>.62?'#fff':'#1a3c3b');
    body+='</g>'
   }
  }
  const right=left+step*n+25;
  for(let i=0;i<40;i++)body+=rect(right,top+3*i,13,3.3,palette(1-i*2/39));
  body+=text(right+19,top+10,'+1',12,'start')+text(right+19,top+64,'0',12,'start')+text(right+19,top+119,'−1',12,'start');
  return frame(right+62,top+step*n+100,body,'Pearson 相关矩阵')
 }
 function density(cols,single){
  const width=Math.max(590,cols.length*67+102),step=(width-99)/cols.length;
  const values=cols.flatMap(c=>single?[c.values[selectedRow]]:[c.summary.min,c.summary.max]);
  const [min,max]=extent(values),map=v=>300-258*(v-min)/(max-min);
  let body=line(79,39,79,300)+line(79,300,width-12,300);
  body+=text(79,22,model.unit||'Value',13,'start');
  for(let i=0;i<=4;i++){
   const v=min+(max-min)*i/4,y=map(v);body+=line(73,y,79,y)+text(68,y+5,fmt(v,2),13,'end')
  }
  for(const [i,c] of cols.entries()){
   const X=79+step*(i+.5),color=groupColor(c.group),s=c.summary,w=Math.min(40,step*.5);
   body+=text(X,318,shorten(c.name),13,'end','#28433e','transform="rotate(-37 '+X+' 318)"');
   const first=c.values[selectedRow];
   if(single&&finite(first))body+='<circle cx="'+X+'" cy="'+map(first)+'" r="7" fill="'+color+'"/>'+text(X,map(first)-12,fmt(first),12,'middle',color);
   else if(single||!s.n)body+=text(X,217,'NA',14);
   else{
    body+='<g><title>'+esc(c.name)+' · '+s.n+' · '+fmt(s.median)+'</title>'+line(X,map(s.max),X,map(s.min),color);
    for(const v of [s.max,s.min])body+=line(X-w*.23,map(v),X+w*.23,map(v),color);
    body+=rect(X-w/2,map(s.q3),w,Math.max(.1,map(s.q1)-map(s.q3)),color,'fill-opacity=".19" stroke="'+color+'"')+
      line(X-w/2,map(s.median),X+w/2,map(s.median),color,2.6)+'</g>';
    if(s.n<=35)c.values.forEach((v,j)=>{if(finite(v))body+='<circle r="2.8" cx="'+(X+Math.sin(j*23.1)*w*.36)+'" cy="'+map(v)+'" fill="'+color+'" opacity=".72"/>'})
   }
  }
  return frame(width,400,body,single?'单行数据':'各列极值与四分位数')
 }
 function missingChart(cols){
  const h=60+cols.length*38;
  let body=text(151,23,'实测',14,'start','#16665f')+text(248,23,'缺失',14,'start','#a56719')+text(332,23,'非数值',14,'start','#a94836');
  for(const [i,c] of cols.entries()){
   const y=44+i*38,L=410/tab.rows.length;
   body+=text(138,y+14,shorten(c.name,16),13,'end')+rect(151,y,c.summary.n*L,20,'#409286')+rect(151+c.summary.n*L,y,c.na*L,20,'#e6b968')+rect(151+(c.na+c.summary.n)*L,y,c.bad*L,20,'#c35c44')+text(573,y+14,fmt(c.na*100/tab.rows.length,2)+'%',13,'start',c.na*100/tab.rows.length>=lowLimit?'#a94836':'#415a57')
  }
  return frame(643,h,body,'实测、缺失和异常格式')
 }
 function pairPlot(a,b){
  const points=[];
  a.values.forEach((v,i)=>{if(finite(v)&&finite(b.values[i]))points.push([i,v,b.values[i]])});
  if(!points.length)return '<p class="empty">这两列没有共同的数值行。</p>';
  const [min,max]=extent(points.map(r=>r[1])),[lo,hi]=extent(points.map(r=>r[2]));
  let body=line(87,22,87,334)+line(87,334,579,334);
  for(let i=0;i<=4;i++){
   const x=87+i*123,y=334-78*i;
   body+=line(x,334,x,340)+text(x,357,fmt(min+(max-min)*i/4,2))+line(81,y,87,y)+text(76,y+5,fmt(lo+(hi-lo)*i/4,2),13,'end')
  }
  body+=text(333,391,shorten(a.name,48),16)+text(19,179,shorten(b.name,27),16,'middle','#263e3d','transform="rotate(-90 19 179)"');
  const stride=Math.ceil(points.length/3200);
  for(const [k,[i,x,y]] of points.entries()){
   if(k%stride&&i!==selectedRow)continue;
   body+='<circle data-row="'+i+'" r="'+(i===selectedRow?6:points.length>320?2.6:4)+'" cx="'+(87+(x-min)*492/(max-min))+'" cy="'+(334-(y-lo)*312/(hi-lo))+'" fill="'+(i===selectedRow?'#c25435':'#237971')+'" opacity="'+(i===selectedRow?1:.65)+'"><title>'+esc(result.ids[i]+' · '+fmt(x)+' / '+fmt(y))+'</title></circle>'
  }
  return frame(607,415,body,'两列散点')+(stride>1?'<p class="small">为保证流畅，画面按输入顺序每 '+stride+' 行显示一点，相关系数读取全部共同观测。</p>':'')
 }
 function repeatChart(a,b,stat){
  if(!stat.common)return '<p class="empty">两列没有共同实测行。可在下方查看各自缺失的位置。</p>';
  if(stat.overflow)return '<p class="small warn">差值超出数值范围。请核对量纲，已隐藏差值汇总和图形。</p>';
  const diff=pairStyle==='delta',xr=[Infinity,-Infinity],yr=[0,0];
  const add=(r,v)=>{r[0]=Math.min(r[0],v);r[1]=Math.max(r[1],v)};
  const stride=Math.ceil(stat.common/2800),points=[];
  let j=0;
  for(let i=0;i<a.values.length;i++){
   const v=a.values[i],w=b.values[i];if(!finite(v)||!finite(w))continue;
   const X=diff?v/2+w/2:v,Y=diff?w-v:w;
   add(xr,X);add(diff?yr:xr,Y);
   if(j++%stride===0||i===selectedRow)points.push([i,X,Y]);
  }
  let left,right,low,high;
  try{
   [left,right]=extent(xr);[low,high]=diff?extent(yr):[left,right]
  }catch{return '<p class="small warn">数值范围过大，请核实量纲。原始表仍可下载。</p>'}
  const X=v=>91+(v-left)*483/(right-left),Y=v=>320-(v-low)*284/(high-low);
  let body=line(91,36,91,320)+line(91,320,574,320);
  for(let i=0;i<=4;i++){
   const xi=91+i*120.75,yi=320-71*i;
   body+=line(xi,320,xi,326)+text(xi,345,fmt(left+(right-left)/4*i,2),12)+line(85,yi,91,yi)+text(78,yi+4,fmt(low+(high-low)/4*i,2),12,'end');
  }
  body+=diff?line(91,Y(0),574,Y(0),'#8a989a',1.3,'stroke-dasharray="4 3"')+line(91,Y(stat.median),574,Y(stat.median),'#b05631',1.6):
   line(91,320,574,36,'#89979b',1.5,'stroke-dasharray="6 4"');
  body+=text(333,377,diff?'两列均值':'A  ·  '+shorten(a.name,42),15)+text(18,178,diff?'差值 B − A':'B  ·  '+shorten(b.name,24),15,'middle','#263e3d','transform="rotate(-90 18 178)"');
  const count=text(92,18,'共同观测 '+stat.common+' 行',13,'start','#455d62');
  body+=count+text(574,18,diff?'橙线为差值中位数':'虚线为两列相等',13,'end',diff?'#a44a24':'#455d62');
  points.sort((u,v)=>Number(u[0]===selectedRow)-Number(v[0]===selectedRow));
  for(const [i,v,w] of points){
   const hit=i===selectedRow;
   body+='<circle data-row="'+i+'" cx="'+X(v)+'" cy="'+Y(w)+'" r="'+(hit?5.4:stat.common>250?2.5:3.8)+'" fill="'+(hit?'#c35432':'#197773')+'" opacity="'+(hit?1:.65)+'"><title>'+esc(result.ids[i]+' · 行 '+tab.positions[i]+' · '+a.name+' = '+fmt(a.values[i])+' / '+b.name+' = '+fmt(b.values[i]))+'</title></circle>'
  }
  return frame(608,392,body,diff?'技术重复的均值与差值':'技术重复的一致性散点')+
   (stride>1?'<p class="small">每 '+stride+' 行绘一个点，另标当前行。汇总使用全部共同实测行。</p>':'')
 }
 function repeatView(){
  const panel=$('viz'),sets=repeatGroups(result,model.source),cols=result.selected;
  if(!sets.length){
   panel.innerHTML='<div class="callout stack"><b>尚无可核对的技术重复</b><span>在样本设置中，为同一生物学样本的各次测量填入相同的 bio_id，并核对组别。空编号和跨组冲突的样本已跳过。</span><div><button id="repeat-edit">打开样本设置</button></div></div>';
   act('repeat-edit',design);return
  }
  const current=sets.find(t=>t.columns.includes(x)&&t.columns.includes(y)&&x!==y)||sets[0];
  if(!current.columns.includes(x)||!current.columns.includes(y)||x===y)[x,y]=current.columns;
  const a=cols[x],b=cols[y],s=repeatStats(a,b),pairs=sets.reduce((v,t)=>v+t.columns.length*(t.columns.length-1)/2,0);
  const choices=current.columns.map(idx=>[idx,cols[idx].name]);
  const statText=[['共同实测',s.common],['仅 A',s.aOnly],['仅 B',s.bOnly],['均无数值',s.neither],['Pearson r',fmt(s.r)],['差值中位数',fmt(s.median)],['绝对差中位数',fmt(s.medianAbs)]];
  const info=(model.unit?'原表单位为 '+model.unit+'。':'')+'按 B − A 计算，只使用共同实测的行，零值保留。相关性高也可能存在整体偏移。'+
   (s.common===2?'仅两行共同实测，相关系数的解释有限。':'')+(s.r===null?'共同观测不足、数值恒定或溢出时不显示相关系数。':'');
  panel.innerHTML='<div class="row axis-select"><label>生物学样本<select id="repeat-bio">'+opts(sets.map((o,i)=>[i,o.bio+' · '+(o.group||'未分组')+' · '+o.columns.length+' 列']),sets.indexOf(current))+'</select></label>'+
   '<label>测量 A<select id="repeat-a">'+opts(choices,x)+'</select></label><label>测量 B<select id="repeat-b">'+opts(choices,y)+'</select></label></div>'+
   '<div class="repeat-metrics">'+statText.map(([k,v])=>'<div><small>'+k+'</small><b>'+esc(v)+'</b></div>').join('')+'</div>'+
   '<p class="small">'+esc(info)+'</p>'+
   (a.bad+b.bad?'<p class="small warn">两列合计 '+(a.bad+b.bad)+' 个格式异常，单独列在逐行明细里。仅 A、仅 B 和均无数值按是否有实测值划分。</p>':'')+
   '<div class="row"><div class="tabs"><button id="repeat-delta" aria-pressed="'+(pairStyle==='delta')+'">均值与差值</button><button id="repeat-diagonal" aria-pressed="'+(pairStyle==='diagonal')+'">两列对照</button></div>'+
   '<button id="repeat-detail" class="sm">逐行明细</button></div>'+
   repeatChart(a,b,s)+'<div id="repeat-readout" class="callout"></div>'+
   '<div class="row"><button id="repeat-export" class="sm">当前两列明细 CSV</button><button id="repeat-summary" class="sm">全部 '+pairs+' 对汇总 CSV</button></div>'+
   '<p class="small">'+sets.length+' 个样本有同组重复。配对数仅反映列组合，不增加生物学样本数。留空、跨组冲突及未选中的列不配对。</p>';
  const changePair=()=>{repeatView();tips()};
  on('repeat-bio','change',()=>{[x,y]=sets[+$('repeat-bio').value].columns;changePair()});
  on('repeat-a','change',()=>{const n=+$('repeat-a').value;if(n===y)y=x;x=n;changePair()});
  on('repeat-b','change',()=>{const n=+$('repeat-b').value;if(n===x)x=y;y=n;changePair()});
  for(const k of ['delta','diagonal'])act('repeat-'+k,()=>{pairStyle=k;changePair()});
  const status={missing:'缺失',invalid:'格式异常',observed:'实测'};
  function focusRow(i){
   selectedRow=i;
   const [pos,id,v,w,sa,sb,,d]=repeatRow(tab,result,a,b,i);
   $('repeat-readout').textContent='表内第 '+pos+' 行 · '+id+'　A = '+(sa==='observed'?v:status[sa])+'　B = '+(sb==='observed'?w:status[sb])+'　B − A = '+fmt(d)
  }
  focusRow(selectedRow);
  panel.onclick=e=>{
   const pt=e.target.closest('[data-row]');
   if(!pt)return;
   const prev=panel.querySelector('circle[data-row="'+selectedRow+'"]');
   if(prev){prev.setAttribute('fill','#197773');prev.setAttribute('opacity',.65);prev.setAttribute('r',s.common>250?2.5:3.8)}
   pt.setAttribute('fill','#c35432');pt.setAttribute('opacity',1);pt.setAttribute('r',5.4);pt.parentNode.append(pt);
   focusRow(+pt.dataset.row);tips()
  };
  act('repeat-detail',()=>dialog('按输入表核对技术重复','<div class="stack"><div class="small">'+esc(a.bio+'　A · '+a.name+'　B · '+b.name)+'</div><div class="row"><select id="repeat-filter" aria-label="选择查看的行">'+opts([['abs','按绝对差从大到小'],['solo','仅一列有值'],['bad','格式异常'],['all','原始顺序']],'abs')+'</select><button id="repeat-prev">上一页</button><span id="repeat-page"></span><button id="repeat-next">下一页</button></div><div id="repeat-table"></div></div>',()=>{
   let pos=0,rows=[];
   function show(){
    const ix=rows.slice(pos,pos+40);
    $('repeat-table').innerHTML=table(['表内行','标识','A','B','B − A'],ix.map(i=>{
     const [n,id,u,v,xs,ys,,d]=repeatRow(tab,result,a,b,i);
     const cell=(w,z)=>z==='observed'?w:(z==='missing'?'缺失':'异常')+(w?' · '+w:'');
     return [n,id,cell(u,xs),cell(v,ys),fmt(d)]
    }),(v,i,j)=>j===0?'<button class="link" data-idx="'+ix[i]+'">'+v+'</button>':null);
    $('repeat-page').textContent=(ix.length?pos+1+'–'+(pos+ix.length):'0')+' / '+rows.length;
    $('repeat-prev').disabled=pos===0;$('repeat-next').disabled=pos+40>=rows.length;
   }
   const filter=()=>{
    const mode=$('repeat-filter').value;
    rows=[];
    for(let i=0;i<tab.rows.length;i++){
     const okA=finite(a.values[i]),okB=finite(b.values[i]);
     if(mode==='abs'?okA&&okB:mode==='solo'?okA!==okB:mode==='bad'?(!okA&&!missing(tab.rows[i][a.i]))||(!okB&&!missing(tab.rows[i][b.i])):true)rows.push(i)
    }
    if(mode==='abs')rows.sort((i,j)=>Math.abs(b.values[j]-a.values[j])-Math.abs(b.values[i]-a.values[i]));
    pos=0;show()
   };
   on('repeat-filter','change',filter);
   act('repeat-prev',()=>{pos-=40;show()});act('repeat-next',()=>{pos+=40;show()});
   act('repeat-table',e=>{const row=e.target.closest('[data-idx]');if(!row)return;selectedRow=+row.dataset.idx;close();plot()});
   if(!s.common)$('repeat-filter').value='all';filter()
  }));
  act('repeat-export',()=>csv('Repeat-rows',[[...pairHead,'bio_id','group','column_A','column_B','unit'],...tab.rows.map((_,i)=>[...repeatRow(tab,result,a,b,i),a.bio,a.group,a.name,b.name,model.unit])]));
  act('repeat-summary',()=>{
   check(pairs<=50000&&pairs*tab.rows.length<=25000000,'配对数量较大。请按样本分批选择数据列，或仅导出当前两列明细。');
   const out=[repeatHeader];
   for(const {columns} of sets)for(const [j,i] of columns.entries())for(const k of columns.slice(j+1))out.push(repeatSummary(cols[i],cols[k],model.unit));
   csv('Repeat-summary',out)
  })
 }
 function plot(){
  const all=result.selected,entries=all.map((c,i)=>[i,c.name]);
  const rows=tab.rows.length;
  if(!all.length)return;
  for(const b of $('modes').children)b.setAttribute('aria-pressed',String(b.dataset.view===view));
  $('viz').onclick=$('viz').onkeydown=null;
  if(view==='repeats'){repeatView();tips();return}
  let body='',caption='',actions='';
  if(view==='row'){
   caption='表内第 '+tab.positions[selectedRow]+' 行 · '+result.ids[selectedRow]+'。每个点代表原表的一列。';
   actions='<label class="row">行序号<input id="row-index" type="number" min="1" max="'+rows+'" value="'+(selectedRow+1)+'"> / '+rows+'</label>';
   body=density(all.slice(0,72),true)
  }else if(view==='distribution'){
   caption='箱体为四分位区间，中线为中位数，须线至最小值和最大值。每列不超过 35 个有效值时叠加原始点。';body=density(all.slice(0,72),false)
  }else if(view==='missing'){caption='右侧百分比为原始缺失占所有行的比例，非数值单列。';body=missingChart(all.slice(0,72))}
  else{
   const a=all[x],b=all[y],corr=pearson(a.values,b.values);
   caption='Pearson r = '+fmt(corr.r)+'　共同实测 '+corr.n+' / '+rows+' 行。'+(corr.r===null?'共同观测太少或一列恒定。':'未插补，按所选两列共同观测的行计算。');
   actions='<div class="row axis-select"><label>横轴<select id="x-axis">'+opts(entries,x)+'</select></label><label>纵轴<select id="y-axis">'+opts(entries,y)+'</select></label></div>';
   if(view==='corr'){
    const n=Math.min(all.length,32,Math.max(1,Math.floor(Math.sqrt(20000000/rows))));
    body=correlation(all.slice(0,n))+'<p class="small">选择格子展开散点。'+(n<all.length?'此处预览前 '+n+' 列。':'')+'</p>';
   }else{
    const row=selectedRow;
    body=pairPlot(a,b)+'<p id="focus-row" class="callout">表内第 '+tab.positions[row]+' 行 · '+esc(result.ids[row])+'　'+esc(a.name)+' = '+fmt(a.values[row])+'　'+esc(b.name)+' = '+fmt(b.values[row])+'</p>';
   }
  }
  if(all.length>72&&['row','distribution','missing'].includes(view))caption+=' 图中预览前 72 列。';
  const legend=Array.from(result.groups.keys()).map(c=>'<span><i class="dot" style="--color:'+groupColor(c)+'"></i>'+esc(c||'未分组')+'</span>').join('');
  $('viz').innerHTML=actions+'<p class="small">'+esc(caption)+'</p>'+body+(['distribution','row','corr'].includes(view)?'<div class="row legend">'+legend+'</div>':'');
  if($('row-index'))on('row-index','change',()=>{const v=+$('row-index').value;check(Number.isInteger(v)&&v>=1&&v<=rows,'行序号超出范围。');selectedRow=v-1;plot()});
  if($('x-axis'))for(const a of ['x-axis','y-axis'])on(a,'change',()=>{x=+$('x-axis').value;y=+$('y-axis').value;view='pairs';plot()});
  const hit=e=>{
   const matrix=e.target.closest('[data-left]'),pt=e.target.closest('[data-row]');
   if(matrix){x=+matrix.dataset.left;y=+matrix.dataset.right;view='pairs';plot()}
   if(pt){selectedRow=+pt.dataset.row;plot()}
  };
  $('viz').onclick=hit;$('viz').onkeydown=e=>{if(e.key==='Enter'||e.key===' '){if(e.target.closest('[data-left]')){e.preventDefault();hit(e)}}};
  tips()
 }
 function tips(){
  const c=$('chart');if(!c||!result.selected.length)return;
  $('send-tip').textContent=c.value==='scatter'?'发送 '+result.selected[x].name+' 和 '+result.selected[y].name+' 的共同实测行。可在两列散点中更换列。':
   c.value==='groups'?'按所填分组发送第 '+tab.positions[selectedRow]+' 行的实测值，已编号的技术重复先取均值。':
   '发送所选列和分组表。分组与分析设计需要另行核实。'
 }
 function sendPlot(){
  const kind=$('chart').value,cols=result.selected;
  let rows,metadata='',title='';
  check(!result.invalid,'有非数值单元，请核对后再发送。');
  if(kind==='scatter'){
   const a=cols[x],b=cols[y];check(x!==y,'请在两列散点中选择不同的列。');
   rows=[['id','x','y'],...result.ids.map((name,i)=>[name+' · row '+tab.positions[i],a.values[i],b.values[i]]).filter(z=>finite(z[1])&&finite(z[2]))];
   check(rows.length>=3,'至少需要两行共同观测。');title=shorten(a.name,36)+' vs '+shorten(b.name,36);
  }else if(kind==='groups'){
   check(cols.every(c=>c.group),'请先在样本与列设置里填写组别。');
   const source=cols.some(c=>c.bio)?aggregate(cols,tab.rows.length):cols;
   rows=[['sample','group','value'],...source.filter(c=>finite(c.values[selectedRow])).map(c=>[c.name,c.group,c.values[selectedRow]])];
   check(rows.length>=2,'当前行没有数值。');title=shorten(result.ids[selectedRow],66)+' · row '+tab.positions[selectedRow]
  }else{
   check(cols.length>=2,'至少需要两列数值。');
   check(!result.conflicts.size,'请先复核跨组的样本编号。');
   const subset=cols.some(c=>c.bio)?aggregate(cols,tab.rows.length):cols;
   check(subset.length>=2,'合并后至少需要两个独立编号。');
   const names=subset.map(c=>c.name);
   check(new Set(result.ids).size===result.ids.length,'行标识不唯一。请另选标识列或使用行号。');
   rows=[['feature_id',...names],...result.ids.map((id,i)=>[id,...subset.map(c=>c.values[i])])];
   metadata=csvText([['sample','group'],...subset.map(c=>[c.name,c.group||'Ungrouped'])],false)
  }
  transfer('plot',{kind,metadata,table:csvText(rows,false),title})
 }
 function report(){
  const [h,...r]=matrixStats(true);
  showPrint('<h2>'+esc(model.label||'数值表')+'</h2><p>'+esc($('state-line').innerText)+'</p><p>行数 '+tab.rows.length+'　观测 '+result.measured+' / '+result.total+'　原始缺失 '+result.absent+'　零值 '+result.zeros+'　非数值 '+result.invalid+'。未插补。</p><p>'+esc(model.notes)+'</p>'+(view==='repeats'&&$('repeat-bio')?'<p>'+esc(result.selected[x].bio+' · A = '+result.selected[x].name+' · B = '+result.selected[y].name+'　'+Array.from(document.querySelectorAll('.repeat-metrics>div')).map(n=>n.innerText.replace(/\n/g,' ')).join('　'))+'</p>':'')+($('viz')?.querySelector('svg')?.outerHTML||'')+table(h,r),'@page{size:A4 landscape;margin:10mm}#printout table{font-size:8pt}#printout td,#printout th{padding:1mm;white-space:normal;overflow-wrap:anywhere}#printout svg{width:100%;height:auto;max-height:112mm}')
 }
 Lab.safe(()=>begin({example,blank:()=>load(initial()),load,save:()=>model,receive:m=>{check(typeof m.table==='string','表格无效。');const loaded=prepare(m.table,m.label,m.source,m.unit);
   if(m.source==='inventory'){
    check(Array.isArray(m.design)&&m.design.length===loaded.design.length,'样品清单与列数不一致。');
    loaded.id=0;loaded.design.forEach((r,i)=>{r.enabled=i!==0});
    loaded.design=resolveDesign(csvText(m.design,false),loaded.design);
    loaded.notes='仅含一一对应的数值列，未传递 '+Number(m.excluded)+' 列。分组来自库存，未设置生物学样本编号。'
   }
   load(loaded)},summary:()=>{
  check(result?.total,'请选择有效的数值列。');return {title:model.label||'数据质量概览',context:'实测 '+result.measured+' / '+result.total+'　缺失 '+result.absent+'　零值 '+result.zeros+'　非数值 '+result.invalid+'。未插补。共 '+result.selected.length+' 列。'+(view==='repeats'&&$('repeat-bio')?'技术重复两列共同实测 '+repeatStats(result.selected[x],result.selected[y]).common+' 行。':'')+'未附原表。',change:model.notes,preview:$('viz')?.querySelector('svg')}
 }}))()
})(globalThis);
