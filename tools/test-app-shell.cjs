// The app's shell (2026-12-09, track D1 of the showcase review): what "+" does on a page left open during an update,
// the install icons, theme-color and the Content Security Policy on the pages that carry it.
//
//   node tools/test-app-shell.cjs        (verify-project.cjs runs it)
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
let passed = 0;
const test = (name, run) => { run(); passed++; };

// ---------- "+" after the offline worker changed (review item 10) ----------
const { plusRoute } = require('../app-navigation.js');
test('a page left open while a new version took over opens the logger instead of fetching newer scripts', () => {
  assert.equal(plusRoute({ stale: true, loaded: false }), 'logger');
});
test('a page whose start-flow scripts are already loaded keeps the start flow, even after an update', () => {
  assert.equal(plusRoute({ stale: true, loaded: true }), 'flow');
});
test('with no update, "+" runs the start flow (fetching what it needs)', () => {
  assert.equal(plusRoute({ stale: false, loaded: false }), 'flow');
  assert.equal(plusRoute({ stale: false, loaded: true }), 'flow');
});

// ---------- the way back and the running workout (2026-12-19, UX run U1) ----------
const { backLink, workoutBar, currentTab } = require('../app-navigation.js');
test('tabs and the logger have no back link; every other page has one', () => {
  for (const page of ['index.html', 'nutrition.html', 'history.html', 'program.html', 'library.html', 'workout.html', 'offline.html']) assert.equal(backLink(page, 'index.html'), null, page);
  for (const page of ['about.html', 'coach.html', 'settings.html', 'flat-bench-press.html', 'assisted-dip.html']) assert.ok(backLink(page, null), page);
});
test('a profile goes back to the Library, to the same filters when it came from there, or to the logger', () => {
  assert.deepEqual(backLink('flat-bench-press.html', null), { href: 'library.html', label: 'Library' });
  assert.deepEqual(backLink('flat-bench-press.html', 'index.html'), { href: 'library.html', label: 'Library' });
  assert.deepEqual(backLink('flat-bench-press.html', 'history.html?view=workout'), { href: 'library.html', label: 'Library' });
  assert.deepEqual(backLink('flat-bench-press.html', 'library.html?tag=muscle-group:chest'), { href: 'library.html?tag=muscle-group:chest', label: 'Library' });
  assert.deepEqual(backLink('flat-bench-press.html', 'workout.html'), { href: 'workout.html', label: 'Workout' });
  assert.deepEqual(backLink('flat-bench-press.html', 'workout.html?exercise=leg-press'), { href: 'workout.html', label: 'Workout' }, 'never an address that adds an exercise again');
  // A finished workout's summary: its own address, and nothing else of the query (review M2).
  assert.deepEqual(backLink('flat-bench-press.html', 'workout.html?summary=w%201'), { href: 'workout.html?summary=w%201', label: 'Workout' });
  assert.deepEqual(backLink('flat-bench-press.html', 'workout.html?summary=w1&exercise=leg-press'), { href: 'workout.html?summary=w1', label: 'Workout' });
  assert.deepEqual(backLink('flat-bench-press.html', 'workout.html?summary='), { href: 'workout.html', label: 'Workout' });
  // Another profile (a link between profiles) is not a place to go back to by name.
  assert.deepEqual(backLink('flat-bench-press.html', 'leg-press.html'), { href: 'library.html', label: 'Library' });
});
test('Settings goes Home; About and the AI Coach go back to the tab, Settings or About they came from, else Home', () => {
  assert.deepEqual(backLink('settings.html', null), { href: 'index.html', label: 'Home' });
  assert.deepEqual(backLink('settings.html', 'about.html'), { href: 'index.html', label: 'Home' });
  for (const page of ['about.html', 'coach.html']) {
    assert.deepEqual(backLink(page, null), { href: 'index.html', label: 'Home' }, page);
    assert.deepEqual(backLink(page, 'index.html'), { href: 'index.html', label: 'Home' }, page);
    assert.deepEqual(backLink(page, 'settings.html'), { href: 'settings.html', label: 'Settings' }, page);
    assert.deepEqual(backLink(page, 'program.html?list=1'), { href: 'program.html', label: 'Program' }, page);
    assert.deepEqual(backLink(page, 'library.html?q=press'), { href: 'library.html', label: 'Library' }, page);
    assert.deepEqual(backLink(page, 'nutrition.html'), { href: 'nutrition.html', label: 'Nutrition' }, page);
    assert.deepEqual(backLink(page, 'history.html?view=body'), { href: 'history.html', label: 'Progress' }, page);
    assert.deepEqual(backLink(page, page), { href: 'index.html', label: 'Home' }, 'never to itself');
    assert.deepEqual(backLink(page, 'workout.html'), { href: 'index.html', label: 'Home' }, 'the plain logger may be a new workout');
    assert.deepEqual(backLink(page, 'leg-press.html'), { href: 'index.html', label: 'Home' }, page);
  }
  assert.deepEqual(backLink('coach.html', 'about.html'), { href: 'about.html', label: 'About' });
});
test('Settings, About and the AI Coach mark no tab', () => {
  for (const page of ['settings.html', 'about.html', 'coach.html']) assert.equal(currentTab(page), null, page);
});
const T0 = Date.parse('2026-12-19T10:00:00Z');
const minutes = n => T0 + n * 60000;
test('the running workout bar: none on the logger, none without a draft; the name, else "Workout"', () => {
  const draft = { name: 'Push A', startedAt: new Date(T0).toISOString() };
  assert.equal(workoutBar({ page: 'workout.html', draft, now: minutes(5) }), null);
  assert.equal(workoutBar({ page: 'index.html', draft: null, now: minutes(5) }), null);
  assert.deepEqual(workoutBar({ page: 'index.html', draft, now: minutes(5) }), { name: 'Push A', time: '5\u00a0min' });
  assert.equal(workoutBar({ page: 'about.html', draft: { ...draft, name: '  ' }, now: minutes(5) }).name, 'Workout');
  assert.equal(workoutBar({ page: 'about.html', draft: { ...draft, name: 42 }, now: minutes(5) }).name, 'Workout');
  assert.equal(workoutBar({ page: 'leg-press.html', draft: { ...draft, name: '  Legs ' }, now: minutes(5) }).name, 'Legs');
});
test('the bar\'s time: minutes, then hours and minutes; after a day the day it started; nothing without a start time', () => {
  const draft = { name: 'Legs', startedAt: new Date(T0).toISOString() };
  assert.equal(workoutBar({ page: 'index.html', draft, now: minutes(0) }).time, '0\u00a0min');
  assert.equal(workoutBar({ page: 'index.html', draft, now: minutes(59) + 59000 }).time, '59\u00a0min');
  assert.equal(workoutBar({ page: 'index.html', draft, now: minutes(65) }).time, '1\u00a0h 5\u00a0min');
  assert.match(workoutBar({ page: 'index.html', draft, now: minutes(24 * 60 + 1) }).time, /^Started Dec\u00a019$/);
  assert.equal(workoutBar({ page: 'index.html', draft: { name: 'Legs' }, now: minutes(5) }).time, null, 'an older draft with no start time');
  assert.equal(workoutBar({ page: 'index.html', draft: { name: 'Legs', startedAt: 'soon' }, now: minutes(5) }).time, null);
  assert.equal(workoutBar({ page: 'index.html', draft, now: minutes(-10) }).time, null, 'a start in the future (the clock moved back)');
  assert.equal(workoutBar({ page: 'index.html', draft, now: minutes(-0.5) }).time, '0\u00a0min', 'a few seconds early is now');
});

// ---------- theme-color and the install icons (review item 14) ----------
const bgMatch = read('styles.css').match(/--bg:\s*(#[0-9a-f]{6})/i);
assert.ok(bgMatch, 'styles.css: --bg is a six-digit hex colour (this test reads it to check theme-color)');
const background = bgMatch[1].toLowerCase();
const manifest = JSON.parse(read('manifest.webmanifest'));
test('the manifest\'s colours are the page background (--bg)', () => {
  assert.equal(manifest.theme_color.toLowerCase(), background);
  assert.equal(manifest.background_color.toLowerCase(), background);
});
test('plain and maskable icons are separate, at 192 and 512 px, and the files are those sizes', () => {
  for (const purpose of ['any', 'maskable']) {
    const icons = manifest.icons.filter(icon => icon.purpose === purpose);
    assert.deepEqual(icons.map(icon => icon.sizes).sort(), ['192x192', '512x512'], purpose);
    for (const icon of icons) {
      const png = fs.readFileSync(path.join(root, icon.src));
      assert.equal(png.toString('latin1', 1, 4), 'PNG', icon.src);
      assert.equal(`${png.readUInt32BE(16)}x${png.readUInt32BE(20)}`, icon.sizes, icon.src);
    }
  }
  assert.ok(manifest.icons.every(icon => !/ /.test(icon.purpose)), 'no icon is both "any" and "maskable"');
});

// ---------- the Content Security Policy (review item 11; the line is in planning/RUN_2026-12-09_BRIEF.md) ----------
const policy = "default-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' data: blob:; font-src 'self'; connect-src 'self' https://world.openfoodfacts.org; media-src 'self' blob:; worker-src 'self' blob:; object-src 'none'; base-uri 'self'; form-action 'self'";
// Exercise profiles place each muscle hotspot's shape in a style attribute (custom properties), so theirs also allows
// style attributes, and only those: no <style> element, no inline script (decision D1-3 in the track's report).
// The AI coach (2026-12-17): only Home and the Coach page may reach the model service.
const policies = {
  'index.html': policy.replace('https://world.openfoodfacts.org', 'https://world.openfoodfacts.org https://api.anthropic.com'),
  'settings.html': policy.replace(' https://world.openfoodfacts.org', ''), // it asks nobody (security pass, 2026-12-19)
  'coach.html': policy.replace('https://world.openfoodfacts.org', 'https://api.anthropic.com'),
};
const profilePolicy = policy.replace("style-src 'self';", "style-src 'self'; style-src-attr 'unsafe-inline';");
const cspOf = html => html.match(/<meta http-equiv="Content-Security-Policy" content="([^"]+)">/)?.[1] ?? null;
const profiles = [...new Set([...read('library.html').matchAll(/class="exercise-result-link" href="([^"]+)"/g)].map(m => m[1])
  .concat('assisted-dip.html', 'assisted-pull-up.html'))];
const firstScript = html => { const at = html.search(/<script\b/); return at < 0 ? Infinity : at; };
const pageChecks = (file, want) => {
  const html = read(file);
  assert.equal(cspOf(html), want, `${file}: the Content Security Policy line`);
  assert.ok(html.indexOf('Content-Security-Policy') < firstScript(html), `${file}: the policy comes before any script`);
  assert.equal(html.match(/<meta name="theme-color" content="([^"]+)">/)?.[1]?.toLowerCase(), background, `${file}: theme-color is --bg`);
  assert.ok(!/<style\b/.test(html), `${file}: no <style> element (style-src 'self')`);
  for (const [, attrs] of html.matchAll(/<script\b([^>]*)>/g)) {
    assert.ok(/\bsrc=/.test(attrs) || /application\/json/.test(attrs), `${file}: no inline script (script-src 'self')`);
  }
  assert.ok(!/<[a-z][^>]*\son[a-z]+=/i.test(html), `${file}: no inline event handler`);
};
// The app's own pages are the HTML files in the offline worker's saved set (review D1-2 S3). Each must carry the brief's
// exact line; only exercise profiles may use the looser one, and no other root page may exist with or without one.
const shellPages = [...read('service-worker.js').matchAll(/'([\w-]+\.html)'/g)].map(m => m[1]);
const policed = [];
test('the main pages carry the brief\'s exact policy and theme-color, with no inline style or script', () => {
  for (const page of ['index.html', 'workout.html', 'nutrition.html', 'history.html', 'program.html', 'library.html', 'offline.html', 'about.html']) assert.ok(shellPages.includes(page), `${page} is in the worker's list`);
  for (const file of shellPages) {
    pageChecks(file, policies[file] ?? policy);
    assert.ok(!/\sstyle="/.test(read(file)), `${file}: no style attribute`);
    policed.push(file);
  }
});
test(`every exercise profile (${profiles.length}) carries the profile policy and theme-color`, () => {
  assert.ok(profiles.length >= 213);
  for (const file of profiles) { pageChecks(file, profilePolicy); policed.push(file); }
});
test('no root page other than the main pages and the profiles', () => {
  for (const file of fs.readdirSync(root).filter(name => name.endsWith('.html') && !shellPages.includes(name) && !profiles.includes(name))) {
    assert.fail(`${file}: not a known page (add it to the worker's list, or to the library if it is a profile)`);
  }
});
// Every script a policed page loads, by its src and by import('./x.js') inside those scripts (review D1-2 C1). None
// may write a style attribute: the policy blocks it silently and the element just loses its look. element.style is
// fine. Caught: setAttribute('style'), a style="" in markup strings, and a style key in an element builder's
// attributes (h(), el(), svgEl()), the form chart.js and nutrition-photos.js once used.
test('scripts the policed pages load never write a style attribute', () => {
  const scripts = new Set();
  for (const file of new Set(policed)) for (const [, src] of read(file).matchAll(/<script\b[^>]*\bsrc="([^"]+)"/g)) scripts.add(src.split('?')[0]);
  for (const file of [...scripts]) for (const [, src] of read(file).matchAll(/import\(\s*['"]\.\/([\w./-]+\.js)['"]\s*\)/g)) scripts.add(src);
  // app-navigation.js fetches these on the first tap of "+".
  for (const file of ['program.js', 'workout-storage.js', 'start-flow.js']) scripts.add(file);
  assert.ok(scripts.size >= 8, `found the scripts (${scripts.size})`);
  for (const file of scripts) {
    if (!fs.existsSync(path.join(root, file)) || file.startsWith('vendor/')) continue;
    const text = read(file);
    assert.ok(!/setAttribute\(\s*['"]style['"]/.test(text), `${file}: setAttribute('style')`);
    assert.ok(!/\sstyle=\\?["']/.test(text), `${file}: a style attribute in markup`);
    assert.ok(!/\b(?:h|el|svgEl)\(\s*['"][\w-]+['"]\s*,\s*\{[^}]*?\bstyle\s*:/.test(text), `${file}: a style key in an element builder's attributes`);
  }
});

console.log(`PASS: app shell, ${passed} tests (the "+" route after an update, the way back and the running workout bar, install icons and theme-color, the Content Security Policy on ${new Set(policed).size} pages).`);
