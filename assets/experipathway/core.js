/* Shared by the offline workbench and its numerical checks. */
(() => {
  'use strict';
  const speciesNames = {worm: '秀丽隐杆线虫', mouse: '小鼠', human: '人'};
  const keggSpecies = {worm: 'cel', mouse: 'mmu', human: 'hsa'};
  function keggPathwayId(query, species) {
    const id = query.trim().toLowerCase().replace(/^path:/, '');
    if (/^[a-z]{2,5}\d{5}$/.test(id)) return id;
    if (/^\d{5}$/.test(id) && Object.hasOwn(keggSpecies, species)) return keggSpecies[species] + id;
    return '';
  }
  const keyOf = value => String(value ?? '').trim().toUpperCase();
  const missing = /^(?:NA|N\/A|NaN|null|\.)?$/i;
  function numberOrNull(raw, row) {
    const value = String(raw ?? '').trim();
    if (missing.test(value)) return null;
    if (!/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(value) || !Number.isFinite(Number(value))) {
      throw Error('第 ' + row + ' 行的数值无法读取：' + value.slice(0, 50));
    }
    return Number(value);
  }
  function readTable(text) {
    text = text.replace(/^\uFEFF/, '');
    const delimiter = text.split(/\r?\n/, 1)[0].includes('\t') ? '\t' : ',';
    const rows = [];
    let row = [], field = '', quoted = false;
    for (let i = 0; i < text.length; i++) {
      const c = text[i];
      if (c === '"') {
        if (quoted && text[i + 1] === '"') { field += '"'; i++; }
        else quoted = !quoted;
      } else if (!quoted && c === delimiter) { row.push(field); field = ''; }
      else if (!quoted && (c === '\n' || c === '\r')) {
        if (c === '\r' && text[i + 1] === '\n') i++;
        row.push(field);
        if (row.some(cell => cell.trim())) rows.push(row);
        row = []; field = '';
      } else field += c;
    }
    if (quoted) throw Error('表格有尚未闭合的引号。');
    row.push(field);
    if (row.some(cell => cell.trim())) rows.push(row);
    const headers = (rows.shift() || []).map(x => x.trim().toLowerCase());
    if (!headers.length || !rows.length) throw Error('请提供含表头和数据行的表格。');
    if (new Set(headers).size !== headers.length) throw Error('表头中有重复列名。');
    return {headers, rows: rows.map((r, i) => {
      if (r.length !== headers.length) throw Error('第 ' + (i + 2) + ' 行与表头的列数不同。');
      return Object.fromEntries(headers.map((h, j) => [h, r[j].trim()]));
    })};
  }
  function requireColumns(headers, columns) {
    const absent = columns.filter(c => !headers.includes(c));
    if (absent.length) throw Error('缺少列 ' + absent.join('、'));
  }
  function tableRows(text, name, organism) {
    const {headers, rows} = readTable(text);
    if (!headers.some(h => ['gene_id','gene_symbol','gene','id','symbol'].includes(h))) throw Error('需要 gene_id 或 gene_symbol 列。');
    requireColumns(headers, ['log2fc']);
    return rows.map((row,i) => ({
      ids: [row.gene_id || row.id, row.gene_symbol || row.gene || row.symbol].filter(Boolean),
      value: numberOrNull(row.log2fc, i + 2),
      q: numberOrNull(row.qvalue || row.fdr, i + 2),
      species: row.species?.toLowerCase() || organism,
      line: row.source_row || String(i + 2), label: name, origin: '', status: 'matched'
    }));
  }
  function atlasTable(text) {
    const {headers, rows} = readTable(text);
    requireColumns(headers, ['gene_id','species','user_log2fc','reference_log2fc','source_row','study_id','contrast_id','match_status']);
    const contrasts = new Map();
    for (const [i,r] of rows.entries()) {
      const choice = [r.study_id, r.contrast_id].join(' / ');
      if (!contrasts.has(choice)) contrasts.set(choice, {left:[], right:[]});
      const inputLine = r.input_row || r.user_row || String(i+2);
      const common = {ids:[r.gene_id,r.gene_symbol].filter(Boolean), species:r.species.toLowerCase(), status:r.match_status};
      const pair = contrasts.get(choice);
      if (r.match_status!=='reference_only') {
        const inputOnly=r.match_status==='input_only';
        const ownSpecies=!inputOnly || r.input_species?.toLowerCase()===common.species;
        const ids=inputOnly ? [...new Set([...common.ids,r.user_id].filter(Boolean))] : common.ids;
        pair.left.push({...common,ids,status:inputOnly && ownSpecies?'matched':r.match_status,
          label:'输入表',value:numberOrNull(r.user_log2fc,i+2),q:numberOrNull(r.user_qvalue,i+2),
          line:inputLine,origin:[r.input_species,r.user_id].filter(Boolean).join(' · ')});
      }
      if (r.match_status!=='input_only') {
        pair.right.push({...common,status:r.match_status==='reference_only'?'matched':r.match_status,label:choice,
          value:numberOrNull(r.reference_log2fc,i+2),q:numberOrNull(r.reference_qvalue,i+2),line:r.source_row,origin:r.study_id});
      }
    }
    return contrasts;
  }
  function matchRows(nodes, rows, species) {
    const aliases = new Map();
    for (const n of nodes) for (const alias of [n.label, ...n.aliases]) {
      const key = keyOf(alias);
      if (key && !aliases.has(key)) aliases.set(key,new Set());
      if (key) aliases.get(key).add(n.key);
    }
    const hits = new Map();
    const counts = {input: rows.length, species:0, ambiguous:0, unmatched:0, mapped:0, duplicates:0, excluded:0};
    for (const row of rows) {
      if (row.status !== 'matched') { counts.excluded++; continue; }
      if (row.species !== species) { counts.species++; continue; }
      if (row.ids.some(id => /[;|]/.test(id))) { counts.ambiguous++; continue; }
      const candidates = new Set(row.ids.flatMap(id => [...(aliases.get(keyOf(id)) || [])]));
      if (!candidates.size) { counts.unmatched++; continue; }
      if (candidates.size !== 1) { counts.ambiguous++; continue; }
      const [key] = candidates;
      if (!hits.has(key)) hits.set(key, []);
      hits.get(key).push(row);
    }
    for (const rowsForNode of hits.values()) {
      if (rowsForNode.length === 1) counts.mapped++;
      else counts.duplicates += rowsForNode.length;
    }
    return {hits, counts};
  }
  function styleValue(records, max) {
    if (!records || !records.length) return {fill:'#dce1e5', state:'未匹配'};
    if (records.length > 1) return {fill:'#f3d496',state:'多条记录'};
    const val = records[0].value;
    if (val === null) return {fill:'#dce1e5',state:'数值缺失'};
    const p = Math.min(1, Math.abs(val) / max);
    const target = val > 0 ? [184,70,40] : [46,111,159];
    return {fill:'rgb(' + target.map(x=>Math.round(255 + p * (x-255))).join(',') + ')',
            state:val === 0 ? '实测零变化' : val > 0 ? '上调' : '下调'};
  }
  function searchIndex(catalog, term) {
    const q = term.trim().toLowerCase();
    if (!q) return [];
    const raw=term.trim();
    const candidates = new Set(Object.hasOwn(catalog.aliases,raw) ? catalog.aliases[raw] : []);
    candidates.add(term.trim());
    return catalog.pathways.filter(p=>p.id.toLowerCase().includes(q) || nameMatches(p.name.toLowerCase(),q)
                                  || p.members.some(id=>candidates.has(id)));
  }
  const topicTerms = {
    '衰老':['aging','ageing','senescence','longevity'], '神经':['neur','synap','axon'],
    '突触':['synap'], '囊泡':['vesicl'], '突触囊泡':['synaptic vesicle'],
    '运输':['transport','traffick'], '轴突':['axon'], '神经元':['neuron'], '神经递质':['neurotransmit'],
    '内吞':['endocyt'], '溶酶体':['lysosom'], '内体':['endosom'], '逆向运输':['retrograde'],
    '胰岛素':['insulin','daf-2'], '线粒体':['mitochondri'], '氧化磷酸化':['oxidative phosphorylation'],
    '糖酵解':['glycolysis'], '代谢':['metaboli'], '自噬':['autophag'], '凋亡':['apoptos'],
    '免疫':['immun','inflamm'], '细胞周期':['cell cycle'], '信号':['signal'], '应激':['stress']
  };
  function nameMatches(name,term) {
    return name.includes(term) || (Object.hasOwn(topicTerms,term) && topicTerms[term].some(t=>name.includes(t)));
  }
  function mapMatches(map,term) {
    const text=term.trim().toLowerCase();
    if (!text) return true;
    const names=[map.id,map.title,map.displayName,...(map.categories||[])].filter(Boolean).join(' ').toLowerCase();
    if (nameMatches(names,text)) return true;
    const id=keyOf(text);
    return [map.searchAliases,map.aliases].some(list=>list?.some(a=>keyOf(a)===id)) ||
      Boolean(map.nodes?.some(n=>[n.label,...n.aliases].some(a=>keyOf(a)===id)));
  }
  // Prefilter by aliases, then use the exact same resolver as the painted diagram.
  // An ambiguous alias may map to several nodes. Keep all candidates in matchRows.
  function coverageRanker(pair,species) {
    const indexed=['left','right'].map(side=>{
      const lookup=new Map();
      for(const record of pair[side]){
        if(record.species!==species||record.status!=='matched')continue;
        for(const name of record.ids){
          const id=keyOf(name);
          if(!id)continue;
          if(!lookup.has(id))lookup.set(id,[]);
          lookup.get(id).push(record);
        }
      }
      return lookup;
    });
    return function coverage(nodes){
      const relevant=[new Set(),new Set()];
      for(const n of nodes)for(const name of [n.label,...n.aliases]){
        const id=keyOf(name);
        for(const i of [0,1])for(const row of indexed[i].get(id)||[])relevant[i].add(row);
      }
      // matchRows ignores row order when establishing uniqueness.
      const unique=relevant.map(rows=>rows.size?matchRows(nodes,rows,species).hits:new Map());
      const [left,right]=unique,only=(m,k)=>m.get(k)?.length===1;
      const shared=[],leftKeys=[],rightKeys=[];
      for(const n of nodes){
        const key=n.key,a=only(left,key),b=only(right,key);
        if(a)leftKeys.push(key);
        if(b)rightKeys.push(key);
        if(a&&b)shared.push(key);
      }
      const measured=shared.filter(k=>[left,right].every(m=>Number.isFinite(m.get(k)[0].value)));
      return {left:leftKeys.length,right:rightKeys.length,both:shared.length,numeric:measured.length,
        first:measured[0]||shared[0]||leftKeys[0]||rightKeys[0]||''};
    };
  }
  const api = {coverageRanker, speciesNames, keyOf, readTable, tableRows, atlasTable, matchRows, styleValue, searchIndex, keggPathwayId, mapMatches};
  globalThis.ExperiPathwayCore = api;
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
})();
