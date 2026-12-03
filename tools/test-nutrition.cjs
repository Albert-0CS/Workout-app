// Tests for nutrition-data.js, the arithmetic behind the Food tab. Run: node tools/test-nutrition.cjs
// The worked numbers come from the Nutrition notes in the vault (Build Order, Data and Storage, Day Log, Food Entry).
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const N = require(path.join(__dirname, '..', 'nutrition-data.js'));

const passed = [];
const test = (name, run) => { run(); passed.push(name); };
const NOW = '2026-12-02T08:00:00.000Z';
const oats = { id: 'oats', name: 'Oats', brand: null, base: 'g', nutrients: { kcal: 389, protein: 16.9, carbs: 66.3, fat: 6.9 }, servings: [] };
const bar = { id: 'bar', name: 'Protein bar', brand: null, base: 'serving', nutrients: { kcal: 200, protein: 20, carbs: 22, fat: 7 }, servings: [{ label: '1 bar', size: null }] };
const yogurt = { id: 'yog', name: 'Greek yogurt', brand: 'Fage', base: 'g', nutrients: { kcal: 59, protein: 10.2, carbs: 3.6, fat: 0.4 }, servings: [{ label: '1 pot', size: 170 }, { label: '1 spoon', size: 15 }] };
const milk = { id: 'milk', name: 'Whole milk', brand: null, base: 'ml', nutrients: { kcal: 64, protein: 3.3, carbs: 4.8, fat: 3.4 }, servings: [{ label: '1 glass', size: 250 }] };
const entry = (food, amount, unit, extra = {}) => N.makeEntry({ food, amount, unit, day: '2026-12-02', slot: 'breakfast', id: `${food.id}-${amount}`, now: NOW, ...extra });
const totals = e => [e.kcal, e.protein, e.carbs, e.fat];

test('the day-total example: 120 g of oats and 1.5 bars', () => {
  const o = entry(oats, 120, 'g');
  const b = entry(bar, 1.5, 'serving');
  assert.deepEqual(totals(o), [467, 20.3, 79.6, 8.3], 'oats are stored rounded');
  assert.deepEqual(totals(b), [300, 30, 33, 10.5], 'the bar is stored rounded');
  assert.deepEqual(N.sumTotals([o, b]), { kcal: 767, protein: 50.3, carbs: 112.6, fat: 18.8 }, 'the day is the sum of the rows');
  assert.deepEqual(o.per, { base: 'g', nutrients: { kcal: 389, protein: 16.9, carbs: 66.3, fat: 6.9 }, servingSize: null }, 'the entry keeps its own copy of the numbers');
  assert.notEqual(o.per.nutrients, oats.nutrients, 'a copy, not the food\'s own object');
  assert.equal(b.servingLabel, '1 bar');
  assert.equal(o.servingLabel, null);
  assert.deepEqual([o.v, o.kind, o.foodId, o.mealId, o.mealRun, o.day, o.slot, o.createdAt, o.updatedAt, o.name], [1, 'food', 'oats', null, null, '2026-12-02', 'breakfast', NOW, NOW, 'Oats']);
});

test('rounding: 3 × 50 g of a 389 kcal food shows 585, not 584', () => {
  const rows = [1, 2, 3].map(n => entry(oats, 50, 'g', { id: 'r' + n }));
  assert.ok(rows.every(row => row.kcal === 195), '194.5 is stored as 195');
  assert.equal(N.sumTotals(rows).kcal, 585);
  assert.equal(N.round1(20.28), 20.3);
  assert.equal(N.round1(0.35), 0.4, 'float noise does not flip a digit (0.35 × 10 is 3.4999999999999996)');
  assert.equal(N.round1(1.45), 1.5);
  assert.equal(N.round1(0.15 + 0.15 + 0.15), 0.5);
  assert.equal(N.round0(194.5), 195);
  assert.equal(N.round0(194.49), 194);
  // Grams are summed and then shown to 0.1: 0.1 + 0.2 is 0.3, not 0.30000000000000004.
  assert.equal(N.sumTotals([{ kcal: 1, protein: 0.1, carbs: 0, fat: 0 }, { kcal: 1, protein: 0.2, carbs: 0, fat: 0 }]).protein, 0.3);
  assert.deepEqual(N.sumTotals([]), { kcal: 0, protein: 0, carbs: 0, fat: 0 });
});

test('amount maths: grams, servings of a weighed food, per-serving foods, ml', () => {
  assert.deepEqual(totals(entry(yogurt, 1, 'serving')), [100, 17.3, 6.1, 0.7], '1 pot of 170 g');
  assert.deepEqual(totals(entry(yogurt, 2, 'serving', { servingIndex: 1 })), [18, 3.1, 1.1, 0.1], '2 spoons of 15 g');
  assert.equal(entry(yogurt, 2, 'serving', { servingIndex: 1 }).servingLabel, '1 spoon');
  assert.equal(entry(yogurt, 2, 'serving', { servingIndex: 1 }).per.servingSize, 15);
  // 10.2 × 1.75 is 17.849999999999998 in floating point: it is still 17.85, so 17.9.
  assert.equal(entry(yogurt, 175, 'g').protein, 17.9, 'float noise does not round a half down');
  assert.deepEqual(totals(entry(milk, 250, 'ml')), [160, 8.3, 12, 8.5]);
  assert.deepEqual(totals(entry(milk, 1, 'serving')), [160, 8.3, 12, 8.5], 'a 250 ml glass');
  assert.equal(entry(oats, 120, 'serving'), null, 'no serving size: no servings');
  assert.equal(entry(bar, 45, 'g'), null, 'a per-serving food is logged by servings only');
  assert.equal(entry(milk, 100, 'g'), null, 'a drink is in ml');
  assert.equal(N.factor(N.perOf(oats), -5, 'g'), null, 'no negative amount');
  assert.equal(N.factor(N.perOf(oats), NaN, 'g'), null);
  assert.equal(N.factor(N.perOf(bar), 2, 'serving'), 2);
  assert.equal(N.factor(N.perOf(yogurt), 2, 'serving'), 3.4);
  assert.equal(N.factor(N.perOf(oats), 120, 'g'), 1.2);
});

test('editing an amount recomputes from the entry\'s own copy, never from the food', () => {
  const o = entry(oats, 120, 'g');
  // The food is not passed at all: only the entry's own `per` is used.
  const edited = N.reamount(o, 60, 'g', '2026-12-02T09:00:00.000Z');
  assert.deepEqual(totals(edited), [233, 10.1, 39.8, 4.1]);
  assert.equal(edited.updatedAt, '2026-12-02T09:00:00.000Z');
  assert.equal(edited.createdAt, NOW);
  assert.equal(edited.id, o.id);
  assert.deepEqual(totals(o), [467, 20.3, 79.6, 8.3], 'the old entry object is not changed');
  const b = N.reamount(entry(bar, 1.5, 'serving'), 2, 'serving', NOW);
  assert.deepEqual(totals(b), [400, 40, 44, 14]);
  assert.equal(b.servingLabel, '1 bar');
  const y = entry(yogurt, 1, 'serving');
  assert.equal(N.reamount(y, 200, 'g', NOW).servingLabel, '1 pot', 'the serving name is kept whatever the unit');
  // Logged in grams, edited by servings later: still "1 pot", never "1 serving".
  const grams = entry(yogurt, 60, 'g');
  assert.deepEqual([grams.servingLabel, grams.per.servingSize, N.amountText(grams)], ['1 pot', 170, '60 g']);
  assert.equal(N.amountText(N.reamount(grams, 1, 'serving', NOW)), '1 × 1 pot (170 g)');
  assert.equal(N.reamount(y, 200, 'g', NOW).kcal, 118);
  assert.equal(N.reamount(o, 2, 'serving', NOW), null, 'a unit that does not fit is refused');
});

test('amount text', () => {
  assert.equal(N.amountText(entry(oats, 120, 'g')), '120 g');
  assert.equal(N.amountText(entry(oats, 120.5, 'g')), '120.5 g');
  assert.equal(N.amountText(entry(milk, 250, 'ml')), '250 ml');
  assert.equal(N.amountText(entry(bar, 1.5, 'serving')), '1.5 × 1 bar');
  assert.equal(N.amountText(entry(yogurt, 1.5, 'serving')), '1.5 × 1 pot (255 g)');
  assert.equal(N.amountText(N.makeQuickEntry({ values: { name: 'Quick add', kcal: 100, protein: 0, carbs: 0, fat: 0 }, day: '2026-12-02', slot: 'lunch', id: 'q', now: NOW })), 'Quick add');
});

test('decimal comma and number parsing', () => {
  assert.equal(N.parseNumber('12,5'), 12.5);
  assert.equal(N.parseNumber('120,5'), 120.5);
  assert.equal(N.parseNumber('12.5'), 12.5);
  assert.equal(N.parseNumber(' 7 '), 7);
  assert.equal(N.parseNumber(',5'), 0.5);
  assert.equal(N.parseNumber('5,'), 5);
  assert.equal(N.parseNumber(''), null);
  assert.equal(N.parseNumber('   '), null);
  assert.equal(N.parseNumber(null), null);
  for (const bad of ['-5', 'abc', '1,2,3', '1.2.3', '1e3', '12 g', '1,234.5', '.', ',']) assert.ok(Number.isNaN(N.parseNumber(bad)), bad);
  assert.deepEqual(N.readAmount('120,5', 'g'), { value: 120.5 });
  assert.deepEqual(N.readAmount('0', 'g'), { error: 'Use a number above 0.' });
  assert.deepEqual(N.readAmount('0,04', 'g'), { error: 'Use a number above 0.' }, 'nothing that rounds to 0');
  assert.deepEqual(N.readAmount('', 'ml'), { error: 'Type the amount in ml.' });
  assert.deepEqual(N.readAmount('x', 'g'), { error: 'Use a number, like 120.5.' });
  assert.deepEqual(N.readAmount('10001', 'g'), { error: 'That is more than 10,000 g.' });
  assert.deepEqual(N.readAmount('10000', 'g'), { value: 10000 });
  assert.deepEqual(N.readAmount('101', 'serving'), { error: 'That is more than 100 servings.' });
});

test('slot from time', () => {
  const at = (h, m) => N.slotAt(h, m);
  assert.equal(at(7, 30), 'breakfast');
  assert.equal(at(11, 0), 'lunch');
  assert.equal(at(16, 30), 'snacks');
  assert.equal(at(20, 59), 'dinner');
  assert.equal(at(23, 15), 'snacks');
  assert.equal(at(3, 59), 'snacks');
  assert.equal(at(4, 0), 'breakfast');
  assert.equal(at(10, 59), 'breakfast');
  assert.equal(at(15, 59), 'lunch');
  assert.equal(at(16, 0), 'snacks');
  assert.equal(at(17, 0), 'dinner');
  assert.equal(at(21, 0), 'snacks');
  assert.equal(at(0, 0), 'snacks');
  assert.equal(N.slotFromTime(new Date(2026, 11, 2, 12, 30)), 'lunch', 'local time');
});

test('days: keys, labels, Next limit and the rollover', () => {
  assert.equal(N.dayKey(new Date(2026, 11, 2, 0, 30)), '2026-12-02', 'the local date, even just after midnight');
  assert.equal(N.dayKey(new Date(2026, 11, 2, 23, 59)), '2026-12-02');
  assert.equal(N.addDays('2026-12-31', 1), '2027-01-01');
  assert.equal(N.addDays('2026-03-01', -1), '2026-02-28');
  assert.equal(N.addDays('2024-03-01', -1), '2024-02-29');
  assert.equal(N.addDays('2026-03-08', 1), '2026-03-09', 'a clock change does not skip a day');
  assert.equal(N.addDays('2026-11-01', 1), '2026-11-02');
  assert.ok(N.isDay('2026-12-02'));
  for (const bad of ['2026-02-30', '2026-13-01', '2026-1-01', '', null, 20261202]) assert.equal(N.isDay(bad), false, String(bad));
  assert.equal(N.dayTitle('2026-12-02', '2026-12-02'), 'Today');
  assert.equal(N.dayTitle('2026-12-01', '2026-12-02'), 'Yesterday');
  assert.equal(N.dayTitle('2026-12-03', '2026-12-02'), 'Tomorrow');
  assert.equal(N.dayTitle('2026-11-29', '2026-12-02'), 'Sunday');
  assert.equal(N.dayDate('2026-12-02', '2026-12-02'), 'Wed, Dec 2', 'the app\'s en-US style');
  assert.equal(N.dayDate('2025-12-02', '2026-12-02'), 'Tue, Dec 2, 2025', 'another year shows its year');
  assert.equal(N.lastDay('2026-12-02', null), '2026-12-02');
  assert.equal(N.lastDay('2026-12-02', '2026-11-30'), '2026-12-02');
  assert.equal(N.lastDay('2026-12-02', '2026-12-03'), '2026-12-03', 'a later day with entries can be reached');
  assert.equal(N.lastDay('2026-12-02', 'junk'), '2026-12-02');
  // D30: on today when the app went to sleep, so it moves to the new today.
  assert.equal(N.dayAfterReturn('2026-12-02', '2026-12-02', '2026-12-03'), '2026-12-03');
  // A day picked on purpose stays.
  assert.equal(N.dayAfterReturn('2026-11-28', '2026-12-02', '2026-12-03'), '2026-11-28');
  assert.equal(N.dayAfterReturn('2026-12-02', '2026-12-02', '2026-12-02'), '2026-12-02');
});

test('entries by slot, oldest first', () => {
  const e = (id, slot, createdAt) => ({ id, slot, createdAt });
  const grouped = N.bySlot([e('b', 'lunch', '2026-12-02T12:05:00Z'), e('a', 'lunch', '2026-12-02T12:00:00Z'), e('c', 'dinner', 'x'), e('d', 'elevenses', 'y')]);
  assert.deepEqual(Object.keys(grouped), ['breakfast', 'lunch', 'dinner', 'snacks'], 'four slots, in order');
  assert.deepEqual(grouped.lunch.map(x => x.id), ['a', 'b']);
  assert.deepEqual(grouped.snacks.map(x => x.id), ['d'], 'an unknown slot shows under Snacks');
  assert.deepEqual(grouped.breakfast, []);
});

test('quick add: at least one number, blank calories from the macros', () => {
  let r = N.readQuick({ name: '', kcal: '', protein: '20', carbs: '30', fat: '10' });
  assert.deepEqual([r.ok, r.values, r.workedKcal], [true, { name: 'Quick add', kcal: 290, protein: 20, carbs: 30, fat: 10 }, true]);
  r = N.readQuick({ name: '  Coffee  with milk ', kcal: '45', protein: '', carbs: '', fat: '' });
  assert.deepEqual([r.ok, r.values, r.workedKcal], [true, { name: 'Coffee with milk', kcal: 45, protein: 0, carbs: 0, fat: 0 }, false]);
  r = N.readQuick({ kcal: '', protein: '', carbs: '', fat: '' });
  assert.deepEqual([r.ok, r.errors], [false, { kcal: 'Type at least one number above 0.' }]);
  r = N.readQuick({ kcal: '0', protein: '0', carbs: '', fat: '' });
  assert.equal(r.ok, false, 'all zeros are nothing to log');
  r = N.readQuick({ kcal: '12,5', protein: '2,55', carbs: '', fat: '' });
  assert.deepEqual([r.ok, r.values.kcal, r.values.protein], [true, 13, 2.6], 'kcal whole, grams to 0.1, decimal commas');
  r = N.readQuick({ kcal: 'lots', protein: '-3' });
  assert.deepEqual(r.errors, { kcal: 'Use a number, like 12.5.', protein: 'Use a number, like 12.5.' });
  assert.equal(N.readQuick({ kcal: '10001' }).errors.kcal, 'That is more than 10,000.');
  assert.equal(N.readQuick({ kcal: '10000' }).ok, true);
  assert.equal(N.readQuick({ kcal: '100', name: 'x'.repeat(121) }).ok, false, 'a name is at most 120 characters');
  const q = N.makeQuickEntry({ values: { name: 'Quick add', kcal: 290, protein: 20, carbs: 30, fat: 10 }, day: '2026-12-02', slot: 'snacks', id: 'q1', now: NOW });
  assert.deepEqual([q.kind, q.per, q.foodId, q.amount, q.unit, q.kcal, q.v], ['quick', null, null, null, null, 290, 1]);
  assert.ok(N.checkEntry(q));
});

test('kcal from macros and the label check', () => {
  assert.equal(N.kcalFromMacros(16.9, 66.3, 6.9), 395);
  assert.equal(N.kcalFromMacros(0, 0, 0), 0);
  // 389 kcal against 395 worked out: close enough.
  assert.equal(N.numbersDisagree(389, 16.9, 66.3, 6.9), false);
  // More than 20 % and more than 30 kcal apart.
  assert.equal(N.numbersDisagree(200, 30, 30, 10), true, '330 against 200');
  assert.equal(N.numbersDisagree(100, 0, 0, 5.6), true, '50 against 100: 50 kcal and 50 % apart');
  assert.equal(N.numbersDisagree(100, 0, 31, 0), false, '124 against 100: 24 kcal, under 30');
  assert.equal(N.numbersDisagree(100, 0, 33, 0), true, '132 against 100: 32 kcal and 32 %');
  assert.equal(N.numbersDisagree(1000, 0, 280, 0), false, '1120 against 1000: 120 kcal but only 12 %');
  assert.equal(N.numbersDisagree(1000, 0, 310, 0), true, '1240 against 1000: 24 %');
  assert.equal(N.numbersDisagree(0, 10, 0, 0), true, '40 kcal of protein labelled 0');
});

test('the new food form', () => {
  let r = N.readFood({ name: ' Oats ', brand: '', base: 'g', kcal: '389', protein: '16,9', carbs: '66.3', fat: '6.9', servings: [{ label: '', size: '' }] });
  assert.equal(r.ok, true);
  assert.deepEqual(r.food, { name: 'Oats', brand: null, base: 'g', nutrients: { kcal: 389, protein: 16.9, carbs: 66.3, fat: 6.9 }, servings: [] }, 'an empty serving row is ignored');
  assert.deepEqual([r.workedKcal, r.disagree], [false, false]);
  r = N.readFood({ name: 'Bar', base: 'g', kcal: '', protein: '20', carbs: '22', fat: '7', servings: [{ label: '1 bar', size: '45' }, { label: '', size: '90,5' }] });
  assert.deepEqual([r.ok, r.food.nutrients.kcal, r.workedKcal], [true, 231, true], 'blank calories are worked out');
  assert.deepEqual(r.food.servings, [{ label: '1 bar', size: 45 }, { label: '1 serving', size: 90.5 }], 'a serving with a weight and no name is "1 serving"');
  r = N.readFood({ name: 'Pizza', base: 'serving', kcal: '285', protein: '12', carbs: '32', fat: '12', servings: [{ label: '1 slice', size: '' }] });
  assert.deepEqual([r.ok, r.food.base, r.food.servings], [true, 'serving', [{ label: '1 slice', size: null }]]);
  r = N.readFood({ name: 'Pizza', base: 'serving', kcal: '285', servings: [] });
  assert.deepEqual(r.food.servings, [{ label: '1 serving', size: null }], 'a per-serving food always has its serving');
  r = N.readFood({ name: 'Milk', base: 'ml', kcal: '64', protein: '3.3', carbs: '4.8', fat: '3.4', servings: [{ label: '1 glass', size: '250' }] });
  assert.deepEqual([r.ok, r.food.base, r.food.servings[0].size], [true, 'ml', 250]);
  r = N.readFood({ name: 'Weird', base: 'g', kcal: '200', protein: '30', carbs: '30', fat: '10', servings: [] });
  assert.deepEqual([r.ok, r.disagree], [true, true], 'disagreeing numbers can still be saved');

  r = N.readFood({ name: '', base: 'g', kcal: '', protein: '', carbs: '', fat: '', servings: [] });
  assert.deepEqual(r.errors, { name: 'Give the food a name.', kcal: 'Type the calories, or at least one of protein, carbs and fat.' });
  r = N.readFood({ name: 'Water', base: 'ml', kcal: '0', servings: [] });
  assert.deepEqual([r.ok, r.food.nutrients], [true, { kcal: 0, protein: 0, carbs: 0, fat: 0 }], 'a typed 0 is a number');
  r = N.readFood({ name: 'X', base: 'g', kcal: '1001', protein: '101', servings: [] });
  assert.deepEqual(r.errors, { kcal: 'That is more than 1,000.', protein: 'That is more than 100.' }, 'per 100 g limits');
  r = N.readFood({ name: 'X', base: 'serving', kcal: '1001', protein: '101', servings: [] });
  assert.equal(r.ok, true, 'per serving the limits are higher');
  r = N.readFood({ name: 'X', base: 'g', kcal: '', protein: '100', carbs: '100', fat: '100', servings: [] });
  assert.equal(r.errors.kcal, 'That is more than 1,000 kcal.', 'worked-out calories are checked too');
  r = N.readFood({ name: 'X', base: 'g', kcal: '100', servings: [{ label: '1 bar', size: '' }, { label: 'big', size: '0' }, { label: 'huge', size: '5001' }, { label: '', size: 'abc' }] });
  assert.deepEqual(r.errors, { 'serving-0-size': 'Type the serving\'s weight in g.', 'serving-1-size': 'Use a number above 0, like 45.', 'serving-2-size': 'That is more than 5,000 g.', 'serving-3-size': 'Use a number above 0, like 45.' });
  r = N.readFood({ name: 'X', base: 'g', kcal: '100', servings: [{ label: 'crumb', size: '0.04' }] });
  assert.deepEqual(r.errors, { 'serving-0-size': 'Use a number above 0, like 45.' }, 'a weight that rounds to 0 is refused (it would save a food no list shows)');
  assert.equal(N.readFood({ name: 'X', base: 'g', kcal: '100', servings: [{ label: 'pinch', size: '0,05' }] }).food.servings[0].size, 0.1, '0.05 rounds up to 0.1 and is kept');
  r = N.readFood({ name: 'X', base: 'serving', kcal: '1,200', servings: [] });
  assert.deepEqual(r.errors, { kcal: 'Type it without a comma, like 1200.' }, '"1,200" calories is not read as 1.2');
  assert.equal(N.readQuick({ kcal: '1,200' }).errors.kcal, 'Type it without a comma, like 1200.');
  assert.equal(N.readQuick({ kcal: '12,5' }).values.kcal, 13, 'a comma with one decimal is still a decimal comma');
  assert.equal(N.readQuick({ kcal: '100', protein: '1,200' }).values.protein, 1.2, 'in a grams field a comma is a decimal comma (only whole-number fields refuse it)');
  r = N.readFood({ name: 'y'.repeat(121), brand: 'b'.repeat(121), base: 'g', kcal: '1', servings: [] });
  assert.deepEqual(Object.keys(r.errors), ['name', 'brand']);
  assert.equal(N.readFood({ name: 'Z', base: 'oz', kcal: '1', servings: [] }).food.base, 'g', 'an unknown base is grams');
});

test('food order and search', () => {
  const now = Date.parse('2026-12-02T12:00:00Z');
  const f = (id, lastUsedAt, useCount, name = id, brand = null) => ({ id, name, brand, lastUsedAt, useCount });
  const foods = [f('old-often', '2026-10-01T00:00:00Z', 40), f('recent', '2026-12-01T00:00:00Z', 1), f('newest', '2026-12-02T07:00:00Z', 2),
    f('never', null, 0, 'Apple'), f('edge', '2026-11-18T12:00:00Z', 3), f('mid', '2026-11-01T00:00:00Z', 9), f('never2', null, 0, 'apricot')];
  assert.deepEqual(N.foodOrder(foods, now).map(x => x.id), ['newest', 'recent', 'edge', 'old-often', 'mid', 'never', 'never2'],
    'used in the last 14 days by last use, then by how often, then by name');
  assert.deepEqual(N.foodOrder([f('a', '2026-11-18T11:59:59Z', 1), f('b', null, 2)], now).map(x => x.id), ['b', 'a'], '14 days and a second ago is not recent');
  const list = [f('1', null, 0, 'Crème fraîche', 'Président'), f('2', null, 5, 'Greek yogurt', 'Fage'), f('3', null, 1, 'Yogurt drink')];
  assert.deepEqual(N.searchFoods(list, 'creme', now).map(x => x.id), ['1'], 'accents are ignored');
  assert.deepEqual(N.searchFoods(list, 'YOGURT', now).map(x => x.id), ['2', '3'], 'case is ignored, order kept');
  assert.deepEqual(N.searchFoods(list, 'fage yog', now).map(x => x.id), ['2'], 'every word, in the name or the brand');
  assert.deepEqual(N.searchFoods(list, '  ', now).map(x => x.id), ['2', '3', '1'], 'no words: everything');
  assert.deepEqual(N.searchFoods(list, 'pizza', now), []);
});

test('the amount the step starts on, and − / +', () => {
  assert.deepEqual(N.startAmount(oats), { amount: 100, unit: 'g', servingIndex: 0 }, 'no servings: 100 g');
  assert.deepEqual(N.startAmount(yogurt), { amount: 1, unit: 'serving', servingIndex: 0 }, 'one serving');
  assert.deepEqual(N.startAmount(bar), { amount: 1, unit: 'serving', servingIndex: 0 });
  const used = N.usedFood(yogurt, { amount: 2.5, unit: 'serving', servingIndex: 1 }, NOW);
  assert.deepEqual([used.lastAmount, used.lastUsedAt, used.useCount], [{ amount: 2.5, unit: 'serving', servingIndex: 1 }, NOW, 1]);
  assert.deepEqual(N.startAmount(used), { amount: 2.5, unit: 'serving', servingIndex: 1 }, 'the amount used last time');
  assert.equal(N.usedFood(used, { amount: 150, unit: 'g' }, NOW).useCount, 2);
  assert.deepEqual(N.startAmount(N.usedFood(used, { amount: 150, unit: 'g', servingIndex: 1 }, NOW)), { amount: 150, unit: 'g', servingIndex: 0 });
  assert.deepEqual(N.startAmount({ ...oats, lastAmount: { amount: 2, unit: 'serving', servingIndex: 0 } }), { amount: 100, unit: 'g', servingIndex: 0 }, 'a serving that is gone is not used');
  assert.deepEqual(N.startAmount({ ...yogurt, lastAmount: { amount: 2, unit: 'serving', servingIndex: 5 } }), { amount: 1, unit: 'serving', servingIndex: 0 });
  assert.deepEqual(N.startAmount({ ...milk, lastAmount: { amount: 100, unit: 'g', servingIndex: 0 } }), { amount: 1, unit: 'serving', servingIndex: 0 }, 'a unit the food no longer has is not used');
  assert.equal(N.stepServings(1, 1), 1.5);
  assert.equal(N.stepServings(1.5, -1), 1);
  assert.equal(N.stepServings(0.5, -1), 0.5, 'never under half a serving');
  assert.equal(N.stepServings(100, 1), 100, 'never over 100');
  assert.equal(N.stepServings(1.3, 1), 1.5, 'back onto the half-serving grid');
  assert.equal(N.stepServings(1.3, -1), 1);
});

test('targets on screen: left, over, and the bar never past full (D25)', () => {
  assert.equal(N.progress(500, null), null, 'no target: no bar');
  assert.equal(N.progress(500, 0), null);
  assert.deepEqual(N.progress(1106, 2370, true), { fill: 46.7, left: 1264, over: 0, isOver: false });
  assert.deepEqual(N.progress(2490, 2370, true), { fill: 100, left: 0, over: 120, isOver: true });
  assert.deepEqual(N.progress(182, 170, false), { fill: 100, left: 0, over: 12, isOver: true });
  assert.deepEqual(N.progress(89.3, 170, false), { fill: 52.5, left: 80.7, over: 0, isOver: false });
  assert.deepEqual(N.progress(170, 170, false), { fill: 100, left: 0, over: 0, isOver: false }, 'exactly on target is not over');
});

test('the day summary, shared by the Food tab and Home', () => {
  const rows = [entry(oats, 120, 'g'), entry(bar, 1.5, 'serving')];
  let s = N.daySummary(rows, null);
  assert.deepEqual(s.totals, { kcal: 767, protein: 50.3, carbs: 112.6, fat: 18.8 });
  assert.deepEqual([s.empty, s.hasTarget, s.kcal.text, s.kcal.of, s.kcal.rest, s.kcal.progress, s.kcal.label], [false, false, '767', 'kcal eaten', null, null, '767 kcal eaten']);
  assert.deepEqual(s.macros.map(m => [m.key, m.name, m.text, m.unit, m.rest, m.progress, m.label]), [
    ['protein', 'Protein', '50.3', 'g', null, null, 'Protein 50.3 grams'],
    ['carbs', 'Carbs', '112.6', 'g', null, null, 'Carbs 112.6 grams'],
    ['fat', 'Fat', '18.8', 'g', null, null, 'Fat 18.8 grams']]);
  s = N.daySummary([], null);
  assert.deepEqual([s.empty, s.kcal.text, s.macros[0].text], [true, '0', '0']);
  // The Day Log note's example: 1,106 of 2,370 kcal, protein 89 of 170.
  const day = [{ kcal: 1106, protein: 89, carbs: 120, fat: 70 }];
  s = N.daySummary(day, { kcal: 2370, protein: 170, carbs: 274, fat: 66 });
  assert.deepEqual([s.hasTarget, s.kcal.of, s.kcal.rest, s.kcal.label, s.kcal.progress.fill], [true, 'of 2,370 kcal', '1,264 left', '1,106 of 2,370 kcal, 1,264 left', 46.7]);
  assert.deepEqual([s.macros[0].unit, s.macros[0].rest, s.macros[0].label], ['/ 170 g', '81 g left', 'Protein 89 of 170 grams, 81 left']);
  assert.deepEqual([s.macros[2].rest, s.macros[2].label, s.macros[2].progress.isOver, s.macros[2].progress.fill], ['4 g over', 'Fat 70 of 66 grams, 4 over', true, 100]);
  s = N.daySummary([{ kcal: 2490, protein: 0, carbs: 0, fat: 0 }], { kcal: 2370 });
  assert.deepEqual([s.kcal.rest, s.kcal.progress.isOver, s.macros[0].progress, s.macros[0].unit], ['120 over', true, null, 'g'], 'a missing macro target is plain grams');
  for (const bad of [{ kcal: 0 }, { kcal: -5 }, { kcal: 'lots' }, { kcal: '2000' }, { kcal: NaN }, {}]) assert.equal(N.daySummary(day, bad).hasTarget, false, JSON.stringify(bad));
});

// ids a, b, c... in order, so tests can name what a function made.
const idMaker = (prefix = 'id') => { let n = 0; return () => `${prefix}${++n}`; };

test('saved meals: items keep their own numbers, logging gives one entry each with one mealRun', () => {
  const oatsEntry = entry(oats, 60, 'g');
  const quick = N.makeQuickEntry({ values: { name: 'Coffee', kcal: 40, protein: 2, carbs: 4, fat: 1.5 }, day: '2026-12-02', slot: 'breakfast', id: 'q', now: NOW });
  const items = [N.mealItemFromEntry(oatsEntry), N.mealItemFromEntry(quick), N.mealItemFromFood(yogurt, 1, 'serving')];
  assert.deepEqual(items.map(i => [i.name, i.amount, i.unit, i.servingLabel, i.kcal]), [['Oats', 60, 'g', null, 233], ['Coffee', null, null, null, 40], ['Greek yogurt', 1, 'serving', '1 pot', 100]]);
  assert.notEqual(items[0].per, oatsEntry.per, 'a copy of per');
  assert.equal(N.mealItemFromFood(oats, 2, 'serving'), null, 'no serving size: no item');
  assert.deepEqual(N.readMealName('  Usual   breakfast '), { value: 'Usual breakfast' });
  assert.deepEqual(N.readMealName(''), { error: 'Give the meal a name.' });
  assert.ok(N.readMealName('x'.repeat(121)).error);
  const meal = N.makeMeal({ id: 'm1', name: 'Usual breakfast', items, now: NOW });
  assert.deepEqual([meal.v, meal.useCount, meal.lastUsedAt, meal.createdAt], [1, 0, null, NOW]);
  assert.ok(N.checkMeal(meal));
  assert.deepEqual(N.mealTotals(meal), { kcal: 373, protein: 29.4, carbs: 49.9, fat: 6.3 });
  assert.equal(N.mealLine(meal), '3 items · 373 kcal · 29.4 g protein');
  assert.equal(N.itemsText(1), '1 item');
  const edited = N.makeMeal({ id: 'other', name: 'Renamed', items: items.slice(0, 1), now: '2026-12-03T08:00:00.000Z', before: N.usedMeal(meal, NOW) });
  assert.deepEqual([edited.id, edited.createdAt, edited.useCount, edited.lastUsedAt, edited.items.length], ['m1', NOW, 1, NOW, 1], 'an edit keeps id, creation and use');
  const logged = N.mealEntries(meal, { day: '2026-12-03', slot: 'lunch', now: NOW, makeId: idMaker() });
  assert.deepEqual(logged.map(e => [e.id, e.kind, e.mealId, e.mealRun, e.slot, e.day, e.kcal]),
    [['id2', 'food', 'm1', 'id1', 'lunch', '2026-12-03', 233], ['id3', 'quick', 'm1', 'id1', 'lunch', '2026-12-03', 40], ['id4', 'food', 'm1', 'id1', 'lunch', '2026-12-03', 100]]);
  assert.ok(logged.every(N.checkEntry), 'every logged item is a valid entry');
  assert.deepEqual(logged.map(e => e.createdAt), ['2026-12-02T08:00:00.000Z', '2026-12-02T08:00:00.001Z', '2026-12-02T08:00:00.002Z'], 'kept in the meal\'s order');
  assert.deepEqual(N.sumTotals(logged), N.mealTotals(meal), 'the day adds up to the meal (D8)');
  assert.notEqual(logged[0].per, meal.items[0].per, 'each entry has its own copy');
  for (const [why, bad] of [['no items', { ...meal, items: [] }], ['bad item', { ...meal, items: [{ ...items[0], kcal: -1 }] }], ['wrong unit', { ...meal, items: [{ ...items[0], unit: 'serving' }] }],
    ['no name', { ...meal, name: '' }], ['101 items', { ...meal, items: Array(101).fill(items[1]) }]]) assert.equal(N.checkMeal(bad), false, why);
});

test('copy yesterday: new ids on the new day, meal runs kept together under new run ids', () => {
  const run = N.mealEntries(N.makeMeal({ id: 'm1', name: 'M', items: [N.mealItemFromEntry(entry(oats, 60, 'g')), N.mealItemFromEntry(entry(bar, 1, 'serving'))], now: NOW }),
    { day: '2026-12-01', slot: 'breakfast', now: '2026-12-01T07:00:00.000Z', makeId: idMaker('r') });
  const lone = { ...entry(milk, 250, 'ml'), id: 'lone', day: '2026-12-01', createdAt: '2026-12-01T07:30:00.000Z' };
  const copies = N.copyEntries([lone, ...run], { day: '2026-12-02', now: NOW, makeId: idMaker('c') });
  assert.deepEqual(copies.map(e => [e.id, e.day, e.name, e.mealRun, e.mealId]),
    [['c2', '2026-12-02', 'Oats', 'c1', 'm1'], ['c3', '2026-12-02', 'Protein bar', 'c1', 'm1'], ['c4', '2026-12-02', 'Whole milk', null, null]], 'oldest first, one new run for the meal');
  assert.deepEqual(N.sumTotals(copies), N.sumTotals([lone, ...run]));
  assert.ok(copies.every(N.checkEntry));
  assert.equal(run[0].day, '2026-12-01', 'the originals are not changed');
  const groups = N.slotGroups(N.bySlot([...copies, { ...lone, id: 'x', day: '2026-12-02', createdAt: '2026-12-02T09:00:00.000Z' }]).breakfast);
  assert.deepEqual(groups.map(g => [g.run, g.mealId, g.entries.map(e => e.id)]), [['c1', 'm1', ['c2', 'c3']], [null, null, ['c4']], [null, null, ['x']]]);
});

test('readNutrition: every record checked, bad ones skipped and counted (D31)', () => {
  const good = {
    foods: [{ ...oats, id: 'f1', v: 1, barcode: '5000159407236' }, { ...bar, id: 'f2', v: 1, barcode: null }],
    meals: [N.makeMeal({ id: 'm1', name: 'M', items: [N.mealItemFromEntry(entry(oats, 60, 'g'))], now: NOW })],
    entries: [entry(oats, 120, 'g'), entry(bar, 1.5, 'serving')],
    targets: [{ from: '2026-12-01', v: 1, kcal: 2370, protein: 170, carbs: 274, fat: 66 }],
    measurements: [{ id: '2026-12-02:waist', v: 1, day: '2026-12-02', site: 'waist', value: 84.5, unit: 'cm' }],
    settings: { profile: { sex: 'male', birthYear: 1990, heightCm: 180, activity: 1.55 }, goal: null },
    deleted: [{ store: 'entries', id: 'old', at: '2026-11-01T00:00:00.000Z' }],
  };
  let r = N.readNutrition(good);
  assert.deepEqual([r.total, r.data.foods.length, r.data.meals.length, r.data.entries.length, r.data.targets.length, r.data.measurements.length, r.data.deleted.length], [0, 2, 1, 2, 1, 1, 1]);
  assert.deepEqual(r.data.settings, { profile: { sex: 'male', birthYear: 1990, heightCm: 180, activity: 1.55 }, goal: null });
  assert.notEqual(r.data.entries[0], good.entries[0], 'copies, not the file\'s objects');
  // Each kind of bad record.
  const bad = {
    foods: [{ ...oats, id: 'f1', v: 1, barcode: '123' }, { ...oats, id: 'bad id!', v: 1 }, { ...oats, id: 'f3', v: 2 }, { ...oats, id: 'f4', v: 1, name: '' }, { ...oats, id: 'f5', v: 1, brand: 7 }, null, 'food'],
    meals: [{ id: 'm', v: 1, name: 'M', items: [] }],
    entries: [{ ...entry(oats, 120, 'g'), slot: 'brunch' }, { ...entry(oats, 120, 'g'), id: 'e2', mealRun: 'bad run!' }, { ...entry(oats, 120, 'g'), id: 'e3', v: undefined }],
    targets: [{ from: '2026-02-30', v: 1, kcal: 1, protein: 1, carbs: 1, fat: 1 }, { from: '2026-12-01', v: 1, kcal: -1, protein: 1, carbs: 1, fat: 1 }],
    measurements: [{ id: '2026-12-02:hips', v: 1, day: '2026-12-02', site: 'waist', value: 80, unit: 'cm' }, { id: '2026-12-02:waist', v: 1, day: '2026-12-02', site: 'waist', value: 0, unit: 'cm' },
      { id: '2026-12-02:waist', v: 1, day: '2026-12-02', site: 'waist', value: 80, unit: 'mm' }],
    settings: { profile: { nested: { a: 1 } }, goal: ['x'] },
    deleted: [{ store: 'measurements', id: '2026-12-02:waist', at: NOW }, { store: 'entries', id: 'ok', at: 'yesterday' }, { store: 'foods', id: 'bad id!', at: NOW }],
  };
  r = N.readNutrition(bad);
  assert.deepEqual(r.skipped, { foods: 7, meals: 1, entries: 3, targets: 2, measurements: 3, settings: 2, deleted: 3 });
  assert.equal(r.total, 21);
  assert.deepEqual([r.data.foods, r.data.entries, r.data.deleted, r.data.settings], [[], [], [], { profile: null, goal: null }]);
  // A whole part of the wrong type is one skip; a missing part is none; a duplicate is kept once, not counted.
  r = N.readNutrition({ foods: 'lots', entries: [entry(oats, 120, 'g'), entry(oats, 120, 'g')], deleted: 'x' });
  assert.deepEqual([r.skipped.foods, r.skipped.deleted, r.data.entries.length, r.total], [1, 1, 1, 2]);
  // Of two tombstones for one record, the latest is kept.
  r = N.readNutrition({ deleted: [{ store: 'foods', id: 'f', at: '2026-11-01T00:00:00Z' }, { store: 'foods', id: 'f', at: '2026-12-01T00:00:00Z' }] });
  assert.deepEqual(r.data.deleted, [{ store: 'foods', id: 'f', at: '2026-12-01T00:00:00Z' }]);
  for (const nothing of [null, undefined, [], 'food', 5]) assert.equal(N.readNutrition(nothing).total, 0, String(nothing));
});

test('mergePlan: add-only, tombstones respected, measurements never blocked, the same file twice adds nothing (D9, D10)', () => {
  const file = N.readNutrition({
    foods: [{ ...oats, id: 'f-here', v: 1 }, { ...oats, id: 'f-new', v: 1 }, { ...oats, id: 'f-gone', v: 1 }],
    meals: [N.makeMeal({ id: 'm-new', name: 'M', items: [N.mealItemFromEntry(entry(oats, 60, 'g'))], now: NOW })],
    entries: [{ ...entry(oats, 120, 'g'), id: 'e-here' }, { ...entry(oats, 120, 'g'), id: 'e-new' }, { ...entry(oats, 120, 'g'), id: 'e-file-gone' }],
    targets: [{ from: '2026-12-01', v: 1, kcal: 2000, protein: 150, carbs: 200, fat: 60 }, { from: '2026-11-01', v: 1, kcal: 2100, protein: 150, carbs: 220, fat: 60 }],
    measurements: [{ id: '2026-12-02:waist', v: 1, day: '2026-12-02', site: 'waist', value: 84, unit: 'cm' }],
    settings: { profile: { sex: 'female' }, goal: { weight: 70, unit: 'kg' } },
    deleted: [{ store: 'entries', id: 'e-file-gone', at: NOW }, { store: 'meals', id: 'm-old', at: NOW }, { store: 'entries', id: 'e-here', at: NOW }],
  }).data;
  const here = { foods: ['f-here'], meals: [], entries: ['e-here'], targets: ['2026-12-01'], measurements: [],
    deleted: [{ store: 'foods', id: 'f-gone', at: NOW }], settings: { profile: true, goal: false } };
  const plan = N.mergePlan(here, file);
  assert.deepEqual(plan.foods.map(r => r.id), ['f-new'], 'kept here, tombstoned here: not added');
  assert.deepEqual(plan.entries.map(r => r.id), ['e-new'], 'tombstoned in the file: not added');
  assert.deepEqual([plan.meals.map(r => r.id), plan.targets.map(r => r.from), plan.measurements.map(r => r.id)], [['m-new'], ['2026-11-01'], ['2026-12-02:waist']]);
  assert.deepEqual(plan.blocked, { foods: 1, meals: 0, entries: 1 });
  // A file's tombstone for a record live here is not taken (ruled in review 2026-12-03): the live record wins,
  // here and in the next backup, so it is never lost on a new phone.
  assert.deepEqual(plan.deleted.map(s => `${s.store}:${s.id}`), ['entries:e-file-gone', 'meals:m-old'], 'the file\'s tombstones this browser lacks, none for a live record');
  assert.deepEqual(plan.entries.map(r => r.id).includes('e-here'), false, 'and the live record is not replaced');
  assert.deepEqual(plan.settings, { goal: { weight: 70, unit: 'kg' } }, 'a setting only where this browser has none');
  assert.deepEqual(plan.counts, { foods: 1, meals: 1, entries: 1, targets: 1, measurements: 1, settings: 1, deleted: 2, blocked: 2 }, 'blocked: records left out because deleted');
  assert.equal(plan.adds, true);
  // After applying it, the same file adds nothing.
  const after = { foods: ['f-here', 'f-new'], meals: ['m-new'], entries: ['e-here', 'e-new'], targets: ['2026-12-01', '2026-11-01'], measurements: ['2026-12-02:waist'],
    deleted: [...here.deleted, ...plan.deleted], settings: { profile: true, goal: true } };
  const again = N.mergePlan(after, file);
  assert.deepEqual([again.counts, again.adds], [{ foods: 0, meals: 0, entries: 0, targets: 0, measurements: 0, settings: 0, deleted: 0, blocked: 2 }, false]);
  // A tombstone recorded here for a live record would drop it from the next backup's restore; check it never is.
  assert.deepEqual(N.mergePlan({ ...after, deleted: [] }, file).deleted.filter(s => s.id === 'e-here'), []);
  // A measurement deleted and entered again: no tombstones for natural keys, so restoring an older file never blocks it,
  // and a newer file restores it. A tombstone for a measurement in a file is not even read.
  const older = N.readNutrition({ measurements: [], deleted: [{ store: 'measurements', id: '2026-12-02:waist', at: NOW }] });
  assert.equal(older.skipped.deleted, 1);
  const newer = N.readNutrition({ measurements: [{ id: '2026-12-02:waist', v: 1, day: '2026-12-02', site: 'waist', value: 83, unit: 'cm' }] }).data;
  const empty = { foods: [], meals: [], entries: [], targets: [], measurements: [], deleted: [], settings: {} };
  let phone = N.mergePlan(empty, older.data);
  phone = N.mergePlan({ ...empty, deleted: phone.deleted }, newer);
  assert.deepEqual(phone.measurements.map(m => m.value), [83], 'the re-entered measurement survives two restores');
  // An empty browser takes everything that is not tombstoned in the file.
  const all = N.mergePlan(empty, file);
  assert.deepEqual([all.counts.foods, all.counts.entries, all.counts.settings], [3, 1, 2], 'e-here and e-file-gone are tombstoned in the file');
});

test('review 2026-12-03: records the app could write but not read are refused before they are written', () => {
  // A meal item for a food needs an amount above 0, as the entry it logs does; a file meal needs ids or null for foodId.
  const item = N.mealItemFromEntry(entry(oats, 60, 'g'));
  const meal = N.makeMeal({ id: 'm1', name: 'M', items: [item], now: NOW });
  assert.equal(N.checkMeal({ ...meal, items: [{ ...item, amount: 0 }] }), false, 'a food item of 0 g');
  assert.equal(N.readNutrition({ meals: [{ ...meal, items: [{ ...item, foodId: 5 }] }] }).skipped.meals, 1, 'a foodId that is not an id');
  assert.equal(N.readNutrition({ meals: [{ ...meal, items: [{ ...item, foodId: null }] }] }).skipped.meals, 0);
  // The meal form: a name, and 1 to 100 items.
  assert.deepEqual(N.readMeal({ name: 'Big snack', items: Array(101).fill(item) }), { ok: false, errors: { items: 'A meal can hold up to 100 items.' }, name: 'Big snack' });
  assert.deepEqual(N.readMeal({ name: '', items: [] }), { ok: false, errors: { name: 'Give the meal a name.', items: 'Add at least one item.' }, name: null });
  assert.deepEqual(N.readMeal({ name: ' Lunch ', items: Array(100).fill(item) }), { ok: true, errors: {}, name: 'Lunch' });
  assert.equal(N.checkMeal({ ...meal, items: Array(100).fill(item) }), true, 'what the form allows, the check reads');
  // An amount can never give Infinity or NaN: such totals are not worked out at all.
  assert.equal(N.totalsFor({ base: 'g', nutrients: { kcal: 1e300, protein: 1, carbs: 1, fat: 1 }, servingSize: null }, 10000, 'g'), null);
  assert.equal(N.reamount({ ...entry(oats, 60, 'g'), per: { base: 'g', nutrients: { kcal: 1e308, protein: 0, carbs: 0, fat: 0 }, servingSize: null } }, 200, 'g', NOW), null);
  assert.equal(N.totalsFor({ base: 'serving', nutrients: { kcal: 5000, protein: 500, carbs: 500, fat: 500 }, servingSize: null }, 100, 'serving').kcal, 500000, 'the largest real amount still works');
});

test('review 2026-12-03: upper limits in the file checks match what the app can make', () => {
  const r = rec => N.readNutrition(rec).total;
  const quick = (kcal, extra = {}) => ({ ...N.makeQuickEntry({ values: { name: 'Q', kcal, protein: 0, carbs: 0, fat: 0 }, day: '2026-12-02', slot: 'lunch', id: 'q' + kcal, now: NOW }), ...extra });
  assert.equal(r({ entries: [quick(1e300)] }), 1, 'kcal 1e300');
  assert.equal(r({ entries: [quick(500000)] }), 0, 'the largest an entry can be is kept');
  assert.equal(r({ entries: [quick(500001)] }), 1);
  assert.equal(r({ entries: [quick(100, { protein: 50001 })] }), 1, 'grams');
  assert.equal(r({ entries: [{ ...entry(oats, 120, 'g'), amount: 10001, kcal: 100 }] }), 1, 'an amount over 10,000 g');
  assert.equal(r({ entries: [{ ...entry(oats, 120, 'g'), per: { ...entry(oats, 120, 'g').per, nutrients: { kcal: 1001, protein: 1, carbs: 1, fat: 1 } } }] }), 1, 'per 100 g over 1,000 kcal');
  assert.equal(r({ entries: [quick(100, { servingLabel: 7 })] }), 1, 'a serving label that is not text');
  assert.equal(r({ entries: [quick(100, { mealName: '' })] }), 1, 'an empty meal name');
  assert.equal(r({ entries: [quick(100, { createdAt: 'whenever' })] }), 1, 'a time that is not a time');
  assert.equal(r({ foods: [{ ...oats, id: 'f', v: 1, nutrients: { ...oats.nutrients, kcal: 1001 } }] }), 1, 'a food over the form\'s limit');
  assert.equal(r({ foods: [{ ...yogurt, id: 'f', v: 1, servings: [{ label: 'tub', size: 5001 }] }] }), 1, 'a serving over 5,000 g');
  assert.equal(r({ foods: [{ ...bar, id: 'f', v: 1, nutrients: { kcal: 5000, protein: 500, carbs: 500, fat: 500 } }] }), 0, 'per serving, the form\'s largest');
  assert.equal(r({ targets: [{ from: '2026-12-01', v: 1, kcal: 10001, protein: 1, carbs: 1, fat: 1 }] }), 1, 'a target over 10,000 kcal');
  assert.equal(r({ measurements: [{ id: '2026-12-02:waist', v: 1, day: '2026-12-02', site: 'waist', value: 1001, unit: 'cm' }] }), 1, 'a measurement over 1,000');
  const big = N.makeMeal({ id: 'm', name: 'M', items: [{ ...N.mealItemFromEntry(entry(oats, 60, 'g')), kcal: 1e300 }], now: NOW });
  assert.equal(r({ meals: [big] }), 1, 'a meal item with impossible totals');
});

test('review 2026-12-03: duplicates keep the first, copies have their own numbers, logged meals keep their names', () => {
  const first = { ...entry(oats, 120, 'g'), id: 'same' };
  const second = { ...entry(bar, 1, 'serving'), id: 'same' };
  assert.deepEqual(N.readNutrition({ entries: [first, second] }).data.entries.map(e => e.name), ['Oats'], 'the first of two records with one id');
  const source = entry(oats, 60, 'g');
  const [copy] = N.copyEntries([source], { day: '2026-12-03', now: NOW, makeId: idMaker() });
  assert.notEqual(copy.per, source.per, 'a copy has its own per');
  assert.notEqual(copy.per.nutrients, source.per.nutrients);
  const meal = N.makeMeal({ id: 'm1', name: 'Usual breakfast', items: [N.mealItemFromEntry(source)], now: NOW });
  const [logged] = N.mealEntries(meal, { day: '2026-12-03', slot: 'breakfast', now: NOW, makeId: idMaker() });
  assert.equal(logged.mealName, 'Usual breakfast', 'D34: the name it was logged under');
  assert.equal(N.copyEntries([logged], { day: '2026-12-04', now: NOW, makeId: idMaker() })[0].mealName, 'Usual breakfast', 'and copies keep it');
  assert.equal(entry(oats, 60, 'g').mealName, null);
});

test('review 2026-12-03: the food log feeds Home\'s backup reminder', () => {
  const now = new Date('2026-12-21T12:00:00Z');
  const part = (at, deletedAt = null) => ({ foods: [], meals: [], entries: [{ id: 'e', updatedAt: at, createdAt: at }], deleted: deletedAt ? [{ store: 'entries', id: 'x', at: deletedAt }] : [] });
  assert.equal(N.foodBackupDue({ lastExport: null, part: null, now }), null, 'no food part read: nothing to say');
  assert.equal(N.foodBackupDue({ lastExport: null, part: { foods: [], meals: [], entries: [], deleted: [] }, now }), null, 'nothing logged');
  assert.deepEqual(N.foodBackupDue({ lastExport: null, part: part('2026-12-20T10:00:00Z'), now }), { reason: 'never' });
  assert.deepEqual(N.foodBackupDue({ lastExport: '2026-12-01T10:00:00Z', part: part('2026-12-05T10:00:00Z'), now }), { reason: 'old', days: 20 });
  assert.equal(N.foodBackupDue({ lastExport: '2026-12-01T10:00:00Z', part: part('2026-11-30T10:00:00Z'), now }), null, 'nothing changed since');
  assert.deepEqual(N.foodBackupDue({ lastExport: '2026-12-01T10:00:00Z', part: part('2026-11-30T10:00:00Z', '2026-12-02T00:00:00Z'), now }), { reason: 'old', days: 20 }, 'a deletion counts');
  assert.equal(N.foodBackupDue({ lastExport: '2026-12-10T10:00:00Z', part: part('2026-12-20T10:00:00Z'), now }), null, '14 days or less: no reminder yet');
  assert.equal(N.foodBackupDue({ lastExport: 'junk', part: part('2026-12-20T10:00:00Z'), now }).reason, 'never', 'an unreadable date is no backup');
});

test('tombstones and record checks', () => {
  assert.equal(N.settings.tombstones, 5000);
  assert.equal(N.tombstonesToDrop(5000), 0);
  assert.equal(N.tombstonesToDrop(5001), 1);
  assert.equal(N.tombstonesToDrop(12), 0);
  const good = entry(oats, 120, 'g');
  assert.ok(N.checkEntry(good));
  assert.ok(N.checkEntry(entry(bar, 1.5, 'serving')));
  for (const [why, bad] of [['no id', { ...good, id: '' }], ['bad day', { ...good, day: '2026-02-30' }], ['bad slot', { ...good, slot: 'brunch' }],
    ['negative', { ...good, kcal: -1 }], ['no name', { ...good, name: '' }], ['wrong unit', { ...good, unit: 'serving' }], ['no amount', { ...good, amount: 0 }],
    ['no per', { ...good, per: null }], ['a string', 'entry'], ['null', null]]) assert.equal(N.checkEntry(bad), false, why);
  const food = { ...oats, id: 'f1' };
  assert.ok(N.checkFood(food));
  assert.ok(N.checkFood(bar));
  for (const [why, bad] of [['bad base', { ...food, base: 'oz' }], ['no nutrients', { ...food, nutrients: null }], ['NaN', { ...food, nutrients: { ...food.nutrients, fat: NaN } }],
    ['bad serving', { ...food, servings: [{ label: '', size: 4 }] }], ['zero serving', { ...food, servings: [{ label: 'x', size: 0 }] }], ['no servings list', { ...food, servings: null }]]) assert.equal(N.checkFood(bad), false, why);
  assert.equal(N.upgrade(good), good, 'every record is still v1');
});

test('the page builds text with textContent only, and the storage creates every store at version 1 (D9, D31)', () => {
  const read = name => fs.readFileSync(path.join(__dirname, '..', name), 'utf8');
  for (const name of ['nutrition.js', 'nutrition-storage.js', 'nutrition-data.js']) {
    assert.ok(!/innerHTML|outerHTML|insertAdjacentHTML|document\.write/.test(read(name)), `${name} never parses text as markup`);
  }
  assert.ok(!/nutrition-in-use/.test(read('nutrition.js')), 'no flag in localStorage: Home shows its card always');
  const data = read('nutrition-data.js');
  assert.ok(!/localStorage|indexedDB|document\.|fetch\(/.test(data), 'nutrition-data.js reads no storage and touches no page');
  const storage = read('nutrition-storage.js');
  // The schema step itself, run on a stand-in database: every store, key path and index of the
  // Data and Storage note (D9), all at version 1.
  const sandbox = { window: { nutritionData: N } };
  vm.runInNewContext(storage, sandbox);
  const S = sandbox.window.nutritionStorage;
  const made = {};
  const fakeDb = { createObjectStore: (store, options) => {
    made[store] = { keyPath: options.keyPath, indexes: {} };
    return { createIndex: (index, keyPath) => { made[store].indexes[index] = keyPath; } };
  } };
  S.upgradeSchema(fakeDb, 0);
  assert.deepEqual(JSON.parse(JSON.stringify(made)), {
    foods: { keyPath: 'id', indexes: { barcode: 'barcode', lastUsedAt: 'lastUsedAt' } },
    meals: { keyPath: 'id', indexes: { lastUsedAt: 'lastUsedAt' } },
    entries: { keyPath: 'id', indexes: { day: 'day' } },
    targets: { keyPath: 'from', indexes: {} },
    measurements: { keyPath: 'id', indexes: { day: 'day', site: 'site' } },
    photos: { keyPath: 'id', indexes: { day: 'day' } },
    photoImages: { keyPath: 'id', indexes: {} },
    settings: { keyPath: 'key', indexes: {} },
    deleted: { keyPath: ['store', 'id'], indexes: { at: 'at' } },
  });
  const again = {};
  S.upgradeSchema({ createObjectStore: store => { again[store] = true; return { createIndex() {} }; } }, 1);
  assert.deepEqual(again, {}, 'a database already at version 1 is left alone');
  assert.equal(S.version, 1);
  assert.equal(typeof S.close, 'function', 'Home can close the connection after reading');
  assert.match(storage, /const tombstoned = new Set\(\['foods', 'meals', 'entries', 'photos'\]\);/, 'tombstones only for random ids');
  const worker = read('service-worker.js');
  for (const file of ['nutrition.html', 'nutrition.css', 'nutrition.js', 'nutrition-data.js', 'nutrition-storage.js']) assert.ok(worker.includes(`'${file}'`), `${file} is saved for offline`);
  assert.ok(read('app-navigation.js').includes("['nutrition.html', 'Food', 'fork-knife']"), 'the Food tab');
  const html = read('nutrition.html');
  assert.ok(html.indexOf('nutrition-data.js') < html.indexOf('nutrition-storage.js') && html.indexOf('nutrition-storage.js') < html.indexOf('nutrition.js"'), 'script order');
});

console.log(`PASS: nutrition, ${passed.length} tests.`);
