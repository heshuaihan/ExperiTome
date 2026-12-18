/* SPDX-License-Identifier: MIT. Compare user-selected identifier sets without weighting duplicate rows. */
((g)=>{
 'use strict';
 const D=g.ETData||(typeof require!=='undefined'?require('./core.js'):null);
 const {esc,check}=D;
 const letter=i=>String.fromCharCode(65+i);
 function build(input){
  check(input.length>=2&&input.length<=12,'请选取 2 到 12 份同一编号体系的清单。');
  const codes=new Map(),full=(1<<input.length)-1;
  const sets=input.map((v,i)=>{
   const ids=new Set(),bit=1<<i;
   let blank=0,repeat=0;
   for(const raw of v.ids){
    const id=String(raw??'').trim().normalize('NFC');
    if(!id){blank++;continue}
    if(ids.has(id)){repeat++;continue}
    ids.add(id);codes.set(id,(codes.get(id)||0)|bit);
    check(codes.size<=180000,'不同编号超过 18 万，请缩小选择范围。')
   }
   return {name:v.name,reference:v.reference||'',ids,size:ids.size,bit,blank,repeat}
  });
  const combos=new Map();
  for(const mask of codes.values())combos.set(mask,(combos.get(mask)||0)+1);
  const pairs=sets.map(a=>sets.map(b=>{
   let overlap=0;
   for(const [m,n] of combos)if(m&a.bit&&m&b.bit)overlap+=n;
   const union=a.size+b.size-overlap;
   return {overlap,union,j:union?overlap/union:null}
  }));
  return {sets,pairs,codes,combos,shared:combos.get(full)||0,full}
 }
 function idList(r,mask,only){
  return Array.from(r.codes,([v,m])=>(only?m===mask:(m&mask)===mask)?v:null).filter(Boolean)
 }
 const code=(r,mask)=>r.sets.flatMap((s,i)=>mask&s.bit?[letter(i)]:[]).join(' + ');
 const percent=j=>j===null?'—':Number((j*100).toFixed(1)).toString();
 const color=j=>j===null?'#ecefea':'rgb('+[236-214*j,245-142*j,242-142*j].map(Math.round).join(',')+')';
 function matrix(r){
  const n=r.sets.length,cell=54,h=n*cell+116,w=n*cell+318;
  const ink='#183839',muted='#4b6967',text=(x,y,s,size=14,fill=ink,anchor='middle',weight=400)=>'<text x="'+x+'" y="'+y+'" fill="'+fill+'" text-anchor="'+anchor+'" font-size="'+size+'" font-weight="'+weight+'">'+esc(s)+'</text>';
  let svg='<svg xmlns="http://www.w3.org/2000/svg" width="'+w+'" height="'+h+'" viewBox="0 0 '+w+' '+h+'" font-family="Segoe UI,Microsoft YaHei,sans-serif" role="img" aria-label="各集合的 Jaccard 相似度百分比">'+
   '<rect width="'+w+'" height="'+h+'" fill="white"/>'+text(13,24,'Jaccard similarity (%)',18,ink,'start',600);
  for(const [i,s] of r.sets.entries()){
   const x=35+i*cell,y=66+i*cell;
   svg+=text(x+26,54,letter(i),15,ink,'middle',600)+text(15,y+31,letter(i),15,ink,'middle',600);
   const lx=n*cell+55;
   const name=Array.from(s.name).slice(0,12).join('');
   svg+='<g><title>'+esc(s.name)+'</title>'+text(lx,y+19,letter(i)+'  '+name+(s.name.length>name.length?'…':''),15,ink,'start',600)+text(lx+18,y+39,'n = '+s.size.toLocaleString('en'),14,muted,'start')+'</g>';
   for(const [k,{overlap,union,j}] of r.pairs[i].entries()){
    const xx=35+k*cell;
    svg+='<g data-set-pair="'+i+','+k+'"><title>'+letter(i)+' × '+letter(k)+' · '+overlap+' / '+union+'</title>'+
     '<rect x="'+xx+'" y="'+y+'" width="51" height="51" rx="3" fill="'+color(j)+'"/>'+text(xx+25.5,y+31,percent(j),15,j>=.64?'white':ink)+'</g>'
   }
  }
  const y=h-30;
  for(let i=0;i<=100;i++)svg+='<rect x="'+(36+i*1.8)+'" y="'+y+'" height="7" width="2" fill="'+color(i/100)+'"/>';
  return svg+text(36,y+21,'0',12)+text(216,y+21,'100',12)+text(247,y+9,'n = unique IDs',13,muted,'start')+'</svg>'
 }
 const api={build,idList,code,matrix};
 if(typeof module!=='undefined'){module.exports=api;return}
 g.ETOverlap=api;
 const {$,on,act,table,metrics,csv,opts,transfer,download}=Lab;
 api.show=(root,input,{note,source,inspect})=>{
  const r=build(input),{sets,pairs,codes,combos,shared,full}=r;
  const choices=Array.from(combos).sort((a,b)=>b[1]-a[1]||a[0]-b[0]);
  const names=sets.map((s,i)=>[i,letter(i)+' · '+s.name]);
  let mode='exact',selection=shared?full:choices[0]?.[0],filtered=[],page=0;
  const leg=sets.map((s,i)=>letter(i)+' = '+s.name).join('。');
  const figure=matrix(r);
  root.innerHTML='<section class="panel stack"><div class="head"><h2>集合重叠</h2><div class="row"><button id="set-csv">两两比较 CSV</button><button id="set-svg">矩阵 SVG</button><button class="primary" id="set-figure">放入图版 ↗</button></div></div>'+
    metrics([['集合',sets.length],['不同标识',codes.size],['所有集合共有',shared],['实际组合',combos.size]])+
    '<div class="set-grid"><div class="stack dense"><div id="set-matrix">'+figure+'</div><p class="small">格子为交集除以并集的百分比。点击任一格可查成员，横线表示并集为空。'+esc(note)+'</p></div>'+
    '<div class="stack dense"><h3>各集合的标识</h3>'+table(['名称','去重后','额外重复','无标识'],sets.map((s,i)=>[names[i][1],s.size,s.repeat,s.blank]))+
    '<div class="head"><h3>互斥组合</h3><button class="sm" id="set-membership">成员矩阵 CSV</button></div><div class="set-bars">'+choices.slice(0,24).map(([mask,n])=>'<button data-combo="'+mask+'" style="--ratio:'+100*n/choices[0][1]+'%"><span>'+esc(code(r,mask))+'</span><b>'+n+'</b></button>').join('')+'</div>'+
    '<small>每个编号只计入一种组合。'+(choices.length>24?'展示最大的 24 组，导出含全部成员。':'')+'</small></div></div>'+
    '<div class="head"><div class="row"><select aria-label="集合一" id="set-a">'+opts(names,0)+'</select><select aria-label="集合二" id="set-b">'+opts(names,1)+'</select><button id="set-both">查两者共有</button><button id="set-all">查全部共有</button></div>'+
    '<button id="set-list">所选编号 CSV</button></div><div class="stack dense" id="set-output"></div></section>';
  const choose=(m,exact)=>{selection=m;mode=exact?'exact':'within';page=0;filtered=idList(r,m,exact);display()};
  const display=()=>{
   const max=Math.max(1,Math.ceil(filtered.length/30));
   const seg=filtered.slice(page*30,page*30+30);
   $('set-output').innerHTML='<div class="head"><strong>'+(mode==='exact'?'仅见于 ':'同时见于 ')+esc(code(r,selection))+' · '+filtered.length+' 个</strong><div class="row"><button id="set-prev" '+(!page?'disabled':'')+'>上一页</button><small>'+(page+1)+' / '+max+'</small><button id="set-next" '+(page+1>=max?'disabled':'')+'>下一页</button></div></div>'+
    table(['标识','所在集合',...sets.map((s,i)=>letter(i))],seg.map(id=>[id,code(r,codes.get(id)),...sets.map(s=>s.ids.has(id)?'✓':'')]),(v,i,j)=>j===0?'<button class="link" data-hit="'+i+'">'+esc(v)+'</button>':null);
   $('set-list').disabled=!seg.length;
   act('set-prev',()=>{page--;display()});act('set-next',()=>{page++;display()});
   for(const el of root.querySelectorAll('[data-combo]'))el.setAttribute('aria-pressed',mode==='exact'&&+el.dataset.combo===selection?'true':'false')
  };
  const pair=(a,b)=>{ $('set-a').value=a;$('set-b').value=b;choose(sets[a].bit|sets[b].bit,false) };
  act('set-matrix',e=>{const v=e.target.closest('[data-set-pair]');if(v)pair(...v.dataset.setPair.split(',').map(Number))});
  act(root.querySelector('.set-bars'),e=>{const v=e.target.closest('[data-combo]');if(v)choose(+v.dataset.combo,true)});
  act('set-output',e=>{const v=e.target.closest('[data-hit]');if(v)inspect(filtered[page*30+Number(v.dataset.hit)])});
  act('set-both',()=>pair(+$('set-a').value,+$('set-b').value));
  act('set-all',()=>choose(full,false));
  act('set-svg',()=>download('ExperiTome-intersection.svg',figure,'image/svg+xml;charset=utf-8'));
  act('set-figure',()=>transfer('visualization',{type:'svg',title:'集合间相似度',caption:'Jaccard 相似度（%）。按集合内不同标识计算。'+leg+'。'+note,text:figure,kind:'Jaccard'}));
  act('set-csv',()=>csv('Set-overlap',[['A','B','size_A','size_B','intersection','union','Jaccard_0_to_1','source_A','source_B','rule'],...pairs.flatMap((row,i)=>row.map(({overlap,union,j},k)=>[sets[i].name,sets[k].name,sets[i].size,sets[k].size,overlap,union,j,sets[i].reference,sets[k].reference,note]))]));
  const out=arr=>csv('Membership-'+source,[['ID',...names.map(s=>s[1])],...arr.map(id=>[id,...sets.map(s=>Number(s.ids.has(id)))])]);
  act('set-membership',()=>out([...codes.keys()]));act('set-list',()=>out(filtered));
  choose(selection??full,true);
  return r
 };
})(globalThis);
