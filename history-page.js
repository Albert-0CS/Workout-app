// The Progress page's Workout section (history.html, added 2026-12-03 as History, renamed 2026-12-08 for its tab; one of
// three sections since 2026-12-09): every saved workout, newest first, grouped by calendar month, with Show (all
// workouts or one program) leading the section. Show's choice also feeds the stats (progress-workout-stats.js) and the
// muscles trained (progress-muscles.js), which this file draws with the list.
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
  const W = window.weeklySets;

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

  // ---------- stats for one split (Phase 4, 2026-12-03) ----------
  // "Show": all workouts, or one program's. The chosen program's stats lead the section, and the stats, the muscles and
  // the list below count only its workouts. ?program=<id> opens on it (Home linked here; Home's "Stats for" is this now).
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

  // Returns the workouts the section shows.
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
      history.replaceState(history.state, '', url);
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
    const bests = [...bestsShown(workouts, shown).values()].reduce((total, n) => total + n, 0);
    const stat = (name, value, unit) => el('div', { class: 'scope-stat' }, el('dt', {}, name), el('dd', {}, value, unit ? el('small', {}, ' ' + unit) : null));
    // The six all-time totals sit behind a button, closed until opened (review 1, S8), built like Nutrition's Statistics.
    const toggle = el('button', { class: 'nw-stats-toggle scope-toggle', type: 'button', 'aria-expanded': String(totalsOpen), 'aria-controls': 'scope-totals', 'data-scope-toggle': '' },
      el('span', {}, 'Program totals'), el('span', { class: 'nw-chevron', 'aria-hidden': 'true' }, '›'));
    const body = el('div', { class: `nw-stats-body${totalsOpen ? ' is-open' : ''}`, id: 'scope-totals', 'data-scope-totals': '' },
      el('div', { class: 'nw-stats-inner' }, el('dl', { class: 'scope-grid' },
        stat('Workouts', number.format(sum.workouts)),
        stat('Weeks trained', number.format(sum.weeks)),
        stat('Working sets', number.format(sum.sets)),
        stat('Reps', number.format(sum.reps)),
        stat('Weight lifted', number.format(sum.volume), 'lb'),
        stat('Personal bests', number.format(bests)))));
    body.toggleAttribute('inert', !totalsOpen);
    toggle.addEventListener('click', () => {
      totalsOpen = !totalsOpen;
      toggle.setAttribute('aria-expanded', String(totalsOpen));
      body.classList.toggle('is-open', totalsOpen);
      body.toggleAttribute('inert', !totalsOpen);
    });
    stats.replaceChildren(
      el('p', { class: 'scope-line' }, `${label(chosen)} · ${countLabel(chosen.count, 'workout')} since ${longDate(chosen.first)}` + (chosen.skipped ? ` · ${chosen.skipped} skipped` : '')),
      toggle, body);
    return shown;
  }
  let totalsOpen = false;
  $('[data-history-scope]').addEventListener('change', event => {
    scope = event.target.value;
    window.progressMuscles?.reset(); // the chosen program's weeks
    const url = new URL(location.href);
    if (scope === 'all') url.searchParams.delete('program'); else url.searchParams.set('program', scope);
    history.replaceState(history.state, '', url);
    // Show stays; the sections under it close, open and glide to their new places (pageMotion, app-navigation.js).
    if (window.pageMotion) pageMotion.shift($('[data-view-panel="workout"]'), render, { items: ':scope > *, .scope-stats > *, .history-month' }); else render();
    $('[data-history-scope]').focus();
  });

  // A start link goes the way the tab bar's "+" does (review 1, S4): resume, the sheet with a program workout due, or an
  // empty workout. Without "+" (or JavaScript) the address opens the quick start, as before.
  const startByPlus = link => link.addEventListener('click', event => {
    const plus = document.querySelector('.app-start');
    if (!plus) return;
    event.preventDefault();
    plus.click();
  });
  const startLink = () => {
    const link = el('a', { class: 'button button-primary history-start', href: 'workout.html?quick=1', 'aria-label': 'Start a workout' }, 'Start a workout');
    startByPlus(link);
    return link;
  };
  const muscleStart = $('[data-week-start]');
  if (muscleStart) startByPlus(muscleStart);

  // Everything below the lead hides together when there is nothing to show.
  const hideAll = () => {
    $('[data-all-workouts]').hidden = true;
    $('[data-scope]').hidden = true;
    window.progressStats?.render([], []);
    window.progressMuscles?.render([]);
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
      hideAll();
      return;
    }
    const everything = [...saved].sort(newestFirst);
    const workouts = everything.length ? renderScope(everything) : everything;
    const lead = $('[data-history-lead]');
    if (!workouts.length) {
      // The first impression (P7): what will show here, and the way to start.
      lead.replaceChildren(el('span', { class: 'history-empty-line' }, 'No workouts yet. Finish your first one and your stats, the muscles you trained and every workout show up here.'), ' ', startLink());
      lead.classList.add('history-empty');
      hideAll();
      $('[data-workout-list]').replaceChildren();
      return;
    }
    lead.classList.remove('history-empty');
    const first = workouts.at(-1).date;
    lead.textContent = `${countLabel(workouts.length, 'workout')} since ${parseDate(first).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}.`;
    $('[data-all-workouts]').hidden = false;
    renderList(workouts, bestsShown(everything, workouts));
    window.progressStats?.render(workouts, everything);
    window.progressMuscles?.render(workouts);
  }

  render();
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
