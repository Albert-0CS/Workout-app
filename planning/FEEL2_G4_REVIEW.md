# Feel Run 2, G4 review: the logger (`feel2-logger`, uncommitted on `fa9a335`)

Reviewer: Opus 5.5, extra-high effort, 2026-12-21. Read only: no app file edited, nothing committed. Read: the Run 2 brief
(G4, Reviewers), Feel Plan "The two aha moments" and Numbers, the overseer's record (G4 R1, R2: no issue raised; it has no
"For the reviewer" paragraph for G4), `FEEL2_G4_NOTES.md`, F3 review C2 and C8, final review C7, the diff, the changed
`f4-burst.cjs` and the new `g4-logger.cjs`.

**Counts: Must 0 · Should 3 · Could 4.**

## Must

None.

## Should

**S1. C7's fix takes away Release 1's "set you did but did not log" question (security pass device S1).**
`workout.js:2395` (`if (warmup) tickWaiting = false;`), read by `hasUnsavedSet` at `workout.js:926-928`.
- Failure: a row filled with the target (a program day or a repeat). The person does the set and taps the tick with no RIR,
  closes the RIR menu (the box is outlined), taps W by mistake and W again. W on emptied the target and W off put it back,
  so the row now equals its starting values, and `tickWaiting` is gone. Finish exercise (or Finish workout, whose
  confirm line "The set you entered but did not log will be discarded" uses the same test) drops the done set without a
  word.
- Seen (reviewer probe `p-c7.cjs`, 375 px): on `fa9a335`, tick + Escape + W on + W off + Finish exercise asks "Discard the
  set you entered but did not log?"; on this branch it asks nothing, and 1 set is saved, not 2. With no W toggle, both ask.
- This is what the final reviewer proposed, but it reverses S1 on this path. The notes say "the tick's question is
  over", but W off makes the row a working set again, one the person has already done.
- Fix: the other way C7 named. Remember the tick across W: `if (warmup) { tickBeforeWarmup = tickWaiting; tickWaiting =
  false; } else if (tickBeforeWarmup && rirChoice === null) { tickWaiting = true; rirBox.classList.add('rir-wanted'); }`,
  and clear `tickBeforeWarmup` wherever `tickWaiting` is cleared (`render`, `:1659`). W off then shows the outline again,
  a pick logs the set, and the question stays. Add the sequence above to `g4-logger.cjs` part 4 (a target-filled row,
  then Finish exercise must ask).

**S2. C8's wait makes every discard 250 to 375 ms slower to reach Home, and with motion it guards against nothing.**
`workout.js:2633-2639`, `discard-sheet.js:141,188`.
- Measured (reviewer probe `p-c2c8.cjs`, 375 px, from the tap on Discard workout to Home's page starting): `fa9a335`
  36 ms under Reduce Motion, 170 ms with motion; this branch 410 ms for both. Under Reduce Motion the sheet is gone 2 ms
  after the tap, so the person stares at the workout they just discarded, frozen, for about 0.4 s. That works against
  Release 2's first goal, the wait after the tap.
- With motion the base had no C8 in Chrome. A second tap at 80 ms hit the leaving sheet, and taps at 200 and 350 ms hit
  the `lower` page move's cover (the click target was `html`, not a Home control). Only Reduce Motion pressed "Set up a
  program" on Home (taps at 200 and 350 ms).
- The notes' cost line (`FEEL2_G4_NOTES.md:27`, "with motion the sheet's leave already takes most of it") is not right:
  the leave takes about 150 of the 400 ms.
- Fix, either:
  - Wait only where something can reach Home: under Reduce Motion, or where the browser makes no page move (no
    `pagereveal`/view transitions). Under Reduce Motion the 150 ms fade also covers part of the time, so about 250 ms
    is enough.
  - Or, at the merge, move the guard to Home as F3 C8 proposed (app-navigation ignoring taps for about 350 ms after
    arriving from the logger) and drop the wait.

  Either way, correct the notes and give the owner the cost as a choice.

**S3. A tap during the moment can open the wrong thing: rows jump 6 px between the press and the click.**
`workout.css:425` (`.summary-exercise` settle, held 6 px down through its 160 ms + i × 60 ms delay), with the skip on
`pointerdown` at `workout.js:2127-2132`.
- The class goes at `pointerdown`, every row jumps up by as much as 6 px, and the click is hit-tested afterwards at the
  final layout.
- Seen (reviewer probe `p-moment.cjs`, 375 px, 60 ms into the moment): a tap 2 px inside the bottom edge of the drawn
  "Barbell Back Squat ›" link opened `library.html?tag=movement-action:knee-extension` (the joint-action link below it),
  not the exercise's history. A tap 3 px above the drawn link opened the link.
- Only the exercise rows have links, so only they cause this. The title, the totals, the bests and Back to home are
  safe. The notes' decision line (`FEEL2_G4_NOTES.md:24`, "set cards and the bests list never move") does not match the
  CSS: both settle 6 px.
- Fix (simplest): drop the `settle` on `.summary-exercise`, so the rows hold still and only their checks pop. Hit
  targets then never move, and the moment still has the badge, the title and the checks. Or end the moment at `click`
  or `pointercancel` instead of `pointerdown`, so the click lands where the finger was. Then correct the notes' line.

## Could

**C1. "New best" / "N new bests" sits at 75 % size for the first 300 ms.** `workout.css:663`: `mark-pop` from
`scale(.75)` with a 300 ms delay and `both`. Seen: `matrix(0.75…)` at 27, 128, 226 and 326 ms, then 1.09. The opacity
and translate checks miss it. The count is a number, and the plan says the numbers can be read on frame one. Fix: start
at full size and pop over it, as `motion-pop` does (`40% { transform: scale(1.08) }`), or drop the delay.

**C2. `f4-burst.cjs` can now pass its second half without the second set being logged.** Lines 35, 80 and 81: with the
`drawn` guard, a tick that never logs leaves every frame `null` ("no second burst" passes). The last logged row is then
the first set, which is also the best, so `best.at(-1) === true` passes too. Today the second set does log (reviewer
probe: 3 rows, `135x8 140x5 150x5`), so this is a gap in the test, not a bug. Fix: check that the logged-row count went
up by one after each `tickAndWatch`. Otherwise the change does not weaken the test: picking the RIR first follows
Release 1's rule, and once the new row is drawn any `.row-burst` still fails it.

**C3. C2's blank moment shows "‹ Home · New workout" and the tab bar.** `workout.js:2858-2863` returns before anything
is drawn, so the page's own HTML shows (screenshot `review-g4/shots/c2-stuck-375.png`) until `pageshow` sends it back.
That took about 30 to 50 ms headless and will take longer on a phone. "New workout" can read as a workout started. If
the Back never happens (no entry before it), the page stays like that, but it is still usable (Home link, tabs). Fix:
hide `#main-content` (or set the heading to nothing) on this path.

**C4. Under Reduce Motion the logger is live for a few ms between the menu closing and `inert`.** The final close is at
once (`sheet-motion.js:301`), so the dialog closes 2 ms after the tap. The body goes `inert` only after `ask` resolves on
`popstate` and the discard is saved (8 ms headless; longer on a phone). A 30 ms second tap already landed on the inert
page, so this is theoretical. Fix: set `document.body.inert = true` as soon as `ask` answers yes (before `changeDraft`),
and undo it if the discard fails.

## Checked and fine

- **Summary moment against the plan.**
  - At most 1.2 s: the class goes at 1199 ms and 1213 ms. With 11 exercises the longest picture ends at 1100 ms and the
    class goes at 1228 ms after the click.
  - Skip and the plain summary: a tap skips it (no animations left). It plays once: a reload, Back and an Edit-then-Cancel
    show the plain summary, and saved summaries from Home never play it.
  - Readable from the first frame: the words and numbers are at opacity 1 on frame one and every frame after.
  - Calm under Reduce Motion: only the badge fades, 150 ms.
  - Never blocks: the listeners are passive, there is no `preventDefault`, no `inert` and no `pointer-events`.
- **C2.** No loop: Forward lands on the menu's entry and bounces Back to the replaced Home. Forward again does the same,
  and Back goes to the original Home. Both loads were fresh (`persisted: false`). No workout is lost (the early return
  needs `!draft`) and none is made (draft `null` after each Forward). A reload with the menu open and a real draft still
  opens the logger. Every logger address is rewritten to plain `workout.html` before the menu can open, so the
  `!dayId && !repeatId && !requested` clauses never block the fix.
- **C8 itself.** No Home control is pressed at 80, 200 or 350 ms, with or without Reduce Motion, at 375 and 320. It
  swallows nothing that would have done anything: the page is leaving.
- **Saved data.** No new keys and no changes to fields. Discard and finish write as before. C7 changes only the unsaved
  row's `ticked` (see S1).
- **The builder's decisions.** "Plays once with no storage" holds. C2 bouncing Back holds. C8 in the logger is in scope
  (see S2 for its cost). The C7 choice is S1.
- `service-worker.js` re-stamp: listed under Needs at merge. `tools/verify-project.cjs` passes.

## Checks run

Reviewer's own copy `review-g4/checks` on port 8514 (stopped after), one headless browser at a time:
- `tools/verify-project.cjs`: PASS.
- `g4-logger.cjs`: PASS (all four parts).
- `f3-discard`, `s-rir-tick`, `s-logger`: PASS.
- `f4-burst.cjs` (with a row-count probe): PASS, 3 rows logged.
- Probes in `/private/tmp/claude-501/s/965652555607/scratchpad/review-g4/probes/`:
  - `p-c2c8.cjs`: the C2 timeline, the blank page, C8 timing and where the second tap lands, run on this branch and on
    `fa9a335`.
  - `p-moment.cjs`: a tap at a moving edge, the bests mark's scale, a long workout.
  - `p-c7.cjs`: on this branch and on `fa9a335`.

## Fix check (2026-12-21)

Scope: only the lines changed in the fix round. Every Should and Could fix holds. The restructure for C4 added one new
fault, so it is **not ready until one line is put back** (F1). Nothing else needs a second look.

**F1 (new; a one-line fix).** `workout.js:2638-2639`:
- What changed: `ask()` now runs before the `saving` test. Before, the `saving ||` in front of the call skipped it.
- Failure: Discard workout is tapped while a save is still running (a set being logged waits on the draft's lock). The
  menu opens, and the handler has already returned. "Discard workout" then closes the menu and does nothing: the workout
  stays, with no message.
- Seen (probe `p-saving.cjs`, the lock held for 3 s during a tick): on this branch the menu opened, and after "Discard
  workout" the page was still `/workout.html` with the draft kept. On `fa9a335` no menu opened.
- Nothing is lost, and the window is normally a few ms.
- Fix: `if (saving) return;` before `const yes = …`.

**How each fix holds:**
- **S1** (`workout.js:2395-2403`, `:2420`, `:1661`): holds. Probe `p-c7.cjs` (a target-filled row, tick, Escape, W on,
  W off, Finish exercise) now asks "Discard the set you entered but did not log?", as on `fa9a335`. The outline is back.
  The check's part 4 covers it.
- **S2** (`:2645-2652`, `DOUBLE_TAP_MS` 300): holds.
  - From the tap to Home starting: 156-171 ms with motion (base 170) and 318-327 ms under Reduce Motion.
  - Taps at 80, 200 and 350 ms press nothing on Home, in both cases.
- **S3** (`workout.css`: no row `settle`): holds. The new tap check passes on this branch at 375 and 320. Against the
  reviewed version with the 6 px row move put back (scratch copy), it **fails**: it opened
  `library.html?tag=movement-action:knee-extension`, so the check catches S3.
  - Against `fa9a335` the same check **passes**. That is expected, not a gap: `fa9a335` has no skip on tap, so its rows
    never jumped under a finger. S3 came in with G4's `pointerdown` skip.
- **C1** (`workout.css:439`): holds. The smallest scale is 1.000.
- **C2** (`f4-burst.cjs`): holds. It now checks that the second set is logged.
- **C3** (`workout.js:2875`): holds.
- **C4** (`:2641`, undone on failure): holds. `inert` is set 2 ms after the tap, together with the menu closing.

Runs, port 8514 (stopped):
- `verify-project`: PASS.
- `g4-logger` (all parts), `f4-burst`, `f3-discard`: PASS.
- Probes `s3-only.cjs` (run on this branch, the pre-fix CSS and `fa9a335`), `p-saving.cjs`, `p-c7.cjs` and
  `p-c2c8.cjs` are in `/private/tmp/claude-501/s/965652555607/scratchpad/review-g4/probes/`.
