# Nav / Home / start flow / font delivery: review 2 (deep pass)

Reviewer 2, independent of review 1 (UX and wording). Read-only on the repo apart from this file. Date: 2026-12-08.

Scope: the uncommitted worktree `C:\Claude\.worktrees\nav-home` (branch `nav-home`, from main b616afe).

**Verdict: no Must fix. Nothing in this change writes or endangers saved data, and the update from main is clean. One real bug in the font tool (it does not affect the file that ships today) and three small start-sheet bugs should be fixed before the merge. One open question only the owner's iPhone can answer: whether iOS Safari accepts this WOFF2.**

## Must fix

None.

## Should fix

### S1. The WOFF2 encoder makes files browsers reject three times out of four (PROVED)

- Where: `tools/make-woff2.cjs:61` (the length field) and `:67` (the file is header + directory + compressed stream, with nothing after it).
- What is wrong: a WOFF2 file must end on a 4-byte boundary (the compressed stream is padded with up to three zero bytes, and the header's `length` counts them). The encoder never pads.
- Proof: I encoded 11 of Windows' own TrueType fonts with the tool, in memory, and gave each to Chromium's font loader. All 8 whose length was not a multiple of 4 were rejected; all 3 whose length was a multiple of 4 loaded and measured the same as their TTF. The 5 rejected files I retried all loaded once I added the zero bytes and corrected the length field (`r2-encoder.cjs`, `r2-encoder-pad.cjs`).
- Why today's file works: `assets/type/PlusJakartaSans.woff2` is 65,348 bytes, a multiple of 4, by chance.
- Failure scenario: the owner picks a new font from `planning/font-preview.html`, someone runs `node tools/make-woff2.cjs` on the new TTF, and the result is rejected by every browser. `verify-project.cjs` still passes, because its check only compares tables. The phone then falls back to the TTF, which is no longer in the offline set, so offline the app shows the system font.
- Fix: in `encode()`, pad the compressed stream to a multiple of 4 and write the padded total into the length field (keep `totalCompressedSize` as the unpadded size). In `readWoff2()` and the check in `tools/verify-project.cjs:146-154`, also fail when the file length is not a multiple of 4.

### S2. Whether iOS Safari accepts this WOFF2 is not proved; if it does not, the phone loses the font offline (BELIEVED fine, not provable here)

- Where: `styles.css:7`, `service-worker.js:62`.
- What I proved: the file is a valid WOFF2 by the W3C spec (details under "Font file" below), and Chromium loads it, alone, with no TTF behind it.
- What I could not prove: Apple's own decoder. The file uses the "null transform" for `glyf` and `loca` (flag bits 6-7 = 3). The spec allows it and Chrome and Firefox's decoder handles it, but almost every WOFF2 on the web uses the transformed form, so this path is the least exercised one. I found no report of Safari rejecting it, and none confirming it.
- Failure scenario if Safari rejects it: Safari moves to the next `src`, the TTF. Online that works (one extra 176 KB download per visit). Offline, which is how the app is used at the gym, the TTF is not in the saved set any more, so every page shows the system font. No data is at risk.
- Fix, either one:
  1. Check on the iPhone before relying on it. Add one block to `planning/font-preview.html`: a `@font-face` whose only `src` is `../assets/type/PlusJakartaSans.woff2`, and a line of text in `font-family: 'that name', monospace`. If the line shows in a typewriter face on the iPhone, Safari rejected the file.
  2. Keep `'assets/type/PlusJakartaSans.ttf'` in `shellFiles` for this release (a one-time 176 KB more in the saved set), and drop it once the iPhone check passes.

### S3. A double tap on "+" opens the sheet and closes it again (PROVED)

- Where: `start-flow.js:75-87` (`open`), with the sheet's layout in `styles.css` (`.start-sheet`, the phone rule).
- What happens: on a phone the sheet's Cancel button sits exactly where "+" is (at 375 x 800: "+" centre 332, 761; Cancel is under that point). The second tap of a double tap lands on Cancel. I sent two real presses 120 ms apart: the sheet was closed afterwards.
- Harm: none to data, nothing starts. It reads as "the button did nothing".
- Fix: ignore presses on the sheet for about 400 ms after it opens (the logger already does this with `guardTaps`), for example a capture-phase click listener on the dialog that stops the event while `performance.now() - openedAt < 400`.

### S4. A tap on the sheet's own padding closes it (PROVED)

- Where: `start-flow.js:69`: `if (event.target === dialog) dialog.close()`.
- What is wrong: `event.target === dialog` is true for the dimmed page and also for the sheet's own padding (20 px around the buttons). A tap 6 px inside the sheet's corner closed it. A tap that just misses a button closes the sheet instead of doing nothing.
- Fix: close only when the press is outside the sheet's box: compare `event.clientX / clientY` with `dialog.getBoundingClientRect()`.

### S5. After starting a workout from the sheet, going Back shows Home with the sheet still open and out of date (PROVED in Chromium; iOS Safari restores pages the same way)

- Where: `start-flow.js:55-87` (nothing closes the sheet when the page is left).
- What happens: pick "Start today's workout", then go Back. Home is restored as it was: its panel correctly says "Resume workout", but the sheet is still open over it, still offering "Start today's workout" and "Start an empty workout".
- Harm: none to data. I tapped "Start an empty workout" in that stale sheet: the logger resumed the same workout (same draft id), it did not start a second one. It is wrong on screen, not in storage.
- Fix: close the sheet when the page is hidden: `window.addEventListener('pagehide', () => { if (sheet?.open) sheet.close(); })`.

### S6. Commit the five new files, or no phone will ever update (BELIEVED, from reading `service-worker.js:118`)

- `git status` shows `start-flow.js`, `assets/type/PlusJakartaSans.woff2`, `tools/make-woff2.cjs`, `tools/test-start-flow.cjs` and `planning/font-preview.html` as untracked. None is git-ignored (checked).
- The worker installs with `cache.addAll`, which fails as a whole if one file is missing. If `start-flow.js` or the WOFF2 were left out of the commit, the new worker would never install: phones would stay on the old version (safe), and nothing would say why.
- Fix: nothing in code. Make sure the commit includes all five, and re-run `node tools/stamp-offline.cjs` after S3 to S5 change `start-flow.js` (the stamp is current now).

## Optional

### O1. Home shows "No workouts yet" over real data if `start-flow.js` is ever missing (effect PROVED, cause BELIEVED rare)

- Where: `home.js:458` (`const flow = window.startFlow;`), first used at `home.js:497` (`flow.EMPTY` in `todayPanel`).
- Proof of the effect: with `start-flow.js` blocked, Home threw `Cannot read properties of undefined (reading 'EMPTY')` inside `renderDashboard`, before the last workout, exercise history and stats were drawn. The page then shows its built-in empty text ("Ready to train?", "No workouts yet"). Data is untouched; a reload fixes it.
- When it could happen: only if the new worker takes over in the few milliseconds between an old `index.html` being served and its scripts being asked for (old page, new `home.js`). The same narrow window has existed for every release; this is the first release where the result looks like lost data.
- Fix: `const flow = window.startFlow ?? { EMPTY: 'workout.html?quick=1', RESUME: 'workout.html', dayHref: ... }`, or move `renderPanel` into its own try/catch so the rest of Home still draws.

### O2. "+" does nothing, with no message, while a script it needs never answers (PROVED without a worker; BELIEVED not reachable once the app is installed)

- Where: `app-navigation.js:91-112`.
- Proof: on Library with `program.js` held back, three taps over 9 s did nothing; the sheet opened only when the script finally arrived. A script that fails outright is handled: "+" opens `workout.html?quick=1` (proved for each of the three scripts, and it resumes the workout in progress when there is one).
- Reach: with the worker installed the three scripts come from the saved set at once, so this needs a first visit on a stalled connection.
- Fix: give each load a timeout (3 s) that rejects, so the existing fallback runs.

### O3. When a start script fails to load and a program workout is due, "+" starts an empty workout without asking (PROVED, and as the code comment says)

- The fallback is `workout.html?quick=1`, which makes a workout named "Workout" at once. With today's program workout due, that empty workout then has to be discarded before the program workout can start. Opening `workout.html` (no `quick`) instead would be the gentler fallback when no workout is in progress. Rare, same reach as O2.

### O4. "+" on the logger's start form throws away a typed workout name (PROVED)

- On `workout.html` with no workout in progress, type a name, tap "+": the page reloads into an empty workout named "Workout". Small loss, and that form is now reached far less often (see "For the owner" below).

### O5. The encoder skips two things the spec asks of an encoder (BELIEVED harmless)

- `head.flags` bit 11 is not set and a `DSIG` table would be kept (this font has none). No browser checks either. Setting bit 11 would end "byte for byte", so I would leave it and say so in the tool's header comment.

### O6. The font is preloaded on four pages only

- `index.html`, `history.html`, `program.html`, `library.html` preload it; `workout.html`, `nutrition.html` and the 211 profiles do not. With the worker installed the font comes from the saved set either way. Adding the line to `workout.html` and `nutrition.html` would be consistent.

### O7. `planning/font-preview.html` loads fonts from Google when opened

- It is not linked from the app and not in the offline set, but it is published with the site. Opening it sends a request to Google Fonts. Fine for a choosing page; delete it once the font is chosen.

## For the owner: consequences of the design that are not bugs

- **An empty workout started by accident blocks the program workout.** "+" with no program workout due starts an empty workout on the first tap, with no question. If that happens by mistake and is left alone, the next day Home shows "Workout in progress" and "+" resumes that empty workout; today's program workout is only offered after the empty one is finished or discarded. Main behaved the same through Home's button, but "+" is now under the thumb on every page.
- **The logger's start form (workout name, focus) is much harder to reach.** The Log tab used to open it. Now "+" and Home go through `?quick=1` or a program day, so an empty workout started there is always named "Workout". The form still shows from a profile's log link (`history.js:17`), from the offline page's "Go to workout log" (`offline.html:17`), and after a discard or a refused start.

## What was proved (ran it) and what is believed (read it)

### Proved

Tools: `node tools/verify-project.cjs` PASS (211 profiles, 9 start flow tests, WOFF2 check). Browser checks on port 8184: `s-start` PASS (187 checks), `s-home` exit 0, `s-history` PASS. My own scenarios are in the scratch folder `...\scratchpad\rev2\` (`r2-start.cjs`, `r2-lazy.cjs`, `r2-encoder.cjs`, `r2-encoder-pad.cjs`, `r2-update.cjs`, `check-woff2.cjs`), with their output beside them.

Start flow, in a real browser:

| Case | Result |
|---|---|
| Program workout due today | Sheet; first link is exactly Home's Start link; the logger starts that day |
| Missed workout | Sheet says "Start your missed workout"; link carries the missed date; the logger starts it |
| Own schedule | Sheet says "Start your next workout"; link carries `&turn=0`; the logger starts it |
| Rest day | Straight into an empty workout |
| Broken program | Home says "Your program needs a look"; "+" starts an empty workout |
| Saved workouts unreadable | "+" opens the logger, which shows its "Could not read workout data" message; no workout made |
| Storage throws on every read | Same: the logger's message, nothing written |
| Workout in progress with an unlogged set (135 x 7) | "+" from Home, Library, Progress, Program, Nutrition, a profile and a summary link all resume the same workout; the draft and the unlogged set are byte for byte the same and the set is back in the form |
| "+" on the logger itself | Stays, scrolls to the top, inputs kept, nothing written |
| "+" on Library, Progress, Program, Nutrition, the logger with a program day due | Sheet each time; the tap itself writes nothing to storage |
| A start script fails to load | Falls back to `workout.html?quick=1`; with a workout in progress it resumes it |
| Sheet focus | Focus on the first choice; Tab stays inside the sheet; the page behind cannot be hit; Escape and Cancel close it and focus returns to "+" (the last from `s-start`) |

The addresses match what `workout.js:2016-2046` accepts: `?day=&date=&program=` plus `&turn=` on an own schedule, and `?quick=1`, which resumes when a workout is in progress.

Font file (`check-woff2.cjs`, written without the tool's own reader):

- Header: `wOF2`, flavor 0x00010000, length field 65,348 = file size, 20 tables, reserved 0, no metadata or private block, `totalSfntSize` 176,288 = the TTF's size.
- Directory: 20 entries in tag order; `glyf` flags 0xCA and `loca` 0xCB (transform version 3, the null transform, no `transformLength`); every other table version 0; `HVAR`, `MVAR`, `STAT` use the arbitrary-tag form correctly; lengths are shortest-form base 128.
- Stream: Node's Brotli decompresses it to 175,932 bytes = the sum of the table lengths. Every table equals the TTF's table byte for byte and matches the TTF's own checksum for it.
- Chromium: the page loads the WOFF2 once (the preload is reused, no second fetch, the TTF is never asked for), and the WOFF2 alone loads through the FontFace API.

Update from main b616afe (`r2-update.cjs`, one origin, main served first, then the branch, then the server switched off):

- Data made on main with main's own code: a 3-day program, 27 finished workouts, body weight, a workout in progress with an unlogged set, water in IndexedDB.
- The new set replaced the old one 3 seconds after the first open. Shell went from 64 files (TTF in, WOFF2 out) to 65 (WOFF2 and `start-flow.js` in, TTF out). The page that was open during the update kept working.
- Offline afterwards: Home, Progress, Library, Program, Nutrition, the logger and a visited profile all opened with the five tabs and "+", the right tab marked, and the font loaded from the saved WOFF2. An unvisited profile showed the offline page. Home showed the workout in progress, the last workout and stats; Progress listed the 27 workouts; Library showed 211 cards.
- **Everything saved (7 localStorage keys and the IndexedDB records) was byte for byte the same after the update and the offline visits.**
- Offline "+" on Library resumed the workout with the unlogged set back. Offline "+" on a profile (after I removed the draft for the test) showed the sheet, and choosing today's workout started it with its 3 exercises.

### Believed

- iOS Safari accepts the WOFF2 (S2).
- A phone that cannot show `<dialog>` (iOS before 15.4) falls back to `workout.html?quick=1`, because `start()` throws inside the button's try/catch.
- The mixed old-page / new-script window in O1 is as narrow as described; I did not reproduce it.
- `start-flow.js` contains no write: it has no `setItem`, and `readWorkouts`, `readDraft` and `readProgram` in `workout-storage.js:66-113` only read. The storage comparisons above agree.

## Decisions I made myself that change what the owner sees

None. I edited no repo file except this one. The browser checks rewrote their own screenshots in `C:\Claude\.tools\browser-checks\` (`start-sheet-*.png`, `start-tabs-*.png`), as they do on every run.
