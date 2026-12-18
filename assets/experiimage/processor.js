/* SPDX-License-Identifier: MIT
 * The small ZIP store and CRC-32 routines are shared with ExperiAnalysis.
 */
(() => {
  'use strict';
  const encoder=new TextEncoder();
const crcTable=Array.from({length:256},(_,i)=>{let n=i;for(let j=0;j<8;j++)n=(n&1)?0xedb88320^(n>>>1):n>>>1;return n>>>0;});
function crc32(data){let c=0xffffffff;for(const b of data)c=crcTable[(c^b)&255]^(c>>>8);return (c^0xffffffff)>>>0;}
function zipStore(files){
  const chunks=[],central=[];let offset=0;
  const header=(size,write)=>{const b=new Uint8Array(size);write(new DataView(b.buffer));return b;};
  for(const [name,value] of Object.entries(files)){
    const filename=encoder.encode(name);const bytes=typeof value==='string'?encoder.encode(value):value;const crc=crc32(bytes);const start=offset;
    const local=header(30,v=>{v.setUint32(0,0x04034b50,true);v.setUint16(4,20,true);v.setUint16(6,0x800,true);v.setUint16(12,33,true);v.setUint32(14,crc,true);v.setUint32(18,bytes.length,true);v.setUint32(22,bytes.length,true);v.setUint16(26,filename.length,true);});
    chunks.push(local,filename,bytes);offset+=local.length+filename.length+bytes.length;
    central.push(header(46,v=>{v.setUint32(0,0x02014b50,true);v.setUint16(4,20,true);v.setUint16(6,20,true);v.setUint16(8,0x800,true);v.setUint16(14,33,true);v.setUint32(16,crc,true);v.setUint32(20,bytes.length,true);v.setUint32(24,bytes.length,true);v.setUint16(28,filename.length,true);v.setUint32(42,start,true);}),filename);
  }
  const size=central.reduce((n,b)=>n+b.length,0);const n=Object.keys(files).length;
  const end=header(22,v=>{v.setUint32(0,0x06054b50,true);v.setUint16(8,n,true);v.setUint16(10,n,true);v.setUint32(12,size,true);v.setUint32(16,offset,true);});
  return new Blob([...chunks,...central,end],{type:'application/zip'});
}

  // Explicit display exports. No canvas is used as input for quantification.
  function attach({$,rows,readImage,meta,resolveHashes,download,locked,say,queue,annotate}){
    let ticket=0,busy=false,cancelled=false;
    const panel=$('process'),format='ExperiImage.display.v1',settings=['area','color','edge','selection','outline'];
    const message=t=>$('process-status').textContent=t;
    function values(){
      return {area:$('output-area').value,color:$('output-color').value,edge:Number($('output-edge').value),
        selection:$('output-selection').value,outline:$('output-outline').checked&&$('output-area').value!=='roi'};
    }
    function targets(s){
      return rows.filter(r=>s.selection==='all'||(s.selection==='starred'?r.candidate:r.status==='已判读'));
    }
    function paint(d,r,s){
      const b=s.area==='roi'?r.roi:{x:0,y:0,w:d.width,h:d.height};
      if(!b||!globalThis.ExperiImagePixels.roiValid(b,d.width,d.height))throw Error('没有有效选区');
      const scale=s.edge?Math.min(1,s.edge/Math.max(b.w,b.h)):1;
      const width=Math.max(1,Math.round(b.w*scale)),height=Math.max(1,Math.round(b.h*scale));
      const native=document.createElement('canvas');native.width=b.w;native.height=b.h;
      const ctx=native.getContext('2d'),out=ctx.createImageData(b.w,b.h),max=2**d.bits-1;
      const ch={R:0,G:1,B:2}[s.color];
      for(let y=0;y<b.h;y++){
        let pos=(y+b.y)*d.width+b.x,i=y*b.w*4;
        for(let x=0;x<b.w;x++,pos++,i+=4){
          if(d.pixels||ch!=null){
            const a=d.pixels?Math.round(255*d.pixels[pos]/max):d.rgba[4*pos+ch];
            const gray=d.pixels&&d.invert?255-a:a;
            out.data[i]=out.data[i+1]=out.data[i+2]=gray;
          }else{
            out.data[i]=d.rgba[4*pos];out.data[i+1]=d.rgba[4*pos+1];out.data[i+2]=d.rgba[4*pos+2];
          }
          out.data[i+3]=d.pixels?255:d.rgba[4*pos+3];
        }
      }
      ctx.putImageData(out,0,0);
      let canvas=native;
      if(width!==b.w||height!==b.h){
        canvas=document.createElement('canvas');canvas.width=width;canvas.height=height;
        const c=canvas.getContext('2d');c.imageSmoothingEnabled=true;c.imageSmoothingQuality='high';c.drawImage(native,0,0,width,height);
        native.width=native.height=1;
      }
      if(s.outline&&r.roi){
        const {x,y,w,h}=r.roi,c=canvas.getContext('2d');
        c.lineWidth=Math.max(1,Math.min(width,height)/170);c.strokeStyle='#ffcb50';
        c.strokeRect(x*width/d.width,y*height/d.height,w*width/d.width,h*height/d.height);
      }
      return canvas;
    }
    const scoped=s=>targets(s).filter(r=>s.area!=='roi'||r.roi);
    async function preview(){
      const id=++ticket,s=values(),all=targets(s),valid=scoped(s);
      $('output-outline').disabled=s.area==='roi';
      $('process-preview').replaceChildren();
      $('process-zip').disabled=!valid.length;
      $('process-summary').textContent='选中 '+all.length+' 张　·　可尝试 '+valid.length+' 张　·　缺选区 '+(all.length-valid.length)+' 张';
      message(valid.length?'正在生成预览…':'当前范围没有可处理的图像。');
      for(const r of valid.slice(0,4)){
        try{
          const d=await readImage(r);if(id!==ticket)return;
          const shown=paint(d,r,s);
          shown.setAttribute('aria-label','第一张可读图的输出预览');$('process-preview').append(shown);
          message(r.name+'　·　输出 '+shown.width+' × '+shown.height+' px');return;
        }catch{}
      }
      if(valid.length&&id===ticket)message('前几张图无法预览。可继续生成并查看逐图清单。');
    }
    function update(){
      if(!busy)preview();
    }
    $('process-open').onclick=()=>{
      if(locked()||!rows.length)return;
      panel.showModal();preview();
    };
    for(const k of settings)$('output-'+k).onchange=update;
    $('process-close').onclick=()=>{if(busy)cancelled=true;else panel.close()};
    panel.addEventListener('cancel',event=>{if(busy){event.preventDefault();cancelled=true}});
    panel.onclose=()=>{ticket++;$('process-preview').replaceChildren()};
    function progress(v){
      busy=v;
      for(const k of settings)$('output-'+k).disabled=busy;
      $('output-outline').disabled=busy||$('output-area').value==='roi';
      $('process-zip').disabled=v;$('process-close').textContent=v?'停止处理':'关闭';
    }
    const png=canvas=>new Promise((yes,no)=>canvas.toBlob(blob=>blob?blob.arrayBuffer().then(buf=>yes(new Uint8Array(buf)),no):no(Error('无法生成 PNG')),'image/png'));
    $('process-zip').onclick=async()=>{
      if(locked()||busy)return;
      const s=values(),group=targets(s),files=Object.create(null),audit=[];
      if(group.length>1000){message('一次最多处理 1,000 张，请筛选后分批导出。');return}
      ticket++;cancelled=false;progress(true);
      try{
        message('正在核对原图指纹…');await resolveHashes();
        let ok=0,skipped=0,failed=0,size=0;
        for(let i=0;i<group.length;i++){
          if(cancelled){message('本次处理已停止，未生成下载文件。');return}
          const r=group[i],seq=String(i+1).padStart(4,'0');
          const item={source:r.name,sha256:r.sha256||null,roi:r.roi||null,output:null};
          audit.push(item);
          message('生成预览副本 '+(i+1)+' / '+group.length+' …');
          if(s.area==='roi'&&!r.roi){item.reason='未指定选区';item.status='skipped';skipped++;continue}
          try{
            const d=await readImage(r);meta(r,d);
            const c=paint(d,r,s);
            item.original={width:d.width,height:d.height,bits:d.bits,source:d.source,inverted:!!d.invert};
            const file='views/'+seq+'.png',bytes=await png(c);
            item.output={file,width:c.width,height:c.height,bits:8,channel:d.pixels?'Gray':s.color,overlay:Boolean(s.outline&&r.roi)};
            files[file]=bytes;size+=bytes.byteLength;c.width=c.height=1;item.status='ok';ok++;
          }catch(err){item.status='failed';item.reason=err.message;failed++}
          if(size>200*1024**2)throw Error('本批预览超过 200 MiB，请减小输出长边或分批处理。');
        }
        if(cancelled){message('已停止，没有生成下载文件。');return}
        const doc={format,created:new Date().toISOString(),intent:'Display copies only. Measure originals. Full sensor range for grayscale; no per-image normalization.',settings:s,ok,skipped,failed,records:audit};
        files['manifest.json']=JSON.stringify(doc,null,2);
        files['readme.txt']='显示副本仅用于浏览。灰度按原位深全范围映射至 8 位，RGB 使用浏览器解码值。输出会移除标尺元数据，可选选区轮廓将绘入副本。测量请回到原文件。\r\nThe manifest includes the original file names and checksums. Review before sharing.';
        const summary='已生成 '+ok+' 张，跳过 '+skipped+' 张，失败 '+failed+' 张。清单保留每张图的处理结果。';
        download('ExperiImage-previews.zip',zipStore(files));
        annotate({at:doc.created,operation:'export',ok,skipped,failed,settings:s});
        message(summary);say(summary);queue();
      }catch(error){message(error.message)}
      finally{progress(false)}
    };
  }
  globalThis.ExperiBatch=Object.freeze({attach,zipStore});
})();
