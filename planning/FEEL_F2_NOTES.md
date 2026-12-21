# Feel F2: RIR in the set row (notes)

Step F2 of the Feel run (brief: vault `Vision Board/5 Notes/Feel Run Brief 2026-12-21.md`; spec: `Feel Plan.md`, Release 1, Part 2).
Branch `feel-rir` from `ec47b60`, port 8442. Not committed (the lead commits). Plus security pass Should S1 (set saving), given to this step by the lead.

## What changed
- `logger-extras.js`: `window.rirMenu`. Pure: `CHOICES` (F = 0, 1, 2, 3+ = 3), `text` (an old 4 shows "3+"), `spoken` ("Failure", "2 reps left",
  "3 or more reps left"), `choiceOf`, `isRating`, `owed`. DOM: `open({ anchor, value, onPick, onClose, label })`, `close()`, `isOpen(anchor)`:
  one row of four 44 px choices drawn at the box (above it when there is room, right edges matched, 8 px inside the screen), as a
  `popover="manual"` (top layer, so it sits over a modal pop-up) inside the anchor's `<dialog>` when there is one. Escape (focus back to the box,
  the pop-up stays open), a tap outside and Tab close it; arrows / Home / End move; `role=menu` with `menuitemradio`, F named "Failure", 3+ "3 or more".
- `workout.html`: header `Set | Last | lb | Reps | RIR | tick`; `#set-steps`, `#set-effort` and `#effort-ask` gone; one `button#set-rir` in `#set-parts`
  that moves into the row being typed or the editor of a logged set. The line after an easy set reads "We recommend 0 to 2 reps left."
- `workout.js`: the row carries its RIR (`rirChoice`, never filled in from last time). The tick reads the set with `needRating: true`; a working
  set with none opens the menu at the box and the pick logs it (`form.requestSubmit()`, the pick's tap kept for `guardTaps`). Warm-up: the box is a
  disabled dash, the tick logs. The − / + row, `renderSteps`, `weightJump` and the step handler are gone. The logged row shows F (red) / 1 / 2 / 3+.
  An older draft (ec47b60) can hold a logged working set with no RIR: its row's RIR cell is then the box (`.rir-owed`), and the next set, Finish
  exercise and Finish workout still wait for it (`effortOwed` opens the menu there). Spoken: "Set logged. 135 lb × 8, 2 reps left."
  S1: the finish saves each set through `savedSet` (only `workoutStorage.restoreFields.set`, the set's own key order).
- `workout-sheets.js`: the pop-up's set editor has the same box and menu (Save / Add set with no RIR opens it; the pick saves); its tables' column is "RIR".
- `workout.css`: the RIR column, box and menu; at 320 px every target keeps 44 px and Last gets about 32 px (it shrinks first). Menu: fade + 4 px rise
  in 160 ms; under reduced motion a 120 ms fade only.
- Tests: `tools/test-rir.cjs` (9, registered in verify); `tools/test-backup.cjs` guard now also requires `savedSet` at the finish (S1).
- Browser checks (in `browser-checks-feel-rir`): new `s-rir.cjs` (375 + 320, touch), `s-rir-old.cjs` (against ec47b60 at /old/), `s-round-trip.cjs`
  (S1, from the security pass); updated `s-required`, `s-logger`, `s-logger2`, `s-logger-extras`, `s-logger-redesign`, `s-workout-redesign`,
  `d2-logger-coach`, `s-fix2`, `s-fix3`, `s-coach`.

## Decisions
- "3+" saves 3. An old 4 shows "3+" (checked in the menu) and stays 4 unless a new pick is made (so editing its weight keeps 4).
- The editor of a logged set also needs a RIR on a working set (tick/Save opens the menu), as the pop-up did.
- The summary and screen reader say "Failure", "1 rep left", "3 or more reps left" (was "0 left", "4+ left").
- The nudge line: "We recommend 0 to 2 reps left." (one line at 320 px).

## Fix round (2026-12-21, reviews FEEL_F2_REVIEW.md and FEEL_F2_REVIEW_2.md)
- R1 M1 (double tap hits what was under the menu): after a tapped pick, `logger-extras.js` leaves a see-through `.rir-shield` over the menu's
  place for 400 ms (top layer, swallows pointer, touch and click). A new menu removes it at once, so the next tick + pick is never slowed.
- R1 S1 (tap guard ate the next pick): `ignoreTap` never holds a tap inside `.rir-menu` or `.rir-shield`; the pick no longer sets
  `lastTickClick`, and answering an owed set no longer calls `guardTaps`. Five tick + pick pairs 150 ms apart log five sets (s-rir-fast).
- Double tap on the tick (no RIR yet): the tick's tap guard is set when it opens the menu, so the second half neither closes nor
  reopens it; the menu ignores a press the page held off; the guard is cleared on the pick so the next tick is never held. A tap outside
  the menu eats only that same press's click (a new press or 600 ms ends it).
- R1 S2: the tick's menu closed with no pick marks the box (`.rir-wanted`, the owed border) until a pick, a warm-up or the next render.
  `onClose` now runs only when the menu closes without a pick (R1 C7).
- R1 S3: `.rir-box { vertical-align: middle }`: the empty box lines up with the inputs and the row keeps its height on a pick.
- R1 S4: 360 to 399 px: W, RIR, tick 48 px cells (44 px boxes, 4 px apart), Last 64, reps 50, weight the rest (375: Last 64, weight 59,
  reps 46). Under 360 the boxes stay fixed and Last (32 px) wraps "225" over "× 8" at .6875rem (`lastText` keeps "× 8" together).
- R1 S5: `.rir-box.rir-fail` is red. R1 S6: logged rows and the pop-up show "F"/"3+" hidden from screen readers and say "Failure" /
  "3 or more reps left"; the RIR headers say "Reps in reserve" (no `abbr`, so R1 C4 is moot). R1 C3: a logged F on the green row uses a
  lighter red.
- R2 S2 (Enter held or pressed twice logged Failure): the menu opens with focus on the menu itself when nothing is picked (arrows move
  into it), so a second Enter picks nothing; a repeated Enter or Space in the menu is ignored.
- R2 S3: `full-run.sh` (see Needs at merge); `test-rir.cjs` asserts the pop-up's `needRating: true` and Edit workout's four choices.
- R2 C1: tapping the already-checked "3+" on an old 4 keeps 4 (row, pop-up and Edit workout). R2 C2: KEEP IN STEP comment at
  `answerEffort`'s set write. R2 C3: `outdated()` also checks `workoutStorage.restoreFields.set`.
- R2 S1 (lead's ruling, no code change): "3+" saves 3. Effects to know: `coach.js:105` easy card needs every set at 2 or more (3 counts);
  `coach.js:107` "lots left" needs 3 or more, so 3+ still reads "lots"; `coach-ai.js:60` tells the AI "@4 is four or more left": a 3+ is sent as `@3` (exactly 3), which undersells it a little;
  "4 or more" is no longer recorded, so the coach cannot tell 3 from 5 reps left. Old 4s stay 4.

## Needs at merge
- `service-worker.js` shellVersion: restamp after the merge (`node tools/stamp-offline.cjs`); stamped here only so verify passes.
- `workout-edit.js` changed in the fix round on the lead's ruling (F, 1, 2, 3+ from `rirMenu.CHOICES`; an old 4 pressed on 3+ and kept unless
  another choice is tapped; legend "RIR (reps in reserve)"). Not in the brief's file list: check it at merge.
- The checks copy's `full-run.sh` now runs `s-rir`, `s-rir-fast`, `s-round-trip` in lane 1 and `s-rir-old` on a new server
  (port 8450, `OLD_ROOT=$EC47`, a `git archive ec47b60`; default path is this step's scratch copy). Carry these into the merge checks copy.
- `program-setup.js:504` (F1) can use `window.rirMenu.CHOICES` for the same four labels if it loads `logger-extras.js`.
- `equipment.js loggerJump` has no caller in the logger now (left in place, still tested).
- `tools/test-coach-ai.cjs` fails from 2026-12-21 on ec47b60 too (reads the clock; the lead's).

## Results (2026-12-21)
- `node tools/verify-project.cjs`: everything passes but `test-coach-ai.cjs` "a close call answered badly is not sent again", which fails the same way
  on a `git archive ec47b60` snapshot (it reads the clock; the lead's). RIR 9 tests PASS; backup 44 PASS (with the S1 guard).
- Browser checks on 8442 (touch emulation where the check uses it), all PASS after the last change: s-rir (93 checks, 375 + 320), s-rir-old,
  s-round-trip, s-required, s-logger, s-logger2, s-logger-extras, s-logger-redesign, s-workout-redesign, d2-logger-coach, s-fix2, s-fix3, s-coach,
  s5-flows, s-a11y, ux-bars, s-edit, s-review, s-plate, ux-words, ux-sheets, ux-final, ux-structure.
- Not run here (other ports / PHONE_ROOT): phone-update, d3-*, the full run. The lead's full run after the merge covers them.
- Row at 320 px: W 44, Last 32, weight 56, reps 46, RIR 44, tick 44 (all targets 44 px tall). At 375: Last 77.
- Screenshots: `/private/tmp/claude-501/s/965652555607/scratchpad/feel-rir/shots/rir-*-{375,320}.png`.

## Results, fix round (2026-12-21)
- verify: all pass but the known `test-coach-ai.cjs` clock failure; RIR 9 tests (now with the pop-up `needRating` and Edit workout
  asserts) and backup 44 PASS. `service-worker.js` restamped.
- Browser checks on 8442, all PASS after the last change: s-rir (104 checks; alignment, Last width at 375, the owed mark, F red in the box,
  "Failure" said), new s-rir-fast (36 checks: double tap on a choice for set 1, set 2 and the pop-up with the shield proved, five tick + pick
  pairs at 150 ms give five sets, Enter twice / held logs nothing; fails with the shield turned off), s-rir-old, s-round-trip, s-required,
  s-logger, s-logger2, s-logger-extras, s-logger-redesign (3 runs), s-workout-redesign, d2-logger-coach, s-fix2, s-fix3, s-coach, s5-flows,
  s-a11y, ux-bars, s-edit, s-review, s-plate, ux-words, ux-sheets, ux-final, ux-structure.
- Checks updated for the new behaviour: s-a11y (focus on the menu, arrow to F; RIR group names), s-workout-redesign and s-logger-redesign
  (focus on the menu; Last text with no-break spaces), s-edit (message names RIR).
- Fix check N1: at 360 to 399 px Last stays 64 px and wraps ("227.5" over "× 10"; row height unchanged at 50 px). 68 px would leave the weight
  box 40 px at 360. Note: at 360 the 44 px weight box already cuts a typed "227.5" (unchanged by this step). s-rir, s-rir-fast, verify PASS.
