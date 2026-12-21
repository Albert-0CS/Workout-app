# Feel F2 review 2: saved data and the update from ec47b60

Reviewer 2 (Fable), 2026-12-21. Read only: no app file edited, nothing committed. Worktree `feel-rir`, uncommitted on `ec47b60`.
Scope: what is saved, what a draft holds across a reload and across the update, the S1 guard, backup and restore.
Phone use is reviewer 1's (`FEEL_F2_REVIEW.md`). Known and not reported: `workout-edit.js` still shows 0 to 4+.

Status: finished. **Must 0, Should 3, Could 3.**

Short answer: no path was found that saves a working set without a RIR, drops a field, or changes a saved byte across
the update. Two things do change what the app does with the numbers (S1, S2), and the new checks are not yet in the
full run (S3).

## Must

None.

## Should

**S1. The coach's answers change for the top choice, although `coach.js` is untouched.** The plan says
`progression.js` and `coach.js` need no change because `lotsRating` is 3. Two rules also depended on "4+" being a
different number from 3, and a new set can no longer be a 4.

- Where: `coach.js:326` (a "lots left" card is a close call when the lowest rating is exactly 3) and `coach.js:105`
  (an easy card needs `reps + rir >= top + 1`). Also `coach-ai.js:60`, which tells the AI coach "@4 is four or more
  left" and nothing about @3 now meaning three or more, and the comment at `tools/test-coach.cjs:179`.
- Measured with the same sessions rated 4 and rated 3 (`mine/coach-scale.cjs`, through `C.advise`):
  - 80 lb, 11 11 10 reps in a 10 to 12 range, every set on the top choice. Rated 4: easy card, step up, not a close
    call. Rated 3: same step up, but now a close call ("lots left, barely").
  - 80 lb, 9 9 9 reps in an 8 to 12 range, every set on the top choice. Rated 4: easy card, up to 85 x 8. Rated 3:
    no card, the rule's 80 x 10.
- Failure: someone who tapped "4+" on easy sets now taps "3+". With the AI coach on, every such exercise is sent to
  it as a close call (one paid request each, and it may answer "stay"), where before the step up was certain. And three
  reps under the top with plenty left no longer earns the early step up. Old sets saved as 4 still read as before.
- Fix: the lead's ruling, since the plan fixed "3+ saves 3". Either accept it and write it into the Coach Table and
  the test comment, or keep the old outcome for the top choice: drop the "lots left, barely" close call at `:326` (3 is
  now the top, so "barely" has no meaning) and count a 3 as 4 in the `reps + rir` test at `:105`. Either way, change
  the prompt line at `coach-ai.js:60` to "@3 is three or more left (@4 in older rows)".

**S2. With a keyboard, Enter held or pressed twice logs the set as Failure with no pick made.**

- Where: `logger-extras.js:482` (the menu opens with focus on its first choice, F) and `:452` (`onKey` lets Enter
  through, repeats included); reached from `workout.js:2485`. The form's own guard against a held Enter
  (`workout.js:2457`) does not cover the menu, which sits outside the form.
- Reproduced with real key events (`mine/r5-enter.cjs`): 135 x 8 typed, focus in Reps, Enter held for half a second.
  ec47b60 saves `{weight:135, unit:"lb", reps:8}` and asks. This build saves `{..., rir:0}`. Enter twice, a quarter
  second apart, does the same.
- Failure: on a laptop or an iPad with a keyboard, a set is saved as all-out that was never rated. The coach reads
  rir 0 as "all-out" and may send the weight down. Not reachable from the iPhone's number pad (no Enter key, and the
  keypad closes when the menu takes focus).
- Fix: in `onKey`, `if ((event.key === 'Enter' || event.key === ' ') && event.repeat) event.preventDefault();`.
  For the double press, either open the tick's menu with no choice focused (focus on the menu itself, arrows move
  in), or ignore a keyboard pick in the first 400 ms after it opens.

**S3. The three new browser checks are not in the full run, and two faults are caught only by them.**

- Where: `Workout-app.tools/browser-checks-feel-rir/full-run.sh` is the same file as the main copy's: no `s-rir`,
  `s-rir-old`, `s-round-trip`. The notes' "Needs at merge" does not list it.
- Tried in a scratch copy (`mine/faults.cjs`, 15 faults, the worktree untouched):
  - a field added to the finished sets after the `savedSet` map (`exercises.forEach(... set.loggedAt = 1)` before
    `workout.js:2590`): `test-backup.cjs` PASS 44, `test-rir.cjs` PASS 9. Only `s-round-trip.cjs` fails ("fields a
    restore would drop: set.loggedAt").
  - `needRating: true` removed from the pop-up's editor (`workout-sheets.js:192`): every unit test passes. Only
    `s-rir.cjs` fails.
- Failure: the lead's full run after the merge passes with S1's second half (the round trip) never run, and the next
  change to the finish or the pop-up editor is not checked.
- Fix: add `s-rir` and `s-round-trip` to a lane of `full-run.sh`, and `s-rir-old` to a lane whose server has
  `OLD_ROOT=<git archive ec47b60>`. One line in `tools/test-rir.cjs` for the pop-up:
  `assert.match(read('workout-sheets.js'), /readTypedSet\(\{[^}]*needRating: true \}\)/)`.

## Could

**C1. Tapping the already checked "3+" on an old 4 rewrites it to 3.** `workout.js:725`, `workout-sheets.js:151`.
Seen in `mine/r1-old-draft.cjs`: `{reps:9, rir:4}` became `rir:3` after opening the menu and tapping the checked
choice. The builder's decision ("stays 4 unless a new pick is made"), but this pick changes nothing on screen. Fix:
in both `onPick`s, keep the old value when `RM.choiceOf(old) === value`.

**C2. A field added to a draft set but not to `setFields` is left out at the finish with every test passing.** For
example `{ ...set, rir, ratedAt }` at `workout.js:772`. This is the safe direction (never saved and then lost by a
restore), and what S1 asked for, but nothing tells the builder. Fix: the KEEP IN STEP comment at `:772`, or a browser
check line that a draft set's keys are all in `restoreFields.set`.

**C3. The finish throws if an older `workout-storage.js` without `restoreFields` is ever paired with this
`workout.js`** (`workout.js:2583`; `outdated()` at `:2678` does not look for it). Not this update: ec47b60 has
`restoreFields`, and the worker never mixed old and new files in the simulated update. Fix: add
`!workoutStorage.restoreFields?.set` to `outdated()`.

## Checked and fine

All on port 8455, ec47b60 from `git archive` at `/old/` on the same origin, so both builds read the same storage.
Scripts and logs: `/private/tmp/claude-501/s/965652555607/scratchpad/review-f2b/mine/` and `logs/`.

| What | Result |
| --- | --- |
| Builder's `s-rir-old`, `s-round-trip`, `test-rir` (9), `test-backup` (44) | Pass |
| `verify-project.cjs` | Fails only on the known clock test in `test-coach-ai.cjs` |
| An ec47b60 draft made in the real ec47b60 logger (warm-up, a 4, an unrated set, a half-typed set), opened here (`r1`, 22 checks) | Draft not rewritten on open. The 4 shows 3+, the unrated set has the box, the typed set is back. The tick logs nothing until the owed RIR is picked; the pick saves `rir` on that set only, keys in ec47b60's order. Finished workout has ec47b60's keys |
| That workout in ec47b60, and this build's backup restored in ec47b60 | Reads the same; restored workouts byte for byte |
| Reload at each step here (`r2`, 23 checks) | Menu open then reload: nothing logged. A pick from the box survives a reload and the tick logs it. Tick then pick logs once. The next row never carries a RIR. A warm-up never saves one. Edit row: 2 to F, to warm-up, back to working (Save asks again), Cancel after a pick. Escape logs nothing |
| The reverse: this build's draft opened in ec47b60 | Not rewritten; the typed set is back; ec47b60 logs it unrated and asks, as it always did; finishes with every working set rated |
| Pop-up editor, the finish gate, Discard answered Keep (`r3`, 13 checks) | An unrated set in another exercise stops Finish workout and opens its pop-up on that set. Save and Add set with no RIR open the menu inside the dialog; nothing is saved before the pick. A pop-up warm-up saves no RIR. Keep leaves draft, typed row and pick as they were |
| `savedSet` | Keeps all five fields ec47b60 writes, in the set's own order; an old 4 is saved as 4; an unknown field is left out. Every version since the first has written only these five fields on a set, so nothing ec47b60 saved is lost |
| Simulated update with a workout in progress (`r4`, 10 checks, ec47b60's worker installed first) | The first page after publishing is the whole old logger, the next is the whole new one, no out-of-date notice. Draft untouched. The workout finished before the update is byte for byte the same; the 4 logged before it is kept |
| S1 guard, 15 faults | `test-backup` fails on: sets saved whole again, `savedSet` dropping a field, a field added in the map, `setFields` losing `rir`, a field added to `readTypedSet`, `setKeys` widened. `test-rir` fails on: the row not requiring RIR, 3+ saving 4, F saving 1, `owed` switched off. Not caught by unit tests: the two in S3 |
| Old ratings through the coach | Sets saved as 4 give the same answers as on ec47b60 (`coach.js` and `progression.js` are unchanged). The difference is for new sets only (S1) |

No app file edited, nothing committed, the server on 8455 stopped. `git status` shows this file new beside the builder's work and reviewer 1's file.
