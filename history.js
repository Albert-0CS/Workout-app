(async () => {
  const history = document.getElementById('history');
  if (!history) return;

  const profile = document.querySelector('.profile-heading');
  const exerciseId = location.pathname.split('/').pop().replace(/\.html$/, '');
  const preview = new URLSearchParams(location.search).get('preview') === 'sample';
  let log;
  const setLog = words => { log.textContent = words; };
  if (profile) {
    log = document.createElement('a');
    log.className = 'history-link';
    log.href = 'workout.html?exercise=' + encodeURIComponent(exerciseId);
    setLog('Log this exercise');
    document.getElementById('rotation-hint')?.after(log);
  }

  // The chart takes [pounds, reps] pairs. Keep each workout intact for the period drill-down.
  const loggedSessions = [];
  try {
    await import('./workout-storage.js');
    const { workoutStorage } = window;
    const saved = workoutStorage.readWorkouts();
    const savedSnapshot = JSON.stringify(saved);
    function updateLogLink() {
      if (!log) return;
      try {
        const draft = workoutStorage.readDraft().workout;
        setLog(draft?.exercises.some(exercise => exercise.exerciseId === exerciseId)
          ? 'Log in current workout'
          : draft ? 'Add to current workout' : 'Log this exercise');
      } catch {
        setLog('Log this exercise');
      }
    }
    updateLogLink();
    window.addEventListener('storage', event => {
      if (workoutStorage.isWorkoutChange(event)) updateLogLink();
    });
    window.addEventListener('pageshow', event => {
      if (!event.persisted) return;
      try {
        if (JSON.stringify(workoutStorage.readWorkouts()) !== savedSnapshot) location.reload();
        else updateLogLink();
      } catch {
        updateLogLink();
      }
    });
    // Personal bests for this exercise, by the one definition in records.js (2026-12-03). Marked in the day view.
    let bestSets = new Set();
    try {
      await import('./records.js');
      let setAside = [];
      try { setAside = workoutStorage.readAnswers().setAside; } catch { /* none */ }
      bestSets = new Set(window.workoutRecords.personalBests(saved, { setAside }).filter(record => record.exerciseId === exerciseId).map(record => record.set));
    } catch {
      // Without it, the history shows as before, with no marker.
    }
    for (const workout of saved) {
      const sets = [];
      for (const exercise of workout.exercises) {
        if (exercise.exerciseId !== exerciseId) continue;
        for (const set of exercise.sets) {
          if (set.warmup) continue;
          const pair = [workoutStorage.pounds(set), set.reps];
          if (bestSets.has(set)) pair.best = true;
          sets.push(pair);
        }
      }
      if (sets.length) {
        loggedSessions.push({
          date: workout.date, sets,
          id: typeof workout.id === 'string' ? workout.id : '',
          name: typeof workout.name === 'string' ? workout.name.trim() : '',
        });
      }
    }
  } catch {
    // The reference profile remains available when browser storage is blocked.
  }
  try {
    // Calendar months, week by week (Decision - Month Definition, 2026-12-02). Without it, Month keeps the last 4 weeks.
    await import('./weekly-sets.js');
  } catch {
    // The 4-week fallback below.
  }
  try {
    await import('./chart.js'); // Shared bar chart used by every graph in the app.
  } catch {
    // Without the chart, the values table below still lists every period.
  }

  loggedSessions.sort((left, right) => left.date.localeCompare(right.date));
  const exerciseSamples = document.getElementById('history-sample-sessions');
  const sampleSessions = exerciseSamples ? JSON.parse(exerciseSamples.textContent) : [
    { date: '2025-12-15', sets: [[105, 8], [115, 8], [115, 7]] },
    { date: '2026-01-12', sets: [[115, 8], [115, 8], [125, 7]] },
    { date: '2026-01-26', sets: [[115, 8], [125, 8], [125, 8]] },
    { date: '2026-02-09', sets: [[115, 9], [125, 8], [125, 8]] },
    { date: '2026-02-23', sets: [[125, 9], [125, 8], [125, 8]] },
    { date: '2026-03-09', sets: [[125, 8], [125, 7], [135, 6]] },
    { date: '2026-03-23', sets: [[125, 8], [135, 8], [135, 7]] },
    { date: '2026-04-13', sets: [[125, 9], [135, 8], [135, 6]] },
    { date: '2026-04-27', sets: [[125, 8], [135, 8], [135, 7]] },
    { date: '2026-05-11', sets: [[135, 8], [135, 8], [135, 7]] },
    { date: '2026-05-25', sets: [[135, 8], [135, 8], [135, 8]] },
    { date: '2026-06-08', sets: [[125, 8], [135, 7], [135, 6]] },
    { date: '2026-06-22', sets: [[135, 8], [135, 8], [135, 7]] },
    { date: '2026-07-06', sets: [[135, 8], [145, 8], [145, 7]] },
    { date: '2026-07-20', sets: [[145, 9], [145, 8], [145, 8]] },
    { date: '2026-08-03', sets: [[145, 8], [155, 7], [155, 7]] },
    { date: '2026-08-17', sets: [[155, 9], [155, 8], [155, 8]] },
    { date: '2026-09-07', sets: [[155, 9], [155, 9], [155, 8]] },
    { date: '2026-09-21', sets: [[155, 10], [165, 9], [165, 8]] },
    { date: '2026-10-05', sets: [[155, 9], [165, 8], [165, 7]] },
    { date: '2026-10-19', sets: [[165, 9], [175, 7], [175, 7]] },
    { date: '2026-10-26', sets: [[165, 9], [175, 8], [175, 7]] },
    { date: '2026-11-02', sets: [[165, 9], [175, 8], [175, 8]] },
    { date: '2026-11-10', sets: [[165, 9], [175, 8]] },
    { date: '2026-11-13', sets: [[175, 8], [175, 8]] },
    { date: '2026-11-16', sets: [[175, 9], [185, 8], [185, 8]] },
  ];

  const showingSamples = preview && sampleSessions.length > 0;
  const sessions = showingSamples ? sampleSessions : loggedSessions;
  const sessionsByDate = new Map();
  for (const session of sessions) {
    const day = sessionsByDate.get(session.date) ?? { date: session.date, sets: [], workoutCount: 0 };
    for (const set of session.sets) day.sets.push(set);
    day.workoutCount++;
    sessionsByDate.set(session.date, day);
  }
  const dateLabel = new Intl.DateTimeFormat('en-US', { dateStyle: 'medium', timeZone: 'UTC' });
  const shortDateLabel = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' });
  const monthLabel = new Intl.DateTimeFormat('en-US', { month: 'short', timeZone: 'UTC' });
  const monthYearLabel = new Intl.DateTimeFormat('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' });
  const loadLabel = new Intl.NumberFormat('en-US', { maximumFractionDigits: 1 });
  const volumeLabel = new Intl.NumberFormat('en-US', { maximumFractionDigits: 0 });
  const toDate = key => new Date(`${key}T00:00:00Z`);
  const lastSession = sessionsByDate.get(sessions.at(-1)?.date);
  const today = new Date();
  const lastWorkout = lastSession
    ? toDate(lastSession.date)
    : new Date(Date.UTC(today.getFullYear(), today.getMonth(), today.getDate()));
  const addDays = (day, offset) => new Date(day.getTime() + offset * 86400000);
  const monthStart = offset => new Date(Date.UTC(lastWorkout.getUTCFullYear(), lastWorkout.getUTCMonth() + offset, 1));
  const byStrength = ([weightA, repsA], [weightB, repsB]) => weightB - weightA || repsB - repsA;

  function periodOf(start, end, workouts, monthly = false) {
    const sets = workouts.flatMap(session => session.sets);
    return {
      start, end, workouts, setCount: sets.length,
      label: monthly ? monthLabel.format(start) : shortDateLabel.format(start),
      detail: monthly ? monthYearLabel.format(start) : dateLabel.formatRange(start, addDays(end, -1)),
      volume: sets.reduce((total, [weight, reps]) => total + weight * reps, 0),
      strength: sets.sort(byStrength)[0],
    };
  }
  const sessionsIn = (start, end) => sessions.filter(session => {
    const loggedOn = toDate(session.date);
    return loggedOn >= start && loggedOn < end;
  });

  // The month the Month view shows: the month of your last session, stepped back monthOffset months, only to
  // months with a session; the earliest it can go is the month of your first session.
  let monthOffset = 0;
  const monthIndex = date => date.getUTCFullYear() * 12 + date.getUTCMonth();
  // The months with a session, as offsets from the last session's month (0): the steps skip the empty ones.
  const loggedMonths = [...new Set(sessions.map(session => monthIndex(toDate(session.date)) - monthIndex(lastWorkout)))];
  const shownMonth = () => window.weeklySets.shiftMonth(lastWorkout.getUTCFullYear(), lastWorkout.getUTCMonth() + 1, monthOffset);

  function buildPeriods(range) {
    // Month: the calendar month of your last session, Monday-to-Sunday weeks, the first and last cut at the month's edges.
    // monthOffset steps back from that month, to each month with a session in turn (added 2026-12-05).
    if (range === 'month' && window.weeklySets) {
      const { year, month } = shownMonth();
      return window.weeklySets.monthWeeks(year, month)
        .map(({ start, end }) => periodOf(toDate(start), toDate(end), sessionsIn(toDate(start), toDate(end))));
    }
    const monthly = range === 'year';
    const count = { week: 7, month: 4, year: 12 }[range];
    const span = range === 'week' ? 1 : 7;

    return Array.from({ length: count }, (_, index) => {
      const offset = index - count + 1;
      const start = monthly ? monthStart(offset) : addDays(lastWorkout, 1 + (offset - 1) * span);
      const end = monthly ? monthStart(offset + 1) : addDays(start, span);
      return periodOf(start, end, sessionsIn(start, end), monthly);
    });
  }

  history.innerHTML = `
    <div class="history-heading">
      <h2 id="history-title">Exercise history</h2>
      ${showingSamples ? '<span class="history-sample">Sample data</span>' : ''}
    </div>
    <button class="history-last-session" type="button" aria-controls="history-day"${lastSession ? '' : ' hidden'}>
      <span><strong>${lastSession?.workoutCount > 1 ? 'Last training day' : 'Last session'}</strong><span class="history-last-date"></span></span>
      <span class="history-last-stats"></span>
      <span class="history-row-arrow" aria-hidden="true">›</span>
    </button>
    <div class="history-controls">
      <div class="history-period" role="group" aria-label="History view">
        <button type="button" aria-pressed="true" aria-controls="history-trends">Trends</button>
        <button type="button" aria-pressed="false" aria-controls="history-day">By day</button>
      </div>
      <label class="history-unit-label" for="history-unit">
        <span class="history-sr-only">Weight unit</span>
        <select id="history-unit">
          <option value="lb">lb</option>
          <option value="kg">kg</option>
        </select>
      </label>
    </div>
    <div id="history-trends">
      <div class="history-trend-controls">
        <label for="history-metric"><span class="history-sr-only">Trend metric</span>
          <select id="history-metric"><option value="volume">Volume</option><option value="strength">Strength</option></select>
        </label>
        <div class="history-range" role="group" aria-label="Trend time range">
          <button type="button" data-range="week" aria-pressed="false">Week</button>
          <button type="button" data-range="month" aria-pressed="false">Month</button>
          <button type="button" data-range="year" aria-pressed="true">Year</button>
        </div>
      </div>
      <div class="history-month-step" hidden>
        <button type="button" data-month-step="-1" aria-label="Previous month"><span aria-hidden="true">‹</span></button>
        <p class="history-month-name" aria-live="polite"></p>
        <button type="button" data-month-step="1" aria-label="Next month"><span aria-hidden="true">›</span></button>
      </div>
      <div class="history-shown">
      <div class="history-chart-heading">
        <div><h3></h3><p class="history-chart-note"></p></div>
        <p class="history-highlight" aria-live="polite"></p>
      </div>
      <div class="history-chart"${lastSession ? '' : ' hidden'}></div>
      <p id="history-chart-hint" tabindex="-1"${lastSession ? '' : ' hidden'}>Tap a bar, or a period under Chart values, to see its workouts.</p>
      <section id="history-period-workouts" class="history-drill" aria-labelledby="history-drill-title" hidden>
        <div class="history-drill-heading">
          <h3 id="history-drill-title" tabindex="-1"></h3>
          <button class="history-drill-close" type="button" aria-label="Done with workouts for this period">Done</button>
        </div>
        <ul class="history-workouts"></ul>
        <p class="history-empty" hidden>No workouts logged in this period.</p>
      </section>
      <details class="history-volume-values"${lastSession ? '' : ' hidden'}>
        <summary>Chart values</summary>
        <table class="history-table">
          <caption class="history-sr-only"></caption>
          <thead><tr><th scope="col">Period</th><th scope="col" class="history-volume-header"></th></tr></thead>
          <tbody></tbody>
        </table>
      </details>
      </div>
    </div>
    <div id="history-day" hidden>
      <div class="history-date-controls"${lastSession ? '' : ' hidden'}>
        <label for="history-date">Workout date</label>
        <select id="history-date"></select>
      </div>
      <ol class="history-sets" role="list"></ol>
      ${lastSession ? '' : '<p class="history-empty">No workouts recorded for this exercise.</p>'}
    </div>`;

  const trends = history.querySelector('#history-trends');
  const day = history.querySelector('#history-day');
  const date = history.querySelector('#history-date');
  const setsGrid = day.querySelector('.history-sets');
  const unit = history.querySelector('#history-unit');
  const metric = history.querySelector('#history-metric');
  const chart = history.querySelector('.history-chart');
  const chartHint = history.querySelector('#history-chart-hint');
  const valuesBody = history.querySelector('.history-volume-values tbody');
  const drill = history.querySelector('#history-period-workouts');
  const drillTitle = drill.querySelector('h3');
  const workoutList = drill.querySelector('.history-workouts');
  const latest = history.querySelector('.history-last-session');
  const switches = history.querySelectorAll('.history-period button');
  const rangeButtons = history.querySelectorAll('.history-range button');
  let range = 'year';
  let periods = buildPeriods(range);
  let selectedPeriod = null;
  let periodTrigger = null;

  for (const workoutDate of [...sessionsByDate.keys()].reverse()) {
    date.add(new Option(dateLabel.format(toDate(workoutDate)), workoutDate));
  }

  function displayWeight(pounds) {
    return unit.value === 'kg' ? pounds * 0.45359237 : pounds;
  }

  // Same bar chart as the homepage (chart.js): vertical axis, hover details,
  // and click / Enter on a bar opens that period's workouts.
  let chartWidth = 0;
  function drawChart() {
    if (!lastSession || !window.WorkoutChart || chart.hidden || trends.hidden) return;
    chartWidth = chart.clientWidth;
    // The chart is drawn anew, so focus on it (a bar opened with Enter, a unit change) is put back on the new one.
    const chartHadFocus = chart.contains(document.activeElement);
    const strengthMode = metric.value === 'strength';
    chart.dataset.metric = strengthMode ? 'strength' : 'weight';
    const grouping = { week: 'by day', month: 'by week', year: 'by month' }[range];
    window.WorkoutChart.render(chart, {
      bars: periods.map(period => ({
        label: period.label,
        long: period.detail,
        value: strengthMode ? (period.strength ? displayWeight(period.strength[0]) : 0) : displayWeight(period.volume),
        details: [
          { label: 'Volume', value: `${volumeLabel.format(displayWeight(period.volume))} ${unit.value}` },
          { label: 'Heaviest set', value: period.strength ? formatStrength(period.strength) : '—' },
          { label: 'Workouts', value: String(period.workouts.length) },
          { label: 'Sets', value: String(period.setCount) },
        ],
      })),
      unit: unit.value,
      ariaLabel: `${strengthMode ? 'Heaviest sets' : 'Total training volume'} ${grouping} in ${unit.value}.`,
      emptyText: 'No workouts logged in this range',
      selected: selectedPeriod,
      onSelect: index => openPeriod(index, chartHint),
    });
    if (chartHadFocus && !chart.contains(document.activeElement)) chart.querySelector('[tabindex="0"]')?.focus({ preventScroll: true });
  }

  function updateDay() {
    const session = sessionsByDate.get(date.value);
    if (!session) return;
    setsGrid.setAttribute('aria-label', `Sets logged on ${dateLabel.format(toDate(session.date))}`);
    setsGrid.innerHTML = session.sets.map(([weight, reps], index) => `
      <li${session.sets[index].best ? ' class="history-set-best"' : ''}>
        <span>Set ${index + 1}</span>
        <strong>${loadLabel.format(displayWeight(weight))} <span>${unit.value}</span></strong>
        <span>${reps} ${reps === 1 ? 'rep' : 'reps'}</span>${session.sets[index].best ? '<small>New best</small>' : ''}
      </li>`).join('');
  }

  function formatStrength([weight, reps]) {
    return `${loadLabel.format(displayWeight(weight))} ${unit.value} × ${reps}`;
  }

  function sessionSummary(session) {
    const topSet = [...session.sets].sort(byStrength)[0];
    const setCount = session.sets.length === 1 ? '1 set' : `${session.sets.length} sets`;
    return `${setCount} · ${formatStrength(topSet)} top set`;
  }

  function updateLastSession() {
    if (!lastSession) return;
    latest.querySelector('.history-last-date').textContent = shortDateLabel.format(lastWorkout);
    const count = lastSession.workoutCount > 1 ? `${lastSession.workoutCount} workouts · ` : '';
    latest.querySelector('.history-last-stats').textContent = count + sessionSummary(lastSession);
  }

  function workoutRow(session) {
    const id = !showingSamples && session.id;
    const item = document.createElement('li');
    const row = document.createElement(id ? 'a' : 'button');
    if (id) {
      row.href = 'workout.html?summary=' + encodeURIComponent(id);
    } else {
      row.type = 'button';
      row.dataset.workout = session.date;
      row.setAttribute('aria-controls', 'history-day');
    }

    const title = document.createElement('span');
    title.className = 'history-workout-title';
    const name = document.createElement('strong');
    const formattedDate = dateLabel.format(toDate(session.date));
    name.textContent = session.name || formattedDate;
    title.append(name);
    if (session.name) {
      const workoutDate = document.createElement('time');
      workoutDate.dateTime = session.date;
      workoutDate.textContent = formattedDate;
      title.append(workoutDate);
    }

    const stats = document.createElement('span');
    stats.className = 'history-workout-stats';
    stats.textContent = sessionSummary(session);
    const arrow = document.createElement('span');
    arrow.className = 'history-row-arrow';
    arrow.setAttribute('aria-hidden', 'true');
    arrow.textContent = '›';
    row.append(title, stats, arrow);
    item.append(row);
    return item;
  }

  function updatePeriodWorkouts() {
    drill.hidden = selectedPeriod === null;
    for (const button of valuesBody.querySelectorAll('button')) {
      button.setAttribute('aria-expanded', String(Number(button.dataset.period) === selectedPeriod));
    }
    if (drill.hidden) return;

    const period = periods[selectedPeriod];
    drillTitle.textContent = period.detail;
    drill.querySelector('.history-empty').hidden = period.workouts.length > 0;
    workoutList.hidden = period.workouts.length === 0;
    workoutList.replaceChildren(...[...period.workouts].reverse().map(workoutRow));
  }

  // A period's workouts open under the chart and close again; what is below glides.
  const unfold = draw => (window.pageMotion ? pageMotion.shift(history, draw, { items: ':scope > *, .history-shown, .history-shown > *, .history-workouts > li' }) : draw());
  const openPeriod = (index, trigger) => unfold(() => showPeriod(index, trigger));
  function showPeriod(index, trigger) {
    if (!periods[index]) return;
    selectedPeriod = index;
    periodTrigger = trigger;
    updatePeriodWorkouts();
    drawChart();
    if (trigger === chartHint) drillTitle.scrollIntoView({ block: 'nearest' });
    else drillTitle.focus();
  }

  function updateTrends() {
    const strengthMode = metric.value === 'strength';
    const grouping = { week: 'by day', month: 'by week', year: 'by month' }[range];
    // A calendar month shows all of it; the other ranges end on your last session.
    const calendarMonth = range === 'month' && Boolean(window.weeklySets);
    const dateRange = dateLabel.formatRange(periods[0].start, calendarMonth ? addDays(periods.at(-1).end, -1) : lastWorkout);
    const title = strengthMode ? 'Heaviest sets' : 'Total training volume';
    const description = strengthMode ? `Heaviest logged weight ${grouping} (${unit.value}).` : `Weight × reps, summed ${grouping} (${unit.value}).`;
    const rangeTotal = periods.reduce((total, period) => total + period.volume, 0);
    const best = periods.flatMap(period => period.strength ? [period.strength] : []).sort(byStrength)[0];
    const highlight = strengthMode
      ? (best ? formatStrength(best) : '—')
      : `${volumeLabel.format(displayWeight(rangeTotal))} ${unit.value}`;
    const highlightLabel = strengthMode ? 'Heaviest in range' : 'Total for range';

    trends.querySelector('h3').textContent = title;
    if (!lastSession) {
      trends.querySelector('.history-chart-note').textContent = `${dateRange} · No workouts recorded for this exercise.`;
      return;
    }
    trends.querySelector('.history-chart-note').textContent = `${dateRange} · ${description}`;
    trends.querySelector('.history-highlight').innerHTML = `<strong>${highlight}</strong><span>${highlightLabel}</span>`;
    trends.querySelector('caption').textContent = `${title} ${grouping}, ${dateRange}`;
    trends.querySelector('.history-volume-header').textContent = strengthMode ? 'Heaviest set' : `Volume (${unit.value})`;
    // The table is written anew: a period button that had focus gets it back.
    const focusedPeriod = valuesBody.contains(document.activeElement) ? document.activeElement.dataset.period : undefined;
    valuesBody.innerHTML = periods.map((period, index) => {
      const value = strengthMode
        ? (period.strength ? formatStrength(period.strength) : '—')
        : volumeLabel.format(displayWeight(period.volume));
      return `<tr><th scope="row"><button type="button" data-period="${index}" aria-controls="history-period-workouts">${period.detail}</button></th><td>${value}</td></tr>`;
    }).join('');
    if (focusedPeriod !== undefined) valuesBody.querySelector(`[data-period="${focusedPeriod}"]`)?.focus({ preventScroll: true });
    chart.setAttribute('aria-label', `${title} ${grouping} in ${unit.value}, ${dateRange}`);
    updatePeriodWorkouts();
    drawChart();
  }

  // Previous and next month, under the range buttons, while Month shows calendar months with something logged.
  const monthStep = history.querySelector('.history-month-step');
  function updateMonthStep() {
    monthStep.hidden = !(range === 'month' && window.weeklySets && lastSession);
    if (monthStep.hidden) return;
    const { year, month } = shownMonth();
    monthStep.querySelector('.history-month-name').textContent = monthYearLabel.format(new Date(Date.UTC(year, month - 1, 1)));
    // With every session in one month there is nowhere to step: the buttons go and the month's name stays.
    const single = loggedMonths.length < 2;
    for (const button of monthStep.querySelectorAll('[data-month-step]')) {
      button.hidden = single;
      button.disabled = window.weeklySets.stepMonth(loggedMonths, monthOffset, Number(button.dataset.monthStep)) === null;
    }
  }
  for (const button of monthStep.querySelectorAll('[data-month-step]')) {
    button.addEventListener('click', () => {
      const step = Number(button.dataset.monthStep);
      monthOffset = window.weeklySets.stepMonth(loggedMonths, monthOffset, step) ?? monthOffset;
      periods = buildPeriods(range);
      selectedPeriod = null;
      periodTrigger = null;
      updateMonthStep();
      glide(trends.querySelector('.history-shown'), updateTrends, step > 0);
      // At the first or last month the button turns off, so the focus goes to the other one.
      if (button.disabled) monthStep.querySelector(`[data-month-step="${-step}"]`).focus();
    });
  }

  const glide = (box, draw, forward, options) => (window.pageMotion ? pageMotion.slide(box, draw, forward, options) : draw());   // app-navigation.js
  function switchHistoryView(viewId) {
    const [from, to] = trends.hidden ? [day, trends] : [trends, day];
    if (to.id === viewId) glide(from, () => showView(viewId), to === day, { to, frame: from.parentElement });
    else showView(viewId);
  }
  function showView(viewId) {
    for (const option of switches) option.setAttribute('aria-pressed', String(option.getAttribute('aria-controls') === viewId));
    trends.hidden = viewId !== trends.id;
    day.hidden = !trends.hidden;
    if (!trends.hidden) drawChart();
  }

  function openDay(workoutDate) {
    switchHistoryView(day.id);
    date.value = workoutDate;
    updateDay();
    date.focus();
  }

  for (const button of switches) {
    button.addEventListener('click', () => switchHistoryView(button.getAttribute('aria-controls')));
  }

  for (const button of rangeButtons) {
    button.addEventListener('click', () => {
      const order = [...rangeButtons].map(option => option.dataset.range);
      const forward = order.indexOf(button.dataset.range) > order.indexOf(range);
      const draw = () => {
        range = button.dataset.range;
        monthOffset = 0;
        periods = buildPeriods(range);
        updateMonthStep();
        selectedPeriod = null;
        periodTrigger = null;
        for (const option of rangeButtons) option.setAttribute('aria-pressed', String(option === button));
        updateTrends();
      };
      if (button.dataset.range === range) draw(); else glide(trends.querySelector('.history-shown'), draw, forward, { soft: true });
    });
  }

  date.addEventListener('change', () => glide(setsGrid, updateDay, true, { soft: true }));
  metric.addEventListener('change', () => glide(trends.querySelector('.history-shown'), updateTrends, metric.value === 'strength', { soft: true }));
  unit.addEventListener('change', () => {
    window.pageMotion?.pop(latest);
    glide(trends.hidden ? day : trends.querySelector('.history-shown'), () => { updateLastSession(); updateDay(); updateTrends(); }, unit.value === 'kg', { soft: true });
  });

  if (lastSession) latest.addEventListener('click', () => openDay(lastSession.date));
  valuesBody.addEventListener('click', event => {
    const button = event.target.closest('button[data-period]');
    if (button) openPeriod(Number(button.dataset.period), button);
  });
  workoutList.addEventListener('click', event => {
    const button = event.target.closest('button[data-workout]');
    if (button) openDay(button.dataset.workout);
  });
  drill.querySelector('.history-drill-close').addEventListener('click', () => {
    selectedPeriod = null;
    unfold(() => { updatePeriodWorkouts(); drawChart(); });
    (periodTrigger?.isConnected ? periodTrigger : chartHint).focus();
    periodTrigger = null;
  });

  new ResizeObserver(() => { if (chart.clientWidth !== chartWidth) drawChart(); }).observe(chart);
  updateLastSession();
  updateDay();
  updateTrends();
  // Arriving by link, the browser scrolled to #history before this section was filled in, so it fell
  // short; land on it now. On reload or Back, leave the restored scroll position alone.
  if (location.hash === '#history' && performance.getEntriesByType('navigation')[0]?.type === 'navigate') history.scrollIntoView();
})();
