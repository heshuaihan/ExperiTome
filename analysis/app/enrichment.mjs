// SPDX-License-Identifier: MIT
const finite=x=>typeof x==='number'&&Number.isFinite(x);
const logfact=[0];function lf(n){for(let i=logfact.length;i<=n;i++)logfact[i]=logfact[i-1]+Math.log(i);return logfact[n];}
function choose(n,k){return k<0||k>n?-Infinity:lf(n)-lf(k)-lf(n-k);}
export function hypergeomUpper(N,K,n,k){if(k<=0)return 1;const end=Math.min(K,n);if(k>end)return 0;let max=-Infinity,terms=[];for(let j=k;j<=end;j++){const t=choose(K,j)+choose(N-K,n-j)-choose(N,n);terms.push(t);max=Math.max(max,t);}if(!finite(max))return 0;return Math.min(1,Math.exp(max)*terms.reduce((s,x)=>s+Math.exp(x-max),0));}
export function adjustBH(values){const order=values.map((v,i)=>({v,i})).sort((a,b)=>a.v-b.v);const out=values.map(()=>1);let next=1;for(let j=order.length-1;j>=0;j--){next=Math.min(next,order[j].v*order.length/(j+1));out[order[j].i]=Math.min(1,next);}return out;}
export function parseGMT(text){if(new TextEncoder().encode(text).length>5*1024**2)throw Error('GMT 超过 5 MiB。');const seen=new Set();return text.replace(/^\uFEFF/,'').split(/\r?\n/).filter(x=>x.trim()).map((line,i)=>{const [id,name,...members]=line.split('\t');if(!id||members.length<1)throw Error(`GMT 第 ${i+1} 行需要集合名、描述和至少一个 ID。`);if(seen.has(id))throw Error('GMT 集合名重复：'+id);seen.add(id);return {id,name:name && !/^(https?:|na$)/i.test(name) ? name : id,members:[...new Set(members.filter(x=>x))]};});}
function settings(options, ranked=false){
 const alpha=Number(options.alpha??.05),lfcThreshold=Number(options.lfcThreshold??0),minSize=Number(options.minSize??(ranked?5:10)),maxSize=Number(options.maxSize??500);
 if(!finite(alpha)||alpha<=0||alpha>1||!finite(lfcThreshold)||lfcThreshold<0)throw Error('富集阈值无效。');
 if(!Number.isInteger(minSize)||!Number.isInteger(maxSize)||minSize<1||maxSize<minSize||maxSize>10000)throw Error('基因集大小范围无效。');
 return {alpha,lfcThreshold,minSize,maxSize};
}
async function loadSets({species='human',gmtText=''}={}){
 if(typeof gmtText!=='string')throw Error('GMT 文本无效。');
 if(gmtText.trim())return {sets:parseGMT(gmtText),aliases:null,source:{type:'user GMT',mapping:'exact feature IDs'}};
 const tax={worm:6239,mouse:10090,human:9606}[species];if(!tax)throw Error('请选择物种。');
 const response=await fetch(new URL(`./data/reactome-${species}-${tax}-v97.json.gz`,import.meta.url));if(!response.ok)throw Error('本地 Reactome 基因集不可用。');
 const text=await new Response(response.body.pipeThrough(new DecompressionStream('gzip'))).text();const data=JSON.parse(text);
 return {sets:data.pathways,aliases:data.aliases,source:{species,version:data.version,...data.source}};
}
function mapGene(id, aliases, known) {
  if (!aliases) return known.has(id) ? {gene:id,reason:'exact'} : {gene:null,reason:'unmapped'};
  let normalized = false;
  const candidates = String(id ?? '').split(';').map(member => member.trim()).filter(Boolean).map(member => {
    if (known.has(member)) return [member];
    if (Object.hasOwn(aliases, member)) return aliases[member];
    const alternate = member.startsWith('gene-') ? member.slice(5)
      : member.match(/^(ENS[A-Z]*G[0-9]+)\.[0-9]+$/)?.[1];
    if (alternate && (known.has(alternate) || Object.hasOwn(aliases, alternate))) {
      normalized = true;
      return known.has(alternate) ? [alternate] : aliases[alternate];
    }
    return [];
  });
  const genes = new Set(candidates.flat());
  if (genes.size === 1 && candidates.every(group => group.length === 1)) {
    const [gene] = genes;
    return known.has(gene) ? {gene,reason:normalized?'unique_normalized':'unique'} : {gene:null,reason:'outside_sets'};
  }
  return {gene:null,reason:genes.size>1?'ambiguous':'unmapped'};
}
// Resolve duplicate features using the same evidence order for both directions and ranking.
function better(a,b){return (a.fdr??Infinity)-(b.fdr??Infinity)||(a.p??Infinity)-(b.p??Infinity)||Math.abs(b.effect??0)-Math.abs(a.effect??0)||String(a.feature).localeCompare(String(b.feature))||a.index-b.index;}
function collect(result,sets,aliases,ranked=false){
 const known=new Set(sets.flatMap(s=>s.members)),mapping=[],candidates=[];let tested=0;
 for(const [index,row] of (result.differential??[]).entries()){
  if(!row||row.status!=='tested')continue;tested++;
  const stat=finite(row.rankStatistic)?row.rankStatistic:row.t;
  const usable=ranked?finite(stat):(finite(row.PValue)&&finite(row.FDR)&&finite(row.logFC));
  const mapped=mapGene(row.id,aliases,known);
  const entry={feature:row.id,gene:mapped.gene,reason:usable?mapped.reason:'missing_statistic',eligible:usable&&!!mapped.gene,index};
  mapping.push(entry);if(entry.eligible)candidates.push({...entry,record:entry,stat,effect:finite(row.logFC)?row.logFC:stat,p:finite(row.PValue)?row.PValue:null,fdr:finite(row.FDR)?row.FDR:null,row});
 }
 const groups=new Map();for(const c of candidates){if(!groups.has(c.gene))groups.set(c.gene,[]);groups.get(c.gene).push(c);}
 const selected=[];for(const items of groups.values()){items.sort(better);selected.push(items[0]);for(const x of items)x.record.selected=x===items[0];}
 selected.sort((a,b)=>a.gene.localeCompare(b.gene));
 return {mapping,selected,tested,mappedFeatures:candidates.length,duplicatesRemoved:candidates.length-selected.length};
}
export async function enrich(result,options={}){
 if(result.mode==='expression')throw Error('表达探索没有正式差异检验，不能生成显著基因富集。');
 const {alpha,lfcThreshold,minSize,maxSize}=settings(options),direction=options.direction??'pooled';
 if(!['split','up','down','pooled'].includes(direction))throw Error('富集方向无效。');
 const {sets,aliases,source}=await loadSets(options), data=collect(result,sets,aliases), background=new Set(data.selected.map(x=>x.gene));
 const directions=direction==='split'?['up','down']:[direction],rows=[],details=[];
 for(const dir of directions){
  const hits=data.selected.filter(x=>x.fdr<alpha&&Math.abs(x.effect)>=lfcThreshold&&(dir==='pooled'||(dir==='up'?x.effect>0:x.effect<0)));
  const foreground=new Set(hits.map(x=>x.gene)),group=[];
  if(foreground.size)for(const set of sets){const members=[...new Set(set.members)].filter(x=>background.has(x));if(members.length<minSize||members.length>maxSize)continue;const overlap=members.filter(x=>foreground.has(x));const ratio=overlap.length/foreground.size;group.push({id:set.id,name:set.name,direction:dir,overlap:overlap.length,setSize:members.length,backgroundSize:background.size,foregroundSize:foreground.size,ratio,PValue:hypergeomUpper(background.size,members.length,foreground.size,overlap.length),genes:overlap.join(';'),score:ratio/(members.length/background.size)});}
  const adj=adjustBH(group.map(x=>x.PValue));group.forEach((r,i)=>r.FDR=adj[i]);group.sort((a,b)=>a.FDR-b.FDR||a.PValue-b.PValue||a.id.localeCompare(b.id));rows.push(...group);
  details.push({direction:dir,backgroundSize:background.size,foregroundSize:foreground.size,testedSets:group.length,status:!foreground.size?'没有满足阈值且可唯一映射的候选。':group.length?'completed':'实际背景中没有满足集合大小要求的通路。',foreground:[...foreground]});
 }
 const first=details[0];const audit={source,alpha,lfcThreshold,direction,mapping:data.mapping,testedFeatures:data.tested,mappedFeatures:data.mappedFeatures,duplicatesRemoved:data.duplicatesRemoved,background:[...background],backgroundSize:background.size,foreground:first.foreground,foregroundSize:first.foregroundSize,testedSets:rows.length,minSetSize:minSize,maxSetSize:maxSize,directions:details,test:'one-sided hypergeometric; BH independently per direction over all tested sets including zero-overlap sets',duplicateRule:'lowest FDR, then PValue, then largest absolute logFC, feature ID and input order',status:direction==='split'?'completed':first.status,notes:['多蛋白/多基因候选不展开为独立观测。内置快照映射覆盖范围有限，未映射和歧义逐项保留。']};
 return {rows,audit};
}
export async function prepareRanked(result,options={}){
 if(result.mode==='expression')throw Error('表达探索没有正式差异检验，不能生成排序富集。');
 const {minSize,maxSize}=settings(options,true),{sets,aliases,source}=await loadSets(options),data=collect(result,sets,aliases,true);
 const differential=data.selected.map(x=>({id:x.gene,t:x.stat,status:'tested'})).sort((a,b)=>b.t-a.t||a.id.localeCompare(b.id));
 const gmtText=sets.map(s=>[s.id,s.name||s.id,...new Set(s.members)].join('\t')).join('\n');
 const seed=Number(options.seed??417);if(!Number.isInteger(seed)||seed<0||seed>2147483647)throw Error('随机种子无效。');
 return {labels:new Map(sets.map(set=>[set.id,set.name])),result:{differential},options:{method:'ranked',gmtText,minSize,maxSize,seed},audit:{source,ranking:'rankStatistic when finite, otherwise t; descending statistic and gene ID for ties; no jitter',testedFeatures:data.tested,mappedFeatures:data.mappedFeatures,rankedFeatures:differential.length,duplicatesRemoved:data.duplicatesRemoved,duplicateRule:'lowest FDR, then PValue, then largest absolute logFC (or statistic), feature ID and input order',mapping:data.mapping,genes:differential.map(x=>x.id),minSetSize:minSize,maxSetSize:maxSize}};
}
