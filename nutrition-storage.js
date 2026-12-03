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

  // Records that fail their check are not shown; how many were left out of the latest read is kept, so
  // the page can say so (D31).
  const skipped = { entries: 0, foods: 0 };
  const upgraded = (store, list, check) => {
    const good = list.map(D.upgrade).filter(check);
    skipped[store] = list.length - good.length;
    return good;
  };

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
    // How many records the latest read of entries and foods left out because they failed their check.
    skipped: () => ({ ...skipped }),
    // The schema steps, for tools/test-nutrition.cjs (it runs them on a stand-in database).
    upgradeSchema: upgrade,
    // Called when another tab opens a newer version of the database.
    onUpdate: listener => updateListeners.push(listener),

    entriesForDay: day => run(['entries'], 'readonly', async tx => upgraded('entries', await ask(tx.objectStore('entries').index('day').getAll(day)), D.checkEntry)),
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

    // The targets in force on a day: the record with the latest `from` on or before it (2c writes them).
    targetFor: day => run(['targets'], 'readonly', tx => new Promise((resolve, reject) => {
      const request = tx.objectStore('targets').openCursor(IDBKeyRange.upperBound(day), 'prev');
      request.onsuccess = () => resolve(request.result ? request.result.value : null);
      request.onerror = () => reject(request.error);
    })),

    readSetting: key => run(['settings'], 'readonly', async tx => (await ask(tx.objectStore('settings').get(key)))?.value ?? null),
    saveSetting: (key, value) => run(['settings'], 'readwrite', tx => { tx.objectStore('settings').put({ key, value }); return value; }),
    tombstones: () => run(['deleted'], 'readonly', tx => ask(tx.objectStore('deleted').getAll())),
  };
  root.nutritionStorage = api;
})(typeof window === 'object' ? window : globalThis);
