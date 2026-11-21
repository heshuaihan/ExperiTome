// SPDX-License-Identifier: MIT
import {delimitedRows} from './core.mjs';
import {drawStandaloneLegend, groupColors, drawGroupedObservations, drawPca, drawCorrelation, drawHeatmap, drawVolcano} from './charts.mjs';
import {drawPathway} from './pathway-chart.mjs';
import {parsePlotData, plotExample} from './plot-data.mjs';
import {serializeFigure, exportFigurePng} from './figure-export.mjs';

const $ = id => document.getElementById(id);
const kinds = new Map([
  ['groups','分组散点'], ['pca','PCA'], ['correlation','相关热图'],
  ['expression','表达热图'], ['volcano','火山图'], ['enrichment','富集气泡图'],
]);
const matrixKinds = new Set(['pca','expression','correlation']);
const aliases = {id:['id','gene','protein','feature'],logFC:['logfc','log2fc','log2foldchange'],FDR:['fdr','padj','adjpval','adjustedp','qvalue'],PValue:['pvalue','pval','p'],term:['term','pathway','description','name'],ratio:['ratio','generatio'],count:['count','overlap','hits']};
const labels = {id:'条目标识',logFC:'log₂ 倍数变化',FDR:'校正 P 值',PValue:'原始 P 值',term:'通路名称',ratio:'命中比例',count:'命中数'};
const drafts = new Map();
const customColors=new Map();
let kind, data, source, pendingRead=0;
const currentColumns = () => Object.fromEntries([...$('mapping').querySelectorAll('select')].map(s=>[s.dataset.key,s.value]));

function syncGroupStyles() {
  const region=$('groupStyles');
  region.replaceChildren();
  $('legend').hidden=true;
  if(!data?.design) return;
  const colors=groupColors(data.design);
  $('legend').hidden=!Object.keys(colors).length;
  for(const group of Object.keys(colors)){
    const label=document.createElement('label'),input=document.createElement('input');
    input.type='color';input.value=customColors.get(group) || colors[group];
    input.addEventListener('input',()=>{customColors.set(group,input.value);paint();});
    label.append(input,document.createTextNode(group));region.append(label);
  }
}

function configureColumns(saved={}) {
  $('mapping').replaceChildren();
  const keys=kind==='volcano'?['id','logFC',$('metric').value]:kind==='enrichment'?['term','ratio','count','FDR']:[];
  if (!keys.length) return;
  const firstLine=$('table').value.trimStart().split(/\r?\n/,1)[0];
  let headers=[];
  try { headers=delimitedRows(firstLine).header; } catch { return; }
  for (const key of keys) {
    const label=document.createElement('label'),select=document.createElement('select');
    label.textContent=labels[key]; select.dataset.key=key;
    select.add(new Option('选择列',''));
    for(const h of headers) select.add(new Option(h,h));
    select.value=headers.includes(saved[key])?saved[key]:(headers.find(h=>aliases[key].includes(h.toLowerCase().replace(/[^a-z0-9]/g,''))) || '');
    select.onchange=invalidate;label.append(select);$('mapping').append(label);
  }
}
function status(message,error=false) {
  $('status').textContent=message;
  $('status').classList.toggle('error',error);
}
function invalidate() {
  data=null;$('legend').hidden=true;$('groupStyles').replaceChildren();
  $('chart').replaceChildren();$('svg').disabled=$('png').disabled=true;
  status('数据已更改。点击「绘制当前数据」查看结果。');
}
function paint() {
  if (!data) return;
  const c=$('chart'),d=data;
  const design=(d.design || []).map(row=>({...row,plotColor:customColors.get(row.group)}));
  const title=$('figureTitle').value.trim();
  switch(kind) {
    case 'groups': drawGroupedObservations(c,d.sampleIds,d.distributions,{title:title || 'Group comparison',colors:groupColors(design),paired:$('paired').checked,boxes:$('boxes').checked,yLabel:$('axis').value.trim() || 'Measurement'});break;
    case 'pca': drawPca(c,d.pca,d.sampleIds,design,{ellipses:$('ellipses').checked,labels:$('labels').checked,title:title || 'Principal component analysis'});break;
    case 'correlation':drawCorrelation(c,d.sampleIds,d.correlation,design,{title});break;
    case 'expression':drawHeatmap(c,d,design,{mode:'expression',title:title || 'Expression heatmap'});break;
    case 'volcano':drawVolcano(c,d.differential,{metric:$('metric').value,title:title || 'Volcano plot'});break;
    case 'enrichment':drawPathway(c,d.rows,{method:'supplied',title:title || 'Pathway enrichment'});break;
  }
  const svg=c.querySelector('svg');$('svg').disabled=$('png').disabled=!svg;
  const notes=[...(d.warnings||[])];
  if(kind==='groups') notes.push(d.distributions.map((values,i)=>d.sampleIds[i]+' · n='+values.filter(Number.isFinite).length).join('　'));
  if(kind==='expression') notes.push('按变异度取最多 40 个特征，色标为行 Z 分数。');
  if(kind==='enrichment') notes.push('按 FDR 从小到大显示最多 12 条通路。');
  if(kind==='volcano') notes.push($('metric').value+' ≤ 0.05 标记显著性。');
  if(matrixKinds.has(kind)) notes.unshift(d.featureIds.length+' 个特征 · '+d.sampleIds.length+' 个样本');
  status(notes.join(' '));
}
function render() {
  try {
    const columns=currentColumns();
    if(Object.values(columns).some(v=>!v)) throw Error('请为每个绘图字段选择对应的数据列。');
    data=parsePlotData(kind,$('table').value,$('metadata').value,{paired:$('paired').checked,metric:$('metric').value,columns});
    syncGroupStyles();paint();
  } catch(error) { invalidate();status(error.message,true); }
}
function showExample() {
  pendingRead++;
  const example=plotExample(kind);
  $('table').value=example.text;$('metadata').value=example.groupText || '';
  source='合成示例';$('source').textContent=source;
  $('metric').value='FDR';configureColumns();render();
}
function choose(next) {
  if (kind===next) return;
  pendingRead++;
  if(kind) drafts.set(kind,{text:$('table').value,meta:$('metadata').value,source,title:$('figureTitle').value,columns:currentColumns(),metric:$('metric').value});
  kind=next;
  for(const tab of $('kinds').children) tab.setAttribute('aria-pressed',String(tab.dataset.kind===kind));
  $('chartName').textContent=kinds.get(kind);
  $('formatHint').textContent=({groups:'每列一组，或使用 sample、group、value 三列。配对时请核对样本对应关系。',pca:'首列为特征 ID，其余列为样本。输入的数值将用于主成分分析。',correlation:'首列为特征 ID，其余列为样本；按样本计算 Pearson 相关。',expression:'首列为特征 ID，其余列为样本。',volcano:'提供条目标识、log₂ 倍数变化和显著性列。',enrichment:'提供通路名称、命中比例、命中数和 FDR。'})[kind];
  for(const field of ['pairedField','boxesField','axisField']) $(field).hidden=kind!=='groups';
  for(const field of ['ellipseField','labelField']) $(field).hidden=kind!=='pca';
  $('metaField').hidden=!matrixKinds.has(kind);$('metricField').hidden=kind!=='volcano';
  const previous=drafts.get(kind);
  $('figureTitle').value=previous?.title || '';
  if(!previous) { showExample();return; }
  $('table').value=previous.text;$('metadata').value=previous.meta;$('metric').value=previous.metric;
  source=previous.source;$('source').textContent=source;configureColumns(previous.columns);render();
}
for(const [key,name] of kinds) {
  const button=document.createElement('button');button.type='button';button.dataset.kind=key;button.textContent=name;
  button.onclick=()=>choose(key);$('kinds').append(button);
}
$('table').oninput=()=>{pendingRead++;source='当前数据';$('source').textContent=source;configureColumns(currentColumns());invalidate();};
$('metadata').oninput=invalidate;
$('metric').onchange=()=>{configureColumns(currentColumns());invalidate();};
$('example').onclick=showExample;$('render').onclick=render;
$('file').onchange=async()=>{
  const file=$('file').files[0];if(!file)return;
  const ticket=++pendingRead;$('file').value='';
  try {
    if(file.size>16*1024*1024) throw Error('单项作图支持 16 MiB 以内的文本表。');
    const text=await file.text();if(ticket!==pendingRead)return;
    $('table').value=text;source=file.name;$('source').textContent=source;configureColumns();render();
  }catch(error){if(ticket===pendingRead){invalidate();status(error.message,true);}}
};
$('paired').onchange=render;
for(const id of ['boxes','labels','ellipses','axis','figureTitle']) $(id).oninput=paint;
async function download(format) {
  if(!data)return;
  const legend = format === 'legend';
  let svg=$('chart').querySelector('svg');if(!svg)return;
  if(legend) {
    const colors=groupColors(data.design.map(row=>({...row,plotColor:customColors.get(row.group)})));
    svg=drawStandaloneLegend(document.createElement('div'),Object.keys(colors),colors,{shapes:kind==='pca'});
  }
  const options={background:$('background').value,width:Number($('size').value)};
  try{
    const fileName='ExperiAnalysis-'+kind+(legend?'-legend.svg':'.'+format);
    const blob=format!=='png'?new Blob([serializeFigure(svg,options)],{type:'image/svg+xml'}):await exportFigurePng(svg,options);
    const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=fileName;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),2000);
  }catch(error){status(error.message,true);}
}
$('legend').onclick=()=>download('legend');
$('svg').onclick=()=>download('svg');$('png').onclick=()=>download('png');
const requested=new URLSearchParams(location.search).get('kind');
choose(kinds.has(requested)?requested:'groups');
