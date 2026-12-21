# Feel Run 2, G1: speed after the tap (Fable review)
Reviewer: Fable, high effort, read only. Code: `feel2-speed` worktree, uncommitted on `fa9a335` (`sheet-motion.js`, `calendar-strip.js`, `home.js`, `service-worker.js` stamp). Checks copy: `browser-checks-feel2-speed`. Written without reading `FEEL2_G1_REVIEW.md`.

## Verdict
The three app changes are sound in every case I could build, with one exception: `home.js`'s kept date formatters show the wrong day after the phone's time zone moves east while Home stays open (Should 1, proven against the base). No app Must. The checks need work before the merged full run: `g1-offline.cjs` fails every time on the round-2 code (Must 1), and `g1-strip.cjs` cannot fail on Home and fails by chance on Nutrition (Should 2). The `ux-sheets.cjs:302` fix is a real wait, not a weakening.

## What I ran (port 8543, one headless Chrome at a time, server stopped after)
- `g1-strip.cjs` as written: PASS.
- My scenario `/private/tmp/claude-501/s/965652555607/scratchpad/fable-g1/checks/fable-g1.cjs` (log beside it in `../out/`):
  - Sheets, Nutrition's add sheet at 320, 375 and 430: opens in place, full width, on the bottom edge; a slow drag follows; turned under a drag it is at rest; turned back it is in place; a width change while it leaves closes it at once. A resize before any sheet opened (the new null case), then open, drag and a width change: at rest. A height-only resize keeps the drag, as before. Reduce Motion: no slide, at rest after a turn, Done closes. 21 of 21 ok.
  - The strip's first frame under a stricter rule, at 430 today, 375 on 31 Dec, 320 on 1 Jan, 430 on 14 Feb (a pretend clock), Home and Nutrition, fresh and by a tab tap: centred on the first frame that shows the strip, and no later jump over 14 frames and 500 ms. 32 of 32 ok.
  - Time zone: see Should 1.
- `g1-strip.cjs` against a copy with the centring put 400 ms late: still PASS (Should 2).
- `g1-offline.cjs` against the worktree: FAIL (Must 1).
- Node: the date words of the old code, G1's and the fix below, every day 2019 to 2035, seven option sets, 11 time zones (`fmt-same.cjs` in the scratch folder): all the same within one zone.
- `node tools/verify-project.cjs`: PASS twice, stamp `a0e28ab5f3` is current. One run of three failed at `tools/test-offline.cjs:393` (212 ms against a 200 ms limit) while another agent's browser was running: a clock limit under load, not G1's (Could 5).

## Must
**M1. `g1-offline.cjs` (checks copy, lines 20-22 and 29) fails every time on the round-2 code, and it is in the merged lanes.**
- It still checks the dropped `late-scripts.js`: "sheet-motion.js is added after the page's own tags on Home". Home has the plain tag again (`index.html:18`, before `app-navigation.js` at line 38), so it stops at line 21. Run here: `SCENARIO FAILED: check failed: sheet-motion.js is added after the page's own tags on Home`.
- The run brief lists it for H1, and `browser-checks-feel2-merge2/full-run.sh:24` has it in lane 1. The merged full run cannot pass with it, G1 merged or not.
- Fix: drop lines 20-22 and the line-29 check (and reword the header), keeping the useful part (all five tabs open with no signal, "+" opens, no CSP refusal); or take it out of the lane. `g1-timing`, `g1-library`, `g1-trace`, `g1-cpu`, `g1-profile` are measurements and belong in no lane (they are in none now).

## Should
**S1. `home.js:165-169`: the kept formatters hold the time zone they were made in, so Home shows the wrong day after an eastward zone change with the page still open.**
- `toLocaleDateString` asked for the zone on every call; an `Intl.DateTimeFormat` fixes it when it is made. Home's dates are local midnights (`parseDate`, `new Date(y, m, i + 1)`), and a local midnight further east is the evening before in the old zone.
- Shown in Chrome: Home loaded in Los Angeles, zone changed to London, Home redrawn (`workout-data-changed`; a new day, a picked day or a return from the page cache do the same). G1: the title says "Sun, Dec 20" on Monday the 21st, and all 31 days are a day behind ("Monday, November 30" on 1 Dec, "Mon" over the 1st, which is a Tuesday). The base `fa9a335`, same steps: 0 of 31 wrong.
- When: a flight or drive east (one zone is enough) with the installed app left open, then the next morning's redraw. It lasts until the next page load. Westward is safe. Display only; nothing saved is touched.
- Fix (one line each, the pattern `history.js:133-136` already uses): make them with `{ ...options, timeZone: 'UTC' }` and format `Date.UTC(date.getFullYear(), date.getMonth(), date.getDate())`. Same words as before in all 11 zones tested, and no zone to go stale. All six callers pass date-only options (`home.js:299, 300, 328, 329, 338, 436`), which this needs.
- For the lead at merge: G2 made the same change on Nutrition (`feel2-food/nutrition.js:317-321`, from G1's item 6) and needs the same fix. `history-page.js:22-24` and `workout.js:19-22` had this before the run.

**S2. `g1-strip.cjs` does not guard what it was written for.**
- Line 51-52: `atEnd` is true when `scroll <= 0`, which is exactly what a centring that came too late looks like. With the centring 400 ms late it still passes on Home: "the picked day is centred on the strip's first painted frame (833 px off, scroll 0 of 1176)". Fix: `Math.abs(off) <= 2 || (scroll <= 0 && off <= 2) || (scroll >= room - 1 && off >= -2)`.
- Line 49: on Nutrition the strip's first drawing sometimes happens while the day view is still hidden (`nutrition.js:859` shows it later). The check then notes 0 px of room and fails "the strip scrolls". 3 of 20 Nutrition loads here with the check's own recorder (1 of 10 fresh, 2 of 10 by tab); with four Nutrition loads a run, about half the runs on a busy Mac. Fix: note the first frame in which `strip.clientWidth > 0` (frame by frame, as my scenario does).
- Nutrition never takes the new waiting path: its first drawing is hidden and reads nothing, and the second centres at once (it was centred on the first frame even with the wait at 400 ms). So only Home tests the change, and only Home gains from it (Could 2). Add 430 and a month-edge day (my scenario has both and can be taken as is).

**S3. `planning/FEEL2_G1_NOTES.md:41-47` still lists dropped work under "Needs at merge".**
- Items 4 and 5 (`'late-scripts.js'` in `shellFiles`, the `test-motion.cjs` line) belong to the dropped round. H2 is told to read exactly this heading. Item 4 applied would name a file that does not exist in the offline list. Line 49 also says the patch files "are back as they were", the opposite of now.
- Fix: mark 4 and 5 dropped; under the heading list what is real: the three files, the stamp, `ux-sheets.cjs:302`, `g1-strip.cjs` (after S2), `g1-offline.cjs` (after M1).

## Could
1. `sheet-motion.js:278`: `width ??= root.innerWidth` is in `open()`, but `close()` can also attach a sheet (`:304`) for a dialog opened with a plain `showModal()`. Then `width` is still null and the first width change is not tidied. No caller does this today (every sheet closed through `sheetMotion` is opened through it; `start-flow.js:65` calls `open` once the script arrives). Moving the line into `attach()` covers it for good.
2. `nutrition.js:292` (G2's file) still reads `strip.clientWidth` before each drawing, and Nutrition's first visible centring is the immediate one (S2), so the forced layout before Nutrition's first frame is still there. The notes' 17 ms at 4x for Nutrition cannot come from the waiting path. To gain it, `calendar-strip.js` would have to treat "never laid out" as first, and `nutrition.js` stop reading the width first.
3. `calendar-strip.js:26` says the next frame "still comes before anything is painted". True for every caller now (drawn from a script, a task or a promise). A first drawing made from inside a frame callback or a ResizeObserver would paint one frame uncentred. A word in the comment is enough.
4. `calendar-strip.js:63`: a first drawing with `keepInView` and no `recenter` now does nothing where it used to bring the picked day into view. No caller can reach it (Nutrition's first laid-out drawing always recentres, `nutrition.js:293`); worth a line in the header comment at `:20`.
5. `tools/test-offline.cjs:393` fails `verify-project` when the Mac is busy (212 ms against 200). Not G1's; it will bite the lead's full verify while agents run.
6. Safari is not checked by anything here: the strip's wait relies on frame callbacks running before the first paint and before the page-change snapshot, which Chrome does. On the phone trial, watch Home's strip for a one-frame jump on a tab tap.

## Answers to the brief and the overseer
- Sheets sized, dragged or closed wrong without the width read at load: none found at 320, 375, 430, on a turn, a resize before or after the first sheet, or under Reduce Motion. The handler is the old one except while `width` is null, and then no sheet exists (but see Could 1).
- A second drawing with `keepInView` before the next frame cannot leave the picked day out of view: the waiting centring still runs and centres it.
- Only Home and Nutrition draw this strip.
- Date words: identical to the old ones in a fixed zone (43,463 comparisons a zone); not after a zone change (S1).
- `ux-sheets.cjs:302`: a real wait. `storeProgram` goes through `withLock` (`workout-storage.js:129`) and answers later; the check used to leave the page in the same breath. Now it waits for the promise and fails if it is refused, so it is stricter than before. No assertion changed. The app's three callers all wait (`program-setup.js:882, 1378, 1436`).
- Speed: unslowed, the gains are inside the noise the notes give (±20 ms); the 4x figures are the evidence. Library is unchanged and is still the heaviest tab. The phone decides.

## Fix check (2026-12-22, the fix round's changed lines only)
**Ready.** Every fix holds and I found no new fault. No app file edited by me; server on 8543 stopped.

- M1 `g1-offline.cjs`: the `late-scripts.js` checks are gone, the useful part is kept. PASS on the worktree (13 ok).
- S1 `home.js:163-172`: formatters in UTC on the date's own day, month and year. The function as it stands in `home.js`, against `toLocaleDateString`, every day 2019 to 2035, seven option sets, eight zones: 0 of 43,463 differ in each. My zone scenario (Los Angeles to London, Home redrawn): 0 of 31 wrong, where the round-2 code had 31. It reads the date's local day, so it is also right for a date that is not a midnight.
- S2 `g1-strip.cjs`: judges the first frame in which the strip has a width, the end rule is strict, 430 and three month-edge days are in, plus the zone moves. PASS (136 ok). The rule and the recorder are the ones I proposed; the builder showed it fails on both mutants. One run crossed midnight here with no trouble.
- S3 notes: items 4 and 5 are marked dropped and the real merge list is under "Fix round". It names G2's `nutrition.js:317-321` for the same UTC change: that is still open and is the lead's at merge.
- `sheet-motion.js:281, 287, 306` (Opus C1, my Could 1): the width is read after `showModal()`, when `open()` finds the dialog already open, and after `close()`'s own `attach`. Read: no path attaches a sheet and leaves `width` null, except `showModal()` throwing, which leaves no sheet open either. My sheet scenario again (320, 375, 430, a turn under a drag, a resize before the first sheet, a width change while leaving, Reduce Motion): 21 of 21 ok. `tools/test-motion.cjs`: 37 pass.
- `calendar-strip.js:25-29`: comment only, and it says what the code does.
- Stamp `ec428baf86` matches the files. `node tools/verify-project.cjs`: PASS (exit 0, 35 PASS lines).

**The one ux-sheets failure ("a finger on the header stops it while it rises", 320) is the check under load, not the code.**
- 5 runs here, one after another, load average 3.3 to 5.3: 5 of 5 pass, 150 ok each.
- The moved read cannot run at that step. `width ??= root.innerWidth` reads only while `width` is null, which is the first sheet a page opens. The step is at `ux-sheets.cjs:129`; the page was loaded at line 42 and the add sheet has been opened three times before it (lines 47, 101, 122), so the right-hand side is never evaluated there.
- The step itself is a race on real time: it slows the page's clock eight times, waits 300 ms, asks where the title is (line 130), then touches that spot (131) and reads the sheet 50 ms later (132). On a busy Mac the sheet has moved on between the question and the touch, or the touch has not reached the page by the first reading, and the two readings differ. If it bites in the full run: read the title's place and send the touch in one `page.eval`-free step (touch at the place computed from the sheet's top just read), or allow the second reading a frame more.
