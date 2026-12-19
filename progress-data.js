// The Progress tab (history.html, three sections since 2026-12-09: Body | Workout | Nutrition): the pure parts, with no
// storage or page access, so they run under Node for tools/test-progress-page.cjs.
// - which section opens (the address, else the last one used, else Workout),
// - the muscle figure's time frames (this week, the last 4 weeks, this month) and their steps back,
// - the sets per muscle for any span of days (whole working sets as a main muscle, as weekly-sets.js counts a week),
// - the condensed sets box (the top 3 muscles and one line),
// - the Nutrition section's Monday-to-Sunday weeks (a day with nothing logged is never 0 kcal).
// Dates are 'YYYY-MM-DD' worked out as UTC day numbers, so a clock change never moves a day.
((root) => {
  'use strict';

  const dayNumber = iso => { const [y, m, d] = iso.split('-').map(Number); return Date.UTC(y, m - 1, d) / 864e5; };
  const isoOf = number => new Date(number * 864e5).toISOString().slice(0, 10);
  const addDays = (iso, days) => isoOf(dayNumber(iso) + days);
  // The Monday on or before a date.
  const weekStart = iso => isoOf(dayNumber(iso) - (new Date(dayNumber(iso) * 864e5).getUTCDay() + 6) % 7);
  const monthIndex = iso => Number(iso.slice(0, 4)) * 12 + Number(iso.slice(5, 7)) - 1;
  const monthFrom = index => `${Math.floor(index / 12)}-${String(index - Math.floor(index / 12) * 12 + 1).padStart(2, '0')}-01`;
  const monthEnd = iso => addDays(monthFrom(monthIndex(iso) + 1), -1);
  const plural = (count, word) => `${count.toLocaleString('en-US')} ${word}${count === 1 ? '' : 's'}`;

  // ---------- sections ----------
  // In the order the switch shows them; a switch animates the way this order goes.
  const sections = ['body', 'workout', 'nutrition'];
  // param: ?view= in the address. saved: the section used last on this device. The old address ?view=workouts (and the
  // Nutrition tab's old Body link, which arrives as ?view=body) keep working.
  // forWorkouts: the address names a program (?program=) or the program stats (#history-scope), links that mean the
  // workouts: with no view they open Workout, never the section used last (review 2, S2).
  function pickSection(param, saved, forWorkouts = false) {
    if (param === 'workouts') return 'workout';
    if (sections.includes(param)) return param;
    if (forWorkouts) return 'workout';
    if (sections.includes(saved)) return saved;
    return 'workout';
  }

  // ---------- the muscle figure's time frames ----------
  // This week opens (P11, a smart default). offset 0 is the frame holding today, -1 the one before it.
  const figurePeriods = [
    { key: 'week', name: 'Week' },
    { key: 'weeks4', name: '4 weeks' },
    { key: 'month', name: 'Month' },
  ];
  // Gives { key, offset, from, to } with to the frame's last day (inclusive).
  function figureWindow(key, today, offset = 0) {
    if (key === 'week') { const from = addDays(weekStart(today), 7 * offset); return { key, offset, from, to: addDays(from, 6) }; }
    // Four Monday-to-Sunday weeks ending with this one; a step moves all four.
    if (key === 'weeks4') { const to = addDays(weekStart(today), 6 + 28 * offset); return { key, offset, from: addDays(to, -27), to }; }
    if (key === 'month') { const from = monthFrom(monthIndex(today) + offset); return { key, offset, from, to: monthEnd(from) }; }
    throw new Error('unknown time frame: ' + key);
  }
  // The furthest step back: the frame that holds your first workout (0 when it is in this frame, or there is none).
  function firstOffset(key, today, first) {
    if (typeof first !== 'string' || first >= figureWindow(key, today, 0).from) return 0;
    if (key === 'week') return -Math.round((dayNumber(weekStart(today)) - dayNumber(weekStart(first))) / 7);
    if (key === 'weeks4') return -Math.floor((dayNumber(figureWindow(key, today, 0).to) - dayNumber(first)) / 28);
    return monthIndex(first) - monthIndex(today);
  }
  // ?week=<a Monday or any day of the week>: how many weeks back that is (0 or less), for the muscles and Nutrition. Home's
  // Last week card links here (2026-12-19). Anything that is not a date up to today is this week.
  function weekOffset(param, today) {
    if (typeof param !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(param) || Number.isNaN(dayNumber(param)) || param > today || isoOf(dayNumber(param)) !== param) return 0;
    return -Math.round((dayNumber(weekStart(today)) - dayNumber(weekStart(param))) / 7) || 0;
  }
  const utc = iso => new Date(dayNumber(iso) * 864e5);
  const dateText = (iso, options) => utc(iso).toLocaleDateString('en-US', { ...options, timeZone: 'UTC' });
  // The frame in words: "This week · Dec 7 – 13", "Last week · ...", "Week of Dec 22, 2025 · Dec 22 – 28, 2025",
  // "Last 4 weeks · Nov 16 – Dec 13", "4 weeks · ...", "This month · December 2026", "November 2026".
  function windowLabel(window, today) {
    const sameYear = window.from.slice(0, 4) === today.slice(0, 4) && window.to.slice(0, 4) === today.slice(0, 4);
    const options = { month: 'short', day: 'numeric', ...(sameYear ? {} : { year: 'numeric' }), timeZone: 'UTC' };
    const format = new Intl.DateTimeFormat('en-US', options);
    // formatRange needs Safari 14.1; an older one gets the two dates written out.
    const range = typeof format.formatRange === 'function' ? format.formatRange(utc(window.from), utc(window.to)) : `${format.format(utc(window.from))} – ${format.format(utc(window.to))}`;
    if (window.key === 'month') {
      const name = dateText(window.from, { month: 'long', year: 'numeric' });
      return window.offset === 0 ? `This month · ${name}` : name;
    }
    if (window.key === 'weeks4') return `${window.offset === 0 ? 'Last 4 weeks' : '4 weeks'} · ${range}`;
    const when = window.offset === 0 ? 'This week' : window.offset === -1 ? 'Last week' : `Week of ${dateText(window.from, options)}`;
    return `${when} · ${range}`;
  }
  // The same frame in a few words for a sentence: "this week", "that week", "the last 4 weeks", "those 4 weeks",
  // "this month", "that month".
  function windowWords(window) {
    const now = window.offset === 0;
    if (window.key === 'week') return now ? 'this week' : 'that week';
    if (window.key === 'weeks4') return now ? 'the last 4 weeks' : 'those 4 weeks';
    return now ? 'this month' : 'that month';
  }

  // ---------- sets per muscle for a span of days ----------
  // The rule of weekly-sets.js for any span: a muscle's number is the whole count of working sets where it was a main
  // muscle of the exercise; warm-ups never count; an exercise the library does not list is counted apart. Used when
  // muscle-stimulus.js is not on the page. tagsOf: weeklySets.muscleTags. Gives { workouts, sets, unknown, muscles:
  // [{ key, name, primarySets, secondarySets }] }.
  function rangeSets(workouts, catalog, from, to, tagsOf) {
    const byId = new Map((catalog ?? []).map(exercise => [exercise.id, tagsOf(exercise)]));
    const muscles = new Map();
    let count = 0;
    let sets = 0;
    let unknown = 0;
    for (const workout of workouts ?? []) {
      if (typeof workout?.date !== 'string' || workout.date < from || workout.date > to) continue;
      count++;
      for (const exercise of workout.exercises ?? []) {
        const working = (Array.isArray(exercise?.sets) ? exercise.sets : []).filter(set => set && set.warmup !== true).length;
        if (!working) continue;
        sets += working;
        const tags = byId.get(exercise?.exerciseId);
        if (!tags) { unknown += working; continue; }
        for (const tag of tags) {
          const entry = muscles.get(tag.key) ?? { key: tag.key, name: tag.label, primarySets: 0, secondarySets: 0 };
          if (tag.role === 'primary') entry.primarySets += working; else entry.secondarySets += working;
          muscles.set(tag.key, entry);
        }
      }
    }
    return { workouts: count, sets, unknown, muscles: [...muscles.values()] };
  }

  // ---------- the condensed sets box ----------
  // muscles: [{ key, name, primarySets }] (muscle-stimulus.js's compute, or rangeSets). Only muscles with whole sets as a
  // main muscle are listed, most first, then by name. Gives { trained, top (the first `show`), rest, most (the top
  // muscle's sets, the scale each row is drawn against), line (one sentence), more (the expand button's words, '' when
  // nothing is hidden) }.
  function condensed(muscles, show = 3) {
    const trained = (muscles ?? []).filter(muscle => Number.isInteger(muscle?.primarySets) && muscle.primarySets > 0)
      .map(muscle => ({ key: muscle.key, name: muscle.name, primarySets: muscle.primarySets }))
      .sort((a, b) => b.primarySets - a.primarySets || a.name.localeCompare(b.name));
    const top = trained.slice(0, show);
    const rest = trained.slice(show);
    const most = trained.length ? trained[0].primarySets : 0;
    // The line counts what the figure colors (any working set, a main muscle or not) and how many of those the list holds,
    // so it never repeats the first row and agrees with the figure (review 1, C1).
    const worked = (muscles ?? []).filter(muscle => (Number(muscle?.primarySets) || 0) + (Number(muscle?.secondarySets) || 0) > 0).length;
    const line = !worked ? ''
      : worked === trained.length ? `${plural(worked, 'muscle')} worked, all as a main muscle.`
        : `${plural(worked, 'muscle')} worked, ${trained.length ? `${trained.length} as a main muscle` : 'none as a main muscle'}.`;
    return { trained, top, rest, most, worked, line, more: rest.length ? `Show all ${trained.length} muscles` : '' };
  }

  // ---------- the Nutrition section's week ----------
  // days: nutritionHistory.dailyTotals (logged days only, each with its own target). targetOf: day => the target in force
  // or null (for days with nothing logged). Gives the Monday-to-Sunday week `offset` weeks from this one: { from, end
  // (Sunday), to (the last day up to today), current, rows: 7 days { day, weekday, future, logged, kcal, protein, carbs, fat
  // (null when nothing was logged: never 0), target: { kcal, protein, carbs, fat } (null where none) }, logged (days with
  // food), average ({ kcal, protein, carbs, fat }, whole, over the logged days only; null with none), target (the average
  // calorie target over the logged days that had one, whole; null with none) }.
  const lines = ['kcal', 'protein', 'carbs', 'fat'];
  function nutritionWeek({ days = [], today, offset = 0, targetOf = () => null }) {
    const from = addDays(weekStart(today), 7 * offset);
    const end = addDays(from, 6);
    const byDay = new Map(days.map(day => [day.day, day]));
    const rows = [];
    for (let i = 0; i < 7; i++) {
      const day = addDays(from, i);
      const logged = byDay.get(day) ?? null;
      const target = {};
      const inForce = logged ? null : targetOf(day);
      for (const key of lines) {
        const value = logged ? logged.target?.[key] : inForce?.[key];
        target[key] = typeof value === 'number' && Number.isFinite(value) ? value : null;
      }
      const row = { day, weekday: dateText(day, { weekday: 'short' }), future: day > today, logged: Boolean(logged), target };
      for (const key of lines) row[key] = logged ? logged[key] : null;
      rows.push(row);
    }
    const counted = rows.filter(row => row.logged);
    let average = null;
    if (counted.length) {
      average = {};
      for (const key of lines) average[key] = Math.round(counted.reduce((sum, row) => sum + row[key], 0) / counted.length);
    }
    const withTarget = counted.filter(row => row.target.kcal !== null);
    const target = withTarget.length ? Math.round(withTarget.reduce((sum, row) => sum + row.target.kcal, 0) / withTarget.length) : null;
    return { from, end, to: end < today ? end : today, current: offset === 0, rows, logged: counted.length, average, target };
  }

  const api = { sections, pickSection, figurePeriods, figureWindow, firstOffset, weekOffset, windowLabel, windowWords, rangeSets, condensed, nutritionWeek, weekStart, addDays };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.progressData = api;
})(typeof window === 'object' ? window : globalThis);
