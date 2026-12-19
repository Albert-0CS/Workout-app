// Tests for Home's previews (home.js, the pure part at its top, 2026-12-09): the Last workout preview's top lift, its
// "vs last time" anchor and its words, and the first-open welcome's rule. Run: node tools/test-home-previews.cjs
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const root = path.join(__dirname, '..');
const H = require(path.join(root, 'home.js'));
const R = require(path.join(root, 'records.js'));

const passed = [];
const test = (name, run) => { run(); passed.push(name); };
const NB = ' ';
const plain = text => text.replace(/ /g, ' ');
const set = (weight, reps, extra = {}) => ({ weight, unit: 'lb', reps, rir: 1, ...extra });
const ex = (exerciseId, sets) => ({ exerciseId, sets });
let n = 0;
const workout = (date, exercises, extra = {}) => ({ id: `w${++n}`, format: 2, date, finishedAt: `${date}T18:00:00.000Z`, exercises, ...extra });
const names = { 'flat-bench-press': 'Flat Bench Press', 'leg-press': 'Leg Press', 'pull-ups': 'Pull-Ups', 'assisted-dip': 'Assisted Dip' };
const name = id => names[id] ?? id;
const preview = (workouts, extra = {}) => H.lastWorkout(workouts, { records: R, today: '2026-12-09', name, ...extra });

test('the top lift is the heaviest working set; warm-ups and assisted exercises never count', () => {
  const w = workout('2026-12-08', [
    ex('flat-bench-press', [set(135, 10, { warmup: true }), set(185, 8), set(185, 6)]),
    ex('leg-press', [set(500, 12, { warmup: true }), set(360, 10)]),
    ex('assisted-dip', [set(900, 10)]),
  ]);
  const top = H.topLift(w, R);
  assert.deepEqual([top.exerciseId, top.set.weight, top.set.reps, top.best], ['leg-press', 360, 10, false]);
});

test('at the same weight more reps win; on a full tie the earlier set wins', () => {
  const w = workout('2026-12-08', [ex('flat-bench-press', [set(185, 8)]), ex('leg-press', [set(185, 9)]), ex('pull-ups', [set(185, 9)])]);
  assert.equal(H.topLift(w, R).exerciseId, 'leg-press');
});

test('kg and lb compare by weight: 100 kg beats 200 lb', () => {
  const w = workout('2026-12-08', [ex('leg-press', [set(200, 5)]), ex('flat-bench-press', [{ weight: 100, unit: 'kg', reps: 3 }])]);
  assert.equal(H.topLift(w, R).exerciseId, 'flat-bench-press');
});

test('a new personal best is the top lift even when another set is heavier', () => {
  const before = workout('2026-12-01', [ex('flat-bench-press', [set(185, 8)]), ex('leg-press', [set(400, 10)])]);
  const last = workout('2026-12-08', [ex('flat-bench-press', [set(190, 8)]), ex('leg-press', [set(360, 10)])]);
  const shown = preview([before, last]);
  assert.deepEqual([shown.lift.exercise, plain(shown.lift.set), shown.lift.best, plain(shown.lift.change)], ['Flat Bench Press', '190 lb × 8', true, '+5 lb vs last time']);
});

test('no sets that count: no top lift line', () => {
  const w = workout('2026-12-08', [ex('flat-bench-press', [set(45, 10, { warmup: true })]), ex('assisted-dip', [set(50, 8)])]);
  assert.equal(H.topLift(w, R), null);
  const shown = preview([w]);
  assert.equal(shown.lift, null);
  assert.equal(plain(shown.meta), 'Yesterday · 1 exercise · 1 set');
  // Warm-ups only: nothing to count, and it says so (review 1, C7).
  assert.equal(plain(preview([workout('2026-12-08', [ex('flat-bench-press', [set(45, 10, { warmup: true })])])]).meta), 'Yesterday · Warm-ups only');
  // No set at all says so (review 2, C3); a set records.js would not count (0 reps) is not counted (C2).
  assert.equal(plain(preview([workout('2026-12-08', [])]).meta), 'Yesterday · No sets logged');
  assert.equal(plain(preview([workout('2026-12-08', [ex('leg-press', [set(300, 10), set(300, 0)])])]).meta), 'Yesterday · 1 exercise · 1 set');
});

test('the anchor: weight up or down in the set\'s own unit, reps at the same weight, same, first time', () => {
  assert.equal(plain(H.changeText(set(190, 8), set(185, 8))), '+5 lb vs last time');
  assert.equal(plain(H.changeText(set(180, 10), set(185, 8))), '−5 lb vs last time');
  assert.equal(H.changeText(set(185, 9), set(185, 7)), '+2 reps vs last time');
  assert.equal(H.changeText(set(185, 7), set(185, 8)), '−1 rep vs last time');
  assert.equal(H.changeText(set(185, 8), set(185, 8)), 'Same as last time');
  assert.equal(H.changeText(set(185, 8), null), 'First time logged');
  assert.equal(H.changeText(null, set(185, 8)), null);
  // In kg, to 0.01 with trailing zeros dropped (review 2, S2); a set logged last time in lb is changed into kg first.
  // 100 kg is 220.462 lb.
  assert.equal(plain(H.changeText({ weight: 102.5, unit: 'kg', reps: 5 }, { weight: 100, unit: 'kg', reps: 5 })), '+2.5 kg vs last time');
  assert.equal(plain(H.changeText({ weight: 41.25, unit: 'kg', reps: 8 }, { weight: 40, unit: 'kg', reps: 8 })), '+1.25 kg vs last time');
  assert.equal(plain(H.changeText({ weight: 100, unit: 'kg', reps: 5 }, set(220, 5))), '+0.21 kg vs last time');
  // Under 0.005 of the unit is the same weight: then the reps decide.
  assert.equal(H.changeText({ weight: 100, unit: 'kg', reps: 6 }, set(220.46, 5)), '+1 rep vs last time');
  // Bodyweight sets: reps only.
  assert.equal(H.changeText(set(0, 12), set(0, 10)), '+2 reps vs last time');
});

test('"last time" is the latest earlier workout with a working set of that exercise; typos set aside are skipped', () => {
  const a = workout('2026-11-20', [ex('flat-bench-press', [set(175, 8)])]);
  const typo = workout('2026-11-27', [ex('flat-bench-press', [set(1750, 8)])]);
  const warmOnly = workout('2026-12-02', [ex('flat-bench-press', [set(95, 10, { warmup: true })]), ex('leg-press', [set(300, 10)])]);
  const last = workout('2026-12-08', [ex('flat-bench-press', [set(180, 8)])]);
  const all = [last, warmOnly, typo, a];   // any order
  assert.equal(H.previousSet(all, last, 'flat-bench-press', R, [typo.id]).weight, 175);
  assert.equal(H.previousSet(all, last, 'flat-bench-press', R).weight, 1750);
  const shown = preview(all, { setAside: [typo.id] });
  assert.equal(plain(shown.lift.change), '+5 lb vs last time');
  assert.equal(shown.lift.best, true, 'a best judged without the typo');
});

test('the last workout is the latest by date, then by the time it was finished', () => {
  const morning = workout('2026-12-08', [ex('leg-press', [set(300, 10)])], { name: 'Morning', finishedAt: '2026-12-08T08:00:00.000Z' });
  const evening = workout('2026-12-08', [ex('flat-bench-press', [set(185, 8)])], { name: 'Evening', finishedAt: '2026-12-08T19:00:00.000Z' });
  const older = workout('2026-12-01', [ex('flat-bench-press', [set(185, 8)])], { name: 'Older' });
  assert.equal(preview([evening, older, morning]).title, 'Evening');
  assert.equal(preview([evening, older, morning]).id, evening.id);
});

test('the words: name (or Workout), day, exercises and sets, and one spoken sentence', () => {
  const before = workout('2026-12-01', [ex('flat-bench-press', [set(185, 8)])]);
  const last = workout('2026-12-08', [
    ex('flat-bench-press', [set(95, 10, { warmup: true }), set(185, 9), set(185, 8), set(185, 7)]),
    ex('pull-ups', [set(0, 10), set(0, 8)]),
  ], { name: '  Push A  ' });
  const shown = preview([before, last]);
  assert.equal(shown.title, 'Push A');
  assert.equal(plain(shown.meta), 'Yesterday · 2 exercises · 5 sets');
  assert.equal(plain(shown.lift.set), '185 lb × 9');
  assert.ok(shown.lift.set.includes(`lb${NB}×${NB}9`), 'kept whole with no-break spaces');
  assert.equal(shown.lift.change, '+1 rep vs last time');
  // Picked as a new best: the label says so, seen and spoken (review 1, S3).
  assert.equal(shown.lift.label, 'New best');
  assert.equal(shown.spoken, 'Push A, Yesterday, 2 exercises, 5 sets. New best: Flat Bench Press, 185 lb for 9 reps, +1 rep vs last time.');
  const unnamed = preview([workout('2026-12-09', [ex('pull-ups', [set(0, 12)])])]);
  assert.equal(unnamed.title, 'Workout');
  assert.equal(plain(unnamed.lift.set), 'Bodyweight × 12');
  assert.equal(unnamed.lift.change, 'First time logged');
  assert.equal(unnamed.lift.label, 'Top lift');
  assert.equal(unnamed.spoken, 'Workout, Today, 1 exercise, 1 set. Top lift: Pull-Ups, Bodyweight for 12 reps, First time logged.');
  // Leg day: a light new best outranks a heavier repeat, and is labelled as the best it is.
  const legs = preview([workout('2026-12-01', [ex('leg-press', [set(315, 5)]), ex('lateral-raise', [set(15, 12)])]),
    workout('2026-12-08', [ex('leg-press', [set(315, 5)]), ex('lateral-raise', [set(20, 12)])])]);
  assert.deepEqual([legs.lift.exercise, legs.lift.label, plain(legs.lift.change)], ['lateral-raise', 'New best', '+5 lb vs last time']);
  // Weights keep their own decimals: 2.25 kg is not rounded.
  assert.equal(plain(H.setText({ weight: 2.25, unit: 'kg', reps: 15 })), '2.25 kg × 15');
  const lower = preview([before, workout('2026-12-08', [ex('flat-bench-press', [set(175, 8)])])]);
  assert.ok(lower.spoken.endsWith('minus 10 lb vs last time.'), lower.spoken);
});

test('a workout set aside as a typo is shown with nothing compared against it', () => {
  const before = workout('2026-12-01', [ex('flat-bench-press', [set(185, 8)])]);
  const typo = workout('2026-12-08', [ex('flat-bench-press', [set(1850, 8)])]);
  const shown = preview([before, typo], { setAside: [typo.id] });
  assert.deepEqual([plain(shown.lift.set), shown.lift.best, shown.lift.change], ['1,850 lb × 8', false, null]);
});

test('no workouts: no preview (the empty state shows)', () => {
  assert.equal(preview([]), null);
  assert.equal(preview(null), null);
});

test('the day: Today, Yesterday, a weekday and date, the year only when it is not this year\'s', () => {
  assert.equal(H.dayText('2026-12-09', '2026-12-09'), 'Today');
  assert.equal(H.dayText('2026-12-08', '2026-12-09'), 'Yesterday');
  assert.equal(plain(H.dayText('2026-12-01', '2026-12-09')), 'Tue, Dec 1');
  assert.equal(plain(H.dayText('2025-12-31', '2026-01-02')), 'Wed, Dec 31, 2025');
  // Across the change to daylight saving time a day is still a day.
  assert.equal(H.dayText('2026-03-07', '2026-03-08'), 'Yesterday');
});

test('the welcome: until Got it, never installed, never in the sample preview; this device\'s own instruction', () => {
  assert.equal(H.welcomeKey, 'workout-optimizer:welcome');
  // Only Got it's record ({ dismissed: true }) counts; nothing, an older "shown" record or garbage shows it again.
  assert.deepEqual([null, '{"v":1,"shownAt":"2026-12-09T08:00:00.000Z"}', 'garbage', '{"v":1,"dismissed":true}'].map(H.welcomeDismissed), [false, false, false, true]);
  assert.equal(H.showWelcome({ dismissed: false, installed: false, preview: false }), true);
  assert.equal(H.showWelcome({ dismissed: true, installed: false, preview: false }), false);
  assert.equal(H.showWelcome({ dismissed: false, installed: true, preview: false }), false);
  assert.equal(H.showWelcome({ dismissed: false, installed: false, preview: true }), false);
  assert.equal(H.platformOf('Mozilla/5.0 (iPhone; CPU iPhone OS 18_2 like Mac OS X) AppleWebKit/605.1.15 Version/18.2 Mobile/15E148 Safari/604.1'), 'ios');
  assert.equal(H.platformOf('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/18.2 Safari/605.1.15', 5), 'ios', 'an iPad that says it is a Mac');
  assert.equal(H.platformOf('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/18.2 Safari/605.1.15', 0), 'both');
  assert.equal(H.platformOf('Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/131.0 Mobile Safari/537.36'), 'android');
  assert.equal(H.platformOf('Mozilla/5.0 (Windows NT 10.0; Win64; x64) Chrome/131.0 Safari/537.36 Edg/131.0'), 'both');
});

test('the new key is not one the app already uses, and the backup never holds it', () => {
  const storage = fs.readFileSync(path.join(root, 'workout-storage.js'), 'utf8');
  assert.ok(!storage.includes('workout-optimizer:welcome'), 'workout-storage.js knows nothing of it');
  for (const file of fs.readdirSync(root).filter(f => /\.js$/.test(f) && f !== 'home.js')) {
    assert.ok(!fs.readFileSync(path.join(root, file), 'utf8').includes("'workout-optimizer:welcome'"), `${file} does not use the welcome key`);
  }
});

test('Home\'s page: the graphs are gone, the previews link where the contract says, and the CSP line is in place', () => {
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  const home = fs.readFileSync(path.join(root, 'home.js'), 'utf8');
  const data = fs.readFileSync(path.join(root, 'home-data.js'), 'utf8');
  assert.ok(!/data-stats|data-period|data-bodyweight|chart\.js|chart\.css|weekly-sets\.js/.test(html), 'no Stats or Body weight on Home');
  assert.ok(!/WorkoutChart|renderStats|renderChart|data-stats-scope/.test(home), 'no chart code in home.js');
  assert.ok(!/renderBodyweight|bodyweight-weight/.test(data), 'no weigh-in form in home-data.js');
  assert.ok(html.includes('href="nutrition.html" id="food-title"'), 'the Nutrition preview opens nutrition.html');
  assert.ok(html.includes('href="nutrition.html?add=1" data-food-add'), 'Add food is kept');
  assert.ok(home.includes("href: 'history.html?view=workout'"), 'the Last workout preview opens Progress, Workout');
  // Since 2026-12-19 (UX run U1) Your data is in Settings, opened by Home's gear, and About is a row of Settings.
  assert.ok(html.includes('href="settings.html"') && html.includes('data-settings-link'), 'Home links to Settings');
  assert.ok(fs.readFileSync(path.join(root, 'settings.html'), 'utf8').includes('href="about.html"'), 'Settings links to About');
  // Water and steps are back on Home as one row (lead's ruling, review 1 M2), and the backup re-reads after a water add.
  for (const hook of ['href="nutrition.html?water=1"', 'href="nutrition.html?steps=1"', 'data-food-water-quick', 'data-food-water-undo']) assert.ok(html.includes(hook), hook);
  assert.ok(data.includes("addEventListener('nutrition-data-changed', readFood)"), 'home-data.js reads the food part again after a water add');
  assert.ok(!/aria-describedby/.test(home), 'no description that repeats the sentence after the link (S4)');
  assert.ok(/<meta http-equiv="Content-Security-Policy" content="default-src 'self'; script-src 'self'; style-src 'self';/.test(html), 'the CSP line');
  assert.ok(html.indexOf('Content-Security-Policy') < html.indexOf('<script'), 'the CSP line comes before any script');
  assert.ok(/<meta name="theme-color" content="#[0-9a-f]{6}">/i.test(html), 'theme-color');
  assert.ok(!/<script(?![^>]*\bsrc=)[^>]*>/.test(html) && !/\sstyle="/.test(html), 'no inline script or style attribute for the CSP to refuse');
});

console.log(`PASS: ${passed.length} Home preview tests`);
