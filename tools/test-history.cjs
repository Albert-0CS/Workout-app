// Tests for Stage 4, history and progress (added 2026-12-03): personal bests (records.js), and weekly sets per muscle,
// calendar months and the figure's muscles (weekly-sets.js).
// Run: node tools/test-history.cjs. verify-project.cjs runs it too.
const assert = require('node:assert/strict');
const path = require('node:path');

const root = path.join(__dirname, '..');
const R = require(path.join(root, 'records.js'));

const tests = [];
const test = (name, run) => tests.push([name, run]);
const set = (weight, reps, more = {}) => ({ weight, unit: 'lb', reps, ...more });
const kg = (weight, reps, more = {}) => ({ weight, unit: 'kg', reps, ...more });
let n = 0;
const workout = (date, exercises, more = {}) => ({ id: 'w' + (++n), date, exercises, ...more });
const ex = (exerciseId, sets) => ({ exerciseId, sets });
const ids = records => records.map(record => `${record.workoutId}:${record.exerciseId}:${record.set.weight}x${record.set.reps}`);

// ---------- records.js ----------
test('a heavier set beats your best', () => {
  const a = workout('2026-11-01', [ex('squat', [set(135, 8)])]);
  const b = workout('2026-11-03', [ex('squat', [set(140, 3)])]);
  assert.deepEqual(ids(R.personalBests([a, b])), [`${b.id}:squat:140x3`]);
});

test('the first time you do an exercise is not a personal best', () => {
  assert.deepEqual(R.personalBests([workout('2026-11-01', [ex('squat', [set(135, 8)])])]), []);
});

test('at the same weight, more reps is a best; the same reps is not', () => {
  const a = workout('2026-11-01', [ex('squat', [set(135, 8)])]);
  const same = workout('2026-11-02', [ex('squat', [set(135, 8)])]);
  const more = workout('2026-11-03', [ex('squat', [set(135, 9)])]);
  assert.deepEqual(ids(R.personalBests([a, same, more])), [`${more.id}:squat:135x9`]);
});

test('a lighter set with more reps is not a best (strength is the heaviest set)', () => {
  const a = workout('2026-11-01', [ex('squat', [set(135, 8)])]);
  const b = workout('2026-11-02', [ex('squat', [set(130, 15)])]);
  assert.deepEqual(R.personalBests([a, b]), []);
});

test('warm-ups never count, as a best or as the best to beat', () => {
  const a = workout('2026-11-01', [ex('squat', [set(200, 1, { warmup: true }), set(135, 8)])]);
  const b = workout('2026-11-02', [ex('squat', [set(140, 5)])]);
  const c = workout('2026-11-03', [ex('squat', [set(300, 1, { warmup: true }), set(100, 5)])]);
  assert.deepEqual(ids(R.personalBests([a, b, c])), [`${b.id}:squat:140x5`]);
});

test('kg and lb are compared as the same weight, to the nearest 0.01 lb', () => {
  const a = workout('2026-11-01', [ex('bench', [kg(100, 5)])]);
  const sameWeight = workout('2026-11-02', [ex('bench', [set(220.46, 5)])]);
  const moreReps = workout('2026-11-03', [ex('bench', [set(220.46, 6)])]);
  const heavier = workout('2026-11-04', [ex('bench', [kg(102.5, 1)])]);
  assert.deepEqual(ids(R.personalBests([a, sameWeight, moreReps, heavier])), [`${moreReps.id}:bench:220.46x6`, `${heavier.id}:bench:102.5x1`]);
  assert.equal(R.compare(kg(100, 5), set(220.46, 5)), 0);
  assert.ok(R.compare(kg(100, 5), set(220, 5)) > 0);
});

test('one best per exercise per workout: its strongest set, the first on a tie', () => {
  const a = workout('2026-11-01', [ex('squat', [set(135, 8)])]);
  const b = workout('2026-11-02', [ex('squat', [set(140, 5), set(145, 3), set(145, 3), set(140, 6)])]);
  const records = R.personalBests([a, b]);
  assert.equal(records.length, 1);
  assert.equal(records[0].setIndex, 1);
  assert.deepEqual(records[0].previous, set(135, 8));
});

test('workouts are judged in date order, then by when they were finished, whatever order they are saved in', () => {
  const late = workout('2026-11-05', [ex('squat', [set(150, 5)])]);
  const early = workout('2026-11-01', [ex('squat', [set(140, 5)])]);
  const sameDayFirst = workout('2026-11-03', [ex('squat', [set(145, 5)])], { finishedAt: '2026-11-03T09:00:00Z' });
  const sameDayLater = workout('2026-11-03', [ex('squat', [set(145, 6)])], { finishedAt: '2026-11-03T19:00:00Z' });
  assert.deepEqual(ids(R.personalBests([late, sameDayLater, early, sameDayFirst])),
    [`${sameDayFirst.id}:squat:145x5`, `${sameDayLater.id}:squat:145x6`, `${late.id}:squat:150x5`]);
});

test('bests are per exercise', () => {
  const a = workout('2026-11-01', [ex('squat', [set(200, 5)]), ex('bench', [set(100, 5)])]);
  const b = workout('2026-11-02', [ex('bench', [set(150, 5)]), ex('squat', [set(150, 5)])]);
  assert.deepEqual(ids(R.personalBests([a, b])), [`${b.id}:bench:150x5`]);
});

test('bestsIn: a saved workout is judged against the ones before it only', () => {
  const a = workout('2026-11-01', [ex('squat', [set(135, 8)])]);
  const b = workout('2026-11-03', [ex('squat', [set(140, 5)])]);
  const c = workout('2026-11-05', [ex('squat', [set(150, 5)])]);
  const found = R.bestsIn(b, [c, a, b]);
  assert.equal(found.size, 1);
  assert.equal(found.get('squat').setIndex, 0);
  assert.equal(R.bestsIn(a, [a, b, c]).size, 0);
});

test('bestsIn: a workout in progress comes after every saved workout on or before its date', () => {
  const saved = [workout('2026-11-01', [ex('squat', [set(135, 8)])]), workout('2026-11-09', [ex('squat', [set(300, 1)])])];
  const draft = { id: 'draft', date: '2026-11-03', exercises: [ex('squat', [set(135, 8), set(140, 2)]), ex('bench', [set(100, 5)])] };
  const found = R.bestsIn(draft, saved);
  assert.deepEqual([...found.keys()], ['squat']);
  assert.equal(found.get('squat').setIndex, 1);
  assert.equal(found.get('squat').exerciseIndex, 0);
  // Logging a heavier set moves the marker to it.
  draft.exercises[0].sets.push(set(145, 1));
  assert.equal(R.bestsIn(draft, saved).get('squat').setIndex, 2);
  // A workout saved earlier the same day counts as before it; matching its best is not a new best.
  const sameDay = [workout('2026-11-03', [ex('squat', [set(145, 1)])])];
  assert.equal(R.bestsIn(draft, [...saved, ...sameDay]).size, 0);
  // Only matching your best, in a workout in progress, is not a best either.
  assert.equal(R.bestsIn({ date: '2026-11-03', exercises: [ex('squat', [set(135, 8)])] }, saved).size, 0);
});

test('sets the app cannot read are left out', () => {
  assert.equal(R.counts(set(100, 0)), false);
  assert.equal(R.counts(set(-5, 5)), false);
  assert.equal(R.counts(set(NaN, 5)), false);
  assert.equal(R.counts(set(100, 2.5)), false);
  assert.equal(R.counts({ weight: 100, unit: 'st', reps: 5 }), false);
  assert.equal(R.counts(set(0, 12)), true); // bodyweight: 0 lb, and reps break the tie
  assert.equal(R.strongest([set(100, 0), null, set(90, 5)]).index, 2);
});

test('records.js and Home use one definition (home.js reads records.js)', () => {
  const home = require('node:fs').readFileSync(path.join(root, 'home.js'), 'utf8');
  assert.match(home, /workoutRecords\.personalBests\(/);
  assert.match(home, /workoutRecords\.strongest\(/);
  assert.doesNotMatch(home, /pounds\(set\) > pounds\(best\)/);
});

// ---------- weekly-sets.js ----------
const W = require(path.join(root, 'weekly-sets.js'));
const fs = require('node:fs');
const tag = (label, role = 'primary') => ({ key: 'muscle-group:' + label.toLowerCase().replace(/ /g, '-'), label, ...(role === 'secondary' ? { muscleRole: 'secondary' } : {}) });
const catalog = [
  { id: 'rdl', tags: [{ key: 'movement-action:hip-extension', label: 'Hip Extension' }, tag('Hamstrings'), tag('Glutes', 'secondary'), tag('Lower Back', 'secondary')] },
  { id: 'bench', tags: [tag('Chest'), tag('Front Delts', 'secondary'), tag('Triceps', 'secondary')] },
  { id: 'dip', tags: [tag('Triceps'), tag('Chest', 'secondary')] },
];

test('weeks start on Monday', () => {
  assert.equal(W.weekStart('2026-12-03'), '2026-11-30'); // a Thursday
  assert.equal(W.weekStart('2026-11-30'), '2026-11-30'); // a Monday
  assert.equal(W.weekStart('2026-12-06'), '2026-11-30'); // a Sunday is the week's last day
  assert.equal(W.weekStart('2027-01-01'), '2026-12-28'); // across a year
  assert.equal(W.weekStart('2026-03-29'), '2026-03-23'); // across a clock change
});

test('weekly sets: primary counts 1, secondary 0.5, warm-ups none, other weeks none', () => {
  const week = W.weekSets([
    workout('2026-11-30', [ex('rdl', [set(95, 8, { warmup: true }), set(185, 8), set(185, 8), set(185, 7)])]),
    workout('2026-12-02', [ex('bench', [set(135, 8), set(135, 8)]), ex('dip', [set(0, 10)])]),
    workout('2026-12-07', [ex('rdl', [set(185, 8)])]),  // next Monday: next week
    workout('2026-11-29', [ex('bench', [set(135, 8)])]), // last Sunday: last week
  ], catalog, '2026-12-06');
  assert.equal(week.start, '2026-11-30');
  assert.equal(week.end, '2026-12-07');
  assert.equal(week.workouts, 2);
  assert.equal(week.sets, 6);
  const by = Object.fromEntries(week.muscles.map(m => [m.label, [m.sets, m.primarySets, m.secondarySets, m.role]]));
  assert.deepEqual(by, {
    Hamstrings: [3, 3, 0, 'primary'], Glutes: [1.5, 0, 3, 'secondary'], 'Lower Back': [1.5, 0, 3, 'secondary'],
    Chest: [2.5, 2, 1, 'primary'], 'Front Delts': [1, 0, 2, 'secondary'], Triceps: [2, 1, 2, 'primary'],
  });
  // Most sets first, then by name.
  assert.deepEqual(week.muscles.map(m => m.label), ['Hamstrings', 'Chest', 'Triceps', 'Glutes', 'Lower Back', 'Front Delts']);
  assert.equal(W.shown(1.5), 2);
  assert.equal(W.shown(2.5), 3);
  assert.equal(W.shown(2), 2);
});

test('weekly sets: an exercise the library does not list is counted apart', () => {
  const week = W.weekSets([workout('2026-12-01', [ex('mystery', [set(10, 10), set(10, 10)]), ex('bench', [set(135, 5)])])], catalog, '2026-12-01');
  assert.equal(week.unknown, 2);
  assert.equal(week.sets, 3);
  assert.deepEqual(week.muscles.map(m => m.label), ['Chest', 'Front Delts', 'Triceps']);
  assert.deepEqual(W.weekSets([], catalog, '2026-12-01').muscles, []);
});

test('calendar month, week by week, with partial first and last weeks', () => {
  // November 2026 starts on a Sunday and ends on a Monday.
  assert.deepEqual(W.monthWeeks(2026, 11), [
    { start: '2026-11-01', end: '2026-11-02' }, { start: '2026-11-02', end: '2026-11-09' }, { start: '2026-11-09', end: '2026-11-16' },
    { start: '2026-11-16', end: '2026-11-23' }, { start: '2026-11-23', end: '2026-11-30' }, { start: '2026-11-30', end: '2026-12-01' },
  ]);
  // February 2027 starts on a Monday: four whole weeks.
  assert.deepEqual(W.monthWeeks(2027, 2).map(w => w.start), ['2027-02-01', '2027-02-08', '2027-02-15', '2027-02-22']);
  assert.equal(W.monthWeeks(2027, 2).at(-1).end, '2027-03-01');
  // December runs into January's first day as its end.
  assert.equal(W.monthWeeks(2026, 12).at(-1).end, '2027-01-01');
  assert.equal(W.monthWeeks(2026, 12)[0].start, '2026-12-01');
});

test('every library muscle group has a region on the rotating figure', () => {
  const labels = new Set([...fs.readFileSync(path.join(root, 'exercise-catalog-data.js'), 'utf8')
    .matchAll(/data-tag=\\"muscle-group:[a-z-]+\\"[^>]*>([^<]+)</g)].map(m => m[1]));
  assert.ok(labels.size >= 19, 'found the library tags');
  const turntable = fs.readFileSync(path.join(root, 'anatomy-turntable.js'), 'utf8');
  const atlas = new Set([...turntable.matchAll(/^ {4}(?:'([^']+)'|(\w+)): \['/gm)].map(m => m[1] ?? m[2]));
  const aliases = Object.keys(Function(`return ${turntable.match(/const aliases = (\{[^}]+\})/)[1]}`)());
  for (const label of labels) {
    for (const [name, role] of W.figureMuscles([{ label, role: 'primary' }])) {
      assert.ok(atlas.has(name) || aliases.includes(name), `${label} paints ${name}, which the figure has`);
      assert.equal(role, 'Primary');
    }
  }
  assert.deepEqual(W.figureMuscles([{ label: 'Glutes', role: 'secondary' }, { label: 'Upper Back', role: 'primary' }]),
    [['Traps', 'Primary'], ['Rhomboids', 'Primary'], ['Glutes', 'Secondary']]);
});

test('stats for one split: programs named as on Home, totals without warm-ups', () => {
  const ws = [
    workout('2026-11-02', [ex('bench', [set(100, 5, { warmup: true }), set(135, 8)])], { programId: 'p1', programDayId: 'a', programName: 'Upper / lower' }),
    workout('2026-11-08', [ex('bench', [kg(50, 5)])], { programId: 'p1', programDayId: 'b' }), // Sunday: same week
    workout('2026-11-10', [ex('rdl', [set(185, 8)])], { programId: 'p2', programDayId: 'c' }),
    workout('2026-11-11', [ex('rdl', [set(185, 8)])]),
    workout('2026-11-12', [ex('rdl', [set(185, 8)])], { programId: 'p3' }), // no day: not a program workout
  ];
  assert.deepEqual(W.programsIn(ws, { id: 'p2', name: 'Full body', skipped: ['x', 'y'] }), [
    { id: 'p1', name: 'Upper / lower', count: 2, first: '2026-11-02', skipped: 0 },
    { id: 'p2', name: 'Full body', count: 1, first: '2026-11-10', skipped: 2 },
  ]);
  assert.equal(W.programsIn(ws)[1].name, 'An earlier program');
  const sum = W.totals(ws.slice(0, 2));
  assert.deepEqual({ ...sum, volume: Math.round(sum.volume) }, { workouts: 2, sets: 2, reps: 13, volume: Math.round(135 * 8 + 50 * 2.20462 * 5), weeks: 1 });
  assert.equal(W.totals(ws.slice(0, 3)).weeks, 2);
  assert.match(fs.readFileSync(path.join(root, 'home.js'), 'utf8'), /weeklySets\.programsIn\(/);
});

// ---------- run ----------
let failed = 0;
for (const [name, run] of tests) {
  try { run(); } catch (error) { failed++; console.error(`FAIL: ${name}\n  ${error.message}`); }
}
if (failed) { console.error(`${failed} of ${tests.length} history tests failed.`); process.exitCode = 1; }
else console.log(`PASS: ${tests.length} history tests (personal bests, weekly sets, calendar months, stats for one split).`);
