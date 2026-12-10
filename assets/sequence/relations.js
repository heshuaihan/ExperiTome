'use strict';
window.ExperiConstruct = function({current,change,locate,fork}) {
  const el=id=>document.getElementById('rel-'+id);
  const fmt=window.ExperiSequenceFiles;
  const form=el('form'), lib=el('record');
  const msg=value=>{el('status').textContent=value;};
  let choices=[],sourceRow=null,fileName='',epoch=0,loading=false,loaded=false,mappingId='';
  const submit=form.querySelector('button.sm-primary'), originalSubmit=submit.textContent, cancel=document.createElement('button');
  cancel.textContent='取消定位';cancel.type='button';cancel.hidden=true;submit.after(cancel);
  function resetForm(){
    ++epoch;mappingId='';sourceRow=null;fileName='';form.reset();cancel.hidden=true;submit.textContent=originalSubmit;
    for(const id of ['role','record','file','name','sample','source','sequence'])el(id).disabled=false;
  }
  cancel.onclick=()=>{resetForm();msg('');};
  function position(r,f){
    resetForm();mappingId=r.id;
    for(const id of ['role','name','sample','source','sequence'])el(id).value=r[id]||'';
    for(const id of ['role','record','file','name','sample','source','sequence'])el(id).disabled=true;
    if(f){el('start').value=f.parts[0][0];el('end').value=f.parts.at(-1)[1];el('strand').value=f.strand||1;}
    cancel.hidden=false;submit.textContent='保存模板位置';el('start').focus();
    msg('为「'+r.name+'」登记位置。起止同时留空可取消定位。');
  }
  for(const [role,label] of Object.entries(fmt.roles))el('role').add(new Option(label,role));
  function element(tag,text,cls){
    const n=document.createElement(tag);
    if(text!==undefined)n.textContent=text;
    if(cls)n.className=cls;
    return n;
  }
  async function records(){
    if(loaded||loading)return;
    loading=true;
    const owner=document.documentElement.dataset.audience==='owner';
    const groups=await Promise.allSettled(['plasmids','sequences'].map(async library=>{
      let state;
      if(owner){
        const response=await fetch('/api/library/'+library,{cache:'no-store'});
        if(!response.ok)throw Error('资料库读取失败');
        state=await response.json();
      }else state=JSON.parse(sessionStorage.getItem('experitome.records.v1.'+library)||'{"items":[]}');
      return state.items.filter(r=>!r.archived).flatMap(r=>{
        const fields=r.type==='引物对'?[['F',r.forward],['R',r.reverse]]:[['',r.sequence]];
        return fields.map(([arm,seq])=>({library,row:r,name:[r.name||r.gene,arm].filter(Boolean).join(' · '),seq:seq||''}));
      });
    }));
    choices=groups.flatMap(g=>g.status==='fulfilled'?g.value:[]);
    lib.replaceChildren(new Option('手动填写或打开文件',''),...choices.map((c,i)=>new Option(c.name+' · '+c.row.type,i)));
    loaded=groups.every(g=>g.status==='fulfilled');loading=false;
    if(!loaded)msg('部分资料库读取失败，可重新切换视图或手动添加。');
  }
  function roleFor(type){
    if(['引物对','单条引物'].includes(type))return 'primer';
    if(type==='质粒')return 'parent';
    if(type==='测序结果')return 'read';
    if(['质粒插入片段','扩增产物','合成片段','CDS'].includes(type))return 'insert';
    return 'reference';
  }
  lib.onchange=()=>{
    ++epoch;sourceRow=lib.value===''?null:choices[Number(lib.value)];fileName='';
    if(!sourceRow)return;
    const {row,seq,name}=sourceRow;
    el('role').value=roleFor(row.type);el('name').value=name;el('sample').value=row.sample||'';
    el('source').value=row.source||row.resultFile||'';el('sequence').value=seq.replace(/^>[^\n]*\n/,'').replace(/\s/g,'');
    fileName=row.resultFile||'';el('start').value=el('end').value='';msg('');
  };
  el('file').onchange=async e=>{
    const file=e.target.files[0], request=++epoch;e.target.value='';if(!file)return;
    try{
      const parsed=await fmt.read(file);if(request!==epoch)return;
      sourceRow=null;lib.value='';fileName=file.name;el('name').value=parsed.name;el('source').value=fileName;
      el('sample').value='';el('sequence').value=parsed.sequence;el('start').value=el('end').value='';
      msg('已读入 '+file.name+'，点击添加后保留序列快照。');
    }catch(err){msg(err.message);}
  };
  function inputSequence(){
    const seq=el('sequence').value.replace(/\s/g,'').toUpperCase();
    if(seq.length>300000||!/^[ACGTURYSWKMBDHVN]*$/.test(seq))throw Error('请输入一条核酸序列，最多 300,000 bp。');
    return seq;
  }
  el('find').onclick=()=>{
    try{
      const seq=inputSequence().replace(/U/g,'T'),doc=current(),n=doc.sequence.length;
      if(!seq||seq.length>n)throw Error('请提供长度不超过模板的关联序列。');
      const ref=doc.sequence.replace(/U/g,'T'), hay=doc.topology==='circular'?ref+ref.slice(0,seq.length-1):ref;
      const hits=[];
      for(const [strand,word] of [[1,seq],[-1,fmt.revcomp(seq)]]){
        let p=hay.indexOf(word);
        while(p>=0 && p<n && hits.length<6){hits.push({a:p+1,b:(p+seq.length-1)%n+1,strand});p=hay.indexOf(word,p+1);}
      }
      el('start').value=el('end').value='';
      if(hits.length===1){
        const h=hits[0];el('start').value=h.a;el('end').value=h.b;el('strand').value=h.strand;msg('唯一完全匹配 · '+h.a+'–'+h.b+' bp。');
      }else msg(hits.length?'匹配不唯一，请核对方向与位置：'+hits.slice(0,5).map(h=>h.a+'–'+h.b+(h.strand===1?' (+)':' (−)')).join('，'):'未找到全长完全匹配；可登记为未定位，或填写已知区间。');
    }catch(err){msg(err.message);}
  };
  form.onsubmit=e=>{
    e.preventDefault();
    try{
      const doc=current(),seq=inputSequence(),name=el('name').value.trim(),role=el('role').value;
      if(!name)throw Error('请输入名称。');
      if(!mappingId && doc.relations.length>=250)throw Error('构建关联已达上限。');
      if(!mappingId && doc.relations.reduce((sum,r)=>sum+r.sequence.length,0)+seq.length>16000000)throw Error('关联序列总量超过 16 Mb，请用来源记录代替较大的快照。');
      if(role==='primer' && seq.length>5000)throw Error('引物长度超过 5,000 bp。');
      const a=el('start').valueAsNumber,b=el('end').valueAsNumber,strand=Number(el('strand').value),n=doc.sequence.length;
      const mapped=Boolean(el('start').value||el('end').value);
      if(mapped && (![a,b].every(p=>Number.isInteger(p)&&p>=1&&p<=n)||(doc.topology!=='circular' && a>b)))throw Error('请核对模板起止位置。');
      const existing=mappingId?doc.features.find(f=>f.relationId===mappingId):null;
      if(mapped && !existing && doc.features.length>=4000)throw Error('标注数量已达上限。');
      const id=mappingId||crypto.randomUUID(),row=sourceRow?.row;
      const r={id,role,name,sequence:seq,sample:el('sample').value.trim(),source:el('source').value.trim(),file:fileName,
        library:sourceRow?.library||'',recordId:row?.id||'',version:row?.version||0};
      if(!mappingId)doc.relations.push(r);
      const unchanged=existing && a===existing.parts[0][0] && b===existing.parts.at(-1)[1];
      if(mappingId && existing)doc.features=doc.features.filter(f=>f!==existing);
      if(mapped)doc.features.push({name:existing?.name||name,type:existing?.type||(role==='primer'?'primer_bind':'misc_feature'),parts:unchanged?existing.parts:fmt.ranges(a,b,n,doc.topology==='circular'),strand,
        color:existing?.color||(role==='primer'?'#8447a3':role==='read'?'#416e9c':'#558661'),relationId:id,...(role==='primer'&&seq?{oligo:seq}:{})});
      const wasMapping=Boolean(mappingId);resetForm();change();
      msg((wasMapping?'已更新「':'已关联「')+name+'」'+(mapped?'，已标出模板位置。':'，尚未定位到模板。'));
    }catch(err){msg(err.message);}
  };
  function render(){
    const doc=current(),board=el('board');
    el('summary').textContent=doc.name+' · '+doc.relations.length+' 条关联';
    board.replaceChildren();
    const groups=[['亲本与参考',['parent','reference']],['构建材料',['primer','insert','other']],['测序证据',['read']]];
    for(const [label,roles] of groups){
      const group=element('section',undefined,'rel-group'),list=doc.relations.filter(r=>roles.includes(r.role));
      group.append(element('h4',label+' · '+list.length));
      if(!list.length)group.append(element('p','尚无记录','rel-muted'));
      for(const r of list){
        const item=element('article'),fIndex=doc.features.findIndex(f=>f.relationId===r.id),f=doc.features[fIndex];
        item.append(element('strong',r.name),element('small',[fmt.roles[r.role],r.sequence.length?r.sequence.length+' bp':'仅记录来源',r.version?'v'+r.version:''].filter(Boolean).join(' · ')));
        if(r.sample||r.source||r.file)item.append(element('p',[r.sample,r.source,r.file!==r.source?r.file:''].filter(Boolean).join(' · ')));
        if(f){
          const jump=element('button',f.parts.map(p=>p.join('–')).join(', ')+' bp '+(f.strand===-1?'←':'→'));
          jump.type='button';jump.onclick=()=>locate(fIndex);item.append(jump);
          if(r.role==='read' && r.sequence && f.strand){
            let local=f.parts.map(([a,b])=>doc.sequence.slice(a-1,b)).join('');
            if(f.strand<0)local=fmt.revcomp(local);
            const diff=local.length===r.sequence.length?[...local].reduce((k,v,i)=>k+(v.replace('U','T')!==r.sequence[i].replace('U','T')),0):null;
            item.append(element('small',diff===null?'读段与区间长度不同，待复核':'逐位比较：'+diff+' 处字符差异 / '+local.length+' bp'));
          }
        }else item.append(element('small','未定位到当前模板'));
        const more=element('details');more.append(element('summary','记录详情'));
        const place=element('button',f?'调整模板位置':'标记模板位置');place.type='button';place.onclick=()=>position(r,f);more.append(place);
        if(r.recordId)more.append(element('small','来源记录 '+r.recordId+' · 保存时版本 '+r.version));
        if(r.sequence)more.append(element('code',r.sequence));
        const remove=element('button','移除关联');remove.type='button';
        remove.onclick=()=>{if(confirm('从当前构建移除该关联及其位置标注？')){doc.relations=doc.relations.filter(x=>x.id!==r.id);doc.features=doc.features.filter(x=>x.relationId!==r.id);if(mappingId===r.id)resetForm();change();}};
        more.append(remove);item.append(more);group.append(item);
      }
      if(roles.includes('primer')){
        const features=doc.features.map((f,index)=>({f,index})).filter(({f})=>f.type==='primer_bind' && !f.relationId);
        if(features.length){
          const details=element('details');details.append(element('summary','模板已有引物标注 · '+features.length));
          for(const {f,index} of features){
            const jump=element('button',f.name+' · '+f.parts.map(p=>p.join('–')).join(', ')+' bp');
            jump.type='button';jump.onclick=()=>locate(index);details.append(jump);
          }
          group.append(details);
        }
      }
      board.append(group);
    }
  }
  el('fork').onclick=()=>{const name=prompt('新构建名称',current().name+' · 构建副本');if(name?.trim())fork(name.trim().slice(0,200));};
  return {render,records,reset(){resetForm();msg('');}};
};