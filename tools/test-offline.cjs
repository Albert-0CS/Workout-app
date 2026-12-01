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
  console.log('PASS: installable manifest, scoped cache cleanup, offline core and query routes, previewed pages and images, and bounded optional caching.');
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
