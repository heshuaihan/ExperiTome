/* SPDX-License-Identifier: MIT */
(() => {
  'use strict';
  const root=document.getElementById('loading-tool');
  if (!root) return;
  const el=id=>document.getElementById('ld-'+id);
  const scroll=root.querySelector('.ld-scroll');
  // Rendered Quarto tables can omit an initially empty thead.
  const table=scroll.querySelector('table');
  const headerRow=el('head') || table.createTHead().insertRow();
  const num=/^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i;
  const fmt=value=>{
    const rounded=Number(value.toPrecision(12));
    return Number.isFinite(rounded) ? String(rounded) : value.toExponential(11);
  };
  const positive=value=>Number.isFinite(value) && value>0;
  let tableText='';
  function common(id,term) {
    const n=el(id).valueAsNumber;
    if (!positive(n)) throw Error('请填写大于零的'+term+'。');
    return n;
  }
  function cells(container,tag,values) {
    for (const text of values) {
      const cell=document.createElement(tag);
      if (tag==='th') cell.scope='col';
      cell.textContent=text;container.append(cell);
    }
  }
  // Keep leading arithmetic operators in imported names as literal spreadsheet text.
  function tabSafe(v){return /^[=+@-]/.test(v) ? "'"+v : v;}
  function parts(line) {
    return line.split(line.includes('\t')?'\t':',').map(v=>v.trim());
  }
  function parseInputs(raw) {
    if (raw.length>300000) throw Error('输入超过 300,000 字符，请分批粘贴。');
    const samples=[];
    let first=true;
    for (const [i,line] of raw.replace(/^\uFEFF/,'').split(/\r\n?|\n/).entries()) {
      if (!line.trim()) continue;
      const row=parts(line);
      if (first) {
        first=false;
        if (row.length===2 && /^(样本|样品|sample)(名称|名|编号|\s*(name|id))?$/i.test(row[0])
          && /^(?:浓度|实测浓度|浓度值|concentration)(?:\s*[（(].*[)）])?$/i.test(row[1])) continue;
      }
      samples.push({name:row[0] || '第 '+(i+1)+' 行',input:row[1] || '',line:i+1,wellFormed:row.length===2 && Boolean(row[0])});
    }
    if (samples.length>1000) throw Error('每批最多计算 1,000 个样品，请分批粘贴。');
    return samples;
  }
  function resultRow(row,unit,mass,volume,buffer,available) {
    const blank=[row.name,row.input,'—','—','—'];
    if (!row.wellFormed) return {ok:false,cells:[...blank,'第 '+row.line+' 行需要样品名、浓度两列。']};
    const input=num.test(row.input) ? Number(row.input) : NaN;
    const conc=unit==='µg/mL' ? input/1000 : input;
    if (!positive(conc)) return {ok:false,cells:[...blank,'浓度须为有限的正数。']};
    const sample=mass/conc;
    if (!positive(sample)) return {ok:false,cells:[...blank,'体积超出数值范围，请核对单位。']};
    const slack=available-sample, tolerance=4*Number.EPSILON*Math.max(available,sample);
    if (slack < -tolerance) {
      const minimum=sample/(available/volume);
      const why=positive(minimum) ? '所需终体积至少约 '+fmt(minimum)+' µL。' : '所需终体积超出数值范围。';
      return {ok:false,cells:[row.name,row.input,fmt(sample),fmt(buffer),'—','体积不足。'+why]};
    }
    return {ok:true,cells:[row.name,row.input,fmt(sample),fmt(buffer),fmt(Math.max(0,slack)),'可配制']};
  }
  function refresh() {
    el('body').replaceChildren();headerRow.replaceChildren();
    el('copy').disabled=true;el('copy-status').textContent='';el('manual').hidden=true;
    el('manual').value='';el('count').textContent='';tableText='';scroll.hidden=true;
    const summary=el('summary');
    summary.removeAttribute('data-error');
    try {
      const mass=common('mass','目标蛋白质量'), volume=common('volume','终体积'), stock=common('stock','上样缓冲液原液倍数');
      if (stock<=1) throw Error('要在加入样品后达到 1×，缓冲液原液倍数须大于 1。');
      const buffer=volume/stock, available=volume-buffer;
      if (!positive(buffer) || !positive(available)) throw Error('换算后的可用体积超出数值范围，请核对终体积和倍数。');
      const unit=el('unit').value;
      summary.textContent='每管 '+fmt(mass)+' µg 蛋白、终体积 '+fmt(volume)+' µL。取 '+fmt(buffer)+' µL 的 '+fmt(stock)+'× 缓冲液，原样与补液合计 '+fmt(available)+' µL。';
      const samples=parseInputs(el('table').value);
      if (!samples.length) { el('count').textContent='粘贴样品后将逐行计算。'; return; }
      const header=['样品','浓度 ('+unit+')','取样 (µL)','缓冲液 (µL)','补液 (µL)','结果'];
      const copied=[header.join('\t')],body=document.createDocumentFragment();
      cells(headerRow,'th',header);
      let feasible=0;
      for (const sample of samples) {
        const result=resultRow(sample,unit,mass,volume,buffer,available);
        const tr=document.createElement('tr');
        cells(tr,'td',result.cells);
        if (result.ok) feasible++;
        else tr.lastChild.setAttribute('data-error','');
        body.append(tr);
        copied.push(result.cells.map(tabSafe).join('\t'));
      }
      el('body').append(body);scroll.hidden=false;
      const settings='目标质量 (µg)\t终体积 (µL)\t缓冲液原液倍数 (×)\n'+[mass,volume,stock].join('\t');
      tableText=settings+'\n\n'+copied.join('\n');
      el('copy').disabled=false;
      el('count').textContent='共 '+samples.length+' 个样品，'+feasible+' 个可配制，'+(samples.length-feasible)+' 个需核对。';
    } catch(error) { summary.textContent=error.message;summary.setAttribute('data-error',''); }
  }
  root.addEventListener('input',event=>{if(event.target.id!=='ld-manual')refresh();});
  el('example').addEventListener('click',()=>{
    el('mass').value='20';el('volume').value='20';el('stock').value='4';el('unit').value='mg/mL';
    el('table').value='样品\t浓度\n样品 A\t2\n样品 B\t1.6\n样品 C\t0.8';refresh();
  });
  el('copy').addEventListener('click',async()=>{
    if (!tableText) return;
    const data=tableText;
    try {
      await navigator.clipboard.writeText(data);
      if (tableText===data) el('copy-status').textContent='已复制共同条件、各样品用量与核对提示。';
    } catch {
      if (tableText!==data) return;
      const box=el('manual');
      box.hidden=false;box.value=data;box.focus();box.select();
      el('copy-status').textContent='已选中结果表，可从下框复制。';
    }
  });
  if(window.ExperiRecord){
    const add=document.createElement('button');
    add.type='button';add.id='ld-note';add.textContent='加入记录';
    el('copy').after(add);
    const sync=()=>{add.disabled=el('copy').disabled;};sync();
    new MutationObserver(sync).observe(el('copy'),{attributes:true,attributeFilter:['disabled']});
    add.onclick=()=>{if(tableText&&!el('copy').disabled)window.ExperiRecord.capture({tool:'ExperiTool',title:'上样量 · 计算与核对',source:'tools/loading.html',context:tableText})};
  }
  refresh();
})();
