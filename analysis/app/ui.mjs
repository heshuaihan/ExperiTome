import * as core from './core.mjs';
import { runAnalysis, runEnrichment } from './compute.mjs';
import { drawPathway } from './pathway-chart.mjs';
import { importFile } from './import.mjs';
import { LocalHelperClient } from './local-helper-client.mjs';
import {
  drawCorrelation, drawDistributions, drawHeatmap, drawMA, drawPca, drawVolcano, drawFeatureAbundance, drawMissingness,
} from './charts.mjs';
import { serializeFigure, exportFigurePng } from './figure-export.mjs';
import { buildExpressionReport, comparisonCounts, reportTable } from './report.mjs';
import { initGenomeUi } from './genome-ui.mjs';
import { initSourceQc, addSourceQc, updateSourceQc, sourceQcSection, sourceQcFiles } from './source-qc.mjs';
import { diaImportQc, summarizeDiaReportRows } from './dia-source-qc.mjs';

const $ = (id) => document.getElementById(id);
const state = {
  dataset: null,
  file: null,
  dataSource: null,
  helperClient: new LocalHelperClient(),
  helperCapabilities: null,
  helperFile: null,
  helperCompareFile: null,
  helperFastaFile: null,
  helperBusy: false,
  helperController: null,
  design: [],
  results: null,
  comparisons: [],
  analysisOptions: null,
  controller: null,
  running: false,
  selectedFeature: '',
  enrichBusy: false,
};

const WORKSPACES = {
  genome:{name:'基因组', note:'从读段质控到变异与覆盖', steps:[
    ['genome-source-qc','读段与比对质控'], ['genome-area','导入变异与覆盖'], ['genomeResults','基因组报告与下载'],
  ]},
  counts:{name:'转录组',note:'从读段、比对到表达分析',steps:[
    ['rna-source-qc','读段与计数质控'], ['data-stage','导入基因表达'], ['design-stage','样本设计'],
    ['analysis-stage','表达分析'], ['results-stage','转录组报告与下载'],
  ]},
  proteomics:{name:'蛋白组',note:'从质谱采集、鉴定到定量比较',steps:[
    ['proteomics-source-qc','采集与原报告质控'], ['data-stage','导入蛋白定量'], ['design-stage','样本设计'],
    ['analysis-stage','定量分析'], ['results-stage','蛋白组报告与下载'],
  ]},
};
const expressionStates = new Map();
const expressionStateKeys = ['dataset','file','dataSource','design','results','comparisons','analysisOptions','selectedFeature','demoGmt'];
let workspace = 'proteomics', mountedExpression = 'proteomics', initialExpression;

const CHART_IDS = {
  pca: 'pcaChart', correlation: 'correlationChart', distributions: 'distributionChart',
  volcano: 'volcanoChart', ma: 'maChart', heatmap: 'heatmapChart', abundance: 'abundanceChart', missingness: 'missingnessChart',
};

function show(id, visible = true) { $(id).classList.toggle('hidden', !visible); if (id.endsWith('-stage')) syncNavigation(); }
function setAlert(id, message = '', success = false) {
  const node = $(id);
  node.textContent = message;
  node.classList.toggle('is-success', success);
  show(id, Boolean(message));
}
function setStatus(text, tone = '') {
  const node = $('dataStatus');
  node.textContent = text;
  node.className = `status-pill${tone ? ` is-${tone}` : ''}`;
}
function formatNumber(value, digits = 3) {
  if (value == null || value === '') return '—';
  const number = Number(value);
  if (!Number.isFinite(number)) return '—';
  if (number !== 0 && Math.abs(number) < 0.001) return number.toExponential(digits);
  return number.toLocaleString(undefined, { maximumFractionDigits: digits });
}
function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]));
}
function plainText(value) {
  if (value == null) return '';
  if (typeof value === 'string') return value;
  if (Array.isArray(value)) return value.map(plainText).filter(Boolean).join('\n');
  try { return JSON.stringify(value, null, 2); } catch { return String(value); }
}
function normalizeProgress(value) {
  if (typeof value === 'string') return { message: value, progress: null };
  if (!value || typeof value !== 'object') return { message: '处理中…', progress: null };
  const raw = Number(value.progress ?? value.percent ?? value.fraction);
  const progress = Number.isFinite(raw) ? Math.max(0, Math.min(100, raw <= 1 ? raw * 100 : raw)) : null;
  return { message: value.message || value.status || value.stage || '处理中…', progress };
}
function activeMode() { return $('dataMode').value; }
function activeScale() { return $('dataScale').value; }

function buildFilters({ localHelper = false } = {}) {
  if (activeMode() !== 'proteomics') {
    return { filters: [], exclude_protein_group_contains: [], minimum_distinct_peptides: 0, peptide_count_scope: $('peptideScope').value };
  }
  const specs = [
    ['Q.Value', 'filterQValue'], ['Global.Q.Value', 'filterGlobalQValue'],
    ['PG.Q.Value', 'filterPgQValue'], ['Global.PG.Q.Value', 'filterGlobalPgQValue'],
  ];
  const filters = specs.flatMap(([column, id]) => {
    const raw = $(id).value.trim();
    if (!raw) return [];
    const threshold = Number(raw);
    if (!Number.isFinite(threshold) || threshold < 0 || threshold > 1) throw new Error(`${column} 阈值须为 0 到 1 之间的数。`);
    return [[column, '<', threshold]];
  });
  if (localHelper) {
    const optionalFilters = [
      ['Lib.Peptidoform.Q.Value', 'filterLibPeptidoformQValue', '<', true],
      ['Quantity.Quality', 'filterQuantityQuality', '>', false],
      ['PG.MaxLFQ.Quality', 'filterPgMaxLfqQuality', '>', false],
    ];
    for (const [column, id, operator, probability] of optionalFilters) {
      const raw = $(id).value.trim();
      if (!raw) continue;
      const threshold = Number(raw);
      if (!Number.isFinite(threshold) || (probability && (threshold < 0 || threshold > 1))) {
        throw new Error(`${column} 阈值无效${probability ? '；须在 0 到 1 之间' : ''}。`);
      }
      filters.push([column, operator, threshold]);
    }
  }
  const peptideRaw = $('minimumPeptides').value.trim();
  const peptides = peptideRaw ? Number(peptideRaw) : 0;
  if (!Number.isInteger(peptides) || peptides < 0) throw new Error('最少 distinct peptides 须为大于或等于 0 的整数。');
  const contaminant = $('contaminantText').value.trim();
  return {
    filters,
    exclude_protein_group_contains: contaminant ? [contaminant] : [],
    minimum_distinct_peptides: peptides,
    peptide_count_scope: $('peptideScope').value,
    require_proteotypic_group: localHelper && $('requireProteotypicGroup').checked,
  };
}

function hasHelperOnlyImportSettings() {
  if (activeMode() !== 'proteomics') return false;
  return ['filterLibPeptidoformQValue', 'filterQuantityQuality', 'filterPgMaxLfqQuality'].some((id) => $(id).value.trim())
    || $('requireProteotypicGroup').checked
    || $('featureColumn').value !== 'Protein.Group'
    || $('quantityColumn').value !== 'PG.MaxLFQ'
    || $('duplicatePolicy').value !== 'error';
}

function helperImportOptions() {
  if (activeMode() !== 'proteomics') throw new Error('本机报告导入目前用于 LFQ 蛋白组；RNA counts 与 TPM/FPKM 继续使用原有浏览器导入。');
  if (activeScale() !== 'linear') throw new Error('DIA-NN 本机报告需使用 LFQ 线性尺度；请将矩阵尺度设为线性。');
  const featureColumn = $('featureColumn').value;
  const quantityColumn = $('quantityColumn').value;
  const compatible = quantityColumn.startsWith('PG.') ? featureColumn === 'Protein.Group'
    : quantityColumn.startsWith('Genes.') ? featureColumn === 'Genes'
      : featureColumn === 'Precursor.Id';
  if (!compatible) throw new Error(`特征列 ${featureColumn} 与定量列 ${quantityColumn} 不匹配；请按定量层级选择特征列。`);
  return {
    mode: activeMode(), scale: activeScale(), filters: buildFilters({ localHelper: true }),
    featureColumn, quantityColumn, duplicatePolicy: $('duplicatePolicy').value,
  };
}

function metadataDesign(dataset) {
  const source = dataset?.metadata?.design;
  if (Array.isArray(source)) return new Map(source.map((row) => [String(row.run ?? row.sample ?? ''), row]));
  const samples = dataset?.metadata?.samples;
  if (Array.isArray(samples)) return new Map(samples.map((row) => [String(row.run ?? row.id ?? row.sample ?? ''), row]));
  return new Map();
}

function initializeDesign(dataset) {
  const metadata = metadataDesign(dataset);
  state.design = (dataset.sampleIds || []).map((sampleId) => {
    const details = metadata.get(String(sampleId)) || {};
    return {
      run: String(sampleId),
      sample: String(details.sample ?? details.biologicalSample ?? sampleId),
      group: String(details.group ?? ''),
      exclude: Boolean(details.exclude),
    };
  });
  renderDesign();
}

function currentDesign() {
  return [...$('designRows').querySelectorAll('tr')].map((row) => ({
    run: row.dataset.run,
    sample: row.querySelector('[data-field="sample"]').value.trim(),
    group: row.querySelector('[data-field="group"]').value.trim(),
    exclude: row.querySelector('[data-field="exclude"]').checked,
  }));
}

function renderDesign() {
  const body = $('designRows');
  body.replaceChildren();
  for (const item of state.design) {
    const row = document.createElement('tr');
    row.dataset.run = item.run;
    const run = document.createElement('td');
    run.textContent = item.run;
    const sampleCell = document.createElement('td');
    const sample = document.createElement('input');
    sample.type = 'text'; sample.value = item.sample; sample.dataset.field = 'sample';
    sample.setAttribute('aria-label', `${item.run} 生物样本名称`);
    sampleCell.append(sample);
    const groupCell = document.createElement('td');
    const group = document.createElement('input');
    group.type = 'text'; group.value = item.group; group.dataset.field = 'group';
    group.setAttribute('aria-label', `${item.run} 组别`);
    groupCell.append(group);
    const excludeCell = document.createElement('td');
    excludeCell.className = 'check-cell';
    const exclude = document.createElement('input');
    exclude.type = 'checkbox'; exclude.checked = item.exclude; exclude.dataset.field = 'exclude';
    exclude.setAttribute('aria-label', `排除 ${item.run}`);
    excludeCell.append(exclude);
    row.append(run, sampleCell, groupCell, excludeCell);
    body.append(row);
  }
  $('designCount').textContent = `${state.design.length} 个输入 run`;
  body.oninput = () => { syncDesignFromDom(); invalidateResults(); renderGroupChoices(); updateRunButton(); };
  body.onchange = () => { syncDesignFromDom(); invalidateResults(); renderGroupChoices(); updateRunButton(); };
  renderGroupChoices();
  show('design-stage', true);
  show('analysis-stage', true);
  updateDesignTools();
  updateRunButton();
}

function updateDesignTools() {
  const ready = Boolean(state.dataset) && !state.running && !state.helperBusy;
  $('importDesignButton').disabled = !ready || !$('designFile').files?.length;
  $('saveSessionButton').disabled = !ready;
  $('loadSessionButton').disabled = !ready;
}

function normalizeHeader(value) {
  return String(value ?? '').normalize('NFKC').toLowerCase().replace(/[^a-z0-9]/g, '');
}

function designBoolean(value, label) {
  const text = String(value ?? '').trim().toLowerCase();
  if (['', '0', 'false', 'no', 'n'].includes(text)) return false;
  if (['1', 'true', 'yes', 'y', 'x'].includes(text)) return true;
  throw new Error(`${label} 仅接受 yes/no、true/false、1/0 或空值。`);
}

async function importDesignTable() {
  const file = $('designFile').files?.[0];
  if (!state.dataset) { setAlert('designAlert', '请先导入数据，再匹配样本表。'); return; }
  if (!file) { $('designImportStatus').textContent = '请先选择 CSV / TSV 样本表。'; return; }
  try {
    const parsed = core.delimitedRows(await file.text());
    const normalized = parsed.header.map(normalizeHeader);
    const findColumn = (aliases) => normalized.findIndex((name) => aliases.includes(name));
    const runIndex = findColumn(['run']);
    const sampleIndex = findColumn(['sample', 'biologicalsample', 'biologicalsamplename']);
    const groupIndex = findColumn(['group', 'agegroup', 'day']);
    const excludeIndex = findColumn(['exclude', 'excluded']);
    if (runIndex < 0 || sampleIndex < 0 || groupIndex < 0) {
      throw new Error('样本表需包含 Run/run、sample/Sample 或 biologicalsample，以及 group/age_group/Day 列。');
    }
    const expectedRuns = (state.dataset.sampleIds || []).map(String);
    const expected = new Set(expectedRuns);
    const rows = new Map();
    for (let i = 0; i < parsed.rows.length; i += 1) {
      const raw = parsed.rows[i];
      const run = String(raw[runIndex] ?? '').trim();
      const sample = String(raw[sampleIndex] ?? '').trim();
      const group = String(raw[groupIndex] ?? '').trim();
      if (!run) throw new Error(`样本表第 ${i + 2} 行的 Run 为空。`);
      if (!sample) throw new Error(`样本表第 ${i + 2} 行的 sample 为空。`);
      if (!group) throw new Error(`样本表第 ${i + 2} 行的 group 为空。`);
      if (!expected.has(run)) throw new Error(`样本表包含数据中不存在的 Run：${run}`);
      if (rows.has(run)) throw new Error(`样本表中的 Run 重复：${run}`);
      rows.set(run, { run, sample, group, exclude: excludeIndex < 0 ? false : designBoolean(raw[excludeIndex], `Run ${run} 的 exclude`) });
    }
    const missing = expectedRuns.filter((run) => !rows.has(run));
    if (missing.length) throw new Error(`样本表未覆盖全部输入 Run；缺少 ${missing.slice(0, 8).join(', ')}${missing.length > 8 ? ' …' : ''}`);
    state.design = expectedRuns.map((run) => rows.get(run));
    renderDesign();
    $('designImportStatus').textContent = `已导入 ${file.name}，精确匹配 ${expectedRuns.length} 个输入 Run。`;
    setAlert('designAlert', '');
  } catch (error) {
    $('designImportStatus').textContent = '样本表未导入。';
    setAlert('designAlert', error?.message || String(error));
  }
}

function sessionControls() {
  const ids = [
    'dataMode', 'dataScale', 'expressionUnit', 'filterQValue', 'filterGlobalQValue', 'filterPgQValue',
    'filterGlobalPgQValue', 'minimumPeptides', 'peptideScope', 'contaminantText',
    'filterLibPeptidoformQValue', 'filterQuantityQuality', 'filterPgMaxLfqQuality',
    'featureColumn', 'quantityColumn', 'duplicatePolicy', 'analysisAlpha', 'analysisLfc',
    'technicalAggregation', 'minimumObserved', 'statisticalMethod', 'pAdjust', 'normalization',
    'imputation', 'imputationScope', 'seed',
  ];
  const values = Object.fromEntries(ids.map((id) => [id, $(id).value]));
  values.requireProteotypicGroup = $('requireProteotypicGroup').checked;
  values.upstreamConfirmed = $('upstreamConfirmed').checked;
  values.comparisonPlan = $('comparisonPlan').value;
  values.fitScope = $('fitScope').value;
  values.caseGroup = $('caseGroup').value;
  values.controlGroup = $('controlGroup').value;
  return values;
}

function saveSessionSettings() {
  if (!state.dataset) return;
  const hash = state.dataset.metadata?.sha256 || null;
  const syntheticSeed = state.dataset.metadata?.synthetic ? 417 : null;
  if (!hash && syntheticSeed == null) {
    $('sessionStatus').textContent = '当前输入没有可核对的来源指纹，无法生成可验证的设置文件。';
    return;
  }
  const session = {
    format: 'ExperiAnalysisSettings', version: 1,
    input: { sha256: hash, syntheticSeed, mode: state.dataset.mode, scale: state.dataset.scale },
    settings: { controls: sessionControls(), design: currentDesign() },
  };
  saveBlob(new Blob([JSON.stringify(session, null, 2)], { type: 'application/json;charset=utf-8' }), 'experianalysis_settings.json');
  $('sessionStatus').textContent = '设置已保存；文件不包含原始数据或本机路径。';
}

async function loadSessionSettings() {
  const file = $('sessionFile').files?.[0];
  if (!state.dataset) { $('sessionStatus').textContent = '请先导入与设置文件匹配的数据。'; return; }
  if (!file) { $('sessionStatus').textContent = '请选择 ExperiAnalysis 设置 JSON。'; return; }
  try {
    const saved = JSON.parse(await file.text());
    if (saved?.format !== 'ExperiAnalysisSettings' || saved?.version !== 1 || !saved.settings?.controls || !Array.isArray(saved.settings.design)) {
      throw new Error('设置文件格式或版本不受支持。');
    }
    const input = saved.input || {};
    const currentHash = state.dataset.metadata?.sha256 || null;
    const hashMatches = Boolean(input.sha256 && currentHash && String(input.sha256).toLowerCase() === String(currentHash).toLowerCase());
    const syntheticMatches = Boolean(input.syntheticSeed === 417 && state.dataset.metadata?.synthetic);
    if (!hashMatches && !syntheticMatches) throw new Error('设置文件与当前输入的 SHA-256 不匹配；请先载入原始输入文件。');
    if (input.mode !== state.dataset.mode || input.scale !== state.dataset.scale) throw new Error('设置文件的数据类型或尺度与当前输入不一致。');
    const controls = saved.settings.controls;
    const expectedRuns = (state.dataset.sampleIds || []).map(String);
    const expected = new Set(expectedRuns);
    if (saved.settings.design.length !== expectedRuns.length) throw new Error('设置文件中的样本设计未覆盖全部输入 Run。');
    const designByRun = new Map();
    for (const row of saved.settings.design) {
      const run = String(row?.run ?? '').trim();
      const sample = String(row?.sample ?? '').trim();
      const group = String(row?.group ?? '').trim();
      if (!run || !expected.has(run) || designByRun.has(run)) throw new Error(`设置文件中的 Run 无效或重复：${run || '空'}`);
      if (!sample || !group) throw new Error(`设置文件中的 Run ${run} 缺少 sample 或 group。`);
      designByRun.set(run, { run, sample, group, exclude: Boolean(row.exclude) });
    }
    if (expectedRuns.some((run) => !designByRun.has(run))) throw new Error('设置文件中的 Run 名称与当前输入不完全匹配。');
    const design = expectedRuns.map((run) => designByRun.get(run));
    const groups = new Set(design.filter((row) => !row.exclude).map((row) => row.group));
    const plan = controls.comparisonPlan ?? 'single';
    if (!['single', 'reference', 'pairs'].includes(plan)) throw new Error('设置文件中的比较范围不受支持。');
    if (state.dataset.mode !== 'expression' && plan !== 'pairs' && !groups.has(String(controls.controlGroup))) {
      throw new Error('设置文件中的对照组与当前样本设计不匹配。');
    }
    if (state.dataset.mode !== 'expression' && plan === 'single' && (!groups.has(String(controls.caseGroup)) || controls.caseGroup === controls.controlGroup)) {
      throw new Error('设置文件中的处理组与当前样本设计不匹配。');
    }
    const selectIds = ['dataMode', 'dataScale', 'expressionUnit', 'peptideScope', 'featureColumn', 'quantityColumn', 'duplicatePolicy', 'technicalAggregation', 'statisticalMethod', 'pAdjust', 'normalization', 'imputation', 'imputationScope'];
    for (const id of selectIds) {
      const select = $(id); const value = String(controls[id] ?? '');
      if (![...select.options].some((option) => option.value === value)) throw new Error(`设置文件中的 ${id} 选项不受支持。`);
    }
    if (controls.dataMode !== state.dataset.mode || controls.dataScale !== state.dataset.scale) throw new Error('设置文件的类型/尺度与当前输入不一致。');
    for (const id of ['filterQValue', 'filterGlobalQValue', 'filterPgQValue', 'filterGlobalPgQValue', 'minimumPeptides', 'contaminantText', 'filterLibPeptidoformQValue', 'filterQuantityQuality', 'filterPgMaxLfqQuality', 'analysisAlpha', 'analysisLfc', 'minimumObserved', 'seed']) {
      if (controls[id] == null) throw new Error(`设置文件缺少 ${id} 参数。`);
    }
    state.design = design;
    for (const id of [...selectIds, 'filterQValue', 'filterGlobalQValue', 'filterPgQValue', 'filterGlobalPgQValue', 'minimumPeptides', 'contaminantText', 'filterLibPeptidoformQValue', 'filterQuantityQuality', 'filterPgMaxLfqQuality', 'analysisAlpha', 'analysisLfc', 'minimumObserved', 'seed']) {
      $(id).value = String(controls[id]);
    }
    $('requireProteotypicGroup').checked = Boolean(controls.requireProteotypicGroup);
    $('upstreamConfirmed').checked = Boolean(controls.upstreamConfirmed);
    renderDesign();
    renderGroupChoices();
    $('comparisonPlan').value = plan;
    $('fitScope').value = controls.fitScope === 'all' ? 'all' : 'pairwise';
    $('caseGroup').value = String(controls.caseGroup ?? '');
    $('controlGroup').value = String(controls.controlGroup ?? '');
    if (state.dataset.metadata && state.dataset.mode === 'expression') state.dataset.metadata.expressionUnit = controls.expressionUnit;
    invalidateResults('已载入设置；请检查分组和参数后运行分析。');
    updateHelperControls();
    updateRunButton();
    $('sessionStatus').textContent = `已载入 ${file.name}；数据指纹与 Run 设计匹配。`;
  } catch (error) {
    $('sessionStatus').textContent = error?.message || String(error);
  } finally {
    $('sessionFile').value = '';
    updateDesignTools();
  }
}

function syncDesignFromDom() { state.design = currentDesign(); }

function renderGroupChoices() {
  const included = currentDesign().filter((row) => !row.exclude && row.group);
  const groups = [...new Set(included.map((row) => row.group))];
  const caseSelect = $('caseGroup');
  const controlSelect = $('controlGroup');
  const previousCase = caseSelect.value;
  const previousControl = controlSelect.value;
  for (const [select, previous, placeholder] of [[caseSelect, previousCase, '选择处理组'], [controlSelect, previousControl, '选择对照组']]) {
    select.replaceChildren(new Option(placeholder, ''));
    for (const group of groups) select.add(new Option(group, group));
    select.value = groups.includes(previous) ? previous : '';
  }
  if (groups.length === 2) {
    if (!caseSelect.value) caseSelect.value = groups[1];
    if (!controlSelect.value) controlSelect.value = groups[0];
  }
  $('caseGroup').onchange = () => { invalidateResults(); updateRunButton(); };
  $('controlGroup').onchange = () => { invalidateResults(); updateRunButton(); };
}

function designValidationMessage(dataset, design) {
  if (typeof core.validateDesign !== 'function') return '';
  let validation;
  try { validation = core.validateDesign(dataset, design); }
  catch (error) { return error?.message || String(error); }
  if (validation === true || validation == null) return '';
  if (validation === false) return '样本设计未通过检查。';
  if (typeof validation === 'string') return validation;
  if (Array.isArray(validation)) return validation.map((v) => typeof v === 'string' ? v : plainText(v)).filter(Boolean).join('\n');
  if (validation.ok === false || validation.valid === false) {
    const errors = validation.errors || validation.issues || validation.messages;
    return Array.isArray(errors) ? errors.map(plainText).join('\n') : String(errors || validation.message || '样本设计未通过检查。');
  }
  if (Array.isArray(validation.errors) && validation.errors.length) return validation.errors.map(plainText).join('\n');
  return '';
}

function buildComparisons(design, options, plan) {
  const groups = new Map();
  for (const row of design) {
    if (row.exclude || !row.group || !row.sample) continue;
    if (!groups.has(row.group)) groups.set(row.group, new Set());
    groups.get(row.group).add(row.sample);
  }
  const order = [...groups.keys()];
  if (options.fitScope === 'all') {
    if (order.length < 3 || [...groups.values()].some(samples => samples.size < 2)) {
      throw new Error('全组共享拟合要求至少三组，每组至少两个独立生物样本。');
    }
    if (activeMode() === 'proteomics' && options.statisticalMethod === 'welch') {
      throw new Error('全组共享拟合请选 limma。Welch 可用于每个比较单独拟合。');
    }
  }
  let pairs = [[options.caseGroup, options.controlGroup]];
  if (plan === 'reference') {
    if (!groups.has(options.controlGroup)) throw new Error('请选择用于全部比较的对照组。');
    pairs = order.filter(group => group !== options.controlGroup).map(group => [group, options.controlGroup]);
  } else if (plan === 'pairs') {
    if (order.length > 4) throw new Error('全部两两比较支持最多四组。也可选择共同对照。');
    pairs = order.flatMap((control, index) => order.slice(index + 1).map(group => [group, control]));
  }
  if (pairs.length > 6) throw new Error('每次最多运行六项比较。');
  if (!pairs.length) throw new Error('请先设置有效组别。');
  return pairs.map(([caseGroup, controlGroup]) => {
    if (caseGroup === controlGroup || groups.get(caseGroup)?.size < 2 || groups.get(controlGroup)?.size < 2 ||
        !groups.has(caseGroup) || !groups.has(controlGroup)) {
      throw new Error('参与比较的每组需要至少两个独立生物样本。');
    }
    return {...options, caseGroup, controlGroup};
  });
}

function selectedFitScope() {
  return $('comparisonPlan').value === 'single' ? 'pairwise' : $('fitScope').value;
}

function updateRunButton() {
  const dataReady = Boolean(state.dataset);
  const exploration = activeMode() === 'expression';
  const plan = $('comparisonPlan').value;
  show('fitScopeField', !exploration && plan !== 'single');
  show('caseGroupField', plan === 'single');
  show('controlGroupField', plan !== 'pairs');
  const confirmed = $('upstreamConfirmed').checked;
  const design = currentDesign();
  const validation = dataReady ? designValidationMessage(state.dataset, design) : '';
  let comparisonIssue = '';
  if (dataReady && !validation && !exploration) {
    try { buildComparisons(design, {caseGroup: $('caseGroup').value, controlGroup: $('controlGroup').value, fitScope:selectedFitScope(), statisticalMethod:$('statisticalMethod').value}, plan); }
    catch (error) { comparisonIssue = error.message; }
  }
  const ready = dataReady && !comparisonIssue && confirmed && !state.running && !validation;
  $('runButton').disabled = !ready;
  $('runProgress').textContent = !dataReady ? '请先导入数据或载入合成示例。' : state.running ? '正在运行分析…' : !confirmed ? '请确认上游处理状态。' : comparisonIssue || validation || (exploration ? '表达探索已就绪；仍需为保留样本填写生物样本与组别。' : '样本设计与主要参数已就绪。');
  setAlert('designAlert', validation);
  if (dataReady) $('enrichButton').disabled = activeMode() === 'expression' || state.enrichBusy || state.running || !state.results;
}

function renderDatasetSummary(dataset, sourceLabel) {
  const samples = Array.isArray(dataset.sampleIds) ? dataset.sampleIds.length : 0;
  const features = Array.isArray(dataset.featureIds) ? dataset.featureIds.length : 0;
  let values = 0;
  let missing = 0;
  for (const row of Array.isArray(dataset.values) ? dataset.values : []) {
    for (const value of Array.isArray(row) ? row : []) {
      if (value == null || !Number.isFinite(Number(value))) missing += 1;
      else values += 1;
    }
  }
  const summary = $('datasetSummary');
  summary.replaceChildren();
  const chips = [
    sourceLabel,
    `${features.toLocaleString()} 个${dataset.mode === 'proteomics' ? '蛋白组' : '基因'}`,
    `${samples.toLocaleString()} 个样本 run`,
    `尺度：${dataset.scale || activeScale()}`,
    `${values.toLocaleString()} 个可测数值`,
    `${missing.toLocaleString()} 个缺失值`,
  ];
  const audit = dataset.audit || {};
  if (Number.isFinite(Number(audit.sourceRows))) chips.push(`来源行数：${Number(audit.sourceRows).toLocaleString()}`);
  if (Number.isFinite(Number(audit.retainedRows))) chips.push(`筛选保留行数：${Number(audit.retainedRows).toLocaleString()}`);
  if (typeof audit.precursorFiltersApplied === 'boolean') chips.push(`上游前体过滤：${audit.precursorFiltersApplied ? '已应用' : '未应用'}`);
  if (dataset.metadata?.demo || dataset.audit?.demo) chips.push('合成示例数据');
  for (const label of chips) {
    const chip = document.createElement('span');
    chip.className = 'summary-chip'; chip.textContent = label; summary.append(chip);
  }
  if (audit && (Array.isArray(audit.stages) || audit.notes)) {
    const details = document.createElement('details');
    details.className = 'audit-details';
    const heading = document.createElement('summary'); heading.textContent = '查看导入筛选与行数记录';
    details.append(heading);
    if (Array.isArray(audit.stages) && audit.stages.length) {
      const wrap = document.createElement('div'); wrap.className = 'table-wrap audit-table-wrap';
      const table = document.createElement('table');
      const thead = document.createElement('thead'); const header = document.createElement('tr');
      for (const label of ['筛选步骤', '输入行', '排除行', '保留行', '无效值行']) { const th = document.createElement('th'); th.textContent = label; header.append(th); }
      thead.append(header); table.append(thead);
      const tbody = document.createElement('tbody');
      for (const stage of audit.stages) {
        const row = document.createElement('tr');
        const values = [auditStepLabel(stage.step), stage.input_rows, stage.removed_rows, stage.output_rows, stage.missing_nonnumeric_or_nonfinite_in_incoming_rows];
        for (let index = 0; index < values.length; index += 1) {
          const cell = document.createElement('td'); cell.textContent = values[index] == null ? '—' : String(values[index]);
          if (index === 0 && stage.step) cell.title = String(stage.step);
          row.append(cell);
        }
        tbody.append(row);
      }
      table.append(tbody); wrap.append(table); details.append(wrap);
    }
    if (Array.isArray(audit.runCounts) && audit.runCounts.length) {
      const wrap = document.createElement('div'); wrap.className = 'table-wrap audit-table-wrap';
      const table = document.createElement('table');
      const thead = document.createElement('thead'); const header = document.createElement('tr');
      for (const label of ['输入 run', '来源行', '筛选后行', '保留特征数']) { const th = document.createElement('th'); th.textContent = label; header.append(th); }
      thead.append(header); table.append(thead);
      const tbody = document.createElement('tbody');
      for (const run of audit.runCounts) {
        const row = document.createElement('tr');
        for (const value of [run.run, run.input_rows, run.output_rows, run.groups]) { const cell = document.createElement('td'); cell.textContent = value == null ? '—' : String(value); row.append(cell); }
        tbody.append(row);
      }
      table.append(tbody); wrap.append(table); details.append(wrap);
    }
    if (Array.isArray(audit.runMetrics) && audit.runMetrics.length) {
      const wrap = document.createElement('div'); wrap.className = 'table-wrap audit-table-wrap';
      const table = document.createElement('table');
      const thead = document.createElement('thead'); const header = document.createElement('tr');
      for (const label of ['输入 run', '指标', '有效数值 n', 'Q05', '中位数', 'Q95']) { const th = document.createElement('th'); th.textContent = label; header.append(th); }
      thead.append(header); table.append(thead);
      const tbody = document.createElement('tbody');
      for (const metric of audit.runMetrics) {
        const row = document.createElement('tr');
        for (const value of [metric.run, metric.metric, metric.n, metric.q05, metric.median, metric.q95]) {
          const cell = document.createElement('td'); cell.textContent = value == null ? '—' : typeof value === 'number' ? formatNumber(value, 4) : String(value); row.append(cell);
        }
        tbody.append(row);
      }
      table.append(tbody); wrap.append(table); details.append(wrap);
    }    for (const note of Array.isArray(audit.notes) ? audit.notes : audit.notes ? [audit.notes] : []) {
      const p = document.createElement('p'); p.className = 'audit-note'; p.textContent = String(note); details.append(p);
    }
    summary.append(details);
  }
  show('datasetSummary', true);
}

function auditStepLabel(value) {
  const step = String(value ?? '').trim();
  if (!step) return '筛选步骤';
  if (step.startsWith('Global.PG.Q.Value')) return '全局蛋白组 PG.Q.Value 筛选';
  if (step.startsWith('PG.Q.Value')) return '蛋白组 PG.Q.Value 筛选';
  if (step.startsWith('Global.Q.Value')) return '全局前体 Q.Value 筛选';
  if (step.startsWith('Q.Value')) return '前体 Q.Value 筛选';
  if (step.startsWith('Protein.Group excludes literal')) return '按指定文本排除 Protein.Group';
  if (step.startsWith('distinct peptides >=')) return 'distinct peptide 数目筛选';
  return step;
}

function updateProcessingRuntimeNote() {
  const method = $('imputation').value;
  const note = $('processingRuntimeNote');
  if (activeMode() !== 'proteomics' || method === 'none') { note.textContent = ''; show('processingRuntimeNote', false); return; }
  if (!state.helperCapabilities?.rAvailable) {
    note.textContent = `${method} 插补需要正在运行且提供 Rscript 的本机分析助手；当前不会自动回退到浏览器模式。`;
  } else if (method === 'MinProb') {
    note.textContent = 'MinProb 需要本机 R 与相应软件包；若环境未安装，helper 会返回明确错误。';
  } else {
    note.textContent = 'KNN 插补将由本机 R 环境执行；结果与插补用途会写入方法记录。';
  }
  show('processingRuntimeNote', true);
}

function updateModeControls({resetData=true}={}) {
  const mode = activeMode();
  const exploration = mode === 'expression';
  const proteomics = mode === 'proteomics';
  for (const option of $('dataMode').options) {
    option.hidden = option.disabled = proteomics !== (option.value === 'proteomics');
  }
  show('dataModeWrap', !proteomics);
  show('dataScaleWrap', mode !== 'counts');
  if (mode === 'counts') $('dataScale').value='linear';
  show('helperCard', proteomics);
  show('processingNode', proteomics);
  $('data-stage-label').textContent=proteomics?'蛋白组':'转录组';
  $('data-heading').textContent=proteomics?'导入蛋白定量':'导入基因表达';
  $('data-source-help').textContent=proteomics
    ? '选择 DIA-NN 主报告或蛋白定量矩阵。矩阵第一列为蛋白或蛋白组 ID，列名为样本。'
    : mode==='counts'
      ? '第一列是基因 ID，后续列为样本。RNA-seq counts 需要非负原始整数。'
      : '第一列是基因 ID，后续列为样本。请选择 TPM 或 FPKM 及文件当前尺度。';
  $('methodRecommended').textContent=proteomics?'limma · BH':'edgeR · TMM';
  $('downloadHtmlButton').textContent='下载'+(proteomics?'蛋白组':'转录组')+' HTML';
  show('proteomicsFilters', proteomics);
  show('helperReportOptions', proteomics);
  show('normalizationWrap', proteomics);
  show('imputationWrap', proteomics);
  show('imputationAdvanced', proteomics);
  show('statisticalMethodWrap', proteomics);
  show('pAdjustWrap', !exploration);
  show('minimumObservedWrap', proteomics);
  show('technicalAggregationWrap', mode !== 'counts');
  show('aggregationNode', true);
  show('statisticsNode', !exploration);
  show('expressionUnitWrap', exploration);
  show('contrastGrid', !exploration);
  show('analysisAlphaWrap', !exploration);
  show('analysisLfcWrap', !exploration);
  show('expressionModeNote', exploration);
  show('enrichmentOptions', !exploration);
  $('analysisOptionsHelp').textContent = exploration
    ? '表达探索按所选单位与矩阵尺度处理数据；此模式不进行差异显著性分析。'
    : mode === 'counts'
      ? 'RNA counts 使用 edgeR。先按设计检查计数和 TMM 归一化，再运行所选组间比较。'
      : 'limma、Welch 与 BH/BY 选项会写入方法记录；阈值只控制结果判定。查看阈值仅改变展示。';
  $('designHelp').textContent = exploration
    ? 'TPM/FPKM 探索无需选择 case/control 对比；每行仍需填写生物样本与组别，用于合并技术重复和标注样本 QC。'
    : '每行对应一个输入 run。相同生物学样本的技术重复可填写相同“生物样本”名称；排除样本请勾选对应行。分组标签由你填写。';
  $('aggregationHelp').textContent = mode === 'counts'
    ? 'RNA counts 的技术重复继续按原始计数求和；均值/中位数选项不改变现有 RNA 流程。'
    : '技术重复在原始线性尺度上按所选方式合并，再按矩阵尺度进行后续分析。';
  if (exploration) $('enrichButton').disabled = true;
  updateProcessingRuntimeNote();
  updateHelperControls();
  if (resetData && state.dataset) clearLoadedData('数据类型已更改，请重新导入。');
}

function clearLoadedData(message = '请先导入或载入合成示例数据。') {
  if (state.running) state.controller?.abort();
  state.dataset = null; state.file = null; state.dataSource = null; state.results = null; state.comparisons = []; state.analysisOptions = null; state.design = []; state.selectedFeature = '';
  $('upstreamConfirmed').checked = false;
  $('comparisonPlan').value = 'single';
  $('fitScope').value = 'all';
  $('heatmapFeatures').value = 'significant';
  if (state.demoGmt && $('gmtText').value === state.demoGmt) {
    $('gmtText').value = '';
    $('enrichAfterRun').checked = false;
  }
  state.demoGmt = null;
  $('enrichmentStatus').textContent = '';
  $('normalization').value = 'none';
  $('technicalAggregation').value = 'mean';
  $('minimumObserved').value = '2';
  $('imputation').value = 'none';
  $('imputationScope').value = 'visualization';
  $('seed').value = '417';
  $('statisticalMethod').value = 'limma';
  $('pAdjust').value = 'BH';
  $('designRows').replaceChildren();
  $('caseGroup').replaceChildren(new Option('先填写组别', ''));
  $('controlGroup').replaceChildren(new Option('先填写组别', ''));
  $('datasetSummary').replaceChildren();
  $('targetSummary').replaceChildren();
  show('targetSummary', false);
  updateAtlasLink();
  $('results-stage').classList.add('hidden');
  $('design-stage').classList.add('hidden');
  $('analysis-stage').classList.add('hidden');
  $('runProgress').textContent = message;
  setStatus('等待导入');
  setAlert('dataAlert', '');
  updateProcessingRuntimeNote();
  updateHelperControls();
  updateRunButton();
}

function invalidateResults(message = '分析设置已更改，请重新运行。') {
  if (state.running) state.controller?.abort();
  if (!state.results && !state.running) return;
  state.results = null;
  state.comparisons = [];
  state.analysisOptions = null;
  show('results-stage', false);
  $('enrichButton').disabled = true;
  $('runProgress').textContent = message;
}

function onImportProgress(value) {
  const progress = normalizeProgress(value);
  $('loadProgress').textContent = progress.message;
}

function setHelperStatus(message, tone = '') {
  const node = $('helperStatus');
  node.textContent = message;
  node.className = `status-pill${tone ? ` is-${tone}` : ''}`;
}

function formatBytes(value) {
  const bytes = Number(value);
  if (!Number.isFinite(bytes) || bytes < 0) return '大小未知';
  if (bytes < 1024) return `${bytes} B`;
  const units = ['KB', 'MB', 'GB', 'TB'];
  let size = bytes / 1024; let index = 0;
  while (size >= 1024 && index < units.length - 1) { size /= 1024; index += 1; }
  return `${size.toLocaleString(undefined, { maximumFractionDigits: 1 })} ${units[index]}`;
}

function renderHelperFileSummary(file, elementId = 'helperFileSummary') {
  const root = $(elementId);
  root.replaceChildren();
  if (!file) { show(elementId, false); return; }
  const title = document.createElement('strong');
  title.textContent = `${file.name || '本机文件'} · ${file.type || '类型未知'}`;
  const facts = document.createElement('p');
  facts.textContent = `${formatBytes(file.bytes)} · ${Number(file.rows ?? 0).toLocaleString()} 行 · ${Array.isArray(file.columns) ? file.columns.length.toLocaleString() : '未知'} 列`;
  root.append(title, facts);
  if (Array.isArray(file.columns) && file.columns.length) {
    const preview = document.createElement('p');
    const visible = file.columns.slice(0, 12).map(String);
    preview.textContent = `字段预览：${visible.join(' · ')}${file.columns.length > visible.length ? ` · …另有 ${file.columns.length - visible.length} 列` : ''}`;
    root.append(preview);
  }
  show(elementId, true);
}

function helperReportType(file) { return file?.type === 'report'; }
function helperXicType(file) { return file?.type === 'xic'; }

function updateHelperControls() {
  const client = state.helperClient;
  const connected = Boolean(client?.available);
  const canInspect = connected && client.supports('inspect');
  const mainReport = helperReportType(state.helperFile);
  const mainXic = helperXicType(state.helperFile);
  const compareReport = helperReportType(state.helperCompareFile);
  const canSequence = connected && client.supports('sequence');
  const reportConfigActive = connected && mainReport && activeMode() === 'proteomics';
  const busy = state.helperBusy;
  $('helperRefreshButton').disabled = busy;
  $('helperPickButton').disabled = !canInspect || busy;
  $('helperRegisterButton').disabled = !canInspect || busy || !$('helperPath').value.trim();
  $('helperComparePath').disabled = !reportConfigActive || busy;
  $('helperComparePickButton').disabled = !canInspect || busy || !mainReport;
  $('helperCompareRegisterButton').disabled = !canInspect || busy || !mainReport || !$('helperComparePath').value.trim();
  $('helperRawQcButton').disabled = !connected || !client.supports('dia_qc') || !mainReport || activeMode()!=='proteomics' || busy;
  $('helperImportButton').disabled = !connected || !client.supports('import') || !mainReport || activeMode() !== 'proteomics' || activeScale() !== 'linear' || busy;
  for (const id of ['filterLibPeptidoformQValue', 'filterQuantityQuality', 'filterPgMaxLfqQuality', 'requireProteotypicGroup', 'featureColumn', 'quantityColumn', 'duplicatePolicy']) {
    $(id).disabled = !reportConfigActive || busy;
  }
  show('helperFileSummary', Boolean(state.helperFile));
  show('helperCompareSummary', Boolean(state.helperCompareFile));
  show('helperInspectControls', (mainReport && client.supports('target')) || (mainXic && client.supports('xic')));
  show('helperTargetWrap', mainReport && client.supports('target'));
  show('helperTargetButton', mainReport && client.supports('target'));
  show('helperXicWrap', mainXic && client.supports('xic'));
  show('helperXicButton', mainXic && client.supports('xic'));
  show('helperCompareRegistration', mainReport && client.supports('compare'));
  show('helperReportOptions', activeMode() === 'proteomics' && mainReport);
  $('helperTargetButton').disabled = !mainReport || !client.supports('target') || busy;
  $('helperXicButton').disabled = !mainXic || !client.supports('xic') || busy;
  $('helperCompareButton').disabled = !mainReport || !compareReport || !client.supports('compare') || busy;
  show('helperSequenceTools', canInspect && canSequence);
  $('helperFastaPath').disabled = !canSequence || busy;
  $('helperFastaPickButton').disabled = !canInspect || !canSequence || busy;
  $('helperFastaRegisterButton').disabled = !canInspect || !canSequence || busy || !$('helperFastaPath').value.trim();
  $('helperProteinId').disabled = !state.helperFastaFile || busy;
  $('helperPeptides').disabled = !state.helperFastaFile || busy;
  $('helperSequenceButton').disabled = !state.helperFastaFile || !canSequence || busy || !$('helperProteinId').value.trim();
  show('helperFastaSummary', Boolean(state.helperFastaFile));
  show('helperCancelButton', busy);
  $('helperCancelButton').disabled = !busy;
  $('importDesignButton').disabled = !state.dataset || !$('designFile').files?.length || busy;
  $('saveSessionButton').disabled = !state.dataset || busy;
  $('loadSessionButton').disabled = !state.dataset || busy;
  updateEnrichmentControls();
}

function updateEnrichmentControls() {
  const available = state.helperClient.available && state.helperClient.supports('enrichment');
  const method = $('enrichmentMethod').value;
  const ranked = method === 'ranked' || method === 'both';
  const gmt = Boolean($('gmtText').value.trim());
  $('rankedEnrichmentOption').disabled = !available;
  $('bothEnrichmentOption').disabled = !available;
  $('rankedEnrichmentOption').textContent = available ? '排序富集（GSEA / fgsea）' : '排序富集（需本机 R / fgsea）';
  show('rankedEnrichmentOptions', ranked);
  show('oraDirectionWrap',method!=='ranked');
  show('oraEffectWrap',method!=='ranked');
  show('enrichmentSpeciesWrap',!gmt);
  $('enrichButton').disabled = activeMode() === 'expression' || !state.results || state.enrichBusy || state.running || (ranked && !available);
}

async function refreshHelperStatus() {
  setHelperStatus('正在检查本机分析助手');
  try {
    const previousToken = state.helperCapabilities?.token;
    const capabilities = await state.helperClient.connect();
    if (previousToken && previousToken !== capabilities.token) {
      state.helperFile = null;
      state.helperCompareFile = null;
      state.helperFastaFile = null;
      renderHelperFileSummary(null);
      renderHelperFileSummary(null, 'helperCompareSummary');
      renderHelperFileSummary(null, 'helperFastaSummary');
      $('helperProgress').textContent = '本机分析助手已重新启动，请重新登记文件。';
    }
    state.helperCapabilities = capabilities;
    setHelperStatus(`已连接 · ${capabilities.version}${capabilities.rAvailable ? ' · 本机 R 可用' : ''}`, 'ready');
    updateHelperControls();
    updateProcessingRuntimeNote();
    return capabilities;
  } catch {
    state.helperCapabilities = null;
    setHelperStatus('本机分析助手未连接');
    updateHelperControls();
    updateProcessingRuntimeNote();
    return null;
  }
}

function helperProgress(value) {
  const progress = normalizeProgress(value);
  $('helperProgress').textContent = progress.message;
}

async function runHelperTask(label, operation) {
  if (state.helperBusy) return null;
  const controller = new AbortController();
  state.helperController = controller;
  state.helperBusy = true;
  $('helperProgress').textContent = label;
  setAlert('helperAlert', '');
  updateHelperControls();
  try {
    return await operation(helperProgress, controller.signal);
  } catch (error) {
    if (error?.name === 'AbortError') $('helperProgress').textContent = '本机任务已取消。';
    else setAlert('helperAlert', error?.message || String(error));
    return null;
  } finally {
    state.helperController = null;
    state.helperBusy = false;
    updateHelperControls();
  }
}

function registerHelperResult(file, slot = 'main') {
  if (!file || file.cancelled) {
    $('helperProgress').textContent = '已取消文件选择。';
    return;
  }
  if (!file.id || !file.name || !file.type) throw new Error('本机分析助手未返回有效的文件登记信息。');
  if (slot === 'compare') {
    state.helperCompareFile = file;
    renderHelperFileSummary(file, 'helperCompareSummary');
    $('helperProgress').textContent = `已登记对比文件：${file.name}`;
  } else if (slot === 'fasta') {
    if (file.type !== 'fasta') throw new Error('请选择 FASTA 格式文件（.fasta、.fa 或 .faa）。');
    state.helperFastaFile = file;
    renderHelperFileSummary(file, 'helperFastaSummary');
    $('helperProgress').textContent = `已登记 FASTA：${file.name}`;
  } else {
    if (state.dataSource === 'helper') clearLoadedData('本机输入已更改，请重新导入。');
    state.helperFile = file;
    renderHelperFileSummary(file);
    $('helperProgress').textContent = `已登记：${file.name}（${file.type}）`;
  }
  setAlert('helperAlert', '');
  updateHelperControls();
}

async function refreshOrRegisterHelperFile(slot = 'main', usePicker = false) {
  if (!state.helperClient.available) { await refreshHelperStatus(); if (!state.helperClient.available) return; }
  const pathId = slot === 'compare' ? 'helperComparePath' : slot === 'fasta' ? 'helperFastaPath' : 'helperPath';
  const path = $(pathId).value.trim();
  if (!usePicker && !path) { setAlert('helperAlert', '请输入本机文件路径，或使用本机文件选择器。'); return; }
  const registered = await runHelperTask(usePicker ? '正在打开本机文件选择器…' : '正在登记并检查本机文件…', (progress, signal) => (
    usePicker ? state.helperClient.pickFile() : state.helperClient.registerPath(path, signal)
  ));
  if (!registered) return;
  try { registerHelperResult(registered, slot); }
  catch (error) { setAlert('helperAlert', error?.message || String(error)); }
}

async function inspectRegisteredDiaReport() {
  if (!helperReportType(state.helperFile)) return;
  const result=await runHelperTask('正在读取原报告的逐 Run 指标…',(progress,signal)=>
    state.helperClient.runJobRequest({action:'dia_qc',fileId:state.helperFile.id},progress,signal));
  if (!result) return;
  try {
    const key=addSourceQc('proteomics',summarizeDiaReportRows(result.rows,result.name,result.sourceRows));
    updateSourceQc('proteomics',key);
    $('helperProgress').textContent='已汇总到蛋白组的采集与原报告质控。';
    $('proteomics-source-qc').scrollIntoView({behavior:'smooth',block:'start'});
  } catch (error) { setAlert('helperAlert',error?.message||String(error)); }
}

async function importHelperReport() {
  if (!state.helperFile || !helperReportType(state.helperFile)) { setAlert('helperAlert', '请先登记类型为 report 的 DIA-NN 主报告。'); return; }
  let options;
  try { options = helperImportOptions(); }
  catch (error) { setAlert('helperAlert', error?.message || String(error)); return; }
  clearLoadedData('正在通过本机分析助手导入报告…');
  const dataset = await runHelperTask('正在本机读取报告并应用筛选…', (progress, signal) => (
    state.helperClient.importFile(state.helperFile.id, options, progress, signal)
  ));
  if (!dataset) return;
  try {
    if (!Array.isArray(dataset.sampleIds) || !Array.isArray(dataset.featureIds) || !Array.isArray(dataset.values)) {
      throw new Error('本机分析助手未返回有效的数据矩阵。');
    }
    state.dataset = dataset;
    state.file = { name: state.helperFile.name, size: state.helperFile.bytes, helper: true };
    state.dataSource = 'helper';
    state.results = null;
    $('dataScale').value = dataset.scale || 'linear';
    $('upstreamConfirmed').checked = false;
    renderDatasetSummary(dataset, `本机报告：${state.helperFile.name}`);
    initializeDesign(dataset);
    setStatus('本机报告已就绪', 'ready');
    $('helperProgress').textContent = '报告导入完成；请检查样本、筛选记录与分组。';
    setAlert('dataAlert', '');
  } catch (error) {
    clearLoadedData();
    setAlert('helperAlert', error?.message || String(error));
    setStatus('导入失败', 'warning');
  }
}

function renderHelperRows(containerId, result, defaultNote = '') {
  const root = $(containerId);
  root.replaceChildren();
  const rows = Array.isArray(result?.rows) ? result.rows : [];
  const summary = document.createElement('p');
  const items = Object.entries(result && typeof result === 'object' ? result : {}).filter(([key]) => key !== 'rows').slice(0, 14);
  summary.textContent = items.map(([key, value]) => `${key}: ${plainText(value).replace(/\s+/g, ' ').slice(0, 240)}`).join(' · ') || defaultNote;
  root.append(summary);
  const note = result?.note || result?.scope || defaultNote;
  if (note) {
    const p = document.createElement('p'); p.className = 'audit-note'; p.textContent = String(note); root.append(p);
  }
  if (rows.length) {
    const displayed = rows.slice(0, 50);
    const columns = Object.keys(displayed[0]).slice(0, 14);
    const wrap = document.createElement('div'); wrap.className = 'table-wrap helper-table-wrap';
    const table = document.createElement('table');
    const head = document.createElement('thead'); const headerRow = document.createElement('tr');
    for (const key of columns) { const th = document.createElement('th'); th.textContent = key; headerRow.append(th); }
    head.append(headerRow); table.append(head);
    const body = document.createElement('tbody');
    for (const row of displayed) {
      const tr = document.createElement('tr');
      for (const key of columns) { const td = document.createElement('td'); td.textContent = plainText(row[key]); tr.append(td); }
      body.append(tr);
    }
    table.append(body); wrap.append(table); root.append(wrap);
    if (rows.length > displayed.length || result?.truncated) {
      const p = document.createElement('p'); p.className = 'audit-note';
      p.textContent = `本机查询返回 ${rows.length.toLocaleString()} 行；页面仅显示前 ${displayed.length} 行。${result?.truncated ? '查询结果最多返回 2,000 行。' : ''}`;
      root.append(p);
    }
  }
  show(containerId, true);
}

async function queryHelperTarget() {
  const target = $('helperTarget').value.trim();
  if (!state.helperFile || !helperReportType(state.helperFile)) { setAlert('helperAlert', '请先登记类型为 report 的本机文件。'); return; }
  if (!target) { setAlert('helperAlert', '请输入蛋白组或基因 ID，再运行目标查询。'); return; }
  let filters;
  try { filters = buildFilters({ localHelper: true }); }
  catch (error) { setAlert('helperAlert', error?.message || String(error)); return; }
  const result = await runHelperTask('正在检查报告目标…', (progress, signal) => (
    state.helperClient.queryTarget(state.helperFile.id, target, { filters, limit: 50 }, progress, signal)
  ));
  if (result) renderHelperRows('helperTargetResult', result, '没有匹配行。');
}

function svgElement(tag, attributes = {}) {
  const element = document.createElementNS('http://www.w3.org/2000/svg', tag);
  for (const [key, value] of Object.entries(attributes)) element.setAttribute(key, String(value));
  return element;
}

function renderHelperXic(result) {
  const root = $('helperXicResult'); root.replaceChildren();
  const traces = Array.isArray(result?.traces) ? result.traces : [];
  const usable = traces.map((trace) => ({ ...trace, points: (trace.points || []).filter((point) => Array.isArray(point) && Number.isFinite(Number(point[0])) && Number.isFinite(Number(point[1]))) })).filter((trace) => trace.points.length);
  if (!usable.length) {
    const p = document.createElement('p'); p.textContent = '没有返回可绘制的 XIC 轨迹。'; root.append(p); show('helperXicResult', true); return;
  }
  const plotted = usable.slice(0, 20);
  const allPoints = plotted.flatMap((trace) => trace.points.slice(0, 3000).map((point) => [Number(point[0]), Number(point[1])]));
  let minX = Math.min(...allPoints.map((p) => p[0])); let maxX = Math.max(...allPoints.map((p) => p[0]));
  let minY = Math.min(...allPoints.map((p) => p[1])); let maxY = Math.max(...allPoints.map((p) => p[1]));
  if (minX === maxX) maxX = minX + 1; if (minY === maxY) maxY = minY + 1;
  const svg = svgElement('svg', { viewBox: '0 0 860 360', role: 'img', 'aria-label': '本机 XIC 轨迹' });
  svg.append(svgElement('line', { x1: 62, y1: 300, x2: 830, y2: 300, stroke: '#718785', 'stroke-width': 1 }));
  svg.append(svgElement('line', { x1: 62, y1: 36, x2: 62, y2: 300, stroke: '#718785', 'stroke-width': 1 }));
  const xMap = (x) => 62 + ((x - minX) / (maxX - minX)) * 768;
  const yMap = (y) => 300 - ((y - minY) / (maxY - minY)) * 264;
  const colors = ['#087e78', '#c95744', '#4779a8', '#91631c', '#7856a6', '#30916c', '#b4497a', '#566c7f'];
  plotted.forEach((trace, index) => {
    const points = trace.points.slice(0, 3000);
    const d = points.map((point, i) => `${i ? 'L' : 'M'}${xMap(Number(point[0])).toFixed(2)},${yMap(Number(point[1])).toFixed(2)}`).join(' ');
    svg.append(svgElement('path', { d, fill: 'none', stroke: colors[index % colors.length], 'stroke-width': 1.6, 'vector-effect': 'non-scaling-stroke' }));
  });
  const label = (text, x, y, anchor = 'middle') => {
    const node = svgElement('text', { x, y, 'text-anchor': anchor, fill: '#486867', 'font-size': 12 }); node.textContent = text; svg.append(node);
  };
  label(String(minX), 62, 320, 'start'); label(String(maxX), 830, 320, 'end');
  label(String(maxY), 54, 42, 'end'); label(String(minY), 54, 300, 'end');
  label('RT（原始单位）', 446, 345); label('强度', 18, 24, 'start');
  const legend = document.createElement('p'); legend.className = 'helper-xic-legend';
  legend.textContent = `轨迹：${plotted.map((trace) => trace.feature || '未命名').join(' · ')}${usable.length > plotted.length ? ` · 另有 ${usable.length - plotted.length} 条未绘制` : ''}`;
  const summary = document.createElement('p');
  summary.textContent = `${result.precursor || ''} · ${usable.length} 条轨迹 · RT 单位不作推断。`;
  root.append(summary, svg, legend); show('helperXicResult', true);
}

async function queryHelperXic() {
  const precursor = $('helperPrecursor').value.trim();
  if (!state.helperFile || !helperXicType(state.helperFile)) { setAlert('helperAlert', '请先登记类型为 xic 的本机文件。'); return; }
  if (!precursor) { setAlert('helperAlert', '请输入精确 precursor ID。'); return; }
  const result = await runHelperTask('正在提取 XIC…', (progress, signal) => (
    state.helperClient.extractXic(state.helperFile.id, precursor, 1500, progress, signal)
  ));
  if (result) renderHelperXic(result);
}

async function compareHelperReports() {
  if (!helperReportType(state.helperFile) || !helperReportType(state.helperCompareFile)) {
    setAlert('helperAlert', '覆盖比较需要先登记两份类型为 report 的 DIA-NN 主报告。'); return;
  }
  const result = await runHelperTask('正在比较两份报告的 Run 覆盖…', (progress, signal) => (
    state.helperClient.runJobRequest({ action: 'compare', fileId: state.helperFile.id, otherFileId: state.helperCompareFile.id }, progress, signal)
  ));
  if (result) renderHelperRows('helperCompareResult', result, '没有可比较的 Run。');
}

function renderSequenceEvidence(result) {
  const root = $('helperSequenceResult');
  root.replaceChildren();
  if (!result || typeof result !== 'object') {
    const message = document.createElement('p'); message.textContent = '本机分析助手未返回序列核对结果。'; root.append(message); show('helperSequenceResult', true); return;
  }
  const title = document.createElement('strong');
  title.textContent = `${String(result.proteinId || '目标蛋白')} · ${Number(result.length || 0).toLocaleString()} aa`;
  const summary = document.createElement('p');
  const coverage = Number(result.coverage);
  summary.textContent = `覆盖 ${Number(result.coveredResidues || 0).toLocaleString()} 个残基${Number.isFinite(coverage) ? `（${formatNumber(coverage * 100, 1)}%）` : ''} · ${Number(result.matchingProteinRecords || 1).toLocaleString()} 条匹配记录`;
  root.append(title, summary);
  if (result.ambiguous) {
    const note = document.createElement('p'); note.className = 'audit-note';
    note.textContent = typeof result.ambiguous === 'string' ? result.ambiguous : '匹配到多条记录；请核对返回的蛋白 ID 与序列。'; root.append(note);
  }
  if (typeof result.sequence === 'string' && result.sequence) {
    const sequence = document.createElement('pre'); sequence.className = 'helper-sequence'; sequence.textContent = result.sequence; root.append(sequence);
  }
  if (Array.isArray(result.peptides) && result.peptides.length) {
    const rows = result.peptides.map((item) => ({
      peptide: String(item?.peptide ?? ''),
      starts: Array.isArray(item?.starts) ? item.starts.map((value) => Number(value)).filter(Number.isFinite) : [],
    }));
    const wrapper = document.createElement('div'); wrapper.className = 'table-wrap';
    const table = document.createElement('table');
    const head = document.createElement('thead'); const headerRow = document.createElement('tr');
    for (const label of ['肽段', '序列起始位置']) { const th = document.createElement('th'); th.textContent = label; headerRow.append(th); }
    head.append(headerRow); table.append(head);
    const body = document.createElement('tbody');
    for (const item of rows) {
      const row = document.createElement('tr');
      const peptideCell = document.createElement('td'); peptideCell.textContent = item.peptide;
      const startsCell = document.createElement('td'); startsCell.textContent = item.starts.length ? item.starts.join(', ') : '未匹配';
      row.append(peptideCell, startsCell); body.append(row);
    }
    table.append(body); wrapper.append(table); root.append(wrapper);
  }
  show('helperSequenceResult', true);
}

async function queryHelperSequence() {
  const proteinId = $('helperProteinId').value.trim();
  if (!state.helperFastaFile || state.helperFastaFile.type !== 'fasta') { setAlert('helperAlert', '请先登记 FASTA 文件。'); return; }
  if (!proteinId) { setAlert('helperAlert', '请输入精确蛋白 ID。'); return; }
  const peptides = $('helperPeptides').value.split(/[\r\n,;]+/).map((value) => value.trim()).filter(Boolean);
  const result = await runHelperTask('正在核对 FASTA 序列…', (progress, signal) => (
    state.helperClient.runJobRequest({ action: 'sequence', fileId: state.helperFastaFile.id, proteinId, peptides }, progress, signal)
  ));
  if (result) renderSequenceEvidence(result);
}

async function cancelHelperTask() {
  state.helperController?.abort();
}

async function loadSelectedFile() {
  const file = $('dataFile').files?.[0];
  if (!file) { setAlert('dataAlert', '请选择 CSV、TSV、TXT 或 Parquet 文件。'); return; }
  if (hasHelperOnlyImportSettings()) { setAlert('dataAlert', '当前已设置本机报告专用列、过滤或重复行规则；请登记本机 DIA-NN 报告后再导入，避免设置被忽略。'); return; }
  let filters;
  try { filters = buildFilters(); }
  catch (error) { setAlert('dataAlert', error?.message || String(error)); return; }
  setAlert('dataAlert', '');
  clearLoadedData('正在导入所选文件…');
  state.loading=true;
  $('loadButton').disabled = true;
  $('demoButton').disabled = true;
  for (const id of ['dataMode', 'dataScale', 'dataFile', 'expressionUnit', 'filterQValue', 'filterGlobalQValue', 'filterPgQValue', 'filterGlobalPgQValue', 'minimumPeptides', 'peptideScope', 'contaminantText']) $(id).disabled = true;
  $('loadProgress').textContent = '正在本机读取文件…';
  setStatus('正在导入');
  try {
    const dataset = await importFile(file, { mode: activeMode(), scale: activeScale(), filters }, onImportProgress);
    if (!dataset || !Array.isArray(dataset.sampleIds) || !Array.isArray(dataset.featureIds) || !Array.isArray(dataset.values)) {
      throw new Error('导入器未返回有效的 feature × sample 数据矩阵。');
    }
    if (activeMode() === 'expression') {
      dataset.metadata = { ...(dataset.metadata || {}), expressionUnit: $('expressionUnit').value };
    }
    state.dataset = dataset;
    state.file = file;
    state.dataSource = 'browser';
    state.results = null;
    $('upstreamConfirmed').checked = false;
    renderDatasetSummary(dataset, file.name);
    initializeDesign(dataset);
    setStatus('数据已就绪', 'ready');
    $('loadProgress').textContent = '导入完成；请检查尺度、样本设计与筛选规则。';
  } catch (error) {
    clearLoadedData();
    setAlert('dataAlert', error?.message || String(error));
    $('loadProgress').textContent = '导入未完成。';
    setStatus('导入失败', 'warning');
  } finally {
    state.loading=false;
    $('loadButton').disabled = false;
    $('demoButton').disabled = false;
    for (const id of ['dataMode', 'dataScale', 'dataFile', 'expressionUnit', 'filterQValue', 'filterGlobalQValue', 'filterPgQValue', 'filterGlobalPgQValue', 'minimumPeptides', 'peptideScope', 'contaminantText']) $(id).disabled = false;
  }
}

function demoGeneSets(featureIds, counts) {
  const names = counts ? ['Set A', 'Set B', 'Set C'] : ['Set A', 'Set B'];
  const members = counts
    ? names.map((_, i) => featureIds.slice(0,45).filter((__,j)=>j%3===i))
    : [featureIds.slice(0,40),featureIds.slice(40,80)];
  return [...names,'Set D','Set E'].map((name,i)=>
    [name,name,...(members[i]??(i===names.length?featureIds.slice(80,100):featureIds.filter((_,j)=>j%4===0)))].join('\t')).join('\n');
}

function loadDemo() {
  clearLoadedData('正在载入合成示例…');
  setAlert('dataAlert', '');
  try {
    if (typeof core.makeDemo !== 'function') throw new Error('合成示例数据暂不可用。');
    const countsDemo = activeMode() === 'counts';
    const dataset = countsDemo ? core.makeGroupedCountsDemo() : core.makeDemo(activeMode());
    if (!dataset || !Array.isArray(dataset.sampleIds) || !Array.isArray(dataset.featureIds) || !Array.isArray(dataset.values)) {
      throw new Error('合成示例未返回有效的数据矩阵。');
    }
    state.dataset = dataset;
    state.file = null;
    state.dataSource = 'demo';
    state.results = null;
    $('upstreamConfirmed').checked = false;
    if (dataset.scale) $('dataScale').value = dataset.scale;
    if (!countsDemo) {
      dataset.sampleIds = dataset.sampleIds.map((_,i)=>'G'+(i<3?1:2)+'_'+(i%3+1));
      dataset.metadata.design.forEach((row,i)=>{
        row.run = row.sample = dataset.sampleIds[i];
        row.group = 'Group '+(i<3?1:2);
      });
    }
    renderDatasetSummary(dataset, '合成示例');
    initializeDesign(dataset);
    if (countsDemo) {
      $('comparisonPlan').value = 'reference';
      $('controlGroup').value = 'Group 2';
      updateRunButton();
    }
    if (dataset.mode !== 'expression') {
      state.demoGmt = demoGeneSets(dataset.featureIds, countsDemo);
      $('gmtText').value = state.demoGmt;
      $('enrichAfterRun').checked = true;
      $('enrichmentScope').value = 'all';
      $('enrichmentMethod').value = 'ora';
      updateEnrichmentControls();
    }
    setStatus('示例已就绪', 'ready');
    $('loadProgress').textContent = '示例由程序生成，仅用于检查工作流，不代表真实实验结果。';
  } catch (error) {
    setAlert('dataAlert', error?.message || String(error));
  }
}

function currentRunOptions() {
  const mode = activeMode();
  const exploration = mode === 'expression';
  const alpha = Number($('analysisAlpha').value);
  const lfcThreshold = Number($('analysisLfc').value);
  const minimumObservedRaw = $('minimumObserved').value.trim();
  const minimumObserved = Number(minimumObservedRaw);
  const seedRaw = $('seed').value.trim();
  const seed = Number(seedRaw);
  if (!exploration && (!Number.isFinite(alpha) || alpha <= 0 || alpha > 1)) throw new Error('FDR 分析阈值须大于 0 且不超过 1。');
  if (!exploration && (!Number.isFinite(lfcThreshold) || lfcThreshold < 0)) throw new Error('|log2FC| 分析阈值须为大于或等于 0 的数。');
  if (!Number.isInteger(minimumObserved) || minimumObserved < 1) throw new Error('最低观测样本数须为正整数。');
  if (!seedRaw || !Number.isSafeInteger(seed) || seed < 0 || seed > 2147483647) throw new Error('随机种子须为 0 至 2147483647 的整数。');
  const normalization = mode === 'proteomics' ? $('normalization').value : 'none';
  const imputation = mode === 'proteomics' ? $('imputation').value : 'none';
  return {
    mode,
    scale: activeScale(),
    fitScope: exploration ? 'pairwise' : selectedFitScope(),
    caseGroup: $('caseGroup').value,
    controlGroup: $('controlGroup').value,
    alpha: exploration ? .05 : alpha,
    lfcThreshold: exploration ? 0 : lfcThreshold,
    technicalAggregation: $('technicalAggregation').value,
    minimumObserved,
    statisticalMethod: mode === 'proteomics' ? $('statisticalMethod').value : 'limma',
    pAdjust: exploration ? 'BH' : $('pAdjust').value,
    normalization,
    medianNormalize: normalization === 'median',
    imputation,
    imputationScope: $('imputationScope').value,
    seed,
    upstreamNormalizationConfirmed: $('upstreamConfirmed').checked,
    filters: buildFilters({ localHelper: state.dataSource === 'helper' }),
    signal: state.controller?.signal,
  };
}

function runProgress(value) {
  const progress = normalizeProgress(value);
  $('runProgress').textContent = progress.message;
  show('progressTrack', true);
  $('progressBar').style.width = progress.progress == null ? '18%' : `${progress.progress}%`;
}

async function run() {
  if (!state.dataset) return;
  syncDesignFromDom();
  const validation = designValidationMessage(state.dataset, state.design);
  if (validation) { setAlert('runAlert', validation); return; }
  let options;
  let comparisons;
  try {
    options = currentRunOptions();
    comparisons = options.mode === 'expression' ? [options] : buildComparisons(state.design, options, $('comparisonPlan').value);
    if (comparisons.length > 1 && state.dataset.sampleIds.length * state.dataset.featureIds.length * comparisons.length > 3000000) {
      throw new Error('此矩阵的多比较结果超出内存预算。请缩小输入或逐项比较。');
    }
  }
  catch (error) { setAlert('runAlert', error?.message || String(error)); return; }
  setAlert('runAlert', '');
  setAlert('resultAlert', '');
  state.results = null;
  state.comparisons = [];
  const dataset = state.dataset;
  const design = state.design;
  state.controller = new AbortController();
  options.signal = state.controller.signal;
  state.analysisOptions = { ...options, signal: undefined };
  state.running = true;
  $('comparisonPlan').disabled = true;
  show('results-stage', false);
  show('cancelButton', true);
  $('runButton').disabled = true;
  $('cancelButton').disabled = false;
  $('progressBar').style.width = '5%';
  show('progressTrack', true);
  runProgress('准备运行分析…');
  try {
    const entries = [];
    for (const [i, comparison] of comparisons.entries()) {
      const label = options.mode === 'expression' ? '表达探索' : comparison.caseGroup + ' − ' + comparison.controlGroup;
      const result = await runAnalysis(dataset, design, { ...comparison, signal: options.signal }, (value) => {
        if (comparisons.length === 1) { runProgress(value); return; }
        const detail = normalizeProgress(value);
        const fraction = (i + (detail.progress ?? 10) / 100) / comparisons.length;
        runProgress({ progress: fraction, message: (i + 1) + '/' + comparisons.length + ' · ' + label + ' · ' + detail.message });
      });
      if (options.signal.aborted) throw new DOMException('分析已取消。', 'AbortError');
      if (!result || !Array.isArray(result.differential)) throw new Error('分析未返回差异结果表。');
      entries.push({label,result});
    }
    state.comparisons = entries;
    $('resultComparison').replaceChildren(...entries.map((entry,i)=>new Option(entry.label,String(i))));
    selectResultComparison();
    if (options.mode !== 'expression') {
      $('viewMetric').value = 'FDR';
      $('viewThreshold').value = String(Math.max(.0001,options.alpha));
      $('viewThresholdLabel').textContent = '≤ ' + options.alpha;
    }
    $('progressBar').style.width = '100%';
    $('runProgress').textContent = activeMode() === 'expression'
      ? '分析完成。请检查样本 QC、表达模式图和方法记录。'
      : '分析完成。请检查 QC、差异结果和方法记录。';
    show('results-stage', true);
    $('enrichButton').disabled = activeMode() === 'expression';
    renderResults();
    $('results-stage').scrollIntoView({ behavior: 'smooth', block: 'start' });
  } catch (error) {
    if (state.controller.signal.aborted || error?.name === 'AbortError') {
      $('runProgress').textContent = '分析已取消；可以修改设计后重新运行。';
      setAlert('runAlert', '分析已取消。');
    } else {
      $('runProgress').textContent = '分析未完成。';
      setAlert('runAlert', error?.message || String(error));
    }
  } finally {
    state.running = false;
    $('comparisonPlan').disabled = false;
    state.controller = null;
    show('cancelButton', false);
    show('progressTrack', false);
    updateRunButton();
    updateEnrichmentControls();
  }
  if (state.results && activeMode() !== 'expression' && $('enrichAfterRun').checked) await enrich();
}

function cancelRun() { state.controller?.abort(); }

function resultSamples() {
  return Array.isArray(state.results?.sampleIds) ? state.results.sampleIds : (state.dataset?.sampleIds || []);
}

function metricArray(value, samples) {
  if (Array.isArray(value)) return value;
  if (value && typeof value === 'object') return samples.map((sample) => value[sample]);
  return [];
}

function designGroupBySample() {
  const groups = new Map();
  for (const item of state.design) {
    if (!item.exclude) {
      groups.set(String(item.run), item.group);
      groups.set(String(item.sample), item.group);
    }
  }
  return groups;
}

function renderQcTable() {
  const samples = resultSamples();
  const qc = state.results.qc || {};
  const counts = metricArray(qc.counts, samples);
  const missing = metricArray(qc.missing, samples);
  const medians = metricArray(qc.medians, samples);
  const technicalCV = Array.isArray(state.results.technicalCV) ? state.results.technicalCV : [];
  const cvMedians = samples.map((_, sampleIndex) => {
    const values = technicalCV.map((row) => row?.[sampleIndex]).filter((value) => value != null && Number.isFinite(Number(value))).map(Number).sort((a, b) => a - b);
    if (!values.length) return null;
    const middle = Math.floor(values.length / 2);
    return values.length % 2 ? values[middle] : (values[middle - 1] + values[middle]) / 2;
  });
  const groups = designGroupBySample();
  const body = $('qcRows'); body.replaceChildren();
  samples.forEach((sample, i) => {
    const row = document.createElement('tr');
    const values = [sample, groups.get(String(sample)) || '—', formatNumber(counts[i], 0), (Number.isFinite(missing[i]) ? formatNumber(missing[i] * 100, 1) + '%' : '—'), formatNumber(medians[i], 4), Number.isFinite(cvMedians[i]) ? `${formatNumber(cvMedians[i] * 100, 1)}%` : '—'];
    for (const value of values) { const cell = document.createElement('td'); cell.textContent = value; row.append(cell); }
    body.append(row);
  });
}

function analysisAuditText(audit = {}, exploration = false, options = {}) {
  const lines = [];
  const resultMode = options.mode || audit.mode;
  const technicalAggregation = resultMode === 'counts' ? (audit.technicalAggregation || options.technicalAggregation) : (options.technicalAggregation || audit.technicalAggregation);
  if (technicalAggregation) {
    const aggregation = technicalAggregation === 'sum raw counts'
      ? '原始 counts 求和'
      : technicalAggregation === 'mean' || technicalAggregation === 'arithmetic mean on linear scale before log2'
        ? '在线性尺度取算术均值'
        : technicalAggregation === 'median' || technicalAggregation === 'median on linear scale before log2'
          ? '在线性尺度取中位数'
          : String(technicalAggregation);
    lines.push(`技术重复合并：${aggregation}`);
  }
  const normalization = options.normalization ?? audit.normalization ?? (typeof options.medianNormalize === 'boolean' ? (options.medianNormalize ? 'median' : 'none') : null);
  if (normalization != null) {
    const labels = { none: '未额外归一化', median: '中位数归一化', quantile: '分位数归一化' };
    lines.push(`额外归一化：${labels[normalization] || normalization}`);
  } else if (typeof audit.extraNormalization === 'boolean') {
    lines.push(`额外中位数归一化：${audit.extraNormalization ? '已应用' : '未应用'}`);
  }
  const imputation = options.imputation ?? audit.imputation;
  if (imputation) {
    lines.push(`缺失值处理：${imputation === 'none' ? '不插补' : imputation}`);
    const scopes = { visualization: '仅用于可视化', model: '用于统计模型', both: '用于可视化与统计模型' };
    const imputationScope = options.imputationScope ?? audit.imputationScope;
    if (imputation !== 'none' && imputationScope) lines.push(`插补用途：${scopes[imputationScope] || imputationScope}`);
  }
  const statisticalMethod = resultMode === 'counts' ? 'edgeR' : (options.statisticalMethod ?? audit.statisticalMethod);
  const methodLabels = { limma: 'limma', welch: 'Welch t 检验', edgeR: 'edgeR（RNA counts）' };
  if (!exploration && statisticalMethod) lines.push(`统计方法：${methodLabels[statisticalMethod] || statisticalMethod}`);
  if (Number.isFinite(Number(audit.pcaFeatureCount))) lines.push(`PCA 使用特征数：${Number(audit.pcaFeatureCount).toLocaleString()}`);
  if (!exploration && Number.isFinite(Number(audit.testedFeatures))) lines.push(`进入差异检验的特征数：${Number(audit.testedFeatures).toLocaleString()}`);
  if (!exploration) {
    const pAdjustLabels = { BH: 'Benjamini–Hochberg（BH）', BY: 'Benjamini–Yekutieli（BY）' };
    const pAdjust = options.pAdjust ?? audit.pAdjust;
    const family = String(audit.testFamily || '');
    const adjustment = pAdjust
      ? (pAdjustLabels[pAdjust] || pAdjust)
      : /^BY\b/.test(family)
        ? pAdjustLabels.BY
        : /^(BH|Benjamini.Hochberg)\b/.test(family)
          ? pAdjustLabels.BH
          : audit.testFamily;
    if (adjustment) lines.push(`多重检验校正：${adjustment}`);
  }
  if (!exploration && audit.effectDirection) lines.push(`效应方向：${audit.effectDirection}`);
  if (audit.technicalCVDefinition) lines.push(`技术重复 CV 汇总：每个样本对至少有两个有效技术重复的特征计算 CV 后取中位数。${audit.technicalCVDefinition}`);
  return lines.length ? lines.join('\n') : plainText(audit);
}

function methodSummary() {
  const results = state.results || {};
  const parts = [];
  const inputAudit = state.dataset?.audit;
  if (inputAudit) {
    const sourceRows = inputAudit.sourceRows;
    const retainedRows = inputAudit.retainedRows;
    const rowLabel = sourceRows == null ? '' : `来源行 ${Number(sourceRows).toLocaleString()}`;
    const retainedLabel = retainedRows == null ? '' : `保留行 ${Number(retainedRows).toLocaleString()}`;
    const filterLabel = typeof inputAudit.precursorFiltersApplied === 'boolean' ? `上游前体过滤${inputAudit.precursorFiltersApplied ? '已应用' : '未应用'}` : '';
    const summary = [rowLabel, retainedLabel, filterLabel].filter(Boolean).join('；');
    if (summary) parts.push(`输入行记录\n${summary}`);
    if (Array.isArray(inputAudit.stages)) {
      for (const stage of inputAudit.stages) parts.push(`导入步骤：${auditStepLabel(stage.step)}；输入 ${stage.input_rows ?? '—'} 行，排除 ${stage.removed_rows ?? '—'} 行，保留 ${stage.output_rows ?? '—'} 行`);
    }
    if (Array.isArray(inputAudit.runCounts)) {
      for (const run of inputAudit.runCounts) parts.push(`Run 记录：${run.run ?? '—'}；输入 ${run.input_rows ?? '—'} 行，筛选后 ${run.output_rows ?? '—'} 行，保留 ${run.groups ?? '—'} 个蛋白组`);
    }
    if (inputAudit.notes) parts.push(`导入说明\n${plainText(inputAudit.notes)}`);
  }
  if (results.method) parts.push(`方法\n${plainText(results.method)}`);
  if (results.versions) parts.push(`软件版本\n${plainText(results.versions)}`);
  const options = results.options || state.analysisOptions;
  if (results.audit) parts.push(`分析记录\n${analysisAuditText(results.audit, activeMode() === 'expression', options || {})}`);
  if (results.enrichmentAudit) parts.push(`富集审计\n${plainText(results.enrichmentAudit)}`);
  if (!parts.length) parts.push('分析结果未提供方法或版本说明。');
  if (options) {
    if (options.mode !== 'expression') parts.push(`比较：${options.caseGroup} vs ${options.controlGroup} · FDR ${options.alpha} · |log2FC| ${options.lfcThreshold}`);
    const modeLabel = options.mode === 'proteomics' ? 'LFQ 蛋白组' : options.mode === 'counts' ? 'RNA counts' : 'TPM/FPKM 表达探索';
    parts.push(`输入模式与尺度：${modeLabel} · ${options.scale}\n输入筛选：${plainText(options.filters)}`);
  }
  if (state.dataset?.mode === 'expression' && state.dataset?.metadata?.expressionUnit) parts.push(`输入表达量单位：${state.dataset.metadata.expressionUnit}`);
  return parts.join('\n\n');
}

function updateAtlasLink() {
  const link = $('atlasLink');
  const species = $('atlasSpecies').value;
  const exactId = String(state.selectedFeature ?? '').trim();
  const resultFeatures = Array.isArray(state.results?.featureIds) ? state.results.featureIds : [];
  const knownFeatures = resultFeatures.length ? resultFeatures.map(String) : differentialRecords().map(featureId);
  const exactFeatureSelected = Boolean(exactId && knownFeatures.includes(exactId));
  const ready = Boolean(species && exactFeatureSelected);
  link.removeAttribute('href');
  link.setAttribute('aria-disabled', String(!ready));
  link.tabIndex = ready ? 0 : -1;
  $('atlasPreviewLabel').textContent = '公开参考快照';
  if (!ready) {
    $('atlasLinkNote').textContent = !species
      ? '请选择注释物种，并从当前结果中选择完整目标 ID。ID 按原样传递，分号连接的 ID 不会拆分。'
      : '请从当前结果中选择完整目标 ID。ID 按原样传递，分号连接的 ID 不会拆分。';
    return;
  }
  const target = species === 'worm' ? 'mouse' : 'worm';
  const base = 'https://heshuaihan.github.io/ExperiTome/atlas/';
  link.href = `${base}#species=${encodeURIComponent(species)}&target=${target}&query=${encodeURIComponent(exactId)}`;
  $('atlasLinkNote').textContent = '打开公开 ExperiAtlas 注释页，并传入所选物种和完整目标 ID；分号连接的 ID 会作为单个目标传递。';
}

function currentView() {
  return {metric:$('viewMetric').value, threshold:Number($('viewThreshold').value), lfcThreshold:Number(state.analysisOptions?.lfcThreshold)||0,
    target:state.selectedFeature, maxFeatures:Number($('heatmapRows').value), featureFilter:$('heatmapFeatures').value,
    scope:$('heatmapScope').value, cluster:$('heatmapCluster').checked, labels:$('volcanoLabels').checked};
}

function comparisonTitle(result) {
  return result.options?.caseGroup && result.options?.controlGroup ?
    result.options.caseGroup + ' − ' + result.options.controlGroup : '';
}

function heatmapOptions(result, view) {
  const omnibus = view.featureFilter === 'omnibus' && result.omnibus;
  const title = omnibus ? 'Overall group test · expression patterns' : result.mode==='expression'
    ? 'Gene expression patterns' : (comparisonTitle(result) || 'Differential features') + ' · expression heatmap';
  return {...view,mode:omnibus?'omnibus':result.mode,title};
}

function selectedPca(qc) {
  return $('pcaFeatures').value==='variable' && qc.pcaTopVariable ? qc.pcaTopVariable : qc.pca;
}

function renderCharts() {
  if (!state.results) return;
  const exploration = activeMode() === 'expression';
  show('volcanoPanel', !exploration);
  show('maPanel', !exploration);
  show('viewMetricWrap', !exploration);
  show('viewThresholdWrap', !exploration);
  show('onlyAboveThresholdWrap', !exploration);
  show('diffLogFCHead', !exploration);
  show('diffPValueHead', !exploration);
  show('diffFdrHead', !exploration);
  show('diffCaseNHead', !exploration);
  show('diffControlNHead', !exploration);
  const featureLabel = activeMode() === 'proteomics' ? '蛋白组 ID' : '基因 ID';
  $('diffFeatureHead').textContent = featureLabel;
  $('targetFeatureLabel').textContent = `查找${activeMode() === 'proteomics' ? '蛋白组' : '基因'}`;
  $('tableSearchLabel').textContent = '搜索结果表';
  $('tableSearch').placeholder = `按${activeMode() === 'proteomics' ? '蛋白组' : '基因'} ID 搜索`;
  $('onlyAboveThresholdLabel').textContent = `结果表仅显示达到查看阈值的${activeMode() === 'proteomics' ? '蛋白组' : '基因'}`;
  $('diffStatusHead').textContent = exploration ? '分析说明' : '状态';
  $('diffKicker').textContent = exploration ? '表达探索' : '差异分析';
  $('diff-heading').textContent = exploration ? '表达模式与目标基因' : `比较与目标${activeMode() === 'proteomics' ? '蛋白组' : '基因'}`;
  $('results-heading').textContent = exploration ? '质量检查与表达探索' : '质量检查与差异结果';
  $('heatmapCaption').textContent = exploration ? 'TPM/FPKM 基因表达模式热图 · 最多 40 个' : activeMode() === 'proteomics' ? '差异蛋白组热图 · 最多 40 个' : '差异基因热图 · 最多 40 个';
  $('heatmapCaption').textContent = $('heatmapCaption').textContent.replace('40', $('heatmapRows').value);
  $('heatmapHelp').textContent = exploration
    ? '按行标准化后的 TPM/FPKM 表达模式图，仅用于颜色展示；不表示差异检验结果；灰色单元格表示缺失。'
    : '热图按 feature 行标准化后显示相对模式，仅用于颜色展示；灰色单元格表示缺失。';
  show('enrichmentResultsBlock', !exploration);
  show('heatmapFeatureField',!exploration);
  show('heatmapScopeField',!exploration && currentView().featureFilter!=='omnibus');
  show('volcanoLabelsField',!exploration);
  $('heatmapFeatures').querySelector('option[value=omnibus]').disabled = !state.results.omnibus;
  if (!state.results.omnibus && $('heatmapFeatures').value==='omnibus') $('heatmapFeatures').value='significant';
  $('enrichButton').disabled = exploration || !state.results?.differential?.length || state.enrichBusy;
  const samples = resultSamples();
  const qc = state.results.qc || {};
  const view = currentView();
  const selectFeature = (id) => {
    if (!id) return;
    state.selectedFeature = id;
    $('targetFeature').value = id;
    renderCharts();
    renderDifferentialTable();
  };
  show('pcaFeaturesField',Boolean(qc.pcaTopVariable));
  show('correlationMethodField',Boolean(qc.spearman));
  const method = $('correlationMethod').value==='spearman' && qc.spearman ? 'spearman' : 'pearson';
  drawCorrelation($('correlationChart'), samples, method==='spearman'?qc.spearman:qc.correlation, state.design,
    {cluster:$('correlationCluster').checked,zoom:$('correlationScale').value==='data',method});
  const pca=selectedPca(qc);
  const title=(activeMode()==='proteomics'?'Proteome':'Transcriptome')+' sample PCA' + (pca===qc.pcaTopVariable && pca!==qc.pca?' · top variable features':'');
  drawPca($('pcaChart'), pca, samples, state.design, {ellipses:$('pcaEllipses').checked,labels:$('pcaLabels').checked,title});
  const distributionLabel=activeMode()==='counts'?'TMM-normalized log₂ CPM'
    : activeMode()==='expression'?(state.dataset?.scale==='linear'?'log₂('+ $('expressionUnit').value+' + 1)':'log₂ '+$('expressionUnit').value)
      :'log₂ protein abundance';
  drawDistributions($('distributionChart'), samples, qc.distributions, state.design, {
    title:activeMode()==='proteomics'?'Protein abundance by sample':'Gene expression by sample',
    yLabel:distributionLabel,
  });
  if (!exploration) {
    drawVolcano($('volcanoChart'), state.results.differential, { ...view, title:comparisonTitle(state.results)+' · volcano plot',onSelect:selectFeature });
    drawMA($('maChart'), state.results, { ...view, onSelect: selectFeature });
  }
  drawHeatmap($('heatmapChart'), state.results, state.design, {...heatmapOptions(state.results,view),onSelect:selectFeature});
  drawMissingness($('missingnessChart'), samples, state.results, state.design);
  drawFeatureAbundance($('abundanceChart'), state.selectedFeature, state.results, samples, state.design);
  renderTargetSummary();
  updateAtlasLink();
}

function renderTargetSummary() {
  const id = state.selectedFeature.trim();
  const container = $('targetSummary');
  container.replaceChildren();
  if (!id || !state.results) { show('targetSummary', false); return; }
  const diff = (state.results.differential || []).find((row) => featureId(row) === id);
  const ids = Array.isArray(state.results.featureIds) ? state.results.featureIds : [];
  const matrixIndex = ids.findIndex((feature) => String(feature) === id);
  const matrixRow = matrixIndex >= 0 && Array.isArray(state.results.matrix?.[matrixIndex]) ? state.results.matrix[matrixIndex] : null;
  const title = document.createElement('h4');
  title.textContent = `目标${activeMode() === 'proteomics' ? '蛋白组' : '基因'} · ${id}`;
  container.append(title);
  const note = document.createElement('p');
  note.className = 'field-help';
  const exploration = activeMode() === 'expression';
  note.textContent = exploration
    ? 'TPM/FPKM 表达探索；不计算差异 P 值或 FDR。下表显示各样本的分析矩阵值。'
    : diff ? '差异统计与各样本矩阵值。矩阵值采用分析结果给出的尺度。' : matrixRow ? '该条目有矩阵值，但差异表中没有对应记录。' : '当前结果中未找到该条目。';
  container.append(note);
  if (diff && !exploration) {
    const chips = [
      `log2FC：${formatNumber(diff.logFC ?? diff.log2FC, 5)}`,
      `P value：${formatNumber(diff.PValue ?? diff.pValue ?? diff.pvalue, 5)}`,
      `FDR：${formatNumber(diff.FDR ?? diff.fdr ?? diff.adjPValue, 5)}`,
      `状态：${diff.status ?? '—'}`,
      `Case n：${formatNumber(diff.nCase, 0)}`,
      `Control n：${formatNumber(diff.nControl, 0)}`,
    ];
    for (const value of chips) { const chip = document.createElement('span'); chip.className = 'summary-chip'; chip.textContent = value; container.append(chip); }
  }
  if (matrixRow) {
    const samples = resultSamples();
    const groups = designGroupBySample();
    const wrap = document.createElement('div'); wrap.className = 'table-wrap';
    const table = document.createElement('table');
    const head = document.createElement('thead'); const headRow = document.createElement('tr');
    for (const label of ['样本', '组别', '分析矩阵值']) { const th = document.createElement('th'); th.textContent = label; headRow.append(th); }
    head.append(headRow); table.append(head);
    const body = document.createElement('tbody');
    samples.forEach((sample, index) => {
      const row = document.createElement('tr');
      for (const value of [sample, groups.get(String(sample)) || '—', formatNumber(matrixRow[index], 5)]) { const cell = document.createElement('td'); cell.textContent = String(value); row.append(cell); }
      body.append(row);
    });
    table.append(body); wrap.append(table); container.append(wrap);
  }
  show('targetSummary', true);
}

function featureId(row) { return String(row.id ?? row.featureId ?? ''); }
function significanceValue(row, metric) {
  const raw = metric === 'PValue' ? row.PValue ?? row.pValue ?? row.pvalue : row.FDR ?? row.fdr ?? row.adjPValue;
  if (raw == null || raw === '') return null;
  return Number.isFinite(Number(raw)) ? Number(raw) : null;
}
function renderDifferentialTable() {
  if (!state.results) return;
  const exploration = activeMode() === 'expression';
  document.querySelector('.result-table').classList.toggle('is-exploration', exploration);
  const rows = Array.isArray(state.results.differential) ? state.results.differential : [];
  const metric = $('viewMetric').value;
  const threshold = Number($('viewThreshold').value);
  const search = $('tableSearch').value.trim().toLowerCase();
  const onlyAbove = !exploration && $('onlyAboveThreshold').checked;
  const matches = rows.filter((row) => {
    const id = featureId(row);
    const matchesSearch = !search || id.toLowerCase().includes(search);
    const value = significanceValue(row, metric);
    const above = value != null && value <= threshold;
    return matchesSearch && (!onlyAbove || above);
  });
  const shown = matches.slice(0, 1000);
  const body = $('differentialRows'); body.replaceChildren();
  for (const item of shown) {
    const id = featureId(item);
    const row = document.createElement('tr');
    if (id === state.selectedFeature) row.classList.add('is-target');
    const idCell = document.createElement('td');
    const targetButton = document.createElement('button');
    targetButton.type = 'button'; targetButton.className = 'feature-button'; targetButton.textContent = id;
    targetButton.addEventListener('click', () => { state.selectedFeature = id; $('targetFeature').value = id; renderCharts(); renderDifferentialTable(); updateAtlasLink(); });
    idCell.append(targetButton); row.append(idCell);
    const values = [
      formatNumber(item.logFC ?? item.log2FC, 4),
      formatNumber(item.PValue ?? item.pValue ?? item.pvalue, 5),
      formatNumber(item.FDR ?? item.fdr ?? item.adjPValue, 5),
      exploration ? '仅表达探索；未运行差异检验' : item.status ?? '—',
      formatNumber(item.nCase, 0),
      formatNumber(item.nControl, 0),
    ];
    for (let index = 0; index < values.length; index += 1) {
      const cell = document.createElement('td'); cell.textContent = String(values[index]);
      if (exploration && [0, 1, 2, 4, 5].includes(index)) cell.classList.add('hidden');
      row.append(cell);
    }
    body.append(row);
  }
  const tableCap = matches.length > shown.length ? '；表格最多显示 1,000 行，缩小搜索可定位其余条目，下载文件包含完整结果' : '';
  const matchLabel = activeMode() === 'proteomics' ? '个蛋白组' : '个基因';
  $('tableCount').textContent = onlyAbove
    ? `显示 ${shown.length.toLocaleString()} / ${matches.length.toLocaleString()} ${matchLabel}（${metric} ≤ ${formatNumber(threshold, 4)}）${tableCap}`
    : `显示 ${shown.length.toLocaleString()} / ${matches.length.toLocaleString()} ${matchLabel}${tableCap}`;
  const ids = Array.isArray(state.results.featureIds) ? state.results.featureIds : rows.map(featureId);
  const datalist = $('featureOptions'); datalist.replaceChildren();
  for (const id of ids.slice(0, 3000)) { const option = document.createElement('option'); option.value = String(id); datalist.append(option); }
}

const directionNames = {up:'上调',down:'下调',pooled:'合并'};
function completedEnrichments(result) {
  return result?.enrichments ?? [];
}

function pathwayFigures(result) {
  return completedEnrichments(result).flatMap(({method,rows,audit})=>{
    const sections = method === 'ranked' ? [{label:'排序富集 · GSEA',title:'GSEA pathway enrichment',rows}]
      : (audit.directions??[]).map(({direction})=>({label:'ORA · '+directionNames[direction],title:'ORA · '+({up:'higher',down:'lower',pooled:'pooled'}[direction]??direction),rows:rows.filter(row=>row.direction===direction)}));
    return sections.map(({label,title,rows:shown})=>{
      const host=document.createElement('div');
      const contextTitle = [comparisonTitle(result),title].filter(Boolean).join(' · ');
      drawPathway(host,shown,{method,title:contextTitle,alpha:audit.alpha??result.options?.alpha??.05});
      return {label, node:host.querySelector('svg'), wide:true};
    });
  });
}

function enrichmentTable(method, rows) {
  if (method==='ranked') return reportTable(['集合','大小','NES','P value','FDR','Leading edge'],
    rows.map(r=>[r.name??r.id,r.size,r.NES,r.PValue,r.FDR,r.leadingEdge]));
  return reportTable(['方向','集合','命中数','Gene ratio','富集倍数','P value','FDR','命中成员'],
    rows.map(r=>[directionNames[r.direction]??r.direction,r.name??r.id,r.overlap,r.ratio,r.score,r.PValue,r.FDR,r.genes]));
}

function enrichmentSummary(method, audit, rows) {
  const hit = rs => rs.filter(r=>Number.isFinite(r.FDR)&&r.FDR<(audit.alpha??.05)).length;
  if (method==='ranked') return 'fgseaMultilevel · 排名 '+(audit.rankedFeatures??'—')+' 个基因 · 检验 '+rows.length+' 个集合 · '+hit(rows)+' 个达到 FDR 阈值';
  return (audit.directions??[]).map(item=>directionNames[item.direction]+' · 背景 '+item.backgroundSize+' · 候选 '+item.foregroundSize+
    ' · 检验 '+item.testedSets+' · 达到 FDR 阈值 '+hit(rows.filter(row=>row.direction===item.direction))+(item.testedSets>0?'':' · '+(item.status??''))).join(' / ');
}

function renderEnrichment() {
  const result=state.results;
  const entries=completedEnrichments(result);
  const container=$('enrichmentPanels');
  container.replaceChildren();
  $('enrichmentResultSummary').textContent = entries.length ? comparisonTitle(result) : '选择基因集后，可运行本比较或批量运行全部比较。';
  $('downloadEnrichment').disabled = !entries.length;
  const figures=pathwayFigures(result);
  for (const {label,node} of figures) {
    const card=document.createElement('figure');
    card.className='chart-card pathway-figure';
    const caption=document.createElement('figcaption');
    caption.textContent=label;
    if (node) {
      const actions=document.createElement('span');
      actions.className='chart-actions';
      for (const format of ['svg','png']) {
        const button=document.createElement('button');
        button.type='button'; button.textContent=format.toUpperCase();
        button.addEventListener('click',async()=>{
          try {
            const markup=serializeFigure(node,{background:'white'});
            const blob=format==='svg'?new Blob([markup],{type:'image/svg+xml'}):await exportFigurePng(node,{width:2400,background:'white'});
            saveBlob(blob,label+'.'+format);
          } catch(error) { setAlert('resultAlert',error.message); }
        });
        actions.append(button);
      }
      caption.append(actions);
    }
    card.append(caption);
    if (node) card.append(node);
    container.append(card);
  }
  for (const {method, rows, audit} of entries) {
    const block=document.createElement('div');
    const source=audit.source?.type??audit.source?.name??audit.source?.version??'所选基因集';
    const mapped=audit.mappedFeatures!=null?' · '+audit.testedFeatures+' 个受检特征中 '+audit.mappedFeatures+' 个映射至集合背景':'';
    block.innerHTML='<p class="field-help">'+core.escapeHTML(source+mapped+' · '+enrichmentSummary(method,audit,rows))+'</p>'+
      '<details><summary>展开'+(method==='ranked'?' GSEA':' ORA')+'全表 · '+rows.length+' 条</summary>'+enrichmentTable(method,rows)+'</details>';
    container.append(block);
  }
}

function renderOmnibus(result) {
  const overall=result?.omnibus;
  show('omnibusBlock',Boolean(overall));
  if (!overall) return;
  const rows=overall.rows??[];
  const passed=rows.filter(row=>row.status==='tested'&&row.FDR!=null&&row.FDR<result.options.alpha);
  $('omnibusStatus').textContent=(overall.groups??[]).join(' / ')+' · '+overall.testedFeatures+' 个有效检验 · '+passed.length+
    ' 个达到 FDR 阈值。用各项成对比较查看方向和效应量。';
  const best=rows.filter(row=>row.status==='tested').toSorted((a,b)=>a.FDR-b.FDR||a.PValue-b.PValue).slice(0,20);
  $('omnibusTable').innerHTML='<details><summary>查看整体检验前 '+best.length+' 项</summary>'+
    reportTable(['ID','F 统计量','P value','FDR'],best.map(row=>[row.id,row.statistic,row.PValue,row.FDR]))+'</details>';
}

function warningMessage(value) {
  const source = typeof value === 'string' ? value : value?.message ?? value?.warning ?? value?.code ?? plainText(value);
  const message = String(source || '').trim();
  if (!message) return '';
  if (/fewer than 3|less than 3|<\s*3|replicates?/i.test(message) && !/[\u3400-\u9fff]/.test(message)) {
    return '每组不足三个生物重复，方差及效应估计可能不稳定。';
  }
  return /[\u3400-\u9fff]/.test(message) ? message : `分析提醒：${message}`;
}

function renderResultWarnings() {
  const container = $('resultWarnings');
  container.replaceChildren();
  const warnings = Array.isArray(state.results?.warnings) ? state.results.warnings : state.results?.warnings ? [state.results.warnings] : [];
  const messages = [...new Set(warnings.map(warningMessage).filter(Boolean))];
  if (!messages.length) { show('resultWarnings', false); return; }
  const heading = document.createElement('strong'); heading.textContent = '分析提醒'; container.append(heading);
  const list = document.createElement('ul');
  for (const message of messages) { const item = document.createElement('li'); item.textContent = message; list.append(item); }
  container.append(list);
  show('resultWarnings', true);
}

function selectResultComparison() {
  const entry = state.comparisons[Number($('resultComparison').value)];
  if (!entry) return;
  state.results = entry.result;
  state.analysisOptions = entry.result.options;
  $('volcanoTransferStatus').textContent = '';
}

function renderResults() {
  const result = state.results;
  renderOmnibus(result);
  show('comparisonResultControls', state.comparisons.length > 1);
  if (state.comparisons.length > 1) {
    $('comparisonOverview').innerHTML = reportTable(['差异方向','有效检验','上调','下调'],state.comparisons.map(({label,result})=>{
      const {tested,up,down} = comparisonCounts(result);
      return [label,tested,up,down];
    }));
  }
  const tested = result?.audit?.testedFeatures ?? 0;
  $('resultOverview').textContent = `${result.sampleIds.length} 个生物样本 · ${result.featureIds.length.toLocaleString()} 个特征${result.mode === 'expression' ? ' · 仅表达探索' : ` · ${tested.toLocaleString()} 个有效检验`}。技术重复已按样本汇总，原始观测与插补标记随结果包保留。`;
  $('methodSummary').textContent = methodSummary();
  $('resultMetrics').replaceChildren();
  for (const [value,label] of [[result.sampleIds.length,'生物样本'],[result.featureIds.length,'输入特征'],[tested,result.mode === 'expression' ? '未进行差异检验' : '有效检验']]) {
    const card=document.createElement('div'); const strong=document.createElement('strong'); strong.textContent=result.mode==='expression' && label==='未进行差异检验' ? '—' : Number(value).toLocaleString();
    const caption=document.createElement('span'); caption.textContent=label; card.append(strong,caption); $('resultMetrics').append(card);
  }
  syncNavigation();
  renderResultWarnings();
  renderQcTable();
  renderCharts();
  renderDifferentialTable();
  renderEnrichment();
  updateEnrichmentControls();
  updateAtlasLink();
}

async function readGmtFile() {
  const file = $('gmtFile').files?.[0];
  if (!file) return;
  $('enrichmentStatus').textContent = `读取 ${file.name}…`;
  try {
    $('gmtText').value = await file.text();
    $('enrichmentStatus').textContent = `已读取 ${file.name}；内容保留在本页。`;
    updateEnrichmentControls();
  } catch (error) {
    $('enrichmentStatus').textContent = error?.message || String(error);
  }
}

async function enrich() {
  if (!state.results || state.enrichBusy || state.running || activeMode()==='expression') return;
  const status=$('enrichmentStatus');
  const method=$('enrichmentMethod').value;
  const methods=method==='both'?['ora','ranked']:[method];
  const gmtText=$('gmtText').value.trim(), species=$('enrichmentSpecies').value;
  const minSize=Number($('enrichmentMinSize').value), maxSize=Number($('enrichmentMaxSize').value), seed=Number($('enrichmentSeed').value);
  if (!gmtText && !species) { status.textContent='请选择 Reactome 物种，或提供 GMT。';return; }
  if (!Number.isInteger(minSize)||minSize<1||!Number.isInteger(maxSize)||maxSize<minSize||maxSize>10000) {
    status.textContent='集合大小须为 1–10,000 内的整数，最大值不得小于最小值。';return;
  }
  if (methods.includes('ranked') && (!state.helperClient.available || !state.helperClient.supports('enrichment'))) {
    status.textContent='GSEA 需要连接本机 R / fgsea；浏览器可直接运行 ORA。';return;
  }
  if (methods.includes('ranked') && (!Number.isSafeInteger(seed)||seed<0||seed>2147483647)) {
    status.textContent='随机种子须为 0 至 2147483647 的整数。';return;
  }
  const entries=state.comparisons;
  const requested = $('enrichmentScope').value==='all'?entries:entries.filter(({result})=>result===state.results);
  const errors=[];
  let finished=0;
  state.enrichBusy=true;
  updateEnrichmentControls();
  try {
    for (const entry of requested) {
      for (const kind of methods) {
        if (state.comparisons!==entries) return;
        const options={method:kind,species,gmtText,direction:$('enrichmentDirection').value,minSize,maxSize,seed,
          alpha:Number(entry.result.options?.alpha)||.05,
          lfcThreshold:$('oraEffectFilter').checked?Number(entry.result.options?.lfcThreshold)||0:0};
        const heading=entry.label+' · '+(kind==='ranked'?'GSEA':'ORA');
        status.textContent=heading+' · 正在计算…';
        try {
          const {rows,audit}=await runEnrichment(entry.result,options,progress=>{
            if (state.comparisons===entries) status.textContent=heading+' · '+normalizeProgress(progress).message;
          });
          if (state.comparisons!==entries) return;
          const workflows=completedEnrichments(entry.result).filter(result=>result.method!==kind);
          const enrichment={method:kind,rows:Array.isArray(rows)?rows:[],audit:{...audit,alpha:options.alpha}};
          workflows.push(enrichment);
          const selected=state.results===entry.result;
          entry.result={...entry.result,enrichments:workflows};
          if (selected) state.results=entry.result;
          finished++;
        } catch(error) { errors.push(heading+' '+(error.message||String(error))); }
      }
    }
    if (state.comparisons===entries && state.results) {
      status.textContent='完成 '+finished+' 项富集'+(errors.length?'。'+errors.join('；'):'。');
      renderEnrichment();
    }
  } finally {
    state.enrichBusy=false;
    updateEnrichmentControls();
  }
}

function differentialRecords() {
  return Array.isArray(state.results?.differential) ? state.results.differential : [];
}
function csvCell(value) {
  if (value == null) return '';
  const text = typeof value === 'object' ? JSON.stringify(value) : String(value);
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}
function serializeTable(rows, delimiter, includeAllColumns = false) {
  if (activeMode() === 'expression') {
    const columns = ['id', 'analysis_note'];
    const lines = [columns.map(csvCell).join(delimiter)];
    for (const row of rows) {
      const output = { id: row.id ?? row.featureId, analysis_note: '仅表达探索；未运行差异检验' };
      lines.push(columns.map((key) => csvCell(output[key])).join(delimiter));
    }
    return `\uFEFF${lines.join('\r\n')}`;
  }
  const columns = ['id', 'logFC', 'PValue', 'FDR', 'status', 'nCase', 'nControl'];
  if (includeAllColumns) {
    const allKeys = new Set(rows.flatMap(row => Object.keys(row)));
    for (const key of allKeys) if (!columns.includes(key)) columns.push(key);
  }
  const lines = [columns.map(csvCell).join(delimiter)];
  for (const row of rows) {
    const output = {
      ...(includeAllColumns ? row : {}),
      id: row.id ?? row.featureId,
      logFC: row.logFC ?? row.log2FC,
      PValue: row.PValue ?? row.pValue ?? row.pvalue,
      FDR: row.FDR ?? row.fdr ?? row.adjPValue,
      status: row.status,
      nCase: row.nCase,
      nControl: row.nControl,
    };
    lines.push(columns.map((key) => csvCell(output[key])).join(delimiter));
  }
  return `\uFEFF${lines.join('\r\n')}`;
}

function editFullVolcano() {
  const notice = $('volcanoTransferStatus');
  const rows = differentialRecords();
  if (activeMode() === 'expression' || !rows.length) {
    notice.textContent = '请先完成差异分析，并选定一个比较。';
    return;
  }
  if (!['https:', 'http:'].includes(location.protocol)) {
    notice.textContent = '请从站点或本地工作台服务打开此页面，或导出差异表后手动载入绘图室。';
    return;
  }
  const destination = /\/analysis\/app\/(?:index\.html)?$/.test(location.pathname)
    ? '../../visualization/plot.html' : './plot.html';
  const url = new URL(destination, location.href);
  url.searchParams.set('kind', 'volcano');
  url.hash = 'analysis-result';
  const tab = window.open(url.href, '_blank');
  if (!tab) {
    notice.textContent = '浏览器阻止了新标签页。请允许此站点打开新标签页，或导出差异表后手动载入。';
    return;
  }
  const {metric, threshold, lfcThreshold, target, labels} = currentView();
  const comparison = comparisonTitle(state.results) || $('resultComparison').selectedOptions[0]?.textContent || '当前比较';
  const payload = {table: serializeTable(rows, ',', true), comparison, metric, threshold, lfcThreshold, target, labels};
  notice.textContent = '正在打开绘图室…';
  const timeout = window.setTimeout(() => {
    window.removeEventListener('message', deliver);
    notice.textContent = '绘图室未连接。请从本站或同一个本地服务重试，也可以导出结果表后载入。';
  }, 25000);
  // A private return port belongs to this page instance, even if the other tab navigates later.
  function deliver(event) {
    if (event.origin !== url.origin || event.source !== tab || event.data !== 'experitome:volcano-ready' || !event.ports[0]) return;
    try {
      if (tab.location.pathname !== url.pathname || tab.location.hash !== url.hash) return;
    } catch { return; } // The opened tab may already have left this origin.
    window.removeEventListener('message', deliver);
    clearTimeout(timeout);
    const port = event.ports[0];
    port.postMessage(payload);
    port.close();
    notice.textContent = '已传递「' + comparison + '」的完整差异表，共 ' + rows.length + ' 行。';
  }
  window.addEventListener('message', deliver);
}

function saveBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url; anchor.download = filename; anchor.style.display = 'none';
  document.body.append(anchor); anchor.click(); anchor.remove();
  setTimeout(() => URL.revokeObjectURL(url), 30000);
}

function downloadTable(delimiter, extension, mime) {
  const content = serializeTable(differentialRecords(), delimiter);
  const stem = activeMode() === 'expression' ? 'expression_summary' : 'differential';
  saveBlob(new Blob([content], { type: `${mime};charset=utf-8` }), `experianalysis_${stem}.${extension}`);
}

const FIGURE_LABELS = {correlation:'样本相关性',pca:'PCA',distributions:'样本分布',volcano:'Volcano plot',ma:'MA plot',heatmap:'表达模式热图',abundance:'目标表达 · 各生物样本',missingness:'样本观测与缺失'};
const figureTitles = {};
function chartNode(id) { return $(CHART_IDS[id])?.querySelector('svg'); }
function availableCharts() { return Object.keys(CHART_IDS).filter(id => chartNode(id) && !$(CHART_IDS[id]).closest('.hidden')); }
function studioOptions() {
  const choice = $('studioWidth').selectedOptions[0];
  return {width: Number(choice.value), widthMm: Number(choice.dataset.mm) || undefined, ppi: choice.dataset.mm ? 300 : undefined,
    font: $('studioFont').value, background: $('studioBackground').value, title: $('studioTitleInput').value.trim() || undefined};
}
async function downloadChart(id, format, studio = false) {
  try {
    const svg=chartNode(id); if(!svg) throw new Error('请先选择目标或生成此图。');
    const options=studio ? studioOptions() : {width:2400,background:'white'};
    const blob=format==='svg' ? new Blob([serializeFigure(svg,options)],{type:'image/svg+xml;charset=utf-8'}) : await exportFigurePng(svg,options);
    saveBlob(blob,`experianalysis_${id}.${format}`);
    if(studio) $('studioStatus').textContent=`已生成 ${format.toUpperCase()} · ${format==='svg' && options.widthMm ? options.widthMm+' mm' : options.width+' px'} 宽。`;
    else setAlert('resultAlert',`${FIGURE_LABELS[id]} ${format.toUpperCase()} 已生成。`,true);
  } catch(error) { if(studio) $('studioStatus').textContent=error.message; else setAlert('resultAlert',error.message); }
}
function renderStudio() {
  const id=$('studioChart').value; const svg=chartNode(id); $('studioPreview').replaceChildren();
  if(!svg){$('studioStatus').textContent='此图暂无数据，请返回结果页选择目标。';return;}
  try {
    const options=studioOptions();
    const xml=new DOMParser().parseFromString(serializeFigure(svg,options),'image/svg+xml');
    if(xml.querySelector('parsererror')) throw new Error('图形解析失败，请重新选择。');
    $('studioPreview').append(document.importNode(xml.documentElement,true));
    $('studioPreview').parentElement.classList.toggle('is-transparent',$('studioBackground').value==='transparent');
    $('studioStatus').textContent=`${FIGURE_LABELS[id]} · ${options.widthMm ? options.widthMm+' mm / ' : ''}${options.width} px 宽`;
  } catch(error){$('studioStatus').textContent=error.message;}
}
function openStudio(id) {
  const ids=availableCharts(); if(!ids.length){setAlert('resultAlert','请先完成分析，再打开制图工作室。');return;}
  $('studioChart').replaceChildren(...ids.map(key=>new Option(FIGURE_LABELS[key],key)));
  $('studioChart').value=ids.includes(id)?id:ids.includes('pca')?'pca':ids[0];
  $('studioTitleInput').value=figureTitles[$('studioChart').value]||'';
  renderStudio(); $('figureStudio').showModal();
}
async function downloadAllFigures() {
  try {
    const {zipStore}=await import('./export.mjs'); const files={}; const id=$('studioChart').value;
    figureTitles[id]=$('studioTitleInput').value.trim();
    const records=[];
    for(const key of availableCharts()) {
      const options={...studioOptions(),title:figureTitles[key]||undefined};
      files[`${key}.svg`]=serializeFigure(chartNode(key),options);
      records.push({id:key,label:FIGURE_LABELS[key],...options});
    }
    files['figure-settings.json']=JSON.stringify({figures:records,view:currentView(),note:'Display settings only; numerical analysis unchanged.'},null,2);
    saveBlob(zipStore(files),'experianalysis_figures.zip'); $('studioStatus').textContent=`已打包 ${records.length} 张 SVG 与制图设置。`;
  } catch(error){$('studioStatus').textContent=error.message;}
}
function navigationItems() { return WORKSPACES[workspace].steps; }

function setActiveNavigation(id) {
  for (const link of document.querySelectorAll('[data-workspace-navigation] a')) {
    const active=link.dataset.target===id;
    link.classList.toggle('is-active',active);
    if (active) link.setAttribute('aria-current','step');
    else link.removeAttribute('aria-current');
  }
}

function setWorkspaceMessage(message='') {
  const status=$('workspaceReportStatus');
  if (status) status.textContent=message;
}

function syncNavigation() {
  for (const link of document.querySelectorAll('[data-workspace-navigation] a')) {
    const section=$(link.dataset.target);
    const disabled=!section||Boolean(section.closest('.hidden'));
    link.setAttribute('aria-disabled',String(disabled));
    link.tabIndex=disabled?-1:0;
  }
  const reportEnabled=workspace==='genome' ? !$('genomeResults').classList.contains('hidden') :
    Boolean(state.results) && !$('results-stage').classList.contains('hidden');
  $('workspaceHtml').disabled=!reportEnabled || state.exporting;
  setWorkspaceMessage(state.exporting?'正在准备报告…':reportEnabled?'':'分析完成后可下载');
}

function buildNavigation() {
  for (const nav of document.querySelectorAll('[data-workspace-navigation]')) {
    nav.replaceChildren(...navigationItems().map(([id,label],index)=>{
      const link=document.createElement('a'), number=document.createElement('span');
      link.href='#'+id; link.dataset.target=id;
      number.textContent=String(index+1).padStart(2,'0');
      link.append(number,document.createTextNode(label));
      if (nav.classList.contains('rail-nav')) {
        const mark=document.createElement('b'); mark.textContent='↗'; mark.setAttribute('aria-hidden','true'); link.append(mark);
      }
      return link;
    }));
  }
  syncNavigation();
  setActiveNavigation(navigationItems()[0][0]);
}

function readExpressionState() {
  const controls={};
  const details=Object.fromEntries([...$('expression-workspace').querySelectorAll('details[id]')].map(node=>[node.id,node.open]));
  for (const node of $('expression-workspace').querySelectorAll('input[id], select[id], textarea[id]')) {
    if (node.id.startsWith('helper')||node.id==='sessionFile') continue;
    controls[node.id]=node.type==='file'?[...node.files]:node.type==='checkbox'?node.checked:node.value;
  }
  return {controls, details, values:Object.fromEntries(expressionStateKeys.map(key=>[key,state[key]]))};
}

function restoreControl(id,value) {
  const node=$(id);
  if (node.type==='file') {
    const transfer=new DataTransfer();
    for (const file of value) transfer.items.add(file);
    node.files=transfer.files;
  } else if (node.type==='checkbox') node.checked=value;
  else node.value=value;
}

function restoreExpressionState(key) {
  const saved=expressionStates.get(key);
  const baseline=saved??initialExpression;
  Object.assign(state,baseline.values);
  for (const [id,value] of Object.entries(baseline.controls)) {
    if (!['caseGroup','controlGroup','resultComparison','dataMode'].includes(id)) restoreControl(id,value);
  }
  for (const [id,open] of Object.entries(baseline.details)) $(id).open=open;
  $('dataMode').value=saved?.controls.dataMode??key;
  updateModeControls({resetData:false});
  if (!state.dataset) {
    clearLoadedData();
    $('loadProgress').textContent='';
    return;
  }
  const label=state.dataset.metadata?.filename??state.file?.name??(state.dataSource==='demo'?'合成示例':'已保存数据');
  renderDatasetSummary(state.dataset,label);
  renderDesign();
  for (const id of ['caseGroup','controlGroup']) {
    if ([...$(id).options].some(option=>option.value===baseline.controls[id])) restoreControl(id,baseline.controls[id]);
  }
  setStatus(state.dataSource==='demo'?'示例已就绪':'数据已就绪','ready');
  $('loadProgress').textContent='已恢复此工作区的输入与样本分组。';
  setAlert('dataAlert',''); setAlert('runAlert',''); setAlert('resultAlert','');
  show('results-stage',Boolean(state.results));
  if (state.results) {
    $('resultComparison').replaceChildren(...state.comparisons.map((entry,i)=>new Option(entry.label,String(i))));
    $('resultComparison').value=baseline.controls.resultComparison||'0';
    selectResultComparison();
    renderResults();
  }
  updateRunButton();
}

function showWorkspace(requested,{writeAddress=true, force=false}={}) {
  if (!Object.hasOwn(WORKSPACES,requested)) requested='proteomics';
  if (requested===workspace && !force) return;
  if (!force && (state.loading||state.running||state.helperBusy||state.enrichBusy||state.exporting)) {
    setWorkspaceMessage('请等待当前任务完成，或取消后切换。');
    return;
  }
  if (requested!=='genome' && mountedExpression!==requested) {
    expressionStates.set(mountedExpression,readExpressionState());
    mountedExpression=requested;
    restoreExpressionState(requested);
  }
  workspace=requested;
  show('genome-workspace',workspace==='genome');
  show('expression-workspace',workspace!=='genome');
  show('rna-source-qc',workspace==='counts');
  show('proteomics-source-qc',workspace==='proteomics');
  const meta=WORKSPACES[workspace];
  $('workspaceTitle').textContent=$('railWorkspaceTitle').textContent=meta.name+'工作区';
  $('workspaceModeNote').textContent=meta.note;
  $('workspaceHtml').textContent='下载'+meta.name+' HTML';
  for (const button of document.querySelectorAll('[data-omics]')) {
    button.setAttribute('aria-pressed',String(button.dataset.omics===workspace));
  }
  if (writeAddress) {
    const address=new URL(location.href);
    address.searchParams.set('omics',workspace);
    if (!navigationItems().some(([id])=>'#'+id===address.hash)) address.hash='';
    history.replaceState(null,'',address);
  }
  buildNavigation();
}

function initializeWorkspace() {
  initialExpression=readExpressionState();
  const hash=location.hash.slice(1);
  const current=new URL(location.href).searchParams.get('omics');
  const inferred=hash.startsWith('genome')?'genome':hash.startsWith('rna-')?'counts':workspace;
  showWorkspace(current??inferred,{writeAddress:false,force:true});
  if (navigationItems().some(([id])=>id===hash)) requestAnimationFrame(()=>$(hash).scrollIntoView());
  for (const nav of document.querySelectorAll('[data-workspace-navigation]')) {
    nav.addEventListener('click',event=>{
      const link=event.target.closest('a[data-target]');
      if (!link) return;
      if (link.getAttribute('aria-disabled')==='true') event.preventDefault();
      else setActiveNavigation(link.dataset.target);
    });
  }
  const ids=new Set(Object.values(WORKSPACES).flatMap(m=>m.steps.map(([id])=>id)));
  const observer=new MutationObserver(syncNavigation);
  for (const id of ids) observer.observe($(id),{attributes:true,attributeFilter:['class']});
  let pending=false;
  window.addEventListener('scroll',()=>{
    if (pending) return;
    pending=true;
    requestAnimationFrame(()=>{
      pending=false;
      const available=navigationItems().map(([id])=>$(id)).filter(node=>!node.closest('.hidden'));
      const target=available.filter(node=>node.getBoundingClientRect().top<=Math.max(150,innerHeight*.23)).at(-1)??available[0];
      if (target) setActiveNavigation(target.id);
    });
  },{passive:true});

  $('openStudioButton').addEventListener('click',()=>openStudio());
  $('editFullVolcano').addEventListener('click',editFullVolcano);
  $('closeStudioButton').addEventListener('click',()=>$('figureStudio').close());
  $('studioForm').addEventListener('submit',event=>event.preventDefault());
  $('studioChart').addEventListener('change',()=>{$('studioTitleInput').value=figureTitles[$('studioChart').value]||'';renderStudio();});
  $('studioTitleInput').addEventListener('input',()=>{figureTitles[$('studioChart').value]=$('studioTitleInput').value;renderStudio();});
  for(const id of ['studioWidth','studioFont','studioBackground'])$(id).addEventListener('change',renderStudio);
  $('studioSvg').addEventListener('click',()=>downloadChart($('studioChart').value,'svg',true));
  $('studioPng').addEventListener('click',()=>downloadChart($('studioChart').value,'png',true));
  $('allFiguresButton').addEventListener('click',downloadAllFigures);
  for(const [key,chartId] of Object.entries(CHART_IDS)) {
    const actions=$(chartId).closest('figure')?.querySelector('.chart-actions');if(!actions)continue;
    const button=document.createElement('button');button.type='button';button.textContent='编辑 ↗';button.setAttribute('aria-label',`编辑${FIGURE_LABELS[key]}`);button.addEventListener('click',()=>openStudio(key));actions.prepend(button);
  }
}

function inlinePng(blob) {
  return new Promise((resolve,reject)=>{
    const reader = new FileReader();
    reader.onload = () => resolve(reader.result);
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

async function reportChart(id,node) {
  const figure={label:FIGURE_LABELS[id], id, wide:['heatmap','distributions','missingness','pca','correlation','volcano'].includes(id)};
  // Rasterize dense copies at the same coordinates. Individual chart downloads remain SVG or PNG.
  if (['volcano','ma'].includes(id) && node.querySelectorAll('circle[data-feature-id]').length>1600) {
    try { return {...figure,png:await inlinePng(await exportFigurePng(node,{width:1600,background:'white'}))}; }
    catch { /* Vector export is still available if this device cannot rasterize the chart. */ }
  }
  return {...figure,svg:serializeFigure(node,{background:'white'})};
}

async function reportHtml() {
  const {comparisons:entries,design,results,dataset}=state;
  const view=currentView();
  const sourceQc=sourceQcSection(mountedExpression,{synthetic:Boolean(dataset?.metadata?.synthetic),extra:[diaImportQc(dataset)]});
  const pca=selectedPca(results.qc??{});
  const ellipseNote=$('pcaEllipses').checked;
  const active=Object.fromEntries(availableCharts().map(id=>[id,chartNode(id)]));
  const qcIds=['correlation','pca','distributions','missingness','abundance',...(results.mode==='expression'?['heatmap']:[])];
  const qc=qcIds.filter(id=>active[id]).map(id=>reportChart(id,active[id]));
  const figures=entries.map(({result})=>{
    if (result.mode==='expression') return [];
    if (result===results) return ['volcano','ma','heatmap'].filter(id=>active[id]).map(id=>reportChart(id,active[id]));
    const host=document.createElement('div');
    const charts=[
      ['volcano',()=>drawVolcano(host,result.differential,{...view,title:comparisonTitle(result)+' · volcano plot'})],
      ['ma',()=>drawMA(host,result,view)],
      ['heatmap',()=>drawHeatmap(host,result,design,heatmapOptions(result,view))],
    ];
    return charts.flatMap(([id,draw])=>{
      draw();
      const node=host.querySelector('svg');
      return node?[reportChart(id,node)]:[];
    });
  });
  const enrichmentFigures=entries.map(({result})=>pathwayFigures(result).filter(figure=>figure.node).map(({node,...figure})=>
    ({...figure,svg:serializeFigure(node,{background:'white'})})));
  const [qcFigures,comparisonFigures]=await Promise.all([Promise.all(qc),Promise.all(figures.map(items=>Promise.all(items)))]);
  return buildExpressionReport(entries,{design,figures:qcFigures,comparisonFigures,enrichmentFigures,sourceQc,pca,ellipseNote,
    viewNote:'导出图采用查看参数 '+view.metric+' ≤ '+view.threshold+' 与 |log₂FC| ≥ '+view.lfcThreshold+'。上调和下调计数按分析时阈值。'});
}

async function downloadExpressionReport(all=false) {
  if (state.exporting || !state.results) return;
  const {results,dataset,design,analysisOptions,comparisons}=state;
  const mode=mountedExpression;
  const htmlButton=$('downloadHtmlButton'), zipButton=$('downloadZipButton');
  state.exporting=true;
  htmlButton.disabled=zipButton.disabled=true;
  syncNavigation();
  try {
    const sourceFiles=all ? sourceQcFiles(mode,{synthetic:Boolean(dataset?.metadata?.synthetic),extra:[diaImportQc(dataset)]}) : {};
    const report=await reportHtml();
    if (all) {
      const blob=await core.makeResultZip(results,dataset,design,analysisOptions||{}, {report,comparisons,sourceFiles});
      if (!(blob instanceof Blob)) throw new Error('结果打包器未返回可下载文件。');
      saveBlob(blob,'ExperiAnalysis_'+mode+'_results.zip');
      setAlert('resultAlert','完整结果包已生成。',true);
    } else {
      saveBlob(new Blob([report],{type:'text/html;charset=utf-8'}),'ExperiAnalysis_'+mode+'.html');
    }
  } catch (error) {
    setAlert('resultAlert',error?.message||String(error));
  } finally {
    state.exporting=false;
    htmlButton.disabled=zipButton.disabled=false;
    syncNavigation();
  }
}

function updateView() {
  const value = Number($('viewThreshold').value);
  $('viewThresholdLabel').textContent = `≤ ${value.toFixed(value < .01 ? 4 : 3)}`;
  renderCharts();
  renderDifferentialTable();
}

function bindEvents() {
  initSourceQc(saveBlob);
  initGenomeUi(saveBlob);
  for (const button of document.querySelectorAll('[data-omics]')) {
    button.addEventListener('click',()=>showWorkspace(button.dataset.omics));
  }
  $('workspaceHtml').addEventListener('click',()=>{
    if (workspace==='genome') $('genomeHtml').click();
    else if (state.results) void downloadExpressionReport();
  });
  $('dataMode').addEventListener('change',()=>updateModeControls());

  for(const id of ['pcaEllipses','pcaLabels','pcaFeatures','correlationMethod','correlationCluster','correlationScale','heatmapFeatures','heatmapScope','heatmapCluster','volcanoLabels']){
    $(id).addEventListener('change',renderCharts);
  }
  $('openEnrichmentSettings').addEventListener('click',()=>{
    $('enrichmentOptions').open=true;
    $('enrichmentOptions').scrollIntoView({behavior:'smooth',block:'center'});
  });
  $('gmtText').addEventListener('input',updateEnrichmentControls);
  $('downloadOmnibus').addEventListener('click',()=>{
    const rows=state.results?.omnibus?.rows;
    if (rows?.length) saveBlob(new Blob([core.tableToTSV(rows)],{type:'text/tab-separated-values;charset=utf-8'}),'omnibus.tsv');
  });
  $('downloadEnrichment').addEventListener('click',()=>{
    const rows=completedEnrichments(state.results).flatMap(({method,rows})=>rows.map(row=>({
      method,direction:row.direction??'',id:row.id??row.name,name:row.name,overlap:row.overlap??'',setSize:row.setSize??row.size,
      ratio:row.ratio??'',foldEnrichment:row.score??'',NES:row.NES??'',PValue:row.PValue,FDR:row.FDR,members:row.genes??row.leadingEdge??'',
    })));
    if(rows.length) saveBlob(new Blob([core.tableToTSV(rows)],{type:'text/tab-separated-values;charset=utf-8'}),'enrichment.tsv');
  });
  for(const id of ['comparisonPlan','fitScope']) $(id).addEventListener('change',()=>{invalidateResults();updateRunButton();});
  $('resultComparison').addEventListener('change', () => {
    selectResultComparison();
    if (state.results) renderResults();
  });
  $('dataScale').addEventListener('change', () => { if (state.dataset) clearLoadedData('矩阵尺度已更改，请重新导入。'); });
  $('expressionUnit').addEventListener('change', () => { if (state.dataset) clearLoadedData('表达量单位已更改，请重新导入。'); });
  $('dataFile').addEventListener('change', () => { if (state.dataset) clearLoadedData('所选文件已更改，请重新导入。'); });
  for (const id of ['filterQValue', 'filterGlobalQValue', 'filterPgQValue', 'filterGlobalPgQValue', 'minimumPeptides', 'peptideScope', 'contaminantText', 'filterLibPeptidoformQValue', 'filterQuantityQuality', 'filterPgMaxLfqQuality', 'requireProteotypicGroup', 'featureColumn', 'quantityColumn', 'duplicatePolicy']) {
    $(id).addEventListener('change', () => {
      if (state.dataset && (state.file || state.dataSource === 'helper') && activeMode() === 'proteomics') clearLoadedData('蛋白组筛选或报告列规则已更改，请重新导入。');
    });
  }
  $('loadButton').addEventListener('click', loadSelectedFile);
  $('demoButton').addEventListener('click', loadDemo);
  $('helperRefreshButton').addEventListener('click', refreshHelperStatus);
  $('helperPath').addEventListener('input', updateHelperControls);
  $('helperComparePath').addEventListener('input', updateHelperControls);
  $('helperPickButton').addEventListener('click', () => refreshOrRegisterHelperFile('main', true));
  $('helperRegisterButton').addEventListener('click', () => refreshOrRegisterHelperFile('main', false));
  $('helperComparePickButton').addEventListener('click', () => refreshOrRegisterHelperFile('compare', true));
  $('helperCompareRegisterButton').addEventListener('click', () => refreshOrRegisterHelperFile('compare', false));
  $('helperImportButton').addEventListener('click', importHelperReport);
  $('helperRawQcButton').addEventListener('click', inspectRegisteredDiaReport);
  $('helperTargetButton').addEventListener('click', queryHelperTarget);
  $('helperXicButton').addEventListener('click', queryHelperXic);
  $('helperCompareButton').addEventListener('click', compareHelperReports);
  $('helperFastaPath').addEventListener('input', updateHelperControls);
  $('helperFastaPickButton').addEventListener('click', () => refreshOrRegisterHelperFile('fasta', true));
  $('helperFastaRegisterButton').addEventListener('click', () => refreshOrRegisterHelperFile('fasta', false));
  $('helperProteinId').addEventListener('input', updateHelperControls);
  $('helperSequenceButton').addEventListener('click', queryHelperSequence);
  $('helperCancelButton').addEventListener('click', cancelHelperTask);
  $('designFile').addEventListener('change', updateDesignTools);
  $('importDesignButton').addEventListener('click', importDesignTable);
  $('saveSessionButton').addEventListener('click', saveSessionSettings);
  $('loadSessionButton').addEventListener('click', () => $('sessionFile').click());
  $('sessionFile').addEventListener('change', loadSessionSettings);
  $('upstreamConfirmed').addEventListener('change', () => { invalidateResults(); updateRunButton(); });
  for (const id of ['analysisAlpha', 'analysisLfc', 'minimumObserved', 'seed']) {
    $(id).addEventListener('input', () => { invalidateResults(); updateRunButton(); });
  }
  for (const id of ['technicalAggregation', 'statisticalMethod', 'pAdjust', 'normalization', 'imputation', 'imputationScope']) {
    $(id).addEventListener('change', () => {
      invalidateResults();
      updateProcessingRuntimeNote();
      updateRunButton();
    });
  }
  $('runButton').addEventListener('click', run);
  $('cancelButton').addEventListener('click', cancelRun);
  $('viewMetric').addEventListener('change', updateView);
  $('heatmapRows').addEventListener('change', renderCharts);
  $('viewThreshold').addEventListener('input', updateView);
  $('onlyAboveThreshold').addEventListener('change', renderDifferentialTable);
  $('tableSearch').addEventListener('input', renderDifferentialTable);
  $('targetFeature').addEventListener('input', () => {
    state.selectedFeature = $('targetFeature').value.trim();
    renderCharts(); renderDifferentialTable(); updateAtlasLink();
  });
  $('atlasSpecies').addEventListener('change', updateAtlasLink);
  $('gmtFile').addEventListener('change', readGmtFile);
  $('enrichmentMethod').addEventListener('change', updateEnrichmentControls);
  $('enrichButton').addEventListener('click', enrich);
  $('downloadCsvButton').addEventListener('click', () => downloadTable(',', 'csv', 'text/csv'));
  $('downloadTsvButton').addEventListener('click', () => downloadTable('\t', 'tsv', 'text/tab-separated-values'));
  $('downloadHtmlButton').addEventListener('click',()=>void downloadExpressionReport());
  $('downloadZipButton').addEventListener('click',()=>void downloadExpressionReport(true));
  document.querySelectorAll('[data-chart][data-format]').forEach((button) => button.addEventListener('click', () => downloadChart(button.dataset.chart, button.dataset.format)));
  document.querySelectorAll('[data-field="sample"], [data-field="group"], [data-field="exclude"]').forEach((input) => input.addEventListener('change', () => { syncDesignFromDom(); invalidateResults(); renderGroupChoices(); updateRunButton(); }));
}

bindEvents();
updateModeControls();
updateRunButton();
updateHelperControls();
updateDesignTools();
updateAtlasLink();
void refreshHelperStatus();

initializeWorkspace();
