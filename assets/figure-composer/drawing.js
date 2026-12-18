/* SPDX-License-Identifier: MIT · editable drawings, vector assembly and attribution */
(function(root,build){
  const api=build();
  if(typeof module!=='undefined'&&module.exports)module.exports=api;
  else root.ExperiDrawing=api;
})(globalThis,()=>{
  'use strict';
  const maxObjects=100;
  const NS='http://www.w3.org/2000/svg';
  const range=(v,a,b)=>Number.isFinite(v)&&v>=a&&v<=b;
  const key=o=>o.id+'|'+(o.color||'');
  const validHex=s=>typeof s==='string'&&/^#[a-f0-9]{6}$/i.test(s);
  const xy=(v,max)=>Math.min(max,Math.max(0,Math.round(v)));
  function validState(list,icons){
    return Array.isArray(list)&&list.length<=maxObjects&&list.every(o=>
      o&&['icon','text','line','arrow','panel'].includes(o.kind)&&
      (o.kind!=='icon'||icons.has(o.id))&&
      (o.kind!=='text'||(typeof o.text==='string'&&o.text.length<=80&&!/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(o.text)))&&
      (o.kind!=='panel'||range(o.height,1,520))&&
      (o.color===undefined||validHex(o.color))&&
      ['flip','bold','round','locked'].every(k=>o[k]===undefined||typeof o[k]==='boolean')&&
      range(o.x,0,900)&&range(o.y,0,520)&&range(o.size,8,o.kind==='panel'?900:500)&&range(o.rotation,-180,180));
  }
  function layout(entries){
    const n=entries.length;
    if(!n)return [];
    const cols=n===1?1:Math.min(n,Math.ceil(Math.sqrt(n*900/520)));
    const rows=Math.ceil(n/cols),dx=830/cols,dy=462/rows;
    return entries.map(([item,tone],i)=>{
      const band=Math.floor(i/cols),count=Math.min(n-band*cols,cols);
      const o={kind:'icon',id:item.id,x:Math.round(450+(i%cols-(count-1)/2)*dx),
        y:Math.round(260+(band-(rows-1)/2)*dy),size:Math.min(300,Math.floor(.84*Math.min(dx,dy))),rotation:0};
      if(validHex(tone))o.color=tone;
      return o;
    });
  }
  // Coordinates describe the centre of each layer. A boundary limits the common
  // delta, never one layer at a time, so the relative spacing survives a drag.
  function translate(list,dx,dy){
    if(!list.length)return [];
    const allowed=(axis,v,max)=>Math.max(-Math.min(...list.map(o=>o[axis])),
      Math.min(v,max-Math.max(...list.map(o=>o[axis]))));
    const tx=allowed('x',Math.round(dx),900),ty=allowed('y',Math.round(dy),520);
    return list.map(({x,y})=>({x:x+tx,y:y+ty}));
  }
  function arrange(list,axis,even=false){
    if(!['x','y'].includes(axis)||list.length<(even?3:2))return false;
    if(list.some(o=>o.locked))return false;
    const ordered=[...list].sort((a,b)=>a[axis]-b[axis]);
    const first=ordered[0][axis],last=ordered.at(-1)[axis];
    const center=Math.round(ordered.reduce((s,o)=>s+o[axis],0)/ordered.length);
    if(even&&first===last)return false;
    ordered.forEach((o,i)=>{o[axis]=even?Math.round(first+i*(last-first)/(ordered.length-1)):center});
    return true;
  }
  function used(objects,icons){
    return [...new Set(objects.filter(o=>o.kind==='icon').map(o=>o.id))].map(id=>icons.get(id));
  }
  function modified(objects){
    return new Set(objects.filter(o=>o.kind==='icon'&&(o.color||o.flip||o.rotation)).map(o=>o.id));
  }
  function credits(objects,icons,catalog){
    return globalThis.ExperiArtwork.credit(catalog,used(objects,icons),modified(objects));
  }
  function el(name,attrs,text){
    const e=document.createElementNS(NS,name);
    for(const k in attrs)e.setAttribute(k,attrs[k]);
    if(text!==undefined)e.textContent=text;
    return e;
  }
  async function assemble(state,icons,catalog,standalone=true){
    const A=globalThis.ExperiArtwork,B=globalThis.ExperiLayouts,P=globalThis.ETPlate;
    const {objects,title}=state;
    if(!validState(objects,icons)||!objects.length)throw Error('请确认画布中有可导出的对象。');
    const seen=new Set(),source=new Map(),read=new Map();
    let size=0,embedded=0;
    const attribution=credits(objects,icons,catalog);
    const svg=el('svg',{viewBox:'0 0 900 520',width:900,height:520});
    svg.append(el('title',{},title));
    if(standalone)svg.append(el('metadata',{id:'experivisualization-composition'},JSON.stringify({version:1,title,revision:catalog.revision,objects})));
    svg.append(el('desc',{},attribution));
    for(const o of objects){
      if(o.kind!=='icon'){svg.append(B.object(o));continue}
      const item=icons.get(o.id),code=key(o);
      if(!read.has(o.id))read.set(o.id,await A.load(item));
      if(!source.has(code))source.set(code,await A.artwork(item,o.color,read.get(o.id)));
      const blob=source.get(code);
      size+=blob.size;
      if(size>85000000)throw Error('这份图稿中的素材较大，请分为多张图分别导出。');
      const index=svg.childElementCount;
      let vector;
      // Trusted, plain shapes can be edited as individual paths by other SVG editors.
      // Keep more complex third-party SVGs isolated instead of dropping style rules.
      if(blob.size<5700000&&P){
        try{
          const raw=await blob.text();
          if(!/<(?:filter|style|image|foreignObject)\b/i.test(raw)&&!/\b(?:filter|mix-blend-mode|isolation)\s*[:=]/i.test(raw)){
            vector=P.safeSVG(raw,'obj'+index+'_').out;
          }
        }catch{/* The original is still exportable as its own embedded SVG. */}
      }
      if(vector){
        const group=el('g',{transform:B.transform(o),'data-artwork':o.id});
        for(const [k,v] of Object.entries({x:-o.size/2,y:-o.size/2,width:o.size,height:o.size}))vector.setAttribute(k,v);
        group.append(vector);svg.append(group);
      }else{
        embedded++;
        if(!seen.has(code)){seen.add(code);source.set(code+'|url',await A.asURL(blob))}
        svg.append(B.object(o,source.get(code+'|url')));
      }
    }
    const text=new XMLSerializer().serializeToString(svg);
    if(text.length>100000000)throw Error('图稿超出单文件限制，请拆分后导出。');
    return {text,embedded,attribution};
  }
  function handoff(data,target){
    if(data.caption.length>80000)throw Error('完整署名过长，请单独下载署名并手动导入图版。');
    const payload=JSON.stringify({time:Date.now(),from:'visualization',dest:'visualization',demo:false,data});
    if(payload.length>3200000)throw Error('超出跨页缓存容量，请下载图稿后导入图版。');
    const ticket=crypto.randomUUID?.()||Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-');
    const url=new URL('../assets/lab/index.html?space=visualization',location.href);url.hash='open='+ticket;
    target.opener=null;target.sessionStorage.setItem('et.handoff.'+ticket,payload);target.location.replace(url.href);
  }
  return {maxObjects,translate,arrange,key,validState,layout,used,modified,credits,xy,assemble,handoff};
});
