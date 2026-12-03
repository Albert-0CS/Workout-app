(() => {
  const { workoutStorage, workoutProgram: P, workoutProgression: G } = window;
  const { pounds } = workoutStorage;
  const preview = new URLSearchParams(location.search).get('preview') === 'sample';
  const number = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });
  const exerciseNames = new Map();

  const $ = selector => document.querySelector(selector);
  const el = (tag, attrs = {}, ...children) => {
    const node = document.createElement(tag);
    for (const [key, value] of Object.entries(attrs)) {
      if (key === 'class') node.className = value;
      else node.setAttribute(key, value);
    }
    node.append(...children.filter(child => child !== null && child !== undefined));
    return node;
  };

  // ---------- dates ----------
  const parseDate = iso => { const [y, m, d] = iso.split('-').map(Number); return new Date(y, m - 1, d); };
  const startOfDay = date => new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const addDays = (date, days) => new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
  const startOfWeek = date => addDays(startOfDay(date), -((date.getDay() + 6) % 7)); // Monday
  const fmt = (date, options) => date.toLocaleDateString('en-US', options);
  const iso = date => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

  // ---------- data ----------
  function sampleWorkouts() {
    const plan = [
      ['romanian-deadlift', 135], ['leg-press', 270], ['lat-pulldown', 110],
      ['flat-bench-press', 155], ['seated-row', 120], ['lateral-raise', 20],
    ];
    const today = startOfDay(new Date());
    const workouts = [];
    // Ends on today so the default "This week" view has data to show.
    for (let back = 330, n = 0; back >= 0; back = Math.max(back - (n % 3 === 0 ? 3 : 2), back === 0 ? -1 : 0), n++) {
      const date = addDays(today, -back);
      const progress = Math.floor((330 - back) / 21) * 5;
      const picks = [plan[n % 6], plan[(n + 2) % 6], plan[(n + 4) % 6]];
      workouts.push({
        id: `sample-${n}`,
        date: iso(date),
        exercises: picks.map(([exerciseId, base]) => ({
          exerciseId,
          sets: [0, 1, 2].map(i => ({ weight: base + progress, unit: 'lb', reps: 10 - i * 2 + (n % 2) })),
        })),
      });
    }
    return workouts;
  }

  const everySet = workout => workout.exercises.flatMap(exercise => Array.isArray(exercise.sets) ? exercise.sets : []);
  // A set marked as a warm-up is left out of the stats and personal bests (decided 2026-11-26).
  const working = sets => sets.filter(set => set?.warmup !== true);
  const setsOf = workout => working(everySet(workout));
  const volumeOf = sets => sets.reduce((sum, set) => sum + pounds(set) * (Number(set.reps) || 0), 0);
  // The strongest set and personal bests come from records.js, the one definition every page uses (2026-12-03).
  // Without records.js (never expected: the offline set is saved whole) the stats still draw, with no best shown.
  const heaviest = sets => window.workoutRecords?.strongest(sets)?.set ?? null;
  // No-break spaces keep "135 lb", "× 8" and "Nov 21" whole, as in the logger (workout.js).
  const setLabel = set => `${set.weight} ${set.unit} × ${set.reps}`;
  const shortDate = date => fmt(date, { month: 'short', day: 'numeric' }).replace(' ', ' ');
  // Profiles have no sample sessions for these exercises, so preview links open the normal profile.
  // A row links only when the library lists that profile (or the library couldn't be checked), as in the logger.
  const exerciseRow = (id, hash, ...children) => exerciseNames.has(id) || !exerciseNames.size
    ? el('a', { href: `${id}.html${hash}` }, ...children)
    : el('span', { class: 'exercise-row' }, ...children);
  const countLabel = (count, label) => `${count} ${label}${count === 1 ? '' : 's'}`;

  function exerciseName(id) {
    return exerciseNames.get(id) || id.split('-').map(word => word.charAt(0).toUpperCase() + word.slice(1)).join(' ');
  }

  // Personal bests (records.js): a workout's strongest set of an exercise when it beats every earlier set of it;
  // heavier, or as heavy with more reps. Warm-ups, assisted exercises and workouts set aside as a typo never count.
  // They are worked out once from every workout (all), then only those in the workouts shown are kept, so a program's
  // count agrees with the summary and the History page (review item 1, 2026-12-03).
  function bestsShown(all, shown) {
    if (!window.workoutRecords) return [];
    let setAside = [];
    if (!preview) { try { setAside = workoutStorage.readAnswers().setAside; } catch { /* none */ } }
    const ids = new Set(shown.map(workout => workout.id));
    return window.workoutRecords.personalBests(all, { setAside })
      .filter(record => all === shown || ids.has(record.workoutId))
      .map(record => ({ ...record, date: parseDate(record.date) }));
  }

  // Weeks in a row with at least one workout, counting this week or last week.
  function weekStreak(workouts, today) {
    const weeks = new Set(workouts.map(w => startOfWeek(parseDate(w.date)).getTime()));
    let week = startOfWeek(today);
    if (!weeks.has(week.getTime())) week = addDays(week, -7);
    let streak = 0;
    while (weeks.has(week.getTime())) { streak++; week = addDays(week, -7); }
    return streak;
  }

  // ---------- time frames ----------
  const PERIODS = {
    week: { label: 'This week' },
    '2weeks': { label: 'Last 2 weeks' },
    month: { label: 'This month' },
    year: { label: 'Last 12 months' },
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
    } else if (key === 'month' && window.weeklySets) {
      // The calendar month in Monday-to-Sunday weeks, the first and last cut at the month's edges: the same weeks as
      // an exercise's Month view (weekly-sets.js monthWeeks, Decision - Month Definition; aligned 2026-12-03).
      for (const week of window.weeklySets.monthWeeks(today.getFullYear(), today.getMonth() + 1)) {
        const start = parseDate(week.start);
        const end = parseDate(week.end);
        buckets.push({ start, end, label: fmt(start, { month: 'short', day: 'numeric' }), long: `Week of ${fmt(start, { month: 'short', day: 'numeric' })}` });
      }
    } else if (key === 'month') {
      const first = new Date(today.getFullYear(), today.getMonth(), 1);
      const next = new Date(today.getFullYear(), today.getMonth() + 1, 1);
      for (let day = first; day < next; day = addDays(day, 7)) {
        const end = addDays(day, 7) < next ? addDays(day, 7) : next;
        buckets.push({ start: day, end, label: fmt(day, { month: 'short', day: 'numeric' }), long: `Week of ${fmt(day, { month: 'short', day: 'numeric' })}` });
      }
    } else {
      for (let i = 11; i >= 0; i--) {
        const start = new Date(today.getFullYear(), today.getMonth() - i, 1);
        const end = new Date(today.getFullYear(), today.getMonth() - i + 1, 1);
        buckets.push({ start, end, label: fmt(start, { month: 'short' }), long: fmt(start, { month: 'long', year: 'numeric' }) });
      }
    }
    return buckets;
  }

  // ---------- rendering ----------
  function renderLastWorkout(workouts) {
    const last = workouts[workouts.length - 1];
    const sets = setsOf(last);
    const list = el('ul', { class: 'exercise-list' }, ...last.exercises.map(exercise => {
      const counted = working(exercise.sets || []);
      const top = heaviest(counted);
      return el('li', {}, exerciseRow(exercise.exerciseId, '',
        el('span', { class: 'exercise-name' }, exerciseName(exercise.exerciseId)),
        el('span', { class: 'exercise-detail' }, `${countLabel(counted.length, 'set')}${top ? ` · best ${setLabel(top)}` : ''}`)));
    }));
    $('[data-last-workout]').replaceChildren(...[
      last.name ? el('p', { class: 'last-workout-name' }, last.name) : null,
      el('p', { class: last.name ? 'workout-summary' : 'last-workout-name' }, fmt(parseDate(last.date), { weekday: 'long', month: 'short', day: 'numeric' })),
      el('p', { class: 'workout-summary' }, `${countLabel(last.exercises.length, 'exercise')} · ${countLabel(sets.length, 'set')} · ${number.format(volumeOf(sets))} lb lifted`),
      list,
      !preview && last.id ? el('a', { class: 'history-link', href: 'workout.html?summary=' + encodeURIComponent(last.id) }, 'View workout summary →') : null,
      // The History page (history.html, 2026-12-03) lists every workout; it shows your own data, so not in the preview.
      !preview ? el('a', { class: 'history-link last-workout-all', href: 'history.html' }, 'See all workouts →') : null,
    ].filter(Boolean)); // replaceChildren would print a null as the text "null"
  }

  function renderExerciseHistory(workouts) {
    const recent = new Map();
    for (let i = workouts.length - 1; i >= 0 && recent.size < 5; i--) {
      for (const exercise of workouts[i].exercises) {
        // A visit with only warm-ups has no result to show, so the last one with a set that counted is used.
        if (!working(exercise.sets || []).length) continue;
        if (recent.size < 5 && !recent.has(exercise.exerciseId)) recent.set(exercise.exerciseId, { exercise, date: parseDate(workouts[i].date) });
      }
    }
    // Warm-ups only, so far: there is no result to list yet.
    if (!recent.size) return $('[data-exercise-history]').replaceChildren(...emptyStates.get($('[data-exercise-history]')));
    const list = el('ul', { class: 'exercise-list' }, ...[...recent.values()].map(({ exercise, date }) => {
      const top = heaviest(working(exercise.sets || []));
      return el('li', {}, exerciseRow(exercise.exerciseId, '#history',
        el('span', { class: 'exercise-name' }, exerciseName(exercise.exerciseId)),
        el('span', { class: 'exercise-detail' }, `${top ? `${setLabel(top)} · ` : ''}${shortDate(date)}`)));
    }));
    $('[data-exercise-history]').replaceChildren(list);
  }

  let chartMetric = 'volume';
  const METRICS = {
    volume: { label: 'Weight lifted', unit: 'lb', color: 'weight', value: ws => volumeOf(ws.flatMap(setsOf)) },
    workouts: { label: 'Workouts', unit: '', color: 'workouts', value: ws => ws.length },
    sets: { label: 'Sets', unit: '', color: 'sets', value: ws => ws.flatMap(setsOf).length },
  };

  // The programs that saved workouts belong to, for "stats for each split" (asked for 2026-11-26).
  // Each is { id, name, count, first }. A workout saved before names were kept takes the name of the program in use.
  // The naming lives in weekly-sets.js (programsIn), shared with the History page since 2026-12-03.
  function programsIn(workouts) {
    let current = null;
    try { current = workoutStorage.readProgram(); } catch { /* the names fall back */ }
    return window.weeklySets?.programsIn(workouts, current) ?? [];
  }

  function renderStats(workouts, periodKey) {
    // "Stats for": everything, or the workouts of one program.
    const all = workouts;
    const programs = preview ? [] : programsIn(workouts);
    const chosen = programs.find(entry => entry.id === state.scope) ?? null;
    if (!chosen) state.scope = 'all';
    else workouts = workouts.filter(workout => workout.programId === chosen.id && workout.programDayId);
    const today = startOfDay(new Date());
    const buckets = periodBuckets(periodKey, today);
    const start = buckets[0].start;
    const end = buckets[buckets.length - 1].end;
    const inRange = workouts.filter(w => { const d = parseDate(w.date); return d >= start && d < end; });
    const sets = inRange.flatMap(setsOf);
    const bests = bestsShown(all, workouts).filter(r => r.date >= start && r.date < end);
    const streak = weekStreak(workouts, today);

    // Three lead figures in large cards, then the supporting counts in one quieter strip (unslop pass, 2026-11-29).
    const stat = (key, label, value, unit) => el('div', { class: 'stat', 'data-metric': key },
      el('dt', {}, label),
      el('dd', {}, value, unit ? el('small', {}, ` ${unit}`) : null));
    const grid = el('div', { class: 'stat-groups' },
      el('dl', { class: 'stat-grid' },
        stat('workouts', 'Workouts logged', number.format(inRange.length)),
        stat('weight', 'Weight lifted', number.format(volumeOf(sets)), 'lb'),
        stat('streak', 'Week streak', number.format(streak), streak === 1 ? 'week' : 'weeks')),
      el('dl', { class: 'stat-strip' },
        stat('sets', 'Sets', number.format(sets.length)),
        stat('reps', 'Reps', number.format(sets.reduce((sum, set) => sum + (Number(set.reps) || 0), 0))),
        stat('strength', 'Personal bests', number.format(bests.length))));

    const range = `${fmt(start, { month: 'short', day: 'numeric' })} – ${fmt(addDays(end, -1), { month: 'short', day: 'numeric', year: 'numeric' })}`;
    const children = [el('p', { class: 'stats-period' }, `${PERIODS[periodKey].label} · ${range}`), grid, renderChart(buckets, inRange, periodKey)];
    if (programs.length) {
      // Two programs with one name are told apart by their first workout's full date, and by a number if that matches
      // too (weekly-sets.js programLabel, shared with the History page).
      const label = entry => window.weeklySets.programLabel(entry, programs, iso => fmt(parseDate(iso), { month: 'short', day: 'numeric', year: 'numeric' }));
      const select = el('select', { 'data-stats-scope': '' }, el('option', { value: 'all' }, 'All workouts'),
        ...programs.map(entry => el('option', { value: entry.id }, label(entry))));
      select.value = state.scope;
      select.addEventListener('change', () => { state.scope = select.value; state.bucket = null; renderStats(state.workouts, state.period); $('[data-stats-scope]')?.focus(); });
      children.unshift(el('label', { class: 'stats-scope' }, el('span', {}, 'Stats for'), select));
      // The full view of one split's stats is on the History page (2026-12-03).
      children.push(el('a', { class: 'history-link', href: 'history.html' + (chosen ? '?program=' + encodeURIComponent(chosen.id) : '') + '#history-scope' },
        chosen ? 'All stats for this program →' : 'Stats for each program →'));
      if (chosen) {
        children.splice(1, 0, el('p', { class: 'stats-period' }, `${chosen.name} · ${countLabel(chosen.count, 'workout')} since ${fmt(parseDate(chosen.first), { month: 'short', day: 'numeric', year: 'numeric' })}` +
          (chosen.skipped ? ` · ${chosen.skipped} skipped` : '')));
      }
    }
    if (bests.length) {
      children.push(el('h3', { class: 'pb-title' }, 'Recent personal bests'), el('ul', { class: 'pb-list' },
        ...bests.slice(-5).reverse().map(r => el('li', {}, `${exerciseName(r.exerciseId)}: ${setLabel(r.set)} · ${shortDate(r.date)}`))));
    }
    window.WorkoutChart?.release?.($('.stats-chart-plot'));
    $('[data-stats]').replaceChildren(...children);
    if (drawPendingChart && window.WorkoutChart) drawPendingChart();
  }

  // Drawn by the shared chart (chart.js) once the figure is on the page.
  let drawPendingChart = null;

  function renderChart(buckets, workouts, periodKey) {
    const metric = METRICS[chartMetric];
    const bucketWorkouts = buckets.map(bucket => workouts.filter(workout => {
      const date = parseDate(workout.date);
      return date >= bucket.start && date < bucket.end;
    }));
    const bars = buckets.map((bucket, index) => {
      const inBucket = bucketWorkouts[index];
      const sets = inBucket.flatMap(setsOf);
      return {
        label: bucket.label,
        long: bucket.long,
        value: metric.value(inBucket),
        details: [
          { label: 'Weight lifted', value: `${number.format(volumeOf(sets))} lb` },
          { label: 'Workouts', value: number.format(inBucket.length) },
          { label: 'Sets', value: number.format(sets.length) },
          { label: 'Reps', value: number.format(sets.reduce((sum, set) => sum + (Number(set.reps) || 0), 0)) },
        ],
      };
    });
    const grouping = periodKey === 'year' ? 'month' : periodKey === 'month' ? 'week' : 'day';
    const plot = el('div', { class: 'stats-chart-plot' });
    plot.dataset.metric = metric.color;
    // Tapping a bar (or Enter on it) lists that period's workouts below the graph.
    const sessionStatus = el('p', { class: 'stats-session-status', role: 'status' });
    const sessionList = el('ul', { class: 'exercise-list' });
    let highlightPeriod;
    const showSessions = index => {
      state.bucket = index;
      const selected = index === null ? [] : bucketWorkouts[index];
      sessionStatus.textContent = index === null ? `Tap a bar to see that ${grouping}'s workouts.`
        : `${countLabel(selected.length, 'workout')} · ${buckets[index].long}`;
      sessionList.replaceChildren(...[...selected].reverse().map(workout => {
        const detail = el('span', { class: 'exercise-detail' }, `${shortDate(parseDate(workout.date))} · ${countLabel(setsOf(workout).length, 'set')}`);
        const name = el('span', { class: 'exercise-name' }, workout.name || 'Workout');
        return el('li', {}, !preview && workout.id
          ? el('a', { href: 'workout.html?summary=' + encodeURIComponent(workout.id) }, name, detail)
          : el('span', { class: 'exercise-row' }, name, detail));
      }));
      highlightPeriod?.(index);
    };
    // A period picked earlier may not exist now (a new month has fewer weeks), so start clear then.
    showSessions(Number.isInteger(state.bucket) && buckets[state.bucket] ? state.bucket : null);
    // The bucket holding today (this day, week or month) carries the metric color; the rest stay neutral.
    const today = startOfDay(new Date());
    const current = buckets.findIndex(bucket => today >= bucket.start && today < bucket.end);
    drawPendingChart = () => { highlightPeriod = window.WorkoutChart.render(plot, {
      bars,
      current: current >= 0 ? current : null,
      selected: state.bucket,
      unit: metric.unit,
      ariaLabel: `${metric.label} by ${grouping}, ${PERIODS[periodKey].label.toLowerCase()}.`,
      emptyText: 'No workouts logged in this time frame yet',
      onSelect: showSessions,
    }); };

    const metricControl = el('div', { class: 'segmented', role: 'group', 'aria-label': 'Graph data' },
      ...Object.entries(METRICS).map(([key, m]) => {
        const button = el('button', { class: 'button', type: 'button', 'aria-pressed': String(key === chartMetric) }, m.label);
        button.addEventListener('click', () => { chartMetric = key; renderStats(state.workouts, state.period); focusPressed('[aria-label="Graph data"]'); });
        return button;
      }));
    return el('figure', { class: 'stats-chart' },
      el('div', { class: 'chart-toolbar' }, el('h3', {}, metric.label), metricControl),
      plot,
      el('div', { class: 'stats-sessions' }, sessionStatus, sessionList));
  }

  function focusPressed(groupSelector) {
    const pressed = document.querySelector(`${groupSelector} [aria-pressed="true"]`);
    if (pressed) pressed.focus();
  }

  const state = { workouts: [], period: 'week', scope: 'all', bucket: null };
  const emptyStates = new Map(['[data-last-workout]', '[data-exercise-history]', '[data-stats]']
    .map(selector => [$(selector), [...$(selector).childNodes]]));
  function setUpStats() {
    const control = $('[data-period-control]');
    for (const button of control.querySelectorAll('[data-period]')) {
      button.addEventListener('click', () => {
        state.period = button.dataset.period;
        state.bucket = null;
        for (const other of control.querySelectorAll('[data-period]')) other.setAttribute('aria-pressed', String(other === button));
        renderStats(state.workouts, state.period);
      });
    }
    let lastWidth = $('[data-stats]').clientWidth;
    let timer;
    window.addEventListener('resize', () => {
      clearTimeout(timer);
      timer = setTimeout(() => {
        const width = $('[data-stats]').clientWidth;
        if (width !== lastWidth) {
          lastWidth = width;
          if (state.workouts.length) renderStats(state.workouts, state.period);
        }
      }, 150);
    });
  }

  // ---------- calendar strip and workout panel ----------
  // The strip covers the current month, and runs on into the next one only as far as the 7 days that show targets.
  // The panel shows the day picked in it. The schedule and the order of
  // workouts come from program.js, and the targets from progression.js. Nothing is worked out here.
  const view = { today: null, selected: null, previewOpen: true, model: null };   // dates are 'YYYY-MM-DD'
  const STATUS = { done: 'Done', skipped: 'Skipped', missed: 'Missed', due: 'Planned', planned: 'Planned', rest: 'Rest' };
  const longDate = text => fmt(parseDate(text), { weekday: 'long', month: 'long', day: 'numeric' });
  const weekdayWord = text => fmt(parseDate(text), { weekday: 'long' });

  function readModel(saved, draft) {
    const today = iso(new Date());
    const now = parseDate(today);
    const monthEnd = iso(new Date(now.getFullYear(), now.getMonth() + 1, 0));
    const ahead = iso(new Date(now.getFullYear(), now.getMonth(), now.getDate() + P.settings.ahead));
    const model = { today, saved, draft, first: iso(new Date(now.getFullYear(), now.getMonth(), 1)), last: ahead > monthEnd ? ahead : monthEnd, program: null, answers: { confirmed: [], setAside: [], oldWarmups: {} }, agenda: { kind: 'none' }, month: new Map(), upcoming: [], byDate: new Map() };
    for (const workout of saved) model.byDate.set(workout.date, [...(model.byDate.get(workout.date) ?? []), workout]);
    try {
      model.program = workoutStorage.readProgram();
      model.answers = workoutStorage.readAnswers();
      model.agenda = P.agenda({ program: model.program, workouts: saved, date: today });
      if (model.agenda.kind === 'program') {
        for (const entry of P.calendar({ program: model.program, workouts: saved, from: model.first, to: model.last, today }) ?? []) model.month.set(entry.date, entry);
        model.upcoming = P.upcoming({ program: model.program, workouts: saved, date: today });
      }
    } catch {
      model.agenda = { kind: 'broken', problems: [] };
    }
    return model;
  }

  function renderCalendar(model, recenter) {
    const now = parseDate(model.today);
    const days = Math.round((parseDate(model.last) - parseDate(model.first)) / 86400000) + 1;
    const strip = $('[data-calendar-days]');
    const scrollLeft = strip.scrollLeft;
    const focusedDate = strip.contains(document.activeElement) ? document.activeElement.dataset.date : null;
    $('[data-calendar-month]').textContent = `Today · ${fmt(now, { weekday: 'short', month: 'short', day: 'numeric' })}`;
    $('[data-calendar]').setAttribute('aria-label', `${fmt(now, { month: 'long', year: 'numeric' })}. Pick a day to see its workout.`);
    strip.replaceChildren(...Array.from({ length: days }, (unused, i) => {
      const day = new Date(now.getFullYear(), now.getMonth(), i + 1);
      const date = iso(day);
      const nextMonth = day.getMonth() !== now.getMonth();
      const entry = model.month.get(date);
      const logged = model.byDate.has(date);
      const status = entry && entry.status !== 'open' && !(entry.status === 'rest' && logged) ? STATUS[entry.status] : logged ? 'Logged' : '';
      const label = [longDate(date), date === model.today ? 'today' : null, entry?.name, status].filter(Boolean).join(', ');
      // A teal dot marks a planned or logged workout. The exact status is in the button's label.
      const hasWorkout = logged || ['done', 'due', 'planned', 'missed'].includes(entry?.status);
      const button = el('button', { class: nextMonth ? 'home-calendar-day home-calendar-day--next' : 'home-calendar-day', type: 'button', 'aria-pressed': String(date === view.selected), 'aria-label': label, 'aria-controls': 'workout-day', 'data-date': date },
        el('span', { class: 'home-calendar-weekday', 'aria-hidden': 'true' }, fmt(day, nextMonth && day.getDate() === 1 ? { month: 'short' } : { weekday: 'short' })),
        el('span', { class: 'home-calendar-number', 'aria-hidden': 'true' }, String(day.getDate())),
        hasWorkout ? el('span', { class: 'home-calendar-dot', 'aria-hidden': 'true' }) : null);
      if (date === model.today) button.setAttribute('aria-current', 'date');
      button.tabIndex = date === view.selected ? 0 : -1;
      button.addEventListener('click', () => selectDate(date));
      return button;
    }));
    if (recenter) {
      const picked = strip.querySelector('[aria-pressed="true"]');
      if (picked) strip.scrollLeft = picked.offsetLeft - strip.offsetLeft - (strip.clientWidth - picked.offsetWidth) / 2;
    } else strip.scrollLeft = scrollLeft;
    if (focusedDate === view.selected) strip.querySelector('[tabindex="0"]')?.focus({ preventScroll: true });
  }

  function selectDate(date, recenter = false) {
    view.selected = date;
    renderCalendar(view.model, recenter);
    renderPanel(view.model);
    const selected = $(`[data-calendar-days] [data-date="${date}"]`);
    selected?.focus({ preventScroll: true });
    selected?.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }

  // What the rules ask for next time, in a line. null when they can't say.
  // date: the day the workout will be done, because a break is counted up to that day.
  function targetText(model, exerciseId, plan, date) {
    let result;
    try {
      result = G.nextTargets({ workouts: model.saved, exerciseId, plan, today: date,
        setAside: model.answers.setAside, confirmed: model.answers.confirmed, oldWarmups: model.answers.oldWarmups[exerciseId] });
    } catch {
      return null;
    }
    const sets = countLabel(plan.sets, 'set');
    if (!result.targets.length || result.targets.every(target => target.weight === null)) return `${sets} · you pick the weight · ${plan.repRange[0]}–${plan.repRange[1]} reps`;
    const texts = result.targets.map(target => target.weight === null ? `your weight × ${target.reps}`
      : plan.step === null && target.weight === 0 ? `bodyweight × ${target.reps}` : setLabel(target));
    return texts.every(text => text === texts[0]) ? `${sets} · ${texts[0]}` : texts.join(' · ');
  }

  // The exercises of one planned workout. Targets show only when asked for, and only where they are known:
  // an exercise that also comes up in an earlier workout shows its rep range until that one is done.
  function previewList(model, slot, withTargets) {
    if (!slot.exercises.length) return el('p', { class: 'workout-feature-detail' }, 'This day has no exercises yet.');
    const items = slot.exercises.map(({ exerciseId, plan, waitsOn }) => {
      const planned = `${countLabel(plan.sets, 'set')} · ${plan.repRange[0]}–${plan.repRange[1]} reps`;
      const target = withTargets && !waitsOn ? targetText(model, exerciseId, plan, slot.date > model.today ? slot.date : model.today) : null;
      const waits = withTargets && waitsOn ? `Target set after ${waitsOn.date ? `${weekdayWord(waitsOn.date)}'s` : 'your next'} ${waitsOn.name}` : null;
      return el('li', {}, el('span', { class: 'exercise-name' }, exerciseName(exerciseId)),
        el('span', { class: 'workout-preview-detail' }, target ? `Target: ${target}` : planned),
        waits ? el('span', { class: 'workout-preview-note' }, waits) : null);
    });
    const details = el('details', { class: 'workout-preview' }, el('summary', {}, 'View exercises'), el('ul', { class: 'workout-preview-list' }, ...items));
    details.open = view.previewOpen;
    details.addEventListener('toggle', () => { view.previewOpen = details.open; });
    return details;
  }

  const planOf = (model, dayId) => {
    try { return P.plans(model.program, dayId).map(entry => ({ ...entry, waitsOn: null })); } catch { return []; }
  };
  const startHref = (model, slot) => `workout.html?day=${encodeURIComponent(slot.dayId)}${slot.date ? `&date=${slot.date}` : ''}&program=${encodeURIComponent(model.program.id ?? '')}${model.agenda.schedule === 'flexible' ? `&turn=${model.agenda.turn}` : ''}`;
  const primaryLink = (href, label) => el('a', { class: 'button button-primary start-workout-button', href }, el('span', {}, label), el('span', { 'aria-hidden': 'true' }, '→'));
  const textLink = (href, label) => el('a', { class: 'history-link', href }, label);
  const plainButton = (label, run) => {
    const button = el('button', { class: 'button', type: 'button' }, label);
    button.addEventListener('click', run);
    return button;
  };
  const status = text => el('p', { class: 'workout-feature-status' }, text);
  const detail = text => el('p', { class: 'workout-feature-detail' }, text);
  const nextLine = next => next ? `Next workout is ${next.name}${next.date ? ` on ${weekdayWord(next.date)}` : ''}.` : null;

  // A skip is made on the program and the workouts as they are saved now, not as they were when the panel was drawn:
  // another tab may have edited the program or finished a workout since. make(program, workouts, agenda) gives the
  // changed program, or null to leave it. A program that was replaced meanwhile is left alone.
  function changeProgram(model, make) {
    let failed = false;
    try {
      const latest = workoutStorage.readProgram();
      if (latest && (latest.id ?? null) === (model.program.id ?? null)) {
        const workouts = workoutStorage.readWorkouts();
        const changed = make(latest, workouts, P.agenda({ program: latest, workouts, date: model.today }));
        if (changed) workoutStorage.saveProgram(changed);
      }
    } catch {
      failed = true;
    }
    renderDashboard();
    if (failed) {
      $('[data-storage-error]').textContent = 'That change could not be saved in this browser.';
      $('[data-storage-error]').hidden = false;
    }
    $('[data-workout-panel] :is(a.button, button)')?.focus();
  }

  // Today: the draft, a missed workout, today's own workout, or a rest day.
  function todayPanel(model) {
    const { agenda, draft } = model;
    const custom = textLink('workout.html?quick=1', 'Start a custom workout');
    const edit = textLink('program.html', 'Edit program');
    if (draft) {
      return { children: [status('Workout in progress'), el('h2', {}, draft.name || 'Untitled workout'),
        detail(`Started ${fmt(parseDate(draft.date), { month: 'short', day: 'numeric', year: 'numeric' })} · ${countLabel(draft.exercises.length, 'exercise')} · ${countLabel(everySet(draft).length, 'set')} logged`),
        el('div', { class: 'workout-feature-actions' }, primaryLink('workout.html', 'Resume workout'))] };
    }
    if (agenda.kind === 'none') {
      return { children: [el('h2', {}, 'Ready to train?'), detail('Pick your first exercise and log sets as you go.'),
        el('div', { class: 'workout-feature-actions' }, primaryLink('workout.html?quick=1', 'Start new workout')),
        el('div', { class: 'workout-feature-links' }, textLink('program.html', 'Set up a program'))] };
    }
    if (agenda.kind === 'broken') {
      return { children: [el('h2', {}, 'Your program needs a look'), detail('Something in it can\'t be read, so no workout is planned. You can still log a workout.'),
        el('div', { class: 'workout-feature-actions' }, primaryLink('workout.html?quick=1', 'Start new workout')),
        el('div', { class: 'workout-feature-links' }, textLink('program.html', 'Set up a program'))] };
    }
    const { open, pending, today, next } = agenda;
    if (open) {
      const slot = model.upcoming.find(entry => entry.dayId === open.dayId && entry.date === open.date) ?? { exercises: planOf(model, open.dayId) };
      const missed = pending.filter(entry => entry.missed);
      const waiting = pending.find(entry => !entry.missed);
      const actions = [primaryLink(startHref(model, open), 'Start workout')];
      if (open.missed || agenda.schedule === 'flexible') actions.push(plainButton(open.missed ? 'Skip' : 'Skip this workout', () => changeProgram(model, (latest, workouts, now) => {
        // Only the workout this button was drawn for is skipped. If it was done or skipped meanwhile, nothing is.
        const still = now.kind === 'program' && now.open && now.open.dayId === open.dayId && (now.open.date ?? null) === (open.date ?? null) && (now.turn ?? null) === (agenda.turn ?? null);
        return still ? P.skip(latest, open.dayId, open.date ?? model.today, agenda.turn) : null;
      })));
      if (missed.length > 1) actions.push(plainButton(`Skip all ${missed.length} missed`, () => changeProgram(model, (latest, workouts) => P.skipMissed({ program: latest, workouts, date: model.today }))));
      const line = open.missed
        ? `Planned for ${longDate(open.date)}. Do it or skip it${missed.length > 1 ? ' to reach the next one' : waiting ? `, and today's ${waiting.name} opens` : ' to move on'}.`
        : agenda.schedule === 'flexible' ? 'You train on your own schedule. This is the next one in order.' : null;
      return { children: [status(open.missed ? (missed.length > 1 ? `Missed workout, 1 of ${missed.length}` : 'Missed workout') : agenda.schedule === 'flexible' ? 'Your next workout' : 'Today\'s workout'),
        el('h2', {}, open.name), line ? detail(line) : null,
        el('div', { class: 'workout-feature-actions' }, ...actions), el('div', { class: 'workout-feature-links' }, custom, edit),
        previewList(model, slot, true)] };
    }
    const heading = today.status === 'done' ? `${today.name} is done` : today.status === 'skipped' ? `${today.name} skipped` : 'Rest day';
    return { rest: true, children: [status(today.status === 'rest' ? 'Today' : 'Today\'s workout'), el('h2', {}, heading),
      nextLine(next) ? detail(nextLine(next)) : null,
      el('div', { class: 'workout-feature-actions' }, primaryLink('workout.html?quick=1', 'Start a custom workout')),
      el('div', { class: 'workout-feature-links' }, edit)] };
  }

  // A day before today: what was done.
  function pastPanel(model, date) {
    const entry = model.month.get(date);
    // A workout done late shows on the day it was planned for too. Only this program's workouts fill its slots.
    const filled = entry?.status === 'done' ? model.saved.filter(workout => (workout.programId ?? null) === (model.program.id ?? null) &&
      workout.programDayId === entry.dayId && workout.programDate === date && workout.date !== date) : [];
    const done = [...(model.byDate.get(date) ?? []), ...filled];
    const children = [status(longDate(date))];
    if (!done.length) {
      const nothing = entry?.status === 'missed' ? [`Missed: ${entry.name}`, 'It is waiting on today\'s panel. Do it or skip it there.']
        : entry?.status === 'skipped' ? [`Skipped: ${entry.name}`, 'You chose to skip this one.']
          : entry?.status === 'rest' ? ['Rest day', 'Nothing was planned.'] : ['Nothing logged', 'No workout was saved on this day.'];
      children.push(el('h2', {}, nothing[0]), detail(nothing[1]));
    }
    done.forEach((workout, i) => {
      const sets = everySet(workout);
      children.push(el(i ? 'h3' : 'h2', {}, workout.name || entry?.name || 'Workout'),
        detail(`${workout.date !== date ? `Done on ${longDate(workout.date)} · ` : ''}${countLabel(workout.exercises.length, 'exercise')} · ${countLabel(sets.length, 'set')}`),
        workout.note ? detail(`Note: ${workout.note}`) : null,
        el('ul', { class: 'workout-preview-list' }, ...workout.exercises.map(exercise => el('li', {},
          el('span', { class: 'exercise-name' }, exerciseName(exercise.exerciseId)),
          el('span', { class: 'workout-preview-detail' }, exercise.sets.map(set => `${setLabel(set)}${set.warmup ? ' (warm-up)' : ''}`).join(' · ') +
            (typeof exercise.note === 'string' && exercise.note ? ` · Note: ${exercise.note}` : ''))))),
        workout.id ? el('div', { class: 'workout-feature-links' }, textLink('workout.html?summary=' + encodeURIComponent(workout.id), 'View workout summary →')) : null);
    });
    return { rest: !done.length, children };
  }

  // A day after today: what is planned. Targets show for the next 7 days only.
  function futurePanel(model, date) {
    const entry = model.month.get(date);
    const children = [status(longDate(date))];
    if (model.agenda.kind !== 'program') {
      children.push(el('h2', {}, 'Nothing planned'), detail('Set up a program to plan your days ahead.'));
      return { rest: true, children };
    }
    if (model.agenda.schedule === 'flexible') {
      const { open } = model.agenda;
      children.push(el('h2', {}, `Next: ${open.name}`), detail('You train on your own schedule, so no day is set. This is the next workout in order.'),
        previewList(model, model.upcoming[0] ?? { exercises: planOf(model, open.dayId) }, true));
      return { children };
    }
    if (!entry || entry.status === 'rest') {
      children.push(el('h2', {}, 'Rest day'), detail('Nothing is planned.'),
        el('div', { class: 'workout-feature-actions' }, primaryLink('workout.html?quick=1', 'Start a custom workout today')));
      return { rest: true, children };
    }
    const soon = model.upcoming.find(slot => slot.dayId === entry.dayId && slot.date === date);
    children.push(el('h2', {}, entry.name), detail(`Planned for ${weekdayWord(date)}. A workout can't be started before its day, or before a missed one is done or skipped.`),
      previewList(model, soon ?? { exercises: planOf(model, entry.dayId) }, Boolean(soon)),
      soon ? null : detail('Targets show for the next 7 days.'));
    return { children };
  }

  function renderPanel(model) {
    const date = view.selected;
    const panel = date === model.today ? todayPanel(model) : date < model.today ? pastPanel(model, date) : futurePanel(model, date);
    if (date !== model.today) {
      const links = [];
      if (model.draft) panel.children.push(el('div', { class: 'workout-feature-actions' }, primaryLink('workout.html', 'Resume workout')));
      const back = el('button', { class: 'button button-quiet', type: 'button' }, 'Back to today');
      back.addEventListener('click', () => selectDate(model.today, true));
      panel.children.push(el('div', { class: 'workout-feature-links' }, back, ...links));
    }
    const feature = $('.workout-feature');
    feature.classList.toggle('workout-feature--rest', Boolean(panel.rest));
    $('[data-workout-panel]').replaceChildren(...panel.children.filter(Boolean));
  }

  function renderDashboard(recenter = false) {
    let saved = [];
    let draft = null;
    let storageError = false;
    try {
      saved = workoutStorage.readWorkouts();
      draft = workoutStorage.readDraft(saved).workout;
    } catch {
      storageError = true;
    }
    $('[data-storage-error]').hidden = !storageError || preview;

    const model = readModel(saved, draft);
    view.model = model;
    // A new day, or a day picked that the strip no longer holds, goes back to today.
    const newDay = view.today !== model.today;
    if (newDay || view.selected < model.first || view.selected > model.last) view.selected = model.today;
    view.today = model.today;
    // The strip is always at the top of Home, before any program or workout exists too.
    const calendar = $('[data-calendar]');
    const calendarWasHidden = calendar.hidden;
    calendar.hidden = false;
    renderCalendar(model, recenter || newDay || calendarWasHidden);
    renderPanel(model);

    const time = workout => Date.parse(workout.finishedAt) || 0;
    state.workouts = (preview ? sampleWorkouts() : [...saved]).sort((a, b) => a.date.localeCompare(b.date) || time(a) - time(b));
    const hasWorkouts = state.workouts.length > 0;
    $('[data-period-control]').hidden = !hasWorkouts;
    if (hasWorkouts) {
      renderLastWorkout(state.workouts);
      renderExerciseHistory(state.workouts);
      renderStats(state.workouts, state.period);
    } else {
      window.WorkoutChart?.release?.($('.stats-chart-plot'));
      for (const [container, children] of emptyStates) container.replaceChildren(...children);
    }
  }

  // Exercise names come from the library, so they stay correct as exercises are added. Falls back quietly if
  // the fetch fails (for example when the page is opened straight from disk).
  async function loadLibrary() {
    try {
      const catalog = await window.loadExerciseCatalog();
      for (const { id, name } of catalog) exerciseNames.set(id, name);
    } catch {
      // Keep the readable fallback names.
    }
  }

  async function init() {
    $('[data-preview-banner]').hidden = !preview;
    setUpStats();
    $('[data-calendar-days]').addEventListener('keydown', event => {
      const current = event.target.closest('[data-date]');
      if (!current) return;
      const { first, last } = view.model;
      const dates = { Home: first, End: last, ArrowLeft: current.previousElementSibling?.dataset.date, ArrowRight: current.nextElementSibling?.dataset.date };
      if (!Object.hasOwn(dates, event.key)) return;
      event.preventDefault();
      if (dates[event.key]) selectDate(dates[event.key]);
    });
    renderDashboard();
    await loadLibrary();
    renderDashboard();
  }

  window.addEventListener('pageshow', event => {
    if (event.persisted) renderDashboard();
  });
  window.addEventListener('storage', event => {
    if (workoutStorage.isWorkoutChange(event)) renderDashboard();
  });
  // home-data.js says so after a restore or a weigh-in in this tab (a storage event only reaches other tabs).
  window.addEventListener('workout-data-changed', () => renderDashboard());
  init();
})();
