# Home previews: review 2 (data safety, what left Home, the new logic)

Reviewer 2 of track H. Scope: the uncommitted work in `C:\Claude\.worktrees\home-previews` against `main` (`c262570`), **as it stands after fix round 1** (water +16 oz / Undo and steps back on Home as one row, the `nutrition-data-changed` listener back in `home-data.js`, review 1's findings applied). No app file was edited.

**Verdict: safe to merge for data. No Must in the code.** One Must is about merge order (M1). An update from the phone's version changes no saved byte, the draft survives, and the older app reads everything afterwards. Four Shoulds, all small.

## What I ran

Everything is in `C:\Users\alber\AppData\Local\Temp\claude\228ea1fcc1fcb7ea\cf83df4a-635d-45f0-87be-4ad925d334d8\scratchpad\review-h2\`.

| Check | Result |
| --- | --- |
| `node tools\verify-project.cjs` | Passes (15 Home preview tests). One run of three failed in `tools/test-food-search.cjs:778`, a timing test of another track, while three browsers were running; it passed alone four times. |
| `h2-update.cjs` (port 8314): main installed in headless Edge with its service worker, a program, 3 workouts (lb and kg, a warm-up, bodyweight, an assisted exercise), a workout in progress, 3 weigh-ins through main Home's form, 2 food entries, a target, 2 x +16 oz through main Home's button; then this worktree at the same address | All ok. Detail below. |
| `h2-reminder.cjs`: the backup reminder with the weigh-in form gone | All ok. |
| `h2-midnight.cjs`: Home left open over midnight | Finding S3. |
| `test-h2-edges.cjs`: 23 extra Node cases for `topLift`, `previousSet`, `changeText`, `lastWorkout`, plus Today / Yesterday in 10 time zones | 18 pass, 5 findings (S2, C1 to C3). All 160 time-zone checks pass. |
| Shared browser checks, copied to my scratchpad and run against the worktree | 5 pass, 9 stop at an element that moved. List below. `s-nutrition.cjs` was run before the fix round only; the lines it stops at did not change. |

**The update, step by step (`h2-update.txt`):**
- First open after publishing still shows main's saved page; the new set downloads; the next open is the new Home. No page error, no CSP refusal at any point (Home, Download, the water row, a same-origin frame, "+", fonts loaded).
- `localStorage`: identical before and after opening the new Home, key for key. The food log (`workout-optimizer-nutrition`, version 1): every store byte for byte the same.
- The workout in progress: the same Resume card, opens in the logger, the draft string unchanged afterwards.
- Nutrition preview: the same numbers as main (1,250 of 2,300 kcal, the three macros, water 32 / 64 oz).
- Last workout preview: "Full Body, Yesterday, 4 exercises, 5 sets. New best: Barbell Back Squat, 230 lb for 6 reps, +1 rep vs last time." Correct: two lifts were bests (squat, and bench at 82.5 kg = 181.9 lb), the heavier one is shown; the assisted set and the warm-up are left out.
- In a browser tab the welcome shows as "Install the app" (data exists). Never in the installed app.
- Download backup under the CSP: 3 workouts, the program, 3 weigh-ins, 2 entries, the water, the target; no draft, no welcome key.
- +16 oz on the new Home, Download a second later: the file holds the new water. Undo, Download: back to the old amount.
- Then main again at the same address: main draws everything, no error, and changes nothing by opening.

## The five questions

1. **Was anything removed the only way to do something?** No, given M1.
   - Weigh-ins: entered on Nutrition, Body in this worktree (`s-nutrition` saves one there) and on Progress, Body in track P's (`history.html` loads `nutrition-progress.js` and `progress-body-ui.js`). One list, `workoutStorage.saveBodyweight`.
   - Water and steps: on the Nutrition day screen, and back on Home.
   - Recent stats (period, weight lifted, sets, reps, streak, personal bests, the chart, "Stats for"): gone from Home; rebuilt in P's `progress-workout-stats.js`. Not in this worktree.
   - "View workout summary" for the last workout: now two taps (the card, then the row), or one from yesterday's day in the strip.
2. **Backup reminder.** Counts as before. A weigh-in saved in another tab shows the line with no reload and takes it away when deleted (a real `storage` event, `home-data.js:319`). Water or food changed elsewhere counts when Home is focused or shown again (`home-data.js:304-306`). Water added on Home is read again at once (`home-data.js:308`). The two shared checks for this stop at the old form; my re-pointed copies (`bc\h2-backup.cjs`, `bc\h2-backup-reminder.cjs`) pass every line, including restore onto a wiped browser.
3. **Storage.** One new `localStorage` key, `workout-optimizer:welcome` (`home.js:108`), written only by Got it as `{ v, dismissedAt, dismissed }`. Device state: not in a backup, not a workout change (`isWorkoutChange`), ignored by main. It is counted in "Your workouts take up" (about 80 characters). No other key, store, field or version changed; H touches no storage file.
4. **Update from `c262570`.** Clean (above). One weak moment: S1.
5. **CSP.** Nothing refused on Home in any state I opened. `s-start.cjs` (Home's start buttons and the sheet) passes with the line in place; Home loads `start-flow.js`, `program.js` and `workout-storage.js` itself, so "+" fetches nothing late there.

## Must

**M1. Publish H only together with P and D3.** Not a code change.
- Scenario: H goes out alone. Recent stats, the week streak, the personal-bests list and the workout chart exist nowhere; "About this app" (`home-data.js:294`) opens a missing page, or the offline page with no signal.
- Also at merge: P's new files and `about.html` must be in `shellFiles` (D3's worker), and the offline set re-stamped.

## Should

**S1. The moment the update lands, Home can open half drawn.** `home.js:233-234`, `home.js:583`; `home-nutrition.js:23` (from `:151`), `:140`.
- How: a page whose HTML came from the old saved set, whose scripts are fetched just after the new worker takes over (`clients.claim`), gets main's `index.html` with the new scripts. I forced exactly that mix (`h2-reminder.txt`, last lines).
- Result: `TypeError` at `home.js:234` (no `[data-last-workout-body]`) and at `home-nutrition.js:23` (no bar in the old water row). No calendar, no workout card (so no Resume button), the Nutrition numbers stay dashes. The data is untouched and the next open is right.
- Likelihood: low (a tap onto Home in the tenth of a second the worker changes). Reasoned from the worker's code, not reproduced by timing.
- Fix: at the top of the page code in `home.js`, when `[data-last-workout-body]` is missing, reload once (`sessionStorage` flag so it can never loop) and stop. In `home-nutrition.js` return early when `[data-food-extra-notice]` is missing. Add a browser check that serves main's `index.html` with the new scripts.
- For the lead: every track that changes a page's markup with its script has the same exposure (the logger most of all). The real cure is in `service-worker.js` (track D3).

**S2. "vs last time" rounds to 0.1 while the weight beside it shows 0.25 steps.** `home.js:61`, `home.js:66`.
- Scenario: 40 kg last time, 41.25 kg now. The card says "41.25 kg × 8" and "+1.3 kg vs last time".
- Fix: round and print the change to 2 decimals, as `setText` does since the fix round (`home.js:16`); treat under 0.005 as the same weight. Update the two test lines.

**S3. After midnight Home is half on the new day.** `home.js:608-615` (no redraw when the app comes back into view).
- Scenario: the installed app stays in the background overnight. In the morning the Nutrition card has rolled over (0 kcal), but the title, the strip, the workout card and "Last workout: Today" are yesterday's (`h2-midnight.txt`). The strip and title were stale on main too; "Today" on the card is new.
- Fix: `document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible' && iso(new Date()) !== view.today) renderDashboard(); })`.

**S4. Two sentences in Your data name a place that moves.** `home-data.js:57`, `home-data.js:202`: "…from Nutrition, Progress" and "…Import photos in Nutrition, Progress".
- After P's merge the photos are on Progress, Body. Change both to "Progress, Body" at the merge (wrong on main already, since the tab is labelled Body).

## Could

- **C1. "New best" beside "Same as last time".** `home.js:30` against `home.js:62`. `records.js` calls 0.01 lb more a best; the anchor calls under 0.05 "the same". Seen with 100 kg after 220.45 lb. S2's fix closes it.
- **C2. The sets line counts a set `records.js` would not** (0 reps, a bad unit). `home.js:11`, `home.js:87-88`. Use `records.counts` for the count. Saved workouts should not hold such sets, so it is cosmetic.
- **C3. A saved workout with no exercises reads "Warm-ups only".** `home.js:97`. Say "No sets logged" when there are no exercises at all.
- **C4. A workout finished in another tab does not refresh the reminder line** until Home is drawn again (the same on main). `home-data.js:319`: call `updateReminder()` for every workout change, not only the weigh-ins key.
- **C5. A storage event rebuilds the Last workout heading** (`home.js:248`), so keyboard focus on that link is lost when another tab saves. Keep the link when its `href` is unchanged.
- **C6. Someone with food logged but no workout** still gets the "Welcome" introduction (`home.js:169` reads workouts only). Minor.

## Shared browser checks that now stop on Home

None shows a real regression. Each stops at an element that moved; the lines before it pass.

| Check | Stops at | Why | What to do |
| --- | --- | --- | --- |
| `s-backup.cjs` | 333-357, 409 | Home's weigh-in form | Save and delete through Progress, Body (or `workoutStorage`); my copy passes the rest. |
| `s-backup-reminder.cjs` | 17-21, 51-52 | Home's weigh-in form | The same; my copy passes every line. |
| `s-progress.cjs` (run by `s-nutrition.cjs`) | 116-118 | "Home shows the weigh-in", Save weight on Home | Drop the Home half; P owns the rest. |
| `s-day-extras.cjs` | 427, and its Home parts after it | The steps cell is now the link itself, and its name ends ". Enter steps" | Re-point the Home selectors; until then Home's refused add and repeated Undo are not browser-checked (my update run covers add and Undo once). |
| `s-history.cjs` | `.last-workout-all` | "See all workouts" is now the card's link | Tap `[data-last-workout] a.home-preview-link`. |
| `stage4-merge-home.cjs` | 22-26 | "See all workouts" and Home's chart | Retire, or move to Progress (P). |
| `s-stats.cjs` | `[data-stats-scope]` | Stats moved | P. |
| `s-workout-redesign.cjs` | 78-89 | Home's stats chart | P. |
| `s-a11y.cjs` (Home lines 704-707) | water row "named image", "Enter steps", and the title link measured as 147 x 25 | Steps is a link now; the tap target is the card, through the link's cover | Update the three expectations. Its other failures (picker and select text at 14 px, the offline tab bar) are in other tracks' files and fail without H too. |

Passing unchanged: `h-home-previews.cjs`, `s-home.cjs`, `s-data-safety.cjs`, `s-start.cjs`, `s5-flows.cjs`.

## Edge cases of the new logic (all in `test-h2-edges.cjs`)

- **kg and lb mixed:** the top lift is by real weight across units and inside one exercise; the change is given in the top set's unit.
- **Bodyweight:** "Bodyweight × 11", reps compared; weight added or removed reads "+25 lb" / "−25 lb"; any weighted set outranks a bodyweight one unless the bodyweight set is a best.
- **Assisted:** never the top lift or a best; still counted in exercises and sets.
- **Warm-ups:** never the top lift, never "last time", never counted.
- **Set aside (typo):** the last workout set aside is shown with no best and nothing compared; an earlier one neither blocks a best nor is "last time". Before the question is answered the typo stands, as on every page.
- **No working sets:** no lift line; "Warm-ups only" (C3).
- **Unknown or retired exercise:** a readable name from its id; no link when the library does not list it.
- **The same exercise twice in a workout, two workouts on one day, old workouts with no finish time, a workout in progress with no id:** all correct.
- **Today / Yesterday:** correct on the days the clocks change in Los Angeles, New York, London, Dar es Salaam, Kolkata, Auckland, Lord Howe, Kiritimati, Pago Pago and St. John's. A workout dated after today (logged, then a flight west) shows its date, never "Today".

## Needs at merge

- M1 (order), S4 (two sentences).
- `AGENTS.md`, Homepage: it still says the weigh-ins are Home's, describes Recent stats and Body weight, and the two-row water and steps.
- `tools/test-history.cjs` is edited by H and P in different places; both sets of assertions hold against both worktrees.

## Decisions worth the owner's attention

1. **Your weight is logged on Progress, Body only.** Home no longer has the form or the "up 0.4 lb since" line.
2. **Stats, streak and personal bests live on Progress, Workout.** Home shows one top lift from the last workout.
3. **The card's lift:** a new best outranks the heaviest set, so a light lift can be the one shown, labelled "New best".
4. **"Last workout" goes by the workout's saved date,** not the time it was finished. I did not check which day the logger gives a workout that runs past midnight; if it is the start day, such a workout reads "Yesterday" minutes after you finish it.
5. **In Safari you will see "Install the app" on Home until you tap Got it.** From the Home Screen icon you never see it.
6. **The first open after the update still shows the old Home;** the next open is the new one. This is how every update has worked.
