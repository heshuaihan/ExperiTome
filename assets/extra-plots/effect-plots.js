'use strict';
(() => {
  const ink = '#23343d', teal = '#297e79', blue = '#4174a2', orange = '#be643f';
  const escape = value => String(value).replace(/[&<>"']/g, c => ({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&apos;'}[c]));
  const text = (x,y,label,attrs='') => '<text x="'+x+'" y="'+y+'" '+attrs+'>'+escape(label)+'</text>';
  const line = (x1,y1,x2,y2,color=ink) => '<line x1="'+x1+'" y1="'+y1+'" x2="'+x2+'" y2="'+y2+'" stroke="'+color+'"/>';
  function number(value, label, row) {
    const n = Number(value);
    if (!String(value ?? '').trim() || !Number.isFinite(n) || !/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(String(value).trim()))
      throw Error('第 '+(row+2)+' 行的 '+label+' 需要有限数值。');
    return n;
  }
  function name(value, label, row) {
    if (!String(value ?? '').trim()) throw Error('第 '+(row+2)+' 行缺少 '+label+'。');
    if (String(value).trim().length>120) throw Error('第 '+(row+2)+' 行的 '+label+' 超过 120 个字符，请使用较短的显示标签。');
    return String(value).trim();
  }
  function extent(values,zero=false){
    let lo=Math.min(...values), hi=Math.max(...values);
    if(zero){lo=Math.min(0,lo);hi=Math.max(0,hi);}
    const pad=hi===lo ? Math.max(lo===0?1:Number.MIN_VALUE,Math.abs(lo)*.1) : (hi-lo)*.07;
    if(![hi-lo+2*pad,lo-pad,hi+pad].every(Number.isFinite))throw Error('数值跨度超出可绘范围，请核对单位。');
    return [lo-pad,hi+pad];
  }
  // Use the same labelled scale as trend/interval. Avoid rounding small
  // observations to zero and keep the true zero tick when plotting a sign.
  function axis(bounds,from,to) {
    const shared=typeof module!=='undefined'&&module.exports ? require('./charts.js') : globalThis.ExperiExtraPlots;
    return shared.scale(bounds[0],bounds[1],from,to);
  }
  const labelWidth=domain=>Math.ceil(Math.max(...axis(domain,0,1).labels.map(s=>s.length))*8.6);
  function ticks(metric, direction, pos) {
    return metric.ticks.map((n,i)=>{
      const p=metric.project(n),label=metric.labels[i];
      return direction==='x' ? line(p,pos,p,pos+5)+text(p,pos+24,label,'text-anchor="middle"')
                             : line(pos-5,p,pos,p)+text(pos-9,p+5,label,'text-anchor="end"');
    }).join('');
  }
  function svg(title,w,h,content) {
    return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 '+w+' '+h+'" width="'+w+'" height="'+h+'" role="img" font-family="Arial,sans-serif" font-size="15" fill="'+ink+'"><title>'+escape(title)+'</title><rect width="100%" height="100%" fill="white"/>'+text(w/2,32,title,'text-anchor="middle" font-size="21" font-weight="bold"')+content+'</svg>';
  }
  function venn(rows,title) {
    const sets=new Map();
    rows.forEach((r,i)=>{
      const set=name(r.set,'set',i), id=name(r.id,'id',i);
      if (!sets.has(set)) sets.set(set,new Set());
      sets.get(set).add(id);
    });
    if(sets.size!==2)throw Error('双集合韦恩图需要恰好两个集合。三个及以上可选择 UpSet 交集图。');
    const [[a,as],[b,bs]]=[...sets];
    const both=[...as].filter(id=>bs.has(id)).length;
    const w=Math.max(660,Math.max(a.length,b.length)*28+70);
    const cx=w/2;
    let content='<g fill-opacity=".26" stroke-width="2">';
    content+='<circle cx="'+(cx-73)+'" cy="183" r="105" fill="'+teal+'" stroke="'+teal+'"/>';
    content+='<circle cx="'+(cx+73)+'" cy="183" r="105" fill="'+orange+'" stroke="'+orange+'"/></g>';
    for(const [x,n] of [[cx-110,as.size-both],[cx,both],[cx+110,bs.size-both]])content+=text(x,191,n,'text-anchor="middle" font-size="23" font-weight="bold"');
    content+=text(w*.25,320,a+' (n='+as.size+')','text-anchor="middle"')+text(w*.75,320,b+' (n='+bs.size+')','text-anchor="middle"');
    return {svg:svg(title,w,350,content),note:'按集合内唯一 ID 计数。左侧独有 '+(as.size-both)+'，共有 '+both+'，右侧独有 '+(bs.size-both)+'。圆的面积固定。'};
  }
  function ma(rows,title) {
    if(rows.length>20000)throw Error('MA 图支持最多 20,000 行。请先选择要展示的完整比较。');
    const values=rows.map((r,i)=>({id:name(r.id,'id',i),x:number(r.mean_log2,'mean_log2',i),y:number(r.log2fc,'log2fc',i)}));
    const ids=new Set(values.map(d=>d.id));
    if(ids.size!==values.length)throw Error('同一比较中的 id 应唯一，请核对重复测量或标识列。');
    const dx=extent(values.map(d=>d.x)),dy=extent(values.map(d=>d.y),true);
    const xWidth=labelWidth(dx),left=Math.max(88,54+labelWidth(dy),xWidth/2+12);
    const right=left+Math.max(560,xWidth*6),width=right+Math.max(32,xWidth/2+10);
    const horizontal=axis(dx,left,right),vertical=axis(dy,330,68);
    const x=horizontal.project,y=vertical.project;
    let content=line(left,330,right,330)+line(left,68,left,330)+ticks(horizontal,'x',330)+ticks(vertical,'y',left);
    content+='<path d="M'+left+' '+y(0)+'H'+right+'" stroke="#86969d" stroke-dasharray="5 5"/>';
    content+=values.map(d=>'<circle cx="'+x(d.x)+'" cy="'+y(d.y)+'" r="3.6" fill="'+teal+'" fill-opacity=".65"><title>'+escape(d.id)+'</title></circle>').join('');
    content+=text((left+right)/2,390,'Mean log₂ abundance','text-anchor="middle"')+'<text transform="translate(20 190) rotate(-90)" text-anchor="middle">log₂ fold change</text>';
    return {svg:svg(title,width,410,content),note:'展示 '+values.length+' 个条目。横轴使用输入的平均 log₂ 丰度，纵轴使用已计算的 log₂FC，虚线位于零。'};
  }
  function ranking(rows,title) {
    if(rows.length>50)throw Error('排名棒棒糖图每张最多 50 项。请在输入表中明确选择条目。');
    const data=rows.map((r,i)=>({label:name(r.label,'label',i),value:number(r.value,'value',i)})).sort((a,b)=>b.value-a.value);
    if(new Set(data.map(d=>d.label)).size!==data.length)throw Error('排名标签存在重复，请先区分条目。');
    const domain=extent(data.map(d=>d.value),true),maxLabel=labelWidth(domain);
    const left=Math.max(115,Math.max(...data.map(d=>d.label.length))*16+20,maxLabel/2+12);
    const right=left+Math.max(450,maxLabel*6),bottom=70+data.length*31;
    const horizontal=axis(domain,left,right),x=horizontal.project;
    let content=line(x(0),52,x(0),bottom,'#a4afb4')+line(left,bottom,right,bottom)+ticks(horizontal,'x',bottom);
    data.forEach((d,i)=>{
      const y=66+31*i, c=d.value<0?orange:blue;
      content+=text(left-10,y+5,d.label,'text-anchor="end"')+line(x(0),y,x(d.value),y,c)+'<circle cx="'+x(d.value)+'" cy="'+y+'" r="5" fill="'+c+'"><title>'+escape(d.value)+'</title></circle>';
    });
    content+=text((left+right)/2,bottom+53,'Value','text-anchor="middle"');
    return {svg:svg(title,right+Math.max(38,maxLabel/2+10),bottom+67,content),note:'全部 '+data.length+' 项按数值由大到小排列，线段从零延伸至观测值。'};
  }
  globalThis.ExperiEffectPlots={venn,ma,ranking};
})();
