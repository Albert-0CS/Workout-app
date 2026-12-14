// Builds the app's generic food list (data/usda-foods-<version>.json) from USDA FoodData Central's bulk download.
// Source: https://fdc.nal.usda.gov/download-datasets (public domain, CC0 1.0). Two datasets, both "JSON" downloads:
//   SR Legacy (FoodData_Central_sr_legacy_food_json_2018-04.zip, the classic generic foods with household portions)
//   Foundation Foods (FoodData_Central_foundation_food_json_2026-10-29.zip, newer lab data on fewer foods)
// Run: node tools/build-usda-foods.cjs <sr_legacy.json> <foundation.json>
// Writes data/usda-foods-<foundation version>.json; the version is also named in nutrition-local.js (settings.dataFile)
// and service-worker.js (foodDataFiles); tools/test-food-units.cjs checks the three agree.
// One record per line, numbers per 100 g, so the file stays small, diffs well and gzips well (about 4:1).
// The pure part (buildFoods) is tested on a small fixture in tools/fixtures/usda (tools/test-food-units.cjs).
'use strict';
const fs = require('node:fs');
const path = require('node:path');

const settings = {
  srVersion: '2018-04',
  foundationVersion: '2026-10-29',
  // This app's build of the list from those versions; raise it for any change to the file (review 2, S4).
  build: 2,
  builtOn: '2026-12-08',
  portionsMost: 6,          // household portions kept per food (the default first)
  nameLength: 120,          // as nutritionData.settings.nameLength
  servingMost: 5000,        // as nutritionData.settings.servingSize
  // Left out: foods for infants (not what this app logs).
  skipCategories: ['Baby Foods'],
};

// Foods most people mean when they type a common word, so "eggs" shows whole eggs before egg powder. Exact SR Legacy or
// Foundation names (any that are missing are named when the script runs). The common rank in the file: 1000 minus the
// place in this list for these (so among equal matches the earlier one comes first: raw egg before fried); 1: a food with
// a household portion (a piece, a cup); 0: the rest, and restaurant and fast foods.
const commonNames = [
  'Egg, whole, raw, fresh', 'Egg, whole, cooked, hard-boiled', 'Egg, whole, cooked, fried', 'Egg, whole, cooked, scrambled', 'Egg, whole, cooked, poached',
  'Egg, whole, cooked, omelet', 'Egg, white, raw, fresh',
  'Beverages, water, tap, drinking', 'Beverages, carbonated, cola, regular', 'Cream, fluid, heavy whipping',
  'Chicken, broilers or fryers, breast, meat only, cooked, roasted', 'Chicken, broiler or fryers, breast, skinless, boneless, meat only, raw',
  'Chicken, broilers or fryers, thigh, meat only, cooked, roasted', 'Chicken, broilers or fryers, drumstick, meat only, cooked, fried',
  'Rice, white, long-grain, regular, enriched, cooked', 'Rice, brown, long-grain, cooked',
  'Oats, whole grain, rolled, old fashioned', 'Cereals, oats, regular and quick, unenriched, cooked with water (includes boiling and microwaving), without salt', 'Cereals, oats, regular and quick, not fortified, dry',
  'Beef, top sirloin, steak, separable lean and fat, trimmed to 1/8" fat, all grades, cooked, broiled', 'Ham, sliced, regular (approximately 11% fat)',
  'Fast foods, hamburger; single, regular patty; with condiments',
  'Bananas, raw', 'Apples, raw, with skin', 'Oranges, raw, all commercial varieties', 'Strawberries, raw', 'Blueberries, raw', 'Grapes, red or green (European type, such as Thompson seedless), raw',
  'Avocados, raw, all commercial varieties', 'Pears, raw', 'Pineapple, raw, all varieties', 'Mangos, raw', 'Watermelon, raw', 'Peaches, yellow, raw', 'Raspberries, raw', 'Kiwifruit, green, raw', 'Lemons, raw, without peel',
  'Milk, whole, 3.25% milkfat, with added vitamin D', 'Milk, reduced fat, fluid, 2% milkfat, with added vitamin A and vitamin D', 'Milk, lowfat, fluid, 1% milkfat, with added vitamin A and vitamin D',
  'Milk, nonfat, fluid, with added vitamin A and vitamin D (fat free or skim)',
  'Yogurt, Greek, plain, nonfat', 'Yogurt, Greek, plain, whole milk', 'Yogurt, plain, whole milk', 'Yogurt, plain, low fat',
  'Cheese, cheddar', 'Cheese, mozzarella, whole milk', 'Cheese, cottage, lowfat, 2% milkfat', 'Cheese, parmesan, grated', 'Cheese, feta', 'Cheese, cream',
  'Butter, salted', 'Butter, without salt', 'Oil, olive, salad or cooking', 'Oil, canola', 'Oil, coconut',
  'Bread, whole-wheat, commercially prepared', 'Bread, white, commercially prepared (includes soft bread crumbs)', 'Bagels, plain, enriched, with calcium propionate (includes onion, poppy, sesame)',
  'Pasta, cooked, enriched, without added salt', 'Pasta, dry, enriched', 'Quinoa, cooked', 'Couscous, cooked',
  'Potatoes, baked, flesh and skin, without salt', 'Potatoes, boiled, cooked in skin, flesh, without salt', 'Sweet potato, cooked, baked in skin, flesh, without salt',
  'Broccoli, raw', 'Broccoli, cooked, boiled, drained, without salt', 'Spinach, raw', 'Carrots, raw', 'Tomatoes, red, ripe, raw, year round average', 'Cucumber, with peel, raw',
  'Lettuce, cos or romaine, raw', 'Onions, raw', 'Peppers, sweet, red, raw', 'Peppers, sweet, green, raw', 'Cauliflower, raw', 'Corn, sweet, yellow, raw', 'Peas, green, raw', 'Kale, raw', 'Mushrooms, white, raw',
  'Squash, summer, zucchini, includes skin, raw', 'Garlic, raw', 'Celery, raw', 'Asparagus, raw', 'Beans, snap, green, raw',
  'Beef, ground, 85% lean meat / 15% fat, patty, cooked, broiled', 'Beef, ground, 90% lean meat / 10% fat, raw', 'Beef, ground, 80% lean meat / 20% fat, raw', 'Beef, ground, 93% lean meat / 7% fat, raw',
  'Pork, fresh, loin, tenderloin, separable lean only, cooked, roasted', 'Pork, cured, bacon, pre-sliced, cooked, pan-fried',
  'Turkey, whole, breast, meat only, cooked, roasted', 'Fish, salmon, Atlantic, farmed, cooked, dry heat', 'Fish, salmon, Atlantic, farmed, raw', 'Fish, tuna, light, canned in water, drained solids',
  'Fish, cod, Atlantic, cooked, dry heat', 'Fish, tilapia, cooked, dry heat', 'Crustaceans, shrimp, cooked', 'Crustaceans, shrimp, raw',
  'Beans, black, mature seeds, cooked, boiled, without salt', 'Chickpeas (garbanzo beans, bengal gram), mature seeds, cooked, boiled, without salt',
  'Lentils, mature seeds, cooked, boiled, without salt', 'Beans, kidney, all types, mature seeds, cooked, boiled, without salt', 'Tofu, firm, prepared with calcium sulfate and magnesium chloride (nigari)',
  'Nuts, almonds', 'Nuts, walnuts, English', 'Nuts, cashew nuts, raw', 'Peanuts, all types, raw', 'Peanut butter, smooth style, without salt', 'Seeds, chia seeds, dried', 'Seeds, sunflower seed kernels, dried',
  'Honey', 'Sugars, granulated', 'Syrups, maple', 'Hummus, commercial', 'Salad dressing, mayonnaise, regular',
  'Orange juice, raw', 'Beverages, coffee, brewed, prepared with tap water', 'Beverages, tea, black, brewed, prepared with tap water',
  'Tortillas, ready-to-bake or -fry, flour, refrigerated', 'Tortillas, ready-to-bake or -fry, corn', 'Snacks, popcorn, air-popped', 'Chocolate, dark, 70-85% cacao solids',
  'Beverages, almond milk, unsweetened, shelf stable', 'Soymilk, original and vanilla, unfortified',
];
const lowCategories = ['Restaurant Foods', 'Fast Foods', 'American Indian/Alaska Native Foods'];

// The default portion of a common food, picked by hand (review 1, S5): a portion's own label, or [label, grams] for a
// serving USDA does not list (3 oz of cooked meat or fish and 1 oz of cheese or nuts are the US label's reference amounts).
const threeOz = ['3 oz', 85];
const oneOz = ['1 oz', 28.4];
const handDefaults = {
  'Chicken, broilers or fryers, breast, meat only, cooked, roasted': threeOz,
  'Chicken, broiler or fryers, breast, skinless, boneless, meat only, raw': ['4 oz', 113],
  'Chicken, broilers or fryers, thigh, meat only, cooked, roasted': threeOz,
  'Turkey, whole, breast, meat only, cooked, roasted': threeOz,
  'Fish, salmon, Atlantic, farmed, cooked, dry heat': threeOz,
  'Fish, salmon, Atlantic, farmed, raw': ['4 oz', 113],
  'Fish, cod, Atlantic, cooked, dry heat': threeOz,
  'Fish, tilapia, cooked, dry heat': threeOz,
  'Crustaceans, shrimp, cooked': threeOz,
  'Crustaceans, shrimp, raw': ['4 oz', 113],
  'Pork, fresh, loin, tenderloin, separable lean only, cooked, roasted': threeOz,
  'Beef, top sirloin, steak, separable lean and fat, trimmed to 1/8" fat, all grades, cooked, broiled': threeOz,
  'Beef, ground, 85% lean meat / 15% fat, patty, cooked, broiled': threeOz,
  'Beef, ground, 90% lean meat / 10% fat, raw': ['4 oz', 113],
  'Beef, ground, 80% lean meat / 20% fat, raw': ['4 oz', 113],
  'Beef, ground, 93% lean meat / 7% fat, raw': ['4 oz', 113],
  'Cheese, cheddar': '1 slice (1 oz)',
  'Cheese, mozzarella, whole milk': oneOz,
  'Cheese, feta': oneOz,
  'Cheese, cream': '1 tbsp',
  'Nuts, almonds': ['1 oz (about 23 almonds)', 28.4],
  'Nuts, walnuts, English': oneOz,
  'Nuts, cashew nuts, raw': oneOz,
  'Peanuts, all types, raw': oneOz,
  'Seeds, sunflower seed kernels, dried': ['1/4 cup', 35],
  'Broccoli, raw': '1 cup chopped',
  'Spinach, raw': '1 cup',
  'Watermelon, raw': '1 cup, diced',
  'Beverages, coffee, brewed, prepared with tap water': '1 cup (8 fl oz)',
  'Beverages, tea, black, brewed, prepared with tap water': '1 cup (8 fl oz)',
  'Beverages, water, tap, drinking': '1 serving 8 fl oz',
  'Beverages, carbonated, cola, regular': '1 can or bottle (12 fl oz)',
  'Orange juice, raw': '1 cup',
  'Tortillas, ready-to-bake or -fry, corn': '1 tortilla',
  'Tofu, firm, prepared with calcium sulfate and magnesium chloride (nigari)': ['3 oz', 85],
  'Butter, salted': '1 tbsp',
  'Butter, without salt': '1 tbsp',
  'Cream, fluid, heavy whipping': '1 tbsp',
  'Cheese, cottage, lowfat, 2% milkfat': ['1/2 cup', 113],
  'Salad dressing, mayonnaise, regular': '1 tbsp',
  'Honey': '1 tbsp',
  'Sugars, granulated': '1 tsp',
  'Syrups, maple': '1 tbsp',
  'Chocolate, dark, 70-85% cacao solids': oneOz,
  'Seeds, chia seeds, dried': ['1 tbsp', 12],
  'Apples, raw, with skin': '1 medium (3" dia)',
  'Oranges, raw, all commercial varieties': '1 fruit (2-5/8" dia)',
  'Strawberries, raw': '1 cup, whole',
  'Blueberries, raw': '1 cup',
  'Raspberries, raw': '1 cup',
  'Grapes, red or green (European type, such as Thompson seedless), raw': '1 cup',
  'Pineapple, raw, all varieties': '1 cup, chunks',
  'Mangos, raw': '1 cup pieces',
  'Bread, white, commercially prepared (includes soft bread crumbs)': '1 slice',
  'Potatoes, baked, flesh and skin, without salt': '1 potato medium',
  'Sweet potato, cooked, baked in skin, flesh, without salt': '1 medium (2" dia, 5" long, raw)',
  'Broccoli, cooked, boiled, drained, without salt': '1/2 cup, chopped',
  'Tomatoes, red, ripe, raw, year round average': '1 large whole (3" dia)',
  'Cucumber, with peel, raw': '1/2 cup slices',
  'Lettuce, cos or romaine, raw': '1 cup shredded',
  'Onions, raw': '1 medium (2-1/2" dia)',
  'Peppers, sweet, red, raw': '1 medium (approx 2-3/4" long, 2-1/2 dia.)',
  'Peppers, sweet, green, raw': '1 medium (approx 2-3/4" long, 2-1/2" dia)',
  'Cauliflower, raw': '1 cup chopped (1/2" pieces)',
  'Corn, sweet, yellow, raw': '1 ear, medium (6-3/4" to 7-1/2" long) yields',
  'Mushrooms, white, raw': '1 cup, pieces or slices',
  'Squash, summer, zucchini, includes skin, raw': '1 medium',
  'Celery, raw': '1 stalk, medium (7-1/2" - 8" long)',
  'Beans, snap, green, raw': '1 cup 1/2" pieces',
};
const handDefaultOf = name => Object.entries(handDefaults).find(([key]) => key.toLowerCase() === name.toLowerCase())?.[1];

const clean = n => Number(Number(n).toPrecision(12));
const round0 = n => Math.round(clean(n));
const round1 = n => Math.round(clean(n * 10)) / 10;
const tidy = text => String(text ?? '').replace(/\s+/g, ' ').trim();

// A nutrient's amount per 100 g by its number, or null.
function nutrient(food, ...numbers) {
  for (const number of numbers) {
    const found = (food.foodNutrients || []).find(n => n?.nutrient?.number === number && typeof n.amount === 'number' && Number.isFinite(n.amount));
    if (found) return found.amount;
  }
  return null;
}

// kcal: Energy (208), else Atwater General (957, the factors US labels use: almonds 626, not the specific 584), else
// Atwater Specific (958), else kJ (268) / 4.184. Fibre is 291 only: 17 Foundation foods give it only as "Total dietary
// fiber (AOAC 2011.25)" (293), some of it unusable (raw russet potato 14.9 g), so they keep no fibre (net carbs = carbs).
function kcalOf(food) {
  const kcal = nutrient(food, '208', '957', '958');
  if (kcal !== null) return kcal;
  const kj = nutrient(food, '268');
  return kj === null ? null : kj / 4.184;
}

const unitWords = { tablespoon: 'tbsp', teaspoon: 'tsp', milliliter: 'ml', undetermined: '', each: '', RACC: '' };
const weightOnly = /^(oz|lb|g|kg|ounces?|pounds?|grams?)\b/i;
const volumeWord = /^(cups?|tbsp|tablespoons?|tsp|teaspoons?|fl oz|ml|milliliters?|l|liters?|pints?|quarts?)\b/i;
// A portion's count as people write it: 1, 2, 1/2, 1/3, 1/4, 2/3, 3/4, 1 1/2 (review S6); anything else to 0.01.
const fractions = [[0.25, '1/4'], [1 / 3, '1/3'], [0.5, '1/2'], [2 / 3, '2/3'], [0.75, '3/4']];
function amountText(n) {
  if (round1(n) === round0(n) && Math.abs(n - round0(n)) < 0.001) return String(round0(n));
  const whole = Math.floor(n + 1e-9);
  const part = n - whole;
  const found = fractions.find(([value]) => Math.abs(part - value) < 0.011);
  if (found) return whole ? `${whole} ${found[1]}` : found[1];
  return String(Math.round(clean(n * 100)) / 100);
}

// One household portion as a serving: { label, size, seq, kind: 'piece' | 'volume' | 'serving' | 'other' }, or null for
// a portion that is only a weight ("1 oz", "0.5 lb": the app already offers oz and lb).
function portionOf(portion) {
  const grams = portion?.gramWeight;
  if (typeof grams !== 'number' || !Number.isFinite(grams) || grams <= 0 || grams > settings.servingMost) return null;
  const count = typeof portion.amount === 'number' && portion.amount > 0 ? portion.amount : 1;
  const unitName = tidy(portion.measureUnit?.name);
  if (unitName === 'RACC') return { label: '1 serving', size: round1(grams / count), seq: 99, kind: 'serving' };
  const unit = unitName in unitWords ? unitWords[unitName] : unitName;
  const modifier = tidy(portion.modifier ?? portion.portionDescription);
  let words = tidy([unit, modifier].filter(Boolean).join(' '));
  if (!words || weightOnly.test(words)) return null;
  // "1 serving (1 serving)" says it twice.
  words = words.replace(/^(.+?)\s*\(\s*1 \1\s*\)$/i, '$1').replace(/^serving\s*\(\s*1 serving\s*\)/i, 'serving');
  const label = `${amountText(count)} ${words}`.slice(0, settings.nameLength).trim();
  // "1 unit (yield from 1 lb ready-to-cook chicken)" is a cook's yield, not a portion anyone eats: never the default.
  const kind = /\bNLEA serving\b/i.test(words) ? 'serving' : volumeWord.test(words) ? 'volume' : /\byield\b|^unit\b/i.test(words) ? 'other' : 'piece';
  return { label, size: round1(grams), seq: Number(portion.sequenceNumber) || 50, kind };
}

// Portions that are never the default (review 2, S1): a whole melon, bunch, bird or roast, and anything over 350 g or
// 800 kcal. They stay lower in the list.
const settingsDefault = { mostGrams: 350, mostKcal: 800 };
const neverDefault = /\b(yield|bunch|melon|bird|roast|head|loaf|pie|package|pkg|can|carcass)\b/i;
const usualSize = p => /\b(medium|large)\b/i.test(p.label) && !/\bextra\b/i.test(p.label);
// The portions to keep, the default first: the hand-picked one for a common food (handDefaults); else a piece of a
// sensible size, the first medium or large one in USDA's order, else the first; else the first cup or spoon; else USDA's
// serving (NLEA or RACC); else none, so the app opens on 100 g. Then the rest in USDA's own order. Names are kept once.
function portionsOf(food, kcal = null, name = '') {
  const all = (food.foodPortions || []).map(portionOf).filter(Boolean).sort((a, b) => a.seq - b.seq);
  const seen = new Set();
  const unique = all.filter(p => !seen.has(p.label.toLowerCase()) && seen.add(p.label.toLowerCase()));
  const fits = p => p.size <= settingsDefault.mostGrams && (kcal === null || p.size * kcal / 100 <= settingsDefault.mostKcal) && !neverDefault.test(p.label);
  const hand = handDefaultOf(name);
  let first = null;
  if (Array.isArray(hand)) {
    first = { label: hand[0], size: hand[1], kind: 'piece' };
    unique.unshift(first);
  } else if (typeof hand === 'string') first = unique.find(p => p.label === hand) ?? null;
  if (!first) {
    const pieces = unique.filter(p => p.kind === 'piece' && fits(p));
    first = pieces.find(usualSize) ?? pieces[0] ?? unique.find(p => p.kind === 'volume' && fits(p)) ?? unique.find(p => p.kind === 'serving' && fits(p)) ?? null;
  }
  // No portion fits as a default: the food keeps none (the app's first serving is always its default), so it opens on 100 g.
  if (!first) return [];
  const ordered = [first, ...unique.filter(p => p !== first)];
  // Shorter names (2026-12-09, review suggestion 9): "1 medium (7" to 7-7/8" long)" is written "1 medium"; the app shows
  // the weight beside it. The same rule the app applies when it reads the file (nutrition-local.js, shortServings).
  return require('../nutrition-local.js').shortServings(ordered.slice(0, settings.portionsMost).map(p => ({ label: p.label, size: p.size }))).map(p => [p.label, p.size]);
}

function nameOf(food) {
  const name = tidy(String(food.description ?? '').replace(/\s*\(Includes foods for USDA's Food Distribution Program\)/gi, ''));
  if (name.length <= settings.nameLength) return name;
  const cut = name.slice(0, settings.nameLength);
  return cut.slice(0, cut.lastIndexOf(' ') > 60 ? cut.lastIndexOf(' ') : settings.nameLength).replace(/[,\s]+$/, '');
}

// lists: [{ foods: [...], dataset: 'sr' | 'foundation' }]. Gives { foods: [[id, name, kcal, protein, carbs, fat, fibre,
// common, portions]], missingCommon: [...], skipped }. A food without calories, protein, carbs and fat is left out.
function buildFoods(lists) {
  const byName = new Map();
  let skipped = 0;
  const common = new Map(commonNames.map((name, index) => [name.toLowerCase(), 1000 - index]));
  for (const { foods, dataset } of lists) {
    for (const food of foods) {
      const category = food.foodCategory?.description ?? '';
      if (settings.skipCategories.includes(category)) { skipped++; continue; }
      const name = nameOf(food);
      const kcal = kcalOf(food);
      const protein = nutrient(food, '203');
      const fat = nutrient(food, '204', '298');
      const carbs = nutrient(food, '205', '205.2');
      const fibre = nutrient(food, '291');
      if (!name || [kcal, protein, fat, carbs].some(value => value === null || value < 0) || kcal > 1000 || protein + fat + carbs > 105) { skipped++; continue; }
      const portions = portionsOf(food, kcal, name);
      const rank = common.get(name.toLowerCase()) ?? (lowCategories.includes(category) ? 0 : portions.length ? 1 : 0);
      const record = [Number(food.fdcId), name, round0(kcal), round1(protein), round1(carbs), round1(fat), fibre === null ? null : round1(Math.min(fibre, carbs + 0.05)), rank, portions];
      const key = name.toLowerCase();
      const before = byName.get(key);
      // The same name in both datasets: the one with more household portions, else Foundation (newer).
      if (!before || portions.length > before.record[8].length || (portions.length === before.record[8].length && dataset === 'foundation')) byName.set(key, { record });
    }
  }
  const foods = [...byName.values()].map(item => item.record).sort((a, b) => a[0] - b[0]);
  const names = new Set(foods.map(food => food[1].toLowerCase()));
  return { foods, missingCommon: commonNames.filter(name => !names.has(name.toLowerCase())), skipped };
}

// The file: a header line, then one food a line. Nothing in it depends on the day it is built, so the same inputs give
// the same bytes (its hash is pinned, review 2, S4).
function fileText(foods, { built = settings.builtOn } = {}) {
  const head = {
    source: 'USDA FoodData Central', licence: 'Public domain (CC0 1.0)', url: 'https://fdc.nal.usda.gov/',
    datasets: [{ name: 'SR Legacy', version: settings.srVersion }, { name: 'Foundation Foods', version: settings.foundationVersion }],
    build: settings.build, built, per: '100 g',
    fields: ['fdcId', 'name', 'kcal', 'protein', 'carbs', 'fat', 'fibre', 'common', 'portions'],
  };
  return `{"about":${JSON.stringify(head)},\n"foods":[\n${foods.map(food => JSON.stringify(food)).join(',\n')}\n]}\n`;
}

// A new list is a new file name and a new cache name (review 2, S4): the worker answers the saved copy first and never
// asks again for a name it has. Bump settings.build for any change to the file, with the same USDA versions.
const versionName = () => `${settings.foundationVersion}-${settings.build}`;
const fileName = () => `data/usda-foods-${versionName()}.json`;
const cacheName = () => `food-usda-${versionName()}`;
const hashOf = text => require('node:crypto').createHash('sha256').update(text).digest('hex').slice(0, 16);

// Names the file, its cache and its hash in nutrition-local.js and service-worker.js (the test checks they agree).
function pinFile(root, text) {
  const local = path.join(root, 'nutrition-local.js');
  const worker = path.join(root, 'service-worker.js');
  const swap = (file, pattern, value) => {
    const before = fs.readFileSync(file, 'utf8');
    if (!pattern.test(before)) throw new Error(`${path.basename(file)}: ${pattern} not found`);
    fs.writeFileSync(file, before.replace(pattern, value));
  };
  swap(local, /dataFile: '[^']*'/, `dataFile: '${fileName()}'`);
  swap(local, /dataHash: '[^']*'/, `dataHash: '${hashOf(text)}'`);
  swap(worker, /const foodDataCache = `\$\{cachePrefix\}[^`]*`;/, `const foodDataCache = \`\${cachePrefix}${cacheName()}\`;`);
  swap(worker, /const foodDataFiles = \['[^']*'\];/, `const foodDataFiles = ['${fileName()}'];`);
}

if (require.main === module) {
  const [srPath, foundationPath] = process.argv.slice(2);
  if (!srPath || !foundationPath) {
    console.error('Usage: node tools/build-usda-foods.cjs <sr_legacy.json> <foundation.json>');
    process.exit(1);
  }
  const read = file => JSON.parse(fs.readFileSync(file, 'utf8'));
  const sr = read(srPath).SRLegacyFoods;
  const foundation = read(foundationPath).FoundationFoods;
  const built = buildFoods([{ foods: sr, dataset: 'sr' }, { foods: foundation, dataset: 'foundation' }]);
  const root = path.join(__dirname, '..');
  const out = path.join(root, fileName());
  fs.mkdirSync(path.dirname(out), { recursive: true });
  const text = fileText(built.foods);
  // A file already published under this name never changes: a different list needs a new build number.
  if (fs.existsSync(out) && fs.readFileSync(out, 'utf8') !== text && !process.argv.includes('--replace-unpublished')) {
    console.error(`${fileName()} exists with other contents. Raise settings.build (phones never download a name they have), or pass --replace-unpublished if it was never published.`);
    process.exit(1);
  }
  fs.writeFileSync(out, text);
  pinFile(root, text);
  console.log(`${built.foods.length} foods (${built.skipped} left out) written to ${fileName()}, ${text.length.toLocaleString('en-US')} bytes, hash ${hashOf(text)}.`);
  if (built.missingCommon.length) console.log(`Common names not found: ${built.missingCommon.join(' | ')}`);
  const missingHand = Object.entries(handDefaults).filter(([name, hand]) => typeof hand === 'string' && !built.foods.some(f => f[1].toLowerCase() === name.toLowerCase() && f[8][0]?.[0] === hand)).map(([name]) => name);
  if (missingHand.length) console.log(`Hand defaults not applied: ${missingHand.join(' | ')}`);
}

module.exports = { settings, commonNames, handDefaults, settingsDefault, buildFoods, fileText, portionOf, portionsOf, nameOf, kcalOf, amountText, fileName, cacheName, hashOf };
