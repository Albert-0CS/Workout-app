Nutrition step 2d part 1 review, 2026-12-03, by the Fable reviewer

Reviewed: the uncommitted changes on `main` over `e8598db` (11 edited files and the new `nutrition-progress.js`). Nothing in the repo or the vault was changed except this file. Every scenario below was run by me, against the server on port 8000 in throwaway browser profiles, or in Node against the working tree. My scratch files are in the session scratch folder, prefixed `rev2d-`.

## Verdict

Not ready to commit as it stands. The arithmetic matches the note exactly and the data handling is safe, but the page gives wrong advice in two ordinary situations (after a break in weigh-ins, and when the last weigh-in is old), and there are two real bugs in the page code (a blank Progress view, and a slowdown that grows with use). All seven must-fix items are small.

## Must fix before commit

### M1. After a break in weigh-ins the weekly change and the goal date are badly wrong
`nutrition-data.js`, `weeklyChange` and `rateReady` (about lines 1283 to 1296). This follows the note's formula to the letter, so the note has the same hole.

"Trend 14 days before" is the trend after the last weigh-in on or before that date. After a break, that weigh-in is from before the break, so the whole change over the break is divided by 2 weeks.

Run in the browser: 40 daily weigh-ins ending 100 days ago, then 76.5 kg yesterday and 76.4 kg today (about 6 kg lower). The page says **"Down 3.2 kg a week"**, and with a goal of 74 kg, **"At this pace: around Dec 8, 2026."** (5 days away). The real pace after the break is about zero.

Run in Node, a true steady loss of 0.5 kg a week throughout, daily weigh-ins, one break of G days. Weekly change shown 13 days after the break, then 14 days after:

| Break | Day 13 | Day 14 |
| --- | --- | --- |
| 5 days | -0.65 | -0.48 |
| 10 days | -0.84 | -0.43 |
| 14 days | -1.00 | -0.40 |
| 30 days | -1.60 | -0.30 |
| 90 days | -3.76 | -0.25 |

So for 13 days the pace is overstated (up to 7 times after 90 days), and from day 14 it is understated by half, which is exactly the day-14 error that D16's 28-day rule exists to prevent. The 28-day rule does not help, because the first weigh-in ever is long past.

Fix (two parts, both needed, with the note and D16 changed to match):
1. D16 counts the **current run** of weigh-ins only: a break of more than 7 days starts the 28 days and the 8 weigh-ins again.
2. Divide by the real number of days between the two trend points, not by a fixed 14: `(trend latest - trend at the anchor weigh-in) / days between them x 7`.

I simulated both together: across breaks of 1 to 7 days, daily or every third day, the shown pace stays between -0.46 and -0.54 against a true -0.50. With the run rule alone it still reaches -0.73.

### M2. The planned-pace date is counted from the latest weigh-in, however old, so it can be months in the past
`nutrition-data.js`, `weightReport`, the two `projectGoal({ day: latest.day, ... })` calls (about lines 1421 and 1427).

Run in the browser: last weigh-in 100 days ago, goal 80 kg, a Lose target. The goal card on 2026-12-03 says **"At your planned pace (down 0.42 kg a week): around Oct 12, 2026."** Screenshot: `rev2d-checks\rev2d-stale-goal-375.png`. The same card says "2.9 kg to go" from a trend that is 100 days old.

The measured line has the same flaw on a smaller scale, since the latest weigh-in can be up to 6 days old: 0.6 kg left at 1 kg a week with the latest weigh-in 5 days ago gave "At this pace: around Nov 13, 2026." on Nov 14.

Fix: count both dates from today. Show the planned-pace line only when the latest weigh-in is at most 7 days old (the freshness D64 already uses), otherwise "Weigh in to see your dates." Never show a date before today.

### M3. Progress can open blank
`nutrition.js` line 1682 calls `showView('progress')`, which calls `window.foodProgress?.open()`. `nutrition-progress.js` only registers `window.foodProgress` at its last line (413) and never draws by itself. If the database opens before that script has run, the box is shown and nothing is ever drawn.

Run: served the app with `nutrition-progress.js` delayed 2.5 s and opened `nutrition.html?view=progress`. Result: the Progress button pressed, the box visible with 0 children, and it stays empty until you tap Day and Progress again. Screenshot: `rev2d-checks\rev2d-late-script-375.png`. A blank Progress view reads as lost data.

Fix, one line at the end of `nutrition-progress.js`: `if (!box.hidden) open();`. Add a browser check with the script delayed.

### M4. Every redraw of Progress leaks a page-wide listener per chart
`nutrition-progress.js` `render()` (line 403) sets `charts = []` and builds new chart boxes, but never calls `WorkoutChart.release` on the old ones. `renderLine` adds a `pointerdown` listener on `document` per chart, and each one walks every dot.

Run: 1,100 weigh-ins, range All. One tap anywhere on the page cost 0.7 ms on a fresh page, **73 ms after 100 redraws and 201 ms after 300** (desktop; a phone is slower). A redraw happens on every save, every Undo and every return to the app.

Fix: in `render()`, before `charts = []`: `for (const chart of charts) WorkoutChart.release(chart.node);`.

### M5. A goal you have passed reads as a failure
`nutrition-data.js`, `weightReport` (about lines 1417 to 1430). The record stores `goal: 'lose' | 'gain'` (D66) but nothing reads it.

Run in the browser: a Lose goal of 80 kg, trend now 76.5 kg. The card says **"3.5 kg to go"**, **"Your trend is moving away from your goal."** and **"At your planned pace (down 0.42 kg a week), your targets move you away from your goal."**

Fix: when the trend is past the goal in the goal's own direction by more than 0.5 kg, say "You're 3.5 kg past your goal." and show neither date line. That is what the stored direction is for.

### M6. The 28-day rule itself has no test that notices its removal
Changing `const weeklyKg = ready ? weeklyChange(series) : null;` to always work out the pace passes `tools/test-nutrition.cjs` **and** `s-progress.cjs`. Both suites only test "before the rule" with histories shorter than 14 days, where the pace is null anyway. Add a unit test and a browser check with 15 to 27 daily weigh-ins (a 14-day lookback exists, the rule must still hide the pace), and tests for M1 and M2.

### M7. Docs and notes that are no longer true
- `AGENTS.md` line 61: "`nutrition.html` loads `program.js` and `workout-storage.js` for these reads only; the Food tab writes nothing to `localStorage`". Progress now saves and deletes weigh-ins through `workoutStorage`. The comment in `nutrition.html` line 13 ("Read only") is stale the same way.
- `Nutrition - Data and Storage.md` was not edited, though D63 and D66 name it as their note. It still gives `settings.goal` with `'hold'` and `pacePercent`, has no `cleared` marker, describes a measurement as `cm | in` only (no `body-fat`, `%`, `method`), and says the Food tab writes no `localStorage` key.
- `Nutrition - Weight Tracking.md` was not edited. It still lists a goal by body fat and lean and fat mass as chart lines as the 2d plan (D73 left them out), and gives `renderLine` an older signature. See also the lag table wording below.
- `Knowledge Base/5 Technical/File Map.md` has no row for `nutrition-progress.js` and still calls `chart.js` "the shared bar chart used by every graph".
- `Vision Board/5 Notes/Work Log.md` has no entry for this step (last written 10:42).

## Optional (recommended, none blocks the commit)

1. **The 2 kg card can fire the day after setup, in the wrong direction.** `weightMoved` compares the trend with the weight typed in the setup, which is prefilled from the latest weigh-in, not the trend. Run in Node: 85 kg daily, 82.5 on the setup day (used as the setup weight), 82.6 the next day. Result: `{ kg: 2.04 }`, shown as "Your weight trend is 2 kg up from when you set your targets", though the weight went from 82.5 to 82.6. Fix: show the card only when the trend and the latest weigh-in are both more than 2 kg from the setup weight on the same side.
2. **The goal guard (D65) with an old body fat.** It multiplies today's trend by the body fat shown, however old the reading. Run: a reading of 25 % at 90 kg, trend now 80 kg, male, goal 72 kg. As built the guard works out 16.7 % at goal and allows it; with lean mass held from the reading (67.5 kg) it is 6.3 %, under the line. Fix: use the lean mass the body-fat card shows (`leanKg`, D67's pairing) when there is one.
3. **The goal sheet claims a check it does not make.** With a body fat logged and no weigh-in, the sheet says "With your body fat logged, a goal that would take it under the line the app sets targets for is not set", and then set a goal of 20 kg at 9 % (male). That goal stayed after weigh-ins at 70 kg were added. Fix: with no weigh-in, ask for one first, or drop the sentence.
4. **The refusal does not say the number.** `goalGuard` returns `atGoal` and `line`; the page shows only the sentence. Add "At 68 kg, with your lean mass held, your body fat would be about 6 %."
5. **An older reading overrules a body fat typed later in the setup.** `renderRecheck` always prefers the latest logged reading. Log 7.5 %, later run the setup and type 12 %: the card still says "Your latest body fat reading is 7.5 %, under 8 %", and Work it out again prefills 7.5 again. Fix: use whichever is newer (the reading's `updatedAt` against the record's `createdAt`).
6. **The trend line is drawn straight across a long break.** After the 99-day break the chart shows a steady three-month decline that was never measured (`rev2d-checks\rev2d-gap-375.png`). Break the line, or draw it faint, where two weigh-ins are more than 14 days apart.
7. **A stale trend is headlined as current.** With the last weigh-in 100 days old the headline is "82.9 kg trend"; the date is only in the small line under it. Suggest "trend, as of Aug 25" once the latest weigh-in is over 7 days old, and say which part of the rule is missing ("Weigh in twice this week to see your weekly change") instead of the full rule.
8. **"Lean mass up or down since" presents scale noise as fact.** Typing 45 for 15 gave "Lean mass down 10.8 kg since Nov 19"; the builder's own 320 px screenshot shows "Lean mass up 5.5 kg since Nov 19" from one low reading. Show the line only from 3 readings by one method, and consider asking "Save it anyway?" when a reading is more than 10 points from the last by the same method. The echo itself is clear: the toast says "Logged 45 % on Thu, Dec 3." and the card says "Latest reading: 45 %".
9. **A file's goal is not checked.** `readNutrition` takes `settings.goal` with `plainValues` only. `{ weight: 'heavy', ... }`, a 5 kg goal and a goal with no `setOn` were all taken; Progress then shows no goal, but the phone counts as having one, so a later good file's goal is refused. Hold it to `checkGoal` and count a bad one as skipped.
10. **Overwriting a day from the main form has no Undo.** "Changed: 178.6 lb on Thu, Dec 3." replaced that day's kg weigh-in with no way back. Home behaves the same; Progress already has the Undo machinery.
11. **`window.foodTab`** is safe (same-page scripts only) but wider than needed: `state`, `once`, `icon`, `newId` and `sheetOpen` are exposed and unused. Drop them, `state` above all, since it is the day screen's live state.
12. Small: the goal headline stays in the goal's own unit after the app's unit changes while "to go" follows the app's unit; "3 months" wraps to two lines at 320 px; in lb the rate line can say "Down 0.1 lb a week" while the goal line says "holding steady" (0.023 to 0.05 kg a week); a weigh-in dated after today (a time zone change, a restored file) becomes "latest" and its dot is drawn right of the plot; `startTrendKg` is stored and never read; a goal change and a new weigh-in do not count for Home's backup reminder (weigh-ins never did, and that needs `home-data.js`, so not this commit).

## What I checked and found sound

**Data safety**
- `git diff --stat -- workout-storage.js home-data.js chart.css` is empty. `nutrition-progress.js` and `nutrition.js` contain no `localStorage` access; weigh-ins go only through `readBodyweight`, `saveBodyweight`, `removeBodyweight`.
- Edit with Undo, and delete with Undo: the stored `workout-optimizer:bodyweight` text was identical character for character afterwards.
- A weigh-in saved in lb while the unit is kg is edited in lb and stored in lb (`180.4 lb` to `179.2 lb`); with the unit on lb the form saves lb; the trend converts both.
- Two documents of one origin (Home with Progress in a frame, standing in for two tabs): a save on Home appeared on Progress and the reverse, through the real `storage` event.
- Back/forward: both pages came back from the back/forward cache (`persisted: true`) showing the other page's new weigh-in. Chrome only; Safari needs the phone.
- D63: commit `e8598db`'s `readNutrition` given a newer file kept the waist, the profile and the goal, and counted the body-fat reading as 1 unreadable record. The newer code restoring the same file afterwards added exactly that reading. Nothing is lost while the file is kept.
- D66: goal set, cleared, then an older backup restored: the goal stayed cleared and the deleted measurement came back, as ruled. Undo of a first goal leaves `null`, which correctly counts as no goal.
- Moving a measurement onto a day that already has one, then Undo: both records back exactly, timestamps included.
- Double taps on Save weight and on the body-fat Save: one record each. Every sheet action runs through the shared `once` guard; Undo runs once.
- IndexedDB: a failed read says "Your progress could not be read in this browser. Reload the page to try again. Your weigh-ins on Home are not affected."; unavailable and never-answering both give the existing messages with the switch hidden; the 1,100 weigh-ins were untouched.

**`chart.js`**: the diff is one inserted block and the export line; `render` is untouched. Pixel compare identical at 375 and 320 px for Home and a profile, against my own "before" (the old `chart.js` from `e8598db` served over the app) and against the builder's. Axis near the data, one and two points, 1,100 dots drawn in 92 ms, arrow keys move the reading, a tap picks the nearest point so no 44 px dot is needed, the tip stays inside 320 px, `role="img"` with the tip as `role="status"`, dates in en-US style.

**Under 18**: nothing age-specific. No Progress code reads the birth year or age, and a run with a 16-year-old's profile showed no such line in the view or its sheets.

**No BMI**: no height-and-weight index anywhere in the diff; the only "height" is the chart's.

**Also**: LF endings in all 12 files, no em dashes, no `innerHTML`, `nutrition-progress.js` in the worker's list with `chart.js` and `chart.css` already there, stamp current. Wording is plain, second person, with no moralising.

## The recomputation

I wrote my own trend, trend-on-a-date, weekly change, readiness and projected date from the note before reading the builder's functions (`rev2d-ref.cjs`), then compared over **4,000 generated histories** (daily, sparse, weekly, long gaps, 1 to 800 days, lb, mixed, shuffled, leap year and year boundaries; 3,629 ready states; 29,073 projections). **No disagreement.**

- By hand: 79.96, 79.984, 79.9256, 79.749736 all correct. Projected date: 4.0 kg at 0.5 a week is 56 days, 2027-01-27, correct.
- Lag table: -0.252, -0.381, -0.443, -0.473 are right **only when "day 14" means 14 days after the first weigh-in**. Reading it as the 14th weigh-in gives no value on day 14 and -0.368, -0.437, -0.470 after. The builder is right, and the note needs the word: the trend table just above it calls the first weigh-in "Day 1". Suggest the column head "Days after the first weigh-in".
- Day counts are calendar days, so daylight-saving days and year ends are right. Two weigh-ins on one date cannot be stored; in the pure function the later one wins.
- Lean and fat mass: `lean = weight x (1 - body fat / 100)`, fat the rest; 85 kg at 12 % is 74.8 and 10.2. Pairing with the trend nearest the reading within 30 days is right.

## Rulings on D63 to D73

| # | Ruling | Reason |
| --- | --- | --- |
| D63 | Accepted | Proved above with the old code; no database version change. Write it into the Data and Storage note. |
| D64 | Accepted | Counting from today makes a stale pace go away. The same thinking must reach the planned line (M2) and breaks (M1). |
| D65 | Accepted, with two changes | Lean mass from the body-fat card's own pairing, and no claim of a check without a weigh-in (optional 2 to 4). On no guard without body fat: acceptable under the owner's direction. Body fat is the only allowed judge, the 20 to 300 kg range catches typos, and a goal weight changes no target; the calorie floors and the Lose line still apply. |
| D66 | Accepted | Works through backup and restore. Use the stored direction (M5), check a file's goal, and update the note. |
| D67 | Accepted | The pairing is right. Show the "since" line only from 3 readings (optional 8). |
| D68 | Changed in one point | The latest reading as logged is right for a card that only suggests: it is the cautious trigger, says what it is, and Not now is one tap. But the newer of the reading and the setup's own answer should win (optional 5). The 2 kg half needs optional 1. |
| D69 | Accepted | Suggest Undo on an overwrite. |
| D70 | Accepted | Move, delete and Undo verified. "Deleted waist on Thu, Dec 3." is true here, and a restore names the measurements it adds. |
| D71 | Changed | Showing the plan before the 28-day rule is fine, but it must count from today and needs a fresh weigh-in (M2), and must not scold someone past the goal (M5). |
| D72 | Accepted, with one change | Do not join the trend across a long break (optional 6). |
| D73 | Not dropped: build both in their own small commit before photos | A goal as a body fat is the goal the owner's direction points to, so it should not wait behind photos or vanish; it needs its own wording and tests, so not in this commit. Lean and fat mass lines go with it, from 3 readings by one method only. Until then, mark both "not built yet" in the Weight Tracking note. |

## Check outputs

- `node tools/verify-project.cjs`: PASS (29 progression, 18 program, 11 coach, 69 nutrition, 7 lock, 30 history, 211 profiles and 4,772 references, 21 logger extras, 26 backup).
- From scratch copies through `cdp.cjs`: `s-nutrition` exit 0 with 632 ok lines (diet styles and Progress included); `s-home`, `s-backup`, `s-history`, `s-stats` all exit 0. The targets and diet styles behaviour reviewed earlier still holds.
- Edited check scripts, diffed against the last reviewer's copies: `s-nutrition.cjs` changed three expectations and added two files to the worker list; `s-home.cjs` only gained a block; `s-backup.cjs` is unchanged. No assertion was weakened. The two trend numbers are right: 192.3 then 193 lb is a trend of 192.37 lb, 4.98 lb over 85 kg ("5 lb up"); 192.3 then 187 lb is 191.77 lb, 1.986 kg up, so no card. `s-diet-styles.cjs` was last written at 13:45, before this step's first reference shots (14:08), so I did not diff it.
- Mutants. The builder's 25 unit mutants: all caught. My 33 unit mutants: 24 caught, 9 missed. My 19 browser mutants against `s-progress.cjs`: 7 caught, 12 missed.

**Required behaviour with no test** (each is a mutant that passed):
- the 28-day rule hiding the pace (M6);
- Undo of an edited weigh-in; Undo of a deleted body-fat reading;
- another tab's weigh-in being drawn; a back/forward return being drawn;
- a measurement moved to another day removing the old one;
- clearing a goal writing the `cleared` marker;
- a date after today refused;
- the chart's arrow keys (the check passes on focus alone) and its touch handler;
- a weigh-in dated after today not counting as recent;
- the guard exactly on the line, and the 12 % line when no sex is saved;
- the planned line hidden at the goal, and "more than two years" on it;
- body-fat readings checked when read;
- the busy guard on Save weight.

Also untested: under 18 on Progress, the database failing on Progress, an older copy of the app reading a newer file, and everything in M1 to M5.

## What needs the real iPhone

- Date fields (they now have `appearance: none`) and the keyboard over the weigh-in form and the sheets; decimal comma.
- The chart by touch: tap and drag, and that touching it does not fight page scrolling.
- Home and Progress agreeing after a swipe back in Safari and in the installed app.
- Reopening the installed app on `?view=progress`, especially right after an update (M3).
- A long session with many returns to the app (M4).
- A save on Progress after the phone has been locked 30 minutes (the lost-connection retry).
- The owner's real weigh-ins: check for breaks before trusting the weekly change (M1).

## Not verified

- Safari's back/forward cache and `storage` events (Chrome only here).
- `s-diet-styles.cjs` against an earlier copy (see above).
- The late-script blank view was shown with an artificial 2.5 s delay; how often the race happens on a real phone is not measured.
