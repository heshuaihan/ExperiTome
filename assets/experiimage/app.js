/* SPDX-License-Identifier: MIT */
(() => {
  'use strict';
  const P = window.ExperiImagePixels;
  const $ = id => document.getElementById(id);
  const rows = [];
  const operations=[];
  const remember=op=>{operations.unshift(op);if(operations.length>100)operations.pop()};
  function actionText(op){
    return new Date(op.at).toLocaleString('zh-CN')+' · '+(op.operation==='export'?
     '导出显示副本 '+op.ok+' 张，跳过 '+op.skipped+' 张，失败 '+op.failed+' 张':
     '应用 '+op.channel+' 通道 ROI ('+[op.x,op.y,op.w,op.h].join(', ')+')，新增 '+op.ok+' 张，保留 '+op.kept+' 张，跳过 '+op.skipped+' 张，失败 '+op.failed+' 张');
  }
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
    if(f==='本轮跳过')return Boolean(row.skipped);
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
      tag.textContent = [row.status, row.skipped?'尺寸或类型不符':'', row.error ? '读取失败' : '', row.roi ? 'ROI' : '', row.candidate ? '候选' : '', matches(row) ? '' : '仍在编辑'].filter(Boolean).join(' · ');
      btn.append(name,tag); btn.setAttribute('aria-current',String(row === current));
      btn.disabled = locked; btn.addEventListener('click',()=>select(row)); li.append(btn); list.append(li);
    }
    $('empty-queue').hidden = shown.length > 0;
    $('empty-queue').textContent = rows.length ? '当前筛选没有匹配图像。' : '添加图片，或先试用合成图。';
    $('total').textContent = shown.length === rows.length ? rows.length+' 张' : shown.length+' / '+rows.length+' 张';
    $('prev').disabled = locked || i <= 0;
    $('next').disabled = locked || i < 0 || i + 1 >= shown.length;
    $('phenotype').disabled = $('export').disabled = $('save').disabled = locked || !rows.length;
    $('process-open').disabled=$('review-table').disabled=$('image-note').disabled=locked||!rows.length;
    $('status').disabled=$('count').disabled=!current||locked;
    if(rows.length)$('batch-count').textContent=measurementSummary();
    for (const id of ['files','restore','example','filter','tutorial','retry-restore']) $(id).disabled = locked;
  }
  async function addFiles(files) {
    if (locked) return;
    const keys = new Set(rows.map(r=>r.key));
    let first = null, skipped = 0;
    for (const f of Array.from(files)) {
      let k = JSON.stringify([f.name,f.size,f.lastModified]);
      if(keys.has(k)){
        const previous=rows.find(r=>r.key===k);
        if(previous.file===f){skipped++;continue}
        lock(true);
        let left,right;
        try{left=await fingerprint(previous.file);right=await fingerprint(f)}
        finally{lock(false)}
        if(left&&left===right){skipped++;continue}
        // Keep different bytes even if the operating system assigned identical metadata.
        const alt=JSON.stringify([f.name,f.size,f.lastModified,right||'unverified-'+rows.length]);
        if(keys.has(alt)){skipped++;continue}
        k=alt;
      }
      keys.add(k);
      const row = makeRow(f.name,k,f,null);
      rows.push(row); first ||= row;
    }
    $('filter').value = '全部图像';
    if (!current && first) select(first); else queue();
    say('队列共 '+rows.length+' 张。'+(skipped ? '已跳过 '+skipped+' 个已加入的相同文件。' : ''));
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

  const readImage=P.readImage;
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
    const trail=current?.reviewLog||[];
    $('review-history').hidden=!trail.length;
    $('review-history').textContent=trail.map(x=>x.at.slice(0,10)+' · '+(x.selected?'采用本图':'未选本图')+' · '+x.reason).join('\n');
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
      $('measurement').disabled=locked;paint();displayMeasurement();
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
    if(locked||$('batch-ledger').open||$('decision').open||!$('phenotype-panel').hidden||e.ctrlKey||e.metaKey||e.altKey||e.shiftKey||e.target.closest('input,textarea,select,summary'))return;
    if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();navigate(e.key==='ArrowLeft'?-1:1);}
  });
  for(const key of fields) {
    $(key).addEventListener('input',()=>{
      if(!current||locked) return;
      if(key==='count' && ($(key).validity.badInput || ($(key).value && !validCount($(key).value)))) {
        $(key).value='';say('点数只接受大于等于零的整数。');
      }
      if(key==='age' && $(key).value && !validCount($(key).value)) {
        $(key).value='';say('日龄请填大于等于零的整数天数。');
      }
      if(key==='primary'&&current.primary!==$(key).checked){
        (current.reviewLog||=[]).push({at:new Date().toISOString(),reason:current.note.trim().slice(0,600)||'逐图手动勾选',previous:current.primary,selected:$(key).checked});
      }
      current[key]=isFlag(key)?$(key).checked:$(key).value;
      if(key==='status'||key==='candidate') queue();
    });
  }
  $('contrast').onchange=paint;
  function setRoi(roi) {
    current.skipped=false;current.preset=false;current.roi=roi;current.metrics=roi?P.measure(image,roi,current.channel):null;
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
        row.skipped=false;
        if(row===source)continue;
        if(row.roi){kept++;continue;}
        try {
          const data=await readImage(row);meta(row,data);
          if(data.width!==image.width||data.height!==image.height||data.bits!==image.bits||data.source!==image.source){row.skipped=true;mismatch++;continue;}
          row.preset=false;row.channel=source.channel;row.roi={...r};row.metrics=P.measure(data,r,row.channel);applied++;
        } catch(e){row.error=e.message;failed++;}
      }
      remember({at:new Date().toISOString(),operation:'roi',channel:source.channel,...r,ok:applied,kept,skipped:mismatch,failed});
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
    return {format:'ExperiImage-1',schema:2,software:'ExperiImage Web · 2026.12',operations:operations.slice(),created:new Date().toISOString(),records:rows.map(r=>Object.fromEntries(['key','name',...fields,'roi','channel','sha256','reviewLog','meta','metrics'].map(k=>[k,r[k]])))};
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
        if(data?.action==='review-group'){showComparison(data.keys);return}
        if(data?.action!=='open-image')return;
        const row=rows.find(r=>r.key===data.key);
        if(row)closeSummary(row);
      };
      frame.contentWindow.postMessage({kind:'experiimage-review',doc:annotations()},location.protocol==='file:'?'*':location.origin,[channel.port2]);
    };
    frame.src='phenotype.html';$('close-phenotype').focus();
  };
  // A filename or timestamp is useful for legacy imports but not proof of identity.
  // Hash on demand, one file at a time, so opening a queue does not read every file.
  const identity = new WeakMap();
  async function fingerprint(file) {
    if(!file||file.size>256*1024*1024||!window.crypto?.subtle)return '';
    if(identity.has(file))return identity.get(file);
    try{
      const hash=await window.crypto.subtle.digest('SHA-256',await file.arrayBuffer());
      const value=Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,'0')).join('');
      identity.set(file,value);return value;
    }catch{return ''}
  }
  async function resolveHashes(){
    for(let i=0;i<rows.length;i++){
      const row=rows[i];
      if(!row.file||row.sha256)continue;
      say('正在核对文件内容 '+(i+1)+' / '+rows.length+' …');
      row.sha256=await fingerprint(row.file);
    }
  }
  function needHash(){return rows.some(row=>row.file&&!row.sha256)}
  const downloadDoc=(name,doc)=>download(name,new Blob([JSON.stringify(doc,null,2)],{type:'application/json'}));
  $('save').onclick=async()=>{
    if(locked||!rows.length)return;
    lock(true);
    try{
      if(needHash())await resolveHashes();
      const doc=annotations();
      downloadDoc('ExperiImage-annotations.json',doc);
      const weak=rows.filter(row=>row.file&&!row.sha256).length;
      say('已保存 '+rows.length+' 张图的标注与复核记录。原图需另存。'+
        (weak?weak+' 张暂时无法核对文件内容，只能按原文件信息匹配。':'可按文件内容重新关联。')+
        (outstanding.length?'另有 '+outstanding.length+' 条未关联，请单独下载未匹配标注。':''));
    }finally{lock(false)}
  };

  let outstanding=[];
  function validRecord(a){
    return a&&typeof a.key==='string'&&a.key&&states.includes(a.status)&&
      fields.every(k=>isFlag(k)?typeof a[k]==='boolean':typeof a[k]==='string')&&
      (a.count===''||validCount(a.count))&&(a.age===''||validCount(a.age))&&['','有','无','不确定'].includes(a.diffuse)&&
      (!a.sha256||/^[a-f0-9]{64}$/.test(a.sha256))&&(!a.roi||['R','G','B','Gray'].includes(a.channel));
  }
  function hasEdits(row) {
    return (row.roi&&!row.preset)||row.reviewLog?.length||fields.some(k=>row[k]!==defaults()[k]);
  }
  function reviewEntries(data){
    if(!Array.isArray(data))return [];
    return data.filter(x=>x&&typeof x.at==='string'&&typeof x.reason==='string'&&typeof x.selected==='boolean')
        .map(x=>({at:x.at.slice(0,32),reason:x.reason.slice(0,600),selected:x.selected,previous:!!x.previous}));
  }
  async function restoreRow(a,row){
    if(hasEdits(row))return 'existing';
    let metrics=null;
    if(a.roi){
      try{
        const data=await readImage(row);
        if(!P.roiValid(a.roi,data.width,data.height)||!(data.pixels?['Gray']:['R','G','B']).includes(a.channel))return 'invalid';
        metrics=P.measure(data,a.roi,a.channel);meta(row,data);
      }catch(err){row.error=err.message;return 'invalid'}
    }
    for(const k of fields)row[k]=a[k];
    row.preset=false;row.reviewLog=reviewEntries(a.reviewLog);
    row.roi=a.roi?{x:a.roi.x,y:a.roi.y,w:a.roi.w,h:a.roi.h}:null;
    row.metrics=metrics;row.channel=a.channel||row.channel;return 'ok';
  }
  function renderMissing(){
    const area=$('resolve-options');
    $('unresolved').hidden=!outstanding.length;
    area.replaceChildren();if(!outstanding.length)return;
    $('missing-info').textContent=outstanding.length+' 条待关联。请补充原图，或为重复副本逐条确认。';
    for(const item of outstanding.slice(0,24)){
      const line=document.createElement('div'),title=document.createElement('span');
      const {record,choices,reason}=item;
      title.textContent=[record.name||record.key,record.sample,reason].filter(Boolean).join(' · ');
      line.append(title);
      if(choices.length){
        const picker=document.createElement('select');picker.setAttribute('aria-label','为 '+(record.name||record.key)+' 选择来源');
        picker.append(new Option('选择对应原图…',''));
        for(const row of choices)if(!hasEdits(row))picker.append(new Option(row.name+' · 队列第 '+(rows.indexOf(row)+1)+' 张',row.key));
        const b=document.createElement('button');b.textContent='确认关联';
        b.onclick=async()=>{
          if(locked)return;
          const target=choices.find(r=>r.key===picker.value);
          if(!target){picker.focus();return}
          lock(true);
          try{
            if(await restoreRow(record,target)==='ok'){
              outstanding=outstanding.filter(x=>x!==item);
              for(const other of outstanding)other.choices=other.choices.filter(r=>r!==target);
              renderMissing();say('已按选择关联 '+target.name+'。');
            }else{say('已有记录或选区无效，未覆盖当前图。')}
          }finally{lock(false);select(target)}
        };
        line.append(picker,b);
      }
      area.append(line);
    }
  }
  async function applyRecords(input){
    const records=input.map(entry=>({age:'',strain:'',primary:false,...entry}));
    const counts={ok:0,existing:0,invalid:0,renamed:0,legacy:0};
    const byKey=new Map(rows.map(row=>[row.key,row]));
    if(records.some(r=>r.sha256))await resolveHashes();
    const byHash=new Map(),multiplicity=new Map();
    for(const row of rows)if(row.sha256){
      if(!byHash.has(row.sha256))byHash.set(row.sha256,[]);
      byHash.get(row.sha256).push(row);
    }
    for(const a of records)if(validRecord(a)&&a.sha256)multiplicity.set(a.sha256,(multiplicity.get(a.sha256)||0)+1);
    const pending=[],reserved=new Set();
    for(const a of records){
      if(!validRecord(a)){counts.invalid++;continue}
      let row=byKey.get(a.key);
      if(a.sha256){
        const same=byHash.get(a.sha256)||[];
        if(!same.length){
          pending.push({record:a,choices:[],reason:row?'同名文件内容不符或指纹不可用':'未找到相同文件内容'});continue;
        }
        if(same.length>1||multiplicity.get(a.sha256)>1){
          pending.push({record:a,choices:same,reason:'内容相同，需核对样本身份'});continue;
        }
        row=same[0];
      }else if(!row){
        pending.push({record:a,choices:[],reason:'旧版记录需原文件信息一致'});continue;
      }else if(row.file)counts.legacy++;
      if(reserved.has(row)){counts.invalid++;continue}
      const result=await restoreRow(a,row);counts[result]++;
      if(result==='ok'){
        reserved.add(row);if(row.key!==a.key)counts.renamed++;
      }
    }
    outstanding=pending;renderMissing();
    say('已恢复 '+counts.ok+' 条。未匹配 '+pending.length+' 条，已有标注保留 '+counts.existing+' 条，无效 '+counts.invalid+' 条。'+
        (counts.renamed?'其中 '+counts.renamed+' 条按文件内容重新关联。':'')+
        (counts.legacy?'有 '+counts.legacy+' 条无内容指纹，按原文件信息匹配，请人工核对。':''));
    return counts.ok;
  }
  $('retry-restore').onclick=async()=>{
    if(locked||!outstanding.length)return;lock(true);
    try{await applyRecords(outstanding.map(x=>x.record))}
    finally{lock(false);select(current||rows[0]||null)}
  };
  $('save-pending').onclick=()=>downloadDoc('ExperiImage-pending.json',{format:'ExperiImage-1',records:outstanding.map(x=>x.record)});
  $('restore').onchange=async(e)=>{
    const file=e.target.files[0];e.target.value='';if(!file||locked)return;
    if(outstanding.length&&!window.confirm('还有未关联标注。请先保留原始 JSON，继续将切换到另一份标注文件。'))return;
    lock(true);
    try{
      if(file.size>64*1024*1024)throw Error('标注文件过大。');
      const doc=JSON.parse(await file.text());
      if(doc?.format!=='ExperiImage-1'||!Array.isArray(doc.records)||doc.records.length>100000)throw Error('无法识别的标注文件。');
      const keys=new Set(doc.records.map(r=>r?.key));
      if(keys.size!==doc.records.length)throw Error('标注含有重复的图像标识，请检查原始文件。');
      if(doc.records.some(a=>validRecord(a)&&/^teaching-field-v1-[123]$/.test(a.key))&&!rows.length)await fieldsDemo(true);
      const restored=await applyRecords(doc.records);
      if(restored>0&&Array.isArray(doc.operations)){
        for(const op of doc.operations.slice(0,100).reverse()){
          if(!op||!['export','roi'].includes(op.operation)||typeof op.at!=='string'||!Number.isFinite(Date.parse(op.at))||operations.some(item=>item.at===op.at))continue;
          if(!['ok','skipped','failed'].every(k=>Number.isSafeInteger(op[k])&&op[k]>=0))continue;
          const record={at:op.at,operation:op.operation,ok:op.ok,skipped:op.skipped,failed:op.failed};
          if(op.operation==='roi'){
            if(!['x','y','w','h','kept'].every(k=>Number.isSafeInteger(op[k])&&op[k]>=0)||!['Gray','R','G','B'].includes(op.channel))continue;
            for(const k of ['x','y','w','h','kept','channel'])record[k]=op[k];
          }else if(op.settings){
            const {area,color,edge,selection,outline}=op.settings;
            if(['whole','roi'].includes(area)&&['original','R','G','B'].includes(color)&&[0,320,640,1280,2048].includes(edge)&&['all','called','starred'].includes(selection))record.settings={area,color,edge,selection,outline:!!outline};
          }
          remember(record);
        }
      }
    }catch(err){say('无法恢复。'+err.message)}
    finally{lock(false);select(current||rows.find(matches)||null)}
  };

  // The teaching crops also appear on the home page and in the product film.
  // The values are measured here from the decoded pixels, never copied from the film.
  async function fieldsDemo(restoring=false) {
    if(locked&&!restoring)return;
    const preset=new URLSearchParams(location.search),index=Number(preset.get('field'))-1;
    const region=preset.get('region')||'';
    const [x,y,w,h]=region.split(',').map(Number),request={x,y,w,h};
    const carry=!restoring&&preset.get('demo')==='fields'&&/^\d{1,3},\d{1,3},124,104$/.test(region)&&P.roiValid(request,640,384);
    lock(true);say('正在读取合成教学图…');let chosen;
    try{
      const added=[];
      for(const id of [1,2,3]){
        const name='Field 0'+id+'.png',key='teaching-field-v1-'+id;
        const existing=rows.find(r=>r.key===key);
        if(existing){added.push(existing);continue}
        const resp=await fetch(new URL('field-'+id+'.png',location.href));
        if(!resp.ok)throw Error('读取失败');
        const file=new File([await resp.blob()],name,{type:'image/png',lastModified:0});
        const row=makeRow(name,key,file,null);
        const data=await readImage(row);meta(row,data);
        if(data.width!==640||data.height!==384)throw Error('教学图尺寸异常');
        row.preset=true;row.roi=carry?{...request}:{x:312,y:124,w:124,h:104};row.metrics=P.measure(data,row.roi,'G');
        added.push(row);
      }
      for(const r of added)if(!rows.includes(r))rows.push(r);
      chosen=added[index]||added[0];
      $('filter').value='全部图像';
      say('合成教学图来自同一幅底图的三个裁片。相同框选位置仅作演示。打开“测量结果表”可从每一行回到原图。');
    }catch{say('教学图未能载入。请通过本地预览或网站打开，也可载入合成图。')}
    finally{if(!restoring){lock(false);if(chosen)select(chosen)}}
  }
  $('tutorial').onclick=()=>fieldsDemo();
  if(typeof location!=='undefined'&&new URLSearchParams(location.search).get('demo')==='fields')fieldsDemo();

  let ledgerPage=0;
  const pageSize=100;
  function measurementSummary(){
    const used=rows.filter(r=>r.metrics?.n>0).length,failed=rows.filter(r=>r.error).length;
    const review=rows.filter(r=>r.status==='待复核').length,skipped=rows.filter(r=>r.skipped).length;
    return rows.length+' 张图像　·　'+used+' 张有读数　·　'+review+' 张待复核'+(skipped?'　·　'+skipped+' 张跳过':'')+(failed?'　·　'+failed+' 张读取失败':'');
  }
  function fillLedger(){
    const body=$('ledger-rows');body.replaceChildren();
    $('audit-list').hidden=!operations.length;
    $('audit-rows').replaceChildren(...operations.map(op=>{const li=document.createElement('li');li.textContent=actionText(op);return li}));
    $('ledger-caption').textContent=measurementSummary()+'。每行代表一张图，未测量或无有效像素的均值留空。';
    const start=ledgerPage*pageSize,limit=Math.min(rows.length,start+pageSize);
    $('prev-rows').disabled=ledgerPage===0;$('next-rows').disabled=limit===rows.length;
    $('row-index').textContent=(start+1)+'–'+limit+' / '+rows.length;
    for(const r of rows.slice(start,limit)){
      const tr=body.insertRow(),go=document.createElement('button');
      go.textContent=r.name;go.onclick=()=>{$('batch-ledger').close();$('filter').value='全部图像';select(r);$('image-title').scrollIntoView({block:'center'})};
      tr.setAttribute('aria-current',String(r===current));tr.insertCell().append(go);
      const m=r.metrics,roi=r.roi;
      for(const x of [r.sample||'—',r.error?'读取失败':r.status,roi?r.channel:'—',
        roi?[roi.x,roi.y,roi.w,roi.h].join(', '):'—',m?.n,m?.mean==null?'—':Number(m.mean.toFixed(3)),m?.sum])tr.insertCell().textContent=x??'—';
    }
  }
  $('review-table').onclick=()=>{ledgerPage=Math.floor(Math.max(0,rows.indexOf(current))/pageSize);fillLedger();$('batch-ledger').showModal()};
  $('next-rows').onclick=()=>{ledgerPage++;fillLedger()};
  $('prev-rows').onclick=()=>{ledgerPage--;fillLedger()};
  $('close-ledger').onclick=()=>$('batch-ledger').close();
  $('ledger-csv').onclick=()=>$('export').click();
  $('image-note').onclick=async()=>{
    if(locked||!rows.length)return;
    if(!window.ExperiRecord){say('记录工具未能载入。请用“保存与续读”保留标注。');return}
    lock(true);
    try{
      if(needHash())await resolveHashes();
      const measured=rows.filter(r=>r.metrics?.n);
      const readings=measured.slice(0,12).map(r=>[r.name,r.channel,'ROI ('+[r.roi.x,r.roi.y,r.roi.w,r.roi.h].join(', ')+')','均值 '+Number(r.metrics.mean.toFixed(3))].join(' · '));
      const summary=[measurementSummary(),'按图记录，同一个体的多张图不能直接计为独立样本。',...readings];
      if(measured.length>12)summary.push('仅列前 12 条有读数的记录。');
      if(outstanding.length)summary.push('另有 '+outstanding.length+' 条未关联记录，未纳入本次附件。');
      if(rows.some(r=>r.example!==null||r.key.startsWith('teaching-field-')))summary.push('包含合成教学图，不能作为实验观测。');
      window.ExperiRecord.capture({tool:'ExperiImage',title:'图像批次 · '+rows.length+' 张',context:summary.join('\n'),
        source:'assets/experiimage/index.html',assets:[{name:'ExperiImage-annotations.json',text:JSON.stringify(annotations())}]});
      say('已整理本批次摘要，原图需另行保存。');
    }finally{lock(false)}
  };

  if(typeof matchMedia==='function'){
    const narrow=matchMedia('(max-width:680px)');
    const moveInputs=()=>{
      const call=$('call-label'),count=$('count-label');
      if(narrow.matches)$('mobile-score').append(call,count);
      else{
        const cat=$('category').closest('label');
        cat.before(call);$('diffuse').closest('label').before(count);
      }
      $('status').disabled=$('count').disabled=!current||locked;
    };
    narrow.addEventListener('change',moveInputs);moveInputs();
  }

  window.ExperiBatch?.attach({$,rows,readImage,meta,resolveHashes,download,locked:()=>locked,say,queue,annotate:remember});
  let reviewList=[],reviewToken=0;
  $('dismiss-review').onclick=()=>$('decision').close();
  $('decision').addEventListener('close',()=>{reviewToken++});
  async function showComparison(keys){
    if(locked||!Array.isArray(keys)||keys.length<2||$('decision').open)return;
    const group=new Set(keys);
    reviewList=rows.filter(r=>group.has(r.key));
    if(!reviewList.length)return;
    const spot=$('inspect-images'),generation=++reviewToken;
    spot.replaceChildren();$('decision-info').textContent='';$('decision-reason').value='';
    $('decision-title').textContent='复核 '+reviewList[0].sample+' · '+reviewList.length+' 张来源图';
    $('decision').showModal();
    for(const [idx,r] of reviewList.entries()){
      if(generation!==reviewToken)return;
      const label=document.createElement('label'),radio=document.createElement('input'),text=document.createElement('span');
      radio.type='radio';radio.value=String(idx);radio.name='adjudicate';radio.disabled=true;radio.checked=r.primary;
      text.textContent=[r.name,r.status,r.count===''?'未计数':r.count+' 点',r.primary?'原指定图':'',r.note].filter(Boolean).join(' · ');
      label.append(radio,text);spot.append(label);
      try{
        const data=await readImage(r);
        if(generation!==reviewToken)return;
        const preview=document.createElement('canvas'),s=Math.min(1,580/data.width,350/data.height);
        preview.width=Math.max(1,Math.round(data.width*s));preview.height=Math.max(1,Math.round(data.height*s));
        const context=preview.getContext('2d'),out=context.createImageData(preview.width,preview.height);
        const max=2**data.bits-1;
        for(let y=0;y<preview.height;y++)for(let x=0;x<preview.width;x++){
          const i=Math.floor(y*data.height/preview.height)*data.width+Math.floor(x*data.width/preview.width);
          const off=(y*preview.width+x)*4;
          if(data.pixels){
            const gray=255*(data.invert?1-data.pixels[i]/max:data.pixels[i]/max);
            out.data[off]=out.data[off+1]=out.data[off+2]=gray;out.data[off+3]=255;
          }else out.data.set(data.rgba.subarray(i*4,i*4+4),off);
        }
        context.putImageData(out,0,0);preview.setAttribute('aria-label',r.name+' 的全范围预览');label.append(preview);
        radio.disabled=r.status!=='已判读'||!validCount(r.count);
      }catch{label.append(' · 原图无法读取')}
    }
  }
  function adjudicate(revoke){
    const picked=$('inspect-images').querySelector('input:checked:not(:disabled)');
    const reason=$('decision-reason').value.trim();
    if(!revoke&&!picked){$('decision-info').textContent='请指定一张已有有效计数的已判读图。';return}
    if(!reason){$('decision-info').textContent='请留下这一次的复核依据。';$('decision-reason').focus();return}
    const at=new Date().toISOString();
    for(const [i,r] of reviewList.entries()){
      const selected=!revoke&&Number(picked.value)===i;
      (r.reviewLog||=[]).push({at,reason,selected,previous:r.primary});r.primary=selected;
    }
    $('decision').close();showRecord();$('phenotype').click();
    say('已记录复核意见。请重新保存本批次标注。');
  }
  $('confirm-choice').onclick=()=>adjudicate(false);
  $('revoke-choice').onclick=()=>adjudicate(true);

})();
