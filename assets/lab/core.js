/* SPDX-License-Identifier: MIT. Local, dependency-free table and summary helpers. */
((root)=>{
 'use strict';
 const check=(ok,message)=>{if(!ok)throw Error(message)};
 const esc=(s)=>String(s??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
 const clone=s=>structuredClone(s);
 const key=s=>String(s??'').normalize('NFC').trim().toLowerCase();
 const finite=n=>typeof n==='number'&&Number.isFinite(n);
 const clean=s=>String(s??'').trim();
 const missing=s=>/^(?:|n\/?a|nan|null|n\.d\.|nd|未测|缺失|\.)$/i.test(clean(s));
 function number(s){
  if(finite(s))return s;
  const x=clean(s);
  if(!/^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?$/i.test(x))return null;
  const value=Number(x);return finite(value)?value:null;
 }
 function fmt(n,k=3){
  if(!finite(n))return '—';
  if(n===0)return '0';
  if(Math.abs(n)<Math.pow(.1,k)||Math.abs(n)>=1e7)return n.toExponential(Math.max(1,k-1));
  return String(Number(n.toFixed(k)));
 }
 function delim(s){
  const counts={'\t':0,',':0,';':0};
  let q=false;
  for(let i=0;i<s.length;i++){
   const c=s[i];
   if(c==='"'){if(q&&s[i+1]==='"')i++;else q=!q}
   else if(!q&&c==='\n')break;
   else if(!q&&Object.hasOwn(counts,c))counts[c]++;
  }
  return Object.keys(counts).sort((a,b)=>counts[b]-counts[a])[0];
 }
 function parse(text,opts={}){
  const s=String(text).replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n');
  check(s.length<=32*1024*1024,'单张表请控制在 32 MB 以内。');
  const d=opts.delimiter||delim(s);
  let part='',cells=[],quoted=false,ended=false,line=1,start=1,total=0;
  const rows=[],lines=[],positions=[];
  function cell(){cells.push(part);part='';ended=false;check(++total<=(opts.maxCells||1600000),'表格过大，请分成较小的表。')}
  let ordinal=0;
  function row(){
   cell();ordinal++;
   if(cells.some(x=>x.trim()!=='')){rows.push(cells);lines.push(start);positions.push(ordinal)}
   cells=[];start=line+1;
  }
  for(let i=0;i<s.length;i++){
   const c=s[i];
   if(quoted){
    if(c==='"'){if(s[i+1]==='"'){part+='"';i++}else{quoted=false;ended=true}}
    else{part+=c;if(c==='\n')line++}
   }else if(c==='\n'){row();line++}
   else if(c===d)cell();
   else if(ended)check(c===' '||c==='\t','第 '+line+' 行的引号后有多余字符。');
   else if(c==='"'&&part==='')quoted=true;
   else part+=c;
  }
  check(!quoted,'从第 '+start+' 行开始的引号未闭合。');
  if(part||cells.length||ended)row();
  check(rows.length,'没有读到表格内容。');
  if(opts.grid)return {rows,lines,positions,delimiter:d};
  const heads=rows.shift().map(clean);lines.shift();positions.shift();
  check(heads.length<=2048,'表头超过 2,048 列。');
  check(heads.every(Boolean),'有列未命名，请补齐表头。');
  check(new Set(heads).size===heads.length,'表头重复，请为每列使用唯一列名。');
  check(rows.length,'请在表头后至少放一行数据。');
  rows.forEach((r,i)=>check(r.length===heads.length,'第 '+lines[i]+' 行有 '+r.length+' 列，表头有 '+heads.length+' 列。请检查分隔符和空白单元格。'));
  return {heads,rows,lines,positions,delimiter:d};
 }
 function cellText(v,protect=true){
  let s=String(v??'');
  if(protect&&/^[\s\u0000-\u001f\ufeff]*[=+\-@＝＋－＠]/.test(s)&&number(s)===null)s="'"+s;
  return /[",\r\n\t]|^\s|\s$/.test(s)?'"'+s.replace(/"/g,'""')+'"':s;
 }
 const csvText=(rows,protect=true)=>rows.map(row=>row.map(v=>cellText(v,protect)).join(',')).join('\r\n')+'\r\n';
 function quant(sorted,t){
  if(!sorted.length)return null;
  const x=(sorted.length-1)*t,l=Math.floor(x),f=x-l;
  return sorted[l]*(1-f)+sorted[Math.min(l+1,sorted.length-1)]*f;
 }
 function stats(data){
  let n=0,mean=0,m2=0;
  const numbers=[];
  for(const x of data)if(finite(x)){
   const d=x-mean;n++;mean+=d/n;m2+=d*(x-mean);numbers.push(x)
  }
  numbers.sort((a,b)=>a-b);
  return {n,mean:n&&finite(mean)?mean:null,sd:n>1&&finite(m2)?Math.sqrt(m2/(n-1)):null,min:n?numbers[0]:null,max:n?numbers[n-1]:null,median:quant(numbers,.5),q1:quant(numbers,.25),q3:quant(numbers,.75)};
 }
 function pearson(a,b){
  let n=0,mx=0,my=0,sx=0,sy=0,sxy=0;
  for(let i=0;i<a.length;i++){
   const x=a[i],y=b[i];if(!finite(x)||!finite(y))continue;
   n++;
   const dx=x-mx,dy=y-my;mx+=dx/n;my+=dy/n;sx+=dx*(x-mx);sy+=dy*(y-my);sxy+=dx*(y-my);
  }
  const r=n>1&&sx>0&&sy>0?sxy/Math.sqrt(sx)/Math.sqrt(sy):null;
  return {n,r:finite(r)?Math.min(1,Math.max(-1,r)):null};
 }
 function id(){return crypto.randomUUID?.()||Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-')}
 async function hash(data){
  const bytes=typeof data==='string'?new TextEncoder().encode(data):data;
  check(crypto.subtle,'此功能需本机预览或 HTTPS。');
  const digest=await crypto.subtle.digest('SHA-256',bytes);
  return Array.from(new Uint8Array(digest),x=>x.toString(16).padStart(2,'0')).join('');
 }
 const api={esc,key,clone,clean,check,number,missing,finite,fmt,parse,cellText,csvText,quant,stats,pearson,id,hash};
 root.ETData=api;if(typeof module!=='undefined')module.exports=api;
})(globalThis);
