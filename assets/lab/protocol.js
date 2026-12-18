/* SPDX-License-Identifier: MIT. Compare two user versions, without rewriting their content. */
((scope)=>{
 'use strict';
 function split(s){return s===''?[]:s.replace(/\r\n?/g,'\n').split('\n')}
 function diff(left,right){
  const a=split(left),b=split(right),n=a.length,m=b.length;
  if(n>4500||m>4500||(n+1)*(m+1)>6000000)throw Error('每次请对照一个章节。两份稿件的行数乘积需小于 600 万，单篇不超过 4500 行。');
  const grid=new Uint16Array((n+1)*(m+1)),w=m+1;
  for(let i=n-1;i>=0;i--)for(let j=m-1;j>=0;j--){
   const k=i*w+j;
   grid[k]=a[i]===b[j]?grid[k+w+1]+1:Math.max(grid[k+1],grid[k+w])
  }
  const chunks=[];
  let i=0,j=0;
  while(i<n||j<m){
   const l=i,r=j,unchanged=i<n&&j<m&&a[i]===b[j];
   if(unchanged){while(i<n&&j<m&&a[i]===b[j]){i++;j++}}
   else while(i<n||j<m){
    if(i<n&&j<m&&a[i]===b[j])break;
    if(j===m||i<n&&grid[(i+1)*w+j]>=grid[i*w+j+1])i++;else j++;
   }
   chunks.push({l,r,a:a.slice(l,i),b:b.slice(r,j),kind:unchanged?'same':l===i?'add':r===j?'remove':'modify'})
  }
  return chunks
 }
 const merge=(blocks,decisions)=>blocks.flatMap((r,i)=>r.kind==='same'||decisions[i]?.pick==='a'?r.a:r.b).join('\n');
 if(typeof module!=='undefined'){module.exports={diff,merge};return}
 const {$,esc,act,root,on,dialog,close,notify,mark,own,check,guard,ask,begin,picked,asText,csv,download,showPrint,clone}=Lab;
 const kinds={add:'新增',remove:'删去',modify:'改写',same:'相同'};
 const range=(at,s)=>s.length?(at+1)+(s.length>1?'–'+(at+s.length):''):'—';
 const demo=()=>({title:'显微图像归档约定',aName:'共享稿 1.0',bName:'个人修订 1.1',source:'教学项目 / 影像资料管理',a:'## 文件命名\n以日期和样品编号命名图像。\n\n## 保存原件\n原始图单独存放。\n把加过标注的版本放入结果文件夹。\n\n## 项目交接\n随附一张预览图。\n交接时说明修改理由。',b:'## 文件命名\n文件名保留日期、样品编号和视野编号。\n\n## 保存原件\n原始图单独存放。\n把加过标注的版本放入结果文件夹。\n把测量区域坐标和单位一并保存。\n\n## 项目交接\n交接时说明修改理由。',review:{1:{pick:'b',why:'同一样品会拍多个视野，要能按编号找回原图。'}},history:[]});
 const empty=()=>({title:'',aName:'原版',bName:'修订版',source:'',a:'',b:'',review:{},history:[]});
 const names=['title','aName','bName','source','a','b'];
 let state,chunks,editing=true,only=false,focusPending=false;
 function validate(doc){
  check(doc&&names.every(k=>typeof doc[k]==='string'&&doc[k].length<=(['a','b'].includes(k)?450000:300)),'修订项目缺少字段或文本过长。');
  check(doc.review&&typeof doc.review==='object','没有找到修订记录。');
  const blocks=diff(doc.a,doc.b);
  if(doc.feedback!==undefined){check(Array.isArray(doc.feedback)&&doc.feedback.length<=60,'审阅记录有误。');doc.feedback.forEach(r=>scope.ETReview.validate(r,blocks))}
  for(const [k,v] of Object.entries(doc.review))check(/^\d+$/.test(k)&&blocks[k]&&blocks[k].kind!=='same'&&['','a','b'].includes(v?.pick)&&typeof v.why==='string'&&v.why.length<=2000,'修订记录与文本不符。');
  return blocks
 }
 function load(doc,edit=false){
  check(Array.isArray(doc?.history)&&doc.history.length<=60,'项目历史超过 60 轮，请分卷归档。');
  for(const old of doc.history){validate(old);check(typeof old.saved==='string','快照日期无效。')}
  const checked=validate(doc);
  state=doc;chunks=checked;only=false;focusPending=false;editing=edit;render()
 }
 const changed=()=>chunks.map((r,i)=>[i,r]).filter(([,r])=>r.kind!=='same');
 const pending=()=>changed().filter(([i])=>!state.review[i]?.pick).length;
 function headline(){
  return '<div class="row"><span class="pill">'+esc(state.aName||'原版')+'</span><span>→</span><span class="pill">'+esc(state.bName||'修订版')+'</span></div><h2>'+esc(state.title||'未命名方法')+'</h2><p class="small">'+esc(state.source||'未记录来源')+'</p>'
 }
 function render(){
  if(editing)return editView();
  root.innerHTML='<div class="columns"><section class="stack"><div class="head"><div class="row"><button id="edit">编辑两份原文</button><button id="view-merge">预览合并稿</button></div><div class="row"><label class="check"><input type="checkbox" id="only">只看改动</label><label class="check"><input type="checkbox" id="pending">只看待定</label></div></div><div class="paper"><div class="compare-title two"><b>'+esc(state.aName||'原版')+'</b><b>'+esc(state.bName||'修订版')+'</b></div><div id="changes"></div></div></section>'+
  '<aside class="stack protocol-side"><section class="panel stack dense">'+headline()+'<div id="review-count"></div><div id="progress"></div><div class="row"><button id="next-change">下一处待定 ↓</button><button id="accept-all">采用剩余修订</button></div></section>'+
  '<section class="panel stack dense"><h2>交付与留档</h2><p class="small">未决定的段落会在预览中标记。完成逐项确认后才可导出合并稿或开始下一轮。</p><div class="row"><button class="primary" id="merged">导出合并稿</button><button id="log">修订清单 CSV</button><button id="print">打印对照</button><button id="freeze">留存本轮并继续</button></div></section>'+
  '<section class="panel stack dense"><h2>同行审阅</h2><div class="row"><button id="share-diff">制作审阅页</button><button id="comments-in">导入意见</button><input type="file" accept=".json" id="review-file" hidden>'+(state.feedback?.length?'<button id="all-comments">查看 '+state.feedback.length+' 份意见</button>':'')+'</div><small>审阅页可离线填写。导入意见不会改动原文和决定。</small></section>'+
  historyBox()+'</aside></div>';
  scope.ETReview.bind(state,chunks,render);
  $('only').checked=only;$('pending').checked=focusPending;
  on('only','change',()=>{only=$('only').checked;draw()});
  on('pending','change',()=>{focusPending=$('pending').checked;draw()});
  act('edit',()=>{editing=true;render()});
  act('view-merge',preview);
  act('merged',()=>{check(!pending(),'还有待确认的改动。');download((state.title||'方法')+'-'+state.bName+'.md',merge(chunks,state.review))});
  act('log',()=>csv('Revisions',[['Title','Source','Old version','New version','Type','Old lines','New lines','Previous','Proposed','Choice','Reason'],...changed().map(([i,r])=>[state.title,state.source,state.aName,state.bName,kinds[r.kind],range(r.l,r.a),range(r.r,r.b),r.a.join('\n'),r.b.join('\n'),choice(i),state.review[i]?.why||''])]));
  act('print',()=>showPrint('<div class="stack">'+headline()+chunks.map((r,i)=>row(r,i,true)).join('')+'</div>'));
  act('freeze',async()=>{
   check(!pending(),'请先逐项确认。');check(state.history.length<60,'请保存后新建项目。');
   if(!await ask('保留本轮原文、选择和理由作为只读快照。新的原版使用合并结果。','开始下一轮','留存并继续'))return;
   const {history,...copy}=state;const text=merge(chunks,state.review);
   load({...empty(),title:state.title,source:state.source,aName:(state.bName+' · 合并稿').slice(0,300),bName:'修订 '+(history.length+2),a:text,b:text,history:[...history,{...copy,saved:new Date().toLocaleDateString()}]},true);
   mark('已添加快照。保存项目可保留所有轮次。')
  });
  act('accept-all',async()=>{
   if(!pending()||!await ask('将 '+pending()+' 处待定内容统一采用修订版，原有决定和理由保留。','批量确认','采用修订'))return;
   for(const [i] of changed())if(!state.review[i]?.pick)decision(i).pick='b';
   mark();draw()
  });
  act('next-change',()=>{
   const list=changed().filter(([i])=>!state.review[i]?.pick).map(([i])=>$('c'+i));
   const next=list.find(node=>node&&node.getBoundingClientRect().top>120)||list[0];
   if(next){next.scrollIntoView({block:'center'});next.querySelector('button').focus({preventScroll:true})}
  });
  act('changes',e=>{
   const b=e.target.closest('[data-choice]');if(!b)return;
   const i=Number(b.dataset.index);
   const item=decision(i);item.pick=item.pick===b.dataset.choice?'':b.dataset.choice;
   for(const bb of $('c'+i).querySelectorAll('[data-choice]'))bb.setAttribute('aria-pressed',String(bb.dataset.choice===item.pick));
   mark();update();
   if(focusPending&&item.pick)draw()
  });
  on('changes','input',e=>{if(e.target.dataset.note!==undefined){decision(Number(e.target.dataset.note)).why=e.target.value;mark()}});
  bindHistory();draw()
 }
 function decision(i){return state.review[i]??={why:'',pick:''}}
 function choice(i){return ({a:'保留原版',b:'采用修订'})[state.review[i]?.pick]||'待定'}
 function historyBox(){return '<section class="panel stack dense"><h2>历史快照 · '+state.history.length+'</h2><div id="history" class="stack dense">'+(state.history.map((x,i)=>'<button data-history="'+i+'">'+esc(x.saved)+'　'+esc(x.bName||'修订')+'</button>').join('')||'<p class="small">每轮可保留两版原文、决定和理由。</p>')+'</div></section>'}
 function bindHistory(){act('history',e=>{
  const idx=e.target.closest('[data-history]')?.dataset.history;
  if(idx==null)return;
  const h=state.history[idx],old=diff(h.a,h.b);
  const partial=old.some((r,i)=>r.kind!=='same'&&!h.review[i]?.pick);
  dialog('快照 · '+h.bName,'<p>'+esc(h.saved+' · '+h.source)+'</p><div class="stack">'+old.map((r,i)=>row(r,i,true,h)).join('')+'</div>'+
   '<div class="row"><button id="old-copy" '+(partial?'disabled':'')+'>下载此轮合并稿</button><button class="primary" id="old-resume">继续核对这份快照</button></div>'+(partial?'<p class="small">此轮仍有待定项，确认后才能下载合并稿。</p>':''),()=>{
   act('old-copy',()=>{if(!partial)download('Revision-'+(+idx+1)+'.md',merge(old,h.review))});
   act('old-resume',async()=>{
    if(!await ask('本轮有内容时会先留存为快照，再以选中版本继续核对。','恢复副本','继续'))return;
    if(state.a||state.b)stash(true);
    const {saved,...restore}=clone(h);
    load({...restore,history:state.history});close();mark('已载入快照副本，请核对修改与理由。')
   })
  })
 })}
 function stash(force=false){
  if(!force&&!state.feedback?.length&&!Object.values(state.review).some(d=>d.pick||d.why))return;
  check(state.history.length<60,'历史已有 60 轮。请先保存归档，再新建项目。');
  const {history,...revision}=state;
  validate(revision);
  history.push({...clone(revision),saved:new Date().toLocaleString()});state.review={};state.feedback=[];
  const list=$('history');
  if(list){
   const button=document.createElement('button');button.dataset.history=history.length-1;
   button.textContent=history.at(-1).saved+'　'+(revision.bName||'修订');list.append(button);
   list.parentElement.querySelector('h2').textContent='历史快照 · '+history.length
  }
  notify('已保留修改前的原文、决定与理由。可从历史快照继续核对。')
 }
 function row(chunk,i,print=false,doc=state){
  const {kind,a,b,l,r}=chunk,rev=doc.review[i]||{};
  const cell=(list,first,other)=>list.map((s,k)=>{
   const t=other[k];
   let content=esc(s);
   if(kind==='modify'&&t!=null){
    const ch=Array.from(s),cmp=Array.from(t);
    let pre=0,tail=0;
    while(pre<ch.length&&ch[pre]===cmp[pre])pre++;
    while(tail<Math.min(ch.length,cmp.length)-pre&&ch.at(-tail-1)===cmp.at(-tail-1))tail++;
    content=esc(ch.slice(0,pre).join(''))+'<mark>'+esc(ch.slice(pre,ch.length-tail).join(''))+'</mark>'+esc(ch.slice(ch.length-tail).join(''))
   }
   return '<div class="line"><small>'+(first+k+1)+'</small><span>'+(content||' ')+'</span></div>'
  }).join('')||'<span class="empty-side">—</span>';
  return '<section class="hunk '+kind+'" '+(print?'':'id="c'+i+'"')+'><div class="compare"><div class="old">'+cell(a,l,b)+'</div><div class="new">'+cell(b,r,a)+'</div></div>'+
   (doc.feedback||[]).map(report=>report.notes.filter(n=>n.index===i).map(n=>'<div class="reader-comment"><strong>'+esc(report.reviewer)+'</strong>　'+esc(n.body)+'</div>').join('')).join('')+
   (kind==='same'?'':print?'<p>'+kinds[kind]+' · '+(rev.pick==='a'?'保留原版':rev.pick==='b'?'采用修订':'待定')+'　'+esc(rev.why)+'</p>':'<div class="row decision"><b>'+kinds[kind]+'</b>'+['a','b'].map((p,j)=>'<button class="sm" data-index="'+i+'" data-choice="'+p+'" aria-pressed="'+(rev.pick===p)+'">'+(j?'采用修订':'保留原版')+'</button>').join('')+'<input class="fit" aria-label="第 '+(i+1)+' 段的理由" maxlength="2000" placeholder="为什么这样改？" data-note="'+i+'" value="'+esc(rev.why)+'"></div>')+'</section>'
 }
 function draw(){
  $('changes').innerHTML=chunks.map((r,i)=>((only||focusPending)&&r.kind==='same'||focusPending&&state.review[i]?.pick)?'':row(r,i)).join('')||'<p class="empty">'+(focusPending?'没有待确认的改动。':'两份文本没有差异。')+'</p>';
  update()
 }
 function update(){
  const n=changed().length,k=pending();
  $('review-count').textContent=n?'已确认 '+(n-k)+' / '+n+' 处改动 · '+k+' 处待定':'两份文本一致';
  $('progress').innerHTML='<progress aria-label="确认进度" max="'+(n||1)+'" value="'+(n?n-k:1)+'"></progress>';
  for(const b of ['merged','freeze'])$(b).disabled=!!k||!(state.a||state.b);
  for(const b of ['next-change','accept-all'])$(b).disabled=!k;
 }
 function preview(){
  dialog(pending()?'合并预览 · 还有 '+pending()+' 处待定':'合并预览','<div class="stack dense">'+chunks.map((x,i)=>x.kind!=='same'&&!state.review[i]?.pick?'<div class="callout warn">待定 · '+kinds[x.kind]+'（原版 '+range(x.l,x.a)+'，修订 '+range(x.r,x.b)+'）</div>':'<pre>'+esc((state.review[i]?.pick==='a'?x.a:x.b).join('\n'))+'</pre>').join('')+'</div>')
 }
 function editView(){
  root.innerHTML='<div class="stack"><div class="panel"><div class="two"><label>方法名称<input id="pr-title" maxlength="300" placeholder="为这次对照命名"></label><label>来源或文档编号<input id="pr-source" maxlength="300" placeholder="原始链接、出处或本地编号"></label></div></div>'+
   '<div class="two">'+['a','b'].map((k,i)=>'<section class="panel stack dense"><div class="head"><h2>'+(i?'修订版':'原版')+'</h2><button id="pick-'+k+'">读取文本</button><input id="file-'+k+'" type="file" accept=".md,.txt,.qmd" hidden></div><label>版本标识<input id="pr-'+k+'Name" maxlength="300"></label><label>原文<textarea id="pr-'+k+'" rows="16" maxlength="450000" placeholder="粘贴文字或读取本地 Markdown、TXT 文件"></textarea></label></section>').join('')+'</div>'+
   '<div class="head"><p class="small">按行比较，保留空行和空格。编辑原文后，重新核对当前轮的修改决定。</p><div class="row"><button id="copy-a">用原版起草</button><button class="primary" id="compare">逐项对照 →</button></div></div>'+historyBox()+'</div>';
  for(const k of names){
   $('pr-'+k).value=state[k];
   on('pr-'+k,'input',()=>{const input=$('pr-'+k);if(k==='a'||k==='b'){try{stash()}catch(e){input.value=state[k];throw e}}state[k]=input.value;mark()});
  }
  for(const k of ['a','b']){
   act('pick-'+k,()=>$('file-'+k).click());
   picked('file-'+k,async f=>{
    const s=await asText(f,2);check(s.length<=450000,'单份原文最多 45 万字。');
    if(state[k]&&!await ask('将替换这一侧的文本。本轮已有的决定和理由会保留为快照。'))return;
    stash();$('pr-'+k).value=state[k]=s;$('pr-'+k+'Name').value=state[k+'Name']=f.name.slice(0,300);
    state.review={};own('已读取 '+f.name)
   })
  }
  act('copy-a',async()=>{if(!state.b||await ask('用原版替换当前修订文本，已有的决定和理由会保留为快照。')){stash();$('pr-b').value=state.b=state.a;state.review={};mark()}});
  act('compare',()=>{check(state.a||state.b,'请先提供两份文本中的至少一份。');chunks=validate(state);editing=false;render()});
  bindHistory()
 }
 Lab.safe(async()=>{await Lab.include('review.js');await begin({example:()=>load(demo()),blank:()=>load(empty(),true),load:x=>load(x,!(x.a||x.b)),save:()=>{validate(state);return clone(state)},summary:()=>{
  chunks=validate(state);
  return {title:state.title||'版本对照',context:[state.aName+' → '+state.bName,state.source,changed().length+' 处改动，'+pending()+' 处待定。未附两版原文。'].join('\n'),change:changed().map(([i,r])=>'原行 '+range(r.l,r.a)+' → '+range(r.r,r.b)+' · '+choice(i)+'　'+(state.review[i]?.why||'')).join('\n').slice(0,3800)}
 }})})()
})(globalThis);
