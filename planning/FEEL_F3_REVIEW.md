# Feel F3 review: discard workout screen, scroll line, and the two security-pass fixes

Reviewer: Fable, high effort, 2026-12-21. Read only: no app file edited, nothing committed. Worktree `feel-discard`,
uncommitted on `ec47b60` (`git diff` plus `discard-sheet.js`, `tools/test-discard-sheet.cjs`).
Lead's ruling taken as given: on phones the menu rises from the bottom edge, not from the Discard button.

## Verdict

**0 Must, 1 Should, 7 Could.** The menu does what Part 4 asks, discarding is unchanged, a dismissed menu loses nothing,
the scroll rule touches only the page, and both security fixes hold. The one Should is a wrong page after leaving the
logger with the menu open (Chrome, seen); it cannot be reached from inside the installed app.

Everything below was run in headless Chrome only. **Not checked here, for the owner's phone:** iPhone Safari itself (the
edge swipe as Back, VoiceOver's reading, whether the page's scroll line really goes, and whether Safari reports Reduce
Transparency to a page at all; Increase Contrast it does report).

## Findings

### Must
None.

### Should

**S1. Leaving the logger with the menu open brings you straight back to it.** `discard-sheet.js:111-114` (with `:119-127`
and `:64-74`).
The `pagehide` listener closes the menu; closing runs `settle()`, and `settle()` calls `dropEntry()`, which calls
`history.back()` because the menu's entry is still the current one. The browser carries that Back out after the new page
has loaded.
Seen (touch emulation, 375): logger, tap Discard (menu open), then go to `library.html` by the address
(`location.href`, and again with the browser's own navigate). The Library loads, and about a second later the browser is
back on `workout.html`. Log of the run: `pagehide@workout.html | history.back()@workout.html | load@library.html |
pagehide@library.html | load@workout.html`. The workout is kept (nothing is lost), but the person cannot leave.
Who meets it: someone using the app in a browser tab who, with the menu up, picks a bookmark, types an address or follows
a link from another app into the same tab. Not the installed app (no address bar, and every link under the menu is inert).
A reload, Back twice and `history.go(-2)` with the menu open all end in the right place (checked).
Fix (one line, tried in a scratch copy, result under "Checks"): in the `pagehide` listener, before closing, forget the
entry so no history call is made while the page is leaving:
```js
root.addEventListener('pagehide', () => {
  if (!dialog.open) return;
  if (state) state.entry = null;   // the page is leaving: no Back of our own on top of that
  if (motion()) motion().closeNow(dialog); else dialog.close();
});
```
A browser check for it belongs in `f3-discard.cjs` (menu open, navigate to another page, wait 2 s, still on that page).

### Could

**C1. A reload with the menu open leaves one Back that does nothing.** `discard-sheet.js:166` (the pushed entry), nothing
takes it away after a reload. Seen: menu open, reload; the logger comes back without the menu, `history.state` is still
`{ discardSheet: 'discard-1' }`, and the first Back only steps to the logger's own entry (same page, nothing moves); the
second goes Home. Pull to refresh in Safari with the menu up would do it, and so does coming back with Back after S1's
fix (the menu's entry is then the one returned to). Harmless. Fix if wanted, tried in a scratch copy (see "Checks"): when
the page shows and no question is open, take a leftover entry away:
`root.addEventListener('pageshow', () => { if (!state && !popping && root.history.state?.discardSheet) root.history.back(); });`

**C2. After a discard, Forward from Home opens a new empty workout.** The closed menu's entry stays as forward history
(builder's note "Decisions", last line). Seen: Discard workout, Home, Forward: `workout.html` with "Workout · Add your
first exercise" (held in memory, nothing saved until an exercise is added, so no data is made). `ec47b60` left no
Forward at all here. Only a browser tab has a Forward button. No simple fix (a page cannot remove a forward entry, and
C1's line does not change this: the logger clears the entry's state as it opens); recorded so nobody is surprised.

**C3. The double-tap guard leans on a newer rule of event order.** `discard-sheet.js:88-90`: the guard is a capturing
listener on the dialog that calls `stopPropagation()`; the dim-area listener (`:95-100`) is on the same element. In
current browsers a capturing listener at the target stops the others (checked in Chrome: a second tap 60, 150 and 300 ms
after the first, landing on the dim area where the Discard button was, leaves the menu open, and three taps do too).
In an older Safari, where listeners on the target ran in the order added whatever their kind, the second tap of a double
tap on Discard would reach the dim-area listener and close the menu it had just opened (the safe direction: the workout
is kept). Fix: `event.stopImmediatePropagation()` in the guard, which does not depend on the order rule.

**C4. An empty workout that was never saved shows a time the logger does not.** `workout.js:2569` passes
`withDetails(draft)`; for a workout opened empty (`draftUnsaved`, `workout.js:2042-2044`) the logger shows no clock until
the first exercise ("its clock starts then", `workout.js:1104-1106`), but the menu reads the in-memory start. Seen: open an
empty workout, wait 61 s, Discard: "Workout · 1 min · no sets logged" with the logger's clock hidden. Left open over
lunch it would say "45 min". Fix at merge, in the hook only:
`ask(draftUnsaved ? { ...withDetails(draft), startedAt: null } : withDetails(draft), event.currentTarget)`.

**C5. A short gap between the menu closing and the discard.** `discard-sheet.js:123-125`: after "Discard workout" the
answer waits for the menu's own Back (`dropEntry`, up to 600 ms if the browser never says), and by then the dialog is
closed, so the logger behind takes taps. A tap on the tick in that gap sets `saving`, and the hook's second `|| saving`
(`workout.js:2569`) then drops the discard without a word. Normally the gap is a few milliseconds; `confirm()` had none.
Fix if wanted: take the entry away when the answer is given (in `answer(true)`, while the sheet is still leaving and the
page is still inert) rather than after it has closed.

**C6. The red "Discard workout" is 4.44:1 on the sheet.** `styles.css:768`: `--error` (#f43f5e) on `--surface-raised`
(#1f2022), 14 px at weight 600; AA for text this size is 4.5:1. It is the app's existing danger-button red
(`nutrition.css:200`, `progress-body.css:8`), so it is consistent, and under More Contrast only the border changes
(`styles.css:772`). If the app ever gets a lighter error-text tone, this button should use it.

**C7. The scroll rule also applies to a narrow desktop window.** `styles.css:102-105`: `max-width: 700px` is the app's
phone breakpoint, so a desktop browser window under 700 px wide loses its scrollbar too (wheel, keys and trackpad still
scroll). `(max-width: 700px) and (pointer: coarse)` would keep it to touch screens. The owner's phone check from the
plan still stands: whether iPhone Safari hides the page's own line is not something this Mac can show.

## What was checked and held

Discard menu (touch emulation at 375 and 320; `r1.cjs`, `r2.cjs`, `r3.cjs` in the scratch folder, and the builder's
`f3-discard.cjs`, 91 ok):
- **A dismissed menu keeps everything.** With 142.5 × 7 typed in the set row and a workout note typed, the menu was
  dismissed by Keep going, the dim area, Back and Escape: `workout-optimizer:draft`, `:draft-entry` and `:workouts` byte
  for byte the same each time, the typed values still in the fields, focus back on Discard, menu closed.
- **Back.** Each dismissal leaves `history.state` null on the logger's own entry; the next Back goes Home in one step,
  and Forward returns to the logger with the typed set still there. Keep going followed at once by Discard again opens
  the menu properly and Back closes it. Back twice in one go with the menu open lands on Home, and the next Back on the
  page before it. The "Home, back" link's step count (`app-navigation.js:237-246`) passes over same-page entries, so
  it is not thrown off.
- **Double and triple tap** on Discard: the menu stays open, nothing is answered, storage unchanged (see C3).
- **Discarding is unchanged.** The draft is removed, saved workouts are byte for byte the same, Home opens, and Back from
  Home does not open the logger. With the workout changed "in another tab" while the menu is open (draft rewritten plus a
  `storage` event), Discard workout does not discard: "This workout changed in another tab. Reload…" and the draft with
  the other tab's set is still there, as with `confirm()` before (`draftSnapshot` is not refreshed by `checkForChanges`).
- **Fit.** An 80-character name with no spaces at 320 × 568: the sheet is 334 px tall, nothing wider than the screen, no
  scrolling inside it, both buttons 48 px. A draft with no start time reads "Legs · 22 sets logged". At 600 px wide it is
  the bottom sheet by CSS, not moved by the script, flush to the bottom.
- **Keyboard and screen reader.** A modal dialog (`:modal`), named by its title, described by the line with commas for
  the dots and by the loss sentence (accessibility tree, builder's check). Focus starts on Keep going; Tab stays on the
  two buttons; Enter on the default keeps the workout; focus returns to Discard on every close.
- **Settings.** Reduce Motion: a fade with no movement on a phone, and a fade (opacity 0.76 at 50 ms, no translate) on
  the wide panel. Reduce Transparency and More Contrast: scrim `rgb(0, 0, 0)` at full opacity (builder's check).
- **No browser `confirm()`** was shown in any run, and no page errors.

Hook and merge list:
- `workout.js:2567-2569` is the whole hook (the listener's signature and the `if`), with the old `confirm()` kept as the
  fallback when `discard-sheet.js` is missing, and `saving` checked again after the wait. `workout.html:33` is the one
  tag. Both are written out under "Needs at merge" in `planning/FEEL_F3_NOTES.md`, with the two `verify-project.cjs`
  lines, the restamp and the checks copy. If C4 is taken it changes the hook line.
- `service-worker.js:89-90` lists `discard-sheet.js`; `node tools/verify-project.cjs` passes here (exit 0, stamp current,
  discard sheet 6/6).

Scroll line (`styles.css:100-105`):
- Only `html` (and `body`'s WebKit scrollbar) are named. At 375 and 320 with the menu open: `html` computes
  `scrollbar-width: none`, `body` and every dialog and everything inside a dialog compute `auto`, and the page still
  scrolls. `scrollbar-width` is not inherited, so no sheet or list loses its own. Every one of the 223 pages loads
  `styles.css`.

Security pass S1 (`first-run.js:91-94`, `nutrition.js:149-151`, `:186`, `tools/test-first-run.cjs:103-106`):
- A server that writes every request line and `Referer` (`logserve.cjs`), the offline worker kept from registering so
  every page is asked of the host, the first run walked three times (lose with a program, gain without, hold with):
  373 requests, **none with `goal`, `lose`, `gain` or `hold` in the address or the `Referer`**. The page was asked for as
  `nutrition.html?targets=1[&then=program]`, the setup skipped the goal question each time ("Question 1 of 7", 6 for
  hold), and the address was cleaned to `nutrition.html`.
- Old addresses: `?targets=1&goal=lose` and `?targets=1&goal=gain&then=program` still carry the goal. A goal that is
  not one of the three after `#` is ignored (the goal is asked: "Question 1 of 8"). `?water=goal#goal=lose` opens Water
  as before.
- The setup's one reload (`nutrition.js:2335`) puts back `location.search + location.hash`, so the reload's request is
  again without the goal. No other file builds or reads a `goal=` address.

Security pass S2 (`tools/test-coach-ai.cjs:654-669`):
- 43 of 43 with the real clock, and with the clock moved by a preload to 2026-12-14 00:10, 2026-12-28, 2027-01-21 and
  2027-06-30 23:30, and in the time zones UTC+14 and UTC-11. `test-first-run` 9/9 and `test-discard-sheet` 6/6 on the
  same clocks.

## Checks (commands and results)

Scratch: `/private/tmp/claude-501/s/965652555607/scratchpad/review-f3/` (scripts `r1.cjs` to `r4.cjs`, `logserve.cjs`,
`clock.cjs`; logs `r1.log` to `r4.log`, `req.log`). Server on port 8453 only, stopped at the end.

- `node tools/verify-project.cjs`: exit 0.
- Builder's checks from the checks copy on 8453: `f3-discard.cjs` 91 ok, exit 0; `s-logger-extras.cjs` 83 ok, exit 0.
- `ux-first-run.cjs`: **not a full pass here, for reasons of my set-up, not of the change.** Run 1 stopped after 255 ok
  when the browser gave no answer for 60 s (other reviewers' browsers were running on this 8 GB Mac). Run 2 reached 268 ok
  and stopped where the check needs the server's `OLD_ROOT` (an extract of `a173889`), which my server did not have. Every
  line about the goal passed in both runs, at 375 and 320: "the request for nutrition.html holds no goal (S1)", "the
  setup still has the goal: not asked again", "an older ?goal= address still carries the goal". The builder reports the
  whole file passing (278 ok); the last 10 lines I did not see pass myself.
- The fixes for S1 and C1 in scratch copies of `discard-sheet.js`, served in place of the worktree's (`patched/`, app
  files untouched; `r5.cjs`, logs `r5-discard-sheet.js.log` and `r5-discard-sheet-b.js.log`):
  - S1's line alone: menu open, go to the Library: **stays on the Library**. Back returns to the logger with the menu
    closed and the workout kept, on the menu's old entry (C1's one idle Back follows). Keep going, Back, and Discard
    workout then Home behave as before the patch.
  - S1's line plus C1's `pageshow` line: the same, and the leftover entry is gone each time (Back from the Library
    lands on the logger's own entry; after a reload with the menu open `history.state` is null and one Back goes Home).
    Forward after a discard is unchanged (C2).
- No server or browser of mine is left running (port 8453 free).

## Fix check (2026-12-21, after the fix round in `planning/FEEL_F3_NOTES.md`)

Only the changed lines were read and run; the full review was not repeated. Headless Chrome, touch emulation, port 8453
(stopped; nothing of mine left running).

**Ready. No new Must, no new Should.** One fix is only half done (C1, still a Could), and one new Could was found that the
fix round did not cause.

| Finding | Fixed? | Seen |
| --- | --- | --- |
| S1 leaving with the menu open | Yes (`discard-sheet.js:113-117`) | Menu open, go to the Library: stays on the Library. Back: the logger, menu closed, workout kept, `history.state` null. Back again: Home. |
| C1 idle Back | **Half** (`discard-sheet.js:120`) | Coming back from another page: fixed (line above). **After a reload with the menu open it is not**: `history.state` is still `{ discardSheet: 'discard-1' }` and the first Back does nothing. The `pageshow` listener is added inside `build()`, which runs at the first Discard tap, so a newly loaded page does not have it yet. Fix: add that listener where the script starts (beside `root.discardSheet = …`), not in `build()`. Harmless as it is. |
| C3 guard | Yes (`:90`) | Double tap 90 ms apart: menu stays open. |
| C4 empty workout's time | Yes (`workout.js:2569`) | Empty workout never saved, open 62 s: "Workout · no sets logged", "Nothing has been logged yet." The hook line under "Needs at merge" in the notes matches the code. |
| C5 gap before the discard | Yes (`:129`, `:140`) | Order on Discard workout: the menu's Back arrives (`popstate`) 147 ms before the dialog closes, so the answer is given as it closes. Draft gone, saved workouts unchanged, Home, and Back from Home does not open the logger. Under Reduce Motion the sheet closes at once and the answer follows a few ms later, as before. |
| C6 red | Yes (`styles.css:768`) | `rgb(245, 72, 99)` on `rgb(31, 32, 34)`: 4.65:1. A fixed colour, not a token; fine for one button. |
| C7 scroll rule | Yes (`styles.css:102`) | Phone (touch): `pointer: coarse` true, `html` `scrollbar-width: none`. 600 px desktop window: `auto`. |
| C2 Forward after a discard | Left, as agreed | |

- `node tools/verify-project.cjs`: exit 0 (discard sheet 6/6, stamp current).
- `f3-discard.cjs` on 8453: 97 ok, exit 0.
- No new fault found in the changed lines. Checked in particular: the menu's own Back on Discard is not taken for the
  person's Back (the `popping` test at `:107` still holds, and `settle()` waits on it at `:129`); the `pageshow` Back
  cannot fire while a question is open.

**New, not from the fix round (missed in the first pass; a Could):**

**C8. A double tap on the menu's red "Discard workout" lands its second tap on Home.** `discard-sheet.js:92`, with the
navigation at `workout.js:2573`. The first tap discards and Home opens; the second tap, 80 to 350 ms later, falls on
whatever Home has under the finger. Seen: at 375 × 812 under Reduce Motion it pressed "Start a new workout →" and opened a
new empty logger (three runs of three); at 320 × 568 it pressed a day in the calendar strip; without Reduce Motion a tap
80 ms later is swallowed by the leaving sheet, and at 200 and 350 ms it reached Home but met nothing there. Nothing is
lost (the workout was discarded as asked, an empty workout saves nothing), but the person meant to end up on Home.
`confirm()` had a system box between the taps and the page. The cure is not in F3's files: Home (or
`app-navigation.js`, for every page) ignoring taps for about 350 ms after it is shown by a navigation, as `start-flow.js`
and the first run already do for their own steps. For the lead to place: at the merge or in the final review.
