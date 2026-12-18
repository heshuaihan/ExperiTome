/* SPDX-License-Identifier: MIT. A portable, offline comparison for text review. */
((g)=>{
 'use strict';
 const D=g.ETData||(typeof require!=='undefined'?require('./core.js'):null);
 const {esc,check}=D;
 const fingerprint=doc=>D.hash(JSON.stringify(['ExperiProtocol-diff-1',doc.a,doc.b]));
 function validate(report,blocks){
  check(report?.format==='ExperiProtocol-comments-1'&&typeof report.reviewer==='string'&&report.reviewer.trim()&&report.reviewer.length<=100&&typeof report.fingerprint==='string'&&/^[0-9a-f]{64}$/.test(report.fingerprint),'请选择从离线审阅页下载的意见 JSON。');
  const seen=new Set();
  check(Array.isArray(report.notes)&&report.notes.length&&report.notes.length<=blocks.length,'没有可导入的意见。');
  for(const n of report.notes){
   check(n&&Number.isInteger(n.index)&&blocks[n.index]&&blocks[n.index].kind!=='same'&&!seen.has(n.index)&&typeof n.body==='string'&&n.body.trim()&&n.body.length<=2000,'批注位置或内容无效。');
   seen.add(n.index)
  }
  return {format:report.format,reviewer:report.reviewer,fingerprint:report.fingerprint,notes:report.notes.map(({index,body})=>({index,body}))}
 }
 // Runs inside the standalone document. It does not access any original project, file or network.
 function reviewPage(){
  const $=id=>document.getElementById(id);
  let changed=false;
  function collect(){
   return Array.from(document.querySelectorAll('textarea[data-chunk]')).map(t=>({index:Number(t.dataset.chunk),body:t.value.trim()})).filter(row=>row.body)
  }
  function status(){
   const n=collect().length;
   $('count').textContent='已写 '+n+' 条意见';$('save-replies').disabled=!n||!$('author').value.trim()
  }
  document.addEventListener('input',()=>{status();changed=true});
  window.addEventListener('beforeunload',e=>{if(changed&&collect().length){e.preventDefault();e.returnValue=''}});
  $('save-replies').onclick=()=>{
   const data={format:'ExperiProtocol-comments-1',fingerprint:document.body.dataset.digest,reviewer:$('author').value.trim(),notes:collect()};
   const a=document.createElement('a');
   a.download='ExperiProtocol-comments-'+data.fingerprint.slice(0,8)+'.json';
   const url=URL.createObjectURL(new Blob([JSON.stringify(data,null,2)],{type:'application/json'}));
   a.href=url;document.body.appendChild(a);a.click();a.remove();
   changed=false;setTimeout(()=>URL.revokeObjectURL(url),60000);
   $('count').textContent='已请求下载，请确认保存后再关闭。'
  };
  $('paper').onclick=()=>window.print();status()
 }
 function html(doc,blocks,fp,all,decisions){
  const clean=s=>esc(s).replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g,'');
  const cell=(name,text,at)=>'<div><small>'+clean(name)+(text.length?' · L'+(at+1)+(text.length>1?'–'+(at+text.length):''):'')+'</small><pre>'+(text.length?clean(text.join('\n')):'—')+'</pre></div>';
  const body=blocks.map((x,i)=>{
   if(x.kind==='same')return all?'<pre class="same">'+clean(x.a.join('\n'))+'</pre>':'';
   const hint=decisions?'<p>作者选择　'+({a:'保留原版',b:'采用修订'}[doc.review[i]?.pick]||'待定')+'　'+clean(doc.review[i]?.why||'')+'</p>':'';
   return '<section><div class="pair">'+cell(doc.aName,x.a,x.l)+cell(doc.bName,x.b,x.r)+'</div>'+hint+'<label>此处的意见<textarea data-chunk="'+i+'" maxlength="2000" rows="2" placeholder="写下建议或需要核实的地方"></textarea></label></section>'
  }).join('');
  return '<!doctype html><html lang="zh-Hans"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta http-equiv="Content-Security-Policy" content="default-src \'none\'; script-src \'unsafe-inline\'; style-src \'unsafe-inline\'; base-uri \'none\'; form-action \'none\'"><title>ExperiProtocol · '+clean(doc.title)+'</title>'+
   '<style>*{box-sizing:border-box}body{margin:0;background:#f5f7f4;color:#173d36;font:16px/1.65 system-ui,Microsoft YaHei,sans-serif;overflow-wrap:anywhere}main,footer>div{max-width:1040px;padding:1.4rem;margin:auto}main>strong,small{font-weight:650;color:#17675d}h1{font:600 clamp(1.6rem,4vw,2.6rem)/1.3 Georgia,serif}section{padding:1.2rem;background:white;border:1px solid #d8e4de;border-radius:1rem;margin:1rem 0;break-inside:avoid}.pair{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,22rem),1fr));gap:.85rem;margin-bottom:.85rem}.pair>div{padding:1rem;background:#f9f2eb;border-radius:.7rem}.pair>div+div{background:#eaf5f0}pre{white-space:pre-wrap;font:inherit;margin:.45rem 0 0}.same{color:#4b625b;margin:1rem}label{font-size:.93rem}input,textarea,button{border-radius:.5rem;padding:.58rem .8rem;font:inherit;color:inherit;border:1px solid #afc8c0}textarea{display:block;width:100%;margin:.3rem 0}footer{background:white;position:sticky;bottom:0;border-top:1px solid #d8e4de}footer>div{display:flex;gap:.75rem;align-items:center;flex-wrap:wrap;padding:.9rem 1.4rem}input{max-width:100%}button{background:#17675d;color:white;cursor:pointer}button:disabled{opacity:.5}#paper{background:white;color:#17675d}@media print{footer{position:static}button,output{display:none}textarea{height:auto;field-sizing:content}}</style></head>'+
   '<body data-digest="'+fp+'"><main><strong>ExperiProtocol　/　离线审阅</strong><h1>'+clean(doc.title||'未命名对照')+'</h1><p>'+clean(doc.aName)+' → '+clean(doc.bName)+'　·　'+(all?'包含上下文':'仅显示改动')+'　·　'+fp.slice(0,12)+'</p><p>逐段填写意见，再下载 JSON 交还给整理人。意见文件只含署名、原文指纹、段落编号和你填写的文字。页面离线工作，关闭前请确认文件已保存。</p>'+body+'</main>'+
   '<footer><div><input id="author" aria-label="署名或代号" placeholder="署名或代号" maxlength="100"><output id="count"></output><button id="save-replies" disabled>下载意见 JSON</button><button id="paper">打印</button></div></footer><script>('+reviewPage.toString()+')()</scr'+'ipt></body></html>'
 }
 const api={fingerprint,validate,html};
 if(typeof module!=='undefined'){module.exports=api;return}
 g.ETReview=api;
 const {$,act,picked,dialog,close,asText,download,mark,ask,csv,table}=Lab;
 api.bind=(doc,blocks,refresh)=>{
  const notes=doc.feedback||[],changes=blocks.filter(r=>r.kind!=='same').length;
  $('share-diff').disabled=$('comments-in').disabled=!changes;
  act('share-diff',()=>{
   dialog('给同行一份可批注的对照页','<div class="stack"><p>默认仅包含方法名、版本标识、行号和改动段落的两版原文。不会带上出处字段、历史快照或已有的同行意见。</p>'+
    '<label class="check"><input type="checkbox" id="full-context">附上未改动段落，包含两版完整原文</label><label class="check"><input type="checkbox" id="owner-reasons">附上我的选择与修改理由</label>'+
    '<p class="small">分享前请检查原文中的个人和项目信息。对方可离线批注并下载意见文件。收到 JSON 后，在相同两版原文中选择「导入意见」。</p>'+
    '<button class="primary" id="download-review">下载离线审阅页</button></div>');
   act('download-review',async()=>{
    const fp=await fingerprint(doc);
    download('ExperiProtocol-review-'+fp.slice(0,8)+'.html',html(doc,blocks,fp,$('full-context').checked,$('owner-reasons').checked),'text/html;charset=utf-8');close()
   })
  });
  act('comments-in',()=>$('review-file').click());
  picked('review-file',async f=>{
   const raw=JSON.parse(await asText(f,32));
   const fp=await fingerprint(doc);
   check(raw.fingerprint===fp,'两版原文的指纹不一致，请打开对应的版本或快照。意见未导入。');
   const incoming=validate(raw,blocks);
   check(notes.length<60,'本轮最多保存 60 份意见。');
   check(!notes.some(prev=>JSON.stringify(prev)===JSON.stringify(incoming)),'这份意见已经导入。');
   const button=$('comments-in');
   if(!await ask('将加入「'+incoming.reviewer+'」的 '+incoming.notes.length+' 条意见，保留自己的选择与理由。指纹仅核对两版内容，不能验证署名。','导入同行意见','加入意见'))return;
   if(!button?.isConnected||fp!==await fingerprint(doc))return;
   doc.feedback=[...notes,incoming];mark('已加入意见。请逐条核对，保存项目后可保留。');refresh()
  });
  if($('all-comments'))act('all-comments',()=>{
   const data=notes.flatMap(r=>r.notes.map(n=>[r.reviewer,n.index+1,n.body]));
   dialog('本轮同行意见','<div class="stack">'+table(['署名','段落','意见'],data)+'<button id="reply-table">意见表 CSV</button></div>');
   act('reply-table',()=>csv('ExperiProtocol-comments',[['reviewer','block','comment'],...data]))
  })
 }
})(globalThis);
