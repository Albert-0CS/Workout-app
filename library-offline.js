// Download all exercise guides (2026-12-09, track D3; App Showcase review, suggestion 8).
//
// Offline, an exercise profile you never opened used to say "This page needs a connection". The library's card under
// its title saves every guide the library lists, with its pictures, into a cache of its own (guidesCache in
// service-worker.js, which only reads it), so the whole library opens in a gym with no signal.
//
// - offline-guides.json (written by tools/stamp-offline.cjs) lists every guide's files with their size and a short
//   hash, so the size shows before starting and only missing or changed files are fetched.
// - What this phone holds is a small record in the same cache (savedKey): the hash of every file saved and the guide
//   list of the last download, so the card can say "84 of 211 saved" with no signal.
// - Persistent storage is asked for first. A free-space estimate under the size plus reserveBytes (kept for the app's
//   own updates) is said before starting; running out of space while saving stops cleanly, keeps every guide already
//   whole and gives back the guides saved last until reserveBytes are free again (review 1, S2).
// - The download runs in this page: leaving the Library or locking the phone stops it, and the card says so.
// - Manage (with Remove behind it) shows whenever anything is saved and nothing is running (review 1, M1).
// - A download that once finished stays complete through an update that is stopped part way (review 1, S1).
// - Two presses at once never start two runs: the run is claimed before the first wait (review 1, S6).
// - Cancel keeps what is saved; Continue fetches only the rest. Manage, then Remove saved guides, asks first and then
//   deletes the cache (pages and pictures you open with a signal are still kept for a while by the worker's visit
//   caches). When a download ends, focus goes to the card's short line, never to a button that took Cancel's place,
//   and presses are ignored for 400 ms after the buttons change (review 2, M1).
// - App updates never delete the cache (the worker keeps it in activate). When the library opens with a signal and the
//   list says some saved guides changed (or new ones joined a complete download), they are fetched again quietly when
//   that is at most autoRefreshBytes and the browser has not asked to save data; otherwise the card offers the update
//   with its size. A guide not yet updated still opens offline, in its older form.
//
// The arithmetic and the words are pure (Node: tools/test-offline.cjs); the page part runs only in a browser.
(() => {
  const settings = {
    format: 1,                  // offline-guides.json's format this file reads
    cacheVersion: 'guides-v1',  // the cache's name after the scope, as service-worker.js names it
    savedFile: 'offline-guides-saved.json', // the record of what is saved; no such file is ever published
    autoRefreshBytes: 5e6,      // changed guides up to this size are fetched again without asking
    parallel: 4,                // files fetched at a time
    saveEvery: 10,              // the record is written after this many guides, and at every stop
    // Room kept back for the app itself (review 1, S2): about two offline sets of the app, so an app update can still
    // install on a full phone. The free-space estimate must cover the size plus this, and a stop for space gives back
    // the guides saved last until this much is free again.
    reserveBytes: 6e6,
    listWait: 4000,             // the guide list is given up after this long (weak signal), and the record's state shows
    settleMs: 400,              // presses on the card are ignored this long after its buttons change
  };
  const fileName = /^[a-z0-9][a-z0-9-]*\.(?:html|webp)$/;
  const hashText = /^[0-9a-f]{12}$/;

  // The list must be exactly what stamp-offline.cjs writes, or nothing is fetched from it.
  function checkManifest(list) {
    if (!list || typeof list !== 'object' || list.format !== settings.format) return false;
    if (!Array.isArray(list.guides) || !list.guides.length || !list.files || typeof list.files !== 'object') return false;
    for (const [file, entry] of Object.entries(list.files)) {
      if (!fileName.test(file) || !Array.isArray(entry) || !Number.isInteger(entry[0]) || entry[0] < 0 || !hashText.test(entry[1])) return false;
    }
    return list.guides.every(guide => Array.isArray(guide) && guide.length >= 1 && /\.html$/.test(guide[0]) &&
      guide.every(file => typeof file === 'string' && Object.hasOwn(list.files, file)));
  }

  // The record of what this phone holds; anything else reads as nothing saved.
  function readSaved(record) {
    if (!record || typeof record !== 'object' || record.format !== settings.format || !record.files || typeof record.files !== 'object') {
      return { files: {}, guides: [], complete: false };
    }
    const files = {};
    for (const [file, hash] of Object.entries(record.files)) if (fileName.test(file) && hashText.test(hash)) files[file] = hash;
    const guides = Array.isArray(record.guides) ? record.guides.filter(guide => Array.isArray(guide) && guide.every(file => fileName.test(file))) : [];
    // gaveBack: how many guides the last run took off again for room, so the card still says it on the next visit.
    const gaveBack = Number.isInteger(record.gaveBack) && record.gaveBack > 0 ? { gaveBack: record.gaveBack } : {};
    return { files, guides, complete: record.complete === true, ...gaveBack };
  }

  // What is saved against what the list holds now. saved: readSaved's answer. present: the files really in the cache
  // (a record can outlive a cache the browser cleared), or null to trust the record.
  // kind: 'none' (nothing saved), 'complete', 'update' (a complete download that the list has moved past: changed or
  // new guides) or 'partial' (stopped part way).
  function plan(list, saved, present = null) {
    const has = file => Object.hasOwn(saved.files, file) && (!present || present.has(file));
    const current = file => has(file) && saved.files[file] === list.files[file][1];
    const work = [];
    const needed = new Set();
    let whole = 0;
    let currentGuides = 0;
    for (const guide of list.guides) {
      // Pictures first and the page last (review 1, C1): a stop never leaves a saved page without its picture.
      const files = [...guide.slice(1), guide[0]].filter(file => !current(file));
      if (guide.every(has)) whole++;
      if (!files.length) currentGuides++;
      else work.push({ page: guide[0], files });
      files.forEach(file => needed.add(file));
    }
    const bytes = [...needed].reduce((sum, file) => sum + list.files[file][0], 0);
    const removed = Object.keys(saved.files).filter(file => !Object.hasOwn(list.files, file));
    const anySaved = Object.keys(saved.files).some(has);
    const kind = !anySaved ? 'none' : !work.length ? 'complete' : saved.complete ? 'update' : 'partial';
    return { kind, total: list.guides.length, whole, current: currentGuides, work, bytes, allBytes: list.bytes, removed };
  }

  // Sizes as a phone's storage screen shows them: decimal megabytes.
  function sizeText(bytes) {
    if (bytes >= 9.95e6) return `${Math.round(bytes / 1e6)} MB`;
    if (bytes >= 1e5) return `${(Math.round(bytes / 1e5) / 10).toFixed(1)} MB`;
    return `${Math.max(1, Math.round(bytes / 1e3))} KB`;
  }
  const guidesWord = count => `${count.toLocaleString('en-US')} ${count === 1 ? 'guide' : 'guides'}`;

  // The card is one compact row (review 2, S5 and S6): a short line under the title and one button, the same height in
  // every state, so nothing below it moves when the check lands. meta: that line. button: the button's words, label:
  // its full name (it starts with the words). message: a longer sentence under the row, only after something you did
  // (a stop, a failure, the free-space warning). done: everything is saved.
  // online: whether the list could be read just now.
  function describe(result, { online = true, stopped = null, failed = 0 } = {}) {
    const { kind, total, whole, work, bytes, allBytes } = result;
    const left = `${whole} of ${total} saved · ${sizeText(bytes)} left`;
    const failedLine = failed ? `${guidesWord(failed)} could not be saved this time.` : null;
    const cont = { button: 'Continue', label: `Continue saving guides, ${sizeText(bytes)} left` };
    if (!online) {
      if (kind === 'none') return { meta: 'Needs a signal to save', button: null, message: null };
      if (whole >= total) return { meta: `All ${total} saved`, button: null, message: null, done: true };
      return { meta: `${whole} of ${total} saved`, button: null, message: null };
    }
    if (stopped === 'space') return { meta: left, ...cont, message: ['This phone ran out of space. The saved guides open with no signal. Free some space, then continue.', failedLine].filter(Boolean).join(' ') };
    if (stopped === 'network') return { meta: left, ...cont, message: ['The signal dropped. The saved guides open with no signal. Continue when you have a signal.', failedLine].filter(Boolean).join(' ') };
    if (kind === 'none') return { meta: `${total} guides · ${sizeText(allBytes)}`, button: 'Download', label: `Download all ${total} guides, ${sizeText(allBytes)}`, message: failedLine };
    if (kind === 'complete') return { meta: `All ${total} saved · ${sizeText(allBytes)}`, button: null, message: failedLine, done: true };
    if (kind === 'update') return { meta: `${work.length} changed · ${sizeText(bytes)}`, button: 'Update', label: `Update ${guidesWord(work.length)}, ${sizeText(bytes)}`, message: failedLine };
    return { meta: left, ...cont, message: failedLine };
  }

  // The number before "of" in the unit of the total: "3.1 of 23 MB".
  function sizeOf(doneBytes, totalBytes) {
    const total = sizeText(totalBytes);
    if (!total.endsWith(' MB')) return `${sizeText(doneBytes)} of ${total}`;
    const done = doneBytes >= 9.95e6 ? String(Math.round(doneBytes / 1e6)) : (Math.round(doneBytes / 1e5) / 10).toFixed(1);
    return `${done} of ${total}`;
  }
  // "26 of 211 · 3.1 of 23 MB": short enough for one line at 320 px (review 2, C2).
  function progressText(doneGuides, totalGuides, doneBytes, totalBytes) {
    return `${doneGuides} of ${totalGuides} · ${sizeOf(doneBytes, totalBytes)}`;
  }

  // Free space against the size, from navigator.storage.estimate(). null when the browser gives no estimate.
  function roomFor(bytes, estimate) {
    if (!estimate || !Number.isFinite(estimate.quota) || !Number.isFinite(estimate.usage)) return null;
    const free = Math.max(0, estimate.quota - estimate.usage);
    return { enough: free >= bytes + settings.reserveBytes, free };
  }

  // The order giveBack takes from (2026-12-17): the guides earlier runs saved, then this run's, each in the order saved, so
  // the room is found even when this run saved little or nothing. files: the record's, in the order they were saved.
  const savedOrder = (list, files, finished) => {
    const done = new Set(finished);
    const pages = new Set(list.guides.filter(guide => guide.every(file => Object.hasOwn(files, file))).map(guide => guide[0]));
    return [...Object.keys(files).filter(file => pages.has(file) && !done.has(file)), ...finished];
  };
  const spaceWords = (count, result) => `This phone ran out of space. ${guidesWord(count)} ${count === 1 ? 'was' : 'were'} taken off again to leave room for app updates; ${result.whole} of ${result.total} open with no signal. Free some space, then continue.`;

  // Whether the record still says "complete" after a run (review 1, S1): a download that once finished stays complete
  // through an update that is stopped or left part way, so the next visit offers (or quietly runs) the update again
  // instead of calling it a partial download. Only a finished run makes a first download complete.
  const completeAfter = ({ finished, wasComplete }) => Boolean(finished || wasComplete);

  // After a stop for space (review 1, S2): the guides saved last, newest first, to take off again until reserve bytes
  // are free, so the app's own update can still install. order: every whole guide's page, the last saved last. A file
  // another kept guide uses stays. Gives { pages, files, bytes }.
  function giveBack(list, order, reserve = settings.reserveBytes) {
    const byPage = new Map(list.guides.map(guide => [guide[0], guide]));
    const dropped = new Set();
    // The files only dropped guides use: a file still used by a guide that stays is kept, and not counted as freed.
    const freed = () => {
      const kept = new Set(list.guides.filter(guide => !dropped.has(guide[0])).flat());
      const files = [...new Set([...dropped].flatMap(page => byPage.get(page)))].filter(file => !kept.has(file));
      return { files, bytes: files.reduce((sum, file) => sum + (list.files[file]?.[0] ?? 0), 0) };
    };
    let result = { files: [], bytes: 0 };
    for (const page of [...order].reverse()) {
      if (result.bytes >= reserve) break;
      if (!byPage.has(page)) continue;
      dropped.add(page);
      result = freed();
    }
    return { pages: [...dropped], ...result };
  }

  // Which of the card's buttons show (review 1, M1): Cancel while saving; otherwise the state's own button, and Manage
  // (with Remove behind it) whenever anything is saved, beside Continue or Update too.
  const cardControls = ({ button, busy, anySaved }) => ({ start: !busy && Boolean(button), cancel: Boolean(busy), manage: !busy && Boolean(anySaved) });

  const cacheName = scopePath => `workout-optimizer:${scopePath}:${settings.cacheVersion}`;
  const pure = { settings, checkManifest, readSaved, plan, sizeText, describe, progressText, roomFor, completeAfter, giveBack, savedOrder, cardControls, cacheName };
  if (typeof module === 'object' && module.exports) {
    module.exports = pure;
    return;
  }
  window.offlineGuides = pure;

  const root = document.querySelector('[data-offline-guides]');
  if (!root) return;
  const meta = root.querySelector('[data-guides-meta]');
  const message = root.querySelector('[data-guides-message]');
  const progress = root.querySelector('[data-guides-progress]');
  const bar = root.querySelector('[role="progressbar"]');
  const fill = bar.querySelector('span');
  const startButton = root.querySelector('[data-guides-start]');
  const cancelButton = root.querySelector('[data-guides-cancel]');
  const manageButton = root.querySelector('[data-guides-manage]');
  const managePanel = root.querySelector('[data-guides-panel]');
  const removeButton = root.querySelector('[data-guides-remove]');
  const confirmBox = root.querySelector('[data-guides-confirm]');
  const confirmRemove = root.querySelector('[data-guides-confirm-remove]');
  const keepButton = root.querySelector('[data-guides-keep]');
  const live = root.querySelector('[data-guides-live]');
  const note = root.querySelector('[data-guides-note]');

  const base = new URL('./', location.href);
  const name = cacheName(base.pathname);
  const savedKey = new URL(settings.savedFile, base).href;
  // Opened as a file (no server), there is nothing to save and nothing to ask for.
  const supported = /^https?:$/.test(location.protocol) && window.isSecureContext && 'caches' in window && 'serviceWorker' in navigator && !!window.crypto?.subtle;
  // While saving (review 1, S4): the download runs in this page, so leaving the Library or locking the phone stops it.
  const keepOpen = 'Keep this page open until it finishes. Leaving the Library or locking the phone stops it; what is saved stays.';

  let list = null;      // offline-guides.json as read just now, or null offline
  let saved = readSaved(null);
  // { controller } from the first press until the run ends (review 1, S6): claimed before the first wait, so two
  // presses in the same moment never start two downloads.
  let running = null;
  let roomChecked = false;
  // Presses on the card's buttons are ignored for settleMs after they change (review 2, M1): a double tap on Cancel
  // must not land on Continue, nor a tap as a download ends on what takes its place.
  let changedAt = 0;
  const settled = () => performance.now() - changedAt >= settings.settleMs;

  const say = text => { live.textContent = ''; requestAnimationFrame(() => { live.textContent = text; }); };
  const anySaved = () => Object.keys(saved.files).length > 0;

  function closePanel() {
    managePanel.hidden = true;
    confirmBox.hidden = true;
    removeButton.hidden = false;
    manageButton.setAttribute('aria-expanded', 'false');
  }
  // One compact row (title, a short line, its buttons), so the card keeps its height when the check lands (review 2,
  // S5, S6). Focus: a pressed button that goes away hands focus to Cancel while saving, and otherwise to the short line,
  // never to Remove (the element is taken first: hiding the focused button drops focus to the page at once).
  function show({ meta: line, button = null, label = null, message: longer = null, done = false, busy = false }) {
    const focused = document.activeElement;
    const hadFocus = focused && root.contains(focused);
    const shown = cardControls({ button, busy, anySaved: anySaved() });
    meta.textContent = line;
    message.textContent = longer ?? '';
    message.hidden = !longer;
    root.dataset.state = busy ? 'busy' : done ? 'done' : 'ready';
    startButton.hidden = !shown.start;
    if (button) {
      startButton.textContent = button;
      if (label) startButton.setAttribute('aria-label', label);
      else startButton.removeAttribute('aria-label');
    }
    cancelButton.hidden = !shown.cancel;
    manageButton.hidden = !shown.manage;
    root.dataset.buttons = String([shown.start, shown.cancel, shown.manage].filter(Boolean).length);
    if (manageButton.hidden) closePanel();
    progress.hidden = !busy;
    changedAt = performance.now();
    if (hadFocus && (focused.hidden || focused.closest('[hidden]'))) {
      (busy ? cancelButton : meta).focus({ preventScroll: true });
    }
  }

  async function readRecord(cache) {
    try {
      const response = await cache.match(savedKey);
      return readSaved(response ? await response.json() : null);
    } catch {
      return readSaved(null);
    }
  }
  let recordWrite = Promise.resolve();
  function writeRecord(cache, complete = saved.complete) {
    const body = JSON.stringify({ format: settings.format, savedAt: new Date().toISOString(), complete, guides: list?.guides ?? saved.guides, files: saved.files, ...(saved.gaveBack ? { gaveBack: saved.gaveBack } : {}) });
    recordWrite = recordWrite.catch(() => {}).then(() => cache.put(savedKey, new Response(body, { headers: { 'Content-Type': 'application/json' } })));
    return recordWrite;
  }

  // The list, given up after settings.listWait (review 1, S3), so a weak signal never holds the card on "Checking…".
  async function readList() {
    // With no signal at all, nothing is asked for: the record alone says what is saved.
    if (navigator.onLine === false) return null;
    const stop = new AbortController();
    const timer = setTimeout(() => stop.abort(), settings.listWait);
    try {
      const response = await fetch(new URL('offline-guides.json', base), { cache: 'no-store', signal: stop.signal });
      if (!response.ok) return null;
      const next = await response.json();
      return checkManifest(next) ? next : null;
    } catch {
      return null;
    } finally {
      clearTimeout(timer);
    }
  }
  // Offline: the guide list of the last download stands in, with no sizes.
  function offlinePlan() {
    const guides = saved.guides.length ? saved.guides : [];
    const files = new Set(Object.keys(saved.files));
    const whole = guides.filter(guide => guide.every(file => files.has(file))).length;
    return { kind: files.size ? 'partial' : 'none', total: guides.length || whole, whole, work: [], bytes: 0, allBytes: 0, removed: [] };
  }

  async function refresh({ auto = true, stopped = null, failed = 0 } = {}) {
    if (!supported) {
      show({ meta: 'Not available in this browser' });
      return;
    }
    let cache;
    try {
      cache = await caches.open(name);
      saved = await readRecord(cache);
      // Files in the cache that the record does not name (the last few of a run that was killed) go (review 1, C6),
      // and the record never names a file the browser has cleared.
      const keys = await cache.keys();
      const present = new Set();
      for (const request of keys) {
        if (request.url === savedKey) continue;
        const file = new URL(request.url).pathname.slice(base.pathname.length);
        if (Object.hasOwn(saved.files, file)) present.add(file);
        else await cache.delete(request);
      }
      for (const file of Object.keys(saved.files)) if (!present.has(file)) delete saved.files[file];
      // What is saved shows at once (review 1, S3); the list only refines it.
      if (anySaved()) show(describe(offlinePlan(), { online: false }));
      showNote();
      list = await readList();
      if (!list) {
        show(describe(offlinePlan(), { online: false }));
        return;
      }
      const result = plan(list, saved);
      // Files the library no longer lists are taken out quietly.
      if (result.removed.length) {
        await Promise.all(result.removed.map(file => cache.delete(new URL(file, base).href)));
        result.removed.forEach(file => delete saved.files[file]);
        await writeRecord(cache);
      }
      const quiet = navigator.connection?.saveData !== true;
      if (auto && result.kind === 'update' && result.bytes <= settings.autoRefreshBytes && quiet) {
        start({ automatic: true });
        return;
      }
      const words = describe(result, { stopped, failed });
      if (saved.gaveBack && ['partial', 'none'].includes(result.kind)) words.message ??= spaceWords(saved.gaveBack, result);
      show(words);
    } catch {
      show({ meta: 'The saved guides could not be read' });
    }
  }

  async function showNote() {
    let persisted = true;
    try { persisted = !navigator.storage?.persisted || await navigator.storage.persisted(); } catch { /* unknown */ }
    note.hidden = persisted;
  }

  async function digest(buffer) {
    const bytes = new Uint8Array(await crypto.subtle.digest('SHA-256', buffer));
    return [...bytes.slice(0, 6)].map(byte => byte.toString(16).padStart(2, '0')).join('');
  }

  // Saves one file; gives its hash. Throws on a stop (AbortError), a lost signal (TypeError) or no space (QuotaExceededError).
  async function saveFile(cache, file, signal) {
    const response = await fetch(new URL(file, base), { cache: 'no-store', signal });
    if (response.status !== 200 || response.redirected) {
      const error = new Error(`${file}: ${response.status}`);
      error.name = 'MissingFile';
      throw error;
    }
    const type = response.headers.get('Content-Type') ?? '';
    if (file.endsWith('.html') ? !/text\/html/.test(type) : !/^image\//.test(type)) {
      const error = new Error(`${file}: ${type}`);
      error.name = 'MissingFile';
      throw error;
    }
    const buffer = await response.arrayBuffer();
    const hash = await digest(buffer);
    await cache.put(new URL(file, base).href, new Response(buffer, { status: 200, headers: { 'Content-Type': type } }));
    return hash;
  }

  async function start({ automatic = false, ignoreRoom = false } = {}) {
    if (running || !list) return;
    const result = plan(list, saved);
    if (!result.work.length) return refresh({ auto: false });
    const controller = new AbortController();
    running = { controller };
    // Asked first, so the browser keeps the guides when space runs low (a phone may say no; saving goes on). Not for
    // the quiet refresh, which nobody pressed for (review 1, C5): on some browsers the question is a prompt.
    if (!automatic) {
      try {
        if (navigator.storage?.persist && !(await navigator.storage.persisted())) await navigator.storage.persist();
      } catch { /* not offered here */ }
    }
    if (!automatic && !ignoreRoom && !roomChecked) {
      let room = null;
      try { room = roomFor(result.bytes, await navigator.storage?.estimate?.()); } catch { /* no estimate */ }
      roomChecked = true;
      if (room && !room.enough) {
        running = null;
        show({ ...describe(result), button: 'Try anyway', label: `Try anyway, ${sizeText(result.bytes)}`,
          message: `The guides need ${sizeText(result.bytes)}, and the app keeps about ${sizeText(settings.reserveBytes)} free for its own updates. This browser says about ${sizeText(room.free)} is free. Free some space first, or try anyway.` });
        startButton.dataset.ignoreRoom = 'true';
        return;
      }
    }
    delete startButton.dataset.ignoreRoom;
    delete saved.gaveBack;
    const totalGuides = result.work.length;
    const totalBytes = result.bytes;
    let doneGuides = 0;
    let doneBytes = 0;
    let failed = 0;
    let stopped = null;
    let sinceWrite = 0;
    let announced = 0;
    const finishedPages = [];
    const inFlight = new Map();
    let cache;
    show({ meta: progressText(0, totalGuides, 0, totalBytes), message: automatic ? null : keepOpen, busy: true });
    if (!automatic) say(`Saving ${guidesWord(totalGuides)}, ${sizeText(totalBytes)}. ${keepOpen}`);
    let frame = 0;
    const draw = () => {
      frame = 0;
      const share = totalBytes ? doneBytes / totalBytes : doneGuides / totalGuides;
      const words = progressText(doneGuides, totalGuides, doneBytes, totalBytes);
      fill.style.transform = `scaleX(${Math.min(1, share)})`;
      bar.setAttribute('aria-valuenow', String(Math.floor(share * 100)));
      bar.setAttribute('aria-valuetext', `${words} saved`);
      meta.textContent = words;
      const quarter = Math.floor(share * 4);
      if (!automatic && quarter > announced && quarter < 4) {
        announced = quarter;
        say(`${quarter * 25} percent saved.`);
      }
    };
    const redraw = () => { if (!frame) frame = requestAnimationFrame(draw); };
    draw();
    try {
      cache = await caches.open(name);
      const queue = [...result.work];
      const one = file => {
        if (!inFlight.has(file)) {
          inFlight.set(file, saveFile(cache, file, controller.signal).then(hash => {
            saved.files[file] = hash;
            doneBytes += list.files[file][0];
            redraw();
          }));
        }
        return inFlight.get(file);
      };
      const worker = async () => {
        while (queue.length && !stopped) {
          const guide = queue.shift();
          try {
            // A guide's pictures, then its page, so a stop leaves whole guides.
            for (const file of guide.files) await one(file);
            doneGuides++;
            finishedPages.push(guide.page);
          } catch (error) {
            if (error.name === 'MissingFile') { failed++; continue; }
            stopped ??= error.name === 'AbortError' ? 'cancelled' : error.name === 'QuotaExceededError' ? 'space' : 'network';
            controller.abort();
            break;
          }
          redraw();
          if (++sinceWrite >= settings.saveEvery) {
            sinceWrite = 0;
            // The record keeps "complete" through an update (review 1, S1).
            await writeRecord(cache).catch(() => {});
          }
        }
      };
      await Promise.all(Array.from({ length: settings.parallel }, worker));
    } catch (error) {
      stopped ??= error?.name === 'QuotaExceededError' ? 'space' : 'network';
    }
    if (controller.signal.aborted && !stopped) stopped = 'cancelled';
    if (frame) cancelAnimationFrame(frame);
    let gaveBack = 0;
    try {
      cache ??= await caches.open(name);
      // Out of space: give back the guides saved last, earlier runs' too, until about reserveBytes are free (review 1, S2).
      if (stopped === 'space') {
        const back = giveBack(list, savedOrder(list, saved.files, finishedPages));
        for (const file of back.files) {
          await cache.delete(new URL(file, base).href).catch(() => {});
          delete saved.files[file];
        }
        gaveBack = back.pages.length;
        if (gaveBack) saved.gaveBack = gaveBack;
      }
      const finished = !stopped && !failed && plan(list, saved).work.length === 0;
      await writeRecord(cache, completeAfter({ finished, wasComplete: saved.complete && !gaveBack }));
      saved = await readRecord(cache);
    } catch {
      // The record could not be written (no space): what was saved is still served; the next visit checks again.
    }
    running = null;
    const after = plan(list, saved);
    const words = describe(after, { stopped, failed });
    if (gaveBack) words.message = spaceWords(gaveBack, after);
    show(words);
    showNote();
    if (automatic && !stopped && after.kind === 'complete') return;
    const spoken = after.kind === 'complete' ? `Done. All ${after.total} guides are saved and open with no signal.`
      : stopped === 'cancelled' ? `Stopped. ${words.meta}.` : [words.meta, words.message].filter(Boolean).join('. ');
    say(spoken);
  }

  startButton.addEventListener('click', () => {
    if (!settled()) return;
    start({ ignoreRoom: startButton.dataset.ignoreRoom === 'true' });
  });
  cancelButton.addEventListener('click', () => { if (settled()) running?.controller.abort(); });
  manageButton.addEventListener('click', () => {
    if (!settled()) return;
    if (managePanel.hidden) {
      managePanel.hidden = false;
      confirmBox.hidden = true;
      removeButton.hidden = false;
      manageButton.setAttribute('aria-expanded', 'true');
    } else closePanel();
  });
  // Remove asks first, in the page (review 2, M1): with no signal there is no getting them back.
  removeButton.addEventListener('click', () => {
    removeButton.hidden = true;
    confirmBox.hidden = false;
    changedAt = performance.now();
    keepButton.focus({ preventScroll: true });
  });
  keepButton.addEventListener('click', () => {
    confirmBox.hidden = true;
    removeButton.hidden = false;
    removeButton.focus({ preventScroll: true });
  });
  confirmRemove.addEventListener('click', async () => {
    if (running || !settled()) return;
    try {
      await caches.delete(name);
    } catch { /* already gone */ }
    saved = readSaved(null);
    roomChecked = false;
    await refresh({ auto: false });
    message.textContent = 'Saved guides removed. Guides you open with a signal are still kept for a while.';
    message.hidden = false;
    say('Saved guides removed.');
    if (!startButton.hidden) startButton.focus({ preventScroll: true });
    else meta.focus({ preventScroll: true });
  });
  // Leaving the page stops the download; what is saved stays, and the next visit offers Continue (or, after a complete
  // download, the update again).
  window.addEventListener('pagehide', () => running?.controller.abort());
  // Back from another page or the back/forward cache: read again, without starting anything.
  window.addEventListener('pageshow', event => { if (event.persisted && !running) refresh({ auto: false }); });
  window.addEventListener('online', () => { if (!running) refresh({ auto: false }); });
  window.addEventListener('offline', () => { if (!running) refresh({ auto: false }); });
  refresh();
})();
