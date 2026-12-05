# Review: body-fat goal, and lean and fat mass lines (2d small step, D73)

Date: 2026-12-05. Branch `nutrition-run`, uncommitted changes on `main` at `2dcf8ed`. Read-only review; no repo file was edited except this one.

## Verdict

One must-fix (a wrong sentence in an ordinary situation), six should-fix, a few optional. Storage and backup are sound: no existing record is read differently or written, no IndexedDB version change, an old backup restores exactly as before, and the app on `main` reads a new backup without counting or keeping the new key.

## What was run

| Check | Result |
|---|---|
| `node tools/verify-project.cjs` | PASS (84 nutrition tests, all other suites as listed in `CLAUDE.md`) |
| `s-fat-goal.cjs` on port 8111 | PASS, 36 checks, 375 and 320 px |
| `s-backup.cjs`, `s-data-safety.cjs` | PASS |
| `s-a11y.cjs` | FAILS at "profile, Month: .history-month-name is a live region". Not this change: that class exists only in the `followups` worktree, and the check file was edited for it today. The run stops there, so it never reaches the Nutrition part. It has no Progress checks in any case. |
| `s-nutrition.cjs` | PASS (it runs `s-progress.cjs` and `s-day-extras.cjs` too) |
| Reviewer's scratch browser run (375 and 320 px) | Card and goal sheet: no sideways scroll, nothing clipped, every button 44 px or taller (Done 62 x 44, Save goal 52 tall, Clear goal 44, the field 48). The refused field has `aria-invalid`, is described by its error, and keeps focus. Each of the 3 charts is `role="img"` with a name, takes focus, and reads each point with the arrow keys in a `role="status"` tip. No page errors. |
| `main`'s `nutrition-data.js` reading a new backup part | `fatGoal` ignored: 0 skipped, the other 4 settings kept, the body-fat reading kept. An old part reads identically in the old and new code. |
| Scratch mutations of the new rules (48) | 38 caught by the unit tests, 1 equivalent, 9 not caught (S5). |

## Must fix

### M1. "Your weight trend is moving away from this goal." when you have already passed the goal's weight

`nutrition-data.js:1670` (`fatGoalReport`), words at `:1634`.

The goal's weight comes from the lean mass at your latest reading, which may be up to 30 days old. The date is then projected from today's weight trend. If the trend has already gone past that weight in the right direction, `projectGoal` sees the goal behind you and answers `away`.

Seen in the browser: daily weigh-ins falling 0.5 kg a week, one reading of 20 % taken 25 days ago, goal 19 %. The page shows a weight trend of 79.5 kg, then "1 point to go", "With your lean mass held, that is about 80.2 kg: about 1 kg of fat to lose.", and "Your weight trend is moving away from this goal." You are doing exactly what the goal asks and the app says the opposite. Anyone who logs body fat every few weeks reaches this near the end of a cut.

Fix: before calling `projectGoal`, compare the way the weight had to move at the reading (down when `changeKg > 0`) with where the trend is now. If the trend is more than 0.5 kg past `goalKg` in that direction, give a kind of its own with no date, for example "Your weight is now under the weight for this goal. Log your body fat to see where you are." ("over" for a gain goal). Keep `away` for a trend that really is moving the wrong way. Add a unit test with a reading older than the latest weigh-in (none exists: see S5).

## Should fix

### S1. A goal exactly 0.5 points away can read "0.5 points to go" or "You're 0.5 points past your goal."

`nutrition-data.js:1647`: `const left = percent - fat.percent;`

Plain subtraction of two one-decimal numbers. For 8 of the 1,132 pairs exactly 0.5 apart the result is a hair over 0.5: 3.9 and 4.4, 7.8 and 8.3, 15.6 and 16.1, 31.7 and 32.2, each way round. The rule says within 0.5 points is at the goal. With body fat 15.6 % and a lose goal of 16.1 % the card says "You're 0.5 points past your goal."

Fix: `const left = round1(percent - fat.percent);` (both inputs are already to one decimal). Add 15.6 against 16.1 to the at-goal test.

### S2. The guard runs only when you tap Save, so a goal under the line can still show a countdown

`nutrition-progress.js:381` is the only call of `fatGoalGuard`. `fatGoalReport` never checks it.

Three ways to hold a lose goal under the line and above nothing:
- Body fat 7 % (male), goal 7 % is allowed (the same as now). The next reading is 9 %: "2 points to go", a weight, and "around Dec 29, 2026".
- A calipers reading of 7 % allows a goal of 7.5 %. The next reading is by smart scale at 14 %.
- A backup file with `fatGoal: { percent: 3, ... }` passes `checkFatGoal` (3 to 60) and is shown with a date.

Fix: give `fatGoalReport` the sex, and when `fatGoalGuard({ percent, nowPercent: fat.percent, sex })` refuses, show the points line and one sentence in place of the weight and date lines, for example "This goal is under 8 %, lower than the app sets targets for. Change it to see a weight and a date." The file check can stay as it is, like the weight goal's.

### S3. The mass charts draw a 0.3 kg change as a fall from the top of the chart to the bottom

`nutrition-progress.js:328-335`: no `min` or `max` is passed, so each axis fits its own values.

In the builder's own screenshot the lean axis runs from 66.3 to 66.6 kg and the line crosses the whole chart. In the reviewer's run it is 64.0 to 64.4. No body-fat method can measure a change that small, and the chart makes it the main thing you see. The fat chart beside it has a different scale, so the two slopes cannot be compared.

Fix: keep two charts, each around its own values, but give both the same span, at least 2 kg (converted for lb): `span = max(2 kg, the wider of the two charts' ranges)`, then `min` and `max` as each chart's middle less and plus half the span. `renderLine` already takes `min` and `max`. A kilogram is then the same height on both charts.

### S4. "Lean mass, 63.9 kg" from months ago, under a line that says lean mass cannot be shown

`nutrition-progress.js:327` and the chart name at `:334`.

`showMass` needs 3 readings with a weigh-in near them, not the latest one. With three such readings in August and a new reading today with no weigh-in within 30 days, the card says "Log a weigh-in within 30 days of your reading to see lean and fat mass." and, right below, "Lean mass, 63.9 kg" with no date. Seen in the browser.

Fix: when the last mass point is not the latest reading, date the label ("Lean mass, 63.9 kg on Aug 15"). In the usual case the label repeats the card's own number, which is fine.

### S5. Rules with no unit test

`tools/test-nutrition.cjs:1996-2141`. Each of these changes to `nutrition-data.js` leaves all 84 tests passing:

1. `atGoalPoints` 0.5 changed to 0.6: nothing checks that 0.6 points away is "to go".
2. "Past" changed from more than 0.5 to 0.5 or more: the at-goal loop gives each goal the direction that cannot be past it.
3. `makeFatGoal`: a goal equal to your body fat now given as `gain` instead of `lose`.
4. `fatGoalGuard` with no body fat now letting everything through.
5. The words for `flat`, `far` and the near-the-goal-weight case: none is tested.
6. The date worked from the weight paired with the reading in place of today's trend: the only dated test has a reading one day old.
7. `massPoints`: `weightDay` set to the reading's day: every test weighs in on the reading's day, so "nearest, before or after" is not tested for the lines.

Also `:2137-2139`: the "older copy of the app" check filters `['profile', 'goal', 'waterGoal', 'stepGoal']` against an object whose only key is `fatGoal`. It cannot fail. Freeze `main`'s settings loop as `tools/test-day-extras.cjs:24` does for water and steps, and run a file with `fatGoal` through it.

### S6. "Lean mass down 0.3 kg since Nov 21" from readings that say no change

`nutrition-data.js:1569-1571` (first commit's code; it now sits above a chart that shows the same thing). See the open question below for the cause and the ruling. Fix: under 0.5 kg (the rule in kg, in every unit) say "Lean mass about the same since Nov 21". Add the number to `progressSettings`.

## Optional

1. `nutrition-progress.js:360`: "Set a goal as a body fat % to see how far you have to go, and the weight that is with your lean mass held." The second half is hard to read. Suggested: "Set a goal as a body fat % to see how far you have to go and what you would weigh there, with your lean mass held."
2. `nutrition-progress.js:339`: add that the line runs behind the readings, so the gap between line and dots is explained: "Dots are the readings. The line follows your body fat trend, so it runs behind them."
3. `nutrition-progress.js:322, 334, 339`: a reading saved with no method (a file can hold one) gives "From each method not given reading" and "Lean mass from 3 method not given readings". Use "From each reading" and "from 3 readings" when there is no method.
4. `nutrition-data.js:1554`: `bodyFatReport` pairs readings with every weigh-in, including one dated after today, which `weightReport` leaves out. First commit's behaviour; the lines and the goal's weight now use it too. Filter to `day <= today` when `today` is given.
5. `home-data.js:270`: the list of setting keys is typed out a second time. `nutritionData.backupSettings` is the same list and would not go stale.
6. `s-fat-goal.cjs` is not run by `s-nutrition.cjs` (`s-progress.cjs` and `s-day-extras.cjs` are). Chain it, and add the M1 state, an at-goal state, a gain goal and the other-method note to it.
7. `nutrition-data.js:1631`: "so it won't set it" has two different "it"s. The weight goal's refusal has the same words, so change both or neither.
8. Record D94 to D99 as ruled below in `Nutrition - Decisions.md`, and change the two "Not built yet" lines in `Nutrition - Weight Tracking.md` (lines 81 and 82).

## Rulings on D94 to D99

| | Proposal | Ruling | Reason |
|---|---|---|---|
| D94 | A separate `settings.fatGoal` key | **Keep** | The weight goal's record is not touched, so existing data cannot change. The app on `main` reads only its own four setting keys: run against a new file it skips nothing and counts nothing. Both goals can stand together, and the cleared marker works as D66's does. |
| D95 | Progress in points, plus a weight of lean / (1 - goal) | **Keep, with S1** | "Points" avoids a percent of a percent. The weight is D77's guard run backwards, so the two always agree: a weight goal set at that weight gives exactly this body fat. The maths is right in kg and lb (checked: 80 kg at 20 % to 15 % is 75.3 kg and 4.7 kg; 176.4 lb gives 166 lb and 10.4 lb). |
| D96 | The date from the weight's weekly change | **Keep, with M1** | Body-fat readings are too few and too noisy for a pace of their own, and the Weight Tracking note already says the date uses the same 28-day rule. The sentence states its assumption ("with your lean mass held"). The fresh weigh-in and the 30-day limit on the reading are right. It must not say "moving away" once the weight has passed the goal's weight. |
| D97 | Refuse a goal under 8 / 16 / 12 % when it is under your body fat now | **Keep, with S2** | The same lines as D54 and the same exception as D65 (a goal back up toward the line is not losing). The same at every age, as D52 directs. The rule has to hold when the goal is shown as well as when it is saved, or it is easy to step around. |
| D98 | Two charts, each on its own axis | **Keep two charts; change the axes (S3)** | One axis from 15 to 65 kg would flatten both lines, so two charts is right. Each fitting its own values is not: it magnifies changes too small to measure and gives the two charts different scales. Same span on both, at least 2 kg. |
| D99 | A reading counts only with a weigh-in within 30 days | **Keep, with S4** | One pairing rule for the number (D67) and the line, and each point's tip names the weigh-in used. A tighter window for the line would hide points the card's number still uses. |

## The open question: should the lines come from the readings?

**Ruling: no. Keep the line as weight trend x body-fat trend. Do not draw it from the readings. Two conditions: S3 (the axis) and S6 (the sentence).**

What was measured (true lean mass held flat at 64 kg, weight falling, exact readings):

| Case | Dots (from readings) | Line (as built) |
|---|---|---|
| Weigh-ins for 40 days before the first reading, a reading a week, 0.5 kg a week | flat, within 0.12 kg | falls 0.29 kg, then runs level |
| The same at 0.75 kg a week | within 0.11 kg | falls 0.53 kg |
| The same at 1 kg a week | within 0.28 kg | falls 0.62 kg |
| A reading every 14 days, 0.5 to 1 kg a week | within 0.3 kg | falls 0.16 to 0.36 kg |
| A reading every 30 days | within 0.3 kg | within 0.11 kg |
| Weigh-ins and readings start the same day, 0.5 kg a week | rise 0.57 kg | within 0.17 kg |
| Readings with scale noise of 1.5 points either way | swing over 2.6 kg | swings over 1.65 kg |

So the builder's 0.3 kg is right for the ordinary pace, and it is 0.5 to 0.6 kg at the fastest paces with weekly readings. The cause: the body-fat trend starts on the first reading with no lag and then falls behind, while a weight trend that has been running for weeks already has its lag. The fall happens once, over the first three to five readings, and does not grow.

Why keep it:

1. **The card's numbers must multiply out.** Body fat shown, lean mass and fat mass are weight trend x body fat shown (D67). Lean plus fat equals the weight trend on the weight card, to the decimal. The weight goal's guard (D77) and the new goal's weight both hold that lean mass. A line from the readings, or a smoothing of the dots, ends on a different number from the card's, and one of those sums stops working every day, to remove a lag that shows once.
2. **Raw readings are worse.** One scale reading 1.5 points off moves lean mass by 1.2 kg. Joined dots swing over 2.6 kg where the line swings over 1.65.
3. **The dots are not the truth either.** Each dot is a raw reading times a weight trend that runs behind the scale, so in a cut the dots sit about 0.5 kg high. When weigh-ins and readings start together it is the dots that drift (up 0.57 kg) and the line that holds.
4. **The size.** 0.3 to 0.6 kg is under what any of the four methods can measure.

What must change, because the lag is real: the chart must not draw it as a plunge (S3), and the card must not state it as a fact (S6). The note under the charts should say the line runs behind the dots (optional 2). At 0.75 to 1 kg a week with weekly readings the lag can pass S6's 0.5 kg, so S6 lowers the risk and does not remove it. If the owner later wants the line to follow its own dots exactly, that is a change to D67 (what "lean mass" on the card means) and to the guard's lean mass, and belongs in its own decision, not this step.

## `s-nutrition.cjs`

PASS on port 8111 (exit 0, 857 lines, no failed check and no page error). It runs `s-progress.cjs` and `s-day-extras.cjs`, so the first commit's Progress view and the day screen still behave as before with this change in place.
