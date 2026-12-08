# Logger redesign review 2 (logic and data)

Second, independent review of the uncommitted logger session rebuild in the `logger-redesign` worktree (from main b616afe). Scope: data safety, logic, tests. UX is covered by the other reviewer. Read-only: nothing in the repo was changed except this file.

Status: DONE (2026-12-08). "Proved" means I ran it in a headless browser (Edge, real mouse events where it matters) or in Node and saw it. "Believed" means read from the code only. The double-tap findings were made with two mouse clicks 180 to 350 ms apart; on the phone I believe they behave the same, since the logger already guards other buttons against exactly this (`guardTaps`).

Not run: the service worker handing over from main's cached files to the branch's on a real phone. The two versions were swapped on one origin with the service worker off, which covers what each version does with the other's saved data.

## Verdict

**Saved data is safe.** A workout started on main and finished on the branch, and the reverse, keeps every set, note, id and start time, and the finished workout has exactly main's fields. Nothing typed is lost across redraws or reloads. `workout-storage.js` and `workout-edit.js` are untouched.

**One must-fix:** a double tap on a reps-left choice silently changes the weight or reps of the next set. The rest are should-fix logic gaps the redesign opened (taps that land on what moved under the finger, a tap that is dropped, a failure nobody sees, a swap that does nothing, a unit shown wrong, an empty workout that blocks the program day).

## Must fix

### M1. A double tap on a reps-left choice changes the next set's weight or reps (proved)

- Where: `answerEffort`, `workout.js:684-701` (no `guardTaps`); the row of choices is `renderRows`, `workout.js:1304-1306`.
- What happens: you log a set and the choices 0 1 2 3 4+ show under it. A tap saves the rating and the choices row goes away, so the row of − and + buttons moves up under your finger. The second tap of a double tap lands on it. Measured at 375 px and 320 px, two clicks 200 ms apart: on **0** the next row went 135 to 130 lb, on **1** to 140 lb, on **3** from 11 to 10 reps, on **4+** to 12 reps (on 2 it lands between buttons). Nothing says so; the next tick then logs the changed numbers.
- Why must: the app logs a wrong weight without being asked. Main could not do this (the rating buttons did not move anything under them).
- Fix: `answerEffort` gets the click event and calls `guardTaps(event)` after its redraw, as Finish exercise and Swap with current do. Add a browser check with two real clicks (see T3).

## Should fix

### S1. A double tap on a row's tick logs the set and opens it for editing (proved)

- Where: the submit handler, `workout.js:2436-2487` (no `guardTaps`; a submit event has no coordinates); the logged row's tick, `workout.js:1238-1246`.
- What happens: the tick logs the row, and the logged row's green tick takes its place. A second tap 180 ms or 350 ms later opens that set's editor: the reps-left choices disappear and focus is in the weight field. One set is logged (no duplicate), so no data is wrong, but the screen is not where you left it. The 600 ms repeat rule (`workout.js:2440`) only stops a second submit, which the second tap no longer makes.
- Fix: remember the last click on a `.tick-log` or `.log-set` (a click listener on the form) and call `guardTaps` with it after the set is saved. The same fix covers M1.

### S2. Typing the workout name and then tapping a tick drops the tap (proved)

- Where: `saveDetails`, `workout.js:2323-2339`; it runs on the name field's `change`, which fires as the field loses focus. The submit that follows finds `saving` true and returns (`workout.js:2441`). Finish exercise, Finish workout and every pop-up button return the same way.
- What happens: typed "Leg day" in Workout name, then one tap on the tick with the keyboard still up: the name was saved, 0 sets logged, no message. The second tap logged it.
- The code already knows this trap: the exercise note has no save of its own "because a save running when you tap Log set would make that tap do nothing" (`workout.js:2346-2348`).
- Fix: do not save the name on `change`. Put it in the draft with the next save (as the notes are: `save()` and `saveWith()` read the field), keep it for a reload through `persistEntry`, and let Finish workout read the field. Or have the submit handler wait for the save in flight instead of returning.

### S3. A save that fails inside a pop-up shows nothing (proved)

- Where: `changeDraft`, `workout.js:976-981` writes to `#logger-error`, which is under the modal pop-up. `saveSheetSet` (`workout.js:1654-1656`), `moveExercise`, `switchCurrent`, `removeExercise` and `chooseTargets` all just return.
- What happens: with a Done pop-up open on a set being changed, I changed the saved draft as another tab would and tapped Save. The pop-up stayed as it was: no message in it (`#sheet-error` stays hidden), the error box sat at 235 to 328 px, fully behind the pop-up (114 to 812 px). Picture: `r2-failed-sheet-save-375.png` in my scratchpad. The same holds when storage is full.
- Fix: when a save fails while `sheet.open`, show the same words in the pop-up (a `role="alert"` line at its top, with Reload page when stale), or close the pop-up so the page's message is seen.

### S4. "Swap exercise" on a Done box's stall question opens the picker and then does nothing (proved)

- Where: `collapsedBox` shows a question on any box with sets (`workout.js:1215-1216`); the swap choice is only drawn on the open exercise (`nowBox`, `workout.js:1339-1341`).
- What happens: a stalled squat, one warm-up logged, then Swap with current exercise (yes). The squat is in Done with "No rep gained ... Back off / Swap exercise / Not now". Swap exercise opens "Swap Barbell Back Squat: choose another"; after picking, the picker closes and nothing else changes: no "Just this workout / My whole split" choice anywhere, the question still there. `swap` stays set in memory (harmless afterwards: + Add exercise still worked).
- On main the choice was drawn on any card. `completeSwap` still handles an exercise that is not the open one (`workout.js:617`), so only the drawing is missing.
- Fix: draw `swapBlock` on a Done or Up next box too when `swap.fromId` is that box, or leave "Swap exercise" out of the choices on a box that is not the open one.

### S5. Changing lb to kg leaves the logged and planned rows showing bare numbers in the old unit (proved)

- Where: the unit `change` handler, `workout.js:2405-2431`, does not redraw the rows; `loggedRow`, `plannedRow` and `lastText` (`workout.js:1221-1273`) leave the unit out when it equals the one chosen at the time they were drawn.
- What happens: with 135 lb logged, choosing kg in the table's heading converts the row being typed (61.24) but the logged row still reads "135", the planned row "135" and Last "135 × 10", now under a heading that says kg. After a reload they read "135 lb". Until then 135 lb reads as 135 kg.
- Fix: after the unit changes, redraw the table keeping what is typed (`render({ keepTyped: true })`), or always print the unit on rows that are not in the chosen one by re-running `renderRows`.

### S6. Opening the Log tab saves an empty workout, and that blocks today's program day (proved)

- Where: `init`, `workout.js:2706-2713` (a bare `workout.html` calls `startCustomWorkout` at once); Home's `todayPanel`, `home.js:497-501`, shows only Resume workout when a draft exists; `init` ignores a `?day=` link when a draft exists (`workout.js:2684-2686`).
- What happens: one visit to `workout.html` saved a workout named Workout with 0 exercises. Home then said "Workout in progress · 0 exercises · 0 sets logged · Resume workout" and no longer offered the program day. Opening the program day's own link opened the empty workout, with no message. The way out is Discard workout. The clock also runs from that visit.
- On main the same visit showed the start form and saved nothing. The decision note asks for no setup step, which this keeps; the side effect is what I am flagging.
- Fix (keeps the decision): hold the empty workout in memory and save it at the first change (an exercise, the name, a note), or treat a saved workout with no exercises and no note as "none" on Home and in `startProgramDay` (replace it).

## Optional

- O1 (proved) **A profile's Log this exercise link with a workout open.** For an exercise already in the workout nothing happens (main opened it). A new one joins the foot of Up next, off screen, and only a screen reader is told ("Barbell Curls added to Up next."); focus goes to the open exercise. `workout.js:2722-2728`. Suggest scrolling to and focusing the box, as the picker path does (`workout.js:1886-1887`), and for one already in Up next, opening its pop-up.
- O2 (proved) **The 600 ms repeat rule eats a real tick.** A warm-up ticked, then the next row (still on its target, nothing typed) ticked 350 ms later: not logged, nothing said (`workout.js:2440`). Rare by hand. With taps guarded by place (S1), the rule could go, or be limited to the editor's Save.
- O3 (proved, as designed) Main's pre-picked reps-left on an unlogged typed set is dropped when the branch restores it; the set is rated after it is logged. Matches the decision note.
- O4 (believed) `readDraft` opens `exercises[0]` when `active` names an exercise that is gone (`workout-storage.js:110-111`). With Done first in the saved order, that is now a Done exercise. Only a damaged draft gets there.
- O6 (believed) Move up, Move down in a Done pop-up while one of its sets is open for changes redraws the pop-up from the saved sets, so what was typed in that editor goes without a question (`moveExercise` calls `drawSheet`, `workout.js:1827-1828`; the editor's fields are built new each time, `workout.js:1579-1589`). Disable Move while `sheetView.edit !== null`, as Edit and + Add set are.
- O5 (believed) `finishWorkout` scrolls to the first `.exercise-question` on the page, which can be the open exercise's "Fix it now" or swap choice rather than the question it means (`workout.js:2570-2571`). Same on main.

## Tests

**Do they catch regressions? Mostly yes; six gaps.** I changed one rule at a time in scratch copies (never in the worktree) and ran the tests on each.

- **Unit tests** (`tools/test-logger-order.cjs`, 31 changes to `logger-extras.js` and to the fields `finishWorkout` saves): 28 caught. The 3 not caught: two change nothing a person could see (dropping `done` from the exercise Finish opens, which never has it; a negative weight, still refused by the storage check with other words). The third matters: **saving the whole exercise with a spread (`...other`) passes**, because the test only reads the names in the destructuring (`test-logger-order.cjs:263-268`). The browser check catches that one.
- **Browser checks** (28 changes to `workout.js` and `logger-extras.js`, served through an overlay, against `s-logger-redesign`, `s-required`, `s-logger-extras`, `s-fix3`, `s-edit`, `s-fix2`, `s-logger2`, `s-logger`, `s-coach`; the unchanged control passed all nine): 20 caught, most by `s-logger-redesign` alone. Not caught by any of the nine:
  - T4 **Finish workout with a rating owed on a Done exercise** (the pop-up that opens on that set). Removing it passes.
  - T5 **Delete set in the Now table deleting the wrong set** (`splice(0, 1)`). No check deletes a set from an exercise with two.
  - T6 **Removing the open exercise** (the first of Up next should open). Setting `active` to null passes.
  - T7 **The program day's ids on the finished workout** (`programId`, `programDayId`, `programDate`, `programName`). Dropping them passes; Home's "done today" and the schedule rest on them.
  - T8 **The workout note on the finished workout.** Dropping it passes.
  - T9 **The saved order.** Dropping `O.ordered` at finish passes: every draft the checks finish is already in screen order, so only a draft from before the redesign shows the difference, and none is finished in a check.
  - (The legacy done rule is caught by the unit tests only. `done: true` on a swapped-out exercise is redundant with the legacy rule, so removing it changes nothing.)
- Suggested additions to `s-logger-redesign.cjs`: finish the old draft at its end and compare the whole saved object (every field and value, not just "no done"); delete the second of two sets; remove the open exercise; leave an unrated set in Done and tap Finish workout; plus the cases in T3.

- T1 (proved) **`s-coach.cjs` does not pass on main**, though its heading says the old card's path is kept. `closeMenu` (line 51) reads `.open` of `#exercise-sheet`, which main does not have: `TypeError: Cannot read properties of null (reading 'open')` at the first `coachText()` (line 210), after 47 passing lines. Fix: `if (s?.open)`.
- T2 (proved) The other reworked checks run clean on both main and the branch: `s-logger`, `s-logger2`, `s-logger-extras`, `s-required`, `s-edit`, `s-fix2`, `s-fix3`, `s-workout-redesign`, `s5-flows`, `s-history`, `s-a11y`; `s-logger-redesign` on the branch. `s-start.cjs` fails on both: it belongs to the start-flow track (it looks for `.app-start`, which neither tree has).
- T3 (proved by M1, S1, S2, S3, S4, S5, S6 getting through) No check uses two real clicks on the tick or on a rating, types the name before a tick, fails a save inside a pop-up, swaps from a Done box, changes the unit with rows logged, or opens the logger and then a program day. `s-logger`, `s-logger2`, `s-fix2`, `s-fix3` and `s5-flows` mostly print values for a person to read; they cannot fail by themselves.

## What was checked and how

Tools: a scratch server whose root switches between a checkout of b616afe and the worktree on one origin (port 8176), two fixed ones (8174 branch, 8175 main), copies of the browser checks run from my scratchpad so no screenshot in `C:\Claude\.tools\browser-checks` was overwritten. All servers are stopped. Scripts and their output are in `C:\Users\alber\AppData\Local\Temp\claude\b0147d3e513e77ed\bb85dc41-3008-47b3-9b57-0433059b1454\scratchpad\r2\`: `checks\r2-handover.cjs`, `checks\r2-probes.cjs`, `checks\r2-probes2.cjs` (with their `.out.txt`), `mutate-unit.cjs`, `mutate-browser.cjs` (results in `mutate-unit.out.txt` and `mut-browser\_summary.txt`). The scratchpad can be cleared by a reboot; the findings above do not depend on it.

Proved:

- `node tools/verify-project.cjs`: PASS (33 logger order tests among them).
- **Main to branch, one origin.** On main: a program day, a warm-up and three squat sets, Finish exercise, bench with one set, a typed exercise note, a workout note, and an unlogged typed set with a rating picked. Then the branch on the same origin:
  - opens with no error, groups Done squat / Now bench / Up next the rest;
  - the typed set (157.5 × 7), the exercise note and the workout note are restored; opening does not rewrite the draft (byte for byte the same until the first save);
  - the restored set logs and is then rated; Swap with current (confirm, yes), a set, Finish exercise, Finish workout;
  - the saved workout has only main's fields: workout `id, date, name, focusTags, exercises, format, note, programId, programDayId, programDate, programName, finishedAt, startedAt`; exercise `exerciseId, sets, plannedSets, repRange, targetSource, note` (no `done`, no `targets`, no `plan`); set `weight, unit, reps, rir, warmup`. Same id and start time as the draft main made. The draft and draft-entry keys are removed.
  - main then reads it: the summary page, History (2 rows), and `readWorkouts()` gives the identical object on both versions; the summary's text (sets, bests, notes) is the same on both. The editor opens on the branch.
- **Branch to main to branch.** A draft with `done: true` and a typed set opens on main with no error, in the branch's order, with the typed set restored; main logs sets and re-opens the Done squat; back on the branch the squat is Now (its `done` is ignored while open), the exercise main left with 2 of 3 sets sits in Up next with "2 of 3 sets logged"; the finished workout has no `done`.
- The code that builds the finished workout (`workout.js:2541-2578`) is main's line for line, except that the exercises pass through `O.ordered` first (Done, Now, Up next order).
- **Typed input across redraws** (all kept, no prompt): adding an exercise, Move down in Up next, a name save (the draft entry follows the new revision), rest +15, a reload ("Unlogged set restored"), removing an Up next exercise, a rating saved, a set saved in a Done pop-up. Opening a logged set over a typed row asks first. A logged set being edited comes back after a reload with its typed reps and rating. A set typed in the extra row after + Add set comes back after a reload.
- **Ratings.** With a rating owed: the next tick, Swap with current, Finish exercise and Finish workout all wait and put focus on the choices. Moving on while a logged set's editor is open leaves an unrated set in Done; Finish workout then opens that exercise's pop-up on that set with the choices. A pop-up's new working set needs its rating.
- **Delete.** In the Now table (asks, then the row to type comes back). A Done exercise's only set: it goes back to Up next without `done`, the pop-up redraws as Up next.
- **Notes.** A note typed on the open exercise is saved by Finish exercise and by Swap with current (also with no sets logged), shows in the Done pop-up, and the box empties for the next exercise. The workout note is saved with each save.
- **Starts.** `?quick=1` opens the picker on an empty workout; an empty row's tick is refused with "Enter a weight of 0 or greater."; a double tap on Finish exercise does nothing more (guarded); `?exercise=` with no exercise open opens it.
- **Offline.** Every script and stylesheet `workout.html` loads is in the service worker's list.
- `workout-storage.js` and `workout-edit.js` are untouched by the diff, so the lock, the all-or-nothing writes and the revision checks are main's.

Believed (read, not run): the questions' order and answers (`questionFor`, `answerQuestion`, `answerRange` are main's code; the reworked `s-logger`, `s-logger2` and `s-coach` runs on the branch exercise typo, stall, back-off, range and swap); `init()`'s element list covers every element the new screen moves; an old cached `workout.js` on the new page passes main's list and then fails into "Something went wrong. Reload" (the service worker never mixes versions, so this needs a stale HTTP cache).

## Decisions I made myself that change what the owner sees

None. This review is read-only.
