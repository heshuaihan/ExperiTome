/* SPDX-License-Identifier: MIT. Physical units are mm; type sizes are pt. */
((g)=>{
 'use strict';
 const {check}=g.ETData||(typeof require!=='undefined'?require('./core.js'):null);
 const MM_PT=25.4/72,NS='http://www.w3.org/2000/svg',XL='http://www.w3.org/1999/xlink';
 const finite=(val,min,max)=>Number.isFinite(val)&&val>=min&&val<=max;
 const digits=v=>+v.toFixed(5);
 const inMm=pt=>digits(pt*MM_PT);
 const alphabet=(i,style='upper')=>style==='numeric'?String(i+1):style==='none'?'':String.fromCharCode((style==='lower'?97:65)+i);
 const defaults=()=>({width:180,columns:2,row:66,gap:4,pad:4,style:'upper',letters:12,background:'white',dpi:300,panels:[]});
 function validate(cfg){
  check(cfg&&finite(cfg.width,55,420)&&finite(cfg.columns,1,5)&&Number.isInteger(cfg.columns)&&finite(cfg.row,18,260)&&finite(cfg.pad,0,25)&&finite(cfg.gap,0,25)&&finite(cfg.letters,6,32),'请检查图版宽度、面板数、行高、间距和字号。');
  check(['upper','lower','numeric','none'].includes(cfg.style)&&['white','transparent'].includes(cfg.background)&&[150,300,450,600].includes(cfg.dpi),'请检查编号、背景及分辨率。');
  check(Array.isArray(cfg.panels)&&cfg.panels.length<=26,'单张图版最多 26 个面板。');
  const width=(cfg.width-2*cfg.pad-cfg.gap*(cfg.columns-1))/cfg.columns;
  check(width>=14,'留给单个面板的宽度不足 14 mm，请减小列数或间距。');
  for(const p of cfg.panels){
   check(p&&['svg','png','jpeg'].includes(p.type)&&typeof p.src==='string'&&p.src.length>0&&typeof p.name==='string'&&p.name.length<=200&&typeof p.caption==='string'&&p.caption.length<=80000&&typeof p.source==='string'&&p.source.length<=1200,'面板的标题、来源或图注过长或无效。');
   check(Number.isInteger(p.span)&&finite(p.span,1,5)&&finite(p.scale,.4,1.8)&&finite(p.w,.01,200000)&&finite(p.h,.01,200000),'面板尺寸超出范围。');
  }
  return width
 }
 function layout(cfg){
  const cell=validate(cfg),{pad,row,gap,style,columns}=cfg;
  let col=0,offset=pad,high=0;
  const boxes=[],rows=[];
  function finish(){if(!col)return;rows.push({y:offset,h:high});offset+=high+gap;col=0;high=0}
  for(const [i,p] of cfg.panels.entries()){
   const span=Math.min(columns,p.span),w=span*cell+(span-1)*gap,h=row*p.scale;
   if(col+span>columns)finish();
   const x=pad+col*(cell+gap),y=offset,head=style==='none'?0:inMm(cfg.letters)*1.14;
   check(h-head>=8,'编号占用太多高度，请增大行高或缩小字号。');
   const ratio=Math.min(w/p.w,(h-head)/p.h),tw=p.w*ratio,th=p.h*ratio;
   boxes.push({x,y,w,h,head,tx:x+(w-tw)/2,ty:y+head+(h-head-th)/2,tw,th,label:alphabet(i,style),
    dpi:p.type==='svg'?null:25.4/ratio});
   high=Math.max(high,h);col+=span
  }
  finish();
  const height=rows.length?offset-gap+pad:row+2*pad;
  return {boxes,rows,height:digits(height),width:cfg.width,mm:cell,px:[cfg.width,height].map(v=>Math.round(v*cfg.dpi/25.4))}
 }
 const permitted=new Set('svg g defs path rect line polyline polygon circle ellipse text tspan textPath title desc linearGradient radialGradient stop clipPath mask marker pattern symbol use'.split(' '));
 const attrs=new Set('id x y x1 x2 y1 y2 cx cy r rx ry fr fx fy dx dy rotate d points viewBox preserveAspectRatio width height transform pathLength textLength lengthAdjust offset gradientTransform gradientUnits spreadMethod markerWidth markerHeight markerUnits orient refX refY startOffset clipPathUnits maskUnits maskContentUnits patternUnits patternContentUnits patternTransform'.split(' '));
 const css=new Set('fill fill-rule fill-opacity stroke stroke-width stroke-linecap stroke-linejoin stroke-miterlimit stroke-dasharray stroke-dashoffset stroke-opacity opacity clip-path clip-rule font-family font-size font-weight font-style font-variant letter-spacing word-spacing text-decoration text-anchor direction writing-mode dominant-baseline alignment-baseline baseline-shift marker-start marker-mid marker-end stop-color stop-opacity vector-effect paint-order color visibility display mask shape-rendering text-rendering'.split(' '));
 const allowedID=s=>/^[a-zA-Z0-9_.:-]{1,220}$/.test(s);
 const serializer=doc=>new XMLSerializer().serializeToString(doc);
 const dim=s=>{
  const m=String(s||'').match(/^([\d.]+)(px|pt|pc|mm|cm|in)?$/);if(!m)return NaN;
  return +m[1]*({px:1,pt:96/72,pc:16,mm:96/25.4,cm:96/2.54,in:96}[m[2]]||1)
 };
 function safeSVG(text,prefix=''){
  check(typeof text==='string'&&text.length<8500000,'矢量图太大，请先简化路径或改用 PNG。');
  const src=text.trim().replace(/<!DOCTYPE\s+svg\s+PUBLIC\s+"-\/\/W3C\/\/DTD SVG 1\.1\/\/EN"\s+"http:\/\/www\.w3\.org\/Graphics\/SVG\/1\.1\/DTD\/svg11\.dtd"\s*>/i,'');
  check(!/<!DOCTYPE|<!ENTITY|<\?xml-stylesheet/i.test(src),'不支持引用外部定义的矢量图。');
  const d=new DOMParser().parseFromString(src,'image/svg+xml'),node=d.documentElement;
  check(!d.querySelector('parsererror')&&node.localName==='svg'&&(!node.namespaceURI||node.namespaceURI===NS),'无法识别 SVG 源文件。');
  const v=node.getAttribute('viewBox')?.trim().split(/[ ,\t\r\n]+/).map(Number)||[0,0,dim(node.getAttribute('width')),dim(node.getAttribute('height'))];
  check(v.length===4&&v.every(Number.isFinite)&&v[2]>0&&v[3]>0,'SVG 需要有效的 viewBox 或固定宽高。');
  const ids=new Set(),refs=new Set(),style=[];
  let count=0;
  function attr(out,k,val){
   check(!/[\\;{}@<>]|\/\*|[\u0000-\u0008]/.test(val),'图形中包含不受支持的样式。');
   if(/url\s*\(/i.test(val)){
    const m=val.match(/^url\(\s*["']?#([a-zA-Z0-9_.:-]+)["']?\s*\)$/i);
    check(m&&allowedID(m[1]),'仅支持图内定义的填色或裁剪。');refs.add(m[1]);val='url(#'+prefix+m[1]+')'
   }
   out.setAttribute(k,val)
  }
  function inline(out,v){
   for(const entry of v.split(';')){
    const offset=entry.indexOf(':');if(offset<0)continue;
    const k=entry.slice(0,offset).trim().toLowerCase(),val=entry.slice(offset+1).trim().replace(/\s*!important\s*$/i,'').trim();
    if(css.has(k))attr(out,k,val);
    else check(!/url\s*\(|@import/i.test(val),'图形不能引用外部资源。')
   }
  }
  function visit(el,level=0){
   check(++count<=95000&&level<65,'矢量图节点过多或层级过深。');
   const name=el.localName;
   if(name==='metadata'||name==='namedview'||name==='title'||name==='desc')return null;
   if(name==='style'){
    const cssText=el.textContent.trim();
    if(!cssText)return null;
    const all=cssText.match(/^\*\s*{([^{}]+)}$/);
    check(all,'请将 SVG 转为行内样式后导入，或使用 PNG。');style.push(all[1]);return null
   }
   check((!el.namespaceURI||el.namespaceURI===NS)&&permitted.has(name),'图形包含不支持的元素 '+name+'。请使用静态自包含的矢量图或 PNG。');
   const out=document.createElementNS(NS,name);
   let local='';
   for(const a of el.attributes){
    const k=a.localName,t=a.value;
    check(!/^on/i.test(k),'请使用无交互脚本的静态图。');
    if(k==='href'){
     const target=t.slice(1);check(t.startsWith('#')&&allowedID(target),'请将外部链接转换成静态图形。');
     refs.add(target);out.setAttributeNS(XL,'xlink:href','#'+prefix+target)
    }else if(k==='id'){
     check(allowedID(t)&&!ids.has(t),'图形包含重复或特殊格式的图元编号。');ids.add(t);out.setAttribute('id',prefix+t)
    }else if(k==='style')local=t;
    else if(a.name==='xml:space')out.setAttributeNS('http://www.w3.org/XML/1998/namespace','xml:space',t);
    else if(!a.namespaceURI&&(attrs.has(k)||css.has(k)))attr(out,k,t)
   }
   if(local)inline(out,local);
   for(const child of el.childNodes){
    if(child.nodeType===1){const nested=visit(child,level+1);if(nested)out.append(nested)}
    else if((child.nodeType===3||child.nodeType===4)&&['text','tspan','textPath'].includes(name))out.append(document.createTextNode(child.nodeValue))
   }
   return out
  }
  const out=visit(node);
  for(const id of refs)check(ids.has(id),'SVG 中有未定义的图形引用。');
  for(const s of style)inline(out,s);
  out.setAttribute('viewBox',v.join(' '));out.setAttribute('width',v[2]);out.setAttribute('height',v[3]);out.setAttribute('preserveAspectRatio','xMidYMid meet');
  check(out.childElementCount>0,'矢量图没有可绘制的内容。');
  return {w:v[2],h:v[3],src:serializer(out),out}
 }
 function raster(src,type){
  check(['png','jpeg'].includes(type)&&typeof src==='string'&&src.startsWith('data:image/'+type+';base64,'),'位图类型无效。');
  const data=src.slice(src.indexOf(',')+1);
  check(data.length<=30000000&&/^[a-zA-Z0-9+/]+=*$/.test(data)&&data.startsWith(type==='png'?'iVBORw0KGgo':'/9j/'),'需要标准 PNG 或 JPEG 图片。');return src
 }
 const make=(tag,params)=>{const n=document.createElementNS(NS,tag);for(const [k,v] of Object.entries(params))n.setAttribute(k,typeof v==='number'?digits(v):v);return n};
 function build(cfg){
  const L=layout(cfg);
  check(L.boxes.length,'请先放入至少一个面板。');
  const root=make('svg',{width:L.width+'mm',height:L.height+'mm',viewBox:'0 0 '+L.width+' '+L.height});
  if(cfg.background==='white')root.append(make('rect',{width:L.width,height:L.height,fill:'#fff'}));
  cfg.panels.forEach((p,i)=>{
   const box=L.boxes[i],id=alphabet(i),group=make('g',{id:'panel-'+id});
   if(box.label){
    const text=make('text',{x:box.x,y:box.y+inMm(cfg.letters)*.87,'font-size':inMm(cfg.letters),'font-weight':700,'font-family':'Arial, Helvetica, sans-serif',fill:'#131817'});
    text.textContent=box.label;group.append(text)
   }
   const svg=p.type==='svg',visual=svg?safeSVG(p.src,'fig'+id+'-').out:make('image',{preserveAspectRatio:'xMidYMid meet'});
   if(!svg)visual.setAttributeNS(XL,'xlink:href',raster(p.src,p.type));
   for(const [k,v] of Object.entries({x:box.tx,y:box.ty,width:box.tw,height:box.th}))visual.setAttribute(k,digits(v));
   group.append(visual);root.append(group)
  });
  return {...L,root,src:serializer(root)}
 }
 function crc32(bytes){
  let c=-1;for(const b of bytes){c^=b;for(let j=0;j<8;j++)c=(c>>>1)^((c&1)?0xedb88320:0)}
  return (c^-1)>>>0
 }
 function pngResolution(bytes,dpi){
  const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
  check(view.getUint32(0)===0x89504e47,'无法读取此 PNG。');
  const segment=new Uint8Array(21),s=new DataView(segment.buffer);
  s.setUint32(0,9);s.setUint32(4,0x70485973);
  for(const k of [8,12])s.setUint32(k,Math.round(dpi/.0254));
  s.setUint8(16,1);s.setUint32(17,crc32(segment.subarray(4,17)));
  const parts=[bytes.subarray(0,8)];
  for(let i=8;i<bytes.length;){
   const n=view.getUint32(i),tag=view.getUint32(i+4);
   check(i+12+n<=bytes.length,'PNG 数据不完整。');
   if(tag!==0x70485973)parts.push(bytes.subarray(i,i+12+n));
   if(tag===0x49484452)parts.push(segment);
   i+=n+12
  }
  return new Blob(parts,{type:'image/png'})
 }
 const exported={alphabet,defaults,validate,layout,build,safeSVG,raster,crc32,pngResolution};
 if(typeof module!=='undefined')module.exports=exported;else g.ETPlate=exported;
})(globalThis);
