// Tests for Stage 4, history and progress (added 2026-12-03): personal bests (records.js).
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

// ---------- run ----------
let failed = 0;
for (const [name, run] of tests) {
  try { run(); } catch (error) { failed++; console.error(`FAIL: ${name}\n  ${error.message}`); }
}
if (failed) { console.error(`${failed} of ${tests.length} history tests failed.`); process.exitCode = 1; }
else console.log(`PASS: ${tests.length} history tests (personal bests).`);
