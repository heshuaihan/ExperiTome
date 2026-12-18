/* SPDX-License-Identifier: MIT. Exact reconciliation of a plate inventory with received files or matrix columns. */
((g)=>{
 'use strict';
 const D=g.ETData||(typeof require!=='undefined'?require('./core.js'):null);
 const {esc,check,parse,number,csvText}=D;
 const trim=s=>s.trim().normalize('NFC');
 function read(doc){
  check(doc&&['matrix','files'].includes(doc.type)&&typeof doc.name==='string'&&doc.name.length<=300&&typeof doc.text==='string'&&doc.text.length<=12000000,'清单项目无效。');
  if(!doc.text)return {names:[],values:null};
  if(doc.type==='files'){
   const names=doc.text.split(/\r?\n/).map(trim).filter(Boolean);
   check(names.length<=5000&&names.every(n=>n.length<=600),'文件名清单每项最多 600 字，最多 5,000 项。');
   return {names,values:null}
  }
  const values=parse(doc.text);
  check(values.heads.length>1,'第一列放行标识，后面至少要有一列测量值。');
  return {names:values.heads.slice(1),values}
 }
 function reconcile(positions,doc){
  const {names,values}=read(doc);
  const byWell=doc.by==='well';
  check(!byWell||doc.scope,'按孔位匹配时需要指定容器。');
  const inventory=positions.filter(x=>!doc.scope||doc.scope===x.box);
  const seen=new Map(),assigned=new Set(),buckets=new Map();
  for(const pos of inventory){
   const key=trim(byWell?pos.slot:pos.cell.name);
   if(!buckets.has(key))buckets.set(key,[]);
   buckets.get(key).push(pos)
  }
  const ids=names.map(n=>trim(doc.type==='files'?n.replace(/\.[^.]+$/,''):n));
  for(const id of ids)seen.set(id,(seen.get(id)||0)+1);
  const pairs=ids.map((id,i)=>{
   const candidates=buckets.get(id)||[],multiple=seen.get(id)>1;
   let reason='';
   if(multiple)reason='清单编号重复';
   if(!candidates.length)reason=reason?reason+'，库存未找到':'库存未找到';
   if(candidates.length>1)reason=reason?reason+'，库存多处':'库存多处';
   const record=reason?null:candidates[0];
   if(record)assigned.add(record);
   return {name:names[i],index:i+1,id,reason,record,candidates}
  });
  const unlinked=inventory.filter(x=>!assigned.has(x));
  return {values,pairs,unlinked,unique:pairs.filter(p=>p.record)}
 }
 function design(result){
  return [['column','group','bio_id'],...result.unique.map(x=>[x.name,x.record.cell.group,''])]
 }
 function transferMatrix(result,name){
  const {values,unique}=result;
  check(values&&unique.length,'请载入包含匹配样品的数值表。');
  const numeric=unique.filter(x=>values.rows.some(row=>number(row[x.index])!==null));
  check(numeric.length,'没有匹配的数值列，请核对列名和内容。');
  const rows=[values.heads,...values.rows].map(r=>[r[0],...numeric.map(x=>r[x.index])]);
  return {source:'inventory',label:name||'样品与测量表',unit:'',table:csvText(rows,false),design:design({unique:numeric}),excluded:result.pairs.length-numeric.length}
 }
 const api={read,reconcile,design,transferMatrix};
 if(typeof module!=='undefined'){module.exports=api;return}
 g.ETChecklist=api;
 const {$,act,on,opts,table,metrics,picked,asText,mark,own,csv,transfer,notify,ask}=Lab;
 const initial=()=>({type:'matrix',name:'',text:'',scope:'',by:'sample'});
 api.demo=()=>({...initial(),name:'教学测量表',text:'feature_id,S-001,S-002,S-003,S-004,Unlisted\nFeature A,1.3,1.6,1.9,2.3,0.2\nFeature B,0,4.8,5.2,5.9,4.9\nFeature C,3,3.2,NA,3.4,3.1\nFeature D,7.1,7.6,6.5,6.4,7.3',scope:'Plate A'});
 api.validate=x=>{
  if(x==null)return;
  check(typeof x.scope==='string'&&x.scope.length<=90&&['sample','well'].includes(x.by),'核对条件有误。');read(x)
 };
 api.render=(doc,rows)=>{
  const input=doc.listDraft??doc.received??initial();
  const valid=doc.boxes.some(b=>b.name===input.scope);
  const scope=valid?input.scope:'';
  const boxes=doc.boxes.map(b=>[b.name,b.name]);
  const panel=$('surface');
  panel.innerHTML='<div class="stack"><section class="panel stack dense"><div class="head"><h2>样品与文件核对</h2><div class="row"><button id="load-matrix" class="primary">读入测量表</button><input id="matrix-file" type="file" accept=".csv,.txt,.tsv" hidden><button id="load-list">读取一批文件名</button><input id="list-files" type="file" multiple hidden></div></div>'+
   '<p class="small">测量表第一列为行标识，后续列名对应样品编号或孔位。选择一批文件时只读取名称，去掉最后一个扩展名后匹配。区分大小写，保留前导零。这里不会移动或重命名文件。</p>'+
   '<div class="fields"><label>清单类型<select id="check-mode">'+opts([['matrix','测量表 · 看列名'],['files','文件名 · 每行一个']],input.type)+'</select></label><label>库存范围<select id="scope">'+opts([['','所有容器'],...boxes],scope)+'</select></label><label>匹配依据<select id="match-by">'+opts([['sample','样品编号'],['well','孔位']],input.by)+'</select></label></div>'+
   '<label>清单名称<input id="check-label" maxlength="300" value="'+esc(input.name)+'" placeholder="项目或批次"></label><label>清单内容<textarea rows="5" id="check-text" maxlength="12000000" spellcheck="false" placeholder="在此粘贴清单，或使用上方按钮选择文件">'+esc(input.text)+'</textarea></label>'+
   '<div class="head"><button id="check-run" class="primary">核对清单</button><button id="check-remove" class="sm">清空输入</button></div><p class="small">清单和草稿随项目一起保存，原始文件另存。只对一一对应的条目生成设计表，生物学样本编号由使用者填写。</p></section><div id="matches" class="stack"></div></div>';
  $('check-text').value=input.text;
  const hide=()=>{$('matches').replaceChildren()};
  let modified=!!doc.listDraft;
  for(const name of ['scope','match-by','check-mode','check-text','check-label'])on(name,'input',()=>{modified=true;doc.listDraft=current();hide();own('已暂存草稿，点击「核对清单」更新结果。')});
  act('load-list',()=>$('list-files').click());act('load-matrix',()=>$('matrix-file').click());
  const apply=(x,ownData=false)=>{
   const result=reconcile(rows,x);
   if(ownData)own('已核对。旧清单已替换，库存没有变化。');else if(modified)mark('已核对。库存没有变化。');
   doc.received=x;delete doc.listDraft;modified=false;
   $('check-label').value=x.name;$('check-mode').value=x.type;$('check-text').value=x.text;
   draw(result,x)
  };
  const current=()=>({type:$('check-mode').value,scope:$('scope').value,by:$('match-by').value,text:$('check-text').value,name:$('check-label').value});
  act('check-run',()=>{const x=current();check(x.text.trim(),'请先提供清单。');apply(x,modified)});
  const replace=async x=>{
   if(!panel.isConnected)return;
   read(x);
   if(($('check-text').value||doc.received)&&!await ask('将用所选清单替换当前输入及已核对的内容，孔板和库存不变。','替换清单','替换并核对'))return;
   apply(x,true)
  };
  picked('matrix-file',async f=>{const text=await asText(f,12);await replace({...current(),type:'matrix',name:f.name.slice(0,300),text})});
  picked('list-files',files=>{
   check(files.length<=5000&&files.every(f=>!/[\r\n]/.test(f.name)),'一次最多选择 5,000 份文件，且文件名不能包含换行。');
   return replace({...current(),name:'文件名清单',type:'files',text:files.map(f=>f.name).join('\n')})
  });
  act('check-remove',async()=>{
   if(!await ask('将从本项目移除核对清单，库存不变。','清空清单','清空'))return;
   delete doc.received;delete doc.listDraft;mark('清单已移除。');api.render(doc,rows)
  });
  function draw(result,x){
   const {pairs,unique,unlinked}=result;
   const head=['清单项','匹配值','核对结果','样品编号','容器','孔位','组别'];
   const data=pairs.map(p=>[p.name,p.id,p.reason||'一一对应',p.record?.cell.name||'',p.record?.box||'',p.record?.slot||'',p.record?.cell.group||'']);
   const missing=unlinked.map(u=>['','','库存未配对',u.cell.name,u.box,u.slot,u.cell.group]);
   const report=$('matches');
   report.innerHTML='<section class="panel stack dense"><div class="head"><h2>核对结果</h2><div class="row"><button id="report-match">明细 CSV</button><button id="groups-out">设计表 CSV</button>'+(x.type==='matrix'?'<button class="primary" id="to-analysis">探索已匹配列 ↗</button>':'')+'</div></div>'+
    metrics([['清单条目',pairs.length],['一一对应',unique.length],['清单待查',pairs.length-unique.length],['库存未配对',unlinked.length]])+
    '<p class="small">一一对应只表示标识相同。传给数据分析时保留行标识与已匹配的数值列，分组来自库存。不会自动把孔位或文件算成生物学样本。</p>'+
    table(head,data.slice(0,350),(v,i,j)=>j===2&&pairs[i].reason?'<span class="warn">'+esc(v)+'</span>':null)+
    '<details><summary>库存中未配对的位置 · '+unlinked.length+'</summary>'+table(head.slice(3),missing.slice(0,350).map(r=>r.slice(3)))+'</details>'+
    '<p class="small">每表预览前 350 条。下载明细保留所有行。</p></section>';
   $('groups-out').disabled=!unique.length;
   act('report-match',()=>csv('Reconciliation',[head,...data,...missing]));
   act('groups-out',()=>csv('Sample-design',design(result)));
   if(x.type==='matrix'){
    $('to-analysis').disabled=!unique.length;
    act('to-analysis',()=>transfer('analysis',transferMatrix(result,x.name)))
   }
  }
  if(input.scope&&!valid){notify('选定容器已变化，请重选范围并再次核对。',true);return}
  if(modified){notify('有未核对的清单草稿。请重新核对。');return}
  if(input.text)draw(reconcile(rows,input),input)
 };
})(globalThis);
