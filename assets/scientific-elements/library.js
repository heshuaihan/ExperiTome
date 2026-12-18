/* SPDX-License-Identifier: MIT · ExperiVisualization illustration and template library */
(()=>{
  'use strict';
  const $=id=>document.getElementById('el-'+id),catalog=window.ExperiElementCatalog;
  const A=window.ExperiArtwork,B=window.ExperiLayouts;
  if(!catalog?.items?.length||!A||!B){$('count').textContent='目录加载失败。请刷新，离线使用请完整解压工作台。';return}
  const items=catalog.items,search=A.index(items),icons=search.byId,templates=B.all.filter(t=>t.ids.every(id=>icons.has(id)));
  const saved=A.storage('saved',icons,1500),recent=A.storage('recent',icons,60);
  const tray=new Map(),q=$('query'),dialog=$('dialog'),scene=$('scene'),grid=$('grid');
  const human=n=>n.toLocaleString('en-US'),press=(node,on)=>node.setAttribute('aria-pressed',String(on));
  const node=(tag,cls='',text='')=>{const e=document.createElement(tag);e.className=cls;e.textContent=text;return e};
  const btn=(name,cls,fn)=>{const b=node('button',cls);b.type='button';b.title=name;b.setAttribute('aria-label',name);b.onclick=fn;return b};
  const img=(i,lazy=true)=>{
    const thumb=node('img');thumb.alt='';thumb.decoding='async';if(lazy)thumb.loading='lazy';thumb.src=A.artUrl(i);
    thumb.addEventListener('error',()=>{thumb.alt='预览暂不可用';thumb.classList.add('el-broken')},{once:true});return thumb;
  };
  const link=(id,href,title)=>{const a=$(id);a.textContent=title;a.href=href};
  const options=(id,arr)=>{for(const value of new Set(arr))$(id).add(new Option(value,value))};
  options('category',items.map(i=>i.category));
  for(const source of new Set(items.map(A.label)))$('source-filter').add(new Option(source==='ExperiVisualization'?'项目原创':source,source));
  options('license',items.map(i=>i.license).sort());
  options('domain',templates.map(t=>t.domain));
  $('tc').textContent=templates.length;
  let view='icons',topic='',style='',page=1,requestTimer,selected=null,tone='',paintToken=0,artSrc='',sourceItem=null;
  const size=()=>view==='templates'?12:({normal:30,large:16,small:48})[$('size').value]||30;
  function feedback(text){(dialog.open?$('feedback'):$('hint')).textContent=text}
  function memo(){
    $('sc').textContent=saved.ids().length;
    $('recent').hidden=!recent.ids().length||view==='templates';
    $('recent').textContent=view==='recent'?'回到全部插图':'最近浏览';
    document.querySelectorAll('#el-mode button').forEach(b=>press(b,b.dataset.view===view));
  }
  function matchTemplates(){
    const ids=q.value.trim()?new Set(search.find({query:q.value}).map(i=>i.id)):null;
    const parts=A.normalize(q.value).split(/\s+/).filter(Boolean);
    return templates.filter(t=>{
      if($('domain').value&&$('domain').value!==t.domain)return false;
      if(!ids||t.ids.some(id=>ids.has(id)))return true;
      const txt=A.normalize(B.keywords(t));
      return parts.every(w=>txt.includes(w));
    });
  }
  function resetFilters(){
    q.value='';topic='';style='';
    for(const id of ['category','license','domain','source-filter'])$(id).value='';
  }
  function changeView(next,reset=true){
    if(reset)resetFilters();
    view=next;
    const templ=view==='templates';
    for(const id of ['styles','category','source-filter','topics','license'])$(id).hidden=templ;
    $('domain').hidden=!templ;
    $('heading').textContent=({icons:'生命科学插图库',saved:'我的收藏',recent:'最近浏览',templates:'科研插图模板'})[view];
    $('overview').textContent=templ?'从整张构图开始，图形、连线和中英文标签都能单独修改。':view==='saved'?'收藏保存在当前浏览器。点击图形右下角的加号，可以一起放进画布。':view==='recent'?'本机最近打开的插图。'+(recent.ids().length?' 最多保留 60 件。':''):
      human(items.length)+' 件矢量素材，覆盖 '+new Set(items.map(i=>i.category)).size+' 个类别。可改色、组合并导出署名。';
    q.placeholder=templ?'搜索模板、领域或图中的部件':'搜索中英文名称、关键词或编号';
    render();
  }
  for(const b of $('mode').querySelectorAll('button'))b.onclick=()=>changeView(b.dataset.view);
  for(const b of $('styles').querySelectorAll('button'))b.onclick=()=>{
    style=b.dataset.series;$('source-filter').value='';render();
  };
  for(const b of $('suggestions').children)b.onclick=()=>{resetFilters();q.value=b.textContent;render()};
  for(const set of A.sets){
    const b=btn(set.name,'el-topic',()=>{topic=topic===set.key?'':set.key;$('category').value='';render()});
    b.dataset.key=set.key;b.append(img(icons.get(set.icon),false),node('span','',set.name));$('topics').append(b);
  }
  $('source-filter').onchange=()=>{style='';render()};
  $('category').onchange=()=>{topic='';render()};
  for(const id of ['size','license','domain'])$(id).onchange=()=>render();
  $('reset').onclick=()=>{resetFilters();render()};
  $('recent').onclick=e=>{e.preventDefault();changeView(view==='recent'?'icons':'recent')};
  q.oninput=()=>{clearTimeout(requestTimer);requestTimer=setTimeout(()=>render(),100)};
  q.onkeydown=e=>{if(e.key==='Enter'){clearTimeout(requestTimer);render();$('count').scrollIntoView({block:'nearest'})}};
  document.addEventListener('keydown',e=>{
    if(!e.ctrlKey&&!e.metaKey&&e.key==='/'&&!dialog.open&&!scene.open&&!e.target.matches('input,textarea,select,[contenteditable]')){
      e.preventDefault();q.focus();q.select();
    }
  });
  function selectedRows(){return [...tray].map(([id,t])=>[icons.get(id),t])}
  function selection(){
    $('tray').hidden=!tray.size;$('chosen').textContent='已选 '+tray.size;
    $('chips').replaceChildren();
    for(const [i,t] of selectedRows()){
      const b=btn('移除 '+i.name,'el-chip',()=>toggleTray(i));
      if(t)b.style.setProperty('--chosen',t);
      b.append(img(i,false));$('chips').append(b);
    }
    if(tray.size)$('insert').href=A.listURL(selectedRows());
    for(const el of grid.querySelectorAll('[data-icon-id]')){
      const id=el.dataset.iconId,chosen=tray.has(id);
      el.classList.toggle('is-chosen',chosen);
      const b=el.querySelector('.el-plus');b.textContent=chosen?'✓':'＋';press(b,chosen);
      const hint=(chosen?'移出选材栏':'加入选材栏')+' · '+icons.get(id).name;
      b.title=hint;b.setAttribute('aria-label',hint);
      const star=el.querySelector('.el-star');press(star,saved.has(id));
      const action=(saved.has(id)?'取消收藏':'收藏')+' · '+icons.get(id).name;
      star.title=action;star.setAttribute('aria-label',action);
    }
    if(selected){
      const i=selected,current=tray.get(i.id);
      $('add').textContent=current===undefined?'加入选材栏':current!==tone?'更新选中配色':'从选材栏移除';
      $('favorite').textContent=saved.has(i.id)?'★ 已收藏':'☆ 收藏';press($('favorite'),saved.has(i.id));
    }
    memo();
  }
  function toggleTray(i,color){
    if(tray.has(i.id)&&(color===undefined||color===tray.get(i.id)))tray.delete(i.id);
    else{
      if(!tray.has(i.id)&&tray.size>=A.limit){feedback('一次最多选择 '+A.limit+' 件，请先下载或放入画布。');return}
      tray.set(i.id,color||'');
    }
    feedback('');selection();if(tray.size)$('chips').scrollLeft=$('chips').scrollWidth;
  }
  function favorite(i){
    const stored=saved.toggle(i.id);
    if(view==='saved')render(page);else selection();
    if(!stored)feedback('浏览器未允许持久保存。此次收藏只保留到关闭页面。');
  }
  $('clear').onclick=()=>{tray.clear();selection();feedback('')};
  function card(i){
    const box=node('article','el-tile');box.dataset.iconId=i.id;
    const b=btn('查看 '+i.name+' · '+i.originalName,'el-card',()=>details(i));
    const pict=node('span','el-thumb');pict.append(img(i));
    const label=node('strong','',i.name.replace(/_/g,' '));label.title=i.name;
    const secondary=i.name===i.originalName?A.label(i):i.originalName.replace(/_/g,' ');
    b.append(pict,label,node('span','el-en',secondary));
    const star=btn('收藏','el-star',()=>favorite(i));
    const mark=document.createElementNS('http://www.w3.org/2000/svg','svg');mark.setAttribute('viewBox','0 0 24 24');
    const path=document.createElementNS(mark.namespaceURI,'path');
    path.setAttribute('d','M6 4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v17l-6-4-6 4Z');mark.append(path);star.append(mark);
    const plus=btn('加入选材栏','el-plus',()=>toggleTray(i));
    box.append(b,star,plus);return box;
  }
  const preview=(t,lang)=>B.preview(t,id=>A.artUrl(icons.get(id)),lang);
  function templateCard(t){
    const b=btn('预览 '+t.title,'el-template',()=>showScene(t));b.dataset.template=t.key;
    b.append(preview(t),node('strong','',t.title),node('span','',t.domain+'  ·  '+new Set(t.ids).size+' 件素材'));
    return b;
  }
  function render(wanted=1){
    clearTimeout(requestTimer);
    memo();
    const chosen=view==='saved'?saved.ids():view==='recent'?recent.ids():null;
    const templ=view==='templates';
    const category=$('category').value,source=$('source-filter').value,license=$('license').value;
    grid.dataset.size=$('size').value;grid.classList.toggle('is-templates',templ);
    const found=templ?matchTemplates():search.find({query:q.value,category,source,license,set:topic,style,ids:chosen?new Set(chosen):null});
    if(chosen&&!q.value.trim()){
      const rank=new Map(chosen.map((id,i)=>[id,i]));found.sort((a,b)=>rank.get(a.id)-rank.get(b.id));
    }
    const count=found.length,pages=Math.max(1,Math.ceil(count/size()));
    page=Math.min(pages,Math.max(1,Math.floor(wanted)||1));
    const batch=found.slice((page-1)*size(),page*size());
    grid.replaceChildren(...batch.map(templ?templateCard:card));
    const first=(page-1)*size()+1;
    $('count').textContent=human(count)+(templ?' 张模板':' 件素材')+(pages>1?'　·　'+human(first)+' – '+human(first+batch.length-1):'');
    $('pages').hidden=pages<=1;$('back').disabled=page===1;$('next').disabled=page===pages;
    $('current').value=page;$('current').max=pages;$('page').textContent='/ '+pages;
    $('reset').hidden=!(topic||style||category||source||license||$('domain').value||q.value);
    $('empty').hidden=!!count;
    $('empty').textContent=chosen&&!chosen.length?(view==='saved'?'点插图右上角的书签，把常用素材留在这里。':'还没有浏览记录。'):'没有匹配结果。试试更短的关键词，或重置筛选。';
    for(const b of $('styles').children)press(b,b.dataset.series===style);
    for(const b of $('topics').children)press(b,b.dataset.key===topic);
    selection();
  }
  function turn(value){render(value);$('count').scrollIntoView({block:'start'})}
  $('back').onclick=()=>turn(page-1);$('next').onclick=()=>turn(page+1);$('current').onchange=()=>turn(+$('current').value);
  function related(i){
    const b=btn(i.name,'el-pair',()=>details(i));b.append(img(i,false),node('span','',i.name));return b;
  }
  function showScene(t){
    const update=()=>{
      const lang=$('language').value;
      $('scene-title').textContent=B.localize(t,lang).title;
      $('design').replaceChildren(preview(t,lang));
      $('summary').textContent=t.domain+' · '+B.make(t,lang).length+' 个可编辑对象';
      $('start').href='compose.html?example='+encodeURIComponent(t.key)+(lang?'&lang='+lang:'');
    };
    $('language').onchange=update;update();
    $('scene-items').replaceChildren(...[...new Set(t.ids)].map(id=>related(icons.get(id))));
    scene.showModal();scene.scrollTop=0;
  }

  const updateSwatches=A.palette($('color'),v=>setTone(v));
  function setPreview(url,temporary=false){
    if(artSrc)URL.revokeObjectURL(artSrc);
    artSrc=temporary?url:'';$('preview').src=url;
  }
  function reflectColor(){
    updateSwatches(tone);$('compose').href=A.listURL([[selected,tone]]);
    $('credit').value=A.credit(catalog,[selected],tone?new Set([selected.id]):new Set());
    $('credit').hidden=true;selection();
  }
  async function setTone(next){
    const ticket=++paintToken,i=selected;
    $('feedback').textContent='';
    if(!next){tone='';setPreview(A.artUrl(i));reflectColor();return}
    $('feedback').textContent='正在生成配色…';
    try{
      const file=await A.artwork(i,next,await original(i));
      if(ticket!==paintToken)return;
      setPreview(URL.createObjectURL(file),true);tone=next;reflectColor();
      $('feedback').textContent='已调整配色。加入画布或导出时会保留改动。';
    }catch(error){if(ticket===paintToken)$('feedback').textContent=error.message}
  }
  function original(i){
    if(!sourceItem||sourceItem.item!==i){
      const request={item:i};
      request.data=A.load(i).catch(err=>{if(sourceItem===request)sourceItem=null;throw err});
      sourceItem=request;
    }
    return sourceItem.data;
  }
  function details(i){
    recent.touch(i.id);selected=i;tone='';paintToken++;sourceItem=null;
    $('type').textContent=A.series(i)+'　/　'+i.category;
    $('title').textContent=i.name.replace(/_/g,' ');
    $('original').textContent=[i.name===i.originalName?'':i.originalName.replace(/_/g,' '),i.sourceId].filter(Boolean).join(' · ');
    $('preview').alt=i.name;setPreview(A.artUrl(i));
    link('author',i.authorUrl,i.author);link('terms',i.licenseUrl,i.license);
    link('source',i.collection==='ExperiVisualization'?A.artUrl(i):i.collection==='Health Icons'?'https://healthicons.org/how-to-use':i.url,A.label(i)+' ↗');
    const terms=$('license-download');terms.hidden=!i.noticeKey;
    if(i.noticeKey)terms.href=new URL('upstream-licenses/'+i.noticeKey+'.txt',A.base).href;
    $('usage').textContent=(i.collection==='Reactome'?'通路概念图形。请保留设计者和 Reactome 署名，素材包附仓库许可。':
      i.license.startsWith('CC0')?'可选署名，建议保留素材出处。':
      i.noticeKey?'再分发时请保留原有的版权与许可声明。':
      '使用时请注明作者、来源和改动。'+(i.license.startsWith('CC BY-SA')?'请核对改编作品相同方式共享条款。':''))+(i.modification||'');
    $('feedback').textContent='';
    const near=search.related(i);
    $('family').hidden=!near.length;$('related').replaceChildren(...near.map(related));
    reflectColor();
    if(!dialog.open)dialog.showModal();
    dialog.scrollTop=0;
    if(tray.get(i.id))setTone(tray.get(i.id));
  }
  $('favorite').onclick=()=>favorite(selected);
  $('add').onclick=()=>toggleTray(selected,tone);
  $('close').onclick=()=>dialog.close();$('dismiss').onclick=()=>scene.close();
  for(const m of [dialog,scene])m.addEventListener('click',e=>{
    if(e.target!==m)return;
    const r=m.getBoundingClientRect();
    if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)m.close();
  });
  dialog.onclose=()=>{
    paintToken++;sourceItem=null;selected=null;
    if(artSrc)URL.revokeObjectURL(artSrc);artSrc='';
    if(view==='recent')render(page);
  };
  $('copy').onclick=async()=>{
    const credit=$('credit');
    try{await navigator.clipboard.writeText(credit.value);feedback('已复制署名和必要的许可声明。')}
    catch{credit.hidden=false;credit.select();feedback('请复制下方的署名文字。')}
  };
  async function download(png){
    const i=selected,color=tone,id=paintToken,b=png?$('png'):$('download');
    b.disabled=true;
    try{
      let blob=await A.artwork(i,color,await original(i));
      const label=i.id+(color?'-'+color.slice(1):'');
      if(png)blob=await A.toPNG(blob,...A.pixelSize(i));
      A.download(label+(png?'.png':'.svg'),blob);
      if(paintToken===id)feedback('已导出。需要保留许可与出处时，可复制署名或下载素材包。');
    }catch(error){if(id===paintToken)feedback('图形导出失败。'+error.message)}
    finally{b.disabled=false}
  }
  $('download').onclick=()=>download(false);$('png').onclick=()=>download(true);
  $('zip').onclick=async()=>{
    const entries=selectedRows(),files=Object.create(null),manifest=[],modified=new Set();
    const list=entries.map(p=>p[0]);
    if(!list.length)return;
    if(list.reduce((n,i)=>n+i.bytes,0)>85000000){feedback('所选原图合计超过 85 MB，请分批导出。');return}
    $('zip').disabled=true;
    try{
      for(const [i,color] of entries){
        $('hint').textContent='准备素材 '+(manifest.length+1)+' / '+entries.length;
        const path='svg/'+i.id+'.svg';
        if(color)modified.add(i.id);
        const part=await A.artwork(i,color);
        files[path]=new Uint8Array(await part.arrayBuffer());
        if(i.noticeKey)files['licenses/'+i.noticeKey+'.txt']=catalog.licenseTexts[i.noticeKey];
        const {name,originalName,category,author,authorUrl,license,licenseUrl,url,sha256,modification}=i;
        manifest.push({path,name,originalName,category,collection:A.label(i),author,authorUrl,license,licenseUrl,url,originalSHA256:sha256,color,modification});
      }
      files['credits.txt']=A.credit(catalog,list,modified);
      files['manifest.json']=JSON.stringify({catalog:catalog.revision,items:manifest},null,2);
      A.download('ExperiVisualization-'+list.length+'-illustrations.zip',window.ExperiBatch.zipStore(files));
      $('hint').textContent='已打包 '+list.length+' 件素材，包含 SVG、署名与来源清单。';
    }catch(error){$('hint').textContent='没有生成素材包。'+error.message}
    finally{$('zip').disabled=false}
  };
  function refreshSaved(){saved.read();recent.read();if(['saved','recent'].includes(view))render(page);else selection()}
  window.addEventListener('storage',refreshSaved);
  window.addEventListener('pageshow',e=>{if(e.persisted)refreshSaved()});
  const params=new URLSearchParams(location.search),initial=params.get('view');
  const area=params.get('topic'),filter=params.get('style');
  if(A.sets.some(s=>s.key===area))topic=area;
  if(['drawn','reactome','health','classic'].includes(filter))style=filter;
  q.value=(params.get('search')||'').slice(0,100);
  changeView(['templates','saved','recent'].includes(initial)?initial:'icons',false);
  const part=icons.get(params.get('part')),tpl=templates.find(t=>t.key===params.get('example'));
  $('language').value=B.language(params.get('lang'));
  if(part)details(part);else if(tpl)showScene(tpl);
})();
