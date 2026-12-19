# UX release: fixes after the final review (2026-12-19)

The Should and Could findings of `UX_FINAL_REVIEW.md`. No storage key, store, field or backup format changed.

| Finding | Result | Where |
| --- | --- | --- |
| S1 | The header of every sheet (food, Body, the logger's pop-up, the share card) is sticky, with the sheet's own background and the grabber on it. A long sheet can be dragged once scrolled. | `nutrition.css:138`, `workout.css:244`, `sheet-motion.css:31` |
| S2 | In the installed app a profile's back link row ends with History ↓. The exercise names in the finished workout's summary already opened `#history` at 44 px (`workout.js:2056`); this is now checked. Home stays today only. | `app-navigation.js:277`, `styles.css:288`, `:388` |
| S3 | The logger's and Program's way back look as `.app-back`. They do what they did. | `workout.html:52`, `program-setup.js:596` |
| S4 | With "may clear" the card's first line ends at "this browser". The photos line is no longer in the card; it stays in the message after Download and in the Photos row under the card. | `home-data.js:244` |
| S5 | One line under step 1, only in a phone browser that is not the installed app. | `first-run.js:152` |
| C1 | One rule for every closed part: teal 14 px words, then a chevron. About and the AI Coach page keep their full-width rows. | `styles.css:511` |
| C2 | The goal is "maintain" in every label and reason. "Holding steady" stays: it describes a weight trend, not the goal. | `nutrition-data.js:1454`, `:1466`, `first-run.js:163` |
| C3 | Done leaves a view; Cancel leaves a pick or a question. Close and ✕ are gone from sheets, the photo viewer, Add exercise and the chart's list. | `workout-sheets.js:302`, `workout.html:274`, `:291`, `nutrition-photos.js`, `history.js:240` |
| C5 | A new view in an open sheet slides in under its header, from the left on Back. The first view and a redraw stay still. | `sheet-motion.js:334`, `nutrition.js:1029`, `progress-body-ui.js:189`, `workout-sheets.js:345` |
| C6 | After Save the sheet stays until the program setup is there, so Nutrition does not show in between. "Targets saved" is still not shown on that path. | `nutrition.js:194`, `:2591` |
| C7 | The goal is not asked again after the first run. It is still asked when the answers rule it out (losing at a low body fat). The saved record is byte for byte the older app's. | `target-steps.js:7`, `nutrition.js:2262`, `:2338` |

C4 was not asked for.

## Worth knowing

- **Done in the logger's pop-up** used to be ✕, which dropped unsaved typing at once. Done now says "Not saved yet. Save it,
  or tap Done to leave without saving." first; the second tap leaves.
- **The first run's card** is 296 px tall at 375 x 812 with the new line (its check allowed 270; it now allows 300). Start a
  new workout still ends above the tab bar (735 of 742 px).

## Sheet header, measured

"Before" is from the final review; "after" is `ux-final.cjs`.

| Sheet | Screen | Scrolled on opening | Header before | Header after |
| --- | --- | --- | --- | --- |
| Water goal | 375 x 812 | 134 px | out of sight | at the top |
| Water goal | 320 x 568 | 373 px | out of sight | at the top |
| Water goal | 430 x 932 | 26 px | partly out | at the top |
| Step goal | 375 x 812 | 0 | in sight | at the top |
| Step goal | 320 x 568 | 155 px (117 before) | scrolled 117 px | at the top |
| Step goal | 430 x 932 | 0 | in sight | at the top |

In each that scrolls, a flick on the grabber closes the sheet.

## Files shared with the other branch, for the merge

- `workout.html`: three small lines (the Home link, Add exercise's Cancel, the share card's Done).
- `AGENTS.md`: the First run and Bottom sheets paragraphs, and one word in Progress photos.
- `service-worker.js`: the fingerprint only; stamp again after the merge.
- Not touched: `home.js`, `home.css`, `index.html`, `history.html`, `workout.js`, `start-flow.js`. `history.js` (the exercise
  chart) has one line; `progress-body-ui.js` two.

## Checks

`node tools/verify-project.cjs` passes; new unit tests: the view slide (`test-motion.cjs`), the list without the goal and its
identical records (`test-first-run.cjs`).

Browser checks, all passing on this code, online, one browser at a time: ux-final (new), ux-sheets, ux-first-run,
ux-structure, ux-words, ux-bars, s-a11y, s-backup, s-backup-reminder, s-barcode, s-builder-sets, s-coach, s-data-safety,
s-day-extras, s-diet-styles, s-edit, s-fat-goal, s-fix2, s-history, s-history-nutrition, s-home, s-logger, s-logger2,
s-logger-extras, s-logger-redesign, s-nutrition, s-photos, s-progress, s-setup, s-start, s-units, s-workout-redesign,
s5-flows, p-progress-page.

Changed for the new words or behaviour: ux-sheets, ux-first-run, ux-structure, s-a11y, s-data-safety, s-photos, s5-flows.

Not measured by a check: the one disclosure look on Home's View exercises, Progress's Day by day and Program's exercise picker
(the same rule draws them), and all of this on a real iPhone.
