/* SPDX-License-Identifier: MIT · local, keyboard and pointer accessible illustration editor */
(()=>{
  'use strict';
  const byId=id=>document.getElementById('fc-'+id);
  const A=window.ExperiArtwork,B=window.ExperiLayouts,D=window.ExperiDrawing,catalog=window.ExperiElementCatalog;
  const notice=message=>{byId('status').textContent=message};
  if(!catalog?.items?.length||!A||!B||!D){notice('素材目录或画布未加载。请完整解压或刷新后再试。');return}
  const lookup=A.index(catalog.items),icons=lookup.byId,stage=byId('stage'),ns=stage.namespaceURI;
  const saved=A.storage('saved',icons,1500),recent=A.storage('recent',icons,60);
  const workspaceKey='ExperiVisualization.figureComposer.v1',historyStack=[],redoStack=[],colours=new Map();
  const maxObjects=D.maxObjects,validState=list=>D.validState(list,icons);
  const current=()=>objects[active],usedIcons=()=>D.used(objects,icons),credits=()=>D.credits(objects,icons,catalog);
  const title=()=>byId('title').value.trim()||'ExperiVisualization-figure';
  const filename=()=>title().replace(/[<>:"/\\|?*\u0000-\u001F]/g,'-');
  const itemName=o=>o.kind==='icon'?icons.get(o.id).name:o.kind==='text'?(o.text||'文字'):o.kind==='panel'?(o.round?'圆形':'底板'):o.kind==='line'?'连线':'箭头';
  const snapshot=()=>JSON.stringify({objects,active,group:multi?[...marked].map(o=>objects.indexOf(o)):null,title:byId('title').value});
  const pressed=(id,on)=>byId(id).setAttribute('aria-pressed',String(!!on));
  let objects=[],active=-1,replacing=null,dragging=null,page=0,tab='icons',exporting=false;
  let editSerial=0;
  const node=(tag,attrs={},text)=>{
    const n=document.createElementNS(ns,tag);for(const [k,v] of Object.entries(attrs))n.setAttribute(k,v);
    if(text!==undefined)n.textContent=text;return n;
  };
  function button(name,fn){
    const el=document.createElement('button');el.type='button';el.title=name;
    el.setAttribute('aria-label',name);el.onclick=fn;return el;
  }
  let multi=false;
  const marked=new Set();
  const included=i=>multi?marked.has(objects[i]):active===i;
  const selection=()=>objects.filter(o=>marked.has(o));
  function endGroup(){multi=false;marked.clear();if(replacing)swap(null)}
  function startGroup(pick=true){
    if(multi)return;
    if(replacing)swap(null);
    multi=true;editSerial++;marked.clear();
    if(pick&&current()&&!current().locked)marked.add(current());
  }
  function toggleGroup(i){
    if(dragging)return;
    const o=objects[i];
    if(!o||o.locked){notice('锁定的对象不会加入多选。');return}
    startGroup();
    if(marked.has(o)){marked.delete(o);active=objects.indexOf([...marked].at(-1))}
    else{marked.add(o);active=i}
    refresh();groupMessage();
  }
  function groupMessage(){
    notice(marked.size?'已选 '+marked.size+' 个对象。拖动所选对象一起移动，单击可取消选中。':'在画布、部件栏或图层中点选多个对象。');
  }
  function groupTools(){
    if(!objects.length&&multi)endGroup();
    if(multi)for(const o of marked)if(!objects.includes(o)||o.locked)marked.delete(o);
    byId('group').hidden=!multi;byId('selection').hidden=multi;
    pressed('multi',multi);byId('multi').disabled=!objects.length&&!multi;
    if(!multi)return;
    byId('n').textContent='已选 '+marked.size;
    byId('mark-all').disabled=!objects.some(o=>!o.locked);
    for(const key of ['row','col','space-x','space-y','clone','discard']){
      const min=key.startsWith('space')?3:key==='row'||key==='col'?2:1;
      byId(key).disabled=marked.size<min;
    }
    byId('same-size').disabled=marked.size<2||selection().some(o=>o.kind!=='icon');
  }
  function moveSet(set,originals,dx,dy){
    const positions=D.translate(originals,dx,dy);
    set.forEach((o,i)=>Object.assign(o,positions[i]));
  }
  function changeGroup(action){
    if(!multi||!marked.size||dragging)return;
    const before=snapshot(),list=selection();
    if(action==='clone'){
      if(objects.length+list.length>maxObjects){notice('复制后将超过 '+maxObjects+' 层。请减少选择。');return}
      const next=list.map(o=>({...o}));
      const offset=(k,max)=>Math.max(...list.map(o=>o[k]))>max-18?-18:18;
      moveSet(next,list,offset('x',900),offset('y',520));
      objects.push(...next);marked.clear();next.forEach(o=>marked.add(o));active=objects.length-1;
    }else if(action==='discard'){
      objects=objects.filter(o=>!marked.has(o));endGroup();active=objects.length-1;
    }else if(action==='same-size'){
      if(!current()||!list.every(o=>o.kind==='icon'))return;
      for(const o of list)o.size=current().size;
    }else{
      const axis=action==='row'||action==='space-y'?'y':'x';
      if(!D.arrange(list,axis,action.startsWith('space'))){notice('先拉开两端对象，再按中心点等距排列。');return}
    }
    if(before!==snapshot())remember(before);
    refresh();notice(action==='discard'?'已移除 '+list.length+' 个对象。可撤销。':
      action==='clone'?'已复制 '+list.length+' 个对象。':'已同时调整 '+list.length+' 个对象。');
  }
  function doneGroup(){if(dragging)return;endGroup();refresh();notice('已退出多选。');stage.focus({preventScroll:true})}
  byId('multi').onclick=()=>{
    if(dragging)return;
    if(multi){doneGroup();return}
    startGroup();refresh();groupMessage();
  };
  byId('done').onclick=doneGroup;
  byId('mark-all').onclick=()=>{
    if(dragging)return;
    startGroup(false);objects.filter(o=>!o.locked).forEach(o=>marked.add(o));
    if(marked.has(current())){marked.delete(current());marked.add(current())}
    active=objects.indexOf([...marked].at(-1));refresh();groupMessage();
  };
  for(const k of ['row','col','space-x','space-y','same-size','clone','discard'])byId(k).onclick=()=>changeGroup(k);

  function remember(before=snapshot()){
    editSerial++;redoStack.length=0;historyStack.push(before);
    if(historyStack.length>60)historyStack.shift();
  }
  function setTitle(v){byId('title').value=v;byId('title').oninput()}
  byId('title').oninput=()=>{try{sessionStorage.setItem(workspaceKey+'.title',byId('title').value)}catch{}};
  function restore(from,to,message){
    if(!from.length||dragging)return;
    editSerial++;to.push(snapshot());const state=JSON.parse(from.pop());
    endGroup();objects=state.objects;active=state.active;
    if(state.group){multi=true;for(const i of state.group)if(objects[i])marked.add(objects[i])}
    setTitle(state.title);refresh();notice(message);
  }
  function thumb(i){
    const img=document.createElement('img');img.alt='';img.draggable=false;img.src=A.artUrl(i);return img;
  }
  function picture(o,el){
    if(!o.color)return;
    const code=D.key(o),i=icons.get(o.id);
    if(!colours.has(code)){
      const pending=A.artwork(i,o.color).then(blob=>URL.createObjectURL(blob));
      colours.set(code,pending);
    }
    const assign=url=>{
      if(!el.isConnected)return;
      if(el.namespaceURI===ns)el.setAttributeNS('http://www.w3.org/1999/xlink','xlink:href',url);
      else el.src=url;
    };
    colours.get(code).then(assign).catch(error=>{
      if(!el.isConnected||D.key(o)!==code)return;
      delete o.color;colours.delete(code);refresh();notice('保留原色。'+error.message);
    });
  }
  function drawStage(){
    stage.replaceChildren();
    objects.forEach((o,index)=>{
      const group=B.object(o,o.kind==='icon'?A.artUrl(icons.get(o.id)):null);
      group.dataset.index=index;
      if(o.locked)group.dataset.locked='true';
      stage.append(group);
      if(o.kind==='icon')picture(o,group.querySelector('image'));
      const box=group.getBBox(),pad=4;
      group.prepend(node('rect',{x:box.x-pad,y:box.y-pad,width:Math.max(12,box.width+2*pad),
        height:Math.max(14,box.height+2*pad),fill:'transparent',stroke:included(index)?'#148980':'none',
        'stroke-width':1.6,'stroke-dasharray':o.locked?'3 4':'6 4','pointer-events':'all'}));
      if(!multi&&index===active&&!o.locked){
        const h=matchMedia('(pointer:coarse)').matches?26:13;
        const handle=node('rect',{x:box.x+box.width+.5*pad-h/2,y:box.y+box.height+.5*pad-h/2,width:h,height:h,
          rx:3,fill:'#fff',stroke:'#187e7e','stroke-width':2,'data-scale':'true',cursor:'nwse-resize'});
        handle.append(node('title',{},'拖动调整大小'));group.append(handle);
      }
    });
    const used=new Set(objects.filter(o=>o.kind==='icon'&&o.color).map(D.key));
    for(const [code,load] of colours)if(!used.has(code)){
      load.then(url=>URL.revokeObjectURL(url)).catch(()=>{});colours.delete(code);
    }
    byId('empty').hidden=objects.length>0;
  }
  function choose(i,focus=false){
    editSerial++;active=i;refresh();if(focus)stage.focus({preventScroll:true});
  }
  function layers(){
    const parts=byId('parts'),panel=byId('origin'),stack=byId('layers');
    const pos=parts.scrollLeft,offset=stack.scrollTop;
    parts.replaceChildren();stack.replaceChildren();
    for(const [idx,o] of objects.entries()){
      const name=itemName(o),i=o.kind==='icon'?icons.get(o.id):null;
      const select=e=>{
        if(multi||e.shiftKey)toggleGroup(idx);else choose(idx);
        const target=(tab==='layers'?stack:parts).querySelector('[data-layer="'+idx+'"]');
        target?.focus({preventScroll:true});
      };
      if(i){
        const b=button('选中 '+name,select),img=thumb(i);
        b.dataset.layer=idx;b.append(img,document.createTextNode(name));parts.append(b);picture(o,img);
        b.setAttribute('aria-pressed',String(included(idx)));
      }
      if(tab==='layers'){
        const b=button('图层 '+(idx+1)+' '+name,select);
        b.dataset.layer=idx;b.setAttribute('aria-pressed',String(included(idx)));
        const text=document.createElement('span');text.textContent=(o.locked?'锁定 · ':'')+name;
        const badge=document.createElement('i');badge.textContent=o.kind==='text'?'T':o.kind==='panel'?(o.round?'○':'□'):o.kind==='line'?'—':'→';
        const img=i?thumb(i):badge;
        b.append(img,text,document.createTextNode(String(idx+1)));stack.prepend(b);
        if(i)picture(o,img);
      }
    }
    byId('total').textContent=objects.length+' 层';parts.hidden=!parts.childElementCount;parts.scrollLeft=pos;stack.scrollTop=offset;
    const o=current();
    panel.hidden=multi||o?.kind!=='icon';
    if(!panel.hidden){
      const i=icons.get(o.id);
      panel.querySelector('span').textContent=[i.name,A.label(i),i.license].join(' · ');
      byId('license').href='elements.html?part='+encodeURIComponent(o.id);
      byId('star').textContent=saved.has(o.id)?'★ 已收藏':'☆ 收藏';
      byId('swap').disabled=!!o.locked;
    }
    if(replacing&&(replacing!==o||o.locked))swap(null);
  }
  const updatePalette=A.palette(byId('color'),async tone=>{
    const o=current();if(!o||o.locked||tone===(o.color||''))return;
    const token=++editSerial;
    if(tone&&o.kind==='icon'){
      const code=o.id+'|'+tone;
      try{
        const blob=await A.artwork(icons.get(o.id),tone);
        if(token!==editSerial||current()!==o)return;
        if(!colours.has(code))colours.set(code,Promise.resolve(URL.createObjectURL(blob)));
      }catch(e){notice(e.message);return}
    }
    remember();if(tone)o.color=tone;else delete o.color;
    refresh();notice(tone?'已更新选中对象的配色。':'已还原默认配色。');
  });
  function refresh(){
    if(replacing&&(replacing!==current()||current()?.locked))swap(null);
    groupTools();drawStage();layers();
    if(byId('used').checked||byId('select').value==='recent')filterIcons();
    const o=current(),frozen=multi||!o||o.locked;
    byId('layer').replaceChildren(new Option('选择图层',-1),...objects.map((obj,i)=>new Option((i+1)+' · '+itemName(obj),i)));
    byId('layer').value=active;
    byId('selection').disabled=!objects.length;
    for(const key of ['x','y','size','rotation','height','duplicate','up','down','center','remove','bold','content','flip','matching'])byId(key).disabled=!!frozen;
    for(const child of byId('color').children)child.disabled=!!frozen;
    for(const key of ['save','png','new','note','to-plate'])byId(key).disabled=exporting||!objects.length;
    byId('undo').disabled=!historyStack.length;byId('redo').disabled=!redoStack.length;
    byId('lock').disabled=!o;byId('lock').textContent=o?.locked?'解锁':'锁定';
    byId('height-label').hidden=o?.kind!=='panel';
    byId('bold').hidden=byId('content-label').hidden=o?.kind!=='text';
    byId('flip').hidden=o?.kind!=='icon'&&o?.kind!=='arrow';
    byId('matching').hidden=o?.kind!=='icon'||!objects.some(v=>v!==o&&v.id===o.id&&!v.locked);
    updatePalette(o?.color);pressed('bold',o?.bold);pressed('flip',o?.flip);
    byId('size').max=o?.kind==='panel'?900:500;
    for(const key of ['x','y','size','rotation','height'])byId(key).value=o?.[key]??'';
    byId('content').value=o?.text||'';
    byId('size-label').textContent=({text:'字号',arrow:'长度',line:'长度',panel:'宽度'})[o?.kind]||'大小';
    byId('credits').textContent=credits();byId('credit-box').hidden=!usedIcons().length;
    try{sessionStorage.setItem(workspaceKey,JSON.stringify(objects))}catch{notice('此浏览器未能暂存图稿。请导出 SVG。')}
  }
  function swap(target){
    replacing=target;byId('replacing').hidden=!target;
    if(target){
      byId('tab-icons').click();byId('clear-filters').click();
      byId('replacing').querySelector('span').textContent='下一件将替换「'+itemName(target)+'」，保留尺寸与角度。';
      byId('search').focus();
    }
    page=0;filterIcons();
  }
  function placeItem(id,at){
    if(!replacing||current()!==replacing){add('icon',id,at);return}
    if(id===replacing.id){swap(null);notice('所选素材相同，保留原图。');return}
    remember();replacing.id=id;recent.touch(id);swap(null);refresh();
    notice('已替换为「'+icons.get(id).name+'」，请核对旁边的文字。');
  }
  function add(kind,id,at){
    if(objects.length>=maxObjects){notice('一张图最多容纳 '+maxObjects+' 个对象。');return}
    const n=objects.length;
    const o={kind,x:n?125+(n%4)*210:450,y:n?116+(Math.floor(n/4)%3)*146:260,
      size:({icon:155,text:24,panel:240,oval:180})[kind]||116,rotation:0};
    if(at){o.x=D.xy(at.x,900);o.y=D.xy(at.y,520)}
    if(kind==='icon'){o.id=id;recent.touch(id)}
    if(kind==='text')o.text='文字';
    remember();endGroup();
    if(kind==='panel'||kind==='oval'){
      o.kind='panel';o.round=kind==='oval';o.height=o.round?o.size:150;
      objects.unshift(o);active=0;
    }else{objects.push(o);active=n}
    refresh();
    if(kind==='text'){byId('content').focus();byId('content').select()}
    notice('已添加'+itemName(o)+'。');
  }

  const availableTemplates=B.all.filter(t=>t.ids.every(id=>icons.has(id)));
  const sortLabels=values=>[...new Set(values)].sort((a,b)=>a.localeCompare(b,'zh'));
  for(const category of sortLabels(catalog.items.map(i=>i.category)))byId('category').add(new Option(category,category));
  for(const domain of sortLabels(availableTemplates.map(t=>t.domain)))byId('template-domain').add(new Option(domain,domain));
  const dragType='application/x-experivisualization-icon';
  function filterIcons(){
    const pageSize=12,sel=byId('select').value,group=sel==='saved'?saved:sel==='recent'?recent:null;
    const ids=group?group.ids():null,used=byId('used').checked?new Set(usedIcons().map(i=>i.id)):null;
    const rows=lookup.find({query:byId('search').value,category:byId('category').value,source:byId('source').value,
      style:group?'':sel,ids:ids?new Set(ids.filter(id=>!used||used.has(id))):used});
    if(ids&&!byId('search').value){
      const order=new Map(ids.map((id,i)=>[id,i]));rows.sort((a,b)=>order.get(a.id)-order.get(b.id));
    }
    const count=Math.ceil(rows.length/pageSize);
    page=Math.max(0,Math.min(count-1,page));
    byId('page').textContent=count?(page+1)+' / '+count:'—';
    byId('prev').disabled=page===0;byId('next').disabled=page+1>=count;
    byId('results').textContent=rows.length.toLocaleString('en-US')+' 件 · '+(replacing?'点击替换':'点击或拖入');
    const grid=byId('icons');grid.replaceChildren();grid.scrollLeft=0;
    for(const i of rows.slice(page*pageSize,(page+1)*pageSize)){
      const b=button((replacing?'替换为 ':'添加 ')+i.name+' · '+i.originalName+' · '+A.label(i),()=>placeItem(i.id));
      const name=document.createElement('span');name.textContent=i.name;
      b.append(thumb(i),name);b.draggable=true;b.dataset.art=i.id;
      b.ondragstart=e=>{e.dataTransfer.setData(dragType,i.id);e.dataTransfer.effectAllowed='copy'};
      b.ondragend=()=>stage.classList.remove('fc-target');grid.append(b);
    }
    if(!count){
      const hint=document.createElement('p');
      hint.textContent=sel==='saved'&&!saved.ids().length?'收藏后，常用素材会出现在这里。':sel==='recent'&&!recent.ids().length?'用过的插图会显示在这里。':'没有匹配的插图，请调整筛选条件。';
      grid.append(hint);
    }
  }
  for(const k of ['search','category','source','select','used'])byId(k)[k==='search'?'oninput':'onchange']=()=>{page=0;filterIcons()};
  byId('clear-filters').onclick=()=>{
    for(const k of ['search','category','source','select'])byId(k).value='';
    byId('used').checked=false;page=0;filterIcons();
  };
  byId('prev').onclick=()=>{page--;filterIcons()};
  byId('next').onclick=()=>{page++;filterIcons()};
  byId('star').onclick=()=>{
    const o=current();if(o?.kind!=='icon')return;
    const ok=saved.toggle(o.id);layers();filterIcons();
    notice(!ok?'当前浏览器无法保存收藏。':saved.has(o.id)?'已加入本机收藏。':'已从本机收藏移除。');
  };
  window.addEventListener('storage',()=>{saved.read();recent.read();filterIcons();layers()});
  byId('swap').onclick=()=>{if(current()?.kind==='icon'&&!current().locked)swap(current())};
  byId('stop-swap').onclick=()=>swap(null);
  function useTemplate(t,part,lang=byId('language').value){
    const list=B.make(t,lang);
    if(!validState(list)){notice('这张模板需要不同的素材目录。请刷新后重试。');return}
    remember();endGroup();objects=list;
    active=objects.findIndex(o=>o.kind==='icon'&&o.id===part);
    if(active<0)active=objects.findIndex(o=>o.kind==='icon');
    setTitle(B.localize(t,lang).title);if(current())recent.touch(current().id);
    refresh();notice('已选中「'+itemName(current())+'」。可调整、替换部件或查看署名。');
    if(matchMedia('(max-width:760px)').matches)requestAnimationFrame(()=>stage.scrollIntoView({block:'center'}));
  }
  function filterTemplates(){
    const area=byId('templates'),domain=byId('template-domain').value,q=A.normalize(byId('template-search').value);
    const ids=q?new Set(lookup.find({query:q}).map(i=>i.id)):null;
    area.replaceChildren();area.scrollLeft=area.scrollTop=0;
    for(const t of availableTemplates){
      if(domain&&t.domain!==domain)continue;
      const s=A.normalize(B.keywords(t));
      if(ids&&!t.ids.some(id=>ids.has(id))&&!q.split(' ').every(w=>s.includes(w)))continue;
      const b=button('载入 '+t.title,()=>{
        if(objects.length&&!confirm('用「'+t.title+'」替换当前构图？可撤销。'))return;
        useTemplate(t);
      });
      b.dataset.template=t.key;
      const lang=byId('language').value;
      b.append(B.preview(t,id=>A.artUrl(icons.get(id)),lang),document.createTextNode(B.localize(t,lang).title));area.append(b);
    }
    byId('template-count').textContent=area.childElementCount+' 张可编辑模板';
  }
  byId('template-search').oninput=byId('template-domain').onchange=byId('language').onchange=filterTemplates;
  function switchTo(which){
    tab=which;
    for(const k of ['icons','templates','layers']){
      pressed('tab-'+k,k===tab);byId(k.slice(0,-1)+'-pane').hidden=k!==tab;
    }
    if(tab!=='icons'&&replacing)swap(null);
    if(tab==='templates')filterTemplates();
    else if(tab==='layers')layers();
    else filterIcons();
  }
  for(const k of ['icons','templates','layers'])byId('tab-'+k).onclick=()=>switchTo(k);
  byId('start').onclick=()=>{switchTo('templates');byId('template-search').focus({preventScroll:true});byId('template-pane').scrollIntoView({block:'nearest'})};
  for(const kind of ['text','arrow','line','panel','oval'])byId(kind).onclick=()=>add(kind);
  function update(fn,reselect=false,canLock=false){
    const o=current();if(multi||!o||(o.locked&&!canLock)||dragging)return;
    const before=snapshot();fn(o);
    if(before!==snapshot())remember(before);
    refresh();if(reselect)stage.focus({preventScroll:true});
  }
  for(const k of ['x','y','size','rotation','height']){
    const el=byId(k);
    el.onchange=()=>update(o=>{
      if(el.value!==''&&Number.isFinite(el.valueAsNumber))o[k]=Math.max(+el.min,Math.min(+el.max,Math.round(el.valueAsNumber)));
    });
  }
  byId('content').onchange=()=>update(o=>{if(o.kind==='text')o.text=byId('content').value.slice(0,80)});
  byId('layer').onchange=e=>choose(Number(e.target.value));
  byId('undo').onclick=()=>restore(historyStack,redoStack,'已撤销。');
  byId('redo').onclick=()=>restore(redoStack,historyStack,'已重做。');
  byId('new').onclick=()=>{
    if(dragging||!objects.length||!confirm('新建空白画布？可以撤销恢复。'))return;
    remember();endGroup();objects=[];active=-1;setTitle('');refresh();notice('已新建空白画布。');
  };
  byId('duplicate').onclick=()=>update(o=>{
    if(objects.length>=maxObjects){notice('一张图最多容纳 '+maxObjects+' 个对象。');return}
    objects.push({...o,x:o.x+(o.x>850?-24:24),y:o.y+(o.y>470?-24:24)});active=objects.length-1;
  });
  byId('remove').onclick=()=>update(()=>{objects.splice(active,1);active=Math.min(active,objects.length-1)});
  byId('up').onclick=()=>update(o=>{objects.splice(active,1);objects.push(o);active=objects.length-1});
  byId('down').onclick=()=>update(o=>{objects.splice(active,1);objects.unshift(o);active=0});
  byId('center').onclick=()=>update(o=>{o.x=450});
  byId('lock').onclick=()=>update(o=>{o.locked=!o.locked;if(o.locked&&replacing)swap(null)},false,true);
  for(const k of ['bold','flip'])byId(k).onclick=()=>update(o=>{o[k]=!o[k]});
  byId('matching').onclick=()=>update(o=>{
    let n=0;
    for(const v of objects)if(v!==o&&v.kind==='icon'&&!v.locked&&v.id===o.id){
      if(o.color)v.color=o.color;else delete v.color;
      n++;
    }
    notice('已同步另外 '+n+' 个同款部件的配色。');
  });
  const studio=byId('stage').closest('.ev-studio');
  byId('grid').onchange=()=>studio.classList.toggle('fc-snap',byId('grid').checked);
  byId('focus').onclick=()=>{
    const focus=studio.classList.toggle('fc-focused');pressed('focus',focus);byId('focus').textContent=focus?'显示侧栏':'专注';
  };
  document.addEventListener('keydown',e=>{
    if(e.defaultPrevented||dragging||e.isComposing||e.altKey||e.target.closest('input,textarea,select,[contenteditable],dialog'))return;
    const k=e.key.toLowerCase(),cmd=e.ctrlKey||e.metaKey;
    if(k==='escape'&&multi){doneGroup();return}
    if(k==='escape'&&replacing){swap(null);return}
    if(k==='escape'&&studio.classList.contains('fc-focused')){byId('focus').click();return}
    if(!studio.contains(e.target))return;
    if(cmd&&k==='a'&&objects.length){e.preventDefault();byId('mark-all').click();stage.focus({preventScroll:true});return}
    if(cmd&&['z','y','d'].includes(k)){
      e.preventDefault();byId(k==='d'?(multi?'clone':'duplicate'):k==='y'||e.shiftKey?'redo':'undo').click();return;
    }
    if(e.target!==stage||cmd)return;
    if(k==='delete'||k==='backspace'){e.preventDefault();byId(multi?'discard':'remove').click();return}
    const dir={arrowleft:[-1,0],arrowright:[1,0],arrowup:[0,-1],arrowdown:[0,1]}[k];
    if(!dir)return;
    e.preventDefault();
    const step=e.shiftKey?10:1;
    if(multi){
      const set=selection(),before=snapshot();
      moveSet(set,set,dir[0]*step,dir[1]*step);
      if(before!==snapshot())remember(before);
      refresh();return;
    }
    update(o=>{o.x=D.xy(o.x+dir[0]*step,900);o.y=D.xy(o.y+dir[1]*step,520)},true);
  });

  const point=e=>new DOMPoint(e.clientX,e.clientY).matrixTransform(stage.getScreenCTM().inverse());
  const snapPoint=(v,max)=>D.xy(byId('grid').checked?Math.round(v/10)*10:v,max);
  stage.ondragover=e=>{
    if(!e.dataTransfer.types.includes(dragType))return;
    e.preventDefault();e.dataTransfer.dropEffect='copy';stage.classList.add('fc-target');
  };
  stage.ondragleave=()=>stage.classList.remove('fc-target');
  stage.ondrop=e=>{
    e.preventDefault();stage.classList.remove('fc-target');
    const id=e.dataTransfer.getData(dragType),at=point(e);
    if(icons.has(id))placeItem(id,{x:snapPoint(at.x,900),y:snapPoint(at.y,520)});
  };
  stage.onpointerdown=e=>{
    const hit=e.target.closest('g[data-index]');
    if(!hit||dragging||e.button!==0||!e.isPrimary)return;
    e.preventDefault();stage.focus({preventScroll:true});
    const i=+hit.dataset.index;
    if(e.shiftKey||multi&&!marked.has(objects[i])){toggleGroup(i);return}
    if(!multi)active=i;
    const at=point(e),o=objects[i];
    if(o.locked){refresh();notice('对象已锁定。可在对象设置中解锁。');return}
    dragging={pointer:e.pointerId,o,dx:o.x-at.x,dy:o.y-at.y,before:snapshot(),
      scale:e.target.hasAttribute('data-scale'),size:o.size,height:o.height,distance:Math.max(1,Math.hypot(at.x-o.x,at.y-o.y))};
    if(multi){
      const set=selection();
      Object.assign(dragging,{set,origins:set.map(({x,y})=>({x,y})),x:o.x,y:o.y,
        startX:e.clientX,startY:e.clientY,moved:false});
    }
    stage.setPointerCapture(e.pointerId);refresh();
  };
  stage.onpointermove=e=>{
    const d=dragging;
    if(!d||e.pointerId!==d.pointer||(!d.set&&d.o!==current()))return;
    const at=point(e),o=d.o;
    if(d.set){
      if(!d.moved&&Math.hypot(e.clientX-d.startX,e.clientY-d.startY)<3)return;
      d.moved=true;
      moveSet(d.set,d.origins,snapPoint(at.x+d.dx,900)-d.x,snapPoint(at.y+d.dy,520)-d.y);
      for(const v of d.set)stage.children[objects.indexOf(v)].setAttribute('transform',B.transform(v));
      return;
    }
    if(d.scale){
      const ratio=Math.hypot(at.x-o.x,at.y-o.y)/d.distance;
      o.size=Math.max(8,snapPoint(d.size*ratio,o.kind==='panel'?900:500));
      if(o.kind==='panel'){o.height=Math.max(1,snapPoint(d.height*ratio,520));byId('height').value=o.height}
      byId('size').value=o.size;drawStage();return;
    }
    o.x=snapPoint(at.x+d.dx,900);o.y=snapPoint(at.y+d.dy,520);
    stage.children[active].setAttribute('transform',B.transform(o));
    byId('x').value=o.x;byId('y').value=o.y;
  };
  stage.onpointerup=stage.onpointercancel=stage.onlostpointercapture=e=>{
    if(!dragging||e.pointerId!==dragging.pointer)return;
    const d=dragging;dragging=null;
    if(d.set&&!d.moved&&e.type==='pointerup'){toggleGroup(objects.indexOf(d.o));return}
    if(d.before!==snapshot())remember(d.before);
    refresh();
  };
  async function render(mode){
    if(exporting||!objects.length)return;
    const plate=mode==='plate',target=plate?window.open('about:blank','_blank'):null;
    const state={title:title(),objects:JSON.parse(JSON.stringify(objects))},name=filename();
    exporting=true;refresh();notice('正在准备图稿…');
    try{
      if(plate&&!target)throw Error('浏览器未打开新标签页。请允许本站弹窗，或下载后单独导入。');
      const {text,embedded,attribution}=await D.assemble(state,icons,catalog,!plate);
      const blob=A.svgBlob(text);
      if(plate){
        const data={title:state.title,caption:attribution,type:'svg',text,kind:'科研插图'};
        if(embedded){
          data.type='png';data.src=await A.asURL(await A.toPNG(blob,2700,1560));
          delete data.text;data.kind='科研插图 · PNG';
        }else window.ETPlate.safeSVG(text);
        D.handoff(data,target);notice(embedded?'含独立嵌入的素材。已将透明 PNG 和署名放入新图版。':'已将矢量图与署名放入新图版。');
      }else if(mode==='svg'){
        A.download(name+'.svg',blob);
        notice('已导出可重新编辑的 SVG，含 '+state.objects.length+' 个对象。'+(embedded?'其中 '+embedded+' 件复杂插图按独立 SVG 嵌入。':''));
      }else{
        A.download(name+'.png',await A.toPNG(blob,2700,1560));notice('已导出 2700 × 1560 透明 PNG。素材署名可在下方单独下载。');
      }
    }catch(error){if(target&&!target.closed)target.close();notice('未能完成导出。'+error.message)}
    finally{exporting=false;refresh()}
  }
  byId('save').onclick=()=>render('svg');
  byId('png').onclick=()=>render('png');
  byId('to-plate').hidden=location.protocol==='file:';
  byId('to-plate').onclick=()=>render('plate');
  byId('download-credits').onclick=()=>A.download(filename()+'-credits.txt',new Blob([credits()],{type:'text/plain;charset=utf-8'}));
  const drawingFormat='ExperiVisualization-composition-v1';
  if (window.ExperiRecord) {
    byId('note').hidden=false;
    byId('note').onclick=()=>{
      if(!objects.length)return;
      const items=usedIcons();
      const context=[objects.length+' 个对象 · '+items.length+' 种素材',
        ...items.map(i=>[i.name,i.author,i.license].join(' · ')),
        '图稿项目记录构图和部件编号。请另存带素材与完整署名的 SVG。'].join('\n');
      window.ExperiRecord.capture({tool:'ExperiVisualization',title:title(),context,source:'visualization/compose.html',
        attachmentNote:'包含文字和图层，需相同素材目录才能编辑。',
        assets:[{name:'ExperiVisualization-drawing.json',text:JSON.stringify({format:drawingFormat,version:1,title:title(),revision:catalog.revision,objects})}]});
    };
  }
  byId('open').onclick=()=>byId('file').click();
  byId('file').onchange=async event=>{
    const input=event.target,file=input.files[0];if(!file)return;
    try{
      let saved;
      if(/\.json$/i.test(file.name)||file.type==='application/json'){
        if(file.size>1_000_000)throw Error('图稿 JSON 超过 1 MB。');
        saved=JSON.parse(await file.text());
        if(saved?.format!==drawingFormat)throw Error('请选择绘图画布的图稿附件。');
      }else{
      // Exported files keep all editable state before the first embedded illustration.
      const prefix = await file.slice(0,1_000_000).text();
      const end = prefix.indexOf('</metadata>');
      let documentText;
      if (end >= 0) documentText = prefix.slice(0,end+'</metadata>'.length)+'</svg>';
      else if (file.size <= 100_000_000) documentText = await file.text();
      else throw Error('大文件开头缺少本画布的构图记录。');
      const xml=new DOMParser().parseFromString(documentText,'image/svg+xml');
      const meta=xml.getElementById('experivisualization-composition');
      if(!meta||xml.querySelector('parsererror'))throw Error('请选择本画布导出的 SVG。');
      saved=JSON.parse(meta.textContent);
      }
      if(saved.version!==1||!validState(saved.objects))throw Error('无法恢复这些对象或当前素材目录缺少相应条目。');
      remember();setTitle(String(saved.title || file.name.replace(/\.(?:svg|json)$/i,'')).slice(0,80));
      endGroup();objects=saved.objects;active=objects.length-1;refresh();notice('已恢复 '+objects.length+' 个对象。');
    }catch(error){notice('打开失败。'+error.message);}finally{input.value='';}
  };
  byId('copy').onclick=async()=>{
    try{await navigator.clipboard.writeText(credits());notice('已复制素材署名。');}catch{notice('请选中署名文字后复制。');}
  };

  try{
    byId('title').value=(sessionStorage.getItem(workspaceKey+'.title')||'').slice(0,80);
    const stored=JSON.parse(sessionStorage.getItem(workspaceKey));
    if(validState(stored)){objects=stored;active=objects.length-1}
  }catch{}
  filterIcons();refresh();
  notice(objects.length?'已恢复此标签页的图稿。':'可拖入部件、选择模板或打开已导出的 SVG。');
  function receiveRequest(){
    const url=new URL(location.href),params=url.searchParams;
    if(params.has('lang'))byId('language').value=B.language(params.get('lang'));
    if(params.has('templates')){
      if(availableTemplates.some(t=>t.domain===params.get('templates')))byId('template-domain').value=params.get('templates');
      switchTo('templates');
    }
    const incoming=byId('incoming'),template=availableTemplates.find(t=>t.key===params.get('example'));
    function clearRequest(){
      incoming.hidden=true;incoming.replaceChildren();
      for(const k of ['example','part','add','tone','lang'])params.delete(k);
      if(url.hash.startsWith('#pick='))url.hash='';
      try{history.replaceState(history.state,'',url)}catch{}
    }
    function request(message,options){
      incoming.replaceChildren();incoming.hidden=false;
      const text=document.createElement('span');text.textContent=message;incoming.append(text);
      for(const [label,fn] of [...options,['保留当前画布',clearRequest]]){
        const el=button(label,fn);el.textContent=label;incoming.append(el);
      }
    }
    if(template){
      const load=()=>{useTemplate(template,params.get('part'),B.language(params.get('lang')));clearRequest()};
      if(!objects.length)load();
      else request('当前画布有内容。可载入「'+template.title+'」替换构图，随后可撤销。',[['载入示例',load]]);
    }else if(params.has('add')||url.hash.startsWith('#pick=')){
      const item=icons.get(params.get('add')),tone=params.get('tone')||'';
      const rows=params.has('add')?(item&&(!tone||A.toneOK(tone))?[[item,tone]]:[]):A.parseList(url.hash.slice(6),icons);
      const put=replace=>{
        if(!replace&&objects.length+rows.length>maxObjects){notice('画布剩余空间不足，请新建或移除部分图层。');return}
        if(!replace&&rows.length===1&&objects.length){
          add('icon',rows[0][0].id);if(rows[0][1])current().color=rows[0][1];
        }else{
          remember();endGroup();
          if(replace){objects=[];setTitle('')}
          active=objects.length;objects.push(...D.layout(rows));
          for(const [i] of rows)recent.touch(i.id);
        }
        refresh();clearRequest();notice('已从插图库加入 '+rows.length+' 件素材。');
      };
      if(!rows.length){notice('素材链接无效，已保留当前图稿。');clearRequest()}
      else if(!objects.length||rows.length===1&&objects.length<maxObjects)put(false);
      else request('收到 '+rows.length+' 件素材。当前画布有 '+objects.length+' 个对象。操作可以撤销。',
        [...(objects.length+rows.length<=maxObjects?[['追加到画布',()=>put(false)]]:[]),['新建并载入',()=>put(true)]]);
    }
  }
  receiveRequest();
  window.addEventListener('hashchange',()=>{if(location.hash.startsWith('#pick='))receiveRequest()});
})();
