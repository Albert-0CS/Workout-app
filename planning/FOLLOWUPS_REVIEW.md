# Review: small follow-ups (branch `followups`, uncommitted, base `main` 2dcf8ed)

Reviewed 2026-12-05. Read-only: nothing in the repo was changed except this file.

**Verdict: no must-fix. Safe to commit once the should-fix items are settled or carried.** The four parts do what was asked. No change writes to, or alters, a workout, weigh-in, program or nutrition record. The backup file format is unchanged, so an old backup restores as before and an older copy of the app reads a new backup as before.

## What I ran

- `node tools/verify-project.cjs`: PASS (211 profiles, 4,765 references, 36 history and 32 backup tests, the counts `CLAUDE.md` gives).
- Browser checks against the worktree on port 8112: `s-backup-reminder`, `s-builder-sets`, `s-history`, `s-backup`, `s-data-safety`, `s-setup`, `s-a11y` all pass. `s-home` failed once and passed twice (see Optional 6); it passed on a copy of `main`.
- My own probes (scratch scripts, not kept in the repo): the builder section at 375 and 320 px with the list open (no sideways scroll, no row wider than the list, text contrast 6.7:1 or better, the summary 167 by 44 px); the month step with one session, across a year boundary, with an empty month between, with a period's workouts open, in the sample preview, and with saved workouts out of date order (as after a restore that adds older ones); the reminder with marks from a backup that had no nutrition part, marks whose write failed, the same file restored, an older file restored; the numbers in the under-18 recommendation.
- Mutants, each one changed line in a scratch copy or served over the worktree:
  - Unit tests: 50 mutants of `workout-storage.js` and `weekly-sets.js`, 47 killed.
  - Browser checks: 32 mutants of `home-data.js`, `history.js`, `program-setup.js` and the two style sheets, 26 killed. Two of the six survivors cannot be reached (the month clamp sits behind a button that is already off). The other four are in Should fix 4.

## Must fix

None.

## Should fix

### 1. A backup made without the nutrition part counts as covering your nutrition settings
`workout-storage.js:466-472` (and `home-data.js:164`).

Download keeps `nutrition: null` in the marks when the file had no food part (the food log was still being read, or could not be read). The reminder then treats that the same as a backup with no marks and falls back to dates, so settings saved before the backup never count.

Scenario: you set calorie targets and a goal weight on day 1. On day 3 you tap Download just as Home comes back into view. The file has no nutrition data, and the status line says so. You do not download again. Twenty days later Home shows no reminder, though no backup holds your targets, goal weight, water goal or step goal. My probe gives `null` for exactly this.

Fix: when the marks belong to this backup and their `nutrition` is `null`, count the settings as changed if any are saved (`hasSettings(settings)`). One line and one test. The marks already hold the fact; the code throws it away.

The same hole exists for the food log's own records (`nutritionData.foodBackupDue`, `nutrition-data.js:1947`), from before this branch. Home can close it the same way, by passing "the last file had no food part" and counting any record. Carry that to the nutrition work if you would sooner not touch that file here.

### 2. The "no main sets" line is amber and almost never clears on a preset split
`program-setup.js:669-678`, `program.css:109-110`.

A preset day lists every muscle of its area. Full Body lists 19, and Legs includes Tibialis Anterior, Hip Flexors, Abductors and Adductors. A full push, pull and legs program with 13 exercises still shows, in amber: "No main sets yet for Adductors, Abductors, Lower Back, Tibialis Anterior, and Hip Flexors." The line "Every muscle your days are meant to train has main sets." needs a main-muscle exercise for all 19.

So nearly every real program carries a warning that cannot be cleared by building a sound program. A warning that never goes away stops being read, and it tells you something is missing when Lower Back is trained on every deadlift.

Fix (cheap): draw the line in the normal text colour, as information. Keep amber for the case the note in the vault asked for, a muscle with no sets of any kind. Name helper-only muscles apart, for example "Only helper sets for Lower Back." The count rule does not change.

### 3. Wording of the new builder lines
`program-setup.js:667-675`.

- "Each week, counting the working sets where a muscle is a main muscle." is not a sentence and is hard to read. Suggested: "Working sets each week. A set counts for a muscle when it is a main muscle of the exercise. Sets where it only helps are shown beside it, not added in." For a rotation: "Working sets each 4-day rotation." For your own schedule: "Working sets each time through your workouts."
- "Add an exercise for them on a day, or leave them out." does not say what is left out. Suggested: "Add an exercise for them if you want to train them directly."
- A rotation of one day with no rest would read "Each 1-day rotation" (`planSets` gives `days: 1`; I did not check whether setup lets you make one). Say "Each day" there.

No em dashes, and the reminder line ("Your last backup is 20 days old, and you've added or changed data since.") is fine as written.

### 4. Rules a test does not hold yet
The standard is a test for every new rule, and that breaking the rule fails it. These changes pass every check today:

- `workout-storage.js:472`: a goal weight dated the day of the backup counted from the start of that day in place of its end. No test sets a goal on the backup's own day. The weigh-in twin of this rule is tested.
- `weekly-sets.js:95`: `Number.isInteger` removed, so 2.5 planned sets are counted. Whole sets only is your rule, so pin it: a test with `sets: 2.5`.
- `weekly-sets.js:100`: the muscle's name always built from its key. The test library's labels equal the keys in title case, so the library's own label is never the one that decides.
- `program-setup.js:686`: helper sets added into a row's number. `s-builder-sets.cjs` never has a muscle with both main and helper sets on screen, so "3 sets" and "2 more as a helper" side by side is never checked in the browser. This is the rule you asked for, on the new screen. Seed Flat Bench Press with a triceps exercise and read the Triceps row.
- `program-setup.js:669`: five named against six. The check has 17 and 5 missing, never 6.
- `home-data.js:402`: the reminder is not redrawn when another tab saves a weigh-in. No check covers it.
- `history.js:468-470`: an open period's workouts left open across a month step. With the reset removed, the same row of the other month stays open, and a month with fewer weeks has no such row to read. `s-history.cjs` never steps with a period open (my probe did: the real code closes it).
- `s-a11y.cjs` does not visit the builder's new section. Add it with the list open, so contrast, names and target sizes are held there as they are for the month step.

### 5. The under-18 recommendation (vault, `Nutrition - Targets.md`, lines 136-148)
It meets the brief: it is marked as a recommendation for you to decide, it says nothing is built, the diff touches no nutrition file, and the app still shows the one sentence and nothing else. Its two numbers are right: I ran `calculateTargets` for a count of 15, 160 cm, 50 kg, lightly active, Lose, and got 1,300 kcal at 1 % and 1,460 at 0.5 %.

Two things to add before you read it as a case:

- Say in the note box that you already turned down extra limits under 18 on 2026-12-03, that items 1 and 2 are limits of that kind, and that "no" leaves everything as it is. Today that history is only in the Notes line near the end of the file.
- Item 1 gives its reasons for Keto with no sources. Name them where they exist (`planning/DIET_STYLES_DESIGN_REVIEW.md` verified the sports nutrition position paper, which left adolescent studies out; `planning/NUTRITION_2C_REVIEW_2.md` cites the 2016 paediatric paper on dieting). Mark the rest as not checked, above all "far below the carb range set for that age": no review in `planning/` checked a carb range for that age, and the second 2c review lists the US calorie ranges for teenagers as not verified. I did not check any of these sources myself.

## Optional

1. **Guard the reminder.** `home-data.js:329-341`: `reminderDue` now reads the food part and runs the fingerprint on every drawing of Your data. If it ever threw, `renderBackup` would stop and the Download button would not be drawn. I found no input that makes it throw. A `try`/`catch` giving no reminder costs one line.
2. **Give the marks a version.** `workout-storage.js:388`. A later change to what a fingerprint covers (a new nutrition setting, a change to how a weigh-in is read) makes every kept mark differ, so everyone gets one false reminder 14 days after their last backup. Keep `v: 1` now and ignore marks of another version (the dates then decide). Easy today, awkward once marks are on the phone.
3. **One month of sessions.** With every session in one month both month buttons are off (probe: one session). Hide the two buttons there and keep the month name.
4. **Empty months.** Stepping back stops on each month with nothing logged ("No workouts logged in this range"). Skipping to the next month that has a session would save taps. Leave it unless you want it.
5. **Tapping Month while on Month** goes back to the last session's month. Handy; `AGENTS.md` says "after another range" only.
6. **`s-home.cjs` failed once in three runs** on this branch ("Home order": calendar, food today, body weight and your data missing 500 ms after the page opened), then passed twice, and passed on `main`. Nothing in this diff runs before those sections are shown, so I read it as the check's fixed wait. A wait for the calendar would settle it.
7. `planSets` says `per: 'week'` for a rotation with no cycle (`weekly-sets.js:92, 112`). The builder never holds one (`check` refuses it).
8. The new summary has no open or closed mark (`display: inline-flex`), like the page's other summary. The rows change without being announced when a set is added, which is right for a list this long.

## Rulings on the builder's decisions

| Decision | Ruling |
| --- | --- |
| A device-only key, `workout-optimizer:last-export-marks`, holding fingerprints of the weigh-ins and nutrition settings as the file held them | **Accept.** It is the only way to see a backdated, changed or deleted weigh-in, since a weigh-in has no saved-at time. It belongs beside `last-export`: device state, never in a backup, format unchanged. An older copy of the app ignores it, and if that copy makes a backup later the stale marks are ignored because their time no longer matches (tested). Add and take away gives no reminder (tested, and in the browser). Nothing automatic rewrites the settings, so the fingerprint is stable: every write to targets, goal, water goal, step goal and profile comes from a tap, and each Undo puts back the exact value. |
| FNV-1a, 32 bits, with the text length | **Accept.** It only tells changed from not changed. Two texts of the same length that differ in one character can never collide; otherwise the chance is about 1 in 4 billion per comparison. Key order, unreadable weigh-ins and target order do not change it (tested). Add a version (Optional 2). |
| Dates decide when there are no marks | **Accept for a backup made before marks were kept.** It can give one early reminder (a weigh-in on the backup's own day), which is the safe side. **Not for marks that say the file had no nutrition part:** Should fix 1. |
| `planSets` shares its counting with `weekSets` through `tally` | **Accept.** One rule in one place. The test compares the two outputs for the same sets, and mutants in the shared code are killed. Warm-ups: a program has none to count, and the history path still leaves them out (killed). Helper sets are beside, never added (killed in the unit tests; not in the browser check, Should fix 4). With "Repeat the same workout" both days of a pair are counted, which is right: Upper / lower with 3 sets of bench shows 6 for Chest. |
| A rotation is counted per rotation, not scaled to 7 days | **Accept.** Scaling gives part sets, which you ruled out. The line names the length ("Each 4-day rotation"), so the number is not passed off as a week's. |
| A flexible program is counted once through its workouts | **Accept**, for the same reason. |
| Month step: buttons turned off, not hidden, at the first and last month | **Accept.** The row keeps its place, the focus moves to the other button (tested both ways), and both have names and are 48 px. Year boundaries are right (December 2025 to January 2026 and back). Optional 3 for the one-month case. |
| Reminder wording changed to "added or changed data" | **Accept.** It now covers weigh-ins and settings, and a deletion reads as a change. |
| Under 18: a written recommendation, no code | **Accept**, with the two additions in Should fix 5. |

## Docs

`AGENTS.md`, `CLAUDE.md` and the log line in `planning/PROGRESSION_HANDOFF.md` match the code: the key name, what counts, the fallback, `planSets`, `shiftMonth`, `program.html` loading `weekly-sets.js`, and the test counts (32 backup, 36 history, 4,765 references). One small gap: Optional 5.
