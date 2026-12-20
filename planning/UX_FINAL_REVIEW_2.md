# UX run: final review, round 2 (2026-12-20)

Reviewed: `f578c98` (worktree `ux-round2`) = `7a35e06` (graded 80 in round 1) + `e20bff6` (the fixes for round 1's findings)
+ the new step "Reasons to come back". Against `8002f23` (on the phone). The reviewer edited no app file and committed
nothing.

## Verdict

**Ready for the phone. No Must. One Should.** Every round 1 finding that was fixed is confirmed by driving it, with one
gap: the sticky sheet header does not reach Progress, Body (S1 below). With both parts together nothing saved is written,
changed or lost that the released version would not, and the released version reads a repeated workout, running or
finished, with no error.

**Score: 84 / 100** (round 1: 80; this morning's version: 72). Still short of 90. What moved: Reasons to come back 4.5 to 7,
First run 8 to 9, Navigation 8.5 to 9, Look 8.5 to 9. What did not: the taps in the two core flows (8, and it weighs three
times), Feel (8, not yet felt on a phone), Clarity (8.5: Progress, Body reads as it did).

## Grade

The same eight areas, weights and strictness as round 1 (Core flows x3, Look and Accessibility x1.5, the rest x1).

| Area | Morning | Round 1 | Now | Evidence | The one change that would raise it most |
| --- | --- | --- | --- | --- | --- |
| Look and consistency | 8.5 | 8.5 | **9** | One back control on a profile, About, the logger and Program: teal, 16 px, 44 px, drawn chevron (`r1d-misc.cjs`). Every closed part in a card measures the same on eight screens. Sheets end in Done or Cancel; the only ✕ left is the rest timer's. The week line and Last week card use the card language already there. Not higher: dark only; content is cut flat under the new sticky header | A light theme that follows the system (owner's decision). +0.5 |
| Accessibility | 9 | 9 | **9** | Sweep of seven new or changed screens: nothing unnamed, no new target under 44 px, no duplicate id (`r3-a11y.cjs`). The Last week card is read as one sentence; Repeat is named "Repeat workout: Full Body A". Unchanged: the bar's place in reading order; and a long Body sheet still loses its title and Done (S1) | Five minutes of VoiceOver on the phone, with S1 fixed. +0.5 if clean |
| Core flows (log a set, log a food) | 8 | 8 | **8** | A set is still the tick, then reps left; a food is still Add food, pick, Log it. Repeat workout is real (one tap brings a past workout back with last time's sets), but it is counted under Reasons to come back, where the original put it, not twice. The pop-up's Done no longer drops typing (`r1b-popup.cjs`) | Pre-select last time's "reps left" so the tick alone logs a set (owner's decision). +0.5 to +1 |
| Clarity (how much you must read) | 6.5 | 8.5 | **8.5** | Settings' backup card is three lines with one "Keep a backup" (was four, the photos sentence three times); Settings 77 words of explanation down to 59; one name for the maintain goal; the goal asked once. Unchanged: Progress, Body, 96 words in 7 sentences, two photo warnings (`w1-words.cjs`); the result screen and the Water sheet read as before | Progress, Body leads with the trend and one "+ Log"; one photo warning (owner's decision). +0.5 to +1 |
| Navigation and finding things | 6 | 8.5 | **9** | The header of a long Nutrition sheet and of the logger's pop-up stays, with title, Done and grabber (Water goal at 375 and 320, Step goal at 320, New food, a finished exercise). The installed app's profile has "History ↓" in its first row, one tap to the chart. The Last week card opens that week on Progress. Not higher: Body's sheets (S1); the Library, period-switch and "+" items are not built; history is still Library-first from Home | Compact Library rows with muscle chips (owner's decision). +0.5 |
| Feel (Apple-style motion) | 6 | 8 | **8** | A scrolled sheet can now be flicked away by its header; a new view in a sheet slides in under the header, from the left on Back, and stays still with Reduce Motion (`r1e-slide.cjs`). Still header-only, no haptics, and not yet felt on a phone, so 8 is plus or minus half a point | Drag the sheet from its content when it is scrolled to the top, after the phone check. +0.5 |
| First run | 5.5 | 8 | **9** | As an iPhone browser: the install hint is under step 1; Lose gives 7 questions and Maintain 6, the goal not asked again; after Save the next thing on screen is the program setup, no Nutrition between (114 ms at 320); Back does not loop. In the first week Home says "1 workout this week" after the first workout and offers Repeat (`r1c-firstrun.cjs`, `r2d-firstweek.cjs`). Not higher: the Workout card says "Pick your first exercise" for ever; "Targets saved" is not said on this path | After the first workout Home's Workout card stops saying "first" and marks what was done (small fix plus a milestone). +0.5 |
| Reasons to come back | 4.5 | 4.5 | **7** | Built and right at 375 and 320: "3 planned this week · 20-week streak" under the date; a Last week card on Monday and Tuesday with up to four facts, no AI; Repeat workout on Home and on a summary. The numbers agree with the data. Not higher: all of it only shows once the app is open; nothing reminds you on a training day; no bests or milestones are marked; the card is gone by Wednesday | Program days as a calendar file with alerts (no server needed), then milestones shown once. +1 |
| **Overall** | **72** | **80** | **84 / 100** | Weighted 84.1; plain average 84.4 | |

Why not 85 or more: Core flows is 27 % of the weight and has not moved since the morning. Nothing in this release was asked
to change it; the change that would is the owner's decision on "reps left".

## Must

None.

## Should

**S1. The sticky sheet header does not reach Progress, Body.** `progress-body.css:61-63` (unchanged: `.sheet-top` is not
sticky there), `history.html:12-17` (the page loads `progress-body.css`, not `nutrition.css`, where the fix is).
`UX_FINAL_FIXES.md` says the header of every sheet stays, "food, Body, the logger's pop-up, the share card"; on Body it does
not. Measured at 320 x 568 (`r1g-body2.cjs`): Progress, Body, "All weigh-ins (40)" opens a 2,690 px list; scrolled 300 px,
the title, Done and the grabber are gone (`r1g-320-new-weigh-ins-scrolled.png`: rows only, no way out in sight). "Log body
fat" loses its header after 56 px. A flick on the grabber works while the sheet is at its top. This is round 1's S1 on the
one page the fix missed, and Body is where weight is logged most days. It is no worse than on the phone today, where these
sheets have no grabber at all.
Fix: the same rules in `progress-body.css` as `nutrition.css:133-138` (`.sheet-inner` without its top padding;
`.sheet-inner > .sheet-top` sticky, with the padding, the negative margins and `background: var(--surface)`), and the
dialog's `scroll-padding-top`. Then add Body's sheets to `ux-final.cjs`, which measured Nutrition's only.

## Could

- **C1. Done in the logger's pop-up leaves at once after an old warning.** `workout-sheets.js:303-304`, `:321`. Type a note,
  drag (the warning shows), type more, scroll down to the note (the warning is 183 px above, out of sight), tap Done: it
  leaves and the typing is gone. Drop the mark on the next keystroke, so Done warns again.
- **C2. "Why this target" has two buttons named Done**, at the top and at the foot (`workout-sheets.js:288`, `:321`). The
  header stays in sight now; the foot one can go.
- **C3. Content is cut flat under the sticky header.** `nutrition.css:138`, `workout.css:244`. Fields are sliced in half at
  the header's edge with nothing to mark it (`r1a-320-new-food-foot.png`). A short fade there would read as Apple's sheets do.
- **C4. Home's Workout card says "Ready to train? Pick your first exercise and log sets as you go." after any number of
  workouts** (`home.js:433`), now right under "2 workouts this week".
- **C5. With one fact, the Last week card keeps an empty row's space** under "Workouts 2" (`home-week.js:96`;
  `r2d-375-04-home-next-monday-full.png`).
- **C6. With a workout running, Home still offers Repeat workout**, which can only answer "You have a workout in progress"
  (`home.js:261`, `start-flow.js:136`). It is honest and consistent with "+"; hiding it would be simpler.
- **C7. From the first run the goal cannot be changed inside the setup** (`target-steps.js:7`): Back from the result steps
  through seven questions with no goal among them. It can be changed after Save. When the answers rule the goal out, the
  count changes from "of 7" to "of 8" in mid-run.
- **Standing from round 1, not asked for:** the bottom chrome on Nutrition during a workout (274 of 812 px); the bar's place
  in reading order; "Targets saved" not said on the first-run path.

## Round 1's findings, driven again

Probes in scratch `final-ux/probes/r*.cjs`, shots in `final-ux/shots2/`, normal transparency asked for, 375 x 812 and
320 x 568. The lines changed for the fixes were read as well.

| Finding | Result | What was seen |
| --- | --- | --- |
| S1 sheet header | Fixed on Nutrition and the logger; **not on Progress, Body** (S1 above) | Water goal at 375 and 320, Step goal at 320: header at the sheet's top, "Water" and Done in sight, solid background, the goal field focused between header and action row. A flick on the header of the scrolled sheet closes it; a drag on the content scrolls and does not move the sheet. A field focused from the foot of New food lands under the header, never behind it |
| S2 History jump | Fixed | Installed layout forced: "‹ Library" left, "History ↓" right (72 x 44); the tap lands on History. No jump on About |
| S3 one back look | Fixed | Profile, About, logger, Program: the same measurements; named "Home, back" and so on |
| S4 backup card | Fixed | Three lines, one "Keep a backup"; the photos sentence once on the screen |
| S5 install hint | Fixed | Under step 1 as an iPhone browser; the card is 296 px at 375 (Start a new workout ends 7 px above the tab bar), 316 px at 320 with all five choices in view |
| C1 disclosures | Fixed | Teal, 14 px / 600, 44 px, chevron after, on Home, Progress (three views), Program, Settings, a profile and the logger. About's and the coach page's rows keep their own |
| C2 one name | Fixed | "to maintain your weight" in the first run and the result |
| C3 Done / Cancel | Fixed | No Close or ✕ on a sheet. The pop-up's Done warns once about unsaved typing, in sight under the header, and leaves on the second tap; after Save note the next typing is warned about again. See C1 and C2 above |
| C5 view slide | Fixed | Add food to Quick add slides in from the right, Back from the left; typing does not slide it again; the first view and Reduce Motion stay still; header and action row do not move |
| C6 no flash | Fixed | Sampled every 30 ms after Save: sheet, then the program setup. Back shows Nutrition with no sheet and no loop |
| C7 goal once | Fixed | 7 questions for Lose, 6 for Maintain; asked after all at 6 % body fat with its reason. The saved record has the released app's fields and no new one. See C7 above |

Changed lines, read: `nutrition.js:193-202` and `:2591` (the hand-over: the close listener is taken off before leaving and
the sheet is closed as the page hides, so a return from the page cache shows no sheet; a second Save in that moment writes
the same record again, keyed by its date, so nothing doubles); `sheet-motion.js` `turn` (a view is known by the sheet's title,
kept per opening); `workout-sheets.js:300-321`; `sheet-motion.css` (the grabber is now inside the header's own top space;
on Body, where the header is not positioned, it is drawn at the sheet's top and still drags); `home-data.js`;
`first-run.js:152`; `target-steps.js:7`; `styles.css:511` and `:288`.

## The whole, with both parts together

The page's clock was moved to Monday 2026-12-21 (the Last week card shows on Monday and Tuesday only); the owner's made-up
data as in round 1.

- **Home on a Monday, 375 and 320** (`r2a-home.cjs`, `r2a-375-01-home-full.png`): under "Today Mon, Dec 21" the line reads
  "3 planned this week · 20-week streak" on one line at both widths. Order: week strip, Workout, **Last week** (Workouts 2 of
  3, New bests 4, Weight trend Down 0.6 lb, Average calories 1,787 / 2,400), Nutrition today, Last workout with **Repeat
  workout**, the backup line. The numbers agree with the data (two workouts in Dec 14 to 20, one program day missed). Start
  workout ends at 468 of 498 px at 320 x 568, above the tab bar. No sideways scroll. The card opens Progress, Workout on
  "Last week · Dec 14 – 20 · 2 workouts".
- **Repeat, nothing running:** one tap starts a workout named as the last one, with its five exercises; the three the program
  holds get today's targets, the other two join as added by hand. The draft has no program id or day and no field a
  program day's draft does not have.
- **Repeat with a workout running:** Home shows Resume workout on the Workout card and still offers Repeat workout on Last
  workout; the tap opens "You have a workout in progress: Resume workout / Cancel", Cancel gives focus back to Repeat, and
  the draft is untouched. The same from a finished workout's summary. `workout.html?repeat=` by address opens the workout in
  progress and says why. No page errors.
- **Saved data and going back to 8002f23** (`r2b-back.cjs`, `r2c-homewrite.cjs`): opening Home with the week line and the card
  writes one key, `keep-asked`, exactly as the released Home does; the food database is untouched. A repeat running adds
  only keys the released app has (draft, rest timer, the coach's log). The released logger opens the repeat's draft and
  shows its targets; the released Home says "Workout in progress"; neither changes anything saved, and there are no page
  errors. The finished repeat is saved with the fields the released app writes for a workout with targets (no program id
  or day; `exerciseId, plannedSets, repRange, sets, targetSource`), and the released Home, Progress, summary and profile
  read it with no error. The new Home then says "1 of 4 workouts this week · 21-week streak".
- **A new person's first week** (`r2d-firstweek.cjs`, as an iPhone browser, the clock moved day by day): Monday, first open:
  the three steps with the install hint; Just log; a first workout; Home then says "1 workout this week" and Last workout
  has "First time logged" and Repeat workout. Wednesday: Repeat opens the same exercise with "95 × 8" as last time; after
  it, "2 workouts this week". The next Monday: the line is gone (nothing this week yet) and a Last week card says
  "Workouts 2" and opens that week on Progress. The next Wednesday: no line, no card. No page errors. In week two, before
  the first workout, nothing on Home speaks of a streak to keep, and nothing reaches the person while the app is closed.

## For the owner's check-in

### The major problems that remain, ranked

| # | Problem | Recommendation | Adds |
| --- | --- | --- | --- |
| 1 | **Every set is two taps** (the tick, then reps left). The most repeated action in the app, in the area that weighs most | Pre-select last time's answer, so the tick alone logs and a tap changes it. Owner's decision: it feeds the progression rules | +1.4 to +2.7 |
| 2 | **Nothing brings you back while the app is closed, and nothing marks a milestone.** The week line and the card only speak once you have opened the app | Program days as a calendar file with alerts (no server); first workout, 10 workouts and a new best shown once on Home | +0.9 |
| 3 | **Progress, Body is still the long page**: about 3,400 px, 96 words of explanation, and its sheets missed the header fix (S1) | Fix S1 now (small). Then lead with the trend and one "+ Log" sheet (owner's decision) | +0.5 to +0.9 |
| 4 | **Feel is unproven and the drag is header-only.** No one has pulled a sheet on the phone yet | The phone list below first. Then drag from the content when scrolled to the top | +0.5 |
| 5 | **Dark only** | A light theme that follows the system; the tokens allow it | +0.7 |
| 6 | **The Library is 211 tall rows with the filter behind a button**, and an exercise's history is still Library-first from Home | Compact rows with muscle chips above the list | +0.5 |
| 7 | **Nutrition during a workout gives a third of the screen to bars** | "+" is Add food on that tab | +0.7 |

All seven together come to about 89 to 91. Problem 1 alone can be worth as much as problems 4 to 7 together. What no web app on
an iPhone reaches is as in round 1 (haptics, reminders without a server, Health, the lock screen); the ceiling stays about 94.

### What to try on the phone, shortest first

1. Open the app after the update: your data is there, and under the date a line such as "2 of 3 workouts this week ·
   20-week streak". Is the title clear of the clock?
2. Home, Last workout, Repeat workout: the same exercises, last time's sets beside them. Discard it if you only looked.
3. Settings, Water goal: the title, Done and the grabber are in sight; flick it away by the top.
4. Open an exercise from the Library: "History ↓" at the top right goes to its chart; "‹ Library" brings you back to the
   same place in the list.
5. Start a workout, tick a set, go to Nutrition: the bar sits above Add food; Resume returns to the same workout with the
   rest timer still counting.
6. In the workout tap a finished exercise, type a note, tap Done: it warns once, then leaves on the second tap.
7. Add food, Quick add, then Back: the view slides under a header that stays still. Type something, pull the sheet down by
   its top: it comes back and says it is not saved. Then pull from the middle: nothing happens. Does that feel wrong?
8. Progress, Body, All weigh-ins, scroll down (S1): can you still find Done?
9. Settings, Nutrition targets, change your weight with the number pad: is Next above the keyboard?
10. Scroll a long list under the tab bar: is the blur smooth?
11. On Monday or Tuesday: the Last week card on Home, and the week it opens on Progress.
12. Settings, Download backup, then Restore from file with that file: "Nothing new to add."
13. Two minutes with VoiceOver: the bar, the back link, a sheet's Done, the Last week card.

## Not checked here

- The update on the phone through the service worker (the lead's update checks cover it), and a real iPhone.
- Journeys at 430 and 1280.
- The check suites (run by the lead). The Reasons to come back step's own findings are in `UX_U5_REVIEW.md` and are not
  repeated.

## What was checked, and how

Thirteen new probes (`r1a` to `r1h`, `r2a` to `r2d`, `r3`) and round 1's word count, in headless Chrome through the checks'
`cdp.cjs` on port 8432, one browser at a time, with the released version served beside the new one under `/old/`. Normal
transparency was asked for in each (this Mac has Reduce Transparency on). The seeded data is made up; no real key, no real
data, and the probes tap nothing that goes online. Every result here is from a run that finished after the Mac woke; none
is from a run that timed out.
