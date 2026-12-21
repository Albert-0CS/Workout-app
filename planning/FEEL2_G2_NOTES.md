# Feel Run 2, G2: food numbers at once (notes)

Branch `feel2-food` from `fa9a335`, port 8502, checks copy `~/Projects/Workout-app.tools/browser-checks-feel2-food`.
Not committed.

## What it does
Home's food card and the Nutrition day screen paint today's numbers in the first frame from a small copy in
localStorage, then read IndexedDB as before and correct in place. The card and the screen keep their layout, so a
correction changes text, never position. With no usable copy they behave as before: dashes on Home, and on Nutrition
the day screen waits for the read.

Nutrition painted from the copy shows the date row, strip, training chip, totals, water, steps and last weigh-in, and
it is marked `data-early` and `aria-busy` until the read (see the fix round: no longer `inert`). The meals, the strip's dots and the 2 kg re-check prompt come with the read.

## Files
- `food-glance.js` (new, `window.foodGlance`): `build` (one view of the day for both screens, from the reads and
  `nutritionData`), `check`, `pack`, `read`, `write`, `clear`. The Nutrition note words moved here from `nutrition.js`,
  unchanged.
- `home-nutrition.js`: paints from the copy before `refresh()`. `refresh` also reads `targetsOffOn(day)`, which the
  shared note needs. It draws through `build`, writes the copy only after a full read of today, and clears it when the
  read fails. `drawExtras` now takes the view.
- `nutrition.js`: `renderSummary(view)` and `renderExtras(view)`. `render()` builds the view and writes the copy only
  when today is shown and was read. An early paint before `S.open()` is used only when today is the day shown.
- `home-data.js`: the restore clears the copy before anything changes. The key is named here as well, because
  `settings.html` has no `food-glance.js`.
- `nutrition-storage.js` (one block, listed as the brief asks): `upgrade` from version 0 (a database made from nothing,
  i.e. a first visit or a wipe) clears the copy.
- `tools/test-food-glance.cjs` (new, 9 tests), registered in `tools/verify-project.cjs` (both lists).
- Applied in this worktree for checking only, listed under Needs at merge: `index.html`, `nutrition.html`,
  `service-worker.js`, and the shellVersion stamp.
- Checks copy: `g2-food-at-once.cjs` (new).

## The saved data (for the data security review)
One key: **`workout-optimizer.food-shown`**, a JSON object of about 1.3 KB. It is device state, like `last-export`.
- The key uses a **dot, not a colon**. `first-run.js` here and in `ec47b60` counts any `workout-optimizer:` key as
  saved data, so a colon key would hide the welcome from a new person. `storageUsed` (the backup size line) also counts
  only colon keys.
- Fields:
  - `v`: 1, the copy's version. Any other version is ignored and removed.
  - `day`: `YYYY-MM-DD`, the day the numbers are for. It is used only when it equals today.
  - `unit`: `lb`/`kg`, the weight unit it was drawn in. It is used only when it matches, because water is worded in that
    unit.
  - `kcal`: `{ eaten, text, of, rest, label, progress: { fill, isOver } | null }`. Calories eaten, the words shown
    ("1,000", "of 2,400 kcal", "1,400 left") and the spoken label.
  - `macros`: 3 lines `{ key, name, text, unit, rest, label, net, progress }`. Protein, carbs and fat as shown;
    `net` means the carbs line is net carbs.
  - `empty`, `hasTarget`: booleans (anything logged; targets in force).
  - `style`: the diet style's name, or null. `fibre`: the "Net carbs: 6 g of fibre taken off." line, or null.
  - `note`: Nutrition's line under the totals, or null. `setTargets`: whether "Set your targets" shows.
  - `water`: `{ ml, unit, text, goalText, label, fill, percent, done }`, today's water against its goal.
  - `lastAdd`: the ml of the last water add (Undo's name), or null.
  - `steps`: `{ steps, text, goalText, label, fill, percent, done }`.
  - `hold` (fix round): `{ height, width }` or null. This is the room in CSS pixels that the 2 kg prompt took between
    the totals and water and steps, and the window width it was measured at. Two layout numbers: nothing about the
    prompt, the weight or the body fat.
- What it never holds: food names, brands, meals, entries, ids, times, body weight, body fat, profile, photos.
  `pack` copies these fields only, whatever else the view carries (tested).
- Never in a backup: `exportAll` and `home-data.js` build the file field by field. The test checks that no other file
  names the key, and the browser check checks the downloaded file. Never sent: `food-glance.js` has no network call
  (tested).
- When it is ignored and removed:
  - its day is not today;
  - the unit differs;
  - it fails `check` (a type, length cap of 200 characters, fill range, the macro order);
  - before a restore;
  - when the food database is made from nothing;
  - when a read fails, or a write fails because storage is full.
  A write happens only when the text differs.
- `ec47b60` and the new key (tested against the snapshot): its `first-run.js` does not count it, its `exportAll` has
  none of it, its `storageUsed` counts 0 for it, and it reads its own data as before. It never names the key.

## Checks (real results)
- `node tools/test-food-glance.cjs`: PASS, 9 tests.
- `node tools/verify-project.cjs`: PASS (exit 0). One earlier run failed on a timing test (`test-offline` 229 ms, then
  `test-food-search`'s lookup time) while four builders shared the Mac; it passed alone and on the rerun.
- `g2-food-at-once.cjs` at 375 x 812 and 320 x 568 with touch: PASS, 70 checks, no page errors. Covered:
  - Home's first frame has the numbers with no dash or change after it, and the card's height and what sits under it
    never move.
  - Nutrition's first frame has the day screen with the numbers, inert, then usable, with totals and extras unmoved.
  - A copy out of date corrects in place with no dash between (the read can also land before the first frame).
  - Yesterday's or an old copy is never shown. Another unit shows dashes.
  - A restore removes the copy, and the backup file has none of it.
  - A cleared IndexedDB ends on 0 and rewrites the copy.
- Existing checks, in the checks copy: `s-home` PASS, `s-day-extras` PASS, `s-backup` PASS (`OLD_ROOT` = 8002f23),
  `ux-first-run` PASS with 278 checks (`OLD_ROOT` = a173889; the welcome still shows with the key present), and
  `h-home-previews` PASS after an update. Its cold start removes the key first, so the no-copy case (dashes) is still
  tested. A new step does a second cold start with the read held back 1.5 s and the copy present: the numbers are there
  before the read, unchanged after it, with layout shift 0. `s-nutrition` was not run (over 10 minutes).

## Decisions
- The copy stores what is shown (words and numbers), not records: both screens draw the same thing from it, and no
  entry or name is needed.
- (Changed in the fix round.) Nutrition's controls stay live while the copy shows. A tap is held and made after the
  read.
- Home's water buttons are not held: they write to IndexedDB themselves.
- Nutrition's early paint is used only for today, and only when Nutrition opens on today.
- Brief notice of a wipe: a database cleared while localStorage stays can show the old numbers for one frame, until the
  read clears the copy and draws 0. The copy cannot be checked against IndexedDB before the first frame. A browser
  "clear website data" removes both at once.
- Not stored: the strip's dots and the re-check prompt. When the prompt shows (rare, until Not now), water and steps
  move down once at the read.
- (Fable fix round, the lead's ruling against the review's dashes.) When Home's read never answers, after 5 s the card
  stops waiting (`data-early` goes) but keeps the copy's numbers, and no message is added. The copy holds today's numbers,
  checked against its day, unit and shape and last confirmed by a read, so dashes would hide right numbers. Before G2 a
  stuck read gave dashes with no message, so none is added now either. A read that comes late still draws.
- (Fable fix round.) Yesterday's whole copy is no longer removed when it is read on a new day: it is never shown, and the
  next write replaces it. That way Home's first write of the day keeps the 2 kg prompt's room. Another unit or a bad
  copy is still removed at once.

## Needs at merge (G1 owns the tab pages' tags; `service-worker.js` is no step's)
1. `index.html`: `<script src="food-glance.js" defer></script>` on the line before
   `<script src="home-nutrition.js" defer></script>`.
2. `nutrition.html`: `<script src="food-glance.js" defer></script>` on the line before
   `<script src="nutrition.js" defer></script>`.
3. **`food-glance.js` must stay a plain early `defer`** (not late-loaded or loaded on use), after `nutrition-data.js`,
   before `home-nutrition.js`/`nutrition.js` and before the render-blocking `app-navigation.js`. `home-nutrition.js`,
   `nutrition.js` and `nutrition-data.js` also have to run before the first frame, or the numbers cannot be in it.
   `tools/test-food-glance.cjs` fails otherwise.
4. `service-worker.js` `shellFiles`: `'food-glance.js'` after `'home-nutrition.js'`. Then `node tools/stamp-offline.cjs`
   (this worktree: `13aa33afe1` after the Fable fix round; re-stamp after the merge).
5. `tools/verify-project.cjs`: `'test-food-glance.cjs'` in the syntax list, and the `require('./test-food-glance.cjs')`
   line after `test-day-extras.cjs`.
6. `AGENTS.md`, for the lead: a line on the copy under Nutrition today, and the key in the storage list.

## Not done
- Not measured on the phone.

## Fix round (2026-12-21; reviews `FEEL2_G2_REVIEW.md` and `_REVIEW_2.md`, the lead's list)
- **M1, the bars:** while painting from the copy, `nutrition.js` sets `still`, so `fillTo` draws each bar and circle at
  the copy's value with no movement and records it in `lastFill`. The read moves a bar only when its number changed, from
  the copy's value. The frame time is clamped at 0, so a fill never dips below its start (review 1's could).
- **S1, taps before the read:** the screen is no longer `inert`. A capture-phase click listener holds any tap on the day
  screen, the dock or the ⋯ button while `data-early` is set (`preventDefault` and `stopImmediatePropagation`).
  `load()` then makes it once after the read draws, found again by the control's first `data-` attribute (with its value,
  else without). Only the last tap is kept. `?add=1` and `?water=1` go first and drop a held tap. A failed read drops it.
- **S2, the 2 kg prompt:**
  - The copy keeps `hold`, the room the prompt took, measured after the read as
    `extras.top - summary.bottom - extras' margin-top`.
  - The early paint gives `[data-recheck]` that `min-height`, only at the same window width. The read clears it.
  - Home's write keeps the day's `hold` (its view has none). Not now calls `foodGlance.setHold(null)`.
  - No new personal data.
- **S3, a missing `food-glance.js`:**
  - Both pages use `window.foodGlance ?? null`. With no module they reload once a visit. The sessionStorage mark is
    `workout-optimizer:food-glance-reload`, its own, because `home.js` clears its mark on every good page and would
    loop.
  - On a second miss, Nutrition says "The app was updated. Reload to continue." and Home shows its dashes and message.
  - Both early paints are in `try`: an error gives the screen back to the read and clears the copy.
  - Home's drawing after the read is in `try` too (review 1, could 2): an error shows dashes and clears the copy.
- **S4, the check:** `g2-food-at-once.cjs` now:
  - holds every `indexedDB.open` answer back (`test:idbdelay`, 400 ms, 1,500 ms for the tap steps);
  - gives every copy that must not show 9,999;
  - checks the bars and circle per frame, a tap on + Add food and on + water before the read, and the prompt's room.
- **Could, failing IndexedDB:** `showMessage` clears the copy.
- **Security C3:** `check` takes a copy only with exactly the packed keys, at every level. **Security C2:**
  `workout-storage.js` `makeRoom` drops the copy first when the browser is full (the key is named there; tested).
- **G1 item 6:**
  - Nutrition's strip uses four `Intl.DateTimeFormat`s made once, with the same words as before.
  - Home's `fit` resets all three macro lines, measures them in one layout, and measures again only a line that
    overflows.
- Tests: `test-food-glance.cjs` now has 12 (exact keys, `hold`, `setHold`, full storage, the guards).
- Results, port 8502, one browser at a time, server stopped after:
  - `verify-project.cjs` PASS (exit 0). `test-food-glance` PASS, 12 tests.
  - `g2-food-at-once` PASS, 96 checks at 375 and 320.
  - `s-backup` (`OLD_ROOT` = 8002f23), `h-home-previews`, `s-home`, `s-day-extras` PASS.
  - `ux-first-run` PASS, 278 checks (a173889). `s-nutrition` PASS (2dcf8ed; count in the report).

## Fable fix round (2026-12-21; review `FEEL2_G2_REVIEW_FABLE.md`, the lead's list)
- **S1, the strip's words after a time-zone change:** `nutrition.js`'s four `Intl.DateTimeFormat`s now use
  `timeZone: 'UTC'` and format `new Date(Date.UTC(y, m - 1, d))` (`utcDate`), as `history.js` does. The month heading,
  weekday, the 1st's month name and the spoken label are now the date's own words in every zone, and stay right with
  the page left open across a zone change. G1's saving is kept (made once).
- **C1, a held tap after leaving:** `pagehide` drops `heldTap`, so Back (from the back/forward cache) opens no sheet
  unasked. Checked against the reviewer's `probe-c.cjs`: without the line the Add food sheet opened; with it, none.
- **C2, the prompt's room across a new day:** `food-glance.js` `read` leaves a whole copy of another day in place (it
  still returns null and is never shown). `write` with no `hold` in the view (Home) keeps the stored copy's room
  whatever its day. Nutrition's own read measures it again. No new data: the same two layout numbers.
- **C3, a stuck read on Home:** a 5 s timer, only when the copy was painted, removes `data-early` and logs a warning.
  The numbers stay, no message is added, and a late read still draws. See Decisions.
- **C4, no change:** for the phone list. Try the date label and + Add food in the first moment after opening Nutrition.
  If the date picker or the keyboard does not open, leave that control out of the hold.
- Tests: `test-food-glance.cjs` has 13. The read and write rules are changed for C2 (a new day from Home keeps the room,
  Nutrition says again, another unit carries none). A new test formats the strip's words in a fresh Node made in Los
  Angeles, Tokyo and UTC, then moved to New York, Tokyo and Honolulu. With the old formatters it gives "Sunday,
  December 20".
- `g2-food-at-once.cjs` adds:
  - C1 at both widths: a tap held, then Home, then Back with `persisted: true`. Nothing opens.
  - C2 at both widths: a copy dated yesterday at 9,999 is never shown, Home's copy keeps the room, and water and steps
    don't move on Nutrition.
  - C3 at 375: the read held 7 s. Waiting at 1 s; after 5 s not waiting, with the same numbers and no "not read yet";
    the late read then draws 250.
  - S1 at 375: made in Los Angeles, then Tokyo with the page open. The month heading, today's weekday and date, and the
    spoken label all match `toLocaleDateString` in the new zone ("Tue", "22", "Tuesday, December 22").
- `service-worker.js` restamped: `13aa33afe1`.
- Results, port 8502, one headless browser at a time, server stopped after:
  - `verify-project.cjs` PASS (exit 0). `test-food-glance` PASS, 13 tests.
  - `g2-food-at-once` PASS, 111 checks.
  - `s-home` PASS and `h-home-previews` PASS.
  - `s-nutrition` PASS, 1,326 checks (`OLD_ROOT` = 2dcf8ed). A first run without `OLD_ROOT` passed every check and failed
    only on the missing `/old/nutrition.html`.
- Not done: nothing is committed.

