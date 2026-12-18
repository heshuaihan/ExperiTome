// SPDX-License-Identifier: MIT
import {delimitedRows} from './core.mjs';
import {drawStandaloneLegend, groupColors, groupNames, drawGroupedObservations, drawScatter, drawPca, drawCorrelation, drawHeatmap, drawVolcano, plotPalettes} from './charts.mjs';
import {drawPathway} from './pathway-chart.mjs';
import {parsePlotData, plotExample, suggestPlotColumn} from './plot-data.mjs';
import {serializeFigure, exportFigurePng, figureFonts} from './figure-export.mjs';

const $ = id => document.getElementById(id);
const kinds = new Map([
  ['groups','分组散点'], ['scatter','双变量散点'], ['pca','PCA'], ['correlation','相关热图'],
  ['expression','表达热图'], ['volcano','火山图'], ['enrichment','富集气泡图'],
]);
// The website can extend this stand-alone editor with additional table charts.
const studio=globalThis.ExperiPlotStudio;
const extras=studio?.examples||Object.create(null);
for(const [key,value] of Object.entries(extras))kinds.set(key,value.name);
const matrixKinds = new Set(['pca','expression','correlation']);
const labels = {x:'横轴数据列',y:'纵轴数据列',id:'条目标识',logFC:'log₂ 倍数变化',FDR:'校正 P 值',PValue:'原始 P 值',term:'通路名称',ratio:'命中比例',count:'命中数'};
const drafts = new Map();
const customColors=new Map();
let kind, data, source, pendingRead=0, demoGrouping=false, analysisTable=false;
const currentColumns = () => Object.fromEntries([...$('mapping').querySelectorAll('select')].map(s=>[s.dataset.key,s.value]));
const palette = () => plotPalettes[$('palette').value];

function styledDesign() {
  const colors = new Map();
  return (data?.design || []).map(row => {
    if (!colors.has(row.group)) colors.set(row.group, palette().groups[colors.size % palette().groups.length]);
    return {...row, plotColor: customColors.get(row.group) || colors.get(row.group)};
  });
}

function syncSwatches() {
  const colors = palette();
  const swatches = kind === 'volcano' ? colors.directions : kind === 'enrichment' ? colors.enrichment.map(c=>'rgb('+c+')')
    : ['correlation','expression'].includes(kind) ? colors.heat.map(c=>'rgb('+c+')') : colors.groups.slice(0,4);
  $('swatches').replaceChildren(...swatches.map(color => {
    const dot = document.createElement('i'); dot.style.backgroundColor = color; return dot;
  }));
}

function syncGroupStyles() {
  const region=$('groupStyles');
  region.replaceChildren();
  $('legend').hidden=true;
  if(!data?.design) return;
  const design=styledDesign(), colors=groupColors(design), groups=groupNames(design);
  $('legend').hidden=!groups.length;
  for(const group of groups){
    const label=document.createElement('label'),input=document.createElement('input');
    input.type='color';input.value=customColors.get(group) || colors[group];
    input.addEventListener('input',()=>{customColors.set(group,input.value);paint();});
    label.append(input,document.createTextNode(group));region.append(label);
  }
}

function configureColumns(saved={}) {
  $('mapping').replaceChildren();
  const keys=extras[kind]?Object.keys(extras[kind].fields):kind==='volcano'?['id','logFC',$('metric').value]:kind==='enrichment'?['term','ratio','count','FDR']:kind==='scatter'?['x','y']:[];
  if (!keys.length) return;
  const firstLine=$('table').value.trimStart().split(/\r?\n/,1)[0];
  let headers=[];
  try { headers=extras[kind]?studio.table($('table').value).headers:delimitedRows(firstLine).header; } catch { return; }
  for (const key of keys) {
    const label=document.createElement('label'),select=document.createElement('select');
    label.textContent=extras[kind]?.fields[key]||labels[key]; select.dataset.key=key;
    select.add(new Option('选择列',''));
    for(const h of headers) select.add(new Option(h,h));
    select.value=headers.includes(saved[key])?saved[key]:extras[kind]?(headers.includes(key)?key:''):suggestPlotColumn(headers,key);
    select.onchange=invalidate;label.append(select);$('mapping').append(label);
  }
}
function status(message,error=false) {
  $('status').textContent=message;
  $('status').classList.toggle('error',error);
}
function invalidate() {
  studio?.clear();
  data=null;$('legend').hidden=true;$('groupStyles').replaceChildren();
  $('chart').replaceChildren();$('svg').disabled=$('png').disabled=$('pdf').disabled=true;
  $('dimensions').textContent='';
  status('数据已更改。点击「绘制当前数据」查看结果。');
}
function exportOptions() {
  const size = $('size').selectedOptions[0];
  const widthMm = size.value === 'custom' ? $('widthMm').valueAsNumber : Number(size.dataset.mm) || undefined;
  if (size.value === 'custom' && !$('widthMm').checkValidity()) throw Error('自定宽度应为 40–300 mm，可保留一位小数。');
  const ppi=Number($('resolution').value);
  return {widthMm, ppi, width: widthMm ? Math.round(widthMm * ppi / 25.4) : 1920,
    font: $('font').value, background: $('background').value};
}

function stylePreview(svg) {
  if (!svg) return;
  const font = figureFonts[$('font').value];
  svg.setAttribute('font-family', font);
  for (const node of svg.querySelectorAll('text')) {
    node.setAttribute('font-family', font);
    node.style.setProperty('font-family', font, 'important');
  }
  svg.style.background = $('background').value === 'white' ? '#fff' : 'transparent';
}

function syncSize() {
  $('widthField').hidden = $('size').value !== 'custom';
  $('resolutionField').hidden = $('size').value === '1920';
  const svg = $('chart').querySelector('svg');
  $('paper').classList.toggle('transparent',$('background').value==='transparent');
  $('svg').disabled=$('png').disabled=$('pdf').disabled=!svg;
  if (!svg) { $('dimensions').textContent = '';return; }
  try {
    const {width,widthMm} = exportOptions();
    const box = svg.viewBox.baseVal;
    const ratio = box.height / box.width;
    const height = Math.round(width * ratio);
    $('dimensions').textContent = (widthMm ? widthMm+' × '+Number((widthMm*ratio).toFixed(1))+' mm · ' : '')+width+' × '+height+' px';
    $('chart').style.width = widthMm ? Math.min(940,300+widthMm*3.5)+'px' : '940px';
    $('png').disabled = height > 8192 || width * height > 20000000;
    if ($('png').disabled) $('dimensions').textContent += ' · PNG 请缩小尺寸或降低分辨率';
  } catch(error) {
    $('dimensions').textContent = error.message;
    $('svg').disabled=$('png').disabled=$('pdf').disabled=true;
  }
}

function paint() {
  studio?.clear();
  if (!data) return;
  const c=$('chart'),d=data;
  const design=styledDesign();
  const theme=palette();
  const title=$('figureTitle').value.trim();
  if(kind==='volcano' && (!$('cutoff').checkValidity() || !$('effect').checkValidity())) {
    c.replaceChildren();syncSize();status('请填写有效的显著性阈值和非负倍数变化阈值。',true);return;
  }
  switch(kind) {
    default: studio.paint(c,kind,d,title,theme);break;
    case 'groups': drawGroupedObservations(c,d.sampleIds,d.distributions,{title:title || 'Group comparison',colors:groupColors(design),paired:$('paired').checked,boxes:$('boxes').checked,yLabel:$('axis').value.trim() || 'Measurement'});break;
    case 'scatter': drawScatter(c,d,{title:title || 'Paired measurements',color:theme.groups[0]});break;
    case 'pca': drawPca(c,d.pca,d.sampleIds,design,{ellipses:$('ellipses').checked,labels:$('labels').checked,ungroupedColor:theme.groups[0],title:title || 'Principal component analysis'});break;
    case 'correlation':drawCorrelation(c,d.sampleIds,d.correlation,design,{title,method:d.method,cluster:$('cluster').checked,heat:theme.heat});break;
    case 'expression':drawHeatmap(c,d,design,{mode:'expression',title:title || 'Expression heatmap',cluster:$('cluster').checked,maxFeatures:Number($('features').value),heat:theme.heat});break;
    case 'volcano':drawVolcano(c,d.differential,{metric:$('metric').value,title:title || 'Volcano plot',threshold:$('cutoff').valueAsNumber,lfcThreshold:$('effect').valueAsNumber,directions:theme.directions,target:$('highlight').value,labels:$('volcanoLabel').checked});break;
    case 'enrichment':drawPathway(c,d.rows,{method:'supplied',title:title || 'Pathway enrichment',limit:Number($('pathways').value),ramp:theme.enrichment});break;
  }
  const svg=c.querySelector('svg');
  if (svg && !$('showTitle').checked) svg.querySelector(':scope > text')?.remove();
  stylePreview(svg);syncSize();
  const notes=[...(d.warnings||[])];
  if(kind==='groups') notes.push(d.distributions.map((values,i)=>d.sampleIds[i]+' · n='+values.filter(Number.isFinite).length).join('　'));
  if(kind==='expression') notes.push('按变异度取最多 '+$('features').value+' 个特征，色标为行 Z 分数。');
  if(kind==='enrichment') notes.push('按 FDR 从小到大显示最多 '+$('pathways').value+' 条有命中的通路。');
  if(kind==='volcano') notes.push('方向色来自 '+$('metric').value+' ≤ '+$('cutoff').value+' 且 |log₂FC| ≥ '+$('effect').value+' 的条目。');
  if(kind==='volcano' && $('highlight').value) {
    const marked=d.differential.find(row=>row.id===$('highlight').value);
    if(!marked || marked.logFC==null || marked[$('metric').value]==null) notes.push('当前图中找不到可高亮的条目。');
  }
  if(kind==='scatter') {
    notes.push('完整配对 '+d.points.length+' 行，缺失排除 '+d.excluded+' 行。');
    if (d.coefficient===null) notes.push('至少一列没有变异，相关系数未定义。');
  }
  if(matrixKinds.has(kind)) notes.unshift(d.featureIds.length+' 个特征 · '+d.sampleIds.length+' 个样本');
  status(notes.join(' '));
  if(svg&&studio)studio.bind({kind,data:d,svg,source,columns:currentColumns(),notes});
}
function render() {
  try {
    const columns=currentColumns();
    if(Object.values(columns).some(v=>!v)) throw Error('请为每个绘图字段选择对应的数据列。');
    data=extras[kind]?studio.parse($('table').value,columns):parsePlotData(kind,$('table').value,$('metadata').value,{paired:$('paired').checked,metric:$('metric').value,method:$('method').value,columns,analysisTable,trackSources:!!studio});
    syncGroupStyles();paint();
  } catch(error) { invalidate();status(error.message,true); }
}
function showExample() {
  pendingRead++;
  if(analysisTable && kind==='volcano') {
    $('figureTitle').value='';$('cutoff').value='0.05';$('effect').value='0';
  }
  analysisTable=false;
  $('highlight').value='';
  $('volcanoLabel').checked=true;
  const example=extras[kind]?{text:extras[kind].table}:plotExample(kind);
  if(extras[kind])$('figureTitle').value=extras[kind].title;
  $('table').value=example.text;$('metadata').value=example.groupText || '';
  demoGrouping = Boolean(example.groupText);
  source='合成示例';$('source').textContent=source;
  $('metric').value='FDR';configureColumns();render();
}
function choose(next, waitForAnalysis=false) {
  if (kind===next) return;
  pendingRead++;
  if(kind) drafts.set(kind,{text:$('table').value,meta:$('metadata').value,demoGrouping,source,title:$('figureTitle').value,columns:currentColumns(),metric:$('metric').value,analysisTable,highlight:$('highlight').value,labels:$('volcanoLabel').checked});
  kind=next;
  for(const tab of $('kinds').children) tab.setAttribute('aria-pressed',String(tab.dataset.kind===kind));
  $('chartName').textContent=kinds.get(kind);
  studio?.onKind(kind);
  $('formatHint').textContent=extras[kind]?.hint||({groups:'每列一组，或使用 sample、group、value 三列。配对时请核对样本对应关系。',scatter:'每行一个观测。选择横轴和纵轴数值列，可用 id 列标识数据点。',pca:'首列为特征 ID，其余列为样本。输入的数值将用于主成分分析。',correlation:'首列为特征 ID，其余列为样本。按样本对计算相关系数。',expression:'首列为特征 ID，其余列为样本。',volcano:'提供条目标识、log₂ 倍数变化和显著性列。',enrichment:'提供通路名称、命中比例、命中数和 FDR。'})[kind];
  for(const field of ['pairedField','boxesField','axisField']) $(field).hidden=kind!=='groups';
  for(const field of ['ellipseField','labelField']) $(field).hidden=kind!=='pca';
  $('metaField').hidden=!matrixKinds.has(kind);$('metricField').hidden=kind!=='volcano';
  $('methodField').hidden=!['scatter','correlation'].includes(kind);
  $('clusterField').hidden=!['expression','correlation'].includes(kind);
  $('featureField').hidden=kind!=='expression';$('pathwayField').hidden=kind!=='enrichment';
  for(const field of ['cutoffField','effectField','highlightField','volcanoLabelField']) $(field).hidden=kind!=='volcano';
  syncSwatches();
  const previous=drafts.get(kind);
  $('figureTitle').value=previous?.title || '';
  if(waitForAnalysis) { invalidate();return; }
  if(!previous) { showExample();return; }
  analysisTable=previous.analysisTable;$('highlight').value=previous.highlight;$('volcanoLabel').checked=previous.labels;
  $('table').value=previous.text;$('metadata').value=previous.meta;$('metric').value=previous.metric;
  demoGrouping = previous.demoGrouping;
  source=previous.source;$('source').textContent=source;configureColumns(previous.columns);render();
}
for(const [key,name] of kinds) {
  const button=document.createElement('button');button.type='button';button.dataset.kind=key;button.textContent=name;
  button.onclick=()=>choose(key);$('kinds').append(button);
}
function replaceTableSource(name) {
  if (demoGrouping) $('metadata').value = '';
  demoGrouping = false;
  source = name;
  $('source').textContent = source;
}
$('table').oninput=()=>{pendingRead++;replaceTableSource('当前数据');configureColumns(currentColumns());invalidate();};
$('metadata').oninput=()=>{demoGrouping=false;invalidate();};
$('metric').onchange=()=>{configureColumns(currentColumns());invalidate();};
$('example').onclick=showExample;$('render').onclick=render;
$('file').onchange=async()=>{
  const file=$('file').files[0];if(!file)return;
  const ticket=++pendingRead;$('file').value='';
  try {
    if(file.size>16*1024*1024) throw Error('单项作图支持 16 MiB 以内的文本表。');
    const text=await file.text();if(ticket!==pendingRead)return;
    analysisTable=false;$('highlight').value='';$('table').value=text;replaceTableSource(file.name);configureColumns();render();
  }catch(error){if(ticket===pendingRead){invalidate();status(error.message,true);}}
};
$('paired').onchange=render;
$('method').onchange=render;
for(const id of ['boxes','labels','ellipses','axis','figureTitle','showTitle','font','background','cluster','features','pathways','cutoff','effect','highlight','volcanoLabel']) $(id).oninput=paint;
for(const id of ['size','widthMm','resolution']) $(id).oninput=syncSize;
$('palette').oninput=()=>{
  customColors.clear();syncSwatches();syncGroupStyles();paint();
};
async function download(format) {
  if(!data)return;
  const legend = format === 'legend';
  let svg=$('chart').querySelector('svg');if(!svg)return;
  if(legend) {
    const design=styledDesign();
    svg=drawStandaloneLegend(document.createElement('div'),groupNames(design),groupColors(design),{shapes:kind==='pca'});
  }
  try{
    const options=exportOptions();
    if (format==='pdf') {
      const widthMm=options.widthMm || options.width * 25.4 / 96;
      const markup=serializeFigure(svg,{...options,widthMm});
      const printed=new DOMParser().parseFromString(markup,'image/svg+xml');
      if (printed.querySelector('parsererror')) throw Error('未能生成打印图形。');
      document.getElementById('printFigure')?.remove();
      const page=document.createElement('div');page.id='printFigure';page.hidden=true;
      const root=document.importNode(printed.documentElement,true);
      page.append(root);document.body.append(page);
      $('printPage').textContent='@page { size: '+root.getAttribute('width')+' '+root.getAttribute('height')+'; margin: 0 }';
      document.body.classList.add('figure-print');
      const finish=()=>{document.body.classList.remove('figure-print');page.remove();$('printPage').textContent='';};
      window.addEventListener('afterprint',finish,{once:true});
      window.print();return;
    }
    const fileName=(studio?'ExperiVisualization-':'ExperiAnalysis-')+kind+(legend?'-legend.svg':'.'+format);
    const blob=format!=='png'?new Blob([serializeFigure(svg,options)],{type:'image/svg+xml'}):await exportFigurePng(svg,options);
    const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=fileName;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000);
  }catch(error){status(error.message,true);}
}
$('legend').onclick=()=>download('legend');
$('pdf').onclick=()=>download('pdf');
$('svg').onclick=()=>download('svg');$('png').onclick=()=>download('png');
if(studio)studio.setup({
  kinds,
  snapshot:()=>({kind,table:$('table').value,metadata:$('metadata').value,source,columns:currentColumns(),colors:[...customColors],demoGrouping,analysisTable}),
  valid:()=>Boolean(data&&$('chart').querySelector('svg')),
  install:(project,apply)=>{
    pendingRead++;choose(project.kind,true);apply();
    customColors.clear();for(const [key,value] of project.colors)customColors.set(key,value);
    analysisTable=project.analysisTable;demoGrouping=project.demoGrouping;
    source=project.source;$('source').textContent=source;
    $('table').value=project.table;$('metadata').value=project.metadata;
    configureColumns(project.columns);syncSwatches();render();
  },
  paint
});
const requested=new URLSearchParams(location.search).get('kind');
if (requested==='volcano' && location.hash==='#analysis-result') {
  choose('volcano', true);
  receiveAnalysisVolcano();
} else choose(kinds.has(requested)?requested:'groups');

function receiveAnalysisVolcano() {
  const unavailable='未连接到原分析页。可回到分析结果重新打开，或手动导入差异表。';
  $('source').textContent='分析结果';
  if (!window.opener || !['http:', 'https:'].includes(location.protocol)) { status(unavailable,true);return; }
  const ticket=pendingRead;
  const channel=new MessageChannel();
  status('等候当前比较的数据…');
  const timeout=setTimeout(()=>{
    channel.port1.close();if(ticket===pendingRead) status(unavailable,true);
  },25000);
  channel.port1.onmessage=event=>{
    clearTimeout(timeout);channel.port1.close();
    if(ticket!==pendingRead || kind!=='volcano') return;
    const result=event.data;
    if (!result || typeof result.table!=='string' || typeof result.comparison!=='string' ||
        !['FDR','PValue'].includes(result.metric) || !Number.isFinite(result.threshold) ||
        result.threshold<=0 || result.threshold>1 || !Number.isFinite(result.lfcThreshold) || result.lfcThreshold<0) {
      status('收到的分析结果缺少有效数据或阈值。请返回分析页重新打开。',true);return;
    }
    analysisTable=true;
    source='ExperiAnalysis · '+result.comparison;$('source').textContent=source;
    $('table').value=result.table;$('figureTitle').value=result.comparison+' · volcano plot';
    $('metric').value=result.metric;$('cutoff').value=result.threshold;$('effect').value=result.lfcThreshold;
    $('highlight').value=result.target||'';$('volcanoLabel').checked=result.labels!==false;
    configureColumns();render();
  };
  window.opener.postMessage('experitome:volcano-ready',location.origin,[channel.port2]);
  window.opener=null;
}
