/* SPDX-License-Identifier: MIT. Coordinates are one-based in exports, zero-based within a tray. */
((g)=>{
 'use strict';
 const D=g.ETData||(typeof require!=='undefined'?require('./core.js'):null);
 const {clean,check,key,esc,clone,parse,id}=D;
 const kinds={'6 孔板':[2,3],'12 孔板':[3,4],'24 孔板':[4,6],'48 孔板':[6,8],'96 孔板':[8,12],'384 孔板':[16,24],'冻存盒 8 × 8':[8,8],'冻存盒 9 × 9':[9,9],'冻存盒 10 × 10':[10,10]};
 const letter=r=>String.fromCharCode(65+r);
 const position=(i,cols)=>letter(Math.floor(i/cols))+(i%cols+1);
 function slot(s,rows,cols){
  const m=clean(s).toUpperCase().match(/^([A-Z])0*(\d+)$/);
  check(m&&m[1].charCodeAt(0)-65<rows&&+m[2]>0&&+m[2]<=cols,'位置 '+String(s).slice(0,28)+' 无效或超出当前布局。');
  return (m[1].charCodeAt(0)-65)*cols+Number(m[2])-1
 }
 function container(name,kind='96 孔板',location=''){
  const [rows,cols]=kinds[kind];
  return {name,kind,location,slots:Array(rows*cols).fill(null)}
 }
 const norm=s=>key(s).replace(/[\s_-]/g,'');
 const getFields={name:['sample','sampleid','样品','样品编号','样本编号','样本','编号','id'],well:['well','position','位置','孔位','槽位'],group:['group','组别','分组','条件'],memo:['note','notes','备注','说明'],parent:['parent','parentid','来源编号','来源','父级','原样品'],date:['日期','date']};
 const validateCell=x=>check(x&&x.name?.trim()&&['name','group','memo','parent','date'].every(k=>typeof x[k]==='string'&&x[k].length<=(k==='memo'?600:110)),'样品需有编号，各字段不超过 110 字，备注不超过 600 字。');
 function plan(box,raw,start=0,column=false){
  const [nr,nc]=kinds[box.kind],rows=parse(raw,{grid:true}).rows.map(r=>r.map(clean)),head=rows[0];
  const col={};
  for(const [k,aliases] of Object.entries(getFields)){
   const indexes=head.map((x,i)=>aliases.includes(norm(x))?i:-1).filter(i=>i>=0);
   col[k]=indexes[0]??-1;
   if(col.name!==-1)check(indexes.length<2,'表格包含含义重复的列，请只保留一列。')
  }
  const header=col.name!==-1;
  if(header)rows.shift();
  else{check(rows.every(r=>r.length<=3),'无表头时只接受编号、组别、备注三列。');Object.assign(col,{name:0,group:1,memo:2,well:-1,parent:-1,date:-1})}
  check(rows.length>0,'没有可导入的样品编号。');
  const order=box.slots.map((_,i)=>column?(i%nr)*nc+Math.floor(i/nr):i);
  const free=order.slice(order.indexOf(start)).filter(i=>!box.slots[i]);
  const taken=new Set(),ids=new Set(box.slots.filter(Boolean).map(r=>key(r.name)));
  let repeated=0;
  const edits=rows.map((r,i)=>{
   if(header)check(r.length===head.length,'第 '+(i+2)+' 行列数与表头不一致。');
   const x=Object.fromEntries(['name','group','memo','parent','date'].map(k=>[k,r[col[k]]||'']));
   validateCell(x);
   const n=col.well>=0?slot(r[col.well],nr,nc):free.shift();
   check(n!==undefined,'从所选位置起的空位不足，没有写入任何样品。');
   check(!box.slots[n]&&!taken.has(n),position(n,nc)+' 已占用或在清单中重复。没有覆盖。');
   if(ids.has(key(x.name)))repeated++;
   ids.add(key(x.name));taken.add(n);
   return [n,x]
  });
  return {edits,repeated}
 }
 const timerValue=(t,now)=>t.running?Math.max(0,t.until-now):t.remaining;
 const readable=ms=>{let secs=Math.ceil(ms/1000);return [Math.floor(secs/3600),Math.floor(secs%3600/60),secs%60].map(n=>String(n).padStart(2,'0')).join(':')};
 function duration(s){
  const parts=clean(s).split(':');
  check(parts.length<=3&&parts.every((p,i)=>/^\d{1,6}$/.test(p)&&(!i||+p<60)),'请输入秒数、分:秒或时:分:秒。');
  const n=parts.reduce((acc,p)=>acc*60+(+p),0);check(n>=1&&n<=604800,'计时范围为 1 秒至 7 天。');return n*1000
 }
 if(typeof module!=='undefined'){module.exports={plan,container,kinds,slot,position,timerValue,readable,duration};return}
 const {$,root,notify,mark,own,on,act,dialog,close,guard,ask,opts,table,metrics,picked,asText,csv,showPrint,begin}=Lab;
 const palette=['#237969','#4368ad','#bf6c36','#9475aa','#b45367','#488394','#718539','#786245'];
 const blankTimer=(name,d)=>({name,until:0,duration:d,remaining:d,running:false});
 const fresh=()=>({boxes:[container('Box 01')],active:0,timers:[]});
 function demo(){
  const a=container('Plate A','48 孔板','实验台 · 01'),b=container('Box 02','冻存盒 9 × 9','样本室 / B 区');
  for(let i=0;i<48;i++){
   if(i>=16&&i%8>=6)continue;
   const n=i+1;
   a.slots[i]={name:'S-'+String(n).padStart(3,'0'),group:['A 组','B 组','C 组','参考'][Math.floor((i%8)/2)],parent:'',memo:'',date:''}
  }
  for(let k=0;k<6;k++)b.slots[9+k]={...a.slots[k],name:a.slots[k].name+'-B',parent:a.slots[k].name,memo:'留存副本'};
  return {boxes:[a,b],active:0,received:g.ETChecklist.demo(),timers:[blankTimer('小组讨论',1200000),blankTimer('图像导出提醒',300000)]}
 }
 let doc,tab='layout',current=0,query='',undo=[],redo=[],pinned=null,selected=null;
 const box=()=>doc.boxes[doc.active],dims=()=>kinds[box().kind],sample=()=>box().slots[current];
 const positions=()=>doc.boxes.flatMap((b,idx)=>b.slots.map((cell,k)=>cell&&{idx,k,cell,slot:position(k,kinds[b.kind][1]),box:b.name,location:b.location}).filter(Boolean));
 const heads=['容器','库位','位置','样品编号','组别','来源编号','日期','备注'];
 const dataRow=r=>[r.box,r.location,r.slot,r.cell.name,r.cell.group,r.cell.parent,r.cell.date,r.cell.memo];
 function validate(x){
  check(x&&Array.isArray(x.boxes)&&x.boxes.length>=1&&x.boxes.length<=60&&Number.isInteger(x.active)&&x.active>=0&&x.active<x.boxes.length&&Array.isArray(x.timers)&&x.timers.length<=24,'容器或计时器信息不完整。');
  g.ETChecklist.validate(x.received);
  if(x.listDraft)g.ETChecklist.validate({...x.listDraft,text:''});
  if(x.listDraft)check(typeof x.listDraft.text==='string'&&x.listDraft.text.length<=12000000,'清单草稿异常。');
  const names=new Set();
  for(const b of x.boxes){
   check(b&&typeof b.name==='string'&&clean(b.name)&&!names.has(key(b.name))&&b.name.length<=90&&typeof b.location==='string'&&b.location.length<=140&&Object.hasOwn(kinds,b.kind)&&Array.isArray(b.slots)&&b.slots.length===kinds[b.kind].reduce((n,v)=>n*v),'容器、名称或孔位数错误。');
   names.add(key(b.name));b.slots.forEach(c=>{if(c!==null)validateCell(c)})
  }
  for(const t of x.timers)check(t&&typeof t.name==='string'&&t.name.length<=90&&Number.isInteger(t.duration)&&t.duration>0&&t.duration<=604800000&&Number.isInteger(t.remaining)&&t.remaining>=0&&t.remaining<=t.duration,'计时器参数无效。')
 }
 function load(x,init=false){
  validate(x);doc=x;for(const t of doc.timers){t.running=false;t.until=0}
  undo=[];redo=[];tab=init&&['timer','check'].includes(Lab.query.get('panel'))?Lab.query.get('panel'):'layout';query='';current=0;pinned=null;selected=null;render();
 }
 function version(){return clone({boxes:doc.boxes,active:doc.active,current})}
 function snapshot(){undo.push(version());if(undo.length>20)undo.shift();redo=[]}
 function rewind(back){
  const a=back?undo:redo,b=back?redo:undo;if(!a.length)return;
  b.push(version());const step=a.pop();doc.boxes=step.boxes;doc.active=step.active;current=step.current;
  pinned=null;selected=null;mark(back?'已撤销。':'已重做。');render()
 }
 function showTab(t){tab=t;render()}
 function render(){
  root.innerHTML='<div class="stack"><div class="head"><div class="tabs" id="tool-tabs">'+[['layout','孔板与冻存盒'],['list','库存与标签'],['check','清单核对'],['timer','多组计时']].map(([v,t])=>'<button id="tab-'+v+'" aria-pressed="'+(tab===v)+'">'+t+'</button>').join('')+'</div><div class="row" id="manage"></div></div><div id="surface"></div></div>';
  for(const t of ['layout','list','check','timer'])act('tab-'+t,()=>showTab(t));
  if(tab==='timer'){timers();return}
  if(tab==='check'){g.ETChecklist.render(doc,positions());return}
  $('manage').innerHTML='<button id="undo" '+(!undo.length?'disabled':'')+'>撤销</button><button id="redo" '+(!redo.length?'disabled':'')+'>重做</button><button id="create" class="primary">＋ 新容器</button>';
  act('undo',()=>rewind(true));act('redo',()=>rewind(false));act('create',()=>editBox(true));
  if(tab==='layout')layout();else inventory()
 }
 function editBox(add){
  const b=add?container(''):box();
  dialog(add?'新建孔板或冻存盒':'编辑当前容器','<form id="box-form" class="stack"><label>容器名称<input required id="box-name" maxlength="90" placeholder="Box 03" value="'+esc(b.name)+'"></label><label>布局<select id="kind" '+(!add&&b.slots.some(Boolean)?'disabled':'')+'>'+opts(Object.keys(kinds),b.kind)+'</select></label><label>保存位置<input id="place" maxlength="140" placeholder="楼层 / 房间 / 设备 / 层架" value="'+esc(b.location)+'"></label><div class="row"><button class="primary">确定</button>'+(!add&&doc.boxes.length>1?'<button type="button" id="delete-box" class="danger">删除当前容器</button>':'')+'</div></form>',()=>{
   on('box-form','submit',e=>{
    e.preventDefault();
    const label=clean($('box-name').value);
    check(label&&!doc.boxes.some((x,i)=>(add||i!==doc.active)&&key(x.name)===key(label)),'请输入没有重复的容器名。');
    check(!add||doc.boxes.length<60,'每个项目最多 60 个容器。');
    snapshot();
    const next=container(label,$('kind').value,clean($('place').value));
    if(add){doc.boxes.push(next);doc.active=doc.boxes.length-1}
    else{if(b.kind===next.kind)next.slots=b.slots;doc.boxes[doc.active]=next}
    current=0;pinned=null;selected=null;close();mark('已更新容器。');showTab('layout')
   });
   if($('delete-box'))act('delete-box',async()=>{
    if(!await ask('将同时移除本容器里的 '+b.slots.filter(Boolean).length+' 条位置记录，可在本页撤销。','移除 '+b.name,'移除'))return;
    snapshot();doc.boxes.splice(doc.active,1);doc.active=0;current=0;pinned=null;selected=null;close();mark();render()
   })
  })
 }
 function layout(){
  const b=box(),[nr,nc]=dims(),total=b.slots.length,used=b.slots.filter(Boolean),groups=Array.from(new Set(used.map(x=>x.group))),stats=positions();
  const colors=new Map(groups.map((k,i)=>[k,palette[i%palette.length]]));
  $('surface').innerHTML='<div class="columns"><section class="panel stack"><div class="head"><div class="row"><select id="boxes" aria-label="当前容器">'+opts(doc.boxes.map((x,i)=>[i,x.name+' · '+x.kind]),doc.active)+'</select><button id="box-edit">编辑容器</button></div><div class="row"><button id="batch">导入清单</button><button id="series">连续编号</button></div></div>'+
   '<div class="head"><span class="small">'+esc(b.location||'位置未填')+'</span><span class="small">已用 '+used.length+' / '+total+'　空位 '+(total-used.length)+'　项目中共 '+stats.length+' 条位置记录</span></div>'+
   '<div id="tray" class="tray-scroll"><div id="plate" role="group" aria-label="样品位置" class="'+(b.kind.startsWith('冻')?'box ':'')+(nc>=16?'compact':'')+'" style="--nc:'+nc+'"></div></div>'+
   '<div class="row legend">'+groups.map(g=>'<span><i style="background:'+colors.get(g)+'"></i>'+esc(g||'未分组')+'　'+used.filter(x=>x.group===g).length+'</span>').join('')+'<span><i></i>空位</span></div>'+
   '<div class="head rule"><p class="small">点选位置或用方向键移动。相同编号会保留在各自的位置。</p><div class="row"><button id="print-box" class="sm">打印布局</button><button id="csv-box" class="sm">当前清单 CSV</button></div></div></section><aside class="stack" id="slot-detail"></aside></div>';
  let html='<span></span>'+Array.from({length:nc},(_,i)=>'<span>'+(i+1)+'</span>').join('');
  for(let i=0;i<total;i++){
   const x=b.slots[i],well=position(i,nc);
   if(i%nc===0)html+='<span>'+letter(Math.floor(i/nc))+'</span>';
   const text=well+' '+(x?x.name+' '+x.group:'空位');
   html+='<button aria-label="'+esc(text)+'" title="'+esc(text)+'" data-slot="'+i+'" '+(x?'class="filled" style="--group:'+colors.get(x.group)+'"':'')+'><span>'+esc(x?x.name:well)+'</span></button>'
  }
  $('plate').innerHTML=html;
  act('plate',e=>{const a=e.target.closest('[data-slot]');if(a)select(+a.dataset.slot,true)});
  on('plate','keydown',e=>{
   const off={ArrowRight:1,ArrowLeft:-1,ArrowUp:-nc,ArrowDown:nc}[e.key];
   if(off===undefined)return;
   e.preventDefault();const next=current+off;
   if(next>=0&&next<total)select(next,true)
  });
  on('boxes','change',()=>{doc.active=+$('boxes').value;current=0;render()});
  act('box-edit',()=>editBox(false));act('batch',()=>batch(false));act('series',()=>batch(true));
  act('csv-box',()=>csv(b.name+'-inventory',[heads,...stats.filter(r=>r.idx===doc.active).map(dataRow)]));
  act('print-box',()=>showPrint('<h2>'+esc(b.name)+' · '+esc(b.kind)+'</h2><p>'+esc(b.location)+'</p>'+table(['',...Array.from({length:nc},(_,i)=>i+1)],Array.from({length:nr},(_,r)=>[letter(r),...b.slots.slice(r*nc,(r+1)*nc).map(x=>x?x.name+' · '+x.group:'')])), '@page{size:A4 landscape;margin:9mm}#printout table{table-layout:fixed;font-size:'+(nc>12?'8':'10')+'pt}#printout td,#printout th{padding:2mm 1mm;border:1px solid #c4d2ca;overflow-wrap:anywhere}'));
  select(current,false)
 }
 function select(i,focus){
  current=i;const b=box(),[,nc]=dims(),well=position(i,nc),x=sample();
  for(const node of $('plate').querySelectorAll('button')){
   const yes=Number(node.dataset.slot)===i;node.setAttribute('aria-pressed',yes);node.tabIndex=yes?0:-1;
   if(yes&&focus)node.focus()
  }
  const same=positions().filter(r=>x&&key(r.cell.name)===key(x.name));
  $('slot-detail').innerHTML='<form class="panel stack dense" id="slot-form"><div class="head"><h2>'+esc(b.name)+'　'+well+'</h2><span class="pill">'+(x?'已登记':'可用')+'</span></div>'+
   (pinned?'<div class="callout">正在移动 '+esc(pinned.name)+'。在任意容器选一个空位。<div class="row"><button type="button" class="sm" id="move-here" '+(x?'disabled':'')+'>移到 '+well+'</button><button type="button" class="link" id="cancel-move">取消</button></div></div>':'')+
   '<label>样品编号<input id="sample-id" required maxlength="110" value="'+esc(x?.name)+'" placeholder="S-001"></label>'+
   '<div class="fields"><label>组别<input id="sample-group" maxlength="110" value="'+esc(x?.group)+'"></label><label>来源编号<input id="sample-parent" maxlength="110" value="'+esc(x?.parent)+'"></label></div>'+
   '<label>日期<input id="sample-date" maxlength="110" placeholder="YYYY-MM-DD" value="'+esc(x?.date)+'"></label><label>备注<textarea id="sample-memo" rows="2" maxlength="600">'+esc(x?.memo)+'</textarea></label>'+
   '<div class="row"><button type="submit" class="primary" id="write-well">保存位置</button>'+(x?'<button type="button" id="move">移动</button><button type="button" id="erase" class="danger">清空</button>':'')+'</div>'+
   (same.length>1?'<small class="warn">该编号在 '+same.length+' 个位置出现，建议核实分装关系。</small>':'')+'</form>';
  on('slot-form','submit',e=>{
   e.preventDefault();
   const data={name:clean($('sample-id').value),group:clean($('sample-group').value),parent:clean($('sample-parent').value),date:clean($('sample-date').value),memo:clean($('sample-memo').value)};
   validateCell(data);snapshot();b.slots[i]=data;pinned=null;mark(well+' 已保存。');render()
  });
  if(x){
   act('move',()=>{pinned={idx:doc.active,k:i,name:x.name};select(i,false)});
   act('erase',async()=>{if(!await ask('只移除 '+well+' 的位置记录，其他同名样品保持不变。','清空位置','移除'))return;snapshot();b.slots[i]=null;pinned=null;mark();render()})
  }
  if(pinned){
   act('cancel-move',()=>{pinned=null;select(i,false)});
   act('move-here',()=>{
    const origin=doc.boxes[pinned.idx];check(!x&&origin?.slots[pinned.k]?.name===pinned.name,'原位置已变化，请重新选择。');
    snapshot();b.slots[i]=origin.slots[pinned.k];origin.slots[pinned.k]=null;pinned=null;mark('位置已更新。');render()
   })
  }
 }
 function batch(generate){
  const b=box(),[rows,cols]=dims(),start=position(current,cols);
  dialog(generate?'生成连续编号':'导入样品清单','<div class="stack"><div class="fields"><label>起始位置<input id="start" value="'+start+'"></label><label>填入方向<select id="flow"><option value="r">按行 →</option><option value="c">按列 ↓</option></select></label></div>'+
   (generate?'<div class="fields"><label>编号前缀<input id="prefix" maxlength="75" value="S-"></label><label>起始编号<input id="series-from" inputmode="numeric" value="001"></label><label>数量<input type="number" min="1" max="'+(rows*cols)+'" value="6" id="series-n"></label><label>组别<input id="series-group" maxlength="110"></label></div>':
    '<div class="row"><button id="sample-open">本机 CSV 或 TSV</button><input type="file" accept=".txt,.tsv,.csv" id="sample-file" hidden><button id="sample-template">下载空模板</button></div>'+
    '<label>粘贴表格<textarea id="sample-list" class="mono" rows="6" placeholder="样品编号,组别,备注&#10;A01,对照,原件&#10;A02,样本,原件"></textarea></label>')+
   '<div class="callout">带「位置」表头时使用指定位置，否则从起点顺序填入空位。可含「组别、日期、来源编号、备注」。无表头按编号、组别、备注读取。同一清单只导入一个容器。</div><div id="preview"></div><div class="row"><button id="inspect">预览位置</button><button id="apply" disabled class="primary">确认写入</button></div></div>',()=>{
    let changes;
    const invalidate=()=>{changes=null;$('preview').replaceChildren();$('apply').disabled=true;$('dialog-error')?.remove()};
    $('dialog-body').oninput=invalidate;
    if(!generate){
     act('sample-open',()=>$('sample-file').click());
     act('sample-template',()=>csv('sample-list',[['样品编号','位置','组别','来源编号','日期','备注']]));
     picked('sample-file',async file=>{invalidate();$('sample-list').value=await asText(file,2)})
    }
    act('inspect',()=>{
     invalidate();
     const at=slot($('start').value,rows,cols);
     let s;
     if(generate){
      const n=Number($('series-n').value),begin=clean($('series-from').value);
      check(Number.isInteger(n)&&n>0&&n<=rows*cols&&/^\d{1,10}$/.test(begin),'检查数量和起始编号。');
      const labels=Array.from({length:n},(_,i)=>[$('prefix').value+String(Number(begin)+i).padStart(begin.length,'0'),$('series-group').value]);
      s=D.csvText([['样品编号','组别'],...labels],false)
     }else s=$('sample-list').value;
     const parsed=parse(s,{grid:true}).rows;
     const containerCol=parsed[0].findIndex(v=>['容器','container','box'].includes(norm(v)));
     if(containerCol>=0)check(new Set(parsed.slice(1).map(row=>row[containerCol])).size<=1,'检测到多个容器，请拆分后逐个导入。');
     changes=plan(b,s,at,$('flow').value==='c');
     $('preview').innerHTML='<p>将填入 '+changes.edits.length+' 条。'+(changes.repeated?'其中 '+changes.repeated+' 条编号与当前清单或容器已有编号相同，请核实。':'')+'</p>'+table(['位置','编号','组别','备注'],changes.edits.map(([k,x])=>[position(k,cols),x.name,x.group,x.memo]));
     $('apply').disabled=false
    });
    act('apply',()=>{
     check(changes?.edits?.length,'请先预览。');
     snapshot();for(const [n,x] of changes.edits)b.slots[n]=x;
     current=changes.edits[0][0];close();own('已写入 '+changes.edits.length+' 个位置，没有覆盖已有记录。');render()
    })
   });
  $('editor').addEventListener('close',()=>{$('dialog-body').oninput=null},{once:true})
 }
 function inventory(){
  const all=positions();
  const ids=new Map();
  for(const r of all)ids.set(key(r.cell.name),(ids.get(key(r.cell.name))||0)+1);
  const repeats=Array.from(ids.values()).filter(v=>v>1).length;
  $('surface').innerHTML='<section class="panel stack">'+metrics([['容器',doc.boxes.length],['位置记录',all.length],['不同编号',ids.size],['多位置编号',repeats]])+
   '<div class="head"><div class="row fit"><input type="search" id="search" class="fit" placeholder="搜索编号、来源、位置、组别或备注" aria-label="查找样品" value="'+esc(query)+'"><label class="check"><input id="dupes" type="checkbox">多位置编号</label></div>'+
   '<div class="row"><select id="size" aria-label="标签尺寸"><option value="62">62 × 32 mm</option><option value="38">38 × 24 mm</option></select><button id="stickers">打印标签</button><button id="csv-all">清单 CSV</button></div></div><div id="matched"></div><p class="small">点位置返回布局。编号核对忽略大小写，出现于多处不代表独立生物学样本。打印和导出以当前筛选结果为准。</p></section>';
  let matches;
  function update(){
   query=$('search').value;
   const words=key(query).split(/\s+/);
   matches=all.filter(r=>(!$('dupes').checked||ids.get(key(r.cell.name))>1)&&words.every(t=>key(dataRow(r).join(' ')).includes(t)));
   $('matched').innerHTML='<p class="small">匹配 '+matches.length+' 条'+(matches.length>500?'，预览前 500 条。':'')+'</p>'+
    table(heads,matches.slice(0,500).map(dataRow),(v,i,j)=>j===2?'<button class="link" data-find="'+i+'">'+esc(v)+'</button>':j===3&&ids.get(key(v))>1?'<b class="warn">'+esc(v)+'</b>':null);
   $('stickers').disabled=$('csv-all').disabled=!matches.length
  }
  on('search','input',update);on('dupes','change',update);update();
  act('matched',e=>{const pos=e.target.closest('[data-find]')?.dataset.find;if(pos==null)return;
   const r=matches[+pos];doc.active=r.idx;current=r.k;showTab('layout');$('plate').querySelector('[aria-pressed=true]').scrollIntoView({block:'center'})});
  act('csv-all',()=>csv('Inventory',[heads,...matches.map(dataRow)]));
  act('stickers',()=>{
   const w=+$('size').value,h=w===62?32:24,limit=w===62?24:13;
   check(matches.length<=1200,'请筛选至 1200 张标签以内。');
   check(matches.every(r=>r.cell.name.length<=limit*2&&r.box.length+r.slot.length<=limit&&r.cell.group.length+r.cell.date.length<=limit),'有编号、容器名或组别过长，可能被标签截断。请缩短或选用较大尺寸。');
   const html='<div class="stickers">'+matches.map(r=>'<div><strong>'+esc(r.cell.name)+'</strong><span>'+esc(r.box+' · '+r.slot)+'</span><span>'+esc([r.cell.group,r.cell.date].filter(Boolean).join('　'))+'</span></div>').join('')+'</div>';
   const css='@page{size:A4;margin:10mm}.stickers{display:flex;flex-wrap:wrap;align-content:start;color:black}.stickers div{box-sizing:border-box;width:'+w+'mm;height:'+h+'mm;break-inside:avoid;border:.15mm dashed #aaa;display:flex;flex-direction:column;justify-content:center;gap:1mm;padding:1.6mm;font:8pt/1.2 system-ui;overflow-wrap:anywhere}.stickers strong{font-size:'+(w===62?'11':'9')+'pt}.stickers span{display:block}';
   showPrint(html,css)
  })
 }
 function timers(){
  $('surface').innerHTML='<div class="columns"><div class="timer-grid" id="clocks"></div>'+
   '<aside class="panel stack"><h2>新增计时</h2><form id="clock-form" class="stack"><label>名称<input required id="clock-name" maxlength="90" placeholder="拍照提醒"></label><label>时长<input required id="clock-time" value="05:00" placeholder="时:分:秒"></label><small>可以填总秒数、分:秒或时:分:秒。</small><button class="primary">添加计时器</button></form>'+
   '<div class="row"><button id="start-all">全部开始</button><button id="hold-all">全部暂停</button></div><p class="small">时间按本机时钟计算。切回本页会重新计算剩余时间。仅在网页内显示提醒，不发送通知。保存项目会记录当时的剩余值，重新打开后保持暂停。</p></aside></div>';
  $('clocks').innerHTML=doc.timers.map((t,i)=>'<section class="panel stack clock" id="t-'+i+'"><div class="head"><h2>'+esc(t.name)+'</h2><button class="sm" data-op="delete" data-index="'+i+'">移除</button></div><output></output><progress max="'+t.duration+'"></progress><div class="head"><div class="row"><button data-op="switch" data-index="'+i+'" class="primary">开始</button><button data-op="reset" data-index="'+i+'">复位</button></div><span role="status"></span></div></section>').join('')||'<p class="panel empty">为不同事项添加独立的倒计时。</p>';
  on('clock-form','submit',e=>{
   e.preventDefault();
   check(doc.timers.length<24,'本页最多可同时管理 24 个计时器。');
   const label=clean($('clock-name').value);check(label,'请填写计时器名称。');
   doc.timers.push(blankTimer(label,duration($('clock-time').value)));mark();timers()
  });
  const run=(t,start)=>{
   const now=Date.now();t.remaining=timerValue(t,now);t.running=start&&t.remaining>0;t.until=t.running?now+t.remaining:0
  };
  act('clocks',async e=>{
   const b=e.target.closest('[data-op]');if(!b)return;
   const i=Number(b.dataset.index),t=doc.timers[i];
   if(b.dataset.op==='delete'){
    if(t.running&&!await ask('移除此计时器会停止计时。','移除计时器'))return;
    doc.timers.splice(i,1);timers()
   }else if(b.dataset.op==='reset')Object.assign(t,blankTimer(t.name,t.duration));
   else run(t,!t.running);
   mark();tick()
  });
  act('start-all',()=>{doc.timers.forEach(t=>run(t,true));mark();tick()});
  act('hold-all',()=>{doc.timers.forEach(t=>run(t,false));mark();tick()});
  tick()
 }
 function tick(){
  if(!doc)return;
  const now=Date.now();
  doc.timers.forEach((t,i)=>{
   const ms=timerValue(t,now);
   if(ms===0&&t.running){t.running=false;t.remaining=0;notify(t.name+' · 计时结束。')}
   if(tab!=='timer')return;
   const node=$('t-'+i);if(!node)return;
   const status=ms===0?'已结束':t.running?'计时中':t.duration===ms?'待开始':'已暂停';
   node.classList.toggle('done',ms===0);
   node.querySelector('progress').value=t.duration-ms;
   const b=node.querySelector('[data-op=switch]');b.disabled=ms===0;
   if(b.textContent!==(t.running?'暂停':'开始'))b.textContent=t.running?'暂停':'开始';
   const out=node.querySelector('output');if(out.textContent!==readable(ms))out.textContent=readable(ms);
   const label=node.querySelector('[role=status]');if(label.textContent!==status)label.textContent=status
  })
 }
 setInterval(tick,240);document.addEventListener('visibilitychange',tick);
 Lab.safe(async()=>{await Lab.include('reconcile.js');await begin({
  example:()=>load(demo(),true),blank:()=>load(fresh()),load,
  save:()=>{const saved=clone(doc);saved.timers=saved.timers.map(t=>({...t,remaining:Math.min(t.duration,timerValue(t,Date.now())),running:false,until:0}));validate(saved);return saved},
  summary:()=>({title:tab==='timer'?'计时清单':tab==='check'?'库存与清单核对':'样品与位置概览',context:tab==='timer'?doc.timers.map(t=>readable(t.duration)+' · 剩余 '+readable(timerValue(t,Date.now()))).join('\n')||'暂无计时':doc.boxes.length+' 个容器，共 '+positions().length+' 个位置记录，'+new Set(positions().map(r=>key(r.cell.name))).size+' 个不同编号。未附样品编号及位置。'})
 })})()
})(globalThis);
