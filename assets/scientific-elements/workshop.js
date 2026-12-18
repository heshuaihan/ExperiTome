/* SPDX-License-Identifier: MIT · shared local illustration search, favourites and colour tools */
(function(host,build){
  'use strict';
  const api=build();
  if(typeof module==='object' && module.exports) module.exports=api;
  else host.ExperiArtwork=api;
})(globalThis,()=>{
  'use strict';
  const normalize=s=>String(s||'').normalize('NFKC').toLowerCase().replace(/[\s_:/.‐‑–—-]+/gu,' ').trim();
  const compact=s=>normalize(s).replace(/\s/g,'');
  const label=i=>i.collection||'Bioicons';
  const series=i=>i.series==='drawn'?'彩色精绘':i.series==='reactome'?'通路图形':i.series==='health-outline'?'医学线框':i.series==='health-filled'?'医学实心':i.collection==='ExperiVisualization'?'早期原创':'开放插图';
  const sets=[
    ['cell','细胞与结构','animal-cell','细胞与细胞器|细胞类型与分化|细胞培养与细胞系|组织学与细胞连接|细胞膜与囊泡|组织与区室|发育与类器官'],
    ['molecule','分子与遗传','dna','核酸与蛋白|基因组与表观遗传|分子结构与化学|氨基酸与生物化学|蛋白质与复合物|受体与信号|跨膜转运|代谢物与化合物|软物质与纳米材料'],
    ['organs','人体与组织','heart','人体与器官|组织学与细胞连接|神经与组织|组织与区室|发育与类器官'],
    ['neuro','神经与免疫','synapse','神经与组织|免疫与血液|细胞类型与分化'],
    ['organisms','模式生物','mouse','模式动物与胚胎|微生物与真菌|病毒形态|寄生生物'],
    ['plants','植物与生态','plant','植物与藻类|生态与生物多样性'],
    ['devices','实验与成像','scope','成像与分析仪器|取样与实验耗材|细胞培养与细胞系|医疗器械|个人防护|实验室安全标识|实验操作示意'],
    ['study','研究与数据','monitor','计算与生物信息|数据与科学符号|流程与关系|研究人员与队列|日常物品与环境|人物与活动'],
    ['health','医学与健康','scientist','症状与健康|医学检查|临床与病理示意|专科与诊疗|医疗器械|药物示意|营养与饮食|运动与行为|研究人员与队列|机构与场所|个人防护']
  ].map(([key,name,icon,categories])=>({key,name,icon:'evf-'+icon,categories:categories.split('|')}));
  const families=[
    'animal-cell nucleus mitochondrion golgi rough-er smooth-er lysosome ribosome centriole',
    'dna rna chromosome nucleosome nucleus ribosome protein helices',
    'igg bound-igg fab fc b-cell t-cell',
    'membrane channel gpcr transmembrane vesicle cargo micelle',
    'enzyme complex protein helices gpcr',
    'neuron synapse myelin astrocyte microglia brain eye',
    'b-cell t-cell nk-cell neutro-cell eos-cell mono-cell macrophage-cell dendritic',
    'heart artery erythrocyte platelets blood lung alveoli ciliated',
    'kidney liver bowel villus epithelium skin muscle bone',
    'mouse fly zebrafish nematode embryo-1 embryo-2 embryo-4 embryo-8',
    'plant leaf rosette plant-cell chloroplast stomata tree watershed',
    'yeast fungus bacillus petri dish scope',
    'microtube conical open-tube vial rack blood freezer centrifuge',
    'pipette tips strip plate-96 plate-24 plate-6 reader thermal',
    'flask beaker bottle balance flask-culture petri dish',
    'scope slide camera gel analyzer monitor',
    'monitor archive report book papers laptop network heatmap bars',
    'scientist scientist-b participant cohort team timer book'
  ].map(g=>g.split(' ').map(k=>'evf-'+k));
  const swatches=[['#198e8b','青绿'],['#447fca','湖蓝'],['#8362b5','淡紫'],['#cc5874','莓红'],['#dc8844','杏橙'],['#435565','石墨']];
  const aliases={
    'mito':'mitochondria','mitochondrial':'mitochondria','线粒体':'mitochondria','小白鼠':'小鼠','白鼠':'小鼠',
    '小鼠':'mouse','c.elegans':'线虫','worm':'线虫','大脑':'脑','神经元':'neuron','脑部':'脑','抗体':'igg',
    '细胞核':'nucleus','细胞膜':'membrane','光镜':'显微镜','光学显微镜':'显微镜','心脏':'heart',
    'ep管':'微量离心管','96孔板':'96well','实验器械':'实验','研究员':'研究人员','elisa板':'微孔板','孔盘':'孔板',
    '抗原抗体':'抗体','rna':'核糖核酸','细胞器':'organelle','igg':'抗体','肌纤维':'肌肉','小胶质':'microglia'
  };
  const alias=new Map(Object.entries(aliases).map(([a,b])=>[compact(a),compact(b)]));
  function index(items){
    const byId=new Map(items.map(i=>[i.id,i]));
    const records=items.map(i=>{
      const names=[compact(i.name),compact(i.originalName)];
      const words=normalize([i.author,i.category,i.upstreamCategory,i.sourceId,i.id,label(i),series(i),...i.tags].filter(Boolean).join(' '));
      const fields=normalize(i.name+' '+i.originalName+' '+words);
      return {i,names,fields,joined:fields.replaceAll(' ',''),words:words.split(' ')};
    });
    const byTopic=new Map(sets.map(s=>[s.key,new Set(s.categories)]));
    function find({query='',category='',source='',license='',style='',set='',ids,sort='rank'}={}){
      const input=normalize(query),exact=compact(query);
      const parts=input.split(/\s+/).filter(Boolean).slice(0,12);
      const other=alias.get(exact);
      const matches=[];
      const group=byTopic.get(set);
      for(const r of records){
        const i=r.i;
        if((ids&&!ids.has(i.id))||(group&&!group.has(i.category))||(category&&i.category!==category)||
            (source&&label(i)!==source)||(license&&i.license!==license)||
            (style==='health'?!i.series?.startsWith('health-'):style==='classic'?i.series:style&&style!==i.series))continue;
        let score=0;
        if(exact){
          const direct=r.joined.includes(exact)||parts.every(w=>r.fields.includes(w));
          const second=other&&r.joined.includes(other);
          if(!direct&&!second)continue;
          if(r.names.includes(exact)||compact(i.id)===exact||compact(i.sourceId)===exact)score=12;
          else if(r.names.some(w=>w.startsWith(exact)))score=9;
          else if(r.names.some(w=>w.includes(exact)||other&&w.includes(other)))score=7;
          else if(r.words.includes(exact))score=6;
          else score=direct?4:2;
          if(i.series==='drawn')score+=6;
        }
        matches.push({i,score});
      }
      if(sort==='name') matches.sort((a,b)=>a.i.name.localeCompare(b.i.name,'zh'));
      else if(exact)matches.sort((a,b)=>b.score-a.score);
      return matches.map(m=>m.i);
    }
    function related(item,limit=6){
      const ids=new Set();
      const push=i=>{if(i&&i!==item.id&&byId.has(i))ids.add(i)};
      if(item.series?.startsWith('health-')){
        push(item.id.replace('hi-filled-','hi-outline-'));
        push(item.id.replace('hi-outline-','hi-filled-'));
      }
      for(const family of families) if(family.includes(item.id)) family.forEach(push);
      if(item.series!=='drawn'){
        for(const i of find({query:item.originalName,style:'drawn'}))push(i.id);
      }
      for(const i of items){
        if(ids.size>=limit)break;
        if(i.category===item.category&&i.series===item.series)push(i.id);
      }
      for(const i of items){
        if(ids.size>=limit)break;
        if(i.category===item.category)push(i.id);
      }
      return [...ids].slice(0,limit).map(id=>byId.get(id));
    }
    return {find,byId,related};
  }
  function storage(kind,byId,max){
    const name='ExperiVisualization.library.'+kind+'.v1';
    let data=[];
    function read(){
      try{
        const list=JSON.parse(localStorage.getItem(name)||'[]');
        if(Array.isArray(list))data=[...new Set(list.filter(id=>byId.has(id)))].slice(0,max);
      }catch{/* Browser storage may be disabled. */}
    }
    function save(list){
      data=list;
      try{localStorage.setItem(name,JSON.stringify(data));return true}
      catch{return false}
    }
    read();
    return {read,ids:()=>data.slice(),has:id=>data.includes(id),
      toggle:id=>{if(!byId.has(id))return false;return save(data.includes(id)?data.filter(v=>v!==id):[id,...data].slice(0,max))},
      touch:id=>byId.has(id)&&save([id,...data.filter(v=>v!==id)].slice(0,max)),clear:()=>save([])};
  }
  const toneOK=s=>typeof s==='string'&&/^#[a-f\d]{6}$/i.test(s);
  function tint(source,tone){
    if(!toneOK(tone))return source;
    const hue=tone.slice(1).match(/../g).map(s=>parseInt(s,16));
    const colour=v=>{
      const raw=v.slice(1);
      const parts=(raw.length===3?raw.split('').map(c=>c+c):raw.match(/../g)).map(s=>parseInt(s,16));
      const light=(Math.max(...parts)+Math.min(...parts))/510;
      if(light>.985)return v;
      const w=Math.max(0,(light-.44)/.56);
      const m=light<.44?.4+light*1.36:1;
      return '#'+hue.map(c=>Math.round(c*m*(1-w)+255*w).toString(16).padStart(2,'0')).join('');
    };
    return source.replace(/((?:\bfill|\bstroke|\bstop-color|flood-color)\s*(?:=\s*["']|:\s*))(#[a-f\d]{3}(?:[a-f\d]{3})?|black|currentColor)(?=[\s"';}])/gi,
      (_,head,v)=>head+colour(v.startsWith('#')?v:'#333333'));
  }
  function credit(catalog,list,modified=new Set()){
    const used=new Set(),terms=new Set(),lines=[];
    for(const i of list){
      if(used.has(i.id))continue;
      used.add(i.id);
      if(i.noticeKey)terms.add(i.noticeKey);
      lines.push([i.originalName,i.name!==i.originalName?i.name:'',i.author,i.authorUrl,label(i),i.license,
        i.licenseUrl,i.url,i.collection==='Reactome'?'https://reactome.org/icon-lib':null,i.modification,
        modified.has(i.id)?'Adapted in ExperiVisualization (colour or orientation).':''].filter(Boolean).join(' · '));
    }
    for(const k of terms)if(catalog.licenseTexts[k])lines.push('\n'+(k==='reactome'?'Reactome repository LICENSE\n':'')+catalog.licenseTexts[k]);
    return lines.join('\n');
  }
  return {normalize,compact,label,series,sets,swatches,index,storage,toneOK,tint,credit};
});

/* The offline studio resolves the same files via compressed catalog bundles.
   Scripts are only read from the local package, never from user input. */
if(typeof document!=='undefined'){
  (()=>{
    const base=new URL('./',document.currentScript.src),bundles=new Map();
    async function load(i){
      if(location.protocol!=='file:'){
        const response=await fetch(new URL(i.svg,base));
        if(!response.ok)throw Error('未能读取 '+i.name+'。');
        return new Blob([await response.arrayBuffer()],{type:'image/svg+xml'});
      }
      if(!globalThis.ExperiElementSVGs?.[i.id]&&!globalThis.ExperiElementGzip?.[i.id]){
        if(!/^data\/\d+\.js$/.test(i.bundle))throw Error('离线素材路径无效。');
        const src=new URL(i.bundle,base).href;
        if(!bundles.has(src))bundles.set(src,new Promise((ok,bad)=>{
          const script=document.createElement('script');script.src=src;
          script.onload=ok;script.onerror=()=>{bundles.delete(src);bad(Error('无法读取离线素材包，请完整解压后再试。'))};
          document.head.append(script);
        }));
        await bundles.get(src);
      }
      const source=globalThis.ExperiElementSVGs?.[i.id];
      if(source)return new Blob([source],{type:'image/svg+xml'});
      const packed=globalThis.ExperiElementGzip?.[i.id];
      if(!packed||!globalThis.DecompressionStream)throw Error('当前浏览器无法解压这件素材。');
      const bytes=Uint8Array.from(atob(packed),s=>s.charCodeAt(0));
      const stream=new Blob([bytes]).stream().pipeThrough(new DecompressionStream('gzip'));
      return new Blob([await new Response(stream).arrayBuffer()],{type:'image/svg+xml'});
    }
    const download=(name,file)=>{
      const link=document.createElement('a'),url=URL.createObjectURL(file);
      link.href=url;link.download=name;link.click();setTimeout(()=>URL.revokeObjectURL(url),30000);
    };
    const asURL=blob=>new Promise((ok,bad)=>{
      const reader=new FileReader();reader.onload=()=>ok(reader.result);reader.onerror=()=>bad(Error('图片读取失败。'));
      reader.readAsDataURL(blob);
    });
    const toPNG=async(blob,width,height)=>{
      const url=URL.createObjectURL(blob);
      const image=new Image();
      try{
        image.src=url;await image.decode();
        const canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;
        const ctx=canvas.getContext('2d');ctx.drawImage(image,0,0,width,height);
        return await new Promise((ok,bad)=>canvas.toBlob(out=>out?ok(out):bad(Error('图片导出失败。')),'image/png'));
      }finally{URL.revokeObjectURL(url)}
    };
    Object.assign(globalThis.ExperiArtwork,{base,load,download,asURL,toPNG});
  })();
}

/* Shared selection format. Only registered artwork IDs and six-digit swatches
   cross pages. The composition and free-text labels stay in this tab. */
if(typeof document!=='undefined'){
  (()=>{
    const A=globalThis.ExperiArtwork,limit=30;
    function artUrl(i){return new URL(i.svg,A.base).href}
    function listURL(rows){
      if(rows.length===1){
        const [i,tone]=rows[0];
        return 'compose.html?add='+encodeURIComponent(i.id)+(tone?'&tone='+encodeURIComponent(tone):'');
      }
      return 'compose.html#pick='+rows.map(([i,tone])=>i.id+(tone?'~'+tone.slice(1):'')).join(',');
    }
    function parseList(text,byId){
      if(!text||text.length>12000)return [];
      const seen=new Set(),list=[];
      for(const part of text.split(',')){
        const [id,tint,...rest]=part.split('~'),color=tint===undefined?'':'#'+tint;
        if(rest.length||!byId.has(id)||seen.has(id)||(color&&!A.toneOK(color))||list.length>=limit)return [];
        seen.add(id);list.push([byId.get(id),color]);
      }
      return list;
    }
    async function artwork(i,tone='',source=null){
      const blob=source||await A.load(i);
      if(!tone)return blob;
      if(!A.toneOK(tone))throw Error('无效颜色');
      if(blob.size>6500000)throw Error('这张素材较大，请保留原色或换用更小的插图。');
      const raw=await blob.text(),changed=A.tint(raw,tone);
      if(changed===raw)throw Error('这张插图没有可替换的纯色，请保留原色。');
      return new Blob([changed],{type:'image/svg+xml'});
    }
    function palette(node,onPick){
      for(const [hex,name] of [['','原色'],...A.swatches]){
        const button=document.createElement('button');
        button.type='button';button.title=name;button.setAttribute('aria-label',name);
        button.className='ev-pigment';
        button.dataset.tone=hex;
        if(hex)button.style.setProperty('--pigment',hex);
        button.onclick=()=>onPick(hex);node.append(button);
      }
      const custom=document.createElement('input');
      custom.type='color';custom.className='ev-custom';custom.title='自选颜色';
      custom.setAttribute('aria-label','自选颜色');custom.value='#216775';
      custom.onchange=()=>onPick(custom.value);node.append(custom);
      return tone=>{
        node.querySelectorAll('button[data-tone]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.tone===(tone||''))));
        if(tone)custom.value=tone;
      };
    }
    const svgBlob=text=>new Blob([text],{type:'image/svg+xml'});
    function pixelSize(item,max=2048){
      const [,,width,height]=String(item.viewBox||'').trim().split(/[,\s]+/).map(Number);
      const dim=width>0&&height>0&&Number.isFinite(width+height)?[width,height]:[1,1];
      return dim.map(v=>Math.max(1,Math.round(v*max/Math.max(...dim))));
    }
    Object.assign(A,{artUrl,listURL,parseList,artwork,palette,limit,svgBlob,pixelSize});
  })();
}
