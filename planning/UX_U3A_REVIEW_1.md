# UX run U3a Sheets: review 1 (feel, phone use, accessibility), 2026-12-19

Reviewer 1 of 2 (reviewer 2: correctness). Worktree `ux-feel`, base a173889, the diff plus `motion.js`, `sheet-motion.js`, `sheet-motion.css`. Nothing edited but this file.

How it was judged: the code read against the brief (U3 items 1 and 2) and the apple-design skill; headless Chrome with touch input at 320, 375, 430 and 1280 on port 8418, the base (a173889) served beside it under `/old/` for timings; `motion.js` run in Node for the spring numbers. `tools/test-motion.cjs`: 30 pass. Safari and a real iPhone were not run: everything about them is reasoned and listed at the end.

**Verdict:** the drag itself is right: 1:1 after 10 px with no jump at the threshold, the grab offset kept, a soft upward edge, the throw projected with Apple's formula, the finger's speed handed to the spring, no layout per frame, a plain close from 560 px. One thing counts against it: the app now answers a Log or Save about 0.2 s later than before.

## Must

**M1. After Log or Save the page answers about 210 ms later than the base, and the keyboard leaves late.**
Measured at 375 px, tap to result, two runs each:

| Action | Base | Branch |
| --- | --- | --- |
| Log (Quick add): day list updated and "Logged ..." shown | 20 to 32 ms | 217 to 236 ms |
| Add water: same | 30 ms | 236 to 244 ms |
| The same with the CPU slowed 4 times | 47 to 53 ms | 248 to 273 ms |
| Done: sheet closed, focus back on Add food | 3 to 6 ms | 222 ms |
| Logger, Swap with current exercise: page drawn, focus moved | 8 to 10 ms | 219 to 221 ms |
| Logger, Remove from workout | 8 to 15 ms | 225 ms |
| Reduced motion, Add water | 27 ms | 233 ms |

Why: every save does `await closeSheet({ final: true })` and only then reads and draws (`nutrition.js:595, 619, 635, 683, 700, 714, 1098, 1754, 1766, 2060, 2117, 2468, 2703, 2783`; `workout.js:1611, 1781, 1820`; a yes-or-no answer, `program-setup.js:612`). The way out is the spring at `sheet-motion.js:109` (damping 0.8, response 0.3: off the screen after 199 ms). Until then the dialog is still modal, so a tap on the page in that time is lost, and a field in the sheet keeps focus, so on a phone **the keyboard stays up for those 200 ms and only then starts to go down**. Type an amount, tap Log, is the main path of food logging. Logging a set in the logger is not touched (it is not in a sheet), and Swap exercise, "+" and the effort question close at once.

Fix, in `sheet-motion.js` only, smallest first:
1. In `close()` (`:267`), when `final` and the focused element is a field inside the dialog, `blur()` it before `leave()`: the keyboard goes down with the sheet. The dialog's own close still returns focus to the opener.
2. Give a final close a quicker way out. Set `s.final = final` before `leave(s)` (`:274-275` are in the other order now) and in `leave()` use response 0.2 when `s.final`: off the screen after 133 ms, 90% gone after 95 ms. This is the design system's own 140 ms exit (`--motion-exit`). A drag, Done and the backdrop keep 0.3.
3. Reduced motion, final close: `closeNow()` (the design system says the final state shows at once), or a 100 ms fade (`:108`).

With 1 and 2 the list and message land at about 150 ms and the keyboard starts at 0. If the owner wants the base's speed back fully, the other way is to start `load()` while the sheet leaves and wait only before the toast and the focus (`nutrition.js:1098-1101` and its 13 siblings); it is a bigger change and the row's 200 ms pulse would play half hidden.

## Should

**S1. The rise takes about 290 ms to seat; the base took about 65 ms.** Tap Add food, time until the sheet is within 8 px of its place: 281 to 288 ms against 61 to 69 ms (within 40 px: 200 ms against 12 ms). It is the price of rising from the edge, which the brief asks for, and the sheet takes taps from the first frame, but it is an added wait at the start of every food log. Fix at `sheet-motion.js:260`: start the rise already moving, `settle(s, RISE, -s.way * 2 * Math.PI / RISE.response)`. With that speed a critically damped spring is a plain decay, no overshoot: within 40 px after 119 ms, 8 px after 196 ms. With response 0.25 as well: 100 and 164 ms.

**S2. `--sheet-dim` is restyled on every element of the sheet on every frame.** `draw()` sets it on the dialog (`sheet-motion.js:39`); a custom property is inherited, so each frame of a drag restyles the whole sheet. Measured, add sheet with 30 result rows (282 elements), 80 moves: 0.75 ms of style a frame, 2.2 ms with the CPU slowed 4 times; without the property 0.17 and 0.4 ms. No layout (1 in 80 frames), no dropped frame here, but it grows with the list and is the only per-frame cost that is not transform or opacity. Fix in `sheet-motion.css`, tried in Chrome (same dimming, 0.6 ms at 4 times slower):
```css
@property --sheet-dim { syntax: '<number>'; inherits: false; initial-value: 1; }
dialog.sheet-moves[open]::backdrop, dialog.sheet-moves:not([open])::backdrop { --sheet-dim: inherit; opacity: var(--sheet-dim); transition: none; animation: none; }
```
A stylesheet rule, so the Content Security Policy is unchanged.

**S3. A sheet that is moving in is not caught by a finger.** `down()` (`sheet-motion.js:124-130`) only notes a press on the header; the spring runs on until the finger has moved 10 px. Seen with the clock slowed: a still finger on the header mid-rise, the sheet moved on from 459 to 330; the same while it springs back after a drag. Only a sheet on its way out stops under the finger. Fix: in `down()`, for a press in the header while `s.y.moving`, call `s.y.stop()` and note it; in `up()` and `lost()`, a noted press that never became a drag calls `settle(s, RISE, 0)`. Do not set `swallow` for it, or a tap on Done during the rise is eaten.

**S4. With the keyboard up the grabber is shown but nothing answers.** `sheet-motion.js:124` returns without a sign (the brief: no drag with the keyboard up). Most food sheets are used with the keyboard up, so the first try at the grabber often does nothing. Fix that keeps the brief's rule: on a downward move past the threshold with the keyboard up (`:155`), `blur()` the focused field, so the first pull puts the keyboard away and the second moves the sheet. See Decisions 3.

**S5. The logger's new message names a button nobody can see.** `workout-sheets.js:302`: "Not saved yet. Save it first, or use Close to leave without saving." At that moment the only close control in sight is "✕" (its name for VoiceOver is Close); the buttons are Save or Add set, Cancel, Save note. Suggested: "Not saved yet. Save it, or use Close (✕) to leave without saving."

## Could

**C1. A very fast upward flick can show a gap under the sheet.** `up()` hands the finger's raw speed to the spring (`sheet-motion.js:172`) though the sheet moved at most 55% as fast above its place. Let go 150 px above at 6000 px/s: the sheet reaches 156 px up, the cover is 140 px (`sheet-motion.css:11-12`); at 4000 px/s 116 px (measured in Chrome at about 4500: 76 to 86 px). Fix: when `s.y.value < 0`, scale the speed by `(1 - Math.abs(s.y.value) / STRETCH) ** 2` (the soft edge's own slope), which is also the honest hand-over.

**C2. The first frame of the rise shows part of the sheet.** `measure()` runs right after `showModal()` (`sheet-motion.js:258`); the add sheet's lists arrive a moment later and make it taller, so `s.way` is short (seen: first frame 151 px in at 13 ms). Fix: measure again in the first frame, or start from `root.innerHeight`.

**C3. The start sheet loses its drop shadow while it moves.** `sheet-motion.css:11` replaces `0 16px 48px #0008` (`styles.css:708`). Fix: `dialog.start-sheet.sheet-moving { box-shadow: 0 16px 48px #0008, 0 140px 0 0 var(--surface-raised); }`.

**C4. Pages that fetch the scripts.** `start-flow.js:67`: when the scripts arrive while the old 200 ms rise still runs, `sheet-moves` cuts it (a jump of up to 24 px, once, on the first "+"). Fix: in `onload`, attach only if the sheet opened more than 250 ms ago, else on its next opening.

**C5. The grabber under more contrast.** 36 by 4 px, 7 px from the top, `--field-border` #696d72: 3.4:1 on `--surface`, 3.1:1 on `--surface-raised` (logger pop-up, start sheet). Enough at 3:1, with nothing to spare; under `prefers-contrast: more` use `--text-soft` (`sheet-motion.css:21`). U3b should not lighten the raised surface without checking this.

**C6. A message in the sheet shifts 1 px when the sheet comes to rest.** A transformed dialog becomes the frame for its fixed toast (`nutrition.css:242, 249`), so "Not saved yet" rides back up with the sheet (fine) and moves 1 px left at rest (the border). With a sheet scrolled a little it would jump by the scroll. Leave it unless seen.

## Checked and fine

- Tracking: 60 px of finger gives 50 px of sheet (the 10 px threshold is taken off, no jump). Sideways press: nothing. Second finger: ignored.
- Release: `landsPast` uses `v / 1000 * 0.998 / 0.002`; from rest a flick of about 600 px/s closes a 600 px sheet; a slow drag past half closes; refused by the guard it springs back with the finger's speed and says why.
- Leave: damping 0.8, response 0.3, ends as it crosses the edge, so it leaves at speed with no tail. Spring-back overshoot about 4 px.
- Grabber target: the bar's strip (16 to 20 px) plus the whole header, full width: 60 px tall on food sheets, 68 px on the logger pop-up, 44 px on the start sheet. A drag that starts on Done, Back or ✕ drags and does not press.
- Widths: no sideways overflow at 320, 375, 430; the bar is centred. At 1280: no class, no bar, `touch-action: auto`, Done closes in 2 ms.
- A list in a sheet scrolls (the builder's check, and by reading: `touch-action: none` is on the header only, and on everything only while it leaves).
- Reduced motion: opening and closing fade over 200 ms, nothing slides; a drag still follows the finger and on release the sheet is back in one frame with a fade from 0.6.
- Keyboard and VoiceOver: every sheet keeps Done, Back, Close or Cancel and Escape; the bar is a pseudo-element, so VoiceOver has no dead stop on it; dragging has a one-tap alternative everywhere (WCAG 2.5.7). Focus returns to the opener after Done, a flick, Escape and the backdrop. The logger's message has `role="alert"`, the food one `role="status"`.
- The page behind is never scaled or transformed.

## Decisions worth the owner's attention

1. **Speed after Log and Save (M1).** Keep the full slide (0.2 s later than today), take the quicker final exit (about 0.13 s), or read the day while the sheet leaves (as fast as today, more code touched).
2. **The rise (S1).** A sheet now travels its whole height: about 0.3 s to seat against under 0.1 s. Starting it already moving brings it to about 0.2 s.
3. **Keyboard up.** The brief says no drag. Today that means a grabber that does nothing; S4 makes the first pull put the keyboard away.
4. **Logger pop-up (builder's decision 1).** Escape, the backdrop and a drag now keep an unsaved set or note and say so; ✕ still throws it away without a question. Mid-workout this means reaching for ✕ at the top right.
5. **Reduced motion.** The design system says the final state shows at once; sheets now fade for 200 ms both ways (the brief asked for the fade). After a save that is a 200 ms wait for people who asked for less motion (M1, fix 3).
6. **Header only (builder's decision 7).** In a long sheet scrolled down (30 search results, targets setup) there is no bar and no Done in sight; scroll back up, or tap the dimmed strip above.

## Only the phone can show

- The drag's feel: weight of the 0.8 / 0.3 release, the rise, whether 10 px feels late.
- The keyboard: that `innerHeight - visualViewport.height > 80` is false at rest in Safari and in the installed app with their bars (if no sheet can be dragged in one of them, look at `sheet-motion.js:30`), and that it is true with the keyboard up. That after Log the sheet slides behind the keyboard and the keyboard then drops (M1).
- Safari's gestures: `touch-action: none` on the header should stop the pull-to-refresh and the page's rubber band there; a swipe from the left edge or the home bar sends `pointercancel`, which puts the sheet back. A pull on the sheet's content of a short sheet is as before this branch.
- The dimming follows the sheet only where `::backdrop` inherits from the dialog (Safari 17.4 and later); on older iPhones the page stays fully dimmed until the sheet has closed.
- VoiceOver: the two-finger scrub should act as Escape and ask the guard; that focus lands on the opener after the 0.2 s; that the "Not saved yet" messages are read.
- A sticky Log row and a toast inside a sheet that is being moved (Safari's handling of fixed and sticky inside a transformed dialog).
- 120 Hz phones: Safari draws at 60 a second by default, so the spring is judged there.
