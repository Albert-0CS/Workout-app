Nutrition step 2b part 2 review, 2026-12-03, by the Fable reviewer

# Verdict

Fix three small things, then commit. The backup path for workouts is safe: a version 1 file restores byte for byte as before, an older copy of the app refuses a version 2 file before writing anything, the food restore is truly all or nothing, and no local record was overwritten or deleted in any case I ran. The three must-fix items are a missing guard on Copy yesterday, a Download that can hand over a stale food part without saying so, and two ways to write a record that fails its own check.

Reviewed: the uncommitted changes on `main` over `0e21e58` (13 files). I read all of the changed code, ran the project's checks, and ran my own experiments in Node and in a headless browser against the server on port 8000. Nothing in the repo or the vault was changed except this file. My scripts are in `C:\Users\alber\AppData\Local\Temp\claude\b0147d3e513e77ed\bb85dc41-3008-47b3-9b57-0433059b1454\scratchpad\rev2b2-checks\` (`rev2b2-food.cjs`, `rev2b2-home.cjs`, `rev2b2-extra.cjs`, `rev2b2-mutate.cjs`) and one level up (`rev2b2-node1.cjs`, `rev2b2-node2.cjs`).

# Must fix before commit

## 1. Copy yesterday has no guard, and reads the day at tap time, not the day on screen

`nutrition.js` lines 259 to 275 (`copyYesterday`), the button at lines 236 to 238, and `goTo` / `checkToday` at lines 131 to 145.

`copyYesterday` is not inside `once`, makes new ids on every call, and takes `state.yesterday` and `state.shown` when tapped. `goTo` and `checkToday` change `state.shown` first and load afterwards, so between the two the screen still shows the old day while the state already names the new one.

What I ran (`rev2b2-food.cjs`):
- **Two taps before the redraw.** Yesterday's dinner had 2 items. Two taps in one tick gave 4 rows, 2 meal groups and 866 kcal in place of 433. One Undo then removed only the second copy: 2 rows stayed and the slot no longer offered Copy. On the desktop the redraw came 3 ms after the tap, and a second tap 40 ms later found no button, so this needs a slow write (a phone, or the reopen and retry after a lost connection) to happen by hand. It is still a write with no guard, which commit 1's review ruled out for Log.
- **Previous, then Copy before the new day has drawn.** Yesterday's dinner went from 2 entries to 4: yesterday's own dinner was copied onto itself, and the toast said "Copied yesterday's dinner: 2 items."
- **The date rolls over while the page is open.** With the clock moved one day on and a `focus` event, a tap on the old screen's "Copy yesterday" for Lunch put the lunch of two days back into the new today, again under "Copied yesterday's lunch". This is the D30 case (the app left open overnight), and after a night in the background the load is at its slowest.

Fix: remember the day a load finished for (`state.loaded = shown` in `load`), and in `copyYesterday` return when a write is running or `state.loaded !== state.shown`; copy to `state.loaded`; run it through the same busy flag as `once`. Add a browser check for the double tap and for Previous plus Copy.

## 2. Download can make a backup with a stale food part and say nothing (D38 is only true for the first read)

`home-data.js` lines 124 to 137 (`readFood`), 148 to 149 (`download`), 329 to 332 (the listeners).

`food` starts as `reading`, but a later `readFood` leaves the old `ready` part in place until the new read lands. Home also never reads on `focus`, so food logged in a second window is not seen while Home stays in view.

What I ran (`rev2b2-home.cjs`, with the read slowed by 1.5 s):
- Download during the **first** read: "This backup has no food data: it was still being read. Download again in a moment to include it." The file had no `nutrition` key. As D38 says.
- One entry logged, `visibilitychange`, Download during the **second** read: "Downloaded ...: 1 workout, 1 food entry." The database held 2. No warning.
- One entry logged from another window with Home never hidden: the file had 2 entries, the database 3, no warning, and a `focus` event started no read.

The window, measured on this desktop with the database closed first, as Home leaves it: 4 to 6 ms with 1,000 entries, 43 to 68 ms with 10,000. On the phone the first case needs a tap on Download within that time of coming back to Home, which is unlikely, and the second needs two windows, which the installed app does not have. So the risk is small. But this is the only backup, the message counts are then true of the file and false of the phone, and D38 and `AGENTS.md` claim more than the code does.

Fix (three lines): at the top of `readFood`, after the ticket, set `food = { state: 'reading', part: null }`; add `window.addEventListener('focus', readFood)`. A tap inside the window then gets the honest "still being read" message, and a click into a second window reads before the click lands. Add a browser check for a Download during a second read.

## 3. Two ways to write a record that then fails its own check

`nutrition-data.js` lines 472 to 478 (`checkMeal`) and 494 (`checks.meals`); `nutrition.js` lines 811 to 817 (the meal form's Save).

- **A meal from a file can log an entry the app then cannot read.** `checkMeal` accepts an item with `amount: 0` (`factor` allows 0) and never looks at `foodId`; `checkEntry` needs an amount above 0, and the file check for entries needs `foodId` to be an id. I restored a file with such a meal through Home and tapped it in Meals: two entries were written, one showed, and the page said "1 saved record could not be read, so it is not shown." With `foodId: 5` the entry shows on screen but is dropped as unreadable by the next restore. Only a hand-edited file does this.
- **Save as meal with more than 100 items.** With 101 entries in a slot, Save as meal answered "Saved the meal Big snack. Find it under Meals when you add food.", the database held it, the Meals list did not, and every later load counted "1 saved record could not be read". No sane day has 101 entries in a slot, but the app wrote it and said it was saved.

Fix: in `checkMeal`, require what `checkEntry` requires of a food item (`isAmount(item.amount) && item.amount > 0`); in `checks.meals`, require every item's `foodId` to be null, undefined or an id; in the meal form, refuse more than 100 items with a message ("A meal can hold up to 100 items.") through `readMealName`'s neighbour or a small `readMeal`. Add the three cases to `test-nutrition.cjs`.

# Optional (none blocks the commit)

4. **A tombstone from a file is recorded for a record that is live here, and the next backup then drops that record on a new phone, silently.** `nutrition-data.js` lines 562 to 563; `plan.blocked` (line 549) is counted and never shown. I restored a file holding a tombstone for `e-livehere` into a browser that had that entry: the entry stayed (right, nothing is deleted), the tombstone was added, and after Download, wipe, Restore the entry did not come back. The confirm said "Food: 4 food entries ... (new here: 3 food entries ...)" with no word on the fourth. This is "the joined tombstone list" as the Data and Storage note rules it, and workouts have behaved the same way since Stage 1 (`restoreBackup` joins the lists), so it is not a departure. It needs a delete on a second device followed by a restore back. Two cheap improvements: show `blocked` as the workout side does ("2 food records you deleted were left out."), and consider not taking a file's tombstone for a record that is live here, so the live copy wins everywhere. Worth a ruling before 2d.

5. **Restore tapped twice.** `home-data.js` lines 195 to 199 and 269. Two taps in one tick on an empty browser restored everything and ended on "Nothing new to add. Everything in the file is already here." The workout half of this was already so at `0e21e58`. New here: a second tap while the food part is being written throws a `TypeError` on `pending` (line 196), unseen, and the first tap's message still lands. At 30 ms the button was already gone. Fix: a busy flag in `restore`, or disable both buttons on the first tap.

6. **A draft meal is lost after Back from the food picker.** `nutrition.js` line 383 (`top`'s Back sets `dirty = false`) with lines 870 and 893. New meal, type a name, add a food, "+ Add a food", Back: the form still showed the name and the item, and a tap outside the sheet closed it with no "Not saved yet". Fix: in `showMealForm`, set `dirty` when `draft` holds a name or items that differ from the saved meal.

7. **The meal row's spoken label goes stale.** `nutrition.js` line 762. In Meals (log), after choosing Dinner the row still said "... Log in Breakfast". Redraw the list when the slot changes, or drop the slot from the label.

8. **No upper limits in the file checks.** `nutrition-data.js` lines 491 to 500. An entry with `kcal: 1e300` is kept; the Food tab then scrolled 5,768 px sideways and Home 5,249 px, and editing an entry whose `per` holds huge numbers can store `Infinity`, which then fails `checkEntry`. Nothing threw. Use the limits already in `settings` (`quick.kcal`, `mostGrams`, `per100`, `perServing`). `servingLabel` and `createdAt` on entries are also unchecked (they stay text).

9. **The size line is no longer true as worded.** `home-data.js` lines 301 to 305: "Your data takes up 240 KB of the roughly 5 MB a browser allows" counts `localStorage` only, two lines under "Your workouts and food log are saved only in this browser". Say "Your workouts take up ...". The string is in `home-data.js`, so D10's three-edit limit does not stand in the way.

10. **Small ones.** `nutrition-storage.js` line 196: `Boolean(profile)` treats a stored setting whose value is null as set (use `profile?.value != null`; matters from 2c). `home-data.js` lines 242 to 248: a file with only targets, measurements or settings shows no "Food:" line in the confirm, though the restore message names them. The meal form puts a name error under the item list when there are also no items, and moves focus to the heading, not the field (lines 853 and 860). Header comments are behind: `nutrition-data.js` line 2 ("D1 to D33"), `nutrition.js` line 1 (no meals), `nutrition-storage.js` line 218 (`skipped` now counts meals).

# Rulings

- **D34 (the heading shows the meal's current name; a deleted meal shows "Meal"): accepted.** The numbers on past days do not move: after deleting the meal, deleting one of its foods and editing the other to 1 kcal, the past day still read 233 and 200 kcal, total 433, under "Meal". `AGENTS.md` says a meal edit "never changes a past day"; say "never changes a past day's numbers". If you want past days to keep the name, store `mealName` on each entry at log time and fall back to it; that is cheaper now than later, but it is your call, not a defect.
- **D35 (matching meals listed first, one tap logs the whole meal with Undo): accepted.** The sub line says "Meal", the toast and Undo show on the day screen, and Remove meal is there after the 6 seconds.
- **D36 (Undo of a logged meal or a copy deletes with tombstones): accepted.** It is the right reading of D9: a backup made between the log and the Undo cannot bring the entries back. Remove meal twice and then Undo left 2 rows back and 0 tombstones.
- **D37 (Save as meal on every slot with entries, Copy yesterday on every empty slot whose day before had some): accepted**, once finding 1 is fixed. Both are 44 px, with no sideways scroll at 375 or 320 px. On a past day "yesterday" means the day before the one shown; fine.
- **D38 (a Download during the read makes the file without food and says so): the rule is accepted, the code does not yet keep it.** See finding 2. After that fix it is true.
- **D39 (the reminder and the size line ignore food): accepted for this commit, not until "food-only users appear".** You can log food for weeks without a workout (travel, an injury) and get no reminder, with the card telling you the backup covers the food log. The Build Order accepted the gap, and the three-edit limit on `workout-storage.js` is real, but neither is a reason to wait for 2d: `home-data.js` already holds the food part it read ahead, so a pure function in `nutrition-data.js` (any entry, food or meal `updatedAt`, or tombstone `at`, later than the last export) can feed the same reminder line with no edit to `workout-storage.js`. Do it in 2c. Reword the size line now (item 9).
- **Taps through the toast (the builder's CSS change): accepted.** At 375 x 667 and 320 x 568 I probed five points across the toast in each sheet. Under it were: a meal row in Meals (log mode, where a tap logs the meal, with Undo), "+ New meal" in Meals (manage), "Save meal" or "Save" in the edit forms, or the action row's own background. Delete meal sat at y 596 against a toast at 514 to 563, and with a 12-item meal scrolled through its whole length the only button ever reached was Save meal. Undo itself takes its taps. No delete control can be reached through a toast.

# What I proved

**A version 1 file restores exactly as before.** I took `workout-storage.js` from three old points (`origin/main` `e36f9f9`, which is what is published; `HEAD~4`; `HEAD`), made a version 1 file with each one's own `exportAll` (3 workouts with warm-ups, notes, program fields and an edit stamp, a program, answers, unit kg, 2 weigh-ins, 2 deleted ids), and restored it with the old code and with the new code into an empty browser and into one with overlapping and conflicting data, with and without "Also use its program". In all 12 cases the summary, the backup object (apart from the new `nutrition: null`), the result and every `localStorage` key were identical, compared as whole strings, and a second restore added nothing. In the browser, a version 1 file gave "Restored 3 workouts and 1 weigh-in. Nothing in this browser was deleted." (`s-backup`).

**An old app version given a version 2 file fails safely.** All three old copies answered `{ ok: false, error: "The backup was made by a newer version of the app." }` from `readBackup`, before any write, and storage was unchanged. The service worker serves one whole set of files, so old and new scripts do not mix; if they ever did, old `home-data.js` with new storage restores the workouts and ignores the food, and nothing is half-written either way.

**The three `workout-storage.js` edits are exactly as ruled.** Version 2; `readBackup` passes a non-array object through as `backup.nutrition`, else null, and accepts versions 1 and 2 (3, 2.5, "2" and null are refused); the empty check counts food. `exportAll` is synchronous, with the same keys in the same order and the same values as before, apart from the version. `restoreBackup` never reads `nutrition`.

**Round trip.** Restore a full file (workouts, weigh-in, entries, food, meal, target, measurement, both settings, a tombstone), Download, wipe, Restore, Download: the two downloads matched in every store of the food part and in workouts, weigh-ins, unit, deleted list, program and answers, and the food part matched the original file record for record. The same file again: "Food: ... (all already here)" and "Nothing new to add."

**Conflicts.** Into a browser with its own records I restored a file with the same ids and different content (food, meal, entry, target, measurement, profile), a tombstone here for records in the file, a tombstone in the file for a record here, and settings on both sides. Every local record, tombstone and setting was byte for byte unchanged, including `onlineNoticeSeen`. Added: one food, meal, entry, target and measurement, and the goal (the browser had none). Records tombstoned on either side were not added. A measurement deleted and entered again is covered by the unit test and by the rule that measurements have no tombstones.

**Partial failure.** With the food transaction aborted for real after 4 successful writes, and again with the third write throwing a quota error: "Restored 2 workouts and 1 weigh-in. Your food data could not be restored; nothing of it was changed. Try Restore again: it only adds what is missing." Every food store held 0 records, the workouts were there, and a second restore added the food only. The order cannot be reversed: the food call sits after the awaited workout restore, inside its `try`.

**Hostile and broken files.** A file with markup in every name, `__proto__` keys at three levels, wrong types, numbers as strings, negative and huge numbers, duplicate ids, an id of `__proto__`, bad tombstones, and parts that were strings, lists or null: no error reached the page, no prototype was changed, no script ran, no `img` was made, and the message counted "14 food records in the file could not be read and were left out." `nutrition` as `[]`, `null` or a string is treated as no food. Six million junk records were read in 153 ms; 60,000 valid entries (23 MB) in 257 ms.

**Meals and copies.** Entries keep their own numbers (above). Copied rows add up to the source (585 kcal from three rows of 195). Rows, slot totals and the day total agreed on screen. Copying a slot whose entries belong to a deleted meal works and shows "Meal".

**Not checked:** anything on the iPhone itself (the download in the installed app, the database after 30 minutes locked), VoiceOver, where focus goes after Copy yesterday and Remove meal remove their own buttons, and the lost-connection retry during a restore.

# Tests

Mutants were made in scratch copies only.

**Unit tests** (`test-nutrition.cjs`, `test-backup.cjs`): 38 mutants of `nutrition-data.js` and `workout-storage.js`, 36 caught. Survived: of two records with one id the last wins in `readNutrition`; `copyEntries` shares `per` with its source.

**Browser checks** (`s-backup.cjs`, `s-nutrition.cjs`): 27 mutants of `nutrition-storage.js`, `home-data.js`, `home-nutrition.js`, `nutrition.js` and `nutrition.css`, 11 caught, 16 survived. The pure rules are well tested; the code that applies them to the real database and the page is not. Required behaviour with no test:
- Restore through the real database respects tombstones and never overwrites a local record. A mutant that writes every record in the file survived: the check "the deleted entry stayed deleted" cannot fail, because the deleted entry is not in the file it restores.
- The file's tombstones are written; settings are restored; local settings are kept; the preview counts against what is here.
- A fresh read of the food part after a restore, on coming back into view, and on a back/forward return.
- The "still being read" message; "It has no food data."; the count of unreadable records after a restore.
- Food today reads again after a restore.
- Tombstones on Remove meal and on the Undo of a copy or a logged meal (D36); the meal's use count; a double tap on a meal; a meal logged from a sheet opened on another day.
- Not tested at all, and run by me above: Copy yesterday tapped twice or while a day loads, Restore tapped twice, a real mid-transaction abort (the check replaces `restoreNutrition` with a rejection), a hostile file through the page, a restore into a food log that already has overlapping records, a store-by-store comparison of the round trip, and a version 2 file on old code.

# Other checks

- Service worker: no new files in this commit; the list already holds every nutrition file and `home-nutrition.js`; the stamp is current (`verify-project` passes).
- LF endings and no em dashes in all 13 changed files; no `innerHTML`, `outerHTML`, `insertAdjacentHTML` or `document.write` in the changed scripts.
- 44 px: no control under 44 px in the day screen with a meal group, the add sheet with a meal found, Meals, or Edit meal, at 375 and 320 px (the only hit is the hidden date input, 5 x 4 px, from commit 1). No sideways scroll there, nor on Home at 320 px with the food lines in the confirm block and the long restore message.
- Docs: `AGENTS.md` and `CLAUDE.md` match the code and the counts (22 nutrition, 26 backup, 4,744 references), apart from the D34 wording above and the read-ahead claim that finding 2 makes true. The Decisions and Build Order notes are true except D38, keep to the conventions (ISO dates, second person, no new callouts, no em dashes), and the Build Order's headless figures match mine (1,004 entries, 511 KB, 23 ms). The Work Log has no entry for this commit yet (line 59 still says 2b+ is being built); add it when you commit. The Data and Storage note's "Progress photos are not in this file" line is not built, rightly, since photos come in 2d.

# Check outputs

```
node tools/verify-project.cjs
PASS: progression rules, 29 tests.
PASS: programs, 18 tests.
PASS: coach, 11 tests.
PASS: nutrition, 22 tests.
PASS: 7 exercise ID lock tests
PASS: homepage, 211 unique linked profiles, 4744 local references, source JavaScript syntax, profile/card tags, skip navigation, brand links, rotation markup/script order and JSON inputs.
PASS: 21 logger extras tests (rest timer, exercise notes, free-workout jumps, search)
PASS: 26 backup and body-weight tests

node tools/test-backup.cjs      PASS: 26 backup and body-weight tests
node tools/test-nutrition.cjs   PASS: nutrition, 22 tests.

node cdp.cjs s-nutrition.cjs    exit 0, no page errors
node cdp.cjs s-backup.cjs       exit 0, no page errors (1,004 entries: file 511 KB, tap to file 23 ms)
node cdp.cjs s-home.cjs         exit 0, no page errors
node cdp.cjs s-data-safety.cjs  exit 0, no page errors
(run from scratch copies, so no screenshot in .tools\browser-checks was overwritten)

Mutation: unit 38 mutants, 2 survived; browser 27 mutants, 16 survived.
```

Verdict in one line: sound where it matters most (workout backups, atomic food restore, add-only merge); fix the Copy yesterday guard, the stale read on Download and the two self-failing records, then commit.
