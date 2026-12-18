// Tests for program.js. Run: node tools/test-program.cjs
// The cases follow the "Programs" notes in the vault: Split Templates, Onboarding and Template Builder.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { settings, frequencies, splits, anyDay, defaults, defaultWeekdays, newProgram, check, plans, calendar, agenda, upcoming, skip, skipMissed, afterDelete, moveDay, settleMove,
  canVaryWorkouts, workoutGroups, setWorkoutVariations, restoreWorkoutVariations,
  pause, resume, duplicate, uniqueName, outline,
  addExercise, removeExercise, moveExercise, setSets, setExercise, replaceExercise, copyDay } = require(path.join(__dirname, '..', 'program.js'));
const { nextTargets } = require(path.join(__dirname, '..', 'progression.js'));

const SQUAT = 'barbell-back-squat';
const lb5 = { value: 5, unit: 'lb' };
// What setup hands over: the starting answers and a start date. 2026-11-30 is a Monday.
const START = '2026-11-30';
const base = () => ({ ...defaults(), startDate: START, varyWorkouts: true });
const passed = [];
const test = (name, run) => { run(); passed.push(name); };
const codes = program => check(program).map(problem => problem.code);
// A finished workout that fills one slot: a program day on the date it was planned for.
// done on: the date it was really started, which can be later. A workout on your own schedule has no slot date.
const done = (dayId, slotDate, on = slotDate) => ({ id: `${dayId} ${slotDate} ${on}`, date: on, programDayId: dayId, programDate: slotDate, exercises: [] });
const slot = (dayId, name, date, missed = false) => ({ dayId, name, date, missed });
const brief = (dayId, name, date) => ({ dayId, name, date });
const order = (program, index) => program.days[index].exercises.map(entry => entry.exerciseId);
const splitById = id => splits.find(split => split.id === id);

test('the splits, grouped by how often a muscle is trained', () => {
  const shape = frequency => splits.filter(split => split.frequency === frequency).map(split => [split.id, split.schedule, split.days.length]);
  assert.deepEqual(frequencies, [1, 2, 3]);
  assert.deepEqual(shape(1), [['full-body-1', 'weekly', 1], ['ppl-3', 'weekly', 3], ['body-part-5', 'weekly', 5], ['upper-lower-2', 'weekly', 2]]);
  assert.deepEqual(shape(2), [['full-body-2', 'weekly', 2], ['upper-lower', 'weekly', 4], ['ppl-twice', 'weekly', 6], ['arnold-6', 'weekly', 6],
    ['ppl-upper-lower', 'weekly', 5], ['ppl-rolling', 'rotation', 3], ['upper-lower-full-3', 'weekly', 3]]);
  assert.deepEqual(shape(3), [['full-body-3', 'weekly', 3], ['upper-lower-6', 'weekly', 6], ['anterior-posterior-6', 'weekly', 6], ['full-body-every-other-day', 'rotation', 2]]);
  assert.equal(splits.length, 15, 'every offered split is under a frequency');
  assert.ok(splits.every(split => split.name && split.perWeek), 'each has a name and a line to show under it');

  const names = id => splitById(id).days.map(day => day.name);
  assert.deepEqual(names('body-part-5'), ['Chest', 'Back', 'Shoulders', 'Arms', 'Legs']);
  assert.deepEqual(names('arnold-6'), ['Chest + Back', 'Shoulders + Arms', 'Legs', 'Chest + Back', 'Shoulders + Arms', 'Legs']);
  assert.deepEqual(names('anterior-posterior-6'), ['Anterior', 'Posterior', 'Anterior', 'Posterior', 'Anterior', 'Posterior']);
  assert.deepEqual(names('upper-lower-6'), ['Upper', 'Lower', 'Upper', 'Lower', 'Upper', 'Lower']);
  assert.deepEqual(splitById('upper-lower-6').days.map(day => day.id), ['ul6-upper-a', 'ul6-lower-a', 'ul6-upper-b', 'ul6-lower-b', 'ul6-upper-c', 'ul6-lower-c']);
  // The ids the first five splits had are kept, because saved workouts carry them.
  const ids = id => splitById(id).days.map(day => day.id);
  assert.deepEqual(ids('full-body-every-other-day'), ['every-other-day-a', 'every-other-day-b']);
  assert.deepEqual(ids('full-body-3'), ['full-body-a', 'full-body-b', 'full-body-c']);
  assert.deepEqual(ids('upper-lower'), ['upper-a', 'lower-a', 'upper-b', 'lower-b']);
  assert.deepEqual(ids('ppl-upper-lower'), ['push', 'pull', 'legs', 'upper', 'lower']);
  assert.deepEqual(ids('ppl-twice'), ['push-a', 'pull-a', 'legs-a', 'push-b', 'pull-b', 'legs-b']);
  // A day's id is saved with each workout, so no two splits share one.
  const legacy = ['body-part-4', 'phul-4', 'push-pull-4'].map(splitId => newProgram({ ...base(), splitId, weekdays: defaultWeekdays(4) }));
  assert.ok(legacy.every(program => codes(program).every(code => code === 'day-empty')), 'retired presets still load');
  const all = [...splits, ...legacy].flatMap(split => split.days.map(day => day.id));
  assert.equal(new Set(all).size, all.length);
  assert.equal(new Set(splits.map(split => split.id)).size, splits.length);
  // A rotation is its days and its rest days, in order.
  assert.deepEqual(splitById('ppl-rolling').cycle, [0, 1, 2, null], '3 on, 1 off');
  assert.deepEqual(splitById('full-body-every-other-day').cycle, [0, null, 1, null]);

  // What each kind of day covers, as "Programs - Split Templates" lists it. Full Body is every tag the library uses.
  const library = [...new Set([...fs.readFileSync(path.join(__dirname, '..', 'library.html'), 'utf8')
    .matchAll(/data-tag="muscle-group:([a-z-]+)"/g)].map(match => match[1]))];
  const legs = ['quads', 'hamstrings', 'glutes', 'calves', 'adductors', 'abductors', 'lower-back', 'tibialis-anterior', 'hip-flexors'];
  const upper = ['chest', 'upper-chest', 'front-delts', 'side-delts', 'rear-delts', 'lats', 'upper-back', 'biceps', 'triceps', 'forearms'];
  assert.deepEqual([...library].sort(), [...legs, ...upper, 'abs', 'obliques'].sort());
  const pushDay = ['chest', 'upper-chest', 'front-delts', 'side-delts', 'triceps'];
  const pullDay = ['lats', 'upper-back', 'rear-delts', 'biceps', 'forearms'];
  const covers = {
    'Full Body': library, Upper: upper, Lower: legs, Push: pushDay, Pull: pullDay, Legs: legs,
    'Upper Power': upper, 'Upper Hypertrophy': upper, 'Lower Power': legs, 'Lower Hypertrophy': legs,
    Chest: ['chest', 'upper-chest'], Back: ['lats', 'upper-back', 'rear-delts'], Shoulders: ['front-delts', 'side-delts', 'rear-delts'],
    Arms: ['biceps', 'triceps', 'forearms'],
    'Chest + Back': ['chest', 'upper-chest', 'lats', 'upper-back'],
    'Shoulders + Arms': ['front-delts', 'side-delts', 'rear-delts', 'biceps', 'triceps', 'forearms'],
    'Chest + Triceps': ['chest', 'upper-chest', 'triceps'], 'Back + Biceps': ['lats', 'upper-back', 'rear-delts', 'biceps', 'forearms'],
    Anterior: ['chest', 'upper-chest', 'front-delts', 'side-delts', 'biceps', 'quads', 'adductors', 'tibialis-anterior', 'hip-flexors'],
    Posterior: ['lats', 'upper-back', 'rear-delts', 'triceps', 'forearms', 'hamstrings', 'glutes', 'calves', 'abductors', 'lower-back'],
    // Push / pull over the whole body: the legs are shared out between the two.
    'Whole Push': [...pushDay, 'quads', 'calves', 'adductors'], 'Whole Pull': [...pullDay, 'hamstrings', 'glutes', 'abductors', 'lower-back', 'tibialis-anterior', 'hip-flexors'],
  };
  for (const split of splits) {
    for (const day of split.days) {
      assert.doesNotMatch(day.name, / [ABC]$/);
      assert.deepEqual([...day.muscles].sort(), [...covers[day.name]].sort(), `${split.id} ${day.id}`);
      assert.ok(day.muscles.every(muscle => library.includes(muscle)), `${split.id} ${day.id}: a muscle the library doesn't have`);
      assert.equal(new Set(day.muscles).size, day.muscles.length, `${split.id} ${day.id}: a muscle listed twice`);
    }
    // Between its days a split reaches every muscle. On fixed weekdays, the least-trained one comes up as often as the group says.
    const times = library.filter(muscle => !anyDay.includes(muscle)).map(muscle => split.days.filter(day => day.muscles.includes(muscle)).length);
    assert.ok(Math.min(...times) >= 1, `${split.id} leaves a muscle out`);
    if (split.schedule === 'weekly') assert.equal(Math.min(...times), split.frequency, `${split.id} is under the wrong frequency`);
  }
  assert.deepEqual(anyDay, ['abs', 'obliques']);

  assert.deepEqual([1, 2, 3, 4, 5, 6, 7].map(defaultWeekdays), [[1], [1, 4], [1, 3, 5], [1, 2, 4, 5], [1, 2, 3, 5, 6], [1, 2, 3, 4, 5, 6], [1, 2, 3, 4, 5, 6, 0]]);
  assert.deepEqual(defaultWeekdays(8), []);
  const mine = defaultWeekdays(3);
  mine.push(0);
  assert.deepEqual(defaultWeekdays(3), [1, 3, 5], 'a copy each time');
});

test('repeated slots share a workout by default across the picker', () => {
  for (const split of splits) {
    const program = newProgram({ ...defaults(), splitId: split.id, startDate: START, weekdays: defaultWeekdays(split.days.length) });
    assert.equal(program.varyWorkouts, false);
    const groups = workoutGroups(program);
    assert.equal(groups.length, new Set(split.days.map(day => day.name)).size, split.id);
    assert.deepEqual(groups.flat().map(slot => slot.id).sort(), split.days.map(day => day.id).sort());
    assert.equal(canVaryWorkouts(split.id), groups.some(group => group.length > 1));
    assert.ok(groups.every(([first, ...rest]) => rest.every(slot => slot.name === first.name)));
    const first = groups[0];
    const edited = addExercise(program, first.at(-1).id, SQUAT, { step: lb5 });
    assert.ok(first.every(slot => plans(edited, slot.id)[0]?.exerciseId === SQUAT), split.id);
    assert.ok(groups.slice(1).flat().every(slot => plans(edited, slot.id).length === 0), split.id);
  }
});

test('repeats share order and sets while date slots keep separate IDs', () => {
  let program = newProgram({ ...defaults(), startDate: START, splitId: 'ppl-twice', weekdays: defaultWeekdays(6) });
  program = addExercise(program, 'push-a', 'flat-bench-press', { step: lb5 });
  program = addExercise(program, 'push-b', 'overhead-press', { step: lb5 });
  program = setSets(program, 'push-a', 'flat-bench-press', 5);
  program = moveExercise(program, 'push-b', 'overhead-press', 0);
  assert.deepEqual(program.days[0].exercises, [{ exerciseId: 'overhead-press', sets: 3 }, { exerciseId: 'flat-bench-press', sets: 5 }]);
  assert.deepEqual(plans(program, 'push-a'), plans(program, 'push-b'));
  assert.deepEqual(workoutGroups(program).map(group => group.map(slot => slot.weekday)), [[1, 4], [2, 5], [3, 6]]);
  const mondayDone = done('push-a', START);
  const slots = calendar({ program, workouts: [mondayDone], from: START, to: '2026-12-03', today: START });
  assert.deepEqual([slots[0].dayId, slots[0].name, slots[0].status, slots[3].dayId, slots[3].name, slots[3].status],
    ['push-a', 'Push', 'done', 'push-b', 'Push', 'planned']);
  const copied = copyDay(program, 'push-a', 'pull-b');
  assert.deepEqual(plans(copied, 'pull-a'), plans(program, 'push-a'));
  assert.deepEqual(plans(copied, 'pull-b'), plans(program, 'push-a'));
  const swapped = replaceExercise(copied, 'flat-bench-press', 'incline-db-press', { step: lb5 });
  const removed = removeExercise(swapped, 'push-b', 'overhead-press');
  assert.deepEqual(order(removed, 0), ['incline-db-press']);
  assert.deepEqual(plans(removed, 'push-a'), plans(removed, 'push-b'));
  const damaged = { ...removed, days: removed.days.map(slot => slot.id === 'push-b' ? { ...slot, exercises: [] } : slot) };
  assert.ok(codes(damaged).includes('workout-repeat'));
});

test('variations are opt-in and older distinct routines are retained', () => {
  const fresh = newProgram({ ...defaults(), startDate: START });
  const first = addExercise(fresh, 'full-body-a', SQUAT, { step: lb5 });
  const independent = setWorkoutVariations(first, true);
  assert.deepEqual(independent.days.map(day => day.name), ['Full Body A', 'Full Body B', 'Full Body C']);
  assert.deepEqual(workoutGroups(independent).map(group => group.length), [1, 1, 1]);
  const changed = setSets(independent, 'full-body-b', SQUAT, 5);
  assert.deepEqual(changed.days.map(day => day.exercises[0].sets), [3, 5, 3]);
  assert.deepEqual(setWorkoutVariations(changed, false), first, 'choosing repeats uses the first workout');
  const asOld = ({ varyWorkouts, ...program }) => ({
    ...program, days: program.days.map((day, index) => ({ ...day, name: `Full Body ${index + 1}` })),
  });
  assert.deepEqual(restoreWorkoutVariations(asOld(first)), first);
  assert.deepEqual(restoreWorkoutVariations(asOld(changed)), changed);
  assert.equal(restoreWorkoutVariations(changed), changed);
});

test('what onboarding starts on', () => {
  assert.deepEqual(defaults(), {
    unit: 'lb', splitId: 'full-body-3', weekdays: [1, 3, 5], startDate: null, repRange: [8, 12], usualEffort: 1,
    steps: { barbell: lb5, dumbbell: lb5, smith: lb5 },
  });
  assert.deepEqual(defaults('kg').steps.barbell, { value: 2.5, unit: 'kg' });
  assert.equal(defaults('kg').unit, 'kg');
});

test('a new program lays out the split\'s days', () => {
  const upperLower = newProgram({ ...base(), splitId: 'upper-lower', weekdays: [5, 1, 4, 2] });
  assert.deepEqual(upperLower.days.map(day => [day.id, day.weekday]), [['upper-a', 1], ['lower-a', 2], ['upper-b', 4], ['lower-b', 5]]);
  assert.deepEqual(newProgram({ ...base(), weekdays: [0, 3, 5] }).days.map(day => day.weekday), [3, 5, 0], 'the week starts on Monday, so Sunday comes last');
  assert.deepEqual(codes(upperLower), ['day-empty', 'day-empty', 'day-empty', 'day-empty'], 'all that is missing is the exercises');
  const answers = defaults();
  const program = newProgram(answers);
  assert.equal(program.version, 2);
  assert.deepEqual([program.id, program.splitId, program.name, program.frequency, program.schedule, program.cycle, program.skipped],
    [null, 'full-body-3', 'Full body, 3 days', 3, 'weekly', null, []], 'the program says what it is and how it is scheduled');
  assert.equal(newProgram({ ...answers, id: 'p1' }).id, 'p1');
  // Each day carries its own muscle tags, so the program needs nothing else to be read.
  assert.deepEqual(upperLower.days.map(day => day.muscles), splitById('upper-lower').days.map(day => day.muscles));
  assert.notEqual(upperLower.days[0].muscles, splitById('upper-lower').days[0].muscles, 'a copy, not the split\'s own list');
  assert.deepEqual(Object.keys(upperLower.days[0]), ['id', 'name', 'muscles', 'weekday', 'exercises']);
  assert.deepEqual(program.repRange, [8, 12], 'the range an added exercise starts with');
  assert.notEqual(program.steps.barbell, answers.steps.barbell, 'a copy, not the answers themselves');
  const alternating = newProgram({ ...base(), splitId: 'full-body-every-other-day', startDate: '2026-11-30' });
  assert.equal(alternating.startDate, '2026-11-30');
  assert.deepEqual(alternating.days.map(day => day.weekday), [null, null]);
  assert.deepEqual([alternating.schedule, alternating.cycle], ['rotation', ['every-other-day-a', null, 'every-other-day-b', null]]);
  assert.equal(newProgram({ ...base(), weekdays: [1, 3, 5], schedule: 'rotation' }).schedule, 'weekly', 'only your own schedule can be asked for');
  assert.equal(newProgram(base()).startDate, START, 'every program counts from a start date');
  assert.deepEqual(codes(program).filter(code => code !== 'day-empty'), ['start-date'], 'and one with none is not ready');
  assert.throws(() => newProgram({ ...base(), splitId: 'nope' }), TypeError);
  assert.throws(() => newProgram(null), TypeError);
  assert.throws(() => newProgram({ ...base(), weekdays: [1, 2, 3, 5] }), TypeError, 'a fourth weekday could not be kept');
  assert.deepEqual(codes(newProgram({ ...base(), weekdays: [1, 3] })), ['weekdays', 'day-empty', 'day-empty', 'day-empty'], 'too few is for check to say');
  const oddWeekdays = newProgram({ ...base(), weekdays: [5, { toString: null }, 1] });
  assert.deepEqual(oddWeekdays.days.map(day => typeof day.weekday), ['number', 'number', 'object'], 'something that is not a weekday goes last');
  assert.ok(codes(oddWeekdays).includes('weekdays'), 'and check reports it');
  // Answers with pieces missing still make a program. check() then says what is missing.
  assert.deepEqual(codes(newProgram({ splitId: 'full-body-3' })).slice(0, 8), ['unit', 'rep-range', 'usual-effort', 'step', 'step', 'step', 'weekdays', 'start-date']);
});

test('the template: add, remove and copy', () => {
  const empty = newProgram(base());
  let program = addExercise(empty, 'full-body-a', SQUAT, { step: lb5 });
  program = addExercise(program, 'full-body-a', 'pull-up', { step: null });
  assert.deepEqual(program.days[0].exercises, [{ exerciseId: SQUAT, sets: 3 }, { exerciseId: 'pull-up', sets: 3 }]);
  assert.deepEqual(program.exercises[SQUAT], { repRange: [8, 12], step: lb5 });
  assert.notEqual(program.exercises[SQUAT].step, lb5, 'a copy of the step it was given');
  assert.equal(program.exercises['pull-up'].step, null, 'bodyweight');
  assert.equal(empty.days[0].exercises.length, 0, 'the program it was given is not changed');
  assert.equal(addExercise(program, 'full-body-a', SQUAT, { step: lb5 }), program, 'an exercise is on a day once');
  assert.equal(addExercise(program, 'nope', SQUAT, { step: lb5 }), program, 'an unknown day changes nothing');

  // On a second day the set count is the day's own. The range and the step stay the exercise's.
  program = addExercise(program, 'full-body-b', SQUAT, { step: { value: 10, unit: 'lb' }, repRange: [4, 6], sets: 4 });
  assert.deepEqual(program.days[1].exercises, [{ exerciseId: SQUAT, sets: 4 }]);
  assert.deepEqual(program.exercises[SQUAT], { repRange: [8, 12], step: lb5 });
  assert.deepEqual(order(addExercise(program, 'full-body-c', SQUAT, { repRange: 7 }), 2), [SQUAT], 'a range that is ignored anyway is not tripped over');

  const occupied = addExercise(program, 'full-body-c', 'pull-up', { step: null });
  program = copyDay(occupied, 'full-body-b', 'full-body-c');
  assert.deepEqual(program.days[2].exercises, [{ exerciseId: SQUAT, sets: 4 }], 'set counts are copied, and what the day held is replaced');
  assert.notEqual(program.days[2].exercises[0], program.days[1].exercises[0]);
  assert.equal(copyDay(program, 'nope', 'full-body-c'), program);
  assert.equal(copyDay(program, 'full-body-b', 'nope'), program);
  assert.equal(copyDay(program, 'full-body-b', 'full-body-b'), program, 'a day copied onto itself');
  assert.deepEqual(check(program), [], 'every day filled: ready to lock in');

  const removed = removeExercise(program, 'full-body-a', 'pull-up');
  assert.deepEqual(removed.days[0].exercises, [{ exerciseId: SQUAT, sets: 3 }]);
  assert.ok(removed.exercises['pull-up'], 'its range and step are kept, in case it comes back');
  assert.equal(program.days[0].exercises.length, 2);
  assert.equal(removeExercise(program, 'full-body-a', 'leg-press'), program, 'an exercise that is not there');

  // A step that was never given is filled in by a later add that brings one. The range it has is kept.
  const asked = addExercise(addExercise(empty, 'full-body-a', 'leg-press'), 'full-body-b', 'leg-press', { step: lb5, repRange: [4, 6] });
  assert.deepEqual(asked.exercises['leg-press'], { repRange: [8, 12], step: lb5 });
  const rangeless = { ...empty, exercises: { 'leg-press': { step: lb5 } } };
  assert.deepEqual(addExercise(rangeless, 'full-body-a', 'leg-press', { repRange: [4, 6] }).exercises['leg-press'], { step: lb5, repRange: [4, 6] }, 'and so is a range it has none of');

  // A step is null or a real step. Anything else is kept as given, so check() can say it is wrong.
  const falseStep = addExercise(empty, 'full-body-a', 'leg-press', { step: false });
  assert.equal(falseStep.exercises['leg-press'].step, false);
  assert.ok(codes(falseStep).includes('exercise-step'), 'false is not passed off as bodyweight');
  // An exercise's settings are its own record, whatever its id happens to be called.
  const oddName = addExercise(empty, 'full-body-a', 'constructor', { step: null });
  assert.ok(Object.hasOwn(oddName.exercises, 'constructor'));
  assert.deepEqual(codes(oddName), ['day-empty', 'day-empty']);
  assert.ok(codes({ ...empty, days: empty.days.map((day, i) => i ? day : { ...day, exercises: [{ exerciseId: 'constructor', sets: 3 }] }) })
    .includes('exercise-range'), 'and a missing record is not found on the object itself');
  assert.equal(setExercise(empty, 'constructor', { repRange: [5, 8] }), empty, 'so there is nothing of that name to change');
});

test('the template: order, sets and an exercise\'s own settings', () => {
  let program = newProgram(base());
  for (const id of [SQUAT, 'pull-up', 'leg-press']) program = addExercise(program, 'full-body-a', id, { step: lb5 });
  program = addExercise(program, 'full-body-b', SQUAT);

  assert.deepEqual(order(moveExercise(program, 'full-body-a', 'leg-press', 0), 0), ['leg-press', SQUAT, 'pull-up']);
  assert.deepEqual(order(moveExercise(program, 'full-body-a', SQUAT, 1), 0), ['pull-up', SQUAT, 'leg-press']);
  assert.deepEqual(order(moveExercise(program, 'full-body-a', SQUAT, 99), 0), ['pull-up', 'leg-press', SQUAT], 'past the end means last');
  assert.deepEqual(order(moveExercise(program, 'full-body-a', 'leg-press', -3), 0), ['leg-press', SQUAT, 'pull-up']);
  assert.equal(moveExercise(program, 'full-body-a', 'leg-press', 99), program, 'already last');
  assert.equal(moveExercise(program, 'full-body-a', SQUAT, 0), program, 'already there');
  assert.equal(moveExercise(program, 'full-body-a', SQUAT, 1.5), program);
  assert.equal(moveExercise(program, 'full-body-a', 'bench-press', 0), program);
  assert.deepEqual(order(program, 0), [SQUAT, 'pull-up', 'leg-press'], 'the program it was given is not changed');

  const five = setSets(program, 'full-body-a', SQUAT, 5);
  assert.deepEqual(five.days[0].exercises.map(entry => entry.sets), [5, 3, 3], 'only that exercise');
  assert.equal(five.days[1].exercises[0].sets, 3, 'and only on that day');
  assert.equal(program.days[0].exercises[0].sets, 3);
  assert.equal(setSets(program, 'full-body-a', 'bench-press', 5), program);
  assert.deepEqual(codes(setSets(program, 'full-body-a', SQUAT, 0)), ['sets', 'day-empty'], 'check judges the number');

  // A rep range and a weight step belong to the exercise, so a change shows on every day it is on.
  const ranged = setExercise(program, SQUAT, { repRange: [5, 8] });
  assert.deepEqual(ranged.exercises[SQUAT], { repRange: [5, 8], step: lb5 }, 'the step is kept');
  assert.deepEqual(plans(ranged, 'full-body-a')[0].plan.repRange, [5, 8]);
  assert.deepEqual(plans(ranged, 'full-body-b')[0].plan.repRange, [5, 8]);
  assert.deepEqual(program.exercises[SQUAT].repRange, [8, 12], 'the program it was given is not changed');
  const stepped = setExercise(program, SQUAT, { step: { value: 10, unit: 'lb' } });
  assert.deepEqual(stepped.exercises[SQUAT], { repRange: [8, 12], step: { value: 10, unit: 'lb' } }, 'the range is kept');
  assert.equal(setExercise(program, SQUAT, { step: null }).exercises[SQUAT].step, null, 'now a bodyweight exercise');
  assert.deepEqual(setExercise(program, SQUAT, { repRange: [6, 10], step: null }).exercises[SQUAT], { repRange: [6, 10], step: null });
  assert.equal(setExercise(program, 'bench-press', { repRange: [5, 8] }), program, 'an exercise the program doesn\'t have');
  assert.ok(codes(setExercise(program, SQUAT, { repRange: [12, 8] })).includes('exercise-range'), 'check judges the range');
  const range = [5, 8];
  const tenPounds = { value: 10, unit: 'lb' };
  const both = setExercise(program, SQUAT, { repRange: range, step: tenPounds });
  assert.notEqual(both.exercises[SQUAT].repRange, range, 'copies, so changing what was passed in later changes nothing');
  assert.notEqual(both.exercises[SQUAT].step, tenPounds);

  // Damage that check() reports is stepped around, not crashed on.
  const squatEntry = { exerciseId: SQUAT, sets: 3 };
  const damaged = { ...program, days: [null, { ...program.days[1], exercises: [null, squatEntry] }, program.days[2]] };
  assert.deepEqual(codes(damaged), ['days']);
  assert.deepEqual(addExercise(damaged, 'full-body-b', 'pull-up').days[1].exercises, [null, squatEntry, { exerciseId: 'pull-up', sets: 3 }]);
  assert.deepEqual(removeExercise(damaged, 'full-body-b', SQUAT).days[1].exercises, [null]);
  assert.deepEqual(moveExercise(damaged, 'full-body-b', SQUAT, 0).days[1].exercises, [squatEntry, null]);
  assert.deepEqual(setSets(damaged, 'full-body-b', SQUAT, 4).days[1].exercises, [null, { exerciseId: SQUAT, sets: 4 }]);
  assert.deepEqual(copyDay(damaged, 'full-body-b', 'full-body-c').days[2].exercises, [null, squatEntry]);
  const noDays = { ...program, days: null };
  assert.equal(addExercise(noDays, 'full-body-a', 'bench-press'), noDays);
  assert.equal(copyDay(noDays, 'full-body-a', 'full-body-b'), noDays);
});

test('the template: a swap for the whole split', () => {
  const ten = { value: 10, unit: 'lb' };
  let program = newProgram(base());
  program = addExercise(program, 'full-body-a', 'pull-up', { step: null });
  program = addExercise(program, 'full-body-a', SQUAT, { step: lb5, repRange: [6, 8], sets: 4 });
  program = addExercise(program, 'full-body-b', SQUAT, { sets: 2 });
  program = addExercise(program, 'full-body-c', 'pull-up');
  const before = JSON.stringify(program);

  const swapped = replaceExercise(program, SQUAT, 'leg-press', { step: ten });
  assert.deepEqual(swapped.days.map(day => day.exercises), [
    [{ exerciseId: 'pull-up', sets: 3 }, { exerciseId: 'leg-press', sets: 4 }],
    [{ exerciseId: 'leg-press', sets: 2 }],
    [{ exerciseId: 'pull-up', sets: 3 }],
  ], 'every day that held it, in the same place, with the same sets');
  assert.deepEqual(swapped.exercises['leg-press'], { repRange: [6, 8], step: ten }, 'it starts on the old exercise\'s range, with its own step');
  assert.notEqual(swapped.exercises['leg-press'].repRange, program.exercises[SQUAT].repRange, 'a copy of the range');
  assert.notEqual(swapped.exercises['leg-press'].step, ten, 'and of the step');
  assert.deepEqual(swapped.exercises[SQUAT], { repRange: [6, 8], step: lb5 }, 'the old exercise\'s settings are kept, in case it comes back');
  assert.equal(swapped.days[2], program.days[2], 'a day without it is left alone');
  assert.equal(JSON.stringify(program), before, 'the program it was given is not changed');
  assert.deepEqual(check(swapped), []);
  assert.deepEqual(plans(swapped, 'full-body-a')[1], { exerciseId: 'leg-press', plan: { repRange: [6, 8], sets: 4, step: ten, usualEffort: 1 } });

  assert.deepEqual(replaceExercise(program, SQUAT, 'leg-press', { step: ten, repRange: [10, 15] }).exercises['leg-press'].repRange, [10, 15], 'a range of its own, if one is given');
  assert.ok(codes(replaceExercise(program, SQUAT, 'leg-press')).includes('exercise-step'), 'a step that was never given is asked for');
  // An exercise the program already knows keeps its own range and step.
  const three = addExercise(program, 'full-body-a', 'calf-raise', { step: ten });
  const known = replaceExercise(three, SQUAT, 'pull-up', { step: ten, repRange: [3, 5] });
  assert.deepEqual(known.exercises['pull-up'], { repRange: [8, 12], step: null });
  assert.deepEqual(known.days.map(day => day.exercises), [
    [{ exerciseId: 'pull-up', sets: 3 }, { exerciseId: 'calf-raise', sets: 3 }],
    [{ exerciseId: 'pull-up', sets: 2 }],
    [{ exerciseId: 'pull-up', sets: 3 }],
  ], 'on a day that already holds the new one, the old one is just taken off');
  // An old exercise with no settings of its own: the new one starts on the program's range.
  const bare = replaceExercise({ ...program, exercises: {} }, SQUAT, 'leg-press', { step: ten });
  assert.deepEqual(bare.exercises, { 'leg-press': { repRange: [8, 12], step: ten } });
  // What the program holds for the new exercise is kept, even while it is on no day. Only what it lacks is filled in.
  const offAgain = options => removeExercise(addExercise(program, 'full-body-c', 'leg-press', options), 'full-body-c', 'leg-press');
  const benched = replaceExercise(offAgain({ step: ten, repRange: [10, 15] }), SQUAT, 'leg-press', { step: lb5 });
  assert.deepEqual(benched.exercises['leg-press'], { repRange: [10, 15], step: ten });
  const partial = offAgain({});
  assert.equal(partial.exercises['leg-press'].step, undefined, 'added without a step, then taken off');
  const filled = replaceExercise(partial, SQUAT, 'leg-press', { step: ten });
  assert.deepEqual(filled.exercises['leg-press'], { repRange: [8, 12], step: ten }, 'the step it lacked is the one given');
  assert.deepEqual(check(filled), []);
  const hanging = replaceExercise(program, SQUAT, 'chin-up', { step: null });
  assert.equal(hanging.exercises['chin-up'].step, null, 'bodyweight is a step that was given');
  assert.deepEqual(check(hanging), []);
  const noted = { ...program, exercises: { ...program.exercises, 'pull-up': { ...program.exercises['pull-up'], cue: 'full hang' } } };
  assert.equal(replaceExercise(noted, SQUAT, 'pull-up').exercises['pull-up'].cue, 'full hang', 'whatever else it holds is kept');
  const holding = record => replaceExercise({ ...program, exercises: { ...program.exercises, 'leg-press': record } }, SQUAT, 'leg-press', { step: ten }).exercises['leg-press'];
  for (const junk of ['abc', ['legacy', null]]) assert.deepEqual(holding(junk), { repRange: [6, 8], step: ten }, 'a record that can\'t be read is replaced');
  assert.deepEqual(holding({ repRange: null, step: lb5, cue: 'feet high' }), { repRange: [6, 8], step: lb5, cue: 'feet high' }, 'a range it has none of is filled in, and the rest is kept');
  assert.deepEqual(holding({ repRange: [10, 15], step: false }), { repRange: [10, 15], step: false }, 'a step that is wrong is kept, for check to report');

  assert.equal(replaceExercise(program, 'bench-press', 'leg-press', { step: ten }), program, 'an exercise the program doesn\'t hold');
  assert.equal(replaceExercise(program, SQUAT, SQUAT), program, 'swapped for itself');
  // Damage is stepped around, not crashed on.
  const damaged = { ...program, days: [null, { ...program.days[1], exercises: [null, { exerciseId: SQUAT, sets: 2 }] }, { ...program.days[2], exercises: null }] };
  assert.deepEqual(replaceExercise(damaged, SQUAT, 'leg-press', { step: ten }).days, [null, { ...program.days[1], exercises: [null, { exerciseId: 'leg-press', sets: 2 }] }, damaged.days[2]]);
  const noDays = { ...program, days: null };
  assert.equal(replaceExercise(noDays, SQUAT, 'leg-press'), noDays);
});

test('check finds what is wrong', () => {
  let good = newProgram(base());
  for (const day of good.days) good = addExercise(good, day.id, SQUAT, { step: lb5 });
  const withDay = (index, change) => ({ ...good, days: good.days.map((day, i) => i === index ? { ...day, ...change } : day) });
  assert.deepEqual(check(good), []);
  assert.deepEqual(codes({ ...good, splitId: 'nope' }), ['split']);
  assert.deepEqual(codes(null), ['split']);
  assert.deepEqual(codes({ ...good, unit: 'stone' }), ['unit']);
  assert.deepEqual(codes({ ...good, repRange: [12, 8] }), ['rep-range']);
  assert.deepEqual(codes({ ...good, usualEffort: 5 }), ['usual-effort']);
  const badStep = check({ ...good, steps: { ...good.steps, dumbbell: { value: 0, unit: 'lb' } } });
  assert.deepEqual(badStep.map(problem => [problem.code, problem.where]), [['step', { equipment: 'dumbbell' }]]);
  assert.ok(badStep[0].message.length > 0, 'every problem has words to show');
  // A program is judged by the days it holds itself: 1 to 7, each with its own id, a name and a list of muscle tags.
  assert.deepEqual(codes({ ...good, days: good.days.slice(1) }), [], 'fewer days than the preset had is still a program');
  assert.deepEqual(codes({ ...good, days: [] }), ['days']);
  assert.deepEqual(codes({ ...good, days: null }), ['days']);
  assert.deepEqual(codes({ ...good, days: Array.from({ length: 8 }, (unused, i) => ({ ...good.days[0], id: 'day-' + i, weekday: null })) }), ['days']);
  assert.deepEqual(codes({ ...good, schedule: 'flexible', days: Array.from({ length: 7 }, (unused, i) => ({ ...good.days[0], id: 'day-' + i })) }), []);
  assert.deepEqual(codes(withDay(1, { id: 'full-body-a' })), ['days'], 'two days with one id');
  assert.deepEqual(codes(withDay(1, { id: 'Full Body' })), ['days']);
  assert.deepEqual(codes(withDay(1, { muscles: undefined })), ['days'], 'a day with no list of muscle tags');
  assert.deepEqual(codes(withDay(1, { muscles: [] })), [], 'an empty list is a list');
  assert.deepEqual(codes(withDay(1, { name: '  ' })), ['days']);
  assert.deepEqual(codes({ ...good, splitId: 'custom' }), [], 'a custom split is checked the same way');
  const hole = [...good.days];
  delete hole[1];
  assert.deepEqual(codes({ ...good, days: hole }), ['days'], 'a hole where a day should be');
  assert.deepEqual(codes({ ...good, days: [null, ...good.days.slice(1)] }), ['days']);
  assert.deepEqual(codes(withDay(1, { name: undefined })), ['days'], 'a day with no name to show');
  assert.deepEqual(codes(withDay(1, { weekday: 1 })), ['weekdays'], 'two days on one weekday');
  assert.deepEqual(codes(withDay(1, { weekday: null })), ['weekdays']);
  assert.deepEqual(codes(withDay(1, { weekday: 7 })), ['weekdays']);
  assert.deepEqual(check(withDay(0, { exercises: [] })).map(problem => [problem.code, problem.where]), [['day-empty', { dayId: 'full-body-a' }]]);
  assert.deepEqual(codes(withDay(0, { exercises: [{ exerciseId: SQUAT, sets: 3 }, { exerciseId: SQUAT, sets: 3 }] })), ['exercise-twice']);
  assert.deepEqual(codes(withDay(0, { exercises: [{ exerciseId: SQUAT, sets: 0 }] })), ['sets']);
  assert.deepEqual(codes(withDay(0, { exercises: [{ exerciseId: SQUAT, sets: 21 }] })), ['sets']);
  assert.deepEqual(codes({ ...good, exercises: {} }), ['exercise-range', 'exercise-step'], 'told once, not once for every day');
  assert.deepEqual(codes({ ...good, exercises: null }), ['exercise-range', 'exercise-step']);
  // Damage is named, not crashed on. An id the logger would drop on saving counts as damage.
  assert.deepEqual(codes(withDay(0, { exercises: [null, { sets: 3 }] })), ['exercise', 'exercise']);
  assert.deepEqual(codes(withDay(0, { exercises: [{ exerciseId: '', sets: 3 }, { exerciseId: 'Bench Press', sets: 3 }] })), ['exercise', 'exercise']);
  assert.deepEqual(check(withDay(0, { exercises: null })).map(problem => [problem.code, problem.where]), [['exercise', { dayId: 'full-body-a' }]],
    'a list that is not a list is damage, not an empty day');

  const oneExercise = options => addExercise(newProgram(base()), 'full-body-a', 'leg-press', options);
  assert.ok(codes(oneExercise()).includes('exercise-step'), 'a machine whose step was never asked for');
  assert.ok(codes(oneExercise({ step: { value: 0.05, unit: 'lb' } })).includes('exercise-step'));
  assert.ok(!codes(oneExercise({ step: null })).includes('exercise-step'), 'bodyweight is a step of none');
  assert.ok(!codes(oneExercise({ step: { value: 10, unit: 'lb' } })).includes('exercise-step'));

  const alternating = answers => newProgram({ ...base(), splitId: 'full-body-every-other-day', ...answers });
  assert.ok(codes(alternating({ startDate: null })).includes('start-date'));
  assert.deepEqual(codes({ ...good, startDate: undefined }), ['start-date'], 'fixed weekdays count from a start date too');
  assert.ok(codes(alternating({ startDate: '2026-02-30' })).includes('start-date'), 'not a real date');
  assert.deepEqual(codes(alternating({ startDate: '2026-11-30' })), ['day-empty', 'day-empty'], 'no weekdays are needed');
});

test('a custom split works like a preset', () => {
  const custom = { name: ' My split ', key: 'k1', schedule: 'weekly',
    days: [{ name: 'Heavy', muscles: ['chest', 'quads'] }, { name: ' ', muscles: ['lats', 'Bad Tag', 7] }] };
  const program = newProgram({ ...base(), splitId: 'custom', custom, weekdays: [6, 2] });
  assert.deepEqual([program.splitId, program.name, program.frequency, program.schedule, program.cycle], ['custom', 'My split', null, 'weekly', null]);
  assert.deepEqual(program.days.map(day => [day.id, day.name, day.muscles, day.weekday]),
    [['custom-k1-1', 'Heavy', ['chest', 'quads'], 2], ['custom-k1-2', 'Day 2', ['lats'], 6]], 'a day with no name gets one, and only tags are kept');
  assert.notEqual(program.days[0].muscles, custom.days[0].muscles, 'a copy');
  assert.deepEqual(codes(program), ['day-empty', 'day-empty']);
  assert.deepEqual(agenda({ program, date: '2026-12-01' }).open, slot('custom-k1-1', 'Heavy', '2026-12-01'), 'a Tuesday');
  const filled = addExercise(program, 'custom-k1-1', SQUAT, { step: lb5 });
  assert.equal(plans(filled, 'custom-k1-1').length, 1);

  // A rotation: each day, then the rest days that follow it.
  const turning = days => newProgram({ ...base(), splitId: 'custom', custom: { key: 'k1', schedule: 'rotation', days } });
  const rotating = turning([{ name: 'One', muscles: [], restAfter: 1 }, { name: 'Two', muscles: [], restAfter: 2 }]);
  assert.deepEqual([rotating.schedule, rotating.name], ['rotation', 'Custom split']);
  assert.deepEqual(rotating.cycle, ['custom-k1-1', null, 'custom-k1-2', null, null]);
  assert.deepEqual(rotating.days.map(day => day.weekday), [null, null]);
  assert.deepEqual(codes(rotating), ['day-empty', 'day-empty']);
  assert.deepEqual(calendar({ program: rotating, from: START, to: '2026-12-05', today: START }).map(entry => entry.name), ['One', null, 'Two', null, null, 'One']);
  const odd = turning([{ name: 'One', restAfter: 0 }, { name: 'Two', restAfter: -1 }, { name: 'Three', restAfter: 2.5 }, { name: 'Four', restAfter: 99 }]);
  assert.deepEqual(odd.cycle, ['custom-k1-1', 'custom-k1-2', 'custom-k1-3', 'custom-k1-4', null, null, null, null, null, null], 'at most 6 rest days in a row');
  assert.deepEqual(odd.days[0].muscles, [], 'no muscle list is an empty one');

  const own = newProgram({ ...base(), splitId: 'custom', custom: { ...custom, schedule: 'flexible', key: 'Not A Key' } });
  assert.deepEqual([own.schedule, own.cycle, own.days.map(day => day.id)], ['flexible', null, ['custom-x-1', 'custom-x-2']]);
  assert.equal(newProgram({ ...base(), splitId: 'custom', weekdays: [1, 2], custom: { ...custom, schedule: 'sometimes' } }).schedule, 'weekly');
  const one = { name: 'Only', muscles: [] };
  assert.equal(newProgram({ ...base(), splitId: 'custom', weekdays: [1], custom: { key: 'k1', days: Array(7).fill(one) } }).days.length, 7);
  assert.throws(() => newProgram({ ...base(), splitId: 'custom', custom: { key: 'k1', days: Array(8).fill(one) } }), TypeError);
  assert.throws(() => newProgram({ ...base(), splitId: 'custom', custom: { key: 'k1', days: [] } }), TypeError);
  assert.throws(() => newProgram({ ...base(), splitId: 'custom' }), TypeError);
  assert.throws(() => newProgram({ ...base(), splitId: 'custom', schedule: 'flexible', custom: { key: 'k1', days: [] } }), TypeError, 'no days at all');
});

test('the order of workouts, on fixed weekdays', () => {
  const program = addExercise(newProgram(base()), 'full-body-a', SQUAT, { step: lb5 });   // Monday, Wednesday, Friday
  const on = (date, workouts = [], from = program) => agenda({ program: from, workouts, date });
  const [A, B, C] = ['full-body-a', 'full-body-b', 'full-body-c'];
  const rest = { dayId: null, name: null, status: 'rest' };
  assert.equal(new Date(START + 'T12:00:00Z').getUTCDay(), 1, '2026-11-30 is a Monday');
  assert.deepEqual(on(START), {
    kind: 'program', schedule: 'weekly', open: slot(A, 'Full Body A', START), pending: [slot(A, 'Full Body A', START)],
    today: { dayId: A, name: 'Full Body A', status: 'due' }, next: brief(B, 'Full Body B', '2026-12-02'),
  });
  const didA = [done(A, START)];
  assert.deepEqual([on(START, didA).open, on(START, didA).today.status], [null, 'done']);
  assert.deepEqual(on('2026-12-01', didA), { kind: 'program', schedule: 'weekly', open: null, pending: [], today: rest, next: brief(B, 'Full Body B', '2026-12-02') },
    'a rest day: tomorrow\'s workout can\'t be started early');
  assert.deepEqual(on('2026-12-04', didA).next, brief(A, 'Full Body A', '2026-12-07'), 'Friday is followed by Monday');

  // A missed workout stays pending, and it is the one that is open until it is done or skipped.
  const tuesday = on('2026-12-01');
  assert.deepEqual([tuesday.open, tuesday.today], [slot(A, 'Full Body A', START, true), rest]);
  const wednesday = on('2026-12-02');
  assert.deepEqual(wednesday.pending, [slot(A, 'Full Body A', START, true), slot(B, 'Full Body B', '2026-12-02')]);
  assert.deepEqual([wednesday.open.dayId, wednesday.today.status], [A, 'due'], 'Wednesday\'s waits behind Monday\'s');
  const late = [done(A, START, '2026-12-02')];
  assert.deepEqual(on('2026-12-02', late).open, slot(B, 'Full Body B', '2026-12-02'), 'done two days late, it still fills Monday');
  assert.equal(on('2026-12-02', [done(A, '2026-11-23')]).open.dayId, A, 'the same day done for another date fills nothing here');
  assert.equal(on('2026-12-02', [done(B, START)]).open.dayId, A, 'another day\'s workout doesn\'t fill it either');
  assert.equal(on(START, [{ ...didA[0], programDayId: undefined }]).today.status, 'due', 'a free workout fills nothing');

  // Skip takes one slot out of the way. The program given is never changed.
  const skipped = skip(program, A, START);
  assert.deepEqual([skipped.skipped, program.skipped], [[{ dayId: A, date: START }], []]);
  assert.deepEqual(on('2026-12-02', [], skipped).pending, [slot(B, 'Full Body B', '2026-12-02')]);
  assert.equal(calendar({ program: skipped, from: START, to: START, today: '2026-12-02' })[0].status, 'skipped');
  assert.equal(skip(skipped, A, START), skipped, 'a slot is skipped once');
  assert.equal(skip(program, 'nope', START), program);
  assert.deepEqual(skip({ ...program, skipped: null }, A, START).skipped, [{ dayId: A, date: START }], 'a damaged list is started again');
  assert.equal(skip(skipped, A, '2026-12-07').skipped.length, 2, 'the same day on another date is another slot');
  assert.deepEqual(skip(program, A, START, 3).skipped, [{ dayId: A, date: START }], 'a turn means nothing on a dated schedule');
  assert.equal(skip(skip(program, A, START, 3), A, START, 4).skipped.length, 1);
  assert.equal(agenda({ program: skip(program, B, '2027-01-01'), date: START }).open.dayId, A, 'a skip of some other date changes nothing today');

  // A long gap: everything missed is pending, oldest first. "Skip all missed" leaves today's own workout.
  const friday = '2026-12-11';
  assert.deepEqual(on(friday).pending.map(entry => [entry.dayId, entry.date, entry.missed]), [[A, START, true], [B, '2026-12-02', true],
    [C, '2026-12-04', true], [A, '2026-12-07', true], [B, '2026-12-09', true], [C, friday, false]]);
  const cleared = skipMissed({ program, workouts: [], date: friday });
  assert.equal(cleared.skipped.length, 5);
  assert.deepEqual(on(friday, [], cleared).pending, [slot(C, 'Full Body C', friday)]);
  assert.equal(skipMissed({ program: cleared, workouts: [], date: friday }), cleared, 'nothing left to skip');
  assert.equal(skipMissed({ program, workouts: didA, date: '2026-12-01' }), program);
  assert.deepEqual(skipMissed({ program, workouts: didA, date: '2026-12-03' }).skipped, [{ dayId: B, date: '2026-12-02' }], 'what was done is not skipped');
  assert.equal(skipMissed({ program: null, workouts: [], date: friday }), null);

  // A program counts from its start date, and only its own workouts count.
  assert.deepEqual(on('2026-11-28'), { kind: 'program', schedule: 'weekly', open: null, pending: [], today: rest, next: brief(A, 'Full Body A', START) });
  const midweek = { ...program, startDate: '2026-12-01' };
  assert.deepEqual(on('2026-12-02', [], midweek).pending, [slot(B, 'Full Body B', '2026-12-02')], 'the Monday before the start was never planned');
  assert.equal(on(START, [], midweek).today.status, 'rest');
  const named = { ...program, id: 'p1' };
  assert.equal(on(START, didA, named).today.status, 'due', 'a workout from before this program');
  assert.equal(on(START, [{ ...didA[0], programId: 'p2' }], named).today.status, 'due', 'a workout of another program');
  assert.equal(on(START, [{ ...didA[0], programId: 'p1' }], named).today.status, 'done');
  assert.equal(on(START, [{ ...didA[0], programId: 'p1' }]).today.status, 'due');

  assert.deepEqual(agenda({ program: null, date: START }), { kind: 'none' });
  // A program that can't be trusted never reaches the schedule, so Start can't crash on it.
  const withDays = change => ({ ...program, days: program.days.map(change) });
  const broken = on(START, [], withDays(day => ({ ...day, weekday: day.id === A ? 1 : null })));
  assert.deepEqual([broken.kind, broken.problems.map(problem => problem.code)], ['broken', ['weekdays']]);
  assert.deepEqual(on(START, [], { ...program, startDate: null }).problems.map(problem => problem.code), ['start-date']);
  assert.equal(on(START, [], { ...program, exercises: {} }).kind, 'broken');
  assert.equal(on(START, [], newProgram(base())).kind, 'program', 'days still empty are not broken');
  assert.throws(() => on('tomorrow'), TypeError);
  assert.throws(() => on('2026-02-30'), TypeError);
  assert.throws(() => on(20261130), TypeError);
});

test('the order of workouts, on a rotation', () => {
  const everyOther = start => newProgram({ ...base(), splitId: 'full-body-every-other-day', startDate: start });
  const program = everyOther(START);
  const [A, B] = ['every-other-day-a', 'every-other-day-b'];
  const on = (date, workouts = []) => agenda({ program, workouts, date });
  assert.deepEqual([on(START).open, on(START).next], [slot(A, 'Full Body A', START), brief(B, 'Full Body B', '2026-12-02')]);
  assert.deepEqual([on('2026-12-01').today.status, on('2026-12-03').today.status], ['rest', 'rest']);
  assert.deepEqual([on('2026-12-02').today.dayId, on('2026-12-04').today.dayId, on('2026-12-06').today.dayId], [B, A, B], 'the days take turns by the calendar');
  assert.deepEqual(on('2026-12-02').pending, [slot(A, 'Full Body A', START, true), slot(B, 'Full Body B', '2026-12-02')]);
  assert.deepEqual(on('2026-12-03', [done(A, START)]).next, brief(A, 'Full Body A', '2026-12-04'));
  const looked = calendar({ program, workouts: [done(A, START)], from: '2026-11-28', to: '2026-12-05', today: '2026-12-02' });
  assert.deepEqual(looked.map(entry => entry.status), ['rest', 'rest', 'done', 'rest', 'due', 'rest', 'planned', 'rest']);
  assert.deepEqual(looked[2], { date: START, dayId: A, name: 'Full Body A', status: 'done' });
  assert.deepEqual(looked[0], { date: '2026-11-28', dayId: null, name: null, status: 'rest' }, 'before the start date');
  assert.equal(calendar({ program, from: START, to: START, today: '2026-12-02' })[0].status, 'missed');

  // A program that starts later than the days looked at has nothing coming up yet.
  const later = everyOther('2026-12-20');
  assert.deepEqual(upcoming({ program: later, date: START }), []);
  assert.deepEqual([agenda({ program: later, date: START }).open, agenda({ program: later, date: START }).next], [null, brief(A, 'Full Body A', '2026-12-20')]);
  assert.deepEqual(upcoming({ program: later, date: '2026-12-14' }).map(entry => entry.date), ['2026-12-20']);

  const rolling = newProgram({ ...base(), splitId: 'ppl-rolling' });
  assert.deepEqual(rolling.cycle, ['rolling-push', 'rolling-pull', 'rolling-legs', null]);
  assert.deepEqual(calendar({ program: rolling, from: START, to: '2026-12-05', today: START }).map(entry => entry.name), ['Push', 'Pull', 'Legs', null, 'Push', 'Pull'], '3 on, 1 off');
  assert.deepEqual(agenda({ program: rolling, date: '2026-12-02' }).next, brief('rolling-push', 'Push', '2026-12-04'), 'past the rest day');

  // In the United States the clocks go forward on 2026-03-08 and back on 2026-11-01. Days are counted on the calendar.
  const statuses = (start, to) => calendar({ program: everyOther(start), from: start, to, today: start }).map(entry => entry.status);
  assert.deepEqual(statuses('2026-10-30', '2026-11-03'), ['due', 'rest', 'planned', 'rest', 'planned']);
  assert.deepEqual(statuses('2026-03-06', '2026-03-10'), ['due', 'rest', 'planned', 'rest', 'planned']);
  assert.deepEqual(statuses('2027-12-30', '2028-03-01').filter((unused, i) => [1, 2, 60, 61, 62].includes(i)), ['rest', 'planned', 'planned', 'rest', 'planned'],
    'across a new year and a leap day');
  const weekly = newProgram({ ...base(), startDate: '2026-03-02' });
  assert.deepEqual(calendar({ program: weekly, from: '2026-03-08', to: '2026-03-09', today: '2026-03-08' }).map(entry => entry.name), [null, 'Full Body A']);
  // Any four-digit year is a date.
  assert.deepEqual(calendar({ program: { ...weekly, startDate: '0099-12-01' }, from: '0099-12-30', to: '0099-12-30', today: '0099-12-30' }).map(entry => entry.date), ['0099-12-30']);
  // A next day past the year 9999 can't be written as a date, so there is none.
  const last = { ...rolling, startDate: '9999-12-30' };
  assert.deepEqual(agenda({ program: last, date: '9999-12-30' }).next, brief('rolling-pull', 'Pull', '9999-12-31'));
  assert.equal(agenda({ program: last, date: '9999-12-31' }).next, null);
  assert.equal(agenda({ program: { ...weekly, startDate: '9999-12-01' }, date: '9999-12-31' }).next, null);

  // A cycle is the program's days and rest days, nothing else, and every day has its turn.
  const cycled = cycle => codes({ ...program, cycle }).filter(code => code !== 'day-empty');
  assert.deepEqual(cycled([A, B]), []);
  assert.deepEqual(cycled([A, null, null]), ['cycle'], 'a day with no turn');
  assert.deepEqual(cycled([A, B, 'push-a']), ['cycle'], 'a day of another split');
  assert.deepEqual(cycled(null), ['cycle']);
  assert.deepEqual(cycled([A, B, ...Array(settings.mostCycle - 2).fill(null)]), []);
  assert.deepEqual(cycled([A, B, ...Array(settings.mostCycle - 1).fill(null)]), ['cycle'], 'too long to be a rotation');
});

test('the order of workouts, on your own schedule', () => {
  const program = newProgram({ ...base(), splitId: 'upper-lower', schedule: 'flexible' });
  assert.deepEqual([program.schedule, program.cycle, program.days.map(day => day.weekday)], ['flexible', null, [null, null, null, null]]);
  assert.deepEqual(codes(program), ['day-empty', 'day-empty', 'day-empty', 'day-empty'], 'no weekdays are needed');
  const on = (date, workouts = [], from = program) => agenda({ program: from, workouts, date });
  const open = slot('upper-a', 'Upper A', null);
  assert.deepEqual(on('2026-12-10'), { kind: 'program', schedule: 'flexible', turn: 0, open, pending: [open],
    today: { dayId: 'upper-a', name: 'Upper A', status: 'open' }, next: brief('lower-a', 'Lower A', null) });
  // The next day opens whenever you train. Nothing has a date, so nothing is ever missed.
  const one = [done('upper-a', null, '2026-12-10')];
  assert.deepEqual([on('2026-12-10', one).open.dayId, on('2026-12-10', one).today.status], ['lower-a', 'done']);
  const later = on('2027-03-01', one);
  assert.deepEqual([later.open, later.pending.length, later.today.status], [slot('lower-a', 'Lower A', null), 1, 'open'], 'months later, still the next in order');
  const four = ['upper-a', 'lower-a', 'upper-b', 'lower-b'].map((dayId, i) => done(dayId, null, `2026-12-1${i}`));
  assert.deepEqual([on('2026-12-20', four.slice(0, 3)).open.dayId, on('2026-12-20', four.slice(0, 3)).next.dayId], ['lower-b', 'upper-a']);
  assert.equal(on('2026-12-20', four).open.dayId, 'upper-a', 'after the last day comes the first');
  assert.equal(on('2026-12-20', [...one, done('push-a', null, '2026-12-11'), { ...done('lower-a', null, '2026-12-11'), programId: 'other' }]).open.dayId, 'lower-a',
    'a workout from outside this program takes no turn');
  // A skip passes the turn on.
  const skipped = skip(program, 'upper-a', '2026-12-10');
  assert.equal(on('2026-12-10', [], skipped).open.dayId, 'lower-a');
  assert.equal(on('2026-12-10', one, skipped).open.dayId, 'upper-b');
  // Here a slot is a turn. One turn is skipped once however often Skip is tapped, and the same day can be skipped
  // again on a later lap, even on the same date.
  const once = skip(program, 'upper-a', '2026-12-10', 0);
  assert.deepEqual(once.skipped, [{ dayId: 'upper-a', date: '2026-12-10', turn: 0 }]);
  assert.equal(skip(once, 'upper-a', '2026-12-10', 0), once, 'a second tap on the same turn');
  let lap = program;
  for (let turn = 0; turn < 5; turn++) {
    const state = on('2026-12-10', [], lap);
    assert.deepEqual([state.turn, state.open.dayId], [turn, program.days[turn % 4].id]);
    lap = skip(lap, state.open.dayId, '2026-12-10', state.turn);
  }
  assert.deepEqual([lap.skipped.length, on('2026-12-10', [], lap).open.dayId, on('2026-12-10', one, lap).turn], [5, 'lower-a', 6], 'a whole lap and one more, skipped in a day');
  assert.equal(skipMissed({ program, workouts: one, date: '2027-03-01' }), program, 'nothing is missed, so nothing is skipped');
  // Deleting a workout done (2026-11-28): its turn comes back, and the skips after it move down one, so the turn
  // that opens can still be skipped. Upper A done on turn 0, Lower A skipped on turn 1, then Upper A deleted.
  const afterUpper = skip(program, 'lower-a', '2026-12-11', 1);
  assert.equal(on('2026-12-11', one, afterUpper).open.dayId, 'upper-b');
  const fixed = afterDelete(afterUpper, one, one[0].id);
  assert.deepEqual(fixed.skipped, [{ dayId: 'lower-a', date: '2026-12-11', turn: 0 }]);
  const reopened = on('2026-12-11', [], fixed);
  assert.deepEqual([reopened.turn, reopened.open.dayId], [1, 'lower-a'], 'one turn gone by: the skip');
  assert.notEqual(skip(fixed, 'lower-a', '2026-12-11', reopened.turn), fixed, 'and it can be skipped');
  // Done, skipped, done: deleting the second workout moves no skip, deleting the first moves it.
  const second = done('upper-b', null, '2026-12-12');
  assert.equal(afterDelete(afterUpper, [...one, second], second.id), null, 'nothing after it to move');
  assert.deepEqual(afterDelete(afterUpper, [second, ...one], one[0].id).skipped[0].turn, 0, 'saved out of order, still by time');
  assert.equal(afterDelete(afterUpper, one, 'missing'), null);
  assert.equal(afterDelete(skip(newProgram({ ...base(), splitId: 'upper-lower' }), 'upper-a', '2026-12-10'), one, one[0].id), null, 'a dated schedule needs nothing');
  assert.equal(afterDelete(afterUpper, [{ ...one[0], programId: 'other' }], one[0].id), null, 'a workout from outside the program took no turn');
  // Two skips, then a workout: it was turn 2, so no skip moves.
  const skippedTwice = skip(skip(program, 'upper-a', '2026-12-10', 0), 'lower-a', '2026-12-10', 1);
  assert.equal(afterDelete(skippedTwice, [done('upper-b', null, '2026-12-11')], 'upper-b null 2026-12-11'), null, 'a workout after the skips moves none of them');
  // Turned into a dated schedule later: its old skips keep their turns.
  assert.equal(afterDelete({ ...afterUpper, schedule: 'weekly' }, one, one[0].id), null, 'only your own schedule counts turns');
  assert.deepEqual(calendar({ program, workouts: one, from: '2026-12-09', to: '2026-12-10', today: '2026-12-10' }),
    [{ date: '2026-12-09', dayId: null, name: null, status: 'open' }, { date: '2026-12-10', dayId: null, name: null, status: 'open' }]);
  assert.deepEqual(upcoming({ program, workouts: one, date: '2026-12-10' }), [{ dayId: 'lower-a', name: 'Lower A', date: null, status: 'open', exercises: [] }]);
  assert.deepEqual(codes({ ...program, schedule: 'sometimes' }).filter(code => code !== 'day-empty'), ['schedule']);
});

test('the calendar, and what is coming up', () => {
  let program = newProgram(base());   // Monday, Wednesday, Friday
  const [A, B, C] = ['full-body-a', 'full-body-b', 'full-body-c'];
  program = addExercise(program, A, SQUAT, { step: lb5 });
  program = addExercise(program, B, 'leg-press', { step: lb5, sets: 2 });
  program = addExercise(program, B, SQUAT);
  const week = calendar({ program, workouts: [done(A, START)], from: '2026-11-29', to: '2026-12-05', today: '2026-12-02' });
  assert.deepEqual(week.map(entry => [entry.date.slice(8), entry.dayId, entry.status]), [['29', null, 'rest'], ['30', A, 'done'], ['01', null, 'rest'],
    ['02', B, 'due'], ['03', null, 'rest'], ['04', C, 'planned'], ['05', null, 'rest']]);
  assert.equal(calendar({ program, from: '2026-11-27', to: '2026-11-27', today: START })[0].status, 'rest', 'a Friday before the program started');
  assert.deepEqual(calendar({ program, from: '2026-12-05', to: '2026-12-04', today: START }), [], 'a span that ends before it starts');
  assert.equal(calendar({ program: null, from: START, to: START, today: START }), null);
  assert.equal(calendar({ program: { ...program, unit: 'stone' }, from: START, to: START, today: START }), null);
  assert.throws(() => calendar({ program, from: 'Monday', to: START, today: START }), TypeError);
  assert.throws(() => calendar({ program, from: START, to: '2026-13-01', today: START }), TypeError);
  assert.throws(() => calendar({ program, from: START, to: START }), TypeError);

  // What is still to do, in the order it will be done. A target can only be worked out for the first slot that
  // holds an exercise: a later one waits on it.
  const plan = { repRange: [8, 12], sets: 3, step: lb5, usualEffort: 1 };
  const ahead = upcoming({ program, workouts: [], date: START });
  assert.deepEqual(ahead.map(entry => [entry.dayId, entry.date, entry.status]), [[A, START, 'due'], [B, '2026-12-02', 'planned'], [C, '2026-12-04', 'planned'], [A, '2026-12-07', 'planned']],
    'today and the 7 days after it');
  assert.equal(settings.ahead, 7);
  const first = brief(A, 'Full Body A', START);
  assert.deepEqual(ahead[0], { date: START, dayId: A, name: 'Full Body A', status: 'due', exercises: [{ exerciseId: SQUAT, plan, waitsOn: null }] });
  assert.deepEqual(ahead[1].exercises, [{ exerciseId: 'leg-press', plan: { ...plan, sets: 2 }, waitsOn: null }, { exerciseId: SQUAT, plan, waitsOn: first }]);
  assert.deepEqual([ahead[2].exercises, ahead[3].exercises[0].waitsOn], [[], first]);
  assert.notEqual(ahead[0].exercises[0].plan.step, program.exercises[SQUAT].step, 'a copy, so the program can\'t be changed through it');
  assert.deepEqual(upcoming({ program, date: START, days: 2 }).map(entry => entry.dayId), [A, B]);
  assert.deepEqual(upcoming({ program, date: START, days: 0 }).map(entry => entry.dayId), [A]);
  // Something missed comes first, because it has to be done or skipped first.
  const behind = upcoming({ program, workouts: [], date: '2026-12-02', days: 0 });
  assert.deepEqual(behind.map(entry => [entry.dayId, entry.status]), [[A, 'missed'], [B, 'due']]);
  assert.deepEqual(behind[1].exercises[1].waitsOn, first);
  const caughtUp = upcoming({ program, workouts: [done(A, START)], date: '2026-12-02', days: 0 });
  assert.deepEqual([caughtUp.length, caughtUp[0].exercises[1].waitsOn], [1, null], 'once it is done, the next one is first');
  assert.deepEqual(upcoming({ program: skip(program, A, START), date: '2026-12-02', days: 0 }).map(entry => entry.dayId), [B]);
  assert.deepEqual(upcoming({ program: null, date: START }), []);
  assert.deepEqual(upcoming({ program: { ...program, unit: 'stone' }, date: START }), []);
  assert.throws(() => upcoming({ program, date: 'soon' }), TypeError);
});

test('moving a training day to another weekday', () => {
  // Full body, 3 days: A on Monday, B on Wednesday, C on Friday, from Monday 2026-11-30.
  const program = newProgram(base());
  const [A, B, C] = program.days.map(day => day.id);
  const was = { [A]: 1, [B]: 3, [C]: 5 };
  const weekdays = changed => changed.days.map(day => day.weekday);
  const TODAY = '2026-12-09';   // the Wednesday of the second week
  // 'A missed', 'rest', and so on, one for each date.
  const statuses = (changed, from, to, workouts = [], today = TODAY) => calendar({ program: changed, workouts, from, to, today })
    .map(entry => entry.dayId ? `${entry.name.at(-1)} ${entry.status}` : 'rest');
  const empty = ['day-empty', 'day-empty', 'day-empty'];

  // To a free weekday: only that day moves. The start date stays, and the old weekdays are kept for the dates before today.
  const moved = moveDay(program, C, 6, TODAY);
  assert.deepEqual([weekdays(moved), moved.startDate, moved.earlier], [[1, 3, 6], START, [{ until: TODAY, weekdays: was }]]);
  assert.deepEqual([weekdays(program), program.earlier], [[1, 3, 5], undefined], 'the program given is not changed');
  assert.deepEqual(codes(moved), empty, 'still a program that passes');
  // Last Friday is still C's and last Saturday is still rest. From today, Friday is free and Saturday holds C.
  assert.deepEqual(statuses(moved, '2026-12-04', '2026-12-12'), ['C missed', 'rest', 'rest', 'A missed', 'rest', 'B due', 'rest', 'rest', 'C planned']);
  // What was pending still waits, in the same order.
  const waiting = changed => agenda({ program: changed, date: TODAY }).pending.map(entry => `${entry.name.at(-1)} ${entry.date}`);
  assert.deepEqual(waiting(moved), waiting(program));
  assert.equal(waiting(moved).length, 5);
  // What was done late or skipped keeps its place.
  const history = [done(A, START, '2026-12-01'), done(B, '2026-12-02')];
  assert.deepEqual(statuses(moveDay(skip(program, C, '2026-12-04'), C, 6, TODAY), START, '2026-12-05', history), ['A done', 'rest', 'B done', 'rest', 'C skipped', 'rest']);
  assert.deepEqual(upcoming({ program: moved, date: TODAY, days: 3 }).map(entry => `${entry.name.at(-1)} ${entry.date}`).slice(-2), ['B 2026-12-09', 'C 2026-12-12']);

  // Onto a weekday another day holds: the two swap, from today. Here today's own workout changes.
  const swapped = moveDay(program, C, 3, TODAY);
  assert.deepEqual([weekdays(swapped), swapped.days.map(day => day.id)], [[1, 5, 3], [A, B, C]], 'the days keep their order and their ids');
  assert.deepEqual(codes(swapped), empty);
  assert.deepEqual(statuses(swapped, '2026-12-07', '2026-12-11'), ['A missed', 'rest', 'C due', 'rest', 'B planned']);

  // Today's workout already done: the new weekdays start tomorrow, so today isn't opened again.
  const didToday = [done(B, TODAY)];
  const after = moveDay(program, C, 3, TODAY, didToday);
  assert.deepEqual(after.earlier, [{ until: '2026-12-10', weekdays: was }]);
  assert.deepEqual(statuses(after, TODAY, '2026-12-16', didToday), ['B done', 'rest', 'B planned', 'rest', 'rest', 'A planned', 'rest', 'C planned']);
  assert.equal(agenda({ program: after, workouts: didToday, date: TODAY }).today.status, 'done');
  // The same when today's workout was skipped.
  assert.equal(moveDay(skip(program, B, TODAY), C, 3, TODAY).earlier[0].until, '2026-12-10');
  // Not settled by a workout of another program, of another day, or for another date. Nor by a skip of those.
  const others = [{ ...done(B, TODAY), programId: 'other' }, done(A, TODAY), done(B, '2026-12-02')];
  assert.equal(moveDay(program, C, 3, TODAY, others).earlier[0].until, TODAY);
  assert.equal(moveDay(skip(skip(program, B, '2026-12-02'), A, TODAY), C, 3, TODAY).earlier[0].until, TODAY);
  // On a rest day there is no workout to settle.
  assert.equal(moveDay(program, C, 6, '2026-12-08', [done(A, '2026-12-08')]).earlier[0].until, '2026-12-08');

  // Moves pile up, and each keeps the weekdays it replaced.
  const twice = moveDay(moved, A, 2, '2026-12-14');   // the next Monday: A goes to Tuesday
  assert.deepEqual(twice.earlier, [{ until: TODAY, weekdays: was }, { until: '2026-12-14', weekdays: { [A]: 1, [B]: 3, [C]: 6 } }]);
  const later = changed => statuses(changed, '2026-12-04', '2026-12-15', [], '2026-12-14');
  assert.deepEqual(later(twice), ['C missed', 'rest', 'rest', 'A missed', 'rest', 'B missed', 'rest', 'rest', 'C missed', 'rest', 'rest', 'A planned']);
  assert.deepEqual(later({ ...twice, earlier: [...twice.earlier].reverse() }), later(twice), 'whatever order they were saved in');
  // A second move on the same day replaces the first. No date was planned in between.
  const again = moveDay(moved, C, 0, TODAY);
  assert.deepEqual([weekdays(again), again.earlier], [[1, 3, 0], [{ until: TODAY, weekdays: was }]]);

  // A program that hasn't started has nothing to keep. One that starts today has, once today's workout is done.
  assert.deepEqual([moveDay(program, C, 6, '2026-11-20').earlier, moveDay(program, C, 6, START).earlier], [[], []]);
  assert.deepEqual(moveDay(program, C, 6, START, [done(A, START)]).earlier, [{ until: '2026-12-01', weekdays: was }]);
  assert.equal(moveDay(program, C, 6, '2026-12-01').earlier.length, 1);

  // Kept weekdays that can't be read are passed over.
  const damaged = { ...moved, earlier: [null, { until: 'soon', weekdays: was }, { until: TODAY }, ...moved.earlier] };
  assert.deepEqual(statuses(damaged, '2026-12-04', '2026-12-05'), ['C missed', 'rest']);
  assert.deepEqual(statuses({ ...moved, earlier: 'none' }, '2026-12-04', '2026-12-05'), ['rest', 'C missed'], 'with nothing kept, today\'s weekdays are all there is');

  // Nothing to do: the weekday it already has, a day that isn't there, something that isn't a weekday.
  assert.equal(moveDay(program, C, 5, TODAY), program);
  assert.equal(moveDay(program, 'nope', 6, TODAY), program);
  assert.equal(moveDay(program, C, 7, TODAY), program);
  assert.equal(moveDay(program, C, '6', TODAY), program);
  assert.equal(moveDay(null, C, 6, TODAY), null);
  // Only a fixed-weekday schedule has weekdays to move.
  const rolling = newProgram({ ...base(), splitId: 'ppl-rolling' });
  assert.equal(moveDay(rolling, rolling.days[0].id, 6, TODAY), rolling);
  const own = newProgram({ ...base(), schedule: 'flexible' });
  assert.equal(moveDay(own, own.days[0].id, 6, TODAY), own);
  assert.throws(() => moveDay(program, C, 6, 'today'), TypeError);
});

test('a move is looked at again before it is saved', () => {
  const program = newProgram(base());
  const [A, B, C] = program.days.map(day => day.id);
  const was = { [A]: 1, [B]: 3, [C]: 5 };
  const TODAY = '2026-12-09';   // a Wednesday: B's day before the move
  // B and C change places from today, with today's workout still open.
  const moved = moveDay(program, C, 3, TODAY);
  assert.deepEqual(moved.earlier, [{ until: TODAY, weekdays: was }]);
  // Nothing done since: it stays as it is.
  assert.equal(settleMove(moved, TODAY), moved);
  assert.equal(settleMove(moved, TODAY, []), moved);
  // B was done, or skipped, before the move was saved: the new weekdays wait until tomorrow, and today stays B's.
  const didB = [done(B, TODAY)];
  const settled = settleMove(moved, TODAY, didB);
  assert.deepEqual(settled.earlier, [{ until: '2026-12-10', weekdays: was }]);
  assert.deepEqual(calendar({ program: settled, workouts: didB, from: TODAY, to: '2026-12-11', today: TODAY }).map(entry => entry.dayId ? `${entry.name.at(-1)} ${entry.status}` : 'rest'),
    ['B done', 'rest', 'B planned']);
  assert.equal(moved.earlier[0].until, TODAY, 'the program given is not changed');
  assert.equal(settleMove(skip(moved, B, TODAY), TODAY).earlier[0].until, '2026-12-10');
  // The day that is on today after the move doesn't settle it. Nor does another program's workout, or another date's.
  assert.equal(settleMove(moved, TODAY, [done(C, TODAY), { ...done(B, TODAY), programId: 'other' }, done(B, '2026-12-02')]), moved);
  // Only a move made today is looked at again.
  assert.equal(settleMove(moved, '2026-12-16', [done(B, '2026-12-16')]), moved);
  // Earlier moves are kept as they are.
  const twice = moveDay(moveDay(program, C, 6, TODAY), A, 2, '2026-12-14');   // A was Monday's until this Monday
  assert.deepEqual(settleMove(twice, '2026-12-14', [done(A, '2026-12-14')]).earlier,
    [{ until: TODAY, weekdays: was }, { until: '2026-12-15', weekdays: { [A]: 1, [B]: 3, [C]: 6 } }]);
  // Nothing to look at: no move, another kind of schedule, no program.
  assert.equal(settleMove(program, TODAY, didB), program);
  const rolling = newProgram({ ...base(), splitId: 'ppl-rolling' });
  assert.equal(settleMove(rolling, TODAY), rolling);
  assert.equal(settleMove(null, TODAY), null);
  assert.throws(() => settleMove(moved, 'today'), TypeError);

  // What comes next is found across a change of weekdays, however long the gap. Here nothing is planned until
  // 2026-12-20, and the week after starts with A on Monday.
  const gap = { ...program, earlier: [{ until: '2026-12-20', weekdays: {} }] };
  assert.deepEqual(agenda({ program: gap, date: TODAY }).next, brief(A, program.days[0].name, '2026-12-21'));
  assert.deepEqual(agenda({ program: moved, date: TODAY }).next, brief(B, program.days[1].name, '2026-12-11'));
});

test('a day\'s plans feed the rules', () => {
  let program = newProgram({ ...base(), usualEffort: 0 });
  program = addExercise(program, 'full-body-a', SQUAT, { step: lb5, repRange: [6, 8] });
  program = addExercise(program, 'full-body-a', 'pull-up', { step: null, sets: 2 });
  const [squat, pullUp] = plans(program, 'full-body-a');
  assert.deepEqual(squat, { exerciseId: SQUAT, plan: { repRange: [6, 8], sets: 3, step: lb5, usualEffort: 0 } });
  assert.deepEqual(pullUp.plan, { repRange: [8, 12], sets: 2, step: null, usualEffort: 0 });
  assert.notEqual(squat.plan.step, program.exercises[SQUAT].step, 'a copy, so the program can\'t be changed through it');
  assert.deepEqual(plans(program, 'nope'), []);
  assert.deepEqual(plans(program, 'full-body-b'), [], 'a day still empty has nothing to plan');

  assert.equal(nextTargets({ workouts: [], ...squat }).kind, 'first');
  const set = { weight: 100, unit: 'lb', reps: 7 };
  const session = { id: 'w1', date: '2026-11-30', finishedAt: '2026-11-30T18:00:00.000Z', programDayId: 'full-body-a',
    exercises: [{ exerciseId: SQUAT, repRange: [6, 8], plannedSets: 3, sets: [set, set, set] }] };
  assert.deepEqual(nextTargets({ workouts: [session], ...squat }).targets.map(target => target.reps), [7, 7, 7], 'a usual effort of 0 means an unrated set repeats');

  // A program with something wrong hands out no plans, so a step never asked for can't reach the rules as bodyweight.
  const unasked = addExercise(program, 'full-body-b', 'leg-press');
  assert.throws(() => plans(unasked, 'full-body-a'), TypeError);
  assert.throws(() => plans({ ...program, usualEffort: 9 }, 'full-body-a'), TypeError);
  assert.throws(() => plans(null, 'full-body-a'), TypeError);
});

test('a program put aside and used again: nothing is lost, and the time away is not missed', () => {
  // Fixed weekdays: Monday, Wednesday, Friday from 2026-11-30. Put aside on Wednesday 2026-12-02, with A done and B not.
  const program = newProgram(base());
  const [A, B, C] = program.days.map(day => day.id);
  const workouts = [done(A, START)];
  const aside = pause(program, '2026-12-02', workouts);
  assert.deepEqual(aside.away, [{ from: '2026-12-02' }], 'B was still to do, so the time away starts with its day');
  assert.deepEqual(codes(aside), codes(program), 'still a program like any other');
  assert.equal(pause(aside, '2026-12-05', workouts), aside, 'already aside: the first date stays');
  const back = resume(aside, '2026-12-16');   // two weeks later, a Wednesday
  assert.deepEqual(back.away, [{ from: '2026-12-02', until: '2026-12-16' }]);
  const now = agenda({ program: back, workouts, date: '2026-12-16' });
  assert.deepEqual(now.pending, [slot(B, program.days[1].name, '2026-12-16')], 'the workout of the day it was put aside is not missed, nor is the time away');
  // One really missed before it was put aside still waits.
  const late = resume(pause(program, '2026-12-04', workouts), '2026-12-16');
  assert.deepEqual(agenda({ program: late, workouts, date: '2026-12-16' }).pending.map(entry => [entry.date, entry.missed]), [['2026-12-02', true], ['2026-12-16', false]]);
  // Today's workout done or skipped first: the time away starts tomorrow, and that day keeps what was done.
  assert.deepEqual(pause(program, '2026-12-02', [...workouts, done(B, '2026-12-02')]).away, [{ from: '2026-12-03' }]);
  assert.deepEqual(pause(skip(program, B, '2026-12-02'), '2026-12-02', workouts).away, [{ from: '2026-12-03' }]);
  assert.deepEqual(pause(program, '2026-12-01', workouts).away, [{ from: '2026-12-02' }], 'a rest day');
  const flood = agenda({ program, workouts, date: '2026-12-16' });
  assert.equal(flood.pending.length, 7, 'without it, every date away would be missed');
  assert.deepEqual(calendar({ program: back, workouts, from: '2026-12-02', to: '2026-12-18', today: '2026-12-16' }).filter(entry => entry.dayId).map(entry => entry.date), ['2026-12-16', '2026-12-18']);
  // Away twice, and one that stayed away for no day at all.
  const twice = resume(pause(back, '2026-12-16', [...workouts, done(B, '2026-12-16')]), '2026-12-21');
  assert.deepEqual(twice.away, [{ from: '2026-12-02', until: '2026-12-16' }, { from: '2026-12-17', until: '2026-12-21' }]);
  assert.equal(resume(pause(program, '2026-12-02', workouts), '2026-12-02').away, undefined, 'swapped out and back on one day changes nothing');
  assert.deepEqual(resume(pause(program, '2026-12-02', workouts), '2026-12-02'), program);
  for (const [kind, own, did] of [['fixed weekdays', program, workouts], ['a rotation', newProgram({ ...base(), splitId: 'ppl-rolling' }), [done(newProgram({ ...base(), splitId: 'ppl-rolling' }).days[0].id, START), done(newProgram({ ...base(), splitId: 'ppl-rolling' }).days[1].id, '2026-12-01')]]]) {
    const same = resume(pause(own, '2026-12-02', did), '2026-12-02');
    const [offered, before] = [same, own].map(one => agenda({ program: one, workouts: did, date: '2026-12-02' }));
    assert.deepEqual(offered, before, `${kind}: back on the same day`);
    assert.deepEqual([offered.open.date, offered.open.missed, offered.today.status], ['2026-12-02', false, 'due'], `${kind}: today's workout is still offered`);
  }
  assert.equal(resume(program, '2026-12-16'), program, 'one that is in use is left alone');

  // A rotation stands still: it carries on with the workout it was left at.
  const rolling = newProgram({ ...base(), splitId: 'ppl-rolling' });   // 3 on, 1 off, from 2026-11-30
  const [push, pull, legs] = rolling.days.map(day => day.id);
  const did = [done(push, START)];
  const left = resume(pause(rolling, '2026-12-01', did), '2026-12-11');
  assert.deepEqual(left.away, [{ from: '2026-12-01', until: '2026-12-11' }]);
  const open = agenda({ program: left, workouts: did, date: '2026-12-11' });
  assert.deepEqual([open.open.dayId, open.pending.length, open.next.dayId], [pull, 1, legs], 'the workout still to do when it was left is today\'s');
  // With that one done first, the next one is.
  const both = [...did, done(pull, '2026-12-01')];
  const later = resume(pause(rolling, '2026-12-01', both), '2026-12-11');
  assert.deepEqual([later.away[0].from, agenda({ program: later, workouts: both, date: '2026-12-11' }).open.dayId], ['2026-12-02', legs]);
  // The same when it was skipped.
  assert.equal(pause(skip(rolling, pull, '2026-12-01'), '2026-12-01', did).away[0].from, '2026-12-02');

  // On your own schedule the next turn is the next turn.
  const own = newProgram({ ...base(), schedule: 'flexible' });
  assert.equal(pause(own, '2026-12-01', did), own);
  // One never used starts on the day it is first used, or on its own date when that is still to come.
  const unused = pause(program, '2026-12-01', [], { unstarted: true });
  assert.deepEqual(unused.away, [{ from: START }]);
  assert.deepEqual([resume(unused, '2026-12-16').startDate, resume(unused, '2026-12-16').away], ['2026-12-16', undefined]);
  assert.equal(resume(pause({ ...program, startDate: '2027-01-04' }, '2026-12-01', [], { unstarted: true }), '2026-12-16').startDate, '2027-01-04');
  // Dates that can't be read are passed over, and a program in use always has its days.
  for (const away of ['none', [null], [{ from: 'soon', until: '2026-12-16' }], [{ from: '2026-12-16', until: '2026-12-01' }], [{ from: '2026-12-01' }]]) {
    assert.deepEqual(agenda({ program: { ...program, away }, workouts, date: '2026-12-16' }), flood);
  }
  // Time away before the start moves nothing.
  assert.deepEqual(agenda({ program: { ...rolling, away: [{ from: '2026-11-01', until: '2026-11-15' }] }, date: START }), agenda({ program: rolling, date: START }));
  assert.throws(() => pause(program, 'today'), TypeError);
  assert.throws(() => resume(aside, 'today'), TypeError);
  assert.equal(pause(null, '2026-12-01'), null);
});

test('a copy of a program, and a name no other has', () => {
  let program = addExercise(newProgram({ ...base(), id: 'p1' }), 'full-body-a', SQUAT, { step: lb5 });
  program = skip(moveDay(program, 'full-body-c', 6, '2026-12-09'), 'full-body-a', START);
  const copy = duplicate(program, { id: 'p2', name: 'Mine copy', today: '2026-12-16' });
  assert.deepEqual([copy.id, copy.name, copy.startDate, copy.skipped, copy.earlier, copy.away], ['p2', 'Mine copy', '2026-12-16', [], undefined, [{ from: '2026-12-16' }]]);
  assert.deepEqual([copy.days, copy.exercises, copy.repRange], [program.days, program.exercises, program.repRange]);
  copy.days[0].exercises[0].sets = 9;
  assert.equal(program.days[0].exercises[0].sets, 3, 'changing the copy leaves the first alone');
  assert.equal(uniqueName('Upper / lower', []), 'Upper / lower');
  assert.equal(uniqueName('Upper / lower', ['upper / LOWER ', null, 'Upper / lower 2']), 'Upper / lower 3');
});

test('a program as a week to look at', () => {
  const words = program => { const { kind, cards, rest } = outline(program); return [kind, cards.map(card => [card.day.name, card.when, card.short]), rest]; };
  // Monday first, whatever order the days are kept in.
  const weekly = newProgram({ ...base(), weekdays: [0, 2, 4] });
  assert.deepEqual(outline(weekly).cards.map(card => card.when), ['Tuesday', 'Thursday', 'Sunday']);
  assert.deepEqual(outline(weekly).rest, ['Mon', 'Wed', 'Fri', 'Sat']);
  assert.deepEqual(words(newProgram({ ...base(), splitId: 'ppl-rolling' })), ['rotation', [['Push', 'Day 1', 'Day 1'], ['Pull', 'Day 2', 'Day 2'], ['Legs', 'Day 3', 'Day 3']], ['Day 4']]);
  const own = outline(newProgram({ ...base(), schedule: 'flexible' }));
  assert.deepEqual([own.kind, own.cards.map(card => card.when), own.cards[0].short, own.rest], ['flexible', ['Workout 1', 'Workout 2', 'Workout 3'], '1', []]);
});

console.log(`PASS: programs, ${passed.length} tests.`);
