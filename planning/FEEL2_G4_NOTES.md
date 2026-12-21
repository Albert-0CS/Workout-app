# Feel Run 2, G4: the logger (branch `feel2-logger`, from `fa9a335`)

Brief: vault `5 Notes/Feel Run 2 Brief 2026-12-21.md` (G4); spec "Release 2 → The two aha moments" and Numbers in `Feel Plan.md`.
Owns `workout.js`, `workout.css`, `workout-sheets.js`, `discard-sheet.js`. Port 8504. Not committed.

## Plan
1. Summary moment (≤1.2 s, tap skips, numbers readable on frame one, once, Reduce Motion calm).
2. F3 C2: Forward after a discard opens an empty logger.
3. F3 C8: double tap on Discard lands its second tap on Home.
4. Final C7: W on then off after an unanswered tick drops the outline.

## What is built
| Piece | Where |
| --- | --- |
| Summary moment: `startMoment` / `endMoment`, `MOMENT_MS = 1200`; `.celebrate` added once everything is drawn, taken away at 1.2 s or at the first pointerdown, key, wheel or touchmove (capture, passive: the tap still does its job) | `workout.js` (`showSummary`) |
| Its pictures re-timed, every one ending by 1100 ms; words and numbers never fade (new `settle` = 6 px move only, `mark-pop` = scale only); Reduce Motion: only the badge fades, 150 ms | `workout.css` (summary block and the bests block) |
| C2: `init` reads `history.state.discardSheet` before anything rewrites it; with no draft (and no day/repeat/exercise link) the logger opens nothing, and discard-sheet.js's pageshow (C1) goes Back | `workout.js` (`staleMenu`) |
| C8: after a discard the page goes `inert`, and Home opens no sooner than `DOUBLE_TAP_MS = 400` after the Discard tap (`discardSheet.answeredAt()`) | `workout.js`, `discard-sheet.js` |
| C7: W on clears `tickWaiting` (the reviewer's line) | `workout.js` (W handler) |
| Offline fingerprint re-stamped | `service-worker.js` (not mine: re-stamp at merge) |

## Decisions
- "Plays once" needs no storage: only Finish shows it, and the address then says `?summary=`; a reload, Back or a redraw (Edit saved or cancelled) shows the plain summary.
- (Changed in the fix round.) Nothing that can be tapped moves: the exercise rows hold still and only their checks pop. The title and the bests block settle 6 px; "New best" pops from full size. Checks and the badge (decoration, aria-hidden) may fade in.
- A tap that skips also acts (a tap on Back to home goes home at once). A scroll skips too.
- C2: Forward lands on the menu's old entry and bounces Back to Home (a blank logger page for a moment). A page cannot remove a forward entry; this was the cheapest path with no empty workout. Forward again repeats the bounce.
- (Changed in the fix round, lead's ruling on S2.) C8 sits in the logger: the wait (300 ms from the Discard tap) is only under Reduce Motion or in a browser with no page moves (`PageRevealEvent` missing). With a page move Home starts at once (164-188 ms headless, as on `fa9a335`); under Reduce Motion about 320 ms. **For the owner:** the cost is that wait under Reduce Motion; the other way is a tap guard on Home at the merge (`app-navigation.js`) and no wait.
- (Changed in the fix round, S1.) C7: the tick is remembered across W (`tickBeforeWarmup`): W on drops the outline, W off brings it back, a pick logs the set, and Finish exercise still asks about the set not logged. (Fable fix round) Also kept through a redraw or a reload while W is on; new numbers typed while W is on forget it.

## Needs at merge
- `service-worker.js`: run `node tools/stamp-offline.cjs` after merging (fingerprint).
- Checks copy: new `g4-logger.cjs` in `browser-checks-feel2-logger`; add to `full-run.sh` lane1.

## Checks
Run 2026-12-21, port 8504 (stopped), headless Chrome, touch emulation:
- `tools/verify-project.cjs`: PASS (after `stamp-offline.cjs`).
- `g4-logger.cjs` (new, 375 and 320): PASS. Moment: longest picture ends 960 ms; class gone ~1.2 s; all words and numbers at opacity 1 on frame one and every frame after; at most 6 px move; tap skips (no animations left); reload and Edit → plain summary; Reduce Motion: only `fade-in` 150 ms. C2, C8 (80/200/350 ms, with and without Reduce Motion, 375 and 320), C7: PASS.
- Same check against `fa9a335` (git archive): fails each part (moment 1360 ms; Forward opens `workout.html`; double tap leaves the menu open on the logger at 200 ms; the ticked flag stays). So the check catches each fault.
- Existing, all PASS: s-rir, s-rir-tick, s-rir-fast, f3-discard, s-logger, s-logger2, s-logger-redesign, s-logger-extras, s-workout-redesign, d2-logger-coach, s-edit, s-review, s-start.
- `f4-burst.cjs` failed on `fa9a335` too (it ticked with no RIR, which Release 1 forbids, and read an earlier row's burst before the new row was drawn). Fixed in my checks copy (picks RIR first; waits for the new row): PASS.
- Saved data: no new keys, no field changes. C7 only stops `ticked: true` (an existing field of the unsaved row) from staying after W on.

## Not done
- No unit test: the new logic is DOM timing only, and the browser check covers it.
- C2's bounce shows a blank logger for a moment before Home. Only the phone can tell whether that looks bad.

## Fix round (2026-12-21, `planning/FEEL2_G4_REVIEW.md`)
- S1: tick remembered across W (above). `g4-logger.cjs` part 4 now: set 2 on set 1's numbers, tick, Escape, W on, W off → outline back, row on its numbers, entry still `ticked`, Finish exercise asks, a pick logs.
- S2: the wait only under Reduce Motion / no page moves; `DOUBLE_TAP_MS` 300. The check now times tap → navigation: with motion < 250 ms, under Reduce Motion ≥ 280 ms; taps at 80/200/350 ms still press nothing on Home in both.
- S3: `.summary-exercise` no longer settles. Checks: no animated element is, holds or sits in a link or button; a tap 60 ms in on the lowest pixel drawn as the first exercise's link opens that link.
- C1: `mark-pop` starts at full size (check: scale never under 1). C2: `f4-burst.cjs` checks the second set was logged. C3: the stale-menu path hides `#main-content`. C4: `inert` as soon as Discard is answered (undone if the discard fails).
- Results: verify PASS (re-stamped); g4-logger, f3-discard, s-rir-tick, s-logger, f4-burst, s-rir all PASS. Port 8504 stopped. Not shown: that the S3 tap check fails on the old 6 px CSS (not run).
- Fix check F1: `if (saving) return;` before `ask()` in the Discard handler (the later test kept). `g4-logger.cjs` part "save": a set's save held back, Discard opens no menu, the save lands, Discard then opens it. Fails without the line, passes with it. verify (re-stamped), g4-logger, f3-discard: PASS. Port 8504 stopped.

## Fable fix round (2026-12-21, `planning/FEEL2_G4_REVIEW_FABLE.md`)
- S1: the stale-menu path in `init` now takes a Back that stays in the page as "start over": `popstate` → `location.reload()` (once), and a reload at once if that Back already happened while `init` was loading. After the reload the page is on the entry before the menu's, so a new empty workout opens as on `fa9a335`. A Back that leaves for Home (Forward after a discard) never fires it.
- C1: `typedEntry` also saves `ticked: true` while the tick rests under W (`tickBeforeWarmup`), and `restoreEntry` reads it back as `tickBeforeWarmup` when W is on. So a unit switch, an exercise added to Up next, any other keep-typed redraw, and a reload while W is on keep it. Saved data: the same existing field of the unsaved row, now also with `warmup: true` (Release 1 and `ec47b60` read that as no tick: a warm-up needs no RIR).
- C2 (rule): **new numbers typed in Weight or Reps while W is on forget the remembered tick.** The tick was given to the old numbers; the new ones are a new set, so W off brings back no outline, a RIR pick only sets the RIR, and the set is logged by its own tick. A unit switch (same set, converted) keeps it. Chosen over comparing the numbers at W off: no new saved field, and it matches what the user did (typed a new set).
- C3: the Discard handler keeps the button before the first `await`; when the discard fails, focus goes back to Discard workout (beside the message, which is read out).
- Source-matching tests (`tools/test-rir.cjs`, `tools/test-discard-sheet.cjs`) left as they are: the code keeps the lines they look for.
- `g4-logger.cjs` new parts: `reload` (empty workout not saved; saved one discarded in another tab: reload with the menu open → the logger shows; then Discard and Forward → Home, no workout), `c1` (unit kg and back, exercise added, reload, each while W is on → W off outline back, Finish exercise asks, a pick logs), `c2w` (W on, 95 × 10, W off → no outline, a pick logs nothing, a tick logs 95 × 10), `c3` (failed discard → focus on `#discard-workout`). Each new part fails on `062d6d5` (git archive) and passes now.
- Results: verify PASS (re-stamped, `stamp-offline.cjs`); g4-logger (all parts), s-rir-tick, f3-discard, s-logger, f4-burst, s-rir all PASS. Port 8504, one headless browser, stopped. Not committed.
