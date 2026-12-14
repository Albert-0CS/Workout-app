// Tests for editing a food as you log it (2026-12-09, track N): unit conversions that round-trip, numbers that scale with
// the amount, the smart default (last time's amount, else the label's serving), units a food cannot take said plainly,
// Save as my food (your own copy; the original never changes), editing a logged entry's amount and unit, a meal's own
// totals, the small win (protein target reached), the spelling-forgiving food search and USDA's shorter serving names,
// and the older app (main's nutrition-data.js at c262570, b616afe and 2dcf8ed, frozen in tools/fixtures/old-app) reading
// what this version writes, and this version reading what the older app writes.
// Run: node tools/test-food-edit.cjs. No test reaches a network.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const N = require(path.join(root, 'nutrition-data.js'));
const L = require(path.join(root, 'nutrition-local.js'));
const build = require(path.join(__dirname, 'build-usda-foods.cjs'));
const olds = [
  ['main (c262570, the phone)', require(path.join(__dirname, 'fixtures', 'old-app', 'nutrition-data-c262570.js'))],
  ['b616afe', require(path.join(__dirname, 'fixtures', 'old-app', 'nutrition-data-b616afe.js'))],
  ['2dcf8ed', require(path.join(__dirname, 'fixtures', 'old-app', 'nutrition-data-2dcf8ed.js'))],
];

const passed = [];
const queue = [];
const test = (name, run) => queue.push([name, run]);
const NOW = '2026-12-09T08:00:00.000Z';
const DAY = '2026-12-09';
const near = (a, b, within = 1e-9, label = '') => assert.ok(Math.abs(a - b) <= within, `${label} ${a} is not ${b}`);
const deepFreeze = value => { if (value && typeof value === 'object') { Object.values(value).forEach(deepFreeze); Object.freeze(value); } return value; };
const record = (food, extra = {}) => ({ v: 1, brand: null, lastAmount: null, barcode: null, source: 'own', createdAt: NOW, updatedAt: NOW, lastUsedAt: null, useCount: 0, ...food, ...extra });

// The real USDA list, as the app reads it.
const usdaFile = JSON.parse(fs.readFileSync(path.join(root, L.settings.dataFile), 'utf8'));
const usda = L.readData(usdaFile);
const rawById = new Map(usdaFile.foods.map(row => [String(row[0]), row[8]]));
const row8 = id => rawById.get(id) ?? [];
const usdaFood = name => L.savedFood(usda.foods.find(r => r.name === name), { id: `u-${name.length}`, now: NOW });
const banana = usdaFood('Bananas, raw');
const rice = record({ id: 'rice', name: 'Rice, white, cooked', base: 'g', nutrients: { kcal: 130, protein: 2.7, carbs: 28.2, fat: 0.3 }, servings: [{ label: '1 cup, cooked', size: 158 }] });
const milk = record({ id: 'milk', name: 'Milk', base: 'ml', nutrients: { kcal: 61, protein: 3.2, carbs: 4.8, fat: 3.3 }, servings: [{ label: '1 glass', size: 250 }] });
const pizza = record({ id: 'pizza', name: 'Pizza slice', base: 'serving', nutrients: { kcal: 285, protein: 12, carbs: 36, fat: 10 }, servings: [{ label: '1 slice', size: null }] });
const offBar = record({ id: 'bar', name: 'Protein bar', brand: 'Acme', base: 'g', source: 'off', barcode: '0012345678905', nutrients: { kcal: 380, protein: 33, carbs: 40, fat: 9, fibre: 6, fibreInCarbs: true }, servings: [{ label: '1 bar', size: 60 }] });
const choice = (food, key) => N.foodUnits(food).find(item => item.key === key);

// ---------- units: conversions round-trip, numbers scale ----------
test('every unit round-trips: an amount typed in it is stored in g or ml and reads back as the same amount (within the stored 0.1)', () => {
  const foods = [banana, rice, milk];
  let checked = 0;
  for (const food of foods) {
    for (const unit of N.foodUnits(food)) {
      for (const value of unit.kind === 'serving' ? [0.5, 1, 2.5] : [0.25, 1, 3.5, 12]) {
        const typed = N.readUnitAmount(String(value), unit);
        if (typed.error) continue;
        const stored = N.storedAmount(unit, typed.value, food.base);
        if (unit.kind === 'serving') { assert.deepEqual([stored.amount, stored.unit], [typed.value, 'serving']); checked++; continue; }
        // Back from g or ml to the unit: within half of the stored 0.1 g, in that unit.
        near(stored.amount / unit.toBase, typed.value, 0.05 / unit.toBase + 1e-9, `${food.name} ${unit.key} ${value}`);
        // And the display note it leaves is the amount typed, which this version shows again.
        if (stored.shown) {
          const entry = N.makeEntry({ food, ...stored, day: DAY, slot: 'lunch', id: 'e', now: NOW });
          assert.deepEqual(N.shownOf(entry), { amount: typed.value, unit: unit.unit }, `${food.name} ${unit.key}`);
        }
        checked++;
      }
    }
  }
  assert.ok(checked > 60, `${checked} checked`);
  // The classic: 100 g to oz and back (the amount step keeps the exact g while you only switch units, D191).
  const oz = choice(banana, 'oz');
  near(100 / oz.toBase, 3.527396195, 1e-6);
  assert.equal(N.storedAmount(oz, 3.53, 'g').amount, 100.1, 'the rounded 3.53 oz would be 100.1 g, which is why the step keeps the exact grams');
  assert.equal(N.round1(3.527396195 * oz.toBase), 100);
});

test('the numbers scale with the amount: the database banana is 118 g, yours is 100 g; in oz too', () => {
  assert.deepEqual(banana.servings[0], { label: '1 medium', size: 118 });
  const per = N.perOf(banana, 0);
  const t118 = N.totalsFor(per, 1, 'serving');
  const t100 = N.totalsFor(per, 100, 'g');
  assert.deepEqual([t118.kcal, t100.kcal], [105, 89]);
  near(t118.carbs / t100.carbs, 1.18, 0.01);
  for (const key of ['kcal', 'protein', 'carbs', 'fat']) assert.ok(t100[key] <= t118[key], key);
  // Weighed in oz: 3.5 oz is 99.2 g.
  const stored = N.storedAmount(choice(banana, 'oz'), 3.5, 'g');
  assert.equal(stored.amount, 99.2);
  assert.equal(N.totalsFor(per, stored.amount, 'g').kcal, 88);
  // Twice the amount, twice the numbers (to the rounding of one step).
  const two = N.totalsFor(per, 200, 'g');
  for (const key of ['protein', 'carbs', 'fat']) near(two[key], t100[key] * 2, 0.11, key);
  near(two.kcal, t100.kcal * 2, 1);
});

test('the smart default (P11): the first time the label\'s serving; next time the amount and unit you used last', () => {
  const first = N.startUnit(banana);
  assert.deepEqual([first.choice.label, first.choice.size, first.value], ['1 medium', 118, 1]);
  const used = N.usedFood(banana, N.storedAmount(choice(banana, 'g'), 100, 'g'), NOW);
  assert.deepEqual([N.startUnit(used).choice.key, N.startUnit(used).value], ['g', 100]);
  const inOz = N.usedFood(banana, N.storedAmount(choice(banana, 'oz'), 3.5, 'g'), NOW);
  assert.deepEqual([N.startUnit(inOz).choice.key, N.startUnit(inOz).value], ['oz', 3.5]);
  // The database's entry for it is unchanged: usedFood makes a new record.
  assert.equal(banana.lastAmount, null);
});

test('units a food cannot take are said plainly, with the ones it can', () => {
  const egg = record({ id: 'egg', name: 'Egg', base: 'g', nutrients: { kcal: 143, protein: 12.6, carbs: 0.7, fat: 9.5 }, servings: [{ label: '1 large', size: 50 }] });
  // One line (review 1, S2), only where a custom amount can be added, and never when the food names a cup or spoon.
  assert.equal(N.unitGap(N.foodUnits(egg), 'g'), 'No cups or spoons for this food yet. Add one with Custom amount.');
  assert.equal(N.unitGap(N.foodUnits(egg), 'g', { canAdd: false }), null, 'not on the entry editor or the meal picker');
  assert.equal(N.unitGap(N.foodUnits(rice), 'g'), null, 'rice has a cup, so every unit is there');
  assert.equal(N.unitGap(N.foodUnits(banana), 'g'), null, 'the banana lists "1 cup, mashed": no line that says it has no cup');
  assert.equal(N.unitGap(N.foodUnits(milk), 'ml'), null, 'a drink: no line');
  assert.equal(N.unitGap(N.foodUnits(pizza), 'serving'), null, 'a per-serving food: no line');
  assert.ok(N.foodUnits(egg).every(c => c.kind === 'serving' || ['g', 'oz', 'lb'].includes(c.unit)), 'and the egg offers its piece, g, oz and lb');
  assert.ok(!N.unitGap(N.foodUnits(egg), 'g').includes('—'), 'no em dash');
});

// ---------- Save as my food ----------
test('Save as my food: your copy, your name and amount first; the original (USDA, Open Food Facts, yours) is never changed', () => {
  for (const original of [banana, offBar, rice, pizza]) {
    const source = deepFreeze(JSON.parse(JSON.stringify(original)));
    const before = JSON.stringify(source);
    const serving = original.base === 'serving' ? null : { label: '1 medium', size: 100 };
    const copy = N.ownCopy(source, { id: 'copy-1', now: NOW, name: `My ${original.name}`, serving });
    assert.equal(JSON.stringify(source), before, `${original.name}: the original is untouched (and frozen, so a write would throw)`);
    assert.equal(N.checkFoodRecord(copy), true, original.name);
    assert.equal(copy.id, 'copy-1');
    assert.notEqual(copy.id, original.id);
    assert.equal(copy.source, 'own');
    assert.equal(copy.barcode, null, 'a scan still finds the original');
    assert.equal('usdaId' in copy, false, 'the generic list still lists the original');
    assert.equal('offCode' in copy, false);
    assert.equal(copy.name, `My ${original.name}`);
    assert.deepEqual(copy.nutrients, original.nutrients);
    assert.notEqual(copy.nutrients, source.nutrients, 'a copy of the numbers, not the same object');
    if (serving) {
      assert.deepEqual(copy.servings[0], serving, 'your amount first, so it is the default next time');
      assert.equal(N.startUnit(copy).choice.size, 100);
    }
    copy.nutrients.kcal = 1;
    copy.servings.push({ label: 'x', size: 1 });
    assert.equal(JSON.stringify(source), before, 'changing the copy changes nothing in the original');
  }
  const fromUsda = N.ownCopy(banana, { id: 'c', now: NOW, name: 'My banana', serving: { label: '1 medium', size: 100 } });
  assert.deepEqual(fromUsda.copiedFrom, { source: 'usda', id: banana.usdaId });
  assert.deepEqual(fromUsda.servings.map(s => s.label), ['1 medium', '1 cup, mashed', '1 cup, sliced', '1 extra small', '1 small', '1 large'], 'the database\'s "1 medium" (118 g) is replaced by yours; the rest follow');
  assert.deepEqual(N.ownCopy(offBar, { id: 'c', now: NOW, name: 'Bar', serving: { label: '1 bar', size: 55 } }).copiedFrom, { source: 'off', id: offBar.barcode });
  assert.deepEqual(N.ownCopy(rice, { id: 'c', now: NOW, name: 'Rice', serving: null }).copiedFrom, { source: 'own', id: 'rice' });
  // A copy of your own food names it as yours, whatever its source tag (review 2, C1).
  assert.deepEqual(N.ownCopy({ ...offBar, barcode: null }, { id: 'c', now: NOW, name: 'Bar', serving: null }).copiedFrom, { source: 'own', id: 'bar' });
});

test('copiedFrom never costs a food (review 2, S4): null is kept; a bad one is dropped at restore and the food kept', () => {
  const fromUsda = N.ownCopy(banana, { id: 'c1', now: NOW, name: 'My banana', serving: { label: '1 medium', size: 100 } });
  assert.equal(N.checkFoodRecord({ ...fromUsda, copiedFrom: null }), true);
  assert.equal(N.checkFoodRecord({ ...fromUsda, copiedFrom: { source: 'later', id: 'x1', note: 'kept' } }), true, 'a later version may add plain fields');
  const bads = [{ source: 'usda' }, { source: '', id: '1' }, { source: 'usda', id: 'a b' }, { source: 'usda', id: '1', nested: { x: 1 } }, 'usda:1', 7];
  for (const bad of bads) assert.equal(N.isCopiedFrom(bad), false, JSON.stringify(bad));
  const foods = [{ ...fromUsda, id: 'n', copiedFrom: null }, ...bads.map((bad, i) => ({ ...fromUsda, id: `b${i}`, copiedFrom: bad }))];
  const read = N.readNutrition(JSON.parse(JSON.stringify({ foods })));
  assert.equal(read.total, 0, 'nothing refused');
  assert.equal(read.data.foods.length, foods.length, 'every food kept');
  assert.equal(read.data.foods[0].copiedFrom, null, 'null kept');
  assert.ok(read.data.foods.slice(1).every(food => !('copiedFrom' in food)), 'a bad one dropped');
  // An older backup (no copiedFrom at all) restores as before.
  assert.equal(N.readNutrition({ foods: [banana] }).total, 0);
});

test('a database food you change in My foods becomes yours; the original shows in search again (review 1, Must 1)', () => {
  const stored = { ...banana, id: 'saved-banana' };
  const frozen = deepFreeze(JSON.parse(JSON.stringify(stored)));
  // The form's new numbers: 500 kcal.
  const changed = N.editedFood(frozen, { ...frozen, nutrients: { ...frozen.nutrients, kcal: 500 }, updatedAt: NOW });
  assert.deepEqual([changed.source, changed.usdaId, changed.copiedFrom, changed.id], ['own', undefined, { source: 'usda', id: banana.usdaId }, 'saved-banana']);
  assert.equal('usdaId' in changed, false);
  assert.equal(N.checkFoodRecord(changed), true);
  // The untouched USDA banana is in the generic list again, and yours says it is your copy.
  const found = L.search({ query: 'banana', foods: [changed], usda });
  assert.ok(found.generic.some(r => r.name === 'Bananas, raw'), 'the original is listed again');
  assert.ok(!L.search({ query: 'banana', foods: [stored], usda }).generic.some(r => r.name === 'Bananas, raw'), 'while unchanged, yours stands for it, as before');
  // A name or a serving changed: still the database's food.
  assert.deepEqual(N.editedFood(frozen, { ...frozen, name: 'Banana' }).usdaId, banana.usdaId);
  assert.equal(N.editedFood(frozen, { ...frozen, servings: [...frozen.servings, { label: '1 bowl', size: 300 }] }).source, 'usda');
  // Open Food Facts: the barcode stays (a scan still opens yours), the tag goes.
  const offChanged = N.editedFood(offBar, { ...offBar, nutrients: { ...offBar.nutrients, protein: 30 } });
  assert.deepEqual([offChanged.source, offChanged.barcode, offChanged.copiedFrom], ['own', offBar.barcode, { source: 'off', id: offBar.barcode }]);
  // Your own food: as it was.
  assert.equal(N.editedFood(rice, { ...rice, nutrients: { ...rice.nutrients, kcal: 1 } }).copiedFrom, undefined);
  // The older app reads the changed food.
  for (const [label, old] of olds) assert.equal(old.readNutrition({ foods: [changed, offChanged] }).total, 0, label);
});

test('Save as my food: what you type is read with plain errors', () => {
  assert.deepEqual(N.readOwnCopy({ name: '  My   banana ', label: '1 medium', size: '100' }, 'g'), { ok: true, name: 'My banana', serving: { label: '1 medium', size: 100 } });
  assert.deepEqual(N.readOwnCopy({ name: '', label: '', size: '0' }, 'g').errors, { name: 'Give your food a name.', label: 'Name your amount, like 1 medium.', size: 'Use a number above 0.' });
  assert.equal(N.readOwnCopy({ name: 'x', label: '1 tub', size: '6000' }, 'g').errors.size, 'That is more than 5,000 g.');
  assert.equal(N.readOwnCopy({ name: 'x'.repeat(121), label: 'a', size: '1' }, 'g').errors.name, 'Keep it under 120 characters.');
  assert.deepEqual(N.readOwnCopy({ name: 'Slice' }, 'serving'), { ok: true, name: 'Slice', serving: null }, 'a per-serving food asks for its name only');
  assert.equal(N.readOwnCopy({ name: 'x', label: '1 glass', size: '1,5' }, 'ml').serving.size, 1.5, 'a decimal comma');
});

// ---------- editing a logged entry ----------
test('editing a logged entry\'s amount and unit: a banana logged as 1 medium, changed to 100 g, then to 3.5 oz', () => {
  const entry = N.makeEntry({ food: banana, amount: 1, unit: 'serving', servingIndex: 0, day: DAY, slot: 'breakfast', id: 'b1', now: NOW });
  assert.deepEqual([entry.kcal, N.amountText(entry)], [105, '1 × 1 medium (118 g)']);
  const choices = N.entryUnits(entry, banana);
  assert.deepEqual(choices.slice(0, 2).map(c => c.label), ['1 medium', '1 cup, mashed']);
  assert.ok(['g', 'oz', 'lb'].every(key => choices.some(c => c.key === key)));
  const grams = N.reamount(entry, 100, 'g', NOW);
  assert.deepEqual([grams.amount, grams.unit, grams.kcal, N.amountText(grams)], [100, 'g', 89, '100 g']);
  const stored = N.storedAmount(choices.find(c => c.key === 'oz'), 3.5, 'g');
  const ounces = N.reamount(grams, stored.amount, stored.unit, NOW, { shown: stored.shown });
  assert.deepEqual([ounces.amount, N.amountText(ounces), ounces.kcal], [99.2, '3.5 oz (99.2 g)', 88]);
  assert.deepEqual(N.entryStart(ounces, N.entryUnits(ounces, banana)).choice.key, 'oz', 'it opens on oz next time');
  assert.equal(N.checkEntry(ounces), true);
  assert.equal(entry.amount, 1, 'the entry it came from is not changed');
  // The older app reads the edited entry and shows its grams.
  for (const [label, old] of olds) {
    assert.equal(old.checkEntry(ounces), true, label);
    assert.equal(old.readNutrition({ entries: [ounces] }).total, 0, label);
  }
});

// ---------- the older app and the new records ----------
for (const [label, old] of olds) {
  test(`${label}, frozen: reads, restores, logs and edits your copy of a food; what it writes is read here`, () => {
    const copy = N.ownCopy(banana, { id: 'my-banana', now: NOW, name: 'My banana', serving: { label: '1 medium', size: 100 } });
    const entry = N.makeEntry({ food: copy, amount: 1, unit: 'serving', servingIndex: 0, day: DAY, slot: 'breakfast', id: 'e1', now: NOW });
    const ozEntry = N.makeEntry({ food: copy, ...N.storedAmount(choice(copy, 'oz'), 3.5, 'g'), day: DAY, slot: 'lunch', id: 'e2', now: NOW });
    // Shown and restored by the older app, copiedFrom carried through untouched.
    assert.equal(old.checkFood(copy), true);
    if (old.checkFoodRecord) assert.equal(old.checkFoodRecord(copy), true);
    for (const e of [entry, ozEntry]) assert.equal(old.checkEntry(e), true);
    const file = old.readNutrition(JSON.parse(JSON.stringify({ foods: [copy, banana], entries: [entry, ozEntry] })));
    assert.equal(file.total, 0, 'nothing refused');
    assert.deepEqual(file.data.foods.find(f => f.id === 'my-banana').copiedFrom, copy.copiedFrom);
    assert.deepEqual(old.sumTotals([entry, ozEntry]), N.sumTotals([entry, ozEntry]), 'the same totals');
    // It logs the copy: its first serving is yours, 100 g.
    assert.deepEqual(old.startAmount(copy), { amount: 1, unit: 'serving', servingIndex: 0 });
    const oldEntry = old.makeEntry({ food: copy, amount: 1, unit: 'serving', day: DAY, slot: 'dinner', id: 'o1', now: NOW });
    assert.equal(oldEntry.kcal, 89);
    // What it writes back: the food after it logs it (its usedFood spreads the record, so copiedFrom stays), its entry
    // and its edit of ours, all read here.
    const usedThere = old.usedFood(copy, { amount: 1, unit: 'serving', servingIndex: 0 }, NOW);
    assert.deepEqual(usedThere.copiedFrom, copy.copiedFrom);
    assert.equal(N.checkFoodRecord(usedThere), true);
    const editedThere = old.reamount(ozEntry, 50, 'g', NOW);
    for (const e of [oldEntry, editedThere]) assert.equal(N.checkEntry(e), true);
    assert.equal(N.amountText(editedThere), '50 g', 'its stale oz note is not shown');
    const back = N.readNutrition(JSON.parse(JSON.stringify({ foods: [usedThere], entries: [oldEntry, editedThere] })));
    assert.equal(back.total, 0);
    assert.deepEqual(N.startUnit(back.data.foods[0]).choice.label, '1 medium');
    // A backup merged here keeps the copy and its source.
    const plan = N.mergePlan({ foods: [], meals: [], entries: [], targets: [], measurements: [], deleted: [], settings: {} }, back.data);
    assert.deepEqual(plan.foods.map(f => f.copiedFrom), [copy.copiedFrom]);
  });
}

// ---------- a meal's totals ----------
test('a meal\'s totals: kcal, protein, carbs and fat, its share of the day, net carbs on a Keto day, and the words', () => {
  const egg = record({ id: 'egg', name: 'Egg', base: 'g', nutrients: { kcal: 143, protein: 12.6, carbs: 0.7, fat: 9.5 }, servings: [{ label: '1 large', size: 50 }] });
  const e = (food, amount, unit, slot, id) => N.makeEntry({ food, amount, unit, day: DAY, slot, id, now: NOW });
  const breakfast = [e(egg, 2, 'serving', 'breakfast', 'a'), e(banana, 1, 'serving', 'breakfast', 'b')];
  const lunch = [e(rice, 200, 'g', 'lunch', 'c'), e(offBar, 1, 'serving', 'lunch', 'd')];
  const day = [...breakfast, ...lunch];
  const t = N.slotTotals(breakfast, day, null);
  assert.deepEqual([t.kcal, t.protein, t.carbs, t.fat], [248, 13.9, 27.6, 9.9]);
  assert.deepEqual([t.kcal, t.protein, t.carbs, t.fat], Object.values(N.sumTotals(breakfast)), 'the sums of the rows shown');
  const all = N.sumTotals(day).kcal;
  assert.equal(t.share, Math.round(248 / all * 100));
  assert.equal(t.kcalText, '248 kcal');
  assert.equal(t.macroText, 'P 13.9 g · C 27.6 g · F 9.9 g');
  assert.equal(t.shareText, `${t.share} % of the day`);
  assert.match(t.label, /^248 kcal, \d+ percent of the day's calories; protein 13\.9 grams, carbs 27\.6 grams, fat 9\.9 grams$/);
  // The meals add up to the day.
  const parts = N.slots.map(slot => N.slotTotals(day.filter(x => x.slot === slot), day, null));
  assert.equal(parts.reduce((sum, p) => sum + p.kcal, 0), all);
  assert.deepEqual(N.slotTotals([], day, null).share, null, 'an empty meal has no share');
  // The reference (review 1, S1): with a calorie target, the share of the target, the same all day.
  const target = { kcal: 2300, protein: 150, carbs: 250, fat: 70 };
  const withTarget = N.slotTotals(breakfast, day, target);
  assert.deepEqual([withTarget.share, withTarget.of, withTarget.shareText], [Math.round(248 / 2300 * 100), 'target', '11 % of target']);
  assert.match(withTarget.label, /^248 kcal, 11 percent of your calorie target;/);
  assert.equal(N.slotTotals(breakfast, breakfast, target).shareText, '11 % of target', 'the first meal of the day is not 100 %');
  // With no target: the share of what was eaten, only once two or more meals have food.
  assert.equal(N.slotTotals(breakfast, breakfast, null).shareText, null, 'one meal alone: no percent');
  // Keto: the carbs line is net carbs, as the day's line counts them; the bar's fibre comes off.
  const keto = { kcal: 2000, protein: 150, carbs: 30, fat: 140, style: 'keto' };
  const k = N.slotTotals(lunch, day, keto);
  assert.equal(k.net, true);
  assert.equal(k.carbs, N.netCarbsTotal(lunch));
  assert.ok(k.carbs < N.sumTotals(lunch).carbs);
  assert.match(k.macroText, /Net C /);
  assert.match(k.label, /net carbs/);
  // Balanced: plain carbs.
  assert.equal(N.slotTotals(lunch, day, { kcal: 2000, protein: 150, carbs: 200, fat: 60 }).net, false);
  // Fits at 320 px: short enough for one line beside the name in 12 px type.
  assert.ok(N.slotTotals(day, day, null).macroText.length <= 34, N.slotTotals(day, day, null).macroText);
});

test('the small win (P2): protein target reached, only on the food that reaches it', () => {
  const egg = record({ id: 'egg', name: 'Egg', base: 'g', nutrients: { kcal: 143, protein: 12.6, carbs: 0.7, fat: 9.5 }, servings: [{ label: '1 large', size: 50 }] });
  const e = (amount, id) => N.makeEntry({ food: egg, amount, unit: 'g', day: DAY, slot: 'lunch', id, now: NOW });
  const target = { kcal: 2000, protein: 50, carbs: 200, fat: 60 };
  const before = [e(300, 'a')]; // 37.8 g
  const after = [...before, e(100, 'b')]; // 50.4 g
  assert.equal(N.winCrossed(before, after, target), true);
  assert.equal(N.winCrossed(after, [...after, e(10, 'c')], target), false, 'already over: not again');
  assert.equal(N.winCrossed(before, [...before, e(10, 'c')], target), false, 'not there yet');
  assert.equal(N.winCrossed(before, after, null), false, 'no targets');
  assert.equal(N.winCrossed(before, after, { kcal: 2000, protein: 0, carbs: 200, fat: 60 }), false, 'a 0 g target is no win');
});

// ---------- the food search forgives spelling ----------
test('one typo a word: a letter changed, added, left out or two swapped; never two', () => {
  const yes = [['brest', 'breast'], ['chcken', 'chicken'], ['banaan', 'banana'], ['bananna', 'banana'], ['yogrut', 'yogurt'], ['salmn', 'salmon'], ['spinach', 'spinash']];
  for (const [a, b] of yes) { assert.equal(L.oneEdit(a, b), true, `${a} ${b}`); assert.equal(L.oneEdit(b, a), true, `${b} ${a}`); }
  for (const [a, b] of [['brest', 'brest'], ['brst', 'breast'], ['chkn', 'chicken'], ['rice', 'mice cream'], ['abcd', 'badc']]) assert.equal(L.oneEdit(a, b), false, `${a} ${b}`);
});

test('"chiken brest" and "chcken brest" find chicken breast; exact and prefix matches still rank first', () => {
  const first = query => L.search({ query, usda }).generic[0]?.name ?? null;
  const want = 'Chicken, broilers or fryers, breast, meat only, cooked, roasted';
  for (const query of ['chiken brest', 'chcken brest', 'chicken brest', 'chicken breast']) assert.equal(first(query), want, query);
  assert.equal(first('banaan'), 'Bananas, raw');
  assert.equal(first('brocolli'), 'Broccoli, raw');
  assert.match(first('salmn'), /salmon/i);
  // Exact and prefix first: every food with "cola" in it comes before any found by a typo ("coal", "cold").
  const cola = L.search({ query: 'cola', usda }).generic.map(r => r.words);
  const firstTypo = cola.findIndex(words => !words.some(w => w.startsWith('cola') || w.includes('cola')));
  assert.ok(firstTypo === -1 || cola.slice(firstTypo).every(words => !words.some(w => w.includes('cola'))), 'no exact match after a typo match');
  // The tier is part of the score: a strict match never loses to a typo match.
  const info = (name, query) => L.matchInfo(L.wordsOf(name), L.queryOf(query), { fuzzy: true });
  assert.equal(info('Milk, whole', 'milk').typo, false);
  assert.equal(info('Chicken, breast', 'chicken brest').typo, true);
  assert.equal(info('Chicken, breast', 'chicken bxxst'), null, 'two typos in a word: no match');
  assert.equal(info('Egg, whole', 'eqg'), null, 'short words need their letters: no typo under 4');
  assert.equal(info('Rice, white', 'ricw').typo, true, 'from 4 letters');
  assert.equal(L.matchInfo(L.wordsOf('Chicken, breast'), L.queryOf('chicken brest')), null, 'and only when asked (the strict matchScore is unchanged)');
  // Your own foods forgive too, after the ones that match exactly.
  const mine = [record({ id: 'a', name: 'Protein shake', base: 'ml', nutrients: { kcal: 60, protein: 10, carbs: 3, fat: 1 }, servings: [] }),
    record({ id: 'b', name: 'Protien bar', base: 'g', nutrients: { kcal: 380, protein: 30, carbs: 40, fat: 9 }, servings: [] })];
  assert.deepEqual(L.search({ query: 'protein', foods: mine, usda: null }).mine.map(f => f.id), ['a', 'b'], 'your misspelt food is still found, after the exact one');
  // Review 2, S1: none of yours without a typo and a generic food matches: your near-misses are not shown.
  const salsa = record({ id: 's', name: 'Mild salsa', base: 'g', nutrients: { kcal: 30, protein: 1, carbs: 6, fat: 0 }, servings: [] });
  const milk = L.search({ query: 'milk', foods: [salsa], usda });
  assert.deepEqual(milk.mine, [], '"milk" never leads with your Mild salsa');
  assert.match(milk.generic[0].name, /^Milk/);
  assert.deepEqual(L.search({ query: 'mild', foods: [salsa], usda }).mine.map(f => f.id), ['s'], 'your food matched without a typo still leads');
  // Review 2, S2: the same first letter, and no 3-letter stems: "oats" never finds Fats, "peas" never Teas.
  assert.equal(info('Fats, animal', 'oats'), null);
  assert.equal(info('Teas, herb', 'peas'), null);
  assert.equal(info('Cuts, round', 'nuts'), null);
  assert.equal(info('Honey', 'hony').typo, true, 'a letter left out is still forgiven');
  assert.ok(!L.search({ query: 'oats', usda }).generic.some(r => /^Fats\b/.test(r.name)));
  // Your copy comes above the food it was copied from (review 1, Could 3).
  const savedBanana = { ...banana, id: 'saved', useCount: 9, lastUsedAt: NOW };
  const myBanana = N.ownCopy(savedBanana, { id: 'copy', now: NOW, name: 'My banana', serving: { label: '1 banana', size: 100 } });
  assert.deepEqual(L.search({ query: 'banana', foods: [savedBanana, myBanana], usda, nowMs: Date.parse(NOW) }).mine.map(f => f.id), ['copy', 'saved']);
});

test('the search stays fast: the first search (reading the list) and later ones', () => {
  const text = fs.readFileSync(path.join(root, L.settings.dataFile), 'utf8');
  const t0 = process.hrtime.bigint();
  const data = L.readData(JSON.parse(text));
  L.search({ query: 'chiken brest', usda: data });
  const firstMs = Number(process.hrtime.bigint() - t0) / 1e6;
  const t1 = process.hrtime.bigint();
  const queries = ['chiken brest', 'banaan', 'eggs', 'greek yogurt', 'oatmel', 'cola', 'brocolli', 'salmn', 'rice', 'water'];
  for (const query of queries) L.search({ query, usda: data });
  const laterMs = Number(process.hrtime.bigint() - t1) / 1e6 / queries.length;
  console.log(`  food search: first ${firstMs.toFixed(0)} ms (reading the list too), later ${laterMs.toFixed(1)} ms a search`);
  assert.ok(firstMs < 400, `first ${firstMs} ms`);
  assert.ok(laterMs < 50, `later ${laterMs} ms`);
});

// ---------- shorter serving names ----------
test('USDA\'s long serving names are shortened: the inches go, the weight is shown beside it; volumes and duplicates are kept', () => {
  assert.equal(L.shortLabel('1 medium (7" to 7-7/8" long)'), '1 medium');
  assert.equal(L.shortLabel('1 slice (average weight of 1 slice)'), '1 slice');
  assert.equal(L.shortLabel('1 cup (8 fl oz)'), '1 cup (8 fl oz)', 'a size in fl oz stays');
  assert.equal(L.shortLabel('1 oz (about 23 almonds)'), '1 oz (about 23 almonds)');
  assert.equal(L.shortLabel('1 spear, medium (5-1/4" to 7" long)'), '1 spear, medium');
  // A volume whose bracket made it not plain keeps it, so the cups worked out from it are unchanged.
  assert.deepEqual(L.shortServings([{ label: '1 cup (1/2" cubes)', size: 150 }]), [{ label: '1 cup (1/2" cubes)', size: 150 }]);
  // Two that would read the same keep their long names.
  assert.deepEqual(L.shortServings([{ label: '1 medium', size: 118 }, { label: '1 medium (8" long)', size: 130 }]).map(s => s.label), ['1 medium', '1 medium (8" long)']);
  // Review 2, S3: two that shorten to one name both keep their full names, in either order.
  const pancakes = [{ label: '1 pancake (4" dia)', size: 38 }, { label: '1 pancake (6" dia)', size: 77 }];
  assert.deepEqual(L.shortServings(pancakes).map(s => s.label), pancakes.map(s => s.label));
  assert.deepEqual(L.shortServings([...pancakes].reverse()).map(s => s.label), [...pancakes].reverse().map(s => s.label));
  assert.deepEqual(L.shortServings([{ label: '1 fruit (2" dia)', size: 58 }, { label: '1 cup', size: 200 }]).map(s => s.label), ['1 fruit', '1 cup'], 'a unique one is shortened');
  // On the whole list, no food has two servings whose names say the same.
  for (const r of usda.foods) {
    const names = r.servings.map(s => s.label.toLowerCase());
    assert.equal(new Set(names).size, names.length, r.name);
    for (const [i, s] of r.servings.entries()) {
      const short = L.shortLabel(row8(r.id)[i]?.[0] ?? s.label);
      if (s.label !== (row8(r.id)[i]?.[0] ?? s.label)) assert.equal(r.servings.filter((o, j) => j !== i && L.shortLabel(row8(r.id)[j][0]).toLowerCase() === short.toLowerCase()).length, 0, `${r.name}: ${s.label}`);
    }
  }
  // On the whole list: every food's units and weight per cup are the same as with the long names.
  let shortened = 0;
  for (const row of usdaFile.foods) {
    const longFood = { base: 'g', servings: row[8].filter(p => p[1] > 0 && p[1] <= 5000).map(([label, size]) => ({ label, size })) };
    const shortFood = { base: 'g', servings: L.shortServings(longFood.servings) };
    assert.equal(N.densityOf(shortFood), N.densityOf(longFood), row[1]);
    assert.deepEqual(N.foodUnits(shortFood).map(c => c.kind === 'serving' ? c.size : c.key), N.foodUnits(longFood).map(c => c.kind === 'serving' ? c.size : c.key), row[1]);
    shortened += shortFood.servings.filter((s, i) => s.label !== longFood.servings[i].label).length;
  }
  assert.ok(shortened > 300, `${shortened} names shortened`);
  assert.ok(!usda.foods.some(r => r.servings.some(s => /\(\s*[\d\-\/ ]+" (to [\d\-\/ ]+" )?long\s*\)/.test(s.label))), 'no "(7" to 7-7/8" long)" left as the app reads it');
  // The build script writes the same names, and the IDs and the file on phones are unchanged (no new build).
  assert.deepEqual(build.portionsOf({ foodPortions: [{ amount: 1, modifier: 'medium (7" to 7-7/8" long)', gramWeight: 118, sequenceNumber: 1, measureUnit: { name: 'undetermined' } }] }, 89, 'Test')[0], ['1 medium', 118]);
  assert.equal(L.settings.dataHash, build.hashOf(fs.readFileSync(path.join(root, L.settings.dataFile), 'utf8')));
  assert.ok(usda.foods.every(r => /^\d+$/.test(r.id)));
});

// ---------- the page ----------
test('nutrition.html has the Content Security Policy and the theme colour; the page code has the focus return and the guard', () => {
  const page = fs.readFileSync(path.join(root, 'nutrition.html'), 'utf8');
  const head = page.slice(0, page.indexOf('</head>'));
  const csp = head.match(/<meta http-equiv="Content-Security-Policy" content="([^"]+)">/);
  assert.ok(csp, 'the CSP line');
  assert.equal(csp[1], "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data: blob:; font-src 'self'; connect-src 'self' https://world.openfoodfacts.org; media-src 'self' blob:; worker-src 'self' blob:; object-src 'none'; base-uri 'self'; form-action 'self'");
  assert.ok(head.indexOf('Content-Security-Policy') < head.indexOf('<script'), 'before any script');
  assert.match(head, /<meta name="theme-color" content="#121314">/);
  const css = fs.readFileSync(path.join(root, 'styles.css'), 'utf8');
  assert.match(css, /--bg: #121314;/, 'the page background');
  assert.ok(!/\sstyle="/.test(page), 'no inline style attributes');
  assert.ok(!/<script>[^<]/.test(page), 'no inline scripts');
  const js = fs.readFileSync(path.join(root, 'nutrition.js'), 'utf8');
  assert.match(js, /sheetOpener = openerNow\(\);/, 'every sheet remembers its opener');
  assert.match(js, /menu\.addEventListener\('close', \(\) => \{\n\s+setTimeout/, 'the menu gives focus back');
  // Style attributes from markup would break under the policy (n-csp.cjs checks the page in a browser): none in h() calls.
  assert.ok(!/h\('[a-z]+', \{[^}]*\bstyle: `/.test(js), 'no style attribute set through h()');
});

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
  console.log(`PASS: food editing, ${passed.length} tests.`);
})();
