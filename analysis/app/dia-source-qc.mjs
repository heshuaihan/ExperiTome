// SPDX-License-Identifier: MIT
import {delimitedRows} from './core.mjs';

const OVERVIEW = [
  ['Precursors.Identified','Identified precursors','count'], ['Proteins.Identified','Identified proteins','count'],
  ['Total.Quantity','Reported total quantity','report units'], ['MS1.Signal','DIA-NN MS1 signal','report units'],
  ['MS2.Signal','DIA-NN MS2 signal','report units'], ['FWHM.Scans','Median peak width (scans)','scans'],
  ['FWHM.RT','Median peak width (RT)','min'], ['Median.Mass.Acc.MS1','Median MS1 mass error','ppm'],
  ['Median.Mass.Acc.MS1.Corrected','Median corrected MS1 mass error','ppm'],
  ['Median.Mass.Acc.MS2','Median MS2 mass error','ppm'],
  ['Median.Mass.Acc.MS2.Corrected','Median corrected MS2 mass error','ppm'],
  ['Normalisation.Instability','Normalisation instability','report units'],
  ['Median.RT.Prediction.Acc','Median RT prediction error','report units'],
  ['Average.Peptide.Length','Average peptide length','residues'], ['Average.Peptide.Charge','Average peptide charge','charge'],
  ['Average.Missed.Tryptic.Cleavages','Average missed cleavages','count'], ['qc_precursors','Filtered precursors','count'],
  ['qc_protein_groups','Filtered protein groups','count'], ['cRAP_precursors','Contaminant precursor count','count'],
  ['median_RT_min','Median reported RT','min'], ['median_IM','Median ion mobility','report units'],
  ['median_normalisation_factor','Median normalisation factor','factor'],
  ['median_log2_protein','Median protein abundance','log₂'], ['common_precursor_RT_offset_min','Common-precursor RT offset','min'],
  ['missing_fraction','Missing observations','fraction'],
];
const REPORT = [
  ['rows','Main report rows','count'], ['proteinGroups','Protein groups in report','count'],
  ['precursors','Distinct precursor IDs','count'], ['peptides','Distinct stripped sequences','count'],
  ['qValid','Rows with valid precursor q-values','count'], ['q01','Rows with precursor q-value < 0.01','count'],
  ['rt','Median precursor RT','min'], ['fwhm','Median FWHM','report units'], ['im','Median ion mobility','report units'],
  ['massEvidence','Median mass evidence','score'], ['quantityQuality','Median quantity quality','score'],
  ['normalisation','Median normalisation factor','factor'],
];

export function diaQcSelect(columns) {
  const used = new Set(columns);
  if (!used.has('Run') || !used.has('Protein.Group')) throw new Error('DIA-NN 主报告需包含 Run 与 Protein.Group 列。');
  const id = name => '"' + name + '"';
  const text = name => "nullif(trim(cast(" + id(name) + " as varchar)),'')";
  const number = name => 'try_cast(' + id(name) + ' as double)';
  const distinct = (column, alias) => 'count(distinct ' + text(column) + ') as "' + alias + '"';
  const summary = [text('Run') + ' as run', 'count(*) as "rows"', distinct('Protein.Group','proteinGroups')];
  if (used.has('Precursor.Id')) summary.push(distinct('Precursor.Id','precursors'));
  if (used.has('Stripped.Sequence')) summary.push(distinct('Stripped.Sequence','peptides'));
  if (used.has('Q.Value')) {
    const valid = number('Q.Value') + ' between 0 and 1';
    summary.push('count(*) filter (where ' + valid + ') as "qValid"',
      'count(*) filter (where ' + valid + ' and ' + number('Q.Value') + ' < 0.01) as q01');
  }
  for (const [column, alias] of [
    ['RT','rt'], ['FWHM','fwhm'], ['IM','im'], ['Mass.Evidence','massEvidence'],
    ['Quantity.Quality','quantityQuality'], ['Normalisation.Factor','normalisation'],
  ]) if (used.has(column)) {
    const value = number(column);
    summary.push('median(case when isfinite(' + value + ') then ' + value + ' end) as "' + alias + '"');
  }
  return summary.join(', ');
}

function finite(value) {
  if (value == null || String(value).trim() === '') return null;
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
}

function runQc(label, kind, rows, definitions, notes, sourceRows) {
  if (!rows.length || rows.some(row => !row.run)) throw new Error('DIA-NN 统计中没有有效的 Run 名称。');
  if (rows.length > 500) throw new Error('Run 数超过 500，请拆分质控输入。');
  const present = definitions.filter(([key]) => rows.some(row => row[key] != null));
  if (!present.length) throw new Error('输入表没有可绘制的 DIA-NN 质控列。');
  return {
    kind, label,
    metrics: [
      {key:'Run 数',value:new Set(rows.map(row=>row.run)).size,unit:'runs'},
      ...(Number.isFinite(sourceRows) ? [{key:'输入报告行数',value:sourceRows,unit:'rows'}] : []),
    ],
    tables:[{title:'逐 Run 指标',headers:['Run',...present.map(([,desc,unit])=>desc+' ('+unit+')')],
      rows:rows.map(row=>[row.run,...present.map(([key])=>row[key])])}],
    series:present.map(([key,desc,unit])=>({key,label:desc,xLabel:'Run (file order)',yLabel:unit,
      points:rows.flatMap((row,i)=>row[key]==null?[]:[{x:i+1,y:row[key],label:row.run}]),type:'points'})),
    notes,
  };
}

export function summarizeDiaStats(text, label) {
  const parsed = delimitedRows(text);
  const index = Object.fromEntries(parsed.header.map((name,i)=>[name,i]));
  const runKey = ['File.Name','Run','run'].find(key=>Object.hasOwn(index,key));
  const fields = OVERVIEW.filter(([key])=>Object.hasOwn(index,key));
  if (!runKey || !fields.length) throw new Error('选择 DIA-NN .stats.tsv 文件或含原有 DIA-NN 字段的运行 QC 表。');
  const rows = parsed.rows.map(row=>{
    const run = String(row[index[runKey]]??'').trim().split(/[\\/]/).at(-1);
    return {run,...Object.fromEntries(fields.map(([key])=>[key,finite(row[index[key]])]))};
  });
  return runQc(label,'diann-stats',rows,fields,[
    '指标来自 DIA-NN 的运行级统计表或同列导出。排序沿用表中行顺序。',
    'MS1.Signal 与 MS2.Signal 按 DIA-NN 原字段展示。仪器逐谱 TIC 和 BPC 可从 mzML 查看。',
    '如比较 first-pass 与 final，可分别导入，或在本机 DIA-NN 深入检查中按运行和标识对照。',
  ]);
}

export function summarizeDiaReportRows(rows, label, sourceRows) {
  const cleaned = rows.map(row=>({run:row.run,
    ...Object.fromEntries(REPORT.map(([key])=>[key,finite(row[key])]))}));
  return runQc(label,'diann-report',cleaned,REPORT,[
    '基于工作台筛选前的 DIA-NN 导出报告。搜库版本、软件自身筛选及缺列决定可见范围。',
    'Q.Value 是运行内前体 q 值。小于 0.01 的计数以有效 q 值行为统计范围。',
    'RT、FWHM、离子迁移和质量指标按原报告列汇总。仪器 TIC、BPC 来自 mzML。',
  ],sourceRows);
}

export function diaImportQc(dataset) {
  if (!dataset || !dataset.audit?.precursorFiltersApplied || !dataset.audit.runCounts?.length) return null;
  const counts = dataset.audit.runCounts.map(row=>({run:row.run,input:row.input_rows,retained:row.output_rows,groups:row.groups}));
  const result = runQc(dataset.metadata?.filename||'DIA-NN input','diann-filtering',counts,[
    ['input','Rows before workbench filtering','count'], ['retained','Rows retained','count'],
    ['groups','Protein groups after filtering','count'],
  ],['逐 Run 展示工作台实际使用的筛选结果。'],dataset.audit.sourceRows);
  if (dataset.audit.stages?.length) result.tables.push({title:'顺序筛选记录',
    headers:['条件','进入行数','保留行数','移除行数','无有效值行数'],
    rows:dataset.audit.stages.map(row=>[row.step,row.input_rows,row.output_rows,row.removed_rows,row.missing_nonnumeric_or_nonfinite_in_incoming_rows])});
  if (dataset.audit.runMetrics?.length) result.tables.push({title:'过滤后报告指标分位数',
    headers:['Run','字段','有效行数','P05','Median','P95'],
    rows:dataset.audit.runMetrics.map(row=>[row.run,row.metric,row.n,row.q05,row.median,row.q95])});
  return result;
}

