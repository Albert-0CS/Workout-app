// Tests for the Nutrition view of the History page (added 2026-12-04): nutrition-history.js, every graph and
// statistic with hand-checked numbers. Spec: "Nutrition - History Decisions" (NH1 onward) in the vault.
// Run: node tools/test-nutrition-history.cjs. verify-project.cjs runs it too.
// NH_MODULE=<path> runs the same tests against a changed copy (a scratch mutation check).
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');

const root = path.join(__dirname, '..');
const H = require(process.env.NH_MODULE || path.join(root, 'nutrition-history.js'));
const D = require(path.join(root, 'nutrition-data.js'));
// nutrition-storage.js (NS_MODULE=<path> for a changed copy) holds History's read since the merge (NH11): run as the page
// runs it, with nutritionData on its window, and the timers it uses.
const vm = require('node:vm');
const storageFile = process.env.NS_MODULE || path.join(root, 'nutrition-storage.js');
const sandbox = { window: { nutritionData: D }, setTimeout, clearTimeout, DOMException, Promise };
vm.runInNewContext(fs.readFileSync(storageFile, 'utf8'), sandbox, { filename: 'nutrition-storage.js' });
const Sraw = sandbox.window.nutritionStorage;
// Results come back as plain data (the sandbox has its own Array and Object), so deepEqual compares values only.
const S = { readHistoryLog: async (...args) => JSON.parse(JSON.stringify(await Sraw.readHistoryLog(...args))) };

const tests = [];
const test = (name, run) => tests.push([name, run]);
let n = 0;
// A quick-add entry, as the Food tab stores one (kcal whole, grams to 0.1).
const entry = (day, kcal, protein = 0, carbs = 0, fat = 0) => ({ id: 'e' + (++n), day, slot: 'lunch', name: 'Food', kind: 'quick', kcal, protein, carbs, fat, v: 1 });
const target = (from, kcal, more = {}) => ({ from, v: 1, kcal, protein: 150, carbs: 200, fat: 70, ...more });
const today = '2026-12-04'; // a Friday
const days = list => list.map(day => day.day);

// ---------- daily totals ----------
test('daily totals are the day screen\'s: daySummary / sumTotals, kcal whole and grams to 0.1', () => {
  const list = [entry('2026-12-01', 250, 0.1, 10.25, 3), entry('2026-12-01', 120, 0.2, 5, 1.1), entry('2026-12-03', 400, 30, 40, 12)];
  const totals = H.dailyTotals(list);
  assert.deepEqual(days(totals), ['2026-12-01', '2026-12-03'], 'only days with entries: Dec 2 does not exist here');
  assert.equal(totals[0].kcal, 370);
  assert.equal(totals[0].protein, 0.3, '0.1 + 0.2 is 0.3, not 0.30000000000000004');
  assert.equal(totals[0].carbs, 15.3, '10.25 + 5 = 15.25, rounded to 15.3 as sumTotals does');
  assert.equal(totals[0].fat, 4.1);
  assert.equal(totals[0].count, 2);
  const same = D.sumTotals(list.slice(0, 2));
  assert.deepEqual([totals[0].kcal, totals[0].protein, totals[0].carbs, totals[0].fat], [same.kcal, same.protein, same.carbs, same.fat]);
});

test('each day carries the target in force that day; a 0 g macro is a target, a missing one is none', () => {
  const picker = H.targetPicker([target('2026-11-01', 2000, { carbs: 0, fat: null })]);
  const [before, after] = H.dailyTotals([entry('2026-10-31', 1000), entry('2026-11-02', 1500)], picker);
  assert.deepEqual(before.target, { kcal: null, protein: null, carbs: null, fat: null }, 'before the targets: none');
  assert.deepEqual(after.target, { kcal: 2000, protein: 150, carbs: 0, fat: null });
});

// ---------- targets ----------
test('the target in force is targetFor\'s: the latest on or before the day; off and bad records are no target, never an older one', () => {
  const records = [target('2026-11-20', 2100), { from: '2026-11-25', v: 1, kcal: -5 }, target('2026-11-01', 2000), { from: '2026-11-22', v: 1, off: true }];
  const of = H.targetPicker(records);
  assert.equal(of('2026-10-31'), null, 'before the first');
  assert.equal(of('2026-11-01').kcal, 2000, 'on its first day');
  assert.equal(of('2026-11-19').kcal, 2000);
  assert.equal(of('2026-11-20').kcal, 2100, 'a newer record takes over on its day');
  assert.equal(of('2026-11-23'), null, 'turned off');
  assert.equal(of('2026-11-26'), null, 'a bad record: no target, not the older 2,100');
  assert.equal(of.bad, 1, 'one record failed its check');
  assert.equal(of.any, true);
  assert.equal(H.targetPicker([]).any, false);
  assert.equal(H.targetPicker([{ from: '2026-11-01', v: 1, off: true }]).any, false, 'only an off record: no targets');
});

// ---------- time frames ----------
test('the time frames: days, Monday weeks and calendar months, each ending today', () => {
  const week = H.frameWindow('week', today);
  assert.deepEqual([week.from, week.to, week.buckets.length], ['2026-11-28', today, 7]);
  assert.deepEqual(week.buckets.map(b => b.label), ['Sat', 'Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri']);
  const month = H.frameWindow('month', today);
  assert.deepEqual([month.from, month.buckets.length, month.buckets[0].label, month.buckets.at(-1).label], ['2026-11-05', 30, 'Nov 5', 'Dec 4']);
  const weeks8 = H.frameWindow('weeks8', today);
  assert.deepEqual([weeks8.unit, weeks8.from, weeks8.buckets.length], ['week', '2026-10-12', 8], 'eight Monday weeks, from Oct 12');
  assert.deepEqual([weeks8.buckets.at(-1).from, weeks8.buckets.at(-1).to, weeks8.buckets.at(-1).long], ['2026-11-30', today, 'Nov 30 – Dec 4'], 'this week so far');
  assert.deepEqual([weeks8.buckets[0].to, weeks8.buckets[0].long], ['2026-10-18', 'Oct 12 – Oct 18']);
  const quarter = H.frameWindow('quarter', today);
  assert.deepEqual([quarter.from, quarter.buckets.length], ['2026-09-07', 13], '13 Monday weeks, from Sep 7');
  const year = H.frameWindow('year', today);
  assert.deepEqual([year.unit, year.from, year.buckets.length, year.buckets.at(-1).to], ['month', '2026-01-01', 12, today]);
  assert.deepEqual(year.buckets.map(b => b.label), ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'], 'the first bar names its month');
  assert.deepEqual(H.frameWindow('year', '2027-03-10').buckets.map(b => b.label).slice(7, 11), ['Nov', 'Dec', '2027', 'Feb'], 'a January after the first bar names its year');
  assert.deepEqual([year.buckets[1].from, year.buckets[1].to, year.buckets[1].long], ['2026-02-01', '2026-02-28', 'February 2026']);
  const all = H.frameWindow('all', today, '2025-11-15');
  assert.deepEqual([all.from, all.buckets.length, all.buckets[0].from], ['2025-11-15', 14, '2025-11-01'], 'All time: from your first logged day, in months');
  assert.deepEqual(all.buckets.slice(0, 4).map(b => b.label), ['Nov ’25', 'Dec ’25', 'Jan ’26', 'Feb ’26'], 'past 12 bars every bar names its month and year, so the kept labels keep their years');
  assert.deepEqual(H.frameWindow('all', today).buckets.map(b => b.label), ['Dec'], 'nothing logged, or one month: this month, by its name');
  assert.deepEqual(H.frameWindow('all', today, '2026-01-20').buckets.map(b => b.label).slice(0, 2), ['Jan', 'Feb'], '12 bars: month names');
  // A week across the new year says its year.
  assert.equal(H.frameWindow('weeks8', '2027-01-06').buckets.at(-2).long, 'Dec 28, 2026 – Jan 3, 2027');
  assert.throws(() => H.frameWindow('decade', today));
});

test('the defaults: Calories on 3 months of weekly averages, Macros on 8 weekly averages', () => {
  assert.equal(H.settings.caloriesFrame, 'quarter');
  assert.equal(H.settings.macrosFrame, 'weeks8');
  const macros = H.frameWindow(H.settings.macrosFrame, today);
  assert.deepEqual([macros.unit, macros.buckets.length], ['week', 8]);
  const calories = H.frameWindow(H.settings.caloriesFrame, today);
  assert.deepEqual([calories.unit, calories.buckets.length], ['week', 13]);
});

// ---------- averages skip empty days ----------
test('a week\'s average is over the days logged: an empty day is skipped, never a 0 kcal day', () => {
  // This week: Mon 2,000 kcal, Tue nothing, Wed 2,500 kcal, Thu nothing, Fri (today) nothing.
  const totals = H.dailyTotals([entry('2026-11-30', 2000, 100.5, 200, 60), entry('2026-12-02', 1200, 60, 100, 40), entry('2026-12-02', 1300, 60, 150, 30)]);
  const window = H.frameWindow('weeks8', today);
  const bars = H.bucketValues(totals, window);
  const now = bars.at(-1);
  assert.deepEqual([now.logged, now.days], [2, 5], '2 of the 5 days so far');
  assert.equal(now.values.kcal, 2250, '(2,000 + 2,500) / 2 = 2,250; with the empty days as 0 it would be 900');
  assert.equal(now.values.protein, 110, '(100.5 + 120) / 2 = 110.25, shown as 110 g');
  assert.equal(now.values.carbs, 225);
  assert.equal(now.values.fat, 65);
  assert.equal(bars[0].values, null, 'a week with nothing logged has no value, not 0');
  assert.equal(bars[0].logged, 0);
});

test('day bars are the day\'s own totals; a month\'s bar is its logged days\' average', () => {
  const totals = H.dailyTotals([entry('2026-12-03', 1999, 10.1, 20.2, 30.3), entry('2026-11-10', 1000), entry('2026-11-20', 3001)]);
  const week = H.bucketValues(totals, H.frameWindow('week', today));
  assert.deepEqual(week.map(b => b.values && b.values.kcal), [null, null, null, null, null, 1999, null]);
  assert.equal(week[5].values.protein, 10.1, 'a single day keeps its 0.1 g');
  const year = H.bucketValues(totals, H.frameWindow('year', today));
  assert.equal(year[10].values.kcal, 2001, 'November: (1,000 + 3,001) / 2 = 2,000.5, rounded to 2,001');
  assert.deepEqual([year[10].logged, year[10].days], [2, 30]);
  assert.equal(year[11].values.kcal, 1999);
  assert.equal(year[0].values, null);
});

test('averageOf: the sum over logged days divided by how many, whole numbers', () => {
  assert.equal(H.averageOf([]), null);
  const avg = H.averageOf(H.dailyTotals([entry('2026-12-01', 1800, 140.4), entry('2026-12-02', 2101, 150.1), entry('2026-12-04', 2400, 160.2)]));
  assert.deepEqual(avg, { days: 3, kcal: 2100, protein: 150, carbs: 0, fat: 0 }, '(1,800 + 2,101 + 2,400) / 3 = 2,100.33; (140.4 + 150.1 + 160.2) / 3 = 150.23');
});

// ---------- counts ----------
test('days logged: of the days in the frame from your first logged day', () => {
  const totals = H.dailyTotals(['2026-11-01', '2026-11-02', '2026-11-20', '2026-12-04'].map(day => entry(day, 2000)));
  assert.deepEqual(H.loggedCount(totals, H.frameWindow('quarter', today), '2026-11-01'), { logged: 4, of: 34 }, 'Nov 1 to Dec 4 is 34 days, not the 89 since Sep 7');
  assert.deepEqual(H.loggedCount(totals, H.frameWindow('week', today), '2026-11-01'), { logged: 1, of: 7 });
  assert.deepEqual(H.loggedCount([], H.frameWindow('week', today), null), { logged: 0, of: 0 });
});

test('the logging streak runs to today, or to yesterday while today has nothing yet', () => {
  const on = list => H.dailyTotals(list.map(day => entry(day, 1500)));
  assert.deepEqual(H.streak(on(['2026-12-01', '2026-12-02', '2026-12-03']), today), { days: 3, last: '2026-12-03' }, 'today not logged yet: the streak stands');
  assert.deepEqual(H.streak(on(['2026-12-01', '2026-12-02', '2026-12-03', today]), today), { days: 4, last: today });
  assert.deepEqual(H.streak(on(['2026-11-29', '2026-12-02', '2026-12-03', today]), today), { days: 3, last: today }, 'a missed day ends it');
  assert.deepEqual(H.streak(on(['2026-12-01', '2026-12-02']), today), { days: 0, last: null }, 'nothing yesterday or today: no streak');
  assert.deepEqual(H.streak([], today), { days: 0, last: null });
});

// ---------- targets ----------
test('against target: only the days with a target, each against its own target', () => {
  const picker = H.targetPicker([target('2026-12-01', 2000, { protein: 150 }), target('2026-12-03', 2400, { protein: 180, carbs: null })]);
  // Nov 30 has no target (2,500 kcal, left out); Dec 1 1,800 of 2,000; Dec 2 2,300 of 2,000; Dec 3 2,450 of 2,400.
  const totals = H.dailyTotals([entry('2026-11-30', 2500, 90), entry('2026-12-01', 1800, 140, 210), entry('2026-12-02', 2300, 160, 190), entry('2026-12-03', 2450, 170, 300)], picker);
  const a = H.againstTarget(totals);
  assert.deepEqual(a.kcal, { days: 3, eaten: 2183, target: 2133, diff: 50, changed: true, limit: false }, '(1,800 + 2,300 + 2,450) / 3 = 2,183.3 against (2,000 + 2,000 + 2,400) / 3 = 2,133.3: 50 over');
  assert.deepEqual(a.protein, { days: 3, eaten: 157, target: 160, diff: -3, changed: true, limit: false }, '(140 + 160 + 170) / 3 = 156.7 against 160: 3.3 under');
  assert.deepEqual(a.carbs, { days: 2, eaten: 200, target: 200, diff: 0, changed: false, limit: false }, 'carbs: Dec 3 has no carbs target');
  assert.equal(H.againstTarget(H.dailyTotals([entry('2026-12-01', 2000)])).kcal, null, 'no targets: nothing against them');
  assert.equal(H.diffText(50, 'kcal'), '50 kcal over');
  assert.equal(H.diffText(-1250, 'kcal'), '1,250 kcal under');
  assert.equal(H.diffText(0, 'g'), 'On target');
});

test('within target: within 10 % of that day\'s calorie target, either side, the edge counting', () => {
  const picker = H.targetPicker([target('2026-11-01', 2000)]);
  const totals = H.dailyTotals([entry('2026-11-02', 1800), entry('2026-11-03', 2200), entry('2026-11-04', 2201), entry('2026-11-05', 1799), entry('2026-10-30', 2000)], picker);
  assert.deepEqual(H.withinTarget(totals), { within: 2, of: 4 }, '1,800 and 2,200 are within; 2,201 and 1,799 are not; Oct 30 had no target');
  assert.equal(H.settings.withinShare, 0.10);
});

test('highest and lowest day by calories; on a tie, the latest day', () => {
  const totals = H.dailyTotals([entry('2026-12-01', 2000), entry('2026-12-02', 2500), entry('2026-12-03', 2500), entry('2026-12-04', 1000), entry('2026-11-28', 1000)]);
  const e = H.extremes(totals);
  assert.deepEqual([e.highest.day, e.highest.kcal, e.lowest.day, e.lowest.kcal], ['2026-12-03', 2500, '2026-12-04', 1000]);
  assert.equal(H.extremes([]), null);
});

// ---------- water ----------
const water = (day, value, more = {}) => ({ id: `${day}:water`, day, site: 'water', unit: 'ml', value, v: 1, ...more });
test('water: the contract\'s shape only', () => {
  assert.equal(H.checkWater(water('2026-12-01', 2000)), true);
  assert.equal(H.checkWater(water('2026-12-01', 20000)), true, 'the most a day holds');
  assert.equal(H.checkWater(water('2026-12-01', 20000.1)), false, 'more than 20,000 ml');
  assert.equal(H.checkWater(water('2026-12-01', 473.2)), true, '16 oz as the day screen saves it');
  assert.equal(H.checkWater(water('2026-12-01', 473.25)), false, 'to 0.1 ml only');
  assert.equal(H.checkWater({ ...water('2026-12-01', 2000), createdAt: 'yesterday' }), false, 'a bad time');
  assert.equal(H.checkWater(water('2026-12-01', 0)), false, 'above 0');
  assert.equal(H.checkWater(water('2026-12-01', -5)), false);
  assert.equal(H.checkWater(water('2026-12-01', Infinity)), false);
  assert.equal(H.checkWater(water('2026-12-01', '2000')), false);
  assert.equal(H.checkWater(water('2026-12-01', 2000, { unit: 'fl oz' })), false, 'ml only');
  assert.equal(H.checkWater(water('2026-12-01', 2000, { id: '2026-12-02:water' })), false, 'the id is the day and the site');
  assert.equal(H.checkWater(water('2026-12-01', 2000, { v: 2 })), false);
  assert.equal(H.checkWater(water('2026-02-30', 2000)), false, 'a real day');
  assert.equal(H.checkWater({ ...water('2026-12-01', 2000), site: 'steps', id: '2026-12-01:steps' }), false);
  assert.equal(H.checkWater(null), false);
  const steps = D.makeSteps({ day: '2026-12-01', steps: 8000, now: '2026-12-01T10:00:00.000Z' });
  assert.deepEqual([D.checkMeasurement(steps), H.checkWater(steps)], [true, false], 'a good steps record is not water');
});

test('water averages skip days with none, in oz with lb and ml with kg, in the day screen\'s words', () => {
  const window = H.frameWindow('week', today);
  const records = [water('2026-12-01', 2000), water('2026-12-03', 1500), water('2026-11-20', 9000), water('2026-12-02', 0), { ...water('2026-12-04', 3000), unit: 'oz' }];
  const lb = H.waterStats(records, window, 'lb');
  assert.deepEqual([lb.days, lb.averageMl, lb.amount, lb.unit, lb.text], [2, 1750, 59.2, 'oz', '59.2 oz a day'], '(2,000 + 1,500) / 2 = 1,750 ml = 59.17 oz, to 0.1 as the day screen');
  const kg = H.waterStats(records, window, 'kg');
  assert.deepEqual([kg.amount, kg.unit, kg.text], [1750, 'ml', '1,750 ml a day']);
  assert.deepEqual(H.waterStats([], window, 'kg'), { days: 0 });
  assert.deepEqual([H.waterStats([water('2026-12-01', 2366)], window, 'lb').amount, H.waterStats([water('2026-12-01', 2366)], window, 'lb').text], [80, '80 oz a day'], '2,366 / 29.5735 = 80.004 oz');
  assert.equal(H.waterStats([water('2026-12-01', 1000), water('2026-12-02', 1001)], window, 'kg').amount, 1001, 'a half rounds up: 1,000.5 ml is 1,001');
  assert.equal(H.waterStats([water('2026-12-01', 14.8)], window, 'lb').amount, 0.5, '14.8 ml is 0.50045 oz, shown 0.5');
  assert.equal(H.waterStats([water('2026-12-01', 2000)], window, 'lb').text, D.waterText(2000, 'oz') + ' a day', 'the day screen\'s own words: ' + D.waterText(2000, 'oz'));
  assert.deepEqual(H.waterStats([water('2026-12-05', 2000), water('2026-11-27', 2000)], window, 'kg'), { days: 0 }, 'after the end and before the start of the frame: none');
});

// ---------- weight alongside calories ----------
test('the weight trend is nutritionData.weightTrend, cut to the frame and read at each bar\'s end', () => {
  // kg: Nov 1 80, Nov 2 81 (trend 80.1), Nov 4 79 (a 2-day gap: 80.1 + 0.19 x (79 - 80.1) = 79.891); Nov 6 is after the window.
  const weighIns = [{ date: '2026-11-01', weight: 80, unit: 'kg' }, { date: '2026-11-02', weight: 81, unit: 'kg' }, { date: '2026-11-04', weight: 79, unit: 'kg' }, { date: '2026-11-06', weight: 70, unit: 'kg' }];
  const window = { from: '2026-11-02', to: '2026-11-04', buckets: [{ to: '2026-10-31' }, { to: '2026-11-01' }, { to: '2026-11-03' }, { to: '2026-11-04' }] };
  const w = H.weightAlong(weighIns, window);
  assert.deepEqual([w.total, w.count, w.showTrend], [3, 2, true], 'the Nov 6 weigh-in is after the window; the line shows from 3');
  assert.deepEqual(w.points.map(p => p.day), ['2026-11-02', '2026-11-04']);
  assert.equal(w.startKg, 80, 'the trend going into the window: after Nov 1');
  assert.ok(Math.abs(w.endKg - 79.891) < 1e-9, 'trend on Nov 4: ' + w.endKg);
  assert.ok(Math.abs(w.changeKg - -0.109) < 1e-9, 'down 0.109 kg: ' + w.changeKg);
  assert.deepEqual(w.perBucket.map(v => (v === null ? null : Math.round(v * 1000) / 1000)), [null, 80, 80.1, 79.891], 'before your first weigh-in: none');
  // A pound weigh-in is in kg first, as on Progress.
  const lb = H.weightAlong([{ date: '2026-11-02', weight: 176.3696, unit: 'lb' }], window);
  assert.ok(Math.abs(lb.startKg - 80) < 1e-9 && lb.showTrend === false && lb.changeKg === 0);
  const two = H.weightAlong(weighIns.slice(0, 2), window);
  assert.equal(two.showTrend, false, 'two weigh-ins: no line yet (from 3, as on Progress)');
  const none = H.weightAlong([], window);
  assert.deepEqual([none.total, none.count, none.startKg, none.endKg, none.changeKg], [0, 0, null, null, null]);
  // Only earlier weigh-ins: no change is claimed for the frame.
  const earlier = H.weightAlong([{ date: '2026-10-01', weight: 80, unit: 'kg' }], window);
  assert.deepEqual([earlier.count, earlier.changeKg, earlier.endKg], [0, null, 80]);
});

// ---------- the statistics together ----------
test('the statistics for one frame, hand-checked (Nov 28 to Dec 4)', () => {
  const picker = H.targetPicker([target('2026-11-30', 2000)]);
  const entries = [entry('2026-11-20', 3000, 100), entry('2026-11-30', 1900, 150, 200, 60), entry('2026-12-01', 2300, 160, 250, 70), entry('2026-12-03', 2600, 170, 300, 80), entry('2026-12-04', 1500, 120, 150, 50)];
  const totals = H.dailyTotals(entries, picker);
  const window = H.frameWindow('week', today);
  const s = H.statistics({ days: totals, window, firstDay: totals[0].day, today, water: [water('2026-12-01', 2000), water('2026-12-04', 2500)], unit: 'kg',
    weighIns: [{ date: '2026-11-27', weight: 80, unit: 'kg' }, { date: '2026-11-29', weight: 79, unit: 'kg' }, { date: '2026-12-02', weight: 79, unit: 'kg' }] });
  assert.deepEqual(s.average, { days: 4, kcal: 2075, protein: 150, carbs: 225, fat: 65 }, '(1,900 + 2,300 + 2,600 + 1,500) / 4 = 2,075; Nov 20 is outside the week');
  assert.deepEqual(s.logged, { logged: 4, of: 7 }, '4 of the 7 days Nov 28 to Dec 4');
  assert.deepEqual(s.streak, { days: 2, last: today }, 'Dec 3 and Dec 4; Dec 2 is empty');
  assert.deepEqual(s.against.kcal, { days: 4, eaten: 2075, target: 2000, diff: 75, changed: false, limit: false });
  assert.deepEqual(s.within, { within: 1, of: 4 }, 'only 1,900 is within 1,800 to 2,200');
  assert.deepEqual([s.extremes.highest.day, s.extremes.lowest.day], ['2026-12-03', today]);
  assert.deepEqual([s.water.days, s.water.amount, s.water.unit], [2, 2250, 'ml']);
  // Trend: Nov 27 80; Nov 29 (2 days) 80 + 0.19 x -1 = 79.81; Dec 2 (3 days) 79.81 + 0.271 x -0.81 = 79.59049.
  assert.ok(Math.abs(s.weight.startKg - 80) < 1e-9, 'start: the trend after Nov 27');
  assert.ok(Math.abs(s.weight.endKg - 79.59049) < 1e-9, 'end: ' + s.weight.endKg);
  assert.equal(s.weight.count, 2);
});

// ---------- the bars the graphs draw (review M1) ----------
test('chartBars: each bar\'s value is its own number, its tip says the numbers, and an empty bar has no number at all', () => {
  // This week (Mon Nov 30 to Fri Dec 4): Mon 2,000 kcal, Wed 2,500 (two entries); the week before: nothing.
  const totals = H.dailyTotals([entry('2026-11-30', 2000, 100.5, 200, 60), entry('2026-12-02', 1200, 60, 100, 40), entry('2026-12-02', 1300, 60, 150, 30)]);
  const weeks = H.bucketValues(totals, H.frameWindow('weeks8', today));
  const kcal = H.chartBars(weeks, 'kcal', false);
  assert.equal(kcal.length, 8);
  assert.deepEqual(kcal.at(-1), { label: 'Nov 30', long: 'Nov 30 – Dec 4', value: 2250, faded: true,
    details: [{ label: 'Average a day', value: '2,250 kcal' }, { label: 'Days logged', value: '2 of 5' }] });
  assert.deepEqual(kcal[0], { label: 'Oct 12', long: 'Oct 12 – Oct 18', value: 0, faded: false, details: [{ label: 'Nothing logged', value: '' }] });
  assert.ok(!/\d/.test(kcal[0].details.map(d => d.label + d.value).join('')), 'an empty bar\'s tip holds no digit');
  for (const [key, value] of [['protein', 110], ['carbs', 225], ['fat', 65]]) {
    const bar = H.chartBars(weeks, key, false).at(-1);
    assert.equal(bar.value, value, key + ' bars draw ' + key);
    assert.deepEqual(bar.details, [{ label: 'Protein', value: '110 g' }, { label: 'Carbs', value: '225 g' }, { label: 'Fat', value: '65 g' }, { label: 'Days logged', value: '2 of 5' }], 'the tip holds all three');
  }
  const days = H.bucketValues(totals, H.frameWindow('week', today));
  const dayBar = H.chartBars(days, 'kcal', true)[2];
  assert.deepEqual([dayBar.label, dayBar.value, dayBar.details, dayBar.faded], ['Mon', 2000, [{ label: 'Eaten', value: '2,000 kcal' }], false], 'a day bar: "Eaten", no days logged');
  assert.deepEqual(H.chartBars(days, 'protein', true)[2].details[0], { label: 'Protein', value: '100.5 g' }, 'a day keeps its 0.1 g');
  assert.deepEqual(H.chartBars(days, 'kcal', true)[3].details, [{ label: 'Nothing logged', value: '' }], 'an empty day');
});

test('faded bars: a week or month averaged over fewer than half its days; day bars never', () => {
  const on = list => H.dailyTotals(list.map(day => entry(day, 2000)));
  const weeks = H.bucketValues(on(['2026-11-23', '2026-11-24', '2026-11-25', '2026-11-16', '2026-11-17', '2026-11-18', '2026-11-19', '2026-12-01', '2026-12-02']), H.frameWindow('weeks8', today));
  assert.deepEqual(weeks.slice(-3).map(b => [b.logged, b.days, b.faded]), [[4, 7, false], [3, 7, true], [2, 5, true]], '4 of 7 is half or more; 3 of 7 and 2 of 5 are not');
  assert.equal(weeks[0].faded, false, 'an empty week is not faded: it has no bar');
  assert.ok(H.bucketValues(on(['2026-12-01']), H.frameWindow('week', today)).every(b => !b.faded));
  const months = H.bucketValues(on(['2026-11-01', '2026-11-02']), H.frameWindow('year', today));
  assert.equal(months[10].faded, true, '2 of 30 days');
  const half = H.bucketValues(on(Array.from({ length: 15 }, (_, i) => D.addDays('2026-11-01', 2 * i))), H.frameWindow('year', today));
  assert.deepEqual([half[10].logged, half[10].days, half[10].faded], [15, 30, false], 'exactly half is not faded');
});

test('an all-empty graph says why: nothing logged, or logged days of 0', () => {
  const window = H.frameWindow('week', today);
  assert.equal(H.emptyText(H.bucketValues([], window), 'kcal'), 'Nothing logged in this time frame');
  assert.equal(H.emptyText(H.bucketValues(H.dailyTotals([entry(today, 0)]), window), 'kcal'), 'Your logged days here are all 0 kcal');
});

test('days after today are not shown, and counted (NH16)', () => {
  const totals = H.dailyTotals([entry('2026-12-03', 1000), entry(today, 1500), entry('2026-12-05', 9000), entry('2026-12-06', 9000)]);
  const { days, future } = H.upTo(totals, today);
  assert.deepEqual([days.map(d => d.day), future], [['2026-12-03', today], 2]);
  assert.deepEqual(H.inWindow(totals, H.frameWindow('week', today)).map(d => d.day), ['2026-12-03', today], 'the window ends today too');
});

test('All time starts at the earliest of food, water and weigh-ins', () => {
  const days = H.dailyTotals([entry('2026-11-10', 2000)]);
  assert.equal(H.earliestDay({ days, water: [water('2026-10-05', 2000), water('2026-12-24', 1000), { ...water('2026-09-01', 0) }], weighIns: [{ date: '2026-10-20', weight: 80, unit: 'kg' }, { date: '2027-01-01', weight: 80, unit: 'kg' }], today }), '2026-10-05', 'water from Oct 5; bad and future records do not count');
  assert.equal(H.earliestDay({ days, water: [], weighIns: [{ date: '2026-08-01', weight: 80, unit: 'kg' }, { date: 'nonsense' }], today }), '2026-08-01');
  assert.equal(H.earliestDay({ days: [], today }), null);
  assert.equal(H.earliestDay({ days: [], water: [water('2026-12-10', 2000)], weighIns: [{ date: '2026-12-09', weight: 80, unit: 'kg' }], today }), null, 'only records after today: none');
  assert.equal(H.frameWindow('all', today, '2026-10-05').from, '2026-10-05');
});

test('days logged forgive today until something is logged, as the streak does', () => {
  const on = list => H.dailyTotals(list.map(day => entry(day, 2000)));
  const week = H.frameWindow('week', today);
  assert.deepEqual(H.loggedCount(on(['2026-12-01', '2026-12-02', '2026-12-03']), week, '2026-11-01'), { logged: 3, of: 6 }, 'today not logged yet: 3 of 6, not 3 of 7');
  assert.deepEqual(H.loggedCount(on(['2026-12-01', today]), week, '2026-11-01'), { logged: 2, of: 7 });
  assert.deepEqual(H.loggedCount(on(['2026-12-03']), week, '2026-12-03'), { logged: 1, of: 1 }, 'started yesterday');
});

test('shown differences add up from the two numbers shown (review, optional 4)', () => {
  // Calories: 3,157, 3,157, 3,158 eaten (average 3,157.3, shown 3,157) against 3,100, 3,100, 3,120 (3,106.7, shown 3,107):
  // the line says 50 over, not the 51 the unrounded averages give.
  const picker = H.targetPicker([target('2026-11-01', 3100), target('2026-11-03', 3120)]);
  const a = H.againstTarget(H.dailyTotals([entry('2026-11-01', 3157), entry('2026-11-02', 3157), entry('2026-11-03', 3158)], picker)).kcal;
  assert.deepEqual([a.eaten, a.target, a.diff, a.changed], [3157, 3107, 50, true]);
  // Weight: trend 79.81 kg to 79.15947 kg is shown 79.8 to 79.2, so "Down 0.6 kg", not the 0.7 a rounded 0.65 gives.
  assert.deepEqual(H.weightChange(79.81, 79.15947, 'kg'), { start: 79.8, end: 79.2, change: -0.6, text: 'Down 0.6 kg' });
  assert.deepEqual(H.weightChange(80, 80.02, 'kg').text, 'Steady');
  assert.deepEqual(H.weightChange(80, 79.15947, 'lb'), { start: 176.4, end: 174.5, change: -1.9, text: 'Down 1.9 lb' });
  assert.equal(H.weightChange(79, 80, 'kg').text, 'Up 1 kg');
});

test('Keto and Lower carb: carbs are a limit, "under your limit"', () => {
  const picker = H.targetPicker([target('2026-11-01', 2000, { protein: 150, carbs: 50, fat: 150, style: 'keto' })]);
  const a = H.againstTarget(H.dailyTotals([entry('2026-11-02', 1900, 150, 32, 140)], picker));
  assert.deepEqual([a.carbs.diff, a.carbs.limit, a.protein.limit], [-18, true, false]);
  assert.equal(H.diffText(a.carbs.diff, 'g', a.carbs.limit), '18 g under your limit');
  assert.equal(H.diffText(5, 'g', true), '5 g over your limit');
  assert.equal(H.diffText(0, 'g', true), 'At your limit');
  const mixed = H.targetPicker([target('2026-11-01', 2000), target('2026-11-03', 2000, { carbs: 50, style: 'keto' })]);
  assert.equal(H.againstTarget(H.dailyTotals([entry('2026-11-02', 1900, 150, 200), entry('2026-11-04', 1900, 150, 40)], mixed)).carbs.limit, false, 'a limit only when every counted day had one');
});

// ---------- the read (a stand-in IndexedDB) ----------
// exists: the database is there; listed: what indexedDB.databases() gives (undefined: no such method; an Error: it fails);
// delayMs: the open lands this late; versionchange: another tab asks for a new version as the open lands; txThrows: the
// transaction cannot start; openFails: a database that exists fails to open (onerror, no upgrade); listHangs: the list of
// databases never answers.
function fakeIdb({ exists = true, stores = {}, failTx = false, missingStore = false, listed, delayMs = 0, versionchange = false, txThrows = false, openFails = false, listHangs = false } = {}) {
  const log = { aborted: false, closed: 0, modes: [], opened: [], closedOnVersionchange: null };
  const later = fn => setTimeout(fn, 0);
  const idb = {
    open(name, version) {
      log.opened.push([name, version]);
      const request = {};
      setTimeout(() => {
        if (openFails) { request.error = new DOMException('The open failed.', 'UnknownError'); request.onerror?.({ preventDefault() {} }); return; }
        if (!exists) {
          request.transaction = { abort: () => { log.aborted = true; } };
          request.onupgradeneeded?.({ oldVersion: 0 });
          if (log.aborted) { request.error = new Error('AbortError'); request.onerror?.({ preventDefault() {} }); return; }
        }
        request.result = {
          objectStoreNames: { contains: store => !(missingStore && store === 'targets') && ['entries', 'targets', 'measurements'].includes(store) },
          close: () => { log.closed++; },
          transaction(names, mode) {
            if (txThrows) throw new DOMException('The connection is closing.', 'InvalidStateError');
            log.modes.push(mode);
            const tx = { objectStore: store => ({ getAll() { const r = {}; later(() => { r.result = stores[store] ?? []; r.onsuccess?.(); }); return r; } }) };
            later(() => later(() => (failTx ? (tx.error = new Error('read failed'), tx.onerror?.()) : tx.oncomplete?.())));
            return tx;
          },
        };
        request.onsuccess?.();
        if (versionchange) { const before = log.closed; request.result.onversionchange?.(); log.closedOnVersionchange = log.closed - before; }
      }, delayMs);
      return request;
    },
  };
  if (listed !== undefined) idb.databases = () => (listed instanceof Error ? Promise.reject(listed) : Promise.resolve(listed));
  if (listHangs) idb.databases = () => new Promise(() => {});
  return { idb, log };
}

const asyncTests = [];
const atest = (name, run) => asyncTests.push([name, run]);
atest('no IndexedDB: an error that says so, never an empty log', async () => {
  await assert.rejects(S.readHistoryLog({ idb: null }), error => error.name === 'Unavailable');
});
atest('a food log that does not exist yet is not created: the upgrade is cancelled and the log reads as empty', async () => {
  const { idb, log } = fakeIdb({ exists: false });
  const read = await S.readHistoryLog({ idb });
  assert.equal(read.exists, false);
  assert.deepEqual([read.entries, read.targets, read.water], [[], [], []]);
  assert.equal(log.aborted, true, 'the upgrade was cancelled');
  assert.deepEqual(log.opened, [['workout-optimizer-nutrition', undefined]], 'opened with no version: never an upgrade');
});
atest('a read: read-only, closed after, bad entries and water left out and counted', async () => {
  const good = entry('2026-12-01', 500, 10, 20, 5);
  const { idb, log } = fakeIdb({ stores: {
    entries: [good, { ...entry('2026-12-01', 500), kind: 'nonsense' }, { id: 'x' }],
    targets: [target('2026-11-01', 2000)],
    measurements: [water('2026-12-01', 2000), water('2026-12-02', 0), { id: '2026-12-01:waist', day: '2026-12-01', site: 'waist', unit: 'cm', value: 80, v: 1 },
      D.makeSteps({ day: '2026-12-01', steps: 8000, now: '2026-12-01T10:00:00.000Z' }),
      { id: '2026-12-01:body-fat', day: '2026-12-01', site: 'body-fat', unit: '%', value: 18, method: 'scale', v: 1 }],
  } });
  const read = await S.readHistoryLog({ idb });
  assert.equal(read.exists, true, 'a food log that is there says so');
  assert.deepEqual(read.entries, [good]);
  assert.deepEqual(read.skipped, { entries: 2, water: 1 }, 'the good steps, body-fat and waist records are not counted as bad water');
  assert.equal(read.water.length, 1, 'water only; steps, body fat and the waist are not water');
  assert.equal(read.water[0].site, 'water');
  assert.equal(read.targets.length, 1);
  assert.deepEqual(log.modes, ['readonly'], 'one read-only transaction');
  assert.equal(log.closed, 1, 'the connection is closed after the read');
});
atest('a food log that is there but fails to open is an error, never an empty log', async () => {
  const { idb, log } = fakeIdb({ openFails: true, listed: [{ name: 'workout-optimizer-nutrition', version: 1 }] });
  await assert.rejects(S.readHistoryLog({ idb }), error => error.name === 'UnknownError');
  assert.deepEqual([log.opened.length, log.aborted], [1, false]);
  const unlisted = fakeIdb({ openFails: true });
  await assert.rejects(S.readHistoryLog({ idb: unlisted.idb }), error => error.name === 'UnknownError', 'without the list too');
});
atest('a list of databases that never answers ends in the time limit, with nothing opened', async () => {
  const { idb, log } = fakeIdb({ listHangs: true });
  await assert.rejects(S.readHistoryLog({ idb, timeoutMs: 30 }), error => error.name === 'Timeout');
  await new Promise(resolve => setTimeout(resolve, 50));
  assert.equal(log.opened.length, 0);
});
atest('a failed read is an error, and the connection is closed', async () => {
  const { idb, log } = fakeIdb({ failTx: true });
  await assert.rejects(S.readHistoryLog({ idb }), /read failed/);
  assert.equal(log.closed, 1);
});
atest('another tab asking for a new version closes the connection at once', async () => {
  const { idb, log } = fakeIdb({ versionchange: true });
  await S.readHistoryLog({ idb });
  assert.equal(log.closedOnVersionchange, 1, 'closed when asked, so the other tab is never blocked');
});
atest('an open that lands after the timeout is closed, and nothing is read', async () => {
  const { idb, log } = fakeIdb({ delayMs: 60 });
  await assert.rejects(S.readHistoryLog({ idb, timeoutMs: 10 }), error => error.name === 'Timeout');
  await new Promise(resolve => setTimeout(resolve, 100));
  assert.deepEqual([log.closed, log.modes], [1, []]);
});
atest('a food log without its stores reads as empty, and is closed', async () => {
  const { idb, log } = fakeIdb({ missingStore: true });
  const read = await S.readHistoryLog({ idb });
  assert.deepEqual([read.exists, read.entries, log.closed, log.modes], [false, [], 1, []]);
});
atest('a transaction that cannot start is an error, and the connection is closed', async () => {
  const { idb, log } = fakeIdb({ txThrows: true });
  await assert.rejects(S.readHistoryLog({ idb }), error => error.name === 'InvalidStateError');
  assert.equal(log.closed, 1);
});
atest('where the browser lists its databases, a food log not listed is never opened', async () => {
  const none = fakeIdb({ exists: false, listed: [{ name: 'other', version: 1 }] });
  const read = await S.readHistoryLog({ idb: none.idb });
  assert.deepEqual([read.exists, none.log.opened.length], [false, 0], 'not opened at all');
  const listed = fakeIdb({ listed: [{ name: 'workout-optimizer-nutrition', version: 1 }], stores: { entries: [entry('2026-12-01', 100)] } });
  assert.equal((await S.readHistoryLog({ idb: listed.idb })).entries.length, 1, 'listed: read');
  const failing = fakeIdb({ exists: false, listed: new Error('no list') });
  assert.equal((await S.readHistoryLog({ idb: failing.idb })).exists, false);
  assert.deepEqual([failing.log.opened.length, failing.log.aborted], [1, true], 'the list fails: the cancelled opening is the fallback');
});
atest('a read that never answers gives up with an error', async () => {
  const idb = { open: () => ({}) };
  await assert.rejects(S.readHistoryLog({ idb, timeoutMs: 20 }), error => error.name === 'Timeout');
});

// ---------- speed ----------
test('a year of logging (about 5,000 entries) is worked out quickly', () => {
  const entries = [];
  const picker = H.targetPicker([target('2025-12-01', 2200)]);
  for (let i = 0; i < 365; i++) for (let j = 0; j < 14; j++) entries.push(entry(D.addDays(today, -i), 150 + j, 10.1, 20.2, 5.3));
  const start = process.hrtime.bigint();
  const totals = H.dailyTotals(entries, picker);
  for (const frame of H.frames) {
    const window = H.frameWindow(frame.key, today, totals[0].day);
    H.bucketValues(totals, window);
    H.statistics({ days: totals, window, firstDay: totals[0].day, today, water: [], weighIns: [], unit: 'lb' });
  }
  const ms = Number(process.hrtime.bigint() - start) / 1e6;
  assert.equal(entries.length, 5110);
  assert.equal(totals.length, 365);
  assert.equal(totals[0].kcal, 14 * 150 + 91, 'each day 150 + 151 + ... + 163 = 2,191');
  assert.ok(ms < 300, `${ms.toFixed(1)} ms`);
});

// ---------- read-only and offline ----------
test('History never writes the food log, and loads its files offline', () => {
  const source = fs.readFileSync(process.env.NH_MODULE || path.join(root, 'nutrition-history.js'), 'utf8');
  assert.ok(!/indexedDB|readwrite|\.put\(|\.add\(|\.delete\(|\.clear\(|deleteDatabase/.test(source), 'nutrition-history.js touches no storage');
  const reader = Sraw.readHistoryLog.toString();
  assert.ok(/'readonly'/.test(reader) && !/readwrite|\.put\(|\.add\(|\.delete\(|\.clear\(|deleteDatabase|createObjectStore|\bopen\(\)|\brun\(/.test(reader), 'readHistoryLog: one read-only transaction of its own, no write, never open() or run()');
  assert.ok(/idb\.open\(name\)/.test(reader), 'opened with no version');
  // Since 2026-12-09 the Nutrition section is progress-nutrition.js (history-page.js is the Workout section's list). The
  // Body section on the same page writes weigh-ins, measurements and its settings, as it did on the Nutrition tab; the
  // Nutrition section still only reads.
  const page = fs.readFileSync(path.join(root, 'progress-nutrition.js'), 'utf8');
  assert.deepEqual([...new Set(page.match(/nutritionStorage\??\.\w+/g).map(call => call.replace('?', '')))], ['nutritionStorage.readHistoryLog'], 'progress-nutrition.js calls only the read');
  assert.ok(!/saveBodyweight|removeBodyweight|localStorage\.setItem/.test(page), 'progress-nutrition.js writes nothing');
  assert.ok(!/nutritionStorage|saveBodyweight|removeBodyweight|localStorage\.setItem/.test(fs.readFileSync(path.join(root, 'history-page.js'), 'utf8')), 'history-page.js writes nothing');
  const html = fs.readFileSync(path.join(root, 'history.html'), 'utf8');
  const order = ['chart.js', 'nutrition-data.js', 'nutrition-storage.js', 'nutrition-history.js', 'history-page.js', 'progress-nutrition.js'].map(file => html.indexOf(`src="${file}"`));
  assert.ok(order.every((at, i) => at > 0 && (i === 0 || at > order[i - 1])), 'scripts in order: ' + order);
  const shell = fs.readFileSync(path.join(root, 'service-worker.js'), 'utf8');
  for (const file of ['nutrition-history.js', 'nutrition-data.js', 'nutrition-storage.js', 'chart.js']) assert.ok(shell.includes(`'${file}'`), file + ' is saved for offline');
});

// ---------- run ----------
// A test that never finishes (a hung read) would let Node exit quietly: that fails the run.
let finished = false;
process.on('exit', () => { if (!finished) { console.error('FAIL: the nutrition history tests did not finish (a read never answered).'); process.exitCode = 1; } });
(async () => {
  let failed = 0;
  const all = tests;
  for (const [name, run] of all) {
    try { run(); } catch (error) { failed++; console.error(`FAIL: ${name}\n  ${error.message}`); }
  }
  for (const [name, run] of asyncTests) {
    try { await run(); } catch (error) { failed++; console.error(`FAIL: ${name}\n  ${error.message}`); }
  }
  const count = all.length + asyncTests.length;
  if (failed) { console.error(`${failed} of ${count} nutrition history tests failed.`); process.exitCode = 1; }
  else console.log(`PASS: ${count} nutrition history tests (daily totals, time frames, skipped empty days, averages, streak, targets, within target, extremes, water, weight trend, the read, speed).`);
  finished = true;
})();
