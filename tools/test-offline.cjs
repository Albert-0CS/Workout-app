const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.resolve(__dirname, '..');
const scope = 'https://example.test/workout/';
const cacheData = new Map();
const handlers = new Map();
const requestUrl = request => String(request.url ?? request);
const appPath = request => requestUrl(request).slice(scope.length).split('?')[0] || 'index.html';
let networkStatus = 200;
let claimed = false;
let skippedWaiting = false;

async function fetchFile(request) {
  if (networkStatus === 0) throw new TypeError('Network unavailable');
  // A weak connection: the reply arrives, but only after the worker's wait has passed.
  if (networkStatus === 'slow') {
    await new Promise(resolve => setTimeout(resolve, 400));
    return new Response(`fresh ${appPath(request)}`);
  }
  // Headers and the first bytes arrive quickly, then the download stalls.
  if (networkStatus === 'stall') {
    return new Response(new ReadableStream({
      async start(controller) {
        controller.enqueue(new TextEncoder().encode('partial'));
        await new Promise(resolve => setTimeout(resolve, 400));
        controller.enqueue(new TextEncoder().encode(' rest'));
        controller.close();
      },
    }));
  }
  if (networkStatus !== 200) return new Response('', { status: networkStatus });
  const file = path.join(root, appPath(request));
  return fs.existsSync(file) ? new Response(fs.readFileSync(file)) : new Response('', { status: 404 });
}

const caches = {
  keys: async () => [...cacheData.keys()],
  delete: async name => cacheData.delete(name),
  async open(name) {
    if (!cacheData.has(name)) cacheData.set(name, new Map());
    const entries = cacheData.get(name);
    return {
      async addAll(requests) {
        const required = await Promise.all(requests.map(fetchFile));
        assert.ok(required.every(response => response.ok), 'every shell file can be fetched');
        requests.forEach((request, index) => entries.set(request.url, required[index]));
      },
      // Like a real cache, the new entry replaces the old one only once its whole body has arrived.
      async put(request, response) {
        const body = await response.arrayBuffer();
        entries.set(requestUrl(request), new Response(body, { status: response.status, headers: response.headers }));
      },
      async match(request) { return entries.get(requestUrl(request))?.clone(); },
      async keys() { return [...entries.keys()].map(url => new Request(url)); },
      async delete(request) { return entries.delete(requestUrl(request)); },
    };
  },
};

const worker = fs.readFileSync(path.join(root, 'service-worker.js'), 'utf8');
vm.runInNewContext(worker, {
  self: {
    registration: { scope },
    clients: { async claim() { claimed = true; } },
    skipWaiting: () => { skippedWaiting = true; },
    addEventListener: (type, handler) => handlers.set(type, handler),
  },
  fetch: fetchFile, caches, Request, Response, URL, AbortController,
  // The worker's network wait is shortened so the weak-signal case runs quickly.
  setTimeout: (fn, ms, ...args) => setTimeout(fn, Math.min(ms, 15), ...args), clearTimeout,
}, { filename: 'service-worker.js' });
const imageLimit = Number(worker.match(/const imageLimit = (\d+)/)[1]);
// The shim above shortens the wait, so check the real value separately: long enough for an ordinary
// connection, short enough that a weak one falls back quickly.
const networkWait = Number(worker.match(/const networkWait = (\d+)/)[1]);
assert.ok(networkWait >= 1000 && networkWait <= 5000, `network wait is ${networkWait} ms`);

let lastAnswerMs = 0;   // how long the page waited for its answer, apart from background work
async function dispatch(type, request, clients = {}) {
  const waits = [];
  let response;
  handlers.get(type)({
    request, ...clients,
    waitUntil: work => waits.push(work),
    respondWith: value => { response = value; },
  });
  const started = Date.now();
  const answer = await response;
  lastAnswerMs = Date.now() - started;
  await Promise.all(waits);
  return answer;
}

// clients: { clientId } for a page's own files, { resultingClientId } for the page being opened.
async function get(route, mode = 'navigate', destination = 'document', clients = {}) {
  return dispatch('fetch', { url: new URL(route, scope).href, method: 'GET', mode, destination, headers: new Headers() }, clients);
}

// Download all guides (2026-12-09, track D3): offline-guides.json, library-offline.js's pure part, and the worker
// serving and keeping the guides cache.
async function testGuides() {
  const stamp = require('./stamp-offline.cjs');
  const guides = require('../library-offline.js');
  const shellPaths = new Set(vm.runInNewContext(worker.match(/const shellFiles = (\[[\s\S]*?\]);/)[1]));
  // The list is current: stamp-offline.cjs writes it, and a changed profile or picture needs a new one.
  const list = stamp.guideList();
  assert.equal(fs.readFileSync(stamp.guidesFile, 'utf8'), stamp.guideText(list), 'offline-guides.json is out of date: run node tools/stamp-offline.cjs');
  const written = JSON.parse(fs.readFileSync(stamp.guidesFile, 'utf8'));
  assert.ok(guides.checkManifest(written), 'the written list passes the page\'s own check');
  const libraryPages = [...new Set([...fs.readFileSync(path.join(root, 'library.html'), 'utf8').matchAll(/class="exercise-result-link" href="([^"]+)"/g)].map(m => m[1]))];
  assert.deepEqual(written.guides.map(guide => guide[0]), libraryPages, 'one guide for every library card, in order');
  assert.ok(written.guides.every(guide => guide.length >= 2), 'every guide has its movement picture');
  assert.ok(!written.guides.flat().some(file => shellPaths.has(file)), 'nothing the shell already saves');
  assert.equal(written.bytes, Object.values(written.files).reduce((sum, [size]) => sum + size, 0));
  assert.ok(written.bytes > 15e6 && written.bytes < 40e6, `the guides are about 23 MB: ${written.bytes}`);
  assert.equal(guides.sizeText(written.bytes), '23 MB', 'the size the About page and the button name');
  // The cache's name agrees in both files.
  const workerGuides = worker.match(/const guidesCache = `\$\{cachePrefix\}([^`]+)`;/)[1];
  assert.equal(workerGuides, guides.settings.cacheVersion, 'service-worker.js and library-offline.js name the same guides cache');
  assert.match(worker.match(/const current = new Set\(\[([^\]]+)\]\)/)[1], /guidesCache/, 'activate keeps the guides');
  // The page's check refuses a list it should not fetch from.
  assert.ok(!guides.checkManifest({ ...written, format: 2 }));
  assert.ok(!guides.checkManifest({ ...written, files: { ...written.files, '../index.html': [1, 'aaaaaaaaaaaa'] } }));
  assert.ok(!guides.checkManifest({ ...written, guides: [['missing.html']] }));
  assert.ok(!guides.checkManifest({ ...written, files: { ...written.files, 'a.html': [-1, 'aaaaaaaaaaaa'] } }));

  // Pure plan and words on a small list.
  const small = { format: 1, bytes: 3_500_000, guides: [['a.html', 'a.webp'], ['b.html', 'b.webp', 'shared.webp'], ['c.html', 'shared.webp']],
    files: { 'a.html': [5000, '111111111111'], 'a.webp': [1_000_000, '222222222222'], 'b.html': [5000, '333333333333'], 'b.webp': [1_490_000, '444444444444'],
      'c.html': [0, '555555555555'], 'shared.webp': [1_000_000, '666666666666'] } };
  assert.ok(guides.checkManifest(small));
  const describe0 = (result, context) => guides.describe(result, context);
  const none = guides.plan(small, guides.readSaved(null));
  assert.equal(none.kind, 'none');
  assert.equal(none.work.length, 3);
  assert.equal(none.bytes, 3_500_000, 'a shared picture is counted once');
  assert.deepEqual(guides.describe(none), { meta: '3 guides · 3.5 MB', button: 'Download', label: 'Download all 3 guides, 3.5 MB', message: null });
  const savedA = guides.readSaved({ format: 1, files: { 'a.html': '111111111111', 'a.webp': '222222222222', 'shared.webp': '666666666666' } });
  const partial = guides.plan(small, savedA);
  assert.equal(partial.kind, 'partial');
  assert.equal(partial.whole, 1);
  assert.deepEqual(partial.work.map(item => item.files), [['b.webp', 'b.html'], ['c.html']], 'only what is missing, pictures first and the page last (review 1, C1)');
  assert.equal(partial.bytes, 1_495_000);
  assert.equal(guides.describe(partial, { stopped: 'cancelled' }).meta, '1 of 3 saved · 1.5 MB left');
  assert.equal(guides.describe(partial, { stopped: 'cancelled' }).message, null, 'a stop you asked for needs no sentence');
  assert.equal(guides.describe(partial, { stopped: 'cancelled' }).button, 'Continue');
  assert.equal(guides.describe(partial, { stopped: 'cancelled' }).label, 'Continue saving guides, 1.5 MB left');
  assert.match(guides.describe(partial, { stopped: 'space' }).message, /^This phone ran out of space\. The saved guides open with no signal\. Free some space/);
  assert.match(guides.describe(partial, { stopped: 'network' }).message, /^The signal dropped\./);
  assert.equal(guides.describe(partial, { failed: 1 }).message, '1 guide could not be saved this time.');
  // A record that outlives a cleared cache claims nothing.
  assert.equal(guides.plan(small, savedA, new Set()).kind, 'none');
  const everything = { 'a.html': '111111111111', 'a.webp': '222222222222', 'b.html': '333333333333', 'b.webp': '444444444444', 'c.html': '555555555555', 'shared.webp': '666666666666' };
  const complete = guides.plan(small, guides.readSaved({ format: 1, complete: true, files: everything }));
  assert.equal(complete.kind, 'complete');
  assert.equal(guides.describe(complete).meta, 'All 3 saved · 3.5 MB');
  assert.equal(guides.describe(complete).done, true);
  assert.equal(guides.describe(complete).button, null);
  // A later list: b.webp changed, d joined, c left. A complete download asks for an update of just those.
  const later = { ...small, guides: [small.guides[0], small.guides[1], ['d.html', 'shared.webp']],
    files: { ...small.files, 'b.webp': [1_490_000, '777777777777'], 'd.html': [7000, '888888888888'] } };
  delete later.files['c.html'];
  const update = guides.plan(later, guides.readSaved({ format: 1, complete: true, files: everything }));
  assert.equal(update.kind, 'update');
  assert.deepEqual(update.work.map(item => item.files), [['b.webp'], ['d.html']]);
  assert.deepEqual(update.removed, ['c.html']);
  assert.equal(update.whole, 2, 'a changed guide still opens offline in its older form');
  assert.ok(update.bytes <= guides.settings.autoRefreshBytes, 'small enough to be fetched again without asking');
  assert.equal(guides.describe(update).meta, '2 changed · 1.5 MB');
  assert.equal(guides.describe(update).label, 'Update 2 guides, 1.5 MB');
  // The same change after a download that was stopped part way is not an update: the card offers Continue.
  assert.equal(guides.plan(later, guides.readSaved({ format: 1, files: everything })).kind, 'partial');
  // Offline words.
  assert.equal(guides.describe(none, { online: false }).meta, 'Needs a signal to save');
  assert.equal(guides.describe({ ...partial, total: 3, whole: 3 }, { online: false }).meta, 'All 3 saved');
  assert.equal(guides.describe(partial, { online: false }).meta, '1 of 3 saved');
  // Every short line fits one line beside the button at 320 px (about 30 characters at 12 px).
  for (const words of [none, partial, complete, update].flatMap(result => [describe0(result), describe0(result, { stopped: 'space' })])) assert.ok(words.meta.length <= 32, words.meta);
  // Bad records read as nothing saved.
  for (const record of [null, 'x', { format: 2, files: {} }, { format: 1 }]) assert.deepEqual(guides.readSaved(record).files, {});
  assert.deepEqual(guides.readSaved({ format: 1, files: { '../x.html': '111111111111', 'a.html': 'nothex' } }).files, {});
  // Sizes as a phone shows them.
  assert.equal(guides.sizeText(22_896_089), '23 MB');
  assert.equal(guides.sizeText(9_100_000), '9.1 MB');
  assert.equal(guides.sizeText(340_000), '0.3 MB');
  assert.equal(guides.sizeText(42_000), '42 KB');
  assert.equal(guides.sizeText(0), '1 KB');
  assert.equal(guides.progressText(84, 211, 9_100_000, 22_896_089), '84 of 211 · 9.1 of 23 MB');
  assert.equal(guides.progressText(211, 211, 22_896_089, 22_896_089), '211 of 211 · 23 of 23 MB');
  assert.equal(guides.progressText(1, 2, 20_000, 42_000), '1 of 2 · 20 KB of 42 KB');
  // Free space.
  assert.deepEqual(guides.roomFor(23e6, { quota: 100e6, usage: 10e6 }), { enough: true, free: 90e6 });
  assert.equal(guides.roomFor(23e6, { quota: 30e6, usage: 10e6 }).enough, false, 'too little room');
  assert.equal(guides.roomFor(23e6, { quota: 38e6, usage: 10e6 }).enough, false, 'the size plus the app\'s reserve must fit (review 1, S2)');
  assert.equal(guides.roomFor(23e6, { quota: 39e6, usage: 10e6 }).enough, true);
  assert.equal(guides.settings.reserveBytes, 6e6);

  // M1 (review 1): Manage, with Remove behind it, whenever anything is saved and nothing is running, beside Continue
  // or Update too; never while saving.
  assert.deepEqual(guides.cardControls({ button: 'Continue', busy: false, anySaved: true }), { start: true, cancel: false, manage: true });
  assert.deepEqual(guides.cardControls({ button: 'Update', busy: false, anySaved: true }), { start: true, cancel: false, manage: true });
  assert.deepEqual(guides.cardControls({ button: null, busy: false, anySaved: true }), { start: false, cancel: false, manage: true });
  assert.deepEqual(guides.cardControls({ button: 'Download', busy: false, anySaved: false }), { start: true, cancel: false, manage: false });
  assert.deepEqual(guides.cardControls({ button: null, busy: true, anySaved: true }), { start: false, cancel: true, manage: false });
  // The words for a stopped partial download name a button, and Manage still shows beside it.
  assert.equal(guides.cardControls({ ...guides.describe(partial, { stopped: 'cancelled' }), busy: false, anySaved: true }).manage, true);

  // S1 (review 1): an update stopped part way never turns a complete download into a partial one.
  assert.equal(guides.completeAfter({ finished: false, wasComplete: true }), true);
  assert.equal(guides.completeAfter({ finished: true, wasComplete: false }), true);
  assert.equal(guides.completeAfter({ finished: false, wasComplete: false }), false);
  {
    // All three guides changed; the update stopped after one. The record stays complete, so the next visit plans an
    // update (quietly fetched when small), not "Continue".
    const changedAll = { ...small, files: Object.fromEntries(Object.entries(small.files).map(([file, [size]], i) => [file, [size, String(i).repeat(12)]])) };
    const half = { ...everything, 'a.webp': '000000000000', 'a.html': '111111111111' };
    const record = guides.readSaved({ format: 1, complete: guides.completeAfter({ finished: false, wasComplete: true }), files: half });
    assert.equal(guides.plan(changedAll, record).kind, 'update');
  }

  // S2 (review 1): out of space, the guides saved last go again until the reserve is free; a shared picture stays
  // while a kept guide uses it.
  {
    const back = guides.giveBack(small, ['a.html', 'b.html', 'c.html'], 1_000_000);
    assert.deepEqual(back.pages, ['c.html', 'b.html'], 'newest first, until the reserve is reached');
    assert.deepEqual(back.files.sort(), ['b.html', 'b.webp', 'c.html', 'shared.webp']);
    assert.equal(back.bytes, 5000 + 1_490_000 + 0 + 1_000_000);
    const one = guides.giveBack(small, ['c.html', 'b.html'], 1);
    assert.deepEqual(one.pages, ['b.html']);
    assert.deepEqual(one.files.sort(), ['b.html', 'b.webp'], 'shared.webp stays: c still uses it');
    assert.deepEqual(guides.giveBack(small, [], 6e6), { pages: [], files: [], bytes: 0 });
  }
  // 2026-12-17: guides an earlier run saved count too, so the reserve is found even when this run saved nothing; this
  // run's go first. A guide not wholly saved is never counted.
  {
    const all = Object.fromEntries(small.guides.flatMap(guide => [...guide.slice(1), guide[0]]).map(file => [file, small.files[file][1]]));
    const pages = small.guides.map(guide => guide[0]);
    assert.deepEqual(guides.savedOrder(small, all, []), pages, 'in the order saved');
    assert.deepEqual(guides.savedOrder(small, all, [pages[0]]), [...pages.slice(1), pages[0]], 'this run\'s last, so given back first');
    assert.ok(guides.giveBack(small, guides.savedOrder(small, all, []), 1).bytes >= 1);
    const { [pages[2]]: gone, ...part } = all;
    assert.deepEqual(guides.savedOrder(small, part, []), pages.slice(0, 2));
    assert.equal(guides.readSaved({ format: 1, complete: false, files: all, gaveBack: 3 }).gaveBack, 3, 'the count stays for the next visit');
    assert.equal('gaveBack' in guides.readSaved({ format: 1, files: all, gaveBack: 'x' }), false);
  }
  assert.equal(guides.roomFor(23e6, {}), null);

  // The worker: a never-opened profile and its picture, saved by Download all guides, open with no signal.
  const guidesName = guides.cacheName('/workout/');
  assert.equal(guidesName, `workout-optimizer:/workout/:${workerGuides}`);
  networkStatus = 200;
  const page = 'standing-machine-leg-curl.html';
  const entry = written.guides.find(guide => guide[0] === page);
  const store = await caches.open(guidesName);
  for (const file of entry) await store.put(new URL(file, scope).href, await fetchFile(new Request(new URL(file, scope).href)));
  networkStatus = 0;
  assert.equal(await (await get(page)).text(), fs.readFileSync(path.join(root, page), 'utf8'), 'a never-opened profile opens offline from the saved guides');
  assert.ok((await get(entry[1], 'no-cors', 'image')).ok, 'its picture too');
  // Weak signal: the saved guide after the wait, not the "needs a connection" page.
  networkStatus = 'slow';
  assert.equal(await (await get(page)).text(), fs.readFileSync(path.join(root, page), 'utf8'));
  assert.ok(lastAnswerMs < 200, `saved guide on weak signal: answered in ${lastAnswerMs} ms`);
  // A visit's copy, refreshed on every visit, comes before the download's.
  networkStatus = 200;
  await get('incline-db-press.html');
  await (await caches.open(guidesName)).put(new URL('incline-db-press.html', scope).href, new Response('older guide copy'));
  networkStatus = 0;
  assert.match(await (await get('incline-db-press.html')).text(), /Incline Dumbbell Press/);
  // The worker never writes the guides cache itself.
  assert.ok(!(await (await caches.open(guidesName)).keys()).some(request => request.url.endsWith('barbell-curls.html')));

  // The About page's version question.
  let answered;
  handlers.get('message')({ data: { type: 'version' }, ports: [{ postMessage: value => { answered = value; } }] });
  assert.equal(answered.version, worker.match(/const shellVersion = '([^']*)';/)[1]);
  assert.match(answered.stamped, /^\d{4}-\d{2}-\d{2}$/);
  handlers.get('message')({ data: { type: 'other' }, ports: [{ postMessage: () => assert.fail('only the version question is answered') }] });
  handlers.get('message')({ data: null });

  // An app update (a new shell version) keeps the guides and the other kept caches, and drops the old shell.
  networkStatus = 200;
  const currentShell = [...cacheData.keys()].find(name => name.startsWith('workout-optimizer:/workout/:shell-'));
  await caches.open('workout-optimizer:/workout/:shell-0000000000');
  await dispatch('activate');
  assert.ok(cacheData.has(guidesName), 'an update keeps the saved guides');
  assert.ok(cacheData.has(currentShell), 'the current shell stays');
  assert.ok(!cacheData.has('workout-optimizer:/workout/:shell-0000000000'), 'an older shell goes');
  assert.ok((await (await caches.open(guidesName)).keys()).length >= entry.length);
}

(async () => {
  await caches.open('unrelated-cache');
  await caches.open('workout-optimizer:/another-site/:shell-v0');
  await caches.open('workout-optimizer:/workout/:shell-v0');
  await dispatch('install');
  await dispatch('activate');
  assert.ok(claimed);
  assert.ok(skippedWaiting, 'a new version takes over without waiting for every window to close');
  // The saved set is named by the fingerprint of its files, which verify-project.cjs keeps current.
  const shellVersion = worker.match(/const shellVersion = '([^']*)';/)[1];
  assert.ok(cacheData.has(`workout-optimizer:/workout/:shell-${shellVersion}`), 'shell cache named by its fingerprint');
  assert.ok(cacheData.has('unrelated-cache'));
  assert.ok(cacheData.has('workout-optimizer:/another-site/:shell-v0'));
  assert.ok(!cacheData.has('workout-optimizer:/workout/:shell-v0'));
  const shell = [...cacheData.entries()].find(([name]) => name.startsWith('workout-optimizer:/workout/:shell-'))[1];
  for (const page of fs.readdirSync(root).filter(name => name.endsWith('.html'))) {
    const markup = fs.readFileSync(path.join(root, page), 'utf8');
    if (!markup.includes('src="app-navigation.js"')) continue;
    for (const [, asset] of markup.matchAll(/(?:src|href)="([\w/.-]+\.(?:js|css))"/g)) {
      assert.ok(shell.has(new URL(asset, scope).href), `${page}: missing offline dependency ${asset}`);
    }
  }

  // Every script and stylesheet a saved page loads is in the saved set, or the page is broken with no signal (the logger
  // and Progress both were, before 2026-12-17). Three ways in: the page's own tags, files a saved stylesheet names, and
  // files a saved script fetches later by name (the tab bar's "+", history.js's imports, chart.js's stylesheet).
  const local = reference => !/^(?:[a-z][a-z\d+.-]*:|\/\/|#)/i.test(reference);
  const bare = reference => reference.split(/[?#]/)[0].replace(/^\.\//, '');
  const inShell = file => shell.has(new URL(file, scope).href);
  // Not in the shell on purpose: the worker itself, and files with a cache of their own.
  const elsewhere = new Set(['service-worker.js', ...['barcodeFiles', 'foodDataFiles'].flatMap(name => vm.runInNewContext(worker.match(new RegExp(`const ${name} = (\\[[^\\]]*\\]);`))[1]))]);
  const shellNames = [...shell.keys()].map(url => url.slice(scope.length));
  const savedPages = shellNames.filter(name => name.endsWith('.html'));
  assert.ok(savedPages.length >= 8, `${savedPages.length} saved pages`);
  let tagged = 0, onDemand = 0;
  for (const page of savedPages) {
    const markup = fs.readFileSync(path.join(root, page), 'utf8').replace(/<!--[\s\S]*?-->/g, '');
    const wanted = [...markup.matchAll(/<script\b[^>]*\bsrc="([^"]+)"/g), ...[...markup.matchAll(/<link\b[^>]*>/g)]
      .filter(([tag]) => /\brel="(?:stylesheet|preload|manifest)"/.test(tag)).map(([tag]) => tag.match(/\bhref="([^"]+)"/))].map(match => match[1]);
    for (const reference of wanted.filter(local)) { tagged++; assert.ok(inShell(bare(reference)), `${page} loads ${reference}, which is not in shellFiles: the page would break offline`); }
  }
  for (const file of shellNames.filter(name => name.endsWith('.css'))) {
    for (const [, reference] of fs.readFileSync(path.join(root, file), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '').replace(/url\(("|')data:.*?\1\)/g, '').matchAll(/(?:url\(|@import\s+(?!url\())['"]?([^'")\s]+)/g)) {
      if (!local(reference)) continue;
      const target = path.posix.join(path.posix.dirname(file), bare(reference));
      assert.ok(inShell(target), `${file} uses ${target}, which is not in shellFiles`);
    }
  }
  for (const file of shellNames.filter(name => name.endsWith('.js'))) {
    const text = fs.readFileSync(path.join(root, file), 'utf8');
    for (const [, reference] of text.matchAll(/['"`]((?:\.\/)?(?:[\w-]+\/)*[\w.-]+\.(?:js|css))['"`]/g)) {
      const name = bare(reference);
      if (elsewhere.has(name) || !fs.existsSync(path.join(root, name))) continue;
      onDemand++;
      assert.ok(inShell(name), `${file} names ${name}, which is not in shellFiles: loading it later would fail offline`);
    }
  }
  assert.ok(tagged >= 70 && onDemand >= 7, `the scan found its references (${tagged} in pages, ${onDemand} by name in scripts)`);

  const manifest = await (await get('manifest.webmanifest', 'cors', 'manifest')).json();
  assert.equal(manifest.scope, './');
  assert.equal(manifest.start_url, './index.html');
  for (const icon of manifest.icons) {
    const contents = fs.readFileSync(path.join(root, icon.src));
    assert.equal(`${contents.readUInt32BE(16)}x${contents.readUInt32BE(20)}`, icon.sizes);
  }

  // Install also saved every library thumbnail in the list.
  const thumbList = JSON.parse(fs.readFileSync(path.join(root, 'thumbs/offline-images.json'), 'utf8'));
  const thumbs = [...cacheData.entries()].find(([name]) => name.startsWith('workout-optimizer:/workout/:thumbs-'))[1];
  assert.equal(thumbs.size, thumbList.length, 'every thumbnail saved at install');
  assert.ok(thumbList.length >= 200, `${thumbList.length} thumbnails listed`);

  const cachedProfile = 'flat-bench-press.html';
  const cachedImage = 'flat-bench-press-movement.webp';
  assert.ok((await get(cachedProfile)).ok);
  assert.ok((await get(cachedImage, 'cors', 'image')).ok);
  assert.equal((await get('no-such-exercise.html')).status, 404);
  assert.equal(await get('https://elsewhere.test/index.html'), undefined);
  assert.equal(await get('/another-site/index.html'), undefined);

  for (const status of [0, 503]) {
    networkStatus = status;
    for (const route of ['./', 'index.html?preview=sample', 'workout.html?summary=example&edit=1', 'program.html', 'library.html?tag=muscle-group:chest']) {
      const response = await get(route);
      assert.equal(await response.text(), fs.readFileSync(path.join(root, appPath(new URL(route, scope))), 'utf8'));
    }
    assert.ok((await get('exercise-catalog-data.js', 'cors', 'script')).ok);
    assert.match(await (await get(cachedProfile)).text(), /Flat Bench Press/);
    assert.ok((await get(cachedImage, 'cors', 'image')).ok);
    // Any library thumbnail works offline, even one never shown.
    assert.ok((await get(thumbList.at(-1), 'no-cors', 'image')).ok);
    const fallback = await (await get('incline-db-press.html')).text();
    assert.match(fallback, /This page needs a connection/);
    assert.match(fallback, /href="workout.html"/);
  }

  const savedFile = name => fs.readFileSync(path.join(root, name), 'utf8');
  // The network takes 400 ms here and the worker's wait is shortened to 15 ms.
  const quick = label => assert.ok(lastAnswerMs < 200, `${label}: answered in ${lastAnswerMs} ms, before the network`);
  const waitedForNetwork = label => assert.ok(lastAnswerMs >= 300, `${label}: answered in ${lastAnswerMs} ms`);
  // The app's own pages, scripts and styles open from the saved set at once, on any signal,
  // and a reply from the network never replaces them (only a new version of the worker does).
  for (const status of ['slow', 200]) {
    networkStatus = status;
    for (const [route, mode, destination] of [['program.html', 'navigate', 'document'], ['library.html?tag=muscle-group:chest', 'navigate', 'document'],
      ['program.js', 'no-cors', 'script'], ['styles.css', 'no-cors', 'style']]) {
      assert.equal(await (await get(route, mode, destination)).text(), savedFile(appPath(new URL(route, scope))), `${route} from the saved set`);
      quick(`${route} on ${status} signal`);
    }
  }
  networkStatus = 'stall';
  assert.equal(await (await get('workout.html')).text(), savedFile('workout.html'));
  quick('app page on a stalled connection');
  // Weak signal: a saved exercise page is shown after the wait, and the late reply refreshes it.
  networkStatus = 'slow';
  assert.equal(await (await get(cachedProfile, 'navigate', 'document', { resultingClientId: 'saved-page' })).text(), savedFile(cachedProfile));
  quick('saved exercise page');
  networkStatus = 0;
  assert.equal(await (await get(cachedProfile)).text(), `fresh ${cachedProfile}`, 'the late reply refreshed the saved exercise page');
  // Weak signal on a page never saved: wait for the network instead of failing.
  networkStatus = 'slow';
  assert.equal(await (await get('barbell-curls.html')).text(), 'fresh barbell-curls.html');
  waitedForNetwork('unsaved page');
  // A visited exercise page keeps its saved copy until the new one has fully arrived.
  networkStatus = 'stall';
  assert.equal(await (await get(cachedProfile)).text(), `fresh ${cachedProfile}`, 'the saved copy from the last full reply');
  quick('stalled profile');
  // Pictures come from the saved copy at once on any page.
  networkStatus = 'slow';
  assert.ok((await get(thumbList[0], 'no-cors', 'image', { clientId: 'network-page' })).ok);
  quick('saved thumbnail');

  networkStatus = 200;
  const illustrations = fs.readdirSync(root).filter(name => /-movement(?:-v\d+)?\.webp$/.test(name) && name !== cachedImage).slice(0, imageLimit);
  assert.equal(illustrations.length, imageLimit, 'enough illustrations to fill the image limit');
  await Promise.all(illustrations.map(name => get(name, 'cors', 'image')));
  networkStatus = 0;
  assert.equal((await get(cachedImage, 'cors', 'image')).type, 'error', 'the oldest optional image is evicted');
  assert.ok((await get(illustrations[0], 'cors', 'image')).ok);
  await testGuides();
  console.log('PASS: installable manifest, scoped cache cleanup, offline core and query routes, previewed pages and images, bounded optional caching, the About page\'s version answer, and Download all guides (list, plan, words, saved guides served offline and kept across an update).');
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
