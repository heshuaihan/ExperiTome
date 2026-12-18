/* SPDX-License-Identifier: MIT
 * Return to the tool that created an explicitly saved attachment.
 * The short-lived ticket points at an existing tab draft. The URL contains
 * only an opaque nonce. No record, path, attachment or input enters the URL.
 */
(() => {
  'use strict';
  const root=new URL('../',document.currentScript.src);
  const book='assets/experinote/workbench.html';
  const store='experitome.workbench.v1',ticket='experitome.resume.v1';
  const routes=new Map([
    ['ExperiSequence.map.v1',['sequence/map.html','#sm-file','图谱与关联序列']],
    ['ExperiImage-1',['assets/experiimage/index.html','#restore','批次标注']],
    ['ExperiImage.gel.v1',['image/gel.html','#gel-open','泳道标注']],
    ['ExperiVisualization-project-v1',['visualization/plot.html','#project-file','图表项目']],
    ['ExperiVisualization-composition-v1',['visualization/compose.html','#fc-file','示意图']],
    ['ExperiAtlas.study-compare',['data/study-compare.html','input[type=file][aria-label="重开比较记录"]','比较记录']],
    ['ExperiPathway',['assets/experipathway/index.html','#restore','通路会话']]
  ]);
  const labs=new Map([
    ['protocol','方法对照'],['tool','样品工作台'],['sequence','序列项目'],['image','图像测量'],
    ['analysis','数据探索'],['atlas','多表检索'],['pathway','通路比较'],['visualization','论文图版']
  ]);
  function identify(asset) {
    if(!/\.json$/i.test(asset?.name)||typeof asset.text!=='string')return;
    try {
      const doc=JSON.parse(asset.text);
      if(doc?.format==='ExperiTome-project-1'&&labs.has(doc.space)&&doc.data&&typeof doc.data==='object'){
        return {path:'assets/lab/index.html?space='+doc.space,selector:'#project-file',label:labs.get(doc.space)};
      }
      const route=routes.get(doc?.format);
      if(route)return {path:route[0],selector:route[1],label:route[2]};
    } catch {}
  }
  const onPage=path=>{
    const expected=new URL(path,root);
    return expected.pathname===location.pathname&&(!expected.searchParams.has('space')||
      new URL(location.href).searchParams.get('space')===expected.searchParams.get('space'))
  };
  function open(record,index) {
    if(!onPage(book))throw Error('请从工作站打开附件。');
    const route=identify(record.assets[index]);
    if(!route)throw Error('无法识别这个项目文件。');
    const state=JSON.parse(sessionStorage.getItem(store));
    const saved=state?.records?.find(r=>r.id===record.id);
    if(state?.active!==record.id||saved?.assets?.[index]?.text!==record.assets[index].text)
      throw Error('当前内容尚未暂存。请先备份或下载附件。');
    const key=Array.from(crypto.getRandomValues(new Uint8Array(16)),n=>n.toString(16).padStart(2,'0')).join('');
    sessionStorage.setItem(ticket,JSON.stringify({key,id:record.id,index,at:Date.now()}));
    location.assign(new URL(route.path+'#et-resume-'+key,root));
  }
  function banner(msg) {
    const bar=document.createElement('div'),back=document.createElement('a');
    back.textContent='← 返回原记录';
    back.href=new URL(book,root).href;
    back.style.cssText='color:#145a4a;font-weight:650;white-space:nowrap';
    bar.id='et-project-return';
    bar.style.cssText='grid-column:1/-1;flex:0 0 auto;display:flex;gap:.45rem 1rem;align-items:baseline;flex-wrap:wrap;background:#edf5f0;color:#214e42;padding:.67rem 1rem;font:14px/1.55 system-ui,sans-serif;overflow-wrap:anywhere';
    bar.append(back,document.createTextNode(msg));
    (document.querySelector('main')||document.body).prepend(bar);
  }
  function receive(key){
    try{
      const job=JSON.parse(sessionStorage.getItem(ticket));
      if(!job||job.key!==key||!Number.isSafeInteger(job.index)||Math.abs(Date.now()-job.at)>120000)
        throw Error('此入口已过期，请从记录本重新打开。');
      sessionStorage.removeItem(ticket);
      const state=JSON.parse(sessionStorage.getItem(store));
      const record=state?.records?.find(r=>r.id===job.id);
      const asset=record?.assets?.[job.index];
      const route=identify(asset);
      if(!route||!onPage(route.path)||state.active!==record.id)throw Error('未找到对应的项目，请从原记录重试。');
      const input=document.querySelector(route.selector);
      if(!input||input.type!=='file'||input.disabled||typeof DataTransfer!=='function')
        throw Error('工具尚未就绪。也可以从记录本下载附件后手动打开。');
      if(route.selector==='#fc-file'&&document.querySelector('#fc-stage g[data-index]')&&
        !confirm('当前画布有内容。载入笔记中的构图会替换它，可撤销。继续吗？')){
        banner('原稿已保留。');return;
      }
      // Reuse the normal import path, including version, digest and shape checks.
      const transfer=new DataTransfer();
      transfer.items.add(new File([asset.text],asset.name,{type:'application/json'}));
      input.files=transfer.files;
      input.dispatchEvent(new Event('change',{bubbles:true}));
      const link={id:record.id,project:record.project,title:record.title};
      window.ExperiProjects.parent=Object.freeze(link);
      banner('从 ExperiNote 载入'+route.label+'。请核对下方状态，修改不会覆盖原记录。');
    }catch(e){
      banner(e?.name==='Error'?e.message:'浏览器无法读取暂存，请下载附件后手动打开。');
    }
    try{const url=new URL(location.href);url.hash='';history.replaceState(history.state,'',url)}catch{}
  }
  window.ExperiProjects={identify,open,parent:null};
  const key=/^#et-resume-([a-f0-9]{32})$/.exec(location.hash)?.[1];
  if(key&&!onPage(book)){
    const start=()=>{
      if(onPage('assets/lab/index.html')&&document.getElementById('workspace')?.getAttribute('aria-busy')!=='false'){
        addEventListener('et-lab-ready',()=>receive(key),{once:true});
      }else requestAnimationFrame(()=>receive(key))
    };
    if(document.readyState==='complete')start();
    else addEventListener('load',start,{once:true});
  }
})();
