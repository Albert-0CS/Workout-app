// Tests for RIR in the set row (Feel plan, Part 2, 2026-12-21): the choices F, 1, 2, 3+ (logger-extras.js rirMenu),
// what is saved (F is 0, then 1, 2, 3; an old 4 still reads and shows as 3+), the required RIR on a working set
// (loggerOrder.readTypedSet) and the page's wiring (the RIR box replaces the − and + row and the question after the tick).
// Run: node tools/test-rir.cjs. The browser scripts run here in a sandbox, as in test-logger-extras.cjs.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const window = {};
vm.runInNewContext(read('logger-extras.js'), { window });
const { rirMenu: RM, loggerOrder: O } = window;
const p = value => JSON.parse(JSON.stringify(value));

// workout-storage.js on a storage of its own, as test-logger-extras.cjs has it.
function storage(seed = {}) {
  const data = new Map(Object.entries(seed).map(([key, value]) => [key, JSON.stringify(value)]));
  const localStorage = {
    getItem: key => data.has(key) ? data.get(key) : null,
    setItem: (key, value) => data.set(key, String(value)),
    removeItem: key => data.delete(key),
    get length() { return data.size; },
    key: i => [...data.keys()][i] ?? null,
  };
  const sandbox = {};
  vm.runInNewContext(read('workout-storage.js'), { window: sandbox, localStorage, navigator: {}, JSON, Date, Number, Math, Map, Set, Array, Object, String, Promise, Error, RangeError, TypeError });
  return { storage: sandbox.workoutStorage, data };
}

const tests = [];
const test = (name, run) => tests.push({ name, run });

test('the four choices: F, 1, 2, 3+, saved as 0, 1, 2, 3; F is read aloud as Failure', () => {
  assert.deepEqual(p(RM.CHOICES.map(choice => choice.value)), [0, 1, 2, 3]);
  assert.deepEqual(p(RM.CHOICES.map(choice => choice.text)), ['F', '1', '2', '3+']);
  assert.equal(RM.CHOICES[0].spoken, 'Failure');
  assert.equal(RM.CHOICES[3].spoken, '3 or more');
});

test('a saved rating shows as F, 1, 2 or 3+, and an old 4 shows as 3+', () => {
  assert.equal(RM.text(0), 'F');
  assert.equal(RM.text(1), '1');
  assert.equal(RM.text(2), '2');
  assert.equal(RM.text(3), '3+');
  assert.equal(RM.text(4), '3+');
  for (const none of [null, undefined, -1, 5, 1.5, '2', NaN]) assert.equal(RM.text(none), '', String(none));
  assert.equal(RM.choiceOf(4), 3, 'an old 4 is shown picked as 3+ in the menu');
  assert.equal(RM.choiceOf(0), 0);
  assert.equal(RM.choiceOf(null), null);
});

test('the words for a screen reader', () => {
  assert.equal(RM.spoken(0), 'Failure');
  assert.equal(RM.spoken(1), '1 rep left');
  assert.equal(RM.spoken(2), '2 reps left');
  assert.equal(RM.spoken(3), '3 or more reps left');
  assert.equal(RM.spoken(4), '3 or more reps left');
  assert.equal(RM.spoken(null), '');
});

test('RIR is required on a working set: with none, the set is not read (the tick opens the menu instead)', () => {
  const none = O.readTypedSet({ weight: '185', reps: 8, unit: 'lb', warmup: false, rir: null, needRating: true });
  assert.equal(none.field, 'rir');
  assert.equal(none.set, undefined);
  const picked = O.readTypedSet({ weight: '185', reps: 8, unit: 'lb', warmup: false, rir: 0, needRating: true });
  assert.deepEqual(p(picked.set), { weight: 185, unit: 'lb', reps: 8, rir: 0 }, 'F is saved as 0');
  for (const rir of [1, 2, 3]) assert.equal(O.readTypedSet({ weight: '185', reps: 8, unit: 'lb', rir, needRating: true }).set.rir, rir);
  // A weight over the limit is said at the tick, before the RIR is asked for (final review C5).
  assert.equal(O.readTypedSet({ weight: '185', reps: 8, unit: 'lb', rir: null, needRating: true }, () => false).field, 'weight');
});

test('a warm-up needs no RIR and never saves one', () => {
  assert.deepEqual(p(O.readTypedSet({ weight: '95', reps: 10, unit: 'lb', warmup: true, rir: null, needRating: true }).set), { weight: 95, unit: 'lb', reps: 10, warmup: true });
  assert.deepEqual(p(O.readTypedSet({ weight: '95', reps: 10, unit: 'lb', warmup: true, rir: 2, needRating: true }).set), { weight: 95, unit: 'lb', reps: 10, warmup: true });
});

test('an old 4 changed in weight or reps, with no new pick, keeps its 4', () => {
  assert.equal(O.readTypedSet({ weight: '190', reps: 8, unit: 'lb', rir: 4, needRating: true }).set.rir, 4);
});

test('a working set logged with no RIR (an older draft) is owed; a warm-up or a rated set is not', () => {
  assert.equal(RM.owed({ weight: 185, unit: 'lb', reps: 8 }), true);
  assert.equal(RM.owed({ weight: 185, unit: 'lb', reps: 8, rir: 0 }), false);
  assert.equal(RM.owed({ weight: 185, unit: 'lb', reps: 8, rir: 4 }), false);
  assert.equal(RM.owed({ weight: 95, unit: 'lb', reps: 8, warmup: true }), false);
});

test('saved data is unchanged: 0 to 4 read back as saved, through readWorkouts and a backup', () => {
  const sets = [{ weight: 95, unit: 'lb', reps: 10, warmup: true }, ...[0, 1, 2, 3, 4].map(rir => ({ weight: 185, unit: 'lb', reps: 8, rir }))];
  const workout = { id: 'w1', date: '2026-12-21', name: 'Push', startedAt: '2026-12-21T10:00:00.000Z', completedAt: '2026-12-21T11:00:00.000Z',
    exercises: [{ exerciseId: 'flat-bench-press', sets }] };
  const { storage: S } = storage({ 'workout-optimizer:workouts': [workout] });
  assert.deepEqual(p(S.readWorkouts()[0].exercises[0].sets), sets);
  const backup = S.exportAll(new Date('2026-12-21T12:00:00Z'));
  assert.deepEqual(p(backup.workouts[0].exercises[0].sets), sets);
});

test('the page: the RIR box and header are in, the − and + row and the question after the tick are gone', () => {
  const html = read('workout.html');
  assert.match(html, /<button id="set-rir" class="rir-box" type="button" aria-haspopup="menu"/);
  assert.match(html, /<th scope="col" class="col-rir"><span aria-hidden="true">RIR<\/span><span class="logger-sr">Reps in reserve<\/span><\/th>/);
  for (const gone of ['data-step=', 'id="set-steps"', 'id="effort-ask"', 'data-ask-rir', 'data-rir=', 'Reps left in the tank']) assert.ok(!html.includes(gone), gone);
  assert.match(html, /We recommend 0 to 2 reps left\./);
  const js = read('workout.js');
  for (const gone of ['data-ask-rir', "'[data-step]'", 'renderSteps', '#effort-ask']) assert.ok(!js.includes(gone), gone);
  assert.ok(js.includes('needRating: true'), 'the logger asks readTypedSet for a rating');
  const sheets = read('workout-sheets.js');
  assert.ok(!sheets.includes('[0, 1, 2, 3, 4]'), 'the pop-up editor has the menu, not five chips');
  assert.ok(sheets.includes('RM.open('), 'the pop-up editor opens the same menu');
  assert.match(sheets, /readTypedSet\(\{[^}]*needRating: true \}\)/, 'the pop-up editor requires RIR on a working set');
  // Security pass on Release 1, device S1: a tick with no pick is remembered, counted as a set not logged, and kept for a reload.
  const logger = read('workout.js');
  assert.match(logger, /warmupOn\(\) !== initialExtras\.warmup \|\| tickWaiting\);/, 'hasUnsavedSet counts a tick waiting for its RIR');
  assert.match(logger, /\.\.\.\(tickWaiting \? \{ ticked: true \} : \{\}\)/, 'the draft entry keeps the tick');
  assert.match(logger, /tickWaiting = set\.ticked === true/, 'a reload brings the tick back');
  assert.match(logger, /tickWaiting = true;\s+persistEntry\(\);\s+openRir\(true\);/, 'the tick is saved before the menu opens');
  const edit = read('workout-edit.js');
  assert.ok(edit.includes('RATINGS = RM.CHOICES') && !edit.includes('[0, 1, 2, 3, 4]'), 'Edit workout offers F, 1, 2, 3+');
});

let failed = 0;
for (const { name, run } of tests) {
  try { run(); } catch (error) {
    failed++;
    console.error('FAILED: ' + name);
    console.error(error);
  }
}
if (failed) process.exitCode = 1;
else console.log(`PASS: ${tests.length} RIR tests (the choices F, 1, 2, 3+, F saved as 0, an old 4 read as 3+, RIR required on a working set, saved data unchanged, the page's wiring).`);
