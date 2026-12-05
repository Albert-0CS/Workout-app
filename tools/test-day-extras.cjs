// Tests for the Nutrition day screen's water, steps, calendar-strip dots and last weigh-in (2026-12-04, D79 to D92):
// the pure functions in nutrition-data.js. Run: node tools/test-day-extras.cjs (verify-project.cjs runs it too).
const assert = require('node:assert/strict');
const path = require('node:path');
const N = require(path.join(__dirname, '..', 'nutrition-data.js'));

const passed = [];
const test = (name, run) => { run(); passed.push(name); };
const NOW = '2026-12-04T08:00:00.000Z';
const water = (day, value, extra = {}) => ({ id: `${day}:water`, day, site: 'water', unit: 'ml', value, v: 1, createdAt: NOW, updatedAt: NOW, ...extra });
const steps = (day, value, extra = {}) => ({ id: `${day}:steps`, day, site: 'steps', unit: 'steps', value, source: 'manual', v: 1, createdAt: NOW, updatedAt: NOW, ...extra });

// The committed checkMeasurement of 1cf3ed4 (the code a phone may still run), frozen here, as checkTarget was before.
const isAmount = n => typeof n === 'number' && Number.isFinite(n) && n >= 0;
const isTime = value => typeof value === 'string' && Number.isFinite(Date.parse(value));
const oldMethods = ['scale', 'calipers', 'scan', 'estimate'];
function oldCheckMeasurement(m) {
  if (!m || typeof m !== 'object' || Array.isArray(m) || m.v !== 1 || !N.isDay(m.day) || typeof m.site !== 'string' || !/^[a-z-]{1,40}$/.test(m.site)) return false;
  if (m.id !== `${m.day}:${m.site}` || !isAmount(m.value) || m.value <= 0) return false;
  if (![m.createdAt, m.updatedAt].every(at => at === undefined || isTime(at))) return false;
  if (m.site === 'body-fat') return m.unit === '%' && m.value >= 3 && m.value <= 60 && (m.method === undefined || m.method === null || oldMethods.includes(m.method));
  return ['cm', 'in'].includes(m.unit) && m.value <= 1000;
}
// 1cf3ed4's readNutrition, for the measurements and the settings: a bad record is skipped and counted; settings other than
// profile and goal are not looked at.
function oldRead(part) {
  const kept = part.measurements.filter(oldCheckMeasurement);
  const settings = {};
  for (const key of ['profile', 'goal']) if (part.settings?.[key]) settings[key] = part.settings[key];
  return { measurements: kept.map(m => m.id), skipped: part.measurements.length - kept.length, settings };
}

test('the data contract: water and steps records as the lead fixed them are accepted exactly', () => {
  assert.equal(N.checkMeasurement(water('2026-12-04', 1892.7)), true);
  assert.equal(N.checkMeasurement(water('2026-12-04', 20000)), true, '20,000 ml is the most');
  assert.equal(N.checkMeasurement(water('2026-12-04', 0.1)), true);
  assert.equal(N.checkMeasurement(steps('2026-12-04', 8500)), true);
  assert.equal(N.checkMeasurement(steps('2026-12-04', 200000)), true, '200,000 is the most');
  assert.equal(N.checkMeasurement(steps('2026-12-04', 9000, { source: 'health' })), true, "'health' is kept for a native version");
  const bad = [
    ['water over 20,000', water('2026-12-04', 20000.1)], ['water 0', water('2026-12-04', 0)], ['water negative', water('2026-12-04', -5)],
    ['water to 2 decimals', water('2026-12-04', 473.18)], ['water in oz', water('2026-12-04', 16, { unit: 'oz' })], ['water in cm', water('2026-12-04', 16, { unit: 'cm' })],
    ['water id for another day', water('2026-12-04', 500, { id: '2026-12-03:water' })], ['water v2', water('2026-12-04', 500, { v: 2 })],
    ['water as text', water('2026-12-04', '500')], ['water with a bad time', water('2026-12-04', 500, { updatedAt: 'yesterday' })],
    ['steps 0', steps('2026-12-04', 0)], ['steps with a fraction', steps('2026-12-04', 8500.5)], ['steps over 200,000', steps('2026-12-04', 200001)],
    ['steps with no source', steps('2026-12-04', 8500, { source: undefined })], ['steps from somewhere else', steps('2026-12-04', 8500, { source: 'fitbit' })],
    ['steps in ml', steps('2026-12-04', 8500, { unit: 'ml' })], ['steps on a bad day', steps('2026-02-30', 8500)],
  ];
  for (const [name, record] of bad) assert.equal(N.checkMeasurement(record), false, name);
  // Everything that passed before still passes.
  assert.equal(N.checkMeasurement(N.makeMeasurement({ day: '2026-12-04', site: 'waist', value: 84, unit: 'cm', now: NOW })), true);
  assert.equal(N.checkMeasurement(N.makeMeasurement({ day: '2026-12-04', site: 'body-fat', value: 18, unit: '%', method: 'scale', now: NOW })), true);
  assert.equal(N.checkMeasurement(N.makeMeasurement({ day: '2026-12-04', site: 'waist', value: 1001, unit: 'cm', now: NOW })), false);
});

test('an older copy of the app (1cf3ed4) counts water and steps as unreadable and keeps everything else', () => {
  const file = { measurements: [water('2026-12-04', 1500), steps('2026-12-04', 8200), N.makeMeasurement({ day: '2026-12-04', site: 'waist', value: 84, unit: 'cm', now: NOW }),
    N.makeMeasurement({ day: '2026-12-04', site: 'body-fat', value: 18, unit: '%', method: 'scale', now: NOW })],
  settings: { goal: N.makeGoal({ weight: 78, unit: 'kg', setOn: '2026-12-02', startTrendKg: 82 }), waterGoal: { ml: 2500 }, stepGoal: { steps: 9000 } } };
  const old = oldRead(file);
  assert.deepEqual(old.measurements, ['2026-12-04:waist', '2026-12-04:body-fat'], 'the old code keeps the waist and the body fat');
  assert.equal(old.skipped, 2, 'and counts the water and the steps as two records it could not read');
  assert.deepEqual(Object.keys(old.settings), ['goal'], 'it ignores the water and step goals without counting them');
  // The frozen copy is the committed one: it agrees with today's check on every record that is not water or steps.
  for (const m of file.measurements.slice(2)) assert.equal(oldCheckMeasurement(m), N.checkMeasurement(m));
  // The new code reads the whole file, and a restore here later adds exactly the water and steps.
  const read = N.readNutrition(file);
  assert.equal(read.total, 0);
  assert.deepEqual(read.data.settings, { profile: null, goal: file.settings.goal, waterGoal: { ml: 2500 }, stepGoal: { steps: 9000 } });
  const plan = N.mergePlan({ foods: [], meals: [], entries: [], targets: [], measurements: ['2026-12-04:waist', '2026-12-04:body-fat'], deleted: [], settings: { goal: true } }, read.data);
  assert.deepEqual(plan.measurements.map(m => m.id), ['2026-12-04:water', '2026-12-04:steps']);
  assert.deepEqual([plan.counts.measurements, plan.counts.water, plan.counts.steps, plan.counts.settings], [2, 1, 1, 2]);
  assert.deepEqual(Object.keys(plan.settings), ['waterGoal', 'stepGoal'], 'the goals, since this browser has none');
});

test('units: water follows the app unit; 64 fl oz is 1,892.7 ml; the quick-add button', () => {
  assert.equal(N.waterUnit('lb'), 'oz');
  assert.equal(N.waterUnit('kg'), 'ml');
  assert.equal(N.mlFrom(64, 'oz'), 1892.7);
  assert.equal(N.extraSettings.waterGoalMl, N.mlFrom(64, 'oz'), 'the default goal is half a US gallon');
  assert.equal(N.mlFrom(16, 'oz'), 473.2, '16 fl oz is saved as 473.2 ml');
  assert.equal(N.mlFrom(250, 'ml'), 250);
  assert.deepEqual(N.waterQuick('kg'), { ml: 500, text: '+500 ml', spoken: '500 ml' });
  assert.deepEqual(N.waterQuick('lb'), { ml: 473.2, text: '+16 oz', spoken: '16 fluid ounces' });
  assert.equal(N.waterText(1892.7, 'oz'), '64 oz');
  assert.equal(N.waterText(1892.7, 'ml'), '1,893 ml');
  assert.equal(N.waterText(500, 'oz'), '16.9 oz');
  assert.equal(N.waterText(0, 'oz'), '0 oz');
});

test('adding water: the day total, rounded to 0.1 ml, never over 20,000 ml; 0 is no record', () => {
  const first = N.addWater(null, 500, { day: '2026-12-04', now: NOW });
  assert.deepEqual(first.record, water('2026-12-04', 500, { adds: [500] }), 'the add is kept in the list (D100)');
  const second = N.addWater(first.record, 473.2, { day: '2026-12-04', now: '2026-12-04T09:00:00.000Z' });
  assert.equal(second.record.value, 973.2);
  assert.equal(second.record.createdAt, NOW, 'keeps when the day was first logged');
  assert.equal(second.record.updatedAt, '2026-12-04T09:00:00.000Z');
  assert.equal(N.addWater(water('2026-12-04', 0.1), 0.2, { day: '2026-12-04', now: NOW }).record.value, 0.3, 'no float noise');
  assert.equal(N.addWater(water('2026-12-04', 19600), 400, { day: '2026-12-04', now: NOW }).record.value, 20000);
  assert.equal(N.addWater(water('2026-12-04', 19999.9), 0.14, { day: '2026-12-04', now: NOW }).record.value, 20000, 'the total is rounded before the limit is checked');
  assert.equal(N.addWater(water('2026-12-04', 25000), 500, { day: '2026-12-04', now: NOW }).record.value, 500, 'a record that fails its check is not added to');
  assert.match(N.addWater(water('2026-12-04', 19600), 500, { day: '2026-12-04', now: NOW }).error, /more than 20,000 ml in one day/);
  assert.equal(N.makeWater({ day: '2026-12-04', ml: 0, now: NOW }), null, 'a day with no water has no record');
  assert.equal(N.makeSteps({ day: '2026-12-04', steps: 0, now: NOW }), null);
  assert.deepEqual(N.makeSteps({ day: '2026-12-04', steps: 8500, now: NOW }), steps('2026-12-04', 8500));
  assert.ok(N.checkMeasurement(N.makeWater({ day: '2026-12-04', ml: N.mlFrom(12.5, 'oz'), now: NOW })), 'what the app makes always passes its check');
});

// ---------- D100 (2026-12-05, your direction): Undo takes back the most recent add ----------
const add = (record, ml, at = NOW) => N.addWater(record, ml, { day: '2026-12-04', now: at }).record;
const undo = (record, at = NOW) => N.undoLastWater(record, { day: '2026-12-04', now: at });

test('D100: Undo takes back the most recent add, then the one before; never under 0; the list holds the last 10', () => {
  let r = add(add(add(null, 500), 473.2), 250);
  assert.deepEqual([r.value, r.adds, N.lastWaterAdd(r)], [1223.2, [500, 473.2, 250], 250]);
  let u = undo(r, '2026-12-04T10:00:00.000Z');
  assert.deepEqual([u.ml, u.record.value, u.record.adds, u.record.createdAt, u.record.updatedAt], [250, 973.2, [500, 473.2], NOW, '2026-12-04T10:00:00.000Z'], 'one tap, one add');
  u = undo(u.record);
  assert.deepEqual([u.ml, u.record.value, u.record.adds], [473.2, 500, [500]], 'a second tap: the add before');
  u = undo(u.record);
  assert.deepEqual([u.ml, u.record], [500, null], 'back to 0: no record, as a day with no water');
  assert.match(undo(null).error, /no water to take back/);
  // A record from before 2026-12-05 (no list): its first add starts the list; Undo never goes past it.
  r = add(water('2026-12-04', 1000), 500);
  assert.deepEqual([r.value, r.adds], [1500, [500]]);
  u = undo(r);
  assert.deepEqual([u.record.value, u.record.adds, 'adds' in u.record], [1000, undefined, false], 'the old total stays, with no list');
  assert.match(undo(u.record).error, /no add to take back/);
  // 12 adds: the last 10 are kept, so 10 Undos, then none.
  r = null;
  for (let i = 1; i <= 12; i++) r = add(r, 100 * i);
  assert.deepEqual([r.value, r.adds.length, r.adds[0]], [7800, 10, 300]);
  for (let i = 0; i < 10; i++) r = undo(r).record;
  assert.deepEqual([r.value, 'adds' in r, N.lastWaterAdd(r)], [300, false, null], 'the two oldest adds stay in the total');
  // What the app makes always passes its check.
  assert.ok(N.checkMeasurement(add(add(null, 369.7), 473.2)));
});

test('D100: a total set by hand clears the list, so Undo never takes an earlier add off it', () => {
  const r = add(add(null, 500), 500);
  const hand = N.makeWater({ day: '2026-12-04', ml: 800, now: NOW, before: r });
  assert.deepEqual([hand.value, 'adds' in hand, N.lastWaterAdd(hand)], [800, false, null]);
  assert.match(undo(hand).error, /total was typed/);
  // The message's Undo after one add (takeWaterAdd) is refused the same way.
  assert.match(N.takeWaterAdd(hand, 500, { day: '2026-12-04', now: NOW }).error, /the day's total was typed/);
  // An add after the hand total starts a new list: only that add can be taken back.
  const after = add(hand, 250);
  assert.deepEqual([after.value, after.adds, undo(after).record.value, undo(after).record.adds], [1050, [250], 800, undefined]);
  // The message's Undo takes out its own add, wherever it is, so an add since (Home, another window) stays.
  const two = add(add(null, 500), 250);
  const took = N.takeWaterAdd(two, 500, { day: '2026-12-04', now: NOW }).record;
  assert.deepEqual([took.value, took.adds], [250, [250]]);
  assert.match(N.takeWaterAdd(null, 500, { day: '2026-12-04', now: NOW }).error, /cleared since/);
});

test('D100 (review S1): a list this version can\'t use never hides the day: the total shows, Undo is off, the next add writes a fresh list', () => {
  assert.equal(N.checkMeasurement(water('2026-12-04', 1000)), true, 'no list: as before');
  assert.deepEqual(N.waterAdds(water('2026-12-04', 1000, { adds: [500, 500] })), [500, 500], 'adds up to the total exactly');
  const bad = [[], [0], [-5], [500.05], ['500'], [600, 500], Array(11).fill(10), 'many', { 0: 500 }, [NaN], [250, { ml: 250, at: NOW }]];
  for (const adds of bad) {
    const r = water('2026-12-04', 1000, { adds });
    assert.equal(N.checkMeasurement(r), true, `still read: ${JSON.stringify(adds)}`);
    assert.deepEqual([N.waterAdds(r), N.lastWaterAdd(r), N.waterSummary(r, null, 'kg').ml, N.checkWater(r)], [[], null, 1000, false], JSON.stringify(adds));
    assert.match(undo(r).error, /no add to take back/);
    assert.deepEqual(add(r, 250).adds, [250], 'the next add writes a fresh list over it');
    assert.equal(add(r, 250).value, 1250);
  }
  // A file's water with a list this version can't use: the day is kept, the list dropped; a good one restores whole.
  const read = N.readNutrition({ measurements: [water('2026-12-04', 1000, { adds: [500] }), water('2026-12-05', 1000, { adds: [1500] })] });
  assert.deepEqual([read.data.measurements.map(m => [m.id, m.value, m.adds ?? null]), read.skipped.measurements], [[['2026-12-04:water', 1000, [500]], ['2026-12-05:water', 1000, null]], 0]);
  // An older backup (no lists) restores unchanged.
  const old = N.readNutrition({ measurements: [water('2026-12-04', 1000)] });
  assert.deepEqual([old.data.measurements, old.skipped.measurements], [[water('2026-12-04', 1000)], 0]);
  // Undo never goes under 0: a usable list never adds up to more than the total (amounts are in tenths of a ml).
  assert.deepEqual(N.waterAdds(water('2026-12-04', 499.9, { adds: [500] })), []);
  assert.equal(undo(water('2026-12-04', 500, { adds: [500] })).record, null);
  // A record that fails its check gives no list either (review S7, 3).
  assert.deepEqual([N.waterAdds(water('2026-12-04', 25000, { adds: [500] })), N.lastWaterAdd(water('2026-12-04', 25000, { adds: [500] }))], [[], null]);
});

test('D100 (review S2 and S7): an add of 0 or less is refused; the listed add is rounded; the message\'s Undo takes the last match only', () => {
  for (const ml of [0, 0.04, -100, NaN]) assert.match(N.addWater(water('2026-12-04', 500, { adds: [500] }), ml, { day: '2026-12-04', now: NOW }).error, /above 0/, String(ml));
  const r = add(null, 333.33);
  assert.deepEqual([r.value, r.adds, N.checkWater(r)], [333.3, [333.3], true], 'the list holds the amount as added to the total');
  // +500, +250, +500: the message's Undo of a 500 takes out the last 500 only, so the order left is right.
  const three = add(add(add(null, 500), 250), 500);
  const took = N.takeWaterAdd(three, 500, { day: '2026-12-04', now: NOW }).record;
  assert.deepEqual([took.value, took.adds], [750, [500, 250]]);
  const two = add(add(null, 500), 500);
  assert.deepEqual(N.takeWaterAdd(two, 500, { day: '2026-12-04', now: NOW }).record.adds, [500], 'one of two equal adds, not both');
  assert.match(N.takeWaterAdd(N.makeWater({ day: '2026-12-04', ml: 800, now: NOW }), 500, { day: '2026-12-04', now: NOW }).error, /no longer be taken off: the day's total was typed, or the add was already taken back/);
  // checkWater: what storage refuses to put (S2).
  assert.equal(N.checkWater(water('2026-12-04', 500, { adds: [500, 0] })), false);
  assert.equal(N.checkWater(water('2026-12-04', 500)), true);
});

test('D100: main\'s code (2dcf8ed, frozen) reads a new water record and keeps it; its next add or total drops the list safely', () => {
  // main's water rules: the check, makeWater and addWater, frozen here.
  const round1 = n => Math.round(Number(Number(n * 10).toPrecision(12))) / 10;
  const oldCheck = m => m.unit === 'ml' && m.value <= 20000 && round1(m.value) === m.value;
  const oldMake = ({ day, ml, now, before = null }) => (round1(ml) > 0 ? { id: `${day}:water`, day, site: 'water', unit: 'ml', value: round1(ml), v: 1, createdAt: before?.createdAt ?? now, updatedAt: now } : null);
  const oldAdd = (before, ml, { day, now }) => ({ record: oldMake({ day, ml: round1((before && oldCheck(before) ? before.value : 0) + ml), now, before }) });
  const fresh = add(add(null, 500), 250);
  assert.equal(oldCheck(fresh), true, 'main reads it (and its backup keeps it, list and all)');
  const oldAdded = oldAdd(fresh, 500, { day: '2026-12-04', now: NOW }).record;
  assert.deepEqual([oldAdded.value, 'adds' in oldAdded], [1250, false], 'main\'s add keeps the total right and drops the list');
  assert.equal(N.checkMeasurement(oldAdded), true);
  assert.match(undo(oldAdded).error, /no add to take back/, 'so this code never takes an add off a total main changed');
});

test('typing water: a decimal comma works; a thousands mark is refused; 0 only for a day\'s total', () => {
  assert.deepEqual(N.readWater('12,5', 'oz'), { ml: 369.7 });
  assert.deepEqual(N.readWater('250', 'ml'), { ml: 250 });
  assert.deepEqual(N.readWater(' 330 ', 'ml'), { ml: 330 });
  assert.match(N.readWater('1,500', 'ml').error, /without a comma/);
  assert.match(N.readWater('1.500', 'ml').error, /without a point/);
  assert.match(N.readWater('', 'ml').error, /Type an amount/);
  assert.match(N.readWater('', 'ml', { zero: true }).error, /or 0 to clear/);
  assert.match(N.readWater('0', 'ml').error, /above 0/);
  assert.deepEqual(N.readWater('0', 'ml', { zero: true }), { ml: 0 });
  assert.match(N.readWater('-5', 'ml').error, /Type a number/);
  assert.match(N.readWater('two', 'ml').error, /Type a number/);
  assert.match(N.readWater('20001', 'ml').error, /more than 20,000 ml/);
  assert.match(N.readWater('700', 'oz').error, /more than 676.2 oz in a day/, 'the most said is one that is allowed');
  assert.match(N.readWater('676.3', 'oz').error, /more than 676.2 oz/, '676.3 oz is 20,000.4 ml');
  assert.deepEqual(N.readWater('676.2', 'oz'), { ml: 19997.6 });
  // Ounces can't hold a thousands mark (a day is at most 676.2), so these are decimals (optional 6).
  assert.deepEqual(N.readWater('33.814', 'oz'), { ml: 1000 });
  assert.deepEqual(N.readWater('0.125', 'oz'), { ml: 3.7 });
  assert.deepEqual(N.readWater('33,814', 'oz'), { ml: 1000 }, 'with a decimal comma too');
  assert.match(N.readWater('1.500', 'ml').error, /without a point/, 'ml still refuses a thousands mark');
});

test('typing steps: whole numbers, a thousands mark read as thousands (D87), at most 200,000', () => {
  for (const text of ['8500', '8,500', '8.500', '8 500', '8 500']) assert.deepEqual(N.readSteps(text), { steps: 8500 }, text);
  assert.deepEqual(N.readSteps('12,345'), { steps: 12345 });
  assert.deepEqual(N.readSteps('200,000'), { steps: 200000 });
  assert.deepEqual(N.readSteps('0'), { steps: 0 });
  assert.match(N.readSteps('200001').error, /more than 200,000/);
  assert.match(N.readSteps('12.5').error, /whole number/);
  assert.match(N.readSteps('85,00').error, /whole number/);
  assert.match(N.readSteps('').error, /or 0 to clear/);
  assert.match(N.readSteps('-3').error, /whole number/);
});

test('goals: defaults 64 fl oz and 8,000 steps (D101); typed goals within their ranges; a bad saved goal is the default', () => {
  assert.equal(N.waterGoalOf(null), 1892.7);
  assert.equal(N.stepGoalOf(null), 8000);
  assert.equal(N.waterGoalOf({ ml: 2500 }), 2500);
  assert.equal(N.stepGoalOf({ steps: 10000 }), 10000);
  for (const bad of [{ ml: 100 }, { ml: 10001 }, { ml: '2500' }, [2500], 2500]) assert.equal(N.waterGoalOf(bad), 1892.7, JSON.stringify(bad));
  for (const bad of [{ steps: 999 }, { steps: 100001 }, { steps: 7000.5 }, { steps: '7000' }]) assert.equal(N.stepGoalOf(bad), 8000, JSON.stringify(bad));
  assert.deepEqual(N.readWaterGoal('80', 'oz'), { goal: { ml: 2365.9 } });
  assert.deepEqual(N.readWaterGoal('2000', 'ml'), { goal: { ml: 2000 } });
  assert.match(N.readWaterGoal('100', 'ml').error, /between 250 ml and 10,000 ml/);
  assert.match(N.readWaterGoal('5', 'oz').error, /between 8.5 oz and 338.1 oz/);
  assert.deepEqual(N.readStepGoal('10,000'), { goal: { steps: 10000 } });
  assert.match(N.readStepGoal('500').error, /at least 1,000/);
  assert.match(N.readStepGoal('100001').error, /more than 100,000/);
  assert.match(N.readStepGoal('').error, /like 8000/);
  assert.ok(N.checkWaterGoal(N.readWaterGoal('64', 'oz').goal) && N.checkStepGoal(N.readStepGoal('7000').goal), 'what the sheet saves passes the file check');
});

test('D101: the default step goal is 8,000, and 10,000 while today\'s targets are to lose weight; a saved goal always wins', () => {
  const target = goal => ({ from: '2026-12-01', v: 1, kcal: 2000, protein: 150, carbs: 200, fat: 60, inputs: { goal } });
  assert.deepEqual(['lose', 'hold', 'gain'].map(g => N.stepGoalOf(null, target(g))), [10000, 8000, 8000]);
  assert.equal(N.stepGoalOf(null, null), 8000, 'no targets');
  assert.equal(N.stepGoalOf(null, { ...target('lose'), inputs: null }), 8000, 'targets typed by hand say no goal');
  assert.equal(N.stepGoalOf(null, { from: '2026-12-01', v: 1, off: true }), 8000, 'targets turned off');
  assert.equal(N.stepGoalOf({ steps: 6000 }, target('lose')), 6000, 'a saved goal is never replaced, on a cut too');
  assert.equal(N.stepGoalOf({ steps: 999 }, target('lose')), 10000, 'a bad saved goal is no goal');
  assert.equal(N.stepsSummary(null, null, target('lose')).label, 'Steps 0 of 10,000, 0 %');
  assert.equal(N.stepGoalNote(null, null), '8,000 unless you change it, or 10,000 while your targets were worked out with Lose. It applies to every day.');
  assert.equal(N.stepGoalNote(null, target('lose')), '10,000 while your targets were worked out with Lose, unless you change it; 8,000 otherwise. It applies to every day.');
  assert.equal(N.stepGoalNote({ steps: 9000 }, target('lose')), 'You set 9,000. It applies to every day.');
});

test('goal progress: the circle fills to the share, at most full; the percent can pass 100; done at the goal', () => {
  assert.deepEqual(N.goalProgress(0, 7000), { fill: 0, percent: 0, done: false });
  assert.deepEqual(N.goalProgress(3500, 7000), { fill: 50, percent: 50, done: false });
  assert.deepEqual(N.goalProgress(6999, 7000), { fill: 100, percent: 99, done: false }, '99.99 % fills to 100.0 but says 99 and is not done');
  assert.deepEqual(N.goalProgress(7000, 7000), { fill: 100, percent: 100, done: true });
  assert.deepEqual(N.goalProgress(10500, 7000), { fill: 100, percent: 150, done: true });
  assert.deepEqual(N.goalProgress(1200, 1892.7), { fill: 63.4, percent: 63, done: false });
  assert.deepEqual(N.goalProgress(1182.9, 2365.9), { fill: 50, percent: 50, done: false }, '40 of 80 fl oz reads 50 %, not 49 %');
  assert.deepEqual(N.goalProgress(6950, 7000), { fill: 99.3, percent: 99, done: false });
  assert.equal(N.goalProgress(7040, 7000).percent, 100, 'past the goal the percent rounds down (100.57 is 100, not 101)');
  assert.equal(N.ringText(1046), '999%+', 'never wider than the ring');
  assert.equal(N.ringText(999), '999%');
  assert.equal(N.ringText(0), '0%');
});

test('the cards\' words and screen-reader text: in the app\'s unit, and never counted in the day\'s calories', () => {
  const kg = N.waterSummary(water('2026-12-04', 1200), null, 'kg');
  assert.deepEqual([kg.text, kg.goalText, kg.unit, kg.label], ['1,200', '1,893', 'ml', 'Water 1,200 of 1,893 ml, 63 %']);
  const lb = N.waterSummary(water('2026-12-04', 1892.7), null, 'lb');
  assert.deepEqual([lb.text, lb.goalText, lb.unit, lb.label], ['64', '64', 'oz', 'Water 64 of 64 fluid ounces, 100 %, goal reached']);
  assert.equal(N.waterSummary(null, { ml: 2000 }, 'kg').label, 'Water 0 of 2,000 ml, 0 %');
  assert.equal(N.waterSummary(water('2026-12-04', 25000), null, 'kg').ml, 0, 'a record that fails its check is no water');
  assert.equal(N.stepsSummary(steps('2026-12-04', 8500.5), null).steps, 0, 'a steps record that fails its check is no steps');
  assert.equal(N.stepsSummary(steps('2026-12-04', 8500, { source: 'fitbit' }), null).label, 'Steps 0 of 8,000, 0 %');
  const s = N.stepsSummary(steps('2026-12-04', 8200), { steps: 10000 });
  assert.deepEqual([s.text, s.goalText, s.label, s.source], ['8,200', '10,000', 'Steps 8,200 of 10,000, 82 %', 'manual']);
  assert.equal(N.stepsSummary(null, null).label, 'Steps 0 of 8,000, 0 %');
  // Water is not food: the day's totals ignore it whatever is passed.
  assert.deepEqual(N.daySummary([], null).kcal.text, '0');
});

test('D88: a Health count and a hand entry are one record; the larger is kept, with its source', () => {
  const day = '2026-12-04';
  assert.equal(N.mergeSteps(null, 0, { day, now: NOW }), null);
  assert.deepEqual(N.mergeSteps(null, 6000, { day, now: NOW }), steps(day, 6000, { source: 'health' }), 'Health fills an empty day');
  assert.deepEqual(N.mergeSteps(steps(day, 9000), 6000, { day, now: NOW }), steps(day, 9000), 'a larger hand entry stays (a walk without the phone)');
  const replaced = N.mergeSteps(steps(day, 4000), 6000, { day, now: '2026-12-04T20:00:00.000Z' });
  assert.deepEqual([replaced.value, replaced.source, replaced.createdAt], [6000, 'health', NOW], 'a larger Health count replaces a smaller hand entry');
  assert.deepEqual(N.mergeSteps(steps(day, 6000, { source: 'health' }), 5000, { day, now: NOW }).value, 6000, 'a lower Health read never lowers the day');
  assert.deepEqual(N.mergeSteps(steps(day, 4000), 250000, { day, now: NOW }).value, 4000, 'an impossible Health count is ignored');
  assert.deepEqual(N.mergeSteps(steps(day, 6000), 6000, { day, now: NOW }), steps(day, 6000), 'a Health count equal to the hand entry leaves it as typed');
});

test('the strip: the month of the day shown up to the last day you can open; dots only on days with food', () => {
  // In a month's first week the strip leads in with the 7 days before the 1st, so yesterday is always on it.
  assert.deepEqual(N.stripRange('2026-12-04', '2026-12-04'), { first: '2026-12-01', from: '2026-11-24', last: '2026-12-04', monthEnd: '2026-12-31' });
  assert.deepEqual(N.stripRange('2026-12-01', '2026-12-01'), { first: '2026-12-01', from: '2026-11-24', last: '2026-12-01', monthEnd: '2026-12-31' }, 'on the 1st, yesterday (the 30th) is on the strip');
  assert.deepEqual(N.stripRange('2026-12-07', '2026-12-20'), { first: '2026-12-01', from: '2026-11-24', last: '2026-12-20', monthEnd: '2026-12-31' });
  assert.deepEqual(N.stripRange('2026-12-08', '2026-12-20'), { first: '2026-12-01', from: '2026-12-01', last: '2026-12-20', monthEnd: '2026-12-31' }, 'from the 8th, no lead-in');
  assert.deepEqual(N.stripRange('2026-11-10', '2026-12-04'), { first: '2026-11-01', from: '2026-11-01', last: '2026-11-30', monthEnd: '2026-11-30' });
  assert.deepEqual(N.stripRange('2028-02-10', '2028-12-04'), { first: '2028-02-01', from: '2028-02-01', last: '2028-02-29', monthEnd: '2028-02-29' }, 'a leap year');
  assert.deepEqual(N.stripRange('2027-01-02', '2027-01-02').from, '2026-12-25', 'across a year');
  const entry = (day, id) => N.makeQuickEntry({ values: { name: 'Lunch', kcal: 500, protein: 20, carbs: 50, fat: 10 }, day, slot: 'lunch', id, now: NOW });
  const entries = [entry('2026-12-03', 'a'), entry('2026-12-01', 'b'), entry('2026-12-03', 'c'), { ...entry('2026-12-02', 'd'), kcal: -5 }];
  assert.deepEqual(N.foodDots(entries), ['2026-12-01', '2026-12-03'], 'each day once, in order; an entry that fails its check gives no dot');
  assert.deepEqual(N.foodDots([water('2026-12-02', 500), steps('2026-12-02', 8000)]), [], 'water and steps never give a dot');
  assert.deepEqual(N.foodDots(null), []);
});

test('the last weigh-in: on or before the day shown, in the app\'s unit, or none', () => {
  const weighIns = [{ date: '2026-11-20', weight: 80, unit: 'kg' }, { date: '2026-12-01', weight: 182.4, unit: 'lb' }, { date: '2026-12-06', weight: 81, unit: 'kg' }];
  assert.deepEqual(N.lastWeighIn(weighIns, '2026-12-04', 'lb'), { day: '2026-12-01', weight: 182.4, unit: 'lb', text: '182.4 lb' });
  assert.deepEqual(N.lastWeighIn(weighIns, '2026-12-04', 'kg'), { day: '2026-12-01', weight: 82.7, unit: 'kg', text: '82.7 kg' });
  assert.deepEqual(N.lastWeighIn(weighIns, '2026-12-01', 'kg').day, '2026-12-01', 'the day itself counts');
  assert.deepEqual(N.lastWeighIn(weighIns, '2026-11-30', 'lb'), { day: '2026-11-20', weight: 176.4, unit: 'lb', text: '176.4 lb' });
  assert.equal(N.lastWeighIn(weighIns, '2026-11-19', 'lb'), null, 'none before');
  assert.equal(N.lastWeighIn([], '2026-12-04', 'lb'), null);
  assert.equal(N.lastWeighIn([{ date: 'soon', weight: 80, unit: 'kg' }], '2026-12-04', 'lb'), null, 'a bad weigh-in is not shown');
});

test('Home\'s backup reminder counts water and steps saved after the last backup; a cleared day does not', () => {
  const lastExport = '2026-11-10T08:00:00.000Z';
  const now = new Date('2026-12-04T09:00:00.000Z');
  const empty = { foods: [], meals: [], entries: [], measurements: [], deleted: [] };
  assert.equal(N.foodBackupDue({ lastExport, part: empty, now }), null);
  assert.deepEqual(N.foodBackupDue({ lastExport, part: { ...empty, measurements: [water('2026-12-04', 500)] }, now }), { reason: 'old', days: 24 });
  assert.deepEqual(N.foodBackupDue({ lastExport, part: { ...empty, measurements: [steps('2026-12-04', 8000)] }, now }), { reason: 'old', days: 24 });
  assert.deepEqual(N.foodBackupDue({ part: { ...empty, measurements: [water('2026-12-04', 500)] }, now }), { reason: 'never' }, 'water alone and no backup on record');
  assert.equal(N.foodBackupDue({ lastExport, part: { ...empty, measurements: [water('2026-11-01', 500, { updatedAt: '2026-11-01T08:00:00.000Z' })] }, now }), null, 'saved before the backup');
});

test('backup: the goals are checked in a file, taken only when this browser has none, and an older file restores as before', () => {
  const read = N.readNutrition({ settings: { waterGoal: { ml: 50 }, stepGoal: { steps: 'many' } }, measurements: [water('2026-12-04', 25000), steps('2026-12-04', 8000)] });
  assert.deepEqual([read.data.settings.waterGoal, read.data.settings.stepGoal, read.skipped.settings, read.skipped.measurements], [undefined, undefined, 2, 1]);
  const plan = N.mergePlan({ foods: [], meals: [], entries: [], targets: [], measurements: [], deleted: [], settings: { waterGoal: true } },
    N.readNutrition({ settings: { waterGoal: { ml: 2500 }, stepGoal: { steps: 9000 } } }).data);
  assert.deepEqual(plan.settings, { stepGoal: { steps: 9000 } }, 'the water goal set here wins');
  // A version 2 file from before (no water, steps or their goals): the same data and counts as the code before.
  const old = N.readNutrition({ measurements: [N.makeMeasurement({ day: '2026-12-02', site: 'waist', value: 84, unit: 'cm', now: NOW })], settings: { goal: null } });
  assert.deepEqual(old.data.settings, { profile: null, goal: null });
  const counts = N.mergePlan({ foods: [], meals: [], entries: [], targets: [], measurements: [], deleted: [], settings: {} }, old.data).counts;
  assert.deepEqual(counts, { foods: 0, meals: 0, entries: 0, targets: 0, measurements: 1, settings: 0, deleted: 0, blocked: 0 });
  // A day cleared here (no record, no tombstone, D9) comes back from an older file: that is what the sheet says.
  const back = N.mergePlan({ foods: [], meals: [], entries: [], targets: [], measurements: [], deleted: [], settings: {} },
    N.readNutrition({ measurements: [water('2026-12-04', 750)] }).data);
  assert.deepEqual(back.measurements.map(m => m.id), ['2026-12-04:water']);
  // A day still here is never overwritten by the file's total.
  const kept = N.mergePlan({ foods: [], meals: [], entries: [], targets: [], measurements: ['2026-12-04:water'], deleted: [], settings: {} },
    N.readNutrition({ measurements: [water('2026-12-04', 750)] }).data);
  assert.deepEqual(kept.measurements, []);
});

test('M2 (review 2026-12-04): the percent and "reached" follow the numbers shown, not the stored tenths of a ml', () => {
  // Each add is stored to 0.1 ml; glasses that add up to the goal in ounces land a few tenths under it in ml.
  const sum = ozs => ozs.reduce((rec, oz) => N.addWater(rec, N.mlFrom(oz, 'oz'), { day: '2026-12-04', now: NOW }).record, null);
  const rows = [
    [[10, 10, 10, 10, 10, 10, 4], null, 1892.5, '64 / 64'],
    [[10, 10, 44], null, 1892.6, '64 / 64'],
    [[6, 6, 6, 6, 6, 6, 6, 6, 6, 10], null, 1892.3, '64 / 64'],
    [[10, 10, 10, 10, 10, 10], { ml: N.mlFrom(60, 'oz') }, 1774.2, '60 / 60'],
    [[40, 40], { ml: N.mlFrom(80, 'oz') }, 2365.8, '80 / 80'],
  ];
  for (const [ozs, goal, stored, shown] of rows) {
    const record = sum(ozs);
    const s = N.waterSummary(record, goal, 'lb');
    assert.equal(record.value, stored, ozs.join(' + '));
    assert.deepEqual([`${s.text} / ${s.goalText}`, s.percent, s.done, / goal reached$/.test(s.label)], [shown, 100, true, true], `${ozs.join(' + ')} oz reads ${shown} oz and is the goal reached`);
  }
  // With kg, whole ml: 1,892.5 ml shows 1,893 of 1,893 ml: reached; 1,892.4 shows 1,892: not.
  assert.deepEqual([N.waterSummary(water('2026-12-04', 1892.5), null, 'kg').percent, N.waterSummary(water('2026-12-04', 1892.5), null, 'kg').done], [100, true]);
  assert.deepEqual([N.waterSummary(water('2026-12-04', 1892.4), null, 'kg').percent, N.waterSummary(water('2026-12-04', 1892.4), null, 'kg').done], [99, false]);
  // One tenth of an ounce under, shown as such, is not reached.
  assert.equal(N.waterSummary(water('2026-12-04', N.mlFrom(63.9, 'oz')), null, 'lb').done, false);
});

test('restore counts: two days of water and one of steps are counted apart', () => {
  const read = N.readNutrition({ measurements: [water('2026-12-03', 500), water('2026-12-04', 700), steps('2026-12-04', 8000)] });
  const plan = N.mergePlan({ foods: [], meals: [], entries: [], targets: [], measurements: [], deleted: [], settings: {} }, read.data);
  assert.deepEqual([plan.counts.measurements, plan.counts.water, plan.counts.steps], [3, 2, 1]);
});

console.log(`PASS: water, steps, strip and last weigh-in, ${passed.length} tests.`);
