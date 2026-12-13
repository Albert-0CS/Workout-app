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
const shellPages = [...read('service-worker.js').matchAll(/'([\w-]+\.html)'/g)].map(m => m[1]).filter(file => fs.existsSync(path.join(root, file)));
// FOR THE LEAD, at merge: these pages belong to other tracks, which add the policy in their own worktrees. In this
// worktree they do not have it yet, so they are checked only when they carry it. Empty this list once merged, so every
// main page must carry the line.
const pendingAtMerge = new Set(['index.html', 'workout.html', 'nutrition.html', 'history.html', 'library.html', 'about.html']);
const policed = [];
test('the main pages carry the brief\'s exact policy and theme-color, with no inline style or script', () => {
  assert.ok(shellPages.includes('program.html') && shellPages.includes('offline.html'), 'the worker\'s list names the pages');
  for (const file of shellPages) {
    if (pendingAtMerge.has(file) && cspOf(read(file)) === null) continue;
    pageChecks(file, policy);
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

console.log(`PASS: app shell, ${passed} tests (the "+" route after an update, install icons and theme-color, the Content Security Policy on ${new Set(policed).size} pages).`);
