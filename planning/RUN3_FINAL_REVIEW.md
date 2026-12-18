# Run 3 final review: merge 4755ad8 against main c50f1a1 (2026-12-18)

Final pass before release. Scope: what the per-step reviews could not see, which is how Programs (C), Library (D) and the AI Coach (E) work together and with the update already on the phone (c50f1a1). No app file was edited and nothing was committed. Only the fake model service was used.

## Verdict

**Ready.** No Must. Three Should, none of which loses data or blocks the update; the owner can release and take them in the next change, or fix S1 first (a few lines).

## Must

None.

## Should

### S1. On a full phone, a finished workout is refused while the AI coach's record still holds 150,000 characters

- Where: `workout-storage.js:898-911` (`withRoom`), `coach-ai-client.js:19` (`logChars`) and `:58-63` (`saveLog`).
- What: when the browser's storage is full, `withRoom` makes room for a workout by dropping the rules coach's log (`workout-optimizer:coach-log`), half and then all. It does not know the AI coach's record of what was sent (`workout-optimizer:coach-ai-log`, up to 150,000 characters, plus chat and overviews). So the rule "a workout comes before the coach's log" does not cover the newer, larger log.
- Shown: `/private/tmp/claude-501/s/432179624025/scratchpad/final-review/x-full.cjs`. Storage filled to the brim, 149,025 characters in the AI record, no rules-coach log: `storage.finish()` throws `QuotaExceededError` and the workout stays a draft. With a rules-coach log present it is saved, and the AI record is untouched both times.
- Fix: in `withRoom`, after the rules log is gone (or first), remove `workout-optimizer:coach-ai-log` and try once more. It is a record for reading only; `coach-ai-client.js` already drops it itself when it can't be written. Add the case to `tools/test-programs.cjs` beside "a swap makes room by dropping the coach's log".

### S2. Home loads the coach's files late, with no check that the app was updated in between

- Where: `coach-ai-home.js:14-21` (`load`), `:91-110` (`work`), against the guard that exists for "+" in `app-navigation.js:62-63` (`isStale`).
- What: three seconds after Home shows, the row adds eight scripts (`weekly-sets.js`, `coach.js`, `equipment.js` and five `coach-ai-*.js`). They come from whichever saved set the offline worker holds at that moment. If a new version took over since Home was opened (or Home came back from the back/forward cache after an update), the new version's coach files run beside the old version's `workout-storage.js`, `program.js` and `progression.js`. That is the mix the "+" button already refuses.
- Cannot happen in this update: the Home on the phone now (c50f1a1) has no such loader. It starts with the update after this one, and only with the AI coach on.
- Effect: bounded. The coach files are consistent among themselves (prices, caps and checks are all from one version), Home never applies a card, and `work()` catches errors and keeps the saved line. The risk is a welcome or overview built from mismatched code.
- Shown: `x-stale-home.cjs`, with this version as the one on the phone and a marked copy of it as the next version. Home was opened under `2f6de4b403`, the copy took over, and the row then loaded the copy's coach files while Home's own `workout-storage.js` was still this version's.
- Fix: keep `const servedBy = navigator.serviceWorker?.controller ?? null` at the top of `coach-ai-home.js` and return from `work()` when `navigator.serviceWorker.controller !== servedBy` (the same test as `isStale`). The saved line stays and the next visit to Home does the work.

### S3. The key can be read by any page on the same web address, not only this app (owner's decision)

- Where: `coach-ai.js:483` (the key is saved in `localStorage` as `workout-optimizer:coach-ai-key`), `coach-ai-page.js:124` and `about.html:41` (the words: "anyone holding the phone unlocked could read it").
- What: browser storage belongs to the whole address `https://<account>.github.io`, not to `/Workout-app/`. Every other GitHub Pages project site of the same account shares it. A script on any of those pages could read the key and the saved workouts. This app's own Content Security Policy does not cover other pages on the address. Before this merge the store held workouts only; now it holds something that can spend money.
- Not checked: whether the account has other Pages sites (that would mean asking GitHub about the owner's account).
- Fix, any of: (a) say it in the key note and in About, and make step 2 of the key instructions (a workspace of its own with a $5 monthly limit, and an expiry date) the stated way rather than "optional but wise"; (b) keep the account's other Pages sites free of scripts from elsewhere; (c) later, a custom domain for the app, which gives it an address of its own. Mark for the owner.

## Could

- `coach-ai-program.js:90` and `coach-ai-page.js:346`: "Change it on the Program page" and "Needs the coach on the Program page"; the page is called Programs since step C, and the rules coach's switch is on the Programs list.
- `coach-ai-program.js:90`: Undo after swapping to another program says "Your program changed since"; it could say the card belongs to a program that is not in use. It also clears the card's Undo for good, though the change is still in the saved program.
- `coach-ai-data.js:124-130` (`weekCount`): the week's "N of M workouts done" counts every workout of the week, also those logged with another program, against the plan of the program in use.
- `coach-ai-home.js:113`: the row is drawn once; a program swapped in another tab leaves its line until Home is opened again.
- `app-navigation.js`: the tab still reads "Program" while the page title is "Programs".
- `workout-storage.js:131` (`storeProgram`) and `:680` (`restorableProgram`): a saved program with no `id` can be swapped back in, but it can't be edited while saved ("Your programs changed") and it is left out when a backup is restored, though the file holds it (`x-noid.cjs`). No committed version makes a program without an id (the setup has given one since 2026-12-01), so this should not touch the owner. To be sure, look at `program.id` in the owner's latest backup file: if it is `null`, treat this as a Should and give such a program an id when it is put aside.
- `program-setup.js:332`: the "Open the AI Coach" link in the Programs list's Coach section is 43 px tall at 375 and 320, one under the 44 the app keeps.
- On c50f1a1 only (going back): a program that was away shows those days as "Missed workout" because the older app does not know `away`. Nothing is written until the owner taps Skip there. Same class as the known gap in the merge notes; worth one line in them.

## What was checked, and how

All scripts are in `/private/tmp/claude-501/s/432179624025/scratchpad/final-review/`.

| Area | How | Result |
| --- | --- | --- |
| Full gate | `node tools/verify-project.cjs` on 4755ad8 | Passed |
| Every file named by the offline list, all 216 pages, the late loader, `offline-guides.json` and the thumbnail list is in the commit with the same letter case (GitHub Pages is case-sensitive, this Mac is not) | `tree-check.cjs` against `git ls-tree 4755ad8` | 5,319 references, 0 missing |
| Offline list across the merge | compared `shellFiles` of c50f1a1, the three branches and the merge | 83 to 93 files; nothing dropped; every branch's entries present |
| Update from c50f1a1 and back, as published under `/Workout-app/` | `phone-update.cjs` and `d3-sw-update.cjs`, own server on 8463 with `MOUNT=/Workout-app` | Both passed |
| Several programs against the phone's exact storage code (the suite's fixture is the older c262570) | `tools/test-programs.cjs` re-pointed at c50f1a1's `program.js` and `workout-storage.js` (`test-programs-c50f1a1.cjs`) | 24 of 24 |
| Going back with everything new saved: two programs, a program in use that was away, AI coach on with key, meter, record, chat, overview and an open card | `x-back.cjs`: 13 new pages, 9 pages of c50f1a1 with a byte comparison of `localStorage` after each, then the new version again | Every byte kept; programs, chat, card and key row still shown. The older app's backup has no key and no coach state |
| Coach cards with several programs | `x-cards-programs.cjs` (Node) and `x-merge.cjs` (browser, fake service): card for A refused after swapping to B; Undo refused after a swap; a lighter week waits for its own program and is put back when it returns; a card for a deleted program does nothing | 5 of 5 and 8 of 8; no program or shelf byte moved on a refusal |
| What is sent | `x-merge.cjs`: the four request bodies hold the new titles (Incline Dumbbell Press, Triceps Pushdown, Cable Glute Kickback), only the program in use, no saved program, no joint action, no key | Passed |
| Key | `x-merge.cjs`: 6 requests seen by the fake service; each to `/fake-anthropic/v1/messages`, key only in `x-api-key`, never in a body, no referrer, no cookie. The backup file made by Home's Download backup button has `programs` and holds no key, no coach state, no chat and no record | Passed |
| Content Security Policy | only `index.html` and `coach.html` name `api.anthropic.com`; all 216 pages carry a policy | Passed |
| Model ids, prices, thinking settings, API version | read against the current API reference: `claude-haiku-5-5` $0.10/$0.50, `claude-sonnet-5-5` $2/$10, cache read a tenth and write 1.25 times; `disabled` (Haiku) and `between_tools` (Sonnet) are both accepted at effort `low`; version `2026-10-21` changes nothing this request uses | Matches `coach-ai.js:24-29` |
| Offline, from the saved set only | `x-offline.cjs`: Coach page, key row, Home with its eight late files, Programs list (with `exercise-search.js`), a program's week, the logger, Library filtered by a joint action, About | All opened; the only own request that failed is the guides list, which is network-only by design and unchanged from c50f1a1 |
| Retitled exercises | Node: found by old and new title; same equipment class; all 211 titles have one. Browser: the logger shows the new titles and one joint action under the name | Passed |
| Layout, merge-changed screens only | Home with the coach row and "View program", and the logger with the joint action and the coach's target, at 375 x 812 and 320 x 568 (`shots/x-home-*.png`, `shots/x-logger-*.png`): no sideways scroll, Start on the first screen | Passed |
| Programs list and a day's view with the coach's link (the hooks patch inside step C's page) | `x-programs-shot.cjs` at 375 x 812 and 320 x 568 | No sideways scroll; new titles; no joint action on a day's view |
| Hooks patch | `git apply --check -R` of `planning/AI_COACH_HOOKS_2026-12-17.patch` without the hand-applied file | Every other hunk is in the tree |
| Style tokens | every custom property used without a fallback is defined; c50f1a1's motion tokens removed nothing the branches use | Passed |

## Left as found

- An older headless Chrome (process 19285, started 2026-12-17 09:55, profile `workout-check-J6n1H5`) is still running on this Mac. It is not from this review, so it was not stopped.
- My servers (ports 8461 to 8464) and browsers are closed. The worktree holds only this file as a new, uncommitted file.

## Not checked

- A real iPhone: Safari's own password prompt on the key field, the Home Screen app's storage, real update timing on mobile data.
- A real Anthropic request or key (by instruction): real refusals, real token counts against the app's estimate.
- IndexedDB (food, photos) in my own going-back run; `phone-update.cjs` compares it and passed.
- An update interrupted part way by a dropped connection; relied on the worker's all-or-nothing install into a new named cache and on `d3-sw-update.cjs`.
- The full set of shared browser checks (39), which the merge notes report as passing; I ran only the two update checks from it.
- Whether the owner's GitHub account has other Pages sites (S3).
- Keyboard and screen-reader passes on the merged screens.

## Fix check (2026-12-18, uncommitted diff on 4755ad8)

Fixes only, not a new review. No app file was edited and nothing was committed. Scripts: `/private/tmp/claude-501/s/186991934463/scratchpad/fixcheck/` (`x.cjs` storage, old code beside new; `y.cjs` put-aside; `z.cjs` Home).

**Verdict: ready to commit.** No Must, no Should. Two Could, both below.

| Finding | State | New bug |
| --- | --- | --- |
| S1 full phone | Closed | None |
| S2 stale Home | Closed | None |
| S3 key wording | Closed at the two places named; one more place keeps the old sentence (Could) | None |
| Program with no id | Closed for the case reported; a new one-time copy in a nearby case (Could) | One, Could |

### S1: closed

- `workout-storage.js:904-932`: `makeRoom` (`:910-919`) drops `workout-optimizer:coach-ai-log` first (`:911`), then half the rules log, then the rest. `withRoom` (`:920-932`) tries again after each step and gives up only when nothing is left to drop.
- Run with a full browser and `finish()`, old code beside new:

  | What is saved | 4755ad8 | With the fix |
  | --- | --- | --- |
  | AI record only | refused | saved, record gone |
  | Rules log only | saved, log halved | the same |
  | Both | saved, rules log halved, AI record kept | saved, AI record gone, rules log whole |
  | Neither | refused | refused |
  | Both, and still no room | refused, rules log gone | refused, both gone |

- No save that worked before is refused now. `swapProgram`, `storeProgram`, `saveProgramAndUnit` and `saveDraft` were all refused with only the AI record to drop; all four are saved now.
- Never dropped in any run: chat, the week's overview, the spending meter, the key, settings, workouts, the program and the saved programs. The meter is its own key (`coach-ai.js:483`), so dropping the record does not reset the monthly limit.
- A write that fails for another reason (not a full browser) drops nothing.
- The Coach page already lives with a missing record ("Clear" removes the same key, `coach-ai-client.js:165`).
- Tests: `tools/test-programs.cjs:312`, `tools/test-coach-ai.cjs:710-718`.

### S2: closed

- `coach-ai-home.js:14-15` keeps the worker that served the page; `:97` returns from `work()` when another has taken over. Same test as `app-navigation.js:62-63`.
- The check and the adding of the eight scripts run in one turn, with nothing awaited between them.
- Shown (`z.cjs`): worker replaced, no file loads; same worker, they load; with the check taken out, they load after a takeover (so the test at `tools/test-coach-ai.cjs:677` does test it). Home restored from the back/forward cache after a takeover loads nothing either.
- A page the first worker merely claims is not stale (`servedBy` is null), as for "+".

### S3: closed at the two places named

- `coach-ai-page.js:124` and `about.html:41` now say any other site at albert-0cs.github.io could read the key, and name the $5 limit and expiry date. Step 2 (`coach-ai-page.js:127`) is no longer optional. The Console does have a monthly spend limit per workspace.
- **Could:** `coach-ai-page.js:353`, the "Your key" card shown on every visit once a key is saved, still reads "On this phone only, never in a backup. Anyone holding this phone unlocked could read it." It should say what `:124` says.
- Could, smaller: the address is typed into both texts. If the app moves to its own domain (the review's option c), both sentences become wrong.
- The offline fingerprint is current (`75f1938679`), and the test counts in `README.md` and `CLAUDE.md` match (26 and 42).

### Program with no id: closed for the case reported

- `workout-storage.js:685-690` (`contentId`, `withId`), used at `:694` (`newPrograms`), `:725` (`readBackup`) and `:842-843` (`restoreBackup`).
- A file with saved programs that have no id, on a phone that doesn't hold them: both are added once, and the same file again adds nothing, with either choice for the program. At 4755ad8 they were left out.
- A file whose program in use has no id, restored with "keep my program": put aside once, paused exactly like one with an id (`y.cjs`); again adds nothing.
- Programs already on the phone were never changed or removed in any run.
- An id of `''` or `0` is left out, as before. A file naming the same no-id program twice adds it once.
- **Could, new with this fix:** when the phone itself still holds the program without an id, restoring adds one copy of it to the saved programs. At 4755ad8 nothing was added. It happens once; the copy can be deleted; nothing is lost.
  - The phone's own backup, program in use has no id, "keep my program": a second "First" appears among the saved ones (`x.cjs` case c).
  - The phone's own backup, a saved program has no id: "Second" is saved twice, once with no id and once as `r…` (case d).
  - One file restored first as the program in use, then again with "keep my program": the second restore adds a copy (case b2). So "the same file again adds nothing" holds only when the phone doesn't already hold that program without an id.
  - Cause: `newPrograms` (`:692`) knows the programs here by `idOf`, which is null for these, while the file's copy now gets an `r…` id.
  - Fix, if wanted: at `:692`, count a program here that has no id by the same content id (`idOf(withId(program))`), reading the saved ones as the export does (`readSavedPrograms`).
  - Why only Could: the first commit (301bebd, 2026-12-01) already gave every program an id, so the owner's phone should hold none.

### Run

- `tools/test-programs.cjs` 26 pass, `tools/test-coach-ai.cjs` 42 pass, `tools/test-backup.cjs` 37 pass.
- Not run: the browser checks (the lead has them) and `verify-project.cjs` as a whole.
