/* SPDX-License-Identifier: MIT
 * Each plate is a real link. Explicit navigation stops autoplay. */
(() => {
  // The enlarged illustration shares its exact markup with the thumbnail.
  const dialog=document.getElementById('note-art-view');
  const view=document.querySelector('.note-art-link .note-view-slot');
  if(dialog&&view) {
    const scroll=dialog.querySelector('.note-art-scroll');
    const detail=view.cloneNode(true);
    detail.removeAttribute('aria-hidden');
    scroll.append(detail);
    dialog.addEventListener('toggle',()=>{if(dialog.matches(':popover-open'))scroll.scrollTop=0});
  }
  const hero=document.querySelector('#showcase'),entries=window.ExperiCatalog;
  if(!hero||!entries?.length) return;
  const $=s=>hero.querySelector(s);
  const index=$('.et-show-index'),toggle=$('.show-toggle'),prev=$('#show-prev'),next=$('#show-next');
  const reduced=matchMedia('(prefers-reduced-motion:reduce)');
  const labels=['版本对照','样品与计时','管理项目','图像测量','探索数据','检索资源','比较通路','论文排版'];
  const cards=Array.from(document.querySelectorAll('#workspaces [data-space]'));
  let current=0,auto=!reduced.matches,over=false,visible=true,timer,request=0,swipe;
  const pad=i=>String(i+1).padStart(2,'0');
  const buttons=entries.map((set,i)=>{
    const b=document.createElement('button');
    b.type='button';b.title=set.name+' · '+set.label;
    b.setAttribute('aria-label',pad(i)+' '+b.title);b.setAttribute('aria-controls','show-art');
    b.onclick=()=>show(i,true);index.append(b);return b;
  });
  function schedule(){
    clearTimeout(timer);
    if(auto&&!over&&visible&&!document.hidden)timer=setTimeout(()=>show(current+1),8000);
    toggle.setAttribute('aria-label',auto?'暂停轮播':'播放轮播');
    toggle.title=toggle.getAttribute('aria-label');
    toggle.querySelector('path').setAttribute('d',auto?'M3 2h3v12H3zm7 0h3v12h-3z':'M3 1l11 7L3 15Z');
  }
  function show(raw,manual=false){
    const n=(raw+entries.length)%entries.length;
    if(manual)auto=false;
    const last=current;current=n;
    const item=entries[n],step=++request;
    const url='assets/lab/art/'+item.key+'.svg',link=item.dir+'/index.html';
    const art=$('#show-art');
    const apply=()=>{
      if(step!==request)return;
      hero.style.setProperty('--accent',item.color);
      hero.dataset.slide=item.key;
      art.alt=item.alt;art.src=url;
      $('.et-show-illustration').href=link;$('.et-show-illustration').setAttribute('aria-label','进入 '+item.name);
      $('#show-tool').textContent=item.name;$('#show-tool').href=link;
      $('#show-label').textContent=item.label;
      $('#show-text').textContent=item.subtitle;
      $('#show-try').firstChild.data=labels[n]+' ';$('#show-try').href='assets/lab/index.html?space='+item.key;
      for(const [i,b] of buttons.entries())b.setAttribute('aria-pressed',i===n?'true':'false');
      for(const a of cards)a.classList.toggle('on-show',a.dataset.space===item.key);
      if(manual)$('#show-status').textContent='第 '+(n+1)+' 项，共 8 项。'+item.name+'，'+item.subtitle;
      if(last!==n&&!reduced.matches){
        art.animate?.([{opacity:.6,transform:'scale(.992)'},{opacity:1,transform:'scale(1)'}],{duration:410,easing:'ease-out'});
        $('.et-show-info').animate?.([{opacity:.25,transform:'translateY(4px)'},{opacity:1,transform:'none'}],{duration:260});
      }
    };
    if(art.getAttribute('src')===url)apply();
    else{
      const preload=new Image();preload.onload=apply;preload.onerror=()=>{if(request===step){current=last;$('#show-status').textContent='插图未载入，仍可从下方打开各个工具。'}};
      preload.src=url;
    }
    schedule();
  }
  toggle.onclick=()=>{auto=!auto;over=false;schedule()};
  next.onclick=()=>show(current+1,true);prev.onclick=()=>show(current-1,true);
  hero.addEventListener('focusin',event=>{
    if(event.target!==toggle||event.target.matches(':focus-visible')){auto=false;schedule()}
  });
  hero.addEventListener('keydown',e=>{
    const n={ArrowRight:current+1,ArrowLeft:current-1,Home:0,End:entries.length-1}[e.key];
    if(n==null||e.metaKey||e.altKey||e.ctrlKey)return;
    e.preventDefault();show(n,true);
    if(buttons.includes(e.target))buttons[current].focus({preventScroll:true});
  });
  hero.addEventListener('pointerenter',e=>{if(e.pointerType==='mouse'){over=true;schedule()}});
  hero.addEventListener('pointerleave',()=>{over=false;schedule()});
  hero.addEventListener('touchstart',e=>{swipe=e.touches.length===1?e.touches[0]:null},{passive:true});
  hero.addEventListener('touchend',e=>{
    if(!swipe)return;
    const dx=e.changedTouches[0].clientX-swipe.clientX,dy=e.changedTouches[0].clientY-swipe.clientY;
    if(Math.abs(dx)>46&&Math.abs(dx)>Math.abs(dy)*1.3)show(current+(dx>0?-1:1),true);
    swipe=null;
  },{passive:true});
  document.addEventListener('visibilitychange',schedule);
  reduced.addEventListener('change',()=>{auto=false;schedule()});
  if(window.IntersectionObserver)new IntersectionObserver(([e])=>{visible=e.isIntersecting;schedule()},{threshold:.12}).observe(hero);
  $('.et-show-bar').hidden=false;show(0);
})();
