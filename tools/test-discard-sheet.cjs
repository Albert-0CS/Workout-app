// Tests for the logger's Discard workout question (discard-sheet.js, Feel run F3, 2026-12-21): the personal line and the
// words under it. Run: node tools/test-discard-sheet.cjs
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.join(__dirname, '..');
const sheet = require(path.join(root, 'discard-sheet.js'));

const passed = [];
const test = (name, run) => { run(); passed.push(name); };
const START = '2026-12-21T10:00:00.000Z';
const at = minutes => Date.parse(START) + minutes * 60000;
const sets = n => Array.from({ length: n }, () => ({ weight: 100, unit: 'lb', reps: 8 }));

test('the plan\'s example: name, minutes and sets', () => {
  const workout = { name: 'Push A', startedAt: START, exercises: [{ exerciseId: 'a', sets: sets(4) }, { exerciseId: 'b', sets: sets(5) }] };
  assert.equal(sheet.line(workout, at(42.5)).text, 'Push A · 42 min · 9 sets logged');
  assert.deepEqual(sheet.line(workout, at(42)).parts, ['Push A', '42 min', '9 sets logged']);
});

test('warm-ups count: every set goes when the workout is discarded', () => {
  const workout = { name: 'Legs', startedAt: START, exercises: [{ exerciseId: 'a', sets: [{ warmup: true }, { reps: 5 }] }] };
  assert.equal(sheet.line(workout, at(5)).text, 'Legs · 5 min · 2 sets logged');
});

test('one set, none, and the words under the line', () => {
  assert.equal(sheet.line({ name: 'A', startedAt: START, exercises: [{ sets: sets(1) }] }, at(3)).text, 'A · 3 min · 1 set logged');
  assert.equal(sheet.line({ name: 'A', startedAt: START, exercises: [{ sets: [] }] }, at(3)).text, 'A · 3 min · no sets logged');
  assert.equal(sheet.line({ name: 'A', startedAt: START, exercises: [] }, at(3)).sets, 0);
  assert.equal(sheet.loss(0), 'Nothing has been logged yet.');
  assert.equal(sheet.loss(1), 'The set you logged is deleted. This can\u2019t be undone.');
  assert.equal(sheet.loss(9), 'The sets you logged are deleted. This can\u2019t be undone.');
});

test('the time: under a minute, hours, and none when it is unknown or 12 hours old', () => {
  assert.equal(sheet.duration(START, at(0.5)), 'just started');
  assert.equal(sheet.duration(START, at(1)), '1 min');
  assert.equal(sheet.duration(START, at(60)), '1 h');
  assert.equal(sheet.duration(START, at(65)), '1 h 5 min');
  assert.equal(sheet.duration(START, at(-5)), 'just started');   // a clock moved back
  assert.equal(sheet.duration(START, at(12 * 60)), null);
  assert.equal(sheet.duration(undefined, at(5)), null);           // a draft from before start times
  assert.equal(sheet.duration('not a date', at(5)), null);
  assert.equal(sheet.line({ name: 'Old', exercises: [{ sets: sets(2) }] }, at(5)).text, 'Old · 2 sets logged');
});

test('a missing or blank name is "Workout"; odd shapes do not throw', () => {
  assert.equal(sheet.line({ name: '  ', startedAt: START, exercises: [] }, at(2)).parts[0], 'Workout');
  assert.equal(sheet.line({}, at(2)).text, 'Workout · no sets logged');
  assert.equal(sheet.line(null, at(2)).text, 'Workout · no sets logged');
  assert.equal(sheet.line({ name: 'X', exercises: [null, { sets: 'x' }, { sets: sets(3) }] }, at(2)).sets, 3);
});

test('the logger asks through it, discarding is unchanged, and it is in the offline set and the page', () => {
  const logger = fs.readFileSync(path.join(root, 'workout.js'), 'utf8');
  const handler = logger.slice(logger.indexOf("$('#discard-workout').addEventListener('click'"));
  assert.match(handler.slice(0, 600), /discardSheet\?\.ask\(draftUnsaved \? \{ \.\.\.withDetails\(draft\), startedAt: null \} : withDetails\(draft\), event\.currentTarget\)/);
  assert.match(handler.slice(0, 900), /workoutStorage\.discard\(draftSnapshot\)/);
  const html = fs.readFileSync(path.join(root, 'workout.html'), 'utf8');
  assert.ok(html.indexOf('src="discard-sheet.js"') > 0 && html.indexOf('src="discard-sheet.js"') < html.indexOf('src="workout.js"'), 'workout.html loads discard-sheet.js before workout.js');
  assert.match(fs.readFileSync(path.join(root, 'service-worker.js'), 'utf8'), /'discard-sheet\.js'/);
});

console.log(`PASS: discard sheet, ${passed.length} tests`);
