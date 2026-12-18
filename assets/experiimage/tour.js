/* SPDX-License-Identifier: MIT · synthetic teaching crops only. */
(()=>{
 'use strict';
 const P=window.ExperiImagePixels,$=id=>document.getElementById(id);
 const img=$('field'),frame=$('media'),marker=$('roi'),list=$('results');
 let selected=0,fields=[],reports=[],drag;
 const region={x:312,y:124,w:124,h:104}, clamp=(v,a,b)=>Math.min(b,Math.max(a,Math.round(v)));
 const src=i=>'field-'+(i+1)+'.png';
 const title=i=>'Field 0'+(i+1);
 async function load(i){
   const image=new Image();image.src=src(i);await image.decode();
   if(image.naturalWidth!==640||image.naturalHeight!==384)throw Error('Unexpected dimensions');
   const canvas=document.createElement('canvas');canvas.width=640;canvas.height=384;
   const ctx=canvas.getContext('2d');ctx.drawImage(image,0,0);
   return {width:640,height:384,rgba:ctx.getImageData(0,0,640,384).data};
 }
 const rows=[0,1,2].map(i=>{
   const row=document.createElement('button'),t=document.createElement('img'),name=document.createElement('span'),val=document.createElement('strong');
   t.src=src(i);t.alt='';t.width=90;t.height=54;
   row.type='button';row.className='reading';row.dataset.id=i;name.textContent=title(i);
   val.textContent='—';row.append(t,name,val);list.append(row);
   row.onclick=()=>{select(i);if(matchMedia('(max-width:780px)').matches && frame.getBoundingClientRect().top<0)frame.scrollIntoView({block:'nearest'})};
   return {row,val};
 });
 function select(i){
   selected=i;img.src=src(i);img.alt='Synthetic fluorescence image, '+title(i);$('field-title').textContent=title(i);
   rows.forEach(({row},j)=>row.setAttribute('aria-pressed',String(j===i)));update();
 }
 function update(){
   const {x,y,w,h}=region;
   Object.assign(marker.style,{left:100*x/640+'%',top:100*y/384+'%',width:100*w/640+'%',height:100*h/384+'%'});
   $('position').textContent='x '+x+' · y '+y;
   $('studio').href='index.html?demo=fields&field='+(selected+1)+'&region='+[x,y,w,h].join(',');
   if(!fields.length)return;
   reports=fields.map(image=>P.measure(image,region,'G'));
   reports.forEach((r,i)=>{rows[i].val.textContent=r.mean==null?'—':r.mean.toFixed(1)});
   const r=reports[selected];
   $('status').textContent=title(selected)+' · '+r.n.toLocaleString('en-US')+' pixels · range '+r.min+'–'+r.max;
 }
 function place(x,y){
   region.x=clamp(x,0,640-region.w);region.y=clamp(y,0,384-region.h);update();
 }
 function pointer(e){
   const b=frame.getBoundingClientRect();return {x:640*(e.clientX-b.left)/b.width,y:384*(e.clientY-b.top)/b.height};
 }
 frame.onpointerdown=e=>{
   if(!e.isPrimary||e.button!==0)return;
   const point=pointer(e);
   const move=e.target===marker||marker.contains(e.target);
   drag={id:e.pointerId,x:move?point.x-region.x:region.w/2,y:move?point.y-region.y:region.h/2};
   frame.setPointerCapture(e.pointerId);place(point.x-drag.x,point.y-drag.y);
   marker.focus({preventScroll:true});
 };
 frame.onpointermove=e=>{
   if(!drag||drag.id!==e.pointerId)return;
   const p=pointer(e);place(p.x-drag.x,p.y-drag.y)
 };
 frame.onlostpointercapture=frame.onpointerup=frame.onpointercancel=e=>{if(drag&&drag.id===e.pointerId)drag=null};
 marker.onkeydown=e=>{
   const delta=({ArrowUp:[0,-1],ArrowDown:[0,1],ArrowRight:[1,0],ArrowLeft:[-1,0]})[e.key];
   if(!delta)return;e.preventDefault();const step=e.shiftKey?10:1;place(region.x+delta[0]*step,region.y+delta[1]*step);
 };
 $('reset').onclick=()=>place(312,124);
 $('export').onclick=()=>{
   if(reports.length!==3)return;
   const table=[['source','type','channel','x','y','width','height','pixels','min','max','mean'],...reports.map((r,i)=>[src(i),'synthetic crop','green',region.x,region.y,region.w,region.h,r.n,r.min,r.max,r.mean])];
   const link=document.createElement('a');link.download='ExperiImage-demo.csv';link.href=URL.createObjectURL(new Blob([P.csv(table)],{type:'text/csv;charset=utf-8'}));
   link.click();setTimeout(()=>URL.revokeObjectURL(link.href),30000);
 };
 select(0);
 Promise.all([0,1,2].map(load)).then(f=>{fields=f;update();$('export').disabled=false}).catch(()=>{$('status').textContent='Images are unavailable. Open this demo from the website or local preview.'});
})();
