// SPDX-License-Identifier: MIT
import {delimitedRows} from './core.mjs';
import {crc32} from './export.mjs';

const textLimit = 16 * 1024 * 1024;
const archiveLimit = 64 * 1024 * 1024;
const directoryLimit = 4 * 1024 * 1024;
const utf8 = new TextDecoder();
const supported = 'FastQC (fastqc_data.txt or .zip), fastp JSON, samtools flagstat (text, TSV or JSON), samtools coverage TSV with headers, STAR Log.final.out, featureCounts .summary, Rsubread mapping/assignment exports, the RNA QC sample_summary.csv, and compatible chromosome, depth histogram, or windowed coverage CSVs';
const unsupported = () => new Error('Unrecognized sequencing QC report. Supported formats: ' + supported + '.');

function report(kind, label, notes) {
  return {kind, label, metrics: [], series: [], notes};
}

function metric(result, key, value, unit = '') {
  if (value !== undefined) result.metrics.push({key, value: value ?? 'Unavailable', unit});
}

function addSeries(result, key, label, xLabel, yLabel, points) {
  const available = points.filter(point => Number.isFinite(point.y));
  if (available.length) result.series.push({key, label, xLabel, yLabel, points: available});
}

const basename = value => String(value).split(/[\\/]/).pop().trim();
const isMissing = value => value == null || /^(?:|N\/?A|NaN|null)$/i.test(String(value).trim());

function number(value, label, {integer = false, max = Number.MAX_SAFE_INTEGER, min = 0} = {}) {
  if (isMissing(value)) return null;
  const text = String(value).trim();
  const parsed = Number(text);
  if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/.test(text) ||
      !Number.isFinite(parsed) || parsed < min || parsed > max ||
      (integer && !Number.isSafeInteger(parsed))) {
    throw new Error('Invalid value in ' + label + '.');
  }
  return parsed;
}

function numericMetric(result, fields, field, key, unit, options) {
  if (fields[field] !== undefined) metric(result, key, number(fields[field], key, options), unit);
}

const count = {integer: true};
const percent = {max: 100};
const fraction = {max: 1};

function ratio(numerator, denominator) {
  return numerator == null || !(denominator > 0) ? null : 100 * numerator / denominator;
}

function requireNumber(value, label, options) {
  const parsed = number(value, label, options);
  if (parsed === null) throw new Error('Missing value in ' + label + '.');
  return parsed;
}

async function readBytes(file, start, end, signal) {
  signal?.throwIfAborted();
  const bytes = new Uint8Array(await file.slice(start, end).arrayBuffer());
  signal?.throwIfAborted();
  if (bytes.length !== end - start) throw new Error('The selected file changed or ended early.');
  return bytes;
}

function zipView(bytes) {
  const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  return {word: offset => view.getUint16(offset, true), dword: offset => view.getUint32(offset, true)};
}

function zipError() {
  return new Error('Invalid or unsupported FastQC ZIP layout. Extract and select fastqc_data.txt instead.');
}

async function fastqcDirectory(file, signal) {
  if (file.size < 22 || file.size > archiveLimit) throw zipError();
  const tailStart = Math.max(0, file.size - 65_557);
  const tail = await readBytes(file, tailStart, file.size, signal);
  const {word, dword} = zipView(tail);
  for (let index = tail.length - 22; index >= 0; index -= 1) {
    if (dword(index) !== 0x06054b50 || index + 22 + word(index + 20) !== tail.length) continue;
    const entryCount = word(index + 10);
    const size = dword(index + 12);
    const start = dword(index + 16);
    if (word(index + 4) !== 0 || word(index + 6) !== 0 ||
        word(index + 8) !== entryCount || entryCount === 0 || entryCount === 0xffff ||
        size > directoryLimit || start + size !== tailStart + index) throw zipError();
    return {entryCount, start, bytes: await readBytes(file, start, start + size, signal)};
  }
  throw zipError();
}

function findFastqcEntry({entryCount, start, bytes}) {
  const {word, dword} = zipView(bytes);
  let offset = 0;
  let entry;
  for (let index = 0; index < entryCount; index += 1) {
    if (offset + 46 > bytes.length || dword(offset) !== 0x02014b50) throw zipError();
    const nameLength = word(offset + 28);
    const nameEnd = offset + 46 + nameLength;
    const next = nameEnd + word(offset + 30) + word(offset + 32);
    if (!nameLength || next > bytes.length || word(offset + 34) !== 0) throw zipError();

    const nameBytes = bytes.subarray(offset + 46, nameEnd);
    const path = utf8.decode(nameBytes).split('/');
    if (path.at(-1) === 'fastqc_data.txt') {
      if (entry || path.some(part => !part || part === '.' || part === '..' || /[\\:\u0000]/.test(part))) {
        throw zipError();
      }
      entry = {
        nameBytes,
        flags: word(offset + 8),
        method: word(offset + 10),
        crc: dword(offset + 16),
        compressed: dword(offset + 20),
        expanded: dword(offset + 24),
        offset: dword(offset + 42),
      };
    }
    offset = next;
  }
  if (offset !== bytes.length || !entry || !entry.compressed || !entry.expanded ||
      entry.compressed > textLimit || entry.expanded > textLimit || entry.offset + 30 > start ||
      ![0, 8].includes(entry.method) || (entry.flags & ~0x080e) ||
      (entry.method === 0 && (entry.compressed !== entry.expanded || (entry.flags & 0x0006)))) {
    throw zipError();
  }
  return entry;
}

async function entryPayload(file, entry, directoryStart, signal) {
  const header = await readBytes(file, entry.offset, entry.offset + 30, signal);
  const {word, dword} = zipView(header);
  const {flags, method, crc, compressed, expanded, nameBytes} = entry;
  const nameStart = entry.offset + 30;
  const payloadStart = nameStart + word(26) + word(28);
  const payloadEnd = payloadStart + compressed;
  const hasDescriptor = Boolean(flags & 0x0008);
  if (dword(0) !== 0x04034b50 || word(6) !== flags || word(8) !== method ||
      word(26) !== nameBytes.length || payloadEnd + (hasDescriptor ? 12 : 0) > directoryStart ||
      [[14, crc], [18, compressed], [22, expanded]].some(([offset, expected]) =>
        dword(offset) !== expected && (!hasDescriptor || dword(offset) !== 0))) {
    throw zipError();
  }
  const localName = await readBytes(file, nameStart, nameStart + nameBytes.length, signal);
  if (!localName.every((value, index) => value === nameBytes[index])) throw zipError();
  if (hasDescriptor) {
    const descriptor = zipView(await readBytes(file, payloadEnd, Math.min(directoryStart, payloadEnd + 16), signal));
    if (descriptor.dword(0) !== crc || descriptor.dword(4) !== compressed || descriptor.dword(8) !== expanded) {
      if (payloadEnd + 16 > directoryStart || descriptor.dword(0) !== 0x08074b50 ||
          descriptor.dword(4) !== crc || descriptor.dword(8) !== compressed || descriptor.dword(12) !== expanded) {
        throw zipError();
      }
    }
  }
  return file.slice(payloadStart, payloadEnd);
}

async function inflateEntry(payload, length, signal) {
  let decoder;
  try {
    decoder = new DecompressionStream('deflate-raw');
  } catch {
    throw new Error('This browser cannot decompress FastQC ZIP files. Extract and select fastqc_data.txt instead.');
  }
  const reader = payload.stream().pipeThrough(decoder).getReader();
  const onAbort = () => reader.cancel().catch(() => {});
  const output = new Uint8Array(length);
  let written = 0;
  signal?.addEventListener('abort', onAbort, {once: true});
  try {
    signal?.throwIfAborted();
    while (true) {
      const {done, value} = await reader.read();
      signal?.throwIfAborted();
      if (done) break;
      if (written + value.length > output.length) throw zipError();
      output.set(value, written);
      written += value.length;
    }
    if (written !== output.length) throw zipError();
    return output;
  } catch (error) {
    if (signal?.aborted) throw signal.reason;
    throw new Error('Failed to decompress fastqc_data.txt. Check the FastQC ZIP or select the extracted text file.', {cause: error});
  } finally {
    signal?.removeEventListener('abort', onAbort);
    await reader.cancel().catch(() => {});
    reader.releaseLock();
  }
}

async function fastqcZip(file, signal) {
  const directory = await fastqcDirectory(file, signal);
  const entry = findFastqcEntry(directory);
  const payload = await entryPayload(file, entry, directory.start, signal);
  const contents = entry.method === 0
    ? await readBytes(payload, 0, entry.expanded, signal)
    : await inflateEntry(payload, entry.expanded, signal);
  if (crc32(contents) !== entry.crc) throw zipError();
  const result = parseFastqc(utf8.decode(contents).split(/\r?\n/), file.name);
  if (!result) throw zipError();
  return result;
}


function fastqcModules(lines) {
  if (!/^##FastQC\t\S/.test(lines[0])) return null;
  const modules = new Map();
  let active;
  for (const line of lines.slice(1)) {
    if (!line.trim()) continue;
    if (line === '>>END_MODULE' && active) {
      active = null;
    } else if (line.startsWith('>>')) {
      const [name, status] = line.slice(2).split('\t');
      if (active || !name || modules.has(name) || !/^(pass|warn|fail)$/i.test(status ?? '')) {
        throw new Error('Invalid FastQC module or status.');
      }
      active = {status: status.toLowerCase(), header: null, rows: []};
      modules.set(name, active);
    } else if (active && line.startsWith('#')) {
      const header = line.slice(1).split('\t');
      if (!active.header) active.header = header;
    } else if (active) {
      active.rows.push(line.split('\t'));
    } else {
      throw new Error('Unexpected content outside a FastQC module.');
    }
  }
  if (active || !modules.has('Basic Statistics')) throw new Error('Incomplete FastQC report.');
  return modules;
}

function fastqcSeries(result, modules, module, columns, xLabel, yLabel, options) {
  const data = modules.get(module);
  if (!data?.header) return;
  for (const column of columns) {
    const index = data.header.indexOf(column);
    if (index <= 0) continue;
    const showColumn = !['Count', '%N'].includes(column);
    const label = showColumn ? module + ' / ' + column : module;
    addSeries(result, module + ':' + column, label, xLabel, yLabel,
      data.rows.map(row => ({x: row[0], y: number(row[index], label, options)})));
  }
}

// FastQC module definitions: https://www.bioinformatics.babraham.ac.uk/projects/fastqc/Help/
function parseFastqc(lines, filename) {
  const modules = fastqcModules(lines);
  if (!modules) return null;
  const fields = Object.fromEntries(modules.get('Basic Statistics').rows);
  const result = report('fastqc', basename(fields.Filename || filename), [
    'Module statuses are reported by FastQC. Position and length bins retain their original labels.',
    'FastQC reports summary curves and distributions. Overall Q20 and Q30 percentages are unavailable from this export.',
  ]);
  result.checks = [...modules].map(([module, data]) => ({module, status: data.status}));
  metric(result, 'FastQC version', lines[0].split('\t')[1]);
  metric(result, 'Phred encoding', fields.Encoding);
  numericMetric(result, fields, 'Total Sequences', 'Total sequences', 'reads', count);
  numericMetric(result, fields, 'Sequences flagged as poor quality', 'Sequences flagged as poor quality', 'reads', count);
  numericMetric(result, fields, 'Filtered Sequences', 'Filtered sequences', 'reads', count);
  if (fields['Total Bases'] !== undefined) {
    const value = fields['Total Bases'].trim();
    const withUnit = value.match(/^(\d+(?:\.\d+)?)\s+([kMG]?bp)$/);
    if (withUnit) metric(result, 'Total bases (as reported)', Number(withUnit[1]), withUnit[2]);
    else numericMetric(result, fields, 'Total Bases', 'Total bases (as reported)', 'bp', count);
  } else {
    metric(result, 'Total bases (as reported)', null, 'bp');
  }
  metric(result, 'Sequence length range', fields['Sequence length'] ?? fields['Sequence Length'], 'bp');
  numericMetric(result, fields, 'Mean Length', 'Mean sequence length', 'bp');
  numericMetric(result, fields, 'Median Length', 'Median sequence length', 'bp');
  numericMetric(result, fields, '%GC', 'GC content', '%', percent);
  fastqcSeries(result, modules, 'Per base sequence quality', ['Mean', 'Median', 'Lower Quartile', 'Upper Quartile'],
    'Base position or bin', 'Phred score');
  fastqcSeries(result, modules, 'Per sequence quality scores', ['Count'], 'Mean read Phred score', 'Reads', count);
  fastqcSeries(result, modules, 'Per sequence GC content', ['Count'], 'GC content (%)', 'Distribution count');
  fastqcSeries(result, modules, 'Sequence Length Distribution', ['Count'], 'Read length (bp)', 'Reads', count);
  fastqcSeries(result, modules, 'Per base N content', ['N-Count', '%N'],
    'Base position or bin', 'N bases (%)', percent);
  const adapters = modules.get('Adapter Content')?.header?.slice(1) ?? [];
  fastqcSeries(result, modules, 'Adapter Content', adapters, 'Base position or bin', 'Adapter content (%)', percent);
  return result;
}

const flagstatCounts = [
  ['total', 'Total'], ['primary', 'Primary'], ['secondary', 'Secondary'],
  ['supplementary', 'Supplementary'], ['duplicates', 'Duplicates'],
  ['primary duplicates', 'Primary duplicates'], ['mapped', 'Mapped'], ['primary mapped', 'Primary mapped'],
  ['paired in sequencing', 'Paired in sequencing'], ['read1', 'Read 1'], ['read2', 'Read 2'],
  ['properly paired', 'Properly paired'], ['singletons', 'Singletons'],
  ['with itself and mate mapped', 'Both mates mapped'],
  ['with mate mapped to a different chr', 'Mate mapped to a different chromosome'],
  ['with mate mapped to a different chr (mapQ >= 5)', 'Mate mapped to a different chromosome (MAPQ ≥ 5)'],
];
const flagstatRates = [
  ['mapped', 'Mapped rate', 'total'],
  ['primary mapped', 'Primary mapped rate', 'primary'],
  ['properly paired', 'Properly paired rate', 'paired in sequencing'],
  ['singletons', 'Singleton rate', 'paired in sequencing'],
];

// Native JSON, default text and -O tsv: https://www.htslib.org/doc/samtools-flagstat.html
function flagstatReport(passed, failed, filename) {
  const result = report('samtools-flagstat', filename, [
    'Counts refer to alignment records and keep the SAM QC-passed and QC-failed groups separate. Each mate is counted as its own record.',
    'Mapped rates use all or primary records within each group. Properly paired and singleton rates use records flagged as paired within each group.',
  ]);
  const groups = [['QC-passed', passed], ['QC-failed', failed]];
  for (const [group, fields] of groups) {
    requireNumber(fields.total, group + ' total records', count);
    const counts = Object.create(null);
    for (const [rawKey, name] of flagstatCounts) {
      if (fields[rawKey] === undefined) continue;
      counts[rawKey] = requireNumber(fields[rawKey], group + ' ' + name, count);
      metric(result, group + ' ' + name, counts[rawKey], 'records');
    }
    for (const [rawKey, name, denominator] of flagstatRates) {
      const reported = fields[rawKey + ' %'];
      if (reported === undefined && counts[rawKey] === undefined) continue;
      const parsed = reported === undefined
        ? ratio(counts[rawKey], counts[denominator])
        : number(String(reported ?? '').trim().replace(/%$/, ''), group + ' ' + name, percent);
      metric(result, group + ' ' + name, parsed, '%');
    }
  }
  return result;
}

function parseFlagstatText(lines, filename) {
  const active = lines.filter(line => line.trim());
  const groupLabel = /\(QC-passed reads \+ QC-failed reads\)\s*$/;
  if (!groupLabel.test(active[0] ?? '')) return null;
  const groups = [Object.create(null), Object.create(null)];
  const tsv = active[0].includes('\t');
  for (const line of active) {
    const parsed = tsv ? line.split('\t') : line.trim().match(/^(\d+)\s+\+\s+(\d+)\s+(.+)$/)?.slice(1);
    if (!parsed || parsed.length !== 3) throw new Error('Malformed samtools flagstat row.');
    const [passed, failed, rawLabel] = parsed;
    const category = rawLabel.replace(groupLabel, '').trim();
    const withRates = tsv ? null : category.match(/^(mapped|primary mapped|properly paired|singletons) \(([^:]+):\s*([^)]+)\)$/);
    const key = (withRates?.[1] ?? category)
      .replace(/^in total$/, 'total')
      .replace(/\(mapQ\s*>=\s*5\)/, '(mapQ >= 5)');
    if (groups[0][key] !== undefined) throw new Error('Duplicate category in samtools flagstat report.');
    groups[0][key] = passed;
    groups[1][key] = failed;
    if (withRates) {
      groups[0][key + ' %'] = withRates[2];
      groups[1][key + ' %'] = withRates[3];
    }
  }
  return flagstatReport(...groups, filename);
}

const coverageHeader = ['#rname', 'startpos', 'endpos', 'numreads', 'covbases', 'coverage', 'meandepth', 'meanbaseq', 'meanmapq'];

// Tabular definitions: https://www.htslib.org/doc/samtools-coverage.html
function parseCoverage(text, filename) {
  if (!text.startsWith('#rname\t') && !text.startsWith('rname\t')) return null;
  const {header, rows} = delimitedRows(text, 20_000);
  if (header[0] === 'rname') header[0] = '#rname';
  const indexes = coverageHeader.map(column => header.indexOf(column));
  if (indexes.includes(-1) || !rows.length) throw new Error('Expected a samtools coverage table with all native headers.');
  const regions = rows.map(row => {
    const [name, start, end, reads, covered, breadth, depth, baseQuality, mapQuality] = indexes.map(index => row[index]);
    const first = requireNumber(start, 'coverage startpos', {...count, min: 1});
    const last = requireNumber(end, 'coverage endpos', {...count, min: first});
    const span = last - first + 1;
    if (!name.trim()) throw new Error('Missing reference name in samtools coverage.');
    return {
      name, first, last, span,
      reads: number(reads, 'numreads', count),
      covered: number(covered, 'covbases', {...count, max: span}),
      breadth: number(breadth, 'coverage', percent),
      depth: number(depth, 'meandepth'),
      baseQuality: number(baseQuality, 'meanbaseq'),
      mapQuality: number(mapQuality, 'meanmapq'),
    };
  });
  const result = report('samtools-coverage', filename, [
    'Coverage and depth refer to the listed reference intervals and the filters used upstream. The table does not record the command-line filters.',
    'Mean base quality describes covered regions; mean mapping quality describes selected alignments.',
  ]);
  metric(result, 'Reported regions', regions.length, 'regions');
  for (const [key, label, yLabel] of [
    ['breadth', 'Coverage by region', 'Covered positions (%)'],
    ['depth', 'Mean depth by region', 'Mean depth (×)'],
    ['reads', 'Aligned reads by region', 'Aligned reads'],
    ['baseQuality', 'Mean base quality by region', 'Mean base quality (Phred)'],
    ['mapQuality', 'Mean mapping quality by region', 'Mean MAPQ (Phred)'],
  ]) {
    addSeries(result, key, label, 'Reference interval', yLabel, regions.map(region => ({
      x: region.name + ':' + region.first + '–' + region.last, y: region[key],
    })));
  }
  if (new Set(regions.map(region => region.name)).size === regions.length) {
    const total = regions.reduce((sum, region) => sum + region.span, 0);
    if (!Number.isSafeInteger(total)) throw new Error('Total interval span exceeds the supported range.');
    metric(result, 'Total span of reported regions', total, 'bp');
    if (regions.every(region => region.covered !== null)) {
      const covered = regions.reduce((sum, region) => sum + region.covered, 0);
      metric(result, 'Covered positions across reported regions', covered, 'bp');
      metric(result, 'Coverage across reported regions', ratio(covered, total), '%');
    }
    if (regions.every(region => region.depth !== null)) {
      const weightedDepth = regions.reduce((sum, region) => sum + region.depth * (region.span / total), 0);
      metric(result, 'Length-weighted mean depth across reported regions', weightedDepth, '×');
      result.notes.push('The length-weighted mean depth uses the rounded values printed in the table.');
    }
  }
  return result;
}


const starFields = [
  ['Number of input reads', 'Input reads or pairs', 'reads/pairs', count],
  ['Average input read length', 'Average input length', 'bp'],
  ['Uniquely mapped reads number', 'Uniquely mapped reads or pairs', 'reads/pairs', count],
  ['Uniquely mapped reads %', 'Uniquely mapped rate', '%', percent],
  ['Average mapped length', 'Average mapped length', 'bp'],
  ['Number of splices: Total', 'Splice events', 'events', count],
  ['Number of splices: Annotated (sjdb)', 'Annotated splice events', 'events', count],
  ['Mismatch rate per base, %', 'Mismatch rate per base', '%', percent],
  ['Deletion rate per base', 'Deletion rate per base', '%', percent],
  ['Insertion rate per base', 'Insertion rate per base', '%', percent],
  ['Number of reads mapped to multiple loci', 'Reads or pairs mapped to multiple loci', 'reads/pairs', count],
  ['% of reads mapped to multiple loci', 'Multiple-locus mapping rate', '%', percent],
  ['Number of reads mapped to too many loci', 'Reads or pairs mapped to too many loci', 'reads/pairs', count],
  ['% of reads mapped to too many loci', 'Too-many-loci rate', '%', percent],
  ['% of reads unmapped: too many mismatches', 'Unmapped, too many mismatches', '%', percent],
  ['% of reads unmapped: too short', 'Unmapped, too short', '%', percent],
  ['% of reads unmapped: other', 'Unmapped, other', '%', percent],
  ['Number of chimeric reads', 'Chimeric reads or pairs', 'reads/pairs', count],
  ['% of chimeric reads', 'Chimeric reads or pairs rate', '%', percent],
];

// Paired-end count semantics: https://github.com/alexdobin/STAR/blob/master/extras/doc-latex/STARmanual.tex
function parseStar(lines, filename) {
  if (!lines.some(line => /^\s*Number of input reads\s*\|/.test(line)) ||
      !lines.some(line => /^\s*Uniquely mapped reads (?:number|%)\s*\|/.test(line))) return null;
  const fields = Object.create(null);
  for (const line of lines) {
    const match = line.match(/^\s*([^|]+?)\s*\|\s*(.*?)\s*$/);
    if (!match) continue;
    const [, key, value] = match;
    if (!starFields.some(([field]) => key === field)) continue;
    if (fields[key] !== undefined) throw new Error('Duplicate field in STAR Log.final.out.');
    fields[key] = value.replace(/%$/, '');
  }
  requireNumber(fields['Number of input reads'], 'STAR input count', count);
  const result = report('star', filename, [
    'STAR counts each read pair as one input item for paired-end sequencing. For paired-end runs, input length includes both mates.',
    'STAR reports mapping percentages relative to input reads or pairs. Chimeric results are reported separately and may overlap with mapping outcomes.',
  ]);
  for (const [key, name, unit, options] of starFields) {
    numericMetric(result, fields, key, name, unit, options);
  }
  return result;
}

function parseAssignment(text) {
  if (!/^"?Status"?(?:\t|,)/i.test(text)) return null;
  const {header, rows, separator} = delimitedRows(text, 128);
  if (!rows.some(row => row[0] === 'Assigned') ||
      !rows.every(row => row[0] === 'Assigned' || /^Unassigned_[A-Za-z_]+$/.test(row[0]))) return null;
  if (header.length < 2 || header.length > 101 || new Set(rows.map(row => row[0])).size !== rows.length) {
    throw new Error('Invalid sample columns or duplicate assignment statuses.');
  }
  return {header, rows, projectExport: separator === ',' && header.slice(1).join(',') === 'unstranded,forward,reverse'};
}

// Counting summary denominators: https://subread.sourceforge.net/SubreadUsersGuide.pdf
function assignmentReports(text, filename) {
  const parsed = parseAssignment(text);
  if (!parsed) return null;
  const {header, rows, projectExport} = parsed;
  const sample = filename.replace(/\.assignment\.csv$/i, '');
  const unit = projectExport ? 'fragments' : 'records';
  const yLabel = projectExport ? 'Fragments' : 'Summary records';
  return header.slice(1).map((column, index) => {
    const label = projectExport ? sample + ' · ' + column : basename(column);
    const result = report('featurecounts', label, [
      projectExport
        ? 'This RNA QC table contains one fragment assignment summary for each tested strand mode. Each mode uses the same sample and has its own denominator.'
        : 'Assignment rate uses the sum of status counts in this sample column. The counting settings determine which alignments or fragments contribute.',
      'The assignment denominator comes from this table and can differ from the number of input sequencing reads or pairs.',
    ]);
    const points = rows.map(row => ({x: row[0], y: requireNumber(row[index + 1], 'featureCounts status count', count)}));
    const total = points.reduce((sum, point) => sum + point.y, 0);
    if (!Number.isSafeInteger(total)) throw new Error('featureCounts total exceeds the supported count range.');
    const assigned = points.find(point => point.x === 'Assigned').y;
    metric(result, 'Summary total', total, unit);
    metric(result, 'Assigned', assigned, unit);
    metric(result, 'Assigned rate', ratio(assigned, total), '%');
    addSeries(result, 'assignment-status', 'Assignments by status', 'Status', yLabel, points);
    return result;
  });
}

const rsubreadMapping = [
  ['Total_fragments', 'Input fragments'],
  ['Mapped_fragments', 'Mapped fragments'],
  ['Uniquely_mapped_fragments', 'Uniquely mapped fragments'],
  ['Multi_mapping_fragments', 'Multi-mapping fragments'],
  ['Unmapped_fragments', 'Unmapped fragments'],
  ['Properly_paired_fragments', 'Properly paired fragments'],
  ['Singleton_fragments', 'Singleton fragments'],
  ['More_than_one_chr_fragments', 'Fragments mapped to multiple chromosomes'],
  ['Unexpected_strandness_fragments', 'Fragments with unexpected strandedness'],
  ['Unexpected_template_length', 'Unexpected template length'],
  ['Inversed_mapping', 'Inversed mapping'],
  ['Indels', 'Indels'],
];

function parseRsubreadMapping(text, lines, filename) {
  let rows;
  if (/^"","?Count"?\s*(?:\r?\n|$)/i.test(text)) {
    rows = delimitedRows(text.replace(/^""/, 'Metric'), 128).rows;
  } else if (/^Total_fragments\t/.test(text)) {
    rows = lines.filter(line => line.trim()).map(line => line.split('\t'));
  } else {
    return null;
  }
  const fields = Object.fromEntries(rows);
  if (fields.Total_fragments === undefined || fields.Mapped_fragments === undefined) return null;
  if (rows.some(row => row.length !== 2) || Object.keys(fields).length !== rows.length) {
    throw new Error('Malformed or duplicate Rsubread mapping fields.');
  }
  const total = requireNumber(fields.Total_fragments, 'Input fragments', count);
  const result = report('rsubread-mapping', filename, [
    'Rsubread reported fragment counts. Mapping rate denominators are the exported input fragment count.',
  ]);
  for (const [key, label] of rsubreadMapping) {
    numericMetric(result, fields, key, label, key === 'Indels' ? 'events' : 'fragments', count);
  }
  for (const [key, label] of [
    ['Mapped_fragments', 'Mapped fragment rate'],
    ['Uniquely_mapped_fragments', 'Uniquely mapped fragment rate'],
    ['Properly_paired_fragments', 'Properly paired fragment rate'],
  ]) {
    if (fields[key] !== undefined) metric(result, label, ratio(number(fields[key], label, count), total), '%');
  }
  return result;
}

const sampleSummaryFields = [
  ['expected_pairs', 'Expected read pairs', 'pairs', count],
  ['yield_gb', 'Provider yield', 'Gb'],
  ['q30_pct', 'Provider Q30', '%', percent],
  ['provider_mismatch_pct', 'Provider mismatch rate', '%', percent],
  ['mapped_pairs', 'Mapped pairs', 'pairs', count],
  ['unique_pairs', 'Uniquely mapped pairs', 'pairs', count],
  ['proper_pairs', 'Properly paired fragments', 'pairs', count],
  ['splice_junctions', 'Splice junctions', 'junctions', count],
  ['unstranded_assigned', 'Unstranded assignment count', 'pairs', count],
  ['forward_assigned', 'Forward assignment count', 'pairs', count],
  ['reverse_assigned', 'Reverse assignment count', 'pairs', count],
  ['assigned_pairs', 'Assigned pairs in selected count mode', 'pairs', count],
  ['genes_with_counts', 'Genes with counts', 'genes', count],
  ['model_library_size', 'Model library size', 'counts', count],
  ['TMM_factor', 'TMM normalization factor', 'factor'],
  ['effective_library_size', 'Effective library size', 'counts'],
];

function parseSampleSummary(text) {
  if (!/^"?sample"?,/i.test(text) || !text.split('\n', 1)[0].includes('expected_pairs')) return null;
  const {header, rows} = delimitedRows(text, 100);
  if (!['sample', 'expected_pairs', 'mapped_pairs', 'assigned_pairs', 'q30_pct'].every(column => header.includes(column)) ||
      !rows.length) return null;
  const names = rows.map(row => row[header.indexOf('sample')].trim());
  if (names.some(name => !name) || new Set(names).size !== names.length) {
    throw new Error('RNA QC sample names must be present and unique.');
  }
  return rows.map((row, index) => {
    const fields = Object.fromEntries(header.map((key, column) => [key, row[column]]));
    const total = requireNumber(fields.expected_pairs, 'Expected read pairs', count);
    const result = report('rna-sample-summary', names[index], [
      'Q30, yield and mismatch rate are supplied by the sequencing provider in this project export.',
      'Mapping and assignment rates use expected read pairs. Forward fraction uses forward plus reverse assigned pairs. rRNA and mitochondrial fractions use all assigned counts.',
    ]);
    for (const [field, name, unit, options] of sampleSummaryFields) {
      numericMetric(result, fields, field, name, unit, options);
    }
    metric(result, 'Selected count mode', fields.count_mode);
    if (fields.orientation_interpretation) metric(result, 'Upstream orientation assessment', fields.orientation_interpretation);
    for (const [field, label] of [
      ['mapped_pairs', 'Mapped pair rate'],
      ['unique_pairs', 'Uniquely mapped pair rate'],
      ['proper_pairs', 'Properly paired fragment rate'],
      ['assigned_pairs', 'Assigned pair rate'],
    ]) {
      if (fields[field] !== undefined) metric(result, label, ratio(number(fields[field], label, count), total), '%');
    }
    for (const [field, label] of [
      ['forward_fraction', 'Forward fraction among forward/reverse assignments'],
      ['rRNA_assigned_fraction', 'rRNA fraction among assigned counts'],
      ['mt_assigned_fraction', 'Mitochondrial fraction among assigned counts'],
    ]) {
      if (fields[field] !== undefined) {
        const value = number(fields[field], label, fraction);
        metric(result, label, value === null ? null : 100 * value, '%');
      }
    }
    return result;
  });
}

// Supported tabular exports declare their depth denominators in the header.
function parseDepthExport(text, filename) {
  const headerLine = text.split(/\r?\n/, 1)[0].replaceAll('"', '');
  if (!headerLine.startsWith('chromosome,')) return null;
  const columns = new Set(headerLine.split(','));
  const has = fields => fields.every(key => columns.has(key));
  const histogram = has(['chromosome','depth','bases']) && columns.size === 3;
  const windows = has(['chromosome','contig','start_0based','end_0based_exclusive','bases','depth_sum','bases_ge_20']);
  const chromosomes = has(['chromosome','contig','bases','mean_depth','ge1_pct','ge10_pct','ge20_pct']);
  if (!histogram && !windows && !chromosomes) return null;

  const {header, rows} = delimitedRows(text, 20_000);
  if (!rows.length || rows.length > 20_000) throw Error('Depth export must contain 1 to 20,000 rows.');
  const groups = new Map();
  for (const row of rows) {
    const fields = Object.fromEntries(header.map((key, index) => [key,row[index]]));
    const name = fields.chromosome.trim();
    if (!name || (!histogram && !fields.contig.trim())) throw Error('Missing reference name in the depth export.');
    const key = histogram ? name : name + ' (' + fields.contig.trim() + ')';
    if (!groups.has(key)) groups.set(key, []);
    groups.get(key).push(fields);
  }
  if (chromosomes && !windows) {
    const result = report('depth-by-chromosome', filename, [
      'Coverage and mean depth use the upstream denominators and filters. A reported zero is preserved.',
    ]);
    const metrics = [
      ['bases','Reference positions','bp',count], ['mean_depth','Mean depth','×'],
      ['median_depth','Median depth','×'], ['ge1_pct','Coverage at ≥1×','%',percent],
      ['ge10_pct','Coverage at ≥10×','%',percent], ['ge20_pct','Coverage at ≥20×','%',percent],
      ['ge30_pct','Coverage at ≥30×','%',percent],
    ].filter(([field])=>columns.has(field));
    metric(result,'Reference regions',groups.size,'regions');
    const values = [...groups].map(([name, group]) => {
      if (group.length !== 1) throw Error('Duplicate reference region in the chromosome summary.');
      return [name, ...metrics.map(([field,label,,options]) => number(group[0][field], label, options))];
    });
    result.tables = [{title:'Coverage by chromosome',headers:['Reference region',...metrics.map(([,label,unit])=>label+' ('+unit+')')],rows:values}];
    for (const [i,[field,label,unit]] of metrics.entries()) {
      if (field !== 'bases') addSeries(result,field,label,'Reference region',unit,values.map(row=>({x:row[0],y:row[i+1]})));
    }
    return [result];
  }
  return [...groups].map(([name, fields]) => {
    if (histogram) {
      const result = report('depth-histogram', name, ['Depth 0 is an observed bin when supplied. Omitted depth bins are left unreported.']);
      const seen = new Set();
      const points = fields.map(row=>{
        const x = requireNumber(row.depth,'Depth',count);
        const y = requireNumber(row.bases,'Positions',count);
        if (seen.has(x)) throw Error('Duplicate depth bin for ' + name + '.');
        seen.add(x);
        return {x,y};
      }).sort((a,b)=>a.x-b.x);
      metric(result,'Counted reference positions',points.reduce((total,{y})=>total+y,0),'bp');
      metric(result,'Reported positions at depth 0',points.find(({x})=>x===0)?.y,'bp');
      addSeries(result,'histogram','Depth distribution','Read depth (×)','Reference positions (bp)',points);
      return result;
    }
    const result = report('depth-windows', name, [
      'Coordinates are zero-based and half-open. Chart points mark window centers. Mean depth and breadth use each reported base count.',
    ]);
    const coverage = fields.map(row=>{
      const start = requireNumber(row.start_0based,'Window start',count);
      const end = requireNumber(row.end_0based_exclusive,'Window end',{...count,min:start+1});
      const bases = requireNumber(row.bases,'Window positions',{...count,min:1,max:end-start});
      const depthSum = requireNumber(row.depth_sum,'Summed depth',count);
      return {start,end,bases,depthSum,row,x:(start+(end-start)/2)/1e6};
    }).sort((a,b)=>a.start-b.start);
    if (coverage.some(({start},i)=>i>0&&start<coverage[i-1].end)) throw Error('Overlapping coverage windows for ' + name + '.');
    metric(result, 'Reported intervals', coverage.length, 'windows');
    const total = coverage.reduce((sum,row)=>sum+row.bases,0);
    metric(result,'Reported bases',total,'bp');
    metric(result,'Weighted mean depth',coverage.reduce((sum,row)=>sum+row.depthSum,0)/total,'×');
    addSeries(result,'mean-depth','Coverage windows: mean depth','Position (Mb)','Mean depth (×)',coverage.map(({x,depthSum,bases})=>({x,y:depthSum/bases})));
    for (const depth of [1,10,20,30]) {
      const key = 'bases_ge_' + depth;
      if (!columns.has(key)) continue;
      const points = coverage.map(({x,row,bases})=>({x,y:ratio(number(row[key],key,{...count,max:bases}),bases)}));
      addSeries(result,key,'Coverage windows: ≥'+depth+'×','Position (Mb)','Covered positions (%)',points);
    }
    return result;
  });
}

const fastpStages = [['before_filtering', 'Before filtering'], ['after_filtering', 'After filtering']];

// Summary rates use base counts: https://github.com/OpenGene/fastp/blob/master/src/jsonreporter.cpp
function parseFastp(data, filename) {
  const {summary} = data ?? {};
  if (!summary || !fastpStages.every(([stage]) => summary[stage]?.total_reads !== undefined) ||
      (!summary.fastp_version && !fastpStages.every(([stage]) => summary[stage]?.q30_rate !== undefined))) return null;
  const result = report('fastp', filename, [
    'fastp Q20, Q30 and GC use base-level fractions converted to percentages. Before and after filtering are shown separately.',
    'Read totals are the fastp summary counts and can depend on output processing, including paired-end merging.',
  ]);
  metric(result, 'fastp version', summary.fastp_version);
  metric(result, 'Sequencing', summary.sequencing);
  for (const [stage, label] of fastpStages) {
    const fields = summary[stage];
    const prefix = label + ' / ';
    numericMetric(result, fields, 'total_reads', prefix + 'Reads', 'reads', count);
    numericMetric(result, fields, 'total_bases', prefix + 'Bases', 'bp', count);
    numericMetric(result, fields, 'read1_mean_length', prefix + 'Read 1 mean length', 'bp');
    numericMetric(result, fields, 'read2_mean_length', prefix + 'Read 2 mean length', 'bp');
    const totalBases = number(fields.total_bases, prefix + 'Bases', count);
    for (const [key, name] of [['q20_rate', 'Q20'], ['q30_rate', 'Q30'], ['gc_content', 'GC content']]) {
      if (fields[key] === undefined) continue;
      const value = number(fields[key], prefix + name, fraction);
      metric(result, prefix + name, totalBases === 0 || value === null ? null : 100 * value, '%');
    }
    for (const mate of [1, 2]) {
      const curve = data['read' + mate + '_' + stage]?.quality_curves?.mean;
      if (!Array.isArray(curve) || !curve.length) continue;
      if (curve.length > 20_000) throw new Error('fastp quality curve exceeds the supported length.');
      addSeries(result, 'read' + mate + '_' + stage, prefix + 'Read ' + mate + ' mean quality',
        'Base position', 'Mean Phred score', curve.map((value, index) => ({
          x: index + 1, y: number(value, 'fastp mean Phred score'),
        })));
    }
  }
  return result;
}

/**
 * Reads a browser File or Blob and returns one report per sample/mode in an existing QC export.
 * The input is never called as a URL and is never uploaded.
 */
export async function summarizeSequenceExport(file, {signal} = {}) {
  signal?.throwIfAborted();
  if (!file || typeof file.slice !== 'function' || !Number.isSafeInteger(file.size) || file.size < 1) {
    throw unsupported();
  }
  const filename = basename(file.name || 'QC export');
  const prefix = await readBytes(file, 0, Math.min(4, file.size), signal);
  const zipSignature = prefix.length === 4 && zipView(prefix).dword(0) === 0x04034b50;
  if (zipSignature || /\.zip$/i.test(filename)) return [await fastqcZip(file, signal)];
  if (file.size > textLimit) throw new Error('Sequencing QC report exceeds the 16 MiB text limit.');
  const text = utf8.decode(await readBytes(file, 0, file.size, signal)).trimStart();
  if (text.startsWith('{')) {
    let data;
    try {
      data = JSON.parse(text);
    } catch {
      throw new Error('Invalid JSON. Select a complete fastp or samtools flagstat JSON report.');
    }
    if (data?.['QC-passed reads'] || data?.['QC-failed reads']) {
      if (!data['QC-passed reads'] || !data['QC-failed reads']) throw new Error('Both samtools flagstat QC groups are required.');
      return [flagstatReport(data['QC-passed reads'], data['QC-failed reads'], filename)];
    }
    const result = parseFastp(data, filename);
    if (result) return [result];
    throw unsupported();
  }
  const lines = text.split(/\r?\n/);
  const result = parseFastqc(lines, filename) ?? parseFlagstatText(lines, filename) ??
    parseCoverage(text, filename) ?? parseStar(lines, filename) ??
    parseRsubreadMapping(text, lines, filename);
  if (result) return [result];
  const reports = assignmentReports(text, filename) ?? parseSampleSummary(text) ?? parseDepthExport(text, filename);
  if (reports) return reports;
  throw unsupported();
}

