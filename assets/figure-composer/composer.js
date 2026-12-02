'use strict';
(() => {
  const byId = id => document.getElementById('fc-' + id);
  const catalog = window.ExperiElementCatalog;
  const notice = message => { byId('status').textContent = message; };
  if (!catalog?.items?.length) { notice('素材目录未载入，请刷新页面。'); return; }
  const icons = new Map(catalog.items.map(item => [item.id, item]));
  const folder = new URL('../assets/scientific-elements/', location.href);
  const svgNS = 'http://www.w3.org/2000/svg';
  const xlink = 'http://www.w3.org/1999/xlink';
  const workspaceKey = 'ExperiVisualization.figureComposer.v1';
  const maxObjects = 60;
  const stage = byId('stage');
  const sourceCache = new Map();
  const historyStack = [];
  let objects = [], active = -1, dragging = null;

  function element(tag, attrs, text) {
    const node = document.createElementNS(svgNS, tag);
    for (const [key, value] of Object.entries(attrs || {})) node.setAttribute(key, value);
    if (text !== undefined) node.textContent = text;
    return node;
  }
  function validState(list) {
    return Array.isArray(list) && list.length <= maxObjects && list.every(o =>
      o && ['icon','text','arrow'].includes(o.kind) &&
      (o.kind !== 'icon' || icons.has(o.id)) &&
      (o.kind !== 'text' || (typeof o.text === 'string' && o.text.length <= 80)) &&
      [['x',0,900],['y',0,520],['size',8,500],['rotation',-180,180]].every(
        ([key, min, max]) => Number.isFinite(o[key]) && o[key] >= min && o[key] <= max));
  }
  const itemName = o => o.kind === 'icon' ? icons.get(o.id).name : o.kind === 'text' ? o.text || '文字' : '箭头';
  function drawObject(o, href) {
    const group = element('g', {transform:'translate(' + o.x + ' ' + o.y + ') rotate(' + o.rotation + ')'});
    if (o.kind === 'icon') {
      const image = element('image', {x:-o.size/2,y:-o.size/2,width:o.size,height:o.size,preserveAspectRatio:'xMidYMid meet'});
      image.setAttributeNS(xlink, 'xlink:href', href || new URL(icons.get(o.id).svg,folder).href);
      group.append(image);
    } else if (o.kind === 'text') {
      group.append(element('text', {'text-anchor':'middle',dy:'.34em','font-size':o.size,
        'font-family':'Arial, sans-serif',fill:'#203640'}, o.text));
    } else {
      const end = o.size/2, head = Math.min(20,o.size*.24);
      group.append(element('path', {d:'M '+(-end)+' 0 H '+end+' M '+(end-head)+' '+(-head*.55)+' L '+end+' 0 '+(end-head)+' '+(head*.55),
        fill:'none',stroke:'#344e5b','stroke-width':Math.max(2,Math.min(6,o.size/28)),'stroke-linecap':'round','stroke-linejoin':'round'}));
    }
    return group;
  }
  const usedIcons = () => Array.from(new Set(objects.filter(o=>o.kind==='icon').map(o=>o.id))).map(id=>icons.get(id));
  function credits() {
    return usedIcons().map(i => [i.originalName || i.name, i.name, i.author, i.authorUrl,
      'Bioicons', i.license, i.licenseUrl, i.url].filter(Boolean).join(' · ')).join('\n');
  }
  function drawStage() {
    stage.replaceChildren();
    objects.forEach((o,index) => {
      const group = drawObject(o);
      group.dataset.index = index;
      stage.append(group);
      const box = group.getBBox();
      const hit = element('rect', {x:box.x-4,y:box.y-4,width:Math.max(12,box.width+8),
        height:Math.max(14,box.height+8),fill:'transparent',stroke:index===active?'#934263':'none',
        'stroke-width':1.4,'stroke-dasharray':'5 4','pointer-events':'all'});
      group.prepend(hit);
    });
    byId('empty').hidden = objects.length > 0;
  }
  function refresh() {
    drawStage();
    const current = objects[active];
    const layer = byId('layer');
    layer.replaceChildren(...objects.map((o,i)=>new Option((i+1)+' · '+itemName(o),i)));
    layer.value = active;
    byId('selection').disabled = !current;
    byId('save').disabled = !objects.length;
    byId('undo').disabled = !historyStack.length;
    byId('content-label').hidden = current?.kind !== 'text';
    if (current) {
      for (const key of ['x','y','size','rotation']) byId(key).value = current[key];
      byId('content').value = current.text || '';
      byId('size-label').textContent = current.kind==='text' ? '字号' : current.kind==='arrow' ? '箭头长度' : '素材大小';
    }
    byId('credits').textContent = credits();
    byId('credit-box').hidden = !usedIcons().length;
    try {sessionStorage.setItem(workspaceKey,JSON.stringify(objects));} catch {}
  }
  const snapshot = () => JSON.stringify(objects);
  function remember(state = snapshot()) {
    historyStack.push(state);
    if (historyStack.length>35) historyStack.shift();
  }
  function add(kind,id) {
    if (objects.length >= maxObjects) { notice('一张图最多容纳 '+maxObjects+' 个对象。'); return; }
    remember();
    const n = objects.length;
    const o = {kind,x:150+(n%4)*190,y:145+(Math.floor(n/4)%3)*120,size:kind==='text'?24:kind==='arrow'?100:135,rotation:0};
    if (kind==='icon') o.id=id;
    if (kind==='text') o.text='文字';
    objects.push(o); active = n; refresh();
    if (kind==='text') { byId('content').focus(); byId('content').select(); }
    notice('已添加'+itemName(o)+'。');
  }
  function filterIcons() {
    const q=byId('search').value.toLowerCase().trim();
    const found=catalog.items.filter(i=>[i.name,i.id,i.category,...(Array.isArray(i.tags)?i.tags:[])].join(' ').toLowerCase().includes(q));
    byId('icon').replaceChildren(...found.map(i=>new Option(i.name,i.id)));
    byId('add-icon').disabled=!found.length;
    if (!found.length) notice('没有匹配的素材。');
  }
  byId('search').addEventListener('input',filterIcons);
  byId('add-icon').onclick=()=>{ if(icons.has(byId('icon').value)) add('icon',byId('icon').value); };
  byId('text').onclick=()=>add('text');
  byId('arrow').onclick=()=>add('arrow');
  byId('layer').onchange=()=>{active=Number(byId('layer').value);refresh();};
  for (const key of ['x','y','size','rotation']) {
    byId(key).onchange=()=>{
      const input=byId(key);
      if (!objects[active]) return;
      if (!input.value || !input.checkValidity()) {notice('请输入 '+input.min+' 至 '+input.max+' 的整数。');refresh();return;}
      remember();objects[active][key]=input.valueAsNumber;refresh();
    };
  }
  byId('content').onchange=()=>{if(objects[active]?.kind==='text'){remember();objects[active].text=byId('content').value;refresh();}};
  byId('up').onclick=()=>{if(active<0||active===objects.length-1)return;remember();objects.push(objects.splice(active,1)[0]);active=objects.length-1;refresh();};
  byId('remove').onclick=()=>{if(active<0)return;remember();objects.splice(active,1);active=Math.min(active,objects.length-1);refresh();};
  byId('undo').onclick=()=>{if(!historyStack.length)return;objects=JSON.parse(historyStack.pop());active=objects.length-1;refresh();notice('已撤销上一步。');};
  const point = event => new DOMPoint(event.clientX,event.clientY).matrixTransform(stage.getScreenCTM().inverse());
  stage.onpointerdown = e => {
    const hit=e.target.closest('g[data-index]');
    if(!hit||dragging||e.button!==0)return;
    e.preventDefault();active=Number(hit.dataset.index);
    const at=point(e), o=objects[active];
    dragging={pointer:e.pointerId, dx:o.x-at.x,dy:o.y-at.y,before:snapshot()};
    stage.setPointerCapture(e.pointerId);refresh();
  };
  stage.onpointermove=e=>{
    if(!dragging||e.pointerId!==dragging.pointer)return;
    const at=point(e),o=objects[active];
    o.x=Math.max(0,Math.min(900,Math.round(at.x+dragging.dx)));
    o.y=Math.max(0,Math.min(520,Math.round(at.y+dragging.dy)));
    stage.children[active].setAttribute('transform','translate('+o.x+' '+o.y+') rotate('+o.rotation+')');
    byId('x').value=o.x;byId('y').value=o.y;
  };
  stage.onpointerup=stage.onpointercancel=e=>{
    if(!dragging||e.pointerId!==dragging.pointer)return;
    if(dragging.before!==snapshot())remember(dragging.before);
    dragging=null;refresh();
  };
  async function getVector(icon) {
    if (location.protocol==='file:') {
      if (!window.ExperiElementSVGs?.[icon.id]) {
        const src = new URL(icon.bundle,folder).href;
        if (!sourceCache.has(src)) {
          sourceCache.set(src,new Promise((resolve,reject)=>{
            const script=document.createElement('script');script.src=src;
            script.onload=resolve;script.onerror=()=>{sourceCache.delete(src);reject(Error('本地素材包未载入。'));};
            document.head.append(script);
          }));
        }
        await sourceCache.get(src);
      }
      const raw=window.ExperiElementSVGs?.[icon.id];
      if (!raw) throw Error('缺少所选素材的原始 SVG。');
      return new Blob([raw],{type:'image/svg+xml'});
    }
    const response=await fetch(new URL(icon.svg,folder));
    if(!response.ok)throw Error('未能读取 '+icon.name+' 的 SVG。');
    return new Blob([await response.arrayBuffer()],{type:'image/svg+xml'});
  }
  async function embed(icon) {
    const blob=await getVector(icon);
    return new Promise((resolve,reject)=>{
      const reader=new FileReader();reader.onload=()=>resolve(reader.result);reader.onerror=reject;reader.readAsDataURL(blob);
    });
  }
  byId('save').onclick=async()=>{
    const state=structuredClone(objects), sources=usedIcons(), attribution=credits();
    byId('save').disabled=true;
    try {
      const images=new Map(await Promise.all(sources.map(async i=>[i.id,await embed(i)])));
      const svg=element('svg',{viewBox:'0 0 900 520',width:900,height:520});
      svg.append(element('title',{},'ExperiVisualization 科研示意图'),element('desc',{},attribution),
        element('metadata',{id:'experivisualization-composition'},JSON.stringify({version:1,revision:catalog.revision,objects:state})));
      for(const o of state) svg.append(drawObject(o,images.get(o.id)));
      const url=URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(svg)],{type:'image/svg+xml'}));
      const a=document.createElement('a');a.href=url;a.download='ExperiVisualization-figure.svg';a.click();setTimeout(()=>URL.revokeObjectURL(url),5000);
      notice('已导出 SVG，素材和署名已嵌入。');
    } catch(error) {notice('导出失败。'+(error.message||'请重新加载后再试。'));}
    finally {byId('save').disabled=!objects.length;}
  };
  byId('open').onclick=()=>byId('file').click();
  byId('file').onchange=async event=>{
    const input=event.target,file=input.files[0];if(!file)return;
    try{
      if(file.size>100_000_000)throw Error('文件超过 100 MB。');
      const xml=new DOMParser().parseFromString(await file.text(),'image/svg+xml');
      const meta=xml.getElementById('experivisualization-composition');
      if(!meta||xml.querySelector('parsererror'))throw Error('请选择本画布导出的 SVG。');
      const saved=JSON.parse(meta.textContent);
      if(saved.version!==1||!validState(saved.objects))throw Error('无法恢复这些对象或当前素材目录缺少相应条目。');
      remember();objects=saved.objects;active=objects.length-1;refresh();notice('已恢复 '+objects.length+' 个对象。');
    }catch(error){notice('打开失败。'+error.message);}finally{input.value='';}
  };
  byId('copy').onclick=async()=>{
    try{await navigator.clipboard.writeText(credits());notice('已复制素材署名。');}catch{notice('请选中署名文字后复制。');}
  };
  try {
    const saved=JSON.parse(sessionStorage.getItem(workspaceKey));
    if(validState(saved)){objects=saved;active=objects.length-1;}
  }catch {}
  filterIcons();refresh();
  const url=new URL(location.href), initial=url.searchParams.get('add');
  if(initial && icons.has(initial)){
    add('icon',initial);url.searchParams.delete('add');
    try{history.replaceState(null,'',url);}catch{}
  }
})();
