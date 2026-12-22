# Images, offline worker, tab bar, fonts, security policy, publishing

## Images

The PNGs at the project root are masters.
They stay on this computer and are not published (`.gitignore`).
Pages, scripts and CSS use WebP copies only: `<name>.webp` (up to 1200 px) on profiles and the anatomy figure, and `thumbs/<name>.webp` (up to 480 px) on library cards, the logger and the picker.
After adding or replacing a PNG, run `node tools/make-images.cjs`.
It converts only new or changed masters with headless Edge or Chrome, points the references at the copies and rewrites `thumbs/offline-images.json`, the list the offline worker saves at install.
`verify-project.cjs` fails on any PNG reference outside `assets/` and on an out-of-date thumbnail list.
The app icons in `assets/` stay PNG.

## Offline and publishing

`service-worker.js` serves the app's own pages, scripts and styles (its `shellFiles` list) from a saved set at once, with no network wait, so tab switches are instant.
The set is named by `shellVersion`, a fingerprint of those files.
**After changing any of them, run `node tools/stamp-offline.cjs` before publishing**, or phones keep the old set; `verify-project.cjs` fails until you do.
A new fingerprint makes phones download the whole new set in the background and use it from the next page opened.
Exercise pages and pictures keep the network-first behavior with the 3 s weak-signal fallback.
The barcode reader (`vendor/zxing-0.23.0.min.js`, 362 KB) is deliberately **not** in `shellFiles`: it has its own cache named by its version (`barcode-zxing-0.23.0`), filled in the background after install, on opening `nutrition.html` with a signal and on first use, answered from there first and kept across app versions by `activate`;
a new reader version is a new file name and a new cache name, in `service-worker.js` and `nutrition-barcode.js` (`library`) together (`tools/test-barcode.cjs` checks they agree).
The generic food list (`data/usda-foods-2026-10-29-2.json`, about 0.9 MB, D186, D189) is kept the same way, in `food-usda-2026-10-29-2` (`foodDataCache`, `foodDataFiles`), named by the data's version in `service-worker.js` and `nutrition-local.js` together (`tools/test-food-units.cjs` checks they agree).
Each page change has one move ("Page moves" below), and `app-navigation.js` is `blocking="render"` so the tab bar is there at first paint.
**The tab bar** (since 2026-12-08): Home, Nutrition, Progress (`history.html`), Program and Library on the left and a round teal **+** (`.app-start`, named "Start a workout", 52 px in the phone bar, 44 px in the header) on the right;
Log left the bar, the logger marks no tab, a profile marks Library. "+" runs `start-flow.js`, fetching it, `program.js` and `workout-storage.js` on pages that don't load them (all in `shellFiles`);
if one fails or doesn't answer within 3 s, it opens `workout.html` as it is (it resumes a workout in progress and otherwise opens an empty workout held in memory, which saves nothing until its first exercise).
On the logger with a workout open (an empty one held in memory included), "+" is named **Add exercise** and opens Add exercise through `window.workoutLogger.addExercise()` before anything is fetched; `workout.js` keeps the name in step (`labelPlus`) as the workout opens and finishes, and when it gives false the usual flow follows (since the merge of `logger-redesign` and `nav-home`, 2026-12-08).
The sheet ignores presses for 400 ms after it opens (on a phone Cancel sits under "+", so a double tap would close it), closes on a press outside its box (not on its own padding), and closes on `pagehide`, so Back never shows a stale sheet.
The phone bar keeps its 62 px height, so `--app-tabs-offset` (78 px plus the safe area, used by `workout.css` and `nutrition.css`) is unchanged; below 360 px the tabs show icons only, each label kept in the page, hidden from sight, as the tab's name (`.app-tab-label`).
In the header (701 px up) the tabs lose their icons below 900 px, and on a profile, whose header keeps its History link, the brand shows its mark only from 701 to 999 px.
The list and the marking rule are pure in `app-navigation.js` (`destinations`, `currentTab`), tested by `tools/test-start-flow.cjs`.
**Type**: one family, Plus Jakarta Sans, shipped as `assets/type/PlusJakartaSans.woff2` (made from the TTF master by `node tools/make-woff2.cjs`, which keeps every table byte for byte; `verify-project.cjs` checks they match) and preloaded by Home, Progress, Program, Library, the logger and Nutrition;
the TTF stays as the master and the second `src`, and in `shellFiles` for this release (the lead's ruling, review 2 S2: an iPhone that rejects the WOFF2 still has the font offline; drop it once the phone check at the top of `planning/font-preview.html` passes).
The tool pads the file to a 4-byte boundary (browsers reject it otherwise) and `verify-project.cjs` fails on an unpadded file.
Weights follow one rule (2026-12-08): `--weight-title` 700 for titles, headings and large display numbers, `--weight-text` 400 for everything else, `--weight-control` 600 only for buttons and tab labels.
Publishing is a commit and push of `main`; GitHub Pages redeploys in about a minute.
On this Mac git is on PATH; Node is in `~/.nvm/versions/node/`.
**Every file a saved page needs is in `shellFiles`** (2026-12-17): `tools/test-offline.cjs` reads the tags of every saved page, `url()` and `@import` in saved styles and the `.js` and `.css` names in saved scripts, and fails on one that is missing; only the worker itself, the barcode reader and the food list (caches of their own) are let through.
**All exercise guides offline** (2026-12-09): the library's Guides offline card (`library-offline.js`) saves every guide and its pictures (211 guides, about 23 MB) when you tap Download, into `guidesCache` (`guides-v1`), which the worker only reads and which app updates keep.
`offline-guides.json`, written by the same `stamp-offline.cjs`, lists each guide's files with a size and a short hash, so only missing or changed files are fetched; **run the stamp after changing a profile or a picture too**, or `test-offline.cjs` fails.
When the phone runs out of space, guides are taken off again, this run's first and then earlier ones, until about 6 MB is free for an app update, and the card says how many (`savedOrder`, `giveBack`; `gaveBack` in the record keeps the words for the next visit).
**About** (`about.html`, linked from Home's Your data) says what the app does and where data lives, and marks no tab.
**Content Security Policy**: every page carries the same line (profiles also allow style attributes, for the figure's hotspots), checked exactly by `tools/test-app-shell.cjs`; so no inline script, no `<style>`, and no style attribute written by a script on an app page (`element.style` is fine).
Only `https://world.openfoodfacts.org` may be reached.
