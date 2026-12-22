// The Progress tab's Body section (history.html?view=body; the Nutrition tab's Body view until 2026-12-09, which gave it
// window.foodTab; progress-body-ui.js gives it now). 2d, first commit: your weigh-ins and their smoothed trend on a line chart, the weekly
// change and the goal date once there is enough data (D16, D17), a goal weight, body fat with lean and fat mass, and body
// measurements. Since 2026-12-05 (D73): lean and fat mass as chart lines, and a goal set as a body fat. Photos and their
// ZIP export (2d, second commit) are nutrition-photos.js's card, placed last in this view.
// Spec: "Nutrition - Weight Tracking" in the vault one level up. The arithmetic is nutritionData's (weightReport,
// bodyFatReport, measureReport, goalGuard ...). Weigh-ins stay where Home keeps them: they are read and written only
// through workoutStorage (readBodyweight, saveBodyweight, removeBodyweight), so Home and the backup stay the one source.
// Measurements and body fat are in the food log's measurements store (no tombstones, D9); the goal is settings.goal.
// Every typed or stored text is put on screen with textContent (D31).
(() => {
  'use strict';

  const D = window.nutritionData;
  const S = window.nutritionStorage;
  const F = window.foodTab;
  const WS = window.workoutStorage;
  const box = document.querySelector('[data-progress]');
  if (!D || !S || !F || !box) return;
  const { h, put } = F;
  const P = D.progressSettings;

  // range: the weight chart's span. more: "More measurements" open.
  // fatGoal: settings.fatGoal, the goal as a body fat (D73, 2026-12-05), beside the weight goal.
  const state = { range: 'quarter', measurements: [], goal: null, fatGoal: null, target: null, profile: null, today: D.dayKey(), more: false, status: '', loaded: false };

  const weighIns = () => F.weighIns();
  const unitNow = () => F.unitNow();
  const bodyFatOf = list => list.filter(m => m.site === D.bodyFatSite);
  const weighInText = w => `${D.round1(w.weight).toLocaleString('en-US', { maximumFractionDigits: 1 })} ${w.unit}`;
  const sexNow = () => (D.sexes.includes(state.profile?.sex) ? state.profile.sex : D.sexes.includes(state.target?.inputs?.sex) ? state.target.inputs.sex : null);

  // ---------- loading ----------
  let ticket = 0;
  async function open() {
    const mine = ++ticket;
    state.today = D.dayKey();
    if (!state.loaded) put(box, h('p', { class: 'note', text: 'Reading your progress…' }));
    window.foodPhotos?.refresh();
    const failed = text => put(box, h('p', { class: 'food-message', role: 'status', 'data-progress-failed': true, text }));
    // A database that neither opens nor fails (another tab holding it, a browser fault): said after a while. If it answers
    // later, the cards replace this.
    const slow = state.loaded ? 0 : setTimeout(() => { if (mine === ticket) failed('Your progress is taking too long to open. Close other tabs with this app, then reload the page. Your weigh-ins are not affected.'); }, 8000);
    try {
      const [measurements, goal, target, profile, fatGoal] = await Promise.all([S.allMeasurements(), S.readSetting('goal'), S.targetFor(state.today, { count: false }), S.readSetting('profile'),
        S.readSetting('fatGoal')]);
      if (mine !== ticket) return;
      Object.assign(state, { measurements, goal: D.checkGoal(goal) ? goal : null, fatGoal: D.checkFatGoal(fatGoal) ? fatGoal : null, target,
        profile: profile && typeof profile === 'object' ? profile : null, loaded: true });
      render();
    } catch (error) {
      if (mine !== ticket) return;
      console.warn('Progress could not be read.', error);
      failed('Your progress could not be read in this browser. Reload the page to try again. Your weigh-ins are not affected.');
    } finally {
      clearTimeout(slow);
    }
  }
  // A weigh-in saved on Home in another tab, or after the phone wakes: draw again from what is stored.
  window.addEventListener('storage', event => { if (!box.hidden && (event.key === null || event.key === 'workout-optimizer:bodyweight' || event.key === 'workout-optimizer:weight-unit')) open(); });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && !box.hidden) open(); });
  window.addEventListener('pageshow', event => { if (event.persisted && !box.hidden) open(); });
  let resizeTimer = 0;
  let lastWidth = window.innerWidth;
  window.addEventListener('resize', () => {
    if (box.hidden || window.innerWidth === lastWidth) return;
    lastWidth = window.innerWidth;
    clearTimeout(resizeTimer);
    resizeTimer = setTimeout(drawCharts, 150);
  });

  // ---------- charts ----------
  // Charts are drawn once their box is on the page (they size to it), and again when it changes width.
  let charts = [];
  const chartBox = (draw, label) => { const node = h('div', { class: 'progress-chart', 'data-chart': label }); charts.push({ node, draw }); return node; };
  function drawCharts() {
    for (const chart of charts) if (chart.node.isConnected && chart.node.offsetParent !== null) chart.draw(chart.node);
  }
  const fmt1 = n => D.round1(n).toLocaleString('en-US', { maximumFractionDigits: 1 });

  // How a card works inside, closed under its one line (UX run U2, 2026-12-19). It stays open across redraws.
  // name: the card's, added to the summary's spoken name, so the disclosures can be told apart in a list.
  function how(key, name, ...lines) {
    const shown = lines.filter(Boolean);
    return shown.length ? h('details', { class: 'progress-more', 'data-how': key, open: box.querySelector(`[data-how="${key}"]`)?.open || null },
      h('summary', { 'aria-label': `How this works: ${name}`, text: 'How this works' }), shown.map(line => (typeof line === 'string' ? h('p', { class: 'note', text: line }) : line))) : null;
  }

  // ---------- the weight card ----------
  function weightCard() {
    const unit = unitNow();
    const report = D.weightReport({ weighIns: weighIns(), today: state.today, unit, goal: state.goal, target: state.target });
    const parts = [h('div', { class: 'progress-head' }, h('h2', { id: 'progress-weight', text: 'Weight' }))];
    if (report.count) {
      const latest = report.latest;
      // Over 7 days old, the trend is "as of" its date (review 2026-12-03, optional 7).
      const label = `${report.showTrend ? 'trend' : 'latest weigh-in'}${report.asOf ? `, as of ${report.asOf}` : ''}`;
      parts.push(h('p', { class: 'progress-big', 'data-weight-headline': true },
        h('span', { text: D.weightText(report.showTrend ? report.trendKg : latest.value, unit) }),
        h('small', { 'data-weight-as-of': report.asOf ? true : null, text: label })));
      const lines = [report.rate, report.since].filter(Boolean);
      if (lines.length) parts.push(h('p', { class: 'progress-line', 'data-weight-rate': report.rate ? 'weekly' : 'since', text: lines[0] }));
      parts.push(h('p', { class: 'note', text: `Latest weigh-in: ${weighInText(latest)} on ${D.dayDate(latest.day, state.today)}.` }));
      if (!report.showTrend) parts.push(h('p', { class: 'note', 'data-trend-wait': true, text: `Your trend starts at ${P.lineFrom} weigh-ins. You have ${report.count}.` }));
      else if (report.wait) parts.push(h('p', { class: 'note', 'data-rule-wait': true, text: report.wait }));
      if (report.future) parts.push(h('p', { class: 'note', 'data-weigh-in-future': true, text: `${report.future === 1 ? '1 weigh-in is' : `${report.future} weigh-ins are`} dated after today, so not shown yet.` }));
    } else {
      parts.push(h('p', { class: 'note', text: 'Add your first weigh-in. Your trend starts at three.' }));
    }
    parts.push(weighInForm(unit));
    if (report.count) {
      parts.push(rangeSwitch());
      parts.push(chartBox(node => weightChart(node, report, unit), 'weight'));
      parts.push(h('div', { class: 'progress-actions' },
        h('button', { class: 'button', type: 'button', 'data-weigh-ins': true, text: `All weigh-ins (${report.count})`, onclick: showWeighIns })));
    }
    return { node: h('section', { class: 'progress-card', 'aria-labelledby': 'progress-weight', 'data-card': 'weight' }, parts), report };
  }

  function weightChart(node, report, unit) {
    const from = D.rangeStart(state.range, state.today);
    const inRange = point => !from || point.day >= from;
    const shown = report.series.filter(inRange);
    const value = kg => D.round1(D.weightIn(kg, unit));
    WorkoutChart.renderLine(node, {
      points: shown.map(point => ({ day: point.day, value: value(point.value), long: D.dayDate(point.day, state.today),
        details: [{ label: 'Weigh-in', value: weighInText(point) }, ...(report.showTrend ? [{ label: 'Trend', value: D.weightText(point.trend, unit) }] : [])] })),
      trend: report.showTrend ? shown.map(point => ({ day: point.day, value: value(point.trend) })) : null,
      unit, format: fmt1, from: from && from > report.series[0].day ? from : report.series[0].day, to: state.today, height: 200, breakDays: P.chartBreakDays,
      // No weigh-in in the range (a long break): the axis still sits around your latest trend, not at 0 to 1.
      ...(shown.length ? {} : { min: value(report.trendKg) - 1, max: value(report.trendKg) + 1 }),
      ariaLabel: `Weight, ${P.ranges.find(range => range.key === state.range).name.toLowerCase()}: ${shown.length} weigh-ins${report.showTrend ? `, trend ${D.weightText(report.trendKg, unit)}` : ''}.`,
      emptyText: 'No weigh-ins in this range',
    });
  }

  function rangeSwitch() {
    const group = h('div', { class: 'range-switch', role: 'group', 'aria-label': 'Chart range' });
    const draw = () => put(group, P.ranges.map(range => h('button', { class: 'button', type: 'button', 'data-range': range.key, 'aria-pressed': String(range.key === state.range), text: range.name,
      onclick: () => {
        const keys = P.ranges.map(each => each.key);
        const forward = keys.indexOf(range.key) > keys.indexOf(state.range);
        if (range.key === state.range) return;
        state.range = range.key;
        draw();
        const chart = box.querySelector('[data-chart="weight"]');
        if (window.pageMotion) pageMotion.slide(chart, drawCharts, forward, { soft: true, frame: null }); else drawCharts();
      } })));
    draw();
    return group;
  }

  // The weigh-in form (the same as Home's, at the top of Progress): your weight in the app's unit (D6), and the date.
  let weighing = false;
  function weighInForm(unit) {
    const weight = F.numberInput('', 'decimal', { id: 'progress-weight-input', 'data-weigh-in': true, placeholder: unit === 'lb' ? '180.5' : '81.5' });
    const date = h('input', { type: 'date', id: 'progress-weight-date', max: state.today, value: state.today, 'data-weigh-in-date': true });
    const error = h('span', { class: 'field-error', id: 'progress-weight-error', hidden: true });
    const status = h('p', { class: 'note progress-status', role: 'status', 'data-weigh-in-status': true, text: state.status });
    state.status = '';
    const submit = async event => {
      event.preventDefault();
      if (weighing) return;
      const read = D.readWeight(weight.value, unit);
      const day = date.value;
      const fail = text => { error.textContent = text; error.hidden = false; weight.setAttribute('aria-invalid', 'true'); weight.setAttribute('aria-describedby', error.id); weight.focus(); };
      if (!read.ok) return fail(read.error);
      if (!D.isDay(day) || day > state.today) return fail('Pick a date up to today.');
      weighing = true;
      try {
        const existing = weighIns().find(entry => entry.date === day);
        const saved = await WS.saveBodyweight({ date: day, weight: read.value, unit });
        state.status = `${existing ? 'Changed' : 'Saved'}: ${weighInText(saved)} on ${D.dayDate(saved.date, state.today)}.`;
        render();
        // The number that changed confirms the save (P1): the shared .just-changed pulse in styles.css (track D1), still
        // under reduced motion.
        document.querySelector('[data-weight-headline] span')?.classList.add('just-changed');
        document.querySelector('#progress-weight-input')?.focus();
        // A day's weigh-in replaced from this form can be put back (review 2026-12-03, optional 10).
        if (existing) F.toast(`Replaced ${weighInText(existing)} on ${D.dayDate(existing.date, state.today)}.`, async () => { await WS.saveBodyweight(existing); state.status = ''; await open(); });
      } catch (problem) {
        console.warn(problem);
        fail(problem instanceof RangeError ? problem.message : 'It could not be saved in this browser.');
      } finally {
        weighing = false;
      }
    };
    weight.addEventListener('input', () => { error.hidden = true; weight.removeAttribute('aria-invalid'); weight.removeAttribute('aria-describedby'); });
    return h('form', { class: 'progress-form', novalidate: true, 'data-weigh-in-form': true, onsubmit: submit },
      h('div', { class: 'progress-form-fields' },
        h('label', { class: 'field', for: weight.id }, h('span', { text: `Weight in ${unit}` }), weight, error),
        h('label', { class: 'field', for: date.id }, h('span', { text: 'Date' }), date)),
      h('button', { class: 'button button-primary big', type: 'submit', 'data-save-weigh-in': true, text: 'Save weight' }),
      status);
  }

  // ---------- lists and edits in the sheet ----------
  // A list of readings, newest first; a row opens its edit.
  function showList(title, rows, empty) {
    F.show(F.top(title, null, ''),
      rows.length ? h('ul', { class: 'picks', 'data-progress-list': true }, rows.map(row => h('li', {}, h('button', { class: 'row', type: 'button', 'aria-label': `${row.text}, ${row.sub}. Edit`, onclick: row.open },
        h('span', { class: 'row-main' }, h('span', { class: 'row-name', text: row.text }), h('span', { class: 'row-sub', text: row.sub })),
        h('span', { class: 'row-go', 'aria-hidden': 'true', text: '›' })))))
        : h('p', { class: 'note', text: empty }));
  }
  const after = async (text, undo = null) => {
    await F.closeSheet({ final: true });
    await open();
    F.toast(text, undo ? async () => { await undo(); await open(); } : null);
  };
  // Puts back what a change of measurements replaced (its before map), in one transaction.
  const undoChange = before => S.changeMeasurements({ remove: Object.keys(before).filter(id => !before[id]), put: Object.values(before).filter(Boolean) });

  function showWeighIns() {
    F.begin();
    showList('Your weigh-ins', [...weighIns()].reverse().map(entry => ({ text: weighInText(entry), sub: D.dayDate(entry.date, state.today), open: () => editWeighIn(entry) })), 'No weigh-ins yet.');
  }
  function editWeighIn(entry) {
    const input = F.numberInput(String(entry.weight), 'decimal', { 'data-edit-weight': true });
    const fieldNode = F.field(`Weight in ${entry.unit}`, input);
    const error = fieldNode.querySelector('.field-error');
    const save = async () => {
      const read = D.readWeight(input.value, entry.unit);
      if (!read.ok) { error.textContent = read.error; error.hidden = false; input.setAttribute('aria-invalid', 'true'); input.focus(); return; }
      try {
        await WS.saveBodyweight({ date: entry.date, weight: read.value, unit: entry.unit });
      } catch (problem) { console.warn(problem); F.saveFailed(); return; }
      await after(`Saved ${read.value} ${entry.unit} on ${D.dayDate(entry.date, state.today)}.`, () => WS.saveBodyweight(entry));
    };
    const remove = async () => {
      try {
        await WS.removeBodyweight(entry.date);
      } catch (problem) { console.warn(problem); F.saveFailed(); return; }
      await after(`Deleted the weigh-in on ${D.dayDate(entry.date, state.today)}.`, () => WS.saveBodyweight(entry));
    };
    F.show(F.top(D.dayDate(entry.date, state.today), showWeighIns, 'Weigh-in'), fieldNode,
      h('p', { class: 'note', text: 'Also shown on the Nutrition tab.' }),
      F.actions(F.action('Save', 'data-save', save), F.action('Delete', 'data-delete', remove, 'button-danger')));
  }

  // ---------- the goal card ----------
  function goalCard(report, fat) {
    const unit = unitNow();
    const parts = [h('div', { class: 'progress-head' }, h('h2', { id: 'progress-goal', text: 'Goal weight' }))];
    const goalKg = D.goalKgOf(state.goal);
    const inside = [];   // under How this works
    if (goalKg !== null) {
      // In the app's unit, as "to go" is (optional 12); the goal itself keeps the unit it was set in.
      parts.push(h('p', { class: 'progress-big', 'data-goal-headline': true }, h('span', { text: D.weightText(goalKg, unit) }),
        h('small', { text: `set ${D.dayDate(state.goal.setOn, state.today)}` })));
      if (report.count) {
        parts.push(h('p', { class: 'progress-line', 'data-goal-left': report.past ? 'past' : report.atGoal ? 'at' : 'to-go', text: report.left }));
        if (report.datesWait) parts.push(h('p', { class: 'note', 'data-goal-date': 'stale', text: report.datesWait }));
        else if (report.projectionText && report.projection.kind !== 'atGoal') parts.push(h('p', { class: 'note', 'data-goal-date': report.projection.kind, text: report.projectionText }));
        else if (!report.past && !report.atGoal && !report.ready) inside.push(h('p', { class: 'note', 'data-goal-date': 'wait', text: 'A date at your measured pace shows once there are enough weigh-ins for a weekly change.' }));
        // One date on the card: at your measured pace when there is one, else at the planned pace.
        if (report.planned) (parts.some(part => part.dataset.goalDate) ? inside : parts).push(h('p', { class: 'note', 'data-goal-planned': true, text: report.planned }));
        if (typeof state.goal.startTrendKg === 'number') inside.push(h('p', { class: 'note', 'data-goal-start': true, text: `Your trend was ${D.weightText(state.goal.startTrendKg, unit)} when you set it.` }));
      } else parts.push(h('p', { class: 'note', text: 'Log a weigh-in to see how far you have to go.' }));
    } else {
      parts.push(h('p', { class: 'note', text: 'Set one to see how far you have to go and when you could get there.' }));
    }
    parts.push(h('div', { class: 'progress-actions' },
      h('button', { class: 'button', type: 'button', 'data-goal-open': true, text: goalKg !== null ? 'Change goal' : 'Set a goal weight', onclick: () => { F.begin(); showGoal(report, fat); } })), how('goal', 'Goal weight', ...inside));
    return h('section', { class: 'progress-card', 'aria-labelledby': 'progress-goal', 'data-card': 'goal' }, parts);
  }

  function showGoal(report, fat, typed = null, error = null) {
    const unit = unitNow();
    const goalKg = D.goalKgOf(state.goal);
    // No weigh-in yet: the goal is checked against your weight and lean mass, so it asks for a weigh-in first
    // (review 2026-12-03, optional 3). Clearing a goal stays possible.
    if (!report.count) {
      const clearFirst = async () => clearGoal();
      F.show(F.top(goalKg !== null ? 'Change your goal' : 'Set a goal weight', null, ''),
        h('p', { class: 'note', 'data-goal-needs-weigh-in': true, text: 'Log a weigh-in first, at the top of Body. Your goal is set against your weight.' }),
        goalKg !== null ? F.actions(F.action('Clear goal', 'data-goal-clear', clearFirst, 'button-danger')) : null);
      return;
    }
    const start = typed ?? (goalKg !== null ? String(D.round1(D.weightIn(goalKg, unit))) : '');
    const input = F.numberInput(start, 'decimal', { 'data-goal-input': true });
    const save = async () => {
      const read = D.readWeight(input.value, unit);
      if (!read.ok) return showGoal(report, fat, input.value, read.error);
      const kg = D.kgFrom(read.value, unit);
      // The guard (body fat, not a height-and-weight index): with a body fat logged, a goal that would leave it under
      // the Lose line for your sex, with the lean mass the body-fat card shows held, is refused, with the number.
      const guard = D.goalGuard({ goalKg: kg, weightKg: report.trendKg, bodyFat: fat.count ? fat.percent : null, sex: sexNow(), leanKg: fat.leanKg ?? null });
      if (!guard.ok) return showGoal(report, fat, input.value, `${guard.error} ${D.goalGuardNumber(guard, kg, unit)}`);
      const before = state.goal;
      const goal = D.makeGoal({ weight: read.value, unit, setOn: state.today, startTrendKg: report.count ? report.trendKg : null });
      try {
        await S.saveSetting('goal', goal);
      } catch (problem) { console.warn(problem); F.saveFailed(); return; }
      await after(`Goal set: ${read.value} ${unit}.`, () => S.saveSetting('goal', before));
    };
    const clear = () => clearGoal();
    const fieldNode = F.field(`Goal weight in ${unit}`, input, error);
    F.show(F.top(goalKg !== null ? 'Change your goal' : 'Set a goal weight', null, ''), fieldNode,
      h('p', { class: 'note', text: fat.count ? 'A goal that would take your body fat under the line the app sets targets for is not set.' : 'You can change or clear it at any time.' }),
      F.actions(F.action('Save goal', 'data-goal-save', save), goalKg !== null ? F.action('Clear goal', 'data-goal-clear', clear, 'button-danger') : null));
    if (error) input.focus();
  }

  // Clearing keeps a { cleared: true } marker (D66), with Undo.
  async function clearGoal() {
    const before = state.goal;
    try {
      await S.saveSetting('goal', { cleared: true, setOn: state.today });
    } catch (problem) { console.warn(problem); F.saveFailed(); return; }
    await after('Goal cleared.', () => S.saveSetting('goal', before));
  }

  // ---------- the body-fat card ----------
  const methodName = key => D.bodyFatMethods.find(way => way.key === key)?.name ?? 'Method not given';
  function bodyFatCard(fat, weight) {
    const unit = unitNow();
    const parts = [h('div', { class: 'progress-head' }, h('h2', { id: 'progress-fat', text: 'Body fat' }))];
    if (fat.count) {
      parts.push(h('p', { class: 'progress-big', 'data-fat-headline': true }, h('span', { text: `${fmt1(fat.percent)} %` }),
        h('small', { text: `${fat.showTrend ? 'trend' : 'latest reading'}, ${methodName(fat.method).toLowerCase()}` })));
      if (fat.lean) parts.push(h('p', { class: 'progress-mass', 'data-fat-mass': true }, h('span', { text: fat.lean }), h('span', { text: fat.fat })));
      else parts.push(h('p', { class: 'note', 'data-fat-mass': 'none', text: 'Log a weigh-in within 30 days of your reading to see lean and fat mass.' }));
      if (fat.leanSince) parts.push(h('p', { class: 'progress-line', 'data-lean-since': true, text: fat.leanSince }));
      parts.push(h('p', { class: 'note', text: `Latest reading: ${fmt1(fat.latest.value)} % on ${D.dayDate(fat.latest.day, state.today)}.${fat.weightDay ? ` Weight from your trend on ${D.dayDate(fat.weightDay, state.today)}.` : ''}` }));
      if (fat.others) parts.push(h('p', { class: 'note', 'data-fat-others': true, text: `${fat.others} ${fat.others === 1 ? 'reading' : 'readings'} by another method ${fat.others === 1 ? 'is' : 'are'} not in this line.` }));
      if (fat.series.length) parts.push(chartBox(node => WorkoutChart.renderLine(node, {
        points: fat.series.map(point => ({ day: point.day, value: point.value, long: D.dayDate(point.day, state.today),
          details: [{ label: 'Reading', value: `${fmt1(point.value)} %` }, ...(fat.showTrend ? [{ label: 'Trend', value: `${fmt1(point.trend)} %` }] : [])] })),
        trend: fat.showTrend ? fat.series.map(point => ({ day: point.day, value: point.trend })) : null,
        unit: '%', format: fmt1, to: state.today, height: 150, breakDays: P.chartBreakDays, ariaLabel: `Body fat by ${methodName(fat.method).toLowerCase()}: ${fat.series.length} readings.`,
      }), 'body-fat'));
    } else {
      parts.push(h('p', { class: 'note', text: 'Log your body fat to see your lean and fat mass.' }));
    }
    const readings = D.bodyFatReadings(state.measurements);
    parts.push(h('div', { class: 'progress-actions' },
      h('button', { class: 'button', type: 'button', 'data-fat-log': true, text: 'Log body fat', onclick: () => { F.begin(); showBodyFat(null); } }),
      readings.length ? h('button', { class: 'button button-link', type: 'button', 'data-fat-list': true, text: `Readings (${readings.length})`, onclick: () => { F.begin(); showFatList(); } }) : null));
    if (fat.count) parts.push(how('fat', 'Body fat', fat.showTrend ? null : `The trend starts at ${P.lineFrom} readings by the same method.`,
      fat.others ? 'Readings by different methods are never mixed in one line.' : null,
      'Your latest reading also fills your targets setup.',
      fat.showMass ? 'Lean and fat mass come from each reading and your weight trend nearest it. Their lines follow your body fat trend, so they run behind the dots.' : null));
    if (fat.showMass) parts.push(massBlock(fat));
    if (fat.count || D.fatGoalOf(state.fatGoal) !== null) parts.push(fatGoalBlock(fat, weight));
    return h('section', { class: 'progress-card', 'aria-labelledby': 'progress-fat', 'data-card': 'body-fat' }, parts);
  }

  // Lean and fat mass as lines (D73, built 2026-12-05): from 3 readings by one method, each with a weigh-in within 30
  // days. Two charts, each around its own values, both with the same span, at least 2 kg (review 2026-12-05, S3): lean
  // mass is several times fat mass, so one axis would flatten both lines, and a kilogram is the same height on both.
  // Dots are worked out from each reading, the line from the body-fat trend, as on the body-fat chart.
  function massBlock(fat) {
    const unit = unitNow();
    // A reading saved with no method (a file can hold one) is just "a reading" (optional 3).
    const method = fat.method ? `${methodName(fat.method).toLowerCase()} ` : '';
    const shown = kg => D.round1(D.weightIn(kg, unit));
    const axes = D.massAxes(fat.mass, unit);
    const chart = (key, name, of, trendOf) => {
      const first = fat.mass[0];
      const last = fat.mass.at(-1);
      // Dated when the line ends before the latest reading (that one has no weigh-in near it), S4.
      const when = last.day === fat.latest.day ? '' : ` on ${D.shortDay(last.day, state.today)}`;
      return [h('p', { class: 'progress-line', 'data-mass-label': key, text: `${name}, ${D.weightText(trendOf(last), unit)}${when}` }),
        chartBox(node => WorkoutChart.renderLine(node, {
          min: axes[key].min, max: axes[key].max,
          points: fat.mass.map(point => ({ day: point.day, value: shown(of(point)), long: D.dayDate(point.day, state.today),
            details: [{ label: name, value: D.weightText(of(point), unit) }, { label: 'Trend', value: D.weightText(trendOf(point), unit) },
              { label: 'Weight used', value: `Trend on ${D.dayDate(point.weightDay, state.today)}` }] })),
          trend: fat.mass.map(point => ({ day: point.day, value: shown(trendOf(point)) })),
          unit, format: fmt1, to: state.today, height: 130, breakDays: P.chartBreakDays,
          ariaLabel: `${name} from ${fat.mass.length} ${method}readings: the line goes from ${D.weightText(trendOf(first), unit)} on ${D.shortDay(first.day, state.today)} to ${D.weightText(trendOf(last), unit)} on ${D.shortDay(last.day, state.today)}.`,
        }), key)];
    };
    return h('div', { class: 'progress-site', role: 'group', 'aria-labelledby': 'progress-mass', 'data-mass': true },
      h('div', { class: 'progress-site-head' }, h('h3', { id: 'progress-mass', text: 'Lean and fat mass' })),
      h('p', { class: 'note', text: 'Dots are your readings. The line is the trend.' }),
      chart('lean', 'Lean mass', point => point.leanKg, point => point.leanTrendKg),
      chart('fat', 'Fat mass', point => point.fatKg, point => point.fatTrendKg));
  }

  // ---------- the body-fat goal (D73, built 2026-12-05) ----------
  // Beside the goal weight, not instead of it: its own setting (settings.fatGoal), set from the body fat this card shows.
  function fatGoalBlock(fat, weight) {
    const inside = [];   // under How this works
    const report = D.fatGoalReport({ goal: state.fatGoal, fat, weight, unit: unitNow(), today: state.today, sex: sexNow() });
    const parts = [h('div', { class: 'progress-site-head' }, h('h3', { id: 'progress-fat-goal', text: 'Body fat goal' }),
      report ? h('span', { class: 'progress-site-value', 'data-fat-goal-value': true, text: `${fmt1(report.percent)} %` }) : null)];
    if (report) {
      if (report.wait) parts.push(h('p', { class: 'note', 'data-fat-goal-left': 'wait', text: report.wait }));
      if (report.left) parts.push(h('p', { class: 'progress-line', 'data-fat-goal-left': report.past ? 'past' : report.atGoal ? 'at' : 'to-go', text: report.left }));
      if (report.underLine) parts.push(h('p', { class: 'note', 'data-fat-goal-under-line': true, text: report.underLine }));
      if (report.weightLine) parts.push(h('p', { class: 'note', 'data-fat-goal-weight': true, text: report.weightLine }));
      if (report.projectionText) parts.push(h('p', { class: 'note', 'data-fat-goal-date': report.projection.kind, text: report.projectionText }));
      else if (report.dateWait) (/^A date shows/.test(report.dateWait) ? inside : parts).push(h('p', { class: 'note', 'data-fat-goal-date': 'wait', text: report.dateWait }));
      if (report.otherMethod) parts.push(h('p', { class: 'note', 'data-fat-goal-method': true, text: report.otherMethod }));
      const start = state.fatGoal.startPercent;
      inside.push(h('p', { class: 'note', 'data-fat-goal-start': true, text: `Set ${D.dayDate(state.fatGoal.setOn, state.today)}${typeof start === 'number' ? `, when your body fat was ${fmt1(start)} %` : ''}.` }));
    } else {
      parts.push(h('p', { class: 'note', text: 'Set one to see how far you have to go and what you would weigh there.' }));
    }
    parts.push(h('div', { class: 'progress-actions' },
      h('button', { class: 'button', type: 'button', 'data-fat-goal-open': true, text: report ? 'Change body fat goal' : 'Set a body fat goal', onclick: () => { F.begin(); showFatGoal(fat); } })), how('fat-goal', 'Body fat goal', ...inside));
    return h('div', { class: 'progress-site', role: 'group', 'aria-labelledby': 'progress-fat-goal', 'data-fat-goal': true }, parts);
  }

  function showFatGoal(fat, typed = null, error = null) {
    const now = D.fatGoalOf(state.fatGoal);
    const title = now !== null ? 'Change your body fat goal' : 'Set a body fat goal';
    // No reading: the goal is set against the body fat shown, so it asks for one first. Clearing stays possible.
    if (!fat.count) {
      F.show(F.top(title, null, ''),
        h('p', { class: 'note', 'data-fat-goal-needs-reading': true, text: 'Log your body fat first. Your goal is set against it.' }),
        now !== null ? F.actions(F.action('Clear goal', 'data-fat-goal-clear', clearFatGoal, 'button-danger')) : null);
      return;
    }
    const input = F.numberInput(typed ?? (now !== null ? String(now) : ''), 'decimal', { 'data-fat-goal-input': true });
    const save = async () => {
      const read = D.readBodyFat(input.value, { blank: 'Type a goal body fat %.' });
      if (!read.ok) return showFatGoal(fat, input.value, read.error);
      const guard = D.fatGoalGuard({ percent: read.value, nowPercent: fat.percent, sex: sexNow() });
      if (!guard.ok) return showFatGoal(fat, input.value, guard.error);
      const before = state.fatGoal;
      const goal = D.makeFatGoal({ percent: read.value, setOn: state.today, startPercent: fat.percent, method: fat.method });
      try {
        await S.saveSetting('fatGoal', goal);
      } catch (problem) { console.warn(problem); F.saveFailed(); return; }
      await after(`Body fat goal set: ${fmt1(read.value)} %.`, () => S.saveSetting('fatGoal', before));
    };
    F.show(F.top(title, null, ''), F.field('Goal body fat %', input, error),
      h('p', { class: 'note', text: `From 3 to 60, with one decimal at most. You are at ${fmt1(fat.percent)} % now (${methodName(fat.method).toLowerCase()}).` }),
      F.actions(F.action('Save goal', 'data-fat-goal-save', save), now !== null ? F.action('Clear goal', 'data-fat-goal-clear', clearFatGoal, 'button-danger') : null));
    if (error) input.focus();
  }

  // Clearing keeps a { cleared: true } marker, as the weight goal (D66), with Undo.
  async function clearFatGoal() {
    const before = state.fatGoal;
    try {
      await S.saveSetting('fatGoal', { cleared: true, setOn: state.today });
    } catch (problem) { console.warn(problem); F.saveFailed(); return; }
    await after('Body fat goal cleared.', () => S.saveSetting('fatGoal', before));
  }
  function showFatList() {
    showList('Body fat readings', [...D.bodyFatReadings(state.measurements)].reverse().map(m => ({ text: `${fmt1(m.value)} %`, sub: `${D.dayDate(m.day, state.today)} · ${methodName(m.method)}`, open: () => showBodyFat(m, showFatList) })), 'No readings yet.');
  }

  // A date field for a reading, up to today.
  const dateField = (value, error) => F.field('Date', h('input', { type: 'date', max: state.today, value, 'data-reading-date': true }), error);

  // Logs or edits one body-fat reading: one per day, 3 to 60 %, with how it was measured.
  function showBodyFat(record, back = null, typed = null, errors = {}) {
    const last = D.latestBodyFat(state.measurements);
    const draft = typed ?? { day: record?.day ?? state.today, value: record ? String(record.value) : '', method: record ? record.method ?? null : last?.method ?? null };
    const valueInput = F.numberInput(draft.value, 'decimal', { 'data-fat-input': true });
    const method = F.choice({ label: 'How it was measured', key: 'method', error: errors.method, get: () => draft.method, set: value => { draft.method = value; },
      options: () => D.bodyFatMethods.map(way => ({ value: way.key, name: way.name })) });
    const dates = dateField(draft.day, errors.day);
    const read = () => ({ ...draft, day: dates.querySelector('input').value, value: valueInput.value });
    const save = async () => {
      const now = read();
      const value = D.readBodyFat(now.value);
      const problems = {};
      if (!value.ok) problems.value = value.error;
      if (!D.isDay(now.day) || now.day > state.today) problems.day = 'Pick a date up to today.';
      if (!now.method) problems.method = 'Pick how it was measured, so readings by different methods are not mixed.';
      if (Object.keys(problems).length) { showBodyFat(record, back, now, problems); body().querySelector('[aria-invalid="true"], [data-choice][aria-invalid] button')?.focus(); return; }
      // More than 10 points from the last reading by the same method: asked once, then a second Save saves it
      // (review 2026-12-03, optional 8). A typo of 45 for 15 is the usual cause.
      const jump = D.bodyFatJump(state.measurements, { value: value.value, method: now.method, id: record?.id ?? null });
      const key = `${value.value}:${now.method}`;
      if (jump && draft.confirmed !== key) {
        showBodyFat(record, back, { ...now, confirmed: key }, { jump: `That is ${fmt1(Math.abs(value.value - jump.value))} points from your last ${methodName(jump.method).toLowerCase()} reading (${fmt1(jump.value)} % on ${D.dayDate(jump.day, state.today)}). Save it anyway? Tap Save again.` });
        return;
      }
      const made = D.makeMeasurement({ day: now.day, site: D.bodyFatSite, value: value.value, unit: '%', method: now.method, now: F.nowIso(), before: record && record.day === now.day ? record : null });
      let before;
      try {
        before = await S.changeMeasurements({ remove: record && record.id !== made.id ? [record.id] : [], put: [made] });
      } catch (problem) { console.warn(problem); F.saveFailed(); return; }
      F.refreshDay();
      await after(`${record ? 'Saved' : 'Logged'} ${fmt1(value.value)} % on ${D.dayDate(now.day, state.today)}.`, () => undoChange(before));
    };
    const remove = async () => {
      let before;
      try {
        before = await S.changeMeasurements({ remove: [record.id] });
      } catch (problem) { console.warn(problem); F.saveFailed(); return; }
      F.refreshDay();
      await after(`Deleted the body fat reading on ${D.dayDate(record.day, state.today)}.`, () => undoChange(before));
    };
    F.show(F.top(record ? 'Edit body fat' : 'Log body fat', back, ''),
      F.field('Body fat %', valueInput, errors.value), h('p', { class: 'note', text: 'From 3 to 60, with one decimal at most. A second reading on the same day replaces the first.' }),
      h('div', { class: 'method-choice' }, method.node), dates,
      F.actions(errors.jump ? h('p', { class: 'hold-note', role: 'status', 'data-fat-jump': true, text: errors.jump }) : null,
        F.action('Save', 'data-fat-save', save), record ? F.action('Delete', 'data-fat-delete', remove, 'button-danger') : null));
  }
  const body = () => document.querySelector('[data-sheet-body]');

  // ---------- the measurements card ----------
  function siteBlock(site) {
    const unit = unitNow();
    const report = D.measureReport(state.measurements, site.key, unit, state.today);
    const id = `progress-site-${site.key}`;
    return h('div', { class: 'progress-site', 'data-site': site.key, role: 'group', 'aria-labelledby': id },
      h('div', { class: 'progress-site-head' }, h('h3', { id, text: site.name }),
        report.count ? h('span', { class: 'progress-site-value', 'data-site-value': true, text: report.latestText }) : null),
      report.count ? h('p', { class: 'note', text: `${report.since ? `${report.since}. ` : ''}Latest on ${D.dayDate(report.latest.day, state.today)}.` })
        : h('p', { class: 'note', text: site.hint ? `${site.hint} Nothing logged yet.` : 'Nothing logged yet.' }),
      report.count > 1 ? chartBox(node => WorkoutChart.renderLine(node, {
        points: report.list.map(m => ({ day: m.day, value: D.round1(m.shown), long: D.dayDate(m.day, state.today), details: [{ label: site.name, value: `${fmt1(m.value)} ${m.unit}` }] })),
        trend: report.list.map(m => ({ day: m.day, value: D.round1(m.shown) })),
        unit: report.unit, format: fmt1, height: 140, ariaLabel: `${site.name}: ${report.count} measurements, latest ${report.latestText}.`,
      }), site.key) : null,
      h('div', { class: 'progress-actions' },
        h('button', { class: 'button', type: 'button', 'data-site-log': site.key, text: `Log ${site.name.toLowerCase()}`, onclick: () => { F.begin(); showMeasure(site, null); } }),
        report.count ? h('button', { class: 'button button-link', type: 'button', 'data-site-list': site.key, text: `Entries (${report.count})`, onclick: () => { F.begin(); showMeasureList(site); } }) : null));
  }
  function measurementsCard() {
    const [first, ...rest] = D.sites;
    const more = h('details', { class: 'progress-more', 'data-more': true, open: state.more || null },
      h('summary', { text: 'More measurements' }), rest.map(siteBlock));
    more.addEventListener('toggle', () => { state.more = more.open; if (more.open) drawCharts(); });
    return h('section', { class: 'progress-card', 'aria-labelledby': 'progress-measure', 'data-card': 'measurements' },
      h('div', { class: 'progress-head' }, h('h2', { id: 'progress-measure', text: 'Measurements' })),
      h('p', { class: 'note', text: `In ${D.measureUnit(unitNow()) === 'in' ? 'inches' : 'cm'}, to match your weight unit.` }),
      siteBlock(first), more);
  }
  function showMeasureList(site) {
    const report = D.measureReport(state.measurements, site.key, unitNow(), state.today);
    showList(site.name, [...report.list].reverse().map(m => ({ text: `${fmt1(m.value)} ${m.unit}`, sub: D.dayDate(m.day, state.today), open: () => showMeasure(site, m, () => showMeasureList(site)) })), 'Nothing logged yet.');
  }
  // Logs or edits one measurement: one per site per day, in your unit (an edit keeps the unit it was saved in).
  function showMeasure(site, record, back = null, typed = null, errors = {}) {
    const unit = record?.unit ?? D.measureUnit(unitNow());
    const draft = typed ?? { day: record?.day ?? state.today, value: record ? String(record.value) : '' };
    const valueInput = F.numberInput(draft.value, 'decimal', { 'data-measure-input': true });
    const dates = dateField(draft.day, errors.day);
    const save = async () => {
      const now = { day: dates.querySelector('input').value, value: valueInput.value };
      const value = D.readMeasure(now.value, unit);
      const problems = {};
      if (!value.ok) problems.value = value.error;
      if (!D.isDay(now.day) || now.day > state.today) problems.day = 'Pick a date up to today.';
      if (Object.keys(problems).length) { showMeasure(site, record, back, now, problems); body().querySelector('[aria-invalid="true"]')?.focus(); return; }
      const made = D.makeMeasurement({ day: now.day, site: site.key, value: value.value, unit, now: F.nowIso(), before: record && record.day === now.day ? record : null });
      let before;
      try {
        before = await S.changeMeasurements({ remove: record && record.id !== made.id ? [record.id] : [], put: [made] });
      } catch (problem) { console.warn(problem); F.saveFailed(); return; }
      await after(`${record ? 'Saved' : 'Logged'} ${site.name.toLowerCase()}: ${fmt1(value.value)} ${unit} on ${D.dayDate(now.day, state.today)}.`, () => undoChange(before));
    };
    const remove = async () => {
      let before;
      try {
        before = await S.changeMeasurements({ remove: [record.id] });
      } catch (problem) { console.warn(problem); F.saveFailed(); return; }
      await after(`Deleted ${site.name.toLowerCase()} on ${D.dayDate(record.day, state.today)}.`, () => undoChange(before));
    };
    F.show(F.top(record ? `Edit ${site.name.toLowerCase()}` : `Log ${site.name.toLowerCase()}`, back, ''),
      F.field(`${site.name} in ${unit}`, valueInput, errors.value), site.hint ? h('p', { class: 'note', text: site.hint }) : null, dates,
      h('p', { class: 'note', text: 'A second measurement on the same day replaces the first.' }),
      F.actions(F.action('Save', 'data-measure-save', save), record ? F.action('Delete', 'data-measure-delete', remove, 'button-danger') : null));
  }

  // ---------- the whole view ----------
  function render() {
    // Each chart holds one page-wide listener (its outside tap): released before it is replaced (review 2026-12-03, M4).
    for (const chart of charts) WorkoutChart.release(chart.node);
    charts = [];
    const unit = unitNow();
    const weight = weightCard();
    const fat = D.bodyFatReport({ records: state.measurements, weighIns: weighIns(), unit, today: state.today });
    const skipped = S.skippedMeasurements();
    // Photos (2d, second commit) are their own card, kept by nutrition-photos.js across these redraws.
    put(box, weight.node, goalCard(weight.report, fat), bodyFatCard(fat, weight.report), measurementsCard(), window.foodPhotos?.node() ?? null,
      skipped ? h('p', { class: 'note', 'data-progress-skipped': true, text: skipped === 1 ? '1 saved measurement could not be read, so it is not shown.' : `${skipped} saved measurements could not be read, so they are not shown.` }) : null);
    drawCharts();
  }

  window.foodProgress = { open };
  // The database may have opened, and Progress been shown, before this script ran: draw it now (review 2026-12-03, M3).
  if (!box.hidden) open();
})();
