# Food units and USDA database: review 2 (numbers and data)

Reviewer 2, 2026-12-08. Scope: unit maths, data safety, USDA data, Open Food Facts changes.
Worktree `C:\Claude\.worktrees\food-units`, branch `food-units`, uncommitted, from main b616afe.

Status: COMPLETE. No app file was edited; this file is the only one written in the worktree.

**Verdict: not ready to merge as it stands.** Two things to settle first (M1 needs the owner's ruling, M2 is a wrong conversion on real foods), then S1 before the owner logs from the USDA list. The stored data is safe: nothing I ran could make a record the older app refuses or counts differently.

"Proved" means I ran it (Node on the real modules, or a headless browser on the worktree served at port 8193) or checked it against the official source. "Believed" means read from the code or from documentation, not run.

`node tools/verify-project.cjs`: PASS, all 15 suites (units and food database: 23 tests).

## Must fix

### M1. Brand search as you type goes against Open Food Facts' written rule (the owner's ruling is needed)
- Where: `nutrition-online.js:484` (`makeTyping`), `nutrition-online.js:39` (0.6 s, 3 letters), `nutrition.js:999-1075` (`typing`, `brandSection`). Decision D182.
- Proved, the rule: the service's API page (https://openfoodfacts.github.io/openfoodfacts-server/api/, read 2026-12-08) says "10 req/min/IP address for all search queries ...; don't use it for a search-as-you-type feature, you would be blocked very quickly" and "If these limits are reached, we reserve the right to deny you access to the website and the API through IP address ban."
- Proved, what the app does (browser, every request answered locally, none reached the service): typing "greek yogurt plain nonfat" in ten bursts with 0.75 s pauses sent 8 searches in 8 seconds ("gre", "greek", "greek y", "greek yog", ...). With two earlier ones that was the app's 10 for the minute, and the brands part then read "That's the most searches for a minute. Try again in 50 seconds." for the words actually wanted. The app's limit is also kept in the page only: right after it had refused a search, a reload let an 11th go out in the same run.
- Failure: (a) the phone's internet address is banned by the service, and brand search and barcode lookup both stop until the ban is lifted by email; the limit is per address, so a second phone on the same Wi-Fi makes it likelier. (b) Even without a ban, typing one name uses up the minute and the final words get no answer.
- This was the owner's request (D182 changed D124), so it is his call, made knowing the above. Options, least change first:
  1. One request per search: a "Search brands for ..." row at the top of the brands part, and the keyboard's search key (as D124 had it).
  2. Stay automatic but well under the limit: a pause of 1.5 s or more, 4 letters or more, at most 3 automatic searches a minute with the rest kept for taps, and the count kept across reloads (a timestamp list in `sessionStorage`).

### M2. The units "tsp", "tbsp" and "cups" give the wrong weight on foods whose cup portions differ
- Where: `nutrition-data.js:179-188` (`densityOf` takes the first serving named as a cup, whatever words follow), used by `unitChoices` (`:195`).
- Proved on the shipped list: 2,994 USDA foods get a weight per ml. In 176 of them a bare unit disagrees by more than 10% with one of the food's own volume portions; in 49 the food's volume portions differ by 1.5 times or more; in 28 a plain "1 cup" exists but a different cup was used.
- Proved in the browser:
  - Cream, fluid, heavy whipping (FDC 170859). Portions: "1 cup, whipped" 120 g, "1 cup, fluid" 238 g, "1 tbsp" 15 g. The unit list offers the serving "1 tbsp (15 g)" and, further down, the unit "tbsp". Unit "tbsp", amount 2: the line reads "2 tbsp = 15 g", 51 kcal, and the day shows "2 tbsp (15 g) | 51 kcal". The food's own tablespoon makes that 30 g, 102 kcal. Half the calories.
  - Seeds, sunflower seed kernels, dried (170562, on the common list). First cup is "1 cup, with hulls, edible yield" 46 g; the plain "1 cup" is 140 g. 0.25 cups stores 11.5 g, 67 kcal; a quarter of the plain cup is 35 g, 204 kcal. A third of the calories.
  - Same pattern: boiled peanuts (cup in shell 63 g, shelled 180 g), cheddar and other cheeses (diced 132, shredded 113, melted 244), chocolate malt drink (dry mix 98 g, prepared 251 g), dried herbs (leaves and ground).
- Why Must: the app states a conversion that contradicts the food's own data, and logs it.
- Fix, in `densityOf`/`unitChoices`:
  1. A unit uses the food's own serving in that unit when there is one ("tbsp" is the food's "1 tbsp"; "cups" its plain "1 cup").
  2. Otherwise prefer a volume serving with no words after the unit over one with words ("1 cup" before "1 cup, whipped").
  3. If the food's volume servings still disagree by more than about 15%, do not offer the bare volume units for it. Its named portions ("1 cup, shredded (113 g)") stay in the list and are unambiguous.
  Add a test over the whole list: no unit may differ by more than a few percent from a same-unit serving of the same food.

## Should fix

### S1. USDA default portions that are a whole melon, bunch, bird or roast
- Where: `tools/build-usda-foods.cjs:109-118` (`portionsOf`: first medium or large piece, else the first piece). D179, D181.
- Proved on the shipped list: 554 foods open on a default of 400 g or more, 128 on 1 kg or more, 165 on a default of 1,500 kcal or more; 469 defaults are a cook's yield ("1 piece, cooked, excluding refuse (yield from 1 lb raw meat with refuse)").
- Proved in the browser: "watermelon" lists first "Watermelon, raw | 1 melon (15" long x 7-1/2" dia) (4,518 g) · USDA | 1,355 kcal". "broccoli": "Broccoli, raw | 1 bunch (608 g) | 207 kcal". Both are on the common list. Also "1 bird" 4,147 g (5,806 to 7,299 kcal), "1 roast" 3,952 g. USDA's own first portions for watermelon are "1 cup, balls" 154 g and "1 NLEA serving" 280 g (checked against the FDC API).
- Failure: Log on the default writes several days' calories. The number is on screen, so it is a trap, not a hidden error.
- Fix in the build script: a piece is the default only up to a sensible size (my suggestion: 350 g and 800 kcal); yields and "bunch", "melon", "bird", "roast", "head", "loaf", "pie", "package", "can" are never the default; then the first cup or spoon, then USDA's NLEA or RACC serving, else none (100 g). The big portions can stay lower in the list. This changes the data file: see S4.

### S2. Switching the unit does not keep the amount (D178 says it does)
- Where: `nutrition.js:1237-1250`, the unit picker's change handler.
- Proved in the browser: 100 g, to oz shows 3.53 ("= 100.1 g"), back to g shows 100.1. 100 g to lb shows 0.22 ("= 99.8 g"), back shows 99.8. 120 g to the serving "1 cup (158 g)" becomes 1 serving: 158 g, 205 kcal where it was 156 kcal. Proved in Node: 5 g to lb is 0.01 (4.5 g); 2 g to lb is 0 and the field shows an error.
- Failure: looking at another unit and coming back changes what is logged; picking a serving can move it by up to a quarter of that serving. The line under the field is always truthful, so nothing is hidden.
- Fix: remember the exact g or ml at the switch and keep using it while the field still holds the number the app wrote; only typing reads the field. For a serving, show the count to 0.01 instead of snapping to halves (the − and + can still step in halves), or say "about".

### S3. A per-serving food with an empty servings list can no longer be logged
- Where: `nutrition-data.js:195-201` (`unitChoices` gives `[]`), `nutrition.js:1194` (`choice.kind` of `undefined`).
- Proved in the browser: such a food, put in the database, lists normally; tapping it throws "TypeError: Cannot read properties of undefined (reading 'kind') at amountControls (nutrition.js:1194)" and the amount step never opens. `checkFoodRecord` and `readNutrition` accept the food; main logs it as 1 serving, 285 kcal (proved on the frozen copy and the real old page lists it).
- Reach: the app's own form always adds "1 serving", so this needs a restored or hand-edited backup. Low, but it is a record the checks accept and the older app handled.
- Fix: `unitChoices` gives one `{ label: '1 serving' }` choice for a per-serving food with no usable serving. Add the case to `test-food-units.cjs`.

### S4. A rebuilt food list with the same file name is never downloaded again
- Where: `service-worker.js:113` (`if (await cache.match(url)) continue`), `:181-182` (saved copy first, always); the file name comes only from the Foundation version (`tools/build-usda-foods.cjs:169`).
- Proved in the browser: after the first save the server saw 0 further requests for the list across later visits and opens. D186 relies on "a new list is a new file name", but nothing enforces it: the tests check only that the three places name the same file.
- Failure: any fix to the list made after release with the same USDA version (S1 and M2 are exactly such fixes if they land after a first publish) reaches no phone that already has the file. The stale list stays forever.
- Fix: put a build number in the name (`usda-foods-2026-10-29-2.json`, cache `food-usda-2026-10-29-2`), and pin the file's hash in a test the way `stamp-offline.cjs` pins the shell, so a changed file with an unchanged name fails `verify-project`. Nothing is published yet, so the first release can keep today's name if S1 and M2 land before it.

### S5. A brand search is sent after you have already picked a food
- Where: `nutrition.js:1005`: only closing the sheet cancels `typing`.
- Proved in the browser: typed "chic", tapped my own "Chicken soup" 0.1 s later; on the amount step, the search "chic" still went out. One of the ten is used and the words are sent for nothing.
- Fix: cancel `typing` when any view other than the results is shown (in `show()`, or in the pick handlers).

### S6. The pack size is accepted with units kg, l, cl and dl but never converted
- Where: `nutrition-online.js:270-277`.
- Believed: the service gives `product_quantity` already in g or ml (the saved Cheerios answer: quantity "18 oz (510 g)", `product_quantity` 510.29, unit "g"), so those units should not arrive. If one does with the number in that unit (1 with "l"), the code makes "1 pack (1 ml)" and, with no label serving, makes it the default. Fix: read the pack only when the unit is g, ml or absent, and not below about 5.

## Optional

- O1. D175's reason says the US customary cup "is what USDA's portions and US labels use". USDA's portions do (water: 1 cup 237 g, 1 fl oz 29.6 g, in the list). US labels do not: 21 CFR 101.9(b)(5)(viii) sets 1 cup = 240 mL, 1 tbsp = 15 mL, 1 tsp = 5 mL, 1 fl oz = 30 mL (believed, from the regulation as I know it; not fetched). Effect: none on gram foods, where the weight per ml comes from the label's own serving and the unit gives that serving back exactly (proved for all 2,994). On a drink, the unit "cups" is 236.6 ml beside a label serving "1 cup (240 ml)", 1.4% apart; a metric cup (250 ml) is 5.7% apart. A sentence in D175 is enough unless the owner wants label cups.
- O2. A weight per ml under 0.05 is refused (`nutrition-data.js:155`): 13 USDA foods lose the volume units, among them every popcorn ("Snacks, popcorn, air-popped", common list, 1 cup = 8 g, 0.034 g/ml). The serving "1 cup (8 g)" is still offered. A floor of 0.02 keeps them.
- O3. Foundation energy. Of the 424 foods in the official file: 95 have Energy, 200 have both Atwater numbers and no Energy, 79 have only Atwater General, 50 have none (left out, never 0). The build takes Atwater Specific before General (`build-usda-foods.cjs:76-81`). For nuts and seeds Specific is 40 to 50 kcal per 100 g lower (walnuts 679 vs 730, almonds 584 vs 626). SR Legacy's Energy is specific too (almonds 579), so the list agrees with itself; a US label for the same food shows the higher number. D181 should say which is used.
- O4. 17 Foundation foods give fibre only as "Total dietary fiber (AOAC 2011.25)" (number 293). The app keeps them with no fibre, so their net carbs equal their carbs (rolled oats: 10.4 g not taken off). Some 293 values look unusable (raw russet potato 14.9 g), so leaving them out is defensible; say so in the build script.
- O5. Editing an older entry (no `per.gPerMl`) in cups, after the food gained a cup serving, saves the right grams but drops the note (believed, from `reamount` and `shownOf`): you type "1 cup" and the day shows "240 g". `reamount` could add `gPerMl` to the entry's copy when the new note needs it.
- O6. A typed fraction is rounded to 0.01 before it is converted (proved, rice at 158 g a cup): "1/3" is 0.33 cup, 52.1 g (exact 52.7); "1/8" is 0.13 cup, 20.5 g (exact 19.8, 4% high); the day reads "0.13 cup". Three decimals for a typed fraction (0.125, 0.333) fixes both.
- O7. "1,000" as an amount reads as 1 (decimal comma). Main does the same (proved), so not a regression; the whole-number fields already refuse it.
- O8. `shown.unit in measures` is true for "toString" and "constructor". Proved harmless (no unit choice has such a key). `Object.hasOwn(measures, unit)` says what is meant.
- O9. The pack rule (D180), for the owner: a pack of 250 g or less with no label serving becomes the default, which fits a 150 g pot but also a 250 g block of butter (about 1,790 kcal) or a 200 g chocolate bar; and for drinks 250 ml leaves out the 330 ml can and the 500 ml bottle, the usual single packs. A calorie ceiling for the first and a higher ml limit for the second would match the intent. Believed from the code and the tests at 150 and 400 g.
- O10. A row for one of your own foods shows the label's serving and its numbers (`nutrition-local.js:129` sets `lastAmount: null`), but the amount step opens on the amount you used last (D179). D184 calls the row's amount "the default amount"; the two can differ.
- O11. If the saved list were ever unreadable, the page fails to load it every time and nothing replaces it (the worker answers from its cache first). Very unlikely over HTTPS. A failed parse could ask the worker to drop the saved copy.
- O12. The privacy notice says the app "sends your search words". If searching as you type stays (M1), it should say they are sent as you type, including when you were only looking for one of your own foods.

## What I checked and found correct

Unit maths
- Constants (proved): oz 28.349523125 g, lb 453.59237 g, fl oz 29.5735295625 ml, tsp = fl oz / 6, tbsp = fl oz / 2, cup = 8 fl oz = 236.5882365 ml. US customary, exact.
- One maths path: every unit becomes g or ml once (`storedAmount`, to 0.1) and the totals are `totalsFor` on that. Stored `unit` and `base` are only g, ml or serving (proved in the browser: the records hold `amount: 15, unit: 'g'` and `amount: 237, unit: 'g'`).
- Round trips (proved): 72,538 typed amounts, 0.01 to 30 in every unit of four foods: the note was kept every time, the entry re-opened on the same unit and number and stored the same g or ml again, and passed this version's and both older versions' `checkEntry` after a JSON round trip.
- Limits (proved): 22.04 lb, 352.74 oz and 8.46 cups of the densest allowed food store at or under 10,000 g and pass the backup check; the next step up is refused with a message.
- Fractions (proved): "1/2", "1 1/2", "1,5", ".5", "1." read; "1/0", "1e2", "+1", "1 000" and non-Latin digits are refused with a message. "1 1/2" cups of rice logged as "1.5 cups (237 g)", 308 kcal, in the browser.
- The note (D177, proved): it holds exactly or not at all; a changed amount, a serving entry, an unknown unit or a missing weight per ml show g or ml. Meals, logging a meal, Copy yesterday and edit carry it (existing tests, re-read).

Data safety
- No storage change (proved): `nutrition-storage.js` untouched; the database opens at version 1 with the same nine stores; no code rewrites existing records on open.
- The frozen old copies are genuine (proved): the fixtures' git blob ids equal `nutrition-data.js` at b616afe and 2dcf8ed.
- The older app, widely (proved in Node): 1,102 USDA foods, each logged in every unit it offers: both older versions accept every food and entry on read and on restore, work out the same four numbers, and after their own edit or their own "last amount" this version shows no stale note and opens on what they stored.
- The real old page (proved in the browser, main at b616afe served under /old/ on the same origin and database): it listed both new entries in grams with the same day total (359 kcal in both); its edit of the cups entry to 100 g saved; the stale note stayed in the record and this version then showed "100 g" and opened the edit on g, 100; it logged the USDA food from My foods at its last amount and dropped only `lastAmount.shown`; this version then opened that food on g, 15. No page errors in either direction; History opened clean.
- Odd values from a hand-edited backup (proved): a note of the wrong type, an unknown unit, a text amount, 1e9, or a weight per ml of "x", -1, 0, 0.01, 99, null or an object never throws and never shows; the backup check still accepts the record; `copyPer` drops an impossible weight per ml.
- Backup and merge: `readNutrition` copies records whole, so `shown`, `gPerMl`, `usdaId` and `source: 'usda'` pass through export, restore and merge unchanged; `usdaId` is checked like `offCode` (existing test, re-read).

USDA data
- Foundation Foods against the source (proved): I downloaded the official `FoodData_Central_foundation_food_json_2026-10-29.zip` (696,866 bytes; one request) and re-ran the build on it. All 319 Foundation records in the app's file are identical to the fresh build. An independent read of the source gives the same kcal, protein, carbs and fat for all 319, the same fibre-or-none, kcal in kcal and grams in g, and every portion weight is in the source. No food relies on carbohydrate by summation or NLEA fat.
- SR Legacy (proved): 8 foods from the FDC API in one request (egg, heavy cream, watermelon, sunflower kernels, banana, olive oil, white rice, butter): numbers and every portion weight match.
- No kJ mix-up (proved): 70 foods differ from 4P + 4C + 9F by more than 35%; all are alcohol, bran, cocoa or sweeteners with true values.
- Shape (proved): 7,713 rows, none skipped on read, every one passes `checkFoodRecord`, no duplicate ids or names, fibre never above carbs, 674 with no fibre given (kept as none). 54 Foundation foods gave way to the SR food of the same name with more portions (the build's rule). Of the 12 I compared, most agree within 5 kcal; the widest are coconut oil (Foundation 833, kept SR 892) and oven-heated onion rings (288, kept 276).
- Licence and credit: the header names the source, "Public domain (CC0 1.0)", both datasets and versions; the credit with a link is under the generic results and on a USDA food's form.
- Cache (proved in the browser): the list is in its own cache `food-usda-2026-10-29` after install, asked for once; with the server down the page loaded and "eggs" listed "Egg, whole, raw, fresh | 1 large (50 g) | 72 kcal"; with the cache deleted and no server the results said "The generic food list is not on this phone yet. Open Nutrition once with a signal to save it." and your own foods still showed; back online it was saved again on the next open of Nutrition.
- Speed and memory (proved, browser CPU slowed 6 times as a rough phone): reading the list 98 ms once, one search 21 to 26 ms, one keystroke with the whole redraw 68 to 83 ms, about 6 MB of heap. On a laptop: 4 ms to parse, 2 to 3 ms a search.

Open Food Facts
- The notice gate (proved in the browser): typing before agreeing sent 0 requests; "Not now" sent 0; after "Continue", 1. New food's search shows no brands until agreed (read).
- Cancel and limit (existing tests re-read, plus the browser run): a newer keystroke aborts the older search and its answer is never drawn; a search cancelled before sending costs nothing; the 11th in a minute is refused without a request.
- `product_quantity` is in the fields sent; "1 pack" follows the label's serving only when larger; the label's serving is the default; a pack alone is the serving only up to 250 (existing tests, re-read; see O9 and S6).
- No request reached Open Food Facts from my runs: every one (11) was answered inside the test browser.

## Decisions I made myself

None that change what the owner sees or how data is counted: I edited no app file. Judgments in this file he may overrule:
- M1 is listed as Must fix although D182 was his request.
- M2 is Must rather than Should because it logs an amount that contradicts the food's own data.
- The limits suggested in S1 (350 g, 800 kcal), M2 (15%), M1 (1.5 s, 3 a minute) and O2 (0.02) are my suggestions, not measured thresholds.

## Housekeeping

- Network use: one download from fdc.nal.usda.gov, one FDC API request (DEMO_KEY), one read of Open Food Facts' documentation page on GitHub. Nothing to the Open Food Facts service.
- The scratch server on port 8193 is stopped. Scratch scripts, the download and the old-app export are in the session scratchpad, not in the repo.
- `C:\Claude\.tools\browser-checks` has three recent `profile-*` folders; I could not tell which are from my two runs and which from another reviewer's, so I left them.
