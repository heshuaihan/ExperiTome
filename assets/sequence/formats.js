'use strict';
window.ExperiSequenceFiles = (() => {
  const decoder = new TextDecoder();
  const safeText = (v,max=200) => String(v ?? '').replace(/[\r\n\0]+/g,' ').slice(0,max);
  const colors = ['#287966','#bc6e38','#4e71a0','#94719e','#8a843e'];
  const fail = msg => {throw Error(msg);};
  function annotationColor(color,fallback) {
    if(typeof color!=='string' || !/^(?:#[0-9a-f]{3,6}|[a-z ]{1,30})$/i.test(color))return fallback;
    const css=color.replace(/ /g,'');
    if(!CSS.supports('color',css) || /^(?:initial|inherit|unset|currentcolor|revert)$/i.test(css))return fallback;
    const ctx=document.createElement('canvas').getContext('2d');ctx.fillStyle=css;
    return /^#[0-9a-f]{6}$/i.test(ctx.fillStyle)?ctx.fillStyle:fallback;
  }
  const recordTypes=['引物对','单条引物','crRNA','sgRNA','质粒插入片段','基因组区段','转录本','CDS','扩增产物','探针','合成片段','测序结果','其他序列'];
  const roles={parent:'原始质粒',primer:'引物',insert:'插入片段',read:'测序结果',reference:'参考序列',other:'其他关联'};
  const featureTypes={misc_feature:'自定义区段',gene:'基因',exon:'外显子',intron:'内含子',CDS:'编码区',mRNA:'转录本',"5'UTR":'5′ UTR',"3'UTR":'3′ UTR',promoter:'启动子',terminator:'终止子',primer_bind:'引物结合区',rep_origin:'复制起点',regulatory:'调控区',protein_bind:'蛋白结合区',misc_binding:'其他结合区',ncRNA:'非编码 RNA',repeat_region:'重复区',source:'来源区段'};
  const complement=text=>text.toUpperCase().replace(/./g,b=>({A:'T',T:'A',U:'A',C:'G',G:'C',R:'Y',Y:'R',S:'S',W:'W',K:'M',M:'K',B:'V',V:'B',D:'H',H:'D',N:'N'})[b]||'N');
  const revcomp=text=>[...complement(text)].reverse().join('');
  function validate(doc) {
    if (!doc || typeof doc.sequence!=='string' || !/^[ACGTURYSWKMBDHVN]+$/i.test(doc.sequence) || doc.sequence.length>300000)
      fail('支持最多 300,000 bp 的单条核酸序列，请核对序列与格式。');
    if (!['linear','circular'].includes(doc.topology) || !Array.isArray(doc.features) || doc.features.length>4000) fail('拓扑或标注数量无效。');
    const relations = doc.relations ?? [];
    if(!Array.isArray(relations)||relations.length>250)fail('一个构建最多容纳 250 条关联。');
    const ids=new Set();
    const members=relations.map(r=>{
      if(!r || !Object.hasOwn(roles,r.role) || typeof r.id!=='string' || !/^[a-z0-9_-]{1,80}$/i.test(r.id) || ids.has(r.id))fail('关联记录的类型或编号无效。');
      ids.add(r.id);
      const sequence=r.sequence??'';
      if(typeof sequence!=='string'||sequence.length>300000||!/^[ACGTURYSWKMBDHVN]*$/i.test(sequence))fail('关联记录序列无效。');
      return {id:r.id,role:r.role,name:safeText(r.name),source:safeText(r.source,500),sample:safeText(r.sample),file:safeText(r.file,260),
        library:safeText(r.library,24),recordId:safeText(r.recordId,80),version:Number.isSafeInteger(r.version)?r.version:0,sequence:sequence.toUpperCase()};
    });
    let count=0;
    const features=doc.features.map((f,i)=>{
      if(!f || !Array.isArray(f.parts) || !f.parts.length || ![-1,0,1].includes(f.strand)) fail('标注缺少位置或链方向。');
      const parts=f.parts.map(p=>{
        if(++count>12000 || !Array.isArray(p)||p.length!==2||!p.every(Number.isSafeInteger)||p[0]<1||p[1]<p[0]||p[1]>doc.sequence.length) fail('标注坐标超出序列或区段过多。');
        return [p[0],p[1]];
      });
      const extra={};
      if(f.oligo){if(typeof f.oligo!=='string'||f.oligo.length>5000||!/^[ACGTURYSWKMBDHVN]+$/i.test(f.oligo))fail('引物序列无效。');extra.oligo=f.oligo.toUpperCase();}
      if(f.relationId){if(!ids.has(f.relationId)) fail('标注引用了缺失的构建记录。');extra.relationId=f.relationId;}
      return {...extra,name:safeText(f.name)||'区段 '+(i+1),type:/^[A-Za-z0-9_'*-]{1,16}$/.test(f.type)?f.type:'misc_feature',
        strand:f.strand,color:/^#[0-9a-f]{6}$/i.test(f.color)?f.color:annotationColor(f.color,colors[i%colors.length]),parts};
    });
    let reference;
    if(doc.reference){
      const r=doc.reference;
      if(r.assembly!=='WBcel235'||!['+','-'].includes(r.strand)||!['chrI','chrII','chrIII','chrIV','chrV','chrX','chrM'].includes(r.chrom)||
        ![r.start,r.end,r.upstream,r.downstream].every(n=>Number.isSafeInteger(n)&&n>=0)||r.start<1||r.end-r.start+1!==doc.sequence.length)fail('参考基因组坐标无效。');
      reference={assembly:r.assembly,chrom:r.chrom,strand:r.strand,start:r.start,end:r.end,accession:safeText(r.accession),upstream:r.upstream,downstream:r.downstream};
    }
    return {relations:members,...(reference?{reference}:{}),name:safeText(doc.name)||'未命名序列',sequence:doc.sequence.toUpperCase(),topology:doc.topology,features,
      source:safeText(doc.source,260),warnings:Array.isArray(doc.warnings)?doc.warnings.slice(0,12).map(s=>safeText(s,280)):[]};
  }
  function ranges(start,end,length,circular) {
    if(start>end && circular) return [[start,length],[1,end]];
    return [[start,end]];
  }
  function snap(bytes,name) {
    const view=new DataView(bytes.buffer,bytes.byteOffset,bytes.byteLength);
    const doc={name,source:name,topology:'linear',features:[],warnings:[]};
    const featurePackets=[], primerPackets=[];const other=new Set();
    for(let offset=0;offset<bytes.length;){
      if(bytes.length-offset<5) fail('SnapGene 数据包头不完整。');
      const type=bytes[offset],size=view.getUint32(offset+1),start=offset+5;
      if(size>bytes.length-start) fail('SnapGene 数据包被截断。');
      const body=bytes.subarray(start,start+size);
      if(offset===0 && (type!==9 || size!==14 || decoder.decode(body.subarray(0,8))!=='SnapGene')) fail('SnapGene 文件标识错误。');
      if(type===0){
        if(doc.sequence || size<2 || size>300001) fail('DNA 主序列长度或数量不受支持。');
        doc.topology=body[0]&1?'circular':'linear';doc.sequence=decoder.decode(body.subarray(1));
      } else if(type===10) featurePackets.push(body);
      else if(type===5) primerPackets.push(body);
      else if(type!==9) other.add(type);
      offset=start+size;
    }
    if(!doc.sequence) fail('文件中没有可读的 DNA 主序列。');
    for(const packet of featurePackets){
      const xml=new DOMParser().parseFromString(decoder.decode(packet),'application/xml');
      if(xml.querySelector('parsererror') || xml.documentElement.tagName!=='Features') fail('SnapGene 区段数据无效。');
      for(const node of xml.querySelectorAll('Feature')){
        const segments=[...node.querySelectorAll('Segment')].filter(s=>s.getAttribute('type')!=='gap');
        if(!segments.length){doc.warnings.push('有缺少坐标的标注未显示。');continue;}
        const parts=segments.flatMap(s=>{
          const m=/^(\d+)-(\d+)$/.exec(s.getAttribute('range') || '');
          if(!m) fail('SnapGene 标注含无法读取的位置。');
          return ranges(+m[1],+m[2],doc.sequence.length,doc.topology==='circular');
        });
        const dir=node.getAttribute('directionality');
        doc.features.push({name:node.getAttribute('name'),type:node.getAttribute('type'),strand:dir==='2'?-1:dir==='1'?1:0,
          color:segments[0].getAttribute('color'),parts});
      }
    }
    for(const packet of primerPackets){
      const xml=new DOMParser().parseFromString(decoder.decode(packet),'application/xml');
      if(xml.querySelector('parsererror') || xml.documentElement.tagName!=='Primers')fail('SnapGene 引物块无效。');
      const params=xml.querySelector('HybridizationParams'), n=doc.sequence.length;
      for(const primer of xml.querySelectorAll('Primer')){
        const name=primer.getAttribute('name')||'引物', oligo=(primer.getAttribute('sequence')||'').replace(/\s/g,'').toUpperCase(), seen=new Set();
        for(const site of primer.querySelectorAll('BindingSite')){
          const m=/^(\d+)-(\d+)$/.exec(site.getAttribute('location')||'');
          if(!m){doc.warnings.push('有一个引物位点的坐标格式无法识别。');continue;}
          const annealed=site.getAttribute('annealedBases'),tm=site.getAttribute('meltingTemperature');
          if(annealed && annealed.length<Number(params?.getAttribute('minContinuousMatchLen')||0))continue;
          if(tm!==null && Number(tm)<Number(params?.getAttribute('minMeltingTemperature')||0))continue;
          const strand=site.getAttribute('boundStrand')==='1'?-1:1, key=m[0]+'/'+strand;
          if(seen.has(key))continue;seen.add(key);
          if(+m[1]>=n || +m[2]>=n){doc.warnings.push('有一个引物位点超出模板范围。');continue;}
          doc.features.push({name,type:'primer_bind',strand,color:'#824ca6',oligo,parts:ranges(+m[1]+1,+m[2]+1,n,doc.topology==='circular')});
        }
      }
    }
    if(other.size)doc.warnings.push('原文件中的专用数据包、历史和其他元数据保留在原件中。');
    return validate(doc);
  }
  function genbank(text,name) {
    const locus=/^LOCUS\s+(\S+)\s+(\d+)\s+bp\b(.*)$/mi.exec(text);
    const origin=/^ORIGIN[^\n]*\n([\s\S]*?)^\/\/\s*$/mi.exec(text);
    if(!locus || !origin || (text.match(/^LOCUS\s/gm)||[]).length!==1) fail('请导入含单条 LOCUS、ORIGIN 和结束符的 GenBank / ApE 文件。');
    const sequence=origin[1].replace(/[\s\d]/g,'').toUpperCase();
    if(sequence.length!==+locus[2])fail('LOCUS 长度与碱基数不一致。');
    const doc={name:locus[1],source:name,sequence,topology:/\bcircular\b/i.test(locus[3])?'circular':'linear',features:[],warnings:[]};
    // Isolate the feature table before parsing the indented qualifiers.
    const header=text.search(/^FEATURES\b/m);
    const rows=header<0?'':text.slice(header).split('\n').slice(1);
    const blocks=[];
    for(const line of rows){
      if(/^[A-Z]/.test(line))break;
      const key=/^ {5}(\S+)\s+(.*)$/.exec(line);
      if(key) blocks.push({type:key[1],location:key[2].trim(),qualifiers:[]});
      else if(blocks.length){
        const block=blocks.at(-1),value=line.trim();
        if(!block.qualifiers.length && !value.startsWith('/'))block.location+=value;
        else block.qualifiers.push(value);
      }
    }
    const skipped=[];
    for (const block of blocks){
      const q=block.qualifiers.join('\n');
      const qual=key=>{
        const m=new RegExp('(?:^|\\n)/'+key+'=(?:"((?:[^"]|"")*)"|([^\\n]*))').exec(q);
        return m ? (m[1]??m[2]).replace(/""/g,'"').replace(/\n/g,' ') : '';
      };
      let loc=block.location.replace(/\s/g,''),strand=1;
      if(/^complement\(.+\)$/.test(loc)){strand=-1;loc=loc.slice(11,-1);}
      if(/^join\(.+\)$/.test(loc)) loc=loc.slice(5,-1);
      const matches=loc.split(',').map(v=>/^(\d+)(?:\.\.(\d+))?$/.exec(v));
      if(matches.some(v=>!v)){skipped.push(block.type+' '+block.location);continue;}
      doc.features.push({type:block.type,oligo:block.type==='primer_bind'?qual('experisequence_oligo'):'',name:qual('label')||qual('gene')||qual('product')||block.type,
        color:qual(strand<0?'ApEinfo_revcolor':'ApEinfo_fwdcolor'),strand:strand===1 && qual('experisequence_strand')==='0'?0:strand,parts:matches.map(m=>[+m[1],+(m[2]||m[1])])});
    }
    if(skipped.length)doc.warnings.push(skipped.length+' 项复杂或不确定坐标未绘制：'+skipped.slice(0,3).join('，'));
    return validate(doc);
  }
  async function read(file) {
    if(file.size>24*1024*1024) fail('单文件上限为 24 MB。');
    const bytes=new Uint8Array(await file.arrayBuffer());
    if(bytes[0]===9)return snap(bytes,file.name);
    const text=decoder.decode(bytes).replace(/^\uFEFF/,'').replace(/\r\n?/g,'\n').trim();
    if(/^LOCUS\s/m.test(text))return genbank(text,file.name);
    if(text.startsWith('>')){
      const lines=text.split('\n');
      if(lines.slice(1).some(l=>l.startsWith('>')))fail('请一次导入单条 FASTA。');
      return validate({name:lines[0].slice(1),source:file.name,sequence:lines.slice(1).join('').replace(/\s/g,''),topology:'linear',features:[]});
    }
    if(text.startsWith('{')){const json=JSON.parse(text);if(json.format==='ExperiSequence.map.v1')return validate(json.document);}
    fail('未识别文件内容。支持 SnapGene DNA、ApE / GenBank、单条 FASTA 及本站图谱 JSON。');
  }
  function writeGenbank(doc) {
    const locus=doc.name.replace(/[^A-Za-z0-9_.-]+/g,'_').slice(0,16)||'sequence';
    const lines=['LOCUS       '+locus.padEnd(16)+' '+String(doc.sequence.length).padStart(11)+' bp    DNA     '+doc.topology.padEnd(8)+' SYN '+new Date().toLocaleDateString('en-GB',{day:'2-digit',month:'short',year:'numeric',timeZone:'UTC'}).replace(/ /g,'-').toUpperCase(),'DEFINITION  '+doc.name+'.','FEATURES             Location/Qualifiers'];
    for(const f of doc.features){
      let loc=f.parts.map(([a,b])=>a===b?String(a):a+'..'+b).join(',');
      if(f.parts.length>1)loc='join('+loc+')';
      if(f.strand<0)loc='complement('+loc+')';
      lines.push('     '+f.type.padEnd(16)+loc,'                     /label="'+f.name.replace(/"/g,'""')+'"',
        '                     /ApEinfo_fwdcolor="'+f.color+'"','                     /ApEinfo_revcolor="'+f.color+'"');
      if(f.strand===0)lines.push('                     /experisequence_strand="0"');
      if(f.type==='primer_bind' && f.oligo)lines.push('                     /experisequence_oligo="'+f.oligo+'"');
    }
    lines.push('ORIGIN');
    for(let i=0;i<doc.sequence.length;i+=60)lines.push(String(i+1).padStart(9)+' '+doc.sequence.slice(i,i+60).toLowerCase().match(/.{1,10}/g).join(' '));
    return lines.join('\n')+'\n//\n';
  }
  return {validate,read,writeGenbank,ranges,recordTypes,featureTypes,roles,complement,revcomp};
})();