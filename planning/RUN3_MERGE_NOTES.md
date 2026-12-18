# Run 3 merge: steps C, D and E onto main (2026-12-18)

Branch `run3-merge` from `c50f1a1` (the phone's version). Nothing is committed. The merged tree is staged, and the merge is left open with three parents in `MERGE_HEAD`: programs-view `7013858`, library-joints `fe5c653` and ai-coach `5145699`. One `git commit` makes the merge commit; `MERGE_MSG` has a draft message. Git can't start a second merge while one is open. So the first two merges were held as commit objects that no branch points to, and `run3-merge` itself never moved.

## Conflicts and how they were settled

| Merge | File | Settled |
| --- | --- | --- |
| programs-view | `service-worker.js` | Stamp lines: restamped. Step A's seven `progress-*` files stay in `shellFiles`. |
| programs-view | `workout-storage.js` | `writeTogether` was the same code in A and C; only its order comment differed. Kept A's corrected comment and C's whole programs shelf. `tools/test-backup.cjs` merged with no conflict: 37 tests, both sides' two tests once. |
| library-joints | `service-worker.js`, `offline-guides.json` | Restamped. |
| ai-coach | `service-worker.js`, `offline-guides.json` | Restamped. |

There was no conflict in `verify-project.cjs` or `workout.js`: both merged on their own, and the logger shows the joint action and the coach's line.

The hooks patch (`planning/AI_COACH_HOOKS_2026-12-17.patch`) applied, except for one hunk in `tools/test-app-shell.cjs`: A's version no longer has the `pendingAtMerge` line it searched for. It was applied by hand (`pageChecks(file, policies[file] ?? policy)`).

## Each step's "Needs at merge"

- **Programs (C)**:
  - Progress files are listed.
  - `writeTogether` is kept once.
  - `about.html` now says "If you turn the coach on from the Programs page".
  - `AGENTS.md` and `DESIGN_SYSTEM.md` describe `workout-optimizer:programs`, `away`, the three views, `?list=1` and the `writeTogether` rule.
- **Library (D)**:
  - The replacement text is in `AGENTS.md` (lines 13, 17, 25 and the palette paragraph), `DESIGN_SYSTEM.md` line 11 and `README.md`.
  - No `--purple` or "purple" is left in any page, style or script.
  - The builder's search uses `exercise-search.js`. The new check `c-program-search.cjs` finds all four retitled exercises by old and by new title.
- **AI Coach (E)**: the hooks patch is applied. Its fixes file has no merge list.

## Shared browser checks changed

- `s-builder-sets`, `s-coach` and `s-a11y`: the adapted copies from step C.
- `s-setup`, `s-plate`, `s-review`, `s-fix2` and `s-fix3` were changed by hand for the week and day views. A day's exercises and weekday are set in that day's view, and Save is the save bar's "Save changes". Every old check is kept.
  - `s-setup` adds three checks: Start is refused while a day is empty, two exercises were added, and the swap took.
  - The Coach section is checked on the Programs list.
  - `s-review` picks the equipment select by its options.
- `d3-sw-update.cjs` reads the phone's version from the server rather than a fixed `15e6b161c5`.
- `phone-update.cjs` (the phone is `c50f1a1` now):
  - It seeds a saved program, a coach log and the AI Coach off with no key, and opens `coach.html` and `program.html?list=1` too.
  - It then goes back to `c50f1a1` and checks every saved byte after opening 7 pages there.
  - A backup from the new version is also restored on the new version.
- Originals: `/private/tmp/claude-501/s/432179624025/scratchpad/bc-backup3/`.

**Known gap, older version only.** `c50f1a1` knows nothing of saved programs. A backup made on it, or a new-version backup restored on it, leaves the saved programs out. They stay on the phone byte for byte and come back with the new version. The simulation allows exactly this difference and checks the rest.

## Joint-action table

Dry run: "96 joint actions and 4 titles would change in 105 files (and the two the stamp writes). 115 rows already match." Applied with `--apply`, which rebuilt the catalog and stamped. A second dry run: "0 joint actions and 0 titles would change in 0 files. 215 rows already match."

## Results (stamp `2f6de4b403`, 2026-12-18)

- `verify-project`: passed, 688 tests in 25 suites (README and CLAUDE.md updated).
- Shared browser checks: all 39 on the main server pass, `s-data-safety` and `s-backup` included, as do `s-nutrition`, `d3-offline-guides` and `e-ai-coach` (33 of 33, fake local service only). Two needed a second run:
  - `s-home` failed once on a test that also counted the AI Coach row's hidden heading. It now counts only visible headings and checks that the row is hidden while the coach is off. It passed after that.
  - `s-history-nutrition` failed once on a slide timing ("moving left slides in from the left") while 3 jobs and `s-nutrition` were running. It passed alone with no change.
- `phone-update` and `d3-sw-update` from `c50f1a1` pass at `/` and under `/Workout-app/`. One `phone-update` run at `/` failed with empty server replies while the server was busy, and passed again alone.
- Not run: `nds-measure` and `nds-ring` (obsolete print-only probes). No screenshots were reviewed for layout; the merges brought no layout change of their own, and each step's review covered its pages at 375 and 320.

## Fixes after the final review of 4755ad8 (2026-12-18)

- **S1, full phone** (`workout-storage.js` `withRoom`): when a save doesn't fit, the least valuable data goes first: the AI coach's record of what it sent (`workout-optimizer:coach-ai-log`), then the oldest half of the rules coach's log, then the rest. Nothing the owner typed is dropped: chat, notes, workouts, programs and food are untouched.
  - New test in `tools/test-programs.cjs`: a 147,000-character record and a full browser, with and without a rules log; the workout is saved and chat stays.
  - Without the fix, it fails with `QuotaExceededError`.
  - `tools/test-coach-ai.cjs` "the key is new" now checks the storage's own `keys` list, and that the record is the only coach key named in `workout-storage.js`.
- **S2, stale Home** (`coach-ai-home.js`): the worker that served the page is kept at load. `work()` returns if another worker has taken over (the same test as the "+" button's `isStale`), so a newer version's coach files never load beside this page's storage code.
  - New test in `tools/test-coach-ai.cjs`. It fails with the check removed.
- **S3, the key** (`coach-ai-page.js:124`, `about.html:41`):
  - Both now say the key is kept in this browser for this web address, and that any other site published at albert-0cs.github.io could read it.
  - The $5 workspace limit and the expiry date are the stated protection. Step 2 is no longer "optional".
  - Key screen pictures at 375 and 320: no sideways scroll (`/private/tmp/claude-501/s/432179624025/scratchpad/fix4/shots/`).
- **Could, saved program with no id: fixed** (`workout-storage.js` `withId`, used in `readBackup` and `newPrograms`). On restore such a program gets an id made from its own content (`r` plus a hash), so restoring the same file again adds nothing. Not risky: it only adds a copy, never changes one already here. Putting such a program aside from the phone's own storage is unchanged; no version since 2026-12-01 makes one.
  - New test in `tools/test-programs.cjs`.
- **Going back (Could, one line):** on `c50f1a1`, a program that was away shows those days as missed workouts, since that version doesn't know `away`. Nothing is written until the owner taps Skip there.
- Test counts: 691 in 25 suites (programs 26, AI coach 42). Restamped.
