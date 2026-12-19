# UX U2 Words: review (2026-12-19)

Reviewer: Fable, read-only. Worktree `ux-words`, base a173889, with the notes' merge patch already applied by the lead
(`history.html`, `muscle-stimulus.js`, `weekly-sets.js`, two tests). Nothing but this file was edited.

Verdict: good work, close to done. One Must (a storage warning lost the line it points to), four Shoulds. The words
are plain and shorter everywhere, and nothing was dropped that is not still said in sight or one tap away, with the
exceptions listed below. No coach-ai file and no AI Coach consent wording changed.

## Must

**M1. The photo storage warning now says "That is a lot" about nothing.** `nutrition-photos.js:548`.
Above 200 MB the card shows `photoWarnText`: "That is a lot for a browser to keep. Export your photos and keep the file,
then delete old ones you no longer need here. Import can bring them back." "That" was the line just above it,
"Photos: 212 MB on this phone.", which U2 moved under How this works (`:507`). The warning now follows
"12 photos not exported yet." or the only-copy line, so it reads as if 12 photos were a lot. This is a data-loss
warning whose meaning changed, and it is not in the notes' Decisions. Read from the code, not run (it needs 200 MB of
photos). The warning's words are in `nutrition-data.js`, which U2 does not own, so keep the size beside it:

- `:548` replace with
  `const bytes = D.photoBytes(state.photos);`
  `if (D.photoWarn(bytes)) parts.push(h('p', { class: 'note', 'data-photos-storage': true, text: D.photoStorageText(bytes) }), h('p', { class: 'note is-warning', 'data-photos-warn': true, text: D.photoWarnText }));`
- `:507` show the size under How only when there is no warning:
  `state.photos.length && !D.photoWarn(D.photoBytes(state.photos)) ? h('p', { ... }) : null`

## Should

**S1. The backup card contradicts its own How this works when the browser keeps the data.** `home-data.js:335` and `:249`.
Run with storage marked as kept: the card says "saved only in this browser, which can clear them, for example when
space runs low", and under How: "Your browser has agreed to keep your data when space runs low." One says it can
happen, the other that it will not. Before U2 the card only said "a browser can clear them". Replacement for `:335`:

> Your workouts and nutrition log are saved only in this browser, which can clear them. Keep a backup somewhere safe.

The reason (low space) stays in the state line under How. Then `ux-words.cjs:51` needs the new words. See Decision 2
below for the other way to do it.

**S2. Program's "How this works" closes itself in step 3 of a new program.** `program-setup.js:295`.
The notes say it stays open when its card is drawn again. Run at 375 px: in the Coach section of the program list it
does; in "A few quick questions" it closes when you answer the coach question it sits under, and on any other answer
on that step (each one draws the step again). Replacement, the same way `setsOpen` does it at `:867`:

`el('details', { class: 'program-sets-details', 'data-coach-how': '', open: state.coachHowOpen === true, ontoggle: event => { state.coachHowOpen = event.target.open; } }, ...`

(`coachHowOpen` is a field of the page's in-memory `state`; nothing is saved.) Add it to `ux-words.cjs`: open it in
step 3, tap `[data-key="coach-off"]`, expect it still open.

**S3. The coach's limit lost "only".** `program-setup.js:296`, Decision 10.
Before: "By itself, the coach can only change a target in three ways". After: "By itself it makes three changes",
which reads as a count of what it does, not a limit on what it may do. Replacement:

> By itself it can change a target in only three ways: one step lighter, one more rep at the same weight, or one step heavier early when every set was easy. Each change has a button to use the rule's target instead.

**S4. "Restoring only adds what is missing" is not true with the box ticked right under it.** `home-data.js:212`, Decision 4.
The same block offers "Also use its program, and its unit (kg)", which changes the program in use and the unit.
The old words had no "only". Replacement:

> Restoring adds what is missing here. Nothing here is deleted.

## Could

- **C1. Measurement sheet, `nutrition-progress.js:553`.** "A second one on the same day replaces the first." has nothing
  for "one" to point at. Replacement: "A second measurement on the same day replaces the first."
- **C2. Body fat goal, `nutrition-progress.js:386`.** The weight goal's wait line went under How; the body fat goal's
  ("A date shows once there is enough data for a weekly change.") is still on the card, which keeps three lines.
  Push it to `inside` as the weight goal does.
- **C3. Body fat, empty, `nutrition-progress.js:325`.** "It also fills your targets setup" is reachable only after the
  first reading (How is drawn only with a reading). Fine to leave; or keep it: "Log your body fat to see your lean and
  fat mass. It also fills your targets setup."
- **C4. Size line, `home-data.js:323`.** "Your workouts use 12 KB of about 5 MB." no longer says what the 5 MB is. It is
  under How now, so there is room: "Your workouts use 12 KB of the roughly 5 MB a browser allows."
- **C5. What a backup holds, `home-data.js:332`.** Measurements and body fat are in the file but not in the list:
  "A backup is one file with your workouts, weigh-ins, measurements, programs and nutrition log."
- **C6. Program's coach line, `program-setup.js:294`.** "It can nudge a target, says why, and asks" trips. Replacement:
  "It can nudge a target and says why. It asks before bigger changes. Nothing is sent anywhere, unless you turn on the
  AI coach."
- **C7. Rep range hint, `program-setup.js:501`.** "You can change one in the next step." Replacement: "You can change it
  for one exercise in the next step." (the old words; five words longer, no doubt about "one").
- **C8. Six controls with the same VoiceOver name.** Progress has five "How this works" (Goal weight, Body fat, Body fat
  goal, Photos, and the muscle list), each a native summary read as "How this works, collapsed". Each sits under its
  own heading, so in reading order it is clear; in the rotor's list they cannot be told apart. If wanted, in
  `how()` (`nutrition-progress.js:85`): `'aria-label': 'How this works: Goal weight'` and so on (the visible words stay
  first). Not tested with VoiceOver.
- **C9. Paragraphs inside How run together** on Settings and Program (no space between them; shots
  `probe-settings-kept.png`, `probe-program-coach-open.png`). CSS, so for U3b with the chevron the notes already list.
- **C10. Focus on a redraw.** With the summary focused, a redraw of the Body cards (the page coming back into view) or of
  the backup card (after Download) leaves focus on the page. The other buttons in those cards did the same before U2,
  so this is not new. Photos' summary has a `data-focus` name, as that card's other controls do.
- **C11. Weight card.** Still three lines; the long 28-day wait text is `nutrition-data.js`'s (the notes say so). Worth
  one line plus How in a later step.

## The 11 Decisions, one by one

| # | Warning | Same meaning? |
| --- | --- | --- |
| 1 | Backup card | Risk and action both in sight. "Now and then" is gone; the reminder line covers it when a backup is due. But see S1: the new "for example when space runs low" is wrong where the browser keeps the data. |
| 2 | Storage line | "Kept" line: same meaning, plainer. "May clear" and "doesn't say": same words, now one tap away. Acceptable only because the card states the risk in sight; see Decision 2 for the owner. |
| 3 | Photos and the backup | Same. |
| 4 | Restore question | Photos line: same. "Restoring only adds": see S4. |
| 5 | Settings' Photos row | Same, and clearer ("Export them" names the action). The row's name gives "Not in the backup file" its subject, also for VoiceOver (one link, read as one). |
| 6 | Only copy | Same. |
| 7 | Photo export | "Not in the backup file" and "somewhere other than this phone" in sight. "Keep the ZIP file as it is, so Import can read it" is one tap away and now gives the reason. Import answers a file it cannot read with its own message ("not a photo export from this app, or it is not complete"). OK. |
| 8 | Goal guard | Same. Shown only with body fat logged, so the dropped opening clause said nothing. |
| 9 | Second reading the same day | Same, and clearer. Measurements: C1. |
| 10 | Program's Coach | "Nothing is sent anywhere, unless you turn on the AI coach." word for word, in sight. "Says why" and "asks before bigger changes" in sight. The limit of three: S3. |
| 11 | About | Same; Settings does hold the backup and the coach switch. The AI Coach list (key, what is sent) is untouched. |

Not in the Decisions and should have been: M1 (the photo storage warning).

## The figure's legend
The figure and its legend are drawn on one page only, Progress, Workout (`history.html`; `muscle-stimulus.js` is loaded
nowhere else, and `renderLegend` has one caller). So there is no place where the legend shows without the rule: the
quarter-set rule is under the muscle list on the same screen, in "How this works", shown whenever a muscle was trained
(`progress-muscles.js:125`). Run at 375 and 320: summary 44 px, opens, stays open when the period is stepped. The
figure's spoken description still says "Darker color means more training", the legend "Darker means more training":
harmless.

## The display code behind the disclosures
- State on a redraw: kept on Progress, Body (all four, also after a sheet opens and closes), on the backup card (after
  Download) and in Program's list. Not in Program's step 3 (S2).
- 44 px: every summary is 44 px high: Body's four at 320, 375, 430 and 1280, Workout's at 320 and 375, Settings' and
  Program's at 375 (Settings also at 320 in `ux-words.cjs`). Full width on Progress. No sideways scroll.
- Keyboard: Tab reaches the summary, Enter opens it, focus stays, 2 px focus ring.
- No saved data: no storage key, store, field or calculation in the diff. `state.coachHowOpen` in S2 would be memory only.
- `history.html`: `data-week-note` moved from the `<p>` to the `<details>`; its one reader sets `hidden`, and
  `.nh-values[hidden]` hides it. Works.
- Goal card: one date on the card (measured pace, else planned pace), the other under How. Run in the waiting state;
  the others (a date, weigh-ins too old, past or at the goal) read from the code only, and look right.

## Decisions worth the owner's attention
1. **M1**: keep the photo size beside its warning (above 200 MB only).
2. **The "may clear" line.** Before U2, a phone whose browser has not agreed to keep the data showed "This device may
   clear your data if it runs low on space. Keep a backup." on the card. It is now one tap away. With S1 applied the
   card still says "which can clear them" and "Keep a backup". If you want the stronger line back in sight for those
   phones only (and the reassuring "kept" line under How), that is a small display change in `home-data.js`, not words.
3. **S3**: whether "only three ways" is a promise you want kept word for word. I think yes.
4. "Download a backup now and then" is gone from the card; the reminder does that job when one is due.
5. The Nutrition statistics note dropped "never counted as 0 kcal" for good (not under a How). "Averages count only
   the days you logged food." says it.

## What was run
Server on port 8416 (`serve-check.cjs`, APP_ROOT the worktree), one headless browser at a time, no real key or data.

Before any fix, on the builder's files with the merge patch applied:
- `node tools/verify-project.cjs`: PASS (exit 0).
- `ux-words.cjs`: PASS (375 and 320).
- The reviewer's own probe (in the scratchpad, not a check file): the backup card with storage kept and not kept, Program's
  coach in the list and in step 3, Progress Workout at 375 and 320, Progress Body at 320, 430 and 1280, keyboard on
  Settings. It is where S1, S2 and the 44 px, state and focus results come from.
- PASS, the first run with the merge patch applied: `stim-figure`, `s-builder-sets`, `s-history-nutrition`, `s-history`,
  `s-progress`, `s-coach`, `s-setup`.

While the lead's fixes were already going into the worktree (so these say the files then on disk pass, not the
reviewed ones):
- PASS: `s-data-safety`, `s-fat-goal`, `s-a11y`.
- `s-backup`: the first run froze when the Mac's lid closed and was stopped by the lead (its FAIL is that stop, not a
  finding). Run again alone at 15:25: PASS (79 s).

Not run: `s-photos` (needs OLD_ROOT), `s-nutrition`, `e-ai-coach`, `s-home`, `h-home-previews`, `ux-structure`,
`s-backup-reminder`. Not tested: a phone, VoiceOver, the photo warning above 200 MB (M1 is read from the code), the
restore question with a real file (S4 is read from the code), Settings and Program at 430 and 1280.
The fixes themselves were not reviewed here.

## Fix check (2026-12-19, changed lines only)

**Verdict: ready.** Every fix does what its finding asked, on screen. One small wording note (F1), not a blocker.

Checked on the fixed files (stamp 550dee6214), port 8416, one browser at a time, 375 px and 320 px where it says so.

| Finding | Result |
| --- | --- |
| M1, photo warning | With the limit faked: "Photos: ... on this phone." stands directly above "That is a lot for a browser to keep ...", once on the card and not also under How. Under the limit the size is under How. 375 and 320, no sideways scroll. |
| S1, backup card, kept | In sight: "saved only in this browser, which can clear them. Keep a backup somewhere safe." Under How: "Your browser has agreed to keep your data when space runs low. A backup is still your only other copy." No contradiction: the low-space example is gone from the card. |
| S1, may clear (a workout saved) | In sight: "saved only in this browser. Keep a backup somewhere safe." then "This device may clear your data if it runs low on space. Keep a backup." The risk is said once, in sight; nothing about it under How. See F1. |
| S1, may clear or doesn't say, nothing saved yet | The state line is not shown (as before U2); the card says "which can clear them". |
| S1, doesn't say (a workout saved) | In sight: "which can clear them. Keep a backup somewhere safe." Under How: "This browser doesn't say whether it keeps your data. Keep a backup." Consistent. |
| All three, drawn again (Download) | Same words in the same places, one state line, How stays open. Fits at 320. |
| S2, Program step 3 | Open, then On-device coach, Off and an effort answer: stays open each time, focus on the control tapped. Closed by hand it stays closed. Summary 44 px. |
| S3, the limit | "By itself it can change a target in only three ways: ... Each change has a button to use the rule's target instead." |
| S4, restore question | With a program in the file: "Restoring adds what is missing here. Nothing here is deleted." above the "Also use its program ... and its unit (lb). Your program now ... is kept under Programs." box. Ticked and restored: the file's program is in use, the one before is under Programs, the app says so. With no program in the file: the same line, no box. True both ways. |
| C1 | "A second measurement on the same day replaces the first." |
| C2 | Body fat goal: two lines in sight; "A date shows once ..." under How. The lines that say what to do stay in sight (read from the code). |
| C4, C5 | "of the roughly 5 MB a browser allows"; "workouts, weigh-ins, measurements, programs and nutrition log". |
| C6, C7 | "It can nudge a target and says why. It asks before bigger changes. Nothing is sent anywhere, unless you turn on the AI coach."; "You can change it for one exercise in the next step." |
| C8 | Spoken names: "How this works: Goal weight", "... Body fat", "... Body fat goal", "... Photos", "... Muscles trained". The visible words come first in each. Not heard in VoiceOver. |
| "maintain or gain" | `nutrition-data.js:1395` and its test changed together; `verify-project` passes. In this branch alone the setup's choice is still named "Hold" and `nutrition.js:417` and `:2270` still say "hold or gain"; U4 (`ux-first-run`) already names it "Maintain" and says "maintain or gain" in both, so the words agree once U4 is merged. |

**F1 (Could).** `home-data.js:248`, the "may clear" answer: two lines in a row end in the same advice ("Keep a backup somewhere safe." then "Keep a backup."). To say it once, the card without the risk can be just
"Your workouts and nutrition log are saved only in this browser." (`cardWords(false)`), leaving "This device may clear your data if it runs low on space. Keep a backup." as written. Then `ux-words.cjs` and `s-data-safety.cjs` need the shorter line if they read it.

Two notes, no change asked:
- The card is drawn with "which can clear them" and loses it a moment later when the browser's answer arrives (may clear only). Whether that shows as a flash was not looked at; the words were read a second after loading.
- C2 picks the line to move by its first words (`/^A date shows/`, `nutrition-progress.js:387`). If that sentence in `nutrition-data.js` is ever reworded, it goes back on the card: harmless, but worth knowing.

Run in this check: the reviewer's second probe (the rows above); `ux-structure.cjs` PASS (344 s), `s-home.cjs` PASS (175 s), `s-backup-reminder.cjs` PASS (28 s); `verify-project.cjs` PASS.
Not run here: `h-home-previews`, `s-history`, the other checks the fix round lists as passing. Not tested: a phone, VoiceOver, 200 MB of real photos (the limit was faked), a restore while a workout is unfinished.
