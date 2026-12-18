/* SPDX-License-Identifier: MIT
 * Task-first discovery for Quarto pages. Only the local full-text index is read.
 * Each alias is an actionable route, not an extra page or an analytics event. */
(() => {
  'use strict';
  const base = new URL('../',document.currentScript.src);
  const routes = [
    ["方法版本对照", "ExperiProtocol", "assets/lab/index.html?space=protocol", "版本对照|同行审阅|离线批注|方法修订|对照方法|版本历史|比对步骤|修改记录|修订稿|diff|version"],
    ["样品与孔位管理", "ExperiTool", "assets/lab/index.html?space=tool", "样品管理|清单核对|文件名|样品清单|孔位|标签|排板|孔板|冻存盒|样本登记|批量编号|计时器|倒计时|plate|inventory|timer"],
    ["序列项目与版本", "ExperiSequence", "assets/lab/index.html?space=sequence", "序列项目|项目关系图|文件关系|序列归档|批量导入序列|序列版本|序列关系|标注对比|文件指纹|collection|FASTA|GenBank"],
    ["图像测量工作室", "ExperiImage", "assets/lab/index.html?space=image", "图像工作室|多区域|通道|多边形|轮廓|线剖面|直方图|多通道|显微图分析|面积|ROI|profile|histogram"],
    ["数据探索与样本检查", "ExperiAnalysis", "assets/lab/index.html?space=analysis", "数据探索|数据质量|样本检查|分组|重复|离群|质控|缺失|相关矩阵|分布|QC|matrix|explore"],
    ["数据库与本地检索", "ExperiAtlas", "assets/lab/index.html?space=atlas", "数据库|数据资源|多表查询|跨表检索|文献库|公共数据|公共数据库|accession|GEO|PRIDE|UniProt|database"],
    ["通路检索与集合比较", "ExperiPathway", "assets/lab/index.html?space=pathway", "通路检索|通路库|共同成员|基因集|重叠成员|通路比较|图谱检索|通路集合|pathways|overlap"],
    ["论文图版排版", "ExperiVisualization", "assets/lab/index.html?space=visualization", "组图排版|论文排版|多面板|排版|多图|图版|拼版|期刊|组合图|物理尺寸|panel|figure layout"],
    ['批量处理图像与测量','ExperiImage','assets/experiimage/index.html','批量处理|批量|批量处理图像|图片|图像|显微图|ROI|框选|计数|荧光|图像处理|阅图|Image|batch'],
    ['标注胶图泳道','ExperiImage','image/gel.html','胶图|标注胶图|胶图标注|凝胶|泳道|gel'],
    ['计算显微标尺','ExperiTool','tools/imaging.html','比例尺|显微镜|标尺|像素|视野|scale'],
    ['打开序列图谱','ExperiSequence','sequence/map.html','质粒图谱|图谱|序列|质粒|载体|序列标注|ApE|.dna|GenBank|FASTA|序列图谱|Plasmid|Map|Sequence'],
    ['查看序列与关联资料','ExperiSequence','sequence/index.html','引物|资料库|测序|质粒|序列库|序列|crRNA|primer'],
    ['BCA 计算器','ExperiTool','tools/bca.html','BCA|BCA计算|BCA计算器|定量|蛋白定量|标准曲线'],
    ['BCA 蛋白定量方法','ExperiProtocol','protocols/modules/MOD-PROT-001_蛋白定量与留样.html','BCA|定量方法|蛋白定量'],
    ['浓度、稀释与分装','ExperiTool','tools/calculators.html','浓度|稀释|分装|摩尔|配液|计算|计算器|molar|dilution'],
    ['计算样品上样量','ExperiTool','tools/loading.html','样品|上样|上样量'],
    ['查看 Marker 图卡','ExperiTool','tools/markers.html','Marker|货号|条带|分子量'],
    ['绘制火山图','ExperiVisualization','visualization/plot.html?kind=volcano','火山图|画火山图|火山|volcano|volcano plot'],
    ['浏览统计图类型','ExperiVisualization','visualization/index.html','作图|统计图|画图|绘图|科研绘图|出图|可视化|Visualization'],
    ['搜索科研矢量素材','ExperiVisualization','visualization/elements.html','素材|绘图素材|矢量|图标|插图|图形|SVG'],
    ['打开科研示意图画布','ExperiVisualization','visualization/compose.html','拼图|排版|组图|画布|示意图|流程图|Canvas'],
    ['打开组学分析工作台','ExperiAnalysis','analysis/app/index.html','组学|分析|蛋白组|数据分析|转录组|RNA|蛋白质组|变异|Analysis'],
    ['整表对照公开研究','ExperiAtlas','data/study-compare.html','论文|论文数据|数据集|公开研究|整表|比对|比较|论文对照|Atlas'],
    ['浏览论文数据','ExperiAtlas','data/paper-datasets.html','论文|补表|文献|原表|参考数据'],
    ['跨物种映射','ExperiAtlas','atlas/index.html','同源|映射|跨物种|ID|ortholog'],
    ['打开通路对照','ExperiPathway','assets/experipathway/index.html','通路|通路图|通路对照|Pathway|WikiPathways|KEGG|Reactome'],
    ['浏览实验方法','ExperiProtocol','protocols/index.html','实验|实验方法|方法|模板|protocol|手册'],
    ['自定义实验流程','ExperiProtocol','protocols/routes/builder.html','流程|自定义流程|流程卡|实验路线'],
    ['投稿与经验反馈','ExperiProtocol','protocols/submit.html','投稿|纠错|提交方法|分享方法|反馈'],
    ['查试剂与材料','资料','materials/index.html','货号|材料|试剂|缓冲液'],
    ['浏览实验工具','ExperiTool','tools/index.html','工具箱|工具|实验工具|工具集|Tool'],
    ['打开加密随手记','本机','assets/notebook/index.html','随手记|语音|加密|录音|拍照'],
    ['个人实验工作站','ExperiNote','assets/experinote/workbench.html','工作站|笔记|日报|周报|工作台|实验记录|记录|归档|Note'],
    ['了解桌面版愿景','ExperiNote','note/index.html','桌面|愿景|规划']
  ];
  for(const [id,name,words] of [
    ['groups','分组散点图','散点图|箱线图|分组图|groups'],['scatter','双变量散点图','散点图|相关性|scatter'],
    ['pca','PCA','主成分|PCA'],['correlation','相关热图','相关性|相关矩阵'],['expression','表达热图','热图|表达|heatmap'],
    ['enrichment','富集气泡图','富集|气泡图|GO'],['trend','时间趋势图','时间趋势|时间曲线|折线图|趋势|trend'],
    ['venn','韦恩图','Venn|交集'],['upset','UpSet 交集图','UpSet|交集'],['composition','百分比堆叠图','堆叠|组成|比例'],
    ['interval','效应量区间图','区间|置信区间|森林图'],['ma','MA 图','MA'],['ranking','排名棒棒糖图','排名|棒棒糖']
  ])routes.push(['绘制'+name,'ExperiVisualization','visualization/plot.html?kind='+id,words]);
  const clean=s=>String(s||'').normalize('NFKC').toLowerCase().replace(/\s+/g,'').slice(0,160);
  const tasks=routes.map(([label,type,path,keywords],index)=>({label,type,path,index,aliases:[label,type,...keywords.split('|')].map(clean)}));
  function taskMatches(value){
    const q=clean(value);
    if(!q)return [];
    return tasks.map(t=>({t,rank:t.aliases.includes(q)?5:t.aliases.some(a=>a.startsWith(q))?4:
     t.aliases.some(a=>a.includes(q))?3:t.aliases.some(a=>a.length>=2&&q.includes(a))?1:0}))
     .filter(x=>x.rank).sort((a,b)=>b.rank-a.rank||a.t.index-b.t.index).map(x=>x.t);
  }
  let pages;
  const index=()=>pages||=fetch(new URL('search.json',base)).then(r=>r.ok?r.json():[]).then(list=>list.map(row=>({
    label:row.section||row.title,type:row.section?row.title:'说明',path:row.href,
    title:clean(row.title+' '+(row.section||'')),body:String(row.text||'').normalize('NFKC').toLowerCase()
  }))).catch(()=>[]);
  const el=(tag,text,cls)=>{const n=document.createElement(tag);if(text)n.textContent=text;if(cls)n.className=cls;return n;};
  const dialog=el('dialog',null,'et-search');dialog.setAttribute('aria-label','查找工具与资料');
  dialog.innerHTML='<div class="et-search-heading"><input type="search" aria-label="查找工具与资料" maxlength="110" placeholder="查找工具、方法与资料" autocomplete="off"><button type="button" aria-label="关闭搜索">关闭</button></div><div class="entry-hits"></div>';
  document.body.append(dialog);
  const find=dialog.querySelector('input');
  let returnFocus;
  function open(query=''){
    if(!dialog.open){returnFocus=document.activeElement;dialog.showModal()}
    find.value=query;find.focus();find.select();find.dispatchEvent(new Event('input'));
  }
  dialog.querySelector('button').onclick=()=>dialog.close();
  dialog.addEventListener('click',e=>{if(e.target===dialog)dialog.close()});
  dialog.addEventListener('close',()=>{if(returnFocus?.isConnected)returnFocus.focus({preventScroll:true})});
  function direct(target,row) {
    if(!row.path||!row.label)return;
    const url=new URL(row.path,base);
    if(url.protocol!==base.protocol||url.origin!==base.origin||!url.pathname.startsWith(base.pathname))return;
    const a=el('a');a.href=url.href;
    a.append(el('span',row.label),el('small',row.type));target.append(a);
  }
  function mount(box,input,results,modal) {
    let token=0;
    const hide=()=>{token++;results.hidden=true;input.setAttribute('aria-expanded','false')};
    input.setAttribute('aria-controls',results.id=modal?'et-global-hits':'et-start-hits');
    input.setAttribute('aria-expanded','false');
    async function show(){
      const q=clean(input.value),id=++token;
      if(!q&&!modal){hide();return}
      results.hidden=false;results.replaceChildren();input.setAttribute('aria-expanded','true');
      const matches=q?taskMatches(q):tasks.slice(0,8);
      const used=new Set();
      if(matches.length){
        results.append(el('p',q?'直接打开':'八个工作区','et-match-label'));
        for(const m of matches.slice(0,modal?8:4)){direct(results,m);used.add(m.path.split('#')[0])}
      }
      if(!q)return;
      const docs=await index();if(token!==id)return;
      const list=docs.map(r=>({r,rank:r.title.includes(q)?2:r.body.includes(q)?1:0}))
        .filter(x=>x.rank).sort((a,b)=>b.rank-a.rank);
      const found=[];
      for(const {r} of list){
        if(!r.path)continue;
        const link=r.path.split('#')[0];if(used.has(link))continue;
        used.add(link);found.push(r);
        if(found.length>=(modal?18:2))break;
      }
      if(found.length){
        results.append(el('p','相关资料','et-match-label'));
        for(const row of found)direct(results,row);
      }
      if(!results.children.length)results.append(el('p',docs.length?'没有找到。试试“上样”“ROI”或“热图”。':'暂无匹配工具。通过本地预览或网站可搜索正文。','et-match-label'));
      if(!modal){
        const more=el('button','查看全部搜索结果 →','et-more');more.type='button';
        more.onclick=()=>{hide();open(input.value)};results.append(more);
      }
    }
    input.addEventListener('input',show);
    if(!modal){
      box.addEventListener('submit',e=>{e.preventDefault();hide();open(input.value)});
      for(const b of box.querySelectorAll('.entry-suggest button'))b.onclick=()=>{input.value=b.textContent;input.focus();show()};
      document.addEventListener('pointerdown',e=>{if(!box.contains(e.target))hide()});
      input.addEventListener('focus',()=>{if(input.value&&results.hidden)show()});
    }
    box.addEventListener('keydown',e=>{
      if(e.isComposing)return;
      if(e.key==='Escape'){
        if(modal){e.preventDefault();dialog.close()}
        else hide();
        return;
      }
      if(results.hidden)return;
      const all=[input,...results.querySelectorAll('a,button')];
      const i=all.indexOf(e.target);
      if(e.key==='Enter'&&modal&&i===0){e.preventDefault();results.querySelector('a')?.click()}
      if(i===-1||!['ArrowDown','ArrowUp'].includes(e.key))return;
      e.preventDefault();all[(i+(e.key==='ArrowDown'?1:-1)+all.length)%all.length].focus();
    });
    results.addEventListener('click',e=>{if(modal&&e.target.closest('a'))dialog.close()});
  }
  mount(dialog,find,dialog.querySelector('.entry-hits'),true);
  const box=document.querySelector('[data-et-finder]');
  if(box)mount(box,box.querySelector('input'),box.querySelector('.entry-hits'),false);
  // Let Quarto keep its own fallback and URL-initiated native search.
  document.addEventListener('click',e=>{
    if(!e.target.closest?.('#quarto-header #quarto-search'))return;
    e.stopImmediatePropagation();e.preventDefault();open();
  },true);
  document.addEventListener('keydown',e=>{
    if(dialog.open||e.isComposing||e.target.closest?.('input,select,textarea,[contenteditable=true]'))return;
    if((e.key.toLowerCase()==='k'&&(e.ctrlKey||e.metaKey))||(e.key==='/'&&!e.ctrlKey&&!e.metaKey&&!e.altKey)){
      e.stopImmediatePropagation();e.preventDefault();open();
    }
  },true);
})();
