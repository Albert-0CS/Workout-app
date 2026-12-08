// Tests for barcodes on the Nutrition tab (step 2f, 2026-12-05): the pure rules in nutrition-barcode.js (check digits,
// UPC-E, the 13-digit form, refusing other formats and bad input, the My foods match, two reads in a row, the online
// lookup's outcomes, the form's starting values), a food's barcode field through the backup and an older copy of the
// app, and the offline worker's cache for the reader. Run: node tools/test-barcode.cjs (verify-project.cjs runs it too).
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.join(__dirname, '..');
const B = require(path.join(root, 'nutrition-barcode.js'));
const N = require(path.join(root, 'nutrition-data.js'));

const passed = [];
const pending = [];
const test = (name, run) => {
  const result = run();
  if (result && typeof result.then === 'function') pending.push(result.then(() => passed.push(name), error => { error.message = `${name}: ${error.message}`; throw error; }));
  else passed.push(name);
};
const NOW = '2026-12-05T08:00:00.000Z';

test('check digits: GS1 mod 10 for EAN-13, EAN-8 and UPC-A', () => {
  assert.equal(B.checkDigit('500015940723'), '6');
  assert.equal(B.checkDigit('03600029145'), '2', 'UPC-A 036000291452');
  assert.equal(B.checkDigit('4017072'), '5', 'EAN-8 40170725');
  assert.equal(B.checkDigit('400638133393'), '1', 'EAN-13 4006381333931');
  assert.equal(B.checkDigit('000000000000'), '0');
});

test('EAN-13: the build order\'s example passes, one digit off fails', () => {
  assert.deepEqual(B.read('5000159407236'), { ok: true, format: 'ean_13', gtin: '5000159407236', lookup: '5000159407236', also: [] });
  assert.equal(B.read('5000159407237').ok, false);
  assert.equal(B.read('5000159407237').error, 'That number doesn\'t look right. Check the last digit.');
  assert.equal(B.read('5000159407236', 'ean_13').gtin, '5000159407236');
  assert.equal(B.read('5000159407236', 'EAN_13').gtin, '5000159407236', 'ZXing\'s names are read too');
});

test('UPC-A is kept as 13 digits with a leading 0, and sent as scanned', () => {
  assert.deepEqual(B.read('036000291452'), { ok: true, format: 'upc_a', gtin: '0036000291452', lookup: '036000291452', also: [] });
  assert.equal(B.read('036000291452', 'upc_a').gtin, '0036000291452');
  assert.equal(B.read('0036000291452', 'upc_a').lookup, '036000291452', 'a reader that gives 13 digits for a UPC-A');
  assert.equal(B.read('036000291453', 'upc_a').ok, false);
  // The same product read as EAN-13 or UPC-A, scanned or typed, gives the same 13 digits.
  assert.equal(B.read('0036000291452').gtin, B.read('036000291452').gtin);
  assert.equal(B.read('0036000291452', 'ean_13').gtin, B.read('036000291452', 'upc_a').gtin);
});

test('EAN-8 is left-padded to 13 digits', () => {
  const code = B.read('40170725', 'ean_8');
  assert.deepEqual([code.ok, code.gtin, code.lookup], [true, '0000040170725', '40170725']);
  assert.equal(B.read('40170726', 'ean_8').ok, false);
  assert.equal(B.isGtin(code.gtin), true, 'the padded form still checks');
});

test('UPC-E is expanded to UPC-A by its last digit, then kept as 13 digits', () => {
  // The four expansion rules (number system, six digits, check):
  assert.equal(B.expandUpcE('01234505'), '012000003455', 'last digit 0 to 2: manufacturer d1 d2 d6 0 0, item 0 0 d3 d4 d5');
  assert.equal(B.expandUpcE('01234531'), '012300000451', 'last digit 3');
  assert.equal(B.expandUpcE('01234543'), '012340000053', 'last digit 4');
  assert.equal(B.expandUpcE('04252614'), '042100005264', 'last digit 5 to 9');
  assert.equal(B.expandUpcE('11234562'), null, 'number system 1 is refused (D160): its table is EAN-13\'s left half');
  assert.equal(B.expandUpcE('21234565'), null, 'number system 2 is not UPC-E');
  assert.equal(B.expandUpcE('0123456'), null);
  assert.equal(B.expandUpcE(12345678), null);
  // The check digit is the UPC-A's.
  for (const code of ['01234505', '01234531', '01234543', '04252614']) {
    const upcA = B.expandUpcE(code);
    assert.equal(B.checkDigit(upcA.slice(0, -1)), code[7], `${code}: check digit of ${upcA}`);
  }
  const read = B.read('04252614', 'upc_e');
  assert.deepEqual([read.ok, read.gtin, read.lookup], [true, '0042100005264', '042100005264'], 'sent as its UPC-A, since 8 digits would be taken for an EAN-8');
  assert.equal(B.read('04252615', 'upc_e').ok, false, 'a wrong check digit');
  // A reader that gives a UPC-E already expanded (the mended ZXing does): 12 digits, number system 0 only, checked.
  assert.deepEqual([B.read('042100005264', 'upc_e').gtin, B.read('042100005264', 'upc_e').format], ['0042100005264', 'upc_e']);
  assert.equal(B.read('042100005265', 'upc_e').ok, false);
  // Number systems 1 and 5, each with a right check digit, so only the number-system rule refuses them.
  for (const body of ['11234500006', '51234500006']) {
    const twelve = body + B.checkDigit(body);
    assert.equal(B.read(twelve).ok, true, `${twelve} is a good UPC-A`);
    assert.equal(B.read(twelve, 'upc_e').ok, false, `${twelve} is never a UPC-E`);
  }
  assert.equal(B.read('11234562', 'upc_e').ok, false, 'number system 1 scanned');
  // A scanned UPC-E and the typed UPC-A on the same pack match one food.
  assert.equal(read.gtin, B.read('042100005264').gtin);
});

test('typed 8 digits: an EAN-8 first, else a UPC-E; when both check, both forms are kept for the match', () => {
  assert.equal(B.read('40170725').format, 'ean_8');
  const upcE = B.read('04252614');
  assert.deepEqual([upcE.format, upcE.gtin], ['upc_e', '0042100005264'], '04252614 fails as an EAN-8 and checks as a UPC-E');
  // Codes valid only as a UPC-E read as one; the format follows the EAN-8 check.
  for (const code of ['01234505', '01234531', '01234543']) assert.equal(B.read(code).format, B.read(code, 'ean_8').ok ? 'ean_8' : 'upc_e', code);
  // Find 8 digits that check both ways, to be sure the case is covered: the EAN-8 comes first, the UPC-E form is kept too.
  let ambiguous = null;
  for (let n = 0; n < 2000 && !ambiguous; n++) {
    const body = `0${String(n).padStart(6, '0')}`;
    const code = body + B.checkDigit(body);
    if (B.read(code, 'ean_8').ok && B.read(code, 'upc_e').ok && B.read(code, 'ean_8').gtin !== B.read(code, 'upc_e').gtin) ambiguous = code;
  }
  assert.ok(ambiguous, 'some 8 digits check as an EAN-8 and as a UPC-E');
  const read = B.read(ambiguous);
  assert.equal(read.format, 'ean_8');
  assert.ok(read.also.includes(`0${B.expandUpcE(ambiguous)}`));
});

test('only the four formats, and bad input refused with a plain message', () => {
  for (const format of ['qr_code', 'code_128', 'code_39', 'itf', 'data_matrix', 'pdf417', 'aztec', 'codabar', 'unknown', 'QR_CODE', 'RSS_14']) {
    assert.equal(B.read('5000159407236', format).ok, false, format);
  }
  assert.equal(B.read('5000159407236', 'qr_code').error, 'Only food barcodes can be read: EAN-13, EAN-8, UPC-A and UPC-E.');
  // The right digits under the wrong format's length.
  assert.equal(B.read('5000159407236', 'ean_8').ok, false);
  assert.equal(B.read('40170725', 'ean_13').ok, false);
  assert.equal(B.read('036000291452', 'ean_13').ok, false);
  assert.equal(B.read('42100005264', 'upc_a').ok, false, '11 digits');
  const typed = {
    '': 'Type the barcode number.', '   ': 'Type the barcode number.',
    '12345': 'Type the 8, 12 or 13 digits under the bars.', '50001594072361': 'Type the 8, 12 or 13 digits under the bars.',
    '500015940723a': 'Type the 8, 12 or 13 digits under the bars.', '５０００１５９４０７２３６': 'Type the 8, 12 or 13 digits under the bars.',
    '5000159407236.': 'Type the 8, 12 or 13 digits under the bars.', '-5000159407236e0': 'Type the 8, 12 or 13 digits under the bars.',
    '0000000000000': 'That number doesn\'t look right. Check the last digit.', '00000000': 'That number doesn\'t look right. Check the last digit.',
  };
  for (const [text, error] of Object.entries(typed)) assert.deepEqual(B.read(text), { ok: false, error }, JSON.stringify(text));
  for (const value of [null, undefined, 5000159407236, {}, []]) assert.equal(B.read(value).ok, false, String(value));
  // Spaces and hyphens typed from the pack are ignored.
  assert.equal(B.read(' 5 000159 407236 ').gtin, '5000159407236');
  assert.equal(B.read('0-36000-29145-2').gtin, '0036000291452');
  // A scanned value is taken exactly (no spaces inside).
  assert.equal(B.read('5 000159 407236', 'ean_13').ok, false);
  assert.equal(B.fromZxing('EAN_13'), 'ean_13');
  assert.equal(B.fromZxing('UPC_E'), 'upc_e');
  assert.equal(B.fromZxing('QR_CODE'), null);
  assert.equal(B.fromZxing(undefined), null);
  assert.deepEqual(B.formats, ['ean_13', 'ean_8', 'upc_a', 'upc_e']);
});

test('isGtin and show: the stored form', () => {
  assert.equal(B.isGtin('5000159407236'), true);
  assert.equal(B.isGtin('5000159407237'), false);
  assert.equal(B.isGtin('036000291452'), false, '12 digits are not the stored form');
  assert.equal(B.isGtin('0000000000000'), false);
  assert.equal(B.isGtin(null), false);
  assert.equal(B.show('5000159407236'), '5 000159 407236');
  assert.equal(B.show(null), '');
});

const food = (id, barcode, extra = {}) => ({ id, v: 1, name: id, brand: null, base: 'g', nutrients: { kcal: 370, protein: 13, carbs: 60, fat: 7 }, servings: [],
  lastAmount: null, barcode, source: 'own', createdAt: NOW, updatedAt: NOW, lastUsedAt: null, useCount: 0, ...extra });

test('My foods first: the food with that code, the one used last of several, and the other form of typed 8 digits', () => {
  const foods = [food('oats', '5000159407236'), food('cola', '0036000291452'), food('none', null), food('old', undefined), food('mints', '0000040170725')];
  assert.equal(B.findOwn(foods, B.read('5000159407236')).id, 'oats');
  assert.equal(B.findOwn(foods, B.read('036000291452', 'upc_a')).id, 'cola', 'UPC-A scanned finds the food saved from its EAN-13');
  assert.equal(B.findOwn(foods, B.read('0036000291452', 'ean_13')).id, 'cola');
  assert.equal(B.findOwn(foods, B.read('40170725', 'ean_8')).id, 'mints');
  assert.equal(B.findOwn(foods, B.read('4006381333931')), null, 'not in My foods');
  assert.equal(B.findOwn(foods, B.read('bad')), null);
  assert.equal(B.findOwn(null, B.read('5000159407236')), null);
  // Several with one code: the one used last, then the one changed last.
  const twins = [food('a', '5000159407236', { lastUsedAt: '2026-12-01T00:00:00Z' }), food('b', '5000159407236', { lastUsedAt: '2026-12-04T00:00:00Z' }), food('c', '5000159407236')];
  assert.equal(B.findOwn(twins, B.read('5000159407236')).id, 'b');
  const changed = [food('a', '5000159407236', { updatedAt: '2026-12-01T00:00:00Z' }), food('b', '5000159407236', { updatedAt: '2026-12-03T00:00:00Z' })];
  assert.equal(B.findOwn(changed, B.read('5000159407236')).id, 'b');
  // Typed 8 digits that check both ways: an EAN-8 food wins over a UPC-E food; the UPC-E food is found when it is the only one.
  let ambiguous = null;
  for (let n = 0; !ambiguous; n++) { const body = `0${String(n).padStart(6, '0')}`; const code = body + B.checkDigit(body); if (B.read(code).also?.length) ambiguous = code; }
  const read = B.read(ambiguous);
  const asUpcE = food('upce', read.also[0]);
  const asEan8 = food('ean8', read.gtin, { lastUsedAt: '2026-01-01T00:00:00Z' });
  assert.equal(B.findOwn([asUpcE], read).id, 'upce');
  assert.equal(B.findOwn([{ ...asUpcE, lastUsedAt: '2026-12-05T00:00:00Z' }, asEan8], read).id, 'ean8');
});

test('compressUpcE undoes expandUpcE for every number-system-0 UPC-E (all 1,000,000), and gives null for a UPC-A that is no UPC-E', () => {
  let usual = 0;
  for (let n = 0; n < 1000000; n++) {
    const six = String(n).padStart(6, '0');
    const upcA = B.expandUpcE(`0${six}0`).slice(0, 11);
    const code = `0${six}${B.checkDigit(upcA)}`;
    const full = B.expandUpcE(code);
    const back = B.compressUpcE(full);
    if (back === null || B.expandUpcE(back) !== full) assert.fail(`${code} -> ${full} -> ${back}`);
    if (!B.upcEForms(full).includes(code)) assert.fail(`${code} missing from the forms of ${full}`);
    if (back === code) usual++;
  }
  assert.equal(usual, 910000, 'the same 8 digits back, except where one UPC-A has two spellings (checked above to expand alike)');
  assert.equal(B.compressUpcE('036000291452'), null, 'an ordinary UPC-A');
  assert.equal(B.compressUpcE('112345000062'), null, 'number system 1');
  assert.equal(B.compressUpcE('04210000526'), null);
  const twin = B.expandUpcE('01200000').slice(0, 11);
  assert.ok(B.upcEForms(twin + B.checkDigit(twin)).length >= 2, 'ab00000c and ab00003c (and more) spell the same UPC-A');
});

test('review 1 S1: 8 digits that check as an EAN-8 and as a UPC-E find the food however the pack was first read', () => {
  // 00000116: typed, it is kept as the EAN-8; the camera reads the same can as the UPC-E it is.
  const typed = B.read('00000116');
  assert.deepEqual([typed.format, typed.gtin], ['ean_8', '0000000000116']);
  const scannedE = B.read(B.expandUpcE('00000116'), 'upc_e');
  assert.deepEqual([scannedE.format, scannedE.gtin], ['upc_e', '0000100000016']);
  assert.ok(scannedE.also.includes('0000000000116'), 'the scanned UPC-E also looks for the EAN-8 form');
  assert.ok(B.read('00000116', 'upc_e').also.includes('0000000000116'), 'and so does an 8-digit UPC-E from a native reader');
  assert.ok(B.read('00000116', 'ean_8').also.includes('0000100000016'), 'a scanned EAN-8 also looks for the UPC-E form');
  const saved = food('can', typed.gtin);
  assert.equal(B.findOwn([saved], scannedE)?.id, 'can', 'typed first, scanned later: found');
  assert.equal(B.findOwn([food('can', scannedE.gtin)], typed)?.id, 'can', 'scanned first, typed later: found');
  // Codes with one form only gain nothing.
  assert.deepEqual(B.read('5000159407236').also, []);
  assert.deepEqual(B.read('036000291452').also, []);
  assert.deepEqual(B.read('04252614', 'upc_e').also, [], '04252614 does not check as an EAN-8');
});

test('the reads must come close together, and the band and the problem words are what the scanner uses', () => {
  const same = B.steady();
  const a = B.read('5000159407236', 'ean_13');
  assert.equal(same.push(a, 1000), null);
  assert.equal(same.push(a, 1000 + B.settings.sameWithinMs + 1), null, 'a first read too long ago does not count');
  assert.equal(same.push(a, 1000 + B.settings.sameWithinMs + 200), a, 'the next one soon after does');
  assert.equal(B.settings.sameWithinMs, 1500);
  // The band: 90 % of the width, 40 % of the height, at most 1,280 px wide (D164).
  assert.deepEqual(B.band(1080, 1920), { sx: 54, sy: 576, sw: 972, sh: 768, w: 972, h: 768 }, 'a phone held upright at 1920 x 1080');
  assert.deepEqual(B.band(1920, 1080), { sx: 96, sy: 324, sw: 1728, sh: 432, w: 1280, h: 320 }, 'sideways: scaled to 1,280 wide');
  assert.deepEqual(B.band(720, 1280), { sx: 36, sy: 384, sw: 648, sh: 512, w: 648, h: 512 });
  assert.equal(B.band(0, 720), null, 'no frame yet');
  assert.equal(B.band(NaN, 720), null);
  assert.equal(B.settings.bandMostPx, 1280);
  // The words for each way the camera can fail (D148).
  const words = {
    NotAllowedError: 'Camera access is off. You can type the barcode instead, or allow it in Settings, Apps, Safari, Camera.',
    SecurityError: 'Camera access is off. You can type the barcode instead, or allow it in Settings, Apps, Safari, Camera.',
    NotFoundError: 'No camera was found. Type the barcode instead.', OverconstrainedError: 'No camera was found. Type the barcode instead.',
    NoCamera: 'No camera was found. Type the barcode instead.',
    NoApi: 'The camera can\'t be used in this browser. Type the barcode instead.',
    LibraryError: 'The barcode reader couldn\'t load. Open Nutrition once with a signal so it\'s saved on this phone, or type the barcode.',
    NotReadableError: 'The camera couldn\'t start. It may be in use by another app. Type the barcode instead, or try again.',
    Ended: 'The camera couldn\'t start. It may be in use by another app. Type the barcode instead, or try again.',
    undefined: 'The camera couldn\'t start. It may be in use by another app. Type the barcode instead, or try again.',
  };
  for (const [name, text] of Object.entries(words)) assert.equal(B.problemText(name === 'undefined' ? undefined : name), text, name);
});

test('two reads in a row of the same code count; a different code starts again; an empty frame is skipped', () => {
  const same = B.steady();
  const a = B.read('5000159407236', 'ean_13');
  const b = B.read('036000291452', 'upc_a');
  assert.equal(same.push(a), null);
  assert.equal(same.push(null), null, 'a frame with nothing read');
  assert.equal(same.push(a), a, 'the second read of a counts');
  same.reset();
  assert.equal(same.push(a), null);
  assert.equal(same.push(b), null, 'a different code starts again');
  assert.equal(same.push(a), null);
  assert.equal(same.push(a), a);
  assert.equal(same.push({ ok: false }), null);
  assert.equal(B.settings.sameReads, 2);
  assert.ok(B.settings.frameMs >= 140 && B.settings.frameMs <= 200, 'about 6 frames a second');
});

test('the online lookup: the four answers pass through, and anything else is "unavailable" or an error, never a throw', async () => {
  const asked = [];
  const api = answer => ({ lookupBarcode(code) { asked.push(code); return typeof answer === 'function' ? answer() : answer; } });
  const found = { name: 'Oats', nutrients: { kcal: 370, protein: 13, carbs: 60, fat: 7 } };
  assert.deepEqual(await B.lookup('5000159407236', api({ status: 'found', food: found })), { status: 'found', food: found });
  assert.deepEqual(await B.lookup('5000159407236', api(Promise.resolve({ status: 'not-found' }))), { status: 'not-found' });
  assert.deepEqual(await B.lookup('5000159407236', api({ status: 'offline' })), { status: 'offline' });
  assert.deepEqual(await B.lookup('5000159407236', api({ status: 'error', message: '  Open Food Facts is busy. Try again in a minute, or add the food yourself. ' })),
    { status: 'error', message: 'Open Food Facts is busy. Try again in a minute, or add the food yourself.' });
  assert.deepEqual(asked, ['5000159407236', '5000159407236', '5000159407236', '5000159407236'], 'the code is passed as given');
  // No lookup at all (this branch before the food search is merged): unavailable.
  assert.deepEqual(await B.lookup('5000159407236', undefined), { status: 'unavailable' });
  assert.deepEqual(await B.lookup('5000159407236', {}), { status: 'unavailable' });
  assert.deepEqual(await B.lookup('5000159407236', { lookupBarcode: 'yes' }), { status: 'unavailable' });
  // Odd answers.
  assert.deepEqual(await B.lookup('x', api({ status: 'found' })), { status: 'error', message: null }, 'found without a food');
  assert.deepEqual(await B.lookup('x', api({ status: 'found', food: [1] })), { status: 'error', message: null });
  assert.deepEqual(await B.lookup('x', api({ status: 'error' })), { status: 'error', message: null });
  assert.deepEqual(await B.lookup('x', api({ status: 'error', message: 'x'.repeat(201) })), { status: 'error', message: null }, 'a long message is not shown');
  assert.deepEqual(await B.lookup('x', api({ status: 'error', message: { html: '<b>' } })), { status: 'error', message: null });
  assert.deepEqual(await B.lookup('x', api({ status: 'declined' })), { status: 'unavailable' });
  assert.deepEqual(await B.lookup('x', api(undefined)), { status: 'unavailable' });
  assert.deepEqual(await B.lookup('x', api('found')), { status: 'unavailable' });
  assert.deepEqual(await B.lookup('x', api(() => { throw new Error('boom'); })), { status: 'error', message: null }, 'a throw');
  assert.deepEqual(await B.lookup('x', api(() => Promise.reject(new TypeError('Failed to fetch')))), { status: 'error', message: null }, 'a rejection');
  // A lookup that never answers is stopped.
  const started = Date.now();
  assert.deepEqual(await B.lookup('x', api(() => new Promise(() => {})), 50), { status: 'error', message: null });
  assert.ok(Date.now() - started < 1000);
  // `this` is the adapter (a method may use its own state).
  const adapter = { prefix: 'ok', lookupBarcode(code) { return { status: 'error', message: `${this.prefix} ${code}` }; } };
  assert.deepEqual(await B.lookup('123', adapter), { status: 'error', message: 'ok 123' });
});

test('what the new food form says for each outcome', () => {
  assert.match(B.outcomeNote({ status: 'found' }), /^From Open Food Facts, entered by its contributors\./);
  assert.match(B.outcomeNote({ status: 'not-found' }), /isn't in Open Food Facts/);
  assert.match(B.outcomeNote({ status: 'offline' }), /^No signal/);
  assert.equal(B.outcomeNote({ status: 'error', message: 'Busy.' }), 'Busy.');
  assert.match(B.outcomeNote({ status: 'error', message: null }), /didn't answer/);
  assert.match(B.outcomeNote({ status: 'unavailable' }), /next scan of this barcode finds it/);
  for (const status of ['found', 'not-found', 'offline', 'error', 'unavailable']) assert.ok(!/\u2014/.test(B.outcomeNote({ status })), 'no em dash');
});

test('the form starts from the lookup\'s food, and anything odd is left blank for you', () => {
  const draft = B.formDraft({ name: '  Rolled oats ', brand: 'Brand', base: 'g', nutrients: { kcal: 370.04, protein: 13, carbs: 60.26, fat: 7 }, servings: [{ label: '1 bowl', size: 40 }] });
  assert.deepEqual(draft, { name: 'Rolled oats', brand: 'Brand', base: 'g', kcal: '370', protein: '13', carbs: '60.3', fat: '7', servings: [{ label: '1 bowl', size: '40' }] });
  // The draft goes through the form's own check on Save.
  const read = N.readFood(draft);
  assert.equal(read.ok, true);
  assert.deepEqual(read.food.nutrients, { kcal: 370, protein: 13, carbs: 60.3, fat: 7 });
  const odd = B.formDraft({ name: 7, brand: null, base: 'cup', nutrients: { kcal: -5, protein: NaN, carbs: '60', fat: Infinity }, servings: 'x' });
  assert.deepEqual(odd, { name: '', brand: '', base: 'g', kcal: '', protein: '', carbs: '', fat: '', servings: [{ label: '', size: '' }] });
  assert.equal(N.readFood(odd).ok, false, 'a blank name is asked for');
  assert.deepEqual(B.formDraft(null).servings, [{ label: '', size: '' }]);
  assert.equal(B.formDraft({ name: 'x'.repeat(300) }).name.length, 120);
  assert.deepEqual(B.formDraft({ name: 'Bar', base: 'serving', nutrients: { kcal: 200 }, servings: [{ label: '1 bar', size: 45 }] }).servings, [{ label: '1 bar', size: '' }]);
  assert.equal(B.formDraft({ servings: Array.from({ length: 9 }, (_, i) => ({ label: `s${i}`, size: 1 })) }).servings.length, 5);
});

// ---------- the vendored reader itself, in Node, on barcodes drawn here from the GS1 patterns ----------
const L = ['0001101', '0011001', '0010011', '0111101', '0100011', '0110001', '0101111', '0111011', '0110111', '0001011'];
const R = L.map(p => [...p].map(b => (b === '1' ? '0' : '1')).join(''));
const G = R.map(p => [...p].reverse().join(''));
const parity13 = ['LLLLLL', 'LLGLGG', 'LLGGLG', 'LLGGGL', 'LGLLGG', 'LGGLLG', 'LGGGLL', 'LGLGLG', 'LGLGGL', 'LGGLGL'];
const parityE = ['EEEOOO', 'EEOEOO', 'EEOOEO', 'EEOOOE', 'EOEEOO', 'EOOEEO', 'EOOOEE', 'EOEOEO', 'EOEOOE', 'EOOEOE'];
const bars = (kind, code) => {
  if (kind === 'upca') return bars('ean13', `0${code}`);
  if (kind === 'ean13') return `101${[...code.slice(1, 7)].map((d, i) => (parity13[code[0]][i] === 'L' ? L : G)[d]).join('')}01010${[...code.slice(7)].map(d => R[d]).join('')}101`;
  if (kind === 'ean8') return `101${[...code.slice(0, 4)].map(d => L[d]).join('')}01010${[...code.slice(4)].map(d => R[d]).join('')}101`;
  // Number system 1 is drawn with its own (inverted) table, so the reader can be shown refusing it.
  if (kind === 'upce') return `101${[...code.slice(1, 7)].map((d, i) => ((parityE[code[7]][i] === 'O') === (code[0] === '0') ? L : G)[d]).join('')}010101`;
  if (kind === 'code128') return '11010010000' + '11001101100'.repeat(4) + '1100011101011'; // a Code 128 look-alike: never one of the four
  throw new Error(kind);
};
// Draws modules (1 bar, 0 space) with white margins (in modules) and reads them. right: 0 means the picture ends at the
// last module drawn (the code's right end is outside the frame).
function draw(Z, reader, pattern, { left = 20, right = 20, unit = 3 } = {}) {
  const width = (pattern.length + left + right) * unit;
  const height = 30;
  const pixels = new Uint8ClampedArray(width * height).fill(255);
  for (let y = 0; y < height; y++) [...pattern].forEach((bit, i) => { if (bit === '1') pixels.fill(0, y * width + (left + i) * unit, y * width + (left + i + 1) * unit); });
  return B.decodeZxing(reader, Z, new Z.RGBLuminanceSource(pixels, width, height));
}
const reverse = pattern => [...pattern].reverse().join('');
const whiten = (pattern, from, to) => pattern.slice(0, from) + '0'.repeat(to - from) + pattern.slice(to);
const withCheck = body => body + B.checkDigit(body);
// A random-looking but repeatable stream of digits.
let seed = 12345;
const digit = () => { seed = (seed * 1103515245 + 12345) % 2147483648; return Math.floor((seed / 2147483648) * 10); };
const digits = n => Array.from({ length: n }, digit).join('');
function zxing() {
  const Z = require(path.join(root, B.library.file));
  const hints = new Map();
  hints.set(Z.DecodeHintType.POSSIBLE_FORMATS, ['EAN_13', 'EAN_8', 'UPC_A', 'UPC_E'].map(name => Z.BarcodeFormat[name]));
  const reader = new Z.MultiFormatReader();
  reader.setHints(hints);
  return { Z, reader, mended: B.fixZxingUpcE(reader, Z) };
}

test('ZXing 0.23.0 (vendored) reads the four formats once its UPC-E reader is mended (D143), and the codes come out in the stored form', () => {
  const quiet = console.warn;
  console.warn = () => {};
  try {
    const { Z, reader, mended } = zxing();
    assert.equal(mended, true, 'the UPC-E reader was found, mended, and read a UPC-E drawn in memory');
    assert.equal(B.fixZxingUpcE({ readers: [] }, Z), false, 'a reader without UPC-E: leave UPC-E out');
    const cases = [['ean13', '5000159407236', 'ean_13', '5000159407236'], ['ean13', '4006381333931', 'ean_13', '4006381333931'],
      ['upca', '036000291452', 'upc_a', '0036000291452'], ['ean8', '40170725', 'ean_8', '0000040170725'],
      ['upce', '04252614', 'upc_e', '0042100005264'], ['upce', '01234505', 'upc_e', '0012000003455'], ['upce', '01234531', 'upc_e', '0012300000451'],
      ['upce', '01234543', 'upc_e', '0012340000053'], ['upce', '01234565', 'upc_e', '0012345000065']];
    for (const [kind, code, format, gtin] of cases) {
      for (const flip of [false, true]) {
        const pattern = flip ? reverse(bars(kind, code)) : bars(kind, code);
        const read = draw(Z, reader, pattern);
        assert.deepEqual([read?.ok, read?.format, read?.gtin], [true, format, gtin], `${kind} ${code}${flip ? ' upside down' : ''}`);
      }
    }
    // Every check digit of a UPC-E reads (the library's own table had one wrong), right way up and upside down.
    for (let check = 0; check <= 9; check++) {
      let code = null;
      for (let n = 0; !code; n++) { const six = String(123450 + n).padStart(6, '0'); const a = B.expandUpcE(`0${six}0`).slice(0, 11); if (B.checkDigit(a) === String(check)) code = `0${six}${check}`; }
      for (const flip of [false, true]) assert.equal(draw(Z, reader, flip ? reverse(bars('upce', code)) : bars('upce', code))?.gtin, `0${B.expandUpcE(code)}`, `UPC-E ${code}${flip ? ' upside down' : ''}`);
    }
    assert.equal(draw(Z, reader, bars('code128', '')), null, 'other barcodes are not read at all');
    assert.equal(draw(Z, reader, bars('upce', '11234562')), null, 'UPC-E number system 1 is not read (D160)');
  } finally {
    console.warn = quiet;
  }
  // The replacement step on its own: what ZXing passes it, and refusals that fail ZXing's check instead of looping.
  assert.equal(B.upcEForZxing('04252614'), '042100005264');
  assert.equal(B.upcEForZxing('0425261'), '04210000526', 'without the check digit');
  for (const odd of ['11234562', '24252614', '0425', '', null, undefined, 42]) assert.equal(B.upcEForZxing(odd), '000000000001', String(odd));
  assert.equal(B.checkDigit('00000000000'), '0', 'so the refusal\'s check digit (1) is wrong');
});

test('reviews M1 and S1: a code partly seen, scratched, under glare or upside down reads right or not at all, never as another code', () => {
  const quiet = console.warn;
  console.warn = () => {};
  try {
    const { Z, reader } = zxing();
    const rightOrNothing = (read, wanted, label) => assert.ok(read === null || read.gtin === wanted, `${label}: read ${read?.gtin} (${read?.format}), wanted ${wanted} or nothing`);
    // The reviewers' examples.
    for (const code of ['7542375750294', '7893471742448']) {
      assert.equal(B.read(code).ok, true);
      for (let cut = 57; cut <= 95; cut += 2) rightOrNothing(draw(Z, reader, bars('ean13', code).slice(0, cut), { right: 0 }), code, `EAN-13 ${code} cut at module ${cut}`);
      rightOrNothing(draw(Z, reader, bars('ean13', code), { right: 0 }), code, `EAN-13 ${code} with no white on its right`);
    }
    const scratched = bars('ean13', '2179276567789');
    const at = scratched.indexOf('1', 85);
    rightOrNothing(draw(Z, reader, scratched.slice(0, at) + '0' + scratched.slice(at + 1)), '2179276567789', 'EAN-13 2179276567789 with one module scratched');
    assert.equal(draw(Z, reader, reverse(bars('upce', '00297370')))?.gtin, `0${B.expandUpcE('00297370')}`, 'UPC-E 00297370 upside down');
    assert.equal(draw(Z, reader, reverse(bars('upce', '04255806')))?.gtin, `0${B.expandUpcE('04255806')}`, 'UPC-E 04255806 upside down');
    rightOrNothing(draw(Z, reader, bars('upca', '717556450561').slice(0, 80), { right: 0 }), '0717556450561', 'UPC-A 717556450561 partly seen (once read as EAN-8)');
    // A sweep of random codes: the right end out of the picture, one module scratched in the last digit, glare over the
    // last 30 modules, each way up; and UPC-E upside down.
    let wrong = 0;
    let tried = 0;
    for (let n = 0; n < 150; n++) {
      const ean = withCheck(`${1 + (n % 9)}${digits(11)}`);
      const upca = withCheck(digits(11));
      const ean8 = withCheck(digits(7));
      for (const [kind, code, gtin] of [['ean13', ean, ean], ['upca', upca, `0${upca}`], ['ean8', ean8, `00000${ean8}`]]) {
        const whole = bars(kind, code);
        const last = whole.lastIndexOf('1', whole.length - 4);
        const variants = [
          [whole.slice(0, whole.length - 10), { right: 0 }],
          [whole.slice(0, last) + '0' + whole.slice(last + 1), {}],
          [whiten(whole, whole.length - 30, whole.length), {}],
          [reverse(whiten(whole, whole.length - 30, whole.length)), {}],
          [whiten(whole, 0, 30), {}],
        ];
        for (const [pattern, options] of variants) {
          const read = draw(Z, reader, pattern, options);
          tried++;
          if (read && read.gtin !== gtin) wrong++;
        }
      }
      const six = digits(6);
      const upce = `0${six}${B.checkDigit(B.expandUpcE(`0${six}0`).slice(0, 11))}`;
      tried++;
      if (draw(Z, reader, reverse(bars('upce', upce)))?.gtin !== `0${B.expandUpcE(upce)}`) wrong++;
    }
    assert.equal(wrong, 0, `${wrong} wrong reads of ${tried}`);
    // A short code needs white on both sides (D163): an EAN-8 drawn with a 3-module margin is not read; with 7 it is.
    assert.equal(draw(Z, reader, bars('ean8', '40170725'), { left: 3 }), null, 'EAN-8 with 3 modules of white on its left');
    assert.equal(draw(Z, reader, bars('ean8', '40170725'), { right: 3 })?.gtin ?? null, null, 'and on its right');
    assert.equal(draw(Z, reader, bars('ean8', '40170725'), { left: 7, right: 7 })?.gtin, '0000040170725', 'GS1\'s 7 modules: read');
    assert.equal(draw(Z, reader, bars('upce', '04252614'), { left: 7, right: 7 })?.gtin, '0042100005264');
    assert.equal(draw(Z, reader, bars('ean8', '40170725'), { left: 5, right: 5 }), null, 'EAN-8 with 5 modules each side');
    assert.equal(draw(Z, reader, bars('ean13', '5000159407236'), { left: 5, right: 5 })?.gtin, '5000159407236', 'a long code with 5 is read: it is not held to the rule');
  } finally {
    console.warn = quiet;
  }
});

// ---------- a food's barcode: storage, backup and an older copy of the app ----------
// main's code (2dcf8ed, the code a phone may still run), frozen here: its file check's barcode rule, and the two places it
// writes a food it already has (editing it in the food form, and logging it).
const oldBarcodeOk = barcode => barcode === null || barcode === undefined || /^\d{13}$/.test(barcode);
const oldEdit = (stored, typed, now) => ({ ...stored, ...typed, updatedAt: now, lastAmount: stored.base === typed.base ? stored.lastAmount : null });
const oldUsed = (stored, { amount, unit, servingIndex = 0 }, now) => ({ ...stored, lastAmount: { amount, unit, servingIndex: unit === 'serving' ? servingIndex : 0 }, lastUsedAt: now, useCount: (stored.useCount || 0) + 1 });

test('a food\'s barcode is in the data contract: 13 digits or none; the file check keeps a scanned food and refuses a bad code', () => {
  // The rule in nutrition-data.js is main's, unchanged (this step adds no change to the food checks).
  const source = fs.readFileSync(path.join(root, 'nutrition-data.js'), 'utf8');
  assert.ok(source.includes('(food.barcode === null || food.barcode === undefined || /^\\d{13}$/.test(food.barcode))'), 'the barcode rule in checks.foods');
  const scanned = food('f1', '5000159407236', { source: 'own' });
  const fromOff = food('f2', '0036000291452', { source: 'off', brand: 'Brand' });
  const r = N.readNutrition({ foods: [scanned, fromOff, food('f3', null), food('f4', undefined)] });
  assert.equal(r.total, 0);
  assert.deepEqual(r.data.foods.map(f => [f.id, f.barcode ?? null, f.source]), [['f1', '5000159407236', 'own'], ['f2', '0036000291452', 'off'], ['f3', null, 'own'], ['f4', null, 'own']]);
  assert.ok(r.data.foods.every(N.checkFood), 'and every one reads back on the day screen');
  const bad = N.readNutrition({ foods: [food('b1', '036000291452'), food('b3', '50001594072361'), food('b4', '500015940723a'), food('b5', '')] });
  assert.equal(bad.skipped.foods, 4, 'a code not in the stored form is refused, as main refuses it');
  // main's rule lets a 13-digit number (not text) through, and so does this one: the rule is unchanged. Such a food is
  // never matched by a scan (findOwn compares text), and nothing in the app writes one.
  const numeric = food('b2', 5000159407236);
  assert.equal(N.readNutrition({ foods: [numeric] }).total, 0);
  assert.equal(oldBarcodeOk(numeric.barcode), true);
  assert.equal(B.findOwn([numeric], B.read('5000159407236')), null);
  // Everything this step can write passes the check: a checked code, in the 13-digit form.
  for (const code of [B.read('5000159407236'), B.read('036000291452'), B.read('40170725'), B.read('04252614', 'upc_e')]) {
    assert.equal(B.isGtin(code.gtin), true);
    assert.equal(N.readNutrition({ foods: [food('x', code.gtin)] }).total, 0, code.gtin);
    assert.equal(oldBarcodeOk(code.gtin), true, `main keeps ${code.gtin}`);
  }
});

test('backup and restore: an older file (no barcodes) restores unchanged, a newer file keeps its barcodes, both ways', () => {
  // An older backup: foods with barcode null or no field at all.
  const older = { foods: [food('o1', null), (({ barcode, ...rest }) => rest)(food('o2', null))], meals: [], entries: [], targets: [], measurements: [], deleted: [], settings: { profile: null, goal: null } };
  const readOlder = N.readNutrition(older);
  assert.equal(readOlder.total, 0);
  const here = { foods: [], meals: [], entries: [], targets: [], measurements: [], deleted: [], settings: {} };
  const plan = N.mergePlan(here, readOlder.data);
  assert.deepEqual(plan.foods.map(f => [f.id, f.barcode]), [['o1', null], ['o2', undefined]]);
  // A newer file into this app: the barcodes come through, and the next scan finds the food.
  const newer = N.readNutrition({ foods: [food('n1', '5000159407236')] });
  const restored = N.mergePlan(here, newer.data).foods;
  assert.equal(B.findOwn(restored, B.read('5000159407236')).id, 'n1');
  // A food here is never replaced by the file's copy (restore adds only), so a barcode removed here stays removed.
  const kept = N.mergePlan({ ...here, foods: ['n1'] }, newer.data);
  assert.deepEqual(kept.foods, []);
});

test('main (2dcf8ed, frozen) meeting a food with a barcode: keeps it in the file, on edit and on logging', () => {
  const stored = food('f1', '5000159407236', { source: 'off', servings: [{ label: '1 bowl', size: 40 }] });
  assert.equal(oldBarcodeOk(stored.barcode), true, 'main\'s file check keeps it');
  assert.equal(oldBarcodeOk('5000159407236') && oldBarcodeOk(null) && oldBarcodeOk(undefined) && !oldBarcodeOk('123'), true);
  const typed = N.readFood({ name: 'Oats, rolled', brand: '', base: 'g', kcal: '370', protein: '13', carbs: '60', fat: '7', servings: [{ label: '1 bowl', size: '40' }] }).food;
  const edited = oldEdit(stored, typed, NOW);
  assert.deepEqual([edited.barcode, edited.source, edited.name], ['5000159407236', 'off', 'Oats, rolled'], 'main\'s food form spreads the stored food, so the barcode stays');
  const used = oldUsed(stored, { amount: 40, unit: 'g' }, NOW);
  assert.deepEqual([used.barcode, used.useCount], ['5000159407236', 1]);
  // This app's own edit keeps it too, and a removed barcode is saved as null (the form's Remove barcode).
  assert.equal(N.usedFood(stored, { amount: 40, unit: 'g' }, NOW).barcode, '5000159407236');
  assert.equal({ ...stored, ...typed, barcode: null }.barcode, null);
  assert.equal(N.readNutrition({ foods: [{ ...stored, barcode: null }] }).total, 0);
  // The day screen's read check does not look at the barcode at all, in main and here.
  assert.equal(N.checkFood(stored), true);
});

test('the barcode index: version 1 already has it, so no database version change', () => {
  const source = fs.readFileSync(path.join(root, 'nutrition-storage.js'), 'utf8');
  assert.ok(source.includes("foods.createIndex('barcode', 'barcode');"));
  assert.match(source, /indexedDB\.open\([^,]+,\s*1\)|version\s*=\s*1|const version = 1/, 'the database is still at version 1');
});

test('the offline worker: the reader in its own cache named by its version, never in the shell; the scanner\'s own files in the shell', () => {
  const worker = fs.readFileSync(path.join(root, 'service-worker.js'), 'utf8');
  const shell = vm.runInNewContext(worker.match(/const shellFiles = (\[[\s\S]*?\]);/)[1]);
  const files = vm.runInNewContext(worker.match(/const barcodeFiles = (\[[\s\S]*?\]);/)[1]);
  const cache = worker.match(/const barcodeCache = `\$\{cachePrefix\}([^`]+)`;/)?.[1];
  assert.deepEqual([...files], [B.library.file], 'the worker and the page name the same file');
  assert.equal(cache, B.library.cache, 'and the same cache');
  assert.ok(B.library.file.includes(B.library.version) && B.library.cache.includes(B.library.version), 'both carry the version');
  assert.ok(fs.existsSync(path.join(root, B.library.file)), 'the reader is in the repo (no CDN)');
  assert.ok(fs.existsSync(path.join(root, B.library.file.replace(/\.min\.js$/, '-LICENSE.txt'))), 'with its licence');
  assert.ok(!shell.some(file => file.startsWith('vendor/')), 'not in the shell');
  for (const file of ['nutrition-barcode.js', 'nutrition-scan.js', 'nutrition-scan.css']) assert.ok(shell.includes(file), `${file} in the shell`);
  assert.match(worker, /const current = new Set\(\[[^\]]*barcodeCache[^\]]*\]\)/, 'activate keeps the reader\'s cache across app versions');
  assert.match(worker, /saveBarcodeReader\(\)/, 'saved in the background after install');
  assert.match(worker, /if \(barcodeFiles\.includes\(path\)\)/, 'and on first use');
  assert.match(worker, /request\.mode === 'navigate' && path === 'nutrition\.html'\) event\.waitUntil\(saveBarcodeReader\(\)\)/, 'and when Nutrition is opened (review 2, S4)');
  // The reader is the published 0.23.0 file, unchanged.
  const library = fs.readFileSync(path.join(root, B.library.file));
  assert.equal(library.length, 362150);
  assert.equal(require('node:crypto').createHash('sha256').update(library).digest('hex'), '3ede94153fb0c5b67a12d7adff6decd827c2b22714fdc6faecf27a8f20937ea6');
  // The page loads the rules before nutrition.js and the scanner after it, and never the reader itself.
  const html = fs.readFileSync(path.join(root, 'nutrition.html'), 'utf8');
  const at = name => html.indexOf(`src="${name}"`);
  assert.ok(at('nutrition-barcode.js') > 0 && at('nutrition-barcode.js') < at('nutrition.js') && at('nutrition.js') < at('nutrition-scan.js'));
  assert.ok(!/(?:src|href)="vendor\//.test(html), 'the reader loads only when you scan');
});

Promise.all(pending).then(() => {
  console.log(`PASS: barcodes, ${passed.length} tests.`);
}, error => {
  console.error(error);
  process.exitCode = 1;
});
