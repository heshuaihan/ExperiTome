// Draw from the accessible source table so both presentations use the same values.
(() => {
  const panel = document.querySelector('.paper-preview');
  if (!panel) return;
  const graph = panel.querySelector('.paper-graph');
  const table = panel.querySelector('.paper-values');
  const controls = panel.querySelector('.paper-controls');
  const ns = 'http://www.w3.org/2000/svg';
  function element(name, attrs, label) {
    const node = document.createElementNS(ns, name);
    Object.entries(attrs).forEach(([key, value]) => node.setAttribute(key, value));
    if (label !== undefined) node.textContent = label;
    return node;
  }
  function render() {
    const oxygen = controls.querySelector(':checked').value;
    const rows = Array.from(table.tBodies[0].rows).filter(row => row.dataset.oxygen === oxygen);
    const svg = element('svg', {viewBox: '0 0 420 159', role: 'img', 'aria-labelledby': 'paper-description'});
    const descriptions = [];
    const y = value => 112 - Math.log10(value) * 32;
    const separation = [2,3].map(col=>rows.map(r=>y(Number(r.cells[col].textContent))));
    [1,10,100,1000].forEach(tick => {
      svg.append(element('line', {x1: 48, x2: 275, y1: y(tick), y2: y(tick), class: 'paper-grid'}));
      svg.append(element('text', {x: 40, y: y(tick) + 4, 'text-anchor': 'end', class: 'paper-tick'}, tick));
    });
    rows.forEach((row, index) => {
      const name = row.cells[1].textContent;
      const values = [Number(row.cells[2].textContent), Number(row.cells[3].textContent)];
      descriptions.push(name + '从 ' + values[0].toFixed(1) + ' 到 ' + values[1].toFixed(1) + ' CPM');
      const group = element('g', {class: index ? 'paper-whole' : 'paper-neurons'});
      group.append(element('line', {x1: 85, x2: 238, y1: y(values[0]), y2: y(values[1]), class: 'paper-trace'}));
      values.forEach((value, i) => {
        const x = i ? 238 : 85;
        const point = index ? element('rect', {x: x - 3.6, y: y(value) - 3.6, width: 7.2, height: 7.2}) :
                              element('circle', {cx: x, cy: y(value), r: 4.2});
        group.append(point);
        const label = value.toFixed(1);
        const [y0,y1]=separation[i],shift=Math.abs(y0-y1)<18 ? ((index?y1>y0:y0>=y1)?1:-1)*(18-Math.abs(y0-y1))/2 : 0;
        if (!i) group.append(element('text', {x: x + 4, y: y(value) - 9+shift, class: 'paper-reading'}, label));
        else group.append(element('text', {x: x + 11, y: y(value) + 4+shift, class: 'paper-reading'}, name + '  ' + label));
      });
      svg.append(group);
    });
    [[85, '成虫 D1'], [238, '成虫 D7']].forEach(([x, label]) => {
      svg.append(element('text', {x, y: 137, 'text-anchor': 'middle', class: 'paper-tick'}, label));
    });
    svg.prepend(element('title', {id: 'paper-description'}, oxygen + '% 氧浓度，' + descriptions.join('。')));
    graph.replaceChildren(svg);
  }
  render();
  table.hidden = true;
  controls.hidden = false;
  controls.addEventListener('change', render);
})();
