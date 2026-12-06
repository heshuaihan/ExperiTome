(() => {
  'use strict';
  const root = document.getElementById('record-library');
  if (!root) return;
  const library = root.dataset.library;
  const plasmids = library === 'plasmids';
  const owner = document.documentElement.dataset.audience === 'owner';
  const key = 'experitome.records.v1.' + library;
  const api = '/api/library/' + library;
  const types = plasmids ? ['质粒'] : ['引物对', '单条引物', 'crRNA', '其他序列'];
  const limits = {gene:160, name:200, code:100, source:500, location:160, note:3000, sequence:300000, forward:5000, reverse:5000};
  const $ = s => root.querySelector(s);
  const make = (tag, text, cls) => {
    const el = document.createElement(tag);
    el.textContent = text;
    if (cls) el.className = cls;
    return el;
  };
  const options = types.map(t => '<option>' + t + '</option>').join('');
  root.innerHTML =  `
    <div class="rl-status"><span>${owner ? '私人资料库 · 保存在本机服务' : '临时资料库 · 仅在当前标签页保留，关闭前请导出'}</span>
      <div><button type="button" id="rl-import">导入备份</button><input type="file" accept=".json,application/json" hidden id="rl-file">
      <button type="button" id="rl-export">导出 JSON</button></div></div>
    <form id="rl-form" autocomplete="off">
      <fieldset disabled>
        <div class="rl-heading"><strong id="rl-title">${plasmids ? '查找已有质粒' : '查找已有引物'}</strong>
        <button type="button" id="rl-reset">清空输入</button></div>
        <div class="rl-grid">
          <label>${plasmids ? '质粒名称' : '基因名'}<input id="rl-gene" maxlength="160" placeholder="${plasmids ? '名称或简称' : '输入或粘贴基因名'}" spellcheck="false"></label>
          <label>记录类型<select id="rl-type"><option value="">全部类型</option>${options}</select></label>
        </div>
        <label>${plasmids ? '原始序列' : '原始序列或已存引物序列'}<textarea id="rl-sequence" spellcheck="false" rows="3" maxlength="310000" placeholder="粘贴一条序列或单条 FASTA 记录"></textarea></label>
        <div id="rl-match" role="status"></div>
        <div class="rl-row"><button type="button" class="rl-primary" id="rl-find">查看匹配记录</button>
          <button type="button" id="rl-add" aria-expanded="false" aria-controls="rl-extra">＋ 录入已有记录</button></div>
        <div id="rl-extra" hidden>
          <div class="rl-grid">
            <label>${plasmids ? '别名' : '记录名称'}<input id="rl-name" maxlength="200" placeholder="可留空，默认沿用上方名称"></label>
            <label>编号<input id="rl-code" maxlength="100" placeholder="库存编号或原始编号"></label>
          </div>
          <div class="rl-grid" id="rl-pair" hidden>
            <label>已有正向引物（F）<textarea rows="2" spellcheck="false" maxlength="5000" id="rl-forward"></textarea></label>
            <label>已有反向引物（R）<textarea rows="2" spellcheck="false" maxlength="5000" id="rl-reverse"></textarea></label>
          </div>
          <div class="rl-grid">
            <label>来源<input id="rl-source" maxlength="500" placeholder="原始文件、文献或提供人"></label>
            <label>保存位置<input id="rl-location" maxlength="160" placeholder="盒号、孔位或文件位置"></label>
          </div>
          <label>备注<textarea id="rl-note" rows="2" maxlength="3000"></textarea></label>
          <div class="rl-row"><button type="submit" class="rl-primary" id="rl-save">保存记录</button>
          <button type="button" id="rl-cancel">取消</button></div>
        </div>
      </fieldset>
    </form>
    <p class="rl-help">按名称检索，序列按全文匹配，忽略空白和大小写。${plasmids ? '' : '只检索已有记录，不生成或推荐新引物。'}</p>
    <div class="rl-heading" id="rl-list" tabindex="-1"><strong id="rl-count">正在读取…</strong>
    <label class="rl-archive"><input type="checkbox" id="rl-archived"> 查看归档</label></div>
    <input type="search" id="rl-filter" placeholder="在结果中搜索编号、位置、来源或备注" aria-label="在结果中搜索" autocomplete="off">
    <div id="rl-notice" role="status"></div>
    <div id="rl-results"></div><button type="button" id="rl-more" hidden>显示更多</button>`;

  let items = [], revision = 0, edit = null, count = 20, busy = false, ready = false;
  const field = name => $('#rl-' + name);
  const value = name => field(name).value.trim();
  const notice = msg => { field('notice').textContent = msg; };
  function sequence(text) {
    let raw = text.trim();
    if (raw.startsWith('>')) {
      raw = raw.replace(/^>[^\r\n]*(?:\r\n?|\n|$)/, '').trim();
      if (!raw) throw Error('FASTA 标题下还没有序列。');
    }
    if (raw.includes('>')) throw Error('请一次粘贴一条记录，多条序列不会自动拼接。');
    if (/[^a-zA-Z*.\s-]/.test(raw)) throw Error('序列里有数字或其他未识别的字符，请核对原文。');
    return raw.replace(/\s/g, '').toUpperCase();
  }
  const folded = s => s.trim().toLowerCase();
  const seqFields = ['sequence','forward','reverse'];
  function clean(input) {
    if (!input || !types.includes(input.type) || typeof input.archived !== 'boolean') throw Error('记录类型或归档标记不正确。');
    const row = {type:input.type, archived:input.archived};
    for (const [name, max] of Object.entries(limits)) {
      if (typeof input[name] !== 'string' || input[name].length > max) throw Error('记录字段缺失或过长，请核对文件。');
      row[name] = input[name].trim();
      if (seqFields.includes(name)) sequence(row[name]);
    }
    if (!row.gene && !row.name) throw Error('请填写名称或基因名。');
    if (row.type === '引物对' && (!row.forward || !row.reverse)) throw Error('请录入已有的 F 和 R。只有一条时，请选择“单条引物”。');
    if (row.type !== '引物对' && (row.forward || row.reverse)) throw Error('非引物对记录中存在额外的 F/R 字段。');
    if (!plasmids && row.type !== '引物对' && !row.sequence) throw Error('请粘贴已有序列。');
    row.name ||= row.gene;
    return row;
  }
  function fingerprint(r) {
    return JSON.stringify([r.type,folded(r.gene),folded(r.name),folded(r.code),folded(r.location),...seqFields.map(k => sequence(r[k]))]);
  }
  function togglePair() {
    field('pair').hidden = value('type') !== '引物对';
  }
  function editor(open) {
    field('extra').hidden = !open;
    field('add').hidden = field('find').hidden = open;
    field('add').setAttribute('aria-expanded',String(open));
    field('type').options[0].disabled = open;
    if (open && !value('type')) field('type').value = types[0];
    field('title').textContent = open ? (edit === null ? '录入已有记录' : '编辑记录') : (plasmids ? '查找已有质粒' : '查找已有引物');
    togglePair();
    render();
  }
  function reset() {
    edit = null;
    field('type').options[0].disabled = false;
    field('form').reset();
    field('type').value = '';
    field('filter').value = '';
    field('archived').checked = false;
    count = 20;
    editor(false);
  }
  function action(label, run) {
    const btn = make('button',label);
    btn.type = 'button';
    btn.onclick = run;
    return btn;
  }
  function card(row, index) {
    const el = make('article','','rl-card');
    const head = make('div','','rl-heading');
    head.append(make('strong',row.name),make('span',row.type,'rl-tag'));
    el.append(head);
    const desc = [row.gene !== row.name && row.gene, row.code, row.location].filter(Boolean).join(' · ');
    if (desc) el.append(make('p',desc));
    for (const [k,label] of [['sequence','原始序列'],['forward','F'],['reverse','R']]) {
      if (!row[k]) continue;
      const line = make('div','','rl-seq');
      const details = make('details','');
      details.append(make('summary',label + ' · ' + sequence(row[k]).length + ' 个字符'),make('pre',row[k]));
      line.append(details,action('复制' + (k === 'sequence' ? '序列' : ' ' + label),async e => {
        const btn = e.currentTarget;
        try { await navigator.clipboard.writeText(sequence(row[k])); btn.textContent = '已复制'; }
        catch { details.open = true; btn.textContent = '请手动复制'; }
      }));
      el.append(line);
    }
    if (row.source) el.append(make('p','来源　' + row.source));
    if (row.note) el.append(make('p',row.note,'rl-note'));
    const bar = make('div','','rl-row');
    bar.append(action('编辑',() => {
      if (!field('extra').hidden) return notice('请先保存或取消正在编辑的记录。');
      edit = index;
      for (const k of [...Object.keys(limits),'type']) field(k).value = row[k];
      editor(true);
      field('gene').focus();
    }),action(row.archived ? '恢复' : '归档',() => {
      if (!field('extra').hidden) return notice('请先保存或取消正在编辑的记录。');
      save(items.map((r,i) => i === index ? {...r,archived:!r.archived} : r),row.archived ? '已恢复到资料库。' : '已归档，可随时恢复。');
    }));
    el.append(bar);
    return el;
  }
  function render() {
    const results = field('results');
    results.replaceChildren();
    let seq = '';
    try { seq = sequence(value('sequence')); }
    catch (e) {
      field('match').textContent = e.message;
      field('count').textContent = '请核对输入';
      field('more').hidden = true;
      return;
    }
    const gene = folded(value('gene')), query = folded(value('filter')), type = value('type');
    const found = [], other = [];
    items.forEach((row,i) => {
      if (type && row.type !== type) return;
      if (gene && ![row.gene,row.name].some(t => folded(t).includes(gene))) return;
      if (seq && !seqFields.some(k => sequence(row[k]) === seq)) return;
      if (query && !['name','gene','source','code','location','note'].some(k => folded(row[k]).includes(query))) return;
      (row.archived === field('archived').checked ? found : other).push(i);
    });
    field('count').textContent = (field('archived').checked ? '归档' : '记录') + ' · ' + found.length;
    field('match').textContent = (seq ? seq.length + ' 个字符　·　' : '') + '匹配 ' + found.length + ' 条' +
      (other.length ? (field('archived').checked ? '，另有在用 ' : '，另有归档 ') + other.length + ' 条' : '');
    if (!found.length) results.append(make('p',!items.length ? '还没有记录。可以录入第一条，或导入以前导出的 JSON 备份。' : '未找到匹配记录，请检查筛选条件或切换归档视图。','rl-empty'));
    found.slice(0,count).forEach(i => results.append(card(items[i],i)));
    field('more').hidden = found.length <= count;
  }
  function lock(flag) {
    busy = flag;
    $('fieldset').disabled = flag;
    field('import').disabled = field('export').disabled = flag;
    field('results').inert = flag;
  }
  async function remote(data) {
    const res = await fetch(api,data ? {method:'POST',headers:{'Content-Type':'application/json'},body:data} : {cache:'no-store'});
    if (res.status === 409) throw Error('另一窗口已保存修改。请先复制当前输入，再刷新页面核对。');
    if (res.status === 401) throw Error('登录已过期，请重新登录后再试。');
    if (!res.ok) throw Error('无法访问资料库，请检查本机服务。');
    return res.json();
  }
  async function save(next,msg,close=false) {
    if (busy || !ready) return;
    lock(true);
    try {
      const text = JSON.stringify({revision,items:next});
      if (new Blob([text]).size > 1900000) throw Error('资料库超过本地容量，请先导出备份并缩小导入文件。');
      if (owner) revision = (await remote(text)).revision;
      else sessionStorage.setItem(key,text);
      items = next;
      if (close) reset(); else render();
      notice(msg);
    } catch (e) {
      notice('未保存。' + e.message);
      field('match').textContent = '未保存。' + e.message;
    } finally { lock(false); }
  }
  field('form').onsubmit = e => {
    e.preventDefault();
    if (field('extra').hidden) return field('find').click();
    try {
      const raw = {type:value('type'),archived:edit !== null && items[edit].archived};
      for (const k of Object.keys(limits)) raw[k] = value(k);
      if (raw.type !== '引物对') raw.forward = raw.reverse = '';
      const row = clean(raw);
      if (items.some((r,i) => i !== edit && fingerprint(r) === fingerprint(row))) throw Error('已有相同记录，请检查资料库或归档记录。');
      const next = items.slice();
      if (edit === null) next.unshift(row); else next[edit] = row;
      save(next,'已保存「' + row.name + '」。',true);
    } catch (err) { field('match').textContent = err.message; }
  };
  field('find').onclick = () => { render(); field('list').focus(); };
  field('add').onclick = () => { editor(true); field('name').focus(); };
  field('cancel').onclick = field('reset').onclick = () => { reset(); notice(''); };
  for (const k of ['gene','sequence','type','filter','archived']) field(k).oninput = () => {
    togglePair(); count = 20; notice(''); render();
  };
  field('more').onclick = () => { count += 20; render(); };
  field('export').onclick = () => {
    const blob = new Blob([JSON.stringify({format:key,items},null,2)],{type:'application/json'});
    const a = document.createElement('a');
    a.download = 'ExperiTome-' + library + '-' + new Date().toISOString().slice(0,10) + '.json';
    a.href = URL.createObjectURL(blob);
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href),30000);
  };
  field('import').onclick = () => field('file').click();
  field('file').onchange = async e => {
    const file = e.target.files[0];
    e.target.value = '';
    if (!file) return;
    try {
      if (!field('extra').hidden) throw Error('请先保存或取消当前编辑。');
      if (file.size > 4000000) throw Error('文件过大，请检查备份。');
      const data = JSON.parse(await file.text());
      if (data.format !== key || !Array.isArray(data.items)) throw Error('请选择本资料库导出的 JSON 文件。');
      const known = new Map(items.map(r => [fingerprint(r),r]));
      const additions = [];
      for (const row of data.items.map(clean)) {
        const id = fingerprint(row);
        if (known.has(id)) {
          if (JSON.stringify(known.get(id)) !== JSON.stringify(row)) throw Error('备份与现有记录有冲突，请核对「' + row.name + '」。未写入任何记录。');
          continue;
        }
        known.set(id,row);
        additions.push(row);
      }
      if (!additions.length) return notice('没有新记录，重复条目已跳过。');
      if (confirm('导入 ' + additions.length + ' 条记录，跳过 ' + (data.items.length-additions.length) + ' 条重复记录？')) {
        await save([...additions,...items],'已导入 ' + additions.length + ' 条记录。',true);
      }
    } catch (err) { notice('未导入。' + err.message); }
  };
  (async () => {
    lock(true);
    try {
      const state = owner ? await remote() : JSON.parse(sessionStorage.getItem(key) || '{"items":[],"revision":0}');
      items = state.items.map(clean);
      revision = state.revision;
      ready = true;
      reset();
      lock(false);
    } catch (err) {
      field('count').textContent = '读取失败';
      notice('未打开资料库，原记录未更改。' + err.message);
    }
  })();
})();
