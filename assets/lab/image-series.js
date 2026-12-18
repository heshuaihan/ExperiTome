/* SPDX-License-Identifier: MIT. A measurement run uses its own immutable region coordinates. */
((scope)=>{
 'use strict';
 const D=scope.ETData||(typeof require!=='undefined'?require('./core.js'):null);
 const M=scope.ETMeasure||(typeof require!=='undefined'?require('./measure.js'):null);
 const {clone,check,esc,fmt,finite}=D;
 const states=['待复核','已确认','排除'];
 const digest=s=>typeof s==='string'&&/^[0-9a-f]{64}$/.test(s);
 const MAX_FRAMES=200,MAX_REGIONS=6000;
 function plan(s,n){
  check(s.rois.length,'请先画出测量区域。');
  check(n>=1&&n<=MAX_FRAMES&&s.rois.length*n<=MAX_REGIONS,'一次可测量 1–200 张图，图数与选区数的乘积最多为 6,000。请分批处理。');
  return {width:s.width,height:s.height,gray:s.gray,bits:s.bits,channel:s.channel,
    source:s.digest,bg:s.bg,rois:clone(s.rois),rows:[]}
 }
 function verify(run,s){
  if(run==null)return;
  check(run.source===s.digest&&run.width===s.width&&run.height===s.height&&run.gray===s.gray&&run.bits===s.bits,'批次来源与原图不符。');
  check((run.gray?['Gray']:['R','G','B']).includes(run.channel)&&Array.isArray(run.rois)&&run.rois.length&&run.rois.length<=100&&run.rois.every(r=>M.valid(r,run.width,run.height)),'批次选区或通道无效。');
  check(run.bg===-1||Number.isInteger(run.bg)&&run.rois[run.bg]&&run.rois[run.bg].type!=='line','批次背景无效。');
  check(Array.isArray(run.rows)&&run.rows.length,'批次为空。');plan(run,run.rows.length);
  const seen=new Set();
  for(const row of run.rows){
   check(row&&typeof row.name==='string'&&row.name.length<=600&&typeof row.issue==='string'&&row.issue.length<=500&&typeof row.note==='string'&&row.note.length<=250,'批次文件信息有误。');
   check(states.includes(row.review)&&(!row.digest||digest(row.digest)),'批次复核状态或指纹无效。');
   if(row.issue){check(row.review==='排除'&&row.values==null,'未测量文件不能参与比较。');continue}
   check(digest(row.digest)&&!seen.has(row.digest),'请检查批次指纹或重复文件。');seen.add(row.digest);
   check(Array.isArray(row.values)&&row.values.length===run.rois.length&&row.values.every(t=>
    t&&Number.isSafeInteger(t.n)&&t.n>=0&&Number.isSafeInteger(t.total)&&t.n<=t.total&&t.total<=run.width*run.height&&
    Number.isSafeInteger(t.peak)&&t.peak>=0&&t.peak<=t.n&&[t.mean,t.min,t.max,t.sd,t.median,t.sum].every(v=>t.n?finite(v):v===null)
   ),'批次测量表不完整。');
  }
 }
 function sample(run,name,{parsed,digest}){
  check(parsed.width===run.width&&parsed.height===run.height,'尺寸为 '+parsed.width+' × '+parsed.height+'，与选区模板不同。');
  check(!!parsed.pixels===run.gray&&parsed.bits===run.bits,'通道类型或位深不同。');
  const dupe=run.rows.findIndex(r=>!r.issue&&r.digest===digest);
  check(dupe<0,'内容与文件 '+(dupe+1)+' 相同，不重复计数。');
  const values=run.rois.map(r=>{
   const {n,total,peak,mean,median,sd,min,max,sum}=M.measure(parsed,r,run.channel);
   return {n,total,peak,mean,median,sd,min,max,sum}
  });
  return {name,digest,values,issue:'',review:states[0],note:''}
 }
 function corrected(run,row,cell){
  const bg=row.values[run.bg]?.mean;
  return finite(cell.mean)&&finite(bg)?cell.mean-bg:null
 }
 function longTable(run){
  const rows=[['File number','File','SHA256','Review','Reason','File issue','Bits','Channel','ROI number','Label','Type','Coordinates (px)','Pixels used','Pixels total','Full scale pixels','Mean','Median','Min','Max','SD (population)','Sum','Background ROI','Mean minus background','Template SHA256']];
  run.rows.forEach((r,k)=>{
   const common=[k+1,r.name,r.digest,r.review,r.note,r.issue,run.bits,run.channel];
   if(r.issue)rows.push([...common,...Array(15).fill(''),run.source]);
   else r.values.forEach((m,i)=>{
    const roi=run.rois[i];
    rows.push([...common,i+1,roi.label,roi.type,JSON.stringify(roi.points||M.bounds(roi)),m.n,m.total,m.peak,m.mean,m.median,m.min,m.max,m.sd,m.sum,run.bg<0?'':run.bg+1,corrected(run,r,m),run.source])
   })
  });
  return rows
 }
 function matrix(run,subtract=false){
  const approved=run.rows.map((r,i)=>({r,i})).filter(x=>!x.r.issue&&x.r.review===states[1]);
  check(approved.length,'请先确认要纳入的图像。');
  check(!subtract||run.bg>=0,'没有指定背景选区。');
  const rows=[['feature_id',...approved.map(({r,i})=>(i+1)+' · '+r.name.slice(0,72))]];
  run.rois.forEach((roi,index)=>{
   if(subtract&&run.bg===index)return;
   rows.push([(index+1)+' · '+roi.label,...approved.map(({r})=>{
    const v=r.values[index];return (subtract?corrected(run,r,v):v.mean)??''
   })])
  });
  check(rows.length>1,'需要至少一个非背景选区。');
  return rows
 }
 const api={plan,verify,sample,matrix,longTable,corrected,states};
 if(typeof module!=='undefined')module.exports=api;
 scope.ETImageSeries=api;
 if(!scope.Lab)return;
 const {$,on,act,dialog,close,picked,notify,opts,csv,mark,own,table,ask,transfer}=Lab;
 function thumb(img,s){
  const canvas=document.createElement('canvas');
  const k=Math.min(1,370/img.width,220/img.height);
  canvas.width=Math.max(1,Math.round(img.width*k));canvas.height=Math.max(1,Math.round(img.height*k));
  const ctx=canvas.getContext('2d');
  const raw=ctx.createImageData(canvas.width,canvas.height);
  for(let y=0;y<canvas.height;y++)for(let x=0;x<canvas.width;x++){
   const i=Math.floor(img.height*(y+.5)/canvas.height)*img.width+Math.floor(img.width*(x+.5)/canvas.width),j=4*(y*canvas.width+x);
   if(img.pixels){
    const v=255*img.pixels[i]/(2**s.bits-1);
    raw.data[j]=raw.data[j+1]=raw.data[j+2]=img.invert?255-v:v;raw.data[j+3]=255
   }else for(let c=0;c<4;c++)raw.data[j+c]=img.rgba[4*i+c]
  }
  ctx.putImageData(raw,0,0);
  return canvas.toDataURL('image/png')
 }
 function mount({s,img,source,bundled,markup}){
  let images=new Map();
  const label=()=>$('image-series').textContent=s.batch?'批次复核 · '+s.batch.rows.length:'批量测量';
  label();act('image-series',()=>s.batch?review():setup());
  function setup(){
   check(img,'请先连接原图。');check(s.rois.length,'请先在图中创建选区。');
   const showDemo=!!s.field&&s.field<4;
   dialog('在整批图像上复用选区','<p>本次使用 <b>'+s.width+' × '+s.height+' px · '+s.bits+' 位 · '+s.channel+' 通道</b>，共 '+s.rois.length+' 个选区。'+(s.bg>=0?'逐图使用第 '+(s.bg+1)+' 区作为背景。':'保留各区域的原始读数。')+'</p>'+
    '<p>仅复制像素坐标，不会配准或缩放。请核对每张图中的位置、采集条件和像素尺寸。相同内容只测一次，尺寸与位深不符的图单独列出。</p>'+
    '<p class="small">本机逐张读取，最多 200 张或 6,000 个选区。项目保留测量表与文件指纹，缩略图仅供当次复核。'+(s.batch?'完成后会替换上一次批次，请先下载需要保留的结果。':'')+'</p>'+
    '<div class="row"><button id="select-series" class="primary">选择本机多张图</button><input type="file" multiple id="series-files" accept=".png,.jpg,.jpeg,.tiff,.tif" hidden>'+
    (showDemo?'<button id="series-example">用三张教学图试用</button>':'')+'</div>');
   act('select-series',()=>$('series-files').click());
   picked('series-files',files=>run(files.map(f=>({name:f.name,load:()=>source(f)})),false));
   if(showDemo)act('series-example',()=>run([1,2,3].map(i=>({name:'Field 0'+i+'.png',load:()=>bundled(i)})),true))
  }
  async function run(files,teaching){
   const batch=plan(s,files.length),thumbs=new Map();
   let stop=false;
   const d=dialog('批量测量','<div class="stack"><progress id="series-progress" value="0" max="'+files.length+'"></progress><output id="series-name"></output><button id="series-stop">中止本次测量</button></div>');
   d.addEventListener('close',()=>{stop=true},{once:true});act('series-stop',()=>{stop=true;close()});
   for(const item of files){
    if(stop||!d.open)return;
    $('series-name').textContent=(batch.rows.length+1)+' / '+files.length+' · '+item.name;
    await new Promise(r=>setTimeout(r,12));
    if(stop||!d.open)return;
    let pair;
    try{
     pair=await item.load();if(stop||!d.open)return;
     const row=sample(batch,item.name,pair);
     thumbs.set(row.digest,thumb(pair.parsed,batch));batch.rows.push(row)
    }catch(e){
     batch.rows.push({name:item.name,issue:String(e.message||'读取失败').slice(0,500),digest:pair?.digest||'',review:states[2],note:''})
    }
    if(stop||!d.open)return;
    $('series-progress').value=batch.rows.length;
   }
   verify(batch,s);
   if(!batch.rows.some(row=>!row.issue)&&s.batch){
    dialog('没有可测量的图像','<p>已保留原批次。</p>'+table(['文件','原因'],batch.rows.map(r=>[r.name,r.issue]))+'<button id="unread">下载异常表</button>');
    act('unread',()=>csv('ExperiImage-issues',longTable(batch)));return
   }
   images=thumbs;s.batch=batch;label();
   if(teaching)mark();else own('测量完成。请逐项确认后再合并读数。');
   review()
  }
  function review(){
   const b=s.batch;
   const draw=(r,i)=>{
    const pic=images.get(r.digest);
    const photo=r.issue?'<div class="series-empty">已跳过</div>':pic?'<figure><img alt="'+esc(r.name)+'" src="'+pic+'"><svg aria-hidden="true" viewBox="0 0 '+b.width+' '+b.height+'">'+b.rois.map((x,j)=>markup(x,j,true,Math.max(.45,b.width/270),false)).join('')+'</svg></figure>':'<div class="series-empty">重连原图查看位置</div>';
    return '<section class="series-entry" data-row="'+i+'">'+photo+'<div class="stack dense"><div class="head"><b>'+(i+1)+' · '+esc(r.name)+'</b><small class="small mono">'+esc(r.digest?.slice(0,12))+'</small></div>'+
     (r.issue?'<p class="warn">'+esc(r.issue)+'</p>':
       '<div class="row"><select aria-label="文件 '+(i+1)+' 复核" data-review="'+i+'">'+opts(states,r.review)+'</select><input data-note="'+i+'" maxlength="250" aria-label="文件 '+(i+1)+' 说明" placeholder="复核说明" value="'+esc(r.note)+'"></div>'+
       '<details '+(b.rois.length<=4&&i<4?'open':'')+'><summary>查看 '+b.rois.length+' 个选区</summary>'+table(['选区','像素','均值','扣背景','满量程'],r.values.map((m,j)=>[(j+1)+' · '+b.rois[j].label,m.n,fmt(m.mean),fmt(corrected(b,r,m)),m.peak]))+'</details>')+'</div></section>'
   };
   dialog('批次复核 · '+b.channel+' 通道','<p class="small">'+b.width+' × '+b.height+' px · '+b.bits+' 位 · '+b.rois.length+' 个选区。批次保存测量时的坐标和通道，之后编辑单图不会改变批次。请核对位置，重叠区域或同一样本的图像不能当作独立重复。</p>'+
    '<div class="row" id="series-actions"><button id="series-long">全部明细 CSV</button>'+
    (b.bg>=0?'<label class="check"><input type="checkbox" id="series-corrected">矩阵使用扣背景值</label>':'')+
    '<button id="series-wide">已确认矩阵 CSV</button><button class="primary" id="series-analysis">探索矩阵 ↗</button>'+
    (img?'<button id="series-reset">重新测量</button>':'')+
    '<button id="series-refill">按指纹恢复预览</button><input type="file" multiple id="series-reload" hidden><button id="series-clear" class="danger">移除批次</button></div>'+
    '<div id="series-status" class="head" role="status"></div><div id="series-results">'+b.rows.map(draw).join('')+'</div><button id="series-done">返回单图</button>');
   const stats=()=>{
    const approved=b.rows.filter(r=>r.review===states[1]).length,issues=b.rows.filter(r=>r.issue).length,excluded=b.rows.filter(r=>!r.issue&&r.review===states[2]).length;
    $('series-status').textContent='已确认 '+approved+'　待复核 '+(b.rows.length-issues-excluded-approved)+'　手动排除 '+excluded+'　跳过 '+issues;
    $('series-wide').disabled=$('series-analysis').disabled=!approved
   };
   stats();
   on('series-results','input',e=>{
    const t=e.target;
    if(t.hasAttribute('data-note'))b.rows[t.dataset.note].note=t.value;
    else if(t.hasAttribute('data-review')){b.rows[t.dataset.review].review=t.value;stats()}
    else return;
    mark()
   });
   act('series-long',()=>csv('ExperiImage-all',longTable(b)));
   const sub=()=>$('series-corrected')?.checked===true;
   act('series-wide',()=>csv('ExperiImage-'+b.channel+(sub()?'-corrected':'-mean'),matrix(b,sub())));
   act('series-analysis',()=>transfer('analysis',{table:D.csvText(matrix(b,sub()),false),source:'series',unit:'a.u.',label:'图像批次 · '+b.channel+(sub()?' · 扣背景均值':' · 均值')}));
   if(img)act('series-reset',setup);
   act('series-done',close);
   act('series-clear',async()=>{
    if(!await ask('清除本次测量表与复核状态，保留当前图像和选区。','移除批次','移除'))return;
    delete s.batch;images.clear();label();close();mark('已移除批次。单图选区保持不变。')
   });
   act('series-refill',()=>$('series-reload').click());
   picked('series-reload',async files=>{
    check(files.length<=MAX_FRAMES,'一次最多选择 200 张图片。');
    let n=0;
    const target=$('series-status');
    for(const f of files){
     if(!target.isConnected||!$('editor').open)return;
     target.textContent='正在核对 '+f.name+'…';
     try{
      const pair=await source(f);
      if(!b.rows.some(r=>!r.issue&&r.digest===pair.digest)||pair.parsed.width!==b.width||pair.parsed.height!==b.height)continue;
      images.set(pair.digest,thumb(pair.parsed,b));n++;
     }catch{/* Unreadable images cannot replace an existing preview. */}
    }
    if(!target.isConnected||!$('editor').open)return;
    review();$('series-status').textContent+='　匹配 '+n+' / '+files.length+' 份文件。测量表未变。'
   })
  }
 }
 api.mount=mount
})(globalThis);
