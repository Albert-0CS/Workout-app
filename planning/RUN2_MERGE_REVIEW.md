# Step A, review 1: is the paused update safe to release?

Reviewer 1 (saved data, offline, the update itself). 2026-12-17. Reviewed: the working files of `run2-merge` (the uncommitted edits on `086b697`, offline version `49f1299489`) against the phone's version (`c262570`, offline version `15e6b161c5`). No app file was edited and nothing was committed. Scripts and logs: `/private/tmp/claude-501/s/432179624025/scratchpad/r1a` and `/private/tmp/claude-501/s/432179624025/scratchpad/checks`.

## Verdict

**Safe to release, on two conditions.** No Must. In every case I ran, the phone's saved data came through byte for byte, the update either installed whole or not at all, and the old version read what the new one wrote.

1. **The uncommitted edits are part of what was tested.** The commit that is pushed must hold all of them. Without `service-worker.js:80-81` (the seven Progress files in the offline list) the Progress tab does not open without a signal.
2. **Any later change to a saved file needs a new stamp and the update checks again.** Review 2's fix (M1) edits `workout.html`, and the `writeTogether` patch edits `workout-storage.js`. After them: `node tools/stamp-offline.cjs`, `verify-project.cjs`, `phone-update.cjs` and `d3-sw-update.cjs`. `verify-project.cjs` fails on a missing stamp (I tried it).

## What I ran (real results)

| Check | Result |
| --- | --- |
| `node tools/verify-project.cjs` | Passes, exit 0, 12 s. |
| `phone-update.cjs` and `d3-sw-update.cjs` at `/` | Both pass: 14 pages opened on the new version with every saved byte unchanged, both versions read the same data, backups restore whole both ways. |
| Both again under `/Workout-app/` (scratch copies, cache names taken from the address) | Both pass. |
| The update lands mid-workout, page left open, under `/Workout-app/` (`r1a/s1-midworkout.cjs`) | Passes. The old logger keeps logging after the new worker takes over, its "+" still opens Add exercise, a reload gives the new logger on the old draft, a third set and Finish save one workout of three sets, the draft is cleared. No page errors. |
| Going back to `c262570` as a revert would (old files at the same address, nothing unregistered) | Passes. The old worker installs and removes the new offline set, seven old pages open with no errors, the old summary reads the workout the new version saved, every saved byte is the same. |
| One visit with a signal, then none, under `/Workout-app/` (`r1a/s2-offline.cjs`) | Passes. The one visit saves 83 files, 211 thumbnails, the food list and the barcode reader. Home, "+", the logger (211 exercises with pictures, a set, Finish, the summary), Nutrition, Progress in all three sections, Program, Library, About (shows `49f1299489`) and the offline page: no failed file, no policy report, no page error. A profile never visited shows "This page needs a connection". |
| The download cut half way, answered 500, or one file missing (`r1a/s3-interrupted.cjs`) | Safe. The old version stays in charge with its 67 files and its pages keep opening. With the files back, the next check installs all 83. Thumbnails, the food list and the reader failing do not stop the update. |
| A nearly full phone (`r1a/s4-full.cjs`, space capped at use + 300 KB) | Safe. The update does not install and the old version keeps working (a set and a food entry saved). With room again the update goes through and the draft made meanwhile resumes. On the new version with no room, a set, Finish and Quick add still save; Download all guides stops with "This phone ran out of space". |
| Old pages with new scripts, and new pages with old scripts (`r1a/s5-mixed.cjs`) | No saved byte moves in either mix, on six pages each. What the screen shows is in C1. |
| Content Security Policy | All 221 pages carry a policy: the strict line on the 8 main pages, the profile line on 213. No script sets a style attribute, builds markup with one, or uses `eval`; the barcode reader has none either. No policy report on any page of the offline run. The builder's 37 browser checks fail on any console error and passed. |
| Deliberate mistakes against the tests (`r1a/mutate.sh` and a second batch; 29 mistakes on a scratch copy) | 26 caught, 3 not (S1, C3). The rewritten tests catch a page or script that needs a file outside the offline list (seven ways tried), a lost or loosened policy, a style attribute, an inline script, a broken target line, and a link to Progress with no section. |
| The single Body failure | Explained, and reproduced on demand against the committed code. Below. |

## The single failure on Body

The builder's log (`scratchpad/logs/s-nutrition.log`, finished 09:30) ends with `covered: [data-site-log="waist"] (hit nothing)`. "Hit nothing" means the tap point was off the screen.

Cause: in `progress-body-ui.js` as committed at `086b697`, the sheet's `close` handler called `back.focus()`, which scrolls the page to the button that opened the sheet. The check closes a sheet by script and at once scrolls to the next button. When the close event lands after that scroll, the page jumps back and the next button is off screen.

Proof (`r1a/body-forced.cjs`, close and scroll in one script turn):
- Committed code: scrolled to 1983, pulled back to 1048, tap point at y 1302 on an 812 px screen, hit "nothing". This is the builder's failure.
- Working files (`back.focus({ preventScroll: true })`, `progress-body-ui.js:140` and `:152`): the page stays at 1983 and the tap lands.

The file was last edited at 09:33, three minutes after the failing log, so the failing run very likely had the old line. In the normal order it did not fail in 40 rounds (120 taps) on the working files. No further change needed. No check holds this line in place (C3).

## Must

None.

## Should

**S1. The shared update check does not cover a workout saved by the new logger, a real revert, or the published address.** (Step A owns the shared checks.)
- `browser-checks/phone-update.cjs:135`: step 3 says "a set" but writes only food and water. A workout finished on the new version and read by the old one is not in the check. I ran it by hand and it passes.
- `phone-update.cjs:147`: "going back" unregisters the worker and empties the caches by hand. A real revert leaves the new worker in place until the old one replaces it. I ran that by hand too and it passes.
- `phone-update.cjs:124` and `d3-sw-update.cjs:37-54` write the cache name as `workout-optimizer:/:`, and `d3-sw-update.cjs:51` uses `pathname.slice(1)`, so neither runs under `/Workout-app/`, where the app is published.
- Fix: take the scope from `APP_BASE_URL`; in step 3 resume the draft, log a set and finish; in step 4 switch the files and wait for the old worker. `r1a/s1-midworkout.cjs` and `checks/*-sub.cjs` have the lines.

**S2. The `writeTogether` patch changes the one file every saved workout depends on.** (`Workout-app.tools/pending/writeTogether-lift.diff`, for `workout-storage.js:159-176`.)
- Today `workout-storage.js` and `nutrition-storage.js` are byte for byte the phone's. That is the strongest reason this update is safe.
- I read the patch and did not run it. The logic is right: only keys already written are put back, an old value is never removed first, and the values that shrink go back first, so each step fits. One corner remains by design: if putting an old value back is refused, that key keeps the new value, so the group is no longer all or nothing, but nothing is lost.
- Fix: apply it as its own commit, with its tests, then rerun `phone-update.cjs`, `s-data-safety.cjs` and `s-backup.cjs` before the push.

## Could

- **C1.** `library.js:17-19` throws on the old `library.html` at the moment an update lands: search and filters do nothing until a reload, with no message. Home and the logger guard this case. A revert does the same to Nutrition (`nutrition.js:2517`).
- **C2.** A failed install leaves an empty `shell-49f1299489` cache. Harmless; the next try fills it.
- **C3.** Three mistakes no test caught: `cache: 'reload'` removed at install (`service-worker.js:154`, the line "old and new files are never mixed" rests on); `preventScroll` removed (`progress-body-ui.js:140`); `updateViaCache` removed (`app-navigation.js:71`, harmless).
- **C4.** When any suite throws, `verify-project.cjs` first prints "the nutrition history tests did not finish" (`tools/test-nutrition-history.cjs:527`), which points at the wrong suite.
- **C5.** The timed test at `tools/test-nutrition-history.cjs:500` (`ms < 300`) failed once in about 33 runs on a busy Mac.
- **C6.** For 350 ms after a Body sheet closes, a real tap anywhere is ignored, the tab bar and Undo included (`progress-body-ui.js:126-136`). Fine as designed.

## Rulings

- **The builder's uncommitted edits:** all accepted. The offline list, the `include` option in `chart.js:76-78` with `woChartY` at `:216`, one reused graph element in `progress-workout-stats.js:182`, the removed stopgaps, the Body rules taken out of `nutrition.css` (only `nutrition-progress.js` and `nutrition-photos.js` use them, and `history.html` loads `progress-body.css`), the motion tokens (all defined in `styles.css:68-73`), and `library-offline.js:205` are correct.
- **Left undone, grams shown instead of ounces after a unit switch without typing:** does not block. Nothing saved is wrong; fix it in the next Nutrition change, as review 2 ruled.
- **Left undone, long serving names:** cosmetic; later.
- **Left undone, no message on Body when the database never opens:** does not block. A failed read does show a message (`nutrition-progress.js:50`). Only an open that never answers leaves Body empty; this update changes no database version and `nutrition-storage.js` is the phone's file, so the update cannot cause it.
- **The Body failure:** closed by the edit.

## Decisions worth the owner's attention

1. **A revert is safe for your data but costs a download.** The old version deletes the saved exercise guides (23 MB) if you had downloaded them, as `service-worker.js:38` says.
2. **The first page opened after the update may be the old one.** The new version downloads in the background and the next page opened uses it. Once in a while a page opened at that exact moment needs one reload (C1).
3. **The checks on GitHub report and do not block.** A push publishes whatever is pushed, so the checks in condition 2 must be run before the push.

## Not checked

- A real iPhone and Safari. Everything ran in headless Chrome on this Mac.
- Old Home, Nutrition, Progress, Program, Library and profile pages left open across the update and then used (only the logger was run). Read instead: the three files "+" fetches later (`program.js`, `workout-storage.js`, `start-flow.js`) and `history.js` are unchanged from `c262570`.
- A profile saved under the old version, opened with no signal on the new one, beyond its title (`d3-sw-update.cjs` checks that). Read instead: profiles gained only two `<meta>` lines.
- GitHub Pages' real ten-minute caching; my server sent `no-cache`.
- IndexedDB refusing a write on a full phone (the cap did not make it refuse), two tabs open during the update, and progress photos across the update beyond `phone-update.cjs`'s one photo.
- The `writeTogether` patch in a browser (S2).
- The README, `AGENTS.md` and `DESIGN_SYSTEM.md` wording, and the regenerated `offline-guides.json` beyond its test. Review 2 covers the README.

## Fix check (2026-12-18, stamp `4e726ab21f`)

Only the builder's last fixes (`planning/RUN2_MERGE_FIXES.md`), not a new review. Scripts: `scratchpad/r1a/fix-of.cjs`, `fix-browser.cjs`; logs in `scratchpad/r1a/fix/`.

| Item | Result so far |
| --- | --- |
| The note's optional `of` (`nutrition-data.js:263-285`, `nutrition.js:1477`) on the real `c262570` code | Closed. Node, both versions' `nutrition-data.js`: 2,332 of 2,332 checks pass (70 unit cases on a g food and an ml food, 13 damaged values of `of` on both versions, 1,200 notes without `of` judged the same by both). The stored amount, unit and totals equal a plain entry; `c262570` accepts the entry, the food and the meal. A damaged `of` falls back to g and the entry is kept. |
| The same in a browser, by a real revert under `/Workout-app/` | Closed. 12 of 12: the new day shows "0.22 lb", `c262570` shows both rows as 100 g with the same 260 kcal, its edit sheet opens on 100 g and saves 150 g with no note left, and back on the new version the edited row reads 150 g, the other still 0.22 lb, records and totals as the old app left them. |
| `writeTogether` (`workout-storage.js:159-179`) in a browser | Closed. On the final files: `phone-update.cjs` at `/` and under `/Workout-app/`, `d3-sw-update.cjs` under `/Workout-app/`, `s-data-safety.cjs` and `s-backup.cjs` all pass. The sort matches its comment. |
| `serve-check.cjs` with `MOUNT` | A path outside `/Workout-app/` answers 404, so a link to the wrong address would be seen. |
| Guides given back for room (`library-offline.js:148`, `:490`), in a browser with the phone's space capped | Closed. 24 of 24. Run 1 with 12 MB of room: 103 guides came down, the card said 57 were taken off, 46 stayed whole. Run 2 with 1.2 MB of room: the card said 51, and 51 went (the 46 from before and the 5 just added). Each time the count on the card equals the count gone, "N of 211 open" equals the cache, the record lists exactly what the cache holds, and the record is no longer "complete" so nothing downloads again by itself. Every other cache and every saved key are unchanged. With room again the set completes and the note goes. |
| `workout.html:223` "+ Add exercise" | Closed. 375 x 812: "+ Add exercise" with its space, one line, inside the button. 320 x 568: the screenshot shows "+ Add" alone beside "Finish workout"; the name read aloud stays "+ Add exercise". (My script's one failure here was my own probe reading clipped text.) |
| `nutrition.css:87` long food names | Closed. Two lines then "…" at both sizes, kcal and protein still in view, the full name in the edit sheet and in the control's name. |
| `nutrition-progress.js:43` Body when the database never opens | Closed. The message appears after 8 s, not before, in view at both sizes; the cards replace it if the database answers later; a normal open never shows it. |
| The changed shared checks still fail on real faults | Closed. Three faults planted in scratch copies, all caught: a new version that changes the saved weight unit on opening (`phone-update.cjs`: "saved data changed by opening index.html"), a worker that drops the thumbnails on update (`d3-sw-update.cjs`: "thumbs-v1 kept across the update"), a missing file on the food page (`n-food-edit.cjs`: its own 404 is set aside, this one is not). |

**Broken: nothing. No Must, no Should.**

Could (for the later list):

- `library-offline.js:490`: the give-back takes guides from earlier runs too. In run 2 above a phone with 46 guides saved ended with none after "Continue" with too little room. The card says so plainly and guides can be downloaded again, so this is a decision for the owner, not a fault. It also stops by the listed size given back (about 6 MB), not by measuring free space.
- A change to `service-worker.js` alone left the stamp unchanged on a scratch copy. Not part of this round and not followed up.

Not checked in this round: whether the room given back is enough for a real update to install on a full iPhone (Chrome's space cap is not Safari's), and anything outside the builder's list.

**Verdict: ready for the owner's phone, once the owner approves the push.** The one change to what is saved (`of`) is optional, ignored by `c262570`, and survives an old-app edit, a backup both ways and a real revert.
