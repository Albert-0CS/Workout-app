# Security pass on the merged Feel run, reviewer 1: data on the device (2026-12-21)

Reviewed: commit 581acbd (branch `feel-merge`, worktree `feel-merge`), the merged Release 1 of the Feel run. The phone
has ec47b60, which passed this pass this morning (`security-pass-2026-12-21/planning/SECURITY_PASS_REVIEW_1.md`).
Read only: no app file edited, nothing committed; this file is the only thing written in the worktree.

Scope: `git diff ec47b60..581acbd` only: the set row and its saving (`workout.js` with `savedSet` at the finish,
`workout-sheets.js`, `logger-extras.js` `rirMenu`, `workout-edit.js`), the backup guard (`tools/test-backup.cjs`), the
Program tab and editor (`program-setup.js`, `weekly-sets.js`), the discard menu (`discard-sheet.js`), the first run's
goal after `#` (`first-run.js`, `nutrition.js`), and the offline list (`service-worker.js`). Data leaving the device is
reviewer 2's (`SECURITY_PASS_MERGED_REVIEW_2.md`, not read by me).

Every test payload in this file is inside a code span on purpose.

## Verdict

**No Must. One Should. Three Coulds.**

- Nothing saved is lost, changed or wrongly restored by the release. A draft as ec47b60 leaves it (a set with no RIR,
  a set rated 4+, a set carrying two fields no restore keeps) opens in the new logger, is finished, and the saved
  workout equals the restore's copy byte for byte. Reproduced in headless Chrome.
- No storage key, backup field or cache name was added, and no shape changed. `workout-storage.js`, `home-data.js`,
  `nutrition-storage.js`, `nutrition-data.js`, `program.js`, `progression.js` and `coach.js` are byte for byte as on
  ec47b60. RIR is saved as before: F is 0, then 1, 2, 3; a set saved as 4 stays 4 until another choice is tapped.
- No typed or restored name becomes HTML in the new UI: the discard line, the Program cards, the workout page, the
  day editor, the page title, and the payload as `?workout=`, `?program=` and `#goal=`. Nothing ran, nothing was
  planted, the policy blocked nothing.
- The discard menu deletes only on a tap on its own Discard workout button: Back, Forward, a reload with the menu
  open, Escape, and a tap 60 ms after it opens all keep the workout; a workout changed in another tab while the menu
  is open is refused, not deleted.
- This morning's S1 and S2 are fixed as asked (`savedSet`, the fixed clock in the AI coach test).
  `node tools/verify-project.cjs` passes whole on this commit, today.

The Should: a tick on a set row no longer logs the set until an RIR is picked, and when the menu is closed with no
pick on a row still showing its filled-in numbers, nothing remembers the tick (S1).

## Findings

### Must

None.

### Should

**S1. A set that was done and ticked can end up not logged, with no question asked, when the RIR menu closes with no
pick.** New in this release: on ec47b60 the tick saved the set at once and asked for the rating after.

- Where: the tick with no RIR opens the menu and returns without saving (`workout.js:2499-2506`, `openRir(true)`
  `:722-742`). A menu closed with no pick only adds a class to the box (`:738-741`, `rir-wanted`), which the next
  redraw removes (`:1481`). `hasUnsavedSet` (`:914-916`) counts only numbers that differ from what the row was filled
  with, an RIR pick or the warm-up mark, so a row still on its filled-in numbers (every set after the first is filled
  from the set before; a program day's from its target) is "nothing typed". Finish exercise asks only
  `confirmDiscardSet()` (`:2557`), Finish workout's warning is the same test (`:2647`), and `persistEntry` saves
  nothing for it (`:1070`).
- Reproduced (`tick-no-pick.cjs`, headless Chrome): set 1 typed 185 × 8, tick, RIR 2: logged. Row 2 shows 185, 8.
  Tick: the menu opens, 0 sets added. Escape (the same as a tap outside or a scroll, `logger-extras.js:481-495`): the
  box is amber, nothing is kept for a reload. Finish exercise: no question, "Flat Bench Press done. Next: Pull-Ups",
  the exercise saved with 1 set.
- Failure: mid-workout, set 2 is done and ticked; the menu comes up; the thumb lands beside it, or the page is
  scrolled, or the phone locks and iOS later reloads the app. The row is not green and the box is amber (after a
  reload, not even that). Finish exercise or Finish workout then goes through with no "set you entered but did not
  log" question, and the workout is saved one set short. The record of a set that was really done is gone, and the
  rules and the coach plan the next session from one set fewer.
- Fix, smallest first: (a) remember the tick: a small state (`tickWaiting = { exerciseId, row }`) set where the class
  is added, cleared on a pick, a log or a change of row, and counted by `hasUnsavedSet`. Then the row is kept for a
  reload (it comes back with the box asking), and Finish exercise, Finish workout and a switch of exercise ask
  "Discard the set you entered but did not log?" as they already do for typed numbers. (b) Or the lead's and owner's
  call: log the set on the tick and leave its RIR owed in its row, which the logger still does for a draft from
  before this release (`RM.owed`, `:747-764`). A check for either: `tick-no-pick.cjs` must end with a question or with
  2 sets.

### Could

**C1. Forward onto the discard menu's old history entry leaves it there.** `discard-sheet.js:61` takes such an entry
away only on `pageshow`; Forward inside the page is a `popstate`, which the file ignores when no question is open
(`:109-113`). Reproduced: open the menu, Back (kept, menu closed), Forward: the page sits on
`{"discardSheet":"discard-1"}` with no menu; a reload with the menu open then lands on that entry instead of the
logger's own. Nothing is deleted or shown that should not be: every case kept the workout. The cost is one Back that
seems to do nothing, and after a finish the address can read `workout.html` over the summary. Fix: the same line for
`popstate` (no question open, not our own Back, the state is ours: go back once).

**C2. If the menu cannot be shown after its question is set up, Discard stops answering until a reload.**
`discard-sheet.js:171-180`: `state` is set and the history entry pushed before `motion().open(...)` or `showModal()`;
if either throws, the promise rejects, `state` stays set, and every later `ask` answers false at `:146`. The workout is
kept, so this is the safe side; the owner could not discard until a reload. Not reproduced (nothing made it throw).
Fix: a `try` around the open that clears `state`, takes the entry away and falls back to `confirm`, as `build()`
failing already does (`:148-152`).

**C3. Still open from this morning's list, unchanged code:** the five saves that do not make room on a full phone,
the repeated exercise's rep range with no top, the backup read whole before its size is checked, no "erase everything
on this phone", the first run's look at the food database on WebKit, and the four hand-written pages published with
no policy (this morning's C1 to C5).

## What is stored where: changes since ec47b60

| Change | Where | In a backup? |
|---|---|---|
| RIR choices are F, 1, 2, 3+ | the same `rir` field on a set, 0 to 3; an old 4 is read, shown as 3+ and kept | Yes, as before |
| A finished workout's sets hold only the restore's five set fields | `workout.js:2603-2606` (`savedSet`) | Yes: what is saved is what a restore keeps |
| The discard menu | a history entry `{ discardSheet: "discard-N" }` on the same address; no storage | No |
| The first run's goal | after `#` in the address, read once and removed (`nutrition.js:150, 186-187`) | No |
| The Program tab's cards, workout page, sets list | nowhere: worked out from the saved program each time | n/a |

`localStorage` after a logged and finished workout: `keep-asked`, `program`, `welcome`, `workouts` (the draft gone);
`sessionStorage` empty. The offline list gained `discard-sheet.js` (`service-worker.js:90`) and a new fingerprint;
verify's offline test passes, so every script a saved page names is in the list.

## Checked and found sound

Scratch: `/private/tmp/claude-501/s/965652555607/scratchpad/merged-sec-1/` (`merged.cjs` and `.out`, `merged-b.cjs`
and `.out`, `tick-no-pick.cjs` and `.out`). Browser runs: headless Chrome through the checks' `cdp.cjs`, one at a
time, the server on port 8481, stopped.

- **An ec47b60 draft through the new logger** (`merged.cjs`). A program day started, then its open exercise given
  three sets as the old logger could leave them: no RIR, `rir: 4`, and `rir: 2` with `feel` (the HTML payload
  `<img src=x onerror=window.__xss=1>`) and `loggedAt`. Reload: three rows, cells "(box)", "3+", "2"; the first row's
  box asks. Finish workout: nothing saved, the menu opens at that row. Pick 1: saved on that set, the 4 untouched.
  Then a warm-up, a set picked F (saved 0), a set typed and ticked with the menu closed by Escape (0 sets added, the
  box asks, the typed numbers back after a reload), a set picked 3+ (saved 3), the second exercise, a name with
  `<b>`, a note. Finished.
  Saved: `100x8/1 100x7/4 100x6/2 45x10w 135.5x8/0 140x5/3 | pull-ups: 50x9/2`. Set fields `weight unit reps rir
  warmup` only: `feel` and `loggedAt` are not saved. `readBackup(JSON.stringify(exportAll()))`'s copy equals the saved
  workout byte for byte; no field outside the restore's lists. The summary's editor shows the pressed choices
  1, 3+, 2.
- **`savedSet`** (`workout.js:2603-2606`) filters each set by `workoutStorage.restoreFields.set`, key order kept; the
  page refuses to run with a storage file that has no such list (`:2699`). The guard test still reads the two
  literals and now also the finish (`tools/test-backup.cjs:947-951`); `PASS: 44`. The editor's path
  (`workout-edit.js:144-169` into `updateWorkout`, `workout-storage.js:296-309`) is unchanged and builds named fields.
- **RIR code.** `readTypedSet` builds the set from named fields and takes 0 to 4 only (`logger-extras.js:283-297`);
  the row, the pop-up editor and the summary editor all leave an old 4 alone when 3+ is tapped while it shows
  (`workout.js:727`, `workout-sheets.js:156`, `workout-edit.js:72`). A new row starts with no RIR (`workout.js:1633`),
  so none is carried from the set before. Text is written with `textContent` and attributes; the menu and the shield
  set positions through the style object, which the policy allows (0 blocks in the run).
- **The discard menu** (`merged-b.cjs`). Line for the payload as the name: shown as text, `ran=null planted=0
  cspBlocks=0`; focus starts on Keep going. An empty workout held in memory: "Workout · no sets logged", "Nothing has
  been logged yet." Kept, with the draft byte-present after each: Back (menu closes, history length unchanged),
  Forward, the menu opened again, a reload with the menu open, Discard tapped 60 ms after opening (the 400 ms guard),
  Escape. A set added by "another tab" while the menu is open, then Discard: refused, "This workout changed in another
  tab", draft kept (`workoutStorage.discard(draftSnapshot)` compares, as before). Discard workout: draft gone, Home,
  finished workouts untouched, history grew by 1 over the whole sequence; Back after it does not bring the workout
  or the menu back. The one new HTML sink is fixed text (`discard-sheet.js:84`); the name goes in with `textContent`
  (`:167`), and the fallback `confirm` takes text. The file uses no storage.
- **The Program tab** (`merged.cjs`). A six-day push/pull/legs program with the payload as its name and at the start
  of every day's name: three cards (`push-a push-b`, `pull-a pull-b`, `legs-a legs-b`), a card opened by a tap and
  closed by Back, the workout page, the day editor, the list, and the payload as `?workout=` and as `?program=`
  with a quote and bracket in `?workout=`: all `ran=null planted=0 cspBlocks=0`, the stored program unchanged by
  looking. Names go in as text and attribute values (`program-setup.js:824-841, 1136-1161`); the one selector built
  from an id is escaped (`:223`), and ids are held to `[a-z0-9-]+` before a program opens (`:269`, `P.blocking`).
  `?workout=` must equal a day's id of the program found (`:272`). Saving, swapping and the unsaved-changes questions
  are the code of ec47b60; the workout page joins the views where the save bar shows (`:93, 109`). `weekly-sets.js`'s
  two additions are pure (`:156, 166`).
- **The goal after `#`.** `first-run.js:93` writes only `lose`, `hold` or `gain`; `nutrition.js:150-151` takes the
  value only if it is one of the setup's goals, from `#` first and an old `?goal=` second. `#goal=lose`, the payload
  as `#goal=`, `?goal=gain` and both together: the targets setup opens, the address becomes `nutrition.html`, nothing
  ran. `cameWith` (`:186`) is used once, for a same-page `replaceState` (`:2335`).
- **The diff as a whole.** Added lines hold no `localStorage`, `sessionStorage`, `indexedDB`, `caches`, `fetch`, or
  outside address; the three style sheets add no `url(` or `@import`; no home path, name, email or key shape; new
  files are one script, three tests and eight planning notes. `workout.html` and `program.html` carry the same policy
  as before.
- **verify.** `node tools/verify-project.cjs`: every suite PASS, among them backup 44, RIR 9, discard sheet 6,
  Program tab 62, AI coach 43 (the clock fix), app shell with the policy on 223 pages, and the offline set.

## Could not test

- A real iPhone or any WebKit: the RIR menu as a popover, the edge-swipe Back with the discard menu open,
  `history.back()` after a reload in Safari, the installed app being reloaded by iOS while the RIR menu is open (S1's
  worst case), the card's view transition.
- The update from ec47b60 to this set through the service worker on a phone, with a workout in progress.
- An RIR owed on an exercise already under Done (the pop-up opens on that set): read, not run.
- C2's failure: nothing made the sheet throw.
- The full browser checks (running on ports 8461 to 8470 during this review) and the other reviewer's file: not run
  or read by me.

## Fix check (2026-12-21, the uncommitted fixes in worktree `feel-merge-fix` on 581acbd)

Checked: only the changed lines of `git diff` there (`workout.js` 12 lines, `coach-ai.js`, `coach-ai-data.js`, the two
tests, the restamped `service-worker.js`) and `planning/FEEL_MERGE_FIXES.md`. Read only; this section is all I wrote.

**Verdict: S1 is fixed. Nothing new found: no Must, no Should, no Could from the fix.**

- **S1 as fixed.** The tick with no RIR sets `tickWaiting` and saves the row before the menu opens
  (`workout.js:2510-2512`); `hasUnsavedSet` counts it (`:919`); the draft entry holds it as `ticked: true` (`:923`);
  a reload brings it back only for a working row with no RIR and marks the box (`:1103-1105`); every new row clears
  it (`:1646`). `s-rir-tick.cjs` and `s-round-trip.cjs` from `browser-checks-feel-merge-fix`: both PASS on port 8481.
  `node tools/verify-project.cjs`: exit 0, 33 PASS lines (RIR 9, backup 44, AI coach 44).
- **Where `ticked` lives.** Only in the typed-row entry, `localStorage` `workout-optimizer:draft-entry`, tied to one
  draft id and revision (`workout-storage.js:203-210`, unchanged). It is not a field of a set: logged sets are still
  built from named fields (`readTypedSet`) and saved through `savedSet`. After a finish or a discard the string
  "ticked" is in no key of storage, in no saved workout and in no backup (run below).
- **The phone going back to ec47b60 mid-workout** (`phone-back.cjs`: the fix at `/`, ec47b60 at `/old/` on the same
  origin, so the same storage; 28 checks, all ok, no page error). A draft with set 1 logged and set 2 ticked and
  waiting (the entry holds `ticked: true`): (1) ec47b60 opens it with no error, shows the row's numbers, writes the
  entry again without `ticked` on the first keystroke, logs and rates its own set, finishes; saved sets are
  `weight,unit,reps,rir`; Progress opens. (2) Opened and finished untouched: the workout is saved with the one logged
  set, the waiting row is not logged by itself. (3) Discarded on ec47b60: draft and entry gone, finished workouts
  untouched; a new workout on the new version starts clean. ec47b60 does not know the tick, so on that version a
  waiting row is only a restored row: its own behaviour, not a wrong save.
- **A stale tick logs nothing and blocks nothing.** `ticked` only feeds `hasUnsavedSet` and the box's amber mark; no
  code path submits from it. Run: ec47b60 logs set 2 after the tick, back on the new version row 3 is not marked,
  no "restored" notice, Finish exercise asks nothing. A reload logs nothing. The row turned into a warm-up and logged:
  no tick kept. A pick in the box after the menu was closed does not log by itself; after a reload the row has its
  RIR, is not marked owed, is still asked about, and the tick logs it once. Finish exercise answered Yes: done with
  its logged sets, nothing owed and nothing logged late after a reload. A crafted entry with `ticked` beside a
  warm-up or an RIR is ignored by the same line (`:1103`).
- **The coach's words** (`coach-ai.js:9, 60, 84`; `coach-ai-data.js:8, 275`). True to the logger: it offers F (saved
  0), 1, 2 and 3+ (saved 3), and an older set can hold 4; the card rows still print `@` and the saved number
  (`coach-ai.js:469`, unchanged). Chat now writes "3+" and "4+" for the same two numbers. Nothing new is sent: no new
  field, the same sets and ratings, and the numbers the answer is checked against are read from the same text
  (`coach-ai-data.js:44`), so 3 and 4 are still known. `coach-ai-2` is used only in a close-call card's fingerprint
  (`coach-ai.js:496`): picks saved under the old words stop matching, which is the intent; what that costs in
  requests is reviewer 2's.

Not tested: a real iPhone reloading the installed app with the menu open; a real going back through the service
worker (here the two versions were served side by side). Scratch: `phone-back.cjs` and `.out`, `fix-logs/`,
`verify-fix.out` in `/private/tmp/claude-501/s/965652555607/scratchpad/merged-sec-1/`. Server on 8481 stopped.
