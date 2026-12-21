# Feel F1: Program tab (notes)

Branch `feel-program` from `ec47b60`, port 8441. Spec: Feel Plan, Release 1, Part 1, plus the setup question's four choices (Part 2).

## Plan
- `openAddress`: with a program in use (and readable) the tab opens on it, also when saved programs exist. `?list=1` still opens the list.
- Week view (not in setup): "All programs" link at the top instead of the "Programs" back link.
- One collapsed card per different workout (`weeklySets.workoutCards`, built on `P.workoutGroups` and `P.outline`): name, its days, the mark.
- New view `workout` (`?program=<id>&workout=<day id>`): view only, exercises with sets x reps, Edit opens the day editor (`dayStep`).
- Sets per muscle: plain list "Chest 9" (`weeklySets.planList`), only muscles with main sets, most first.
- Setup question: F, 1, 2, 3+ (0 to 3); an older 4 shows as 3+.

## Done
- `weekly-sets.js`: `planList(counted)` (main sets only, most first) and `workoutCards(program, P)` (one card per `P.workoutGroups` group, in `P.outline` order, with the days' `when` and `short`). Kept here (not a new file) so the offline list and script order need no change.
- `program-setup.js`: opens on the program in use (also with others saved); "All programs" at the top (a back link for a saved program); collapsed cards (name, weekly days, mark); new `workout` step (view only, Edit); the editor goes back to the page and moves every day of a repeated workout; plain sets list; the four effort choices.
- `program.css`: cards, the workout page, the morph (view transition `program-workout`, 380 ms, only without reduced motion), F in red, the plain list. Old rules for day cards' exercise lines and the amber warning removed.
- Tests: `tools/test-program-tab.cjs` (59: every preset split, repeated and A/B/C, weekly and flexible, rotation, custom, retired, a moved day; the sets list), registered in verify. `tools/test-history.cjs` one line: the builder uses `W.planList(` (was `W.planText(`).
- Browser checks (own copy): new `f1-program-tab.cjs` (147 checks); `f1-open-day.cjs` helper; updated `s-builder-sets`, `s-fix2`, `s-fix3`, `s-coach`, `s-review`, `s-a11y`.

## Decisions
- Days on a card only for a weekly program ("Mon · Wed · Fri"); a rotation or flexible card shows the name and mark (the summary line above says the rhythm). Days said in full to a screen reader.
- One mark per card, in the order Missed, Today, Done today, Next.
- In a new program's setup a card opens the day editor straight away (nothing to view yet); the editor keeps its previous/next days there. For a program in use or saved, the editor has Back (to the page) and Done instead of previous/next.
- A repeated workout's editor shows a "Trains on" select for each of its days, since the week no longer has a card per day.
- The sets list drops the "not counted" line too; the section hides when no muscle has main sets.
- Program settings stay below the sets list, closed.
- F is read as "Failure"; an older 4 shows as 3+ and is kept until another is picked.

## Needs at merge
- `service-worker.js`: restamp (`node tools/stamp-offline.cjs`) after merging; this worktree's stamp is only for its own verify.
- `tools/verify-project.cjs`: one `require('./test-program-tab.cjs')` line after `test-programs.cjs`.
- `tools/test-history.cjs` (not this step's file): line 424 now checks `W.planList(` in `program-setup.js` instead of `W.planText(`.

## Results (2026-12-21)
- `node tools/verify-project.cjs`: passes except `test-coach-ai` (the real clock against early-December workouts; fails on `ec47b60` too; the lead fixes it at merge). Program tab 59/59, history 39/39.
- Browser checks on port 8441, own copy: PASS `f1-program-tab` (147 checks: one-workout, PPL, PPL A/B at 375 and 320 with touch; open, Edit, back; All programs; byte-for-byte storage; reduced motion; the effort question), `s-builder-sets`, `s-fix2`, `s-fix3`, `s-coach`, `s-review`, `s-a11y`, `s-setup`, `s-plate`, `c-program-search`, `ux-bars`, `ux-structure`, `ux-sheets`, `ux-final`, `d1-showcase`. `s-fix2`, `s-fix3`, `s-review` logs compared with the original checks on `ec47b60`: same apart from the repeated workout's weekday selects (expected).
- Screenshots: scratch `shots/f1-program-*` and `f1-workout-*`.

## Fix round (reviews 1 and 2, 2026-12-21)
- R1 S1: the morph's pictures are no longer stretched (`height: auto; object-fit: none`). Checked with frames slowed 20× at 60, 110 and 160 ms (scratch `frames/`): the card's label stays its own size.
- R1 S2: Back skips the morph when `event.hasUAVisualTransition` (the iPhone's edge swipe). Needs the owner's phone check: open a card, swipe back from the edge.
- R1 S3: under Reduce Motion a view fades in over 120 ms, opacity only (`program.css`).
- R1 S4: effort chips at least 44 px wide.
- R1 S5: in a repeated workout's weekday menus, the same workout's other days are plain and disabled.
- R1 S6: the line under the title reads "6 days a week · 78 sets" for a weekly program. The list of programs is unchanged.
- R2 C4 / R1 C2 (part): popstate changes the state at once and the transition only draws, so two Backs at once no longer throw in `nameThePage`. `nameThePage` also tolerates no program. Only the newest transition cleans up, `transition.ready` is caught, and a card tap is ignored while one is running.
- R2 S1: `f1-program-tab.cjs` adds every PPL card (page and Edit on its own day), two Backs at once, the full-body move and set saved (compared with `P.moveDay` + `P.setSets` + `P.settleMove`), Done showing the save bar, All programs asking first and writing nothing, F saved as 0, the 44 px width, the plain disabled options, the short summary, and the Reduce Motion fade. 180 checks. All 11 deliberate faults, each in a scratch copy, fail it: the 8 from review 2 (3+ as 4 was already caught) plus S3, S4, S5 and S6 undone.
- R2 C1: `tools/test-program-tab.cjs` adds `when`, a repeated workout with a moved day (week order, first day's id), and `planList` leaving `planSets`' result alone (62 tests).
- Not done: R1 C1, C3 to C9, R2 C2, C3 (covered by S5), C5 to C7. R2 S2 (`phone-update.cjs`) is the lead's.
- Results after the fixes: verify passes except `test-coach-ai` (the clock, fixed elsewhere); `test-program-tab` 62/62; browser checks PASS: `f1-program-tab` (180), `s-builder-sets`, `s-fix2`, `s-fix3`, `s-coach`, `s-review`, `s-setup`, `s-a11y`. `service-worker.js` stamped again for this worktree's verify; restamp at merge.
