# Feel F1 (Program tab): review 2, saved data and the update

Reviewer 2 (Fable), 2026-12-21. Worktree `feel-program`, uncommitted changes on `ec47b60`. Read only: no app file edited, nothing committed.
Status: **finished**. 0 Must, 2 Should, 7 Could.

Verdict: saved data and rules are unchanged. Everything this build writes is byte for byte what `ec47b60` writes for the same actions, each build reads the other's data, backups restore both ways, and the update from `ec47b60` keeps every saved byte. Brief rule 3 holds. The two Shoulds are about checks, not the app: the new paths that reach storage are not pinned by any check that fails, and the run's update check cannot pass against `ec47b60` for a reason that has nothing to do with F1.

## How it was checked
- Own server on port 8452 (stopped): this worktree at `/`, a `git archive ec47b60` extract at `/old/`, so both builds share one origin and one localStorage. Own copy of the checks in `/private/tmp/claude-501/s/965652555607/scratchpad/review-f1b/checks/`.
- Own scenarios in `/private/tmp/claude-501/s/965652555607/scratchpad/review-f1b/scripts/`: `r2-data.cjs` (51 of 51 ok), `r2-race.cjs`, `mutate-unit.cjs`, `mutate-browser.cjs`. Logs in `/private/tmp/claude-501/s/965652555607/scratchpad/review-f1b/logs/`.
- The run's own update checks from `ec47b60` to this build: `d3-sw-update.cjs` passes; `phone-update.cjs` passes once its one stale wait is replaced (S2).
- `node tools/verify-project.cjs`: all pass except `test-coach-ai` (the known clock failure, also on `ec47b60`). `tools/test-program-tab.cjs` 59 of 59. The builder's `f1-program-tab.cjs`: 147 of 147, 13 runs of 14 (C7).
- Deliberate faults were made only in scratch copies.

## Must
None.

## Should

### S1. No check fails when the new paths to saved data go wrong: 7 of 8 deliberate faults pass `f1-program-tab.cjs`
Checks copy `f1-program-tab.cjs:97` (only `setup.days[0]` is ever opened), `:151` (the weekday selects are counted, never used), `:175-183` (only 3+ is saved). App lines the faults were put in: `program-setup.js:1174`, `1132`, `1137`, `825`, `548`, `93`, `845`.
- What was tried (each fault alone, in a scratch copy of `program-setup.js`, then the builder's check):

  | Fault | Result |
  | --- | --- |
  | A repeat's weekday select moves the open day, not its own (`moveTo(day, …)` at `:1174`) | passes |
  | Every workout page shows the first day's exercises (`:1132`) | passes |
  | Edit opens the first day's editor whatever the workout (`:1137`) | passes |
  | A card opens the first workout's page whatever the card (`:825`) | passes |
  | F is saved as 1 (`:548`) | passes |
  | 3+ is saved as 4 (`:548`) | **caught** |
  | No save bar on the workout page (`:93`) | passes |
  | "All programs" drops unsaved changes without asking (`:845`) | passes |

- Failure scenario: a later step (F2 merges into the same file; Release 2 adds the card zoom) makes Edit open the wrong workout, or a repeat's menu move the wrong day. The owner edits Push and Pull changes, or moves Friday and Monday moves. Every check stays green. The older checks that do use a repeat's menu (`s-fix2.cjs:175`, `s-fix3.cjs:120`) only print lines to compare by eye.
- Today's code is right on all eight: `r2-data.cjs` asserts each of them and passes. This is about keeping it right.
- Fix, in `f1-program-tab.cjs`:
  1. PPL: open the second and third cards too. The page's title and rows are that day's, and Edit lands on `day=<that id>`.
  2. Full body three times: set `weekday-full-body-b` to Thursday, Save, and compare the stored program with `P.moveDay(seed, 'full-body-b', 4, today, [])`; add a set and check all three days hold the same list.
  3. Setup: pick F, Save for later, `usualEffort === 0`.
  4. After an edit, Done: the save bar is shown on the workout page; "All programs" asks (`page.dialogs` grows by one) and storage is unchanged.

### S2. For the lead, not caused by F1: `phone-update.cjs` cannot pass with `ec47b60` as the phone's version
All checks copies, `phone-update.cjs:192`: `await until(… '[data-backup-panel]' …, 'the older Home')`. `full-run.sh:24-26` runs it.
- What happens: step 4 goes back to the phone's version and waits for the backup panel on Home. Since the UX run (`ec47b60`) that panel is in Settings (`settings.html:73`; `home-data.js:4` says so), so the wait times out: "SCENARIO FAILED: timed out: the older Home". Steps 1 to 3 pass first.
- Failure scenario: the lead's full run after the merge shows the update check failing, and it reads as a data problem in Release 1 when it is the check.
- Fix: wait for the older Home another way (for example `document.querySelector('main')` after the version message, or open `settings.html` for the panel). With that one line replaced in my scratch copy (`r2-phone-update.cjs`) all 10 steps pass on this build: 17 pages opened with every saved byte as it was, going back to `ec47b60` keeps every byte, backups restore whole both ways.

## Could
- **C1. Unit test gaps in `tools/test-program-tab.cjs`** (9 of 14 faults in `weekly-sets.js` caught; 2 of the 5 misses are harmless: `planSets` already sorts, and repeats share one name). Three real gaps: `card.when` is never asserted (`:62` checks `short` only), so `when: []` passes and the workout page would lose its days; a repeated workout with one day moved is never laid out (`:114` moves a day of `ppl-3`, which has no repeats), so a card listing its days in saved order, not week order, passes; nothing checks that `planList` leaves `planSets`' result as it was (`:121` does this for the cards only), and the coach reads that result. Add: `when` for one weekly and one rotation case; full body repeated with `full-body-a` moved to Saturday gives id `full-body-a` and "Wed · Fri · Sat"; `JSON.stringify(counted)` the same before and after `planList`.
- **C2. `effortShown` can never see a 4** (`program-setup.js:522`, `548`). The setup always starts at 1 (`:75`) and never loads an existing program's value, so "an older 4 shows as 3+" in the notes cannot happen on this page. Harmless; a saved 4 is safe because nothing here reads or writes it (checked: still 4 after an edit, a move, an edit of a saved program and a swap). The rules treat 3 and 4 alike (`progression.js:341` only asks for 0), so 3+ saved as 3 changes no advice.
- **C3. A same-workout swap is saved as a real move** (`program-setup.js:1171-1179`; reviewer 1's S5). Picking "Wednesday (swaps with Wednesday)" swaps two identical days' weekdays and adds an entry to `program.earlier`, for a week that reads the same. Correct data, and `ec47b60` could do the same from each day's own view, but it is a stored change for nothing. Reviewer 1's fix (disable those options) removes it.
- **C4. Two Backs at once leave the page's state wrong until the next tap** (`program-setup.js:215-221`, `239`; adds to reviewer 1's C2). The morph runs `update` a frame after `popstate`. If a second `popstate` reaches the list first, `update` then sets the step to the week with no program: `TypeError: Cannot read properties of null (reading 'name')` at `nameThePage` (`:148`). The list stays on screen and the next tap recovers; nothing is written. Fix: change the state at once and let the transition only draw, or have `update` do nothing when `history.state` is no longer the entry it was made for. Also: two taps on a card in one frame push two entries, so one Back stays on the page.
- **C5. The cards now need `weekly-sets.js`** (`program-setup.js:850`, `1131`, `253`). `ec47b60` only left out the sets section when that script was missing (`setsCheck` still guards it); now the week cannot be drawn without it. Not a risk with the offline set (old and new files are never mixed, and the update check passes), only a note for whoever next moves scripts in `program.html`.
- **C6. `program.js:244` still says "from 0 to 4+"**. Unreachable from this page (the four choices are all valid), and `program.js` stays unchanged in this step. For a later step.
- **C7. One stall in 14 runs of `f1-program-tab.cjs`**: "Runtime.evaluate: no answer in 60 s" right after the tap on Edit, with the Mac's load average above 6 and other agents' browsers running. Not seen again in the next 4 runs. Most likely the machine; noted in case the lead sees it.

## Checked and fine
All on port 8452, new build at `/`, `ec47b60` at `/old/`.
- **Nothing new is stored.** `program.js`, `workout-storage.js` and `program.html` are byte-identical to `ec47b60`. No new storage key. `program-setup.js` calls the same storage functions with the same arguments; the diff touches drawing, navigation and which day a control names.
- **Same actions, same bytes.** Add an exercise, one more set, reps 6 to 10, move two repeats to other weekdays, Save: all of localStorage is byte for byte the same in both builds, with nothing logged and with today's workout done (`earlier.until` is tomorrow in both).
- **The setup.** F, 3+ and 1, a weekday moved in setup, then Start program: the same bytes as `ec47b60` with 0, 3 and 1, apart from the id made from the clock. A new program has no `earlier`.
- **Swap.** Edit, move, edit a saved program, swap to it: the same bytes in both builds.
- **A saved 4.** Stays 4 through all of the above, and the logger's plan (`P.plans`) still gets 4.
- **Each build reads the other.** `ec47b60` opens Program, Home, Workout, History and Settings on what this build saved with no page error, `check()` is empty and its agenda and plans read; this build opens every view on it. Opening pages writes only two device keys (`keep-asked`, `progress-view`), in both builds.
- **Backup round trip.** A backup made by this build restores in `ec47b60` and in this build to the same program in use and saved program, byte for byte, and each build's own backup of it holds the same programs. The run's `phone-update` (with S2's line) agrees for workouts, food, photos and the rest.
- **The weekday selects cannot lose a day.** Five moves through a repeated workout's menus (a swap inside the workout, a swap with another workout, onto a free day, back again), saved: exactly `P.moveDay` five times then `settleMove`. No day, exercise or skip lost, six different weekdays, `check()` empty, and every date from the start to yesterday is planned as before the moves. Each menu shows its own day's saved weekday.
- **Edits reach every repeat.** Also from an editor opened by address on the third repeat, saved from the workout page.
- **Unsaved changes.** Kept through Done and Back, with the save bar on the workout page and the program; "All programs" asks before discarding and writes nothing.
- **The update.** `d3-sw-update.cjs` from `ec47b60` (shell `917c852d26`) to this build (`23572b945e`): the new offline set is complete (103 files), the other caches are kept, saved data unchanged. The lead restamps at merge, as the notes say.
