// Tests for progression.js. Run: node tools/test-progression.cjs
// The cases follow "Knowledge Base/8 Intelligence/Progression Rules.md".
const assert = require('node:assert/strict');
const path = require('node:path');
const { nextTargets, asksToLower, warmupGuess, stall } = require(path.join(__dirname, '..', 'progression.js'));

const SQUAT = 'barbell-back-squat';
const plan = { repRange: [6, 8], sets: 3, step: { value: 5, unit: 'lb' } };
let day = 0;

// sets are written "weight x reps @ rir"; "w" marks a warm-up, e.g. '45x10 w'.
function parseSet(text, unit) {
  const [, weight, reps, rir, warmup] = text.match(/^([\d.]+)x(\d+)(?:@(\d))?( w)?$/);
  return {
    weight: Number(weight), unit, reps: Number(reps),
    ...(rir === undefined ? {} : { rir: Number(rir) }), ...(warmup ? { warmup: true } : {}),
  };
}

// One finished workout holding one exercise, as the logger will save it once it has warm-up marks (format 2).
// Each call is a day later than the one before.
function workout(sets, extra = {}) {
  const { unit = 'lb', id = `w${day + 1}`, date, finishedAt, exerciseId = SQUAT, ...entry } = extra;
  day++;
  const stamp = new Date(Date.UTC(2026, 0, day)).toISOString().slice(0, 10);   // a real date, however many there are
  return {
    id, format: 2, date: date ?? stamp, finishedAt: finishedAt === null ? undefined : finishedAt ?? `${date ?? stamp}T18:00:00.000Z`,
    exercises: [{ exerciseId, repRange: plan.repRange, plannedSets: 3, ...entry, sets: sets.map(set => parseSet(set, unit)) }],
  };
}

const targets = (workouts, options = {}) => nextTargets({ workouts, exerciseId: SQUAT, plan, ...options });
const numbers = result => result.targets.map(target => `${target.weight}x${target.reps}`).join(' ');
const rules = result => result.targets.map(target => target.rule).join(' ');
const test = (name, run) => { day = 0; run(); passed.push(name); };
const passed = [];

test('the worked squat example, sessions 1 to 4', () => {
  const s1 = workout(['100x8@1', '100x7@1', '100x6@0']);
  let result = targets([s1]);
  assert.equal(numbers(result), '100x8 100x8 100x6');
  assert.equal(rules(result), '3 5 4');

  const s2 = workout(['100x8@1', '100x8@0', '100x7@1']);
  result = targets([s1, s2]);
  assert.equal(numbers(result), '100x8 100x8 100x8');
  assert.equal(rules(result), '3 3 5');

  const s3 = workout(['100x8@2', '100x8@1', '100x8@0']);
  result = targets([s1, s2, s3]);
  assert.equal(numbers(result), '105x6 105x6 105x6');
  assert.equal(result.rule, 1);

  const sets4 = ['105x7@1', '105x6@0', '105x5@0'];
  result = targets([s1, s2, s3, workout(sets4)]);
  assert.equal(numbers(result), '105x7 105x6 105x5', 'no answer: every set repeats');
  assert.equal(result.rule, 2);
  assert.equal(result.lowered, false);

  result = targets([s1, s2, s3, workout(sets4, { lowerNext: false })]);
  assert.equal(numbers(result), '105x7 105x6 105x5', 'No: every set repeats');

  result = targets([s1, s2, s3, workout(sets4, { lowerNext: true })]);
  assert.equal(numbers(result), '100x6 100x6 100x6', 'Yes: one step lighter, reps at the bottom');
  assert.equal(result.lowered, true);
});

test('first time: you choose the weight, reps start at the bottom', () => {
  const result = targets([]);
  assert.equal(result.kind, 'first');
  assert.equal(result.last, null);
  assert.deepEqual(result.targets, Array(3).fill({ weight: null, unit: 'lb', reps: 6, rule: 'start' }));
  assert.equal(targets([workout(['100x8'], { exerciseId: 'leg-press' })]).kind, 'first', 'another exercise is not history');
});

test('a changed rep range: last weight, reps at the bottom of the new range', () => {
  const result = targets([workout(['100x12', '100x11', '95x10'], { repRange: [8, 12] })]);
  assert.equal(result.kind, 'new-range');
  assert.equal(numbers(result), '100x6 100x6 95x6');
  assert.equal(result.lowered, false);

  // A Yes to lowering still counts when the range changes: the weight drops a step, and the reps follow the new range.
  const lowered = targets([workout(['100x7', '100x9', '5x9'], { repRange: [8, 12], lowerNext: true })]);
  assert.equal(lowered.kind, 'new-range');
  assert.equal(numbers(lowered), '95x6 95x6 5x6', 'a set with nothing lighter keeps its weight');
  assert.equal(lowered.lowered, true);
  assert.equal(rules(lowered), 'start start start');
  const no = targets([workout(['100x7', '100x9', '100x9'], { repRange: [8, 12], lowerNext: false })]);
  assert.deepEqual([numbers(no), no.lowered], ['100x6 100x6 100x6', false]);
  const notUnder = targets([workout(['100x9', '100x9', '100x9'], { repRange: [8, 12], lowerNext: true })]);
  assert.deepEqual([numbers(notUnder), notUnder.lowered], ['100x6 100x6 100x6', false], 'a Yes counts only if a set fell under the range it was logged in');
});

test('a planned set with no match starts at the weight of the set before it', () => {
  const four = { ...plan, sets: 4 };
  let result = nextTargets({ workouts: [workout(['100x8@1', '100x7@1', '100x6@0'])], exerciseId: SQUAT, plan: four });
  assert.equal(numbers(result), '100x8 100x8 100x6 100x6');
  assert.equal(rules(result), '3 5 4 start');
  // Rule 1 is judged against the sets planned that day, so 3 of 3 at the top still goes up.
  result = nextTargets({ workouts: [workout(['100x8', '100x8', '100x8'])], exerciseId: SQUAT, plan: four });
  assert.equal(numbers(result), '105x6 105x6 105x6 105x6');
});

test('fewer sets logged than planned: rule 1 cannot fit, rule 2 still can', () => {
  let result = targets([workout(['100x8@1', '100x8@1'])]);
  assert.equal(result.rule, null);
  assert.equal(numbers(result), '100x8 100x8 100x6');
  assert.equal(rules(result), '3 3 start');
  result = targets([workout(['100x8@1', '100x5@0'], { lowerNext: true })]);
  assert.equal(numbers(result), '95x6 95x6 95x6');
});

test('warm-ups are dropped first, then extra sets are ignored', () => {
  const result = targets([workout(['45x10 w', '75x5 w', '100x8', '100x8', '100x8', '100x4', '100x3'])]);
  assert.equal(numbers(result), '105x6 105x6 105x6');
  assert.equal(targets([workout(['45x10 w'])]).kind, 'first', 'a workout with only warm-ups is not last time');
});

test('a set that was not rated counts as your usual effort', () => {
  const sets = ['100x7', '100x7', '100x7'];
  assert.equal(numbers(targets([workout(sets)])), '100x8 100x8 100x8', 'usual effort is 1 unless you change it');
  const allOut = nextTargets({ workouts: [workout(sets)], exerciseId: SQUAT, plan: { ...plan, usualEffort: 0 } });
  assert.equal(numbers(allOut), '100x7 100x7 100x7');
  assert.equal(rules(allOut), '4 4 4');
});

test('a set at or above the top is held, whatever its RIR', () => {
  const result = targets([workout(['100x10@3', '100x8@4', '100x7@4'])]);
  assert.equal(numbers(result), '100x10 100x8 100x8');
  assert.equal(rules(result), '3 3 5');
});

test('sets at different weights each move by one step', () => {
  assert.equal(numbers(targets([workout(['110x8', '100x8', '90x9'])])), '115x6 105x6 95x6');
  assert.equal(numbers(targets([workout(['110x8', '100x5', '90x8'], { lowerNext: true })])), '105x6 95x6 85x6');
});

test('units: the other unit is rounded to a whole step, the same unit is left as typed', () => {
  // 100 kg is 220.46 lb, which rounds to 220 in 5 lb steps.
  let result = targets([workout(['100x8', '100x8', '100x8'], { unit: 'kg' })]);
  assert.equal(numbers(result), '225x6 225x6 225x6');
  assert.equal(result.targets[0].unit, 'lb');
  result = targets([workout(['220.46x8', '220.46x8', '220.46x8'])]);
  assert.equal(numbers(result), '225.46x6 225.46x6 225.46x6');
  const kilos = { ...plan, step: { value: 2.5, unit: 'kg' } };
  result = nextTargets({ workouts: [workout(['225x8', '225x8', '225x8'])], exerciseId: SQUAT, plan: kilos });
  assert.equal(numbers(result), '105x6 105x6 105x6', '225 lb is 102.06 kg, which rounds to 102.5');
  assert.equal(result.targets[0].unit, 'kg');
});

test('bodyweight: nothing to add or take off', () => {
  const body = { repRange: [8, 12], sets: 3, step: null };
  const entry = { repRange: [8, 12] };
  let result = nextTargets({ workouts: [workout(['0x12', '0x12', '0x12'], entry)], exerciseId: SQUAT, plan: body });
  assert.equal(numbers(result), '0x12 0x12 0x12', 'at the top the target holds');
  assert.deepEqual(result.offers, ['add-weight', 'raise-range']);
  result = nextTargets({ workouts: [workout(['0x9@1', '0x7@0', '0x6@0'], { ...entry, lowerNext: true })], exerciseId: SQUAT, plan: body });
  assert.equal(numbers(result), '0x9 0x7 0x6', 'below the range the sets repeat');
  assert.equal(result.lowered, false);
  assert.equal(asksToLower({ sets: [{ weight: 0, unit: 'lb', reps: 6 }], plan: body }), false);
  result = nextTargets({ workouts: [workout(['10x10@1', '10x9@1', '10x9@1'], entry)], exerciseId: SQUAT, plan: body });
  assert.deepEqual(result.offers, ['set-step'], 'added weight needs a step');
  result = nextTargets({ workouts: [workout(['10x12', '10x12', '10x12'], entry)], exerciseId: SQUAT, plan: body });
  assert.equal(numbers(result), '10x12 10x12 10x12');
  assert.deepEqual(result.offers, ['set-step'], 'at the top with added weight, only a step is missing');
});

test('the weight never goes below one step, and the question is not asked there', () => {
  const logged = sets => sets.map(set => parseSet(set, 'lb'));
  const result = targets([workout(['10x5', '5x5', '5x5'], { lowerNext: true })]);
  assert.equal(numbers(result), '5x6 5x6 5x6');
  assert.equal(numbers(targets([workout(['10x5', '0x5', '7.5x5'], { lowerNext: true })])), '5x6 0x6 7.5x6',
    'a set under two steps has nothing lighter: it is not moved up, and never dropped by half a step');
  const under = targets([workout(['7.5x5', '7.5x5', '7.5x5'], { lowerNext: true })]);
  assert.equal(numbers(under), '7.5x5 7.5x5 7.5x5', 'under two steps a Yes changes nothing: every set repeats');
  assert.equal(under.lowered, false);
  assert.equal(asksToLower({ sets: logged(['7.5x5', '7.5x5', '7.5x5']), plan }), false, 'under two steps there is nothing lighter');
  const odd = targets([workout(['9.98x5', '9.98x5', '9.98x5'], { lowerNext: true })]);
  assert.equal(numbers(odd), '9.98x5 9.98x5 9.98x5', 'a full step off 9.98 would leave less than a step, so nothing drops');
  assert.equal(odd.lowered, false);
  assert.equal(asksToLower({ sets: logged(['9.98x5', '9.98x5', '9.98x5']), plan }), false);
  // Today's plan has 2 sets. Only the third set of last time could have dropped, so nothing was lowered.
  const two = nextTargets({ workouts: [workout(['5x5', '5x8', '10x8'], { lowerNext: true })], exerciseId: SQUAT, plan: { ...plan, sets: 2 } });
  assert.equal(numbers(two), '5x5 5x8');
  assert.equal(two.lowered, false);
  assert.equal(asksToLower({ sets: logged(['5x5', '5x5', '5x5']), plan }), false);
  assert.equal(numbers(targets([workout(['5x5', '5x5', '5x5'], { lowerNext: true })])), '5x5 5x5 5x5');
  assert.equal(asksToLower({ sets: logged(['100x7', '100x6', '100x5']), plan }), true);
  assert.equal(asksToLower({ sets: logged(['100x7', '100x6', '100x6']), plan }), false, 'no set under the range');
  assert.equal(asksToLower({ sets: logged(['45x3 w', '100x7', '100x6', '100x6', '100x2']), plan }), false, 'warm-ups and extra sets do not count');
});

test('last time is the workout finished most recently', () => {
  const early = workout(['100x7@1', '100x7@1', '100x7@1'], { date: '2026-03-02', finishedAt: '2026-03-02T15:00:00.000Z' });
  const late = workout(['110x7@0', '110x7@0', '110x7@0'], { date: '2026-03-02', finishedAt: '2026-03-02T21:00:00.000Z' });
  assert.equal(targets([late, early]).last.workoutId, late.id, 'two on one date');
  const startedFirst = workout(['120x7@0', '120x7@0', '120x7@0'], { date: '2026-03-01', finishedAt: '2026-03-04T10:00:00.000Z' });
  assert.equal(targets([startedFirst, early, late]).last.workoutId, startedFirst.id, 'started earlier, finished later');
  const older = workout(['90x7', '90x7', '90x7'], { date: '2026-03-02', finishedAt: null });
  const newer = workout(['95x7', '95x7', '95x7'], { date: '2026-03-02', finishedAt: null });
  assert.equal(targets([older, newer]).last.workoutId, newer.id, 'no finish times: the one saved later');
  assert.equal(targets([older, newer, early]).last.workoutId, early.id, 'a timed workout beats an untimed one that day');
  const laterDate = workout(['85x7', '85x7', '85x7'], { date: '2026-03-05', finishedAt: null });
  const earlierDate = workout(['80x7', '80x7', '80x7'], { date: '2026-03-03', finishedAt: null });
  assert.equal(targets([laterDate, earlierDate]).last.workoutId, laterDate.id, 'no finish times: the later date, whatever the saved order');
  // A workout finished at local midnight exactly shares its instant with an untimed workout of that date. The timed one is later.
  const atMidnight = workout(['75x7', '75x7', '75x7'], { date: '2026-03-06', finishedAt: new Date(2026, 2, 6).toISOString() });
  const sameDate = workout(['70x7', '70x7', '70x7'], { date: '2026-03-06', finishedAt: null });
  assert.equal(targets([atMidnight, sameDate]).last.workoutId, atMidnight.id, 'timed beats untimed even at the same instant');
});

test('a workout that was set aside is skipped', () => {
  const normal = workout(['100x8', '100x8', '100x7']);
  const mistyped = workout(['60x15', '60x15', '60x15']);
  assert.equal(numbers(targets([normal, mistyped])), '65x6 65x6 65x6');
  assert.equal(numbers(targets([normal, mistyped], { setAside: [mistyped.id] })), '100x8 100x8 100x8');
});

test('workouts saved before programs existed still count', () => {
  const old = { id: 'old', date: '2025-12-30', exercises: [{ exerciseId: SQUAT, sets: [
    { weight: 100, unit: 'lb', reps: 8 }, { weight: 100, unit: 'lb', reps: 8 }, { weight: 100, unit: 'lb', reps: 8 },
    { weight: 100, unit: 'lb', reps: 5 },
  ] }] };
  const result = targets([old]);
  assert.equal(result.kind, 'rules', 'no saved range counts as the current range');
  assert.equal(numbers(result), '105x6 105x6 105x6', 'no saved set count counts as the current one');
});

test('stall: three flat sessions in a row', () => {
  const same = () => workout(['105x7@0', '105x6@0', '105x6@0']);
  const first = workout(['100x8', '100x8', '100x8']);
  const count = workouts => stall({ workouts, exerciseId: SQUAT, plan });
  assert.equal(count([]).flat, 0);
  assert.equal(count([]).backoff, null);
  assert.equal(count([first, same()]).flat, 0, 'a change of weight starts the count again');
  assert.equal(count([first, same(), same(), same()]).flat, 2);
  assert.equal(count([first, same(), same(), same()]).stalled, false);
  const stuck = [first, same(), same(), same(), same()];
  assert.equal(count(stuck).flat, 3);
  assert.equal(count(stuck).stalled, true);
  assert.deepEqual(count(stuck).backoff.map(set => `${set.weight}x${set.reps}`), ['95x7', '95x6', '95x6']);
  assert.equal(stall({ workouts: stuck, exerciseId: SQUAT, plan, resetAfter: stuck[3].id }).flat, 1, 'a dismissed suggestion starts the count again');
  assert.equal(stall({ workouts: stuck, exerciseId: SQUAT, plan, resetAfter: stuck[4].id }).flat, 0);
});

test('stall: what is and is not flat', () => {
  const count = workouts => stall({ workouts, exerciseId: SQUAT, plan }).flat;
  const base = ['105x7', '105x6', '105x6'];
  assert.equal(count([workout(base), workout(['105x7', '105x7', '105x6'])]), 0, 'a rep gained');
  assert.equal(count([workout(base), workout(['105x7', '105x6', '105x5'])]), 1, 'a rep lost is still flat');
  assert.equal(count([workout(['105x8', '105x8', '105x8']), workout(['105x8', '105x8', '105x8'])]), 0, 'every set at the top is never flat');
  assert.equal(count([workout(base, { repRange: [8, 12] }), workout(base)]), 0, 'a change of range');
  assert.equal(count([workout(base, { repRange: [8, 12] }), workout(base, { repRange: [8, 12] })]), 0, 'the range is no longer the plan\'s');
});

test('back-off: closest whole steps to 10%, a tie goes to the smaller drop', () => {
  const backoff = (sets, extra) => stall({ workouts: [workout(sets, extra)], exerciseId: SQUAT, plan }).backoff;
  assert.deepEqual(backoff(['225x7', '185x7', '95x7']).map(set => set.weight), [205, 165, 85]);
  assert.deepEqual(backoff(['100x4', '100x7', '100x9']).map(set => set.reps), [6, 7, 9], 'reps are raised to the bottom of the range');
  assert.equal(backoff(['5x7', '5x7', '5x7']), null, 'not offered under two steps');
  assert.deepEqual(backoff(['10x7', '10x7', '10x7']).map(set => set.weight), [5, 5, 5], 'at least one step');
});

test('what the result says about last time', () => {
  const last = extra => targets([workout(['105x7', '105x6', '105x5'], extra)]).last;
  assert.equal(last({}).lowerNext, null, 'not answered');
  assert.equal(last({ lowerNext: false }).lowerNext, false);
  assert.equal(last({ lowerNext: true }).lowerNext, true);
  assert.equal(last({ lowerNext: 'yes' }).lowerNext, null, 'anything but true or false is no answer');
  assert.equal(last({ finishedAt: '2026-02-03T10:00:00.000Z' }).time, Date.parse('2026-02-03T10:00:00.000Z'));
});

test('stored data that is slightly off', () => {
  // Storage passes extra fields through untouched, so the warm-up mark is checked strictly.
  const entry = { exerciseId: SQUAT, repRange: [6, 8], plannedSets: 3, sets: [
    { weight: 100, unit: 'lb', reps: 8, warmup: 'false' }, { weight: 100, unit: 'lb', reps: 7, rir: 9 }, { weight: 100, unit: 'lb', reps: 7 },
  ] };
  const odd = { id: 'odd', date: '2026-01-05', exercises: [entry] };
  assert.equal(numbers(targets([odd])), '100x8 100x8 100x8', 'only warmup: true is a warm-up');
  const allOut = nextTargets({ workouts: [odd], exerciseId: SQUAT, plan: { ...plan, usualEffort: 0 } });
  assert.equal(rules(allOut), '3 4 4', 'a rating outside 0 to 4 counts as not rated');
  // The logger keeps an exercise to one entry per workout, but storage would hold two.
  const twice = { id: 'twice', date: '2026-01-06', exercises: [
    { exerciseId: SQUAT, sets: [{ weight: 45, unit: 'lb', reps: 10, warmup: true }] },
    { exerciseId: SQUAT, sets: [{ weight: 100, unit: 'lb', reps: 7, rir: 0 }] },
  ] };
  assert.equal(numbers(targets([twice])), '100x7 100x6 100x6', 'the first entry with a working set counts');
  // Storage accepts any finite weight from 0 up and any whole number of reps above 0, as long as weight times reps is finite.
  const normal = workout(['100x7@1', '100x7@1', '100x7@1']);
  const absurd = workout(['100x8', '100x8', '100x8']);
  absurd.exercises[0].sets[1].weight = 1e307;
  assert.equal(targets([absurd]).kind, 'first', 'a session with a weight nobody lifts is not built on');
  assert.equal(targets([normal, absurd]).last.workoutId, normal.id);
  assert.equal(stall({ workouts: [normal, absurd], exerciseId: SQUAT, plan }).backoff[0].weight, 90);
  const endless = workout(['100x8', '100x8', '100x8']);
  endless.exercises[0].sets[0].reps = 1e6;
  assert.equal(targets([normal, endless]).last.workoutId, normal.id, 'the same for a rep count nobody does');
  // The question and the targets agree: nothing is asked about sets the rules won't build on.
  const short = { weight: 100, unit: 'lb', reps: 5 };
  assert.equal(asksToLower({ sets: [short, short, short], plan }), true);
  assert.equal(asksToLower({ sets: [{ ...short, weight: 1e307 }, short, short], plan }), false);
  assert.equal(asksToLower({ sets: [{ weight: 60000, unit: 'kg', reps: 5 }, short, short], plan }), false, 'over the limit once in pounds');
  // A saved set count no plan could have is not used. Here it would let a fourth, extra set trigger the lowering.
  const extraSet = workout(['100x8', '100x8', '100x8', '100x5'], { plannedSets: 21, lowerNext: true });
  assert.equal(numbers(targets([extraSet])), '105x6 105x6 105x6');
  assert.equal(asksToLower({ sets: extraSet.exercises[0].sets, plan }), false);
  // 60,000 kg is under the limit as logged and over it in pounds, so it is not believed in a pound plan.
  const heavyKilos = workout(['60000x8', '60000x8', '60000x8'], { unit: 'kg' });
  assert.equal(targets([normal, heavyKilos]).last.workoutId, normal.id);
  const kiloPlan = { ...plan, step: { value: 2.5, unit: 'kg' } };
  assert.equal(targets([heavyKilos], { plan: kiloPlan }).last.workoutId, heavyKilos.id, 'in a kilogram plan it is');
  // 150,000 lb is over the limit as logged, whatever it comes to in kilograms.
  const heavyPounds = workout(['150000x8', '150000x8', '150000x8']);
  // Confirmed, so it is the limit that passes it over here and not the typo question.
  assert.equal(targets([normal, heavyPounds], { plan: kiloPlan, confirmed: [heavyPounds.id] }).last.workoutId, normal.id);
  assert.equal(targets([normal, heavyKilos], { confirmed: [heavyKilos.id] }).last.workoutId, normal.id);
  // At the limit there is nowhere to go up to. The set holds, so the next session can still be built on.
  assert.equal(numbers(targets([workout(['100000x8', '100000x8', '99995x8'])])), '100000x8 100000x8 100000x6');
  assert.equal(numbers(targets([workout(['99998x8', '99998x8', '99998x8'])])), '99998x8 99998x8 99998x8', 'a step up would pass the limit');
  const atLimit = workout(['100000x8', '100000x8', '100000x6']);
  assert.equal(targets([normal, atLimit], { confirmed: [atLimit.id] }).last.workoutId, atLimit.id, 'a session logged at those targets is built on');
  const kilos = { ...plan, step: { value: 2.5, unit: 'kg' } };
  const tiny = nextTargets({ workouts: [workout(['1x7@0', '1x7@0', '1x7@0'])], exerciseId: SQUAT, plan: kilos });
  assert.equal(numbers(tiny), '2.5x7 2.5x7 2.5x7', 'a real weight never converts to nothing');
  assert.throws(() => nextTargets({ workouts: [], exerciseId: SQUAT, plan: { ...plan, step: { value: 0.0001, unit: 'lb' } } }), TypeError);
});

test('no step: units are kept, and a step is asked for', () => {
  const body = { repRange: [8, 12], sets: 3, step: null };
  const mixed = { id: 'mixed', date: '2026-01-05', exercises: [{ exerciseId: SQUAT, repRange: [8, 12], plannedSets: 3, sets: [
    { weight: 10, unit: 'lb', reps: 9, rir: 1 }, { weight: 5, unit: 'kg', reps: 9, rir: 1 },
  ] }] };
  let result = nextTargets({ workouts: [mixed], exerciseId: SQUAT, plan: body });
  assert.deepEqual(result.targets.map(target => `${target.weight}${target.unit}x${target.reps}`), ['10lbx10', '5kgx10', '5kgx8'],
    'a set with no match copies the weight and the unit of the set before it');
  result = nextTargets({ workouts: [mixed], exerciseId: SQUAT, plan: { ...body, repRange: [10, 15] } });
  assert.equal(result.kind, 'new-range');
  assert.deepEqual(result.offers, ['set-step'], 'a changed range still asks for the step');
  const added = workout(['0x8', '0x8', '10x8']);
  result = nextTargets({ workouts: [added], exerciseId: SQUAT, plan: { repRange: [6, 8], sets: 2, step: null } });
  assert.deepEqual(result.offers, ['set-step'], 'added weight on a set that is not planned today still asks for the step');
});

test('one chain per exercise, whatever the day or the gap', () => {
  const pushA = workout(['100x7@1', '100x7@1', '100x7@1'], { date: '2026-02-01' });
  pushA.programDayId = 'push-a';
  const upper = workout(['100x8@1', '100x7@0', '100x7@1'], { date: '2026-02-03' });
  upper.programDayId = 'upper';
  assert.equal(targets([pushA, upper]).last.workoutId, upper.id, 'the same exercise on two days is one chain');
  const warmupOnly = workout(['45x10 w', '45x10 w'], { date: '2026-02-05' });
  assert.equal(targets([pushA, upper, warmupOnly]).last.workoutId, upper.id, 'a newer workout with only warm-ups is skipped');
  const longAgo = workout(['100x7@1', '100x7@1', '100x7@1'], { date: '2025-06-01' });
  assert.equal(numbers(targets([longAgo])), '100x8 100x8 100x8', 'with no date given, the break check does not run');
  const other = workout(['200x9@1', '200x9@1', '200x9@1'], { exerciseId: 'leg-press', repRange: [8, 12], date: '2026-02-07' });
  const swapped = nextTargets({ workouts: [pushA, other], exerciseId: 'leg-press', plan: { ...plan, repRange: [8, 12] } });
  assert.equal(numbers(swapped), '200x10 200x10 200x10', 'an exercise swapped in uses its own history');
});

test('stall: sets, units and resets', () => {
  const count = (workouts, extra = {}) => stall({ workouts, exerciseId: SQUAT, plan, ...extra }).flat;
  assert.equal(count([workout(['105x7']), workout(['105x7', '110x5'])]), 0, 'an extra set is a gain, so not flat');
  assert.equal(count([workout(['105x7', '105x6', '105x6']), workout(['105x7', '105x6'])]), 1, 'a skipped set gains nothing');
  assert.equal(count([workout(['185x7', '185x7', '185x7']), workout(['185.05x7', '185.05x7', '185.05x7'])]), 1, 'inside the tolerance');
  assert.equal(count([workout(['100x7', '100x7', '100x7']), workout(['100.05x7', '100.05x7', '100.05x7'])]), 1, 'the same at any weight');
  assert.equal(count([workout(['100x7', '100x7', '100x7']), workout(['100.051x7', '100.051x7', '100.051x7'])]), 0, 'just outside the tolerance');
  const body = { repRange: [6, 8], sets: 3, step: null };
  const pounds = workout(['10x7', '10x7', '10x7']);
  const kilos = workout(['10x7', '10x7', '10x7'], { unit: 'kg' });
  assert.equal(stall({ workouts: [pounds, kilos], exerciseId: SQUAT, plan: body }).flat, 0, 'with no step, 10 lb and 10 kg are not the same weight');
  const noWeight = unit => workout(['0x7', '0x7', '0x7'], { unit });
  assert.equal(stall({ workouts: [noWeight('lb'), noWeight('kg')], exerciseId: SQUAT, plan: body }).flat, 1, 'no weight is the same in lb and kg');
  assert.equal(stall({ workouts: [workout(['9.98x7', '9.98x7', '9.98x7'])], exerciseId: SQUAT, plan }).backoff, null,
    'no back-off when a full step would leave less than a step');
  const same = () => workout(['105x7@0', '105x6@0', '105x6@0']);
  const stuck = [same(), same(), same(), same(), same()];
  assert.equal(count(stuck), 4);
  assert.equal(count(stuck, { resetAfter: stuck[2].id }), 2);
  assert.equal(count(stuck, { resetAfter: stuck[2].id, setAside: [stuck[2].id] }), 2, 'setting the reset workout aside does not bring the stall back');
  const four = stall({ workouts: stuck, exerciseId: SQUAT, plan: { ...plan, sets: 4 } }).backoff;
  assert.deepEqual(four.map(set => `${set.weight}x${set.reps}`), ['95x7', '95x6', '95x6', '95x6'], 'a back-off covers today\'s planned sets');
  const two = stall({ workouts: stuck, exerciseId: SQUAT, plan: { ...plan, sets: 2 } }).backoff;
  assert.equal(two.length, 2);
});

test('back from a break: repeat, lighter, start again', () => {
  // The squat from the note: 205 x 8, 7, 7 in 5 lb steps, last trained on 1 March.
  const squat = () => [workout(['205x8@1', '205x7@1', '205x7@1'], { date: '2026-03-01' })];
  const on = today => targets(squat(), { today });
  let result = on('2026-03-14');
  assert.equal(result.break, null, '13 days away is not a break');
  assert.deepEqual([result.kind, numbers(result)], ['rules', '205x8 205x8 205x8']);

  result = on('2026-03-15');
  assert.deepEqual(result.break, { days: 14, band: '14-20', outcome: 'repeat' });
  assert.deepEqual([result.kind, result.rule, numbers(result), rules(result)], ['break', null, '205x8 205x7 205x7', 'break break break'],
    'two weeks: last time again, with no progress asked');
  assert.deepEqual(on('2026-03-21').break, { days: 20, band: '14-20', outcome: 'repeat' });

  result = on('2026-03-22');
  assert.deepEqual(result.break, { days: 21, band: '21-41', outcome: 'lighter' });
  assert.equal(numbers(result), '185x8 185x7 185x7', 'three weeks: about 10% lighter in whole steps, with the same reps');
  assert.equal(numbers(on('2026-03-31')), '185x8 185x7 185x7', 'the 30 days of the note');
  assert.deepEqual(on('2026-04-11').break, { days: 41, band: '21-41', outcome: 'lighter' });

  result = on('2026-04-12');
  assert.deepEqual(result.break, { days: 42, band: '42+', outcome: 'restart' });
  assert.deepEqual(result.targets, Array(3).fill({ weight: null, unit: 'lb', reps: 6, rule: 'break' }), 'six weeks: you pick the weight again');
  assert.deepEqual(result.last.sets.map(set => `${set.weight}x${set.reps}`), ['205x8', '205x7', '205x7'], 'last time is still handed over, to show');
  assert.equal(result.lowered, false);

  assert.equal(targets(squat()).break, null, 'with no date given the check does not run');
  assert.equal(targets(squat(), { today: null }).break, null);
  assert.equal(targets([], { today: '2026-03-31' }).kind, 'first', 'nothing to come back to');
  for (const bad of ['31 March', '2026-02-30', 20260331, '']) assert.throws(() => on(bad), TypeError);
});

test('back from a break: your Yes still counts, and reps stay as they were', () => {
  const short = extra => [workout(['105x7', '105x6', '105x5'], { date: '2026-03-01', ...extra })];
  const after = (workouts, today, options = {}) => targets(workouts, { today, ...options });
  const told = result => [numbers(result), result.lowered, result.break.outcome];
  // Two weeks away.
  assert.deepEqual(told(after(short({ lowerNext: true }), '2026-03-16')), ['100x7 100x6 100x5', true, 'lighter'],
    'a Yes takes its step off, and the reps stay as they were, even under the range');
  assert.deepEqual(told(after(short({ lowerNext: false }), '2026-03-16')), ['105x7 105x6 105x5', false, 'repeat']);
  assert.deepEqual(told(after(short({}), '2026-03-16')), ['105x7 105x6 105x5', false, 'repeat']);
  // Three weeks away: the back-off is at least a step, so it already covers a Yes.
  assert.deepEqual(told(after(short({ lowerNext: true }), '2026-03-25')), ['95x7 95x6 95x5', false, 'lighter']);
  assert.deepEqual(told(after(short({ lowerNext: false }), '2026-03-25')), ['95x7 95x6 95x5', false, 'lighter'], 'lighter even after a No');

  // No back-off is possible under two steps, or with no step. Last time is repeated.
  const light = [workout(['7.5x7', '7.5x7', '7.5x7'], { date: '2026-03-01' })];
  assert.deepEqual(told(after(light, '2026-03-25')), ['7.5x7 7.5x7 7.5x7', false, 'repeat']);
  const body = { repRange: [8, 12], sets: 3, step: null };
  const pullUps = [workout(['0x12', '0x12', '0x12'], { date: '2026-03-01', repRange: [8, 12] })];
  const hanging = after(pullUps, '2026-03-25', { plan: body });
  assert.deepEqual(told(hanging), ['0x12 0x12 0x12', false, 'repeat']);
  assert.deepEqual(hanging.offers, [], 'after a break nothing more is offered');
  const weighted = [workout(['10x9', '10x9', '10x9'], { date: '2026-03-01', repRange: [8, 12] })];
  assert.deepEqual(after(weighted, '2026-03-25', { plan: body }).offers, ['set-step'], 'a missing step is still asked for');
  // A back-off needs every set to have something lighter. A Yes still lowers the sets that can go lighter.
  const mixed = extra => [workout(['10x5', '5x5', '5x5'], { date: '2026-03-01', ...extra })];
  assert.deepEqual(told(after(mixed({}), '2026-03-25')), ['10x5 5x5 5x5', false, 'repeat']);
  assert.deepEqual(told(after(mixed({ lowerNext: true }), '2026-03-25')), ['5x5 5x5 5x5', true, 'lighter']);

  // The rep range changed as well: the break decides the weight, and reps start at the bottom of the new range.
  const ranged = extra => [workout(['100x12', '100x11', '100x7'], { date: '2026-03-01', repRange: [8, 12], ...extra })];
  assert.deepEqual(told(after(ranged({}), '2026-03-16')), ['100x6 100x6 100x6', false, 'repeat']);
  assert.deepEqual(told(after(ranged({ lowerNext: true }), '2026-03-16')), ['95x6 95x6 95x6', true, 'lighter']);
  assert.deepEqual(told(after(ranged({}), '2026-03-25')), ['90x6 90x6 90x6', false, 'lighter']);
  assert.equal(after(ranged({}), '2026-03-25').kind, 'break');
  // A planned set with no match starts at the weight of the set before it, at the bottom of the range.
  assert.deepEqual(told(after(ranged({ lowerNext: true }), '2026-03-25')), ['90x6 90x6 90x6', false, 'lighter'], 'a back-off, a Yes and a new range together');
  // Each set backs off from its own weight, and only today's planned sets are judged.
  const uneven = [workout(['105x7', '65x5', '65x5'], { date: '2026-03-01' })];
  assert.equal(numbers(after(uneven, '2026-03-25')), '95x7 60x5 60x5');
  const lightTail = [workout(['100x7', '5x7', '5x7'], { date: '2026-03-01' })];
  assert.deepEqual(told(after(lightTail, '2026-03-25')), ['100x7 5x7 5x7', false, 'repeat']);
  assert.equal(numbers(after(lightTail, '2026-03-25', { plan: { ...plan, sets: 1 } })), '90x7', 'a set that is not planned today does not stop a back-off');
  const four = after(short({}), '2026-03-25', { plan: { ...plan, sets: 4 } });
  assert.deepEqual([numbers(four), rules(four)], ['95x7 95x6 95x5 95x6', 'break break break start']);
  const two = after(mixed({ lowerNext: true }), '2026-03-25', { plan: { ...plan, sets: 2 } });
  assert.equal(numbers(two), '5x5 5x5', 'only today\'s planned sets');
});

test('back from a break: the days count from the last day you trained the exercise', () => {
  const sets = ['100x7@1', '100x7@1', '100x7@1'];
  const old = workout(sets, { date: '2026-03-01' });
  const days = (workouts, options = {}) => targets(workouts, { today: '2026-03-25', ...options }).break?.days ?? null;
  assert.equal(days([old]), 24);
  // A session that isn't built on was still a day you trained.
  const odd = workout(['300x7', '300x7', '300x7'], { date: '2026-03-20' });
  const waiting = targets([old, odd], { today: '2026-03-25' });
  assert.deepEqual([waiting.break, waiting.typo.workoutId, waiting.last.workoutId], [null, odd.id, old.id], 'one waiting on the typo question');
  const later = targets([old, odd], { today: '2026-04-05' });
  assert.deepEqual([later.break, later.typo.workoutId, later.last.workoutId, numbers(later)],
    [{ days: 16, band: '14-20', outcome: 'repeat' }, odd.id, old.id, '100x7 100x7 100x7'], 'the break check still runs while the question waits');
  assert.equal(days([old, odd], { setAside: [odd.id] }), null, 'one set aside');
  // With no session to build on there is nothing to come back to: it reads as a first time.
  const alone = targets([old], { today: '2026-04-13', setAside: [old.id] });
  assert.deepEqual([alone.kind, alone.break], ['first', null]);
  assert.equal(days([odd, old], { setAside: [odd.id] }), null, 'whatever order they were saved in');
  const absurd = workout(['100x7', '100x7', '100x7'], { date: '2026-03-20' });
  absurd.exercises[0].sets[0].weight = 1e307;
  assert.equal(days([old, absurd]), null, 'one holding a number nobody lifts');
  // These are not days you trained it.
  assert.equal(days([old, workout(['45x10 w', '45x10 w'], { date: '2026-03-20' })]), 24, 'only warm-ups');
  assert.equal(days([old, workout(sets, { date: '2026-03-20', exerciseId: 'leg-press' })]), 24, 'another exercise');
  assert.equal(days([old, { id: 'empty', date: '2026-03-20', exercises: [{ exerciseId: SQUAT, sets: [] }] }]), 24, 'no sets');
  // A workout belongs to the date it was started on, whenever it was finished.
  const overnight = workout(sets, { date: '2026-03-11', finishedAt: '2026-03-12T07:30:00.000Z' });
  assert.equal(days([overnight]), 14);
  assert.equal(days([workout(sets, { date: '2026-03-11', finishedAt: null })]), 14, 'no finish time');
  assert.equal(days([workout(sets, { date: '2026-04-02' })]), null, 'a workout dated after today is no break');
  // A clock change between the two dates never adds or drops a day. In the United States the clocks went forward on 2026-03-08.
  assert.equal(targets([workout(sets, { date: '2026-03-07' })], { today: '2026-03-21' }).break.days, 14);
});

test('the typo question: a weight far from the sessions before it is asked about first', () => {
  const usual = (weight = 270) => workout([`${weight}x7@1`, `${weight}x7@1`, `${weight}x7@1`]);
  const before = [usual(265), usual()];
  const typo = workout(['720x7', '270x7', '270x7']);
  let result = targets([...before, typo]);
  assert.deepEqual(result.typo, { workoutId: typo.id, set: 0, weight: 720, unit: 'lb', before: { weight: 270, unit: 'lb' } });
  assert.equal(result.last.workoutId, before[1].id, 'until you answer, the targets build from the session before');
  assert.equal(numbers(result), '270x8 270x8 270x8');
  result = targets([...before, typo], { confirmed: [typo.id] });
  assert.deepEqual([result.typo, result.last.workoutId], [null, typo.id], 'Yes, it is right: it is built on');
  result = targets([...before, typo], { setAside: [typo.id] });
  assert.deepEqual([result.typo, result.last.workoutId], [null, before[1].id], 'No: it is set aside for good');
  assert.equal(targets([...before, typo], { confirmed: [before[1].id] }).typo.workoutId, typo.id, 'an answer about another workout is not this one\'s');

  // Since 2026-11-28: more than 25% above the heaviest AND more than three steps (15 lb) above it, or at or under
  // half the lightest. At 270 lb the share decides (337.5), at 40 lb the steps do (55).
  const after = (sets, extra) => targets([usual(), workout(sets, extra)]).typo;
  assert.equal(after(['540x7', '540x7', '540x7']).weight, 540, 'exactly double is asked');
  assert.equal(after(['337.5x7', '270x7', '270x7']), null, 'exactly 25% more is not');
  assert.equal(after(['340x7', '270x7', '270x7']).weight, 340);
  assert.equal(after(['135x7', '135x7', '135x7']).weight, 135, 'exactly half is asked');
  assert.equal(after(['140x7', '270x7', '270x7']), null, 'a little over half is not');
  const light = (sets) => targets([usual(40), workout(sets)]).typo;
  assert.equal(light(['55x7', '40x7', '40x7']), null, 'three steps up on a light weight is not asked, though it is 37% more');
  assert.equal(light(['60x7', '40x7', '40x7']).weight, 60, 'four steps and 50% more is');
  assert.deepEqual(after(['270x7', '270x7', '600x7']).set, 2, 'any counted set can be the odd one');
  assert.equal(after(['270x7', '270x7', '270x7', '900x7']), null, 'a set beyond the plan is not looked at');
  assert.equal(targets([workout(['720x7', '720x7', '720x7'])]).typo, null, 'with nothing before it there is nothing to compare');
  assert.equal(targets([workout(['270x7']), workout(['270x7', '270x7', '900x7'])]).typo, null, 'a set with no earlier set to compare');

  // Weights are compared in the step's unit, and shown as they were typed.
  assert.equal(after(['122.5x7', '122.5x7', '122.5x7'], { unit: 'kg' }), null, '122.5 kg is 270 lb');
  const kilos = after(['270x7', '270x7', '270x7'], { unit: 'kg' });
  assert.deepEqual([kilos.weight, kilos.unit, kilos.before], [270, 'kg', { weight: 270, unit: 'lb' }], '270 typed into a kilogram field');
  const inKilos = workout(['122.5x7', '122.5x7', '122.5x7'], { unit: 'kg' });
  const beforeInKilos = targets([inKilos, workout(['720x7', '270x7', '270x7'])]).typo;
  assert.deepEqual([beforeInKilos.weight, beforeInKilos.before], [720, { weight: 122.5, unit: 'kg' }]);

  // The three sessions before it are looked at: the heaviest for "too heavy", the lightest for "too light".
  assert.equal(targets([usual(300), usual(280), usual(260), usual(370)]).typo, null, '370 is under 25% above the 300 three sessions back');
  assert.equal(targets([usual(100), usual(110), usual(120), usual(55)]).typo, null, '55 is over half the 100 three sessions back');
  assert.equal(targets([usual(100), usual(110), usual(120), usual(120), usual(120), usual(55)]).typo.weight, 55, 'a fourth session back is not looked at');

  // A question you never answered keeps its session out for good. It is never built on,
  // and it never makes a later honest session look odd.
  const first = usual();
  const unanswered = workout(['720x7', '720x7', '720x7']);
  const honest = usual(275);
  result = targets([first, unanswered, honest]);
  assert.deepEqual([result.typo, result.last.workoutId], [null, honest.id]);
  // The session after it is compared with the sessions before it, set by set.
  const two = { ...plan, sets: 2 };
  const on = (date, sets) => workout(sets, { date, plannedSets: 2 });
  const march = [on('2026-03-01', ['100x7', '100x7']), on('2026-03-02', ['100x7']), on('2026-03-03', ['100x7'])];
  const slip = on('2026-03-04', ['100x7', '300x7']);
  assert.deepEqual(targets([...march, slip], { plan: two }).typo, { workoutId: slip.id, set: 1, weight: 300, unit: 'lb', before: { weight: 100, unit: 'lb' } });
  const back = on('2026-03-05', ['100x7', '100x7']);
  result = targets([...march, slip, back], { plan: two, today: '2026-03-26' });
  assert.deepEqual([result.typo, result.last.workoutId, numbers(result)], [null, back.id, '90x7 90x7'], 'three weeks later the back-off comes from the honest session');
  result = targets([...march, slip, back], { plan: two, confirmed: [slip.id] });
  assert.equal(result.typo.workoutId, back.id, 'say the 300 was right, and the 100 after it is the odd one');
  // More sessions at the same odd weight don't vouch for each other. Your Yes to one admits that one only.
  const chain = [usual(100), usual(300), usual(300), usual(300)];
  result = targets(chain.slice(0, 3));
  assert.deepEqual([result.typo.workoutId, result.last.workoutId], [chain[2].id, chain[0].id]);
  result = targets(chain, { confirmed: [chain[2].id] });
  assert.deepEqual([result.typo, result.last.workoutId], [null, chain[3].id]);
  assert.equal(stall({ workouts: chain, exerciseId: SQUAT, plan, confirmed: [chain[2].id] }).flat, 1, 'the unanswered one before it is still out');
  // The question shows the weight it was measured against, which is not always the session just before.
  assert.deepEqual(targets([usual(300), usual(200), usual(140), usual(610)]).typo.before, { weight: 300, unit: 'lb' });
  assert.deepEqual(targets([usual(100), usual(110), usual(120), usual(45)]).typo.before, { weight: 100, unit: 'lb' });
  // Of equal weights, the newest, as it was typed.
  const tied = () => [usual(), workout(['122.5x7', '122.5x7', '122.5x7'], { unit: 'kg' })];
  assert.deepEqual(targets([...tied(), usual(720)]).typo.before, { weight: 122.5, unit: 'kg' });
  assert.deepEqual(targets([...tied(), usual(100)]).typo.before, { weight: 122.5, unit: 'kg' });

  // The cases traced in the coach review of 2026-11-28, which the old limits let through.
  const three = (weight, reps) => reps.map(r => `${weight}x${r}@1`);
  let traced = targets([workout(three(225, [8, 8, 8])), workout(['315x8@1', '225x8@1', '225x8@1'])]);
  assert.deepEqual([traced.typo.weight, traced.typo.before.weight, traced.typo.set], [315, 225, 0], '315 typed for 225 is asked about');
  assert.equal(numbers(traced), '230x6 230x6 230x6', 'and the targets build on the 225 session, not on 320');
  const press = { repRange: [8, 12], sets: 3, step: { value: 10, unit: 'lb' } };
  const pressed = (weight, extra = {}) => workout(three(weight, [10, 10, 9]), { repRange: [8, 12], ...extra });
  traced = targets([pressed(180), pressed(180), pressed(180), pressed(360)], { plan: press });
  assert.deepEqual([traced.typo.weight, traced.typo.before.weight], [360, 180], 'both sides after one side, exactly double, is asked');
  traced = targets([pressed(360), pressed(180)], { plan: press });
  assert.deepEqual([traced.typo.weight, traced.typo.before.weight], [180, 360], 'one side after both sides, exactly half, is asked');
  // Another machine at two thirds of the usual weight is not asked about. You chose not to mark sessions as
  // different equipment (2026-11-28), so it counts like any other session.
  assert.equal(targets([pressed(400), pressed(270)], { plan: press }).typo, null);

  // Ordinary progress is never asked about.
  const quiet = (plan2, before, now, extra = {}) => targets([workout(before, extra), workout(now, extra)], { plan: plan2 }).typo;
  assert.equal(quiet(plan, three(225, [8, 8, 8]), three(230, [6, 6, 6])), null, 'one step up');
  assert.equal(quiet(plan, three(25, [8, 8, 8]), three(35, [6, 6, 6])), null, 'two dumbbell steps, 40% more');
  const stack15 = { repRange: [8, 12], sets: 3, step: { value: 15, unit: 'lb' } };
  assert.equal(quiet(stack15, three(30, [12, 12, 12]), three(45, [8, 8, 8]), { repRange: [8, 12] }), null, 'one 15 lb pin on a light stack, 50% more');
  const plates20 = { repRange: [8, 12], sets: 3, step: { value: 20, unit: 'lb' } };
  assert.equal(quiet(plates20, three(40, [12, 12, 12]), three(60, [8, 8, 8]), { repRange: [8, 12] }), null, 'one pair of 10s on a plate-loaded machine');
  assert.equal(quiet(plan, three(225, [6, 6, 6]), three(205, [6, 6, 6])), null, 'a back-off');
  assert.equal(quiet(plan, three(185, [8, 7, 6]), three(165, [8, 7, 6])), null, 'the lighter start after a break');

  // Added weight after none is a change of kind, not a slip. No weight after some is asked about,
  // unless one of the sessions before had none too.
  const body = { repRange: [6, 8], sets: 3, step: null };
  const bodyTypo = (workouts, options = {}) => nextTargets({ workouts, exerciseId: SQUAT, plan: body, ...options }).typo;
  const kilo = weight => workout([`${weight}x7`, `${weight}x7`, `${weight}x7`], { unit: 'kg' });
  assert.equal(bodyTypo([usual(0), usual(25)]), null);
  assert.equal(bodyTypo([usual(25), usual(0)]).weight, 0);
  assert.equal(bodyTypo([usual(0), usual(25), usual(0)]), null);
  assert.equal(bodyTypo([usual(10), kilo(25)]), null, 'with no step, lb and kg are not compared');
  const none = bodyTypo([usual(25), kilo(0)]);
  assert.deepEqual([none.weight, none.unit, none.before], [0, 'kg', { weight: 25, unit: 'lb' }], 'no weight is no weight in either unit');
  assert.equal(bodyTypo([usual(0), kilo(10), kilo(4)]), null, 'and a session with none counts for the lightest, whatever its unit');
  const fewer = [usual(25), workout(['25x7']), workout(['10x7', '0x7', '0x7'], { unit: 'kg' })];
  assert.equal(bodyTypo(fewer).set, 1, 'against an older session too, when the one just before had fewer sets');
  const unloaded = kilo(0);
  const loaded = bodyTypo([usual(25), unloaded, usual(60)], { confirmed: [unloaded.id] });
  assert.deepEqual([loaded.weight, loaded.before], [60, { weight: 25, unit: 'lb' }], 'shown beside the 25 lb that made it odd, not the 0 kg just before');

  // The stall count reads the same sessions as the targets.
  const same = () => workout(['105x7@0', '105x6@0', '105x6@0']);
  const stuck = [same(), same(), same(), same(), workout(['300x7', '300x7', '300x7'])];
  const count = extra => stall({ workouts: stuck, exerciseId: SQUAT, plan, ...extra });
  assert.equal(count({}).flat, 3, 'a session waiting on the question is not counted');
  assert.equal(count({}).backoff[0].weight, 95);
  assert.equal(count({ confirmed: [stuck[4].id] }).flat, 0);
  assert.equal(count({ confirmed: [stuck[4].id] }).backoff[0].weight, 270);
  assert.equal(count({ setAside: [stuck[4].id] }).flat, 3);
  assert.equal(count({ confirmed: [stuck[4].id], resetAfter: stuck[0].id }).flat, 0, 'your answer counts after a reset too');
  // An unanswered session never comes back into the count, even after a newer session.
  const again = same();
  const held = stall({ workouts: [...stuck, again], exerciseId: SQUAT, plan, resetAfter: stuck[1].id });
  assert.deepEqual([held.flat, held.stalled], [3, true]);
});

test('old warm-ups: a guess in workouts saved before warm-up marks', () => {
  // A workout as today's logger saves it: no marks, no set count, no range, no format number.
  let made = 0;
  const old = (sets, extra = {}) => ({
    id: `old${++made}`, date: new Date(Date.UTC(2025, 0, made)).toISOString().slice(0, 10),   // each a day later than the one before
    ...(extra.format === undefined ? {} : { format: extra.format }),
    exercises: [{ exerciseId: SQUAT, sets: sets.map(set => typeof set === 'string' ? parseSet(set, extra.unit ?? 'lb') : set) }],
  });
  const read = (sets, extra, options) => targets([old(sets, extra)], options);
  const ramp = ['135x8', '185x5', '225x8', '225x8', '225x8'];

  let result = read(ramp);
  assert.equal(numbers(result), '230x6 230x6 230x6', 'the light leading sets are taken for warm-ups');
  assert.deepEqual(result.last.guessed, [{ weight: 135, unit: 'lb', reps: 8 }, { weight: 185, unit: 'lb', reps: 5 }]);
  assert.equal(numbers(read(ramp, {}, { oldWarmups: true })), '230x6 230x6 230x6', 'Yes is the same as the guess');
  result = read(ramp, {}, { oldWarmups: false });
  assert.equal(numbers(result), '135x8 185x5 225x8', 'No: the session is read as logged');
  assert.deepEqual(result.last.guessed, []);

  assert.equal(numbers(read(['135x8', '185x8', '225x8', '225x8'])), '190x6 230x6 230x6', 'never more of them than the sets beyond the plan');
  assert.equal(numbers(read(['135x8', '225x8', '225x8'])), '140x6 230x6 230x6', 'no more sets than planned: nothing is guessed');
  assert.equal(numbers(read(['170x8', '200x8', '200x8', '200x8'])), '175x6 205x6 205x6', 'exactly 85% of the heaviest is not light');
  assert.equal(numbers(read(['165x8', '200x8', '200x8', '200x8'])), '205x6 205x6 205x6');
  assert.equal(numbers(read(['225x8', '135x8', '225x8', '225x8'])), '230x6 140x6 230x6', 'only leading sets');
  assert.equal(numbers(read(['170x8', '225x8', '225x8', '225x8', '180x8'])), '230x6 230x6 230x6', 'the heaviest set of the day, wherever it comes');

  // Once warm-up marks exist, nothing is guessed.
  assert.equal(numbers(read(ramp, { format: 2 })), '135x8 185x5 225x8', 'a workout saved with marks');
  assert.equal(numbers(read(['45x10 w', ...ramp])), '135x8 185x5 225x8', 'a marked warm-up beside them');
  assert.equal(numbers(read(ramp, { format: 3 })), '135x8 185x5 225x8', 'a later format');
  // Anything but a whole number from 2 up is no format number. Storage hands unknown fields over as they are.
  for (const format of [1, 2.5, '2', { toString: 0 }, null]) assert.equal(numbers(read(ramp, { format })), '230x6 230x6 230x6');
  // A mark anywhere in the workout means its logger had marks.
  const elsewhere = old(['40x7', '100x7', '100x7', '100x7']);
  elsewhere.exercises.unshift({ exerciseId: 'leg-press', sets: [parseSet('45x7 w', 'lb')] });
  assert.deepEqual(targets([elsewhere]).last.guessed, [], 'a marked warm-up on another exercise');
  const planned = old(ramp);
  planned.exercises[0].plannedSets = 5;
  assert.equal(numbers(targets([planned])), '135x8 185x5 225x8', 'all five sets were planned');

  // Compared in the step's unit. With no step, only when every set is in one unit.
  assert.equal(numbers(read(['60x8', '100x8', '100x8', '100x8'], { unit: 'kg' })), '225x6 225x6 225x6', '60 kg is light beside 100 kg');
  const pounds = { weight: 135, unit: 'lb', reps: 8 };
  const kilos = { weight: 100, unit: 'kg', reps: 8 };
  assert.equal(numbers(read([pounds, kilos, kilos, kilos])), '225x6 225x6 225x6', '135 lb is light beside 100 kg');
  const lightKilos = { weight: 60, unit: 'kg', reps: 8 };
  assert.deepEqual(read([lightKilos, kilos, kilos, kilos]).last.guessed, [lightKilos], 'the guessed sets are handed over as logged, not converted');
  // A number nobody lifts is not that day's heaviest set, so it can't make a real set look like a warm-up.
  const counted = (sets, step = plan.step) => {
    const { last } = nextTargets({ workouts: [old(sets)], exerciseId: SQUAT, plan: { ...plan, sets: 1, step } });
    return last && `${last.sets[0].weight} ${last.sets[0].unit}, ${last.guessed.length} guessed`;
  };
  const real = { weight: 100, unit: 'lb', reps: 7 };
  assert.equal(counted([real, { weight: 100001, unit: 'lb', reps: 7 }]), '100 lb, 0 guessed');
  assert.equal(counted([real, { weight: 50000, unit: 'kg', reps: 7 }]), '100 lb, 0 guessed', 'too heavy once converted');
  assert.equal(counted([{ weight: 100, unit: 'kg', reps: 7 }, { weight: 150000, unit: 'lb', reps: 7 }], { value: 2.5, unit: 'kg' }), '100 kg, 0 guessed', 'too heavy as logged');
  assert.equal(counted([real, { weight: 110, unit: 'lb', reps: 7 }, { weight: 1000, unit: 'lb', reps: 1001 }]), '100 lb, 0 guessed', 'or with a rep count nobody does');
  assert.equal(counted([real, { weight: 100000, unit: 'lb', reps: 7 }]), '100000 lb, 1 guessed', 'the heaviest weight believed still counts');
  // A guess doesn't hide a typo in the sets that count.
  const steady = old(['225x8', '225x8', '225x8']);
  const slipped = old(['135x8', '700x8', '225x8', '225x8']);
  const odd = targets([steady, slipped]);
  assert.deepEqual([odd.typo.weight, odd.typo.set, odd.last.workoutId], [700, 0, steady.id]);
  const body = { repRange: [6, 8], sets: 3, step: null };
  const added = weight => ({ weight, unit: 'lb', reps: 8 });
  const guessedFor = sets => nextTargets({ workouts: [old(sets)], exerciseId: SQUAT, plan: body }).last.guessed.length;
  assert.equal(guessedFor([added(10), added(25), added(25), added(25)]), 1);
  assert.equal(guessedFor([added(10), { ...added(25), unit: 'kg' }, added(25), added(25)]), 0);
  assert.equal(guessedFor([added(0), added(0), added(0), added(0)]), 0, 'nothing is under 85% of nothing');

  // The question shows the newest session with a guess, as it was logged. It is asked once per exercise.
  const older = old(ramp);
  const newer = old(['95x10', '225x8', '225x8', '225x8'], { unit: 'lb' });
  const marked = { ...old(['225x8', '225x8', '225x8']), format: 2 };
  const asked = warmupGuess({ workouts: [older, newer, marked], exerciseId: SQUAT, plan });
  assert.deepEqual(asked, { workoutId: newer.id, sets: [{ weight: 95, unit: 'lb', reps: 10 }] });
  assert.equal(warmupGuess({ workouts: [marked, newer, older], exerciseId: SQUAT, plan }).workoutId, newer.id, 'whatever order they were saved in');
  assert.equal(warmupGuess({ workouts: [marked], exerciseId: SQUAT, plan }), null);
  assert.equal(warmupGuess({ workouts: [], exerciseId: SQUAT, plan }), null);
  // The stall count reads the same sessions.
  const flat = options => stall({ workouts: [old(ramp), old(ramp), old(ramp), old(ramp)], exerciseId: SQUAT, plan, ...options }).flat;
  assert.equal(flat({}), 0, 'with the guess, every set is at the top');
  assert.equal(flat({ oldWarmups: false }), 3);
});

test('a bad plan is refused', () => {
  assert.throws(() => nextTargets({ workouts: [], exerciseId: SQUAT, plan: { ...plan, repRange: [8, 6] } }), TypeError);
  assert.throws(() => nextTargets({ workouts: [], exerciseId: SQUAT, plan: { ...plan, sets: 0 } }), TypeError);
  assert.throws(() => nextTargets({ workouts: [], exerciseId: SQUAT, plan: { ...plan, step: { value: 0, unit: 'lb' } } }), TypeError);
  const refused = change => assert.throws(() => nextTargets({ workouts: [], exerciseId: SQUAT, plan: { ...plan, ...change } }), TypeError);
  refused({ step: { value: 0.1, unit: 'lb' } });      // no bigger than twice the tolerance
  refused({ step: { value: 0.1004, unit: 'lb' } });   // finer than thousandths
  refused({ step: { value: 5, unit: 'stone' } });
  refused({ step: { value: 1e6, unit: 'lb' } });
  refused({ step: false });
  refused({ step: undefined });                        // bodyweight has to be said with null
  refused({ sets: 21 });
  refused({ repRange: [1, 1001] });
});

console.log(`PASS: progression rules, ${passed.length} tests.`);
