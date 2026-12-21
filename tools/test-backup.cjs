// Tests for backup, restore and the body-weight log in workout-storage.js. Run: node tools/test-backup.cjs
// workout-storage.js is a browser script, so it runs here in a sandbox with a stand-in for localStorage.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const source = fs.readFileSync(path.join(__dirname, '..', 'workout-storage.js'), 'utf8');
const KEY = name => `workout-optimizer:${name}`;

// A fresh browser: its own storage, no Locks API (navigator: a stand-in, e.g. with storage.persist). failOn: a storage key whose next write throws, like a full disk.
function browser(seed = {}, navigator = {}) {
  const data = new Map(Object.entries(seed).map(([key, value]) => [key, typeof value === 'string' ? value : JSON.stringify(value)]));
  const control = { failOn: null };
  const localStorage = {
    getItem: key => data.has(key) ? data.get(key) : null,
    setItem: (key, value) => {
      if (control.failOn === key) { control.failOn = null; throw new Error('QuotaExceededError'); }
      if (control.full?.(key, data, String(value))) throw new Error('QuotaExceededError');
      data.set(key, String(value));
    },
    removeItem: key => data.delete(key),
    get length() { return data.size; },
    key: i => [...data.keys()][i] ?? null,
  };
  const window = {};
  vm.runInNewContext(source, { window, localStorage, navigator, JSON, Date, Number, Math, Map, Set, Array, Object, String, Promise, Error, RangeError, TypeError });
  return { storage: window.workoutStorage, data, control, get: name => data.get(KEY(name)), json: name => JSON.parse(data.get(KEY(name)) ?? 'null') };
}

const p = value => JSON.parse(JSON.stringify(value)); // a sandbox array or object, made plain for comparing
const set = (weight, reps, extra = {}) => ({ weight, unit: 'lb', reps, ...extra });
const workout = (id, date, sets = [set(135, 8)]) => ({ id, date, name: 'Legs', exercises: [{ exerciseId: 'barbell-back-squat', sets }] });
const PROGRAM = { id: 'p1', name: 'Push Pull Legs', days: [] };
const passed = [];
const test = async (name, run) => { await run(); passed.push(name); };

(async () => {
  await test('a backup round-trips: export, wipe, restore, and everything is back', async () => {
    const workouts = [workout('a', '2026-11-20', [set(95, 10, { warmup: true }), set(135, 8, { rir: 1 })]), { ...workout('b', '2026-11-22'), programDayId: 'legs-a', note: 'hotel gym', format: 2 }];
    const answers = { confirmed: ['a'], setAside: [], oldWarmups: { 'leg-press': false }, stallReset: {} };
    const first = browser({ [KEY('workouts')]: workouts, [KEY('program')]: PROGRAM, [KEY('answers')]: answers, [KEY('weight-unit')]: '"kg"',
      [KEY('bodyweight')]: [{ date: '2026-11-21', weight: 82.4, unit: 'kg' }] });
    const file = JSON.stringify(first.storage.exportAll(new Date('2026-11-28T10:00:00Z')));
    const exported = JSON.parse(file);
    assert.equal(exported.app, 'workout-optimizer');
    assert.equal(exported.version, 2, 'version 2 since the food log joined the backup (2026-12-03)');
    assert.equal(exported.exportedAt, '2026-11-28T10:00:00.000Z');

    const wiped = browser();
    const read = wiped.storage.readBackup(file);
    assert.equal(read.ok, true);
    assert.deepEqual({ ...read.summary }, { workouts: 2, newWorkouts: 2, skipped: 0, weighIns: 1, newWeighIns: 1, program: 'Push Pull Legs', unit: 'kg', exportedAt: '2026-11-28T10:00:00.000Z' });
    const done = await wiped.storage.restoreBackup(read.backup, { useProgram: true });
    assert.deepEqual({ ...done }, { workouts: 2, weighIns: 1, program: true, skipped: 0, deletions: 0 });
    assert.deepEqual(wiped.json('workouts'), workouts, 'every field of every workout comes back, the new ones too');
    assert.deepEqual(wiped.json('program'), PROGRAM);
    assert.equal(wiped.storage.readUnit(), 'kg');
    assert.deepEqual(wiped.json('answers'), answers);
    assert.deepEqual(JSON.parse(JSON.stringify(wiped.storage.readBodyweight())), [{ date: '2026-11-21', weight: 82.4, unit: 'kg' }]);
  });

  await test('a backup never holds the unfinished workout or a coach key', async () => {
    const one = browser({ [KEY('workouts')]: [workout('a', '2026-11-20')], [KEY('draft')]: workout('d', '2026-11-28'), [KEY('coach-key')]: 'sk-ant-secret' });
    const file = JSON.stringify(one.storage.exportAll());
    assert.ok(!file.includes('sk-ant-secret'));
    assert.ok(!file.includes('"d"'));
    assert.deepEqual(Object.keys(JSON.parse(file)).sort(), ['answers', 'app', 'bodyweight', 'deleted', 'exportedAt', 'kind', 'program', 'unit', 'version', 'workouts']);
  });

  await test('restoring merges: what is only in this browser stays, and the browser wins on a shared id', async () => {
    const mine = workout('shared', '2026-11-20', [set(140, 8)]);
    const here = browser({ [KEY('workouts')]: [mine, workout('mine-only', '2026-11-25')], [KEY('bodyweight')]: [{ date: '2026-11-21', weight: 180, unit: 'lb' }] });
    const file = JSON.stringify({ app: 'workout-optimizer', kind: 'backup', version: 1, workouts: [workout('shared', '2026-11-20', [set(999, 1)]), workout('file-only', '2026-11-10')],
      bodyweight: [{ date: '2026-11-21', weight: 200, unit: 'lb' }, { date: '2026-11-01', weight: 185, unit: 'lb' }], program: null, answers: null, unit: 'lb' });
    const read = here.storage.readBackup(file);
    assert.equal(read.summary.newWorkouts, 1);
    assert.equal(read.summary.newWeighIns, 1);
    const done = await here.storage.restoreBackup(read.backup);
    assert.deepEqual({ ...done }, { workouts: 1, weighIns: 1, program: false, skipped: 0, deletions: 0 });
    assert.deepEqual(here.json('workouts').map(saved => saved.id), ['shared', 'mine-only', 'file-only']);
    assert.deepEqual(here.json('workouts')[0], mine, 'the browser keeps its own copy');
    assert.deepEqual(p(here.storage.readBodyweight().map(entry => [entry.date, entry.weight])), [['2026-11-01', 185], ['2026-11-21', 180]]);
    const again = await here.storage.restoreBackup(here.storage.readBackup(file).backup);
    assert.deepEqual({ ...again }, { workouts: 0, weighIns: 0, program: false, skipped: 0, deletions: 0 }, 'restoring the same file twice adds nothing');
  });

  await test('the program and unit come from the file only when asked, and never while a workout is unfinished', async () => {
    const file = JSON.stringify({ app: 'workout-optimizer', kind: 'backup', version: 1, workouts: [], program: PROGRAM, unit: 'kg', bodyweight: [] });
    const keep = browser({ [KEY('program')]: { id: 'mine', name: 'Mine', days: [] } });
    await keep.storage.restoreBackup(keep.storage.readBackup(file).backup);
    assert.equal(keep.json('program').id, 'mine');
    assert.equal(keep.storage.readUnit(), 'lb');

    const busy = browser({ [KEY('program')]: { id: 'mine', name: 'Mine', days: [] }, [KEY('draft')]: workout('d', '2026-11-28') });
    assert.equal(busy.storage.hasDraft(), true);
    await assert.rejects(busy.storage.restoreBackup(busy.storage.readBackup(file).backup, { useProgram: true }), /unfinished-workout/);
    assert.equal(busy.json('program').id, 'mine', 'nothing is changed');
  });

  await test('answers merge, and the browser\'s answer about a workout stands', async () => {
    const here = browser({ [KEY('answers')]: { confirmed: ['x'], setAside: [], oldWarmups: { squat: false }, stallReset: { bench: 'w1' } } });
    const file = JSON.stringify({ app: 'workout-optimizer', kind: 'backup', version: 1, workouts: [workout('a', '2026-11-20')], program: null, unit: null, bodyweight: [],
      answers: { confirmed: ['y'], setAside: ['x', 'z'], oldWarmups: { squat: true, press: false }, stallReset: { bench: 'w0', row: 'w2' } } });
    await here.storage.restoreBackup(here.storage.readBackup(file).backup);
    const merged = here.json('answers');
    assert.deepEqual(merged.confirmed, ['x', 'y']);
    assert.deepEqual(merged.setAside, ['z'], 'x stays confirmed: this browser answered it');
    assert.deepEqual(merged.oldWarmups, { squat: false, press: false });
    assert.deepEqual(merged.stallReset, { bench: 'w1', row: 'w2' });
    assert.deepEqual(JSON.parse(JSON.stringify(here.storage.readAnswers())), { confirmed: ['x', 'y'], setAside: ['z'], oldWarmups: { squat: false, press: false }, stallReset: { bench: 'w1', row: 'w2' } });
  });

  await test('a restore that runs out of space changes nothing', async () => {
    const here = browser({ [KEY('workouts')]: [workout('a', '2026-11-20')], [KEY('answers')]: { confirmed: ['a'] } });
    const before = new Map(here.data);
    const file = JSON.stringify({ app: 'workout-optimizer', kind: 'backup', version: 1, workouts: [workout('b', '2026-11-21')], program: PROGRAM, unit: 'kg',
      bodyweight: [{ date: '2026-11-21', weight: 180, unit: 'lb' }], answers: { confirmed: ['b'] } });
    here.control.failOn = KEY('program');
    await assert.rejects(here.storage.restoreBackup(here.storage.readBackup(file).backup, { useProgram: true }), /QuotaExceeded/);
    assert.deepEqual([...here.data], [...before]);
  });

  await test('a file that isn\'t a usable backup is turned away with a reason', () => {
    const { storage } = browser();
    const reason = text => { const read = storage.readBackup(text); assert.equal(read.ok, false); return read.error; };
    assert.match(reason(''), /empty/);
    assert.match(reason('{not json'), /isn't a backup/);
    assert.match(reason(JSON.stringify({ app: 'something-else', kind: 'backup', version: 1 })), /isn't a backup/);
    assert.match(reason(JSON.stringify({ app: 'workout-optimizer', kind: 'backup', version: 3, workouts: [workout('a', '2026-11-20')] })), /newer version/);
    assert.match(reason(JSON.stringify({ app: 'workout-optimizer', kind: 'backup', version: 1, workouts: [] })), /nothing in it/);
    const junk = [{ id: 'bad-date', date: '2026-02-30', exercises: [] }, { date: '2026-11-20', exercises: [] }, workout('no-sets', '2026-11-20', [set('x', 8)]),
      { id: 'bad-exercise', date: '2026-11-20', exercises: [{ exerciseId: 'Not An Id', sets: [set(100, 5)] }] }, workout('good', '2026-11-20'), workout('good', '2026-11-21')];
    const read = storage.readBackup(JSON.stringify({ app: 'workout-optimizer', kind: 'backup', version: 1, workouts: junk }));
    assert.equal(read.ok, true);
    assert.deepEqual(p(read.backup.workouts.map(saved => saved.id)), ['good'], 'only readable workouts, and one per id');
    assert.equal(read.backup.workouts[0].date, '2026-11-20');
  });

  await test('body weight: one weigh-in per date, checked, and deletable', async () => {
    const { storage, json } = browser();
    assert.deepEqual([...storage.readBodyweight()], []);
    await storage.saveBodyweight({ date: '2026-11-27', weight: 181.25, unit: 'lb' });
    await storage.saveBodyweight({ date: '2026-11-20', weight: '182', unit: 'lb' });
    await storage.saveBodyweight({ date: '2026-11-27', weight: 180.5, unit: 'lb' });
    assert.deepEqual(JSON.parse(JSON.stringify(storage.readBodyweight())), [{ date: '2026-11-20', weight: 182, unit: 'lb' }, { date: '2026-11-27', weight: 180.5, unit: 'lb' }]);
    assert.equal((await storage.saveBodyweight({ date: '2026-11-26', weight: 81.26, unit: 'kg' })).weight, 81.3, 'kept to one decimal');
    for (const bad of [{ date: '2026-11-27', weight: 0, unit: 'lb' }, { date: '2026-11-27', weight: -5, unit: 'lb' }, { date: '2026-11-27', weight: 1500, unit: 'lb' },
      { date: '2026-11-27', weight: 1499.99, unit: 'lb' }, { date: '2026-11-27', weight: 0.04, unit: 'lb' },
      { date: '2026-11-27', weight: 681, unit: 'kg' }, { date: '2026-13-01', weight: 180, unit: 'lb' }, { date: '2026-02-30', weight: 180, unit: 'lb' },
      { date: '2026-11-27', weight: 180, unit: 'stone' }, { date: '2026-11-27', weight: NaN, unit: 'lb' }]) {
      await assert.rejects(storage.saveBodyweight(bad), RangeError, JSON.stringify(bad));
    }
    assert.equal(storage.readBodyweight().length, 3, 'nothing refused was saved');
    await storage.removeBodyweight('2026-11-20');
    assert.deepEqual(p(storage.readBodyweight().map(entry => entry.date)), ['2026-11-26', '2026-11-27']);
    assert.equal(json('bodyweight').length, 2);
  });

  await test('damaged weigh-ins are passed over, never a crash, in storage or in a file', () => {
    const damaged = '[{"date":"2026-11-20","weight":180,"unit":"lb"},null,{"date":"x"},{"date":"2026-11-21","weight":"lots","unit":"lb"},' +
      '{"date":"2026-13-01","weight":180,"unit":"lb"},{"date":"2026-11-22","weight":1499.99,"unit":"lb"}]';
    const { storage } = browser({ [KEY('bodyweight')]: damaged, [KEY('workouts')]: [workout('a', '2026-11-20')] });
    assert.deepEqual(p(storage.readBodyweight().map(entry => entry.date)), ['2026-11-20']);
    assert.deepEqual([...browser({ [KEY('bodyweight')]: '{broken' }).storage.readBodyweight()], []);
    // A backup can still be made, and a file holding the same can still be read.
    const exported = storage.exportAll();
    assert.equal(exported.bodyweight.length, 1);
    const read = browser().storage.readBackup(JSON.stringify({ app: 'workout-optimizer', kind: 'backup', version: 1, workouts: [], bodyweight: JSON.parse(damaged) }));
    assert.equal(read.ok, true);
    assert.equal(read.summary.weighIns, 1);
  });

  await test('a file workout with an id this app would never make is left out', () => {
    const { storage } = browser();
    const ids = ['\ud800', 'has space', 'a/b', '', 'x'.repeat(201), '8f0c2a1e-1b2c-4d5e-9f00-123456789abc', 'sample-3', 'lq2x9a-0k3j4h'];
    const read = storage.readBackup(JSON.stringify({ app: 'workout-optimizer', kind: 'backup', version: 1, workouts: ids.map((id, i) => workout(id, `2026-11-${String(i + 1).padStart(2, '0')}`)) }));
    assert.deepEqual(p(read.backup.workouts.map(saved => saved.id)), ['8f0c2a1e-1b2c-4d5e-9f00-123456789abc', 'sample-3', 'lq2x9a-0k3j4h']);
  });

  await test('a restore never adds a workout with the unfinished workout\'s id', async () => {
    const here = browser({ [KEY('draft')]: workout('open', '2026-11-28', [set(135, 8), set(135, 8)]) });
    const file = JSON.stringify({ app: 'workout-optimizer', kind: 'backup', version: 1, workouts: [workout('open', '2026-11-28'), workout('other', '2026-11-27')] });
    const read = here.storage.readBackup(file);
    assert.equal(read.summary.newWorkouts, 1);
    const done = await here.storage.restoreBackup(read.backup);
    assert.equal(done.workouts, 1);
    assert.deepEqual(here.json('workouts').map(saved => saved.id), ['other']);
    assert.equal(here.json('draft').exercises[0].sets.length, 2, 'the draft is untouched');
    // A draft the logger can't read holds nothing back.
    const damaged = browser({ [KEY('draft')]: '{"id":"open"}' });
    assert.equal((await damaged.storage.restoreBackup(damaged.storage.readBackup(file).backup)).workouts, 2);
  });

  await test('a file that answers both ways about one workout gives neither answer', async () => {
    const here = browser();
    await here.storage.restoreBackup(here.storage.readBackup(JSON.stringify({ app: 'workout-optimizer', kind: 'backup', version: 1, workouts: [workout('a', '2026-11-20')],
      answers: { confirmed: ['shared', 'yes'], setAside: ['shared', 'no'] } })).backup);
    assert.deepEqual(here.json('answers').confirmed, ['yes']);
    assert.deepEqual(here.json('answers').setAside, ['no']);
  });

  await test('commit still saves the draft with the program all or nothing', async () => {
    const here = browser({ [KEY('program')]: PROGRAM, [KEY('draft')]: workout('d', '2026-11-28') });
    const previous = here.get('draft');
    here.control.failOn = KEY('draft');
    await assert.rejects(here.storage.commit(previous, () => ({ draft: workout('d', '2026-11-28', [set(150, 5)]), program: { ...PROGRAM, name: 'Changed' } })), /QuotaExceeded/);
    assert.equal(here.json('program').name, 'Push Pull Legs');
    assert.equal(here.get('draft'), previous);
    const snapshot = await here.storage.commit(previous, () => ({ draft: workout('d', '2026-11-28', [set(150, 5)]), program: { ...PROGRAM, name: 'Changed' } }));
    assert.equal(here.json('program').name, 'Changed');
    assert.equal(here.get('draft'), snapshot);
  });

  await test('edit a finished workout: sets and note change, everything else is kept, the typo answer is dropped', async () => {
    const old = { ...workout('a', '2026-11-20', [set(95, 10, { warmup: true }), set(315, 8, { rir: 1 }), set(225, 8, { rir: 1 })]),
      programId: 'p1', programDayId: 'legs-a', programDate: '2026-11-20', finishedAt: '2026-11-20T18:00:00.000Z', format: 2, note: 'hotel gym',
      exercises: [{ exerciseId: 'barbell-back-squat', repRange: [6, 8], plannedSets: 2, sets: [set(95, 10, { warmup: true }), set(315, 8, { rir: 1 }), set(225, 8, { rir: 1 })] },
        { exerciseId: 'leg-press', sets: [set(400, 10, { rir: 2 })] }] };
    const here = browser({ [KEY('workouts')]: [old, workout('b', '2026-11-22')],
      [KEY('answers')]: { confirmed: ['b'], setAside: ['a'], oldWarmups: { 'leg-press': false }, stallReset: { squat: 'a', bench: 'b' } } });
    const saved = await here.storage.updateWorkout('a', { exercises: [{ exerciseId: 'barbell-back-squat',
      sets: [set(95, 10, { warmup: true }), set(225, 8, { rir: 1 }), set(225, 8, { rir: 2 }), set(225, 7, { rir: 0 })] },
      { exerciseId: 'leg-press', sets: [set(400, 10, { rir: 2 })] }], note: '  fixed the 315  ' },
      new Date('2026-11-28T09:00:00Z'));
    const [after, other] = here.json('workouts');
    assert.deepEqual(after, p(saved));
    assert.deepEqual(after.exercises[0].sets.map(s => s.weight), [95, 225, 225, 225], 'a set can be changed and one added');
    assert.deepEqual([after.exercises[0].repRange, after.exercises[0].plannedSets], [[6, 8], 2], 'the exercise keeps its plan fields');
    assert.deepEqual(after.exercises[1], old.exercises[1], 'an exercise not edited is left as it was');
    assert.deepEqual([after.id, after.date, after.name, after.programId, after.programDayId, after.programDate, after.finishedAt, after.format],
      ['a', '2026-11-20', 'Legs', 'p1', 'legs-a', '2026-11-20', '2026-11-20T18:00:00.000Z', 2]);
    assert.equal(after.note, 'fixed the 315');
    assert.equal(after.editedAt, '2026-11-28T09:00:00.000Z');
    assert.deepEqual(other, workout('b', '2026-11-22'), 'another workout is untouched');
    assert.deepEqual(here.json('answers'), { confirmed: ['b'], setAside: [], oldWarmups: { 'leg-press': false }, stallReset: { bench: 'b' } },
      'the answers about it go, so the typo question is judged again on the new numbers');

    await here.storage.updateWorkout('a', { exercises: [{ exerciseId: 'barbell-back-squat', sets: after.exercises[0].sets }, { exerciseId: 'leg-press', sets: [] }], note: '' });
    const twice = here.json('workouts')[0];
    assert.deepEqual(twice.exercises.map(e => e.exerciseId), ['barbell-back-squat'], 'an exercise left with no sets is dropped');
    assert.equal('note' in twice, false, 'an emptied note is removed');
  });

  await test('an edit that can\'t be saved is refused whole', async () => {
    const legacy = workout('old', '2026-10-01', [set(135, 8), set(135, 7)]);   // saved before ratings were required
    const here = browser({ [KEY('workouts')]: [workout('a', '2026-11-20', [set(135, 8, { rir: 1 })]), legacy], [KEY('answers')]: { setAside: ['a'] } });
    const before = new Map(here.data);
    const squat = sets => ({ exercises: [{ exerciseId: 'barbell-back-squat', sets }] });
    await assert.rejects(here.storage.updateWorkout('a', squat([])), /no-sets/, 'nothing left: delete it instead');
    await assert.rejects(here.storage.updateWorkout('a', squat([set(140, 8)])), /bad-set/, 'a working set needs its rating');
    await assert.rejects(here.storage.updateWorkout('a', squat([set(140, 8, { rir: 7 })])), /bad-set/);
    await assert.rejects(here.storage.updateWorkout('a', squat([set(-5, 8, { rir: 1 })])), /bad-set/);
    await assert.rejects(here.storage.updateWorkout('a', squat([set(140, 0, { rir: 1 })])), /bad-set/);
    await assert.rejects(here.storage.updateWorkout('a', squat([{ weight: 140, unit: 'stone', reps: 8, rir: 1 }])), /bad-set/);
    await assert.rejects(here.storage.updateWorkout('missing', squat([set(140, 8, { rir: 1 })])), /not-found/);
    here.control.failOn = KEY('answers');
    await assert.rejects(here.storage.updateWorkout('a', squat([set(140, 8, { rir: 1 })])), /QuotaExceeded/);
    assert.deepEqual([...here.data], [...before], 'and a write that fails leaves everything as it was');

    // An old set with no rating may stay as it was. A changed one needs a rating.
    await here.storage.updateWorkout('old', squat([set(135, 7), set(135, 8)]));
    assert.deepEqual(here.json('workouts')[1].exercises[0].sets, [set(135, 7), set(135, 8)], 'reordered, still unrated');
    await assert.rejects(here.storage.updateWorkout('old', squat([set(135, 8), set(135, 8)])), /bad-set/, 'one unrated set can\'t stand for two');
    await assert.rejects(here.storage.updateWorkout('old', squat([set(140, 7), set(135, 8)])), /bad-set/, 'a changed weight needs a rating');
  });

  await test('delete a finished workout: it goes with its answers, and a restore doesn\'t bring it back', async () => {
    const a = workout('a', '2026-11-20');
    const b = { ...workout('b', '2026-11-22'), programDayId: 'legs-a' };
    const first = browser({ [KEY('workouts')]: [a, b], [KEY('answers')]: { confirmed: ['b'], setAside: ['a'], stallReset: { squat: 'b' } } });
    const file = JSON.stringify(first.storage.exportAll());   // made before the delete, as an old backup would be
    assert.equal(await first.storage.deleteWorkout('b'), true);
    assert.deepEqual(first.json('workouts'), [a]);
    assert.deepEqual(first.json('answers'), { confirmed: [], setAside: ['a'], stallReset: {} });
    assert.deepEqual(first.json('deleted'), ['b']);
    assert.equal(await first.storage.deleteWorkout('b'), false, 'deleting it again does nothing');
    assert.equal(await first.storage.deleteWorkout('nope'), false);

    const read = first.storage.readBackup(file);
    assert.deepEqual([read.summary.newWorkouts, read.summary.skipped], [0, 1]);
    const done = await first.storage.restoreBackup(read.backup);
    assert.deepEqual({ ...done }, { workouts: 0, weighIns: 0, program: false, skipped: 1, deletions: 0 });
    assert.deepEqual(first.json('workouts'), [a], 'the old backup does not bring it back');

    // A backup made after the delete carries the list, so another browser skips it too and remembers it.
    const later = JSON.stringify(first.storage.exportAll());
    assert.deepEqual(JSON.parse(later).deleted, ['b']);
    const second = browser();
    const restored = await second.storage.restoreBackup(second.storage.readBackup(later).backup);
    assert.equal(restored.skipped, 0, 'the file no longer holds it');
    assert.deepEqual(second.json('deleted'), ['b']);
    const third = await second.storage.restoreBackup(second.storage.readBackup(file).backup);
    assert.deepEqual([third.workouts, third.skipped], [0, 1], 'and the older file can\'t bring it back there either');

    // A browser that still has it keeps it: a restore never deletes.
    const keeper = browser({ [KEY('workouts')]: [b] });
    await keeper.storage.restoreBackup(keeper.storage.readBackup(later).backup);
    assert.deepEqual(keeper.json('workouts').map(w => w.id), ['b', 'a']);

    // A delete that can't be written changes nothing.
    const full = browser({ [KEY('workouts')]: [a, b], [KEY('answers')]: { setAside: ['b'] } });
    const before = new Map(full.data);
    full.control.failOn = KEY('deleted');
    await assert.rejects(full.storage.deleteWorkout('b'), /QuotaExceeded/);
    assert.deepEqual([...full.data], [...before]);
    // A damaged deleted list is read as none.
    assert.deepEqual(p(browser({ [KEY('deleted')]: '{oops' }).storage.readDeleted()), []);
    assert.deepEqual(p(browser({ [KEY('deleted')]: ['x', 3, null, 'x', ''] }).storage.readDeleted()), ['x']);
  });

  await test('review pass 1: an edit can\'t undo another tab\'s, and is matched by place', async () => {
    const twice = { id: 'r', date: '2026-10-01', name: 'Restored', exercises: [
      { exerciseId: 'barbell-back-squat', sets: [set(100, 8, { rir: 1 })] }, { exerciseId: 'barbell-back-squat', sets: [set(120, 6, { rir: 1 })] }] };
    const legacy = { id: 'l', date: '2026-09-01', exercises: [{ exerciseId: 'barbell-back-squat', sets: [{ weight: '100', reps: '8' }] }] };
    const here = browser({ [KEY('workouts')]: [twice, legacy] });
    const shown = id => p(here.storage.readWorkouts().find(w => w.id === id));
    const opened = shown('r');
    const keep = { exercises: opened.exercises.map(e => ({ exerciseId: e.exerciseId, sets: e.sets })), opened };
    await here.storage.updateWorkout('r', { ...keep, note: 'same sets' });
    assert.deepEqual(here.json('workouts')[0].exercises.map(e => e.sets[0].weight), [100, 120], 'an exercise logged twice keeps both entries');

    // The editor opened before another tab's edit: its save is refused, not laid over the other one.
    const stale = shown('r');
    await here.storage.updateWorkout('r', { exercises: [{ exerciseId: 'barbell-back-squat', sets: [set(110, 8, { rir: 1 })] }, { exerciseId: 'barbell-back-squat', sets: [set(120, 6, { rir: 1 })] }], opened: stale });
    await assert.rejects(here.storage.updateWorkout('r', { exercises: stale.exercises.map(e => ({ exerciseId: e.exerciseId, sets: e.sets })), note: 'note only', opened: stale }), /changed/);
    assert.equal(here.json('workouts')[0].exercises[0].sets[0].weight, 110, 'the other tab\'s fix stands');
    await assert.rejects(here.storage.updateWorkout('r', { exercises: [{ exerciseId: 'barbell-back-squat', sets: [set(1, 1, { rir: 1 })] }] }), /changed/, 'one entry for each exercise shown');

    // A legacy set as the app reads it (100 lb, no rating) may stay unrated in a note-only edit.
    const old = shown('l');
    assert.deepEqual(old.exercises[0].sets, [{ weight: 100, unit: 'lb', reps: 8 }]);
    await here.storage.updateWorkout('l', { exercises: [{ exerciseId: 'barbell-back-squat', sets: old.exercises[0].sets }], note: 'old one', opened: old });
    assert.deepEqual(here.json('workouts')[1].exercises[0].sets, [{ weight: 100, unit: 'lb', reps: 8 }]);
  });

  await test('review pass 1: restores and deletions', async () => {
    const a = workout('a', '2026-11-20', [set(315, 8, { rir: 1 })]);
    const first = browser({ [KEY('workouts')]: [a, workout('b', '2026-11-21')], [KEY('answers')]: { confirmed: [], setAside: ['a'], stallReset: { squat: 'a' } } });
    const old = JSON.stringify(first.storage.exportAll());
    const opened = p(first.storage.readWorkouts()[0]);
    await first.storage.updateWorkout('a', { exercises: [{ exerciseId: 'barbell-back-squat', sets: [set(225, 8, { rir: 1 })] }], opened });
    await first.storage.restoreBackup(first.storage.readBackup(old).backup);
    assert.deepEqual([first.json('answers').setAside, first.json('answers').stallReset], [[], {}], 'an old file\'s answers about numbers since fixed stay out');
    // A file that leaves the workout out can't vouch for its answers either.
    const partial = JSON.stringify({ app: 'workout-optimizer', kind: 'backup', version: 1, workouts: [workout('c', '2026-11-25')], program: null, unit: null, bodyweight: [],
      answers: { confirmed: [], setAside: ['a', 'elsewhere'], stallReset: { squat: 'a' } } });
    await first.storage.restoreBackup(first.storage.readBackup(partial).backup);
    assert.deepEqual([first.json('answers').setAside, first.json('answers').stallReset], [['elsewhere'], {}], 'an answer about a workout not here is kept for when it arrives');

    // A backup holding only a deletion can be restored, and keeps an older file from bringing the workout back.
    const two = browser({ [KEY('workouts')]: [workout('x', '2026-11-20')] });
    const before = JSON.stringify(two.storage.exportAll());
    await two.storage.deleteWorkout('x');
    const after = JSON.stringify(two.storage.exportAll());
    const other = browser();
    const read = other.storage.readBackup(after);
    assert.equal(read.ok, true, 'only deletions is still something to restore');
    const done = await other.storage.restoreBackup(read.backup);
    assert.equal(done.deletions, 1);
    assert.deepEqual((await other.storage.restoreBackup(other.storage.readBackup(before).backup)).workouts, 0);
    assert.deepEqual(other.json('workouts'), null, 'the older file brings nothing back');

    // A delete saves the program change it is handed, in the same write.
    // It sees the workouts as the agenda does: one with no set the app can read takes no turn there, so isn't counted.
    const ghost = { id: 'ghost', date: '2026-11-01', exercises: [{ exerciseId: 'barbell-back-squat', sets: [{ weight: 'heavy', reps: 8 }] }] };
    const prog = browser({ [KEY('workouts')]: [ghost, workout('y', '2026-11-20')], [KEY('program')]: { id: 'p', skipped: [{ dayId: 'd', turn: 1 }] } });
    let seen = null;
    await prog.storage.deleteWorkout('y', { reprogram: (program, workouts) => { seen = [program.id, workouts.length]; return { ...program, skipped: [{ dayId: 'd', turn: 0 }] }; } });
    assert.deepEqual([seen, prog.json('program').skipped[0].turn], [['p', 1], 0]);
    const unchanged = browser({ [KEY('workouts')]: [workout('z', '2026-11-20')], [KEY('program')]: PROGRAM });
    await unchanged.storage.deleteWorkout('z', { reprogram: () => null });
    assert.deepEqual(unchanged.json('program'), PROGRAM);
  });

  await test('the coach: its switch and log stay out of the backup, and a full browser never blocks a save', async () => {
    const b = browser();
    assert.deepEqual(p(b.storage.readCoach()), { on: false, declined: {} }, 'off by default');
    assert.equal(b.storage.setCoach(true), true);
    assert.equal(b.storage.declineCoach('lateral-raise', 'raise-range', 'w5'), true);
    assert.equal(b.storage.declineCoach('lateral-raise', 'nonsense', 'w5'), false, 'only the coach\'s own questions');
    assert.deepEqual(p(b.storage.readCoach()), { on: true, declined: { 'lateral-raise': { 'raise-range': 'w5' } } });
    // The log: new records, then what you did added to one. The newest 500 are kept.
    assert.equal(b.storage.logCoach([{ id: 'r1', row: 9 }, { id: 'r2', row: 10 }]), true);
    assert.equal(b.storage.logCoach([], { r1: { actions: [{ chose: 'rule' }] } }), true);
    assert.deepEqual(p(b.storage.readCoachLog()), [{ id: 'r1', row: 9, actions: [{ chose: 'rule' }] }, { id: 'r2', row: 10 }]);
    b.storage.logCoach(Array.from({ length: 600 }, (_, i) => ({ id: 'n' + i })));
    const log = b.storage.readCoachLog();
    assert.deepEqual([log.length, log[0].id, log[499].id], [500, 'n100', 'n599']);
    // A backup holds neither, and a restore leaves them alone.
    await b.storage.saveBodyweight({ date: '2026-11-20', weight: 80, unit: 'kg' });
    const file = JSON.stringify(b.storage.exportAll());
    assert.ok(!/coach|n599/.test(file), 'no coach data in the backup');
    // Full storage: every coach save gives false and throws nothing, and the workout saves around it still work.
    b.control.failOn = KEY('coach-log');
    assert.equal(b.storage.logCoach([{ id: 'x' }]), false);
    b.control.failOn = KEY('coach');
    assert.equal(b.storage.setCoach(false), false);
    b.control.failOn = KEY('coach');
    assert.equal(b.storage.declineCoach('lateral-raise', 'swap', 'w6'), false);
    assert.equal(b.storage.readCoach().on, true, 'nothing half-written');
    // A workout comes before the log: a draft or a finish that doesn't fit drops the oldest half, then the rest.
    const records = n => Array.from({ length: n }, (_, i) => ({ id: 'r' + i }));
    const roomy = browser({ [KEY('coach-log')]: records(10) });
    const logSize = () => roomy.data.has(KEY('coach-log')) ? JSON.parse(roomy.get('coach-log')).length : null;
    roomy.control.full = (key, data) => key === KEY('draft') && data.has(KEY('coach-log')) && JSON.parse(data.get(KEY('coach-log'))).length > 5;
    const snapshot = await roomy.storage.saveDraft({ id: 'd', date: '2026-11-28', exercises: [] }, null);
    assert.deepEqual([logSize(), roomy.storage.readCoachLog()[0].id], [5, 'r5'], 'the oldest half went, and the draft was saved');
    roomy.control.full = (key, data) => key === KEY('workouts') && data.has(KEY('coach-log'));
    await roomy.storage.finish({ id: 'd', date: '2026-11-28', exercises: [] }, snapshot);
    assert.deepEqual([logSize(), roomy.json('workouts').length, roomy.get('draft')], [null, 1, undefined], 'then the whole log, and the workout is finished');
    // A change refused for another reason, or a browser full even without the log, leaves the log alone.
    const kept = browser({ [KEY('coach-log')]: records(4), [KEY('draft')]: '"x"' });
    await assert.rejects(kept.storage.commit('"x"', () => { throw new Error('refused'); }), /refused/);
    kept.control.full = key => key === KEY('draft');
    await assert.rejects(kept.storage.saveDraft({ id: 'e' }, '"x"'), /Quota/);
    assert.equal(kept.storage.readCoachLog().length, 0, 'a browser still full after both tries keeps nothing of the log');
    const other = browser({ [KEY('coach-log')]: records(4), [KEY('draft')]: '"x"' });
    other.control.failOn = KEY('program');
    let made = 0;
    await other.storage.commit('"x"', () => { made++; return { draft: { id: 'f' }, program: PROGRAM }; });
    assert.deepEqual([other.storage.readCoachLog().length, other.json('draft').id, other.json('program').id, made], [2, 'f', 'p1', 1],
      'one failed write: half the log made room, the retry wrote both, and the change was made once');
    // Broken coach data reads as off, with an empty log.
    const broken = browser({ [KEY('coach')]: '{oops', [KEY('coach-log')]: '{"not":"a list"}' });
    assert.deepEqual([broken.storage.readCoach().on, broken.storage.readCoachLog().length], [false, 0]);
    assert.equal(b.storage.coachLogName(new Date(2026, 10, 8)), 'workout-coach-log-2026-11-08.json');
  });

  await test('data safety: the last export is stored, read back, and never put in a backup', () => {
    const b = browser({ [KEY('workouts')]: [workout('a', '2026-11-20')] });
    assert.equal(b.storage.readLastExport(), null, 'none yet');
    assert.equal(b.storage.markExported(new Date('2026-12-01T09:30:00Z')), true);
    assert.equal(b.get('last-export'), '"2026-12-01T09:30:00.000Z"');
    assert.equal(b.storage.readLastExport(), '2026-12-01T09:30:00.000Z');
    assert.ok(!JSON.stringify(b.storage.exportAll()).includes('2026-12-01T09:30'), 'device state, not backup content');
    for (const bad of ['{oops', '"not a date"', '42', 'null']) assert.equal(browser({ [KEY('last-export')]: bad }).storage.readLastExport(), null, bad);
    // A full browser: the date isn't saved, nothing throws, and the old one stands.
    b.control.failOn = KEY('last-export');
    assert.equal(b.storage.markExported(new Date('2026-12-02T09:30:00Z')), false);
    assert.equal(b.storage.readLastExport(), '2026-12-01T09:30:00.000Z');
    // An old backup still restores: the file format is unchanged.
    assert.equal(b.storage.readBackup(JSON.stringify({ app: 'workout-optimizer', kind: 'backup', version: 1, workouts: [workout('z', '2026-10-01')] })).ok, true);
  });

  await test('data safety: a restore leaves the last-export marker alone', async () => {
    const file = JSON.stringify({ app: 'workout-optimizer', kind: 'backup', version: 1, exportedAt: '2026-11-01T08:00:00.000Z',
      workouts: [workout('r', '2026-10-30')], program: PROGRAM, unit: 'kg', bodyweight: [{ date: '2026-10-30', weight: 80, unit: 'kg' }] });
    const marked = browser({ [KEY('workouts')]: [workout('a', '2026-11-20')] });
    marked.storage.markExported(new Date('2026-11-25T09:00:00Z'));
    const done = await marked.storage.restoreBackup(marked.storage.readBackup(file).backup, { useProgram: true });
    assert.equal(done.workouts, 1, 'the restore did happen');
    assert.equal(marked.storage.readLastExport(), '2026-11-25T09:00:00.000Z', 'not the file\'s exportedAt, and not cleared');
    const fresh = browser();
    await fresh.storage.restoreBackup(fresh.storage.readBackup(file).backup, { useProgram: true });
    assert.equal(fresh.storage.readLastExport(), null, 'a restore is not a backup made here');
    assert.equal(fresh.get('last-export'), undefined);
  });

  await test('data safety: the backup reminder, each branch', () => {
    const { storage } = browser();
    const now = new Date('2026-12-02T12:00:00Z');
    const remind = (lastExport, workouts) => p(storage.backupReminder({ lastExport, workouts, now }));
    const trained = { ...workout('t', '2026-11-25'), finishedAt: '2026-11-25T18:00:00.000Z' };
    // Never exported.
    assert.deepEqual(remind(null, [trained]), { reason: 'never' }, 'never exported, with a workout saved');
    assert.equal(remind(null, []), null, 'never exported, nothing saved: nothing to back up');
    assert.equal(remind('garbage', []), null);
    assert.deepEqual(remind('garbage', [trained]), { reason: 'never' }, 'an unreadable date counts as never');
    // Exported 14 days ago or less: quiet, whatever was saved since.
    assert.equal(remind('2026-11-20T12:00:00.000Z', [trained]), null, '12 days');
    assert.equal(remind('2026-11-18T12:00:00.000Z', [{ ...trained, finishedAt: '2026-12-01T18:00:00.000Z' }]), null, 'exactly 14 days');
    // Older than 14 days: only when a workout was saved or changed after the export.
    assert.deepEqual(remind('2026-11-10T12:00:00.000Z', [trained]), { reason: 'old', days: 22 }, 'finished after the export');
    assert.equal(remind('2026-11-10T12:00:00.000Z', [{ ...workout('o', '2026-11-01'), finishedAt: '2026-11-01T18:00:00.000Z' }]), null, 'nothing new since');
    assert.deepEqual(remind('2026-11-10T12:00:00.000Z', [{ ...workout('e', '2026-11-01'), finishedAt: '2026-11-01T18:00:00.000Z', editedAt: '2026-11-20T08:00:00.000Z' }]),
      { reason: 'old', days: 22 }, 'an edit after the export counts');
    assert.deepEqual(remind('2026-11-10T12:00:00.000Z', [workout('d', '2026-11-12')]), { reason: 'old', days: 22 }, 'no stamps: a later date counts');
    assert.equal(remind('2026-11-10T12:00:00.000Z', [workout('d', '2026-11-09')]), null, 'no stamps: an earlier date doesn\'t');
    // No stamps, dated the day of the export: it may have been made after it, so it counts (end of that day, local time).
    const morning = new Date(2026, 10, 10, 9, 0).toISOString();
    assert.equal(remind(morning, [workout('s', '2026-11-10')])?.reason, 'old', 'no stamps, same day as the export: remind');
    assert.equal(remind(morning, [workout('s', '2026-11-09')]), null, 'no stamps, the day before: no reminder');
    // The 14 days are pinned: one minute past them reminds.
    assert.deepEqual(remind('2026-11-18T11:59:00.000Z', [{ ...trained, finishedAt: '2026-12-01T18:00:00.000Z' }]), { reason: 'old', days: 14 }, '14 days and one minute');
    assert.equal(remind('2026-11-10T12:00:00.000Z', []), null, 'no workouts at all');
    assert.equal(remind('2026-11-10T12:00:00.000Z', [{ id: 'junk', date: '2026-13-40', exercises: [] }]), null, 'an unreadable workout doesn\'t count');
    // The reminder goes as soon as a backup is made.
    const b = browser({ [KEY('workouts')]: [trained] });
    assert.equal(b.storage.backupReminder({ lastExport: b.storage.readLastExport(), workouts: b.storage.readWorkouts(), now }).reason, 'never');
    b.storage.markExported(now);
    assert.equal(b.storage.backupReminder({ lastExport: b.storage.readLastExport(), workouts: b.storage.readWorkouts(), now }), null);
  });

  // ---------- weigh-ins and nutrition settings count for the reminder (2026-12-05) ----------
  const W = (date, weight, unit = 'kg') => ({ date, weight, unit });
  const TARGET = { from: '2026-11-01', v: 1, kcal: 2200, protein: 160, carbs: 220, fat: 70, edited: false, createdAt: '2026-11-01T08:00:00.000Z' };
  const part = (settings = {}, targets = [TARGET]) => ({ foods: [], meals: [], entries: [], targets, measurements: [], deleted: [],
    settings: { profile: null, goal: null, waterGoal: null, stepGoal: null, ...settings } });

  await test('backup marks: a fingerprint ignores key order and unreadable weigh-ins, and sees any real change', () => {
    const { storage } = browser();
    const a = storage.backupMarks({ weighIns: [W('2026-11-02', 80), W('2026-11-01', 81)], nutrition: part({ goal: { weight: 75, unit: 'kg', setOn: '2026-11-01', goal: 'lose' } }) });
    const reordered = storage.backupMarks({ weighIns: [{ unit: 'kg', weight: 81, date: '2026-11-01' }, W('2026-11-02', 80), { date: 'junk', weight: 1, unit: 'kg' }],
      nutrition: part({ goal: { goal: 'lose', setOn: '2026-11-01', unit: 'kg', weight: 75 } }) });
    assert.deepEqual(p(reordered), p(a), 'the same data in another order and an unreadable entry: the same marks');
    assert.match(a.weighIns, /^[0-9a-f]{8}-\d+$/);
    assert.notEqual(storage.backupMarks({ weighIns: [W('2026-11-01', 81), W('2026-11-02', 80.1)] }).weighIns, a.weighIns, 'one weight changed by 0.1');
    assert.notEqual(storage.backupMarks({ weighIns: [W('2026-11-01', 81)] }).weighIns, a.weighIns, 'one deleted');
    assert.notEqual(storage.backupMarks({ weighIns: [W('2026-11-01', 81, 'lb'), W('2026-11-02', 80)] }).weighIns, a.weighIns, 'a unit changed');
    const goals = [
      part({ goal: { weight: 74, unit: 'kg', setOn: '2026-11-01', goal: 'lose' } }),
      part({ goal: { cleared: true, setOn: '2026-11-01' } }),
      part({ goal: { weight: 75, unit: 'kg', setOn: '2026-11-01', goal: 'lose' }, waterGoal: { ml: 2500 } }),
      part({ goal: { weight: 75, unit: 'kg', setOn: '2026-11-01', goal: 'lose' }, stepGoal: { steps: 9000 } }),
      part({ goal: { weight: 75, unit: 'kg', setOn: '2026-11-01', goal: 'lose' }, profile: { sex: 'male', bodyFat: 18 } }),
      part({ goal: { weight: 75, unit: 'kg', setOn: '2026-11-01', goal: 'lose' } }, [TARGET, { ...TARGET, from: '2026-11-20', kcal: 2000, createdAt: '2026-11-20T08:00:00.000Z' }]),
      part({ goal: { weight: 75, unit: 'kg', setOn: '2026-11-01', goal: 'lose' } }, []),
    ];
    for (const [i, changed] of goals.entries()) assert.notEqual(storage.backupMarks({ nutrition: changed }).nutrition, a.nutrition, `nutrition change ${i}`);
    const twoTargets = [TARGET, { ...TARGET, from: '2026-11-20', createdAt: '2026-11-20T08:00:00.000Z' }];
    assert.equal(storage.backupMarks({ nutrition: part({}, twoTargets) }).nutrition, storage.backupMarks({ nutrition: part({}, [...twoTargets].reverse()) }).nutrition,
      'the targets in another order: the same');
    assert.equal(storage.backupMarks({ weighIns: [] }).nutrition, null, 'a file with no food part has no nutrition mark');
    // Food records are foodBackupDue's, not part of this fingerprint.
    assert.equal(storage.backupMarks({ nutrition: { ...part(), entries: [{ id: 'e1' }] } }).nutrition, storage.backupMarks({ nutrition: part() }).nutrition);
  });

  await test('backup marks: markExported keeps them with the time, and drops old ones when made without', () => {
    const b = browser();
    const marks = b.storage.backupMarks({ weighIns: [W('2026-11-01', 80)], nutrition: part() });
    assert.equal(b.storage.markExported(new Date('2026-12-01T09:30:00Z'), marks), true);
    assert.deepEqual(p(b.storage.readExportMarks()), { v: 2, at: '2026-12-01T09:30:00.000Z', weighIns: marks.weighIns, nutrition: marks.nutrition,
      food: '2026-12-01T09:30:00.000Z', foodSettings: marks.nutrition }, 'with the food part, this backup is the last one that held it (D108)');
    assert.ok(!JSON.stringify(b.storage.exportAll()).includes(marks.weighIns), 'device state, not backup content');
    b.storage.markExported(new Date('2026-12-02T09:30:00Z'));
    assert.equal(b.storage.readExportMarks(), null, 'a backup marked without marks leaves none to be read against it');
    for (const bad of ['{oops', '42', 'null', '{"weighIns":"x"}']) assert.equal(browser({ [KEY('last-export-marks')]: bad }).storage.readExportMarks(), null, bad);
  });

  await test('the backup reminder counts a new or changed weigh-in and a nutrition settings change', () => {
    const { storage } = browser();
    const now = new Date('2026-12-02T12:00:00Z');
    const at = '2026-11-10T12:00:00.000Z';   // 22 days before now
    const old = { ...workout('o', '2026-11-01'), finishedAt: '2026-11-01T18:00:00.000Z' };   // before the backup
    const weighed = [W('2026-11-01', 81)];
    const goal = { weight: 75, unit: 'kg', setOn: '2026-11-01', goal: 'lose' };
    const food = part({ goal });
    const marks = { at, ...storage.backupMarks({ weighIns: weighed, nutrition: food }) };
    const remind = more => p(storage.backupReminder({ lastExport: at, workouts: [old], now, marks, ...more }));
    // Nothing changed since the backup.
    assert.equal(remind({ weighIns: weighed, nutrition: food }), null, 'the same weigh-ins and settings: nothing new');
    // Weigh-ins: a new one, a backdated one, a changed one, a deleted one.
    assert.deepEqual(remind({ weighIns: [...weighed, W('2026-11-25', 80)], nutrition: food }), { reason: 'old', days: 22 }, 'a new weigh-in');
    assert.deepEqual(remind({ weighIns: [W('2026-10-01', 83), ...weighed], nutrition: food }), { reason: 'old', days: 22 }, 'a weigh-in dated before the backup, added after it');
    assert.deepEqual(remind({ weighIns: [W('2026-11-01', 80.5)], nutrition: food }), { reason: 'old', days: 22 }, 'a weigh-in changed');
    assert.deepEqual(remind({ weighIns: [], nutrition: food }), { reason: 'old', days: 22 }, 'a weigh-in deleted');
    // Nutrition settings: a goal set again, cleared; a new targets record; a water goal.
    assert.deepEqual(remind({ weighIns: weighed, nutrition: part({ goal: { ...goal, weight: 72, setOn: '2026-11-20' } }) }), { reason: 'old', days: 22 }, 'a goal changed');
    assert.deepEqual(remind({ weighIns: weighed, nutrition: part({ goal: { cleared: true, setOn: '2026-11-20' } }) }), { reason: 'old', days: 22 }, 'a goal cleared');
    assert.deepEqual(remind({ weighIns: weighed, nutrition: part({ goal }, [TARGET, { ...TARGET, from: '2026-11-20', kcal: 2000, createdAt: '2026-11-20T08:00:00.000Z' }]) }),
      { reason: 'old', days: 22 }, 'new calorie targets');
    assert.deepEqual(remind({ weighIns: weighed, nutrition: part({ goal, waterGoal: { ml: 3000 } }) }), { reason: 'old', days: 22 }, 'a water goal set');
    // The food part could not be read: the settings say nothing (the weigh-ins still do).
    assert.equal(remind({ weighIns: weighed, nutrition: null }), null, 'no food part: nothing from the settings');
    // Within 14 days: quiet, whatever changed.
    assert.equal(p(storage.backupReminder({ lastExport: '2026-11-20T12:00:00.000Z', workouts: [old], weighIns: [W('2026-11-25', 80)], now,
      marks: { ...marks, at: '2026-11-20T12:00:00.000Z' } })), null, '12 days: quiet');
  });

  await test('the reminder without marks (a backup made before 2026-12-05, or marks from another backup): dates decide', () => {
    const { storage } = browser();
    const now = new Date('2026-12-02T12:00:00Z');
    const at = '2026-11-10T12:00:00.000Z';
    const remind = more => p(storage.backupReminder({ lastExport: at, workouts: [], now, ...more }));
    assert.deepEqual(remind({ weighIns: [W('2026-11-12', 80)] }), { reason: 'old', days: 22 }, 'a weigh-in dated after the backup');
    assert.equal(remind({ weighIns: [W('2026-11-09', 80)] }), null, 'a weigh-in dated before: cannot be told, no reminder');
    const morning = new Date(2026, 10, 10, 9, 0).toISOString();
    assert.equal(p(storage.backupReminder({ lastExport: morning, weighIns: [W('2026-11-10', 80)], now }))?.reason, 'old', 'dated the day of the backup: remind');
    assert.deepEqual(remind({ nutrition: part({}, [{ ...TARGET, createdAt: '2026-11-20T08:00:00.000Z' }]) }), { reason: 'old', days: 22 }, 'targets made after the backup');
    assert.equal(remind({ nutrition: part() }), null, 'targets made before');
    assert.deepEqual(remind({ nutrition: part({ goal: { cleared: true, setOn: '2026-11-15' } }) }), { reason: 'old', days: 22 }, 'a goal cleared after');
    assert.equal(remind({ nutrition: part({ goal: { weight: 75, unit: 'kg', setOn: '2026-11-01', goal: 'lose' } }) }), null, 'a goal set before');
    assert.equal(remind({ nutrition: part({ waterGoal: { ml: 3000 } }) }), null, 'a water goal has no date: not counted without marks');
    // Marks kept with a different backup are not used: the dates decide.
    const other = { at: '2026-11-01T12:00:00.000Z', ...storage.backupMarks({ weighIns: [W('2026-11-09', 80)] }) };
    assert.equal(remind({ weighIns: [W('2026-11-09', 80), W('2026-11-08', 81)], marks: other }), null, 'marks for another time are ignored');
    assert.deepEqual(remind({ weighIns: [W('2026-11-09', 80), W('2026-11-08', 81)], marks: { ...other, at } }), { reason: 'old', days: 22 }, 'the same marks at the right time are used');
  });

  await test('the reminder: a backup with no food part covers no nutrition setting; marks of another version are not used', () => {
    const { storage } = browser();
    const now = new Date('2026-12-02T12:00:00Z');
    const at = '2026-11-10T12:00:00.000Z';
    const weighed = [W('2026-11-01', 81)];
    const noFood = { at, ...storage.backupMarks({ weighIns: weighed, nutrition: null }) };
    assert.equal(noFood.nutrition, null);
    const remind = more => p(storage.backupReminder({ lastExport: at, workouts: [], weighIns: weighed, now, ...more }));
    // Targets made on 2026-11-01, before the backup: the dates alone would say nothing new, but the file had no food part.
    // Since the photos review (2026-12-05): at once, not after 14 days, as the food log's own 'no-food'.
    assert.deepEqual(remind({ nutrition: part(), marks: noFood }), { reason: 'no-food' }, 'settings saved, the backup had no food part and none on record did: remind');
    const day = p(storage.backupReminder({ lastExport: at, workouts: [], weighIns: weighed, now: new Date('2026-11-11T12:00:00Z'), nutrition: part(), marks: noFood }));
    assert.deepEqual(day, { reason: 'no-food' }, 'a day later, not 14');
    assert.deepEqual(remind({ nutrition: part(), marks: { ...noFood, foodSettings: storage.backupMarks({ nutrition: part() }).nutrition } }), null,
      'the settings as the last backup with the food part held them: nothing new');
    assert.deepEqual(remind({ nutrition: part({ goal: { weight: 70, unit: 'kg', setOn: '2026-11-05', goal: 'lose' } }), marks: { ...noFood, foodSettings: storage.backupMarks({ nutrition: part() }).nutrition } }),
      { reason: 'no-food' }, 'a goal set since that backup: at once');
    assert.equal(remind({ nutrition: part({}, []), marks: noFood }), null, 'no setting saved: nothing to cover');
    assert.equal(remind({ nutrition: null, marks: noFood }), null, 'the food part cannot be read now: nothing from the settings');
    // Marks of an unknown version: the dates decide (the targets, made before the backup, do not count).
    const food = part();
    const other = { ...storage.backupMarks({ weighIns: weighed, nutrition: food }), at, v: 3 };
    assert.equal(remind({ nutrition: part({ waterGoal: { ml: 3000 } }), marks: other }), null, 'v 3 marks ignored: a water goal cannot be told by date');
    assert.deepEqual(remind({ nutrition: part({ waterGoal: { ml: 3000 } }), marks: { ...other, v: 2 } }), { reason: 'old', days: 22 }, 'the same marks at v 2 are used');
    assert.equal(remind({ nutrition: food, marks: { ...other, v: undefined } }), null, 'marks with no version are not used either');
    assert.equal(storage.backupMarks({}).v, 2, 'version 2: the body-fat goal is in the fingerprint');
    assert.notEqual(storage.backupMarks({ nutrition: part({ fatGoal: { percent: 15, setOn: '2026-11-01', startPercent: 20, method: 'scale', goal: 'lose' } }) }).nutrition,
      storage.backupMarks({ nutrition: part() }).nutrition, 'a body-fat goal changes the fingerprint');
    assert.deepEqual(remind({ nutrition: part({ fatGoal: { percent: 15, setOn: '2026-11-01', startPercent: 20, method: 'scale', goal: 'lose' } }), marks: { ...other, v: 2 } }),
      { reason: 'old', days: 22 }, 'a body-fat goal set since the backup counts');
  });

  await test('version 1 marks (main\'s, kept before the update) are used for what they hold: no reminder a Download would clear', () => {
    const { storage } = browser();
    const now = new Date('2026-12-02T12:00:00Z');
    const at = '2026-11-12T12:00:00.000Z';   // 20 days before now
    // As main (64f9fac) kept them: v 1, the same weigh-in fingerprint, and the settings' fingerprint without fatGoal.
    const v1Print = nutrition => { const { fatGoal, ...before } = storage.nutritionSettings(nutrition); return storage.fingerprint(before); };
    const weighed = [W('2026-11-01', 81), W('2026-11-12', 80)];   // a weigh-in on the backup's own day
    const goal = { weight: 75, unit: 'kg', setOn: '2026-11-12', goal: 'lose' };   // a goal set that day
    const food = part({ goal });
    const v1 = { v: 1, at, weighIns: storage.backupMarks({ weighIns: weighed }).weighIns, nutrition: v1Print(food) };
    const remind = more => p(storage.backupReminder({ lastExport: at, workouts: [], weighIns: weighed, nutrition: food, now, marks: v1, ...more }));
    // The final review's case: by the dates alone both would count; the marks say nothing changed.
    assert.equal(remind(), null, 'nothing changed since the backup: no reminder');
    assert.deepEqual(remind({ marks: undefined })?.reason, 'old', 'without the marks the dates would have reminded');
    // Real changes still count.
    assert.deepEqual(remind({ weighIns: [...weighed, W('2026-11-20', 79)] }), { reason: 'old', days: 20 }, 'a weigh-in since');
    assert.deepEqual(remind({ nutrition: part({ goal, waterGoal: { ml: 3000 } }) }), { reason: 'old', days: 20 }, 'a water goal since');
    assert.deepEqual(remind({ nutrition: part({ goal, fatGoal: { percent: 15, setOn: '2026-11-20', startPercent: 20, method: 'scale', goal: 'lose' } }) }),
      { reason: 'old', days: 20 }, 'a body-fat goal: no version 1 backup held one');
    // Version 1 marks with no food part: no reminder at once (only version 2 can say so); after 14 days a saved setting counts, as on main.
    const v1NoFood = { ...v1, nutrition: null };
    assert.equal(p(storage.backupReminder({ lastExport: at, weighIns: weighed, nutrition: food, now: new Date('2026-11-13T12:00:00Z'), marks: v1NoFood })), null, 'a day later: quiet');
    assert.deepEqual(remind({ marks: v1NoFood }), { reason: 'old', days: 20 }, 'after 14 days the settings count');
    // The marks only count for their own backup.
    assert.equal(remind({ marks: { ...v1, at: '2026-11-01T12:00:00.000Z' } })?.reason, 'old', 'marks of another backup: the dates decide');
  });

  await test('without marks, a goal weight set on the backup\'s own day counts (the end of that day), the day before does not', () => {
    const { storage } = browser();
    const now = new Date(2026, 11, 2, 12, 0);
    const morning = new Date(2026, 10, 10, 9, 0).toISOString();
    const remind = goal => p(storage.backupReminder({ lastExport: morning, nutrition: part({ goal }, []), now }))?.reason ?? null;
    assert.equal(remind({ weight: 75, unit: 'kg', setOn: '2026-11-10', goal: 'lose' }), 'old', 'set the same day, maybe after the backup: remind');
    assert.equal(remind({ cleared: true, setOn: '2026-11-10' }), 'old', 'cleared the same day: remind');
    assert.equal(remind({ weight: 75, unit: 'kg', setOn: '2026-11-09', goal: 'lose' }), null, 'the day before: no reminder');
  });
  await test('the reminder with no backup yet counts weigh-ins and nutrition settings too', () => {
    const { storage } = browser();
    const remind = more => p(storage.backupReminder({ lastExport: null, workouts: [], ...more }));
    assert.deepEqual(remind({ weighIns: [W('2026-11-01', 80)] }), { reason: 'never' }, 'a weigh-in only');
    assert.deepEqual(remind({ nutrition: part() }), { reason: 'never' }, 'calorie targets only');
    assert.deepEqual(remind({ nutrition: part({ stepGoal: { steps: 8000 } }, []) }), { reason: 'never' }, 'a step goal only');
    assert.equal(remind({ nutrition: part({}, []), weighIns: [{ date: 'junk', weight: 80, unit: 'kg' }] }), null, 'nothing readable saved');
  });

  await test('Download then the reminder: marks from the real storage keep the reminder quiet until something changes', async () => {
    const b = browser({ [KEY('workouts')]: [{ ...workout('a', '2026-11-01'), finishedAt: '2026-11-01T18:00:00.000Z' }], [KEY('bodyweight')]: [W('2026-11-01', 80)] });
    const exportedAt = new Date('2026-11-10T12:00:00Z');
    const food = part();
    const data = b.storage.exportAll(exportedAt);
    b.storage.markExported(exportedAt, b.storage.backupMarks({ weighIns: data.bodyweight, nutrition: food }));
    const now = new Date('2026-12-02T12:00:00Z');
    const due = () => p(b.storage.backupReminder({ lastExport: b.storage.readLastExport(), workouts: b.storage.readWorkouts(), weighIns: b.storage.readBodyweight(),
      nutrition: food, marks: b.storage.readExportMarks(), now }));
    assert.equal(due(), null, '22 days, nothing new');
    await b.storage.saveBodyweight(W('2026-10-20', 82));
    assert.deepEqual(due(), { reason: 'old', days: 22 }, 'a backdated weigh-in saved afterwards');
    await b.storage.removeBodyweight('2026-10-20');
    assert.equal(due(), null, 'taken away again: the same as the file');
  });

  await test('data safety: the storage used counts only the app\'s own keys', () => {
    const b = browser({ [KEY('workouts')]: [workout('a', '2026-11-20')], 'someone-else': 'x'.repeat(5000) });
    const expected = KEY('workouts').length + b.get('workouts').length;
    assert.equal(b.storage.storageUsed(), expected);
    assert.equal(b.storage.dataSize([['workout-optimizer:a', 'abc'], ['other', 'abcdef']]), 'workout-optimizer:a'.length + 3);
    assert.deepEqual([0, 1023, 1024, 245760, 1048576, 1300000].map(b.storage.sizeText), ['less than 1 KB', 'less than 1 KB', '1 KB', '240 KB', '1.0 MB', '1.2 MB']);
    assert.equal(b.storage.storageUsed({ get length() { throw new Error('blocked'); } }), null, 'storage that can\'t be read gives null, not a crash');
  });

  await test('data safety: the browser is asked to keep the data after the first workout, again at most every 7 days, and never throws', async () => {
    const calls = [];
    const api = (granted = true) => ({ persisted: async () => { calls.push('persisted'); return false; }, persist: async () => { calls.push('persist'); return granted; } });
    // Not before a workout is saved.
    const empty = browser({}, { storage: api() });
    assert.equal(await empty.storage.askToKeep(), false);
    assert.deepEqual([calls.includes('persist'), empty.get('keep-asked')], [false, undefined]);
    // After one: asked, noted, and not asked again.
    calls.length = 0;
    const one = browser({ [KEY('workouts')]: [workout('a', '2026-11-20')] }, { storage: api() });
    assert.equal(await one.storage.askToKeep(), true);
    assert.ok(one.get('keep-asked'), 'the ask is noted');
    assert.equal(await one.storage.askToKeep(), false);
    assert.deepEqual(calls.filter(call => call === 'persist').length, 1, 'asked once within 7 days');
    // finish asks, once the workout is saved.
    calls.length = 0;
    const fresh = browser({ [KEY('draft')]: '"x"' }, { storage: api(false) });
    await fresh.storage.finish(workout('f', '2026-12-01'), '"x"');
    await new Promise(resolve => setTimeout(resolve, 0));
    assert.deepEqual([calls.includes('persist'), Boolean(fresh.get('keep-asked'))], [true, true], 'finish asks, and the ask is noted');
    // A refusal: asked again at most once every 7 days while the browser still says no.
    calls.length = 0;
    const no = browser({ [KEY('workouts')]: [workout('a', '2026-11-20')] }, { storage: api(false) });
    const at = days => new Date(Date.parse('2026-12-01T10:00:00.000Z') + days * 24 * 60 * 60 * 1000);
    const asks = () => calls.filter(call => call === 'persist').length;
    assert.equal(await no.storage.askToKeep(undefined, at(0)), false);
    assert.equal(no.get('keep-asked'), '"2026-12-01T10:00:00.000Z"', 'the time of the ask is kept');
    assert.equal(await no.storage.askToKeep(undefined, at(1)), false);
    assert.equal(await no.storage.askToKeep(undefined, at(6.99)), false);
    assert.equal(asks(), 1, 'not again within 7 days');
    await no.storage.askToKeep(undefined, at(7));
    assert.equal(asks(), 2, 'asked again after 7 days');
    assert.equal(no.get('keep-asked'), JSON.stringify(at(7).toISOString()), 'and the new time is kept');
    await no.storage.askToKeep(undefined, at(10));
    assert.equal(asks(), 2, 'the 7 days count from the latest ask');
    // An unreadable note counts as never asked.
    calls.length = 0;
    const damaged = browser({ [KEY('workouts')]: [workout('a', '2026-11-20')], [KEY('keep-asked')]: '{oops' }, { storage: api(false) });
    await damaged.storage.askToKeep();
    assert.equal(asks(), 1);
    // Already kept: no ask needed, even when the 7 days are up.
    calls.length = 0;
    const kept = browser({ [KEY('workouts')]: [workout('a', '2026-11-20')] }, { storage: { persisted: async () => true, persist: async () => { calls.push('persist'); return true; } } });
    assert.equal(await kept.storage.askToKeep(), true);
    assert.deepEqual(calls, []);
    // No API, a throwing API, or a full browser: false, never an error.
    const seed = { [KEY('workouts')]: [workout('a', '2026-11-20')] };
    assert.equal(await browser(seed).storage.askToKeep(), false);
    assert.equal(await browser(seed, { storage: { persist: async () => { throw new Error('denied'); } } }).storage.askToKeep(), false);
    const full = browser(seed, { storage: api() });
    full.control.failOn = KEY('keep-asked');
    assert.equal(await full.storage.askToKeep(), false, 'not asked when the ask can\'t be noted, so it can\'t repeat');
    // The state read for Home.
    assert.equal(await browser().storage.keepState(), 'unknown');
    assert.equal(await browser({}, { storage: { persisted: async () => true } }).storage.keepState(), 'kept');
    assert.equal(await browser({}, { storage: { persisted: async () => false } }).storage.keepState(), 'may-clear');
    assert.equal(await browser({}, { storage: { persisted: async () => { throw new Error('x'); } } }).storage.keepState(), 'unknown');
  });

  await test('version 2: the nutrition part is passed through, a food-only file is accepted, a version 1 file reads as before', () => {
    const { storage } = browser();
    const nutrition = { foods: [], meals: [], entries: [{ id: 'e1', v: 1, day: '2026-12-01', slot: 'lunch', kind: 'quick', name: 'Soup', kcal: 200, protein: 5, carbs: 30, fat: 4 }],
      targets: [], measurements: [], settings: { profile: null, goal: null }, deleted: [] };
    // Passed through untouched: workout-storage.js never reads inside it (nutrition-data.js does).
    let read = storage.readBackup(JSON.stringify({ app: 'workout-optimizer', kind: 'backup', version: 2, workouts: [workout('a', '2026-11-20')], nutrition }));
    assert.equal(read.ok, true);
    assert.deepEqual(p(read.backup.nutrition), nutrition);
    // A file with only food data is not "nothing to restore".
    read = storage.readBackup(JSON.stringify({ app: 'workout-optimizer', kind: 'backup', version: 2, workouts: [], nutrition }));
    assert.deepEqual([read.ok, read.summary.workouts, read.summary.newWorkouts], [true, 0, 0]);
    // Settings alone count as food data too; an empty nutrition part does not.
    assert.equal(storage.readBackup(JSON.stringify({ app: 'workout-optimizer', kind: 'backup', version: 2, nutrition: { settings: { profile: { sex: 'male' }, goal: null } } })).ok, true);
    for (const empty of [{}, { foods: [], entries: [], settings: { profile: null, goal: null }, deleted: [] }, [], 'food', null]) {
      const out = storage.readBackup(JSON.stringify({ app: 'workout-optimizer', kind: 'backup', version: 2, workouts: [], nutrition: empty }));
      assert.deepEqual([out.ok, out.error], [false, 'The backup has nothing in it to restore.'], JSON.stringify(empty));
    }
    // A list or a string where the part should be is not passed through.
    assert.equal(storage.readBackup(JSON.stringify({ app: 'workout-optimizer', kind: 'backup', version: 2, workouts: [workout('a', '2026-11-20')], nutrition: [1] })).backup.nutrition, null);
    // A version 1 file (before the food log) reads exactly as before, with no nutrition part.
    read = storage.readBackup(JSON.stringify({ app: 'workout-optimizer', kind: 'backup', version: 1, workouts: [workout('a', '2026-11-20')] }));
    assert.deepEqual([read.ok, read.backup.nutrition, read.summary.workouts], [true, null, 1]);
    // exportAll is unchanged and synchronous: no nutrition key (home-data.js adds it from the food log).
    const exported = storage.exportAll(new Date('2026-12-03T10:00:00Z'));
    assert.equal(typeof exported.then, 'undefined', 'not a promise');
    assert.equal('nutrition' in exported, false);
  });

  await test('the backup file name carries the date', () => {
    assert.equal(browser().storage.backupName(new Date(2026, 10, 8)), 'workout-optimizer-backup-2026-11-08.json');
  });

  // 2026-12-17: writeTogether used to remove every key it was given before putting the old values back. In a browser
  // that refuses every write, that removed the workouts, the program, the answers and the weigh-ins for good.
  await test('a browser that starts refusing every write loses nothing', async () => {
    const seed = { [KEY('workouts')]: [workout('a', '2026-11-20', [set(135, 8, { rir: 1 })]), workout('b', '2026-11-22')], [KEY('program')]: PROGRAM, [KEY('weight-unit')]: '"lb"',
      [KEY('answers')]: { confirmed: ['a'], setAside: [], oldWarmups: {}, stallReset: {} }, [KEY('deleted')]: ['x'], [KEY('bodyweight')]: [{ date: '2026-11-21', weight: 180, unit: 'lb' }] };
    const file = JSON.stringify({ app: 'workout-optimizer', kind: 'backup', version: 2, workouts: [workout('c', '2026-11-25')], program: { ...PROGRAM, id: 'p2' }, unit: 'kg',
      answers: { confirmed: ['c'] }, bodyweight: [{ date: '2026-11-23', weight: 181, unit: 'lb' }], deleted: ['y'] });
    const changes = {
      'saving the program': s => s.saveProgramAndUnit({ ...PROGRAM, name: 'Changed' }, 'kg', s.programSnapshot()),
      'editing a workout': s => s.updateWorkout('a', { exercises: [{ exerciseId: 'barbell-back-squat', sets: [set(140, 8, { rir: 1 })] }] }),
      'deleting a workout': s => s.deleteWorkout('b', { reprogram: program => ({ ...program, name: 'Changed' }) }),
      'the logger saving a draft with the program': s => s.commit(null, () => ({ draft: workout('d', '2026-11-28'), program: { ...PROGRAM, name: 'Changed' } })),
      'restoring a backup': s => s.restoreBackup(s.readBackup(file).backup, { useProgram: true }),
    };
    for (const [name, change] of Object.entries(changes)) {
      for (const works of [0, 1]) {   // refused from the first write on, and from the second
        const here = browser(seed);
        const before = JSON.stringify([...here.data]);
        let left = works;
        here.control.full = () => left-- <= 0;
        await assert.rejects(change(here.storage), /QuotaExceeded/, name);
        for (const key of Object.keys(seed)) assert.equal(here.data.has(key), true, `${name}, refused after ${works}: ${key} is still saved`);
        if (!works) assert.equal(JSON.stringify([...here.data]), before, `${name}: nothing could be written, so nothing changed`);
      }
    }
  });

  await test('a save that fails in a full browser puts the values that got larger back first', async () => {
    const long = { ...PROGRAM, name: 'A program with a name of forty characters' };
    const here = browser({ [KEY('program')]: long, [KEY('answers')]: { confirmed: [], setAside: [], oldWarmups: {}, stallReset: {} }, [KEY('draft')]: workout('d', '2026-11-28') });
    const before = JSON.stringify([...here.data]);
    const used = () => [...here.data].reduce((sum, [key, text]) => sum + key.length + text.length, 0);
    const room = used() + 5;   // five characters to spare
    here.control.full = (key, data, value) => used() - (data.get(key)?.length ?? 0) + value.length > room;
    // The program gets shorter, the answers use the room it gave up, and then the draft doesn't fit.
    await assert.rejects(here.storage.commit(here.get('draft'), () => ({ draft: workout('d', '2026-11-28', [set(150, 5), set(150, 5), set(150, 5)]), program: PROGRAM,
      answers: { confirmed: [], setAside: [], oldWarmups: {}, stallReset: { 'barbell-back-squat': 'a' } } })), /QuotaExceeded/);
    assert.equal(JSON.stringify([...here.data]), before, 'everything is exactly as it was');
  });

  // ---------- security pass (2026-12-18): a restore copies known fields only, and keeps room to save a workout ----------
  const FILE = extra => JSON.stringify({ app: 'workout-optimizer', kind: 'backup', version: 2, workouts: [], program: null, unit: 'lb', bodyweight: [], ...extra });
  const used = here => [...here.data].reduce((sum, [key, text]) => sum + key.length + text.length, 0);

  await test('every field the logger saves comes back from a restore, in its order, and nothing else does', async () => {
    const full = { id: 'f1', date: '2026-12-10', name: 'Push A', focusTags: ['chest', 'triceps'], format: 2, note: 'Felt strong',
      programId: 'p1', programDayId: 'push-a', programDate: '2026-12-10', programName: 'Push Pull Legs',
      exercises: [{ exerciseId: 'flat-bench-press', sets: [set(95, 10, { warmup: true }), set(185, 6, { rir: 2 })], plannedSets: 3, repRange: [6, 10],
        lowerNext: false, backedOff: true, targetSource: 'rules', note: 'Pause on the chest' }],
      finishedAt: '2026-12-10T18:00:00.000Z', startedAt: '2026-12-10T17:00:00.000Z', editedAt: '2026-12-11T08:00:00.000Z' };
    const first = browser({ [KEY('workouts')]: [full], [KEY('program')]: PROGRAM, [KEY('deleted')]: ['gone-1'],
      [KEY('answers')]: { confirmed: ['f1'], setAside: [], oldWarmups: { 'flat-bench-press': true }, stallReset: { 'flat-bench-press': 'f1' } } });
    const file = JSON.stringify(first.storage.exportAll(new Date('2026-12-12T10:00:00Z')));
    const wiped = browser();
    const read = wiped.storage.readBackup(file);
    assert.equal(read.ok, true);
    await wiped.storage.restoreBackup(read.backup, { useProgram: true });
    assert.equal(wiped.get('workouts'), JSON.stringify([full]), 'the workout is written exactly as it was saved');
    assert.deepEqual(wiped.json('answers'), first.json('answers'));
    assert.deepEqual(wiped.json('deleted'), ['gone-1']);
    // An unknown field anywhere in a workout is left out; the rest of the workout is kept.
    const odd = { ...full, id: 'f2', extra: 'x', exercises: [{ ...full.exercises[0], extra: { a: 1 }, sets: [{ ...set(185, 6), extra: 'y', weight: 185 }] }] };
    const other = browser();
    const readOdd = other.storage.readBackup(FILE({ workouts: [odd] }));
    await other.storage.restoreBackup(readOdd.backup);
    const saved = other.json('workouts')[0];
    assert.equal('extra' in saved || 'extra' in saved.exercises[0] || 'extra' in saved.exercises[0].sets[0], false);
    assert.equal(saved.note, 'Felt strong');
  });

  await test('reviewer payload 1: a workout with a 4.8 MB field nothing reads restores without the field', async () => {
    const here = browser({ [KEY('workouts')]: [workout('a', '2026-12-01')] });
    const file = FILE({ workouts: [{ ...workout('big', '2026-12-02'), unread: 'x'.repeat(4.8 * 1024 * 1024) }] });
    const read = here.storage.readBackup(file);
    assert.equal(read.ok, true);
    assert.equal(read.summary.newWorkouts, 1);
    await here.storage.restoreBackup(read.backup);
    assert.equal(here.json('workouts').length, 2);
    assert.ok(used(here) < 2000, `the field is not saved (${used(here)} characters used)`);
    assert.ok(!JSON.stringify(here.storage.exportAll()).includes('xxxx'), 'and no later backup carries it');
    // Texts that are kept are held to a length: a 4 MB name is cut to 200 characters.
    const named = browser();
    const readNamed = named.storage.readBackup(FILE({ workouts: [{ ...workout('n', '2026-12-02'), name: 'n'.repeat(4 * 1024 * 1024) }] }));
    await named.storage.restoreBackup(readNamed.backup);
    assert.equal(named.json('workouts')[0].name.length, 200);
  });

  await test('reviewer payload 2: a 4 MB "deleted" entry is not kept, and the file restores nothing', async () => {
    const here = browser({ [KEY('workouts')]: [workout('a', '2026-12-01')], [KEY('deleted')]: ['old'] });
    const before = JSON.stringify([...here.data]);
    const read = here.storage.readBackup(FILE({ deleted: ['d'.repeat(4 * 1024 * 1024)] }));
    assert.equal(read.ok, false);
    assert.equal(read.error, 'The backup has nothing in it to restore.');
    assert.equal(JSON.stringify([...here.data]), before, 'nothing on the phone changed');
    // Beside a real deleted id, only the real one is restored.
    const mixed = here.storage.readBackup(FILE({ deleted: ['d'.repeat(4 * 1024 * 1024), 'real-1', '<img src=x>'] }));
    assert.deepEqual(p(mixed.backup.deleted), ['real-1']);
  });

  await test('a file that would leave too little room to save a workout is refused, and nothing changes', async () => {
    // A phone already holding 4.4 MB (its own coach log, say): 200 KB of new workouts would leave under 500 KB.
    const here = browser({ [KEY('workouts')]: [workout('a', '2026-12-01')], [KEY('coach-log')]: 'z'.repeat(4.4 * 1024 * 1024) });
    const before = JSON.stringify([...here.data]);
    const many = Array.from({ length: 2000 }, (_, i) => ({ ...workout(`w${i}`, '2026-11-01'), note: 'n'.repeat(80) }));
    const read = here.storage.readBackup(FILE({ workouts: many }));
    assert.equal(read.ok, false);
    assert.match(read.error, /^This file would leave too little room on this phone to save a workout\. It adds \d+ KB, and \d+ KB is free\. Nothing was restored\.$/);
    assert.equal(JSON.stringify([...here.data]), before);
    // The same file on a phone with room restores, and a file whose workouts are all here already adds nothing to refuse.
    const roomy = browser();
    const ok = roomy.storage.readBackup(FILE({ workouts: many }));
    assert.equal(ok.ok, true);
    await roomy.storage.restoreBackup(ok.backup);
    assert.equal(roomy.json('workouts').length, 2000);
    roomy.data.set(KEY('coach-log'), 'z'.repeat(4.4 * 1024 * 1024));
    assert.equal(roomy.storage.readBackup(FILE({ workouts: many })).ok, true, 'restoring your own backup again is never refused');
    // The second check, on what is written: the phone filled up between the confirm step and Restore.
    const late = browser();
    const confirmed = late.storage.readBackup(FILE({ workouts: many }));
    late.data.set(KEY('coach-log'), 'z'.repeat(4.4 * 1024 * 1024));
    const lateBefore = JSON.stringify([...late.data]);
    await assert.rejects(late.storage.restoreBackup(confirmed.backup), /no-room/);
    assert.equal(JSON.stringify([...late.data]), lateBefore);
  });

  await test('the restore\'s field lists hold every field a writer saves (fix check F1)', async () => {
    const root = path.join(__dirname, '..');
    const read = file => fs.readFileSync(path.join(root, file), 'utf8');
    // Keys of an object literal's text: shorthand names and "name:" at the start of an entry, at any depth.
    const keysOf = text => [...text.matchAll(/[{,]\s*([A-Za-z_$][\w$]*)\s*(?=[,:}])/g)].map(match => match[1]);
    const grab = (text, pattern, label) => { const found = text.match(pattern); assert.ok(found, `${label}: not found; update this test with the writer`); return found[1]; };
    const logger = read('workout.js');
    const extras = read('logger-extras.js');
    const storage = read('workout-storage.js');
    const saved = {
      workout: [
        ...keysOf(grab(logger, /const completed = (\{[\s\S]*?\});/, 'workout.js completed')),
        ...[...logger.matchAll(/\bcompleted\.([A-Za-z_$][\w$]*)\s*=(?!=)/g)].map(match => match[1]),
        ...keysOf(grab(storage, /const updated = (\{[^;]*\});/, 'updateWorkout updated')),
      ],
      exercise: [
        ...grab(logger, /exercise\.sets\.length\)\.map\(\(\{([^}]*)\}\) =>/, 'workout.js exercise map').split(',').map(name => name.trim()),
        ...keysOf(grab(logger, /exercise\.sets\.length\)\.map\(\(\{[^}]*\}\) => \((\{[\s\S]*?\})\)\);/, 'workout.js exercise map output')),
        'note',   // withExerciseNote
      ],
      set: [
        ...keysOf(grab(extras, /const set = (\{[^;]*\});/, 'logger-extras.js readTypedSet')),
        ...[...grab(extras, /function readTypedSet([\s\S]*?)\n  \}/, 'readTypedSet body').matchAll(/\bset\.([A-Za-z_$][\w$]*)\s*=(?!=)/g)].map(match => match[1]),
        ...keysOf(grab(storage, /const clean = (\{[^;]*\});/, 'editedSets clean')),
        ...[...grab(storage, /function editedSets([\s\S]*?)\n  \}/, 'editedSets body').matchAll(/\bclean\.([A-Za-z_$][\w$]*)\s*=(?!=)/g)].map(match => match[1]),
      ],
    };
    // Spread sources, not fields: ...rest is the old workout, kept as it was.
    const notFields = new Set(['rest']);
    const lists = browser().storage.restoreFields;
    for (const kind of ['workout', 'exercise', 'set']) {
      const missing = [...new Set(saved[kind])].filter(name => !notFields.has(name) && !lists[kind].includes(name));
      assert.deepEqual(missing, [], `${kind} fields saved but dropped by a restore: add them to ${kind}Fields in workout-storage.js`);
    }
    // The reading itself works: it finds the fields known today.
    for (const name of ['id', 'programName', 'finishedAt', 'startedAt', 'editedAt', 'format']) assert.ok(saved.workout.includes(name), name);
    for (const name of ['exerciseId', 'targetSource', 'backedOff', 'note']) assert.ok(saved.exercise.includes(name), name);
    for (const name of ['weight', 'unit', 'reps', 'rir', 'warmup']) assert.ok(saved.set.includes(name), name);
    // The logger changes sets in more places than these literals (the RIR pick, the row's tick, the pop-up's editor),
    // some through a spread, so its finish saves each set from setFields alone (security pass S1, 2026-12-21).
    assert.match(logger, /exerciseId, sets: sets\.map\(savedSet\)/, 'workout.js saves each set through savedSet');
    assert.match(logger, /const setKeys = workoutStorage\.restoreFields\.set;\s*const savedSet = set => Object\.fromEntries\(Object\.entries\(set\)\.filter\(\(\[key\]\) => setKeys\.includes\(key\)\)\);/,
      'savedSet keeps only the restore\'s set fields');
  });

  await test('answers from a file: the four kinds with plain ids, and a later version\'s small ones; nothing large', async () => {
    const here = browser();
    const read = here.storage.readBackup(FILE({ workouts: [workout('a', '2026-12-01')], answers: { confirmed: ['a', 'x'.repeat(300)], setAside: [], oldWarmups: { 'leg-press': true, 'Bad Id': true },
      stallReset: { 'leg-press': 'a' }, later: 'kept', huge: 'h'.repeat(1024 * 1024) } }));
    assert.deepEqual(p(read.backup.answers), { later: 'kept', confirmed: ['a'], setAside: [], oldWarmups: { 'leg-press': true }, stallReset: { 'leg-press': 'a' } });
  });

  await test('the program in use from a file is held to the saved programs\' check', async () => {
    const here = browser();
    const read = here.storage.readBackup(FILE({ workouts: [workout('a', '2026-12-01')], program: { id: 'x'.repeat(300), name: 'Odd', days: [] } }));
    assert.equal(read.summary.program, null, 'an id no version makes: the program is left out, the workouts restore');
    const noDays = here.storage.readBackup(FILE({ workouts: [workout('a', '2026-12-01')], program: { id: 'p9', name: 'Odd', days: 'many' } }));
    assert.equal(noDays.summary.program, null);
    const noId = here.storage.readBackup(FILE({ program: { id: null, name: 'Mine', days: [] } }));
    assert.equal(noId.summary.program, 'Mine', 'a program with no id, as older versions made, still restores');
    assert.equal(p(noId.backup.program).id, null, 'and is kept as it was');
  });

  console.log(`PASS: ${passed.length} backup and body-weight tests`);
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
