// Tests for the Progress tab's three sections (2026-12-09): which section opens, the muscle figure's time frames and
// steps, the sets per muscle for a span (the weekly-sets.js rule), the condensed sets box and the Nutrition section's
// week (a day with nothing logged is never 0 kcal). Also the page's own wiring that a browser check would only catch late.
// Run: node tools/test-progress-page.cjs. verify-project.cjs runs it too.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const P = require(path.join(root, 'progress-data.js'));
const W = require(path.join(root, 'weekly-sets.js'));
const read = file => fs.readFileSync(path.join(root, file), 'utf8');

const tests = [];
const test = (name, run) => tests.push([name, run]);
const plain = text => text.replace(/[  ]/g, ' ');

// ---------- which section opens ----------
test('the address wins, the old ?view=workouts opens Workout, then the last section used, then Workout', () => {
  assert.equal(P.pickSection('body', 'nutrition'), 'body');
  assert.equal(P.pickSection('nutrition', null), 'nutrition');
  assert.equal(P.pickSection('workout', 'body'), 'workout');
  assert.equal(P.pickSection('workouts', 'body'), 'workout', 'the old address');
  assert.equal(P.pickSection(null, 'nutrition'), 'nutrition', 'no view: the last one used (P11)');
  assert.equal(P.pickSection(null, null), 'workout', 'first visit: Workout');
  assert.equal(P.pickSection('progress', 'junk'), 'workout', 'an unknown view and a broken saved value');
  assert.equal(P.pickSection(null, 'body', true), 'workout', 'a ?program= or #history-scope link with no view opens Workout');
  assert.equal(P.pickSection('nutrition', 'body', true), 'nutrition', 'a named view still wins');
  assert.deepEqual(P.sections, ['body', 'workout', 'nutrition'], 'the order the switch shows and animates in');
});

// ---------- the figure's time frames ----------
test('a week runs Monday to Sunday, and a step moves a week (across a year too)', () => {
  assert.deepEqual(P.figureWindow('week', '2026-12-09'), { key: 'week', offset: 0, from: '2026-12-07', to: '2026-12-13' });
  assert.deepEqual(P.figureWindow('week', '2026-12-07'), { key: 'week', offset: 0, from: '2026-12-07', to: '2026-12-13' }, 'a Monday');
  assert.deepEqual(P.figureWindow('week', '2026-12-13'), { key: 'week', offset: 0, from: '2026-12-07', to: '2026-12-13' }, 'a Sunday');
  assert.deepEqual(P.figureWindow('week', '2026-12-09', -1), { key: 'week', offset: -1, from: '2026-11-30', to: '2026-12-06' });
  assert.deepEqual(P.figureWindow('week', '2027-01-02'), { key: 'week', offset: 0, from: '2026-12-28', to: '2027-01-03' });
});

test('4 weeks end with this week and step 4 weeks at a time', () => {
  assert.deepEqual(P.figureWindow('weeks4', '2026-12-09'), { key: 'weeks4', offset: 0, from: '2026-11-16', to: '2026-12-13' });
  assert.deepEqual(P.figureWindow('weeks4', '2026-12-09', -1), { key: 'weeks4', offset: -1, from: '2026-10-19', to: '2026-11-15' });
});

test('a month is the calendar month, with a leap year and a year back', () => {
  assert.deepEqual(P.figureWindow('month', '2026-12-09'), { key: 'month', offset: 0, from: '2026-12-01', to: '2026-12-31' });
  assert.deepEqual(P.figureWindow('month', '2026-12-09', -1), { key: 'month', offset: -1, from: '2026-11-01', to: '2026-11-30' });
  assert.deepEqual(P.figureWindow('month', '2026-12-09', -12), { key: 'month', offset: -12, from: '2025-12-01', to: '2025-12-31' });
  assert.deepEqual(P.figureWindow('month', '2028-02-10'), { key: 'month', offset: 0, from: '2028-02-01', to: '2028-02-29' });
  assert.deepEqual(P.figureWindow('month', '2027-01-15', -1), { key: 'month', offset: -1, from: '2026-12-01', to: '2026-12-31' });
  assert.throws(() => P.figureWindow('year', '2026-12-09'));
});

test('steps back stop at the frame that holds your first workout', () => {
  const today = '2026-12-09';
  assert.equal(P.firstOffset('week', today, null), 0, 'no workouts');
  assert.equal(P.firstOffset('week', today, '2026-12-08'), 0, 'this week');
  assert.equal(P.firstOffset('week', today, '2026-12-20'), 0, 'only a workout dated after today: this week');
  assert.equal(P.firstOffset('week', today, '2026-12-06'), -1, 'last Sunday');
  assert.equal(P.firstOffset('week', today, '2026-11-30'), -1, 'last Monday');
  assert.equal(P.firstOffset('week', today, '2025-12-24'), -50);
  assert.equal(P.firstOffset('weeks4', today, '2026-11-16'), 0);
  assert.equal(P.firstOffset('weeks4', today, '2026-11-15'), -1);
  assert.equal(P.firstOffset('weeks4', today, '2026-10-19'), -1);
  assert.equal(P.firstOffset('weeks4', today, '2026-10-18'), -2);
  assert.equal(P.firstOffset('month', today, '2026-01-15'), -11);
  assert.equal(P.firstOffset('month', today, '2025-12-31'), -12);
  // Every frame that far back really holds the first workout.
  for (const [key, first] of [['week', '2025-12-24'], ['weeks4', '2026-10-18'], ['month', '2025-12-31'], ['weeks4', '2026-03-03']]) {
    const frame = P.figureWindow(key, today, P.firstOffset(key, today, first));
    assert.ok(frame.from <= first && first <= frame.to, `${key} ${first} in ${frame.from}..${frame.to}`);
  }
});

test('each frame in words', () => {
  const today = '2026-12-09';
  const label = (key, offset) => plain(P.windowLabel(P.figureWindow(key, today, offset), today));
  assert.equal(label('week', 0), 'This week · Dec 7 – 13');
  assert.equal(label('week', -1), 'Last week · Nov 30 – Dec 6');
  assert.equal(label('week', -2), 'Week of Nov 23 · Nov 23 – 29');
  assert.equal(label('week', -50), 'Week of Dec 22, 2025 · Dec 22 – 28, 2025', 'a week in another year says its year');
  assert.equal(label('weeks4', 0), 'Last 4 weeks · Nov 16 – Dec 13');
  assert.equal(label('weeks4', -1), '4 weeks · Oct 19 – Nov 15');
  assert.equal(label('month', 0), 'This month · December 2026');
  assert.equal(label('month', -1), 'November 2026');
  assert.deepEqual(['week', 'weeks4', 'month'].flatMap(key => [0, -1].map(offset => P.windowWords(P.figureWindow(key, today, offset)))),
    ['this week', 'that week', 'the last 4 weeks', 'those 4 weeks', 'this month', 'that month']);
});

// ---------- sets per muscle for a span ----------
const tag = (label, role = 'primary') => ({ key: 'muscle-group:' + label.toLowerCase().replace(/ /g, '-'), label, muscleRole: role });
const catalog = [
  { id: 'rdl', tags: [tag('Hamstrings'), tag('Glutes', 'secondary'), tag('Lower Back', 'secondary')] },
  { id: 'bench', tags: [tag('Chest'), tag('Triceps', 'secondary'), tag('Front Delts', 'secondary')] },
  { id: 'twice', tags: [tag('Chest', 'secondary'), tag('Chest')] },
];
const set = (weight, reps, more = {}) => ({ weight, unit: 'lb', reps, ...more });
const workout = (date, exercises) => ({ id: date, date, exercises });
const ex = (exerciseId, sets) => ({ exerciseId, sets });

test('a span counts whole working sets as a main muscle; warm-ups never; both ends of the span count', () => {
  const workouts = [
    workout('2026-11-15', [ex('rdl', [set(135, 8)])]),                                  // the day before: out
    workout('2026-11-16', [ex('rdl', [set(45, 10, { warmup: true }), set(135, 8), set(135, 8)])]),
    workout('2026-12-13', [ex('bench', [set(135, 8)]), ex('mystery', [set(10, 10), set(10, 10)])]),
    workout('2026-12-14', [ex('bench', [set(135, 8)])]),                                // the day after: out
  ];
  const counted = P.rangeSets(workouts, catalog, '2026-11-16', '2026-12-13', W.muscleTags);
  assert.equal(counted.workouts, 2);
  assert.equal(counted.sets, 5);
  assert.equal(counted.unknown, 2, 'an exercise the library does not list is counted apart');
  const by = Object.fromEntries(counted.muscles.map(m => [m.name, [m.primarySets, m.secondarySets]]));
  assert.deepEqual(by, { Hamstrings: [2, 0], Glutes: [0, 2], 'Lower Back': [0, 2], Chest: [1, 0], Triceps: [0, 1], 'Front Delts': [0, 1] });
  for (const muscle of counted.muscles) assert.ok(Number.isInteger(muscle.primarySets) && Number.isInteger(muscle.secondarySets), 'no half sets');
});

test('a span of one week counts exactly as weekly-sets.js counts that week', () => {
  const workouts = [workout('2026-12-07', [ex('rdl', [set(135, 8), set(135, 8)]), ex('twice', [set(50, 10)])]), workout('2026-12-12', [ex('bench', [set(135, 8), set(135, 6, { warmup: true })])])];
  const week = W.weekSets(workouts, catalog, '2026-12-09');
  const span = P.rangeSets(workouts, catalog, '2026-12-07', '2026-12-13', W.muscleTags);
  const shape = list => list.map(m => [m.key, m.primarySets, m.secondarySets]).sort();
  assert.deepEqual(shape(span.muscles), shape(week.muscles));
  assert.equal(span.sets, week.sets);
  assert.deepEqual(span.muscles.find(m => m.name === 'Chest').primarySets, 2, 'a muscle tagged twice counts once, as main');
});

// ---------- the condensed box ----------
test('the box shows the top 3 by main sets, then the rest; only muscles with main sets; ties by name', () => {
  const m = (name, primarySets, secondarySets = 0) => ({ key: 'muscle-group:' + name.toLowerCase(), name, primarySets, secondarySets, stimulus: primarySets + secondarySets * 0.25 });
  const box = P.condensed([m('Quads', 6), m('Chest', 9), m('Lats', 6), m('Glutes', 0, 8), m('Biceps', 2), m('Abs', 6)]);
  assert.deepEqual(box.top.map(x => [x.name, x.primarySets]), [['Chest', 9], ['Abs', 6], ['Lats', 6]]);
  assert.deepEqual(box.rest.map(x => x.name), ['Quads', 'Biceps'], 'a muscle with only helper sets is not listed');
  assert.equal(box.most, 9, 'the scale each row is drawn against');
  assert.equal(box.line, '6 muscles worked, 5 as a main muscle.', 'the line counts what the figure colors and never repeats the first row');
  assert.equal(box.worked, 6);
  assert.equal(box.more, 'Show all 5 muscles');
  assert.ok(!/help|½|\.5/i.test(box.line + box.more), 'no helper wording, no half sets');
});

test('the box with three or fewer, a tie at the top, one muscle and none', () => {
  const m = (name, primarySets) => ({ key: name, name, primarySets });
  const three = P.condensed([m('Chest', 4), m('Lats', 4), m('Quads', 1)]);
  assert.deepEqual([three.rest, three.more, three.line], [[], '', '3 muscles worked, all as a main muscle.']);
  assert.equal(P.condensed([m('Calves', 1)]).line, '1 muscle worked, all as a main muscle.');
  const none = P.condensed([m('Glutes', 0)]);
  assert.deepEqual([none.trained, none.line, none.more, none.most], [[], '', '', 0]);
  assert.equal(P.condensed([{ key: 'g', name: 'Glutes', primarySets: 0, secondarySets: 3 }]).line, '1 muscle worked, none as a main muscle.', 'only assisted: colored, not listed');
  assert.deepEqual(P.condensed(undefined).trained, []);
  assert.deepEqual(P.condensed([m('Half', 1.5), m('Chest', 2)]).trained.map(x => x.name), ['Chest'], 'a part set (never made) is not listed');
});

// ---------- the Nutrition section's week ----------
const dayRow = (day, kcal, more = {}) => ({ day, count: 1, kcal, protein: 100, carbs: 200, fat: 60, target: { kcal: null, protein: null, carbs: null, fat: null }, carbsLimit: false, ...more });

test('the week is Monday to Sunday; a day with nothing logged is null, never 0; days after today are marked', () => {
  const days = [dayRow('2026-12-06', 3000), dayRow('2026-12-07', 2000), dayRow('2026-12-09', 1500), dayRow('2026-12-08', 0)];
  const week = P.nutritionWeek({ days, today: '2026-12-09' });
  assert.equal(week.from, '2026-12-07');
  assert.equal(week.end, '2026-12-13');
  assert.equal(week.to, '2026-12-09', 'the statistics stop at today');
  assert.equal(week.current, true);
  assert.deepEqual(week.rows.map(r => r.day), ['2026-12-07', '2026-12-08', '2026-12-09', '2026-12-10', '2026-12-11', '2026-12-12', '2026-12-13']);
  assert.deepEqual(week.rows.map(r => r.weekday), ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun']);
  assert.deepEqual(week.rows.map(r => r.kcal), [2000, 0, 1500, null, null, null, null], 'a logged 0 kcal day is 0; a day with nothing is null');
  assert.deepEqual(week.rows.map(r => r.logged), [true, true, true, false, false, false, false]);
  assert.deepEqual(week.rows.map(r => r.future), [false, false, false, true, true, true, true]);
  assert.equal(week.logged, 3);
  assert.deepEqual(week.average, { kcal: 1167, protein: 100, carbs: 200, fat: 60 }, 'over the logged days only (3,500 / 3)');
  assert.equal(week.rows.some(r => r.day === '2026-12-06'), false, 'Sunday before is another week');
});

test('the week before, the targets of each day, and a week with nothing logged', () => {
  const target = kcal => ({ kcal, protein: 150, carbs: 200, fat: 70 });
  const days = [dayRow('2026-12-01', 2100, { target: target(2000) }), dayRow('2026-12-03', 1900, { target: target(2200) }), dayRow('2026-12-05', 2500)];
  const targetOf = day => (day >= '2026-12-01' ? target(2000) : null);
  const week = P.nutritionWeek({ days, today: '2026-12-09', offset: -1, targetOf });
  assert.deepEqual([week.from, week.end, week.to, week.current], ['2026-11-30', '2026-12-06', '2026-12-06', false]);
  assert.deepEqual(week.rows.map(r => r.target.kcal), [null, 2000, 2000, 2200, 2000, null, 2000],
    'a logged day keeps the target it had; an empty day takes the one in force; Monday had none');
  assert.equal(week.target, 2100, 'the average target over the logged days that had one (2,000 and 2,200)');
  assert.equal(week.average.kcal, 2167);
  const empty = P.nutritionWeek({ days, today: '2026-12-09', offset: -3 });
  assert.deepEqual([empty.logged, empty.average, empty.target], [0, null, null]);
  assert.ok(empty.rows.every(r => r.kcal === null && r.protein === null), 'nothing logged: no zeros anywhere');
});

test('a past week counts all its days logged; only today waits (review 2, S5)', () => {
  const H = require(path.join(root, 'nutrition-history.js'));
  const days = ['2026-11-30', '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-05'].map(day => dayRow(day, 2000));
  const past = { from: '2026-11-30', to: '2026-12-06', unit: 'day', buckets: [] };
  assert.deepEqual(H.loggedCount(days, past, '2026-11-01', '2026-12-09'), { logged: 5, of: 7 }, 'an empty Sunday in a past week is a day not logged');
  assert.deepEqual(H.loggedCount([], past, '2026-11-01', '2026-12-09'), { logged: 0, of: 7 }, 'a past week with nothing logged: 0 of 7');
  const now = { from: '2026-12-07', to: '2026-12-09', unit: 'day', buckets: [] };
  assert.deepEqual(H.loggedCount([dayRow('2026-12-07', 2000)], now, '2026-11-01', '2026-12-09'), { logged: 1, of: 2 }, 'today waits until something is logged');
  assert.deepEqual(H.statistics({ days, window: past, firstDay: '2026-11-01', today: '2026-12-09' }).logged, { logged: 5, of: 7 });
});

// ---------- the page's wiring ----------
test('history.html: the CSP line, theme colour, the three sections and the Body files in order', () => {
  const html = read('history.html');
  assert.ok(html.includes(`<meta http-equiv="Content-Security-Policy" content="default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data: blob:; font-src 'self'; connect-src 'self' https://world.openfoodfacts.org; media-src 'self' blob:; worker-src 'self' blob:; object-src 'none'; base-uri 'self'; form-action 'self'">`));
  assert.ok(html.indexOf('Content-Security-Policy') < html.indexOf('<script'), 'before any script');
  assert.ok(html.includes('<meta name="theme-color" content="#121314">'));
  assert.ok(!/style="|<script>/.test(html), 'no inline style or script (CSP)');
  assert.deepEqual([...html.matchAll(/data-history-view="(\w+)"/g)].map(m => m[1]), P.sections);
  const at = name => html.indexOf(`src="${name}"`);
  // muscle-stimulus.js (track S, 170edc7) after the turntable and before progress-muscles.js, which calls it; its stylesheet
  // after history-page.css (review 2, S5).
  const css = name => html.indexOf(`href="${name}"`);
  assert.ok(css('history-page.css') > 0 && css('muscle-stimulus.css') > css('history-page.css'), 'muscle-stimulus.css after history-page.css');
  assert.ok(at('anatomy-turntable.js') < at('muscle-stimulus.js') && at('muscle-stimulus.js') < at('progress-muscles.js'), 'muscle-stimulus.js between the turntable and progress-muscles.js');
  const order = ['chart.js', 'nutrition-data.js', 'nutrition-storage.js', 'progress-data.js', 'progress-workout-stats.js', 'progress-muscles.js', 'history-page.js',
    'progress-nutrition.js', 'progress-body-ui.js', 'nutrition-zip.js', 'nutrition-photos.js', 'nutrition-progress.js', 'progress-page.js'];
  assert.ok(order.every((name, i) => at(name) > 0 && (i === 0 || at(name) > at(order[i - 1]))), 'script order: ' + order.map(at));
  // 16 px fields on every field of the page (showcase review item 2).
  assert.ok(/\.history-scope-pick select \{[^}]*font-size: 1rem/.test(read('history-page.css')), 'Show is 16 px');
  assert.ok(/\.field input, \.field select \{[^}]*font-size: 1rem/.test(read('progress-body.css')), 'Body fields are 16 px');
});

// chart.js runs on a stand-in page: just enough DOM to read the axis it draws.
function chartAxis(options) {
  const make = () => ({ attrs: {}, kids: [], style: { setProperty() {} }, dataset: {}, classList: { add() {}, toggle() {} }, setAttribute(key, value) { assert.notEqual(key, 'style', 'no style attribute (CSP)'); this.attrs[key] = value; },
    append(...kids) { this.kids.push(...kids); }, replaceChildren(...kids) { this.kids = kids; }, addEventListener() {}, contains: () => false, textContent: '' });
  const document = { createElement: make, createElementNS: make, querySelector: () => ({}), addEventListener() {}, removeEventListener() {}, head: make() };
  const window = {};
  require('node:vm').runInNewContext(read('chart.js'), { window, document, Intl });
  const box = Object.assign(make(), { clientWidth: 343 });
  window.WorkoutChart.render(box, { bars: [420, 0, 0].map(value => ({ label: 'x', value })), format: String, animate: false, ...options });
  const svg = box.kids[0].kids[0];
  const ticks = svg.kids.filter(node => node.attrs.class === 'wo-chart-axis').map(node => Number(node.textContent));
  return { ticks, top: ticks.at(-1), y: box.woChartY, svg };
}
test('chart.js include: the axis reaches a target above every bar; without it the axis is as before (review 1, M2)', () => {
  assert.deepEqual(chartAxis({}).ticks, [0, 200, 400, 600]);
  assert.deepEqual(chartAxis({ include: null }).ticks, [0, 200, 400, 600], 'no target');
  assert.deepEqual(chartAxis({ include: 300 }).ticks, [0, 200, 400, 600], 'a value under the bars changes nothing');
  const reached = chartAxis({ include: 2300 });
  assert.ok(reached.top >= 2300, 'the axis reaches 2,300: ' + reached.ticks);
  const grid = reached.svg.kids.filter(node => /grid|baseline/.test(node.attrs.class)).map(node => node.attrs.y1);
  assert.ok(reached.y(2300) >= grid.at(-1) && reached.y(2300) < grid[0], 'the line lies inside the plot');
  assert.equal(reached.y(reached.top), grid.at(-1));
  const page = read('progress-nutrition.js');
  assert.equal(page.match(/format, include: target,/g)?.length, 2, 'both Progress graphs pass their target');
  assert.ok(!/niceTicks|chartIncludes/.test(page), 'the page draws no axis of its own');
  assert.ok(!/SVGElement\.prototype/.test(read('progress-body-ui.js')), 'no patch on the browser (review 2, S4)');
});

test('links to the workouts name the Workout section; only the tab bar opens the last section used', () => {
  for (const file of fs.readdirSync(root).filter(name => name.endsWith('.html'))) assert.ok(!/href="history\.html"/.test(read(file)), file + ': history.html needs ?view=');
  assert.equal(read('workout.html').match(/href="history\.html\?view=workout"/g)?.length, 2);
  for (const file of ['assisted-dip.html', 'assisted-pull-up.html']) assert.ok(read(file).includes('href="history.html?view=workout"'), file);
});

test('the Nutrition tab sends ?view=progress to Body on Progress and no longer loads the Body files', () => {
  const page = read('nutrition.js');
  assert.ok(/get\('view'\) === 'progress'\) \{ location\.replace\('history\.html\?view=body'\); return; \}/.test(page));
  assert.ok(/window\.foodTab = Object\.freeze\(\{/.test(page), 'the scanner (nutrition-scan.js) still takes the sheet helpers from nutrition.js');
  const html = read('nutrition.html');
  for (const gone of ['nutrition-progress.js', 'nutrition-photos.js', 'nutrition-zip.js', 'data-progress', 'data-views']) assert.ok(!html.includes(gone), gone + ' left nutrition.html');
  assert.ok(/window\.foodTab = Object\.freeze\(\{/.test(read('progress-body-ui.js')), 'progress-body-ui.js gives the same helpers');
  for (const name of ['h', 'put', 'nowIso', 'toast', 'saveFailed', 'placeToast', 'show', 'begin', 'top', 'actions', 'action', 'field', 'numberInput', 'choice', 'unitNow', 'weighIns', 'closeSheet', 'refreshDay']) {
    assert.ok(new RegExp(`\\b${name}\\b`).test(read('progress-body-ui.js').split('window.foodTab = Object.freeze(')[1]), 'foodTab.' + name);
  }
});

test('the Workout section has no helper sets: no cyan paint, no helper words', () => {
  for (const file of ['history.html', 'progress-muscles.js', 'history-page.js']) {
    const text = read(file);
    assert.ok(!/helper|Helper|figureMuscles|week-legend-helper|--cyan/.test(text), file + ' says nothing of helpers');
  }
  assert.ok(/primarySets/.test(read('progress-muscles.js')) && /muscleStimulus/.test(read('progress-muscles.js')), 'the list is main sets; the figure is muscle-stimulus.js');
});

// ---------- run ----------
let failed = 0;
for (const [name, run] of tests) {
  try { run(); } catch (error) { failed++; console.error(`FAIL: ${name}\n  ${error.message}`); }
}
if (failed) { console.error(`${failed} of ${tests.length} progress page tests failed.`); process.exitCode = 1; }
else console.log(`PASS: ${tests.length} progress page tests (sections, figure time frames and steps, sets per span, the condensed box, the Nutrition week, the page's wiring).`);
