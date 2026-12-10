'use strict';
(() => {
  const el = id => document.getElementById('sq-' + id);
  const owner = document.documentElement.dataset.audience === 'owner';
  const libraries = {sequences:'../tools/sequences.html', plasmids:'../tools/plasmids.html'};
  for(const type of [...window.ExperiSequenceFiles.recordTypes,'质粒']) el('kind').add(new Option(type,type));
  const records = [];
  const failed = [];
  let limit = 20;
  el('mode').textContent = owner ? '本机维护者资料库' : '当前标签页的临时资料库。关闭前可在相应资料页导出 JSON。';
  async function load(name) {
    if (owner) {
      const res = await fetch('/api/library/' + name, {cache:'no-store'});
      if (!res.ok) throw Error('读取失败');
      return (await res.json()).items;
    }
    return JSON.parse(sessionStorage.getItem('experitome.records.v1.' + name) || '{"items":[]}').items;
  }
  const norm = value => String(value || '').normalize('NFKC').toLowerCase();
  function render() {
    const words = norm(el('query').value).trim().split(/\s+/).filter(Boolean);
    const found = records.filter(({row,indexText}) => (el('archive').checked || !row.archived)
      && (!el('kind').value || row.type === el('kind').value) && words.every(word => indexText.includes(word)));
    const list = el('results');
    list.replaceChildren();
    el('count').textContent = (failed.length ? '无法读取' + failed.join('、') + '。' : '') +
      (records.length || failed.length ? '匹配 ' + found.length + ' 条' : '资料库为空。选择下方资料类型，录入记录或导入备份。');
    for (const {row,name} of found.slice(0,limit)) {
      const item = document.createElement('article'), head = document.createElement('header');
      const link = document.createElement('a'), type = document.createElement('small');
      item.className = 'seq-row';
      link.href = libraries[name];
      link.textContent = row.name || row.gene;
      link.onclick = () => { sessionStorage.setItem('experisequence.open.' + name, JSON.stringify({id:row.id, name:row.name, archived:row.archived})); };
      type.textContent = row.type + (row.archived ? ' · 已归档' : '');
      head.append(link,type); item.append(head);
      const detail = document.createElement('p');
      detail.textContent = [row.project,row.sample,row.source,row.citation,row.resultFile].filter(Boolean).join(' · ');
      item.append(detail);
      if(row.map?.relations?.length){
        const details=document.createElement('details'), summary=document.createElement('summary');
        summary.textContent='构建关联 · '+row.map.relations.length+' 条';details.append(summary);
        for(const r of row.map.relations){const p=document.createElement('p');p.textContent=[window.ExperiSequenceFiles.roles[r.role],r.name,r.sample,r.file].filter(Boolean).join(' · ');details.append(p);}
        item.append(details);
      }
      list.append(item);
    }
    el('more').hidden = limit >= found.length;
  }
  for (const key of ['query','kind','archive']) el(key).oninput = () => {limit = 20; render();};
  el('more').onclick = () => {limit += 20; render();};
  async function refresh() {
    const results = await Promise.allSettled(Object.keys(libraries).map(load));
    records.length = 0; failed.length = 0;
    Object.keys(libraries).forEach((name,i) => {
      if (results[i].status !== 'fulfilled' || !Array.isArray(results[i].value)) {failed.push(name === 'plasmids' ? '质粒库' : '序列库');return;}
      for (const row of results[i].value) {
        const indexText = ['name','gene','alias','code','source','location','note','type','project','species','citation','sample','resultFile','evidence','id'].map(k=>norm(row[k])).join(' ');
        const related=(row.map?.relations || []).map(r=>[r.name,r.sample,r.recordId,r.source,r.file].map(norm).join(' ')).join(' ');
        records.push({name,row,indexText:indexText+' '+related});
      }
    });
    render();
  }
  window.addEventListener('pageshow',refresh);
})();