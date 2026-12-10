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
  const redoStack = [];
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
      i.collection || 'Bioicons', i.license, i.licenseUrl, i.url, i.modification,
      i.noticeKey && catalog.licenseTexts?.[i.noticeKey]].filter(Boolean).join(' · ')).join('\n');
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
      if (index === active) {
        const handle = element('rect', {x:box.x+box.width-3,y:box.y+box.height-3,width:10,height:10,
          rx:2,fill:'#fff',stroke:'#934263','stroke-width':2,'data-scale':'true',cursor:'nwse-resize'});
        handle.append(element('title',{},'拖动调整大小'));
        group.append(handle);
      }
    });
    byId('empty').hidden = objects.length > 0;
  }
  function refresh() {
    drawStage();
    if (byId('used').checked) filterIcons();
    const current = objects[active];
    const layer = byId('layer');
    layer.replaceChildren(...objects.map((o,i)=>new Option((i+1)+' · '+itemName(o),i)));
    layer.value = active;
    byId('selection').disabled = !objects.length;
    for (const key of ['x','y','size','rotation','duplicate','up','remove']) byId(key).disabled = !current;
    byId('new').disabled = !objects.length;
    byId('save').disabled = !objects.length;
    byId('undo').disabled = !historyStack.length;
    byId('redo').disabled = !redoStack.length;
    byId('content-label').hidden = current?.kind !== 'text';
    if (current) {
      for (const key of ['x','y','size','rotation']) byId(key).value = current[key];
      byId('content').value = current.text || '';
      byId('size-label').textContent = current.kind==='text' ? '字号' : current.kind==='arrow' ? '箭头长度' : '素材大小';
    } else {
      for (const key of ['x','y','size','rotation','content']) byId(key).value = '';
      byId('size-label').textContent = '大小';
    }
    byId('credits').textContent = credits();
    byId('credit-box').hidden = !usedIcons().length;
    try {sessionStorage.setItem(workspaceKey,JSON.stringify(objects));} catch {}
  }
  const snapshot = () => JSON.stringify(objects);
  function remember(state = snapshot()) {
    redoStack.length = 0;
    historyStack.push(state);
    if (historyStack.length>35) historyStack.shift();
  }
  function add(kind,id,at) {
    if (objects.length >= maxObjects) { notice('一张图最多容纳 '+maxObjects+' 个对象。'); return; }
    remember();
    const n = objects.length;
    const o = {kind,x:150+(n%4)*190,y:145+(Math.floor(n/4)%3)*120,size:kind==='text'?24:kind==='arrow'?100:135,rotation:0};
    if (at) {
      o.x = Math.max(0, Math.min(900, Math.round(at.x)));
      o.y = Math.max(0, Math.min(520, Math.round(at.y)));
    }
    if (kind==='icon') o.id=id;
    if (kind==='text') o.text='文字';
    objects.push(o); active = n; refresh();
    if (kind==='text') { byId('content').focus(); byId('content').select(); }
    notice('已添加'+itemName(o)+'。');
  }
  const normalize = value => value.normalize('NFKC').toLowerCase().replace(/[_‐–—-]+/gu,' ');
  const searchIndex = new Map(catalog.items.map(item => [item.id, normalize(
    [item.name, item.originalName, item.category, item.upstreamCategory, ...item.tags].join(' '))]));
  const pageSize = 12;
  let page = 0;
  for (const category of new Set(catalog.items.map(item => item.category))) {
    byId('category').add(new Option(category, category));
  }
  function thumb(item) {
    const image = document.createElement('img');
    image.src = new URL(item.svg, folder).href;
    image.alt = '';
    image.draggable = false;
    return image;
  }
  const dragType = 'application/x-experivisualization-icon';
  function filterIcons() {
    const words = normalize(byId('search').value).trim().split(/\s+/).filter(Boolean);
    const used = byId('used').checked ? new Set(usedIcons().map(i=>i.id)) : null;
    const found = catalog.items.filter(item => (!used || used.has(item.id)) &&
      (!byId('category').value || byId('category').value === item.category) &&
      (!byId('source').value || byId('source').value === (item.collection || 'Bioicons')) &&
      words.every(word => searchIndex.get(item.id).includes(word)));
    const pages = Math.ceil(found.length / pageSize);
    page = Math.max(0, Math.min(page, pages - 1));
    const buttons = found.slice(page*pageSize, (page+1)*pageSize).map(item => {
      const button = document.createElement('button');
      button.type = 'button';
      button.draggable = true;
      button.title = item.name + ' · ' + item.originalName;
      button.setAttribute('aria-label','添加' + item.name);
      const label = document.createElement('span');
      label.textContent = item.name;
      button.append(thumb(item),label);
      button.onclick = () => add('icon',item.id);
      button.ondragstart = event => {
        event.dataTransfer.setData(dragType,item.id);
        event.dataTransfer.effectAllowed = 'copy';
      };
      return button;
    });
    byId('icons').replaceChildren(...buttons);
    byId('results').textContent = found.length ? found.length + ' 个素材' : '没有匹配的素材，可更换关键词或筛选条件。';
    byId('pager').hidden = pages <= 1;
    byId('prev').disabled = !page;
    byId('next').disabled = page + 1 >= pages;
    byId('page').textContent = (page + 1) + ' / ' + pages;
  }
  for (const id of ['search','category','source']) {
    byId(id).addEventListener(id === 'search' ? 'input' : 'change', () => { page = 0; filterIcons(); });
  }
  byId('used').onchange=()=>{page=0;filterIcons();};
  byId('clear-filters').onclick=()=>{for(const key of ['search','category','source']) byId(key).value='';byId('used').checked=false;page=0;filterIcons();};
  byId('prev').onclick = () => { page--; filterIcons(); };
  byId('next').onclick = () => { page++; filterIcons(); };
  stage.ondragover = event => {
    if (event.dataTransfer.types.includes(dragType)) {
      event.preventDefault();
      event.dataTransfer.dropEffect = 'copy';
    }
  };
  stage.ondrop = event => {
    const id = event.dataTransfer.getData(dragType);
    if (icons.has(id)) { event.preventDefault(); add('icon', id, point(event)); }
  };
  const templates = [
    {title:'植物结构与细胞器', domain:'植物学', ids:['arabidopsistopview-271fa295','ev-leaf-stoma','ev-chloroplast-section'], labels:['拟南芥整株','表皮气孔','叶绿体']},
    {title:'B 细胞分化与抗体分泌', domain:'免疫学', sequence:true, ids:['b-cell-1-af22026a','plasmablast-46906704','plasma-cell-a8c63e08','immuneglobuline-igg-blue-5007a9d7'], labels:['B 细胞','浆母细胞','浆细胞','分泌的抗体']},
    {title:'胚胎早期卵裂', domain:'细胞与发育', sequence:true, ids:['2c-embryo-25d361e6','4c-embryo-style1-16f2625b','8c-embryo-9c1ae488','morula-embryo-f8e26c6d'], labels:['二细胞期','四细胞期','八细胞期','桑椹胚']},
    {title:'野外调查与取样', domain:'生态与环境', ids:['ev-field-quadrat','ev-freshwater-sampler','ev-sediment-core'], labels:['样方调查','水样','沉积物柱芯']},
    {title:'分子几何', domain:'分子与化学', ids:['bond-61e1cf38','angle-61b04569','dihedral-e159a543'], labels:['化学键','键角','二面角']},
    {title:'心血管结构', domain:'人体与组织', ids:['human-heart-0eb52101','simple-cardiomyocyte-56ff4c9e','ev-capillary-section'], labels:['心动周期','心肌细胞','毛细血管横切面']},
    {title:'IgG 的 Fab 与 Fc 片段', domain:'免疫学', layout:'focus',
      ids:['ev-igg-monomer','ev-fab-fragment','ev-fc-fragment'], labels:['IgG 单体','Fab 片段','Fc 片段'],
      notes:['','包含抗原结合位点','可与 Fc 受体结合']},
    {title:'组织中的交换与滤过界面', domain:'人体与组织', layout:'grid',
      ids:['ev-alveolar-sac','ev-villus-section','ev-renal-glomerulus','ev-capillary-section'],
      labels:['肺泡','小肠绒毛','肾小球','毛细血管'], notes:['气体交换','营养物质吸收','血浆滤过','组织液与血液间交换']},
    {title:'水分从根到叶的通路', domain:'植物学', sequence:true,
      ids:['ev-root-hair-cell','ev-xylem-vessel','ev-leaf-stoma'], labels:['根毛吸水','木质部导水','气孔蒸腾']},
    {title:'自然样本中的环境记录', domain:'生态与环境',
      ids:['ev-sediment-core','ev-soil-horizons','ev-tree-ring-core'], labels:['沉积物柱芯','土壤剖面','树木年轮'],
      notes:['对照沉积层序','比较不同土层','辨认年轮序列']},
    {title:'吸光度检测的样品容器', domain:'实验测量', layout:'pair',
      ids:['ev-optical-cuvette','ev-microplate-96'], labels:['比色皿','96 孔板'],
      notes:['光穿过比色皿相对的透光面','读板仪逐孔读取吸光度']},
    {title:'囊泡内腔与包封载荷', domain:'细胞与发育', layout:'pair',
      ids:['ev-lipid-vesicle','ev-vesicle-cargo'], labels:['膜囊泡','包封载荷的囊泡'],
      notes:['脂质双层包围水相内腔','图中标出内腔中的载荷']},
  ];
  function templateObjects(template) {
    const label = (text,x,y,size) => ({kind:'text',text,x,y,size,rotation:0});
    const list = [label(template.title,450,template.layout ? 61 : 102,32)];
    const step = 800 / template.ids.length;
    template.ids.forEach((id,index) => {
      let x = Math.round(50 + step * (index + .5)), y = 255;
      let size = Math.min(165,step*.65), labelX = x, labelY = 379;
      switch (template.layout) {
        case 'focus':
          x = index ? 513 : 245; y = index ? 171 + (index-1)*183 : 261;
          size = index ? 140 : 275; labelX = index ? 717 : 245; labelY = index ? y-13 : 425;
          break;
        case 'grid':
          x = 123 + (index%2)*438; y = 174 + Math.floor(index/2)*197;
          size = 142; labelX = x+163; labelY = y-15;
          break;
        case 'pair':
          x = 247 + index*405; y = 237; size = 220; labelX = x; labelY = 379;
          break;
      }
      list.push({kind:'icon',id,x,y,size,rotation:0},label(template.labels[index],labelX,labelY,22));
      if (template.notes?.[index]) list.push(label(template.notes[index],labelX,labelY+35,16));
      if (template.sequence && index+1 < template.ids.length) {
        list.push({kind:'arrow',x:x+step/2,y:255,size:step*.21,rotation:0});
      }
    });
    return list;
  }
  function useTemplate(template) {
    if (objects.length && !window.confirm('用此模板替换当前画布？可以撤销。')) return;
    remember();
    objects = templateObjects(template);
    active = -1;
    refresh();
    notice('已载入「'+template.title+'」，点选对象即可编辑。');
  }
  const availableTemplates = templates.filter(template => template.ids.every(id => icons.has(id)));
  for (const domain of new Set(availableTemplates.map(template => template.domain))) {
    byId('template-domain').add(new Option(domain,domain));
  }
  const layoutUses = {focus:'主视图 局部 细节 结构 分解',grid:'四格 对照 比较 2×2',pair:'双栏 对照 比较'};
  function filterTemplates() {
    const domain = byId('template-domain').value;
    const words = normalize(byId('template-search').value).trim().split(/\s+/).filter(Boolean);
    const found = availableTemplates.filter(template => {
      if (domain && domain !== template.domain) return false;
      const use = layoutUses[template.layout] || (template.sequence ? '流程 顺序 步骤' : '并列 比较');
      const terms = normalize([template.title,template.domain,use,...template.labels,...(template.notes || []),
        ...template.ids.map(id => searchIndex.get(id))].join(' '));
      return words.every(word => terms.includes(word));
    });
    byId('templates').replaceChildren(...found.map(template => {
      const button = document.createElement('button');
      button.type = 'button';
      const preview = element('svg',{viewBox:'0 0 900 520',class:'fc-template-art','aria-hidden':'true'});
      for (const object of templateObjects(template)) preview.append(drawObject(object));
      button.append(preview,document.createTextNode(template.title));
      button.onclick = () => useTemplate(template);
      return button;
    }));
    byId('template-count').textContent = found.length ? found.length + ' 个模板' : '没有匹配模板，可更换关键词或领域。';
  }
  byId('template-search').addEventListener('input',filterTemplates);
  byId('template-domain').addEventListener('change',filterTemplates);
  for (const tab of ['icons','templates']) {
    byId('tab-'+tab).onclick = () => {
      const showIcons = tab === 'icons';
      byId('icon-pane').hidden = !showIcons;
      byId('template-pane').hidden = showIcons;
      byId('tab-icons').setAttribute('aria-pressed',String(showIcons));
      byId('tab-templates').setAttribute('aria-pressed',String(!showIcons));
      if (!showIcons) filterTemplates();
    };
  }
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
  byId('duplicate').onclick=()=>{
    if (active < 0) return;
    if (objects.length >= maxObjects) { notice('画布已达到对象数量上限。'); return; }
    remember();
    const copy = {...objects[active]};
    copy.x = Math.min(900,copy.x+18); copy.y = Math.min(520,copy.y+18);
    objects.push(copy); active = objects.length-1; refresh();
  };
  function restore(from,to,message) {
    if (!from.length) return;
    to.push(snapshot());
    objects = JSON.parse(from.pop()); active = objects.length-1; refresh(); notice(message);
  }
  byId('undo').onclick = () => restore(historyStack,redoStack,'已撤销上一步。');
  byId('redo').onclick = () => restore(redoStack,historyStack,'已重做。');
  byId('new').onclick = () => {
    if (!objects.length || !window.confirm('新建空白画布？可撤销恢复当前构图。')) return;
    remember(); objects = []; active = -1; refresh(); notice('已新建空白画布。');
  };
  const point = event => new DOMPoint(event.clientX,event.clientY).matrixTransform(stage.getScreenCTM().inverse());
  stage.onpointerdown = e => {
    const hit=e.target.closest('g[data-index]');
    if(!hit||dragging||e.button!==0)return;
    e.preventDefault();active=Number(hit.dataset.index);
    const at=point(e), o=objects[active];
    dragging={pointer:e.pointerId, dx:o.x-at.x,dy:o.y-at.y,before:snapshot(),
      scale:e.target.hasAttribute('data-scale'), startSize:o.size, distance:Math.max(1, Math.hypot(at.x-o.x,at.y-o.y))};
    stage.setPointerCapture(e.pointerId);refresh();
  };
  stage.onpointermove=e=>{
    if(!dragging||e.pointerId!==dragging.pointer)return;
    const at=point(e),o=objects[active];
    if (dragging.scale) {
      o.size = Math.max(8,Math.min(500,Math.round(dragging.startSize * Math.hypot(at.x-o.x,at.y-o.y) / dragging.distance)));
      byId('size').value = o.size; drawStage(); return;
    }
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
      if (!window.ExperiElementSVGs?.[icon.id] && !window.ExperiElementGzip?.[icon.id]) {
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
      if (raw) return new Blob([raw],{type:'image/svg+xml'});
      const packed = window.ExperiElementGzip?.[icon.id];
      if (!packed) throw Error('缺少所选素材的原始 SVG。');
      if (typeof DecompressionStream === 'undefined') throw Error('此浏览器无法解压离线素材，请使用新版浏览器。');
      const bytes = Uint8Array.from(atob(packed), char => char.charCodeAt(0));
      const decoded = new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
      return new Blob([await new Response(decoded).arrayBuffer()],{type:'image/svg+xml'});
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
  const title=()=>byId('title').value.trim() || 'ExperiVisualization-figure';
  const filename=()=>title().replace(/[<>:"/\\|?*\u0000-\u001F]/g,'-');
  byId('download-credits').onclick=()=>{
    const url=URL.createObjectURL(new Blob([title()+'\n\n'+credits()],{type:'text/plain;charset=utf-8'}));
    const a=document.createElement('a');a.href=url;a.download=filename()+'-credits.txt';a.click();setTimeout(()=>URL.revokeObjectURL(url),5000);
  };
  byId('title').oninput=()=>{try{sessionStorage.setItem(workspaceKey+'.title',byId('title').value);}catch{}};
  byId('save').onclick=async()=>{
    const state=structuredClone(objects), sources=usedIcons(), attribution=credits();
    byId('save').disabled=true;
    try {
      const images=new Map(await Promise.all(sources.map(async i=>[i.id,await embed(i)])));
      const svg=element('svg',{viewBox:'0 0 900 520',width:900,height:520});
      svg.append(element('title',{},title()),
        element('metadata',{id:'experivisualization-composition'},JSON.stringify({version:1,title:title(),revision:catalog.revision,objects:state})),
        element('desc',{},attribution));
      for(const o of state) svg.append(drawObject(o,images.get(o.id)));
      const url=URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(svg)],{type:'image/svg+xml'}));
      const a=document.createElement('a');a.href=url;a.download=filename()+'.svg';a.click();setTimeout(()=>URL.revokeObjectURL(url),5000);
      notice('已导出 SVG，素材和署名已嵌入。');
    } catch(error) {notice('导出失败。'+(error.message||'请重新加载后再试。'));}
    finally {byId('save').disabled=!objects.length;}
  };
  byId('open').onclick=()=>byId('file').click();
  byId('file').onchange=async event=>{
    const input=event.target,file=input.files[0];if(!file)return;
    try{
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
      const saved=JSON.parse(meta.textContent);
      if(saved.version!==1||!validState(saved.objects))throw Error('无法恢复这些对象或当前素材目录缺少相应条目。');
      byId('title').value=String(saved.title || file.name.replace(/\.svg$/i,'')).slice(0,80);byId('title').oninput();
      remember();objects=saved.objects;active=objects.length-1;refresh();notice('已恢复 '+objects.length+' 个对象。');
    }catch(error){notice('打开失败。'+error.message);}finally{input.value='';}
  };
  byId('copy').onclick=async()=>{
    try{await navigator.clipboard.writeText(credits());notice('已复制素材署名。');}catch{notice('请选中署名文字后复制。');}
  };
  try {
    byId('title').value=sessionStorage.getItem(workspaceKey+'.title') || '';
    const saved=JSON.parse(sessionStorage.getItem(workspaceKey));
    if(validState(saved)){objects=saved;active=objects.length-1;}
  }catch {}
  filterIcons();refresh();
  const url=new URL(location.href), initial=url.searchParams.get('add');
  if (url.searchParams.has('templates')) {byId('template-domain').value=url.searchParams.get('templates');byId('tab-templates').click();}
  if(initial && icons.has(initial)){
    add('icon',initial);url.searchParams.delete('add');
    try{history.replaceState(null,'',url);}catch{}
  }
})();
