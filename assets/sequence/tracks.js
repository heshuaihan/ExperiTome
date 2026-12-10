'use strict';
window.ExperiSequenceTracks = function(root,doc,active,first,stop,select,width,cursor) {
  const fmt=window.ExperiSequenceFiles;
  function lettersTrack(node,letters,expected){
    let from=0;
    for(let i=0;i<letters.length;i++){
      if(letters[i].replace('U','T')===expected[i].replace('U','T'))continue;
      if(i>from)node.append(letters.slice(from,i));
      let end=i+1;
      while(end<letters.length && letters[end].replace('U','T')!==expected[end].replace('U','T'))end++;
      node.append(make('em','st-mismatch',letters.slice(i,end)));from=end;i=end-1;
    }
    if(from<letters.length)node.append(letters.slice(from));
  }
  const make=(tag,cls,text)=>{const e=document.createElement(tag);e.className=cls;if(text!==undefined)e.textContent=text;return e;};
  const reads=new Map(doc.relations.filter(r=>r.role==='read' && r.sequence).map(r=>[r.id,r]));
  const alignedReads=new Map();
  function alignedRead(f){
    if(!alignedReads.has(f)){
      const read=reads.get(f.relationId);
      const length=f.parts.reduce((total,[a,b])=>total+b-a+1,0);
      const text=read && f.strand && read.sequence.length===length?read.sequence:'';
      alignedReads.set(f,f.strand===-1?fmt.revcomp(text):text);
    }
    return alignedReads.get(f);
  }
  root.replaceChildren();
  for(let start=first;start<stop;start+=width){
    const finish=Math.min(start+width,stop), block=make('div','st-block');
    block.dataset.start=start+1;
    const viewport=make('div','st-viewport'), track=make('div','st-columns');
    track.style.setProperty('--bp',String(finish-start));
    const hits=[];
    for(const [index,f] of doc.features.entries()){
      let offset=0;
      for(const [a,b] of f.parts){
        const left=Math.max(a,start+1),right=Math.min(b,finish);
        if(left<=right)hits.push({f,index,left,right,offset:offset+left-a});
        offset+=b-a+1;
      }
    }
    function laneGroup(items,kind){
      const primers=kind==='primer',reading=kind==='read';
      const lanes=[];
      for(const {f,index,left,right,offset} of items.sort((a,b)=>a.left-b.left)){
        const col=left-start,span=right-left+1;
        let layer=lanes.find(l=>l.end<col);
        if(!layer){layer={end:0,node:make('div','st-lane')};lanes.push(layer);track.append(layer.node);}
        const gap=col-layer.end-1;
        layer.end=col+span-1;
        const btn=make('button',primers?'st-primer':reading?'st-read':'st-feature');
        btn.type='button';btn.style.marginLeft=gap+'ch';btn.style.width=span+'ch';btn.style.setProperty('--feature',f.color);
        btn.dataset.start=left;btn.dataset.end=right;btn.setAttribute('aria-pressed',String(index===active));
        btn.setAttribute('aria-label',f.name+' '+left+'–'+right);btn.title=f.name+' · '+f.type+' · '+f.parts.map(p=>p.join('–')).join(', ')+' bp';
        if(primers){
          const arrow=f.strand<0?'←':f.strand>0?'→':'·';
          btn.append(make('span','st-label',arrow+' '+f.name));
          const total=f.parts.reduce((n,[a,b])=>n+b-a+1,0);
          let letters='',actual=false;
          if(f.oligo && f.oligo.length>=total && f.strand){
            const anneal=f.oligo.slice(-total);
            letters=(f.strand===-1?[...anneal].reverse().join(''):anneal).slice(offset,offset+span);actual=true;
          } else if(!f.oligo && f.strand){
            const ref=doc.sequence.slice(left-1,right);letters=f.strand===-1?fmt.complement(ref):ref;
          }
          const code=make('span','st-letters');
          const template=doc.sequence.slice(left-1,right);
          if(actual)lettersTrack(code,letters,f.strand===-1?fmt.complement(template):template);
          else code.textContent=letters;
          btn.append(code);btn.dataset.source=actual?'oligo':f.oligo?'unplaced':'reference';
          if(f.oligo && !actual)btn.title+=' · 实际引物与当前区间暂不能逐碱基对齐';
          btn.title+=actual?' · 已登记引物 '+f.oligo+' (5′→3′)':' · 此轨道为参考区间';
          if(actual && f.oligo.length>total)btn.title+=' · 图上显示结合区，5′ 延伸 '+(f.oligo.length-total)+' nt';
        }else if(reading){
          btn.append(make('span','st-label',(f.strand<0?'← ':'→ ')+reads.get(f.relationId).name));
          const line=make('span','st-letters'), letters=alignedRead(f).slice(offset,offset+span);
          lettersTrack(line,letters,doc.sequence.slice(left-1,right));
          btn.append(line);btn.title+=' · 已按模板正链方向显示读段';
        }else btn.append(make('span','st-label',(f.strand<0?'← ':'')+f.name+(f.strand>0?' →':'')));
        btn.onclick=()=>select(index,false);layer.node.append(btn);
      }
    }
    const ruler=make('div','st-ruler');ruler.setAttribute('aria-hidden','true');
    const step=width>5000?100:10;
    for(let p=Math.ceil((start+1)/step)*step;p<=finish;p+=step){
      const tick=make('span','');tick.append(make('small','',String(p)));
      tick.style.left=(p-start-.5)+'ch';ruler.append(tick);
    }
    track.append(ruler);
    laneGroup(hits.filter(h=>h.f.type==='primer_bind'),'primer');
    const plus=make('code','st-plus');plus.dataset.start=start+1;
    const selected=doc.features[active],seq=doc.sequence.slice(start,finish);
    const cut=new Set([start,finish]);
    for(const [a,b] of selected?.parts||[])if(a<=finish&&b>start){cut.add(Math.max(a-1,start));cut.add(Math.min(b,finish));}
    if(cursor>start && cursor<=finish){cut.add(cursor-1);cut.add(cursor);}
    const points=[...cut].sort((a,b)=>a-b);
    for(let i=1;i<points.length;i++){const lo=points[i-1],end=points[i],s=doc.sequence.slice(lo,end);
      plus.append(lo===cursor-1 && end===cursor?make('mark','st-cursor',s):selected?.parts.some(([a,b])=>lo>=a-1 && end<=b)?make('mark','',s):document.createTextNode(s));}
    track.append(plus,make('code','st-minus',fmt.complement(seq)));
    const below=hits.filter(h=>h.f.type!=='primer_bind');
    laneGroup(below.filter(h=>reads.has(h.f.relationId) && alignedRead(h.f)),'read');
    laneGroup(below.filter(h=>!reads.has(h.f.relationId) || !alignedRead(h.f)),'feature');
    const range=make('small','st-coordinate',(start+1)+'–'+finish+' bp');
    if(doc.reference){
      const r=doc.reference, pos=r.strand==='+'?r.start+start:r.end-start;
      range.append(document.createTextNode('　'+r.chrom+':'+pos+' ('+r.strand+')'));
    }
    block.append(range);viewport.append(track);block.append(viewport);root.append(block);
  }
};
window.ExperiSequenceLinear = function(stage,doc,active,select,svg) {
  const width=960, left=44, scale=p=>left+(width-left*2)*p/doc.sequence.length;
  const placements=[],tracks=[[],[]];
  const visible=doc.features.map((f,index)=>({f,index})).slice(0,100);
  if(active>=100)visible[99]={f:doc.features[active],index:active};
  for(const {f,index} of visible){
    const side=f.type==='primer_bind'?0:1;
    for(const [a,b] of f.parts){
      const x=scale(a-1), end=scale(b);
      const labelWidth=Math.min(160,f.name.length*9+18),textX=Math.max(left,Math.min(x,width-left-labelWidth));
      const low=Math.min(x,textX),high=Math.max(end,textX+labelWidth);
      let lane=tracks[side].findIndex(r=>r.every(pair=>high+7<pair[0]||low>pair[1]+7));
      if(lane<0){lane=tracks[side].length;tracks[side].push([]);}
      tracks[side][lane].push([low,high]);placements.push({f,index,side,x,end,lane,textX});
    }
  }
  const center=54+tracks[0].length*29,height=center+65+tracks[1].length*32;
  stage.setAttribute('viewBox','0 0 '+width+' '+height);
  stage.append(svg('line',{x1:left,x2:width-left,y1:center,y2:center,stroke:'#4f665e','stroke-width':3}));
  for(let i=0;i<=5;i++){
    const p=Math.round(doc.sequence.length*i/5),x=scale(p);
    stage.append(svg('line',{x1:x,x2:x,y1:center,y2:center+6,stroke:'#53665f'}),svg('text',{x,y:center+21,'text-anchor':'middle','font-size':13},String(Math.max(1,p))));
  }
  for(const {f,index,side,x,end,lane,textX} of placements){
    const y=side===0?center-15-lane*29:center+44+lane*32;
    const g=svg('g',{class:'sm-feature',role:'button',tabindex:0,'aria-label':f.name});
    g.append(svg('title',{},f.name+' · '+f.parts.map(p=>p.join('–')).join(', ')+' bp'));
    const w=Math.max(2,end-x),tip=Math.min(9,w/2);
    const path=f.strand<0?'M '+x+' '+y+' l '+tip+' -5 h '+(w-tip)+' v 10 h '+(tip-w)+' Z':
      f.strand>0?'M '+x+' '+(y-5)+' h '+(w-tip)+' l '+tip+' 5 l '+(-tip)+' 5 H '+x+' Z':'M '+x+' '+(y-5)+' h '+w+' v 10 h '+(-w)+' Z';
    g.append(svg('path',{d:path,fill:f.color,stroke:index===active?'#18382b':'none'}));
    g.append(svg('text',{x:textX,y:y-8,fill:side===0?'#7b4293':'#27483a','font-size':13,'font-weight':index===active?700:500},f.name.length>20?f.name.slice(0,18)+'…':f.name));
    g.onclick=()=>select(index);g.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();select(index);}};stage.append(g);
  }
};


window.ExperiSequenceReader = function(root,select){
  let observer, sections=[], currentDoc, layout, rowSize, perChunk, cell;
  function visibleSpan(){
    if(!currentDoc || layout!=='single')return;
    const label=root.querySelector('.st-coordinate');if(!label)return;
    const n=currentDoc.sequence.length;
    const from=Math.max(1,Math.min(n,Math.floor((root.scrollLeft-gutter)/cell)+1));
    const to=Math.min(n,Math.ceil((root.scrollLeft+root.clientWidth-gutter)/cell));
    const r=currentDoc.reference;
    const reference=r?'　'+r.chrom+':'+(r.strand==='+'?r.start+from-1:r.end-from+1)+' ('+r.strand+')':'';
    label.textContent='可见 '+from.toLocaleString()+'–'+to.toLocaleString()+' / '+n.toLocaleString()+' bp'+reference;
  }
  root.addEventListener('scroll',visibleSpan,{passive:true});
  root.addEventListener('wheel',event=>{
    if(layout!=='single' || event.ctrlKey || event.shiftKey || Math.abs(event.deltaX)>=Math.abs(event.deltaY))return;
    const unit=event.deltaMode===1?16:event.deltaMode===2?root.clientWidth:1;
    const before=root.scrollLeft;root.scrollLeft+=event.deltaY*unit;
    if(root.scrollLeft!==before)event.preventDefault();
  },{passive:false});
  const gutter=34;
  function measure(){
    const probe=document.createElement('span');
    probe.className='st-columns st-measure';probe.textContent='0000000000';root.append(probe);
    const result=probe.getBoundingClientRect().width/10;probe.remove();
    return result||9;
  }
  function position(){
    if(!currentDoc || !root.clientWidth)return 1;
    if(layout==='single')return Math.min(currentDoc.sequence.length,Math.max(1,Math.floor((root.scrollLeft-gutter)/cell)+1));
    const top=root.getBoundingClientRect().top+2;
    const section=sections.find(s=>s.node.getBoundingClientRect().bottom>top);
    if(!section)return currentDoc.sequence.length;
    const row=Array.from(section.node.children).find(r=>r.getBoundingClientRect().bottom>top);
    return row?Number(row.dataset.start):section.start+1;
  }
  function mount(section){
    if(section.node.childElementCount)return;
    section.node.style.height='';
    section.render();
  }
  function show(pos,align){
    if(!currentDoc)return;
    if(layout==='single'){
      // The coordinate system of the horizontal scrollbar uses the same glyph width as the strands.
      root.scrollLeft=pos===1?0:Math.max(0,gutter+(pos-1)*cell-(align==='nearest'?root.clientWidth/3:0));
      return;
    }
    const section=sections[Math.floor((pos-1)/perChunk)];
    if(!section)return;
    mount(section);
    const row=section.node.children[Math.floor((pos-1-section.start)/rowSize)];
    if(!row)return;
    const pane=root.getBoundingClientRect(),box=row.getBoundingClientRect();
    if(align!=='nearest'||box.top<pane.top||box.bottom>pane.bottom)root.scrollTop+=box.top-pane.top;
  }
  function render(doc,active,mode,pos,cursor,align){
    observer?.disconnect();
    root.replaceChildren();root.scrollTop=0;root.scrollLeft=0;
    currentDoc=doc;layout=mode;sections=[];
    root.dataset.layout=mode;cell=measure();
    const n=doc.sequence.length;
    const useSingle=mode==='single';
    rowSize=useSingle?n:Math.max(10,Math.min(120,10*Math.floor((root.clientWidth-gutter-22)/cell/10)));
    perChunk=useSingle?n:rowSize*12;
    const lazy=!useSingle && n>rowSize*90;
    if(lazy){
      observer=new IntersectionObserver(entries=>{
        for(const entry of entries){
          const section=sections[Number(entry.target.dataset.index)];
          if(!section || section.node!==entry.target)continue;
          if(entry.isIntersecting)mount(section);
          else if(section.node.childElementCount && !getSelection()?.containsNode(section.node,true)){
            section.node.style.height=section.node.getBoundingClientRect().height+'px';
            section.node.replaceChildren();
          }
        }
      },{root,rootMargin:'800px 0px'});
    }
    for(let start=0;start<n;start+=perChunk){
      const stop=Math.min(start+perChunk,n),node=document.createElement('div');
      node.className='st-section';node.dataset.index=sections.length;
      const section={node,start,render:()=>window.ExperiSequenceTracks(node,doc,active,start,stop,select,rowSize,cursor)};
      sections.push(section);root.append(node);
      if(lazy){
        node.style.height=(Math.ceil((stop-start)/rowSize)*114)+'px';observer.observe(node);
      }else mount(section);
    }
    show(Math.min(n,Math.max(1,pos||1)),align);visibleSpan();
  }
  return {render,position};
};
