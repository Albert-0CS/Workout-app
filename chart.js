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
//   include: number | null,             // a value the axis must reach even when every bar is lower, such as a target (optional)
//   animate: false,                     // skip the draw-in on the first drawing (optional; renderLine takes it too)
// })
// After a render, container.woChartY(value) is the value's y in the chart's own viewBox, for a page that lays a line over
// the bars (the calorie target on Progress).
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

  // Draw in once (P3, 2026-12-09): a container's chart gets .wo-chart-enter the first time it comes into view (a
  // quarter of it on screen; review D1-1 S3, 2026-12-13), and chart.css animates it (bars grow up from the axis, the
  // line wipes in) only with no reduced-motion preference. Without IntersectionObserver it happens at once. A redraw
  // in the same container (a new range or unit) does not animate again; options.animate === false skips it.
  const drawn = new WeakSet();
  const waiting = new WeakMap();   // container -> the observer waiting for its chart to come into view
  function enter(container, wrapper, options) {
    if (drawn.has(container)) return;
    waiting.get(container)?.disconnect();
    waiting.delete(container);
    if (options.animate === false) { drawn.add(container); return; }
    const play = () => { drawn.add(container); wrapper.classList.add('wo-chart-enter'); };
    if (typeof IntersectionObserver !== 'function') { play(); return; }
    const watch = new IntersectionObserver(entries => {
      if (!entries.some(entry => entry.isIntersecting)) return;
      watch.disconnect();
      waiting.delete(container);
      if (container.contains(wrapper)) play();
    }, { threshold: 0.25 });
    waiting.set(container, watch);
    watch.observe(wrapper);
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
    const include = Number.isFinite(options.include) ? options.include : 0;
    const ticks = niceTicks(Math.max(...values, 0, include));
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
      rect.style.setProperty('--i', String(i));   // the draw-in's stagger (chart.css)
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
    enter(container, wrapper, options);
    container.woChartShow = show;
    container.woChartY = yOf;
    container.replaceChildren(wrapper);
    return index => { selected = index; highlight(); };
  }

  // ---------- line chart (2d, D33) ----------
  // window.WorkoutChart.renderLine(container, {
  //   points: [{ day: 'YYYY-MM-DD', value, long?, details?: [{ label, value }] }],  // dots (weigh-ins, readings)
  //   trend: [{ day, value }] | null,      // a line (the smoothed trend, or the points joined)
  //   min, max,                            // optional: the values the axis must cover; it starts near them, not at 0
  //   unit: 'kg', ariaLabel, format: value => string, from, to (day keys, optional), height (200), emptyText,
  //   breakDays,                           // optional: the trend is dashed across a gap of more days than this
  // })
  // Added for the Food tab's Progress view; render above is unchanged, so every bar chart stays as it was. Its look is in
  // chart.css (.wo-line-*, moved there from inline style attributes on 2026-12-09 for the Content Security Policy);
  // the axis, gridlines and the tip reuse the bar chart's classes.
  const dayNum = key => { const [y, m, d] = key.split('-').map(Number); return Date.UTC(y, m - 1, d) / 864e5; };
  const dayOf = n => new Date(n * 864e5);
  function niceRange(low, high) {
    if (!(high > low)) { const pad = Math.max(1, Math.abs(low) * 0.02); low -= pad; high += pad; }
    const rough = (high - low) / 4;
    const magnitude = 10 ** Math.floor(Math.log10(rough));
    const step = [1, 2, 2.5, 5, 10].map(m => m * magnitude).find(s => s >= rough);
    const start = Math.floor(low / step + 1e-9) * step;
    const ticks = [];
    for (let t = start; t < high + step - 1e-9; t += step) ticks.push(Math.round(t * 1000) / 1000);
    if (ticks.length < 2) ticks.push(ticks[0] + step);
    return ticks;
  }
  function renderLine(container, options) {
    const { unit = '', ariaLabel = '', emptyText = 'No readings yet' } = options;
    const points = (options.points || []).filter(p => p && typeof p.value === 'number' && Number.isFinite(p.value)).sort((a, b) => (a.day < b.day ? -1 : 1));
    const trend = (options.trend || []).filter(p => p && typeof p.value === 'number' && Number.isFinite(p.value)).sort((a, b) => (a.day < b.day ? -1 : 1));
    const format = options.format || (value => value.toLocaleString('en-US', { maximumFractionDigits: 1 }));
    const values = [...points, ...trend].map(p => p.value);
    if (typeof options.min === 'number') values.push(options.min);
    if (typeof options.max === 'number') values.push(options.max);
    const ticks = values.length ? niceRange(Math.min(...values), Math.max(...values)) : [0, 1];
    const lo = ticks[0], hi = ticks[ticks.length - 1];
    const days = [...points, ...trend].map(p => dayNum(p.day));
    let d0 = options.from ? dayNum(options.from) : Math.min(...days);
    let d1 = options.to ? dayNum(options.to) : Math.max(...days);
    if (!Number.isFinite(d0) || !Number.isFinite(d1)) { d0 = 0; d1 = 1; }

    const width = Math.round(Math.max(240, container.clientWidth || 600));
    const height = options.height || 200;
    const axisLabels = ticks.map(format);
    const left = Math.max(30, Math.max(...axisLabels.map(label => label.length)) * 6.6 + 12);
    const right = 10, padTop = 10, padBottom = 26;
    const plotWidth = width - left - right;
    const plotHeight = height - padTop - padBottom;
    const xOf = day => (d1 > d0 ? left + (dayNum(day) - d0) / (d1 - d0) * plotWidth : left + plotWidth / 2);
    const yOf = value => padTop + plotHeight - (value - lo) / (hi - lo) * plotHeight;

    const wrapper = document.createElement('div');
    wrapper.className = 'wo-chart wo-line';
    const svg = svgEl('svg', { class: 'wo-chart-svg', viewBox: `0 0 ${width} ${height}`, width, height, role: 'img', tabindex: points.length ? '0' : '-1',
      'aria-label': points.length ? `${ariaLabel} Use the left and right arrow keys to read each point.` : `${ariaLabel} ${emptyText}` });
    ticks.forEach((tick, i) => {
      const y = yOf(tick);
      svg.append(svgEl('line', { class: i === 0 ? 'wo-chart-baseline' : 'wo-chart-grid', x1: left, x2: width - right, y1: y, y2: y }));
      svg.append(svgEl('text', { class: 'wo-chart-axis', x: left - 8, y: y + 4, 'text-anchor': 'end' }, axisLabels[i]));
    });
    // Date labels along the bottom, as many as fit (about one per 70 px): "Dec 2", or "Dec 2026" over long spans.
    const long = d1 - d0 > 120;
    const labelCount = d1 > d0 ? Math.max(2, Math.min(5, Math.floor(plotWidth / 70))) : 1;
    for (let i = 0; i < labelCount; i++) {
      const n = labelCount === 1 ? (d0 + d1) / 2 : d0 + (d1 - d0) * i / (labelCount - 1);
      const text = dayOf(Math.round(n)).toLocaleDateString('en-US', long ? { month: 'short', year: 'numeric', timeZone: 'UTC' } : { month: 'short', day: 'numeric', timeZone: 'UTC' });
      const x = labelCount === 1 ? left + plotWidth / 2 : left + plotWidth * i / (labelCount - 1);
      svg.append(svgEl('text', { class: 'wo-chart-label', x, y: height - 8, 'text-anchor': labelCount === 1 ? 'middle' : i === 0 ? 'start' : i === labelCount - 1 ? 'end' : 'middle' }, text));
    }
    // The trend as solid runs; across a gap longer than breakDays (optional) it is drawn faint and dashed, as nothing was
    // measured there, and the text equivalent says so.
    let dashed = 0;
    // The trend's runs and gaps share one group, so the draw-in wipes them in as one line.
    const paths = svgEl('g', { class: 'wo-line-paths' });
    svg.append(paths);
    if (trend.length > 1) {
      const at = p => `${xOf(p.day).toFixed(1)},${yOf(p.value).toFixed(1)}`;
      let run = [trend[0]];
      const flush = () => { if (run.length > 1) paths.append(svgEl('polyline', { class: 'wo-line-trend', fill: 'none', points: run.map(at).join(' ') })); };
      for (let i = 1; i < trend.length; i++) {
        if (options.breakDays && dayNum(trend[i].day) - dayNum(trend[i - 1].day) > options.breakDays) {
          flush();
          dashed++;
          paths.append(svgEl('line', { class: 'wo-line-gap', x1: xOf(trend[i - 1].day), y1: yOf(trend[i - 1].value), x2: xOf(trend[i].day), y2: yOf(trend[i].value) }));
          run = [trend[i]];
        } else run.push(trend[i]);
      }
      flush();
    }
    if (dashed) svg.setAttribute('aria-label', `${svg.getAttribute('aria-label')} The line is dashed where readings are more than ${options.breakDays} days apart.`);
    const dots = points.map(p => {
      const dot = svgEl('circle', { class: 'wo-line-dot', cx: xOf(p.day), cy: yOf(p.value), r: 3.5 });
      svg.append(dot);
      return dot;
    });
    if (!points.length) svg.append(svgEl('text', { class: 'wo-chart-empty', x: left + plotWidth / 2, y: padTop + plotHeight / 2, 'text-anchor': 'middle' }, emptyText));

    const tip = document.createElement('div');
    tip.className = 'wo-chart-tip';
    tip.setAttribute('role', 'status');
    tip.hidden = true;
    wrapper.append(svg, tip);
    let active = null;
    function show(index) {
      if (index === null || !points[index]) { hide(); return; }
      active = index;
      dots.forEach((dot, i) => {
        dot.setAttribute('r', i === index ? 6 : 3.5);
        dot.classList.toggle('is-active', i === index);
      });
      const point = points[index];
      tip.replaceChildren();
      const title = document.createElement('strong');
      title.textContent = point.long || point.day;
      const list = document.createElement('dl');
      for (const row of (point.details?.length ? point.details : [{ label: 'Value', value: unit ? `${format(point.value)} ${unit}` : format(point.value) }])) {
        const dt = document.createElement('dt'); dt.textContent = row.label;
        const dd = document.createElement('dd'); dd.textContent = row.value;
        list.append(dt, dd);
      }
      tip.append(title, list);
      tip.hidden = false;
      const scale = svg.getBoundingClientRect().width / width || 1;
      const x = xOf(point.day) * scale;
      tip.style.left = `${Math.min(Math.max(0, x - tip.offsetWidth / 2), Math.max(0, wrapper.clientWidth - tip.offsetWidth))}px`;
      tip.style.top = `${Math.max(0, yOf(point.value) * scale - tip.offsetHeight - 12)}px`;
    }
    function hide() {
      active = null;
      tip.hidden = true;
      dots.forEach(dot => { dot.setAttribute('r', 3.5); dot.classList.remove('is-active'); });
    }
    const nearest = clientX => {
      if (!points.length) return null;
      const box = svg.getBoundingClientRect();
      const x = (clientX - box.left) * (width / box.width);
      let best = 0;
      points.forEach((p, i) => { if (Math.abs(xOf(p.day) - x) < Math.abs(xOf(points[best].day) - x)) best = i; });
      return best;
    };
    svg.addEventListener('pointermove', event => show(nearest(event.clientX)));
    svg.addEventListener('pointerdown', event => show(nearest(event.clientX)));
    svg.addEventListener('pointerleave', event => { if (event.pointerType === 'mouse' && document.activeElement !== svg) hide(); });
    svg.addEventListener('focus', () => show(active ?? points.length - 1));
    svg.addEventListener('blur', hide);
    svg.addEventListener('keydown', event => {
      if (!points.length) return;
      const now = active ?? points.length - 1;
      if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') { event.preventDefault(); show(Math.min(points.length - 1, Math.max(0, now + (event.key === 'ArrowRight' ? 1 : -1)))); }
      else if (event.key === 'Home' || event.key === 'End') { event.preventDefault(); show(event.key === 'Home' ? 0 : points.length - 1); }
      else if (event.key === 'Escape') hide();
    });
    release(container);
    container.woChartOutside = event => { if (!wrapper.contains(event.target)) hide(); };
    document.addEventListener('pointerdown', container.woChartOutside, { passive: true });
    enter(container, wrapper, options);
    container.woChartShow = show;
    container.replaceChildren(wrapper);
    return { show, hide };
  }

  // Load the matching stylesheet once, so pages only need the script.
  if (!document.querySelector('link[data-wo-chart]')) {
    const link = document.createElement('link');
    link.rel = 'stylesheet';
    link.href = 'chart.css';
    link.dataset.woChart = '';
    document.head.append(link);
  }

  window.WorkoutChart = { render, release, renderLine };
})();
