const scope = new URL(self.registration.scope);
const cachePrefix = `workout-optimizer:${scope.pathname}:`;
// The app's own pages, scripts and styles open from this saved copy at once, so switching tabs
// never waits for the network. The version is a fingerprint of those files, written by
// `node tools/stamp-offline.cjs` (verify-project.cjs fails when it is out of date). A new version
// makes this file change, so the phone downloads the whole new set in the background, and the
// next page opened uses it. Old and new files are never mixed.
const shellVersion = '5c569342ca';
// The day this fingerprint was stamped (also written by stamp-offline.cjs); the About page shows it with the version.
const shellStamped = '2026-12-22';
const shellCache = `${cachePrefix}shell-${shellVersion}`;
// v2: pages saved before 2026-12-01 point at the PNG pictures, which are no longer published.
const profileCache = `${cachePrefix}profiles-v2`;
// v2: the images are phone-sized WebP copies now (tools/make-images.cjs), so the old PNG entries go.
const imageCache = `${cachePrefix}images-v2`;
// Every library thumbnail (about 6 MB in all), listed in thumbs/offline-images.json and saved
// in the background after install, so the whole library shows its pictures offline.
const thumbCache = `${cachePrefix}thumbs-v1`;
// The barcode reader (ZXing 0.23.0, about 362 KB, D21, D140): not in the shell, so an app update never downloads it again
// and can't fail on it. It has a cache of its own, named by its version (nutrition-barcode.js names the same file and
// cache), filled in the background after install, on opening Nutrition with a signal and on first use, and read from
// there first: the file never changes,
// since a new version is a new file name.
const barcodeCache = `${cachePrefix}barcode-zxing-0.23.0`;
const barcodeFiles = ['vendor/zxing-0.23.0.min.js'];
// USDA FoodData Central's generic foods (about 0.9 MB, D186), kept the same way as the barcode reader: not in the shell,
// so an app update never downloads the list again and can't fail on it; its own cache, named by the data's version
// (nutrition-local.js names the same file), filled after install, on opening Nutrition with a signal and on first use,
// answered from there first, and kept across app versions. A new list is a new file name and a new cache name.
const foodDataCache = `${cachePrefix}food-usda-2026-10-29-2`;
const foodDataFiles = ['data/usda-foods-2026-10-29-2.json'];
// Every exercise guide and its pictures (about 23 MB), saved only when you tap Download on the library's Guides offline card
// (library-offline.js writes it; this worker only reads it). Named by its format, never by the app's version, so an app
// update keeps it (activate below), and the shell's own cache and update are untouched by it. The page refreshes
// changed guides itself by the hashes in offline-guides.json. A change to what this cache holds that an older page
// could not read is a new name here and in library-offline.js together (tools/test-offline.cjs checks they agree),
// and a profile change an older saved page cannot survive needs a new profiles name and a new guides name together.
// A worker from before this cache (c262570 and older) deletes it in its activate: a rollback costs a new download.
const guidesCache = `${cachePrefix}guides-v1`;
// Exercise pages and their full-size pictures (about 100 KB each) kept from recent visits.
const profileLimit = 60;
const imageLimit = 60;
// On weak gym signal, use the saved copy after this long instead of waiting for the network.
// The network reply still refreshes the saved copy when it arrives.
const networkWait = 3000;
// Pages that were opened from the saved copy. Their scripts and styles come from the saved copy
// too, right away, so a page never mixes saved HTML with newer code (or waits again for each file).
// Pages opened from the network wait for the network for their files, as before.
const savedClients = new Set();
function rememberSavedClient(id) {
  if (!id) return;
  savedClients.add(id);
  if (savedClients.size > 50) savedClients.delete(savedClients.values().next().value);
}

// Keep the training flows and shared profile code ready after one online visit.
// Profile pages and exercise illustrations are saved only after they are viewed.
const shellFiles = [
  'index.html', 'workout.html', 'program.html', 'library.html', 'offline.html', 'history.html',
  'styles.css', 'home.css', 'workout.css', 'program.css', 'library.css', 'history-page.css', 'history-page.js',
  'history.css', 'anatomy-rotation.css', 'chart.css', 'assets/phosphor/fill.css',
  'styles-ready.js', 'app-navigation.js', 'home.js', 'home-week.js', 'home-data.js', 'workout.js', 'workout-edit.js',
  'workout-storage.js', 'program.js', 'program-setup.js', 'progression.js', 'coach.js',
  'coach.html', 'coach-ai.css', 'coach-ai-home.css', 'coach-ai.js', 'coach-ai-data.js', 'coach-ai-client.js', 'coach-ai-program.js', 'coach-ai-tasks.js', 'coach-ai-page.js', 'coach-ai-home.js',
  'exercise-catalog.js', 'exercise-catalog-data.js', 'equipment.js', 'library.js',
  'exercise-search.js', 'logger-extras.js', 'records.js', 'weekly-sets.js',
  'anatomy.js', 'anatomy-rotation.js', 'anatomy-turntable.js', 'history.js', 'chart.js',
  // The rotating figure's five pictures (about 290 KB), so the History page's figure works offline from the first visit.
  'deadlift-rotation-rear.webp', 'deadlift-rotation-rear-quarter.webp', 'deadlift-rotation-side.webp',
  'deadlift-rotation-front-quarter.webp', 'anatomy-model-front.webp',
  'nutrition.html', 'nutrition.css', 'nutrition.js', 'nutrition-data.js', 'nutrition-storage.js', 'home-nutrition.js', 'food-glance.js', 'nutrition-progress.js', 'nutrition-history.js',
  'nutrition-photos.js', 'nutrition-zip.js',
  'nutrition-barcode.js', 'nutrition-scan.js', 'nutrition-scan.css',
  'calendar-strip.js',
  // About this app (2026-12-09), and the library's Guides offline card (library-offline.js).
  'about.html', 'about.css', 'about.js', 'library-offline.js',
  // Settings (2026-12-19, UX run U1), opened by Home's gear.
  'settings.html', 'settings.css', 'settings.js',
  // The first run on Home and the targets setup's screens (2026-12-19, UX run U4).
  'first-run.js', 'first-run.css', 'target-steps.js',
  // The logger's pop-ups, summary and "Why this target?" (2026-12-09); workout.js refuses to start without them.
  'workout-why.js', 'workout-sheets.js', 'workout-summary.js',
  // Progress: Body | Workout | Nutrition and the stimulus figure (2026-12-09).
  'muscle-stimulus.js', 'muscle-stimulus.css',
  'progress-body.css', 'progress-data.js', 'progress-workout-stats.js', 'progress-muscles.js',
  'progress-nutrition.js', 'progress-body-ui.js', 'progress-page.js',
  // The one way to start a workout (2026-12-08): Home loads it, and the tab bar's "+" fetches it on other pages.
  'start-flow.js',
  // The logger's Discard workout question (Feel run F3, 2026-12-21).
  'discard-sheet.js',
  // Bottom sheets that can be dragged (2026-12-19, UX run U3). start-flow.js fetches them where a page has no tags for them.
  'motion.js', 'sheet-motion.js', 'sheet-motion.css',
  // 2e: the Open Food Facts client. Its answers are never saved here: the fetch handler leaves other origins alone.
  'nutrition-online.js',
  // The local search over your foods and USDA's generic foods (D181); its data file has its own cache (foodDataCache).
  'nutrition-local.js',
  // The font: WOFF2 first. The TTF stays in the saved set for this release (lead's ruling, review 2 S2), so a phone
  // whose browser rejects the WOFF2 still has the font offline; drop it once the iPhone check in font-preview.html passes.
  'assets/type/PlusJakartaSans.woff2', 'assets/type/PlusJakartaSans.ttf', 'manifest.webmanifest',
  'assets/app-icon-192.png', 'assets/app-icon-512.png',
];
const shellPaths = new Set(shellFiles);
let runtimeWrites = Promise.resolve();

// Best effort: a thumbnail that fails to download is saved later, when it is first shown.
async function saveThumbnails() {
  try {
    const list = await (await fetch(new URL('thumbs/offline-images.json', scope), { cache: 'reload' })).json();
    const cache = await caches.open(thumbCache);
    const saved = new Set((await cache.keys()).map(request => request.url));
    const missing = list.filter(file => /^thumbs\/[a-z0-9-]+\.webp$/.test(file)).map(file => new URL(file, scope).href).filter(url => !saved.has(url));
    // A few at a time, so a phone on mobile data isn't flooded.
    for (let i = 0; i < missing.length; i += 8) {
      await Promise.allSettled(missing.slice(i, i + 8).map(async url => {
        // A download that stalls is given up after a while, so it can't hold up the install.
        const stop = new AbortController();
        const timer = setTimeout(() => stop.abort(), 20000);
        try {
          const response = await fetch(url, { signal: stop.signal });
          if (response.status === 200) await cache.put(url, response);
        } finally {
          clearTimeout(timer);
        }
      }));
    }
  } catch {
    // Offline or no list: nothing to do now.
  }
}

// Best effort, like the thumbnails: the barcode reader, once, so a first scan works offline. Already saved: nothing.
async function saveBarcodeReader() {
  return saveOwnCache(barcodeCache, barcodeFiles);
}
// The generic food list, the same way (D186).
async function saveFoodData() {
  return saveOwnCache(foodDataCache, foodDataFiles);
}
async function saveOwnCache(name, files) {
  try {
    const cache = await caches.open(name);
    for (const file of files) {
      const url = new URL(file, scope);
      if (await cache.match(url)) continue;
      const stop = new AbortController();
      const timer = setTimeout(() => stop.abort(), 30000);
      try {
        const response = await fetch(url, { signal: stop.signal });
        if (response.status === 200 && !response.redirected) await cache.put(url, response);
      } finally {
        clearTimeout(timer);
      }
    }
  } catch {
    // Offline: it is saved on first use instead.
  }
}

self.addEventListener('install', event => {
  // Take over as soon as the new set is saved, instead of waiting for every app window to close.
  self.skipWaiting();
  event.waitUntil(caches.open(shellCache).then(cache => cache.addAll(shellFiles.map(file => (
    new Request(new URL(file, scope), { cache: 'reload' })
  )))).then(() => Promise.all([saveThumbnails(), saveBarcodeReader(), saveFoodData()])));
});

self.addEventListener('activate', event => {
  // The barcode reader's cache stays across app versions; an older reader's cache (another name) is deleted.
  // So do the saved exercise guides: you chose to download them, and only you remove them (library-offline.js).
  const current = new Set([shellCache, profileCache, imageCache, thumbCache, barcodeCache, foodDataCache, guidesCache]);
  event.waitUntil((async () => {
    const names = await caches.keys();
    await Promise.all(names.filter(name => name.startsWith(cachePrefix) && !current.has(name)).map(name => caches.delete(name)));
    await self.clients.claim();
  })());
});

async function readCached(name, key) {
  try {
    return await (await caches.open(name)).match(key);
  } catch {
    return undefined;
  }
}
// An exercise page or picture: the copy saved from a visit, else the one saved by Download all guides.
// The visit's copy comes first because it is refreshed on every visit with a signal.
async function readSaved(name, key) {
  const saved = await readCached(name, key);
  if (saved || (name !== profileCache && name !== imageCache)) return saved;
  return readCached(guidesCache, key);
}

// The About page asks which version is running. A worker from before 2026-12-09 never answers, and About says so.
self.addEventListener('message', event => {
  if (event.data?.type !== 'version') return;
  event.ports?.[0]?.postMessage({ version: shellVersion, stamped: shellStamped });
});

function remember(name, key, response, limit) {
  if (!limit) return caches.open(name).then(cache => cache.put(key, response));
  // Serialize optional writes so simultaneous image loads share one cache limit.
  runtimeWrites = runtimeWrites.catch(() => {}).then(async () => {
    const cache = await caches.open(name);
    const entries = await cache.keys();
    // Replace in place and evict only after the new copy is stored, so a refresh that stalls
    // never leaves a visited page or image without its saved copy.
    const existing = entries.some(entry => entry.url === key.href);
    await cache.put(key, response);
    if (!existing && entries.length >= limit) await cache.delete(entries[0]);
  });
  return runtimeWrites;
}

self.addEventListener('fetch', event => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== scope.origin || !url.pathname.startsWith(scope.pathname) || request.headers.has('range')) return;

  const path = url.pathname.slice(scope.pathname.length) || 'index.html';
  // The barcode reader: its saved copy, else the network (and saved then). It is only ever asked for when you scan.
  // The generic food list the same way (D186).
  if (barcodeFiles.includes(path) || foodDataFiles.includes(path)) {
    const key = new URL(path, scope);
    const own = barcodeFiles.includes(path) ? barcodeCache : foodDataCache;
    event.respondWith((async () => {
      const saved = await readCached(own, key);
      if (saved) return saved;
      const response = await fetch(request).catch(() => undefined);
      if (response?.status === 200 && !response.redirected) event.waitUntil(remember(own, key, response.clone()).catch(() => {}));
      return response ?? Response.error();
    })());
    return;
  }
  // Opening Nutrition saves the reader too, once, quietly, if install could not (review 2, S4): one cache lookup when
  // it is already there.
  if (request.mode === 'navigate' && path === 'nutrition.html') event.waitUntil(saveBarcodeReader());
  if (request.mode === 'navigate' && path === 'nutrition.html') event.waitUntil(saveFoodData());
  let name;
  let limit;
  if (shellPaths.has(path)) name = shellCache;
  else if (/^thumbs\/[a-z0-9-]+\.webp$/.test(path)) name = thumbCache;
  else if (request.mode === 'navigate' && /^[a-z0-9-]+\.html$/.test(path)) {
    name = profileCache;
    limit = profileLimit;
  } else if (request.destination === 'image' && /\.(?:png|webp|jpeg|jpg|svg)$/i.test(path)) {
    name = imageCache;
    limit = imageLimit;
  } else return;

  // Query parameters like summary and tag are read by the page. The static file is shared.
  const key = new URL(path, scope);
  // The app's own files: always the saved set of this version, with no network wait.
  if (name === shellCache) {
    event.respondWith((async () => {
      const saved = await readCached(shellCache, key);
      if (saved) return saved;
      // The saved set is missing (storage cleared): use the network, and fall back for pages.
      const response = await fetch(request).catch(() => undefined);
      if (response?.status === 200 && !response.redirected) event.waitUntil(remember(shellCache, key, response.clone()).catch(() => {}));
      if (response) return response;
      return request.mode === 'navigate' ? (await readCached(shellCache, new URL('offline.html', scope))) ?? Response.error() : Response.error();
    })());
    return;
  }
  const network = fetch(request).catch(() => undefined);
  event.waitUntil(network.then(response => {
    if (response?.status === 200 && !response.redirected) return remember(name, key, response.clone(), limit);
  }).catch(() => {}));
  const navigate = request.mode === 'navigate';
  event.respondWith((async () => {
    // A page counts as arrived only once its whole body has, so a download that stalls after the
    // first bytes still falls back to the saved copy. (The cache copy above was cloned first.)
    const arrived = navigate ? network.then(response => (response?.status === 200
      ? response.blob().then(body => new Response(body, { status: response.status, statusText: response.statusText, headers: response.headers }), () => undefined)
      : response)) : network;
    // Pictures come from the saved copy first (refreshed in the background): an older picture
    // can't break a page the way an older script could, and the library stays quick on weak signal.
    if (!navigate && (name === thumbCache || name === imageCache || savedClients.has(event.clientId))) {
      const saved = await readSaved(name, key);
      if (saved) return saved;
    }
    let first;
    let timer;
    if (navigate) {
      const slow = new Promise(resolve => { timer = setTimeout(resolve, networkWait, 'slow'); });
      first = await Promise.race([arrived, slow]);
      clearTimeout(timer);
    } else first = await network;
    if (first !== 'slow' && first && first.status < 500) return first;
    const cached = await readSaved(name, key);
    if (cached) {
      if (navigate) rememberSavedClient(event.resultingClientId);
      return cached;
    }
    // Nothing saved yet: keep waiting for the network rather than failing early.
    const response = first === 'slow' ? await arrived : first;
    if (response && response.status < 500) return response;
    if (navigate) {
      const fallback = await readCached(shellCache, new URL('offline.html', scope));
      if (fallback) {
        rememberSavedClient(event.resultingClientId);
        return fallback;
      }
    }
    return response || Response.error();
  })());
});
