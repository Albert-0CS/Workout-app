# Step C, Programs: review 1 (use on a phone, design principles, accessibility)

Reviewer 1 of 2, 2026-12-17. The work reviewed is the uncommitted changes in the `programs-view` worktree against `086b697`. No app file was edited and nothing was committed. Saved data, backups and storage are reviewer 2's subject and are not judged here.

## Verdict

The owner's complaint is fixed. A 5-day program that took 11 phone screens to read now takes 1.4, and one day fits on one screen. The screens are clean, the swap, blocked swap, copy and delete questions read well, and keyboard, focus return and reduced motion work.

There is **no Must**. There are **7 Shoulds**, all small changes in `program-setup.js` and `program.css`. The three that matter most on a phone: a saved program with empty days can become the program in use and then refuses every edit; Save changes throws the page back to the top; and an exercise tapped low on the screen opens its controls out of sight.

## How it was checked

Headless Chrome 159 with its own throwaway profile, the worktree served on port 8412 and the old app (`086b697`) on the same port under `/old/`. Screens at 375 x 812 and 320 x 568, with spot checks at 430 and 1280. Programs were real presets filled with real exercises: Upper / lower (4 days), Push / pull / legs + upper / lower (5), Arnold split (6), Push / pull / legs twice (6), a 4-day rotation and an own-schedule program.

| Check | Result |
| --- | --- |
| Builder's `c-programs.cjs` at 375 x 812 and 320 x 568 | ALL OK at both |
| Builder's `c-measure.cjs`, `c-edit.cjs` (22 ok), `c-rest.cjs` (11 ok), `c-s-a11y.cjs` (477 ok), `c-s-builder-sets.cjs` (18 ok) | all pass |
| `node tools/verify-project.cjs` | exit 1, one failure: `history.html: missing offline dependency progress-body.css` in `tools/test-offline.cjs:300`, which is step A's. `programs, 21 tests` and `several programs, 13 tests` pass |
| My own walks (scripts `r1-*.cjs`, screenshots `shots/r1-*`) | results below |

My scripts and screenshots are in `/private/tmp/claude-501/s/432179624025/scratchpad/c-rev1`. The builder's own scripts were copied there before anything was run and are unchanged.

## What was measured

**The week at a glance** (bottom of the last day card, in screens of the phone):

| Program | Old builder, 375 x 812 | New week, 375 x 812 | New week, 320 x 568 |
| --- | --- | --- | --- |
| 4 days, 26 exercises | 8.8 | 1.12 | 1.60 |
| 5 days, 34 exercises | 11.0 | 1.41 | 2.05 |
| 6 days, 40 exercises | 13.2 | 1.59 | 2.35 |
| 6 days, 48 exercises | 15.4 | 1.77 | 2.62 |

One day of 8 exercises: 2.46 screens in the old builder, 0.92 in the new day view. At 375 the first screen shows two whole day cards; at 320 it shows one, because the header, Back, title and summary take 176 to 250 px before the first card.

**Taps for common edits** on the program in use, from the Program tab. The sets row was measured in both versions; the other old counts are read from the old code.

| Edit | Old (`086b697`) | New |
| --- | --- | --- |
| See the whole week | 0 taps, 9 to 15 screens of scrolling | 1 tap, 1 to 2 screens |
| One set more, saved | 2 taps and 8,871 px (10.9 screens) of scrolling on the 5-day program | 5 taps: program, day, exercise, +, Save changes. No long scroll |
| Change a rep range, saved | 3 taps and typing | 5 taps and typing |
| Remove an exercise, saved | 2 | 5 |
| Swap an exercise, saved | 3 | 6 |
| Add one exercise, saved | 5 | 7 |
| Fill a 2-workout split with 5 exercises each, from step 4 to Start | 18 | 20 (9 measured for one day) |

So a small edit costs 3 more taps and saves about ten screens of scrolling. That is the right trade for the complaint, and one of the extra taps can be given back (Could 1).

**Text.** Nothing on the new screens is under 12 px. Contrast is high everywhere: exercise lines 7.3:1, amber muscles 9.9:1, teal on the Active chip 7.6:1, "Not saved" 6.8:1.

**Keyboard and screen reader.** Tab order follows the screen on the list, week and day. Enter and Space open a program box and a day card, and the focus ring is drawn round the whole box (2 px teal). Opening a view puts focus on its title; Back from a day puts it on that day's card, in view. The question sheet takes focus on its title, holds Tab inside, closes on Escape and gives focus back to the button that opened it; a key pressed in the first 400 ms does not answer it. Names read well: "Monday, Upper A", "Dumbbell Flyes 3 sets · 8–12 reps · 5 lb jumps per dumbbell" with expanded or collapsed, "One more set of …", "Previous day: Lower A, Tuesday".

**Reduced motion.** With `prefers-reduced-motion: reduce` no step slides (0 of 9 animated), cards have no transition and the sheet appears at once. Without it, all of them move.

**Other sizes.** No sideways overflow at 320, 375, 430 or 1280 with a 40-character program name and a 30-character day name. The longest swap question still reaches both buttons at 320 x 568 and in landscape (the sheet scrolls).

## Findings

### Must

None.

### Should

**S1. A saved program with empty days can become the program in use, and then no edit to it can be saved.**
`program-setup.js:647-653` (`swapTo`), `614-625` (`sureToSwap`), `1097` (`commitProgram`).
What happens: Start program refuses a program with an empty day ("Lower has no exercises yet."). Swap does not. With no program in use, "Use this program" on a saved program with two empty days made it the program in use with no question at all. With one in use, the question lists "Still empty: …" and still lets it through. After that, adding one set on Upper and tapping Save changes is refused with "Lower has no exercises yet.", so nothing can be saved until every empty day is filled, and Home will offer a program workout with nothing in it on that day.
Fix: make swap follow Start program. In `swapTo`, before `blocked()`: `if (!passes(program, false)) return;`, with a second line under the list such as "Add exercises to it, then swap." The "Still empty" line in `sureToSwap` then goes.

**S2. Save changes throws the page back to the top.**
`program-setup.js:1110-1111` (`commitProgram`), `217-221` (`load`).
What happens: in a day, with the page scrolled 340 px and the seventh exercise open, Save changes left the page at 0 with focus on "‹ Week". In the week, after renaming under Program settings at 673 px, Save changes left the page at 0 and closed Program settings. You lose your place after every save.
Fix: keep the place. In `commitProgram`, note `scrollY` before `load()` and restore it after `render()`; focus the open exercise's row (`${state.openExercise}-open`) when there is one, else the element that had focus, with `focus({ preventScroll: true })`. In `load()`, keep `manageOpen` when the same program is loaded again.

**S3. An exercise tapped low on the screen opens its controls out of sight.**
`program-setup.js:889-890` (the row's `onclick`).
What happens: the brief says the controls appear when an exercise is tapped. With the row just above the tab bar, 309 to 414 px of controls opened entirely below it: at 375 x 812 rows 4 to 8 of an 8-exercise day had 105 to 365 px hidden, and at 320 x 568 every row had 105 px or more hidden. Only the small chevron turns, so it looks as if nothing happened.
Fix: after `render()`, when a row has just opened, `row.scrollIntoView({ block: 'nearest' })` on the `li` (the page already has `scroll-padding-bottom` for the tab bar); when the panel is taller than the space, bring the row to the top instead. No smooth scrolling under reduced motion.

**S4. The "Not saved" bar covers the control that has focus, and a screen reader is never told it appeared.**
`program.css:170-175`, `styles.css:203`, `program-setup.js:103-110` (`setProgramDirty`).
What happens: the page's `scroll-padding-bottom` allows for the tab bar only. With the bar showing, six controls of an open exercise (Bodyweight, Move up, Move down, Swap, Remove, Add exercise) were under the bar when focused by keyboard (WCAG 2.2, 2.4.11 Focus Not Obscured). The bar is the last thing in the page, 24 Tab presses after "+", and nothing announces that there are unsaved changes or where Save is (4.1.3 Status Messages).
Fix: in `program.css`, `html:has(.program-save:not([hidden])) { scroll-padding-bottom: calc(var(--app-tabs-offset, 0px) + 76px); }`. When the page first becomes unsaved, say once in a visually hidden live region: "Not saved. Save changes is at the end of the page." (not in the visible status line, which sits where the bar is).

**S5. The last day of a new program is a dead end.**
`program-setup.js:1036-1037` and `1062` (`dayStep`).
What happens: building a first program day by day with the next-day button, the last day ends with only "‹ Wed Full Body" at the bottom. "‹ Week" is off the top of the screen, there is no save bar in a new program, and Start program is only on the week. Nothing on screen says what to do next.
Fix: on the last day put a button where the empty space is: "Back to the week" (primary in a new program, since that is where Start program is). In a new program one line under it helps: "Start or save the program from the week."

**S6. Back returns to a finished setup: after Save for later and after Start program.**
`program-setup.js:1146-1153` (`saveForLater`), `1116-1134` (`startProgram`), `185-199` (popstate), `202-216` (`openAddress`), `1173-1181` (`reread`).
What happens, two cases, both seen in the browser:
- After Save for later the week's entry becomes the list, but the split, schedule and questions entries stay behind it. Back (the edge swipe on an iPhone) from the list lands on `?new=1`, "Step 1 of 4", with a fresh empty setup.
- After Start program the app goes to Home. Back from Home brings the old page back from the browser's cache still showing "Step 4 of 4 · Build your week" with a live Start program button, for the program that has just started. Tapping it asks "Swapping programs, are you sure? Full body, 3 days becomes your program. Full body, 3 days is saved with its place…" and then refuses with "Your programs changed while this page was open." Nothing is harmed in storage (one program, none saved), but the screen is wrong and the question makes no sense. Two more Backs show the questions and schedule steps.
Fix: once a new program has been started or saved, the setup is over. Note it (for example `state.mode = null` before leaving in `startProgram`), and in `reread` on `pageshow` with `event.persisted` show the list when the setup is over. In the popstate handler, when the entry's `work` is `'new'` and no setup is in memory, show the list and `replaceState` to `program.html` instead of starting a new setup.

**S7. Exercise lines in the week are 13 px and long names are cut with "…".**
`program.css:133-135`; also `130-131` for the 12 px sets count and muscles.
What happens: the design system's sizes are 14 px for labels and body and 12 px for supporting detail. The exercise lines are the main content of the week and are 13 px; the sets count and muscles are 12 px. Names that do not fit are cut: at 320 px "Overhead Cable Triceps Extension" is cut twice, and with larger text (125 %) "Standing Cable Hip Adduction" and "Standing Cable Hip Abduction" are both cut to the same words, so two different exercises read the same.
Judgement on 12 to 13 px at arm's length: in the hand (about 35 cm) it reads fine, helped by the strong contrast. At true arm's length, a phone on a bench at 60 to 70 cm, 13 px is at the edge of what is comfortable, and 12 px is detail you would not read from there. The day view, the one for a logging day, is 14 px with bold names, which is right.
Fix: make the lines 14 px (`.875rem`) and let a long name wrap to a second line instead of cutting it (`white-space: normal; overflow-wrap: anywhere` on `.program-line-name`). Measured cost at 375 x 812: 1.12 to 1.16, 1.41 to 1.47, 1.59 to 1.66 and 1.77 to 1.85 screens, with no name wrapping. At 320 x 568: 1.60 to 1.69, 2.05 to 2.20, 2.35 to 2.79 and 2.62 to 2.87. If the 320 px figures are too long, keep 13 px below 360 px wide and still wrap. Keep 12 px for the sets count and muscles.

### Could

1. **The Program tab always opens the list**, even when there is one program (`program-setup.js:212-213`). Opening straight on the week of the program in use when it is the only one, with "‹ Programs" above it, gives back one tap on every visit. See "Decisions worth the owner's attention".
2. **No way to start the workout from its day** (`dayStep`). On the day marked Today or Next in the program in use, a "Start workout" button through `start-flow.js` would close the loop from "look at today" to "log it". Today it is the "+" in the tab bar, two taps.
3. **Home's "View program" opens the week** (`home.js:446`). It could open today's day, or the week scrolled to today's card (today's card ran from 563 to 749 px of 812, so its end was already under the tab bar on the 4-day program, and on a 6-day one it will be off screen).
4. **The picker for a new exercise starts on "Any muscle" with its results closed** (`program-setup.js:948-956`), as before: the first results offered for an Upper day were Stiff-Legged Deadlift and Barbell Hip Thrust. Start it on the day's own muscles with the results open; that saves a tap per day and removes the wrong suggestions (P11).
5. **Discarding uses the browser's own confirm box** (`program-setup.js:112-116`), with OK and Cancel, where swap and delete use the app's sheet. A sheet with "Save changes", "Discard" and "Keep editing" would match and offer the likely wish.
6. **The sets count is not read out when it changes** (`program-setup.js:923-926`). Put the count in the button names ("One more set of Leg Press, now 3") or make the number a live region.
7. **Exercise rows have no pressed state** (`program.css:154`). Every other button has one (P6). Add `:active` background and the `--motion-press` scale inside the no-preference block.
8. **Opening an exercise and changing its sets do not move** (P8, P1). The chevron could turn and the count could take `.just-changed`.
9. **The chevrons and arrows are text characters** ("‹", "›", "↑", "↓", "−", "+") (`program-setup.js:562-563`, `program.css:98`). P10 asks for one icon style. The arrows were already so in the old builder; the chevrons are new.
10. **"Today" and "Active" are not in the buttons' names** (`program-setup.js:731-733`, `686`). They are read next in order, so this is small; `aria-describedby` would tie them.
11. **On a 320 px phone the title takes too much of the first screen**: a long program name runs to three lines and the first card starts at 251 px of 568. A 20 px title in the week view on narrow phones would bring a second card into view.
12. **On a desktop the week is one 760 px column** (`program.css:125`). Two or three columns from 768 px up would show the whole week on one screen.
13. **The week marks Today but not a missed workout.** The list box says "Missed: Upper A, Monday, December 14" and Home offers it, while the week marks only Thursday.
14. **The focus ring on boxes and cards depends on `:has()`** (`program.css:96-97`). A browser without it shows no ring at all. Wrap the `outline: none` in `@supports selector(:has(a))`.
15. **"Or type your own"** is the whole name of the weight-jump field on machines (`program-setup.js:932`); add the exercise name as the other fields have.
16. **Every view has the same page title**, "Programs · Workout Optimizer" (`program.html:10`; `program-setup.js` never sets `document.title`). The list, a week, a day and each setup step are separate history entries with one name (WCAG 2.4.2). In `arrive()`, set it from the view: "Upper B · Upper / lower · Workout Optimizer", "New program · Workout Optimizer".

## Rulings on the builder's decisions

The builder's report was not given to me, so these are the decisions as they show in the code and on the screens.

| Decision | Ruling |
| --- | --- |
| The Program tab opens the list of programs | Accept: it is what the brief asks. See Could 1 for the one-program case |
| The whole box or card is one button, named by its title | Accept. One clear target, good names, ring round the whole box |
| Edits stay on the page until Save changes, with a "Not saved" bar above the tab bar | Accept, with S2 and S4. Moving between days keeps the changes; leaving the program asks first |
| One exercise open at a time, controls under its row | Accept, with S3 |
| Week text at 12 and 13 px | Change the lines to 14 px and wrap (S7); 12 px for the detail is accepted |
| A card's muscles are the main muscles of its exercises, most sets first, four at most | Accept. An empty day shows what it is meant to train |
| Swap is offered only inside a saved program, never on the list | Accept. Harder to do by accident |
| The swap question uses the owner's words, names both programs and says what comes next | Accept. "Keep …" as the way out is clear |
| A swap is allowed with empty days | Reject (S1) |
| A blocked swap is a sheet with "Go to workout" | Accept |
| The program in use cannot be deleted; a saved one can, after a question whose safe answer is the main button | Accept. See the owner's list |
| "Make a copy" saves "<name> copy" beside the others | Accept |
| Save for later allows empty days and the list says how many | Accept, with S6 |
| Start program goes to Home | Accept, with S6 |
| The old "Review your week" step is gone; the week is the review | Accept. One step fewer and the same information |
| Next and previous day replace the history entry, so Back always goes to the week | Accept |
| Home's link is now "View program" and opens the week | Accept (Could 3) |
| The Coach section sits under the list | Accept |
| The browser's confirm box for discarding | Accept for this release (Could 5); it was there before |

## Decisions worth the owner's attention

1. **Three more taps for a small edit.** One set more is 5 taps now, 2 before, in return for no scrolling. If that feels slow, the cheapest fix is to open the Program tab straight on your program's week when it is the only one.
2. **Text size in the week.** 13 px keeps a 6-day week at 1.6 to 1.8 screens on a 375 px phone; 14 px makes it 1.7 to 1.9 and is easier to read. I recommend 14 px.
3. **Should a program with empty days be usable?** Today Start refuses it and Swap allows it. I recommend refusing in both.
4. **The program in use cannot be deleted, and there is no way back to "no program".** With one program you can only replace it. Say so if you want a "Stop using this program".
5. **Should a day have a Start workout button?** The brief asked only for a clear view of the day. It would make the day view the place you both check and begin.
6. **Small phones.** On a 320 x 568 phone a 6-day week is 2.4 to 2.6 screens, over the "one or two" in the brief. On 375 px and wider it is within it.

## What I did not check

- A real iPhone, Safari or the installed app: the edge-swipe Back, the leave warning when a tab is tapped with unsaved changes (Chrome showed it; Safari often does not), safe areas, the look of the confirm box, real touch.
- VoiceOver or TalkBack speech. Names and roles were read from Chrome's accessibility tree only.
- Forced colours, right-to-left, 768 px, and 430 px beyond an overflow check.
- Saved data, backups, the old app reading new data, two tabs, and what the logger does with an empty program day: reviewer 2's subject.
- The custom split step, the schedule and questions steps (unchanged in layout) beyond one walk through them, and the Coach section.
- The builder's `c-s-coach.cjs`, `c-before.cjs`, `c-measure2.cjs` and `c-sheet.cjs` were not rerun.
- Text larger than 125 % was measured only by scaling the root size in Chrome, not with a phone's own text-size setting.
