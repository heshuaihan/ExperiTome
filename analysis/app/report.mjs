// SPDX-License-Identifier: MIT
import {escapeHTML as h} from './core.mjs';
import {gzip} from './vendor/pako/pako.esm.mjs';

const number = Intl.NumberFormat('zh-CN', {maximumSignificantDigits: 6});
const display = (value) => value == null || value === '' ? '—'
  : typeof value === 'number' ? (Number.isFinite(value) ? (value!==0 && Math.abs(value)<.0001 ? value.toExponential(3) : number.format(value)) : '—') : value;
const percent = (value) => Number.isFinite(value) ? number.format(value * 100) + '%' : '—';
const safeTitle = (value) => h(value ?? 'ExperiAnalysis 结果报告');

export function reportTable(headers, rows) {
  if (!rows.length) return '<p class="muted">暂无记录。</p>';
  return '<div class="table-scroll"><table><thead><tr>' +
    headers.map(value => '<th scope="col">' + h(value) + '</th>').join('') +
    '</tr></thead><tbody>' +
    rows.map(row => '<tr>' + row.map(value => '<td>' + h(display(value)) + '</td>').join('') + '</tr>').join('') +
    '</tbody></table></div>';
}

function fullTableDownload(headers, rows, filename) {
  const clean = value => String(value??'').replace(/[\t\r\n]/g,' ');
  const tsv = [headers, ...rows].map(row=>row.map(clean).join('\t')).join('\n')+'\n';
  const bytes = gzip(tsv,{level:5});
  let binary = '';
  for (let offset=0; offset<bytes.length; offset+=16384) binary+=String.fromCharCode(...bytes.subarray(offset,offset+16384));
  return '<a download="'+h(filename)+'.tsv.gz" href="data:application/gzip;base64,'+btoa(binary)+'">下载全部 '+rows.length+' 条（TSV.gz）</a>';
}

export function reportResultTable(headers, rows, filename) {
  if (rows.length <= 200) return reportTable(headers,rows);
  const fdr=headers.indexOf('FDR');
  const best=fdr<0 ? rows : rows.toSorted((a,b)=>(a[fdr]??Infinity)-(b[fdr]??Infinity));
  return '<p class="caption">预览前 100 条 · '+fullTableDownload(headers,rows,filename)+'</p>'+
    reportTable(headers,best.slice(0,100));
}

export function reportDisclosure(label, html) {
  return '<details><summary>' + h(label) + '</summary>' + html + '</details>';
}

// The HTML body and SVGs are assembled from app-generated markup. Text from inputs
// is always escaped by the caller or by the helpers in this file.
export function reportDocument({title, mode, subtitle, metrics, sections, synthetic = false}) {
  return '<!doctype html><html lang="zh-CN"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">' +
  '<title>' + safeTitle(title) + '</title><style>' +
  ':root{--ink:#193343;--muted:#4c6571;--line:#d8e4e2;--accent:#166660;--wash:#f3f6f4;--paper:#fff}*{box-sizing:border-box}body{margin:0;background:var(--wash);color:var(--ink);font:16px/1.7 "Segoe UI","Microsoft YaHei",system-ui,sans-serif}header{background:#173c41;color:#fff}.wrap{width:min(1120px,100% - 30px);margin:auto}header .wrap{padding:34px 0 26px}header p{margin:0;color:#d9ede8}.kicker{letter-spacing:.09em;font-size:.8rem}h1{font-size:clamp(28px,4vw,46px);line-height:1.24;margin:9px 0 10px}main{padding:20px 0 38px}nav{display:flex;flex-wrap:wrap;gap:8px 16px;margin:18px 0}a{color:var(--accent);text-underline-offset:3px}a:focus-visible,summary:focus-visible{outline:3px solid #2b8176;outline-offset:4px}.metrics{display:grid;grid-template-columns:repeat(auto-fit,minmax(135px,1fr));gap:10px;padding:0;margin:0}.metrics div,section{border:1px solid var(--line);border-radius:14px;background:var(--paper)}.metrics div{padding:12px 16px}.metrics dt,.muted,.caption{color:var(--muted)}.metrics dd{margin:0;font-variant-numeric:tabular-nums;font-size:1.5rem;font-weight:650}section{margin:14px 0;padding:clamp(14px,2.3vw,25px);scroll-margin-top:12px}h2{margin:0 0 12px;font-size:1.4rem}h3{margin:15px 0 8px}section p{margin:8px 0 12px}.report-figures{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:15px}.report-figures figure{margin:0;min-width:0;border:1px solid var(--line);border-radius:10px;padding:12px;background:#fff;break-inside:avoid}.report-figures figure.wide{grid-column:1/-1}figcaption{font-weight:620;margin-bottom:8px}.report-figures svg,.report-figures img{display:block;width:100%;height:auto}.table-scroll{overflow:auto;max-height:440px}table{border-collapse:collapse;width:100%;font-size:.88rem;font-variant-numeric:tabular-nums}th,td{text-align:left;padding:8px 10px;border-bottom:1px solid var(--line);overflow-wrap:anywhere}th{background:#edf4f1;position:sticky;top:0}details{margin:10px 0;border:1px solid var(--line);border-radius:8px;padding:9px 12px}summary{cursor:pointer;font-weight:620;color:var(--accent)}pre{overflow:auto;white-space:pre-wrap;overflow-wrap:anywhere;font:inherit;margin:9px 0}.note{padding:10px 14px;border-left:4px solid #826226;background:#fff6e2}@media(max-width:710px){.report-figures{grid-template-columns:1fr;gap:10px}nav{gap:8px 12px}}@media print{body,header,section,.metrics div{background:white;color:black}header p{color:#384854}.wrap{width:100%}header .wrap{padding:0 0 12px}section{border:0;padding:0}.table-scroll{max-height:none;overflow:visible}th{position:static}nav{display:none}}' +
  'header{background:#174d4b;color:white;border-top:5px solid #a4c9b9}header .wrap{padding-block:clamp(24px,4vw,48px)}header p,header .kicker{color:#d7e9df}header h1{color:white;letter-spacing:-.035em;line-height:1.17}main.wrap{padding-top:18px}main>section h2{padding-bottom:.55em;border-bottom:1px solid var(--line);letter-spacing:-.02em}main>nav{border-block:1px solid var(--line);padding-block:12px}.report-figures figure{padding:clamp(7px,1.4vw,16px)}.report-figures figcaption{font-size:.88rem;color:#325651}.metrics dd{color:#18594e}.report-figures svg{max-height:70vh}@media print{header{border-top:2px solid #244a42;background:white}header h1,header p,header .kicker{color:black}.report-figures svg{max-height:none}}' +
  '</style></head><body><header><div class="wrap"><p class="kicker">ExperiAnalysis · ' + h(mode) + '</p><h1>' + safeTitle(title) +
  '</h1><p>' + h(subtitle) + '</p></div></header><main class="wrap">' +
  (synthetic ? '<p class="note">合成示例数据</p>' : '') +
  '<dl class="metrics">' + metrics.map(([label, value]) => '<div><dt>' + h(label) + '</dt><dd>' + h(display(value)) + '</dd></div>').join('') + '</dl>' +
  '<nav aria-label="报告目录">' + sections.map((section, i) => '<a href="#section-' + (i+1) + '">' + h(section.title) + '</a>').join('') + '</nav>' +
  sections.map((section, i) => '<section id="section-' + (i+1) + '"><h2>' + h(section.title) + '</h2>' + section.html + '</section>').join('') +
  '</main></body></html>';
}

export function reportFigures(figures = []) {
  if (!figures.length) return '<p class="muted">本次没有可嵌入的图形。</p>';
  return '<div class="report-figures">' + figures.map(({label, svg, png, wide}) => {
    const art=png&&/^data:image\/png;base64,[A-Za-z0-9+/=]+$/.test(png)
      ? '<img src="'+png+'" alt="'+h(label)+'" decoding="async" loading="lazy">' : svg??'';
    return '<figure'+(wide?' class="wide"':'')+'><figcaption>'+h(label)+'</figcaption>'+art+'</figure>';
  }).join('') + '</div>';
}

export function comparisonCounts(result) {
  const rows = result.differential ?? [];
  return {
    tested: result.audit?.testedFeatures ?? rows.filter(row => row.status === 'tested').length,
    up: rows.filter(row => row.hit && row.logFC > 0).length,
    down: rows.filter(row => row.hit && row.logFC < 0).length,
    flat: rows.filter(row => row.hit && row.logFC === 0).length,
  };
}

const statusLabels = {
  tested:'已检验', filtered_low_expression:'低表达过滤', insufficient_observations:'观测不足',
  undefined_test:'检验未定义', case_only:'仅处理组检出', control_only:'仅对照组检出', exploration_only:'表达探索',
};

export function buildExpressionReport(entries, {design = [], figures = [], comparisonFigures = [], enrichmentFigures = [],
  viewNote = '', ellipseNote = false, pca:chosenPca, sourceQc} = {}) {
  const result = entries[0]?.result;
  if (!result) throw new Error('请先完成分析。');
  const exploration = result.mode === 'expression';
  const mode = result.mode === 'counts' || exploration ? '转录组' : '蛋白组';
  const qc = result.qc ?? {};
  const pca = chosenPca ?? qc.pca ?? {};
  const groups = [...new Map(design.filter(row => !row.exclude).map(row => [row.sample, row.group])).values()];
  const nGroups = new Set(groups.length ? groups : result.groups ?? []).size;
  const sections = [{
    title:'定量矩阵质控与样本设计',
    html:reportTable(['生物样本','组别','检出特征','缺失比例','中位数','原始计数文库大小'],
      result.sampleIds.map((sample,i)=>[sample,result.groups?.[i],qc.counts?.[i],percent(qc.missing?.[i]),qc.medians?.[i],qc.librarySizes?.[i]])) +
      (qc.pca ? '<p class="caption">PCA 使用 ' + h(pca.features ?? result.audit?.pcaFeatureCount ?? '—') + ' 个特征。' +
        h(pca.status ?? '') + (Array.isArray(pca.variance) && pca.variance.length
          ? ' 解释方差（前五轴） ' + pca.variance.slice(0, 5).map((v,i) => 'PC' + (i+1) + ' ' + percent(v)).join(' · ') : '') + '</p>' : '') +
      (ellipseNote && figures.some(figure=>figure.id==='pca') ? '<p class="caption">PCA 虚线为样本得分的 95% 正态参考描述轮廓。图中只绘制至少三个非共线样本的组别。</p>' : '') +
      reportFigures(figures) +
      reportDisclosure('展开文件与样本对应记录',reportTable(['输入 Run','生物样本','组别','排除'],
        design.map(row=>[row.run,row.sample,row.group,row.exclude?'是':'否']))),
  }];
  sections.unshift(sourceQc ?? {title:'原始数据与上游质控',
    html:'<p>本次未加入上游质控文件。下节记录定量矩阵和样本设计的检查结果。</p>'});
  if (result.omnibus) {
    const overall=result.omnibus, rows=overall.rows??[];
    const significant=rows.filter(row=>row.status==='tested' && row.FDR<result.options.alpha);
    const table=items=>reportResultTable(['ID','F 统计量','P value','FDR','状态'],
      items.map(row=>[row.id,row.statistic,row.PValue,row.FDR,statusLabels[row.status]??row.status]),'omnibus');
    sections.push({title:'多组整体检验',
      html:'<p>' + h((overall.groups??[]).join(' / ')) + ' · ' + h(overall.testedFeatures) + ' 项有效检验 · '
        + h(significant.length) + ' 项达到 FDR 阈值。组间方向与效应量见各项比较。</p>'
        + '<p class="caption">' + h(overall.method) + '</p>'
        + table(significant.toSorted((a,b)=>a.FDR-b.FDR || a.PValue-b.PValue).slice(0,15))
        + reportDisclosure('展开完整整体检验结果',table(rows))});
  }
  if (!exploration) {
    const testScope=result.options?.fitScope==='all'?'所有组共享同一个模型；整体检验与各比较分别校正。':'每项比较使用所选两组拟合并校正。';
    sections.push({
      title:'差异比较',
      html:'<p>效应方向为处理组减对照组。' + testScope + '上下调计数使用运行时的 FDR 和效应量阈值。</p>' +
        reportTable(['比较','有效检验','上调','下调','零效应命中','FDR','|log₂FC|'],entries.map(({result:r,label})=>{
          const {tested,up,down,flat}=comparisonCounts(r);
          return [label,tested,up,down,flat,r.options?.alpha,r.options?.lfcThreshold];
        })) + (viewNote ? '<p class="caption">' + h(viewNote) + '</p>' : '') +
        entries.map(({label},i) => '<h3>' + h(label) + '</h3>' + reportFigures(comparisonFigures[i])).join(''),
    });
  }
  if (entries.some(({result:r})=>r.enrichments?.length)) {
    const direction={up:'上调',down:'下调',pooled:'合并'};
    const printStep=({method,rows,audit},filename)=>{
      const label=method==='ranked'?'排序富集 · GSEA':'过度表示分析 · ORA';
      const summary=method==='ranked'
        ? '排名 ' + (audit.rankedFeatures??'—') + ' 个基因 · ' + rows.length + ' 项检验。' + (audit.ranking??'')
        : (audit.directions??[]).map(row=>(direction[row.direction]??row.direction)+' · 背景 '+row.backgroundSize+
          ' · 候选 '+row.foregroundSize+' · 检验 '+row.testedSets+(row.testedSets?'':' · '+(row.status??''))).join(' / ');
      const source=[audit.source?.type??audit.source?.name,audit.source?.version].filter(Boolean).join(' · ');
      const html=method==='ranked'
        ? reportResultTable(['集合','集合大小','NES','P value','FDR','Leading edge'],rows.map(row=>[row.name,row.size,row.NES,row.PValue,row.FDR,row.leadingEdge]),filename+'-GSEA')
        : reportResultTable(['方向','集合','命中数','Gene ratio','富集倍数','P value','FDR','命中成员'],
          rows.map(row=>[direction[row.direction],row.name,row.overlap,row.ratio,row.score,row.PValue,row.FDR,row.genes]),filename+'-ORA');
      return '<p>' + h([source,label,summary].filter(Boolean).join(' · ')) + '</p>' +
        reportDisclosure('展开 ' + label + '全表 · '+rows.length+' 条',html);
    };
    sections.push({title:'功能富集',html:entries.map(({label,result:r},i)=>
      '<h3>' + h(label) + '</h3>' + (r.enrichments?.length
        ? (enrichmentFigures[i]?.length?reportFigures(enrichmentFigures[i]):'') + r.enrichments.map(entry=>printStep(entry,'comparison-'+(i+1))).join('')
        : '<p class="muted">此比较尚无富集运行记录。</p>')).join('')});
  }
  sections.push({
    title: exploration ? '表达探索记录' : '完整结果表',
    html: entries.map(({result:r,label},i) => {
      const rows=r.differential??[];
      const filename='comparison-'+(i+1);
      const table = exploration ? reportResultTable(['ID','状态'],rows.map(row=>[row.id,statusLabels[row.status]??row.status]),filename)
        : reportResultTable(['ID','log₂FC','P value','FDR','统计量','95% CI 下限','95% CI 上限','状态','n 处理','n 对照'],rows.map(row=>
          [row.id,row.logFC,row.PValue,row.FDR,row.rankStatistic??row.t,row.CI_low,row.CI_high,statusLabels[row.status]??row.status,row.nCase,row.nControl]),filename);
      return reportDisclosure(label+' · '+rows.length+' 条记录',table);
    }).join(''),
  },{
    title:'方法与复现',
    html:entries.map(({result:r,label})=>reportDisclosure(label,
      '<p>' + h(r.method) + '</p>' + (r.warnings?.length ? '<p class="note">' + h(r.warnings.join(' · ')) + '</p>' : '') +
      '<pre>' + h(JSON.stringify({pipeline:r.audit?.pipeline,versions:r.versions,testingSamples:r.audit?.testingSamples,
        testFamily:r.audit?.testFamily,imputedCells:r.audit?.imputedCells, inputAudit:r.audit?.input?.importAudit,
        options:r.options},null,2)) + '</pre>')).join(''),
  });
  return reportDocument({
    title: mode + '分析报告', mode,
    subtitle: exploration ? 'TPM / FPKM 表达探索' : mode === '蛋白组' ? 'LFQ / DIA-NN · 样本质控与差异比较' : 'RNA-seq counts · 样本质控与差异表达',
    synthetic:Boolean(result.audit?.synthetic),
    metrics:[['生物样本',result.sampleIds.length],['输入特征',result.featureIds.length],['组别',nGroups],['差异比较',exploration?0:entries.length]],
    sections,
  });
}

