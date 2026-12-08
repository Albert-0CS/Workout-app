// The Progress page (history.html, added 2026-12-03 as History, renamed 2026-12-08 for its tab): every saved workout, newest first, grouped by calendar month.
// Each row opens the workout's summary, where it can be edited or deleted (workout.html?summary=<id>).
// It only reads: saved workouts come through workoutStorage.readWorkouts and are never written here.
(() => {
  const { workoutStorage } = window;
  const $ = selector => document.querySelector(selector);
  const el = (tag, attrs = {}, ...children) => {
    const node = document.createElement(tag);
    for (const [key, value] of Object.entries(attrs)) {
      if (key === 'class') node.className = value;
      else node.setAttribute(key, value);
    }
    // Text goes in as text nodes (textContent), never as markup: names and notes are typed by you.
    node.append(...children.filter(child => child !== null && child !== undefined && child !== false));
    return node;
  };
  const countLabel = (count, label) => `${count} ${label}${count === 1 ? '' : 's'}`;
  const parseDate = iso => { const [y, m, d] = iso.split('-').map(Number); return new Date(y, m - 1, d); };
  const monthTitle = new Intl.DateTimeFormat('en-US', { month: 'long', year: 'numeric' });
  const weekdayLabel = new Intl.DateTimeFormat('en-US', { weekday: 'short' });
  const fullDate = new Intl.DateTimeFormat('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' });
  const time = workout => Date.parse(workout.finishedAt) || 0;
  // Newest first; two on one day by when they were finished.
  const newestFirst = (a, b) => b.date.localeCompare(a.date) || time(b) - time(a);
  const workingSets = workout => workout.exercises.reduce((sum, exercise) => sum + exercise.sets.filter(set => set.warmup !== true).length, 0);

  // ---------- one workout row ----------
  // bests: how many personal bests the workout set (records.js), shown as a quiet marker on its row.
  function workoutRow(workout, bests = 0) {
    const date = parseDate(workout.date);
    const name = typeof workout.name === 'string' && workout.name.trim() ? workout.name.trim() : 'Workout';
    const program = typeof workout.programName === 'string' && workout.programName.trim() && workout.programDayId ? workout.programName.trim() : '';
    const sets = workingSets(workout);
    const meta = [program, countLabel(workout.exercises.length, 'exercise'), countLabel(sets, 'set')].filter(Boolean).join(' · ');
    const note = typeof workout.note === 'string' ? workout.note.trim() : '';

    const day = el('span', { class: 'workout-row-date', 'aria-hidden': 'true' },
      el('span', {}, weekdayLabel.format(date)), el('strong', {}, String(date.getDate())));
    const body = el('span', { class: 'workout-row-body' },
      el('span', { class: 'workout-row-name' }, name),
      el('span', { class: 'workout-row-meta' }, meta),
      bests ? el('span', { class: 'workout-row-best' }, bests === 1 ? 'New best' : `${bests} new bests`) : null,
      note ? el('span', { class: 'workout-row-note' }, note) : null);
    const label = el('span', { class: 'sr-only' }, fullDate.format(date) + ': ');
    const children = [label, day, body];
    // A workout saved without an id (very old data) has no summary link; it is listed but does not open.
    if (typeof workout.id !== 'string' || !workout.id) return el('li', {}, el('div', { class: 'workout-row' }, ...children));
    const link = el('a', { class: 'workout-row', href: 'workout.html?summary=' + encodeURIComponent(workout.id) }, ...children,
      el('span', { class: 'workout-row-arrow', 'aria-hidden': 'true' }, '›'));
    link.dataset.workoutId = workout.id;
    return el('li', {}, link);
  }

  // ---------- the list, grouped by month ----------
  function renderList(workouts, bestCounts) {
    const groups = [];
    for (const workout of workouts) {
      const key = workout.date.slice(0, 7);
      if (groups.at(-1)?.key !== key) groups.push({ key, workouts: [] });
      groups.at(-1).workouts.push(workout);
    }
    const fragment = document.createDocumentFragment();
    for (const group of groups) {
      const [year, month] = group.key.split('-').map(Number);
      const id = `month-${group.key}`;
      const section = el('section', { class: 'history-month', 'aria-labelledby': id },
        el('h3', { id, class: 'history-month-title' }, monthTitle.format(new Date(year, month - 1, 1)),
          el('span', {}, countLabel(group.workouts.length, 'workout'))),
        el('ul', { class: 'workout-rows' }, ...group.workouts.map(workout => workoutRow(workout, bestCounts.get(workout.id) ?? 0))));
      // A month not drawn yet (content-visibility) holds about its own height: the heading and about 69 px a row. So
      // the page's height and the scroll position stay close to the truth before you get there.
      section.style.containIntrinsicSize = `auto ${44 + 69 * group.workouts.length}px`;
      fragment.append(section);
    }
    $('[data-workout-list]').replaceChildren(fragment);
  }

  // ---------- sets per muscle, one week at a time (weekly-sets.js) ----------
  const W = window.weeklySets;
  let catalog = null;
  // The library's tags say which muscles each exercise works. Without it, the week says it can't count them.
  function readCatalog() {
    if (catalog === null) {
      try { catalog = window.loadExerciseCatalog(); } catch { catalog = []; }
    }
    return catalog;
  }
  const isoDate = date => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;
  const shortLabel = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric' });
  const yearLabel = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  // start: the Monday shown. first: the week of your first workout. now: this week.
  const week = { start: null, first: null, now: null, workouts: [] };
  // Called after the week is drawn; the figure (piece 4) listens.
  const weekListeners = [];

  function renderWeek() {
    const result = W.weekSets(week.workouts, readCatalog(), week.start);
    // A week in another year than this one says its year.
    const dates = result.start.slice(0, 4) === week.now.slice(0, 4) && W.addDays(result.start, 6).slice(0, 4) === week.now.slice(0, 4) ? shortLabel : yearLabel;
    const when = result.start === week.now ? 'This week' : result.start === W.addDays(week.now, -7) ? 'Last week' : 'Week of ' + dates.format(parseDate(result.start));
    $('[data-week-range]').textContent = `${when} · ${dates.formatRange(parseDate(result.start), parseDate(W.addDays(result.start, 6)))}`;
    const which = result.start === week.now ? 'this week' : 'that week';
    $('[data-week-legend-when]').textContent = which;
    $('[data-week-muscles]').setAttribute('aria-label', `Working sets per muscle ${which}`);
    $('[data-week-stage]')?.setAttribute('aria-label', `Figure of the muscles you trained ${which}; the list names them`);
    const [previous, next] = [$('[data-week-step="-1"]'), $('[data-week-step="1"]')];
    previous.disabled = result.start <= week.first;
    next.disabled = result.start >= week.now;
    const parts = result.workouts ? [countLabel(result.workouts, 'workout'), countLabel(result.sets, 'working set')] : [`No workouts ${which}.`];
    if (result.unknown) parts.push(`${countLabel(result.unknown, 'set')} not counted: the exercise isn't in this copy of the library`);
    if (result.sets && !readCatalog().length) parts.push('The exercise library could not load, so the sets could not be counted by muscle.');
    $('[data-week-summary]').textContent = parts.join(' · ');
    $('[data-week-muscles]').replaceChildren(...result.muscles.map(muscle => {
      // Whole sets only: the sets as a main muscle, and the helper sets beside them, never added in (weekly-sets.js rowText).
      const { headline, detail } = W.rowText(muscle);
      const item = el('li', { 'data-muscle': muscle.key, 'data-role': muscle.role },
        el('span', { class: 'week-muscle-dot', 'aria-hidden': 'true' }),
        el('span', { class: 'week-muscle-name' }, muscle.label),
        el('span', { class: 'week-muscle-sets' }, headline),
        detail ? el('span', { class: 'week-muscle-detail' }, detail) : null);
      item.dataset.sets = String(muscle.sets);
      return item;
    }));
    for (const listener of weekListeners) listener(result);
  }

  // The week's muscles on the rotating figure: amber where a muscle was a main muscle this week, cyan where only a
  // helper (weekly-sets.js figureMuscles). It is built once and repainted for each week; the view stays where you turned it.
  const stage = $('[data-week-stage]');
  const turntable = window.anatomyTurntable;
  if (stage && turntable && W) {
    weekListeners.push(result => {
      const muscles = W.figureMuscles(result.muscles);
      // The first week drawn picks the opening view (front or back), as a profile does.
      if (!stage.querySelector('[data-rotation-frame]')) turntable.build(stage, muscles);
      else turntable.paint(stage, muscles);
    });
  } else stage?.closest('.week-figure')?.remove();

  function stepWeek(step) {
    const start = W.addDays(week.start, step * 7);
    if (start < week.first || start > week.now) return;
    week.start = start;
    renderWeek();
    // A button that just became unusable hands focus to the other one, so the keyboard isn't lost.
    const used = $(`[data-week-step="${step}"]`);
    if (used.disabled) $(`[data-week-step="${-step}"]`).focus();
  }
  for (const button of document.querySelectorAll('[data-week-step]')) {
    button.addEventListener('click', () => stepWeek(Number(button.dataset.weekStep)));
  }

  function showWeek(workouts) {
    week.workouts = workouts;
    week.now = W.weekStart(isoDate(new Date()));
    week.first = W.weekStart(workouts.at(-1).date);
    if (week.first > week.now) week.first = week.now; // only workouts dated after today: start on this week
    // Keep the week you picked when the page draws again; otherwise open on this week.
    if (!week.start || week.start < week.first || week.start > week.now) week.start = week.now;
    $('[data-week]').hidden = false;
    renderWeek();
  }

  // ---------- stats for one split (Phase 4, 2026-12-03) ----------
  // "Show": all workouts, or one program's. The chosen program's stats lead the page, and the week and the list below
  // count only its workouts. ?program=<id> opens on it (Home's Recent stats link here).
  let scope = new URLSearchParams(location.search).get('program') || 'all';
  const longDate = iso => parseDate(iso).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  const number = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });

  // Typo answers: a workout you said "No, a typo" about is left out of personal bests until fixed (records.js).
  function readSetAside() {
    try { return workoutStorage.readAnswers().setAside; } catch { return []; }
  }
  // Personal bests are worked out once from every workout (so they agree with the summary and the logger), then
  // only those in the workouts shown are kept. Map workoutId -> count. Without records.js, none.
  function bestsShown(all, shown) {
    const counts = new Map();
    const ids = new Set(shown.map(workout => workout.id));
    try {
      for (const record of window.workoutRecords.personalBests(all, { setAside: readSetAside() })) {
        if (record.workoutId && ids.has(record.workoutId)) counts.set(record.workoutId, (counts.get(record.workoutId) ?? 0) + 1);
      }
    } catch { /* the list still shows */ }
    return counts;
  }

  // Returns the workouts the page shows.
  function renderScope(workouts) {
    let current = null;
    try { current = workoutStorage.readProgram(); } catch { /* names fall back */ }
    // Oldest first, so programs are listed and named as on Home.
    const programs = W ? W.programsIn([...workouts].reverse(), current) : [];
    const box = $('[data-scope]');
    box.hidden = !programs.length;
    const chosen = programs.find(entry => entry.id === scope) ?? null;
    if (!chosen && scope !== 'all') {
      // A link to a program this browser has no workouts of shows them all, and the address says so too.
      scope = 'all';
      const url = new URL(location.href);
      url.searchParams.delete('program');
      history.replaceState(null, '', url);
    }
    const label = entry => W.programLabel(entry, programs, longDate);
    $('[data-history-scope]').replaceChildren(el('option', { value: 'all' }, 'All workouts'),
      ...programs.map(entry => el('option', { value: entry.id }, label(entry))));
    $('[data-history-scope]').value = scope;
    const stats = $('[data-scope-stats]');
    stats.hidden = !chosen;
    if (!chosen) { stats.replaceChildren(); return workouts; }
    const shown = workouts.filter(workout => workout.programId === chosen.id && workout.programDayId);
    const sum = W.totals(shown);
    const bests = [...bestsShown(workouts, shown).values()].reduce((sum, n) => sum + n, 0);
    const stat = (name, value, unit) => el('div', { class: 'scope-stat' }, el('dt', {}, name), el('dd', {}, value, unit ? el('small', {}, ' ' + unit) : null));
    stats.replaceChildren(
      el('p', { class: 'scope-line' }, `${label(chosen)} · ${countLabel(chosen.count, 'workout')} since ${longDate(chosen.first)}` + (chosen.skipped ? ` · ${chosen.skipped} skipped` : '')),
      el('dl', { class: 'scope-grid' },
        stat('Workouts', number.format(sum.workouts)),
        stat('Weeks trained', number.format(sum.weeks)),
        stat('Working sets', number.format(sum.sets)),
        stat('Reps', number.format(sum.reps)),
        stat('Weight lifted', number.format(sum.volume), 'lb'),
        stat('Personal bests', number.format(bests))));
    return shown;
  }
  $('[data-history-scope]').addEventListener('change', event => {
    scope = event.target.value;
    week.start = null; // the chosen program's weeks
    const url = new URL(location.href);
    if (scope === 'all') url.searchParams.delete('program'); else url.searchParams.set('program', scope);
    history.replaceState(null, '', url);
    render();
    $('[data-history-scope]').focus();
  });

  // The empty page's start link goes the way the tab bar's "+" does (review 1, S4): resume, the sheet with a program
  // workout due, or an empty workout. Without "+" (or JavaScript) the address opens the quick start, as before.
  const startLink = () => {
    const link = el('a', { class: 'history-link', href: 'workout.html?quick=1', 'aria-label': 'Start a workout' }, 'Start a workout →');
    link.addEventListener('click', event => {
      const plus = document.querySelector('.app-start');
      if (!plus) return;
      event.preventDefault();
      plus.click();
    });
    return link;
  };
  // What was read last time, to redraw only when it changed.
  let snapshot = null;
  function render() {
    let saved;
    try {
      saved = workoutStorage.readWorkouts();
      snapshot = JSON.stringify(saved);
    } catch {
      $('[data-history-lead]').textContent = 'Saved workouts could not be read from this browser.';
      $('[data-all-workouts]').hidden = true;
      $('[data-week]').hidden = true;
      $('[data-scope]').hidden = true;
      return;
    }
    const everything = [...saved].sort(newestFirst);
    const workouts = everything.length ? renderScope(everything) : everything;
    const lead = $('[data-history-lead]');
    if (!workouts.length) {
      lead.replaceChildren('No workouts yet. Each workout you finish shows up here, newest first. ',
        startLink());
      $('[data-all-workouts]').hidden = true;
      $('[data-week]').hidden = true;
      $('[data-scope]').hidden = true;
      $('[data-workout-list]').replaceChildren();
      return;
    }
    const first = workouts.at(-1).date;
    lead.textContent = `${countLabel(workouts.length, 'workout')} since ${parseDate(first).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}. Tap one to see its sets, change it or delete it.`;
    $('[data-all-workouts]').hidden = false;
    renderList(workouts, bestsShown(everything, workouts));
    // Without weekly-sets.js (an older cached copy) the section stays hidden.
    if (W) showWeek(workouts);
  }

  render();
  // anatomy-rotation.js, which runs next, turns a stage that has its views; with no workouts yet, it gets a bare figure.
  if (stage && turntable && !stage.querySelector('[data-rotation-frame]')) turntable.build(stage, []);
  // Since 2026-12-08 History is the Progress tab, so app-navigation.js marks it itself.
  // Back to this page, or a change in another tab: redraw only if what is saved changed, and keep the first row you
  // could see where it was, so the list doesn't move under you.
  function refresh() {
    let now = null;
    try { now = JSON.stringify(workoutStorage.readWorkouts()); } catch { /* render says so */ }
    if (now !== null && now === snapshot) return;
    const anchor = [...document.querySelectorAll('.workout-row[data-workout-id]')].find(row => row.getBoundingClientRect().bottom > 0);
    const id = anchor?.dataset.workoutId;
    const top = anchor?.getBoundingClientRect().top;
    render();
    const again = id && [...document.querySelectorAll('.workout-row[data-workout-id]')].find(row => row.dataset.workoutId === id);
    if (again) window.scrollBy(0, again.getBoundingClientRect().top - top);
  }
  window.addEventListener('pageshow', event => { if (event.persisted) refresh(); });
  window.addEventListener('storage', event => { if (workoutStorage.isWorkoutChange(event)) refresh(); });
})();

// ---------- Workouts | Nutrition (2026-12-04) ----------
// The Nutrition view: calories with the weight trend, protein, carbs and fat, and the statistics, from the food log.
// The maths is nutrition-history.js (pure, tested); this draws it. It only reads: the food log through
// nutritionStorage.readHistoryLog (read-only, closed after the read), weigh-ins and the unit through workoutStorage.
(() => {
  const H = window.nutritionHistory;
  const D = window.nutritionData;
  const WS = window.workoutStorage;
  const Chart = window.WorkoutChart;
  const $ = selector => document.querySelector(selector);
  const el = (tag, attrs = {}, ...children) => {
    const node = document.createElement(tag);
    for (const [key, value] of Object.entries(attrs)) {
      if (key === 'class') node.className = value;
      else node.setAttribute(key, value);
    }
    node.append(...children.filter(child => child !== null && child !== undefined && child !== false));
    return node;
  };
  const switches = [...document.querySelectorAll('[data-history-view]')];
  const panels = { workouts: $('[data-view-panel="workouts"]'), nutrition: $('[data-view-panel="nutrition"]') };
  if (!panels.workouts || !panels.nutrition) return;
  const lead = $('[data-nh-lead]');
  const cards = ['[data-nh-calories]', '[data-nh-macros]', '[data-nh-stats]'].map(selector => $(selector));
  const ready = Boolean(H && D && Chart && window.nutritionStorage?.readHistoryLog);
  const state = { view: 'workouts', calories: H?.settings.caloriesFrame, macros: H?.settings.macrosFrame, macro: 'protein', log: null, error: null, read: 0 };
  const macroNames = { protein: 'Protein', carbs: 'Carbs', fat: 'Fat' };
  const plural = (count, word) => `${D.fmtInt(count)} ${word}${count === 1 ? '' : 's'}`;
  const unitNow = () => { try { return WS.readUnit(); } catch { return 'lb'; } };
  const weighIns = () => { try { return WS.readBodyweight(); } catch { return []; } };
  const frameName = key => H.frames.find(frame => frame.key === key).name;

  // ---------- the switch ----------
  function showView(view) {
    state.view = view;
    for (const button of switches) button.setAttribute('aria-pressed', String(button.dataset.historyView === view));
    panels.workouts.hidden = view !== 'workouts';
    panels.nutrition.hidden = view !== 'nutrition';
    // The address keeps the view (replaceState: a switch is not a page, so Back still leaves History).
    const url = new URL(location.href);
    if (view === 'nutrition') url.searchParams.set('view', 'nutrition'); else url.searchParams.delete('view');
    if (url.href !== location.href) history.replaceState(history.state, '', url);
    if (view === 'nutrition') read();
  }
  for (const button of switches) button.addEventListener('click', () => { if (state.view !== button.dataset.historyView) showView(button.dataset.historyView); });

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
  // The status line is written only when its words change, so a re-read that finds the same log is not spoken again.
  function setLead(text, ...extra) {
    const key = text + extra.map(node => node.textContent).join('');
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
    for (const card of cards) card.hidden = true;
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
      setLead(future ? `No food logged up to today. ${plural(future, 'day')} logged after today ${future === 1 ? 'is' : 'are'} not shown yet. ` : 'No food logged yet. Each day you log food shows up here, with your averages and graphs. ',
        el('a', { class: 'history-link', href: 'nutrition.html', 'aria-label': 'Log food' }, 'Log food →'));
      for (const card of cards) card.hidden = true;
      model = null;
      return;
    }
    const weights = weighIns();
    // first: your first logged food day (days logged count from it); allFrom: where All time starts, the earliest of
    // food, water and weigh-ins.
    model = { today, days, first: days[0].day, allFrom: H.earliestDay({ days, water: state.log.water, weighIns: weights, today }), picker, unit: unitNow(), weighIns: weights };
    const notes = [];
    const bad = state.log.skipped.entries;
    if (bad) notes.push(bad === 1 ? '1 saved entry could not be read and is left out.' : `${D.fmtInt(bad)} saved entries could not be read and are left out.`);
    if (state.log.skipped.water) notes.push(`${plural(state.log.skipped.water, 'water record')} could not be read.`);
    if (picker.bad) notes.push(`${plural(picker.bad, 'saved target')} could not be read, so ${picker.bad === 1 ? 'its days have' : 'their days have'} no target here.`);
    if (future) notes.push(`${plural(future, 'day')} logged after today ${future === 1 ? 'is' : 'are'} not shown yet.`);
    setLead([`${plural(days.length, 'day')} logged since ${H.longDay(model.first)}.`, ...notes].join(' '));
    for (const card of cards) card.hidden = false;
    $('[data-nh-how]').textContent = `Averages count only the days you logged food. A day with nothing logged is left out, never counted as 0 kcal. "Against your target" uses only the days that had a target that day, and "within target" means within ${Math.round(H.settings.withinShare * 100)} % of that day's calorie target.`;
    drawCalories();
    drawMacros();
  }

  // A time frame switch: buttons with aria-pressed, updated in place so focus stays on the one you pressed.
  function frameSwitch(which, onPick) {
    const group = $(`[data-nh-frames="${which}"]`);
    if (!group.childElementCount) {
      group.append(...H.frames.map(frame => {
        const button = el('button', { class: 'button', type: 'button', 'data-frame': frame.key }, frame.name);
        button.addEventListener('click', () => { state[which] = frame.key; onPick(); });
        return button;
      }));
    }
    for (const button of group.children) button.setAttribute('aria-pressed', String(button.dataset.frame === state[which]));
  }

  const barLabel = span => (span.unit === 'day' ? 'each day' : span.unit === 'week' ? 'average a day, week by week' : 'average a day, month by month');
  const periodWord = span => (span.unit === 'day' ? 'Day' : span.unit === 'week' ? 'Week' : 'Month');
  const kcalText = n => `${D.fmtInt(n)} kcal`;
  const gramText = (n, exact) => `${exact ? D.fmtGrams(n) : D.fmtInt(n)} g`;
  const weightText = kg => D.weightText(kg, model.unit);
  const table = (node, caption, head, rows) => node.replaceChildren(
    el('caption', { class: 'sr-only' }, caption),
    el('thead', {}, el('tr', {}, ...head.map(text => el('th', { scope: 'col' }, text)))),
    el('tbody', {}, ...rows.map(row => el('tr', {}, el('th', { scope: 'row' }, row[0]), ...row.slice(1).map(text => el('td', {}, text))))));

  // A bar graph from nutritionHistory.chartBars, with its faded bars (fewer than half their days logged) set after
  // drawing, so chart.js stays as every other graph uses it.
  function barChart(box, bars, options) {
    const faded = bars.some(bar => bar.faded);
    Chart.render(box, { ...options, bars, ariaLabel: `${options.ariaLabel}${faded ? ' Faded bars have fewer than half their days logged.' : ''} The numbers are in the table below.` });
    box.querySelectorAll('.wo-chart-bar').forEach((rect, i) => { if (bars[i]?.faded) { rect.style.opacity = '.35'; rect.dataset.faded = ''; } });
  }
  function fadedNote(which, bars) {
    const note = $(`[data-nh-faded="${which}"]`);
    note.hidden = !bars.some(bar => bar.faded);
  }

  function drawCalories() {
    frameSwitch('calories', () => { drawCalories(); });
    const span = H.frameWindow(state.calories, model.today, model.allFrom);
    const buckets = H.bucketValues(model.days, span);
    const daily = span.unit === 'day';
    const weight = H.weightAlong(model.weighIns, span);
    const shown = H.inWindow(model.days, span);
    const average = H.averageOf(shown);
    $('[data-nh-headline="calories"]').textContent = average
      ? `${kcalText(average.kcal)} a day on average, over ${plural(average.days, 'logged day')} (${frameName(state.calories).toLowerCase()}).`
      : `No food logged in this time frame (${frameName(state.calories).toLowerCase()}).`;
    const box = $('[data-nh-chart="calories"]');
    const bars = H.chartBars(buckets, 'kcal', daily);
    box.nhDraw = () => barChart(box, bars, {
      unit: 'kcal', format: n => n.toLocaleString('en-US', { notation: 'compact', maximumFractionDigits: 1 }),
      ariaLabel: `Calories, ${frameName(state.calories).toLowerCase()}, ${barLabel(span)}. Days with nothing logged are left out of the averages.`,
      emptyText: H.emptyText(buckets, 'kcal'),
    });
    fadedNote('calories', bars);
    table($('[data-nh-table="calories"]'), `Calories, ${barLabel(span)}`, [periodWord(span), 'Days logged', daily ? 'Calories' : 'Average a day', 'Weight trend'],
      buckets.map((bucket, i) => [bucket.long, daily ? (bucket.logged ? 'Yes' : 'No') : `${bucket.logged} of ${bucket.days}`,
        bucket.values ? kcalText(bucket.values.kcal) : 'Nothing logged', weight.perBucket[i] === null ? '–' : weightText(weight.perBucket[i])]));
    drawWeight(span, weight);
    drawStats(span);
    drawCharts();
  }

  // The weight trend over the same dates as the calories graph (renderLine, as on the Nutrition tab's Progress view).
  function drawWeight(span, weight) {
    const box = $('[data-nh-chart="weight"]');
    const note = $('[data-nh-weight-note]');
    const values = $('[data-nh-weight-values]');
    const P = D.progressSettings;
    const unit = model.unit;
    const inUnit = kg => D.round1(D.weightIn(kg, unit));
    if (!weight.total) {
      note.textContent = 'Log your weight on Home or under Body on the Nutrition tab to see your trend here.';   // the Nutrition view called Body from the merge (2026-12-08)
      box.hidden = true; values.hidden = true; box.nhDraw = null; box.replaceChildren();
      return;
    }
    box.hidden = false; values.hidden = false;
    const parts = [];
    if (weight.count && weight.changeKg !== null && weight.showTrend) {
      const c = H.weightChange(weight.startKg, weight.endKg, unit);
      parts.push(c.change === 0 ? `Your trend held at ${weightText(weight.endKg)}.` : `Your trend went ${c.change < 0 ? 'down' : 'up'} ${D.fmtGrams(Math.abs(c.change))} ${unit}, from ${weightText(weight.startKg)} to ${weightText(weight.endKg)}.`);
    } else if (!weight.count) parts.push('No weigh-ins in this time frame.');
    if (!weight.showTrend) parts.push(`The trend line starts at ${P.lineFrom} weigh-ins. You have ${weight.total}.`);
    note.textContent = parts.join(' ');
    box.nhDraw = () => Chart.renderLine(box, {
      points: weight.points.map(point => ({ day: point.day, value: inUnit(point.value), long: D.dayDate(point.day, model.today),
        details: [{ label: 'Weigh-in', value: `${D.fmtGrams(point.weight)} ${point.unit}` }, ...(weight.showTrend ? [{ label: 'Trend', value: weightText(point.trend) }] : [])] })),
      trend: weight.showTrend ? weight.points.map(point => ({ day: point.day, value: inUnit(point.trend) })) : null,
      unit, from: span.from, to: span.to, height: 180, breakDays: P.chartBreakDays,
      ...(weight.count ? {} : { min: inUnit(weight.endKg) - 1, max: inUnit(weight.endKg) + 1 }),
      format: n => n.toLocaleString('en-US', { maximumFractionDigits: 1 }),
      ariaLabel: `Weight, ${frameName(state.calories).toLowerCase()}${state.calories === 'all' ? ' (since your first logged day)' : ''}: ${plural(weight.count, 'weigh-in')}${weight.showTrend && weight.endKg !== null ? `, trend ${weightText(weight.endKg)}` : ''}. The numbers are in the table below.`,
      emptyText: 'No weigh-ins in this time frame',
    });
    table($('[data-nh-table="weight"]'), 'Weigh-ins in this time frame', ['Day', 'Weigh-in', 'Trend'],
      weight.points.length ? weight.points.map(point => [D.dayDate(point.day, model.today), `${D.fmtGrams(point.weight)} ${point.unit}`, weight.showTrend ? weightText(point.trend) : '–'])
        : [['No weigh-ins in this time frame', '–', '–']]);
  }

  function drawMacros() {
    frameSwitch('macros', () => { drawMacros(); });
    const pick = $('[data-nh-macro-pick]');
    if (!pick.childElementCount) {
      pick.append(...Object.entries(macroNames).map(([key, name]) => {
        const button = el('button', { class: 'button', type: 'button', 'data-macro': key }, name);
        button.addEventListener('click', () => { state.macro = key; drawMacros(); });
        return button;
      }));
    }
    for (const button of pick.children) button.setAttribute('aria-pressed', String(button.dataset.macro === state.macro));
    const span = H.frameWindow(state.macros, model.today, model.allFrom);
    const buckets = H.bucketValues(model.days, span);
    const daily = span.unit === 'day';
    const average = H.averageOf(H.inWindow(model.days, span));
    const name = macroNames[state.macro];
    // Carbs on a Keto or Lower carb day are net carbs, as that day was counted (D137): said whenever the frame has one.
    const net = state.macro === 'carbs' ? H.netCarbsNote(model.days, span) : null;
    $('[data-nh-headline="macros"]').textContent = average
      ? `${name} ${gramText(average[state.macro])} a day on average, over ${plural(average.days, 'logged day')} (${frameName(state.macros).toLowerCase()}).${net ? ' ' + net : ''}`
      : `No food logged in this time frame (${frameName(state.macros).toLowerCase()}).`;
    const box = $('[data-nh-chart="macros"]');
    box.style.setProperty('--metric-color', `var(--${state.macro})`);
    const bars = H.chartBars(buckets, state.macro, daily);
    box.nhDraw = () => barChart(box, bars, {
      unit: 'g', format: n => n.toLocaleString('en-US', { maximumFractionDigits: 1 }),
      ariaLabel: `${name}, ${frameName(state.macros).toLowerCase()}, ${barLabel(span)}, in grams. Days with nothing logged are left out of the averages.`,
      emptyText: H.emptyText(buckets, 'g'),
    });
    fadedNote('macros', bars);
    // The unit is in the headers, so the cells are short numbers and the headers never break inside a word.
    table($('[data-nh-table="macros"]'), `Protein, carbs and fat in grams, ${barLabel(span)}`, [periodWord(span), 'Days logged', 'Protein (g)', 'Carbs (g)', 'Fat (g)'],
      buckets.map(bucket => [bucket.long, daily ? (bucket.logged ? 'Yes' : 'No') : `${bucket.logged} of ${bucket.days}`,
        ...['protein', 'carbs', 'fat'].map(key => (bucket.values ? (daily ? D.fmtGrams(bucket.values[key]) : D.fmtInt(bucket.values[key])) : '–'))]));
    drawCharts();
  }

  // The statistics follow the Calories time frame.
  function drawStats(span) {
    const s = H.statistics({ days: model.days, window: span, firstDay: model.first, today: model.today, water: state.log.water, weighIns: model.weighIns, unit: model.unit });
    $('[data-nh-stats-when]').textContent = `${H.longDay(span.from)} to ${H.longDay(span.to)}: the Calories time frame (${frameName(state.calories).toLowerCase()}).`;
    const rows = [];
    const row = (key, name, value, detail = null) => rows.push(el('div', { class: 'nh-stat', 'data-stat': key }, el('dt', {}, name), el('dd', {}, value, detail ? el('small', {}, detail) : null)));
    if (s.average) {
      const net = H.netCarbsNote(model.days, span);
      row('average', 'Average a day', kcalText(s.average.kcal), `Protein ${gramText(s.average.protein)} · Carbs ${gramText(s.average.carbs)} · Fat ${gramText(s.average.fat)}${net ? '. ' + net : ''}`);
    } else row('average', 'Average a day', 'Nothing logged', 'No food logged in this time frame.');
    row('logged', 'Days logged', `${D.fmtInt(s.logged.logged)} of ${D.fmtInt(s.logged.of)}`, 'Counted from your first logged day.');
    row('streak', 'Logging streak', plural(s.streak.days, 'day'), s.streak.days ? `Up to ${s.streak.last === model.today ? 'today' : 'yesterday'}.` : 'Log food today to start one.');
    if (s.against.kcal) {
      const a = s.against.kcal;
      const macrosLine = ['protein', 'carbs', 'fat'].filter(key => s.against[key]).map(key => {
        const m = s.against[key];
        const said = H.diffText(m.diff, 'g', m.limit);
        return `${macroNames[key]} ${m.diff === 0 ? said.toLowerCase() : said}`;
      }).join(' · ');
      const changed = ['kcal', 'protein', 'carbs', 'fat'].some(key => s.against[key]?.changed) ? ' Your target changed in this time frame.' : '';
      row('against', 'Against your target', H.diffText(a.diff, 'kcal'), `${kcalText(a.eaten)} eaten against ${kcalText(a.target)} on average, on ${plural(a.days, 'day')} with a target.${changed}${macrosLine ? ' ' + macrosLine + '.' : ''}`);
      row('within', 'Days within target', `${D.fmtInt(s.within.within)} of ${D.fmtInt(s.within.of)}`, `Within ${Math.round(H.settings.withinShare * 100)} % of that day's calorie target.`);
    } else {
      row('against', 'Against your target', 'No target', s.average ? (model.picker.any ? 'None of these days had a target.' : 'Set your targets on the Nutrition tab to compare.') : 'No food logged in this time frame.');
    }
    if (s.extremes) {
      row('highest', 'Highest day', kcalText(s.extremes.highest.kcal), D.dayDate(s.extremes.highest.day, model.today));
      row('lowest', 'Lowest day', kcalText(s.extremes.lowest.kcal), D.dayDate(s.extremes.lowest.day, model.today));
    }
    row('water', 'Water', s.water.days ? s.water.text : 'None logged', s.water.days ? `Average over the ${plural(s.water.days, 'day')} with water logged.` : 'No water logged in this time frame.');
    const w = s.weight;
    if (w.total && w.count && w.changeKg !== null && w.showTrend) {
      row('weight', 'Weight trend', H.weightChange(w.startKg, w.endKg, model.unit).text, `${weightText(w.startKg)} to ${weightText(w.endKg)}.`);
    } else row('weight', 'Weight trend', '–', w.total ? (w.count ? `The trend starts at ${D.progressSettings.lineFrom} weigh-ins.` : 'No weigh-ins in this time frame.') : 'No weigh-ins yet.');
    $('[data-nh-stats-list]').replaceChildren(...rows);
  }

  // Charts size to their box, so they are drawn once shown and again when the width changes.
  function drawCharts() {
    if (state.view !== 'nutrition') return;
    for (const box of document.querySelectorAll('[data-nh-chart]')) if (box.nhDraw && !box.hidden && box.offsetParent !== null) box.nhDraw();
  }
  let width = 0;
  new ResizeObserver(() => {
    const now = panels.nutrition.clientWidth;
    if (now && now !== width) { width = now; drawCharts(); }
  }).observe(panels.nutrition);

  // Back to the page, or into view again: read again, so food logged meanwhile shows (keeping the time frames).
  const again = () => { if (state.view === 'nutrition' && document.visibilityState === 'visible') read(); };
  window.addEventListener('pageshow', event => { if (event.persisted) again(); });
  document.addEventListener('visibilitychange', again);
  window.addEventListener('storage', event => { if (event.key === null || /bodyweight|weight-unit/.test(event.key ?? '')) again(); });

  showView(new URLSearchParams(location.search).get('view') === 'nutrition' ? 'nutrition' : 'workouts');
})();
