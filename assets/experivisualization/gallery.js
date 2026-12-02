'use strict';

(() => {
  const filters = document.getElementById('viz-filters');
  const input = document.getElementById('viz-query');
  const format = document.getElementById('viz-data');
  const count = document.getElementById('viz-count');
  const cards = [...document.querySelectorAll('.viz-card')];
  if (!filters || !cards.length) return;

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
  }
  filters.hidden = false;
  input.addEventListener('input', update);
  format.addEventListener('change', update);
  update();
})();
