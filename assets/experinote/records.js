/* SPDX-License-Identifier: MIT
 * Plain records are portable. An encrypted backup is only opened into memory.
 * No keys, page content or user attachments are sent to a remote service.
 */
const ResearchBook=(()=>{
  'use strict';
  const encoder=new TextEncoder(),decoder=new TextDecoder('utf8',{fatal:true});
  const format='ExperiNote-1',locked='ExperiNote-sealed-1',limits={file:32*1024*1024,records:3000};
  const text=(v,n=50000)=>{
    if(v==null)return '';
    if(typeof v!=='string'||v.length>n)throw Error('文本缺失、过长或格式不正确。');
    return v;
  };
  const uuid=()=>crypto.randomUUID?.()||Array.from(crypto.getRandomValues(new Uint32Array(4))).join('-');
  const localDate=(date=new Date())=>new Date(date-date.getTimezoneOffset()*60000).toISOString().slice(0,10);
  const editable=['title','project','tags','date','change','reason','next'];
  const max={title:220,project:90,tags:280,date:10,change:50000,reason:50000,next:50000};
  const now=()=>new Date().toISOString();
  function fields(r){
    if(!r||typeof r!=='object')throw Error('记录格式错误。');
    const doc=Object.fromEntries(editable.map(k=>[k,text(r[k],max[k])]));
    if(!/^\d{4}-\d{2}-\d{2}$/.test(doc.date)||!Number.isFinite(Date.parse(doc.date))||new Date(doc.date).toISOString().slice(0,10)!==doc.date)throw Error('日期不完整。');
    return doc;
  }
  function version(r,time=now()){return {...fields(r),saved:time}}
  const types={jpg:'image/jpeg',jpeg:'image/jpeg',png:'image/png',webp:'image/webp'};
  function asset(a){
    if(!a||typeof a!=='object'||typeof a.name!=='string'||/[\\/:*?"<>|\x00-\x1f]/.test(a.name)||a.name.length>250)throw Error('附件名称不可用。');
    const ext=a.name.split('.').at(-1).toLowerCase();
    if(Object.hasOwn(types,ext)){
      const data=text(a.base64,4200000);
      if(!/^[A-Za-z0-9+/]+={0,2}$/.test(data)||data.length%4)throw Error('图片附件格式错误。');
      return {name:a.name,base64:data,mime:types[ext]};
    }
    if(!['tsv','csv','json','txt','md'].includes(ext)||typeof a.text!=='string')throw Error('只支持文本、表格、项目 JSON、PNG、JPEG 或 WebP。');
    return {name:a.name,text:text(a.text,16*1024*1024)};
  }
  const list=(arr,n,fn)=>{
    if(arr==null)return [];
    if(!Array.isArray(arr)||arr.length>n)throw Error('记录类型或数量超出当前版本范围。');
    return arr.map((a)=>fn(a));
  };
  function record(r){
    if(!r||typeof r!=='object'||typeof r.id!=='string'||!r.id.trim()||r.id.length>140)throw Error('找不到记录标识。');
    return {id:r.id,tool:text(r.tool,120)||'ExperiNote',demo:['fields','fields-shifted'].includes(r.demo)?r.demo:'',...fields(r),source:text(r.source,1500),
      context:text(r.context,24000),created:text(r.created,50)||now(),updated:text(r.updated,50)||now(),
      template:text(r.template,32)||'lab',archived:r.archived===true,
      assets:list(r.assets,160,asset),links:list(r.links,3000,x=>text(x,140)).filter(x=>x&&x!==r.id),
      history:list(r.history,800,h=>version(h,text(h.saved,50)||now()))};
  }
  function create(data={}){return record({id:uuid(),date:localDate(),...data})}
  function parse(data){
    if(data?.format!==format||!Array.isArray(data.records))throw Error('请选择 ExperiNote 的 JSON 备份或工具下载的记录。');
    const records=list(data.records,limits.records,record);
    if(new Set(records.map(r=>r.id)).size!==records.length)throw Error('文件内有重复的记录标识，请先检查副本。');
    return records;
  }
  function serialize(records){return {format,exported:now(),records}}
  function toB64(buf){
    const a=new Uint8Array(buf);let s='';
    for(let i=0;i<a.length;i+=0x8000)s+=String.fromCharCode(...a.subarray(i,i+0x8000));
    return btoa(s);
  }
  function bytes(s){if(typeof s!=='string')throw Error('文件格式错误。');return Uint8Array.from(atob(s),x=>x.charCodeAt(0))}
  async function derive(pass,salt){
    if(!globalThis.crypto?.subtle)throw Error('浏览器没有提供本地加密能力，请使用本机回环地址或离线文件打开。');
    const key=await crypto.subtle.importKey('raw',encoder.encode(pass),'PBKDF2',false,['deriveKey']);
    return crypto.subtle.deriveKey({name:'PBKDF2',hash:'SHA-256',salt,iterations:600000},key,{name:'AES-GCM',length:256},false,['encrypt','decrypt']);
  }
  const algo=iv=>({name:'AES-GCM',iv,additionalData:encoder.encode(locked)});
  async function seal(payload,pass){
    const salt=crypto.getRandomValues(new Uint8Array(16)),iv=crypto.getRandomValues(new Uint8Array(12));
    const encrypted=await crypto.subtle.encrypt(algo(iv),await derive(pass,salt),encoder.encode(JSON.stringify(payload)));
    return {format:locked,salt:toB64(salt),iv:toB64(iv),ciphertext:toB64(encrypted)};
  }
  async function unseal(doc,pass){
    if(doc?.format!==locked)throw Error('备份版本不匹配。');
    try{
      const iv=bytes(doc.iv),salt=bytes(doc.salt);
      if(salt.length!==16||iv.length!==12)throw Error('格式不正确。');
      const clear=await crypto.subtle.decrypt(algo(iv),await derive(pass,salt),bytes(doc.ciphertext));
      return JSON.parse(decoder.decode(clear));
    }catch{throw Error('口令不正确或备份损坏，原有记录未替换。')}
  }
  // Never overwrite a divergent local version or merge links into an unrelated copy.
  function merge(local,added){
    const conflict=new Map(),seen=new Map(local.map(x=>[x.id,x]));
    for(const item of added){
      const prev=seen.get(item.id);
      if(prev&&JSON.stringify(prev)!==JSON.stringify(item))conflict.set(item.id,uuid());
    }
    let skipped=0;
    // Preserve a graph from one backup as a unit. Even an otherwise identical
    // record needs its own link if the target was restored as a divergent copy.
    const dependents=new Map();
    for(const item of added)for(const id of item.links){
      if(!dependents.has(id))dependents.set(id,[]);
      dependents.get(id).push(item.id);
    }
    const affected=[...conflict.keys()];
    for(let i=0;i<affected.length;i++)for(const id of dependents.get(affected[i])||[]){
      if(seen.has(id)&&!conflict.has(id)){conflict.set(id,uuid());affected.push(id)}
    }
    const incoming=[];
    for(const item of added){
      if(seen.has(item.id)&&!conflict.has(item.id)){skipped++;continue}
      const remap=id=>conflict.get(id)||id;
      incoming.push({...item,id:remap(item.id),links:item.links.map(remap)});
    }
    if(local.length+incoming.length>limits.records)throw Error('合并后超过本地记录上限，请先备份并分开查看。');
    return {records:[...incoming,...local],added:incoming.length,conflicts:conflict.size,skipped};
  }
  return Object.freeze({format,locked,limits,max,editable,record,parse,create,fields,version,serialize,merge,uuid,now,localDate,asset,toB64,bytes,seal,unseal,types});
})();
