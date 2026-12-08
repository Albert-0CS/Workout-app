# Logger redesign: general review (UX, layout, interaction, accessibility, wording)

Status: COMPLETE (2026-12-08). Read-only review; no repo file was changed except this one.

Scope: the uncommitted changes in the `logger-redesign` worktree (from main b616afe). A second reviewer covers logger logic and data safety in depth (`LOGGER_REDESIGN_REVIEW_2.md`); this file covers UX, layout, interaction, animations, accessibility, wording and requirement coverage.

## Verdict

The redesign matches the approved demo closely and the set table is clearer than the old form. It is not ready to merge yet: three things the owner will see in normal use on a phone are wrong (Must fix 1 to 3), and all three have small fixes that I tried in the browser. Everything else is polish.

## What was checked

- `node tools/verify-project.cjs` in the worktree: PASS (every suite, 33 logger order tests).
- Browser scenarios against the worktree on port 8173: `s-logger-redesign`, `s-logger`, `s-logger2`, `s-logger-extras`, `s-edit`, `s-a11y` all exit 0. The builder reworked these for the new design, so they are not independent evidence. They do not catch any of the Must fix items below.
- My own driven sessions (scripts and about 75 screenshots in the session scratchpad, folder `review-general`):
  - a program day at 375 x 667: open, tick, rating, warm-up, steps, row editor, ⋯ menu, Up next pop-up, Swap with the confirm, Finish exercise, Done pop-up with an edit and a refused save, tab order, Finish workout;
  - a free workout at 320 x 568: empty start, picker, kg, note, three added exercises, Move up within Up next and across the open exercise (confirm, Escape, Yes), Move down from ⋯, Finish to "All exercises done", Move within Done, + Add set in the Done pop-up;
  - Done boxes with varied sets at 390, 375 and 320; reduced motion; 760 and 1280 px; where the name link catches taps; leaving for a profile and coming back.
- Every audit at 375 and 320 found no sideways scroll, no control under 44 px and no unnamed control, on the screen and in every pop-up. Reduced motion: every new animation computes to `none`.
- The scratch server is stopped. Nothing in other worktrees or in `C:\Claude\Workout app` was changed (I read `nav-home`'s `styles.css` once, to check the weight rule).

## Must fix

### 1. The Finish exercise celebration and message are hidden

`workout.js:2501-2523` (the Finish handler), `workout.js:784-808` (`focusForm`, the top element chosen at line 799), `workout.css:209-222`.

After Finish exercise the page scrolls so the new open exercise's name sits just under the rest timer (`scroll-padding-top: 84px`). The banner "Overhead Press done. Next: Flat Bench Press" is the element right above that name, so it lands under the timer. The finished box, whose check pops, is above it and off screen. Measured: at 375 x 667 the banner was at y = -89 and the finished box at y = -241; at 320 x 568 the banner was at y = 0 to 59 with the timer covering 8 to 70. The timer is showing almost every time, because a set was logged less than two minutes earlier. The owner asked for a celebratory check and feedback that they finished and are moving on; a sighted user gets neither. The same happens after "Yes, finish ..." in the confirm.

Fix: in `focusForm`, when the banner is showing, treat it as the top of what must be in view, and when the just-finished Done box also fits above the row to type, start from that box. Tried by scrolling by hand: at 375 x 667 the finished box, the banner, the new exercise's name and its row to type all fit (500 px needed, about 519 px free with the timer showing). At 320 x 568 only the banner down to the row fits (374 px). Also draw the animated check in the banner itself (it already has a static check), so the celebration is seen even when the Done box does not fit (320 x 568).

### 2. The rest timer is hidden behind the header at the top of the page

`workout.css:454` (`.rest-timer { z-index: 5 }`) against `styles.css:134` (`.site-header:has(.app-tabs) { position: relative; z-index: 6 }` under 700 px).

With the page at or near the top, the header paints over the timer: three of four sample points on the timer hit the header, and only a teal sliver shows (the builder's own `extras-timer-375.png` shows it too). The CSS is not new, but the redesign makes this the normal case: the first exercise's row is on the first screen, so the first sets are logged without scrolling.

Fix: `z-index: 7` on `.rest-timer`. Tried: the timer shows in full, and the tab bar still sits above the page.

### 3. In the pop-up's set editor, "Reps" is printed above the unit dropdown

`workout.css:255-257`, markup at `workout.js:1623-1628`.

The hidden "Weight unit" label is taken out of the grid, so the "Reps" label falls into the second column: the editor reads Weight [135], Reps [lb], then an unlabelled [5]. Measured at 320: label x = 131, reps field x = 197. This is the editor the owner asked for ("edited in that window"), in both Change and New set.

Fix: `.sheet-editor .editor-fields label[for="sheet-reps"] { grid-column: 3; }`. Tried at 375 and 320: the label sits over the reps field.

## Should fix

1. **No visible "done" message after the confirm.** `workout.js:1783-1816` (`switchCurrent`). After "Yes, finish Barbell Back Squat" the screen reader hears "Barbell Back Squat done. Now: Overhead Press." but `#finish-banner` stays hidden. Set `finishBanner` there too when the exercise left is done.
2. **A Done exercise's note can no longer be added or changed.** `workout.js:1737`. The Done pop-up shows the note read-only, or "No note on this exercise today." The old logger let you go back to any exercise and change its note. Add the note field to the Done pop-up.
3. **Changing lb to kg leaves the other rows' numbers without a unit.** `workout.js:2405-2431`. The handler converts the row being typed and the step buttons only. A set logged as 205 lb still reads "205" under a KG heading, and Last and the planned rows stay in pounds with no unit. Redraw the rows after the change (keeping what is typed), so cells in the other unit carry it, as they do after any other draw.
4. **The unit dropdown is 12 px on touch screens.** `workout.css:162`. iOS Safari zooms the page when a form control under 16 px is focused; the old dropdown had a rule for this (`workout.css:373`) that no longer matches. Add `@media (pointer: coarse) { #set-unit { font-size: 1rem; } }`. Tried: it fits its column at 320 with no sideways scroll.
5. **The Up next pop-up's main action wraps.** `workout.css:272-273`. "Swap with current exercise" takes two lines at 375 and three at 320, in a 2 x 2 grid with Remove. Give `.sheet-switch` and `.sheet-remove` `flex-basis: 100%`: Swap on its own row first, Move up and Move down side by side, Remove last. Tried at both widths.
6. **Nothing says how to mark a warm-up.** `workout.css:180`, `workout.js:1252-1265`. The set number in a dashed box is the only way, and the old labelled "Warm-up set" tick is gone. Add one short hint line on the open exercise until a warm-up has been logged, such as "Tap the set number to mark a warm-up."
7. **Wording in the confirm.** `workout.js:1794-1795`: "finished with its 1 logged set as they are. You can still change them from Done." For one set say "as it is" and "change it".
8. **Done boxes: apply the ruling below.**
9. **The weight rule is only complete after the nav-home merge.** `workout.css` itself uses only 400, 600 and 700. On this branch buttons, tab labels and the page title still compute to 500, from the shared `styles.css`; `nav-home`'s `styles.css` has the tokens (700 / 400 / 600). Re-check the logger's buttons and title after the merge.

## Optional

- The hint "Enter 0 for bodyweight" is gone; the refusal "Enter a weight of 0 or greater." is the only clue.
- With W on, the row's Last cell still shows last time's working set (`workout.js:1262`); logged warm-ups show a dash.
- Finish workout, Delete set, Remove and the discard question still use the browser's `confirm()` (`workout.js:818, 1619, 1841, 2496, 2584`) beside the new in-page question.
- The progress line ("5 of 7 exercises done · 19 sets") shows only from 760 px; the demo had it under the title on a phone.
- "All exercises done" repeats the banner's sentence right under it.
- The coach's reason and its undo are now only in the ⋯ menu; the open exercise says just "the coach's target".
- The open exercise's ⋯ menu always shows a disabled Move up; leave it out there.
- At 760 px and wider, the "This workout" heading sits tight against "+ Add exercise" (the list that gave the gap is gone).
- The W toggle's number is 700, not the 600 of buttons. I would keep it, to match the other rows' set numbers.

## Rulings on the builder's owner-visible decisions

| Decision | Ruling |
| --- | --- |
| Confirm only when the move changes which exercise is open | Confirmed. The owner's "log as-is and finish that exercise" only makes sense when the open exercise is displaced; reordering Up next or Done interrupts nothing. Checked: moves within Up next and within Done ask nothing; a move across an exercise with sets asks; one across an exercise with nothing logged just changes places. |
| Done moves only among Done | Confirmed. Edits and added sets happen in the pop-up, so nothing needs a Done exercise back in Up next. |
| Rating after logging, none before | Confirmed. One row of choices under the set just logged, focus on it, and the next set waits for it. Same number of taps as before. |
| Added exercises go to the foot of Up next | Confirmed. The typed set is kept, the status says "added to Up next", focus goes to the new box. |
| − / + row under the typed row | Confirmed. It says how far each tap moves and stays out of the fields' way. |
| Rest timer at the top | Confirmed, on condition of Must fix 1 and 2. The top keeps it clear of the tick, the fields and the tab bar. |
| Exercises side list removed, panel now "This workout" | Confirmed. The main screen is the list now. |
| Remove not red | Confirmed. Red is kept for errors, and a removal with sets asks first. |

## Ruling: sets-and-reps layout on Done boxes

Keep chips, but one chip for each run of sets at the same weight, with the unit inside the chip:

- `185 lb × 8, 8, 7` for three sets at one weight; a new chip when the weight, the unit or warm-up / working changes, in the order done.
- Warm-ups stay muted with the amber W (`W 45 lb × 10`); the chip that holds the new best keeps its outline and "best".
- Drop the separate uppercase unit label in front. Let a long chip wrap inside itself (`white-space: normal`).
- The spoken text can stay one hidden item per set, as now.

Why: the builder's one chip per set repeats the weight and wraps early. Measured with the same five exercises, the builder's Done boxes are 68 to 121 px tall at 375 and 94 to 148 px at 320, where even three plain sets take two rows. Grouped, four of five boxes are one row (68 px) at 390, 375 and 320, and the open exercise starts 53 px higher at 375 and 161 px higher at 320. I drew both in the page with its own CSS (screenshots `chips-*`). The full per-set detail with reps left is one tap away in the pop-up.

## Decisions made by this reviewer that change what the owner sees

These are recommendations above that go beyond fixing a defect. The lead should accept or drop each.

1. Done boxes show grouped chips with the unit inside (`185 lb × 8, 8, 7`) instead of one chip per set behind a unit label.
2. After Finish exercise the screen settles with the finished box and the "done. Next:" banner in view, and the banner carries its own animated check.
3. The same banner shows after a confirmed swap or move ("... done. Now: ...").
4. The rest timer sits above the header at the top of the page.
5. The Up next pop-up's buttons: Swap full width first, Remove full width last.
6. The unit dropdown is 16 px on touch screens (slightly larger "LB").
7. A note field in the Done pop-up.
8. A one-line warm-up hint on the open exercise.

## Requirement coverage

| Requirement | State |
| --- | --- |
| Full list always shown; current expanded, others collapsed; Done above, to-do below | Met. |
| Clear set, rep and weight inputs | Met. One gap: Should fix 3 (units after a switch). |
| Each exercise in a rounded box; teal name links to the profile | Met. |
| Profile only from the name; a tap elsewhere stays in the workout | Met. The name's tap area is 44 px tall and covers 16 to 42 percent of a collapsed box (the larger share for two-line names); the line under the name never hits the link. Leaving with a set typed and coming back keeps it. |
| Done pop-up over a darkened background with full details | Met: totals, every set with reps left, today's note, last time. |
| A previous exercise is edited in that window | Met in behaviour (the open exercise stays open, the pop-up stays). Must fix 3 is in this editor. |
| Sets edited within the current exercise | Met: a tap on a logged row opens it in place. |
| Up next pop-up: today's target, otherwise last time; "Swap with current exercise" | Met. Layout: Should fix 5. |
| Rewarding tick animation on a logged set | Met (420 ms pop, drawn check, ripple, row flash). |
| Celebratory check and "finished, moving on" feedback on Finish exercise | Built, but not seen: Must fix 1. |
| Move up and down one place, including across the current exercise | Met. |
| Confirm before leaving an exercise in progress; finish it as-is; editable later | Met, in the page's own dialog with the owner's words. Wording: Should fix 7. |
| Tags only on the current exercise | Met. |
| Weights 700 / 400 / 600 | Met in `workout.css`; complete only after the nav-home merge (Should fix 9). |
| 375 and 320 px, 44 px targets, names, visible focus, reduced motion | Met in every state I drove. |
| Everything the old logger did still works | Two losses: the note on a finished exercise (Should fix 2) and the bodyweight hint (Optional). |
