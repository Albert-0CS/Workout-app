// Tests for the Program tab (Feel Plan, Release 1, Part 1, 2026-12-21): one card per different workout
// (weeklySets.workoutCards, built on program.js's workoutGroups and outline) for every preset split, repeated and as
// A/B/C variations, and the plain sets-per-muscle list (weeklySets.planList). Run: node tools/test-program-tab.cjs
const assert = require('node:assert/strict');
const path = require('node:path');
const P = require(path.join(__dirname, '..', 'program.js'));
const W = require(path.join(__dirname, '..', 'weekly-sets.js'));

let passed = 0;
const failures = [];
function test(name, run) {
  try { run(); passed++; } catch (error) { failures.push(`${name}: ${error.message}`); }
}

const answers = (split, more = {}) => ({ ...P.defaults('lb'), id: 'p1', splitId: split.id, startDate: '2026-12-21',
  weekdays: split.schedule === 'weekly' ? P.defaultWeekdays(split.days.length) : [], ...more });
const make = (split, more) => P.newProgram(answers(split, more));
const names = cards => cards.map(card => card.name);

// Every preset, and every way it can be built: repeated, as variations, on your own schedule.
const ways = [];
for (const split of P.splits) {
  for (const vary of P.canVaryWorkouts(split.id) ? [false, true] : [false]) {
    for (const schedule of ['own', 'flexible']) ways.push({ split, vary, schedule });
  }
}

test('every preset split can be laid out (the test covers them all)', () => {
  assert.ok(P.splits.length >= 15);
  for (const { split, vary, schedule } of ways) {
    const program = make(split, { varyWorkouts: vary, schedule: schedule === 'flexible' ? 'flexible' : undefined });
    assert.ok(P.check(program).every(problem => problem.code === 'day-empty'), `${split.id} ${vary} ${schedule}: ${JSON.stringify(P.check(program))}`);
  }
});

for (const { split, vary, schedule } of ways) {
  test(`${split.id}, ${vary ? 'variations' : 'repeated'}, ${schedule}: one card per different workout, each day on one card`, () => {
    const program = make(split, { varyWorkouts: vary, schedule: schedule === 'flexible' ? 'flexible' : undefined });
    const cards = W.workoutCards(program, P);
    const groups = P.workoutGroups(program);
    assert.equal(cards.length, groups.length);
    // Each day is on exactly one card, and a card opens on its first day.
    const ids = cards.flatMap(card => card.dayIds);
    assert.deepEqual([...ids].sort(), program.days.map(day => day.id).sort());
    for (const card of cards) assert.equal(card.id, card.dayIds[0]);
    // A repeated preset workout is one card, named once ("Full Body"); variations are a card each, A, B or C.
    const repeatable = split.days.some(day => day.variation !== undefined);
    if (repeatable && !vary) {
      assert.deepEqual([...names(cards)].sort(), [...new Set(split.days.map(day => day.name))].sort());
      assert.equal(new Set(names(cards)).size, cards.length, 'no name twice');
    } else {
      assert.equal(cards.length, program.days.length);
      if (repeatable) for (const card of cards) {
        const preset = split.days.find(day => day.id === card.id);
        if (preset.variation !== undefined) assert.equal(card.name, `${preset.name} ${'ABC'[preset.variation]}`);
      }
    }
    // The days a card names are the places it is trained, in the order of the week or the rotation.
    const { kind, cards: places } = P.outline(program);
    for (const card of cards) {
      assert.equal(card.kind, kind);
      assert.deepEqual(card.short, places.filter(place => card.dayIds.includes(place.day.id)).map(place => place.short));
    }
    // The cards come in the order the program is trained.
    const first = card => places.findIndex(place => card.dayIds.includes(place.day.id));
    const order = cards.map(first).map(at => (at < 0 ? Infinity : at));
    assert.deepEqual(order, [...order].sort((a, b) => a - b));
  });
}

test('full body three days, repeated: one card, Mon · Wed · Fri', () => {
  const cards = W.workoutCards(make(P.splits.find(split => split.id === 'full-body-3'), { varyWorkouts: false }), P);
  assert.deepEqual(cards.map(card => [card.name, card.short.join(' · ')]), [['Full Body', 'Mon · Wed · Fri']]);
  assert.equal(cards[0].id, 'full-body-a');
});

test('full body three days, as variations: Full Body A, B and C', () => {
  const cards = W.workoutCards(make(P.splits.find(split => split.id === 'full-body-3'), { varyWorkouts: true }), P);
  assert.deepEqual(cards.map(card => [card.name, card.short.join(' · ')]), [['Full Body A', 'Mon'], ['Full Body B', 'Wed'], ['Full Body C', 'Fri']]);
});

test('PPL twice, repeated: Push, Pull, Legs, each on two days', () => {
  const cards = W.workoutCards(make(P.splits.find(split => split.id === 'ppl-twice'), { varyWorkouts: false }), P);
  assert.deepEqual(cards.map(card => [card.name, card.short.length]), [['Push', 2], ['Pull', 2], ['Legs', 2]]);
});

test('PPL twice, as variations: Push A, Pull A, Legs A, Push B, Pull B, Legs B', () => {
  const cards = W.workoutCards(make(P.splits.find(split => split.id === 'ppl-twice'), { varyWorkouts: true }), P);
  assert.deepEqual(names(cards), ['Push A', 'Pull A', 'Legs A', 'Push B', 'Pull B', 'Legs B']);
  assert.ok(cards.every(card => card.short.length === 1));
});

test('a rolling rotation names its days by place, one card a workout', () => {
  const cards = W.workoutCards(make(P.splits.find(split => split.id === 'ppl-rolling')), P);
  assert.deepEqual(cards.map(card => [card.name, card.kind, card.short.join(' ')]), [['Push', 'rotation', 'Day 1'], ['Pull', 'rotation', 'Day 2'], ['Legs', 'rotation', 'Day 3']]);
});

test('full body every other day, repeated: one card on Day 1 and Day 3', () => {
  const cards = W.workoutCards(make(P.splits.find(split => split.id === 'full-body-every-other-day'), { varyWorkouts: false }), P);
  assert.deepEqual(cards.map(card => [card.name, card.short.join(' · ')]), [['Full Body', 'Day 1 · Day 3']]);
});

test('an older program with no varyWorkouts field, a custom split and a retired one still give a card a day', () => {
  const old = make(P.splits.find(split => split.id === 'full-body-3'));
  delete old.varyWorkouts;
  assert.equal(W.workoutCards(old, P).length, old.days.length);
  const custom = P.newProgram({ ...P.defaults('lb'), splitId: 'custom', weekdays: [2, 4],
    custom: { name: 'Mine', schedule: 'weekly', days: [{ name: 'Arms', muscles: ['biceps'] }, { name: 'Arms', muscles: ['triceps'] }] } });
  assert.deepEqual(W.workoutCards(custom, P).map(card => [card.name, card.short.join(' ')]), [['Arms', 'Tue'], ['Arms', 'Thu']]);
  const retired = P.newProgram({ ...P.defaults('lb'), splitId: 'push-pull-4', weekdays: [1, 2, 4, 5], varyWorkouts: false });
  assert.deepEqual(names(W.workoutCards(retired, P)), ['Push', 'Pull']);
});

test('a day moved to another weekday moves its card: the cards follow the week, not the saved order', () => {
  const program = make(P.splits.find(split => split.id === 'ppl-3'), { weekdays: [1, 3, 5] });
  const moved = P.moveDay(program, 'ppl3-push', 6, '2026-12-21', []);
  assert.deepEqual(moved.days.map(day => day.id), ['ppl3-push', 'ppl3-pull', 'ppl3-legs'], 'the saved order stays');
  assert.deepEqual(W.workoutCards(moved, P).map(card => [card.name, card.short.join(' ')]), [['Pull', 'Wed'], ['Legs', 'Fri'], ['Push', 'Sat']]);
});

test('a repeated workout with one day moved lists its days in week order, and still opens on its first day', () => {
  const program = make(P.splits.find(split => split.id === 'full-body-3'), { varyWorkouts: false });
  const moved = P.moveDay(program, 'full-body-a', 6, '2026-12-21', []);
  assert.deepEqual(W.workoutCards(moved, P).map(card => [card.id, card.short.join(' · '), card.when.join(' · ')]),
    [['full-body-a', 'Wed · Fri · Sat', 'Wednesday · Friday · Saturday']]);
});

test('each card carries its days in full: weekdays, or places in a rotation', () => {
  const weekly = W.workoutCards(make(P.splits.find(split => split.id === 'ppl-3'), { weekdays: [1, 3, 5] }), P);
  assert.deepEqual(weekly.map(card => card.when), [['Monday'], ['Wednesday'], ['Friday']]);
  const rotation = W.workoutCards(make(P.splits.find(split => split.id === 'full-body-every-other-day'), { varyWorkouts: false }), P);
  assert.deepEqual(rotation.map(card => card.when), [['Day 1', 'Day 3']]);
});

test('making the cards changes nothing in the program', () => {
  const program = make(P.splits.find(split => split.id === 'ppl-twice'), { varyWorkouts: false });
  const before = JSON.stringify(program);
  W.workoutCards(program, P);
  assert.equal(JSON.stringify(program), before);
});

// ---------- the sets per muscle list ----------
const tag = (label, role = 'primary') => ({ key: `muscle-group:${label.toLowerCase().replace(/ /g, '-')}`, label, muscleRole: role });
const catalog = [
  { id: 'bench', tags: [tag('Chest'), tag('Triceps', 'secondary'), tag('Front Delts', 'secondary')] },
  { id: 'dip', tags: [tag('Triceps'), tag('Chest', 'secondary')] },
  { id: 'rdl', tags: [tag('Hamstrings'), tag('Glutes', 'secondary')] },
  { id: 'curl', tags: [tag('Biceps')] },
];
const pday = (id, muscles, exercises) => ({ id, name: id, muscles, exercises: exercises.map(([exerciseId, sets]) => ({ exerciseId, sets })) });

test('the list: main sets only, most first, no helper-only and no empty muscles', () => {
  const counted = W.planSets({ schedule: 'weekly', days: [
    pday('push', ['chest', 'triceps', 'front-delts', 'abs'], [['bench', 4], ['dip', 2]]),
    pday('pull', ['hamstrings', 'glutes', 'biceps'], [['rdl', 3], ['curl', 3], ['mystery', 5]]),
    pday('more', ['chest'], [['bench', 5]]),
  ] }, catalog);
  assert.deepEqual(W.planList(counted).map(row => `${row.label} ${row.sets}`), ['Chest 9', 'Biceps 3', 'Hamstrings 3', 'Triceps 2']);
  // Helper data stays in planSets for the coach.
  assert.ok(counted.muscles.some(muscle => muscle.label === 'Glutes' && muscle.secondarySets === 3));
  assert.ok(counted.noSets.some(muscle => muscle.key === 'muscle-group:abs'));
});

test('the list leaves planSets\' result as it was (the coach reads it)', () => {
  const counted = W.planSets({ schedule: 'weekly', days: [pday('a', ['chest', 'abs'], [['bench', 4], ['rdl', 2], ['curl', 3]])] }, catalog);
  const before = JSON.stringify(counted);
  W.planList(counted);
  assert.equal(JSON.stringify(counted), before);
});

test('the list counts a rotation\'s repeats, and is empty for an empty program', () => {
  const counted = W.planSets({ schedule: 'rotation', cycle: ['a', null, 'a', null], days: [pday('a', ['chest'], [['bench', 3]])] }, catalog);
  assert.deepEqual(W.planList(counted), [{ key: 'muscle-group:chest', label: 'Chest', sets: 6 }]);
  assert.deepEqual(W.planList(W.planSets({ schedule: 'weekly', days: [pday('a', ['chest'], [])] }, catalog)), []);
  assert.deepEqual(W.planList(null), []);
});

test('ties keep a steady order: more helper sets first, then by name', () => {
  const counted = W.planSets({ schedule: 'weekly', days: [pday('a', [], [['curl', 2], ['dip', 2], ['bench', 1]])] }, catalog);
  assert.deepEqual(W.planList(counted).map(row => row.label), ['Triceps', 'Biceps', 'Chest']);
});

const total = passed + failures.length;
if (failures.length) {
  for (const failure of failures) console.error('FAIL', failure);
  console.error(`FAIL: ${failures.length} of ${total} Program tab tests`);
  process.exitCode = 1;
} else console.log(`PASS: ${total} Program tab tests (cards for every preset split, the sets list)`);
