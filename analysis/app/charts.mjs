const NS = 'http://www.w3.org/2000/svg';
const COLORS = ['#4c72b0', '#55a868', '#e69f00', '#8e5d96', '#7b5b9b', '#28806a', '#a34670', '#687b2a'];
const INK = '#181818';
const UP = '#c62828', DOWN = '#1565c0', NEUTRAL = '#b7bdc5';
const FONT_STACK = 'Arial, sans-serif';
const MUTED = '#607b79';
const LINE = '#9fb7b2';
const MISSING = '#d6dfdd';

export const plotPalettes = {
  classic: {groups: COLORS, directions: [DOWN, NEUTRAL, UP], heat: [[59,107,150],[250,248,243],[191,72,62]], enrichment: [[253,224,221],[165,15,21]]},
  marine: {groups: ['#117a74','#d17c39','#526cb1','#946695','#688244','#ba5864'], directions: ['#147c77','#c0c8c5','#c26c32'], heat: [[20,120,115],[250,249,242],[187,95,39]], enrichment: [[225,245,237],[0,91,92]]},
  blueOrange: {groups: ['#0072b2','#d55e00','#009e73','#cc79a7','#584c86','#95680d'], directions: ['#0072b2','#bac0c7','#d55e00'], heat: [[0,105,163],[250,249,245],[197,83,0]], enrichment: [[234,242,252],[20,66,132]]},
};

const finite = (value) => value == null || value === '' || !Number.isFinite(Number(value)) ? null : Number(value);
const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
const shortLabel = (value, max = 18) => {
  const chars = Array.from(String(value ?? ''));
  return chars.length > max ? chars.slice(0, Math.max(1, max - 1)).join('') + '…' : chars.join('');
};
const estimatedTextWidth = (value, size = 11) => [...String(value ?? '')].reduce((sum, char) => sum + (char.codePointAt(0) > 255 ? size : size * .58), 0);
const fitLabel = (value, maxWidth, size = 10) => {
  const chars = Array.from(String(value ?? ''));
  if (estimatedTextWidth(chars.join(''), size) <= maxWidth) return chars.join('');
  let visible = '';
  for (const char of chars) {
    if (estimatedTextWidth(visible + char + '…', size) > maxWidth) break;
    visible += char;
  }
  return visible + '…';
};
const formatNumber = (value) => {
  if (!Number.isFinite(value)) return '';
  if (Math.abs(value) >= 1e5 || (Math.abs(value) > 0 && Math.abs(value) < 1e-3)) return value.toExponential(2);
  return Number(value.toPrecision(3)).toString();
};
function linearTicks(min, max, target = 4) {
  const span = max - min;
  if (!Number.isFinite(span) || span <= 0) return [min, max];
  const raw = span / target;
  const magnitude = 10 ** Math.floor(Math.log10(raw));
  const normalized = raw / magnitude;
  const multiplier = normalized <= 1 ? 1 : normalized <= 2 ? 2 : normalized <= 2.5 ? 2.5 : normalized <= 5 ? 5 : 10;
  const step = multiplier * magnitude;
  const values = [];
  for (let value = Math.ceil(min / step - 1e-10) * step; value <= max + step * 1e-9 && values.length < 8; value += step) {
    values.push(Number(value.toPrecision(12)));
  }
  return values.length >= 2 ? values : [min, (min + max) / 2, max];
};
function element(tag, attrs = {}, parent = null) {
  const node = document.createElementNS(NS, tag);
  for (const [key, value] of Object.entries(attrs)) {
    if (value !== undefined && value !== null) node.setAttribute(key, String(value));
  }
  if (parent) parent.appendChild(node);
  return node;
}

function text(svg, value, x, y, options = {}) {
  const size = options.size || 12;
  const weight = options.weight || 450;
  const fill = options.fill || INK;
  const node = element('text', {
    x, y, fill, 'font-size': size, 'font-weight': weight, 'font-family': FONT_STACK,
    style: 'font-family:Arial,sans-serif !important;font-size:' + size + 'px !important;font-weight:' + weight + ' !important;fill:' + fill + ' !important;',
    'text-anchor': options.anchor || 'middle', transform: options.transform,
  }, svg);
  node.textContent = value == null ? '' : String(value);
  if (options.title) {
    const title = element('title', {}, node);
    title.textContent = String(options.title);
  }
  return node;
}
function makeSvg(container, width, height, label) {
  container.replaceChildren();
  const svg = element('svg', {
    xmlns: NS, viewBox: `0 0 ${width} ${height}`, role: 'img', 'aria-label': label,
    preserveAspectRatio: 'xMidYMid meet', 'font-family': FONT_STACK, 'font-size': '12',
  }, container);
  svg.style.background = '#ffffff';
  return svg;
}

function empty(container, message) {
  container.replaceChildren();
  const note = document.createElement('p');
  note.className = 'chart-empty';
  note.textContent = message;
  container.append(note);
}

function axes(svg, box, xLabel, yLabel, xTicks, yTicks, xMap, yMap, formatX = (v) => v, formatY = (v) => v) {
  const { left, top, width, height, font = 13, xLabelOffset = 43 } = box;
  element('path', { d: `M${left} ${top + height}V${top} M${left} ${top + height}H${left + width}`, fill: 'none', stroke: INK, 'stroke-width': 1.25 }, svg);
  for (const value of xTicks) {
    const x = xMap(value);
    element('path', { d: `M${x} ${top + height}v5`, fill: 'none', stroke: INK, 'stroke-width': 1 }, svg);
    text(svg, formatX(value), x, top + height + 20, { fill: INK, size: font });
  }
  for (const value of yTicks) {
    const y = yMap(value);
    element('path', { d: `M${left - 5} ${y}h5`, fill: 'none', stroke: INK, 'stroke-width': 1 }, svg);
    text(svg, formatY(value), left - 9, y + 4, { fill: INK, size: font, anchor: 'end' });
  }
  text(svg, xLabel, left + width / 2, top + height + xLabelOffset, { size: font + 2, weight: 650 });
  text(svg, yLabel, 18, top + height / 2, { size: font + 2, weight: 650, transform: `rotate(-90 18 ${top + height / 2})` });
}

export function groupNames(design = []) {
  return [...new Set(design.filter((row) => !row.exclude).map((row) => String(row.group || '').trim()).filter(Boolean))];
}

export function groupColors(design = []) {
  const groups = groupNames(design);
  const overrides = new Map(design.filter(row=>!row.exclude && /^#[0-9a-f]{6}$/i.test(row.plotColor || '')).map(row=>[row.group,row.plotColor]));
  return Object.fromEntries(groups.map((group, i) => [group, overrides.get(group) || COLORS[i % COLORS.length]]));
}

function groupLookup(design = []) {
  const map = new Map();
  for (const row of design) {
    if (row.exclude) continue;
    const group = String(row.group || '').trim();
    for (const name of [row.run, row.sample]) if (name != null) map.set(String(name), group);
  }
  return map;
}

function getGroup(sample, lookup) {
  return lookup.get(String(sample)) || '';
}

function drawLegend(svg, entries, x, y) {
  let yy = y;
  for (const [label, color] of entries) {
    element('circle', { cx: x, cy: yy - 4, r: 4, fill: color }, svg);
    const visible = shortLabel(label || 'Ungrouped', 20);
    text(svg, visible, x + 9, yy, { anchor: 'start', size: 11, fill: MUTED, title: label || 'Ungrouped' });
    yy += 18;
  }
}

function averageLinkage(size, distance) {
  if (size < 2) return null;
  const clusters = Array.from({length:size}, (_, i) => ({i, order:[i], size:1, height:0}));
  const distances = Array.from({length:size}, (_, i) =>
    Array.from({length:size}, (_, j) => i === j ? 0 : distance(i, j)));
  if (distances.some(row => row.some(value => !Number.isFinite(value)))) return null;
  while (clusters.length > 1) {
    let best = Infinity, first = 0, second = 1;
    for (let i = 0; i < clusters.length; i++) {
      for (let j = i + 1; j < clusters.length; j++) {
        const value = distances[clusters[i].i][clusters[j].i];
        if (value < best) { best = value; first = i; second = j; }
      }
    }
    const a = clusters[first], b = clusters[second];
    for (const other of clusters) {
      if (other === a || other === b) continue;
      distances[a.i][other.i] = distances[other.i][a.i] =
        (a.size * distances[a.i][other.i] + b.size * distances[b.i][other.i]) / (a.size + b.size);
    }
    clusters.splice(second, 1);
    clusters[first] = {i:a.i, a, b, size:a.size+b.size, height:best, order:[...a.order,...b.order]};
  }
  return clusters[0];
}

function drawTree(svg, tree, start, step, baseline, depth, vertical = false) {
  if (!tree?.height) return;
  const positions = new Map(tree.order.map((id, i) => [id, start + (i+.5)*step]));
  function branch(node) {
    if (!node.a) return [positions.get(node.i), baseline];
    const [x1,y1] = branch(node.a), [x2,y2] = branch(node.b);
    const level = baseline - depth * node.height / tree.height;
    const path = vertical ? `M${y1} ${x1}H${level}V${x2}H${y2}` : `M${x1} ${y1}V${level}H${x2}V${y2}`;
    element('path',{d:path,stroke:INK,'stroke-width':1.15,fill:'none','data-dendrogram':vertical?'row':'column'},svg);
    return [(x1+x2)/2,level];
  }
  branch(tree);
}

function diverging(value, low, high, stops = plotPalettes.classic.heat) {
  if (value == null) return MISSING;
  const t = clamp((value-low)/(high-low),0,1);
  const midpoint = stops[1];
  const edge = t < .5 ? stops[0] : stops[2];
  const weight = Math.abs(t * 2 - 1);
  return 'rgb(' + midpoint.map((v,i)=>Math.round(v+(edge[i]-v)*weight)).join(',') + ')';
}

function colorBar(svg, x, y, height, low, high, label, stops) {
  text(svg,label,x,y-10,{anchor:'start',size:12,weight:650});
  for (let i = 0; i < 48; i++) {
    const t = (i+.5)/48;
    element('rect',{x,y:y+i*height/48,width:15,height:height/48+.15,fill:diverging(high-t*(high-low),low,high,stops)},svg);
  }
  element('rect',{x,y,width:15,height,fill:'none',stroke:INK},svg);
  for (const t of [0,.25,.5,.75,1]) text(svg,formatNumber(high-t*(high-low)),x+22,y+t*height+4,{anchor:'start',size:11});
  element('rect',{x,y:y+height+15,width:13,height:10,fill:MISSING},svg);
  text(svg,'Missing',x+21,y+height+24,{anchor:'start',size:10});
}

function groupStripLegend(svg, entries, y, width) {
  let x=28, row=0;
  for (const [group,color] of entries) {
    const label=fitLabel(group,135,12);
    const advance=estimatedTextWidth(label,12)+36;
    if (x+advance>width-15 && x>28) { x=28; row++; }
    const yy=y+20*row;
    element('rect',{x,y:yy-11,width:13,height:10,fill:color},svg);
    text(svg,label,x+19,yy,{size:12,anchor:'start',title:group});
    x+=advance;
  }
  return 20*row;
}

export function drawCorrelation(container, sampleIds = [], correlation = [], design = [], {cluster=true, zoom=true, method='pearson', title='', heat} = {}) {
  if (!Array.isArray(correlation) || !correlation.length || !sampleIds.length) return empty(container,'分析结果未提供样本相关矩阵。');
  const n=Math.min(sampleIds.length,correlation.length);
  const ids=Array.from({length:n},(_,i)=>i);
  const tree=cluster ? averageLinkage(n,(i,j)=>{
    const r=finite(correlation[i]?.[j]); return r==null?NaN:Math.max(0,1-r);
  }) : null;
  const order=tree?.order??ids;
  const values=ids.flatMap(i=>ids.map(j=>finite(correlation[i]?.[j])).filter(v=>v!=null));
  const low=zoom&&values.length ? Math.max(-1,Math.min(.95,Math.floor(Math.min(...values)*100)/100)) : -1;
  const cell=n<9?52:n<18?38:n<28?26:17;
  const left=tree?84:36, side=n*cell;
  const lookup=groupLookup(design);
  const colors=groupColors(design);
  const visibleGroups=[...new Set(sampleIds.slice(0,n).map(sample=>getGroup(sample,lookup)))];
  const legend=visibleGroups.map(group=>[group || 'Ungrouped',colors[group] || MISSING]);
  const sampleLabelWidth = Math.min(96, Math.max(30, ...sampleIds.slice(0,n).map(id => estimatedTextWidth(id,12))));
  const scaleX = left + side + sampleLabelWidth + 19;
  const legendX = scaleX + 83;
  const width=Math.max(460,legendX+Math.max(70,...legend.map(([label])=>estimatedTextWidth(shortLabel(label,20),11)))+25);
  const top=105;
  const height=Math.max(top+side+83,top+42+legend.length*18);
  const methodLabel=method==='spearman'?'Spearman':'Pearson';
  const svg=makeSvg(container,width,height,methodLabel+' sample correlation heatmap');
  const heading=title || methodLabel+' sample correlation';
  text(svg,fitLabel(heading,width-30,27),width/2,30,{size:27,weight:750,title:heading});
  text(svg,'Group',legendX,top+4,{anchor:'start',size:12,weight:650});
  drawLegend(svg,legend,legendX+4,top+25);
  drawTree(svg,tree,left,cell,top-22,39);
  drawTree(svg,tree,top,cell,left-7,64,true);
  order.forEach((i,a)=>{
    const sample=sampleIds[i], x=left+(a+.5)*cell, y=top+(a+.55)*cell;
    element('rect',{x:left+a*cell,y:top-15,width:cell,height:8,fill:colors[getGroup(sample,lookup)]||MISSING},svg);
    text(svg,fitLabel(sample,sampleLabelWidth,12),left+side+6,y+4,{size:12,anchor:'start',title:sample});
    text(svg,fitLabel(sample,89,11),x,top+side+13,{size:11,anchor:'end',transform:`rotate(-52 ${x} ${top+side+13})`,title:sample});
    order.forEach((j,b)=>{
      const value=finite(correlation[i]?.[j]);
      const cellNode=element('rect',{x:left+b*cell,y:top+a*cell,width:cell,height:cell,fill:diverging(value,low,1,heat),stroke:'#fff','stroke-width':.65},svg);
      element('title',{},cellNode).textContent=`${sample} × ${sampleIds[j]}: ${value==null?'Missing':value.toFixed(4)}`;
    });
  });
  element('rect',{x:left,y:top,width:side,height:side,fill:'none',stroke:INK},svg);
  colorBar(svg,scaleX,top+10,Math.min(180,Math.max(58,side-12)),low,1,method==='spearman'?'Spearman ρ':'Pearson r',heat);
}

// 95% normal-reference contour based on the observed score covariance.
function pcaContour(points) {
  if (points.length < 3) return [];
  const mean = key => points.reduce((sum,p) => sum + p[key], 0) / points.length;
  const mx = mean('x'), my = mean('y');
  const cov = (a,b) => points.reduce((sum,p) => sum + (p[a] - (a==='x'?mx:my)) * (p[b] - (b==='x'?mx:my)),0) / (points.length-1);
  const xx = cov('x','x'), yy = cov('y','y'), xy = cov('x','y');
  if (xx <= 0 || yy <= 0 || xx*yy-xy*xy <= xx*yy*1e-10) return [];
  const major = Math.sqrt(xx);
  const offAxis = xy / major;
  const minor = Math.sqrt(yy-offAxis**2);
  const radius = Math.sqrt(5.9914645471);
  return Array.from({length:49},(_,i)=>{
    const angle = i * Math.PI / 24;
    return {x:mx+radius*major*Math.cos(angle), y:my+radius*(offAxis*Math.cos(angle)+minor*Math.sin(angle))};
  });
}

function pcaMark(parent,x,y,fill,index,size=8.2) {
  const style={fill,stroke:'#fff','stroke-width':1.1};
  if (index % 3 === 1) return element('rect',{x:x-size,y:y-size,width:size*2,height:size*2,...style},parent);
  if (index % 3 === 2) return element('path',{d:'M'+x+' '+(y-size-1)+'L'+(x-size-1)+' '+(y+size)+'H'+(x+size+1)+'Z',...style},parent);
  return element('circle',{cx:x,cy:y,r:size,...style},parent);
}

export function drawPca(container, pca, sampleIds = [], design = [], {ellipses = true, labels = true, title = 'Sample principal component analysis', ungroupedColor = COLORS[0]} = {}) {
  const scores = pca?.scores;
  if (!Array.isArray(scores) || !scores.length) return empty(container, '分析结果未提供 PCA 分数。');
  const lookup = groupLookup(design);
  const points = scores.map((row, i) => {
    const x = finite(Array.isArray(row) ? row[0] : row?.PC1 ?? row?.pc1);
    const y = finite(Array.isArray(row) ? row[1] : row?.PC2 ?? row?.pc2);
    const sample = sampleIds[i] ?? row?.sample ?? row?.sampleId ?? 'Sample ' + (i + 1);
    return {x,y,sample,group:getGroup(sample,lookup)};
  }).filter(point => point.x != null && point.y != null);
  if (!points.length) return empty(container, 'PCA 分数没有可显示的 PC1 / PC2 数值。');
  const groups = [...new Set(points.map(point => point.group))];
  const colors = groupColors(design);
  const contours = ellipses ? groups.filter(Boolean).map(group => ({
    group, points:pcaContour(points.filter(point => point.group === group)),
  })).filter(contour=>contour.points.length) : [];
  const bounds = [...points, ...contours.flatMap(contour=>contour.points)];
  // Center a wrapped legend above the axes, keeping the panel usable at journal column width.
  const width = 640, legendRows = [[]];
  let used = 0;
  for (const group of groups) {
    const label = fitLabel(group || 'Ungrouped', 156, 15);
    const span = estimatedTextWidth(label, 15) + 39;
    if (used + span > width - 76 && used) { legendRows.push([]); used = 0; }
    legendRows.at(-1).push({group, label, span});
    used += span;
  }
  const box = {left:80, top:72 + legendRows.length*24, width:width-114, height:336, font:17};
  const height = box.top + box.height + 64;
  function limits(key) {
    const v=bounds.map(point=>point[key]), min=Math.min(...v), max=Math.max(...v);
    const padding=(max-min || 1)*.10;
    return [min-padding,max+padding];
  }
  const [minX,maxX]=limits('x'), [minY,maxY]=limits('y');
  const xMap=v=>box.left+(v-minX)/(maxX-minX)*box.width;
  const yMap=v=>box.top+box.height-(v-minY)/(maxY-minY)*box.height;
  const svg=makeSvg(container,width,height,title);
  text(svg,fitLabel(title,width-34,31),width/2,38,{size:31,weight:750,title});
  const variance=Array.isArray(pca.variance) ? pca.variance : [];
  const axisLabel=(n,value)=>'PC'+n+(value != null && Number.isFinite(Number(value)) ? ' ('+(Number(value)<=1?Number(value)*100:Number(value)).toFixed(1)+'%)' : '');
  axes(svg,box,axisLabel(1,variance[0]),axisLabel(2,variance[1]),linearTicks(minX,maxX,5),linearTicks(minY,maxY,5),xMap,yMap,formatNumber,formatNumber);
  const color=group=>Object.hasOwn(colors,group)?colors[group]:ungroupedColor;
  for (const contour of contours) {
    const d=contour.points.map((point,i)=>(i===0?'M':'L')+xMap(point.x).toFixed(2)+' '+yMap(point.y).toFixed(2)).join(' ')+' Z';
    const path=element('path',{d,fill:'none',stroke:color(contour.group),'stroke-width':2.45,'stroke-dasharray':'8 5',opacity:0.85,'data-pca-contour':contour.group},svg);
    element('title',{},path).textContent=contour.group+' · 95% normal-reference contour';
  }
  const marks = points.map(point => ({ point, x:xMap(point.x), y:yMap(point.y) }));
  for (const { point, x, y } of marks) {
    const mark = pcaMark(svg, x, y, color(point.group), groups.indexOf(point.group));
    element('title', {}, mark).textContent = point.sample + ' · ' + (point.group || 'Ungrouped') +
      ' · PC1 ' + point.x.toPrecision(4) + ' · PC2 ' + point.y.toPrecision(4);
  }
  if (labels && marks.length <= 24) {
    const occupied = marks.map(({x,y}) => [x-9,y-9,x+9,y+9]);
    for (const { point, x, y } of marks) {
      const label = shortLabel(point.sample, 14);
      const labelWidth = estimatedTextWidth(label, 12) + 2;
      const candidates = [[x+11,y-14], [x+11,y+4], [x-labelWidth-11,y-14], [x-labelWidth-11,y+4],
        [x-labelWidth/2,y-23], [x-labelWidth/2,y+10]];
      const placement = candidates.find(([left,top]) => {
        const right = left + labelWidth, bottom = top + 12;
        return left >= box.left && right <= box.left+box.width && top >= box.top && bottom <= box.top+box.height &&
          !occupied.some(([a,b,c,d]) => left < c && right > a && top < d && bottom > b);
      });
      if (!placement) continue;
      const [left, top] = placement;
      occupied.push([left,top,left+labelWidth,top+12]);
      text(svg,label,left,top+10,{anchor:'start',size:12,fill:INK,title:point.sample});
    }
  }
  legendRows.forEach((row, line) => {
    let x = (width - row.reduce((total, item) => total + item.span, 0)) / 2 + 9;
    const y = 62 + line * 24;
    for (const {group, label, span} of row) {
      pcaMark(svg, x, y, color(group), groups.indexOf(group), 6.5);
      text(svg, label, x+14, y+5, {anchor:'start',size:15,fill:INK,title:group || 'Ungrouped'});
      x += span;
    }
  });
}

function quantile(sorted, q) {
  if (!sorted.length) return null;
  const pos = (sorted.length - 1) * q;
  const lower = Math.floor(pos);
  const upper = Math.ceil(pos);
  return sorted[lower] + (sorted[upper] - sorted[lower]) * (pos - lower);
}

export function drawDistributions(container, sampleIds = [], distributions = [], design = [], options = {}) {
  if (!Array.isArray(distributions) || !distributions.length) return empty(container, '分析结果未提供样本分布数据。');
  const rows = sampleIds.map((sample, i) => {
    const raw = Array.isArray(distributions[i]) ? distributions[i] : distributions?.[sample];
    const values = Array.isArray(raw) ? raw.map(finite).filter((v) => v != null).sort((a, b) => a - b) : [];
    if (!values.length) return { sample, values, stats: null };
    return { sample, values, stats: { min: values[0], q1: quantile(values, .25), median: quantile(values, .5), q3: quantile(values, .75), max: values.at(-1) } };
  });
  const valid = rows.filter((row) => row.stats);
  if (!valid.length) return empty(container, '分布数据中没有可显示的数值。');
  const lookup = groupLookup(design);
  const groups = [...new Set(rows.map((row) => getGroup(row.sample, lookup)))];
  const colors = groupColors(design);
  const gaps = rows.map((row,i) => i && getGroup(row.sample,lookup)!==getGroup(rows[i-1].sample,lookup) ? 18 : 0);
  const positions=[];
  let position=30;
  rows.forEach((row,i)=>{ position+=gaps[i]; positions.push(position); position+=58; });
  const left = 75;
  const plotWidth = Math.max(300, position-1);
  const offset=(plotWidth-(position-1))/2;
  const legendX = left + plotWidth + 28;
  const legendTextWidth = Math.max(0, ...groups.map((group) => estimatedTextWidth(shortLabel(group || 'Ungrouped', 20), 13)));
  const width = legendX + 9 + legendTextWidth + 25;
  const angled = rows.some(row => estimatedTextWidth(row.sample,11) > 51);
  const box = {left,top:57,width:plotWidth,height:228,font:15,xLabelOffset:angled?101:43};
  const height = Math.max(box.top+box.height+box.xLabelOffset+21, 92+groups.length*18);
  const min = Math.min(...valid.map((r) => r.stats.min));
  const max = Math.max(...valid.map((r) => r.stats.max));
  const pad = (max - min || 1) * .06;
  const yMin = min - pad;
  const yMax = max + pad;
  const yMap = (v) => box.top + box.height - (v - yMin) / (yMax - yMin) * box.height;
  const title = options.title || 'Sample abundance distributions';
  const svg = makeSvg(container, width, height, title);
  text(svg, fitLabel(title,width-24,25), width/2, 33, {size:25,weight:750,title});
  axes(svg, box, options.xLabel ?? 'Sample', options.yLabel ?? 'Matrix value', [], linearTicks(yMin,yMax,4), (v) => v, yMap, (v) => v, formatNumber);
  rows.forEach((row, i) => {
    const x = box.left + offset + positions[i];
    const sample = String(row.sample);
    const label = estimatedTextWidth(sample,11)>119 ? fitLabel(sample.slice(0,-5),83,11)+sample.slice(-5) : sample;
    const y = box.top+box.height+(angled?16:20);
    text(svg,label,x,y,{size:12,title:sample, ...(angled?{anchor:'end',transform:'rotate(-44 '+x+' '+y+')'}:{})});
    if (!row.stats) return;
    const { min: lo, q1, median, q3, max: hi } = row.stats;
    const color = colors[getGroup(row.sample, lookup)] || MISSING;
    element('path', { d: 'M' + x + ' ' + yMap(lo) + 'V' + yMap(hi) + ' M' + (x - 8) + ' ' + yMap(lo) + 'H' + (x + 8) + ' M' + (x - 8) + ' ' + yMap(hi) + 'H' + (x + 8), fill: 'none', stroke: INK, 'stroke-width': 1.3 }, svg);
    element('rect', { x: x - 16, y: yMap(q3), width: 32, height: Math.max(1, yMap(q1) - yMap(q3)), fill: color, 'fill-opacity': .42, stroke: INK, 'stroke-width': 1.3 }, svg);
    const mark=element('path', { d: 'M' + (x - 16) + ' ' + yMap(median) + 'H' + (x + 16), fill: 'none', stroke: INK, 'stroke-width': 2 }, svg);
    const detail = element('title', {}, mark);
    detail.textContent = String(row.sample) + '\nn=' + row.values.length + '\nmedian=' + median.toPrecision(4);
  });
  text(svg,'Group',legendX,box.top+4,{anchor:'start',size:12,weight:650});
  drawLegend(svg, groups.map((group) => [group || 'Ungrouped', colors[group] || MISSING]), legendX+4, box.top+25);
}

function matrixPayload(input) {
  if (Array.isArray(input)) {
    return { values: input, featureIds: Array.isArray(input.featureIds) ? input.featureIds : [], imputedMask: null, mode: '', usesObserved: false };
  }
  if (!input || typeof input !== 'object') return { values: null, featureIds: [], imputedMask: null, mode: '', usesObserved: false };
  const usesObserved = Array.isArray(input.observedMatrix);
  const values = usesObserved ? input.observedMatrix : Array.isArray(input.matrix) ? input.matrix : Array.isArray(input.values) ? input.values : null;
  return {
    values,
    featureIds: Array.isArray(input.featureIds) ? input.featureIds : [],
    imputedMask: Array.isArray(input.imputedMask) ? input.imputedMask : null,
    mode: String(input.mode || ''),
    usesObserved,
  };
}

function locateFeatureRow(payload, featureId) {
  if (!Array.isArray(payload.values)) return -1;
  if (payload.featureIds.length) return payload.featureIds.findIndex((id) => String(id) === String(featureId));
  if (typeof featureId === 'number' && Number.isInteger(featureId) && featureId >= 0 && featureId < payload.values.length) return featureId;
  if (payload.values.length === 1) return 0;
  return -1;
}

function groupsForSamples(sampleIds, design) {
  const lookup = groupLookup(design);
  return sampleIds.map((sample) => getGroup(sample, lookup) || 'Ungrouped');
}

function colorsForGroups(groups, design) {
  const palette = groupColors(design);
  const result = {};
  groups.forEach((group, index) => { result[group] = palette[group] || COLORS[index % COLORS.length]; });
  return result;
}

function drawGroupLegend(svg, groups, colors, x, y, maxTextWidth, includeMean = false) {
  let yy = y;
  for (const group of groups) {
    const color = colors[group] || COLORS[0];
    element('circle', { cx: x, cy: yy - 4, r: 4, fill: color }, svg);
    text(svg, fitLabel(group, maxTextWidth, 11), x + 10, yy, { anchor: 'start', size: 11, fill: MUTED, title: group });
    yy += 18;
  }
  if (includeMean) {
    const d = 'M' + x + ' ' + (yy - 9) + 'L' + (x + 5) + ' ' + (yy - 4) + 'L' + x + ' ' + (yy + 1) + 'L' + (x - 5) + ' ' + (yy - 4) + 'Z';
    element('path', { d, fill: INK, stroke: '#ffffff', 'stroke-width': 1, 'data-point-type': 'group-mean-legend' }, svg);
    text(svg, 'Group mean', x + 10, yy, { anchor: 'start', size: 11, fill: MUTED });
  }
}

function abundanceAxisLabel(mode) {
  if (mode === 'counts') return 'log2 CPM（prior count = 2）';
  if (mode === 'expression') return 'log₂ expression';
  if (mode === 'proteomics') return 'log₂ protein abundance';
  return 'Matrix value';
}

export function drawFeatureAbundance(container, featureId, matrix, sampleIds = [], design = []) {
  const payload = matrixPayload(matrix);
  const ids = Array.isArray(sampleIds) ? sampleIds : [];
  if (!Array.isArray(payload.values) || !payload.values.length || !ids.length) {
    return empty(container, '分析结果未提供可绘制的 feature × sample 矩阵。');
  }
  const rowIndex = locateFeatureRow(payload, featureId);
  if (rowIndex < 0) return empty(container, featureId ? '当前结果中找不到此 ID，请选择完整的蛋白组或基因 ID。' : '在上方选择一个蛋白组或基因，查看各样本的观测值。');
  const raw = payload.values[rowIndex];
  if (!Array.isArray(raw)) return empty(container, '所选 feature 没有可读取的样本矩阵行。');
  const sampleGroups = groupsForSamples(ids, design);
  const points = ids.map((sample, index) => {
    const isImputed = !payload.usesObserved && Boolean(payload.imputedMask?.[rowIndex]?.[index]);
    return { sample: String(sample), group: sampleGroups[index], value: isImputed ? null : finite(raw[index]) };
  });
  const observed = points.filter((point) => point.value != null);
  if (!observed.length) return empty(container, '所选 feature 在全部样本中均无可用观测值。');
  const groups = [...new Set(observed.map((point) => point.group))];
  const colors = colorsForGroups(groups, design);
  const means = groups.map((group) => {
    const values = observed.filter((point) => point.group === group).map((point) => point.value);
    return { group, value: values.reduce((sum, value) => sum + value, 0) / values.length, n: values.length, total: points.filter((point) => point.group === group).length };
  });
  const min = Math.min(...observed.map((point) => point.value));
  const max = Math.max(...observed.map((point) => point.value));
  const pad = (max - min) * .1 || Math.max(Math.abs(min) * .06, .5);
  const yMin = min - pad;
  const yMax = max + pad;
  const yMap = (value) => 28 + 250 - (value - yMin) / (yMax - yMin) * 250;
  const longestGroup = Math.max(0, ...groups.map((group) => estimatedTextWidth(group, 10)));
  const desiredSlot = Math.min(150, Math.max(82, longestGroup + 24));
  const plotWidth = Math.min(7000, Math.max(390, groups.length * desiredSlot));
  const slot = plotWidth / groups.length;
  const box = { left: 74, top: 28, width: plotWidth, height: 250 };
  const legendX = box.left + box.width + 28;
  const legendTextWidth = Math.min(230, Math.max(100, ...groups.map((group) => estimatedTextWidth(group, 11))));
  const width = legendX + 12 + legendTextWidth + 26;
  const height = Math.max(360, box.top + box.height + 78, 42 + (groups.length + 1) * 18 + 20);
  const svg = makeSvg(container, width, height, 'Feature ' + String(featureId) + ' · sample abundance and group means');
  const xMap = (value) => box.left + (value + .5) * slot;
  axes(
    svg, box, 'Group', abundanceAxisLabel(payload.mode),
    groups.map((_, index) => index),
    linearTicks(yMin, yMax, 4),
    xMap, yMap,
    (value) => fitLabel(groups[Math.round(value)] || '', Math.max(24, slot - 6), groups.length > 35 ? 8 : 10),
    formatNumber,
  );
  const groupIndices = new Map(groups.map((group, index) => [group, index]));
  const positions = new Map(groups.map((group) => [group, 0]));
  const totals = new Map(groups.map((group) => [group, points.filter((point) => point.group === group).length]));
  for (const point of observed) {
    const index = groupIndices.get(point.group);
    const ordinal = positions.get(point.group);
    const total = totals.get(point.group);
    positions.set(point.group, ordinal + 1);
    const spread = Math.min(42, slot * .42);
    const offset = total > 1 ? ((ordinal / (total - 1)) - .5) * spread : 0;
    const x = xMap(index) + offset;
    const circle = element('circle', {
      cx: x, cy: yMap(point.value), r: 4.4, fill: colors[point.group] || COLORS[0],
      stroke: '#ffffff', 'stroke-width': 1.2, 'data-point-type': 'sample',
      'data-sample-id': point.sample, 'data-group': point.group, 'data-value': point.value,
    }, svg);
    const title = element('title', {}, circle);
    title.textContent = point.sample + ' · ' + point.group + '\n' + abundanceAxisLabel(payload.mode) + ': ' + formatNumber(point.value);
  }
  for (const mean of means) {
    const x = xMap(groupIndices.get(mean.group));
    const y = yMap(mean.value);
    const d = 'M' + x + ' ' + (y - 6) + 'L' + (x + 6) + ' ' + y + 'L' + x + ' ' + (y + 6) + 'L' + (x - 6) + ' ' + y + 'Z';
    const marker = element('path', { d, fill: INK, stroke: '#ffffff', 'stroke-width': 1.5, 'data-point-type': 'group-mean', 'data-group': mean.group, 'data-value': mean.value }, svg);
    const title = element('title', {}, marker);
    title.textContent = mean.group + ' mean: ' + formatNumber(mean.value) + '\nn=' + mean.n + '/' + mean.total + ' observed samples';
  }
  drawGroupLegend(svg, groups, colors, legendX, 43, legendTextWidth, true);
  text(svg, 'Points: observed values · diamonds: group means · no imputation', box.left, height - 8, { anchor: 'start', size: 10, fill: MUTED });
}

export function drawMissingness(container, sampleIds = [], matrix, design = []) {
  const payload = matrixPayload(matrix);
  const ids = Array.isArray(sampleIds) ? sampleIds : [];
  if (!Array.isArray(payload.values) || !payload.values.length || !ids.length) {
    return empty(container, '分析结果未提供可绘制的 feature × sample 矩阵。');
  }
  const denominator = payload.values.length;
  const groups = groupsForSamples(ids, design);
  const groupNames = [...new Set(groups)];
  const colors = colorsForGroups(groupNames, design);
  const rows = ids.map((sample, column) => {
    let missing = 0;
    for (let row = 0; row < denominator; row += 1) {
      const values = payload.values[row];
      const imputed = !payload.usesObserved && Boolean(payload.imputedMask?.[row]?.[column]);
      if (imputed || !Array.isArray(values) || finite(values[column]) == null) missing += 1;
    }
    return { sample: String(sample), group: groups[column], missing, denominator, proportion: missing / denominator };
  });
  const left = 72;
  const plotWidth = Math.max(470, ids.length * 64);
  const slot = plotWidth / ids.length;
  const box = { left, top: 30, width: plotWidth, height: 242 };
  const yMap = (value) => box.top + box.height - value * box.height;
  const legendX = box.left + box.width + 26;
  const legendTextWidth = Math.min(220, Math.max(100, ...groupNames.map((group) => estimatedTextWidth(group, 11))));
  const width = legendX + 12 + legendTextWidth + 24;
  const height = Math.max(390, 45 + groupNames.length * 18);
  const svg = makeSvg(container, width, height, 'Missing features by sample');
  axes(svg, box, '', 'Missing features (%)', [], [0, .25, .5, .75, 1], (value) => value, yMap, (value) => value, (value) => Math.round(value * 100) + '%');
  rows.forEach((row, index) => {
    const x = box.left + slot * (index + .5);
    const y = yMap(row.proportion);
    const barWidth = Math.min(34, slot * .58);
    const rect = element('rect', {
      x: x - barWidth / 2, y, width: barWidth, height: Math.max(0, box.top + box.height - y),
      fill: colors[row.group] || COLORS[0], opacity: .78, 'data-sample-id': row.sample,
      'data-group': row.group, 'data-missing-numerator': row.missing,
      'data-missing-denominator': row.denominator, 'data-missing-proportion': row.proportion,
    }, svg);
    const title = element('title', {}, rect);
    title.textContent = row.sample + ' · ' + row.group + '\nMissing: ' + row.missing + '/' + row.denominator + ' (' + (row.proportion * 100).toFixed(1) + '%)';
    element('circle', { cx: x, cy: y, r: 2.8, fill: colors[row.group] || COLORS[0], 'data-point-type': 'missingness' }, svg);
    element('path', { d: 'M' + x + ' ' + (box.top + box.height) + 'v5', fill: 'none', stroke: INK, 'stroke-width': 1 }, svg);
    const labelY = box.top + box.height + 23;
    const labelSize = ids.length > 30 ? 8 : 10;
    const labelWidth = Math.max(18, Math.min(slot - 5, 66));
    const transform = ids.length > 12 ? 'rotate(-45 ' + x + ' ' + labelY + ')' : undefined;
    text(svg, fitLabel(row.sample, labelWidth, labelSize), x, labelY, {
      anchor: ids.length > 12 ? 'end' : 'middle', size: labelSize, fill: MUTED, transform, title: row.sample,
    });
  });
  drawGroupLegend(svg, groupNames, colors, legendX, 43, legendTextWidth, false);
  text(svg, 'Based on all features, before imputation', box.left, height - 7, { anchor: 'start', size: 10, fill: MUTED });
  text(svg, 'Sample', box.left + box.width / 2, height - 7, { size: 11, weight: 650 });
}

function pointValue(row, key) {
  if (key === 'logFC') return finite(row.logFC ?? row.log2FC);
  if (key === 'PValue') return finite(row.PValue ?? row.pValue ?? row.pvalue);
  return finite(row.FDR ?? row.fdr ?? row.adjPValue);
}

function activeThreshold(row, metric, threshold, lfcThreshold) {
  const value = pointValue(row, metric);
  const lfc = pointValue(row, 'logFC');
  return value != null && value <= threshold && lfc != null && Math.abs(lfc) >= lfcThreshold;
}

export function drawVolcano(container, differential = [], options = {}) {
  const [lowerColor, otherColor, higherColor] = options.directions || plotPalettes.classic.directions;
  const metric=options.metric==='PValue'?'PValue':'FDR';
  const threshold=Math.max(1e-300,Number(options.threshold)||.05);
  const lfcThreshold=Math.max(0,Number(options.lfcThreshold)||0);
  const valid=differential.flatMap(row=>{
    const x=pointValue(row,'logFC'), value=pointValue(row,metric);
    if (x==null || value==null || value<0 || value>1) return [];
    const direction=activeThreshold(row,metric,threshold,lfcThreshold)?Math.sign(x):0;
    return [{row,x,y:-Math.log10(Math.max(value,1e-300)),value,direction,id:String(row.id??row.featureId??'')}];
  });
  if (!valid.length) return empty(container,'没有可显示的 log2FC 与显著性数值。');
  const abs=valid.reduce((m,p)=>Math.max(m,Math.abs(p.x)),Math.max(1,lfcThreshold));
  const xMax=abs*1.15, thresholdY=-Math.log10(threshold);
  const yMax=valid.reduce((m,p)=>Math.max(m,p.y),Math.max(2,thresholdY))*1.10;
  const box={left:75,top:68,width:700,height:350,font:16};
  const right=box.left+box.width,bottom=box.top+box.height;
  const xMap=v=>box.left+(v+xMax)/(2*xMax)*box.width, yMap=v=>bottom-v/yMax*box.height;
  const title=options.title || 'Differential abundance';
  const svg=makeSvg(container,930,483,title);
  text(svg,fitLabel(title,880,30),465,38,{size:30,weight:750,title});
  axes(svg,box,'log₂ fold change',`−log₁₀(${metric==='PValue'?'P value':'FDR'})`,linearTicks(-xMax,xMax,6),linearTicks(0,yMax,5),xMap,yMap,formatNumber,formatNumber);
  element('path',{d:`M${xMap(0)} ${box.top}V${bottom}`,stroke:'#343434','stroke-width':.9},svg);
  const cutoffPaths=[`M${box.left} ${yMap(thresholdY)}H${right}`];
  if (lfcThreshold>0) for (const v of [-lfcThreshold,lfcThreshold]) cutoffPaths.push(`M${xMap(v)} ${box.top}V${bottom}`);
  element('path',{d:cutoffPaths.join(' '),fill:'none',stroke:'#64748b','stroke-width':1,'stroke-dasharray':'5 4'},svg);
  const up=valid.filter(p=>p.direction>0), down=valid.filter(p=>p.direction<0);
  const neutral=valid.filter(p=>p.direction===0);
  const radius=valid.length>8000?1.55:valid.length>1800?2.2:3.1;
  const selected=String(options.target||'');
  for (const p of [...neutral,...down,...up]) {
    const isTarget=selected===p.id;
    const circle=element('circle',{cx:xMap(p.x),cy:yMap(p.y),r:isTarget?6:radius,fill:p.direction>0?higherColor:p.direction<0?lowerColor:otherColor,
      opacity:isTarget ? 1 : p.direction ? .83 : .52,stroke:isTarget?INK:'none','stroke-width':1.3,'data-feature-id':p.id},svg);
    const fdr=pointValue(p.row,'FDR'), raw=pointValue(p.row,'PValue');
    element('title',{},circle).textContent=`${p.id}
log2FC: ${formatNumber(p.x)}
P value: ${raw==null?'—':raw.toExponential(3)}
FDR: ${fdr==null?'—':fdr.toExponential(3)}`;
    if (options.onSelect) {
      circle.setAttribute('tabindex', '0');
      circle.setAttribute('role', 'button');
      circle.setAttribute('aria-label', p.id);
      circle.addEventListener('click', () => options.onSelect(p.id));
      circle.addEventListener('keydown', event => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          options.onSelect(p.id);
        }
      });
    }
  }
  if (options.labels !== false) {
    const selectedPoints=[down,up].flatMap(group=>group.toSorted((a,b)=>a.value-b.value||Math.abs(b.x)-Math.abs(a.x)).slice(0,2));
    const used=[];
    for (const p of selectedPoints) {
      const x=xMap(p.x),y=yMap(p.y), label=shortLabel(p.id,21);
      const span=estimatedTextWidth(label,13)+4;
      const placements=[-14,17,-30,33].flatMap(dy=>[p.direction,-p.direction].map(dir=>[dir>0?x+12:x-12-span,y+dy]));
      const position=placements.find(([xx,yy])=>xx>box.left&&xx+span<right&&yy>box.top+13&&yy<bottom-8&&
        !used.some(([a,b,c])=>xx<a+c&&xx+span>a&&Math.abs(yy-b)<16));
      if (!position) continue;
      const [xx,yy]=position;
      used.push([xx,yy,span]);
      element('path',{d:`M${x} ${y}L${xx>x?xx-2:xx+span+2} ${yy-4}`,stroke:'#343434','stroke-width':.75},svg);
      const annotation=text(svg,label,xx,yy,{anchor:'start',size:13,title:p.id});
      annotation.setAttribute('paint-order','stroke');
      annotation.setAttribute('stroke','#fff');
      annotation.setAttribute('stroke-width','2.5');
    }
  }
  element('rect',{x:790,y:70,width:128,height:110,rx:4,fill:'#fff',stroke:INK},svg);
  text(svg,'Tested: '+valid.length.toLocaleString(),803,95,{size:15,anchor:'start',weight:650});
  drawLegend(svg,[['Higher: '+up.length,higherColor],['Lower: '+down.length,lowerColor],['Other: '+neutral.length,otherColor]],806,119);
}

function matrixMean(row) {
  const values = Array.isArray(row) ? row.map(finite).filter((v) => v != null) : [];
  return values.length ? values.reduce((sum, value) => sum + value, 0) / values.length : null;
}

export function drawMA(container, results, options = {}) {
  const metric = options.metric === "PValue" ? "PValue" : "FDR";
  const threshold = Math.max(1e-300, Number(options.threshold) || .05);
  const lfcThreshold = Math.max(0, Number(options.lfcThreshold) || 0);
  const differential = Array.isArray(results?.differential) ? results.differential : [];
  const featureIds = Array.isArray(results?.featureIds) ? results.featureIds : [];
  const matrix = results?.matrix;
  if (!Array.isArray(matrix) || !featureIds.length) return empty(container, '分析结果未提供 feature × sample 矩阵，无法计算平均丰度。');
  const index = new Map(featureIds.map((id, i) => [String(id), i]));
  const rows = differential.map((row) => {
    const id = String(row.id ?? row.featureId ?? '');
    const matrixRow = matrix[index.get(id)];
    return { row, id, mean: matrixMean(matrixRow), lfc: pointValue(row, 'logFC') };
  }).filter((item) => item.mean != null && item.lfc != null);
  if (!rows.length) return empty(container, '差异结果与表达矩阵没有可匹配的 feature。');
  const xMin = Math.min(...rows.map((r) => r.mean));
  const xMax = Math.max(...rows.map((r) => r.mean));
  const xPad = (xMax - xMin || Math.max(Math.abs(xMin), Math.abs(xMax), 1) * .1) * .08;
  const xDomainMin = xMin - xPad;
  const xDomainMax = xMax + xPad;
  const yAbs = Math.max(1, ...rows.map((r) => Math.abs(r.lfc))) * 1.08;
  const width = 700;
  const height = 365;
  const box = { left: 70, top: 22, width: 580, height: 272 };
  const xMap = (v) => box.left + (v - xDomainMin) / (xDomainMax - xDomainMin) * box.width;
  const yMap = (v) => box.top + box.height - (v + yAbs) / (2 * yAbs) * box.height;
  const svg = makeSvg(container, width, height, 'MA plot');
  const xLabel = results.mode === 'counts' ? 'Mean log₂ CPM' : results.mode === 'expression' ? 'Mean log₂ expression' : 'Mean log₂ abundance';
  axes(svg, box, xLabel, 'log2FC', linearTicks(xDomainMin, xDomainMax, 4), [-yAbs, 0, yAbs], xMap, yMap, formatNumber, formatNumber);  for (const item of rows) {
    const value = pointValue(item.row, metric);
    const isTarget = options.target && item.id === String(options.target);
    const isHigh = value != null && value <= threshold && Math.abs(item.lfc) >= lfcThreshold;
    const circle = element('circle', { cx: xMap(item.mean), cy: yMap(item.lfc), r: isTarget ? 5 : 3, fill: isTarget ? INK : isHigh && item.lfc!==0 ? (item.lfc>0?UP:DOWN) : NEUTRAL, stroke: '#fff', 'stroke-width': 1, tabindex: 0, 'data-feature-id': item.id }, svg);
    const title = element('title', {}, circle);
    title.textContent = `${item.id}\nMean matrix value: ${item.mean.toPrecision(4)}\nlog2FC: ${item.lfc.toPrecision(4)}`;
    circle.addEventListener('click', () => options.onSelect?.(item.id));
  }
}

function featureScore(row, metric) {
  const fdr = pointValue(row, 'FDR');
  const p = pointValue(row, 'PValue');
  const lfc = pointValue(row, 'logFC');
  const key = metric === 'PValue' ? p : fdr;
  return [key == null ? Number.POSITIVE_INFINITY : key, lfc == null ? 0 : -Math.abs(lfc)];
}

export function drawHeatmap(container, results, design = [], options = {}) {
  const featureIds = Array.isArray(results?.featureIds) ? results.featureIds : [];
  const sampleIds = Array.isArray(results?.sampleIds) ? results.sampleIds : [];
  const matrix = results?.matrix;
  if (!featureIds.length || !sampleIds.length || !Array.isArray(matrix)) return empty(container, '分析结果未提供可绘制的 feature × sample 矩阵。');
  const differential = Array.isArray(results.differential) ? results.differential : [];
  const byId = new Map(differential.map((row) => [String(row.id ?? row.featureId ?? ''), row]));
  const rows = featureIds.map((id, i) => {
    const values = Array.isArray(matrix[i]) ? matrix[i].map(finite) : [];
    return { id: String(id), values, diff: byId.get(String(id)) };
  });
  const sd = (row) => {
    const vals = row.values.filter((v) => v != null);
    if (vals.length < 2) return -Infinity;
    const mean = vals.reduce((s, v) => s + v, 0) / vals.length;
    return Math.sqrt(vals.reduce((s, v) => s + (v - mean) ** 2, 0) / (vals.length - 1));
  };
  rows.sort((a, b) => {
    if (options.mode === 'expression') return sd(b) - sd(a);
    const sa = featureScore(a.diff || {}, options.metric);
    const sb = featureScore(b.diff || {}, options.metric);
    if (sa[0] !== sb[0]) return sa[0] - sb[0];
    if (sa[1] !== sb[1]) return sa[1] - sb[1];
    return sd(b) - sd(a);
  });
  const requestedFeatures=Number(options.maxFeatures);
  const maxFeatures=Number.isFinite(requestedFeatures)?Math.min(80,Math.max(10,Math.round(requestedFeatures))):40;
  const expression=options.mode==='expression';
  const omnibus=options.mode==='omnibus';
  let selectedRows=rows;
  if (omnibus) {
    const pvalues=new Map((results.omnibus?.rows||[]).filter(r=>r.status==='tested').map(r=>[String(r.id),r.FDR]));
    selectedRows=rows.filter(row=>pvalues.has(row.id) && (options.featureFilter!=='significant'||pvalues.get(row.id)<=(options.threshold??.05)))
      .sort((a,b)=>pvalues.get(a.id)-pvalues.get(b.id));
  } else if (!expression && options.featureFilter==='significant') {
    selectedRows=rows.filter(row=>row.diff?.status==='tested'&&activeThreshold(row.diff,options.metric,options.threshold,options.lfcThreshold));
  } else if (!expression) {
    selectedRows=rows.filter(row=>pointValue(row.diff||{},options.metric==='PValue'?'PValue':'FDR')!=null);
  }
  const chosen=selectedRows.slice(0,maxFeatures);
  if (!chosen.length) return empty(container,'当前阈值下没有可展示的特征。可切换到「按证据排名」。');
  const lookup=groupLookup(design);
  const colors=groupColors(design);
  const order=Object.keys(colors);
  const indices=sampleIds.map((_,i)=>i).filter(i=>options.scope!=='comparison'||expression||omnibus||
    [results.options?.caseGroup,results.options?.controlGroup].includes(getGroup(sampleIds[i],lookup)));
  if (!indices.length) return empty(container,'当前比较没有对应样本。');
  indices.sort((a,b)=>order.indexOf(getGroup(sampleIds[a],lookup))-order.indexOf(getGroup(sampleIds[b],lookup))||a-b);
  for (const row of chosen) {
    const values=indices.map(i=>row.values[i]).filter(v=>v!=null);
    const mean=values.length?values.reduce((s,v)=>s+v,0)/values.length:0;
    const spread=values.length>1?Math.sqrt(values.reduce((s,v)=>s+(v-mean)**2,0)/(values.length-1)):0;
    row.spread=spread;
    row.scaled=indices.map(i=>row.values[i]==null?null:spread?(row.values[i]-mean)/spread:0);
  }
  const distance=(i,j)=>{
    const x=chosen[i].scaled, y=chosen[j].scaled;
    let count=0, error=0;
    x.forEach((v,k)=>{if(v!=null&&y[k]!=null){count++;error+=(v-y[k])**2;}});
    return count>=2?Math.sqrt(error/count):NaN;
  };
  const tree=options.cluster===false?null:averageLinkage(chosen.length,distance);
  const rowOrder=tree?.order??chosen.map((_,i)=>i);
  const cellW=indices.length>22?21:indices.length>12?32:48;
  const cellH=chosen.length>42?15:chosen.length>24?18:23;
  const left=tree?86:28, gridWidth=indices.length*cellW, right=left+gridWidth;
  const width=Math.max(560,right+218);
  const visibleGroups=new Set(indices.map(i=>getGroup(sampleIds[i],lookup)));
  const legend=Object.entries(colors).filter(([group])=>visibleGroups.has(group));
  const top=81+Math.ceil(legend.length/Math.max(1,Math.floor((width-60)/170)))*20;
  const gridHeight=rowOrder.length*cellH, bottom=top+gridHeight;
  const height=bottom+91;
  const label=options.title||'Expression heatmap';
  const svg=makeSvg(container,width,height,label);
  text(svg,fitLabel(label,width-28,27),width/2,34,{size:27,weight:750,title:label});
  groupStripLegend(svg,legend,59,width);
  drawTree(svg,tree,top,cellH,left-7,65,true);
  indices.forEach((idx,j)=>{
    const x=left+j*cellW, sample=sampleIds[idx], group=getGroup(sample,lookup);
    element('rect',{x,y:top-15,width:cellW,height:9,fill:colors[group]||MISSING},svg);
    const tx=x+cellW*.55, ty=bottom+14;
    text(svg,fitLabel(sample,96,12),tx,ty,{anchor:'end',size:12,transform:`rotate(-49 ${tx} ${ty})`,title:sample});
  });
  rowOrder.forEach((idx,i)=>{
    const row=chosen[idx],y=top+i*cellH, target=row.id===String(options.target||'');
    text(svg,fitLabel(row.id,130,12),right+7,y+cellH*.69,{anchor:'start',size:12,fill:target?UP:INK,weight:target?750:450,title:row.id});
    indices.forEach((sampleIndex,j)=>{
      const value=row.values[sampleIndex], z=row.scaled[j];
      const rect=element('rect',{x:left+j*cellW,y,width:cellW,height:cellH,fill:diverging(z,-2.5,2.5,options.heat),stroke:'#fff','stroke-width':.6,'data-feature-id':row.id,tabindex:0},svg);
      const detail=z==null?'Missing':!row.spread?'undefined (constant row)':z.toFixed(2)+(Math.abs(z)>2.5?' · color clipped at ±2.5 SD':'');
      element('title',{},rect).textContent=`${row.id} · ${sampleIds[sampleIndex]}: ${value==null?'Missing':value.toPrecision(4)}
Row Z: ${detail}`;
      rect.addEventListener('click',()=>options.onSelect?.(row.id));
    });
  });
  element('rect',{x:left,y:top,width:gridWidth,height:gridHeight,fill:'none',stroke:INK},svg);
  colorBar(svg,right+149,top+10,Math.min(180,Math.max(55,gridHeight-12)),-2.5,2.5,'Row Z',options.heat);
}

export function drawScatter(container, data, {title = 'Paired measurements', color = COLORS[0]} = {}) {
  const {points, coefficient, method, xLabel, yLabel} = data;
  const width = 650, height = 420;
  const box = {left: 90, top: 70, width: 520, height: 284, font: 14};
  // Scale each axis before subtracting to keep opposite-sign measurements finite.
  function axis(key) {
    const values = points.map(point => point[key]);
    const unit = Math.max(...values.map(Math.abs)) || 1;
    const low = Math.min(...values) / unit, high = Math.max(...values) / unit;
    const pad = (high - low || 1) * .08;
    const min = low - pad, max = high + pad;
    const sourceMin = min * unit, sourceMax = max * unit;
    const tickValues = Number.isFinite(sourceMax - sourceMin) && sourceMin < sourceMax
      ? linearTicks(sourceMin, sourceMax, 5).map(value => value / unit)
      : linearTicks(min, max, 5).filter(value => Number.isFinite(value * unit));
    return {
      ticks: tickValues,
      label: t => formatNumber(t * unit),
      position: t => (t - min) / (max - min),
      unit,
    };
  }
  const x = axis('x'), y = axis('y');
  const xMap = v => box.left + x.position(v) * box.width;
  const yMap = v => box.top + (1 - y.position(v)) * box.height;
  const svg = makeSvg(container, width, height, title);
  text(svg, fitLabel(title,width-40,26), width/2, 30, {size: 26, weight: 720, title});
  const name = method === 'spearman' ? 'Spearman ρ' : 'Pearson r';
  text(svg, name + ' = ' + (coefficient === null ? 'undefined' : coefficient.toFixed(3)) + '   ·   n = ' + points.length,
    width/2, 53, {size: 14, fill: MUTED});
  axes(svg, box, fitLabel(xLabel,box.width,16), fitLabel(yLabel,box.height,16),
    x.ticks, y.ticks, xMap, yMap, x.label, y.label);
  for (const point of points) {
    const dot=element('circle', {cx: xMap(point.x/x.unit), cy: yMap(point.y/y.unit),
      r: points.length > 1000 ? 2.5 : 4.8, fill: color, 'fill-opacity': .78}, svg);
    element('title', {}, dot).textContent = point.label + '\n' + xLabel + ': ' + point.x + '\n' + yLabel + ': ' + point.y;
  }
}

// Independent measurements remain visible; aligned table rows supply optional paired connections.
export function drawGroupedObservations(container, names, columns, {colors={},paired=false,boxes=true,yLabel='Measurement',title='Group comparison'}={}) {
  const observed = columns.flat().filter(Number.isFinite);
  if (!observed.length) return empty(container,'没有可绘制的观测值。');
  const width=Math.max(520, names.length*99+105);
  const box={left:77,top:66,width:width-113,height:288,font:16};
  const angled=names.some(name=>estimatedTextWidth(name,15)>85);
  const height=box.top+box.height+(angled?120:62);
  const svg=makeSvg(container,width,height,title);
  const lo=observed.reduce((a,b)=>Math.min(a,b)), hi=observed.reduce((a,b)=>Math.max(a,b));
  const padding=(hi-lo || Math.abs(hi)*.1 || 1)*.13;
  const lower=lo-padding, upper=hi+padding;
  const y=v=>box.top+(upper-v)/(upper-lower)*box.height;
  const x=g=>box.left+(g+.5)*box.width/names.length;
  text(svg,fitLabel(title,width-32,27),width/2,34,{size:27,weight:740,title});
  axes(svg,box,'',fitLabel(yLabel,box.height-16,17),[],linearTicks(lower,upper,5),x,y,formatNumber,formatNumber);
  if (paired) {
    for (let row=0;row<columns[0].length;row++) {
      let previous=null;
      for (let g=0;g<columns.length;g++) {
        const value=columns[g][row];
        if (Number.isFinite(value) && previous!==null) element('line',{x1:x(g-1),x2:x(g),y1:y(previous),y2:y(value),stroke:'#8b9398','stroke-width':1.15,opacity:.6},svg);
        previous=Number.isFinite(value)?value:null;
      }
    }
  }
  columns.forEach((values,g)=>{
    const color=Object.hasOwn(colors,names[g])?colors[names[g]]:COLORS[g%COLORS.length],cx=x(g);
    const sorted=values.filter(Number.isFinite).sort((a,b)=>a-b);
    if (boxes && sorted.length) {
      const [q1,median,q3]=[.25,.5,.75].map(q=>quantile(sorted,q));
      element('rect',{x:cx-23,y:y(q3),width:46,height:Math.max(.8,y(q1)-y(q3)),fill:color,'fill-opacity':.18,stroke:color,'stroke-width':1.35},svg);
      element('path',{d:'M'+(cx-23)+' '+y(median)+'h46',stroke:INK,'stroke-width':2.1},svg);
    }
    values.forEach((value,row)=>{
      if (!Number.isFinite(value)) return;
      const spread=paired?0:(((row+1)*.61803398875)%1-.5)*34;
      const dot=element('circle',{cx:cx+spread,cy:y(value),r:sorted.length>80?2.8:5.4,fill:color,stroke:'white','stroke-width':1,'fill-opacity':.9},svg);
      element('title',{},dot).textContent=names[g]+' · row '+(row+1)+' · '+formatNumber(value);
    });
    const bottom=box.top+box.height+24;
    text(svg,fitLabel(names[g],angled?116:92,15),cx,bottom,{size:15,title:names[g],...(angled?{anchor:'end',transform:'rotate(-42 '+cx+' '+bottom+')'}:{})});
  });
}

// Export a compact color key for independently arranged panels.
export function drawStandaloneLegend(container, names, colors, {shapes=false}={}) {
  const labelWidth=Math.min(260,Math.max(80,...names.map(name=>estimatedTextWidth(name,16))));
  const svg=makeSvg(container,labelWidth+58,18+names.length*28,'Group legend');
  names.forEach((name,i)=>{
    const y=24+i*28;
    pcaMark(svg,16,y-4,colors[name],shapes?i:0,5.8);
    text(svg,fitLabel(name,labelWidth,16),32,y+1,{anchor:'start',size:16,title:name});
  });
  return svg;
}
