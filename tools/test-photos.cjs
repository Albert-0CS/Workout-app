// Tests for progress photos (2d, second commit; D18, D11, D104 to D116): the pure photo functions in nutrition-data.js,
// the store-only ZIP writer and reader in nutrition-zip.js, the schema (no version change), and the backup reminder's
// food-part mark (D108) in nutrition-data.js and workout-storage.js. Run: node tools/test-photos.cjs (verify-project.cjs
// runs it too).
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const N = require(path.join(__dirname, '..', 'nutrition-data.js'));
const Z = require(path.join(__dirname, '..', 'nutrition-zip.js'));
const read = name => fs.readFileSync(path.join(__dirname, '..', name), 'utf8');

const passed = [];
const test = async (name, run) => {
  try { await run(); passed.push(name); } catch (error) { console.error(`FAIL: ${name}`); console.error(error); process.exitCode = 1; }
};
const NOW = '2026-12-05T08:00:00.000Z';
const buf = (n, fill = 1) => new Uint8Array(n).fill(fill).buffer;
const photo = (id, day, pose = 'front', extra = {}) => ({ id, v: 1, day, pose, thumb: buf(1500), thumbType: 'image/jpeg', width: 960, height: 1280, bytes: 200000,
  exported: false, createdAt: NOW, ...extra });
const bytesOf = text => new TextEncoder().encode(text);
const codeOf = async run => { try { await run(); return 'no error'; } catch (error) { return error instanceof Z.ZipError ? error.code : `other: ${error.message}`; } };

(async () => {
  await test('the schema: version 1 already makes photos (day index) and photoImages, so photos need no version change (D104)', () => {
    const sandbox = { window: { nutritionData: N } };
    vm.runInNewContext(read('nutrition-storage.js'), sandbox);
    const S = sandbox.window.nutritionStorage;
    assert.equal(S.version, 1, 'still version 1');
    const made = {};
    S.upgradeSchema({ createObjectStore: (store, options) => {
      made[store] = { keyPath: options.keyPath, indexes: {} };
      return { createIndex: (index, keyPath, more) => { made[store].indexes[index] = { keyPath, unique: Boolean(more?.unique), multiEntry: Boolean(more?.multiEntry) }; } };
    } }, 0);
    const index = keyPath => ({ keyPath, unique: false, multiEntry: false });
    assert.deepEqual(JSON.parse(JSON.stringify(made)), {
      foods: { keyPath: 'id', indexes: { barcode: index('barcode'), lastUsedAt: index('lastUsedAt') } },
      meals: { keyPath: 'id', indexes: { lastUsedAt: index('lastUsedAt') } },
      entries: { keyPath: 'id', indexes: { day: index('day') } },
      targets: { keyPath: 'from', indexes: {} },
      measurements: { keyPath: 'id', indexes: { day: index('day'), site: index('site') } },
      photos: { keyPath: 'id', indexes: { day: index('day') } },
      photoImages: { keyPath: 'id', indexes: {} },
      settings: { keyPath: 'key', indexes: {} },
      deleted: { keyPath: ['store', 'id'], indexes: { at: index('at') } },
    }, 'every store and index, as the Data and Storage note has them');
    for (const old of [1, 2]) {
      const again = [];
      S.upgradeSchema({ createObjectStore: store => { again.push(store); return { createIndex() {} }; } }, old);
      assert.deepEqual(again, [], `a database at version ${old} is left alone`);
    }
    const source = read('nutrition-storage.js');
    assert.match(source, /const version = 1;/);
    assert.match(source, /const tombstoned = new Set\(\['foods', 'meals', 'entries', 'photos'\]\);/, 'photos are tombstoned');
    assert.ok(!/backupStores = \[[^\]]*photo/.test(source), 'photos are never in the backup');
    assert.ok(/const stores = \['entries', 'targets', 'measurements'\];/.test(source), 'History\'s read-only reader reads no photo store');
  });

  await test('fitSize: 1280 px on the long edge, never larger, in either orientation', () => {
    const L = N.photoSettings.longEdge;
    assert.deepEqual(N.fitSize(4000, 3000, L), { width: 1280, height: 960 }, 'landscape 12 MP');
    assert.deepEqual(N.fitSize(3024, 4032, L), { width: 960, height: 1280 }, 'an iPhone portrait');
    assert.deepEqual(N.fitSize(8064, 6048, L), { width: 1280, height: 960 }, '48 MP');
    assert.deepEqual(N.fitSize(2000, 2000, L), { width: 1280, height: 1280 }, 'square');
    assert.deepEqual(N.fitSize(800, 600, L), { width: 800, height: 600 }, 'smaller: never made larger');
    assert.deepEqual(N.fitSize(1280, 720, L), { width: 1280, height: 720 }, 'exactly the edge');
    assert.deepEqual(N.fitSize(1170, 2532, L), { width: 591, height: 1280 }, 'a phone screenshot');
    assert.deepEqual(N.fitSize(10000, 10, L), { width: 1280, height: 1 }, 'never 0 px');
    assert.deepEqual(N.fitSize(960, 1280, N.photoSettings.thumbEdge), { width: 240, height: 320 }, 'the thumbnail');
    assert.deepEqual(N.fitSize(1280, 960, N.photoSettings.thumbEdge), { width: 320, height: 240 });
    for (const bad of [[0, 100], [100, 0], [NaN, 100], [-5, 10], [Infinity, 10]]) assert.equal(N.fitSize(bad[0], bad[1], L), null, String(bad));
    assert.equal(N.photoSettings.quality, 0.82);
  });

  await test('the photo records: what the page writes passes, anything else fails its check', () => {
    const good = photo('a1b2-c3', '2026-12-05');
    assert.equal(N.checkPhoto(good), true);
    assert.equal(N.checkPhoto({ ...good, id: crypto.randomUUID() }), true, 'a random UUID');
    const bad = [['no v', { v: undefined }], ['v 2', { v: 2 }], ['id with a colon', { id: 'a:b' }], ['id with a slash', { id: 'a/b' }], ['id too long', { id: 'x'.repeat(65) }],
      ['bad day', { day: '2026-02-30' }], ['bad pose', { pose: 'top' }], ['thumb a Uint8Array', { thumb: new Uint8Array(3) }], ['thumb empty', { thumb: new ArrayBuffer(0) }],
      ['thumb too big', { thumb: buf(600 * 1024) }], ['thumb a Blob-like', { thumb: { byteLength: 10 } }], ['thumb type', { thumbType: 'image/png' }],
      ['width 1281', { width: 1281 }], ['height 0', { height: 0 }], ['width 2.5', { width: 2.5 }], ['bytes 0', { bytes: 0 }], ['bytes over 5 MB', { bytes: 5 * 1024 * 1024 + 1 }],
      ['exported a string', { exported: 'no' }], ['no createdAt', { createdAt: undefined }], ['bad createdAt', { createdAt: 'yesterday' }]];
    for (const [why, change] of bad) assert.equal(N.checkPhoto({ ...good, ...change }), false, why);
    for (const junk of [null, 'photo', [], 42]) assert.equal(N.checkPhoto(junk), false);
    const image = { id: good.id, image: buf(200000), type: 'image/jpeg' };
    assert.equal(N.checkPhotoImage(image), true);
    assert.equal(N.checkPhotoImage(image, good), true, 'its photo\'s id and size');
    assert.equal(N.checkPhotoImage(image, { ...good, bytes: 5 }), false, 'a size that is not the photo\'s');
    assert.equal(N.checkPhotoImage(image, { ...good, id: 'other' }), false);
    assert.equal(N.checkPhotoImage({ ...image, type: 'image/heic' }), false);
    assert.equal(N.checkPhotoImage({ ...image, image: new ArrayBuffer(0) }), false);
    assert.equal(N.checkPhotoImage({ ...image, image: buf(5 * 1024 * 1024 + 1) }), false);
    assert.equal(N.isJpeg(new Uint8Array([0xff, 0xd8, 0xff, 0xe0])), true);
    assert.equal(N.isJpeg(new Uint8Array([0x89, 0x50, 0x4e])), false, 'a PNG');
    assert.equal(N.isJpeg(new Uint8Array([0xff, 0xd8])), false);
  });

  await test('names: "Front photo, Dec 5", numbered when one pose has several photos that day (D105)', () => {
    const list = [photo('a', '2026-12-05', 'front', { createdAt: '2026-12-05T09:00:00.000Z' }), photo('b', '2026-12-05', 'front', { createdAt: '2026-12-05T08:00:00.000Z' }),
      photo('c', '2026-12-05', 'side'), photo('d', '2025-11-30', 'back')];
    assert.deepEqual(N.photoNames(list, '2026-12-05'), { b: 'Front photo, Dec 5, 1 of 2', a: 'Front photo, Dec 5, 2 of 2', c: 'Side photo, Dec 5', d: 'Back photo, Nov 30, 2025' });
    assert.deepEqual([...list].sort(N.photoOrder).map(p => p.id), ['a', 'b', 'c', 'd'], 'newest day first, then the latest added');
  });

  await test('the not-exported count, the size line and the 200 MB suggestion', () => {
    const list = [photo('a', '2026-12-01'), photo('b', '2026-12-02', 'side', { exported: true }), photo('c', '2026-12-03')];
    assert.equal(N.unexportedCount(list), 2);
    assert.equal(N.unexportedCount([]), 0);
    assert.equal(N.unexportedText(1), '1 photo not exported yet.');
    assert.equal(N.unexportedText(4), '4 photos not exported yet.');
    assert.equal(N.unexportedText(1200), '1,200 photos not exported yet.');
    assert.equal(N.photoBytes(list), 3 * (200000 + 1500));
    assert.deepEqual([0, 50000, 104858, 1048576, 3355443, 10485760, 39845888].map(N.mbText), ['less than 0.1 MB', 'less than 0.1 MB', '0.1 MB', '1 MB', '3.2 MB', '10 MB', '38 MB']);
    assert.equal(N.photoStorageText(39845888), 'Photos: 38 MB on this phone.');
    assert.equal(N.photoWarn(200 * 1024 * 1024), false, 'at 200 MB: not yet');
    assert.equal(N.photoWarn(200 * 1024 * 1024 + 1), true, 'above it');
  });

  await test('the ZIP file\'s names and photos.json, and the size shown before export is the size made', () => {
    const p = photo('a1', '2026-12-02', 'front');
    assert.equal(N.photoFileName(p), '2026-12-02-front-a1.jpg');
    assert.equal(N.photoZipName(new Date(2026, 11, 5, 23, 59)), 'workout-optimizer-photos-2026-12-05.zip', 'the phone\'s own date');
    const meta = N.photoMeta([p], NOW);
    assert.deepEqual(meta, { app: 'workout-optimizer', kind: 'progress-photos', version: 1, exportedAt: NOW,
      photos: [{ id: 'a1', day: '2026-12-02', pose: 'front', width: 960, height: 1280, createdAt: NOW, file: '2026-12-02-front-a1.jpg' }] });
    // The estimate is exact: write the real file and compare.
    const list = [p, photo('b2', '2026-12-03', 'side', { bytes: 12345 }), photo('c3', '2026-12-04', 'back', { bytes: 1 })];
    const writer = Z.zipWriter({ date: new Date(2026, 11, 5) });
    const parts = list.flatMap(item => writer.add(N.photoFileName(item), new Uint8Array(item.bytes)));
    parts.push(...writer.add('photos.json', bytesOf(N.photoMetaText(list, NOW))), ...writer.finish());
    assert.equal(N.exportBytes(list, NOW), Z.joinParts(parts).length);
    assert.equal(N.exportSizeText(41943040), 'About 40 MB');
    assert.equal(N.exportSizeText(50000), 'Less than 0.1 MB', 'never "About less than"');
  });

  await test('photos.json read back: this app\'s list only, a bad line left out and counted, an id once', () => {
    const p = photo('a1', '2026-12-02');
    const text = N.photoMetaText([p, photo('b2', '2026-12-03', 'back')], NOW);
    const back = N.readPhotoMeta(text);
    assert.equal(back.ok, true);
    assert.deepEqual(back.items.map(item => [item.id, item.day, item.pose, item.file, item.createdAt]),
      [['a1', '2026-12-02', 'front', '2026-12-02-front-a1.jpg', NOW], ['b2', '2026-12-03', 'back', '2026-12-03-back-b2.jpg', NOW]]);
    assert.equal(back.bad, 0);
    const meta = JSON.parse(text);
    const lines = [...meta.photos, { ...meta.photos[0] }, { ...meta.photos[0], id: 'x', file: 'x.jpg' }, { ...meta.photos[0], id: '../../evil', file: '2026-12-02-front-../../evil.jpg' },
      { ...meta.photos[0], id: 'w', file: '2026-12-02-front-w.jpg', width: 5000 }, { ...meta.photos[0], id: 'p', pose: 'top', file: '2026-12-02-top-p.jpg' }, null];
    const mixed = N.readPhotoMeta({ ...meta, photos: lines });
    assert.deepEqual([mixed.ok, mixed.items.length, mixed.bad], [true, 2, 5], 'the twin kept once; five bad lines');
    for (const foreign of ['not json', '[]', JSON.stringify({ ...meta, app: 'other' }), JSON.stringify({ ...meta, kind: 'backup' }), JSON.stringify({ ...meta, version: 0 }),
      JSON.stringify({ ...meta, photos: 'x' }), 'null']) assert.equal(N.readPhotoMeta(foreign).ok, false, foreign.slice(0, 40));
    assert.equal(N.readPhotoMeta(JSON.stringify({ ...meta, version: 2 })).ok, true, 'a later version is read line by line');
  });

  await test('the import plan: adds what is not here, skips what is, never brings back a photo you deleted (D112)', () => {
    const items = ['a', 'b', 'c', 'd'].map(id => ({ id }));
    const plan = N.photoImportPlan({ ids: ['a'], deleted: ['c'], items });
    assert.deepEqual([plan.add.map(item => item.id), plan.here, plan.deleted], [['b', 'd'], 1, 1]);
    assert.deepEqual(N.photoImportPlan({ items }).add.length, 4, 'a clean phone takes them all');
    const again = N.photoImportPlan({ ids: ['a', 'b', 'd'], deleted: ['c'], items });
    assert.deepEqual([again.add.length, again.here, again.deleted], [0, 3, 1], 'importing the same file twice adds nothing');
    assert.equal(N.photoImportText({ added: 12, here: 3, deleted: 1 }), 'Added 12 photos. 3 were already here. 1 you deleted was not brought back.');
    assert.equal(N.photoImportText({ added: 1, here: 1, deleted: 2, bad: 1 }), 'Added 1 photo. 1 was already here. 2 you deleted were not brought back. 1 could not be read.');
    assert.equal(N.photoImportText({ here: 4 }), 'No photos were added. 4 were already here.');
    // A photo here with no image is mended from the file; the deleted ones are listed for Bring back (D112).
    const full = N.photoImportPlan({ ids: ['a', 'b'], deleted: ['c'], missing: ['b'], items });
    assert.deepEqual([full.add.map(i => i.id), full.mend.map(i => i.id), full.here, full.deleted, full.gone.map(i => i.id)], [['d'], ['b'], 1, 1, ['c']]);
    assert.equal(N.photoImportText({ mended: 1, here: 2 }), 'Put back the full picture of 1 photo. 2 were already here.');
    assert.equal(N.photoImportText({ revived: 2 }), 'Brought back 2 photos you deleted.');
    // The live record wins (review 2026-12-05, S3): a file's tombstone for a photo live here is not taken.
    const stone = { store: 'photos', id: 'live1', at: NOW };
    const merge = N.mergePlan({ foods: [], meals: [], entries: [], targets: [], measurements: [], deleted: [], photos: ['live1'], settings: {} },
      N.readNutrition({ deleted: [stone, { ...stone, id: 'gone1' }] }).data);
    assert.deepEqual(merge.deleted.map(s => s.id), ['gone1'], 'only the tombstone for a photo not here is taken');
  });

  await test('compare: poses with two photos, oldest first, and the trend weight from a weigh-in at most 7 days before (D113)', () => {
    const list = [photo('a', '2026-11-01'), photo('b', '2026-12-01'), photo('c', '2026-11-15', 'side'), photo('d', '2026-11-20')];
    assert.deepEqual(N.comparePoses(list), ['front']);
    assert.deepEqual(N.poseOrder(list, 'front').map(p => p.id), ['a', 'd', 'b']);
    const series = N.weightTrend([{ date: '2026-11-01', weight: 80, unit: 'kg' }, { date: '2026-11-10', weight: 79, unit: 'kg' }]);
    assert.equal(N.photoTrendKg(series, '2026-11-01'), 80, 'the same day');
    assert.equal(N.photoTrendKg(series, '2026-11-08'), 80, '7 days after a weigh-in');
    assert.equal(N.photoTrendKg(series, '2026-11-09'), null, '8 days: none');
    assert.equal(N.photoTrendKg(series, '2026-10-31'), null, 'before the first weigh-in');
    const later = N.photoTrendKg(series, '2026-11-12');
    assert.equal(later, series[1].trend);
    assert.equal(N.photoTrendText(later, 'kg'), `Trend ${N.weightText(later, 'kg')}`);
    assert.equal(N.photoTrendText(80, 'lb'), 'Trend 176.4 lb');
    assert.equal(N.photoTrendText(null, 'kg'), 'No weigh-in in the week before');
  });

  await test('CRC-32: the known values, and carried on across pieces', () => {
    assert.equal(Z.crc32(bytesOf('123456789')), 0xcbf43926);
    assert.equal(Z.crc32(new Uint8Array(0)), 0);
    assert.equal(Z.crc32(bytesOf('The quick brown fox jumps over the lazy dog')), 0x414fa339);
    const whole = bytesOf('progress photos');
    assert.equal(Z.crc32(whole.subarray(8), Z.crc32(whole.subarray(0, 8))), Z.crc32(whole));
  });

  // A small ZIP for the refusals: two files.
  const sample = () => {
    const { parts } = Z.writeZip([{ name: 'a.jpg', data: new Uint8Array([0xff, 0xd8, 0xff, 1, 2, 3]) }, { name: 'photos.json', data: bytesOf('{"x":1}') }], { date: new Date(2026, 11, 5, 10, 30, 14) });
    return Z.joinParts(parts);
  };
  const endAt = zip => { for (let i = zip.length - 22; i >= 0; i--) if (zip[i] === 0x50 && zip[i + 1] === 0x4b && zip[i + 2] === 5 && zip[i + 3] === 6) return i; return -1; };

  await test('the ZIP round trip: the same names and bytes back, an empty file, a UTF-8 name, the standard layout', async () => {
    const random = new Uint8Array(70000).map((_, i) => (i * 7919) % 251);
    const files = [{ name: '2026-12-02-front-a1.jpg', data: random }, { name: 'empty.txt', data: new Uint8Array(0) }, { name: 'café-ü.txt', data: bytesOf('ünïcode') },
      { name: 'photos.json', data: bytesOf('[]').buffer }];
    const { parts, size } = Z.writeZip(files, { date: new Date(2026, 11, 5, 10, 30, 14) });
    const zip = Z.joinParts(parts);
    assert.equal(zip.length, size);
    assert.ok(parts.includes(random), 'a photo\'s bytes go in as given, not copied');
    const view = new DataView(zip.buffer);
    assert.equal(view.getUint32(0, true), 0x04034b50, 'a local header first');
    assert.equal(view.getUint16(8, true), 0, 'stored');
    assert.equal(view.getUint16(6, true), 0x0800, 'UTF-8 names');
    assert.deepEqual(Z.dosStamp(new Date(2026, 11, 5, 10, 30, 14)), { time: (10 << 11) | (30 << 5) | 7, date: ((2026 - 1980) << 9) | (12 << 5) | 5 });
    assert.equal(view.getUint16(10, true), (10 << 11) | (30 << 5) | 7, 'the local time in DOS form');
    const source = Z.bytesSource(zip);
    const entries = await Z.readZip(source);
    assert.deepEqual(entries.map(entry => [entry.name, entry.size]), files.map(file => [file.name, new Uint8Array(file.data).length]));
    for (const [i, entry] of entries.entries()) assert.deepEqual(Buffer.from(await Z.readEntry(source, entry)), Buffer.from(new Uint8Array(files[i].data)), entry.name);
    // Read by slices: no read is larger than the biggest file or the last 64 KB.
    const sizes = [];
    await Z.readEntry({ size: zip.length, read: async (o, n) => { sizes.push(n); return zip.subarray(o, o + n); } }, entries[0]);
    assert.deepEqual(sizes, [30, 70000]);
    // A comment after the end record (the end record is looked for, not assumed at the last 22 bytes).
    const comment = bytesOf('made elsewhere');
    const commented = new Uint8Array(zip.length + comment.length);
    commented.set(zip);
    commented.set(comment, zip.length);
    new DataView(commented.buffer).setUint16(endAt(zip) + 20, comment.length, true);
    assert.deepEqual((await Z.readZip(Z.bytesSource(commented))).map(entry => entry.name), files.map(file => file.name));
    // An empty ZIP.
    assert.deepEqual(await Z.readZip(Z.bytesSource(Z.joinParts(Z.writeZip([]).parts))), []);
  });

  await test('the ZIP reader refuses a cut-short, compressed, damaged, encrypted, split, ZIP64 or foreign file', async () => {
    const zip = sample();
    const readAll = async bytes => { const source = Z.bytesSource(bytes); for (const entry of await Z.readZip(source)) await Z.readEntry(source, entry); };
    assert.equal(await codeOf(() => readAll(zip)), 'no error');
    assert.equal(await codeOf(() => readAll(zip.subarray(0, zip.length - 5))), 'not-zip', 'the end cut off');
    assert.equal(await codeOf(() => readAll(zip.subarray(0, 10))), 'not-zip', 'a few bytes');
    assert.equal(await codeOf(() => readAll(new Uint8Array(0))), 'not-zip', 'empty');
    // The data cut short, the directory and end record kept: the directory points past what is there.
    const directoryAt = new DataView(zip.buffer).getUint32(endAt(zip) + 16, true);
    const cut = new Uint8Array([...zip.subarray(0, 20), ...zip.subarray(directoryAt)]);
    assert.equal(await codeOf(() => readAll(cut)), 'truncated', 'the middle missing');
    const short = zip.slice();
    const directory = new DataView(short.buffer).getUint32(endAt(short) + 16, true);
    new DataView(short.buffer).setUint32(endAt(short) + 16, directory + 5000, true);
    assert.equal(await codeOf(() => readAll(short)), 'truncated', 'a directory past the end');
    const big = zip.slice();
    new DataView(big.buffer).setUint32(directory + 20, 9000, true);
    new DataView(big.buffer).setUint32(directory + 24, 9000, true);
    assert.equal(await codeOf(() => readAll(big)), 'truncated', 'a file longer than the space it has');
    // Compressed (method 8, deflate), in the directory or only in the local header.
    const deflated = zip.slice();
    new DataView(deflated.buffer).setUint16(directory + 10, 8, true);
    assert.equal(await codeOf(() => readAll(deflated)), 'compressed');
    const localOnly = zip.slice();
    new DataView(localOnly.buffer).setUint16(8, 8, true);
    assert.equal(await codeOf(() => readAll(localOnly)), 'compressed', 'the local header says deflate');
    const packed = zip.slice();
    new DataView(packed.buffer).setUint32(directory + 20, 3, true);
    assert.equal(await codeOf(() => readAll(packed)), 'compressed', 'a packed size unlike the size');
    const damaged = zip.slice();
    damaged[30 + 'a.jpg'.length + 4] ^= 0xff;
    assert.equal(await codeOf(() => readAll(damaged)), 'crc', 'one byte changed');
    const locked = zip.slice();
    new DataView(locked.buffer).setUint16(directory + 8, 0x0801, true);
    assert.equal(await codeOf(() => readAll(locked)), 'encrypted');
    const split = zip.slice();
    new DataView(split.buffer).setUint16(endAt(split) + 4, 1, true);
    assert.equal(await codeOf(() => readAll(split)), 'multi-disk');
    const zip64 = zip.slice();
    new DataView(zip64.buffer).setUint32(endAt(zip64) + 16, 0xffffffff, true);
    assert.equal(await codeOf(() => readAll(zip64)), 'zip64');
    const evil = zip.slice();
    evil.set(bytesOf('../a'), directory + 46);
    assert.equal(await codeOf(() => readAll(evil)), 'name', 'a name that climbs out of the folder');
    const notUtf8 = zip.slice();
    notUtf8[directory + 46] = 0xff;
    assert.equal(await codeOf(() => readAll(notUtf8)), 'name', 'a name that is not UTF-8');
    assert.equal(await codeOf(() => readAll(bytesOf('{"app":"workout-optimizer","version":2}'.repeat(3)))), 'not-zip', 'a backup file');
    assert.equal(await codeOf(() => readAll(new Uint8Array(4096).map((_, i) => (i * 31) % 256))), 'not-zip', 'random bytes');
    for (const code of Object.keys(Z.zipErrors)) assert.ok(!/—/.test(Z.zipErrors[code]) && Z.zipErrors[code].endsWith('.'), code);
  });

  // A ZIP as a computer makes it again: deflated files (method 8) with a data descriptor flag, inside one folder.
  const zlib = require('node:zlib');
  const deflatedZip = files => {
    const parts = [];
    const central = [];
    let offset = 0;
    for (const { name, data } of files) {
      const packed = zlib.deflateRawSync(Buffer.from(data));
      const nameBytes = Buffer.from(name);
      const local = Buffer.alloc(30);
      local.writeUInt32LE(0x04034b50, 0); local.writeUInt16LE(20, 4); local.writeUInt16LE(0x0808, 6); local.writeUInt16LE(8, 8);
      local.writeUInt32LE(0, 14); local.writeUInt32LE(0, 18); local.writeUInt32LE(0, 22); local.writeUInt16LE(nameBytes.length, 26);
      const descriptor = Buffer.alloc(16);
      descriptor.writeUInt32LE(0x08074b50, 0); descriptor.writeUInt32LE(Z.crc32(data), 4); descriptor.writeUInt32LE(packed.length, 8); descriptor.writeUInt32LE(data.length, 12);
      const entry = Buffer.alloc(46);
      entry.writeUInt32LE(0x02014b50, 0); entry.writeUInt16LE(20, 4); entry.writeUInt16LE(20, 6); entry.writeUInt16LE(0x0808, 8); entry.writeUInt16LE(8, 10);
      entry.writeUInt32LE(Z.crc32(data), 16); entry.writeUInt32LE(packed.length, 20); entry.writeUInt32LE(data.length, 24); entry.writeUInt16LE(nameBytes.length, 28); entry.writeUInt32LE(offset, 42);
      parts.push(local, nameBytes, packed, descriptor);
      central.push(entry, nameBytes);
      offset += 30 + nameBytes.length + packed.length + 16;
    }
    const size = central.reduce((sum, b) => sum + b.length, 0);
    const end = Buffer.alloc(22);
    end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(files.length, 8); end.writeUInt16LE(files.length, 10); end.writeUInt32LE(size, 12); end.writeUInt32LE(offset, 16);
    return new Uint8Array(Buffer.concat([...parts, ...central, end]));
  };

  await test('a re-zipped copy: deflated files read where the browser can inflate them, damage still caught (review 2026-12-05)', async () => {
    const photo = new Uint8Array(30000).map((_, i) => (i * 13) % 97);
    const zip = deflatedZip([{ name: 'workout-optimizer-photos-2026-12-05/photos.json', data: bytesOf('{"a":1}') }, { name: 'workout-optimizer-photos-2026-12-05/a.jpg', data: photo }]);
    assert.equal(Z.canInflate(), true, 'Node and Safari 16.4 on have DecompressionStream(deflate-raw)');
    const source = Z.bytesSource(zip);
    const entries = await Z.readZip(source);
    assert.deepEqual(entries.map(entry => [entry.name, entry.method, entry.size]), [['workout-optimizer-photos-2026-12-05/photos.json', 8, 7], ['workout-optimizer-photos-2026-12-05/a.jpg', 8, 30000]]);
    assert.deepEqual(Buffer.from(await Z.readEntry(source, entries[1])), Buffer.from(photo), 'inflated byte for byte');
    const lying = { ...entries[1], size: 100 };
    assert.equal(await codeOf(() => Z.readEntry(source, lying)), 'crc', 'more bytes than the directory says: stopped, never a zip bomb');
    const damaged = zip.slice();
    damaged[entries[1].offset + 30 + entries[1].name.length + 50] ^= 0xff;
    assert.ok(['crc'].includes(await codeOf(async () => { const s = Z.bytesSource(damaged); const e = await Z.readZip(s); await Z.readEntry(s, e[1]); })), 'a damaged deflated file');
    // Without DecompressionStream: refused with words that say what happened.
    const real = globalThis.DecompressionStream;
    globalThis.DecompressionStream = undefined;
    try {
      assert.equal(await codeOf(() => Z.readZip(Z.bytesSource(zip))), 'compressed');
    } finally { globalThis.DecompressionStream = real; }
    assert.equal(Z.zipErrors.compressed, 'This ZIP was compressed again after export. Use the file the app saved.');
  });

  await test('the ZIP writer refuses unsafe or repeated names, more than 65,534 files, and 4 GB', async () => {
    for (const name of ['', '../x.jpg', '/x.jpg', 'a\\b.jpg', 'C:x.jpg', 'a/../b', 'x\u0000y']) assert.equal(await codeOf(() => Z.zipWriter().add(name, new Uint8Array(1))), 'name', JSON.stringify(name));
    const writer = Z.zipWriter();
    writer.add('a.jpg', new Uint8Array(1));
    assert.equal(await codeOf(() => writer.add('a.jpg', new Uint8Array(1))), 'name', 'a name twice');
    const many = Z.zipWriter();
    const empty = new Uint8Array(0);
    assert.equal(Z.limits.files, 65534, 'one short of the ZIP64 marker (review 2026-12-05)');
    const parts = [];
    for (let i = 0; i < Z.limits.files; i++) parts.push(...many.add(`${i}.jpg`, empty));
    assert.equal(await codeOf(() => many.add('one-more.jpg', empty)), 'too-many');
    parts.push(...many.finish());
    assert.equal((await Z.readZip(Z.bytesSource(Z.joinParts(parts)))).length, 65534, 'the most the writer makes, its reader reads');
    assert.ok(!/in parts/.test(Z.zipErrors['too-many'] + Z.zipErrors['too-big']), 'no word of a split the card cannot make');
    // A stand-in that says it is nearly 4 GB (no real bytes): refused before anything is read.
    const sized = Z.zipWriter();
    const fake = new Uint8Array(1);
    Object.defineProperty(fake, 'length', { value: 0xffffffff - 20 });
    assert.equal(await codeOf(() => sized.add('big.jpg', fake)), 'too-big');
  });

  await test('the backup reminder: a backup without the food part does not count the food log as backed up (D108)', () => {
    const now = new Date('2026-12-25T12:00:00Z');
    const entry = at => ({ id: 'e1', createdAt: at });
    const part = (at, deleted = []) => ({ foods: [], meals: [], entries: [entry(at)], measurements: [], deleted });
    const lastExport = '2026-12-24T10:00:00.000Z';   // yesterday, made without the food part
    // The last backup with the food part was on 2026-12-01; food logged since: due at once, not after 14 days.
    assert.deepEqual(N.foodBackupDue({ lastExport, foodExport: '2026-12-01T10:00:00.000Z', part: part('2026-12-10T10:00:00Z'), now }), { reason: 'no-food' });
    assert.equal(N.foodBackupDue({ lastExport, foodExport: '2026-12-01T10:00:00.000Z', part: part('2026-11-30T10:00:00Z'), now }), null, 'nothing changed since the food was backed up');
    assert.deepEqual(N.foodBackupDue({ lastExport, foodExport: null, part: part('2026-11-30T10:00:00Z'), now }), { reason: 'no-food' }, 'no backup with the food part on record');
    assert.equal(N.foodBackupDue({ lastExport, foodExport: null, part: { foods: [], meals: [], entries: [], measurements: [], deleted: [] }, now }), null, 'nothing logged: nothing to cover');
    // The food part in the last backup (foodExport is that backup): as before.
    assert.equal(N.foodBackupDue({ lastExport, foodExport: lastExport, part: part('2026-12-24T11:00:00Z'), now }), null, 'a day old: quiet');
    assert.deepEqual(N.foodBackupDue({ lastExport: '2026-12-01T10:00:00.000Z', part: part('2026-12-05T10:00:00Z'), now }), { reason: 'old', days: 24 }, 'foodExport left out: lastExport, as before');
    // A deleted photo's tombstone is not food log (photos are never in the backup file).
    const photoStone = [{ store: 'photos', id: 'p1', at: '2026-12-20T10:00:00.000Z' }];
    assert.equal(N.foodBackupDue({ lastExport: '2026-12-01T10:00:00.000Z', part: part('2026-11-30T10:00:00Z', photoStone), now }), null, 'a photo deleted: no reminder');
    assert.deepEqual(N.foodBackupDue({ lastExport: '2026-12-01T10:00:00.000Z', part: part('2026-11-30T10:00:00Z', [{ ...photoStone[0], store: 'entries' }]), now }),
      { reason: 'old', days: 24 }, 'an entry deleted still counts');
  });

  await test('the food-part mark: markExported keeps the time of the last backup that held the food part (D108)', () => {
    const source = read('workout-storage.js');
    const make = (seed = {}) => {
      const data = new Map(Object.entries(seed));
      const localStorage = { getItem: key => (data.has(key) ? data.get(key) : null), setItem: (key, value) => data.set(key, String(value)), removeItem: key => data.delete(key),
        get length() { return data.size; }, key: i => [...data.keys()][i] ?? null };
      const window = {};
      vm.runInNewContext(source, { window, localStorage, navigator: {}, JSON, Date, Number, Math, Map, Set, Array, Object, String, Promise, Error, RangeError, TypeError });
      return window.workoutStorage;
    };
    const W = make();
    const food = { targets: [], settings: {} };
    const t1 = new Date('2026-12-01T10:00:00Z');
    const t2 = new Date('2026-12-10T10:00:00Z');
    const t3 = new Date('2026-12-20T10:00:00Z');
    const t4 = new Date('2026-12-22T10:00:00Z');
    const foodNow = () => W.lastFoodExport({ lastExport: W.readLastExport(), marks: W.readExportMarks() });
    assert.equal(foodNow(), null, 'no backup');
    W.markExported(t1, W.backupMarks({ nutrition: food }));
    assert.equal(W.readExportMarks().food, t1.toISOString());
    assert.equal(foodNow(), t1.toISOString(), 'a backup with the food part');
    W.markExported(t2, W.backupMarks({ nutrition: null }));
    assert.equal(foodNow(), t1.toISOString(), 'one without it: the food part was last backed up before');
    W.markExported(t3, W.backupMarks({ nutrition: null }));
    assert.equal(foodNow(), t1.toISOString(), 'carried through a second one without it');
    W.markExported(t4, W.backupMarks({ nutrition: food }));
    assert.equal(foodNow(), t4.toISOString(), 'and set again by one with it');
    W.markExported(t4);
    assert.equal(foodNow(), t4.toISOString(), 'an older caller with no marks: the backup\'s own time, as before');
    // Marks from before 2026-12-05 (no food field): with the food part, that backup; without it, unknown.
    const at = '2026-12-01T10:00:00.000Z';
    assert.equal(W.lastFoodExport({ lastExport: at, marks: { v: 1, at, weighIns: 'x', nutrition: 'y' } }), at);
    assert.equal(W.lastFoodExport({ lastExport: at, marks: { v: 1, at, weighIns: 'x', nutrition: null } }), null);
    assert.equal(W.lastFoodExport({ lastExport: at, marks: { v: 1, at, nutrition: null, food: '2026-12-05T00:00:00.000Z' } }), null, 'a food time after the backup is not believed');
    assert.equal(W.lastFoodExport({ lastExport: at, marks: { v: 3, at, nutrition: null, food: null } }), at, 'marks of another version: the backup\'s time');
    assert.equal(W.lastFoodExport({ lastExport: at, marks: { v: 1, at: '2026-11-01T00:00:00.000Z', nutrition: null } }), at, 'marks of another backup: the backup\'s time');
    // The two joined, as Home does: a backup without the food part leaves the food reminder due.
    const part = { foods: [], meals: [], entries: [{ id: 'e', createdAt: '2026-12-15T10:00:00.000Z' }], measurements: [], deleted: [] };
    const fresh = make();
    fresh.markExported(t1, fresh.backupMarks({ nutrition: food }));
    fresh.markExported(t3, fresh.backupMarks({ nutrition: null }));
    const lastExport = fresh.readLastExport();
    assert.deepEqual(N.foodBackupDue({ lastExport, foodExport: fresh.lastFoodExport({ lastExport, marks: fresh.readExportMarks() }), part, now: t4 }), { reason: 'no-food' });
    fresh.markExported(t4, fresh.backupMarks({ nutrition: food }));
    assert.equal(N.foodBackupDue({ lastExport: fresh.readLastExport(), foodExport: fresh.lastFoodExport({ lastExport: fresh.readLastExport(), marks: fresh.readExportMarks() }), part, now: t4 }), null,
      'after a backup with it: quiet');
  });

  await test('the page: no markup parsing, no capture attribute, a file input for images, its files in the offline list and in order', () => {
    const page = read('nutrition-photos.js');
    assert.ok(!/innerHTML|outerHTML|insertAdjacentHTML|document\.write/.test(page), 'never parses text as markup');
    assert.ok(!/capture['"]?\s*:|setAttribute\('capture'/.test(page), 'no capture attribute: the iPhone offers Take Photo and Photo Library');
    assert.ok(page.includes("fileInput('image/*'"), 'accept="image/*"');
    assert.ok(/img\.decode\(\)/.test(page) && !/createImageBitmap/.test(page), 'decoded through <img> and decode() (D18)');
    assert.ok(/navigator\.storage/.test(page) && /\.persist\(\)/.test(page), 'asks the browser to keep the storage');
    assert.ok(!/localStorage/.test(page), 'photos never touch localStorage');
    assert.ok(!/document\.|window\.|indexedDB|fetch\(/.test(read('nutrition-zip.js')), 'the ZIP code is pure');
    const worker = read('service-worker.js');
    for (const file of ['nutrition-photos.js', 'nutrition-zip.js']) assert.ok(worker.includes(`'${file}'`), `${file} is saved for offline`);
    // Since 2026-12-09 the photos are in the Progress tab's Body section (history.html), after the helpers that
    // progress-body-ui.js gives them in place of nutrition.js.
    const html = read('history.html');
    const at = name => html.indexOf(`src="${name}"`);
    assert.ok(at('progress-body-ui.js') > 0 && at('progress-body-ui.js') < at('nutrition-zip.js') && at('nutrition-zip.js') < at('nutrition-photos.js') && at('nutrition-photos.js') < at('nutrition-progress.js'), 'script order');
    const home = read('home-data.js');
    assert.ok(home.includes('Progress photos are not in the backup file.') && home.includes('photoCount > 0'), 'the words after Download, only with a photo (D106)');
    assert.ok(!/photos/.test(home.match(/data\.nutrition = [^;]+;/)[0]), 'the backup file holds only the food part');
  });

  console.log(`PASS: progress photos, ZIP and the food-part mark, ${passed.length} tests.`);
})();
