/* SPDX-License-Identifier: MIT */
Lab.safe(async()=>{
 const {$,root,esc,check,clone,fmt,finite,number,hash,act,on,dialog,close,notify,mark,own,setExample,ask,guard,picked,metrics,table,opts,csv,download,include,begin}=Lab;
 await Promise.all([include('measure.js'),include('../experiimage/pixels.js')]);
 await include('image-series.js');
 const M=window.ETMeasure,P=window.ExperiImagePixels,B=window.ETImageSeries;
 const colors=['#ffe58c','#5ce1cc','#f987ac','#8bb7ff','#fafafa','#ff9a65'];
 const fresh=()=>({file:'',digest:'',width:0,height:0,bits:0,field:0,gray:false,channel:'G',view:'RGB',low:0,high:255,gamma:1,scale:1,unit:'px',rois:[],active:0,bg:-1,labels:true});
 let s,img,mode='rect',pending=[],draft=null,drag=null,zoom=1,undo=[],redo=[],urlToken=0,version=0;
 let cache=new WeakMap();
 const clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v));
 const max=()=>2**s.bits-1;
 const active=()=>s.rois[s.active];
 const value=(r,channel=s.channel)=>{
  if(!r||!img)return null;
  let row=cache.get(r);if(!row)cache.set(r,row={});
  return row[channel]??(row[channel]=M.measure(img,r,channel))
 };
 function checkProject(x){
  check(x&&Array.isArray(x.rois)&&x.rois.length<=100&&typeof x.file==='string'&&x.file.length<=600,'项目格式或选区数量无效。');
  if(!x.digest){check(!x.rois.length&&!x.field&&!x.batch,'缺少原图指纹。');return}
  P.dimensions(x.width,x.height);B.verify(x.batch,x);
  check(typeof x.digest==='string'&&/^[a-f0-9]{64}$/.test(x.digest)&&[0,1,2,3,4].includes(x.field)&&[8,16].includes(x.bits)&&typeof x.gray==='boolean'&&(x.gray||x.bits===8),'图像类型、位深或文件指纹无效。');
  check((x.gray?['Gray']:['R','G','B']).includes(x.channel)&&(x.gray?['Gray']:['RGB','R','G','B']).includes(x.view),'通道无效。');
  check([x.low,x.high,x.gamma,x.scale].every(finite)&&x.low>=0&&x.high>x.low&&x.high<2**x.bits&&x.gamma>=.2&&x.gamma<=3&&x.scale>=1e-9&&x.scale<=1e6&&['px','nm','µm','mm','cm'].includes(x.unit)&&(x.unit!=='px'||x.scale===1),'显示或标尺参数无效。');
  check(x.rois.every(r=>M.valid(r,x.width,x.height)),'选区无效或超出图像边界。');
  check((x.bg===-1||Number.isInteger(x.bg)&&x.rois[x.bg]&&x.rois[x.bg].type!=='line')&&Number.isInteger(x.active)&&x.active>=0&&x.active<Math.max(x.rois.length,1),'选区引用无效。')
 }
 async function source(f){
  const parsed=await P.readImage({file:f,example:null});
  const digest=await hash(await f.arrayBuffer());
  return {parsed,digest}
 }
 async function bundled(i){
  if(i===4){
   const parsed=P.synthetic(0);return {parsed,digest:await hash(parsed.pixels.buffer)}
  }
  const name='field-'+i+'.png';
  const res=await fetch('../experiimage/'+name);check(res.ok,'示例图读取失败。');
  return source(new File([await res.blob()],name,{type:'image/png'}))
 }
 function apply(next,photo){
  checkProject(next);
  s=next;img=photo;cache=new WeakMap();undo=[];redo=[];zoom=1;pending=[];draft=drag=null;version++;mode='rect';render()
 }
 function initImage(src,name,field=0){
  const {parsed,digest}=src,gray=!!parsed.pixels;
  return {...fresh(),file:name,digest,field,width:parsed.width,height:parsed.height,bits:parsed.bits,gray,channel:gray?'Gray':'G',view:gray?'Gray':'RGB',high:2**parsed.bits-1}
 }
 async function load(next){
  const gen=++urlToken;
  checkProject(next);
  if(!next.digest){apply(fresh(),null);return}
  let src;
  if(next.field){
   src=await bundled(next.field);
   check(src.digest===next.digest,'合成示例的版本已变化，请重新载入。')
  }else if(next.digest===s?.digest&&img)src={parsed:img};
  if(src)check(src.parsed.width===next.width&&src.parsed.height===next.height&&next.bits===src.parsed.bits&&!!src.parsed.pixels===next.gray,'像素信息不匹配。');
  if(gen===urlToken)apply(next,src?.parsed||null)
 }
 async function example(n=2){
  const gen=++urlToken,src=await bundled(n);
  if(gen!==urlToken)return;
  const next=initImage(src,n===4?'标定图 · 16 位':'Field 0'+n+'.png',n);
  next.rois=n===4?[{type:'rect',label:'标定区域',x:0,y:0,w:2,h:2,color:colors[0]}]:[
   {type:'rect',label:'选区 01',x:312,y:124,w:124,h:104,color:colors[0]},
   {type:'ellipse',label:'选区 02',x:152,y:95,w:84,h:72,color:colors[1]},
   {type:'line',label:'线段 03',points:[[76,282],[376,214]],color:colors[2]}];
  apply(next,src.parsed)
 }
 async function read(file,reconnect){
  if(!reconnect&&!await guard())return;
  const gen=++urlToken,before=version;notify('正在读取本机图像…');
  const src=await source(file);if(gen!==urlToken||before!==version)return;
  if(reconnect){
   check(s.digest===src.digest&&s.width===src.parsed.width&&s.height===src.parsed.height&&s.bits===src.parsed.bits&&s.gray===!!src.parsed.pixels,'文件指纹或规格不同，未把选区套用到错误图像。');
   apply({...s,file:file.name},src.parsed);setExample(false);notify('原图指纹一致，已重新连接。')
  }else{
   apply(initImage(src,file.name),src.parsed);own('图像已经打开。项目文件只保留位置、文件名、参数和指纹，请另存原图。')
  }
 }
 function render(){
  root.innerHTML='<div class="stack"><div class="head"><div class="row"><button id="open-image" class="primary">打开图像</button><input id="image-file" type="file" accept=".png,.jpg,.jpeg,.tif,.tiff" hidden><button id="image-series" '+(img||s.batch?'':'hidden')+'>批量测量</button><button id="gray16">16 位标定图</button><button id="info">测量说明</button></div><span class="small" id="image-name">'+esc([s.file,img?img.width+' × '+img.height+' px · '+img.source+' · '+img.bits+' 位':''].filter(Boolean).join('　'))+'</span></div>'+
   (!img?'<section class="panel empty"><h2>'+(s.digest?'请重新连接原始图像':'查看图像并测量多个区域')+'</h2><p>'+(s.digest?'项目中有 '+s.rois.length+' 个选区。请重新选择同一文件，文件名可以不同。':'可读取 PNG、JPEG 或单页未压缩 8 / 16 位灰度 TIFF。')+'</p>'+(s.digest?'<p class="mono">'+esc(s.digest)+'</p><button id="resume-image">按指纹重新连接</button><input type="file" id="resume-file" hidden>':'<button id="choose-image">选择图像</button>')+'</section>':
    '<div class="columns image-layout"><section class="paper"><div class="head tools"><div class="row" id="tools">'+Object.entries({...M.types,move:'移动'}).map(([k,v])=>'<button class="sm" id="mode-'+k+'" data-mode="'+k+'" aria-pressed="'+(mode===k)+'">'+v+'</button>').join('')+'</div><div class="row"><button id="undo" class="sm">撤销</button><button id="redo" class="sm">重做</button><select id="zoom" aria-label="缩放">'+opts([[1,'适应窗口'],[1.5,'150%'],[2,'200%'],[4,'400%']],zoom)+'</select></div></div>'+
    '<div id="stage"><div id="raster"><canvas id="image" aria-label="图像显示层"></canvas><svg id="overlay" xmlns="http://www.w3.org/2000/svg" viewBox="0 0 '+s.width+' '+s.height+'" role="img" aria-label="测量标注层"></svg></div></div>'+
    '<div class="tools stack dense"><div class="head"><span id="hint" class="small"></span><div id="poly" class="row" hidden><button id="polygon-finish" class="sm">闭合</button><button id="polygon-back" class="sm">退一点</button><button id="polygon-cancel" class="sm">取消</button></div><output id="readout" class="mono">x · y</output></div>'+
    '<div class="row"><div class="row" id="layers">'+(s.gray?['Gray']:['RGB','R','G','B']).map(k=>'<button data-layer="'+k+'" class="sm" aria-pressed="'+(s.view===k)+'">'+({RGB:'合并',Gray:'灰度',R:'红',G:'绿',B:'蓝'})[k]+'</button>').join('')+'</div><button class="sm" id="stretch">自动显示范围</button><button class="sm" id="reset-view">恢复显示</button><label class="check"><input id="labels" type="checkbox" '+(s.labels?'checked':'')+'>标注</label></div>'+
    '<div class="image-levels">'+[['low','黑场',0,max()-1,1],['high','白场',1,max(),1],['gamma','伽马',.2,3,.05]].map(([k,t,a,b,step])=>'<label>'+t+' <output id="'+k+'-read">'+s[k]+'</output><input type="range" id="'+k+'" min="'+a+'" max="'+b+'" step="'+step+'" value="'+s[k]+'"></label>').join('')+'</div><p class="small">显示调整不改变读数。测量使用右侧指定的通道，图像副本会保留当前显示。</p></div></section>'+
    '<aside class="panel stack dense" id="inspector"></aside></div>'+
    '<section class="panel stack dense"><div class="head"><h2>所有选区</h2><div class="row"><button id="save-image">导出标注 PNG</button><button id="plate-image">放入图版 ↗</button><button id="regions-csv">全通道 CSV</button><button id="send-table">探索测量表 ↗</button></div></div><div id="rois"></div><div class="head"><p id="measure-caption" class="small"></p><button class="sm" id="copy-shapes">在另一张同尺寸图复用选区</button><input id="another" type="file" accept=".png,.jpg,.jpeg,.tif,.tiff" hidden></div></section>')+
   '</div>';
  B.mount({s,img,source,bundled,markup});
  act('open-image',()=>$('image-file').click());picked('image-file',f=>read(f,false));
  act('gray16',async()=>{if(await guard()){await example(4);setExample(true);mark('选择 2 × 2 标定区，均值应为 1500。')}});
  act('info',()=>dialog('如何读取测量值','<p>原点为左上角，坐标从 0 开始。矩形使用左闭右开的边界。椭圆和多边形按像素中心纳入，多边形按奇偶规则填充。线段按长轴每像素采一个最近邻点，两端都计入，距离取起点至终点的欧氏距离。</p><p>PNG 和 JPEG 读取浏览器解码到 8 位的颜色值。非完全不透明的像素不计入。经典单页灰度 TIFF 读取原始 8 / 16 位值，反相只用于显示。尺寸上限为 16,777,216 像素。</p><p>标准差使用本区域有效像素作为分母。面积由有效像素数乘以每像素长度的平方得到，仅适用于正方形像素。背景校正仅做均值相减，原始读数仍保留。多个区域可以重叠，不构成独立生物学重复。</p><p>项目保留坐标、显示范围与文件指纹，不含原图。标注 PNG 是处理后的显示副本，不应用于重新定量。</p>'));
  if(!img){
   if(s.digest){act('resume-image',()=>$('resume-file').click());picked('resume-file',f=>read(f,true))}
   else act('choose-image',()=>$('image-file').click());
   return
  }
  const canvas=$('image');canvas.width=s.width;canvas.height=s.height;
  $('raster').style.aspectRatio=s.width+'/'+s.height;
  $('raster').style.setProperty('--aspect',s.width/s.height);
  $('raster').style.setProperty('--zoom',zoom);
  on('zoom','change',()=>{zoom=+$('zoom').value;$('raster').style.setProperty('--zoom',zoom)});
  act('tools',e=>{const t=e.target.closest('[data-mode]');if(t)chooseMode(t.dataset.mode)});
  act('layers',e=>{const b=e.target.closest('[data-layer]');if(!b)return;s.view=b.dataset.layer;
   for(const node of $('layers').children)node.setAttribute('aria-pressed',String(node===b));drawPixels();mark()});
  let job=0;
  for(const k of ['low','high','gamma'])on(k,'input',()=>{
   s[k]=+$(k).value;s.low=Math.min(s.low,s.high-1);s.high=Math.max(s.high,s.low+1);sync();
   cancelAnimationFrame(job);job=requestAnimationFrame(()=>{if(img&&$('image'))drawPixels()});mark()
  });
  act('stretch',()=>{
   let lo=max(),hi=0;
   const values=img.pixels||img.rgba,jump=img.pixels?1:4,index=s.view==='RGB'?0:['R','G','B'].indexOf(s.view);
   for(let i=0;i<values.length;i+=jump){
    if(!img.pixels&&values[i+3]!==255)continue;
    if(s.view==='RGB'){lo=Math.min(lo,values[i],values[i+1],values[i+2]);hi=Math.max(hi,values[i],values[i+1],values[i+2])}
    else{const v=values[i+(img.pixels?0:index)];lo=Math.min(lo,v);hi=Math.max(hi,v)}
   }
   check(lo<hi,'当前显示层没有可拉伸的强度范围。');
   s.low=lo;s.high=hi;sync();drawPixels();mark()
  });
  act('reset-view',()=>{s.low=0;s.high=max();s.gamma=1;sync();drawPixels();mark()});
  on('labels','change',()=>{s.labels=$('labels').checked;overlay();mark()});
  act('undo',()=>rewind(true));act('redo',()=>rewind(false));
  act('polygon-finish',finish);act('polygon-back',()=>{pending.pop();overlay()});act('polygon-cancel',()=>{pending=[];overlay()});
  on('overlay','pointerdown',down);on('overlay','pointermove',move);on('overlay','pointerup',up);
  on('overlay','pointercancel',()=>{drag=draft=null;overlay()});
  act('plate-image',async()=>{
   const canvas=await displayCanvas();
   const src=canvas.toDataURL('image/png');check(src.length<2900000,'图像较大，请下载标注 PNG 后在图版工具导入。');
   Lab.transfer('visualization',{type:'png',src,title:'图像 · '+s.view,caption:'显示范围 '+s.low+'–'+s.high+' · γ '+s.gamma+' · '+(s.labels?s.rois.length+' 个标注':'无标注')+'。显示副本，定量以原像素为准。'})
  });
  act('save-image',exportPng);act('regions-csv',exportRows);
  act('send-table',()=>{
   const fields=['Mean','Min','Max','SD','Median','Sum'];
   const rows=fields.map(f=>[f,...s.rois.map(r=>value(r)[f.toLowerCase()]??'')]);
   Lab.transfer('analysis',{table:DCSV([['Metric',...s.rois.map((r,i)=>(i+1)+' · '+r.label)],...rows]),label:'图像选区 · '+s.channel,unit:'强度统计',source:'image'})
  });
  act('copy-shapes',()=>$('another').click());
  picked('another',async f=>{
   const start=version,src=await source(f);check(start===version,'图像已变化，请重新选取。');
   check(src.parsed.width===s.width&&src.parsed.height===s.height,'尺寸不同，没有复用或缩放选区。');
   if(!await ask('当前图像的选区将复制到新图。请核实视野和像素大小。原图读数不会合并，未保存的当前项目将被替换。','仅复用坐标','在新图测量'))return;
   const next=initImage(src,f.name);next.rois=clone(s.rois);next.active=s.active;
   if(!next.gray&&!s.gray)next.channel=s.channel;
   apply(next,src.parsed);own('已复用坐标。比例尺和背景已重置，请在新图核实。')
  });
  drawPixels();chooseMode(mode);update()
 }
 const DCSV=rows=>Lab.csvText(rows,false);
 function sync(){for(const k of ['low','high','gamma']){$(k).value=s[k];$(k+'-read').textContent=s[k]}}
 function drawPixels(){
  const c=$('image').getContext('2d'),out=c.createImageData(s.width,s.height),dst=out.data,n=max();
  const lut=new Uint8ClampedArray(n+1);
  for(let i=0;i<=n;i++){
   const t=Math.pow(clamp((i-s.low)/(s.high-s.low),0,1),1/s.gamma);
   lut[i]=255*(img.invert?1-t:t)
  }
  const one=s.view==='RGB'?-1:['R','G','B'].indexOf(s.view);
  for(let i=0,j=0;j<dst.length;i++,j+=4){
   if(img.pixels){dst[j]=dst[j+1]=dst[j+2]=lut[img.pixels[i]];dst[j+3]=255}
   else{for(let k=0;k<3;k++)dst[j+k]=one<0||k===one?lut[img.rgba[j+k]]:0;dst[j+3]=img.rgba[j+3]}
  }
  c.putImageData(out,0,0)
 }
 function chooseMode(t){
  pending=[];drag=draft=null;mode=t;
  for(const b of $('tools').children)b.setAttribute('aria-pressed',String(b.dataset.mode===mode));
  $('hint').textContent=mode==='polygon'?'逐点点击，至少三点后闭合。':mode==='move'?'拖动当前选区。点击下方表格切换选区。':'拖动绘制'+M.types[t]+'。也可以用坐标精确调整。';
  $('overlay').style.cursor=mode==='move'?'move':'crosshair';overlay()
 }
 const snap=()=>clone({rois:s.rois,active:s.active,bg:s.bg});
 function before(){undo.push(snap());if(undo.length>40)undo.shift();redo=[]}
 function rewind(back){
  const a=back?undo:redo,b=back?redo:undo;if(!a.length)return;
  b.push(snap());Object.assign(s,a.pop());pending=[];drag=draft=null;version++;mark();update()
 }
 function add(roi){
  check(s.rois.length<100,'单个项目最多 100 个选区。');
  check(M.valid(roi,s.width,s.height),'选区太小、坐标超出边界或点数过多。');
  before();s.rois.push(roi);s.active=s.rois.length-1;version++;mark();update()
 }
 function base(){
  const n=s.rois.length;return {label:(mode==='line'?'线段 ':'选区 ')+String(n+1).padStart(2,'0'),type:mode,color:colors[n%colors.length]}
 }
 function point(e){
  const b=$('overlay').getBoundingClientRect();
  return [clamp(Math.floor((e.clientX-b.left)*s.width/b.width),0,s.width-1),clamp(Math.floor((e.clientY-b.top)*s.height/b.height),0,s.height-1)]
 }
 function down(e){
  if(!e.isPrimary||e.button!==0)return;
  const p=point(e);
  if(mode==='polygon'){
   if(pending.length<500&&p.join()!==pending.at(-1)?.join())pending.push(p);
   overlay();return
  }
  if(mode==='move'&&!active()){notify('请先绘制选区。');return}
  $('overlay').setPointerCapture(e.pointerId);drag={start:p,id:e.pointerId};draft=null
 }
 function move(e){
  if(!e.isPrimary||!img)return;
  const [x,y]=point(e),idx=x+y*s.width,reading=img.pixels?img.pixels[idx]:img.rgba[idx*4+3]===255?img.rgba[idx*4+['R','G','B'].indexOf(s.channel)]:'—';
  $('readout').textContent='('+x+', '+y+') · '+s.channel+' '+reading;
  if(!drag||drag.id!==e.pointerId)return;
  const [a,b]=drag.start;
  if(mode==='move')draft=M.shift(active(),x-a,y-b,s.width,s.height);
  else if(mode==='line')draft={...base(),points:[[a,b],[x,y]]};
  else draft={...base(),x:Math.min(x,a),y:Math.min(y,b),w:Math.abs(x-a)+1,h:Math.abs(y-b)+1};
  overlay()
 }
 function up(e){
  if(!drag||e.pointerId!==drag.id)return;
  move(e);const result=draft;draft=drag=null;
  if(!result||!M.valid(result,s.width,s.height)){overlay();return}
  if(mode==='move'){before();s.rois[s.active]=result;version++;mark();update()}
  else add(result)
 }
 function finish(){
  check(pending.length>=3,'至少绘制三个点。');
  const r={...base(),points:pending};check(M.valid(r,s.width,s.height),'请绘制有面积的多边形。');pending=[];add(r)
 }
 function markup(r,i,selected,unit,labels=true){
  const [x,y,w,h]=M.bounds(r);
  const lineWidth=unit*(selected?2.2:1.6);
  let a;
  if(r.type==='rect')a='<rect x="'+x+'" y="'+y+'" width="'+w+'" height="'+h+'"';
  if(r.type==='ellipse')a='<ellipse cx="'+(x+w/2)+'" cy="'+(y+h/2)+'" rx="'+w/2+'" ry="'+h/2+'"';
  if(r.type==='line'||r.type==='polygon')a='<'+(r.type==='polygon'?'polygon':'polyline')+' points="'+r.points.map(([u,v])=>r.type==='line'?[u+.5,v+.5].join(','):u+','+v).join(' ')+'"';
  const outline=' fill="none" stroke-linejoin="round" stroke-linecap="round"';
  const text=(i+1)+' · '+r.label;
  const tag=labels?'<text x="'+Math.max(1,Math.min(x,s.width-9*unit*Math.min(18,text.length)))+'" y="'+Math.min(s.height-unit*2,Math.max(14*unit,y-5*unit))+'" font-family="Arial,Microsoft YaHei,sans-serif" font-size="'+(13*unit)+'" font-weight="600" stroke="#102020" stroke-width="'+2.8*unit+'" paint-order="stroke" fill="'+esc(r.color)+'">'+esc(text.slice(0,24))+'</text>':'';
  return a+outline+' stroke="#09272b" stroke-opacity=".86" stroke-width="'+(lineWidth+1.6*unit)+'"/>'+a+outline+' stroke="'+esc(r.color)+'" stroke-width="'+lineWidth+'"'+(selected?'':' stroke-dasharray="'+(6*unit)+' '+(3.5*unit)+'"')+'/>'+tag
 }
 function overlay(){
  const area=$('overlay');if(!area)return;
  const u=s.width/(area.clientWidth||s.width);
  let text=s.labels?s.rois.map((r,i)=>markup(i===s.active&&mode==='move'&&draft?draft:r,i,i===s.active,u)).join(''):'';
  if(draft&&mode!=='move')text+=markup(draft,s.rois.length,true,u,false);
  if(pending.length){
   text+='<polyline points="'+pending.map(p=>p.join(',')).join(' ')+'" fill="none" stroke="#ffe379" stroke-width="'+(2*u)+'"/>'+pending.map(p=>'<circle fill="#ffe379" r="'+(3*u)+'" cx="'+p[0]+'" cy="'+p[1]+'"/>').join('')
  }
  area.innerHTML=text;
  $('poly').hidden=mode!=='polygon';$('polygon-finish').disabled=pending.length<3;
  $('undo').disabled=!undo.length;$('redo').disabled=!redo.length
 }
 function coordinates(r){
  if(r.points)return '<label>顶点坐标 · x,y 每行一对<textarea id="points" class="mono" rows="'+Math.min(5,r.points.length)+'">'+esc(r.points.map(p=>p.join(',')).join('\n'))+'</textarea></label>';
  return '<div class="shape-coords">'+['x','y','w','h'].map((k,i)=>'<label>'+['X','Y','宽','高'][i]+'<input type="number" id="roi-'+k+'" required step="1" min="'+(i<2?0:1)+'" value="'+r[k]+'"></label>').join('')+'</div>'
 }
 function selectionForm(r){
  return '<form id="shape" class="stack dense"><div class="head"><h3>'+M.types[r.type]+' · '+(s.active+1)+'</h3><button class="sm danger" type="button" id="remove">删除选区</button></div><div class="row"><input aria-label="选区名称" placeholder="选区名称" required id="region-label" class="fit" maxlength="90" value="'+esc(r.label)+'"><input id="region-color" type="color" aria-label="标注颜色" value="'+esc(r.color)+'"></div>'+coordinates(r)+'<div class="row"><button id="apply" class="primary">更新选区</button><button type="button" id="clone">复制</button><button type="button" id="nudge">左移 10 px</button></div></form>'
 }
 function graph(m){
  const col={G:'#148266',R:'#bc563f',B:'#386eb0',Gray:'#415b65'}[s.channel];
  const vmax=m.length!==null?max():Math.max(1,...m.bins),w=336,h=123;
  let body='',label='强度分布 · 64 档',xmax=max();
  if(m.length!==null){
   label='沿线强度 · '+s.unit;xmax=fmt(m.length*s.scale);
   let d='',last=false;
   for(const [k,[x,,,y]] of m.profile.entries()){
    if(y==null){last=false;continue}
    d+=(last?'L':'M')+(40+x/m.length*282).toFixed(2)+' '+(94-83*y/vmax).toFixed(2)+' ';last=true
   }
   body='<path d="'+d+'" fill="none" stroke="'+col+'" stroke-width="1.55"/>'
  }else{
   body=Array.from(m.bins,(v,i)=>'<rect x="'+(40+i*4.405)+'" width="3.96" y="'+(94-v/vmax*83)+'" height="'+(v/vmax*83)+'" fill="'+col+'"/>').join('')
  }
  return '<div><div class="head"><b>'+label+'</b><button class="sm" id="series">曲线 CSV</button></div><svg viewBox="0 0 '+w+' '+h+'" role="img" aria-label="'+label+'" class="plot">'+body+'<path d="M39 9 V95H323" stroke="#304642" fill="none"/><g font-size="12" fill="#35504a"><text x="35" y="15" text-anchor="end">'+(vmax>=100000?fmt(vmax/1000,1)+'k':vmax)+'</text><text x="35" y="98" text-anchor="end">0</text><text x="40" y="112">0</text><text x="322" y="112" text-anchor="end">'+xmax+'</text></g></svg></div>'
 }
 function exportSeries(m){
  if(m.length!==null)csv('Line-profile',[['Distance (px)','Distance ('+s.unit+') calibrated','X','Y',s.channel],...m.profile.map(([d,x,y,v])=>[d,d*s.scale,x,y,v])]);
  else{const step=(max()+1)/64;csv('Histogram',[['Min inclusive','Max inclusive','Pixels', 'Channel'],...Array.from(m.bins,(n,i)=>[i*step,(i+1)*step-1,n,s.channel])])}
 }
 const shiftMean=(m,c=s.channel)=>{const background=value(s.rois[s.bg],c);return finite(m?.mean)&&finite(background?.mean)?m.mean-background.mean:null};
 const area=(r,m)=>r.type==='line'?m.length*s.scale:m.n*s.scale*s.scale;
 function update(){
  overlay();const r=active(),m=value(r);
  const choices=[[-1,'不扣除'],...s.rois.map((x,i)=>x.type==='line'?null:[i,(i+1)+' · '+x.label]).filter(Boolean)];
  $('inspector').innerHTML='<div class="head"><h2>测量</h2><label class="row">读取通道<select id="channel">'+opts(M.channels(img),s.channel)+'</select></label></div>'+
   (r?metrics([['均值',fmt(m.mean)],['中位数',fmt(m.median)],['有效像素',m.n],[(r.type==='line'?'长度':'面积'),fmt(area(r,m),2),s.unit+(r.type==='line'?'':'²')]])+
   '<small>范围 '+fmt(m.min)+' – '+fmt(m.max)+'　标准差 '+fmt(m.sd)+'　满量程 '+m.peak+' px</small>'+graph(m)+
   '<label>背景选区<select id="bg">'+opts(choices,s.bg)+'</select></label>'+(s.bg<0?'':'<p class="callout">扣背景均值　'+fmt(shiftMean(m))+'</p>')+selectionForm(r):
   '<div class="empty">在左侧图像绘制区域，或用下方按钮添加选区。<div><button id="all">选取全图</button></div></div>')+
   '<details id="scale-block"><summary>长度标定 · '+fmt(s.scale,5)+' '+s.unit+' / px</summary><form id="calibration" class="stack dense"><div class="two"><label>每像素长度<input id="scale" type="number" step="any" min="0.000000001" max="1000000" value="'+s.scale+'" required></label><label>单位<select id="unit">'+opts(['px','nm','µm','mm','cm'],s.unit)+'</select></label></div><small>仅适用于正方形像素。选 px 时恢复 1∶1。</small><button>应用标尺</button></form></details>';
  on('channel','change',()=>{s.channel=$('channel').value;mark();update()});
  on('calibration','submit',e=>{e.preventDefault();const u=$('unit').value,n=u==='px'?1:number($('scale').value);check(n>=1e-9&&n<=1e6,'每像素长度应在 10⁻⁹ 至 10⁶ 之间。');s.unit=u;s.scale=n;mark();update()});
  if(r){
   act('series',()=>exportSeries(m));on('bg','change',()=>{s.bg=+$('bg').value;mark();update()});
   on('shape','submit',e=>{
    e.preventDefault();const next={...clone(r),label:$('region-label').value.trim(),color:$('region-color').value};
    if(r.points)next.points=$('points').value.trim().split(/\r?\n/).map(x=>x.split(/[,，\s]+/).map(number));
    else for(const k of ['x','y','w','h'])next[k]=number($('roi-'+k).value);
    check(M.valid(next,s.width,s.height),'名称不能为空，坐标须为图内整数，线段需两个不同的端点。');
    before();s.rois[s.active]=next;version++;mark('选区和读数已更新。');update()
   });
   act('remove',()=>{before();s.rois.splice(s.active,1);if(s.bg===s.active)s.bg=-1;else if(s.bg>s.active)s.bg--;
    s.active=Math.max(0,Math.min(s.active,s.rois.length-1));version++;mark();update()});
   act('nudge',()=>{before();s.rois[s.active]=M.shift(r,-10,0,s.width,s.height);version++;mark();update()});
   act('clone',()=>add({...M.shift(clone(r),12,12,s.width,s.height),label:r.label.slice(0,84)+' 副本',color:colors[s.rois.length%colors.length]}))
  }else act('all',()=>add({type:'rect',label:'全图',color:colors[0],x:0,y:0,w:s.width,h:s.height}));
  const rows=s.rois.map((r,i)=>{
   const m=value(r);
   return [(i+1)+' · '+r.label,M.types[r.type],s.channel,m.n,fmt(m.mean),fmt(m.sd),fmt(m.median),fmt(shiftMean(m)),fmt(area(r,m))+' '+s.unit+(r.type==='line'?'':'²')]
  });
  $('rois').innerHTML=table(['选区','类型','通道','像素','均值','标准差','中位数','扣背景均值','面积 / 长度'],rows,(v,i,j)=>j===0?'<button class="link" data-i="'+i+'">'+esc(v)+'</button>':null);
  $('rois').querySelectorAll('tbody tr').forEach((tr,i)=>{if(i===s.active)tr.classList.add('active')});
  $('rois').onclick=e=>{const i=e.target.closest('[data-i]')?.dataset.i;if(i==null)return;s.active=Number(i);update()};
  $('measure-caption').textContent='仅统计完全不透明的像素。区域之间可能重叠。全通道 CSV 含坐标与来源指纹。';
  for(const name of ['regions-csv','send-table','copy-shapes'])$(name).disabled=!rows.length
 }
 function exportRows(){
  const rows=[['Source','SHA256','Bits','Signal','ROI','Type','Coordinates (px)','Channel','Valid pixels','Selected pixels','Min','Max','Mean','Median','SD (population)','Sum','Full scale pixels','Reference ROI','Mean minus background','Unit per pixel','Unit','Area','Length']];
  s.rois.forEach((r,i)=>{
   for(const c of M.channels(img)){
    const m=value(r,c);
    rows.push([s.file,s.digest,s.bits,img.source,(i+1)+' · '+r.label,r.type,r.points?JSON.stringify(r.points):JSON.stringify(M.bounds(r)),c,m.n,m.total,m.min,m.max,m.mean,m.median,m.sd,m.sum,m.peak,s.bg<0?'':s.bg+1,shiftMean(m,c),s.scale,s.unit,m.length===null?area(r,m):null,m.length!==null?area(r,m):null])
   }
  });csv('ExperiImage-measurements',rows)
 }
 async function displayCanvas(){
  const canvas=document.createElement('canvas');canvas.width=s.width;canvas.height=s.height;
  const ctx=canvas.getContext('2d');ctx.drawImage($('image'),0,0);
  if(s.labels&&s.rois.length){
   const markupText='<svg xmlns="http://www.w3.org/2000/svg" width="'+s.width+'" height="'+s.height+'">'+s.rois.map((r,i)=>markup(r,i,i===s.active,Math.max(.55,s.width/660))).join('')+'</svg>';
   const url=URL.createObjectURL(new Blob([markupText],{type:'image/svg+xml'}));
   try{const picture=new Image();picture.src=url;await picture.decode();ctx.drawImage(picture,0,0)}finally{URL.revokeObjectURL(url)}
  }
  return canvas
 }
 async function exportPng(){
  const canvas=await displayCanvas();
  const data=await new Promise(r=>canvas.toBlob(r,'image/png'));check(data,'图像导出失败。');
  download('ExperiImage-display.png',data)
 }
 addEventListener('keydown',e=>{if(e.key==='Escape'&&img&&pending.length){pending=[];overlay()}});
 new ResizeObserver(()=>{if(img)overlay()}).observe(root);
 await begin({example:()=>example(),blank:()=>{urlToken++;apply(fresh(),null)},load,save:()=>{checkProject(s);return s},
  summary:()=>{check(img&&active(),'请先载入图像并创建选区。');const m=value(active());return {title:'选区测量 · '+s.channel,context:img.source+' · '+s.width+' × '+s.height+' px · '+s.rois.length+' 个选区\n当前第 '+(s.active+1)+' 区 · 通道 '+s.channel+' · 有效像素 '+m.n+' · 均值 '+fmt(m.mean)+' · 中位数 '+fmt(m.median)+'\n文件指纹前 12 位 '+s.digest.slice(0,12)+'。未附原图或文件名。'+(s.batch?'\n批次 '+s.batch.rows.length+' 项 · '+s.batch.channel+' 通道 · 已确认 '+s.batch.rows.filter(r=>r.review==='已确认').length+' 项。':''),preview:$('image')}}})
 if(Lab.query.get('panel')==='series'&&img&&s.field&&!s.batch&&Lab.demo)$('image-series').click();
})();
