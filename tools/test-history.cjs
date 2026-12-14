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
  // Since 2026-12-09 Home has no stats (they moved to Progress); its Last workout preview judges a new best with
  // records.js bestsIn and the top lift with strongest.
  assert.ok(/records\.bestsIn\(/.test(home), 'home.js reads records.js bestsIn');
  assert.ok(/workoutRecords\??\.strongest\(/.test(home), 'home.js reads records.js strongest');
  assert.ok(!/pounds\(set\) > pounds\(best\)/.test(home), 'no second rule in home.js');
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

test('weekly sets: whole sets as a main muscle, helper sets beside them and never added, warm-ups none, other weeks none', () => {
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
    Hamstrings: [3, 3, 0, 'primary'], Glutes: [0, 0, 3, 'secondary'], 'Lower Back': [0, 0, 3, 'secondary'],
    Chest: [2, 2, 1, 'primary'], 'Front Delts': [0, 0, 2, 'secondary'], Triceps: [1, 1, 2, 'primary'],
  });
  // Most main sets first, then most helper sets, then by name: muscles that only helped come last.
  assert.deepEqual(week.muscles.map(m => m.label), ['Hamstrings', 'Chest', 'Triceps', 'Glutes', 'Lower Back', 'Front Delts']);
  for (const muscle of week.muscles) assert.ok(Number.isInteger(muscle.sets), 'no half sets: ' + muscle.label);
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
  // Home's "Stats for", the one user of it in home.js, moved to Progress on 2026-12-09 (history-page.js already names
  // programs with W.programsIn).
  assert.ok(/\bW\.programsIn\(/.test(fs.readFileSync(path.join(root, 'history-page.js'), 'utf8')), 'history-page.js names programs through weekly-sets.js');
});

test('a best is judged against your best ever, not your last workout (a dip, then a partial recovery)', () => {
  const ws = [
    workout('2026-11-01', [ex('squat', [set(135, 8)])]),
    workout('2026-11-03', [ex('squat', [set(120, 8)])]),
    workout('2026-11-05', [ex('squat', [set(125, 8)])]), // beats last time, not your best
    workout('2026-11-07', [ex('squat', [set(135, 9)])]), // beats your best
  ];
  assert.deepEqual(ids(R.personalBests(ws)), [`${ws[3].id}:squat:135x9`]);
  assert.equal(R.bestsIn(ws[2], ws).size, 0);
  assert.equal(R.bestsIn({ date: '2026-11-06', exercises: [ex('squat', [set(130, 8)])] }, ws.slice(0, 3)).size, 0);
});

test('the same exercise twice in a workout: its strongest set across both, the first on a tie', () => {
  const a = workout('2026-11-01', [ex('squat', [set(100, 5)])]);
  const second = workout('2026-11-02', [ex('squat', [set(110, 5)]), ex('bench', [set(50, 5)]), ex('squat', [set(120, 5)])]);
  const first = workout('2026-11-03', [ex('squat', [set(130, 5)]), ex('squat', [set(125, 5)])]);
  const tie = workout('2026-11-04', [ex('squat', [set(140, 5)]), ex('squat', [set(140, 5)])]);
  const records = R.personalBests([a, second, first, tie]);
  assert.deepEqual(records.map(r => [r.workoutId, r.exerciseIndex, r.set.weight]), [[second.id, 2, 120], [first.id, 0, 130], [tie.id, 0, 140]]);
  assert.equal(R.bestsIn(second, [a, second]).get('squat').exerciseIndex, 2);
});

test('assisted exercises have no personal bests (the weight logged is the help)', () => {
  const ws = [workout('2026-11-01', [ex('assisted-pull-up', [set(40, 8)]), ex('assisted-dip', [set(60, 8)])]),
    workout('2026-11-02', [ex('assisted-pull-up', [set(60, 8)]), ex('assisted-dip', [set(40, 9)])])];
  assert.deepEqual(R.personalBests(ws), []);
  assert.equal(R.bestsIn(ws[1], ws).size, 0);
  assert.equal(R.assisted('assisted-pull-up'), true);
  assert.equal(R.assisted('pull-ups'), false);
});

test('a workout you set aside as a typo is left out until fixed', () => {
  const a = workout('2026-11-01', [ex('squat', [set(135, 8)])]);
  const typo = workout('2026-11-02', [ex('squat', [set(720, 8)])]);
  const c = workout('2026-11-03', [ex('squat', [set(140, 5)])]);
  assert.deepEqual(ids(R.personalBests([a, typo, c])), [`${typo.id}:squat:720x8`]);
  assert.deepEqual(ids(R.personalBests([a, typo, c], { setAside: [typo.id] })), [`${c.id}:squat:140x5`]);
  assert.equal(R.bestsIn(c, [a, typo, c], { setAside: [typo.id] }).size, 1);
  assert.equal(R.bestsIn(typo, [a, typo, c], { setAside: [typo.id] }).size, 0);
  const draft = { date: '2026-11-04', exercises: [ex('squat', [set(145, 1)])] };
  assert.equal(R.bestsIn(draft, [a, typo], { setAside: [typo.id] }).size, 1);
  assert.equal(R.bestsIn(draft, [a, typo]).size, 0);
});

test('weights are compared to 0.01 lb, not coarser', () => {
  assert.ok(R.compare(set(220.46, 5), set(220.45, 5)) > 0);
  assert.ok(R.compare(set(220.47, 5), kg(100, 5)) > 0);
  assert.ok(R.compare(set(220.45, 5), kg(100, 5)) < 0);
});

test('a program\'s bests are the ones that happened in its workouts, judged against every workout', () => {
  // A heavier free workout between two program workouts: the second program workout is not a best.
  const p1 = workout('2026-11-01', [ex('bench', [set(135, 8)])], { programId: 'p' });
  const free = workout('2026-11-02', [ex('bench', [set(150, 3)])]);
  const p2 = workout('2026-11-03', [ex('bench', [set(140, 5)])], { programId: 'p' });
  const inProgram = new Set([p1.id, p2.id]);
  assert.deepEqual(R.personalBests([p1, free, p2]).filter(r => inProgram.has(r.workoutId)), []);
  // The pages do it this way: worked out once from every workout, then filtered to the list shown.
  for (const file of ['history-page.js']) {   // home.js left the list on 2026-12-09: Home has no stats now
    assert.ok(/bestsShown\(/.test(fs.readFileSync(path.join(root, file), 'utf8')), file);
  }
});

test('two programs of one name are told apart by first date, then by number', () => {
  const programs = [{ id: 'a', name: 'Same', first: '2026-11-02' }, { id: 'b', name: 'Same', first: '2026-11-02' }, { id: 'c', name: 'Same', first: '2026-11-09' }, { id: 'd', name: 'Other', first: '2026-11-01' }];
  assert.deepEqual(programs.map(p => W.programLabel(p, programs, iso => iso)), ['Same, from 2026-11-02 (1)', 'Same, from 2026-11-02 (2)', 'Same, from 2026-11-09', 'Other']);
});

test('a row in words, whole sets only: main only, main and helper, helper only', () => {
  const row = (primarySets, secondarySets) => W.rowText({ primarySets, secondarySets, sets: primarySets });
  assert.deepEqual(row(6, 0), { headline: '6 sets', detail: '' });
  assert.deepEqual(row(1, 0), { headline: '1 set', detail: '' });
  assert.deepEqual(row(6, 4), { headline: '6 sets', detail: '4 more as a helper' });
  assert.deepEqual(row(1, 1), { headline: '1 set', detail: '1 more as a helper' });
  assert.deepEqual(row(0, 4), { headline: 'Helper only', detail: '4 sets as a helper' });
  assert.deepEqual(row(0, 1), { headline: 'Helper only', detail: '1 set as a helper' });
  for (const text of [row(3, 1), row(0, 1)].flatMap(r => [r.headline, r.detail])) assert.ok(!/½|\.5/.test(text), text);
  assert.ok(!/½|0\.5/.test(fs.readFileSync(path.join(root, 'history.html'), 'utf8')), 'the page note has no half sets');
});

test('a muscle tagged twice on one exercise counts once, as its main role', () => {
  const twice = [{ id: 'x', tags: [tag('Chest', 'secondary'), tag('Chest')] }];
  const week = W.weekSets([workout('2026-12-01', [ex('x', [set(10, 10)])])], twice, '2026-12-01');
  assert.deepEqual(week.muscles.map(m => [m.label, m.sets, m.role]), [['Chest', 1, 'primary']]);
});

test('Calves paint the calves and the soleus; Upper Back the traps and rhomboids', () => {
  assert.deepEqual(W.figureMuscles([{ label: 'Calves', role: 'secondary' }]), [['Calves', 'Secondary'], ['Soleus', 'Secondary']]);
});

test('the History page, its scripts and the figure\'s pictures are saved for offline use', () => {
  const worker = fs.readFileSync(path.join(root, 'service-worker.js'), 'utf8');
  const shell = Function(`return ${worker.match(/const shellFiles = (\[[\s\S]*?\]);/)[1]}`)();
  for (const file of ['history.html', 'history-page.js', 'history-page.css', 'records.js', 'weekly-sets.js', 'anatomy-turntable.js', 'anatomy-rotation.js', 'anatomy-rotation.css',
    'deadlift-rotation-rear.webp', 'deadlift-rotation-rear-quarter.webp', 'deadlift-rotation-side.webp', 'deadlift-rotation-front-quarter.webp', 'anatomy-model-front.webp']) {
    assert.ok(shell.includes(file), file);
  }
  const page = fs.readFileSync(path.join(root, 'history.html'), 'utf8');
  // The Progress tab's new files (track P, 2026-12-09) join shellFiles at the merge (service-worker.js is track D3's):
  // listed here until then, and said on every run. Empty this list when the worker lists them.
  const notYetInShell = ['progress-body.css', 'progress-data.js', 'progress-workout-stats.js', 'progress-muscles.js', 'progress-nutrition.js', 'progress-body-ui.js', 'progress-page.js',
    'nutrition-progress.js', 'muscle-stimulus.js', 'muscle-stimulus.css'].filter(file => !shell.includes(file));
  if (notYetInShell.length) console.log('NOTE: not yet in the offline list (service-worker.js shellFiles, at the merge): ' + notYetInShell.join(', '));
  for (const [, src] of page.matchAll(/(?:src|href)="([^"]+\.(?:js|css))"/g)) assert.ok(shell.includes(src) || notYetInShell.includes(src), 'history.html loads ' + src);
});

// ---------- the program builder's sets-per-muscle check (planSets, 2026-12-05) ----------
const plan = (schedule, days, more = {}) => ({ schedule, cycle: null, days, ...more });
const pday = (id, muscles, exercises) => ({ id, name: id, muscles, exercises: exercises.map(([exerciseId, sets]) => ({ exerciseId, sets })) });

test('planned sets: a weekly program counts each day once, whole sets, helpers beside and never added', () => {
  const counted = W.planSets(plan('weekly', [
    pday('push', ['chest', 'triceps'], [['bench', 3], ['dip', 2]]),
    pday('legs', ['hamstrings', 'quads'], [['rdl', 4]]),
  ]), catalog);
  assert.equal(counted.per, 'week');
  assert.equal(counted.days, null);
  assert.equal(counted.sets, 9);
  const by = Object.fromEntries(counted.muscles.map(m => [m.label, [m.primarySets, m.secondarySets, m.role]]));
  assert.deepEqual(by, {
    Hamstrings: [4, 0, 'primary'], Chest: [3, 2, 'primary'], Triceps: [2, 3, 'primary'],
    Glutes: [0, 4, 'secondary'], 'Lower Back': [0, 4, 'secondary'], 'Front Delts': [0, 3, 'secondary'], Quads: [0, 0, 'none'],
  });
  assert.deepEqual(counted.missing, [{ key: 'muscle-group:quads', label: 'Quads' }], 'Quads is on a day and has no sets');
  assert.deepEqual(W.rowText(counted.muscles.at(-1)), { headline: 'No sets', detail: '' });
  for (const muscle of counted.muscles) assert.ok(Number.isInteger(muscle.primarySets) && Number.isInteger(muscle.secondarySets), 'no half sets: ' + muscle.label);
});

test('planned sets: a rotation counts each day as often as the cycle has it, never scaled to a week', () => {
  // Push, rest, push, legs, rest: a 5-day round. Scaling to 7 days would give 4.2 sets of chest.
  const counted = W.planSets(plan('rotation', [pday('push', ['chest'], [['bench', 2]]), pday('legs', ['hamstrings'], [['rdl', 3]]), pday('spare', ['quads'], [])],
    { cycle: ['push', null, 'push', 'legs', null] }), catalog);
  assert.equal(counted.per, 'rotation');
  assert.equal(counted.days, 5);
  assert.deepEqual(counted.muscles.filter(m => m.role === 'primary').map(m => [m.label, m.primarySets]), [['Chest', 4], ['Hamstrings', 3]]);
  assert.deepEqual(counted.missing, [], 'a day not in the cycle is not asked for');
});

test('planned sets: a flexible program counts one time through its workouts', () => {
  const counted = W.planSets(plan('flexible', [pday('a', ['chest'], [['bench', 3]]), pday('b', ['chest'], [['bench', 2]])]), catalog);
  assert.equal(counted.per, 'round');
  assert.equal(counted.muscles[0].primarySets, 5);
});

test('planned sets: helper-only counts as missing, an unknown exercise is apart, a broken program gives nothing', () => {
  const counted = W.planSets(plan('weekly', [pday('a', ['glutes', 'hamstrings', 'chest', 'glutes'], [['rdl', 3], ['mystery', 2], ['bench', 0]])]), catalog);
  assert.deepEqual(counted.missing.map(m => m.label), ['Glutes', 'Chest'], 'Glutes only helps; Chest has 0 sets; each listed once, in day order');
  assert.equal(counted.unknown, 2);
  assert.equal(counted.sets, 5, 'a 0-set entry adds nothing');
  for (const broken of [null, {}, { days: 'x' }, { days: [null, { id: 'a' }] }]) {
    const none = W.planSets(broken, catalog);
    assert.deepEqual([none.sets, none.muscles, none.missing], [0, [], []]);
  }
  assert.deepEqual(W.planSets(plan('weekly', [pday('a', ['chest'], [['bench', 2]])]), []).muscles.map(m => [m.label, m.role]), [['Chest', 'none']], 'no library: names from the key');
});

test('planned sets and the history count the same sets the same way', () => {
  const days = [pday('push', ['chest'], [['bench', 3], ['dip', 2]]), pday('legs', ['hamstrings'], [['rdl', 4]])];
  const planned = W.planSets(plan('weekly', days), catalog).muscles.filter(m => m.role !== 'none');
  const done = W.weekSets(days.map((day, i) => workout(['2026-11-30', '2026-12-02'][i],day.exercises.map(entry => ex(entry.exerciseId, Array.from({ length: entry.sets }, () => set(100, 8)))))), catalog, '2026-11-30').muscles;
  assert.deepEqual(planned, done);
  const builder = fs.readFileSync(path.join(root, 'program-setup.js'), 'utf8');
  assert.ok(/const W = window\.weeklySets;/.test(builder) && /W\.planSets\(/.test(builder), 'the builder counts through weekly-sets.js');
  assert.ok(/src="weekly-sets\.js"/.test(fs.readFileSync(path.join(root, 'program.html'), 'utf8')), 'program.html loads weekly-sets.js');
});

test('planned sets: muscles with no sets at all and muscles only helped are told apart', () => {
  const counted = W.planSets(plan('weekly', [pday('a', ['hamstrings', 'glutes', 'lower-back', 'quads', 'chest'], [['rdl', 3]])]), catalog);
  assert.deepEqual(counted.missing.map(m => m.label), ['Glutes', 'Lower Back', 'Quads', 'Chest']);
  assert.deepEqual(counted.helperOnly.map(m => m.label), ['Glutes', 'Lower Back']);
  assert.deepEqual(counted.noSets.map(m => m.label), ['Quads', 'Chest']);
});

test('planned sets: only whole planned sets count (no part sets), and the library names a muscle', () => {
  const counted = W.planSets(plan('weekly', [pday('a', ['chest'], [['bench', 2.5], ['dip', 2]])]), catalog);
  assert.equal(counted.sets, 2, 'a planned 2.5 sets is not counted at all');
  assert.deepEqual(counted.muscles.map(m => [m.label, m.primarySets, m.secondarySets]), [['Triceps', 2, 0], ['Chest', 0, 2]]);
  // The library's own label decides the name, not the key in title case.
  const named = [{ id: 'crunch', tags: [{ key: 'muscle-group:abs', label: 'Abdominals' }] }];
  assert.deepEqual(W.planSets(plan('weekly', [pday('a', ['abs'], [['crunch', 0]])]), named).noSets.map(m => m.label), ['Abdominals']);
});

test('the builder\'s words: the lead by schedule, five named against six counted, the warning only for no sets', () => {
  const m = (...labels) => labels.map(label => ({ key: 'muscle-group:' + label.toLowerCase(), label }));
  const text = more => W.planText({ per: 'week', days: null, noSets: [], helperOnly: [], missing: [], ...more });
  assert.equal(text().lead, 'Working sets each week. A set counts for a muscle when it is a main muscle of the exercise. Sets where it only helps are shown beside it, not added in.');
  assert.ok(text({ per: 'rotation', days: 4 }).lead.startsWith('Working sets each 4-day rotation. '));
  assert.ok(text({ per: 'rotation', days: 1 }).lead.startsWith('Working sets each day. '), 'a 1-day rotation says each day');
  assert.ok(text({ per: 'round' }).lead.startsWith('Working sets each time through your workouts. '));
  assert.deepEqual(text(), { lead: text().lead, noSets: '', helperOnly: '', done: 'Every muscle your days are meant to train has main sets.' });
  const five = m('A', 'B', 'C', 'D', 'E');
  const six = m('A', 'B', 'C', 'D', 'E', 'F');
  assert.equal(text({ noSets: five, missing: five }).noSets, 'No sets yet for A, B, C, D, and E. Add an exercise for them if you want to train them directly.');
  assert.equal(text({ noSets: m('A'), missing: m('A') }).noSets, 'No sets yet for A. Add an exercise for it if you want to train it directly.');
  assert.equal(text({ noSets: six, missing: six }).noSets, '6 muscles your days are meant to train have no sets yet, such as A, B, and C. The list below shows each one.');
  assert.equal(text({ helperOnly: five, missing: five }).helperOnly, 'Only helper sets for A, B, C, D, and E.');
  assert.equal(text({ helperOnly: six, missing: six }).helperOnly, '6 muscles get only helper sets, such as A, B, and C. The list below shows each one.');
  const both = text({ noSets: m('Quads'), helperOnly: m('Glutes'), missing: m('Quads', 'Glutes') });
  assert.deepEqual([both.noSets.startsWith('No sets yet for Quads.'), both.helperOnly, both.done], [true, 'Only helper sets for Glutes.', '']);
  assert.ok(/W\.planText\(/.test(fs.readFileSync(path.join(root, 'program-setup.js'), 'utf8')), 'the builder takes its words from weekly-sets.js');
});
test('a month step: back and forward across a year, and back to the same month', () => {
  assert.deepEqual(W.shiftMonth(2026, 12, -1), { year: 2026, month: 11 });
  assert.deepEqual(W.shiftMonth(2027, 1, -1), { year: 2026, month: 12 });
  assert.deepEqual(W.shiftMonth(2026, 12, 1), { year: 2027, month: 1 });
  assert.deepEqual(W.shiftMonth(2026, 3, -15), { year: 2024, month: 12 });
  assert.deepEqual(W.shiftMonth(2026, 3, 0), { year: 2026, month: 3 });
  assert.deepEqual(W.shiftMonth(2026, 1, -24), { year: 2024, month: 1 });
  // Stepping skips months with nothing logged, and stops at the first and last months with a session.
  assert.equal(W.stepMonth([0, -3, -4], 0, -1), -3, 'two empty months skipped');
  assert.equal(W.stepMonth([0, -3, -4], -3, -1), -4);
  assert.equal(W.stepMonth([0, -3, -4], -4, -1), null, 'nothing earlier');
  assert.equal(W.stepMonth([0, -3, -4], -4, 1), -3);
  assert.equal(W.stepMonth([0, -3, -4], -3, 1), 0);
  assert.equal(W.stepMonth([0, -3, -4], 0, 1), null, 'nothing later');
  assert.equal(W.stepMonth([0, 0], 0, -1), null, 'one month only');
  const history = fs.readFileSync(path.join(root, 'history.js'), 'utf8');
  assert.ok(/weeklySets\.shiftMonth\(/.test(history) && /weeklySets\.stepMonth\(/.test(history), 'exercise history steps months through weekly-sets.js');
});

// ---------- run ----------
let failed = 0;
for (const [name, run] of tests) {
  try { run(); } catch (error) { failed++; console.error(`FAIL: ${name}\n  ${error.message}`); }
}
if (failed) { console.error(`${failed} of ${tests.length} history tests failed.`); process.exitCode = 1; }
else console.log(`PASS: ${tests.length} history tests (personal bests, weekly sets, calendar months, stats for one split, assisted, typos, whole sets).`);
