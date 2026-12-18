/* SPDX-License-Identifier: MIT */
Lab.safe(async()=>{
 'use strict';
 const {check,esc,fmt,$,root,act,on,dialog,close,notify,mark,own,ask,opts,table,download,csv,picked,asText,begin,include,safe}=Lab;
 await Promise.all([include('plate.js'),include('../experiimage/processor.js')]);
 const {defaults,layout,alphabet,safeSVG,raster,build,pngResolution}=ETPlate;
 const gallery={
  groups:'分组比较',scatter:'两列散点',pca:'主成分图',correlation:'相关热图',expression:'表达热图',volcano:'火山图',enrichment:'富集图',
  composition:'组成比例',interval:'区间估计',ma:'MA 图',ranking:'排序图',trend:'时间趋势',upset:'集合交集',venn:'韦恩图'
 };
 let model,selected,undo=[],redo=[],url='',sizes,preview,dragIndex=-1,revision=0,importing=false;
 const same=()=>({cfg:model,selected});
 const current=()=>model.panels[selected];
 const getFile=k=>'../'+(Object.keys(gallery).indexOf(k)<7?'experivisualization':'extra-plots')+'/gallery/'+k+'.svg';
 const px=mm=>fmt(mm,1);
 const endpoint='../../visualization/plot.html';
 function vector(src,name,caption='',source=''){
  const {src:doc,w,h}=safeSVG(src);return {type:'svg',w,h,name:name.slice(0,200),caption:caption.slice(0,80000),source:source.slice(0,1200),src:doc,span:1,scale:1}
 }
 async function bitmap(src,type,name,caption='',source=''){
  const image=new Image();image.src=raster(src,type);
  try{await image.decode()}catch{throw Error('图片无法解码，请使用标准 PNG 或 JPEG。')}
  const w=image.naturalWidth,h=image.naturalHeight;check(w*h<=68000000,'单幅图片请控制在 6,800 万像素内。');
  return {type,w,h,src,name:name.slice(0,200),caption:caption.slice(0,80000),source:source.slice(0,1200),span:1,scale:1}
 }
 async function demoPanel(k){
  check(Object.hasOwn(gallery,k),'示例未收录。');
  const resp=await fetch(getFile(k),{credentials:'omit'});check(resp.ok,'找不到此图的示例文件。');
  return vector(await resp.text(),gallery[k],'合成教学图，供排版练习。','ExperiVisualization · '+k)
 }
 function limit(cfg){
  check(cfg.panels.reduce((s,v)=>s+v.src.length,0)<=47500000,'当前图版过大，请分成两个项目或缩小位图。');
  check(new Blob([JSON.stringify(cfg)]).size<74000000,'项目超过 74 MB，请减小位图或面板数量。')
 }
 function reset(cfg){
  layout(cfg);limit(cfg);
  model=cfg;selected=0;undo=[];redo=[];render()
 }
 async function validatedPanels(cfg){
  layout(cfg);limit(cfg);
  const panels=[];
  for(const p of cfg.panels){
   const row=p.type==='svg'?vector(p.src,p.name,p.caption,p.source):await bitmap(p.src,p.type,p.name,p.caption,p.source);
   panels.push({...row,span:p.span,scale:p.scale})
  }
  return panels
 }
 async function load(cfg){
  reset({...cfg,panels:await validatedPanels(cfg)})
 }
 async function example(){
  const panels=await Promise.all(['pca','correlation','scatter','groups'].map(demoPanel));
  reset({...defaults(),panels})
 }
 function remember(){
  undo.push(same());redo=[];
  while(undo.length>55)undo.shift();
  // Avoid retaining many retired, high-resolution originals.
  let total=0;const assets=new Set();
  for(let i=undo.length-1;i>=0;i--){
   for(const p of undo[i].cfg.panels)if(!assets.has(p.src)){assets.add(p.src);total+=p.src.length}
   if(total>68000000){undo.splice(0,i+1);break}
  }
  tools()
 }
 function restore(from,to){
  if(!from.length)return;
  to.push(same());const state=from.pop();model=state.cfg;selected=state.selected;mark();render()
 }
 function apply(cfg,i=selected,msg=''){
  const L=layout(cfg);limit(cfg);remember();model=cfg;
  selected=Math.min(Math.max(0,i),Math.max(0,cfg.panels.length-1));
  mark(msg);render(L)
 }
 function patch(values){
  const panels=model.panels.slice();panels[selected]={...current(),...values};apply({...model,panels})
 }
 function updateText(field,value){
  const panels=model.panels.slice();panels[selected]={...current(),[field]:value};model={...model,panels};mark();tools();
  if(field==='name'){
   const b=$('picks').querySelector('[aria-pressed=true]');if(b)b.textContent=tag(selected);
   $('zones').children[selected].setAttribute('aria-label',tag(selected))
  }
 }
 function add(arr,demo=false,replace=false){
  const panels=model.panels.slice(),index=replace?selected:panels.length;
  if(replace)panels.splice(index,1,{...arr[0],span:current().span,scale:current().scale});
  else panels.push(...arr);
  apply({...model,panels},index);
  const msg=replace?'已替换选中面板。':'已添加 '+arr.length+' 个面板。';
  if(demo)mark(msg);else own(msg)
 }
 function move(i,j){
  if(i===j||i<0||j<0||i>=model.panels.length||j>=model.panels.length)return;
  const panels=model.panels.slice();panels.splice(j,0,panels.splice(i,1)[0]);apply({...model,panels},j,'已调整面板顺序。')
 }
 function tag(i){return alphabet(i,model.style==='none'?'numeric':model.style)+' · '+(model.panels[i].name||'未命名')}
 function srcOf(file){
  return new Promise((resolve,reject)=>{
   const reader=new FileReader();
   reader.onload=()=>resolve(reader.result);
   reader.onerror=()=>reject(Error('读取图片失败。'));reader.readAsDataURL(file)
  })
 }
 async function importImages(files,replace=false){
  check(!importing,'请等上一批图片读完。');check(files.length&&files.length+(replace?model.panels.length-1:model.panels.length)<=26,'最多 26 个面板。');
  check(files.reduce((s,f)=>s+f.size,0)<=48000000,'一次请导入不超过 48 MB 的文件。');
  importing=true;
  const before=revision,existing=model,items=[];
  try{
   for(const f of files){
    try{
     check(f.size<=22000000,'单张文件上限 22 MB。');
     const name=f.name.replace(/\.[^.]*$/,'');
     if(/\.svg$/i.test(f.name)||f.type==='image/svg+xml')items.push(vector(await asText(f,8.5),name,'',f.name));
     else{
      const type=/\.png$/i.test(f.name)||f.type==='image/png'?'png':'jpeg';
      const src=await srcOf(f.type==='image/'+type?f:f.slice(0,f.size,'image/'+type));
      items.push(await bitmap(src,type,name,'',f.name))
     }
    }catch(e){throw Error(f.name+'　'+e.message)}
   }
   check(before===revision&&existing===model,'导入过程中图版已变更，请重新选择文件。');
   add(items,false,replace)
  }finally{importing=false}
 }
 function chooseExample(){
  dialog('从图型库添加','<div class="stack"><p class="small">示例均使用合成数据。自己的数据可以在<a href="'+endpoint+'" target="_blank" rel="noopener">统计图绘图室 ↗</a>中制作，再下载 SVG 加入此版。</p><div id="gallery">'+
    Object.entries(gallery).map(([k,name])=>'<button data-chart="'+k+'"><img src="'+getFile(k)+'" alt="">'+esc(name)+'</button>').join('')+'</div></div>',()=>{
     act('gallery',async e=>{
      const b=e.target.closest('[data-chart]');if(!b||b.disabled)return;
      const host=$('gallery');b.disabled=true;
      try{const p=await demoPanel(b.dataset.chart);if(host===$('gallery')&&$('editor').open){add([p],true);close()}}finally{b.disabled=false}
     })
    })
 }
 function render(L=layout(model)){
  sizes=L;revision++;
  root.innerHTML='<div class="stack"><div class="panel head plate-head"><div class="row"><button id="add-files" class="primary">添加图片</button><input type="file" hidden multiple accept=".svg,.png,.jpg,.jpeg" id="files"><button id="combine">合并图版</button><input type="file" id="more-projects" hidden multiple accept=".json"><button id="templates">图型库</button><button id="preset">版式预设</button><button id="undo" title="撤销上一步">撤销</button><button id="redo">重做</button></div>'+
   '<div class="row"><button id="svg">矢量 SVG</button><button id="png">PNG</button><button id="pdf">打印 / PDF</button><button id="legend">图注</button><button id="deliver" class="primary">检查与打包</button></div></div>'+
   '<div class="plate-grid"><div class="stack dense"><div id="desk" class="stack dense"><div class="head"><b id="dimensions"></b><span id="pixel-size"></span></div><div id="board"><div id="zones"></div></div>'+
    '<div id="picks" class="row"></div></div><p class="small">点击面板编辑，拖动面板或用顺序按钮重排。支持自包含 SVG、PNG 和 JPEG，可多选。项目含图片与图注，导出图版保留图内可见文字。</p></div>'+
   '<aside class="stack"><div class="panel stack dense" id="options"></div><div class="panel stack dense" id="properties"></div></aside></div></div>';
  act('add-files',()=>$('files').click());picked('files',files=>importImages(files));
  act('deliver',deliver);act('combine',()=>$('more-projects').click());picked('more-projects',combine);
  act('templates',chooseExample);act('preset',choosePreset);
  act('undo',()=>restore(undo,redo));act('redo',()=>restore(redo,undo));
  act('svg',()=>{const output=build(model);download('ExperiVisualization-plate.svg',output.src,'image/svg+xml;charset=utf-8');notify('SVG 中的原始位图仍为位图。图注与来源可另外导出。')});
  act('png',png);act('pdf',print);act('legend',legend);
  const desk=$('desk');
  on(desk,'dragover',e=>{e.preventDefault();desk.classList.add('dropping')});
  on(desk,'dragleave',e=>{if(!desk.contains(e.relatedTarget))desk.classList.remove('dropping')});
  on(desk,'drop',async e=>{e.preventDefault();desk.classList.remove('dropping');
   const files=Array.from(e.dataTransfer.files);
   if(files.length)await importImages(files);
   else{const dest=e.target.closest('[data-panel]');if(dest&&dragIndex>=0)move(dragIndex,+dest.dataset.panel)}
   dragIndex=-1
  });
  tools();options();board();properties()
 }
 function tools(){
  $('undo').disabled=!undo.length;$('redo').disabled=!redo.length;
  for(const k of ['svg','png','pdf','legend','deliver'])$(k).disabled=!model.panels.length
 }
 function options(){
  const numeric=(k,label,min,max,step=1)=>'<label>'+label+'<input id="set-'+k+'" type="number" min="'+min+'" max="'+max+'" step="'+step+'" value="'+model[k]+'"></label>';
  const select=(k,label,items)=>'<label>'+label+'<select id="set-'+k+'">'+opts(items,model[k])+'</select></label>';
  $('options').innerHTML='<div class="head"><h2>版面</h2><span class="small">尺寸用 mm，字号用 pt</span></div>'+
   '<div class="three">'+numeric('width','总宽',55,420,.5)+select('columns','列数',[1,2,3,4,5])+numeric('row','行高',18,260,.5)+
   numeric('gap','间距',0,25,.5)+numeric('pad','外边距',0,25,.5)+select('background','底色',[['white','白色'],['transparent','透明']])+
   select('style','编号',[['upper','A B C'],['lower','a b c'],['numeric','1 2 3'],['none','无']])+numeric('letters','编号字号',6,32,.5)+select('dpi','PNG · dpi',[150,300,450,600])+
   '</div><p class="small" id="warnings"></p>';
  for(const k of ['width','columns','row','gap','pad','background','style','letters','dpi']){
   on('set-'+k,'change',e=>{
    const el=e.target,v=['background','style'].includes(k)?el.value:Number(el.value);
    try{check(el.value!=='','请填写数值。');apply({...model,[k]:v})}catch(e){el.value=model[k];throw e}
   })
  }
  const low=sizes.boxes.flatMap((b,i)=>b.dpi!==null&&b.dpi<model.dpi-.5?[alphabet(i,model.style==='none'?'numeric':model.style)+' · '+Math.round(b.dpi)+' ppi']:[]);
  $('warnings').textContent=low.length?'位图原始像素低于输出密度　'+low.join('，')+'。提高导出分辨率无法增加原图细节。':model.background==='transparent'?'图版本身透明，源文件中的底色保留。':'按原始比例完整放入。图注单独导出。'
 }
 function choosePreset(){
  const list=[['单栏图',88,1,62,3,2],['双栏图',180,2,66,4,4],['三列组合',180,3,50,3,3],['宽幅展示',280,2,78,5,6],['单页纵排',210,2,83,6,10]];
  dialog('选择版式','<p class="small">应用后保留图形、图注和顺序，重置单图跨列与行高。高度随内容自动变化。</p><div class="stack dense" id="presets">'+list.map(([name,w,c,h],i)=>
   '<button data-type="'+i+'"><span>'+name+'</span><span class="small">宽 '+w+' mm　'+c+' 列　每行 '+h+' mm</span></button>').join('')+'</div>',()=>{
    act('presets',e=>{
     const b=e.target.closest('[data-type]');if(!b)return;
     const [,width,columns,row,gap,pad]=list[+b.dataset.type];
     apply({...model,width,columns,row,gap,pad,panels:model.panels.map(p=>({...p,span:1,scale:1}))});close()
    })
   })
 }
 function select(i){
  selected=i;
  for(const el of root.querySelectorAll('[data-panel]'))el.ariaPressed=String(+el.dataset.panel===selected);
  properties()
 }
 function board(){
  const sheet=$('board'),zones=$('zones');
  if(url)URL.revokeObjectURL(url);url='';
  $('dimensions').textContent=px(sizes.width)+' × '+px(sizes.height)+' mm';
  $('pixel-size').textContent=sizes.px.join(' × ')+' px · '+model.dpi+' dpi';
  if(!model.panels.length){
   sheet.classList.add('blank');zones.innerHTML='<button id="begin-files">选择或拖入图片<br><small>SVG · PNG · JPEG</small></button>';
   act('begin-files',()=>$('files').click());return
  }
  const output=build(model);
  url=URL.createObjectURL(new Blob([output.src],{type:'image/svg+xml'}));
  preview=new Image();preview.alt='论文图版预览';preview.src=url;preview.draggable=false;
  sheet.prepend(preview);sheet.style.aspectRatio=sizes.width+' / '+sizes.height;
  sheet.classList.toggle('transparent',model.background==='transparent');
  const rel=(n,d)=>n/d*100+'%';
  zones.innerHTML=sizes.boxes.map((b,i)=>'<button draggable="true" data-panel="'+i+'" aria-pressed="'+(i===selected)+'" aria-label="'+esc(tag(i))+'" style="left:'+rel(b.x,sizes.width)+';top:'+rel(b.y,sizes.height)+';width:'+rel(b.w,sizes.width)+';height:'+rel(b.h,sizes.height)+'"></button>').join('');
  $('picks').innerHTML=model.panels.map((p,i)=>'<button class="sm" data-panel="'+i+'" aria-pressed="'+(selected===i)+'">'+esc(tag(i))+'</button>').join('');
  const choose=e=>{const b=e.target.closest('[data-panel]');if(b)select(+b.dataset.panel)};
  act(zones,choose);act('picks',choose);
  on(zones,'dragstart',e=>{const b=e.target.closest('[data-panel]');if(!b)return;dragIndex=+b.dataset.panel;e.dataTransfer.effectAllowed='move';e.dataTransfer.setData('text/plain','panel-'+dragIndex)});
  on(zones,'dragend',()=>{dragIndex=-1;$('desk')?.classList.remove('dropping')})
 }
 function properties(){
  const p=current(),box=sizes.boxes[selected],dest=$('properties');
  if(!p){dest.innerHTML='<h2>面板</h2><p class="small">添加一张图后，可以在这里修改编号顺序、跨列范围和图注。</p>';return}
  dest.innerHTML='<div class="head"><h2>面板 '+(box.label||selected+1)+'</h2><div class="row"><button class="sm" id="earlier" '+(!selected?'disabled':'')+'>前移</button><button class="sm" id="later" '+(selected===model.panels.length-1?'disabled':'')+'>后移</button></div></div>'+
   '<p class="small">'+p.type.toUpperCase()+'　实际图形 '+px(box.tw)+' × '+px(box.th)+' mm　'+(p.type==='svg'?'矢量图形':p.w+' × '+p.h+' px · '+Math.round(box.dpi)+' ppi')+'</p>'+
   '<div class="two"><label>占用列数<select id="span">'+opts(Array.from({length:model.columns},(_,i)=>i+1),Math.min(model.columns,p.span))+'</select></label><label>相对行高<select id="scale">'+opts([.5,.75,1,1.25,1.5,1.75].map(n=>[n,Math.round(n*100)+'%']),p.scale)+'</select></label></div>'+
   '<label>图注标题<input id="name" maxlength="200" value="'+esc(p.name)+'"></label><label>图注<textarea id="caption" rows="3" maxlength="80000">'+esc(p.caption)+'</textarea></label>'+
   '<label>来源或文件名<input id="source" maxlength="1200" value="'+esc(p.source)+'"></label>'+
   '<div class="row"><button id="replace">换图</button><button id="copy">复制</button><button id="remove" class="danger">移除</button></div><input hidden type="file" id="replacement" accept=".svg,.png,.jpg,.jpeg">';
  act('earlier',()=>move(selected,selected-1));act('later',()=>move(selected,selected+1));
  for(const f of ['span','scale'])on(f,'change',e=>{try{patch({[f]:+e.target.value})}catch(err){e.target.value=current()[f];throw err}});
  for(const f of ['name','caption','source']){
   let first=true;
   on(f,'focus',()=>{first=true});
   on(f,'input',e=>{if(first){remember();first=false}updateText(f,e.target.value)})
  }
  act('replace',()=>$('replacement').click());picked('replacement',f=>importImages([f],true));
  act('copy',()=>{const panels=model.panels.slice();panels.splice(selected+1,0,{...current()});apply({...model,panels},selected+1)});
  act('remove',()=>{apply({...model,panels:model.panels.filter((v,i)=>i!==selected)},selected,'已移除面板，可撤销。')})
 }
 function captionText(){
  return model.panels.map((p,i)=>[(sizes.boxes[i].label||String(i+1))+'. '+p.name,p.caption].filter(Boolean).join('\n')).join('\n\n')
 }
 function manifest(){
  return [['position','panel','title','caption','source','format','x_mm','y_mm','width_mm','height_mm','native_ppi'],...model.panels.map((p,i)=>{
   const b=sizes.boxes[i];return [i+1,b.label,p.name,p.caption,p.source,p.type,...[b.tx,b.ty,b.tw,b.th,b.dpi].map(v=>v===null?'':Number(v.toFixed(3)))]
  })]
 }
 const labelFor=i=>String(i+1).padStart(2,'0')+'-'+(sizes.boxes[i].label||'panel');
 function panelFile(p){
  if(p.type==='svg')return p.src;
  const body=atob(p.src.slice(p.src.indexOf(',')+1)),bytes=new Uint8Array(body.length);
  for(let i=0;i<body.length;i++)bytes[i]=body.charCodeAt(i);
  return bytes
 }
 function deliver(){
  const visual=build(model);
  const details=model.panels.map((p,i)=>{
   const b=sizes.boxes[i],alerts=[];
   if(!p.caption.trim())alerts.push('缺图注');
   if(!p.source.trim())alerts.push('缺来源');
   if(b.dpi!=null&&b.dpi<model.dpi-.5)alerts.push('像素不足');
   if(!p.name.trim())alerts.push('缺标题');
   if(model.panels.findIndex(v=>v.src===p.src)!==i)alerts.push('重复图形');
   return [b.label||i+1,p.name,p.type.toUpperCase(),px(b.tw)+' × '+px(b.th),b.dpi==null?'矢量':Math.round(b.dpi),alerts.join(' · ')||'已填写']
  });
  const headers=['面板','标题','格式','尺寸 / mm','原图 ppi','提示'];
  dialog('打包前检查','<div class="stack"><div class="head"><span>'+model.panels.length+' 个面板 · '+px(sizes.width)+' × '+px(sizes.height)+' mm · 目标 '+model.dpi+' dpi</span><button id="check-panel-csv">检查表 CSV</button></div>'+
   table(headers,details,(v,i,j)=>j===0?'<button class="link" data-preflight="'+i+'">'+v+' ↗</button>':j===5&&v!=='已填写'?'<span class="warn">'+esc(v)+'</span>':null)+
   '<p class="small">点击面板编号返回编辑。位图按排版后的物理尺寸核查像素密度。图形相同仅提示检查，图注与来源需要作者核实。</p>'+
   '<h3>图版交付包</h3><p>ZIP 默认包含总图 SVG、各面板的独立图件、图注 TXT 和校验值。独立图件保留导入后的矢量或位图格式。</p>'+
   '<label class="check"><input type="checkbox" id="pack-manifest">另附面板清单，含来源与文件名</label>'+
   '<label class="check"><input type="checkbox" id="pack-project">另附可编辑图版项目，含图件、图注与全部来源</label>'+
   '<p class="small">分享前请核对图内文字、图注、署名与许可。PNG 和 JPEG 可能带有原始元数据。交付包不含原始测量表，无法从图片重新计算统计结果。</p>'+
   '<div class="row"><button class="primary" id="package">下载 ZIP</button><button id="single">仅下载当前面板</button></div></div>');
  $('dialog-body').querySelectorAll('[data-preflight]').forEach(b=>act(b,()=>{close();select(+b.dataset.preflight);$('name').focus()}));
  act('check-panel-csv',()=>csv('ExperiVisualization-check',[headers,...details]));
  act('single',()=>{const p=current();download(labelFor(selected)+'.'+p.type,panelFile(p),p.type==='svg'?'image/svg+xml':'image/'+p.type)});
  act('package',async()=>{
   const btn=$('package');btn.disabled=true;btn.textContent='正在整理图件…';
   try{
    const files={'Figure.svg':visual.src,'Legend.txt':'\uFEFF'+captionText()+'\n'};
    model.panels.forEach((p,i)=>files['panels/'+labelFor(i)+'.'+p.type]=panelFile(p));
    if($('pack-manifest').checked)files['Sources.csv']='\uFEFF'+Lab.csvText(manifest());
    if($('pack-project').checked)files['Figure.project.json']=JSON.stringify({format:'ExperiTome-project-1',space:'visualization',time:new Date().toISOString(),demo:Lab.demo,data:model});
    const hashes=[];
    for(const [path,contents] of Object.entries(files)){
     if(!btn.isConnected||!$('editor').open)return;
     hashes.push(await Lab.hash(contents)+'  '+path)
    }
    if(!btn.isConnected||!$('editor').open)return;
    files['SHA256SUMS.txt']=hashes.join('\n')+'\n';
    download('ExperiVisualization-Figure.zip',ExperiBatch.zipStore(files));
    notify('已请求下载图件包，请核对文件。');close()
   }finally{btn.disabled=false;btn.textContent='下载 ZIP'}
  })
 }
 async function combine(files){
  check(!importing,'请先完成当前导入。');
  check(files.length<=26&&files.reduce((a,b)=>a+b.size,0)<=80*1048576,'单次导入项目请控制在 80 MB 内。');
  const target=model,panels=[];importing=true;
  let teaching=Lab.demo;
  try{
   for(const file of files){
    const raw=JSON.parse(await asText(file,80));
    check(raw?.format==='ExperiTome-project-1'&&raw.space==='visualization'&&raw.data?.panels?.length,'请选择图版排版工作区保存的非空项目 JSON。');
    check(target.panels.length+panels.length+raw.data.panels.length<=26,'合并后超过 26 张图，请分别排版。');
    teaching=teaching&&raw.demo===true;
    panels.push(...await validatedPanels(raw.data))
   }
   check(model===target,'图版已经改变，请重新选择。');
   if(!await ask('把 '+files.length+' 个项目内的 '+panels.length+' 个面板追加到当前图版。保留本版纸面设置与现有面板，带入各图的图注与来源。','合并图版','追加面板'))return;
   if(model===target)add(panels,teaching)
  }finally{importing=false}
 }

 function legend(){
  const text=captionText();
  dialog('图注与来源','<div class="stack"><p class="small">图注文本只含编号、标题和图注。面板清单另含文件名、来源、尺寸和分辨率，请确认后再分享。</p><textarea readonly aria-label="图注内容" rows="12">'+esc(text)+'</textarea><div class="row"><button class="primary" id="save-caption">图注 TXT</button><button id="manifest">面板清单 CSV</button></div></div>',()=>{
   act('save-caption',()=>download('ExperiVisualization-legend.txt',text+'\n'));
   act('manifest',()=>csv('ExperiVisualization-manifest',manifest()))

  })
 }
 async function png(){
  const {px:[w,h],root:svg}=build(model),dpi=model.dpi;
  check(w<=16000&&h<=16000&&w*h<=65000000,'PNG 超过像素上限。请降低 dpi、缩小版面或导出矢量图。');
  svg.setAttribute('width',w);svg.setAttribute('height',h);
  const src=URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(svg)],{type:'image/svg+xml'}));
  const button=$('png');button.disabled=true;
  try{
   const img=new Image();img.src=src;await img.decode();
   const canvas=document.createElement('canvas');canvas.width=w;canvas.height=h;
   const ctx=canvas.getContext('2d');check(ctx,'浏览器无法分配图像，请减小尺寸。');ctx.drawImage(img,0,0,w,h);
   const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));check(blob,'无法生成位图，请降低分辨率。');
   download('ExperiVisualization-plate-'+dpi+'dpi.png',pngResolution(new Uint8Array(await blob.arrayBuffer()),dpi));
   notify('已生成 '+w+' × '+h+' 像素的 PNG，写入 '+dpi+' dpi。')
  }finally{button.disabled=false;URL.revokeObjectURL(src)}
 }
 function print(){
  const output=build(model);check(output.height<=1200,'纸张过长，请减小图版或导出 SVG。');
  const host=$('printout'),rules=document.createElement('style');
  rules.media='print';rules.textContent='@page{size:'+output.width+'mm '+output.height+'mm;margin:0}html,body,main,#printout{margin:0!important;padding:0!important;min-width:0!important;max-width:none!important;width:100%!important;line-height:0!important}#printout svg{display:block}#printout>svg{width:100%!important;height:100vh!important;max-height:'+output.height+'mm}';
  host.replaceChildren(rules,output.root);
  document.body.classList.add('printing');
  window.addEventListener('afterprint',()=>{document.body.classList.remove('printing');host.replaceChildren()},{once:true});window.print()
 }
 document.addEventListener('keydown',safe(e=>{
  if(e.defaultPrevented||!model||e.target.closest('input,select,textarea,dialog')||!(e.ctrlKey||e.metaKey)||e.key.toLowerCase()!=='z')return;
  e.preventDefault();if(e.shiftKey)restore(redo,undo);else restore(undo,redo)
 }));
 window.addEventListener('pagehide',e=>{if(!e.persisted&&url)URL.revokeObjectURL(url)});
 await begin({example,blank:()=>reset(defaults()),load,save:()=>{limit(model);return model},receive:async(m,from)=>{
  check(['image','visualization','atlas','pathway'].includes(from)&&(['image','visualization'].includes(from)||m.type==='svg')&&typeof m.title==='string'&&typeof m.caption==='string','图版来源无效。');
  const p=m.type==='svg'?vector(m.text,m.title,m.caption,({atlas:'ExperiAtlas',pathway:'ExperiPathway'}[from]||'ExperiVisualization')+' · '+m.kind):await bitmap(m.src,m.type,m.title,m.caption,from==='visualization'?'ExperiVisualization · 科研插图':'ExperiImage');
  reset({...defaults(),columns:1,width:90,row:72,panels:[p]})
 },summary:()=>{
  check(current(),'请先载入图片。');return {title:'论文图版 · '+model.panels.length+' 个面板',context:'宽 '+px(sizes.width)+' mm，高 '+px(sizes.height)+' mm，'+model.columns+' 列，输出 '+model.dpi+' dpi。未附面板原图与文件名。',change:'图注与来源单独保存在图版项目。'}
 }})
})()
