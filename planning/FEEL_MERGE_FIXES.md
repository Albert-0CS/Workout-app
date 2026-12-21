# Feel Release 1 merge fixes (2026-12-21)

Branch `feel-merge-fix` from merge `581acbd` (F1 + F2 + F3). Not committed.

## Device S1: a ticked set whose RIR menu closed with no pick was forgotten
Ruling: RIR stays required; the tick is remembered.
- `workout.js`: `tickWaiting` is set when the tick opens the menu for a working set with no RIR (and the entry is saved at
  once), counted by `hasUnsavedSet`, kept in the draft entry as `ticked: true` (the existing draft-entry key; it never
  enters history or a backup), brought back by `restoreEntry` with the box marked owed, and cleared on every new row
  (a log, a change of row or exercise). So Finish exercise, Finish workout, a switch of exercise and the picker all ask
  "Discard the set you entered but did not log?", and a reload brings the row back still owed.
- Check: `s-rir-tick.cjs` (new, in the checks copy and in `full-run.sh` lane 1): set 2 on set 1's numbers, tick, Escape,
  Finish exercise asks (answered No, nothing saved short); tick, reload: row back with its RIR owed, the restore notice
  shown, Finish exercise still asks; a pick logs it and no tick is kept. It fails with the `hasUnsavedSet` change removed.
- `tools/test-rir.cjs`: asserts the four wiring points.

## Leaving S1: the ratings' words sent to the AI coach (wording only, no rule change)
- `coach-ai.js`: the prompt says the ratings are @0 (F, all-out), @1, @2 and @3, @3 being the top choice "3 or more
  left" that can mean many more, and that older sets may show @4, four or more left. The close-call example's last row is
  `70x13@3 70x13@3 70x12@3` (no @4). `settings.version` is `coach-ai-2`, so picks saved against the old words stop
  matching.
- `coach-ai-data.js` (chat): "reps left 0, 3+, 4+, 2" in place of the bare numbers (a 3 is "3+", an old 4 "4+").
- `coach.js` and the close-call rules are unchanged (the owner decides those at the check-in): every set at 3 still
  gives "lots left, barely" and is sent.
- `tools/test-coach-ai.cjs`: new test for the words, the example, the version and chat (44 tests); `test-coach.cjs` passes.

## Results
- `node tools/verify-project.cjs`: passes whole (exit 0). `service-worker.js` restamped.
- Browser checks on 8442: s-rir, s-rir-fast, s-rir-tick, s-round-trip, s-logger-extras PASS.
- e-ai-coach on its fake server at 8489: 33 of 33 passed.
- Servers stopped.

## Full run on 581acbd: the 6 failures (2026-12-21)
All in the checks copy `browser-checks-feel-merge-fix`; no app change. Each rerun alone on 90fd460 (ports 8471-8476, stopped).
- `phone-update.cjs` ×3 (d: ec47b60 at /, e: ec47b60 at /Workout-app/, f: c50f1a1): stale check. The phone's draft holds a set
  logged with its rating still owed; step 3 answered it in the old after-tick question (`#effort-ask`). Now it taps the set's
  owed RIR box in its row and picks 2 (the old question is still used if present); `logSet` picks 2 when the tick opens the
  menu. Every saved-data assertion kept, including the finished set's `rir` = 2. All three PASS.
- `s-history.cjs`: stale check, not an app fault. The tick with no RIR opens the menu (Feel F2); the check now picks 2, and the
  new best is marked on the logged row at once ("personal-best marker" PASS). A second stale line: the row's rating reads
  "1" shown and "1 rep left" said (was "1 left"). PASS.
- `h-home-previews.cjs`: stale check, not load and not Release 1. It fails the same way alone on ec47b60. At 320 the Last
  week card (above Nutrition, from 93fbc44) gives back the 24 px it keeps for a food row once it knows there is none and it is
  below the screen's bottom (`home-week.js drawCard`, by design). The check now measures Last workout and the backup line from
  the Nutrition card's top; the layout-shift check (CLS 0, no shifts) still covers what is seen. PASS.
- `s-backup.cjs`: server setting (port 8464 = 8002f23); rerun alone with OLD_ROOT=old-8002f23: PASS.

## Final review (FEEL_FINAL_REVIEW.md), fixes on 90fd460 (2026-12-21)
- S1: a pick from the outlined RIR box after the tick's menu closed with no pick (or after a reload) now logs the set and
  starts the rest: `workout.js` `if (logAfter || tickWaiting)`. `s-rir-tick.cjs` step 1b: tick, Escape, Finish exercise
  answered No, tap the box, pick: two sets, the rest timer saved, the next row unmarked; it fails without the fix.
- S2: `AGENTS.md` brought up to date: the RIR rule (picked before logging, F/1/2/3+, old 4 kept), the row
  `Set | Last | lb | Reps | RIR | ✓` with no −/+ row and no question after the tick, `rirMenu`, the remembered tick
  (`tickWaiting`, `ticked` in the draft entry), the Discard workout sheet (`discard-sheet.js`), the Program tab (opens on the
  program in use, workout cards, the `workout` view, four views), `planList` in place of `planText`'s amber warning, and
  the new browser checks. `CLAUDE.md`'s suite list names `test-program-tab`, `test-rir` and `test-discard-sheet`.
- Coulds done (a minute each): C2 (`program-setup.js` hint drops "This is what the app assumes for a set you don't rate";
  `about.html` "rated it F (failure, no reps left)"; `program.js` check message "F, 1, 2 or 3+"), C4 (the setup's 3+ is
  said "3 or more"), C5 (`readTypedSet` checks the weight limit before asking for the RIR; test in `test-rir.cjs`).
  Left: C1 (grey confirm boxes, for the check-in), C3 (mid-update owed set, leave), C6 (carry the checks to the main copy
  at the merge to main; this file's lines are uncommitted).
- `f1-program-tab.cjs` expects the setup's 3+ to be said "3 or more" (C4). verify PASS (exit 0); s-rir, s-rir-fast, s-rir-tick, s-round-trip, s-logger, s-logger-extras, s-required, f1-program-tab, f3-discard PASS (port 8471, stopped). `service-worker.js` restamped.
