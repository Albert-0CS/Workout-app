# Progress page (track P): review 2

Reviewer 2, 2026-12-13. Focus: data safety of moving Body from the Nutrition tab to Progress, correctness of the new logic, regressions. The work reviewed is the uncommitted worktree `C:\Claude\.worktrees\progress-page` against `main` c262570. No app file was edited.

## Verdict

The move is safe for saved data. Body on Progress runs the same two files (`nutrition-progress.js`, `nutrition-photos.js`; wording changes only) on the same storage code (`nutrition-storage.js`, `nutrition-data.js`, `nutrition-zip.js`, `workout-storage.js`: no diff against main), and an update from main with real Body data read back identical in every store and key. Two things must be fixed before it ships: two empty-state buttons have invisible labels, and the new files are not in the offline set while the test that guards this was relaxed.

## What was run

| Check | Result |
| --- | --- |
| `node tools/verify-project.cjs` in the worktree | Pass (exit 0). It prints a NOTE that 7 `progress-*` files are not in `shellFiles` (M2). |
| `p-progress-page`, `p-progress`, `p-photos`, `p-history`, `p-fat-goal`, `p-day-extras` (worktree served at 127.0.0.1:8323) | All pass (exit 0). |
| `p-nutrition` | Run 1: all 1,298 expectations pass; exit 1 only from one console line, its optional probe of `/old/nutrition.html`, a 404 on my scratch server (the check prints "no /old/ copy on this server"). Runs 2 and 3, with `/old/` served, stopped at expectation 903, "the brands part is brought into sight" (`s-food-db.cjs:158`, the food search's scroll 300 ms after brand rows show). That step is a timing flake on this machine and not P's: the same check failed at the same step on main itself (c262570) and passed on the worktree in the next run. So there is no full clean exit 0 of `p-nutrition` from this review; the lead should run it once more on a quiet machine. |
| Update from main (scratch `p2-update.cjs`, main from `git archive c262570`, then this worktree at the same address, with the service worker) | Pass, details below. |
| `progress-data.js` against `weekly-sets.js` and track S's `muscle-stimulus.js` (170edc7), every day 2026-01-01 to 2028-01-05, in four time zones | Pass, 9,066 frames each. |
| Scratch merge P + N, then + S (`git merge-tree` and a real merge in the scratchpad) | One conflict: `service-worker.js` `shellVersion` (expected; restamp). Everything else merges by itself. |
| Scratch merge with `muscle-stimulus.js` and its CSS wired into `history.html` | Figure, list and the three time frames work, no page error, no CSP violation. `p-progress` on that tree (Body on N's `nutrition-data.js`): pass. `p-progress-page` on that tree: fails at its "without muscle-stimulus.js" step, as it must once the file is wired (S5). |
| `verify-project.cjs` on the scratch merge | Not usable: the scratch clone checks files out with CRLF, which trips the catalog fingerprint. Run it after the real merge. |

Scratch files: `C:\Users\alber\AppData\Local\Temp\claude\228ea1fcc1fcb7ea\cf83df4a-635d-45f0-87be-4ad925d334d8\scratchpad\review-p2\` (`tools\p2-update.cjs`, `tools\p2-data.cjs`, `tools\p2-wired.cjs`, `shots\`, `checks\`).

### The update from main, in detail

On main (375 x 812, through the page as a phone would): 4 weigh-ins, a goal weight, a body fat reading, a body-fat goal, waist and hips, 2 photos, a photo ZIP, a backup. Then the worktree at the same address:

- The first open after publishing still serves main's saved copy; once the new worker is active, `nutrition.html?view=progress` lands on `history.html?view=body` with Body pressed.
- Body shows exactly what main showed (same headline, goal, body fat, body-fat goal, waist, hips, "Show photos (2)", "2 photos not exported yet"); both pictures decode.
- Storage after opening Progress: database version 1 and every store's key path and indexes unchanged; all 9 stores read the same (photo bytes compared by hash); every old `localStorage` key reads the same; one new key, `workout-optimizer:progress-view`.
- Old addresses: `history.html?view=nutrition` opens Nutrition, `?view=workouts` opens Workout (address becomes `?view=workout`), `?view=body` Body, no `view` the section used last, an unknown `view` the section used last. `?view=workouts&program=abc` keeps `program`. Back after the redirect goes to the page before it, never into a loop. The Nutrition tab's last weigh-in row opens Body and Back returns to the Nutrition tab. `window.foodTab` is still there on the Nutrition tab for `nutrition-scan.js`.
- Photos: main's ZIP imported here ("No photos were added. 2 were already here."; into an empty browser "Added 2 photos."). A ZIP made here imported on main ("Added 3 photos."). Saving the ZIP and answering "Yes, it saved" clears the not-exported count (the exported marks).
- New writes on Progress: a weigh-in, a changed waist (sheet opens with focus inside, a double-tapped Save writes once, the toast has Undo and Undo puts 34 in back, focus returns to "Log waist"), a third photo.
- Backups: a backup made here has the same top-level and `nutrition` keys and version 2 as one made on main. Main's backup restored here ("Restored 4 weigh-ins, 3 measurements and your nutrition settings") and Body showed main's numbers. Then back on main at the same address: main's Body view shows everything the new side wrote (5 weigh-ins, waist 33.5 in, 3 photos), opening it changes no store, the new key is ignored, and the new side's backup restores on main ("Restored 5 weigh-ins, 3 measurements and your nutrition settings").
- With no signal: see M2.

One thing in that run that is not a defect: two ZIPs of the same photos are not byte-identical (the export time is in the file).

## Must

### M1. The empty states' main buttons have no visible label

`history-page.css:4` (`.history-page-lead a { color: var(--primary); }`) is more specific than `.button-primary { color: var(--on-primary) }` (`styles.css:232`). P turned the empty state's text link into a primary button inside that paragraph (`history-page.js:163`, class `button button-primary history-start`; on main it was `history-link`), so its text is teal on teal: computed `color` and `background-color` are both `rgb(45, 212, 191)`. Screenshot: `shots\f-empty-workout.png`.

Failure: a new user opens Progress. Under "No workouts yet..." there is a blank teal box. The same on Nutrition: "Log food" (`progress-nutrition.js:89`, same class, inside `[data-nh-lead]`, also a `.history-page-lead`). This is the first thing a new user sees on two of the three sections, and it breaks the 4.5:1 rule. The browser check did not catch it (it checks size and position, not colour).

Fix: `history-page.css:4-5` to `.history-page-lead a:not(.button)` (both lines). Add to `p-progress-page.cjs`: the computed `color` of `.history-start` differs from its `background-color` in both empty states.

### M2. Progress does not work offline, and the test that would say so now only prints a note

`service-worker.js:48-74` (`shellFiles`) lists none of `progress-body.css`, `progress-data.js`, `progress-workout-stats.js`, `progress-muscles.js`, `progress-nutrition.js`, `progress-body-ui.js`, `progress-page.js` (and, after the merge with S, `muscle-stimulus.js` and `muscle-stimulus.css`). `tools/test-history.cjs:325-328` used to fail when `history.html` loaded a file outside the offline set; it now lets these seven through and prints "NOTE: not yet in the offline list". `service-worker.js` is track D3's, so leaving the edit for the merge is right, but as it stands `verify-project.cjs` passes with a page that is broken offline.

Failure (reproduced, `shots\d-offline-progress.png`): the update is installed, the phone has no signal, the user opens Progress. `history.html` comes from the saved set, the seven files do not. `window.progressData` and `window.foodTab` are undefined: the Body | Workout | Nutrition switch does nothing, Body never draws, the stats and muscles are missing. The weigh-ins, measurements and photos cannot be seen or added until there is a signal. On main Body worked offline.

Fix, at the merge (lead): add the seven files and S's two to `shellFiles`; delete the `notYetInShell` list in `tools/test-history.cjs` so the assertion is strict again; run `node tools/stamp-offline.cjs`. Check with the worker: offline, `history.html?view=body` draws the weight card.

## Should

### S1. Body no longer notices a new day while it stays open (regression)

On main `nutrition.js:174-193` (`checkToday` on `focus`, every 30 s, on `pageshow`) called `foodProgress.open()` on a date change. On Progress nothing does: `nutrition-progress.js:54-56` reads again only on `storage`, `visibilitychange` and a back/forward return.

Failure: Body is left open and visible past midnight (a phone on a stand, a desktop tab). The weigh-in form still has yesterday as its date and its `max` (`nutrition-progress.js:135`). The user types this morning's weight and taps Save: it is saved on yesterday's date, replacing yesterday's weigh-in if there was one (the Undo toast lasts 6 s). Picking today by hand is refused with "Pick a date up to today." (`:146`). The same stale date is the default in the body fat and measurement sheets.

Fix, in P's files: in `progress-page.js` keep the day (`nutritionData.dayKey()`), and on `focus` and every 30 s, when it changed and Body is shown and no sheet is open, call `window.foodProgress?.open()`. Browser check: stub `nutritionData.dayKey` to tomorrow, wait, the date field's `max` is tomorrow.

### S2. Links that mean "the workouts" can open Body or Nutrition

With no `view`, the page opens on the section used last (`progress-page.js:47`, `progress-data.js:27-32`). That is right for the tab bar. It is wrong for links whose words promise workouts:

- `workout.html:232` and `:245` (the summary's and the deleted screen's "All workouts →", `href="history.html"`; lines 250 and 263 in D2's worktree, unchanged there).
- `assisted-dip.html:87`, `assisted-pull-up.html:87` ("the workouts are in All workouts").
- Any bookmark of `history.html?program=<id>` or `history.html?program=<id>#history-scope` (main's Home linked this as "All stats for this program →").

Failure: the user last looked at Body, finishes a workout, taps "All workouts →" on the summary and lands on the weight chart.

Fix: (a) in P's file, `progress-page.js:47`: when there is no `view` and the address has `program` or the hash is `#history-scope`, open Workout. (b) Needs at merge: `workout.html` (D2) both links to `history.html?view=workout`; the two retired pages the same (lead).

### S3. Home still tells people the photos are in "Nutrition, Progress"

`home-data.js:149` and `:295` (lines 57 and 202 in track H's worktree, unchanged there): "Export them on their own from Nutrition, Progress." and "Bring them back with Import photos in Nutrition, Progress." After this run there is no such place. These lines are shown after every backup download with a photo saved and in every restore confirm, which is when someone is looking for their photos.

Fix, Needs at merge (H's file): "from Progress, Body" and "with Import photos in Progress, Body". `tools/test-photos.cjs` only checks the first sentence, so it keeps passing.

### S4. `chart.js` should be fixed, and the wrapper removed (ruling)

`progress-body-ui.js:251-267` replaces `SVGElement.prototype.setAttribute` for the length of each `renderLine` call, because `chart.js:263`, `:269` and `:277` set `style` attributes, which the new Content Security Policy refuses. It works (no violation in any check; `chart.js` sets no style attribute outside the synchronous draw), and it is scoped. It is still a patch on a browser prototype to work around three lines in our own file.

Ruling: at the merge D1 changes those three `svgEl(... style: '...')` calls to set the properties through `element.style` (or to classes in `chart.css`), and the wrapper is deleted. If `chart.js` cannot change in this run, the wrapper stays as it is; it does no harm when `chart.js` is already fixed.

### S5. Wiring `muscle-stimulus.js` at the merge breaks P's own browser check

`history.html` has no tag for `muscle-stimulus.js` or `muscle-stimulus.css` (the lead wires them; P falls back to a neutral figure and its own count, which works). With both tags added in the scratch merge the page is right, but `p-progress-page.cjs:239` fails: "without muscle-stimulus.js the figure stays neutral: expected 0, got 8". The check assumes the real file is absent and switches a stand-in on with `P_STUB`.

Fix at the merge: add `<link rel="stylesheet" href="muscle-stimulus.css">` and `<script src="muscle-stimulus.js" defer></script>` before `progress-muscles.js`; in `p-progress-page.cjs` get the "without" case by holding the script back (`Fetch.requestPaused`, as `p-progress.cjs` holds `nutrition-progress.js` back) and run the "with" case on the real file; add a line to `tools/test-progress-page.cjs` that `history.html` loads `muscle-stimulus.js` before `progress-muscles.js`.

### S6. `AGENTS.md` still describes the old places

No change to `AGENTS.md` in the worktree. "History page" still describes the two-way Workouts | Nutrition switch, "Sets per muscle" with amber and cyan paint and the time-frame graphs; "Nutrition tab" still describes Day | Body and `?view=progress`. The next agent reads these as house rules. Fix at the merge (lead): rewrite those paragraphs from P's report, including the new device-only key `workout-optimizer:progress-view`, `progress-body-ui.js` as the second copy of the sheet and toast helpers, and that Body now opens the food database on `history.html` (the Nutrition section still only reads).

## Could

- **Toast when leaving Body.** Main cleared the toast on a view switch (`nutrition.js` `showView`). On Progress an Undo toast from Body stays up to 6 s over Workout or Nutrition. Undo still works. Clear it in `progress-page.js` when the section changes.
- **Two copies drifting.** N changed its own copy in this run: the toast leaves with a 140 ms exit (`.toast.is-leaving`), `.field` got `align-content: start`, and focus return has its own implementation. `progress-body-ui.js` and `progress-body.css` have none of these, so the same sheet and toast behave slightly differently on the two tabs. `nutrition.css` (from about line 270) also keeps Body's rules, now unused there. Bring the copies in step after the merge; one shared file is a later job.
- **A food database that never opens.** Main showed "taking too long to open" after 5 s and "The app was updated. Reload to continue." on a newer database. On Progress a blocked open leaves "Reading your progress…" with no end, and a newer database gets the general "could not be read" line. Add a 5 s line in `progress-body-ui.js`.
- **The redirect's place.** `nutrition.js:48` runs after `state` is built with `D.dayKey()`. Moving it to the first line of the function makes the old address redirect even if `nutrition-data.js` failed to load.
- **Focus after a save** (`progress-body-ui.js:124-132`). For 4 s after a sheet closes, any redraw of the cards while focus is on the page focuses the opener's replacement and scrolls to it. Pass `{ preventScroll: true }`.
- **`Intl.DateTimeFormat.prototype.formatRange`** (`progress-data.js:63`) needs Safari 14.1. Older ones throw and the muscles section does not draw. Fall back to two formatted dates.
- **For track S, seen in passing:** after a step back the figure had 9 canvases for a moment where it has 8 at rest (read 600 ms after the tap). Not checked further.

## Checked and found right

1. **Same stores and keys.** `nutrition-progress.js` and `nutrition-photos.js` differ from main only in five sentences, a comment and one `style` attribute moved to the style object. They call the same `nutritionStorage` functions (`allMeasurements`, `changeMeasurements`, `readSetting`/`saveSetting` for `goal`, `fatGoal`, `profile`, `targetFor`, `allPhotos`, `addPhoto`, `deletePhoto`, `restorePhoto`, `photoImage(s)`, `markPhotosExported`, `importPhoto`, `photoIdsHere`) and `workoutStorage.saveBodyweight` / `removeBodyweight` / `readBodyweight` / `readUnit`. Home's backup code is untouched.
2. **The helpers.** Diffed against main's `nutrition.js`: `h`, `put`, `toast`, `clearToast`, the Undo handler, `saveFailed`, `once` (the busy guard), `actions`, `action`, `field`, `numberInput`, `choice`, `fitKeyboard`, the row observer and the dirty-sheet rules are the same code. Differences, all sound: no menu dialog in `placeToast`; no brand-search cancel in `show`; `begin` has no day to fix and `top` no "For Tuesday" line (every Body call passed its own line already); `h` sets a `style` through the style object; focus returns to the opener; `refreshDay` does nothing (there is no day screen on the page, and the Nutrition tab reads again when it is opened or returned to).
3. **What Body took from `nutrition.js`.** Unit and weigh-ins through `workoutStorage`; targets, profile, goal and body-fat goal read by `nutrition-progress.js` itself; the database opens on demand (`run` calls `open`), so no `S.open()` at start is needed; another window updating the database is said in the Body box; the storage keep request is `nutrition-photos.js`'s own and still fires (`p-photos` counts it). `nutrition-data-changed` is Home's own event and never concerned Body. Only the day rollover was lost (S1).
4. **The Nutrition tab.** The redirect, the stand-ins for `[data-views]` and `[data-progress]` (always hidden, so the leftover `foodProgress?.open()` calls never run), `showView('progress')` now a link, `window.foodTab` kept. Nothing else on the tab references `WorkoutChart`, `nutritionZip`, `foodPhotos` or the removed markup. In the scratch merge with N, N's new uses of `state.view`, `views` and `dock` work with the stand-ins, the merged file parses, the day screen opens and `foodTab` is there.
5. **`progress-data.js`.** Weeks are Monday to Sunday on UTC day numbers, so no clock change moves a day (same in New York, Auckland, Berlin and local time); across year ends the frames touch with no gap or overlap; every frame is two `'YYYY-MM-DD'` strings, both days counted, which `muscleStimulus.compute` accepts (it throws on a Date, a time stamp, `2026-12-7` and `12/07/2026`); the earliest step back always holds the first workout. `rangeSets` equals `weeklySets.weekSets` for a week, the sum of the cut weeks for 4 weeks and a month, and `muscleStimulus.compute` for all three, including workouts, sets and unknown counts. The condensed box lists only muscles with whole sets as a main muscle: never a helper-only muscle, never a part set, no helper words. A day with nothing logged is `null` in every column, a logged day of 0 kcal counts as logged, averages and the average target are over logged days only.
6. **The stats copied from `home.js`.** `periodBuckets`, `weekStreak`, the metrics, the range line, the bests filter and the bucket taps are main's code. Program scope moved from Home's "Stats for" to the page's Show picker with the same filter (`programId` and `programDayId`). Personal bests still come from every workout through `records.js`, then those in the workouts shown; `records.js` sorts by date and finish time itself, so the page's re-sort by date cannot change them. New: the number for the period before, beside each lead figure.
7. **The new key.** `workout-optimizer:progress-view` holds `body`, `workout` or `nutrition`, is written on every section change, read once at load, guarded for a browser that refuses storage, never in a backup. No code on main lists `localStorage` keys, so the old app ignores it (confirmed by serving main again).

## Rulings on open decisions

- **Opens on the section used last; an explicit `view` always wins; an unknown `view` falls back to the last one.** Keep, with S2's exception for `program` and the "All workouts" links.
- **`?view=workouts` always opens Workout**, even when the last section was Body. Keep: every old link with it meant the workouts.
- **The redirect drops other parameters** (`?view=progress&add=1` becomes `history.html?view=body`). Keep.
- **Body's helpers as a second copy** (`progress-body-ui.js`, `progress-body.css`). Accept for this run, as the brief's contract says. Do not try to share them at the merge.
- **The offline list left for the merge.** Right call for file ownership; the relaxed test is the part to undo (M2).
- **The CSP wrapper.** Stopgap only (S4).
- **"Last 4 weeks" includes this week** and "This month" is the calendar month. Keep; the range is printed beside it.
- **`refreshDay` does nothing on Progress.** Keep.

## Decisions worth the owner's attention

1. **Progress opens where you left it.** The tab opens on Body, Workout or Nutrition, whichever you used last on that phone, not always on Workout. Links that name a section open that section.
2. **Body is no longer on the Nutrition tab at all.** The only way there from Nutrition is the "Last weigh-in" row; the old address forwards. Home's weigh-in form is also gone (track H), so Progress, Body is now the one place to weigh in.
3. **Your photos' export and import moved with Body.** Home's backup messages must say "Progress, Body" (S3); today they would send you to a place that no longer exists.
4. **Until the merge adds the new files to the offline set, Progress needs a signal** (M2). After the fix it works offline as before.
5. **The sheet and message code now exists twice** (Nutrition tab and Progress). They already differ in small ways after this run. Worth one cleanup run later.
6. **The stats show the period before beside each number**, and a part week is compared with a full last week. The owner may prefer "so far" wording or a like-for-like comparison.

## Not done

- No clean exit 0 of `p-nutrition` (see the table: one run complete with a 404 from my server, two stopped by a flaky step that also fails on main).
- `verify-project.cjs` was not run on a merged tree (line endings in the scratch clone).
- Nothing was checked on a real iPhone; every browser check ran in headless Edge at 375 x 812 and 320 x 568.
