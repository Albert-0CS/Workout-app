# Logger coach (track D2) review 1: experience, design and accessibility

Reviewer 1 of 2. Reviewed: the uncommitted work in `C:\Claude\.worktrees\logger-coach` against `main` at c262570 (`workout.html`, `workout.js`, `workout.css`, `logger-extras.js`, new `workout-sheets.js`, `workout-summary.js`, `workout-why.js`, `tools/test-logger-coach.cjs`). Started 2026-12-09, finished 2026-12-13; the files did not change in between. No app file was edited. This file is the only thing written to the project.

**Verdict: good work, not ready to merge as it is. Three Musts, all in the share picture, all small.** Why this target is clear and earns its place. The main logging flow has no regression.

## How it was tested

Served on port 8319, headless Edge, touch emulation, real touch taps with nothing focused first (as an iPhone taps), at 375 x 812 and 320 x 568.

- A program day with three earlier sessions and seven exercises: mixed weights and a new best (bench), bodyweight (pull-ups), an assisted exercise from old data, two long names, a set under range, a top-of-range step up. Every Why sheet read, a Done pop-up edit, the footer, the summary, Next time, the share picture saved and opened.
- A kg user in an empty workout (squat, push-up, dip) at 320 px, and a saved 12-exercise kg workout with a long name and no clock.
- A first-time exercise, the tone with a stand-in for Web Audio that counts calls, a reload in the middle of a rest, reduced motion, the keyboard focus ring, the accessibility tree of both new dialogs, contrast and sizes of the new text, the footer at 320, 360, 375, 390 and 393 px.
- The project's own checks against this worktree: `d2-logger-coach`, `s-logger-redesign`, `s-logger-extras`, `s-logger`, `s-logger2`, `s-edit`, `s-required`, `s-coach`, `s-start`, `s-review` all pass (`s-edit` failed once on a timing wait and passed twice after; it also passes on `main`). `s-a11y` passes every logger state (question, rating, timer, picker, pop-ups, ⋯ menu, confirm, summary, editor) and then stops at the profile page's 14 px selects in `history.css`, which is D1's file. `node tools/test-logger-coach.cjs` (44 tests) and `node tools/verify-project.cjs` pass.
- Not verifiable headless: the tone on a real iPhone, the share sheet, Save image inside the installed app, VoiceOver speech.

Scripts, logs and screenshots: `C:\Users\alber\AppData\Local\Temp\claude\228ea1fcc1fcb7ea\cf83df4a-635d-45f0-87be-4ad925d334d8\scratchpad\review-d2a\` (`r1-main.cjs`, `r2-extras.cjs`, `r3-footer.cjs`, their `.txt` logs, `r1-share-card-375.png`, `r2-share-card-kg-12.png`, `r2-share-card-first.png`).

## What passed

- **Why this target.** Opens as a modal named "Why this target", focus on its title, the button named "Why this target? Flat Bench Press" with `aria-haspopup`, 44 px tall, 2 px teal ring from the keyboard. Focus returns to the button after ✕, Close and Escape, each opened by a touch tap that focused nothing. No animation under reduced motion. Readable at 320 px with a long name. The words are right for every rule I produced: add a rep (set by set, including "same as last time, as you had no reps left"), top of range ("One step heavier (+5 lb)"), a set under range ("to win those reps back"), bodyweight ("Bodyweight × 11, 10, 9"), first time.
- **The fixed Done line.** "Done · 150 lb × 10 · 135 lb × 9, 8", and it follows an edit made in the pop-up ("135 lb × 10, 8"). Focus lands on "Edit set 2" after Save and on the box's button after close; the row being typed in the open exercise kept its numbers.
- **16 px fields.** The picker's search, the pop-up's weight, unit, reps and note are all 16 px.
- **The footer.** One row, 61 px tall, at every width tried. The button's accessible name is "+ Add exercise" at every width.
- **The switch.** "Sound when rest ends", `aria-pressed`, 44 x 44, says "Sound off." and "Sound on. A short tone plays when your rest is over.", remembered under its own key. The timer keeps four 44 px buttons on one line at 320 px.
- **The tone's plumbing.** Nothing is created before a tap. The first tick creates and wakes the audio; two notes play when the rest ends; "Rest over." is spoken once.
- **Share card dialog.** Modal, named "Share your workout", the picture described in words (title, date, numbers, each new best), the status line is a live region, focus returns to Share workout. No sideways scroll at 320 px. No animation under reduced motion.
- **P16 lines.** "+15 lb on your top set since last time", "+2 reps ...", "−5 kg ...", "Same top set as last time": plain, neutral when down, 7.7:1 contrast, right in kg.
- **Main flow.** Tick, rating, rest timer, Finish exercise banner ("Flat Bench Press done. Next: Pull-Ups"), new best chip, Done pop-up edit, Finish workout: unchanged and working. The saved workout keeps its shape.

## Must

**M1. The share picture miscounts the exercises it leaves out, or says nothing.** `workout-summary.js:110`-`133`, with `workout-why.js:196` and `206`.
- Scenario: seven exercises with new bests. The picture draws four and says "and 1 more"; three are missing. Twelve exercises with one best: five are drawn and there is no "and more" line at all; seven are missing.
- Cause: `shareCard` cuts the list at six and counts from that, but `paint` stops earlier when the new-bests box takes room, and its "and more" test (`y + 40 <= room + 40`) fails once the rows reach the foot.
- Fix: give `paint` every row, keep room for the last line before the loop, count the rows actually drawn and write "and N more" from the total minus that count. Add a unit test for 7 with bests and 12 without.

**M2. The new-bests box cuts into its last line.** `workout-summary.js:92` and `102`.
- Scenario: any workout with a new best. The box is `64 + rows * 52` tall and the last baseline sits 12 px above the border, so the tails of "p", "y" and "g" in 34 px text touch the 3 px coral line ("Pull-Ups Bodyweight × 11", "Push-Up 65 kg × 12" in both saved pictures).
- Fix: `84 + rows * 52`. When there are more than two bests, add "and N more" inside the box (today "4 new bests" lists two and stops).

**M3. A kg user's picture says pounds.** `workout-why.js:203`.
- Scenario: a kg user opens Share workout on a workout with no usable clock (an older workout from the summary link). The third number reads "57,656 lb lifted"; every set below it is in kg.
- Fix: pass the user's unit to `shareCard` and convert, as the Done pop-up already does (`workout-sheets.js:79`). Test it in kg.

## Should

**S1. Make the tone safe for people who train with music, before it ships on.** `logger-extras.js:104`-`110`.
- Scenario: music is playing from another app; the first tick creates an audio context. If Safari treats that as playback, the music pauses or dips for every user on their first set. I believe Web Audio alone mixes with other apps and obeys the ringer switch, but I could not prove it headless.
- Fix: in `unlock()`, before the context is made, `if (navigator.audioSession) navigator.audioSession.type = 'ambient'` inside the existing try. That asks for exactly "mix with music, silent when the ringer is off". Then check on the phone (see the last section).

**S2. "Last 0 sessions".** `workout-sheets.js:270`.
- Scenario: a new program; every exercise is a first time, so the first Why sheet anyone opens has the heading "LAST 0 SESSIONS" above "No earlier sessions of this exercise yet."
- Fix: "Earlier sessions" when there are none.

**S3. Next time is noise when nothing has a target.** `workout-summary.js:169`-`179`, `workout-why.js:156`-`160`.
- Scenario: any workout outside a program. The summary gains "None of these exercises has a target from your program." and one card for each exercise, each saying "Added by you, so there is no target. Your sets show in the Last column next time."
- Fix: hide the section when no item is a target. In a mixed workout list the targets and end with one line ("2 exercises you added have no target.").

**S4. Next time is hard to scan.** `workout.css:563`, `workout-summary.js:170`-`175`.
- Scenario: seven exercises give seven cards, about 1,300 px, six of them ending in the same two-line sentence. Each card has a 21 px gap above and below the name because the `h4` keeps the browser's own margins.
- Fix: `margin: 0` on `.next-time-item h4`. Give `ruleWords` a short reason for the card ("One more rep per set", "+5 lb: every set reached 12", "Repeat: a set fell under 8") and say the full rule once in the intro. The short reason also explains a set that holds ("150 lb × 11 · 135 lb × 11, 8" shows an 8 that does not move, with no reason on the card).

**S5. Share workout is the last thing on the page.** `workout.html:249`.
- Scenario: with seven exercises the button sits about 4,000 px down, under the checklist, Next time, Back to home and All workouts. Nobody finds it at the moment they want it.
- Fix: put it in the hero, under the new-bests line. Edit and Delete stay at the foot.

**S6. The speaker disappears when the rest is over.** `workout.css:547`.
- Scenario: at "Rest over" the timer turns teal; the speaker takes the dark text colour but keeps its dark button, about 1.3:1. You cannot see whether the tone you just heard (or did not) is on.
- Fix: the same pair as ✕ at `workout.css:502`: `background: var(--on-primary); color: var(--primary)`.

**S7. "Nothing changes without asking" sits under a target that just changed.** `workout-sheets.js:280`, `workout-summary.js:178`.
- Scenario: the sheet says the target went from 11 to 12 reps, then says nothing changes without asking. A plain reader takes that as a contradiction (P5).
- Fix: "Targets only move by these rules. Your program never changes without asking." Same in the Next time intro.

**S8. Several new bests run together.** `workout-summary.js:159`-`160`, `workout.css:550`.
- Scenario: four bests give three centred lines that break inside names ("... · Pull-Ups / Bodyweight × 11 · Half-Kneeling Single-Arm Lat / Pulldown 75 lb × 8 ...").
- Fix: one best per line, at most three, then "and N more". P2 asks for a brief line.

**S9. "+ Add" is shortened where the whole label fits.** `workout.css:589`-`596`.
- Scenario: at 360, 375, 390 and 393 px the footer stays one row with "+ Add exercise" and a 1:02:33 clock (Finish workout still 145 to 178 px wide). Today those phones show "+ Add", beside a screen that also has "+ Add set".
- Fix: keep the one-row rules at 399 px and move only the `.footer-add-more` rule to `max-width: 359px` (the tab bar's own icons-only width). At 320 px the short label is needed and right.

**S10. The share card does not close from its backdrop where the browser lacks `closedby`.** `workout-summary.js:238`-`251`.
- Scenario: the picker and the exercise pop-up carry their own backdrop tap for such browsers (`workout.js:2161`-`2195`); the share card relies on `closedby="any"` alone, so on such a phone a tap outside does nothing while the other two pop-ups close.
- Fix: the same pointerdown and click pair, or share one helper.

**S11. Bodyweight is half done.** `workout.js:134` (`setLabel`), `workout.js:1257`, `workout-sheets.js:82` and `105`, `workout.js:1149`.
- Scenario: the Done chip, the Done line, the hero and the picture say "Bodyweight × 11"; the same sets read "0 lb × 11" to a screen reader on the chip, in the pop-up's table and on the summary's set cards, and the pop-up's numbers say "0 kg top weight" and "0 kg lifted".
- Fix: let `setLabel` say "Bodyweight × N" at weight 0, show "Bodyweight" as top weight and leave out "lifted" when it is 0.

**S12. "Saved to your downloads." is said before anything is known.** `workout-summary.js:241`.
- Scenario: in the installed app on an iPhone a tap on a download link may open a preview, or do nothing. The line still claims it saved.
- Fix: "Saving. Look in your downloads." Where Share is offered, add "Share, then Save Image, puts it in Photos." Check on the phone.

## Could

- **C1. Assisted exercises read as progress when the help went up.** `logger-extras.js:326`, callers `workout.js:1199` and `2022`. Old data only (the library no longer lists them): 60 lb to 70 lb of help shows "+10 lb on your top set since last time". Skip the line when `workoutRecords.assisted(id)`, as personal bests do.
- **C2. A one-exercise picture is 60 % empty.** `workout-summary.js:105`-`133`. Centre the block between the numbers and the mark, or let short lists use larger rows.
- **C3. The mark on the picture is a plain teal square.** `workout-summary.js:135`-`137`. Draw the barbell mark from the header.
- **C4. The share title is the file name.** `workout-summary.js:226`. Mail would use "workout-2026-12-09.png" as its subject. Use the workout's name and date.
- **C5. Next time's target is teal.** `workout.css:564`. Teal means an action in this app; the Why sheet shows the same kind of number in `--text`. Match it.
- **C6. The audio context stays awake for the whole workout.** `logger-extras.js:107`. Suspend it after the tone; `unlock()` already wakes it.

## Rulings

1. **"Why this target?" on the Now box: keep it, as built.** One quiet teal line under the plan, about 30 px of height. At 320 x 568 the row to type is still fully in view on arrival (389 to 433 px, tab bar at 498). It is the one thing here a competitor does not have. Keep it on first-time exercises too, for a constant place, once S2 is fixed.
2. **Understandable to an everyday lifter: yes.** Fix S2 and S7.
3. **Next time: keep it open on the summary, make it compact (S3, S4).** No disclosure.
4. **The tone on by default: yes, on is right for a gym app**, on one condition (S1 and the phone check). Reasons: the end of a rest is when people look away; an iPhone cannot buzz; the ringer switch silences it; the switch is one tap on the timer; a default reads as a recommendation (P11). If the phone check shows music pausing or dipping even with S1, ship it off.
5. **"+ Add": the name is right; shorten only under 360 px (S9).**
6. **Share in two taps (Share workout, then Share): right.** Safari needs the share sheet to open from a tap.
7. **A change line under each Done box: keep.** One 12 px line; worth it.
8. **Reduced motion, focus return, names, 16 px fields: pass.** No change asked.

## Needs at merge

- `C:\Claude\.tools\browser-checks\s-a11y.cjs` (D1's) has no state for the Why sheet or the share card. Add both (named modal, focus on the title, focus back to the opener after a touch open).
- `s-a11y` stops at `history.css`'s 14 px selects (D1's file, item 2 of the showcase review), so nothing after the profile page runs until D1's fix is merged.

## Decisions worth the owner's attention

1. **The tone is on by default.** Before publishing, on the iPhone: play music from another app, log a set, and listen. The music must not pause or dip at the tick, and the two notes should play over it when the rest ends. Then flip the ringer switch to silent and confirm the tone is silent. If the music is disturbed, the default becomes off.
2. **The tone only plays while the screen is on.** A locked phone, or a reload in the middle of a rest, gives no tone (after a reload there has been no tap to allow sound). With auto-lock at 30 seconds most two-minute rests end silent. Keeping the screen awake during a rest (Screen Wake Lock) would fix that and costs battery. Your call; not built.
3. **Next time disappears for workouts outside a program (S3).** It then only shows where it has something to say.
4. **Where Share workout lives (S5), and Save image on the iPhone (S12).** Check that Share reaches Photos and Messages from the installed app, and see what Save image really does there.
5. **The sentence "Nothing changes without asking" (S7).** It is your promise about the program; under a target that moved it reads as untrue. I ruled to reword it; say if you want the original kept.
6. **"+ Add" against "+ Add exercise" on your phone's width (S9).** I ruled for the full label from 360 px up.
