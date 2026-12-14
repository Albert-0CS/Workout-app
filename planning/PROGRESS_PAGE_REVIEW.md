# Progress page (track P): review 1, user experience, design principles and accessibility

Reviewer 1 of 2, 2026-12-13. Uncommitted work in `C:\Claude\.worktrees\progress-page` against `main` (`c262570`). No app file was edited.

## Verdict

Close to ready. Body is a clean move: same words, sizes and behaviour as on the Nutrition tab. The switch, the remembered section, the dropdown, the box, reduced motion, 16 px fields, 44 px targets and the Content Security Policy all hold. Three things must be fixed before the owner sees it: two blank buttons on the first screen a new user meets, the calorie target line that disappears on most Monday mornings, and the stimulus figure not being loaded by the page yet. The Workout section delivers every item asked for, but in an order that puts the owner's headline feature (the figure) two to three screens down.

## How it was checked

- Served on port 8322 from a scratch copy of `serve.cjs`. With a cookie, `history.html` gets track S's `muscle-stimulus.js` and `.css` (`170edc7`) as the merge will wire them; `/main/` serves the main checkout on the same origin for a before-and-after of Body.
- Headless Edge with touch emulation at 375 x 812 and 320 x 568: a new user, and a user with 5 weeks of workouts (16, on a program plus one free), 31 days of food with targets, 29 weigh-ins, waist and body-fat readings.
- Real touch taps and drags, frame-by-frame samples of every animation, `prefers-reduced-motion` emulated, the accessibility tree dumped for each section, keyboard Tab order, a contrast and target-size audit, a `securitypolicyviolation` listener on every page.
- The builder's `p-progress-page.cjs` passes all its checks here (with `P_STUB` too), and `node tools/test-progress-page.cjs` passes (15 tests).
- Scripts, logs and screenshots: `C:\Users\alber\AppData\Local\Temp\claude\228ea1fcc1fcb7ea\cf83df4a-635d-45f0-87be-4ad925d334d8\scratchpad\review-p1\` (`r1` to `r6` scripts and logs, `shots\`).

## Must

**M1. The empty-state buttons are blank: teal words on a teal button.**
`history-page.css:4-5` (`.history-page-lead a { color: var(--primary) }`) outranks `.button-primary`'s color. The buttons are built at `history-page.js:163` (Start a workout) and `progress-nutrition.js:89` (Log food), both inside `.history-page-lead`.
Scenario: a new user opens Progress. Workout and Nutrition each show one sentence and a solid teal block with no words (contrast 1.00; `shots\new-375-workout.png`, `new-375-nutrition.png`). It is the first impression of the new tab (P7), at both sizes.
Fix: `.history-page-lead a:not(.button)` on both lines. Add a contrast check on `a.history-start` to the browser check; nothing catches it today.

**M2. The target line disappears whenever every day is under the target.**
`progress-nutrition.js:211-217`: `chart.js` scales the axis to the bars alone, so a target above the axis top is dropped and replaced by a sentence (`:197`).
Scenario 1: Monday, breakfast logged (420 kcal), target 2,300. The Calories graph opens on an axis of 0 to 600 with one tall bar and no line: "Your calorie target, 2,300 kcal, is above every day here." (`shots\edge-nutrition-one-small-day-320.png`). The same holds for protein, carbs and fat. This is the default view at the start of every week.
Scenario 2: a week averaging 1,210 kcal on a 2,300 target is drawn on 0 to 1.5K with full-height bars and no line (`shots\seed-375-nutrition-lowweek.png`). It looks the same as a week on target; the line is missing exactly when the gap is largest (P16).
Fix: an optional value the axis must include. In `chart.js:49` (track D1's file, one line, default unchanged): `niceTicks(Math.max(...values, options.include ?? 0))`, and pass `include: target` from `drawCalories` and `drawMacros`. `niceTop` and the "above every day" sentence can then go. Needs at merge with D1.

**M3. At merge: the page does not load the stimulus figure yet.**
`history.html:12-30` has no tag for `muscle-stimulus.js` or `muscle-stimulus.css`. As the worktree stands the figure stays grey and the legend says "The colours show how much each muscle was trained" (`shots\edge-no-stimulus.png`), which is not true.
Fix (lead): add `<link rel="stylesheet" href="muscle-stimulus.css">` after `history-page.css` and `<script src="muscle-stimulus.js" defer>` before `progress-muscles.js`, and both files plus the `progress-*` files to the offline list (`tools/test-history.cjs:325` names them). The stylesheet is not optional: with the script alone, eight canvases fall out of the figure and run down the page (the builder's own `P_STUB` screenshot shows it). With both in place the figure, legend and fade work at both sizes.

## Should

**S1. Workout: the figure is the headline and sits two to three screens down. Ruling: reorder, do not remove.**
Measured at 375: lead 188, Show 248, Stats 332 to 1,357 (1,025 px tall), the figure at 1,587, All workouts at 2,386, page 3,753 px (4.6 screens). At 320: figure at 1,672 (2.9 screens down), list at 2,440, page 3,807 px (6.7 screens). The first screen of Workout has no picture at all.
Fix, in `history.html:77-129`:
1. Order: Show, **Muscles trained**, Stats, All workouts. At 375 the figure then lands on the first screen.
2. Stats on a phone: the three lead figures as one row of three (as `.stat-strip` already does for Sets, Reps, Personal bests) instead of three stacked cards (`history-page.css:157-167`). Saves about 200 px.
3. Move "Tap one to see its sets, change it or delete it." (`history-page.js:203`) under the All workouts heading; today it points at rows three screens away. Keep "16 workouts since Nov 9, 2026." on top.

**S2. "Show fewer" throws the reader into All workouts.**
`history.html:114-120`: the toggle sits after the list it opens. Opening pushes it 628 px down (16 muscles); tapping "Show fewer" there collapses the list and leaves the button 283 px above the top of the screen, with workout rows under the finger.
Fix: put the toggle between the top three and `.week-rest` (it then never moves), or after collapsing call `toggle.scrollIntoView({ block: 'nearest' })`.

**S3. A past week with no workouts says "No sets that week yet." with a Start a workout button.**
`progress-muscles.js:119-121`, `history.html:110-113`. Starting a workout cannot fill a past week, and the line above already says "No workouts that week." (`shots\edge-muscles-empty-past-week.png`).
Fix: for `offset < 0` hide the box's empty block (the summary line is enough); keep the button for the current frame only. Hide `.week-note` when the box is empty.

**S4. Links meant for workouts open on whatever section was used last.**
`progress-data.js:27-32`. Checked: with Body remembered, `history.html?program=p1` opens Body. The same happens to `workout.html:232` and `:245` ("All workouts" on the summary and deleted screens), `assisted-dip.html:87`, `assisted-pull-up.html:87` and `home.js:158`.
Scenario: weigh in on Body in the morning, finish a workout in the evening, tap "All workouts" on the summary, land on Body.
Fix: in P, a `program` parameter with no `view` opens Workout. Needs at merge: those links become `history.html?view=workout` (D2, D1, H). The tab bar keeps plain `history.html`, so P11 still works.

**S5. Two wrong statistics for a past week.**
- `nutrition-history.js:167-173` drops the window's last day when it was not logged, a rule meant for today. A past week whose Sunday is empty reads "5 of 6" (checked: "0 of 6" for a fully empty past week). Fix: apply the rule only when `window.to === today`; the detail line "today once something is logged" only for the current week.
- `progress-nutrition.js:251-252`: a week with nothing logged but a target in force says "No target. None of these days had a target." Fix: "Nothing logged" there.

**S6. The bars in the box are teal; sets are violet in this app.**
`history-page.css:77` uses `--primary`. AGENTS.md's color system gives sets `--chart-sets` (violet), and the figure above uses the violet ramp. Teal means an action or a selection, and a full teal bar for the top muscle reads as "goal reached".
Fix: `background: var(--chart-sets)`, so figure and list read as one thing.

**S7. Two looks for the same control in one section.**
Stats' time frame is bare pills (`.segmented`, `history-page.css:152-154`); Muscles' is a boxed tray (`.history-periods`, `:109-114`). Fix: build Stats' two pickers with the tray classes.

**S8. With a program chosen, twelve numbers come before the graph.**
`history-page.js:132-141`: six all-time totals (263 px at 375, 451 px at 320), then Stats' six. The lead and the scope line both say "15 workouts since Nov 9, 2026".
Fix: keep the scope line; put the six totals in a closed disclosure ("Program totals"), built like the statistics dropdown.

**S9. Saving a weigh-in has no confirmation on the thing that changed (P1).**
Body got the sheet's rise and the toast's lift (`progress-body.css:143-148`), but the brief names "saving a weigh-in" for a short scale or glow on what changed. Fix: a 200 ms pulse on `[data-weight-headline]` after a save, inside `prefers-reduced-motion: no-preference`.

## Could

- **C1.** The box's line repeats its first row ("Most: Glutes, 7 sets." then "Glutes 7 sets", `progress-data.js:123-124`), and "16 muscles trained" sits under a figure with 18 colored muscles. Make the line "16 muscles trained as a main muscle this week." or drop it.
- **C2.** The fallback legend (`progress-muscles.js:149`) says "colours" (the rest of the app writes "color") and describes colors a grey figure does not have. Make it "The figure is not colored in this copy of the app. The list has the numbers."
- **C3.** After a touch the Statistics heading stays teal until the next tap (`history-page.css:195`, checked). Put the `:hover` rules at `:84`, `:113`, `:195` inside `@media (hover: hover)`.
- **C4.** Day by day at 320: dates wrap to three lines and "Nothing logged" is written four times a row (`progress-nutrition.js:233-240`). One cell across four columns, and "Mon 7" for the day.
- **C5.** "Set your targets on the Nutrition tab to see them here." (`progress-nutrition.js:195`) is a sentence with no link (P7).
- **C6.** One page, two date styles: "Dec 7 – Dec 13, 2026" (`progress-workout-stats.js:150`) and "Dec 7 – 13" (`progress-data.js:60-70`). Use `windowLabel`'s.
- **C7.** `history.html:64-76` ships with Workout pressed and shown. Where `blocking="render"` is not supported, a remembered Body can flash Workout first. Ship all three panels hidden and no button pressed; the script sets both.
- **C8.** A month heading's name runs together: "December 20266 workouts" (`history-page.js:71-72`, from before this run). Add a space or a visually hidden comma.
- **C9.** Workout's empty state is one box on an empty page. The neutral figure above it would give it the "existing anatomy art" P7 asks for.
- **C10.** Stats on 2 weeks and Year: bars are 16 to 23 px wide at 320 to 375. A drag reads every bar, so this passes P6; a tap needs care. From Home, unchanged.
- **C11.** "Logging streak" inside the statistics of a past week describes today, not that week. Show it for the current week only.
- **C12.** Nutrition shows "Reading your food log." for about 50 ms before the cards. Hold that line back 300 ms (P4).
- **C13.** AGENTS.md's History page and Nutrition tab sections and `DESIGN_SYSTEM.md` still describe Workouts | Nutrition, amber and cyan paint, "4 more as a helper" and Day | Body. Lead, at merge.

## What passed

| Asked | Result |
| --- | --- |
| Body, Workout, Nutrition | Three `aria-pressed` buttons in a group named "Progress in"; one panel shown; the address follows; no history entries added. |
| Body moved, works as before | Same data, same steps on `main`'s Nutrition tab and here: identical words, card sizes, controls, field sizes and sheets for the weigh-in (good and bad value), list, edit, goal weight, body fat and its goal, waist, More measurements, a photo, its viewer and the delete question. Only differences: three sentences reworded for the new place, the toast sits just above the tab bar (no add dock here), and focus now lands on a button after a save where `main` dropped it to the page. |
| Day and Body switch gone | Gone from `nutrition.html`; `nutrition.html?view=progress` goes to `history.html?view=body`. |
| Helper sets removed | No "helper" wording in any Progress file or on the page. The legend's "a quarter for the muscles that assist" is the one mention of secondary work, and it is needed. |
| Figure by stimulus, legend, neutral for no sets | Painted on all eight views, turns by drag, grey with "No sets in this period" on an empty frame. |
| Counts are primary only, no half sets | Whole sets as a main muscle; warm-ups left out. |
| Condensed box | Top 3 and one line; the button opens the rest. `aria-expanded`, `aria-controls` and `inert` are right; nothing inside is reachable while closed; height animates 240 ms. |
| Home's graphs here | Stats with last period beside each lead number, the graph with three measures, a tap listing that day's workouts, recent bests. One weight chart, in Body. |
| 7-day graphs | Calories and one macro at a time, Monday to Sunday, a step back to the first logged week. A tap or a drag reads each day against its target; an empty day says "Nothing logged", never 0. |
| Statistics dropdown | Closed by default, five numbers, a button inside the h2, focus stays on it, focus ring 2 px teal. |
| Switch motion (P8) | 220 ms, 16 px slide with a fade, from the side the switch moved toward; no sideways scroll during it; content is in place about 50 ms in. |
| Last section (P11) | Remembered on the device; an address with `view` wins; an unknown `view` falls back. |
| Reduced motion | No slide, no height or bar animation, the sheet opens at once, the figure's colors show at once. |
| Fields, targets, contrast | Every field 16 px, every control 44 px or more, no contrast failure except M1, no sideways scroll at either size. |
| Content Security Policy | No violation on any section, sheet or chart. |
| Reading order | One h1; h2 per card; Tab order follows the screen; live regions on the ranges and status lines. |

## Rulings on open decisions

1. **Is the Workout section too much?** Too long, not too much. Keep every block the owner asked for; fix the order and the Stats cards (S1) and fold the program totals (S8).
2. **Two time-frame pickers (Stats: Week, 2 weeks, Month, Year; Muscles: Week, 4 weeks, Month).** Keep two for now: Stats compares with the period before and Muscles steps back in time. Give them one look (S7). One shared picker is a later change.
3. **Top 3 or a one-line summary in the box.** Top 3 with bars. Drop or reword the line (C1).
4. **A deep link changes the remembered section.** Keep. It is the section the person just used.
5. **Statistics dropdown not remembered between visits.** Keep closed each time; the graphs are the point.
6. **The target line as an overlay drawn by the page.** Keep the overlay; fix the axis (M2).

## Needs at merge

- `history.html`: the two `muscle-stimulus` tags; offline list for those and the seven `progress-*` files (M3).
- `chart.js:49`: the `include` option (M2, D1).
- `workout.html:232`, `:245`, `assisted-dip.html:87`, `assisted-pull-up.html:87`, `home.js:158`: `history.html?view=workout` (S4).
- AGENTS.md and `DESIGN_SYSTEM.md` (C13).

## Decisions worth the owner's attention

1. **The figure and the list can disagree.** The figure counts a quarter for assisting muscles; the list counts main sets only, as asked. In the test week Triceps was the second darkest muscle on the figure and tenth in the list, and two colored muscles were not in the list at all. The legend and the note under the box explain it. If that reads as a mistake on the phone, the choice is: list order by the figure's number, or keep it as it is.
2. **Workout order.** This review moves Muscles trained above Stats (S1). Say so if Stats should lead.
3. **Nutrition lost its long views.** Month, 8 weeks, 3 months, Year and All time, the calories-with-weight graph, highest and lowest day, water and "against your target" are gone, as "simple 7-day graphs" and "simplified statistics" asked. There is now no way to see nutrition beyond one week at a time.
4. **Helper wording remains outside Progress.** The Program builder's Sets per muscle still says "Only helper sets for…" and "4 more as a helper" (`weekly-sets.js:136-151`). "Remove helper sets entirely" was applied to Progress only.
5. **"4 weeks" for muscles, "2 weeks" for stats.** Two different middle frames on one screen. One set for both would be simpler.
6. **Not seen on an iPhone.** Everything above is headless Edge with touch emulation. VoiceOver speech, the sheet above the iPhone keyboard and sticky hover need the phone.
