// The Workout section's stats (moved from Home's Recent stats on 2026-12-09, copied from home.js): a time frame (this
// week, the last 2 weeks, this month in Monday-to-Sunday weeks, the last 12 months), the lead numbers with the period
// before beside them (P16), the graph of weight lifted, workouts or sets (chart.js), a tap on a bar listing that
// period's workouts, and the recent personal bests. Home's "Stats for" is the page's own Show picker: the workouts given
// here are the ones Show keeps. It only reads.
(() => {
  'use strict';

  const box = document.querySelector('[data-stats]');
  const storage = window.workoutStorage;
  if (!box || !storage) return;
  const number = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });
  const el = (tag, attrs = {}, ...children) => {
    const node = document.createElement(tag);
    for (const [key, value] of Object.entries(attrs)) {
      if (key === 'class') node.className = value;
      else node.setAttribute(key, value);
    }
    // Text goes in as text nodes, never as markup: workout names are typed by you.
    node.append(...children.filter(child => child !== null && child !== undefined && child !== false));
    return node;
  };

  // ---------- dates ----------
  const parseDate = iso => { const [y, m, d] = iso.split('-').map(Number); return new Date(y, m - 1, d); };
  const startOfDay = date => new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const isoDay = date => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  const addDays = (date, days) => new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
  const startOfWeek = date => addDays(startOfDay(date), -((date.getDay() + 6) % 7));   // Monday
  const fmt = (date, options) => date.toLocaleDateString('en-US', options);
  const shortDate = date => fmt(date, { month: 'short', day: 'numeric' }).replace(' ', ' ');
  const countLabel = (count, label) => `${number.format(count)} ${label}${count === 1 ? '' : 's'}`;

  // ---------- the numbers (as Home counted them) ----------
  const everySet = workout => workout.exercises.flatMap(exercise => (Array.isArray(exercise.sets) ? exercise.sets : []));
  // A warm-up is left out of the stats and personal bests (decided 2026-11-26).
  const setsOf = workout => everySet(workout).filter(set => set?.warmup !== true);
  const volumeOf = sets => sets.reduce((sum, set) => sum + storage.pounds(set) * (Number(set.reps) || 0), 0);
  const repsOf = sets => sets.reduce((sum, set) => sum + (Number(set.reps) || 0), 0);
  const setLabel = set => `${set.weight} ${set.unit} × ${set.reps}`;
  let names = null;
  const exerciseName = id => {
    if (!names) {
      names = new Map();
      try { for (const exercise of window.loadExerciseCatalog()) names.set(exercise.id, exercise.name); } catch { /* names from the id */ }
    }
    return names.get(id) || id.split('-').map(word => word.charAt(0).toUpperCase() + word.slice(1)).join(' ');
  };
  // Personal bests are records.js's (one definition): worked out from every workout, then those in the workouts shown.
  function bestsShown(all, shown) {
    if (!window.workoutRecords) return [];
    let setAside = [];
    try { setAside = storage.readAnswers().setAside; } catch { /* none */ }
    const ids = new Set(shown.map(workout => workout.id));
    return window.workoutRecords.personalBests(all, { setAside }).filter(record => ids.has(record.workoutId)).map(record => ({ ...record, date: parseDate(record.date) }));
  }
  // Weeks in a row with a workout: weekly-sets.js, one definition with Home (2026-12-19). A week the program in use planned
  // as rest only never ends it.
  function weekStreak(workouts, today) {
    const W = window.weeklySets;
    const day = isoDay(today);
    return W.weekStreak(workouts, day, W.restWeeks(storage.readProgram(), window.workoutProgram, day));
  }

  // ---------- time frames ----------
  // before: the same length just before it, for the number beside each lead figure (none for the year).
  const PERIODS = {
    week: { label: 'This week', name: 'Week', before: 'last week' },
    '2weeks': { label: 'Last 2 weeks', name: '2 weeks', before: 'the 2 weeks before' },
    month: { label: 'This month', name: 'Month', before: 'last month' },
    year: { label: 'Last 12 months', name: 'Year', before: null },
  };
  function periodBuckets(key, today) {
    const buckets = [];
    if (key === 'week' || key === '2weeks') {
      const start = key === 'week' ? startOfWeek(today) : addDays(startOfWeek(today), -7);
      const days = key === 'week' ? 7 : 14;
      for (let i = 0; i < days; i++) {
        const day = addDays(start, i);
        buckets.push({ start: day, end: addDays(day, 1), label: key === 'week' ? fmt(day, { weekday: 'short' }) : String(day.getDate()), long: fmt(day, { weekday: 'short', month: 'short', day: 'numeric' }) });
      }
    } else if (key === 'month') {
      // The calendar month in Monday-to-Sunday weeks, cut at its edges (weeklySets.monthWeeks, as an exercise's Month).
      for (const week of window.weeklySets.monthWeeks(today.getFullYear(), today.getMonth() + 1)) {
        const start = parseDate(week.start);
        buckets.push({ start, end: parseDate(week.end), label: fmt(start, { month: 'short', day: 'numeric' }), long: `Week of ${fmt(start, { month: 'short', day: 'numeric' })}` });
      }
    } else {
      for (let i = 11; i >= 0; i--) {
        const start = new Date(today.getFullYear(), today.getMonth() - i, 1);
        buckets.push({ start, end: new Date(today.getFullYear(), today.getMonth() - i + 1, 1), label: fmt(start, { month: 'short' }), long: fmt(start, { month: 'long', year: 'numeric' }) });
      }
    }
    return buckets;
  }
  // The span just before a frame: the week, 2 weeks or calendar month before. Null for the year.
  function spanBefore(key, start) {
    if (key === 'week') return { start: addDays(start, -7), end: start };
    if (key === '2weeks') return { start: addDays(start, -14), end: start };
    if (key === 'month') return { start: new Date(start.getFullYear(), start.getMonth() - 1, 1), end: start };
    return null;
  }

  const METRICS = {
    volume: { label: 'Weight lifted', unit: 'lb', color: 'weight', value: list => volumeOf(list.flatMap(setsOf)) },
    workouts: { label: 'Workouts', unit: '', color: 'workouts', value: list => list.length },
    sets: { label: 'Sets', unit: '', color: 'sets', value: list => list.flatMap(setsOf).length },
  };
  // back: whole weeks back, 0 or less, from ?week= in the address (Home's Last week card), so Stats opens on the week the card
  // is about, as the muscles do. No time frame is pressed then; Week, or any other, goes to the frame holding today.
  const state = { period: 'week', back: window.progressData?.weekOffset(new URLSearchParams(location.search).get('week'), isoDay(new Date())) ?? 0, metric: 'volume', bucket: null, workouts: [], all: [], drawn: false };
  let drawChart = null;

  // Buttons with aria-pressed, redrawn in place so focus stays on the one pressed.
  function segmented(label, entries, current, pick, data) {
    // The same tray as Muscles trained's time frame, so one control has one look (review 1, S7).
    const group = el('div', { class: 'history-periods', role: 'group', 'aria-label': label },
      ...entries.map(([key, name]) => {
        const button = el('button', { class: 'button', type: 'button', 'aria-pressed': String(key === current), [data]: key }, name);
        button.addEventListener('click', () => {
          const keys = entries.map(([each]) => each);
          const forward = keys.indexOf(key) > keys.indexOf(current);
          // What the buttons choose slides in from the side the choice moved to; the buttons stay.
          const shown = () => box.querySelector(data === 'data-metric-pick' ? '.stats-graph' : '.stats-shown');
          const redraw = () => pick(key);
          if (window.pageMotion && key !== current) pageMotion.slide(shown(), redraw, forward, { soft: true, to: shown }); else redraw();
          box.querySelector(`[${data}="${key}"]`)?.focus();
        });
        return button;
      }));
    group.style.setProperty('--count', String(entries.length));
    return group;
  }

  const periodLabel = () => (state.back === -1 ? 'Last week' : state.back ? 'An earlier week' : PERIODS[state.period].label);

  function draw() {
    const { workouts, all } = state;
    const today = startOfDay(new Date());
    const buckets = periodBuckets(state.period, addDays(today, 7 * state.back));
    const start = buckets[0].start;
    const end = buckets.at(-1).end;
    const inSpan = (list, from, to) => list.filter(workout => { const date = parseDate(workout.date); return date >= from && date < to; });
    const inRange = inSpan(workouts, start, end);
    const sets = inRange.flatMap(setsOf);
    const bests = bestsShown(all, workouts).filter(record => record.date >= start && record.date < end);
    const streak = weekStreak(workouts, today);
    // The period before, beside each lead figure (P16: a number is judged against the one before it).
    const span = spanBefore(state.period, start);
    const before = span ? inSpan(workouts, span.start, span.end) : null;
    const beforeLine = value => (before ? el('small', { class: 'stat-before' }, `${value} ${state.back ? 'the week before' : PERIODS[state.period].before}`) : null);
    const stat = (key, label, value, unit, extra = null) => el('div', { class: 'stat', 'data-metric': key },
      el('dt', {}, label),
      el('dd', {}, value, unit ? el('small', {}, ` ${unit}`) : null, extra));
    const grid = el('div', { class: 'stat-groups' },
      el('dl', { class: 'stat-grid' },
        stat('workouts', 'Workouts logged', number.format(inRange.length), '', beforeLine(before ? number.format(before.length) : '')),
        stat('weight', 'Weight lifted', number.format(volumeOf(sets)), 'lb', beforeLine(before ? `${number.format(volumeOf(before.flatMap(setsOf)))} lb` : '')),
        stat('streak', 'Week streak', number.format(streak), streak === 1 ? 'week' : 'weeks')),
      el('dl', { class: 'stat-strip' },
        stat('sets', 'Sets', number.format(sets.length)),
        stat('reps', 'Reps', number.format(repsOf(sets))),
        stat('strength', 'Personal bests', number.format(bests.length))));
    const range = `${fmt(start, { month: 'short', day: 'numeric' })} – ${fmt(addDays(end, -1), { month: 'short', day: 'numeric', year: 'numeric' })}`;
    const children = [
      segmented('Time frame', Object.entries(PERIODS).map(([key, period]) => [key, period.name]), state.back ? null : state.period, key => { state.period = key; state.back = 0; state.bucket = null; draw(); }, 'data-period'),
      el('div', { class: 'stats-shown' }, el('p', { class: 'stats-period', 'data-stats-period': '' }, `${periodLabel()} · ${range}`),
        grid, chartFigure(buckets, inRange))];
    if (bests.length) {
      children.push(el('h3', { class: 'pb-title' }, 'Recent personal bests'), el('ul', { class: 'pb-list' },
        ...bests.slice(-5).reverse().map(record => el('li', {}, `${exerciseName(record.exerciseId)}: ${setLabel(record.set)} · ${shortDate(record.date)}`))));
    }
    window.WorkoutChart?.release?.(box.querySelector('.stats-chart-plot'));
    box.replaceChildren(...children);
    if (drawChart && window.WorkoutChart) drawChart();
  }

  function chartFigure(buckets, workouts) {
    const metric = METRICS[state.metric];
    const bucketWorkouts = buckets.map(bucket => workouts.filter(workout => { const date = parseDate(workout.date); return date >= bucket.start && date < bucket.end; }));
    const bars = buckets.map((bucket, index) => {
      const inBucket = bucketWorkouts[index];
      const sets = inBucket.flatMap(setsOf);
      return { label: bucket.label, long: bucket.long, value: metric.value(inBucket), details: [
        { label: 'Weight lifted', value: `${number.format(volumeOf(sets))} lb` },
        { label: 'Workouts', value: number.format(inBucket.length) },
        { label: 'Sets', value: number.format(sets.length) },
        { label: 'Reps', value: number.format(repsOf(sets)) },
      ] };
    });
    const grouping = state.period === 'year' ? 'month' : state.period === 'month' ? 'week' : 'day';
    // One element for every redraw: chart.js grows the bars in once per container (P3), never again on a new time frame.
    const plot = state.plot ??= el('div', { class: 'stats-chart-plot' });
    plot.dataset.metric = metric.color;
    // A tap on a bar (or Enter on it) lists that period's workouts under the graph.
    const sessionStatus = el('p', { class: 'stats-session-status', role: 'status' });
    const sessionList = el('ul', { class: 'exercise-list' });
    let highlight;
    const showSessions = index => {
      state.bucket = index;
      const picked = index === null ? [] : bucketWorkouts[index];
      sessionStatus.textContent = index === null ? `Tap a bar to see that ${grouping}'s workouts.` : `${countLabel(picked.length, 'workout')} · ${buckets[index].long}`;
      sessionList.replaceChildren(...[...picked].reverse().map(workout => {
        const name = el('span', { class: 'exercise-name' }, workout.name || 'Workout');
        const detail = el('span', { class: 'exercise-detail' }, `${shortDate(parseDate(workout.date))} · ${countLabel(setsOf(workout).length, 'set')}`);
        return el('li', {}, workout.id ? el('a', { href: 'workout.html?summary=' + encodeURIComponent(workout.id) }, name, detail) : el('span', { class: 'exercise-row' }, name, detail));
      }));
      highlight?.(index);
    };
    showSessions(Number.isInteger(state.bucket) && buckets[state.bucket] ? state.bucket : null);
    // The bar holding today carries the metric's color; the rest stay neutral (as on Home).
    const today = startOfDay(new Date());
    const current = buckets.findIndex(bucket => today >= bucket.start && today < bucket.end);
    drawChart = () => {
      highlight = window.WorkoutChart.render(plot, {
        bars, current: current >= 0 ? current : null, selected: state.bucket, unit: metric.unit,
        ariaLabel: `${metric.label} by ${grouping}, ${periodLabel().toLowerCase()}.`,
        emptyText: 'No workouts logged in this time frame yet',
        onSelect: index => (window.pageMotion ? pageMotion.shift(box, () => showSessions(index), { items: ':scope > *, .stats-shown > *, .stats-sessions, .exercise-list > li', key: node => node.className || node.textContent }) : showSessions(index)),
      });
    };
    return el('figure', { class: 'stats-chart' },
      el('div', { class: 'chart-toolbar' }, el('h3', {}, metric.label),
        segmented('Graph data', Object.entries(METRICS).map(([key, m]) => [key, m.label]), state.metric, key => { state.metric = key; draw(); }, 'data-metric-pick')),
      el('div', { class: 'stats-graph' }, plot,
        el('div', { class: 'stats-sessions' }, sessionStatus, sessionList)));
  }

  // The chart sizes to its box: drawn again when the width changes (and the section is shown).
  let width = 0;
  if ('ResizeObserver' in window) new ResizeObserver(() => {
    const now = box.clientWidth;
    if (now && now !== width && state.workouts.length) { width = now; draw(); }
  }).observe(box);

  window.progressStats = Object.freeze({
    // workouts: the ones Show keeps (newest first or any order); all: every saved workout (for personal bests).
    render(workouts, all) {
      state.workouts = [...workouts].sort((a, b) => a.date.localeCompare(b.date));
      state.all = [...all].sort((a, b) => a.date.localeCompare(b.date));
      const section = box.closest('[data-stats-section]');
      if (section) section.hidden = !workouts.length;
      if (!workouts.length) { window.WorkoutChart?.release?.(box.querySelector('.stats-chart-plot')); box.replaceChildren(); return; }
      draw();
    },
  });
})();
