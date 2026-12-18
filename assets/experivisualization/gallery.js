'use strict';

(() => {
  const filters = document.getElementById('viz-filters');
  const input = document.getElementById('viz-query');
  const format = document.getElementById('viz-data');
  const count = document.getElementById('viz-count');
  const cards = [...document.querySelectorAll('.viz-card')];
  if (!filters || !cards.length) return;

  const reset = document.getElementById('viz-clear');
  // Keep browser Back useful without putting the user's query in the URL.
  const params = new URLSearchParams(location.search);
  const previous = history.state?.chartFilters;
  input.value = previous?.query ?? params.get('chart-search') ?? '';
  const table = previous?.table ?? params.get('table');
  if ([...format.options].some(o => o.value === table)) format.value = table;
  function update() {
    const words = input.value.trim().toLowerCase().split(/\s+/).filter(Boolean);
    let shown = 0;
    for (const card of cards) {
      const text = (card.textContent + ' ' + card.dataset.keywords).toLowerCase();
      const match = (!format.value || format.value === card.dataset.table) && words.every(word => text.includes(word));
      card.hidden = !match;
      if (match) shown++;
    }
    count.textContent = shown + ' / ' + cards.length + ' 种图型';
    document.getElementById('viz-no-results').hidden = shown !== 0;
    reset.hidden = !input.value && !format.value;
    try {
      history.replaceState({...history.state, chartFilters:{query:input.value, table:format.value}}, '');
    } catch {}
  }
  reset.onclick = () => {
    input.value = '';
    format.value = '';
    update();
    input.focus();
  };
  filters.hidden = false;
  input.addEventListener('input', update);
  format.addEventListener('change', update);
  update();
})();
// Only the small original examples are needed on this page. The editor and
// the licence page use the full catalogue, including all external artwork.
(() => {
  const host = document.querySelector('#parts-demo');
  if (!host || !window.ExperiDrawingPresets) return;
  const choices = host.querySelector('.parts-choices');
  const strip = host.querySelector('.parts-strip');
  const credit = host.querySelector('.parts-credit');
  const selected = (button, on) => button.setAttribute('aria-pressed', String(on));
  const available = window.ExperiLayouts?.all || window.ExperiDrawingPresets;
  const presets = ['cell-portrait', 'recognition', 'neural-closeup', 'animal-models', 'model-plants', 'imaging-study', 'data-views']
    .map(key => available.find(t => t.key === key))
    .filter(Boolean);
  if (!presets.length) return;
  const state = history.state?.drawingPreview;
  function choose(template, index) {
    const key = template.key;
    const id = template.ids[index];
    [...strip.children].forEach((button, i) => selected(button, i === index));
    credit.querySelector('h4').textContent = template.labels[index];
    credit.querySelector('p').textContent = (template.notes?.[index] ? template.notes[index] + ' · ' : '') +
      'ExperiVisualization 原创 SVG，采用 MIT 许可。';
    credit.querySelector('#parts-edit').href = 'compose.html?example=' + key + '&part=' + id;
    credit.querySelector('#parts-source').href = 'elements.html?part=' + id;
    try {
      history.replaceState({...history.state, drawingPreview:{key, index}}, '');
    } catch {}
  }
  function show(template, index = 0) {
    [...choices.children].forEach(button => selected(button, button.dataset.topic === template.key));
    host.querySelector('h3').textContent = template.title;
    strip.classList.toggle('parts-sequence', Boolean(template.sequence));
    strip.replaceChildren(...template.ids.map((id, i) => {
      const button = document.createElement('button');
      const img = document.createElement('img');
      img.alt = '';
      img.src = '../assets/scientific-elements/icons/' + id + '.svg';
      img.loading = 'lazy';
      button.type = 'button';
      button.dataset.part = id;
      button.append(img, document.createTextNode(template.labels[i]));
      button.onclick = () => choose(template, i);
      return button;
    }));
    choose(template, template.ids[index] ? index : 0);
  }
  for (const t of presets) {
    const button = document.createElement('button');
    button.type = 'button';
    button.dataset.topic = t.key;
    button.textContent = t.domain;
    button.onclick = () => show(t);
    choices.append(button);
  }
  const start = presets.find(t => t.key === state?.key) || presets[0];
  show(start, state?.index);
  host.hidden = false;
})();
