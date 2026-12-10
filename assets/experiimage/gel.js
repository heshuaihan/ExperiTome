'use strict';
(() => {
  const el = name => document.getElementById('gel-' + name);
  const canvas = el('canvas');
  const status = message => { el('status').textContent = message; };
  let image, source, lanes = [], selected = null, dirty = false, loading = 0;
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
    el('json').disabled=el('png').disabled=!lanes.length;
    paint(canvas,Math.min(1100,Math.max(400,image.naturalWidth)),false);
  }
  function add(x) {
    if(lanes.length>=96) return status('最多可标注 96 条泳道。');
    selected={x:Math.round(clamp(x)*10)/10,label:'泳道 '+(lanes.length+1),kind:'样品'};
    lanes.push(selected);dirty=true;render();el('label').focus();el('label').select();
  }
  async function open(file) {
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
      image=picture;lanes=[];selected=null;dirty=false;el('name').textContent=file.name;el('work').hidden=false;render();status('原图已打开。');
    } catch(error){status(error.message);}
    finally {if(url) URL.revokeObjectURL(url);}
  }
  el('image').onchange=e=>{const f=e.target.files[0];e.target.value='';if(f) open(f);};
  el('demo').onclick=async()=>{
    const c=document.createElement('canvas');c.width=640;c.height=300;const g=c.getContext('2d');
    g.fillStyle='#1c2427';g.fillRect(0,0,640,300);g.fillStyle='#d3dedd';
    [[42,75,102,145,185,231],[102,185],[145],[102,231],[185]].forEach((bands,i)=>bands.forEach(y=>g.fillRect(48+i*122,y,55,5)));
    await open(new File([await blobFrom(c)],'示例胶图.png',{type:'image/png'}));
  };
  canvas.onclick=e=>{const b=canvas.getBoundingClientRect();add((e.clientX-b.left)/b.width*100);};
  el('add').onclick=()=>add(selected ? Math.min(selected.x+8,100) : 50);
  el('lanes').onchange=e=>{selected=lanes[Number(e.target.value)];render();};
  el('kind').onchange=e=>{selected.kind=e.target.value;dirty=true;render();};
  el('label').oninput=e=>{selected.label=e.target.value;dirty=true;el('lanes').selectedOptions[0].textContent=order(selected)+' · '+selected.label;};
  el('x').onchange=e=>{if(e.target.value!=='' && Number.isFinite(e.target.valueAsNumber)){selected.x=Math.round(clamp(e.target.valueAsNumber)*10)/10;dirty=true;}render();};
  el('remove').onclick=()=>{lanes=lanes.filter(lane=>lane!==selected);selected=sorted()[0] || null;dirty=true;render();};
  el('json').onclick=()=>{download(new Blob([JSON.stringify({format:'ExperiImage.gel.v1',source,lanes:sorted()},null,2)],{type:'application/json'}),'-泳道.json');dirty=false;status('已导出标注 JSON。');};
  el('png').onclick=async()=>{try{const c=document.createElement('canvas');paint(c,Math.max(400,image.naturalWidth),true);download(await blobFrom(c),'-标注.png');status('已导出带编号和泳道图例的 PNG。');}catch(error){status(error.message);}};
  el('open').onchange=async e=>{
    const f=e.target.files[0];e.target.value='';if(!f)return;
    const original=source;
    try {
      if(f.size>100000) throw Error('标注文件过大。');
      const data=JSON.parse(await f.text());
      if(source!==original || data.format!=='ExperiImage.gel.v1' || data.source?.sha256!==source.sha256) throw Error('标注与当前原图指纹不匹配。');
      if(!Array.isArray(data.lanes)||data.lanes.length>96||!data.lanes.every(v=>v && Number.isFinite(v.x)&&v.x>=0&&v.x<=100&&typeof v.label==='string'&&v.label.length<=80&&['样品','Marker','对照'].includes(v.kind))) throw Error('泳道记录无效。');
      if(!mayReplace())return;
      lanes=data.lanes;selected=sorted()[0] || null;dirty=false;render();status('已按原图指纹恢复 '+lanes.length+' 条泳道。');
    }catch(error){status(error.message);}
  };
})();