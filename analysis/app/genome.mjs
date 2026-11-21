export const GENOME_LIMITS = Object.freeze({ textCharacters: 64 * 1024 * 1024, records: 1000000, samples: 500 });
function linesOf(text) {
  if (typeof text !== 'string' || !text.trim()) throw Error('Input must be non-empty text.');
  if (text.length > GENOME_LIMITS.textCharacters) throw Error('Input exceeds text size limit.');
  return text.replace(/^\uFEFF/, '').split(/\r?\n/);
}
function add(m, key) { m.set(key, (m.get(key) || 0) + 1); }
function entries(m, key) { return [...m].map(([name, count]) => ({ [key]: name, count })); }
function variantType(ref, alts) {
  if (!alts.length || !/^[ACGTN]+$/i.test(ref) || alts.some(a => !/^[ACGTN]+$/i.test(a))) return 'other';
  const types = new Set(alts.map(a => ref.length === 1 && a.length === 1 ? 'snp' : ref.length !== a.length ? 'indel' : 'other'));
  return types.size === 1 ? [...types][0] : 'mixed';
}
function gtType(gt, n, sample, line) {
  if (gt === undefined || gt === '' || gt === '.') return 'missing';
  if (!/^(?:\.|\d+)(?:[\/|](?:\.|\d+))*$/.test(gt)) throw Error(`Invalid GT for ${sample} at line ${line}.`);
  const alleles = gt.split(/[\/|]/), known = alleles.filter(x => x !== '.');
  if (known.some(x => !Number.isSafeInteger(Number(x)) || Number(x) > n)) throw Error(`GT allele index out of range for ${sample} at line ${line}.`);
  if (!known.length) return 'missing';
  if (known.length < alleles.length) return 'partial';
  const nums = known.map(Number);
  if (nums.length === 1) return nums[0] ? 'haploidAlt' : 'reference';
  if (new Set(nums).size > 1) return 'heterozygous';
  return nums[0] ? 'altHomozygous' : 'reference';
}
const transitionPairs = new Set(['AG','GA','CT','TC']);
function collectPhred(stats, raw, integer = false) {
  if (!/^(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/.test(raw ?? '')) return;
  const value = Number(raw);
  if (!Number.isFinite(value) || (integer && !Number.isSafeInteger(value))) return;
  stats.n++;
  stats.mean += (value-stats.mean)/stats.n;
  stats.min = Math.min(stats.min,value);
  stats.max = Math.max(stats.max,value);
}
const newStats = () => ({n:0,mean:0,min:Infinity,max:-Infinity});
const finishedStats = stats => stats.n ? stats : {n:0,mean:null,min:null,max:null};

/** Summarize VCF 4.x text; each accepted record counts once, even at repeated positions. */
export function summarizeVcf(text, { includeUnfiltered = false, includeNonPass = false } = {}) {
  const filters = new Map(), contigs = new Map(), consequences = new Map(), impacts = new Map();
  let version = null, header = false, samples = [], totalRecords = 0, includedRecords = 0, annotatedRecords = 0;
  const sites = { snp: 0, indel: 0, mixed: 0, other: 0 };
  const substitutions = new Map(), siteQuality = newStats();
  let transitions = 0, transversions = 0, genotypeQuality = [];
  for (const [i, line] of linesOf(text).entries()) {
    if (!line) continue;
    if (line.startsWith('##fileformat=')) { if (version || header) throw Error('Duplicate or misplaced fileformat.'); version = line.slice(13); continue; }
    if (line.startsWith('##')) { if (header) throw Error(`Metadata after header at line ${i+1}.`); continue; }
    if (line.startsWith('#CHROM\t')) {
      if (header) throw Error('Duplicate VCF header.');
      const c = line.split('\t'), expected = ['#CHROM','POS','ID','REF','ALT','QUAL','FILTER','INFO'];
      if (expected.some((v,j) => c[j] !== v) || (c.length > 8 && c[8] !== 'FORMAT') || c.length === 9) throw Error('Invalid VCF header.');
      const names = c.slice(9);
      if (names.length > GENOME_LIMITS.samples || names.some(x => !x) || new Set(names).size !== names.length) throw Error('Invalid, duplicate, or too many sample names.');
      genotypeQuality = names.map(name=>({name, depth:newStats(), gq:newStats()}));
      samples = names.map(name => ({name, called:0, missing:0, partial:0, reference:0, heterozygous:0, altHomozygous:0, haploidAlt:0})); header = true; continue;
    }
    if (line.startsWith('#')) throw Error(`Unexpected header at line ${i+1}.`);
    if (!header || !/^VCFv4\.\d+$/.test(version || '')) throw Error('Expected VCF 4.x fileformat and header.');
    if (++totalRecords > GENOME_LIMITS.records) throw Error('VCF exceeds record limit.');
    const c = line.split('\t');
    if (c.length !== (samples.length ? 9+samples.length : 8) || !c[0] || !/^[1-9]\d*$/.test(c[1]) || !c[3] || !c[4] || !c[6]) throw Error(`Invalid VCF record at line ${i+1}.`);
    const alts = c[4] === '.' ? [] : c[4].split(',');
    if (c[3] === '.' || alts.some(a => !a || a === '.')) throw Error(`Invalid REF or ALT at line ${i+1}.`);
    add(filters, c[6]);
    if (!(c[6] === 'PASS' || (c[6] === '.' && includeUnfiltered) || (c[6] !== '.' && c[6] !== 'PASS' && includeNonPass))) continue;
    includedRecords++; add(contigs,c[0]); sites[variantType(c[3],alts)]++;
    collectPhred(siteQuality,c[5]);
    const ref = c[3].toUpperCase();
    if (/^[ACGT]$/.test(ref)) for (const alt of alts) {
      const base = alt.toUpperCase();
      if (!/^[ACGT]$/.test(base) || ref===base) continue;
      add(substitutions,ref+'→'+base);
      if (transitionPairs.has(ref+base)) transitions++;
      else transversions++;
    }
    const ann = c[7].split(';').filter(x => x.startsWith('ANN='));
    if (ann.length > 1) throw Error(`Duplicate ANN at line ${i+1}.`);
    if (ann.length && ann[0] !== 'ANN=.' && ann[0].length > 4) {
      annotatedRecords++; const cs = new Set(), is = new Set();
      for (const annotation of ann[0].slice(4).split(',')) {
        const fields = annotation.split('|');
        for (const term of (fields[1] || '').split('&')) if (term && term !== '.') cs.add(term);
        if (fields[2] && fields[2] !== '.') is.add(fields[2]);
      }
      for (const term of cs) add(consequences,term); for (const impact of is) add(impacts,impact);
    }
    if (samples.length) {
      const format = c[8].split(':'); if (new Set(format).size !== format.length) throw Error(`Duplicate FORMAT at line ${i+1}.`);
      const gt = format.indexOf('GT'), dp = format.indexOf('DP'), gq = format.indexOf('GQ');
      for (let j=0; j<samples.length; j++) {
        const values = c[9+j].split(':');
        const kind = gtType(values[gt], alts.length, samples[j].name, i+1);
        samples[j][kind]++; if (kind !== 'missing' && kind !== 'partial') samples[j].called++;
        if (dp >= 0) collectPhred(genotypeQuality[j].depth,values[dp],true);
        if (gq >= 0) collectPhred(genotypeQuality[j].gq,values[gq]);
      }
    }
  }
  if (!header || !/^VCFv4\.\d+$/.test(version || '')) throw Error('Expected VCF 4.x fileformat and header.');
  const quality = {qual:finishedStats(siteQuality), transitions, transversions,
    ratio:transversions?transitions/transversions:null, substitutions:entries(substitutions,'substitution'),
    samples:genotypeQuality.map(({name,depth,gq})=>({name,depth:finishedStats(depth),gq:finishedStats(gq)}))};
  return { metadata:{version,totalRecords,includedRecords,excludedRecords:totalRecords-includedRecords,sampleCount:samples.length}, filters:entries(filters,'filter'), sites, quality, contigs:entries(contigs,'contig'), samples, annotations:{annotatedRecords,consequences:entries(consequences,'term'),impacts:entries(impacts,'impact')}, warnings:['Counts are records, not deduplicated positions; sample counts are genotype cells.', 'Partial genotypes are excluded from called counts; haploid alternate calls are separate from homozygous calls.', 'ANN terms and impacts are supplied annotations counted once per record; severity is not inferred.', 'Symbolic alleles and equal-length multi-base substitutions are other; mixed denotes multiple sequence ALT types.'] };
}
/** Summarize supplied zero-based, half-open depth intervals, without filling missing regions. */
export function summarizeDepthTsv(text) {
  const lines=linesOf(text).filter(x => x !== ''), header=lines.shift().split('\t');
  if (header.join('\t') !== 'contig\tstart\tend\tmean_depth') throw Error('Expected TSV header contig, start, end, mean_depth.');
  if (lines.length > GENOME_LIMITS.records) throw Error('Depth input exceeds record limit.');
  const groups=new Map(); let bases=0, sum=0;
  for (const [i,line] of lines.entries()) {
    const r=line.split('\t');
    if (r.length !== 4 || !r[0] || !/^\d+$/.test(r[1]) || !/^\d+$/.test(r[2]) || !/^(?:\d+(?:\.\d*)?|\.\d+)(?:[eE][+-]?\d+)?$/.test(r[3])) throw Error(`Invalid depth row at line ${i+2}.`);
    const start=Number(r[1]), end=Number(r[2]), d=Number(r[3]), length=end-start;
    if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || length<=0 || !Number.isFinite(d)) throw Error(`Invalid depth interval at line ${i+2}.`);
    let g=groups.get(r[0]); if (!g) {g={contig:r[0],intervals:0,bases:0,sum:0}; groups.set(r[0],g);}
    g.intervals++; g.bases+=length; g.sum+=length*d; bases+=length; sum+=length*d;
    if (!Number.isSafeInteger(bases) || !Number.isFinite(sum)) throw Error('Depth summary exceeds numeric limits.');
  }
  return {intervals:lines.length,bases,meanDepth:bases ? sum/bases : null,contigs:[...groups.values()].map(g=>({contig:g.contig,intervals:g.intervals,bases:g.bases,meanDepth:g.sum/g.bases})),warnings:['Coordinates are zero-based, half-open. Means are interval-length weighted; overlaps count repeatedly.', 'Only supplied intervals are summarized; absent regions are not assumed zero.']};
}

