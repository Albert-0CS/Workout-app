# Programs (step C): what the fix round changed, 2026-12-17

Answers `PROGRAMS_VIEW_REVIEW.md` (review 1) and `PROGRAMS_VIEW_REVIEW_2.md` (review 2). Nothing is committed.

## Review 1, Shoulds: all fixed

| Finding | Fix |
| --- | --- |
| S1 empty day | `program-setup.js:679`: a swap is refused like Start, names each empty day and says what to do. Also when no program is in use. |
| S2 Save jumps to the top | `program-setup.js:1170`: the scroll, the open exercise, the open settings and focus stay. |
| S3 controls open out of sight | `program-setup.js:928`: the opened exercise comes into view above the tab bar. |
| S4 "Not saved" bar | `program.css:184`: focus stops above the bar. `program-setup.js:258`: a screen reader is told once. |
| S5 last day | `program-setup.js:1113`: "Back to the week", with a line saying where to start or save. |
| S6 Back into a finished setup | `program-setup.js:205, 1193, 1214`: finished setup steps are passed over. |
| S7 week lines | `program.css:136-138`: 14 px, long names wrap. Sets count and muscles stay 12 px. |

## Review 2

| Finding | Fix |
| --- | --- |
| S1 `writeTogether` | Kept (`workout-storage.js:245`). The code and the two tests come from the r2c diffs. |
| S2 swap day | `program.js:569`: one rule for both schedule kinds. The swap day's workout is not missed later; back on the same day it is still offered. |
| S3 restore words | `home-data.js:165-166, 190, 222-223`: counts the file's saved programs and what was added, and says the current program is kept. |
| S4 edited here | `workout-storage.js:773, 783`: the file's version comes into use and the local one stays under Programs as "... (saved here)", as a program of its own that starts on the day it is first used. A difference in place only (skips, start, time away) is not an edit: the file's place is taken. Restoring the same file again adds nothing. With the box off, the local version stays as it is. |
| S5 tests | All 11 mistakes are caught (`tools/test-programs.cjs`), with swaps at 23:30 and 00:30 in two time zones and a restore closed between any two writes. |
| S6 rollback | No code change, as ruled. |

Exercise search in the builder (`program-setup.js:1006`) uses the shared `exercise-search.js`, so step D's words are picked up. Found by the browser check: "pushdowns", "kickbacks", "db press", "incline db", "ohp", "rdl".

## Coulds

Taken from review 1: 1 (one program opens on its week; the list is at `program.html?list=1`, one tap away), 6, 7, 11, 13, 14, 15, 16.
Taken from review 2: C1, C3 (a file's program that is only saved counts as away from the day of the backup), C9, C10.
Later list: review 1 numbers 2, 3, 4, 5, 8, 9, 10, 12; review 2 C2, C4, C5, C6, C7. C8 is in `nutrition.js`, outside this step.

## Week view, screens high (12 px smallest text, no cut names, no sideways scroll)

| Program | 375 x 812 | before | 320 x 568 | before |
| --- | --- | --- | --- | --- |
| 4 days | 1.16 | 1.12 | 1.69 | 1.60 |
| 5 days | 1.47 | 1.41 | 2.19 | 2.05 |
| 6 days | 1.66 | 1.59 | 2.82 | 2.35 |
| 6 days, 8 exercises each | 1.86 | 1.77 | 2.82 | 2.62 |

## Checks

- `tools/verify-project.cjs` here stops at step A's unlisted `progress-body.css`. On a throwaway copy with step A's seven files listed it passes, 25 PASS lines.
- `tools/mutate.cjs program`: 189 of 189. Storage mistakes: 50 of 56 caught; the other 6 are the ones review 2 called harmless.
- Browser: 16 runs pass, among them `s-backup`, `s-data-safety` and the adapted accessibility, coach and builder checks, with the Programs and fix-round checks at both sizes.
- Update and downgrade against `c262570` in Chrome: 19 of 19 checks pass. The script still exits 1, only because its server refuses `service-worker.js` on purpose, so the offline update itself is not covered by it. Two checks in the reviewer's script had to change. The old app opens the same workout with the same targets but calls it missed, because it can't read `away` (S6), and the run now swaps twice, so `away` holds two stretches.
- Not tested: a real iPhone or Safari.

## Needs at merge

1. List step A's seven `progress-*` files in `shellFiles`, then run `node tools/stamp-offline.cjs`.
2. `writeTogether` and its two tests are the same code as the lift into step A: keep one copy.
3. `about.html:59`: "in Edit program" becomes "on the Programs page".
4. `AGENTS.md` and `DESIGN_SYSTEM.md`: the `workout-optimizer:programs` key, the optional `away` field, the three views and the `?list=1` address, and the `writeTogether` rule.
5. Eight shared browser checks still use the old builder: `s-setup`, `s-builder-sets`, `s-coach`, `s-a11y`, `s-fix2`, `s-fix3`, `s-plate`, `s-review`. Adapted copies exist for three, in `/private/tmp/claude-501/s/432179624025/scratchpad/`: `c-s-builder-sets.cjs`, `c-s-coach.cjs`, `c-s-a11y.cjs`. The other five still need adapting or retiring.
6. Rerun the old-name search once step D's titles are in.
