# UX run U3a: sheets you can drag (2026-12-19)

Brief: U3 items 1 and 2. Branch `ux-feel`, from a173889. New files: `motion.js` (springs, throw, soft edge, finger speed; no DOM), `sheet-motion.js` (the sheets), `sheet-motion.css`, `tools/test-motion.cjs` (in `verify-project.cjs`). All three app files are in `shellFiles`. Browser check: `ux-sheets.cjs`.

## How it works
- `sheetMotion.open(dialog, { drag, guard })` calls `showModal()` at once, then the sheet rises from the bottom edge. `sheetMotion.close(dialog, { final })` slides it out, **then** calls `dialog.close()`, and gives a promise (true: closed; false: a finger or a new view brought it back). `closeNow` closes in the same breath. `dismiss` asks the guard first, as Escape does.
- The dialog stays open and modal until it has left (about 0.2 s), so 'close' listeners, focus return and code waiting for 'close' run as before, only later. While it leaves, clicks, keys (but Escape), typing and submits in it do nothing, so Save can't save twice.
- The browser sends 'close' a moment after `close()`. A tap in that moment could open the sheet again and the listener would empty the new view (seen in `s-logger-redesign`). So 'close' listeners are now told at the close itself, once, and the browser's later event is held back.
- `final` (after a save, delete or answer): can't be caught by a finger, so a form already saved never comes back.
- Plain `dialog.close()` at once when: 560 px or wider, the page is hidden, `motion.js` is missing, or anything throws. Every animation also has a timer that ends it with no frame drawn.
- Background, `pagehide`, return from the back/forward cache, or a turned phone: a sheet on its way out is closed, any other is put in its place. `pointercancel` (a call, a system gesture) never closes.
- Drag: from the header and the grabber above it, 10 px threshold, 1:1, soft upward (at most 120 px). Not with the keyboard up or the page zoomed.
- The page's Content Security Policy is unchanged (only `element.style` and a stylesheet file).

## Every close() call site
Slides = `close()`. Waits = `await close(..., { final: true })`, then the code that followed. At once = `closeNow()`. Direct = left as `dialog.close()`.

| Where | What it is | Now |
| --- | --- | --- |
| nutrition.js `showMessage` | the database can't be used | At once |
| nutrition.js water: add, total (and unchanged), goal | save, then `load()` and the message | Waits (4) |
| nutrition.js steps: save, goal (and unchanged), default | same | Waits (4) |
| nutrition.js backdrop; Done (`top`) | the person leaves | Slides. With Done, `dirty` is now cleared by 'close', not before, so a sheet caught on its way out still protects its typing |
| nutrition.js `logged`, entry delete, entry save, `logMeal`, meal save, `saveTargetRecord`, diet style save, targets off | save, then `load()`, focus, message | Waits (8) |
| nutrition.js `foodTab.closeSheet`; progress-body-ui.js `foodTab.closeSheet` | given to other files | Gives the promise; its one user, nutrition-progress.js `after`, waits |
| nutrition.js menu (6 calls) | the ⋯ drop-down, not a sheet; a sheet opens next | Direct |
| progress-body-ui.js backdrop, Done | the person leaves | Slides |
| progress-body-ui.js `onUpdate` | another window updated the database | At once |
| nutrition-photos.js viewer (4) | a centred photo view; must close at once when the page hides (privacy) | Direct |
| program-setup.js `ask`: a choice; the backdrop | a question, not draggable; its answer is given by 'close' | Slides (final); slides |
| start-flow.js Cancel, the dimmed page | the person leaves | Slides |
| start-flow.js `pagehide` | leaving the page | At once |
| workout-sheets.js Close (2) | the person leaves | Slides |
| workout-sheets.js `draw`, exercise gone | nothing follows | Slides (final) |
| workout.js `closeSheet`: `switchCurrent`, `removeExercise` | then draws and moves focus, which nothing behind an open dialog can take | Waits |
| workout.js `closeSheetNow`: Swap exercise, `effortOwed` (returns a value, then focuses) | the picker opens, or focus moves, in the same breath | At once |
| workout.js backdrop (no `closedby`) | the person leaves | `dismiss` |
| workout.js `addExercise` ("+") | the picker opens next; returns true | At once |
| workout.js `askConfirm` (2) | yes or no | Direct |
| workout.js picker (4), and its Close form | a centred box, not a bottom sheet | Direct |
| workout-summary.js share card: Close, backdrop | the person leaves | Slides |
| Escape, Android's back, `closedby="any"` | on every sheet above | `cancel` listener: asks the guard, then slides; pressed again, closes at once |

`nutrition-scan.js`: a barcode or an answer that comes while the sheet leaves waits to see whether it closes (it would have brought the sheet back).

## Typing
Guards: Nutrition and Body use their own "typed" mark (the rule Escape and the backdrop had): the sheet springs back and says "Not saved yet. Use Back or Done to leave without saving." The logger's pop-up had no guard at all; it now has one for a set being changed and for the note.

## Decisions
1. In the logger's pop-up, Escape and the backdrop also keep unsaved typing (before, they threw it away). Close (✕) still leaves. New words: "Not saved yet. Save it first, or use Close to leave without saving."
2. That pop-up's messages now sit under its header, not above it, so the grabber stays at the top.
3. The rise has no bounce (damping 1); a release uses 0.8 / 0.3. No finger threw the rise.
4. The exercise picker, the photo view, the ⋯ menu and the yes-or-no box are not bottom sheets and are unchanged.
5. Pages without the script tags (211 profiles, Library, Settings, About, Coach) get the files from `start-flow.js` when "+" opens its sheet. The very first one there opens with the old rise.
6. Reduced motion: opening and closing fade for 200 ms. The finger still moves the sheet 1:1.
7. Where the header has scrolled out of a long sheet, it can't be dragged until you scroll back up (the brief leaves dragging from the content out).
8. Escape on a sheet is taken at the key as well as at `cancel` (U4 found that Chrome lets a page refuse only the first `cancel`, so a second Escape lost the typing). Once per press: a page handler that already dealt with the key is left alone.

## Needs at merge
**With U4 (`ux-first-run`), in nutrition.js: one question, never two.** U4's `leaveSheet()` is the one rule; my `mayClose` goes.
- Both `SM.open(sheet, { guard: mayClose })` in `show()` become `{ guard: leaveSheet }`; delete `mayClose` and my version of the backdrop line (U4's `leaveSheet()` line replaces it).
- Inside `leaveSheet`: `sheet.close(); return true` becomes `closeSheet(); return true`, and the Discard action `() => { dirty = false; sheet.close(); }` becomes `() => closeSheet()` (the 'close' listener clears `dirty`; until then a sheet caught on its way out is still protected, with the question still showing).
- Keep my `leave` inside `top()` (it clears `dirty` only for Back) with U4's `ask` line after it.
- Any `sheet.close()` U4 added elsewhere after a save: `await closeSheet({ final: true })`.
- Why it can't ask twice: a drag calls the guard once. If it gives false the sheet springs back, and `leaveSheet` has asked. If it gives true it has already called `closeSheet()`, and `sheet-motion.js` only adds the finger's speed (tested: "a guard that closes the sheet itself"). For Escape, U4's `keydown` and `cancel` handlers run first and call `preventDefault()`; mine then do nothing. For the backdrop only the page's click handler runs.

**Others**
- U3b: `sheet-motion.css` must stay the last stylesheet on the five pages. A change to sheet backgrounds (`--surface`, `--surface-raised`) must match the two box-shadows there. The old comment "No grabber" above `dialog.sheet` in nutrition.css is out of date.
- `AGENTS.md` and `planning/DESIGN_SYSTEM.md` (Motion) should name `sheet-motion.js`; I did not edit them.
- Restamp (`tools/stamp-offline.cjs`).

## Checks
`cdp.cjs` in `browser-checks-ux-feel`: `page.sleep` also waits until no sheet is moving (`page.rawSleep` is the time alone), and U4's 60 s answer limit is in. Changed for "it leaves first": `s-start.cjs` (4 waits), `s-nutrition.cjs` (the backdrop and Escape helpers, and `tap`). New: `ux-sheets.cjs`.
Not tested: a real iPhone (drag feel, the keyboard, the share sheet, VoiceOver), Safari and Firefox. The keyboard and the background are simulated in headless Chrome.
Results, one browser at a time: pass on the final code: ux-sheets, s-start, s-nutrition, s-day-extras, s-photos, s-units, s-barcode, s-food-search, s-diet-styles, s-progress, s-a11y, s-logger, s-logger2, s-logger-extras, s-logger-redesign, d2-logger-coach, d1-showcase, s-builder-sets, s-coach, n-food-edit. Passed before the last change to `sheet-motion.js` (Escape at the key, a guard that closes by itself) and not run again: ux-structure, s-home, s-food-db, s-fat-goal, c-program-search, s-required, s-workout-redesign, n-csp.
The older app under /old/: s-photos and s-units ran with 2dcf8ed; n-food-edit needs c262570 (it fails with 2dcf8ed, which shows grams only).
