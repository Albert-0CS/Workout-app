// The History page (history.html, added 2026-12-03): every saved workout, newest first, grouped by calendar month.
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
      const detail = [muscle.primarySets ? `${countLabel(muscle.primarySets, 'set')} as a main muscle` : '', muscle.secondarySets ? `${countLabel(muscle.secondarySets, 'set')} as a helper` : '']
        .filter(Boolean).join(' · ');
      const item = el('li', { 'data-muscle': muscle.key, 'data-role': muscle.role },
        el('span', { class: 'week-muscle-dot', 'aria-hidden': 'true' }),
        el('span', { class: 'week-muscle-name' }, muscle.label),
        el('span', { class: 'week-muscle-sets' }, W.setsLabel(muscle.sets)),
        el('span', { class: 'week-muscle-detail' }, detail));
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
        el('a', { class: 'history-link', href: 'workout.html?quick=1' }, 'Start a workout →'));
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
  // History belongs with Home (it is reached from Home's Last workout card), so the tab bar marks Home, not the
  // Library tab app-navigation.js marks for a page it doesn't list. That script runs after this one, before this event.
  document.addEventListener('DOMContentLoaded', () => {
    for (const tab of document.querySelectorAll('.app-tab')) {
      if (tab.getAttribute('href') === 'index.html') tab.setAttribute('aria-current', 'location');
      else tab.removeAttribute('aria-current');
    }
  });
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
