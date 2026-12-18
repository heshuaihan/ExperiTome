(() => {
  'use strict';
  const C = globalThis.ExperiPathwayCore;
  const bundled = globalThis.ExperiMaps || [];
  const maps = [...bundled];
  const $ = id => document.getElementById(id);
  const sides = ['left','right'];
  const datasetLimit = 32 * 1024 * 1024;
  const blank = () => ({text:'', name:'', species:'mouse'});
  let state = {map:'', selected:'', zoom:1, limit:2, mode:'empty', left:blank(), right:blank(), atlas:null};
  let activeMap, datasets = {left:[],right:[]}, comparisons = new Map(), matched = {};
  const views = {};
  const pendingMaps = new Map();
  let mapRequest = 0;
  let inputGeneration = 0;
  const fileVersions = new Map();
  const node = (tag, text) => { const el = document.createElement(tag); el.textContent = text; return el; };
  const option = (value,text) => new Option(text,value);
  function loadScript(file) {
    return new Promise((resolve,reject)=>{
      const script=document.createElement('script');script.src=file;
      script.onload=resolve;script.onerror=()=>reject(Error('未能载入 '+file));document.head.append(script);
    });
  }
  async function unzipJSON(packed) {
    const bytes=Uint8Array.from(atob(packed),c=>c.charCodeAt(0));
    return new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).json();
  }
  function message(text,error=false) { $('status').textContent=text; $('status').classList.toggle('error',error); }
  function link(label,url) { const a=node('a',label); a.href=url; a.target='_blank'; a.rel='noopener'; return a; }
  if (!Array.isArray(maps) || !maps.length) { message('通路图文件缺失，请重新取得完整工作台。',true); return; }
  for (const id of ['leftSpecies','rightSpecies','catalogSpecies','mapSpecies']) {
    for (const [k,v] of Object.entries(C.speciesNames)) $(id).append(option(k,v));
    $(id).value='mouse';
  }
  for (const [id,name] of Object.entries(C.speciesNames)) $('librarySpecies').append(option(id,name));
  let additionalCount=0, directoryPromise, memberPromise;
  $('libraryRange').hidden=true;
  $('libraryRange').parentElement.classList.add('offline-library');
  async function directoryReady() {
    if (directoryPromise) return directoryPromise;
    directoryPromise=(async()=>{
      if(!globalThis.ExperiWikiDirectory) await loadScript('wp-directory.js');
      const d=globalThis.ExperiWikiDirectory;
      let records=d.records;
      if (!records && d.packed) records=await unzipJSON(d.packed);
      const byId=new Map(maps.map(m=>[m.id,m]));
      for(const entry of records) {
        const local=byId.get(entry.id);
        if (local) local.aliases=entry.aliases;
        else {maps.push({...entry,online:true});additionalCount++;}
      }
      $('libraryRange').hidden=!additionalCount;
      $('libraryRange').parentElement.classList.toggle('offline-library',!additionalCount);
    })().catch(e=>{directoryPromise=null;throw e;});
    return directoryPromise;
  }
  function memberIndexReady() {
    if (!memberPromise) memberPromise=(async()=>{
      if (!globalThis.ExperiMapSearch) await loadScript('map-members.js');
      const index=await unzipJSON(globalThis.ExperiMapSearch);
      for(const m of maps) if(Object.hasOwn(index,m.id)) m.searchAliases=index[m.id];
    })().catch(e=>{memberPromise=null;throw e;});
    return memberPromise;
  }
  async function searchIndexesReady() {
    const loaded=await Promise.allSettled([directoryReady(),memberIndexReady()]);
    return loaded.every(r=>r.status==='fulfilled');
  }
  function refreshPicker() {
    const species=$('librarySpecies').value,mode=$('libraryMode').value,term=$('mapFilter').value.trim();
    const filtered=maps.filter(m=>(!species || m.species===species) &&
      (!mode || mode===(m.online?'online':'offline')) && C.mapMatches(m,term));
    const groups=new Map();
    for (const m of filtered) {
      const label=C.speciesNames[m.species]+' · '+(m.online?'联网原图':'离线可用');
      if (!groups.has(label)) { const group=node('optgroup','');group.label=label;groups.set(label,group); }
      groups.get(label).append(option(m.id,(m.displayName || m.title)+' · '+m.id));
    }
    const picker=$('mapSelect');
    picker.replaceChildren(option('',filtered.length?'选择通路…':'没有匹配的通路'),...groups.values());
    picker.value=filtered.some(m=>m.id===state.map)?state.map:'';
    picker.disabled=!filtered.length;
    const offline=filtered.filter(m=>!m.online).length;
    const sourceInfo=additionalCount?' · 离线可用 '+offline+' 张 · 联网原图 '+(filtered.length-offline)+' 张':' · 全部随站点提供';
    $('librarySummary').textContent='找到 '+filtered.length+' 张图'+sourceInfo;
  }
  for(const id of ['librarySpecies','libraryMode']) $(id).onchange=refreshPicker;
  let filterVersion=0;
  $('mapFilter').oninput=async()=>{
    const version=++filterVersion;
    refreshPicker();
    if (!$('mapFilter').value.trim()) return;
    const complete=await searchIndexesReady();
    if(version===filterVersion) {
      refreshPicker();if(!complete)$('librarySummary').append(' · 部分成员索引暂未载入');
    }
  };
  refreshPicker();
  async function userMap(raw,species,name,expectedId='') {
    if (!Object.hasOwn(C.speciesNames,species) || raw.length>(expectedId?32:6)*1024*1024 || /<!DOCTYPE|<!ENTITY/i.test(raw)) throw Error('SVG 格式或大小不支持。');
    const original=new DOMParser().parseFromString(raw,'image/svg+xml'), root=original.documentElement;
    const wid=/^(wp\d+)-svg$/i.exec(root.id || '')?.[1].toUpperCase();
    if (!wid || (expectedId && wid!==expectedId) || root.localName!=='svg' || !root.getAttribute('viewBox')) throw Error('请使用和通路编号对应、带有 viewBox 的 WikiPathways 原始 SVG。');
    const nodes=new Map();
    for (const el of root.querySelectorAll('.DataNode')) {
      if (!['GeneProduct','Protein','Rna','RNA'].some(k=>el.classList.contains(k))) continue;
      const label=(el.getAttribute('name') || el.querySelector('text')?.textContent || '').trim();
      if (!label || !el.querySelector('.Icon')) continue;
      const ids=[...el.classList].map(c=>/^(?:Ensembl|UniProt|WormBase|Entrez_Gene|HGNC)_([A-Za-z0-9_.:-]+)$/i.exec(c)?.[1]).filter(Boolean);
      const identifier=el.getAttribute('class')?.match(/\bCompactIdentifier_([^ ]+)/)?.[1];
      const key=identifier || ids[0] || el.id;
      if (!key) continue;
      el.setAttribute('data-node',key);
      if (!nodes.has(key)) nodes.set(key,{key,label,aliases:[]});
      const n=nodes.get(key); n.aliases=[...new Set([...n.aliases,...ids,label,label.replace(/\s*\[[^\]]+\]\s*$/,'')])];
    }
    // Rebuild user-supplied SVG exclusively from static vector geometry and local paint/marker references.
    const tags=new Set('svg g a defs use marker symbol pattern clipPath mask rect path line polyline polygon ellipse circle text tspan desc title linearGradient radialGradient stop filter feBlend feComposite feGaussianBlur feMorphology feColorMatrix feOffset'.split(' '));
    const attrs=new Set('id class name data-node x y x1 y1 x2 y2 cx cy r rx ry width height d points viewBox version preserveAspectRatio transform color fill fill-opacity fill-rule stroke stroke-width stroke-opacity stroke-linecap stroke-linejoin stroke-dasharray stroke-dashoffset opacity font-size font-weight font-style font-family text-anchor text-decoration direction dy dx dominant-baseline alignment-baseline clip-path clip-rule mask filter marker-start marker-mid marker-end orient markerWidth markerHeight markerUnits refX refY patternUnits patternTransform gradientUnits gradientTransform offset stop-color stop-opacity in in2 result operator radius stdDeviation type values'.split(' '));
    function safeCopy(src) {
      if(src.nodeType===3)return document.createTextNode(src.nodeValue);
      if(src.nodeType!==1 || src.namespaceURI!=='http://www.w3.org/2000/svg' || !tags.has(src.localName))return null;
      const el=document.createElementNS(src.namespaceURI,src.localName==='a'?'g':src.localName);
      for(const a of src.attributes){
        if(src.localName==='use' && a.localName==='href' && /^#[\w:.-]+$/.test(a.value)) el.setAttribute('href',a.value);
        if(!attrs.has(a.name) || /url\s*\(/i.test(a.value) && !/^url\(\s*#[\w:.-]+\s*\)$/.test(a.value))continue;
        el.setAttribute(a.name,a.value);
      }
      for(const child of src.childNodes){const copy=safeCopy(child); if(copy)el.append(copy);}
      return el;
    }
    const svg=new XMLSerializer().serializeToString(safeCopy(root));
    const hash=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(raw))),b=>b.toString(16).padStart(2,'0')).join('');
    return {id:'local-'+wid,title:name,displayName:name,species,version:'SHA-256 '+hash,source:'https://www.wikipathways.org/pathways/'+wid+'.html',svg,nodes:[...nodes.values()],localFile:true};
  }
  function registerMap(m) {
    const previous=maps.findIndex(p=>p.localFile);
    if (previous>=0) maps.splice(previous,1);
    maps.push(m);
    refreshPicker();
  }
  async function loadMap(m,stored) {
    if (m.svg && m.nodes) return m;
    if (m.online) {
      let raw=stored?.id===m.id?stored.raw:null;
      if (typeof raw!=='string') {
        const reply=await fetch(m.svgUrl,{credentials:'omit',referrerPolicy:'no-referrer',signal:AbortSignal.timeout(18000)});
        if (!reply.ok || Number(reply.headers.get('content-length'))>32*1024*1024) throw Error('无法取得这张原图。');
        raw=await reply.text();
      }
      const diagram=await userMap(raw,m.species,m.title,m.id);
      return {...m,svg:diagram.svg,nodes:diagram.nodes,raw,digest:diagram.version};
    }
    if (m.asset!=='maps/'+m.id+'.js' || !/^WP\d+$/.test(m.id)) throw Error('通路图文件位置无法识别。');
    if (!globalThis.ExperiPathwayDiagrams?.[m.id]) {
      if (!pendingMaps.has(m.id)) pendingMaps.set(m.id,new Promise((resolve,reject)=>{
        const script=document.createElement('script');script.src=m.asset;
        script.onload=resolve;script.onerror=()=>reject(Error('本地通路图文件未能载入。'));document.head.append(script);
      }).finally(()=>pendingMaps.delete(m.id)));
      await pendingMaps.get(m.id);
    }
    const diagram=globalThis.ExperiPathwayDiagrams?.[m.id];
    if ((!diagram?.svg && !diagram?.svgGzip) || !Array.isArray(diagram.nodes)) throw Error('通路图文件不完整。');
    if (diagram.svg) return {...m,...diagram};
    if (!globalThis.DecompressionStream) throw Error('请使用支持 gzip 解压的现代浏览器。');
    const bytes=Uint8Array.from(atob(diagram.svgGzip),c=>c.charCodeAt(0));
    const svg=await new Response(new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'))).text();
    return {...m,nodes:diagram.nodes,svg};
  }
  async function switchMap(id,{selected='',zoom=1,query='',scroll=false,stored=null}={}) {
    const m=maps.find(item=>item.id===id);
    if (!m) return false;
    const turn=++mapRequest,status=$('loadStatus');
    status.classList.remove('error');status.textContent='载入 '+(m.displayName || m.title)+'…';
    try {
      const diagram=activeMap?.id===m.id && !m.localFile && !stored?activeMap:await loadMap(m,stored);
      if(turn!==mapRequest) return false;
      if(query) selected=diagram.nodes.find(n=>[n.label,...n.aliases].some(a=>C.keyOf(a)===C.keyOf(query)))?.key || '';
      state.map=m.id;state.selected=selected;state.zoom=zoom;
      state.remote=diagram.online?{id:m.id,raw:diagram.raw}:null;
      const opt=[...$('mapSelect').options].find(o=>o.value===m.id);
      if (!opt) { $('librarySpecies').value='';$('libraryMode').value='';$('mapFilter').value='';refreshPicker(); }
      installMap(diagram);
      status.textContent=diagram.nodes.length?'':'这张图未标注可匹配的基因或蛋白，当前显示原图。';
      if(query && state.selected) focus();
      if(scroll) $('mapSelect').scrollIntoView({block:'center'});
      return true;
    } catch(e) {
      if(turn!==mapRequest) return false;
      if(activeMap) {state.map=activeMap.id;$('mapSelect').value=activeMap.id;}
      status.classList.add('error');status.replaceChildren(document.createTextNode('未能载入 '+m.id+'。可以重试、选择离线图，或从官方页面下载 SVG 后导入。'),link('打开原图页面',m.source));
      return false;
    }
  }
  function createView(side) {
    const root = $(side+'Sheet').attachShadow({mode:'open'});
    const css = document.createElement('style');
    css.textContent=':host{display:block}svg{display:block;width:100%;height:100%;background:white} [data-node]{cursor:pointer} [data-node].selected .Icon{stroke:#6938a3!important;stroke-width:3px!important} [data-node]:hover .Icon{stroke:#172b39!important;stroke-width:2px!important}';
    root.append(css);
    root.addEventListener('click',e=>{
      const el=e.composedPath().find(x=>x.nodeType===1 && x.hasAttribute('data-node'));
      if (el) chooseNode(el.getAttribute('data-node'));
    });
    return {root,css,items:[]};
  }
  for (const s of sides) views[s]=createView(s);
  function svgForMap(m) {
    const xml = new DOMParser().parseFromString(m.svg,'image/svg+xml');
    if (xml.querySelector('parsererror') || xml.documentElement.localName!=='svg') throw Error('无法读取此版本的通路图。');
    const svg=xml.documentElement;
    // The two shadow roots isolate the source's repeated SVG fragment IDs.
    for (const el of svg.querySelectorAll('script,foreignObject,style,iframe,image,animate,animateTransform,set')) el.remove();
    for (const el of [svg,...svg.querySelectorAll('*')]) {
      for (const a of [...el.attributes]) {
        if (/^on/i.test(a.name) || (a.localName==='href' && !a.value.startsWith('#')) || /url\(\s*["']?(?!#)[a-z]+:/i.test(a.value)) el.removeAttributeNode(a);
      }
      if (el.localName==='a') el.removeAttribute('target');
    }
    svg.removeAttribute('width'); svg.removeAttribute('height'); svg.setAttribute('role','img');
    svg.setAttribute('aria-label',m.title); svg.setAttribute('preserveAspectRatio','xMidYMid meet');
    return document.importNode(svg,true);
  }
  function installMap(diagram) {
    activeMap=diagram;
    state.map=activeMap.id; $('mapSelect').value=state.map;
    const template=svgForMap(activeMap);
    for (const s of sides) {
      const view=views[s], svg=template.cloneNode(true);
      view.root.replaceChildren(view.css,svg);
      view.items=[...svg.querySelectorAll('[data-node]')].map(el=>({el,key:el.getAttribute('data-node'),
        shapes:[...el.querySelectorAll('.Icon')].filter(x=>x.closest('[data-node]')===el)}));
    }
    $('mapMeta').replaceChildren(node('span',activeMap.title+' · '+activeMap.id+' · '+C.speciesNames[activeMap.species]+' · '+activeMap.version+' · '+activeMap.nodes.length+' 个可匹配分子 · '),
      link('查看 WikiPathways 原图',activeMap.source));
    if (!activeMap.localFile) {
      const url=new URL(location.href);url.searchParams.set('map',activeMap.id);url.searchParams.delete('node');url.hash='';
      $('mapMeta').append(document.createTextNode(' · '),link('此图的工作台链接',url.href));
    }
    $('nodeSearch').value='';
    if (!activeMap.nodes.some(n=>n.key===state.selected)) state.selected='';
    updateNodes(); paint(); applyZoom();markCoverage();
  }
  function updateNodes() {
    const q=C.keyOf($('nodeSearch').value);
    const ns=activeMap.nodes.filter(n=>!q||[n.label,...n.aliases].some(a=>C.keyOf(a).includes(q)));
    $('nodeSelect').replaceChildren(option('',q ? ns.length+' 个匹配分子' : '选择分子（'+ns.length+'）'),
      ...ns.map(n=>option(n.key,n.label)));
    $('nodeSelect').value=state.selected;
    return ns;
  }
  function chooseNode(key) {
    if (!activeMap.nodes.some(n=>n.key===key)) key='';
    state.selected=key;
    if (key && ![...$('nodeSelect').options].some(o=>o.value===key)) { $('nodeSearch').value=''; updateNodes(); }
    $('nodeSelect').value=key;
    for (const s of sides) for (const item of views[s].items) item.el.classList.toggle('selected',Boolean(key) && item.key===key);
    detail();
  }
  function pairName(s) {
    if (state.mode==='atlas') return s==='left' ? '输入表' : state.atlas.contrast;
    if (state.mode==='demo') return s==='left' ? '合成示例 A' : '合成示例 B';
    return state[s].name || (s==='left'?'自己的数据':'参照数据');
  }
  function paint() {
    if (state.mode==='demo') {
      const chosen=activeMap.nodes.slice(0,4);
      for (const s of sides) datasets[s]=chosen.map((n,i)=>({ids:[n.aliases[0] || n.label],status:'matched',
        value:(s==='left'?[1.5,-1,0,null]:[-.75,-1.25,0,1])[i],q:null,species:activeMap.species,
        line:String(i+2),label:pairName(s),origin:'合成示例'}));
    }
    for (const s of sides) {
      const set=C.matchRows(activeMap.nodes,datasets[s],activeMap.species); matched[s]=set;
      for (const {el,key,shapes} of views[s].items) {
        const records=set.hits.get(key), color=C.styleValue(records,state.limit);
        for (const shape of shapes) {shape.style.fill=color.fill; shape.style.fillOpacity='1';}
        el.setAttribute('aria-label', color.state);
      }
      const n=set.counts;
      const extras=[[n.species,'其他物种'],[n.unmatched,'图外'],[n.ambiguous,'标识歧义'],[n.duplicates,'重复行'],[n.excluded,'Atlas 未唯一匹配']]
        .filter(([v])=>v).map(([v,label])=>label+' '+v+' 行');
      $(s+'Title').textContent=pairName(s);
      $(s+'Summary').textContent='输入 '+n.input+' 行 · 唯一匹配 '+n.mapped+' 个分子'+(extras.length?' · '+extras.join(' / '):'');
    }
    chooseNode(state.selected);
  }
  function detail() {
    const box=$('detail'), n=activeMap.nodes.find(x=>x.key===state.selected);
    box.replaceChildren(node('h2',n ? n.label : '节点读数')); $('focusNode').disabled=!n;
    const strip=$('active-reading');strip.replaceChildren();strip.hidden=!n;
    if (!n) { box.append(node('p','点图中分子，或从节点列表选择。')); return; }
    strip.append(node('strong',n.label));
    for(const side of sides){
      const src=matched[side]?.hits.get(n.key)||[],r=src[0];
      const value=!r?'未匹配':src.length>1?src.length+' 条 · 需复核':
        'log₂FC '+(r.value==null?'缺测':Number(r.value.toPrecision(4)))+' · 来源行 '+r.line;
      const line=node('span',(side==='left'?'左表':'右表')+'　'+value); strip.append(line);
    }
    const add=node('button','加入记录');add.id='save-reading';add.onclick=evidenceNote;
    if(window.ExperiRecord)strip.append(add);
    box.append(node('p','标识　'+n.aliases.join(' · ')));
    for (const s of sides) {
      const records=matched[s]?.hits.get(n.key) || [];
      if (!records.length) box.append(node('p',pairName(s)+'　未匹配'));
      for (const row of records.slice(0,10)) box.append(node('p',pairName(s)+'　'+
        (records.length>1?'多条记录 · ':'')+'log₂FC '+(row.value===null?'缺失':row.value)+
        (row.q!==null?' · q '+row.q:'')+' · 来源行 '+row.line+(row.origin?' · '+row.origin:'')));
      if (records.length>10) box.append(node('p','共 '+records.length+' 条来源行，当前显示前 10 条。'));
    }
  }
  function applyZoom() {
    state.zoom=Math.max(1,Math.min(12,state.zoom)); $('zoomLabel').textContent=Math.round(state.zoom*100)+'%';
    for (const s of sides) {
      const vp=$(s+'Viewport'), sheet=$(s+'Sheet');
      sheet.style.width=Math.round(vp.clientWidth*state.zoom)+'px';
      sheet.style.height=Math.round(vp.clientHeight*state.zoom)+'px';
    }
    $('smaller').disabled=state.zoom<=1; $('larger').disabled=state.zoom>=12;
  }
  function focus() {
    if (!state.selected) return;
    state.zoom=Math.max(state.zoom,4);
    applyZoom();
    for (const s of sides) {
      const vp=$(s+'Viewport'), item=views[s].items.find(i=>i.key===state.selected);
      if (!item) continue;
      const rect=item.el.getBoundingClientRect(), box=vp.getBoundingClientRect();
      vp.scrollLeft+=rect.left+rect.width/2-box.left-vp.clientWidth/2;
      vp.scrollTop+=rect.top+rect.height/2-box.top-vp.clientHeight/2;
    }
  }
  $('mapSelect').onchange=()=>{if($('mapSelect').value){pinned=true;switchMap($('mapSelect').value);}};
  $('nodeSearch').oninput=()=>{if(activeMap){const ns=updateNodes();chooseNode(ns.length===1?ns[0].key:'');}};
  $('nodeSelect').onchange=()=>{chooseNode($('nodeSelect').value); focus();};
  $('focusNode').onclick=focus;
  $('smaller').onclick=()=>{state.zoom/=1.5;applyZoom();};
  $('larger').onclick=()=>{state.zoom*=1.5;applyZoom();};
  $('fit').onclick=()=>{state.zoom=1;applyZoom();};
  $('limit').onchange=()=>{const x=Number($('limit').value); if(x>=.01 && x<=100)state.limit=x; $('limit').value=state.limit;if(activeMap)paint();};
  new ResizeObserver(applyZoom).observe($('leftViewport'));
  let syncFrame=false;
  for (const s of sides) $(s+'Viewport').addEventListener('scroll',()=>{
    if(syncFrame)return;syncFrame=true;
    const a=$(s+'Viewport'),b=$((s==='left'?'right':'left')+'Viewport');
    b.scrollLeft=(b.scrollWidth-b.clientWidth)*a.scrollLeft/Math.max(1,a.scrollWidth-a.clientWidth);
    b.scrollTop=(b.scrollHeight-b.clientHeight)*a.scrollTop/Math.max(1,a.scrollHeight-a.clientHeight);
    requestAnimationFrame(()=>{syncFrame=false;});
  });
  const coverageIndexes=new Map();
  let coverageGeneration=0, pinned=false,coverageList=[],shownMaps=4;
  async function coverageIndex(species) {
    if(!coverageIndexes.has(species)){
      const load=(async()=>{
        if(!globalThis.ExperiCoverage?.[species])await loadScript('coverage-'+species+'.js');
        return unzipJSON(globalThis.ExperiCoverage[species]);
      })();
      coverageIndexes.set(species,load);
      load.catch(()=>coverageIndexes.delete(species));
    }
    return coverageIndexes.get(species);
  }
  function markCoverage() {
    for(const b of $('coverage-list').children)b.setAttribute('aria-pressed',String(b.dataset.id===state.map));
  }
  function showCoverage(){
    const list=$('coverage-list');list.replaceChildren();
    for(const row of coverageList.slice(0,shownMaps)){
      const button=node('button');button.type='button';button.dataset.id=row.map.id;
      button.append(node('small',row.map.id+' · '+C.speciesNames[row.map.species]),
        node('strong',row.map.displayName||row.map.title),
        node('span','左 '+row.left+'　右 '+row.right+'　共同 '+row.both));
      button.title=row.numeric+' 个节点两侧均有数值。点击定位到图中。';
      button.onclick=async()=>{
        pinned=true;
        const g=coverageGeneration;
        if(await switchMap(row.map.id,{selected:row.first})&&g===coverageGeneration){
          if(state.selected)focus();
          $('detail').scrollIntoView({block:'nearest',behavior:'instant'});
        }
      };
      list.append(button);
    }
    markCoverage();
    $('coverage-more').hidden=coverageList.length<=4;
    $('coverage-more').textContent=shownMaps<coverageList.length?'再看 '+Math.min(8,coverageList.length-shownMaps)+' 张':'收起候选';
  }
  $('coverage-more').onclick=()=>{shownMaps=shownMaps<coverageList.length?shownMaps+8:4;showCoverage()};
  async function refreshCoverage(recommend=false){
    const g=++coverageGeneration,box=$('coverage'),status=$('coverage-status');
    coverageList=[];shownMaps=4;
    $('coverage-list').replaceChildren();$('coverage-more').hidden=true;
    const pair=datasets;
    box.hidden=!['manual','atlas'].includes(state.mode)||!(pair.left.length||pair.right.length);
    if(box.hidden)return;
    const species=[...new Set([...pair.left,...pair.right].map(r=>r.species).filter(k=>Object.hasOwn(C.speciesNames,k)))];
    status.textContent='正在核对离线图谱中的唯一匹配节点…';
    const ranked=[];let checked=0;
    try{
      for(const name of species){
        const index=await coverageIndex(name);
        if(g!==coverageGeneration)return;
        const score=C.coverageRanker(pair,name);
        let tick=performance.now();
        for(const m of bundled){
          if(m.species!==name)continue;
          const entry=index[m.id];
          if(!entry||entry[0]!==m.version||entry[1].length!==m.nodeCount)throw Error('索引版本不符');
          const nodes=entry[1].map(([key,label,...aliases])=>({key,label,aliases}));
          const result=score(nodes);checked++;
          if(pair.left.length?result.left:result.right)ranked.push({...result,map:m});
          if(performance.now()-tick>22){
            status.textContent='已核对 '+checked+' 张离线图…';
            await new Promise(res=>setTimeout(res,0));if(g!==coverageGeneration)return;
            tick=performance.now();
          }
        }
      }
      if(g!==coverageGeneration)return;
      ranked.sort((a,b)=>b.both-a.both||b.numeric-a.numeric||b.left-a.left||b.right-a.right||a.map.id.localeCompare(b.map.id));
      coverageList=ranked;
      status.textContent=checked+' 张同物种离线图中，'+ranked.length+' 张能定位'+(pair.left.length?'左':'右')+'表，'+ranked.filter(x=>x.both).length+' 张有共同节点。'+
        (ranked.length?'各侧只计唯一匹配。覆盖度仅用于选图。':'请核对物种和标识，也可以直接选择图谱。');
      showCoverage();
      if(recommend&&!pinned&&ranked.length&&ranked[0].map.id){
        const top=ranked[0];
        await switchMap(top.map.id,{selected:top.first});
      }
    }catch(err){
      if(g===coverageGeneration)status.textContent='当前无法计算覆盖度。已保留导入表和手动选图。'+err.message;
    }
  }
  function evidenceNote() {
    const n=activeMap?.nodes.find(x=>x.key===state.selected);if(!n||!window.ExperiRecord)return;
    const rows=[activeMap.id+' · '+activeMap.version+' · '+activeMap.title,C.speciesNames[activeMap.species]+' · '+n.label];
    for(const side of sides){
      const sources=matched[side].hits.get(n.key)||[];
      rows.push(pairName(side)+' · '+(sources.length===0?'未匹配':sources.length>1?'多条记录，需复核':'唯一匹配'));
      for(const r of sources.slice(0,10))rows.push('来源行 '+r.line+' · '+(r.origin||r.ids.join(' / '))+' · log₂FC '+(r.value??'缺测')+' · q '+(r.q??'缺测'));
      if(sources.length>10)rows.push('共 '+sources.length+' 行，仅显示前 10 行。');
    }
    if(state.mode==='demo')rows.push('合成示例，不是实验结果。');
    window.ExperiRecord.capture({tool:'ExperiPathway',title:n.label+' · '+activeMap.id,source:'assets/experipathway/index.html'+(activeMap.localFile?'':'?map='+activeMap.id),context:rows.join('\n'),
      assets:[{name:'ExperiPathway-'+activeMap.id+'.json',text:JSON.stringify({format:'ExperiPathway',version:1,reference:activeMap.version,rawDigest:activeMap.digest,state})}]});
  }

  function rebuildData(next,restoredMap=null,recommend=false) {
    let pair={left:[],right:[]}, choices=new Map();
    if (next.mode==='atlas') {
      choices=C.atlasTable(next.atlas.text);
      if (!choices.has(next.atlas.contrast)) next.atlas.contrast=choices.keys().next().value;
      pair=choices.get(next.atlas.contrast);
    } else if (next.mode==='manual') {
      for (const s of sides) if (next[s].text) pair[s]=C.tableRows(next[s].text,next[s].name,next[s].species);
    }
    state=next; comparisons=choices; datasets=pair;
    refreshCoverage(recommend);
    $('contrastField').hidden=choices.size<1;
    $('contrast').replaceChildren(...[...choices.keys()].map(x=>option(x,x)));
    if (next.atlas) $('contrast').value=next.atlas.contrast;
    for (const s of sides) $(s+'Species').value=state[s].species;
    $('limit').value=state.limit;
    if (restoredMap) {mapRequest++;refreshPicker();installMap(restoredMap);}
    else if (activeMap?.id===state.map) {paint();applyZoom();}
    else return switchMap(state.map,{selected:state.selected,zoom:state.zoom,stored:state.remote});
  }
  function newMode(mode) {
    return {...state,mode,atlas:null,left:{...blank(),species:$('leftSpecies').value},
            right:{...blank(),species:$('rightSpecies').value}};
  }
  function applyAtlas(text,name) {
    const next=newMode('atlas'); next.atlas={name,text,contrast:''};
    const rows=C.readTable(text).rows, species=rows.find(r=>r.match_status==='matched')?.species || rows[0].species;
    if (activeMap?.species!==species) next.map=maps.find(m=>m.species===species)?.id || state.map;
    rebuildData(next,null,true); message(name+' 已读入。原物种、输入标识与论文原表行可在节点详情查看。');
  }
  function fileAction(id,fn,max=datasetLimit) {
    $(id).onchange=async()=>{
      const file=$(id).files[0];$(id).value=''; if(!file)return;
      const independent=id==='leftFile'||id==='rightFile';
      const generation=independent?inputGeneration:++inputGeneration;
      const version=(fileVersions.get(id)||0)+1;fileVersions.set(id,version);
      const current=()=>generation===inputGeneration && version===fileVersions.get(id);
      try {
        if(file.size>max)throw Error('文件超过 '+Math.round(max/1048576)+' MiB。');
        const text=await file.text(); if (current()) await fn(text,file.name,generation);
      } catch(e){if(current())message(e.message,true);}
    };
  }
  fileAction('atlasFile',applyAtlas);
  fileAction('externalFile',async (raw,name,generation)=>{
    const species=$('mapSpecies').value,m=await userMap(raw,species,name);
    if(generation!==inputGeneration)return;
    pinned=true;registerMap(m);state.custom={raw,name,species};await switchMap(m.id);
    message('已读入 '+m.title+'，共 '+m.nodes.length+' 个可匹配分子。图的物种使用你的选择。');
  },6*1024*1024);
  for (const s of sides) {
    fileAction(s+'File',(text,name)=>{
      const next=state.mode==='manual'?{...state}:newMode('manual');
      next[s]={text,name,species:$(s+'Species').value}; rebuildData(next); message(name+' 已读入。');
    });
    $(s+'Species').onchange=()=>{
      if (state.mode==='manual') {
        const next={...state,[s]:{...state[s],species:$(s+'Species').value}};
        rebuildData(next);
      }
    };
  }
  $('contrast').onchange=()=>{state.atlas.contrast=$('contrast').value;datasets=comparisons.get(state.atlas.contrast);if(activeMap)paint();refreshCoverage(true);};
  $('clear').onclick=()=>{inputGeneration++;rebuildData(newMode('empty'));message('已清空两组数据。');};
  $('demo').onclick=()=>{inputGeneration++;rebuildData(newMode('demo'));message('显示合成数值，用于核对颜色和读数。');};
  $('save').onclick=()=>{
    if (!activeMap || activeMap.id!==state.map) {message('请等待通路图载入后保存。');return;}
    const blob=new Blob([JSON.stringify({format:'ExperiPathway',version:1,reference:activeMap.version,rawDigest:activeMap.digest,state})],{type:'application/json'});
    const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download='ExperiPathway-'+state.map+'.json';
    a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000);message('会话包含所选图谱、导入表、节点、色阶及缩放。');
  };
  fileAction('restore',async (text,name,generation)=>{
    const doc=JSON.parse(text), next=doc.state;
    let imported=null;
    if(next?.custom) {
      if(typeof next.custom.raw!=='string' || typeof next.custom.name!=='string')throw Error('会话中的图文件无法读取。');
      imported=await userMap(next.custom.raw,next.custom.species,next.custom.name);
      if(generation!==inputGeneration)return;
    }
    const m=imported?.id===next?.map?imported:maps.find(m=>m.id===next?.map && !m.localFile);
    if(doc.format!=='ExperiPathway' || doc.version!==1 || !m || !['demo','atlas','manual','empty'].includes(next.mode)
      || !Number.isFinite(next.zoom) || next.zoom<1 || next.zoom>12 || !Number.isFinite(next.limit) || next.limit<.01 || next.limit>100
      || typeof next.selected!=='string' || !sides.every(s=>next[s] && typeof next[s].text==='string' && typeof next[s].name==='string' && Object.hasOwn(C.speciesNames,next[s].species))
      || (next.mode==='atlas' && typeof next.atlas?.text!=='string')) throw Error('会话格式或路径编号无法识别。');
    if(doc.reference!==m.version)throw Error('当前通路版本与会话记录不同，请使用对应版本重开。');
    let restoredMap=m.localFile?imported:null;
    if(next.remote) {
      if(!m.online || next.remote.id!==m.id || typeof next.remote.raw!=='string') throw Error('会话中的联网原图与所选通路不一致。');
      const diagram=await loadMap(m,next.remote);
      if(doc.rawDigest!==diagram.digest) throw Error('会话中的原图校验未通过。');
      if(generation!==inputGeneration)return;
      next.remote={id:m.id,raw:diagram.raw};
      restoredMap=diagram;
    }
    if(imported)registerMap(imported);
    pinned=true;
    if(await rebuildData(next,restoredMap)!==false)message('已恢复会话。');
  },datasetLimit*3);
  let catalogPromise, speciesDb={}, displayed=[], visible=0, searchGeneration=0;
  async function refDb(species) {
    if (!catalogPromise) catalogPromise=new Promise((resolve,reject)=>{
      const script=document.createElement('script');script.src='catalog.js';
      script.onload=resolve;script.onerror=()=>{catalogPromise=null;reject(Error('无法载入 Reactome 目录。'));};document.head.append(script);
    });
    await catalogPromise;
    if (!speciesDb[species]) {
      const raw=atob(globalThis.ExperiReactome[species].packed),bytes=Uint8Array.from(raw,c=>c.charCodeAt(0));
      const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
      speciesDb[species]=await new Response(stream).json();
    }
    return speciesDb[species];
  }
  function nextResults() {
    for (const r of displayed.slice(visible,visible+25)) {
      const li=node('li','');
      if(r.wiki){const b=node('button',r.name); b.onclick=()=>{pinned=true;switchMap(r.id,{query:r.query,scroll:true})};li.append(b);}
      else li.append(link(r.name,'https://reactome.org/PathwayBrowser/#/'+r.id));
      li.append(node('small',r.wiki?'WikiPathways · '+(r.online?'联网原图':'离线可用')+' · '+r.id:'Reactome v97 · '+r.id+' · '+r.members.length+' 个成员'));$('results').append(li);
    }
    visible+=25;$('more').hidden=visible>=displayed.length;
  }
  $('more').onclick=nextResults;
  function updateKeggLink() {
    const id=C.keggPathwayId($('catalogQuery').value,$('catalogSpecies').value);
    const diagram=$('keggDiagram');
    diagram.hidden=!id;
    if(id) {
      diagram.textContent='打开 KEGG 官方图 '+id;
      diagram.href='https://www.kegg.jp/pathway/'+id;
    } else {
      diagram.removeAttribute('href');
      diagram.textContent='';
    }
  }
  $('catalogQuery').addEventListener('input',updateKeggLink);
  $('catalogSpecies').addEventListener('change',updateKeggLink);
  $('searchForm').onsubmit=async e=>{
    e.preventDefault(); const g=++searchGeneration,q=$('catalogQuery').value.trim(),species=$('catalogSpecies').value;
    updateKeggLink();
    $('results').replaceChildren();$('more').hidden=true;$('searchStatus').textContent='正在查找…';
    await searchIndexesReady();
    if(g!==searchGeneration)return;
    const local=maps.filter(m=>m.species===species && C.mapMatches(m,q))
      .map(m=>({wiki:true,id:m.id,name:m.displayName||m.title,query:q,online:m.online}));
    try {
      const db=await refDb(species); if(g!==searchGeneration)return;
      const known=Object.hasOwn(db.aliases,q)?db.aliases[q]:[], hits=C.searchIndex(db,q);
      displayed=[...local,...hits];visible=0;nextResults();
      $('searchStatus').textContent='WikiPathways '+local.length+' 张 · Reactome '+hits.length+' 条'+(known.length>1?' · 此标识对应 '+known.length+' 个候选基因，显示其通路并集。':'');
    } catch(e) {
      if(g!==searchGeneration)return;displayed=local;visible=0;nextResults();
      $('searchStatus').textContent='站内命中 '+local.length+' 张。Reactome 索引未能解压，可打开页底的官方浏览器。';
    }
  };
  const url=new URL(location.href);
  state.map=maps.find(m=>m.id===url.searchParams.get('map'))?.id || maps.find(m=>m.species==='mouse')?.id || maps[0].id;
  pinned=maps.some(m=>m.id===url.searchParams.get('map'));
  if(pinned && url.searchParams.get('view')==='members'){
    const node=url.searchParams.get('node')||'';
    const species=maps.find(m=>m.id===state.map).species;
    const next={...state,mode:'manual',selected:node,left:{...blank(),species},right:{...blank(),species}};
    Promise.resolve(rebuildData(next)).then(()=>{
      if(state.map!==next.map)return;
      if(node&&state.selected===node)focus();
      message('浏览原图，未载入数值。'+(node&&!state.selected?'此节点在当前版本中无法定位。':''))
    });
  }else rebuildData({...state,mode:'demo'});
  if (url.hash==='#atlas') try {
    const t=sessionStorage.getItem('experitome.pathway.atlas.tsv');
    if(t){applyAtlas(t,'Atlas 比对');sessionStorage.removeItem('experitome.pathway.atlas.tsv');}
    else message('请选择刚导出的 Atlas 比对 TSV。');
  } catch(e) {message('请从文件导入 Atlas 比对 TSV。'+e.message,true);}
})();
