// SPDX-License-Identifier: MIT
import {GENOME_LIMITS, summarizeVcf, summarizeDepthTsv} from './genome.mjs';
import {escapeHTML as h,tableToTSV} from './core.mjs';
import {reportDisclosure,reportDocument,reportFigures,reportTable} from './report.mjs';
import {zipStore} from './export.mjs';
import {sourceQcSection, sourceQcFiles} from './source-qc.mjs';
import {gunzipStream} from './gzip-stream.mjs';

const $ = id => document.getElementById(id);
const DOC_LIMIT = GENOME_LIMITS.textCharacters;
const demoVcf = [
  '##fileformat=VCFv4.2',
  '##INFO=<ID=ANN,Number=.,Type=String,Description="Synthetic annotations">',
  '#CHROM\tPOS\tID\tREF\tALT\tQUAL\tFILTER\tINFO\tFORMAT\tdemo_A\tdemo_B',
  'I\t125\t.\tA\tG\t80\tPASS\tANN=G|missense_variant|MODERATE\tGT\t0/1\t1/1',
  'I\t245\t.\tAT\tA\t78\tPASS\tANN=A|intron_variant|MODIFIER\tGT\t./.\t0/1',
  'II\t301\t.\tC\tT\t90\tPASS\tANN=T|synonymous_variant|LOW\tGT\t0/0\t1/1',
  'II\t502\t.\tC\tA,CT\t25\tPASS\tANN=A|missense_variant|MODERATE,CT|intron_variant|MODIFIER\tGT\t1/2\t0/.',
  'II\t623\t.\tT\tG\t30\t.\t.\tGT\t1/1\t0/1',
  'III\t700\t.\tA\tC\t9\tLowQual\t.\tGT\t0/1\t0/0',
].join('\n');
const demoDepth = 'contig\tstart\tend\tmean_depth\nI\t0\t1000\t36\nI\t1000\t2000\t29\nII\t0\t1000\t33';

async function readGenomeText(file) {
  if (file.size > DOC_LIMIT) throw new Error('单个输入文件大小上限为 64 MiB。');
  const compressed = /\.(gz|bgz)$/i.test(file.name);
  const decoder = new TextDecoder('utf-8', {fatal:true});
  const parts = [];
  let bytes = 0;
  const reader = (compressed ? gunzipStream(file) : file.stream()).getReader();
  try {
    while (true) {
      const {value, done} = await reader.read();
      if (done) break;
      bytes += value.byteLength;
      if (bytes > DOC_LIMIT) throw new Error('解压后的输入超过 64 MiB，请先在本机提取需要查看的区段。');
      parts.push(decoder.decode(value,{stream:true}));
    }
  } finally {
    await reader.cancel().catch(()=>{});
    reader.releaseLock();
  }
  parts.push(decoder.decode());
  return parts.join('');
}

function barFigure(label, rows, unit, figureTitle) {
  if (!rows.length) return null;
  const sorted = rows.toSorted((a,b) => b[1]-a[1]);
  const view = sorted.slice(0,12);
  const title = sorted.length > view.length ? figureTitle + ' · top 12' : figureTitle;
  const max = Math.max(1, ...view.map(([,count]) => count));
  const height = 56 + view.length * 31;
  const bars = view.map(([name,count],i) => {
    const y = 23 + i * 31;
    const short = name.length > 23 ? name.slice(0,22) + '…' : name;
    const width = count / max * 365;
    return '<g><title>' + h(name) + ' · ' + h(count) + ' ' + h(unit) + '</title>' +
      '<text x="167" y="' + (y+15) + '" text-anchor="end">' + h(short) + '</text>' +
      '<rect x="177" y="' + y + '" width="' + width.toFixed(2) + '" height="20" fill="#24776e"/>' +
      '<text x="' + (188+width) + '" y="' + (y+15) + '">' + h(Number(count.toPrecision(5))) + '</text></g>';
  }).join('');
  return {label,wide:true,svg:'<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 650 ' + height +
    '" role="img" aria-label="' + h(title) + '"><rect width="100%" height="100%" fill="#fff"/>' +
    '<text x="325" y="20" text-anchor="middle" font-family="Arial,sans-serif" font-size="16" font-weight="700">'+h(title)+'</text>' +
    '<g transform="translate(0 13)" font-family="system-ui, sans-serif" font-size="14" fill="#193343">' + bars + '</g></svg>'};
}

function createGenomeReport(vcf, depth, filters, synthetic, {forExport=false}={}) {
  const sites = [['SNP','snp'],['短 indel','indel'],['混合 ALT','mixed'],['其他记录','other']];
  const meta = vcf.metadata, quality = vcf.quality;
  const figures = [
    barFigure('短变异记录类型', sites.map(([,key],i) => [['SNP','Indel','Mixed ALT','Other'][i],vcf.sites[key]]),'records','Types of short variant records'),
    barFigure('各 contig 的纳入记录',vcf.contigs.map(row=>[row.contig,row.count]),'records','Included records by contig'),
    depth ? barFigure('各 contig 的区间加权平均深度',depth.contigs.map(row=>[row.contig,row.meanDepth]),'×','Interval-weighted mean depth by contig') : null,
    barFigure('碱基替换分布',quality.substitutions.map(row=>[row.substitution,row.count]),'alleles','Single-nucleotide substitutions'),
    barFigure('注释影响等级分布',vcf.annotations.impacts.map(row=>[row.impact,row.count]),'records','Annotation impact levels'),
  ].filter(Boolean);
  const used = ['PASS', ...(filters.includeUnfiltered ? ['.'] : []), ...(filters.includeNonPass ? ['未通过过滤'] : [])];
  const sections = [{
    title:'短变异与过滤',
    html:'<p>纳入规则为 ' + h(used.join('、')) + '。按 VCF 行计数，同位置不同记录分别计入。仅使用文件已给出的短变异类别和基因型。</p>' +
      reportFigures(figures.filter(figure=>figure.label.startsWith('短变异') || figure.label.startsWith('各 contig 的纳入'))) + reportTable(['FILTER','输入记录'],vcf.filters.map(row=>[row.filter,row.count])) +
      reportDisclosure('展开全部 contig',reportTable(['Contig','纳入记录'],vcf.contigs.map(row=>[row.contig,row.count]))),
  },{
    title:'样本基因型',
    html:'<p>每个样本按纳入记录的 GT 格计数。部分缺失与完整缺失单独统计，单倍体 ALT 单列。</p>' +
      reportTable(['样本','完整基因型','缺失','部分缺失','参考','杂合','纯合 ALT','单倍体 ALT'],
        vcf.samples.map(row=>[row.name,row.called,row.missing,row.partial,row.reference,row.heterozygous,row.altHomozygous,row.haploidAlt])),
  },{
    title:'变异质量与碱基替换',
    html:'<p>Ti/Tv 按纳入记录中的 A/C/G/T 单碱基 ALT 计数。QUAL 来自位点，DP 与 GQ 来自样本 FORMAT。均值仅用文件中给出且非负的数值。</p>'+
      reportFigures(figures.filter(figure=>figure.label.startsWith('碱基替换')))+
      reportTable(['指标','数值'],[['Transitions',quality.transitions],['Transversions',quality.transversions],
        ['Ti/Tv',quality.ratio===null?'未定义':Number(quality.ratio.toPrecision(5))],
        ['有 QUAL 的位点',quality.qual.n],['平均 QUAL',quality.qual.mean===null?'未提供':Number(quality.qual.mean.toPrecision(5))]])+
      reportTable(['样本','有效 DP 数','平均 DP','有效 GQ 数','平均 GQ'],quality.samples.map(({name,depth,gq})=>
        [name,depth.n,depth.mean===null?'未提供':Number(depth.mean.toPrecision(5)),gq.n,gq.mean===null?'未提供':Number(gq.mean.toPrecision(5))])),
  }];
  if (depth) sections.push({
    title:'区间深度',
    html:'<p>以下为用户提供区间的长度加权深度。未提供的区域不计入，重叠区间会重复计入。本表不估计全基因组覆盖率。</p>' +
      reportFigures(figures.filter(figure=>figure.label.startsWith('各 contig 的区间'))) +
      reportTable(['Contig','区间数','区间长度合计（bp）','加权平均深度（×）'],depth.contigs.map(row=>[row.contig,row.intervals,row.bases,row.meanDepth])),
  });
  sections.push({
    title:'功能后果与来源',
    html:'<p>其中 ' + h(vcf.annotations.annotatedRecords) + ' 条纳入记录带 ANN。每个词或等级对同一记录计一次，一条记录可对应多项。保留原始注释类别供复核。</p>' +
      reportFigures(figures.filter(figure=>figure.label.startsWith('注释影响'))) +
      reportTable(['ANN 后果','记录数'],vcf.annotations.consequences.map(row=>[row.term,row.count])) +
      reportTable(['ANN 影响等级','记录数'],vcf.annotations.impacts.map(row=>[row.impact,row.count])),
  },{
    title:'统计口径',
    html:'<p>VCF 版本 ' + h(meta.version) + '。流程读取现有 VCF 和可选区间深度表。上游所用参考、比对、调用和注释数据库请以原流程记录为准。符号 ALT 和多碱基等长替换归入其他，混合 ALT 表示同一记录中存在不同短变异类型。</p>' +
      [...vcf.warnings, ...(depth?.warnings || [])].map(warning=>'<p class="caption">' + h(warning) + '</p>').join(''),
  });
  const metrics = [['输入记录',meta.totalRecords],['纳入记录',meta.includedRecords],['排除记录',meta.excludedRecords],['样本',meta.sampleCount]];
  const source=forExport ? sourceQcSection('genome',{synthetic}) ?? {title:'原始数据与上游质控',
    html:'<p>本次未加入读段或比对质控文件。下节记录输入 VCF 和可选深度表。</p>'} : null;
  return {
    html:forExport?reportDocument({title:'基因组分析报告',mode:'基因组',
      subtitle:'读段与比对质控 · VCF · 基因型与区间深度',synthetic,metrics,sections:[source,...sections]}):'',
    preview:'<div class="result-metrics">' + metrics.map(([k,v])=>'<div><strong>'+h(v)+'</strong><span>'+h(k)+'</span></div>').join('')+'</div>' +
      sections.map(section=>'<section><h3>'+h(section.title)+'</h3>'+section.html+'</section>').join(''),
    files:{
      ...(forExport?sourceQcFiles('genome',{synthetic}):{}),
      'filters.tsv':tableToTSV(vcf.filters),'variant_types.tsv':tableToTSV(sites.map(([label,key])=>({type:label,count:vcf.sites[key]}))),
      'contigs.tsv':tableToTSV(vcf.contigs),'sample_genotypes.tsv':tableToTSV(vcf.samples),
      'vcf_quality.json':JSON.stringify(quality,null,2),'snp_substitutions.tsv':tableToTSV(quality.substitutions),
      'ann_consequences.tsv':tableToTSV(vcf.annotations.consequences),'ann_impacts.tsv':tableToTSV(vcf.annotations.impacts),
      'audit.json':JSON.stringify({input:meta,filters,synthetic,warnings:vcf.warnings,depth:depth ? {intervals:depth.intervals,bases:depth.bases,meanDepth:depth.meanDepth,warnings:depth.warnings}:null},null,2),
      ...(depth ? {'depth_contigs.tsv':tableToTSV(depth.contigs)} : {}),
      ...Object.fromEntries(figures.map(({svg},i)=>['figures/figure-'+(i+1)+'.svg',svg])),
    },
  };
}

export function initGenomeUi(saveBlob) {
  let reportInput;
  let busy = false;
  function clear() {
    reportInput = undefined;
    $('genomeResults').classList.add('hidden');
    $('genomeOutput').replaceChildren();
    $('genomeStatus').textContent = '';
  }
  async function run(synthetic) {
    if (busy) return;
    clear();
    const file = $('vcfFile').files?.[0];
    if (!file && !synthetic) {
      $('genomeStatus').textContent = '请先选择 VCF 文件。';
      return;
    }
    busy = true;
    const controls = Array.from($('genomeForm').querySelectorAll('input,button'));
    controls.forEach(node=>{node.disabled=true;});
    const filters = {includeUnfiltered:$('includeUnfiltered').checked,includeNonPass:$('includeNonPass').checked};
    $('genomeStatus').textContent = '正在读取并汇总本地文件…';
    try {
      await new Promise(resolve=>setTimeout(resolve,0));
      const depthFile = $('depthFile').files?.[0];
      const vcf = summarizeVcf(synthetic ? demoVcf : await readGenomeText(file),filters);
      const depth = synthetic ? summarizeDepthTsv(demoDepth) : depthFile ? summarizeDepthTsv(await readGenomeText(depthFile)) : null;
      reportInput=[vcf,depth,filters,synthetic];
      $('genomeOutput').innerHTML=createGenomeReport(...reportInput).preview;
      $('genomeResults').classList.remove('hidden');
      $('genomeStatus').textContent = synthetic ? '已生成合成示例。' : '已生成基因组报告。';
    } catch(error) {
      $('genomeStatus').textContent = '无法生成报告。' + (error.message || String(error));
    } finally {
      busy=false;
      controls.forEach(node=>{node.disabled=false;});
    }
  }
  $('genomeForm').addEventListener('submit',event=>{event.preventDefault();void run(false);});
  $('demoGenome').addEventListener('click',()=>void run(true));
  $('genomeForm').addEventListener('change',clear);
  function download(all) {
    if (!reportInput) return;
    try {
      const report=createGenomeReport(...reportInput,{forExport:true});
      saveBlob(all?zipStore({...report.files,'report.html':report.html}):new Blob([report.html],{type:'text/html;charset=utf-8'}),
        all?'ExperiAnalysis_DNA_results.zip':'ExperiAnalysis_DNA.html');
    } catch (error) { $('genomeStatus').textContent=error?.message||String(error); }
  }
  $('genomeHtml').addEventListener('click',()=>download(false));
  $('genomeZip').addEventListener('click',()=>download(true));
}

