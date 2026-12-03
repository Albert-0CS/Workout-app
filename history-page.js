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
      fragment.append(el('section', { class: 'history-month', 'aria-labelledby': id },
        el('h3', { id, class: 'history-month-title' }, monthTitle.format(new Date(year, month - 1, 1)),
          el('span', {}, countLabel(group.workouts.length, 'workout'))),
        el('ul', { class: 'workout-rows' }, ...group.workouts.map(workout => workoutRow(workout, bestCounts.get(workout.id) ?? 0)))));
    }
    $('[data-workout-list]').replaceChildren(fragment);
  }

  function render() {
    let saved;
    try {
      saved = workoutStorage.readWorkouts();
    } catch {
      $('[data-history-lead]').textContent = 'Saved workouts could not be read from this browser.';
      $('[data-all-workouts]').hidden = true;
      return;
    }
    const workouts = [...saved].sort(newestFirst);
    const lead = $('[data-history-lead]');
    if (!workouts.length) {
      lead.replaceChildren('No workouts yet. Each workout you finish shows up here, newest first. ',
        el('a', { href: 'workout.html?quick=1' }, 'Start a workout'));
      $('[data-all-workouts]').hidden = true;
      $('[data-workout-list]').replaceChildren();
      return;
    }
    const first = workouts.at(-1).date;
    lead.textContent = `${countLabel(workouts.length, 'workout')} since ${parseDate(first).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}. Tap one to see its sets, change it or delete it.`;
    $('[data-all-workouts]').hidden = false;
    // Personal bests per workout, by the one definition in records.js. Without it (an older cached copy), none are shown.
    const bestCounts = new Map();
    try {
      for (const record of window.workoutRecords.personalBests(workouts)) {
        if (record.workoutId) bestCounts.set(record.workoutId, (bestCounts.get(record.workoutId) ?? 0) + 1);
      }
    } catch { /* the list still shows */ }
    renderList(workouts, bestCounts);
  }

  render();
  // History belongs with Home (it is reached from Home's Last workout card), so the tab bar marks Home, not the
  // Library tab app-navigation.js marks for a page it doesn't list. That script runs after this one, before this event.
  document.addEventListener('DOMContentLoaded', () => {
    for (const tab of document.querySelectorAll('.app-tab')) {
      if (tab.getAttribute('href') === 'index.html') tab.setAttribute('aria-current', 'location');
      else tab.removeAttribute('aria-current');
    }
  });
  // Back to this page after editing or deleting a workout: show what is saved now.
  window.addEventListener('pageshow', event => { if (event.persisted) render(); });
  window.addEventListener('storage', event => { if (workoutStorage.isWorkoutChange(event)) render(); });
})();
