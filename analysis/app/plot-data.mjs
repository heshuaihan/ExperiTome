// SPDX-License-Identifier: MIT
import { LIMITS, delimitedRows, numeric } from './core.mjs';

const MAX_INTERACTIVE_ROWS = 12_000;
const MAX_GROUPS = 100;
const MAX_PCA_MULTIPLIES = 25_000_000;
const MAX_CORRELATION_OPERATIONS = 25_000_000;
const MAX_SPEARMAN_OPERATIONS = 5_000_000;

const cleanHeader = (value) => String(value ?? '').trim().toLowerCase().replace(/[\s._-]+/g, '');
const nonempty = (value) => String(value ?? '').trim();
const isBlank = (value) => value == null || String(value).trim() === '';

// Keep the browser's suggested mappings consistent with the table reader.
const plotColumns = {
  x: ['x', 'measurementx', 'log2fcx'],
  y: ['y', 'measurementy', 'log2fcy'],
  id: ['id', 'featureid', 'feature', 'gene', 'geneid', 'protein'],
  logFC: ['log2fc', 'logfc', 'log2foldchange', 'log2foldchangeestimate'],
  FDR: ['fdr', 'padj', 'q', 'qvalue', 'adjpval', 'adjpvalue', 'adjustedp', 'adjustedpvalue', 'adjp', 'padjust', 'padjusted'],
  PValue: ['pvalue', 'pval', 'p', 'rawpvalue', 'pvalue_raw'],
  term: ['term', 'name', 'description', 'pathway'],
  ratio: ['ratio', 'generatio'],
  count: ['count', 'overlap', 'hits'],
};

export function suggestPlotColumn(header, key) {
  for (const alias of plotColumns[key]) {
    const match = header.find(name => cleanHeader(name) === cleanHeader(alias));
    if (match !== undefined) return match;
  }
  return '';
}

function parseRows(text, maxRows, label) {
  if (typeof text !== 'string' || !text.trim()) throw Error(label + '不能为空。');
  return delimitedRows(text, maxRows);
}

function resolveColumn(header, requested, aliases, label, fallback = null) {
  if (requested !== undefined && requested !== null && requested !== '') {
    const index = header.indexOf(String(requested));
    if (index < 0) throw Error(label + '列映射不存在：' + String(requested));
    return index;
  }
  const normalized = new Map(header.map((name, index) => [cleanHeader(name), index]));
  for (const alias of aliases) {
    const index = normalized.get(cleanHeader(alias));
    if (index !== undefined) return index;
  }
  if (fallback !== null) return fallback;
  throw Error('找不到' + label + '列；请在列映射中选择对应列。');
}

function validateUniqueIds(ids, label) {
  const seen = new Set();
  for (let i = 0; i < ids.length; i++) {
    const id = nonempty(ids[i]);
    if (!id) throw Error(label + '第 ' + (i + 2) + ' 行的 ID 为空。');
    if (seen.has(id)) throw Error(label + '存在重复 ID：' + id);
    seen.add(id);
  }
  return ids.map(String);
}

function parseMatrix(text, options = {}) {
  const { header, rows } = parseRows(text, LIMITS.features + 1, '矩阵');
  const mapping = options.columns ?? {};
  const idIndex = resolveColumn(
    header,
    mapping.id ?? options.idColumn,
    ['feature_id', 'feature', 'gene_id', 'gene', 'id', 'protein.group'],
    '特征 ID',
    0,
  );
  const sampleColumns = header.map((_, index) => index).filter((index) => index !== idIndex);
  if (!sampleColumns.length) throw Error('矩阵至少需要一个样本列。');
  if (sampleColumns.length > LIMITS.samples) throw Error('矩阵样本数超过 ' + LIMITS.samples + ' 个上限。');
  if (!rows.length) throw Error('矩阵至少需要一个特征行。');
  if (rows.length > LIMITS.features) throw Error('矩阵特征数超过 ' + LIMITS.features + ' 个上限。');
  if (rows.length * sampleColumns.length > LIMITS.cells) throw Error('矩阵数值单元超过 ' + LIMITS.cells + ' 个上限。');

  const featureIds = validateUniqueIds(rows.map((row) => row[idIndex]), '矩阵');
  const sampleIds = sampleColumns.map((index) => header[index]);
  const matrix = rows.map((row, rowIndex) => sampleColumns.map((columnIndex) =>
    numeric(row[columnIndex], { allowMissing: true, label: '矩阵第 ' + (rowIndex + 2) + ' 行／' + header[columnIndex] }),
  ));
  let missingCells = 0;
  let incompleteFeatures = 0;
  for (const values of matrix) {
    const missing = values.reduce((count, value) => count + (value == null ? 1 : 0), 0);
    missingCells += missing;
    if (missing) incompleteFeatures++;
  }
  return { featureIds, sampleIds, matrix, missingCells, incompleteFeatures };
}

function parseDesign(groupText, sampleIds, options = {}) {
  if (!nonempty(groupText)) return [];
  const { header, rows } = parseRows(groupText, LIMITS.samples + 1, '样本分组表');
  const mapping = options.groupColumns ?? options.columns ?? {};
  const sampleIndex = resolveColumn(header, mapping.sample, ['sample', 'sampleid', 'run', 'sample_id'], '样本');
  const groupIndex = resolveColumn(header, mapping.group, ['group', 'condition', 'treatment'], '组别');
  if (rows.length !== sampleIds.length) {
    throw Error('样本分组表必须为每个矩阵样本提供且仅提供一行；矩阵有 ' + sampleIds.length + ' 个样本，分组表有 ' + rows.length + ' 行。');
  }
  const bySample = new Map();
  for (let rowIndex = 0; rowIndex < rows.length; rowIndex++) {
    const row = rows[rowIndex];
    const sample = String(row[sampleIndex] ?? '');
    const group = nonempty(row[groupIndex]);
    if (!sample.trim()) throw Error('样本分组表第 ' + (rowIndex + 2) + ' 行的样本名为空。');
    if (!group) throw Error('样本分组表第 ' + (rowIndex + 2) + ' 行的组别为空。');
    if (bySample.has(sample)) throw Error('样本分组表存在重复样本：' + sample);
    bySample.set(sample, group);
  }
  const expected = new Set(sampleIds);
  for (const sample of bySample.keys()) {
    if (!expected.has(sample)) throw Error('样本分组表包含矩阵中不存在的样本：' + sample);
  }
  for (const sample of sampleIds) {
    if (!bySample.has(sample)) throw Error('样本分组表缺少样本：' + sample);
  }
  return sampleIds.map((sample) => ({
    run: sample, sample, group: bySample.get(sample), exclude: false,
  }));
}

function warningsForMatrix(data, use) {
  if (!data.missingCells) return [];
  if (use === 'correlation') {
    return [data.missingCells + ' 个矩阵单元缺失；相关性按每对样本的完整特征值计算，未填补缺失值。'];
  }
  if (use === 'pca') {
    return [data.incompleteFeatures + ' 个含缺失值的特征未纳入 PCA；未填补缺失值。'];
  }
  return [data.missingCells + ' 个矩阵单元缺失；保留为 null。'];
}

function pearson(x, y) {
  if (x.length < 2 || x.length !== y.length) return null;
  let scaleX = 0, scaleY = 0;
  for (let i = 0; i < x.length; i++) {
    scaleX = Math.max(scaleX, Math.abs(x[i]));
    scaleY = Math.max(scaleY, Math.abs(y[i]));
  }
  if (scaleX === 0 || scaleY === 0) return null;
  let meanX = 0, meanY = 0;
  for (let i = 0; i < x.length; i++) {
    meanX += x[i] / scaleX;
    meanY += y[i] / scaleY;
  }
  meanX /= x.length;
  meanY /= y.length;
  let covariance = 0, varianceX = 0, varianceY = 0;
  for (let i = 0; i < x.length; i++) {
    const dx = x[i] / scaleX - meanX;
    const dy = y[i] / scaleY - meanY;
    covariance += dx * dy;
    varianceX += dx * dx;
    varianceY += dy * dy;
  }
  if (varianceX <= 0 || varianceY <= 0) return null;
  const value = covariance / Math.sqrt(varianceX * varianceY);
  return Number.isFinite(value) ? Math.max(-1, Math.min(1, value)) : null;
}

function averageRanks(values) {
  const order = values.map((value, index) => ({ value, index })).sort((a, b) => a.value - b.value || a.index - b.index);
  const ranks = Array(values.length);
  for (let start = 0; start < order.length;) {
    let end = start + 1;
    while (end < order.length && order[end].value === order[start].value) end++;
    const rank = (start + 1 + end) / 2;
    for (let i = start; i < end; i++) ranks[order[i].index] = rank;
    start = end;
  }
  return ranks;
}

function parseScatter(text, options) {
  const {header, rows} = parseRows(text, MAX_INTERACTIVE_ROWS + 1, '散点图表');
  if (rows.length > MAX_INTERACTIVE_ROWS) throw Error('散点图最多支持 12,000 行。');
  const mapping = options.columns || {};
  const x = resolveColumn(header, mapping.x, plotColumns.x, '横轴');
  const y = resolveColumn(header, mapping.y, plotColumns.y, '纵轴');
  if (x === y) throw Error('请选择两列不同的测量值。');
  const id = suggestPlotColumn(header, 'id');
  const idIndex = header.indexOf(id);
  const points = [];
  for (const [index, row] of rows.entries()) {
    const read = key => numeric(row[key], {allowMissing: true, label: '第 ' + (index + 2) + ' 行 ' + header[key]});
    const a = read(x), b = read(y);
    if (a !== null && b !== null) {
      points.push({x: a, y: b, label: (idIndex >= 0 && row[idIndex]) || 'Row ' + (index + 2)});
    }
  }
  if (points.length < 2) throw Error('至少需要两行同时具有横轴和纵轴数值的观测。');
  const method = options.method || 'pearson';
  if (!['pearson', 'spearman'].includes(method)) throw Error('请选择 Pearson 或 Spearman 相关。');
  const xs = points.map(point => point.x), ys = points.map(point => point.y);
  const coefficient = method === 'spearman' ? pearson(averageRanks(xs), averageRanks(ys)) : pearson(xs, ys);
  return {points, coefficient, method, xLabel: header[x], yLabel: header[y], excluded: rows.length - points.length};
}

function sampleCorrelation(matrix, sampleCount, method) {
  const result = Array.from({ length: sampleCount }, () => Array(sampleCount).fill(null));
  for (let first = 0; first < sampleCount; first++) {
    for (let second = first; second < sampleCount; second++) {
      const a = [], b = [];
      for (const row of matrix) {
        if (row[first] != null && row[second] != null) {
          a.push(row[first]);
          b.push(row[second]);
        }
      }
      const value = method === 'spearman'
        ? pearson(averageRanks(a), averageRanks(b))
        : pearson(a, b);
      result[first][second] = value;
      result[second][first] = value;
    }
  }
  return result;
}

function jacobiEigen(symmetric) {
  const size = symmetric.length;
  const matrix = symmetric.map((row) => row.slice());
  const vectors = Array.from({ length: size }, (_, row) =>
    Array.from({ length: size }, (_, column) => row === column ? 1 : 0),
  );
  let maxDiagonal = 0;
  for (let i = 0; i < size; i++) maxDiagonal = Math.max(maxDiagonal, Math.abs(matrix[i][i]));
  if (maxDiagonal === 0) return { values: Array(size).fill(0), vectors };

  const tolerance = Number.EPSILON * maxDiagonal * Math.max(8, size * 8);
  const maxSweeps = 40;
  for (let sweep = 0; sweep < maxSweeps; sweep++) {
    let largest = 0;
    for (let p = 0; p < size - 1; p++) {
      for (let q = p + 1; q < size; q++) largest = Math.max(largest, Math.abs(matrix[p][q]));
    }
    if (largest <= tolerance) {
      return { values: matrix.map((row, index) => row[index]), vectors };
    }
    for (let p = 0; p < size - 1; p++) {
      for (let q = p + 1; q < size; q++) {
        const off = matrix[p][q];
        if (Math.abs(off) <= tolerance) continue;
        const tau = (matrix[q][q] - matrix[p][p]) / (2 * off);
        const sign = tau < 0 ? -1 : 1;
        const t = sign / (Math.abs(tau) + Math.hypot(1, tau));
        const c = 1 / Math.sqrt(1 + t * t);
        const s = t * c;
        const pp = matrix[p][p], qq = matrix[q][q];
        matrix[p][p] = pp - t * off;
        matrix[q][q] = qq + t * off;
        matrix[p][q] = matrix[q][p] = 0;
        for (let k = 0; k < size; k++) {
          if (k !== p && k !== q) {
            const kp = matrix[k][p], kq = matrix[k][q];
            matrix[k][p] = matrix[p][k] = c * kp - s * kq;
            matrix[k][q] = matrix[q][k] = s * kp + c * kq;
          }
          const vp = vectors[k][p], vq = vectors[k][q];
          vectors[k][p] = c * vp - s * vq;
          vectors[k][q] = s * vp + c * vq;
        }
      }
    }
  }
  let residual = 0;
  for (let p = 0; p < size - 1; p++) {
    for (let q = p + 1; q < size; q++) residual = Math.max(residual, Math.abs(matrix[p][q]));
  }
  if (residual > tolerance * 16) throw Error('PCA 特征分解未能稳定收敛；请减少样本数或检查数值范围。');
  return { values: matrix.map((row, index) => row[index]), vectors };
}

function calculatePca(data, options = {}) {
  const sampleCount = data.sampleIds.length;
  if (sampleCount < 2) throw Error('PCA 至少需要两个样本。');
  const complete = data.matrix.filter((row) => row.every((value) => value != null));
  if (!complete.length) throw Error('PCA 没有完整特征可用；未执行缺失值填补。');
  const operationCount = complete.length * sampleCount * sampleCount;
  const cap = Number.isSafeInteger(options.maxPcaMultiplies) && options.maxPcaMultiplies > 0
    ? Math.min(options.maxPcaMultiplies, MAX_PCA_MULTIPLIES)
    : MAX_PCA_MULTIPLIES;
  if (operationCount > cap) {
    throw Error('PCA 计算量超过浏览器交互上限（约 ' + cap.toLocaleString() + ' 次矩阵乘加）；请减少完整特征数或样本数。');
  }

  let scale = 0;
  for (const row of complete) for (const value of row) scale = Math.max(scale, Math.abs(value));
  if (scale === 0) throw Error('PCA 输入没有样本间变异，无法计算主成分。');

  const centered = complete.map((row) => {
    let mean = 0;
    for (const value of row) mean += value / scale;
    mean /= sampleCount;
    return row.map((value) => value / scale - mean);
  });
  const gram = Array.from({ length: sampleCount }, () => Array(sampleCount).fill(0));
  for (const row of centered) {
    for (let first = 0; first < sampleCount; first++) {
      for (let second = first; second < sampleCount; second++) {
        gram[first][second] += row[first] * row[second];
      }
    }
  }
  for (let first = 0; first < sampleCount; first++) {
    for (let second = 0; second < first; second++) gram[first][second] = gram[second][first];
  }

  const decomposition = jacobiEigen(gram);
  const order = decomposition.values.map((value, index) => ({ value, index }))
    .sort((a, b) => b.value - a.value);
  const largest = Math.max(0, order[0]?.value ?? 0);
  const eigenTolerance = Number.EPSILON * Math.max(Number.MIN_VALUE, largest) * sampleCount * 32;
  const eigenvalues = order.map(({ value }) => {
    if (value < -eigenTolerance) throw Error('PCA 协方差矩阵出现不稳定的负特征值。');
    return Math.abs(value) <= eigenTolerance ? 0 : Math.max(0, value);
  });
  const totalVariance = eigenvalues.reduce((sum, value) => sum + value, 0);
  if (!Number.isFinite(totalVariance) || totalVariance <= 0) {
    throw Error('PCA 输入没有样本间变异，无法计算主成分。');
  }

  const scores = data.sampleIds.map((sample) => ({ sample, PC1: 0, PC2: 0 }));
  for (let component = 0; component < Math.min(2, sampleCount); component++) {
    const eigenIndex = order[component].index;
    const amplitude = Math.sqrt(eigenvalues[component]) * scale;
    if (!Number.isFinite(amplitude)) throw Error('PCA 分数超出有限数值范围；请检查输入值尺度。');
    for (let sample = 0; sample < sampleCount; sample++) {
      const score = decomposition.vectors[sample][eigenIndex] * amplitude;
      if (!Number.isFinite(score)) throw Error('PCA 分数超出有限数值范围；请检查输入值尺度。');
      scores[sample][component === 0 ? 'PC1' : 'PC2'] = score;
    }
  }
  const variance = [
    eigenvalues[0] / totalVariance,
    eigenvalues[1] == null ? 0 : eigenvalues[1] / totalVariance,
  ];
  return {
    pca: { scores, variance },
    metadata: {
      method: 'PCA on centered feature values; incomplete features excluded; no scaling or imputation',
      completeFeatures: complete.length,
      excludedIncompleteFeatures: data.incompleteFeatures,
      scoreScale: 'original input scale',
    },
  };
}

function parseGroups(text, options = {}) {
  const { header, rows } = parseRows(text, MAX_INTERACTIVE_ROWS + 1, '组间分布表');
  if (!rows.length) throw Error('组间分布表至少需要一个观测行。');
  if (rows.length > MAX_INTERACTIVE_ROWS) {
    throw Error('观测行数超过 ' + MAX_INTERACTIVE_ROWS + ' 个交互图表上限；数据未被截断。');
  }
  const paired = options.paired ?? false;
  if (typeof paired !== 'boolean') throw Error('paired 必须是布尔值。');
  const format = options.format ?? 'auto';
  if (!['auto', 'wide', 'long'].includes(format)) throw Error('组间分布 format 必须为 auto、wide 或 long。');
  const mapping = options.columns ?? {};
  const normalized = new Map(header.map((name, index) => [cleanHeader(name), index]));
  const hasLongMapping = ['sample', 'group', 'value'].every((key) => mapping[key] != null);
  const looksLong = hasLongMapping ||
    (['sample', 'sampleid', 'subject', 'subjectid'].some((key) => normalized.has(key)) &&
     ['group', 'condition', 'treatment'].some((key) => normalized.has(key)) &&
     ['value', 'measurement', 'response'].some((key) => normalized.has(key)));
  const isLong = format === 'long' || (format === 'auto' && looksLong);

  if (isLong) {
    const sampleIndex = resolveColumn(header, mapping.sample, ['sample', 'sampleid', 'subject', 'subjectid'], 'sample');
    const groupIndex = resolveColumn(header, mapping.group, ['group', 'condition', 'treatment'], 'group');
    const valueIndex = resolveColumn(header, mapping.value, ['value', 'measurement', 'response'], 'value');
    const groups = [];
    const subjects = [];
    const groupSet = new Set();
    const subjectSet = new Set();
    const valuesBySubject = new Map();
    const distributionsByGroup = new Map();
    const idsByGroup = new Map();
    let explicitMissing = 0;
    for (let rowIndex = 0; rowIndex < rows.length; rowIndex++) {
      const row = rows[rowIndex];
      const sample = String(row[sampleIndex] ?? '');
      const group = nonempty(row[groupIndex]);
      if (!sample.trim()) throw Error('组间分布表第 ' + (rowIndex + 2) + ' 行 sample 为空。')
      if (!group) throw Error('组间分布表第 ' + (rowIndex + 2) + ' 行 group 为空。');
      if (!groupSet.has(group)) {
        if (groups.length >= MAX_GROUPS) throw Error('组数超过 ' + MAX_GROUPS + ' 个浏览器图表上限。');
        groupSet.add(group);
        groups.push(group);
        distributionsByGroup.set(group, []);
        idsByGroup.set(group, []);
      }
      if (!subjectSet.has(sample)) {
        subjectSet.add(sample);
        subjects.push(sample);
      }
      let byGroup = valuesBySubject.get(sample);
      if (!byGroup) {
        byGroup = new Map();
        valuesBySubject.set(sample, byGroup);
      }
      if (byGroup.has(group)) {
        throw Error('sample/group 组合重复：' + sample + ' / ' + group + '；不会自动合并或平均。');
      }
      const value = numeric(row[valueIndex], {
        allowMissing: true,
        label: '组间分布表第 ' + (rowIndex + 2) + ' 行 value',
      });
      if (value == null) explicitMissing++;
      byGroup.set(group, value);
      distributionsByGroup.get(group).push(value);
      idsByGroup.get(group).push(sample);
    }

    if (!paired) {
      for (const [sample, byGroup] of valuesBySubject) {
        if (byGroup.size > 1) {
          throw Error('非配对长表中的 sample ID 必须唯一；重复 ID ' + sample + ' 出现在多个组。请启用 paired 或使用唯一 sample ID。');
        }
      }
      const distributions = groups.map((group) => distributionsByGroup.get(group));
      const observationIdsByGroup = groups.map((group) => idsByGroup.get(group));
      const missingCells = explicitMissing;
      const validCounts = distributions.map((values) => values.reduce((count, value) => count + (value == null ? 0 : 1), 0));
      const warnings = [];
      if (missingCells) warnings.push(missingCells + ' 个观测值缺失；保留为 null。');
      return {
        sampleIds: groups,
        distributions,
        design: groups.map((group) => ({ run: group, sample: group, group, exclude: false })),
        paired,
        observationIds: rows.map((row) => String(row[sampleIndex] ?? '')),
        observationIdsByGroup,
        validCounts,
        missingCells,
        format: 'long',
        warnings,
      };
    }

    let absentPairs = 0;
    const distributions = groups.map((group) => subjects.map((sample) => {
      const byGroup = valuesBySubject.get(sample);
      if (!byGroup.has(group)) absentPairs++;
      return byGroup.get(group) ?? null;
    }));
    const missingCells = explicitMissing + absentPairs;
    const validCounts = distributions.map((values) => values.reduce((count, value) => count + (value == null ? 0 : 1), 0));
    const warnings = [];
    if (missingCells) warnings.push(missingCells + ' 个配对观测缺失或为空；按 sample ID 对齐并保留为 null。');
    return {
      sampleIds: groups,
      distributions,
      design: groups.map((group) => ({ run: group, sample: group, group, exclude: false })),
      paired,
      observationIds: subjects,
      validCounts,
      missingCells,
      format: 'long',
      warnings,
    };
  }

  const sampleIndex = options.sampleColumn != null
    ? resolveColumn(header, options.sampleColumn, [], 'sample')
    : (['sample', 'sampleid', 'subject', 'subjectid', 'observation', 'observationid', 'id']
      .map((name) => normalized.get(name)).find((index) => index !== undefined) ?? null);
  const groupColumns = header.map((_, index) => index).filter((index) => index !== sampleIndex);
  if (!groupColumns.length) throw Error('组间分布表至少需要一个组别数值列。');
  if (groupColumns.length > MAX_GROUPS) throw Error('组数超过 ' + MAX_GROUPS + ' 个浏览器图表上限。');
  if (rows.length * groupColumns.length > LIMITS.cells) throw Error('组间分布表数值单元超过浏览器版上限。');
  const observationIds = sampleIndex == null
    ? rows.map((_, index) => index + 1)
    : validateUniqueIds(rows.map((row) => row[sampleIndex]), '组间分布表');
  let missingCells = 0;
  const distributions = groupColumns.map((columnIndex) => rows.map((row, rowIndex) => {
    const value = numeric(row[columnIndex], {
      allowMissing: true,
      label: '组间分布表第 ' + (rowIndex + 2) + ' 行／' + header[columnIndex],
    });
    if (value == null) missingCells++;
    return value;
  }));
  const groups = groupColumns.map((index) => header[index]);
  const design = groups.map((group) => ({ run: group, sample: group, group, exclude: false }));
  const validCounts = distributions.map((values) => values.reduce((count, value) => count + (value == null ? 0 : 1), 0));
  const warnings = [];
  if (missingCells) warnings.push(missingCells + ' 个观测值缺失；各组数组保留原始行位置和 null。');
  if (paired) warnings.push('配对关系按输入行顺序对应；解析器未推断或重排配对。');
  if (validCounts.some((count) => count === 0)) warnings.push('至少一组没有有效观测值。');
  return {
    sampleIds: groups,
    distributions,
    design,
    paired,
    observationIds,
    validCounts,
    missingCells,
    format: 'wide',
    warnings,
  };
}

function parseVolcano(text, options = {}) {
  const rowLimit = options.analysisTable ? LIMITS.features : MAX_INTERACTIVE_ROWS;
  const { header, rows } = parseRows(text, rowLimit + 1, '火山图表');
  if (!rows.length) throw Error('火山图表至少需要一个数据行。');
  if (rows.length > rowLimit) {
    throw Error('火山图数据行数超过 ' + rowLimit + ' 个交互图表上限；数据未被截断。');
  }
  const mapping = options.columns ?? {};
  const metric = options.metric ?? (mapping.PValue && !mapping.FDR ? 'PValue' : 'FDR');
  if (!['FDR', 'PValue'].includes(metric)) throw Error('火山图 metric 必须为 FDR 或 PValue。');
  const idIndex = resolveColumn(header, mapping.id, plotColumns.id, '特征 ID', 0);
  const logFCIndex = resolveColumn(header, mapping.logFC, plotColumns.logFC, 'log2FC');
  const pIndex = resolveColumn(header, mapping[metric] ?? (metric === 'FDR' ? mapping.adjustedP : undefined), plotColumns[metric], metric);
  const ids = validateUniqueIds(rows.map((row) => row[idIndex]), '火山图表');
  const alternate = metric === 'FDR' ? 'PValue' : 'FDR';
  const alternateIndex = options.analysisTable ? header.indexOf(alternate) : -1;
  const statusIndex = header.indexOf('status');
  let omitted = 0;
  const differential = rows.map((row, rowIndex) => {
    const id = ids[rowIndex];
    const allowMissing = Boolean(options.analysisTable);
    const logFC = numeric(row[logFCIndex], { allowMissing, label: '火山图第 ' + (rowIndex + 2) + ' 行 log2FC' });
    const pValue = numeric(row[pIndex], { allowMissing, label: '火山图第 ' + (rowIndex + 2) + ' 行 ' + metric });
    if (pValue < 0 || pValue > 1) throw Error('火山图第 ' + (rowIndex + 2) + ' 行 ' + metric + ' 必须在 0 到 1 之间。');
    if (logFC == null || pValue == null) omitted++;
    const point = { id, logFC, [metric]: pValue, status: options.analysisTable && statusIndex >= 0 ? row[statusIndex] : 'tested' };
    if (alternateIndex >= 0 && alternateIndex !== pIndex) point[alternate] = numeric(row[alternateIndex], {label: alternate});
    return point;
  });
  const warnings = options.analysisTable ? ['全表 ' + rows.length + ' 行；可绘 ' + (rows.length - omitted) + ' 行；缺少效应量或所选显著性值 ' + omitted + ' 行。'] : [];
  return { differential, metric, warnings };
}

function parseEnrichment(text, options = {}) {
  const { header, rows } = parseRows(text, MAX_INTERACTIVE_ROWS + 1, '富集表');
  if (!rows.length) throw Error('富集表至少需要一个数据行。');
  if (rows.length > MAX_INTERACTIVE_ROWS) {
    throw Error('富集表数据行数超过 ' + MAX_INTERACTIVE_ROWS + ' 个交互图表上限；数据未被截断。');
  }
  const mapping = options.columns ?? {};
  const termIndex = resolveColumn(header, mapping.term, plotColumns.term, 'term');
  const ratioIndex = resolveColumn(header, mapping.ratio, plotColumns.ratio, 'ratio');
  const countIndex = resolveColumn(header, mapping.count, plotColumns.count, 'count');
  const fdrIndex = resolveColumn(header, mapping.FDR, plotColumns.FDR, 'FDR');
  const output = rows.map((row, rowIndex) => {
    const term = String(row[termIndex] ?? '');
    if (!term.trim()) throw Error('富集表第 ' + (rowIndex + 2) + ' 行 term 为空。');
    const count = numeric(row[countIndex], { allowMissing: false, label: '富集表第 ' + (rowIndex + 2) + ' 行 count' });
    if (!Number.isSafeInteger(count) || count < 0) throw Error('富集表第 ' + (rowIndex + 2) + ' 行 count 必须是非负安全整数。');
    const rawRatio = String(row[ratioIndex] ?? '').trim();
    const fraction = /^(\d+)\s*\/\s*(\d+)$/.exec(rawRatio);
    let ratio;
    if (fraction) {
      const numerator = Number(fraction[1]);
      const denominator = Number(fraction[2]);
      if (!Number.isSafeInteger(numerator) || !Number.isSafeInteger(denominator) ||
          denominator <= 0 || numerator > denominator) {
        throw Error('富集表第 ' + (rowIndex + 2) + ' 行 GeneRatio 分数必须满足 0 ≤ 分子 ≤ 分母，且分母大于 0。');
      }
      if (numerator !== count) {
        throw Error('富集表第 ' + (rowIndex + 2) + ' 行 GeneRatio 分子与 count 不一致。');
      }
      ratio = numerator / denominator;
    } else {
      ratio = numeric(rawRatio, { allowMissing: false, label: '富集表第 ' + (rowIndex + 2) + ' 行 ratio' });
    }
    if (ratio < 0 || ratio > 1) throw Error('富集表第 ' + (rowIndex + 2) + ' 行 ratio 必须在 0 到 1 之间。');
    const FDR = numeric(row[fdrIndex], { allowMissing: false, label: '富集表第 ' + (rowIndex + 2) + ' 行 FDR' });
    if (FDR < 0 || FDR > 1) throw Error('富集表第 ' + (rowIndex + 2) + ' 行 FDR 必须在 0 到 1 之间。');
    return { term, ratio, count, FDR };
  });
  return { rows: output, warnings: [] };
}

function example(text, groupText = '') {
  return { text, groupText };
}

function volcanoExampleText() {
  const rows = ['id,log2FC,adjusted_p'];
  const highlighted = new Map([
    [7, [2.35, 0.0002]],
    [19, [1.82, 0.001]],
    [42, [-2.45, 0.0004]],
    [63, [-1.76, 0.003]],
  ]);
  for (let index = 1; index <= 80; index++) {
    const generatedLogFC = Number((((index * 37) % 61 - 30) / 15).toFixed(2));
    const generatedFDR = Number((0.12 + ((index * 19) % 80) / 100).toFixed(3));
    const [logFC, FDR] = highlighted.get(index) ?? [generatedLogFC, generatedFDR];
    rows.push('DEMO_GENE_' + index + ',' + logFC + ',' + FDR);
  }
  return rows.join('\n') + '\n';
}

export function plotExample(kind) {
  // Synthetic group means and within-group variation for three groups of four.
  const groupMeans = [[10, 6, 7], [5, 10, 7], [8, 6, 10], [12, 8, 6],
    [4, 6, 9], [7, 11, 5], [9, 7, 11], [6, 9, 4]];
  const matrix = groupMeans.map((means, feature) => {
    const values = means.flatMap((mean, group) =>
      Array.from({length: 4}, (_, replicate) => {
        const variation = 0.7 * Math.sin((feature + 1) * (replicate + 1) + group)
          + 0.35 * Math.cos(feature + 2 * replicate - group);
        return (mean + variation).toFixed(2);
      }));
    return ['Gene_' + String.fromCharCode(65 + feature), ...values];
  });
  const sampleIds = [
    'G1_1', 'G1_2', 'G1_3', 'G1_4',
    'G2_1', 'G2_2', 'G2_3', 'G2_4',
    'G3_1', 'G3_2', 'G3_3', 'G3_4',
  ];
  const groupText = 'sample,group\n' + sampleIds.map((sample, index) =>
    sample + ',Group ' + (Math.floor(index / 4) + 1),
  ).join('\n') + '\n';
  const matrixText = 'feature_id,' + sampleIds.join(',') + '\n' +
    matrix.map((row) => row.join(',')).join('\n') + '\n';

  switch (kind) {
    case 'scatter':
      return example('id,x,y\nA,0.15,0.31\nB,0.24,0.18\nC,0.35,0.52\nD,0.44,0.38\nE,0.51,0.65\nF,0.56,0.57\nG,0.64,0.72\nH,0.72,0.66\nI,0.81,0.87\nJ,0.89,0.79\n');
    case 'groups':
      return example(
        'sample,Group 1,Group 2\nG1_1,10,12\nG1_2,11,13\nG1_3,9,15\nG1_4,12,14\n',
      );
    case 'correlation':
    case 'pca':
    case 'expression':
      return example(matrixText, groupText);
    case 'volcano':
      return example(volcanoExampleText());
    case 'enrichment':
      return example(
        'term,ratio,count,FDR\nSynaptic signaling,0.22,11,0.003\nMitochondrial transport,0.14,7,0.021\nRNA processing,0.08,4,0.19\nMetabolic process,0.18,9,0.047\n',
      );
    default:
      throw Error('未知图表类型：' + String(kind));
  }
}

export function parsePlotData(kind, text, groupText = '', options = {}) {
  switch (kind) {
    case 'scatter':
      return parseScatter(text, options);
    case 'groups':
      return parseGroups(text, options);
    case 'correlation': {
      const data = parseMatrix(text, options);
      if (data.sampleIds.length < 2) throw Error('样本相关性至少需要两个样本。');
      const design = parseDesign(groupText, data.sampleIds, options);
      const method = options.method ?? 'pearson';
      if (!['pearson', 'spearman'].includes(method)) throw Error('相关性 method 必须为 pearson 或 spearman。');
      const operationCount = data.matrix.length * data.sampleIds.length * (data.sampleIds.length + 1) / 2;
      const hardCap = method === 'spearman' ? MAX_SPEARMAN_OPERATIONS : MAX_CORRELATION_OPERATIONS;
      const requestedCap = Number.isSafeInteger(options.maxCorrelationOperations) && options.maxCorrelationOperations > 0
        ? Math.min(options.maxCorrelationOperations, hardCap)
        : hardCap;
      if (operationCount > requestedCap) {
        throw Error('相关性计算量超过浏览器交互上限（约 ' + requestedCap.toLocaleString() + ' 次成对特征计算）；请减少特征数或样本数。');
      }
      return {
        ...data,
        design,
        method,
        correlation: sampleCorrelation(data.matrix, data.sampleIds.length, method),
        warnings: warningsForMatrix(data, 'correlation'),
      };
    }
    case 'pca': {
      const data = parseMatrix(text, options);
      const design = parseDesign(groupText, data.sampleIds, options);
      const calculated = calculatePca(data, options);
      return {
        ...data,
        ...calculated,
        design,
        warnings: warningsForMatrix(data, 'pca'),
      };
    }
    case 'expression': {
      const data = parseMatrix(text, options);
      const design = parseDesign(groupText, data.sampleIds, options);
      return { ...data, design, warnings: warningsForMatrix(data, 'expression') };
    }
    case 'volcano':
      return parseVolcano(text, options);
    case 'enrichment':
      return parseEnrichment(text, options);
    default:
      throw Error('未知图表类型：' + String(kind));
  }
}

