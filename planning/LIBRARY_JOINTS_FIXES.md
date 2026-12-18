# Step D (Library, joint actions): fix round

2026-12-17. Answers `LIBRARY_JOINTS_REVIEW.md` (review 1) and `LIBRARY_JOINTS_REVIEW_2.md` (review 2). Nothing is committed, and the table is not applied in this worktree.

## Findings

| Finding | State | Where |
| --- | --- | --- |
| R1 M1: a tap in the middle of an Add exercise row filtered the list | Fixed. The row is one button again. The joint action is plain teal words; the filter button and its chip are gone | `workout-sheets.js:337-355`, `workout.css:389` |
| R1 S1: the joint action's tap area reached into the name and the sheet's tags | Fixed as proposed | `styles.css:324`, `workout.css:278` |
| R1 S2: half as many rows per screen | Fixed: one line "Knee Extension · Quads · Glutes" under the name. Numbers below | `workout-sheets.js:345` |
| R1 S3: several actions wrap | Not changed, by ruling 8. Gone once the table is applied | |
| R1 S4: documents still say purple | `WORKOUT_LIBRARY_HANDOFF.md:20-22, 30, 32` fixed. The others are step A's: text below | |
| R1 S5: no pressed state | Fixed: brighter while pressed, with and without reduced motion | `styles.css:345` |
| R2 S1: the script skipped rows it could not read | Fixed. It writes nothing unless every library id has exactly one readable row, and names each line it can't read | `tools/apply-joint-actions.cjs:25, 112` |
| R2 S2: faults the tests missed | Fixed. The 7 that still apply are caught; the eighth (recent exercises under the filter) went with the filter | `tools/test-joint-actions.cjs`, `tools/joint-action-check.cjs` |
| R2 S3: checks tied to the dated table | Fixed. The tests make their own table from the library. `tools/joint-actions.json` turns to `oneEach: true` when the table is applied, and `verify-project.cjs:97` then wants exactly one joint action each | |
| R2 S4: amber joint actions on a saved old page | Fixed | `styles.css:316` |
| R2 S5: the table hid choices | Fixed. 13 judgment calls, each with the owner's answer and the cells to edit for the other way | `planning/JOINT_ACTIONS_2026-12-17.md` |
| R2 S6: program builder search | Step C's | |
| R2 S7: merge notes | Below | |

Also fixed from the Coulds, as they took a minute: R1 C5 and R2 C9 (typing "supination", "pronation" or "hip external rotation" finds the exercise that had it, `exercise-search.js:85`), R1 C7, R2 C1, C2, C3, C5, C7 and C10.

**Found while fixing:** after the table is applied, the script would have refused to go back to a retired action such as Hip External Rotation. Fixed (`RETIRED`, `tools/apply-joint-actions.cjs:20`).

**Later list:** R1 C1 (teal words in the Now box look tappable), C2 (sheet words not lined up), C4 (main muscles only in Add exercise, so helpers are not shown), C6 and R2 C6 (the two retired pages keep two actions), R2 C4 (files are written one by one; git restores a run that stops halfway), R2 C8 (two captions say "Hip extension").

## The table

The owner's message of 2026-12-17 was "your poicks of fine. change parellel dips to elbow extension". It is recorded in the table: Parallel-Bar Dip is Elbow Extension, in "Close-grip presses and the dips". The other 12 calls are as picked. All 17 boxes are ticked.

- 211 exercises: 96 change, 115 stay.
- Of the 96, 86 have several joint actions and end with one, and 10 have one and get a different one.
- 20 of the 96 get an action they do not have today.

## Rows per screen in Add exercise

The list's visible height divided by the mean row height.

| | 375 x 812 | 320 x 568 |
| --- | --- | --- |
| Before step D | 8.7 | 5.5 |
| Reviewed version, table applied (review 1's numbers) | 5.4 | 3.2 |
| Now, today's data | 7.8 | 4.6 |
| Now, table applied | 8.5 | 4.9 |

## Results after the last edit

Each was run on today's data and on a temporary copy with the table applied. For the unit checks, both copies had step A's offline list.

| Check | Today | Applied |
| --- | --- | --- |
| `verify-project.cjs` | 25 of 25 PASS lines | 25 of 25, also without the planning file |
| `d-joint-actions.cjs`, 375 and 320 px | 76 of 76 | 76 of 76 |
| Real taps at the centre of every Add exercise row (part of it) | 211 of 211 at each size | 211 of 211 at each size |
| `d-card-taps.cjs` (a tap beside the links opens the card) | pass | pass |
| `s-a11y.cjs`, unmodified | pass | pass |
| 11 other shared browser checks | 8 pass, 3 fail | 8 pass, 3 fail |

- **In the worktree itself**, `verify-project.cjs` still stops at `history.html: missing offline dependency progress-body.css`. That is step A's.
- **The 3 shared failures** are the same on the untouched base:
  - `s-history.cjs`: the deleted screen links to `history.html`, not `history.html?view=workout`.
  - `s-workout-redesign.cjs`: its steps pass, then `offline-guides.json` can't be fetched from a `file:` page.
  - `d2-logger-coach.cjs`: the button reads "+ Addexercise". The assertion was added on 2026-12-17, and step A's `workout.html` has the fix. Without that line, all 58 others pass on both versions.
- **Faults put in on purpose:** 15 of 15 caught.
- **Reviewer 2's list of broken tables:** 22 refused with nothing written. The 12 that were accepted are harmless variants, such as `[X]` or a title row left out.
- **A second joint action added to Leg Press after the apply:** `verify-project.cjs` stops.

## To apply, on the merged tree

```
node tools/apply-joint-actions.cjs            # dry run
node tools/apply-joint-actions.cjs --apply
node tools/verify-project.cjs
```

Expected from the dry run, on this branch's files:

> 96 joint actions and 4 titles would change in 105 files (and the two the stamp writes). 115 rows already match.

`--apply` says the same with "changed". A second dry run says "0 joint actions and 0 titles would change in 0 files. 215 rows already match." The 105 files are 99 profiles, `library.html`, `exercise-catalog-data.js`, `equipment.js`, `tools/joint-actions.json`, `tools/test-logger-extras.cjs` and `tools/test-offline.cjs`. The number changes if a merged branch edits the old titles in those two tests. The actions and titles should not.

## Needs at merge

1. Take step A's offline list in `service-worker.js` (7 progress files), then `node tools/build-exercise-catalog.cjs` and `node tools/stamp-offline.cjs`.
2. Apply the table as above, once, after all branches are in. Add any new exercise only after that: the script refuses while the library holds one the table does not list.
3. Expect a conflict in `workout.js` where step E adds a line to the open exercise (`actionLine`).
4. `--purple` is gone from `styles.css`. Check no other branch uses it.
5. Step C: use `window.exerciseSearch` in the program builder's search, or the old names of three of the retitled exercises find nothing there.
6. Replace this text in step A's documents:

**`AGENTS.md` line 13**, the first three sentences ("Place search tags above the title" to "matches the anatomy figure everywhere."):

> Place muscle tags above the title on exercise cards and profiles, primary muscle groups first and secondary last. Use amber for primary and cyan for secondary, on both library cards and full profiles, so a tag's color matches the anatomy figure everywhere. Put the joint action right under the title as one teal link. Every exercise has exactly one, chosen by its first-listed primary muscle (owner's table, 2026-12-17, `planning/JOINT_ACTIONS_2026-12-17.md`; Parallel-Bar Dip is Elbow Extension by his choice).

and its last sentence:

> Link each joint action to its own facet. In the logger's Add exercise list it is plain words, so a tap anywhere on a row adds the exercise.

**`AGENTS.md` line 17**, after "Results must match every active filter.":

> Joint actions are the exception: an exercise has only one, so picking another replaces the first, and an old link with two shows exercises with either.

**`AGENTS.md` line 25**, the first sentence:

> Tag Glutes as a primary muscle group in every squat, lunge, split squat, step-up and leg press. Their joint action is Knee Extension, or Hip Extension where Glutes is listed first (2026-12-17).

**`AGENTS.md` line 103**: "**Teal** (`--primary`) identifies the main action, links, focus and selection." becomes

> **Teal** (`--primary`) identifies the main action, links, focus, selection and the joint action.

and "**cyan** secondary muscles, and **violet** joint actions." becomes "and **cyan** secondary muscles."

**`planning/DESIGN_SYSTEM.md` line 11**, the second sentence:

> Use teal for actions, focus and the joint action, amber for primary muscles, cyan for secondary muscles and green for workout completion.

**`README.md` line 18**: "violet for the joint action" becomes "teal for the joint action".

## Not checked

A real iPhone, Safari and VoiceOver. A live update of an installed app. The old-page color was checked by putting an old tag under the new styles.
