Nutrition day screen review, 2026-12-04, by the Fable reviewer

# Nutrition day screen review

Reviewed: the uncommitted changes in `C:\Claude\Workout app` on `main`, on top of `1cf3ed4` (18 changed files, plus `calendar-strip.js` and `tools/test-day-extras.cjs`), against the owner's brief of 2026-12-04 (items 1 to 5 and 7) and decisions D79 to D93 and D2. I read every changed line, ran the project's checks from scratch copies, compared the code with the committed `1cf3ed4` code running side by side, and wrote my own probes. Nothing in the repo or the vault was changed except this file. All scratch files are in `%TEMP%\revnds\`.

**Short answer.** Stored data is safe: I could not make this change lose, move or alter anything already saved, and an old copy of the app reads a new backup safely. The build is close, but it is not ready to commit as it stands. Five small things need fixing first. None of them touches stored data; four are behaviour a user will see, one is wording the brief asked for.

## Must fix before commit

### M1. Coming back to the day screen with Back shows old water and an old weigh-in
`nutrition.js:175` (`window.addEventListener('pageshow', checkToday)`): `checkToday` returns at once when the date has not changed, so a page restored from the back/forward cache is never read again.

Scenario I ran (headless Chromium, 375 x 667): open Nutrition, tap the Home tab, save a weigh-in of 81.2 kg and tap +500 ml on Home's card, then go Back. The day screen came back from the back/forward cache (`pageshow.persisted` was true) and still said "Water 0 of 1,893 ml, 0 %" and "no weigh-in yet", with 500 ml in the database. A fresh load through the tab showed both correctly. The stored data is right, and the next add on that screen adds to the true total, but the screen invites logging the same water twice. The brief asks for "a weigh-in added on Home appearing on return"; it does not on this path.

Fix: on `pageshow` with `event.persisted`, call `load()` when the day view is showing and `window.foodProgress?.open()` when Progress is. Home's card already does this for itself (`home-nutrition.js:200`). Add a browser check that goes Home, changes water and a weigh-in, and comes Back.

Whether the installed iPhone app keeps this page in its back/forward cache (it holds an open database connection) I cannot tell from here; see "Needs the real iPhone".

### M2. "64 / 64 oz" can read 99 % and never say the goal is reached
`nutrition-data.js:1710` (`goalProgress`) and `1717` (`waterSummary`): each amount is rounded to 0.1 ml when it is added, the goal is rounded once, and "reached" compares the two in ml. Sums of ordinary glasses land a few tenths of a millilitre under a goal they equal in ounces.

Scenarios I ran on the real functions (lb is the app's default unit):

| Added | Goal | Stored | Card says |
| --- | --- | --- | --- |
| 10 + 10 + 10 + 10 + 10 + 10 + 4 oz | 64 oz (default) | 1,892.5 of 1,892.7 ml | "64 / 64 oz", 99 %, not reached |
| 10 + 10 + 44 oz | 64 oz | 1,892.6 ml | "64 / 64 oz", 99 % |
| nine 6 oz + 10 oz | 64 oz | 1,892.3 ml | "64 / 64 oz", 99 % |
| six 10 oz | 60 oz | 1,774.2 of 1,774.4 ml | "60 / 60 oz", 99 % |
| two 40 oz | 80 oz | 2,365.8 of 2,365.9 ml | "80 / 80 oz", 99 % |

Eight 8 oz, four 16 oz, two 32 oz and 40 + 24 do reach it, which is why the tests pass. D91's rule (never 100 % before the goal) is right; the fault is judging in a unit finer than the one shown.

Fix: decide the percent and "reached" from the numbers as shown (ounces to one decimal with lb, whole millilitres with kg), so what is read is what is judged. Add the table above to `tools/test-day-extras.cjs`.

### M3. A water save that fails on Home shows nothing on screen
`home-nutrition.js:136` to `162` and `home.css:212`: every message from Home's +500 ml button goes to `.home-food-status`, which is 1 x 1 px and clipped. It is spoken, never shown.

Scenarios I ran: with 19,800 ml already logged, a tap on +500 ml put "That would make more than 20,000 ml in one day. Check the amount." in the hidden line and changed nothing a sighted person can see (screenshot `%TEMP%\revnds\revnds-checks\revnds-home-quick-error-375.png`). With the save forced to fail, "That could not be saved. Try again." went to the same hidden line; the card looked exactly as before and the button stayed live. A tap that did not save must say so where it can be seen; the day screen does (a toast).

Fix: show the refusal and the failed save in a visible place that keeps the card's height (for example in the Water row's own numbers line for a few seconds, or a fixed one-line row for the status), and keep the spoken line. Add a browser check for both cases. This is also my condition for accepting "no Undo on Home" (D89, below).

### M4. The strip can stick to the mouse with no button held
`calendar-strip.js:93` to `121`: `press` is set on `pointerdown` and cleared only by a `pointerup` that reaches the strip. Pointer capture starts only after 6 px of sideways movement, so a press that leaves the strip without moving sideways, and is released outside, leaves `press` set for ever.

Scenario I ran (real mouse events, on Home at 375 and 1280 px and on the Nutrition day screen): press on the 2nd, move the mouse straight down off the strip, release, then move back over the strip with no button down. The strip scrolled under the pointer (0 to 40 px, 0 to 90 px at 1280) with the grabbing hand showing, and stayed that way until a full click landed on the strip. A phone is not affected (touch pointers are ignored there), but this is Home's strip too, and the owner asked for dragging on the computer.

Fix: at the top of the `pointermove` handler, when `(event.buttons & 1) === 0`, end the press (clear `press`, remove `is-dragging`) and return. Add a check for exactly this sequence.

### M5. The rename is half done in Home's backup messages
The brief: "Food" becomes "Nutrition" everywhere the user sees it, messages included. `home-data.js` changed three lines and left these, in the same panel, sometimes in the same block as the new "Nutrition: ..." line:

| Line | Still says | Ruling |
| --- | --- | --- |
| `home-data.js:166`, `167` | "This backup has no food data: ..." | Change to "nutrition data". A file without this part also lacks water, steps, targets and measurements. |
| `home-data.js:243` | "Your food data could not be restored; ..." | Change. |
| `home-data.js:275` | "The food log in this browser could not be read, so the food part may not restore here." | Change to "nutrition log" and "nutrition part". |
| `home-data.js:278` | "It has no food data." | Change. |
| `home-data.js:241`, `277` | "N food records in the file could not be read ..." | Change to "nutrition records": this count includes water, steps, targets, measurements and settings. |
| `home-data.js:204`, `276` | "N food records you deleted ..." | Keep. These are foods, meals and entries only. |

`s-backup.cjs` and `s-day-extras.cjs` assert some of these strings and need the same edit. Everything else I searched is right: no "Food" is left in any served page (221 HTML files), the manifest, the service worker, the tab bar, titles, headings or `aria-label`s. "Add food", "New food", "My foods", "food entries", "food logged" on a strip day, "Pick a day to see its food" and "Logging food needs ..." are ordinary uses and stay (D79). Nothing that is a key or an id was renamed: every storage key, the IndexedDB name and version, the store names, file names, the `home-food-` classes and the `data-food` attributes are as in `1cf3ed4`.

## Optional (recommended, in order)

1. **The Water sheet drops typing without a word.** `nutrition.js:458` to `489`. With 12 typed in "Amount to add", a tap on Save goal saved the goal, closed the sheet and threw the 12 away; Save total does the same. Keep the sheet open after Save total and Save goal, or refuse while another field holds something not saved.
2. **Save total with nothing changed rewrites the day.** `nutrition.js:458`. The field opens on the rounded number shown, so with lb a stored 500 ml became 499.8, 250 became 251.4, 750 became 751.2; with kg 473.2 became 473. It also stamps a new `updatedAt`, which the backup reminder reads. Do not write when the field still holds what it opened with.
3. **Undo of an add puts the old record back whole.** `nutrition.js:410` (`putBack`). In one window: +500 ml (Undo offered); in a second window +500 ml; Undo in the first left no record at all, so the second window's 500 ml was lost. One installed app is one window, so this is rare. Make Undo of an add subtract in one transaction, or undo only when the record is still the one it wrote and say so otherwise.
4. **The sheets write over a record they could not read.** `addWater` refuses ("This day's water could not be read, so it was not changed."), but Save total and Save steps replace it: a steps record with an unknown source was replaced by 4,000 typed steps, recoverable only through the 6 second Undo. D89 promises no silent overwrite; make the two sheets refuse as `addWater` does.
5. **Focus falls to the page** after Done on a sheet opened from Home's Water or Enter steps links (`nutrition.js:143`). Set `extraOpener` there so focus lands on Edit water or Enter steps.
6. **Typing ounces.** `nutrition-data.js:1665`. With lb, "33.814" and "0.125" are refused with "Type it without a point, like 16.", though a thousands mark is impossible in ounces (the day's limit is 676). In ounces read them as decimals. Also "That is more than 676.3 oz in a day." is said when 676.3 itself is typed; show 676.2.
7. **The percent can overflow its circle.** "1046%" already touches the ring at 44 px (my screenshot above), and a goal of 1,000 steps with 200,000 typed gives "20000%". Write "999%+" above 999, or shrink the text.
8. **Header at 701 to 712 px on profile pages.** With classic scrollbars showing (a desktop browser), `flat-bench-press.html` at 701 px overflows the header row by 11 px, and by 2 px at 710 px; with "Food" it fitted (tabs 342 px, now 365 px). `s-nutrition.cjs` run with `CDP_SHOW_SCROLLBARS=1` fails on exactly this line. Fix: `padding-inline: var(--space-2)` on `.app-tab` inside the 701 to 899 px rule (`styles.css:122`). Phones are not affected.
9. **Arrow keys stop at a month's edge.** Left on the 1st and Right on the last day do nothing; Previous and Next do cross. Let the keys cross too.
10. **`D.stripRange(state.shown, '31')`** (`nutrition.js:202`) only works because "31" sorts after "2026"; give `stripRange` a `monthEnd` in its result instead.
11. **Final newline** lost in `styles.css` and `nutrition.css`.
12. **Notes and docs.** `Knowledge Base/5 Technical/File Map.md` does not list `calendar-strip.js` or `tools/test-day-extras.cjs` and still has "## Food tab" and "Home's Food today card". Present-tense "Food tab" remains in `Nutrition - Day Log.md` line 67, `Nutrition - Data and Storage.md` line 114, `Later - iOS App Store.md` lines 20 and 62, and the iPhone checklist in `Roadmap Run Status.md` lines 73 and 75 (dated log lines can stay). `AGENTS.md`'s Color system does not record `--water` and `--steps`, and "# Workout logger" has lost the blank line above it.
13. **The step goal's sentence** in the Steps sheet states a cause ("most of the health benefit of walking comes by about 7,000 steps a day"). The studies show a link. Suggested: "Studies link about 7,000 steps a day to most of the benefit."

## What I proved about data safety

- **Nothing existing changed shape.** `nutrition-storage.js` still opens `workout-optimizer-nutrition` at version 1 with the same `upgrade`; `workout-storage.js` is untouched; the only new settings keys are `waterGoal` and `stepGoal`. `checkEntry`, `checkFood`, `checkMeal`, `checkTarget`, `checkGoal`, `upgrade`, `foodBackupDue`, `daySummary`, `weightPoints` and `makeMeasurement` are character for character the `1cf3ed4` functions.
- **A visit changes nothing.** I seeded a workout, two weigh-ins, five entries (one quick add only), a waist and a body-fat reading, water, steps, a profile, an entry that fails its check, a water record over the limit, a steps record with an unknown source and field, and an unknown setting. I then opened Home, the day screen, both sheets (closed without saving), Progress, three strip days, Previous three times, Next, Back to today, the weigh-in row, `?water=1`, `?steps=1`, `?view=progress`, Home again with focus and visibility events, and History. A dump of every `localStorage` key (except the browser-keep timestamp) and every IndexedDB store was identical before and after, 3,481 bytes.
- **`addWater` is exactly once.** Read, add and write are one transaction. Three clicks in one tick add once on the day screen; two clicks in one tick add once on Home. Two connections adding five times each at the same instant stored the exact sum (4,116 ml from 500). 160 adds with the connection closed under them at four different moments (as Home does after each read): 160 reported saved, 160 stored, no errors. Home's quick add and the day screen's add in the same instant both land; the total is their sum.
- **Clearing and Undo are honest.** Total 0 removes the record, the sheet says a backup made before still has the day, and a restore of such a backup does bring it back and never changes a day still here (unit tests and `s-day-extras`). Undo restores the record. See optional 3 for the two-window case.
- **Old backups restore unchanged.** I ran the real `1cf3ed4` `nutrition-data.js` beside the new one: an old part (no water, steps or goals) gives identical `readNutrition` output and an identical `mergePlan`, counts included, for six shapes of `settings`.
- **An old app reading a new backup is safe.** The real `1cf3ed4` code kept the entries, the waist and the body fat, counted the three water and steps records as unreadable, and ignored the two goals. The frozen `oldCheckMeasurement` in `tools/test-day-extras.cjs` is the committed function with its constants written out (3 to 60 %, the four methods): over 58,217 record shapes it and the real `1cf3ed4` function never disagreed. One difference, harmless: the old code would have accepted a measurement named `water` or `steps` in cm or inches; the app never wrote one.
- **The reminder counts water and steps** (`foodBackupDue` is unchanged and already read every measurement), and a cleared day does not count.
- **`home-data.js` reading again on `nutrition-data-changed` is safe.** A Download 15 ms after a quick add already held the new water. Inside the window, Download makes a file without the nutrition part and says so, as it already does on focus. A restore plans inside its own transaction and reads again when it ends, so a quick add during a restore cannot be lost or doubled.

## The strip

- **Home's strip is identical** at 320, 344, 375, 390, 760 and 1280 px: every button's attributes, tab order, computed styles and boxes, the strip's scroll position, the focused day, the panel text and a screenshot of the section, through a click, Right, End, Home and Left, compared with `1cf3ed4` served beside it (scrollbars hidden, as on a phone). The only differences are the ones directed: no scrollbar, drag, wheel.
- **Truly shared.** `home.js` and `nutrition.js` hold only what each page decides (labels, dots, what a pick does); drawing, keys, drag and wheel are in `calendar-strip.js` alone.
- **Day screen.** 31 days for December, today pressed and marked, 27 dimmed and not pickable, one tab stop, every day a named button ("Tuesday, December 1, food logged"; "Saturday, December 5, not yet"). Dots on the day with a quick add only and the day with a food entry; none for water, steps, weigh-ins or an entry that fails its check. Previous from Dec 1 draws November with the 30th in view; the date picker to 2025-12-31 and Next cross the year; at 23:59:30 on Dec 31, one minute later the strip is January 2027 with the 1st picked; a day picked on purpose stays. A Water sheet opened before midnight saved to the day it was opened for.
- **Mouse.** 0, 3 and 5 px of movement pick the day; 7 and 12 px scroll and pick nothing; a click straight after a drag picks. See M4.
- **Touch.** A sideways swipe scrolls the strip and picks nothing; a tap picks; a vertical or diagonal swipe that starts on the strip scrolls the page; a pull past the strip's start does not move the page.
- **Wheel.** It moves the strip and lets the page go at the strip's end. With the pointer resting on Home's strip it takes 13 notches at 375 px and 17 at 1280 px before the page starts to move. I accept this as the direction given (scrolling on the numbers); if it annoys on the computer, the fix is to take the wheel only with Shift held.
- No sideways page scroll at 320 px; a day is 44 x 72 px there (6.5 days in view) and 49 px at 375 px (7 days).

## Water, steps and weigh-in arithmetic

64 fl oz is 1,892.7 ml; +16 oz stores 473.2 ml; 40 x 16 oz stores 18,928 ml and shows 640 oz; 39 x 500 ml then one more is 20,000 and the next is refused; 100 x 1.7 oz shows 170.1 oz (per-add rounding, 0.1 oz after a hundred adds, acceptable). 6,999 of 7,000 is 99 %; 7,000 is 100 % and reached; 7,070 is 101 %; a goal changed mid-day redraws every day against the new goal (D85). Steps: "8,500", "8.500", "8 500" and "10.000" read as thousands, "8.5" and "12,34" are refused, 200,000 is accepted and 200,001 refused. Last weigh-in: the latest on or before the day shown, converted (182.4 lb shows as 82.7 kg), the day itself counts, none before gives "No weigh-in yet". See M2 and optional 6.

## Home's card

Height with the read delayed 1.5 s, before and after, in four data states (empty; 16.9 oz and 8,500 steps; the longest numbers with kg; the longest with lb): 425.9 px at 390 and 375 px, 459.3 px at 344 and 320 px, identical before and after in all sixteen cases, and nothing below moved. No number was clipped. Targets: Add food 160 x 46, the Water row 181 x 44 (57 high below 360 px), +16 oz 108 x 44 (58 x 44 at 320 px), Enter steps 108 x 44 (93 x 44).

**Too tall?** No. On a 375 x 667 phone the card (426 px) fits whole in the 597 px above the tab bar, and Last workout starts 137 px lower than before. A side-by-side row would save about 60 px but cannot hold a circle, "20,000 / 10,000 ml" and a 44 px button twice at 320 px. Keep the two rows.

## Accessibility

Each circle is hidden from the tree and its holder is a named image ("Water 16 of 64 fluid ounces, 25 %"; "goal reached" is added in words); the percent is written inside, so colour is never alone. `--water` #38bdf8 is 7.6:1 on the ring's track and `--steps` 8.5:1; ring text is 14.9:1. Every new target is 44 px or more at 320 and 375 px (Edit 45 x 44; sheet fields 48; Save total 92 x 44). After a sheet closes, focus comes back to a control in the cards, never the page, except from Home's links (optional 5). `s-a11y.cjs` passes with `A11Y_DAY_EXTRAS_ONLY=1`; the full file passes all 183 workout-side lines and stops, as expected on `main`, at the History pass that needs the other branch. Colour note: `--water` is 1.1:1 from `--cyan` (secondary muscles) and `--steps` is `--green` (workout completion); both are labelled wherever they appear, so I accept them, and they should be written into `AGENTS.md`'s Color system.

**The tab label.** Measured at 320 px: "Nutrition" is 50.0 px in a 54 px tab in the app's font (which ships with the app), 49.8 px in Segoe UI, 44.7 in Arial, 45.8 in Tahoma, and 52.6 px in Verdana, the widest face I could find. It fits in every one, on one line, with nothing past the bar. iOS Dynamic Type does not resize web text set in rem. No fallback is needed.

## Rulings on the decisions

| # | Ruling |
| --- | --- |
| D2 | Kept. "Before:" line present; my measurements match (50 px in 54 px). |
| D79 | Kept, with M5: the backup panel's "food data", "food log", "food part" and the unread-records count are names for the whole section and change too. |
| D80 | Kept. The month of the day shown, drawn whole, is the same strip as Home's. Weak spot recorded: on the 1st to 3rd of a month yesterday is not on the strip (Previous reaches it in one tap). If that grates, lead in with the last days of the month before, as Home shows the first days of the next. |
| D81 | Kept, the owner's direction, after M4. The wheel behaviour is accepted as noted above. |
| D82 | Kept. One stored unit, shown in the unit you weigh in. |
| D83 | Kept. 64 fl oz, stored 1,892.7 ml. |
| D84 | Kept. Saving 473.2 ml for "+16 oz" is the honest choice. |
| D85 | Kept. One goal each, applied to every day shown; a dated goal can come later if wanted. |
| D86 | Kept. Checked: Ding and others, Lancet Public Health 2025 (57 studies, 35 cohorts): 7,000 a day against 2,000 goes with 47 % lower death from any cause, with modest further gain beyond for most outcomes. Paluch and others, Lancet Public Health 2022 (15 cohorts, 47,471 adults): risk levels off at 6,000 to 8,000 a day from age 60 and 8,000 to 10,000 under 60. 7,000 is a sound default; under 60 there is still gain up to about 10,000, which the sheet lets you set. Soften the sheet's sentence (optional 13). |
| D87 | Kept. The rule is coherent in one sentence: a field that can hold a fraction refuses a thousands mark, a whole-number field reads it, and each refusal says what to type. Amend for ounces (optional 6). |
| D88 | The fact is right (a web app cannot read Apple Health) and the record's `source` field is enough for a native version. The merge rule is accepted only as a placeholder. It fails its own example over a day: Health 2,000 at 9 am, 5,000 typed (3,000 on a treadmill), Health 8,000 by evening replaces the 5,000 and the treadmill steps are gone; and a number typed on purpose below Health's is overwritten at the next read. Nothing calls `mergeSteps` today. Decide again when the native version is built (for example Health's count plus a typed extra, kept apart). |
| D89 | Kept, on the condition of M3. No Undo on Home is acceptable because the Water row beside the button opens the sheet where the total is corrected, but a failed or refused add must be visible. Make the sheets honour "no silent overwrite" (optional 4). |
| D90 | Kept. |
| D91 | Kept, amended by M2: the percent and "reached" follow the numbers shown. |
| D92 | Kept. Heights confirmed; two rows stay. |
| D93 | Kept. "2 days of water, 3 days of steps" reads right. |

## Tests

**Unit tests** (`tools/test-day-extras.cjs`, `tools/test-nutrition.cjs`): I broke 70 rules one at a time in a temp copy; 64 were caught. Not caught: the pure `addWater` trusting a record that fails its check; `addWater` without its own rounding (harmless, `makeWater` rounds); the percent past the goal rounding up instead of down (7,040 of 7,000); the steps card showing a record that fails its check (water has this test, steps does not); a Health count equal to the typed one taking the day over; the water and steps day counts swapped (the test has one of each).

**Browser checks**: I served mutated copies beside the repo and ran `s-day-extras.cjs` (and `s-home.cjs`, `s-backup.cjs`, `s-a11y.cjs` where they apply) against 30 broken behaviours; 17 were caught by the browser checks and one more (the reminder ignoring water) by the unit tests alone. I did not rerun the whole of `s-nutrition.cjs` per mutation; its new part is `s-day-extras.cjs`. Not caught:

- `addWater` in storage writing over a record that fails its check.
- A drag that ends on the day it began picking that day (the test drags 120 px, where no click reaches a button anyway).
- A drag threshold of 0 (a press that moves 1 px no longer picks).
- The wheel never letting the page scroll at the strip's end.
- A dot appearing on the day shown when it has water and no food.
- Home's double tap adding twice.
- The Water sheet saving to today instead of its own day.
- Focus lost when the cards are drawn again.
- The picked day scrolling out of sight on Previous and Next.
- Home's quick add left live after a failed read.
- The day screen's one-write-at-a-time guard.

(Removing the fixed 52 px row height also passed, because the rows are that tall anyway.) I checked each of these myself, by running it or, for the failed read on Home, by reading the code, and the code is right on all of them; the tests should be added so it stays right.

**Required behaviour with no test at all**: M1 to M4; optional 1 to 5; the steps and ounce cases in the unit list above.

## Check outputs

| Check | Result |
| --- | --- |
| `node tools/verify-project.cjs` | PASS: 29 progression, 18 program, 11 coach, 78 nutrition, 14 water and steps, 7 lock, 30 history, 211 profiles and 4,760 references, 21 logger extras, 26 backup |
| `s-nutrition.cjs` (with diet styles, Progress and `s-day-extras`) | exit 0, 804 ok lines. With `CDP_SHOW_SCROLLBARS=1` it stops at the 701 px header line (optional 8). |
| `s-day-extras.cjs` with `CDP_SHOW_SCROLLBARS=1` | exit 0, 101 ok lines |
| `s-home.cjs` | exit 0, 171 ok lines |
| `s-backup.cjs` | exit 0 |
| `s-data-safety.cjs` | exit 0 |
| `s-history.cjs` | exit 0 |
| `s-a11y.cjs` with `A11Y_DAY_EXTRAS_ONLY=1` | exit 0 |
| `s-a11y.cjs` whole | 183 ok lines; stops at "history nutrition: [data-nh-lead] is a live region", the pass for the other branch |
| LF endings, no BOM, no em dashes, `textContent` only | All 20 files LF; no `innerHTML` anywhere in the changed scripts; two CSS files lack the final newline |
| Service worker | `calendar-strip.js` is in `shellFiles`; the stamp `7587bf5e94` is current (verify-project) |
| Vault notes edited today | No em dashes, allowed callouts only, H1 forms kept, ISO dates, every link resolves; see optional 12 for what they still call the Food tab |

The builder's screenshots (`nds-*.png`) match what I measured. My scripts: `revnds-strip-compare.cjs`, `revnds-layout.cjs`, `revnds-behave.cjs`, `revnds-pointer.cjs`, `revnds-touch.cjs`, `revnds-conn.cjs`, `revnds-header.cjs` (in `%TEMP%\revnds\revnds-checks\`), `revnds-old-vs-new.cjs`, `revnds-maths.cjs`, `revnds-mutate-unit.cjs`, `revnds-mutate-browser.cjs`, `revnds-vault.cjs` (in `%TEMP%\revnds\`).

## Needs the real iPhone

- The update itself: the installed app moving from the `1cf3ed4` set to the new one, with every workout, weigh-in and food entry still there afterwards.
- Swiping the strip on both pages: no scroll indicator under it, a tap after a fling picks the right day, a swipe that starts on the strip still scrolls the page up and down.
- The tab bar: "Nutrition" on one line inside its tab.
- Swipe back from Home to Nutrition after adding water or a weigh-in on Home (M1): whether the old numbers show.
- The Water sheet with the keyboard up: the number pad has no Done key, so check Save total and Save goal can be scrolled into reach and Add water stays above the keyboard.
- Home's card: nothing moves when the numbers land on a cold start; +16 oz feels safe under the thumb next to Enter steps.
- VoiceOver: each circle read as one image with its numbers; "Added 16 oz of water. 32 oz today." spoken once on Home; the strip's days read with "food logged", "today" and "not yet".
- A phone set to a decimal comma: "12,5" in the Water sheet.

## Verdict

Not ready to commit yet: fix M1 to M5 (all small, none touching stored data) and it is; data safety held in every check I ran.
