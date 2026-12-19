# UX run U3a Sheets: review 2, correctness (2026-12-19)

Reviewer 2 of 2. Scope: what a delayed close breaks. Reviewer 1 has feel, phone use and accessibility. I edited nothing but this file.

**Verdict: no Must.** No save was lost, doubled or put on the wrong day, no sheet stayed stuck or modal, and no typing was lost on any path I could drive in headless Chrome. Four Shoulds, all small. A real iPhone, Safari and Firefox were not tested by me either.

Every finding below was seen in a browser script unless it says "by reading". Scripts and their output: `/private/tmp/claude-501/s/186991934463/scratchpad/u3a-review2/` (`p1` to `p7`, `lib.cjs`, `merge/`).

## Must

None.

## Should

### S1. The merge with U4 breaks every Nutrition sheet if one step of the recipe is skipped, and git will not point at it
`nutrition.js:1000` and `nutrition.js:1003` (`{ guard: mayClose }`). I merged the two `nutrition.js` files in a scratch folder (`git merge-file`, base a173889). Git reports **two** conflicts only: the backdrop block (`nutrition.js:873-883`) and the `window.foodTab` line (`nutrition.js:2828`). The two `guard: mayClose` lines merge silently. Taking U4's side of the first conflict deletes `mayClose`, and the file still parses, so nothing complains until a sheet is opened: `ReferenceError: mayClose is not defined` on every Add food, water, steps and targets sheet.
- The recipe in the notes does say to change both lines. It is right, and I proved it (below). It should also say that these two lines are **outside** the conflict markers.
- The recipe does not mention the second conflict. It must become `closeSheet, leaveSheet, refreshDay: () => load(),` (U3a's `closeSheet`, which gives the promise, plus U4's `leaveSheet`).
- Fix: add both points to "Needs at merge", and after the merge run `grep -c mayClose nutrition.js` (must be 0), `grep -n "sheet.close()" nutrition.js` (only lines 66 and 67 may remain), then `s-nutrition` and `ux-sheets`.

**Is the recipe right? One question, never two? Yes.** With the merge done exactly by the recipe (served from an overlay, U4's `first-run.css`, `first-run.js`, `target-steps.js` and merged `nutrition.html` beside it), at 375 px:
- Nothing typed: a flick, Escape and the backdrop each close it, and 'close' listeners are told once.
- Targets setup with an answer given: a flick, a second flick, Escape, Escape again and the backdrop each leave exactly one "Leave without saving? Your answers will be lost." with focus on Keep editing. No `cancel` event reaches the page. After Keep editing, Escape asks once again.
- Discard changes, then a finger catches the sheet on its way out: it comes back with the one question still showing and the answers still protected. Discard again closes it. The next sheet is not held by stale typing.
- Water with a number typed (no question of its own): a flick gives one "Not saved yet" message, Escape one more, never a question.

### S2. Taps are dead for about 0.57 s after Done, not 0.35 s
`nutrition.js:891` (`quiet()` in the 'close' listener) and `progress-body-ui.js:143` (`quietUntil = Date.now() + 350`). The 350 ms in which real taps on the page are ignored used to start at the tap that closed the sheet. It now starts when the sheet has finished leaving, about 220 ms later. Measured: Done, the sheet is gone after about 220 ms, and a real tap on Add food 50, 200 and 300 ms **after that** does nothing; at 400 ms it works. The page was already untouchable during the leave (the dialog is still modal), so the extra wait protects nothing. Someone who taps Done and then a meal's + Add gets a tap that silently does nothing.
- Fix: count the 350 ms from when the leave began. For example in both files: `let leftAt = 0; const closeSheet = options => { leftAt = Date.now(); return SM ? ... };` and in the 'close' listener `quietUntil = (leftAt || Date.now()) + 350; leftAt = 0;`. A close that did not come from a tap (a drag, Escape) then keeps today's 350 ms, which is harmless.
- `once()` (`nutrition.js:1026`) also calls `quiet()` when a save has finished; that one is unchanged and fine.

### S3. A fast double tap on a button at the bottom of a sheet brings the sheet back
`sheet-motion.js:123` (`caught`) and `sheet-motion.js:169-172` (an unmoved finger keeps a leaving sheet). Measured on the start sheet, where Cancel is at the bottom: Cancel tapped twice 40 or 80 ms apart leaves the sheet **open**; 120 and 160 ms apart it closes. The second tap lands on the sheet while it is still under the finger, catches it, and lifting keeps it. Buttons at the top (Nutrition's Done, the logger's ✕) are safe at every gap I tried (40 to 260 ms): the sheet has moved from under the finger. Also exposed, by reading: the Close button at the bottom of "Why this target" (`workout-sheets.js:288`) and the share card's Close.
- This app guards double taps everywhere else ("A double tap never does two things"), so I rank it Should although the window is short.
- Fix: a press on a leaving sheet reverses it only if it moves. In `up()`, when `s.leaving && !s.moved`, call `leave(s, 0)` instead of `settle(...)`. A real grab-and-drag still reverses it, as the brief asks. (Or ignore a catch in the first 300 ms after a close that a tap asked for.)

### S4. The checks' `page.sleep` now waits for sheets in every check
`browser-checks-ux-feel/cdp.cjs` (`sleep`, lines 86-95). Every `page.sleep` in every check now also waits until no sheet is moving, up to 1.2 s. That made the old checks pass unchanged, but it also means none of them can ever again catch "the page acted before the sheet had closed", and it does so silently for the other three branches' checks once the lead merges the copies. Not an app bug.
- Fix, either: keep it and say so at the top of `cdp.cjs` and in the merge notes (the lead decides); or name it `page.settle()` and call it only in the checks that need it.

## Could

- **C1. An answer that arrives while a sheet leaves brings it back, even after a save.** `sheet-motion.js:250-252` (`open()` ignores `final`), `nutrition.js:1003`, `progress-body-ui.js:202`, `workout.js:1631`. Seen: `close(sheet, { final: true })`, then `foodTab.show(...)` 60 ms later: the promise gives false and the sheet is open again on the new view, while the code after the save goes on (reload, message). The scanner was made safe (`nutrition-scan.js:187-192, 234, 266`). What is left, by reading: Undo of a deleted food or meal tapped just before Done (`nutrition.js:1977, 2135`: `sheet.open` is still true for 0.2 s). Rare and nothing is lost. Fix if wanted: those two lines also check `!SM?.leaving(sheet)`.
- **C2. `sheet-motion.css` missing while the scripts are there: the closed sheet shows again for a moment.** Seen with the file blocked: the script slides the sheet out and closes it, then the sheet's own exit (`styles.css:752-759`) paints it back in its place and fades it for about 120 ms. Dragging does not work either (no `touch-action`), but everything opens, closes and saves. Fix: a flag in the stylesheet (`:root { --sheet-motion: 1 }`) that `canMove()` requires, so without the file the script steps aside completely.
- **C3. The held-back 'close' is counted, not matched.** `sheet-motion.js:77` (`s.owed++`) and `:201-205`. It relies on the browser sending exactly one 'close' per `close()`. Chrome does (seen: two closes in one task give two events; a removed dialog still gets its event). If a browser ever drops one (a page frozen into the back/forward cache right after `pagehide` closed the start sheet is the likely place), `owed` stays at 1 and the next close the browser makes on its own (a second Android back) is swallowed, so its listeners never run: focus is not given back, `dirty` is not cleared. Not seen; Safari and Firefox not tested. Fix: clear `s.owed` in `open()` when the dialog was closed (a new opening owes nothing after a moment), or hold back by time (events within 1 s of `finish`).
- **C4. With no frames drawn, a new sheet is invisible for 0.9 s.** `sheet-motion.js:94` (`limit: 900`) and `:259`. Seen with `requestAnimationFrame` never calling back and the page visible: the sheet sits fully below the screen until the timer ends the rise at 900 ms; Done takes 500 ms; saves still work once. It always ends, which is the point. A shorter limit for the rise (450 ms) would cost nothing.
- **C5. A tap just after Cancel still lands on the tab bar under the start sheet.** Seen: Cancel tapped twice 220 or 300 ms apart opens the Program tab. By reading, this is older than U3a (the old `dialog.close()` exposed the bar at once, for every gap); U3a made the window smaller. `start-flow.js` could ignore taps for 350 ms after its sheet closes, as Nutrition does.
- **C6. `::backdrop` and `--sheet-dim`** (`sheet-motion.css:7-8`), by reading: browsers older than Safari 17.4 and Chrome 122 do not pass an element's custom properties to its `::backdrop`, so there the dim stays full during a drag and goes at once. Reviewer 1's ground; only a look.

## Decisions worth the owner's attention

1. **A tap on a sheet that is leaving brings it back** (S3). The builder chose "a finger put on a leaving sheet and lifted again, unmoved, keeps it". I would make only a drag reverse it, so a double tap can never undo a close.
2. **"Final" is not final against a new view** (C1): after a save the sheet cannot be caught by a finger, but code that draws a new view in it still brings it back. I think this is the safer choice (otherwise the new view would be drawn in a sheet that then empties itself), and it only needs to be known.
3. **Escape and the backdrop in the logger's pop-up now keep unsaved typing** (builder's decision 1). I agree, and it holds: typed weight, Escape three times and the backdrop three times, still open with the weight and one message. Android's back pressed twice with no touch in between will still close it and lose the typing (Chrome refuses the page a second `cancel`); before U3a the first press already did.
4. **`page.sleep` waits for sheets** (S4): convenient, but it is a change to every check.

## What held (each driven in the browser, 375 × 812, touch)

- **'close' listeners are told once** on every way out: Done, Escape, a flick, the backdrop, Done then Escape while leaving, Done then the page hidden, Done then `pagehide`, the phone turned while leaving, reduced motion. The browser's own later event is held back each time. A direct `dialog.close()` on a tracked sheet still tells them once.
- **Saves.** Add water: saved once with the sheet closed and the message on the page. A reload while the sheet leaves after Add water: saved once (295.7 then 591.4 ml). The database refusing the write: the sheet stays in place, "That could not be saved. Try again." in the sheet, the typed 10 kept, a flick still refused; the next Save saves once.
- **The logger.** Swap with current exercise, then the page hidden, Escape, or a reload while the pop-up leaves: the draft has the new order each time, the page shows it, focus is on the page, the pop-up is empty and closed, no error box. Remove from workout then a reload while leaving: the exercise is gone from the draft. Save a set and Close in the same breath: 145 lb saved, closed, opens again with its content. `closeNow()` and the opener pressed in the same breath: opens with its content.
- **Interrupted drags.** A second finger mid-drag, the first lifted, then all lifted: back in its place. The phone turned mid-drag: in its place, open. Turned or the height changed while leaving: closed. Code closing it for good under a finger that keeps moving: closed, promise true.
- **Reduced motion:** hidden in the middle of the rise leaves it open and in place; Done fades and closes.
- **Typing and the guard.** Escape with typing: told once, no `cancel` event, two more Escapes and two backdrop taps keep the sheet and the text.
- **Files missing** (blocked one at a time: `sheet-motion.js`, `motion.js`, both, `sheet-motion.css`): on Nutrition, the logger and About's "+", sheets open and close, typed water is guarded, Add water saves once, swap and Swap exercise work, focus comes back, no page error. With either script missing the app behaves as before U3a.
- **Call sites.** My own grep of `.close()`, `showModal()`, `closedBy` and every `<dialog>` matches the table in the notes. Nothing missed. Left direct on purpose and correct: the ⋯ menu, the photo viewer, the exercise picker, the yes-or-no box.
- `node tools/verify-project.cjs`: exit 0, no failure. `tools/test-motion.cjs`: 30 pass.
- The builder's `ux-sheets.cjs`, run again by me on the code as it is: every line ok, exit 0.

## Not done

- A real iPhone, Safari, Firefox; VoiceOver. The keyboard and the background were only simulated.
- `d3-sw-update` (the phone's update through the service worker) was not run by the builder or by me; by reading, old pages with new lazily loaded files fall back to the plain dialog (every call site checks for `sheetMotion`). The lead should run it after the merge.
- Port: 8416 was already in use by another agent's server (the ux-words checks), so I served the worktree on 8426 and the trial merge on 8427, and stopped only those.
