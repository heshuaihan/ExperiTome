'use strict';

(() => {
  const el = id => document.getElementById(id);
  const editor = el('design-editor');
  if (!editor) return;
  const svgNS = 'http://www.w3.org/2000/svg';
  const stages = [
    {key:'worm', name:'线虫', label:'线虫模型'},
    {key:'neuron', name:'神经元', label:'神经元 TurboID 标记'},
    {key:'beads', name:'磁珠', label:'链霉亲和素富集'},
    {key:'mass', name:'质谱仪', label:'LC–MS/MS 检测'},
  ];
  const ink = '#24484b', teal = '#377f80', accent = '#934263';
  const credit = 'ExperiTome · Shuaihan He. Original vector illustrations, CC BY 4.0. https://creativecommons.org/licenses/by/4.0/';
  const source = 'ExperiProtocol PROT-TURBOID-001 v0.2. https://heshuaihan.github.io/ExperiTome/protocols/turboid/PROT-TURBOID-001_TurboID链霉亲和素富集质谱.html';
  const schema = 'ExperiVisualization.TurboID.v1';
  const fresh = () => ({
    title:'线虫神经元 TurboID 实验设计', groups:['实验组','对照组'], days:['D1','D15'],
    stages:stages.map(stage => ({key:stage.key, label:stage.label, visible:true})),
  });
  // Each original illustration uses a local 180 × 108 coordinate system.
  const icons = {
    worm: `<path d="M10 74C30 75 34 55 46 32 55 16 72 14 86 21c18 9 18 34 32 46 12 10 30 8 42-7l9-13c2-3 5-3 3 1-6 22-24 39-44 36-25-2-35-24-45-42-7-14-20-16-28-4-9 13-13 32-30 38-7 2-12 1-15-2z" fill="#d6e9db" stroke="#3d7061" stroke-width="2.8"/><path d="M22 73c17-6 18-19 29-36 9-14 22-17 33-6 12 13 17 35 34 45 17 9 34 0 44-13" fill="none" stroke="#83ac76" stroke-width="3.5"/><path d="M51 37c9-14 20-16 29-10m20 34c5 9 13 17 22 19" fill="none" stroke="#f7f9e5" stroke-width="3"/><ellipse cx="156" cy="69" rx="2.9" ry="1.7" transform="rotate(-39 156 69)" fill="#467f73"/>`,
    neuron: `<g fill="none" stroke="#427f7e" stroke-width="3"><path d="M53 54C44 44 43 32 39 20m5 14c-7-2-16-5-22-12m19 1 6-11M51 55c-13 0-24-5-36-11m13 6-10 4M52 60C44 74 30 78 18 81m15-5-8 12m21-16c1 6-1 12-4 17M55 49l7-19-1-12m1 16 10-10"/></g><path d="M43 51c7 2 11-2 14-10-1 10 3 13 11 16-8 1-12 6-13 13-3-7-7-11-15-13l9-2z" fill="#7ab6ab" stroke="#346966" stroke-width="2.4"/><circle cx="54" cy="55" r="3.8" fill="#326363"/><path d="M64 57c21 0 27 12 44 12 15 0 24-4 36-11m-17 9c9 3 17 10 24 11m-13-16c8-1 13 0 20-3m-17 1c8-7 10-14 18-18" fill="none" stroke="#4c8986" stroke-width="3.6"/><g fill="#d48c58" stroke="#9d613e" stroke-width="1.4"><circle cx="158" cy="42" r="3.2"/><circle cx="159" cy="59" r="3.2"/><circle cx="152" cy="79" r="3.2"/></g>`,
    beads: `<path d="m31 39 11-8 17 24c6 8 15 10 23 4 8-5 9-15 3-23L68 13l11-8 17 24c11 15 8 34-7 45-15 11-34 7-45-8z" fill="#69879c" stroke="#37586c" stroke-width="2.5"/><path d="m31 39 11-8 7 10-10 8zM68 13l11-8 7 10-11 8z" fill="#e8a080" stroke="#9c624c" stroke-width="2"/><g fill="#dce9e5" stroke="#427977" stroke-width="2.6"><circle cx="114" cy="52" r="11"/><circle cx="133" cy="71" r="12"/><circle cx="103" cy="84" r="9"/><circle cx="148" cy="46" r="7"/></g><g stroke="#aa6345" stroke-width="2.5" fill="none"><path d="m110 41-2-6-5-2m6 2 3-5M144 69l7-2 4 3m-4-3 3-5M95 80l-5-4-4 2m4-2-1-5"/></g><g fill="#609b91"><circle cx="114" cy="52" r="3"/><circle cx="133" cy="71" r="3.3"/><circle cx="103" cy="84" r="2.3"/></g>`,
    mass: `<path d="M14 88h153" stroke="#c0cfcc" stroke-width="2"/><rect x="17" y="36" width="34" height="48" rx="3" fill="#d9e5e2" stroke="#486b70" stroke-width="2.5"/><path d="M21 44h25m-25 8h25m-25 8h25" stroke="#91aaa9" stroke-width="2.2"/><circle cx="40" cy="74" r="2.5" fill="#d98a59"/><path d="M48 38c3-14 15-18 21-11" fill="none" stroke="#637e82" stroke-width="2"/><rect x="58" y="23" width="101" height="61" rx="5" fill="#d8e5e4" stroke="#48696c" stroke-width="2.8"/><path d="M59 70h99m-67-46v45" fill="none" stroke="#8aa7a6" stroke-width="2"/><rect x="67" y="36" width="15" height="16" rx="2" fill="#fbfcfa" stroke="#93aaa9"/><rect x="98" y="32" width="53" height="30" rx="2" fill="#fafbf4" stroke="#92aba6"/><path d="M102 56h7v-6 6h5V44v12h6V39v17h5V47v9h7V43v13h5v-7 7h10" fill="none" stroke="#b76c48" stroke-width="1.7"/><path d="M66 78h14m60 0h10" stroke="#718d90" stroke-width="2.4"/>`,
  };

  function add(parent, tag, attrs={}, content) {
    const node = document.createElementNS(svgNS, tag);
    for (const [key,value] of Object.entries(attrs)) node.setAttribute(key, value);
    if (content !== undefined) node.textContent = content;
    parent.append(node);
    return node;
  }
  function label(parent, x, y, value, size, attrs={}) {
    return add(parent,'text',{x,y,fill:ink,'font-size':size,...attrs},value);
  }
  function fit(node, available) {
    // Full-width CJK and Latin text have different average advances.
    const size = Number(node.getAttribute('font-size'));
    const units = [...node.textContent].reduce((sum,c)=>sum+(/[^\u0000-\u00ff]/.test(c) ? 1 : .62),0);
    if (size * units > available) {
      node.setAttribute('textLength', available);
      node.setAttribute('lengthAdjust','spacingAndGlyphs');
    }
  }
  function artwork(parent,key,x,y,scale=1) {
    const g=add(parent,'g',{id:'art-'+key,transform:`translate(${x} ${y}) scale(${scale})`,'stroke-linecap':'round','stroke-linejoin':'round'});
    // Only the four fixed illustrations above supply markup. Editable strings use textContent.
    g.innerHTML=icons[key];
    return g;
  }
  function track(parent,id,heading,values,y,timeline) {
    if (!values.length) return;
    const g=add(parent,'g',{id});
    label(g,40,y+21,heading,18,{'font-weight':650});
    const start=180, gap=16, width=Math.min(199,(910-gap*(values.length-1))/values.length);
    if (timeline && values.length > 1) {
      add(g,'line',{x1:start+width/2,y1:y+17,x2:start+(width+gap)*(values.length-1)+width/2,y2:y+17,stroke:'#8caeaa','stroke-width':2});
    }
    values.forEach((value,i)=>{
      const x=start+i*(width+gap);
      add(g,'rect',{x,y,width,height:34,rx:timeline?17:6,fill:timeline?'#fff7eb':'#edf5f1',stroke:timeline?'#c99662':'#98bab1'});
      fit(label(g,x+width/2,y+23,value,16,{'text-anchor':'middle'}),width-14);
    });
  }
  function workflow(parent,list,y) {
    const layer=add(parent,'g',{id:'workflow'});
    const start=40, span=1040, gap=36, cell=(span-gap*(list.length-1))/list.length;
    list.forEach((stage,i)=>{
      const x=start+i*(cell+gap), cx=x+cell/2;
      const g=add(layer,'g',{id:'stage-'+stage.key});
      add(g,'rect',{x,y,width:cell,height:169,rx:12,fill:i%2===0?'#f1f6f2':'#faf5ed',stroke:'#bfd1ca','stroke-width':1.4});
      artwork(g,stage.key,cx-90,y+12);
      fit(label(g,cx,y+145,stage.label,20,{'font-weight':650,'text-anchor':'middle'}),cell-17);
      if (i < list.length-1) {
        const ax=x+cell+5, ay=y+83;
        add(layer,'path',{d:`M${ax} ${ay}h24m-6-5 6 5-6 5`,fill:'none',stroke:teal,'stroke-width':2.6,'stroke-linecap':'round','stroke-linejoin':'round'});
      }
    });
  }
  function diagram(state,mode) {
    const full=mode==='full', flow=mode==='workflow', individual=!full&&!flow;
    const fullHeight=290+(state.groups.length?50:0)+(state.days.length?50:0);
    const w=individual?200:1120, h=individual?128:full?fullHeight:220;
    const svg=document.createElementNS(svgNS,'svg');
    svg.setAttribute('viewBox',`0 0 ${w} ${h}`); svg.setAttribute('width',w); svg.setAttribute('height',h);
    svg.setAttribute('role','img'); svg.setAttribute('aria-labelledby','diagram-title');
    svg.setAttribute('font-family','Arial, Microsoft YaHei, Noto Sans CJK SC, sans-serif');
    const displayTitle= individual ? stages.find(s=>s.key===mode).name : flow ? '实验流程' : state.title;
    add(svg,'title',{id:'diagram-title'},displayTitle);
    add(svg,'desc',{},credit+' '+source);
    let design;
    if (full) design=state;
    if (flow) design={title:'实验流程',groups:[],days:[],stages:state.stages.filter(s=>s.visible)};
    add(svg,'metadata',{id:'experivisualization-design'},JSON.stringify({schema,mode,design}));
    if (individual) {artwork(svg,mode,10,10);return svg;}
    add(svg,'rect',{width:w,height:h,fill:'white'});
    const visible=state.stages.filter(s=>s.visible);
    if (flow) {workflow(svg,visible,24);return svg;}
    const heading=add(svg,'g',{id:'heading'});
    add(heading,'rect',{x:40,y:25,width:7,height:31,rx:3,fill:accent});
    fit(label(heading,60,52,state.title,30,{'font-weight':700}),1020);
    let y=80;
    if (state.groups.length) {track(svg,'groups','实验分组',state.groups,y,false);y+=50;}
    if (state.days.length) {track(svg,'sampling','采样日龄',state.days,y,true);y+=50;}
    workflow(svg,visible,y+12);
    return svg;
  }
  function valid(state) {
    const short=(s,max)=>typeof s==='string' && s.trim() && [...s].length<=max;
    if (!state || !short(state.title,54)) throw Error('请填写图标题，最多 54 个字符。');
    for(const [key,name] of [['groups','组别'],['days','采样日龄']]) {
      if(!Array.isArray(state[key])||state[key].length>6||state[key].some(s=>!short(s,28))) {
        throw Error(name+'最多 6 项，每项最多 28 个字符。');
      }
    }
    if(!Array.isArray(state.stages)||state.stages.length!==stages.length ||
       state.stages.some((s,i)=>!s||s.key!==stages[i].key||typeof s.visible!=='boolean'||!short(s.label,28))) {
      throw Error('每个实验环节需填写名称，最多 28 个字符。');
    }
    if(!state.stages.some(s=>s.visible)) throw Error('请至少保留一个可见环节。');
    return state;
  }
  const canvas=el('design-canvas'), mode=el('design-mode'), notice=el('design-status');
  function message(text,error=false) {
    notice.textContent=text; notice.dataset.error=String(error);
  }
  function setControls(state) {
    el('design-title').value=state.title;
    el('design-groups').value=state.groups.join('\n'); el('design-days').value=state.days.join('\n');
    for(const stage of state.stages) {
      el('show-'+stage.key).checked=stage.visible; el('label-'+stage.key).value=stage.label;
    }
  }
  function read() {
    const lines=id=>el(id).value.split(/\r?\n/).map(s=>s.trim()).filter(Boolean);
    return valid({title:el('design-title').value.trim(),groups:lines('design-groups'),days:lines('design-days'),
      stages:stages.map(s=>({key:s.key,label:el('label-'+s.key).value.trim(),visible:el('show-'+s.key).checked}))});
  }
  function refresh() {
    try {
      canvas.replaceChildren(diagram(read(),mode.value));
      el('design-save').disabled=false; message('');
    } catch(error) { canvas.replaceChildren(); el('design-save').disabled=true; message(error.message,true); }
  }
  for(const stage of stages) {
    const row=document.createElement('div');row.className='viz-row';
    const check=document.createElement('input');check.type='checkbox'; check.id='show-'+stage.key;
    const checkLabel=document.createElement('label');checkLabel.className='viz-toggle';checkLabel.htmlFor=check.id;
    checkLabel.append(check,stage.name);
    const text=document.createElement('input');text.type='text';text.maxLength=28; text.id='label-'+stage.key;
    text.setAttribute('aria-label',stage.name+'环节名称');
    row.append(checkLabel,text);el('design-stages').append(row);
  }
  editor.querySelector('.viz-form').addEventListener('input',refresh);
  mode.addEventListener('change',refresh);
  el('design-zoom').addEventListener('click',event=>{
    const zoomed=canvas.classList.toggle('viz-enlarged');
    event.currentTarget.setAttribute('aria-pressed',String(zoomed));
    event.currentTarget.textContent=zoomed?'适应画布':'放大预览';
    if (zoomed) canvas.setAttribute('tabindex','0');
    else { canvas.removeAttribute('tabindex'); canvas.scrollLeft=0; }
  });
  el('design-save').addEventListener('click',()=>{
    const drawing=canvas.querySelector('svg');if (!drawing) return;
    const xml=new XMLSerializer().serializeToString(drawing);
    const url=URL.createObjectURL(new Blob([xml],{type:'image/svg+xml;charset=utf-8'}));
    const a=document.createElement('a'); a.href=url; a.download='ExperiVisualization-TurboID-'+mode.value+'.svg';
    document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),2500);
    message('已导出 SVG。');
  });
  el('design-reset').addEventListener('click',()=>{
    setControls(fresh());mode.value='full';refresh();message('已恢复示例设计。');
  });
  el('design-open').addEventListener('click',()=>el('design-file').click());
  el('design-file').addEventListener('change',async event=>{
    const file=event.target.files[0]; if (!file) return;
    try {
      if (file.size>250000) throw Error('请选择本编辑器导出的 SVG。');
      const text=await file.text();
      if (/<!DOCTYPE|<!ENTITY/i.test(text)) throw Error('文件含不支持的 XML 声明。');
      const xml=new DOMParser().parseFromString(text,'image/svg+xml');
      const data=xml.querySelector('metadata[id="experivisualization-design"]');
      if (xml.querySelector('parsererror')||!data) throw Error('没有找到本编辑器的设计信息。');
      const saved=JSON.parse(data.textContent);
      if(saved.schema!==schema || ![...mode.options].some(o=>o.value===saved.mode)) throw Error('无法识别设计文件版本。');
      let state=fresh();
      if (saved.mode==='full') state=valid(saved.design);
      if (saved.mode==='workflow') {
        const parts=saved.design?.stages;
        if(!Array.isArray(parts) || !parts.length || parts.length>stages.length ||
           new Set(parts.map(s=>s?.key)).size!==parts.length ||
           parts.some(s=>!s?.visible || !stages.some(x=>x.key===s.key))) throw Error('流程环节记录有误。');
        state={...state,title:'实验流程',groups:[],days:[],stages:state.stages.map(s=>parts.find(p=>p.key===s.key)||{...s,visible:false})};
      }
      setControls(valid(state));mode.value=saved.mode;refresh();message('已重开设计。');
    } catch(error) {message('无法读取 SVG。'+error.message,true);}
    event.target.value='';
  });
  setControls(fresh());el('design-controls').hidden=false;refresh();
})();
