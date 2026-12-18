'use strict';
(() => {
  const el = name => document.getElementById('gel-' + name);
  const canvas = el('canvas');
  const status = message => { el('status').textContent = message; };
  let image, source, lanes = [], selected = null, dirty = false, loading = 0;
  let pending=null, locating=null, isDemo=false, importId=0;
  const sorted = () => [...lanes].sort((a,b)=>a.x-b.x);
  const order = lane => sorted().indexOf(lane)+1;
  const clamp = n => Math.min(100,Math.max(0,n));
  const mayReplace = () => !dirty || confirm('替换当前标注？需要保留时请先保存 JSON。');
  const blobFrom = c => new Promise((resolve,reject)=>c.toBlob(blob=>blob ? resolve(blob) : reject(Error('图像导出失败。')),'image/png'));
  function download(blob,suffix) {
    const url = URL.createObjectURL(blob), link = document.createElement('a');
    link.href = url; link.download = source.name.replace(/\.[^.]+$/,'') + suffix; link.click();
    setTimeout(()=>URL.revokeObjectURL(url),30000);
  }
  function paint(target,width,legend) {
    const ratio = width/image.naturalWidth, height = Math.round(image.naturalHeight*ratio);
    const font = Math.max(12,Math.round(width/65)), top = font*2;
    const line = Math.ceil(font*1.65), list = sorted();
    const ctx = target.getContext('2d');
    ctx.font = font + 'px sans-serif';
    const lines = [];
    if (legend) list.forEach((lane,i)=>{
      let text = '';
      for (const char of (i+1)+'　'+lane.kind+'　'+lane.label) {
        if (text && ctx.measureText(text+char).width > width-font*2) {lines.push(text);text='';}
        text += char;
      }
      lines.push(text);
    });
    target.width = width; target.height = top+height+(legend ? (lines.length+1)*line : 0);
    ctx.fillStyle='#fff';ctx.fillRect(0,0,target.width,target.height);ctx.drawImage(image,0,top,width,height);
    ctx.textAlign='center';ctx.font='bold '+font+'px sans-serif';
    list.forEach((lane,i)=>{
      const x = lane.x*width/100;
      ctx.fillStyle = !legend && lane===selected ? '#b04632' : '#174c54';
      ctx.fillText(String(i+1),Math.min(width-font/2,Math.max(font/2,x)),font);
      ctx.fillRect(Math.min(width-2,Math.max(0,x-1)),font+3,2,top-font-3);
    });
    ctx.font=font+'px sans-serif';ctx.textAlign='left';ctx.fillStyle='#173f43';
    lines.forEach((text,i)=>ctx.fillText(text,font,top+height+(i+1)*line));
  }
  function render() {
    const list = sorted();
    el('lanes').replaceChildren(...list.map((lane,i)=>new Option((i+1)+' · '+lane.label,String(lanes.indexOf(lane)))));
    if (selected) el('lanes').value=String(lanes.indexOf(selected));
    for (const key of ['lanes','label','kind','x','remove']) el(key).disabled=!selected;
    el('label').value=selected?.label || '';el('kind').value=selected?.kind || '样品';el('x').value=selected?.x ?? '';
    el('note').disabled=el('json').disabled=el('png').disabled=!lanes.length;
    paint(canvas,Math.min(1100,Math.max(400,image.naturalWidth)),false);
  }
  function add(x) {
    if(lanes.length>=96) return status('最多可标注 96 条泳道。');
    keepLanes();selected={x:Math.round(clamp(x)*10)/10,label:'泳道 '+(lanes.length+1),kind:'样品'};
    lanes.push(selected);dirty=true;render();el('label').focus();el('label').select();
  }
  async function open(file,demo=false) {
    const serial=++loading;
    if (!mayReplace()) return;
    let url;
    try {
      if(file.size>48*1024*1024 || !['image/png','image/jpeg'].includes(file.type)) throw Error('请选择 48 MB 以内的 PNG 或 JPEG。');
      const picture=new Image();url=URL.createObjectURL(file);picture.src=url;await picture.decode();
      if(picture.naturalWidth*picture.naturalHeight>24000000 || Math.max(picture.naturalWidth,picture.naturalHeight)>12000) throw Error('图像过大，请选择较小的显示副本。');
      const bytes=await crypto.subtle.digest('SHA-256',await file.arrayBuffer());
      if(serial!==loading) return;
      source={name:file.name,sha256:Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('')};
      image=picture;lanes=[];selected=null;dirty=false;isDemo=demo;
      el('name').textContent=file.name;el('work').hidden=false;previous=null;el('undo').disabled=true;
      el('names').value='';el('count').value=5;
      el('first').value=demo?11.8:10;el('last').value=demo?88:90;
      setLocator(null);render();preview();status('原图已打开。');
      if(pending&&!applySaved(pending))status('此图与待恢复的标注指纹不符，未载入泳道。请重新选择正确原图。');
    } catch(error){status(error.message);}
    finally {if(url) URL.revokeObjectURL(url);}
  }
  el('image').onchange=e=>{const f=e.target.files[0];e.target.value='';if(f) open(f);};
  const snapshot=()=>lanes.map(l=>({...l}));
  let previous=null;
  function keepLanes(){
    previous=snapshot();el('undo').disabled=false;
  }
  el('undo').onclick=()=>{
    if(!previous)return;
    lanes=previous;previous=null;el('undo').disabled=true;
    selected=sorted()[0]||null;dirty=true;render();status('已撤销最近一次泳道增删或批量布置。');
  };
  function batch(){
    const a=el('first').valueAsNumber,b=el('last').valueAsNumber,n=el('count').valueAsNumber;
    if(![a,b].every(Number.isFinite)||a<0||b>100||a>=b)throw Error('请从左到右给出首末中心位置，范围为 0 到 100%。');
    if(!Number.isInteger(n)||n<2||n>96)throw Error('泳道数应为 2 至 96 的整数。');
    if((b-a)/(n-1)<.1-1e-8)throw Error('泳道间距不足 0.1%，请检查首末位置。');
    const text=el('names').value.trim();
    const names=text?text.split(/\r?\n/).map(x=>x.trim()):[];
    if(names.length&&names.length!==n)throw Error('共输入 '+names.length+' 行名称，请与 '+n+' 条泳道一一对应。');
    if(names.some(x=>!x||x.length>80))throw Error('请补齐空行，每个名称最多 80 字。');
    return Array.from({length:n},(_,i)=>({
      x:Math.round(10*(a+(b-a)*i/(n-1)))/10,
      label:names[i]||'泳道 '+(i+1),kind:'样品'
    }));
  }
  function preview(){
    try{
      const draft=batch();el('apply').disabled=false;
      el('summary').textContent=draft.length+' 条 · 中心间隔 '+(image.naturalWidth*(draft.at(-1).x-draft[0].x)/100/(draft.length-1)).toFixed(1)+' px。请逐条核对，泳道类型默认均为样品。';
    }catch(e){el('summary').textContent=e.message;el('apply').disabled=true}
  }
  for(const k of ['first','last','count','names'])el(k).oninput=preview;
  canvas.addEventListener('click',e=>{
    if(!locating)return;
    e.stopImmediatePropagation();
    const b=canvas.getBoundingClientRect();
    const x=Math.round(clamp(100*(e.clientX-b.left)/b.width)*10)/10;
    el(locating).value=x;
    const first=locating==='first';
    setLocator(first?'last':null);preview();
  },true);
  function setLocator(which){
    locating=which;canvas.style.cursor=which?'crosshair':'';
    el('pick').textContent=which?'取消拾取':'在原图点首末两条泳道';
    el('prompt').textContent=which?'请点击'+(which==='first'?'最左':'最右')+'侧泳道中心。':'点击胶图中的泳道中心可添加标注，也可以在右侧修改百分比。';
  }
  el('pick').onclick=()=>setLocator(locating?null:'first');
  el('bulk').ontoggle=()=>{if(!el('bulk').open)setLocator(null);else preview()};
  el('apply').onclick=()=>{
    try{
      const draft=batch();
      if(lanes.length&&!confirm('将用新标注替换当前 '+lanes.length+' 条泳道，可撤销本次布置。继续吗？'))return;
      keepLanes();setLocator(null);lanes=draft;selected=lanes[0];dirty=true;render();
      status('已等距放置 '+draft.length+' 条泳道。请对照图像微调位置并核对样品名和类型。');
    }catch(e){status(e.message)}
  };
  const manifest=()=>({format:'ExperiImage.gel.v1',source,lanes:sorted(),...(isDemo?{example:'bands-1'}:{})});
  if(window.ExperiRecord){
    el('note').hidden=false;
    el('note').onclick=()=>{
      if(!lanes.length)return;
      const lines=[isDemo?'教学胶图 · 合成数据':'原图　'+source.name,'原图 SHA-256　'+source.sha256,
        ...sorted().map((l,i)=>(i+1)+'　'+l.label+' · '+l.kind+' · '+l.x+'%'),
        '标注文件不含图像像素。再次打开时会核对原图指纹。'];
      window.ExperiRecord.capture({tool:'ExperiImage',title:'胶图 · '+source.name,context:lines.join('\n'),
        source:'image/gel.html',preview:()=>{const c=document.createElement('canvas');paint(c,Math.min(1200,Math.max(400,image.naturalWidth)),true);return c},assets:[{name:'ExperiImage-gel.json',text:JSON.stringify(manifest())}]});
    };
  }
  function applySaved(data){
    if(!source||data.source.sha256!==source.sha256)return false;
    if(!mayReplace())return true;
    keepLanes();
    lanes=data.lanes.map(({x,label,kind})=>({x,label,kind}));
    selected=sorted()[0]||null;dirty=false;pending=null;render();
    status('已按原图指纹恢复 '+lanes.length+' 条泳道。');return true;
  }

  el('demo').onclick=async()=>{
    const c=document.createElement('canvas');c.width=640;c.height=300;const g=c.getContext('2d');
    g.fillStyle='#1c2427';g.fillRect(0,0,640,300);g.fillStyle='#d3dedd';
    [[42,75,102,145,185,231],[102,185],[145],[102,231],[185]].forEach((bands,i)=>bands.forEach(y=>g.fillRect(48+i*122,y,55,5)));
    await open(new File([await blobFrom(c)],'示例胶图.png',{type:'image/png'}),true);
  };
  canvas.onclick=e=>{const b=canvas.getBoundingClientRect();add((e.clientX-b.left)/b.width*100);};
  el('add').onclick=()=>add(selected ? Math.min(selected.x+8,100) : 50);
  el('lanes').onchange=e=>{selected=lanes[Number(e.target.value)];render();};
  el('kind').onchange=e=>{selected.kind=e.target.value;dirty=true;render();};
  el('label').oninput=e=>{selected.label=e.target.value;dirty=true;el('lanes').selectedOptions[0].textContent=order(selected)+' · '+selected.label;};
  el('x').onchange=e=>{if(e.target.value!=='' && Number.isFinite(e.target.valueAsNumber)){selected.x=Math.round(clamp(e.target.valueAsNumber)*10)/10;dirty=true;}render();};
  el('remove').onclick=()=>{keepLanes();lanes=lanes.filter(lane=>lane!==selected);selected=sorted()[0] || null;dirty=true;render();};
  el('json').onclick=()=>{download(new Blob([JSON.stringify(manifest(),null,2)],{type:'application/json'}),'-泳道.json');dirty=false;status('已导出标注 JSON。');};
  el('png').onclick=async()=>{try{const c=document.createElement('canvas');paint(c,Math.max(400,image.naturalWidth),true);download(await blobFrom(c),'-标注.png');status('已导出带编号和泳道图例的 PNG。');}catch(error){status(error.message);}};
  el('open').onchange=async e=>{
    const f=e.target.files[0];e.target.value='';if(!f)return;
    const ticket=++importId;
    try {
      if(f.size>100000) throw Error('标注文件过大。');
      const data=JSON.parse(await f.text());
      if(ticket!==importId)return;
      if(data?.format!=='ExperiImage.gel.v1'||!/^[0-9a-f]{64}$/.test(data.source?.sha256||''))throw Error('标注缺少有效的原图指纹。');
      if(!Array.isArray(data.lanes)||data.lanes.length>96||!data.lanes.every(v=>v && Number.isFinite(v.x)&&v.x>=0&&v.x<=100&&typeof v.label==='string'&&v.label.length<=80&&['样品','Marker','对照'].includes(v.kind))) throw Error('泳道记录无效。');
      if(applySaved(data))return;
      if(source)throw Error('标注与当前原图指纹不匹配，原标注保留。');
      pending=data;
      if(data.example==='bands-1')await el('demo').onclick();
      else status('已读取 '+data.lanes.length+' 条标注。请打开对应的原图，指纹一致后才会恢复。');
    }catch(error){status(error.message);}
  };
})();