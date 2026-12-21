# Feel Run 2, G1: speed after the tap (notes)
Branch `feel2-speed` from `fa9a335`, port 8501. Brief: Vault `5 Notes/Feel Run 2 Brief 2026-12-21.md`, G1.

## Status
- 2026-12-21, lead's ruling after round 1: `late-scripts.js` dropped (no measurable gain, risk to script order); the patch items 1-3 applied instead (`sheet-motion.js`, `calendar-strip.js` with its check `g1-strip.cjs`, `home.js:163`); item 6 is G2's. The sections below "What G1 does" and "Needs at merge" are the first round's record; see "Round 2" at the end for what is in the worktree now.

## Method
- Headless Chrome, touch emulation 375 px, `?timing=1` readout (`feel-timing-log`), five rounds Home > Nutrition > Progress > Program > Library > Home, median per tab. Check: `g1-timing.cjs` in the checks copy.

## Where the time goes (traces and CPU profiles, headless, 4x CPU slow-down; `g1-trace.cjs`, `g1-cpu.cjs`, `g1-profile.cjs`)
- Every script is already `defer`, and `app-navigation.js` (last, `blocking="render"`) holds the first frame until all of them have run. Moving `app-navigation.js` first changed nothing (Chrome runs the waiting defer scripts in one go before it paints), so "later" has to mean added after the first frame, not reordered.
- The scripts themselves are cheap from the offline set (the browser keeps their compiled code): 1 to 3 ms each at 4x. What costs is work they do while the page opens:
  - forced layouts: `sheet-motion.js` reads `innerWidth` at load (about 24 ms at 4x on Home, Nutrition, Progress; 10 on Program), `calendar-strip.js` reads `scrollLeft` and the picked day's offsets (25 ms Home, 17 Nutrition; Home draws the strip twice before its first frame), `home-nutrition.js` `fit` reads `scrollWidth` (24 ms Home);
  - date words: `toLocaleDateString` makes a new formatter on every call: `home.js` `fmt` 17 to 27 ms, `nutrition.js` `renderStrip` / `longDay` 41 + 9 ms.
  - Library: style and layout of 211 cards in a 247 KB page (about 190 ms of 250 at 4x). Scripts small.

## What G1 does (own files)
- New `late-scripts.js`: a page lists scripts on its tag (`data-late="motion.js sheet-motion.js"`); they are added after the first frame (after the move's end, two frames and a task), in order (`async = false`), skipping any the page already has; 3 s fallback; `window.lateScripts.load()` for a caller that needs them sooner. Pure `toAdd` unit-tested (`tools/test-late-scripts.cjs`, registered in verify).
- Home and Program: `motion.js` + `sheet-motion.js` are late (nothing there keeps `window.sheetMotion` as it loads; `start-flow.js` already falls back and fetches them for "+", `program-setup.js` reads them when its sheet opens). Nutrition and Progress keep them as tags (`nutrition.js:65`, `progress-body-ui.js:105` keep `window.sheetMotion` in a constant at load). Library has neither.
- `service-worker.js`: `late-scripts.js` added to `shellFiles`, re-stamped (Needs at merge: the line).
- Kept as early tags on purpose: everything that draws the first screen, and G2's `food-glance.js`, `home-nutrition.js`, `nutrition.js` (overseer round 1).

## Tried and dropped
- `content-visibility: auto` on Library's cards (library.css): first frame 225 to 143 ms at 4x, but a reload far down the list lands 270 px off (the browser restores the scroll from estimated heights; without it, exact), and a non-cached Back would too. Not worth it. `g1-library.cjs` shows it (`BASELINE=1` for the plain page).

## Before and after (headless Chrome, 375 px touch, `?timing=1` readout: lift to first frame, ms)
Each cell is the median of three runs, and each run is the median of five taps per tab. Before, own and patch runs were interleaved (`scratchpad/feel2-speed/variants.sh`, files swapped in and out) so they shared the Mac's load (four builders running).

| Tab | before | G1 own | G1 + Needs patch | before 4x | own 4x | patch 4x |
| --- | --- | --- | --- | --- | --- | --- |
| Home | 96 | 100 | 92 | 259 | 287 | 240 |
| Nutrition | 60 | 84 | 80 | 127 | 135 | 123 |
| Progress | 75 | 76 | 75 | 147 | 148 | 139 |
| Program | 73 | 59 | 58 | 128 | 127 | 122 |
| Library | 79 | 82 | 65 | 212 | 229 | 196 |

- Run-to-run spread is ±20 ms unslowed and ±25 ms at 4x, so only Home at 4x with the patch (-19 ms, all three runs lower) is clearly real. G1's own change (Home and Program's sheet scripts after the first frame) measures as no change: the forced layout it removes just moves to the next script that reads a size (`calendar-strip.js`).
- Unslowed, every tab is already under 100 ms from the lift here. The F4 numbers (147/107/149/121/139) were taken from a busier Mac. The phone decides.
- Conclusion: on this app the wait is the new page's style, layout and paint, plus the page change itself, not script loading. Making the tabs lighter means fewer forced layouts before the first frame (the patch), or less page to lay out (Library: 211 cards; see Tried and dropped).

## Needs at merge (exact changes in `planning/FEEL2_G1_NEEDS.patch`; the lead decides; measured above as "patch")
First round's list. Items 1-3 are applied in the worktree; 4 and 5 were dropped with `late-scripts.js`; 6 went to G2. What is needed at merge now is under "Fix round", Needs at merge.
1. `sheet-motion.js`: no `innerWidth` read at load (`let width = null` beside `styled`; `width ??= root.innerWidth` at the top of `open`; the resize handler tidies only once the width is known). Saves about 24 ms at 4x of forced layout on Nutrition and Progress, and 10 on Program (CPU profiles). Touches every sheet (G3 and G4 drawers): their checks need to run after it.
2. `calendar-strip.js`: the first drawing (empty strip) reads no sizes; its centring waits for the next animation frame, which still comes before the first paint; a second drawing before that frame keeps the centring that is waiting (`centring` WeakSet). Saves about 17 to 25 ms at 4x on Home and Nutrition. Needs a check that the picked day is centred on first paint and that the scroll is kept on a redraw (not written: past G1's files).
3. `home.js:163` `fmt`: one `Intl.DateTimeFormat` per set of options (cached), same words. Saves about 17 to 27 ms at 4x on Home.
4. Dropped (round 2): `service-worker.js:92`: `'late-scripts.js',` after `'sheet-motion.css',` in `shellFiles`, then `node tools/stamp-offline.cjs`.
5. Dropped (round 2): `tools/test-motion.cjs:321`: also accepts `motion.js` before `sheet-motion.js` in a `late-scripts.js` `data-late` list (applied here).
6. For G2 (not applied; `nutrition.js` and `home-nutrition.js` are G2's): `nutrition.js:267-287` `renderStrip` / `longDay` make two or three `toLocaleDateString` calls a day of the month (41 + 9 ms at 4x, the largest item on Nutrition); cache `Intl.DateTimeFormat`s as in item 3. `home-nutrition.js:42` `fit` reads `scrollWidth` for each macro line (24 ms at 4x): skip it for lines too short to overflow, or read once for all three.

## Checks (first round's record; superseded by Round 2 and the fix round)
- `node tools/verify-project.cjs`: PASS (with `test-late-scripts.cjs`, 4 tests, and the `test-motion.cjs` line in Needs 5).
- Browser checks on port 8501 (checks copy `browser-checks-feel2-speed`): f4-moves, nds-tabs, s-start, ux-sheets, ux-bars, ux-structure, f1-program-tab, h-home-previews, n-csp, ux-return, s-home all PASS. New: `g1-offline.cjs` PASS (all five tabs open with no signal, Home and Program get the sheet scripts after the first frame, "+" opens, no CSP refusal), `g1-timing.cjs` (the table), `g1-library.cjs` (the dropped Library rule), `g1-trace.cjs` / `g1-cpu.cjs` / `g1-profile.cjs` (diagnosis).
- Server stopped.

## Decisions
- "After first paint" means added after the first frame, since reordering defer tags does nothing in Chrome.
- The late list sits on the loader's own tag (`data-late`), so each page says what it puts off. `tools/test-late-scripts.cjs` keeps first-screen scripts (G2's `food-glance.js`, `home-nutrition.js` and `nutrition.js` among them) out of the list, and refuses `sheet-motion.js` as late on a page whose scripts keep `window.sheetMotion` at load.
- Kept although it measures as no gain on its own: it costs nothing, and it is in place for the patch and for the phone, where Safari's handling of `blocking="render"` may differ. The lead may drop it: revert `index.html`/`program.html` lines 17-18 / 15-16, and items 4 and 5.

## Not done
- The phone numbers (owner's trial). A check for the strip's first centring (Needs 2) is not written. The Library's 211-card layout is still the largest single cost.

## Round 2 (lead's ruling, 2026-12-21): what is in the worktree now
- Dropped: `late-scripts.js`, `tools/test-late-scripts.cjs`, the `data-late` tags, and their `service-worker.js` / `test-motion.cjs` / `verify-project.cjs` lines. `index.html` and `program.html` are as in fa9a335.
- Applied (the patch's items 1-3, `planning/FEEL2_G1_NEEDS.patch`): `sheet-motion.js` reads the width when a sheet first opens or on resize, not at load; `calendar-strip.js` reads no sizes on its first draw and centres in the next frame, with a later redraw before then keeping that wait; `home.js:163` keeps one `Intl.DateTimeFormat` per set of options. `service-worker.js` re-stamped only (`a0e28ab5f3`).
- Item 6 (`nutrition.js` dates, `home-nutrition.js` `fit`) is G2's.
- New check `g1-strip.cjs` (Home and Nutrition, 375 and 320, opened fresh and by a tab tap): the picked day is centred on the strip's first painted frame (0 px off), and a redraw (a tap on another day) keeps the scroll. PASS.

### Before and after (same method: interleaved, three runs of five taps, median of the run medians; lift to first frame, ms)
| Tab | before | after | before 4x | after 4x |
| --- | --- | --- | --- | --- |
| Home | 111 | 94 | 255 | 223 |
| Nutrition | 78 | 63 | 129 | 119 |
| Progress | 79 | 75 | 149 | 137 |
| Program | 73 | 45 | 123 | 116 |
| Library | 82 | 84 | 208 | 187 |
Corrected in the fix round: these runs do not show all three of Home, Nutrition and Progress lower (Progress run 3 was 137 after against 136 before). Library loads none of the changed files and still moved 21 ms, so about 20 ms is the noise floor. See "Fix round", Timing, for the honest reading.

### Round 2 checks
- `node tools/verify-project.cjs`: PASS. Stamp `a0e28ab5f3` current.
- Browser checks on 8501, all PASS: g1-strip, ux-sheets, s-logger-extras, f3-discard, nds-tabs, s-start, f4-moves, ux-bars, f1-program-tab, h-home-previews, n-csp, ux-structure, ux-return, s-home.
- ux-sheets failed at first ("no [data-program="p2"]"), every time with the change. The cause was the check itself: it called `workoutStorage.storeProgram` (which waits for the storage lock, `navigator.locks`) without waiting, then left the page at once, so the copy was never written. On fa9a335 it happened to win that race; with these changes it lost it every time. Bisecting by file did not pin it to one file (it failed with any one of them reverted, and even with only the stamp changed). Fixed in the checks copy (`ux-sheets.cjs:302` now waits for the promise), and then it passed. The app itself always waits for that promise. Needs at merge: that line in the shared checks.
- Server on 8501 stopped.

## Fix round (after the Opus and Fable reviews, 2026-12-21)
### What changed
- `home.js` `fmt` (Should 1 in both reviews): the kept formatters are made with `timeZone: 'UTC'` and format `Date.UTC(y, m, d)` of the date's own day, as `history.js:133` does. The words are the same as before in any one zone, and no longer go a day behind after the phone moves east with Home open (before: all 31 days and the date beside Today a day behind until the next page load).
- `service-worker.js`: re-stamped (`ec428baf86`).
- Checks copy `g1-strip.cjs` (Fable S2, plus the new zone check): notes every frame for 14 frames and 500 ms, and judges the first frame in which the strip has a width (not the first drawing, which on Nutrition can be hidden); the end rule is strict (scroll 0 passes only with the picked day left of the middle, the far end only with it right of it); adds 430 px, three month-edge days on a pretend clock (31 Dec, 1 Jan, 14 Feb) and a no-jump rule. New: Home loaded in Los Angeles, the zone moved to Tokyo and to London, Home redrawn (`workout-data-changed`): the date beside Today, the strip's label, every weekday and every spoken day label match the day. Shown to fail on two mutants in a scratch copy: the centring put 400 ms late ("833 px off, scroll 0 of 1176", which the old check passed) and the old formatter ("moved to Asia/Tokyo ... the date beside Today is today (Mon, Dec 21)").
- Checks copy `g1-offline.cjs` (Fable M1, Opus C2): the `late-scripts.js` checks are gone ("added after the page's own tags" and "gets sheet-motion.js after its first frame"), and the header says so. Kept: the worker is in control, all five tabs open and draw with no signal, sheet-motion.js is there on each tab that has its tag, "+" on Home opens, no CSP refusal.
- Notes (Fable S3, Opus S2): items 4 and 5 marked dropped; the round-2 timing claim corrected; the real merge list is below.

### Coulds taken (three, all small and in G1's files; the reviewer should check each)
1. Opus C1, `sheet-motion.js` `open()`: the width is read just after `dialog.showModal()` instead of before it, so the read finds the layout the opening needs anyway (one layout fewer on the tap, in Chrome). Also read when `open()` finds the dialog already open. The comment beside `width` now says "when the first sheet opened".
2. Fable Could 1, `sheet-motion.js` `close()`: `width ??= root.innerWidth` after `close()`'s `attach`, for a dialog opened with a plain `showModal()` and closed through `sheetMotion` (no caller does that today).
3. Opus C3, Fable Could 3 and 4, `calendar-strip.js`: comment only. The next-frame centring holds when `render()` is called from a script, a task or a promise (every caller now); a first drawing from a frame callback or a ResizeObserver would paint one frame uncentred; a first drawing with `keepInView` and no `recenter` leaves the scroll alone.

### Timing, stated honestly (Opus S2)
- Only Home is clearly faster: about 30 to 45 ms less at 4x (the Opus reviewer's interleaved runs: 275 to 230, 3 of 3 runs lower). Nutrition is a little faster, about 10 ms at 4x (140 to 127, 3 of 3 lower). Progress and Program are within the noise (−1 and −6; Library, which loads none of the changed files, moved as much). Unslowed, every difference is inside the ±20 ms noise.
- The `sheet-motion.js` saving (no `innerWidth` read at load) may be Chrome's alone: under mobile emulation Blink runs a layout to answer `innerWidth`, and that is what the profile caught. WebKit may not, so on the iPhone it may save close to nothing. The formatter cache and the strip's skipped size reads should help in both engines.
- Nutrition's first visible centring is still the immediate one (`nutrition.js:292`, G2's file, reads the width before each drawing), so its gain is not from the strip's waiting path (Fable Could 2). The phone decides.

### Needs at merge
1. The app files: `sheet-motion.js`, `calendar-strip.js`, `home.js`; then `node tools/stamp-offline.cjs` after the merge (every branch re-stamps `service-worker.js`).
2. G2's `nutrition.js:317-321` formatters (made from G1's item 6) need the same `timeZone: 'UTC'` / `Date.UTC` change (Fable S1), or Nutrition goes a day behind the same way.
3. Shared checks: `ux-sheets.cjs:302` (waits for `storeProgram`), the new `g1-strip.cjs` and the corrected `g1-offline.cjs`. `g1-timing`, `g1-library`, `g1-trace`, `g1-cpu`, `g1-profile` are measurements and go in no lane.
4. On the merged app: run `g1-strip.cjs` (G2 changes Nutrition's first paint, G3 the moves) and the sheet checks (G4's sheets use this `sheet-motion.js`).

### Later (Coulds not done here)
- Nutrition's strip: to gain from the waiting path, `calendar-strip.js` would treat "never laid out" as first and `nutrition.js` would stop reading the width before drawing (Fable Could 2; G2's file).
- `tools/test-offline.cjs:393` fails `verify-project` on a busy Mac (212 ms against 200; Fable Could 5). Not G1's.
- Safari: nothing here checks that frame callbacks run before the first paint and the page-change snapshot. On the phone trial, watch Home's strip for a one-frame jump on a tab tap (Fable Could 6).

### Fix round checks
- `node tools/verify-project.cjs`: PASS (35 PASS lines). Stamp `ec428baf86` current.
- Browser checks on 8501, one headless browser at a time (checks copy `browser-checks-feel2-speed`): g1-strip, g1-offline, s-logger-extras, f3-discard, s-home, nds-tabs PASS. ux-sheets failed once, at 320 on "a finger on the header stops it while it rises" (a raw-time step that catches the sheet mid-rise; the Mac had a load average near 7 with other agents' browsers), then passed three runs in a row. The reviewer should run it once more on a quiet Mac, as it touches the moved width read.
- Mutants (scratch copy, not the worktree): centring 400 ms late and the old formatter each fail `g1-strip.cjs` (see What changed).
- Server on 8501 stopped.
