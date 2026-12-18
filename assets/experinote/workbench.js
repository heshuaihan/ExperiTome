/* SPDX-License-Identifier: MIT */
(()=>{
  'use strict';
  const D=ResearchBook,$=id=>document.getElementById(id);
  const portable=document.documentElement.hasAttribute('data-portable');
  const store='experitome.workbench.v1',queue='experitome.capture.queue.v1',base=new URL('../../',location.href);
  let records=[],active='',archived=false,selected=new Set(),volatile=false,dirty=false,delay=0,serial=0,readFailed=false;
  const templates={
    lab:['实验记录','观察与做法','判断与限制','接下来'],
    paper:['文献笔记','出处与要回答的问题','证据、适用范围与疑点','准备核对的原表或方法'],
    compare:['方法比较','原方法和本次改动','改动理由及影响','复核安排'],
    daily:['日报','今天完成了什么','遇到的问题','明天优先做'],
    weekly:['周报','本周进展与依据','仍需讨论','下周计划']
  };
  const current=()=>records.find(r=>r.id===active);
  const get=id=>records.find(r=>r.id===id);
  const title=r=>r.title.trim()||'无标题记录';
  const stamp=s=>{const date=new Date(s);return Number.isFinite(+date)?date.toLocaleString('zh-CN',{month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit'}):''};
  const node=(tag,text,cls)=>{const el=document.createElement(tag);if(text!=null)el.textContent=text;if(cls)el.className=cls;return el};
  const button=(s,click,cls,id)=>{const el=node('button',s,cls);el.type='button';el.onclick=click;if(id)el.id=id;return el};
  const small=(s)=>node('p',s,'hint');
  function label(name,input){const el=node('label',name);el.append(input);return el}
  function check(text,on,callback,id){
    const lab=node('label','','check'),box=node('input');box.type='checkbox';box.checked=on;if(id)box.id=id;
    box.onchange=()=>callback(box.checked);lab.append(box,document.createTextNode(text));return lab;
  }
  function info(text,bad=false){
    const el=$('message');el.classList.toggle('error',bad);el.textContent=text;el.hidden=!text;
    clearTimeout(delay);if(!bad&&text)delay=setTimeout(()=>{el.hidden=true},7200);
  }
  function status(text){$('persistence').textContent=text}
  function modal(header,wide=false){
    $('content').replaceChildren();$('actions').replaceChildren();$('warning').hidden=true;$('heading').textContent=header;
    $('panel').classList.toggle('wide',wide);if(!$('panel').open)$('panel').showModal();
    $('panel').scrollTop=0;return $('content');
  }
  const close=()=>$('panel').close();
  $('close').onclick=close;
  $('panel').onclose=()=>{if(!$('panel').open){$('content').replaceChildren();$('actions').replaceChildren()}};
  function warn(e){$('warning').textContent=e.message||String(e);$('warning').hidden=false}
  function action(name,cb,id,cls='primary'){
    const b=button(name,async()=>{
      if(b.disabled)return;b.disabled=true;
      try{await cb()}catch(e){if($('panel').open)warn(e);else info(e.message,true)}finally{b.disabled=false}
    },cls,id);$('actions').append(b);return b;
  }
  function downloadable(body,name,type){
    const blob=body instanceof Blob?body:new Blob([body],{type});
    const a=node('a');a.href=URL.createObjectURL(blob);a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000)
  }
  function persist(){
    if(volatile||readFailed){status('内存模式 · 请备份');return false}
    try{
      if(!records.length)sessionStorage.removeItem(store);
      else sessionStorage.setItem(store,JSON.stringify({...D.serialize(records),active,selected:[...selected],dirty}));
      status(dirty?'本页暂存 · 待备份':'仅当前标签页');
      return true;
    }catch{
      status('暂存失败 · 请备份');
      info('记录仍在内存中，标签页暂存空间不足或不可用。请先备份，再离开页面。',true);
      return false;
    }
  }
  function update(){dirty=true;serial++;persist()}
  function load(){
    try{
      const raw=sessionStorage.getItem(store);
      if(raw){
        const state=JSON.parse(raw);records=D.parse(state);
        active=state.active;selected=new Set((state.selected||[]).filter(id=>get(id)));dirty=!!state.dirty;
        if(!current())active=records[0]?.id||'';
        archived=!!current()?.archived;
      }
    }catch{readFailed=true;info('无法读取此页的旧草稿，已停止覆盖暂存。请保留页面并使用备份文件打开。',true)}
  }
  function merge(items){
    const res=D.merge(records,items);records=res.records;
    if(res.added){resetFilter();active=records[0].id;archived=records[0].archived;dirty=true;serial++}
    return res;
  }
  function incoming(){
    let added;
    try{
      const raw=sessionStorage.getItem(queue);if(!raw||raw==='[]')return;
      const items=D.parse({format:D.format,records:JSON.parse(raw)});
      if(!items.length)return;
      added=merge(items);
      if(persist())sessionStorage.removeItem(queue);
      if(added.added)info('已带入 '+added.added+' 条工具记录。'+(added.conflicts?'不同版本已保留为副本。':'')+(volatile?'当前是内存模式，原工具暂存仍保留。':'关闭前请备份。'));
    }catch(e){info('工具暂存尚未读取。'+e.message,true)}
  }
  const projectOf=r=>r.project.trim()||'未分组';
  // The date index is deliberately transient. Reading a backup here neither
  // imports it nor puts its unlocked contents in the tab's draft.
  const matchText=s=>String(s??'').normalize('NFKC').toLocaleLowerCase();
  const tokens=s=>matchText(s).trim().split(/\s+/).filter(Boolean);
  const searchText=r=>matchText([r.title,r.date,r.tool,r.project,r.tags,r.context,r.change,r.reason,r.next,r.source,
    ...r.assets.map(f=>f.name)].join('\n'));
  function projectChoices(rows,first=''){
    const select=node('select');
    select.append(new Option('全部项目',''));
    for(const project of [...new Set(rows.map(projectOf))].sort((a,b)=>a.localeCompare(b,'zh')))
      select.add(new Option(project,project));
    if([...select.options].some(o=>o.value===first))select.value=first;
    return select;
  }
  function weekRange(){
    const d=new Date();d.setDate(d.getDate()-((d.getDay()+6)%7));const start=D.localDate(d);
    d.setDate(d.getDate()+6);return [start,D.localDate(d)];
  }
  function timeIndex(backups=null){
    const files=backups||[{file:'',rows:records}];
    const host=modal(backups?'只读查看备份':'时间轴与对照',true);
    const rows=files.flatMap(({file,rows})=>rows.map(r=>({r,file}))).sort((a,b)=>
      b.r.date.localeCompare(a.r.date)||b.r.updated.localeCompare(a.r.updated));
    const project=projectChoices(rows.map(x=>x.r),backups?'':$('project-filter').value);
    project.id='index-project';
    const a=node('input'),b=node('input');a.type=b.type='date';a.id='index-from';b.id='index-to';
    const find=node('input');find.type='search';find.placeholder='标题、正文、方法编号、标签或附件名';
    find.id='index-query';find.autocomplete='off';find.value=backups?'':$('query').value;
    const filters=node('div',null,'index-filters');
    filters.append(label('项目',project),label('从',a),label('至',b));
    const stats=small(''),time=node('div',null,'time-index'),tray=node('div',null,'index-tray');
    const tick=check('包含已归档',!!backups||archived,()=>filter(),'index-archived');
    const prev=check('搜索保留的文字版本',false,()=>filter(),'index-versions');
    const switches=node('div',null,'bar');
    switches.append(tick,prev,button('本周',()=>{[a.value,b.value]=weekRange();filter()},'sub','index-week'),
      button('全部日期',()=>{a.value=b.value='';filter()},'sub','index-clear'));
    const about=backups?'只在本页查看 '+files.length+' 份备份，可对照同一记录在不同文件里的内容。关闭后不导入。':'勾选任意两条记录并排查看。关键词可跨正文、原始摘录和附件名匹配。';
    host.append(small(about),filters,label('查找',find),switches,stats,tray,time);
    const picked=new Set(),cache=new Map();
    let results=[],limit=50;
    function jump(row){if(!backups){close();choose(row.r)}}
    function review(pair){
      const content=node('div',null,'index-review'),sections=[
        ['title','标题'],['date','日期'],['project','项目'],['tool','来源工具'],['tags','标签'],
        ['context','原始摘录'],['change','做法与观察'],['reason','判断与限制'],['next','下一步'],
        ['source','来源页'],['assets','附件名称'],['versions','文字版本数']];
      const value=(r,k)=>k==='assets'?r.assets.map(x=>x.name).join('\n'):k==='versions'?String(r.history.length):r[k];
      const pairView=pair.length===2;
      const heading=node('div',null,pairView?'compare-text':'');
      for(const row of pair){
        const box=node('div');box.append(node('h3',title(row.r)),small(row.file||row.r.date+' · '+projectOf(row.r)));
        if(!backups)box.append(button('打开这条记录',()=>jump(row),'sub'));
        heading.append(box);
      }
      content.append(heading);
      let changes=0;
      for(const [k,name] of sections){
        const values=pair.map(x=>value(x.r,k)||'');
        if(values.every(x=>!x))continue;
        const different=pairView&&values[0]!==values[1];
        const section=node('section',null,different?'index-changed':'');
        const row=node('div',null,different?'compare-text':'');
        section.append(node('h3',name+(different?' · 不同':'')),row);
        if(different)changes++;
        for(const v of different?values:[values[0]])row.append(node('pre',v||'（空白）'));
        content.append(section);
      }
      if(pairView)content.prepend(small('共 '+changes+' 个字段不同。仅比较所列文字、文件名和版本数量，不比较附件内容。'));
      else if(pair[0].r.history.length){
        const details=node('details');details.append(node('summary','查阅保留的文字版本'));
        for(const v of pair[0].r.history){
          const old=node('details');old.append(node('summary',stamp(v.saved)+' · '+(v.title||'无标题')));
          for(const [k,name] of sections)if(D.editable.includes(k)&&v[k])old.append(small(name),node('pre',v[k]));
          details.append(old);
        }
        content.append(details);
      }
      const prior=$('panel').scrollTop;
      const exit=button('← 回到时间轴',()=>{
        content.remove();[...host.children].forEach(x=>x.hidden=false);
        $('actions').hidden=false;$('panel').scrollTop=prior;
      },'sub','index-back');
      content.prepend(exit);
      [...host.children].forEach(x=>x.hidden=true);host.append(content);
      $('panel').scrollTop=0;exit.focus({preventScroll:true});
    }
    const compare=button('并排对照',()=>review([...picked]),'primary','index-compare');
    function updateTray(){
      compare.disabled=picked.size!==2;
      tray.replaceChildren(compare,small('已选 '+picked.size+' / 2'));
      for(const row of picked)tray.append(button(title(row.r)+' ×',()=>{picked.delete(row);paint()},'mini'));
      for(const x of time.querySelectorAll('input[type=checkbox]'))x.disabled=picked.size===2&&!x.checked;
    }
    function paint(){
      time.replaceChildren();
      let last='';
      for(const {row,history} of results.slice(0,limit)){
        const r=row.r;
        if(last!==r.date){last=r.date;time.append(node('h3',r.date))}
        const line=node('div',null,'time-point');
        const select=check('对照',picked.has(row),on=>{on?picked.add(row):picked.delete(row);updateTray()});
        const view=button('',()=>review([row]),'index-point');
        view.append(node('strong',title(r)),small([projectOf(r),r.tool,r.archived?'已归档':'',row.file,history?'命中保留版本':''].filter(Boolean).join(' · ')));
        const excerpt=(r.change||r.reason||r.context).trim();
        if(excerpt)view.append(node('span',excerpt.slice(0,94)+(excerpt.length>94?'…':'')));
        line.append(select,view);
        if(!backups)line.append(button('打开',()=>jump(row),'sub'));
        time.append(line);
      }
      if(results.length>limit)time.append(button('再显示 50 条',()=>{limit+=50;paint()},'sub'));
      updateTray();
    }
    function filter(){
      const terms=tokens(find.value);
      const includeOld=prev.querySelector('input').checked;
      results=[];limit=50;
      for(const row of rows){
        const r=row.r;
        if((project.value&&projectOf(r)!==project.value)||(a.value&&r.date<a.value)||(b.value&&r.date>b.value)||
           (r.archived&&!tick.querySelector('input').checked))continue;
        if(!cache.has(r))cache.set(r,searchText(r));
        const body=cache.get(r);
        const missing=terms.filter(term=>!body.includes(term));
        if(missing.length&&(!includeOld||!r.history.some(v=>{
          const old=matchText(D.editable.map(k=>v[k]).join('\n'));
          return missing.every(x=>old.includes(x));
        })))continue;
        results.push({row,history:!!missing.length});
      }
      stats.textContent=a.value&&b.value&&a.value>b.value?'开始日期晚于结束日期。':
        results.length?'找到 '+results.length+' 条记录，分布在 '+new Set(results.map(x=>x.row.r.date)).size+' 天。':'没有符合这些条件的记录。';
      paint();
    }
    for(const el of [a,b,find,project])el.oninput=filter;
    filter();
  }
  $('time-index').onclick=()=>timeIndex();

  function resetFilter(){$('query').value='';$('project-filter').value='';archived=false}
  function listProjects(){
    const s=$('project-filter'),old=s.value;
    const all=[...new Set(records.map(projectOf))].sort((a,b)=>a.localeCompare(b,'zh'));
    s.replaceChildren(new Option('全部项目',''),...all.map(k=>new Option(k,k)));s.value=all.includes(old)?old:'';
    $('projects').replaceChildren(...all.filter(x=>x!=='未分组').map(k=>new Option(k,k)));
  }
  function visible(){
    const filter=$('project-filter').value,terms=tokens($('query').value);
    return records.filter(r=>r.archived===archived&&(!filter||projectOf(r)===filter)&&(!terms.length||
      terms.every(t=>searchText(r).includes(t))))
      .sort((a,b)=>b.date.localeCompare(a.date)||b.updated.localeCompare(a.updated));
  }
  function list(){
    const rows=visible(),place=$('entries');place.replaceChildren();
    $('show-archive').textContent=archived?'回到记录':'已归档';
    $('total').textContent=(archived?'已归档 ':'')+rows.length+' 条';
    if(!rows.length){place.append(small(records.length?'此筛选下没有记录。':'新建记录，或导入工具生成的 JSON。'));return}
    for(const r of rows){
      const el=button('',()=>choose(r),'entry');
      el.append(node('span',title(r)),node('small',r.date+'　'+(r.tool==='ExperiNote'?projectOf(r):r.tool)));
      el.setAttribute('aria-current',String(r.id===active));el.title=[title(r),projectOf(r),r.tags].join(' · ');place.append(el)
    }
  }
  function choose(r){
    if(!r)return;active=r.id;
    if(!visible().some(x=>x.id===active)){resetFilter();archived=r.archived}
    persist();render();
    if(innerWidth<761||scrollY>80)$('book').scrollIntoView({block:'start'});
  }
  function validSource(path){
    if(!path||portable||!/^([A-Za-z0-9_-]+\/)+[^?#]*\.html(?:[?#].*)?$/.test(path))return '';
    try{
      const u=new URL(path,base);
      if(u.origin!==base.origin||!u.pathname.startsWith(base.pathname)||/[\\\r\n]/.test(path))return '';
      if(!/^(analysis|visualization|tools|protocols|sequence|assets|data|image|pathway)\//.test(u.pathname.slice(base.pathname.length)))return '';
      return u.href;
    }catch{return ''}
  }
  // A link is explicit. Matching dates, tags or projects never create edges.
  function related(a,b){return a.links.includes(b.id)||b.links.includes(a.id)}
  function localGraph(record,items){
    const map=$('link-map');map.replaceChildren();map.hidden=!items.length;
    if(!items.length)return;
    const nearby=items.slice(0,6),rows=[record,...nearby];
    const points=nearby.length===1?[[25,48],[75,48]]:
      nearby.length===2?[[50,21],[24,71],[76,71]]:
      [[50,48],...nearby.map((_,i)=>{
        const a=2*Math.PI*i/nearby.length-Math.PI/2;
        return [50+34*Math.cos(a),48+36*Math.sin(a)];
      })];
    map.dataset.size=String(nearby.length);
    const ns='http://www.w3.org/2000/svg',edges=document.createElementNS(ns,'svg');
    edges.setAttribute('aria-hidden','true');
    map.append(edges);
    for(let i=0;i<rows.length;i++){
      const row=rows[i];
      for(let j=0;j<i;j++){
        if(!related(row,rows[j]))continue;
        const line=document.createElementNS(ns,'line');
        for(const [k,v] of Object.entries({x1:points[i][0],y1:points[i][1],x2:points[j][0],y2:points[j][1]})){
          line.setAttribute(k,v+'%');
        }
        line.setAttribute('class',j?'peer':'direct');
        edges.append(line);
      }
      const item=i?button('',()=>openLinked(row),'map-item'):node('span','','map-item center');
      const label=i?title(row):'当前笔记';
      item.title=title(row);
      item.append(node('span',label));
      item.style.left=points[i][0]+'%';item.style.top=points[i][1]+'%';
      map.append(item);
    }
  }
  function openLinked(other){
    choose(other);
    $('title').focus({preventScroll:true});
  }
  function showLinks(r){
    const box=$('connections');box.replaceChildren();
    const items=r?records.filter(x=>x.id!==r.id&&related(r,x)):[];
    localGraph(r,items);
    $('link-key').hidden=!items.length;
    $('link-count').textContent=items.length>6?'图示 6 条，共 '+items.length+' 条':items.length+' 条';
    for(const other of items){
      const outgoing=r.links.includes(other.id),incoming=other.links.includes(r.id);
      const direction=outgoing&&incoming?'双向':outgoing?'链接到':'反向链接';
      const b=button('',()=>openLinked(other),'mini note-ref');
      b.append(node('span',title(other)),node('small',direction+(other.archived?' · 已归档':'')));
      box.append(b);
    }
    if(!items.length)box.append(small('点「关联」连接两条笔记，或在另一条笔记中链接到这里。'));
  }
  function visuals(r){
    const shelf=$('plate');shelf.replaceChildren();shelf.hidden=true;
    if(!r)return;
    const shifted=r.demo==='fields-shifted',x=shifted?302:312;
    const add=(url,caption,teaching=false)=>{
      const openView=()=>{
        const host=modal('查看图像',true);
        host.append(node('h3',caption),picture(true));
        if(teaching)host.append(small('教学读数区宽 124 像素，高 104 像素，左上角在 ('+x+', 124)。三幅图来自同一幅合成底图。'));
        else host.append(small('预览来自当前记录的附件。汇报默认不包含图像。'));
      };
      function picture(big){
        const img=node('img');img.src=url;img.alt=caption;
        img.className=big?'attachment-full':'';
        if(!teaching)return img;
        const panel=node('canvas');panel.width=640;panel.height=384;panel.setAttribute('role','img');panel.setAttribute('aria-label',caption);
        if(big)panel.className='attachment-full';
        const paint=()=>{
          const ctx=panel.getContext('2d');
          ctx.drawImage(img,0,0);ctx.lineWidth=big?3:5;ctx.strokeStyle='#ffc36b';ctx.strokeRect(x,124,124,104);
        };
        if(img.complete&&img.naturalWidth)paint();else img.onload=paint;
        return panel;
      }
      const b=button('',openView);b.append(picture(false),document.createTextNode(caption));b.title=caption;shelf.append(b);shelf.hidden=false;
    };
    if(r.demo==='fields'||shifted)for(const [idx,n] of (shifted?['49.1','83.7','38.1']:['47.9','81.6','42.1']).entries())add($('demo-field-'+(idx+1)).src,'图 '+(idx+1)+' · '+n,true);
    for(const f of r.assets)if(f.base64)add('data:'+f.mime+';base64,'+f.base64,f.name==='Figure-preview.png'?'图像预览 · 点击放大':f.name);
  }

  function assets(r){
    visuals(r);
    const pane=$('attachments');pane.replaceChildren();
    for(const [index,f] of (r?.assets||[]).entries()){
      if(f.base64&&f.name!=='Figure-preview.png'){
        const img=node('img',null,'thumb');img.alt=f.name;img.src='data:'+f.mime+';base64,'+f.base64;img.loading='lazy';pane.append(img);
      }
      pane.append(button(f.name+' ↓',()=>downloadable(f.base64?D.bytes(f.base64):f.text,f.name,f.mime||'text/plain;charset=utf-8'),'mini'));
      const route=window.ExperiProjects?.identify(f);
      if(route&&!portable){
        if(volatile||readFailed){
          pane.append(small('当前仅保留在内存中，请下载附件后在对应工具中打开。'));
        }else{
          const resume=button('重开'+route.label+' →',()=>{
            if(volatile||readFailed||!persist()){
              info('本页未暂存。请先保留备份，或下载附件后手动打开。',true);return;
            }
            try{window.ExperiProjects.open(r,index)}
            catch(e){info(e.message||'无法带入工具。请下载附件后打开。',true)}
          },'mini resume-project');
          resume.title='在同一标签页打开 '+f.name+'，原记录保留';
          pane.append(resume);
        }
      }
    }
    if(!r?.assets.length)pane.append(small('项目 JSON、数据表、文本或小图。'));
  }
  function refreshSelection(){
    const r=current(),place=$('selection');place.replaceChildren();
    $('selected').textContent=selected.size+' 条';$('include').checked=selected.has(r?.id);$('include').disabled=!r;
    for(const id of selected){const item=get(id);if(item)place.append(button(title(item),()=>choose(item),'mini'))}
  }
  function revise(r,snap){
    const host=modal('对照文字版本',true);
    host.append(small('保存于 '+stamp(snap.saved)+'。原始摘录、关联和附件保持不变。'));
    for(const k of D.editable){
      const text={title:'标题',date:'日期',tags:'标签',project:'项目',change:'做法与观察',reason:'理由与限制',next:'下一步'};
      if(snap[k]===r[k]&&!snap[k])continue;
      const differs=snap[k]!==r[k];
      host.append(node('h3',text[k]+(differs?' · 已修改':'')));
      if(!differs){host.append(node('pre',snap[k]));continue}
      const pair=node('div',null,'compare-text');
      for(const [when,body] of [['保留版本',snap[k]],['现在',r[k]]]){
        const side=node('div');side.append(small(when),node('pre',body||'（空白）'));pair.append(side)
      }
      host.append(pair);
    }
    action('恢复文字并保留当前版本',()=>{if(r.history.length>=800)throw Error('文字版本已满，请另存为新记录再修改。');r.history.unshift(D.version(r));Object.assign(r,D.fields(snap));r.updated=D.now();update();render();close()},'restore-version');
  }
  function versions(r){
    const place=$('versions');place.replaceChildren();$('changes').textContent=(r?.history.length||0)+' 版';
    for(const v of r?.history||[])place.append(button(stamp(v.saved)+' · '+title(v),()=>revise(r,v),'mini'));
    if(!r?.history.length)place.append(small('点击“保留此版”，以后可对照或恢复当时的文字。'));
  }
  function render(){
    const r=current();listProjects();list();refreshSelection();assets(r);versions(r);showLinks(r);
    $('welcome').hidden=!!r;$('editor').hidden=!r;
    $('template-rail').hidden=!!r;
    $('inspector').classList.toggle('empty',!r);
    if(!r)setFocus(false);
    for(const k of ['attach','connect'])$(k).disabled=!r;
    $('backup').disabled=$('report').disabled=!records.length;
    if(!r)return;
    const tpl=Object.hasOwn(templates,r.template)?templates[r.template]:templates.lab;
    $('from').textContent=r.tool+'　/　'+tpl[0]+(r.archived?' · 已归档':'');
    $('time').textContent=stamp(r.updated)+' 修改';
    for(const k of D.editable){$(k).maxLength=D.max[k];$(k).value=r[k]}
    ['change','reason','next'].forEach((k,i)=>$(k+'-label').textContent=tpl[i+1]);
    $('snapshot').open=r.context.length<600;
    $('context').textContent=r.context;$('snapshot').hidden=!r.context;
    const src=validSource(r.source);$('source').hidden=!src;
    if(src)$('source').href=src;else $('source').removeAttribute('href');
    $('linked').hidden=!r.context&&!src;$('archive').textContent=r.archived?'移回记录':'归档';
  }
  function insert(data={}){
    if(records.length>=D.limits.records){info('记录过多，请先备份。',true);return}
    const r=D.create(data);records.unshift(r);active=r.id;resetFilter();update();render();close();
    $('title').focus();$('title').select();
  }
  function start(){
    const host=modal('从哪一页开始？');
    for(const [key,[name,...fields]] of Object.entries(templates)){
      const b=button(name,()=>insert({template:key,project:current()?.project||'',title:name+' · '+D.localDate()}),'option','tpl-'+key);
      b.append(node('small',fields.join('　/　')));host.append(b);
    }
  }
  function setFocus(on){
    $('book').classList.toggle('focused',on);
    $('focus-mode').setAttribute('aria-pressed',String(on));
    $('focus-mode').textContent=on?'退出专注':'专注书写';
    $('mobile-list').hidden=on;
  }
  $('focus-mode').onclick=()=>setFocus(!$('book').classList.contains('focused'));
  for(const [key,[name,...fields]] of Object.entries(templates)){
    const b=button(name,()=>insert({template:key,title:name+' · '+D.localDate()}),'template-item');
    b.append(node('small',fields.join(' · ')));
    $('quick-templates').append(b);
  }
  $('new').onclick=$('start').onclick=start;
  $('practice').onclick=()=>{
    const proj='批量阅图 · 合成示例';
    const a=D.create({project:proj,title:'三个视野，同一块测量区域',tags:'教学，显微图',tool:'ExperiImage',demo:'fields',
      context:'合成教学图 · 640 × 384 px　/　绿色通道\n矩形 (312, 124) · 124 × 104 px\n图 1　47.854　　图 2　81.570　　图 3　42.060',
      source:'assets/experiimage/index.html?demo=fields&field=2',change:'三个视野用相同大小和坐标的选区读数，图 2 的均值最高。',reason:'三张图来自同一幅合成底图，选区落在不同结构上。这些数值只用于练习回查。',next:'从结果表回到图 2，确认测量框覆盖的位置。'});
    const b=D.create({project:proj,template:'compare',title:'固定选区还是逐图标注？',tags:'教学，复核',change:'在三张教学图上对照选区位置，保留原始读数。',reason:'相同坐标无法保证覆盖相同的对象。',next:'并排查看选区截图，再决定记录方式。',links:[a.id]});
    a.history=[D.version({...a,reason:'待检查选区。'})];records.unshift(a,b);active=a.id;resetFilter();selected.add(a.id);update();render();info('两条合成示例已加入记录本，可随时归档。');
  };
  for(const k of D.editable){
    $(k).oninput=()=>{
      const r=current();if(!r)return;
      if(k==='date'&&(!$(k).value||$(k).value.length!==10))return;
      r[k]=$(k).value;r.updated=D.now();$('time').textContent=stamp(r.updated)+' 修改';update();list();if(k==='title'){refreshSelection();const center=$('link-map').querySelector('.center');if(center)center.title=title(r)}
    };
  }
  $('project').onblur=listProjects;
  $('date').onblur=()=>{if(current())$('date').value=current().date};
  $('project-filter').onchange=list;$('query').oninput=list;
  $('show-archive').onclick=()=>{archived=!archived;list()};
  $('mobile-list').onclick=()=>{$('library').scrollIntoView();$('query').focus({preventScroll:true})};
  $('include').onchange=()=>{if($('include').checked)selected.add(active);else selected.delete(active);persist();refreshSelection()};
  $('revision').onclick=()=>{
    const r=current();if(r.history.length>=800){info('已保留 800 版，请另存为新记录。',true);return}
    if(r.history.length&&D.editable.every(k=>r[k]===r.history[0][k])){info('文字与刚保存的版本相同。');return}
    r.history.unshift(D.version(r));update();versions(r);info('已保留一份文字版本。');
  };
  $('archive').onclick=()=>{
    const r=current();r.archived=!r.archived;if(r.archived)selected.delete(r.id);
    archived=r.archived;update();render();info(r.archived?'已归档，备份仍会包含这条记录。':'记录已恢复。');
  };
  $('copy').onclick=()=>{const r=current();insert({...r,id:D.uuid(),date:D.localDate(),title:(title(r).slice(0,208)+' · 副本'),created:D.now(),updated:D.now(),history:[],links:[r.id],archived:false})};
  $('connect').onclick=()=>{
    const r=current(),others=records.filter(x=>x.id!==r.id),host=modal('关联同一项工作的记录');
    if(!others.length){host.append(small('新建第二条记录后即可建立关联。'));return}
    const ids=new Set(others.filter(x=>r.links.includes(x.id)||x.links.includes(r.id)).map(x=>x.id));
    const find=node('input');find.type='search';find.placeholder='筛选其他记录';const rows=node('div');
    const filter=()=>{
      rows.replaceChildren();
      for(const x of others){
        const label=title(x)+' · '+projectOf(x)+' · '+x.date;
        if(label.toLowerCase().includes(find.value.toLowerCase()))rows.append(check(label,ids.has(x.id),on=>on?ids.add(x.id):ids.delete(x.id)));
      }
    };
    find.oninput=filter;host.append(find,rows);filter();
    action('更新关联',()=>{
      // A backlink stays incoming when the editor only changes a different link.
      r.links=others.filter(x=>ids.has(x.id)&&(r.links.includes(x.id)||!x.links.includes(r.id))).map(x=>x.id);
      for(const x of others)if(!ids.has(x.id))x.links=x.links.filter(id=>id!==r.id);
      update();showLinks(r);close();
    },'save-links');
  };
  $('attach').onclick=()=>$('files').click();
  $('files').onchange=async e=>{
    const r=current(),files=Array.from(e.target.files);e.target.value='';if(!files.length||!r)return;
    const additions=[];
    try{
      if(r.assets.length+files.length>160)throw Error('每条记录最多 160 个附件。');
      const total=files.reduce((n,f)=>n+f.size,0);
      if(total>16*1024*1024)throw Error('请分批添加小文件，单次最多 16 MiB。');
      for(const f of files){
        if(f.size>3*1024*1024)throw Error('每个附件最多 3 MiB。原图请保存在自己的文件夹。');
        const ext=f.name.split('.').at(-1).toLowerCase();
        const a={name:f.name};
        if(Object.hasOwn(D.types,ext)){
          const img=await createImageBitmap(f);
          if(img.width*img.height>18000000){img.close();throw Error('图片太大，请先导出预览图。')}
          img.close();a.base64=D.toB64(await f.arrayBuffer());
        }else a.text=await f.text();
        additions.push(D.asset(a));
      }
      if(!records.includes(r))return;
      if(new Blob([JSON.stringify(records),JSON.stringify(additions)]).size>22*1024*1024)throw Error('记录本较大，请分成多份备份。');
      r.assets.push(...additions);r.updated=D.now();update();if(r===current())assets(r);
    }catch(err){info(err.message,true)}
  };
  const password=(host,id,name)=>{
    const i=node('input');i.id=id;i.type='password';i.autocomplete='off';i.maxLength=1024;
    host.append(label(name,i));return i;
  };
  // Directory handles stay in this tab and are never put into storage or a report.
  let folder=null;
  const canPick=typeof window.showDirectoryPicker==='function'&&window.isSecureContext;
  const buttonFolder=$('folder');
  buttonFolder.hidden=!canPick;
  buttonFolder.onclick=openFolder;
  async function selectFolder(){
    try{
      const dir=await window.showDirectoryPicker({mode:'readwrite',id:'experinote-backups'});
      folder=dir;buttonFolder.textContent='备份文件夹 · '+dir.name;return true;
    }catch(err){
      if(err.name!=='AbortError')info('无法连接该文件夹，仍可打开文件或下载备份。',true);
      return false;
    }
  }
  async function saveToFolder(dir,baseName,body){
    const token=D.uuid().slice(0,9);
    const time=new Date().toTimeString().slice(0,8).replaceAll(':','');
    const name=baseName+'-'+time+'-'+token+'.json';
    try{
      await dir.getFileHandle(name);throw Error('名称已被使用，请重新备份。');
    }catch(e){if(e.name!=='NotFoundError')throw e}
    const item=await dir.getFileHandle(name,{create:true});
    const stream=await item.createWritable();
    try{await stream.write(body);await stream.close()}catch(e){
      try{await stream.abort()}catch{}
      throw Error('没有写入完整备份。请用“下载备份”另存。');
    }
    const result=await item.getFile();
    if(result.size>D.limits.file||await result.text()!==body)throw Error('写入后核对失败，请另行下载备份。');
    return name;
  }
  async function openFolder(){
    if(!folder&&!await selectFolder())return;
    const host=modal('本地备份文件夹'),dir=folder,items=node('div');
    host.append(node('h3',dir.name),small('只列出此文件夹中以 ExperiNote- 开头的 JSON。点击后才读取内容。手动备份时另存新文件，关闭页面后需重新选择文件夹。'),items);
    action('切换文件夹',async()=>{if(await selectFolder())openFolder()},'switch-folder','');
    action('断开',()=>{folder=null;buttonFolder.textContent='本地备份文件夹';close()},'detach-folder','');
    if(records.length)action('备份记录',backup,'backup-folder');
    try{
      const files=[];
      for await(const [name,handle] of dir.entries()){
        if(!host.contains(items)||!$('panel').open)return;
        if(handle.kind==='file'&&/^ExperiNote-.*\.json$/i.test(name))files.push(handle);
      }
      files.sort((a,b)=>b.name.localeCompare(a.name));
      if(!files.length)items.append(node('p','还没有备份。可通过“备份记录”将当前记录写入这里。'));
      for(const handle of files)items.append(button(handle.name,async()=>{
        try{await openFiles([await handle.getFile()])}catch{warn(Error('未能打开备份，原记录未改变。'))}
      },'option folder-entry'));
    }catch(e){if(host.contains(items))warn(Error('无法读取文件列表，请重新选择文件夹。'))}
  }

  function backup(){
    const host=modal('备份记录');
    host.append(node('p',records.length+' 条记录，包含已归档的条目、来源摘录、历史和附件。备份文件保存在你选择的位置。'),
      small('加密备份需要口令才能打开，无法重置口令。普通 JSON 可直接读取，适合自行保管。对外分享请用“整理汇报”。'));
    const scope=node('select');scope.id='backup-scope';
    scope.append(new Option('整个记录本',''));
    for(const project of [...new Set(records.map(projectOf))].sort((a,b)=>a.localeCompare(b,'zh'))){
      scope.append(new Option('项目 · '+project,project));
    }
    const subset=()=>scope.value?records.filter(r=>projectOf(r)===scope.value):records;
    const summary=small('');
    scope.onchange=()=>{summary.textContent='将备份 '+subset().length+' 条。'+(scope.value?'项目备份仅保留项目内的关联，原记录本不变。':'全部关联一并保留。')};
    scope.onchange();host.append(label('备份范围',scope),summary);
    const section=node('section');
    let secure=!!crypto.subtle;
    const toggle=check('使用口令加密此副本',secure,on=>{secure=on;section.hidden=!on},'secure');
    if(!crypto.subtle){toggle.querySelector('input').disabled=true;host.append(small('当前环境不提供加密，只有普通备份可用。'))}
    host.append(toggle,section);section.hidden=!secure;
    const a=password(section,'pass','口令（至少 10 个字符）'),b=password(section,'pass2','再次输入');
    host.append(small('备份选项仅影响下载文件。标签页暂存没有加密，可在管理中切换为内存模式。'));
    const save=async(directory)=>{
      const use=secure,part=!!scope.value;
      const rows=subset(),keep=new Set(rows.map(r=>r.id));
      if(!rows.length)throw Error('当前范围没有记录。');
      const snapshot=part?rows.map(r=>({...r,links:r.links.filter(id=>keep.has(id))})):rows;
      if(use&&a.value.length<10)throw Error('请输入至少 10 个字符的口令。');
      if(use&&a.value!==b.value)throw Error('两次口令不同，请重新输入。');
      const before=serial,doc=D.serialize(snapshot);D.parse(doc);
      if(new Blob([JSON.stringify(doc)]).size>(use?23:31)*1024*1024)throw Error('内容过大。可分项目备份或移除待导出的副本。');
      const body=JSON.stringify(use?await D.seal(doc,a.value):doc);
      if(new Blob([body]).size>D.limits.file)throw Error('备份文件过大，请分项目导出。');
      if(!host.isConnected||!$('panel').open||!host.contains(a))return;
      const name='ExperiNote-'+D.localDate()+(part?'-project':'')+(use?'-encrypted':'');
      let saved='';
      if(directory)saved=await saveToFolder(directory,name,body);
      else downloadable(body,name+'.json','application/json');
      if(!part&&serial===before)dirty=false;
      persist();if(host.contains(a))close();
      info((part?'项目':'整本')+(use?'加密':'明文')+'备份'+(saved?'已写入并校验　'+saved:'已生成，请确认文件已保存。'));
    };
    action('下载备份',()=>save(null),'save-backup');
    if(folder)action('存入「'+folder.name+'」',()=>save(folder),'save-folder','');
    else if(canPick)action('选择本地文件夹',async()=>{if(await selectFolder())backup()},'pick-backup-folder','');
  }
  $('backup').onclick=backup;
  $('open').onclick=()=>$('imports').click();
  $('imports').onchange=e=>{
    const files=Array.from(e.target.files);e.target.value='';openFiles(files);
  };
  async function openFiles(files){
    if(!files.length)return;
    try{
      if(files.reduce((sum,f)=>sum+f.size,0)>D.limits.file)throw Error('本次导入上限为 32 MiB。');
      const docs=[];
      for(const f of files){
        const doc=JSON.parse(await f.text());
        if(doc?.format!==D.locked)D.parse(doc);
        docs.push({name:f.name,doc});
      }
      const encrypted=docs.some(x=>x.doc.format===D.locked);
      const host=modal('打开记录文件');
      for(const x of docs){
        host.append(node('h3',x.name));
        if(x.doc.format===D.locked)x.pass=password(host,'key-'+docs.indexOf(x),'加密备份口令');
        else host.append(small('普通 JSON · '+x.doc.records.length+' 条'));
      }
      host.append(node('p','将记录合入当前记录本。相同内容会跳过，同一条记录的不同版本会保留为副本。'));
      if(encrypted)host.append(small('打开加密文件后，本页进入内存模式。新内容不会写入标签页暂存，刷新会丢失，关闭前请备份。已有的暂存内容会原样保留。'));
      const first=host.querySelector('h3');
      host.append(small('只读查看可以按日期查找、搜索和对照多份备份，关闭后不写入记录本。'));
      const unlock=async(previewOnly)=>{
        const input=[];
        for(const x of docs){
          const payload=x.pass?await D.unseal(x.doc,x.pass.value):x.doc;
          input.push(D.parse(payload));
        }
        if(!$('panel').open||$('heading').textContent!=='打开记录文件'||!host.contains(first))return;
        if(!input.some(x=>x.length))throw Error('文件中没有研究记录。');
        if(previewOnly){
          timeIndex(input.map((rows,i)=>({file:docs[i].name,rows})));
          return;
        }
        let candidate=records,count=0,conflicts=0,skipped=0;
        for(const group of input){
          const sync=D.merge(candidate,group);candidate=sync.records;count+=sync.added;conflicts+=sync.conflicts;skipped+=sync.skipped;
        }
        if(new Blob([JSON.stringify(D.serialize(candidate))]).size>(encrypted?23:31)*1024*1024)throw Error('合并会超过便携备份容量，请分开打开。');
        if(encrypted)volatile=true;
        records=candidate;if(count){resetFilter();active=records[0].id;archived=records[0].archived;dirty=true;serial++}
        persist();close();render();info('已加入 '+count+' 条，跳过重复 '+skipped+' 条，保留不同版本副本 '+conflicts+' 条。');
      };
      action('只读查看与对照',()=>unlock(true),'inspect-only','');
      action('确认导入',()=>unlock(false),'import-confirm');
    }catch(err){info(err instanceof SyntaxError?'无法解析 JSON，现有记录未改变。':err.message,true)}
  };
  function reports(){
    const host=modal('整理汇报',true),review=node('div',null,'review'),left=node('aside'),right=node('section');
    const chosen=new Set(selected),parts=new Set(['change']);
    const projects=projectChoices(records,$('project-filter').value);
    projects.id='report-project';
    const name=node('input');name.value='研究进展 · '+D.localDate();name.id='report-title';name.maxLength=200;
    const format=node('select');format.id='format';
    format.append(new Option('可打印的网页 HTML','html'),new Option('Markdown 文本','md'));
    const fields={change:'做法与观察',reason:'判断与限制',next:'下一步'};
    const preview=node('div');preview.id='preview';
    const rows=node('div'),opts=node('div',null,'fieldset');
    const list=records.filter(x=>!x.archived||selected.has(x.id)).sort((a,b)=>a.date.localeCompare(b.date));
    // A report is a separate working copy. No source field is included unless
    // the user explicitly chooses it and sees the result in the final preview.
    const edited=new Map(),images=new Map(),drawers=node('div'),panelHelp=small('');
    const working=r=>edited.get(r.id)||r;
    const report=()=>list.filter(r=>chosen.has(r.id)).map(working);
    const pics=r=>images.get(r.id)||new Map();
    const figureCount=()=>report().reduce((n,r)=>n+pics(r).size,0);
    const hint=small('可只保留选中的文字，原记录不会改变。关闭或导出后，摘录副本不保留。');
    async function makePicture(f){
      const bitmap=await createImageBitmap(new Blob([D.bytes(f.base64)],{type:f.mime}));
      try{
        if(bitmap.width*bitmap.height>18000000)throw Error('图像过大，请另存小图再试。');
        const c=node('canvas'),z=Math.min(1,1000/bitmap.width,700/bitmap.height);
        c.width=Math.max(1,Math.round(bitmap.width*z));c.height=Math.max(1,Math.round(bitmap.height*z));
        c.getContext('2d').drawImage(bitmap,0,0,c.width,c.height);
        return c.toDataURL('image/png');
      }finally{bitmap.close()}
    }
    function editExcerpts(){
      drawers.replaceChildren();
      for(const r of list.filter(r=>chosen.has(r.id))){
        const detail=node('details',null,'excerpt');
        const h=node('summary','摘录 · '+title(r));
        detail.append(h);
        const data=working(r)===r?{...r}:working(r);
        edited.set(r.id,data);
        for(const [k,heading] of Object.entries({title:'汇报中的标题',...fields})){
          if(k!=='title'&&(!parts.has(k)||!r[k].trim()))continue;
          const field=node(k==='title'?'input':'textarea');
          field.value=data[k];field.className='fragment-'+k;field.maxLength=k==='title'?220:50000;
          if(k!=='title')field.rows=3;
          field.oninput=()=>{data[k]=field.value;draw()};
          const actions=node('div',null,'bar');
          actions.append(button('还原本段',()=>{field.value=data[k]=r[k];draw()},'sub'));
          if(k!=='title'){
            const retain=button('只保留选中文字',()=>{
              const v=field.value.slice(field.selectionStart,field.selectionEnd);
              if(!v){warn(Error('请先在本段内选中要保留的文字。'));field.focus();return}
              $('warning').hidden=true;field.value=data[k]=v;draw();
            },'sub keep-text');
            actions.append(retain,button('本条略去此段',()=>{field.value=data[k]='';draw()},'sub'));
          }
          detail.append(label(heading,field),actions);
        }
        if(r.assets.some(f=>f.base64)){
          if(format.value==='html'){
            detail.append(small('可选小图预览。图内的编号或人名仍会显示，请先核对。文件名、原件和原文件元数据不会带出。'));
            for(const [j,f] of r.assets.entries())if(f.base64){
              const choice=check('附预览图 · '+f.name,pics(r).has(j),()=>{});
              const toggle=choice.querySelector('input');toggle.className='picture-opt-in';
              toggle.onchange=async()=>{
                if(!toggle.checked){pics(r).delete(j);draw();return}
                toggle.disabled=true;confirm.disabled=true;
                try{
                  const url=await makePicture(f);
                  if(!toggle.isConnected)return;
                  if(figureCount()>=12)throw Error('每份汇报最多附 12 张小图预览。');
                  if(!images.has(r.id))images.set(r.id,new Map());
                  images.get(r.id).set(j,url);
                }catch(e){toggle.checked=false;warn(e)}
                finally{toggle.disabled=false;if(toggle.isConnected)draw()}
              };
              detail.append(choice)
            }
          }else detail.append(small('Markdown 只导出文字。切换到 HTML 后可选择预览图。'));
        }
        drawers.append(detail);
      }
      panelHelp.textContent=report().length?'已选 '+report().length+' 条。展开条目可删减文字或选择预览图。':'选择记录后可在这里编辑分享副本。';
    }
    format.onchange=()=>{if(format.value!=='html')images.clear();editExcerpts();draw()};

    let confirm;
    function draw(){
      preview.replaceChildren(node('h3',name.value.trim()||'研究进展'));
      confirm.disabled=!report().length||!!drawers.querySelector('input.picture-opt-in:disabled');
      if(!report().length)preview.append(node('p','选中左侧或上方的一条记录，预览将要分享的内容。'));
      for(const r of report()){
        const block=node('div','','item');
        block.append(small(r.date),node('h3',title(r)));
        for(const [k,l] of Object.entries(fields))if(parts.has(k)&&r[k].trim())block.append(small(l),node('pre',r[k]));
        if(format.value==='html'&&pics(r).size){
          const gallery=node('div',null,'gallery');
          let i=0;
          for(const url of pics(r).values()){
            const pic=node('img');pic.alt='图像预览 '+(++i);pic.src=url;gallery.append(pic)
          }
          block.append(small('附图仅供预览'),gallery);
        }
        preview.append(block);
      }
    }
    function items(){
      rows.replaceChildren();
      const scoped=list.filter(inScope);
      if(!scoped.length)rows.append(small('所选项目没有可供选择的记录。'));
      for(const r of scoped)rows.append(check(r.date+'　'+title(r)+(projects.value?'':' · '+projectOf(r)),chosen.has(r.id),on=>{on?chosen.add(r.id):chosen.delete(r.id);editExcerpts();draw()}));
      editExcerpts();
    }
    const inScope=r=>!projects.value||projectOf(r)===projects.value;
    const keepScope=()=>{for(const r of list)if(!inScope(r))chosen.delete(r.id)};
    keepScope();
    projects.onchange=()=>{keepScope();items();draw()};
    const pickRange=(start,end)=>{
      chosen.clear();for(const r of list)if(inScope(r)&&r.date>=start&&r.date<=end&&!r.archived)chosen.add(r.id);
      items();draw();
    };
    const range=weekRange();
    left.append(node('h3','选择记录'),label('项目范围',projects),
      small('切换项目会取消范围外的勾选。本周为 '+range[0]+' 至 '+range[1]+'。'),
      button('按本周选择',()=>pickRange(...range),'sub','week'),
      button('仅今天',()=>pickRange(D.localDate(),D.localDate()),'sub','today'),
      button('清空选择',()=>{chosen.clear();items();draw()},'sub','choose-none'),rows);
    for(const [k,l] of Object.entries(fields))opts.append(check(l,parts.has(k),on=>{on?parts.add(k):parts.delete(k);editExcerpts();draw()},'part-'+k));
    right.append(label('汇报标题',name),opts,label('文件格式',format),panelHelp,drawers,node('h3','导出预览'),preview,small('保留日期和汇报标题。除逐项选中的预览图外，不自动包含附件、来源摘录、历史、标签、项目名、路径或关联记录。请检查文字和图内信息。'));
    left.append(hint);
    name.oninput=draw;review.append(left,right);host.append(review);items();
    action('仅保留清单',()=>{selected=chosen;refreshSelection();persist();close()},'retain','');
    confirm=action('下载已预览内容',()=>{
      const titleText=name.value.trim()||'研究进展';let data;
      if(format.value==='md'){
        // Escape all Markdown metacharacters, including links, HTML and leading fences.
        const escape=t=>t.replace(/[\\\u0060*_[\]{}()#+.!|~>-]/g,'\\$&').replaceAll('&','&amp;').replaceAll('<','&lt;');
        const blocks=['# '+escape(titleText)];
        for(const r of report()){
          blocks.push('## '+r.date+'　'+escape(title(r)));
          for(const [k,l] of Object.entries(fields))if(parts.has(k)&&r[k].trim())blocks.push('**'+l+'**\n\n'+escape(r[k]).split('\n').map(t=>t.trimStart()).join('  \n'));
        }
        data=blocks.join('\n\n')+'\n';
      }else{
        const doc=document.implementation.createHTMLDocument(titleText);
        doc.documentElement.lang='zh-CN';
        const charset=doc.createElement('meta');charset.setAttribute('charset','utf-8');doc.head.prepend(charset);
        const view=doc.createElement('meta');view.name='viewport';view.content='width=device-width, initial-scale=1';
        const policy=doc.createElement('meta');policy.httpEquiv='Content-Security-Policy';policy.content="default-src 'none';style-src 'unsafe-inline';img-src data:;base-uri 'none';form-action 'none'";
        doc.head.append(view,policy,node('style','body{margin:6vh auto;max-width:740px;padding:18px;font:16px/1.75 system-ui,sans-serif;color:#173b35;overflow-wrap:anywhere}body>h3{font-size:1.8em}.item{padding:1em 0;border-top:1px solid #c8d4ce}.item h3{font-size:1.3em;margin:.2em 0}pre{font:inherit;white-space:pre-wrap;margin:.2em 0 1em}.hint{margin:.7em 0 0;color:#576d64;font-size:.88em}h3,.hint{break-after:avoid}.gallery{display:flex;flex-wrap:wrap;gap:10px}.gallery img{max-height:330px;max-width:100%;object-fit:contain;break-inside:avoid}'));
        for(const child of preview.children)doc.body.append(child.cloneNode(true));
        data='<!doctype html>\n'+doc.documentElement.outerHTML;
      }
      selected=chosen;refreshSelection();persist();
      downloadable(data,'Report-'+D.localDate()+'.'+format.value,format.value==='md'?'text/markdown;charset=utf-8':'text/html;charset=utf-8');close();
    },'export-report');
    draw();
  }
  $('report').onclick=reports;
  $('settings').onclick=()=>{
    const host=modal('管理与帮助');
    if(canPick)host.append(button('本地备份文件夹',openFolder,'option','manage-folder'));
    host.append(node('h3','如何继续工作'),node('p','用“打开文件”读入工具导出的 ExperiNote 记录或记录本。用“备份记录”保存全部内容。可以按 Ctrl / ⌘ + S 备份。'),
      node('h3','仅当前标签页'),node('p','刷新可保留普通草稿。暂存内容未加密，受浏览器空间限制。备份前不要关闭，尤其是使用共享电脑时。'),
      small('建议先把重要文件保存在自己管理的文件夹中。这里的原型没有账号同步、云端恢复和多人实时编辑。已有的加密随手记单独管理。'));
    if(volatile)host.append(node('p','当前使用内存模式。关闭或刷新会丢失尚未备份的编辑。'));
    else host.append(button('切换为内存模式',()=>{
      volatile=true;persist();close();render();info('后续编辑仅在内存中。先前的标签页暂存仍保留。请先备份再离开。');
    },'option','memory'));
    if(!portable){
      const download=node('a','下载离线版 ZIP');download.href='ExperiNote-offline.zip';download.download='ExperiNote-offline.zip';
      const link=node('a','了解桌面工作站规划');link.href='../../note/index.html';
      host.append(download,node('p','先备份记录，再解压离线版并打开 ExperiNote.html。两边不会自动同步。'),link)
    }
    action('清除本页工作站数据…',()=>{
      const content=modal('确认清除本页工作站数据？');
      content.append(node('p','本页的全部草稿、工具暂存、归档内容和未备份的修改都会丢失。已下载的文件、其他标签页与加密随手记不受影响。'));
      action('返回',close,'cancel-clear','');
      action('确认清除本页',()=>{
        try{sessionStorage.removeItem(store);sessionStorage.removeItem(queue)}
        catch{throw Error('浏览器未允许清除暂存，当前记录仍保留。')}
        volatile=false;readFailed=false;records=[];active='';selected.clear();dirty=false;serial++;resetFilter();
        for(const k of D.editable)$(k).value='';$('context').textContent='';$('source').removeAttribute('href');
        status('仅当前标签页');close();render();info('已清除这个标签页的工作站草稿。');
      },'confirm-clear');
    },'clear','');
  };
  addEventListener('keydown',e=>{
    if(e.key==='Escape'&&!e.isComposing&&!e.defaultPrevented&&!$('panel').open&&$('book').classList.contains('focused'))setFocus(false);
    if((e.metaKey||e.ctrlKey)&&e.key.toLowerCase()==='s'&&!e.isComposing){e.preventDefault();if(!$('panel').open&&records.length)backup()}
  });
  addEventListener('beforeunload',e=>{
    if(dirty&&(volatile||readFailed||$('persistence').textContent.includes('失败'))){e.preventDefault();e.returnValue=true}
  });
  addEventListener('pageshow',event=>{if(event.persisted){if(!volatile)load();incoming();render()}});
  if(portable){$('tools').hidden=true;document.querySelector('.brand').removeAttribute('href');document.querySelector('.brand').removeAttribute('aria-label')}
  function openPair(){
    try{
      const items=D.parse(window.ExperiFieldProject);
      const first=get(items[0].id);
      if(first&&items.every(item=>get(item.id))){
        choose(first);return;
      }
      const add=()=>{
        const empty=records.length===0;
        const {added}=merge(items);
        if(empty)selected.add(active);
        if($('panel').open)close();
        const saved=persist();render();
        if(saved||volatile)info('已加入 '+added+' 条教学记录。点击图像可放大，关联记录中有两次测量的原图。');
      };
      if(!records.length&&!readFailed){add();return}
      const host=modal('查看教学项目');
      host.append(node('p','将三条关于同一组合成图的记录加入当前记录本。已有内容会保留，汇报清单不变。'));
      action('加入教学记录',add,'paired-confirm');
      action('保留当前记录本',close,'paired-cancel','');
    }catch(e){info(e.message||'示例未能打开。',true)}
  }
  $('paired').onclick=openPair;
  load();incoming();render();
  if(new URLSearchParams(location.search).get('sample')==='paired')openPair();
  if((location.hash==='#sample'||new URLSearchParams(location.search).get('sample')==='1')&&!records.length)$('practice').click();
  if(volatile||readFailed)status('内存模式 · 请备份');
  else if(dirty&&$('persistence').textContent==='仅当前标签页')status('本页暂存 · 待备份');
})();
