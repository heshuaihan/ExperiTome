const DEFAULT_MAX_BYTES = 64 * 1024 * 1024;
import {gunzipStream} from './gzip-stream.mjs';
const MAX_TAG_LENGTH = 64 * 1024;
const MAX_ELEMENT_DEPTH = 64;
const PROGRESS_BYTES = 256 * 1024;

const MS_LEVEL = 'MS:1000511';
const SCAN_TIME = 'MS:1000016';
const TIC = 'MS:1000285';
const BPC = 'MS:1000505';
const QC_ACCESSIONS = new Set([MS_LEVEL, SCAN_TIME, TIC, BPC]);
const MINUTES_PER_UNIT = new Map([['UO:0000031', 1], ['UO:0000010', 1 / 60]]);
const INTENSITY_UNITS = new Map([
  ['MS:1000131', '检测器计数'],
  ['MS:1000132', '基峰百分比'],
  ['MS:1000814', '计数/秒'],
  ['MS:1000905', '基峰百分比 × 100'],
  ['UO:0000269', '吸光度单位'],
]);

function numericValue(value) {
  const trimmed = value?.trim();
  if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[Ee][+-]?\d+)?$/.test(trimmed ?? '')) return null;
  const number = Number(trimmed);
  return Number.isFinite(number) ? number : null;
}

function scanMinute(parameter) {
  const value = numericValue(parameter?.value);
  const scale = MINUTES_PER_UNIT.get(parameter?.unitAccession);
  return value === null || scale === undefined ? null : value * scale;
}

function decodeAttribute(value) {
  const named = { amp: '&', apos: "'", quot: '"', lt: '<', gt: '>' };
  return value.replace(/&(#x[\da-fA-F]+|#\d+|amp|apos|quot|lt|gt);/g, (_, entity) => {
    if (entity[0] !== '#') return named[entity];
    const code = entity[1] === 'x' ? Number.parseInt(entity.slice(2), 16) : Number(entity.slice(1));
    if (code > 0x10ffff || (code >= 0xd800 && code <= 0xdfff) || code === 0) {
      throw new Error('mzML XML 含有无效的字符引用。');
    }
    return String.fromCodePoint(code);
  });
}

function readAttributes(text) {
  const attributes = Object.create(null);
  const pattern = /\s+([A-Za-z_][\w.:-]*)\s*=\s*(?:"([^"]*)"|'([^']*)')/y;
  let offset = 0;
  while (pattern.test(text)) {
    const end = pattern.lastIndex;
    pattern.lastIndex = offset;
    const [, key, doubleQuoted, singleQuoted] = pattern.exec(text);
    if (Object.hasOwn(attributes, key)) throw new Error('mzML XML 含有重复属性。');
    attributes[key] = decodeAttribute(doubleQuoted ?? singleQuoted);
    offset = end;
  }
  if (text.slice(offset).trim()) throw new Error('mzML XML 属性格式不正确。');
  return attributes;
}

// Tokenize markup across stream chunks and discard element text (including peak arrays).
function makeXmlScanner(onOpen, onClose, onText) {
  let pending = '';
  let delimiter = '';
  const markers = [['<!--', '-->'], ['<?', '?>'], ['<![CDATA[', ']]>']];
  const tagEnd = /(?:[^"'<>]|"[^"<]*"|'[^'<]*')*>/y;

  function consume(chunk) {
    const text = pending + chunk;
    pending = '';
    let offset = 0;
    while (offset < text.length) {
      if (delimiter) {
        const end = text.indexOf(delimiter, offset);
        if (end === -1) {
          pending = text.slice(Math.max(offset, text.length - delimiter.length + 1));
          return;
        }
        offset = end + delimiter.length;
        delimiter = '';
        continue;
      }

      const start = text.indexOf('<', offset);
      if (start === -1) {
        onText(text.slice(offset));
        return;
      }
      if (start > offset) onText(text.slice(offset, start));
      if (text[start + 1] === '!' || text[start + 1] === '?') {
        const marker = markers.find(([opening]) => text.startsWith(opening, start));
        if (marker) {
          offset = start + marker[0].length;
          delimiter = marker[1];
          continue;
        }
        const remainder = text.slice(start);
        if (markers.some(([opening]) => opening.startsWith(remainder))) {
          pending = remainder;
          return;
        }
        throw new Error('mzML XML 含有不受支持的声明。');
      }

      tagEnd.lastIndex = start + 1;
      const match = tagEnd.exec(text);
      if (!match) {
        const remainder = text.slice(start);
        if (remainder.length > MAX_TAG_LENGTH) throw new Error('mzML XML 标签过长或格式不正确。');
        pending = remainder;
        return;
      }
      if (match[0].length > MAX_TAG_LENGTH) throw new Error('mzML XML 标签过长。');
      const tag = match[0].slice(0, -1);
      offset = tagEnd.lastIndex;

      const close = /^\/([A-Za-z_][\w.:-]*)\s*$/.exec(tag);
      if (close) {
        onClose(close[1]);
        continue;
      }
      const open = /^([A-Za-z_][\w.:-]*)(?=[\s/]|$)/.exec(tag);
      if (!open) throw new Error('mzML XML 标签格式不正确。');
      const name = open[1];
      const selfClosing = tag.endsWith('/');
      onOpen(name, readAttributes(tag.slice(name.length, selfClosing ? -1 : undefined)));
      if (selfClosing) onClose(name);
    }
  }

  return {
    consume,
    finish() {
      if (pending || delimiter) throw new Error('mzML XML 在标签或声明中途结束。');
    },
  };
}

function makeSpectrumReader() {
  const stack = [];
  const groups = new Map();
  const spectra = [];
  let root;
  let sawMzml = false;
  let sawRun = false;
  let declaredSpectra = null;
  let group;
  let spectrum;
  let scan;

  function onOpen(qualifiedName, attributes) {
    const name = qualifiedName.split(':').at(-1);
    const depth = stack.length;
    const parent = stack[depth - 1]?.name;
    const grandparent = stack[depth - 2]?.name;
    const greatGrandparent = stack[depth - 3]?.name;
    if (!depth) {
      if (root || !['mzML', 'indexedmzML'].includes(name)) {
        throw new Error('未找到 mzML 或 indexedmzML 文档根元素。');
      }
      root = name;
    }
    if (depth >= MAX_ELEMENT_DEPTH) throw new Error('mzML XML 元素嵌套过深。');
    stack.push({ name, qualifiedName });
    if (name === 'mzML' && (depth === 0 || (depth === 1 && root === 'indexedmzML'))) sawMzml = true;
    if (name === 'run' && parent === 'mzML') sawRun = true;

    if (name === 'referenceableParamGroup' && parent === 'referenceableParamGroupList' && grandparent === 'mzML') {
      group = { depth: stack.length, id: attributes.id, parameters: new Map() };
    } else if (name === 'spectrumList' && parent === 'run' && grandparent === 'mzML') {
      declaredSpectra = numericValue(attributes.count);
    } else if (name === 'spectrum' && parent === 'spectrumList' && grandparent === 'run' && greatGrandparent === 'mzML') {
      spectrum = { depth: stack.length, minute: null, parameters: new Map() };
    } else if (name === 'scan' && spectrum?.depth === depth - 1 && parent === 'scanList') {
      scan = { depth: stack.length, parameters: new Map() };
    }

    const holder = [group, spectrum, scan].find(item => item?.depth === depth);
    if (!holder) return;
    if (name === 'cvParam' && QC_ACCESSIONS.has(attributes.accession)) {
      holder.parameters.set(attributes.accession, attributes);
    } else if (name === 'referenceableParamGroupRef') {
      for (const [accession, parameter] of groups.get(attributes.ref) ?? []) {
        if (!holder.parameters.has(accession)) holder.parameters.set(accession, parameter);
      }
    }
  }

  function onClose(qualifiedName) {
    const depth = stack.length;
    if (stack.pop()?.qualifiedName !== qualifiedName) throw new Error('mzML XML 起始标签与结束标签不匹配。');
    if (scan?.depth === depth) {
      // A spectrum can contain multiple scans. Use its first usable scan start time.
      spectrum.minute ??= scanMinute(scan.parameters.get(SCAN_TIME));
      scan = undefined;
    }
    if (group?.depth === depth) {
      if (group.id && group.parameters.size) groups.set(group.id, group.parameters);
      group = undefined;
    }
    if (spectrum?.depth === depth) {
      const level = numericValue(spectrum.parameters.get(MS_LEVEL)?.value);
      spectra.push({
        level: Number.isSafeInteger(level) && level > 0 ? level : null,
        minute: spectrum.minute,
        tic: spectrum.parameters.get(TIC),
        bpc: spectrum.parameters.get(BPC),
      });
      spectrum = undefined;
    }
  }

  function onText(text) {
    if (!stack.length && text.trim()) throw new Error('mzML XML 根元素之外含有文字。');
  }

  const scanner = makeXmlScanner(onOpen, onClose, onText);
  return {
    consume: scanner.consume,
    spectra,
    get declaredSpectra() { return declaredSpectra; },
    finish() {
      scanner.finish();
      if (!sawMzml || !sawRun || stack.length) throw new Error('mzML XML 不完整或缺少 run 元素。');
    },
  };
}

function compareLevels(left, right) {
  return (left ?? Infinity) - (right ?? Infinity);
}

function intensitySeries(spectra, key, label, scope, notes) {
  const byLevel = new Map();
  for (const spectrum of spectra) {
    const parameter = spectrum[key];
    const y = numericValue(parameter?.value);
    if (y === null || spectrum.minute === null) continue;
    if (!byLevel.has(spectrum.level)) byLevel.set(spectrum.level, { points: [], units: new Set() });
    const { points, units } = byLevel.get(spectrum.level);
    points.push({ x: spectrum.minute, y });
    units.add(parameter.unitAccession || parameter.unitName || '');
  }

  if (!byLevel.size) {
    if (spectra.length) notes.push(label + ' 缺少有效的扫描时间或强度，未生成曲线。');
    return null;
  }
  const level = [...byLevel.keys()].sort(compareLevels)[0];
  const description = level === null ? 'MS 级别未知' : 'MS' + level;
  const { points, units } = byLevel.get(level);
  if (units.size > 1) {
    notes.push(label + ' 在 ' + description + ' 谱图中使用了不一致的强度单位，未合并成曲线。');
    return null;
  }
  if (level !== 1) notes.push(label + ' 缺少可绘制的 MS1 数据，显示 ' + description + ' 谱图。');
  const [unit] = units;
  const unitLabel = INTENSITY_UNITS.get(unit) ?? (unit || '原文件未标单位');

  return {
    key,
    label: description + ' ' + label + (scope === 'prefix' ? '（文件前缀）' : ''),
    xLabel: '扫描起始时间（min）',
    yLabel: label + '（' + unitLabel + '）',
    points: points.sort((a, b) => a.x - b.x),
  };
}

function buildSummary(file, parsed, truncated, bytesScanned, maxBytes, gzip) {
  const scope = truncated ? 'prefix' : 'full';
  const spectra = parsed.spectra;
  const levels = new Map();
  let firstScanMinute = Infinity;
  let lastScanMinute = -Infinity;
  let times = 0;
  for (const spectrum of spectra) {
    levels.set(spectrum.level, (levels.get(spectrum.level) ?? 0) + 1);
    if (spectrum.minute === null) continue;
    times += 1;
    firstScanMinute = Math.min(firstScanMinute, spectrum.minute);
    lastScanMinute = Math.max(lastScanMinute, spectrum.minute);
  }
  if (!times) {
    firstScanMinute = null;
    lastScanMinute = null;
  }
  const coverage = {
    scope, bytesScanned, maxBytes, byteBasis: 'mzML XML',
    spectraScanned: spectra.length, firstScanMinute, lastScanMinute,
  };
  const metrics = [
    { key: truncated ? '前缀内已扫描谱图' : '已扫描谱图', value: spectra.length, unit: '张' },
    { key: 'MS1 谱图', value: levels.get(1) ?? 0, unit: '张' },
    { key: 'MS2 谱图', value: levels.get(2) ?? 0, unit: '张' },
  ];
  for (const level of [...levels.keys()].sort(compareLevels)) {
    if (level === 1 || level === 2) continue;
    metrics.push({ key: level === null ? 'MS 级别未知的谱图' : 'MS' + level + ' 谱图', value: levels.get(level), unit: '张' });
  }
  if (times) {
    metrics.push({ key: '最早扫描起始时间', value: firstScanMinute, unit: 'min' });
    metrics.push({ key: '最晚扫描起始时间', value: lastScanMinute, unit: 'min' });
  }

  const byteDescription = gzip ? '解压后的 mzML XML' : 'mzML XML';
  const notes = [];
  if (truncated) {
    const extent = times
      ? '已观测扫描起始时间为 ' + firstScanMinute.toPrecision(6) + ' 至 ' + lastScanMinute.toPrecision(6) + ' min。'
      : '此前缀中没有单位可识别的扫描起始时间。';
    notes.push('达到读取上限，仅统计' + byteDescription + '的前 ' + bytesScanned.toLocaleString('zh-CN') +
      ' 字节内完整结束的 ' + spectra.length.toLocaleString('zh-CN') + ' 张谱图。' + extent);
  } else {
    notes.push('已扫描完整的' + byteDescription + '，共 ' + bytesScanned.toLocaleString('zh-CN') + ' 字节。');
  }
  if (!spectra.length) notes.push(truncated ? '此前缀内没有完整谱图。' : '文件中没有谱图。');
  if (!truncated && parsed.declaredSpectra !== null && parsed.declaredSpectra !== spectra.length) {
    notes.push('文件声明 ' + parsed.declaredSpectra + ' 张谱图，实际读取 ' + spectra.length + ' 张。');
  }
  if (times < spectra.length) {
    notes.push((spectra.length - times).toLocaleString('zh-CN') + ' 张谱图缺少有效扫描起始时间或秒/分钟单位。');
  }
  const series = [
    intensitySeries(spectra, 'tic', 'TIC', scope, notes),
    intensitySeries(spectra, 'bpc', 'BPC', scope, notes),
  ].filter(Boolean);
  notes.push('曲线取自谱图元数据。只绘制时间和强度有效的点，保留明确记录的零值。');
  return { kind: 'mzml', label: file.name, coverage, metrics, series, notes };
}

function throwIfAborted(signal) {
  if (signal?.aborted) throw new DOMException('读取已取消。', 'AbortError');
}

// maxBytes and progress refer to XML bytes, after gzip decompression when applicable.
export async function summarizeMzmlFile(file, { signal, maxBytes = DEFAULT_MAX_BYTES, onProgress } = {}) {
  throwIfAborted(signal);
  if (typeof file?.name !== 'string' || !/\.mzml(?:\.gz)?$/i.test(file.name) ||
      typeof file.stream !== 'function' || typeof file.slice !== 'function') {
    throw new TypeError('请选择 .mzML 或 .mzML.gz 文件。');
  }
  if (!Number.isSafeInteger(maxBytes) || maxBytes < 1) throw new RangeError('mzML 读取上限须为正整数。');
  if (!file.size) throw new Error('所选 mzML 文件为空。');

  const gzip = /\.gz$/i.test(file.name);
  const stream = gzip
    ? gunzipStream(file)
    : file.slice(0, maxBytes).stream();
  const reader = stream.getReader();
  const stopReading = () => { void reader.cancel().catch(() => {}); };
  signal?.addEventListener('abort', stopReading, { once: true });

  const parsed = makeSpectrumReader();
  const decoder = new TextDecoder('utf-8', { fatal: true });
  let truncated = !gzip && file.size > maxBytes;
  let bytesScanned = 0;
  let lastProgress = 0;
  let lastYield = performance.now();
  const progress = () => onProgress?.({ bytesScanned, maxBytes, spectraScanned: parsed.spectra.length });

  try {
    progress();
    throwIfAborted(signal);
    while (true) {
      let next;
      try {
        next = await reader.read();
      } catch (error) {
        throwIfAborted(signal);
        if (gzip) throw new Error('无法解压 .mzML.gz，文件可能不完整或格式不正确。', { cause: error });
        throw error;
      }
      throwIfAborted(signal);
      if (next.done) break;

      const remaining = maxBytes - bytesScanned;
      const used = Math.min(next.value.byteLength, remaining);
      parsed.consume(decoder.decode(next.value.subarray(0, used), { stream: true }));
      bytesScanned += used;
      if (bytesScanned - lastProgress >= PROGRESS_BYTES) {
        progress();
        lastProgress = bytesScanned;
        throwIfAborted(signal);
      }
      if (next.value.byteLength > remaining) {
        truncated = true;
        break;
      }
      if (!gzip && bytesScanned >= maxBytes) break;
      if (performance.now() - lastYield >= 32) {
        await new Promise(resolve => setTimeout(resolve, 0));
        throwIfAborted(signal);
        lastYield = performance.now();
      }
    }
    if (!truncated) {
      parsed.consume(decoder.decode());
      parsed.finish();
    }
    if (bytesScanned !== lastProgress) progress();
    throwIfAborted(signal);
    return buildSummary(file, parsed, truncated, bytesScanned, maxBytes, gzip);
  } finally {
    signal?.removeEventListener('abort', stopReading);
    stopReading();
    reader.releaseLock();
  }
}
