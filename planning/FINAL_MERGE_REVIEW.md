# Final merge review: nutrition-run (8375742) onto main (64f9fac)

Reviewed 2026-12-08. Scope: the whole branch after the two merges, not the single steps. Nothing in the repo was changed except this file.

## Verdict

**Safe to fast-forward onto `main`. No must-fix found.**

The update from the version on the phone was run end to end on one origin: main's worker and data first, then the new code on the same port. The new worker took over, no stored record changed by a single byte until a button was tapped, and backups restore in every direction between main and this branch with no record refused.

Three things the checks here cannot settle, none a reason to wait:

- The camera, the notice at Scan and photos in Safari can only be tried on the phone after publishing (the list in D159). If the scanner fails there, "Type the number" still works and nothing else depends on it.
- After the push, open `https://albert-0cs.github.io/Workout-app/vendor/zxing-0.23.0.min.js` once. It should be 362,150 bytes. Jekyll's source says the folder is published (see Optional 7), but only the live site proves it.
- `s-history.cjs` fails today on this branch and on main alike. It is the check, not the app (Should fix 1).

## Must fix (blocks merging to main)

None.

## Should fix

Neither blocks the merge. Both are outside the app's code.

**1. `s-history.cjs` fails in any month with five Monday weeks, such as this one.**
- Where: `C:\Claude\.tools\browser-checks\s-history.cjs:383`.
- What happens (proved): it expects one label under every bar of Home's Month chart: `["Dec 1","Dec 7","Dec 14","Dec 21","Dec 28"]`. With five bars the chart shows every other label: `["Dec 1","Dec 14","Dec 28"]`. The run stops there with exit 1, so "review fixes" and "whole sets" below it never run.
- Not from this branch (proved): the same run against main 64f9fac fails on the same line, and `home.js` and `chart.js` are not in this diff. With that one line loosened in a scratch copy, the whole check passes on this branch.
- Fix: compare the bars, or accept a thinned list whose first and last labels match. Fix the check, not the app.

**2. The decisions note is behind the code in five places.**
- Where: `C:\Claude\Vision Board\2 Roadmap\Nutrition\Nutrition - Decisions.md`.
- D171 to D174 still say "Not yet reviewed" (line 276). They are reviewed here; rulings below.
- D173 says "A scan's lookup counts in the same limit as the search". It does not (proved in Node): after 10 searches in a minute the 11th is refused and a scan still goes out; scans have their own 15 a minute. The code is right and matches D121 and D172; the sentence, and the comment at `nutrition-online.js:451`, should say "through the same client; lookups and searches are counted apart".
- D103 is in the table twice with opposite rules (lines 177 and 178). The log says the first is in force, and the code agrees. Delete the second row.
- D125, D127 and D128 still carry wording that D138 and D139 replaced (the label sentence, the fibre question, "Australia and New Zealand were not checked", "its first sentence kept"). Believed from the reviewers' summary of the note; I read only D103 and D171 to D174 myself.

### Rulings on D171 to D174

| # | Ruling |
| --- | --- |
| D171 | **Upheld.** One rule for codes: `nutrition-online.js:90-100` only asks `nutritionBarcode.read`. `s-food-search` and `s-barcode` both pass on the merged tree, chained from `s-nutrition`. |
| D172 | **Upheld.** The second request is sent only after "not found", only for a code with a UPC-E form, and never replaces a failure. Each such scan costs 2 of the 15 reads (proved: the 8th in a minute falls back to "not found", the 9th says "That's the most lookups for a minute"). See Optional 2 for the time limit. |
| D173 | **Upheld, with one sentence to correct** (above). No request can leave before the notice is agreed: `nutrition.js:1112-1116` answers without the client unless `agreed` is set, and `agreed` is set only by Continue or the saved setting. |
| D174 | **Upheld.** The stand-in global and `formDraft` are gone. Two harmless leftovers: Optional 3. |

## Optional

**1. A backup reminder that is not true can show once after the update.**
- Where: `workout-storage.js:371` (marks version 2), `:499` (version 1 marks are not used), `:507-508` (the dates decide instead).
- What happens (proved in Node with main's and this branch's `workout-storage.js`): the last backup is more than 14 days old and was made on a day with a weigh-in, or on the day the goal weight was set, and nothing changed since. main says no reminder. This branch says "Your last backup is 20 days old, and you've added or changed data since." One Download clears it for good.
- Why it is optional: someone who has used the app in those 14 days has real changes, and main shows the reminder already. With a fresh backup nothing shows (proved in the update run).
- Fix, if wanted: for the weigh-ins, use a version 1 mark as well (that fingerprint did not change); for the settings, compare against the version 1 fingerprint while there is no body-fat goal.

**2. A slow UPC-A lookup can be given up one second early.**
- Where: `nutrition-barcode.js:26` (15 s for the whole lookup), `nutrition-online.js:14` (8 s for each request) and `:424-428` (the second request).
- What happens (believed, from reading): the first answer arrives near 8 s as "not found", the second takes more than 7 s. The scanner then says "Open Food Facts didn't answer" although an answer is on its way. The late answer is dropped; nothing is saved wrongly.
- Fix: 17 s, or give the second request what is left of the 15.

**3. Leftovers from the barcode merge.**
- `nutrition-barcode.js:222`: `outcomeNote`'s `'found'` line can no longer be shown. A found food always goes to the check screen (`nutrition-scan.js:256`), which has its own line.
- `nutrition-scan.js:257`: `newFood` is still handed `found`, and `nutrition.js:1090` ignores it.
- No conflicting definitions and no global written twice: each script sets one name of its own (`nutritionBarcode`, `nutritionOnline`, `nutritionZip`, `foodScan`, `foodPhotos`, `foodProgress`, `foodTab`). `nutritionHistory.checkWater` and `nutritionData.checkWater` share a name and mean different things; worth renaming one when either file is next touched.

**4. Home's carbs on Keto and Lower carb are net carbs, and Home does not say so.**
- Where: `home-nutrition.js:49-55` draws `daySummary`'s line as it is.
- What happens (proved in the backup run): with a fibre food logged, this branch's Home shows "Carbs 245.7 / 50 g limit" where main shows 252.9. The Nutrition day says "Net carbs: … g of fibre taken off." and History says "Net carbs on Keto and Lower carb days."; Home has neither. The number matches the day screen, so nothing is miscounted.
- Fix, if wanted: "net" in the carbs line's spoken label, which costs no room on the card.

**5. A barcode typed into the food search box is searched as words.** Believed, from reading `nutrition.js:946-951`. The scanner's "Type the number" is the way in. An idea only.

**6. Side effect of testing.** The browser checks rewrote their screenshots in `C:\Claude\.tools\browser-checks\` with fresh copies of the same screens, as in earlier reviews. I also ran `node tools/stamp-offline.cjs --check` by mistake: that tool has no check mode and would have restamped a stale worker. It printed "Already current: d8743425b5" and `git status` shows no change.

**7. `vendor/` and GitHub Pages: not a problem.**
- The repo has no `.nojekyll`, no `_config.yml` and no workflow, so Pages builds it with Jekyll.
- Read from the source (Jekyll 3.10.0 `configuration.rb` and `entry_filter.rb`, and the Pages gem's `configuration.rb`): the default exclude list is `Gemfile`, `Gemfile.lock`, `node_modules`, `vendor/bundle/`, `vendor/cache/`, `vendor/gems/`, `vendor/ruby/`, plus `CNAME`. Only names starting with `.`, `_`, `#` or `~` are skipped as special. `vendor/zxing-0.23.0.min.js` and its licence match none of these, so both are published.
- If it were missing all the same: the worker's install does not depend on it (`service-worker.js:93-111` catches everything), the scanner says "The barcode reader couldn't load…" and typing the number works.
- The file is the published one (proved): SHA-256 `3ede9415…0937ea6`, 362,150 bytes, the same as `@zxing/library@0.23.0/umd/index.min.js` from unpkg and from jsDelivr today. The Apache 2.0 licence is beside it.
- Not new: every `.md` under `planning/`, this file too, is published as a page by the same build.

## What the owner will see on first open after the update

All by design; listed so nothing is a surprise.

- **Steps**: with no goal saved, the goal goes from 7,000 to 8,000, or to 10,000 while the targets were worked out with Lose (D101). In the update run "3,100 / 7,000, 44 %" became "3,100 / 10,000, 31 %".
- **Water**: an Undo button beside the quick add, on Home and on the day. It is off for water logged before the update, because those days have no list of adds. The totals are unchanged.
- **Keto and Lower carb**: carbs for foods logged before the update count exactly as before (they have no fibre). History adds "Net carbs on Keto and Lower carb days." whenever the time frame holds such a day.
- **Add food**: a fourth way in, Scan, and a "Search Open Food Facts" row once words are typed.
- **Progress**: a body-fat goal, lean and fat mass charts from three readings, and the photos card.

## What was run

**`node tools/verify-project.cjs`**: PASS. 211 profiles, 4,771 local references; 29 progression, 18 program, 11 coach, 89 nutrition, 22 water and steps, 7 lock, 39 history, 21 logger extras, 34 backup, 39 nutrition history, 17 photo, 41 food search, 23 barcode. These are the numbers in `CLAUDE.md`. The stamp `d8743425b5` is current.

**Browser checks**, worktree served on port 8161 with 2dcf8ed under `/old/`, fixtures from the worktree:

| Check | Result |
| --- | --- |
| `s-nutrition` (chains `s-diet-styles`, `s-progress`, `s-fat-goal`, `s-photos` with the `/old/` proof, `s-food-search`, `s-day-extras`, `s-barcode`) | exit 0, 1,260 ok, nothing skipped |
| `s-home`, `s-backup`, `s-backup-reminder`, `s-data-safety`, `s-history-nutrition`, `s-logger`, `s-setup`, `s-a11y`, `s-progress`, `s-day-extras` | exit 0, no page errors |
| `s-history` | **exit 1** at line 383: the check itself (Should fix 1); passes with that line loosened |

**The update, on one origin** (port 8162, a server whose root switches from main 64f9fac to the worktree; 32 checks, all ok):

1. main served with its worker (`shell-1e197bd760`). Data written by main's own code: 3 workouts, 5 weigh-ins, 3 foods, 23 entries, a deleted entry, two targets (the second Keto), profile, goal weight, water goal, 3 days of water, 2 of steps, 3 body-fat readings, a waist measurement. A backup downloaded, so the marks are version 1.
2. The same port then served nutrition-run. The first page was still all old, never mixed. The new worker installed and took over: `shell-d8743425b5` in, the old set gone, `barcode-zxing-0.23.0` holding exactly the reader, all six new files in the saved set and the reader not in it.
3. Every record in IndexedDB and every key in localStorage compared as text before the update and after opening Home, the Nutrition day, Progress, History, Workout, Program and Library in the new app: **identical each time**. The database is still version 1. No backup reminder appeared.
4. With the server gone, Home, Nutrition and History opened from the saved set and the reader loaded from its own cache at its full 362,150 bytes.
5. One tap on +16 oz changed exactly one record: today's water, main's total kept, the new add listed.

**Backups across versions**, through Home's Restore on a wiped origin each time:

- main's backup into this branch: "Restored 3 workouts, 5 weigh-ins, 23 food entries, 3 foods, 2 targets, 4 measurements, 3 days of water, 2 days of steps and your nutrition settings." Every record byte for byte the file's; a second restore adds nothing; the confirm says photos are never in a backup file.
- A new-format backup made by this branch's code (a water day with its adds, a body-fat goal, two Open Food Facts foods with fibre and barcodes, a shop's own `offCode`, a scanned EAN-8 on an own food, a meal with fibre, a deleted photo's tombstone, a saved step goal) into main: nothing refused, every food, meal, entry, target and measurement kept byte for byte with the new fields, the photo tombstone kept. main does not carry the body-fat goal: its backup has no such key, so a backup made by main loses it. That only matters for someone going back to the old app.
- main then added water to a day with a list (it writes the day without the list) and changed the amount of a fibre entry (its stored fibre goes stale). Its re-export restored into this branch with nothing refused; Undo was off for that day; net carbs for the changed entry were worked out from the entry's own copy (89.3 less 12.4 is 76.9), as D136 says.
- The same new-format file read in Node by `nutrition-data.js` of 2dcf8ed and of 64f9fac: 0 records skipped in both.

**Read, not run**: the full diff of `service-worker.js`, `workout-storage.js`, `nutrition-storage.js`, `nutrition-data.js`, `nutrition.js`, `home-data.js`, `home-nutrition.js`, `history-page.js`, `nutrition-history.js`, `nutrition.html`, `index.html`, and all of `nutrition-online.js`, `nutrition-scan.js` and `nutrition-barcode.js`. `nutrition-photos.js`, `nutrition-zip.js`, the CSS and `nutrition-progress.js` were not read line by line; they had two reviews each and their checks pass.

- **No API caching** (by reading; FOOD_SEARCH_REVIEW_2 proved it in a browser): the worker returns before `respondWith` for any other origin (`service-worker.js:157`), and the client asks with `cache: 'no-store'`, no cookies and no referrer (`nutrition-online.js:370`).
- **Script order**: `nutrition-barcode.js`, then `nutrition-online.js` (which needs it at load), then `nutrition.js`, then `nutrition-scan.js`; `nutrition-zip.js` and `nutrition-photos.js` before `nutrition-progress.js`. `index.html` and `history.html` load none of the new scripts. Every style class and icon the merged sheet uses has its rule.
- **Docs**: `CLAUDE.md`'s counts are right; `AGENTS.md` and `planning/PROGRESSION_HANDOFF.md` describe the merged wiring and name nothing that is gone as present.

**Not done, and not possible here**: anything on the iPhone; a live request to Open Food Facts; a real GitHub Pages build.

Both servers are stopped and ports 8161 and 8162 are closed. Scratch files (the two scenarios, the switching server, the logs, a checkout of main) are in the session scratchpad under `final-review\`, not in the repo.

## Reviewer decisions worth the owner's attention

How the decisions were made matters for reading this list. In the first two steps (body-fat goal, water and steps) the reviewer's rulings went in as written; the decisions note says "The reviewer kept all six, each with the change named in it" and "the review's changes are folded in". In the photo, food search and barcode steps the reviewers changed no code: they recommended, and the lead ruled. Nothing in the notes shows the owner ruling on any of these.

### The reviewer's own call

1. Lean and fat mass lines are drawn from the weight trend times the body-fat trend, not from the single readings. The builder asked; the reviewer ruled no. (NUTRITION_FAT_GOAL_REVIEW, open question)
2. Near the end of a cut the goal no longer says "Your weight trend is moving away from this goal."; once the trend is more than 0.5 kg past the goal's weight it says "Your weight is now under the weight for this goal…" and gives no date. (NUTRITION_FAT_GOAL_REVIEW, M1; D96)
3. A body-fat goal under 8 % (men), 16 % (women) or 12 % (not said) shows no weight and no date, even when it was saved earlier or came from a file. Before, the rule was checked only at Save. (NUTRITION_FAT_GOAL_REVIEW, S2; D97)
4. The lean and fat mass charts share one span of at least 2 kg, so a 0.3 kg change no longer crosses the whole chart. (NUTRITION_FAT_GOAL_REVIEW, S3; D98)
5. A lean mass change under 0.5 kg reads "Lean mass about the same since…" instead of "down 0.3 kg". (NUTRITION_FAT_GOAL_REVIEW, S6)
6. "You're at your goal" within 0.5 points after rounding to one decimal, so 16.1 against 15.6 counts as at the goal. (NUTRITION_FAT_GOAL_REVIEW, S1; D95)
7. A water day whose list of adds cannot be used is still shown and still restored from a file, with Undo off. The builder's rule hid the day and left it out of a restore. (WATER_UNDO_STEPS_REVIEW, S1; D103)
8. The Steps sheet's goal field opens empty with the default as a hint, and has "Use the default". Before, one tap on Save goal froze the default, so it stopped following the targets. (WATER_UNDO_STEPS_REVIEW, S5; D101)
9. Targets worked out with Lose and then edited up to maintenance still count as a cut for the 10,000 default. Ruled as an accepted limit. (WATER_UNDO_STEPS_REVIEW, rulings; D101)
10. An Undo that has nothing to take back is drawn faint, and the message after an Undo offers "Put back", not a second "Undo". (WATER_UNDO_STEPS_REVIEW, M1 and S3; D100)
11. The scanner stays inside the add sheet with a button named "Scan". The spec said full screen and "Scan barcode"; the reviewer ruled the build acceptable, pending the phone test. (BARCODE_REVIEW, ruling on D146)

### Recommended by a reviewer, taken by the lead

12. Photos count as exported only after a finished share or "Yes, it saved". Before, the Save tap marked them, even if the save was cancelled. (NUTRITION_PHOTOS_REVIEW M2, NUTRITION_PHOTOS_REVIEW_2 M1 and S1; D111)
13. An import can bring back photos deleted on this phone: "Bring back the N photos you deleted". Review 2 marked this "decision for the owner"; the note records the lead's ruling. (NUTRITION_PHOTOS_REVIEW S2, NUTRITION_PHOTOS_REVIEW_2 S5; D112)
14. Deleting a photo that was never exported asks "Delete the only copy". (NUTRITION_PHOTOS_REVIEW S8; D116)
15. After a backup that left the food part out, changed nutrition settings bring the reminder at once, not after 14 days; the body-fat goal counts as a setting. (NUTRITION_PHOTOS_REVIEW S4; D108)
16. A photo on this phone wins over a backup file's note that it was deleted elsewhere. (NUTRITION_PHOTOS_REVIEW S3, NUTRITION_PHOTOS_REVIEW_2 S3; D154)
17. Keto's 50 g limit now counts net carbs and the number stayed 50. The reviewer asked whether 50 is still the limit the owner wants. (FOOD_SEARCH_REVIEW_2, optional 12; D139)
18. US products that give only "total carbohydrate" are read with fibre included. Before, fibre could come off twice: 5 g net where the label's net was 15 g. (FOOD_SEARCH_REVIEW_2 S1; D135)
19. An entry's fibre is worked out from the entry's own copy of the food, not from a stored number an older copy of the app can leave stale. (FOOD_SEARCH_REVIEW_2 S2; D136)
20. The fibre rule guessed from where a product is sold is labelled "Guessed from where it's sold. Check your label.", is dropped when the calories contradict it, and Australia and New Zealand count as "fibre listed apart". (FOOD_SEARCH_REVIEW S2, FOOD_SEARCH_REVIEW_2 S4; D138)
21. The camera reads UPC-E for number system 0 only, and a short code (EAN-8, UPC-E) counts only with white on both sides; otherwise it has to be typed. Review 2 called leaving UPC-E off the camera "the owner's call". (BARCODE_REVIEW M1, BARCODE_REVIEW_2 M1 and S1; D160, D162, D163)
22. The privacy notice shows at the Scan tap; "Not now" still opens the camera and looks nothing up online for that scan. (BARCODE_REVIEW M3; D173)
23. A food found by a scan opens "Check the numbers" with the scanned code kept. Before, a number the service did not give was saved as 0. (BARCODE_REVIEW M4; D173, D174)
24. The Water card's circle and numbers open the Water sheet, in place of the Edit button, so the card keeps one row of buttons. The reviewer gave two layouts; the lead chose this one. (WATER_UNDO_STEPS_REVIEW S4; D91)

### Where the lead went against the reviewer

25. History shows net carbs on Keto and Lower carb days, with a sentence saying so. The reviewer wanted carbs as logged, one measure for each graph ("I would take (a)"). (FOOD_SEARCH_REVIEW_2 S3; D137)

### Left open by the reviewers

- No way to attach a scanned code to a food already in My foods. "Not built, not decided." (BARCODE_REVIEW O3)
- No way to correct a photo's pose or date, and no export of only the photos not yet exported. (NUTRITION_PHOTOS_REVIEW optional 2 and 4; D119)
- The lean mass line can lag 0.3 to 0.6 kg early in a cut; item 5 lowers the risk and does not remove it. (NUTRITION_FAT_GOAL_REVIEW S6)
- A Keto day of EU-label foods says nothing about net carbs, because nothing is taken off. (FOOD_SEARCH_REVIEW O8)
- Three should-fix items about tests and checks have no line saying they were done: WATER_UNDO_STEPS_REVIEW S7, BARCODE_REVIEW S3, NUTRITION_PHOTOS_REVIEW S9. The tests they asked for appear to exist (`tools/test-day-extras.cjs` cites "review S7"; `s-a11y` passes in full here), so this is a gap in the record, not in the code.
