# Feel Run 2, G1 review (speed after the tap)
Reviewer: Opus 5.5, extra-high effort. Read only: no app file edited, nothing committed. Worktree `feel2-speed`, uncommitted on `fa9a335` (Round 2): `sheet-motion.js`, `calendar-strip.js`, `home.js`, the `service-worker.js` re-stamp; in the checks copy, `g1-strip.cjs` and `ux-sheets.cjs:302`.

## Status
Done. No Must. One Should in the code (S1, the time zone). One Should in the notes (S2, the timing claims). Four Coulds. My own timing runs agree that Home is faster and find little elsewhere (S2).

## Must
None.

## Should
**S1 `home.js:163-170`: the cached formatters keep the time zone they were made in.**
- What goes wrong: a cached `Intl.DateTimeFormat` fixes its time zone when it is made. `new Date(y, m, d)` follows the phone's current zone. Say the app is left open on Home and the phone changes zone (a flight east), then Home redraws (`workout-data-changed`, `storage`, a new day, a tap on a day). Every weekday letter on the strip and every day label read aloud then name the day before. The date beside "Today" is a day behind too.
- Proved headless with `Emulation.setTimezoneOverride`. Home was opened in Los Angeles, the zone was changed to Tokyo, and Home was redrawn.
  - After: all 31 weekdays and all 31 labels wrong (`2026-12-01: Mon`, really a Tuesday). The heading said "Mon, Dec 21" when it was Tue, Dec 22.
  - Base (`toLocaleDateString`): 0 wrong.
  - After a reload: right again.
- How long it lasts: until Home is opened again. Any tab change does that, since each tab is its own page.
- Fix: one of these two.
  - Make the formatters zone-free: `new Intl.DateTimeFormat('en-US', { ...options, timeZone: 'UTC' })` and `.format(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()))`. Every `fmt` call is date-only (lines 299, 300, 328, 329, 338, 436), so the words stay exact in any zone.
  - Or call `formats.clear()` at the top of `renderCalendar`. A render then makes about six formatters instead of about 70, which keeps most of the gain.
- Apart from this, the words are the same as before in every case. The locale is fixed to `en-US`. Every option set has a date field, so `toLocaleDateString`'s date defaults never apply. A saved draft's date is checked (`workout-storage.js:38`), so an invalid date can't reach `format` (that would throw where `toLocaleDateString` gave "Invalid Date").

**S2 notes "Round 2, Before and after": the timing claims are stronger than the runs show.**
- "At 4x, all three runs of Home, Nutrition and Progress are lower after": Progress run 3 is 137 after against 136 before (`g1-timing-v2-*-t4-r3.json`).
- Library loads none of the changed files, yet it moved 21 ms at 4x (208 to 187). So about 20 ms is the noise floor.
  - Nutrition −10, Progress −12 and Program −7 sit inside that noise.
  - Unslowed, Program 73 to 45 can't come from a change the profile put at about 10 ms at 4x.
  - Only Home at 4x (about −30 ms) is clear.
- The `sheet-motion.js` saving is a Chrome result. Under mobile emulation, Blink runs a layout to answer `innerWidth`, and that layout is what the profile caught. As far as I know, WebKit does not do this for the main frame, so on the iPhone this item may save close to nothing.
- The formatter cache and the strip's skipped size reads should help in both engines.
- My own interleaved runs (base `fa9a335` extract against after, 4x, three runs of five taps, median of the run medians) give:

  | Tab | base | after | change | runs lower after |
  | --- | --- | --- | --- | --- |
  | Home | 275 | 230 | −45 | 3 of 3 |
  | Nutrition | 140 | 127 | −13 | 3 of 3 |
  | Progress | 156 | 155 | −1 | 1 of 3 |
  | Program | 134 | 128 | −6 | 3 of 3 |
  | Library (control) | 220 | 223 | +3 | 1 of 3 |

  Home's gain is real, Nutrition's is small but steady, and Progress has none. Program's −6 is no larger than the noise.
- Fix: state the result as "Home 30 to 45 ms less at 4x, Nutrition about 10; the rest within noise; the phone decides", and say that the sheet-motion number is Chrome's.

## Could
- **C1 `sheet-motion.js:278`.** `width ??= root.innerWidth` runs before `showModal()`. In Chrome this adds one style and layout pass on the first open, on the tap path. Move it after `dialog.showModal()`: `measure()` then finds the layout already done, and nothing else changes (rotation still compares against the width at first open). Also, the comment at :34 says "when a sheet last opened", but the width is only set at the first open.
- **C2 checks copy `g1-offline.cjs:21`.** This line asserts the dropped `late-scripts.js` design: sheet-motion.js is added after app-navigation.js. It fails on Round 2. Lines 22 and 29 still pass, but their words ("after the first frame") are stale. Don't carry the file into the shared checks as it is. With line 21 removed it passes (`review-g1/scripts/r-offline.cjs`: all five tabs open offline, "+" opens, no CSP refusal). `g1-library.cjs` belongs to the dropped Library rule.
- **C3 `calendar-strip.js:25-26`.** "The next frame, which still comes before anything is painted" holds only when `render()` is called outside a frame callback. A first render from inside `requestAnimationFrame` or a `ResizeObserver` would paint one frame at scroll 0. No caller does that today. Say so in the comment, so that a later change (G2's early day screen, G3's moves) keeps it true.
- **C4 merge.**
  - Every branch re-stamps `service-worker.js:8`: run `node tools/stamp-offline.cjs` after the merge.
  - Run `g1-strip.cjs` on the merged app. G2 changes Nutrition's first paint, and G3 changes the moves.
  - Run the sheet checks on the merged app. G4's sheets are driven by this `sheet-motion.js`.
  - Carry the `ux-sheets.cjs:302` line into the shared checks.

## Checked and fine
- **`sheet-motion.js` (every sheet).** My own A/B check (`review-g1/scripts/r-sheets.cjs`) ran against base and after, at 375 and 320, with and without Reduce Motion:
  - a width change during a drag, during the rise, and while leaving;
  - a width change before any sheet opened (width still null), then open, then a second change mid-drag;
  - a height change alone (no tidy, the drag goes on);
  - turned while open, then opened again (on the bottom edge at the new size);
  - opened at 1280, then narrowed, then Done.

  34 states each run. Base and after match, apart from one 3 px timing difference mid-animation. The edge cases the overseer asked about hold. A width read at the first `open()` is the baseline for a later rotation, and a resize before any open sets it. Nothing attaches a sheet without `open()`: `start-flow.js:65` calls `open()` once the script arrives.
- **`calendar-strip.js` (Home and Nutrition, its only callers).** My own A/B check (`review-g1/scripts/r-strip.cjs`) ran at 375 and 320, with today faked as Dec 1, Dec 2, Dec 30, Dec 31, Jan 1 and Feb 28.
  - The first frame that shows the strip is centred, or at the strip's end. The next two frames have the same scroll, so there is no jump.
  - On Nutrition, the frames where the strip reads 0 are frames where it sits inside a `[hidden]` parent (width 0). Base does the same.
  - Home across midnight and across a month's end: centred on the new day.
  - A second render before the centring frame (Home's `renderDashboard` after `loadLibrary`, Nutrition's `keepInView`) skips the scroll restore. The waiting callback centres whichever day is picked when it runs, so the picked day can't be left out of view.
- **`ux-sheets.cjs:302`: a real wait, not a weakening.** `storeProgram` returns the `navigator.locks` promise (`workout-storage.js:129, 232`). The old line didn't wait, and the next `page.goto` could drop the write. Now it waits, and a refused write (`program-changed`) fails the check out loud. No assertion was removed. The app's own callers wait (`program-setup.js:882, 1436`).
- **`service-worker.js`.** Only the stamp changed. `verify-project` says it is current.

## Runs
Checks copy `scratchpad/review-g1/checks`, port 8511, one browser at a time; server stopped after.
- `node tools/verify-project.cjs` in the worktree: PASS.
- 15 checks, all PASS: g1-strip, ux-sheets (the fixed line), s-logger-extras, f3-discard, s-start, f4-moves, nds-tabs, f1-program-tab, n-csp, h-home-previews, s-home, ux-return, p-progress-page, s-day-extras, n-food-edit. Also PASS: r-offline (g1-offline without the late-script lines).
- My own checks r-sheets and r-strip: run on base and after, as above.
- Timing at 4x, interleaved, on 8511 (`review-g1/scripts/timing.sh`, results `review-g1/logs/timing-t4.log`): see S2. Servers stopped.
