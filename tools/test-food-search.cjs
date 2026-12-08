// Tests for the Open Food Facts search (step 2e, D120 to D134): nutrition-online.js (the rate limiter, the addresses, the
// mapper for both response shapes, the barcode rules, the client's errors) and the food rules it brought to
// nutrition-data.js (fibre, net carbs on Keto and Lower carb, the saved food's check). Run: node tools/test-food-search.cjs
// No test reaches the real service: the client is given a fetch that answers from tools/fixtures/open-food-facts.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const O = require(path.join(root, 'nutrition-online.js'));
const N = require(path.join(root, 'nutrition-data.js'));
const H = require(path.join(root, 'nutrition-history.js'));

const fixture = name => JSON.parse(fs.readFileSync(path.join(__dirname, 'fixtures', 'open-food-facts', name), 'utf8'));
const passed = [];
const queue = [];
const test = (name, run) => queue.push([name, run]);
const NOW = '2026-12-05T08:00:00.000Z';

// ---------- the mapper ----------
test('v2 shape, an EU label (Nutella, captured 2026-12-05): per 100 g, rounded, nothing missing, fibre listed apart', () => {
  const m = O.mapProduct(fixture('v2-product-nutella.json').product);
  assert.deepEqual(m, {
    code: '3017620422003', barcode: '3017620422003', name: 'Nutella', brand: 'Ferrero', base: 'g', per: '100',
    nutrients: { kcal: 539, protein: 6.3, carbs: 57.5, fat: 30.9, fibre: 0 }, missing: [], servings: [], fibreInCarbs: false, fibreGuessed: true,
  });
});

test('v2 shape, a US label entered per serving (Cheerios): Open Food Facts\' per-100 g numbers, the 39 g serving, fibre in the carbs', () => {
  const m = O.mapProduct(fixture('v2-product-cheerios.json').product);
  assert.deepEqual(m.nutrients, { kcal: 359, protein: 12.8, carbs: 74.4, fat: 6.4, fibre: 10.3 }, '358.97 kcal rounds to 359; grams to 0.1');
  assert.deepEqual(m.servings, [{ label: '1 serving', size: 39 }, { label: '1 pack', size: 510.3 }], '"39g" as a label reads "1 serving"; the amount step adds the weight; the 18 oz box after it (D180)');
  assert.equal(m.fibreInCarbs, true, 'sold in the United States only: the label counts fibre in the carbs');
  assert.equal(m.barcode, '0016000275287');
  assert.equal(m.base, 'g');
  // Its own serving numbers back the US reading: 140 kcal is 4 x 5 + 4 x (29 - 4) + 2 x 4 + 9 x 2.5 = 150.5 near enough, and
  // 158.5 with fibre counted at 4 kcal. The per-serving entry of the label is exactly what came back per 100 g x 0.39.
  assert.equal(N.round1(m.nutrients.carbs * 0.39), 29);
});

test('v3.6 shape (nutriments empty, values in nutrition.aggregated_set): the same food as the v2 answer', () => {
  const v2 = O.mapProduct(fixture('v2-product-cheerios.json').product);
  const v3 = O.mapProduct(fixture('v36-product-cheerios.json').product);
  assert.deepEqual(fixture('v36-product-cheerios.json').product.nutriments, {}, 'the fixture really has an empty nutriments');
  // The v3.6 answer was captured before product_quantity was asked for (D180), so it has no pack.
  const noPack = { ...v2, servings: v2.servings.filter(serving => serving.label !== '1 pack') };
  assert.deepEqual(v3, noPack);
  assert.deepEqual(O.readProduct(fixture('v36-product-cheerios.json')).product, noPack, 'v3\'s status "success" is found');
});

test('search.pl shape (oat drinks): every product read, drinks in ml from the serving text, fibre guessed only where one rule holds', () => {
  const read = O.readSearch(fixture('search-oat-milk.json'));
  assert.equal(read.count, 1596);
  assert.deepEqual(read.products.map(m => m.base), ['ml', 'ml', 'ml'], 'product_quantity_unit is empty; "1 serving (100 ml)" and "100ml" say ml');
  assert.deepEqual(read.products.map(m => m.servings), [[{ label: '1 serving', size: 100 }], [{ label: '1 serving', size: 100 }], [{ label: '1 serving', size: 100 }]], '"1 serving (100 ml)" keeps no weight in its name: the amount step adds it');
  assert.deepEqual(read.products.map(m => m.fibreInCarbs), [null, false, null], 'Mexico is in neither list; CZ, FR, UK leave fibre out; UK and US together are not guessed');
  assert.deepEqual(read.products[0].nutrients, { kcal: 61, protein: 1.1, carbs: 7.1, fat: 3, fibre: 0.8 });
  assert.equal(O.resultLine(read.products[0]), '61 kcal per 100 ml');
  assert.equal(O.readSearch({ products: 'no' }), null, 'not a search answer');
  assert.deepEqual(O.readSearch({ products: [null, 7, { code: '1' }, { product_name: 'Rice' }] }).products.map(m => m.name), ['Rice'], 'unreadable products are left out');
});

test('energy: kcal first, then kJ (energy-kj, then energy, which is kJ), converted at 4.184 and rounded', () => {
  const kcal = nutriments => O.mapProduct({ product_name: 'X', nutriments }).nutrients.kcal;
  assert.equal(kcal({ 'energy-kj_100g': 1000 }), 239);
  assert.equal(kcal({ energy_100g: 1000 }), 239, 'energy on its own is kJ');
  assert.equal(kcal({ 'energy-kcal_100g': 250, 'energy-kj_100g': 2000 }), 250, 'kcal wins when both are given');
  assert.equal(kcal({ 'energy-kj_100g': 2252 }), 538, '2252 kJ is 538.2 kcal');
  assert.equal(kcal({ proteins_100g: 10 }), null, 'no energy at all: not given, never worked out here');
  // v3: units are read; a kcal value given in kJ is converted, a gram value in mg too.
  const v3 = nutrients => O.mapProduct({ product_name: 'X', nutriments: {}, nutrition: { aggregated_set: { per: '100g', nutrients } } }).nutrients;
  assert.equal(v3({ 'energy-kcal': { value: 1000, unit: 'kJ' } }).kcal, 239);
  assert.equal(v3({ 'energy-kj': { value: 1000, unit: 'kJ' } }).kcal, 239);
  assert.equal(v3({ fiber: { value: 2500, unit: 'mg' }, proteins: { value: 5 } }).fibre, 2.5);
  assert.equal(v3({ proteins: { value: 5, unit: 'oz' } }).protein, null, 'a unit it cannot read is not given');
});

test('per serving vs per 100 g: a serving with a weight is brought to per 100; without a weight the food is per serving', () => {
  const weighed = O.mapProduct({ product_name: 'Bar', serving_size: '1 bar (45 g)', serving_quantity: 45,
    nutriments: { 'energy-kcal_serving': 180, proteins_serving: 9, carbohydrates_serving: 22.5, fat_serving: 6.3, fiber_serving: 4.5 } });
  assert.deepEqual([weighed.base, weighed.per], ['g', '100']);
  assert.deepEqual(weighed.nutrients, { kcal: 400, protein: 20, carbs: 50, fat: 14, fibre: 10 });
  assert.deepEqual(weighed.servings, [{ label: '1 bar', size: 45 }], 'the weight in brackets is left off its name; the amount step adds it');
  const unweighed = O.mapProduct({ product_name: 'Slice', serving_size: '1 slice', nutriments: { 'energy-kcal_serving': 285, proteins_serving: 12, carbohydrates_serving: 36, fat_serving: 10 } });
  assert.deepEqual([unweighed.base, unweighed.per], ['serving', 'serving']);
  assert.deepEqual(unweighed.nutrients, { kcal: 285, protein: 12, carbs: 36, fat: 10, fibre: null });
  assert.deepEqual(unweighed.servings, [{ label: '1 slice', size: null }]);
  assert.equal(O.resultLine(unweighed), '285 kcal per serving');
  // v3 with per "serving" and the product's serving_quantity.
  const v3 = O.mapProduct({ product_name: 'Bar', serving_quantity: 50, nutriments: {}, nutrition: { aggregated_set: { per: 'serving', nutrients: { 'energy-kcal': { value: 200, unit: 'kcal' }, fat: { value: 5, unit: 'g' } } } } });
  assert.deepEqual([v3.base, v3.nutrients.kcal, v3.nutrients.fat], ['g', 400, 10]);
  // A serving too large to save is not offered as one.
  assert.deepEqual(O.mapProduct({ product_name: 'Tub', serving_quantity: 9000, nutriments: { 'energy-kcal_100g': 50 } }).servings, []);
});

test('missing numbers stay missing: null, listed, blank on the check screen, and the form refuses to save until you type them (D125)', () => {
  const m = O.mapProduct({ product_name: 'Crackers', nutriments: { 'energy-kcal_100g': 420, proteins_100g: 9, carbohydrates_100g: 70 } });
  assert.deepEqual(m.nutrients, { kcal: 420, protein: 9, carbs: 70, fat: null, fibre: null });
  assert.deepEqual(m.missing, ['fat']);
  assert.equal(O.missingText(m.missing), 'Not given: fat. Check the label.');
  assert.equal(O.missingText(['kcal', 'protein', 'fat']), 'Not given: calories, protein and fat. Check the label.');
  assert.equal(O.missingText([]), null);
  const draft = O.draftOf(m);
  assert.equal(draft.fat, '', 'blank, never 0');
  const read = N.readFood({ ...draft, needMacros: true });
  assert.equal(read.ok, false);
  assert.equal(read.errors.fat, 'Not given. Type it from the label (0 is fine).');
  assert.equal(N.readFood({ ...draft, fat: '0', needMacros: true }).ok, true, 'a typed 0 is an answer');
  assert.equal(N.readFood({ ...draft }).ok, true, 'a food you make yourself still takes a blank macro as 0, as before');
  // No calories: the app's own rule works them out from the macros, shown on the screen before you save.
  const noKcal = N.readFood({ ...O.draftOf(O.mapProduct({ product_name: 'Y', nutriments: { proteins_100g: 10, carbohydrates_100g: 10, fat_100g: 10 } })), needMacros: true });
  assert.deepEqual([noKcal.ok, noKcal.workedKcal, noKcal.food.nutrients.kcal], [true, true, 170]);
});

test('bad values from the service are not given: negative, NaN, text, objects; a number written as text is read', () => {
  const m = O.mapProduct({ product_name: 'Odd', nutriments: { 'energy-kcal_100g': -5, proteins_100g: 'abc', carbohydrates_100g: '12.5', fat_100g: { x: 1 }, fiber_100g: NaN } });
  assert.deepEqual(m.nutrients, { kcal: null, protein: null, carbs: 12.5, fat: null, fibre: null });
  assert.deepEqual(m.missing, ['kcal', 'protein', 'fat']);
  // Values past the form's limits are kept as given, so the check screen shows them and refuses them (the same checks).
  const huge = O.mapProduct({ product_name: 'Typo', nutriments: { 'energy-kcal_100g': 3900, proteins_100g: 10, carbohydrates_100g: 740, fat_100g: 1 } });
  const read = N.readFood({ ...O.draftOf(huge), needMacros: true });
  assert.equal(read.ok, false);
  assert.deepEqual(Object.keys(read.errors).sort(), ['carbs', 'kcal']);
});

test('names and brands: trimmed, the English name as a fallback, the first brand, 120 characters at most, nothing to show is no product', () => {
  assert.equal(O.mapProduct({ product_name: '  ', product_name_en: ' Oat   bar ', brands: 'Brand A, Brand B', nutriments: {} }).name, 'Oat bar');
  assert.equal(O.mapProduct({ product_name: 'x', brands: 'Brand A, Brand B', nutriments: {} }).brand, 'Brand A');
  assert.equal(O.mapProduct({ product_name: 'x'.repeat(300), nutriments: {} }).name.length, 120);
  assert.equal(O.mapProduct({ product_name: 'x', brands: '', nutriments: {} }).brand, null);
  assert.equal(O.mapProduct({ nutriments: {} }), null, 'no name and no numbers');
  assert.equal(O.mapProduct(null), null);
  assert.equal(O.mapProduct([1]), null);
  const unnamed = O.mapProduct({ nutriments: { 'energy-kcal_100g': 100 } });
  assert.equal(unnamed.name, '', 'no name made up: the check screen asks you for one');
  assert.equal(N.readFood({ ...O.draftOf(unnamed), protein: '1', carbs: '1', fat: '1', needMacros: true }).errors.name, 'Give the food a name.');
});

test('product answers: found, not found (v2 status 0, even on a 404), v3 success and failure, anything else is not an answer', () => {
  assert.equal(O.readProduct(fixture('v2-product-nutella.json')).product.name, 'Nutella');
  assert.deepEqual(O.readProduct(fixture('v2-not-found.json')), { notFound: true });
  assert.deepEqual(O.readProduct({ code: '00000017', status: 0, status_verbose: 'no code or invalid code' }), { notFound: true }, 'captured 2026-12-05');
  assert.deepEqual(O.readProduct({ status: 'failure', errors: [] }), { notFound: true });
  assert.deepEqual(O.readProduct({ status: 1, product: {} }), { notFound: true }, 'a product with nothing in it');
  assert.equal(O.readProduct({ hello: 1 }), null);
  assert.equal(O.readProduct('<html>'), null);
});

// ---------- barcodes ----------
test('barcodes: the GS1 check digit, stored as 13 digits (UPC-A gets a 0, EAN-8 is padded), a bad one refused', () => {
  for (const code of ['3017620422003', '016000275287', '0016000275287', '96385074', '7394376616228']) assert.equal(O.checkDigitOk(code), true, code);
  assert.equal(O.barcodeKey('016000275287'), '0016000275287');
  assert.equal(O.barcodeKey('96385074'), '0000096385074');
  assert.equal(O.barcodeKey(' 3017620-422003 '), '3017620422003', 'spaces and dashes ignored');
  for (const code of ['3017620422004', '12345', 'abcdefghijklm', '', null, '30176204220031', '0000000000017x']) assert.equal(O.barcodeKey(code), null, String(code));
  assert.equal(O.mapProduct({ code: '200123', product_name: 'Shop item', nutriments: {} }).barcode, null, 'a shop\'s own short code is kept as code, not as a barcode');
});

// ---------- the rate limiter ----------
test('the limiter: 10 searches and 15 reads in any 60 seconds, counted apart, with the wait until the oldest leaves', () => {
  const limit = O.makeLimiter();
  for (let i = 0; i < 10; i++) assert.equal(limit.take('search', 1000 + i * 100).ok, true, `search ${i + 1}`);
  const refused = limit.take('search', 5000);
  assert.deepEqual(refused, { ok: false, waitMs: 56000 }, 'the 11th waits until the 1st (at 1000) is 60 s old');
  assert.equal(limit.take('search', 60999).ok, false, 'still inside the minute');
  assert.equal(limit.take('search', 61001).ok, true, 'the first has left the minute');
  for (let i = 0; i < 15; i++) assert.equal(limit.take('read', 2000).ok, true, `read ${i + 1}`);
  assert.equal(limit.take('read', 2000).ok, false, 'the 16th read');
  assert.equal(limit.count('search', 61001), 10);
  limit.pause('read', 200000);
  assert.deepEqual(limit.take('read', 190000), { ok: false, waitMs: 10000 }, 'a pause after a 429 holds that kind back');
  assert.equal(limit.take('read', 200000).ok, true);
  assert.throws(() => limit.take('other', 0));
  assert.deepEqual([O.settings.searches, O.settings.reads, O.settings.windowMs], [10, 15, 60000], 'the documented limits');
});

// ---------- the client ----------
const response = (status, body, headers = {}) => ({ status, ok: status >= 200 && status < 300, headers: { get: key => headers[key] ?? null },
  json: async () => (typeof body === 'string' ? JSON.parse(body) : body) });
function fakeFetch(answer) {
  const calls = [];
  const run = async (url, options) => { calls.push({ url, options }); return answer(url, options); };
  run.calls = calls;
  return run;
}

test('search: one request with the words encoded, the fields asked for, no cookies, no referrer, no extra headers', async () => {
  const fetch = fakeFetch(() => response(200, fixture('search-oat-milk.json')));
  const client = O.makeClient({ fetch, now: () => 0, onLine: () => true });
  const got = await client.search('  oat   milk & co ');
  assert.equal(got.ok, true);
  assert.equal(got.products.length, 3);
  assert.equal(fetch.calls.length, 1);
  const { url, options } = fetch.calls[0];
  assert.ok(url.startsWith('https://world.openfoodfacts.org/cgi/search.pl?search_terms=oat%20milk%20%26%20co&search_simple=1&action=process&json=1&page_size=20&fields='), url);
  assert.ok(url.endsWith('fields=code,product_name,product_name_en,brands,nutriments,nutrition,serving_size,serving_quantity,nutrition_data_per,quantity,product_quantity,product_quantity_unit,countries_tags'), 'product_quantity since D180');
  assert.deepEqual([options.credentials, options.referrerPolicy, options.mode, options.cache, options.headers], ['omit', 'no-referrer', 'cors', 'no-store', undefined]);
  assert.deepEqual(await client.search('   '), { ok: true, count: 0, products: [] }, 'no words: no request');
  assert.equal(fetch.calls.length, 1);
  assert.equal(O.searchWords('x'.repeat(300)).length, 100);
});

test('offline: nothing is sent and the answer says so; a failed fetch while offline says the same', async () => {
  const fetch = fakeFetch(() => { throw new TypeError('Failed to fetch'); });
  let online = false;
  const client = O.makeClient({ fetch, now: () => 0, onLine: () => online });
  assert.deepEqual(await client.search('rice'), { ok: false, error: 'offline', message: 'No signal. Brands need a signal; foods saved on this phone still show.' });
  assert.equal(fetch.calls.length, 0);
  online = true;
  const failed = await client.search('rice');
  assert.equal(failed.error, 'unreachable', 'online but the request failed (no CORS header on a 503 looks the same)');
  assert.equal(failed.message, 'Couldn\'t reach Open Food Facts. It may be busy. Try again in a minute, or add the food yourself.');
  const dropped = fakeFetch(() => { online = false; throw new TypeError('Failed to fetch'); });
  assert.equal((await O.makeClient({ fetch: dropped, now: () => 0, onLine: () => online }).search('rice')).error, 'offline', 'signal lost during the request');
});

test('errors: 503 busy, 500 busy, 400 unreachable, bad JSON, a 429 pauses that kind for its Retry-After or a minute', async () => {
  const answers = [response(503, {}), response(500, {}), response(400, {}), response(200, 'not json'), response(200, { products: 'x' })];
  const client = O.makeClient({ fetch: fakeFetch(() => answers.shift()), now: () => 0, onLine: () => true });
  assert.equal((await client.search('a')).message, 'Open Food Facts is busy. Try again in a minute, or add the food yourself.');
  assert.equal((await client.search('a')).error, 'busy');
  assert.equal((await client.search('a')).error, 'unreachable');
  assert.equal((await client.search('a')).error, 'bad', 'an answer that is not JSON');
  assert.equal((await client.search('a')).error, 'bad', 'JSON that is not a search answer');
  let clock = 0;
  const limited = fakeFetch(() => response(429, {}, { 'Retry-After': '30' }));
  const paused = O.makeClient({ fetch: limited, now: () => clock, onLine: () => true });
  const first = await paused.search('a');
  assert.deepEqual([first.error, first.waitMs, first.message], ['limit', 30000, 'That\'s the most searches for a minute. Try again in 30 seconds.']);
  clock = 10000;
  const second = await paused.search('a');
  assert.deepEqual([second.error, second.waitMs, limited.calls.length], ['limit', 20000, 1], 'held back here, with no request');
  const noHeader = O.makeClient({ fetch: fakeFetch(() => response(429, {})), now: () => 0, onLine: () => true });
  assert.equal((await noHeader.lookupBarcode('3017620422003')).waitMs, 60000);
});

test('the client\'s limiter: the 11th search in a minute and the 16th lookup are refused without a request', async () => {
  let clock = 0;
  const fetch = fakeFetch(url => response(200, url.includes('search.pl') ? { count: 0, products: [] } : fixture('v2-product-nutella.json')));
  const client = O.makeClient({ fetch, now: () => clock, onLine: () => true });
  for (let i = 0; i < 10; i++) assert.equal((await client.search(`word ${i}`)).ok, true);
  const refused = await client.search('one more');
  assert.equal(refused.error, 'limit');
  assert.equal(fetch.calls.length, 10);
  for (let i = 0; i < 15; i++) assert.equal((await client.lookupBarcode('3017620422003')).ok, true);
  assert.equal((await client.lookupBarcode('3017620422003')).message, 'That\'s the most lookups for a minute. Try again in 60 seconds.');
  assert.equal(fetch.calls.length, 25);
  clock = 60001;
  assert.equal((await client.search('later')).ok, true);
});

test('timeout: no answer in 8 seconds (here 20 ms) gives the timeout message and aborts the request', async () => {
  let signal;
  const fetch = fakeFetch((url, options) => { signal = options.signal; return new Promise(() => {}); });
  const client = O.makeClient({ fetch, now: () => 0, onLine: () => true, timeoutMs: 20 });
  const got = await client.search('slow');
  assert.deepEqual(got, { ok: false, error: 'timeout', message: 'No answer from Open Food Facts. Try again, or add the food yourself.' });
  assert.equal(signal.aborted, true);
  // A body that never finishes counts too.
  const slowBody = O.makeClient({ fetch: fakeFetch(() => ({ status: 200, ok: true, headers: { get: () => null }, json: () => new Promise(() => {}) })), now: () => 0, onLine: () => true, timeoutMs: 20 });
  assert.equal((await slowBody.search('slow')).error, 'timeout');
  assert.equal(O.settings.timeoutMs, 8000);
});

test('lookupBarcode (shared with the scanner): the v2 product address, a 404 with status 0 is "not found", a bad code sends nothing', async () => {
  const fetch = fakeFetch(url => (url.includes('/5000000000005.json') ? response(404, fixture('v2-not-found.json')) : response(200, fixture('v2-product-cheerios.json'))));
  const client = O.makeClient({ fetch, now: () => 0, onLine: () => true });
  const found = await client.lookupBarcode('016000275287');
  assert.equal(found.ok, true);
  assert.equal(found.product.name, 'Cheerios');
  assert.ok(fetch.calls[0].url.startsWith('https://world.openfoodfacts.org/api/v2/product/0016000275287.json?fields=code,'), 'sent as 13 digits');
  assert.deepEqual(await client.lookupBarcode('5000000000005'), { ok: true, notFound: true, barcode: '5000000000005' });
  assert.deepEqual(await client.lookupBarcode('5000000000008'), { ok: false, error: 'code', message: 'That number doesn\'t look right. Check the last digit.' });
  assert.equal(fetch.calls.length, 2);
  const server = O.makeClient({ fetch: fakeFetch(() => response(404, '<html>Not found</html>')), now: () => 0, onLine: () => true });
  assert.equal((await server.lookupBarcode('5000000000005')).error, 'bad', 'a 404 that is not the API\'s answer');
});

// ---------- fibre and net carbs (D127, D128) ----------
const usBar = { id: 'us', name: 'US cereal', brand: null, base: 'g', servings: [{ label: '1 serving', size: 39 }],
  nutrients: { kcal: 359, protein: 12.8, carbs: 74.4, fat: 6.4, fibre: 10.3, fibreInCarbs: true } };
const euBar = { id: 'eu', name: 'EU crispbread', brand: null, base: 'g', servings: [],
  nutrients: { kcal: 334, protein: 10, carbs: 58, fat: 2, fibre: 17, fibreInCarbs: false } };
const unsure = { id: 'un', name: 'Not sure', brand: null, base: 'g', servings: [], nutrients: { kcal: 300, protein: 10, carbs: 50, fat: 5, fibre: 8, fibreInCarbs: null } };
const plain = { id: 'pl', name: 'Rice', brand: null, base: 'g', servings: [], nutrients: { kcal: 130, protein: 2.7, carbs: 28, fat: 0.3 } };
const entry = (food, amount, unit = 'g', extra = {}) => N.makeEntry({ food, amount, unit, day: '2026-12-05', slot: 'breakfast', id: `${food.id}-${amount}`, now: NOW, ...extra });
const keto = { from: '2026-12-01', v: 1, kcal: 2000, protein: 150, carbs: 50, fat: 140, style: 'keto' };
const balanced = { from: '2026-12-01', v: 1, kcal: 2000, protein: 150, carbs: 200, fat: 67 };

test('the label rule: net carbs take fibre off only when the label counts it in the carbs (US), never on EU labels or when not sure', () => {
  assert.equal(N.netCarbsOf(usBar.nutrients), 64.1);
  assert.equal(N.netCarbsOf(euBar.nutrients), 58, 'EU carbohydrate already leaves fibre out (Regulation 1169/2011, Annex I)');
  assert.equal(N.netCarbsOf(unsure.nutrients), 50, 'not sure: carbs as given, the stricter count');
  assert.equal(N.netCarbsOf(plain.nutrients), 28);
  assert.equal(N.netCarbsOf({ carbs: 5, fibre: 9, fibreInCarbs: true }), 0, 'never below 0');
  // Calories with fibre at 2 kcal a gram (Annex XIV), when the side is known.
  assert.equal(N.foodKcal(usBar.nutrients), N.round0(4 * 12.8 + 4 * 64.1 + 2 * 10.3 + 9 * 6.4));
  assert.equal(N.foodKcal(euBar.nutrients), 4 * 10 + 4 * 58 + 2 * 17 + 9 * 2);
  assert.equal(N.foodKcal(unsure.nutrients), N.kcalFromMacros(10, 50, 5));
  assert.equal(N.foodKcal(plain.nutrients), N.kcalFromMacros(2.7, 28, 0.3));
});

test('entries carry their fibre and the label rule in their own copy, so net carbs survive the food changing (D8)', () => {
  const e = entry(usBar, 1, 'serving');
  assert.deepEqual([e.kcal, e.protein, e.carbs, e.fat, e.fibre], [140, 5, 29, 2.5, 4], 'one 39 g serving, as the US label prints it');
  assert.deepEqual(e.per.nutrients, { kcal: 359, protein: 12.8, carbs: 74.4, fat: 6.4, fibre: 10.3, fibreInCarbs: true });
  assert.equal(N.entryNetCarbs(e), 25);
  assert.equal(N.entryNetCarbs(entry(euBar, 50)), 29);
  assert.equal(N.entryNetCarbs(entry(unsure, 100)), 50);
  assert.equal('fibre' in entry(plain, 100), false, 'a food with no fibre makes the same entry as before');
  assert.deepEqual(entry(plain, 100).per.nutrients, { kcal: 130, protein: 2.7, carbs: 28, fat: 0.3 });
  const moved = N.reamount(e, 78, 'g', NOW);
  assert.deepEqual([moved.carbs, moved.fibre, N.entryNetCarbs(moved)], [58, 8, 50]);
  const quick = N.makeQuickEntry({ values: { name: 'Q', kcal: 100, protein: 0, carbs: 20, fat: 0 }, day: '2026-12-05', slot: 'snacks', id: 'q', now: NOW });
  assert.equal(N.entryNetCarbs(quick), 20, 'a quick add counts its carbs as typed');
  // Meals keep the fibre too.
  const item = N.mealItemFromEntry(e);
  assert.equal(item.fibre, 4);
  const [logged] = N.mealEntries(N.makeMeal({ id: 'm', name: 'Breakfast', items: [item], now: NOW }), { day: '2026-12-06', slot: 'breakfast', now: NOW, makeId: (() => { let n = 0; return () => `id${n++}`; })() });
  assert.deepEqual([logged.fibre, N.entryNetCarbs(logged)], [4, 25]);
  assert.deepEqual([N.copyEntries([e], { day: '2026-12-06', now: NOW, makeId: () => 'c' })[0].fibre], [4]);
  for (const record of [e, moved, logged]) assert.equal(N.checkEntry(record), true);
});

test('the day on Keto and Lower carb counts net carbs against the limit and names the fibre taken off; Balanced is unchanged', () => {
  const day = [entry(usBar, 1, 'serving'), entry(euBar, 50), entry(plain, 100)];
  const ketoDay = N.daySummary(day, keto);
  const carbs = ketoDay.macros.find(line => line.key === 'carbs');
  assert.equal(ketoDay.totals.carbs, 86, 'the totals are still the carbs as logged');
  assert.deepEqual([carbs.eaten, carbs.text, carbs.unit, carbs.rest, carbs.limit], [82, '82', '/ 50 g limit', '32 g over', true]);
  assert.equal(carbs.label, 'Carbs 82 of 50 gram limit, 32 over');
  assert.equal(ketoDay.fibreOff, 4);
  assert.equal(N.fibreOffText(ketoDay.fibreOff), 'Net carbs: 4 g of fibre taken off.');
  assert.equal(N.fibreOffText(0), null);
  assert.equal(N.daySummary(day, { ...keto, style: 'lowerCarb', carbs: 150 }).macros.find(line => line.key === 'carbs').eaten, 82);
  const plainDay = N.daySummary(day, balanced);
  assert.deepEqual([plainDay.macros.find(line => line.key === 'carbs').eaten, plainDay.fibreOff], [86, 0], 'Balanced counts carbs as logged');
  assert.deepEqual([N.daySummary(day, null).macros[1].eaten, N.daySummary(day, null).fibreOff], [86, 0], 'no targets: as logged');
  assert.equal(N.daySummary([entry(plain, 100)], keto).fibreOff, 0, 'nothing to take off: no line');
  // Home names the line "Net carbs" whenever the day counts net (final review, optional 4); only the carbs line.
  assert.deepEqual(ketoDay.macros.map(line => line.net), [false, true, false], 'Keto: the carbs line is net');
  assert.equal(N.daySummary([entry(plain, 100)], keto).macros[1].net, true, 'net on Keto even with no fibre taken off');
  assert.equal(N.daySummary(day, { ...keto, style: 'lowerCarb', carbs: 150 }).macros[1].net, true, 'Lower carb too');
  assert.deepEqual([plainDay.macros[1].net, N.daySummary(day, null).macros[1].net], [false, false], 'Balanced and no targets: plain carbs');
  // History's days count the same way.
  const days = H.dailyTotals(day, () => keto);
  assert.deepEqual([days[0].carbs, days[0].carbsLimit], [82, true]);
  assert.equal(H.dailyTotals(day, () => balanced)[0].carbs, 86);
  // About your targets keeps its first sentence and now says what is taken off.
  assert.ok(N.netCarbsText.startsWith('This limit counts net carbs (carbs minus fibre).'));
  assert.ok(N.netCarbsText.includes('EU and UK labels already leave fibre out of the carbs, so those count as given.'));
});

test('the food form reads fibre: optional, within limits, not more than the carbs on a label that counts it in them', () => {
  const base = { name: 'Cereal', brand: '', base: 'g', kcal: '359', protein: '12.8', carbs: '74.4', fat: '6.4', servings: [] };
  assert.equal('fibre' in N.readFood(base).food.nutrients, false, 'no fibre typed: the food is exactly as before');
  assert.deepEqual(N.readFood({ ...base, fibre: '10,3', fibreInCarbs: true }).food.nutrients, { kcal: 359, protein: 12.8, carbs: 74.4, fat: 6.4, fibre: 10.3, fibreInCarbs: true });
  assert.equal(N.readFood({ ...base, fibre: '8', fibreInCarbs: 'yes' }).food.nutrients.fibreInCarbs, null, 'anything but true or false is not sure');
  assert.equal(N.readFood({ ...base, fibre: '80', fibreInCarbs: true }).errors.fibre, 'This label counts fibre in the carbs, so fibre can\'t be more than the carbs.');
  assert.equal(N.readFood({ ...base, carbs: '2', kcal: '', fibre: '34', fibreInCarbs: false }).ok, true, 'chia: 34 g fibre beside 2 g carbs is a real EU label');
  assert.equal(N.readFood({ ...base, fibre: '101' }).errors.fibre, 'That is more than 100.');
  assert.equal(N.readFood({ ...base, fibre: 'x' }).errors.fibre, 'Use a number, like 12.5.');
  // The sanity check counts fibre at 2 kcal, which decides it for a high-fibre food: a US bran label of 120 kcal with
  // 4 P, 40 C (25 fibre), 1 F is 4 x 4 + 4 x 15 + 2 x 25 + 9 = 135 with the rule, 185 without (65 over: flagged).
  const label = { ...base, kcal: '120', protein: '4', carbs: '40', fat: '1', base: 'serving', servings: [{ label: '1 cup', size: '' }] };
  assert.equal(N.readFood({ ...label, fibre: '25', fibreInCarbs: true }).disagree, false, 'fibre on its known side: it adds up');
  assert.equal(N.readFood({ ...label }).disagree, true, 'the same label without its fibre does not');
  assert.equal(N.readFood({ ...label, fibre: '25', fibreInCarbs: null }).disagree, true, 'not sure: counted as before');
  // Blank calories with fibre on a known side are worked out with fibre at 2 kcal.
  assert.equal(N.readFood({ ...label, kcal: '', fibre: '25', fibreInCarbs: true }).food.nutrients.kcal, 135);
});

// ---------- the saved food (D126) ----------
test('a picked food is saved in the shape every food has, with source "off" and its barcode, and passes the file\'s food check', () => {
  const mapped = O.mapProduct(fixture('v2-product-cheerios.json').product);
  const read = N.readFood({ ...O.draftOf(mapped), needMacros: true });
  assert.equal(read.ok, true);
  const food = O.savedFood(read.food, mapped, { id: 'f1', now: NOW });
  assert.deepEqual(food, {
    id: 'f1', v: 1, name: 'Cheerios', brand: 'Cheerios', base: 'g',
    nutrients: { kcal: 359, protein: 12.8, carbs: 74.4, fat: 6.4, fibre: 10.3, fibreInCarbs: true },
    servings: [{ label: '1 serving', size: 39 }, { label: '1 pack', size: 510.3 }], lastAmount: null, barcode: '0016000275287', source: 'off',
    createdAt: NOW, updatedAt: NOW, lastUsedAt: null, useCount: 0,
  });
  assert.equal(N.checkFood(food), true);
  assert.equal(N.checkFoodRecord(food), true);
  // A backup holding it restores it unchanged.
  const file = N.readNutrition({ foods: [food], entries: [entry(food, 1, 'serving')] });
  assert.equal(file.total, 0);
  assert.deepEqual(file.data.foods[0], food);
  // A food that would not pass is never written: the page checks checkFoodRecord before it saves.
  for (const bad of [{ ...food, barcode: '123' }, { ...food, nutrients: { ...food.nutrients, fibre: -1 } }, { ...food, nutrients: { ...food.nutrients, fibre: 101 } },
    { ...food, nutrients: { ...food.nutrients, fibreInCarbs: 'yes' } }, { ...food, nutrients: { ...food.nutrients, carbs: null } }, { ...food, source: 'x'.repeat(41) }, { ...food, name: '' }]) {
    assert.equal(N.checkFoodRecord(bad), false, JSON.stringify(bad).slice(0, 80));
  }
  assert.equal(N.checkFoodRecord({ ...food, source: 'later-source' }), true, 'a later version\'s source is kept');
  // An EU product with no fibre given saves without the fibre keys, as a hand-made food does.
  const plainOff = O.mapProduct({ code: '3017620422003', product_name: 'Spread', nutriments: { 'energy-kcal_100g': 500, proteins_100g: 5, carbohydrates_100g: 50, fat_100g: 30 } });
  const saved = O.savedFood(N.readFood({ ...O.draftOf(plainOff), needMacros: true }).food, plainOff, { id: 'f2', now: NOW });
  assert.deepEqual(saved.nutrients, { kcal: 500, protein: 5, carbs: 50, fat: 30 });
});

// ---------- an older copy of the app meets the new foods ----------
// main's code at 64f9fac (the code a phone may still run), frozen here: the food and entry checks, the amounts and the sums.
const old = (() => {
  const settings = { per100: { kcal: 1000, grams: 100 }, perServing: { kcal: 5000, grams: 500 }, servingSize: 5000, mostServings: 100, mostGrams: 10000, nameLength: 120 };
  const limits = { entryKcal: 5000 * 100, entryGrams: 500 * 100 };
  const bases = ['g', 'ml', 'serving'];
  const macros = ['protein', 'carbs', 'fat'];
  const slots = ['breakfast', 'lunch', 'dinner', 'snacks'];
  const clean = n => Number(Number(n).toPrecision(12));
  const round0 = n => Math.round(clean(n));
  const round1 = n => Math.round(clean(n * 10)) / 10;
  const isAmount = n => typeof n === 'number' && Number.isFinite(n) && n >= 0;
  const isText = (text, most = settings.nameLength) => typeof text === 'string' && text.length > 0 && text.length <= most;
  const isNutrients = n => n && typeof n === 'object' && ['kcal', ...macros].every(key => isAmount(n[key]));
  const isId = id => typeof id === 'string' && /^[A-Za-z0-9._:-]{1,200}$/.test(id);
  const maybeId = id => id === null || id === undefined || isId(id);
  const isTime = value => typeof value === 'string' && Number.isFinite(Date.parse(value));
  function perOf(food, servingIndex = 0) {
    const serving = food.servings?.[servingIndex];
    return { base: food.base, nutrients: { kcal: food.nutrients.kcal, protein: food.nutrients.protein, carbs: food.nutrients.carbs, fat: food.nutrients.fat },
      servingSize: food.base === 'serving' ? null : (serving?.size ?? null) };
  }
  function factor(per, amount, unit) {
    if (!per || !isAmount(amount)) return null;
    if (per.base === 'serving') return unit === 'serving' ? amount : null;
    if (unit === 'serving') return per.servingSize > 0 ? amount * per.servingSize / 100 : null;
    return unit === per.base ? amount / 100 : null;
  }
  function totalsFor(per, amount, unit) {
    const times = factor(per, amount, unit);
    if (times === null) return null;
    const totals = { kcal: round0(per.nutrients.kcal * times), protein: round1(per.nutrients.protein * times), carbs: round1(per.nutrients.carbs * times), fat: round1(per.nutrients.fat * times) };
    return Object.values(totals).every(value => Number.isFinite(value) && value <= limits.entryKcal) ? totals : null;
  }
  function sumTotals(entries) {
    const total = { kcal: 0, protein: 0, carbs: 0, fat: 0 };
    for (const e of entries) { total.kcal += e.kcal || 0; for (const key of macros) total[key] += e[key] || 0; }
    total.kcal = round0(total.kcal);
    for (const key of macros) total[key] = round1(total[key]);
    return total;
  }
  function checkFood(food) {
    if (!food || typeof food !== 'object' || !isText(food.id, 200) || !isText(food.name)) return false;
    if (!bases.includes(food.base) || !isNutrients(food.nutrients) || !Array.isArray(food.servings)) return false;
    return food.servings.every(serving => serving && isText(serving.label) && (serving.size === null || (isAmount(serving.size) && serving.size > 0)));
  }
  function checkEntry(e) {
    if (!e || typeof e !== 'object' || !isText(e.id, 200) || !N.isDay(e.day) || !slots.includes(e.slot)) return false;
    if (!isText(e.name) || !['food', 'quick'].includes(e.kind) || !['kcal', ...macros].every(key => isAmount(e[key]))) return false;
    if (![e.servingLabel, e.mealName].every(label => label === null || label === undefined || isText(label))) return false;
    if (e.kind === 'quick') return true;
    return Boolean(isAmount(e.amount) && e.amount > 0 && e.per && bases.includes(e.per.base) && isNutrients(e.per.nutrients) && factor(e.per, e.amount, e.unit) !== null);
  }
  const nutrientsWithin = (n, base) => { const most = base === 'serving' ? settings.perServing : settings.per100; return n.kcal <= most.kcal && macros.every(key => n[key] <= most.grams); };
  const totalsWithin = r => r.kcal <= limits.entryKcal && macros.every(key => r[key] <= limits.entryGrams);
  const amountWithin = (amount, unit) => amount === null || amount === undefined || amount <= (unit === 'serving' ? settings.mostServings : settings.mostGrams);
  const perWithin = per => !per || (nutrientsWithin(per.nutrients, per.base) && (per.servingSize === null || per.servingSize === undefined || per.servingSize <= settings.servingSize));
  const fileFood = food => food?.v === 1 && isId(food.id) && checkFood(food) && (food.brand === null || food.brand === undefined || isText(food.brand)) &&
    (food.barcode === null || food.barcode === undefined || /^\d{13}$/.test(food.barcode)) && nutrientsWithin(food.nutrients, food.base) &&
    food.servings.every(serving => serving.size === null || serving.size <= settings.servingSize);
  const fileEntry = e => e?.v === 1 && isId(e.id) && checkEntry(e) && [e.foodId, e.mealId, e.mealRun].every(maybeId) &&
    totalsWithin(e) && amountWithin(e.amount, e.unit) && perWithin(e.per) && (e.createdAt === undefined || isTime(e.createdAt));
  return { perOf, totalsFor, sumTotals, checkFood, checkEntry, fileFood, fileEntry };
})();

test('an older copy of the app (main, frozen) reads, restores and logs a food from Open Food Facts, and adds up its entries', () => {
  const mapped = O.mapProduct(fixture('v2-product-cheerios.json').product);
  const food = O.savedFood(N.readFood({ ...O.draftOf(mapped), needMacros: true }).food, mapped, { id: 'f1', now: NOW });
  assert.equal(old.checkFood(food), true, 'shown in My foods');
  assert.equal(old.fileFood(food), true, 'restored from a backup');
  const oldEntry = old.totalsFor(old.perOf(food, 0), 1, 'serving');
  assert.deepEqual(oldEntry, { kcal: 140, protein: 5, carbs: 29, fat: 2.5 }, 'it logs the food with the same numbers, carbs as given');
  const newEntry = entry(food, 1, 'serving');
  assert.equal(old.checkEntry(newEntry), true, 'an entry with fibre is shown');
  assert.equal(old.fileEntry(newEntry), true, 'and restored');
  assert.deepEqual(old.sumTotals([newEntry, entry(plain, 100)]), N.sumTotals([newEntry, entry(plain, 100)]), 'and added up as this version adds the totals');
  // A hand-made food with fibre, and the EU product, too.
  for (const made of [euBar, unsure]) {
    const record = { ...made, v: 1, lastAmount: null, barcode: null, source: 'own', createdAt: NOW, updatedAt: NOW, lastUsedAt: null, useCount: 0 };
    assert.equal(N.checkFoodRecord(record), true);
    assert.deepEqual([old.checkFood(record), old.fileFood(record)], [true, true]);
  }
  // The frozen copy is the shipped one: it agrees with today's checks on every food and entry without fibre.
  const plainFood = { ...plain, v: 1, lastAmount: null, barcode: null, source: 'own', createdAt: NOW, updatedAt: NOW, lastUsedAt: null, useCount: 0 };
  assert.deepEqual([old.checkFood(plainFood), old.fileFood(plainFood)], [N.checkFood(plainFood), N.checkFoodRecord(plainFood)]);
  assert.deepEqual(old.totalsFor(old.perOf(plain), 150, 'g'), N.totalsFor(N.perOf(plain), 150, 'g'));
});

// ---------- the offline worker (D133) ----------
test('the offline worker keeps nutrition-online.js in the shell and never touches another origin\'s answers', () => {
  const worker = fs.readFileSync(path.join(root, 'service-worker.js'), 'utf8');
  const shell = worker.match(/const shellFiles = \[([\s\S]*?)\];/)[1];
  assert.ok(/'nutrition-online\.js'/.test(shell));
  assert.ok(worker.includes("if (request.method !== 'GET' || url.origin !== scope.origin"), 'the fetch handler returns early for other origins');
  assert.notEqual(new URL(O.settings.origin).origin, 'http://127.0.0.1:8000');
  const page = fs.readFileSync(path.join(root, 'nutrition.html'), 'utf8');
  assert.ok(page.indexOf('src="nutrition-online.js"') > 0 && page.indexOf('src="nutrition-online.js"') < page.indexOf('src="nutrition.js"'), 'loaded before nutrition.js');
});

test('the privacy notice and the credit say what the spec says (D20, D129)', () => {
  // Reworded 2026-12-08 (D187, review 1 S7 of the units branch): when words are sent, and that local searches send nothing.
  assert.equal(O.noticeText, 'Your foods and the generic foods are searched on this phone; nothing is sent for them. To find brands, this app sends your search words to Open Food Facts, a free public food database, only when you tap Search brands or your keyboard\'s Search key, and the barcode you scan when it is not in your foods. Nothing else from the app is sent: not your log, your targets, your weight or anything about you. Like any website, their server sees your internet address, and your browser also sends its usual details, like its type, language and this app\'s web address. Foods you pick are saved on this phone, so they work offline next time.');
  assert.equal(O.attribution, 'Food data from Open Food Facts (openfoodfacts.org), available under the Open Database License.');
  assert.equal(N.backupSettings.includes('onlineNoticeSeen'), false, 'the notice\'s answer stays on this phone, never in a backup');
  for (const text of [O.noticeText, O.attribution, O.sourceLine, ...Object.values(O.messages), N.netCarbsText]) assert.ok(!text.includes('—'), 'no em dashes');
});

// ---------- review 2026-12-08 (FOOD_SEARCH_REVIEW.md S1, FOOD_SEARCH_REVIEW_2.md S1 to S4 and options) ----------
test('D135: carbohydrates-total. Only the total: carbs are the total, fibre included (known). Both and different: fibre apart (known)', () => {
  const both = O.mapProduct(fixture('v2-product-carbs-total.json').product);
  assert.deepEqual([both.nutrients.carbs, both.nutrients.fibre, both.fibreInCarbs, both.fibreGuessed], [50, 25, false, false], 'US only, but the two fields say the carbs leave fibre out');
  const totalOnly = O.mapProduct({ product_name: 'T', countries_tags: ['en:france'], nutriments: { 'energy-kcal_100g': 300, proteins_100g: 5, 'carbohydrates-total_100g': 60, fiber_100g: 10, fat_100g: 2 } });
  assert.deepEqual([totalOnly.nutrients.carbs, totalOnly.missing, totalOnly.fibreInCarbs, totalOnly.fibreGuessed], [60, [], true, false], 'the label\'s own number, not "not given"; known, whatever the country');
  const same = O.mapProduct({ product_name: 'S', countries_tags: ['en:united-states'], nutriments: { proteins_100g: 5, carbohydrates_100g: 60, 'carbohydrates-total_100g': 60, fiber_100g: 10, fat_100g: 2 } });
  assert.deepEqual([same.nutrients.carbs, same.fibreInCarbs, same.fibreGuessed], [60, true, true], 'equal: as before, guessed');
  const v3 = O.mapProduct({ product_name: 'V', nutriments: {}, nutrition: { aggregated_set: { per: '100g', nutrients: { 'carbohydrates-total': { value: 40, unit: 'g' }, fiber: { value: 8, unit: 'g' } } } } });
  assert.deepEqual([v3.nutrients.carbs, v3.fibreInCarbs], [40, true], 'the v3 shape too');
  assert.equal(O.mapProduct({ product_name: 'N', nutriments: { 'carbohydrates-total_100g': 40 } }).fibreInCarbs, null, 'no fibre: no rule');
  // The net counted from the fixture is the label's net, never fibre off twice.
  const food = { id: 'b', name: 'Bran', brand: null, base: 'g', servings: [], nutrients: { ...both.nutrients, fibreInCarbs: both.fibreInCarbs } };
  assert.equal(N.entryNetCarbs(entry(food, 100)), 50);
});

test('D138: the guess is marked as a guess, dropped when the calories fit only the other side; Australia and New Zealand list fibre apart', () => {
  // EU-style numbers on a product tagged US only: 58 C (17 fibre apart), 334 kcal fits apart (4 x 10 + 4 x 58 + 34 + 18 = 324), not included (256).
  const imported = O.mapProduct({ product_name: 'Crispbread', countries_tags: ['en:united-states'], nutriments: { 'energy-kcal_100g': 334, proteins_100g: 10, carbohydrates_100g: 58, fiber_100g: 17, fat_100g: 2 } });
  assert.deepEqual([imported.fibreInCarbs, imported.fibreGuessed], [null, false], 'the calories say apart: not guessed "included"');
  const cheerios = O.mapProduct(fixture('v2-product-cheerios.json').product);
  assert.deepEqual([cheerios.fibreInCarbs, cheerios.fibreGuessed], [true, true], 'the US label fits included: kept, as a guess');
  assert.equal(O.kcalFits({ kcal: 334, protein: 10, carbs: 58, fat: 2, fibre: 17 }, true), false);
  assert.equal(O.kcalFits({ kcal: 334, protein: 10, carbs: 58, fat: 2, fibre: 17 }, false), true);
  assert.equal(O.kcalFits({ kcal: null, protein: 10, carbs: 58, fat: 2, fibre: 17 }, false), null, 'no calories: nothing to judge by');
  const guess = tags => O.fibreGuess({ countries_tags: tags });
  assert.deepEqual([guess(['en:australia']), guess(['en:new-zealand', 'en:united-kingdom']), guess(['en:canada']), guess(['en:canada', 'en:united-states'])], [false, false, true, true]);
  assert.deepEqual([guess([]), guess(undefined), guess(['en:mexico']), guess(['en:united-states', 'en:france']), guess([7])], [null, null, null, null, null], 'no tags at all is never a guess');
  assert.equal(O.guessLine, 'Guessed from where it\'s sold. Check your label.');
  assert.equal(O.mapProduct({ product_name: 'NoFibre', countries_tags: ['en:united-states'], nutriments: { carbohydrates_100g: 5 } }).fibreGuessed, false);
});

test('D136: an entry\'s net carbs come from its own copy and amount, never a stale stored fibre (an older app re-amounting it)', () => {
  const us = { id: 'us2', name: 'US cereal', brand: null, base: 'g', servings: [{ label: '1 serving', size: 39 }], nutrients: { kcal: 359, protein: 12.8, carbs: 74.4, fat: 6.4, fibre: 10.3, fibreInCarbs: true } };
  const e = entry(us, 1, 'serving');
  const oldHalf = { ...e, amount: 0.5, kcal: 70, protein: 2.5, carbs: 14.5, fat: 1.3 };   // main's reamount: fibre stays 4
  assert.equal(oldHalf.fibre, 4);
  assert.equal(N.entryNetCarbs(oldHalf), 12.5, '14.5 less the 2 g of half a serving, not 10.5');
  assert.equal(N.entryNetCarbs({ ...e, fibre: 29 }), 25, 'a file\'s fibre beside the copy is not trusted');
  assert.equal(N.entryNetCarbs({ ...e, fibre: undefined }), 25, 'no fibre of its own: worked out from the copy');
  assert.equal(N.entryNetCarbs({ ...e, carbs: 1 }), 0, 'never below 0');
  assert.equal(N.entryNetCarbs({ ...e, per: { ...e.per, nutrients: { ...e.per.nutrients, fibre: undefined } } }), 29, 'a copy with no fibre: carbs as given');
  assert.equal(N.entryNetCarbs({ ...e, unit: 'ml' }), 29, 'an amount that does not fit its copy: carbs as given');
  // 200 entries: the worked-out fibre equals the stored one for everything this version logs.
  for (let grams = 1; grams <= 200; grams++) {
    const made = entry(us, grams * 3.7);
    if (made) assert.equal(N.entryNetCarbs(made), N.round1(Math.max(0, made.carbs - made.fibre)));
  }
});

test('D137: History says "Net carbs on Keto and Lower carb days." when a window holds such a day', () => {
  const day = [entry(usBar, 1, 'serving'), entry(plain, 100)];
  const days = H.dailyTotals([...day, ...day.map(e => ({ ...e, id: e.id + 'b', day: '2026-12-06' }))], key => (key === '2026-12-06' ? keto : balanced));
  assert.deepEqual(days.map(d => [d.day, d.carbs, d.carbsLimit]), [['2026-12-05', 57, false], ['2026-12-06', 53, true]]);
  assert.equal(H.netCarbsNote(days, { from: '2026-12-01', to: '2026-12-07' }), 'Net carbs on Keto and Lower carb days.');
  assert.equal(H.netCarbsNote(days, { from: '2026-12-01', to: '2026-12-05' }), null, 'only Balanced days in the window');
  assert.equal(H.netCarbsLine, 'Net carbs on Keto and Lower carb days.');
});

test('the rest of the mapper\'s rules (review S1): ml from the unit, v3, nutrition_data_per and the quantity; per 100 wins; energy and units', () => {
  const base = product => O.mapProduct({ product_name: 'X', nutriments: { 'energy-kcal_100g': 40 }, ...product }).base;
  assert.equal(base({ product_quantity_unit: 'ml' }), 'ml');
  assert.equal(base({ product_quantity_unit: 'L' }), 'ml');
  assert.equal(base({ nutriments: {}, nutrition: { aggregated_set: { per: '100ml', nutrients: { 'energy-kcal': { value: 40 } } } } }), 'ml');
  assert.equal(base({ nutrition_data_per: '100ml' }), 'ml');
  assert.equal(base({ quantity: '1 l' }), 'ml');
  assert.equal(base({ quantity: '33 cl' }), 'ml');
  assert.equal(base({ quantity: '330 ml (11.2 fl oz)' }), 'ml');
  assert.equal(base({ quantity: '12 fl oz' }), 'ml');
  assert.equal(base({ serving_size: '8 fl oz' }), 'ml');
  assert.equal(base({ serving_size: '25 cl' }), 'ml');
  assert.equal(base({ serving_size: '0,25 l' }), 'ml');
  assert.equal(base({ product_quantity_unit: 'g', serving_size: '1 cup (240 ml)' }), 'g', 'the product\'s own unit wins over the serving text');
  assert.equal(base({ quantity: '500 g', serving_size: '1 oz (28 g)' }), 'g');
  assert.equal(base({ quantity: '12 lb' }), 'g');
  // Per 100 wins over per serving when both are given and disagree.
  assert.equal(O.mapProduct({ product_name: 'X', serving_quantity: 50, nutriments: { 'energy-kcal_100g': 100, 'energy-kcal_serving': 999 } }).nutrients.kcal, 100);
  // Energy: a kcal of 0 beside a real kJ is missing kcal; a real 0 stays 0.
  assert.equal(O.mapProduct({ product_name: 'X', nutriments: { 'energy-kcal_100g': 0, 'energy-kj_100g': 418.4 } }).nutrients.kcal, 100);
  assert.equal(O.mapProduct({ product_name: 'Water', nutriments: { 'energy-kcal_100g': 0, 'energy-kj_100g': 0 } }).nutrients.kcal, 0);
  // v3: units in any case, a missing (null) unit is the nutrient's own, per as the number 100, an unknown per not read.
  const v3 = (nutrients, per = '100g') => O.mapProduct({ product_name: 'X', serving_quantity: 50, nutriments: {}, nutrition: { aggregated_set: { per, nutrients } } }).nutrients;
  assert.deepEqual([v3({ 'energy-kcal': { value: 100, unit: 'KCAL' } }).kcal, v3({ 'energy-kj': { value: 418.4, unit: 'kj' } }).kcal, v3({ proteins: { value: 5, unit: null } }).protein], [100, 100, 5]);
  assert.equal(v3({ proteins: { value: 5, unit: 'g' } }, 100).protein, 5, 'per given as the number 100');
  assert.equal(v3({ proteins: { value: 5, unit: 'g' } }, '1kg').protein, null, 'an unknown per is not read, never divided by the serving');
  assert.equal(v3({ proteins: { value: 10, unit: 'g' } }, 'serving').protein, 20, 'per serving, with the serving weight');
  // Brands that are not text give no brand.
  assert.equal(O.mapProduct({ product_name: 'X', brands: { a: 1 }, nutriments: {} }).brand, null);
  assert.equal(O.mapProduct({ product_name: 'X', brands: ['A'], nutriments: {} }).brand, null);
});

test('serving names: a weight in brackets is left off when the weight is kept (review S4); a per-serving food keeps its words', () => {
  const label = (text, quantity = 45) => O.mapProduct({ product_name: 'X', serving_size: text, serving_quantity: quantity, nutriments: { 'energy-kcal_100g': 100 } }).servings[0]?.label;
  assert.deepEqual([label('1 bar (45 g)'), label('1 cup (240 ml)', 240), label('2 biscuits (25g)', 25), label('1 oz (28 g)', 28), label('(30 g)', 30), label('30 g', 30), label('1 slice')],
    ['1 bar', '1 cup', '2 biscuits', '1 oz', '1 serving', '1 serving', '1 slice']);
  const perServing = O.mapProduct({ product_name: 'X', serving_size: '1 slice (30 g)', nutriments: { 'energy-kcal_serving': 80 } });
  assert.deepEqual(perServing.servings, [{ label: '1 slice (30 g)', size: null }], 'no weight kept: the words in brackets are the only weight shown');
  assert.equal(N.amountText(entry({ id: 'b2', name: 'Bar', brand: null, base: 'g', servings: [{ label: label('1 bar (45 g)'), size: 45 }], nutrients: { kcal: 400, protein: 20, carbs: 50, fat: 14 } }, 2, 'serving')), '2 × 1 bar (90 g)');
});

test('the limiter and the client edges (review S1, option 2): a clock set back, Retry-After held to 5 minutes, pause keeps the later time, a 404 on a search', async () => {
  const limit = O.makeLimiter();
  for (let i = 0; i < 10; i++) limit.take('search', 3600000 + i);
  assert.equal(limit.take('search', 3600100).ok, false);
  assert.equal(limit.take('search', 100).ok, true, 'the phone\'s clock set back an hour: times after now are dropped, never "Try again in 3500 seconds"');
  limit.pause('read', 50000);
  limit.pause('read', 20000);
  assert.deepEqual(limit.take('read', 10000), { ok: false, waitMs: 40000 }, 'the later pause is kept');
  const far = O.makeLimiter();
  far.pause('read', 10000000);
  assert.equal(far.take('read', 0).ok, true, 'a pause longer than 5 minutes (a clock set back) ends');
  const day = O.makeClient({ fetch: fakeFetch(() => response(429, {}, { 'Retry-After': '86400' })), now: () => 0, onLine: () => true });
  assert.equal((await day.search('a')).message, 'That\'s the most searches for a minute. Try again in 300 seconds.', 'a day of Retry-After is held to 5 minutes');
  const notFound = O.makeClient({ fetch: fakeFetch(() => response(404, fixture('v2-not-found.json'))), now: () => 0, onLine: () => true });
  assert.equal((await notFound.search('a')).error, 'unreachable', 'a 404 is an answer only for a product read');
  assert.equal(O.limitText('read', 400), 'That\'s the most lookups for a minute. Try again in 1 second.');
  assert.equal(O.resultLine(O.mapProduct({ product_name: 'X', nutriments: { proteins_100g: 1 } })), 'Calories not given');
});

test('search words: cut at 100 whole characters, so an emoji is never halved and the search never hangs (review 2, option 3)', async () => {
  const words = 'a'.repeat(99) + '🍎🍎';
  assert.equal(Array.from(O.searchWords(words)).length, 100);
  assert.ok(O.searchWords(words).endsWith('🍎'));
  assert.doesNotThrow(() => O.searchUrl(words));
  const fetch = fakeFetch(() => response(200, { count: 0, products: [] }));
  const got = await O.makeClient({ fetch, now: () => 0, onLine: () => true }).search(words);
  assert.equal(got.ok, true);
  assert.ok(fetch.calls[0].url.includes(encodeURIComponent('🍎')));
  const name = O.mapProduct({ product_name: 'x'.repeat(119) + '🍎🍎', nutriments: {} }).name;
  assert.equal(name, 'x'.repeat(119) + '🍎', 'names are cut the same way');
});

test('lookupBarcode: an EAN-8 is sent as scanned and kept as 13 digits (D139); the code asked for is kept; all zeros refused; success_with_warnings', async () => {
  const fetch = fakeFetch(() => response(200, { status: 'success_with_warnings', product: { code: '1234', product_name: 'Mints', nutriments: { 'energy-kcal_100g': 390 } } }));
  const client = O.makeClient({ fetch, now: () => 0, onLine: () => true });
  const got = await client.lookupBarcode('96385074');
  assert.ok(fetch.calls[0].url.startsWith('https://world.openfoodfacts.org/api/v2/product/96385074.json?'), fetch.calls[0].url);
  assert.deepEqual([got.ok, got.product.name, got.product.barcode], [true, 'Mints', '0000096385074'], 'the code asked for, as 13 digits, even when the answer\'s code is another');
  assert.equal(O.sentCode('016000275287'), '0016000275287', 'UPC-A as 13 digits, as before');
  assert.equal(O.sentCode('3017620422003'), '3017620422003');
  assert.equal(O.barcodeKey('0000000000000'), null);
  assert.equal(O.barcodeKey('00000000'), null);
  assert.deepEqual(await client.lookupBarcode('0000000000000'), { ok: false, error: 'code', message: 'That number doesn\'t look right. Check the last digit.' });
  assert.equal(fetch.calls.length, 1);
});

test('the count line (review S3), the offline line on the results screen (S6), the source line (S7), a shop\'s own code found again (O5)', () => {
  assert.equal(O.countLine(20, 1596), 'Showing 20 of 1,596. Add a brand or another word to narrow it. Check the numbers before you save one.');
  assert.equal(O.countLine(3, 3), '3 results. Check the numbers before you save one.');
  assert.equal(O.countLine(1, 1), '1 result. Check its numbers before you save it.');
  assert.equal(O.messages.offlineResults, 'No signal. Try again when you have it, or go back to your own foods.');
  assert.equal(O.sourceLine, 'From Open Food Facts, entered by its contributors. Check the numbers against the label.');
  const shop = O.mapProduct({ code: '200123', product_name: 'Shop bread', nutriments: { 'energy-kcal_100g': 250, proteins_100g: 9, carbohydrates_100g: 48, fat_100g: 2 } });
  const saved = O.savedFood(N.readFood({ ...O.draftOf(shop), needMacros: true }).food, shop, { id: 's1', now: NOW });
  assert.deepEqual([saved.barcode, saved.offCode], [null, '200123']);
  assert.equal(N.checkFoodRecord(saved), true);
  assert.equal(O.ownFood(shop, [saved]), saved, 'picked again: your own food');
  assert.equal(O.ownFood(O.mapProduct(fixture('v2-product-nutella.json').product), [saved]), null);
  assert.equal(N.checkFoodRecord({ ...saved, offCode: 'abc' }), false);
  assert.equal(N.checkFoodRecord({ ...saved, offCode: 200123 }), false);
  assert.equal('offCode' in O.savedFood(N.readFood({ ...O.draftOf(O.mapProduct(fixture('v2-product-nutella.json').product)), needMacros: true }).food, O.mapProduct(fixture('v2-product-nutella.json').product), { id: 'n', now: NOW }), false, 'a real barcode needs none');
  assert.deepEqual([old.checkFood(saved), old.fileFood(saved)], [true, true], 'an older copy keeps it');
});

test('the checks (review S1): an entry\'s bad fibre, its file limit, a meal item\'s fibre, perOf\'s label rule', () => {
  const e = entry(usBar, 1, 'serving');
  for (const bad of [-1, '4', null, NaN]) assert.equal(N.checkEntry({ ...e, fibre: bad }), false, String(bad));
  const file = N.readNutrition({ entries: [{ ...e, fibre: 50001 }, { ...e, id: 'ok', fibre: 50000 }] });
  assert.deepEqual([file.skipped.entries, file.data.entries.map(x => x.id)], [1, ['ok']], 'an entry\'s fibre within the largest entry');
  const meal = N.makeMeal({ id: 'm1', name: 'M', items: [N.mealItemFromEntry(e)], now: NOW });
  assert.equal(N.checkMeal(meal), true);
  assert.equal(N.checkMeal({ ...meal, items: [{ ...meal.items[0], fibre: null }] }), false, 'as entries: no fibre: null');
  for (const [rule, kept] of [[true, true], [false, false], [null, null], ['yes', null], [undefined, null]]) {
    assert.equal(N.perOf({ ...usBar, nutrients: { ...usBar.nutrients, fibreInCarbs: rule } }).nutrients.fibreInCarbs, kept, String(rule));
  }
});

// ---------- the merge with the barcode scan (2f, D171) ----------
const B = require(path.join(root, 'nutrition-barcode.js'));
// An 8-digit code good both as an EAN-8 and as a UPC-E (D161), found here rather than written down.
const bothWays = (() => {
  for (let n = 1000; n < 1e6; n++) {
    const body = `0${String(n).padStart(6, '0')}`;
    const eight = body + B.checkDigit(body);
    const upcA = B.expandUpcE(eight);
    if (upcA && B.checkDigit(upcA.slice(0, -1)) === upcA.slice(-1)) return eight;
  }
  return null;
})();

test('one barcode rule (D171): the food search reads every code exactly as the scanner does', () => {
  // Typed codes of every kind, good and bad: the stored form is always nutritionBarcode.read's GTIN, or nothing.
  const codes = ['3017620422003', '016000275287', '0016000275287', '96385074', '40170725', '04252614', '04963406', '0049000006346',
    ' 5 000159-407236 ', '14252614', '5000159407237', '00000000', '0000000000000', '1234', 'abc', '', bothWays];
  for (let n = 0; n < 400; n++) codes.push(String(Math.floor(Math.random() * 1e8)).padStart(8, '0'), String(Math.floor(Math.random() * 1e12)).padStart(12, '0'));
  for (const code of codes) {
    const read = B.read(code);
    assert.equal(O.barcodeKey(code), read.ok ? read.gtin : null, code);
  }
  // A UPC-E (number system 0 only) is kept as its UPC-A, typed or picked from a search (it was refused before the merge).
  assert.equal(O.barcodeKey('04252614'), '0042100005264');
  assert.equal(O.barcodeKey('14252614'), B.read('14252614').ok ? B.read('14252614').gtin : null, 'number system 1 is never a UPC-E');
  assert.equal(O.mapProduct({ code: '04963406', product_name: 'Cola can' }).barcode, '0049000006346', 'a product filed under its UPC-E');
  // Sent: an EAN-8 as scanned (D139), a UPC-E as its UPC-A (13 digits: Open Food Facts files 12 and 13 the same), else 13.
  assert.deepEqual(['96385074', '04252614', '042100005264', '3017620422003', 'x'].map(O.sentCode), ['96385074', '0042100005264', '0042100005264', '3017620422003', null]);
  // The 8 digits a UPC-A may also be filed under, only when they are not a good EAN-8 as well.
  assert.equal(O.upcEAlias('0049000006346'), '04963406');
  assert.equal(O.upcEAlias('3017620422003'), null);
  assert.ok(bothWays, 'such a code exists');
  assert.equal(O.upcEAlias(`0${B.expandUpcE(bothWays)}`), null, 'an alias that is also an EAN-8 is never tried');
});

test('your own food for a result is found as a scan finds it: by any of the code\'s 13-digit forms (D161)', () => {
  const upcA = `0${B.expandUpcE(bothWays)}`;
  const mine = { id: 'mine', name: 'Mine', barcode: `00000${bothWays}`, lastUsedAt: null, updatedAt: NOW };
  assert.equal(O.ownFood({ code: upcA, barcode: upcA }, [mine]), mine, 'kept as its EAN-8, listed as its UPC-A');
  assert.equal(O.ownFood({ code: '3017620422003', barcode: '3017620422003' }, [mine]), null);
});

test('the scanner\'s lookup (D171): lookupBarcode\'s answers in the scanner\'s four outcomes, the scanned code kept', async () => {
  const answers = { '/0016000275287.json': () => response(200, fixture('v2-product-cheerios.json')), '/5000000000005.json': () => response(404, fixture('v2-not-found.json')),
    '/3017620422003.json': () => response(503, {}) };
  const fetch = fakeFetch(url => Object.entries(answers).find(([key]) => url.includes(key))?.[1]() ?? response(404, fixture('v2-not-found.json')));
  let online = true;
  const client = O.makeClient({ fetch, now: () => 0, onLine: () => online });
  const found = await client.scanLookup('016000275287');
  assert.deepEqual([found.status, found.food.name, found.food.barcode, Array.isArray(found.food.missing)], ['found', 'Cheerios', '0016000275287', true], 'the mapped product, for the check screen');
  assert.deepEqual(await client.scanLookup('5000000000005'), { status: 'not-found' });
  assert.deepEqual(await client.scanLookup('3017620422003'), { status: 'error', message: O.messages.busy });
  assert.deepEqual(await client.scanLookup('5000000000008'), { status: 'error', message: 'That number doesn\'t look right. Check the last digit.' });
  const sent = fetch.calls.length;
  online = false;
  assert.deepEqual(await client.scanLookup('016000275287'), { status: 'offline' });
  assert.equal(fetch.calls.length, sent, 'offline: nothing sent');
  // The same limit as the search: 15 reads a minute, then the limit's own words.
  const tight = O.makeClient({ fetch, now: () => 0, onLine: () => true, limiter: O.makeLimiter({ reads: 1 }) });
  await tight.scanLookup('016000275287');
  assert.deepEqual(await tight.scanLookup('016000275287'), { status: 'error', message: 'That\'s the most lookups for a minute. Try again in 60 seconds.' });
  // Every answer the scanner's own adapter accepts (nutritionBarcode.lookup) comes through unchanged.
  for (const code of ['016000275287', '5000000000005', '3017620422003']) {
    const outcome = await O.makeClient({ fetch, now: () => 0, onLine: () => true }).scanLookup(code);
    assert.deepEqual(await B.lookup(code, { lookupBarcode: async () => outcome }), outcome.status === 'found' ? { status: 'found', food: outcome.food } : outcome);
  }
  assert.deepEqual(O.scanOutcome(undefined), { status: 'error', message: null });
});

test('a UPC-A not found is asked for once more under its UPC-E (D171), within the same limit', async () => {
  const fetch = fakeFetch(url => (url.includes('/04963406.json') ? response(200, { code: '04963406', status: 1, product: { code: '04963406', product_name: 'Cola can', nutriments: { 'energy-kcal_100g': 42 } } })
    : response(404, fixture('v2-not-found.json'))));
  const client = O.makeClient({ fetch, now: () => 0, onLine: () => true });
  const got = await client.scanLookup('049000006346');
  assert.deepEqual([got.status, got.food.name, got.food.barcode], ['found', 'Cola can', '0049000006346'], 'the scanned code is the one kept');
  assert.deepEqual(fetch.calls.map(c => c.url.match(/product\/(\d+)\.json/)[1]), ['0049000006346', '04963406']);
  // Not found either way: not found, after two reads. A code with no UPC-E, or whose UPC-E is also an EAN-8: one read.
  const none = fakeFetch(() => response(404, fixture('v2-not-found.json')));
  const c2 = O.makeClient({ fetch: none, now: () => 0, onLine: () => true });
  assert.deepEqual(await c2.scanLookup('049000006346'), { status: 'not-found' });
  assert.deepEqual(await c2.scanLookup('5000000000005'), { status: 'not-found' });
  assert.deepEqual(await c2.scanLookup(B.expandUpcE(bothWays)), { status: 'not-found' });
  assert.equal(none.calls.length, 4);
  // No read left for the second try: the first answer stands.
  const c3 = O.makeClient({ fetch: none, now: () => 0, onLine: () => true, limiter: O.makeLimiter({ reads: 1 }) });
  assert.deepEqual(await c3.scanLookup('049000006346'), { status: 'not-found' });
  // An error on the first read is never retried under the other code.
  const busy = fakeFetch(() => response(503, {}));
  assert.equal((await O.makeClient({ fetch: busy, now: () => 0, onLine: () => true }).scanLookup('049000006346')).status, 'error');
  assert.equal(busy.calls.length, 1);
});

test('the second try fits inside the lookup\'s own time (final review, optional 2): given what is left, or skipped', async () => {
  // The defaults: one lookup ends under the scanner's 15 s, the second try's 8 s included.
  assert.ok(O.settings.lookupTotalMs < B.settings.lookupMs, 'the lookup gives up before the scanner does');
  // Late first answer (12 s of the 14 used): too little left, so no second read, and the answer is not found.
  let clock = 0;
  const late = fakeFetch(() => { clock += 12000; return response(404, fixture('v2-not-found.json')); });
  assert.deepEqual(await O.makeClient({ fetch: late, now: () => clock, onLine: () => true }).scanLookup('049000006346'), { status: 'not-found' });
  assert.equal(late.calls.length, 1, 'no second read with 2 s left');
  // With time left, the second read is sent and is given only what is left (real time, small numbers): the first
  // answers "not found" at 300 ms, the second never does. 400 ms each would end at 700 ms; the lookup ends near 600 ms,
  // so a scanner limit of 650 ms gets "not found", not "didn't answer".
  const wait = ms => new Promise(done => setTimeout(done, ms));
  const hang = fakeFetch(async (url, options) => {
    if (hang.calls.length === 1) { await wait(300); return response(404, fixture('v2-not-found.json')); }
    return new Promise((done, fail) => options.signal?.addEventListener('abort', () => fail(new Error('aborted'))));
  });
  const client = O.makeClient({ fetch: hang, now: () => Date.now(), onLine: () => true, timeoutMs: 400, lookupTotalMs: 600, secondLeastMs: 100 });
  const started = Date.now();
  assert.deepEqual(await B.lookup('049000006346', { lookupBarcode: code => client.scanLookup(code) }, 650), { status: 'not-found' });
  assert.equal(hang.calls.length, 2, 'the second read was sent');
  assert.ok(Date.now() - started < 650, `ended at ${Date.now() - started} ms`);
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
  console.log(`PASS: food search, ${passed.length} tests.`);
})();
