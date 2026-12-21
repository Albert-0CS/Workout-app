// Tests for the copy of today's food numbers (food-glance.js, Feel run 2, G2, 2026-12-21): what it holds, its check, the
// day, unit, restore and wipe rules, that it is never in a backup, and that the phone's ec47b60 is unaffected by its key.
// Run: node tools/test-food-glance.cjs
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.join(__dirname, '..');
const read = name => fs.readFileSync(path.join(root, name), 'utf8');
const N = require(path.join(root, 'nutrition-data.js'));

// A stand-in localStorage.
function makeStore(initial = {}) {
  const map = new Map(Object.entries(initial));
  return {
    map,
    get length() { return map.size; },
    key: i => [...map.keys()][i] ?? null,
    getItem: key => (map.has(key) ? map.get(key) : null),
    setItem: (key, value) => { map.set(key, String(value)); },
    removeItem: key => { map.delete(key); },
    clear: () => map.clear(),
  };
}
function loadGlance(store = makeStore()) {
  const sandbox = { window: {}, localStorage: store };
  sandbox.globalThis = sandbox;
  vm.runInNewContext(read('food-glance.js'), sandbox);
  return { G: sandbox.window.foodGlance, store };
}

// Values made in the module's own context: compared as plain data.
const same = (a, b, message) => assert.deepEqual(JSON.parse(JSON.stringify(a)), JSON.parse(JSON.stringify(b)), message);
const passed = [];
const test = (name, run) => { run(); passed.push(name); };
const DAY = '2026-12-21';
const NOW = '2026-12-21T08:00:00.000Z';
const oats = { id: 'oats', name: 'Oats', brand: null, base: 'g', nutrients: { kcal: 389, protein: 16.9, carbs: 66.3, fat: 6.9 }, servings: [] };
const entry = (food, amount, extra = {}) => N.makeEntry({ food, amount, unit: 'g', day: DAY, slot: 'breakfast', id: `${food.id}-${amount}`, now: NOW, ...extra });
const target = { from: DAY, kcal: 2000, protein: 150, carbs: 200, fat: 60 };
const water = N.addWater(N.addWater(null, 500, { day: DAY, now: NOW }).record, 250, { day: DAY, now: NOW }).record;
const steps = N.makeSteps({ day: DAY, steps: 6500, now: NOW });
const reads = (over = {}) => ({ day: DAY, unit: 'kg', entries: [entry(oats, 120)], target, todayTarget: target, targetsOff: false,
  extras: { water, steps }, waterGoal: null, stepGoal: null, ...over });

test('build: the same words and numbers the screens drew before (daySummary, waterSummary, stepsSummary)', () => {
  const { G } = loadGlance();
  const view = G.build(N, reads());
  const summary = N.daySummary([entry(oats, 120)], target);
  assert.equal(view.kcal.text, summary.kcal.text);
  assert.equal(view.kcal.of, summary.kcal.of);
  assert.equal(view.kcal.rest, summary.kcal.rest);
  assert.equal(view.kcal.label, summary.kcal.label);
  same(view.kcal.progress, { fill: summary.kcal.progress.fill, isOver: false });
  same(view.macros.map(line => [line.key, line.text, line.unit, line.rest, line.label]),
    summary.macros.map(line => [line.key, line.text, line.unit, line.rest, line.label]));
  const w = N.waterSummary(water, null, 'kg');
  same([view.water.text, view.water.goalText, view.water.label, view.water.fill, view.water.percent], [w.text, w.goalText, w.label, w.fill, w.percent]);
  assert.equal(view.lastAdd, 250, 'Undo takes back the last add');
  assert.equal(view.steps.text, '6,500');
  assert.equal(view.setTargets, false);
  assert.equal(view.note, null, 'with targets and food: no note');
  assert.equal(view.style, null, 'targets typed by hand have no diet style');
  assert.equal(G.build(N, reads({ target: { ...target, style: 'keto' } })).style, N.styleName('keto'));
});

test('build: the Nutrition notes, as nutrition.js worded them', () => {
  const { G } = loadGlance();
  assert.equal(G.build(N, reads({ entries: [] })).note, 'Nothing logged yet today. Tap Add food after you eat, and it adds up here.');
  assert.equal(G.build(N, reads({ entries: [], isToday: false })).note, 'Nothing logged on this day.');
  const plain = G.build(N, reads({ target: null, todayTarget: null }));
  assert.equal(plain.note, 'Totals for the day. Calorie and macro targets are not set up yet.');
  assert.equal(plain.setTargets, true);
  assert.equal(plain.kcal.progress, null);
  assert.equal(G.build(N, reads({ target: null, todayTarget: null, targetsOff: true })).note, 'Totals for the day. Your targets are turned off.');
  assert.equal(G.build(N, reads({ target: null })).note, 'Totals for the day. No targets were set for this day.');
  const dry = G.build(N, reads({ extras: { water: null, steps: null } }));
  assert.equal(dry.water.ml, 0);
  assert.equal(dry.lastAdd, null);
  assert.equal(dry.steps.steps, 0);
});

test('the copy holds only what the screens show: no food names, entries, ids, times, weight or profile', () => {
  const { G, store } = loadGlance();
  assert.equal(G.write(G.build(N, reads())), true);
  const text = store.getItem(G.KEY);
  const copy = JSON.parse(text);
  same(Object.keys(copy).sort(), ['day', 'empty', 'fibre', 'hasTarget', 'hold', 'kcal', 'lastAdd', 'macros', 'note', 'setTargets', 'steps', 'style', 'unit', 'v', 'water'].sort());
  same(Object.keys(copy.kcal).sort(), ['eaten', 'label', 'of', 'progress', 'rest', 'text'].sort());
  same(Object.keys(copy.water).sort(), ['done', 'fill', 'goalText', 'label', 'ml', 'percent', 'text', 'unit'].sort());
  same(Object.keys(copy.steps).sort(), ['done', 'fill', 'goalText', 'label', 'percent', 'steps', 'text'].sort());
  assert.ok(!/Oats|oats-120|breakfast|T08:00/.test(text), 'no food name, entry id, slot or time');
  assert.ok(text.length < 2000, `small: ${text.length} characters`);
  // Extra fields on a view never reach the copy.
  G.write({ ...G.build(N, reads()), entries: [entry(oats, 120)], profile: { weightKg: 80 } });
  assert.ok(!/Oats|weightKg/.test(store.getItem(G.KEY)));
});

test('read: today in this unit only; another unit, version or shape is removed; another day is never shown', () => {
  const { G, store } = loadGlance();
  G.write(G.build(N, reads()));
  assert.equal(G.read(DAY, 'kg').kcal.text, '467');
  assert.equal(G.read(DAY, 'lb'), null, 'the unit changed: water would be in the wrong unit');
  assert.equal(store.getItem(G.KEY), null, 'and the copy is gone');
  G.write(G.build(N, reads()));
  assert.equal(G.read('2026-12-22', 'kg'), null, 'a new day: never yesterday\'s numbers');
  assert.equal(JSON.parse(store.getItem(G.KEY)).day, DAY, 'left for the next write, which replaces it (Fable C2)');
  G.write(G.build(N, reads({ day: '2026-12-22' })));
  assert.equal(JSON.parse(store.getItem(G.KEY)).day, '2026-12-22', 'replaced by the new day\'s copy');
  assert.equal(G.read(DAY, 'kg'), null, 'and the day before is not shown either');
  for (const bad of ['{', '[]', '"x"', '42', JSON.stringify({ v: 2 }),
    JSON.stringify({ ...G.pack(G.build(N, reads())), v: 2 }),
    JSON.stringify({ ...G.pack(G.build(N, reads())), day: '21-12-2026' }),
    JSON.stringify({ ...G.pack(G.build(N, reads())), macros: [] }),
    JSON.stringify({ ...G.pack(G.build(N, reads())), kcal: { text: 1 } }),
    JSON.stringify({ ...G.pack(G.build(N, reads())), note: 'x'.repeat(500) }),
    JSON.stringify({ ...G.pack(G.build(N, reads())), lastAdd: -5 })]) {
    store.setItem(G.KEY, bad);
    assert.equal(G.read(DAY, 'kg'), null, bad.slice(0, 40));
    assert.equal(store.getItem(G.KEY), null, 'a copy that fails its check is removed');
  }
  assert.equal(G.read(DAY, 'kg'), null, 'no copy: null');
});

test('write: same numbers write nothing new; a bad view clears; a full or blocked storage never throws', () => {
  const { G, store } = loadGlance();
  let writes = 0;
  const set = store.setItem;
  store.setItem = (key, value) => { writes++; set(key, value); };
  G.write(G.build(N, reads()));
  G.write(G.build(N, reads()));
  assert.equal(writes, 1);
  assert.equal(G.write({ ...G.build(N, reads()), day: 'nope' }), false);
  assert.equal(store.getItem(G.KEY), null, 'a view that fails the check leaves no copy');
  store.setItem = () => { throw new Error('QuotaExceededError'); };
  assert.equal(G.write(G.build(N, reads())), false);
  const blocked = { getItem() { throw new Error('SecurityError'); }, setItem() { throw new Error('SecurityError'); }, removeItem() { throw new Error('SecurityError'); } };
  assert.equal(G.read(DAY, 'kg', blocked), null);
  assert.equal(G.write(G.build(N, reads()), blocked), false);
  assert.doesNotThrow(() => G.clear(blocked));
});

test('restore and wipe: home-data.js drops the copy before a restore, and a database made from nothing drops it', () => {
  const { G } = loadGlance();
  const data = read('home-data.js');
  const restore = data.slice(data.indexOf('async function restoreNow'));
  const clearAt = restore.indexOf('window.foodGlance.clear()');
  assert.ok(clearAt > 0 && clearAt < restore.indexOf('storage.restoreBackup('), 'cleared before the restore changes anything');
  assert.ok(restore.includes(`localStorage.removeItem('${G.KEY}')`), 'Settings (no food-glance.js) names the same key');
  // nutrition-storage.js's upgrade from version 0 clears it, through foodGlance or by the key's name.
  const storageCode = read('nutrition-storage.js');
  assert.ok(storageCode.includes(`removeItem('${G.KEY}')`), 'the storage names the same key');
  for (const withGlance of [true, false]) {
    const store = makeStore({ [G.KEY]: 'x', 'workout-optimizer:workouts': '[]' });
    const made = [];
    const db = { createObjectStore: name => { made.push(name); return { createIndex() {} }; } };
    let upgrade = null;
    const window = { nutritionData: N, localStorage: store, indexedDB: { open: () => { const request = {}; setTimeout(() => {}); upgrade = request; return request; } } };
    if (withGlance) { const sandbox = { window: {}, localStorage: store }; sandbox.globalThis = sandbox; vm.runInNewContext(read('food-glance.js'), sandbox); window.foodGlance = sandbox.window.foodGlance; }
    // Run the upgrade step itself: pull it out of the module by name.
    const source = storageCode.slice(storageCode.indexOf('  function upgrade(db, oldVersion) {'), storageCode.indexOf('  const forget = db =>'));
    const run = new vm.Script(`(function (root) { ${source}; return upgrade; })`).runInNewContext({})(window);
    run(db, 1);
    assert.equal(store.getItem(G.KEY), 'x', 'an existing database: kept');
    run(db, 0);
    assert.equal(store.getItem(G.KEY), null, `made from nothing: removed (${withGlance ? 'foodGlance' : 'the key by name'})`);
    assert.equal(store.getItem('workout-optimizer:workouts'), '[]', 'nothing else is touched');
    assert.ok(made.includes('entries'));
    void upgrade;
  }
});

test('never in a backup, never sent: exportAll has fixed fields, and no file that builds a backup or a request reads the key', () => {
  const { G } = loadGlance();
  const ws = read('workout-storage.js');
  const exportAll = ws.slice(ws.indexOf('function exportAll('), ws.indexOf('const readUnit = () =>'));
  assert.ok(!/localStorage\.key\(|Object\.keys\(localStorage\)|food-shown/.test(exportAll), 'exportAll names its fields');
  for (const name of fs.readdirSync(root).filter(file => file.endsWith('.js') && !['food-glance.js', 'home-data.js', 'nutrition-storage.js', 'workout-storage.js'].includes(file))) {
    assert.ok(!read(name).includes('food-shown'), `${name} does not name the key`);
  }
  assert.ok(!/fetch\(|XMLHttpRequest|sendBeacon|navigator\.|postMessage/.test(read('food-glance.js')), 'food-glance.js sends nothing');
  // The backup's size line and the first run's "has data" test use the colon prefix: this key has a dot.
  assert.ok(!G.KEY.startsWith('workout-optimizer:'));
});

test('the phone\'s ec47b60 meets the key safely: the first run still opens, the size line is unchanged, a backup has no copy', () => {
  const { G } = loadGlance();
  const snapshot = process.env.EC47B60_ROOT || '/private/tmp/claude-501/s/965652555607/scratchpad/feel-rir/ec47b60';
  const here = [['this build', root]];
  if (fs.existsSync(path.join(snapshot, 'first-run.js'))) here.push(['ec47b60', snapshot]); else console.log('  (ec47b60 snapshot not found: checked against this build only)');
  const copy = JSON.stringify(G.pack(G.build(N, reads())));
  for (const [label, dir] of here) {
    const code = name => fs.readFileSync(path.join(dir, name), 'utf8');
    assert.ok(!code('workout-storage.js').includes('food-shown') || label === 'this build', `${label}: workout-storage.js never names it`);
    // first-run.js's hasSavedKeys: a store with only the copy counts as empty, so the welcome still shows.
    const fr = code('first-run.js');
    const prefixLine = fr.match(/const prefix = '([^']+)';/);
    assert.ok(prefixLine, `${label}: first-run.js keeps its prefix`);
    assert.ok(!G.KEY.startsWith(prefixLine[1]), `${label}: the copy is not counted as saved data by the first run`);
    // workout-storage.js in that build: run exportAll and storageUsed with the copy in the store.
    const store = makeStore({ [G.KEY]: copy });
    const sandbox = { window: {}, localStorage: store, console, navigator: {}, crypto: globalThis.crypto };
    sandbox.globalThis = sandbox;
    vm.runInNewContext(code('workout-storage.js'), sandbox);
    const WS = sandbox.window.workoutStorage;
    const backup = WS.exportAll(new Date(NOW));
    assert.ok(!JSON.stringify(backup).includes('467'), `${label}: the backup has none of the copy`);
    assert.equal(WS.storageUsed(store), 0, `${label}: the size line does not count it`);
    same(WS.readWorkouts(), [], `${label}: reads its own data as before`);
  }
});

test('the pages load food-glance.js before the code that paints from it, and it is in the offline set', () => {
  for (const [page, after] of [['index.html', 'home-nutrition.js'], ['nutrition.html', 'nutrition.js']]) {
    const html = read(page);
    const at = html.indexOf('src="food-glance.js"');
    assert.ok(at > 0 && at < html.indexOf(`src="${after}"`) && html.indexOf('src="nutrition-data.js"') < at, `${page}: nutrition-data.js, food-glance.js, ${after}`);
    // Before app-navigation.js (blocking="render"): it has run before the first frame.
    assert.ok(at < html.indexOf('src="app-navigation.js"'), `${page}: before the render-blocking script`);
    assert.ok(/src="food-glance\.js" defer/.test(html), `${page}: deferred, in order`);
  }
  assert.match(read('service-worker.js'), /'food-glance\.js'/);
  assert.ok(!/innerHTML|outerHTML|insertAdjacentHTML/.test(read('food-glance.js')));
  // Both screens paint from it before the read, and write it after a full read of today.
  const home = read('home-nutrition.js');
  assert.ok(home.indexOf('G.read(D.dayKey(), unitNow())') > 0 && home.indexOf('G.read(D.dayKey(), unitNow())') < home.lastIndexOf('refresh()'));
  assert.match(home, /G\.write\(view\)/);
  const page = read('nutrition.js');
  assert.ok(page.indexOf('G.read(state.today, unitNow())') < page.indexOf('S.open().then'), 'Nutrition paints before it opens the database');
  assert.match(page, /if \(state\.shown === state\.today && state\.loaded === state\.today && D\.dayKey\(\) === state\.today\) G\.write\(\{ \.\.\.view, hold: promptRoom\(\) \}\)/);
});

test('exactly the packed keys (security C3), and the room kept for the 2 kg prompt', () => {
  const { G, store } = loadGlance();
  const good = JSON.parse(JSON.stringify(G.pack(G.build(N, reads()))));
  assert.ok(G.check(good));
  const extra = [
    ['top level', { ...good, secret: 'x' }],
    ['kcal', { ...good, kcal: { ...good.kcal, secret: 'x' } }],
    ['a bar', { ...good, kcal: { ...good.kcal, progress: { ...good.kcal.progress, secret: 1 } } }],
    ['a macro', { ...good, macros: good.macros.map((line, i) => (i ? line : { ...line, secret: 'x' })) }],
    ['water', { ...good, water: { ...good.water, secret: 1 } }],
    ['steps', { ...good, steps: { ...good.steps, secret: 1 } }],
    ['hold', { ...good, hold: { height: 80, width: 375, secret: 1 } }],
    ['a missing key', (() => { const c = { ...good }; delete c.hold; return c; })()],
  ];
  for (const [why, copy] of extra) {
    assert.equal(G.check(copy), false, why);
    store.setItem(G.KEY, JSON.stringify(copy));
    assert.equal(G.read(DAY, 'kg'), null, why);
    assert.equal(store.getItem(G.KEY), null, `${why}: removed`);
  }
  for (const [why, hold] of [['zero', { height: 0, width: 375 }], ['too tall', { height: 601, width: 375 }], ['no width', { height: 80, width: 0 }], ['half a pixel width', { height: 80, width: 375.5 }]]) {
    assert.equal(G.check({ ...good, hold }), false, why);
  }
  assert.ok(G.check({ ...good, hold: { height: 96.5, width: 375 } }));
  // Nutrition saves the room; Home (no hold in its view) keeps it, also into a new day (Fable C2); Nutrition says again.
  assert.equal(G.write({ ...G.build(N, reads()), hold: { height: 96.5, width: 375 } }), true);
  G.write(G.build(N, reads({ entries: [] })));
  same(G.read(DAY, 'kg').hold, { height: 96.5, width: 375 }, 'kept through Home\'s write');
  assert.equal(G.read(DAY, 'kg').kcal.text, '0', 'with Home\'s numbers');
  G.write({ ...G.build(N, reads()), hold: null });
  assert.equal(G.read(DAY, 'kg').hold, null, 'Nutrition without the prompt: no room');
  G.write({ ...G.build(N, reads()), hold: { height: 96.5, width: 375 } });
  // The next morning Home opens first: its read finds yesterday's copy (not shown), and its write keeps the room.
  assert.equal(G.read('2026-12-22', 'kg'), null);
  G.write(G.build(N, reads({ day: '2026-12-22' })));
  same(G.read('2026-12-22', 'kg').hold, { height: 96.5, width: 375 }, 'a new day from Home keeps the room the prompt took');
  G.write({ ...G.build(N, reads({ day: '2026-12-22' })), hold: null });
  assert.equal(G.read('2026-12-22', 'kg').hold, null, 'Nutrition\'s own read says again (the prompt gone)');
  assert.equal(G.read('2026-12-22', 'lb'), null);
  G.write(G.build(N, reads({ day: '2026-12-22', unit: 'lb' })));
  assert.equal(G.read('2026-12-22', 'lb').hold, null, 'another unit: the copy was removed, so no room is carried');
  G.write({ ...G.build(N, reads()), hold: { height: 96.5, width: 375 } });
  assert.equal(G.setHold(null), true);
  same([G.read(DAY, 'kg').hold, G.read(DAY, 'kg').kcal.text], [null, '467'], 'Not now: the room goes, the numbers stay');
  G.clear();
  assert.equal(G.setHold({ height: 50, width: 375 }), false, 'no copy: nothing to change');
  assert.equal(store.getItem(G.KEY), null);
});

test('a full browser drops the copy before anything else (workout-storage.js makeRoom, security C2)', () => {
  const { G } = loadGlance();
  const copyText = JSON.stringify(G.pack(G.build(N, reads())));
  const log = JSON.stringify([{ at: NOW }]);
  const store = makeStore({ [G.KEY]: copyText, 'workout-optimizer:coach-log': log });
  // Full while the copy is there: the draft fits once it has gone.
  const set = store.setItem;
  store.setItem = (key, value) => {
    if (store.map.has(G.KEY)) { const error = new Error('full'); error.name = 'QuotaExceededError'; throw error; }
    set(key, value);
  };
  const sandbox = { window: {}, localStorage: store, console, navigator: {}, crypto: globalThis.crypto };
  sandbox.globalThis = sandbox;
  vm.runInNewContext(read('workout-storage.js'), sandbox);
  sandbox.window.workoutStorage.saveDraft({ id: 'd1', startedAt: NOW, exercises: [] }, null);
  assert.equal(store.getItem(G.KEY), null, 'the copy went first');
  assert.equal(store.getItem('workout-optimizer:coach-log'), log, 'the coach\'s log is kept');
  assert.ok(store.getItem('workout-optimizer:draft'), 'and the draft is saved');
});

test('the pages work without food-glance.js, and painting from the copy never animates the bars (review 1, M1, S1, S3)', () => {
  const page = read('nutrition.js');
  assert.match(page, /const G = window\.foodGlance \?\? null;/);
  const start = page.slice(page.indexOf('// ---------- start ----------'));
  assert.ok(start.indexOf('if (!G) {') > 0 && start.indexOf('if (!G) {') < start.indexOf('G.read('), 'checked before the copy is read');
  assert.match(start, /'workout-optimizer:food-glance-reload'/);
  assert.match(page, /if \(still \|\| from === to \|\| calm\(\)\) return;/);
  assert.ok(start.indexOf('still = true;') < start.indexOf('renderSummary(early)') && /finally \{\s*still = false;/.test(start));
  const home = read('home-nutrition.js');
  assert.match(home, /const G = window\.foodGlance \?\? null;/);
  assert.match(home, /if \(D && S && !G\) \{/);
  assert.ok(!/inert = true/.test(page), 'taps on the copy are held and made after the read, never dropped');
  assert.match(page, /else if \(heldTap\) replayTap\(\);/);
});

test('the strip\'s words are the date\'s own in every time zone, also after a zone change (Fable S1)', () => {
  const page = read('nutrition.js');
  const block = page.slice(page.indexOf('  const dateWords = {'), page.indexOf('  const stripRangeNow'));
  assert.equal((block.match(/timeZone: 'UTC'/g) ?? []).length, 4, 'all four formatters work in UTC');
  assert.ok(!/new Date\(y, m - 1/.test(page.slice(page.indexOf('  const dateWords = {'), page.indexOf('  const stripRangeNow') + 3000)),
    'no local-midnight dates in the strip');
  // Made under one zone and used under others, as a page left open through a flight: each in its own Node, made in
  // Los Angeles, then moved east (New York, Tokyo) and west (Honolulu) before formatting.
  const { execFileSync } = require('node:child_process');
  const script = `${block}\nconst out = [];\nfor (const zone of ['America/New_York', 'Asia/Tokyo', 'Pacific/Honolulu']) {\n  process.env.TZ = zone;\n`
    + `  out.push([longDay('2026-12-21'), dateWords.weekday.format(utcDate('2026-12-21')), dateWords.monthYear.format(utcDate('2026-12')), longDay('2026-12-01')].join('|'));\n}\n`
    + 'console.log(JSON.stringify(out));';
  for (const made of ['America/Los_Angeles', 'Asia/Tokyo', 'UTC']) {
    const out = JSON.parse(execFileSync(process.execPath, ['-e', script], { env: { ...process.env, TZ: made }, encoding: 'utf8' }));
    for (const line of out) assert.equal(line, 'Monday, December 21|Mon|December 2026|Tuesday, December 1', `made in ${made}`);
  }
});

console.log(`PASS: food numbers at once, ${passed.length} tests`);
