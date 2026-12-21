// Nutrition storage: the IndexedDB database behind the Food tab.
// Spec: "Nutrition - Data and Storage" in the vault one level up (D9). Workouts stay in localStorage
// through workout-storage.js; nothing here touches them.
// Needs nutrition-data.js first (window.nutritionData).
(function (root) {
  'use strict';

  const D = root.nutritionData;
  const name = 'workout-optimizer-nutrition';
  const version = 1;
  // Deleting one of these leaves a tombstone, so an older backup cannot bring it back. Targets and
  // measurements have natural keys and none (D9).
  const tombstoned = new Set(['foods', 'meals', 'entries', 'photos']);

  let opening = null;
  let current = null;
  const updateListeners = [];

  // Every step from the old version to the new one runs in order, so a phone that skipped a version
  // still ends up right. Version 1 makes every store, even the ones later steps fill (D9).
  function upgrade(db, oldVersion) {
    // Made from nothing: a first visit, or the browser's data was wiped. A copy of food numbers shown before
    // (food-glance.js, G2) is then from data that is gone, so it goes too. Pages without food-glance.js name the key here.
    if (oldVersion === 0) {
      try { root.foodGlance ? root.foodGlance.clear() : root.localStorage?.removeItem('workout-optimizer.food-shown'); } catch { /* nothing to clear */ }
    }
    if (oldVersion < 1) {
      const foods = db.createObjectStore('foods', { keyPath: 'id' });
      foods.createIndex('barcode', 'barcode');
      foods.createIndex('lastUsedAt', 'lastUsedAt');
      db.createObjectStore('meals', { keyPath: 'id' }).createIndex('lastUsedAt', 'lastUsedAt');
      db.createObjectStore('entries', { keyPath: 'id' }).createIndex('day', 'day');
      db.createObjectStore('targets', { keyPath: 'from' });
      const measurements = db.createObjectStore('measurements', { keyPath: 'id' });
      measurements.createIndex('day', 'day');
      measurements.createIndex('site', 'site');
      db.createObjectStore('photos', { keyPath: 'id' }).createIndex('day', 'day');
      db.createObjectStore('photoImages', { keyPath: 'id' });
      db.createObjectStore('settings', { keyPath: 'key' });
      db.createObjectStore('deleted', { keyPath: ['store', 'id'] }).createIndex('at', 'at');
    }
  }

  const forget = db => {
    if (db && current === db) { current = null; opening = null; }
  };

  function open() {
    if (opening) return opening;
    opening = new Promise((resolve, reject) => {
      if (!root.indexedDB) {
        const error = new Error('This browser has no IndexedDB.');
        error.name = 'Unavailable';
        reject(error);
        return;
      }
      let request;
      try {
        request = root.indexedDB.open(name, version);
      } catch (error) {
        reject(error);
        return;
      }
      request.onupgradeneeded = event => upgrade(request.result, event.oldVersion);
      request.onsuccess = () => {
        const db = request.result;
        // Another tab opened a newer version: close, so it can go ahead, and say so on screen.
        db.onversionchange = () => {
          db.close();
          forget(db);
          for (const listener of updateListeners) listener();
        };
        // The browser closed the connection (WebKit does this after the app sits in the background).
        db.onclose = () => forget(db);
        current = db;
        resolve(db);
      };
      request.onerror = () => reject(request.error);
    });
    opening.catch(() => { opening = null; });
    return opening;
  }

  // The errors a connection the browser has closed gives: retried once on a fresh connection.
  const lostConnection = error => Boolean(error) && (error.name === 'InvalidStateError' || error.name === 'UnknownError' ||
    /connection|closing|closed/i.test(String(error.message)));

  const ask = request => new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });

  // Runs work(tx) in one transaction and resolves with what it returned once the transaction has
  // committed. If the connection was lost, it reopens the database and tries once more. A failed
  // transaction writes nothing, so the second try never doubles a write.
  async function run(stores, mode, work, retried = false) {
    let db;
    try {
      db = await open();
      return await new Promise((resolve, reject) => {
        const tx = db.transaction(stores, mode);
        let result;
        let done = false;
        let failed = null;
        // work must only wait on this transaction's own requests. If it awaited anything else, the
        // transaction would commit before work finished, and its result would be lost: that is refused.
        tx.oncomplete = () => (failed ? reject(failed) : done ? resolve(result) : reject(new Error('The transaction finished before its work did.')));
        tx.onabort = () => reject(failed || tx.error || new DOMException('The change was not saved.', 'AbortError'));
        Promise.resolve().then(() => work(tx)).then(value => { result = value; done = true; }, error => {
          failed = error;
          try { tx.abort(); } catch { reject(error); }
        });
      });
    } catch (error) {
      if (retried || !lostConnection(error)) throw error;
      forget(db);
      try { db?.close(); } catch { /* already closed */ }
      return run(stores, mode, work, true);
    }
  }

  // Drops the oldest tombstones beyond the newest 5,000, in the same transaction as the write.
  async function pruneTombstones(tx) {
    const store = tx.objectStore('deleted');
    let drop = D.tombstonesToDrop(await ask(store.count()));
    if (!drop) return;
    await new Promise((resolve, reject) => {
      const request = store.index('at').openCursor();
      request.onerror = () => reject(request.error);
      request.onsuccess = () => {
        const cursor = request.result;
        if (!cursor || drop <= 0) return resolve();
        cursor.delete();
        drop--;
        cursor.continue();
      };
    });
  }

  // Delete: the record goes and its tombstone is written, in one transaction. Gives the record back
  // (for Undo), or null when it was already gone.
  function remove(storeName, id) {
    if (!tombstoned.has(storeName)) throw new Error(`${storeName} has no tombstones`);
    return run([storeName, 'deleted'], 'readwrite', async tx => {
      const store = tx.objectStore(storeName);
      const record = await ask(store.get(id));
      if (!record) return null;
      store.delete(id);
      tx.objectStore('deleted').put({ store: storeName, id, at: new Date().toISOString() });
      await pruneTombstones(tx);
      return record;
    });
  }

  // Undo: the record comes back and its tombstone goes, in one transaction.
  function restore(storeName, record) {
    return run([storeName, 'deleted'], 'readwrite', tx => {
      tx.objectStore(storeName).put(record);
      tx.objectStore('deleted').delete([storeName, record.id]);
      return record;
    });
  }

  // Several records deleted (a logged meal, a copied slot) in one transaction, each with its tombstone. Gives the
  // records that were there, for Undo.
  function removeMany(storeName, ids) {
    return run([storeName, 'deleted'], 'readwrite', async tx => {
      const store = tx.objectStore(storeName);
      const at = new Date().toISOString();
      const records = [];
      for (const id of ids) {
        const record = await ask(store.get(id));
        if (!record) continue;
        store.delete(id);
        tx.objectStore('deleted').put({ store: storeName, id, at });
        records.push(record);
      }
      await pruneTombstones(tx);
      return records;
    });
  }
  // Their Undo: all back, and their tombstones gone, in one transaction.
  function restoreMany(storeName, records) {
    return run([storeName, 'deleted'], 'readwrite', tx => {
      for (const record of records) {
        tx.objectStore(storeName).put(record);
        tx.objectStore('deleted').delete([storeName, record.id]);
      }
      return records;
    });
  }

  // ---------- backup (D10) ----------
  const backupStores = ['foods', 'meals', 'entries', 'targets', 'measurements', 'settings', 'deleted'];
  // A restore also reads the photo ids (never writes photos; photos are never in a backup file).
  const mergeStores = [...backupStores, 'photos'];
  // What this browser has, as mergePlan takes it: the keys of each store, the tombstones, and which settings are set.
  async function keysHere(tx) {
    const keys = name => ask(tx.objectStore(name).getAllKeys());
    // The water and step goals (2026-12-04): a file's goal is taken only when this browser has none, as the others.
    // The body-fat goal (2026-12-05, D73) the same way.
    // The photo ids too (review 2026-12-05, S3), only read: a file's tombstone for a photo live here is not taken.
    const [foods, meals, entries, targets, measurements, deleted, profile, goal, waterGoal, stepGoal, fatGoal, photos] = await Promise.all([
      keys('foods'), keys('meals'), keys('entries'), keys('targets'), keys('measurements'), ask(tx.objectStore('deleted').getAll()),
      ask(tx.objectStore('settings').get('profile')), ask(tx.objectStore('settings').get('goal')),
      ask(tx.objectStore('settings').get('waterGoal')), ask(tx.objectStore('settings').get('stepGoal')), ask(tx.objectStore('settings').get('fatGoal')),
      keys('photos')]);
    return { foods, meals, entries, targets, measurements, deleted, photos, settings: { profile: profile?.value != null, goal: goal?.value != null,
      waterGoal: waterGoal?.value != null, stepGoal: stepGoal?.value != null, fatGoal: fatGoal?.value != null } };
  }

  // Records that fail their check are not shown; how many were left out of the latest read is kept, so
  // the page can say so (D31).
  const skipped = { entries: 0, foods: 0, meals: 0, targets: 0, extras: 0 };
  let skippedPhotos = 0;   // kept apart, as measurements are: the day screen sums skipped()
  let skippedMeasurements = 0;
  const upgraded = (store, list, check) => {
    const good = list.map(D.upgrade).filter(check);
    if (store) skipped[store] = list.length - good.length;
    return good;
  };

  // ---------- History's read (2026-12-04, NH11, moved here at merge) ----------
  // The History page's Nutrition view reads every entry, every target and the water records, and must never create,
  // upgrade or hold the database, so this read does not go through open() (which makes the schema). Where the browser
  // can list its databases, a food log that is not listed is never opened at all; else it opens with no version, and a
  // database that does not exist yet asks for an upgrade, which is cancelled, so nothing is created (it reads as empty).
  // One read-only transaction; the connection is closed after the read, on every error, when an open lands after the
  // time limit, and at once when another tab asks for a new version. Entries are checked with checkEntry and water with
  // checkMeasurement; bad ones are left out and counted. Targets are given as stored: History picks the one in force on
  // each day as targetFor does. The time limit covers the list of databases too, so a list that never answers ends in an
  // error (the page's Try again), never a page left reading. Gives { exists, entries, targets, water, skipped: { entries,
  // water } }; exists: false when there is no food log (nothing was created).
  const historyReadMs = 10000; // History's read gives up after this and says so (NH13)
  function readHistoryLog({ idb = root.indexedDB, timeoutMs = historyReadMs } = {}) {
    const empty = { exists: false, entries: [], targets: [], water: [], skipped: { entries: 0, water: 0 } };
    return new Promise((resolve, reject) => {
      const fail = (kind, message) => { const error = new Error(message); error.name = kind; return error; };
      if (!idb) { reject(fail('Unavailable', 'This browser has no IndexedDB.')); return; }
      let settled = false;
      let fresh = false;
      const timer = setTimeout(() => finish(reject, fail('Timeout', 'The food log took too long to open.')), timeoutMs);
      function finish(done, value) {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        done(value);
      }
      const listed = typeof idb.databases === 'function' ? Promise.resolve().then(() => idb.databases()).catch(() => null) : Promise.resolve(null);
      listed.then(list => {
        if (settled) return;
        if (Array.isArray(list) && !list.some(entry => entry && entry.name === name)) { finish(resolve, empty); return; }
        openAndRead();
      });
      function openAndRead() {
        let request;
        try { request = idb.open(name); } catch (error) { finish(reject, error); return; }
        request.onupgradeneeded = () => {
          // Only a database that does not exist yet asks for an upgrade here: cancel it, so History creates nothing.
          fresh = true;
          try { request.transaction.abort(); } catch { /* already gone */ }
        };
        request.onerror = event => {
          if (fresh) { event?.preventDefault?.(); finish(resolve, empty); return; }
          finish(reject, request.error || fail('Error', 'The food log could not be opened.'));
        };
        request.onsuccess = () => {
          const db = request.result;
          db.onversionchange = () => db.close();
          const close = () => { try { db.close(); } catch { /* already closed */ } };
          if (settled) { close(); return; }
          const stores = ['entries', 'targets', 'measurements'];
          if (!stores.every(store => db.objectStoreNames.contains(store))) { close(); finish(resolve, empty); return; }
          let tx;
          try { tx = db.transaction(stores, 'readonly'); } catch (error) { close(); finish(reject, error); return; }
          const got = {};
          for (const store of stores) {
            const read = tx.objectStore(store).getAll();
            read.onsuccess = () => { got[store] = read.result; };
          }
          tx.oncomplete = () => {
            close();
            const rawEntries = Array.isArray(got.entries) ? got.entries : [];
            const entries = rawEntries.map(D.upgrade).filter(D.checkEntry);
            const rawWater = (Array.isArray(got.measurements) ? got.measurements : []).filter(m => m && m.site === D.waterSite).map(D.upgrade);
            const water = rawWater.filter(D.checkMeasurement);
            finish(resolve, { exists: true, entries, targets: Array.isArray(got.targets) ? got.targets : [], water,
              skipped: { entries: rawEntries.length - entries.length, water: rawWater.length - water.length } });
          };
          tx.onabort = tx.onerror = () => { close(); finish(reject, tx.error || fail('Error', 'The food log could not be read.')); };
        };
      }
    });
  }

  const api = {
    name, version,
    open,
    // Closes the connection, so a page that only reads (Home) stays eligible for the back/forward cache
    // and never holds up a later version. The next call opens it again.
    close: () => {
      const db = current;
      forget(db);
      try { db?.close(); } catch { /* already closed */ }
    },
    // How many records the latest read of entries, foods, meals and targets left out because they failed their check.
    skipped: () => ({ ...skipped }),
    // The schema steps, for tools/test-nutrition.cjs (it runs them on a stand-in database).
    upgradeSchema: upgrade,
    // Called when another tab opens a newer version of the database.
    onUpdate: listener => updateListeners.push(listener),

    // count: false for a side read (Copy yesterday's day before), so it does not replace the shown day's count.
    entriesForDay: (day, { count = true } = {}) => run(['entries'], 'readonly', async tx => upgraded(count ? 'entries' : null, await ask(tx.objectStore('entries').index('day').getAll(day)), D.checkEntry)),
    // The latest day with entries, or null.
    latestEntryDay: () => run(['entries'], 'readonly', tx => new Promise((resolve, reject) => {
      const request = tx.objectStore('entries').index('day').openCursor(null, 'prev');
      request.onsuccess = () => resolve(request.result ? request.result.key : null);
      request.onerror = () => reject(request.error);
    })),
    // Logs an entry; with a food, that food's last amount and use count change in the same transaction.
    addEntry: (entry, food = null) => run(food ? ['entries', 'foods'] : ['entries'], 'readwrite', tx => {
      tx.objectStore('entries').put(entry);
      if (food) tx.objectStore('foods').put(food);
      return entry;
    }),
    putEntry: entry => run(['entries'], 'readwrite', tx => { tx.objectStore('entries').put(entry); return entry; }),
    deleteEntry: id => remove('entries', id),
    restoreEntry: record => restore('entries', record),

    allFoods: () => run(['foods'], 'readonly', async tx => upgraded('foods', await ask(tx.objectStore('foods').getAll()), D.checkFood)),
    putFood: food => run(['foods'], 'readwrite', tx => { tx.objectStore('foods').put(food); return food; }),
    deleteFood: id => remove('foods', id),
    restoreFood: record => restore('foods', record),

    // The targets in force on a day: the record with the latest `from` on or before it, checked first (2c). A record
    // that fails its check is no target for that day (never an older one in its place) and is counted; an "off"
    // record is no target too. count: false for a side read (today's targets while another day is shown).
    targetFor: (day, { count = true } = {}) => run(['targets'], 'readonly', tx => new Promise((resolve, reject) => {
      const request = tx.objectStore('targets').openCursor(IDBKeyRange.upperBound(day), 'prev');
      request.onsuccess = () => {
        const record = request.result ? D.upgrade(request.result.value) : null;
        if (count) skipped.targets = record && !D.checkTarget(record) ? 1 : 0;
        resolve(D.targetInForce(record));
      };
      request.onerror = () => reject(request.error);
    })),
    // Whether the targets in force on a day were turned off (a good "off" record), so the day can say so.
    targetsOffOn: day => run(['targets'], 'readonly', tx => new Promise((resolve, reject) => {
      const request = tx.objectStore('targets').openCursor(IDBKeyRange.upperBound(day), 'prev');
      request.onsuccess = () => { const record = request.result?.value; resolve(Boolean(record && D.checkTarget(record) && record.off === true)); };
      request.onerror = () => reject(request.error);
    })),
    // The record saved for exactly that day, as stored (for Undo of Turn targets off), or null.
    targetFrom: day => run(['targets'], 'readonly', tx => ask(tx.objectStore('targets').get(day))).then(record => record ?? null),
    putTarget: record => run(['targets'], 'readwrite', tx => { tx.objectStore('targets').put(record); return record; }),
    deleteTarget: day => run(['targets'], 'readwrite', tx => { tx.objectStore('targets').delete(day); return day; }),
    // Saving targets from the setup: the record and your answers (settings.profile) in one transaction.
    saveTargets: (record, profile = null) => run(profile ? ['targets', 'settings'] : ['targets'], 'readwrite', tx => {
      tx.objectStore('targets').put(record);
      if (profile) tx.objectStore('settings').put({ key: 'profile', value: profile });
      return record;
    }),

    // Logs several entries together (a meal, a copied slot); with a meal, its use is counted in the same transaction.
    addEntries: (entries, meal = null) => run(meal ? ['entries', 'meals'] : ['entries'], 'readwrite', tx => {
      for (const entry of entries) tx.objectStore('entries').put(entry);
      if (meal) tx.objectStore('meals').put(meal);
      return entries;
    }),
    deleteEntries: ids => removeMany('entries', ids),
    restoreEntries: records => restoreMany('entries', records),

    allMeals: () => run(['meals'], 'readonly', async tx => upgraded('meals', await ask(tx.objectStore('meals').getAll()), D.checkMeal)),
    putMeal: meal => run(['meals'], 'readwrite', tx => { tx.objectStore('meals').put(meal); return meal; }),
    deleteMeal: id => remove('meals', id),
    restoreMeal: record => restore('meals', record),

    // The nutrition part of a backup, read in one transaction. Photos are not in it (2d).
    exportNutrition: () => run(backupStores, 'readonly', async tx => {
      const all = name => ask(tx.objectStore(name).getAll());
      const [foods, meals, entries, targets, measurements, deleted, profile, goal, waterGoal, stepGoal, fatGoal] = await Promise.all([
        all('foods'), all('meals'), all('entries'), all('targets'), all('measurements'), all('deleted'),
        ask(tx.objectStore('settings').get('profile')), ask(tx.objectStore('settings').get('goal')),
        ask(tx.objectStore('settings').get('waterGoal')), ask(tx.objectStore('settings').get('stepGoal')), ask(tx.objectStore('settings').get('fatGoal'))]);
      // Water and steps are in measurements; their goals (2026-12-04) join the settings, as the weight goal does, and so
      // does the body-fat goal (2026-12-05).
      return { foods, meals, entries, targets, measurements, settings: { profile: profile?.value ?? null, goal: goal?.value ?? null,
        waterGoal: waterGoal?.value ?? null, stepGoal: stepGoal?.value ?? null, fatGoal: fatGoal?.value ?? null }, deleted };
    }),
    // What restoring a file's nutrition part (readNutrition's data) would add, without changing anything.
    previewNutrition: file => run(mergeStores, 'readonly', async tx => D.mergePlan(await keysHere(tx), file).counts),
    // Restores it: the plan is worked out and applied in one transaction, all or nothing (D10). Gives the plan's counts.
    restoreNutrition: file => run(mergeStores, 'readwrite', async tx => {
      const plan = D.mergePlan(await keysHere(tx), file);
      for (const store of ['foods', 'meals', 'entries', 'targets', 'measurements']) for (const record of plan[store]) tx.objectStore(store).put(record);
      for (const stone of plan.deleted) tx.objectStore('deleted').put(stone);
      for (const [key, value] of Object.entries(plan.settings)) tx.objectStore('settings').put({ key, value });
      if (plan.deleted.length) await pruneTombstones(tx);
      return plan.counts;
    }),

    // ---------- measurements and body fat (2d) ----------
    // Every measurement and body-fat reading that passes its check; how many failed is kept for the Progress view.
    allMeasurements: () => run(['measurements'], 'readonly', async tx => {
      const all = (await ask(tx.objectStore('measurements').getAll())).map(D.upgrade);
      const good = all.filter(D.checkMeasurement);
      skippedMeasurements = all.length - good.length;
      return good;
    }),
    skippedMeasurements: () => skippedMeasurements,
    // Body-fat readings only (the day screen's re-check card and the setup read the latest), by the site index.
    bodyFatReadings: () => run(['measurements'], 'readonly', async tx =>
      (await ask(tx.objectStore('measurements').index('site').getAll(D.bodyFatSite))).map(D.upgrade).filter(D.checkMeasurement)),
    // Removes and puts measurements in one transaction (an edit that moves a reading to another day is both). No
    // tombstones (D9). Gives what each touched id held before ({ id: record | null }), for Undo.
    changeMeasurements: ({ remove = [], put = [] }) => run(['measurements'], 'readwrite', async tx => {
      const store = tx.objectStore('measurements');
      const before = {};
      for (const id of [...remove, ...put.map(record => record.id)]) if (!(id in before)) before[id] = (await ask(store.get(id))) ?? null;
      for (const id of remove) store.delete(id);
      for (const record of put) store.put(record);
      return before;
    }),

    // ---------- water, steps and the calendar strip (2026-12-04) ----------
    // A day's water and steps records ({ water, steps }, each null when none), checked; a bad one is no record and is
    // counted (skipped().extras), as entries are.
    dayExtras: day => run(['measurements'], 'readonly', async tx => {
      const store = tx.objectStore('measurements');
      const [water, steps] = await Promise.all([ask(store.get(`${day}:${D.waterSite}`)), ask(store.get(`${day}:${D.stepsSite}`))]);
      const good = record => (record ? D.upgrade(record) : null);
      const [w, s] = [good(water), good(steps)];
      skipped.extras = [w, s].filter(record => record && !D.checkMeasurement(record)).length;
      return { water: w && D.checkMeasurement(w) ? w : null, steps: s && D.checkMeasurement(s) ? s : null };
    }),
    // Adds water to a day in one transaction (read, add, write), so two quick taps or two windows never lose one.
    // Gives { before, record } (before: what the day held, for Undo) or { error } when the day would pass 20,000 ml.
    addWater: (day, ml, now) => run(['measurements'], 'readwrite', async tx => {
      const store = tx.objectStore('measurements');
      const id = `${day}:${D.waterSite}`;
      const stored = (await ask(store.get(id))) ?? null;
      // A stored record that fails its check (written by a newer copy of the app, say) is never written over.
      if (stored && !D.checkMeasurement(D.upgrade(stored))) return { error: 'This day\'s water could not be read, so it was not changed.' };
      const made = D.addWater(stored, ml, { day, now });
      if (made.error) return made;
      // Never a record this version would not write itself (review 2026-12-05, S2): the transaction ends with nothing written.
      if (!D.checkWater(made.record)) throw new Error('The water record was not valid, so it was not saved.');
      store.put(made.record);
      return { before: stored, record: made.record };
    }),
    // Undo of an add (review 2026-12-04, optional 3): takes off what was added, in one transaction, so water added since
    // (another window, Home) is kept. wrote: the record the add left. Gives { changed } (true when the day changed since)
    // or { error } when the day's water is gone or can no longer be read.
    // Since 2026-12-05 (D100) it takes that add out of the day's list too, and is refused when the list no longer has it
    // (the total was set by hand since).
    undoWater: (day, ml, wrote) => run(['measurements'], 'readwrite', async tx => {
      const store = tx.objectStore('measurements');
      const id = `${day}:${D.waterSite}`;
      const stored = (await ask(store.get(id))) ?? null;
      if (!stored) return { error: 'The day\'s water was cleared since, so there is nothing to take off.' };
      if (!D.checkMeasurement(D.upgrade(stored))) return { error: 'This day\'s water could not be read, so it was not changed.' };
      const made = D.takeWaterAdd(stored, ml, { day, now: new Date().toISOString() });
      if (made.error) return made;
      if (made.record && !D.checkWater(made.record)) throw new Error('The water record was not valid, so it was not saved.');
      if (made.record) store.put(made.record); else store.delete(id);
      return { changed: stored.updatedAt !== wrote?.updatedAt || stored.value !== wrote?.value };
    }),
    // The Undo button (D100): takes back the day's most recent add, in one transaction. Gives { ml, record } (record:
    // what the day holds now, null at 0) or { error } (nothing to take back, or the day's water can't be read).
    undoLastWater: (day, now) => run(['measurements'], 'readwrite', async tx => {
      const store = tx.objectStore('measurements');
      const id = `${day}:${D.waterSite}`;
      const stored = (await ask(store.get(id))) ?? null;
      if (stored && !D.checkMeasurement(D.upgrade(stored))) return { error: 'This day\'s water could not be read, so it was not changed.' };
      const made = D.undoLastWater(stored, { day, now });
      if (made.error) return made;
      if (made.record && !D.checkWater(made.record)) throw new Error('The water record was not valid, so it was not saved.');
      if (made.record) store.put(made.record); else store.delete(id);
      return made;
    }),
    // Sets a day's water or steps (a total typed in a sheet), or clears it with null, in one transaction. A stored record
    // that fails its check is never written over (D89, review 2026-12-04, optional 4). Gives { before } or { error }.
    setExtra: (id, record) => run(['measurements'], 'readwrite', async tx => {
      const store = tx.objectStore('measurements');
      const stored = (await ask(store.get(id))) ?? null;
      if (stored && !D.checkMeasurement(D.upgrade(stored))) return { error: 'The saved record for this day could not be read, so it was not changed.' };
      if (record) store.put(record); else store.delete(id);
      return { before: stored };
    }),
    // The days from `from` to `to` with food logged: the entries there that pass their check (the strip's dots).
    entryDaysBetween: (from, to) => run(['entries'], 'readonly', async tx =>
      D.foodDots((await ask(tx.objectStore('entries').index('day').getAll(IDBKeyRange.bound(from, to)))).map(D.upgrade))),

    // ---------- progress photos (2d, second commit; D9, D11, D18) ----------
    // The stores were made at version 1 (D9), so photos need no version change (D104). Never in the backup file.
    // Every photo's record (fields and thumbnail; never the full images), checked; how many failed is skippedPhotos().
    allPhotos: () => run(['photos'], 'readonly', async tx => {
      const all = (await ask(tx.objectStore('photos').getAll())).map(D.upgrade);
      const good = all.filter(D.checkPhoto);
      skippedPhotos = all.length - good.length;
      return good;
    }),
    skippedPhotos: () => skippedPhotos,
    // How many photos there are (Home's note that photos are not in the backup file).
    countPhotos: () => run(['photos'], 'readonly', tx => ask(tx.objectStore('photos').count())),
    // One photo's full image, checked against its photo, or null.
    photoImage: id => run(['photos', 'photoImages'], 'readonly', async tx => {
      const [photo, image] = await Promise.all([ask(tx.objectStore('photos').get(id)), ask(tx.objectStore('photoImages').get(id))]);
      return photo && image && D.checkPhotoImage(image, photo) ? image : null;
    }),
    // Several full images, read in one transaction (the export reads them a few at a time). Gives [image | null].
    photoImages: ids => run(['photoImages'], 'readonly', tx => Promise.all(ids.map(id => ask(tx.objectStore('photoImages').get(id)))))
      .then(list => list.map(image => (image && D.checkPhotoImage(image) ? image : null))),
    // Saves a photo and its image together, in one transaction. Gives { first }: true when there was no photo before
    // (the moment to ask the browser to keep its storage, D18). A record this version would not read is never written.
    addPhoto: (photo, image) => run(['photos', 'photoImages'], 'readwrite', async tx => {
      if (!D.checkPhoto(photo) || !D.checkPhotoImage(image, photo)) throw new Error('The photo was not valid, so it was not saved.');
      const before = await ask(tx.objectStore('photos').count());
      tx.objectStore('photos').put(photo);
      tx.objectStore('photoImages').put(image);
      return { first: before === 0 };
    }),
    // An imported photo (D112): added only when this phone has no photo with its id and no tombstone for it, checked
    // again inside the transaction. Gives { result: 'added' | 'here' | 'deleted' | 'mended' | 'revived', first } (first as
    // addPhoto). revive: you asked to bring back a photo you deleted: its tombstone goes and it is added, in the same
    // transaction (review 2026-12-05). A photo here whose full image is missing gets the file's image ('mended'); its
    // fields and thumbnail are kept, and the image is put only when it is that photo's size.
    importPhoto: (photo, image, { revive = false } = {}) => run(['photos', 'photoImages', 'deleted'], 'readwrite', async tx => {
      if (!D.checkPhoto(photo) || !D.checkPhotoImage(image, photo)) throw new Error('The photo was not valid, so it was not saved.');
      const [here, hasImage, stone, before] = await Promise.all([ask(tx.objectStore('photos').get(photo.id)), ask(tx.objectStore('photoImages').getKey(photo.id)),
        ask(tx.objectStore('deleted').get(['photos', photo.id])), ask(tx.objectStore('photos').count())]);
      if (here) {
        if (hasImage !== undefined || !D.checkPhoto(here)) return { result: 'here', first: false };
        // The kept fields say the image's size: when the file's copy differs (made again), the photo takes the file's fields.
        if (here.bytes !== image.image.byteLength) tx.objectStore('photos').put({ ...photo, exported: true, createdAt: here.createdAt });
        tx.objectStore('photoImages').put(image);
        return { result: 'mended', first: false };
      }
      if (stone && !revive) return { result: 'deleted', first: false };
      if (stone) tx.objectStore('deleted').delete(['photos', photo.id]);
      tx.objectStore('photos').put(photo);
      tx.objectStore('photoImages').put(image);
      return { result: stone ? 'revived' : 'added', first: before === 0 };
    }),
    // Delete: the photo, its image and a tombstone, in one transaction (D9). Gives { photo, image } for Undo, or null.
    // stone: false for the Undo of an add a moment ago: that id was never anywhere else, so it needs no tombstone.
    deletePhoto: (id, { stone = true } = {}) => run(['photos', 'photoImages', 'deleted'], 'readwrite', async tx => {
      const [photo, image] = await Promise.all([ask(tx.objectStore('photos').get(id)), ask(tx.objectStore('photoImages').get(id))]);
      if (!photo) return null;
      tx.objectStore('photos').delete(id);
      tx.objectStore('photoImages').delete(id);
      if (stone) {
        tx.objectStore('deleted').put({ store: 'photos', id, at: new Date().toISOString() });
        await pruneTombstones(tx);
      }
      return { photo, image: image ?? null };
    }),
    // Undo: both back and the tombstone gone, in one transaction.
    restorePhoto: ({ photo, image }) => run(['photos', 'photoImages', 'deleted'], 'readwrite', tx => {
      tx.objectStore('photos').put(photo);
      if (image) tx.objectStore('photoImages').put(image);
      tx.objectStore('deleted').delete(['photos', photo.id]);
      return photo;
    }),
    // What an import checks against: the photo ids here, the ids of deleted photos, and the photos here with no image.
    photoIdsHere: () => run(['photos', 'photoImages', 'deleted'], 'readonly', async tx => {
      const [ids, imageIds, stones] = await Promise.all([ask(tx.objectStore('photos').getAllKeys()), ask(tx.objectStore('photoImages').getAllKeys()),
        ask(tx.objectStore('deleted').getAll())]);
      const images = new Set(imageIds.map(String));
      return { ids: ids.map(String), deleted: stones.filter(stone => stone?.store === 'photos').map(stone => stone.id),
        missing: ids.map(String).filter(id => !images.has(id)) };
    }),
    // After an export: those photos marked exported, and lastPhotoExport set, in one transaction. A photo deleted
    // meanwhile is skipped. Gives how many were marked.
    markPhotosExported: (ids, at) => run(['photos', 'settings'], 'readwrite', async tx => {
      const store = tx.objectStore('photos');
      let marked = 0;
      for (const id of ids) {
        const photo = await ask(store.get(id));
        if (!photo || !D.checkPhoto(photo)) continue;
        if (photo.exported !== true) store.put({ ...photo, exported: true });
        marked++;
      }
      tx.objectStore('settings').put({ key: 'lastPhotoExport', value: at });
      return marked;
    }),

    readSetting: key => run(['settings'], 'readonly', async tx => (await ask(tx.objectStore('settings').get(key)))?.value ?? null),
    saveSetting: (key, value) => run(['settings'], 'readwrite', tx => { tx.objectStore('settings').put({ key, value }); return value; }),
    tombstones: () => run(['deleted'], 'readonly', tx => ask(tx.objectStore('deleted').getAll())),
    // The History page's read-only read of the whole log (above).
    readHistoryLog,
  };
  root.nutritionStorage = api;
})(typeof window === 'object' ? window : globalThis);
