/* SPDX-License-Identifier: MIT */
(() => {
 'use strict';
 const $=id=>document.getElementById(id);
 const {esc,check,csvText,clone,id}=ETData;
 const query=new URL(location.href).searchParams;
 const products=window.ExperiCatalog;
 const product=products.find(p=>p.key===query.get('space'))||products[0];
 const root=$('workspace'),key=product.key;
 const entry='assets/lab/index.html?space='+key;
 const cleanName=s=>String(s||'Project').trim().replace(/[\u0000-\u001f<>:"/\\|?*]/g,'-').slice(0,95);
 let demo=true,dirty=false,handlers,currentPrompt=false;
 document.title=product.title+' · '+product.name;
 document.body.dataset.space=key;
 document.documentElement.style.setProperty('--accent',product.color);
 $('title').textContent=product.title;$('intro').textContent=product.description;
 $('logo').src='../'+product.mark;
 $('brand-label').textContent=product.name;
 $('back').href='../../'+product.dir+'/index.html';
 $('back').textContent='返回'+product.label+' →';
 $('related').innerHTML=product.links.map(([text,href])=>'<a href="../../'+href+'">'+esc(text)+'</a>').join('');
 $('jump-list').innerHTML=products.map(p=>'<a href="index.html?space='+p.key+'"'+(p.key===key?' aria-current="page"':'')+'><img src="../'+p.mark+'" width="24" height="24" alt="">'+esc(p.label)+'</a>').join('');
 document.addEventListener('pointerdown',e=>{if(!e.target.closest('#jump'))$('jump').open=false});
 document.addEventListener('keydown',e=>{if(e.key==='Escape'&&$('jump').open){$('jump').open=false;$('jump').querySelector('summary').focus()}});
 function notify(message='',bad=false){
  const target=$('status');target.classList.toggle('warn',bad);
  target.textContent=message;
  if(message&&target.getBoundingClientRect().bottom<0){
   let toast=$('toast');
   if(!toast){toast=document.createElement('div');toast.id='toast';document.body.append(toast)}
   toast.textContent=message;toast.hidden=false;
   clearTimeout(toast.delay);toast.delay=setTimeout(()=>{toast.hidden=true},bad?7000:3100)
  }
 }
 function fail(error){
  const msg=error?.message||String(error);
  notify(msg,true);
  if($('editor').open){
   const body=$('dialog-body');
   let target=$('dialog-error');
   if(!target){target=document.createElement('p');target.id='dialog-error';target.className='warn';target.role='alert';body.append(target)}
   target.textContent=msg;target.scrollIntoView({block:'nearest'});
  }
 }
 function safe(fn){return async(...args)=>{try{return await fn(...args)}catch(e){fail(e)}}}
 function on(target,event,fn){const node=typeof target==='string'?$(target):target;node.addEventListener(event,safe(fn))}
 function act(node,fn){on(node,'click',fn)}
 function refreshState(){
  $('origin').textContent=(demo?'教学示例':'本地项目')+(dirty?' · 有未保存的更改':'');
  $('origin').classList.toggle('changed',dirty);
 }
 function mark(message){dirty=true;refreshState();if(typeof message==='string')notify(message)}
 function own(message){demo=false;mark(message)}
 function setExample(value){demo=!!value;refreshState()}
 function download(name,payload,type='text/plain;charset=utf-8'){
  const a=document.createElement('a');
  const blob=payload instanceof Blob?payload:new Blob([payload],{type});
  a.href=URL.createObjectURL(blob);a.download=cleanName(name);document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(a.href),60000)
 }
 function csv(name,rows){download(name.replace(/\.csv$/i,'')+'.csv','\uFEFF'+csvText(rows),'text/csv;charset=utf-8')}
 function json(name,value){download(name.replace(/\.json$/i,'')+'.json',JSON.stringify(value,null,2),'application/json')}
 async function asText(file,max=32){
  check(file&&file.size<=max*1048576,'请选择不超过 '+max+' MB 的文件。');
  const bytes=new Uint8Array(await file.arrayBuffer());
  const codec=bytes[0]===255&&bytes[1]===254?'utf-16le':bytes[0]===254&&bytes[1]===255?'utf-16be':'utf-8';
  try{const s=new TextDecoder(codec,{fatal:true}).decode(bytes);if(s.includes('\u0000'))throw Error();return s}
  catch{throw Error('无法读取文本，请导出为 UTF-8 编码的文件。')}
 }
 function picked(node,fn){
  on(node,'change',async e=>{const input=e.currentTarget,files=Array.from(input.files);input.value='';if(files.length)await fn(input.multiple?files:files[0])});
 }
 function ask(message,title='更换项目',yes='继续'){
  if(currentPrompt)return Promise.resolve(false);
  const d=$('confirm');d.returnValue='';$('question').textContent=message;
  $('confirm-title').textContent=title;$('confirm-yes').textContent=yes;currentPrompt=true;
  return new Promise(resolve=>{d.addEventListener('close',()=>{currentPrompt=false;resolve(d.returnValue==='yes')},{once:true});d.showModal()})
 }
 const guard=async()=>!dirty||await ask('当前更改还未保存。继续会替换本页内容。需要保留时，请取消并先保存项目。');
 function dialog(title,html,init){
  const d=$('editor');
  $('dialog-body').innerHTML='<h2 id="dialog-title">'+esc(title)+'</h2>'+html;
  d.setAttribute('aria-labelledby','dialog-title');
  if(!d.open)d.showModal();init?.();return d;
 }
 function close(){$('editor').close()}
 act('dialog-close',close);
 function table(heads,rows,render=null,cls=''){
  return '<div class="scroll '+cls+'" tabindex="0"><table><thead><tr>'+heads.map(x=>'<th scope="col">'+esc(x)+'</th>').join('')+'</tr></thead><tbody>'+
   rows.map((row,i)=>'<tr>'+row.map((v,j)=>'<td>'+(render?.(v,i,j)??esc(v))+'</td>').join('')+'</tr>').join('')+
   (!rows.length?'<tr><td class="empty" colspan="'+heads.length+'">没有符合条件的记录</td></tr>':'')+'</tbody></table></div>'
 }
 function opts(pairs,selected){
  return pairs.map(item=>{const [value,text]=Array.isArray(item)?item:[item,item];return '<option value="'+esc(value)+'"'+(String(value)===String(selected)?' selected':'')+'>'+esc(text)+'</option>'}).join('')
 }
 function metrics(entries){return '<div class="metrics">'+entries.map(([label,num,unit])=>'<div><span>'+esc(label)+'</span><strong>'+esc(num)+'</strong>'+(unit?' <small>'+esc(unit)+'</small>':'')+'</div>').join('')+'</div>'}
 function showPrint(html,css=''){
  $('printout').innerHTML='<style media="print">'+css+'</style>'+html;
  document.body.classList.add('printing');
  window.addEventListener('afterprint',()=>{document.body.classList.remove('printing');$('printout').replaceChildren()},{once:true});
  window.print()
 }
 function include(path){return new Promise((resolve,reject)=>{
  const tag=document.createElement('script');tag.src=path;tag.onload=()=>resolve();tag.onerror=()=>reject(Error('模块载入失败，请刷新页面或确认离线文件完整。'));document.head.append(tag)
 })}
 function style(path){const tag=document.createElement('link');tag.rel='stylesheet';tag.href=path;document.head.append(tag)}
 function transfer(dest,data){
  const plotting=dest==='plot'&&['scatter','groups','correlation','pca','expression'].includes(data?.kind);
  check(plotting||products.some(p=>p.key===dest),'无法识别目标工作区。');
  const payload=JSON.stringify({time:Date.now(),from:key,dest,data,demo});
  check(payload.length<3000000,'一次传递的内容过大。请导出文件后在目标工具里打开。');
  const handle=id();const url=new URL(plotting?'../../visualization/plot.html':'index.html',location.href);url.searchParams.set(plotting?'kind':'space',plotting?data.kind:dest);url.hash='open='+handle;
  const win=window.open('about:blank','_blank');check(win,'请允许本机页面打开新标签页，或先导出文件。');
  try{
   win.opener=null;
   win.sessionStorage.setItem('et.handoff.'+handle,payload);
   win.location.replace(url.href);
   notify('已在新标签页打开 '+(plotting?'统计图绘图室':products.find(p=>p.key===dest).name)+'，本页仍保留。')
  }catch{win.close();throw Error('新标签页没有足够的临时空间。请导出文件后在目标工具中导入。')}
 }
 function receive(){
  const token=location.hash.match(/^#open=([a-f0-9-]+)$/i)?.[1];
  if(!token)return;
  const store='et.handoff.'+token,raw=sessionStorage.getItem(store);
  sessionStorage.removeItem(store);history.replaceState(null,'',location.pathname+location.search);
  const msg=raw&&JSON.parse(raw);
  check(msg&&msg.dest===key&&products.some(p=>p.key===msg.from)&&Math.abs(Date.now()-msg.time)<300000,'这次传递已过期。请从原页面重新打开。');
  return msg;
 }
 async function begin(config){
  handlers=config;
  const replace=async (fn,isExample,note)=>{
   if(!await guard())return;
   await fn();demo=isExample;dirty=false;refreshState();notify(note);
  };
  act('example',()=>replace(config.example,true,'已载入演示项目。'));
  act('blank',()=>replace(config.blank,false,'已新建本地项目。'));
  act('load',()=>$('project-file').click());
  picked('project-file',async f=>{
   const doc=JSON.parse(await asText(f,80));check(doc?.format==='ExperiTome-project-1'&&doc.space===key&&doc.data,'请选择由 '+product.title+' 保存的项目。');
   await replace(()=>config.load(doc.data),doc.demo===true,'已打开项目。');
  });
  const snapshot=async()=>{
   const data=await config.save();
   check(data&&typeof data==='object','当前项目为空。');
   const date=new Date().toISOString();
   const text=JSON.stringify({format:'ExperiTome-project-1',space:key,time:date,demo,data});
   return {name:product.name+'-'+key+'-'+date.replace(/[:.]/g,'-').slice(0,19)+'.json',text}
  };
  act('save',async()=>{
   const file=await snapshot();
   check(new Blob([file.text]).size<=80*1048576,'项目超过 80 MB，无法在本工具完整重开。请分成较小项目。');
   download(file.name,file.text,'application/json');
   dirty=false;refreshState();notify('已请求下载项目。请确认文件已保存，项目包含当前输入。')
  });
  act('record',async()=>{
   const info=await config.summary();
   check(window.ExperiRecord,'记录模块未载入。');
   let assets=[],attachmentNote='项目可能包含原文、表格、备注与文件名，仅在勾选后附上。';
   try{
    const file=await snapshot();assets=[file];
    if(key==='image')attachmentNote='项目包含文件名、指纹、选区与显示设置，已有批次还会包含测量表与复核说明。重开本地图片时需要重新选择原件。';
    if(key==='visualization')attachmentNote='项目含所有面板原图、来源与图注，请核对后勾选。'
   }catch(e){notify('暂时仅能加入摘要。'+e.message,true)}
   window.ExperiRecord.capture({tool:product.name,assets,attachmentNote,title:info.title||product.title,context:(demo?'教学示例 · ':'')+info.context,source:entry,change:info.change||'',next:info.next||'',reason:info.reason||'',preview:info.preview||null})
  });
  try{
   const msg=receive();
   if(msg){
    check(config.receive,'这个工作区不支持此次传递。');
    await config.receive(msg.data,msg.from);demo=msg.demo===true;dirty=true;notify('来自 '+products.find(p=>p.key===msg.from).name+'。当前副本可单独编辑。')
   }else if(query.get('blank')==='1'){await config.blank();demo=false}
   else{await config.example();demo=true}
  }catch(e){await config.blank();demo=false;dirty=false;fail(e)}
  refreshState();root.setAttribute('aria-busy','false');
  document.querySelector('.main-head .actions').removeAttribute('inert');
  window.dispatchEvent(new Event('et-lab-ready'));
  window.addEventListener('beforeunload',e=>{if(dirty){e.preventDefault();e.returnValue=''}});
 }
 window.Lab={...ETData,$,root,product,query,on,act,safe,notify,fail,mark,own,setExample,ask,guard,dialog,close,opts,metrics,table,download,csv,json,asText,picked,include,style,transfer,showPrint,begin,
  get demo(){return demo},get dirty(){return dirty}};
 const run=safe(async()=>{style(key+'.css');await include(key+'.js')});
 run();
})();
