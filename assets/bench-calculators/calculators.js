(() => {
  'use strict';

  const root = document.querySelector('[data-bench-calc]');
  if (!root) return;
  const byId = id => root.querySelector('#' + id);
  const units = {
    mass: {'g': 1, 'mg': 1e-3, 'µg': 1e-6, 'ng': 1e-9},
    volume: {'L': 1, 'mL': 1e-3, 'µL': 1e-6, 'nL': 1e-9},
    molar: {'M': 1, 'mM': 1e-3, 'µM': 1e-6, 'nM': 1e-9},
    density: {'g/L': 1, 'mg/mL': 1, 'µg/µL': 1, 'mg/L': 1e-3, 'µg/mL': 1e-3, 'ng/µL': 1e-3, 'ng/mL': 1e-6},
    strength: {'×': 1},
    mw: {'g/mol': 1},
    tubes: {'管': 1},
    excess: {'%': 1}
  };
  const quantities = {
    mass: ['溶质质量', 'mass', 'mg'],
    volume: ['溶液终体积', 'volume', 'mL'],
    molar: ['摩尔浓度', 'molar', 'mM'],
    density: ['质量浓度', 'density', 'mg/mL'],
    mw: ['摩尔质量', 'mw', 'g/mol'],
    stock: ['母液浓度'], target: ['目标浓度'],
    each: ['每管分装体积', 'volume', 'µL'],
    tubes: ['分装管数', 'tubes', '管'],
    excess: ['额外预留比例', 'excess', '%']
  };
  const modes = {
    molar: {
      title: '摩尔浓度配液', help: '选择要计算的量。摩尔质量请按实际称取的化合物形式填写，注意水合物和盐型。',
      fields: ['mass', 'molar', 'volume', 'mw'], targets: ['mass', 'molar', 'volume'],
      example: {molar: [100, 'mM'], volume: [100, 'mL'], mw: [58.44, 'g/mol'], mass: [584.4, 'mg']}
    },
    mass: {
      title: '质量浓度配液', help: '已知溶质质量、质量浓度和溶液终体积中的两项，即可求出第三项。',
      fields: ['mass', 'density', 'volume'], targets: ['mass', 'density', 'volume'],
      example: {mass: [30, 'mg'], density: [2, 'mg/mL'], volume: [15, 'mL']}
    },
    dilution: {
      title: '母液稀释', help: '选择两种浓度共用的计量方式，输入母液和目标浓度，以及希望配成的终体积。',
      fields: ['stock', 'target', 'volume'], answer: '母液取用体积',
      example: {stock: [1, 'M'], target: [10, 'mM'], volume: [100, 'mL']}
    },
    aliquot: {
      title: '分装与余量', help: '按整数管数合计分装体积。预留量按净分装体积的百分比另加，可填 0%。',
      fields: ['each', 'tubes', 'excess'], answer: '总准备体积',
      example: {each: [200, 'µL'], tubes: [24, '管'], excess: [10, '%']}
    }
  };
  const formula = {
    molar: {mass: '溶质质量 = 摩尔浓度 × 终体积 × 摩尔质量', molar: '摩尔浓度 = 溶质质量 ÷ 摩尔质量 ÷ 终体积', volume: '终体积 = 溶质质量 ÷ 摩尔质量 ÷ 摩尔浓度'},
    mass: {mass: '溶质质量 = 质量浓度 × 终体积', density: '质量浓度 = 溶质质量 ÷ 终体积', volume: '终体积 = 溶质质量 ÷ 质量浓度'},
    dilution: '母液取用体积 = 目标浓度 ÷ 母液浓度 × 终体积',
    aliquot: '总准备体积 = 每管体积 × 管数 ×（1 + 余量百分比 / 100）'
  };
  const familyNames = {molar: '摩尔浓度', density: '质量浓度', strength: '倍数（×）'};
  const sessions = {};
  let mode, config, state, lastResult, copyText = '';

  function fieldInfo(key) {
    if (key === 'stock' || key === 'target') {
      const defaultUnit = {molar: 'mM', density: 'mg/mL', strength: '×'}[state.family];
      return [quantities[key][0], state.family, defaultUnit];
    }
    return quantities[key];
  }

  function makeElement(tag, className, text) {
    const element = document.createElement(tag);
    if (className) element.className = className;
    if (text !== undefined) element.textContent = text;
    return element;
  }

  function labeled(container, caption, control) {
    const wrapper = makeElement('div', 'bc-field');
    const label = makeElement('label', '', caption);
    label.htmlFor = control.id;
    wrapper.append(label, control);
    container.append(wrapper);
    return wrapper;
  }

  function dropdown(id, choices, selected, onChange) {
    const select = makeElement('select');
    select.id = id;
    for (const [value, label] of Object.entries(choices)) select.add(new Option(label, value));
    select.value = selected;
    select.addEventListener('change', () => onChange(select.value));
    return select;
  }

  function resetConcentrations(family) {
    state.family = family;
    for (const key of ['stock', 'target']) {
      state.values[key] = '';
      state.units[key] = fieldInfo(key)[2];
    }
    render();
    byId('bc-family').focus();
  }

  function addField(key) {
    const [name, kind] = fieldInfo(key);
    const field = makeElement('input');
    field.id = 'bc-' + key;
    field.type = 'number';
    field.inputMode = key === 'tubes' ? 'numeric' : 'decimal';
    field.step = key === 'tubes' ? '1' : 'any';
    field.value = state.values[key] ?? '';
    field.addEventListener('input', () => {
      state.values[key] = field.value;
      update();
    });
    const wrapper = labeled(byId('bc-fields'), name, field);
    const controls = makeElement('div', 'bc-controls');
    controls.append(field);
    const choices = Object.keys(units[kind]);
    if (choices.length === 1) {
      const unit = makeElement('span', 'bc-fixed-unit', choices[0]);
      unit.id = 'bc-unit-' + key;
      controls.append(unit);
      field.setAttribute('aria-describedby', unit.id);
    } else {
      const unit = dropdown('bc-unit-' + key, Object.fromEntries(choices.map(x => [x, x])), state.units[key], value => {
        state.units[key] = value;
        update();
      });
      unit.setAttribute('aria-label', name + '单位');
      controls.append(unit);
    }
    wrapper.append(controls);
  }

  function render() {
    byId('bc-title').textContent = config.title;
    byId('bc-help').textContent = config.help;
    byId('bc-options').replaceChildren();
    byId('bc-fields').replaceChildren();
    byId('bc-output-unit').replaceChildren();
    if (config.targets) {
      const choices = Object.fromEntries(config.targets.map(key => [key, quantities[key][0]]));
      labeled(byId('bc-options'), '要计算的量', dropdown('bc-unknown', choices, state.unknown, value => {
        if (lastResult) {
          state.values[state.unknown] = lastResult.value;
          state.units[state.unknown] = lastResult.unit;
        }
        state.unknown = value;
        render();
        byId('bc-unknown').focus();
      }));
    }
    if (mode === 'dilution') {
      labeled(byId('bc-options'), '浓度类型', dropdown('bc-family', familyNames, state.family, resetConcentrations));
    }
    for (const key of config.fields) {
      if (key !== state.unknown) addField(key);
    }
    const kind = state.unknown ? fieldInfo(state.unknown)[1] : 'volume';
    const unitKey = state.unknown ?? 'answer';
    const choices = Object.keys(units[kind]);
    labeled(byId('bc-output-unit'), '结果单位', dropdown('bc-unit-answer', Object.fromEntries(choices.map(x => [x, x])), state.outputUnits[unitKey], value => {
      state.outputUnits[unitKey] = value;
      update();
    }));
    byId('bc-formula').textContent = state.unknown ? formula[mode][state.unknown] : formula[mode];
    update();
  }

  function calculate(v) {
    if (mode === 'molar' || mode === 'mass') {
      const molarMass = mode === 'molar' ? v.mw : 1;
      const concentration = mode === 'molar' ? v.molar : v.density;
      if (state.unknown === 'mass') return {result: concentration * v.volume * molarMass};
      if (state.unknown === 'volume') return {result: v.mass / molarMass / concentration};
      return {result: v.mass / molarMass / v.volume};
    }
    if (mode === 'dilution') {
      const ratio = v.target / v.stock;
      if (ratio > 1 + Number.EPSILON) throw new Error('目标浓度高于母液浓度，请核对两者的数值和单位。');
      const stockVolume = Math.min(1, ratio) * v.volume;
      return {result: stockVolume, details: [['补液参考量', v.volume - stockVolume], ['定容至', v.volume]]};
    }
    const netVolume = v.each * v.tubes;
    const extraVolume = netVolume * (v.excess / 100);
    return {result: netVolume + extraVolume, details: [['净分装体积', netVolume], ['预留体积', extraVolume]]};
  }

  function format(value) {
    return Number(value.toPrecision(12)).toString();
  }

  function message(text, isError = false) {
    const panel = byId('bc-answer');
    panel.toggleAttribute('data-error', isError);
    panel.replaceChildren(makeElement('span', 'bc-message', text));
  }

  function update() {
    byId('bc-copy').disabled = true;
    byId('bc-copy-status').textContent = '';
    copyText = '';
    lastResult = null;
    const v = {};
    const missing = [], invalid = [], record = [];
    for (const key of config.fields) {
      if (key === state.unknown) continue;
      const input = byId('bc-' + key);
      const [name, kind] = fieldInfo(key);
      const unit = state.units[key];
      const val = input.valueAsNumber;
      let error = '';
      if (input.validity.badInput) error = name + '需要填入有效数字。';
      else if (input.value === '') missing.push(name);
      else if (!Number.isFinite(val) || (key === 'excess' ? val < 0 : val <= 0)) {
        error = name + (key === 'excess' ? '须为零或正数。' : '须为正数。');
      } else if (key === 'tubes' && !Number.isSafeInteger(val)) error = '分装管数须为可准确表示的正整数。';
      else {
        v[key] = val * units[kind][unit];
        if (!Number.isFinite(v[key]) || (val > 0 && v[key] === 0)) error = '数值超出可表示范围，请核对单位。';
        record.push(name + ' ' + input.value + ' ' + unit);
      }
      input.setAttribute('aria-invalid', String(Boolean(error)));
      if (error) invalid.push(error);
    }
    if (invalid.length) return message(invalid.join(' '), true);
    if (missing.length) return message('待填写：' + missing.join('、') + '。');
    try {
      const {result, details = []} = calculate(v);
      const unit = state.outputUnits[state.unknown ?? 'answer'];
      const kind = state.unknown ? fieldInfo(state.unknown)[1] : 'volume';
      const factor = units[kind][unit];
      const toUnit = number => {
        const converted = number / factor;
        if (!Number.isFinite(converted) || (number > 0 && converted === 0)) throw new Error('结果超出可表示范围，请调整数值或结果单位。');
        return format(converted) + ' ' + unit;
      };
      if (result <= 0) throw new Error('结果超出可表示范围，请调整数值。');
      const name = state.unknown ? fieldInfo(state.unknown)[0] : config.answer;
      const value = toUnit(result);
      const lines = details.map(([caption, number]) => caption + ' ' + toUnit(number));
      const panel = byId('bc-answer');
      panel.removeAttribute('data-error');
      panel.replaceChildren(makeElement('span', 'bc-output-label', name), makeElement('strong', '', value));
      for (const line of lines) panel.append(makeElement('span', 'bc-detail', line));
      copyText = [config.title, ...record, byId('bc-formula').textContent, name + ' ' + value, ...lines].join('\n');
      lastResult = {value: String(result / factor), unit};
      byId('bc-copy').disabled = false;
    } catch (error) {
      message(error.message, true);
    }
  }

  function example() {
    if (mode === 'dilution') state.family = 'molar';
    for (const [key, [value, unit]] of Object.entries(config.example)) {
      state.values[key] = String(value);
      state.units[key] = unit;
    }
    state.outputUnits = {...state.units, answer: 'mL'};
    render();
  }

  function activate() {
    const requested = location.hash.slice(1);
    mode = Object.hasOwn(modes, requested) ? requested : 'molar';
    config = modes[mode];
    if (!sessions[mode]) {
      state = {unknown: config.targets?.[0], family: 'molar', values: {}, units: {}};
      for (const key of config.fields) state.units[key] = fieldInfo(key)[2];
      state.outputUnits = {...state.units, answer: 'mL'};
      if (mode === 'aliquot') state.values.excess = '0';
      sessions[mode] = state;
    }
    state = sessions[mode];
    for (const link of root.querySelectorAll('.bc-modes a')) {
      if (link.id === mode) link.setAttribute('aria-current', 'location');
      else link.removeAttribute('aria-current');
    }
    root.querySelector('.bc-card').hidden = false;
    render();
  }

  byId('bc-example').addEventListener('click', example);
  byId('bc-clear').addEventListener('click', () => {
    state.values = mode === 'aliquot' ? {excess: '0'} : {};
    render();
    byId('bc-fields').querySelector('input').focus();
  });
  byId('bc-copy').addEventListener('click', async () => {
    if (!copyText) return;
    try {
      await navigator.clipboard.writeText(copyText);
      byId('bc-copy-status').textContent = '已复制计算记录。';
    } catch {
      const manual = makeElement('textarea');
      manual.setAttribute('aria-label', '手动复制计算记录');
      manual.readOnly = true;
      manual.value = copyText;
      byId('bc-copy-status').replaceChildren('请复制下列计算记录。', manual);
      manual.select();
    }
  });
  if(window.ExperiRecord){
    const toNote=makeElement('button','','加入记录');
    toNote.type='button';toNote.id='bc-note';
    byId('bc-copy').after(toNote);
    const sync=()=>{toNote.disabled=byId('bc-copy').disabled;};sync();
    new MutationObserver(sync).observe(byId('bc-copy'),{attributes:true,attributeFilter:['disabled']});
    toNote.onclick=()=>{if(copyText&&!byId('bc-copy').disabled)window.ExperiRecord.capture({tool:'ExperiTool',title:copyText.split('\n')[0],source:'tools/calculators.html#'+mode,context:copyText});};
  }
  window.addEventListener('hashchange', activate);
  activate();
})();
