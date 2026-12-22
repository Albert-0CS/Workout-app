// Tests for the depth rule (pageMove in app-navigation.js): the one move each page change gets (Feel plan, Release 2
// prototype, 2026-12-21; the tabs side by side, 2026-12-22). Every pair of pages gives push, reverse, next, prev or fade,
// or the logger's rise and lower.
// Run: node tools/test-page-moves.cjs
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const nav = require(path.join(__dirname, '..', 'app-navigation.js'));

const passed = [];
const test = (name, run) => { run(); passed.push(name); };
const opposite = { push: 'reverse', reverse: 'push', next: 'prev', prev: 'next', fade: 'fade', rise: 'lower', lower: 'rise' };

// Every page the app has, by kind: the five tabs, Settings, About, the AI Coach, the offline page, two exercise
// profiles, the logger (also with the addresses start-flow.js and the profile use) and finished workouts' summaries.
const tabs = ['index.html', 'nutrition.html', 'history.html', 'program.html', 'library.html'];
const pages = [...tabs, 'history.html?view=body', 'history.html?view=workout', 'library.html?tag=muscle-group:chest',
  'settings.html', 'about.html', 'coach.html', 'offline.html', 'flat-bench-press.html', 'pull-ups.html',
  'workout.html', 'workout.html?exercise=pull-ups', 'workout.html?quick=1', 'workout.html?summary=w1', 'workout.html?summary=w2&edit=1'];

test('every pair of pages gives one move, and going back gives the opposite one', () => {
  for (const from of pages) for (const to of pages) {
    const there = nav.pageMove(from, to);
    assert.ok(Object.hasOwn(opposite, there), `${from} → ${to}: ${there}`);
    // Back from a profile opened on the logger is to a logger under it (overCover).
    // Back to a profile the logger rose from lowers it (belowCover).
    const [a, b] = [nav.pagePlace(from), nav.pagePlace(to)];
    const back = { overCover: Boolean(a.cover && b.profile), belowCover: Boolean(a.profile && b.cover), back: true };
    assert.equal(nav.pageMove(to, from, back), opposite[there], `${to} → ${from} is the opposite of ${there}`);
  }
});

test('the five tabs lie side by side in the tab bar\'s order', () => {
  for (const [i, a] of tabs.entries()) for (const [j, b] of tabs.entries())
    assert.equal(nav.pageMove(a, b), i === j ? 'fade' : j > i ? 'next' : 'prev', `${a} → ${b}`);
  assert.deepEqual(tabs, nav.destinations.map(([href]) => href));
});

test('a tap on the tab bar goes the way its highlight does, from a deeper page too', () => {
  const tab = { tab: true };
  assert.equal(nav.pageMove('flat-bench-press.html', 'index.html', tab), 'prev');   // Library is marked: to the left
  assert.equal(nav.pageMove('flat-bench-press.html', 'library.html', tab), 'reverse');   // its own tab: back
  assert.equal(nav.pageMove('settings.html', 'program.html', tab), 'next');   // opened from Home
  assert.equal(nav.pageMove('settings.html', 'index.html', tab), 'reverse');
  assert.equal(nav.pageMove('program.html?program=p1', 'program.html', tab), 'reverse');   // back to the tab's start
  assert.equal(nav.pageMove('workout.html', 'program.html', tab), 'lower');   // the logger is a cover, whatever was tapped
});

test('a row of Settings that opens a tab\'s sheet goes on, and its Back link back', () => {
  for (const to of ['nutrition.html?targets=1', 'nutrition.html?water=goal', 'history.html?view=body#progress-photos']) {
    assert.equal(nav.pageMove('settings.html', to), 'push', to);
    assert.equal(nav.pageMove(to, 'settings.html', { back: true }), 'reverse', to);
  }
  assert.equal(nav.pageMove('settings.html', 'index.html'), 'reverse');
});

test('a page at another address is a fade, and one page to another of its depth a push', () => {
  assert.equal(nav.pageMove('history.html?view=body', 'history.html'), 'fade');   // old addresses keep working
  assert.equal(nav.pageMove('library.html', 'library.html?tag=muscle-group:chest'), 'fade');
  assert.equal(nav.pageMove('flat-bench-press.html', 'pull-ups.html'), 'push');
  assert.equal(nav.pageMove('about.html', 'coach.html'), 'push');   // About's link to the AI Coach: both depth 2
  assert.equal(nav.pageMove('coach.html', 'about.html', { back: true }), 'reverse');
});

test('deeper is a push, and back up is the reverse', () => {
  const pushes = [['index.html', 'settings.html'], ['index.html', 'coach.html'], ['index.html', 'about.html'], ['settings.html', 'about.html'],
    ['settings.html', 'coach.html'], ['program.html', 'coach.html'], ['library.html', 'flat-bench-press.html'],
    ['library.html?tag=muscle-group:chest', 'flat-bench-press.html'], ['index.html', 'workout.html?summary=w1'],   // lead's ruling: the summary from Home
    ['history.html?view=workout', 'workout.html?summary=w1'], ['workout.html?summary=w1', 'flat-bench-press.html']];
  for (const [a, b] of pushes) {
    assert.equal(nav.pageMove(a, b), 'push', `${a} → ${b}`);
    assert.equal(nav.pageMove(b, a), 'reverse', `${b} → ${a}`);
  }
});

test('the logger rises as a cover from any page and lowers back to it', () => {
  for (const from of ['index.html', 'program.html', 'nutrition.html', 'settings.html', 'workout.html?summary=w1', 'about.html']) {
    for (const logger of ['workout.html', 'workout.html?exercise=pull-ups', 'workout.html?quick=1']) {
      assert.equal(nav.pageMove(from, logger), 'rise', `${from} → ${logger}`);
      assert.equal(nav.pageMove(logger, from), 'lower', `${logger} → ${from}`);
    }
  }
  assert.equal(nav.pageMove('workout.html', 'workout.html?exercise=pull-ups'), 'fade');
});

test('a profile opened from the logger is a push on top of it, and its back link the reverse', () => {
  assert.equal(nav.pageMove('workout.html', 'flat-bench-press.html'), 'push');
  assert.equal(nav.pageMove('flat-bench-press.html', 'workout.html', { overCover: true }), 'reverse');
});

test('from a profile not on the logger ("+", Log this exercise, the workout bar), the logger rises (review S1)', () => {
  for (const logger of ['workout.html', 'workout.html?exercise=flat-bench-press'])
    assert.equal(nav.pageMove('flat-bench-press.html', logger), 'rise', logger);
  assert.equal(nav.pageMove('workout.html?exercise=flat-bench-press', 'library.html'), 'lower');
  assert.equal(nav.pageMove('workout.html', 'flat-bench-press.html', { belowCover: true }), 'lower');   // Back to that profile
});

test('faults the review\'s mutations got through (review Could 2)', () => {
  assert.equal(nav.pagePlace('flat-bench-press.html').depth, 2);   // a profile is depth 2, not 3
  assert.equal(nav.pagePlace('offline.html').depth, 0);
  assert.deepEqual(nav.pagePlace('settings.html#units'), { file: 'settings.html', depth: 1 });   // the # part goes
  assert.equal(nav.pagePlace('workout.html?summary=').cover, true);   // an empty summary is the logger
  assert.equal(nav.pageMove('workout.html?summary=w1', 'workout.html?summary=w2', { leavingCover: true }), 'fade');   // same page first
  assert.equal(nav.pageMove('workout.html?summary=w1', 'workout.html?summary=w2'), 'fade');
});

test('a logger that turned into its summary in place still leaves as a cover', () => {
  // workout.js replaces the address with ?summary= when a workout is finished: it opened as the logger.
  const leaving = { leavingCover: true };
  assert.equal(nav.pageMove('workout.html?summary=w1', 'index.html', leaving), 'lower');
  assert.equal(nav.pageMove('workout.html?summary=w1', 'history.html', leaving), 'lower');
  assert.equal(nav.pageMove('workout.html?summary=w1', 'flat-bench-press.html', leaving), 'push');
  assert.equal(nav.pageMove('workout.html?summary=w1', 'workout.html', leaving), 'fade');
  // Without the mark it is the summary opened from Home, which goes back as a reverse push.
  assert.equal(nav.pageMove('workout.html?summary=w1', 'index.html'), 'reverse');
});

test('full addresses, a folder address, and an unknown page before', () => {
  assert.equal(nav.pageMove('https://albert-0cs.github.io/Workout-app/', 'https://albert-0cs.github.io/Workout-app/settings.html'), 'push');
  assert.equal(nav.pageMove('http://192.168.1.5:8444/settings.html#x', 'http://192.168.1.5:8444/index.html'), 'reverse');
  assert.equal(nav.pageMove(null, 'settings.html'), 'fade');
  assert.equal(nav.pageMove('index.html', null), 'fade');
  assert.deepEqual(nav.pagePlace('workout.html?summary=w1'), { file: 'summary', depth: 1 });
  assert.deepEqual(nav.pagePlace('workout.html'), { file: 'workout.html', cover: true });
  assert.equal(nav.pagePlace('stiff-legged-deadlift.html').profile, true);
});

test('every page the tab bar names is a tab (depth 0)', () => {
  for (const [href] of nav.destinations) assert.equal(nav.pagePlace(href).depth, 0, href);
});

test('Release 2, G3: the browser\'s own move (edge-swipe Back) skips the page\'s move', () => {
  for (const from of pages) for (const to of pages) assert.equal(nav.pageMove(from, to, { uaVisual: true }), 'none', `${from} → ${to}`);
  assert.equal(nav.pageMove('about.html', 'settings.html', { uaVisual: false }), 'reverse');
});

test('Release 2, G3: Home\'s cards that lead to a tab slide as the tabs do', () => {
  for (const to of ['history.html?view=workout', 'history.html?view=nutrition&week=2026-12-14', 'program.html', 'program.html?program=p1'])
    assert.equal(nav.pageMove('index.html', to), 'next', to);
});

test('the picture is matched between a profile and any page that shows the exercise, and as the logger rises and lowers', () => {
  const profile = 'flat-bench-press.html';
  for (const library of ['library.html', 'library.html?tag=muscle-group:chest']) {
    assert.equal(nav.matchesPicture(library, profile, nav.pageMove(library, profile)), true, `${library} → ${profile}`);
    assert.equal(nav.matchesPicture(profile, library, nav.pageMove(profile, library)), true, `${profile} → ${library}`);
  }
  assert.equal(nav.matchesPicture('library.html', profile, 'none'), false);   // the browser moved it
  assert.equal(nav.matchesPicture('library.html', profile, 'fade'), false);
  for (const page of ['workout.html', 'workout.html?summary=w1', 'program.html?program=p1&workout=d1']) assert.equal(nav.matchesPicture(page, profile, 'push'), true, page);
  assert.equal(nav.matchesPicture('index.html', 'workout.html?day=d1', 'rise'), true);
  assert.equal(nav.matchesPicture('workout.html', 'index.html', 'lower'), true);
  assert.equal(nav.matchesPicture('index.html', 'program.html', 'next'), false);
  assert.equal(nav.matchesPicture('index.html', 'settings.html', 'push'), false);
  assert.equal(nav.matchesPicture(profile, 'pull-ups.html', 'push'), false);   // two exercises, two pictures
  assert.equal(nav.matchesPicture(null, profile, 'push'), false);
});

test('the calorie ring is matched between Home and Nutrition only', () => {
  assert.equal(nav.matchesRing('index.html', 'nutrition.html?add=1', 'next'), true);
  assert.equal(nav.matchesRing('nutrition.html', 'index.html', 'prev'), true);
  assert.equal(nav.matchesRing('nutrition.html', 'program.html', 'next'), false);
  assert.equal(nav.matchesRing('index.html', 'nutrition.html', 'fade'), false);
});

test('Release 2, G3 (Fable review C1): a lone old picture always goes with its page, whatever the script did', () => {
  const css = require('node:fs').readFileSync(path.join(__dirname, '..', 'styles.css'), 'utf8');
  const lone = [...css.matchAll(/html((?:\[[^\]]*\]|:not\([^)]*\))*)::view-transition-old\(exercise-picture\):only-child\s*\{([^}]*)\}/g)];
  const rule = selector => lone.find(([, on]) => on === selector)?.[2] ?? '';
  assert.match(rule('[data-move="reverse"]'), /picture-out-right/);
  assert.match(rule('[data-move="push"]'), /picture-under-left[^,]*,\s*picture-gone 80ms/);
  assert.match(rule('[data-move="lower"]'), /picture-out-bottom/);
  assert.match(rule(':not([data-move="push"], [data-move="reverse"], [data-move="lower"])'), /picture-gone 80ms/);
  // Not keyed on data-picture: a page that said nothing of the picture is covered too. Inside the motion query only.
  const motion = css.slice(css.indexOf('@media (prefers-reduced-motion: no-preference)'), css.indexOf('@keyframes picture-under-left'));
  for (const [whole] of lone) { assert.doesNotMatch(whole, /data-picture/); assert.ok(motion.includes(whole), whole); }
});

// Safari (2026-12-22): blocking="render" on a script makes it stop waiting for the stylesheets, so it showed the page
// unstyled and dropped every move. A plain script right after them holds the page until they are in.
test('every page waits for its stylesheets before anything else (styles-ready.js)', () => {
  const root = path.join(__dirname, '..');
  let pages = 0;
  for (const file of fs.readdirSync(root).filter(name => name.endsWith('.html'))) {
    const html = fs.readFileSync(path.join(root, file), 'utf8');
    if (!html.includes('blocking="render"')) continue;
    pages += 1;
    const head = html.slice(0, html.indexOf('</head>'));
    const gate = head.indexOf('<script src="styles-ready.js"></script>');
    assert.ok(gate > head.lastIndexOf('<link rel="stylesheet"'), `${file}: after every stylesheet`);
    assert.equal(head.indexOf('<script'), gate, `${file}: before every other script`);
  }
  assert.ok(pages > 200, `${pages} pages`);
});

console.log(`PASS: ${passed.length} page move tests (the depth rule: push, reverse, the tabs' next and prev, fade, the logger's rise and lower).`);
