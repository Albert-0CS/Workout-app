# Calorie and macro targets, diet styles

**Targets (step 2c, built 2026-12-03; reviewed and changed the same day, at the owner's direction on body fat and ages).**
Set your targets (under the day's totals when today has none, and in the page menu as Set / Change targets) opens a setup (one question a screen since 2026-12-19): sex used by the formula (Male, Female, Prefer not to say), birth year, height (cm with kg, ft + in with lb), current weight (from the latest weigh-in in `workoutStorage.readBodyweight`, in the app's unit `workoutStorage.readUnit`), an optional body fat % (3 to 60, saved in `settings.profile`), activity (five levels, none preselected), goal and pace.
No height-and-weight index is used anywhere: with body fat, resting energy comes from lean mass (Katch-McArdle), protein per kg of lean mass and a fat floor of 0.75 g per kg of lean mass; without, Mifflin-St Jeor, protein per kg of body weight and a fat floor of 0.6 g per kg of body weight; in both, protein is held at 35 % of the calories.
A lean mass under 20 kg or a result over 10,000 kcal is refused as a typing error, and the result and About echo the body fat back.
Calculated targets need a birth-year count of 15 (certainly 14); younger types their own.
Under 18 (a count under 19) gets exactly the adult maths and one sentence above the numbers, nothing else.
With body fat under 8 % (male), 16 % (female) or 12 % (prefer not to say) Lose is struck through (the pick and pace come back when the number is no longer under the line) and Work it out refuses it.
The standing not-medical-advice note does not list under 18, so the one sentence is the only one.
Every judgment number is in `targetSettings` in `nutrition-data.js`; the provisional ones are marked.
The result shows the not-medical-advice note first, the real pace (following your own number once edited), and each number with its reason;
every number can be changed (calories change carbs, a macro changes calories, applied when you leave the field, with the carbs-below-0 rule), and **Save holds for one tap** when that rule changed a number during the tap or less than about half a second before it (or the caution appeared then), naming the floor when the number is under it, with no pointer event needed.
The caution, the carbs-below-0 line and the hold message are live regions in the sticky Save row above the button, which keeps its height in the sheet's scroll padding.
Save writes a `targets` record from today ("From today" on every targets view) and your answers to `settings.profile` in one transaction; earlier days keep the targets they had.
About your targets holds the note, today's targets and their reasons from the record's own `worked` values and a "How they are worked out" true to the record (the under-18 sentence there follows the stored birth year), Change targets and Turn targets off (an `off` record from today, with Undo).
The arithmetic is pure (`calculateTargets`, `editTargets`, `readSetup`, `readTargetNumbers`, `targetReasons`, `resultLines`, `aboutLines`, `checkTarget`, `recheck`), and every worked example of the Targets note is a unit test.
`nutritionStorage.targetFor` checks the record (including the types in `inputs` and `worked`): a bad one is no target for its days and is counted (on Home too); the file check is the same function.
A 0 g macro target is a target.
A **training-day chip** under the date says the plan and what happened ("Training day: Full Body, done", "Rest day, trained: Arms extra", "Trained today: Push" on your own schedule), read through `workoutProgram.calendar` with `workoutStorage.readProgram` / `readWorkouts`.
A **re-check card** offers Work it out again when your weight trend and your latest weigh-in (2d; once that weigh-in is dated after the targets' start day) are both more than 2 kg (4.4 lb) from their weight on the same side, or when Lose is in force and your body fat (the newer of your latest logged reading and the one saved with your answers) is under the Lose line;
it has Not now (`settings.recheckNotNow`, never in a backup) and never changes targets by itself.
`nutrition.html` loads `program.js` and `workout-storage.js` for these reads, and (2d) for the Progress view's weigh-ins, which it saves and deletes only through `workoutStorage.saveBodyweight` / `removeBodyweight`; nothing else on the Nutrition tab touches `localStorage`.
Home's card keeps four-digit macro lines on one line in smaller text, so it keeps one height.

**Diet styles (built 2026-12-03, at the owner's direction; spec: `Nutrition - Diet Styles.md`, DS1 to DS19, review `planning/DIET_STYLES_DESIGN_REVIEW.md`).**
Six styles split the same calories differently: Balanced (today's rule, `calculateTargets` to the gram), Higher protein (2.4 / 2.2 g per kg of body weight, or 3.0 / 2.75 g per kg of lean mass with body fat, at most 35 % of calories, never under base), Higher carb (fat a fifth), Lower carb (carbs a quarter, at most 150 g, fat the rest), Keto (carbs at most 50 g or 10 %, fat the rest, base protein kept) and Custom (whole percents adding to 100, protein and fat rounded down, fat floor kept).
Base protein, the fat floor and the 35 % cap are the committed targets code's.
A style never changes calories.
A fat remainder under its floor lowers carbs first, protein last.
Pure functions in `nutrition-data.js` (`dietStyles`, `styleBase`, `splitMacros`, `fatRest`, `checkSplit`, `readSplit`, `splitOf`, `styledCalc`, `styleLines`, `styleCaution`, `editStyled`, `overLimitText`, `styleRecord`, `restyle`, `styleAbout`, `styleOf`), every number in `targetSettings.styles`.
The result has a **Diet style** row between Calories and the macro numbers; it opens a sheet listing the six with their grams for the calories shown ("Same as Balanced at your calories." where they match) and the Mediterranean sentence at its foot; Custom opens on your current split with the grams under each field and refuses a total that is not 100.
Picking a style works the split out again from the calories in the field, and the result then opens with the Diet style row at the top of the sheet and focus on its button, so the style's line and its one-sentence caution are in sight above Save at every phone size (a browser check holds it at 320 x 568 to 390 x 844, with the keyboard too).
The style's line describes the split shown and goes once you change a number by hand; each number's reason follows the style (no low-carbs note for Lower carb or Keto).
Custom's caution comes from the typed percents, or from the grams when the fat floor or the carbs-below-0 rule changed the split; a Custom split over 35 % protein takes Higher protein's sentence when no carbs sentence applies.
The style list and Custom keep the result's "Not saved yet" guard.
Hand edits keep the style name ("Edited by you"): calories move carbs, or for Lower carb and Keto set carbs to the smaller of the field's carbs and the style's limit for the new calories with fat the rest (carbs never rise, and the app's own split is never over its limit); carbs you type over the limit say so in the Save row and block nothing; the Save hold is unchanged.
About your targets names the style, its line, caution and (Keto, Lower carb) how carbs are counted, and has **Change diet style** (the same sheet, then old and new numbers side by side, with the under-18 sentence once when it applies, then a new record from today, its day fixed at Save, with the same calories; an unedited record stays unedited).
Typed targets have no style and are offered Custom only.
Storage: `style` and `split` at the top level of the targets record, `worked.applied` a comma-joined string (an array fails `checkTarget`), nothing in `settings.profile`; a record with `inputs` and no `style` reads as Balanced; an unknown style id is kept and shown with no name; the next setup starts on today's record's style.
The day screen shows the style name in plain small text beside "of 2,370 kcal"; on Keto and Lower carb carbs read "32 / 50 g limit" there and on Home (one `daySummary`; Home's card keeps its height, no style name on Home).
Under 18 sees the same styles, numbers and cautions plus the one sentence.
Tests: `tools/test-nutrition.cjs` (every worked example, recomputed 2026-12-03, and the 13 risks).
