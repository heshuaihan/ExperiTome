/* SPDX-License-Identifier: MIT
 * A small, explicit, same-tab handoff. No raw inputs are sent over the network.
 * The selected snapshot can also be opened from an ExperiNote JSON file. */
(() => {
  'use strict';
  const base = new URL('../',document.currentScript.src);
  const toolURL = new URL('assets/experinote/workbench.html',base);
  const key='experitome.capture.queue.v1';
  const show=(node,text)=>{node.textContent=text;node.hidden=!text;};
  const id=()=>crypto.randomUUID?.()||Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-');
  function date(d){return new Date(d.getTime()-d.getTimezoneOffset()*60000).toISOString().slice(0,10)}
  function download(doc){
    const a=document.createElement('a');
    a.href=URL.createObjectURL(new Blob([JSON.stringify(doc)],{type:'application/json'}));
    a.download='ExperiNote-'+doc.records[0].date+'.json';a.click();
    setTimeout(()=>URL.revokeObjectURL(a.href),30000);
  }
  function methodLink(path){
    // Only canonical public method pages can become shareable links. Never copy a
    // local origin, a query (including tokens), the note itself or private material.
    const target=new URL(path,base);
    const rel=target.pathname.slice(base.pathname.length);
    if(target.origin!==base.origin||!target.pathname.startsWith(base.pathname)||
      !/^protocols\/modules\/MOD-[A-Z]+-\d{3}_[^/]+\.html$/.test(rel))return '';
    return 'https://heshuaihan.github.io/ExperiTome/'+rel+(/^#step-\d+$/.test(target.hash)?target.hash:'');
  }
  async function toPreview(source){
    const node=typeof source==='function'?await source():source;
    const canvas=document.createElement('canvas');
    const draw=(image,w,h)=>{
      if(!(w>0&&h>0))throw Error('请先打开图谱或数据图。');
      const scale=Math.min(1200/w,800/h);
      canvas.width=Math.max(1,Math.round(w*scale));
      canvas.height=Math.max(1,Math.round(h*scale));
      const ctx=canvas.getContext('2d');
      ctx.fillStyle='white';ctx.fillRect(0,0,canvas.width,canvas.height);
      ctx.drawImage(image,0,0,canvas.width,canvas.height);
    };
    if(node instanceof HTMLCanvasElement)draw(node,node.width,node.height);
    else if(node instanceof SVGSVGElement){
      const svg=node.cloneNode(true),{width,height}=node.viewBox.baseVal;
      if(!width||!height||svg.querySelector('image,script,foreignObject,iframe,object'))throw Error('此图无法生成预览。');
      svg.querySelectorAll('metadata,desc,title,style').forEach(n=>n.remove());
      for(const e of [svg,...svg.querySelectorAll('*')]){
        for(const attr of [...e.attributes])if(/^(?:on|href|xlink:href)/i.test(attr.name))e.removeAttribute(attr.name);
      }
      const z=Math.min(1200/width,800/height);
      svg.setAttribute('width',String(Math.round(width*z)));svg.setAttribute('height',String(Math.round(height*z)));
      if(!svg.hasAttribute('font-family'))svg.setAttribute('font-family','Arial,Microsoft YaHei,sans-serif');
      const url=URL.createObjectURL(new Blob([new XMLSerializer().serializeToString(svg)],{type:'image/svg+xml'}));
      try{
        const image=new Image();image.src=url;await image.decode();draw(image,width,height);
      }finally{URL.revokeObjectURL(url)}
    }else throw Error('没有可预览的图像。');
    const data=canvas.toDataURL('image/png').split(',')[1];
    if(!data||data.length>2600000)throw Error('小图太大，请另行下载。');
    return {name:'Figure-preview.png',mime:'image/png',base64:data};
  }
  function previewOption(box,source){
    const option=box.querySelector('#artwork'),check=box.querySelector('#picture');
    if(!source)return ()=>[];
    const image=box.querySelector('#thumb'),message=box.querySelector('#preview-status');
    const label=box.querySelector('#art-label');
    label.textContent='附上图像预览（含图内可见标识）';option.hidden=false;
    let attachment,serial=0;
    check.onchange=async()=>{
      const key=++serial;
      image.hidden=true;image.removeAttribute('src');attachment=null;message.textContent='';
      const busy=on=>{for(const id of ['keep','dl'])box.querySelector('#'+id).disabled=on};
      if(!check.checked){busy(false);return}
      busy(true);message.textContent='正在生成预览…';
      try{
        const result=await toPreview(source);
        if(key!==serial)return;
        attachment=result;image.src='data:image/png;base64,'+result.base64;image.hidden=false;
        message.textContent='仅保留这张预览。汇报时另行选择是否附图。';
      }catch(err){
        if(key!==serial)return;
        check.checked=false;message.textContent='预览不可用。可另存 PNG 后在记录本里添加。';
      }finally{if(key===serial)busy(false)}
    };
    return ()=>check.checked&&attachment?[attachment]:[];
  }

  function capture({tool,title,context,source,change='',reason='',next='',assets=[],attachmentNote='',preview=null}){
    const wrapper=document.createElement('dialog');
    wrapper.setAttribute('aria-label','加入研究记录');wrapper.className='et-capture';
    const host=document.createElement('div');wrapper.append(host);
    const box=host.attachShadow({mode:'open'});
    box.innerHTML='<style>'+
      ':host{display:block;color:#153933;font:15px/1.65 "Segoe UI","Microsoft YaHei",sans-serif}*{box-sizing:border-box}form{padding:22px 24px}h2{font-size:21px;margin:0}p{margin:5px 0 11px;color:#49645d}label{display:block;margin:10px 0;font-weight:600}input,textarea{font:inherit;width:100%;display:block;border:1px solid #afc6bc;border-radius:6px;padding:7px 9px;resize:vertical;color:#122f2b;background:white;margin-top:4px}input[type=checkbox]{display:inline;width:auto;margin-right:6px}textarea:focus,input:focus,button:focus-visible{outline:2px solid #4b9484;outline-offset:1px}pre{font-size:14px;line-height:1.65;white-space:pre-wrap;overflow-wrap:anywhere;background:#f0f5f2;padding:10px 13px;border-radius:6px;max-height:145px;overflow:auto;color:#304f48;font-family:inherit}nav{display:flex;flex-wrap:wrap;gap:8px;align-items:center}button,a{color:#194d44;background:white;border:1px solid #a7beb5;border-radius:6px;font-weight:600;font-size:14px;line-height:1.5;font-family:inherit;padding:8px 11px;cursor:pointer;text-decoration:none}button.primary,a{background:#155349;color:#fff;border-color:#155349}button:disabled{cursor:default;opacity:.57}.small{font-size:13px;color:#59716b}.close{float:right}#msg{font-size:14px;margin:10px 0 0}#open{display:inline-block;margin-top:8px}#open[hidden],label[hidden]{display:none}</style>'+
      '<form><button class="close" type="button">关闭</button><h2>加入研究记录</h2><p class="origin"></p>'+
      '<label>标题<input id="title" maxlength="220" required></label><pre tabindex="0"></pre>'+
      '<label>项目（选填）<input id="project" maxlength="90" list="projects" placeholder="输入项目名称，或选择已有项目"></label><datalist id="projects"></datalist>'+
      '<label id="link-row" hidden><input type="checkbox" id="link-back"><span></span></label>'+
      '<label>这次的做法或观察<textarea id="change" rows="2" maxlength="10000"></textarea></label>'+
      '<label>理由与限制<textarea id="reason" rows="2" maxlength="10000"></textarea></label>'+
      '<label>下一步<input id="next" maxlength="4000"></label>'+
      '<label id="add"><input id="with" type="checkbox">附上可重新打开的文件 <span></span></label>'+
      '<label id="artwork" hidden><input type="checkbox" id="picture"><span id="art-label"></span></label>'+
      '<img id="thumb" alt="将随记录保存的小图" style="max-width:100%;height:auto;max-height:220px" hidden><div id="preview-status" class="small" role="status"></div>'+
      '<p class="small">暂存只在当前标签页保留。下载的记录为明文，请妥善保管。不会自动上传。</p>'+
      '<nav><button class="primary" id="keep" type="submit">暂存到 ExperiNote</button><button type="button" id="dl">下载记录 JSON</button></nav>'+
      '<p id="msg" role="status" hidden></p><a id="open" hidden>打开 ExperiNote →</a></form>';
    const $=s=>box.querySelector(s);
    const original=String(context||'');
    const info=original.length<=24000?original:original.slice(0,23984)+'…（记录节选）';
    title=String(title||'').slice(0,220);
    change=String(change||'').slice(0,10000);reason=String(reason||'').slice(0,10000);next=String(next||'').slice(0,4000);
    $('.origin').textContent=tool;$('#title').value=title; $('pre').textContent=info;
    const parent=window.ExperiProjects?.parent;
    try{
      const draft=JSON.parse(sessionStorage.getItem('experitome.workbench.v1'));
      const names=new Set((draft?.records||[]).map(r=>r.project?.trim()).filter(Boolean));
      for(const n of names)$('#projects').append(new Option(n,n));
    }catch{}
    if(parent){
      $('#project').value=parent.project;
      $('#link-row').hidden=false;$('#link-back').checked=true;
      $('#link-row span').textContent='与原记录关联　'+(parent.title||'无标题记录');
    }
    $('#change').value=change;$('#reason').value=reason;$('#next').value=next;
    $('#add').hidden=!assets.length;
    $('#add span').textContent=assets.map(a=>a.name).join('、')+(attachmentNote?'。'+attachmentNote:''); $('#open').href=toolURL.href;
    const tooBig=assets.length>(preview?159:160)||assets.some(a=>!a.name||a.name.length>250||/[\\/:*?"<>|\x00-\x1f]/.test(a.name)||
      !/\.(txt|tsv|csv|md|json)$/i.test(a.name)||typeof a.text!=='string'||a.text.length>16*1024*1024)||
      new Blob([JSON.stringify(assets)]).size>(preview?19:22)*1024*1024;
    if(tooBig){
      $('#with').disabled=true;
      $('#add span').textContent='此附件超出工作站支持的格式或大小。请在原工具另行保存，仍可暂存摘要。';
    }
    const pictures=previewOption(box,preview);
    const created=new Date(),uid=id();
    const item=()=>({id:uid,tool,project:$('#project').value.trim(),links:parent&&$('#link-back').checked?[parent.id]:[],date:date(created),created:created.toISOString(),updated:new Date().toISOString(),
      title:$('#title').value.trim(),context:info,source:source||location.pathname.slice(base.pathname.length),change:$('#change').value,
      reason:$('#reason').value,next:$('#next').value,assets:[...($('#with').checked?assets:[]),...pictures()],history:[]});
    if(tool==='ExperiProtocol'){
      const draft=document.createElement('button');draft.type='button';draft.id='feedback';draft.textContent='下载方法反馈草稿';
      draft.onclick=()=>{
        const r=item();if(!r.title.trim()||!r.change.trim()){show($('#msg'),'请先填写标题和这次的观察或改动。');return}
        const lines=[r.title,r.context.split('\n')[0],r.date,'','原步骤　'+(methodLink(r.source)||r.source),'链接指向会更新的页面，请核对上方所记版本。',
          '','这次的做法或观察',r.change,'','理由与限制',r.reason||'未填写','','下一步',r.next||'未填写'];
        const a=document.createElement('a');a.href=URL.createObjectURL(new Blob(['\uFEFF',lines.join('\n')],{type:'text/plain;charset=utf-8'}));
        a.download='ExperiProtocol-feedback-'+r.date+'.txt';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
        show($('#msg'),'只生成本地草稿。分享前请核对其中的文字和链接。');
      };
      $('nav').append(draft);
    }
    const form=$('form');
    form.onsubmit=e=>{
      e.preventDefault();
      if($('#keep').disabled)return;
      const record=item();if(!record.title){$('#title').focus();return}
      try{
        const existing=JSON.parse(sessionStorage.getItem(key)||'[]');
        const records=existing.filter(x=>x.id!==uid);records.push(record);
        sessionStorage.setItem(key,JSON.stringify(records));
        show($('#msg'),'已暂存。可继续工作，或打开工作站整理并导出。');
        $('#open').hidden=false;$('#keep').textContent='更新暂存记录';
      }catch{show($('#msg'),'暂存空间不足或不可用。可下载记录文件，稍后在工作站打开。')}
    };
    $('#dl').onclick=()=>{if(form.reportValidity()&&item().title){download({format:'ExperiNote-1',records:[item()]});show($('#msg'),'已生成记录文件，可在 ExperiNote 中导入。')}};
    $('.close').onclick=()=>wrapper.close();wrapper.addEventListener('close',()=>wrapper.remove());
    wrapper.style.cssText='width:min(94vw,610px);max-width:94vw;max-height:92dvh;overflow:auto;margin:auto;position:fixed;inset:0;padding:0;border:1px solid #b5cbc3;background:white;border-radius:15px;box-shadow:0 14px 100px #082e2866';
    document.body.append(wrapper);wrapper.showModal();$('#title').focus();
  }
  window.ExperiRecord=Object.freeze({capture});
  const meta=document.querySelector('.protocol-meta');
  if(!meta)return;
  const version=meta.innerText.trim().replace(/\s+/g,' ');
  // Summaries come from the dated module metadata and its method history.
  // A later method revision must not inherit a prior review.
  const catalog={
    'MOD-PROT-001':{version:'0.4',checked:'2026-10-17',scope:'BCA 定量与结果记录',evidence:'产品资料核对与本站方法记录',update:'页面补充了结果判读和交接说明。',limits:'具体样品的适用性仍须另行评估。'},
    'MOD-PROT-002':{version:'0.6',checked:'2026-10-19',scope:'蛋白沉淀与复溶的工作记录',evidence:'维护者确认的选项及文献对照',update:'区分了各轮记录，并补充检查与局限。',limits:'保留的是当前工作条件，未登记独立验证。'},
    'MOD-PROT-003':{version:'0.6',checked:'2026-10-19',scope:'蛋白质组前处理方法记录',evidence:'产品资料与本站工作条件分别记录',update:'页面更新了条件选择与前后步骤交接说明。',limits:'现场选择与产品原文需分开引用。'}
  };
  const permalink=methodLink(location.href);
  if(permalink){
    const share=document.createElement('div'),copy=document.createElement('button'),notice=document.createElement('span');
    const hint=document.createElement('input');hint.readOnly=true;hint.hidden=true;hint.setAttribute('aria-label','方法版本和公开链接');
    share.className='et-method-share';copy.type='button';copy.textContent='复制方法版本和链接';notice.setAttribute('role','status');
    copy.onclick=async()=>{
      const txt=(document.querySelector('h1')?.innerText.trim()||'实验方法')+' · '+version+' '+permalink+' （页面可能更新，请核对所引版本）';
      hint.hidden=true;
      try{
        await navigator.clipboard.writeText(txt);
        notice.textContent='已复制版本和公开链接。线上页面可能更新，私人记录未包含在内。';
      }catch{
        hint.value=txt;hint.hidden=false;hint.focus();hint.select();
        notice.textContent='请手动复制。链接指向会更新的公开页面。';
      }
    };
    share.append(copy,notice,hint);meta.append(share);
  }
  const code=version.match(/MOD-PROT-\d{3}/)?.[0],entry=catalog[code];
  if(entry&&version.includes('v'+entry.version)&&!version.includes('English')){
    const detail=document.createElement('details');detail.className='et-provenance';
    const head=document.createElement('summary');head.textContent='来源与适用范围　·　上次方法核对 '+entry.checked;
    const list=document.createElement('dl');
    for(const [k,v] of [['整理与维护','Shuaihan He（何帅涵） · ExperiTome'],['适用范围',entry.scope],['依据',entry.evidence],
      ['最近修订',entry.update],['使用限制',entry.limits+' 本页为草案，文档核对不代表实验验证。']]){
      const term=document.createElement('dt'),body=document.createElement('dd');term.textContent=k;body.textContent=v;list.append(term,body);
    }
    detail.append(head,list);meta.after(detail);
  }
  for(const [index,step] of Array.from(document.querySelectorAll('main .protocol-step')).entries()){
    const header=step.querySelector('h3,h4');
    if(!header)continue;
    if(!step.id)step.id='step-'+(index+1);
    const title=header.innerText.trim().replace(/\s+/g,' ');
    const b=document.createElement('button');b.type='button';b.className='et-step-note';
    b.textContent='记录这一步的修改';b.setAttribute('aria-label','记录这一步的修改 · '+title);
    b.onclick=()=>{
      const copy=step.cloneNode(true);
      copy.querySelectorAll('button,.anchorjs-link,details,.reading-tools').forEach(el=>el.remove());
      const text=copy.textContent.replace(/\s+/g,' ').trim();
      capture({tool:'ExperiProtocol',title:document.querySelector('h1')?.innerText.trim()+' · '+title,
        source:location.pathname.slice(base.pathname.length)+'#'+step.id,
        context:version+'\n'+(text.length>3000?text.slice(0,3000)+'…（节选）':text)});
    };
    step.append(b);
  }
})();
