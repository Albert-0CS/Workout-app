Nutrition step 2b part 1 review and Home rulings, 2026-12-03, by the Fable reviewer

# Review: nutrition step 2b, first commit (Food tab), uncommitted on `main`

**Verdict: not ready to commit as is. Four fixes first (messages and Undo hidden under the sheet, double-tap duplicates, Log under the keyboard, a serving weight that rounds to 0). The schema, rounding, day keys, tab bar and stacking fix are sound.**

Everything below was read from the code or run. Nothing in the repo or vault was changed. The keyboard result is a headless simulation (faked `visualViewport`), not a phone check. My probes are in `C:\Users\alber\AppData\Local\Temp\claude\b0147d3e513e77ed\bb85dc41-3008-47b3-9b57-0433059b1454\scratchpad\rev\`.

## Must fix before commit

**M1. The toast sits under the modal sheet, so save errors and the food Undo cannot be seen or tapped.**
- Where: `nutrition.html:61` (the toast is a plain `div` outside the dialogs), `nutrition.css:156`, used by `saveFailed` (`nutrition.js:75`, called at 283, 456, 468, 564, 579) and the food-delete Undo (`nutrition.js:583`).
- What: `showModal()` puts the sheet in the top layer and makes the rest of the page inert. The toast is drawn at y 449 to 497 on a 375 x 667 screen, behind the sheet.
- Scenario 1: storage is full, or WebKit's connection stays dead after the one retry. You tap Log; the sheet stays open and nothing appears. Probed with a forced `QuotaExceededError`: toast text was "That could not be saved. Try again.", the hit test at its centre returned `DIV.grid-2` (the sheet). Screenshot: `C:\Users\alber\AppData\Local\Temp\claude\b0147d3e513e77ed\bb85dc41-3008-47b3-9b57-0433059b1454\scratchpad\rev\shots\food-375-failed-save.png`.
- Scenario 2: My foods, open a food, tap Delete food (8 px under Save food). The food is gone with no confirm and the Undo is behind the sheet (hit test returned `DIV.sheet-top`). Screenshot: `C:\Users\alber\AppData\Local\Temp\claude\b0147d3e513e77ed\bb85dc41-3008-47b3-9b57-0433059b1454\scratchpad\rev\shots\food-375-food-deleted.png`.
- Why the check passes: `s-nutrition.cjs` presses Undo with `.click()`, which works on an inert, covered button.
- Fix: while a dialog is open, show the message and Undo inside it (a status line with `role="status"` above the primary button, or append the toast node to the open dialog). Test with `elementFromPoint`, not `.click()`.

**M2. Two taps make two records.**
- Where: `nutrition.js:401-407` (Log), `435-439` (Quick add), `552-571` (Save food). Each click makes a new id and nothing blocks a second click while the write is pending.
- Probed: two clicks on Log gave two "Greek yogurt 60 g" rows; two clicks on Save food gave two foods.
- Scenario: after the app sat in the background, the first Log goes through the reopen-and-retry path and takes longer; you tap again.
- Fix: one busy guard around `logged`, `store` and the food save (ignore and disable until settled), and make the id when the view opens, so a repeat writes the same record.

**M3. Log is below the fold when the keyboard is open.**
- Where: `nutrition.css:93-108`, `nutrition.js:229-237`.
- What: the amount step in grams is 481 px tall. With a 260, 300 or 336 px keyboard on a 667 px screen the sheet is 382, 342 or 306 px, and Log sits at 430 to 482, scrolled out of sight. The grams field stays visible.
- The decimal keypad on iPhone has no return key, so Log is the only way to submit.
- By my arithmetic it is also about 12 px short on an 844 px iPhone, and worse with a brand line or a "For Wed, Dec 2" line.
- Fix: make the action row sticky at the bottom of the sheet with a solid background (`position: sticky; bottom: 0` on Log and `.sheet-actions`). Then do the phone check the Build Order asks for.

**M4. A serving weight that rounds to 0 saves a food nobody can see.**
- Where: `nutrition-data.js:289` checks `size <= 0` before rounding; line 292 stores `round1(size)`.
- Probed: weight "0.04" gave no error, the food count went 3 to 4, and the food is missing from My foods and the add list, because `checkFood` rejects `size: 0` on every read.
- Fix: test `round1(size) <= 0`. `readAmount` already does this.

## Optional, most useful first

1. **Serving name lost on entries logged in grams.** `makeEntry` (`nutrition-data.js:149-159`) stores `servingLabel: null` for grams and `reamount` (171-175) falls back to "1 serving". Probed: a 60 g entry of a food with "1 pot = 170 g", edited by servings, shows "1× 1 serving (170 g)". Decide now whether the label is kept whatever the unit; it is a stored field.
2. **Failed Undo cannot be retried.** `nutrition.js:64-74` clears `undoAction` before running and then says "Try again". Keep the action when it fails.
3. **Focus drops to `<body>` whenever the sheet's content is replaced** (pick a food, New food, Back, switch base, add or remove a serving). Probed. Move focus to the sheet heading on a view change.
4. **Toast as a live region.** Text is set while it is `hidden`, then it is shown; VoiceOver often says nothing for that. Keep the region rendered and change its text.
5. **A backdrop tap discards a half-typed New food form** (`nutrition.js:225`). Close on backdrop only when nothing is typed.
6. **"1,200" in a calories field is read as 1.2, stored as 1 kcal** (`parseNumber`, `nutrition-data.js:40-47`). Only reachable by paste or a full keyboard; a three-digit group after a comma in a whole-number field could be refused.
7. **A database open that never answers leaves "Food" and a blank page** (probed). Add a message after a few seconds. A database newer than the code shows the "Private browsing can block it" text; a `VersionError` should say "The app was updated. Reload."
8. **Records that fail `checkEntry` or `checkFood` vanish silently** (`nutrition-storage.js:156`). Count them and show a quiet line.
9. **`run()` resolves `undefined` if `work` ever awaits something that is not an IndexedDB request** (`nutrition-storage.js:91-112`). Not reachable today; guard it before commit 2's merge plan.
10. **Rollover while a sheet is open** logs to the new day with no sign. Capture the day when the sheet opens.
11. Write into the Data and Storage note: a quick add stores `amount: null, unit: null`; a settings record is `{ key, value }`.
12. `.toast button` uses `#0f766e`, not a token (contrast on the toast is 4.64, fine).

## Against the notes, decision by decision
- **D1, D2**: met. Order Home, Log, Food, Program, Library; fork-and-knife icon; fits at 320 and 375.
- **D3**: met. Four slots, clock suggestion, visible four-way choice, per-slot "+ Add".
- **D4**: met. Local `YYYY-MM-DD`, noon-anchored date maths, "Wed, Dec 2". Clock-change days checked.
- **D5, D7**: met.
- **D8**: met. Stored rounded, sums of stored values, edit from the entry's own `per`; 767 / 50.3 / 112.6 / 18.8 and 585 reproduce.
- **D9**: met. Store names, key paths and indexes match the note exactly. Tombstones only for foods, meals, entries and photos. Delete and Undo are each one transaction, so neither half can land alone. Undo after a pruned tombstone still restores the record. Prune keeps the newest 5,000.
- **Retry**: puts are idempotent and a retried delete returns null, so a retried write cannot apply twice.
- **D25**: met (neutral text, striped bar).
- **D26**: met for entries; broken for foods by M1.
- **D28**: met, except the Meals button (commit 2).
- **D30**: met.
- **D31**: met. No `innerHTML` or equivalents; typed markup stays text.
- **Database unavailable** (missing, throwing or erroring): a plain message, day and Add food hidden, never an empty day.
- **Other, verified by probe**: every control is at least 44 px and nothing overflows sideways at 320, in every sheet. Contrast is fine.
- **Departures the builder did not list**: no "About your targets" link (fine until 2c); "+ Add" on every slot, not only empty ones; an Undo for deleted foods (a good addition once reachable).

## Rulings on the listed departures
1. **No Day | Progress switch**: accept; add it in 2d.
2. **Menu has only My foods**: accept; Meals in commit 2, About your targets in 2c.
3. **No training-day chip**: not a departure; Build Order puts it in 2c.
4. **Target bars drawn if a `targets` record exists**: accept. It is tested, and nothing can write one before 2c. 2c must validate the record; `targetFor` returns it raw.
5. **`nutrition-in-use` flag**: not a departure; the Day Log note specifies it. Under the owner's new direction it has no job (see below). No test notices if it is never set.
6. **Entries in logged order**: accept; the notes are silent.
7. **30-second date re-check**: accept; it covers an app left in the foreground across midnight.

## The tab-bar stacking fix: correct, keep it
- **The bug is real on `main`.** I served HEAD's `styles.css` and `app-navigation.js` from a scratch overlay. At 375 and 320 px the library's card links cover every tab at most scroll positions. Profile pages cover Log and Program with the rotation and muscle buttons. Home in sample preview covers the bar with the chart.
- **The rule fixes it and changes nothing else.** No tab is covered on any of seven pages at five scroll positions. Hit tests on a 12 px grid with the rule on and off differ only inside the tab bar: 0 differences elsewhere on Home, the logger, Program, the library and two profiles.
- **Other stacking**: the header is not sticky anywhere. The logger's picker uses `showModal`, so it is above everything. The skip link (10) and the Food toast (7) stay above the bar; the dock (5) stays below.
- **`:has()`**: the bug needs `view-transition-name` (Safari 18+), and `:has()` is in Safari 15.4+, so no iOS version has the bug without the fix. Without `:has()` the rule is dropped and nothing changes.
- **Five tabs and the header**: fit at 320 and 375; the header stays on one row at 701, 760 and 900 on Food, Home and a profile.

## Tests
- **`tools/test-nutrition.cjs`**: 40 mutations in a scratch copy, 37 caught. Survivors: removing an index, changing the `deleted` key path (it only checks store names), and a midnight anchor for date maths (equivalent in nearly all time zones).
- **`s-nutrition.cjs`**: 19 mutations, 9 caught (tombstone written, tombstone removed on Undo, retry, header lift, header icons, rollover, edit slot, Undo shown, over text colour). Survivors:
  - four tab columns instead of five (the fifth tab wraps to a second row and the check still passes; assert one row);
  - the over-target bar turned red (only the text colour is checked);
  - prune never runs;
  - missing indexes (two mutants);
  - Next not clamped;
  - clock slot ignored;
  - flag never set;
  - `nutrition.html` missing from the worker (the unit test catches that one).
- One mutant (targets key path) hung the scenario: its IndexedDB helpers have no error path. I stopped it.
- **In scope with no test**: M1 to M4, focus, Escape and backdrop, the date picker, the 6-second expiry, the database-unavailable and updated-elsewhere messages, an offline run of the page.

## Check outputs
- `node tools/verify-project.cjs`: exit 0. Progression 29, programs 18, coach 11, nutrition 17, lock 7, backup 25; 211 profiles, 4,717 references.
- `s-nutrition.cjs`: exit 0, 156 ok lines. `s-home.cjs`, `s-logger.cjs`, `s-workout-redesign.cjs`: exit 0.
- Running them rewrote the screenshots in `C:\Claude\.tools\browser-checks\`. I looked at `nutrition-day-375.png`, `nutrition-tabs-320.png` and `nutrition-target-375.png`; they look right.
- **Service worker**: stamp is current. After one visit to Home the saved set holds all five nutrition files, and `nutrition.html?add=1` is answered through the worker. I did not do an airplane-mode run.
- `workout-storage.js`, `home-data.js`, `home.js` and `index.html` are untouched.
- `git status` lists `library.css` and `anatomy-rotation-preview.html` as modified, but both are byte-identical to HEAD (stale index timestamp).
- The server on port 8000 was not touched.

## Owner direction 2026-12-03: rulings for the Home changes

### 1. Food today card on Home (replaces D23's timing and content)
- **When**: its own reviewed commit after this one is fixed; it no longer waits for 2c.
- **Where**: directly under the workout card (`#workout-day` and the storage-error line), above the Last workout / Exercise history grid, as the Day Log note says.
- **Shown**: always on the real Home, because it is now the entry point. Hidden in `?preview=sample`. Always today's date, whatever day the calendar strip has selected.
- **Before targets**: calories large with "kcal eaten", then Protein, Carbs and Fat in grams. No bars, no "left". With nothing logged: zeros and "Nothing logged yet today."
- **After targets (2c)**: "1,106 of 2,370 kcal", "1,264 left" or "120 over", a thin teal bar; three macros as "89 / 170 g" with thin bars; over is neutral and striped (D25). Same text equivalents as the day screen.
- **Reading**: a new `home-nutrition.js` reads through `nutritionStorage.entriesForDay(today)` and `targetFor(today)` and sums with `nutritionData.sumTotals` and `progress`. Not raw IndexedDB, so there is one schema, upgrade and validation path. `home.js`, `home-data.js` and `workout-storage.js` stay untouched.
- **No layout jump**: put the card's markup in `index.html` with a fixed structure. Numbers start as "–", not 0. Both states have the same height (reserve the bar row always). List the three scripts before `app-navigation.js`: it is `blocking="render"` and deferred scripts run in order, so the card is unhidden before first paint.
- **Failure**: if the database cannot be read, the card says "Food log is not available in this browser." and keeps the dashes and the button. Never zeros.
- **Refresh**: on `pageshow` from the back/forward cache, on becoming visible, and when the day key changes.

**Start logging from Home**
- A 44 px "Add food" button links to `nutrition.html?add=1`; the card's title row links to `nutrition.html` with the teal chevron.
- `nutrition.js` needs:
  - read `add` once at start;
  - after the first successful `load()`, and never in a message state, call `openAdd()` with the slot from the clock at that moment (do not pass a slot from Home, which can be stale);
  - then `history.replaceState(null, '', 'nutrition.html')`, so a reload or a back/forward return does not reopen the sheet.
- Focus lands on Done as today, so the keyboard stays closed.
- No history entry for the sheet. Back from Food returns to Home. After Log you stay on Food.

**What in the reviewed code makes this harder; change now**
1. The summary numbers and screen-reader wording are built inside `nutrition.js` (128-171). Move the pure part into `nutrition-data.js` (a `daySummary(entries, target)` returning totals, progress and label text), unit tested, so both pages say the same thing.
2. `nutritionStorage` has no `close()`. Home should close after reading, so it stays eligible for the back/forward cache and never holds up a later upgrade.
3. `--protein`, `--carbs` and `--fat` are declared on `.nutrition-page` (`nutrition.css:3-7`). Home must use the `--chart-*` tokens directly, or the three move to `:root` in `styles.css` (shared file, announce it).
4. Do not load `nutrition.css` on Home: its class names are generic (`.row`, `.note`, `.field`, `.summary`, `.bar`, `.toast`, `.menu`). Home's block goes in `home.css` with a `home-food-` prefix.
5. With the card always shown, nothing should depend on the flag. Delete the write in the Home-card commit unless that commit finds a use for it.
6. M1 to M3 matter more once Home opens the sheet directly.

Notes to update: D23, the Home section of Day Log, Build Order, and the Homepage section of `AGENTS.md`.

### 2. Coach moves to program setup
- **New program**: a fifth question at the end of step 3, "A few quick questions" (`program-setup.js:222-261`). The same two choices and notice as Home has today, as a radio pair in the `workoutMode` style. It starts on the stored value. Keep it in `state` and write it with `storage.setCoach` in `commitProgram` right after `saveProgramAndUnit` succeeds; an abandoned setup changes nothing.
- **Existing program, setup never re-run**: the Program tab already opens the builder in edit mode. Add a Coach section there, below Save changes / Cancel / Choose a different split. It has the switch (saving at once, as on Home today), the notice, Export coach log with its count, and a status line.
  - It will not trigger the unsaved-changes warning: in the builder only `.program-exercise-settings` inputs mark the page dirty (`program-setup.js:88`).
- **No program**: no switch needed. The coach only acts in program workouts (`planFields` is called only from the program-day paths, `workout.js:187, 260, 572`).
- **Migration**: none. The key and the log are unchanged; someone with the coach on stays on.
- **Remove from Home**: `index.html:100-103`; `home-data.js:249-284`, 288, 291 and the listener at 299-304 (it moves to `program-setup.js`); `home.css:192-197` (move to `program.css`). `program.html` does not load `home.css`, so the block needs `program.css` classes.
- **Also update**: `s-coach.cjs` lines 42-62 and 187-190, which read `[data-coach-panel]` on Home; the comment at `workout.js:124`; `AGENTS.md` and `CLAUDE.md`.

### 3. Exercise library box leaves Home
- **Remove**: `index.html:92-98`, the summary line at `home.js:675`, and `home.css:104-105`.
- **Keep `loadLibrary()`**: Last workout and Exercise history take exercise names from it.
- **Keep the header link at `index.html:31`**: it is the route to the library without JavaScript, `app-navigation.js` removes it when the tabs exist, and `verify-project.cjs:90` asserts that `index.html` contains `href="library.html"`. It keeps passing only because of that link.
- **Nothing else depends on the box**: no anchors point at it and no browser check reads it.
- **Then**: update the section order in `AGENTS.md`, and run `node tools/stamp-offline.cjs`, since `index.html`, `home.js`, `home-data.js`, `home.css`, `program-setup.js` and `program.css` change.
- **Resulting Home order**: calendar; Workout card; Food today; Last workout and Exercise history; Recent stats; Body weight; Your data.
