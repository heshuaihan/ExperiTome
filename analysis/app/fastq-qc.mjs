// SPDX-License-Identifier: MIT
import {gunzipStream} from './gzip-stream.mjs';

const MAX_CYCLES = 600;
const MAX_LINE_LENGTH = 200_000;
const BYTE_LIMIT = 128 * 1024 * 1024;
const percent = (count, total) => total ? 100 * count / total : null;

export async function summarizeFastqFile(file, {readLimit = 50_000, maxBytes = BYTE_LIMIT, signal, onProgress} = {}) {
  if (!file || !/\.(?:fastq|fq)(?:\.gz)?$/i.test(file.name)) throw new Error('请选择 FASTQ、FQ 或相应的 .gz 文件。');
  if (!Number.isInteger(readLimit) || readLimit < 1 || readLimit > 200_000 ||
      !Number.isInteger(maxBytes) || maxBytes < 1 || maxBytes > BYTE_LIMIT) {
    throw new Error('FASTQ 抽样上限无效。');
  }
  const compressed = /\.gz$/i.test(file.name);
  signal?.throwIfAborted();
  const stream = compressed ? gunzipStream(file) : file.stream();
  const reader = stream.getReader();
  const decoder = new TextDecoder('utf-8', {fatal:true});
  const cycles = Array.from({length:MAX_CYCLES}, () => ({count:0, sum:0, q30:0}));
  const lengths = new Map();
  const scores = new Map();
  let readCount = 0, baseCount = 0, acgt = 0, gc = 0, ns = 0, q20 = 0, q30 = 0, sum = 0;
  let shortest = Infinity, longest = 0, bytesScanned = 0;
  let lineIndex = 0, sequence = '', carry = '', completed = false, limit = null;

  function consume(rawLine) {
    const line = rawLine.endsWith('\r') ? rawLine.slice(0, -1) : rawLine;
    if (line.length > MAX_LINE_LENGTH) throw new Error('FASTQ 单行过长。');
    const bad = message => { throw new Error('FASTQ 第 ' + (readCount + 1) + ' 条读段：' + message); };
    if (lineIndex === 0) {
      if (!line.startsWith('@') || !line.slice(1).trim()) bad('记录必须以 @ 及标识符开头。');
    } else if (lineIndex === 1) {
      if (!/^[ACGTURYSWKMBDHVN.]+$/i.test(line)) bad('序列为空或含不支持的字符。');
      sequence = line.toUpperCase();
    } else if (lineIndex === 2) {
      if (!line.startsWith('+')) bad('缺少 + 分隔行。此入口读取每条记录四行的 FASTQ。');
    } else {
      if (line.length !== sequence.length) bad('序列与 Phred 质量值长度不一致。');
      let readSum = 0;
      for (let cycle = 0; cycle < line.length; cycle++) {
        const quality = line.charCodeAt(cycle) - 33;
        if (quality < 0 || quality > 93) bad('质量字符不在 Phred+33 可读取范围内。');
        const base = sequence[cycle];
        if (base === 'C' || base === 'G') gc++;
        if (base === 'A' || base === 'C' || base === 'G' || base === 'T') acgt++;
        if (base === 'N') ns++;
        q20 += Number(quality >= 20);
        q30 += Number(quality >= 30);
        readSum += quality;
        const stat = cycles[cycle];
        if (stat) { stat.count++; stat.sum += quality; stat.q30 += Number(quality >= 30); }
      }
      sum += readSum;
      baseCount += sequence.length;
      shortest = Math.min(shortest, sequence.length);
      longest = Math.max(longest, sequence.length);
      lengths.set(sequence.length, (lengths.get(sequence.length) || 0) + 1);
      const roundedMean = Math.round(readSum / sequence.length);
      scores.set(roundedMean, (scores.get(roundedMean) || 0) + 1);
      readCount++;
    }
    lineIndex = (lineIndex + 1) % 4;
  }

  const abort = () => { reader.cancel().catch(() => {}); };
  signal?.addEventListener('abort', abort, {once:true});
  try {
    while (readCount < readLimit && bytesScanned < maxBytes) {
      const {done, value} = await reader.read();
      signal?.throwIfAborted();
      if (done) {
        const tail = carry + decoder.decode();
        if (tail) consume(tail);
        if (lineIndex) throw new Error('FASTQ 末尾有未完成的四行记录。');
        completed = true;
        break;
      }
      const available = Math.min(value.byteLength, maxBytes - bytesScanned);
      bytesScanned += available;
      const lines = (carry + decoder.decode(value.subarray(0, available), {stream:true})).split('\n');
      carry = lines.pop();
      if (carry.length > MAX_LINE_LENGTH) throw new Error('FASTQ 单行过长。');
      for (const line of lines) {
        consume(line);
        if (readCount === readLimit) break;
      }
      onProgress?.({reads:readCount, readLimit, bytesScanned});
    }
    if (!completed) limit = readCount >= readLimit ? 'reads' : 'bytes';
  } finally {
    signal?.removeEventListener('abort', abort);
    if (!completed) await reader.cancel().catch(() => {});
    reader.releaseLock();
  }
  if (!readCount) throw new Error('没有读到完整的 FASTQ 记录。');
  const points = (data, select) => data.flatMap((cycle, i) => cycle.count ? [{x:i+1, y:select(cycle), n:cycle.count}] : []);
  const histogram = data => [...data].sort(([a],[b])=>a-b).map(([x,y])=>({x,y}));
  return {
    kind:'fastq', label:file.name, coverage:{scope:completed?'complete':'prefix',readCount,readLimit,bytesScanned,maxBytes,limit,compressed},
    metrics:[
      {key:'完整读段数',value:readCount,unit:'reads'}, {key:'碱基数',value:baseCount,unit:'bases'},
      {key:'平均质量',value:sum/baseCount,unit:'Phred'}, {key:'Q20 碱基',value:percent(q20,baseCount),unit:'%'},
      {key:'Q30 碱基',value:percent(q30,baseCount),unit:'%'}, {key:'GC（以 A/C/G/T 为分母）',value:percent(gc,acgt),unit:'%'},
      {key:'N 碱基',value:percent(ns,baseCount),unit:'%'}, {key:'最短读段',value:shortest,unit:'bp'},
      {key:'最长读段',value:longest,unit:'bp'},
    ],
    series:[
      {key:'mean-phred',label:'Quality by cycle',xLabel:'Cycle',yLabel:'Mean Phred',points:points(cycles, c=>c.sum/c.count)},
      {key:'q30-by-cycle',label:'Q30 by cycle',xLabel:'Cycle',yLabel:'Bases at Q30 (%)',points:points(cycles,c=>percent(c.q30,c.count))},
      {key:'lengths',label:'Read length distribution',xLabel:'Read length (bp)',yLabel:'Reads',points:histogram(lengths),type:'bars'},
      {key:'quality-histogram',label:'Mean read quality distribution',xLabel:'Mean Phred (rounded)',yLabel:'Reads',points:histogram(scores),type:'bars'},
    ],
    notes:[
      completed ? '已读完整文件。' : '结果基于文件开头的连续读段。所读前缀不能代表全文件或代替完整性验证。',
      '按 Phred+33 读取。Q20/Q30 以已检查碱基总数为分母。每个输入文件单独汇总。',
      ...(longest>MAX_CYCLES ? ['逐循环图显示前 '+MAX_CYCLES+' 个位置。整条已检查读段参与整体统计。'] : []),
    ],
  };
}

