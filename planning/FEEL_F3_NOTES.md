# Feel F3 notes: discard workout screen and the scroll line

Step F3 of the Feel run (Release 1, Parts 3 and 4 of the Feel Plan). Branch `feel-discard` from `ec47b60`, port 8443. Not committed.

## What was built
- `discard-sheet.js` (new, `window.discardSheet`): builds its own `<dialog class="start-sheet discard-sheet">` (no dialog tags in
  `workout.html`). Pure `line(workout, now)` gives "Push A · 42 min · 9 sets logged"; `ask(workout, opener)` gives a promise of
  true (Discard workout) or false (Keep going, dim area, Escape, Android back, browser Back). Opens and closes through
  `sheetMotion` (`drag: false`): a bottom sheet rising from the bottom edge on phones, a fade under Reduce Motion; wider, the
  start sheet's centred panel with the existing dialog motion in `styles.css` plus a fade under Reduce Motion.
  Back: opening pushes one same-address history entry; Back closes the menu and keeps the workout; any other close takes the
  entry away again (`history.back()`, awaited before Discard resolves, so `location.replace('index.html')` replaces the
  logger's own entry as before).
  Focus starts on Keep going and goes back to the Discard button on close. Dialog named by its title ("Discard this
  workout?"), described by the line (dots hidden, commas for a screen reader) and the loss sentence.
- `styles.css`: `.discard-sheet*` rules after the start sheet (red Discard = `--error` text, Keep going = `button-primary`;
  solid `#000` scrim under `prefers-reduced-transparency: reduce` or `prefers-contrast: more`; Reduce Motion fade for the wide
  panel). Scroll line: `html { scrollbar-width: none }` and `::-webkit-scrollbar { display: none }` under `max-width: 700px`.
- `service-worker.js`: `discard-sheet.js` in the shell list; fingerprint restamped (`node tools/stamp-offline.cjs`).
- `tools/test-discard-sheet.cjs` (6 tests), registered in `tools/verify-project.cjs`.

## Decisions
- Title "Discard this workout?"; under the line: "The sets you logged are deleted. This can't be undone." (1 set / none worded).
- Set count includes warm-ups (all of them are deleted). Time: "just started" under a minute, "1 h 5 min" past an hour, left
  out when unknown or 12 h or more (as the logger's clock).
- Discard workout above, Keep going last (the bottom, under the thumb), as the start sheet puts its safe choice last.
- On phones it rises from the bottom edge (the iPhone's action sheet, and the app's other question sheets), not from the
  Discard button at the top: the plan's "from where it was opened" read as the app's sheet motion. Lead may overrule.
- 400 ms guard against a double tap answering the menu (as start-flow.js).
- After a discard a Forward entry (the closed menu's) is left in history; Back from Home behaves as before.

## Needs at merge (F2 owns these files)
- `workout.html`: after `<script src="start-flow.js" defer></script>` add `<script src="discard-sheet.js" defer></script>`.
- `workout.js` Discard handler (was 2567-2568):
  ```js
      $('#discard-workout').addEventListener('click', async event => {
        // The app's own question (discard-sheet.js, Feel run F3); the browser's box only if that file is missing.
        if (saving || !(await (window.discardSheet?.ask(draftUnsaved ? { ...withDetails(draft), startedAt: null } : withDetails(draft), event.currentTarget) ?? confirm('Discard “' + (draft.name || 'Workout') + '”? Any sets logged in this workout will be deleted.'))) || saving) return;
  ```
  (the rest of the handler unchanged).
- `tools/verify-project.cjs`: `'test-discard-sheet.cjs'` in the syntax list, and `require('./test-discard-sheet.cjs');` before test-motion.
- Re-run `node tools/stamp-offline.cjs` after the merge.
- Browser checks copy: new `f3-discard.cjs`; `s-logger-extras.cjs` Discard step now taps the menu's Discard workout.

## Checks
- `node tools/verify-project.cjs`: passes except test-coach-ai clock (fails on `ec47b60` too). Discard sheet 6/6.
- Browser checks (port 8443, touch emulation, 375 and 320): f3-discard (91 ok), s-logger-extras, s-logger, s-logger-redesign, ux-sheets, ux-structure, ux-bars, s-a11y all PASS. Screenshots: scratch `shots/f3-discard-{375,320}.png`, `f3-discard-solid-{375,320}.png`.
- Headless Chrome reports Reduce Transparency on by default; f3-discard sets each setting explicitly.

## Security-pass fixes (lead's request, 2026-12-21; `SECURITY_PASS_REVIEW_2.md` S1, S2)
- S1: the first run's goal goes after `#`, never in the query the host receives: `first-run.js` `destination()` gives
  `nutrition.html?targets=1[&then=program]#goal=lose`; `nutrition.js` reads the goal from `location.hash`, else from an older
  `?goal=` address, and keeps `location.search + location.hash` for the setup's one reload. `?targets=1` otherwise unchanged.
  `tools/test-first-run.cjs` expects the new addresses and checks no query holds a goal.
  Browser check: `ux-first-run.cjs` (checks copy) records the requests for `nutrition.html` on Set food targets and expects no
  goal in them, the setup still skipping the goal question ("Question 1 of 7"), and an older `?goal=lose` address the same.
- S2: `tools/test-coach-ai.cjs` `tasksPage` gives `coach-ai-tasks.js` a `Date` fixed at 2026-12-14 09:00 (`FixedDate`), so
  all 43 tests pass on any day.
- `service-worker.js` restamped.
- Checks: `test-first-run` 9/9, `test-coach-ai` 43/43; verify exit 0 (one later run under load 9.8 tripped the timing tests
  `test-offline` 246 ms and the nutrition-history year test, neither touched here). `ux-first-run.cjs` PASS (278 ok, 375 and
  320). `c2c-s-targets.cjs` fails on "Turn brand search off" in the menu, identically on `ec47b60`: an outdated check, not this change.

## Fix round (review `planning/FEEL_F3_REVIEW.md`, 2026-12-21)
- S1: `pagehide` forgets the menu's history entry before closing, so leaving the logger with the menu open stays left.
- C1: `pageshow` takes a leftover menu entry away (after a reload or Back from another page).
- C3: the double-tap guard uses `stopImmediatePropagation()`.
- C4: the hook passes no start time for an empty workout not yet saved (`draftUnsaved`), so the menu shows no time the logger
  does not. **This changes the hook line under "Needs at merge"** (updated above).
- C5: Discard workout takes the menu's entry away as it is tapped, while the page is still inert, so there is no gap.
- C6: Discard workout's red is `#f54863` (4.65:1 on the sheet; `--error` was 4.44:1).
- C7: the scroll rule is `(max-width: 700px) and (pointer: coarse)`, so a narrow desktop window keeps its scrollbar.
- C2 (Forward from Home after a discard opens an empty logger) is left: a page cannot remove a forward entry.
- `f3-discard.cjs`: red value updated; new steps: going to another page with the menu open stays there, and Back returns to
  the logger on its own entry with the menu closed and the workout kept.
- Fix-round checks: verify exit 0; f3-discard PASS (97 ok), ux-first-run PASS to the end (278 ok, server with OLD_ROOT=a173889), s-logger-extras PASS (83 ok).
- C1 completed: the `pageshow` listener moved out of `build()` to the script's start, so a reload with the menu open clears the entry. f3-discard has a reload step (101 ok); verify exit 0. C8 (double tap on Discard lands on Home) is on the later list.
