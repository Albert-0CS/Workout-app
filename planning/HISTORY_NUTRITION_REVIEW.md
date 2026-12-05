History nutrition section review, 2026-12-04, by the Fable reviewer

Branch `nutrition-history`, commit `9448ffb`, against `main` (`1cf3ed4`). Read-only review: nothing in any checkout or the vault was changed except this file. All scratch work was in a temp folder with the `revnh-` prefix. The server on port 8000 was not touched; my own servers (ports 8137 to 8141) are stopped.

## Verdict in short

No wrong number, no path that counts an empty day as 0, and no data-safety defect found. The read of the food log is safe in every case I could build in Chromium. Two things must be done before merge, both tests: the graphs themselves (bar values and tips) have no test at all, and four rules live only in untested code. Everything else is optional, ranked below.

## Must fix before merge

### M1. The graphs have no test: bar values and tips can be wrong and every check still passes
- Where: `history-page.js` lines 439 to 442 (calorie bars and their tips) and 513 to 516 (macro bars and tips); `C:\Claude\.tools\browser-checks\s-history-nutrition.cjs` checks the tables, headlines and statistics only (one tip is checked for the words "Average a day").
- What I ran: 32 breaks of `history-page.js`, one at a time, served through an overlay and run against `s-history-nutrition.cjs`. These passed every check:
  - the calorie bars draw protein instead of calories;
  - the macro bars always draw protein, whatever the pick;
  - the calorie tip shows the protein number as kcal;
  - an empty bar's tip says "Average a day 0 kcal" (the never-zero rule, broken in the tip a screen reader hears through `role="status"`);
  - both tips lose "Days logged".
- Why it matters: the brief says every graph needs unit tests, and the tip is the tap-to-read value and part of the text equivalent. Today's code is right (I read every tip of the default graph: empty weeks say "Nothing logged", others "Average a day 2,075 kcal, Days logged 4 of 5"), but nothing holds it.
- Fix: build the bars in `nutrition-history.js` as a pure function (say `chartBars(buckets, key, daily)` giving `{ label, long, value, details }`) and unit test it: the value per key, the details, the empty bucket ("Nothing logged", no number). In the browser check, walk every bar with `box.woChartShow(i)` and compare the tip with the table row; assert no tip of an empty bar holds a digit.

### M2. Four rules sit in code no test reaches
- Days after today (NH16): the filter is `history-page.js` line 380, outside the tested module. Removing it (future days shown and averaged) passes every check, and so does dropping its note. Fix: move it into `nutrition-history.js` (say `upTo(days, today)` giving `{ days, future }`), unit test it, and seed one future day in the browser check.
- Back leaves History in one step (NH1): changing `replaceState` to `pushState` (line 339) passes every check. I tested it by hand: five switches leave `history.length` at 4, one Back returns to Home, Forward returns on Nutrition with the graphs drawn. Fix: assert `history.length` before and after switching, and one Back.
- The connection closes on every path (NH11): of my 74 breaks of `nutrition-history.js`, `tools/test-nutrition-history.cjs` caught 65. Not caught: no close on `versionchange` (line 296), no close when the open lands after the timeout (298), no close when a store is missing (300), no close when the transaction cannot start (302), a missing store read as an error instead of an empty log (300; the stand-in database has a `missingStore` switch no test uses). The code is right on all five (my browser runs below confirm it); the tests do not guard it. Fix: five small async tests on the stand-in database.
- Fresh numbers (NH19): removing the re-read on `visibilitychange`, on a back/forward return, on a weigh-in saved in another tab, and removing the stale-read ticket all pass. By hand the re-reads work (a new entry showed after `visibilitychange` with the frame and the macro pick kept; a weigh-in from a storage event showed; Forward redrew the graphs); the ticket I checked by reading only. Fix: one browser check each for the first three.

## Optional, most useful first

1. **A week with one logged day looks as solid as a full week.** `history-page.js` 439. Scenario: 10 logged days in 3 months, two of them alone in their weeks (3,000 and 4,200 kcal). Those two single days are the tallest bars of the quarter, drawn exactly like the 4-day weeks (screenshot `revnh-shots/oneday-week-320.png` in my scratch folder; the builder's own `nh-calories-weight-375.png` shows the same: the 1 of 7 week towers over this week). The count is in the tip and in the closed table only. Ruling: show it. After `Chart.render`, fade the bars that average fewer than half their days (set opacity on the nth `.wo-chart-bar`; `chart.js` stays unchanged) and add one line under the graph ("Faded bars: fewer than half the days logged") and to the chart's label. Recommended before publishing, not a merge blocker, since the headline says "over 10 logged days" and the tip says "1 of 7".
2. **The database that does not exist: proven in Chromium only.** `nutrition-history.js` 284 to 288. Cancelling the upgrade leaves no database in Edge (tested 11 reads, then the Food tab's storage created it whole: version 1, 9 stores). The standard says the same for WebKit, but I could not test an iPhone. If an engine did not honour the cancel, a version 1 database with no stores would stay, and I showed what that does: `nutritionStorage.entriesForDay` fails with `NotFoundError` for good, since version 1 never upgrades again. No data can be lost on this path (there is none yet), and the owner's phone already has the database, and Home creates it on a first visit before History is reachable, so only a direct link on a fresh install gets here. Fix, either one: move the reader into `nutrition-storage.js` at merge and open through `nutritionStorage` (its open makes the full schema, as Home's card already does), or ask `indexedDB.databases()` first where it exists and open only when the name is listed. Until then: one check on the phone in a private tab (open `history.html?view=nutrition` directly, then the Food tab, add a food).
3. **All time over years: the axis loses its years.** `nutrition-history.js` 76. With five years of logging (61 monthly bars) the labels at 320 and 375 px read "2021, 2023, Feb, Mar, Apr": `chart.js` keeps every 13th label, so 2022, 2024, 2025 and 2026 never show and month names stand with no year. Also the first bar is labelled with its year instead of its month, so a one-month All time (the owner's case today) is a single bar labelled "2026". Bars are 1.7 px wide at 320 px; a tap still reads the right month ("September 2024, Average a day 2,154 kcal, Days logged 25 of 30") and all is fast (five years, 16,920 entries: read and drawn in about 0.5 s, the All time switch about 0.2 s). Fix: past 12 bars label each bar with month and year ("Feb '24"), or switch All time to quarters past 24 months; name the first bar by its month.
4. **Two sentences are off by one against their own numbers.** (a) `nutrition-history.js` 156: the difference is rounded from the unrounded averages, the two averages are rounded on their own, so the line can read "51 kcal over" beside "3,157 kcal eaten against 3,107 kcal" (272 calorie lines in my generated logs, only when the target changed inside the frame; never by more than 1). (b) `history-page.js` 472 and 553: "Down 0.7 kg" beside "79.8 kg to 79.2 kg", which is in the builder's own expected values (`s-history-nutrition.cjs` line 204; the true change is 0.65). Fix: work the shown difference out from the two rounded numbers shown.
5. **Against target when the target changed mid-frame.** The line shows the average target, a number the owner never set ("2,380 kcal eaten against 2,320 kcal on average" from 8 days at 2,400 and 2 at 2,000). The arithmetic is right and it says "on average", so it is honest; add "Your target changed in this time frame." when the counted days hold more than one calorie target. On Keto and Lower carb, carbs are a limit: say "Carbs 18 g under your limit", not "under".
6. **A frame whose logged days are all 0 kcal contradicts itself.** One 0 kcal entry today (black coffee): the headline says "0 kcal a day on average, over 1 logged day" and the graph says "Nothing logged in this time frame" (`chart.js` treats all-zero as empty). Fix: pass another `emptyText` when any bar has a value (`history-page.js` 445, 519).
7. **Tables at phone widths break words.** `history-page.css` 118 (`overflow-wrap: anywhere` on `th`). At 375 px the macro table's headers read "Protei n", "Carb s"; at 320 px "Prot ein", "Car bs", and cells "123" over "g". No sideways scroll, all readable by a screen reader, but poor to look at. Fix: shorter week names ("Oct 12 to 18"), the unit in the header, normal wrapping on headers.
8. **All time starts at the first logged food day for water and weight too.** Water and weigh-ins before it are left out (my reference, which started All time at that month's first day, counted 20 water days where the page counted 15), the weight graph's label says "all time: 5 weigh-ins" with 10 saved, and water logged with no food at all shows nothing (the page says "No food logged yet"). It follows NH3 as written and the dates are printed, so it is honest; say "since your first logged day" in the weight label, or start All time at the earliest of food and water.
9. **Screen reader polish.** The headline is not a live region, so after a time frame press only "pressed" is heard, not the new average. The status line is rewritten on every re-read even when nothing changed, so it may be spoken again each time you come back. The error says "Try again in a moment." with no button (a re-read does happen on switching or coming back).
10. **Bars and the weight line share dates, not pixels.** At 320 px the bars span x 63 to 283 and the weight plot 78 to 277 (each graph's left margin follows its own axis labels), so a date sits up to about one weekly bar apart between the two. Acceptable under NH2 with `chart.js` unchanged; equal-width axis labels would bring the left edges together.
11. **Days logged counts today as missed until you log**, while the streak forgives today (NH8). At breakfast it reads "4 of 5".
12. **Small test additions.** Water dated after the frame's end; water rounding at a half; `inWindow`'s end (only the page's filter makes it safe). `request.onblocked` (289) is dead code: an open with no version is never blocked.
13. **Notes.** `Knowledge Base/5 Technical/File Map.md` has no row for `nutrition-history.js` or `tools/test-nutrition-history.cjs`; the Work Log has no dated entry from the builder. The Decisions note is within the conventions (H1 with " · ", ISO dates, the `important` callout, no em dashes, LF) and is linked from System - Nutrition and Phase 4.

## Rulings on NH1 to NH19 (on the owner's behalf)

| # | Ruling |
| --- | --- |
| NH1 | Upheld. Two `aria-pressed` buttons in the group "History of"; first stop in the page; Enter and Space work; focus stays on the pressed button; `?view=nutrition` with `?program=` stay together (`?program=p1&view=nutrition`; Workouts drops only the view; changing Show keeps the view; an unknown view opens Workouts with a clean address); switching adds no history entries; one Back leaves. Needs the Back test (M2). |
| NH2 | Upheld. `chart.js` and `chart.css` have no diff. The line under the bars is the right call; see optional 10. |
| NH3 | Upheld. Every frame's bars matched my own. "Month" is the last 30 days and "Year" 12 calendar months; the statistics print their dates, so it is clear enough. |
| NH4 | Upheld. 13 weekly bars are readable at 320 px (13.5 px each) and long enough for the weight trend. For a new logger most bars are empty at first; that is honest. |
| NH5 | Upheld and proven, see below. |
| NH6 | Upheld. Day totals equal `daySummary` in every generated day. |
| NH7 | Upheld. 10 % either side, the edge counting, printed on the page and under the statistic. |
| NH8 | Upheld. See optional 11 for the one place that does not follow it. |
| NH9 | Upheld, with optional 4 and 5. |
| NH10 | Upheld. |
| NH11 | Upheld for this merge: safe as built (proof below). The reader should move into `nutrition-storage.js` soon, since two files now decide what a readable record is (see the merge list and optional 2). |
| NH12 | Upheld until merge; then it must be replaced (merge list). |
| NH13 | Upheld. With no IndexedDB and with a failed open (browser check), and a failed read (unit test and by reading): no card, no number, no 0. |
| NH14 | Upheld. The statistics name their dates and frame. The page shows two protein averages by default (3 months in Statistics, 8 weeks on the macro graph); each is labelled. |
| NH15 | Upheld. The tip and the table always hold all three. |
| NH16 | Upheld. Works (a day dated two days ahead: "1 day logged after today is not shown yet."). Needs its test (M2). |
| NH17 | Upheld. Frames and the pick are kept across re-reads, not across a reload. |
| NH18 | Upheld. One trend with Progress; mixed lb and kg weigh-ins matched to 1e-9 kg. |
| NH19 | Upheld. Works; needs tests (M2). |

Are averages labelled as per logged day? Yes: the headline ("2,123 kcal a day on average, over 59 logged days (3 months)."), each tip ("Average a day", "Days logged 6 of 7"), the tables' "Days logged" column, the graph's label ("Days with nothing logged are left out of the averages.") and the note under Statistics.

## The numbers, recomputed

I wrote my own version of every series and statistic from the brief and NH1 to NH19 before reading `nutrition-history.js`, with calendar arithmetic on UTC day numbers. It shares only what the brief told me to share: `nutritionData.daySummary`, `round0`, `checkEntry`, `targetInForce` and `weightTrend`. Then I compared the two over generated logs: gaps, single days, days of quick adds only, 0 kcal entries, bad records, future days, today empty, 0 to 4 target records (changing mid-frame, off, bad, 0 g and missing macros, a keto style), 0 to 60 weigh-ins in mixed lb and kg, water, spans of 3 to 900 days, and "today" set on leap day, year boundaries, Mondays and Sundays and the clock-change days of March and autumn, under the time zones America/New_York, Europe/London, Pacific/Apia, Asia/Kolkata, America/Sao_Paulo, Australia/Lord_Howe and the computer's own.

- 1,650 logs, 9,162 frames compared, 57,821 empty weeks, months and days seen.
- Agreed everywhere: daily totals, the target in force for every day and line, every bar's dates, days covered and days logged, every bar's four values, averages, days logged of days since the first, the streak, against target (days, eaten, target), within 10 %, highest and lowest with the tie rule, water in ml and fl oz, the weight start, end, change and count.
- Disagreement 1: the against-target difference, by 1 and never more, in 1,715 lines (of the 1,532 I split by kind: 272 calories, 1,260 macros). Theirs rounds the true difference; mine subtracted the rounded averages. For calories it only happens when the target changed inside the frame (a whole-number target cannot cause it); for macros also with a target that is not a whole gram. Theirs is the more exact number; mine adds up on screen. Neither is wrong; see optional 4.
- Disagreement 2: All time starts at the first logged day (theirs, as NH3 says) against that month's first day (mine), which changes water and weight only. Theirs follows the decision; see optional 8. With the same start, no difference.
- The unit tests' hand-worked numbers: I worked each by hand (the 2,250 week, November's 2,000.5 to 2,001, the 34 days, the 2,183 against 2,133, the 59 and 80 fl oz, the trend 80.1 then 79.891, the 79.59049, the 2,191 a day) and the browser check's (2,260, 140, 260, 72, 75 over, 2,167 ml, 73 fl oz, 79.15947 kg, 1.9 lb). All correct. 2026-12-04 is a Friday.

**Never a zero-calorie day.** `dailyTotals` only makes days that have an entry; `bucketValues` gives `null` for a bar with no logged day and `averageOf` gives `null` for none; in all 57,821 empty bars theirs was `null`, including this week so far and a first month cut at the edges. On the page an empty bar is drawn as the chart's 2 px stub with the tip "Nothing logged" and no number, its table row says "Nothing logged" and "–", an empty frame's headline says "No food logged in this time frame", Statistics says "Nothing logged" and leaves highest and lowest out, and a failed or impossible read draws nothing. A day whose entries all fail their check does not exist. The two gaps are the missing tip test (M1) and optional 6.

## Data safety (NH11), tested in headless Edge

- **Never creates:** with no database, 11 reads on History's Nutrition view: `indexedDB.databases()` still does not list it. The Food tab's storage then created it whole (version 1, 9 stores).
- **Races with the Food tab's first open:** 40 runs, both orders, in the same tick. Always version 1 with 9 stores afterwards; neither side failed (History read "does not exist" when first, "exists, empty" when second).
- **Byte-identical:** a database with every store filled (foods, meals, good and bad entries, a future day, targets good, off and bad, water good and bad, a waist and a body-fat reading, settings, a tombstone). A dump of every store's key path, indexes, keys and records was identical before and after opening History, pressing all 12 frame buttons and the macro pick, switching views, a re-read, leaving to Home and coming Back (SHA-256 1d80bad36e3564b6 both times). `localStorage` identical.
- **Never upgrades, never blocks an upgrade:** opened with no version (the unit test checks the call); after the read a version 2 open started at once with no `blocked` event; asked for in the same tick as the read, 20 of 20 went ahead with no `blocked` and the read still gave its entries. A version 3 database with an extra store was read as it was and stayed version 3.
- **One read-only transaction, closed on every path:** by reading: success, a missing store, a transaction that cannot start, a failed read, an open that lands after the timeout, and `versionchange`. No write call exists in the file (the unit test greps for it). The paths are right; four lack tests (M2).
- **Bad records are skipped and counted:** "1 saved entry could not be read and is left out. 1 water record could not be read. 1 saved target could not be read, so its days have no target here."
- Not proven: the cancelled creation on WebKit (optional 2).

## Charts, the Workouts view and the switch

- `chart.js`: no diff against main. Also no diff: `chart.css`, `nutrition-data.js`, `nutrition-storage.js`, `nutrition.js`, `workout-storage.js`.
- 375 and 320 px, five years of data, all six frames on both graphs, tables closed and open: no sideways scroll; no control under 44 px; bar labels never overlap.
- Workouts view against main (main's four History files served over the worktree): with the switch hidden, the page is pixel-identical at 375 and 320 px, for all workouts and for `?program=p1` (0 pixels differ over the whole page; the markup below the title is byte-identical; the same focus order). The one change is the 72 px the switch takes. Opened on Nutrition and then switched to Workouts, the figure, its painted muscles and the list match a direct load. `s-history.cjs` passes.
- `textContent` only (no `innerHTML` in the changed files), LF endings, no em dashes, `service-worker.js` lists `nutrition-history.js` and its stamp is current (`verify-project.cjs` passes).

## Merge list (the other agent's Food to Nutrition rename, water and steps)

1. **Water check:** replace `checkWater` (`nutrition-history.js` 183 to 186) with the shared `nutritionData.checkMeasurement`. The main checkout's version is stricter (at most 20,000 ml, a value to 0.1 ml, valid `createdAt` and `updatedAt`), so today the two would disagree on which records are readable. Take `mlPerFlOz` and the water site name from `nutrition-data.js` too, and delete the copies in `settings`. Update the `checkWater` unit test and the test that greps the page for `nutritionStorage`.
2. **Water wording:** History says "73 fl oz a day" (whole); the day screen says "oz" to one decimal ("+16 oz", spoken "fluid ounces"). Pick one.
3. **"Food" on screen:** `history-page.js` 464 ("on the Food tab's Progress view") and 544 ("Set your targets on the Food tab to compare."). "Food log", "Log food" and "No food logged" are the lead's call. The same word is in the History paragraphs of `CLAUDE.md` and `AGENTS.md`.
4. **The reader:** add an all-entries and all-targets reader to `nutrition-storage.js`, load that file in `history.html`, call it and `nutritionStorage.close()`, and delete `readFoodLog` with its cancel trick (optional 2). The offline list already has both files.
5. **Shared files both sides changed:** `service-worker.js` (the same `shellFiles` line and `shellVersion`: merge the list, then run `node tools/stamp-offline.cjs`), `tools/verify-project.cjs` (the test list and the `require` lines), `CLAUDE.md` (the test counts sentence), `AGENTS.md`, `planning/PROGRESSION_HANDOFF.md` (top of the log).
6. **Browser checks:** `s-home.cjs` and `s-a11y.cjs` in `C:\Claude\.tools\browser-checks\` already hold both sides' passes; run them whole after the merge.
7. **Later, not at merge:** steps and the water goal are not on History; a water bar against the goal would fit Statistics.

## Check outputs

- `node tools/verify-project.cjs` (worktree): PASS, 211 profiles, 4,759 references, 29 + 18 + 11 + 78 + 7 + 30 + 21 + 26 + 24 tests.
- `s-history-nutrition.cjs` (scratch copy, worktree on port 8137): all nine parts PASS; a year of logging read and drawn in 159 ms.
- `s-history.cjs`: all seven parts PASS (1,000 workouts: DOMContentLoaded at 38 ms).
- `s-home.cjs`: every check passes up to "390 px, water and steps: the rows", which fails. That check was added today for the main checkout's water and steps, which this branch does not have. Not a fault of this branch.
- `s-a11y.cjs`: every check of the History pass is ok (names, one h1, the live region, 44 px, contrast, the groups, the three charts and their tables, focus). It then fails in the pass appended today for the Nutrition day screen (`[data-water-quick]` does not exist on this branch). Not a fault of this branch.
- My mutation runs: `tools/test-nutrition-history.cjs` caught 65 of 74 breaks of `nutrition-history.js`; `s-history-nutrition.cjs` caught 15 of 32 breaks of `history-page.js`. The misses are listed in M1, M2 and optional 12, plus four smaller ones in the page: the note of unreadable entries dropped, "Up to yesterday" always "today", a day bar's 0.1 g dropped in the table, the weight line drawn without the frame's dates.
- The builder's screenshots (`nh-*.png`): looked at all six; they match what I saw. `nh-calories-weight-375.png` shows optional 1, `nh-macros-weekly-375.png` shows optional 7.

## One-line verdict

Merge after M1 and M2 (tests only): the numbers are right, empty days never count as zero, the food log is never written, upgraded or held (and never created, proven in Chromium, not yet on the iPhone), and the Workouts view is unchanged; do the merge list with the other agent's work, and optional 1 and 2 before the phone gets it.
