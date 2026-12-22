# Food log basics

The tab, the page's title and heading, and Home's card say **Nutrition** since 2026-12-04 (D2, D79; it was Food); file names, storage keys and the IndexedDB name did not change, nor did the code's `food` names.
Ordinary uses of the word food stay ("Add food", "My foods", "food entries").

`nutrition.html` (`nutrition.css`, `nutrition.js`) is the food log: the day screen with four meal slots, the add sheet (your foods and saved meals, Scan, Quick add, Meals, New food), My foods and Meals in the page menu.
Opened on today, the day screen paints from the copy of today's numbers ("Food numbers at once" in `docs/home.md`).
Its data is in IndexedDB (`workout-optimizer-nutrition`) through `nutrition-storage.js`; the arithmetic and every check are pure functions in `nutrition-data.js` (`node tools/test-nutrition.cjs`).
Entries keep their own rounded numbers and a copy of the food's (D8), so editing or deleting a food or a meal never changes a past day's numbers or names (an entry logged from a meal keeps the meal's name, `mealName`).
A saved meal logs each item as its own entry, together under the meal's name with one Remove meal; an empty slot offers Copy yesterday when the day before had something there.
Deletes and Undo are each one transaction, with tombstones for foods, meals and entries.
Every name is set with `textContent`.
**Save as my food** (2026-12-09): a database food (USDA or a brand) can be saved as your own copy with your numbers, and editing one in My foods makes it yours; the copy is `source: 'own'` with an optional `copiedFrom: { source, id }`, which is information only: a value this version cannot read is dropped at a restore and never costs the food (an older copy ignores it).
The search forgives one typo in a word of 4 letters or more, with the same first letter, always ranked after matches without one; USDA serving names are shortened as the list is read ("1 medium"), and names already saved are never rewritten.
The food that takes the day's protein to its target adds "Protein target reached" to its message, once a day (`workout-optimizer:nutrition-wins`, sessionStorage).
Main's `nutrition-data.js` at `c262570` is frozen in `tools/fixtures/old-app/` and tested against every new record.
Browser check `n-food-edit.cjs`.
Spec: the Nutrition notes in `10-Projects/workout-app/specs/nutrition/` in the vault.
