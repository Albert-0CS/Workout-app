# Review: water's Undo button and the step goal's defaults (2026-12-05)

Reviewed: the uncommitted changes on `nutrition-run` (last commit 5fb6003), against the owner's request of 2026-12-05: "add a undo button to the water logger just undoing their most previous add and aswell swt target steps to 8000 if their on a cut raise to 10000 default". Read-only; this file is the only one written.

## Verdict

**One Must fix (small, visual), then commit.** The data side is sound: Undo always takes back exactly the day's most recent add, never goes under 0, never touches a typed total, the list never adds up to more than the total, old backups restore unchanged, and `main`'s real pages (2dcf8ed) read, keep and safely write a record that has a list. A saved step goal is never replaced. No IndexedDB version change.

The Must fix: **an Undo button that is off looks exactly like one that is on**, on both screens. The Should fixes are about what a later version will meet (S1, S2), two "Undo" buttons that do opposite things (S3), the day screen's layout (S4), the step default being switched off by one tap (S5), focus on Home (S6) and test gaps (S7).

## What was run

| Check | Result |
| --- | --- |
| `node tools/verify-project.cjs` | PASS (water and steps: 21 tests; all other suites as in `CLAUDE.md`) |
| `s-day-extras.cjs` (with `CDP_SHOW_SCROLLBARS=1`) | exit 0, every D100 and D101 line ok at 375 and 320 px |
| `s-home.cjs` | exit 0, 171 ok; card 425.9 px at 375 and 390, 459.3 px at 320 and 344, the same before and after the read in every state it compares |
| `s-backup.cjs`, `s-data-safety.cjs` | exit 0 |
| `s-history-nutrition.cjs` | failed once at its first step ("still reading", run straight after three other scripts), passed on two reruns. History's code is not in this change. Worth a look on its own if it shows again. |
| `s-a11y.cjs` | exit 1 at the known Month view failure (`.history-month-name` is a live region); it stops there, so nothing after it ran |
| `s-nutrition.cjs` | exit 0, 918 ok lines (note at the end of this file) |
| Reviewer's fuzz (Node) | 4,000 days of 60 random steps each, mixing the new rules with `main`'s real `nutrition-data.js` (2dcf8ed): add, Undo, the message's Undo, typed totals, `main`'s add, typed total and Undo, and putting an earlier record back. No rule broken: every record passes both versions' checks, the list never exceeds the total, Undo always takes exactly the last add. |
| Reviewer's mutants (Node) | 41 breaks of the new rules against `tools/test-day-extras.cjs`: 32 caught, 9 not (5 cannot change a result, 4 are real gaps: S7) |
| Reviewer's browser run | `main`'s real pages served under `/old/` on the same origin as the worktree, so both versions share one database; Home and the day screen in kg and lb at 375 and 320 px; focus; a page whose label is stale |

Scratch scripts (not in the repo): `fuzz-water.cjs`, `r-mutate.cjs`, `r-undo.cjs`, `r-kg.cjs` in the session scratchpad.

## Must fix

### M1. An Undo button that is off looks the same as one that is on
- **Where:** `styles.css:160` (`.button` has no `:disabled` rule anywhere in `styles.css`, `home.css` or `nutrition.css`); the buttons are `index.html:101`, `home.css:217`, `nutrition.js:415`.
- **Measured:** Home, off: colour `rgb(236, 236, 237)`, background `rgb(21, 48, 44)`, opacity 1; on: the same three values. Day screen, off: colour `rgb(45, 212, 191)`, opacity 1; on: the same. The screenshots of the two states cannot be told apart. (Measured in headless Edge. `.button` sets its own colour, so a browser's own grey for a disabled button does not apply; not checked on an iPhone.)
- **What goes wrong:** every morning (no water yet), and after any total typed by hand, both screens show a live-looking Undo. A tap does nothing and says nothing, because a disabled button gets no click. Only a screen reader is told ("nothing to undo"). The first thing the owner is likely to see of this feature is a button that seems broken.
- **Fix:** a look for the off state on these two buttons, as `.date-step:disabled` has (`nutrition.css:29`): for example `.home-food-extra-undo:disabled, .extra-actions .button:disabled { opacity: .4; cursor: default; }`, with no hover change. Add one line to `s-day-extras.cjs` that the off button's computed style differs from the on one, on both screens.

## Should fix

### S1. A list this version calls bad hides the whole day's water and locks the day (D103)
- **Where:** `nutrition-data.js:1453-1455` (`checkMeasurement`), and so `readNutrition`, `dayExtras`, `addWater`, `setExtra`, History's read.
- **Measured in the browser:** a stored record `{ value: 3000, adds: [250 x 12] }` gives, on the new day screen, "Water 0 of 64 fluid ounces, 0 %" and "1 saved record could not be read, so it is not shown."; the quick add is refused ("This day's water could not be read, so it was not changed.") and so is Save total. `main` on the same record shows 101.4 oz. The same record in a file is skipped at restore, so the day's water does not come back.
- **Why it matters:** `value` is the day's water; `adds` only says how the last of it came (the code's own comment, `nutrition-data.js:1785`). This change relies on `main` ignoring a field it does not know. The new code does not give the next change the same room: the version shipped today is the "older copy" the moment the list is ever lengthened or given times, and it would then hide those days and refuse to add to them. There is no way in the app to repair an unreadable water day.
- **Fix:** let `checkMeasurement` ignore `adds`, as `main` does, and move the list's rule into `waterAdds`: it returns the list only when it is an array of 1 to 10 amounts above 0, in tenths, adding to no more than the total; otherwise none. Then a bad list means Undo is off, the total still shows, and the next add or typed total writes a fresh list over it, exactly as `main` does today. In `readNutrition`, keep the record and drop a bad list. Turn the "bad list makes the record unreadable" test round.
- **If the lead keeps it strict:** write in D103 that the list's shape is frozen (at most 10 plain numbers) and that any later change needs a new field name, and do S2.

### S2. `addWater` can write a record that fails its own check
- **Where:** `nutrition-data.js:1792-1796`; `nutrition-storage.js:435-437` puts what it is given.
- **Measured:** `addWater({ value: 500, adds: [500] }, 0)` gives `adds: [500, 0]`; with 0.04, the same; with -100, `adds: [500, -100]`. All three fail `checkMeasurement`, so the day becomes unreadable and locked (S1). Before this change the same calls wrote a readable record.
- **Reach:** none from today's screens (every caller passes at least 0.1 ml), so this is a guard for the next caller.
- **Fix:** in `addWater`, `if (!(round1(ml) > 0)) return { error: 'Type an amount above 0.' }`; and in storage's `addWater`, `undoWater` and `undoLastWater`, never put a record that fails `checkMeasurement` (throw, so the transaction ends with nothing written). One test.

### S3. After the card's Undo there are two "Undo" buttons that do opposite things
- **Where:** `nutrition.js:453-457`.
- **What goes wrong:** the card's Undo shows "Took back 500 ml. 1,200 ml today." with the message's own Undo, which puts the add back. The card's Undo, still on screen with the same word, takes back another add. Someone taking back two adds who taps the Undo in the message has put the first one back. A screen reader hears two buttons named Undo.
- **Fix:** either no button on that message (the quick add and the Water sheet put water back), or let `toast()` take the button's word and say "Put back".

### S4. Day screen: the Water card is 48 px taller and Undo sits alone on its own row
- **Where:** `nutrition.js:411-416`, `nutrition.css:297-299`.
- **Measured:** both cards 128 px on `main` and 176 px now at 375 px (126 and 174 at 320 px); the Steps card is stretched to match, with an empty band above its button. At 375 px the rows are [+16 oz] [Edit], then [Undo] alone; at 320 px in kg, [+500 ml], then [Edit] [Undo]. Everything under the cards moves down 48 px. No sideways scroll, every target 44 px, Undo inside the card.
- **Fix, the lead's choice:** (a) order the buttons add, Undo, Edit, so the add and its Undo sit together as they do on Home (still two rows); or (b) make the circle and numbers the way into the Water sheet, as Home's row is, and keep one row of [+500 ml] [Undo] at the old height. Either way D91's sentence on the card's buttons needs the new layout.

### S5. One tap on Save goal switches the cut default off for good
- **Where:** `nutrition.js:579` (the goal field opens holding the default), `nutrition.js:601-615` (Save goal has no "nothing changed" rule).
- **What goes wrong:** on a cut the field opens with 10000. Save goal, untouched, saves `{ steps: 10000 }`, and it stays 10,000 after the cut ends. Off a cut it saves 8,000, and a later cut never raises it. The sheet then says "You set 8,000.", which the owner did not knowingly do, and the only way back to the default that follows the cut is the message's Undo within 6 seconds.
- **Fix:** Save goal with the field unchanged and no goal saved writes nothing ("The goal was not changed.", as Save total does); and when a goal is saved, a "Use the default" link that clears it. Clearing means a later restore may take a file's goal (D85's rule): say so in D101, or keep a cleared mark as the weight goal does.

### S6. Home: focus falls to the page after Undo while adds are left
- **Where:** `home-nutrition.js:206` (the pressed button is turned off for the save), `home-nutrition.js:224` (focus is put back only when Undo ends up off).
- **Measured:** after the first and the second Undo of three, `document.activeElement` is the page; after the third it is the quick add, as meant. The quick add has done the same since 2026-12-04 (the page after a quick add). The day screen is right: focus stays on Undo, and goes to the quick add when Undo turns off.
- **Why it matters:** "a second tap takes back the add before" is the feature; with a keyboard or Switch Control the second press starts from the top of the page.
- **Fix:** note which button was pressed while it had focus; after `refresh()`, focus it if it is on, else the other one. The same two lines fix the quick add.

### S7. Tests: four rules can be broken with every test still passing
- **Where:** `tools/test-day-extras.cjs`; `C:\Claude\.tools\browser-checks\nds-mutate.cjs`.
- **Not caught:** (1) `takeWaterAdd` taking the first match instead of the last, and (2) taking out every match: no test has the same amount twice in the list, which is the commonest real case (+500, +500, then the message's Undo); (3) `waterAdds` trusting a record that fails its check (`lastWaterAdd` and `undoLastWater` on a bad record); (4) `addWater` not rounding the add it lists.
- **Cannot change a result, so no test is owed:** the two `Math.max(0, ...)` (a checked record's list never exceeds its total), rounding before `makeWater` (it rounds again), and "off" in `onCut` (an off record has no inputs, and `targetFor` never gives one).
- **Also:** `nds-mutate.cjs`, which `AGENTS.md` names as breaking each rule, still points at `C:/Claude/Workout app`, its step-goal line looks for `stepGoal: 7000,` (no longer there, so it is skipped), and it has no line for D100 to D103.

## Optional

- **O1. The button's label can name another add than the one taken.** With water added on Home or in another window since the page read, the label said "8.5 fluid ounces" and the tap took back 16.9 oz, the real most recent add. This is the right behaviour (the transaction reads the day as it is, and the day screen's message says what was taken). On Home nothing visible says what was taken, only the new number; `show()` could put "Took back 500 ml" on the numbers line for its 4 seconds.
- **O2. Undo is offered on past days for ever.** The list is never cleared, so a day 9 days back still offered Undo of its last add. Harmless and consistent with the quick add working on the day shown; say so in D100, or offer it on today only.
- **O3. Wording.** The message's Undo, refused, says "The day's total was set by hand since, so that add was not taken off." It says the same when the add was already taken back by the Undo button in another window, or when an older copy of the app wrote the day and dropped the list. Wider words: "That add can no longer be taken off: the day's total was typed, or the add was already taken back." The Steps sheet's "while your targets are to lose weight" does not say that targets typed by hand never count; "while your targets were worked out with Lose" does.
- **O4. The owner's words in the vault.** The Decisions note puts a tidied version in quotation marks ("most recent add", "if they're on a cut"). Quote them as written, or drop the marks.
- **O5. `home-nutrition.js:92, 119` use `undoButton` with no check.** A new script with an older `index.html` (possible only without the service worker's saved set) would throw in `drawExtras` and leave the water and steps rows at dashes. `undoButton?.` costs nothing.
- **O6. Order.** Home has [Undo] [+500 ml]; the day screen has add, Edit, Undo. S4(a) would make them agree in spirit (add and Undo together).

## Rulings on the decisions

| # | Ruling | Notes |
| --- | --- | --- |
| D100 | **Kept, with M1, S3 and S4.** | A list of real adds is the right design, and better than "the total before": the fuzz found no order of adds, Undos, typed totals and `main`'s writes that takes back anything but the last add, goes under 0, or leaves a list larger than its total. One transaction each (`nutrition-storage.js:445-467`). It survives a reload. A typed total clears the list; the message's Undo of a typed total puts the old record back whole, list and all, which is consistent. Ten is plenty. |
| D101 | **Kept, with S5.** | `inputs.goal === 'lose'` on the targets in force today is the right signal: it is the only place the app records that you mean to lose. Typed targets carry no goal, and off or missing targets give none, so all three give 8,000, as written. Using today's targets for every day shown follows D85 and keeps Home and the day screen the same. Accepted edge: targets worked out with Lose and then edited up to maintenance still count as a cut. A saved goal always wins (tested, and checked in the browser). |
| D102 | **Kept.** | Refusing after a typed total is better than before, when the amount came off the typed number. It takes out the last match, so the order left in the list is right. Wording in O3, tests in S7. |
| D103 | **Kept in part; the strict half should turn round (S1).** | No database version change: confirmed. An older backup restores unchanged: confirmed. `main`'s real pages on a record with a list: the day screen and Home show the right total; its quick add writes the right total without the list; its message's Undo the same; its restore of a new file keeps the record whole, list and all; the new app then offers Undo again only where a list is still there. A day that is here is never touched by a file, with or without a list. The part to change is "a record with a bad list is not read": it protects nothing (the total is the data) and makes this version brittle toward the next. |
| D86, D89 | **Changes accepted.** | The removed sentence about 7,000 and the studies had to go with the number; nothing is claimed for 8,000. |

## Looked for and not found

- **Undo removing the wrong amount:** no. Amounts are kept in ml, so the unit switch does not matter; the label follows the unit.
- **Races:** each of add, Undo and the message's Undo reads and writes the day in one transaction. Home and the day screen each read again on return through the back/forward cache. A second tap while the first is still saving is ignored on both screens (`once` on the day screen, `adding` on Home), so a fast double tap is one Undo, never two at once.
- **The list and the total disagreeing:** not reachable through any mix of the new code and `main`'s. Only by S2's direct call.
- **Typed totals:** clear the list; Save total with nothing changed writes nothing and keeps it.
- **Restore:** a file without lists reads as before; a file with lists restores them; when both have the day, the browser's record is untouched.
- **Home's card height:** unchanged in every state, during an Undo and with "Nothing to undo" on the numbers line. Kg and lb, 375 and 320 px, largest numbers: nothing cut, nothing past the card.
- **Screen-reader names:** "Undo the last water add, 500 ml" and "Undo the last water add: nothing to undo"; the visible word starts each name.

## Note on `s-nutrition.cjs`

Run whole against the worktree (it chains `s-progress.cjs`, `s-fat-goal.cjs` and `s-day-extras.cjs`): exit 0, 918 ok lines, no page errors. The scratch server on port 8121 was stopped afterwards. Nothing in `C:\Claude\Workout app` or `C:\Claude\.worktrees\followups` was touched.
