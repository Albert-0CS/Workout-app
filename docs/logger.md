# Workout logger, summary, editing, rest timer, notes

`workout.html` (`workout.css`, `workout.js`, `workout-storage.js`).
**The session screen (redesigned 2026-12-08, the owner's direction and approved demo; decisions in `10-Projects/workout-app/decisions/Decision - Logger Layout.md` in the vault).**
Each exercise is its own rounded box, grouped **Done** (above), **Now** (the open exercise, `draft.active`, expanded) and **Up next** (below); the whole list always shows.
The groups are worked out from the draft each time it is drawn by `window.loggerOrder` in `logger-extras.js` (pure, `tools/test-logger-order.cjs`): an exercise is done when its draft entry has the optional `done: true` (Finish exercise, or moved on from with sets logged); a draft from before the redesign has no such field, so there an exercise you left with every planned set in (or, with no plan, any set) counts as done.
`done` lives only in the draft (device-only); older code ignores it and `finishWorkout` never saves it, so a finished workout's shape is unchanged.
The draft's `exercises` order is the order on screen (Done, Now, Up next), and a finished workout keeps it.
Boxes are found by `data-exercise-id`, never by position.
The exercise's **name** is a teal (`--primary`) link to its profile and the only part of a box that leaves the page; a tap anywhere else on a Done or Up next box opens its pop-up.
**Done boxes** show their sets as chips, one for each run at one weight with the unit inside ("185 lb × 8, 8, 7", `loggerOrder.setRuns`), warm-ups muted with W, the chip with the new best outlined and marked "best"; a screen reader hears each set whole; **Up next boxes** their plan and target weight.
**Tags** (muscle and movement, compact plain words in the library card's colours) show on the open exercise only; its ⋯ menu has the linked tags.
A Done exercise is changed only in its pop-up, never moved back to Now.
**The open exercise** shows its tags and plan ("Today: 3 sets · 8–12 reps"), one question at a time above the table (typo, warm-ups, stall, range, or the swap choice, or **Fix it now**), then its sets as a table `Set | Last | lb | Reps | RIR | ✓` (since the Feel run, 2026-12-21; fits 320 px with 44 px targets, Last gives way first): logged rows (tap one, or its green tick, to change it in an editor row under it with the RIR box, Save, Cancel and Delete set), the row to type (the set's number is the **W** warm-up toggle, a button with `aria-pressed`; the fields start on the target, the RIR box empty; its tick logs the row with every check of the old Log set and starts the rest timer), and the planned rows still to come with their targets.
There are no −/+ buttons and no question after the tick.
**The RIR box** opens a small menu at the box (`window.rirMenu` in `logger-extras.js`: F, 1, 2, 3+; the arrow keys move between the choices, Escape and a tap outside close it; a see-through shield takes a double tap's second half for 400 ms after a pick).
A tick with no RIR opens the menu and the pick logs the set at once.
**The tick is remembered** (`tickWaiting` in `workout.js`): if that menu closes with no pick, the box is outlined, the row counts as a set not logged (`hasUnsavedSet`, so Finish exercise and Finish workout ask), the draft entry keeps `ticked: true` for a reload, and a pick from the box logs the set.
W on drops the outline and W off brings it back (`tickBeforeWarmup`), so Finish exercise still asks; the draft row keeps `ticked: true` with `warmup: true` meanwhile, so a redraw or a reload while W is on keeps it (older versions read that as no tick).
New numbers typed in Weight or Reps while W is on are a new set and forget it; a unit switch keeps it.
The pop-up's set editor uses the same menu. **+ Add set** gives one more row once every planned set is in.
Before the open exercise's first set, until a warm-up is logged in the workout, one line says "Tap the set number to mark a warm-up."
(`loggerOrder.warmupHint`).
A double tap on a tick is held off by place (`guardTaps`), since what is under the finger moves (taps in the RIR menu never are); the 600 ms repeat rule now only guards Save on a logged set.
Changing lb and kg redraws the table, keeping what is typed.
A save that fails while a pop-up is open is said inside it too. **+ Note** opens the note on the exercise.
The coach's line, the guide, the picture and tags, Swap exercise, Move and Remove from workout are in the **⋯** menu.
**Finish exercise** marks it done, moves it to the foot of Done and opens the first of Up next, showing and saying "Bench Press done.
Next: Overhead Press" in a banner with its own popping check, and the screen settles with the finished Done box and the banner in view above the new exercise when they fit (`focusForm` leads), the banner otherwise; a confirmed swap or move shows "... done.
Now: ..." the same way; with nothing left, the Now place offers + Add exercise and Finish workout (and, for an old draft between exercises, Start the next one).
**The pop-ups** (`dialog#exercise-sheet`, modal: focus stays inside, Escape and the backdrop close it, focus goes back to the box's button): a Done exercise's working sets, top weight, weight lifted, every set with its RIR, warm-ups, New best and Under range, its note (with a field and **Save note** to change it) and last time, and **Edit** on each set, **+ Add set** and **Delete set** right there (the same checks as the table, and a working set needs its rating with it; Move waits while a set there is open for changes);
an Up next exercise's target for today (or, with none, last time's sets and notes), any sets already in (editable), and **Swap with current exercise** (or **Start this exercise** when none is open).
Every pop-up has **Move up** / **Move down** (Done among Done, Up next among Up next; the first of Up next moving up, or the open one moving down, changes which one is open) and **Remove from workout**.
**Moving on from an exercise in progress** (sets in but not every planned one) asks first in the page (`dialog#logger-confirm`: "You have a current exercise in progress.
Do you want to do this?"; never `confirm()`); yes finishes it with its sets as they are, still editable from its Done pop-up.
**Animations:** a logged tick pops and draws its check, the row flashes green, a set that is a new best bursts in its row (400 ms, clipped to its cell, once per exercise per workout, remembered in memory only; `f4-burst.cjs`), the finished exercise's check pops with a ring in Done, and the exercises glide from Now to Done and from Up next to Now (`pageMotion.shift` around `drawWorkout`; after a logged set the open box is whole at once, so the next tick can be tapped straight away, `s-rir-fast.cjs`); each under 800 ms, none waits, and under reduced motion the still state shows.
A picked exercise joins Up next when one is open (and opens when none is).
**No setup step** (2026-12-08): an empty workout opened with no exercise is held in memory and saved with its first exercise (its clock starts then), so opening the logger and leaving leaves nothing in progress;
a bare `workout.html`, a profile's `?exercise=<id>` link (adding that exercise), `?quick=1` (the picker opens) and the offline page's link start an empty workout at once;
its name and muscle focus are optional fields in **This workout** beside the list, with no save of their own (it would swallow the next tap): the heading follows as you type, a reload keeps them (the draft entry's `details`), and the next save of any kind or Finish workout takes them along.
A profile's `?exercise=` link with a workout open opens that exercise's pop-up when it is already there, or adds it to Up next and shows it.
The tab bar's "+" calls `window.workoutLogger.addExercise()` (opens Add exercise when a workout is open here; gives false otherwise) and is named "Add exercise" while `workoutLogger.canAddExercise()` holds.
The logger's weights use the `--weight-title` / `--weight-text` / `--weight-control` tokens, and `workout.html` preloads the WOFF2 font.
Only an out-of-date program day link, an unknown summary link or a library that did not load stop at the start screen, with their message.
`?day=&date=&program=` starts the program day as before.
Type weights: 700 for titles and headings, 400 for text, 600 for controls only (the nav branch's `--weight-*` tokens replace the numbers at the merge).
**Finish workout** shows the green completion checklist.
**Discard workout** asks in the app's own sheet (`discard-sheet.js`, `window.discardSheet`, since the Feel run, 2026-12-21; never `confirm()`): "Discard this workout?", a line with the workout's name, time and sets logged, Discard workout in red and Keep going last; it rises from the bottom edge on a phone (a fade under Reduce Motion), and Escape, the dim area and Back keep the workout.
Discard opens nothing while a set is being saved.
Once it is answered the page goes `inert` (undone if the discard fails).
Under Reduce Motion, or in a browser with no page moves, Home opens no sooner than 300 ms after the Discard tap (`DOUBLE_TAP_MS`, `discardSheet.answeredAt()`), so a double tap's second half presses nothing there; with a page move Home starts at once.
Forward after a discard never opens an empty logger: `init` reads `history.state.discardSheet` before anything rewrites it and, with no draft and no day, repeat or exercise link, goes Back to Home (`staleMenu`; a blank logger shows for a moment).
A Back that stays in the page instead reloads it once (`popstate`), which opens a new empty workout.
`tools/test-discard-sheet.cjs`, browser check `f3-discard.cjs`.
On a phone the page's scroll bar is hidden.
**The summary moment** (Release 2, 2026-12-21) plays once, right after Finish: the address then says `?summary=`, so a reload, Back or a redraw shows the plain summary and nothing is stored.
Once the summary is drawn, `.celebrate` is set on it for at most 1.2 s (`MOMENT_MS`) and taken off at the first pointerdown, key, wheel or touchmove, which still does its job (a tap on Back to home goes home at once).
The summary slides in first (`pageMotion.page`); the badge and the checks wait, paused, until it lands, and the 1.2 s starts then.
Every picture ends by 1.1 s after that.
Words and numbers never fade: the title and the bests block settle 6 px, New best pops from full size.
Nothing that can be tapped moves: the exercise rows hold still and only their checks pop.
Under Reduce Motion only the badge fades in, over 150 ms.
Browser check `g4-logger.cjs`, which also covers Discard's double tap, Forward after a discard and W across a tick.
Browser checks: `Workout-app.tools/browser-checks/s-logger-redesign.cjs`, and for the RIR row `s-rir.cjs`, `s-rir-fast.cjs`, `s-rir-tick.cjs`, `s-rir-old.cjs` (against `ec47b60` at `/old/`), `s-round-trip.cjs`.

The summary page is the one place a finished workout is changed.
It offers **Edit workout** and **Delete workout** under Back to home.
The editor is drawn by `workout-edit.js`, and saves through `workoutStorage.updateWorkout`.
Delete goes through `deleteWorkout`, which remembers the id so a restore doesn't bring it back.
Both drop the owner's typo answer about that workout.
`workout.html?summary=<id>&edit=1` opens the editor, and the logger links to it with **Fix it now** after a **No, a typo** answer.
A working set still needs its rating, except an old unrated set left as it was.

Every working set needs an RIR (reps in reserve) rating to be logged (owner's decision, 2026-11-28; since the Feel run, 2026-12-21, it is picked before the set is logged, in the row).
Warm-up sets are exempt.
The choices are F (failure, saved 0, red, said "Failure"), 1, 2 and 3+ (saved 3); an older saved 4 shows as 3+ and is kept unless another choice is picked.
A set logged unrated by an older version (only its drafts hold one) is still owed in its row, and the next set, Finish exercise and Finish workout wait for it.

**Logger extras (added 2026-12-02).**
The **rest timer** (`logger-extras.js` `window.restTimer`, run from `workout.js`) starts when a new set is logged: 2:00, or 1:00 after a warm-up, and from the full length again when the next set is logged early.
It floats at the top of the screen (following `visualViewport` when the iPhone keyboard pans the page), so it never covers the row being typed. −15 and +15 change this rest and the length remembered on this device (`workout-optimizer:rest-lengths`, 15 s to 10 min); one tap on ✕ dismisses it.
It is worked out from a saved end time (`workout-optimizer:rest-timer`), so a reload or a locked phone keeps it right; neither key is in a backup.
The bar drops in from the top edge and leaves the same way (a CSS transition on `display`, `workout.css`).
At the end it buzzes where `navigator.vibrate` exists and turns solid teal with "Rest over", which is all an iPhone gets.
It is cleared on Finish and Discard, and every step fails quietly: it must never stop a set being logged.
**A note on each exercise** (`exercise.note`, one line, 140 characters): typed on the open exercise with **+ Note**, kept in the draft entry for a reload, and saved by the next save of any kind (it has no save of its own, so a tap on a row's tick is never swallowed).
It shows as "Your note on this exercise" beside Last time (the newest from the last 5 sessions, `exerciseNotes.lastNote`), in its Done pop-up, the summary and Home's past-day panel, and is edited in `workout-edit.js` through `updateWorkout` (`workoutStorage.cleanNote` / `withExerciseNote`).
The workout's own note shows as "Workout note last time".
Nothing that sets a target reads either note, and a note-only edit keeps your answers about that workout.
**Search** in the library and the logger's picker is one function, `exercise-search.js` (`window.exerciseSearch`), with gym nicknames ("ohp", "bss", "skull", "chin") tested against the whole library in `tools/test-logger-extras.cjs`; add a nickname there with a test. **+ and −** move by the exercise's own jump; an exercise your program doesn't have moves by its equipment's jump (`equipment.js` `loggerJump` / `freeJump`).
**Why this target, Next time and sharing** (2026-12-09): **Why this target** on an exercise opens the reason for today's target and the last three sessions it stands on; the finished summary has the new bests, a **Next time** card and a share picture (drawn on the phone, handed to the share sheet or saved).
The words are `workout-why.js` (pure, `node tools/test-logger-coach.cjs`): it only puts into words what `progression.js` and `coach.js` decided.
`workout-sheets.js` draws the pop-ups and the Add exercise list and `workout-summary.js` the summary's extras; `workout.js` keeps the workout, its saves and every decision.
The rest timer also plays two short notes when it ends, on by default (`workout-optimizer:rest-sound`, device-only; Web Audio, only with the screen on).
Browser check `d2-logger-coach.cjs`.
