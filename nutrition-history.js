// Nutrition on the History page (added 2026-12-04): the pure maths behind its graphs and statistics, and one read-only
// read of the food log. Spec: "Nutrition - History Decisions" (NH1 onward) in the vault one level up.
// Daily totals come from nutritionData.daySummary (sumTotals inside), so a day here adds up exactly as on the Food tab.
// A day with nothing logged is never a day of 0 kcal: it is left out of every average, count and extreme.
// Tests: node tools/test-nutrition-history.cjs
(function (root) {
  'use strict';

  const D = root.nutritionData || (typeof require === 'function' ? require('./nutrition-data.js') : null);

  // Every judgment number is here, so a different answer is one edit.
  const settings = {
    withinShare: 0.10,         // a day is within target when its calories are within 10 % of that day's calorie target (NH7)
    mlPerFlOz: 29.5735,        // water in fluid ounces when the app's unit is lb (the lead's contract)
    caloriesFrame: 'quarter',  // Calories open on 3 months of weekly averages (NH4)
    macrosFrame: 'weeks8',     // Macros open on 8 weekly averages (the owner's brief)
    timeoutMs: 10000,          // the food log read gives up after this and says so (NH13)
    waterSite: 'water',
  };
  // The time frames: each bar is a day, a Monday-to-Sunday week or a calendar month (NH3).
  const frames = [
    { key: 'week', name: 'Week', unit: 'day', count: 7 },
    { key: 'month', name: 'Month', unit: 'day', count: 30 },
    { key: 'weeks8', name: '8 weeks', unit: 'week', count: 8 },
    { key: 'quarter', name: '3 months', unit: 'week', count: 13 },
    { key: 'year', name: 'Year', unit: 'month', count: 12 },
    { key: 'all', name: 'All time', unit: 'month', count: null },
  ];
  const macros = ['protein', 'carbs', 'fat'];
  const keys = ['kcal', ...macros];

  // ---------- days ----------
  const parse = key => { const [y, m, d] = key.split('-').map(Number); return new Date(y, m - 1, d, 12); };
  const weekStart = key => D.addDays(key, -((parse(key).getDay() + 6) % 7));
  const monthOf = key => key.slice(0, 7);
  const monthStart = month => `${month}-01`;
  const addMonths = (month, count) => { const [y, m] = month.split('-').map(Number); const date = new Date(y, m - 1 + count, 1, 12); return D.dayKey(date).slice(0, 7); };
  const monthEnd = month => D.addDays(monthStart(addMonths(month, 1)), -1);
  const monthsBetween = (a, b) => { const [ya, ma] = a.split('-').map(Number); const [yb, mb] = b.split('-').map(Number); return (yb - ya) * 12 + (mb - ma); };
  const minDay = (a, b) => (a < b ? a : b);
  const maxDay = (a, b) => (a > b ? a : b);
  const fmt = (key, options) => parse(key).toLocaleDateString('en-US', options);
  const sameYear = (key, today) => key.slice(0, 4) === today.slice(0, 4);
  const short = (key, today) => fmt(key, { month: 'short', day: 'numeric', ...(sameYear(key, today) ? {} : { year: 'numeric' }) });
  const longDay = key => fmt(key, { month: 'short', day: 'numeric', year: 'numeric' });

  // The window a time frame covers, ending today, and its bars. firstDay: your first logged day (All time starts there).
  // Gives { key, name, unit, from, to, buckets: [{ from, to, label, long }] }, oldest first.
  function frameWindow(key, today, firstDay = null) {
    const frame = frames.find(entry => entry.key === key);
    if (!frame) throw new Error('unknown time frame: ' + key);
    const buckets = [];
    if (frame.unit === 'day') {
      for (let i = frame.count - 1; i >= 0; i--) {
        const day = D.addDays(today, -i);
        buckets.push({ from: day, to: day, label: frame.count === 7 ? fmt(day, { weekday: 'short' }) : fmt(day, { month: 'short', day: 'numeric' }), long: D.dayDate(day, today) });
      }
    } else if (frame.unit === 'week') {
      const start = D.addDays(weekStart(today), -7 * (frame.count - 1));
      for (let i = 0; i < frame.count; i++) {
        const from = D.addDays(start, 7 * i);
        const to = minDay(D.addDays(from, 6), today);
        // A week that is not all in this year names the year at both ends.
        const yearly = !(sameYear(from, today) && sameYear(to, today));
        const end = key => (yearly ? longDay(key) : short(key, today));
        buckets.push({ from, to, label: fmt(from, { month: 'short', day: 'numeric' }), long: from === to ? end(from) : `${end(from)} – ${end(to)}` });
      }
    } else {
      const first = key === 'all' && firstDay && firstDay <= today ? monthOf(firstDay) : monthOf(today);
      const count = key === 'all' ? monthsBetween(first, monthOf(today)) + 1 : frame.count;
      const start = addMonths(monthOf(today), -(count - 1));
      for (let i = 0; i < count; i++) {
        const month = addMonths(start, i);
        const from = monthStart(month);
        // January and the first bar name their year; the others their month.
        const label = i === 0 || month.endsWith('-01') ? month.slice(0, 4) : fmt(from, { month: 'short' });
        buckets.push({ from, to: minDay(monthEnd(month), today), label, long: fmt(from, { month: 'long', year: 'numeric' }) });
      }
    }
    const from = key === 'all' ? (firstDay && firstDay <= today ? firstDay : today) : buckets[0].from;
    return { key, name: frame.name, unit: frame.unit, from, to: today, buckets };
  }

  // ---------- daily totals ----------
  // Entries (already checked) grouped by day; each day's totals from nutritionData.daySummary, the Food tab's own sum and
  // rounding (kcal whole, grams to 0.1), with the targets in force that day: a number, or null where that line had none
  // (a 0 g macro target is a target, as on the day screen). targetOf: day => the target in force, or null.
  // Only days with at least one entry are given: a day with nothing logged does not exist here (NH5).
  function dailyTotals(entries, targetOf = () => null) {
    const byDay = new Map();
    for (const entry of entries) {
      if (!byDay.has(entry.day)) byDay.set(entry.day, []);
      byDay.get(entry.day).push(entry);
    }
    return [...byDay.keys()].sort().map(day => {
      const list = byDay.get(day);
      const target = targetOf(day);
      const summary = D.daySummary(list, target);
      const goal = { kcal: summary.kcal.progress ? target.kcal : null };
      for (const line of summary.macros) goal[line.key] = line.progress ? target[line.key] : null;
      return { day, count: list.length, kcal: summary.totals.kcal, protein: summary.totals.protein, carbs: summary.totals.carbs, fat: summary.totals.fat, target: goal };
    });
  }

  const inWindow = (days, window) => days.filter(day => day.day >= window.from && day.day <= window.to);

  // The average per logged day: the sum of the daily totals over the days logged, divided by how many. kcal and grams both
  // to whole numbers (NH6). null with no logged day.
  function averageOf(days) {
    if (!days.length) return null;
    const out = { days: days.length };
    for (const key of keys) out[key] = D.round0(days.reduce((sum, day) => sum + day[key], 0) / days.length);
    return out;
  }

  // Each bar of a window: a day's own totals (day bars), or the average over the days logged in that week or month.
  // values is null where nothing was logged; days: the calendar days the bar covers (up to today).
  function bucketValues(days, window) {
    return window.buckets.map(bucket => {
      const list = days.filter(day => day.day >= bucket.from && day.day <= bucket.to);
      let values = null;
      if (list.length && window.unit === 'day') values = { days: 1, kcal: list[0].kcal, protein: list[0].protein, carbs: list[0].carbs, fat: list[0].fat };
      else if (list.length) values = averageOf(list);
      return { ...bucket, logged: list.length, days: D.daysBetween(bucket.from, bucket.to) + 1, values };
    });
  }

  // Days logged in the window, of the days it covers from your first logged day (days before you started are not missed).
  function loggedCount(days, window, firstDay) {
    const logged = inWindow(days, window).length;
    if (!firstDay || firstDay > window.to) return { logged, of: 0 };
    return { logged, of: D.daysBetween(maxDay(window.from, firstDay), window.to) + 1 };
  }

  // The current logging streak: days in a row with something logged, ending today, or yesterday while today has nothing
  // yet (today is not over, NH8). Gives { days, last } (last: the streak's latest day, or null).
  function streak(days, today) {
    const logged = new Set(days.map(day => day.day));
    let day = logged.has(today) ? today : D.addDays(today, -1);
    if (!logged.has(day)) return { days: 0, last: null };
    const last = day;
    let count = 0;
    while (logged.has(day)) { count++; day = D.addDays(day, -1); }
    return { days: count, last };
  }

  // Against target: for calories and each macro, only the logged days that had a target for that line (NH9). Gives, per
  // key, { days, eaten, target, diff } (averages; diff = eaten - target, from the unrounded averages) or null.
  function againstTarget(days) {
    const out = {};
    for (const key of keys) {
      const list = days.filter(day => day.target[key] !== null && day.target[key] !== undefined);
      if (!list.length) { out[key] = null; continue; }
      const eaten = list.reduce((sum, day) => sum + day[key], 0) / list.length;
      const target = list.reduce((sum, day) => sum + day.target[key], 0) / list.length;
      out[key] = { days: list.length, eaten: D.round0(eaten), target: D.round0(target), diff: D.round0(eaten - target) };
    }
    return out;
  }

  // Days within target: logged days with a calorie target whose calories are within withinShare of it, either side,
  // the edge counting as within (NH7). Gives { within, of }.
  function withinTarget(days, share = settings.withinShare) {
    const judged = days.filter(day => day.target.kcal !== null && day.target.kcal !== undefined);
    const within = judged.filter(day => Math.abs(day.kcal - day.target.kcal) <= day.target.kcal * share + 1e-9).length;
    return { within, of: judged.length };
  }

  // The highest and lowest logged day by calories; on a tie, the latest day (NH10). null with no logged day.
  function extremes(days) {
    if (!days.length) return null;
    let highest = days[0], lowest = days[0];
    for (const day of days) {
      if (day.kcal > highest.kcal || (day.kcal === highest.kcal && day.day > highest.day)) highest = day;
      if (day.kcal < lowest.kcal || (day.kcal === lowest.kcal && day.day > lowest.day)) lowest = day;
    }
    return { highest, lowest };
  }

  // ---------- water (the lead's contract, 2026-12-04) ----------
  // { id: 'YYYY-MM-DD:water', day, site: 'water', unit: 'ml', value: the day's total in ml, above 0, v: 1 }, one a day.
  // Checked here by its own shape, since checkMeasurement does not take water yet (NH12).
  function checkWater(m) {
    return Boolean(m) && typeof m === 'object' && !Array.isArray(m) && m.v === 1 && D.isDay(m.day) && m.site === settings.waterSite &&
      m.unit === 'ml' && m.id === `${m.day}:${settings.waterSite}` && typeof m.value === 'number' && Number.isFinite(m.value) && m.value > 0;
  }
  // The average a day over the days in the window with water logged (a day with none is skipped, like food). In fluid
  // ounces with lb, millilitres with kg, both whole. Gives { days, averageMl, amount, unit, text } or { days: 0 }.
  function waterStats(records, window, unit) {
    const byDay = new Map();
    for (const record of records) if (checkWater(record) && record.day >= window.from && record.day <= window.to) byDay.set(record.day, record.value);
    if (!byDay.size) return { days: 0 };
    const averageMl = [...byDay.values()].reduce((sum, ml) => sum + ml, 0) / byDay.size;
    const inOunces = unit === 'lb';
    const amount = D.round0(inOunces ? averageMl / settings.mlPerFlOz : averageMl);
    const label = inOunces ? 'fl oz' : 'ml';
    return { days: byDay.size, averageMl, amount, unit: label, text: `${D.fmtInt(amount)} ${label} a day` };
  }

  // ---------- weight alongside calories ----------
  // The Progress view's trend (nutritionData.weightTrend: every weigh-in in kg, smoothed), cut to the window. Weigh-ins
  // dated after the window's end are left out. Gives the weigh-ins in the window with their trend, the trend at the start
  // and end (trendOn: after the last weigh-in on or before the day; at the start, the first trend in the window when
  // there was none before), the change, the trend at the end of each bar (null before your first weigh-in), and whether
  // the line shows (from progressSettings.lineFrom weigh-ins, as on Progress).
  function weightAlong(weighIns, window) {
    const series = D.weightTrend(weighIns).filter(point => point.day <= window.to);
    const points = series.filter(point => point.day >= window.from);
    const before = D.trendOn(series, D.addDays(window.from, -1));
    const startKg = before ?? points[0]?.trend ?? null;
    const endKg = series.length ? D.trendOn(series, window.to) : null;
    return {
      total: series.length, count: points.length, points, showTrend: series.length >= D.progressSettings.lineFrom,
      startKg, endKg, changeKg: points.length && startKg !== null ? endKg - startKg : null,
      perBucket: window.buckets.map(bucket => D.trendOn(series, bucket.to)),
    };
  }

  // ---------- targets ----------
  // The target in force on each day, as nutritionStorage.targetFor gives it, from every targets record read at once: the
  // record with the latest "from" on or before the day (as the store's key order), and no target when that record fails
  // its check or is "off" (never an older one in its place). Gives day => target or null, and how many records failed.
  function targetPicker(records) {
    const sorted = records.filter(record => record && typeof record.from === 'string')
      .sort((a, b) => (a.from < b.from ? -1 : a.from > b.from ? 1 : 0));
    const bad = sorted.filter(record => !D.checkTarget(D.upgrade(record))).length;
    const targetOf = day => {
      let low = 0, high = sorted.length - 1, found = -1;
      while (low <= high) {
        const mid = (low + high) >> 1;
        if (sorted[mid].from <= day) { found = mid; low = mid + 1; } else high = mid - 1;
      }
      return found < 0 ? null : D.targetInForce(D.upgrade(sorted[found]));
    };
    targetOf.bad = bad;
    targetOf.any = sorted.some(record => D.targetInForce(D.upgrade(record)));
    return targetOf;
  }

  // ---------- everything the statistics show, for one window ----------
  function statistics({ days, window, firstDay, today, water = [], weighIns = [], unit = 'lb' }) {
    const shown = inWindow(days, window);
    return {
      average: averageOf(shown),
      logged: loggedCount(days, window, firstDay),
      streak: streak(days, today),
      against: againstTarget(shown),
      within: withinTarget(shown),
      extremes: extremes(shown),
      water: waterStats(water, window, unit),
      weight: weightAlong(weighIns, window),
    };
  }

  // "160 kcal under", "12 g over", "On target".
  function diffText(diff, unit) {
    if (diff === 0) return 'On target';
    return `${D.fmtInt(Math.abs(diff))} ${unit} ${diff < 0 ? 'under' : 'over'}`;
  }

  // ---------- the read (read-only, NH11) ----------
  // nutrition-storage.js has no reader for every entry, so History opens the food log itself, read-only: no version, so
  // it never upgrades it; a database that does not exist yet is not created (the upgrade is cancelled) and reads as an
  // empty log; one transaction reads entries, targets and measurements; the connection closes after the read and at once
  // when another tab needs a new version. Entries are checked with nutritionData.checkEntry, water with checkWater; bad
  // ones are left out and counted. Gives { exists, entries, targets, water, skipped: { entries, water } }.
  const dbName = 'workout-optimizer-nutrition';
  function readFoodLog({ idb = root.indexedDB, timeoutMs = settings.timeoutMs } = {}) {
    const empty = { exists: false, entries: [], targets: [], water: [], skipped: { entries: 0, water: 0 } };
    return new Promise((resolve, reject) => {
      const fail = (name, message) => { const error = new Error(message); error.name = name; return error; };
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
      let request;
      try { request = idb.open(dbName); } catch (error) { finish(reject, error); return; }
      request.onupgradeneeded = () => {
        // Only a database that does not exist yet asks for an upgrade here: cancel it, so History creates nothing.
        fresh = true;
        try { request.transaction.abort(); } catch { /* already gone */ }
      };
      request.onblocked = () => finish(reject, fail('Blocked', 'Another tab is holding the food log.'));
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
          const rawWater = (Array.isArray(got.measurements) ? got.measurements : []).filter(m => m && m.site === settings.waterSite);
          const water = rawWater.filter(checkWater);
          finish(resolve, { exists: true, entries, targets: Array.isArray(got.targets) ? got.targets : [], water,
            skipped: { entries: rawEntries.length - entries.length, water: rawWater.length - water.length } });
        };
        tx.onabort = tx.onerror = () => { close(); finish(reject, tx.error || fail('Error', 'The food log could not be read.')); };
      };
    });
  }

  const api = {
    settings, frames, weekStart, monthOf, addMonths, monthEnd, longDay, short,
    frameWindow, dailyTotals, inWindow, averageOf, bucketValues, loggedCount, streak, againstTarget, withinTarget, extremes,
    checkWater, waterStats, weightAlong, targetPicker, statistics, diffText, readFoodLog,
  };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.nutritionHistory = api;
})(typeof window === 'object' ? window : globalThis);
