// SPDX-License-Identifier: MIT
const NS = 'http://www.w3.org/2000/svg';
const number = v => v == null || v === '' || !Number.isFinite(Number(v)) ? null : Number(v);
const validProbability = v => { const n = number(v); return n !== null && n >= 0 && n <= 1 ? n : null; };
const fmt = n => Number(n.toPrecision(3)).toString();
const nameOf = r => String(r.name ?? r.pathway ?? r.term ?? r.id ?? 'Unnamed pathway');
const fdrOf = r => validProbability(r.FDR ?? r.fdr ?? r.padj);
const pOf = r => validProbability(r.PValue ?? r.pvalue ?? r.pval);
function el(parent, tag, attrs = {}, content) {
  const node = parent.ownerDocument.createElementNS(NS, tag);
  for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, String(value));
  if (content !== undefined) node.textContent = String(content);
  parent.appendChild(node);
  return node;
}
function text(parent, value, x, y, attrs = {}) {
  return el(parent, 'text', {x, y, fill:'#111111', 'font-family':'Arial, sans-serif', 'font-size':12, ...attrs}, value);
}
function shade(fdr, [low, high]) {
  if (fdr === null) return '#bdbdbd';
  // Fixed scale keeps the same FDR visually comparable across charts.
  const t = Math.max(0, Math.min(1, -Math.log10(Math.max(fdr, 1e-10)) / 5));
  return '#' + low.map((v,i) => Math.round(v + (high[i]-v)*t).toString(16).padStart(2,'0')).join('');
}
function abbreviated(s, max = 38) {
  const c = Array.from(s); return c.length <= max ? s : c.slice(0,max-1).join('') + '…';
}

// Fit long pathway names to two lines so the dot plot stays readable in a printed panel.
function termLines(value) {
  const words = value.split(/\s+/);
  if (value.length <= 33 || words.length < 2) return [abbreviated(value,42)];
  const first=[];
  while (words.length>1 && (!first.length || [...first,words[0]].join(' ').length<=33)) first.push(words.shift());
  return [abbreviated(first.join(' '),40),abbreviated(words.join(' '),40)];
}

/** Render one ORA or ranked GSEA collection; returns its self-contained SVG. */
export function drawPathway(container, rows, {method = 'ora', title, alpha = .05, limit = 12, ramp = [[253,224,221],[165,15,21]]} = {}) {
  const color = fdr => shade(fdr, ramp);
  if (!container || !container.ownerDocument) throw new TypeError('A DOM container is required');
  const ranked = /gsea|ranked/i.test(String(method));
  const supplied = method === 'supplied';
  const cutoff = number(alpha); const threshold = cutoff !== null && cutoff >= 0 && cutoff <= 1 ? cutoff : .05;
  const count = Math.max(0, Math.floor(number(limit) ?? 12));
  const eligible = (Array.isArray(rows) ? rows : []).map(row => {
    if (!row || typeof row !== 'object') return null;
    const size = number(supplied ? row.count : ranked ? row.size : row.overlap);
    const denominator = number(row.foregroundSize);
    const x = supplied ? number(row.ratio) : ranked ? number(row.NES ?? row.nes) : (size !== null && denominator > 0 ? size / denominator : null);
    if (size === null || size <= 0 || x === null || (!ranked && (x <= 0 || x > 1))) return null;
    return {row, size, x, fdr:fdrOf(row), p:pOf(row)};
  }).filter(Boolean);
  const significant = eligible.filter(d => d.fdr !== null && d.fdr < threshold);
  const nominal = !supplied && significant.length === 0;
  const ordered = (supplied ? eligible : nominal ? eligible.filter(d => d.p !== null) : significant).slice().sort((a,b) =>
    ((nominal ? a.p : a.fdr) - (nominal ? b.p : b.fdr)) || Math.abs(b.x)-Math.abs(a.x) || nameOf(a.row).localeCompare(nameOf(b.row))
  ).slice(0,count);
  if (ranked) ordered.sort((a,b)=>b.x-a.x);
  const labelWidth = ordered.reduce((longest,item) => Math.max(longest,
    Math.max(...termLines(nameOf(item.row)).map(line=>Array.from(line).reduce((w,c)=>w+(c.codePointAt(0)>255?13:7),0)))),0);
  const width=940,left=Math.max(155,Math.min(355,labelWidth+44)),right=ranked?875:713,top=ranked?87:100,step=38;
  const height=ordered.length?Math.max(ranked?245:344,top+ordered.length*step+75):104;
  container.replaceChildren();
  const svg = el(container, 'svg', {xmlns:NS, viewBox:`0 0 ${width} ${height}`, role:'img', 'aria-label':title || (ranked ? 'GSEA pathway enrichment' : 'ORA pathway enrichment'), 'font-family':'Arial, sans-serif'});
  if (svg.style) svg.style.background = '#ffffff';
  text(svg,abbreviated(title || (ranked ? 'Ranked pathway enrichment' : 'Pathway enrichment'),70),width/2,29,{'font-size':24,'font-weight':750,'text-anchor':'middle'});
  if (nominal) text(svg, ordered.length ? `No pathways at FDR < ${threshold} · nominal P-value ranking shown` : `No pathways at FDR < ${threshold} · no eligible nominal results`, width/2,54,{'font-size':12,'text-anchor':'middle'});
  if (!ordered.length) return svg;
  const minX = ranked ? Math.min(0,...ordered.map(d=>d.x)) : 0;
  const maxX = Math.max(0,...ordered.map(d=>d.x));
  const span = maxX-minX || 1;
  const domainMin = ranked ? minX-span*.08 : 0;
  const domainMax = ranked ? maxX+span*.08 : Math.min(1,maxX+span*.08);
  const scale = x => left+(x-domainMin)/(domainMax-domainMin)*(right-left);
  const bottom = top+(ordered.length-1)*step+21;
  el(svg,'line',{x1:left,y1:bottom,x2:right,y2:bottom,stroke:'#111','stroke-width':1.4});
  if (ranked) el(svg,'line',{x1:scale(0),y1:top-19,x2:scale(0),y2:bottom,stroke:'#181818','stroke-width':1.15});
  const roughStep = (domainMax-domainMin)/5;
  const magnitude = 10 ** Math.floor(Math.log10(roughStep));
  const stepSize = [1,2,2.5,5,10].find(value=>value*magnitude>=roughStep)*magnitude;
  const firstTick = Math.ceil(domainMin/stepSize-1e-9), lastTick=Math.floor(domainMax/stepSize+1e-9);
  for(let i=firstTick;i<=lastTick;i++) {
    const v=i*stepSize,x=scale(v);
    el(svg,'line',{x1:x,y1:bottom,x2:x,y2:bottom+5,stroke:'#111'});
    text(svg,fmt(v),x,bottom+21,{'font-size':13,'text-anchor':'middle'});
  }
  text(svg,ranked ? 'Normalized enrichment score (NES)' : (supplied ? 'Gene ratio' : 'Gene ratio (overlap / foreground size)'),(left+right)/2,bottom+50,{'font-size':15,'font-weight':700,'text-anchor':'middle'});
  const maxSize=Math.max(...ordered.map(d=>d.size));
  const radius = n => 4+10*Math.sqrt(n/maxSize);
  ordered.forEach((d,i) => {
    const y=top+i*step, label=nameOf(d.row);
    const lines=termLines(label);
    lines.forEach((line,j)=>{
      const labelNode=text(svg,line,left-15,y+4+(j-(lines.length-1)/2)*14,{'text-anchor':'end','font-size':13});
      el(labelNode,'title',{},label);
    });
    const valueX=scale(d.x), zeroX=scale(0);
    const bubble=ranked
      ? el(svg,'rect',{x:Math.min(zeroX,valueX),y:y-11,width:Math.abs(valueX-zeroX),height:22,
          fill:d.x<0?'#1565c0':'#c62828',opacity:nominal ? .63 : .85,'data-nes':d.x})
      : el(svg,'circle',{cx:valueX,cy:y,r:radius(d.size),fill:color(d.fdr),stroke:'#222','stroke-width':.8,'data-gene-ratio':d.x});
    el(bubble,'title',{},`${label}\n${ranked?'NES':'Gene ratio'}: ${fmt(d.x)}\n${ranked?'Set size':'Overlap'}: ${d.size}\nFDR: ${d.fdr === null ? 'unavailable' : d.fdr}\nP: ${d.p === null ? 'unavailable' : d.p}`);
  });
  if (ranked) return svg;
  const lx=766;
  text(svg,'Overlap',lx,top-15,{'font-size':12,'font-weight':700});
  const minSize=Math.min(...ordered.map(d=>d.size));
  [...new Set([minSize,maxSize])].forEach((v,i)=>{
    const y=top+8+i*34;
    el(svg,'circle',{cx:lx+14,cy:y,r:radius(v),fill:'#d0d0d0',stroke:'#222','stroke-width':.8});
    text(svg,String(v),lx+36,y+4,{'font-size':11});
  });
  const legendY=top+90;
  text(svg,'FDR',lx,legendY,{'font-size':12,'font-weight':700});
  [1,.05,.001,.00001].forEach((v,i)=>{
    const y=legendY+20+i*23;
    el(svg,'rect',{x:lx,y:y-10,width:14,height:14,fill:color(v),stroke:'#555','stroke-width':.5});
    text(svg,String(v),lx+21,y+1,{'font-size':11});
  });
  if (ordered.some(d=>d.fdr===null)) {
    const y=legendY+112; el(svg,'rect',{x:lx,y:y-10,width:14,height:14,fill:color(null),stroke:'#555','stroke-width':.5});
    text(svg,'Unavailable',lx+21,y+1,{'font-size':11});
  }
  return svg;
}

