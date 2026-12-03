History stage review, 2026-12-03, by the Fable reviewer

Branch `stage4-history` (worktree `C:\Claude\.worktrees\stage4-history`), seven commits `b8b4105` to `2967ce7`, against `main` at `0e21e58`. Read-only review: nothing in the worktree, the main checkout or the vault was changed except this file. Everything below was run by me with my own data, on my own servers (ports 8641 to 8645, all stopped). Scratch scripts and outputs are in the shared scratch folder, prefix `rev4-`.

## Verdict in short

The definitions are sound, the figure on all 211 profiles is identical to `main`, Home is unchanged apart from the two new links and the agreed change to the personal-best count, and the page is fast. It is not ready to merge as it stands: five defects (one of them a one-line tap-target miss), four small changes that follow from my rulings, and two documentation slips. All are small. Nothing found loses or changes a saved workout: the new page never writes, and the three new scripts do not alter what they are given.

## Must fix before merge

### 1. In a program's view, "New best" on a row contradicts the workout's own summary
`history-page.js` lines 178 to 181 and 230 to 236. When a program is chosen under **Show**, the page works out personal bests from that program's workouts only, both for the row markers and for the "Personal bests" stat. The summary a row opens, the logger, the all-workouts list and the profile judge against every earlier workout. So the one definition is not used everywhere.

Scenario I ran: program workout A (bench 135 x 8), then a free workout (bench 150 x 3), then program workouts B (bench 140 x 5, 135 x 9) and C (bench 140 x 6, squat 62.5 kg after 60 kg).
- All workouts: rows show free "New best", C "New best" (the squat), B nothing. Summaries agree.
- `history.html?program=p1`: rows show B "New best" and C "2 new bests". Tapping B opens a summary with no marker. Tapping C shows one, not two. The stat says "Personal bests: 3".

Fix: work out `personalBests` once from every workout, then keep the records whose workout is in the list shown. Use that for the row markers and for the program's stat. Do the same at `home.js` line 193 (Home has always counted bests inside the program only, on `main` too), so Home, History and the summary say the same thing. Add a test with a heavier free workout between two program workouts.

### 2. A best that is also under the rep range does not fit its set card
`workout.css` line 122 (`.set-card`: `min-height: 80px; aspect-ratio: 1`), `workout.js` lines 1026 to 1031 (the third `<small>`). The card stays square, so with a rating, "Under your 8 to 12 range" and "New best" on it the text spills out: "Set 3" sits above the top border and "New best" below the bottom border, over the space of the next row. This is the usual shape of a best under the heaviest-set rule (140 x 5 after 135 x 8 in an 8 to 12 range), not a rare case.

Measured, text outside the card border:

| Page, width | main (rating + under range) | branch (same + New best) |
| --- | --- | --- |
| Logger, 375 px (card 99 px) | 10 px | 21 px |
| Logger, 320 px (card 81 px) | 19 px | 30 px |
| Summary, 375 px (card 86 px) | 17 px | 27 px |
| Summary, 320 px (card 105 px) | 7 px | 18 px |

Screenshots: `rev4-checks\rev4-logger-best-375.png`, `rev4-logger-best-320.png`. The overflow exists on `main` already; the marker makes it worse and is itself the part left outside. The profile's day view is fine (139 px cards).

Fix: let the card grow with its text. Dropping `min-height: 80px` lets the automatic minimum apply (the grid column is already at least 80 px wide, so a short card stays 80 px or more); cards in a row then stretch to the tallest. Add a browser check for a card with all three lines at 375 and 320 px.

### 3. Coming back from a workout, the list has moved
`history-page.js` line 253 redraws the whole list on every back/forward return, changed or not, and `history-page.css` line 13 gives every month not yet drawn a guessed height of 600 px. After the redraw the months above you are back to the guess, the scroll offset is the same number, and you are looking at other rows.

Scenario I ran (real tap on a row, then Back; the page came from the back/forward cache each time): with 60 workouts over 4 months the first row in view went from `m25` to `m32`; with 300 workouts from `m109` to `m97`; with 1,000 from `m354` to `m348`. It happens every time a workout is opened and closed once the list is longer than about two screens, on any browser that supports `content-visibility` (Chrome, and Safari from iOS 18).

Fix, all three small: (a) on `pageshow` and `storage`, redraw only when what `readWorkouts()` returns has changed (the profile's `history.js` already does this with a JSON snapshot); (b) when it has changed, note the first row in view and scroll it back to the same place after the redraw; (c) give each month its own estimate from its row count (roughly 44 px plus 69 px a row) instead of a flat 600 px, which also stops the page height growing from 31,000 to 81,000 px while a thousand workouts are scrolled the first time.

### 4. The central rule of a personal best has no test that fails when it is broken
The requirement was tests that fail when a rule is broken. I broke rules one at a time in scratch copies (68 mutants against `tools/test-history.cjs`, 48 against `s-history.cjs`). These survive every suite:

- **"Beats your best ever" replaced by "beats your last workout"** (`records.js` `remember`): passes `test-history.cjs` and `s-history.cjs`. No test has a workout that beats last time but not the best ever. (My logger probe has one: 135, then 120, then 125 must not be a best. The code gets it right; the tests would not notice if it stopped.)
- **Home counts no personal bests at all** (`home.js` line 76 returning an empty list): passes `test-history.cjs`, `s-history.cjs`, `s-stats.cjs` and `s-home.cjs`. The only check is a regular expression on the source. `s-stats.cjs` prints "Personal bests 0" in every state it visits.
- **Home's "best" set is simply the first set** (`home.js` line 58): passes `test-history.cjs` (not run against the browser checks).
- **The same exercise twice in one workout** (`records.js` `workoutTops`, either block always winning): passes `test-history.cjs`; the first-block variant also passes `s-history.cjs`.

Fix: add to `test-history.cjs` a dip-and-partial-recovery case and a same-exercise-twice case; add to `s-history.cjs` (or `s-stats.cjs`) a Home check with a known count above zero that includes one same-weight-more-reps best, and the "Recent personal bests" lines. Item 1's test belongs here too.

### 5. The empty state's link is 18 px tall
`history-page.js` lines 218 to 219. "Start a workout" is a bare text link in the lead paragraph: 100 x 18 px measured, against the 44 px rule. Every other new control passes (week buttons 48 x 48, the Show picker 44 px tall, rows 61 px or more, Home's two new links 44 px tall, the figure's turn control 150 x 300). Fix: give it the `history-link` treatment Home uses, or make it a button-styled link on its own line.

## Changes that follow from the rulings (small; do them before merge)

### 6. Show the half instead of rounding it up
`weekly-sets.js` line 61 (`shown`), `history-page.js` lines 105 to 109, `history.html` line 65. See ruling B. Measured on my seed: Lower Back "3 sets" beside "5 sets as a helper" (the count is 2.5); Glutes "4 sets" beside "1 set as a main muscle, 5 sets as a helper" (3.5); and in the builder's own seed Biceps "1 set" from one helper set and Front Delts "1 set" from two. Show "2½ sets", "½ set"; drop ", rounded" from the note.

### 7. Home's Month uses the same weeks as an exercise's Month
`home.js` lines 106 to 112. See ruling C. Replace the 7-day chunks from the 1st with `weeklySets.monthWeeks`; update `AGENTS.md` ("Month (calendar month, weekly bars)") and add a test.

### 8. No "New best" on assisted exercises
`records.js` has no idea of assistance, and a saved weight cannot be negative, so on **Assisted Pull-Up** and **Assisted Dip** the number logged is the help. Ran it: 40 lb of help, then 60 lb of help, is marked a new best; 60 lb then 40 lb (real progress) never is. See ruling A3. Leave those two exercises out of personal bests (one documented list or an `assisted-` test in `records.js`, with a test) until the app can record help as help.

### 9. A way back to the list from a workout
See ruling D. `workout.html` lines 214 and 226: the summary and the "Workout deleted" screen offer only **Back to home**. Opened from History in the installed app, the only way back to the list is the edge swipe. Add an **All workouts** link to `history.html` beside it on both screens.

## Documentation slips (fix with the above)

- `planning/PROGRESSION_HANDOFF.md` line 406: the new log entry has no line break after it, so it and the next entry ("2026-12-03: Home changes ...") are one bullet.
- `CLAUDE.md` line 11: the test summary does not mention the 19 history tests and still says 4,724 local references; `verify-project` now reports 4,761.
- Vault notes that still describe the old state and should change when this merges: `Knowledge Base/3 Exercise Profile/Exercise History.md` line 27 (Month is "4 weekly buckets"), `Vision Board/1 Direction/Current Snapshot.md` line 29, `Vision Board/2 Roadmap/System - Roadmap.md` line 36, `Vision Board/4 Decisions/Decision - Month Definition.md` and `System - Decisions.md` ("to be built"), `Knowledge Base/1 Product/Feature Status.md` line 40, `Knowledge Base/6 Quality/Open Concerns.md` line 15, `Knowledge Base/8 Intelligence/Progression Data.md` line 133 ("simply a heavier top set"). The notes the builder did edit (`Phase 4 - Real History and Progress`, `Programs - Overview`) are accurate.

## Optional, most useful first

1. **The figure's pictures are not in the offline list.** `service-worker.js` lines 35 to 47 save `history.html` and its scripts, but the five turntable pictures are only saved after a page that shows them has been opened online. Ran it with a real service worker and the server stopped: after a first visit to Home only, History opens offline with the list and the numbers right and all eight views as broken pictures (`rev4-checks\rev4-offline-history-375.png`). After one online visit to History or any profile they are saved and it is fine. Fix: add the five files (290 KB in all) to `shellFiles` and restamp.
2. **The Show picker differs from Home's.** `history-page.js` line 165 passes the workouts newest first to `programsIn`, which lists programs "in the order first met" and keeps the last name it reads. Ran it: Home lists `p1, p2`, History lists `p2, p1`; for a program whose saved name changed, Home shows the newest name and History the oldest. Line 171 also leaves out Home's "(1)", "(2)" for two programs with the same name and first date (History showed two identical options). Pass the workouts oldest first and share Home's label.
3. **`?program=` with an unknown id** shows all workouts (right) but leaves `?program=nope` in the address. Drop it with `replaceState`.
4. **Storage breaking while the page is open** (a `storage` event after a good first draw) shows the message and hides the week and the list, but leaves the Show picker on screen (`history-page.js` lines 208 to 213). Hide `[data-scope]` there too.
5. **Wording on other weeks.** The legend ("Amber: a main muscle this week"), the figure's label and the list's label say "this week" while last week is shown (`history.html` lines 60, 61, 63). And week labels carry no year: "Week of Dec 22 · Dec 22 to 28" for a week in 2025, except the one week that crosses the year end. Say "that week", and add the year when it is not this year.
6. **The Home tab mark.** I logged which tab was marked at every animation frame over four loads, one arriving from Home through the page fade: Library is marked for a moment before `DOMContentLoaded`, Home from the first frame on, and the first paint came after that every time. No flash seen. It still rests on that event arriving before the first paint, which nothing guarantees. The cleaner fix is two lines in `app-navigation.js` (read the tab a page belongs to, for example `<body data-tab="index.html">`); do it when that file is free, not now.
7. **A typo you have set aside still holds the best.** A 720 lb typo answered "No, a typo" but not yet fixed stays a "New best" on its row and blocks every later best for that exercise. Home behaved this way on `main` too. Later: leave set-aside workouts out.
8. **Early in a month the Month view is nearly empty.** With a last session on Dec 1 the branch shows Dec 1 to 31 with one session where `main` showed four weeks. That is what a calendar month means and I am keeping it (ruling C), but a previous-month step would be a good later addition.
9. **Marker colour.** `--chart-strength` (#fb7185) is close to `--error` (#f43f5e), so a marked set card has a border much like an invalid field. The Color Language note assigns coral to strength and personal bests, so this is by the book; worth a second look on the phone only.
10. **Smaller test gaps** (each a surviving mutant): a workout name with markup (only the note is tested), the summary link's encoding, two workouts on one day in the list, the redraw on return and on a change from another tab, the storage-error message, the "sets not counted" line, a row without an id, the Month note's date range, a best raising an `alert` (only `<dialog>` is checked), `content-visibility` removed, rows 30 px tall (the tap helper in `s-history.cjs` fails only when both width and height are under 44), 0.01 lb against 0.1 lb rounding, Calves without the soleus, and nothing checks that `history.html` and its files are in `shellFiles`.
11. **Nits.** `weekly-sets.js` line 136 has two statements on one line; that file now also holds program naming and split totals, which its name does not say. `home.js` uses `window.workoutRecords` and `window.weeklySets` with no guard while the other pages degrade without them (safe today because the offline set is saved as a whole). A muscle tagged twice on one exercise would count 1.5 a set (no exercise in the library has that; I checked all 211).

## Rulings

### A. Personal best: the builder's rule stands, with one exception
The rule as built matches Decision - Strength Definition, which says heaviest set "with reps breaking ties". Each choice, with what I ran:

1. **Heavier, or the same weight for more reps; a tie is not a best; the first time is not a best; one per exercise per workout; warm-ups never.** Kept. All confirmed in the logger, summary, History, Home and the profile.
2. **Pounds and kilograms.** Kept. 100 kg against 220.46 lb is a tie, 220.45 is lighter, 220.47 heavier; 220.5 lb after 100 kg is marked in the logger. Comparing to 0.01 lb is right.
3. **Assisted exercises.** Changed: no bests on Assisted Pull-Up and Assisted Dip (item 8). The marker must not praise using more help.
4. **Bodyweight at 0 lb.** Kept: 0 lb x 12 after 0 lb x 10 is a best (reps are the only measure there), and 0 lb x 30 after 10 lb x 1 is not.
5. **Edited and deleted workouts.** Nothing is stored; every page works markers out again. Ran it: after deleting the workout that held the earlier pull-up result, History and the summary both dropped that marker. In the logger, editing the marked set down moved the marker and deleting it moved it back.
6. **Two workouts on one day.** By finish time; one with no finish time counts first. Kept.
7. **A workout dated earlier that arrives later** (a restore; the app has no date field to edit). It takes its place by date, and a later workout can lose a marker it had. Kept: order by training date is the honest one.
8. **Swapped exercises** are judged as the exercise actually done. **The same exercise twice in a workout**: the strongest across both blocks, the first on a tie. Kept (needs its test, item 4).
9. **The marker moving within a workout** when a heavier set is logged later. Kept; it is what keeps the count at one.
10. **Home's count now includes the same weight for more reps.** Accepted: it is what the decision says. On my seed Home went from 2 to 4 this week (bench 145 x 6 after 145 x 5; pull-ups 0 lb x 9 after 8). With heavier-only data every Home number is identical to `main`.
11. **Judged against all your workouts, whatever the program** (item 1). A program's count is the bests that happened in its workouts.

### B. Weekly sets
- **Monday start, primary 1, secondary 0.5, warm-ups out, unknown exercises counted apart and said.** Kept. 4,400 dates checked: every week start is a Monday on or before the date. Sixty-two weeks stepped back in four time zones (Los Angeles, London, Kiritimati, Pago Pago): each step is seven days, across both clock changes and the year end. My hand count from the library tags matched the page for seven muscles, and the paint on all eight views matched the atlas region by region (Upper Back as traps and rhomboids, Calves as calves and soleus). All 21 muscle tags paint something.
- **Rounding: show halves.** Rounding halves up overstates every half and makes one helper set and two helper sets both read "1 set" on the same screen. The page already explains the half. Show "2½ sets" (item 6).

### C. Month
- **An exercise's Month is the calendar month of its last session.** Kept. Week and Year on the same chart also end on the last session, and an exercise not done this month would otherwise show an empty chart. 156 months checked: the weeks tile each month exactly, inner weeks start on Monday, February 2021 is four whole weeks, and 32 months have six bars.
- **Home: align now** (item 7). Both screens say "Month, by week"; today a workout on Monday Dec 7 is in "Week of Dec 1" on Home and in "Dec 7 to 13" on the exercise. It is six lines in a file this branch already changes.

### D. Where History is reached from
No sixth tab; the Home tab stays marked. Doors: **See all workouts** on Home's Last workout card (kept), the Recent stats link when a program exists (kept), and an **All workouts** link on the workout summary and the deleted screen (item 9).

### E. Piece 7 (Programs follow-ups)
Not next, and not on this branch. The three items are listed in Programs - Overview under "Ideas to consider. None of these is a commitment." Keep one for later, after the nutrition steps: the sets-per-muscle check in the template builder, which can now reuse `weekly-sets.js`. Drop suggested exercises and the "who it suits" hint unless the owner asks for them.

## What was checked and held

- **The figure on profiles.** All 211 profiles loaded from the branch and from `main`'s files side by side: stage markup, opening view, tab order, eight arrow-key turns, a tap on the turn control, a real mouse drag and a hotspot click. 211 identical, 0 different. The comparison notices change: four small mutants of `anatomy-turntable.js` were each flagged.
- **The figure on History.** 60 frames a second turning with all 21 muscles painted (54 paint spans in view, 372 in all), also at 6 times CPU slowdown; a repaint for a new week takes about 1 ms. No hotspots, a text list beside it, the view stays where it was turned.
- **Speed.** 1,000 workouts: first paint 80 ms (184 ms with `content-visibility` turned off, as on iOS 17). 5,000 workouts (3.4 MB of storage): 152 ms (764 ms), 27 MB of script memory, 52,000 elements. At 4 times CPU slowdown: 0.31 s and 0.94 s as built; 1.1 s and 4.1 s without `content-visibility`. At normal speed scrolling held 60 frames a second at both sizes. `personalBests` over 5,000 workouts takes 3 ms.
- **The logger.** With 1,000 saved workouts a new set card appears 5 ms after the tap. The rating is still asked, the rest timer starts, a note typed before the set is saved with it, the steppers work, a heavy warm-up is neither marked nor announced, and a set is still logged when `bestsIn` throws or `workoutRecords` is missing. The builder's `s-logger`, `s-logger2`, `s-logger-extras`, `s-required` and `s-edit` pass on the branch.
- **Bad and partial records.** 21 records seeded, 13 readable: 13 rows, the unreadable ones dropped by storage (including a workout with no exercises), no page error, no sideways scroll at 375 or 320 px with an unbroken 300-character name and an 1,800-character note, names and notes as text, rows without an id listed but not linked, and an id of `a&b=c#d e/f?g` opens its own summary.
- **States.** Empty: one heading, the message, three sections hidden. Unreadable storage: "Saved workouts could not be read from this browser."
- **Stats for one split.** My hand-computed seed matched (3 workouts, 3 weeks, 7 working sets, 45 reps, 6,130 lb), the "2 skipped" line matches Home's, and a missing id falls back to all workouts.
- **Regressions.** Home's section order, Food today card, Body weight and Your data are there; all 14 blocks of Home text are identical to `main` apart from the two links and the agreed count. Program page, library, logger start, and the profile's Week and Year views have identical text. `git diff` shows `workout-storage.js`, `home-data.js`, the nutrition files, `app-navigation.js` and `styles.css` untouched; all 20 changed files have LF endings; the worktree is clean.

## Check outputs

- `node tools/verify-project.cjs`: PASS. 29 progression, 18 program, 11 coach, 18 nutrition, 7 lock, 19 history, 21 logger extras, 25 backup tests; 211 profiles; 4,761 local references. The offline stamp is current (`edeaee3fb9`).
- Builder's browser checks, run from scratch copies against the branch on port 8641: `s-history` (five PASS lines; 1,000 workouts at 40 ms), `s-home`, `s-logger`, `s-logger2`, `s-logger-extras`, `s-stats`, `s-edit`, `s-required`: all exit 0.
- Mutation, `tools/test-history.cjs`: 68 mutants, 59 caught, 9 not (two are harmless: always-up rounding equals halves-up on half steps, and matching a saved workout by id only matters for a re-read copy).
- Mutation, `s-history.cjs`: 48 mutants, 31 caught, 17 not (listed in items 4 and optional 10).
- My probes: `rev4-checks\rev4-out-own-history.txt`, `rev4-out-own-logger.txt`, `rev4-out-own-perf.txt`, `rev4-out-own-regress.txt`, and `rev4-out-mutate-browser.txt` one level up.

## Not checked

A real iPhone, Safari and VoiceOver. iOS 17 was approximated by turning `content-visibility` off in Chrome. The drag was a mouse drag in headless Chrome, not a finger. One slip of mine: I ran `node tools/stamp-offline.cjs --help` expecting usage text; the tool ignores arguments and ran, reported "Already current" and wrote nothing (`git status` is clean).

## Verdict

Do not merge yet: fix items 1 to 5, make the four ruling changes (6 to 9) and the two documentation slips, then it is good to merge; the definitions, the figure and the rest of the app are sound.
