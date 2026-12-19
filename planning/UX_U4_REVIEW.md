# UX U4 First run: review (2026-12-19)

Reviewer: Fable. Worktree `ux-first-run`, base a173889. No app file was edited; only this file was written.

**Verdict:** the who-sees-it rule is sound and the saved record is unchanged. Two things must be fixed before the merge,
both in the targets setup: Done throws away the answers without asking, and the keyboard's Next key skips the inches.

## Must

**M1. Done at the top throws every answer away without a question.** `nutrition.js:2339` (`top(…, null, 'From today')`),
`nutrition.js:1036` (`leave`).
Seen in the browser: seven screens answered, one tap on Done, the sheet closed, no question, no message. From the first
run with a program picked it then also opens the program setup (`nutrition.js:183`).
The one-screen form did the same, but there Done stood over a form whose button was at the bottom. Now it is on eight
screens, top right, where an iPhone puts the button that confirms. Escape and a tap outside already refuse
(`nutrition.js:875-886`).
Fix: pass `{ ask: true }` to `top()` in the setup, so Done with answers given asks first (`dirty` is already true once
`draft.touched` is). Give `askLeave` its text as a parameter (`nutrition.js:1051` says "this food"); here: "Leave without
saving? Your answers will be lost." U3a's drag-down needs this same question for the setup.

**M2. The keyboard's Next key in the feet field skips the inches, and a wrong height is saved.** `nutrition.js:2338`,
with `enterkeyhint: 'next'` at `nutrition.js:2269`.
Seen in the browser (lb): type 5 in feet, press Enter, the weight screen opens with inches blank. Blank inches pass
(`nutrition-data.js` readSetup), so 5 ft 11 in is saved as 5 ft 0 in: 175 kcal a day or more too low, and the result
does not show the height. An iPhone's number pad has no such key; an Android number pad and a real keyboard do. New in U4: the
base had no Enter handler here.
Fix: on Enter, focus the next input of the screen when there is one; go on only from the last one.
Add this case to `ux-first-run.cjs` (its Enter check uses the weight screen only).

## Should

**S1. Skip does not skip.** `first-run.js:170`. Skip on step 1 only passes the goal question. Leaving the card takes four
taps (Skip, I'll just log, Later, Got it); the old welcome took one. Fix: Skip ends the steps: `() => finish(false)` with
the goal cleared, which shows the install line (or nothing in the installed app).

**S2. Two "Work it out" buttons.** `nutrition.js:2342` decides the extra button once, when the screen is drawn;
`nutrition.js:2332` changes the row when Hold is picked. Seen: Change targets, goal screen, pick Hold: Back, Work it out,
Work it out. Fix: make the extra button once and set its `hidden` in `update()` from `draft.ready && !last`.

**S3. Changing one answer is slower than before.** With targets saved, "Work it out" on screen 1 keeps the one tap only when
nothing changes. A new weight is 3 × Next first (before: tap the field); goal or pace is 6 × Next. Fast taps are also
dropped: three Next taps 200 ms apart moved two screens, because every screen change starts the 350 ms guard
(`nutrition.js:894-899`, called from `show()`).
Fix, smallest: when `draft.ready`, open on the weight screen (`draft.step = 'weight'` in `setupDraft`, `nutrition.js:2224`);
the app's own "Work it out again" (`nutrition.js:441`) is about weight. Better: a short list of the saved answers, each row
opening its screen. Owner's choice below.

**S4. Progress is not spoken.** On Home the count is a paragraph before the heading and focus goes to the heading
(`first-run.js:168-169`, `:145`); in the sheet it sits under the title and focus goes to the field (`nutrition.js:2340`,
`:2351`). VoiceOver says neither. "2 of 8" also has no noun.
Fix: Home: put the count inside the `h2` as a block `span` ("Step 2 of 3"). Sheet: `role="status"` on
`[data-setup-count]` with "Question 2 of 8" (the word may be visually hidden).

**S5. Coming back to a choice, focus goes to the first option, not the picked one.** `nutrition.js:2351`: a selector list
gives the first match in page order. Seen: activity "Lightly active" picked, Back, focus on "Mostly sitting".
Fix: `box.querySelector('input') ?? box.querySelector('[data-choice] [aria-pressed="true"]') ?? box.querySelector('[data-choice] button')`.

## Could

- **C1. The visit note is never cleared.** `first-run.js:126`. After Got it, sessionStorage still holds
  `{"step":"targets","goal":"lose","program":true,"done":true}` for as long as the tab lives (weeks on an iPhone). It is in
  no backup and is never sent. Fix: `sessionStorage.removeItem(visitKey)` in Got it (`:201`) and at the installed end
  (`:188`), only when `dismissed()` then reads true.
- **C2. Two words for one thing.** Home says "Maintain" (`first-run.js:84`), the setup says "Hold" (`nutrition.js:2189`).
  The setup says "Next", the program setup "Continue". Pick one each.
- **C3. No screen moves on by itself.** The four choice screens need a pick and then Next: four more taps than needed.
  Moving on at the pick (first pass only) would make it quicker. The program setup does not do it either, so this is the
  owner's call.
- **C4. A missing `target-steps.js` reloads on every tap.** `nutrition.js:2265`. Seen: no sheet, no message, one reload a
  tap; never a loop (the address is cleaned first). Fix: once a visit, as `home.js:139-143`, then a message.
- **C5. 1280 wide:** each goal button is 519 px. Cap `.first-run-choices` (`first-run.css:12`) at about 28rem.
- **C6. After Back from another page**, a step can show for a moment before the check answers (`first-run.js:220-224`).
- **C7. The install line** starts with an order and gives the reason last. "A browser tab can lose your data if left
  unopened. Add the app to your Home Screen: in Safari, tap Share, then Add to Home Screen." reads better.

## The stalls: no hang found in the app's code

- Every wait U4 added ends: the food database read gives up after 1 s (`first-run.js:45`); Home is shown again in a
  `finally` (`first-run.js:234`); the setup's screens wait on nothing. With the database never answering, Home came back
  after 1,021 ms with the install card.
- The likely cause is in the checks. `s-nutrition.cjs:46, 1335, 1469` and `s-progress.cjs:44` wait for two animation frames
  with no time limit, and `cdp.cjs`'s `send` has none either. A headless browser draws no frames while the display sleeps,
  so a tap waits until the lid opens. This fits "stalled at a page opening, passed when run again". Not proven: I could
  not reproduce it.
- `ux-first-run.cjs` has no such wait. Its `inDb` helper (`:61`) never answers if its own code throws. Alone here it passed:
  174 checks.
- Fix for the lead: race the two frames with a 500 ms timer, and give `send` a 60 s limit that names the call.

## Decisions worth the owner's attention

1. **Skip:** should it leave the whole first run (S1)? I recommend yes.
2. **Changing targets:** open on the weight, or a list of answers, or leave it (S3).
3. **Done with answers given asks first** (M1): the question's words are new text.
4. **The goal is asked, then forgotten** if you answer Later: nothing may be saved, so the setup starts on Lose next time.
5. **Targets first, then the program**, and leaving the targets without saving still opens the program setup. The
   "Targets saved" message is never seen on that path.
6. **The installed app** gets the steps when empty, and writes the welcome key at their end without a Got it.
7. **The install line's words** (C7). After this visit, a person with data sees the three-line install card again until
   Got it: the line is shorter than the card it comes before.
8. **Maintain or Hold** (C2).

## What was checked

- `node tools/verify-project.cjs`: PASS. `ux-first-run.cjs` alone on port 8418 with OLD_ROOT = a173889: PASS, 174 checks.
- Who sees it, read in the code and run: any app key in localStorage counts except the app's five own notes; every store of
  the food database is counted, nothing is created (version 1 has no upgrade step for an empty database, so the cancel at
  `first-run.js:50` matters, and it is the pattern `readHistoryLog` already uses). A read that throws, fails, is missing or
  slow counts as data. With localStorage unreadable the card never shows. The backup reads named localStorage keys only.
- Skipping all: only `workout-optimizer:welcome` is written, by Got it.
- Home at 320, 375, 430 and 1280: no sideways scroll, every button 44 px high, card 233 px (214 at 1280), shown 33 to 79 ms
  after the page starts, no shift. Grey text on the card 5.84:1. Reduced motion: no animation.
- Setup: under 14 goes to typing your own at the birth year and Back keeps the year; body fat 61 holds at its screen; Lose
  is struck out at 12 % for a woman and Next keeps the earlier pick; a bad weight holds with its message and the text kept;
  Escape and a tap outside keep the sheet; 320 x 300 (keyboard up): field, message and buttons all in view.
- The 350 ms guard drops a tap 220 ms after a step changes, by design.

## Not tested

A real iPhone: the keyboard rising as Next moves to a field, VoiceOver's own speech, the installed app. Android's Next key
(M2) was tested as the Enter key in Chrome.

## Fix check (2026-12-19, the changed lines only)

**Verdict: ready.** M1, M2, S1 to S5, C1, C2, C4, C5 and C7 are fixed and nothing they touch is broken. Two small
Shoulds are left; neither loses anything, and neither needs another check.

Run here: `verify-project.cjs` PASS; `ux-first-run.cjs` PASS, 247 checks; my own run on port 8418 at 375 (results below).

### What holds
- **The list of saved answers.** Opening it saves nothing and works nothing out: the stored targets and answers were byte
  for byte the same after opening, and after Done (no question, focus back on the opener). Weight 82 to 84 with Keep answer:
  the list shows 84, nothing is saved until Save, then the record has 84 kg and new calories. Weight to 95 with Back: the
  list still shows 84, Done asks nothing, and a Save after it stores 84. Back restores the whole draft
  (`nutrition.js:2361`, `:2381`), so "touched" goes back too.
- **Maintain.** Shown on Home, on the goal screen and in the list; the saved record has `goal: "hold"`, pace 0; the list has
  no Pace row. `nutrition-data.js` has no change.
- **leaveSheet and Escape.** With a change kept: Escape twice, a tap outside twice and Done twice each leave one question
  and the sheet open; Discard closes it and nothing is saved. A food form: Escape three times keeps the typing and the
  sheet (the message, no question); Back asks once; Escape and a tap outside while asked put focus on Keep editing; Keep
  editing returns focus to Back with the text kept; Escape with nothing typed still closes and focus returns to Add food.
- **Enter in feet** goes to inches, Enter in inches goes on; saved height 180.34 cm for 5 ft 11 in.
- **Low body fat with Lose, from the list:** Goal says "Needs an answer", Work it out opens the goal with the sentence.
  Under 14 from the list goes to typing your own, and Back returns.
- **Home.** Skip goes straight to the line; Back three times at one spot goes two steps and the third (on Skip) is held;
  the heading reads "Welcome · Step 1 of 3 / What's your goal?"; Got it removes the visit note; choices are 448 px at 1280.

### Should (small)
- **F1. Keep editing does not always give focus back.** `nutrition.js:882` hands `askLeave` whatever has focus. After a
  pick (the choice is redrawn, so focus is on the page) and Escape, Keep editing leaves focus on the page; after a tap
  outside it lands on the sheet itself. Fix at `nutrition.js:1068`:
  `(from?.isConnected && body.contains(from) ? from : body.querySelector('[data-sheet-leave]'))?.focus()`.
- **F2. A double tap on Next can pass the body fat question unseen.** `nutrition.js:911` lets quick Next taps all count.
  Seen: two taps 150 ms apart on the weight's Next landed on Activity. The list now covers the case this was for, so take
  `[data-setup-next]` out of that list and keep Back. (A double tap on the goal's Next is still held: the second lands on
  Work it out.)

### Could
- **F3.** `nutrition.js:2291` sets Home's reload mark and never clears it; `home.js:146` clears it only on a good Home load.
  Remove it in `showTargetSetup` once `targetSteps` is there.
- **F4.** Opened by Work it out, the goal screen shows the low body fat sentence twice (the message and the note,
  `nutrition.js:2349-2352`). The one-screen form did the same.

### Not checked
Android's Back gesture twice (the builder's note), a real iPhone, and the other checks the builder ran (s-nutrition,
n-food-edit, s-a11y): not run again here.
