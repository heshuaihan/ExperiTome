/* SPDX-License-Identifier: MIT. Only explicit relations from the selected project are drawn. */
((g)=>{
 'use strict';
 const D=g.ETData||(typeof require!=='undefined'?require('./core.js'):null);
 const {esc,check}=D;
 const tag=i=>'#'+(i+1);
 function connected(count,edges,center){
  const peers=Array.from({length:count},()=>new Set()),left=[],right=[];
  for(const e of edges){
   peers[e.from].add(e.to);peers[e.to].add(e.from);
   if(e.from===center)right.push({i:e.to,label:e.kind});
   if(e.to===center)left.push({i:e.from,label:e.kind})
  }
  const distances=peers.map(()=>null),queue=[center];
  distances[center]=0;
  for(const i of queue)for(const j of peers[i]){
   if(distances[j]!==null)continue;
   distances[j]=distances[i]+1;queue.push(j)
  }
  return {left,right,distances,total:queue.length,alone:peers.flatMap((p,i)=>p.size?[]:[i])}
 }
 const short=(s,n)=>{
  const letters=Array.from(s);let w=0;
  for(const [i,c] of letters.entries()){
   w+=c.charCodeAt(0)>=255?2:1;
   if(w>n)return letters.slice(0,i).join('')+'…'
  }
  return s
 };
 function diagram(items,center,graph,mask=false,cap=5){
  const sides=[graph.left.slice(0,cap),graph.right.slice(0,cap)];
  const count=Math.max(1,...sides.map(xs=>xs.length)),h=count*100+46;
  const middle=29+count*50;
  const name=i=>mask?'记录 '+tag(i):tag(i)+' '+items[i].name;
  const ink='#123e39',green='#12665d';
  const text=(x,y,s,size=16,color=ink,weight=400,anchor='start')=>'<text x="'+x+'" y="'+y+'" font-size="'+size+'" font-weight="'+weight+'" fill="'+color+'" text-anchor="'+anchor+'">'+esc(s)+'</text>';
  let lines='',cards='';
  const card=(i,x,y,focus,kind='')=>{
   const item=items[i];
   const detail=focus?item.role+' · '+item.count+' 项标注':kind+' · '+item.role;
   return '<g data-link-id="'+i+'"><title>'+esc(name(i)+' · '+detail)+'</title><rect x="'+x+'" y="'+(y-36)+'" width="282" height="72" rx="10" fill="'+(focus?green:'#fff')+'" stroke="'+(focus?green:'#bed6d0')+'"/>'+
    text(x+15,y-4,short(name(i),25),17,focus?'white':ink,650)+text(x+15,y+20,short(detail,32),14,focus?'#d2efdf':green)+'</g>'
  };
  cards+=card(center,359,middle,true);
  for(const [side,nodes] of sides.entries()){
   const x=side===0?14:704;
   if(!nodes.length)cards+=text(x+141,middle+5,side?'暂无出向关联':'暂无入向关联',15,'#687f7d',400,'middle');
   nodes.forEach(({i,label},k)=>{
    const y=middle+(k-(nodes.length-1)/2)*100;
    const d=side?'M641 '+middle+' C675 '+middle+' 668 '+y+' 699 '+y:'M296 '+y+' C330 '+y+' 322 '+middle+' 354 '+middle;
    lines+='<path d="'+d+'" fill="none" stroke="#568d83" stroke-width="2" marker-end="url(#rel-end)"/>';
    cards+=card(i,x,y,false,mask?'关联':label)
   });
  }
  const titles=['指向当前记录 · '+graph.left.length,'当前记录','由当前记录指向 · '+graph.right.length];
  return '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1000 '+h+'" width="1000" height="'+h+'" font-family="Segoe UI,Microsoft YaHei,sans-serif" role="img" aria-label="选中文件的直接关联"><defs><marker id="rel-end" viewBox="0 0 8 8" refX="7" refY="4" markerWidth="5" markerHeight="5" orient="auto"><path d="M0 0L8 4L0 8Z" fill="#568d83"/></marker></defs><rect width="1000" height="'+h+'" fill="#f4f8f5" rx="16"/>'+
   titles.map((a,i)=>text([155,500,845][i],26,a,14,'#416960',600,'middle')).join('')+lines+cards+'</svg>'
 }
 const api={connected,diagram};
 if(typeof module!=='undefined'){module.exports=api;return}
 const {$,act,on,dialog,close,table,opts,csv,download,transfer}=Lab;
 api.open=({state,active,choose,label,related,roles})=>{
  let center=active,mask=false;
  const back=[];
  const items=state.items.map(r=>({name:label(r)+(r.tag?' · '+r.tag:''),role:r.role,count:r.doc.features.length}));
  const caption=i=>mask?'记录 '+tag(i):tag(i)+' '+items[i].name;
  const relatedRows=i=>related(state.items[i]).map((r,k)=>[roles[r.role]||'附件',mask?'条目 '+(k+1):r.name]);
  const jump=(i,step=true)=>{
   check(Number.isInteger(i)&&items[i],'文件索引不存在。');
   if(i===center)return;
   if(step)back.push(center);center=i;render()
  };
  const render=()=>{
   const graph=connected(items.length,state.links,center);
   const peers=(nodes,dir)=>nodes.map(({i,label})=>'<button data-peer="'+i+'"><span>'+esc(caption(i))+'</span><small>'+dir+' '+esc(mask?'关联':label)+'</small></button>').join('');
   const other=items.map((_,i)=>i).filter(i=>graph.distances[i]===null||graph.distances[i]>1);
   const mobile='<div class="mobile-links">'+peers(graph.left,'↓')+'<strong>'+esc(caption(center))+'</strong>'+peers(graph.right,'↓')+'</div>';
   const info=relatedRows(center);
   const shown=graph.left.length>5||graph.right.length>5;
   const body='<div class="stack"><div class="head"><label class="fit">浏览文件<select id="con-center">'+opts(items.map((r,i)=>[i,caption(i)]),center)+'</select></label><div class="row"><button id="con-back" '+(back.length?'':'disabled')+'>退回</button><button class="primary" id="con-see">查看此记录</button></div></div>'+
    '<div class="head"><span class="small">相连 '+graph.total+' / '+items.length+' 份 · 未建立项目关联 '+graph.alone.length+' 份</span><label class="check"><input type="checkbox" id="con-mask" '+(mask?'checked':'')+'>用编号代替名称</label></div>'+
    '<div id="con-graph">'+diagram(items,center,graph,mask)+mobile+'</div>'+
    '<p class="small">箭头按手动建立的关联方向绘制。点击两侧文件继续浏览。'+(shown?'每侧图中预览前 5 条，下载关系表含全部关联。':'')+' 同名、同样本或相同文本的记录仍独立保留。</p>'+
    (info.length?'<details open><summary>当前图谱内的条目 · '+info.length+'</summary><div class="con-chips">'+info.slice(0,40).map(r=>'<span><small>'+esc(r[0])+'</small>'+esc(r[1])+'</span>').join('')+'</div>'+(info.length>40?'<p>显示前 40 项，完整清单见记录详情。</p>':'')+'</details>':'')+
    (other.length?'<details><summary>间接相连或尚未关联 · '+other.length+'</summary>'+table(['文件','与当前记录相隔'],other.map(i=>[caption(i),graph.distances[i]===null?'未相连':graph.distances[i]+' 条关联']),(v,i,j)=>j===0?'<button class="link" data-peer="'+other[i]+'">'+esc(v)+'</button>':null)+'</details>':'')+
    '<div class="row"><button id="graph-svg">当前视图 SVG</button><button id="graph-csv">项目关系表 CSV</button><button id="graph-atlas">在 Atlas 核对样品 ↗</button></div><small>导出不含碱基。送往 Atlas 的仅为有样品编号的文件目录，包含样品号、文件显示名、类型和条目号。隐藏名称时暂停传递。</small></div>';
   dialog('项目关系图',body);
   $('editor').scrollTop=0;
   on('con-center','change',()=>jump(+$('con-center').value));
   on('con-mask','change',()=>{mask=$('con-mask').checked;render()});
   act('con-back',()=>jump(back.pop(),false));
   act('con-see',()=>{close();choose(center)});
   act('graph-svg',()=>download('ExperiSequence-'+(center+1)+'.svg',diagram(items,center,graph,mask),'image/svg+xml;charset=utf-8'));
   act('graph-csv',()=>csv('ExperiSequence-links',[['From','To','Relation'],...state.links.map(r=>[caption(r.from),caption(r.to),mask?'关联':r.kind])]));
   $('graph-atlas').disabled=mask||!state.items.some(r=>r.sample.trim());
   act('graph-atlas',()=>transfer('atlas',{table:D.csvText([['样品编号','记录','名称','类型'],...state.items.flatMap((r,i)=>r.sample.trim()?[[r.sample,tag(i),items[i].name,items[i].role]]:[])],false),key:0,name:'序列项目 · 样品目录'}));
   $('dialog-body').onclick=e=>{
    const t=e.target.closest('[data-peer],[data-link-id]');if(!t)return;
    jump(+(t.dataset.peer??t.dataset.linkId))
   };
   $('editor').addEventListener('close',()=>{$('dialog-body').onclick=null},{once:true})
  };
  render()
 };
 g.ETConnections=api
})(globalThis);
