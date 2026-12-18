/* SPDX-License-Identifier: MIT
 * Tools specific to the public visualization studio. Supplied data is parsed
 * by the corresponding chart engine. Visualization never imputes raw values.
 */
(() => {
  'use strict';
  const $=id=>document.getElementById(id);
  const examples=globalThis.ExperiPlotExamples;
  const format='ExperiVisualization-project-v1';
  const fields=['metric','figureTitle','showTitle','axis','paired','boxes','ellipses','labels','method','cluster',
    'features','pathways','cutoff','effect','highlight','volcanoLabel','palette','font','background','size','widthMm','resolution'];
  const rawColors=['#257869','#ce7541','#47729d','#985a82','#a28b27','#588493','#8b745d','#746fa5','#7d9647','#a45b50'];
  const modes={groups:'每个点是一条非缺失观测。行号按解析后的输入表计算，表头为第 1 行。',trend:'每个点是该系列的一个时间点。原表空值处断线。',
    scatter:'只显示横纵坐标均有值的行。',pca:'一个点对应一个样本，坐标来自当前输入矩阵的投影。',
    expression:'颜色表示行 Z 分数。悬停或点选可核对原值与变换值。',correlation:'每个色块是样本对的相关系数。',
    volcano:'颜色表示当前阈值下的分类。缺失值与零分开处理。',enrichment:'一个气泡对应一条输入通路，大小表示命中数。',
    ma:'每个点使用输入的平均丰度和倍数变化。',venn:'数字按集合内唯一 ID 统计，圆的面积固定。',
    upset:'柱高是落在该互斥组合的唯一 ID 数。',ranking:'按输入值排序，保留原始行号。',interval:'点和区间均来自输入表。',composition:'颜色代表类别。以每组实际输入的总数为分母。'};
  const node=(tag,text,cls)=>{const a=document.createElement(tag);if(text!=null)a.textContent=text;if(cls)a.className=cls;return a};
  let api,active=null,point=-1,points=[],detach=null,serial=0,readSerial=0;
  function table(text){
    if(text.length>4_000_000)throw Error('单表最多支持 400 万字符。');
    const d=globalThis.ExperiPathwayCore.readTable(text);
    if(d.headers.includes(''))throw Error('表头中有空列名。');
    if(d.rows.length>60000)throw Error('表格最多支持 60,000 行。');
    return d;
  }
  function parse(text,columns){
    const d=table(text);
    const names=Object.values(columns);
    if(names.some(h=>!d.headers.includes(h))||new Set(names).size!==names.length)throw Error('请为每个字段选择对应的数据列，每列只选一次。');
    const input=d.rows.map(row=>Object.fromEntries(Object.entries(columns).map(([k,h])=>[k,row[h]])));
    return {input,warnings:[]};
  }
  function paint(container,kind,data,title,theme){
    const label=title||examples[kind].name;
    const result=Object.hasOwn(globalThis.ExperiEffectPlots,kind)?globalThis.ExperiEffectPlots[kind](data.input,label):globalThis.ExperiExtraPlots.render(kind,data.input,{title:label});
    const xml=new DOMParser().parseFromString(result.svg,'image/svg+xml');
    if(xml.querySelector('parsererror')||xml.documentElement.localName!=='svg')throw Error('无法生成 SVG。');
    const svg=document.importNode(xml.documentElement,true);
    const back=svg.querySelector(':scope > rect');
    if(back&&['#fff','white'].includes(back.getAttribute('fill')))back.remove();
    const color=new Map([...rawColors.map((c,i)=>[c,theme.groups[i]||c]),['#297e79',theme.groups[0]],['#4174a2',theme.groups[0]],['#be643f',theme.groups[1]]]);
    for(const e of svg.querySelectorAll('[fill],[stroke]')){
      for(const attr of ['fill','stroke'])if(color.has(e.getAttribute(attr)))e.setAttribute(attr,color.get(e.getAttribute(attr)));
    }
    container.replaceChildren(svg);data.warnings=[result.note];
  }
  function readSettings(){
    return Object.fromEntries(fields.map(k=>[k,$(k).type==='checkbox'?$(k).checked:$(k).value]));
  }
  function loadSettings(settings){
    for(const k of fields){if($(k).type==='checkbox')$(k).checked=settings[k];else $(k).value=settings[k]}
  }
  // Caption data is scoped to one input table. Changing a file or its
  // grouping never carries an earlier observation definition into a new plot.
  let inputTable,groupTable,inputKind;
  const captionFields={observation:120,unit:80,timeUnit:40,extra:1200};
  function captionSettings(){
    const settings={embed:$('caption-embed').checked};
    for(const k of Object.keys(captionFields))settings[k]=$('caption-'+k).value;
    return settings;
  }
  function putCaption(settings={}){
    for(const k of Object.keys(captionFields))$('caption-'+k).value=settings[k]||'';
    $('caption-embed').checked=settings.embed===true;
  }
  function generatedCaption(withText=true){
    if(!active)return '';
    const {kind,source,notes}=active;
    const fields=captionSettings();
    const words=[];
    const label=$('showTitle').checked&&$('figureTitle').value.trim()||api.kinds.get(kind);
    words.push(label+(source==='合成示例'?' · 合成示例':''));
    if(withText&&fields.observation.trim())words.push('观察对象　'+fields.observation.trim());
    if(withText&&fields.unit.trim())words.push('数值单位　'+fields.unit.trim());
    if(kind==='trend')words.push('时间单位　'+(withText&&fields.timeUnit.trim()||'未注明'));
    if(kind==='groups'){
      words.push('每个点代表一条非缺失观测。n 统计各组可见数值，不能据此推断独立样本数。');
      if($('boxes').checked)words.push('方框给出第 25 至第 75 百分位，横线标记中位数。');
      words.push($('paired').checked?'相邻两组中，配对位置均有观测时才连线。请核对输入中的对应关系。':'未按配对关系连线。');
    }else words.push(modes[kind]);
    words.push(...notes.filter(Boolean));
    if(withText&&fields.extra.trim())words.push(fields.extra.trim());
    return words.join('\n');
  }
  function updateCaption(){
    const box=$('caption-box');
    box.hidden=!active;
    if(!active)return;
    $('caption-time-row').hidden=active.kind!=='trend';
    const s=generatedCaption();
    $('caption-text').textContent=s;
    const svg=active.svg;
    svg.querySelector('desc[data-caption]')?.remove();
    if($('caption-embed').checked){
      const desc=document.createElementNS('http://www.w3.org/2000/svg','desc');
      desc.setAttribute('data-caption','true');desc.textContent=s;svg.prepend(desc);
    }
    $('caption-table').disabled=!points.length;
  }
  function wireCaption(){
    const box=node('details');box.id='caption-box';box.hidden=true;
    box.innerHTML='<summary>图注与读数导出</summary><div class="caption-fields">'+
      '<label>观察对象（选填）<input id="caption-observation" maxlength="120" placeholder="例如，每个点代表一个独立样品"></label>'+
      '<label>数值单位（选填）<input id="caption-unit" maxlength="80" placeholder="保留表中单位"></label>'+
      '<label id="caption-time-row">时间单位<input id="caption-timeUnit" maxlength="40" placeholder="例如，天"></label></div>'+
      '<label>补充图注（选填）<textarea id="caption-extra" rows="2" maxlength="1200" placeholder="写明分组、变换、排除条件或需要说明的限制"></textarea></label>'+
      '<p class="caption-note">下方为图注文本预览。项目 JSON 会保存以上填写的内容。</p><pre id="caption-text"></pre>'+
      '<label class="caption-toggle"><input type="checkbox" id="caption-embed">将完整图注写入 SVG 描述和只读图页</label>'+
      '<p class="caption-note">未勾选时，只读图页保留自动生成的读图说明。PNG、打印和独立图例请另附图注。导出后核对样品标识和文本。</p>'+
      '<div class="caption-controls"><button id="caption-file">下载图注 TXT</button><button id="caption-table">下载图上读数 TSV</button></div>';
    $('status').after(box);
    box.addEventListener('input',updateCaption);
    $('caption-file').onclick=()=>{
      if(active)download(generatedCaption()+'\n','ExperiVisualization-'+active.kind+'-caption.txt','text/plain;charset=utf-8');
    };
    $('caption-table').onclick=()=>{
      if(!active||!points.length)return;
      // These are the displayed labels, not a reconstruction of the raw table.
      const cell=x=>{
        const value=String(x??'').replace(/[\r\n\t]/g,' ');
        return '"'+(/^\s*[=@+\-]/.test(value)?"'":'')+value.replace(/"/g,'""')+'"';
      };
      const lines=['图上序号\t标记\t已知输入表行号\t显示内容'];
      points.forEach((p,i)=>lines.push([i+1,cell(p.key),p.line||'',cell(p.text)].join('\t')));
      download('\uFEFF'+lines.join('\r\n')+'\r\n','ExperiVisualization-'+active.kind+'-readings.tsv','text/tab-separated-values;charset=utf-8');
    };
  }

  function capture(){
    const selected=point>=0&&points[point]?{index:point,reading:reading(points[point])}:null;
    return {format,...api.snapshot(),settings:readSettings(),caption:captionSettings(),selected};
  }
  function download(text,name,type='application/json'){
    const a=node('a');a.download=name;a.href=URL.createObjectURL(new Blob([text],{type}));a.click();
    setTimeout(()=>URL.revokeObjectURL(a.href),30000);
  }
  function message(s,error=false){$('project-feedback').hidden=false;$('project-feedback').textContent=s;$('project-feedback').classList.toggle('error',error)}
  function validate(p){
    if(p?.format!==format||!api.kinds.has(p.kind)||typeof p.table!=='string'||typeof p.metadata!=='string'||
      typeof p.source!=='string'||!p.settings||!p.columns||Array.isArray(p.columns)||!Array.isArray(p.colors)||
      typeof p.demoGrouping!=='boolean'||typeof p.analysisTable!=='boolean'||(p.analysisTable&&p.kind!=='volcano')||
      !Object.values(p.columns).every(s=>typeof s==='string')||p.colors.some(t=>!Array.isArray(t)||t.length!==2||typeof t[0]!=='string'||!/^#[\da-f]{6}$/i.test(t[1])))throw Error('无法识别项目。请选择绘图室保存的原始 JSON。');
    if(p.caption!==undefined){
      if(!p.caption||typeof p.caption.embed!=='boolean'||Object.entries(captionFields).some(([k,n])=>
        typeof p.caption[k]!=='string'||p.caption[k].length>n))throw Error('项目附带的图注无效。');
    }
    for(const k of fields){
      const e=$(k),v=p.settings[k];
      if(e.type==='checkbox' ? typeof v!=='boolean' : typeof v!=='string')throw Error('缺少图形设置。');
      if(e.tagName==='SELECT'&&![...e.options].some(o=>o.value===v))throw Error('项目中的图形选项不适用。');
      if(e.type==='number'&&v!==''){
        const clone=e.cloneNode();clone.value=v;
        if(clone.value===''||!clone.checkValidity())throw Error('项目数值设置不正确。');
      }
    }
  }
  function restore(doc){
    validate(doc);
    const before=capture();
    const install=p=>{
      api.install(p,()=>loadSettings(p.settings));
      putCaption(p.caption);
      updateCaption();
      const index=p.selected?.index;
      if(Number.isInteger(index)&&points[index]&&reading(points[index])===p.selected.reading)choose(index);
    };
    try{
      install(doc);
      const actual=api.snapshot().columns;
      if(!api.valid()||Object.keys(actual).length!==Object.keys(doc.columns).length||Object.entries(actual).some(([k,h])=>doc.columns[k]!==h))throw Error($('status').classList.contains('error')?$('status').textContent:'列名或图形状态不匹配。');
    }catch(e){install(before);throw e}
    message('已重新绘制 '+api.kinds.get(doc.kind)+'。输入表、列对应和图形设置已恢复。');
  }
  function onKind(k){
    if(!api)return;
    readSerial++;$('project-feedback').hidden=true;
    const here=new URL(location.href);
    if(here.protocol.startsWith('http')&&here.hash!=='#analysis-result'){
      here.searchParams.set('kind',k);
      try{history.replaceState(null,'',here)}catch{}
    }
    $('kind-select').value=k;
  }
  function clear(){
    serial++;active=null;points=[];point=-1;detach?.();detach=null;
    if(!$('chart-read'))return;
    $('caption-box').hidden=true;
    $('chart-read').hidden=true;$('point-list').replaceChildren();$('point-halo').hidden=true;
    for(const name of ['save-project','read-only','add-note','to-plate'])$(name).disabled=true;
  }
  function describe(kind,data,svg){
    const found=[];
    const append=(el,key,text,line)=>found.push({el,key,text,line});
    if(kind==='venn'){
      const counts=[...svg.querySelectorAll('text[font-size="23"]')];
      const [l,r]=[...new Set(data.input.map(x=>x.set))];
      counts.forEach((el,i)=>append(el,[l+' 独有','两个集合共有',r+' 独有'][i],el.textContent+' 个唯一 ID'));
      return found;
    }
    const index=new Map();
    if(kind==='trend')data.input.forEach((x,i)=>index.set(x.series+' · time='+Number(x.time)+' · value='+Number(x.value),i));
    if(kind==='ma')data.input.forEach((x,i)=>index.set(x.id,i));
    if(kind==='volcano')data.differential.forEach((x,i)=>index.set(x.id,index.has(x.id)?null:i+2));
    const ranked=kind==='ranking'?data.input.map((v,i)=>({...v,line:i+2})).sort((a,b)=>Number(b.value)-Number(a.value)):[];
    let n=0;
    for(const tip of svg.querySelectorAll('circle>title,rect>title,polygon>title,path>title,g>title,line>title')){
      const el=tip.parentNode,cell=el.__experimentCell,t=tip.textContent;
      if(!t||t.includes('95% normal-reference contour')||(kind==='upset'&&el.localName!=='rect'))continue;
      if(kind==='groups'&&cell){
        const {g,row}=cell;
        const num=data.traceRows?.[g]?.[row]??row+2,v=data.distributions[g][row];
        const id=data.observationIdsByGroup?.[g]?.[row]??data.observationIds?.[row];
        append(el,data.sampleIds[g],(typeof id==='string'?'样本 '+id+' · ':'')+'观测值 '+v,num);
      }else if(kind==='scatter'&&cell)append(el,t.split('\n')[0],t.split('\n').slice(1).join('  ·  '),cell.source);
      else if((kind==='trend'||kind==='ma')&&index.has(t)){
        const i=index.get(t),x=data.input[i];
        if(kind==='trend')append(el,x.series,'时间 '+x.time+' · 观测值 '+x.value,i+2);
        else append(el,x.id,'平均 log₂ 丰度 '+x.mean_log2+' · log₂FC '+x.log2fc,i+2);
      }else if(kind==='ranking'&&ranked[n]){const d=ranked[n++];append(el,d.label,'值 '+d.value,d.line)}
      else if(kind==='interval'&&data.input[n]){const d=data.input[n];append(el,d.label,d.estimate+'  ['+d.low+', '+d.high+']',n+2);n++}
      else{
        const [name,...detail]=t.split('\n');
        append(el,name,detail.join('  ·  '),kind==='volcano'?index.get(name):undefined);
      }
    }
    return found;
  }
  function reading(p){return [p.key,p.line?'表内第 '+p.line+' 行':'',p.text].filter(Boolean).join('  ·  ')}
  function mark(){
    const p=points[point],ring=$('point-halo');ring.hidden=!p;
    if(!p)return;
    const r=p.el.getBoundingClientRect(),paper=$('paper'),b=paper.getBoundingClientRect();
    Object.assign(ring.style,{left:r.left-b.left+paper.scrollLeft+r.width/2+'px',top:r.top-b.top+paper.scrollTop+r.height/2+'px',
      width:Math.max(19,r.width+9)+'px',height:Math.max(19,r.height+9)+'px',borderRadius:r.width/r.height>2?'5px':'50%'});
  }
  function choose(i,scroll=false){
    if(!points.length)return;
    point=(i+points.length)%points.length;const item=points[point];
    $('point-label').textContent=reading(item);$('point-count').textContent=(point+1)+' / '+points.length;
    for(const b of $('point-list').children)b.setAttribute('aria-pressed',String(Number(b.dataset.i)===point));
    if(scroll)$('point-list').querySelector('[aria-pressed=true]')?.scrollIntoView({block:'nearest'});
    mark();
  }
  function displayRows(){
    const q=$('point-filter').value.trim().toLowerCase(),box=$('point-list');box.replaceChildren();
    let n=0;
    for(const [i,p] of points.entries()){
      const text=reading(p);if(q&&!text.toLowerCase().includes(q))continue;
      if(n++>=150)break;
      const b=node('button',text);b.dataset.i=i;b.setAttribute('aria-pressed',String(i===point));b.onclick=()=>choose(i);box.append(b)
    }
    if(!n)box.append(node('p','没有命中的读数。'));
    $('limit-hint').hidden=n<=150;
  }
  function bind(record){
    active=record;
    const {kind,svg,data}=record;
    const token=serial;
    points=describe(kind,data,svg);point=-1;
    const raw=api.snapshot();
    if(inputKind!==kind||inputTable!==raw.table||groupTable!==raw.metadata){
      inputKind=kind;inputTable=raw.table;groupTable=raw.metadata;putCaption();
    }
    updateCaption();
    $('point-filter').value='';$('point-details').open=false;
    $('chart-read').hidden=false;$('point-label').textContent=points.length?'点击图中标记，可与下方读数互相定位。':modes[kind];
    $('point-count').textContent=points.length?points.length+' 项':'';
    $('point-actions').hidden=$('point-details').hidden=!points.length;
    $('point-tips').textContent=modes[kind];$('point-tips').hidden=!points.length;
    $('to-plate').disabled=false;$('save-project').disabled=false;$('read-only').disabled=false;$('add-note').disabled=!globalThis.ExperiRecord;
    const path=new Map(points.map((p,i)=>[p.el,i]));
    svg.addEventListener('click',e=>{if(token!==serial)return;let a=e.target;while(a&&a!==svg){if(path.has(a)){choose(path.get(a),$('point-details').open);break}a=a.parentNode}});
    const resize=new ResizeObserver(()=>{if(serial===token&&point>=0)mark()});resize.observe(svg);detach=()=>resize.disconnect();
  }
  // This function is also used in the independent reader. It has no network or file access.
  function offline(){
    const get=id=>document.getElementById(id);
    const marks=[...document.querySelectorAll('svg [data-mark]')];
    const lines=JSON.parse(get('readings').textContent);
    let selected=-1;
    function show(i){
      if(!lines.length)return;
      selected=(i+lines.length)%lines.length;
      get('value').textContent=(selected+1)+' / '+lines.length+'　'+lines[selected];
      document.querySelectorAll('[data-mark].on').forEach(x=>x.classList.remove('on'));
      document.querySelectorAll('[data-mark="'+selected+'"]').forEach(x=>x.classList.add('on'));
    }
    function filter(){
      const q=get('find').value.trim().toLowerCase();
      const list=get('rows');list.replaceChildren();
      for(let i=0;i<lines.length&&list.children.length<250;i++){
        if(q&&!lines[i].toLowerCase().includes(q))continue;
        const el=document.createElement('button');el.textContent=lines[i];el.dataset.mark=i;
        el.onclick=()=>show(i);el.classList.toggle('on',selected===i);list.append(el);
      }
      get('empty').hidden=!!list.children.length;
    }
    marks.forEach(el=>el.addEventListener('click',()=>show(Number(el.dataset.mark))));
    get('left').onclick=()=>show(selected-1);get('right').onclick=()=>show(selected+1);get('find').oninput=filter;
    if(lines.length){filter();show(0)}else get('inspect').hidden=true;
  }
  function exportPage(){
    if(!active)return;
    const {svg,kind}=active;
    const caption=($('showTitle').checked&&$('figureTitle').value.trim())||api.kinds.get(kind);
    const doc=document.implementation.createHTMLDocument(caption);
    doc.documentElement.lang='zh-CN';
    const charset=node('meta');charset.setAttribute('charset','utf-8');doc.head.prepend(charset);
    const view=node('meta');view.name='viewport';view.content='width=device-width, initial-scale=1';
    const csp=node('meta');csp.httpEquiv='Content-Security-Policy';csp.content="default-src 'none';style-src 'unsafe-inline';script-src 'unsafe-inline';img-src data:;base-uri 'none';form-action 'none'";
    doc.head.append(view,csp,node('style',readerStyle));
    const header=node('header');header.append(node('strong','ExperiVisualization'),node('span','只读图页　/　'+api.kinds.get(kind)));doc.body.append(header);
    const root=node('main'),figure=node('section'),inspect=node('aside');inspect.id='inspect';
    const clone=svg.cloneNode(true);
    const map=new Map(points.map((p,i)=>[p.el,i]));
    const children=svg.querySelectorAll('*');
    clone.querySelectorAll('*').forEach((e,i)=>{
      if(map.has(children[i]))e.dataset.mark=map.get(children[i]);
      for(const a of [...e.attributes])if(/^on|href$|^tabindex$|^data-feature-id$/i.test(a.name))e.removeAttribute(a.name);
    });
    clone.querySelectorAll('script,foreignObject,a,style,image,iframe,object').forEach(e=>e.remove());
    const legend=node('p',generatedCaption($('caption-embed').checked));
    legend.style.cssText='white-space:pre-wrap;overflow-wrap:anywhere';
    figure.append(clone,legend);
    inspect.innerHTML='<h2>核对读数</h2><div><button id="left" aria-label="上一个">←</button> <button id="right" aria-label="下一个">→</button></div><output id="value" aria-live="polite"></output><input type="search" placeholder="查找标签或读数" aria-label="查找读数" id="find"><p id="empty" hidden>没有命中的读数。</p><div id="rows"></div>';
    if(points.length>250)inspect.append(node('p','列表最多显示 250 条。可在全部读数中搜索。'));
    root.append(figure,inspect);doc.body.append(root);
    const data=node('script',JSON.stringify(points.map(reading)).replace(/</g,'\\u003c'));data.id='readings';data.type='application/json';
    doc.body.append(data,node('script','('+offline.toString()+')();'));
    download('<!doctype html>\n'+doc.documentElement.outerHTML,'ExperiVisualization-'+kind+'-reader.html','text/html;charset=utf-8');
  }
  const readerStyle='*{box-sizing:border-box}body{margin:0 auto;max-width:1490px;padding:3vw;font:15px/1.6 system-ui,sans-serif;color:#183a35;background:#f3f6f3}header{display:flex;justify-content:space-between;margin-bottom:20px;flex-wrap:wrap}header strong{font-size:1.22rem}main{display:grid;grid-template-columns:minmax(0,1fr) minmax(250px,31%);gap:16px}section,aside{min-width:0;padding:18px;background:white;border:1px solid #dae5df;border-radius:12px}svg{width:100%;height:auto}p{color:#50665f;font-size:.92rem}button,input{font:inherit;color:inherit;padding:6px 12px;background:white;border:1px solid #c6d5ce;border-radius:6px}button,[data-mark]{cursor:pointer}button:hover,button.on{background:#dbf3e6}input{width:100%}output{display:block;padding:14px 0;min-height:68px;font-weight:650;overflow-wrap:anywhere}svg .on{outline:3px solid #bc6b0f;outline-offset:3px}#rows{max-height:52vh;overflow:auto;margin:8px 0}#rows button{text-align:left;display:block;border:0;border-bottom:1px solid #e3e9e5;border-radius:0;width:100%;overflow-wrap:anywhere}h2{font-size:18px;margin:0 0 9px}@media(max-width:840px){main{grid-template-columns:100%}}@media print{header,aside{display:none}main{display:block}body,section{background:white;border:none;padding:0}}';
  function setup(service){
    api=service;wireCaption();
    const intro=document.querySelector('.intro');
    intro.innerHTML='<div><h1>统计图绘图室</h1><p>选择图型，核对数据，再保存为可继续编辑的项目。</p></div><nav class="project-tools" aria-label="绘图项目"><button id="open-project">打开项目</button><input type="file" id="project-file" accept=".json" hidden><button id="save-project" disabled>保存项目 JSON</button><button id="add-note" disabled>加入记录</button><button id="read-only" class="primary" disabled>生成只读图页</button></nav>';
    const feedback=node('p');feedback.id='project-feedback';feedback.setAttribute('role','status');feedback.hidden=true;intro.after(feedback);
    // A user-initiated handoff is stored only in the newly opened tab, then consumed once.
    const place=node('button','放入图版');place.id='to-plate';place.disabled=true;
    $('read-only').before(place);
    place.onclick=()=>{
      if(!active?.svg||!api.valid()){message('请先生成可用的图。',true);return}
      const svg=active.svg.cloneNode(true);
      svg.querySelectorAll('[tabindex],[data-mark]').forEach(e=>{e.removeAttribute('tabindex');e.removeAttribute('data-mark')});
      const art=new XMLSerializer().serializeToString(svg);
      const data={type:'svg',text:art,title:$('figureTitle').value.trim()||active.kind,caption:generatedCaption($('caption-embed').checked),kind:active.kind};
      const payload=JSON.stringify({time:Date.now(),from:'visualization',dest:'visualization',data,demo:['合成示例','ExperiAnalysis · 教学示例'].includes(active.source)});
      if(payload.length>3200000){message('图形较大，请下载 SVG 后导入图版。',true);return}
      const key=crypto.randomUUID?.()||Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-');
      const url=new URL('../assets/lab/index.html?space=visualization',location.href);url.hash='open='+key;
      const tab=window.open('about:blank','_blank');
      if(!tab){message('请允许打开本机标签页，或下载 SVG 后手动导入。',true);return}
      try{
       tab.opener=null;tab.sessionStorage.setItem('et.handoff.'+key,payload);
       tab.location.replace(url.href);
       message('图版已在新标签页打开，图形中包含的可见文字会保留。')
      }catch{tab.close();message('临时空间不足，请下载 SVG 后手动导入。',true)}
    };
    const token=location.hash.match(/^#open=([a-f0-9-]+)$/i)?.[1];
    if(token)queueMicrotask(()=>{
      try{
       const storageKey='et.handoff.'+token,raw=sessionStorage.getItem(storageKey);
       sessionStorage.removeItem(storageKey);history.replaceState(null,'',location.pathname+location.search);
       const m=raw&&JSON.parse(raw),data=m?.data;
       if(!m||m.dest!=='plot'||m.from!=='analysis'||Math.abs(Date.now()-m.time)>300000||!data||!['groups','correlation','pca','expression','scatter'].includes(data.kind)||typeof data.table!=='string'||typeof data.metadata!=='string')throw Error('此份数据已过期或格式有误，请从分析页重新打开。');
       const doc={kind:data.kind,source:'ExperiAnalysis · '+(m.demo?'教学示例':'本地数据探索'),demoGrouping:false,analysisTable:false,table:data.table,metadata:data.metadata,columns:data.kind==='scatter'?{x:'x',y:'y'}:{},colors:[]};
       api.install(doc,()=>{$('figureTitle').value=String(data.title||'').slice(0,100);if($('paired'))$('paired').checked=false});
       if(api.valid())message('已载入数据探索中的表格。请核对单位、缺失值及分组。');
      }catch(err){message(err.message,true)}
    });
    const initial=new URL(location.href);
    if(!location.hash && initial.searchParams.get('kind')==='volcano' && initial.searchParams.get('example')==='film')queueMicrotask(async()=>{
      const marker=serial;
      try{
        const res=await fetch('../assets/lab/examples/film-volcano.json',{credentials:'omit'});
        if(!res.ok)throw Error('教学项目载入失败。请使用本机预览或通过项目文件打开。');
        const doc=await res.json();
        if(marker!==serial||api.snapshot().kind!=='volcano')return;
        restore(doc);
        const i=points.findIndex(p=>p.key==='SIM-1922');
        if(i>=0)choose(i);
        message('影片教学数据 · 2,400 个模拟特征 · 两组各 4 个样本 · 398 个缺失单元未插补。');
      }catch(err){message(err.message,true)}
    });
    const fast=node('select');fast.id='kind-select';fast.setAttribute('aria-label','图型');$('kinds').before(fast);
    for(const [kind,label]of service.kinds)fast.add(new Option(label,kind));
    const edit=node('button','编辑数据');edit.id='edit-view';edit.setAttribute('aria-expanded','false');fast.after(edit);
    edit.onclick=()=>{const on=document.querySelector('.desk').classList.toggle('editing');edit.textContent=on?'收起数据':'编辑数据';edit.setAttribute('aria-expanded',String(on))};
    $('render').addEventListener('click',()=>{if(innerWidth<=670&&api.valid())$('paper').scrollIntoView({block:'center'})});
    fast.onchange=()=>$('kinds').querySelector('[data-kind="'+fast.value+'"]').click();
    const read=node('section');read.id='chart-read';read.hidden=true;
    read.innerHTML='<div class="read-bar"><output id="point-label" aria-live="polite"></output><span id="point-actions"><button id="previous-mark" aria-label="上一个读数">‹</button><span id="point-count"></span><button id="next-mark" aria-label="下一个读数">›</button></span></div><details id="point-details"><summary>图上读数与出处</summary><p id="point-tips"></p><input type="search" id="point-filter" placeholder="筛选条目、行号或读数" aria-label="筛选读数"><div id="point-list"></div><p id="limit-hint" hidden>当前显示前 150 项，可搜索全部图上读数。</p></details>';
    const halo=node('i');halo.id='point-halo';halo.hidden=true;$('paper').append(halo);$('paper').after(read);
    $('next-mark').onclick=()=>choose(point+1,true);$('previous-mark').onclick=()=>choose(point<0?-1:point-1,true);
    $('point-details').addEventListener('toggle',()=>{if($('point-details').open)displayRows()});
    $('point-filter').oninput=displayRows;
    $('save-project').onclick=()=>{
      if(!service.valid())return;
      const doc=capture();const body=JSON.stringify(doc);
      if(new Blob([body]).size>64*1024*1024){message('项目超过 64 MiB。请另存源表。',true);return}
      download(body,'ExperiVisualization-'+doc.kind+'.json');
      message('项目含原始表格、分组与图形设置。请保管好下载的明文 JSON。');
    };
    $('open-project').onclick=()=>$('project-file').click();
    $('project-file').onchange=async e=>{
      const file=e.target.files[0];e.target.value='';if(!file)return;
      const ticket=++readSerial,version=serial;
      try{
        if(file.size>64*1024*1024)throw Error('项目文件超过 64 MiB。');
        const doc=JSON.parse(await file.text());
        if(ticket!==readSerial||version!==serial)return;
        validate(doc);
        if(!['合成示例',''].includes(service.snapshot().source)&&!window.confirm('打开项目会替换当前图型的输入和样式。未保存的内容请先下载。继续吗？'))return;
        restore(doc);
      }catch(err){message('未打开项目。'+(err instanceof SyntaxError?'文件内容不是完整 JSON。':err.message),true)}
    };
    $('read-only').onclick=()=>{
      if(!active)return;
      const dialog=node('dialog');dialog.id='reader-check';
      dialog.innerHTML='<h2>生成只读图页</h2><p>可在浏览器离线查看和点选。文件中会包含图形、样本标签、图上可查的读数和当前统计说明。请核对这些内容是否适合分享。</p><p>不附原始数据表、文件路径或工作站记录。图片另存请用 SVG 或 PNG。</p><button class="primary" id="create-reader">下载 HTML</button> <button id="cancel-reader">取消</button>';
      const check=node('p',$('caption-embed').checked?'包含完整图注与自填文字。':'仅包含自动读图说明，不附加自填图注。');
      dialog.querySelector('#create-reader').before(check);
      document.body.append(dialog);dialog.onclose=()=>dialog.remove();
      $('cancel-reader').onclick=()=>dialog.close();
      $('create-reader').onclick=()=>{exportPage();dialog.close()};dialog.showModal();
    };
    $('add-note').onclick=()=>{
      if(!active||!globalThis.ExperiRecord)return;
      const p=capture(),name=service.kinds.get(p.kind);
      const lines=[name+' · '+(p.source==='合成示例'?'合成示例':'当前输入表'),modes[p.kind],$('status').textContent,
        point>=0?'选中读数　'+reading(points[point]):'',$('dimensions').textContent];
      globalThis.ExperiRecord.capture({tool:'ExperiVisualization',title:$('figureTitle').value.trim()||name,context:lines.filter(Boolean).join('\n'),
        source:'visualization/plot.html?kind='+p.kind,preview:active.svg,attachmentNote:'含输入表、分组、样式和自填图注。',assets:[{name:'ExperiVisualization-'+p.kind+'.json',text:JSON.stringify(p)}]});
    };
    $('table').addEventListener('keydown',e=>{if((e.ctrlKey||e.metaKey)&&e.key==='Enter'){e.preventDefault();$('render').click()}});
    document.querySelector('.input').append(small('项目保存在下载的 JSON 中。当前页面的输入只在本次打开时保留。'));
  }
  function small(s){return node('p',s,'save-hint')}
  globalThis.ExperiPlotStudio=Object.freeze({examples,setup,onKind,clear,table,parse,paint,bind});
})();
