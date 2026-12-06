/* Browser vault. A fresh IV and authenticated record name
   bind each encrypted note and its attachments to the correct storage key. */
const Notebook = (() => {
  'use strict';
  const format='ExperiTome-notes-v1', encoder=new TextEncoder(), decoder=new TextDecoder();
  let db, active, header;
  const random=n=>crypto.getRandomValues(new Uint8Array(n));
  const bytes=s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
  function b64(buf) {
    const arr=new Uint8Array(buf);
    let str='';
    for(let i=0;i<arr.length;i+=32768) str+=String.fromCharCode(...arr.subarray(i,i+32768));
    return btoa(str);
  }
  async function derive(password,salt) {
    const seed=await crypto.subtle.importKey('raw',encoder.encode(password),'PBKDF2',false,['deriveKey']);
    return crypto.subtle.deriveKey({name:'PBKDF2',salt:bytes(salt),iterations:600000,hash:'SHA-256'},
      seed,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);
  }
  const params=(name,iv)=>({name:'AES-GCM',iv,additionalData:encoder.encode(format+'/'+name)});
  async function seal(key,name,data) {
    const iv=random(12);
    const input=data instanceof ArrayBuffer ? data : encoder.encode(JSON.stringify(data));
    const ciphertext=await crypto.subtle.encrypt(params(name,iv),key,input);
    return {iv:b64(iv),ciphertext};
  }
  async function unseal(key,name,entry,binary=false) {
    const clear=await crypto.subtle.decrypt(params(name,bytes(entry.iv)),key,entry.ciphertext);
    return binary ? clear : JSON.parse(decoder.decode(clear));
  }
  function tx(mode,run) {
    return new Promise((resolve,reject)=>{
      const txn=db.transaction('vault',mode);
      let result;
      txn.oncomplete=()=>resolve(result?.result);
      txn.onabort=()=>reject(txn.error||Error('未能写入本机存储。'));
      try {result=run(txn.objectStore('vault'))} catch(e){txn.abort();reject(e)}
    });
  }
  const get=name=>tx('readonly',s=>s.get(name));
  const names=()=>tx('readonly',s=>s.getAllKeys());
  const requireKey=()=>{if(!active)throw Error('随手记已锁定。');return active};
  async function init() {
    if(!window.isSecureContext||!crypto.subtle||!window.indexedDB)throw Error('请用浏览器打开官网 HTTPS 地址，并允许本机存储。');
    db=await new Promise((resolve,reject)=>{
      const req=indexedDB.open('ExperiTome-notebook-v1',1);
      req.onupgradeneeded=()=>req.result.createObjectStore('vault');
      req.onerror=()=>reject(req.error);
      req.onsuccess=()=>resolve(req.result);
    });
    db.onversionchange=()=>{db.close();location.reload()};
    header=await get('header');
    return !!header;
  }
  async function check(password,meta) {
    const key=await derive(password,meta.salt);
    if(await unseal(key,'check',meta.check)!==format)throw Error('备份格式错误。');
    return key;
  }
  async function unlock(password) {
    if(header) {
      try{active=await check(password,header)}catch{throw Error('密码不正确，或本机数据已损坏。')}
      return;
    }
    if(password.length<12||!password.trim())throw Error('请设置至少 12 个字符的密码。');
    const salt=b64(random(16)),key=await derive(password,salt);
    const meta={salt,check:await seal(key,'check',format)};
    try {await tx('readwrite',s=>s.add(meta,'header'))}
    catch(e){if(e.name==='ConstraintError')throw Error('其他标签页已创建随手记，请刷新后解锁。');throw e}
    header=meta;active=key;
  }
  async function save(row,photo,voice,queue=false) {
    const key=requireKey(), entries=[];
    const note={...row,created:new Date().toISOString(),done:false};
    for(const [kind,file] of [['photo',photo],['voice',voice]]) {
      if(!file)continue;
      if(!file.size||file.size>12*1024*1024)throw Error('单个附件最大 12 MiB。');
      note[kind+'_name']=file.name.slice(0,255);
      note[kind+'_mime']=file.type.split(';')[0].toLowerCase();
      const name=kind+'/'+row.id;
      entries.push([name,await seal(key,name,await file.arrayBuffer())]);
    }
    const name='note/'+row.id;
    entries.push([name,await seal(key,name,note)]);
    if(queue)entries.push(['delivery/'+row.id,'pending']);
    if(active!==key)throw Error('随手记已锁定。');
    await tx('readwrite',s=>{for(const [k,v] of entries)s.add(v,k)});
  }
  async function list(state) {
    const key=requireKey();
    const keys=(await names()).filter(k=>k.startsWith('note/'));
    const notes=await Promise.all(keys.map(async k=>unseal(key,k,await get(k))));
    return notes.filter(n=>state==='done'?n.done:!n.done&&(state!=='voice'||n.voice_name))
      .sort((a,b)=>b.created.localeCompare(a.created));
  }
  async function archive(note,done) {
    const key=requireKey(),name='note/'+note.id;
    const box=await seal(key,name,{...note,done});
    if(active!==key)throw Error('随手记已锁定。');
    await tx('readwrite',s=>s.put(box,name));
  }
  async function media(note,kind) {
    const key=requireKey(),name=kind+'/'+note.id;
    const raw=await unseal(key,name,await get(name),true);
    const mime=note[kind+'_mime']||'';
    const allowed=kind==='photo'?/^image\/(jpeg|png|webp|gif|avif|heic|heif|bmp)$/:/^audio\/(wav|x-wav|aac|mpeg|ogg|webm|mp4|x-m4a|m4a|flac|3gpp)$/;
    if(active!==key)throw Error('随手记已锁定。');
    return new Blob([raw],{type:allowed.test(mime)?mime:'application/octet-stream'});
  }
  const pack=e=>({iv:e.iv,data:b64(e.ciphertext)});
  const unpack=e=>({iv:e.iv,ciphertext:bytes(e.data).buffer});
  async function backup() {
    const key=requireKey(),keys=(await names()).filter(k=>/^(note|voice|photo)\//.test(k));
    const index=pack(await seal(key,'index',keys));
    const parts=[JSON.stringify({format,salt:header.salt,check:pack(header.check),index}).slice(0,-1),',"records":['];
    for(const [i,k] of keys.entries()){
      if(active!==key)throw Error('随手记已锁定。');
      parts.push(i?',':'',JSON.stringify(pack(await get(k))));
    }
    parts.push(']}');
    return new Blob(parts,{type:'application/json'});
  }
  async function restore(file,password) {
    const target=active;
    if(header&&!target)throw Error('此浏览器已有随手记，请先解锁，再导入备份。');
    let data;
    try {data=JSON.parse(await file.text())}catch{throw Error('无法读取文件，请选择完整的加密备份。')}
    if(data.format!==format||!Array.isArray(data.records))throw Error('请选择 ExperiTome 随手记的加密备份。');
    const meta={salt:data.salt,check:unpack(data.check)};
    let key,keys;
    try {
      key=await check(password,meta);
      keys=await unseal(key,'index',unpack(data.index));
    }catch{throw Error('备份密码不正确，或备份已损坏。')}
    const entries=[],existing=new Set(await names());
    if(!Array.isArray(keys)||keys.length!==data.records.length||new Set(keys).size!==keys.length)throw Error('备份条目不完整。');
    const indexSet=new Set(keys);
    let total=0,added=0;
    for(const [i,k] of keys.entries()){
      if(!/^(note|photo|voice)\/[a-f0-9-]{36}$/.test(k))throw Error('备份内容格式错误。');
      const [kind,id]=k.split('/'), entry=unpack(data.records[i]);
      const value=await unseal(key,k,entry,kind!=='note');
      if(!indexSet.has('note/'+id))throw Error('附件缺少关联记录。');
      const skip=existing.has('note/'+id);
      if(kind==='note'){
        if(value.id!==id||typeof value.created!=='string'||typeof value.done!=='boolean')throw Error('备份记录无效。');
        for(const type of ['voice','photo'])if(!!value[type+'_name']!==indexSet.has(type+'/'+id))throw Error('备份附件不完整。');
        total++;if(!skip)added++;
      }else if(!value.byteLength||value.byteLength>12*1024*1024)throw Error('备份附件大小异常。');
      if(!skip)entries.push([k,target?await seal(target,k,value):entry]);
    }
    if(active!==target)throw Error('请重新解锁后导入。');
    await tx('readwrite',s=>{
      if(!target)s.add(meta,'header');
      for(const [k,v] of entries)s.add(v,k);
    });
    if(!target){header=meta;active=key}
    return {added,skipped:total-added};
  }
  async function pairing(value) {
    const key=requireKey(),name='device/inbox';
    if(value===null)return tx('readwrite',s=>s.delete(name));
    if(value===undefined){
      const box=await get(name);
      return box?unseal(key,name,box):null;
    }
    const box=await seal(key,name,value);
    if(active!==key)throw Error('已锁定');
    await tx('readwrite',s=>s.put(box,name));
  }
  async function delivery(id,value){
    requireKey();
    const name='delivery/'+id;
    if(value===undefined)return get(name);
    return tx('readwrite',s=>s.put(value,name));
  }
  async function message(id){
    const key=requireKey(),name='note/'+id;
    return unseal(key,name,await get(name));
  }
  return {init,unlock,save,list,archive,media,backup,restore,pairing,delivery,message,
    pending:async()=>(await names()).filter(k=>String(k).startsWith('delivery/')).map(k=>k.slice(9)),
    lock:()=>{active=null}};
})();
