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
