// SPDX-License-Identifier: MIT
import {escapeHTML as h, tableToTSV} from './core.mjs';
import {reportDisclosure, reportDocument, reportFigures, reportTable} from './report.mjs';
import {zipStore} from './export.mjs';
import {summarizeFastqFile} from './fastq-qc.mjs';
import {summarizeSequenceExport} from './sequence-qc-exports.mjs';
import {summarizeMzmlFile} from './ms-source-qc.mjs';
import {summarizeDiaStats} from './dia-source-qc.mjs';
import {importFile} from './import.mjs';

const LIMIT_FILES = 40;
const LIMIT_ENTRIES = 260;
const MODES = {
  genome: {
    title:'基因组 · 读段与比对质控', mode:'基因组',
    help:'可直接查看 FASTQ/FQ（含 gzip）的读段前缀，或导入 FastQC、fastp、samtools flagstat、coverage 及覆盖深度表。先核对所选文件是原始读段还是处理后的结果。',
    accept:'.fq,.fastq,.gz,.zip,.txt,.tsv,.csv,.json',
  },
  counts: {
    title:'转录组 · 读段、比对与计数质控', mode:'转录组',
    help:'可选 FASTQ/FQ（含 gzip）、FastQC、fastp、STAR 比对日志、featureCounts 摘要和 Rsubread 导出。质控文件保留各自的统计分母，表达矩阵从下一步导入。',
    accept:'.fq,.fastq,.gz,.zip,.txt,.tsv,.csv,.json,.out,.summary',
  },
  proteomics: {
    title:'蛋白组 · 采集和原报告质控', mode:'蛋白组',
    help:'可选 mzML（含 gzip）、DIA-NN .stats.tsv 或主报告 Parquet/TSV。采集曲线来自 mzML，鉴定数量来自 DIA-NN。大型主报告可在下方登记后运行原报告质控。',
    accept:'.mzml,.gz,.parquet,.tsv,.txt,.csv,.stats',
  },
};
const KIND = {
  fastq:'FASTQ 读段', fastqc:'FastQC', fastp:'fastp', 'samtools-flagstat':'samtools flagstat',
  'samtools-coverage':'samtools coverage', 'depth-by-chromosome':'染色体深度', 'depth-histogram':'深度分布', 'depth-windows':'区间覆盖', star:'STAR 比对', featurecounts:'featureCounts',
  'rsubread-mapping':'Rsubread 比对', 'rna-sample-summary':'RNA 样本摘要',
  mzml:'mzML 采集', 'diann-stats':'DIA-NN 运行统计', 'diann-report':'DIA-NN 报告筛选前', 'diann-filtering':'DIA-NN 筛选审计',
};
const panes = new Map();
const colors = ['#3564a5','#467d6c','#b0711e','#865e92'];
const num = new Intl.NumberFormat('en', {maximumSignificantDigits:5,useGrouping:false});

function plotPoints(series) {
  const original = (series.points??[]).filter(point => Number.isFinite(point.y) && (Number.isFinite(point.x) || typeof point.x==='string'));
  const numeric = original.every(point => typeof point.x==='number');
  const data = original.map((point,index)=>({ ...point, pos:numeric?point.x:index+1, index }));
  if (data.length <= 600) return {data,numeric,points:original,n:data.length};
  const kept = [];
  for (let i=0; i<data.length; i+=Math.ceil(data.length/280)) {
    const lo = i, hi = Math.min(i+Math.ceil(data.length/280),data.length);
    let low = data[lo], high = data[lo];
    for (let j=lo+1; j<hi; j++) {
      if (data[j].y<low.y) low=data[j];
      if (data[j].y>high.y) high=data[j];
    }
    kept.push(...(low===high?[low]:[low,high].sort((a,b)=>a.index-b.index)));
  }
  return {data:kept,numeric,points:original,n:data.length};
}

function ticks(low, high) {
  const rough=(high-low)/4;
  const power=10**Math.floor(Math.log10(rough));
  const step=([1,2,2.5,5,10].find(v=>v*power>=rough)??10)*power;
  const first=Math.ceil(low/step-.000001), last=Math.floor(high/step+.000001);
  return Array.from({length:Math.min(9,Math.max(0,last-first+1))},(_,i)=>(first+i)*step);
}

export function sourceQcFigure(series, index=0) {
  const {data,numeric,points,n}=plotPoints(series);
  if (!data.length) return null;
  const title=String(series.label || series.key || 'QC profile');
  const bars=series.type==='bars'||series.type==='bar';
  const discrete=!numeric;
  const aspect={width:790,height:380,left:84,right:755,top:54,bottom:290};
  const {width,height,left,right,top,bottom}=aspect;
  const extent = (values) => values.reduce(([lo,hi],v)=>[Math.min(lo,v),Math.max(hi,v)],[Infinity,-Infinity]);
  let [x0,x1]=numeric?extent(data.map(point=>point.pos)):[.4,points.length+.6];
  let [y0,y1]=extent(data.map(point=>point.y));
  if (bars) { y0=Math.min(y0,0); y1=Math.max(y1,0); }
  if (x0===x1) { x0-=.5; x1+=.5; }
  else if (bars&&numeric) { const pad=(x1-x0)/Math.max(2,points.length)*.6;x0-=pad;x1+=pad; }
  if (y0===y1) {
    const padding=Math.max(Math.abs(y0)*.1,.5); y0-=padding; y1+=padding;
  }
  const yPad=(y1-y0)*.10;
  if (!bars) y0-=yPad;
  y1+=yPad;
  const mapX=x=>left+(x-x0)/(x1-x0)*(right-left);
  const mapY=y=>bottom-(y-y0)/(y1-y0)*(bottom-top);
  const fill=colors[index%colors.length];
  const tickText=(v)=>h(num.format(v));
  const el=(x,y,text,attributes='')=>'<text x="'+x+'" y="'+y+'" '+attributes+'>'+h(text)+'</text>';
  const mark=(x,y,id)=>'<path d="M'+x+' '+y+id+'" fill="none" stroke="#171717" stroke-width="1"/>';
  const xTicks=discrete?points.map((point,i)=>({at:i+1,text:point.x})).filter((_,i)=>i%Math.max(1,Math.ceil(points.length/6))===0)
    : ticks(x0,x1).map(at=>({at,text:num.format(at)}));
  const yTicks=ticks(y0,y1);
  const wide=discrete && xTicks.some(({text})=>String(text).length>8);
  const shorten=(value,length)=>String(value).length>length?String(value).slice(0,length-1)+'…':String(value);
  const track=[];
  track.push('<path d="M'+left+' '+top+'V'+bottom+'H'+right+'" fill="none" stroke="#171717" stroke-width="1.4"/>');
  for (const {at,text} of xTicks) {
    const x=mapX(at),y=bottom+21;
    track.push(mark(x,bottom,'v5')+el(x,y,shorten(text,19),wide?'text-anchor="end" transform="rotate(-27 '+x+' '+y+')"':'text-anchor="middle"'));
  }
  for (const v of yTicks) {
    const y=mapY(v);
    track.push(mark(left,y,'h-5')+el(left-10,y+4,num.format(v),'text-anchor="end"'));
  }
  if (!bars && series.type!=='points' && data.length>1) {
    const path=data.map((point,i)=>(i?'L':'M')+mapX(point.pos).toFixed(2)+' '+mapY(point.y).toFixed(2)).join(' ');
    track.push('<path d="'+path+'" fill="none" stroke="'+fill+'" stroke-width="2.2"/>');
  }
  const barWidth=Math.min(27,Math.max(2,(right-left)/data.length*.68));
  const tooltips=data.length<=120;
  for (const point of data) {
    const x=mapX(point.pos),y=mapY(point.y);
    const tip=tooltips?'<title>'+h(point.label??point.x)+': '+tickText(point.y)+(point.n!=null?' (n='+h(point.n)+')':'')+'</title>':'';
    if (bars) {
      track.push('<rect x="'+(x-barWidth/2)+'" y="'+Math.min(y,mapY(0))+'" width="'+barWidth+'" height="'+Math.abs(y-mapY(0))+'" fill="'+fill+'">'+tip+'</rect>');
    } else if (tooltips || series.type==='points') {
      track.push('<circle cx="'+x+'" cy="'+y+'" r="'+(data.length<30?4.1:2.4)+'" fill="'+fill+'" stroke="#fff" stroke-width=".6">'+tip+'</circle>');
    }
  }
  const svg='<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 '+width+' '+height+'" role="img" aria-label="'+h(title)+'">'+
    '<rect width="100%" height="100%" fill="#fff"/><g font-family="Arial, sans-serif" font-size="13" fill="#161616">'+
    el(width/2,29,shorten(title,73),'text-anchor="middle" font-size="23" font-weight="700"')+
    track.join('')+
    el((left+right)/2,wide?361:338,series.xLabel||'Position','text-anchor="middle" font-weight="600" font-size="15"')+
    el(22,(top+bottom)/2,series.yLabel||'Value','text-anchor="middle" font-weight="600" font-size="15" transform="rotate(-90 22 '+(top+bottom)/2+')"')+'</g></svg>';
  return {label:title,svg,wide:false,sampled:n>data.length};
}

function overviewSeries(items) {
  const groups=new Map();
  for (const item of items) {
    for (const metric of item.metrics??[]) {
      if (!Number.isFinite(metric.value)||!/Q30|reads|读段|mapped|比对|assigned|分配|coverage|gc|factor|library|duplicate/i.test(metric.key)) continue;
      const key=JSON.stringify([item.kind,item.coverage?.scope,metric.key,metric.unit]);
      if (!groups.has(key)) groups.set(key,{label:String(metric.key),unit:metric.unit,kind:item.kind,rows:[]});
      groups.get(key).rows.push({x:item.label,y:metric.value});
    }
  }
  return [...groups.values()].filter(({rows})=>rows.length>=2).slice(0,8).map(({label,unit,kind,rows},i)=>{
    const englishName=/[\u3400-\u9fff]/.test(label) ? (
      /Q30/.test(label)?'Q30':/GC/i.test(label)?'GC content':/比对/.test(label)?'Alignment':
      /分配/.test(label)?'Assignment':'Read count') : label;
    return {key:'qc-overview-'+i,label:englishName+' · '+kind.toUpperCase(),xLabel:'Input',yLabel:unit||'Value',points:rows,type:'bars'};
  });
}

function itemHtml(item, {includePlots=true}={}) {
  const sources = [
    KIND[item.kind]||item.kind, item.sourceFile && item.sourceFile!==item.label ? '来源 '+item.sourceFile : '',
    item.synthetic ? '合成示例' : '',
  ].filter(Boolean).join(' · ');
  const metrics=reportTable(['指标','数值','单位'], (item.metrics??[]).map(row=>[row.key,row.value,row.unit]));
  const notes=(item.notes??[]).map(note=>'<p class="caption">'+h(note)+'</p>').join('');
  const checks=item.checks?.length?reportDisclosure('模块检查状态',reportTable(['模块','工具原状态'],
    item.checks.map(row=>[row.module,row.status]))):'';
  const details=(item.tables??[]).map(table=>reportDisclosure(table.title,reportTable(table.headers,table.rows))).join('');
  const figures=includePlots?(item.series??[]).map(sourceQcFigure).filter(Boolean):[];
  const chartHtml=figures.length?reportFigures(figures):'';
  const sampled=figures.some(figure=>figure.sampled)?'<p class="caption">长曲线按区间保留极值用于显示。全部已读取的点保留在 QC 导出。</p>':'';
  return '<p class="caption">'+h(sources)+'</p>'+notes+metrics+checks+details+chartHtml+sampled;
}

function entriesFor(key, synthetic) {
  const entries=[...(panes.get(key)?.items.values()??[])];
  return typeof synthetic==='boolean' ? entries.filter(item=>item.synthetic===synthetic) : entries;
}

export function sourceQcSection(key, {synthetic, extra=[]}={}) {
  const items=[...entriesFor(key,synthetic),...extra.filter(Boolean)];
  if (!items.length) return null;
  const real=items.filter(item=>!item.synthetic), demo=items.filter(item=>item.synthetic);
  const figures=[...overviewSeries(real),...overviewSeries(demo)].map(sourceQcFigure).filter(Boolean);
  return {title:'原始数据与上游质控',
    html:'<p>各来源的样本名和分母原样保留。跨文件图只比较同一来源下的同名指标。</p>'+
      (figures.length?reportFigures(figures):'')+items.map(item=>reportDisclosure(item.label+(item.synthetic?' · 合成':''),itemHtml(item))).join('')};
}

export function sourceQcFiles(key, {synthetic, extra=[]}={}) {
  const items=[...entriesFor(key,synthetic),...extra.filter(Boolean)];
  if (!items.length) return {};
  return {
    'source-qc/metrics.tsv':tableToTSV(items.flatMap(item=>(item.metrics??[]).map(metric=>({
      source:item.sourceFile, label:item.label, kind:item.kind, synthetic:Boolean(item.synthetic),
      metric:metric.key,value:metric.value,unit:metric.unit,
    })))),
    'source-qc/details.json':JSON.stringify(items,null,2),
  };
}

function demoFastq(label, trim) {
  const lines=[];
  for (let i=0;i<150;i++) {
    const length=96 - (i%5)*2;
    const seq=Array.from({length},(_,j)=>'ACGT'[(i+j*3+(i%3))%4]).join('');
    const quality=Array.from({length},(_,j)=>String.fromCharCode(33+Math.max(5,39-trim-Math.floor(j*j/800)-(i+j)%7))).join('');
    lines.push('@Synthetic_'+i,seq,'+',quality);
  }
  return new File([lines.join('\n')+'\n'],label);
}

function demoFiles(key) {
  if (key==='proteomics') {
    const header='File.Name\tPrecursors.Identified\tProteins.Identified\tMS1.Signal\tFWHM.RT\tMedian.Mass.Acc.MS1';
    const runs=['Group 1_Run 1\t25700\t3820\t1200000\t0.29\t1.1','Group 1_Run 2\t24600\t3750\t1100000\t0.34\t1.5','Group 2_Run 1\t25900\t3900\t1250000\t0.28\t0.9'];
    const spectra=Array.from({length:36},(_,i)=>{
      const intensity=Math.round(14e4+8e4*Math.sin(i*.24)**2);
      return '<spectrum index="'+i+'" id="scan='+i+'"><cvParam accession="MS:1000511" value="1"/>'+
        '<cvParam accession="MS:1000285" value="'+intensity+'"/><cvParam accession="MS:1000505" value="'+Math.round(intensity*.58)+'"/>'+
        '<scanList count="1"><scan><cvParam accession="MS:1000016" unitAccession="UO:0000031" value="'+(i*.4)+'"/></scan></scanList></spectrum>';
    });
    return [new File([header+'\n'+runs.join('\n')+'\n'],'Synthetic report.stats.tsv'),
      new File(['<mzML><run><spectrumList count="36">'+spectra.join('')+'</spectrumList></run></mzML>'],'Synthetic.mzML')];
  }
  const files=[demoFastq('Synthetic_Group1_R1.fastq',0),demoFastq('Synthetic_Group1_R2.fastq',2)];
  if (key==='genome') files.push(new File([
    '#rname\tstartpos\tendpos\tnumreads\tcovbases\tcoverage\tmeandepth\tmeanbaseq\tmeanmapq\ncontig1\t1\t1000\t120\t940\t94\t18.2\t37\t58\ncontig2\t1\t1000\t140\t960\t96\t21.8\t36\t59\n',
  ],'Synthetic coverage.tsv'));
  else files.push(new File([
    'Number of input reads | 15420000\nUniquely mapped reads number | 14105000\nUniquely mapped reads % | 91.47%\n% of reads mapped to multiple loci | 4.2%\n',
  ],'Synthetic Log.final.out'));
  return files;
}

async function readOne(key, file, params) {
  const name=file.name.toLowerCase();
  if (key!=='proteomics') return /\.(?:fq|fastq)(?:\.gz)?$/.test(name)?
    [await summarizeFastqFile(file,params)]:await summarizeSequenceExport(file,params);
  if (/\.mzml(?:\.gz)?$/.test(name)) return [await summarizeMzmlFile(file,params)];
  if (!name.endsWith('.parquet')) {
    const head=await file.slice(0,65536).text();
    const header=head.split(/\r?\n/,1)[0];
    if (!/Protein\.Group/.test(header)) {
      if (file.size > 16*1024*1024) throw new Error('DIA-NN 运行摘要超过 16 MiB。');
      return [summarizeDiaStats(await file.text(),file.name)];
    }
  }
  return [await importFile(file,{inspectDIA:true},params.onProgress,params.signal)];
}

function saveDownload(saveBlob, key, synthetic, all) {
  const mode=MODES[key].mode;
  const sections=[sourceQcSection(key,{synthetic})].filter(Boolean);
  const items=entriesFor(key,synthetic);
  const doc=reportDocument({title:mode+'原始质控报告',mode,subtitle:'ExperiAnalysis · 原始数据和上游指标',
    metrics:[['质控记录',items.length]],sections,synthetic:items.length>0&&items.every(item=>item.synthetic)});
  saveBlob(all?zipStore({...sourceQcFiles(key,{synthetic}),'report.html':doc}):new Blob([doc],{type:'text/html;charset=utf-8'}),
    'ExperiAnalysis_'+key+'_source_qc.'+(all?'zip':'html'));
}

function refresh(pane) {
  const {select, view, summary, html, zip, items}=pane;
  const selected=select.value;
  const choices=[...items.entries()];
  select.replaceChildren(...choices.map(([key,item])=>new Option(item.label+(item.synthetic?' · 合成':''),key)));
  if (items.has(selected)) select.value=selected;
  if (!choices.length) view.replaceChildren();
  else {
    const item=items.get(select.value);
    const sets=[...overviewSeries(choices.map(([,item])=>item).filter(item=>!item.synthetic)),
      ...overviewSeries(choices.map(([,item])=>item).filter(item=>item.synthetic))].map(sourceQcFigure).filter(Boolean);
    view.innerHTML=(sets.length?reportDisclosure('查看同来源的跨样本指标',reportFigures(sets)):'')+itemHtml(item);
  }
  select.closest('label').hidden=!choices.length;
  html.disabled=zip.disabled=!choices.length;
  summary.textContent=choices.length?'已载入 '+choices.length+' 条质控记录。':'添加质控文件即可查看图表和导出报告。';
}

export function addSourceQc(key, item, {synthetic=false, sourceFile=item.label}={}) {
  const pane=panes.get(key);
  if (!pane) return;
  const needs=JSON.stringify([synthetic,sourceFile,item.kind,item.label]);
  if (pane.items.size>=LIMIT_ENTRIES&&!pane.items.has(needs)) throw new Error('质控记录超过 '+LIMIT_ENTRIES+' 条，请按批次查看。');
  pane.items.set(needs,{...item,synthetic,sourceFile});
  return needs;
}

export function updateSourceQc(key, selected) {
  const pane=panes.get(key);
  if (!pane) return;
  refresh(pane);
  if (pane.items.has(selected)) {pane.select.value=selected; refresh(pane);}
}

export function initSourceQc(saveBlob) {
  for (const host of document.querySelectorAll('[data-source-qc]')) {
    const key=host.dataset.sourceQc;
    const mode=MODES[key];
    host.innerHTML='<div class="panel-heading"><h2>'+h(mode.title)+'</h2></div><p class="field-help">'+h(mode.help)+'</p>'+
      '<div class="form-grid"><label class="field"><span>选择质控输入（可多选）</span><input data-qc-file type="file" multiple accept="'+h(mode.accept)+'"></label>'+
      (key==='proteomics'?'':'<label class="field"><span>每个 FASTQ 最多读取</span><select data-qc-reads><option value="10000">10,000 条</option><option value="50000" selected>50,000 条</option><option value="100000">100,000 条</option></select></label>')+'</div>'+
      '<div class="action-row"><button type="button" class="button button-primary" data-qc-run disabled>读取质控</button>'+
      '<button type="button" class="button button-secondary" data-qc-demo>使用合成质控数据</button>'+
      '<button type="button" class="button button-secondary" data-qc-cancel hidden>取消</button></div>'+
      '<p class="source-qc-status field-help" data-qc-status role="status"></p>'+
      '<div class="source-qc-tools"><label class="field" hidden><span>查看质控记录</span><select data-qc-select></select></label>'+
      '<div class="action-row"><button type="button" class="button button-secondary" data-qc-html disabled>下载质控 HTML</button>'+
      '<button type="button" class="button button-secondary" data-qc-zip disabled>下载质控结果包</button></div></div>'+
      '<p class="field-help" data-qc-summary></p><div class="source-qc-view" data-qc-view></div>';
    const find=selector=>host.querySelector('[data-qc-'+selector+']');
    const fileInput=find('file'), run=find('run'), demo=find('demo'), cancel=find('cancel'), status=find('status');
    const pane={items:new Map(), select:find('select'), view:find('view'), summary:find('summary'), html:find('html'), zip:find('zip')};
    panes.set(key,pane);
    refresh(pane);
    pane.select.addEventListener('change',()=>refresh(pane));
    let controller;
    const analyze = async (files, synthetic) => {
      if (controller||!files.length) return;
      if (files.length>LIMIT_FILES) { status.textContent='每次最多选 '+LIMIT_FILES+' 个文件，可分批添加。';return; }
      controller=new AbortController();
      run.disabled=demo.disabled=fileInput.disabled=true;
      cancel.hidden=false;status.textContent='正在读取本机质控文件…';
      const issues=[];
      let count=0, selected='';
      try {
        for (const [i,file] of files.entries()) {
          controller.signal.throwIfAborted();
          status.textContent=(i+1)+' / '+files.length+' · '+file.name;
          try {
            const records=await readOne(key,file,{signal:controller.signal,
              readLimit:Number(find('reads')?.value??50000),
              onProgress:message=>{
                const progress=message?.reads ? ' · 已读 '+message.reads.toLocaleString()+' 条读段'
                  : typeof message==='string'?' · '+message:'';
                status.textContent=(i+1)+' / '+files.length+' · '+file.name+progress;
              }});
            for (const item of records) {
              const id=addSourceQc(key,item,{synthetic,sourceFile:file.name});
              if (!selected) selected=id;
              count++;
            }
          } catch (error) {
            if (error?.name==='AbortError') throw error;
            issues.push(file.name+'：'+(error?.message||String(error)));
          }
        }
        status.textContent='新增 '+count+' 条质控记录。'+(issues.length?' '+issues.join(' / '):'');
      } catch(error) {
        status.textContent=error?.name==='AbortError'?'已取消。保留已经完成的 '+count+' 条记录。':error.message;
      } finally {
        controller=undefined;
        demo.disabled=fileInput.disabled=false;
        run.disabled=!fileInput.files?.length;
        cancel.hidden=true;
        refresh(pane);
        if (pane.items.has(selected)) { pane.select.value=selected; refresh(pane); }
      }
    };
    fileInput.addEventListener('change',()=>{run.disabled=!fileInput.files?.length;});
    run.addEventListener('click',()=>void analyze([...fileInput.files],false));
    demo.addEventListener('click',()=>void analyze(demoFiles(key),true));
    cancel.addEventListener('click',()=>controller?.abort());
    pane.html.addEventListener('click',()=>saveDownload(saveBlob,key,undefined,false));
    pane.zip.addEventListener('click',()=>saveDownload(saveBlob,key,undefined,true));
  }
}

