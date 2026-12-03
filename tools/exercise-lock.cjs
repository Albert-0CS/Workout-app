// The exercise ID lock (added 2026-12-02). Saved workouts point at exercises by ID (the profile file name, such as
// romanian-deadlift), so an ID that leaves the catalog would orphan every set logged under it.
// tools/exercise-ids.lock.json holds every ID the catalog has had, and verify-project.cjs fails if one goes missing.
//
//   node tools/exercise-lock.cjs            check the lock against library.html (verify-project.cjs does this too)
//   node tools/exercise-lock.cjs --update   add the catalog's new IDs to the lock
//
// --update only ever adds. It never drops a locked ID: removing an exercise on purpose means moving its ID by hand
// from "ids" to "retired", with the reason, as was done for Assisted Dip and Assisted Pull-Up (EXPANSION_REVIEW.md, P9).
// A retired ID is never added back by --update, and the check fails if one returns to the catalog, so it can't come
// back by accident. To bring one back on purpose, move it from "retired" to "ids" by hand.
const fs = require('node:fs');
const path = require('node:path');

const root = path.resolve(__dirname, '..');
const lockFile = path.join(__dirname, 'exercise-ids.lock.json');

// The catalog's IDs, in library order: each card's profile link without .html (as exercise-catalog.js reads them).
const catalogIds = html => [...html.matchAll(/class="exercise-result-link" href="([^"]+)\.html"/g)].map(match => match[1]);

// Compares a lock with the catalog's IDs. Pure.
// Gives { ok, missing, added, revived, clash }: missing are locked IDs the catalog lacks (a failure), added are new
// catalog IDs not locked yet (only reported), revived are retired IDs back in the catalog (a failure), and clash are
// IDs both locked and retired (a failure).
function checkLock(lock, ids) {
  const locked = Array.isArray(lock?.ids) ? lock.ids : [];
  const retired = Object.keys(lock?.retired ?? {});
  const catalog = new Set(ids);
  const missing = locked.filter(id => !catalog.has(id));
  const added = ids.filter(id => !locked.includes(id) && !retired.includes(id));
  const revived = retired.filter(id => catalog.has(id));
  const clash = retired.filter(id => locked.includes(id));
  return { ok: !missing.length && !revived.length && !clash.length && Array.isArray(lock?.ids), missing, added, revived, clash };
}

// The lock with the catalog's new IDs added, sorted. Never drops an ID and never adds a retired one. Pure.
function updateLock(lock, ids) {
  const retired = lock?.retired ?? {};
  const locked = Array.isArray(lock?.ids) ? lock.ids : [];
  const next = [...new Set([...locked, ...ids.filter(id => !(id in retired))])].sort();
  return { ...lock, ids: next, retired };
}

// The failure message for verify-project.cjs, or '' when the lock holds.
function explain(result) {
  const lines = [];
  if (result.missing.length) lines.push(`Exercise IDs missing from the catalog: ${result.missing.join(', ')}. Saved workouts point at these IDs. ` +
    'Put the exercise back in library.html, or, if it was removed on purpose, move its ID from "ids" to "retired" in tools/exercise-ids.lock.json with the reason.');
  if (result.revived.length) lines.push(`Retired exercise IDs are back in the catalog: ${result.revived.join(', ')}. They were removed on purpose. ` +
    'If bringing one back is intended, move it from "retired" to "ids" in tools/exercise-ids.lock.json.');
  if (result.clash.length) lines.push(`IDs both locked and retired in tools/exercise-ids.lock.json: ${result.clash.join(', ')}.`);
  return lines.join('\n');
}

const readLock = () => JSON.parse(fs.readFileSync(lockFile, 'utf8'));
const readCatalog = () => catalogIds(fs.readFileSync(path.join(root, 'library.html'), 'utf8'));

module.exports = { catalogIds, checkLock, updateLock, explain, readLock, readCatalog, lockFile };

if (require.main === module) {
  const lock = readLock();
  const ids = readCatalog();
  if (process.argv.includes('--update')) {
    const next = updateLock(lock, ids);
    const added = next.ids.filter(id => !lock.ids.includes(id));
    fs.writeFileSync(lockFile, JSON.stringify(next, null, 2) + '\n');
    console.log(added.length ? `Added to the lock: ${added.join(', ')}` : 'Nothing new to add.');
  }
  const result = checkLock(readLock(), ids);
  if (result.added.length) console.log(`New exercise IDs, add to the lock (node tools/exercise-lock.cjs --update): ${result.added.join(', ')}`);
  if (!result.ok) {
    console.error(explain(result));
    process.exitCode = 1;
  } else console.log(`PASS: ${readLock().ids.length} locked exercise IDs are all in the catalog`);
}
