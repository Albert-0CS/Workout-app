// Tests for units and the local food database (D175 to D186): the conversions and the units a food offers
// (nutrition-data.js), the display note through entries, meals, Copy yesterday, edit and the backup, the older app meeting
// the new records (main's nutrition-data.js at b616afe and 2dcf8ed, frozen in tools/fixtures/old-app), the label's
// serving as the default, the local search and its ranking (nutrition-local.js, on the real USDA file), brand results as
// you type (nutrition-online.js's makeTyping and the client's cancel), and the USDA build script on a small fixture.
// Run: node tools/test-food-units.cjs. No test reaches a network.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const N = require(path.join(root, 'nutrition-data.js'));
const O = require(path.join(root, 'nutrition-online.js'));
const L = require(path.join(root, 'nutrition-local.js'));
const build = require(path.join(__dirname, 'build-usda-foods.cjs'));
const oldMain = require(path.join(__dirname, 'fixtures', 'old-app', 'nutrition-data-b616afe.js'));
const oldPhone = require(path.join(__dirname, 'fixtures', 'old-app', 'nutrition-data-c262570.js'));
const oldEarlier = require(path.join(__dirname, 'fixtures', 'old-app', 'nutrition-data-2dcf8ed.js'));

const passed = [];
const queue = [];
const test = (name, run) => queue.push([name, run]);
const NOW = '2026-12-08T08:00:00.000Z';
const DAY = '2026-12-08';

// ---------- foods used below ----------
const record = (food, extra = {}) => ({ v: 1, brand: null, lastAmount: null, barcode: null, source: 'own', createdAt: NOW, updatedAt: NOW, lastUsedAt: null, useCount: 0, ...food, ...extra });
// A gram food with a cup serving (so cups and spoons work), like cooked rice. Its cup has words after it, so the bare unit
// "cups" is offered beside it (a plain "1 cup" would be the food's own cup, and the bare unit left out: D188).
const rice = record({ id: 'rice', name: 'Rice, white, cooked', base: 'g', nutrients: { kcal: 130, protein: 2.7, carbs: 28.2, fat: 0.3 }, servings: [{ label: '1 cup, cooked', size: 158 }] });
// A gram food with only a piece: no cups.
const egg = record({ id: 'egg', name: 'Egg', base: 'g', nutrients: { kcal: 143, protein: 12.6, carbs: 0.7, fat: 9.5 }, servings: [{ label: '1 large', size: 50 }] });
const milk = record({ id: 'milk', name: 'Milk', base: 'ml', nutrients: { kcal: 61, protein: 3.2, carbs: 4.8, fat: 3.3 }, servings: [{ label: '1 glass', size: 250 }] });
const pizza = record({ id: 'pizza', name: 'Pizza slice', base: 'serving', nutrients: { kcal: 285, protein: 12, carbs: 36, fat: 10 }, servings: [{ label: '1 slice', size: null }] });
const entryOf = (food, stored, id = `${food.id}-1`) => N.makeEntry({ food, ...stored, day: DAY, slot: 'lunch', id, now: NOW });
const choice = (food, key) => N.foodUnits(food).find(item => item.key === key);
const near = (a, b, within = 1e-9) => assert.ok(Math.abs(a - b) <= within, `${a} is not ${b}`);

// ---------- conversions (D175) ----------
test('each conversion: oz, lb to g; fl oz, tsp, tbsp, cup to ml, exact US customary', () => {
  near(N.measures.oz.size, 28.349523125);
  near(N.measures.lb.size, 453.59237);
  near(N.measures['fl-oz'].size, 29.5735295625);
  near(N.measures.tsp.size * 6, N.measures['fl-oz'].size);
  near(N.measures.tbsp.size * 2, N.measures['fl-oz'].size);
  near(N.measures.cup.size, 8 * N.measures['fl-oz'].size);
  const stored = (food, key, value) => N.storedAmount(choice(food, key), value, food.base);
  assert.deepEqual(stored(egg, 'oz', 3), { amount: 85, unit: 'g', servingIndex: 0, shown: { amount: 3, unit: 'oz' } }, '3 oz is 85.05 g, stored to 0.1');
  assert.deepEqual(stored(egg, 'lb', 0.5), { amount: 226.8, unit: 'g', servingIndex: 0, shown: { amount: 0.5, unit: 'lb' } });
  assert.deepEqual(stored(egg, 'g', 120), { amount: 120, unit: 'g', servingIndex: 0, shown: null }, 'the food\'s own unit has no note');
  assert.deepEqual(stored(milk, 'fl-oz', 8), { amount: 236.6, unit: 'ml', servingIndex: 0, shown: { amount: 8, unit: 'fl-oz' } });
  assert.deepEqual(stored(milk, 'tsp', 1), { amount: 4.9, unit: 'ml', servingIndex: 0, shown: { amount: 1, unit: 'tsp' } });
  assert.deepEqual(stored(milk, 'tbsp', 2), { amount: 29.6, unit: 'ml', servingIndex: 0, shown: { amount: 2, unit: 'tbsp' } });
  assert.deepEqual(stored(milk, 'cup', 1), { amount: 236.6, unit: 'ml', servingIndex: 0, shown: { amount: 1, unit: 'cup' } });
  // Volume on a gram food goes through its weight per ml: 1 cup = 158 g, so 1.5 cups = 237 g and 1 tbsp = 9.9 g.
  assert.equal(N.densityOf(rice), 0.6678);
  assert.deepEqual(stored(rice, 'cup', 1.5), { amount: 237, unit: 'g', servingIndex: 0, shown: { amount: 1.5, unit: 'cup' } });
  assert.deepEqual(stored(rice, 'tbsp', 1), { amount: 9.9, unit: 'g', servingIndex: 0, shown: { amount: 1, unit: 'tbsp' } });
  assert.deepEqual(stored(rice, 'serving-0', 2), { amount: 2, unit: 'serving', servingIndex: 0, shown: null }, 'a serving stays a serving');
  // The totals are always totalsFor on the stored g or ml: one maths path.
  const s = stored(rice, 'cup', 1.5);
  assert.deepEqual(N.makeEntry({ food: rice, ...s, day: DAY, slot: 'lunch', id: 'r', now: NOW }).kcal, N.totalsFor(N.perOf(rice), 237, 'g').kcal);
});

test('volume names read as measures: cups, spoons, fractions, fl oz and ml; anything else is a piece', () => {
  const cases = { '1 cup': { count: 1, unit: 'cup', plain: true }, '0.5 cup, chopped': { count: 0.5, unit: 'cup', plain: false }, '2 tbsp': { count: 2, unit: 'tbsp', plain: true },
    '1 1/2 tsp': { count: 1.5, unit: 'tsp', plain: true }, '1/4 cup': { count: 0.25, unit: 'cup', plain: true }, '100 ml': { count: 100, unit: 'ml', plain: true }, '8 fl oz': { count: 8, unit: 'fl-oz', plain: true },
    '1 tablespoon': { count: 1, unit: 'tbsp', plain: true }, '1 cup (4.86 large eggs)': { count: 1, unit: 'cup', plain: false }, '1,5 cups': { count: 1.5, unit: 'cup', plain: true },
    '1 cup (8 fl oz)': { count: 1, unit: 'cup', plain: true }, '1 cup, whipped': { count: 1, unit: 'cup', plain: false } };
  for (const [label, want] of Object.entries(cases)) assert.deepEqual(N.volumeOf(label), want, label);
  for (const label of ['1 large', '1 cupcake', '1 bar (45 g)', 'cup', '0 cup', '1 slice', '1 oz', '']) assert.equal(N.volumeOf(label), null, label);
});

test('which units a food offers (D176): weights always on a gram food, cups and spoons only with a weight per ml; drinks in volumes; per-serving foods their servings', () => {
  const keys = food => N.foodUnits(food).map(item => item.key);
  assert.deepEqual(keys(egg), ['serving-0', 'g', 'oz', 'lb'], 'no cups without a cup or spoon weight');
  assert.deepEqual(keys(rice), ['serving-0', 'g', 'oz', 'lb', 'ml', 'fl-oz', 'tsp', 'tbsp', 'cup'], 'a cup serving gives every volume');
  assert.deepEqual(keys(milk), ['serving-0', 'ml', 'fl-oz', 'tsp', 'tbsp', 'cup']);
  assert.deepEqual(keys(pizza), ['serving-0']);
  assert.deepEqual(keys({ ...egg, servings: [] }), ['g', 'oz', 'lb']);
  assert.deepEqual(keys({ ...egg, servings: [{ label: 'Bad', size: null }, { label: '1 large', size: 50 }] }), ['serving-1', 'g', 'oz', 'lb'], 'a serving without a weight on a gram food is not offered');
  // A custom amount "1 cup = 243 g" on the egg (D185) turns spoons on; the bare "cups" is left out, since the food's
  // own cup is in the list (D188).
  const custom = { ...egg, servings: [...egg.servings, { label: '1 cup', size: 243 }] };
  assert.deepEqual(keys(custom), ['serving-0', 'serving-1', 'g', 'oz', 'lb', 'ml', 'fl-oz', 'tsp', 'tbsp']);
  assert.equal(N.densityOf(custom), 1.0271);
  // Cups win over spoons for the weight per ml when they agree; when the plain ones disagree by more than 15 %, none.
  assert.equal(N.densityOf({ ...egg, servings: [{ label: '1 tbsp', size: 15 }, { label: '1 cup', size: 240 }] }), 1.0144);
  assert.equal(N.densityOf({ ...egg, servings: [{ label: '1 tbsp', size: 20 }, { label: '1 cup', size: 240 }] }), null);
  // A per-serving food with no serving at all (a restored record the checks accept) still logs one serving (review 2, S3).
  assert.deepEqual(N.foodUnits({ ...pizza, servings: [] }).map(item => [item.key, item.label]), [['serving-0', '1 serving']]);
  const bare = N.makeEntry({ food: { ...pizza, servings: [] }, amount: 1, unit: 'serving', day: DAY, slot: 'lunch', id: 'p', now: NOW });
  assert.deepEqual([bare.kcal, N.checkEntry(bare), N.amountText(bare)], [285, true, '1 × 1 serving']);
  assert.equal(N.densityOf({ ...egg, servings: [{ label: '1 cup', size: 2000 }] }), null);
  assert.equal(N.densityOf(milk), null, 'an ml food needs no weight per ml');
});

test('the label\'s serving is the default (D179): Oikos 150 g, one large egg 50 g; else 100 g; the last unit used next time', () => {
  // Open Food Facts: a 150 g pot with its serving on the label.
  const oikos = O.mapProduct({ code: '0036632036591', product_name: 'Oikos Triple Zero', brands: 'Danone', serving_quantity: 150, serving_size: '1 container (150 g)', product_quantity: 150, product_quantity_unit: 'g',
    nutriments: { 'energy-kcal_100g': 60, proteins_100g: 10, carbohydrates_100g: 4.7, fat_100g: 0 } });
  assert.deepEqual(oikos.servings, [{ label: '1 container', size: 150 }], 'one serving: the pack is the serving');
  const saved = O.savedFood(N.readFood({ ...O.draftOf(oikos), needMacros: true }).food, oikos, { id: 'oikos', now: NOW });
  const start = N.startUnit(saved);
  assert.deepEqual([start.choice.key, start.value, start.choice.size], ['serving-0', 1, 150]);
  assert.deepEqual(L.rowNumbers(saved).amount, '1 container (150 g)');
  // USDA: the large egg.
  const usdaEgg = L.readRecord([171287, 'Egg, whole, raw, fresh', 143, 12.6, 0.7, 9.5, 0, 3, [['1 large', 50], ['1 cup (4.86 large eggs)', 243], ['1 medium', 44]]]);
  const food = L.savedFood(usdaEgg, { id: 'u1', now: NOW });
  assert.deepEqual([N.startUnit(food).choice.label, N.startUnit(food).choice.size], ['1 large', 50]);
  assert.equal(L.rowNumbers(food).text, '72 kcal · P 6.3 g · C 0.4 g · F 4.8 g');
  // No serving: 100 g.
  assert.deepEqual([N.startUnit({ ...egg, servings: [] }).choice.key, N.startUnit({ ...egg, servings: [] }).value], ['g', 100]);
  // Last time 1.5 cups: next time 1.5 cups. A last amount whose note no longer fits falls back to the stored amount.
  const used = N.usedFood(rice, N.storedAmount(choice(rice, 'cup'), 1.5, 'g'), NOW);
  assert.deepEqual(used.lastAmount, { amount: 237, unit: 'g', servingIndex: 0, shown: { amount: 1.5, unit: 'cup' } });
  assert.deepEqual([N.startUnit(used).choice.key, N.startUnit(used).value], ['cup', 1.5]);
  const stale = { ...used, lastAmount: { ...used.lastAmount, amount: 100 } };
  assert.deepEqual([N.startUnit(stale).choice.key, N.startUnit(stale).value], ['g', 100]);
  const lost = { ...used, servings: [] };
  assert.deepEqual([N.startUnit(lost).choice.key, N.startUnit(lost).value], ['g', 237], 'the cup serving was removed: grams');
  // The older app's own last amount (no note) still opens as before.
  assert.deepEqual(N.startAmount(used), { amount: 237, unit: 'g', servingIndex: 0 });
});

test('typing an amount in a unit: fractions, a decimal comma, 0.01 for other units, limits', () => {
  const cup = choice(rice, 'cup');
  const g = choice(rice, 'g');
  const serving = choice(rice, 'serving-0');
  assert.deepEqual(N.readUnitAmount('1/2', cup), { value: 0.5 });
  assert.deepEqual(N.readUnitAmount('1 1/2', cup), { value: 1.5 });
  assert.deepEqual(N.readUnitAmount('0.25', cup), { value: 0.25 }, 'a quarter cup stays a quarter cup');
  assert.deepEqual([N.readUnitAmount('1/3', cup), N.readUnitAmount('1/8', cup)], [{ value: 0.333 }, { value: 0.125 }], 'three decimals (review 2, O6)');
  assert.equal(N.readUnitAmount('abc', cup).error, 'Use a number, like 1.5 or 0.25.', 'a hint the iPhone keypad can type (review 1, S2)');
  assert.deepEqual(N.readUnitAmount('1,5', cup), { value: 1.5 });
  assert.deepEqual(N.readUnitAmount('120.55', g), { value: 120.6 }, 'the food\'s own unit to 0.1, as before');
  assert.deepEqual(N.readUnitAmount('2', serving), { value: 2 });
  for (const bad of ['', 'abc', '1/0', '-1', '0', '1 / 2 / 3']) assert.ok(N.readUnitAmount(bad, cup).error, bad);
  assert.ok(N.readUnitAmount('100', choice(egg, 'lb')).error, '100 lb is more than 10,000 g');
  assert.ok(N.readUnitAmount('101', serving).error, 'more than 100 servings');
  assert.ok(N.readUnitAmount('0.001', choice(rice, 'tsp')).error, 'too small to log');
});

// ---------- the display note (D175, D177, D178) ----------
test('an entry keeps the unit you typed as a note; it shows "1.5 cups (237 g)"; the stored amount and totals are grams', () => {
  const e = entryOf(rice, N.storedAmount(choice(rice, 'cup'), 1.5, 'g'));
  assert.deepEqual([e.amount, e.unit, e.shown, e.per.gPerMl], [237, 'g', { amount: 1.5, unit: 'cup' }, 0.6678]);
  assert.equal(N.amountText(e), '1.5 cups (237 g)');
  assert.equal(N.amountText(entryOf(egg, N.storedAmount(choice(egg, 'oz'), 3, 'g'))), '3 oz (85 g)');
  assert.equal(N.amountText(entryOf(milk, N.storedAmount(choice(milk, 'cup'), 1, 'ml'))), '1 cup (236.6 ml)');
  assert.equal(N.amountText(entryOf(rice, N.storedAmount(choice(rice, 'cup'), 0.25, 'g'))), '0.25 cup (39.5 g)');
  assert.equal(N.checkEntry(e), true);
  assert.equal(N.readNutrition({ entries: [e] }).total, 0);
  // A note that no longer fits is never shown: changed amount, unknown unit, a serving entry, cups without gPerMl.
  assert.equal(N.shownOf({ ...e, amount: 200 }), null);
  assert.equal(N.amountText({ ...e, amount: 200 }), '200 g');
  assert.equal(N.shownOf({ ...e, shown: { amount: 1.5, unit: 'bowl' } }), null);
  assert.equal(N.shownOf({ ...e, unit: 'serving' }), null);
  assert.equal(N.shownOf({ ...e, per: { ...e.per, gPerMl: undefined } }), null);
  assert.equal(N.shownOf({ ...e, shown: { amount: -1, unit: 'cup' } }), null);
  assert.equal(N.shownOf({ ...e, shown: 'cup' }), null);
  // A note given that does not convert to the amount is not kept at all.
  assert.equal(N.makeEntry({ food: rice, amount: 100, unit: 'g', day: DAY, slot: 'lunch', id: 'x', now: NOW, shown: { amount: 1.5, unit: 'cup' } }).shown, undefined);
  // An entry without a note is exactly as before (no shown field; perOf has gPerMl only when known).
  const plain = entryOf(egg, { amount: 120, unit: 'g' });
  assert.equal('shown' in plain, false);
  assert.equal('gPerMl' in plain.per, false);
});

test('switching the unit without typing keeps the unit chosen and the exact amount; the phone\'s older copy still reads it', () => {
  // 100 g, switched to lb: the field shows 0.22, which alone is 99.8 g, so the note was dropped (review of 2026-12-17).
  const lb = choice(rice, 'lb');
  const kept = N.keptAmount(lb, 0.22, 100, 'g');
  assert.deepEqual(kept, { amount: 100, unit: 'g', servingIndex: 0, shown: { amount: 0.22, unit: 'lb', of: 100 } });
  const e = entryOf(rice, kept);
  assert.deepEqual([e.amount, e.unit, e.kcal, e.shown], [100, 'g', 130, { amount: 0.22, unit: 'lb', of: 100 }]);
  assert.equal(N.amountText(e), '0.22 lb (100 g)');
  assert.deepEqual(N.entryStart(e, N.entryUnits(e, rice)), { choice: N.entryUnits(e, rice).find(c => c.key === 'lb'), value: 0.22, exact: 100 });
  // Every unit, from every whole gram: the unit always stays, and so does the amount.
  for (const food of [rice, egg, milk]) for (const unit of N.foodUnits(food).filter(c => c.kind === 'measure' && c.unit !== food.base)) for (let g = 25; g <= 600; g += 1.7) {
    const exact = N.round1(g);
    const field = unit.toBase === 1 || unit.unit === 'ml' || unit.unit === 'g' ? N.round1(exact / unit.toBase) : Math.round(exact / unit.toBase * 100) / 100;
    const made = entryOf(food, N.keptAmount(unit, field, exact, food.base));
    assert.deepEqual([made.amount, made.shown?.unit, made.shown?.amount], [exact, unit.unit, field], `${exact} ${food.base} in ${unit.unit}`);
  }
  // It goes where the note goes: the food's last amount, meals, Copy yesterday, an edit.
  const used = N.usedFood(rice, kept, NOW);
  assert.deepEqual(used.lastAmount.shown, kept.shown);
  assert.deepEqual(N.startUnit(used, N.foodUnits(used)), { choice: choice(rice, 'lb'), value: 0.22, exact: 100 });
  assert.deepEqual(N.mealItemFromEntry(e).shown, kept.shown);
  assert.deepEqual(N.copyEntries([e], { day: '2026-12-09', now: NOW, makeId: () => 'c' })[0].shown, kept.shown);
  assert.deepEqual(N.reamount(e, 100, 'g', NOW, { shown: kept.shown }).shown, kept.shown);
  // Not once the amount is another, and not a note that says something else.
  assert.equal(N.shownOf({ ...e, amount: 120 }), null);
  assert.equal(N.shownOf({ ...e, shown: { amount: 0.5, unit: 'lb', of: 100 } }), null);
  assert.equal(N.shownOf({ ...e, shown: { amount: 0.22, unit: 'lb' } }), null, 'a note saved before is judged as before');
  // A switch that converts exactly has the plain note, as typed ones have.
  assert.deepEqual(N.keptAmount(choice(rice, 'oz'), 3.53, 100, 'g').shown, N.shownOf({ ...e, shown: { amount: 3.53, unit: 'oz' } }) ? { amount: 3.53, unit: 'oz' } : { amount: 3.53, unit: 'oz', of: 100 });
  // The older copies read the entry, its food and its meal, and show grams.
  const meal = N.makeMeal({ id: 'm', name: 'Bowl', items: [N.mealItemFromEntry(e)], now: NOW });
  for (const old of [oldPhone, oldMain]) {
    assert.equal(old.checkEntry(e), true);
    assert.equal(old.checkMeal(meal), true);
    assert.equal(old.readNutrition({ entries: [e], foods: [used], meals: [meal] }).total, 0);
    assert.equal(old.amountText(e), '100 g');
  }
  assert.equal(oldPhone.reamount(e, 150, 'g', NOW).kcal, 195);
});

test('the note goes through copyPer, saved meals, logging a meal and Copy yesterday; a stale one is dropped', () => {
  const e = entryOf(rice, N.storedAmount(choice(rice, 'cup'), 1.5, 'g'));
  assert.deepEqual(N.copyPer(e.per), e.per, 'copyPer keeps gPerMl');
  assert.equal(N.copyPer({ ...e.per, gPerMl: 99 }).gPerMl, undefined, 'never an impossible one');
  const item = N.mealItemFromEntry(e);
  assert.deepEqual([item.shown, item.per.gPerMl], [{ amount: 1.5, unit: 'cup' }, 0.6678]);
  const fromFood = N.mealItemFromFood(rice, 237, 'g', 0, { amount: 1.5, unit: 'cup' });
  assert.deepEqual(fromFood.shown, { amount: 1.5, unit: 'cup' });
  const meal = N.makeMeal({ id: 'm1', name: 'Lunch bowl', items: [item, N.mealItemFromEntry(entryOf(egg, { amount: 50, unit: 'serving' }))], now: NOW });
  assert.deepEqual(meal.items[0].shown, { amount: 1.5, unit: 'cup' });
  assert.equal(N.checkMeal(meal), true);
  assert.equal(N.readNutrition({ meals: [meal] }).total, 0);
  let n = 0;
  const logged = N.mealEntries(meal, { day: DAY, slot: 'dinner', now: NOW, makeId: () => `id${n++}` });
  assert.equal(N.amountText(logged[0]), '1.5 cups (237 g)');
  assert.ok(logged.every(N.checkEntry));
  const copied = N.copyEntries([e, { ...e, id: 'stale', amount: 200, kcal: 260 }], { day: '2026-12-09', now: NOW, makeId: () => `c${n++}` });
  assert.deepEqual(copied.map(c => c.shown ?? null), [{ amount: 1.5, unit: 'cup' }, null], 'Copy yesterday keeps a note that fits and drops a stale one');
  assert.equal(N.amountText(copied[0]), '1.5 cups (237 g)');
});

test('editing an entry offers the same units (D178): it opens on 1.5 cups; a new amount drops the old note; another serving of the food', () => {
  const e = entryOf(rice, N.storedAmount(choice(rice, 'cup'), 1.5, 'g'));
  const choices = N.entryUnits(e, rice);
  assert.deepEqual(choices.map(item => item.key), ['serving-0', 'g', 'oz', 'lb', 'ml', 'fl-oz', 'tsp', 'tbsp', 'cup']);
  const start = N.entryStart(e, choices);
  assert.deepEqual([start.choice.key, start.value], ['cup', 1.5]);
  // 2 cups.
  const two = N.reamount(e, 316, 'g', NOW, { shown: { amount: 2, unit: 'cup' } });
  assert.deepEqual([two.amount, two.shown, two.kcal], [316, { amount: 2, unit: 'cup' }, 411]);
  // Typed in grams: no note.
  const grams = N.reamount(e, 200, 'g', NOW);
  assert.equal('shown' in grams, false);
  assert.equal(N.amountText(grams), '200 g');
  // Without the food (deleted from My foods), the entry's own copy still gives cups.
  assert.deepEqual(N.entryUnits(e, null).map(item => item.key), choices.map(item => item.key));
  // An egg logged in grams can be changed to its other serving, kept in its own copy.
  const eggs = { ...egg, servings: [{ label: '1 large', size: 50 }, { label: '1 jumbo', size: 63 }] };
  const logged = entryOf(eggs, { amount: 100, unit: 'g' });
  const eggChoices = N.entryUnits(logged, eggs);
  assert.deepEqual(eggChoices.map(item => item.label), ['1 large', '1 jumbo', 'g', 'oz', 'lb']);
  const jumbo = N.reamount(logged, 2, 'serving', NOW, { serving: { label: '1 jumbo', size: 63 } });
  assert.deepEqual([jumbo.servingLabel, jumbo.per.servingSize, jumbo.kcal, N.amountText(jumbo)], ['1 jumbo', 63, 180, '2 × 1 jumbo (126 g)']);
  assert.equal(logged.per.servingSize, 50, 'the entry it came from is not changed');
  assert.deepEqual(N.entryStart(jumbo, N.entryUnits(jumbo, eggs)).choice.label, '1 jumbo');
  // A per-serving entry: its one serving.
  const slice = entryOf(pizza, { amount: 2, unit: 'serving' });
  assert.deepEqual(N.entryUnits(slice, pizza).map(item => item.label), ['1 slice']);
  assert.deepEqual(N.entryStart(slice, N.entryUnits(slice, pizza)).value, 2);
});

test('backup round trip: foods from USDA, entries and meals with notes restore unchanged, and old backups as before', () => {
  const usdaFood = L.savedFood(L.readRecord([171287, 'Egg, whole, raw, fresh', 143, 12.6, 0.7, 9.5, 0, 3, [['1 large', 50], ['1 cup (4.86 large eggs)', 243]]]), { id: 'u1', now: NOW });
  assert.equal(N.checkFoodRecord(usdaFood), true);
  const e = entryOf(usdaFood, N.storedAmount(choice(usdaFood, 'cup'), 0.5, 'g'), 'e1');
  const meal = N.makeMeal({ id: 'm1', name: 'Eggs', items: [N.mealItemFromEntry(e)], now: NOW });
  const part = { foods: [usdaFood, rice], meals: [meal], entries: [e], targets: [], measurements: [], deleted: [], settings: {} };
  const read = N.readNutrition(JSON.parse(JSON.stringify(part)));
  assert.equal(read.total, 0);
  assert.deepEqual(read.data.foods, [usdaFood, rice]);
  assert.deepEqual(read.data.entries, [e]);
  assert.deepEqual(read.data.meals, [meal]);
  const plan = N.mergePlan({ foods: [], meals: [], entries: [], targets: [], measurements: [], deleted: [], settings: {} }, read.data);
  assert.deepEqual(plan.entries.map(x => x.shown), [{ amount: 0.5, unit: 'cup' }]);
  // usdaId is checked like offCode.
  for (const bad of ['abc', '', 12, '1'.repeat(13)]) assert.equal(N.checkFoodRecord({ ...usdaFood, usdaId: bad }), false, String(bad));
});

// ---------- the older app meets the new records ----------
for (const [label, old] of [['main (b616afe)', oldMain], ['2dcf8ed', oldEarlier]]) {
  test(`${label}, frozen: shows, restores, logs and edits foods from USDA and entries and meals with notes; its changes stay safe here`, () => {
    const usdaFood = L.savedFood(L.readRecord([171287, 'Egg, whole, raw, fresh', 143, 12.6, 0.7, 9.5, 0, 3, [['1 large', 50], ['1 cup (4.86 large eggs)', 243], ['1 medium', 44]]]), { id: 'u1', now: NOW });
    const offPot = O.savedFood(N.readFood({ ...O.draftOf(O.mapProduct({ code: '0036632036591', product_name: 'Pot', serving_quantity: 150, serving_size: '150 g', product_quantity: 600, product_quantity_unit: 'g', nutriments: { 'energy-kcal_100g': 60, proteins_100g: 10, carbohydrates_100g: 4.7, fat_100g: 0 } })), needMacros: true }).food,
      O.mapProduct({ code: '0036632036591', product_name: 'Pot', serving_quantity: 150, product_quantity: 600, nutriments: {} }), { id: 'pot', now: NOW });
    const withCup = { ...egg, id: 'egg2', servings: [...egg.servings, { label: '1 cup', size: 243 }] };
    const cupEntry = entryOf(rice, N.storedAmount(choice(rice, 'cup'), 1.5, 'g'), 'c1');
    const ozEntry = entryOf(usdaFood, N.storedAmount(choice(usdaFood, 'oz'), 3, 'g'), 'o1');
    const servingEntry = entryOf(usdaFood, { amount: 2, unit: 'serving', servingIndex: 0 }, 's1');
    const meal = N.makeMeal({ id: 'm1', name: 'Bowl', items: [N.mealItemFromEntry(cupEntry), N.mealItemFromEntry(ozEntry)], now: NOW });
    // Shown and restored.
    for (const food of [usdaFood, offPot, withCup, rice]) assert.equal(old.checkFood(food), true, food.name);
    for (const entry of [cupEntry, ozEntry, servingEntry]) assert.equal(old.checkEntry(entry), true, entry.id);
    assert.equal(old.checkMeal(meal), true);
    const file = old.readNutrition({ foods: [usdaFood, offPot, withCup], meals: [meal], entries: [cupEntry, ozEntry, servingEntry] });
    assert.equal(file.total, 0, 'nothing refused');
    assert.equal(file.data.entries[0].shown.unit, 'cup', 'and the note is carried through untouched');
    // Its words: grams, as before.
    assert.equal(old.amountText(cupEntry), '237 g');
    assert.equal(old.amountText(servingEntry), '2 × 1 large (100 g)');
    // The same numbers: its totals are this version's totals.
    assert.deepEqual(old.sumTotals([cupEntry, ozEntry, servingEntry]), N.sumTotals([cupEntry, ozEntry, servingEntry]));
    const four = ({ kcal, protein, carbs, fat }) => ({ kcal, protein, carbs, fat });
    assert.deepEqual(four(old.totalsFor(old.perOf(usdaFood, 0), 2, 'serving')), four(servingEntry));
    // It logs the new foods: the label's serving is its first serving too.
    assert.deepEqual(old.startAmount(offPot), { amount: 1, unit: 'serving', servingIndex: 0 });
    assert.deepEqual(old.startAmount(usdaFood), { amount: 1, unit: 'serving', servingIndex: 0 });
    assert.equal(old.makeEntry({ food: usdaFood, amount: 1, unit: 'serving', day: DAY, slot: 'lunch', id: 'x', now: NOW }).kcal, 72);
    // Its last amount after logging a food this version left a note on: the note is dropped, nothing breaks.
    const usedHere = N.usedFood(rice, N.storedAmount(choice(rice, 'cup'), 1.5, 'g'), NOW);
    assert.deepEqual(old.startAmount(usedHere), { amount: 237, unit: 'g', servingIndex: 0 });
    assert.equal('shown' in old.usedFood(usedHere, { amount: 100, unit: 'g' }, NOW).lastAmount, false);
    // It edits an entry with a note: its reamount keeps the old note, which no longer fits, so this version ignores it.
    const changed = old.reamount(cupEntry, 100, 'g', NOW);
    assert.equal(changed.shown.unit, 'cup', 'the older app carries the stale note');
    assert.equal(N.shownOf(changed), null);
    assert.equal(N.amountText(changed), '100 g');
    assert.equal(N.checkEntry(changed), true);
    // Its Copy yesterday and its meals from new entries: still read here, in grams when the copy lost gPerMl.
    let n = 0;
    const copied = old.copyEntries([cupEntry, ozEntry], { day: '2026-12-09', now: NOW, makeId: () => `k${n++}` });
    assert.ok(copied.every(N.checkEntry));
    assert.ok(copied.every(entry => N.readNutrition({ entries: [entry] }).total === 0));
    assert.equal(N.amountText(copied[0]), '237 g', 'the older copyPer dropped gPerMl, so cups are not claimed');
    assert.equal(N.amountText(copied[1]), '3 oz (85 g)', 'a weight needs no gPerMl');
    const oldItem = old.mealItemFromEntry(cupEntry);
    assert.equal(N.checkMeal(N.makeMeal({ id: 'm2', name: 'Old', items: [oldItem], now: NOW })), true);
    // A backup from it (no notes, no usdaId) restores here as before.
    assert.equal(N.readNutrition(JSON.parse(JSON.stringify(old.readNutrition({ foods: [rice], entries: [entryOf(rice, { amount: 100, unit: 'g' })] }).data))).total, 0);
  });
}

// ---------- Open Food Facts: the pack and the label's serving (D180) ----------
test('Open Food Facts: product_quantity is asked for; the pack is offered after the label\'s serving; a small pack alone is the serving', () => {
  assert.ok(O.settings.fields.includes('product_quantity'));
  assert.ok(O.searchUrl('eggs').includes('product_quantity,'), 'in the fields list sent');
  const base = { product_name: 'P', nutriments: { 'energy-kcal_100g': 100, proteins_100g: 1, carbohydrates_100g: 1, fat_100g: 1 } };
  const map = extra => O.mapProduct({ ...base, ...extra }).servings;
  assert.deepEqual(map({ serving_quantity: 39, serving_size: '39g', product_quantity: 510.29, product_quantity_unit: 'g' }), [{ label: '1 serving', size: 39 }, { label: '1 pack', size: 510.3 }], 'the label\'s serving first, the default');
  assert.deepEqual(map({ product_quantity: 150, product_quantity_unit: 'g' }), [{ label: '1 pack', size: 150 }], 'a 150 g pot with no serving: the pot');
  assert.deepEqual(map({ product_quantity: 400, product_quantity_unit: 'g' }), [], 'a 400 g jar with no serving: 100 g, no default jar');
  assert.deepEqual(map({ serving_quantity: 150, product_quantity: 150 }), [{ label: '1 serving', size: 150 }], 'the same as the serving: once');
  assert.deepEqual(map({ serving_quantity: 250, serving_size: '250 ml', product_quantity: 1000, product_quantity_unit: 'fl oz' }), [{ label: '1 serving', size: 250 }], 'a pack in another unit than the food\'s is not read');
  assert.deepEqual(map({ serving_quantity: 250, serving_size: '250 ml', product_quantity: 1000, product_quantity_unit: 'ml' }), [{ label: '1 serving', size: 250 }, { label: '1 pack', size: 1000 }], 'a 1 l carton');
  assert.deepEqual(map({ product_quantity: 'abc' }), []);
  // Single packs (review 1, O5; review 2, O9): a 250 g block of butter (1,793 kcal) is not a serving; a 330 ml can is.
  const butter = O.mapProduct({ product_name: 'Butter', product_quantity: 250, product_quantity_unit: 'g', nutriments: { 'energy-kcal_100g': 717, proteins_100g: 0.9, carbohydrates_100g: 0.1, fat_100g: 81 } });
  assert.deepEqual(butter.servings, []);
  const can = O.mapProduct({ product_name: 'Cola', quantity: '330 ml', product_quantity: 330, product_quantity_unit: 'ml', nutriments: { 'energy-kcal_100g': 42, proteins_100g: 0, carbohydrates_100g: 10.6, fat_100g: 0 } });
  assert.deepEqual([can.base, can.servings], ['ml', [{ label: '1 pack', size: 330 }]]);
  // Units converted when the number is plainly in them (review 2, S6); under 5 g or ml is not a pack.
  assert.equal(O.packSize(1, 'l', 'ml'), 1000);
  assert.equal(O.packSize(33, 'cl', 'ml'), 330);
  assert.equal(O.packSize(0.5, 'kg', 'g'), 500);
  assert.equal(O.packSize(500, 'kg', 'g'), 500, 'already in g, as Open Food Facts gives it');
  assert.equal(O.packSize(3, 'g', 'g'), null);
  assert.equal(O.packSize(330, 'ml', 'g'), null, 'not the food\'s unit');
  assert.deepEqual(map({ product_quantity: 9000, serving_quantity: 30 }), [{ label: '1 serving', size: 30 }], 'over the largest serving: left out');
  // The two captured fixtures: Cheerios gains its 18 oz box; Nutella (400 g, no serving) is unchanged.
  const fixture = name => JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'open-food-facts', name), 'utf8'));
  assert.deepEqual(O.mapProduct(fixture('v2-product-cheerios.json').product).servings, [{ label: '1 serving', size: 39 }, { label: '1 pack', size: 510.3 }]);
  assert.deepEqual(O.mapProduct(fixture('v2-product-nutella.json').product).servings, []);
  // Saved and checked as every food.
  const m = O.mapProduct(fixture('v2-product-cheerios.json').product);
  assert.equal(N.checkFoodRecord(O.savedFood(N.readFood({ ...O.draftOf(m), needMacros: true }).food, m, { id: 'c', now: NOW })), true);
});

// ---------- the local search (D181 to D184) ----------
const usdaFile = JSON.parse(fs.readFileSync(path.join(root, L.settings.dataFile), 'utf8'));
const usda = L.readData(usdaFile);

test('the USDA file: under 1.5 MB, its version named in three places, every record read and every food saveable', () => {
  const bytes = fs.statSync(path.join(root, L.settings.dataFile)).size;
  assert.ok(bytes < 1.5e6, `${bytes} bytes`);
  assert.equal(L.settings.dataFile, build.fileName());
  const worker = fs.readFileSync(path.join(root, 'service-worker.js'), 'utf8');
  assert.ok(worker.includes(`const foodDataFiles = ['${build.fileName()}'];`), 'the worker caches the same file');
  assert.ok(worker.includes(`const foodDataCache = \`\${cachePrefix}${build.cacheName()}\`;`), 'under a cache named by its version and build');
  assert.match(build.fileName(), /^data\/usda-foods-2026-10-29-\d+\.json$/, 'a build number in the name (review 2, S4)');
  assert.equal(L.settings.dataHash, build.hashOf(fs.readFileSync(path.join(root, L.settings.dataFile), 'utf8')), 'the file is the one pinned (verify-project checks it too)');
  assert.equal(usdaFile.about.build, build.settings.build);
  assert.match(worker, /const current = new Set\(\[[^\]]*foodDataCache[^\]]*\]\)/, 'kept across app versions');
  assert.match(worker, /saveFoodData\(\)\]\)\)\)/, 'saved after install');
  assert.ok(worker.includes("path === 'nutrition.html') event.waitUntil(saveFoodData());"), 'and when Nutrition is opened');
  const shell = worker.match(/const shellFiles = \[([\s\S]*?)\];/)[1];
  assert.ok(shell.includes("'nutrition-local.js'"), 'the search code is in the shell');
  assert.ok(!shell.includes('usda-foods'), 'the list is not (an app update never downloads it again)');
  assert.deepEqual(usdaFile.about.datasets, [{ name: 'SR Legacy', version: '2018-04' }, { name: 'Foundation Foods', version: '2026-10-29' }]);
  assert.equal(usdaFile.about.licence, 'Public domain (CC0 1.0)');
  assert.equal(usda.skipped, 0);
  assert.ok(usda.foods.length > 7000, `${usda.foods.length} foods`);
  for (const r of usda.foods) assert.equal(N.checkFoodRecord(L.savedFood(r, { id: `u-${r.id}`, now: NOW })), true, r.name);
  const page = fs.readFileSync(path.join(root, 'nutrition.html'), 'utf8');
  assert.ok(page.indexOf('src="nutrition-local.js"') > page.indexOf('src="nutrition-data.js"') && page.indexOf('src="nutrition-local.js"') < page.indexOf('src="nutrition.js"'));
});

test('"eggs" shows the whole egg first: raw, fried, poached, scrambled, hard-boiled in the top 6, each with a large egg', () => {
  for (const query of ['eggs', 'egg', 'Eggs ']) {
    const top = L.search({ query, usda }).generic.slice(0, 6).map(r => r.name);
    assert.equal(top[0], 'Egg, whole, raw, fresh', query);
    for (const name of ['Egg, whole, cooked, fried', 'Egg, whole, cooked, hard-boiled', 'Egg, whole, cooked, scrambled', 'Egg, whole, cooked, poached']) assert.ok(top.includes(name), `${query}: ${name} in ${top}`);
  }
  const boiled = L.search({ query: 'boiled egg', usda }).generic[0];
  assert.equal(boiled.name, 'Egg, whole, cooked, hard-boiled');
  assert.equal(L.rowNumbers(L.foodOf(boiled)).amount, '1 large (50 g)');
  // Other everyday words find the everyday food first.
  const first = query => L.search({ query, usda }).generic[0].name;
  assert.equal(first('banana'), 'Bananas, raw');
  assert.match(first('milk'), /^Milk, whole/);
  assert.match(first('chicken breast'), /^Chicken, broilers or fryers, breast, meat only, cooked, roasted/);
  assert.match(first('greek yogurt'), /^Yogurt, Greek, plain/);
  // Fast: the whole list in well under a frame's worth of a phone's time on a laptop.
  const started = process.hrtime.bigint();
  for (let i = 0; i < 20; i++) L.search({ query: 'chicken breast', usda });
  assert.ok(Number(process.hrtime.bigint() - started) / 1e6 / 20 < 50, 'under 50 ms a search');
});

test('everyday words find the everyday food first (review 1, S4), misspellings and other names too', () => {
  const first = query => L.search({ query, usda }).generic[0]?.name ?? null;
  const want = {
    'egg white': 'Egg, white, raw, fresh', 'egg whites': 'Egg, white, raw, fresh',
    bacon: 'Pork, cured, bacon, pre-sliced, cooked, pan-fried', mayonnaise: 'Salad dressing, mayonnaise, regular', mayo: 'Salad dressing, mayonnaise, regular',
    water: 'Beverages, water, tap, drinking', cola: 'Beverages, carbonated, cola, regular', coke: 'Beverages, carbonated, cola, regular',
    oats: 'Oats, whole grain, rolled, old fashioned', oatmeal: 'Oats, whole grain, rolled, old fashioned',
    steak: 'Beef, top sirloin, steak, separable lean and fat, trimmed to 1/8" fat, all grades, cooked, broiled', ham: 'Ham, sliced, regular (approximately 11% fat)',
    hamburger: 'Fast foods, hamburger; single, regular patty; with condiments',
    rice: 'Rice, white, long-grain, regular, enriched, cooked', 'white rice': 'Rice, white, long-grain, regular, enriched, cooked',
    chiken: 'Chicken, broilers or fryers, breast, meat only, cooked, roasted', chicken: 'Chicken, broilers or fryers, breast, meat only, cooked, roasted',
    yoghurt: 'Yogurt, Greek, plain, nonfat', cream: 'Cream, fluid, heavy whipping', eggs: 'Egg, whole, raw, fresh',
  };
  for (const [query, name] of Object.entries(want)) assert.equal(first(query), name, query);
  // Cooked oats come right after rolled oats; "cola" is never found inside "chocolate", nor "water" inside "watermelon".
  assert.equal(L.search({ query: 'oats', usda }).generic[1].name, 'Cereals, oats, regular and quick, unenriched, cooked with water (includes boiling and microwaving), without salt');
  assert.equal(L.queryOf('Chiken Yoghurt coke').join(' '), 'chicken yogurt cola');
});

test('sensible default servings (review 1, S5; review 2, S1): hand-picked for common foods, never a whole melon, bird or roast', () => {
  const byName = name => usda.foods.find(r => r.name === name);
  const firstServing = name => byName(name).servings[0];
  assert.deepEqual(firstServing('Watermelon, raw'), { label: '1 cup, diced', size: 152 });
  assert.deepEqual(firstServing('Broccoli, raw'), { label: '1 cup chopped', size: 91 });
  assert.deepEqual(firstServing('Turkey, whole, breast, meat only, cooked, roasted'), { label: '3 oz', size: 85 });
  assert.deepEqual(firstServing('Nuts, almonds'), { label: '1 oz (about 23 almonds)', size: 28.4 });
  assert.deepEqual(firstServing('Beverages, coffee, brewed, prepared with tap water'), { label: '1 cup (8 fl oz)', size: 237 });
  assert.deepEqual(firstServing('Chicken, broilers or fryers, breast, meat only, cooked, roasted'), { label: '3 oz', size: 85 });
  // Every automatic default is at most 350 g and 800 kcal; hand-picked ones are allowed above (a 12 fl oz can of cola).
  const hand = new Set(Object.keys(build.handDefaults).map(name => name.toLowerCase()));
  const over = usda.foods.filter(r => r.servings[0] && !hand.has(r.name.toLowerCase()) && (r.servings[0].size > build.settingsDefault.mostGrams || r.servings[0].size * r.kcal / 100 > build.settingsDefault.mostKcal));
  assert.deepEqual(over.map(r => r.name), []);
  const banned = usda.foods.filter(r => r.servings[0] && !hand.has(r.name.toLowerCase()) && /\b(yield|bunch|melon|bird|roast|head|loaf)\b/i.test(r.servings[0].label));
  assert.deepEqual(banned.map(r => `${r.name}: ${r.servings[0].label}`), []);
  // Halves, thirds and quarters as people write them (review 1, S6).
  assert.deepEqual(['1/2', '1/3', '1/4', '2/3', '3/4', '1 1/2', '2', '0.2'], [0.5, 0.33, 0.25, 0.67, 0.75, 1.5, 2, 0.2].map(build.amountText));
  assert.ok(!usda.foods.some(r => r.servings.some(s => /^0\.(5|25|33|75) /.test(s.label))), 'no "0.5 breast" left');
  assert.ok(!usda.foods.some(r => r.servings.some(s => /\(1 serving\)/.test(s.label) && /^1 serving/.test(s.label))), 'no "1 serving (1 serving)"');
});

test('cups and spoons on the whole list (review 2, M2): never more than 15 % from the food\'s own cup or spoon; heavy cream and sunflower kernels', () => {
  const cream = L.foodOf(usda.foods.find(r => r.name === 'Cream, fluid, heavy whipping'));
  const tbsp = N.foodUnits(cream).filter(c => c.key === 'tbsp' || /^1 tbsp$/.test(c.label));
  assert.deepEqual(tbsp.map(c => c.label), ['1 tbsp'], 'the food\'s own tablespoon only, never a second "tbsp" worked from the whipped cup');
  const cup = N.foodUnits(cream).find(c => c.key === 'cup');
  assert.ok(Math.abs(cup.toBase - 240) < 2, `a cup of heavy cream is about 238 g, got ${cup.toBase}`);
  const kernels = L.foodOf(usda.foods.find(r => r.name === 'Seeds, sunflower seed kernels, dried'));
  const quarter = N.storedAmount(N.foodUnits(kernels).find(c => c.key === 'tbsp'), 4, 'g');
  assert.ok(Math.abs(quarter.amount - 35) < 1.5, `4 tbsp (a quarter cup) of kernels is about 35 g, got ${quarter.amount}`);
  const cheddar = L.foodOf(usda.foods.find(r => r.name === 'Cheese, cheddar'));
  assert.equal(N.foodUnits(cheddar).some(c => c.kind === 'measure' && c.unit === 'cup'), false, 'cheddar\'s cups disagree (diced, shredded, melted): no bare cups');
  let checked = 0;
  for (const record of usda.foods) {
    const food = L.foodOf(record);
    const units = N.foodUnits(food).filter(c => c.kind === 'measure' && ['cup', 'tbsp', 'tsp'].includes(c.unit));
    for (const unit of units) {
      for (const serving of food.servings) {
        const v = N.volumeOf(serving.label);
        if (!v || v.unit !== unit.unit || !v.plain) continue;
        const per = serving.size / v.count;
        assert.ok(Math.abs(unit.toBase - per) / per <= 0.15 + 1e-9, `${record.name}: ${unit.unit} ${unit.toBase} against ${serving.label} ${serving.size}`);
        checked++;
      }
    }
  }
  assert.ok(checked > 100, `${checked} compared`);
  // Popcorn (8 g a cup) keeps its volumes: the floor is 0.02 g per ml (review 2, O2).
  assert.ok(N.densityOf(L.foodOf(usda.foods.find(r => r.name === 'Snacks, popcorn, air-popped'))) > 0.03);
});

test('ranking rules: whole words beat word starts beat insides; the first word counts most; plurals; every word must match', () => {
  const w = L.wordsOf;
  assert.deepEqual(['eggs', 'berries', 'tomatoes', 'peaches', 'glass', 'hummus', 'boxes', 'oats'].map(L.stem), ['egg', 'berry', 'tomato', 'peach', 'glass', 'hummus', 'box', 'oat']);
  const score = (name, query) => L.matchScore(w(name), w(query));
  assert.ok(score('Egg, whole', 'egg') > score('Bread, egg', 'egg'), 'first word');
  assert.ok(score('Bread, egg', 'egg') > score('Bread, eggnog', 'egg'), 'whole word over a word start');
  assert.ok(score('Milk, whole', 'milk') > score('Buttermilk', 'milk'));
  assert.ok(score('Buttermilk', 'milk') !== null, 'inside a word, from 4 letters');
  assert.equal(score('Buttermilk', 'ilk'), null, 'not under 4');
  assert.equal(score('Egg, whole', 'egg banana'), null, 'every word must match');
  assert.ok(score('Egg, whole, raw', 'egg') > score('Egg, whole, raw, frozen, salted', 'egg'), 'shorter name first');
  assert.equal(score('Crème fraîche', 'creme fraiche') > 0, true, 'accents ignored');
});

test('one list: your foods first, then USDA; a USDA food already in My foods is not listed twice; offline it needs nothing', () => {
  const mine = [
    record({ id: 'a', name: 'Eggs, free range', base: 'g', nutrients: { kcal: 140, protein: 12, carbs: 1, fat: 10 }, servings: [{ label: '1 egg', size: 55 }], lastUsedAt: '2026-12-07T08:00:00.000Z', useCount: 9 }),
    record({ id: 'b', name: 'Scrambled egg wrap', base: 'g', nutrients: { kcal: 200, protein: 10, carbs: 20, fat: 9 }, servings: [] }),
    record({ id: 'c', name: 'Oats', base: 'g', nutrients: { kcal: 380, protein: 13, carbs: 60, fat: 7 }, servings: [] }),
    { ...L.savedFood(usda.foods.find(r => r.name === 'Egg, whole, raw, fresh'), { id: 'd', now: NOW }) },
  ];
  const got = L.search({ query: 'eggs', foods: mine, usda, nowMs: Date.parse(NOW) });
  assert.deepEqual(got.mine.map(f => f.id), ['a', 'd', 'b'], 'the better matches first (egg as the first word), among them the recent one first; oats not at all');
  assert.ok(!got.generic.some(r => r.name === 'Egg, whole, raw, fresh'), 'already in My foods');
  assert.equal(got.generic[0].name, 'Egg, whole, cooked, hard-boiled');
  assert.deepEqual(L.search({ query: '', foods: mine, usda }), { mine: [], generic: [] });
  assert.deepEqual(L.search({ query: 'eggs', foods: mine, usda: null }).generic, [], 'before the list loads: your foods only');
});

test('each row\'s numbers (D184): the default amount\'s kcal, protein, carbs and fat; a number not given shows "?"', () => {
  assert.deepEqual(L.rowNumbers(rice), { amount: '1 cup, cooked (158 g)', kcal: 205, protein: 4.3, carbs: 44.6, fat: 0.5,
    text: '205 kcal · P 4.3 g · C 44.6 g · F 0.5 g', spoken: '205 kilocalories, protein 4.3 grams, carbs 44.6 grams, fat 0.5 grams' });
  assert.equal(L.rowNumbers({ ...egg, servings: [] }).amount, '100 g');
  assert.equal(L.rowNumbers(pizza).amount, '1 slice');
  const mapped = O.mapProduct({ product_name: 'Bar', serving_quantity: 45, serving_size: '1 bar (45 g)', nutriments: { 'energy-kcal_100g': 400, proteins_100g: 20, carbohydrates_100g: 40 } });
  const row = L.rowNumbers(mapped);
  assert.deepEqual([row.amount, row.kcal, row.fat, row.text], ['1 bar (45 g)', 180, null, '180 kcal · P 9 g · C 18 g · F ?']);
  assert.match(row.spoken, /fat not given/);
  assert.equal(L.rowNumbers(O.mapProduct({ product_name: 'X', nutriments: { proteins_100g: 1 } })).text, '? kcal · P 1 g · C ? · F ?');
});

test('a USDA food saved into My foods: source usda, its FDC id, its portions as servings, fibre counted in the carbs (US label)', () => {
  const r = usda.foods.find(x => x.name === 'Bananas, raw');
  const food = L.savedFood(r, { id: 'b1', now: NOW });
  assert.deepEqual([food.source, food.usdaId, food.base, food.barcode], ['usda', r.id, 'g', null]);
  // The piece's size in inches is left off its name as the list is read (2026-12-09); the weight is shown beside it.
  assert.deepEqual(food.servings[0], { label: '1 medium', size: 118 });
  assert.deepEqual([food.nutrients.fibre, food.nutrients.fibreInCarbs], [2.6, true]);
  assert.equal(N.checkFoodRecord(food), true);
  assert.equal(N.netCarbsOf(N.perOf(food).nutrients), 20.2, 'net carbs on Keto take the fibre off');
  // load(): one request a page, a failure tried again next time.
  const calls = [];
  const fake = ok => async url => { calls.push(url); return ok ? { ok: true, json: async () => usdaFile } : { ok: false, status: 404 }; };
  return (async () => {
    L.reset();
    assert.deepEqual(await L.load(fake(false)), { ok: false, error: 'HTTP 404' });
    const got = await L.load(fake(true));
    await L.load(fake(true));
    assert.equal(got.ok, true);
    assert.deepEqual(calls, [L.settings.dataFile, L.settings.dataFile], 'once after it worked');
    L.reset();
  })();
});

// ---------- brand search: one request a tap (D187, Open Food Facts' rule against search-as-you-type) ----------
const flush = () => new Promise(resolve => setImmediate(resolve));

test('no search as you type: the page has no typing helper, and the notice says when words are sent (D187)', () => {
  assert.equal(O.makeTyping, undefined, 'the as-you-type helper is gone');
  assert.equal(O.settings.typingPauseMs, undefined);
  assert.equal(O.noticeVersion, 2, 'a phone that agreed to the earlier wording is asked once more');
  assert.match(O.noticeText, /only when you tap Search brands or your keyboard's Search key/);
  assert.match(O.noticeText, /Your foods and the generic foods are searched on this phone; nothing is sent for them\./);
  const page = fs.readFileSync(path.join(root, 'nutrition.js'), 'utf8');
  assert.ok(!/makeTyping|typingPauseMs/.test(page), 'nutrition.js never searches as you type');
  assert.ok(page.includes("S.readSetting('onlineNoticeVersion')") && page.includes("S.saveSetting('onlineNoticeSeen', true)"), 'the new version is asked for; the old setting is still written for older copies');
  assert.ok(page.includes("S.readSetting('brandSearch')"), 'brand search can be turned off');
  assert.equal(N.backupSettings.includes('brandSearch') || N.backupSettings.includes('onlineNoticeVersion'), false, 'neither is in a backup');
});

test('the limit outlives a reload: the searches of the last minute are kept in a store, and a broken store is ignored', () => {
  const box = {};
  const store = { load: () => box.state ?? null, save: state => { box.state = JSON.parse(JSON.stringify(state)); } };
  const first = O.makeLimiter({ store });
  for (let i = 0; i < 10; i++) assert.equal(first.take('search', 1000 + i).ok, true);
  assert.equal(first.take('search', 2000).ok, false);
  // A reload: a new limiter on the same store still says no, until the minute has passed.
  const second = O.makeLimiter({ store });
  assert.equal(second.take('search', 3000).ok, false, 'the 11th after a reload is refused');
  assert.equal(second.take('search', 61001).ok, true, 'a minute after the first, one goes again');
  // A 429's pause is kept too.
  second.pause('read', 50000 + 30000);
  assert.equal(O.makeLimiter({ store }).take('read', 60000).ok, false);
  // A store that throws or holds rubbish: the page's own count still holds.
  const broken = O.makeLimiter({ store: { load: () => { throw new Error('no'); }, save: () => { throw new Error('full'); } } });
  for (let i = 0; i < 10; i++) assert.equal(broken.take('search', 1000).ok, true);
  assert.equal(broken.take('search', 1000).ok, false);
  const rubbish = O.makeLimiter({ store: { load: () => ({ sent: { search: ['x', null, 5] }, pausedUntil: { read: 'soon' } }), save() {} } });
  assert.equal(rubbish.count('search', 10), 1, 'only numbers are kept');
  assert.equal(rubbish.take('read', 10).ok, true);
  const source = fs.readFileSync(path.join(root, 'nutrition-online.js'), 'utf8');
  assert.ok(source.includes('makeClient({ limiter: makeLimiter({ store: sessionStore() }) })'), 'the page\'s client keeps its count in sessionStorage');
});

test('the client: a search cancelled before it is sent costs nothing; one cancelled on its way (a food picked) answers "aborted" and still counts', async () => {
  const limiter = O.makeLimiter();
  const calls = [];
  const fetch = (url, options) => { calls.push(url); return new Promise((done, fail) => options.signal.addEventListener('abort', () => fail(new Error('aborted')))); };
  const client = O.makeClient({ fetch, now: () => 1000, onLine: () => true, limiter });
  const early = new AbortController();
  early.abort();
  assert.deepEqual(await client.search('eggs', { signal: early.signal }), { ok: false, error: 'aborted', message: null });
  assert.equal(limiter.count('search', 1000), 0);
  const late = new AbortController();
  const waiting = client.search('eggs', { signal: late.signal });
  await flush();
  late.abort();
  assert.deepEqual(await waiting, { ok: false, error: 'aborted', message: null });
  assert.equal(limiter.count('search', 1000), 1);
  assert.equal(calls.length, 1);
  // Ten a minute still holds: the eleventh is refused without a request.
  for (let i = 0; i < 9; i++) limiter.take('search', 1000);
  const refused = await client.search('rice');
  assert.equal(refused.error, 'limit');
  assert.equal(calls.length, 1);
  // The words for offline are quiet and say brands need a signal.
  assert.equal(O.messages.offline, 'No signal. Brands need a signal; foods saved on this phone still show.');
  // The page cancels a search on its way whenever another view opens (review 2, S5).
  const page = fs.readFileSync(path.join(root, 'nutrition.js'), 'utf8');
  assert.match(page, /function show\(\.\.\.nodes\) \{\n {4}const wasOpen = sheet\.open;\n(?: {4}\/\/.*\n)* {4}cancelBrand\(\);/);
});

// ---------- the build script (tools/build-usda-foods.cjs) ----------
test('the USDA build script on a small fixture: numbers per 100 g, the default portion first, weights left out, baby foods out, Atwater energy', () => {
  const read = name => JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'usda', name), 'utf8'));
  const got = build.buildFoods([{ foods: read('sr-legacy-sample.json').SRLegacyFoods, dataset: 'sr' }, { foods: read('foundation-sample.json').FoundationFoods, dataset: 'foundation' }]);
  assert.equal(got.skipped, 1, 'the infant formula');
  const byName = Object.fromEntries(got.foods.map(f => [f[1], f]));
  assert.deepEqual(byName['Egg, whole, raw, fresh'], [171287, 'Egg, whole, raw, fresh', 143, 12.6, 0.7, 9.5, 0, 1000,
    [['1 large', 50], ['1 extra large', 56], ['1 jumbo', 63], ['1 cup (4.86 large eggs)', 243], ['1 medium', 44], ['1 small', 38]]]);
  assert.deepEqual(byName['Egg, whole, cooked, hard-boiled'][8], [['1 large', 50], ['1 cup, chopped', 136], ['1 tbsp', 8.5]], 'a piece before USDA\'s first cup');
  assert.deepEqual(byName['Egg, yolk, raw, frozen, pasteurized'].slice(6), [null, 0, []], 'the Program note left off the name; oz and lb portions left out; no fibre given');
  assert.deepEqual(byName['Egg, whole, raw, frozen, pasteurized'].slice(2, 3), [146], 'Atwater specific energy when 208 is missing');
  assert.deepEqual(byName['Egg, whole, raw, frozen, pasteurized'][8], [['1 serving', 50]], 'USDA\'s reference amount as one serving');
  assert.deepEqual(byName['Eggs, Grade A, Large, egg whole'][8], [['1 egg whole without shell', 50.3], ['1 tbsp', 15], ['1 serving', 50]]);
  // The same name in both: the one with more portions.
  const twice = build.buildFoods([{ foods: [read('sr-legacy-sample.json').SRLegacyFoods[0]], dataset: 'sr' }, { foods: [{ ...read('foundation-sample.json').FoundationFoods[1], description: 'Egg, whole, raw, fresh' }], dataset: 'foundation' }]);
  assert.deepEqual(twice.foods.map(f => f[0]), [171287]);
  // The file reads back in the app.
  const text = build.fileText(got.foods, { built: '2026-12-08' });
  const data = L.readData(JSON.parse(text));
  assert.equal(data.foods.length, got.foods.length);
  assert.equal(data.skipped, 0);
  assert.equal(text.split('\n').length, got.foods.length + 4, 'one food a line');
  assert.equal(build.portionOf({ gramWeight: 28.35, amount: 1, modifier: 'oz', measureUnit: { name: 'undetermined' } }), null);
  assert.equal(build.portionOf({ gramWeight: 0, amount: 1, modifier: 'cup' }), null);
  // Atwater General (the US label's factors) before Specific (review 2, O3).
  const nut = { foodNutrients: [{ nutrient: { number: '958' }, amount: 584 }, { nutrient: { number: '957' }, amount: 626 }] };
  assert.equal(build.kcalOf(nut), 626);
  // A whole melon or bunch is never the default; a portion over 350 g or 800 kcal neither; then cups, then NLEA.
  const portion = (amount, modifier, gramWeight, sequenceNumber) => ({ amount, modifier, gramWeight, sequenceNumber, measureUnit: { name: 'undetermined' } });
  const melon = { foodPortions: [portion(1, 'melon (15" long x 7-1/2" dia)', 4518, 1), portion(1, 'cup, balls', 154, 2), portion(1, 'NLEA serving', 280, 6)] };
  assert.deepEqual(build.portionsOf(melon, 30, 'Melon, test')[0], ['1 cup, balls', 154]);
  const roast = { foodPortions: [portion(1, 'roast', 2130, 1), portion(1, 'NLEA serving', 85, 2)] };
  assert.deepEqual(build.portionsOf(roast, 231, 'Roast, test')[0], ['1 NLEA serving', 85]);
  assert.deepEqual(build.portionsOf({ foodPortions: [portion(1, 'roast', 2130, 1)] }, 231, 'Roast only'), [], 'nothing fits: 100 g');
  assert.deepEqual(build.portionsOf({ foodPortions: [portion(0.5, 'breast, bone and skin removed', 86, 1)] }, 165, 'Half')[0], ['1/2 breast, bone and skin removed', 86]);
  assert.deepEqual(build.portionsOf({ foodPortions: [portion(1, 'serving (1 serving)', 56, 1)] }, 100, 'Twice')[0], ['1 serving', 56]);
});

test('no em dashes in the new words', () => {
  for (const text of [L.credit, L.sourceLine, O.messages.offline]) assert.ok(!text.includes('—'), text);
  const page = fs.readFileSync(path.join(root, 'nutrition.js'), 'utf8');
  const added = page.slice(page.indexOf('// ---------- the add sheet ----------'), page.indexOf('// Quick add: plain numbers'));
  assert.ok(!added.includes('—'), 'the add sheet');
});

// A test that never settles would end the run silently: say so and fail.
process.on('exit', () => {
  if (passed.length < queue.length && !process.exitCode) {
    console.error(`FAIL: ${queue[passed.length][0]} never finished.`);
    process.exitCode = 1;
  }
});
(async () => {
  for (const [name, run] of queue) {
    try {
      await run();
      passed.push(name);
    } catch (error) {
      console.error(`FAIL: ${name}`);
      console.error(error);
      process.exitCode = 1;
      return;
    }
  }
  console.log(`PASS: units and the food database, ${passed.length} tests.`);
})();
