# Feel Release 1: final review

Reviewer: Fable, extra-high effort, 2026-12-21. Read only: no app file edited, nothing committed.
Reviewed: `git diff ec47b60..90fd460` in worktree `feel-merge-fix` (merge of F1 `e7a6619`, F2 `7df13f8`, F3 `9081425`,
plus the merged security fixes), as one release, as the owner will meet it on the iPhone that has `ec47b60`.

Status: **finished**. **0 Must, 2 Should, 6 Could.** Fix check added the same day (last section): both Shoulds and
C2, C4, C5 are fixed and hold; still ready for the phone.

## Verdict

**Ready for the phone.** Nothing found that loses saved data on the update from `ec47b60`, and the three steps fit
together: the Program tab is simple, the row logs in two taps, the discard menu sits cleanly over the new row. S1 is one
line and was tried: worth taking before the owner's test, since it is a tap that seems to do nothing. S2 is for the merge,
not the phone. Not run here: an iPhone or any WebKit (see "Check on the iPhone"), and the update checks, which are the
lead's fresh full run on ports 8461 to 8470.

## What was read and run

- Plan and brief (vault: `Feel Plan.md` Release 1, `Feel Run Brief 2026-12-21.md`).
- The step reviews' verdicts, not redone: `FEEL_F1_REVIEW.md`, `FEEL_F1_REVIEW_2.md`, `FEEL_F2_REVIEW.md`,
  `FEEL_F2_REVIEW_2.md`, `FEEL_F3_REVIEW.md`, `SECURITY_PASS_MERGED_REVIEW_1.md` (and `_2.md` in worktree `feel-merge`),
  `FEEL_MERGE_FIXES.md`.
- The whole diff, file by file, and the code around it in `workout.js`, `logger-extras.js`, `workout-sheets.js`,
  `discard-sheet.js`, `program-setup.js`, `weekly-sets.js`, `styles.css`, `coach.js`, `coach-ai.js`.
- `node tools/verify-project.cjs` on `90fd460`: exit 0, 33 PASS lines.
- Headless Chrome, touch, one browser at a time, own server on port 8491 (stopped):
  - `probe-a.cjs` (375 x 667 and 320 x 568): a workout with a Done exercise; tick with no RIR, the menu closed by a tap
    outside, a pick from the marked box, the tick again; the next row's tick, then Discard with the menu open, the discard
    menu over the row, Keep going, Finish exercise, Finish workout, Discard workout. No page error.
  - `probe-b.cjs` (same sizes): the Program tab on a push / pull / legs A/B program whose usual effort is saved as 4, a card
    opened, Edit, Back twice, All programs, and the usual-effort question of a new program. Storage byte for byte the same
    after looking. No page error.
  - S1's fix in a scratch copy of `workout.js` (the worktree untouched): `probe-a` again, then the run's `s-rir-tick` (13 ok),
    `s-rir-fast` (36 ok) and `s-rir` (104 ok), all PASS.
- Scripts, logs and screenshots: `/private/tmp/claude-501/s/965652555607/scratchpad/final-review/` (`probe-a.log`,
  `probe-b.log`, `probe-a2.log`, `patched-*.log`, `shots/`, `shots-patched/`, `verify.out`).

## Must

None.

## Should

### S1. After the tick's menu is closed with no pick, a pick from the marked box does not log the set
`workout.js:736` (the pick logs only when the menu was opened by the tick, `logAfter`), `workout.js:2352` (the box always
opens it with `openRir(false)`), `workout.js:2510` (`tickWaiting = true`).
- Seen at 375 and 320 (`probe-a.log`): set 2 on set 1's numbers, tick: the menu opens and the draft entry holds
  `ticked: true`. A tap outside: the menu closes, the box gets its teal border. Tap that box, pick 1: the box shows 1, the
  border goes, **the set is not logged** (still one set, no rest timer). A second tap on the tick logs it.
- Why it matters: this is where the three fixes meet. F2 marks the box so the owner sees the set is owed, the merge fix
  remembers the tick, and then the one thing the marked box asks for does nothing visible. Every other time, tick then
  pick logs at once, so the owner will take the set as logged and rest; the timer has not started. Nothing is lost (Finish
  exercise and Finish workout ask about it), but it is a tap that seems to do nothing, the owner's complaint. A touch
  that starts a scroll closes the menu, so this will happen in a real workout.
- Fix, one line, tried: `workout.js:736`, `if (logAfter) {` becomes `if (logAfter || tickWaiting) {`. The tick was given,
  so the pick logs the set whichever way the menu was opened; also after a reload, where the row comes back owed. With
  it: the pick from the marked box logs the set and starts the rest (`probe-a2.log`), and `s-rir-tick`, `s-rir-fast` and
  `s-rir` pass. `tools/test-rir.cjs`'s four wiring lines still match. Add a step to `s-rir-tick.cjs`: tick, Escape, tap the
  box, pick: two sets. `workout.js` is in the offline list, so restamp (`node tools/stamp-offline.cjs`).

### S2. `AGENTS.md` still describes the logger and the Program tab of `ec47b60` (for the merge, not the phone)
`AGENTS.md:105` ("a row of −/+ buttons", "The required reps-left rating is a row of one-tap choices right under the set
just logged", "a new set is rated after it is logged"), `:111`, `:77` (`planText`, "in amber, the one warning"), `:139`
(the builder's Sets per muscle section). Nothing there names `discard-sheet.js`, `rirMenu`, the tick kept in the draft
entry, the workout cards or the `workout` view. `CLAUDE.md`'s list of test suites lacks the three new ones.
- How it fell between the steps: each builder owned its own files, and `AGENTS.md` was nobody's.
- Failure: the brief's rule 1 sends every builder to `AGENTS.md` first. Release 2 is built on top of this release, and
  its builders would read that a set is rated after the tick and that the logger has a −/+ row.
- Fix: rewrite those passages from the three notes files (`FEEL_F1_NOTES.md`, `FEEL_F2_NOTES.md`, `FEEL_F3_NOTES.md`,
  `FEEL_MERGE_FIXES.md`) in the merge commit, before Release 2 proper starts.

## Could

- **C1. The browser's grey box now comes up in more places than on `ec47b60`.** `workout.js:925` (`confirmDiscardSet`),
  reached through the remembered tick (`:919`) from Finish exercise (`:2565`), a tap on a logged row (`:1246`), a swap
  (`:584`, `:648`) and a coach answer (`:424`, `:497`); and as before from Finish workout (`:2656`, every workout), Delete
  set (`:2557`) and Remove exercise (`:1895`). On `ec47b60` a ticked set was saved, so none of the first group asked. It
  is the price of the tick memory and the plan puts these boxes later; the logger already has two dialogs of its own to
  build on (`discard-sheet.js`, and `askConfirm` at `:1803`, which a switch of exercise already uses). Say so at the
  check-in, so the owner is not surprised to meet the grey box at Finish workout right after its removal from Discard.
  With S1 fixed the first group is rarer.
- **C2. Words that F2 made untrue, in files F2 did not own.** `program-setup.js:559`: "This is what the app assumes for
  a set you don't rate": no set can be logged unrated now, and the answer only reaches `progression.js:341` for a set
  with no rating, so for a new program this question changes nothing. Drop the sentence; whether the question itself
  stays is the owner's (few words, simple). `about.html:55`: "you rated it 0 reps left" (the choice is F). `program.js:244`:
  "from 0 to 4+" (not reachable from the page).
- **C3. A workout in progress when the phone updates: the tick on the new row opens the menu at the older set, with no
  words to say so.** `workout.js:2493`, `:757-767`; the line "Pick the RIR for set 1 first" goes only to the screen
  reader's status line (`workout.html:71`). The pick rates the older set; the new row is not logged and not marked, as
  `ec47b60` also made the next set wait, but there the question was written out. Only when the update lands mid-workout
  with the old question unanswered, and once. Leave, or mark the new row's box after the answer.
- **C4. The setup question's "3+" has no spoken name.** `program-setup.js:555-556` names only F ("Failure"); the logger's
  menu says "3 or more". `EFFORTS` (`:528`) repeats `rirMenu.CHOICES` by hand, as `program.html` does not load
  `logger-extras.js`.
- **C5. A weight over the limit is refused only after the RIR pick.** `logger-extras.js:293-295`: `readTypedSet` asks for
  the rating before `valid(set)`, so the tick opens the menu and "Enter a smaller weight" comes after the pick. Swap the
  two tests.
- **C6. The checks for this release live only in the copy `browser-checks-feel-merge-fix`.** Eight new checks (`s-rir`,
  `s-rir-fast`, `s-rir-old`, `s-rir-tick`, `s-round-trip`, `f1-program-tab`, `f1-open-day`, `f3-discard`), about twenty
  updated ones and `full-run.sh`. The main copy `browser-checks` is still `ec47b60`'s: carry them over when the release
  is merged to main, or the next run from the main copy fails on stale checks. Also: `planning/FEEL_MERGE_FIXES.md` has
  uncommitted lines in this worktree (the six stale checks), to commit with this file.

## Between the steps: looked at and fine

- **Program tab's four choices and the logger's menu.** The same labels, F red in both, saved 0 to 3. A program whose
  usual effort is saved as 4 opens, passes `check()` and is not rewritten (`probe-b.log`).
- **Discard over the new row.** With the RIR menu open, the first tap on Discard only closes the menu (the accepted
  rule) and the second opens the discard menu; its line counts logged sets only ("Push A · 42 min · 6 sets logged"), a
  ticked row is not counted. Keep going leaves the row, its tick and `ticked: true` as they were, `history.state` null.
  Discard workout: Home, the draft and the draft entry both gone, nothing else in storage touched.
- **Tick memory and finish.** Finish exercise asks; Finish workout's box adds "The set you entered but did not log will
  be discarded." Every redraw that does not keep the row asks first; the ones that keep it carry the tick
  (`workout.js:1566`, `:1659`). The tick is tied to one draft revision and is gone after a log, a finish or a discard.
- **The merged checks.** `verify-project.cjs` runs the three new suites and passes; `discard-sheet.js` is in the offline
  list and before `workout.js` in `workout.html`; `full-run.sh` has the new checks in its lanes. No added line in the
  diff holds a home folder or a name.
- **The update from `ec47b60`.** No storage key, field or cache name is new; `ticked` lives only in the draft entry, which
  `ec47b60` ignores; `savedSet` keeps the five set fields every version has written; an older cached page with the new
  script is caught by `outdated()` (`button#set-rir`, `rirMenu`, `restoreFields`). No path to lost data found.
- **RIR elsewhere.** The summary's set cards take the new words from the same place ("Failure", "3 or more reps left",
  `workout.js:171`); Progress, Home and the share card show no rating. Nothing is left saying "4+ left".

## Rulings looked at again

- **"3+" saved as 3: right.** It is the true floor and loses nothing. For the check-in I would drop the close call
  "lots left, barely" (`coach.js:326`): with a top choice of "3 or more" it fires for every session rated on the top
  choice, so with the AI coach on each easy lift is sent, a paid request, under a flag that is no longer true, and the
  prompt's own example now answers it "up" (`coach-ai.js:81-89`), which the table already picks. With the AI coach off
  the step up is unchanged. The other effect (`coach.js:105`, the early step up comes one rep later) is small: leave it.
- **Discard rises from the bottom edge: right.** Discard sits at the top right of the page; the two answers belong under
  the thumb, Keep going last.
- **F3's C2 and C8 on the later list: right.** Neither loses anything, and both cures sit outside this release's files.
- **A tap on the tick, Save or Done with the RIR menu open only closes it: right**, as an iPhone menu does.

## Check on the iPhone

1. After the update: Settings, About shows 2026-12-21, and workouts, the program, food and photos are all there.
2. Scroll Home, Program and the logger: no scroll line at the right edge. If it still shows, it is Release 2's.
3. Logger with the keyboard up: type the reps, tap the tick. The menu sits at the RIR box and stays there as the keyboard
   drops; a pick logs the set and the rest starts. Then four sets fast: tick, pick.
4. Tick, then scroll a little: the box gets a teal outline and nothing is logged. Tap the box and pick: the set logs
   and the rest starts (S1, fixed; see "Fix check").
5. Discard workout: it rises from the bottom; Keep going, the dim area and a swipe from the left edge each keep the
   workout; Discard workout lands on Home, and a swipe back does not bring the logger back.
6. Program: it opens on your program. Tap a card: one smooth move, and the tab bar's glass holds for its 0.4 s. Swipe
   back from the left edge: it must not close twice. Edit, then Done.
7. With Reduce Motion on: the card and the discard menu fade, nothing slides.
8. Still the grey box, by plan: Finish workout, Delete set, the unlogged-set question.

## Fix check

Checked 2026-12-21: the lead's uncommitted fixes on `90fd460` in worktree `feel-merge-fix` (10 files, 49 lines added,
12 removed; newest section of `planning/FEEL_MERGE_FIXES.md`). Only the changed lines were read. Nothing edited or
committed by the reviewer.

**Ready for the phone: yes.** Each fix holds and none brings a new fault. One small Could below, not for this release.

| Fix | Changed | Result |
|---|---|---|
| S1 | `workout.js:737` `if (logAfter \|\| tickWaiting)`; step 1b in `s-rir-tick.cjs` | Holds. A pick from the outlined box logs the set and starts the rest, after a closed menu and after a reload. |
| S2 | `AGENTS.md:77, 105, 111, 139`; `CLAUDE.md` suite list | Holds. The four passages now describe the RIR row, `rirMenu`, the remembered tick, the discard sheet, the workout cards and the four views. One wording nit below. |
| C2 | `program-setup.js:560`, `about.html:55`, `program.js:244` | Holds. `program.js` is the message text only: `isRir` and every rule are untouched, and no test or check reads the old words. The old words remain only in `tools/fixtures/old-app/` (the frozen old app: right to leave). |
| C4 | `program-setup.js:557` | Holds. The setup's 3+ is said "3 or more", the same words as the logger's menu (`logger-extras.js:379`). |
| C5 | `logger-extras.js:294-297`; `tools/test-rir.cjs:71` | Holds. The saved set is unchanged; only the order of the two refusals changed. A weight over the limit is refused at the tick with no menu and no remembered tick. The pop-up's editor takes the same order. |
| Stamp | `service-worker.js:8` `79114b7abf` | Current: `verify-project.cjs` passes, and it fails on a stale stamp. |

Run, one headless browser at a time on port 8491, stopped after (port free, no process left):

- `node tools/verify-project.cjs`: exit 0, 33 PASS lines.
- `s-rir-tick.cjs`: exit 0, 17 ok (13 before; the four new ones are step 1b). Against a scratch copy with `HEAD`'s
  `workout.js` it fails at "the pick from the outlined box logs the ticked set": the step guards the fix.
- `s-rir.cjs`: exit 0, 104 ok.
- A touch probe at 375 x 667 (`/private/tmp/claude-501/s/965652555607/scratchpad/final-review/probe-fix.cjs`, log
  `probe-fix.log` beside it), no page errors:
  - Weight `1e308`, no RIR, tick: "Enter a smaller weight or number of reps." at the tick, no menu, no `ticked` kept.
  - Tick, tap outside, then a double tap on a choice from the outlined box: exactly one set logged, the rest started,
    the next row unmarked, no menu left open.
  - Tick, close, reps emptied, pick from the box: "Enter the reps, 1 or more.", nothing logged; reps typed, tick: logged
    once.
  - Tick, reload, pick from the outlined box (the path `s-rir-tick.cjs` step 2 does by the tick): logged, rest started.
  - A logged set's editor, opened right after an unanswered tick (the discard question comes first): a pick there
    changes the box only and saves nothing until Save. The new `|| tickWaiting` does not reach the editor, since
    `render` clears the flag (`workout.js:1647`).

New, small:

- **Could (new, C7).** `workout.js:2356-2357`: after an unanswered tick, W on then W off leaves the box with no outline, yet
  a pick still logs the set at once (seen in the probe), and a reload in between forgets the tick (`workout.js:1104`).
  Nothing is lost and the set logged is the one ticked. Fix when next in the file: `if (warmupOn()) tickWaiting = false;`
  in the W handler.
- **Wording (S2).** `AGENTS.md:105` says "arrows, Escape and a tap outside close it". Arrows move between the choices;
  Escape, a tap outside and Tab close it (`logger-extras.js:501-506`). Suggest "arrows move, Escape and a tap outside
  close it".

Not rerun here: `f1-program-tab.cjs` (changed for C4; the lead's run passed) and the rest of the full run. Left as agreed:
C1, C3, C6.
