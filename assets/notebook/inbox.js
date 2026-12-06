/* Optional owner-only delivery. The private decryption key never enters this page. */
const Inbox=(()=>{
  'use strict';
  const el=id=>document.getElementById(id);
  const pin='c24278d1269a235d3c76446374c17348cdf427a787f636e650600c81400d8633';
  const utf=new TextEncoder(),branch='mobile-v1';
  let device=null,controller=null,refresh=()=>{},running=false,again=false;
  const connected=()=>!!device;
  const status=(msg,error=false)=>{
    el('delivery-status').textContent=msg;
    el('delivery-status').classList.toggle('error',error);
  };
  function render(){
    el('inbox-summary').textContent=device?'私人收件箱 · 已连接':'私人收件箱 · 维护者连接';
    el('storage-mode').textContent=device?'新记录自动加密发送，送达后可在电脑整理。':'本机加密保存。换设备前请导出备份。';
    el('unpair').hidden=!device;
    el('pair-form').hidden=!!device;
    el('retry').hidden=true;
  }
  const hex=async(algorithm,buf)=>Array.from(new Uint8Array(await crypto.subtle.digest(algorithm,buf)),n=>n.toString(16).padStart(2,'0')).join('');
  const blobId=async buf=>hex('SHA-1',await new Blob(['blob '+buf.byteLength+'\0',buf]).arrayBuffer());
  function asBase64(buf){
    const bytes=new Uint8Array(buf),chunks=[];
    for(let i=0;i<bytes.length;i+=24576)chunks.push(btoa(String.fromCharCode(...bytes.subarray(i,i+24576))));
    return chunks.join('');
  }
  async function api(signal,token,path,body,raw=false){
    signal.throwIfAborted();
    const abort=new AbortController(),stop=()=>abort.abort();
    const timer=setTimeout(stop,body?120000:45000);
    signal.addEventListener('abort',stop,{once:true});
    try{
      const headers={Authorization:'Bearer '+token,Accept:raw?'application/vnd.github.raw+json':'application/vnd.github+json'};
      if(body)headers['Content-Type']='application/json';
      const res=await fetch('https://api.github.com'+path,{method:body?'PUT':'GET',headers,body:body&&JSON.stringify(body),
        signal:abort.signal,redirect:'error',credentials:'omit',cache:'no-store',referrerPolicy:'no-referrer'});
      if(raw&&res.status===404)return null;
      if(!res.ok)throw Error([401,403,404].includes(res.status)?'请核对令牌有效期、仓库选择和 Contents 读写权限。':'GitHub 未确认接收（'+res.status+'）。');
      return raw?await res.arrayBuffer():await res.json();
    }catch(e){
      if(e.name==='AbortError'||e.name==='TypeError')throw Error('暂时连不上 GitHub，请检查网络后重试。');
      throw e;
    }finally{clearTimeout(timer);signal.removeEventListener('abort',stop)}
  }
  async function destination(signal,token){
    const repos=await api(signal,token,'/user/repos?visibility=private&per_page=2');
    const repo=repos[0];
    if(repos.length!==1||!repo.private||repo.visibility!=='private'||repo.id!==1483186720||
       repo.archived||repo.has_pages||repo.owner.login!=='heshuaihan'||!/^heshuaihan\/[\w.-]+$/.test(repo.full_name))
      throw Error('请只授权站主的一个私人收件箱仓库。');
    const path='/repos/'+repo.full_name+'/contents/';
    const cfg=await api(signal,token,path+'recipient.json?ref='+branch);
    const meta=JSON.parse(atob(cfg.content));
    const der=Uint8Array.from(atob(meta.spki),c=>c.charCodeAt(0));
    if(meta.version!==1||await hex('SHA-256',der)!==pin)throw Error('接收密钥不匹配，已停止发送。');
    const key=await crypto.subtle.importKey('spki',der,{name:'RSA-OAEP',hash:'SHA-256'},false,['encrypt']);
    return {key,path};
  }
  async function packet(id,key){
    const meta=await Notebook.message(id);
    if(id!==meta.id)throw Error('记录编号不匹配。');
    const parts=[];
    for(const kind of ['photo','voice']){
      const file=meta[kind+'_name']?await Notebook.media(meta,kind):null;
      meta[kind+'Size']=file?.size||0;
      if(file)parts.push(file);
    }
    const manifest=utf.encode(JSON.stringify(meta)),len=new ArrayBuffer(4);
    new DataView(len).setUint32(0,manifest.length);
    const raw=crypto.getRandomValues(new Uint8Array(32)),iv=crypto.getRandomValues(new Uint8Array(12));
    const wrapped=await crypto.subtle.encrypt({name:'RSA-OAEP'},key,raw);
    const aes=await crypto.subtle.importKey('raw',raw,'AES-GCM',false,['encrypt']);
    raw.fill(0);
    const body=await crypto.subtle.encrypt({name:'AES-GCM',iv,additionalData:utf.encode('ETN1/'+id)},aes,
      await new Blob([len,manifest,...parts]).arrayBuffer());
    return new Blob(['ETN1',wrapped,iv,body]).arrayBuffer();
  }
  async function attempt(id,signal,token,dest){
    const path=dest.path+'notes/'+id+'.etn',last=await Notebook.delivery(id);
    if(!last||last==='sent')return;
    if(last!=='pending'){
      const prior=await api(signal,token,path+'?ref='+branch,null,true);
      if(prior){
        if(await blobId(prior)!==last)throw Error('编号冲突，未覆盖收件箱内容。');
        await Notebook.delivery(id,'sent');return;
      }
    }
    const encrypted=await packet(id,dest.key),sha=await blobId(encrypted);
    signal.throwIfAborted();
    await Notebook.delivery(id,sha);
    const result=await api(signal,token,path,{branch,message:'Add encrypted inbox item',content:asBase64(encrypted)});
    if(result.content?.sha!==sha)throw Error('无法确认文件完整性。');
    await Notebook.delivery(id,'sent');
  }
  async function flush(){
    if(!device||!controller)return;
    if(running){again=true;return}
    running=true;
    const signal=controller.signal,token=device;
    try{
      const ids=[];
      for(const id of await Notebook.pending())if(await Notebook.delivery(id)!=='sent')ids.push(id);
      if(!ids.length)return;
      status('已保存到本机，正在发送 '+ids.length+' 条…');
      el('retry').hidden=true;
      const dest=await destination(signal,token);
      for(const id of ids){
        if(await Notebook.pairing()!==token)throw Error('连接已更改，请刷新页面。');
        await attempt(id,signal,token,dest);
      }
      if(!signal.aborted)status('已送达私人收件箱，可在电脑整理。');
    }catch(e){
      if(!signal.aborted){status('本机已保存，还有记录未确认送达。'+e.message,true);el('retry').hidden=false}
    }finally{
      running=false;
      if(!signal.aborted)refresh();
      if(again){again=false;void flush()}
    }
  }
  async function decorate(card,row){
    const signal=controller?.signal;
    const state=await Notebook.delivery(row.id);
    if(!signal||signal.aborted)return;
    const text=document.createElement('small');
    text.className='receipt';
    text.textContent=state==='sent'?'已送达私人收件箱':state?'已保存到本机 · 待送达':'仅本机';
    card.append(text);
    if(device&&!state){
      const btn=document.createElement('button');
      btn.type='button';btn.textContent='发送到收件箱';
      btn.onclick=async()=>{
        btn.disabled=true;
        try{await Notebook.delivery(row.id,'pending');refresh();void flush()}
        catch{status('无法加入发送队列。',true);btn.disabled=false}
      };
      card.append(btn);
    }
  }
  async function start(redraw){
    refresh=redraw;
    controller?.abort();controller=new AbortController();
    const signal=controller.signal;
    try{
      const value=await Notebook.pairing();
      if(signal.aborted)return;
      device=value;render();refresh();if(device)void flush();
    }catch{if(!signal.aborted)status('本机连接信息读取失败，请重新连接。',true)}
  }
  function stop(){
    controller?.abort();device=null;controller=null;el('pair-form').reset();status('');render();
  }
  el('pair-form').onsubmit=async e=>{
    e.preventDefault();
    const token=el('inbox-key').value.trim(),signal=controller.signal;
    el('inbox-key').value='';
    if(!/^github_pat_[A-Za-z0-9_]{40,260}$/.test(token))return status('请使用 GitHub 精细授权令牌。',true);
    el('pair').disabled=true;status('正在核对私有仓库和接收密钥…');
    try{
      await destination(signal,token);signal.throwIfAborted();
      await Notebook.pairing(token);signal.throwIfAborted();
      device=token;render();el('inbox-settings').open=false;refresh();
      status('连接成功。新记录自动发送，旧记录可逐条选择。');
      void flush();
    }catch(e){if(!signal.aborted)status(e.message,true)}
    finally{el('pair').disabled=false}
  };
  el('unpair').onclick=async()=>{
    stop();
    try{await Notebook.pairing(null);await start(refresh);status('已断开。投递过的记录保留，未送达的记录会在重连后重试。')}
    catch{status('清除未成功，请锁定后重新检查。',true)}
  };
  el('retry').onclick=()=>void flush();
  window.addEventListener('online',()=>void flush());
  return {start,stop,connected,flush,decorate};
})();
