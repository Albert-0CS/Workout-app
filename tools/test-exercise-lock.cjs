// Tests for the exercise ID lock in tools/exercise-lock.cjs. Run: node tools/test-exercise-lock.cjs
const assert = require('node:assert/strict');
const L = require('./exercise-lock.cjs');

const RETIRED = { 'assisted-dip': 'removed on purpose', 'assisted-pull-up': 'removed on purpose' };
const lock = { ids: ['leg-press', 'romanian-deadlift'], retired: RETIRED };
const passed = [];
const test = (name, run) => { run(); passed.push(name); };

test('IDs are read from the library cards, as the app reads them', () => {
  const html = '<a class="exercise-result-link" href="leg-press.html">Leg Press</a> <a class="other" href="x.html"></a>' +
    '<a class="exercise-result-link" href="romanian-deadlift.html">RDL</a>';
  assert.deepEqual(L.catalogIds(html), ['leg-press', 'romanian-deadlift']);
});

test('a lock that matches the catalog passes', () => {
  const result = L.checkLock(lock, ['romanian-deadlift', 'leg-press']);
  assert.equal(result.ok, true);
  assert.equal(L.explain(result), '');
});

test('a locked ID missing from the catalog fails, with its name in the message', () => {
  const result = L.checkLock(lock, ['leg-press']);
  assert.equal(result.ok, false);
  assert.deepEqual(result.missing, ['romanian-deadlift']);
  assert.match(L.explain(result), /missing from the catalog: romanian-deadlift/);
});

test('a new ID passes and is reported, and --update adds it', () => {
  const result = L.checkLock(lock, ['leg-press', 'romanian-deadlift', 'zercher-squat']);
  assert.equal(result.ok, true);
  assert.deepEqual(result.added, ['zercher-squat']);
  assert.deepEqual(L.updateLock(lock, ['leg-press', 'romanian-deadlift', 'zercher-squat']).ids, ['leg-press', 'romanian-deadlift', 'zercher-squat']);
});

test('--update never drops a locked ID and never adds a retired one', () => {
  const next = L.updateLock(lock, ['leg-press', 'assisted-dip', 'hack-squat']);
  assert.deepEqual(next.ids, ['hack-squat', 'leg-press', 'romanian-deadlift']);
  assert.deepEqual(next.retired, RETIRED);
  assert.equal(L.checkLock(next, ['leg-press', 'hack-squat']).ok, false, 'romanian-deadlift is still missing, so the check still fails');
});

test('a retired ID that returns to the catalog fails, and one both locked and retired fails', () => {
  const back = L.checkLock(lock, ['leg-press', 'romanian-deadlift', 'assisted-pull-up']);
  assert.equal(back.ok, false);
  assert.deepEqual([back.revived, back.added], [['assisted-pull-up'], []]);
  assert.match(L.explain(back), /removed on purpose/);
  const clash = L.checkLock({ ids: ['leg-press', 'assisted-dip'], retired: RETIRED }, ['leg-press']);
  assert.deepEqual([clash.ok, clash.clash], [false, ['assisted-dip']]);
});

test('the real lock holds against the real catalog, and keeps the two assisted machines retired', () => {
  const real = L.readLock();
  const ids = L.readCatalog();
  assert.equal(L.checkLock(real, ids).ok, true, L.explain(L.checkLock(real, ids)));
  for (const id of ['assisted-dip', 'assisted-pull-up']) {
    assert.ok(id in real.retired, `${id} is retired`);
    assert.ok(!real.ids.includes(id) && !ids.includes(id), `${id} is neither locked nor in the catalog`);
  }
  assert.deepEqual([...real.ids], [...new Set(real.ids)].sort(), 'sorted, no repeats');
});

console.log(`PASS: ${passed.length} exercise ID lock tests`);
