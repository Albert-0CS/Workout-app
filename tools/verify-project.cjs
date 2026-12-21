// Structural handoff checks; this does not replace browser/visual testing.
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const assert = require('node:assert/strict');
const root = path.resolve(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const profiles = [...read('library.html').matchAll(/class="exercise-result-link" href="([^"]+)"/g)].map(m => m[1]);
assert.equal(read('exercise-catalog-data.js'), require('./build-exercise-catalog.cjs')(read('library.html')),
  'Run node tools/build-exercise-catalog.cjs after editing the library catalog.');
for (const file of ['index.html', 'program.html', 'workout.html']) {
  const html = read(file);
  assert.ok(html.includes('src="exercise-catalog-data.js"') &&
    html.indexOf('src="exercise-catalog-data.js"') < html.indexOf('src="exercise-catalog.js"'), `${file}: catalog data must load first`);
}
assert.ok(profiles.length > 0, 'The catalog must contain at least one profile');
assert.equal(new Set(profiles).size, profiles.length);
let refs = 0;
const { checkExercise } = require('./joint-action-check.cjs');
const { oneEach } = JSON.parse(read('tools/joint-actions.json')); // true once every exercise has exactly one joint action
const sourceFiles = fs.readdirSync(root).filter(file => /\.(html|css|js)$/.test(file));
if (fs.existsSync(path.join(root, 'planning'))) {
  sourceFiles.push(...fs.readdirSync(path.join(root, 'planning')).filter(file => /\.(html|css|js)$/.test(file)).map(file => path.join('planning', file)));
}
for (const file of sourceFiles) {
  const text = read(file);
  if (file.endsWith('.js')) new vm.Script(text, { filename: file });
  const references = file.endsWith('.js')
    ? [...text.matchAll(/['"]([^'"\n]+\.(?:png|webp))['"]/g)].map(m => m[1])
    : [...text.matchAll(/(?:src|href)=["']([^"']+)["']/g)].map(m => m[1]);
  // The PNGs are masters and are not published: pages use the WebP copies from tools/make-images.cjs.
  // Only the app icons in assets/ stay PNG.
  if (file !== 'Open Exercise Preview.html') {
    for (const [png] of text.matchAll(/[\w./-]*\.png\b/gi)) {
      if (/^(?:\.\.?\/)*assets\//.test(png)) continue;
      assert.fail(`${file}: uses the master ${png}. Run node tools/make-images.cjs to make and use its WebP copy.`);
    }
  }
  for (const reference of references) {
    if (/^(?:[a-z][a-z\d+.-]*:|#|\/\/)/i.test(reference)) continue;
    const local = decodeURIComponent(reference.split(/[?#]/)[0]);
    if (!local) continue;
    assert.ok(fs.existsSync(path.resolve(root, path.dirname(file), local)), `${file}: missing ${local}`);
    refs++;
  }
}
// Phones open the app's own files from the saved set named by this fingerprint.
{
  const current = require('./stamp-offline.cjs').shellFingerprint();
  const stamped = read('service-worker.js').match(/const shellVersion = '([^']*)';/)?.[1];
  assert.equal(stamped, current, 'The app files changed: run node tools/stamp-offline.cjs so phones get the new version');
}
// The generic food list (D186, D188): phones keep it under its name forever, so a changed file must have a new name.
// Its hash is pinned in nutrition-local.js by tools/build-usda-foods.cjs.
{
  const local = require('../nutrition-local.js');
  const text = read(local.settings.dataFile);
  const hash = require('node:crypto').createHash('sha256').update(text).digest('hex').slice(0, 16);
  assert.equal(hash, local.settings.dataHash, `${local.settings.dataFile} changed under the same name: raise settings.build in tools/build-usda-foods.cjs and build it again, so phones download the new list`);
}
// The offline worker saves every thumbnail in this list, so it must match the folder.
{
  const listed = JSON.parse(read('thumbs/offline-images.json'));
  const present = fs.readdirSync(path.join(root, 'thumbs')).filter(file => file.endsWith('.webp')).map(file => `thumbs/${file}`);
  assert.deepEqual([...listed].sort(), present.sort(), 'thumbs/offline-images.json is out of date: run node tools/make-images.cjs');
}
for (const file of profiles) {
  const html = read(file);
  assert.ok(html.includes('rotation-layout') && html.includes('data-rotation-stage'), `${file}: missing rotation layout`);
  // The painted template has static frames and does not need the generator.
  const requiredScripts = html.includes('data-anatomy-muscles=')
    ? ['anatomy-turntable.js', 'anatomy-rotation.js', 'anatomy.js', 'history.js']
    : ['anatomy.js', 'anatomy-rotation.js', 'history.js'];
  const scripts = requiredScripts.map(name => html.indexOf(`src="${name}"`));
  assert.ok(scripts.every((offset, i) => offset >= 0 && (i === 0 || offset > scripts[i - 1])), `${file}: script order`);
  const muscles = html.match(/data-anatomy-muscles='([^']+)'/);
  if (muscles) assert.ok(JSON.parse(muscles[1]).every(([name, role]) => typeof name === 'string' && ['Primary', 'Secondary'].includes(role)));
  const sessions = html.match(/id="history-sample-sessions">([\s\S]*?)<\/script>/);
  if (sessions) assert.ok(Array.isArray(JSON.parse(sessions[1])), `${file}: invalid history data`);
  assert.ok(html.includes('id="main-content"') && html.includes('href="#main-content"'), `${file}: skip navigation`);
  const card = read('library.html').split('<li class="exercise-result">').find(part => part.includes(`href="${file}"`));
  const tagData = content => {
    const list = content.match(/<ul class="exercise-tags"[^>]*>([\s\S]*?)<\/ul>/);
    assert.ok(list, `${file}: missing tag list`);
    return [...list[1].matchAll(/<a ([^>]+)>([^<]+)<\/a>/g)].map(([,attrs,label]) => {
      const tag = attrs.match(/href="library\.html\?tag=([^"]+)"/);
      assert.ok(tag, `${file}: tag link is not a catalog facet`);
      return [tag[1], label.trim(), attrs.includes('data-muscle-role="secondary"') ? 'secondary' : 'primary'];
    });
  };
  const profileTags = tagData(html);
  assert.deepEqual(profileTags, tagData(card), `${file}: profile/card tags differ`);
  // Muscle tags above the name, primary first; the joint action is the line right under the name (2026-12-17).
  assert.ok(profileTags.every(([tag]) => tag.startsWith('muscle-group:')), `${file}: only muscle tags above the name`);
  const roles = profileTags.map(([,,role]) => role === 'primary' ? 1 : 2);
  assert.ok(roles.every((role,i) => i === 0 || role >= roles[i-1]), `${file}: tag order`);
  checkExercise({ id: file.replace('.html', ''), card, profile: html, oneEach });
}
// Homepage (Phase 2): index.html is the homepage, not an exercise profile.
assert.ok(!profiles.includes('index.html'), 'index.html is the homepage and must not be a catalog profile');
const home = read('index.html');
assert.ok(home.includes('id="main-content"') && home.includes('href="#main-content"'), 'index.html: skip navigation');
assert.ok(home.includes('href="library.html"') && home.includes('src="home.js"'), 'index.html: library link and home script');
// .nojekyll (security pass, 2026-12-18): without it GitHub Pages renders every markdown note as an HTML page on the
// app's own address, with no Content Security Policy, where a quoted tag in a note would run next to the key and the log.
assert.ok(fs.existsSync(path.join(root, '.nojekyll')), '.nojekyll must exist at the root, so Pages serves notes as plain text');
// Open Exercise Preview.html is git-ignored and may sit in a local checkout. Other legacy files are in archive/
// (2026-12-03), which nothing loads and these checks skip.
const legacyPages = ['Open Exercise Preview.html'];
assert.ok(!fs.existsSync(path.join(root, 'anatomy-rotation-preview.html')) && !fs.existsSync(path.join(root, 'exercise.js')),
  'legacy files belong in archive/');
for (const file of sourceFiles.filter(name => name.endsWith('.html') && !legacyPages.includes(name))) {
  const brand = read(file).match(/<a class="brand" href="([^"]+)"/);
  if (brand) assert.equal(path.join(path.dirname(file), brand[1]), 'index.html', `${file}: the brand link must go to the homepage`);
}
// Equipment (equipment.js): every exercise in the library has exactly one tag, and the plate-loaded machines offer
// plate pairs (decided 2026-11-28).
{
  const sandbox = { window: {} };
  vm.runInNewContext(read('equipment.js'), sandbox);
  const E = sandbox.window.workoutEquipment;
  const names = [...read('library.html').matchAll(/class="exercise-result-link" href="[^"]+">([^<&]+)/g)].map(m => m[1].trim());
  assert.equal(names.length, profiles.length, 'every library card has a name');
  const missing = names.filter(name => !E.of(name));
  assert.deepEqual(missing, [], 'every exercise in the library has an equipment tag');
  for (const name of ['Hack Squat', 'Leg Press', 'Machine High Row', 'Seated Calf Raise']) assert.equal(E.of(name), 'plate', name);
  assert.deepEqual([...E.jumpsFor('plate', 'lb')], [5, 10, 20, 50, 90]);
  assert.deepEqual([...E.jumpsFor('cable', 'kg')], [2.5, 5, 10]);
  assert.equal(E.startingStep({ unit: 'lb', steps: {} }, 'Leg Press').guessed, true);
  assert.equal(E.startingStep({ unit: 'lb', steps: {} }, 'Leg Press').step.value, 10);
  assert.equal(E.startingStep({ unit: 'kg', steps: {} }, 'Hack Squat').step.value, 5);
  assert.equal(E.startingStep({ unit: 'lb', steps: {} }, 'Lat Pulldown').step.value, 5);
  assert.equal(E.startingStep({ unit: 'lb', steps: {} }, 'Pull-Ups').step, null);
  assert.equal(E.of('T-Bar Row'), 'barbell');
  assert.equal(E.of('Skullcrushers'), 'barbell');
  for (const name of ['Lat Pulldown', 'Seated Row', 'Face Pulls', 'Tricep Pushdowns']) assert.equal(E.of(name), 'cable', name);
  assert.equal(E.labels.plate, 'Plate-loaded');
}
// Exercise ID lock (added 2026-12-02): saved workouts point at these IDs, so none may leave the catalog by accident.
// New IDs pass and are listed. To lock them: node tools/exercise-lock.cjs --update (see that file).
{
  const lock = require('./exercise-lock.cjs');
  const result = lock.checkLock(lock.readLock(), profiles.map(file => file.replace(/\.html$/, '')));
  if (result.added.length) console.log(`New exercise IDs, add to the lock (node tools/exercise-lock.cjs --update): ${result.added.join(', ')}`);
  assert.ok(result.ok, lock.explain(result));
}
for (const name of ['serve.cjs', 'verify-project.cjs', 'test-progression.cjs', 'test-program.cjs', 'test-backup.cjs', 'test-coach.cjs', 'test-nutrition.cjs', 'mutate.cjs', 'exercise-lock.cjs', 'test-exercise-lock.cjs', 'test-joint-actions.cjs', 'apply-joint-actions.cjs', 'joint-action-check.cjs', 'test-logger-extras.cjs', 'test-history.cjs', 'test-day-extras.cjs', 'test-nutrition-history.cjs', 'test-photos.cjs', 'test-food-search.cjs', 'test-barcode.cjs', 'test-logger-order.cjs', 'test-rir.cjs', 'test-start-flow.cjs', 'test-discard-sheet.cjs', 'make-woff2.cjs', 'test-food-units.cjs', 'build-usda-foods.cjs', 'test-page-moves.cjs', 'test-serve.cjs', 'test-food-glance.cjs']) new vm.Script(fs.readFileSync(path.join(__dirname, name), 'utf8'), { filename: name });
require('./test-progression.cjs'); // the progression rules in progression.js; prints its own PASS line
require('./test-program.cjs'); // the splits and the schedule in program.js; prints its own PASS line
require('./test-programs.cjs');
require('./test-program-tab.cjs'); // the Program tab (Feel Plan, 2026-12-21): one card per different workout for every preset split, and the plain sets-per-muscle list (weekly-sets.js); prints its own PASS line, and sets a failing exit code itself
require('./test-coach.cjs'); // the code coach in coach.js; prints its own PASS line
require('./test-coach-ai.cjs'); // the AI coach (coach-ai*.js, 2026-12-17): what is sent, the answer checks, the request against a stand-in service, money, the key, change cards; prints its own PASS line, and sets a failing exit code itself
require('./test-nutrition.cjs'); // the Nutrition tab's arithmetic in nutrition-data.js; prints its own PASS line
require('./test-day-extras.cjs'); // water, steps, the strip's dots and the last weigh-in (2026-12-04); prints its own PASS line
require('./test-food-glance.cjs'); // the copy of today's food numbers that Home's card and Nutrition paint from at once (food-glance.js, Feel run 2, G2, 2026-12-21): what it holds, the day, unit, restore and wipe rules, never in a backup, ec47b60 unaffected; prints its own PASS line
require('./test-joint-actions.cjs'); // one joint action per exercise: the filters, the picker and the script that applies the owner's table (2026-12-17); prints its own PASS line
require('./test-exercise-lock.cjs'); // the exercise ID lock in exercise-lock.cjs; prints its own PASS line
require('./test-backup.cjs'); // backup, restore and the body-weight log in workout-storage.js; prints its own PASS line, and sets a failing exit code itself
require('./test-logger-extras.cjs'); // the rest timer, exercise notes, free-workout jumps and nickname search; prints its own PASS line, and sets a failing exit code itself
require('./test-logger-order.cjs'); // the logger's Done / Now / Up next groups, Finish exercise, swap and move, pop-up set edits (2026-12-08); prints its own PASS line, and sets a failing exit code itself
require('./test-logger-coach.cjs'); // the logger's run D2 (2026-12-09): the Done line in runs, change from last time, rest tone, Why this target, Next time, share card, picker lists; prints its own PASS line, and sets a failing exit code itself
require('./test-rir.cjs'); // RIR in the set row (Feel plan, 2026-12-21): F, 1, 2, 3+, F saved as 0, an old 4 read as 3+, RIR required on a working set; prints its own PASS line, and sets a failing exit code itself
require('./test-history.cjs'); // personal bests (records.js) and weekly sets per muscle (weekly-sets.js); prints its own PASS line, and sets a failing exit code itself
require('./test-muscle-stimulus.cjs'); // the muscle stimulus figure (muscle-stimulus.js, 2026-12-09): weights, scale, ramp, contrast; prints its own PASS line, and sets a failing exit code itself
require('./test-nutrition-history.cjs'); // the Nutrition view of History (nutrition-history.js) and its read (nutritionStorage.readHistoryLog in nutrition-storage.js); prints its own PASS line, and sets a failing exit code itself
require('./test-photos.cjs'); // progress photos (nutrition-data.js), the ZIP file (nutrition-zip.js), the schema and the backup reminder's food-part mark (2026-12-05); prints its own PASS line, and sets a failing exit code itself
require('./test-food-search.cjs'); // the Open Food Facts search (nutrition-online.js) and fibre and net carbs (2e); prints its own PASS line, and sets a failing exit code itself
require('./test-food-units.cjs'); // units (conversions, the display note, the older app meeting them) and the food database (USDA list, local search, brand results as you type, the build script); prints its own PASS line, and sets a failing exit code itself
require('./test-food-edit.cjs'); // editing a food as you log it, Save as my food, meal totals, the spelling-forgiving search and the older app meeting them (2026-12-09); prints its own PASS line, and sets a failing exit code itself
require('./test-barcode.cjs'); // barcodes (nutrition-barcode.js), a food's barcode through the backup and main's frozen code, and the reader's own offline cache (2f); prints its own PASS line, and sets a failing exit code itself
require('./test-start-flow.cjs'); // the one way to start a workout (start-flow.js) and the tab list (app-navigation.js), 2026-12-08; prints its own PASS line
require('./test-discard-sheet.cjs'); // the logger's Discard workout question (discard-sheet.js, Feel run F3, 2026-12-21); prints its own PASS line
require('./test-page-moves.cjs'); // the depth rule (pageMove in app-navigation.js): push, reverse push or fade for every pair of pages, the logger's rise and lower (Feel plan, Release 2 prototype, 2026-12-21); prints its own PASS line
require('./test-serve.cjs'); // the local server (serve.cjs): the app's own files only, no crash on a bad path (review F4 S6, 2026-12-21); prints its own PASS line, and sets a failing exit code itself
require('./test-motion.cjs'); // springs and draggable sheets (motion.js, sheet-motion.js), 2026-12-19; prints its own PASS line, and sets a failing exit code itself
require('./test-app-shell.cjs'); // "+" after an update, the install icons, theme-color and the Content Security Policy (2026-12-09); prints its own PASS line
require('./test-offline.cjs'); // the offline worker, offline-guides.json and Download all guides (library-offline.js), 2026-12-09; prints its own PASS line, and sets a failing exit code itself
require('./test-home-previews.cjs'); // Home's Last workout preview (top lift, "vs last time") and first-open welcome (home.js), 2026-12-09; prints its own PASS line
require('./test-home-week.cjs'); // Home's week line, the Last week card and Repeat (home-week.js, weekly-sets.js, start-flow.js), 2026-12-19; prints its own PASS line
require('./test-first-run.cjs'); // the first run (first-run.js) and the targets setup's screens (target-steps.js), 2026-12-19; prints its own PASS line, and sets a failing exit code itself
require('./test-progress-page.cjs'); // the Progress tab's Body | Workout | Nutrition sections (progress-data.js and the page's wiring), 2026-12-09; prints its own PASS line, and sets a failing exit code itself
// The app's font (2026-12-08): the WOFF2 the pages load holds the TTF master's tables byte for byte. After changing the
// TTF, run node tools/make-woff2.cjs.
{
  const { readSfnt, readWoff2 } = require('./make-woff2.cjs');
  const ttf = readSfnt(fs.readFileSync(path.join(root, 'assets/type/PlusJakartaSans.ttf'))).tables;
  const woff2File = fs.readFileSync(path.join(root, 'assets/type/PlusJakartaSans.woff2'));
  assert.equal(woff2File.length % 4, 0, 'the WOFF2 ends on a 4-byte boundary, or browsers reject it (node tools/make-woff2.cjs)');
  const woff2 = readWoff2(woff2File);
  assert.deepEqual(woff2.map(table => table.tag).sort(), ttf.map(table => table.tag).sort(), 'the WOFF2 has the TTF\'s tables (node tools/make-woff2.cjs)');
  for (const table of ttf) assert.ok(woff2.find(other => other.tag === table.tag).data.equals(table.data), `WOFF2 table ${table.tag} matches the TTF (node tools/make-woff2.cjs)`);
}
console.log(`PASS: homepage, ${profiles.length} unique linked profiles, ${refs} local references, source JavaScript syntax, profile/card tags, skip navigation, brand links, rotation markup/script order and JSON inputs.`);
