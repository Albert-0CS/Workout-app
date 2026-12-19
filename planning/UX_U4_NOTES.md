# UX U4 First run: builder notes (2026-12-19)

Branch `ux-first-run` from a173889 (U1 finished). Brief: vault note "UX Run Brief 2026-12-19", section U4.

## What was built
1. **The first run on Home** (`first-run.js`, `first-run.css`, called by `home.js`): your goal (Lose weight, Maintain, Gain,
   Just log), a program or "I'll just log", food targets or "Later", then the install hint as one line with Got it.
   Skip on the first step ends the steps at once; the second button on the other two, and Back. Nothing under it is blocked.
2. **Who sees it:** only someone with nothing saved. `hasSavedKeys` counts any of the app's localStorage keys that holds
   something, except the app's own notes (welcome, keep-asked, progress-view, rest-sound, weight-unit), so a key added
   later counts by itself. `hasSavedFood` counts the records of every store in the nutrition database, without creating or
   upgrading it. A read that throws, fails, is missing or takes over 1 second counts as data.
   Anyone with data keeps the short install card (title, three lines, Got it), as before.
3. **The targets setup** (`nutrition.js`, `target-steps.js`): one question a screen, with Back and Next in the row at the
   bottom, the count beside "From today", and Done at the top on every screen. Sex, birth year, height, weight, body fat,
   activity, goal, pace (no pace for Maintain). With targets saved it opens on a list of the saved answers (see Fix round). Next checks only that screen's answer. `readSetup`, `calculateTargets` and the
   record are unchanged (nutrition-data.js has no change).
4. `nutrition.html?targets=1` still opens the setup (Settings). The first run adds `&goal=lose|hold|gain` and, when a program
   was picked too, `&then=program`.

## Decisions
- **Nothing new is saved in localStorage, IndexedDB or the backup.** How far the steps got, the goal and "a program, please"
  are kept for the visit only, in sessionStorage (`workout-optimizer:first-run`), as Home's reload mark and the nutrition
  wins already are. Got it writes the welcome key that was already there. Someone who skips everything without Got it, saves
  nothing and opens the app another day sees the steps again (the old welcome also came back until Got it).
- **With a program and targets both picked, the targets open first and the program setup follows** when the sheet closes,
  saved or not. A program saved first would be saved data, and then the first run must never show again, so the targets
  question would be lost. Step 3 says "Your program comes next."
- **Just log is not asked about food targets** (two steps): nothing is asked that the app does not use.
- **The installed app gets the steps too when it is empty** (the old welcome never showed there): an iPhone gives the
  installed app storage of its own. It has no install line; the end of the steps writes the welcome key.
- **Home under the title waits unseen until the food database answers**, one second at most, and only with nothing in
  localStorage and Got it not pressed. So the card never pushes the page down after it is seen.
- **Change your targets keeps its one tap:** with answers saved, the list has Work it out.
- **Under 14:** typing your own opens right after the birth year, rather than after all the questions.
- A step that is open when something is saved in another tab, restored, or on coming Back goes away. Water added on the same
  page while a step shows does not remove it at once (the page would jump under the finger); the next visit to Home does.
- Privacy line kept word for word on step 1. "It works with no signal" is only on the install card now; the install line
  keeps the warning that a browser tab can lose your data (the reviewer's words, C7).

## Checks
- `node tools/verify-project.cjs`: PASS, with the new `tools/test-first-run.cjs` (9 tests: each kind of data alone, reads that
  fail, are slow or never answer, the steps, the visit note, the setup's screens, and four records made by a173889's code
  in `tools/fixtures/targets-before-u4.json` compared with the same answers given screen by screen).
- Browser checks, own copy, port 8414, one at a time: PASS ux-first-run (new; serve with OLD_ROOT = an extract of a173889: it
  fills in the old and the new setup and compares what each saved), s-nutrition (with its sub-checks, OLD_ROOT = 2dcf8ed),
  s-diet-styles, s-progress, h-home-previews, ux-structure, s-home, s-start, s-a11y.
- Two runs stalled while several browsers were open on this Mac (ux-first-run once, s-nutrition once, at a page opening in its
  Progress part). Both passed when run again alone; the cause was not found.
- Check files changed: new `ux-first-run.cjs` and `setup-steps.cjs` (takes a check to the setup screen it means); edited
  `s-nutrition.cjs`, `s-diet-styles.cjs`, `s-progress.cjs`, `h-home-previews.cjs`, `ux-structure.cjs`.
- Screenshots of every step at 375 and 320: `browser-checks-ux-first-run/ux-u4-shots/`.

## Fix round (planning/UX_U4_REVIEW.md, the lead's rulings)
- **M1** Done asks "Leave without saving? Your answers will be lost." once anything was answered: `nutrition.js:2413` (the
  text), `:1068` (it sits on the leave button), `:881` `leaveSheet()`. Escape (`:892`), a tap outside and U3a's drag use
  the same function. Escape is taken at the key: Chrome only lets a page refuse the first one, so a second Escape used to
  close the sheet and lose the answers (seen in the check; food forms gain from it too). Android's Back gesture pressed
  twice can still close it.
- **M2** Enter goes to the next field of the screen, and on from the last: `nutrition.js:2410`.
- **S1** Skip ends the steps: `first-run.js:174`.
- **S2** The second Work it out is gone with the per-screen button: `nutrition.js:2400`.
- **S3** The list: `nutrition.js:2254` (when), `:2320` (rows), `:2370` (a row opens), `:2390` (Back), `first-run.css:24`.
  Back on a screen opened from the list drops what was changed there; "Keep answer" keeps it. An answer with something to
  fix says "Needs an answer". Quick taps: `nutrition.js:912`, `:919` (Back again at once counts; Next is held, see F2), and Home's Back at `first-run.js:132`.
- **S4** Home: "Step 2 of 3" is in the heading, `first-run.js:172`. Sheet: "Question 2 of 8" is a status, `nutrition.js:2315`.
- **S5** Focus goes to the pick: `nutrition.js:2426`.
- **C1** `first-run.js:189`. **C2** `nutrition.js:2218`, `:2219`, `:424`; the stored value is still `hold`. **C4**
  `nutrition.js:2300` (it shares Home's reload mark, so there is no new key). **C5** `first-run.css:12`. **C7** `first-run.js:206`.
- Left for the later list: **C3** (a pick moving on by itself) and **C6** (a step showing for a moment after Back).
- Check files changed: `ux-first-run.cjs` (cases for M1, M2, S1, S3 and the rest), `setup-steps.cjs` (the list),
  `s-nutrition.cjs`, `s-progress.cjs` (words; the two frames race a 500 ms timer), `cdp.cjs` (a call with no answer in 60 s
  fails and names itself).

- Run after the fixes: `verify-project.cjs` PASS; ux-first-run (247 checks), s-nutrition with its sub-checks (a tap on Done
  with answers given now expects the question), s-diet-styles, s-progress, h-home-previews, ux-structure, n-food-edit,
  s-a11y and s-home PASS. New pictures in `ux-u4-shots/`: the list, a screen opened from it, and the question.

After the fix check:
- **F1** Keep editing gives focus back to what had it before the question, for Escape, a tap outside and Done; if that is
  gone, to the screen's first control: `nutrition.js:1076`, `:879` (what had focus as a press began).
- **F2** Only Back is free of the guard, so a double tap on Next stops at body fat: `nutrition.js:915`.
- Both have cases in `ux-first-run.cjs`, at 375 and 320. F3 and F4 were not asked for and are left.

### For U3a: how closeSheet should use the question
`leaveSheet()` in `nutrition.js` (also `foodTab.leaveSheet`) is the one way out that nothing was pressed for. It returns
true when the sheet closed and false when it stays (it asked, or said how to leave). So the drag down calls `leaveSheet()`
and springs back on false. Put `closeSheet` in place of the `sheet.close()` calls **inside** `leaveSheet` and `top()`'s
`leave`; do not call `closeSheet` straight from the drag, the backdrop or Escape, or the question is skipped.

## Needs at merge
- `nutrition-data.js:1395` still says "You can hold or gain." (not this branch's file). The setup shows its own "maintain or
  gain" in its place, so nobody sees it; change it there when that file is open. "your weight should hold steady" and "to
  hold your weight" are sentences about the weight, not the goal's name, and were left.
- `nutrition.html`, `index.html`: a stylesheet line and a script line each, beside lines U3a may add.
  `service-worker.js`: `first-run.js`, `first-run.css`, `target-steps.js` in the list; restamp.
- U3a: any check that opens the targets setup and types in it must go to the screen first (`setup-steps.cjs`). Typing sets
  `dirty` as before, and Back keeps it. The first run's program setup follows the sheet's `close` event, so `closeSheet` must
  still end in `close()`.
- U3b: `.home-welcome` and the buttons in `first-run.css` use the tokens as they were in U1.

## Not done, not tested
- On a real iPhone: the keyboard coming up as Next moves to a field, the installed app's own empty storage, VoiceOver.
- The installed app was tested through `navigator.standalone`, not a real install. No check of the update from an older
  version with `phone-update.cjs`; `e-ai-coach.cjs` and the backup checks were not run.
- Two Back gestures in a row on Android with answers given (see M1).
