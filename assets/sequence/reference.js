'use strict';
window.ExperiWormReference = (() => {
  const folder = new URL('ce11/', document.currentScript.src);
  const complement = {A:'T',C:'G',G:'C',T:'A',N:'N'};
  const reverse = text => Array.from(text).reverse().map(base=>complement[base]).join('');
  let manifest, directory;
  const chunks = new Map();
  async function fetchOK(url) {
    const response = await fetch(url);
    if (!response.ok) throw Error('参考文件读取失败：'+url.pathname.split('/').pop());
    return response;
  }
  async function unpack(name) {
    const buffer = await (await fetchOK(new URL(name,folder))).arrayBuffer();
    const hash = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',buffer)),v=>v.toString(16).padStart(2,'0')).join('');
    if (hash!==manifest.files[name]) throw Error('参考文件校验失败，请重新加载。');
    return new Response(new Blob([buffer]).stream().pipeThrough(new DecompressionStream('gzip'))).text();
  }
  async function catalog() {
    if (!manifest) manifest = await (await fetchOK(new URL('manifest.json',folder))).json();
    if (!directory) {
      const genes = JSON.parse(await unpack('genes.gz'));
      directory = Object.entries(genes).map(([name,rows])=>({name,rows,terms:[name,...rows.map(r=>r[0])].join(' ').toLowerCase()}));
    }
    return directory;
  }
  async function locus(gene,row,up,down) {
    const [accession,chrom,strand,a,b,cdsA,cdsB,exons] = row;
    const positive = strand==='+', length=manifest.chromosomes[chrom];
    const lo=Math.max(0,a-(positive?up:down)), hi=Math.min(length,b+(positive?down:up));
    const size=manifest.chunkSize, first=Math.floor(lo/size), last=Math.floor((hi-1)/size);
    const pieces=[];
    for(let i=first;i<=last;i++) {
      const key=chrom+'-'+i+'.gz';
      if(!chunks.has(key)){
        const seq=await unpack(key);
        if(chunks.size>=6)chunks.delete(chunks.keys().next().value);
        chunks.set(key,seq);
      }
      pieces.push(chunks.get(key).slice(Math.max(0,lo-i*size),Math.min(size,hi-i*size)));
    }
    const genomic=pieces.join('');
    if(genomic.length!==hi-lo)throw Error('窗口与基因组长度不符。');
    const local=([x,y])=>positive?[x-lo+1,y-lo]:[hi-y+1,hi-x];
    const asc=parts=>parts.map(local).sort((x,y)=>x[0]-y[0]);
    const features=[];
    function add(type,name,parts,color,strand=1) {
      const positions=asc(parts.filter(([x,y])=>y>x));
      if(positions.length)features.push({type,name,parts:positions,strand,color});
    }
    add('misc_feature','上游区段',[positive?[lo,a]:[b,hi]],'#929d83',0);
    add(cdsA<cdsB?'mRNA':'ncRNA',gene+' · '+accession,exons,'#536e95');
    const ordered=positive?exons:[...exons].reverse();
    ordered.forEach((part,i)=>add('exon','exon '+(i+1),[part],'#568b8d'));
    if(cdsA<cdsB) {
      add('CDS','CDS · '+accession,exons.map(([x,y])=>[Math.max(x,cdsA),Math.min(y,cdsB)]),'#2b8065');
      add(positive?"5'UTR":"3'UTR",positive?'5′ UTR':'3′ UTR',exons.map(([x,y])=>[x,Math.min(y,cdsA)]),'#af8052');
      add(positive?"3'UTR":"5'UTR",positive?'3′ UTR':'5′ UTR',exons.map(([x,y])=>[Math.max(x,cdsB),y]),'#af8052');
    }
    add('misc_feature','下游区段',[positive?[b,hi]:[lo,a]],'#929d83',0);
    return window.ExperiSequenceFiles.validate({name:gene+' · '+accession,source:'UCSC ce11 · NCBI RefSeq · '+chrom+':'+(lo+1)+'–'+hi+' ('+strand+')',
      topology:'linear',sequence:positive?genomic:reverse(genomic),features,reference:{assembly:'WBcel235',accession,chrom,strand,start:lo+1,end:hi,
      upstream:positive?a-lo:hi-b,downstream:positive?hi-b:a-lo}});
  }
  function attach(onOpen) {
    const el=key=>document.getElementById('ref-'+key);
    let entries=[], matches=[],pending=0;
    const selected=()=>matches[Number(el('gene').value)];
    function transcripts(){
      const gene=selected(), query=el('query').value.trim().toLowerCase();
      el('tx').replaceChildren(...(gene?.rows||[]).map((r,i)=>new Option(r[0]+' · '+r[1]+':'+(r[3]+1)+'–'+r[4]+' ('+r[2]+')',i)));
      if(gene){const exact=gene.rows.findIndex(r=>r[0].toLowerCase()===query);if(exact>=0)el('tx').value=exact;}
      el('open').disabled=!gene;
    }
    function filter(){
      const q=el('query').value.trim().toLowerCase();
      matches=q?entries.filter(g=>g.terms.includes(q)):[];
      matches.sort((x,y)=>Number(y.name.toLowerCase()===q)-Number(x.name.toLowerCase()===q)||x.name.localeCompare(y.name));
      el('status').textContent=q?'找到 '+matches.length+' 个名称'+(matches.length>80?'，显示前 80 个':''):'可输入基因名或转录本编号。';
      matches=matches.slice(0,80);el('gene').replaceChildren(...matches.map((g,i)=>new Option(g.name,i)));transcripts();
    }
    el('panel').ontoggle=async()=>{
      if(!el('panel').open||entries.length)return;
      el('status').textContent='正在读取本站参考索引…';
      try{entries=await catalog();filter();}catch(err){el('status').textContent=err.message;}
    };
    el('query').oninput=filter;el('gene').onchange=transcripts;
    el('open').onclick=async()=>{
      const g=selected(),tx=g?.rows[+el('tx').value],up=el('up').valueAsNumber,down=el('down').valueAsNumber;
      if(!tx || ![up,down].every(n=>Number.isInteger(n)&&n>=0&&n<=10000)){el('status').textContent='请填写 0 至 10,000 bp 的整数。';return;}
      const id=++pending;el('open').disabled=true;
      try{const d=await locus(g.name,tx,up,down);if(id===pending && onOpen(d))el('panel').open=false;}
      catch(err){el('status').textContent=err.message;}finally{el('open').disabled=!selected();}
    };
  }
  return {attach,catalog,locus};
})();