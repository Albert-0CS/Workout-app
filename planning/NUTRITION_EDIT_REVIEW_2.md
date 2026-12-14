# Nutrition tab (track N), review 2: data safety, numbers, the copy, serving names, search

Reviewer 2, run of 2026-12-09. Scope: the uncommitted work in `C:\Claude\.worktrees\nutrition-edit` against `main` (c262570): `nutrition-data.js`, `nutrition-local.js`, `nutrition.js`, `tools\build-usda-foods.cjs`, the two test files and the new frozen fixture. No app file was edited.

## Verdict

**Safe to merge for data.** Nothing saved on the phone is renamed, reshaped or rewritten; no database or backup version change; `nutrition-storage.js` and `workout-storage.js` are untouched. Main's frozen code reads, restores, logs and edits everything this version writes, and this version reads what main writes. **No Must.** Seven Should (two are small search fixes worth doing before the merge, one is a forward-compatibility hole in the new field's check), ten Could.

## What was run

Scripts are in `C:\Users\alber\AppData\Local\Temp\claude\228ea1fcc1fcb7ea\cf83df4a-635d-45f0-87be-4ad925d334d8\scratchpad\review-n2\` (`t1-units.cjs`, `t1b-note.cjs`, `t2-copy.cjs`, `t4-short.cjs`, `t5-fuzzy.cjs`, `t5b-fuzzy-mine.cjs`; `old\` holds main's own files from `git show main:`, `variant\` a copy of `nutrition-local.js` with the two search fixes below).

| Check | Result |
| --- | --- |
| `node tools\verify-project.cjs` | Exit 0, every suite passes (food editing 17, units 26, nutrition 89, backup 35). The tree is unchanged after it. |
| Frozen fixture | `tools\fixtures\old-app\nutrition-data-c262570.js` is byte for byte main's file (git blob `4ff6625`). |
| Conversions | 47,375 round trips over g, oz, lb, mL, fl oz, tsp, tbsp, cup and pieces on four foods: 0 failures, worst error 0.05 g or ml (the stored 0.1), no display note lost on a typed amount, macros scale with the stored amount within their rounding. |
| Repeated edits | 1 medium, to 100 g, to 3.5 oz (99.2 g, 88 kcal), back to 1 medium: identical to the first entry in every field. 200 rounds of g, oz, lb, g with no typing: never moves. 100 rounds of open, switch, save: always 100 g. |
| kcal against macros | Scaled kcal and 4/4/9 on the scaled macros never differ by more than 1 kcal over 46,278 amounts. 97 of 7,713 USDA foods fail the app's own "don't add up" rule on the label itself (spirits, vanilla extract, stevia): correct, alcohol is not a macro. |
| The copy | 11 kinds of source, each deep-frozen: none changed, no shared object, every copy passes `checkFoodRecord` here and in main. |
| Old app both ways | A backup with a copy, its entries (serving, oz, another serving) and a meal: main refuses 0, keeps `copiedFrom`, shows the same totals, opens the copy on your amount, logs and edits it; its records and its backup read here with 0 refused. |
| Entries logged by main, edited here | Open on their own serving with the long name and 118 g, with the food in My foods, deleted, or re-picked. Serving order and sizes are the same for all 7,713 foods, so a saved `lastAmount.servingIndex` still points at the same serving. |
| Shortened names | 480 names in 301 foods; 0 duplicate names inside a food; shortening twice changes nothing; weight per cup and units unchanged (the builder's test, re-run). |
| Typo matcher | `oneEdit` agrees with a reference edit distance on 200,000 random pairs. Main's rows are unchanged, in order, for all 107 queries tried; typo rows only follow them. |
| Speed | 3 to 7 ms a search on this computer, 12 ms with 2,000 foods of your own; main is 4 to 10 ms. Reading the list 24 ms. No concern on a phone. |
| Storage | One new key, in sessionStorage; nothing new in IndexedDB, localStorage or the backup. |

## Must

None.

## Should

**S1. A near-miss among your own foods leads the screen on a correctly spelled word.** `nutrition-local.js:180-189`, drawn by `nutrition.js:1291-1299`. Your part is drawn above the generic part, and it is left out only when it is empty. With one typo forgiven, it is no longer empty: you type "milk" with a "Mild salsa" of yours and no milk, and the first row is Mild salsa, above every milk. Measured with 150 common foods as My foods and 107 correctly spelled food words: 3 lead with a wrong food of yours ("beets" gives your ground beef, "silk" your milk, "toffee" your coffee) and 8 more show one under your right ones. Other pairs that do it: beef and beet, pear and peas, rice and dice, pork and port, bean and bran, chips and chops, wine and pine, cola and cold. This breaks D183 ("the best matches are the first rows"). Fix, in `search`: when none of your foods match without a typo and a generic food does, return no rows of yours. Tried in `variant\`: 0 of 107 lead wrongly, the builder's "Protien bar" test still passes (no generic list there), and the first row is unchanged for all 49 misspellings tried.

**S2. The typo rule forgives one letter of three, and any first letter.** `nutrition-local.js:86`. The 4-letter floor is checked on the word, but the comparison also runs on stems: "oats" matches "Fats", "yams" matches "Hams" and "Jams", "peas" matches "Teas", "nuts" matches "cuts" (stems of 3 letters, one changed). In sight today: "dates" row 6 is "Pate, truffle flavor", "brie" row 5 is a corn in brine. Fix: compare stems only when both have 4 letters or more, and require the same first letter (`own[0] === word[0]`); people rarely miss the first letter. Tried with S1: every one of the 49 misspellings keeps its first row; "ground beef" stops matching 165 round cuts.

**S3. Two servings that shorten to one name: the first is shortened, the other keeps its size, so the short one no longer says which it is.** `nutrition-local.js:117-123`. The loop checks names already changed, so the result depends on order. 24 foods: pancakes read "1 pancake (38 g)" and "1 pancake (6" dia) (77 g)", lemons "1 fruit (58 g)" and "1 fruit (2-3/8" dia) (84 g)", fruit pies "1 piece (125 g)" and "1 piece (1/6 of 8" pie) (117 g)", tortillas, honeydew, bread sticks. In most the bare one is the default. The comment and the test intend "two that would read the same keep their long names". Fix: work out every serving's short name first and shorten only those whose short name is unique in the food (and not another serving's full name). No stored data is involved; the list on phones is unchanged.

**S4. A `copiedFrom` this version does not like costs the whole food at restore.** `nutrition-data.js:2348` and `2370`. The field is information only and nothing reads it, yet `checks.foods` refuses the record for `null`, a nested value or a string over 200 letters. Main accepts anything there (checked). Scenario: a later version writes `copiedFrom: null` on a food it un-links, or adds a nested field; restored into this version (by then the old one), the food is counted as unreadable and dropped from My foods. `barcode`, `brand` and `source` all accept `null`. Fix: never fail a food for it. Accept `null`, and in `readNutrition` drop a `copiedFrom` that fails `isCopiedFrom` and keep the food, the way a water day's unusable `adds` list is dropped at `nutrition-data.js:2401`. Change the builder's test at `tools\test-food-edit.cjs:145-147` to expect the food kept without the field.

**S5. The long names stay on every food already in My foods and on every logged entry.** By design, and right for data: shortening happens only as the USDA list is read (`nutrition-local.js:135`), a saved food is found by `usdaId` and used as stored, and nothing stored is rewritten. So the foods logged most keep "1 medium (7" to 7-7/8" long)" in the picker and on past days, and a copy made from one carries its other servings' long names. Do not migrate stored names: an entry matches its serving by exact name and size (`nutrition-data.js:284`, `297-298`), and a food renamed beside an entry's long name lists that serving twice (shown in `t2-copy.cjs`). Fix, as a follow-up: shorten for display only, for `source: 'usda'` foods, in `optionText` (`nutrition.js:1402`) and the row's amount, with the S3 rule. Not needed for this merge.

**S6. `AGENTS.md` does not describe this work.** It has no word on `copiedFrom`, Save as my food, the forgiving search, the shorter names, the win line's sessionStorage key or the new frozen fixture. Lead, at merge.

**S7. Already in main, not from this track: a unit switched without typing often loses its unit on the day.** `nutrition-data.js:270`. Type 100 g, switch to oz ("3.53 oz = 100 g"), Log: the day shows "100 g" and the food opens in g next time, because 3.53 oz converts to 100.1 g and the note must be within 0.05 g. Measured over 5 to 500 g: dropped for 65 % of amounts in oz, 98 % in lb, 50 % in fl oz. The numbers logged are right; only the unit shown is lost. Fix: also keep the note when it is the stored amount rounded to the 0.01 the field shows (`Math.abs(shown.amount - record.amount / toBase) <= 0.005`). Older copies then show grams, as they do now.

## Could

- **C1. `copiedFrom.id` can be a local id under a database's name.** `nutrition-data.js:508-510`. An Open Food Facts food with no code gives `{ source: 'off', id: <its own id> }`, an unknown source gives `{ source: 'recipe', id: ... }`. Use `source: 'own'` whenever the id is the food's own.
- **C2. The copy opens with the original's name**, so "Bananas, raw" can be in Your foods twice, told apart by "· USDA" and the first amount (`nutrition.js:1588`). Keep; the name is yours to change.
- **C3. A copy of a food saved by main: typing "1 medium" keeps the database's `1 medium (7" to 7-7/8" long)` (118 g) beside yours**, since only an equal name is replaced (`nutrition-data.js:505-507`). Compare short names too.
- **C4. A letter run inside a word outranks a typo.** "hony" gives SYMPHONY chocolate before Honey; "aple" gives 12 maple rows before apples (behind Show more). Rank a typo of a whole word above an inside match.
- **C5. 35 pie and cake pieces lose their share**: "1 piece (1/8 of 9" dia)" reads "1 piece". The weight is beside it. Keep a bracket that says "of".
- **C6. The win line is once a tab session, not once a day**, and remembers one day only (`nutrition.js:1054-1062`). Harmless; the comment should say so.
- **C7. `readOwnCopy` says "Use a number above 0." for "1/2" and "1e3"**, and refuses 5000.04 though it rounds to 5,000 (`nutrition-data.js:492-493`).
- **C8. Meal shares can add to 99 or 101** (three equal meals: 33 + 33 + 33). Leave.
- **C9. Switching 100 g to "1 medium" gives 0.85, then 100.3 g** (D191, by design), and a count of 0.84 shows as "0.8 × 1 medium (99 g)" on the day (`nutrition-data.js:402`, already in main).
- **C10. New food's "copy one of yours" does not write `copiedFrom`** (`nutrition.js:1869`); only Save as my food does. A rebuild of the USDA list now writes short names, so it needs build 3, as the script will insist.

## Answers to the brief's questions

1. **Units.** Sound. Storage is still g, ml or servings; every other unit is a conversion plus the optional note. Nothing drifts when you only switch units; a re-typed rounded number moves once (100 to 100.1 g) and then holds.
2. **The copy.** Never mutates its source. Servings: yours first, the rest after, a same-named one replaced. `copiedFrom` is optional and checked (too strictly, S4). Dropping the barcode and USDA id means: a scan still opens the original, never your copy; the generic list still lists the USDA food unless the original is also in My foods; a brand result does not say "In My foods" for a copy; nothing detects duplicates by name, so two foods with the same numbers can sit side by side. The barcode index is not unique and skips `null`, so no conflict. The copy starts unused, so it ranks under the original until logged once.
3. **Old and new.** Compatible both ways; backup version and database version unchanged.
4. **Serving names.** Entries store the serving's name (`servingLabel`) and size (`per.servingSize`); foods store the last serving by index; meal items store name and size. An entry is matched to itself first, so an entry with the long name always opens on its serving. No collisions among the 480; 24 half-shortened pairs (S3); 35 shares lost (C5).
5. **Search.** Right answers are never outranked inside the generic list. They are outranked on screen by your own near-misses (S1). Words under 4 letters are never forgiven, but 4-letter words with 3-letter stems are (S2).
6. **Storage.** The win line: sessionStorage `workout-optimizer:nutrition-wins`, about 35 bytes, one day kept, never in a backup. The smart default is the existing `lastAmount` on the food record: no new key, no growth. A copy adds one food record (about 0.5 to 1 KB).
7. **verify-project.** Passes.

## Rulings on open decisions

- **Copy drops barcode and USDA id: keep.** It is the safe choice (one food a code, the original always findable) and can be changed later without touching stored data.
- **Shorten names as the list is read, never in stored records: keep.** Add display-only shortening later (S5); never a migration.
- **Typo matches after every strict match: keep, with S1 and S2.** The floor stays at 4 letters.
- **`copiedFrom` check: loosen (S4).** An information field must never cost a record.
- **sessionStorage for the win line: fine.** It must not go in IndexedDB or the backup.
- **Before merge:** S1, S2, S3, S4 (each a few lines, all in `nutrition-local.js` and `nutrition-data.js`) and S6. S5 and S7 are follow-ups.

## Decisions worth the owner's attention

1. **Save as my food copies the name and your amount, not new numbers.** The calories and macros are the database's; to change them you edit the copy in My foods afterwards.
2. **A scan still opens the database's version of a product, not your copy.** Your copy is found by search. The alternative (the code moves to your copy) is possible later.
3. **Your copy and the original both stay.** After copying a banana you can have "Bananas, raw" (USDA, 118 g) and yours (100 g) in the same list.
4. **Foods you already logged keep their long serving names** until display shortening is added (S5). Only foods picked fresh from the list read "1 medium".
5. **The forgiving search can put a wrong food of yours first** ("milk" finding your "Mild salsa") until S1 is in.
6. **Some short names say less than before**: "1 piece" of pie no longer says an eighth of a 9-inch pie, and 24 foods have one bare name beside a sized one (S3, C5).
