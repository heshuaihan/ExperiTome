/* SPDX-License-Identifier: MIT */
(() => {
  'use strict';
  const P = window.ExperiImagePixels;
  const $ = id => document.getElementById(id);
  const rows = [];
  const fields = ['sample','batchId','group','status','category','count','diffuse','note','candidate','age','strain','primary'];
  const isFlag = key => key === 'candidate' || key === 'primary';
  const states = ['未判读','已判读','待复核','不可判'];
  const defaults = () => ({sample:'',batchId:'',group:'',status:'未判读',category:'',count:'',diffuse:'',note:'',candidate:false,age:'',strain:'',primary:false});
  let current = null, image = null, loading = 0, locked = false, dragStart = null;
  const canvas = $('canvas'), ctx = canvas.getContext('2d');
  const validCount = s => /^\d+$/.test(s) && Number.isSafeInteger(Number(s));
  const say = text => { $('message').textContent = text; };
  const finalCount = row => row.status === '已判读' && validCount(row.count) ? Number(row.count) : '';
  function makeRow(name, key, file, example) {
    return {name,key,file,example,...defaults(),channel:'G',roi:null,metrics:null,meta:null,error:''};
  }
  function matches(row) {
    const f = $('filter').value;
    if (f === '候选展示图') return row.candidate;
    if (f === '读取失败') return Boolean(row.error);
    return f === '全部图像' || row.status === f;
  }
  // Keep the image being edited in view until the reviewer explicitly navigates.
  const visible = () => rows.filter(row => row === current || matches(row));
  function queue() {
    const list = $('queue'), shown = visible(), i = shown.indexOf(current);
    list.replaceChildren();
    for (const row of shown) {
      const li = document.createElement('li'), btn = document.createElement('button');
      const name = document.createElement('span'), tag = document.createElement('small');
      name.textContent = row.name;
      tag.textContent = [row.status, row.error ? '读取失败' : '', row.roi ? 'ROI' : '', row.candidate ? '候选' : '', matches(row) ? '' : '仍在编辑'].filter(Boolean).join(' · ');
      btn.append(name,tag); btn.setAttribute('aria-current',String(row === current));
      btn.disabled = locked; btn.addEventListener('click',()=>select(row)); li.append(btn); list.append(li);
    }
    $('empty-queue').hidden = shown.length > 0;
    $('empty-queue').textContent = rows.length ? '当前筛选没有匹配图像。' : '添加图片，或先试用合成图。';
    $('total').textContent = shown.length === rows.length ? rows.length+' 张' : shown.length+' / '+rows.length+' 张';
    $('prev').disabled = locked || i <= 0;
    $('next').disabled = locked || i < 0 || i + 1 >= shown.length;
    $('phenotype').disabled = $('export').disabled = $('save').disabled = locked || !rows.length;
    for (const id of ['files','restore','example','filter']) $(id).disabled = locked;
  }
  function addFiles(files) {
    if (locked) return;
    const keys = new Set(rows.map(r=>r.key));
    let first = null, skipped = 0;
    for (const f of files) {
      const k = JSON.stringify([f.name,f.size,f.lastModified]);
      if (keys.has(k)) { skipped++; continue; }
      keys.add(k);
      const row = makeRow(f.name,k,f,null);
      rows.push(row); first ||= row;
    }
    $('filter').value = '全部图像';
    if (!current && first) select(first); else queue();
    say('队列共 '+rows.length+' 张。'+(skipped ? '已跳过 '+skipped+' 个同名、同大小且修改时间一致的文件。' : ''));
  }
  $('files').onchange = e => { addFiles(e.target.files); e.target.value=''; };
  document.addEventListener('dragover',e=>{if (e.dataTransfer.types.includes('Files')) e.preventDefault();});
  document.addEventListener('drop',e=>{
    if(!e.dataTransfer.files.length) return;
    e.preventDefault();addFiles(e.dataTransfer.files);
  });
  $('example').onclick = () => {
    let first;
    for (let i=0;i<3;i++) {
      const k = 'example-v1-'+i;
      let row = rows.find(r=>r.key===k);
      if (!row) {row = makeRow('合成练习 '+(i+1),k,null,i);rows.push(row);}
      first ||= row;
    }
    $('filter').value='全部图像';select(first);
    say('标定方块位于左上角。输入 X=0、Y=0、宽=2、高=2，平均强度应为 1,500。');
  };

  async function readImage(row) {
    if (row.example !== null) return P.synthetic(row.example);
    const f = row.file;
    if (f.size > 256*1024*1024) throw Error('文件超过 256 MiB，请导出目标平面。');
    const buf = await f.arrayBuffer(), b = new Uint8Array(buf), v = new DataView(buf);
    if ((b[0] === 73 && b[1] === 73) || (b[0] === 77 && b[1] === 77)) return P.decodeTiff(buf);
    const png = b.length >= 33 && [137,80,78,71,13,10,26,10].every((n,i)=>b[i]===n);
    const jpeg = b[0] === 255 && b[1] === 216 && b[2] === 255;
    if (!png && !jpeg) throw Error('未识别为 PNG、JPEG 或经典 TIFF。CZI 请从原文件导出目标通道与 Z 层。');
    if (png) {
      P.dimensions(v.getUint32(16),v.getUint32(20));
      if (b[24] > 8) throw Error('此 PNG 超过 8 位。请从原始数据导出未压缩 16 位单通道 TIFF 以保留强度。');
      for (let off=8; off+12<=b.length;) {
        const size = v.getUint32(off);
        if (off+12+size>b.length) throw Error('PNG 数据块不完整。');
        if (b[off+4]===97 && b[off+5]===99 && b[off+6]===84 && b[off+7]===76)
          throw Error('不支持动画 PNG，请先导出指定平面。');
        off += size+12;
      }
    } else {
      // Read the JPEG frame header before asking the browser to allocate its decoded raster.
      let off=2, found=false;
      while (off+3<b.length && b[off]===255) {
        while (b[off]===255) off++;
        const marker=b[off++];
        if (marker===0xda || marker===0xd9 || off+2>b.length) break;
        const len=v.getUint16(off);
        if (len<2 || off+len>b.length) break;
        if ([0xc0,0xc1,0xc2].includes(marker) && len>=8) {
          if (b[off+2]!==8) throw Error('仅支持 8 位 JPEG。');
          P.dimensions(v.getUint16(off+5),v.getUint16(off+3));found=true;break;
        }
        off+=len;
      }
      if (!found) throw Error('JPEG 的图幅或编码方式无法识别。');
    }
    const url = URL.createObjectURL(f);
    try {
      const picture = new Image(); picture.src = url; await picture.decode();
      const width=picture.naturalWidth, height=picture.naturalHeight;
      P.dimensions(width,height);
      const temp=document.createElement('canvas');temp.width=width;temp.height=height;
      const c=temp.getContext('2d',{willReadFrequently:true});
      c.drawImage(picture,0,0);
      return {width,height,bits:8,rgba:c.getImageData(0,0,width,height).data,source:(png?'PNG':'JPEG')+' 显示 RGB'};
    } finally {URL.revokeObjectURL(url);}
  }
  function meta(row, data) {
    row.meta={width:data.width,height:data.height,bits:data.bits,source:data.source,gray:Boolean(data.pixels)};
    row.error='';
    row.channel=data.pixels ? 'Gray' : ['R','G','B'].includes(row.channel) ? row.channel : 'G';
  }
  function paint() {
    if (!image) return;
    const {width,height,pixels}=image;
    canvas.width=width; canvas.height=height;
    const out=ctx.createImageData(width,height);
    if (pixels) {
      let lo=0, hi=2**image.bits-1;
      if ($('contrast').checked) {
        lo=Infinity;hi=-Infinity;
        for (const n of pixels) {lo=Math.min(lo,n);hi=Math.max(hi,n);}
        if (lo===hi) {lo=0;hi=2**image.bits-1;}
      }
      for (let i=0;i<pixels.length;i++) {
        const level=Math.round((pixels[i]-lo)*255/(hi-lo)), val=image.invert?255-level:level;
        out.data[4*i]=out.data[4*i+1]=out.data[4*i+2]=val;out.data[4*i+3]=255;
      }
    } else out.data.set(image.rgba);
    ctx.putImageData(out,0,0);fit();
  }
  function fit() {
    if (!image) return;
    const host=$('surface'), scale=Math.min((host.clientWidth-10)/image.width,(host.clientHeight-10)/image.height);
    $('stage').style.width=image.width*scale+'px';$('stage').style.height=image.height*scale+'px';
  }
  new ResizeObserver(fit).observe($('surface'));
  function outline(roi) {
    const el=$('outline');el.hidden=!roi||!image;
    if (el.hidden) return;
    Object.assign(el.style,{left:100*roi.x/image.width+'%',top:100*roi.y/image.height+'%',width:100*roi.w/image.width+'%',height:100*roi.h/image.height+'%'});
  }
  function displayMeasurement() {
    const roi=current?.roi, m=current?.metrics;
    ['x','y','w','h'].forEach(k=>$('r'+k).value=roi?.[k]??'');
    const format=n=>n==null?'—':n.toLocaleString('zh-CN',{maximumFractionDigits:3});
    $('n').textContent=format(m?.n);$('mean').textContent=format(m?.mean);
    $('range').textContent=m?.n ? format(m.min)+' / '+format(m.max) : '—';$('sum').textContent=format(m?.sum);
    $('batch').disabled=!roi||rows.length<2;$('clear-roi').disabled=!roi;outline(roi);
  }
  function showRecord() {
    $('record').disabled=!current||locked;
    for(const key of fields) {
      if(isFlag(key)) $(key).checked=Boolean(current?.[key]);
      else $(key).value=current?.[key]??'';
    }
  }
  async function select(row) {
    if(locked) return;
    const ticket=++loading;
    current=row;image=null;dragStart=null;
    $('stage').hidden=true;$('contrast-box').hidden=true;$('measurement').disabled=true;
    $('placeholder').hidden=false;$('placeholder').textContent=row?'正在读取图像…':'该筛选中没有图像。';
    $('image-title').textContent=row?.name||'图像判读工作台';$('info').textContent='';
    showRecord();displayMeasurement();queue();
    if(!row) return;
    try {
      const data=await readImage(row);
      if(ticket!==loading) return;
      image=data;meta(row,data);
      if(row.roi) row.metrics=P.measure(data,row.roi,row.channel);
      $('channel').value=row.channel;
      for(const opt of $('channel').options) opt.disabled=(opt.value==='Gray')!==Boolean(data.pixels);
      $('channel').disabled=Boolean(data.pixels);
      $('info').textContent=data.width+' × '+data.height+' px · '+data.source+' · '+data.bits+' 位';
      $('contrast-box').hidden=!data.pixels;$('placeholder').hidden=true;$('stage').hidden=false;
      $('measurement').disabled=false;paint();displayMeasurement();
    } catch(e) {
      if(ticket!==loading) return;
      image=null;row.error=e.message;$('stage').hidden=true;$('placeholder').hidden=false;$('placeholder').textContent=row.error;
      $('info').textContent='读取失败 · 文件保留在队列中';$('measurement').disabled=true;
    }
    queue();
  }
  const navigate=step=>{const list=visible(),i=list.indexOf(current);if(i>=0&&list[i+step])select(list[i+step]);};
  $('prev').onclick=()=>navigate(-1);$('next').onclick=()=>navigate(1);
  $('filter').onchange=()=>{if(!current||!matches(current)) select(rows.find(matches)||null);else queue();};
  document.addEventListener('keydown',e=>{
    if(locked||!$('phenotype-panel').hidden||e.ctrlKey||e.metaKey||e.altKey||e.shiftKey||e.target.closest('input,textarea,select,summary'))return;
    if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();navigate(e.key==='ArrowLeft'?-1:1);}
  });
  for(const key of fields) {
    $(key).addEventListener('input',()=>{
      if(!current) return;
      if(key==='count' && ($(key).validity.badInput || ($(key).value && !validCount($(key).value)))) {
        $(key).value='';say('点数只接受大于等于零的整数。');
      }
      if(key==='age' && $(key).value && !validCount($(key).value)) {
        $(key).value='';say('日龄请填大于等于零的整数天数。');
      }
      current[key]=isFlag(key)?$(key).checked:$(key).value;
      if(key==='status'||key==='candidate') queue();
    });
  }
  $('contrast').onchange=paint;
  function setRoi(roi) {
    current.roi=roi;current.metrics=roi?P.measure(image,roi,current.channel):null;
    displayMeasurement();queue();
    if(roi&&current.metrics.n===0) say('此区域没有完全不透明的像素。平均值、极值和总和留空。');
  }
  $('channel').onchange=()=>{if(!image)return;current.channel=$('channel').value;setRoi(current.roi);};
  $('apply-roi').onclick=()=>{
    const roi=Object.fromEntries(['x','y','w','h'].map(k=>[k,$('r'+k).valueAsNumber]));
    if(!P.roiValid(roi,image.width,image.height)){say('请输入图像范围内的整像素坐标和正数宽高。');return;}
    setRoi(roi);
  };
  $('clear-roi').onclick=()=>setRoi(null);
  function point(e) {
    const r=canvas.getBoundingClientRect();
    return {x:Math.max(0,Math.min(image.width-1,Math.floor((e.clientX-r.left)*image.width/r.width))),
            y:Math.max(0,Math.min(image.height-1,Math.floor((e.clientY-r.top)*image.height/r.height)))};
  }
  const rectangle=(a,b)=>({x:Math.min(a.x,b.x),y:Math.min(a.y,b.y),w:Math.abs(a.x-b.x)+1,h:Math.abs(a.y-b.y)+1});
  const stage=$('stage');
  stage.onpointerdown=e=>{if(!image||locked||e.button!==0||!e.isPrimary)return;stage.setPointerCapture(e.pointerId);dragStart=point(e);outline(rectangle(dragStart,dragStart));};
  stage.onpointermove=e=>{if(dragStart&&e.isPrimary)outline(rectangle(dragStart,point(e)));};
  stage.onpointerup=e=>{if(!dragStart||!e.isPrimary)return;const roi=rectangle(dragStart,point(e));dragStart=null;setRoi(roi);};
  stage.onpointercancel=()=>{dragStart=null;outline(current?.roi);};
  function lock(value) {
    locked=value;$('record').disabled=value||!current;$('measurement').disabled=value||!image;queue();
  }
  $('batch').onclick=async()=>{
    if(!current?.roi||!image||locked)return;
    const source=current, r=source.roi;
    let applied=0, kept=0, mismatch=0, failed=0;
    lock(true);
    try {
      for(const row of rows) {
        if(row===source)continue;
        if(row.roi){kept++;continue;}
        try {
          const data=await readImage(row);meta(row,data);
          if(data.width!==image.width||data.height!==image.height||data.bits!==image.bits||data.source!==image.source){mismatch++;continue;}
          row.channel=source.channel;row.roi={...r};row.metrics=P.measure(data,r,row.channel);applied++;
        } catch(e){row.error=e.message;failed++;}
      }
      say('批量 ROI 已应用 '+applied+' 张。保留已有 ROI '+kept+' 张，图幅或来源类型不同 '+mismatch+' 张，读取失败 '+failed+' 张。请逐张核对解剖位置。');
    } finally {lock(false);}
  };

  function download(filename,blob) {
    const link=document.createElement('a'),url=URL.createObjectURL(blob);
    link.href=url;link.download=filename;document.body.append(link);link.click();link.remove();
    setTimeout(()=>URL.revokeObjectURL(url),30000);
  }
  $('export').onclick=()=>{
    const header=['文件','独立样本或虫号','批次','组别盲码','判读状态','分类标签','最终点数','暂记点数','弥散信号','候选展示图','备注','读取状态','错误原因','图宽_px','图高_px','像素来源','测量位深','测量通道','ROI_x0','ROI_y0','ROI_宽','ROI_高','有效像素数','平均强度','最小值','最大值','强度总和'];
    header.push('日龄_天','品系','个体最终判读图');
    const data=rows.map(r=>{
      const m=r.meta, box=r.roi, v=r.metrics;
      return [r.name,r.sample,r.batchId,r.group,r.status,r.category,finalCount(r),r.status!=='已判读'&&validCount(r.count)?Number(r.count):'',r.diffuse,r.candidate?'是':'否',r.note,
        r.error?'读取失败':m?'已读取':'尚未读取',r.error,m?.width,m?.height,m?.source,m?.bits,m?r.channel:'',box?.x,box?.y,box?.w,box?.h,v?.n,v?.mean,v?.min,v?.max,v?.sum,r.age,r.strain,r.primary?'是':'否'];
    });
    download('ExperiImage-review.csv',new Blob([P.csv([header,...data])],{type:'text/csv;charset=utf-8'}));
    say('已导出 '+rows.length+' 行逐图记录。相同虫号的图像仍属于同一观测对象。');
  };
  function annotations() {
    return {format:'ExperiImage-1',records:rows.map(r=>Object.fromEntries(['key','name',...fields,'roi','channel'].map(k=>[k,r[k]])))};
  }
  let reviewPort;
  function closeSummary(row) {
    reviewPort?.close();reviewPort=null;
    $('phenotype-panel').hidden=true;document.body.classList.remove('in-phenotype');
    if(row){$('filter').value='全部图像';select(row);$('image-title').scrollIntoView({block:'center'});}
    else $('phenotype').focus();
  }
  $('close-phenotype').onclick=()=>closeSummary();
  $('phenotype').onclick=()=>{
    if(!rows.length||locked)return;
    const frame=$('phenotype-frame');
    $('phenotype-panel').hidden=false;document.body.classList.add('in-phenotype');
    frame.onload=()=>{
      reviewPort?.close();
      const channel=new MessageChannel();
      reviewPort=channel.port1;
      reviewPort.onmessage=({data})=>{
        if(data?.action!=='open-image')return;
        const row=rows.find(r=>r.key===data.key);
        if(row)closeSummary(row);
      };
      frame.contentWindow.postMessage({kind:'experiimage-review',doc:annotations()},location.protocol==='file:'?'*':location.origin,[channel.port2]);
    };
    frame.src='phenotype.html';$('close-phenotype').focus();
  };
  $('save').onclick=()=>{
    download('ExperiImage-annotations.json', new Blob([JSON.stringify(annotations(),null,2)],{type:'application/json'}));
    say('已保存标注。恢复时请先载入相同的图片，合成练习可用“载入合成图”重新生成。');
  };
  $('restore').onchange=async(e)=>{
    const file=e.target.files[0];e.target.value='';if(!file||locked)return;
    if(!rows.length){say('请先添加对应的原图，再载入 JSON 标注。');return;}
    lock(true);
    let restored=0, missing=0, existing=0, bad=0;
    try {
      if(file.size>16*1024*1024)throw Error('标注文件过大。');
      const doc=JSON.parse(await file.text());
      if(doc?.format!=='ExperiImage-1'||!Array.isArray(doc.records))throw Error('无法识别的标注文件。');
      const byKey=new Map(rows.map(r=>[r.key,r]));
      for(const entry of doc.records){
        const a={age:'',strain:'',primary:false,...entry};
        const row=byKey.get(a?.key);
        if(!row){missing++;continue;}
        if(row.roi||fields.some(k=>row[k]!==defaults()[k])){existing++;continue;}
        if(!states.includes(a.status)||fields.some(k=>isFlag(k)?typeof a[k]!=='boolean':typeof a[k]!=='string')||
           (a.count!==''&&!validCount(a.count))||(a.age!==''&&!validCount(a.age))||!['','有','无','不确定'].includes(a.diffuse)){bad++;continue;}
        let metrics=null;
        if(a.roi){
          try{
            const data=await readImage(row);
            if(!P.roiValid(a.roi,data.width,data.height)||!(data.pixels?['Gray']:['R','G','B']).includes(a.channel)){bad++;continue;}
            metrics=P.measure(data,a.roi,a.channel);meta(row,data);
          }catch(err){row.error=err.message;bad++;continue;}
        }
        for(const k of fields)row[k]=a[k];
        row.roi=a.roi||null;row.metrics=metrics;row.channel=a.channel;restored++;
      }
      say('已恢复 '+restored+' 条。未匹配 '+missing+' 条，已有标注保留 '+existing+' 条，无效 '+bad+' 条。');
    } catch(err){say('无法恢复。'+err.message);}
    finally {lock(false);select(current||rows.find(matches)||null);}
  };
})();
