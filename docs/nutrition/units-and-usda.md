# Units and the USDA food database

**Units and the food database (track C, built 2026-12-08 on branch `food-units`, changed after two reviews the same day, `planning/FOOD_UNITS_REVIEW.md` and `_REVIEW_2.md`; D175 to D193 in `Nutrition - Decisions.md`; D5 changed at the owner's request, D124's tap-to-search kept).**
**Units**: what is stored never changes: an entry's `unit` is `g`, `ml` or `serving` and its numbers come from `totalsFor` as before. oz, lb, mL, fl oz, tsp, tbsp and cups (US customary, exact, `nutritionData.measures`) are conversions done when you log, with an optional display note `shown: { amount, unit }` on the entry (and on meal items and a food's `lastAmount`) that older copies ignore;
`shownOf` shows it only while it converts to the stored amount within 0.05 (or, when only the unit was switched, while the amount is still exactly its optional `of`, the grams or ml kept: `keptAmount`, 2026-12-17, "0.22 lb (100 g)"; older copies show 100 g), so an older copy's edit (which keeps the stale note) or its Copy yesterday (which drops `per.gPerMl`) can never make the day show a wrong amount.
A gram food offers g, oz and lb, and cups and spoons only when its servings named as a volume agree (`densityOf`: the plain ones, "1 cup" = 243 g, before "1 cup, whipped"; more than 15 % apart, none; 0.02 to 5 g per ml), and a bare unit is left out when the food has its own plain serving of one of it (D188);
the entry keeps that as `per.gPerMl` (`copyPer` keeps it);
a drink offers the volumes;
a per-serving food its servings (`unitChoices`, `foodUnits`, `entryUnits`).
The amount step (`amountControls` in `nutrition.js`) is a **Unit** picker (a native select, `[data-unit]`), the − and + stepper for a serving (`[data-count]`) or a typed amount for any other unit (`[data-amount]`, also `[data-grams]`; three decimals for other units, `readUnitAmount`; ¼ ⅓ ½ ¾ buttons `[data-fraction]` for cups, spoons, fl oz and lb, since the iPhone keypad has no "/");
switching the unit keeps the exact g or ml until you type (D191);
the live line adds "1.5 cups = 237 g".
It opens on the last unit used, else the label's serving (servings[0]), else 100 g (`startUnit`).
Editing opens on the unit typed (`entryStart`), offers the food's other servings while it is in My foods, and `reamount(entry, amount, unit, now, { shown, serving })` drops a stale note. **+ Add an amount** saves a custom serving on the food (naming it "1 cup" turns volumes on).
**The food database**: `nutrition-local.js` (`window.nutritionLocal`, loaded after `nutrition-online.js`, in the shell) reads `data/usda-foods-2026-10-29-2.json` (USDA FoodData Central, SR Legacy 2018-04 and Foundation Foods 2026-10-29, build 2, public domain, 7,713 foods, 889,146 bytes, its hash pinned in `nutrition-local.js` and checked by `verify-project.cjs`; one food a line: FDC id, name, kcal, protein, carbs, fat, fibre per 100 g, a common rank, up to 6 portions with the default first), loaded when the add sheet or New food opens and kept in its own cache `food-usda-2026-10-29-2` (`foodDataCache` and `foodDataFiles` in `service-worker.js`, filled like the barcode reader's, never in the shell).
Rebuild it with `node tools/build-usda-foods.cjs <sr_legacy.json> <foundation.json>` from the two JSON downloads at fdc.nal.usda.gov/download-datasets; any change needs a new `settings.build` (the script refuses a different list under an existing name, and writes the name and hash into `nutrition-local.js` and the worker; phones never download a name they have).
Defaults: about 70 common foods picked by hand (`handDefaults`), else a portion up to 350 g and 800 kcal and never a melon, bunch, bird or roast (D189).
The add sheet's search ("Search foods") gives one list: your meals and foods, **Generic foods (USDA)**, **Brands from Open Food Facts**;
every word must match (misspellings and other names read first, `otherNames`), whole words beat word starts beat insides, the first word counts most, plurals match, a common food's bonus only when every word is a whole word, then the common list's order, then the shorter name (`nutritionLocal.search`, D190);
six rows of each part, then Show more;
your part is left out when none of yours match but generic foods do;
a USDA food already in My foods (`usdaId`) is listed once.
Each row: the default amount and source, then its kcal, protein, carbs and fat (`rowNumbers`, "?" for a number a brand did not give).
A USDA pick opens the amount step and is saved into My foods when logged (`source: 'usda'`, `usdaId`, fibre in the carbs; `checkFoodRecord` checks `usdaId`).
**Brands are searched only when you ask** (D187; Open Food Facts' rules forbid search as you type): **Search brands for "..."**
(`[data-online-search]`) under the generic rows, or the keyboard's Search key;
the notice first (`settings.onlineNoticeVersion` 2; a phone that agreed to the older wording is asked once more), then the search and the brands part brought into sight;
a search on its way is cancelled by `show()` (`search(words, { signal })` answers `aborted`);
the 10 a minute are counted across reloads (`makeLimiter({ store })`, sessionStorage `workout-optimizer:off-limiter`);
the page menu turns brand search off (`settings.brandSearch`);
while words are typed the four ways are hidden;
offline "No signal.
Brands need a signal; foods saved on this phone still show."
The tap-to-search results screen is gone.
**New food** has the same search at its top (`[data-prefill-search]`, three rows a part): a USDA pick fills the form (saved with `source: 'usda'`), one of yours is copied, a brand opens the check screen.
Open Food Facts' `product_quantity` is asked for: "1 pack" after the label's serving, or alone as the serving with no serving given when up to 200 g and 600 kcal or 500 ml (`packSize`, D192).
The scanner is unchanged.
Credit: "Generic foods from USDA FoodData Central, in the public domain." under the generic results and on a USDA food's form.
Older copies: main's `nutrition-data.js` at `b616afe` and `2dcf8ed` are frozen in `tools/fixtures/old-app/` and tested against every new record.
Tests: `node tools/test-food-units.cjs` (run by `verify-project.cjs`); browser checks `s-units.cjs` and `s-food-db.cjs` (`s-food-search.cjs` runs it on a page with `nutritionLocal`), both run by `s-nutrition.cjs`.
Later option, not built: USDA Branded Foods through USDA's free API key.
