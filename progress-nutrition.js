// The Progress page's Nutrition section (2026-12-09; it replaced the time-frame graphs of 2026-12-04): one Monday-to-
// Sunday week at a time, with a step back and forward. Calories per day against the target (a dashed line), protein,
// carbs and fat per day against theirs, a tap on a bar reads that day (chart.js), and the few statistics that matter in
// a dropdown, closed by default. A day with nothing logged is never 0 kcal: it is a stub bar that says "Nothing logged"
// and is left out of every average. The maths is nutrition-history.js and progress-data.js (pure, tested); this draws it.
// It only reads: the food log through nutritionStorage.readHistoryLog (read-only, closed after), weigh-ins and the unit
// through workoutStorage.
(() => {
  'use strict';

  const H = window.nutritionHistory;
  const D = window.nutritionData;
  const P = window.progressData;
  const WS = window.workoutStorage;
  const Chart = window.WorkoutChart;
  const $ = selector => document.querySelector(selector);
  const panel = $('[data-view-panel="nutrition"]');
  const lead = $('[data-nh-lead]');
  const box = $('[data-nw]');
  if (!panel || !lead || !box) return;
  const el = (tag, attrs = {}, ...children) => {
    const node = document.createElement(tag);
    for (const [key, value] of Object.entries(attrs)) {
      if (key === 'class') node.className = value;
      else node.setAttribute(key, value);
    }
    node.append(...children.filter(child => child !== null && child !== undefined && child !== false));
    return node;
  };
  const ready = Boolean(H && D && P && Chart && window.nutritionStorage?.readHistoryLog);
  const state = { offset: 0, macro: 'protein', log: null, error: null, read: 0, shown: false, stats: false, drawnIn: false };
  const macroNames = { protein: 'Protein', carbs: 'Carbs', fat: 'Fat' };
  const plural = (count, word) => `${D.fmtInt(count)} ${word}${count === 1 ? '' : 's'}`;
  const kcalText = n => `${D.fmtInt(n)} kcal`;
  const gramText = n => `${D.fmtGrams(n)} g`;
  const unitNow = () => { try { return WS.readUnit(); } catch { return 'lb'; } };
  const weighIns = () => { try { return WS.readBodyweight(); } catch { return []; } };

  // ---------- reading ----------
  async function read() {
    if (!ready) { failed('The food log could not load on this page. Reload to try again.'); return; }
    const ticket = ++state.read;
    if (!state.log && !state.error) setLead('Reading your food log.');
    try {
      const log = await window.nutritionStorage.readHistoryLog();
      if (ticket !== state.read) return;
      state.log = log;
      state.error = null;
    } catch (error) {
      if (ticket !== state.read) return;
      console.warn(error);
      state.log = null;
      state.error = error;
    }
    draw();
  }
  // The status line is written only when its words change, so a read that finds the same log is not spoken again.
  function setLead(text, ...extra) {
    const key = text + extra.map(node => node.textContent ?? node).join('');
    if (lead.dataset.said === key) return;
    lead.dataset.said = key;
    lead.replaceChildren(text, ...extra);
  }
  // Nothing is shown on a failed read: no chart, no 0. It must never look like a day of eating nothing.
  function failed(text, retry = false) {
    let button = null;
    if (retry) {
      button = el('button', { class: 'button nh-retry', type: 'button', 'data-nh-retry': '' }, 'Try again');
      button.addEventListener('click', () => { read(); });
    }
    setLead(text, ...(button ? [' ', button] : []));
    box.hidden = true;
  }

  // ---------- drawing ----------
  let model = null;
  function draw() {
    if (state.error) {
      failed(state.error.name === 'Unavailable'
        ? 'Your food log is not available in this browser, so nothing is shown here. This is not the same as eating nothing.'
        : 'Your food log could not be read just now, so nothing is shown here. This is not the same as eating nothing.', state.error.name !== 'Unavailable');
      return;
    }
    const today = D.dayKey();
    const picker = H.targetPicker(state.log.targets);
    const { days, future } = H.upTo(H.dailyTotals(state.log.entries, picker), today);
    if (!days.length) {
      // The first impression (P7): what will show here, and the way in.
      const start = el('a', { class: 'button button-primary history-start', href: 'nutrition.html?add=1', 'data-nw-log': '' }, 'Log food');
      setLead(future ? `No food logged up to today. ${plural(future, 'day')} logged after today ${future === 1 ? 'is' : 'are'} not shown yet. `
        : 'No food logged yet. Log your first meal and your week shows up here: calories against your target, and protein, carbs and fat. ', start);
      lead.classList.add('history-empty');
      box.hidden = true;
      model = null;
      return;
    }
    lead.classList.remove('history-empty');
    model = { today, days, first: days[0].day, picker, unit: unitNow(), weighIns: weighIns() };
    const notes = [];
    const bad = state.log.skipped.entries;
    if (bad) notes.push(bad === 1 ? '1 saved entry could not be read and is left out.' : `${D.fmtInt(bad)} saved entries could not be read and are left out.`);
    if (state.log.skipped.water) notes.push(`${plural(state.log.skipped.water, 'water record')} could not be read.`);
    if (picker.bad) notes.push(`${plural(picker.bad, 'saved target')} could not be read, so ${picker.bad === 1 ? 'its days have' : 'their days have'} no target here.`);
    if (future) notes.push(`${plural(future, 'day')} logged after today ${future === 1 ? 'is' : 'are'} not shown yet.`);
    setLead([`${plural(days.length, 'day')} logged since ${H.longDay(model.first)}.`, ...notes].join(' '));
    box.hidden = false;
    drawWeek();
  }

  function drawWeek() {
    const { today, days, first, picker } = model;
    const earliest = P.firstOffset('week', today, first);
    state.offset = Math.min(0, Math.max(earliest, state.offset));
    const week = P.nutritionWeek({ days, today, offset: state.offset, targetOf: picker });
    model.week = week;
    $('[data-nw-range]').textContent = P.windowLabel({ key: 'week', offset: state.offset, from: week.from, to: week.end }, today);
    $('[data-nw-step="-1"]').disabled = state.offset <= earliest;
    $('[data-nw-step="1"]').disabled = state.offset >= 0;
    drawCalories(week);
    drawMacros(week);
    drawTable(week);
    drawStats(week);
    drawCharts();
  }

  // A day's tip: what was eaten against that day's target, "Nothing logged" (never 0 kcal), or "Not yet".
  function dayDetails(row, key, unit) {
    if (row.future) return [{ label: 'Not yet', value: '' }];
    const target = row.target[key];
    const text = unit === 'kcal' ? kcalText : gramText;
    const targetRows = target === null ? [] : [{ label: key === 'carbs' && row.logged && model.days.find(day => day.day === row.day)?.carbsLimit ? 'Limit' : 'Target', value: text(target) }];
    if (!row.logged) return [{ label: 'Nothing logged', value: '' }, ...targetRows];
    const against = target === null ? [] : [{ label: 'Against it', value: H.diffText(D.round0(row[key]) - D.round0(target), unit) }];
    return [{ label: 'Eaten', value: text(row[key]) }, ...targetRows, ...against];
  }
  const barsOf = (week, key, unit) => week.rows.map(row => ({ label: row.weekday, long: D.dayDate(row.day, model.today), value: row.logged ? row[key] : 0, details: dayDetails(row, key, unit) }));
  // The target line: the one in force on the last day shown.
  const targetLine = (week, key) => {
    const value = model.picker(week.to)?.[key];
    return typeof value === 'number' && Number.isFinite(value) && value > 0 ? value : null;
  };

  function drawCalories(week) {
    const words = week.current ? 'this week' : 'that week';
    const target = targetLine(week, 'kcal');
    $('[data-nw-headline="calories"]').textContent = week.average
      ? `${kcalText(week.average.kcal)} a day on average, on ${plural(week.logged, 'logged day')}${week.target !== null ? `, against a target of ${kcalText(week.target)}` : ''}.`
      : `Nothing logged ${week.current ? 'this week yet' : 'that week'}.`;
    const chartBox = $('[data-nw-chart="calories"]');
    const bars = barsOf(week, 'kcal', 'kcal');
    const format = n => n.toLocaleString('en-US', { notation: 'compact', maximumFractionDigits: 1 });
    chartBox.nwDraw = () => {
      Chart.render(chartBox, { bars, unit: 'kcal', format, include: target ? [target] : [],
        ariaLabel: `Calories each day, ${words}${target ? `, against your target of ${kcalText(target)}` : ''}. Days with nothing logged are left out of the average.`,
        emptyText: `Nothing logged ${words}` });
      return drawTarget(chartBox, bars, target, format);
    };
    chartBox.nwKey = shown => { $('[data-nw-key="calories"]').textContent = keyText(target, shown, 'calorie target', kcalText); };
  }

  function drawMacros(week) {
    const pick = $('[data-nw-macro-pick]');
    if (!pick.childElementCount) {
      pick.append(...Object.entries(macroNames).map(([key, name]) => {
        const button = el('button', { class: 'button', type: 'button', 'data-macro': key }, name);
        button.addEventListener('click', () => { state.macro = key; drawMacros(model.week); drawCharts(); });
        return button;
      }));
    }
    for (const button of pick.children) button.setAttribute('aria-pressed', String(button.dataset.macro === state.macro));
    const key = state.macro;
    const name = macroNames[key];
    const words = week.current ? 'this week' : 'that week';
    const target = targetLine(week, key);
    const withTarget = week.rows.filter(row => row.logged && row.target[key] !== null);
    const averageTarget = withTarget.length ? D.round0(withTarget.reduce((sum, row) => sum + row.target[key], 0) / withTarget.length) : null;
    // Carbs on a Keto or Lower carb day are net carbs, as that day was counted (D137).
    const net = key === 'carbs' ? H.netCarbsNote(model.days, { from: week.from, to: week.to }) : null;
    $('[data-nw-headline="macros"]').textContent = week.average
      ? `${name}: ${D.fmtInt(week.average[key])} g a day on average${averageTarget !== null ? `, against ${D.fmtInt(averageTarget)} g` : ''}.${net ? ' ' + net : ''}`
      : `Nothing logged ${week.current ? 'this week yet' : 'that week'}.`;
    const chartBox = $('[data-nw-chart="macros"]');
    chartBox.style.setProperty('--metric-color', `var(--${key})`);
    const bars = barsOf(week, key, 'g');
    const format = n => n.toLocaleString('en-US', { maximumFractionDigits: 1 });
    chartBox.nwDraw = () => {
      Chart.render(chartBox, { bars, unit: 'g', format, include: target ? [target] : [],
        ariaLabel: `${name} each day in grams, ${words}${target ? `, against your target of ${target} g` : ''}. Days with nothing logged are left out of the average.`,
        emptyText: `Nothing logged ${words}` });
      return drawTarget(chartBox, bars, target, format);
    };
    chartBox.nwKey = shown => { $('[data-nw-key="macros"]').textContent = keyText(target, shown, `${name.toLowerCase()} target`, n => `${D.fmtInt(n)} g`); };
  }

  // What the dashed line is, in words (P5, P16), or why there is none.
  function keyText(target, shown, what, text) {
    if (target === null) return 'No target for these days. Set your targets on the Nutrition tab to see them here.';
    if (shown === 'empty' || !shown) return `Your ${what}: ${text(target)}.`;
    return `Dashed line: your ${what}, ${text(target)}.`;
  }

  // The target line, laid over chart.js's bars on the chart's own scale. The axis must reach the target, or the line
  // would vanish exactly when the days are furthest under it (review 1, M2): each graph passes include: [target] to
  // chart.js (the option lands with the merge); until chart.js has it, the axis is drawn again here to the same steps
  // chart.js uses, and the bars set to it. Gives whether the line was drawn, or 'empty' with no bar to draw against.
  const chartIncludes = () => /\binclude\b/.test(String(Chart.render));
  function niceTicks(max) {
    if (!(max > 0)) return [0, 1];
    const rough = max / 4;
    const magnitude = 10 ** Math.floor(Math.log10(rough));
    const stepSize = [1, 2, 2.5, 5, 10].map(m => m * magnitude).find(s => s >= rough);
    const ticks = [];
    for (let t = 0; t < max + stepSize * 0.001; t += stepSize) ticks.push(Math.round(t * 1000) / 1000);
    if (ticks.at(-1) < max) ticks.push(ticks.at(-1) + stepSize);
    return ticks;
  }
  const ns = 'http://www.w3.org/2000/svg';
  const svgNode = (tag, attrs, text) => {
    const node = document.createElementNS(ns, tag);
    for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, value);
    if (text !== undefined) node.textContent = text;
    return node;
  };
  function drawTarget(chartBox, bars, target, format) {
    const svg = chartBox.querySelector('svg.wo-chart-svg');
    if (!svg || target === null || svg.querySelector('.wo-chart-target')) return target !== null;
    const max = Math.max(...bars.map(bar => bar.value || 0), 0);
    if (!(max > 0)) return 'empty';
    const base = svg.querySelector('.wo-chart-baseline');
    const grids = svg.querySelectorAll('.wo-chart-grid');
    if (!base || !grids.length) return false;
    const y0 = Number(base.getAttribute('y1'));
    const yTop = Number(grids[grids.length - 1].getAttribute('y1'));
    const plot = y0 - yTop;
    const x1 = Number(base.getAttribute('x1'));
    const x2 = Number(base.getAttribute('x2'));
    const ticks = niceTicks(Math.max(max, target));
    const top = ticks.at(-1);
    if (!chartIncludes() && niceTicks(max).at(-1) < top) {
      // chart.js drew the axis for the bars alone: draw it again to reach the target, and the bars to that axis.
      for (const node of svg.querySelectorAll('.wo-chart-grid, .wo-chart-axis')) node.remove();
      const firstBar = svg.querySelector('.wo-chart-bar');
      ticks.forEach((tick, i) => {
        const y = y0 - (tick / top) * plot;
        if (i) svg.insertBefore(svgNode('line', { class: 'wo-chart-grid', x1, x2, y1: y, y2: y }), firstBar);
        svg.insertBefore(svgNode('text', { class: 'wo-chart-axis', x: x1 - 8, y: y + 4, 'text-anchor': 'end' }, format(tick)), firstBar);
      });
      svg.querySelectorAll('.wo-chart-bar').forEach((rect, i) => {
        const value = bars[i]?.value || 0;
        const h = value ? Math.max(3, (value / top) * plot) : 2;
        rect.setAttribute('y', y0 - h);
        rect.setAttribute('height', h);
      });
    }
    const y = y0 - (target / top) * plot;
    // Under the hit areas, so a tap on the line still reads the day.
    svg.insertBefore(svgNode('line', { class: 'nw-target-line', x1, x2, y1: y, y2: y, 'aria-hidden': 'true' }), svg.querySelector('.wo-chart-hit'));
    return true;
  }

  // The week day by day, for reading and for screen readers (the unit in the headers, so cells are short numbers).
  // Short days ("Mon 7", the full date for screen readers) and one "Nothing logged" or "Not yet" across a row, so it fits
  // at 320 px (review 1, C4).
  function drawTable(week) {
    const dayCell = row => {
      return el('th', { scope: 'row' }, el('span', { 'aria-hidden': 'true' }, `${row.weekday} ${Number(row.day.slice(8))}`), el('span', { class: 'sr-only' }, D.dayDate(row.day, model.today)));
    };
    $('[data-nw-table]').replaceChildren(
      el('caption', { class: 'sr-only' }, `Calories, protein, carbs and fat each day, ${week.current ? 'this week' : 'that week'}`),
      el('thead', {}, el('tr', {}, ...['Day', 'Calories', 'Protein (g)', 'Carbs (g)', 'Fat (g)'].map(text => el('th', { scope: 'col' }, text)))),
      el('tbody', {}, ...week.rows.map(row => el('tr', {}, dayCell(row),
        ...(row.logged ? [el('td', {}, D.fmtInt(row.kcal)), ...['protein', 'carbs', 'fat'].map(key => el('td', {}, D.fmtGrams(row[key])))]
          : [el('td', { class: 'nw-none', colspan: '4' }, row.future ? 'Not yet' : 'Nothing logged')])))));
  }

  // ---------- the statistics: a few numbers in plain words, for the week shown ----------
  function drawStats(week) {
    const window_ = { from: week.from, to: week.to, unit: 'day', buckets: [] };
    const s = H.statistics({ days: model.days, window: window_, firstDay: model.first, today: model.today, water: state.log.water, weighIns: model.weighIns, unit: model.unit });
    const rows = [];
    const row = (key, name, value, detail = null) => rows.push(el('div', { class: 'nh-stat', 'data-stat': key }, el('dt', {}, name), el('dd', {}, value, detail ? el('small', {}, detail) : null)));
    if (s.average) row('average', 'Average a day', kcalText(s.average.kcal), `Protein ${D.fmtInt(s.average.protein)} g · Carbs ${D.fmtInt(s.average.carbs)} g · Fat ${D.fmtInt(s.average.fat)} g`);
    else row('average', 'Average a day', 'Nothing logged', 'No food logged in this week.');
    // A past week counts all 7 days; this week counts today once something is logged (review 2, S5).
    row('logged', 'Days logged', `${D.fmtInt(s.logged.logged)} of ${D.fmtInt(s.logged.of)}`,
      week.current ? 'Counted from your first logged day, today once something is logged.' : 'Counted from your first logged day.');
    if (s.within.of) row('within', 'Near your calorie target', `${D.fmtInt(s.within.within)} of ${plural(s.within.of, 'day')}`, `Within ${Math.round(H.settings.withinShare * 100)} % of that day's target.`);
    else if (!week.logged) row('within', 'Near your calorie target', 'Nothing logged', `No food logged ${week.current ? 'this week yet' : 'that week'}.`);
    else row('within', 'Near your calorie target', 'No target', model.picker.any ? 'None of these days had a target.' : 'Set your targets on the Nutrition tab to compare.');
    // The streak is about today, so it shows for the current week only (review 1, C11).
    if (week.current) row('streak', 'Logging streak', plural(s.streak.days, 'day'), s.streak.days ? `Up to ${s.streak.last === model.today ? 'today' : 'yesterday'}.` : 'Log food today to start one.');
    const w = s.weight;
    if (w.total && w.count && w.changeKg !== null && w.showTrend) row('weight', 'Weight trend', H.weightChange(w.startKg, w.endKg, model.unit).text, `${D.weightText(w.startKg, model.unit)} to ${D.weightText(w.endKg, model.unit)}.`);
    else row('weight', 'Weight trend', '–', w.total ? (w.count ? `The trend starts at ${D.progressSettings.lineFrom} weigh-ins.` : 'No weigh-ins in this week.') : 'No weigh-ins yet. Add them under Body.');
    $('[data-nw-stats-list]').replaceChildren(...rows);
  }
  const statsToggle = $('[data-nw-stats-toggle]');
  const statsBody = $('[data-nw-stats-body]');
  statsToggle.addEventListener('click', () => {
    state.stats = !state.stats;
    statsToggle.setAttribute('aria-expanded', String(state.stats));
    statsBody.classList.toggle('is-open', state.stats);
    statsBody.toggleAttribute('inert', !state.stats);
  });

  // ---------- the week steps ----------
  for (const button of document.querySelectorAll('[data-nw-step]')) {
    button.addEventListener('click', () => {
      const by = Number(button.dataset.nwStep);
      if (!model) return;
      state.offset += by;
      drawWeek();
      if (button.disabled) $(`[data-nw-step="${-by}"]`).focus();
    });
  }

  // Charts size to their box: drawn once shown and again when the width changes. The bars grow in the first time (P3).
  function drawCharts() {
    if (!state.shown || !model || box.hidden) return;
    for (const chartBox of document.querySelectorAll('[data-nw-chart]')) {
      if (!chartBox.nwDraw || chartBox.offsetParent === null) continue;
      chartBox.classList.toggle('progress-draw-in', !state.drawnIn);
      const shown = chartBox.nwDraw();
      chartBox.nwKey?.(shown);
    }
    state.drawnIn = true;
  }
  let width = 0;
  if ('ResizeObserver' in window) new ResizeObserver(() => {
    const now = panel.clientWidth;
    if (now && now !== width) { width = now; drawCharts(); }
  }).observe(panel);

  // Back to the page, or into view again: read again, so food logged meanwhile shows (keeping the week shown).
  const again = () => { if (state.shown && document.visibilityState === 'visible') read(); };
  window.addEventListener('pageshow', event => { if (event.persisted) again(); });
  document.addEventListener('visibilitychange', again);
  window.addEventListener('storage', event => { if (event.key === null || /bodyweight|weight-unit/.test(event.key ?? '')) again(); });

  window.progressNutrition = Object.freeze({
    // progress-page.js calls these as the section is shown and left.
    show() { state.shown = true; if (model) drawCharts(); read(); },
    hide() { state.shown = false; },
  });
})();
