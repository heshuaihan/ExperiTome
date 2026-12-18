/* SPDX-License-Identifier: MIT */
(() => {
  'use strict';
  const color = ['#257869','#ce7541','#47729d','#985a82','#a28b27','#588493','#8b745d','#746fa5','#7d9647','#a45b50'];
  const ink = '#233436', muted = '#4d6163', accent = color[0];
  const dash = ['', '8 4', '2 4', '12 4 2 4'];
  const fonts = 'Arial, Noto Sans CJK SC, Microsoft YaHei, sans-serif';
  const clean = v => String(v ?? '').trim();
  const esc = v => String(v).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&apos;');
  const approximateWidth = (s,size) => Array.from(String(s)).reduce((n,c)=>n+(/[\u0020-\u007e]/.test(c) ? .62 : 1),0)*size;
  const highestWidth = (names,size) => Math.ceil(Math.max(0,...names.map(s=>approximateWidth(s,size))));
  const xy = v => Number(v.toFixed(3));
  function field(row,key,i) {
    if (!row || typeof row!=='object' || !Object.hasOwn(row,key)) throw Error('第 '+(i+2)+' 行缺少列 '+key+'。');
    return clean(row[key]);
  }
  function label(row,key,i) {
    const value=field(row,key,i);
    if (!value) throw Error('第 '+(i+2)+' 行的 '+key+' 为空。');
    return safeText(value,key,key==='id'?2000:80);
  }
  function safeText(value,key,max){
    if (/[\u0000-\u001f\u007f\ud800-\udfff]/u.test(value)) throw Error(key+' 含不适合作图的控制字符。');
    if (Array.from(value).length>max) throw Error(key+' 超过 '+max+' 个字符，请缩短标签后重绘。');
    return value;
  }
  function numeric(raw,name) {
    if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/.test(raw) || !Number.isFinite(Number(raw))) throw Error(name+' 需要有限数值。');
    return Number(raw);
  }
  function number(row,key,i) { return numeric(field(row,key,i),'第 '+(i+2)+' 行的 '+key); }
  function limit(n,max,unit) {
    if (n>max) throw Error('当前有 '+n+' '+unit+'，单图上限为 '+max+'。请选取子集或拆图后重绘。');
  }
  function fmt(n) {
    if (!n) return '0';
    const a=Math.abs(n);
    if (a>=1e7 || a<.001) return n.toExponential(4).replace(/\.?0+e/,'e').replace('e+','e');
    return Number(n.toPrecision(7)).toString();
  }
  function txt(x,y,value,anchor='start',size=14,fill=ink,weight=400) {
    return '<text x="'+xy(x)+'" y="'+xy(y)+'" text-anchor="'+anchor+'" font-size="'+size+'" fill="'+fill+'" font-weight="'+weight+'">'+esc(value)+'</text>';
  }
  function line(x1,y1,x2,y2,stroke=ink,w=1,pattern='') {
    return '<line x1="'+xy(x1)+'" y1="'+xy(y1)+'" x2="'+xy(x2)+'" y2="'+xy(y2)+'" stroke="'+stroke+'" stroke-width="'+w+'"'+(pattern?' stroke-dasharray="'+pattern+'"':'')+'/>';
  }
  function dot(x,y,r,fill,tip='') {
    return '<circle cx="'+xy(x)+'" cy="'+xy(y)+'" r="'+r+'" fill="'+fill+'">'+(tip?'<title>'+esc(tip)+'</title>':'')+'</circle>';
  }
  function rect(x,y,w,h,fill,tip='') {
    return '<rect x="'+xy(x)+'" y="'+xy(y)+'" width="'+xy(w)+'" height="'+xy(h)+'" fill="'+fill+'">'+(tip?'<title>'+esc(tip)+'</title>':'')+'</rect>';
  }
  function finish(title,width,height,parts,note) {
    const svg='<svg xmlns="http://www.w3.org/2000/svg" role="img" aria-label="'+esc(title)+'" viewBox="0 0 '+width+' '+height+'" width="'+width+'" height="'+height+'" font-family="'+fonts+'">'+
      '<title>'+esc(title)+'</title><desc>'+esc(note)+'</desc>'+rect(0,0,width,height,'#fff')+txt(width/2,35,title,'middle',21,ink,650)+parts.join('')+'</svg>';
    return {svg,note};
  }
  function minimumWidth(title) { return Math.max(760,Math.ceil(approximateWidth(title,21))+70); }
  function scale(min,max,start,end) {
    if (min===max) {
      const delta=Math.max(Math.abs(min)*.1, min===0?1:Number.MIN_VALUE);
      const lower=min-delta, upper=max+delta;
      if (Number.isFinite(lower)) min=lower;
      if (Number.isFinite(upper)) max=upper;
    }
    let range = max-min;
    let ticks=[];
    if (Number.isFinite(range) && range>0) {
      const decade=10**Math.floor(Math.log10(range/4));
      const step=[1,2,2.5,5,10].map(f=>f*decade).find(v=>v>=range/4);
      const first=Math.floor(min/step), last=Math.ceil(max/step);
      if (Number.isSafeInteger(first) && Number.isSafeInteger(last) && last-first<=8 &&
          Number.isFinite(first*step) && Number.isFinite(last*step) && Number.isFinite(last*step-first*step)) {
        for (let i=first;i<=last;i++) ticks.push(i*step);
        min=ticks[0];max=ticks.at(-1);range=max-min;
      }
    }
    const denom = Math.max(Math.abs(min),Math.abs(max)) || 1;
    const project = Number.isFinite(range)
      ? v => start+(v-min)/range*(end-start)
      : v => start+(v/denom-min/denom)/(max/denom-min/denom)*(end-start);
    if (!ticks.length) {
      for (let i=0;i<=4;i++) {
        const value=i===0?min:i===4?max:min*(1-i/4)+max*(i/4);
        if (!ticks.length || value>ticks.at(-1)) ticks.push(value);
      }
    }
    const labels=ticks.map(fmt);
    return {project,ticks,labels:new Set(labels).size===ticks.length ? labels : ticks.map(String)};
  }
  function horizontalAxis(parts,axis,left,right,y,caption) {
    parts.push(line(left,y,right,y));
    axis.ticks.forEach((v,i)=>{
      const x=axis.project(v);parts.push(line(x,y,x,y+5),txt(x,y+22,axis.labels[i],'middle',12,muted));
    });
    parts.push(txt((left+right)/2,y+49,caption,'middle',14));
  }

  function upset(rows,title) {
    const sets=new Map(), membership=new Map();
    let duplicate=0;
    rows.forEach((r,i)=>{
      const set=label(r,'set',i), id=label(r,'id',i);
      if (!sets.has(set)) { sets.set(set,sets.size); limit(sets.size,12,'个集合'); }
      const bit=1<<sets.get(set), previous=membership.get(id)||0;
      if (previous&bit) duplicate++;
      membership.set(id,previous|bit);
    });
    const counts=new Map();
    for (const mask of membership.values()) counts.set(mask,(counts.get(mask)||0)+1);
    limit(counts.size,40,'个非空互斥交集');
    const ordered=[...counts].sort((a,b)=>b[1]-a[1] || a[0]-b[0]);
    const names=[...sets.keys()], left=Math.max(90,highestWidth(names,14)+32);
    const width=Math.max(minimumWidth(title),left+32+ordered.length*42);
    const step=Math.min(100,(width-left-24)/ordered.length);
    const chartRight=left+step*ordered.length, top=92, base=232, matrixTop=264;
    const height=matrixTop+names.length*26+32, parts=[];
    parts.push(txt(left,66,'互斥交集中的唯一 ID 数','start',14,muted));
    parts.push(line(left,base,chartRight,base));
    names.forEach((name,i)=>parts.push(txt(left-14,matrixTop+i*26+5,name,'end')));
    for (let j=0;j<ordered.length;j++) {
      const [mask,count]=ordered[j], mid=left+step*(j+.5), bar=step*.55;
      const h=count/ordered[0][1]*(base-top);
      const selected=names.map((_,i)=>i).filter(i=>(mask&(1<<i))!==0);
      const tip=selected.map(i=>names[i]).join(' ∩ ')+' = '+count;
      parts.push(rect(mid-bar/2,base-h,bar,h,accent,tip),txt(mid,base-h-7,count,'middle',13));
      parts.push(line(mid,matrixTop+selected[0]*26,mid,matrixTop+selected.at(-1)*26,ink,2));
      names.forEach((_,i)=>parts.push(dot(mid,matrixTop+i*26,mask&(1<<i)?5.8:3.8,mask&(1<<i)?ink:'#dae1e0',tip)));
    }
    return finish(title,width,height,parts,names.length+' 个集合，共 '+membership.size+' 个唯一 ID、'+ordered.length+' 个非空互斥交集。同一集合内重复的 '+duplicate+' 行已去重；每个 ID 只计入一列。');
  }
  function trend(rows,title) {
    const series=new Map(), times=new Set();
    const values=[];
    let missing=0;
    rows.forEach((r,i)=>{
      const name=label(r,'series',i), time=number(r,'time',i), cell=field(r,'value',i);
      if (!series.has(name)) { series.set(name,new Map()); limit(series.size,10,'个系列'); }
      const points=series.get(name);
      if (points.has(time)) throw Error('第 '+(i+2)+' 行与此前的 '+name+'、时间 '+time+' 重复。每个系列每个时间只接受一行。');
      const v=/^(?:|NA|N\/A|NaN|null|\.)$/i.test(cell)?null:numeric(cell,'第 '+(i+2)+' 行的 value');
      points.set(time,v);times.add(time);
      if (v===null) missing++; else values.push(v);
    });
    limit(times.size,100,'个时间点');limit(values.length,600,'个有值的点');
    if (!values.length) throw Error('所有 value 均缺失，至少需要一个数值才能绘图。');
    const sorted=[...times].sort((a,b)=>a-b), names=[...series.keys()];
    const bottom=356, top=82, y=scale(Math.min(...values),Math.max(...values),bottom,top);
    const left=Math.max(85,highestWidth(y.labels,12)+26), legendW=highestWidth(names,14)+76;
    const xLabels=scale(sorted[0],sorted.at(-1),0,1).labels;
    const width=Math.max(minimumWidth(title),left+legendW+Math.max(440,highestWidth(xLabels,12)*5+60)+50);
    const right=width-legendW-28, x=scale(sorted[0],sorted.at(-1),left,right);
    const parts=[txt(left,61,'数值','start',14,muted),line(left,top,left,bottom)];
    y.ticks.forEach((v,i)=>{ const pos=y.project(v);parts.push(line(left-5,pos,left,pos),txt(left-10,pos+4,y.labels[i],'end',12,muted)); });
    const observedLabels=sorted.map(String);
    const spaced=sorted.every((t,i)=>!i || x.project(t)-x.project(sorted[i-1]) >
      (approximateWidth(observedLabels[i],12)+approximateWidth(observedLabels[i-1],12))/2+12);
    const tickAxis=sorted.length>1 && sorted.length<=8 && spaced
      ? {project:x.project,ticks:sorted,labels:observedLabels} : x;
    horizontalAxis(parts,tickAxis,left,right,bottom,'时间');
    names.forEach((name,index)=>{
      const points=series.get(name), c=color[index], legendY=top+index*24;
      parts.push(line(right+22,legendY,right+48,legendY,c,2.4,dash[index%4]),dot(right+35,legendY,3.6,c),txt(right+56,legendY+5,name));
      let previous=null;
      const dots=[];
      for (const time of sorted) {
        const value=points.get(time);
        if (value===undefined || value===null) { previous=null; continue; }
        const px=x.project(time), py=y.project(value);
        if (previous) parts.push(line(previous[0],previous[1],px,py,c,2.3,dash[index%4]));
        dots.push(dot(px,py,4,c,name+' · time='+time+' · value='+value));
        previous=[px,py];
      }
      parts.push(...dots);
    });
    const gaps=names.length*sorted.length-rows.length;
    return finish(title,width,bottom+65,parts,names.length+' 个系列，'+sorted.length+' 个不同时间，'+values.length+' 个有值的点。按数值时间排序；'+missing+' 个显式缺失值、'+gaps+' 个未提供的系列–时间组合均断线。每个点保留输入值，不合并重复观测。');
  }
  function composition(rows,title) {
    const groups=new Map(), categories=new Set();
    let duplicate=0;
    rows.forEach((r,i)=>{
      const group=label(r,'group',i), cat=label(r,'category',i), val=number(r,'value',i);
      if (val<0) throw Error('第 '+(i+2)+' 行的 value 为负；组成量必须大于或等于零。');
      if (!groups.has(group)) { groups.set(group,new Map()); limit(groups.size,40,'个组'); }
      categories.add(cat);limit(categories.size,10,'个类别');
      const amounts=groups.get(group);
      if (amounts.has(cat)) duplicate++;
      const sum=(amounts.get(cat)||0)+val;
      if (!Number.isFinite(sum)) throw Error(group+' 的组成量求和溢出，请换算输入单位。');
      amounts.set(cat,sum);
    });
    const names=[...groups.keys()], cats=[...categories], totals=names.map(name=>[...groups.get(name).values()].reduce((a,b)=>a+b,0));
    totals.forEach((total,i)=>{
      if (!Number.isFinite(total)) throw Error(names[i]+' 的总量溢出，请换算输入单位。');
      if (total===0) throw Error(names[i]+' 的总量为零，组内百分比没有定义。');
    });
    const left=highestWidth(names,14)+34, rightLabel=highestWidth(totals.map(fmt),14)+42;
    const width=Math.max(minimumWidth(title),left+rightLabel+430,highestWidth(cats,14)+110);
    const right=width-rightLabel, top=89, bottom=top+names.length*33-8;
    const parts=[txt(left,64,'组内组成（%）','start',14,muted),txt(right+12,64,'总量','start',14,muted)];
    names.forEach((name,i)=>{
      const subtotal=groups.get(name), total=totals[i], y=top+i*33;
      parts.push(txt(left-13,y+16,name,'end'),txt(right+12,y+16,fmt(total)));
      let cumulative=0;
      cats.forEach((cat,j)=>{
        const val=subtotal.get(cat)||0;
        if (!val) return;
        const from=left+cumulative/total*(right-left);
        cumulative+=val;
        const to=left+cumulative/total*(right-left);
        parts.push(rect(from,y,to-from,21,color[j],name+' · '+cat+' = '+val+' ('+fmt(val/total*100)+'%)'));
      });
    });
    const axisY=bottom+20;
    parts.push(line(left,axisY,right,axisY));
    for (const n of [0,25,50,75,100]) {
      const x=left+(right-left)*n/100;parts.push(line(x,axisY,x,axisY+5),txt(x,axisY+21,n+'%','middle',12,muted));
    }
    let legendX=24,legendY=axisY+54;
    cats.forEach((cat,j)=>{
      const w=approximateWidth(cat,14)+42;
      if (legendX+w>width-16) { legendX=24;legendY+=27; }
      parts.push(rect(legendX,legendY-11,13,13,color[j]),txt(legendX+20,legendY,cat));legendX+=w;
    });
    return finish(title,width,legendY+24,parts,names.length+' 个组，'+cats.length+' 个类别。同组同类重复的 '+duplicate+' 行已相加。每组以自身总量为分母计算百分比；未列出的类别在该组计为 0。');
  }
  function interval(rows,title,options) {
    limit(rows.length,60,'个区间');
    const ref=options.reference===undefined ? 0 : numeric(clean(options.reference),'参考线');
    const entries=rows.map((r,i)=>{
      const name=label(r,'label',i), estimate=number(r,'estimate',i), low=number(r,'low',i), high=number(r,'high',i);
      if (low>estimate || estimate>high) throw Error('第 '+(i+2)+' 行（'+name+'）需要满足 low ≤ estimate ≤ high。');
      return {name,estimate,low,high};
    });
    const min=Math.min(ref,...entries.map(e=>e.low)), max=Math.max(ref,...entries.map(e=>e.high));
    const tickLabels=scale(min,max,0,1).labels, left=Math.max(68,highestWidth(entries.map(e=>e.name),14)+32,highestWidth(tickLabels,12)/2+12);
    const width=Math.max(minimumWidth(title),left+Math.max(450,highestWidth(tickLabels,12)*5+80)+55);
    const right=width-Math.max(35,highestWidth(tickLabels,12)/2+8), top=92, bottom=top+(entries.length-1)*32+22;
    const x=scale(min,max,left,right);
    const parts=[txt(left,65,'效应量及输入区间 · 参考值 '+String(ref),'start',14,muted),line(x.project(ref),top-16,x.project(ref),bottom,'#667a7a',1.5,'5 4')];
    entries.forEach((e,i)=>{
      const y=top+i*32, lo=x.project(e.low), hi=x.project(e.high);
      parts.push(txt(left-14,y+5,e.name,'end'),line(lo,y,hi,y,accent,2.2),line(lo,y-5,lo,y+5,accent,1.8),line(hi,y-5,hi,y+5,accent,1.8),
        dot(x.project(e.estimate),y,5,accent,e.name+' · '+e.estimate+' ['+e.low+', '+e.high+']'));
    });
    horizontalAxis(parts,x,left,right,bottom,'效应量');
    return finish(title,width,bottom+64,parts,entries.length+' 行按输入顺序展示。点为 estimate，线段直接使用 low 与 high，虚线参考值为 '+ref+'。区间的计算方法和置信水平以输入数据为准。');
  }
  const charts = new Map([['upset',[upset,'集合交集']],['trend',[trend,'时间趋势']],['composition',[composition,'组内组成']],['interval',[interval,'效应量与区间']]]);
  function render(kind,rows,options={}) {
    if (!charts.has(kind)) throw Error('未知图型，请选择 upset、trend、composition 或 interval。');
    if (!Array.isArray(rows) || !rows.length) throw Error('请至少输入一行数据。');
    limit(rows.length,100000,'行输入');
    if (!options || typeof options!=='object') options={};
    const [plot,defaultTitle]=charts.get(kind), title=safeText(clean(options.title)||defaultTitle,'标题',120);
    return plot(rows,title,options);
  }
  const api={render,scale};
  if (typeof window!=='undefined') window.ExperiExtraPlots=api;
  if (typeof module!=='undefined' && module.exports) module.exports=api;
})();
