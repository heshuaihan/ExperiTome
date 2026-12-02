/* SPDX-License-Identifier: MIT */
(() => {
  'use strict';
  const root = document.getElementById('im-tools');
  if (!root) return;
  const el = id => document.getElementById('im-' + id);
  const canvas = el('canvas');
  const pixels = window.ExperiImagePixels;
  const fmt = n => Number(n.toPrecision(10)).toString();
  let image = null, revision = 0, picking = false, zoom = false, marks = [], available = null;

  function positive(id, field) {
    const input = el(id);
    const value = input.valueAsNumber;
    if (!Number.isFinite(value) || value <= 0) throw Error('请填写大于零的' + field + '。');
    return value;
  }

  function horizontal() {
    if (el('mode').value === 'direct') return positive('sx','横向像素尺寸（µm/px）');
    const span = positive('span','水平跨度（px）');
    if (image && span > image.width) throw Error('参考跨度超出当前图像宽度。');
    const size = positive('distance','已知水平距离（µm）') / span;
    if (!Number.isFinite(size) || size <= 0) throw Error('标定结果超出数值范围，请核对单位。');
    return size;
  }
  function vertical(x) {
    const mode = el('y-mode').value;
    if (mode === 'square') return x;
    if (mode === 'separate') return positive('sy','纵向像素尺寸（µm/px）');
    return null;
  }
  function product(a,b) {
    const value = a*b;
    if (!Number.isFinite(value) || value <= 0) throw Error('尺寸换算超出数值范围，请核对输入。');
    return value;
  }
  function geometry(ctx, x) {
    const {width, height} = image, length = positive('length','标尺长度（µm）'), span = length/x;
    const edge = Math.min(width,height), pad = Math.max(2, Math.round(edge*.035));
    const font = Math.max(9, Math.round(edge*.042)), thickness = Math.max(2, Math.round(edge*.009));
    const gap = Math.max(2, Math.round(font*.3)), label = el('length').value + ' µm';
    ctx.font = '600 ' + font + 'px sans-serif';
    const boxWidth = Math.max(span, ctx.measureText(label).width);
    if (span < 1 || !Number.isFinite(span)) throw Error('标尺在原图上不足一个像素，或超出可绘数值范围。请调整长度。');
    if (boxWidth + 2*pad > width || font + gap + thickness + 2*pad > height) throw Error('当前长度或文字超出图幅。请缩短标尺，或选用更大的图像。');
    const corner = el('position').value;
    const mid = corner.endsWith('r') ? width-pad-boxWidth/2 : pad+boxWidth/2;
    const barY = corner.startsWith('b') ? height-pad-thickness : pad+font+gap;
    return {length,span,label,font,thickness,gap,mid,barY,color:el('color').value};
  }
  function draw(ctx, bar) {
    ctx.fillStyle = bar.color;
    ctx.fillRect(bar.mid-bar.span/2,bar.barY,bar.span,bar.thickness);
    ctx.font = '600 '+bar.font+'px sans-serif';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.fillText(bar.label,bar.mid,bar.barY-bar.gap);
  }
  function write(id, value, error = false) {
    const elem = el(id);
    elem.textContent = value;
    elem.toggleAttribute('data-error',error);
  }
  function updateSizes(x) {
    write('fov','读入图片并填写横向标定后可查看视野。');
    write('roi','可填写图像判读工作台记录的 ROI 宽高。');
    if (!image || !x) return;
    let y;
    try {
      y = vertical(x);
      const width = product(image.width,x);
      write('fov',y ? '视野 '+fmt(width)+' × '+fmt(product(image.height,y))+' µm' : '视野宽 '+fmt(width)+' µm；计算高度和面积还需纵向标定。');
    } catch (error) { write('fov',error.message,true); return; }
    if (!el('roi-w').value && !el('roi-h').value) return;
    try {
      const w = positive('roi-w','ROI 宽度（px）'), h = positive('roi-h','ROI 高度（px）');
      if (!Number.isInteger(w) || !Number.isInteger(h) || w > image.width || h > image.height) throw Error('ROI 宽高应为当前图像范围内的正整数像素。');
      const width = product(w,x);
      if (!y) { write('roi','ROI 宽 '+fmt(width)+' µm；需纵向标定才能计算面积。'); return; }
      const height = product(h,y);
      write('roi','ROI '+fmt(width)+' × '+fmt(height)+' µm，面积 '+fmt(product(width,height))+' µm²。');
    } catch (error) { write('roi',error.message,true); }
  }
  function refresh() {
    const ref = el('mode').value === 'reference';
    el('direct').hidden = ref;
    el('reference').hidden = !ref;
    el('y-field').hidden = el('y-mode').value !== 'separate';
    el('pick').disabled = !image;
    el('zoom').disabled = !image;
    el('zoom').setAttribute('aria-pressed',String(zoom));
    el('stage').toggleAttribute('data-zoom',zoom);
    el('pick').setAttribute('aria-pressed',String(picking));
    canvas.toggleAttribute('data-picking',picking);
    canvas.hidden = !image;
    el('empty').hidden = Boolean(image);
    available = null;
    let x;
    write('result','填写当前图片的横向标定后，可预览并导出标尺。');
    if (image) {
      const ctx = canvas.getContext('2d');
      ctx.setTransform(canvas.width/image.width,0,0,canvas.height/image.height,0,0);
      ctx.clearRect(0,0,image.width,image.height);
      ctx.drawImage(image.source,0,0,image.width,image.height);
      try {
        x = horizontal();
        const bar = geometry(ctx,x);
        draw(ctx,bar);
        available = {x,bar};
        write('result','横向 '+fmt(x)+' µm/px · '+bar.label+' 对应 '+fmt(bar.span)+' px');
      } catch (error) { write('result',error.message,true); }
      for (const mark of marks) {
        ctx.beginPath(); ctx.moveTo(mark,0); ctx.lineTo(mark,image.height);
        ctx.strokeStyle = '#ffb447'; ctx.lineWidth = Math.max(1,image.width/500); ctx.stroke();
      }
      if (picking) write('result',marks.length ? '已选第一条刻线。请点选第二条刻线。' : '请在图中依次点选两条已知间距的水平参考刻线（以 X 坐标差计）。');
    }
    el('export').disabled = el('record').disabled = !available || picking;
    updateSizes(x);
  }
  function reset() {
    revision++;
    image = null; marks = []; picking = false; zoom = false;
    for (const id of ['sx','distance','span','sy','provenance','roi-w','roi-h']) el(id).value = '';
    el('mode').value = 'direct'; el('y-mode').value = 'unknown';
    write('save-status','');
    write('pick-hint','使用同一水平标尺的两条刻线，也可直接填入像素跨度。');
    canvas.width = canvas.height = 1;
    refresh();
  }
  function previewSize() {
    const {width,height} = image;
    const scale = zoom ? 1 : Math.min(1,1200/Math.max(width,height));
    canvas.width = Math.max(1,Math.round(width*scale));
    canvas.height = Math.max(1,Math.round(height*scale));
  }
  function install(source,name,kind,width,height) {
    pixels.dimensions(width,height);
    image = {source,name,kind,width,height};
    previewSize();
    write('file-info',name+' · '+width+' × '+height+' px · '+kind);
    refresh();
  }
  function tiffCanvas(data) {
    const out = document.createElement('canvas');
    out.width = data.width; out.height = data.height;
    const ctx = out.getContext('2d'), frame = ctx.createImageData(out.width,out.height);
    const factor = 255/(2**data.bits-1);
    for (let i=0; i<data.pixels.length; i++) {
      const level = Math.round(data.pixels[i]*factor), val = data.invert ? 255-level : level;
      frame.data[4*i] = frame.data[4*i+1] = frame.data[4*i+2] = val;
      frame.data[4*i+3] = 255;
    }
    ctx.putImageData(frame,0,0);
    return out;
  }
  async function openFile(file) {
    reset();
    const ticket = revision;
    write('file-info','正在读取 '+file.name+'…');
    try {
      if (file.size>256*1024*1024) throw Error('文件超过 256 MiB，请先导出目标平面。');
      const buf = await file.arrayBuffer(), bytes = new Uint8Array(buf), v = new DataView(buf);
      if (ticket !== revision) return;
      if ([0x4949,0x4d4d].includes(bytes.length>=2 ? v.getUint16(0) : 0)) {
        const data = pixels.decodeTiff(buf);
        const source = tiffCanvas(data);
        install(source,file.name,data.bits+' 位灰度 TIFF，全值域映射到 8 位显示',data.width,data.height);
        return;
      }
      const png = [137,80,78,71,13,10,26,10].every((v,i)=>bytes[i]===v);
      const jpg = bytes[0]===255 && bytes[1]===216 && bytes[2]===255;
      if (!png && !jpg) throw Error('请选择 PNG、JPEG 或单页未压缩灰度 TIFF。');
      if (png) {
        if (bytes.length<33) throw Error('PNG 文件不完整。');
        pixels.dimensions(v.getUint32(16),v.getUint32(20));
        for (let pos=8;pos+12<=bytes.length;) {
          const length = v.getUint32(pos);
          if (pos+length+12>bytes.length) throw Error('PNG 数据不完整。');
          if (v.getUint32(pos+4)===0x6163544c) throw Error('请选择单帧图像。动画 PNG 可先导出一帧。');
          pos+=length+12;
        }
      } else {
        let found = false;
        for (let pos=2;pos+4<bytes.length && bytes[pos]===255;) {
          while (bytes[pos]===255) pos++;
          const marker = bytes[pos++];
          if (pos+2>bytes.length || marker===0xda || marker===0xd9) break;
          const length = v.getUint16(pos);
          if (length<2 || pos+length>bytes.length) break;
          if ([0xc0,0xc1,0xc2].includes(marker) && length>=8) {
            pixels.dimensions(v.getUint16(pos+5),v.getUint16(pos+3)); found=true; break;
          }
          pos+=length;
        }
        if (!found) throw Error('未识别 JPEG 的图幅，请导出标准 JPEG 或 PNG。');
      }
      const url = URL.createObjectURL(new Blob([buf],{type:png?'image/png':'image/jpeg'}));
      try {
        const source = new Image(); source.src = url;
        await source.decode();
        if (ticket !== revision) return;
        install(source,file.name,png?'PNG 显示图':'JPEG 显示图',source.naturalWidth,source.naturalHeight);
      } finally { URL.revokeObjectURL(url); }
    } catch (error) {
      if (ticket === revision) write('file-info','无法打开图片。'+error.message,true);
    }
  }
  el('file').addEventListener('change',event=>{
    const [file] = event.target.files;
    event.target.value = '';
    if (file) openFile(file);
  });
  el('example').addEventListener('click',()=>{
    reset();
    const source = document.createElement('canvas');
    source.width=640; source.height=360;
    const ctx = source.getContext('2d');
    ctx.fillStyle='#243b3d'; ctx.fillRect(0,0,640,360);
    ctx.fillStyle='#d2e9db'; ctx.fillRect(45,184,551,2);
    for (let i=0;i<=55;i++) {
      const x=45+i*10, major=i%5===0;
      ctx.fillRect(x,major?132:157,major?2:1,major?54:29);
    }
    el('mode').value='reference'; el('span').value='50'; el('distance').value='10';
    el('y-mode').value='square'; el('provenance').value='合成刻度尺，相邻长刻线 50 px = 10 µm，方形像素';
    el('length').value='10'; el('roi-w').value='100'; el('roi-h').value='50';
    install(source,'合成刻度尺','练习图；每格 10 µm',640,360);
  });
  function stopPicking() {
    picking=false; marks=[];
    write('pick-hint','使用同一水平标尺的两条刻线，也可直接填入像素跨度。');
  }
  el('zoom').addEventListener('click',()=>{
    if (!image) return;
    zoom = !zoom; previewSize(); refresh();
  });
  el('pick').addEventListener('click',()=>{
    const start = !picking;
    stopPicking(); picking=start; refresh();
    if (picking) el('stage').scrollIntoView({block:'center'});
  });
  canvas.addEventListener('click',event=>{
    if (!picking || !image) return;
    const box = canvas.getBoundingClientRect();
    const x = Math.min(image.width-1,Math.max(0,Math.floor((event.clientX-box.left)*image.width/box.width)));
    if (marks.length && marks[0]===x) { write('result','两点的 X 坐标相同，请重选第二条刻线。',true); return; }
    marks.push(x);
    if (marks.length===2) {
      el('span').value = Math.abs(marks[1]-marks[0]);
      picking=false;
      write('pick-hint','原图 X 坐标为 '+marks.join(' 和 ')+' px，取两者之差；橙色辅助线仅在预览中显示。');
    }
    refresh();
  });
  root.addEventListener('input',event=>{
    if (!event.target.matches('input:not([type=file]),select')) return;
    if (['im-mode','im-span'].includes(event.target.id)) stopPicking();
    write('save-status',''); refresh();
  });
  function save(blob,filename) {
    const a=document.createElement('a'), url=URL.createObjectURL(blob);
    a.href=url; a.download=filename; document.body.append(a); a.click(); a.remove();
    setTimeout(()=>URL.revokeObjectURL(url),30000);
  }
  function filename(ext) { return image.name.replace(/\.[^.]+$/,'')+'-scale.'+ext; }
  el('export').addEventListener('click',()=>{
    if (!available || picking) return;
    const name=filename('png'), ticket=revision;
    try {
      const out=document.createElement('canvas');
      out.width=image.width; out.height=image.height;
      const ctx=out.getContext('2d');
      ctx.drawImage(image.source,0,0,image.width,image.height);
      draw(ctx,available.bar);
      out.toBlob(blob=>{
        if (revision!==ticket) return;
        if (!blob) { write('save-status','浏览器无法导出此图幅，请用较小的目标平面重试。',true); return; }
        save(blob,name); write('save-status','已生成标尺副本 '+name);
      },'image/png');
    } catch (error) { write('save-status','导出失败。'+error.message,true); }
  });
  el('record').addEventListener('click',()=>{
    if (!available || picking) return;
    const {x,bar}=available;
    const ref=el('mode').value==='reference';
    const lines=['显微标尺记录',el('file-info').textContent,'标定来源：'+(el('provenance').value.trim()||'使用者手动填写，未注明出处'),
      '横向标定方式：'+(ref?el('distance').value+' µm / '+el('span').value+' px':'直接输入 '+el('sx').value+' µm/px'),
      '横向像素尺寸：'+x+' µm/px','纵向标定：'+el('y-mode').selectedOptions[0].textContent];
    if (ref && marks.length===2) lines.push('参考刻线 X 像素坐标：'+marks.join(', '));
    if (el('y-mode').value==='separate') lines.push('纵向像素尺寸输入：'+(el('sy').value || '未填写')+' µm/px');
    lines.push('标尺：'+bar.label+' = '+bar.span+' px；'+el('position').selectedOptions[0].textContent+'；'+el('color').selectedOptions[0].textContent,
      el('fov').textContent);
    if (el('roi-w').value || el('roi-h').value) lines.push('ROI 输入：'+el('roi-w').value+' × '+el('roi-h').value+' px',el('roi').textContent);
    lines.push('导出为同尺寸 8 位 PNG 显示副本。');
    save(new Blob([lines.join('\r\n')+'\r\n'],{type:'text/plain;charset=utf-8'}),filename('txt'));
    write('save-status','已生成标定记录。');
  });
  refresh();
})();
