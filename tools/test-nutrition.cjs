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
  // Security pass (2026-12-18): a record is copied whole, so one far larger than the app makes is left out and counted.
  r = N.readNutrition({ entries: [{ ...entry(oats, 120, 'g'), id: 'big', unread: 'x'.repeat(100 * 1024) }, entry(oats, 120, 'g')] });
  assert.deepEqual([r.skipped.entries, r.data.entries.length], [1, 1]);
});

test('mergePlan: add-only, tombstones respected, measurements never blocked, the same file twice adds nothing (D9, D10)', () => {
  const file = N.readNutrition({
    foods: [{ ...oats, id: 'f-here', v: 1 }, { ...oats, id: 'f-new', v: 1 }, { ...oats, id: 'f-gone', v: 1 }],
    meals: [N.makeMeal({ id: 'm-new', name: 'M', items: [N.mealItemFromEntry(entry(oats, 60, 'g'))], now: NOW })],
    entries: [{ ...entry(oats, 120, 'g'), id: 'e-here' }, { ...entry(oats, 120, 'g'), id: 'e-new' }, { ...entry(oats, 120, 'g'), id: 'e-file-gone' }],
    targets: [{ from: '2026-12-01', v: 1, kcal: 2000, protein: 150, carbs: 200, fat: 60 }, { from: '2026-11-01', v: 1, kcal: 2100, protein: 150, carbs: 220, fat: 60 }],
    measurements: [{ id: '2026-12-02:waist', v: 1, day: '2026-12-02', site: 'waist', value: 84, unit: 'cm' }],
    settings: { profile: { sex: 'female' }, goal: { weight: 70, unit: 'kg', setOn: '2026-12-01' } },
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
  assert.deepEqual(plan.settings, { goal: { weight: 70, unit: 'kg', setOn: '2026-12-01' } }, 'a setting only where this browser has none');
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

// ---------- targets (2c): every worked example of the Targets note, to the number ----------
const calc = (sex, age, heightCm, weightKg, activity, goal, pacePercent = 0, bodyFat = null) => N.calculateTargets({ sex, age, heightCm, weightKg, activity, goal, pacePercent, bodyFat });
const fiveNumbers = c => [c.kcal, c.protein, c.fat, c.carbs];
const near = (actual, wanted, places, label) => assert.equal(Number(actual.toFixed(places)), wanted, `${label}: ${actual}`);

test('targets: the six worked examples (Targets note)', () => {
  // # | BMR | TDEE | change | kcal P F C | real pace
  const rows = [
    ['1 male 30 180 85 moderate lose 0.5', calc('male', 30, 180, 85, 'moderate', 'lose', 0.5), 1830, 2836.5, -467.5, [2370, 170, 66, 274], 0.424],
    ['2 female 40 165 70 light hold', calc('female', 40, 165, 70, 'light', 'hold'), 1370.25, 1884.09, 0, [1880, 112, 52, 241], 0],
    ['3 female 55 155 60 sitting lose 1', calc('female', 55, 155, 60, 'sitting', 'lose', 1), 1132.75, 1359.3, -660, [1200, 105, 36, 114], 0.145], // D51: protein held at 35 %
    ['4 male 25 175 70 very gain 0.25', calc('male', 25, 175, 70, 'very', 'gain', 0.25), 1673.75, 2887.22, 192.5, [3080, 112, 86, 464], -0.175],
    ['5 male 45 175 120 sitting lose 0.5', calc('male', 45, 175, 120, 'sitting', 'lose', 0.5), 2073.75, 2488.5, -660, [1870, 163, 72, 142], 0.562], // D51, worked below
    ['6 female 70 150 45 sitting lose 0.5', calc('female', 70, 150, 45, 'sitting', 'lose', 0.5), 876.5, 1051.8, -247.5, [1050, 90, 29, 107], 0.002],
  ];
  for (const [label, c, bmr, tdee, wanted, numbers, pace] of rows) {
    near(c.bmr, bmr, 2, `${label} BMR`);
    near(c.tdee, tdee, 2, `${label} TDEE`);
    near(c.wanted, wanted, 1, `${label} change wanted`);
    assert.deepEqual(fiveNumbers(c), numbers, `${label} kcal, protein, fat, carbs`);
    assert.equal(c.realPaceKg, pace, `${label} real pace`);
  }
  const [one, two, three, four, five, six] = rows.map(row => row[1]);
  assert.deepEqual([one.capApplied, one.floorApplied, one.noDeficit], [false, false, false], 'example 1: no cap, no floor');
  near(one.change, -467.5, 1, 'example 1 change');
  assert.equal(two.change, 0, 'hold: no change');
  // Example 3: wanted −660, capped at −339.8, then held at the 1,200 floor.
  assert.deepEqual([three.capApplied, three.floorApplied, three.noDeficit, three.floor], [true, true, false, 1200]);
  near(1359.3 * 0.25, 339.8, 1, 'example 3 cap');
  assert.equal(three.fatFloorApplied, true, 'example 3: fat on its floor, 0.6 × 60 = 36');
  // Example 3 under D51: 2.0 × 60 = 120 g would be 480 of 1,200 kcal (40 %), so protein is held at floor(0.35 × 1,200 / 4) = 105;
  // carbs (1,200 − 420 − 324) / 4 = 114.
  assert.deepEqual([three.proteinCapped, three.proteinWanted], [true, 120]);
  assert.equal(four.carbs, 464, '464.5 rounded down');
  // Example 5 under D51 (no body fat given): capped at −622.1, so 1,866.4, rounded to 1,870. Protein 2.0 × 120 = 240 g
  // would be 960 of 1,870 kcal (51 %): held at floor(0.35 × 1,870 / 4) = floor(163.6) = 163. Fat: a quarter is 51.9 g,
  // the floor 0.6 × 120 = 72 g, so 72. Carbs (1,870 − 652 − 648) / 4 = 142.5, rounded down to 142.
  assert.deepEqual([five.capApplied, five.floorApplied], [true, false]);
  near(five.change, -622.1, 1, 'example 5 capped change');
  assert.deepEqual([five.proteinCapped, five.proteinWanted, five.fatFloorApplied, five.fatFloor, five.method], [true, 240, true, 72, 'size']);
  // Example 6: the floor is above TDEE, so no deficit: the target is TDEE, never raised.
  assert.deepEqual([six.noDeficit, six.change], [true, 0]);
  // The real paces, worked as the note does.
  assert.equal(N.realPace(1359.3, 1200), 0.145);
  assert.equal(N.realPace(2488.5, 1870), 0.562);
});

test('targets: the extra checks (hold never floored, lb input, prefer not to say, carbs below 0)', () => {
  // Example 6 on Hold: the same 1,050 kcal (never floored upward), protein 1.6 × 45.
  assert.deepEqual(fiveNumbers(calc('female', 70, 150, 45, 'sitting', 'hold')), [1050, 72, 29, 125]);
  // 187.4 lb and 5 ft 11 in, not rounded before the formula.
  const read = N.readSetup({ sex: 'male', birthYear: '1996', ft: '5', inch: '11', weight: '187.4', activity: 'moderate', goal: 'lose', pace: '0.5' }, { unit: 'lb', year: 2026 });
  assert.equal(read.ok, true);
  near(read.values.weightKg, 85.0033, 4, 'lb to kg');
  near(read.values.heightCm, 180.34, 2, 'in to cm');
  assert.equal(read.values.age, 30);
  const lb = N.calculateTargets(read.values);
  near(lb.bmr, 1832.16, 2, 'lb BMR');
  near(lb.tdee, 2839.85, 2, 'lb TDEE');
  assert.deepEqual(fiveNumbers(lb), [2370, 170, 66, 274]);
  // Prefer not to say: s = −78, the 1,500 floor.
  const unsaid = calc('unsaid', 40, 165, 70, 'light', 'hold');
  near(unsaid.bmr, 1453.25, 2, 'prefer not to say BMR');
  near(unsaid.tdee, 1998.2, 1, 'prefer not to say TDEE');
  assert.deepEqual(fiveNumbers(unsaid), [2000, 112, 56, 262]);
  assert.equal(calc('unsaid', 40, 165, 70, 'light', 'lose', 1).floor, 1500, 'prefer not to say uses the 1,500 floor on Lose');
  assert.equal(calc('unsaid', 60, 150, 50, 'sitting', 'lose', 1).kcal, 1270, 'the 1,500 floor is above TDEE 1,271.4: TDEE is used, never raised');
  assert.equal(calc('unsaid', 50, 160, 60, 'sitting', 'lose', 1).kcal, 1500, 'prefer not to say held at 1,500 (TDEE 1,526.4, capped 1,144.8)');
  assert.equal(calc('female', 50, 160, 60, 'sitting', 'lose', 1).kcal, 1200, 'the same answers as female are held at 1,200 (TDEE 1,426.8, capped 1,070.1)');
  // Carbs below 0 (a hand edit): calories edited to 1,000 with protein 220 and the fat floor 36.
  const edit = N.editTargets({ kcal: 1000, protein: 220, carbs: 99, fat: 60 }, 'kcal', 36);
  assert.deepEqual([edit.kcal, edit.protein, edit.carbs, edit.fat, edit.lowered], [1000, 169, 0, 36, ['fat', 'protein']]);
  assert.equal(N.loweredText(edit.lowered, edit), 'Carbs would have gone below 0. Fat went down to its lowest, 36 g. Protein was lowered to 169 g. Carbs are 0 g.');
  assert.deepEqual(N.fitMacros({ kcal: 1000, protein: 220, fat: 36, fatFloor: 36 }), { protein: 169, carbs: 0, fat: 36, lowered: ['protein'] }, 'fat already on its floor');
  // D42: when dropping the fat leaves room, carbs are what is left (1,000 − 400 − 324 = 276 kcal, 69 g), not held at 0.
  assert.deepEqual(N.fitMacros({ kcal: 1000, protein: 100, fat: 80, fatFloor: 36 }), { protein: 100, carbs: 69, fat: 36, lowered: ['fat'] }, 'lowering fat is enough');
  assert.deepEqual(N.fitMacros({ kcal: 200, protein: 100, fat: 40, fatFloor: 36 }), { protein: 0, carbs: 0, fat: 22, lowered: ['fat', 'protein'] }, 'fat alone over the target');
  assert.deepEqual(N.fitMacros({ kcal: 1000, protein: 100, fat: 50, fatFloor: 36 }), { protein: 100, carbs: 37, fat: 50, lowered: [] }, 'carbs not below 0: nothing lowered');
});

test('targets: the floor only limits a deficit, the 25 % cap, Hold and Gain never floored (D12, D13)', () => {
  // A small woman whose TDEE is under 1,200: Gain still adds its surplus to TDEE, Hold is TDEE.
  const gain = calc('female', 70, 150, 45, 'sitting', 'gain', 0.5);
  near(gain.tdee, 1051.8, 1, 'TDEE');
  assert.equal(gain.kcal, 1300, '1,051.8 + 247.5 = 1,299.3, rounded to 1,300');
  assert.equal(gain.floorApplied, false);
  assert.equal(calc('female', 70, 150, 45, 'sitting', 'hold').kcal, 1050, 'hold never raised to the floor');
  // 80, 145 cm, 40 kg, Gain 0.25 %: TDEE 894.3 + 110 = 1,004.3, so 1,000, under the 1,200 floor and never raised.
  assert.deepEqual(fiveNumbers(calc('female', 80, 145, 40, 'sitting', 'gain', 0.25)), [1000, 64, 28, 123], 'gain never raised to the floor');
  assert.deepEqual(N.targetSettings.paces, { lose: [0.25, 0.5, 0.75, 1], gain: [0.25, 0.5] }, 'the paces offered');
  // The cap: 1 % of 120 kg is 1,320 a day wanted, capped at a quarter of 2,488.5.
  const capped = calc('male', 45, 175, 120, 'sitting', 'lose', 1);
  assert.equal(capped.kcal, 1870, 'the cap gives the same target as 0.5 % here');
  assert.equal(capped.capApplied, true);
  const uncapped = calc('male', 30, 180, 85, 'very', 'lose', 0.25);
  assert.equal(uncapped.capApplied, false);
  assert.ok(uncapped.kcal < uncapped.tdee);
  // A floor never above TDEE on Lose: a target never ends above maintenance.
  for (const [sex, age, h, w, act] of [['female', 80, 145, 40, 'sitting'], ['male', 90, 150, 40, 'sitting'], ['unsaid', 85, 150, 42, 'sitting']]) {
    for (const pace of N.targetSettings.paces.lose) {
      const c = calc(sex, age, h, w, act, 'lose', pace);
      assert.ok(c.kcal <= Math.round(c.tdee / 10) * 10, `${sex} lose ${pace}: ${c.kcal} is not above TDEE ${c.tdee}`);
    }
  }
  // Activity multipliers, and nothing preset.
  assert.deepEqual(N.activities.map(a => [a.key, a.factor]), [['sitting', 1.2], ['light', 1.375], ['moderate', 1.55], ['very', 1.725], ['extreme', 1.9]]);
  assert.equal(N.calculateTargets({ sex: 'male', age: 30, heightCm: 180, weightKg: 85, activity: null, goal: 'hold', pacePercent: 0 }), null, 'no activity: no result');
  // Protein by goal on body weight, the 35 % cap (D51), the fat rule on body weight, carbs rounded down, under 50 g flagged.
  assert.equal(calc('male', 30, 180, 85, 'moderate', 'gain', 0.25).protein, 136, '1.6 × 85 when gaining');
  // The cap at its edge: 1,200 kcal allows floor(105) = 105 g. 52.5 kg would want 105 g: not capped. 53 kg wants 106: held.
  assert.deepEqual([calc('female', 51, 160, 52.5, 'sitting', 'lose', 1).protein, calc('female', 51, 160, 52.5, 'sitting', 'lose', 1).proteinCapped], [105, false]);
  assert.deepEqual([calc('female', 51, 160, 53, 'sitting', 'lose', 1).protein, calc('female', 51, 160, 53, 'sitting', 'lose', 1).proteinCapped], [105, true]);
  assert.equal(calc('male', 30, 180, 85, 'moderate', 'lose', 0.5).lowCarbs, false);
  assert.deepEqual([calc('female', 80, 150, 70, 'sitting', 'lose', 1).protein, calc('female', 80, 150, 70, 'sitting', 'lose', 1).carbs], [105, 100], '140 g held at 105; fat 42 (0.6 × 70)');
  // D59 and D60 (review 2026-12-03): female 30, 155 cm, 111 kg, 55 % body fat, Lose 1 %. Lean 49.95, BMR 1,448.92, TDEE
  // 1,738.70, capped to 1,304.0, so 1,300. Protein 2.5 × 49.95 = 125 would be 38 % of 1,300: held at floor(113.75) = 113.
  // Fat: a quarter is 36.1, the floor 0.75 × 49.95 = 37.5, so 37. Carbs (1,300 − 452 − 333) / 4 = 128.75, so 128.
  // Before the two rulings: 125 P, 67 F, 49 C (the fat floor on body weight squeezed the carbs).
  const heavy = calc('female', 30, 155, 111, 'sitting', 'lose', 1, 55);
  assert.deepEqual([heavy.kcal, heavy.protein, heavy.fat, heavy.carbs, heavy.lowCarbs, heavy.proteinCapped, heavy.proteinWanted, heavy.fatFloorApplied], [1300, 113, 37, 128, false, true, 125, true]);
  const heavyInputs = { sex: 'female', age: 30, heightCm: 155, weightKg: 111, activity: 'sitting', goal: 'lose', pacePercent: 1, bodyFat: 55 };
  assert.deepEqual([N.targetReasons(heavyInputs, heavy, 'kg').protein, N.targetReasons(heavyInputs, heavy, 'kg').fat],
    ['Held at 35 % of your calories (2.5 g per kg of lean mass would be 125 g).', 'At least 0.75 g per kg of lean mass.']);
  assert.equal(N.targetReasons(heavyInputs, heavy, 'kg').bodyFat, 'Worked out from 55 % body fat: about 50 kg lean, 61 kg fat.', 'the result echoes the body fat');
  // A woman of 120 kg at 50 %, 160 cm, mostly sitting, Lose 0.5 %: 1,500 / 131 P / 45 F / 142 C (the reviewer's figures).
  assert.deepEqual(fiveNumbers(calc('female', 30, 160, 120, 'sitting', 'lose', 0.5, 50)), [1500, 131, 45, 142]);
  // The cap now binds with body fat too: 85 kg at 12 %, mostly sitting, Lose 0.5 %: 2.5 × 74.8 = 187 is held at 168.
  assert.deepEqual([calc('male', 30, 180, 85, 'sitting', 'lose', 0.5, 12).kcal, calc('male', 30, 180, 85, 'sitting', 'lose', 0.5, 12).protein], [1920, 168]);
  // The cap is worked from the rounded calories: male 15, 120 cm, 60 kg, 8 %, mostly sitting, Lose 0.5 %: 1,544.78 rounds
  // to 1,540, so floor(0.35 × 1,540 / 4) = 134 (from 1,544.78 it would be 135).
  const rounded = calc('male', 15, 120, 60, 'sitting', 'lose', 0.5, 8);
  assert.deepEqual([rounded.kcal, rounded.protein, rounded.proteinCapped], [1540, 134, true]);
  // Low carbs: the note says why. Without body fat at extreme answers the fat floor can still squeeze them: female 120,
  // 120 cm, 140 kg, mostly sitting, Lose 1 %: 1,250 / 109 P / 84 F / 14 C, with the fat floor the cause.
  const short = calc('female', 120, 120, 140, 'sitting', 'lose', 1);
  assert.deepEqual([short.kcal, short.protein, short.fat, short.carbs, short.lowCarbs, short.fatFloorApplied], [1250, 109, 84, 14, true, true]);
  assert.equal(N.targetReasons({ sex: 'female', age: 120, heightCm: 120, weightKg: 140, activity: 'sitting', goal: 'lose', pacePercent: 1 }, short, 'kg').lowCarbs,
    'This split is low in carbs, because fat is at its lowest for your size.');
  assert.deepEqual([N.lowCarbsText(49), N.lowCarbsText(50), N.lowCarbsText(49, true), N.lowCarbsText(null)],
    ['This split is low in carbs. You may want to lower the protein.', null, 'This split is low in carbs, because fat is at its lowest for your size.', null]);
  // The largest result without body fat, at a count of 15, stays inside what a target record may hold.
  const most = calc('male', 15, 230, 300, 'extreme', 'gain', 0.5);
  assert.deepEqual([most.kcal, most.protein, most.fat, most.carbs, most.tooHigh], [9950, 480, 276, 1386, false]);
  // Exactly 10,000 kcal is allowed (male 15, 120 cm, 215 kg, 8 %, extremely active, Gain 0.5 %: 10,003.2 rounds to 10,000).
  assert.deepEqual([calc('male', 15, 120, 215, 'extreme', 'gain', 0.5, 8).kcal, calc('male', 15, 120, 215, 'extreme', 'gain', 0.5, 8).tooHigh], [10000, false]);  // With body fat, extreme answers can pass 10,000 kcal: flagged, and the setup refuses them (D55).
  assert.equal(calc('male', 15, 230, 300, 'extreme', 'gain', 0.5, 3).tooHigh, true);
  assert.ok(most.kcal <= N.targetSettings.most.kcal && [most.protein, most.carbs, most.fat].every(g => g <= N.targetSettings.most.grams));
});

test('targets: the worked examples with body fat, the 35 % cap, and under 18 (D51 to D54, the owner\'s direction 2026-12-03)', () => {
  const rows = calcResult => [calcResult.bmr, calcResult.tdee, calcResult.kcal, calcResult.protein, calcResult.fat, calcResult.carbs, calcResult.realPaceKg];
  // 7. A lean lifter: male, 30, 180 cm, 85 kg, 12 % body fat, moderately active. Lean mass 85 × 0.88 = 74.8 kg.
  //    BMR 370 + 21.6 × 74.8 = 1,985.68; TDEE × 1.55 = 3,077.80.
  //    Lose 0.5 %: less 467.5 (cap 769.5 not reached), 2,610.3, so 2,610; protein 2.5 × 74.8 = 187; fat 2,610 / 4 / 9 = 72.5,
  //    so 73 (floor 51); carbs (2,610 − 748 − 657) / 4 = 301.25, so 301; real pace (3,077.80 − 2,610) × 7 / 7,700 = 0.425.
  const leanLose = calc('male', 30, 180, 85, 'moderate', 'lose', 0.5, 12);
  assert.deepEqual(rows(leanLose), [1985.68, 3077.8, 2610, 187, 73, 301, 0.425]);
  assert.deepEqual([leanLose.method, leanLose.leanKg, leanLose.proteinCapped], ['lean', 74.8, false]);
  //    Gain 0.25 %: plus 233.75, 3,311.6, so 3,310; protein 2.0 × 74.8 = 149.6, so 150; fat 91.9, so 92;
  //    carbs (3,310 − 600 − 828) / 4 = 470.5, so 470; real pace −0.211.
  assert.deepEqual(rows(calc('male', 30, 180, 85, 'moderate', 'gain', 0.25, 12)), [1985.68, 3077.8, 3310, 150, 92, 470, -0.211]);
  // 8. High body fat: female, 45, 165 cm, 100 kg, 42 %, lightly active, Lose 0.5 %. Lean 58 kg. BMR 370 + 21.6 × 58 = 1,622.8;
  //    TDEE × 1.375 = 2,231.35; less 550 (cap 557.8), 1,681.35, so 1,680; protein 2.5 × 58 = 145; fat: a quarter is 46.7, the
  //    floor 0.75 × 58 = 43.5 (D59), so 46.7 rounds to 47; carbs (1,680 − 580 − 423) / 4 = 169.25, so 169; real pace 0.501.
  //    Before (D59): fat 60 from 0.6 × 100 kg of body weight, carbs 140.
  assert.deepEqual(rows(calc('female', 45, 165, 100, 'light', 'lose', 0.5, 42)), [1622.8, 2231.35, 1680, 145, 47, 169, 0.501]);
  // 9. Under the Lose line: male, 25, 175 cm, 70 kg, 6 % (under 8 %): Lose is refused in the setup; Hold, very active:
  //    lean 65.8, BMR 1,791.28, TDEE 3,089.96, 3,090; protein 2.0 × 65.8 = 131.6, so 132; fat 85.8, so 86; carbs 447.
  assert.equal(N.lowBodyFat(6, 'male'), true);
  assert.deepEqual(rows(calc('male', 25, 175, 70, 'very', 'hold', 0, 6)), [1791.28, 3089.96, 3090, 132, 86, 447, 0]);
  // 10. The 35 % cap, no body fat: female, 51, 160 cm, 75 kg, mostly sitting, Lose 0.5 %. BMR 1,334, TDEE 1,600.8; the
  //     deficit 412.5 is capped at 400.2, so 1,200.6, rounded to 1,200. Protein 2.0 × 75 = 150 g would be half the calories:
  //     held at floor(0.35 × 1,200 / 4) = 105. Fat: the floor 0.6 × 75 = 45. Carbs (1,200 − 420 − 405) / 4 = 93.75, so 93.
  const capped = calc('female', 51, 160, 75, 'sitting', 'lose', 0.5);
  assert.deepEqual(rows(capped), [1334, 1600.8, 1200, 105, 45, 93, 0.364]);
  assert.deepEqual([capped.proteinCapped, capped.proteinWanted, capped.capApplied, capped.floorApplied], [true, 150, true, false]);
  assert.equal(N.targetReasons({ sex: 'female', age: 51, heightCm: 160, weightKg: 75, activity: 'sitting', goal: 'lose', pacePercent: 0.5 }, capped, 'kg').protein,
    'Held at 35 % of your calories (2.0 g per kg of body weight would be 150 g).');
  // The lines say where resting energy came from, and protein's base.
  const lifter = { sex: 'male', age: 30, heightCm: 180, weightKg: 85, activity: 'moderate', goal: 'lose', pacePercent: 0.5, bodyFat: 12 };
  const lines = N.targetReasons(lifter, leanLose, 'kg');
  assert.deepEqual([lines.kcal, lines.protein, lines.underEighteen], ['Your body uses about 3,078 kcal a day: 1,986 at rest (from your lean mass), times 1.55 for moderately active. Less 468 a day for your pace.',
    '2.5 g per kg of lean mass (74.8 kg), for losing.', null]);
  assert.equal(N.targetReasons(lifter, leanLose, 'lb').protein, '2.5 g per kg of lean mass (164.9 lb), for losing.');
  // Under 18 (the owner's direction, D52): exactly the adult maths for the same answers, and one sentence. 17 and 30 with the
  // same body (Mifflin takes the age, so the age is held the same by giving body fat): the same numbers.
  const teen = calc('male', 17, 180, 90, 'sitting', 'lose', 1, 20);
  const adult = calc('male', 30, 180, 90, 'sitting', 'lose', 1, 20);
  assert.deepEqual(rows(teen), rows(adult), 'the same numbers under 18');
  assert.deepEqual([teen.floor, teen.capApplied, teen.minor, adult.minor], [1500, adult.capApplied, true, false]);
  //    Without body fat, the only difference is the age term of the formula: 17, male, 180 cm, 90 kg, Lose 1 %: BMR 1,945,
  //    TDEE 2,334, capped at a quarter (583.5), 1,750.5, so 1,750 (not held at any higher floor), every pace offered.
  assert.equal(calc('male', 17, 180, 90, 'sitting', 'lose', 1).kcal, 1750);
  const say = age => N.targetReasons({ sex: 'male', age, heightCm: 180, weightKg: 90, activity: 'sitting', goal: 'lose', pacePercent: 1 }, calc('male', age, 180, 90, 'sitting', 'lose', 1), 'kg');
  assert.equal(say(17).underEighteen, 'You\'re under 18, so treat these numbers as a rough guide and check them with a parent or doctor.');
  assert.equal(say(18).underEighteen, N.targetSettings.underEighteenText, '18 by the count may still be 17');
  assert.equal(say(19).underEighteen, null, 'certainly 18: no sentence');
  assert.equal(say(17).pace, 'Your deficit is capped at a quarter of your daily energy. At this target you would lose about 0.53 kg a week.', 'the adult cap and words');
  assert.deepEqual([N.floorFor('male'), N.floorFor('female'), N.floorFor('unsaid'), N.floorFor(null)], [1500, 1200, 1500, 1500]);
  // No other under-18 rule or text anywhere: the settings hold only the two ages and the sentence.
  assert.deepEqual(Object.keys(N.targetSettings).filter(key => /minor|teen|eighteen|growing|young/i.test(key)), ['underEighteenText']);
  const sources = ['nutrition-data.js', 'nutrition.js', 'home-nutrition.js'].map(name => fs.readFileSync(path.join(__dirname, '..', name), 'utf8')).join('\n');
  const shown = sources.split('\n').filter(line => !line.trim().startsWith('//') && /under 18/i.test(line));
  assert.equal(shown.length, 1, 'on screen, "under 18" is only in the one sentence');
  // "a tenth of your calories" is Keto's carbs reason (Diet Styles note), the same at every age.
  assert.ok(!/still growing|a tenth(?! of your calories)|slowest pace/i.test(sources), 'none of the removed limits is left');
});
test('targets: the setup\'s answers, the age gate, body fat and the ranges (D29, D50, D53)', () => {
  const ok = { sex: 'female', birthYear: '1986', cm: '165', weight: '70', activity: 'light', goal: 'hold', pace: '' };
  const r = (raw, unit = 'kg') => N.readSetup({ ...ok, ...raw }, { unit, year: 2026 });
  assert.equal(r({}).ok, true);
  assert.deepEqual(r({}).values, { sex: 'female', birthYear: 1986, age: 40, heightCm: 165, weightKg: 70, bodyFat: null, activity: 'light', goal: 'hold', pacePercent: 0 });
  assert.equal(N.ageFrom(1986, 2026), 40, 'this year minus the birth year');
  // Nothing preselected: sex, activity and goal must be picked.
  assert.deepEqual(Object.keys(r({ sex: null, activity: null, goal: null }).errors), ['sex', 'activity', 'goal']);
  // The age gate at 14 (the owner's direction, D50): the count is one year high before your birthday, so calculated
  // targets need a count of 15 (certainly 14). Born 2012 (count 14, may be 13): typed by hand. 2011 (15): calculated.
  const age = year => r({ birthYear: String(year) });
  assert.deepEqual([2012, 2011, 2008, 2007].map(y => [age(y).values.age, age(y).underAge, age(y).minor]), [[14, true, true], [15, false, true], [18, false, true], [19, false, false]]);
  // Under 18: every goal and pace, as for an adult.
  assert.equal(r({ birthYear: '2011', goal: 'lose', pace: '1' }).ok, true);
  // Body fat (D53): optional, 3 to 60 %, whole or one decimal.
  assert.equal(r({ bodyFat: '' }).values.bodyFat, null, 'blank is allowed');
  assert.equal(r({ bodyFat: '18,5' }).values.bodyFat, 18.5, 'a decimal comma');
  assert.equal(r({ bodyFat: '3' }).ok, true);
  assert.equal(r({ bodyFat: '60' }).ok, true);
  assert.equal(r({ bodyFat: '2.9' }).errors.bodyFat, 'Use a body fat from 3 to 60 %, or leave it blank.');
  assert.equal(r({ bodyFat: '60.1' }).errors.bodyFat, 'Use a body fat from 3 to 60 %, or leave it blank.');
  assert.equal(r({ bodyFat: '18.25' }).errors.bodyFat, 'Use a whole number or one decimal, like 18.5.');
  assert.equal(r({ bodyFat: 'lots' }).errors.bodyFat, 'Use a number, like 18.5, or leave it blank.');
  // Optional 3: a lean mass under 20 kg cannot be right (30 kg at 60 % is 12 kg): refused, as at the high end.
  assert.equal(r({ weight: '30', bodyFat: '60' }).errors.bodyFat, 'With this weight and body fat your lean mass would be under 20 kg, which cannot be right. Check both numbers.');
  assert.equal(r({ weight: '50', bodyFat: '60' }).ok, true, '50 kg at 60 % is 20 kg lean: allowed');
  assert.equal(r({ weight: '49.9', bodyFat: '60' }).errors.bodyFat !== undefined, true);
  assert.equal(r({ cm: '', ft: '5', inch: '5', weight: '66', bodyFat: '60' }, 'lb').errors.bodyFat, 'With this weight and body fat your lean mass would be under 44 lb, which cannot be right. Check both numbers.');
  // The Lose guard (D54): under 8 % (male), 16 % (female), 12 % (prefer not to say), Lose is not offered.
  const guard = 'Losing weight isn\'t offered at this body fat. You can maintain or gain.';
  const lose = (sex, bodyFat) => r({ sex, bodyFat, goal: 'lose', pace: '0.5' });
  assert.deepEqual([['male', '7.9'], ['male', '8'], ['female', '15.9'], ['female', '16'], ['unsaid', '11.9'], ['unsaid', '12']].map(([sex, bf]) => [lose(sex, bf).lowFat, lose(sex, bf).errors.goal ?? null]),
    [[true, guard], [false, null], [true, guard], [false, null], [true, guard], [false, null]]);
  assert.equal(r({ sex: 'male', bodyFat: '5', goal: 'gain', pace: '0.25' }).ok, true, 'Gain is still offered');
  assert.equal(r({ sex: 'male', bodyFat: '5', goal: 'hold' }).ok, true, 'and Hold');
  assert.equal(lose('male', '').ok, true, 'no body fat: no gate');
  // Answers that would come to more than a record may hold are refused, with what to check (D55).
  assert.equal(N.readSetup({ sex: 'male', birthYear: '2007', cm: '230', weight: '300', bodyFat: '3', activity: 'extreme', goal: 'gain', pace: '0.5' }, { unit: 'kg', year: 2026 }).errors.bodyFat,
    'With this weight and body fat the estimate is over 10,000 kcal a day, more than the app can set. Check both numbers.');  // Whole-number fields: a decimal mark is a typo there (optional 6).
  assert.equal(r({ birthYear: '1986.5' }).errors.birthYear, 'Use a whole number.');
  assert.equal(r({ cm: '', ft: '5.11', inch: '', weight: '154' }, 'lb').errors.height, 'Use whole feet, then inches, like 5 ft 11 in.');
  assert.equal(r({ birthYear: '2027' }).errors.birthYear, 'Use a year from 1906 to 2026.');
  assert.equal(r({ birthYear: '1905' }).errors.birthYear, 'Use a year from 1906 to 2026.');

  // Ranges: 120 to 230 cm, 30 to 300 kg; 3 ft 11 in to 7 ft 6 in, 66 to 661 lb.
  assert.equal(r({ cm: '119.9' }).errors.height, 'Use a height from 120 to 230 cm.');
  assert.equal(r({ cm: '230' }).ok, true);
  assert.equal(r({ cm: '231' }).errors.height, 'Use a height from 120 to 230 cm.');
  assert.equal(r({ weight: '29.9' }).errors.weight, 'Use a weight from 30 to 300 kg.');
  assert.equal(r({ weight: '300' }).ok, true);
  assert.equal(r({ weight: '300.1' }).errors.weight, 'Use a weight from 30 to 300 kg.');
  const lb = raw => r({ cm: '', ft: '5', inch: '5', weight: '154', ...raw }, 'lb');
  assert.equal(lb({}).ok, true);
  assert.equal(lb({ ft: '3', inch: '10' }).errors.height, 'Use a height from 3 ft 11 in to 7 ft 6 in.');
  assert.equal(lb({ ft: '3', inch: '11' }).ok, true);
  assert.equal(lb({ ft: '7', inch: '6' }).ok, true);
  assert.equal(lb({ ft: '7', inch: '7' }).errors.height, 'Use a height from 3 ft 11 in to 7 ft 6 in.');
  assert.equal(lb({ ft: '5', inch: '12' }).errors.height, 'Inches go from 0 to 11.');
  assert.equal(lb({ inch: '' }).values.heightCm, 60 * 2.54, 'blank inches are 0');
  assert.equal(lb({ weight: '65.9' }).errors.weight, 'Use a weight from 66 to 661 lb.');
  assert.equal(lb({ weight: '661' }).ok, true);
  assert.equal(lb({ weight: '661.1' }).errors.weight, 'Use a weight from 66 to 661 lb.');
  // A decimal comma, and paces per goal.
  near(r({ weight: '72,5' }).values.weightKg, 72.5, 1, 'decimal comma');
  assert.equal(r({ goal: 'lose', pace: '0.75' }).values.pacePercent, 0.75);
  assert.equal(r({ goal: 'gain', pace: '0.75' }).errors.pace, 'Pick a pace.', 'Gain goes to 0.5 % only');
  assert.equal(r({ goal: 'lose', pace: '' }).errors.pace, 'Pick a pace.');
  assert.deepEqual([N.targetSettings.startPace.lose, N.targetSettings.startPace.gain], [0.5, 0.25]);
  // The pace in your unit.
  assert.equal(N.paceText(0.5, 85.0033, 'lb'), 'about 0.9 lb a week');
  assert.equal(N.paceText(0.5, 85, 'kg'), 'about 0.43 kg a week');
  assert.equal(N.weekly(0.145, 'lb'), '0.3 lb');
  assert.equal(N.weekly(-0.175, 'kg'), '0.18 kg', 'a gain shows without its sign');
});

test('targets: the reasons and the messages, in the note\'s words', () => {
  const inputs = (sex, goal, pace, extra = {}) => ({ sex, age: 30, heightCm: 180, weightKg: 85, activity: 'moderate', goal, pacePercent: pace, ...extra });
  const say = (i, unit = 'kg') => N.targetReasons(i, N.calculateTargets(i), unit);
  const one = say(inputs('male', 'lose', 0.5));
  assert.equal(one.kcal, 'Your body uses about 2,837 kcal a day: 1,830 at rest (from your height, weight and age), times 1.55 for moderately active. Less 468 a day for your pace.');
  assert.equal(one.pace, 'At this target you would lose about 0.42 kg a week.');
  assert.equal(one.protein, '2.0 g per kg of body weight, for losing.');
  assert.equal(one.fat, 'A quarter of your calories.');
  assert.equal(one.lowCarbs, null);
  const five = { sex: 'male', age: 45, heightCm: 175, weightKg: 120, activity: 'sitting', goal: 'lose', pacePercent: 0.5 };
  assert.equal(say(five).pace, 'Your deficit is capped at a quarter of your daily energy. At this target you would lose about 0.56 kg a week.');
  assert.equal(say(five).protein, 'Held at 35 % of your calories (2.0 g per kg of body weight would be 240 g).');
  assert.equal(say(five).fat, 'At least 0.6 g per kg of body weight.');
  const three = { sex: 'female', age: 55, heightCm: 155, weightKg: 60, activity: 'sitting', goal: 'lose', pacePercent: 1 };
  assert.equal(say(three, 'lb').pace, 'Your target is held at 1,200 kcal, the lowest this app sets. At this target you would lose about 0.3 lb a week.');
  assert.equal(say(three).fat, 'At least 0.6 g per kg of body weight.');
  const six = { sex: 'female', age: 70, heightCm: 150, weightKg: 45, activity: 'sitting', goal: 'lose', pacePercent: 0.5 };
  assert.equal(say(six).pace, 'Your estimated needs are already at or below the lowest target this app sets, so it has not set a deficit.');
  assert.equal(say({ ...six, goal: 'hold', pacePercent: 0 }).pace, 'This is your estimated daily energy, so your weight should hold steady.');
  assert.equal(say(inputs('male', 'gain', 0.25)).pace, 'At this target you would gain about 0.21 kg a week.', '(2,836.5 − 3,070) × 7 / 7,700 = −0.212');
  const four = { sex: 'male', age: 25, heightCm: 175, weightKg: 70, activity: 'very', goal: 'gain', pacePercent: 0.25 };
  assert.equal(say(four).pace, 'At this target you would gain about 0.18 kg a week.', 'example 4: −0.175');
  assert.equal(say(inputs('male', 'gain', 0.25)).protein, '1.6 g per kg of body weight, for gaining.');
});

test('targets: hand edits, the floor caution, and what a record holds', () => {
  // Calories edited: carbs only. A macro edited: calories follow.
  const start = { kcal: 2370, protein: 170, carbs: 274, fat: 66 };
  assert.deepEqual(N.editTargets({ ...start, kcal: 2000 }, 'kcal', 51), { kcal: 2000, protein: 170, carbs: 181, fat: 66, lowered: [] });
  assert.deepEqual(N.editTargets({ ...start, protein: 200 }, 'protein', 51), { kcal: 2490, protein: 200, carbs: 274, fat: 66, lowered: [] });
  assert.deepEqual(N.editTargets({ ...start, fat: 80 }, 'fat', 51), { kcal: 2496, protein: 170, carbs: 274, fat: 80, lowered: [] });
  // The typed numbers: calories needed, nothing over the limits, macros never more than the calories.
  const typed = (kcal, protein = '', carbs = '', fat = '') => N.readTargetNumbers({ kcal, protein, carbs, fat });
  assert.deepEqual(typed('2370', '170', '274', '66'), { ok: true, errors: {}, values: start });
  assert.deepEqual(typed('1800'), { ok: true, errors: {}, values: { kcal: 1800, protein: null, carbs: null, fat: null } }, 'a blank macro is no target');
  assert.equal(typed('').errors.kcal, 'Type a calorie target.');
  assert.equal(typed('0').errors.kcal, 'Use a number above 0.');
  assert.equal(typed('10001').errors.kcal, 'That is more than 10,000.');
  assert.equal(typed('10000', '2501').errors.protein, 'That is more than 2,500.');
  assert.equal(typed('1,800').errors.kcal, 'Type it without a comma, like 1200.');
  assert.equal(typed('2000', '150', '300', '70').errors.kcal, 'Protein, carbs and fat come to 2,430 kcal, more than 2,000. Lower one of them, or raise the calories.');
  assert.equal(typed('2000', '150,4', '', '').values.protein, 150, 'whole grams');
  // Under the floor: a caution, never a refusal.
  assert.deepEqual([N.belowFloor(1199, 'female'), N.belowFloor(1200, 'female'), N.belowFloor(1499, 'male'), N.belowFloor(1499, 'unsaid'), N.belowFloor(1499, null), N.belowFloor(1500, 'male')], [true, false, true, true, true, false]);
  assert.equal(typed('900').ok, true, 'a hand-typed target under the floor still saves');
  // The record: calculated and unedited, edited, typed by hand, and off.
  const i = { sex: 'male', birthYear: 1996, age: 30, heightCm: 180, weightKg: 85, activity: 'moderate', goal: 'lose', pacePercent: 0.5 };
  const c = N.calculateTargets(i);
  const rec = N.targetRecord({ from: '2026-12-03', now: NOW, values: start, calc: c, inputs: i });
  assert.deepEqual(rec, { from: '2026-12-03', v: 1, kcal: 2370, protein: 170, carbs: 274, fat: 66, edited: false,
    inputs: { sex: 'male', birthYear: 1996, age: 30, heightCm: 180, weightKg: 85, activity: 'moderate', goal: 'lose', pacePercent: 0.5, bodyFat: null },
    worked: { bmr: 1830, tdee: 2836.5, change: -467.5, realPaceKg: 0.424, floorApplied: false, capApplied: false, noDeficit: false }, createdAt: NOW });
  const edited = N.targetRecord({ from: '2026-12-03', now: NOW, values: { ...start, kcal: 2000, carbs: 181 }, calc: c, inputs: i });
  assert.deepEqual([edited.edited, edited.worked.realPaceKg], [true, 0.76], 'the real pace follows the edited target: (2,836.5 − 2,000) × 7 / 7,700');
  const hold = { ...i, goal: 'hold', pacePercent: 0 };
  assert.equal(N.targetRecord({ from: '2026-12-03', now: NOW, values: N.calculateTargets(hold), calc: N.calculateTargets(hold), inputs: hold }).worked.realPaceKg, 0, 'hold shows 0');
  const hand = N.targetRecord({ from: '2026-12-03', now: NOW, values: { kcal: 1800, protein: 120, carbs: null, fat: null } });
  assert.deepEqual([hand.edited, hand.inputs, hand.worked, hand.carbs], [true, null, null, null]);
  assert.deepEqual(N.offTarget({ from: '2026-12-04', now: NOW }), { from: '2026-12-04', v: 1, off: true, createdAt: NOW });
});

test('targets: records are checked on read and in a file, and round-trip a backup', () => {
  const i = { sex: 'female', birthYear: 1986, age: 40, heightCm: 165, weightKg: 70, activity: 'light', goal: 'hold', pacePercent: 0 };
  const c = N.calculateTargets(i);
  const good = N.targetRecord({ from: '2026-12-01', now: NOW, values: c, calc: c, inputs: i });
  const hand = N.targetRecord({ from: '2026-12-02', now: NOW, values: { kcal: 1800, protein: null, carbs: null, fat: null } });
  const off = N.offTarget({ from: '2026-12-03', now: NOW });
  const most = N.calculateTargets({ sex: 'male', age: 18, heightCm: 230, weightKg: 300, activity: 'extreme', goal: 'gain', pacePercent: 0.5 });
  const largest = N.targetRecord({ from: '2026-12-04', now: NOW, values: most, calc: most, inputs: { sex: 'male', birthYear: 2008, age: 18, heightCm: 230, weightKg: 300, activity: 'extreme', goal: 'gain', pacePercent: 0.5 } });
  for (const record of [good, hand, off, largest, { from: '2000-01-01', v: 1, kcal: 1500, protein: 170, carbs: 300, fat: 66 }]) assert.equal(N.checkTarget(record), true, JSON.stringify(record).slice(0, 80));
  for (const [why, bad] of [['kcal 0', { ...good, kcal: 0 }], ['kcal over 10,000', { ...good, kcal: 10001 }], ['grams over 2,500', { ...good, carbs: 2501 }],
    ['a macro as text', { ...good, protein: '170' }], ['kcal missing', { ...hand, kcal: null }], ['NaN', { ...good, fat: NaN }], ['bad day', { ...good, from: '2026-02-30' }],
    ['v 2', { ...good, v: 2 }], ['off as text', { ...off, off: 'yes' }], ['inputs nested', { ...good, inputs: { sex: { a: 1 } } }], ['edited as text', { ...good, edited: 'no' }],
    ['bad time', { ...good, createdAt: 'soon' }], ['a list', [good]], ['null', null]]) assert.equal(N.checkTarget(bad), false, why);
  assert.equal(N.targetInForce(good), good);
  assert.equal(N.targetInForce(off), null, 'off is no target');
  assert.equal(N.targetInForce({ ...good, kcal: -1 }), null, 'a bad record is no target');
  // A file: the same check, so what the setup writes always restores, and a bad one is skipped and counted.
  const file = N.readNutrition({ targets: [good, hand, off, largest, { ...good, from: '2026-12-05', kcal: 10001 }] });
  assert.deepEqual([file.data.targets.length, file.skipped.targets], [4, 1]);
  assert.deepEqual(file.data.targets[0], good, 'a calculated record round-trips, inputs and worked included');
  assert.notEqual(file.data.targets[0].inputs, good.inputs, 'as a copy');
  const plan = N.mergePlan({ foods: [], meals: [], entries: [], targets: ['2026-12-01'], measurements: [], deleted: [], settings: {} }, file.data);
  assert.deepEqual(plan.targets.map(t => t.from), ['2026-12-02', '2026-12-03', '2026-12-04'], 'a day already here keeps its own targets');
  // Optional 6: a body fat in your answers from a file is held to the setup's range.
  const profileFile = bodyFat => N.readNutrition({ settings: { profile: { sex: 'male', birthYear: 1996, heightCm: 180, activity: 'moderate', bodyFat } } });
  assert.deepEqual([2, 61, '12', 3, 60, null].map(bf => [profileFile(bf).data.settings.profile?.bodyFat ?? 'none', profileFile(bf).skipped.settings]), [['none', 1], ['none', 1], ['none', 1], [3, 0], [60, 0], ['none', 0]]);
  // Settings: your answers as the setup writes them pass the file check.
  assert.deepEqual(N.readNutrition({ settings: { profile: { sex: 'male', birthYear: 1996, heightCm: 180.3, activity: 'moderate' } } }).data.settings.profile, { sex: 'male', birthYear: 1996, heightCm: 180.3, activity: 'moderate' });
});

test('targets: the 2 kg prompt compares the latest weigh-in since the targets were set', () => {
  const record = { from: '2026-12-01', v: 1, kcal: 2370, protein: 170, carbs: 274, fat: 66, inputs: { weightKg: 85 } };
  const w = (date, weight, unit = 'kg') => ({ date, weight, unit });
  assert.equal(N.weightMoved(record, []), null, 'no weigh-ins');
  assert.equal(N.weightMoved(record, [w('2026-12-02', 87)]), null, 'exactly 2 kg is not more than 2');
  assert.deepEqual(N.weightMoved(record, [w('2026-12-02', 87.1)]), { kg: 2.1, date: '2026-12-02' });
  assert.deepEqual(N.weightMoved(record, [w('2026-12-02', 87.1), w('2026-12-05', 84)]), null, 'the latest one counts');
  assert.deepEqual(N.weightMoved(record, [w('2026-12-05', 82.5)]), { kg: -2.5, date: '2026-12-05' }, 'down too');
  assert.equal(N.weightMoved(record, [w('2026-11-20', 80)]), null, 'a weigh-in from before the targets is not compared');
  assert.deepEqual(N.weightMoved(record, [w('2026-12-03', 192.3, 'lb')]), { kg: 2.23, date: '2026-12-03' }, 'lb weigh-ins in kg');
  assert.equal(N.weightMoved(record, [w('2026-12-03', 191.7, 'lb')]), null, '191.7 lb is 86.95 kg, under 2 kg (4.4 lb) up');
  assert.equal(N.weightMoved({ ...record, inputs: null }, [w('2026-12-03', 120)]), null, 'targets typed by hand have no weight to compare');
});

test('review 2026-12-03: the pace and calories lines follow your own number (M2), and About reads the stored workings', () => {
  const one = { sex: 'male', age: 30, heightCm: 180, weightKg: 85, activity: 'moderate', goal: 'lose', pacePercent: 0.5 };
  const c1 = N.calculateTargets(one);
  assert.deepEqual(N.resultLines(one, c1, 2370, 'kg'), { kcal: 'Your body uses about 2,837 kcal a day: 1,830 at rest (from your height, weight and age), times 1.55 for moderately active. Less 468 a day for your pace.',
    pace: 'At this target you would lose about 0.42 kg a week.', edited: false }, 'the app\'s own number: the worked-out lines');
  assert.deepEqual(N.resultLines(one, c1, 1500, 'kg'), { kcal: 'Your body uses about 2,837 kcal a day: 1,830 at rest (from your height, weight and age), times 1.55 for moderately active. Your own target is 1,337 under that.',
    pace: 'At this target you would lose about 1.22 kg a week.', edited: true }, '(2,836.5 − 1,500) × 7 / 7,700 = 1.215');
  assert.equal(N.resultLines(one, c1, 3000, 'lb').pace, 'At this target you would gain about 0.3 lb a week.');
  assert.equal(N.resultLines(one, c1, 2840, 'kg').pace, 'At this target your weight should hold steady.', 'a pace that rounds to 0');
  assert.match(N.resultLines(one, c1, 2900, 'kg').kcal, /Your own target is 64 over that\.$/);
  // Example 3 edited to 1,000: the floor sentence is no longer true, so it goes.
  const three = { sex: 'female', age: 55, heightCm: 155, weightKg: 60, activity: 'sitting', goal: 'lose', pacePercent: 1 };
  assert.equal(N.resultLines(three, N.calculateTargets(three), 1000, 'kg').pace, 'At this target you would lose about 0.33 kg a week.');
  // The Gain and Hold calories lines.
  const four = { sex: 'male', age: 25, heightCm: 175, weightKg: 70, activity: 'very', goal: 'gain', pacePercent: 0.25 };
  assert.equal(N.targetReasons(four, N.calculateTargets(four), 'kg').kcal, 'Your body uses about 2,887 kcal a day: 1,674 at rest (from your height, weight and age), times 1.725 for very active. Plus 193 a day for your pace.');
  const two = { sex: 'female', age: 40, heightCm: 165, weightKg: 70, activity: 'light', goal: 'hold', pacePercent: 0 };
  assert.equal(N.targetReasons(two, N.calculateTargets(two), 'kg').kcal, 'Your body uses about 1,884 kcal a day: 1,370 at rest (from your height, weight and age), times 1.375 for lightly active. Your target is that, to maintain your weight.');
  // About your targets: from the record's own workings.
  // The setup always stores a birth year with the answers; these examples give the age only.
  const record = (values, inputs, calc) => N.targetRecord({ from: '2026-12-03', now: NOW, values, calc, inputs: inputs && { birthYear: 2026 - inputs.age, ...inputs } });
  assert.deepEqual(N.aboutLines(record(c1, one, c1), 'kg', 2026), { kcal: N.targetReasons(one, c1, 'kg').kcal, pace: N.targetReasons(one, c1, 'kg').pace, underEighteen: null, bodyFat: null, how: N.howText('size') }, 'unedited: the worked-out lines');
  const edited = record({ ...c1, kcal: 1500, carbs: 0 }, one, c1);
  assert.equal(edited.worked.realPaceKg, 1.215);
  assert.deepEqual(N.aboutLines(edited, 'kg', 2026), { kcal: 'Your body uses about 2,837 kcal a day: 1,830 at rest (from your height, weight and age), times 1.55 for moderately active. Your own target is 1,337 under that.',
    pace: 'At this target you would lose about 1.22 kg a week.', underEighteen: null, bodyFat: null, how: N.howText('size') }, 'edited: the stored real pace, no "Less 468"');
  const hold = { ...one, goal: 'hold', pacePercent: 0 };
  const cHold = N.calculateTargets(hold);
  const holdEdited = record({ ...cHold, kcal: 2000, carbs: 0 }, hold, cHold);
  assert.deepEqual([holdEdited.worked.realPaceKg, N.aboutLines(holdEdited, 'kg', 2026).pace], [0.76, 'At this target you would lose about 0.76 kg a week.'], 'an edited Hold has a real pace');
  // A record from before noDeficit was stored (example 6, Lose): worked out from the floor and TDEE.
  const six = { sex: 'female', age: 70, heightCm: 150, weightKg: 45, activity: 'sitting', goal: 'lose', pacePercent: 0.5 };
  const old = record(N.calculateTargets(six), six, N.calculateTargets(six));
  delete old.worked.noDeficit;
  assert.equal(N.aboutLines(old, 'kg', 2026).pace, 'Your estimated needs are already at or below the lowest target this app sets, so it has not set a deficit.');
  assert.equal(N.aboutLines(record({ kcal: 1800, protein: null, carbs: null, fat: null }), 'kg', 2026), null, 'typed by hand: no workings to show');
  const teenInputs = { ...one, age: 16 };
  // Optional 5: About follows the stored birth year and this year: made at 16 in 2026 (born 2010), still under 18 in
  // 2028 (a count of 18), gone in 2029 (19).
  const teenRecord = record(N.calculateTargets(teenInputs), teenInputs, N.calculateTargets(teenInputs));
  assert.deepEqual([2026, 2028, 2029].map(y => N.aboutLines(teenRecord, 'kg', y).underEighteen), [N.targetSettings.underEighteenText, N.targetSettings.underEighteenText, null], 'About says the sentence under 18 too, by this year');
  // M2: How they are worked out, true to the record.
  assert.equal(N.aboutLines(teenRecord, 'kg', 2026).how, N.howText('size'));
  assert.equal(N.howText('lean'), 'How they are worked out: the energy your body uses (from your lean mass, and your activity), less or plus calories for your goal and pace. Protein comes from your lean mass, held at 35 % of the calories. Fat is a quarter of the calories, with a lowest amount for your size, and carbs are the rest. It never cuts a target below 1,200 kcal (Female) or 1,500 kcal (everyone else). If your estimated needs are already lower, it sets no deficit.');
  assert.equal(N.howText('size'), 'How they are worked out: the energy your body uses (from your height, weight and age, and your activity), less or plus calories for your goal and pace. Protein comes from your weight, held at 35 % of the calories. Fat is a quarter of the calories, with a lowest amount for your size, and carbs are the rest. It never cuts a target below 1,200 kcal (Female) or 1,500 kcal (everyone else). If your estimated needs are already lower, it sets no deficit.');
  assert.equal(N.howText(null), 'How they are worked out: the energy your body uses (from your lean mass if you give your body fat, else from your height, weight and age, and your activity), less or plus calories for your goal and pace. Protein comes from your lean mass or your weight, held at 35 % of the calories. Fat is a quarter of the calories, with a lowest amount for your size, and carbs are the rest. It never cuts a target below 1,200 kcal (Female) or 1,500 kcal (everyone else). If your estimated needs are already lower, it sets no deficit.');
  const leanRecord = record(N.calculateTargets({ ...one, bodyFat: 45 }), { ...one, bodyFat: 45 }, N.calculateTargets({ ...one, bodyFat: 45 }));
  assert.deepEqual([N.aboutLines(leanRecord, 'kg', 2026).how, N.aboutLines(leanRecord, 'kg', 2026).bodyFat], [N.howText('lean'), 'Worked out from 45 % body fat: about 47 kg lean, 38 kg fat.']);
  // Optional 2: the body fat echoed back, in your unit.
  assert.deepEqual([N.bodyFatLine(85, 45, 'kg'), N.bodyFatLine(85, 45, 'lb'), N.bodyFatLine(85, null, 'kg'), N.bodyFatLine(85, 12.5, 'kg')],
    ['Worked out from 45 % body fat: about 47 kg lean, 38 kg fat.', 'Worked out from 45 % body fat: about 103 lb lean, 84 lb fat.', null, 'Worked out from 12.5 % body fat: about 74 kg lean, 11 kg fat.']);
  // Optional 9: the types inside inputs and worked are checked, so a damaged record never prints NaN.
  const good = record(c1, one, c1);
  for (const [why, bad] of [['weight as text', { ...good, inputs: { ...good.inputs, weightKg: '85' } }], ['an unknown activity', { ...good, inputs: { ...good.inputs, activity: 'couch' } }],
    ['height out of range', { ...good, inputs: { ...good.inputs, heightCm: 20 } }], ['an unknown goal', { ...good, inputs: { ...good.inputs, goal: 'bulk' } }],
    ['TDEE as text', { ...good, worked: { ...good.worked, tdee: '2836' } }], ['a flag as text', { ...good, worked: { ...good.worked, capApplied: 'no' } }],
    ['a birth year with a fraction', { ...good, inputs: { ...good.inputs, birthYear: 1996.5 } }],
    ['an extra nested object in worked', { ...good, worked: { ...good.worked, extra: { a: 1 } } }], ['body fat out of range', { ...good, inputs: { ...good.inputs, bodyFat: 70 } }],
    ['body fat as text', { ...good, inputs: { ...good.inputs, bodyFat: '12' } }], ['an extra long text in inputs', { ...good, inputs: { ...good.inputs, note: 'x'.repeat(201) } }]]) {
    assert.equal(N.checkTarget(bad), false, why);
    assert.equal(N.aboutLines(bad, 'kg', 2026), null, why);
  }
  assert.equal(N.checkTarget({ ...good, inputs: { ...good.inputs, heightCm: 119.38 } }), true, '3 ft 11 in is 119.38 cm, which the setup allows');
  assert.equal(N.checkTarget({ ...good, inputs: { ...good.inputs, bodyFat: 12.5 } }), true, 'a body fat the setup allows');
  assert.equal(N.aboutLines({ ...good, inputs: { ...good.inputs, bodyFat: 12 } }, 'kg', 2026).kcal.includes('(from your lean mass)'), true, 'About says which estimate was used');
});

test('review 2026-12-03: ties, edges, a 0 g target, lowered on the worked-out result, whole numbers, the re-check card', () => {
  // A rounding tie: the target is exactly 1,725 and rounds up to 1,730 (float noise gives 1,724.9999999999998).
  assert.equal(calc('unsaid', 25, 180.34, 66.6, 'sitting', 'lose', 0.25).kcal, 1730);
  // (Carbs at exactly 50 g and at 49 g: in the floor and cap test, with body fat.)
  // Fat is a quarter of the rounded calories: 1,529.69 is 1,530, so 42.5 rounds to 43 (from 1,529.69 it would be 42).
  assert.deepEqual(fiveNumbers(calc('male', 20, 150, 45, 'light', 'lose', 0.5)).slice(0, 3), [1530, 90, 43]);
  // D59: no worked-out result reaches the carbs-below-0 rule any more. The reviewer's extreme case (male 19, 120 cm, 210 kg,
  // 60 % body fat, Lose 1 %) is 1,970 / 172 P / 63 F / 178 C now, nothing lowered. A sweep over allowed answers checks it.
  const extreme = { sex: 'male', age: 19, heightCm: 120, weightKg: 210, activity: 'sitting', goal: 'lose', pacePercent: 1, bodyFat: 60 };
  const old = N.calculateTargets(extreme);
  assert.deepEqual([old.kcal, old.protein, old.fat, old.carbs, old.lowered, N.targetReasons(extreme, old, 'kg').lowered], [1970, 172, 63, 178, [], null]);
  let reached = 0;
  for (const sex of N.sexes) for (const age of [15, 30, 120]) for (let h = 120; h <= 230; h += 22) for (let w = 30; w <= 300; w += 15) for (const act of ['sitting', 'extreme'])
    for (const bodyFat of [null, 3, 12, 30, 45, 60]) for (const [goal, pace] of [['lose', 1], ['hold', 0], ['gain', 0.5]]) {
      if ((goal === 'lose' && N.lowBodyFat(bodyFat, sex)) || (bodyFat !== null && N.leanKgOf(w, bodyFat) < 20)) continue;
      const result = N.calculateTargets({ sex, age, heightCm: h, weightKg: w, activity: act, goal, pacePercent: pace, bodyFat });
      if (!result.tooHigh && result.lowered.length) reached++;
    }
  assert.equal(reached, 0, 'no worked-out result reaches the carbs-below-0 rule');
  assert.equal(calc('male', 30, 180, 85, 'moderate', 'lose', 0.5).lowered.length, 0);
  // Optional 10: a 0 g macro target is a target: "0 / 0 g", then over once anything is eaten.
  const target = { kcal: 1000, protein: 169, carbs: 0, fat: 36 };
  let s = N.daySummary([], target);
  assert.deepEqual([s.macros[1].unit, s.macros[1].rest, s.macros[1].progress, s.macros[1].label], ['/ 0 g', '0 g left', { fill: 0, left: 0, over: 0, isOver: false }, 'Carbs 0 of 0 grams, 0 left']);
  s = N.daySummary([{ kcal: 40, protein: 0, carbs: 10, fat: 0 }], target);
  assert.deepEqual([s.macros[1].rest, s.macros[1].progress.isOver, s.macros[1].progress.fill, s.macros[1].label], ['10 g over', true, 100, 'Carbs 10 of 0 grams, 10 over']);
  assert.equal(N.daySummary([], { kcal: 1000, protein: null, carbs: null, fat: 0 }).macros[1].progress, null, 'a blank macro is still no target');
  assert.equal(N.daySummary([], { kcal: 0, protein: 0, carbs: 0, fat: 0 }).hasTarget, false, 'calories of 0 are no target');
  // Optional 6: a thousands point, and a decimal in calories, are refused in whole-number fields.
  const typed = (kcal, protein = '', carbs = '', fat = '') => N.readTargetNumbers({ kcal, protein, carbs, fat });
  assert.equal(typed('1.800').errors.kcal, 'Type it without a point, like 1200.');
  assert.equal(typed('1,5').errors.kcal, 'Use a whole number.');
  assert.equal(typed('1800', '150.500').errors.protein, 'Type it without a point, like 1200.');
  assert.equal(typed('1800.0').ok, true, 'a whole number with a point and a zero is still that number');
  // Optional 1: a weigh-in on the targets' own day is not compared (the setup may have corrected it).
  const record = { from: '2026-12-01', v: 1, kcal: 2370, protein: 170, carbs: 274, fat: 66, inputs: { weightKg: 85, heightCm: 180, goal: 'lose' } };
  const w = (date, weight, unit = 'kg') => ({ date, weight, unit });
  assert.equal(N.weightMoved(record, [w('2026-12-01', 88)]), null, 'the same day');
  assert.deepEqual(N.recheck(record, [w('2026-12-02', 88)]), { kind: 'moved', kg: 3, date: '2026-12-02' });
  // D49 (the owner's direction: body fat, not a height-and-weight index): Lose in force and your saved body fat under
  // the line for your sex. It wins over the weight prompt; Not now is keyed by the body fat value.
  const lean = sex => ({ sex, bodyFat: 7.9 });
  assert.deepEqual(N.recheck({ ...record, inputs: { ...record.inputs, sex: 'male' } }, [w('2026-12-02', 88)], lean('male')), { kind: 'lowFat', bodyFat: 7.9, line: 8, date: 'body-fat-7.9' });
  assert.equal(N.recheck({ ...record, inputs: { ...record.inputs, sex: 'male' } }, [], { sex: 'male', bodyFat: 8 }), null, 'exactly 8 % (male): no card');
  assert.deepEqual(N.recheck(record, [], { sex: 'female', bodyFat: 15.9 })?.line, 16);
  assert.deepEqual(N.recheck(record, [], { sex: 'unsaid', bodyFat: 11.9 })?.line, 12);
  assert.equal(N.recheck(record, [], { sex: 'unsaid', bodyFat: 12 }), null);
  assert.equal(N.recheck(record, [], { sex: 'male', bodyFat: null }), null, 'no saved body fat: no card');
  assert.deepEqual(N.recheck({ ...record, inputs: { ...record.inputs, goal: 'hold' } }, [w('2026-12-04', 59)], lean('male')), { kind: 'moved', kg: -26, date: '2026-12-04' }, 'Hold: no body-fat card');
  assert.equal(N.recheck(record, [w('2026-11-30', 59)]), null, 'a weigh-in before the targets');
  assert.equal(N.recheck({ ...record, inputs: null }, [w('2026-12-04', 40)]), null, 'typed by hand: nothing to compare');
});

test('review 2026-12-03: the medical note keeps the note\'s exact words, and the floor wording is true (M3)', () => {
  const page = fs.readFileSync(path.join(__dirname, '..', 'nutrition.js'), 'utf8');
  assert.ok(page.includes("'An estimate, not medical advice'"), 'the title');
  assert.ok(page.includes("'These targets come from a standard formula and your answers. They are a starting point, not medical or dietary advice, and your real needs may differ. If you are pregnant or breastfeeding, have or have had an eating disorder, or have a medical condition such as diabetes or kidney disease, talk to a doctor or registered dietitian before following a calorie target.'"), 'the body, word for word ("under 18," left out at the owner\'s direction: one sentence only)');
  assert.ok(page.includes("'This is below what the app would set. Please check it with a professional.'"), 'the caution for a number you typed');
  assert.ok(page.includes('This estimate is under ${fmtInt(floorOf())} kcal a day. Please check it with a professional before following it.'), 'the caution for a worked-out number');
  assert.ok(!page.includes('never sets a target under'), 'no untrue promise about the floor');
  assert.ok(page.includes("D.aboutLines(target, unit, thisYear())?.how ?? D.howText(null)"), 'About words How they are worked out from the record (M2); the words are tested with howText');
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
  assert.ok(read('app-navigation.js').includes("['nutrition.html', 'Nutrition', 'fork-knife']"), 'the Nutrition tab (renamed from Food 2026-12-04, D2)');
  const html = read('nutrition.html');
  assert.ok(html.indexOf('nutrition-data.js') < html.indexOf('nutrition-storage.js') && html.indexOf('nutrition-storage.js') < html.indexOf('nutrition.js"'), 'script order');
  // 2c: the chip, the unit and the weigh-ins are read through program.js and workout-storage.js, which load first,
  // and the Food tab never writes workout data.
  assert.ok(html.indexOf('program.js') > -1 && html.indexOf('program.js') < html.indexOf('workout-storage.js') && html.indexOf('workout-storage.js') < html.indexOf('nutrition.js"'), 'program.js, then workout-storage.js, then nutrition.js');
  const page = read('nutrition.js');
  assert.ok(!/localStorage|workoutStorage\.(save|remove|restore|delete|update|finish|commit|discard|clear|mark|set|log|decline|ask)/.test(page), 'the Food tab only reads workout data');
  assert.deepEqual([...new Set(page.match(/workoutStorage\?*\.\w+/g))].sort(), ['workoutStorage?.readBodyweight', 'workoutStorage?.readUnit'], 'the unit and weigh-ins');
  assert.ok(/WS\.readProgram\(\)/.test(page) && /WS\.readWorkouts\(\)/.test(page) && !/WS\.(?!read)/.test(page), 'the program and workouts, read only');
});

// ---------- diet styles (Diet Styles note, built 2026-12-03) ----------
// Every worked example of the note, recomputed on 2026-12-03 with the committed targets rules (the 35 % protein cap with
// and without body fat; the fat floor 0.75 g per kg of lean mass with body fat, 0.6 g per kg of body weight without),
// and the unit tests of its 13 risks.
const STYLES = ['balanced', 'higherProtein', 'higherCarb', 'lowerCarb', 'keto', 'custom'];
const body = (sex, age, heightCm, weightKg, activity, goal, pacePercent = 0, bodyFat = null) => ({ sex, birthYear: 2026 - age, age, heightCm, weightKg, activity, goal, pacePercent, bodyFat });
const C403030 = { carbs: 40, protein: 30, fat: 30 };
// P / C / F for a style at the person's own calories (or kcal).
const pcf = (i, style, split = null, kcal = null) => {
  const k = kcal ?? N.calculateTargets(i).kcal;
  const r = N.splitMacros(k, N.styleBase(i, k), style, style === 'custom' ? split ?? C403030 : split);
  return [r.protein, r.carbs, r.fat];
};
const uses = ([p, c, f]) => 4 * p + 4 * c + 9 * f;
const codes = (i, style, split = null, kcal = null) => {
  const k = kcal ?? N.calculateTargets(i).kcal;
  return N.splitMacros(k, N.styleBase(i, k), style, style === 'custom' ? split ?? C403030 : split).applied;
};
const A = body('male', 30, 180, 85, 'moderate', 'lose', 0.5);
const B = body('female', 40, 165, 70, 'light', 'hold');

test('styles: the six, in order, with their lines and cautions; every number in targetSettings (DS1, DS19)', () => {
  assert.deepEqual(N.dietStyles.map(s => s.id), STYLES);
  assert.deepEqual(N.dietStyles.map(s => s.name), ['Balanced', 'Higher protein', 'Higher carb', 'Lower carb', 'Keto', 'Custom']);
  assert.equal(N.styleById('higherCarb').line, 'Fat at a fifth of calories, the lowest advised for long. The rest carbs.', 'no training claim (DS6)');
  assert.equal(N.styleById('keto').line, 'Carbs at most 50 g. Protein for your goal, the rest fat.');
  assert.deepEqual(N.dietStyles.map(s => s.caution), [null, 'If you have kidney disease, check with your doctor before eating more protein.', null,
    'If you take medicine for diabetes, check with your doctor first, as your dose may need to change.',
    'Check with your doctor first if you take medicine for diabetes or blood pressure, are pregnant or breastfeeding, or have kidney or liver disease.', null]);
  const s = N.targetSettings.styles;
  assert.deepEqual([s.higherProteinPerKg, s.higherProteinPerLeanKg, s.higherCarbFatShare, s.lowerCarb, s.keto, s.acsmCarbsPerKg],
    [{ lose: 2.4, hold: 2.2, gain: 2.2 }, { lose: 3.0, hold: 2.75, gain: 2.75 }, 0.2, { share: 0.25, most: 150 }, { share: 0.1, most: 50 }, [5, 7]]);
  assert.equal(N.mediterraneanText, 'Mediterranean, vegetarian and vegan eating are about which foods you choose, so any style here works with them.');
  // A style never changes calories (DS3): splitMacros takes the calories and gives only the three macros.
  assert.deepEqual(Object.keys(N.splitMacros(2370, N.styleBase(A, 2370), 'keto')).sort(), ['applied', 'carbs', 'fat', 'protein', 'want']);
});

test('styles risk 2: Balanced is calculateTargets to the gram, in every Targets example and over a grid', () => {
  let count = 0;
  for (const sex of N.sexes) for (const age of [14, 17, 30, 60, 90]) for (const h of [120, 160, 190, 230]) for (const w of [30, 52.5, 70, 85, 120, 200, 300])
    for (const bf of [null, 5, 15, 30, 45, 60]) for (const activity of ['sitting', 'moderate', 'extreme']) for (const [goal, pace] of [['lose', 0.25], ['lose', 1], ['hold', 0], ['gain', 0.5]]) {
      const i = body(sex, age, h, w, activity, goal, pace, bf);
      if (bf !== null && N.leanKgOf(w, bf) < 20) continue;
      const c = N.calculateTargets(i);
      if (c.tooHigh) continue;
      assert.deepEqual(pcf(i, 'balanced'), [c.protein, c.carbs, c.fat], JSON.stringify(i));
      const styled = N.styledCalc(c, i, 'balanced');
      assert.deepEqual([styled.protein, styled.carbs, styled.fat, styled.fatFloorApplied, styled.lowered], [c.protein, c.carbs, c.fat, c.fatFloorApplied, c.lowered]);
      count++;
    }
  assert.ok(count > 5000, `${count} bodies`);
  // The Targets note's six examples under balanced, unchanged.
  for (const [i, wanted] of [[A, [170, 274, 66]], [B, [112, 241, 52]], [body('female', 55, 155, 60, 'sitting', 'lose', 1), [105, 114, 36]],
    [body('male', 25, 175, 70, 'very', 'gain', 0.25), [112, 464, 86]], [body('male', 45, 175, 120, 'sitting', 'lose', 0.5), [163, 142, 72]], [body('female', 70, 150, 45, 'sitting', 'lose', 0.5), [90, 107, 29]]]) {
    assert.deepEqual(pcf(i, 'balanced'), wanted);
  }
});

test('styles: reference people A and B (B at 40 and at 45), every cell and every total', () => {
  // style: [A P/C/F, A uses], [B40 ...], [B45 ...]
  const B45 = body('female', 45, 165, 70, 'light', 'hold');
  const table = {
    balanced: [[170, 274, 66], 2370, [112, 241, 52], 1880, [112, 235, 51], 1847],
    higherProtein: [[204, 240, 66], 2370, [154, 199, 52], 1880, [154, 193, 51], 1847],
    higherCarb: [[170, 303, 53], 2369, [112, 263, 42], 1878, [112, 256, 42], 1850],
    lowerCarb: [[170, 148, 122], 2370, [112, 117, 107], 1879, [112, 115, 104], 1844],
    keto: [[170, 50, 165], 2365, [112, 47, 138], 1878, [112, 46, 135], 1847],
    custom: [[177, 237, 79], 2367, [141, 189, 62], 1878, [138, 187, 61], 1849],
  };
  for (const [style, [a, au, b, bu, b45, b45u]] of Object.entries(table)) {
    assert.deepEqual(pcf(A, style), a, `A ${style}`);
    assert.equal(uses(a), au);
    assert.deepEqual(pcf(B, style), b, `B ${style}`);
    assert.equal(uses(b), bu);
    assert.deepEqual(pcf(B45, style), b45, `B at 45 ${style}`);
    assert.equal(uses(b45), b45u);
  }
  assert.equal(N.calculateTargets(B45).kcal, 1850, 'B at 45 is 1,850 kcal, not 1,880');
  assert.deepEqual(codes(B, 'higherCarb'), ['fatFloor'], 'B: 20 % is 41.8, the floor is 42');
  assert.equal(N.splitMacros(2370, N.styleBase(A, 2370), 'higherProtein').want, 204, '2.4 x 85');
  assert.equal(N.splitMacros(1880, N.styleBase(B, 1880), 'higherProtein').want, 154, '2.2 x 70');
  // Neither reaches the 35 % cap (207 g, 164 g).
  assert.deepEqual([N.styleBase(A, 2370).cap35, N.styleBase(B, 1880).cap35], [207, 164]);
});

test('styles: low calories (Targets example 3, 1,200 kcal)', () => {
  const low = body('female', 55, 155, 60, 'sitting', 'lose', 1);
  const base = N.styleBase(low, 1200);
  assert.deepEqual([base.p0, base.floorF, base.cap35], [105, 36, 105]);
  assert.deepEqual(pcf(low, 'balanced'), [105, 114, 36]);
  assert.deepEqual(pcf(low, 'higherProtein'), [105, 114, 36]);
  assert.deepEqual(codes(low, 'higherProtein'), ['proteinAtBase', 'proteinCap', 'fatFloor', 'sameAsBalanced'], '144 g is over the cap, which Balanced already sets');
  assert.deepEqual(pcf(low, 'higherCarb'), [105, 114, 36]);
  assert.deepEqual(codes(low, 'higherCarb'), ['fatFloor', 'sameAsBalanced'], '20 % would be 27 g');
  assert.deepEqual([pcf(low, 'lowerCarb'), uses(pcf(low, 'lowerCarb'))], [[105, 75, 53], 1197]);
  assert.deepEqual([pcf(low, 'keto'), uses(pcf(low, 'keto'))], [[105, 30, 73], 1197], 'no protein cap for Keto (DS4, Q1)');
});

test('styles risk 3: with body fat (examples 7, 7b, 8, recomputed with the lean-mass fat floor and the cap), and A with it blank', () => {
  const seven = body('male', 30, 180, 85, 'moderate', 'lose', 0.5, 12);
  const base = N.styleBase(seven, 2610);
  assert.deepEqual([N.calculateTargets(seven).kcal, base.p0, base.floorF, base.cap35, Number(base.leanKg.toFixed(1))], [2610, 187, 56, 228, 74.8], 'fat floor 0.75 x 74.8 = 56.1');
  const rows7 = { balanced: [187, 301, 73], higherProtein: [224, 264, 73], higherCarb: [187, 335, 58], lowerCarb: [187, 150, 140], keto: [187, 50, 184], custom: [195, 261, 87] };
  const uses7 = { balanced: 2609, higherProtein: 2609, higherCarb: 2610, lowerCarb: 2608, keto: 2604, custom: 2607 };
  for (const [style, wanted] of Object.entries(rows7)) { assert.deepEqual(pcf(seven, style), wanted, `7 ${style}`); assert.equal(uses(wanted), uses7[style]); }
  assert.deepEqual(codes(seven, 'higherProtein'), [], '3.0 x 74.8 = 224.4, under the cap 228');
  const sevenB = body('male', 30, 180, 85, 'moderate', 'gain', 0.25, 12);
  assert.equal(N.calculateTargets(sevenB).kcal, 3310);
  assert.deepEqual([pcf(sevenB, 'balanced'), pcf(sevenB, 'higherProtein'), pcf(sevenB, 'higherCarb'), pcf(sevenB, 'lowerCarb'), pcf(sevenB, 'keto'), pcf(sevenB, 'custom')],
    [[150, 470, 92], [206, 414, 92], [150, 511, 74], [150, 150, 234], [150, 50, 278], [248, 332, 110]]);
  assert.equal(uses([206, 414, 92]), 3308);
  // Example 8: the lean-mass floor (0.75 x 58 = 43.5) is under a quarter of 1,680 (46.7), so fat is 47 where the note had 60.
  const eight = body('female', 45, 165, 100, 'light', 'lose', 0.5, 42);
  assert.deepEqual([N.calculateTargets(eight).kcal, N.styleBase(eight, 1680).p0, N.styleBase(eight, 1680).cap35, N.styleBase(eight, 1680).floorF], [1680, 145, 147, 44]);
  assert.deepEqual([pcf(eight, 'balanced'), pcf(eight, 'higherProtein'), pcf(eight, 'higherCarb'), pcf(eight, 'lowerCarb'), pcf(eight, 'keto'), pcf(eight, 'custom')],
    [[145, 169, 47], [147, 167, 47], [145, 176, 44], [145, 105, 75], [145, 42, 103], [126, 168, 56]]);
  assert.deepEqual(codes(eight, 'higherProtein'), ['proteinCap'], 'round(3.0 x 58) = 174, held at 147');
  assert.deepEqual(codes(eight, 'higherCarb'), ['fatFloor']);
  // A with body fat blank: the reference table's A column.
  assert.deepEqual(pcf(A, 'higherProtein'), [204, 240, 66]);
});

test('styles risk 4: the fat-floor collision lowers carbs first, protein last', () => {
  // The note's worked-out collision (female, 45, 165 cm, 100 kg, 42 %, sitting, lose 1 %, 1,460 kcal) no longer collides:
  // the cap now holds protein at 127 g and the floor is 44 g (lean mass), so Lower carb's fat remainder is 65 g.
  const old = body('female', 45, 165, 100, 'sitting', 'lose', 1, 42);
  assert.equal(N.calculateTargets(old).kcal, 1460);
  assert.deepEqual([pcf(old, 'balanced'), pcf(old, 'lowerCarb'), pcf(old, 'keto')], [[127, 139, 44], [127, 91, 65], [127, 36, 89]]);
  assert.deepEqual(codes(old, 'lowerCarb'), []);
  assert.deepEqual(codes(old, 'higherProtein'), ['proteinAtBase', 'proteinCap', 'fatFloor', 'sameAsBalanced'], 'Higher protein meets the cap with body fat: same as Balanced');
  // A worked-out collision under the committed rules (no body fat): male, 55, 155 cm, 145 kg, sitting, lose 0.5 %,
  // 1,930 kcal. P0 168 (35 %), floor 87; Lower carb carbs 120, fat remainder floor(778 / 9) = 86, under 87: fat 87,
  // carbs floor((1,930 - 672 - 783) / 4) = 118. Protein untouched, and that is Balanced's split.
  const big = body('male', 55, 155, 145, 'sitting', 'lose', 0.5);
  assert.equal(N.calculateTargets(big).kcal, 1930);
  assert.deepEqual(pcf(big, 'lowerCarb'), [168, 118, 87]);
  assert.deepEqual(codes(big, 'lowerCarb'), ['carbsLowered', 'sameAsBalanced']);
  assert.deepEqual(pcf(big, 'keto'), [168, 48, 118]);
  // Typed calories: 800 kcal, 100 kg, Lose, no body fat, Keto. P0 min(200, 70) = 70; carbs min(50, 20) = 20; fat
  // remainder 48 under the floor 60; carbs below 0, so carbs 0 and protein floor(260 / 4) = 65.
  const typed = N.styleBase({ goal: 'lose', weightKg: 100, bodyFat: null }, 800);
  const keto = N.splitMacros(800, typed, 'keto');
  assert.deepEqual([keto.protein, keto.carbs, keto.fat], [65, 0, 60]);
  assert.deepEqual(keto.applied, ['carbsLowered', 'proteinLowered', 'sameAsBalanced']);
  assert.match(N.styleLines({ styleId: 'keto', styled: keto, base: typed }).did, /^Carbs and protein were lowered to fit your calories\./);
  assert.deepEqual(N.fatRest(1930, 168, 120, 87), { protein: 168, carbs: 118, fat: 87, applied: ['carbsLowered'] });
  assert.deepEqual(N.fatRest(500, 100, 50, 70), { protein: 1, carbs: 0, fat: 55, applied: ['carbsLowered', 'proteinLowered'] }, 'a floor bigger than the calories: fat takes them (495 kcal), protein the last 5');
});

test('styles risk 5: Custom at the edges, rounding down, the 100 % rule', () => {
  const k85 = kcal => N.styleBase({ goal: 'lose', weightKg: 85, bodyFat: null }, kcal);
  const zero = { carbs: 0, protein: 40, fat: 60 };
  const at = kcal => N.splitMacros(kcal, k85(kcal), 'custom', zero);
  assert.deepEqual([at(1990).protein, at(1990).carbs, at(1990).fat, uses([at(1990).protein, at(1990).carbs, at(1990).fat])], [199, 1, 132, 1988], '0 % carbs: 1 g, never 183');
  assert.deepEqual([at(2380).protein, at(2380).carbs, at(2380).fat], [238, 1, 158]);
  for (const split of [{ carbs: 0, protein: 0, fat: 100 }, { carbs: 100, protein: 0, fat: 0 }, { carbs: 0, protein: 100, fat: 0 }]) {
    for (const kcal of [800, 1200, 1990, 2370, 4000]) {
      const r = N.splitMacros(kcal, k85(kcal), 'custom', split);
      assert.ok(uses([r.protein, r.carbs, r.fat]) <= kcal, `${JSON.stringify(split)} at ${kcal}`);
      assert.ok(r.fat >= Math.min(51, Math.floor(kcal / 9)), 'the fat floor still applies');
    }
  }
  assert.deepEqual(N.checkSplit({ carbs: 40, protein: 30, fat: 25 }), { ok: false, message: 'These add up to 95 %. They need to add up to 100 %.', total: 95 });
  assert.equal(N.splitMacros(2370, k85(2370), 'custom', { carbs: 40, protein: 30, fat: 25 }), null, 'a 95 % split is refused');
  assert.equal(N.checkSplit({ carbs: 40.5, protein: 30, fat: 29.5 }).ok, false, 'whole percents only');
  assert.deepEqual([N.checkSplit({ carbs: 40, protein: 30, fat: 29 }).ok, N.checkSplit({ carbs: 40, protein: 30, fat: 31 }).message], [false, 'These add up to 101 %. They need to add up to 100 %.'], 'exactly 100');
  assert.equal(N.checkSplit({ carbs: -10, protein: 60, fat: 50 }).ok, false);
  assert.deepEqual(N.readSplit({ carbs: '40', protein: '30', fat: '30' }).split, C403030);
  assert.equal(N.readSplit({ carbs: '40', protein: '30', fat: '25' }).message, 'These add up to 95 %. They need to add up to 100 %.');
  assert.equal(N.readSplit({ carbs: '', protein: '30', fat: '30' }).ok, false);
  assert.equal(N.readSplit({ carbs: '0', protein: '40', fat: '60' }).ok, true, '0 % carbs is allowed');
  // A fat share under the floor: fatFloor. 85 kg at 1,200 kcal: 10 % fat is 13 g, the floor 51.
  const lowFat = N.splitMacros(1200, k85(1200), 'custom', { carbs: 60, protein: 30, fat: 10 });
  assert.deepEqual([lowFat.fat, lowFat.applied.includes('fatFloor')], [51, true]);
  // fatLowered: typed-in 500 kcal for 100 kg, whose floor (60 g) is more than the calories hold.
  const tiny = N.splitMacros(500, N.styleBase({ goal: 'lose', weightKg: 100 }, 500), 'custom', { carbs: 50, protein: 25, fat: 25 });
  assert.deepEqual([tiny.protein, tiny.carbs, tiny.fat, tiny.applied], [1, 0, 55, ['fatFloor', 'fatLowered', 'proteinLowered', 'sameAsBalanced']]);
  // Custom opens on your current split (Q4): A's Balanced 170 / 274 / 66 at 2,370 is 29 % protein, 25 % fat, 46 % carbs.
  assert.deepEqual(N.splitOf({ kcal: 2370, protein: 170, fat: 66 }), { carbs: 46, protein: 29, fat: 25 });
  // Targets you typed: Custom only, percent of your calories, no fat floor and no base protein.
  const typed = N.styleBase(null, 2000);
  assert.equal(typed.typed, true);
  assert.deepEqual(N.splitMacros(2000, typed, 'custom', C403030), { protein: 150, carbs: 201, fat: 66, applied: [], want: null }, 'floor(806 / 4)');
  for (const style of STYLES.slice(0, 5)) assert.equal(N.splitMacros(2000, typed, style), null, `${style} needs your body details`);
});

test('styles risk 6: invariants over a few thousand bodies and every style', () => {
  let count = 0;
  const splits = [C403030, { carbs: 0, protein: 40, fat: 60 }, { carbs: 10, protein: 35, fat: 55 }, { carbs: 65, protein: 20, fat: 15 }];
  for (const sex of N.sexes) for (const age of [15, 40, 85]) for (const h of [120, 165, 230]) for (const w of [30, 60, 100, 160, 300])
    for (const bf of [null, 8, 25, 50]) for (const activity of ['sitting', 'light', 'very']) for (const [goal, pace] of [['lose', 0.5], ['lose', 1], ['hold', 0], ['gain', 0.5]]) {
      const i = body(sex, age, h, w, activity, goal, pace, bf);
      if (bf !== null && N.leanKgOf(w, bf) < 20) continue;
      const c = N.calculateTargets(i);
      if (c.tooHigh) continue;
      const base = N.styleBase(i, c.kcal);
      for (const style of STYLES) for (const split of style === 'custom' ? splits : [null]) {
        const r = N.splitMacros(c.kcal, base, style, split);
        const used = uses([r.protein, r.carbs, r.fat]);
        const label = `${style} ${JSON.stringify(i)}`;
        assert.ok(used <= c.kcal && c.kcal - used <= 12, `${label}: uses ${used} of ${c.kcal}`);
        assert.ok(r.protein >= 0 && r.carbs >= 0 && r.fat >= 0, label);
        assert.ok(r.fat >= Math.min(base.floorF, Math.floor(c.kcal / 9)), `${label}: fat ${r.fat} under the floor ${base.floorF}`);
        if (style === 'keto') assert.ok(r.carbs <= 50, label);
        if (style === 'lowerCarb') assert.ok(r.carbs <= 150, label);
        if (style !== 'custom') assert.ok(r.protein >= base.p0 || r.applied.includes('proteinLowered'), `${label}: protein under base`);
        if (style === 'higherProtein') assert.ok(r.protein <= Math.max(base.p0, base.cap35), label);
        count++;
      }
    }
  assert.ok(count > 10000, `${count} splits`);
});

test('styles risk 1: three rows the same for the commonest user, and the sheet and result say so', () => {
  const him = body('male', 30, 180, 85, 'sitting', 'lose', 0.5);
  const her = body('female', 40, 165, 70, 'light', 'lose', 0.5);
  for (const [i, kcal, wanted] of [[him, 1730, [151, 166, 51]], [her, 1500, [131, 149, 42]]]) {
    assert.equal(N.calculateTargets(i).kcal, kcal);
    for (const style of ['balanced', 'higherProtein', 'higherCarb']) assert.deepEqual(pcf(i, style), wanted, style);
    for (const style of ['higherProtein', 'higherCarb']) {
      assert.ok(codes(i, style).includes('sameAsBalanced'), style);
      const c = N.styledCalc(N.calculateTargets(i), i, style);
      assert.match(N.styleLines({ styleId: style, styled: c, base: c.base }).did, /Same as Balanced at your calories\.$/);
    }
    assert.ok(!codes(i, 'balanced').includes('sameAsBalanced'), 'Balanced is not "the same as Balanced"');
    assert.ok(!codes(i, 'lowerCarb').includes('sameAsBalanced'));
  }
  assert.equal(N.sameText, 'Same as Balanced at your calories.');
});

test('styles risk 11: the reasons under each number follow the style', () => {
  const say = (i, style, split = null) => N.targetReasons(i, N.styledCalc(N.calculateTargets(i), i, style, split), 'kg');
  const bal = say(A, 'balanced');
  assert.deepEqual([bal.protein, bal.fat, bal.carbs], ['2.0 g per kg of body weight, for losing.', 'A quarter of your calories.', 'The rest of your calories.']);
  assert.deepEqual(bal, N.targetReasons(A, N.calculateTargets(A), 'kg'), 'Balanced says what the targets said before styles');
  assert.equal(say(A, 'higherProtein').protein, '2.4 g per kg of body weight, for losing.');
  assert.equal(say(B, 'higherProtein').protein, '2.2 g per kg of body weight, for maintaining.');
  const seven = body('male', 30, 180, 85, 'moderate', 'lose', 0.5, 12);
  assert.equal(say(seven, 'higherProtein').protein, '3.0 g per kg of lean mass (74.8 kg), for losing.');
  assert.equal(say(body('male', 30, 180, 85, 'moderate', 'gain', 0.25, 12), 'higherProtein').protein, '2.75 g per kg of lean mass (74.8 kg), for gaining.');
  const low = body('female', 55, 155, 60, 'sitting', 'lose', 1);
  assert.equal(say(low, 'higherProtein').protein, 'Held at 35 % of your calories (2.4 g per kg of body weight would be 144 g).');
  const eight = body('female', 45, 165, 100, 'light', 'lose', 0.5, 42);
  assert.equal(say(eight, 'higherProtein').protein, 'Held at 35 % of your calories (3.0 g per kg of lean mass would be 174 g).');
  assert.deepEqual([say(A, 'higherCarb').fat, say(B, 'higherCarb').fat], ['A fifth of your calories.', 'At least 0.6 g per kg of body weight.']);
  assert.equal(say(eight, 'higherCarb').fat, 'At least 0.75 g per kg of lean mass.');
  const keto = say(A, 'keto');
  assert.deepEqual([keto.protein, keto.fat, keto.carbs, keto.lowCarbs], ['2.0 g per kg of body weight, for losing.', 'The rest of your calories.', 'At most 50 g, or a tenth of your calories.', null]);
  assert.equal(say(B, 'keto').lowCarbs, null, 'B on Keto: 47 g of carbs, and no low-carbs note');
  const lower = say(A, 'lowerCarb');
  assert.deepEqual([lower.fat, lower.carbs, lower.lowCarbs], ['The rest of your calories.', 'At most 150 g, or a quarter of your calories.', null], 'no low-carbs note for Lower carb');
  const big = body('male', 55, 155, 145, 'sitting', 'lose', 0.5);
  assert.deepEqual([say(big, 'lowerCarb').fat, say(big, 'lowerCarb').carbs], ['At least 0.6 g per kg of body weight.', 'Lowered so fat stays at its lowest.']);
  const custom = say(A, 'custom', C403030);
  assert.deepEqual([custom.protein, custom.fat, custom.carbs], ['30 % of your calories.', '30 % of your calories.', 'The rest of your calories.']);
  // The low-carbs note still shows for a carbs-remainder style that is low in carbs.
  assert.ok(say(A, 'custom', { carbs: 0, protein: 40, fat: 60 }).lowCarbs);
});

test('styles: the result lines (what the style did, then its caution) and Custom\'s cautions', () => {
  const lines = (i, style, split = null) => { const c = N.styledCalc(N.calculateTargets(i), i, style, split); return N.styleLines({ styleId: style, split, styled: c, base: c.base }); };
  assert.deepEqual(lines(A, 'balanced'), { did: null, caution: null });
  assert.deepEqual(lines(A, 'higherCarb'), { did: 'That is 3.6 g of carbs per kg of body weight. ACSM suggests 5 to 7 g per kg for about an hour of training a day.', caution: null });
  assert.equal(lines(body('male', 30, 180, 85, 'moderate', 'lose', 0.5, 12), 'higherCarb').did.slice(0, 45), 'That is 3.9 g of carbs per kg of body weight.');
  assert.deepEqual(lines(A, 'higherProtein'), { did: 'Protein is 204 g.', caution: N.styleById('higherProtein').caution });
  assert.equal(lines(body('female', 55, 155, 60, 'sitting', 'lose', 1), 'higherProtein').did, 'Protein is held at 35 % of your calories, 105 g. Same as Balanced at your calories.');
  assert.deepEqual(lines(A, 'keto'), { did: 'Carbs are at most 50 g; fat is the rest.', caution: N.styleById('keto').caution });
  assert.equal(lines(body('male', 55, 155, 145, 'sitting', 'lose', 0.5), 'lowerCarb').did, 'Fat is at its lowest for your size, so carbs were lowered to 118 g to fit your calories. Same as Balanced at your calories.');
  assert.equal(lines(A, 'lowerCarb').caution, N.styleById('lowerCarb').caution);
  // Custom: one caution chosen by the split, plus the protein line when it gives less protein than Balanced.
  assert.equal(lines(A, 'custom', C403030).caution, null, '40/30/30 for A: 177 g, more than 170');
  assert.equal(lines(A, 'custom', { carbs: 10, protein: 35, fat: 55 }).caution, N.styleById('keto').caution);
  assert.equal(lines(A, 'custom', { carbs: 20, protein: 15, fat: 65 }).caution, `${N.styleById('lowerCarb').caution} This gives less protein than the 170 g Balanced sets.`);
  assert.equal(lines(A, 'custom', { carbs: 55, protein: 30, fat: 15 }).caution, 'Fat under 20 % of calories for a long time makes it hard to get some vitamins and essential fats.');
  assert.equal(lines(A, 'custom', { carbs: 70, protein: 10, fat: 20 }).caution, 'This gives less protein than the 170 g Balanced sets.');
  assert.equal(lines(A, 'custom', C403030).did, 'Your split: 40 % carbs, 30 % protein, 30 % fat.');
  assert.equal(N.styleCaution('custom', { carbs: 0, protein: 40, fat: 60 }, null, null), N.styleById('keto').caution, 'typed: no protein line');
});

test('styles risk 10: hand edits per style', () => {
  const c = N.styledCalc(N.calculateTargets(A), A, 'keto');
  const start = { kcal: c.kcal, protein: c.protein, carbs: c.carbs, fat: c.fat };
  assert.deepEqual(start, { kcal: 2370, protein: 170, carbs: 50, fat: 165 });
  // Calories down by 300: fat moves, carbs stay.
  const down = N.editStyled({ ...start, kcal: 2070 }, 'kcal', c.fatFloor, 'keto');
  assert.deepEqual([down.kcal, down.protein, down.carbs, down.fat, down.fatRest], [2070, 170, 50, 132, []]);
  // Far down: fat to its floor (51), then carbs, protein last.
  const far = N.editStyled({ ...start, kcal: 1200 }, 'kcal', c.fatFloor, 'keto');
  assert.deepEqual([far.protein, far.carbs, far.fat, far.fatRest], [170, 15, 51, ['carbsLowered']]);
  assert.equal(N.fatRestText(far.fatRest, far), 'Fat is at its lowest, 51 g, so carbs went down to 15 g.');
  const farther = N.editStyled({ ...start, kcal: 900 }, 'kcal', c.fatFloor, 'keto');
  assert.deepEqual([farther.protein, farther.carbs, farther.fat], [110, 0, 51]);
  assert.equal(N.fatRestText(farther.fatRest, farther), 'Fat is at its lowest, 51 g, so carbs went down to 0 and protein was lowered to 110 g.');
  // Calories up on Keto: fat rises, carbs never do.
  assert.deepEqual(N.editStyled({ ...start, kcal: 2670 }, 'kcal', c.fatFloor, 'keto').carbs, 50);
  // A macro edit changes calories, as before.
  const carbs80 = N.editStyled({ ...start, carbs: 80 }, 'carbs', c.fatFloor, 'keto');
  assert.deepEqual([carbs80.kcal, carbs80.carbs], [2485, 80]);
  assert.equal(N.overLimitText('keto', carbs80.kcal, carbs80.carbs), 'Carbs are above Keto\'s 50 g limit.');
  assert.equal(N.overLimitText('keto', 2370, 50), null);
  assert.equal(N.overLimitText('lowerCarb', 2370, 160), 'Carbs are above Lower carb\'s 148 g limit.');
  assert.equal(N.overLimitText('balanced', 2370, 600), null);
  // The style name stays with "edited by you": a record of the edit keeps style keto, edited true.
  const record = N.styleRecord(N.targetRecord({ from: '2026-12-03', now: NOW, values: carbs80, calc: c, inputs: A }), 'keto', null, c.applied);
  assert.deepEqual([record.style, record.edited, N.styleAbout(record).name, N.styleAbout(record).over], ['keto', true, 'Keto', 'Carbs are above Keto\'s 50 g limit.']);
  // Carbs-remainder styles keep today's edit rule.
  assert.deepEqual(N.editStyled({ kcal: 2070, protein: 204, carbs: 240, fat: 66 }, 'kcal', 51, 'higherProtein'), N.editTargets({ kcal: 2070, protein: 204, carbs: 240, fat: 66 }, 'kcal', 51));
});

// The checkTarget shipped before diet styles (commit 24a81f6), frozen here so a styled file is always checked against the
// code a phone may still run (risk 8).
function preStylesCheckTarget(record) {
  const isTime = value => typeof value === 'string' && Number.isFinite(Date.parse(value));
  const isAmount = n => typeof n === 'number' && Number.isFinite(n) && n >= 0;
  const plainValues = value => value && typeof value === 'object' && !Array.isArray(value) &&
    Object.values(value).every(item => item === null || ['string', 'number', 'boolean'].includes(typeof item)) &&
    Object.values(value).every(item => typeof item !== 'string' || item.length <= 200) &&
    Object.values(value).every(item => typeof item !== 'number' || Number.isFinite(item));
  if (!record || typeof record !== 'object' || Array.isArray(record) || record.v !== 1 || !N.isDay(record.from)) return false;
  if (record.createdAt !== undefined && !isTime(record.createdAt)) return false;
  if (record.off === true) return true;
  if (record.off !== undefined && record.off !== false) return false;
  const most = { kcal: 10000, grams: 2500 };
  if (!isAmount(record.kcal) || record.kcal <= 0 || record.kcal > most.kcal) return false;
  if (!['protein', 'carbs', 'fat'].every(key => record[key] === null || record[key] === undefined || (isAmount(record[key]) && record[key] <= most.grams))) return false;
  if (record.edited !== undefined && typeof record.edited !== 'boolean') return false;
  if (!['inputs', 'worked'].every(key => record[key] === null || record[key] === undefined || plainValues(record[key]))) return false;
  const i = record.inputs;
  const finite = (n, low, high) => typeof n === 'number' && Number.isFinite(n) && n >= low && n <= high;
  if (i && !(N.sexes.includes(i.sex) && Number.isInteger(i.birthYear) && finite(i.age, 0, 200) && finite(i.heightCm, 119, 231) &&
    finite(i.weightKg, 29.9, 300.1) && N.activities.some(a => a.key === i.activity) && N.goals.includes(i.goal) && finite(i.pacePercent, 0, 1) &&
    (i.bodyFat === undefined || i.bodyFat === null || finite(i.bodyFat, 3, 60)))) return false;
  const w = record.worked;
  if (w && !(['bmr', 'tdee', 'change', 'realPaceKg'].every(key => finite(w[key], -1e5, 1e5)) && w.tdee > 0 &&
    typeof w.floorApplied === 'boolean' && typeof w.capApplied === 'boolean' && (w.noDeficit === undefined || typeof w.noDeficit === 'boolean'))) return false;
  return true;
}
const styled = (i, style, split = null, from = '2026-12-03') => {
  const c = N.styledCalc(N.calculateTargets(i), i, style, split);
  return N.styleRecord(N.targetRecord({ from, now: NOW, values: c, calc: c, inputs: i }), style, split, c.applied);
};

test('styles risks 7 and 8: storage, the file check, backup and restore, and old code meeting a styled file', () => {
  const keto = styled(A, 'keto');
  assert.deepEqual([keto.style, keto.split, keto.edited, typeof keto.worked.applied], ['keto', null, false, 'string']);
  assert.equal(N.checkTarget(keto), true);
  const low = styled(body('female', 55, 155, 60, 'sitting', 'lose', 1), 'higherProtein');
  assert.equal(low.worked.applied, 'proteinAtBase,proteinCap,fatFloor,sameAsBalanced', 'a comma-joined string');
  assert.equal(N.checkTarget(low), true);
  assert.equal(N.checkTarget({ ...low, worked: { ...low.worked, applied: low.worked.applied.split(',') } }), false, 'an array fails the file check: keep the string');
  assert.equal(N.checkTarget({ ...low, worked: { ...low.worked, applied: 'x'.repeat(201) } }), false, 'at most 200 characters');
  // An unknown style id is kept and shown with no name.
  const fresh = { ...keto, style: 'somethingNew' };
  assert.deepEqual([N.checkTarget(fresh), N.styleOf(fresh), N.styleName(N.styleOf(fresh)), N.styleAbout(fresh).name], [true, 'somethingNew', null, null]);
  assert.equal(N.daySummary([], fresh).macros[1].unit, '/ 50 g', 'an unknown style is no limit');
  assert.equal(N.checkTarget({ ...keto, style: 'x'.repeat(41) }), false);
  assert.equal(N.checkTarget({ ...keto, style: 7 }), false);
  assert.equal(N.checkTarget({ ...keto, style: null }), true);
  // Custom's split: three whole percents adding to 100, else the record fails.
  const custom = styled(A, 'custom', C403030);
  assert.deepEqual([N.checkTarget(custom), custom.split], [true, C403030]);
  for (const split of [{ carbs: 40, protein: 30, fat: 25 }, { carbs: 40.5, protein: 30, fat: 29.5 }, [40, 30, 30], 'x', { carbs: 40, protein: 30, fat: 30, fibre: 0 }, { carbs: 40, protein: 60 }]) {
    assert.equal(N.checkTarget({ ...custom, split }), false, JSON.stringify(split));
  }
  // No style with inputs reads as Balanced; typed targets and "off" records have none.
  const old = N.targetRecord({ from: '2026-12-01', now: NOW, values: N.calculateTargets(A), calc: N.calculateTargets(A), inputs: A });
  assert.equal('style' in old, false);
  assert.deepEqual([N.styleOf(old), N.styleName(N.styleOf(old))], ['balanced', 'Balanced']);
  const typed = N.targetRecord({ from: '2026-12-01', now: NOW, values: { kcal: 2000, protein: 150, carbs: 200, fat: 66 } });
  assert.deepEqual([N.styleOf(typed), N.styleAbout(typed)], [null, null]);
  assert.equal(N.styleOf(N.offTarget({ from: '2026-12-02', now: NOW })), null);
  assert.equal(N.styleRecord(N.offTarget({ from: '2026-12-02', now: NOW }), 'keto').style, undefined);
  // Backup and restore: styled records come through readNutrition unchanged, and a second restore adds nothing.
  const records = [old, keto, styled(B, 'lowerCarb', null, '2026-12-04'), styled(A, 'custom', C403030, '2026-12-05'), { ...keto, from: '2026-12-06', style: 'somethingNew' }];
  const file = JSON.parse(JSON.stringify({ targets: records }));
  const read = N.readNutrition(file);
  assert.equal(read.total, 0);
  assert.deepEqual(read.data.targets, records);
  const plan = N.mergePlan({ targets: ['2026-11-30'] }, read.data);
  assert.equal(plan.counts.targets, 5);
  const again = N.mergePlan({ targets: records.map(r => r.from) }, read.data);
  assert.deepEqual([again.counts.targets, again.adds], [0, false]);
  // A bad split in a file is left out and counted, as a bad edited is.
  assert.equal(N.readNutrition({ targets: [{ ...custom, split: { carbs: 50, protein: 30, fat: 30 } }] }).skipped.targets, 1);
  // Nothing is added to settings.profile: the setup's profile has no style or split.
  assert.ok(!/profile[^\n]*style|style[^\n]*settings\.profile/.test(fs.readFileSync(path.join(__dirname, '..', 'nutrition-storage.js'), 'utf8')));
  // Risk 8: the pre-styles check keeps every styled record (string form) and drops the array form.
  for (const record of records) assert.equal(preStylesCheckTarget(record), true, record.from);
  assert.equal(preStylesCheckTarget({ ...low, worked: { ...low.worked, applied: ['fatFloor'] } }), false);
  // The frozen copy is the shipped one: it agrees with today's checkTarget on every record without a style.
  for (const record of [old, typed, N.offTarget({ from: '2026-12-02', now: NOW }), { ...old, edited: 'yes' }, { ...old, kcal: -1 }]) {
    assert.equal(preStylesCheckTarget(record), N.checkTarget(record));
  }
});

test('styles: the day screen and Home say "32 / 50 g limit" for Keto and Lower carb (DS15)', () => {
  const eat = (carbs, protein = 0) => [{ kcal: 4 * carbs + 4 * protein, protein, carbs, fat: 0 }];
  const keto = styled(A, 'keto');
  const s = N.daySummary(eat(32), keto);
  const carbs = s.macros.find(m => m.key === 'carbs');
  assert.deepEqual([carbs.unit, carbs.label, carbs.rest, carbs.limit], ['/ 50 g limit', 'Carbs 32 of 50 gram limit, 18 left', '18 g left', true]);
  assert.deepEqual(s.macros.filter(m => m.key !== 'carbs').map(m => m.unit), ['/ 170 g', '/ 165 g'], 'only carbs is a limit');
  const over = N.daySummary(eat(60), keto).macros[1];
  assert.deepEqual([over.unit, over.rest, over.progress.isOver, over.label], ['/ 50 g limit', '10 g over', true, 'Carbs 60 of 50 gram limit, 10 over']);
  assert.equal(N.daySummary(eat(32), styled(A, 'lowerCarb')).macros[1].unit, '/ 148 g limit');
  for (const style of ['balanced', 'higherProtein', 'higherCarb']) assert.equal(N.daySummary(eat(32), styled(A, style)).macros[1].unit, `/ ${styled(A, style).carbs} g`);
  assert.equal(N.daySummary(eat(32), styled(A, 'custom', { carbs: 5, protein: 40, fat: 55 })).macros[1].unit, '/ 31 g', 'Custom is never a limit');
  assert.equal(N.daySummary(eat(32), null).macros[1].unit, 'g');
});

test('styles: Change diet style from About saves a new record from today, same calories (DS14)', () => {
  const old = N.targetRecord({ from: '2026-11-20', now: NOW, values: N.calculateTargets(A), calc: N.calculateTargets(A), inputs: A });
  const next = N.restyle(old, 'keto', null, { from: '2026-12-03', now: NOW });
  assert.deepEqual([next.from, next.kcal, next.protein, next.carbs, next.fat, next.style, next.edited, next.worked.applied], ['2026-12-03', 2370, 170, 50, 165, 'keto', false, '']);
  assert.deepEqual(next.inputs, old.inputs);
  assert.equal(N.checkTarget(next), true);
  assert.deepEqual(N.styleAbout(next), { id: 'keto', name: 'Keto', did: 'Carbs are at most 50 g; fat is the rest.', caution: N.styleById('keto').caution, net: N.netCarbsText, over: null });
  // Back to Balanced gives the worked-out numbers again.
  const back = N.restyle(next, 'balanced', null, { from: '2026-12-04', now: NOW });
  assert.deepEqual([back.protein, back.carbs, back.fat, back.edited, back.style], [170, 274, 66, false, 'balanced']);
  // Edited calories stay edited.
  const edited = { ...old, kcal: 2200, protein: 170, carbs: 231, fat: 66, edited: true };
  const fromEdited = N.restyle(edited, 'lowerCarb', null, { from: '2026-12-03', now: NOW });
  assert.deepEqual([fromEdited.kcal, fromEdited.edited, fromEdited.carbs], [2200, true, 137]);
  // Typed targets: Custom only (percent of your typed calories).
  const typed = N.targetRecord({ from: '2026-11-20', now: NOW, values: { kcal: 2000, protein: 150, carbs: 200, fat: 66 } });
  assert.equal(N.restyle(typed, 'keto', null, { from: '2026-12-03', now: NOW }), null);
  const custom = N.restyle(typed, 'custom', { carbs: 30, protein: 30, fat: 40 }, { from: '2026-12-03', now: NOW });
  assert.deepEqual([custom.kcal, custom.protein, custom.carbs, custom.fat, custom.style, custom.split, custom.inputs, custom.worked], [2000, 150, 152, 88, 'custom', { carbs: 30, protein: 30, fat: 40 }, null, null]);
  assert.equal(N.checkTarget(custom), true);
});

test('styles risk 12: under 18, the same styles, numbers, reasons and cautions as an adult, plus the one sentence', () => {
  const teen = body('male', 17, 180, 90, 'moderate', 'lose', 0.5, 15);
  const adult = body('male', 30, 180, 90, 'moderate', 'lose', 0.5, 15);
  for (const style of STYLES) {
    assert.deepEqual(pcf(teen, style), pcf(adult, style), style);
    const [t, a] = [teen, adult].map(i => N.styledCalc(N.calculateTargets(i), i, style, style === 'custom' ? C403030 : null));
    assert.deepEqual(N.styleLines({ styleId: style, split: t.split, styled: t, base: t.base }), N.styleLines({ styleId: style, split: a.split, styled: a, base: a.base }));
    const [rt, ra] = [N.targetReasons(teen, t, 'kg'), N.targetReasons(adult, a, 'kg')];
    assert.deepEqual({ ...rt, underEighteen: null }, { ...ra, underEighteen: null });
    assert.deepEqual([rt.underEighteen, ra.underEighteen], [N.underEighteenText, null]);
  }
  // No style rule reads the age: the settings and the list have nothing about it.
  assert.ok(!/age|minor|teen/i.test(JSON.stringify(N.targetSettings.styles)) && !/18/.test(JSON.stringify(N.dietStyles)));
});

// ---------- diet styles, build review 2026-12-03 (planning/DIET_STYLES_BUILD_REVIEW.md) ----------
test('styles review M2: the split for the calories in the field, with its own cap, line and codes', () => {
  const c = N.calculateTargets(A);
  // Calories typed to 1,500, then Higher protein: the cap at 1,500 is 131 g, which is base there too.
  const hp = N.styledCalc(c, A, 'higherProtein', null, 1500);
  assert.deepEqual([hp.kcal, hp.protein, hp.carbs, hp.fat, hp.proteinCapped, hp.proteinWanted], [1500, 131, 129, 51, true, 170]);
  assert.equal(N.styleLines({ styleId: 'higherProtein', styled: hp, base: hp.base }).did, 'Protein is held at 35 % of your calories, 131 g. Same as Balanced at your calories.');
  assert.equal(N.styledCalc(c, A, 'higherProtein').proteinCapped, false, 'at the worked-out 2,370 it is not capped');
  // Higher carb at 1,500: carbs per kg from the carbs shown.
  const hc = N.styledCalc(c, A, 'higherCarb', null, 1500);
  assert.match(N.styleLines({ styleId: 'higherCarb', styled: hc, base: hc.base }).did, /^That is 1\.5 g of carbs per kg/);
  // Lower carb at 600: carbs and protein lowered, and those are the codes the record keeps.
  const lc = N.styledCalc(c, A, 'lowerCarb', null, 600);
  assert.deepEqual([lc.protein, lc.carbs, lc.fat, lc.applied], [35, 0, 51, ['carbsLowered', 'proteinLowered', 'sameAsBalanced']]);
  assert.match(N.styleLines({ styleId: 'lowerCarb', styled: lc, base: lc.base }).did, /^Carbs and protein were lowered to fit your calories\./);
  assert.equal(N.styleRecord(N.targetRecord({ from: '2026-12-03', now: NOW, values: lc, calc: N.styledCalc(c, A, 'lowerCarb'), inputs: A }), 'lowerCarb', null, lc.applied).worked.applied, 'carbsLowered,proteinLowered,sameAsBalanced');
  // Reasons follow the calories given too: Keto at 600 says protein was lowered.
  assert.equal(N.targetReasons(A, N.styledCalc(c, A, 'keto', null, 600), 'kg').protein, 'Lowered to fit your calories.');
  assert.equal(N.targetReasons(A, N.styledCalc(c, A, 'custom', { carbs: 50, protein: 25, fat: 25 }, 600), 'kg').protein, 'Lowered to fit your calories.');
  assert.equal(N.targetReasons(A, N.styledCalc(c, A, 'keto', null, 600), 'kg').carbs, 'Lowered so fat stays at its lowest.');
});

test('styles review M4: Custom\'s caution from the grams when the floor changed the split, from the percents otherwise', () => {
  const cust = (w, kcal, split) => { const base = N.styleBase({ goal: 'lose', weightKg: w, bodyFat: null }, kcal); const r = N.splitMacros(kcal, base, 'custom', split);
    return { r, caution: N.styleLines({ styleId: 'custom', split, styled: r, base }).caution }; };
  const keto = N.styleById('keto').caution;
  const lower = N.styleById('lowerCarb').caution;
  const kidney = N.styleById('higherProtein').caution;
  // The review's case: 26 / 64 / 10 at 2,000 kcal for 85 kg is 320 P, 65 C, 51 F: carbs 13 %, fat 23 %.
  const review = cust(85, 2000, { carbs: 26, protein: 64, fat: 10 });
  assert.deepEqual([review.r.protein, review.r.carbs, review.r.fat], [320, 65, 51]);
  assert.equal(review.caution, lower, 'not the fat sentence: fat came out at 23 %');
  // The 10 % edge from the grams: 11 / 63 / 26 at 1,200 kcal (60 kg) gives 30 g carbs, exactly 10 %: Keto's.
  assert.deepEqual([cust(60, 1200, { carbs: 11, protein: 63, fat: 26 }).r.carbs, cust(60, 1200, { carbs: 11, protein: 63, fat: 26 }).caution], [30, keto]);
  // Just over: 10 / 51 / 39 at 1,380 kcal (100 kg) gives 35 g, 10.1 %: Lower carb's, though 10 % was typed.
  assert.deepEqual([cust(100, 1380, { carbs: 10, protein: 51, fat: 39 }).r.carbs, cust(100, 1380, { carbs: 10, protein: 51, fat: 39 }).caution], [35, lower]);
  // The 25 % edge from the grams: 26 / 48 / 26 at 1,200 (60 kg) gives 75 g, exactly 25 %: Lower carb's.
  assert.equal(cust(60, 1200, { carbs: 26, protein: 48, fat: 26 }).caution, lower);
  // Just over: 25 / 49 / 26 at 1,240 (60 kg) gives 78 g, 25.2 %, with 151 g protein (48.7 %): Higher protein's.
  assert.equal(cust(60, 1240, { carbs: 25, protein: 49, fat: 26 }).caution, kidney);
  // Unchanged splits use the typed percents (rounding down moves a typed 10 % a little over).
  const typed = split => cust(85, 2370, split).caution;
  assert.equal(typed({ carbs: 10, protein: 35, fat: 55 }), keto, '10 % typed');
  assert.equal(typed({ carbs: 25, protein: 30, fat: 45 }), lower, '25 % typed');
  assert.equal(typed({ carbs: 26, protein: 30, fat: 44 }), null, '26 %: no carbs sentence, fat and protein fine');
  // Optional 3: over 35 % protein takes Higher protein's sentence when no carbs sentence applies; one sentence at most.
  assert.equal(typed({ carbs: 26, protein: 36, fat: 38 }), kidney);
  assert.equal(typed({ carbs: 50, protein: 36, fat: 14 }), kidney, 'before the fat sentence');
  assert.equal(typed({ carbs: 20, protein: 40, fat: 40 }), lower, 'a carbs sentence first');
  assert.equal(typed({ carbs: 40, protein: 35, fat: 25 }), null, 'exactly 35 %: none');
  assert.equal(typed({ carbs: 60, protein: 25, fat: 15 }), 'Fat under 20 % of calories for a long time makes it hard to get some vitamins and essential fats. This gives less protein than the 170 g Balanced sets.');
});

test('styles review optional 1: a calorie edit on Lower carb or Keto keeps carbs at the style\'s limit', () => {
  const lc = N.styledCalc(N.calculateTargets(A), A, 'lowerCarb');
  const down = N.editStyled({ kcal: 2000, protein: 170, carbs: 148, fat: 122 }, 'kcal', lc.fatFloor, 'lowerCarb');
  assert.deepEqual([down.kcal, down.protein, down.carbs, down.fat], [2000, 170, 125, 91], 'carbs to 25 % of 2,000');
  assert.equal(N.overLimitText('lowerCarb', down.kcal, down.carbs), null, 'never over its own limit');
  const keto = N.editStyled({ kcal: 1459, protein: 170, carbs: 50, fat: 165 }, 'kcal', lc.fatFloor, 'keto');
  assert.deepEqual([keto.carbs, N.overLimitText('keto', keto.kcal, keto.carbs)], [36, null]);
  assert.equal(N.editStyled({ kcal: 3000, protein: 170, carbs: 50, fat: 165 }, 'kcal', 51, 'keto').carbs, 50, 'carbs never rise');
  assert.equal(N.editStyled({ kcal: 2000, protein: 170, carbs: 20, fat: 165 }, 'kcal', 51, 'keto').carbs, 20, 'carbs under the limit stay');
});

test('styles review: restyle, About, typed targets, Custom\'s line and the small gaps of section 6', () => {
  // Optional 2: an unedited record stays unedited, even when the stored workings round the other way.
  const odd = { from: '2026-11-20', v: 1, kcal: 3790, protein: 170, carbs: 600, fat: 105, edited: false, inputs: { ...A, birthYear: 1996 },
    worked: { bmr: 2000, tdee: 3795, change: 0, realPaceKg: 0, floorApplied: false, capApplied: false, noDeficit: false }, createdAt: NOW };
  assert.equal(N.restyle(odd, 'keto', null, { from: '2026-12-03', now: NOW }).edited, false);
  assert.equal(N.restyle({ ...odd, edited: true }, 'keto', null, { from: '2026-12-03', now: NOW }).edited, true, 'an edited one, off the worked-out calories, stays edited');
  // restyle stores the new style's codes.
  const low = body('female', 55, 155, 60, 'sitting', 'lose', 1);
  const plain = N.targetRecord({ from: '2026-11-20', now: NOW, values: N.calculateTargets(low), calc: N.calculateTargets(low), inputs: low });
  assert.equal(N.restyle(styled(low, 'keto'), 'higherProtein', null, { from: '2026-12-03', now: NOW }).worked.applied, 'proteinAtBase,proteinCap,fatFloor,sameAsBalanced');
  assert.equal(N.restyle(plain, 'higherCarb', null, { from: '2026-12-03', now: NOW }).worked.applied, 'fatFloor,sameAsBalanced');
  // About hides the style's line on an edited worked-out record, keeps it for typed targets; net carbs only for the limits.
  const keto = styled(A, 'keto');
  assert.equal(N.styleAbout({ ...keto, edited: true }).did, null);
  assert.equal(N.styleAbout(keto).did, 'Carbs are at most 50 g; fat is the rest.');
  for (const style of ['balanced', 'higherProtein', 'higherCarb']) assert.equal(N.styleAbout(styled(A, style)).net, null, style);
  assert.equal(N.styleAbout(styled(A, 'lowerCarb')).net, N.netCarbsText);
  const typedRecord = N.targetRecord({ from: '2026-11-20', now: NOW, values: { kcal: 2000, protein: 150, carbs: 200, fat: 66 } });
  const typedCustom = N.restyle(typedRecord, 'custom', C403030, { from: '2026-12-03', now: NOW });
  assert.equal(N.styleAbout(typedCustom).did, 'Your split: 40 % carbs, 30 % protein, 30 % fat.', 'typed targets keep the line');
  // Custom's line when the floor holds fat, and "Protein was lowered" on a carbs-remainder style.
  const heavy = N.styleBase({ goal: 'lose', weightKg: 100, bodyFat: null }, 500);
  const tiny = N.splitMacros(500, heavy, 'custom', { carbs: 50, protein: 25, fat: 25 });
  assert.equal(N.styleLines({ styleId: 'custom', split: { carbs: 50, protein: 25, fat: 25 }, styled: tiny, base: heavy }).did,
    'Your split: 50 % carbs, 25 % protein, 25 % fat. Fat is held at its lowest for your size, 55 g. Protein was lowered to fit your calories. Same as Balanced at your calories.');
  const hc = N.splitMacros(500, heavy, 'higherCarb');
  assert.equal(N.styleLines({ styleId: 'higherCarb', styled: hc, base: heavy }).did.includes('Protein was lowered to fit your calories.'), true);
  // A typed base has no fat floor: 90 / 5 / 5 at 2,000 keeps fat at 11 g.
  const typedSplit = N.splitMacros(2000, N.styleBase(null, 2000), 'custom', { carbs: 90, protein: 5, fat: 5 });
  assert.deepEqual([typedSplit.protein, typedSplit.carbs, typedSplit.fat, typedSplit.applied], [25, 450, 11, []]);
  // readSplit refuses a blank field even when the other two add to 100; splitOf never gives a negative percent.
  assert.equal(N.readSplit({ carbs: '', protein: '50', fat: '50' }).ok, false);
  assert.deepEqual(N.splitOf({ kcal: 1000, protein: 300, fat: 50 }), { carbs: 0, protein: 100, fat: 0 });
  assert.deepEqual(N.splitOf({ kcal: 1000, protein: 200, fat: 50 }), { carbs: 0, protein: 80, fat: 20 });
});

// ---------- 2d, first commit: weight trend, weekly change, goal, body fat, measurements (Weight Tracking note) ----------
const closeTo = (actual, wanted, label, eps = 1e-9) => assert.ok(Math.abs(actual - wanted) < eps, `${label}: ${actual} is not ${wanted}`);
const wi = (date, weight, unit = 'kg') => ({ date, weight, unit });

test('2d: the trend table (79.96, 79.984, 79.9256, 79.749736 after a gap of 2)', () => {
  const s = N.weightTrend([wi('2026-12-01', 80.0), wi('2026-12-02', 79.6), wi('2026-12-03', 80.2), wi('2026-12-04', 79.4), wi('2026-12-06', 79.0)]);
  closeTo(s[0].trend, 80.0, 'day 1 is the first weigh-in');
  closeTo(s[1].trend, 79.96, 'day 2');
  closeTo(s[2].trend, 79.984, 'day 3');
  closeTo(s[3].trend, 79.9256, 'day 4');
  closeTo(s[4].trend, 79.749736, 'day 6, gap of 2: factor 0.19');
  closeTo(N.trendOn(s, '2026-12-05'), 79.9256, 'a day without a weigh-in keeps the last trend');
  assert.equal(N.trendOn(s, '2026-11-30'), null, 'before the first weigh-in there is no trend');
  // Weigh-ins given out of order, and in lb: sorted, and converted with / 2.20462 before any maths.
  const lb = N.weightTrend([wi('2026-12-02', 79.6 * 2.20462, 'lb'), wi('2026-12-01', 80.0)]);
  closeTo(lb[1].trend, 79.96, 'mixed lb and kg', 1e-9);
  assert.deepEqual(N.weightTrend([wi('2026-12-01', 0), wi('bad', 80), wi('2026-12-02', 80, 'st')]), [], 'unreadable weigh-ins are left out');
});

test('2d: the lag table: weekly change under a steady 0.5 kg a week, daily weigh-ins (-0.252, -0.381, -0.443, -0.473)', () => {
  const start = '2026-01-01';
  const weekAt = dayCount => {
    const list = [];
    for (let d = 0; d <= dayCount; d++) list.push(wi(N.addDays(start, d), 90 - 0.5 / 7 * d));
    return N.weeklyChange(N.weightTrend(list));
  };
  assert.deepEqual([14, 21, 28, 35].map(d => Math.round(weekAt(d) * 1000) / 1000), [-0.252, -0.381, -0.443, -0.473]);
  assert.deepEqual([14, 21, 28, 35].map(d => Math.round(weekAt(d) / -0.5 * 100)), [50, 76, 89, 95], 'the share of the true 0.5');
});

test('2d: the 28-day rule (D16): 28 days, 8 weigh-ins, 2 in the last 7 days', () => {
  const list = days => days.map(d => wi(N.addDays('2026-11-01', d), 80 - d * 0.05));
  const full = [0, 4, 8, 12, 16, 20, 24, 28];
  assert.equal(N.rateReady(N.weightTrend(list(full)), '2026-11-29'), true, 'exactly 28 days, 8 weigh-ins, 2 in the last 7');
  assert.equal(N.rateReady(N.weightTrend(list([0, 4, 8, 12, 16, 20, 24, 27])), '2026-11-29'), false, '27 days is not enough');
  assert.equal(N.rateReady(N.weightTrend(list([0, 8, 12, 16, 20, 24, 28])), '2026-11-29'), false, '7 weigh-ins is not enough');
  assert.equal(N.rateReady(N.weightTrend(list([0, 4, 8, 12, 16, 20, 21, 28])), '2026-11-29'), false, 'only 1 in the last 7 days');
  assert.equal(N.rateReady(N.weightTrend(list(full)), '2026-12-01'), true, 'today and the 6 days before: Nov 25 and Nov 29 still count on Dec 1');
  assert.equal(N.rateReady(N.weightTrend(list(full)), '2026-12-02'), false, 'on Dec 2 only Nov 29 is in the last 7 days');
  // Before the rule, the plain line; after it, the weekly change in your unit to 0.1.
  const r1 = N.weightReport({ weighIns: list([0, 4, 8]), today: '2026-11-09', unit: 'kg' });
  assert.deepEqual([r1.showTrend, r1.ready, r1.rate], [true, false, null]);
  assert.equal(r1.since, `Trend down ${(Math.round((80 - r1.trendKg) * 10) / 10).toLocaleString('en-US')} kg since Nov 1`);
  const two = N.weightReport({ weighIns: list([0, 4]), today: '2026-11-09', unit: 'kg' });
  assert.deepEqual([two.showTrend, two.since], [false, null], 'the trend line starts at 3 weigh-ins');
  assert.equal(N.rateLine(-0.5, 'kg'), 'Down 0.5 kg a week');
  assert.equal(N.rateLine(-0.5, 'lb'), 'Down 1.1 lb a week', 'in lb for the screen only');
  assert.equal(N.rateLine(0.04, 'kg'), 'Holding steady');
  assert.equal(N.rateLine(-0.04, 'lb'), 'Holding steady', 'in lb too: 0.09 lb a week is under 0.05 kg, so the rate line agrees with the goal\'s "holding steady" (optional 12)');
  assert.equal(N.rateLine(-0.05, 'lb'), 'Down 0.1 lb a week');
  assert.equal(N.sinceLine(N.weightTrend([wi('2026-11-28', 80), wi('2026-11-29', 80), wi('2026-11-30', 80)]), 'kg'), 'Trend unchanged since Nov 28');
});

test('2d: the projected date example (82.0 on Dec 2, 83.0 on Nov 18, goal 78.0: Jan 27, 2027) and D17', () => {
  const p = N.projectGoal({ day: '2026-12-02', trendKg: 82.0, goalKg: 78.0, weeklyKg: (82.0 - 83.0) / 2 });
  assert.deepEqual(p, { kind: 'date', days: 56, date: '2027-01-27' });
  assert.equal(N.projectionLine(p), 'At this pace: around Jan 27, 2027.');
  assert.equal(N.projectGoal({ day: '2026-12-02', trendKg: 82, goalKg: 78, weeklyKg: -0.049 }).kind, 'flat', 'under 0.05 kg a week');
  assert.equal(N.projectGoal({ day: '2026-12-02', trendKg: 82, goalKg: 78, weeklyKg: -0.05 }).kind, 'date', 'exactly 0.05 is a pace');
  assert.equal(N.projectGoal({ day: '2026-12-02', trendKg: 82, goalKg: 78, weeklyKg: 0.3 }).kind, 'away');
  assert.equal(N.projectGoal({ day: '2026-12-02', trendKg: 82, goalKg: 78.5, weeklyKg: 0.3 }).kind, 'away');
  assert.equal(N.projectGoal({ day: '2026-12-02', trendKg: 82, goalKg: 81.5, weeklyKg: 0.3 }).kind, 'atGoal', 'within 0.5 kg');
  assert.equal(N.projectGoal({ day: '2026-12-02', trendKg: 82, goalKg: 81.49, weeklyKg: 0.3 }).kind, 'away');
  assert.deepEqual(N.projectGoal({ day: '2026-12-02', trendKg: 82, goalKg: 60, weeklyKg: -22 * 7 / 730 }), { kind: 'date', days: 730, date: '2028-12-01' }, '730 days is shown');
  assert.deepEqual(N.projectGoal({ day: '2026-12-02', trendKg: 82, goalKg: 60, weeklyKg: -22 * 7 / 731 }), { kind: 'far', days: 731 }, 'more than 2 years');
  assert.equal(N.projectGoal({ day: '2026-12-02', trendKg: 70, goalKg: 74, weeklyKg: 0.5 }).date, '2027-01-27', 'gaining works the same way');
  assert.equal(N.projectGoal({ day: '2026-12-02', trendKg: 82, goalKg: 78, weeklyKg: -0.42 }).days, 67, '66.67 days is rounded to the day, not cut');
  // The report: the goal date and the planned pace from the targets' real pace (after the cap and floor).
  const list = [];
  for (let d = 0; d <= 35; d++) list.push(wi(N.addDays('2026-10-28', d), 85 - 0.5 / 7 * d));
  const r = N.weightReport({ weighIns: list, today: '2026-12-02', unit: 'kg', goal: { weight: 78, unit: 'kg', setOn: '2026-11-01' }, target: { worked: { realPaceKg: 0.424 } } });
  assert.equal(r.ready, true);
  assert.equal(r.projection.kind, 'date');
  assert.match(r.planned, /^At your planned pace \(down 0\.42 kg a week\): around /);
  const hold = N.weightReport({ weighIns: list, today: '2026-12-02', unit: 'kg', goal: { weight: 78, unit: 'kg', setOn: '2026-11-01' }, target: { worked: { realPaceKg: 0 } } });
  assert.equal(hold.planned, undefined, 'Hold: no planned line');
  const gain = N.weightReport({ weighIns: list, today: '2026-12-02', unit: 'kg', goal: { weight: 78, unit: 'kg', setOn: '2026-11-01' }, target: { worked: { realPaceKg: -0.175 } } });
  assert.equal(gain.planned, 'At your planned pace (up 0.18 kg a week), your targets move you away from your goal.');
});

test('2d: goal weight: stored shape, cleared, the body-fat guard (no BMI)', () => {
  const g = N.makeGoal({ weight: 78, unit: 'kg', setOn: '2026-12-03', startTrendKg: 82.12345 });
  assert.deepEqual(g, { weight: 78, unit: 'kg', setOn: '2026-12-03', startTrendKg: 82.123, goal: 'lose' });
  assert.equal(N.checkGoal(g), true);
  closeTo(N.goalKgOf({ weight: 172, unit: 'lb', setOn: '2026-12-03' }), 172 / 2.20462, 'a goal in lb is kept in lb and read in kg');
  assert.equal(N.goalKgOf({ cleared: true, setOn: '2026-12-03' }), null);
  assert.equal(N.checkGoal({ cleared: true, setOn: '2026-12-03' }), true);
  assert.equal(N.checkGoal({ weight: 5, unit: 'kg', setOn: '2026-12-03' }), false, 'out of range');
  assert.equal(N.checkGoal({ weight: 78, unit: 'st', setOn: '2026-12-03' }), false);
  assert.equal(N.makeGoal({ weight: 90, unit: 'kg', setOn: '2026-12-03', startTrendKg: 82 }).goal, 'gain');
  // 85 kg at 12 % (lean 74.8): the male line is 8 %, so the lowest goal is 74.8 / 0.92 = 81.3 kg.
  assert.equal(N.goalGuard({ goalKg: 81.4, weightKg: 85, bodyFat: 12, sex: 'male' }).ok, true);
  const no = N.goalGuard({ goalKg: 81.2, weightKg: 85, bodyFat: 12, sex: 'male' });
  assert.deepEqual([no.ok, no.atGoal, no.line, no.error], [false, 7.9, 8, 'That goal would take your body fat lower than the app sets targets for, so it won\'t set it.']);
  assert.equal(N.goalGuard({ goalKg: 81.4, weightKg: 85, bodyFat: 12, sex: 'female' }).ok, false, 'female line 16 %');
  assert.equal(N.goalGuard({ goalKg: 78, weightKg: 85, bodyFat: 25, sex: null }).ok, true, 'no sex: the middle line, 12 %');
  assert.equal(N.goalGuard({ goalKg: 60, weightKg: 85, bodyFat: null, sex: 'male' }).ok, true, 'no body fat logged: no check');
  assert.equal(N.goalGuard({ goalKg: 72, weightKg: 70, bodyFat: 3, sex: 'male' }).ok, true, 'a goal above your weight is not a Lose goal (5.7 % at 72 kg, still set)');
});

test('2d: typing a weigh-in, a body fat and a measurement (decimal comma)', () => {
  assert.deepEqual(N.readWeight('81,45', 'kg'), { ok: true, value: 81.5 });
  assert.equal(N.readWeight('19', 'kg').error, 'Type a weight between 20 and 300 kg.');
  assert.equal(N.readWeight('40', 'lb').error, 'Type a weight between 44 and 661 lb.');
  assert.equal(N.readWeight('', 'lb').error, 'Type a weight in lb.');
  assert.equal(N.readWeight('8o', 'kg').error, 'Type a number, like 81.5.');
  assert.deepEqual(N.readBodyFat('18,5'), { ok: true, value: 18.5 });
  assert.equal(N.readBodyFat('2.9').ok, false);
  assert.equal(N.readBodyFat('3').ok, true);
  assert.equal(N.readBodyFat('60').ok, true);
  assert.equal(N.readBodyFat('60.1').error, 'Type a body fat between 3 and 60 %.');
  assert.deepEqual(N.readMeasure('33,5', 'in'), { ok: true, value: 33.5 });
  assert.equal(N.readMeasure('4', 'cm').ok, false);
  assert.equal(N.measureUnit('lb'), 'in');
  assert.equal(N.measureUnit('kg'), 'cm');
  closeTo(N.measureIn(33.5, 'in', 'cm'), 85.09, 'inches to cm', 1e-9);
});

test('2d: measurements and body fat as records: one per site per day, checked, no tombstones', () => {
  const m = N.makeMeasurement({ day: '2026-12-02', site: 'waist', value: 84.5, unit: 'cm', now: NOW });
  assert.deepEqual(m, { id: '2026-12-02:waist', v: 1, day: '2026-12-02', site: 'waist', value: 84.5, unit: 'cm', createdAt: NOW, updatedAt: NOW });
  const again = N.makeMeasurement({ day: '2026-12-02', site: 'waist', value: 84, unit: 'cm', now: '2026-12-03T08:00:00.000Z', before: m });
  assert.deepEqual([again.id, again.createdAt, again.updatedAt], ['2026-12-02:waist', NOW, '2026-12-03T08:00:00.000Z'], 'saving again replaces it, keeping createdAt');
  const bf = N.makeMeasurement({ day: '2026-12-02', site: 'body-fat', value: 18.5, unit: '%', method: 'scale', now: NOW });
  assert.equal(N.checkMeasurement(bf), true);
  assert.equal(N.checkMeasurement({ ...bf, value: 2.9 }), false, 'body fat under 3 %');
  assert.equal(N.checkMeasurement({ ...bf, value: 61 }), false);
  assert.equal(N.checkMeasurement({ ...bf, unit: 'cm' }), false, 'body fat is in %');
  assert.equal(N.checkMeasurement({ ...bf, method: 'guess' }), false);
  assert.equal(N.checkMeasurement({ ...m, unit: '%' }), false, 'a waist is not in %');
  // A backup carries body fat in its measurements part, and a bad reading is skipped and counted.
  const r = N.readNutrition({ measurements: [m, bf, { ...bf, id: '2026-12-03:body-fat', day: '2026-12-03', value: 70 }] });
  assert.deepEqual([r.data.measurements.length, r.skipped.measurements], [2, 1]);
  assert.deepEqual(N.readNutrition({ deleted: [{ store: 'measurements', id: m.id, at: NOW }] }).data.deleted, [], 'no tombstones for measurements');
});

test('2d: body fat: one method per line, the trend from 3, lean and fat mass from the nearest weight trend', () => {
  const read = (day, value, method = 'scale') => N.makeMeasurement({ day, site: 'body-fat', value, unit: '%', method, now: NOW });
  const weighIns = [wi('2026-12-01', 80)];
  const one = N.bodyFatReport({ records: [read('2026-12-02', 20)], weighIns, unit: 'kg' });
  assert.deepEqual([one.percent, one.showTrend, one.lean, one.fat], [20, false, 'Lean mass 64 kg', 'Fat mass 16 kg']);
  const three = N.bodyFatReport({ records: [read('2026-12-01', 20), read('2026-12-02', 19), read('2026-12-03', 21), read('2026-11-20', 30, 'calipers')], weighIns, unit: 'kg', today: '2026-12-03' });
  // Trend 20, 19.9, 20.01 (the calipers reading is another method, not in this line).
  assert.deepEqual([three.showTrend, three.percent, three.others, three.method], [true, 20, 1, 'scale']);
  assert.equal(three.leanSince, 'Lean mass about the same since Dec 1', 'the same weight and nearly the same body fat');
  const later = N.bodyFatReport({ records: [read('2026-11-01', 22), read('2026-12-01', 20)], weighIns: [wi('2026-11-01', 82), wi('2026-12-01', 81)], unit: 'kg', today: '2026-12-03' });
  // Nov 1: 82 x 0.78 = 63.96 lean. Dec 1: trend 82 + 0.9576 x (81 - 82) = 81.0424 (gap 30: 1 - 0.9^30), at 20 % (2 readings: the
  // latest reading) is 64.83 lean: up 0.9.
  closeTo(N.weightTrend([wi('2026-11-01', 82), wi('2026-12-01', 81)])[1].trend, 82 + (1 - 0.9 ** 30) * -1, 'gap of 30');
  assert.equal(later.leanSince, undefined, 'only 2 readings: no "since" line (review 2026-12-03, optional 8)');
  const third = N.bodyFatReport({ records: [read('2026-11-01', 22), read('2026-11-15', 21), read('2026-12-01', 20)], weighIns: [wi('2026-11-01', 82), wi('2026-12-01', 81)], unit: 'kg', today: '2026-12-03' });
  const bf = N.smooth([{ day: '2026-11-01', value: 22 }, { day: '2026-11-15', value: 21 }, { day: '2026-12-01', value: 20 }]).at(-1).trend;
  const leanNow = N.weightTrend([wi('2026-11-01', 82), wi('2026-12-01', 81)])[1].trend * (1 - bf / 100);
  assert.equal(third.leanSince, `Lean mass up ${Math.round((leanNow - 82 * 0.78) * 10) / 10} kg since Nov 1`, 'from 3 readings by one method');
  const far = N.bodyFatReport({ records: [read('2026-12-02', 20)], weighIns: [wi('2026-11-01', 80)], unit: 'kg' });
  assert.equal(far.lean, undefined, 'no weigh-in within 30 days (31 here): no lean or fat mass');
  assert.equal(N.bodyFatReport({ records: [read('2026-12-02', 20)], weighIns: [wi('2026-11-02', 80)], unit: 'kg' }).lean, 'Lean mass 64 kg', '30 days is near enough');
  assert.equal(N.bodyFatReport({ records: [read('2026-12-02', 20)], weighIns: [wi('2026-12-20', 80)], unit: 'kg' }).weightDay, '2026-12-20', 'a weigh-in after the reading counts too');
  assert.equal(N.latestBodyFat([read('2026-12-01', 20), read('2026-12-03', 18), N.makeMeasurement({ day: '2026-12-04', site: 'waist', value: 80, unit: 'cm', now: NOW })]).value, 18);
  assert.equal(N.leanAndFat(85, 12).leanKg.toFixed(1), '74.8');
});

test('2d: measurement reports in your unit, with the change since the first', () => {
  const m = (day, value, unit = 'cm', site = 'waist') => N.makeMeasurement({ day, site, value, unit, now: NOW });
  const r = N.measureReport([m('2026-12-02', 88), m('2026-12-16', 84.5), m('2026-12-09', 86), m('2026-12-03', 40, 'cm', 'neck')], 'waist', 'kg', '2026-12-20');
  assert.deepEqual([r.count, r.latestText, r.since], [3, '84.5 cm', 'Waist down 3.5 cm since Dec 2']);
  const mixed = N.measureReport([m('2026-12-02', 88), m('2026-12-16', 33.5, 'in')], 'waist', 'lb', '2026-12-20');
  assert.deepEqual([mixed.unit, mixed.latestText, mixed.since], ['in', '33.5 in', 'Waist down 1.1 in since Dec 2'], 'each saved with its unit, shown in yours');
  assert.equal(N.measureReport([], 'hips', 'kg').count, 0);
});

test('2d: the 2 kg re-check uses the trend, and Home\'s backup reminder counts measurements and body fat', () => {
  const record = { from: '2026-12-01', v: 1, kcal: 2370, protein: 170, carbs: 274, fat: 66, inputs: { weightKg: 85, goal: 'lose' } };
  // One weigh-in of 87.5 is 2.5 kg up; but against a trend of 85 for two weeks it is only 0.25 up: no card.
  const steady = [];
  for (let d = 0; d < 14; d++) steady.push(wi(N.addDays('2026-11-18', d), 85));
  assert.equal(N.weightMoved(record, [...steady, wi('2026-12-02', 87.5)]), null, 'one heavy weigh-in does not move the trend 2 kg');
  assert.deepEqual(N.weightMoved(record, [wi('2026-12-02', 87.5)]), { kg: 2.5, date: '2026-12-02' }, 'a first weigh-in is the trend');
  const rising = [...steady];
  for (let d = 0; d < 30; d++) rising.push(wi(N.addDays('2026-12-02', d), 88));
  assert.deepEqual(N.weightMoved(record, rising), { kg: Math.round((N.weightTrend(rising).at(-1).trend - 85) * 100) / 100, date: '2026-12-31' });
  const now = new Date('2026-12-21T10:00:00Z');
  const part = updatedAt => ({ foods: [], meals: [], entries: [], measurements: [{ id: '2026-12-05:waist', updatedAt }], deleted: [] });
  assert.deepEqual(N.foodBackupDue({ lastExport: null, part: part('2026-12-05T10:00:00Z'), now }), { reason: 'never' }, 'a measurement alone is something to back up');
  assert.deepEqual(N.foodBackupDue({ lastExport: '2026-12-01T10:00:00Z', part: part('2026-12-05T10:00:00Z'), now }), { reason: 'old', days: 20 });
  assert.equal(N.foodBackupDue({ lastExport: '2026-12-01T10:00:00Z', part: part('2026-11-30T10:00:00Z'), now }), null);
});

// ---------- 2d review (2026-12-03, planning/NUTRITION_2D_REVIEW.md): M1, M2, M5, M6 and the optional items ----------
// A steady true loss of 0.5 kg a week, daily from 2026-01-01 for `days` days, then a break of `gap` days, then daily
// for `after` more days. Gives the weigh-ins.
const steadyWith = (days, gap = 0, after = 0) => {
  const list = [];
  for (let d = 0; d < days; d++) list.push(wi(N.addDays('2026-01-01', d), 90 - 0.5 / 7 * d));
  for (let d = days - 1 + gap; gap && d <= days - 1 + gap + after; d++) list.push(wi(N.addDays('2026-01-01', d), 90 - 0.5 / 7 * d));
  return list;
};
// The rule as first written (a fixed 14 days, the first weigh-in ever), kept here only to show the reviewer's table.
const firstWeekly = series => { const l = series.at(-1); const b = N.trendOn(series, N.addDays(l.day, -14)); return b === null ? null : (l.trend - b) / 2; };

test('2d review M1: a break of more than 7 days starts the run again, and the change is divided by the real days', () => {
  const shown = (gap, after) => { const s = N.weightTrend(steadyWith(60, gap, after)); const today = s.at(-1).day; return { first: firstWeekly(s), now: N.rateReady(s, today) ? N.weeklyChange(s) : null }; };
  const two = n => (n === null ? null : Math.round(n * 100) / 100);
  // The reviewer's table (as first written): 13 and 14 days after a break of 5, 10, 14, 30 and 90 days.
  assert.deepEqual([5, 10, 14, 30, 90].map(g => [two(shown(g, 13).first), two(shown(g, 14).first)]),
    [[-0.65, -0.48], [-0.84, -0.43], [-1, -0.4], [-1.6, -0.3], [-3.76, -0.25]], 'the error the review found');
  // Now: a 5-day break keeps the run; the change over 19 real days is -0.50, then -0.48. Longer breaks hide it until the
  // new run covers 28 days, when it is the ordinary 28-day lag (compare the lag table's -0.443 on day 28).
  assert.deepEqual([two(shown(5, 13).now), two(shown(5, 14).now)], [-0.5, -0.48]);
  assert.deepEqual([10, 14, 30, 90].flatMap(g => [shown(g, 13).now, shown(g, 14).now]), Array(8).fill(null), 'hidden after a longer break');
  assert.deepEqual([5, 10, 14, 30, 90].map(g => two(shown(g, 28).now)), [-0.5, -0.48, -0.48, -0.45, -0.44], '28 days into the new run');
  // The break itself: more than 7 days. Exactly 7 days between two weigh-ins is not a break.
  const runOf = gap => N.currentRun(N.weightTrend([wi('2026-12-01', 80), wi(N.addDays('2026-12-01', gap), 80)])).length;
  assert.deepEqual([runOf(7), runOf(8)], [2, 1]);
  // Real days: weigh-ins every 5 days, so the anchor is 15 days back: (trend now - trend then) / 15 x 7.
  const sparse = N.weightTrend([0, 5, 10, 15, 20, 25, 30].map(d => wi(N.addDays('2026-11-01', d), 85 - d * 0.05)));
  closeTo(N.weeklyChange(sparse), (sparse.at(-1).trend - sparse[3].trend) / 15 * 7, 'divided by 15 real days');
  // The 8 weigh-ins count this run only: 40 before a 10-day break, 7 after over 28 days is not enough.
  const after = [...steadyWith(40), ...[0, 4, 8, 12, 16, 22, 28].map(d => wi(N.addDays('2026-02-19', d), 80))];
  assert.deepEqual(N.rateMissing(N.weightTrend(after), '2026-03-19'), ['count']);
});

test('2d review M6: with 15 to 27 daily weigh-ins a 14-day lookback exists, and the 28-day rule still hides the pace', () => {
  for (let n = 15; n <= 27; n++) {
    const list = steadyWith(n);
    const s = N.weightTrend(list);
    const today = s.at(-1).day;
    assert.notEqual(N.weeklyChange(s), null, `${n} weigh-ins: a lookback exists`);
    const r = N.weightReport({ weighIns: list, today, unit: 'kg', goal: { weight: 80, unit: 'kg', setOn: '2026-01-01', goal: 'lose' } });
    assert.deepEqual([r.ready, r.weeklyKg, r.rate, r.projection], [false, null, null, undefined], `${n} weigh-ins: hidden`);
    assert.match(r.wait, /^Weekly change and a goal date show once your weigh-ins cover 28 days/);
  }
  const ready = N.weightReport({ weighIns: steadyWith(29), today: '2026-01-29', unit: 'kg' });
  assert.deepEqual([ready.ready, ready.rate], [true, 'Down 0.4 kg a week'], '29 daily weigh-ins: 28 days covered');
});

test('2d review M2: both dates count from today, need a weigh-in at most 7 days old, and are never before today', () => {
  const goal = { weight: 80, unit: 'kg', setOn: '2026-01-01', goal: 'lose' };
  const target = { worked: { realPaceKg: 0.424 } };
  // Daily to Feb 9, then today is Feb 14: the latest weigh-in is 5 days old, still 2 in the last 7 days.
  const list = steadyWith(40);
  const r = N.weightReport({ weighIns: list, today: '2026-02-14', unit: 'kg', goal, target });
  assert.equal(r.ready, true);
  assert.equal(r.projection.date, N.addDays('2026-02-14', r.projection.days), 'counted from today, not from Feb 9');
  assert.ok(r.projection.date > '2026-02-14');
  const plannedDays = Math.round((80 - r.trendKg) / -0.424 * 7);
  assert.equal(r.planned, `At your planned pace (down 0.42 kg a week): around ${N.longDay(N.addDays('2026-02-14', plannedDays))}.`);
  // 7 days old: still dates (the planned one; the measured one has lost its 2 in the last 7 days).
  const seven = N.weightReport({ weighIns: list, today: '2026-02-16', unit: 'kg', goal, target });
  assert.deepEqual([seven.stale, seven.projection, typeof seven.planned], [false, undefined, 'string']);
  // 8 days old: neither date, "Weigh in to see your dates.", and the trend is "as of" its day.
  const stale = N.weightReport({ weighIns: list, today: '2026-02-17', unit: 'kg', goal, target });
  assert.deepEqual([stale.stale, stale.asOf, stale.datesWait, stale.planned, stale.projection, stale.left],
    [true, 'Feb 9', 'Weigh in to see your dates.', undefined, undefined, `${Math.round((stale.trendKg - 80) * 10) / 10} kg to go`]);
  // The review's case: the last weigh-in 100 days old gave a planned date months in the past. Now: none.
  const old = N.weightReport({ weighIns: list, today: '2026-05-20', unit: 'kg', goal, target });
  assert.deepEqual([old.planned, old.datesWait], [undefined, 'Weigh in to see your dates.']);
  // The planned line: none at the goal, "more than two years" far away.
  assert.equal(N.weightReport({ weighIns: list, today: '2026-02-10', unit: 'kg', goal: { ...goal, weight: 87.4 }, target }).planned, undefined, 'at the goal: no planned line');
  assert.equal(N.weightReport({ weighIns: list, today: '2026-02-10', unit: 'kg', goal: { ...goal, weight: 30 }, target }).planned, 'At your planned pace (down 0.42 kg a week): more than two years.');
});

test('2d review M5: past the goal in its own direction says so, with no date lines', () => {
  const list = steadyWith(40);   // trend about 87.4 on Feb 9
  const r = (goal, extra = {}) => N.weightReport({ weighIns: list, today: '2026-02-10', unit: 'kg', goal: { setOn: '2026-01-01', unit: 'kg', ...goal }, target: { worked: { realPaceKg: 0.424 } }, ...extra });
  const t = r({ weight: 80 }).trendKg;
  const past = r({ weight: Math.round((t + 3.5) * 10) / 10, goal: 'lose' });
  assert.deepEqual([past.past, past.left, past.projection, past.planned], [true, `You're ${Math.round((Math.round((t + 3.5) * 10) / 10 - t) * 10) / 10} kg past your goal.`, undefined, undefined]);
  assert.equal(r({ weight: Math.round((t - 3.5) * 10) / 10, goal: 'gain' }).past, true, 'a gain goal passed');
  assert.equal(r({ weight: Math.round((t + 0.4) * 10) / 10, goal: 'lose' }).left, 'You\'re at your goal.', 'within 0.5 kg is at the goal');
  assert.equal(r({ weight: Math.round((t + 3.5) * 10) / 10, goal: 'gain' }).past, undefined, 'a gain goal above you is to go');
  assert.equal(N.goalDirection({ startTrendKg: 85 }, 80), 'lose', 'no stored direction: from the trend it was set at');
  assert.equal(N.goalDirection({}, 80), null);
});

test('2d review: what a weekly change waits for, a weigh-in after today, a stale trend', () => {
  const s = N.weightTrend(steadyWith(10));
  assert.equal(N.rateWait(s, '2026-01-10'), 'Weekly change and a goal date show once your weigh-ins cover 28 days, with 8 or more and 2 in the last 7 days. You have 10 weigh-ins over 9 days.');
  const broke = N.weightTrend(steadyWith(40, 12, 3));
  assert.match(N.rateWait(broke, broke.at(-1).day), /^Weekly change and a goal date show once your weigh-ins since your break \(from Feb 21\) cover 28 days/);
  assert.equal(N.rateWait(N.weightTrend(steadyWith(40)), '2026-02-20'), 'Weigh in twice this week to see your weekly change.');
  // A weigh-in dated after today never counts as recent, and is not shown (optional 12).
  const future = [...steadyWith(35).slice(0, 29), wi('2026-02-20', 70)];
  assert.equal(N.rateReady(N.weightTrend(future), '2026-02-04'), false, 'only one real weigh-in in the last 7 days');
  // Daily Jan 1 to Jan 30, today Feb 5, one weigh-in dated Feb 6: without it only Jan 30 is in the last 7 days.
  assert.deepEqual(N.rateMissing(N.weightTrend([...steadyWith(30), wi('2026-02-06', 87)]), '2026-02-05'), ['recent'], 'a weigh-in after today is not one of the last 7 days');
  const report = N.weightReport({ weighIns: future, today: '2026-02-04', unit: 'kg' });
  assert.deepEqual([report.latest.day, report.future], ['2026-01-29', 1]);
});

test('2d review optional 1: the 2 kg card needs the trend and the latest weigh-in both over 2 kg, on the same side', () => {
  const record = { from: '2026-01-14', v: 1, kcal: 2000, protein: 150, carbs: 200, fat: 60, inputs: { weightKg: 82.5, goal: 'lose' } };
  const list = [...steadyWith(14).map(w => ({ ...w, weight: 85 })), wi('2026-01-14', 82.5), wi('2026-01-15', 82.6)];
  assert.equal(N.weightMoved(record, list), null, 'the review\'s case: the trend is 2.04 up, the weigh-in 0.1');
  closeTo(N.weightTrend(list).at(-1).trend - 82.5, 2.04, 'the trend alone would have said 2 kg up', 0.01);
  assert.deepEqual(N.weightMoved(record, [...list.slice(0, 15), wi('2026-01-15', 85.5)])?.kg > 2, true, 'both up: the card');
});

test('2d review optional 2 and 4: the goal guard holds the card\'s lean mass, says the number, and the exact line', () => {
  // The review's case: 25 % at 90 kg is 67.5 kg lean; at a goal of 72 kg that is 6.25 %, under the male 8 %.
  const g = N.goalGuard({ goalKg: 72, weightKg: 80, bodyFat: 25, sex: 'male', leanKg: 67.5 });
  assert.deepEqual([g.ok, g.atGoal], [false, 6.3]);
  assert.equal(N.goalGuard({ goalKg: 72, weightKg: 80, bodyFat: 25, sex: 'male' }).ok, true, 'from today\'s weight it would have passed');
  assert.equal(N.goalGuardNumber(g, 72, 'kg'), 'At 72 kg, with your lean mass held, your body fat would be about 6 %.');
  assert.equal(N.goalGuardNumber(g, 72, 'lb'), 'At 158.7 lb, with your lean mass held, your body fat would be about 6 %.');
  assert.equal(N.goalGuardNumber({ atGoal: 6.6 }, 70, 'kg'), 'At 70 kg, with your lean mass held, your body fat would be about 7 %.', 'rounded to the nearest whole percent');
  // Exactly on the line is allowed: 73.6 kg lean at 80 kg is 8 %.
  assert.equal(N.goalGuard({ goalKg: 80, weightKg: 90, bodyFat: 20, sex: 'male', leanKg: 73.6 }).ok, true, 'exactly 8 %');
  assert.equal(N.goalGuard({ goalKg: 79.9, weightKg: 90, bodyFat: 20, sex: 'male', leanKg: 73.6 }).ok, false, 'just under');
  // No sex saved: the middle line, 12 %.
  assert.deepEqual([N.goalGuard({ goalKg: 83.7, weightKg: 90, bodyFat: 20, leanKg: 73.6 }).ok, N.goalGuard({ goalKg: 83.6, weightKg: 90, bodyFat: 20, leanKg: 73.6 }).ok], [true, false]);
});

test('2d review optional 5 and 8: the newer body fat wins; a jump of more than 10 points asks first; lean mass "since" from 3', () => {
  const read = (day, value, method = 'scale', updatedAt = `${day}T08:00:00.000Z`) => ({ ...N.makeMeasurement({ day, site: 'body-fat', value, unit: '%', method, now: updatedAt }) });
  const records = [read('2026-12-01', 7.5)];
  assert.deepEqual(N.bodyFatNow({ records, profile: { bodyFat: 12 }, target: { createdAt: '2026-12-02T08:00:00.000Z' } }), { value: 12, day: null, from: 'setup' }, 'typed in the setup after the reading');
  assert.deepEqual(N.bodyFatNow({ records, profile: { bodyFat: 12 }, target: { createdAt: '2026-11-30T08:00:00.000Z' } }), { value: 7.5, day: '2026-12-01', from: 'log' }, 'logged after the setup');
  assert.deepEqual(N.bodyFatNow({ records: [], profile: { bodyFat: 12 } }), { value: 12, day: null, from: 'setup' });
  assert.equal(N.bodyFatNow({ records: [], profile: {} }), null);
  assert.equal(N.bodyFatJump([read('2026-11-19', 15)], { value: 45, method: 'scale' })?.value, 15, '45 after 15: ask first');
  assert.equal(N.bodyFatJump([read('2026-11-19', 15)], { value: 25, method: 'scale' }), null, '10 points exactly: no question');
  assert.equal(N.bodyFatJump([read('2026-11-19', 15)], { value: 45, method: 'calipers' }), null, 'another method is not compared');
  assert.equal(N.bodyFatJump([read('2026-11-19', 15)], { value: 45, method: 'scale', id: '2026-11-19:body-fat' }), null, 'editing that reading itself');
  const two = N.bodyFatReport({ records: [read('2026-11-19', 15), read('2026-12-01', 45)], weighIns: [wi('2026-11-19', 80), wi('2026-12-01', 80)], unit: 'kg' });
  assert.equal(two.leanSince, undefined, 'two readings: no "since" line');
});

test('2d review optional 9 and an older copy of the app: a file\'s goal is checked; commit e8598db\'s readNutrition keeps what it knows', () => {
  const bad = [{ weight: 'heavy', unit: 'kg', setOn: '2026-12-01' }, { weight: 5, unit: 'kg', setOn: '2026-12-01' }, { weight: 80, unit: 'kg' }];
  for (const goal of bad) {
    const r = N.readNutrition({ settings: { goal } });
    assert.deepEqual([r.data.settings.goal, r.skipped.settings], [null, 1], JSON.stringify(goal));
  }
  assert.deepEqual(N.readNutrition({ settings: { goal: { cleared: true, setOn: '2026-12-01' } } }).data.settings.goal, { cleared: true, setOn: '2026-12-01' });
  // The measurement check and the settings rule of commit e8598db (the code a phone may still run), frozen here.
  const oldMeasurement = m => m?.v === 1 && N.isDay(m.day) && typeof m.site === 'string' && m.site.length > 0 && m.site.length <= 40 && /^[a-z-]{1,40}$/.test(m.site) &&
    m.id === `${m.day}:${m.site}` && typeof m.value === 'number' && Number.isFinite(m.value) && m.value > 0 && m.value <= 1000 && ['cm', 'in'].includes(m.unit);
  const oldPlain = value => value && typeof value === 'object' && !Array.isArray(value) && Object.values(value).every(item => item === null || ['string', 'number', 'boolean'].includes(typeof item));
  const file = { measurements: [N.makeMeasurement({ day: '2026-12-02', site: 'waist', value: 84, unit: 'cm', now: NOW }), N.makeMeasurement({ day: '2026-12-02', site: 'body-fat', value: 18, unit: '%', method: 'scale', now: NOW })],
    settings: { goal: N.makeGoal({ weight: 78, unit: 'kg', setOn: '2026-12-02', startTrendKg: 82 }) } };
  assert.deepEqual([file.measurements.map(oldMeasurement), oldPlain(file.settings.goal), oldPlain({ cleared: true, setOn: '2026-12-02' })], [[true, false], true, true],
    'the old code keeps the waist and the goal, and counts the body-fat reading as one record it could not read');
  // The new code restoring the same file later adds exactly that reading.
  const plan = N.mergePlan({ foods: [], meals: [], entries: [], targets: [], measurements: ['2026-12-02:waist'], deleted: [], settings: { goal: true } }, N.readNutrition(file).data);
  assert.deepEqual(plan.measurements.map(m => m.id), ['2026-12-02:body-fat']);
});

// ---------- D73 (built 2026-12-05): lean and fat mass as lines, and a goal set as a body fat ----------
const fatRead = (day, value, method = 'scale') => N.makeMeasurement({ day, site: 'body-fat', value, unit: '%', method, now: NOW });

test('D73: lean and fat mass lines only from 3 readings by one method, each with a weigh-in within 30 days', () => {
  const weighIns = [wi('2026-11-01', 80), wi('2026-11-08', 80), wi('2026-11-15', 80)];
  const report = records => N.bodyFatReport({ records, weighIns, unit: 'kg', today: '2026-11-20' });
  const two = report([fatRead('2026-11-01', 20), fatRead('2026-11-08', 19)]);
  assert.deepEqual([two.showMass, two.mass.length], [false, 2], 'two readings: no lines');
  const mixed = report([fatRead('2026-11-01', 20), fatRead('2026-11-08', 19, 'calipers'), fatRead('2026-11-15', 21)]);
  assert.deepEqual([mixed.showMass, mixed.mass.length], [false, 2], 'three readings by two methods: no lines');
  const three = report([fatRead('2026-11-01', 20), fatRead('2026-11-08', 19), fatRead('2026-11-15', 21)]);
  assert.equal(three.showMass, true, 'three by one method');
  // Body-fat trend 20, then 20 + (1 - 0.9^7)(19 - 20), then on to 21 over 7 more days; the weight trend is 80 throughout.
  const t = N.smooth([{ day: '2026-11-01', value: 20 }, { day: '2026-11-08', value: 19 }, { day: '2026-11-15', value: 21 }]).map(p => p.trend);
  closeTo(t[1], 20 - (1 - 0.9 ** 7), 'the body-fat trend after a week');
  three.mass.forEach((point, i) => {
    const value = [20, 19, 21][i];
    closeTo(point.leanKg, 80 * (1 - value / 100), `lean from the reading ${i}`);
    closeTo(point.fatKg, 80 * value / 100, `fat from the reading ${i}`);
    closeTo(point.leanTrendKg, 80 * (1 - t[i] / 100), `lean from the trend ${i}`);
    closeTo(point.leanTrendKg + point.fatTrendKg, 80, `lean and fat add up to the weight ${i}`);
    assert.equal(point.weightDay, ['2026-11-01', '2026-11-08', '2026-11-15'][i]);
  });
  // A reading with no weigh-in within 30 days is left out of the lines; 3 that have one are still enough.
  const gap = report([fatRead('2026-10-01', 22), fatRead('2026-11-01', 20), fatRead('2026-11-08', 19), fatRead('2026-11-15', 21)]);
  assert.deepEqual([gap.mass.map(p => p.day), gap.showMass], [['2026-11-01', '2026-11-08', '2026-11-15'], true]);
  const short = N.bodyFatReport({ records: [fatRead('2026-09-01', 22), fatRead('2026-11-01', 20), fatRead('2026-11-08', 19)], weighIns, unit: 'kg', today: '2026-11-20' });
  assert.deepEqual([short.showTrend, short.mass.length, short.showMass], [true, 2, false], '3 readings but only 2 with a weigh-in near: no lines');
  // Weigh-ins in lb: the maths is in kg.
  const lb = N.bodyFatReport({ records: [fatRead('2026-11-01', 20), fatRead('2026-11-08', 20), fatRead('2026-11-15', 20)], weighIns: weighIns.map(w => wi(w.date, 176.4, 'lb')), unit: 'lb' });
  closeTo(lb.mass[0].leanKg, 176.4 / 2.20462 * 0.8, 'lb weigh-ins converted', 1e-9);
  assert.deepEqual(N.bodyFatReport({ records: [], weighIns, unit: 'kg' }), { count: 0 });
});

test('D73: the body-fat goal record: stored shape, direction, cleared, checked like the weight goal', () => {
  const g = N.makeFatGoal({ percent: 15, setOn: '2026-12-05', startPercent: 20.04, method: 'scale' });
  assert.deepEqual(g, { percent: 15, setOn: '2026-12-05', startPercent: 20, method: 'scale', goal: 'lose' });
  assert.equal(N.makeFatGoal({ percent: 12, setOn: '2026-12-05', startPercent: 9 }).goal, 'gain');
  assert.deepEqual(N.makeFatGoal({ percent: 15, setOn: '2026-12-05' }), { percent: 15, setOn: '2026-12-05', startPercent: null, method: null, goal: 'lose' });
  assert.equal(N.checkFatGoal(g), true);
  assert.equal(N.checkFatGoal({ cleared: true, setOn: '2026-12-05' }), true);
  assert.equal(N.fatGoalOf({ cleared: true, setOn: '2026-12-05' }), null, 'a cleared goal is no goal');
  assert.equal(N.fatGoalOf(g), 15);
  assert.equal(N.checkFatGoal({ percent: 3, setOn: '2026-12-05' }) && N.checkFatGoal({ percent: 60, setOn: '2026-12-05' }), true, 'the ends of 3 to 60');
  const bad = [null, [], { percent: 15 }, { ...g, percent: 2.9 }, { ...g, percent: 60.1 }, { ...g, percent: '15' }, { ...g, percent: NaN }, { ...g, setOn: '5 Dec' },
    { ...g, startPercent: 70 }, { ...g, method: 'xray' }, { ...g, goal: 'hold' }];
  for (const goal of bad) assert.equal(N.checkFatGoal(goal), false, JSON.stringify(goal));
  assert.deepEqual([N.readBodyFat('', { blank: 'Type a goal body fat %.' }).error, N.readBodyFat('').error, N.readBodyFat('15,5').value], ['Type a goal body fat %.', 'Type your body fat %.', 15.5]);
});

test('D73: the body-fat goal guard: under the Lose line for your sex and under your body fat now is refused', () => {
  assert.deepEqual(N.fatGoalGuard({ percent: 7.9, nowPercent: 20, sex: 'male' }), { ok: false, line: 8, error: 'That goal is under 8 %, lower than the app sets targets for, so it won\'t set it.' });
  assert.equal(N.fatGoalGuard({ percent: 8, nowPercent: 20, sex: 'male' }).ok, true, 'exactly on the line');
  assert.deepEqual([N.fatGoalGuard({ percent: 15.9, nowPercent: 25, sex: 'female' }).ok, N.fatGoalGuard({ percent: 16, nowPercent: 25, sex: 'female' }).ok], [false, true]);
  assert.deepEqual([N.fatGoalGuard({ percent: 11.9, nowPercent: 20 }).ok, N.fatGoalGuard({ percent: 12, nowPercent: 20 }).ok], [false, true], 'no sex saved: 12 %');
  assert.equal(N.fatGoalGuard({ percent: 7, nowPercent: 6, sex: 'male' }).ok, true, 'a goal above your body fat now, back toward the line, is not refused');
  assert.equal(N.fatGoalGuard({ percent: 7, nowPercent: 7, sex: 'male' }).ok, true, 'the same as now');
});

test('D73: the body-fat goal: points to go, the weight with your lean mass held (kg and lb), at and past the goal', () => {
  const fat = N.bodyFatReport({ records: [fatRead('2026-12-01', 20)], weighIns: [wi('2026-12-01', 80)], unit: 'kg', today: '2026-12-05' });
  const r = (goal, unit = 'kg', f = fat) => N.fatGoalReport({ goal: { setOn: '2026-12-01', startPercent: 20, method: 'scale', ...goal }, fat: f, unit, today: '2026-12-05' });
  assert.equal(N.fatGoalReport({ goal: null, fat, unit: 'kg', today: '2026-12-05' }), null);
  assert.equal(N.fatGoalReport({ goal: { cleared: true, setOn: '2026-12-01' }, fat, unit: 'kg', today: '2026-12-05' }), null);
  // 80 kg at 20 % is 64 kg lean; at 15 % that is 64 / 0.85 = 75.29 kg, 4.71 kg of fat to lose.
  const kg = r({ percent: 15, goal: 'lose' });
  assert.deepEqual([kg.left, kg.weightLine], ['5 points to go', 'With your lean mass held, that is about 75.3 kg: about 4.7 kg of fat to lose.']);
  closeTo(kg.goalKg, 64 / 0.85, 'the goal weight');
  const lb = r({ percent: 15, goal: 'lose' }, 'lb');
  assert.equal(lb.weightLine, `With your lean mass held, that is about ${Math.round(64 / 0.85 * 2.20462 * 10) / 10} lb: about ${Math.round((80 - 64 / 0.85) * 2.20462 * 10) / 10} lb of fat to lose.`);
  assert.equal(lb.weightLine, 'With your lean mass held, that is about 166 lb: about 10.4 lb of fat to lose.');
  assert.equal(r({ percent: 19, goal: 'lose' }).left, '1 point to go');
  assert.equal(r({ percent: 18.5, goal: 'lose' }).left, '1.5 points to go');
  const gain = r({ percent: 25, goal: 'gain', startPercent: 18 });
  assert.deepEqual([gain.left, gain.weightLine], ['5 points to go', 'With your lean mass held, that is about 85.3 kg: about 5.3 kg of fat to gain.']);
  // At the goal: within 0.5 points either side, and no weight or date lines.
  for (const percent of [19.5, 19.6, 20, 20.5]) {
    const at = r({ percent, goal: percent > 20 ? 'gain' : 'lose' });
    assert.deepEqual([at.atGoal, at.left, at.weightLine, at.projection], [true, 'You\'re at your goal.', undefined, undefined], `goal ${percent}`);
  }
  // Past it in its own direction by more than 0.5 points (as D75): said plainly, no date.
  const past = r({ percent: 22, goal: 'lose' });
  assert.deepEqual([past.past, past.left, past.weightLine, past.dateWait], [true, 'You\'re 2 points past your goal.', undefined, undefined]);
  assert.equal(r({ percent: 15, goal: 'gain' }).left, 'You\'re 5 points past your goal.', 'a gain goal passed');
  assert.equal(r({ percent: 22, goal: undefined, startPercent: 25 }).past, true, 'no stored direction: from the body fat it was set at');
  assert.equal(r({ percent: 22, goal: undefined, startPercent: null }).left, '2 points to go', 'no direction at all: never "past"');
  // Set from another method's line: said, since methods are never mixed.
  assert.equal(r({ percent: 15, goal: 'lose', method: 'calipers' }).otherMethod, 'You set this goal from calipers readings. Your latest reading is by smart scale, so the two may not compare.');
  assert.equal(r({ percent: 15, goal: 'lose' }).otherMethod, undefined);
  // No reading any more (all deleted): it says what to do.
  assert.deepEqual(r({ percent: 15 }, 'kg', { count: 0 }), { percent: 15, wait: 'Log your body fat to see how far you have to go.' });
  // No weigh-in within 30 days of the reading: points only, and why there is no date.
  const alone = r({ percent: 15, goal: 'lose' }, 'kg', N.bodyFatReport({ records: [fatRead('2026-12-01', 20)], weighIns: [], unit: 'kg' }));
  assert.deepEqual([alone.left, alone.weightLine, alone.dateWait], ['5 points to go', undefined, 'Log a weigh-in near your body fat reading to see a date.']);
});

test('D73: the body-fat goal date: the weight\'s weekly change, the 28-day rule, a fresh weigh-in and a reading at most 30 days old', () => {
  const list = steadyWith(40);   // daily Jan 1 to Feb 9, down 0.5 kg a week
  const at = (today, records, goalPercent = 20, weighIns = list) => {
    const fat = N.bodyFatReport({ records, weighIns, unit: 'kg', today });
    const weight = N.weightReport({ weighIns, today, unit: 'kg' });
    return { fat, weight, report: N.fatGoalReport({ goal: N.makeFatGoal({ percent: goalPercent, setOn: '2026-01-01', startPercent: fat.percent, method: 'scale' }), fat, weight, unit: 'kg', today }) };
  };
  const { fat, weight, report } = at('2026-02-10', [fatRead('2026-02-09', 25)]);
  assert.equal(weight.ready, true);
  const goalKg = fat.leanKg / 0.8;
  const days = Math.round((goalKg - weight.trendKg) / weight.weeklyKg * 7);
  assert.deepEqual([report.projection.kind, report.projection.date], ['date', N.addDays('2026-02-10', days)], 'counted from today with the weight\'s weekly change');
  assert.equal(report.projectionText, `At your weight's pace, with your lean mass held: around ${N.longDay(N.addDays('2026-02-10', days))}.`);
  assert.ok(report.projection.date > '2026-02-10');
  // The weigh-ins more than 7 days old: no date (D74).
  assert.deepEqual([at('2026-02-17', [fatRead('2026-02-09', 25)]).report.dateWait, at('2026-02-17', [fatRead('2026-02-09', 25)]).report.projection], ['Weigh in to see a date.', undefined]);
  // The reading more than 30 days old (the weight within 30 days of it): no date until a new reading.
  assert.equal(at('2026-02-10', [fatRead('2026-01-10', 25)]).report.dateWait, 'Log your body fat to see a date. Your latest reading is more than 30 days old.');
  assert.equal(at('2026-02-10', [fatRead('2026-01-11', 25)]).report.dateWait, undefined, 'exactly 30 days old still gives a date');
  // Before the 28-day rule: 20 daily weigh-ins.
  const early = at('2026-01-20', [fatRead('2026-01-20', 25)], 20, steadyWith(20));
  assert.deepEqual([early.weight.ready, early.report.dateWait, early.report.left], [false, 'A date shows once there is enough data for a weekly change.', '5 points to go']);
  // A gain goal while the weight goes down: moving away.
  assert.equal(at('2026-02-10', [fatRead('2026-02-09', 25)], 30).report.projectionText, 'Your weight trend is moving away from this goal.');
  // Without a weight report: says so.
  assert.equal(N.fatGoalReport({ goal: N.makeFatGoal({ percent: 20, setOn: '2026-01-01', startPercent: 25 }), fat, unit: 'kg', today: '2026-02-10' }).dateWait, 'Log a weigh-in to see a date.');
});

test('D73: the body-fat goal in a backup: checked, taken only when this browser has none, and an older file or app is unchanged', () => {
  const goal = N.makeFatGoal({ percent: 15, setOn: '2026-12-05', startPercent: 20, method: 'scale' });
  assert.ok(N.backupSettings.includes('fatGoal'));
  const read = N.readNutrition({ settings: { fatGoal: goal } });
  assert.deepEqual([read.data.settings.fatGoal, read.skipped.settings], [goal, 0]);
  assert.deepEqual(N.readNutrition({ settings: { fatGoal: { cleared: true, setOn: '2026-12-05' } } }).data.settings.fatGoal, { cleared: true, setOn: '2026-12-05' });
  for (const bad of [{ percent: 2, setOn: '2026-12-05' }, { percent: 15 }, { ...goal, method: 'xray' }, { ...goal, extra: { nested: true } }]) {
    const r = N.readNutrition({ settings: { fatGoal: bad } });
    assert.deepEqual([r.data.settings.fatGoal, r.skipped.settings], [undefined, 1], JSON.stringify(bad));
  }
  // An older backup, with no body-fat goal: read exactly as before, nothing counted.
  const old = N.readNutrition({ settings: { goal: N.makeGoal({ weight: 78, unit: 'kg', setOn: '2026-12-02', startTrendKg: 82 }) } });
  assert.deepEqual([Object.keys(old.data.settings), old.skipped.settings, old.total], [['profile', 'goal'], 0, 0]);
  // Taken only when this browser has none (as every setting).
  const here = has => ({ foods: [], meals: [], entries: [], targets: [], measurements: [], deleted: [], settings: { fatGoal: has } });
  assert.deepEqual(N.mergePlan(here(false), read.data).settings, { fatGoal: goal });
  assert.deepEqual(N.mergePlan(here(true), read.data).settings, {}, 'a goal here (or a cleared marker) is kept');
  assert.equal(N.mergePlan(here(false), old.data).settings.fatGoal, undefined);
  // An older copy of the app reads only its own setting keys, so a newer file's body-fat goal is ignored, not counted.
  const oldKeys = ['profile', 'goal', 'waterGoal', 'stepGoal'];
  assert.deepEqual(oldKeys.filter(key => ({ fatGoal: goal })[key] !== undefined), [], 'nothing an older app would read or count');
});

// ---------- review of D73 (planning/NUTRITION_FAT_GOAL_REVIEW.md, 2026-12-05) ----------
test('D73 review M1: the weight trend already past the goal\'s weight is said so, with no date and never "moving away"', () => {
  // The review's case: daily weigh-ins down 0.5 kg a week, one reading of 20 % taken 25 days ago, goal 19 %.
  const list = steadyWith(60);   // Jan 1 to Mar 1
  const today = '2026-03-01';
  const at = (readDay, goalPercent, value = 20) => {
    const fat = N.bodyFatReport({ records: [fatRead(readDay, value)], weighIns: list, unit: 'kg', today });
    const weight = N.weightReport({ weighIns: list, today, unit: 'kg' });
    return { fat, weight, r: N.fatGoalReport({ goal: N.makeFatGoal({ percent: goalPercent, setOn: readDay, startPercent: value, method: 'scale' }), fat, weight, unit: 'kg', today }) };
  };
  const { fat, weight, r } = at(N.addDays(today, -25), 19);
  assert.ok(fat.weightDay < weight.latest.day, 'the reading is older than the latest weigh-in');
  assert.ok(weight.trendKg < r.goalKg - 0.5, 'today\'s trend is already under the goal\'s weight');
  assert.deepEqual([r.left, r.projection.kind, r.projectionText], ['1 point to go', 'passedWeight', 'Your weight is now under the weight for this goal. Log your body fat to see where you are.']);
  // A gain goal with the trend already over its weight: "over". Rising weigh-ins, a reading 25 days old.
  const rising = Array.from({ length: 60 }, (_, d) => wi(N.addDays('2026-01-01', d), 70 + 0.5 / 7 * d));
  const fatUp = N.bodyFatReport({ records: [fatRead('2026-02-04', 15)], weighIns: rising, unit: 'kg', today });
  const weightUp = N.weightReport({ weighIns: rising, today, unit: 'kg' });
  const up = N.fatGoalReport({ goal: N.makeFatGoal({ percent: 16, setOn: '2026-02-04', startPercent: 15 }), fat: fatUp, weight: weightUp, unit: 'kg', today });
  assert.deepEqual([up.projection.kind, up.projectionText], ['passedWeight', 'Your weight is now over the weight for this goal. Log your body fat to see where you are.']);
  // Within 0.5 kg of the goal's weight: projectGoal's own "near" words; further on the right side: a date.
  const near = at(N.addDays(today, -25), Math.round(fat.percent * 10) / 10 - 0.6);
  assert.ok(['date', 'atGoal', 'passedWeight'].includes(near.r.projection.kind));
  const far = at(today, 15);
  assert.equal(far.r.projection.kind, 'date', 'a fresh reading and a goal still ahead: a date');
  // The date is from today's weight trend, not the weight paired with the reading (S5 6): a reading 20 days old.
  const old = at(N.addDays(today, -20), 15);
  const days = Math.round((old.r.goalKg - old.weight.trendKg) / old.weight.weeklyKg * 7);
  assert.equal(old.r.projection.date, N.addDays(today, days));
  assert.notEqual(old.fat.leanKg + old.fat.fatKg, old.weight.trendKg, 'the two weights differ, so the test can tell them apart');
  // A trend that really moves the wrong way still says so.
  const away = N.fatGoalReport({ goal: N.makeFatGoal({ percent: 25, setOn: today, startPercent: 20 }), fat: N.bodyFatReport({ records: [fatRead(today, 20)], weighIns: list, unit: 'kg', today }), weight, unit: 'kg', today });
  assert.equal(away.projectionText, 'Your weight trend is moving away from this goal.');
});

test('D73 review S1 and S5: the 0.5-point edges, the direction of an equal goal, the guard with no body fat, the date words', () => {
  const r = (percent, now, goal = 'lose', extra = {}) => N.fatGoalReport({ goal: { setOn: '2026-12-01', percent, startPercent: now, method: 'scale', goal }, fat: { count: 1, percent: now, method: 'scale', latest: { day: '2026-12-01' } }, unit: 'kg', today: '2026-12-05', ...extra });
  // Every pair exactly 0.5 apart is at the goal (S1), whichever way round.
  for (const [a, b] of [[16.1, 15.6], [15.6, 16.1], [4.4, 3.9], [8.3, 7.8], [32.2, 31.7]]) {
    assert.equal(r(a, b, a > b ? 'lose' : 'gain').left, 'You\'re at your goal.', `${a} against ${b}, past side`);
    assert.equal(r(a, b, a > b ? 'gain' : 'lose').left, 'You\'re at your goal.', `${a} against ${b}, to-go side`);
  }
  // 0.6 away: to go one side, past the other.
  assert.deepEqual([r(19.4, 20).left, r(20.6, 20).left], ['0.6 points to go', 'You\'re 0.6 points past your goal.']);
  assert.deepEqual([r(20.6, 20, 'gain').left, r(19.4, 20, 'gain').left], ['0.6 points to go', 'You\'re 0.6 points past your goal.']);
  // A goal equal to your body fat now is a Lose goal.
  assert.equal(N.makeFatGoal({ percent: 20, setOn: '2026-12-05', startPercent: 20 }).goal, 'lose');
  // The guard with no body fat now refuses under the line, and lets the line itself through.
  assert.deepEqual([N.fatGoalGuard({ percent: 7.9, sex: 'male' }).ok, N.fatGoalGuard({ percent: 8, sex: 'male' }).ok], [false, true]);
  // The date words for each kind.
  const list = steadyWith(40);
  const flatList = Array.from({ length: 40 }, (_, d) => wi(N.addDays('2026-01-01', d), 80));
  const words = (weighIns, goal) => {
    const fat = N.bodyFatReport({ records: [fatRead('2026-02-09', 25)], weighIns, unit: 'kg', today: '2026-02-10' });
    const weight = N.weightReport({ weighIns, today: '2026-02-10', unit: 'kg' });
    return N.fatGoalReport({ goal: N.makeFatGoal({ percent: goal, setOn: '2026-02-09', startPercent: 25 }), fat, weight, unit: 'kg', today: '2026-02-10' });
  };
  assert.deepEqual([words(flatList, 20).projection.kind, words(flatList, 20).projectionText], ['flat', 'Your weight is holding steady.']);
  const slow = Array.from({ length: 40 }, (_, d) => wi(N.addDays('2026-01-01', d), 88 - 0.08 / 7 * d));   // under 0.1 kg a week
  assert.deepEqual([words(slow, 15).projection.kind, words(slow, 15).projectionText], ['far', 'More than two years at this pace.']);
  assert.equal(words(list, 15).projection.kind, 'date');
  // Near the goal's weight while the points say otherwise (a paired weight away from today's trend).
  const fat = { count: 1, percent: 25, method: 'scale', latest: { day: '2026-02-09' }, leanKg: 60, fatKg: 20 };
  const nearGoal = N.fatGoalReport({ goal: N.makeFatGoal({ percent: 24, setOn: '2026-02-09', startPercent: 25 }), fat, weight: { count: 40, stale: false, trendKg: 79.2, weeklyKg: -0.5 }, unit: 'kg', today: '2026-02-10' });
  assert.deepEqual([nearGoal.projection.kind, nearGoal.projectionText], ['atGoal', 'Your weight is near the weight for this goal. Log your body fat to see where you are.']);
});

test('D73 review S2: a goal under the line is never counted down, however it got there', () => {
  const fat = (percent, method = 'scale') => N.bodyFatReport({ records: [fatRead('2026-12-01', percent, method)], weighIns: [wi('2026-12-01', 80)], unit: 'kg', today: '2026-12-05' });
  const r = (goal, f, sex) => N.fatGoalReport({ goal: { setOn: '2026-12-01', method: 'scale', goal: 'lose', ...goal }, fat: f, unit: 'kg', today: '2026-12-05', sex });
  // Set at 7 % when you were at 7 % (allowed), then a reading of 9 %.
  const later = r({ percent: 7, startPercent: 7 }, fat(9), 'male');
  assert.deepEqual([later.left, later.underLine, later.weightLine, later.projection, later.dateWait],
    ['2 points to go', 'This goal is under 8 %, lower than the app sets targets for. Change it to see a weight and a date.', undefined, undefined, undefined]);
  // From a file: 3 %, no sex saved (12 %).
  assert.equal(r({ percent: 3 }, fat(20)).underLine, 'This goal is under 12 %, lower than the app sets targets for. Change it to see a weight and a date.');
  // On the line, or above your body fat now: counted down as usual.
  assert.equal(r({ percent: 8 }, fat(20), 'male').underLine, undefined);
  assert.equal(typeof r({ percent: 16 }, fat(20), 'female').weightLine, 'string');
});

test('D73 review S3, S4 and S6: the mass charts\' shared span, the pairing either side, "about the same"', () => {
  // S3: both axes the same span, at least 2 kg (4.4 lb), each around its own values, covering every dot and the line.
  const mass = [{ leanKg: 66.6, leanTrendKg: 66.6, fatKg: 22.2, fatTrendKg: 22.2 }, { leanKg: 66.6, leanTrendKg: 66.3, fatKg: 21.5, fatTrendKg: 21.8 }];
  for (const unit of ['kg', 'lb']) {
    const a = N.massAxes(mass, unit);
    const toUnit = kg => N.weightIn(kg, unit);
    closeTo(a.lean.max - a.lean.min, a.span, `${unit} lean span`, 1e-6);
    closeTo(a.fat.max - a.fat.min, a.span, `${unit} fat span`, 1e-6);
    assert.ok(a.span >= toUnit(2) - 1e-9, `${unit}: at least 2 kg`);
    assert.ok(a.lean.min <= toUnit(66.3) && a.lean.max >= toUnit(66.6) && a.fat.min <= toUnit(21.5) && a.fat.max >= toUnit(22.2), `${unit}: every value inside`);
  }
  assert.deepEqual(N.massAxes(mass, 'kg'), { lean: { min: 65, max: 67 }, fat: { min: 20.5, max: 22.5 }, span: 2 }, 'on the chart\'s own tick steps');
  // A wide change sets the span for both.
  const wide = N.massAxes([{ leanKg: 60, leanTrendKg: 60, fatKg: 20, fatTrendKg: 20 }, { leanKg: 61, leanTrendKg: 61, fatKg: 15, fatTrendKg: 15 }], 'kg');
  assert.ok(wide.span >= 5 && wide.lean.max - wide.lean.min === wide.span && wide.fat.min <= 15 && wide.fat.max >= 20);
  // S5 7: a reading paired with the nearest weigh-in before or after it.
  const weighIns = [wi('2026-11-03', 80), wi('2026-11-06', 79), wi('2026-11-20', 78)];
  const r = N.bodyFatReport({ records: [fatRead('2026-11-01', 20), fatRead('2026-11-08', 20), fatRead('2026-11-15', 20)], weighIns, unit: 'kg', today: '2026-11-25' });
  assert.deepEqual(r.mass.map(p => p.weightDay), ['2026-11-03', '2026-11-06', '2026-11-20'], 'after, before, after');
  // Optional 4: a weigh-in dated after today is not paired.
  const future = N.bodyFatReport({ records: [fatRead('2026-11-15', 20)], weighIns: [wi('2026-11-01', 80), wi('2026-11-16', 70)], unit: 'kg', today: '2026-11-15' });
  assert.equal(future.weightDay, '2026-11-01');
  // S4: the mass line ends before the latest reading when that one has no weigh-in near it (the page dates the label).
  const late = N.bodyFatReport({ records: [fatRead('2026-08-01', 20), fatRead('2026-08-08', 20), fatRead('2026-08-15', 20), fatRead('2026-12-01', 19)], weighIns: [wi('2026-08-01', 80), wi('2026-08-15', 80)], unit: 'kg', today: '2026-12-05' });
  assert.deepEqual([late.showMass, late.mass.at(-1).day, late.latest.day, late.lean], [true, '2026-08-15', '2026-12-01', undefined]);
  // S6: under 0.5 kg it is "about the same"; 0.5 kg or more is up or down, in every unit.
  const since = (leanThen, weightNow, unit = 'kg') => {
    // Three readings of 20 %, the weight trend from weightThen to weightNow: lean moves 0.8 x the change.
    const list = [wi('2026-11-01', leanThen / 0.8), wi('2026-11-15', weightNow), wi('2026-12-01', weightNow)];
    return N.bodyFatReport({ records: [fatRead('2026-11-01', 20), fatRead('2026-11-15', 20), fatRead('2026-12-01', 20)], weighIns: list, unit, today: '2026-12-05' }).leanSince;
  };
  const leanAt = w => N.weightTrend([wi('2026-11-01', 80), wi('2026-11-15', w), wi('2026-12-01', w)]).at(-1).trend * 0.8 - 64;
  assert.equal(since(64, 80.5), 'Lean mass about the same since Nov 1', `${leanAt(80.5)} kg`);
  assert.ok(Math.abs(leanAt(80.5)) < 0.5 && leanAt(80.5) > 0.3);
  assert.equal(since(64, 81), `Lean mass up ${Math.round(leanAt(81) * 10) / 10} kg since Nov 1`, `${leanAt(81)} kg`);
  assert.ok(leanAt(81) >= 0.5);
  assert.equal(since(64, 80.5, 'lb'), 'Lean mass about the same since Nov 1', 'the kg rule in lb too');
});

test('D73 review S5: main\'s settings loop (frozen) reading a file with a body-fat goal keeps the rest and counts nothing', () => {
  // nutrition-data.js at 2dcf8ed (the code a phone may still run), its settings loop, frozen here.
  const plainValues = value => value && typeof value === 'object' && !Array.isArray(value) &&
    Object.values(value).every(item => item === null || ['string', 'number', 'boolean'].includes(typeof item)) &&
    Object.values(value).every(item => typeof item !== 'string' || item.length <= 200) &&
    Object.values(value).every(item => typeof item !== 'number' || Number.isFinite(item));
  const mainSettings = settingsPart => {
    const data = { settings: { profile: null, goal: null } };
    const skipped = { settings: 0 };
    for (const key of ['profile', 'goal', 'waterGoal', 'stepGoal']) {
      const value = settingsPart[key];
      if (value === undefined || value === null) continue;
      if (key === 'waterGoal' || key === 'stepGoal') {
        if ((key === 'waterGoal' ? N.checkWaterGoal : N.checkStepGoal)(value) && plainValues(value)) data.settings[key] = { ...value };
        else skipped.settings++;
        continue;
      }
      const fatOk = key !== 'profile' || value.bodyFat === undefined || value.bodyFat === null ||
        (typeof value.bodyFat === 'number' && value.bodyFat >= N.targetSettings.bodyFat[0] && value.bodyFat <= N.targetSettings.bodyFat[1]);
      const goalOk = key !== 'goal' || N.checkGoal(value);
      if (plainValues(value) && fatOk && goalOk) data.settings[key] = { ...value };
      else skipped.settings++;
    }
    return { data, skipped };
  };
  const file = { profile: { sex: 'male', bodyFat: 20 }, goal: N.makeGoal({ weight: 78, unit: 'kg', setOn: '2026-12-02', startTrendKg: 82 }), waterGoal: { ml: 2500 }, stepGoal: { steps: 9000 },
    fatGoal: N.makeFatGoal({ percent: 15, setOn: '2026-12-05', startPercent: 20, method: 'scale' }) };
  const old = mainSettings(file);
  assert.deepEqual([Object.keys(old.data.settings), old.skipped.settings], [['profile', 'goal', 'waterGoal', 'stepGoal'], 0], 'the body-fat goal is ignored, not counted');
  // The new code reads the same file the same, plus the goal; and an old file (no fatGoal) the same as main.
  const now = N.readNutrition({ settings: file });
  assert.deepEqual([now.data.settings.fatGoal, now.skipped.settings], [file.fatGoal, 0]);
  const { fatGoal, ...older } = file;
  assert.deepEqual(N.readNutrition({ settings: older }).data.settings, mainSettings(older).data.settings);
});

test('2d: chart ranges', () => {
  assert.equal(N.rangeStart('month', '2026-12-03'), '2026-11-03');
  assert.equal(N.rangeStart('quarter', '2026-12-03'), '2026-09-03');
  assert.equal(N.rangeStart('year', '2026-12-03'), '2025-12-03');
  assert.equal(N.rangeStart('all', '2026-12-03'), null);
});

console.log(`PASS: nutrition, ${passed.length} tests.`);
