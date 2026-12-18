# Step D, Library: review 2 (correctness and saved data)

Reviewed 2026-12-17: the uncommitted work in `Workout-app.worktrees/library-joints` against `086b697`. No app file was edited and nothing was committed. Every run below was on a scratch copy.

## Verdict

**No Must.** Saved data is safe: no id, address, saved key or backup shape changes, before or after the table is applied. The table's facts are right for all 211 rows. The script does what it says on a well-formed table.

Seven Shoulds. The two that matter most: the script quietly skips table rows it cannot read, and the table hides a few real choices from the owner.

## What was run, with results

| Check | Result |
| --- | --- |
| Table against the catalog, the 211 profiles and `086b697` (names, primary muscles in order, actions now) | 211 rows, 211 unique ids, 0 differences |
| Counts in the table (93 change, 86 + 7, 17 new, each group's number, the filter table) | All match |
| Data left alone before approval (actions, titles, captions in the worktree against `086b697`) | Identical for all 211 |
| `verify-project.cjs` on a copy, before and after a full apply | 24 PASS lines both times. One failure, step A's: `history.html: missing offline dependency progress-body.css` |
| Dry run, nothing ticked; `--apply`, nothing ticked; dry run, all ticked | 0 files written each time |
| One group ticked, `--apply` | 7 profiles, `library.html`, the catalog, the stamp and the guide list changed. Nothing else |
| Second run | 0 changes |
| All ticked, `--apply` | 93 actions, 4 titles. In 96 profiles only the joint-action line, the caption, and for the 4 titles the `<title>`, `<h1>` and picture text changed. `library.html`: 93 lines out, 93 in, plus the 4 names. Filter counts equal the table's "After" column. 28 actions remain |
| 33 malformed or edited tables | See S1, C1 to C3 |
| 18 deliberate faults | 10 caught (9 by the joint-action tests, 1 by `verify-project.cjs` after an apply), 8 not (S2) |
| Old app (`c262570`) saves 3 workouts, a program and a draft; new and applied versions read them | Workouts, program and draft byte-identical after reading. Names follow the id: Home, Progress, Program and the logger show the new titles. No page error |
| Backup from the old app restored in the applied app; backup from the applied app restored in the old app | Both restore 3 workouts and the program |
| Equipment for all 211 ids, old against new against applied | Same for every id |
| Catalog loader, old against new against applied | Same 211 ids in the same order, same muscle tags, pictures and sections. Actions per exercise: 125/66/18/2 with 1/2/3/4, then 211 with 1 |
| 20 old filter links in the three versions | All open. Results below under "Old links" |
| Library search by the old names | All four still found ("tricep pushdowns", "db press", "kickbacks", "woodchopper") |

Scratch checks: `/private/tmp/claude-501/s/432179624025/scratchpad/r2/check-table.cjs`, `/private/tmp/claude-501/s/432179624025/scratchpad/r2/malformed.cjs`, `/private/tmp/claude-501/s/432179624025/scratchpad/r2/mal2.cjs`, and in `/private/tmp/claude-501/s/432179624025/scratchpad/r2/checks/`: `saved-data.cjs`, `links.cjs`, `draft.cjs`, `stale.cjs`, `catalog.cjs`.

## Should

**S1. The script skips rows it cannot read and says nothing.** `tools/apply-joint-actions.cjs:36`, `:42`, `:44`.
A line that does not start with `|` ends the table, the next row is then taken as the header, and every row after it has no `Id` and is dropped. Measured with all groups ticked:
- one row indented by a space: 71 of 93 applied
- one blank line inside a table: 72 of 93 applied, 21 cards keep several actions
- a header cell renamed: 71 of 93
- a row deleted: 92 of 93

Each time the script printed its normal summary and wrote the files. The joint-action test fails afterwards ("the table has every exercise in the library once"), so it is found, but only after the write.
Fix: in `plan()`, stop with "Nothing was written" unless every library id has exactly one action row, and stop on a table row that gives no id.

**S2. The tests do not look at what the script writes.** `tools/test-joint-actions.cjs:77-90`, `tools/verify-project.cjs:96-106`.
These faults in the script passed every test, and `verify-project.cjs` after a real apply:
- the card's link loses `data-tag` (the exercise then has no joint action in the catalog or the filters)
- the caption is not updated
- the tag key is built wrongly (`movement-action:kneeextension`): the library would show two filters with one name

Also not caught: the catalog loader losing every joint action, Add exercise rows losing their joint-action buttons, "Recent exercises" shown under a picker filter, a wrong target for a forearm entry in the retired list, and the joint action no longer first in an exercise's tags.
Fix: in the "every group approved" test, check for each card that the link's `data-tag` equals its `href` tag, that the key is one the library had before, and that the profile's caption equals the action. In `verify-project.cjs`, check that a joint action's key is its label in lower case with hyphens.

**S3. The tests tie the project to this dated planning file for good.** `tools/test-joint-actions.cjs:61`, `:65`.
- With the file moved or archived, `verify-project.cjs` stops with a file-not-found error (measured).
- A new exercise fails "the table has every exercise in the library once" until a row is added to a table that was approved long before. `NEW_EXERCISES_2026-12-17.md` step 4 does not say so.
- Nothing stops an exercise getting a second action later: `verify-project.cjs:105` only asks for at least one.

Fix: once applied, `verify-project.cjs` checks "exactly one joint action" on every card itself, and the table tests run only while the table exists and has unapplied rows.

**S4. A profile page saved on the phone before the update shows its joint actions in amber, the main-muscle color.** `styles.css:311`.
The worker answers a profile from its saved copy when there is no signal or a slow one, and styles it with the new `styles.css`. The old page has the actions as tags with class `movement-action-tag`; the purple rule is gone, so they fall back to amber. Measured: "Knee Extension" and "Hip Extension" `rgb(255, 179, 77)`, the same as "Quads". It repairs itself on the next visit with a signal.
Fix: keep one rule, `.exercise-tags .movement-action-tag { --tag-color: var(--primary); }`.

**S5. The table hides real choices and words two things loosely.** `planning/JOINT_ACTIONS_2026-12-17.md`. Details under "The table" below.
Fix: split call 1, add the four unflagged choices to "Your call", correct line 8, and reword the Titles heading.

**S6. After the title fixes, the program builder's search no longer finds three of the four by their old words.** `program-setup.js:576` (step C's file).
It matches the typed words inside the name only. Worked out from the code: "pushdowns", "tricep pushdowns", "kickbacks", "cable kickbacks", "db press" and "incline db" found the exercise before and find nothing after. "pushdown", "kickback" and "wood chop" still work. The library and the logger use the shared search and are fine.
Fix at merge: use `window.exerciseSearch` there too, or accept it.

**S7. Needs at merge.**
- Run the script on the merged tree, after the owner approves, not on this branch. It writes `equipment.js`, `tools/test-logger-extras.cjs`, `tools/test-offline.cjs`, `service-worker.js` and `offline-guides.json`, which belong to other steps.
- `AGENTS.md` (step A's) still says: line 13, joint action first among the tags in purple; line 17, results must match every active filter; line 25, Hip Extension as a joint action on every squat, lunge and leg press. All three are replaced.
- The builder also changed `workout.js` beyond the picker (the action line on the open exercise and in the summary). Step E adds a line on a logger target: expect a conflict there.

## Could

- **C1. A change of mind after an apply is refused** until the row's Now cell is edited too (`apply-joint-actions.cjs:93`, `:108`). Measured: "the table says Knee Extension + Hip Extension now, the profile Knee Extension", and nothing else in the table is applied either. Say so in the table's first paragraph, or accept a profile that already has one action as the starting point.
- **C2. A `$` in a new title is mangled** (`:111`, `:112`, `:118`, `:121`). Measured: "Cable $& Kickback" became "Cable Cable Kickbacksamp; Kickback". Use a function as the replacement.
- **C3. The box counts only as `- [x] Approved` or `- [X] Approved`** (`:34`). "approved", `* [x]`, an indented box and `-[x]` all read as not approved. The script does list them as "Not approved yet", so it is visible.
- **C4. The files are written one by one** (`:151`). A stop halfway leaves a profile and its card different, and the next run refuses. Git restores it.
- **C5. The Title column in the action tables is not read.** Only the Titles table is. A "Wrong: ..." cell edited in an action row does nothing. Say so.
- **C6. The two retired pages keep two actions** and a two-action caption (`assisted-dip.html`, `assisted-pull-up.html`). By the rule they would be Elbow Extension and Shoulder Adduction. The script cannot do them: they are not in the library.
- **C7.** `tools/test-logger-extras.cjs:345-346` test the short form "DB" inside a name. The script rewrites them to "Incline Dumbbell Press", so they pass and no longer test that.
- **C8.** Two captions say "Hip extension" with a small e (`stiff-legged-deadlift.html`, `barbell-hip-thrust.html`). Older than this step.
- **C9.** After the apply, typing "hip external rotation" or "supination" in the library search finds nothing (it found Clamshell and the Zottman curl).
- **C10.** The summary's "in N files" leaves out the two files the stamp writes.

## The table

All facts check out. These are judgment only.

**Rows I would change**

| Row | Table says | I would | Why |
| --- | --- | --- | --- |
| `straight-arm-cable-pulldown` | Shoulder Extension | Shoulder Adduction | The owner's words: "elbow toward the hip, lats", and "lat pulldowns are Shoulder Adduction". The table's own meaning of Shoulder Extension, "from in front of you to behind you", does not describe it: the arm never goes behind |
| `machine-pullover` | Shoulder Extension | Shoulder Adduction | The same |
| `dumbbell-pullover` | Shoulder Extension | Shoulder Adduction | The same |

At the least, split call 1 in two: the six rows (five in Changes and Single-Arm Cable Row), and these three. They are different movements and the owner may answer differently.

**Choices the table does not flag**

1. **Machine High Row to Shoulder Adduction** (line 200). It is a row by name and Shoulder Extension today; its page says "pull diagonally down and back". Reasonable, but it is a choice, and it sits inside the pulldown group.
2. **Rows end up in two filters, by the first muscle listed.** Shoulder Extension: Seated Row, T-Bar Row, One-Arm Dumbbell Row, Plate-Loaded Low Row, Underhand Barbell Row, Single-Arm Cable Row. Scapular Retraction: nine others. Near-twins are split: T-Bar Row and Chest-Supported T-Bar Machine Row; One-Arm Dumbbell Row and Dumbbell Bent-Over Row. The same kind of case as calls 5 and 6.
3. **Front raises stay Shoulder Flexion** (line 384). The owner's Shoulder Flexion is a press with the elbow close; his Shoulder Abduction is where he puts the front delt. I would keep Flexion, but he should see it. The Shoulder Flexion filter would then hold four incline presses, one fly, the landmine press, the dip and two front raises.
4. **Hanging Knee Raise to Hip Flexion** (line 264). It leaves the abs filter (Trunk Flexion goes 5 to 4) because Hip Flexors is listed before Abs.
5. **Parallel-Bar Dip, call 2, has a third answer:** Horizontal Adduction, with every other exercise that lists Chest first, the decline presses included. Shoulder Flexion puts a lower-chest exercise in the owner's upper-chest filter.
6. Smaller: Low-to-High Cable Fly moves to Shoulder Flexion because the arms sweep up; High-to-Low Cable Fly sweeps down and stays. Farmer Carry and Suitcase Carry get different actions.

**Wording**

- Line 8: "86 have several joint actions today and keep one". Ten of the 86 get an action they do not have today (four incline presses, Chin-Up, two pulldowns, Pike Push-Up, Seated Barbell Overhead Press, Push Press). "End with one" is right.
- Call 1 and the others do not say which cells to edit for "the other way". For call 1 it is nine cells in two sections, and the No change box.

**Titles: is each one really wrong?**

| Title | Really wrong? | Note |
| --- | --- | --- |
| Tricep Pushdowns to Triceps Pushdown | Yes, misspelled | The fix also drops the plural, which the table calls "not wrong, only uneven" for six other titles. "Triceps Pushdowns" is the smallest fix |
| Incline DB Press to Incline Dumbbell Press | No, a short form | The only one in 211. A tidy-up, the owner's taste |
| Cable Kickbacks to Cable Glute Kickback | No, unclear | Fair: there is a Cable Triceps Kickback. Drops the plural too |
| Cable Wood Chop to Horizontal Cable Wood Chop | No | The page does describe a level pull. The weakest of the four |

No other title is wrong. Ids and addresses stay for all four (checked after the apply).

## Old links

| Link | Before | After the apply |
| --- | --- | --- |
| `?tag=movement-action:knee-extension` | 39 | 31 |
| `#movement-action:knee-extension/movement-action:hip-extension` | 36, both | 54, "Knee Extension, or Hip Extension" |
| `#muscle-group:quads/` + those two | 33 | 36 |
| `?tag=movement-action:hip-external-rotation` | 1 | 5, opens Hip Abduction |
| `?tag=movement-action:forearm-supination` | 1 | 15, opens Elbow Flexion |
| the two forearm actions together | 1 | 15, one step in the trail |
| `?tag=movement-action:spinal-flexion` | 5 | 4 |
| `?tag=muscle-group:back` | 20 | 20 |
| an unknown action | all 211 | all 211 |

## Rulings on the builder's decisions

1. **Two joint actions in an old link match either one.** Accept. No exercise could match both, and an empty page would be worse. Write the exception into `AGENTS.md` line 17.
2. **A retired action opens the nearest one, only once the library no longer has it.** Accept. If the owner keeps Hip External Rotation (call 7), the link keeps working as it is: checked.
3. **Rows that list Lats first are Shoulder Extension (call 1).** Accept for the rows. Not for the straight-arm pulldown and the two pullovers: see above.
4. **The table is the source, one box a group, dry run unless `--apply`, nothing written if any row is wrong.** Accept. S1 is the gap.
5. **Only joint actions the library already has may be proposed.** Accept. Every "other way" in the eight calls is one of them.
6. **A title fix changes words only; the old name stays in `equipment.js` beside the new one.** Accept. Verified: same equipment for all 211 ids, same weight jumps in a saved program.
7. **The script rewrites two test files.** Accept, with S7 and C7.
8. **Retired pages keep their old actions.** Accept for now (C6).
9. **In the catalog the joint action still comes first in an exercise's tags.** Accept. Nothing else that reads the catalog changed: muscle tags, pictures and sections are identical.
10. **Tests hold before and after the apply.** Accept. They do: 8 pass in both states.

## Decisions worth the owner's attention

1. Straight-arm pulldown and pullovers: Shoulder Adduction by your own words, or Shoulder Extension with the rows?
2. Rows land in two filters. Is that what you want, or one filter for all rows?
3. Machine High Row with the pulldowns.
4. Front raises under Shoulder Flexion, next to incline presses and the dip.
5. Hanging Knee Raise leaves the abs filter.
6. The dip: Shoulder Flexion, Elbow Extension, or with the other chest presses.
7. Titles: one is a misspelling, three are a matter of taste. "Triceps Pushdown" or "Triceps Pushdowns"?
8. An old bookmark with two joint actions now shows exercises with either, not both.

## Not checked

- Layout, touch targets, contrast, focus and screen reader use: reviewer 1's part. The builder's own browser check (`d-joint-actions.cjs`) was not re-run.
- A real phone, Safari, and a live app update. The saved-page finding (S4) was measured by putting an old page's tags under the new stylesheet, not by updating an installed app.
- The short time during an update when a new profile page could meet the old stylesheet: reasoned, not run.
- The program builder's search (S6): worked out from the code, not clicked.
- The four new exercises' anatomy and picture briefs, beyond reading them. The TikTok video was not seen.
- The pictures themselves: whether each picture shows the action proposed for it.
- `AGENTS.md` and the other notes for every sentence the new design replaces: three lines found, not a full read.

## Fix check

2026-12-18. Only the fixes in `LIBRARY_JOINTS_FIXES.md` were checked, on scratch copies. No app file was edited.

| Item | State | Result |
| --- | --- | --- |
| Table: the four moved rows | Closed | Straight-Arm Cable Pulldown, Machine Pullover and Dumbbell Pullover are Shoulder Adduction. Parallel-Bar Dip is Elbow Extension |
| Table: counts and boxes | Closed | 211 rows, 0 differences from the library, the profiles and `086b697`. 96 change (86 several to one, 10 one to another, 20 new to the exercise), 115 stay, 4 titles, 28 actions after. All 17 boxes ticked. Every group's number and the filter table match |
| S1, `tools/apply-joint-actions.cjs:25`, `:112` | Closed | Indented row, blank line in a table, renamed header cell and deleted row are all refused with "Nothing was written" and the line named. 0 files changed each time |
| Full apply | Closed | "96 joint actions and 4 titles changed in 105 files (and the two the stamp writes). 115 rows already match." Second run: "0 joint actions and 0 titles changed in 0 files. 215 rows already match." Card links identical before and after, no file added or removed. In the profiles only the joint-action line, the caption and the 4 titles changed |
| S2, the 8 faults that got through | Closed | All caught: the 7 that still apply by `test-joint-actions.cjs`, and the four in the script also by `verify-project.cjs` after an apply. The eighth (recent exercises under the picker filter) no longer exists |
| S3, the dated planning file | Closed | With the table file deleted, 13 joint action tests pass and `verify-project.cjs` gives the same 24 PASS lines, before and after the apply. A second joint action on Leg Press after the apply stops it: "an exercise has exactly one joint action" (`verify-project.cjs:97`) |
| C2, a `$` in a title | Closed | "Cable $& Kickback" is written as typed |
| S4, `styles.css:316` | Closed | An old saved profile's joint-action tag under the new styles is teal `rgb(45, 212, 191)`, the muscle tag stays amber. Today's data and applied, 375 and 320 px |
| `styles.css:324`, `:345` | Closed | All 211 library cards at 375 and 320 px, both states: the link starts at or below the name, points on the name reach the name, the words reach the link, every tag reaches itself, links are 44 px. On a real press the link shows `brightness(1.25)` and goes back to none |
| `workout.css:278`, the menu sheet | Closed | Tags and joint actions each reach themselves once the sheet has opened |
| Summary | Closed, one note | The link starts at the bottom of the name's line. Note (Could): the name's link keeps hidden padding of 13 px under its line (`h3 a` is 47 px tall for a 26 px line), and that strip now belongs to the joint action. The visible name is 26 px of its own tap area plus 8 px above it. The sets under the link are not tappable, so the 18 px the link reaches over them does no harm |
| `workout-sheets.js:337-355`, 375 x 812 | Closed | 24 real taps on four rows (centre, the teal words, left, right, top and bottom edge), today's data and applied: each added its exercise. Typing "hip extension", "shoulder adduction" and "knee extension" lists every exercise with that action. Swap in a program workout: the sheet's button opens the list, a tap on a row's teal words asks "Swap ... for ...?", and the choice replaces the exercise |
| `workout-sheets.js:337-355`, 320 x 568 | Closed | The same 24 real taps, the three typed joint actions and the swap, today's data and applied: all pass |
| `exercise-search.js:85` | Closed | Library search, today's data and applied: "tricep pushdowns", "pushdowns", "db press", "incline db", "cable kickbacks", "kickbacks", "cable wood chop", "woodchopper", "supination", "pronation" and "hip external rotation" each find their exercise. The new titles find theirs once applied. The logger's Add exercise finds the same |

Totals: table 0 problems in 211 rows; styles and tap areas 16 of 16; logger 33 of 33 at each of two sizes and two states; search 49 of 50, the one being a new title searched before the table is applied.

**Nothing broken found. No Must, no Should.** Ready to commit.

Left as they were, none blocking: the summary note above; S6 (program builder search, step C's file); S7 (apply on the merged tree, the `AGENTS.md` text). Not re-checked: a real phone, and the rest of the builder's full run.
