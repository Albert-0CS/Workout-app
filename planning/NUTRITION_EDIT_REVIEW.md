# Track N review 1: editing a database food, Save as my food, meal totals

Reviewer 1 (Fable), written 2026-12-13 against the uncommitted work in `C:\Claude\.worktrees\nutrition-edit` (`diff main`). Focus: what the owner does with their thumbs, the design principles and accessibility. Data safety and the older app are reviewer 2's.

## Verdict

The owner can do what they asked, and the numbers are right. Two things should be fixed before merge: a database food edited in My foods still calls itself "USDA" and hides the real one (Must 1), and a double tap on Save my food logs the food (Must 2). The rest is polish, mostly on the amount step, where a paragraph of explanation sits between the unit and the amount.

| The owner asked | Result |
| --- | --- |
| Banana as 100 g | Works. 7 taps from the day screen the first time (+ Add, search box, row, picker twice, amount box, Log), 3 the next time: it opens on 100 g (P11). 89 kcal, live. |
| Weighed in oz | Works. Switching g to oz keeps the same banana ("3.53 oz = 100 g"); 3.5 oz logs as "3.5 oz (99.2 g)", 88 kcal. |
| Cup, tbsp, tsp, mL | Offered where the food has one cup weight (rice, milk, chicken). The banana has two (mashed 225 g, sliced 150 g), so both are listed as servings and bare cups are not. Correct, but the note under the picker then says the food has no cup weight (Should 2). |
| Piece, custom | "piece" is the food's own servings (1 medium, 1 large). "custom" is "+ Add an amount". It works; it is not where the owner will look (Should 3). |
| Macros live | Yes, on every keystroke, and spoken (a polite live region). At 320 x 568 the calories are below the fold when the step opens (Should 2). |
| Edit a logged entry | Works in 3 taps; opens on the unit it was logged in; says "Uses the numbers this food had when you logged it." |
| Save as my food | Works from USDA, Open Food Facts and your own foods. Opens filled in with your amount; found again under Recent, by search and in My foods. |
| Original never changes | True for Save as my food, and said twice (the note and the message). Not true for a database food edited in My foods (Must 1). |
| Meal totals | Each meal shows kcal, P, C, F. Two lines, one line each, inside the card at 320 x 568 even with "3,819 kcal" and "P 307.8 g · Net C 228.8 g · F 179.8 g". Keto says "Net C" and matches the day's line. |
| "chiken brest", "banaan" | Both find the right food first. So do brocoli, avacado, tomatoe, spagetti, protien, cheeze, bananna and "chicken brest grilld". "chikn" (two typos) finds nothing, which is acceptable. Exact matches still lead for egg, rice, beef, milk. |

## Must

**1. A database food edited in My foods keeps the "USDA" label, and the real USDA food cannot be found again.**
Where: `nutrition.js:1867` (the food form's save spreads the old record, so `source: 'usda'` and `usdaId` stay) and `nutrition-local.js:190` (a USDA food whose id is in My foods is left out of the generic list). This is older than this run, but the owner's sentence "the original database entry never changes" is new, and the new copy text promises it.
Scenario, as tested: log the USDA banana once (it is saved in My foods). Open More, My foods, Bananas, raw, change Calories to 500, Save food. Search "banana": the only "Bananas, raw" row reads "1 medium (118 g) · USDA · 590 kcal", and USDA's own banana is gone from the list. Nothing says the numbers are now the owner's. The only way back is to delete the food.
Fix: when the food form saves a `usda` food whose numbers or base changed, save it as `source: 'own'` with `copiedFrom: { source: 'usda', id: usdaId }` and without `usdaId`. The row loses "USDA", and the generic list shows the untouched original again. All of these are optional fields the older app ignores. For an Open Food Facts food keep the barcode (a scan must still open yours) and only drop the "Open Food Facts" tag. Adding a serving ("+ Add an amount") does not change numbers and can stay as it is.

**2. A double tap on Save my food logs the food.**
Where: `nutrition.js:1616` (after the save the sheet shows the copy's amount step, whose Log button is in the same place) and `nutrition.js:970` (`once` frees the buttons as soon as the write ends, about 35 ms).
Scenario, as tested at both sizes: two taps 200 ms apart on Save my food. The first saves the copy; the second lands on Log: "Logged B in Breakfast", one more entry, no Undo in the message. The logger already guards this by place (`guardTaps`), for the same reason.
The same cause, already on `main`: a double tap on Log lands on the tab bar once the sheet has closed and opens the Program page (every time at 320 x 568, sometimes at 375 x 812); a double tap on an entry's Save opens Add food.
Fix, one place: after any sheet action finishes or the view changes, ignore taps for about 350 ms (a capture-phase click listener on `document` checking a `quietUntil` time set in `once`'s `finally` and in the sheet's `close` handler). Add the three double taps to `n-food-edit.cjs`.

## Should

**1. "% of the day" is the share of what has been eaten so far, so the first meal always says 100 %.**
Where: `nutrition-data.js:526` and `:532`.
Scenario: breakfast logged, target 2,300: the header reads "195 kcal · 100 % of the day", which reads as the day's calories used up. Every later meal then changes every earlier meal's percent.
Ruling: keep a reference (P16), change what it is. With a target: the share of the day's target, "195 kcal · 8 % of target" (stable, and it ties to the number at the top of the page). With no target: the share of what was eaten, shown only when two or more meals have food. Spoken: "8 percent of your calorie target". It is not clutter at 320 once it means something; "of target" is also shorter.

**2. The units note pushes the amount and the calories off the first screen, and is wrong for foods that list cups.**
Where: `nutrition.js:1493` (the note sits between the Unit picker and the amount), `nutrition-data.js:472` to `477`.
Scenario: at 320 x 568 the banana's amount step opens with five lines of grey text under the picker; the − 1 + stepper is under the Log row and the calories need a scroll. At 375 x 812 Save as my food is half hidden under Log. The text says "the weight of a cup of this food, which it doesn't have" while the picker above lists "1 cup, mashed (225 g)" and "1 cup, sliced (150 g)". The same paragraph shows every time, on most foods, on the entry editor too.
Fix: move it below the calories box, beside "+ Add an amount", cut to one line ("No cups or spoons for this food yet. Add one below."), tie it to the picker with `aria-describedby`, and leave it out when any serving reads as a cup or spoon (use `volumeOf`), on the entry editor, and on a per-serving food of your own.

**3. "custom" is not in the Unit picker.**
Where: `nutrition.js:1559` ("+ Add an amount", a text link under the calories), `nutrition.js:1416` (the picker).
Ruling on the builder's mapping: it meets the owner's "custom" in function (a name and a weight, saved on the food, in the picker from then on, and naming it "1 cup" turns on cups and spoons), not in discoverability. The owner listed custom as a unit; the word appears nowhere, and the link is below the fold at 320.
Fix: a last option in the picker, "Custom amount…", that opens the same form with focus on Name and goes back to the previous unit if nothing is saved; rename the link "+ Custom amount"; make the Name placeholder "1 piece". A built-in "piece" unit is rightly not offered: a piece has no weight until the owner gives one.

**4. "Discard changes" is 4.14:1.**
Where: `nutrition.css:391` (the amber tint behind the question). The same red is 4.79:1 on the plain sheet. `AGENTS.md` asks for 4.5:1.
Fix: keep the amber outline, use the plain `--surface` fill.

**5. The accessibility check does not look at the new screens.**
Where: `C:\Claude\.tools\browser-checks\n-a11y.cjs:688` to `696` checks only focus return. The amount step with its note, Save as my food, "Leave without saving?" and a day with meal totals never go through `screen()` (names, contrast, targets), which is how Should 4 got through. Also: the full run stops on this worktree at History's "Next week turning off keeps focus" check (History is not track N's), so the Nutrition passes only run with `A11Y_DAY_EXTRAS_ONLY=1`; they pass.
Fix: four `screen()` calls in the Nutrition pass.

## Could

1. **Copies are not marked as yours.** `nutrition.js:1588` fills Name with the database's name; saved unchanged, My foods has two "Bananas, raw" rows that differ only by a missing "· USDA". Show "Your copy" where the source tag goes when `copiedFrom` is set (P14). Keep the prefilled name (P11).
2. **Your foods' rows show the label's serving, not your amount.** After logging 100 g the row still reads "1 medium (118 g) · 105 kcal" while the step opens on 100 g (`nutrition.js:1133`, `nutrition-local.js:209`). Show the last amount for a food with `lastAmount`.
3. **Your own copy ranks under the saved database food.** "banana" lists "Bananas, raw · USDA" above "My banana" (first-word bonus). Break ties in favour of `source: 'own'`.
4. **The question may be spoken twice.** `nutrition.js:1008`: the sentence is a `role="alert"` and also names the group that focus moves into. Drop the alert role. Escape while it shows adds a second message ("Not saved yet…"); let Escape do nothing there.
5. **Focus return prefers a control that still has focus over the one just pressed** (`nutrition.js:904` to `907`). With taps that neither focus the button nor blur the old one, focus went back to the previous opener (edit a row, land on + Add). WebKit clears focus when a button is pressed, so the builder's blur-first tap is the faithful one and the iPhone should behave; taking `pressed` first when it is under a second old makes it independent of that.
6. **An empty amount is not marked invalid.** Log with nothing typed keeps the sheet open and says "Type the amount in g." but the field has no `aria-invalid` (older than this run).
7. **Typed amount, then Save as my food, then Back** clears the "not saved yet" guard (`nutrition.js:1582`), so Escape then closes the sheet with the amount typed. Harmless.

## Rulings

- **Focus return (showcase item 4): accepted.** With taps that blur and never focus: Add food, each meal's + Add (Done, Escape, backdrop), an entry row (Done, Save, moved to another meal), a deleted entry (its meal's + Add), the ⋯ menu and My foods all put focus on the right control. VoiceOver itself is unverified (below).
- **Spelling: accepted.** One typo, words of four letters or more, typo matches after exact ones. First search 37 ms, later about 4 ms in the unit test.
- **Shorter serving names: accepted** ("1 medium (118 g)"). One left over: "1 unit (yield from 1 lb ready-to-cook chicken) (52 g)".
- **Leave without saving (P15): accepted**, honest and in the sheet. Not asked on the amount step, rightly: nothing of a food is lost there.
- **Protein win once a session (P2): accepted.**
- **Open Food Facts: accepted.** Brands only on request, the notice first, the check screen, then the same amount step; a drink offers mL, fl oz, tsp, tbsp, cups. Save as my food keeps the brand, drops the barcode (a scan still finds the original) and says "The Open Food Facts entry is unchanged."

Principles: P1 (totals pulse, new row glows), P3 (bars fill), P11, P14, P15 are applied. P16 is applied with the wrong reference (Should 1). Reduced motion: no animation starts and bars show their value at once. Fields are 16 px; targets 44 px; no sideways scroll; no Content Security Policy violation.

## How this was tested

Worktree served on port 8321 by a scratch copy of `serve.cjs`; headless Edge through `cdp.cjs` with touch emulation, real touch events (hit-tested by the browser), at 375 x 812 and 320 x 568, plus a window the height an iPhone leaves above its keyboard. Open Food Facts was answered from `tools/fixtures/open-food-facts` only (one request, `search-oat-milk.json`); the live service was never reached. The builder's `n-food-edit.cjs` passes on this server apart from the older-app part (no `/old/` here); `tools/test-food-edit.cjs` passes (17 tests).

Not verified: anything on a real iPhone (VoiceOver's speech and where it lands, the native unit picker, the keyboard, whether a double tap zooms instead of tapping), and the older app reading the new records.

Scripts, logs and screenshots: `C:\Users\alber\AppData\Local\Temp\claude\228ea1fcc1fcb7ea\cf83df4a-635d-45f0-87be-4ad925d334d8\scratchpad\review-n1\` (`r1-banana.cjs`, `r2-off-meals.cjs`, `r3-a11y-edges.cjs`, `r4-double-tap.cjs`, `lib.cjs`, `r*-375.txt`, `r*-320.txt`).

## Decisions worth the owner's attention

1. **What a meal's percent means.** Now: its share of what you have eaten so far (the first meal is always 100 %). Recommended: its share of your calorie target.
2. **Editing a database food in My foods.** Now it keeps the USDA label and replaces the USDA food in search. Recommended: an edited one becomes yours, and the USDA original shows again. This is the only place "the original never changes" does not hold.
3. **Where "custom" lives.** Now a link, "+ Add an amount", under the calories. Recommended: also the last choice in the Unit picker, named "Custom amount…". "Piece" stays the food's own servings (1 medium) or a custom amount you name.
4. **The explanation under the Unit picker.** It is accurate for most foods but long, and it is the first thing you see on a small phone. Recommended: one line, below the calories.
5. **Double taps.** A fast second tap can log a just-saved food or open the Program page. Recommended: a third of a second of quiet after each sheet action.
