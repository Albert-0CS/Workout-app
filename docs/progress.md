# Progress tab: Workout, Body, Nutrition, personal bests, weekly sets

`history.html` is the **Progress** tab (called History until 2026-12-08; file name and address unchanged; the word History now means only one exercise's past sets).
Since 2026-12-09 it has three sections, **Body | Workout | Nutrition** (three `aria-pressed` buttons in a named group, `progress-page.js`).
One pill (`.history-views-pill`, placed by `--pill`) glides to the button pressed on the tab bar's spring; it is a CSS transition, so a second tap turns it mid-way.
The sections slide side by side with it (`pageMotion.slide`), and so do a week, a range and a metric in the cards below.
Under Reduce Motion there is no pill, and the pressed button's own fill fades in over 150 ms.
`?view=body|workout|nutrition` keeps the choice on reload and Back (`replaceState`); the old `?view=workouts`, a `?program=` with no view and `#history-scope` open Workout; with no view it opens on the section used last on this device (`workout-optimizer:progress-view`, device-only, never in a backup), else Workout.
So a link meant for the workouts says `history.html?view=workout` (`tools/test-progress-page.cjs` fails on a page link without a view); the tab bar keeps the plain address.
Pure helpers are `progress-data.js` (`window.progressData`).

**Workout** (in this order, the lead's ruling of 2026-12-13): **Show** (all workouts or one program, `?program=<id>`; everything below counts only its workouts; its all-time totals sit in a closed disclosure), **Muscles trained**, **Stats**, **All workouts**. *Muscles trained* (`progress-muscles.js`) is the rotating figure coloured by training stimulus for this week, the last 4 weeks or this month, each stepping back to your first workout, over a small box with the top 3 muscles that opens to the full list.
The colour is `muscle-stimulus.js` (`window.muscleStimulus`: `compute`, `paint`, `renderLegend`; `node tools/test-muscle-stimulus.cjs`): one violet ramp, a main-muscle set counting 1 and an assisting set 0.25, scaled to the most-trained muscle of the period.
Only the shading is weighted: every number in words is whole sets as a main muscle, and the weighted value is never printed.
It loads after `anatomy-turntable.js` and before `progress-muscles.js`;
without it the figure stays neutral and the list still counts. *Stats* (`progress-workout-stats.js`, moved from Home): This week, 2 weeks, Month (calendar month in Monday-to-Sunday weeks, `weeklySets.monthWeeks`) and Year (monthly bars), with workouts, weight lifted (weight × reps, in lb), sets, reps, personal bests and the week streak, the period before beside the lead numbers, a graph of weight lifted, workouts or sets whose bars list that period's workouts, and recent personal bests. *All workouts* (`history-page.js`) lists every saved workout, newest first, by calendar month: date, name and program, exercise and working-set counts, the note (always as text) and a "New best" marker;
a row opens `workout.html?summary=<id>`.
Off-screen months use `content-visibility` with a height estimate, so a thousand workouts open quickly; the list redraws only when saved workouts change and keeps the first row in view where it was.
The empty state's Start a workout hands over to the tab bar's "+".

**Body** is the weight trend and goal, body fat, measurements and progress photos that were the Nutrition tab's second view (`nutrition-progress.js`, `nutrition-photos.js`, `nutrition-zip.js`, unchanged files on the same stored data; their rules are in `docs/nutrition/body.md` and `docs/nutrition/photos.md`).
They need `window.foodTab`, which here is `progress-body-ui.js` with `progress-body.css`: a second copy of the Nutrition tab's sheet, toast with Undo, write guard and fields.
**A change to those helpers in `nutrition.js` or `nutrition.css` goes in both copies.**
Body reads the food log only when it is first shown.

**Personal bests** have one definition, `records.js` (`window.workoutRecords`, pure): a workout's strongest working set of an exercise when it is stronger than every set of it in earlier workouts.
Stronger is heavier, or as heavy with more reps (weights in pounds, to 0.01 lb).
Warm-ups never count, a tie is not a best, the first time is not a best, and there is at most one per exercise per workout.
Assisted exercises (`assisted-` ids) have none, since the weight logged there is the help, and a workout you answered "No, a typo" about (`readAnswers().setAside`) is left out until fixed.
A page that shows some workouts (a program's) works bests out from every workout and keeps those in the workouts shown, so every page agrees.
Home's stats, the logger, the summary, History and each exercise's day view all use it; don't write a second one.
**Weekly sets** are `weekly-sets.js` (`window.weeklySets`, pure): a muscle's number is the whole count of working sets where it was a primary muscle of the exercise; sets where it was only secondary are shown on its row ("4 more as a helper", or "Helper only" with "4 sets as a helper") and never added in.
There are no half sets: you asked for them to be removed (2026-12-03).
It also holds the calendar-month weeks used by an exercise's Month view (Decision - Month Definition; `shiftMonth` and `stepMonth` give the previous and next month buttons there, added 2026-12-05: they step only to months with a session, back to the exercise's first session's month and forward to its last session's, and are hidden when every session is in one month; choosing any range button, Month included, opens on the last session's month again), `planSets` (2026-12-05: the Program tab's **Sets per muscle** section, the same whole-set count for a program's planned sets: a weekly program counts a week, a rotation one round of its cycle, never scaled to 7 days, a flexible program one time through its workouts; since the Feel run, 2026-12-21, `planList` gives a plain list, "Chest 9", main sets only, most first, with no warning; `planText` is no longer used by a page), `workoutCards` (the Program tab's one card per different workout), the muscles drawn on the History figure and the program naming shared with Home.
`window.anatomyTurntable` (`build`, `paint`) is for pages whose muscles change; profiles keep building from `data-anatomy-muscles`.
Tests: `node tools/test-history.cjs` (run by `verify-project.cjs`); break a rule in a scratch copy and it must fail.

**Nutrition** (`progress-nutrition.js`, since 2026-12-09; it replaced the time-frame graphs of 2026-12-04, decisions NH1 to NH19) shows one Monday-to-Sunday week at a time, with a step back and forward: calories per day, then protein, carbs or fat per day, each with the target as a dashed line (`chart.js`'s `include` makes the axis reach it), a tap on a bar reading that day, and a few statistics in a disclosure, closed by default.
A day with nothing logged is never 0 kcal: it is a stub bar that says "Nothing logged" and is left out of every average.
Daily totals are `nutritionData.daySummary`'s; the target for each day is the one in force (`targetPicker`, the same rule as `nutritionStorage.targetFor`); on Keto and Lower carb days it says net carbs.
The maths is `nutrition-history.js` (`window.nutritionHistory`, pure, touches no storage) and `progress-data.js`.
It never writes the food log: `nutritionStorage.readHistoryLog()` (NH11; it never goes through that file's `open()`) opens it read-only without a version, and only when `indexedDB.databases()` lists it where that exists (else a database that does not exist is cancelled, not created), reads entries, targets and measurements in one transaction, checks every record, and closes after, on every error, after a late open and on `versionchange`;
its 10 second limit covers the list of databases too.
With no IndexedDB or a failed read it says so, with Try again, and shows nothing, never zeros.
It reads again on coming back into view, on a back/forward return and on a weigh-in or unit change in another tab, and a slower, older read never replaces a newer one.
Tests: `node tools/test-progress-page.cjs`, `node tools/test-nutrition-history.cjs` (both run by `verify-project.cjs`); browser checks `s-history.cjs`, `s-history-nutrition.cjs`, `stim-figure.cjs`, and every section in `s-a11y.cjs`.
