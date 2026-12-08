# Food units and local food database: general review (UX, search, wording, accessibility, coverage)

Reviewer: general pass (a second reviewer covers unit maths, data safety and the USDA data in depth).
Worktree: `C:\Claude\.worktrees\food-units`, branch `food-units`, from main `b616afe`. Uncommitted changes plus untracked files.
Date: 2026-12-08. Status: COMPLETE. This review changed no app file.

## Verdict

Not ready to commit yet: one must fix. The build works, every automated check passes, nothing here risks saved data, and the generic search gives good first results for most everyday words. What stands between it and the owner's brief is where things sit on the screen:

- Brand results, and the button that turns them on, are about five screens below the generic list (M1). The owner asked for "the best matches right away, including different brands".
- While the keyboard is up, at most one result is in sight (S1).

Fix M1, then S1 to S8 as time allows. D175 to D186 are all upheld, four of them with a change listed below.

## What was checked

- `node tools/verify-project.cjs` in the worktree: PASS (211 profiles, 4,772 references, 23 units and food database tests, 42 food search, 23 barcode, every other suite as before).
- Browser checks on port 8192 (scratch server, root = the worktree, old app under `/old/`), all exit 0: `s-units`, `s-food-search` (runs `s-food-db`), `s-a11y`, `s-nutrition` (1,281 ok lines; it chains `s-units`, `s-food-search`, `s-photos` and `s-barcode`, nothing skipped, no page errors).
- The local search run in Node on the bundled list (7,713 foods read, 0 skipped): about 80 searches, the ten asked for and everyday foods around them. 2 to 12 ms a search.
- My own browser scenario at 375x667, 320x568, and two keyboard-up sizes (390x508, 375x390), with every Open Food Facts request answered by the test itself. No request reached Open Food Facts.
- Read: the whole diff of `nutrition.js`, `nutrition-data.js`, `nutrition-online.js`, `nutrition.css`, `nutrition.html`, `service-worker.js`, the new `nutrition-local.js`, the common list and portion rule in `tools/build-usda-foods.cjs`, and D175 to D186.
- Not checked: a real iPhone, VoiceOver itself (names and roles were read from the page), and the live Open Food Facts service. The server is stopped.

## Must fix

### M1. Brand results, and the button that turns them on, are about five screens down
- Where: `nutrition.js:1101` `showMain` (its `put(results, localSections(...), brandSection(...))`), `nutrition.js:1077` `localSections`, `nutrition.js:1016` `brandSection`; `nutrition-local.js:15` `shownGeneric: 30`.
- Measured: at 375x667, "eggs" gives 30 generic rows of 76 px. The brands part starts 3,014 px down a 599 px sheet, 5 screens of scrolling (6.2 screens at 320x568). Before the owner has agreed to the notice, the only sign that brands exist is the **Show brand results** button at 3,086 px.
- Failure: the owner types "eggs", sees USDA eggs, and never learns there are brands. After he does find the button and taps Continue, the sheet redraws at the top (scroll 0, focus on the title), so he scrolls the same five screens again to see what he just asked for. Back from a brand's check screen does the same.
- The same list sits inside New food (`nutrition.js:1435` `foodFinder`): typing "oats" in "Start from a food" puts 33 rows between the search box and the Name field, which lands 3,489 px down.
- Fix: show the first 5 or 6 generic rows, then a **Show more generic foods** button for the rest of the 30, then the brands part. After Continue on the notice, scroll the brands part into view. The same cap in New food's search.

## Should fix

### S1. With the keyboard up, at most one result is in sight
- Where: `nutrition.js:1101` `showMain` (the sheet's top: title, "Adding to", the search box, the four ways, then the results).
- Measured: with the keyboard up on an 844 px iPhone (390x508 left), the first row starts at 391 px, so one whole row shows. On a 667 px phone (375x390 left) the first row starts at 379 px, so none shows. The keyboard's search key closes the keyboard; that is the only way to see the list.
- The layout is older than this branch, but the brief is now "show the best matches right away" as you type.
- Fix: while the search box has words, hide the four ways row (Scan, Quick add, Meals, New food; back when the box is cleared), or scroll the sheet so the search box is at its top on the first keystroke. Either gives 3 to 4 rows above the keyboard.

### S2. Fractions can't be typed on the iPhone
- Where: `nutrition.js:890` `numberInput` (`type: 'text', inputmode: 'decimal'`); `nutrition-data.js:223` (the error "Use a number, like 1.5 or 1/2.").
- Failure: D178 says an amount can be typed as "1/2" or "1 1/2". The iPhone's decimal keypad has digits and a decimal point only, no slash and no space. The feature works on a computer and not on the owner's phone, and the error tells him to type something his keypad can't.
- Fix: change the error to "Use a number, like 1.5 or 0.25." Optional on top: four quick buttons under the amount for cups and spoons (1/4, 1/3, 1/2, 3/4).

### S3. The stepper rounds a serving's weight to whole grams, so it disagrees with the picker above it
- Where: `nutrition.js:1225`, `fmtInt(choice.size * count)`.
- Seen: olive oil's picker says "1 tablespoon (13.5 g)" and the stepper under it says "1 × 1 tablespoon (14 g)". Almonds: "1 almond (1.2 g)" against "1 × 1 almond (1 g)".
- Older code, but USDA's small portions now show it on common foods.
- Fix: `fmtGrams` in place of `fmtInt` on that line.

### S4. Some everyday words miss the everyday food
- Where: `nutrition-local.js:103` `search` (the common bonus, `commonWeight: 2` at line 18) and the common list in `tools/build-usda-foods.cjs:27`.
- Seen on the bundled list:
  - "bacon": meatless bacon first. Pork bacon is on the common list but does not lead with the word, so a first-word match by an uncommon food beats it. Same cause: "mayonnaise" (tofu mayonnaise first, the regular one third) and "water" (watermelon first, a whole melon of 4,518 g; tap water fourth).
  - "cola": dark chocolate first, because "cola" is found inside "chocolate" and that food is on the common list.
  - "oats": first is "Oats" (whole oat grain), 1 cup (156 g), 607 kcal. Rolled oats are sixth and seventh. "oatmeal": bread and cookies, no oats in the first five.
  - "egg white", "egg whites": dried egg white first, "Egg, white, raw, fresh" second.
  - "steak": steak sauce first. "ham": minced ham first. "hamburger": pickle relish, then rolls.
  - "rice", "white rice": raw white rice (1 cup, 675 kcal) above cooked white rice (1 cup, 205 kcal).
  - "chiken", "yoghurt", "coke": nothing. No spelling help and no other names.
- Fix, in two parts:
  1. Ranking. Give the common bonus only when every typed word matches a whole word of the name, and make it 3 a step. Tried in a scratch copy (the app untouched): bacon, water, cola and mayonnaise then lead with the right food, and the first three results for eggs, chicken breast, rice, banana, milk, greek yogurt, olive oil, peanut butter and bread do not change. Two side effects to settle with it: "cream" then puts cream cheese above heavy cream, and "water" lists coffee and canned tuna (common foods with "water" in the name) after tap water.
  2. The list. Add raw egg white, rolled oats (and take "Oats", the whole grain, off), heavy cream, a beef steak and sliced ham; list cooked rice before raw; a short table of other names ("oatmeal" = oats, "yoghurt" = yogurt, "coke" = cola).
- A test for the ten words in the brief would keep this from slipping: `tools/test-food-units.cjs` checks only "eggs" today.

### S5. Some default servings are not what anyone eats
- Where: the default-portion rule, `tools/build-usda-foods.cjs:109` to `:118` (D181: the first medium or large piece, else the first piece, else a cup or spoon).
- Seen, each the first result for its word: turkey "1 breast (1,413 g)", 2,077 kcal; broccoli "1 bunch (608 g)"; spinach "1 bunch (340 g)"; watermelon "1 melon (4,518 g)"; mozzarella "6 slices (170 g)", 508 kcal; salmon "0.5 fillet (198 g)", 412 kcal; raw chicken breast "1 piece (272 g)"; cheddar, feta and cream cheese "1 cubic inch"; almonds "1 almond (1.2 g)"; coffee "1 fl oz (29.6 g)"; corn tortillas "1 enchilada (19 g)"; orange juice "1 fruit yields (86 g)"; tofu "0.25 block".
- Failure: Log on the default writes 2,077 kcal of turkey, or 7 kcal of almonds. The row shows the amount and the calories first, so it is in sight, but the brief asks for the serving a label would give.
- Fix: for the roughly 120 foods on the common list, name the default portion by hand in the build script (1 cup chopped for broccoli, 1 oz for cheese and almonds, 1 cup for coffee, 3 oz or 100 g for meat and fish). Keep the rule for the rest. The second reviewer has the data; this is the same list seen from the screen.

### S6. "0.5 breast", "0.25 cup", "0.33 cup" read badly under the stepper
- Where: portion names written by `tools/build-usda-foods.cjs:86` `amountText` and `:100`.
- Seen: chicken breast's stepper reads "1 × 0.5 breast, bone and skin removed (86 g)", then "1.5 × 0.5 breast" after one tap. Also "0.5 fillet", "0.25 block", "0.33 cup", and "1 serving (1 serving) (56 g)" on Chicken spread.
- Fix: write halves, thirds and quarters as "1/2", "1/3", "1/4" in the build (the app's volume reader already takes "1/2 cup"), and drop a repeated "(1 serving)".

### S7. The privacy notice still describes a search you tap
- Where: `nutrition-online.js:550` `noticeText`: "To search, this app sends your search words, or the barcode you scan, to Open Food Facts".
- Failure: since D182 the words are sent as you type, on every pause, for every search in Add food and New food, your own foods' and meals' names included. The notice does not say so. A phone that agreed under the old tap-to-search version (the owner's own) starts sending as it types with no new word about it, and there is no switch to turn brands off again.
- Fix: add one sentence, "Once you continue, what you type in the food search is sent as you type." Decide with the owner whether a phone that agreed before should see the notice once more. A "Brand results: on / off" line in the page menu is optional.

### S8. The font weights of the whole Nutrition page changed in this branch, and nothing says so
- Where: `nutrition.css`, about 40 lines. Every `500` and `650` is gone: titles go to 700, text and numbers to 400.
- This is the app-wide weight rule decided on branch `nav-home` (700 titles, 400 text, 600 buttons). It is not in D175 to D186 and not in this branch's line in `planning/PROGRESSION_HANDOFF.md`. `nav-home`'s own `nutrition.css` still has the old weights (17 lines with 500 or 650, the same as main), so the two branches will change the same lines.
- Failure: a merge conflict across about 40 lines, or the Nutrition page changing weight in a commit named for units and the food database, with no note for the owner.
- Fix: the lead decides which branch owns it. Either take these lines out of this branch, or say so in the log and tell `nav-home`.

## Optional

- O1. **Twelve units for milk, with cups, tbsp and fl oz each listed twice.** Milk's picker: "1 cup (244 g)", "1 fl oz (30.5 g)", "1 tbsp (15 g)", "1 quart (976 g)", g, oz, lb, mL, fl oz, tsp, tbsp, cups. The serving "1 tbsp (15 g)" and the unit "tbsp" (15.25 g, worked from the cup) differ slightly. Chicken breast and almonds offer mL and fl oz because they have "1 cup, chopped" or "1 cup, whole". Consider leaving a unit out when a serving of exactly that name is listed, or leaving mL and fl oz off a food whose only volume is a chopped or sliced cup (`nutrition-data.js:195` `unitChoices`).
- O2. **Switching to a serving rounds to halves.** 16 tbsp of milk (244 g) switched to "1 tbsp (15 g)" becomes 16.5 (247.5 g, 151 kcal from 149). D178 says the food "never jumps"; it moves a little here. It comes with counting servings in halves; correct D178's sentence.
- O3. **Your own food's row shows the label serving, and the tap opens on the last amount.** A food last logged as 3 eggs shows "1 large (50 g) · 72 kcal" and opens on 3. Showing the last amount on your own rows would match what Log writes (`nutrition-local.js:129`, `lastAmount: null`).
- O4. **No spoken count for the local results.** The brands line is a status and is read when the answer arrives; the generic list changes silently. A polite line ("30 generic foods") would tell a VoiceOver user the list changed. Each part is also named twice (the section and its list both point at the title), so its name is read twice.
- O5. **D180's 250 limit takes in butter and chocolate, and leaves out a can.** A 250 g block of butter with no serving on Open Food Facts defaults to "1 pack (250 g)", 1,793 kcal (seen in my test). A 330 ml can does not become a serving. Consider 200 g for solids and 500 ml for drinks (`nutrition-online.js`, `singlePackMost`).
- O6. **"oikos" shows USDA's Dannon Oikos rows first, at 100 g** (they have no portions), above the brand result with the 150 g pot. "oikos triple zero" has no generic match, so brands come first there. M1's cap does not help this one; ranking a branded USDA food with no portion below brands would.
- O7. **Two meanings of "amount" on one screen.** The field is "Amount in cups" and the link is "+ Add an amount" (a named serving). The food form calls the same thing "+ Add a serving". "+ Add a serving size" would match.
- O8. **At 320 px the closed unit picker cuts a long serving name** ("1 medium bagel (3-1/2" to 4" dia)" loses its weight). The weight is repeated under the stepper, so nothing is lost.

## Requirement coverage

| Requirement | State |
| --- | --- |
| Best matches right away for "eggs" | Met for generic foods: Egg, whole, raw, fresh first, 1 large (50 g), then fried, omelet, poached, scrambled, hard-boiled. 6 to 12 ms a keystroke in the browser here. Held back by S1 (keyboard). |
| Including different brands | Built and working, but out of sight: M1. |
| Calories, protein, carbs and fat on each row | Met, seen and spoken, for your foods, generic foods and brands; "?" where a brand gives none. |
| Feeds the food log and the add custom food screen | Met. Add food and New food ("Start from a food") use the same search. New food shows brands only once the notice was agreed to from Add food. |
| Barcode scanner works and pulls from this database | The scanner is unchanged and passes its checks: My foods, then Open Food Facts, then the check screen, then the label's serving as the default. USDA's generic list has no barcodes, so a scan can never find a USDA food. That is a limit of the data; tell the owner in those words. |
| g, oz, cup, tbsp, tsp, mL, piece/item, custom amounts | Met, plus lb and fl oz. A piece is the food's own named serving ("1 large") or one added with **+ Add an amount**; there is no bare "piece" unit, since it would have no weight. |
| Default = the label's serving | Met for eggs (1 large, 50 g) and for a brand with a serving on its label (1 container, 150 g, in the test). See S5 for generic defaults, and O6. |
| Switch unit, numbers recalculate | Met: the numbers follow every keystroke and every switch. Switching keeps the amount of food (ruling below). |
| Volumes on solids only when the gram weight is known | Met (D176). See O1. |
| 375 and 320 px, no sideways scroll, 44 px, every control named | Met in the builder's checks and in mine. |
| Existing data untouched, old backups restore, old app safe | Passed in `s-units` and `test-food-units.cjs` (the older app shows the same entries in grams). The second reviewer goes deeper. |
| Checks updated | Met: `test-food-units.cjs` (23) in `verify-project.cjs`, `s-units` and `s-food-db` in the browser set. Gap: only "eggs" is tested for ranking (S4). |

## Rulings on D175 to D186

| # | Ruling | Note |
| --- | --- | --- |
| D175 | Upheld | Conversions on top of g, ml and servings; the day reads "1.5 cups (237 g)". |
| D176 | Upheld | See O1 for the doubled units. |
| D177 | Upheld | From the screen's side only; the maths is the second reviewer's. |
| D178 | Upheld with changes | S2 (fractions can't be typed on the phone), S3 (the stepper's rounding), O2 (correct "never jumps"). |
| D179 | Upheld | Last amount first, then the label's serving. See O3. |
| D180 | Upheld | See O5 for the 250 limit. |
| D181 | Upheld with changes | Saving at Log is right. S5 and S6 for defaults and portion names. |
| D182 | Upheld with changes | The 0.6 s pause, 3 letters and the cancel work. S7: the notice must say words are sent as you type. M1: where the button sits. |
| D183 | Upheld with changes | One list in three titled parts is right. M1 (cap the generic rows) and S4 (ranking). |
| D184 | Upheld | "72 kcal · P 6.3 g · C 0.4 g · F 4.8 g" fits at 320 px and is spoken in full. |
| D185 | Upheld | See O7 for the wording. |
| D186 | Upheld | Own cache, quiet line while loading, USDA credit. New food's search needs M1's cap too. |

## Rulings on the owner-visible changes

1. **"Show brand results" button before the first online search.** Upheld: a notice should not pop up while typing. Move it up (M1) and update the notice (S7).
2. **Your own foods section hidden when none match.** Upheld. New food stays in the row of four ways, and the section returns when neither list matches.
3. **Unit switching keeps the amount of food.** Upheld. The owner's sentence ("switch to any other unit, and the nutrition values recalculate") can be read the other way: keep the number, change the food. Keeping the food is safer: 150 g switched to oz reads 5.29 oz, never 150 oz. Tell him which one he has.
4. **"1 pack" serving.** Upheld, after the label's serving. See O5 for the pack-as-default limit.
5. **A USDA food is saved to My foods only when logged.** Upheld. Looking at a food leaves nothing behind, and the amount step says so.

One more owner-visible change the builder did not list: the Nutrition page's font weights (S8).

## Decisions the reviewer made that change what the owner sees

None. This review changed no app file; everything above is a recommendation for the builder or the lead.
