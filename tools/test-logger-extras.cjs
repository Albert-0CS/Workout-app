// Tests for the logger extras added 2026-12-02: the rest timer and the exercise note (logger-extras.js), the note in
// saved workouts and backups (workout-storage.js), the free-workout weight jump (equipment.js freeJump) and the
// nickname search shared by the library and the logger's picker (exercise-search.js).
// Run: node tools/test-logger-extras.cjs. The browser scripts run here in a sandbox, as in test-backup.cjs.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
function load(file, extra = {}) {
  const window = {};
  vm.runInNewContext(read(file), { window, ...extra });
  return window;
}
const { restTimer: R, exerciseNotes: N } = load('logger-extras.js');
const S = load('exercise-search.js').exerciseSearch;
const E = load('equipment.js').workoutEquipment;
const { nextTargets } = require(path.join(root, 'progression.js'));
const p = value => JSON.parse(JSON.stringify(value)); // a sandbox object, made plain for comparing

// A browser with its own storage, for workout-storage.js. failOn: a key whose next write throws.
function browser(seed = {}) {
  const data = new Map(Object.entries(seed).map(([key, value]) => [key, typeof value === 'string' ? value : JSON.stringify(value)]));
  const localStorage = {
    getItem: key => data.has(key) ? data.get(key) : null,
    setItem: (key, value) => data.set(key, String(value)),
    removeItem: key => data.delete(key),
    get length() { return data.size; },
    key: i => [...data.keys()][i] ?? null,
  };
  const window = {};
  vm.runInNewContext(read('workout-storage.js'), { window, localStorage, navigator: {}, JSON, Date, Number, Math, Map, Set, Array, Object, String, Promise, Error, RangeError, TypeError });
  return { storage: window.workoutStorage, json: name => JSON.parse(data.get('workout-optimizer:' + name) ?? 'null') };
}
// A stand-in for localStorage that can be told to fail.
function store(seed = {}) {
  const data = new Map(Object.entries(seed));
  return { data, broken: false,
    getItem(key) { if (this.broken) throw new Error('blocked'); return data.has(key) ? data.get(key) : null; },
    setItem(key, value) { if (this.broken) throw new Error('QuotaExceededError'); data.set(key, String(value)); },
    removeItem(key) { if (this.broken) throw new Error('blocked'); data.delete(key); } };
}

const passed = [];
const test = async (name, run) => { await run(); passed.push(name); };
const T0 = Date.UTC(2026, 11, 2, 18, 0, 0);

(async () => {
  // ---------- the rest timer ----------
  await test('a rest starts at 2:00 after a working set and 1:00 after a warm-up, and counts down from its end time', () => {
    const lengths = R.readLengths(null);
    assert.deepEqual({ ...lengths }, { work: 120, warmup: 60 });
    const work = R.start({ workoutId: 'w1', warmup: false, lengths, now: T0 });
    assert.deepEqual(p(work), { workoutId: 'w1', kind: 'work', startedAt: T0, endsAt: T0 + 120000 });
    assert.equal(R.start({ workoutId: 'w1', warmup: true, lengths, now: T0 }).endsAt, T0 + 60000);
    assert.deepEqual(p(R.state(work, { workoutId: 'w1', now: T0 + 30000 })), { remaining: 90000, total: 120000, done: false });
    assert.equal(R.clock(90000), '1:30');
  });

  await test('a reload or a locked phone reads the time from the end time: 5 minutes later it is over, not still at 1:30', () => {
    const timer = JSON.parse(JSON.stringify(R.start({ workoutId: 'w1', lengths: null, now: T0 })));   // as saved and read back
    assert.deepEqual(p(R.state(timer, { workoutId: 'w1', now: T0 + 5 * 60000 })), { remaining: 0, total: 120000, done: true });
    assert.equal(R.state(timer, { workoutId: 'w1', now: T0 + 119001 }).done, false, 'still running with under a second left');
    assert.equal(R.clock(999), '0:01', 'seconds round up, so 0:00 only shows once it is over');
  });

  await test('a finished rest goes after 15 minutes, and a rest from another workout or a broken record shows nothing', () => {
    const timer = R.start({ workoutId: 'w1', lengths: null, now: T0 });
    assert.notEqual(R.state(timer, { workoutId: 'w1', now: timer.endsAt + 15 * 60000 }), null);
    assert.equal(R.state(timer, { workoutId: 'w1', now: timer.endsAt + 15 * 60000 + 1 }), null);
    assert.equal(R.state(timer, { workoutId: 'w2', now: T0 }), null, 'not after the workout it belongs to is finished');
    for (const broken of [null, 'x', {}, { workoutId: 'w1', startedAt: T0, endsAt: 'soon' }, { workoutId: 'w1', startedAt: T0, endsAt: T0 - 1 },
      { workoutId: 'w1', startedAt: T0, endsAt: T0 + 3600000 }]) assert.equal(R.state(broken, { workoutId: 'w1', now: T0 }), null, JSON.stringify(broken));
    // A clock set back never shows more than the whole rest.
    assert.equal(R.state(timer, { workoutId: 'w1', now: T0 - 60000 }).remaining, 120000);
  });

  await test('+ and − move this rest and the length of the next ones, within 15 seconds and 10 minutes', () => {
    const timer = R.start({ workoutId: 'w1', lengths: null, now: T0 });
    const longer = R.adjust(timer, null, 15, T0 + 10000);
    assert.equal(longer.timer.endsAt, T0 + 135000);
    assert.deepEqual({ ...longer.lengths }, { work: 135, warmup: 60 });
    assert.equal(R.start({ workoutId: 'w1', lengths: longer.lengths, now: T0 }).endsAt, T0 + 135000, 'the next rest starts on it');
    const shorter = R.adjust(timer, { work: 120, warmup: 60 }, -15, T0 + 110000);
    assert.equal(shorter.timer.endsAt, T0 + 110000, 'never ends before now');
    assert.equal(R.state(shorter.timer, { workoutId: 'w1', now: T0 + 110000 }).done, true);
    assert.equal(shorter.lengths.work, 105);
    // Floors and ceilings.
    assert.equal(R.adjust(R.start({ workoutId: 'w1', warmup: true, lengths: { work: 120, warmup: 15 }, now: T0 }), { work: 120, warmup: 15 }, -15, T0).lengths.warmup, 15);
    let grown = { timer: R.start({ workoutId: 'w1', lengths: { work: 600 }, now: T0 }), lengths: { work: 600, warmup: 60 } };
    grown = R.adjust(grown.timer, grown.lengths, 15, T0 + 300000);
    assert.equal(grown.lengths.work, 600);
    assert.ok(grown.timer.endsAt - (T0 + 300000) <= 600000);
    assert.notEqual(R.state(grown.timer, { workoutId: 'w1', now: T0 + 300000 }), null, 'a grown rest is still shown');
    assert.equal(R.cleanLength(97, 120), 90);
    assert.equal(R.cleanLength(NaN, 120), 120);
    assert.equal(R.cleanLength(9999, 120), 600);
  });

  await test('saving fails quietly, and unreadable saved values fall back to the defaults', () => {
    const own = store({ [R.keys.timer]: '{not json', [R.keys.lengths]: JSON.stringify({ work: 'long', warmup: 45 }) });
    const loaded = R.load(own);
    assert.equal(loaded.timer, null);
    assert.deepEqual({ ...loaded.lengths }, { work: 120, warmup: 45 });
    const timer = R.start({ workoutId: 'w1', lengths: loaded.lengths, now: T0 });
    assert.equal(R.saveTimer(own, timer), true);
    assert.deepEqual(p(R.load(own).timer), p(timer));
    own.broken = true;
    assert.equal(R.saveTimer(own, null), false, 'a blocked storage never throws');
    assert.equal(R.saveLengths(own, { work: 90 }), false);
    assert.deepEqual(p(R.load(own)), { timer: null, lengths: { work: 120, warmup: 60 } });
    own.broken = false;
    assert.equal(R.saveTimer(own, null), true);
    assert.equal(own.data.has(R.keys.timer), false, 'dismissing removes it');
    assert.equal(R.spoken(135), '2 minutes 15 seconds');
    assert.equal(R.spoken(60), '1 minute');
  });

  // ---------- the note on each exercise ----------
  const day = (id, date, entries) => ({ id, date, name: 'Legs', exercises: entries.map(([exerciseId, note]) => ({ exerciseId, sets: [{ weight: 100, unit: 'lb', reps: 8, rir: 1 }], ...(note === undefined ? {} : { note }) })) });
  await test('the note shown next time is the newest one, says whether it is from last time, and looks back 5 sessions', () => {
    const history = [day('a', '2026-11-01', [['leg-press', 'Seat on 4']]), day('b', '2026-11-03', [['leg-press'], ['hack-squat', 'Feet high']]),
      day('c', '2026-11-05', [['hack-squat']])];
    assert.deepEqual(p(N.lastNote(history, 'leg-press')), { note: 'Seat on 4', date: '2026-11-01', latest: false });
    assert.deepEqual(p(N.lastNote(history, 'hack-squat')), { note: 'Feet high', date: '2026-11-03', latest: false });
    const newest = [...history, day('d', '2026-11-07', [['leg-press', '  Seat on 5  ']])];
    assert.deepEqual(p(N.lastNote(newest, 'leg-press')), { note: 'Seat on 5', date: '2026-11-07', latest: true });
    assert.equal(N.lastNote(newest, 'lat-pulldown'), null);
    const old = [day('a', '2026-10-01', [['leg-press', 'Old']]), ...['b', 'c', 'd', 'e', 'f'].map((id, i) => day(id, `2026-10-0${i + 2}`, [['leg-press']]))];
    assert.equal(N.lastNote(old, 'leg-press'), null, 'not from 6 sessions back');
    assert.equal(N.lastNote(old.slice(0, 5), 'leg-press').note, 'Old', '4 sessions back is still shown');
    assert.equal(N.lastNote([day('x', '2026-10-01', [['leg-press', 42]])], 'leg-press'), null, 'a note that isn\'t text is passed over');
    assert.equal(N.lastNote(null, 'leg-press'), null);
  });

  await test('a note never changes a target', () => {
    const plan = { repRange: [8, 12], sets: 1, step: { value: 10, unit: 'lb' } };
    const plain = [day('a', '2026-11-01', [['leg-press']])];
    const noted = [day('a', '2026-11-01', [['leg-press', 'Go heavier, felt easy. Lower it next time? 999 lb']])];
    const args = workouts => ({ workouts, exerciseId: 'leg-press', plan, today: '2026-11-04' });
    assert.deepEqual(p(nextTargets(args(noted)).targets), p(nextTargets(args(plain)).targets));
  });

  await test('workout-storage: a note is cleaned to one short line', () => {
    const { storage } = browser();
    assert.equal(storage.cleanNote('  Seat on 4,\n  wide   grip '), 'Seat on 4, wide grip');
    assert.equal(storage.cleanNote('x'.repeat(300)).length, 140);
    assert.equal(storage.cleanNote(undefined), '');
    assert.deepEqual(p(storage.withExerciseNote({ exerciseId: 'a', sets: [], note: 'old' }, undefined)), { exerciseId: 'a', sets: [], note: 'old' }, 'undefined leaves it');
    assert.deepEqual(p(storage.withExerciseNote({ exerciseId: 'a', sets: [], note: 'old' }, '  ')), { exerciseId: 'a', sets: [] }, 'blank removes it');
    assert.deepEqual(p(storage.withExerciseNote({ exerciseId: 'a', sets: [] }, ' new ')), { exerciseId: 'a', sets: [], note: 'new' });
  });

  await test('workout-storage: an old workout without notes reads and saves back unchanged, and an edit keeps or changes a note', async () => {
    const old = { id: 'o', date: '2026-11-20', name: 'Legs', format: 2, finishedAt: '2026-11-20T18:00:00.000Z',
      exercises: [{ exerciseId: 'leg-press', sets: [{ weight: 200, unit: 'lb', reps: 10, rir: 1 }], plannedSets: 3, repRange: [8, 12] },
        { exerciseId: 'lat-pulldown', sets: [{ weight: 100, unit: 'lb', reps: 10, rir: 2 }], note: 'Wide grip' }] };
    const here = browser({ 'workout-optimizer:workouts': [old] });
    assert.deepEqual(p(here.storage.readWorkouts()), [old], 'read as saved: no note field is added');
    const shown = here.storage.readWorkouts()[0];
    const sets = shown.exercises.map(exercise => ({ exerciseId: exercise.exerciseId, sets: exercise.sets }));
    // Sets changed, notes not sent: both notes stay as they were.
    const kept = await here.storage.updateWorkout('o', { exercises: sets.map((entry, i) => i ? entry : { ...entry, sets: [{ ...entry.sets[0], reps: 11 }] }), opened: shown },
      new Date('2026-12-02T10:00:00Z'));
    assert.equal(kept.exercises[1].note, 'Wide grip');
    assert.equal('note' in kept.exercises[0], false);
    assert.deepEqual(p(kept.exercises[0]), { ...old.exercises[0], sets: [{ weight: 200, unit: 'lb', reps: 11, rir: 1 }] }, 'everything else on it is kept');
    // A note added on one, and the other's removed.
    const changed = await here.storage.updateWorkout('o', { exercises: [{ ...sets[0], note: ' Seat on 4 ' }, { ...sets[1], note: '' }], opened: here.storage.readWorkouts()[0] });
    assert.equal(changed.exercises[0].note, 'Seat on 4');
    assert.equal('note' in changed.exercises[1], false);
    assert.equal(here.json('workouts')[0].exercises[0].plannedSets, 3, 'the plan stays');
  });

  await test('workout-storage: a note-only edit keeps your answers about the workout, and so the next target; a set edit drops them', async () => {
    const lp = (id, date, weight, reps) => ({ id, date, name: 'Legs', format: 2, finishedAt: date + 'T18:00:00.000Z',
      exercises: [{ exerciseId: 'leg-press', sets: [{ weight, unit: 'lb', reps, rir: 1 }], plannedSets: 1, repRange: [8, 12] }] });
    const history = [lp('a', '2026-11-20', 200, 10), lp('b', '2026-11-23', 210, 8), lp('c', '2026-11-26', 400, 11)];
    const answers = { confirmed: ['c'], setAside: [], oldWarmups: {}, stallReset: { 'leg-press': 'c' } };
    const here = browser({ 'workout-optimizer:workouts': history, 'workout-optimizer:answers': answers });
    const plan = { repRange: [8, 12], sets: 1, step: { value: 10, unit: 'lb' } };
    const target = () => {
      const saved = here.storage.readAnswers();
      return p(nextTargets({ workouts: p(here.storage.readWorkouts()), exerciseId: 'leg-press', plan, today: '2026-11-28', confirmed: saved.confirmed, setAside: saved.setAside }).targets);
    };
    const before = target();
    const shown = () => here.storage.readWorkouts().find(workout => workout.id === 'c');
    const entry = () => shown().exercises.map(exercise => ({ exerciseId: exercise.exerciseId, sets: exercise.sets }));
    await here.storage.updateWorkout('c', { exercises: entry().map(item => ({ ...item, note: 'New seat' })), opened: shown() });
    assert.deepEqual(here.json('answers'), answers, 'the answers are exactly as they were');
    assert.deepEqual(target(), before, 'the next target is the same');
    assert.equal(here.json('workouts')[2].exercises[0].note, 'New seat');
    assert.ok(here.json('workouts')[2].editedAt, 'editedAt is still stamped');
    // The rating counts as a set change too.
    await here.storage.updateWorkout('c', { exercises: entry().map(item => ({ ...item, sets: [{ ...item.sets[0], rir: 2 }] })), opened: shown() });
    assert.deepEqual(here.json('answers').confirmed, [], 'a changed set drops the typo answer');
    assert.equal(here.json('answers').stallReset['leg-press'], undefined, 'and the stall count started after it');
  });

  await test('workout-storage: notes go in a backup and come back in a restore, and the backup version is untouched', async () => {
    const saved = [{ id: 'n', date: '2026-11-21', name: 'Back', exercises: [{ exerciseId: 'lat-pulldown', sets: [{ weight: 100, unit: 'lb', reps: 10, rir: 1 }], note: 'Wide grip' }] },
      { id: 'm', date: '2026-11-22', name: 'Old', exercises: [{ exerciseId: 'leg-press', sets: [{ weight: 200, unit: 'lb', reps: 10 }] }] }];
    const first = browser({ 'workout-optimizer:workouts': saved });
    const file = JSON.stringify(first.storage.exportAll(new Date('2026-12-02T10:00:00Z')));
    assert.equal(JSON.parse(file).workouts[0].exercises[0].note, 'Wide grip');
    const wiped = browser();
    const readBack = wiped.storage.readBackup(file);
    assert.equal(readBack.ok, true);
    await wiped.storage.restoreBackup(readBack.backup);
    assert.deepEqual(wiped.json('workouts'), saved, 'with and without notes, exactly as saved');
    // A file from before notes (no note anywhere) still restores.
    const before = JSON.stringify({ app: 'workout-optimizer', kind: 'backup', version: 1, workouts: [saved[1]] });
    assert.equal(browser().storage.readBackup(before).ok, true);
  });

  // ---------- + and − in a free workout ----------
  await test('a free workout moves the weight by the jump for the exercise\'s equipment', () => {
    assert.equal(E.freeJump('Leg Press', 'lb', null), 10, 'plate-loaded: a pair of 5s');
    assert.equal(E.freeJump('Hack Squat', 'kg', null), 5, 'plate-loaded: a pair of 2.5s');
    assert.equal(E.freeJump('Lat Pulldown', 'lb', null), 5, 'cable');
    assert.equal(E.freeJump('Leg Extension', 'kg', null), 2.5, 'machine');
    assert.equal(E.freeJump('Barbell Back Squat', 'lb', null), 5, 'barbell with no setup answers');
    const program = { unit: 'lb', steps: { barbell: { value: 2.5, unit: 'lb' }, dumbbell: { value: 10, unit: 'lb' }, smith: { value: 5, unit: 'lb' } } };
    assert.equal(E.freeJump('Barbell Back Squat', 'lb', program), 2.5, 'your setup answer');
    assert.equal(E.freeJump('Dumbbell Curl', 'lb', program), 10);
    assert.equal(E.freeJump('Dumbbell Curl', 'kg', program), 2.5, 'the 10 lb answer isn\'t used in kg');
    assert.equal(E.freeJump('Leg Press', 'lb', { steps: { plate: { value: 90, unit: 'lb' } } }), 10, 'only barbell, dumbbell and Smith take an answer');
    assert.equal(E.freeJump('Pull-Ups', 'lb', program), 5, 'bodyweight: added weight moves by 5 lb');
    assert.equal(E.freeJump('Some New Machine', 'kg', program), 2.5, 'unknown: as before');
    assert.equal(E.freeJump('Barbell Back Squat', 'lb', { steps: { barbell: { value: 0, unit: 'lb' } } }), 5, 'a jump of 0 is never used');
  });

  await test('a program exercise keeps its own jump, and in the other unit moves as it always did', () => {
    const program = { unit: 'lb', steps: { barbell: { value: 2.5, unit: 'lb' } } };
    const lb10 = { value: 10, unit: 'lb' };
    assert.equal(E.loggerJump({ step: lb10, known: true, name: 'Leg Press', unit: 'lb', program }), 10, 'its own jump');
    assert.equal(E.loggerJump({ step: { value: 45, unit: 'lb' }, known: true, name: 'Leg Press', unit: 'lb', program }), 45, 'its own jump, even an unusual one');
    assert.equal(E.loggerJump({ step: lb10, known: true, name: 'Leg Press', unit: 'kg', program }), 2.5, 'plate-loaded program exercise in kg: 2.5 kg, as before');
    assert.equal(E.loggerJump({ step: null, known: true, name: 'Pull-Ups', unit: 'lb', program }), 5, 'bodyweight in a program: 5 lb, as before');
    assert.equal(E.loggerJump({ step: undefined, known: false, name: 'Leg Press', unit: 'kg', program }), 5, 'the same machine in a free workout: 5 kg');
    assert.equal(E.loggerJump({ step: undefined, known: false, name: 'Barbell Back Squat', unit: 'lb', program }), 2.5, 'a free barbell: your setup answer');
  });

  // ---------- search ----------
  // The real library: each card's name, file name, equipment and tag labels, as library.js and the picker read them.
  const library = read('library.html').split('<li class="exercise-result">').slice(1).map(card => {
    const [, href, name] = card.match(/class="exercise-result-link" href="([^"]+)">([^<&]+)/);
    const tags = [...card.matchAll(/data-tag="[^"]+"[^>]*>([^<]+)</g)].map(match => match[1].trim());
    const exercise = { name: name.trim(), id: href.replace(/\.html$/, ''), equipment: E.labels[E.of(name.trim())], tags };
    return { ...exercise, labels: S.labels(exercise) };
  });
  const find = query => library.filter(exercise => S.matches(query, exercise.labels)).map(exercise => exercise.name);
  await test('the search runs on the real library of 211 exercises', () => {
    assert.equal(library.length, 211);
    assert.equal(find('').length, 211, 'an empty search shows everything');
    for (const exercise of library) assert.ok(find(exercise.name).includes(exercise.name), `${exercise.name} finds itself`);
  });

  await test('gym nicknames and short forms find the exercise they mean', () => {
    const cases = {
      skull: ['Skullcrushers', 'Dumbbell Lying Triceps Extension'], skullcrusher: ['Skullcrushers'], 'skull crushers': ['Skullcrushers'],
      ohp: ['Overhead Press', 'Seated Barbell Overhead Press'], 'military press': ['Overhead Press'],
      bb: ['Barbell Curls', 'Barbell Back Squat', 'Bent-Over Barbell Row'], 'bb row': ['Bent-Over Barbell Row', 'Underhand Barbell Row'],
      db: ['Incline Dumbbell Press', 'Dumbbell Curl'], 'db press': ['Incline Dumbbell Press', 'Dumbbell Bench Press', 'Seated Dumbbell Shoulder Press'],
      dumbell: ['Dumbbell Curl'], pullup: ['Pull-Ups'], 'pull up': ['Pull-Ups'], 'pull-ups': ['Pull-Ups'], pullups: ['Pull-Ups'],
      chin: ['Chin-Up'], chinup: ['Chin-Up'], 'chin ups': ['Chin-Up'], bss: ['Dumbbell Bulgarian Split Squat', 'Barbell Bulgarian Split Squat'],
      'lat pull': ['Lat Pulldown', 'Neutral-Grip Lat Pulldown', 'Reverse-Grip Lat Pulldown'], 'pec deck': ['Pec Deck Fly', 'Reverse Pec Deck'],
      'pec dec': ['Pec Deck Fly'], rdl: ['Romanian Deadlift', 'Dumbbell Romanian Deadlift', 'Single-Leg Dumbbell Romanian Deadlift'],
      rdls: ['Romanian Deadlift'], sldl: ['Stiff-Legged Deadlift'], bp: ['Flat Bench Press', 'Close-Grip Bench Press'], cgbp: ['Close-Grip Bench Press'],
      dl: ['Conventional Barbell Deadlift', 'Sumo Deadlift'], lp: ['Leg Press'], ghr: ['Glute-Ham Raise'], 'hex bar': ['Trap Bar Deadlift'],
      'french press': ['Overhead Cable Triceps Extension', 'Dumbbell Overhead Triceps Extension'], flies: ['Dumbbell Flyes', 'Incline Dumbbell Fly', 'Pec Deck Fly'],
      'cable crossover': ['Standing Cable Fly', 'Low-to-High Cable Fly'], dips: ['Parallel-Bar Dip', 'Machine Seated Dip'], pushups: ['Push-Up'],
      'push ups': ['Push-Up'], 'lat raise': ['Lateral Raise', 'Machine Lateral Raise'], 'single arm row': ['Single-Arm Cable Row', 'One-Arm Dumbbell Row'],
      'one arm row': ['One-Arm Dumbbell Row', 'Single-Arm Cable Row'], '1 arm db row': ['One-Arm Dumbbell Row'], pressdown: ['Triceps Pushdown'],
      'farmers walk': ['Dumbbell Farmer Carry'], 'ab wheel': ['Barbell Rollout'], 'hanging leg raise': ['Hanging Knee Raise'],
      pecs: ['Machine Chest Press', 'Pec Deck Fly'], traps: ['Barbell Shrug', 'Dumbbell Shrug'], bis: ['Barbell Curls'], tris: ['Triceps Pushdown'],
      hammies: ['Lying Leg Curl'], core: ['Cable Crunch', 'Front Plank'], 'inner thigh': ['Hip Adduction Machine'], 'outer thigh': ['Hip Abduction Machine'],
      'rev fly': ['Dumbbell Reverse Fly'], yates: ['Underhand Barbell Row'], hypers: ['Reverse Hyperextension', 'Machine Back Extension'],
      'ez curl': ['Barbell Curls'], tbar: ['T-Bar Row'], 'leg ext': ['Leg Extension'], 'ham curl': ['Lying Leg Curl', 'Seated Leg Curl'],
      woodchopper: ['Horizontal Cable Wood Chop'], 'Préacher': ['Machine Preacher Curl'],
    };
    for (const [query, names] of Object.entries(cases)) {
      const found = find(query);
      for (const name of names) assert.ok(found.includes(name), `"${query}" finds ${name} (found: ${found.slice(0, 8).join(', ')})`);
    }
  });

  await test('a nickname stays narrow: it doesn\'t flood the list with unrelated exercises', () => {
    const none = { ohp: ['Leg Press', 'Lateral Raise', 'Barbell Hip Thrust'], bss: ['Leg Press', 'Barbell Back Squat'], skull: ['Barbell Curls', 'Triceps Pushdown'],
      rdl: ['Barbell Back Squat', 'Leg Press'], 'lat pull': ['Lateral Raise', 'Pull-Ups'], chin: ['Machine Chest Press', 'Leg Extension', 'Pull-Ups'], 'lat raise': ['Seated Calf Raise', 'Leg Press Calf Raise'],
      'pull ups': ['Face Pulls', 'Lat Pulldown'], 'chin up': ['Machine Chest Press'], abs: ['Cable Curl'], 'leg raise': ['Leg Press Calf Raise'], 'pec deck': ['Machine Chest Press'],
      bb: ['Dumbbell Curl', 'Leg Press'], db: ['Barbell Curls'], 'hex bar': ['Barbell Back Squat'] };
    for (const [query, names] of Object.entries(none)) {
      const found = find(query);
      for (const name of names) assert.ok(!found.includes(name), `"${query}" doesn't find ${name}`);
    }
    for (const [query, most] of Object.entries({ ohp: 6, bss: 3, skull: 3, rdl: 6, sldl: 2, ghr: 2, cgbp: 2, 'lat pull': 6, 'pec deck': 3 })) {
      assert.ok(find(query).length <= most, `"${query}" finds ${find(query).length}: ${find(query).join(', ')}`);
    }
  });

  await test('muscle plurals stay plural: "lats" finds the Lats-tagged exercises only', () => {
    const tagged = muscle => library.filter(exercise => exercise.tags.includes(muscle)).map(exercise => exercise.name);
    assert.deepEqual(find('lats'), tagged('Lats'));
    assert.ok(!find('lats').includes('Leg Press') && !find('lats').includes('Flat Bench Press') && !find('lats').includes('Lateral Raise'));
    for (const muscle of ['Glutes', 'Quads', 'Calves', 'Abs', 'Biceps', 'Triceps', 'Forearms', 'Obliques', 'Adductors', 'Abductors', 'Hamstrings']) {
      assert.deepEqual(find(muscle.toLowerCase()), tagged(muscle), muscle);
    }
    assert.ok(!find('delts').includes('Leg Press'));
    assert.ok(!find('arms').some(name => /Single-Arm|One-Arm|Straight-Arm/.test(name)), '"arms" isn\'t read as "arm"');
  });

  await test('a typed hyphen keeps a word whole, plurals of nicknames agree, and "ez" means curls and triceps extensions', () => {
    assert.deepEqual(find('t-bar'), find('tbar'));
    assert.equal(find('t-bar').length, 2);
    assert.deepEqual(find('glute-ham'), ['Glute-Ham Raise']);
    assert.deepEqual(find('leg raises'), find('leg raise'));
    assert.deepEqual(find('lat raises'), find('lat raise'));
    const ez = find('ez');
    assert.ok(ez.includes('Barbell Curls') && ez.includes('Skullcrushers') && ez.includes('Standing Barbell Triceps Extension'), ez.join(', '));
    assert.ok(!ez.includes('Barbell Back Squat') && !ez.includes('Flat Bench Press'), 'not every barbell exercise');
    assert.ok(find('ez bar curl').includes('Barbell Curls'));
  });

  await test('every typed word must be found, run-together words can\'t be pieced from tags, and the equipment counts', () => {
    assert.deepEqual(find('leg press zzzz'), [], 'one word not found: nothing');
    assert.ok(find('barbell curl').every(name => /curl/i.test(name)) && find('barbell curl').every(name => library.find(e => e.name === name).equipment === 'Barbell'));
    // "gluteham" is in no tag alone; Glutes and Hamstrings tags together must not give it.
    assert.equal(S.matches('ghr', S.labels({ name: 'Romanian Deadlift', tags: ['Glutes', 'Hamstrings'] })), false);
    assert.equal(S.matches('ohp', S.labels({ name: 'Machine Shoulder Press', tags: ['Overhead', 'Front Delts'] })), false);
    assert.ok(find('db').includes('Lateral Raise'), 'Lateral Raise is a dumbbell exercise by its equipment label');
    assert.ok(find('plate-loaded').includes('Leg Press'));
  });

  await test('a nickname that is a real word only adds: whatever the words find as typed is still found', () => {
    for (const query of ['one', 'core', 'single', 'skull', 'skulls', 'traps', 'rev', 'hams', 'hyper', 'pecs', 'press', 'lat', 'military']) {
      const plain = library.filter(exercise => query.split(' ').every(word => exercise.labels.some(label => label.includes(word)))).map(exercise => exercise.name);
      const found = find(query);
      for (const name of plain) assert.ok(found.includes(name), `"${query}" still finds ${name}`);
    }
    assert.deepEqual(find('zzzz'), []);
    // "DB" in a name reads as dumbbell even with no equipment label, as in an old copy of the catalog.
    assert.equal(S.matches('dumbbell incline press', S.labels({ name: 'Incline DB Press' })), true);
    assert.equal(S.matches('db incline', S.labels({ name: 'Incline DB Press' })), true);
    assert.equal(S.matches('ohp', null), false, 'no labels, no match, no crash');
  });

  await test('the library and the logger\'s picker both use the shared search', () => {
    assert.match(read('library.js'), /exerciseSearch/);
    assert.match(read('workout.js'), /S\.matches\(/);
    for (const page of ['library.html', 'workout.html']) assert.ok(read(page).indexOf('src="exercise-search.js"') > 0, `${page} loads exercise-search.js`);
    assert.ok(read('library.html').indexOf('src="exercise-search.js"') < read('library.html').indexOf('src="library.js"'), 'before library.js');
    const worker = read('service-worker.js');
    for (const file of ['exercise-search.js', 'logger-extras.js']) assert.ok(worker.includes(`'${file}'`), `${file} is saved for offline use`);
  });

  console.log(`PASS: ${passed.length} logger extras tests (rest timer, exercise notes, free-workout jumps, search)`);
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
