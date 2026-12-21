# Feel F2 review 1: phone use and the plan (RIR in the set row)

Reviewer 1 (Fable), 2026-12-21. Read only: no app file edited, nothing committed. Worktree `feel-rir`, uncommitted on `ec47b60`.
Scope: what the owner sees and touches mid-workout. Saved data and the update from `ec47b60` are reviewer 2's (`FEEL_F2_REVIEW_2.md`).
Known and not reported here: `workout-edit.js` still shows 0 to 4+ chips; the Discard handler is F3's.

Status: finished. **1 Must, 6 Should, 7 Could.**

How it was checked: my own copy of `browser-checks-feel-rir` on port 8454 (server stopped), touch emulation, headless Chrome,
`ec47b60` served at `/old/` for comparison. The builder's `s-rir` (93 checks), `s-rir-old`, `s-required`, `s-logger`,
`s-logger-redesign`, `s-workout-redesign`, `s-a11y`, `s-logger-extras` and `ux-sheets` all pass here too. My probes
(`r-a1.cjs` to `r-a6.cjs`), their logs and the screenshots are in
`/private/tmp/claude-501/s/965652555607/scratchpad/review-f2a/` (`checks/`, `logs/`, `shots/`).
Not checkable in a headless browser: the iPhone keyboard and VoiceOver. See "For the phone" at the end.

## Must

### M1. A double tap on a RIR choice goes through to what is under the menu
`workout.js:724-732` (the pick from the box has no tap guard), `workout-sheets.js:150-156` (the pick's `event` is never used),
`logger-extras.js:424-428` (the menu is removed on the first tap).

The menu sits over the row above the box. A pick removes it at once, so the second half of a double tap (110 ms apart, the
same gap `ux-sheets` uses for its double-tap checks) lands on whatever was under it. Only the tick path is guarded
(`workout.js:729`). Measured at 375 and 320:

- **Row, set 2 or later, box then pick** (a logged row is under the menu): the browser's own question "Discard the set you
  entered but did not log?" comes up (a pick counts as typed, `hasUnsavedSet`), and on OK the earlier set's editor opens and
  the row's weight, reps and RIR are gone. Log: `r-a1.log` "T2". Screenshot `shots/a-doubletap-box-375.png`.
- **Row, set 1, box then pick "1"**: the lb/kg picker in the header takes the tap (`#set-unit` is under "1"). `r-a2.log` "T1b".
- **Pop-up editor, box then pick F or 1**: the Warm-up button is under F and 1, so the set flips to a warm-up and its RIR box
  disappears; Save then stores a working set as a warm-up with no RIR. `r-a3.log` "SHEET double tap", screenshot
  `shots/a-sheet-after-doubletap-375.png`.

The tick path holds (`r-a1.log` "T3"), and the pop-up's Save then pick is harmless (`r-a6.log`).

Fix, one place for all three: in `logger-extras.js`, when a choice is picked leave an invisible shield where the menu was
for about 400 ms (same rect, same top-layer popover, swallows pointer events, then removes itself), so a second tap never
reaches the page. Smaller alternative for the row only: `guardTaps(event)` in the `else` branch at `workout.js:731`; the
pop-up then still needs its own (ignore the Warm-up button for 400 ms after a pick). Add the double tap to `s-rir.cjs`.

## Should

### S1. Fast logging drops a tap that `ec47b60` did not
`workout.js:729` (`lastTickClick = event`) with the guard at `workout.js:862-865` and `2243-2254`.

After tick then pick, the 500 ms tap guard is centred on the pick. The next set's menu opens one row lower (50 px; the guard
reaches 48 px), or in exactly the same place once the page scrolls to keep the row in view (from about the third set on a
667 px screen). A pick within 500 ms of the last pick is then swallowed: the menu just stays open. Measured with
(tick, "2") five times: at 140 ms and 200 ms between taps the new build logs 3 or 4 of 5 sets (375: 4, 320: 3); `ec47b60`
with (tick, chip "2") at the same pace logs 5 of 5. At 260 ms the new build logs 5 of 5. (`r-a3.log` "CADENCE".) It only
bites when several sets are filled in quickly, but then a tap that "did nothing" is exactly the complaint.

Fix: taps inside the menu are always deliberate, so never guard them: first line of `ignoreTap` (`workout.js:2243`),
`if (event.target.closest?.('.rir-menu')) return;`. With M1's shield, `workout.js:729` can go altogether.

### S2. The tick's menu can be dismissed with no sign that the set was not logged
`logger-extras.js:448-451`, `workout.js:2483-2487`.

Tick with no RIR opens the menu and logs nothing (the plan). Any touch outside it, including the start of a scroll, closes
it. The row then looks exactly as it did before the tick: no outline on the box, no line, no rest timer; only the
screen-reader status still says "Pick the RIR to log this set." (`r-a6.log` "TICK MENU DISMISSED", `shots/a-tick-dismissed-375.png`).
On `ec47b60` the set was saved at the tick and the question waited. Scenario: tick, phone goes down on the bench with a
thumb brushing the screen, the set is never logged and the rest never starts.

Fix: when a menu opened by the tick closes without a pick, mark the box as owed (the existing `.rir-owed` teal outline)
until a pick or the next render. `rirMenu.open` already has `onClose` for this; note it also runs on a pick today
(`logger-extras.js:395-403`, called from `:426`), so either skip it on a pick or clear the mark in `onPick`.

### S3. The empty RIR box sits 1.6 px high and makes its row 3.3 px taller; the row jumps on every pick
`workout.css:199` (`.rir-box { display: inline-grid }` with no text has its baseline at its bottom edge).

Empty: box top 422.0, weight, reps, W and tick 423.6, row 53.3 px. With a pick or a warm-up dash: all at 422.0, row 50 px
(`r-a2.log` "ALIGN"). So the state seen most (every new row) is misaligned, visible in `shots/a-width-390.png`, and
everything under the row moves up 3 px the moment a RIR is picked, just before the thumb goes to the tick.
Fix: `vertical-align: middle` (or `top`) on `.rir-box`, or `display: grid` with `margin-inline: auto`; re-run ALIGN.

### S4. The new column was paid for by the weight and reps boxes, not by Last (the plan: "Last shrinks first")
`workout.css:450-467` (fixed 60/48 and 56/46 px columns up to 399 px; Last takes all the rest).

Measured input widths, new (old):

| Screen | Last | Weight | Reps | Gaps |
| --- | --- | --- | --- | --- |
| 320 | 32 (64) | 56 (52) | 46 (52) | 0 px |
| 360 | 62 (73) | 58 (67) | 46 (67) | 2 px (4) |
| 375 | 77 (77) | 58 (73) | 46 (73) | 2 px (4) |
| 390 | **92 (81)** | 58 (79) | 46 (79) | 2 px (4) |
| 430 | 74 (88) | 70 (88) | 70 (88) | 4 px |

- At 375 Last did not shrink at all and at 390 it grew, while the two boxes that are typed in lost 15 to 33 px and four
  44 px targets now stand 2 px apart. `shots/a-width-390.png`: a wide, mostly empty Last beside cramped boxes.
- At 360 "227.5 × 10" in Last is cut ("227.5 ×…"); it fitted before.
- At 320 every Last reads "22…" (`shots/a-row-nudge-320.png`): the column costs 32 px and says nothing.

Fix: from 360 to 399 px give Last a fixed 66 to 68 px (enough for "227.5 × 10") and let weight and reps share the rest
(375: about 70 and 57; 390: about 78 and 64), with 4 px gaps. Under 360 keep the fixed boxes, and make Last readable in
32 px: two lines ("225" over "× 8") at .6875rem with `white-space: normal`, or drop its text there.

### S5. F is not red in the RIR box
`workout.css:169` and `:199`: `.rir-fail` (colour) comes before `.rir-box { color: var(--text) }` at the same weight, so
the box wins. After picking F the row's box, the editor's box and the pop-up editor's box show a white F
(`rgb(236, 236, 237)`), while the menu's F and the logged cell are red (`r-a4.log` "F in the box", `shots/a-box-F-375.png`,
`shots/a-sheet-editor-375.png`). The plan: F is red. Fix: `.rir-box.rir-fail { color: var(--error); }` after line 199.

### S6. A logged F is read aloud as the letter "F"
`workout.js:1407`, `workout-sheets.js:60`. The menu item, the box and the tick's name all say "Failure" (good), but the
logged row's RIR cell and the pop-up tables' RIR cells hold only the text "F" (and "3+"), and the header is `<abbr>` whose
title VoiceOver does not read. Moving cell by cell, a screen reader says "F" under "R I R". Fix: in both places write
`<span aria-hidden="true">F</span><span class="logger-sr">Failure</span>` (`rirMenu.spoken(set.rir)` gives the words), and
give the two headers a hidden "Reps in reserve" the same way.

## Could

- **C1. A tap outside the menu also acts.** `logger-extras.js:448-451`. Tick, menu, then a tap on a logged row to get rid
  of the menu also opens that set's editor (`r-a1.log` "T14"). The usual iPhone menu swallows the dismissing tap.
- **C2. Six-character weights are cut by 1 to 3 px** in the 56 to 58 px box ("225.97" after a unit conversion,
  `r-a3.log` "WEIGHT FIT"). Five characters ("102.5", "227.5", "1000") fit at both widths. S4's fix covers 360 and up.
- **C3. Red F on a logged row is 3.9:1** (14 px, weight 600, `rgb(244, 63, 94)` on the green-tinted row `rgb(32, 45, 42)`);
  4.4:1 on the plain card, 4.8:1 in the menu. Under the 4.5:1 text bar. Make the logged F 1rem and bold, or a lighter red.
- **C4. The pop-up tables' "RIR" header has a dotted underline** (`workout.css:166` resets `abbr` only in `.set-table`;
  `shots/a-sheet-editor-375.png`). Use `:is(.set-table, .sheet-sets) abbr`.
- **C5. Without `showPopover` (iOS 16 and older)** the menu in the pop-up is a fixed child of a scrolling `<dialog>`
  (`logger-extras.js:433-435`): it can be clipped, or misplaced if the sheet keeps a transform. Not checked; only matters
  if such phones are supported.
- **C6. `about.html:55`** still says "you rated it 0 reps left"; the app now says F / Failure. Not this step's file.
- **C7. `rirMenu.open`'s `onClose`** runs on a pick too, against its comment (`logger-extras.js:390-403`, `:426`). Nobody
  passes it yet; fix it with S2.

## Checked and fine

- Row at 320 and 375: header Set | Last | lb | Reps | RIR | tick; W, weight, reps, RIR and tick all 44 px tall and at least
  44 px wide; no sideways scroll; the − / + row, the question after the tick and "Reps left in the tank" are gone.
- Menu: F 1 2 3+, each 48 × 44 px and on top; drawn 6 px above the box with right edges matched, 8 px inside the screen at
  320; under the box when there is no room above; inside the pop-up it is in the top layer and reachable. Escape closes it
  with focus back on the box; a second tap on the box closes it; a tap outside closes it. No focus ring is drawn on F after
  typing and tapping the tick.
- Speed at a normal pace: tick to menu about 50 ms, pick to logged about 60 ms; tick then pick is two taps, as before.
  Enter (the keyboard's Go) in the reps box opens the menu the same way. Bad weight or reps is reported before the menu.
- Nothing prefilled: a new row, the next row after a log and a "+ Add set" row start with no RIR. Only the user's own
  unlogged pick comes back (after a reload, or W on and off again), and never on another exercise (`restoreEntry`).
- Warm-up: the box is a disabled dash named "RIR, none on a warm-up", the tick logs at once, no menu.
- Editor of a logged set (row) and the pop-up editor: the box shows the set's RIR; fits at 320; Save with no RIR opens the
  menu and the pick saves; an old 4 shows 3+ and is ticked in the menu.
- Names: box "RIR not picked, set 1" / "2, RIR: 2 reps left, set 4" / "F, RIR: Failure, set 2"; menu `role=menu`,
  "Reps in reserve, set 4", items "Failure", "1", "2", "3 or more" as `menuitemradio`; tick "Edit set 1, 225 lb × 8,
  2 reps left"; said after a log: "Set logged. 225 lb × 8, 2 reps left."
- Reduce Motion: the menu is a 120 ms fade with no movement, press scaling is off, the tick pop and row flash are off.
- The line after an easy set: "We recommend 0 to 2 reps left.", one line at 320.
- No timer redraws the rows, so the menu is never closed under the thumb by the clock or the rest timer.

## Builder's decisions

- "3+" saves 3; an old 4 shows 3+ and stays 4 until picked again: agrees with the plan. Fine.
- The editor of a logged working set also needs a RIR: consistent with the rule. Fine.
- Words "Failure", "1 rep left", "3 or more reps left": fine. S6 is where they are missing.
- "We recommend 0 to 2 reps left.": fine.
- Not listed by the builder but decided: the tick's menu is dismissed by any outside touch and leaves no mark (S2); the
  weight and reps boxes are fixed-width up to 399 px (S4).

## For the phone (not checkable here)

- With the keyboard up (weight or reps focused), tap the tick and tap the RIR box: focus moves to the menu, so the keyboard
  drops, as it did for the old question. Check that the menu stays at the box while the screen settles, and is not above
  the visible area when the row is at the very top.
- VoiceOver: the menu's four names, and S6.

## Fix check (reviewer 1, 2026-12-21, after the fix round)

**Ready.** No new Must. One small new Should (N1), not blocking.

Checked: only the changed lines (`logger-extras.js` menu, shield and outside tap; `workout.js` `openRir`, `ignoreTap`, the tick's
guard, `answerEffort`, the logged cell and `lastText`; `workout-sheets.js` cells and the pick; `workout.css` RIR rules and the
360 to 399 px and under-360 rules; `workout-edit.js`). On port 8454 (server stopped): `s-rir` (104 checks), `s-rir-fast` (36),
`s-rir-old` (10) and `s-round-trip` all PASS. `verify-project.cjs`: everything passes but the known `test-coach-ai.cjs` clock
failure (the lead's). My own probes again at 375 and 320 (`checks2/r-b1.cjs` to `r-b3.cjs`, `logs2/`, `shots2/` in my scratch folder).

| Finding | Result |
| --- | --- |
| M1 double tap on a choice | Fixed. Box then pick with a double tap: no discard prompt (logged rows under the menu), unit stays lb (set 1), no warm-up flip in the pop-up. The shield is at the tap point at 120 ms and gone by 620 ms; Warm-up works again after it. |
| S1 fast logging | Fixed. Five (tick, "2") pairs at 140 ms and at 200 ms log 5 of 5 at 375 and 320 (was 3 or 4). |
| S2 tick's menu dismissed | Fixed. Closed by a tap outside or a tap on the weight box, the RIR box gets the 2 px teal border (`.rir-wanted`) until a pick, a warm-up or a redraw. |
| S3 empty box alignment | Fixed. W, weight, reps, RIR and tick share one top, empty or picked; the row stays 50 px. |
| S4 column widths | Fixed but for N1. 375: Last 64, weight 59, reps 46, 4 px gaps. 390: weight 74. 320: Last reads "225" over "× 8". |
| S5 F red in the box | Fixed (row box and pop-up box `rgb(244, 63, 94)`). |
| S6 "Failure" said | Fixed. Logged cells and pop-up cells: shown "F" hidden from screen readers, hidden text "Failure" / "2 reps left"; headers say "Reps in reserve". |
| C1 tap outside acts | Fixed. A tap on a logged row with the menu open only closes it; the next tap opens the editor as usual. A tap right after a scroll is not swallowed. |
| C3, C4, C7 | Fixed (lighter red on the logged row; no `abbr`; `onClose` only without a pick). |
| Tick double tap (new in the round) | Works: one menu, it stays open, nothing logged. |

`workout-edit.js` (new in scope): the choices are F, 1, 2, 3+ (named "Failure", "3 or more"), 63 to 76 × 44 px, no sideways
scroll at 320. An old 4 is shown pressed on 3+; tapping that 3+ and saving keeps 4; picking 1, 3+ and F saves 1, 3 and 0. Each
saved set still has exactly `weight, unit, reps` plus `rir` or `warmup`; the workout's keys are unchanged (`editedAt` comes
from `updateWorkout`, which was not touched). `logger-extras.js` loads before it in `workout.html`, the only page that uses it.

Nothing saved changed shape: `s-rir-old` (same bytes as `ec47b60` but for ids and times, both directions) and `s-round-trip` pass.

### New

- **N1 (Should, small). Last is 3 px short at 360 to 399 px.** `workout.css:464` (`.col-last { width: 64px }`).
  "227.5 × 10" and "102.5 × 12" need 67 px and are cut to "227.5 ×…" at 375 and 390 (`shots2/b-logged-375.png`); they fitted
  on `ec47b60` and before the fix round (77 px). Fix: 68 px (weight 55 at 375, 70 at 390), or let Last wrap there as it does
  under 360.
- Known and accepted, not a finding: with the menu open, a tap on the tick, Save or Done only closes the menu, so that
  button needs a second tap.

Still for the phone (not checkable here): the menu with the iPhone keyboard up, and VoiceOver now that focus lands on the
menu itself rather than on F.
