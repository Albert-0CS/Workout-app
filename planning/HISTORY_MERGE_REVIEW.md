History merge review, 2026-12-04, by the Fable reviewer

Verdict: clean. Nothing must be fixed before `nutrition-history` (merge `ff0b513`) goes into `main`. Five optional items, all small, none about the user's data.

Reviewed: only what the merge did beyond combining its parents (`2aee5cf`, History nutrition, and `460aa9c`, main). I changed nothing in the worktree except this file. Browser: headless Edge through a scratch copy of `cdp.cjs`, the worktree served on ports 8231 to 8233 (all stopped; port 8000 was not touched). Not checked: Safari on the iPhone. The reader's logic is the one already reviewed, so nothing here is new for WebKit, but only Chromium ran.

## Must fix before merging into main

None.

## Optional, most useful first

1. **A failed open is only guarded by the browser check.** In a scratch copy I made every failed open read as an empty log (`if (fresh)` to `if (true)` in `request.onerror`). `tools/test-nutrition-history.cjs` still passed: its stand-in database has no "open fails" case for a database that exists. `s-history-nutrition.cjs` does catch it ("expected Your food log could not be read just now ... got No food logged yet"), but `verify-project.cjs` does not run browser checks. This is the "never zeros" rule, so it deserves a unit test: give `fakeIdb` an option that fires `onerror` without an upgrade, and expect a rejection.
2. **The time limit does not cover `indexedDB.databases()`.** The timer starts after the list comes back. With a stand-in whose `databases()` never answers and a 50 ms limit, `readHistoryLog` was still pending after 600 ms and had opened nothing. The page would stay on "Reading your food log." with no error and no Try again. It shows nothing, so it is safe, and it is not new: the reviewed `readFoodLog` had the same order. Fix when convenient: start the timer first, or race the list against it.
3. **The reader's unit test has no steps or body-fat record.** A scratch copy that takes steps as water candidates in `readHistoryLog` passes the unit tests. The page is still right, because `waterStats` and `earliestDay` check again with `checkWater` (the browser check passed with that copy, and my own browser proof below shows steps and body fat never count). Add a good steps record and a body-fat record to the "a read" test and keep `water.length === 1`.
4. **`exists: true` is never asserted and never read.** A copy that says `exists: false` for a log it read passes every test, and `history-page.js` does not use the field. Assert it in the "a read" test or drop it.
5. **Words left behind by the move.** `nutrition-history.js` lines 1 to 2 still say "and one read-only read of the food log"; `AGENTS.md` says "(`window.nutritionHistory`, pure maths, plus one read)" and, later in the same paragraph, "`nutrition-history.js` touches no storage" (the second is the true one). The comment above `waterStats` names `waterNumber` where the code calls `waterText`. The comment in `verify-project.cjs` names only `nutrition-history.js` for a test that now also covers `nutrition-storage.js`. `timeoutMs` is now a bare `10000` (it was `settings.timeoutMs`, NH13). Outside the repo, `s-history-nutrition.cjs` line 324 still prints "Log food opens the Food tab". Editing `nutrition-history.js` needs a restamp.

## 1. The reader in `nutrition-storage.js`

**Additive only: confirmed.** `git diff --numstat 460aa9c ff0b513 -- nutrition-storage.js` gives `69 0`: the comment block, `readHistoryLog`, and one member in the `api` object. Against the reviewed reader (`readFoodLog` plus `openAndRead` at `2aee5cf`), the two functions are folded into one, six code lines differ, and every other line is the same in the same order: the function name, `dbName` to `name` (twice), the `fail` parameter renamed so it does not shadow `name`, the default time limit as a literal, `settings.waterSite` to `D.waterSite` with `.map(D.upgrade)` (which returns the record unchanged), and `checkWater` to `D.checkMeasurement`. It never calls the file's `open()` or `run()` and does not touch `opening`, `current` or the update listeners.

**Loading the file on `history.html` has no side effect.** In a blank page with counters on `setTimeout`, `setInterval`, `requestAnimationFrame`, `addEventListener`, `localStorage` reads and writes, `fetch`, the `on...` handlers of `window` and `document`, and IndexedDB `open`, `databases` and `deleteDatabase`: every counter was 0 before and 0 after the script ran, the only new global was `nutritionStorage` (46 members), and no database existed after. On the real `history.html` in the Workouts view: no IndexedDB call at all (`opens: [], dbCalls: 0`).

**Each safety property, in the real browser** (scratch scenario `revmrg-proof.cjs`, every line ok, exit 0, no page error):

| Property | What ran | Result |
| --- | --- | --- |
| Never creates the database, `databases()` first | No database, History's Nutrition view opened | `databases()` asked once, `open` never called, database not listed after, also after three more reads (switch, visibility, storage event) |
| Opens with no version and cancels a database that does not exist | The same with `databases()` taken away | One `open(name)` with no version, `upgradeneeded 0->1`, `AbortError`, no connection, no transaction, database not listed after, "No food logged yet." |
| The Nutrition page then works | After each of the two visits above, New food "Oats" made and logged through the page's own screens | Day shows Oats, 389 kcal, "Logged Oats in Dinner."; database version 1 with all 9 stores; the page's `open(name, 1)` ran `0->1` and was never blocked; History then says "1 day logged since Dec 4, 2026." |
| One read-only transaction, closed after | That read, and 5 more on a full log | Each: one `open` with no version, no upgrade, one transaction `entries,targets,measurements` in `readonly`, connection closed |
| Race with the Nutrition page's first open, both orders | Same document, order forced (History's open issued first, then `nutritionStorage.open()`, and the reverse), with and without `databases()`; then two documents loading together (History and `nutrition.html` in frames), each order, with and without `databases()`, 3 rounds each | 4 of 4 and 12 of 12: the Nutrition open always made version 1 with 9 stores, saved and read a setting, never blocked. History first: its upgrade was cancelled (reads as no log) and the Nutrition open then made the database. Nutrition first: History opened the finished database (exists, empty). The two-document runs hit both interleavings (History `AbortError` then Nutrition `0->1`, and Nutrition first) |
| A version upgrade asked for while History reads | 6,000 entries; `open(name, 2)` issued from another connection the moment History's transaction was made | Never blocked; upgrade ran at 32 ms, after the read finished at 27 ms; History still got all 6,000 entries, 1 target, 300 water records; connection closed (`close` called on `versionchange` and after the read). Repeated on the visible page through a re-read (2 to 3): not blocked, page unchanged, cards shown. With an upgrade already running when History opens (3 to 4): not blocked, History read all 6,000 from version 4 |
| The same, without the `versionchange` close (scratch copy) | Counterfactual | `blocked` fired at 21 ms. So "never blocked" above is the handler's doing |
| The Nutrition page's own open during a History read | `nutritionStorage.open()` issued during the read | Answered in 1 ms and read a day; History read all 6,000 in 32 ms |
| Byte-identical | 163 records in all 9 stores (good and bad entries, a newer-version entry, a future day, four targets with an off and a bad one, 20 good and 2 bad water records, steps, waist, body fat, a photo with bytes, four settings, two tombstones). Dumped with key paths, indexes, keys and values, SHA-256. History visited with every time frame, every macro, the switch both ways, a visibility re-read, two storage events, and a Back return. Run with and without `databases()` | Before and after: `36dda73faf971a608bd821a711fd591478cd16af1cc578259ccdaee6c3de7394`, 36,408 characters, version 1, both runs |
| Skips and counts bad records | The full log above | "60 days logged since Aug 8, 2026. 2 saved entries could not be read and are left out. 2 water records could not be read. 1 saved target could not be read, so its days have no target here. 1 day logged after today is not shown yet." |

Closing on a late open, a missing store and a transaction that cannot start are proven by the stand-in tests (section 4); each has a mutation that fails.

Also checked: `history.html` served without its `nutrition-storage.js` tag says "The food log could not load on this page. Reload to try again.", shows no card, throws nothing, and Workouts still opens.

## 2. Water

History's water line is the day screen's number and unit. For 13 single-day totals (473.2, 946.4, 1,892.7, 2,000, 1,419.6, 14.8, 0.1, 1,000.5, 999.4, 2,365.9, 1,478.7, 20,000, 739.3 ml), in lb and in kg, I read the Water card on `nutrition.html` and the Water statistic on History (Week) and compared both with the number worked by hand: 26 of 26 equal. Samples: 473.2 ml is "16 oz" and "16 oz a day", "473 ml" and "473 ml a day"; 2,000 ml is "67.6 oz", "2,000 ml"; 1,000.5 ml is "33.8 oz", "1,001 ml"; 20,000 ml is "676.3 oz", "20,000 ml".

- Two taps on the day screen's own quick button: lb saved 946.4 ml, day "32", History "32 oz a day"; kg saved 1,000 ml, day "1,000", History "1,000 ml a day".
- Three days (1,892.7, 946.4, 2,500 ml; mean 1,779.7): "60.2 oz a day" and "1,780 ml a day", "Average over the 3 days with water logged."
- With steps (two good ones), body fat (two), waist, hips, and three wrong-unit records (a chest, a steps and a thigh record saved in ml) on those and other days in the frame: the line and the day count did not change, and no water record was counted as unreadable.
- Three bad water records (unit oz, 30,000 ml, 473.25 ml): left out, and the status line says "3 water records could not be read."
- With the good water removed and all the others left: "None logged".

`checkWater` is now `site === 'water'` and the shared `checkMeasurement`, so History and the day screen accept exactly the same records (ml to 0.1, above 0, at most 20,000, the id is day and site, good times). That is stricter than History's old check in the same way the day screen is.

## 3. Conflicts and documents

Every file of the merge, against both parents and the merge base (`1cf3ed4`): 746 identical in all three; 2 changed only on the History side and taken as they are (`history-page.css`, `planning/HISTORY_NUTRITION_REVIEW.md`); 15 changed only on main and taken as they are; 10 differ from both parents; none missing. No line that both parents kept from the base was dropped in any file.

| File | Against both parents |
| --- | --- |
| `service-worker.js` | Both additions kept (`nutrition-history.js`, `calendar-strip.js`). The only lines not taken word for word are the two old stamps. The stamp is current: computed `bba97d2f0c`, stamped `bba97d2f0c` |
| `tools/verify-project.cjs` | Both tests in the syntax list and both `require` lines; main's "Nutrition tab" comment kept |
| `AGENTS.md` | Of main's 8 new or changed lines, 7 are there word for word and the Graphs line carries both sides' edits; the History paragraph is rewritten for the move |
| `CLAUDE.md` | Both sides' words in the app paragraph; the test list has both tests |
| `planning/PROGRESSION_HANDOFF.md` | All four log entries from both sides kept, the merge entry on top |
| `history-page.js`, `history.html` | Three lines changed and one script tag added, as the merge says |
| `nutrition-history.js` | 87 lines removed (the reader, the old water check, three settings), 10 added |
| `nutrition-storage.js` | Main's 55 new lines all there, 69 added, 0 removed |
| `tools/test-nutrition-history.cjs` | 18 lines removed, 39 added |

The documents are true, apart from optional 5. `CLAUDE.md`'s counts match today's run (4,764 local references; 29 + 18 + 11 + 78 + 16 + 7 + 30 + 21 + 26 + 37). `AGENTS.md`'s account of the read matches the code and the browser. The handoff's merge entry is accurate, and NH11 and NH12 are updated in the vault note.

## 4. Tests

`tools/test-nutrition-history.cjs` runs the real `nutrition-storage.js` in a sandbox (`NS_MODULE` for a copy). I broke `readHistoryLog` 37 ways in scratch copies, one at a time: **34 caught, 3 survived**; the unchanged file passes.

Caught: `databases()` never asked; an unlisted database opened anyway; the list searched for another name; a failing `databases()` not caught, or read as "not there"; opened with a version; the upgrade not cancelled; a cancelled open treated as an error; no IndexedDB read as empty; a read-write transaction; two transactions; not closed after the read; not closed after a failed read; a failed read read as empty; a late open left open; a late open read anyway; no time limit; the time limit resolving as empty; a missing store not closed; a missing store not checked; a transaction that cannot start not closed, or read as empty; `versionchange` not closing; bad entries kept; bad entries not counted; bad water kept; bad water not counted; every measurement taken as water; targets dropped; going through `open()`; reading through `run()`; a write; a store made in the upgrade; `settled` never set.

Survived: every failed open read as empty (optional 1; the browser check catches it), steps taken as water in the reader (optional 3; no visible effect), `exists` wrong (optional 4; unused).

The changed page mutation works: with the first `if (ticket !== state.read) return;` removed from a served copy of `history-page.js`, `s-history-nutrition.cjs` fails at "a slow, older read does not overwrite a newer one: 1 day logged since Dec 4, 2026." Unchanged, it passes, and "both reads went through the patched readHistoryLog" holds.

## Check outputs

`node tools/verify-project.cjs`, exit 0:

```
PASS: progression rules, 29 tests.
PASS: programs, 18 tests.
PASS: coach, 11 tests.
PASS: nutrition, 78 tests.
PASS: water, steps, strip and last weigh-in, 16 tests.
PASS: 7 exercise ID lock tests
PASS: 30 history tests (personal bests, weekly sets, calendar months, stats for one split, assisted, typos, whole sets).
PASS: homepage, 211 unique linked profiles, 4764 local references, source JavaScript syntax, profile/card tags, skip navigation, brand links, rotation markup/script order and JSON inputs.
PASS: 21 logger extras tests (rest timer, exercise notes, free-workout jumps, search)
PASS: 26 backup and body-weight tests
PASS: 37 nutrition history tests (daily totals, time frames, skipped empty days, averages, streak, targets, within target, extremes, water, weight trend, the read, speed).
```

Browser checks, unmodified scratch copies of the scripts, against the worktree on port 8231:

| Check | Exit | Result |
| --- | --- | --- |
| `s-history-nutrition.cjs` | 0 | 9 PASS sections (switch, frames, statistics in kg, water and weight in lb, 375 and 320 px, empty states, fresh numbers, errors, speed: 5,110 entries read and drawn in 134 ms) |
| `s-history.cjs` | 0 | 7 PASS sections |
| `s-home.cjs` | 0 | 171 ok lines |
| `s-nutrition.cjs` (with diet styles, Progress and day extras) | 0 | 854 ok lines |
| `s-backup.cjs` | 0 | 47 ok lines |
| `s-data-safety.cjs` | 0 | no failure, no page error |
| `s-a11y.cjs` (whole) | 0 | 237 ok lines, the History nutrition switch and charts among them |

My own: `revmrg-proof.cjs` exit 0 ("ALL OK"); `revmrg-mutate.cjs` 34 of 37; the page mutations and the counterfactual all as expected. After the run: `git status` clean at `ff0b513` before this file was written, port 8000 still listening. The scratch scripts and outputs are in the session's temp folder, each named `revmrg-` or inside the folder `revmrg-checks` (the unmodified copies of the check scripts keep their names there, since `s-nutrition.cjs` loads three of them by name).

Verdict: clean, merge it; the five optional items can follow in any later commit.
