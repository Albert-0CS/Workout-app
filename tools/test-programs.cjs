// Tests for several saved programs in workout-storage.js: swapping, two tabs, a full disk, the older app (c262570, frozen
// in tools/fixtures/old-app) and backups both ways. Run: node tools/test-programs.cjs
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const P = require('../program.js');

const file = name => fs.readFileSync(path.join(__dirname, name), 'utf8');
const NEW = [file('../program.js'), file('../workout-storage.js')];
const OLD = [file('fixtures/old-app/program-c262570.js'), file('fixtures/old-app/workout-storage-c262570.js')];
const KEY = name => `workout-optimizer:${name}`;

// One browser's storage. tab(source) opens the app in it, as many times as wanted, new or old. control.failOn: the key
// whose next write throws. control.allow: how many more writes work before every one throws. control.room: how many
// characters fit. The tabs share a working Locks API.
function browser(seed = {}) {
  const data = new Map(Object.entries(seed).map(([name, value]) => [KEY(name), JSON.stringify(value)]));
  const control = { failOn: null, writes: [] };
  const localStorage = {
    getItem: key => data.has(key) ? data.get(key) : null,
    setItem: (key, value) => {
      if (control.allow !== undefined && control.allow-- <= 0) throw new Error('QuotaExceededError');
      if (control.room && [...data].reduce((sum, [name, text]) => sum + (name === key ? 0 : text.length), String(value).length) > control.room) throw new Error('QuotaExceededError');
      if (control.failOn === key) { control.failOn = null; throw new Error('QuotaExceededError'); }
      data.set(key, String(value));
      control.writes.push(new Map(data));
    },
    removeItem: key => data.delete(key),
    get length() { return data.size; },
    key: i => [...data.keys()][i] ?? null,
  };
  let line = Promise.resolve();
  const navigator = { locks: { request: (name, ...rest) => (line = line.catch(() => {}).then(rest.at(-1))) } };
  const tab = sources => {
    const window = {};
    const context = vm.createContext({ window, globalThis: window, localStorage, navigator, JSON, Date, Number, Math, Map, Set, Array, Object, String, Promise, Error, RangeError, TypeError });
    for (const source of sources) vm.runInContext(source, context);
    return { storage: window.workoutStorage, P: window.workoutProgram };
  };
  return { data, control, tab, json: name => JSON.parse(data.get(KEY(name)) ?? 'null'), text: () => JSON.stringify([...data].sort()) };
}
const plain = value => JSON.parse(JSON.stringify(value));
const at = day => new Date(`${day}T10:00:00`);
const step = { value: 5, unit: 'lb' };
function program(id, name, extra = {}) {
  let made = { ...P.newProgram({ ...P.defaults(), id, startDate: '2026-11-30', varyWorkouts: true, ...extra }), name };
  for (const day of made.days) made = P.addExercise(made, day.id, 'barbell-back-squat', { step });
  return made;
}
const A = program('pa', 'First');
const B = program('pb', 'Second', { splitId: 'upper-lower', weekdays: [1, 2, 4, 5] });
const workout = (id, owner, day, date) => ({ id, date, name: day.name, finishedAt: `${date}T18:00:00.000Z`, programId: owner.id, programName: owner.name, programDayId: day.id, programDate: date,
  exercises: [{ exerciseId: 'barbell-back-squat', sets: [{ weight: 100, unit: 'lb', reps: 8 }] }] });
const ids = list => plain(list).map(entry => entry.id);
const seeded = (extra = {}) => browser({ program: A, programs: { version: 1, programs: [P.pause(B, '2026-11-30', [], { unstarted: true })] }, ...extra });
// The workouts a program calls for on a date that were missed before it.
const missed = (held, workouts, date) => P.agenda({ program: plain(held), workouts, date }).pending.filter(entry => entry.missed).length;
const today = () => { const now = new Date(); return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`; };
const ahead = (days, from = new Date()) => new Date(from.getFullYear(), from.getMonth(), from.getDate() + days, 10);
const fileOf = (held, programs, extra = {}) => JSON.stringify({ app: 'workout-optimizer', kind: 'backup', version: 2, workouts: [], bodyweight: [], answers: null, unit: 'lb', program: held, ...(programs ? { programs } : {}), ...extra });
const passed = [];
const test = async (name, run) => { await run(); passed.push(name); };

(async () => {
  await test('the phone\'s data: one program, read as it was and not written to', () => {
    const phone = browser({ program: A });
    const before = phone.text();
    const { storage } = phone.tab(NEW);
    assert.deepEqual(plain(storage.readProgram()), plain(A));
    assert.deepEqual(plain(storage.readSavedPrograms()), []);
    assert.equal('programs' in plain(storage.exportAll()), false, 'a backup with one program has the shape it always had');
    assert.equal(phone.text(), before);
  });

  await test('swap away and back: the template, the skips, the weekdays moved and the place are kept', async () => {
    const moved = P.skip(P.moveDay(A, A.days[2].id, 6, '2026-12-09'), A.days[0].id, '2026-11-30');
    const logged = [workout('w1', A, A.days[1], '2026-12-02')];
    const here = seeded({ program: moved, workouts: logged, answers: { confirmed: ['w1'], setAside: [], oldWarmups: {}, stallReset: {} }, coach: { on: true, declined: {} } });
    const { storage } = here.tab(NEW);
    const shared = ['workouts', 'answers', 'coach'].map(here.json);
    await storage.swapProgram('pb', { fromId: 'pa', now: at('2026-12-09') });
    assert.equal(here.json('program').id, 'pb');
    assert.equal(here.json('program').startDate, '2026-12-09', 'never used before, so it starts now');
    assert.deepEqual(ids(storage.readSavedPrograms()), ['pa']);
    await storage.swapProgram('pa', { fromId: 'pb', now: at('2026-12-21') });
    const { away, ...back } = here.json('program');
    assert.deepEqual(back, plain(moved), 'everything but the time away');
    assert.deepEqual(away, [{ from: '2026-12-09', until: '2026-12-21' }]);
    const pending = P.agenda({ program: here.json('program'), workouts: logged, date: '2026-12-21' }).pending.map(entry => entry.date);
    const before = P.agenda({ program: moved, workouts: logged, date: '2026-12-09' }).pending.map(entry => entry.date);
    assert.equal(before.at(-1), '2026-12-09', 'the workout of the swap day was still to do');
    assert.deepEqual(pending, [...before.slice(0, -1), '2026-12-21'], 'what was missed still waits, and nothing from the swap day on');
    assert.deepEqual(ids(storage.readSavedPrograms()), ['pb']);
    assert.deepEqual(['workouts', 'answers', 'coach'].map(here.json), shared, 'logged workouts, answers and the coach are shared and untouched');
  });

  await test('the unit follows only when the two programs differ in it', async () => {
    const kilos = program('pk', 'Kilos', { unit: 'kg', steps: P.defaults('kg').steps });
    const here = seeded({ 'weight-unit': 'kg', programs: { version: 1, programs: [B, kilos] } });
    const { storage } = here.tab(NEW);
    await storage.swapProgram('pb', { fromId: 'pa' });
    assert.equal(here.json('weight-unit'), 'kg', 'a unit chosen in the logger stays between two pound programs');
    await storage.swapProgram('pk', { fromId: 'pb' });
    await storage.swapProgram('pa', { fromId: 'pk' });
    assert.equal(here.json('weight-unit'), 'lb');
  });

  await test('an unfinished program workout blocks a swap; an empty workout doesn\'t', async () => {
    const draft = { id: 'd', date: '2026-12-09', name: 'Full Body A', programId: 'pa', programDayId: A.days[0].id, exercises: [] };
    const here = seeded({ draft });
    const { storage } = here.tab(NEW);
    const before = here.text();
    await assert.rejects(storage.swapProgram('pb', { fromId: 'pa' }), /unfinished-program-workout/);
    await assert.rejects(storage.saveProgramAndUnit(program('pn', 'New'), 'lb', storage.programSnapshot()), /unfinished-program-workout/);
    assert.equal(here.text(), before);
    const { programDayId, programId, ...empty } = draft;
    await seeded({ draft: empty }).tab(NEW).storage.swapProgram('pb', { fromId: 'pa' });
  });

  await test('a write that fails leaves both programs as they were, and no moment has one missing', async () => {
    for (const key of ['programs', 'program']) {
      const here = seeded();
      const before = here.text();
      here.control.failOn = KEY(key);
      await assert.rejects(here.tab(NEW).storage.swapProgram('pb', { fromId: 'pa' }), /Quota/);
      assert.equal(here.text(), before, `${key} fails`);
    }
    // A browser that refuses every write from now on: neither program is lost, whichever write it starts at.
    for (const allow of [0, 1]) {
      const stuck = seeded();
      stuck.control.allow = allow;
      const { storage } = stuck.tab(NEW);
      await assert.rejects(storage.swapProgram('pb', { fromId: 'pa' }), /Quota/);
      assert.equal(storage.readProgram().id, 'pa', `refused after ${allow}`);
      assert.deepEqual(ids(storage.readSavedPrograms()), ['pb']);
    }
    // A browser with room for one of the two copies only: everything is put back exactly.
    const big = seeded({ programs: { version: 1, programs: [{ ...B, name: 'B'.repeat(4000) }] } });
    const bigWas = big.text();
    big.control.room = [...big.data.values()].join('').length + JSON.stringify(A).length + 200;
    await assert.rejects(big.tab(NEW).storage.swapProgram('pb', { fromId: 'pa' }), /Quota/);
    assert.equal(big.text(), bigWas);
    // The browser closed between any two writes: at each step both programs can still be read.
    const here = seeded();
    await here.tab(NEW).storage.swapProgram('pb', { fromId: 'pa' });
    assert.ok(here.control.writes.length >= 2);
    for (const moment of here.control.writes) {
      const left = browser();
      for (const [key, value] of moment) left.data.set(key, value);
      const { storage } = left.tab(NEW);
      assert.deepEqual([storage.readProgram().id, ...ids(storage.readSavedPrograms())].sort(), ['pa', 'pb']);
    }
  });

  await test('two tabs: the second swap, save or delete is told, never written over the first', async () => {
    const here = seeded();
    here.data.set(KEY('programs'), JSON.stringify({ version: 1, programs: [B, program('pc', 'Third')] }));
    const [one, two] = [here.tab(NEW).storage, here.tab(NEW).storage];
    const opened = plain(two.readSavedPrograms().find(entry => entry.id === 'pb'));
    const snapshot = two.programSnapshot();
    const results = await Promise.allSettled([one.swapProgram('pb', { fromId: 'pa' }), two.swapProgram('pc', { fromId: 'pa' })]);
    assert.deepEqual(results.map(result => result.status), ['fulfilled', 'rejected']);
    assert.match(results[1].reason.message, /program-changed/);
    assert.equal(here.json('program').id, 'pb');
    await assert.rejects(two.storeProgram({ ...opened, name: 'Edited' }, opened), /program-changed/, 'it is in use now');
    await assert.rejects(two.saveProgramAndUnit({ ...A, name: 'Edited' }, 'lb', snapshot), /program-changed/);
    await assert.rejects(two.deleteProgram('pb'), /program-in-use/);
    assert.equal(await two.changeProgram('pa', latest => ({ ...latest, skipped: [1] })), false, 'a skip for the program swapped out meanwhile');
    assert.deepEqual([here.json('program').id, ...ids(one.readSavedPrograms())].sort(), ['pa', 'pb', 'pc']);
  });

  await test('saving, making and deleting a saved program', async () => {
    const here = seeded({ workouts: [workout('w1', B, B.days[0], '2026-12-01')] });
    const { storage } = here.tab(NEW);
    const opened = plain(storage.readSavedPrograms()[0]);
    await storage.storeProgram({ ...opened, name: 'Renamed' }, opened);
    assert.equal(storage.readSavedPrograms()[0].name, 'Renamed');
    await assert.rejects(storage.storeProgram({ ...opened, name: 'Again' }, opened), /program-changed/);
    await storage.storeProgram(program('pn', 'New one'));
    assert.deepEqual(ids(storage.readSavedPrograms()), ['pn', 'pb']);
    await assert.rejects(storage.storeProgram(program('pa', 'Same id as the one in use')), /program-changed/);
    assert.equal(await storage.deleteProgram('pb'), true);
    assert.equal(await storage.deleteProgram('pb'), false);
    assert.deepEqual([ids(storage.readSavedPrograms()), here.json('workouts').length, here.json('program').id], [['pn'], 1, 'pa'], 'the workouts stay');
    // Starting a new program puts the one in use aside.
    await storage.saveProgramAndUnit(program('pz', 'Started'), 'lb', storage.programSnapshot());
    assert.deepEqual([here.json('program').id, ids(storage.readSavedPrograms())], ['pz', ['pa', 'pn']]);
  });

  await test('a deleted workout renumbers the skips of a saved program, as it does for the one in use', async () => {
    const made = program('po', 'Own schedule', { schedule: 'flexible' });
    const own = P.skip(made, made.days[2].id, '2026-12-03', 2);   // two workouts done, then the third turn skipped
    const logged = own.days.slice(0, 2).map((day, i) => ({ ...workout(`w${i}`, own, day, `2026-12-0${i + 1}`), programDate: null }));
    const remove = { reprogram: (latest, shown) => P.afterDelete(latest, shown, 'w0') };   // as workout.js passes it
    const inUse = browser({ workouts: logged, program: own });
    await inUse.tab(NEW).storage.deleteWorkout('w0', remove);
    const here = seeded({ workouts: logged, programs: { version: 1, programs: [own, B] } });
    const { storage } = here.tab(NEW);
    assert.equal(await storage.deleteWorkout('w0', remove), true);
    assert.deepEqual(here.json('programs').programs, [inUse.json('program'), plain(B)]);
    assert.deepEqual([own.skipped[0].turn, here.json('programs').programs[0].skipped[0].turn], [2, 1]);
    assert.deepEqual(here.json('program'), plain(A), 'the program in use had no part in it');
  });

  await test('swapped out and back on one day, today\'s workout is still offered, on both kinds of schedule', async () => {
    for (const own of [A, program('pr', 'Rolling', { splitId: 'ppl-rolling' })]) {
      const logged = P.calendar({ program: own, workouts: [], from: '2026-11-30', to: '2026-12-08', today: '2026-12-09' }).filter(entry => entry.dayId)
        .map((entry, i) => workout(`w${i}`, own, own.days.find(day => day.id === entry.dayId), entry.date));
      const here = seeded({ program: own, workouts: logged });
      const { storage } = here.tab(NEW);
      const before = P.agenda({ program: own, workouts: logged, date: '2026-12-09' });
      assert.equal(before.today.status, 'due');
      await storage.swapProgram('pb', { fromId: own.id, now: at('2026-12-09') });
      await storage.swapProgram(own.id, { fromId: 'pb', now: new Date('2026-12-09T20:00:00') });
      assert.deepEqual(P.agenda({ program: here.json('program'), workouts: logged, date: '2026-12-09' }), before, own.schedule);
      await storage.swapProgram('pb', { fromId: own.id, now: at('2026-12-09') });
      await storage.swapProgram(own.id, { fromId: 'pb', now: at('2026-12-21') });
      assert.equal(missed(here.json('program'), logged, '2026-12-21'), 0, `${own.schedule}: nothing is missed`);
    }
  });

  await test('a swap after today\'s workout is done: a rotation goes on with the next one', async () => {
    const own = program('pr', 'Rolling', { splitId: 'ppl-rolling' });
    const logged = [workout('w0', own, own.days[0], '2026-11-30')];
    const here = seeded({ program: own, workouts: logged });
    const { storage } = here.tab(NEW);
    await storage.swapProgram('pb', { fromId: 'pr', now: at('2026-11-30') });
    await storage.swapProgram('pr', { fromId: 'pb', now: at('2026-12-21') });
    assert.deepEqual(here.json('program').away, [{ from: '2026-12-01', until: '2026-12-21' }]);
    assert.equal(P.agenda({ program: here.json('program'), workouts: logged, date: '2026-12-21' }).open.dayId, own.days[1].id);
  });

  await test('the date of a swap is the local one, just before and just after midnight', async () => {
    const zone = process.env.TZ;
    try {
      for (const TZ of ['America/Los_Angeles', 'Asia/Tokyo']) {
        process.env.TZ = TZ;
        for (const [time, from, date] of [['2026-12-08T23:30:00', '2026-12-09', '2026-12-08'], ['2026-12-09T00:30:00', '2026-12-09', '2026-12-09'], ['2026-12-09T23:30:00', '2026-12-09', '2026-12-09'], ['2026-12-10T00:30:00', '2026-12-11', '2026-12-10']]) {
          const here = seeded();
          const { storage } = here.tab(NEW);
          await storage.swapProgram('pb', { fromId: 'pa', now: new Date(time) });
          assert.deepEqual([storage.readSavedPrograms()[0].away[0].from, here.json('program').startDate], [from, date], `${TZ} ${time}`);
        }
      }
    } finally {
      if (zone === undefined) delete process.env.TZ; else process.env.TZ = zone;
    }
  });

  await test('the program in use can\'t be swapped in again, so an older copy never replaces an edit', async () => {
    const here = seeded();
    const { storage } = here.tab(NEW);
    await storage.swapProgram('pb', { fromId: 'pa' });
    await storage.swapProgram('pa', { fromId: 'pb' });   // the list now holds a copy of it
    await storage.changeProgram('pa', latest => ({ ...latest, name: 'Edited' }));
    await assert.rejects(storage.swapProgram('pa', { fromId: 'pa' }), /program-changed/);
    assert.equal(here.json('program').name, 'Edited');
  });

  await test('a program whose place can\'t be worked out is put aside as it is', async () => {
    const here = seeded();
    const tab = here.tab(NEW);
    tab.P.pause = () => { throw new TypeError('unreadable'); };
    await tab.storage.swapProgram('pb', { fromId: 'pa' });
    assert.deepEqual(here.json('programs').programs[0], plain(A));
    assert.equal(here.json('program').id, 'pb');
  });

  await test('starting a new program, or restoring one, puts the one in use aside with its place', async () => {
    const start = { ...A, startDate: today() };
    const later = ahead(21);
    const day = `${later.getFullYear()}-${String(later.getMonth() + 1).padStart(2, '0')}-${String(later.getDate()).padStart(2, '0')}`;
    const check = async (here, storage, from, what) => {
      assert.ok(storage.readSavedPrograms().find(entry => entry.id === 'pa').away?.length, `${what}: put aside`);
      await storage.swapProgram('pa', { fromId: from, now: later });
      assert.equal(missed(here.json('program'), [], day), 0, `${what}: nothing is missed on return`);
    };
    const begun = seeded({ program: start });
    const one = begun.tab(NEW).storage;
    await one.saveProgramAndUnit(program('pn', 'New'), 'lb', one.programSnapshot());
    await check(begun, one, 'pn', 'a new program');
    const used = seeded({ program: start });
    const two = used.tab(NEW).storage;
    await two.restoreBackup(two.readBackup(fileOf(program('pf', 'File'))).backup, { useProgram: true });
    await check(used, two, 'pf', 'a restore with its program');
    const kept = seeded({ program: B, programs: { version: 1, programs: [] } });
    const three = kept.tab(NEW).storage;
    await three.restoreBackup(three.readBackup(fileOf(start)).backup, { useProgram: false });
    await check(kept, three, 'pb', 'a restore without its program');
    // A file made earlier: the days since then were not missed either.
    const past = seeded({ program: B, programs: { version: 1, programs: [] } });
    const four = past.tab(NEW).storage;
    await four.restoreBackup(four.readBackup(fileOf(A, null, { exportedAt: at('2026-11-30').toISOString() })).backup, { useProgram: false });
    assert.equal(four.readSavedPrograms()[0].away[0].from, '2026-11-30');
  });

  await test('a swap makes room by dropping the coach\'s log, as the other saves do', async () => {
    const here = seeded({ 'coach-log': Array.from({ length: 40 }, (unused, i) => ({ at: `2026-12-01T10:00:${String(i).padStart(2, '0')}.000Z`, note: 'x'.repeat(200) })) });
    here.control.room = [...here.data.values()].join('').length + 10;
    const { storage } = here.tab(NEW);
    await storage.swapProgram('pb', { fromId: 'pa' });
    assert.equal(here.json('program').id, 'pb');
    const other = seeded({ 'coach-log': here.json('coach-log') ?? [], });
    other.data.set(KEY('coach-log'), JSON.stringify(Array.from({ length: 40 }, () => ({ note: 'x'.repeat(200) }))));
    other.control.room = [...other.data.values()].join('').length + 10;
    const start = other.tab(NEW).storage;
    await start.saveProgramAndUnit(program('pn', 'New'), 'lb', start.programSnapshot());
    assert.equal(other.json('program').id, 'pn');
  });

  await test('a finished workout makes room by dropping the AI coach\'s record first, never what you entered (final review S1)', async () => {
    const record = Array.from({ length: 30 }, (unused, i) => ({ id: 'l' + i, at: '2026-12-17T09:00:00.000Z', task: 'overview', request: 'x'.repeat(4900) }));
    const rules = Array.from({ length: 4 }, (unused, i) => ({ id: 'r' + i, at: '2026-12-01T10:00:00.000Z' }));
    for (const withRules of [false, true]) {
    const here = seeded({ 'coach-ai-log': record, ...(withRules ? { 'coach-log': rules } : {}), 'coach-ai-chat': [{ who: 'you', text: 'Is my bench stuck?' }] });
    const { storage } = here.tab(NEW);
    const snapshot = await storage.saveDraft({ id: 'd1', date: '2026-12-18', exercises: [] }, null);
    here.control.room = [...here.data.values()].join('').length + 10;
    await storage.finish({ id: 'd1', date: '2026-12-18', exercises: [{ exerciseId: 'flat-bench-press', sets: [{ weight: 135, unit: 'lb', reps: 8 }] }] }, snapshot);
    assert.equal(here.json('workouts').at(-1).id, 'd1', 'the workout is saved, not left as a draft');
    assert.equal(here.json('coach-ai-log'), null, 'the AI coach\'s record went');
    assert.deepEqual([here.json('coach-log')?.length ?? null, here.json('coach-ai-chat').length], [withRules ? 4 : null, 1], 'the rules coach\'s log and your chat stay, as there was room then');
    }
  });

  await test('a saved program with no id is restored with one made from it, once (final review Could)', async () => {
    const { id, ...noId } = plain(P.pause(B, '2026-11-30', [], { unstarted: true }));
    const text = fileOf(A, [noId]);
    const fresh = browser({ program: A });
    const { storage } = fresh.tab(NEW);
    const read = storage.readBackup(text);
    assert.equal(read.summary.newPrograms, 1, 'it counts');
    await storage.restoreBackup(read.backup, { useProgram: true });
    const saved = storage.readSavedPrograms();
    assert.equal(saved.length, 1);
    assert.match(saved[0].id, /^r[0-9a-z]+$/);
    assert.equal(saved[0].name, noId.name);
    const before = fresh.text();
    await storage.restoreBackup(storage.readBackup(text).backup, { useProgram: true });
    assert.equal(fresh.text(), before, 'the same file again adds nothing');
    // Taken not as the one in use, it is put aside like any other, with its id.
    const other = browser({ program: A });
    const two = other.tab(NEW).storage;
    await two.restoreBackup(two.readBackup(fileOf({ ...noId, name: 'Old one' })).backup, { useProgram: false });
    assert.deepEqual(two.readSavedPrograms().map(p => [p.name, /^r/.test(p.id)]), [['Old one', true]]);
  });

  await test('damaged saved programs are passed over, and nothing throws', () => {
    for (const bad of ['text', [], { programs: 'x' }, { programs: [null, 3, [], B, B] }]) {
      const { storage } = seeded({ programs: bad }).tab(NEW);
      assert.ok(storage.readSavedPrograms().length <= 1);
    }
  });

  await test('the older app edits or replaces the program in use, then this one opens', async () => {
    const here = seeded();
    const now = here.tab(NEW).storage;
    await now.swapProgram('pb', { fromId: 'pa', now: at('2026-12-09') });
    await now.swapProgram('pa', { fromId: 'pb', now: at('2026-12-16') });
    const old = here.tab(OLD);
    const read = plain(old.storage.readProgram());
    assert.equal(read.id, 'pa');
    assert.deepEqual(plain(old.P.check(read)), [], 'the older app accepts a program that was swapped');
    assert.equal(old.P.agenda({ program: read, workouts: [], date: '2026-12-16' }).kind, 'program');
    // Its edit wins over the older copy in the saved list.
    old.storage.saveProgram({ ...read, name: 'Edited in the older app' });
    assert.equal(now.readProgram().name, 'Edited in the older app');
    assert.deepEqual(ids(now.readSavedPrograms()), ['pb']);
    await now.swapProgram('pb', { fromId: 'pa' });
    assert.equal(now.readSavedPrograms()[0].name, 'Edited in the older app');
    // It replaces the program: the new one is in use, and the one it replaced is still here from when it was swapped in.
    old.storage.saveProgram(program('px', 'Made in the older app'));
    assert.equal(now.readProgram().id, 'px');
    assert.deepEqual(ids(now.readSavedPrograms()).sort(), ['pa', 'pb']);
  });

  await test('backups: old file into this app', async () => {
    const source = browser({ program: program('pf', 'From the file'), workouts: [workout('w9', A, A.days[0], '2026-11-30')] });
    const text = JSON.stringify(source.tab(OLD).storage.exportAll());
    const here = seeded();
    const { storage } = here.tab(NEW);
    const { ok, backup, summary } = storage.readBackup(text);
    assert.equal(ok, true);
    assert.equal('programs' in summary, false);
    const done = await storage.restoreBackup(backup, { useProgram: true });
    assert.equal(done.program, true);
    assert.equal(here.json('program').id, 'pf');
    assert.deepEqual(ids(storage.readSavedPrograms()), ['pa', 'pb'], 'the program in use is put aside, not lost');
    // Not taken as the one in use: it is saved beside the others.
    const other = seeded();
    const kept = await other.tab(NEW).storage.restoreBackup(backup, { useProgram: false });
    assert.deepEqual([kept.program, kept.programs, other.json('program').id, ids(other.tab(NEW).storage.readSavedPrograms())], [false, 1, 'pa', ['pb', 'pf']]);
  });

  await test('backups: a new file into the older app, and back into this one', async () => {
    const source = seeded({ workouts: [workout('w9', A, A.days[0], '2026-11-30')] });
    const exported = plain(source.tab(NEW).storage.exportAll());
    assert.deepEqual([exported.version, exported.program.id, ids(exported.programs)], [2, 'pa', ['pb']]);
    const text = JSON.stringify(exported);
    const older = browser();
    const old = older.tab(OLD).storage;
    const read = old.readBackup(text);
    assert.equal(read.ok, true);
    await old.restoreBackup(read.backup, { useProgram: true });
    assert.deepEqual([older.json('program').id, older.json('workouts').length, older.json('programs')], ['pa', 1, null]);
    // A fresh phone gets all of them. A second restore adds nothing.
    const fresh = browser();
    const { storage } = fresh.tab(NEW);
    const { backup, summary } = storage.readBackup(text);
    assert.deepEqual([summary.programs, summary.newPrograms], [1, 1]);
    await storage.restoreBackup(backup, { useProgram: true });
    assert.deepEqual([fresh.json('program').id, ids(storage.readSavedPrograms())], ['pa', ['pb']]);
    const before = fresh.text();
    const again = await storage.restoreBackup(storage.readBackup(text).backup, { useProgram: false });
    assert.equal(again.programs, undefined);
    assert.equal(fresh.text(), before);
    // One edited here keeps its edit, and a program the file doesn't have is never deleted.
    const mine = seeded({ programs: { version: 1, programs: [{ ...B, name: 'Edited here' }, program('pc', 'Only here')] } });
    const own = mine.tab(NEW).storage;
    await own.restoreBackup(own.readBackup(text).backup, { useProgram: false });
    assert.deepEqual(plain(own.readSavedPrograms()).map(entry => entry.name), ['Edited here', 'Only here']);
  });

  await test('backups: a restore closed between any two writes has every program', async () => {
    const here = seeded();
    const { storage } = here.tab(NEW);
    await storage.restoreBackup(storage.readBackup(fileOf(program('pf', 'From the file'), [program('pg', 'Also')])).backup, { useProgram: true });
    assert.ok(here.control.writes.length >= 3);
    for (const moment of here.control.writes) {
      const left = browser();
      for (const [key, value] of moment) left.data.set(key, value);
      const now = left.tab(NEW).storage;
      const all = [now.readProgram().id, ...ids(now.readSavedPrograms())];
      assert.ok(['pa', 'pb'].every(id => all.includes(id)), all.join());
    }
  });

  await test('backups: the file\'s program is also here, edited: both are kept, and the name says which is which', async () => {
    const theirs = P.skip(A, A.days[0].id, '2026-11-30');
    const edited = P.setSets({ ...A, name: 'First' }, A.days[0].id, 'barbell-back-squat', 6);
    // Saved here, beside the one in use.
    const beside = browser({ program: B, programs: { version: 1, programs: [P.pause(edited, '2026-12-02', [])] } });
    const one = beside.tab(NEW).storage;
    const read = one.readBackup(fileOf(theirs));
    assert.equal(read.summary.ownVersion, 'First (saved here)');
    const done = await one.restoreBackup(read.backup, { useProgram: true });
    assert.equal(done.kept, 'First (saved here)');
    assert.deepEqual(beside.json('program'), plain(theirs), 'the file\'s is in use, as it is in the file');
    const saved = plain(one.readSavedPrograms());
    assert.deepEqual(saved.map(entry => entry.name), ['First (saved here)', 'Second']);
    assert.deepEqual([saved[0].days, saved[0].exercises], [plain(edited).days, plain(edited).exercises], 'the edit is whole');
    assert.notEqual(saved[0].id, 'pa');
    assert.deepEqual(beside.json('programs').programs.filter(entry => entry.id === 'pa'), [plain(theirs)], 'the list\'s own copy of the one in use is the file\'s too, not an older one');
    // It can be swapped in, and swapping the file's out later never writes over it.
    await one.swapProgram(saved[0].id, { fromId: 'pa', now: ahead(30) });
    const day = one.readProgram().startDate;
    assert.equal(missed(beside.json('program'), [], day), 0, 'it starts on the day it is first used');
    assert.deepEqual(plain(one.readSavedPrograms()).map(entry => entry.name).sort(), ['First', 'Second']);
    // In use here: the same.
    const using = seeded({ program: edited });
    const two = using.tab(NEW).storage;
    assert.equal((await two.restoreBackup(two.readBackup(fileOf(theirs)).backup, { useProgram: true })).kept, 'First (saved here)');
    assert.deepEqual(plain(two.readSavedPrograms()).map(entry => entry.name), ['First (saved here)', 'Second']);
    // The same file again adds nothing. Nor does a program that only moved on in its week.
    const before = using.text();
    const again = await two.restoreBackup(two.readBackup(fileOf(theirs)).backup, { useProgram: true });
    assert.equal(again.kept, undefined);
    assert.equal(using.text(), before);
    const placed = seeded({ program: theirs });
    const three = placed.tab(NEW).storage;
    const same = three.readBackup(fileOf(A));
    assert.equal('ownVersion' in same.summary, false);
    await three.restoreBackup(same.backup, { useProgram: true });
    assert.deepEqual(ids(three.readSavedPrograms()), ['pb']);
    // Without the file's program, what is here stays as it is.
    const off = seeded({ program: edited });
    const four = off.tab(NEW).storage;
    const was = off.text();
    await four.restoreBackup(four.readBackup(fileOf(theirs)).backup, { useProgram: false });
    assert.equal(off.text(), was);
    // Closed between any two writes, the edit is always somewhere.
    for (const moment of beside.control.writes) assert.ok([...moment.values()].some(text => text.includes('"sets":6')));
  });

  await test('backups: a program named twice in a file counts once', () => {
    const { summary } = seeded().tab(NEW).storage.readBackup(fileOf(program('pf', 'File'), [B, B, program('pf', 'File'), program('pg', 'More')]));
    assert.deepEqual([summary.programs, summary.newPrograms], [2, 1]);
  });

  await test('backups: a restore that fails changes nothing, and ids that aren\'t plain are left out', async () => {
    const text = JSON.stringify({ ...plain(seeded().tab(NEW).storage.exportAll()), program: program('pf', 'From the file') });
    const here = seeded({ programs: { version: 1, programs: [] } });
    const { storage } = here.tab(NEW);
    const before = here.text();
    here.control.failOn = KEY('program');
    await assert.rejects(storage.restoreBackup(storage.readBackup(text).backup, { useProgram: true }), /Quota/);
    assert.equal(here.text(), before);
    const odd = storage.readBackup(JSON.stringify({ app: 'workout-optimizer', kind: 'backup', version: 2, workouts: [], program: null, programs: [{ ...B, id: '"]<b>' }, { ...B, id: 4 }, { id: 'pq' }, B] }));
    assert.equal(odd.ok, true, 'a file with only saved programs is not empty');
    assert.equal(odd.summary.programs, 1);
  });

  await test('the program builder searches as the library does, and the restore screen speaks of saved programs', () => {
    const page = file('../program.html');
    const search = page.indexOf('src="exercise-search.js"');
    assert.ok(search > 0 && search < page.indexOf('src="program-setup.js"'), 'program.html loads exercise-search.js first');
    const setup = file('../program-setup.js');
    assert.ok(/S\.matches\(query,/.test(setup) && /found\(exercise, picker\.query\)/.test(setup), 'the shared search, with no list of its own');
    const data = file('../home-data.js');
    assert.match(data, /count\(done\.programs, 'saved program'\)/);
    assert.ok(!/would be replaced/.test(data), 'the program here is kept, not replaced');
  });

  console.log(`PASS: several programs, ${passed.length} tests.`);
})().catch(error => { console.error(error); process.exitCode = 1; });
