/* SPDX-License-Identifier: MIT. Pixel coordinates use the upper-left origin.
   Regions test each pixel centre. Line profiles sample nearest pixel centres. */
((scope)=>{
 'use strict';
 const types={rect:'矩形',ellipse:'椭圆',polygon:'多边形',line:'线段'};
 const channels=img=>img.pixels?['Gray']:['R','G','B'];
 const bounds=roi=>{
  if(roi.type==='rect'||roi.type==='ellipse')return [roi.x,roi.y,roi.w,roi.h];
  const xs=roi.points.map(p=>p[0]),ys=roi.points.map(p=>p[1]);
  const x=Math.min(...xs),y=Math.min(...ys),extra=roi.type==='line'?1:0;
  return [x,y,Math.max(...xs)-x+extra,Math.max(...ys)-y+extra]
 };
 const integer=n=>Number.isSafeInteger(n);
 function valid(r,w,h){
  if(!r||!Object.hasOwn(types,r.type)||typeof r.label!=='string'||!r.label.trim()||r.label.length>90||!/^#[0-9a-f]{6}$/i.test(r.color))return false;
  if(r.type==='polygon'||r.type==='line'){
   if(!Array.isArray(r.points)||!(r.type==='line'?r.points.length===2:r.points.length>=3&&r.points.length<=500)||!r.points.every(p=>Array.isArray(p)&&p.length===2&&p.every(integer)))return false;
   if(r.type==='line'&&(r.points[0].join()===r.points[1].join()||Math.max(...bounds(r).slice(2))>75000))return false;
   if(r.type==='polygon'){
    const [start,...tail]=r.points,edge=tail.find(p=>p[0]!==start[0]||p[1]!==start[1]);
    if(!edge||!tail.some(p=>(edge[0]-start[0])*(p[1]-start[1])!==(edge[1]-start[1])*(p[0]-start[0])))return false
   }
  }
  const [x,y,a,b]=bounds(r);
  return [x,y,a,b].every(integer)&&x>=0&&y>=0&&a>0&&b>0&&x+a<=w&&y+b<=h
 }
 function shift(r,dx,dy,w,h){
  const [x,y,a,b]=bounds(r);
  dx=Math.round(Math.max(-x,Math.min(w-x-a,dx)));dy=Math.round(Math.max(-y,Math.min(h-y-b,dy)));
  return r.type==='line'||r.type==='polygon'?{...r,points:r.points.map(([u,v])=>[u+dx,v+dy])}:{...r,x:x+dx,y:y+dy}
 }
 function walk(r,visit){
  const [x,y,w,h]=bounds(r);
  if(r.type==='line'){
   const [[x0,y0],[x1,y1]]=r.points,dx=x1-x0,dy=y1-y0,d=Math.max(Math.abs(dx),Math.abs(dy));
   for(let j=0;j<=d;j++)visit(Math.round(x0+dx*j/d),Math.round(y0+dy*j/d),Math.hypot(dx,dy)*j/d);
   return
  }
  for(let row=y;row<y+h;row++){
   if(r.type==='polygon'){
    const cross=[];const yy=row+.5;
    for(let i=0;i<r.points.length;i++){
     const [a,b]=r.points[i],[c,d]=r.points[(i+1)%r.points.length];
     if((b>yy)!==(d>yy))cross.push(a+(yy-b)*(c-a)/(d-b))
    }
    cross.sort((a,b)=>a-b);
    for(let i=0;i+1<cross.length;i+=2){
     const stop=Math.ceil(cross[i+1]-.5);
     for(let col=Math.ceil(cross[i]-.5);col<stop;col++)visit(col,row)
    }
   }else if(r.type==='ellipse'){
    const half=w/2*Math.sqrt(Math.max(0,1-(2*(row-y+.5)/h-1)**2));
    const left=x+w/2-half,right=x+w/2+half;
    for(let col=Math.max(x,Math.ceil(left-.5-1e-9));col<=Math.min(x+w-1,Math.floor(right-.5+1e-9));col++)visit(col,row)
   }else for(let col=x;col<x+w;col++)visit(col,row)
  }
 }
 function measure(img,r,channel){
  if(!valid(r,img.width,img.height))throw Error('请将有效选区完整放在图内。');
  const slot=channels(img).indexOf(channel);if(slot<0)throw Error('通道无效。');
  let n=0,sum=0,lo=Infinity,hi=-Infinity,peak=0,total=0;
  const max=2**img.bits-1,counts=new Uint32Array(max+1),profile=[];
  walk(r,(x,y,d)=>{
   total++;
   const i=y*img.width+x;
   if(!img.pixels&&img.rgba[i*4+3]!==255){if(d!==undefined)profile.push([d,x,y,null]);return}
   const v=img.pixels?img.pixels[i]:img.rgba[4*i+slot];
   n++;sum+=v;lo=Math.min(lo,v);hi=Math.max(hi,v);
   if(v===max)peak++;counts[v]++;
   if(d!==undefined)profile.push([d,x,y,v])
  });
  const mean=n?sum/n:null;
  let ss=0,cnt=0,m1=null,m2=null;
  const bins=new Uint32Array(64);
  for(let i=0;i<counts.length;i++){
   const c=counts[i];if(!c)continue;
   cnt+=c;ss+=c*(i-mean)**2;
   if(cnt>=Math.floor((n+1)/2)&&m1===null)m1=i;
   if(cnt>n/2&&m2===null)m2=i;
   bins[Math.floor(64*i/(max+1))]+=c;
  }
  return {n,total,mean,sd:n?Math.sqrt(ss/n):null,min:n?lo:null,max:n?hi:null,sum:n?sum:null,median:n?(m1+m2)/2:null,peak,profile,bins,length:profile.at(-1)?.[0]??null}
 }
 const api={types,bounds,channels,valid,shift,walk,measure};
 scope.ETMeasure=api;if(typeof module!=='undefined')module.exports=api;
})(globalThis);
