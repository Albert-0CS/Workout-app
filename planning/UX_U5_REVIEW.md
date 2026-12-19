# UX U5 Reasons to come back: review (2026-12-19)

Reviewer's notes on the uncommitted step against 7a35e06 in `ux-return`. Read-only: no app file edited, nothing committed.
Probes are in `/private/tmp/claude-501/s/186991934463/scratchpad/u5-review/` (`probe-home.cjs`, `probe-fold.cjs`,
`probe-repeat.cjs`, `probe-repeat2.cjs`, `probe-speed.cjs`, `numbers.cjs`), run in headless Chrome on port 8436 with
made-up data. The released app (git 8002f23) was extracted beside them and served at `/old/` on the same origin, so it
read the same storage.

Status: finished. `probe-last.cjs` was run after the Wi-Fi drop; nothing in `ux-return` had changed (22 changed or new files, the same 18-file diff).

## Verdict

No Must. Repeat never replaced, changed or lost a workout in progress or a finished one in anything I tried, and it never
filled or moved a program day. The numbers are one definition and agree across Home, Progress and the AI coach. Two Shoulds.

## Must

None found.

## Should

### S1. At 320 x 568 the week line pushes Start workout under the tab bar
- Where: `home.css:13-16` (`.home-consistency`, and the title's margin rule above it); `index.html:59-63`.
- Scenario: 320 x 568, a program, and the Workout card's text on three lines: a missed workout ("Planned for Friday,
  December 18. Do it or skip it, and today's Full Body opens.").
- Measured (`probe-fold.cjs`): the line adds 20 to 21 px above the card. Start workout sits at 465 to 513 px, the tab bar
  starts at 498 px: 15 of the button's 48 px are under it. With the line hidden (as before the step) it is 444 to 492 px
  and clears the bar by 6 px. At 375 x 812 and 375 x 667 it is clear in every state tried. With two lines of text at
  320 x 568 it is 444 to 492 px and still clear.
- Smallest fix: take the 21 px back at this size, for example less space under the calendar strip or the line when the
  screen is short (`@media (max-height: 600px)`), or put the line in the title's row there.

### S2. The card says "New bests: 3", and the page it opens says "Personal bests 0"
- Where: `home-week.js:75` (`cardHref`), `progress-workout-stats.js:104` (`state.period: 'week'`, always this week).
- Scenario: Monday, tap Last week. Progress opens at `?view=workout&week=<Monday>`; Muscles trained shows "Last week ·
  Dec 14 – 20 · 3 workouts", which agrees. The Stats block under it has no way to show a week back: it reads "This week ·
  Dec 21 – Dec 27 · Workouts logged 0 · Personal bests 0". Only "3 last week" beside Workouts logged agrees with the card.
- Measured (`probe-home.cjs`): card rows "Workouts: 3 of 3, New bests: 3"; stats text on landing "Workouts logged | 0 | 3
  last week ... Personal bests | 0".
- Smallest fix: when `?week=` names last week, open Stats on "2 weeks" (it holds last week's bests and bars), or leave the
  bests row out of the card until Stats can show that week.

## Could

- C1. A draft that appears while the logger is loading (another tab starts a workout in that moment): it is kept, but the
  message is "That workout couldn't be repeated. It may have been deleted..." and the start screen shows. `workout.js:2768`
  (`notice = notice || notRepeated`). Fix: when `startRepeat` gives null and `readDraft()` now has a workout, say the "in
  progress" sentence and open it. Same shape as a program day's start, so not new.
- C2. Home offers Repeat for a workout whose exercises are all gone from the library; the tap ends on the start screen with
  the "couldn't be repeated" message. `home.js:259`. Rare: ids are locked. Fix: hide it when no exercise is known.
- C3. A bodyweight exercise that had a target and is in no program now reads "0 lb" ("Pull-Ups 3 sets · 5–10 reps · 0 lb",
  and "0 lb × 8, 7, 6" under Why this target). `workout.js:1264` says "bodyweight" only with a plan. Fix: also when the
  item is `repeated` and the library says bodyweight.
- C4. "The same sets as in the workout you repeated" is not always true: with 2 sets done of 3 planned the third target is
  a copy of the second (135 × 10, 9 became 10, 9, 9), and a fourth set done is dropped. `start-flow.js:165-166`. Fix: say
  "From the workout you repeated", or give only the sets that were done.
- C5. The card's region and heading are named "Last weekDec 14 – 20" (no space) in the accessibility tree; the heading is
  a flex row, which drops the space. `index.html:107`. Fix: a visually hidden ", " or `aria-label` on the section.
- C6. A long line wraps at 320 px ("10 of 12 workouts this week · 104-week streak" is two lines, 38 px), which moves Start
  down by 18 px more. `home.css:16`. Realistic lines up to about 41 characters stay on one.
- C7. The exercises-left-out line is shown in the logger's error style (red bar) though nothing failed. `workout.js:2764`.
- C8. `app-navigation.js:22-24` still says the logger does not load `start-flow.js`; it does now, so a stale logger's "+"
  takes the flow with its own copy (which matches it). Comment only.
- C9. Skipping last week's missed workout on Monday changes the card from "2 of 3" to "2 of 2". By the builder's rule
  (skipped is left out); noted in case the lead wants last week's count to stand.
- C10. With no food logged the card keeps an empty row for the calories all of Monday and Tuesday: with one row it is
  142 px tall with 45 px of nothing under "Workouts 3 of 3" (`home.css:122`). It is the price of no layout shift. Fix, if
  wanted: drop the kept row once the food read has come back empty (the card is above the fold only on a tall screen).

## Checked and found sound

Repeat
- A workout in progress: Home's Repeat reads the draft at the tap and opens the sheet (title "You have a workout in
  progress", Resume and Cancel, 48 px each, focus on Resume, back to Repeat on Cancel). Written by "another tab" with no
  storage event: same. The address `workout.html?repeat=` with a draft: opens that draft and says so; the draft is byte
  for byte the same. A draft that appears while the library loads: kept (see C1). The summary's Repeat with a draft: the
  same sheet. The save runs under the storage lock and checks the draft's snapshot again (`workout.js:341`, `commit`).
- Finished workouts: the saved list is byte for byte the same after starting a repeat, and after finishing one apart from
  the new record at the end. The program text and `agenda()` are the same before and after, on weekdays and on your own
  schedule (the turn did not move; deleting the finished repeat did not move it either).
- The draft it stores: `id, date (today), name, focusTags, startedAt, exercises, active, revision`, with no `programId`,
  `programDayId` or `programDate`. Each exercise is one of: the program's plan with today's targets (the same fields a
  program day stores); `{ plannedSets, repRange, repeated: true, targetNote, targets, sets: [] }`; or `{ exerciseId,
  sets: [] }`.
- The finished record: `exerciseId, sets, plannedSets, repRange, targetSource` and no program fields; `repeated`,
  `targetNote` and `targets` are not saved, so the backup's field list needs nothing new.
- The released app (8002f23) on the same storage: its logger opens the repeat draft with the same targets and no error,
  and leaves it unchanged; its Home, Progress and summary read the finished record with no error. One difference: with a
  stall it asks the stall question (the new logger holds it back); its Swap opens the picker and then does nothing, and
  the program and answers are untouched.
- The next program day builds on a finished repeat as on any session (145 × 8, 8 then asked 145 × 9, 9, 8).
- Deleted exercise: left out and said so; all gone: nothing started. Warm-up sets are not copied; an exercise with only
  warm-ups joins bare. The same exercise twice in the source: once. `plannedSets` above 20 or a range back to front: bare.
- lb and kg: with the unit now kg, a repeated lb target fills the form as 135 in lb and is logged in lb; an exercise the
  kg program holds gets kg targets.
- Changed program: plans come from the program in use (the workout's own day first when it is the same program).
- Stall and range questions do not show without a program day; Swap is not offered (`workout.js:562`). With the
  on-device coach on and three flat sessions: no question, the stall is held in the draft for the next program day, and
  the program is unchanged.
- There are no supersets and no custom exercises in this app.

Numbers (`numbers.cjs`, and the builder's 20 tests, which I ran again in four time zones: pass)
- Weeks are Monday to Sunday in UTC day numbers from local date text, so a clock change cannot move an edge.
- Counted by hand and agreed: nothing done ("3 planned this week", also on a Sunday with all three missed), 1 of 3, an
  extra workout (4 of 4), two records on one slot (2 of 4), a program that starts next Monday (count alone) or started
  mid-week (1 of 2), a day moved mid-week, paused Tuesday and resumed Friday (1 of 2), a missed day done the next Monday
  (last week 2 of 3, this week 1 of 4), a program changed on Monday (last week shows the count alone).
- Streak: rest-only weeks are passed over only for the program in use, from its start, not while it was away; no program
  means no rest weeks. Progress shows the same streak as Home (3 weeks and 3; 334 and 334 with 1,000 workouts; a
  rotation of one workout and 13 days of rest: "4-week streak" and "4 weeks", in a training week and in a rest week).
- The AI coach's count is words only (`coach-ai-data.js:125`); nothing branches on done or planned. An overview written
  before the change keeps its old words. No other caller of `weekCount` or `weekStreak`.
- The card against Progress: workouts 3 and "3 workouts"; average calories 2,006 and "2,006 kcal a day on average, on 5
  logged days"; weight "Down 0.8 lb" and "Down 0.8 lb, 181 lb to 180.2 lb".
- Little data: no row without enough of it (3 weigh-ins with one in the week and one within 7 days before; 4 logged days),
  a first lift is not a best, the streak shows from 2.

Words: no blame anywhere I could reach; a missed week only drops the streak.

Layout and access (375 x 812 and 320 x 568): nothing wider than the screen; no layout shift as the calories land (0);
Repeat is 160 x 44 on Home and 134 x 44 on the summary, where the three actions fit at 320 px; the card's focus ring is drawn round the card; Repeat's name is
"Repeat workout: <name>" (the visible words first); the rows are hidden from a screen reader and one sentence is read.

Speed: with 1,000 workouts (1.6 MB) the line and card take 5 to 7 ms a draw in Chrome on this Mac, 10 ms with 3,000;
Home's load is 150 ms and 235 ms. Repeat from tap to open logger: 159 ms and 220 ms (a program day: 121 and 190).

Files: `tools/verify-project.cjs` passes, with the offline test and the stamp check. `home-week.js` and every script
`index.html`, `history.html` and `workout.html` now load are in the offline list. Order: `home-week.js` comes after the
six files it reads at load (`weekly-sets.js`, `program.js`, `records.js`, `nutrition-data.js`, `nutrition-history.js`,
`progress-data.js`) and before `home.js`; `history.html` has `program.js` before the stats; `coach.html` and
`program.html` load the changed `weekly-sets.js` after `program.js`, and only call the new functions at draw time. The
food read shares Home's database connection with the Nutrition preview: both close it after their own reads, and a
close waits for transactions already made, so neither cuts the other off (read in code; no failed read in any run).

## Not checked

- A real iPhone, the installed app, VoiceOver or TalkBack speech (names and roles were read from Chrome's accessibility
  tree only).
- The phone's real update from 8002f23 through the offline worker (`d3-sw-update`). I served the released app beside
  the new one on the same storage instead.
- Two live tabs at once. The other tab's workout was written into storage by hand, once before the tap and once while
  the logger loaded; the lock between two running pages was read in code, not driven.
- The AI coach online: no key was used and nothing was sent. Its count was checked as code and by its 43 tests.
- A restore of a backup that holds a finished repeat (the record has no new field; `test-backup.cjs` passes).
- Widths above 375 px, and the builder's own browser checks (`ux-return.cjs` and the others in the notes): not run
  again. The two said to fail on 7a35e06 as well (`p-progress-page`, `e-ai-coach`) were not confirmed.
- Midnight with Home left open (Tuesday into Wednesday, Sunday into Monday).
- `assisted-pull-up` and `assisted-dip` have profile pages but are not in `library.html`, so the logger does not know
  them and a repeat would leave them out. Older than this step; I did not follow it.
- One browser at a time: another session's headless browser (`browser-checks-ux-merge`) was still running when I ran
  `probe-last.cjs`, on its own port. I did not stop it.

## Fix check (93fbc44, 2026-12-19)

Checked only S1, S2, C1 to C8 and C10 and the lines changed for them; C9 stays by the lead's ruling. Probes:
`fix-check.cjs` and `fix-check2.cjs` in the same scratch folder, port 8436, made-up data. No app file edited.

**Verdict: all eleven are fixed. No Must, no Should. Three small notes on S2, none needing a change before merge.**

### S1 and C6: fixed
- 320 x 568, a program, one missed workout with the three-line text ("Planned for Friday, December 18. Do it or skip
  it, and today's Full Body opens."): Start workout is at 441 to 489 px and the tab bar starts at 498, so it clears by
  9 px (it was 15 px under). The same on a Wednesday with Monday missed. Two missed: clear by 30 px. Due today: 78 px.
- A long line: every 42-character line I tried ("5 of 6 workouts this week · 12-week streak", "6 of 7 ... 52-week",
  "4 of 4 ... 88-week") stays on one line of 20 px at 320, and so does the shortened "10 of 13 this week · 104-week
  streak"; Start does not move. Nothing is wider than the screen.
- 375 x 667 and 375 x 812 are as before (clear by 105 and 250 px): the rule is by height, 600 px or less.

### S2: fixed, with three notes
- Landing from the card (375 and 320): Stats reads "Last week · Dec 14 – Dec 20, 2026" with no time frame pressed. Every
  figure is that week's, counted by hand from the saved workouts: 3 workouts (3 the week before), 27,540 lb (26,280 the
  week before), 15 sets, 141 reps, 3 personal bests, and the three bests listed are Dec 14, 16 and 18. The card said
  "Workouts 3 of 3, New bests 3". The graph has bars on Mon, Wed and Fri (154, 158 and 159 px once grown), none marked
  as today; a tap on Wednesday lists "1 workout · Wed, Dec 16". Muscles trained above says "Last week · Dec 14 – 20".
- The way back: Week gives "This week · Dec 21 – Dec 27", Week pressed, focus kept on it. 2 weeks, Month and Year go to
  the frame holding today. The Progress tab opens on this week.
- Back and reload: a reload, Back from a workout opened from a bar, Back from Home, and Body then Workout all show Last
  week again, as landed. A Tuesday shows the same week. A link opened nine days later reads "An earlier week · Dec 14 –
  Dec 20, 2026" with the right numbers; a week to come is this week. Show narrowed to a program keeps the week.
- Note 1 (Could): after you choose Week, a reload or Back shows Last week again, because the address still names it
  (`progress-workout-stats.js:111`, the pick at line 158). Muscles trained does the same after its own step. Fix, if
  wanted: take `week` out of the address when a frame is picked.
- Note 2: the Week streak tile stays today's (4 weeks) under the "Last week" heading, as the builder says. It is the
  one figure on that screen that is not the week's.
- Note 3: Muscles trained and Stats move apart: stepping the muscles to this week leaves Stats on last week. Each
  carries its own label, so it reads true.
- Not from the fix: at 320 px "27,540" breaks as "27,54 / 0" in the Weight lifted tile. The released app does the same
  with the same number on This week (67 px tile, two lines in both).

### C10: fixed; nothing above the tab bar moves
- No food logged, no layout shift counted at any size. 430 x 932 (the card ends in view): the row is kept, 166 px.
  375 x 812, 375 x 667, 320 x 568 and 1280 x 800 (the card ends below the screen): the row goes, 142 px.
- The one case where something in the window changes: at 375 x 812 the card ends at 815 px with the row kept and 791
  without, and the next card rises from 831 to 807. The tab bar covers 742 to 804 and is opaque, so the only change is
  in the 8 px strip under it. I compared the two screenshots: the difference is a faint line at the very bottom edge.
- With food, the calories land in the kept place (card 166 px, shift 0).

### C1 to C8
- C1 fixed: a draft written while the library loads is opened, with "You already have a workout in progress, so this
  is it..."; a set logged then goes into that draft (its id kept, one more set).
- C2 fixed: no Repeat on Home or on the summary when no exercise is in the library; shown when one is. No shift.
- C3 fixed: "Pull-Ups 3 sets · 5–10 reps · bodyweight" in Up next and "Bodyweight × 8, 7, 7" under Why this target.
  An exercise that is not a bodyweight one still reads "0 lb".
- C4 fixed: "From the workout you repeated." on the card and in the sheet.
- C5 fixed: the region and heading are named "Last week , Dec 14 – 20"; nothing changed on screen.
- C7 fixed: the left-out line has the quiet bar (`is-note`); a real error after it has the red one again.
- C8 fixed: the comment matches.

### Also run
- `ux-return.cjs` at 430 x 932 and 1280 x 800: 87 steps, all ok, no page error.
- `tools/verify-project.cjs`: passes (21 Home week and Repeat tests).
- Another session's headless browser (`browser-checks-ux-merge`) ran beside `fix-check.cjs`; I waited 200 s for a gap
  and did not stop it. My server on 8436 is stopped.
