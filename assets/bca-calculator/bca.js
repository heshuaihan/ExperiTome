'use strict';

(() => {
  const avg = values => values.reduce((a, b) => a + b, 0) / values.length;
  function sd(values) {
    const mean = avg(values);
    return Math.sqrt(values.reduce((s, v) => s + (v - mean) ** 2, 0) / (values.length - 1));
  }
  const show = number => Number.isFinite(number) ? String(Number(number.toPrecision(7))) : '—';
  const numeric = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i;
  const wellName = /^[A-H](?:[1-9]|1[0-2])$/i;
  const modeNames = {linear:'线性（浓度 → 净 OD）',quadratic:'二次（浓度 → 净 OD）',inverse:'历史 Excel（净 OD → 浓度）'};
  const standardHeader = /^(?:BSA(?:浓度)?|浓度|concentration|standard)(?:$|\s|[（(])/i;
  const sampleHeader = /^(?:样品名(?:称)?|样品编号|样品|sample(?: name| id)?)$/i;

  function fields(line) {
    const split = line.includes('\t') ? '\t' : ',';
    return line.split(split).map(v => v.trim().replace(/^"(.*)"$/, '$1').trim());
  }
  function number(value, label) {
    if (!numeric.test(value) || !Number.isFinite(Number(value))) throw Error(label + ' 需要填写有限数值。');
    return Number(value);
  }
  function plateData(text) {
    const raw = text.replace(/^\uFEFF/, '').split(/\r?\n/).filter(line => line.trim() || line.includes('\t'));
    const plate = new Map();
    if (!raw.length) return plate;
    const markers = raw.map((line, i) => /Raw\s*OD/i.test(line) ? i : -1).filter(i => i >= 0);
    if (markers.length > 1) throw Error('检测到多段读数，请每次只粘贴一块板的 562 nm 数据。');
    if (markers.length && !/\b562\s*nm\b/i.test(raw[markers[0]])) throw Error('板阵列波长应为 562 nm。');
    const rows = (markers.length ? raw.slice(markers[0] + 1) : raw).map(fields);
    if (rows[0]?.filter(Boolean).join(',') === '1,2,3,4,5,6,7,8,9,10,11,12') rows.shift();
    if (!rows.length) throw Error('板阵列没有数据行。');
    const unlabeled = rows.every(cells => cells.length === 12 && !cells.some(c => /^[A-H]$/i.test(c)));
    if (unlabeled && rows.length !== 8) throw Error('无行标矩阵需要 8 行 × 12 列，或在各行前写 A–H。');
    const seen = new Set();
    for (const [i, cells] of rows.entries()) {
      let start = 0, row = String.fromCharCode(65 + i);
      if (!unlabeled) {
        const first = cells.findIndex(Boolean);
        if (first < 0 || !/^[A-H]$/i.test(cells[first])) throw Error('板阵列第 ' + (i + 1) + ' 行缺少 A–H 行标。');
        row = cells[first].toUpperCase();
        start = first + 1;
      }
      if (seen.has(row)) throw Error('板阵列行标 ' + row + ' 重复。');
      seen.add(row);
      if (cells.slice(start + 12).some(Boolean)) throw Error('板阵列 ' + row + ' 行超过 12 列。');
      cells.slice(start, start + 12).forEach((value, col) => {
        if (value) plate.set(row + (col + 1), value);
      });
    }
    return plate;
  }
  function rowsFrom(text, kind, plate, used) {
    const rows = [];
    for (const [i, line] of text.replace(/^\uFEFF/, '').split(/\r?\n/).entries()) {
      if (!line.trim()) continue;
      const cells = fields(line), isStandard = kind === '标准', label = kind + '第 ' + (i + 1) + ' 行';
      if (!rows.length && (isStandard ? standardHeader.test(cells[0]) :
        sampleHeader.test(cells[0]) && /倍数|dilution|^D$/i.test(cells[1] || ''))) continue;
      if (!cells[0]) throw Error(label + '缺少名称或浓度。');
      const param = number(cells[isStandard ? 0 : 1], label + (isStandard ? '浓度' : '预稀释倍数'));
      if (param < (isStandard ? 0 : 1)) throw Error(label + (isStandard ? '浓度必须 ≥ 0。' : '预稀释倍数必须 ≥ 1。'));
      const reads = [];
      for (const [col, token] of cells.slice(isStandard ? 1 : 2).entries()) {
        if (!token) continue;
        const well = token.toUpperCase();
        if (wellName.test(well)) {
          if (!plate.has(well)) throw Error(label + '引用的 ' + well + ' 没有读数。');
          if (used.has(well)) throw Error('孔 ' + well + ' 被重复分配，请检查板图。');
          used.add(well);
          reads.push({well, raw:number(plate.get(well), well)});
        } else {
          reads.push({well:'复孔 ' + (col + 1), raw:number(token, label + '的读数')});
        }
      }
      if (reads.length < 2) throw Error(label + ' 至少需要两个实测复孔。');
      rows.push({name:cells[0], param, reads});
    }
    return rows;
  }
  function summarizeStandard(row, blank) {
    const raw = row.reads.map(r => r.raw);
    return {...row, x:row.param, y:avg(raw) - blank, rawMean:avg(raw), rawSD:sd(raw)};
  }
  function fitCurve(standards, mode) {
    const inverse = mode === 'inverse';
    const xs = standards.map(s => inverse ? s.y : s.x);
    const ys = standards.map(s => inverse ? s.x : s.y);
    const origin = avg(xs), center = avg(ys);
    const scale = Math.max(...xs.map(x => Math.abs(x-origin)));
    if (!(scale > 0)) throw Error('标准点没有足够的变化，请核对读数。');
    const u = xs.map(x => (x-origin)/scale);
    const meanSquare = avg(u.map(x => x*x));
    const v = u.map(x => x*x-meanSquare);
    const covariance = (a,b) => a.reduce((s,x,i) => s + x*b[i], 0);
    const dy = ys.map(y => y-center);
    const uu = covariance(u,u), uy = covariance(u,dy);
    let b = uy/uu, c = 0;
    if (mode === 'quadratic') {
      const uv = covariance(u,v), vv = covariance(v,v), vy = covariance(v,dy);
      const det = uu*vv - uv*uv;
      if (det <= Number.EPSILON*uu*vv*16) throw Error('标准点不足以确定二次曲线。');
      b = (uy*vv-vy*uv)/det;
      c = (uu*vy-uv*uy)/det;
    }
    const A = c/(scale*scale), B = b/scale - 2*A*origin;
    const C = center - c*meanSquare - b*origin/scale + A*origin*origin;
    const predict = x => (A*x+B)*x+C;
    const maximum = standards[standards.length-1].x;
    if (![A,B,C].every(Number.isFinite) || !(B>0) || !(B+2*A*maximum>0))
      throw Error('未得到在定量区间内单调上升的曲线，请核对标准点或更换拟合模型。');
    const total = covariance(dy,dy);
    if (!(total > 0)) throw Error('所有标准点的响应相同，无法建立曲线。');
    const residuals = ys.map((y,i) => y-predict(xs[i]));
    const r2 = 1-covariance(residuals,residuals)/total;
    // The quadratic inverse is evaluated only inside the measured concentration interval.
    const signal = inverse ? x => (x-C)/B : predict;
    function concentration(od, low, high) {
      const eps = 1e-12*Math.max(1,Math.abs(od),Math.abs(signal(high)));
      if (od < signal(low)-eps) return {flag:'低于范围'};
      if (od > signal(high)+eps) return {flag:'高于范围'};
      if (inverse || mode === 'linear') {
        const value = inverse ? predict(od) : (od-C)/B;
        return {value:Math.min(high,Math.max(low,value)),flag:'范围内'};
      }
      let left = low, right = high;
      for (let i=0;i<64;i++) {
        const mid = (left+right)/2;
        if (signal(mid) < od) left = mid; else right = mid;
      }
      return {value:(left+right)/2,flag:'范围内'};
    }
    return {A,B,C,signal,concentration,residuals,r2};
  }
  function calculate(options) {
    const {mode,volume} = options;
    if (!Object.hasOwn(modeNames,mode) || ![10,25].includes(volume)) throw Error('未知反应体系或拟合模型。');
    const plate = plateData(options.plate), used = new Set();
    const inputs = rowsFrom(options.standards,'标准',plate,used).sort((a,b) => a.param-b.param);
    if (inputs.length < 3 || inputs[0].param !== 0)
      throw Error('请填写一行浓度为 0 的空白，以及至少两个不同浓度的非零标准。');
    if (new Set(inputs.map(s => s.param)).size !== inputs.length) throw Error('相同浓度的标准请合并为一行复孔。');
    const low = inputs[1].param, high = inputs[inputs.length-1].param;
    if (low < (volume===25 ? 20 : 125) || high>2000)
      throw Error('非零标准点请选在当前 A55865 体系的工作范围内（' + (volume===25?'20':'125') + '–2,000 µg/mL）。');
    const blank = avg(inputs[0].reads.map(r => r.raw));
    const standards = inputs.map(row => summarizeStandard(row,blank));
    const fit = fitCurve(standards,mode);
    const samples = rowsFrom(options.samples,'样品',plate,used);
    if (!samples.length) throw Error('请填写至少一个待测样品。');
    for (const sample of samples) {
      sample.wells = sample.reads.map(read => ({...read, net:read.raw-blank,
        ...fit.concentration(read.raw-blank,low,high)}));
      const flags = [...new Set(sample.wells.filter(r => r.value === undefined).map(r => r.flag))];
      sample.flag = flags.length ? flags.join('、') + '，重测' : '范围内';
      if (flags.length) continue;
      const values = sample.wells.map(r => r.value);
      sample.diluted = avg(values);
      sample.original = sample.diluted * sample.param / 1000;
      sample.originalSD = sd(values) * sample.param / 1000;
      sample.cv = sd(values) / sample.diluted * 100;
      if (![sample.original,sample.originalSD,sample.cv].every(Number.isFinite)) throw Error('计算超出数值范围，请核对样品倍数和读数。');
    }
    return {mode,volume,fit,standards,samples,blank,low,high};
  }
  if (typeof module !== 'undefined' && module.exports) module.exports = {calculate};
  if (typeof document === 'undefined') return;
  const el = id => document.getElementById('bca-'+id);
  const resultHead = ['样品','D','复孔数','稀释样均值 (µg/mL)','原样均值 (µg/µL)','原样 SD (µg/µL)','CV (%)','范围检查'];
  const wellHead = ['样品','D','孔','原始 OD','净 OD','稀释样 (µg/mL)','原样 (µg/µL)','范围检查'];
  const standardHead = ['BSA (µg/mL)','复孔数','原始 OD 均值','OD SD','净 OD 均值'];
  function equation({mode,fit}) {
    const sign = n => (n<0?' − ':' + ') + show(Math.abs(n));
    const {A,B,C} = fit;
    if (mode === 'inverse') return '浓度 = ' + show(B) + ' × 净 OD' + sign(C);
    return '净 OD = ' + (mode === 'quadratic' ? show(A) + ' × 浓度²' + sign(B) : show(B)) + ' × 浓度' + sign(C);
  }
  function table(id, headings, records, flagged = () => false) {
    const header = document.createElement('tr');
    for (const heading of headings) { const cell = document.createElement('th'); cell.scope = 'col'; cell.textContent = heading; header.append(cell); }
    el(id+'-head').replaceChildren(header);
    const body = document.createDocumentFragment();
    for (const row of records) {
      const line = document.createElement('tr');
      if (flagged(row)) line.className = 'bca-flag';
      for (const value of row) {const cell = document.createElement('td');cell.textContent = value;line.append(cell);}
      body.append(line);
    }
    el(id+'-body').replaceChildren(body);
  }
  function plot(result) {
    const svg = document.createElementNS('http://www.w3.org/2000/svg','svg');
    svg.setAttribute('viewBox','0 0 420 245');
    svg.setAttribute('role','img');svg.setAttribute('aria-label','BSA 浓度与平均净 OD 标准曲线');
    function draw(tag,attrs,label) {
      const node = document.createElementNS(svg.namespaceURI,tag);
      for (const [name,value] of Object.entries(attrs)) node.setAttribute(name,value);
      if (label !== undefined) node.textContent = label;
      svg.append(node);
    }
    const ys = [0,...result.standards.map(s => s.y),result.fit.signal(0),result.fit.signal(result.high)];
    const minY = Math.min(...ys), maxY = Math.max(...ys), ySpan = maxY-minY;
    const x = value => 56+334*value/result.high, y = value => 192-144*(value-minY)/ySpan;
    draw('path',{d:'M56 39V192H394',fill:'none',stroke:'#496569'});
    for (let i=0;i<=4;i++) {
      const tickX = result.high*i/4, tickY = minY+ySpan*i/4;
      draw('text',{x:x(tickX),y:210,'text-anchor':'middle','font-size':11},show(tickX));
      draw('text',{x:50,y:y(tickY)+4,'text-anchor':'end','font-size':11},String(Number(tickY.toPrecision(3))));
    }
    draw('text',{x:14,y:24,'font-size':13},'净 OD₅₆₂');
    draw('text',{x:222,y:235,'text-anchor':'middle','font-size':13},'BSA (µg/mL)');
    const points = Array.from({length:81},(_,i)=>{const value=result.high*i/80;return [x(value),y(result.fit.signal(value))].join(',');});
    draw('polyline',{points:points.join(' '),fill:'none',stroke:'#17645b','stroke-width':2});
    for (const s of result.standards) draw('circle',{cx:x(s.x),cy:y(s.y),r:4,stroke:'#fff','stroke-width':1,fill:'#244d70'});
    el('chart').replaceChildren(svg);
  }
  function asTSV(rows) {
    return rows.map(row => row.map(value => {
      const text = String(value).replace(/[\r\n\t]/g,' ');
      return /^[=+@-]/.test(text) && !numeric.test(text) ? "'"+text : text;
    }).join('\t')).join('\r\n');
  }
  let summary = '', full = '';
  function render(result) {
    const {mode,fit,standards,samples,volume,low,high,blank} = result;
    const fitHead = [...standardHead,mode === 'inverse' ? '浓度残差 (µg/mL)' : '净 OD 残差'];
    const fitRows = standards.map((s,i) => [s.x,s.reads.length,show(s.rawMean),show(s.rawSD),show(s.y),show(fit.residuals[i])]);
    const results = samples.map(s => [s.name,s.param,s.reads.length,show(s.diluted),show(s.original),show(s.originalSD),show(s.cv),s.flag]);
    const wells = samples.flatMap(s => s.wells.map(w => [s.name,s.param,w.well,w.raw,show(w.net),show(w.value),show(w.value*s.param/1000),w.flag]));
    table('fit',fitHead,fitRows);
    table('result',resultHead,results,row => row.at(-1) !== '范围内');
    table('well',wellHead,wells,row => row.at(-1) !== '范围内');
    plot(result);
    el('equation').textContent = equation(result) + '；R² = ' + show(fit.r2) + '（浓度单位 µg/mL）。';
    el('range').textContent = '空白均值 ' + show(blank) + ' OD。本批定量区间 ' + low + '–' + high + ' µg/mL。';
    const warnings = [];
    if (standards.some((s,i) => i && s.y<=standards[i-1].y)) warnings.push('标准点均值未逐级升高，请核对。');
    if (mode==='quadratic' && standards.length===3) warnings.push('三个点恰好确定二次曲线，需增加标准点来评估拟合。');
    el('diagnostics').textContent = warnings.join(' ');
    summary = asTSV([resultHead,...results]);
    const rawStandards = standards.flatMap(s => s.reads.map(r => [s.x,r.well,r.raw,show(r.raw-blank)]));
    full = asTSV([['BCA 562 nm','模型',modeNames[mode]],['样品 µL',volume,'工作液 µL',200],
      ['浓度单位 µg/mL',equation(result)],['二次项',fit.A,'一次项',fit.B,'截距',fit.C,'R²',fit.r2],['空白 OD',blank,'有效下限',low,'有效上限',high],[],
      resultHead,...results,[],wellHead,...wells,[],fitHead,...fitRows,[],['BSA (µg/mL)','孔','原始 OD','净 OD'],...rawStandards]);
    el('results').hidden = false;
    el('status').textContent = '已计算 ' + samples.length + ' 行样品，' + samples.filter(s=>s.original===undefined).length + ' 行含超范围复孔。';
    el('status').removeAttribute('data-error');
  }
  function invalidate() {
    el('results').hidden = true; el('status').textContent = '输入已更新，点击「计算浓度」查看结果。';
    el('status').removeAttribute('data-error');
    el('feedback').textContent='';el('fallback').hidden=true;summary='';full='';
  }
  function run() {
    invalidate();
    try {render(calculate({standards:el('standards').value,samples:el('samples').value,plate:el('plate').value,
      mode:el('model').value,volume:Number(el('volume').value)}));}
    catch (error) {el('status').textContent = error.message; el('status').setAttribute('data-error','');}
  }
  for (const id of ['standards','samples','volume','model','plate']) el(id).addEventListener('input',invalidate);
  el('run').addEventListener('click',run);
  el('example').addEventListener('click',() => {
    if ([el('plate'),el('standards'),el('samples')].some(input => input.value.trim()) &&
      !window.confirm('用合成示例替换当前输入？')) return;
    const levels=[0,125,250,500,750,1000,1500,2000];
    el('standards').value = levels.map(n => [n,(.049+n*.0008).toFixed(3),(.051+n*.0008).toFixed(3)].join('\t')).join('\n');
    el('samples').value = '示例 A\t5\t0.448\t0.452\n示例 B\t10\t1.700\t1.720';
    el('volume').value='25';el('model').value='linear';el('plate').value='';run();
  });
  el('copy').addEventListener('click',async () => {
    if (!summary) return;
    try {await navigator.clipboard.writeText(summary);el('feedback').textContent='已复制样品结果表。';}
    catch {el('fallback').value=summary;el('fallback').hidden=false;el('fallback').select();el('feedback').textContent='请复制已选中的结果表。';}
  });
  if(window.ExperiRecord){
    const add=document.createElement('button');
    add.type='button';add.id='bca-note';add.textContent='加入记录';
    el('download').after(add);
    add.onclick=()=>{
      if(!full||el('results').hidden)return;
      const settings=full.split(/\r?\n\r?\n/)[0];
      window.ExperiRecord.capture({tool:'ExperiTool',title:'BCA · 蛋白浓度与范围检查',source:'tools/bca.html',
        context:[settings,summary,el('diagnostics').textContent].filter(Boolean).join('\n\n'),
        assets:[{name:'BCA-562nm.tsv',text:full}]});
    };
  }
  el('download').addEventListener('click',() => {
    if (!full) return;
    const url = URL.createObjectURL(new Blob(['\uFEFF',full],{type:'text/tab-separated-values;charset=utf-8'}));
    const link=document.createElement('a');link.href=url;link.download='BCA-562nm.tsv';link.click();setTimeout(()=>URL.revokeObjectURL(url),2500);
  });
})();
