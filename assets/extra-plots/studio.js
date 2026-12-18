'use strict';
(() => {
  const get = key => document.getElementById('ep-'+key);
  const examples = globalThis.ExperiPlotExamples;
  // Existing bookmarks keep their query string and fragment. The legacy editor
  // can still be opened explicitly for an old session with ?legacy=1.
  const here=new URL(location.href);
  if(here.searchParams.get('legacy')!=='1'){
    const next=new URL('plot.html',here);
    next.search=here.search;next.hash=here.hash;
    if(!Object.hasOwn(examples,next.searchParams.get('kind')))next.searchParams.set('kind','upset');
    location.replace(next);return;
  }
  const drafts = new Map();
  const reader = globalThis.ExperiPathwayCore.readTable;
  let current, svg = '', headers = [], origin = '', readVersion = 0;
  function message(text,error=false) {
    get('note').textContent=text;get('note').dataset.error=String(error);
  }
  function invalid() {
    svg='';get('save').disabled=true;get('chart').replaceChildren();
  }
  function bindings() {
    return Object.fromEntries([...get('map').querySelectorAll('select')].map(s=>[s.dataset.key,s.value]));
  }
  function updateColumns(newHeaders, previous) {
    headers=newHeaders;
    get('map').replaceChildren();
    for (const [key,name] of Object.entries(examples[current].fields)) {
      const label=document.createElement('label');label.textContent=name;
      const select=document.createElement('select');select.dataset.key=key;
      select.append(new Option('选择列',''),...headers.map(h=>new Option(h,h)));
      select.value=headers.includes(previous[key])?previous[key]:headers.includes(key)?key:'';
      select.onchange=()=>{invalid();message('列对应关系已更改，请重新绘制。');};
      label.append(select);get('map').append(label);
    }
  }
  function parse() {
    const table=get('table').value;
    if (table.length>4_000_000) throw Error('单表最多支持 4 MB 文本。');
    const parsed=reader(table);
    if(parsed.headers.includes(''))throw Error('表头中有空列名，请补齐列名。');
    if(parsed.rows.length>60_000)throw Error('单表最多支持 60,000 行。');
    return parsed;
  }
  function draw() {
    invalid();
    try {
      const parsed=parse();
      if(JSON.stringify(parsed.headers)!==JSON.stringify(headers))updateColumns(parsed.headers,bindings());
      const mapping=bindings();
      if(Object.values(mapping).some(v=>!v)||new Set(Object.values(mapping)).size!==Object.values(mapping).length)
        throw Error('请为每个字段选择对应的数据列，每列只选一次。');
      const rows=parsed.rows.map(row=>Object.fromEntries(Object.entries(mapping).map(([k,h])=>[k,row[h]])));
      const title=get('title').value.trim()||examples[current].name;
      const result=Object.hasOwn(globalThis.ExperiEffectPlots,current) ? globalThis.ExperiEffectPlots[current](rows,title) :
        globalThis.ExperiExtraPlots.render(current,rows,{title});
      const xml=new DOMParser().parseFromString(result.svg,'image/svg+xml');
      if(xml.querySelector('parsererror')||xml.documentElement.localName!=='svg')throw Error('无法生成 SVG。');
      get('chart').append(document.importNode(xml.documentElement,true));
      svg=result.svg;get('save').disabled=false;message(result.note);get('source').textContent=origin;
    }catch(error){message(error.message,true);}
  }
  function onTableChange() {
    invalid();get('source').textContent=origin;
    try {const parsed=parse();updateColumns(parsed.headers,bindings());message('请核对列名，再绘制当前数据。');}
    catch(error){updateColumns([],{});message(error.message,true);}
  }
  function select(kind, restore=true) {
    if(current)drafts.set(current,{text:get('table').value,title:get('title').value,origin,mapping:bindings()});
    readVersion++;
    current=kind;get('kind').value=kind;
    const example=examples[kind], saved=restore && drafts.get(kind);
    get('hint').textContent=example.hint;
    get('sample').href='../assets/extra-plots/examples/'+kind+'.csv';
    get('table').value=saved?saved.text:example.table;
    get('title').value=saved?saved.title:example.title;
    origin=saved?saved.origin:'合成示例';get('source').textContent=origin;
    try{updateColumns(parse().headers,saved?saved.mapping:{});}catch{updateColumns([],{});}
    draw();
    const url=new URL(location.href);url.searchParams.set('kind',kind);
    try{history.replaceState(null,'',url);}catch{}
  }
  get('kind').replaceChildren(...Object.entries(examples).map(([id,d])=>new Option(d.name,id)));
  get('kind').onchange=()=>select(get('kind').value);
  get('example').onclick=()=>select(current,false);
  get('draw').onclick=draw;
  get('table').oninput=()=>{readVersion++;origin='手动编辑的数据表';onTableChange();};
  get('title').oninput=()=>{invalid();message('标题已更改，请重新绘制。');};
  get('file').onchange=async event=>{
    const file=event.target.files[0],version=++readVersion;if(!file)return;
    try{
      if(file.size>4_000_000)throw Error('请选择 4 MB 以内的 CSV 或 TSV。');
      const table=await file.text();if(version!==readVersion)return;
      get('table').value=table;origin='文件 · '+file.name;onTableChange();
      if(Object.values(bindings()).length && Object.values(bindings()).every(Boolean))draw();
    }catch(error){if(version===readVersion){invalid();message(error.message,true);}}
    finally{if(version===readVersion)event.target.value='';}
  };
  get('save').onclick=()=>{
    if(!svg)return;
    const url=URL.createObjectURL(new Blob([svg],{type:'image/svg+xml;charset=utf-8'}));
    const a=document.createElement('a');a.href=url;a.download='ExperiVisualization-'+current+'.svg';a.click();
    setTimeout(()=>URL.revokeObjectURL(url),5000);
  };
  const requested=new URL(location.href).searchParams.get('kind');
  select(Object.hasOwn(examples,requested)?requested:'upset');
})();
