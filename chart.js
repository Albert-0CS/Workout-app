// Shared bar chart for every graph in the app (homepage stats and exercise
// profile history): same layout, a labeled vertical axis on the left, and a
// details tooltip on hover, tap or keyboard focus.
//
// window.WorkoutChart.render(container, {
//   bars: [{ label, long, value, details: [{ label, value }] }],
//   unit: 'lb',                         // shown after values; '' for counts
//   format: value => string,            // value formatting for the axis
//   ariaLabel: 'Weight lifted by day…', // summary for screen readers
//   emptyText: 'No workouts…',          // shown when every value is 0
//   current: index | null,              // the bar for today's period: it keeps the color, others go neutral (optional)
//   selected: index | null,             // highlighted bar (optional)
//   onSelect: index => {},              // click / Enter on a bar (optional)
// })
(() => {
  const ns = 'http://www.w3.org/2000/svg';
  const svgEl = (tag, attrs = {}, text) => {
    const node = document.createElementNS(ns, tag);
    for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
    if (text !== undefined) node.textContent = text;
    return node;
  };
  const compact = new Intl.NumberFormat('en-US', { notation: 'compact', maximumFractionDigits: 1 });

  // A "nice" axis: 0 to a rounded max in 3–5 even steps (1, 2, 2.5, 5 × 10^n).
  function niceTicks(max) {
    if (!(max > 0)) return [0, 1];
    const rough = max / 4;
    const magnitude = 10 ** Math.floor(Math.log10(rough));
    const step = [1, 2, 2.5, 5, 10].map(m => m * magnitude).find(s => s >= rough);
    const ticks = [];
    for (let t = 0; t < max + step * 0.001; t += step) ticks.push(Math.round(t * 1000) / 1000);
    if (ticks[ticks.length - 1] < max) ticks.push(ticks[ticks.length - 1] + step);
    return ticks;
  }

  function release(container) {
    if (!container?.woChartOutside) return;
    document.removeEventListener('pointerdown', container.woChartOutside);
    delete container.woChartOutside;
  }

  function render(container, options) {
    const { bars, unit = '', ariaLabel = '', emptyText = 'No data yet', onSelect } = options;
    const format = options.format || (value => compact.format(value));
    const withUnit = text => (unit ? `${text} ${unit}` : text);
    const values = bars.map(bar => bar.value || 0);
    const hasData = values.some(Boolean);
    const ticks = niceTicks(Math.max(...values, 0));
    const top = ticks[ticks.length - 1];

    const width = Math.round(Math.max(260, container.clientWidth || 600));
    const height = 210;
    const axisLabels = ticks.map(format);
    const left = Math.max(30, Math.max(...axisLabels.map(label => label.length)) * 6.6 + 12);
    const right = 4, padTop = 10, padBottom = 26;
    const plotWidth = width - left - right;
    const plotHeight = height - padTop - padBottom;
    const gap = Math.min(10, Math.max(2, (plotWidth / bars.length) * 0.22));
    const barWidth = (plotWidth - gap * (bars.length - 1)) / bars.length;
    const xOf = index => left + index * (barWidth + gap);
    const yOf = value => padTop + plotHeight - (value / top) * plotHeight;

    const wrapper = document.createElement('div');
    wrapper.className = 'wo-chart';
    const current = Number.isInteger(options.current) && bars[options.current] ? options.current : null;
    if (current !== null) wrapper.classList.add('has-current');
    const keyHelp = onSelect ? ' Press Enter to open the period.' : '';
    const svg = svgEl('svg', { class: 'wo-chart-svg', viewBox: `0 0 ${width} ${height}`, width, height, role: 'img', tabindex: '0', 'aria-label': `${ariaLabel} Use the left and right arrow keys to read each bar.${keyHelp}` });

    // Vertical axis: gridlines and value labels.
    ticks.forEach((tick, i) => {
      const y = yOf(tick);
      svg.append(svgEl('line', { class: i === 0 ? 'wo-chart-baseline' : 'wo-chart-grid', x1: left, x2: width - right, y1: y, y2: y }));
      svg.append(svgEl('text', { class: 'wo-chart-axis', x: left - 8, y: y + 4, 'text-anchor': 'end' }, axisLabels[i]));
    });

    // Bars and horizontal labels (thinned so they never overlap).
    const maxLabels = Math.max(2, Math.floor(plotWidth / 44));
    const labelEvery = Math.max(1, Math.ceil(bars.length / maxLabels));
    const rects = bars.map((bar, i) => {
      const value = values[i];
      const h = value ? Math.max(3, plotHeight - (yOf(value) - padTop)) : 2;
      const rect = svgEl('rect', { class: (value ? 'wo-chart-bar' : 'wo-chart-bar is-empty') + (i === current ? ' is-current' : ''), x: xOf(i), y: padTop + plotHeight - h, width: Math.max(1, barWidth), height: h, rx: Math.min(4, barWidth / 3) });
      svg.append(rect);
      if (i % labelEvery === 0) {
        svg.append(svgEl('text', { class: 'wo-chart-label', x: xOf(i) + barWidth / 2, y: height - 8, 'text-anchor': 'middle' }, bar.label));
      }
      return rect;
    });
    // Invisible full-height hit areas make thin or empty bars easy to hover and tap.
    const hits = bars.map((bar, i) => {
      const hit = svgEl('rect', { class: 'wo-chart-hit', x: xOf(i) - gap / 2, y: padTop, width: barWidth + gap, height: plotHeight + padBottom });
      svg.append(hit);
      return hit;
    });

    if (!hasData) svg.append(svgEl('text', { class: 'wo-chart-empty', x: left + plotWidth / 2, y: padTop + plotHeight / 2, 'text-anchor': 'middle' }, emptyText));

    const tip = document.createElement('div');
    tip.className = 'wo-chart-tip';
    tip.setAttribute('role', 'status');
    tip.hidden = true;
    wrapper.append(svg, tip);

    let active = null;
    let selected = options.selected ?? null;
    const highlight = () => rects.forEach((rect, i) => rect.classList.toggle('is-active', i === active || i === selected));
    function show(index) {
      if (index === null || !bars[index]) { hide(); return; }
      active = index;
      highlight();
      const bar = bars[index];
      const rows = (bar.details && bar.details.length ? bar.details : [{ label: 'Value', value: withUnit(format(values[index])) }]);
      tip.replaceChildren();
      const title = document.createElement('strong');
      title.textContent = bar.long || bar.label;
      tip.append(title);
      const list = document.createElement('dl');
      for (const row of rows) {
        const dt = document.createElement('dt'); dt.textContent = row.label;
        const dd = document.createElement('dd'); dd.textContent = row.value;
        list.append(dt, dd);
      }
      tip.append(list);
      tip.hidden = false;
      // Position above the bar, kept inside the chart.
      const scale = svg.getBoundingClientRect().width / width || 1;
      const barCenter = (xOf(index) + barWidth / 2) * scale;
      const tipWidth = tip.offsetWidth;
      const boxWidth = wrapper.clientWidth;
      tip.style.left = `${Math.min(Math.max(0, barCenter - tipWidth / 2), Math.max(0, boxWidth - tipWidth))}px`;
      const barTop = Math.min(yOf(values[index] || 0), padTop + plotHeight - 2) * scale;
      tip.style.top = `${Math.max(0, barTop - tip.offsetHeight - 8)}px`;
    }
    function hide() {
      active = null;
      tip.hidden = true;
      highlight();
    }
    const indexAt = clientX => {
      const box = svg.getBoundingClientRect();
      const x = (clientX - box.left) * (width / box.width);
      return Math.min(bars.length - 1, Math.max(0, Math.floor((x - left + gap / 2) / (barWidth + gap))));
    };

    svg.addEventListener('pointermove', event => show(indexAt(event.clientX)));
    svg.addEventListener('pointerdown', event => show(indexAt(event.clientX)));
    svg.addEventListener('pointerleave', event => { if (event.pointerType === 'mouse' && document.activeElement !== svg) hide(); });
    // onSelect may redraw the chart (profile history drill-in), which starts with the details hidden;
    // show them again on the current drawing so a tap still shows the bar's details.
    svg.addEventListener('click', event => {
      if (!onSelect) return;
      const index = indexAt(event.clientX);
      onSelect(index);
      container.woChartShow(index);
    });
    svg.addEventListener('focus', () => {
      const lastWithData = values.reduce((found, value, i) => (value ? i : found), bars.length - 1);
      show(selected ?? active ?? lastWithData);
    });
    svg.addEventListener('blur', hide);
    svg.addEventListener('keydown', event => {
      const current = active ?? 0;
      if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
        event.preventDefault();
        show(Math.min(bars.length - 1, Math.max(0, current + (event.key === 'ArrowRight' ? 1 : -1))));
      } else if (event.key === 'Home' || event.key === 'End') {
        event.preventDefault();
        show(event.key === 'Home' ? 0 : bars.length - 1);
      } else if (event.key === 'Escape') {
        hide();
      } else if ((event.key === 'Enter' || event.key === ' ') && onSelect && active !== null) {
        event.preventDefault();
        onSelect(active);
      }
    });
    // One outside-tap listener per container, replaced on every redraw.
    release(container);
    container.woChartOutside = event => { if (!wrapper.contains(event.target)) hide(); };
    document.addEventListener('pointerdown', container.woChartOutside, { passive: true });

    hits.forEach(hit => hit.setAttribute('aria-hidden', 'true'));
    highlight();
    container.woChartShow = show;
    container.replaceChildren(wrapper);
    return index => { selected = index; highlight(); };
  }

  // Load the matching stylesheet once, so pages only need the script.
  if (!document.querySelector('link[data-wo-chart]')) {
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = 'chart.css';
    link.dataset.woChart = '';
    document.head.append(link);
  }

  window.WorkoutChart = { render, release };
})();
