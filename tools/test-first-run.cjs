// The first run (2026-12-19, UX run U4): who sees it, its steps and where they lead (first-run.js), and the targets
// setup's screens (target-steps.js) with the record they save. Run: node tools/test-first-run.cjs
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const F = require('../first-run.js');
const T = require('../target-steps.js');
const D = require('../nutrition-data.js');
const waiting = [];
let passed = 0;
const test = (name, run) => waiting.push([name, run]);

const store = pairs => ({ length: Object.keys(pairs).length, key: i => Object.keys(pairs)[i], getItem: key => pairs[key] ?? null });
const key = name => `workout-optimizer:${name}`;

test('localStorage: each kind of saved data alone counts, and nothing the app keeps for itself does', () => {
  assert.equal(F.hasSavedKeys(store({})), false);
  const source = fs.readFileSync(path.join(root, 'workout-storage.js'), 'utf8');
  const names = [...source.slice(0, source.indexOf('};')).matchAll(/'workout-optimizer:([a-z-]+)'/g)].map(m => m[1]);
  assert.ok(names.includes('workouts') && names.includes('draft') && names.includes('bodyweight') && names.length > 10, names.join());
  const own = ['weight-unit', 'keep-asked'];
  for (const name of names) assert.equal(F.hasSavedKeys(store({ [key(name)]: '[{"id":"a"}]' })), !own.includes(name), name);
  for (const name of ['welcome', 'progress-view', 'rest-sound']) assert.equal(F.hasSavedKeys(store({ [key(name)]: 'x' })), false, name);
  assert.equal(F.hasSavedKeys(store({ [key('something-new')]: '1' })), true, 'a key this file does not know counts');
  assert.equal(F.hasSavedKeys(store({ [key('workouts')]: '{broken' })), true, 'data that cannot be read counts');
  assert.equal(F.hasSavedKeys(store({ [key('workouts')]: '[]', 'another-app': 'x' })), false, 'an empty list, and another app on this address');
});

test('localStorage that cannot be read counts as data', () => {
  assert.equal(F.hasSavedKeys(null), true);
  assert.equal(F.hasSavedKeys({ length: 1, key: () => key('workouts'), getItem: () => { throw new Error('SecurityError'); } }), true);
});

// A stand-in database. stores: { name: count }; how: what goes wrong.
const STORES = ['foods', 'meals', 'entries', 'targets', 'measurements', 'photos', 'photoImages', 'settings', 'deleted'];
function fakeIdb({ stores = {}, how = null }) {
  const it = { closed: 0, aborted: 0, modes: [], versions: [] };
  const later = run => setTimeout(run, how === 'slow' ? 60 : 0);
  it.idb = { open(name, version) {
    it.name = name; it.versions.push(version);
    if (how === 'throws') throw new Error('SecurityError');
    const request = { transaction: { abort() { it.aborted++; } } };
    if (how === 'never') return request;
    const tx = { objectStore: store => ({ count() { const count = {}; later(() => { if (how !== 'read-fails') { count.result = stores[store] ?? 0; count.onsuccess?.(); } }); return count; } }) };
    request.result = { objectStoreNames: STORES, close() { it.closed++; }, transaction(names, mode) {
      it.modes.push(mode);
      if (how === 'transaction-throws') throw new Error('InvalidStateError');
      later(() => later(() => (how === 'read-fails' ? tx.onabort() : tx.oncomplete())));
      return tx;
    } };
    later(() => {
      if (how === 'missing') { request.onupgradeneeded(); later(() => request.onerror({ preventDefault() {} })); }
      else if (how === 'fails') request.onerror({ preventDefault() {} });
      else request.onsuccess();
    });
    return request;
  } };
  return it;
}

test('the food database: one record in any store counts; empty or missing does not, and nothing is created', async () => {
  for (const name of STORES) assert.equal(await F.hasSavedFood({ idb: fakeIdb({ stores: { [name]: 1 } }).idb }), true, name);
  const empty = fakeIdb({});
  assert.equal(await F.hasSavedFood({ idb: empty.idb }), false);
  assert.deepEqual([empty.name, empty.versions, empty.modes, empty.closed], ['workout-optimizer-nutrition', [undefined], ['readonly'], 1]);
  const missing = fakeIdb({ how: 'missing' });
  assert.equal(await F.hasSavedFood({ idb: missing.idb }), false);
  assert.equal(missing.aborted, 1, 'the database it would have made is cancelled');
});

test('the food database: a read that fails, is slow, or never answers counts as data', async () => {
  for (const how of ['throws', 'fails', 'transaction-throws', 'read-fails']) assert.equal(await F.hasSavedFood({ idb: fakeIdb({ how }).idb }), true, how);
  assert.equal(await F.hasSavedFood({ idb: undefined }), true, 'no IndexedDB');
  assert.equal(await F.hasSavedFood({ idb: fakeIdb({ how: 'never' }).idb, timeoutMs: 20 }), true, 'never answers');
  const slow = fakeIdb({ how: 'slow' });
  assert.equal(await F.hasSavedFood({ idb: slow.idb, timeoutMs: 20 }), true, 'slow');
  await new Promise(resolve => setTimeout(resolve, 80));
  assert.equal(slow.closed, 1, 'a connection that opens late is closed');
});

test('who sees what at the top of Home', () => {
  const at = given => F.shows({ data: false, ...given });
  assert.equal(at({}), 'steps');
  assert.equal(at({ installed: true }), 'steps', 'a new installed app starts empty');
  assert.equal(at({ preview: true }), 'none');
  assert.equal(at({ dismissed: true }), 'none');
  assert.equal(at({ done: true }), 'line');
  assert.equal(at({ done: true, installed: true }), 'none');
  assert.equal(at({ data: true }), 'install', 'with data: the install card, as before');
  assert.equal(at({ data: true, installed: true }), 'none');
  assert.equal(F.shows({}), 'install', 'not known is data');
  for (const done of [true, false]) for (const installed of [true, false]) for (const dismissed of [true, false]) for (const preview of [true, false])
    assert.notEqual(F.shows({ data: true, done, installed, dismissed, preview }), 'steps', 'never with data');
});

test('the steps, where they lead, and what a visit keeps', () => {
  assert.deepEqual(F.goals.map(goal => goal.key), ['lose', 'hold', 'gain', 'log']);
  assert.deepEqual([F.stepsFor(null), F.stepsFor('log')], [['goal', 'program', 'targets'], ['goal', 'program']]);
  assert.equal(F.destination({}), null);
  assert.equal(F.destination({ goal: 'lose' }), null, 'a goal alone opens nothing');
  assert.equal(F.destination({ goal: 'log', program: true }), 'program.html?new=1');
  // The goal after '#', never in the query the host receives (security pass 2026-12-21, S1).
  assert.equal(F.destination({ goal: 'hold', targets: true }), 'nutrition.html?targets=1#goal=hold');
  assert.equal(F.destination({ goal: 'gain', program: true, targets: true }), 'nutrition.html?targets=1&then=program#goal=gain');
  for (const goal of ['lose', 'hold', 'gain']) for (const program of [false, true]) assert.ok(!F.destination({ goal, program, targets: true }).split('#')[0].includes('goal'), 'no goal in the query');
  assert.equal(F.destination({ targets: true }), 'nutrition.html?targets=1');
  for (const { key: goal } of F.goals) if (goal !== 'log') assert.ok(D.goals.includes(goal), `${goal} is a goal of the targets setup`);
  const fresh = { step: 'goal', goal: null, program: false, done: false };
  for (const text of [null, '', '{', '7', '{"step":"x","goal":"y","program":1,"done":"yes"}', '{"step":"targets","goal":"log"}']) {
    assert.deepEqual({ ...F.readVisit(text), goal: null }, fresh, String(text));
  }
  assert.deepEqual(F.readVisit('{"step":"targets","goal":"gain","program":true}'), { step: 'targets', goal: 'gain', program: true, done: false });
});

test('the setup\'s screens: one question each, no pace for Hold, and only its own message', () => {
  const all = ['sex', 'birthYear', 'height', 'weight', 'bodyFat', 'activity', 'goal', 'pace'];
  assert.deepEqual(T.list({ goal: 'lose' }), all);
  assert.deepEqual(T.list({ goal: 'hold' }), all.slice(0, -1));
  assert.ok(T.isLast({ goal: 'hold' }, 'goal') && !T.isLast({ goal: 'gain' }, 'goal') && T.isLast({ goal: 'gain' }, 'pace'));
  assert.equal(T.move({ goal: 'lose' }, 'sex', -1), 'sex');
  assert.equal(T.move({ goal: 'lose' }, 'sex', 1), 'birthYear');
  assert.equal(T.move({ goal: 'hold' }, 'goal', 1), 'goal');
  const { errors } = D.readSetup({ goal: 'lose', pace: 0.5 }, { unit: 'kg', year: 2026 });
  assert.deepEqual(Object.keys(T.errorsOn(errors, 'height')), ['height']);
  assert.deepEqual(T.errorsOn(errors, 'goal'), {});
  assert.equal(T.firstWrong({ goal: 'lose' }, errors), 'sex');
  // The first run has just asked the goal: it is left out, and with Maintain the activity is last.
  assert.deepEqual(T.list({ goal: 'gain', goalGiven: true }), all.filter(key => key !== 'goal'));
  assert.ok(T.isLast({ goal: 'hold', goalGiven: true }, 'activity') && T.isLast({ goal: 'lose', goalGiven: true }, 'pace'));
  // Every message readSetup can give has a screen to show it on.
  for (const name of [...fs.readFileSync(path.join(root, 'nutrition-data.js'), 'utf8').match(/function readSetup[\s\S]*?\n {2}}/)[0].matchAll(/errors\.([a-zA-Z]+) =/g)].map(m => m[1])) assert.ok(all.includes(name), name);
});

// tools/fixtures/targets-before-u4.json: records made by a173889's nutrition-data.js, with the setup on one screen.
test('the same answers, given screen by screen, save the same record as before', () => {
  const fields = { sex: ['sex'], birthYear: ['birthYear'], height: ['cm', 'ft', 'inch'], weight: ['weight'], bodyFat: ['bodyFat'], activity: ['activity'], goal: ['goal'], pace: ['pace'] };
  const cases = JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'targets-before-u4.json'), 'utf8'));
  assert.equal(cases.length, 4);
  for (const { name, unit, raw, record } of cases) for (const goalGiven of [false, true]) {
    const draft = { goalGiven, sex: null, birthYear: '', cm: '', ft: '', inch: '', weight: '', bodyFat: '', activity: null, goal: 'lose', pace: 0.5 };
    if (goalGiven) Object.assign(draft, { goal: raw.goal, pace: raw.goal === 'hold' ? null : D.targetSettings.startPace[raw.goal] });
    let step = 'sex';
    for (;;) {
      for (const field of fields[step]) draft[field] = raw[field];
      if (step === 'goal') draft.pace = raw.goal === 'hold' ? null : D.targetSettings.startPace[raw.goal];
      assert.deepEqual(T.errorsOn(D.readSetup(draft, { unit, year: 2026 }).errors, step), {}, `${name}: ${step}`);
      if (T.isLast(draft, step)) break;
      step = T.move(draft, step, 1);
    }
    const { ok, values } = D.readSetup(draft, { unit, year: 2026 });
    assert.ok(ok, name);
    const ref = D.styledCalc(D.calculateTargets(values), values, 'balanced');
    const made = D.styleRecord(D.targetRecord({ from: '2026-12-19', now: '2026-12-19T12:00:00.000Z', values: { kcal: ref.kcal, protein: ref.protein, carbs: ref.carbs, fat: ref.fat }, calc: ref, inputs: values }), 'balanced', null, ref.applied);
    assert.equal(JSON.stringify(made), JSON.stringify(record), name);
  }
});

test('nothing new is saved: first-run.js writes only the visit\'s own note', () => {
  const source = fs.readFileSync(path.join(root, 'first-run.js'), 'utf8');
  assert.ok(!/localStorage\.(setItem|removeItem|clear)|readwrite|createObjectStore|deleteDatabase/.test(source));
  assert.equal(source.match(/\.setItem\(/g).length, 1);
  assert.ok(source.includes('sessionStorage.setItem(visitKey'));
  assert.ok(!/innerHTML/.test(source));
});

(async () => {
  for (const [name, run] of waiting) {
    try { await run(); passed++; } catch (error) { console.error(`FAIL: ${name}`); throw error; }
  }
  console.log(`PASS: first run and the targets setup's screens, ${passed} tests.`);
})().catch(error => { console.error(error); process.exit(1); });
