// Tests for the logger redesign (2026-12-08): the Done / Now / Up next groups and the "done" rule, Finish exercise,
// Swap with current exercise and the confirm-and-finish rule, Move up and Move down, a set changed in a pop-up and the
// typed-set check (logger-extras.js loggerOrder), and the draft's optional done field through workout-storage.js.
// Run: node tools/test-logger-order.cjs. The browser scripts run here in a sandbox, as in test-logger-extras.cjs.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const window = {};
vm.runInNewContext(read('logger-extras.js'), { window });
const O = window.loggerOrder;
const p = value => JSON.parse(JSON.stringify(value)); // a sandbox object, made plain for comparing

let passed = 0;
const failures = [];
function test(name, run) {
  try {
    run();
    passed++;
  } catch (error) {
    failures.push(name + ': ' + error.message);
  }
}

const set = (weight, reps, extra = {}) => ({ weight, unit: 'lb', reps, rir: 2, ...extra });
const warm = (weight, reps) => ({ weight, unit: 'lb', reps, warmup: true });
const planned = (exerciseId, plannedSets, sets = [], extra = {}) => ({ exerciseId, plannedSets, repRange: [8, 12], sets, ...extra });
const free = (exerciseId, sets = [], extra = {}) => ({ exerciseId, sets, ...extra });
const ids = list => p(list.map(item => item.exerciseId));
const groupIds = (exercises, active) => {
  const { done, now, next } = O.groups(exercises, active);
  return { done: ids(done), now: now?.exerciseId ?? null, next: ids(next) };
};

// ---------- grouping and the done rule ----------
test('a fresh program day: the first is Now, the rest Up next', () => {
  const day = [planned('bench', 3), planned('ohp', 3), planned('fly', 3)];
  assert.deepEqual(groupIds(day, 'bench'), { done: [], now: 'bench', next: ['ohp', 'fly'] });
});
test('done: true puts an exercise in Done, above, whatever its place in the list', () => {
  const day = [planned('bench', 3), planned('ohp', 3, [set(95, 8)], { done: true }), planned('fly', 3)];
  assert.deepEqual(groupIds(day, 'bench'), { done: ['ohp'], now: 'bench', next: ['fly'] });
  assert.deepEqual(ids(O.ordered(day, 'bench')), ['ohp', 'bench', 'fly']);
});
test('the open exercise is never Done, even marked done', () => {
  const day = [planned('bench', 3, [set(185, 8)], { done: true })];
  assert.equal(O.isDone(day[0], 'bench'), false);
  assert.deepEqual(groupIds(day, 'bench'), { done: [], now: 'bench', next: [] });
});
test('a draft from before the redesign (no done field): every planned set in and left counts as done', () => {
  const old = [planned('bench', 2, [set(185, 8), set(185, 8)]), planned('ohp', 3, [set(95, 8)]), planned('fly', 3)];
  assert.deepEqual(groupIds(old, 'fly'), { done: ['bench'], now: 'fly', next: ['ohp'] });
});
test('an old draft: warm-ups do not count toward the planned sets', () => {
  const old = [planned('bench', 2, [warm(95, 10), set(185, 8)]), planned('fly', 3)];
  assert.equal(O.isDone(old[0], 'fly'), false);
  assert.equal(O.complete(old[0]), false);
});
test('an old draft: an exercise you added, left with a set in, counts as done; with none it is Up next', () => {
  const old = [free('curl', [set(30, 10)]), free('dip'), planned('row', 3)];
  assert.deepEqual(groupIds(old, 'row'), { done: ['curl'], now: 'row', next: ['dip'] });
});
test('an old draft between exercises (active null): no Now', () => {
  const old = [planned('bench', 1, [set(185, 8)]), planned('ohp', 2)];
  assert.deepEqual(groupIds(old, null), { done: ['bench'], now: null, next: ['ohp'] });
});
test('a done field that is not true keeps an exercise out of Done', () => {
  assert.equal(O.isDone(planned('bench', 1, [set(185, 8)], { done: false }), null), false);
  assert.equal(O.isDone(planned('bench', 1, [set(185, 8)], { done: 'yes' }), null), false);
});
test('groups never change the list they are given', () => {
  const day = [planned('bench', 3), planned('ohp', 3, [set(95, 8)], { done: true })];
  const before = p(day);
  O.groups(day, 'bench');
  O.ordered(day, 'bench');
  assert.deepEqual(p(day), before);
});

// ---------- Finish exercise ----------
test('Finish exercise: done, at the foot of Done, and the first of Up next opens', () => {
  const day = [planned('bench', 3, [set(185, 8)], { done: true }), planned('ohp', 3, [set(95, 8), set(95, 8)]), planned('fly', 3), planned('dip', 3)];
  const result = O.finish(day, 'ohp');
  assert.equal(result.active, 'fly');
  assert.equal(result.next, 'fly');
  assert.deepEqual(ids(result.exercises), ['bench', 'ohp', 'fly', 'dip']);
  assert.equal(result.exercises[1].done, true);
  assert.deepEqual(groupIds(result.exercises, result.active), { done: ['bench', 'ohp'], now: 'fly', next: ['dip'] });
});
test('Finish exercise on the last one: no Now, nothing next', () => {
  const result = O.finish([planned('bench', 1, [set(185, 8)])], 'bench');
  assert.equal(result.active, null);
  assert.equal(result.next, null);
  assert.equal(result.exercises[0].done, true);
});
test('Finish exercise keeps the sets as they are', () => {
  const day = [planned('bench', 3, [warm(95, 10), set(185, 8)])];
  assert.deepEqual(p(O.finish(day, 'bench').exercises[0].sets), p(day[0].sets));
});

// ---------- the confirm-and-finish rule ----------
test('in progress: some sets in, not every planned one, asks first', () => {
  assert.equal(O.inProgress(planned('bench', 3, [set(185, 8)])), true);
  assert.equal(O.inProgress(planned('bench', 3, [warm(95, 10)])), true);
  assert.equal(O.inProgress(free('curl', [set(30, 10)])), true);
});
test('not in progress: nothing logged, or every planned set in (moving on needs no question)', () => {
  assert.equal(O.inProgress(planned('bench', 3)), false);
  assert.equal(O.inProgress(planned('bench', 2, [set(185, 8), set(185, 8)])), false);
  assert.equal(O.inProgress(null), false);
});
test('leaving: with sets it is done (finished as it is); with none it goes back to Up next', () => {
  assert.equal(O.leaving(planned('bench', 3, [set(185, 8)])).done, true);
  assert.equal('done' in O.leaving(planned('bench', 3, [], { done: true })), false);
});

// ---------- Swap with current exercise ----------
test('Swap with current: nothing logged, the two change places', () => {
  const day = [planned('bench', 3), planned('ohp', 3), planned('fly', 3)];
  const result = O.switchTo(day, 'bench', 'fly');
  assert.equal(result.active, 'fly');
  assert.equal(result.left, 'bench');
  assert.deepEqual(groupIds(result.exercises, result.active), { done: [], now: 'fly', next: ['ohp', 'bench'] });
  assert.deepEqual(ids(result.exercises), ['fly', 'ohp', 'bench']);
});
test('Swap with current after your yes: the one in progress is finished with its sets and goes to Done', () => {
  const day = [planned('bench', 3, [set(185, 8)]), planned('ohp', 3), planned('fly', 3)];
  const result = O.switchTo(day, 'bench', 'ohp');
  assert.equal(result.active, 'ohp');
  assert.deepEqual(groupIds(result.exercises, result.active), { done: ['bench'], now: 'ohp', next: ['fly'] });
  const bench = result.exercises.find(item => item.exerciseId === 'bench');
  assert.equal(bench.done, true);
  assert.deepEqual(p(bench.sets), p(day[0].sets));
});
test('Swap with current: an Up next exercise with sets already in opens again, not done', () => {
  const day = [planned('bench', 3), planned('ohp', 3, [set(95, 8)], { done: false })];
  const result = O.switchTo(day, 'bench', 'ohp');
  assert.equal('done' in result.exercises.find(item => item.exerciseId === 'ohp'), false);
});
test('Start this exercise when none is open', () => {
  const day = [planned('bench', 1, [set(185, 8)], { done: true }), planned('ohp', 3), planned('fly', 3)];
  const result = O.switchTo(day, null, 'fly');
  assert.equal(result.left, null);
  assert.deepEqual(groupIds(result.exercises, result.active), { done: ['bench'], now: 'fly', next: ['ohp'] });
});
test('Swap with current refuses an exercise that is not in Up next', () => {
  const day = [planned('bench', 1, [set(185, 8)], { done: true }), planned('ohp', 3)];
  assert.equal(O.switchTo(day, 'ohp', 'bench'), null);
  assert.equal(O.switchTo(day, 'ohp', 'ohp'), null);
  assert.equal(O.switchTo(day, 'ohp', 'nope'), null);
});

// ---------- Move up and Move down ----------
const mixed = () => [planned('a', 1, [set(1, 8)], { done: true }), planned('b', 1, [set(1, 8)], { done: true }), planned('now', 3), planned('x', 3), planned('y', 3)];
test('what can move: Done among Done, Up next among Up next, across the open one switches it', () => {
  const day = mixed();
  assert.deepEqual(p(O.moves(day, 'now', 'a')), { up: false, down: 'order' });
  assert.deepEqual(p(O.moves(day, 'now', 'b')), { up: 'order', down: false });
  assert.deepEqual(p(O.moves(day, 'now', 'now')), { up: false, down: 'switch' });
  assert.deepEqual(p(O.moves(day, 'now', 'x')), { up: 'switch', down: 'order' });
  assert.deepEqual(p(O.moves(day, 'now', 'y')), { up: 'order', down: false });
  assert.deepEqual(p(O.moves(day, 'now', 'nope')), { up: false, down: false });
});
test('with no open exercise, the first of Up next cannot move above Done', () => {
  const day = mixed();
  assert.deepEqual(p(O.moves(day, null, 'now')), { up: false, down: 'order' });
});
test('Move within Done and within Up next changes only the order (the saved order)', () => {
  const day = mixed();
  const done = O.move(day, 'now', 'b', -1);
  assert.deepEqual(ids(done.exercises), ['b', 'a', 'now', 'x', 'y']);
  assert.equal(done.active, 'now');
  assert.equal(done.left, null);
  const next = O.move(day, 'now', 'x', 1);
  assert.deepEqual(ids(next.exercises), ['a', 'b', 'now', 'y', 'x']);
});
test('Move up on the first of Up next: it becomes the open one, the open one takes its place', () => {
  const result = O.move(mixed(), 'now', 'x', -1);
  assert.equal(result.active, 'x');
  assert.equal(result.left, 'now');
  assert.deepEqual(ids(result.exercises), ['a', 'b', 'x', 'now', 'y']);
});
test('Move down on the open one: the first of Up next opens; with sets in, the old one is finished', () => {
  const day = mixed();
  day[2] = planned('now', 3, [set(50, 8)]);
  const result = O.move(day, 'now', 'now', 1);
  assert.equal(result.active, 'x');
  assert.deepEqual(groupIds(result.exercises, result.active), { done: ['a', 'b', 'now'], now: 'x', next: ['y'] });
});
test('a move that cannot be made gives null', () => {
  assert.equal(O.move(mixed(), 'now', 'a', -1), null);
  assert.equal(O.move(mixed(), 'now', 'now', -1), null);
  assert.equal(O.move(mixed(), 'now', 'y', 1), null);
});

// ---------- a set changed in a pop-up ----------
test('add, change and delete a Done exercise\'s set; the others are untouched', () => {
  const day = [planned('bench', 2, [set(185, 8), set(185, 7)], { done: true }), planned('ohp', 3)];
  const added = O.changeSet(day, 'bench', null, set(185, 6, { rir: 0 }));
  assert.equal(added[0].sets.length, 3);
  assert.equal(added[0].done, true);
  assert.equal(added[1], day[1]);
  const changed = O.changeSet(day, 'bench', 1, set(190, 7, { rir: 1 }));
  assert.equal(changed[0].sets[1].weight, 190);
  assert.equal(day[0].sets[1].weight, 185, 'the list given is not changed');
  const deleted = O.changeSet(day, 'bench', 0, null);
  assert.deepEqual(p(deleted[0].sets), [p(set(185, 7))]);
});
test('deleting a Done exercise\'s last set takes it back to Up next', () => {
  const day = [planned('bench', 1, [set(185, 8)], { done: true }), planned('ohp', 3)];
  const result = O.changeSet(day, 'bench', 0, null);
  assert.equal('done' in result[0], false);
  assert.deepEqual(groupIds(result, 'ohp'), { done: [], now: 'ohp', next: ['bench'] });
});

// ---------- the typed set (the table's tick and the pop-up's Save) ----------
const valid = s => Number.isFinite(s.weight) && s.weight >= 0 && Number.isSafeInteger(s.reps) && s.reps > 0 && s.weight * s.reps < 1e9;
test('a typed set is read as Log set reads it', () => {
  assert.deepEqual(p(O.readTypedSet({ weight: ' 102,5 ', reps: 8, unit: 'kg', warmup: false, rir: 1 }, valid)), { set: { weight: 102.5, unit: 'kg', reps: 8, rir: 1 } });
  assert.deepEqual(p(O.readTypedSet({ weight: '45', reps: 10, unit: 'lb', warmup: true, rir: 2 }, valid)), { set: { weight: 45, unit: 'lb', reps: 10, warmup: true } });
  assert.deepEqual(p(O.readTypedSet({ weight: '0', reps: 12, unit: 'lb', warmup: false, rir: null }, valid)), { set: { weight: 0, unit: 'lb', reps: 12 } });
});
test('a typed set is refused with the field to fix', () => {
  assert.equal(O.readTypedSet({ weight: '', reps: 8, unit: 'lb' }, valid).field, 'weight');
  assert.equal(O.readTypedSet({ weight: '-5', reps: 8, unit: 'lb' }, valid).field, 'weight');
  assert.equal(O.readTypedSet({ weight: '1e400', reps: 8, unit: 'lb' }, valid).field, 'weight');
  assert.equal(O.readTypedSet({ weight: '100', reps: NaN, unit: 'lb' }, valid).field, 'reps');
  assert.equal(O.readTypedSet({ weight: '100', reps: 0, unit: 'lb' }, valid).field, 'reps');
  assert.equal(O.readTypedSet({ weight: '100', reps: 2.5, unit: 'lb' }, valid).message, 'Enter whole reps.');
  assert.equal(O.readTypedSet({ weight: '100', reps: 2 ** 60, unit: 'lb' }, valid).field, 'reps');
  assert.equal(O.readTypedSet({ weight: '1e300', reps: 8, unit: 'lb' }, valid).message, 'Enter a smaller weight or number of reps.');
});
test('in a pop-up a working set needs its reps-left rating; a warm-up does not', () => {
  assert.equal(O.readTypedSet({ weight: '100', reps: 8, unit: 'lb', warmup: false, rir: null, needRating: true }, valid).field, 'rir');
  assert.ok(O.readTypedSet({ weight: '100', reps: 8, unit: 'lb', warmup: true, rir: null, needRating: true }, valid).set);
  assert.ok(O.readTypedSet({ weight: '100', reps: 8, unit: 'lb', warmup: false, rir: 4, needRating: true }, valid).set);
  assert.equal(O.readTypedSet({ weight: '100', reps: 8, unit: 'lb', warmup: false, rir: 5, needRating: true }, valid).field, 'rir');
});

// ---------- the draft keeps done; a finished workout never has it ----------
function storage(seed = {}) {
  const data = new Map(Object.entries(seed).map(([key, value]) => [key, typeof value === 'string' ? value : JSON.stringify(value)]));
  const localStorage = {
    getItem: key => data.has(key) ? data.get(key) : null,
    setItem: (key, value) => data.set(key, String(value)),
    removeItem: key => data.delete(key),
    get length() { return data.size; },
    key: i => [...data.keys()][i] ?? null,
  };
  const sandbox = {};
  vm.runInNewContext(read('workout-storage.js'), { window: sandbox, localStorage, navigator: {}, JSON, Date, Number, Math, Map, Set, Array, Object, String, Promise, Error, RangeError, TypeError });
  return sandbox.workoutStorage;
}
test('a draft with done: true reads back with it (an older version reads the same draft and ignores it)', () => {
  const draft = { id: 'w1', date: '2026-12-08', name: 'Push', startedAt: '2026-12-08T10:00:00.000Z', active: 'ohp',
    exercises: [planned('bench', 1, [set(185, 8)], { done: true }), planned('ohp', 3)] };
  const { workout } = storage({ 'workout-optimizer:draft': draft }).readDraft([]);
  assert.equal(workout.exercises[0].done, true);
  assert.deepEqual(groupIds(workout.exercises, workout.active), { done: ['bench'], now: 'ohp', next: [] });
});
test('finishing keeps the saved shape: workout.js picks the fields it saves, and done is not one of them', () => {
  const source = read('workout.js');
  const pick = source.match(/\.filter\(exercise => exercise\.sets\.length\)\.map\(\(\{([^}]+)\}\)/);
  assert.ok(pick, 'the fields finishWorkout saves');
  assert.ok(!/\bdone\b/.test(pick[1]), 'done is never saved with a finished workout');
  // Each field is named: a spread (...rest) would carry done and every other draft field into the saved workout.
  assert.ok(!pick[1].includes('...'), 'no spread in the fields saved');
  assert.deepEqual(pick[1].split(',').map(field => field.trim()).filter(Boolean),
    ['exerciseId', 'sets', 'plannedSets', 'repRange', 'lowerNext', 'backedOff', 'targetSource', 'note'], 'exactly main\'s fields');
});

// ---------- the Done box's chips and the warm-up hint (review fixes, 2026-12-08) ----------
test('chips: one for each run at the same weight, unit and kind, in the order done', () => {
  const sets = [warm(45, 10), warm(45, 8), set(185, 8), set(185, 8), set(185, 7), set(190, 5), { weight: 84, unit: 'kg', reps: 5, rir: 1 }];
  assert.deepEqual(p(O.setRuns(sets)), [
    { weight: 45, unit: 'lb', warmup: true, reps: [10, 8], indexes: [0, 1] },
    { weight: 185, unit: 'lb', warmup: false, reps: [8, 8, 7], indexes: [2, 3, 4] },
    { weight: 190, unit: 'lb', warmup: false, reps: [5], indexes: [5] },
    { weight: 84, unit: 'kg', warmup: false, reps: [5], indexes: [6] }]);
});
test('chips: a warm-up between working sets at the same weight splits the run', () => {
  assert.deepEqual(p(O.setRuns([set(100, 8), warm(100, 5), set(100, 8)])).map(run => run.indexes), [[0], [1], [2]]);
  assert.deepEqual(p(O.setRuns([])), []);
});
test('the warm-up hint: before the open exercise\'s first set, until a warm-up is logged anywhere', () => {
  const day = [planned('bench', 3, [set(185, 8)], { done: true }), planned('ohp', 3)];
  assert.equal(O.warmupHint(day, 'ohp'), true);
  assert.equal(O.warmupHint(day, 'bench'), false, 'not once the open exercise has a set');
  assert.equal(O.warmupHint(day, null), false, 'not with no open exercise');
  assert.equal(O.warmupHint([planned('bench', 3, [warm(95, 10)], { done: true }), planned('ohp', 3)], 'ohp'), false, 'not after a warm-up');
});
if (failures.length) {
  console.error('FAIL logger order: ' + failures.length + ' of ' + (passed + failures.length) + '\n' + failures.join('\n'));
  process.exitCode = 1;
} else console.log('PASS ' + passed + ' logger order tests');
