# UX U5 Reasons to come back: builder notes (2026-12-19)

Branch `ux-return` from 7a35e06, on its own so it can be taken or dropped. Port 8434. Rules only: no AI, no network, no new
storage key, field or store.

## What was built
1. **The line under Home's date** (`home-week.js`): "3 of 4 workouts this week · 5-week streak". Before the first workout it
   says "4 planned this week"; with no program, or on your own schedule, just the count; with nothing to say, no line.
2. **Last week** on Home, Monday and Tuesday: workouts done of planned, new bests, weight trend, average calories. At most
   four rows, each only with enough data; no row, no card. It opens that week on Progress (`?week=<Monday>`).
3. **Repeat workout** on Home's Last workout and on a finished workout's summary, through `start-flow.js` to
   `workout.html?repeat=<id>`.

## One version of the maths
- `weekStreak` moved from `progress-workout-stats.js` and `weekCount` from `coach-ai-data.js` into `weekly-sets.js`. Progress,
  the AI coach and Home all call them.
- **The streak, changed for Progress too:** a Monday to Sunday week the program planned as rest only (a long rotation) is
  passed over. Before, it ended the streak. `history.html` now loads `program.js` for this.
- **The count, changed for the AI coach's "workouts done" words too:** planned = workouts done in the week + the program's
  workouts of that week not done in it. Before, an extra workout, or a swap of program in mid-week, could read "4 of 4" with
  one still to do. Skipped days are left out.

## Decisions
- The card is titled "Last week", not "Your week": beside the line about this week, "Your week" reads as this one.
- It cannot be dismissed without saving something, so it ends after Tuesday.
- A last week with no workouts is not mentioned. The streak shows from 2 weeks.
- Calories need 4 logged days of 7; the target shows only when every logged day had one. The weight trend needs the 3
  weigh-ins Progress asks for, one of them in the week and one at most 7 days before it.
- Calories come last and keep their row from the start (they are read after the first paint), so nothing moves. With food
  alone the card stands under the previews for the same reason.
- **A repeat is not a program day.** It has no program id or day, so it never fills, skips or shifts one, as an empty workout
  does not. It counts in the week and the streak like any workout.
- Exercises the program in use holds get its sets, range and today's target by the rules (and the code coach, when on). One
  that had a target but is in no program now gets the sets of that day. Any other joins as if you added it, with its last
  sets beside it. Warm-ups are not copied; an exercise no longer in the library is left out and the logger says so.
- The stall question ("swap, back off") waits for a program day: its Swap changes one.
- With a workout in progress, Repeat opens the app's start sheet with Resume and Cancel. The address alone opens the workout
  in progress and says so. The logger checks again as it saves.

## Files
New `home-week.js`, `tools/test-home-week.cjs`. Changed `index.html`, `home.js`, `home.css`, `start-flow.js`, `workout.html`,
`workout.js`, `workout-why.js`, `weekly-sets.js`, `coach-ai-data.js`, `history.html`, `progress-data.js`, `progress-muscles.js`,
`progress-nutrition.js`, `progress-workout-stats.js`, `service-worker.js` (list and stamp), `AGENTS.md`,
`tools/test-home-previews.cjs` (Home may load `weekly-sets.js`), `tools/verify-project.cjs`.

## Needs at merge
- Copy `ux-return.cjs` and `h-home-previews.cjs` to the shared browser checks. Run `node tools/stamp-offline.cjs` again after merging.

## Checks
- `tools/verify-project.cjs`: passes, with 20 new tests in `test-home-week.cjs`, run again in four other time zones.
- Browser, all pass: `ux-return` (375, 320; `SIZES='[[430,932],[1280,800]]'` for the wide ones), `s-home`, `h-home-previews`,
  `s-start`, `s-history`, `s-review`, `ux-structure`, `s-a11y`, `s-coach`, `d2-logger-coach`.
- `e-ai-coach` needs `e-fake-server.cjs`, not `serve-check.cjs` (the reviewer's lead ran it: 33 of 33). `p-progress-page`
  had old wording: the copy here is now the one from `browser-checks-ux-merge`.
- `h-home-previews` was updated (Repeat hidden in the sample preview, shown with a saved workout).
- Not tested: a real iPhone, VoiceOver.

## Fix round (review: `UX_U5_REVIEW.md`)
- **S1, C6:** on a screen 600 px high or less the line gives its space back around the calendar. At 320 x 568 with a missed
  workout, Start workout ends 9 px above the tab bar. A line over 42 characters leaves out the word "workouts" ("10 of 13 this
  week · 104-week streak"), so it stays on one line at 320.
- **S2:** Stats reads `?week=` too, so it opens on "Last week · Dec 14 – Dec 20" with that week's workouts, bests and graph, and
  "the week before" beside them. No time frame is pressed then; Week, or any other, goes to the frame holding today. The
  week streak stays today's.
- **C1:** a workout another tab starts while the logger loads is opened, with the "in progress" words. **C2:** no Repeat when
  none of a workout's exercises is in the library. **C3:** "bodyweight", not "0 lb". **C4:** "From the workout you repeated."
  **C5:** a hidden comma between the title and its dates. **C7:** the left-out line is a note, without the red bar.
  **C8:** the comment in `app-navigation.js`.
- **C10:** with no calories to come, their kept row goes when the card ends below the screen; in view it stays.
- **C9:** left as it is: a skipped workout stays out of the count.
- Every one has a step in `ux-return.cjs` (C8 is a comment); C4 and C6 have unit tests too.
- Also changed: `workout.css`, `app-navigation.js`.
