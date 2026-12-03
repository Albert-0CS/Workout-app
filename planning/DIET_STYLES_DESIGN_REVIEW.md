Diet styles design review, 2026-12-03, by the Fable reviewer

Reviewed: `Nutrition - Diet Styles.md` (the design), `Nutrition - Diet Styles Sources.md`, `Nutrition - Diet Styles Decisions.md`, against `Nutrition - Targets.md`, `Nutrition - Decisions.md`, `Nutrition - Day Log.md`, `Nutrition - Data and Storage.md`, `AGENTS.md` and the targets code as it stands in `nutrition-data.js` (read only). Every number below was recomputed with a script that calls the app's own `calculateTargets` and `fitMacros`, then swept over 233,490 combinations of sex, age 14 to 90, 120 to 230 cm, 30 to 300 kg, body fat blank and 3 to 60 %, five activity levels and six goal and pace settings. Nothing in the repo or the vault was changed except this file.

Short version: the list is right and the research is honest about what it read. Seven things must change before building: (1) the rules were written per kg of body weight and are wrong or ambiguous once body fat is given; (2) Keto's 30 % protein cap goes; (3) the Custom rule breaks at 0 % carbs; (4) the fat-floor collision lowers the wrong macro and is not as rare as the note says; (5) the storage shape as designed fails today's file check; (6) reference person B and the low-calorie table have wrong numbers; (7) for a typical person losing weight at a desk job, Higher protein and Higher carb give exactly Balanced's numbers, so the picker has to show grams and say so.

## 1. Errors to correct in the notes before building

Line numbers are the line in the note file.

### Nutrition - Diet Styles.md

| Line | What is wrong | Correct content |
| --- | --- | --- |
| 10, 17 | "keeps the protein ... unless a source says otherwise", "Only Keto has such a cap (30 % of calories)". | Base protein is kept in every style, Keto included (ruling DS4 below). |
| 17 | Base protein is stated only per kg of body weight, and without the 35 % cap the Targets rule now has. | Base protein `P0`: with body fat, `round(2.5 × lean kg)` losing, `round(2.0 × lean kg)` otherwise, no cap. Without, `min(round(2.0 × kg), floor(0.35 × kcal ÷ 4))` losing, 1.6 otherwise. |
| 18, 39 | The fat floor is "0.6 g per kg of the protein weight" and `floorF = 0.6 × kg` with `kg` "the weight protein is worked out from". With body fat given that reads as lean mass. | The fat floor is `round(0.6 × body weight kg)` in both forms. That is what the code does (`fatFloorPerKg × weightKg`). Example 7: 51 g (0.6 × 85), not 45 g (0.6 × 74.8). |
| 31 | Higher carb picker line says "Good for hard or long training." The style cannot deliver that for most people: A gets 303 g, 3.6 g per kg, and B 3.8 g per kg, both in ACSM's light band (3 to 5); moderate training is 5 to 7. | "Fat at a fifth of calories, the lowest advised for long. The rest carbs." Keep the g per kg line on the result and add the comparison: "ACSM suggests 5 to 7 g per kg for about an hour of training a day." |
| 33, 47, 59 | Keto: "protein up to 30 %", `P = min(P0, floor(0.30 × kcal ÷ 4))`, and "the 30 % cap is the sources' upper bound". Dyńka's 6 to 30 % describes the variants studied; it is not advice to cap. The ISSN ketogenic position stand (2024, not found by the research) says high protein was avoided by tradition, that activity may permit more, reports ketosis at 2.2 g per kg, and puts the lean tissue lost on keto down to calorie and protein differences. | Keto: `P = P0`. Picker line: "Carbs at most 50 g. Protein for your goal, the rest fat." |
| 36 | "Six rows fit one phone screen as radio rows with one line each." With the grams line each row needs (see 5), that is unproven. | The sheet scrolls; test at 375 by 667. |
| 44, 56 | Higher protein is `round(m × kg)` with m = 2.4 or 2.2. With body fat given and `kg` read as the protein weight (lean mass), 2.4 × 74.8 = 180 g is below the base 187 g (2.5 × 74.8), so Higher protein would equal Balanced for everyone who enters body fat and is losing. | With body fat: 3.0 g per kg of lean mass losing, 2.75 otherwise. Without: 2.4 and 2.2 per kg of body weight. The two agree at 20 % body fat (2.4 ÷ 0.8 = 3.0; 2.2 ÷ 0.8 = 2.75), the same calibration as the Targets rule (2.0 ÷ 0.8 = 2.5). 3.0 is inside the ISSN's 2.3 to 3.1 g per kg of fat-free mass. |
| 48 | Custom: `P = round(p × kcal ÷ 400)`, `F = max(round(f × kcal ÷ 900), floorF)`. With carbs at 0 %, rounding P or F up overshoots the calories by up to 6 kcal, carbs come out below 0, and the carbs-below-0 rule drops fat to its floor. Custom 0/40/60 at 1,990 kcal, 85 kg gives **199 P / 183 C / 51 F**: 183 g of carbs for a 0 % split. Same at 2,380 kcal (238 / 242 / 51), and in 177,538 of the sweep's zero-carb Custom cases. | Round both down: `P = floor(p × kcal ÷ 400)`, `F = max(floor(f × kcal ÷ 900), floorF)`, carbs the remainder. 0/40/60 at 1,990 gives 199 / 1 / 132 (1,988 kcal). No case in the sweep overshoots. |
| 50 to 53 | (a) "Fat is the remainder and would be below `floorF`": protein is lowered and the style's carbs stay. That gives up muscle-protecting protein to keep carbs. (b) "This only happens with typed calories far below the app's floor." False once body fat is given: female, 45, 165 cm, 100 kg, 42 % body fat, mostly sitting, lose 1 %, a worked-out 1,460 kcal: Lower carb's fat remainder is 57 g, under the 60 g floor, and the note's rule cuts protein from 145 to 139. It happened in 3,731 worked-out cases in the sweep. | Fat is set to its floor, **carbs go down first**, and protein only if carbs reach 0 (the same order as the carbs-below-0 rule: fat floor, carbs, then protein). The same person gets 145 / 85 / 60, which is Balanced's split there, and the result says so. |
| 53 | `applied` codes `proteinCap`, `proteinHeldAtBase`, `carbsCap`, `fatFloor`, `proteinLowered`. | `proteinAtBase`, `proteinCap` (Higher protein held at 35 %), `fatFloor`, `carbsLowered`, `proteinLowered`, `fatLowered`, `sameAsBalanced`. `carbsCap` is dropped (the style's own line already says 50 g). |
| 56 | "2.2 holding or gaining ... inside Aragon's 1.2 to 1.6 g per kg or more" is thin support. | 2.2 is above the everyday top of ACSM (2.0) and the ISSN protein stand (2.0); the ISSN ketogenic stand quotes the society's range for active adults as 1.4 to 2.2 g per kg, and the protein stand's conclusion says concerns about such intakes are unfounded in healthy, exercising people. |
| 62 | Reference person B: "female, 45 ... **1,880 kcal** (assumed as given; Targets example 2 has the same person at 40 and also gets 1,880)". At 45 it is not 1,880: BMR 700 + 1,031.25 - 225 - 161 = 1,345.25, TDEE 1,849.72, **1,850 kcal**. Also "neither triggers the Targets rule's reference weight": there is no reference weight any more. | Make B age 40 (Targets example 2, 1,880 kcal), so the B column holds as written, or keep 45 with the 1,850 column in the table below. Replace the assumption with "neither reaches the 35 % protein cap (207 g for A, 164 g for B)". |
| 64 to 71, 79, 85 | Custom 40/30/30 cells use nearest rounding. | With the rounding-down rule: A **177 / 237 / 79** (P floor(177.75), F floor(79.0), C floor(951 ÷ 4); uses 2,367). B at 1,880: **141 / 189 / 62** (uses 1,878). |
| 87 to 95 | The low-calorie table uses P0 = 120. The Targets note now holds protein at 35 % without body fat: P0 = **105**, and Balanced is 105 / 114 / 36. | Table below. The Higher protein row's reason becomes: 144 g is over the 35 % cap (105 g), which is what Balanced already sets. |
| 97 | Collision test 9 assumes P0 = 200 at 800 kcal and no body fat. P0 there is min(200, floor(70)) = 70. The arithmetic of the note's rule is right (45 g), but the rule changes. | 800 kcal, 100 kg, Lose, no body fat, Keto: C = min(50, 20) = 20; fat remainder floor(440 ÷ 9) = 48, under 60; F = 60; carbs floor((800 - 280 - 540) ÷ 4) is below 0, so C = 0 and P = floor(260 ÷ 4) = **65**. Result 65 / 0 / 60, with "Carbs and protein were lowered to fit your calories." Add the worked-out collision above as a second test. |
| 102 | The style row sits among the questions, and `settings.profile` gains `style` and `split`. | Ruling DS14 and DS16 below: the row sits on the result, and the next setup starts from today's targets record, as goal and pace already do (D48). |
| 112 | Label "32 of 50 g limit", Keto only. The app's macro lines read "32 / 50 g". The Decisions note (DS17) calls Lower carb's carbs a limit too. | Visible: "32 / 50 g limit". Text equivalent: "Carbs 32 of 50 gram limit, 18 left". For Keto and Lower carb. |
| 114 | "Home: ... The numbers on Home already follow the style." True, and so will the word: Home prints `daySummary`'s `unit` text as is (`home-nutrition.js` line 53). | Home shows "32 / 50 g limit" too. The card's width must be checked (risk 9). |
| 119 to 128 | Storage. `worked: { ..., applied: ['carbsCap'] }` **fails today's file check**: `checkTarget` requires every value inside `worked` to be a string, number, boolean or null (`plainValues`), so an array makes the record no target for its days, on read and on restore. Run against the code: array `false`, string `true`. And a `split` object inside `settings.profile` fails the same check on restore: the whole profile is dropped and counted as unreadable. "Backup and restore carry both through unchanged" is not true. | `worked.applied` is a comma-joined string (`'fatFloor,sameAsBalanced'`, at most 200 characters). Top-level `style` and `split` on the record are fine (unknown top-level keys pass today's check). Nothing is added to `settings.profile`. |
| 131 | "Carbs here are total carbs, fibre included." True for US labels. From memory, not verified today: EU and UK labels, and so much of Open Food Facts, give carbohydrate without fibre. | "Carbs are counted as food labels give them; on US labels that includes fibre. Many keto plans count net carbs (carbs minus fibre), so this limit can be a little stricter than theirs." Check the label rule before the net-carbs step, or it will subtract fibre twice for EU foods. |
| 141 | Higher protein caution sourced as "National Kidney Foundation (search summary)". | The page was read today and supports the line (see 4). |
| 144 | Keto caution leaves out breastfeeding, which Dyńka treats with the same care as pregnancy. | "Check with your doctor first if you take medicine for diabetes or blood pressure, are pregnant or breastfeeding, or have kidney or liver disease." |
| 145 | Custom's only caution is fat under 20 %. A Custom split with carbs at 10 % or less is a ketogenic diet with no caution. | Custom shows Keto's caution when its carbs are 10 % or less, Lower carb's when 25 % or less, else the fat line when fat is under 20 %. One line at most, in that order. |
| 147 | The protein line "in practice Keto at low calories, or Custom". | With Keto's cap gone only Custom can give less protein than Balanced. Show it for any goal: "This gives less protein than the 170 g Balanced sets." |
| 150 to 161 | Build notes miss: the per-number reasons (`targetReasons` says "A quarter of your calories." for fat and "The rest of your calories." for carbs, wrong outside Balanced); the low-carbs note ("This split is low in carbs. You may want to lower the protein."), which must not show for Lower carb and Keto; the limit label in `daySummary`; `node tools/stamp-offline.cjs`; the test counts in `AGENTS.md` and `CLAUDE.md`. "No shared file is touched" overlooks that `daySummary` words Home's card. | Add them. Estimate in section 5. |

Reference numbers, recomputed. A is confirmed as written in every cell and every "uses" total (2,370; 2,370; 2,369; 2,370; 2,365), 3.6 g per kg included. B is confirmed at 1,880 kcal (age 40) and wrong at age 45:

| Style | A, 2,370 kcal | B at age 40, 1,880 kcal | B at age 45, 1,850 kcal |
| --- | --- | --- | --- |
| Balanced | 170 / 274 / 66 | 112 / 241 / 52 | 112 / 235 / 51 (uses 1,847) |
| Higher protein | 204 / 240 / 66 | 154 / 199 / 52 | 154 / 193 / 51 (1,847; cap 161) |
| Higher carb | 170 / 303 / 53 | 112 / 263 / 42 | 112 / 256 / 42 (1,850; fat at its floor, 20 % is 41) |
| Lower carb | 170 / 148 / 122 | 112 / 117 / 107 | 112 / 115 / 104 (1,844) |
| Keto | 170 / 50 / 165 | 112 / 47 / 138 | 112 / 46 / 135 (1,847) |
| Custom 40/30/30 (rounded down) | 177 / 237 / 79 | 141 / 189 / 62 | 138 / 187 / 61 (1,849) |

Low calories (Targets example 3: female, 55, 155 cm, 60 kg, sitting, lose 1 %, 1,200 kcal, P0 105, fat floor 36):

| Style | P / C / F | Line |
| --- | --- | --- |
| Balanced | 105 / 114 / 36 | protein held at 35 %, fat at its floor (as the Targets note) |
| Higher protein | 105 / 114 / 36 | same as Balanced: protein is already at the most this app sets |
| Higher carb | 105 / 114 / 36 | same as Balanced: fat is already at its lowest (20 % would be 27 g) |
| Lower carb | 105 / 75 / 53 | uses 1,197 |
| Keto | 105 / 30 / 73 | uses 1,197; the note's rule gave 90 / 30 / 80 |

### Nutrition - Diet Styles Decisions.md

| Line | What is wrong | Correct content |
| --- | --- | --- |
| 18 (DS4), 38 (Q1) | The Keto cap, and "At 1,200 kcal while losing, the cap gives 90 g instead of 120 g". Base protein there is 105 g now. | DS4 as ruled below. |
| 19 (DS5) | Body-weight figures only. | Add the lean-mass figures 3.0 and 2.75. |
| 23 (DS9), 44 (Q7) | "Its numbers would be keto with carbs at about 20 g, which Custom can set" and "a preset of Custom (carbs 20 g ...)". Custom takes whole percents; it cannot set 20 g, and a 0 % carbs split broke the note's own Custom rule. | Carnivore is not reachable through Custom. Hand editing Keto's carbs to 20 g is (the style name stays, with "edited by you"). |
| 26 (DS12) | "A fat remainder under its floor lowers protein." | Lowers carbs first, then protein. |
| 28 (DS14), 30 (DS16) | Placement and profile storage. | As ruled below. |
| 39 (Q2) | "50 g of total carbs is close to 20 to 40 g of net carbs for most food" has no source. | Drop the sentence or mark it an estimate. 50 g a day is the ISSN ketogenic stand's own guideline, which is reason enough. |
| 43 (Q6) | NKF is listed as a search summary. | Read today. StatPearls is still a summary only. |

### Nutrition - Diet Styles Sources.md

| Line | What is wrong | Correct content |
| --- | --- | --- |
| 21 | "Whether it proposes changes was not checked" (the 2024 National Academies letter report). | It publishes no new ranges. Its first recommendation is to **remove the AMDR** from the values future macronutrient reviews consider, because the evidence under the ranges is limited (seen in search summaries of the report's pages; the pages refused reading). The AMDR is still the published range, but the note should not lean on it alone: ACSM carries the 20 % fat line, and the 35 % protein cap stays marked provisional. |
| 39 | "Not reached: any statement on kidney safety." | Reached today (characters 100,000 to 200,000): people in renal failure benefit from protein-restricted diets; a 1.4 to 2.0 g per kg minimum; "Concerns that protein intake within this range is unhealthy are unfounded in healthy, exercising individuals." The last 68,000 characters remain unread. |
| 53 | "Keto's 30 % protein cap is consistent with its 'moderate' protein." | Removed with the cap. |
| 79 | "A search summary also said the 2025 survey put high protein at 23 %; that report was not opened." | Opened today: 57 % followed a pattern; high protein 23, mindful eating 19, calorie counting 15, intermittent fasting 15, clean eating 13, Mediterranean style 8, gluten free 7, low carb 7, intuitive eating 5, flexitarian 5, ketogenic or high fat 5, vegetarian 3, plant-based 3, DASH 2, paleo 2, vegan 1. Carnivore is still not listed. Fielded 13 to 27 March 2025, 3,000 adults. |
| 85 | NKF "search summary". | Read: "For people with kidney disease who are not on dialysis, a diet lower in protein is recommended"; more is needed on dialysis; no g per kg figure on the page. |
| 93 | "An ISSN position stand on ketogenic diets was not found or checked." | It exists: Leaf A, et al. International Society of Sports Nutrition position stand: ketogenic diets. J Int Soc Sports Nutr 2024;21(1):2368167, https://pmc.ncbi.nlm.nih.gov/articles/PMC11212571/. Add it as a read source (what it says is in section 4). |
| 94 | The 130 g carbohydrate RDA "from memory, unverified". | Verified on Health Canada's Dietary Reference Intakes table: 130 g a day for adults, 175 g in pregnancy. |
| 91 | EFSA and WHO "from memory". | Search summaries agree: EFSA fat 20 to 35 % and carbohydrate 45 to 60 % of energy; WHO (2023) total fat 30 % of energy or less. Still not read in full, still not used in a rule. |

Note conventions: all three notes pass. H1 with " · ", an `Up:` line, only `abstract` and `important` callouts, no em or en dashes, ISO dates, second person, `## Notes` last, and your two quoted sentences are exact; the rest of your directions are paraphrased without quotation marks.

## 2. Rulings

Unchanged: DS2, DS3, DS7, DS8, DS9, DS17, DS18 are confirmed as written.

| # | Ruling | Reason in one line |
| --- | --- | --- |
| DS1 | **Confirmed**: Balanced, Higher protein, Higher carb, Lower carb, Keto, Custom, in that order. Condition: every row shows its grams, and a row that equals Balanced says so (see DS14). | It matches what people follow (high protein first in 2024 and 2025) and what the sources define; five distinct rules and one free one is short enough. |
| DS4 | **Overturned in part.** Base protein is kept in every style, Keto included. No 30 % cap. Higher protein raises it to at most 35 % of calories and never goes below base. | The ISSN ketogenic stand ties lean tissue loss on keto to protein and calories and reports ketosis at 2.2 g per kg; the cap bit in 17 % of the sweep, mostly people who gave body fat. |
| DS5 | **Changed.** Higher protein: 2.4 (losing) and 2.2 (otherwise) g per kg of body weight when body fat is blank; **3.0 and 2.75 g per kg of lean mass** when it is given. | As written it did nothing for anyone who entered body fat. |
| DS6 | **Confirmed**, wording changed: no "good for hard or long training" claim. Low fat stays merged. | With protein fixed, low fat and higher carb are the same numbers; the style reaches only ACSM's light band for most people who are losing. |
| DS10 | **Changed.** Custom rounds protein and fat **down**; the fat floor still applies; one caution at most, chosen by the split (carbs 10 % or less, carbs 25 % or less, fat under 20 %). | Nearest rounding breaks at 0 % carbs. |
| DS11 | **Confirmed**, plus one sentence at the foot of the sheet: "Mediterranean, vegetarian and vegan eating are about which foods you choose, so any style here works with them." | Mediterranean (8 % in 2025, above low carb and keto) is the one people will look for; it is a food pattern with no agreed macro split, so a macro row with its name would mislead. |
| DS12 | **Changed.** Remainder macro as written (carbs for Balanced, Higher protein, Higher carb, Custom; fat for Lower carb and Keto), rounded down. A fat remainder under its floor: fat is the floor, **carbs go down first, protein last**. | Protein first is the design's own principle, and this is the order the carbs-below-0 rule already uses. |
| DS13 | **Confirmed**, with the edit rule spelled out in section 3. | |
| DS14 | **Changed.** The **Diet style** row sits on the result, above the three macro numbers, not among the questions; the same sheet opens from About your targets. Every row shows its grams for your calories; a row whose grams equal Balanced's reads "Same as Balanced at your calories." `readSetup` is not touched. | Calories are known there, and for a typical person losing weight three of the five rule rows are identical (see section 5, risk 1), which looks broken unless the sheet says so. |
| DS15 | **Changed.** Day screen shows the style name; Home shows no name. Carbs read "32 / 50 g limit" for Keto **and Lower carb**, on the day screen and on Home (one `daySummary`). | DS17 already calls both limits; Home prints the shared wording. |
| DS16 | **Changed.** `style` and `split` at the top level of the targets record; `worked.applied` a comma-joined **string**; **nothing added to `settings.profile`**: the next setup starts on today's targets record's `style` and `split`, as it does for goal and pace. No style with `inputs` reads as Balanced; typed targets have none; an unknown style id never makes a record bad. | The array and the profile object fail today's file check; reading the style from the record needs no second copy. |
| DS19 | **Changed.** Cautions as in section 3: Keto's adds breastfeeding; Custom takes Keto's or Lower carb's by its carbs share; the protein line is Custom only. Balanced and Higher carb have none. | Sources as verified in section 4. |

Open questions:

| # | Answer |
| --- | --- |
| Q1 | **No cap.** Keto keeps full base protein. At 1,200 kcal that is 105 / 30 / 73 instead of 90 / 30 / 80. Keto's fat then falls under 60 % of calories for some people (13 % of the sweep, lowest 47 % for a lean 100 kg man at a hard deficit); the app does not promise ketosis and the carb limit is what defines the style. |
| Q2 | **50 g**, as `min(50, 10 % of calories)`. It is the ISSN guideline and Aragon's figure. Revisit only with net carbs. |
| Q3 | **No.** The caution is on the result before Save. |
| Q4 | **No quick starts.** Custom opens on your current split: protein and fat percent rounded to the nearest whole number, carbs 100 minus both. |
| Q5 | **No.** One target a day. |
| Q6 | **Yes.** The NKF page was read today and says what the line needs. StatPearls stays a summary; Dyńka (read) carries the diabetes line by itself. |
| Q7 | **Not as a Custom preset** (Custom cannot hold 20 g). If you ask for it by name: a seventh row using Keto's rule with `min(20 g, 5 %)` carbs, Keto's caution, and the honest line that no nutrition body defines it. Not in the first version. |

On the list itself (question 2 of the brief):
- **Dropping Carnivore is right.** You named it first and then released the exact list. No source gives it a macro definition; the one large study did not measure macros and its authors expect it to look like other very-low-carbohydrate diets; it is absent from both IFIC surveys; and as a macro rule it is Keto with 30 g fewer carbs, so it would be a duplicate row carrying a name no nutrition body stands behind.
- **Leaving Mediterranean and plant-based off is right** under "these options will change the macros". Both are defined by foods. The one sentence in DS11 tells the people who follow them where they stand.
- **Balanced and Higher carb are close**: 5 % of calories at most (29 g of carbs and 13 g of fat for A), and identical whenever calories are at or under 21.6 kcal per kg, because fat is already at its floor. It stays because you named it, ACSM backs the direction, and it costs nothing, but only with the "Same as Balanced" handling.
- **Lower carb and Keto are distinct**: about 100 g of carbs apart for A, 45 g at 1,200 kcal. They meet only in collisions at very high body fat (722 sweep cases).

## 3. The final rules

All in `nutrition-data.js`, pure, every number in `targetSettings`. A style never changes calories.

```
Inputs: kcal (the final target), goal, weightKg, leanKg (null when body fat is blank)

cap35  = floor(0.35 × kcal ÷ 4)
P0     = leanKg !== null ? round(L[goal] × leanKg)                     L: lose 2.5, hold 2.0, gain 2.0
                         : min(round(B[goal] × weightKg), cap35)       B: lose 2.0, hold 1.6, gain 1.6
floorF = round(0.6 × weightKg)                                         body weight in both forms
fatShare(s) = max(round(s × kcal ÷ 9), floorF)

carbsRest(P, F): today's fitMacros({ kcal, protein: P, fat: F, fatFloor: 0.6 × weightKg }), unchanged
                 (C = floor((kcal - 4P - 9F) ÷ 4); below 0: fat to its floor, then protein lowered)

fatRest(P, C):   F = floor((kcal - 4P - 4C) ÷ 9)
                 if F >= floorF: done
                 F = min(floorF, floor(kcal ÷ 9))
                 C2 = floor((kcal - 4P - 9F) ÷ 4)
                 if C2 >= 0: C = C2                                    [carbsLowered]
                 else: C = 0, P = max(0, floor((kcal - 9F) ÷ 4))       [carbsLowered, proteinLowered]
```

| Style | Protein | Second macro | Remainder |
| --- | --- | --- | --- |
| `balanced` | P0 | F = fatShare(0.25) | carbsRest |
| `higherProtein` | max(P0, min(want, cap35)); want = round(3.0 × leanKg) losing or round(2.75 × leanKg) otherwise when body fat is given; round(2.4 × weightKg) or round(2.2 × weightKg) when blank | F = fatShare(0.25) | carbsRest |
| `higherCarb` | P0 | F = fatShare(0.20) | carbsRest |
| `lowerCarb` | P0 | C = min(150, floor(0.25 × kcal ÷ 4)) | fatRest |
| `keto` | P0 | C = min(50, floor(0.10 × kcal ÷ 4)) | fatRest |
| `custom` (whole percents c, p, f, each 0 to 100, adding to 100) | floor(p × kcal ÷ 400) | F = max(floor(f × kcal ÷ 900), floorF) | carbsRest |

- Balanced is today's rule to the gram: the sweep found no case where it differs from `calculateTargets`.
- `applied` (a comma-joined string in `worked.applied`): `proteinAtBase` (Higher protein gives no more than base), `proteinCap` (Higher protein held at 35 %), `fatFloor` (fat set by the floor, not the style's share), `carbsLowered`, `proteinLowered`, `fatLowered`, `sameAsBalanced` (the three grams equal Balanced's).
- Typed targets (`inputs: null`): only Custom is offered; `floorF` is 0 and `P0` is unknown, so no protein line.
- **Hand edits.** Editing calories: carbs-remainder styles as today (`fitMacros` with the fields' protein and fat). Lower carb and Keto: `fatRest` with the fields' protein and carbs, so fat moves and carbs never rise. Editing a macro changes calories, as today. Save still holds one tap when a linked edit changed a number. The style name stays with "edited by you". If the saved carbs are above the style's own limit for the saved calories, one line: "Carbs are above Keto's 50 g limit."
- **Changing style** (the row on the result, or About your targets): the split is worked out again from the calories shown (or the record's `kcal`) and the record's `inputs` (weight, body fat, goal) with today's constants, and replaces the three macro numbers. From About it saves a new record from today, old and new numbers side by side first.
- **Reasons under each number** follow the style: protein "3.0 g per kg of lean mass, for losing." or "Held at 35 % of your calories (2.4 g per kg of body weight would be 204 g)."; fat "A fifth of your calories." or "The rest of your calories."; carbs "At most 50 g, or a tenth of your calories." The low-carbs note is not shown for Lower carb or Keto.
- **Result lines**, two at most: (1) what the style did, ending "Same as Balanced at your calories." when `sameAsBalanced`, or naming what was lowered; (2) the caution.

Cautions, the same for everyone:

| Style | Line |
| --- | --- |
| Balanced, Higher carb | none |
| Higher protein | "If you have kidney disease, check with your doctor before eating more protein." |
| Lower carb | "If you take medicine for diabetes, check with your doctor first, as your dose may need to change." |
| Keto | "Check with your doctor first if you take medicine for diabetes or blood pressure, are pregnant or breastfeeding, or have kidney or liver disease." |
| Custom | carbs 10 % or less: Keto's line; carbs 25 % or less: Lower carb's line; else fat under 20 %: "Fat under 20 % of calories for a long time makes it hard to get some vitamins and essential fats."; plus, when its protein is under Balanced's: "This gives less protein than the 170 g Balanced sets." |

Under 18: the same six styles, the same numbers, the same cautions as an adult, and the one sentence the targets result already shows, once. Nothing else. The design obeys your direction and so do these rules.

Storage:
```
{ from, v: 1, kcal, protein, carbs, fat, edited,
  style: 'keto',                                 // absent on old records
  split: { carbs: 40, protein: 30, fat: 30 },    // custom only, else null or absent
  inputs: { ... }, worked: { ..., applied: 'fatFloor,sameAsBalanced' }, createdAt }
```
`checkTarget`: `style` absent, null or a string of at most 40 characters (an unknown id is accepted and shown with no name); `split` absent, null, or three whole numbers 0 to 100 adding to 100; anything else fails the record, as a malformed `edited` does today. `settings.profile` is unchanged.

Worked examples with body fat given (Targets example 7: male, 30, 180 cm, 85 kg, 12 % body fat, moderately active, lose 0.5 %; lean 74.8 kg, **2,610 kcal**, P0 = round(187.0) = 187, fat floor 51, cap35 = 228):

| Style | P / C / F | Uses | Arithmetic |
| --- | --- | --- | --- |
| Balanced | 187 / 301 / 73 | 2,609 | the Targets note's example 7 |
| Higher protein | **224 / 264 / 73** | 2,609 | round(3.0 × 74.8 = 224.4) = 224, under the cap 228; C = floor(1,057 ÷ 4). The note's rule on lean mass gave 180, so 187: no change from Balanced |
| Higher carb | 187 / 335 / 58 | 2,610 | F = round(522 ÷ 9); 3.9 g of carbs per kg |
| Lower carb | 187 / 150 / 140 | 2,608 | C = min(150, 163); F = floor(1,262 ÷ 9) |
| Keto | 187 / 50 / 184 | 2,604 | C = min(50, 65); F = floor(1,662 ÷ 9) |
| Custom 40/30/30 | 195 / 261 / 87 | 2,607 | floor(195.75), floor(87.0), floor(1,047 ÷ 4) |

The same person on Gain 0.25 % (example 7b, 3,310 kcal, P0 150): Higher protein round(2.75 × 74.8 = 205.7) = **206 / 414 / 92** (3,308); Higher carb 150 / 511 / 74; Lower carb 150 / 150 / 234; Keto 150 / 50 / 278.
Targets example 8 (female, 100 kg, 42 %, 1,680 kcal, P0 145, cap 147): Higher protein min(round(174), 147) = **147 / 138 / 60** with `proteinCap`; Lower carb 145 / 105 / 75; Keto 145 / 42 / 103.
Collision at a worked-out target (the same woman, mostly sitting, lose 1 %, 1,460 kcal): Lower carb **145 / 85 / 60** with `carbsLowered` and `sameAsBalanced`; Keto 145 / 36 / 81 (1,453).

What the sweep showed for these rules: the macros never add up to more than the calories, never go negative, never leave more than 12 kcal unused, and fat is never under its floor (or under all the calories can hold). Protein falls below base only where it already does for Balanced today: 300 kg at 60 % body fat and 120 cm, the Targets note's known extreme. Keto's carbs are under 20 g only below 800 kcal (30 kg bodies) or in a collision.

## 4. What was verified online, and what was not

All on 2026-12-03. "Read" means the page text itself came back; long pages are read in 100,000-character parts.

| Rule or claim | Verified from | Status |
| --- | --- | --- |
| AMDR: adults fat 20 to 35, carbohydrate 45 to 65, protein 10 to 35 % of energy; ages 4 to 18: 25 to 35, 45 to 65, 10 to 30 | Health Canada, Dietary Reference Intakes tables, reference values for macronutrients (reproduces the US/Canada values). NCBI Bookshelf refused reading. | **Verified** from a second official copy. |
| Carbohydrate RDA 130 g, 175 g in pregnancy | the same Health Canada table | **Verified.** |
| 2024 National Academies letter report | search summaries of its own pages only (Akamai block) | **Not read.** Summaries say it recommends removing the AMDR from future reviews and sets no new ranges. |
| ISSN protein: 1.4 to 2.0 g per kg a day for most exercising people; 2.3 to 3.1 in a deficit; over 3.0 may help body composition | Jäger 2017, PMC5477153, characters 0 to 200,000 of 268,000 | **Verified.** Jäger does not say body weight or lean mass for 2.3 to 3.1; Aragon states it per kg of fat-free mass. |
| Protein and kidneys in healthy people | Jäger 2017, as above | **Verified**: unfounded concern in healthy, exercising people; renal failure benefits from restriction. |
| ACSM carbohydrate by load (3 to 5, 5 to 7, 6 to 10, 8 to 12 g per kg); protein 1.2 to 2.0; no chronic fat under 20 % of energy; in effect until 2019-12-31 | Thomas 2016, the PDF, text extracted locally | **Verified**, each quoted line found. |
| Low carbohydrate: up to 40 % of energy, under 200 g, 50 to 150 g non-ketogenic. Ketogenic: about 50 g or 10 %, protein 1.2 to 1.5 g per kg, fat 60 to 80 % or more. Low fat 20 to 35 % (table: 25 to 30), very low fat 10 to 20. High protein 25 % or more, or 1.2 to 1.6 g per kg or more. 2.3 to 3.1 g per kg of fat-free mass | Aragon 2017, PMC5470183, first 100,000 of 204,000 characters | **Verified.** |
| Ketogenic: under 50 g a day as a broad guideline; ketosis above 0.5 mM; higher protein traditionally avoided but activity may permit it; ketosis reported at 2.2 g per kg; may heighten lean tissue loss, likely from calorie and protein differences; adolescent studies excluded | Leaf 2024 (ISSN ketogenic position stand), PMC11212571, first 100,000 of 214,000 characters | **Verified** (new source). |
| Ketogenic: under 10 % of energy, 20 to 50 g; fat 60 to 90 %; protein 6 to 30 %. Diabetes medicine and low blood sugar; SGLT2 inhibitors and ketoacidosis; blood pressure medicine may need lowering; pregnancy only with extreme care; breastfeeding with extreme caution; advanced kidney disease and acute liver failure as contraindications; in children hypoglycaemia 6 to 28 %, ketoacidosis 2 to 4 %, kidney stones 2.5 to 4 % | Dyńka 2026, PMC12777878, characters 0 to 200,000 of 324,000 | **Verified.** The article exists as cited. |
| Kidney disease and protein | National Kidney Foundation, "CKD Diet: How much protein is the right amount?" | **Verified**, page read. |
| KDIGO 2024: 0.8 g per kg in CKD stages 3 to 5; avoid over 1.3 g per kg when at risk of progression | secondary summaries only | **Not read.** Supports the caution; not needed for its wording. |
| Clinical cut-offs: very low carbohydrate under 10 % or 20 to 50 g; low under 26 % or under 130 g | StatPearls (NBK537084, NBK499830) and Feinman 2015: search summaries only; every direct page refused | **Unverified in full**, as the research said. No rule rests on them alone. |
| SGLT2 inhibitors: low carbohydrate intake as a ketoacidosis risk | Dyńka (read); regulators (TGA, Medsafe) by search summary; the FDA pages returned 404 | Verified through Dyńka only. |
| IFIC 2024: 54 % followed a pattern; high protein 20, mindful 18, intermittent fasting 13, calorie counting 12, clean eating 11, low carb 7, gluten free 7, Mediterranean 6, flexitarian 5, intuitive 5, ketogenic or high fat 4, vegetarian 3, plant-based 3, DASH 2, vegan 2, paleo 1; no carnivore; 3,000 adults, 8 to 24 March 2024 | the report PDF, text extracted locally | **Verified**, every figure. |
| IFIC 2025 | the report PDF | **Verified** (figures in section 1). |
| Carnivore: no macro assessment; expected to resemble very-low-carbohydrate diets; LDL 172 against 126 mg/dL; adults only, self-report | Lennerz 2021, PMC8684475 | **Verified.** |
| EFSA fat 20 to 35 %, carbohydrate 45 to 60 %; WHO fat 30 % or less | search summaries | Not read; not used in a rule. |
| DASH 27 % fat, 6 % saturated, 18 % protein, 55 % carbohydrate | search summary confirms the first three, not the 55 % | Not read; only a reason for leaving DASH off. |
| Dietary Guidelines for Americans; Zone and Mediterranean definition reviews; AAP 2023 on low-carbohydrate diets in youth (news coverage only) | | Not read. |
| What active people follow | no representative survey of gym-goers found, by the research or by me | Open. IFIC (US adults) remains the best signal. |
| EU labels give carbohydrate without fibre | my memory | **Unverified.** Check before the net-carbs step. |

Numbers in the notes the sources do not support: Keto's 30 % protein cap as a limit (a described range, not advice); "good for hard or long training" for Higher carb at 3.6 to 3.8 g per kg; "50 g total is close to 20 to 40 g net"; B's 1,880 kcal at age 45. Everything else that carries a rule checks out.

## 5. Risks to carry into the build, each with a test

1. **Three rows identical for the commonest user.** Without body fat and losing, Higher protein equals Balanced at or under 22.9 kcal per kg (protein already at 35 %) and Higher carb at or under 21.6 kcal per kg (fat already at its floor). Male, 30, 180 cm, 85 kg, sitting, lose 0.5 %: 1,730 kcal, all three 151 / 166 / 51. Female, 40, 165 cm, 70 kg, lightly active, lose 0.5 %: 1,500 kcal, all three 131 / 149 / 42. In the sweep's Lose cases without body fat, 44 % and 39 %. Test: both people return `sameAsBalanced` for both styles, and the sheet row and result line read "Same as Balanced at your calories."
2. **Balanced must not move.** Test: every example and check in the Targets note under `balanced`, unchanged, plus a loop over a grid comparing `splitMacros(..., 'balanced')` with today's result.
3. **Body-fat form.** Test: the example 7, 7b and 8 rows in section 3, and the same answers with body fat blank (A's column).
4. **Fat-floor collision at a worked-out target.** Test: 100 kg, 42 %, sitting, lose 1 %: Lower carb 145 / 85 / 60, protein untouched; and the typed 800 kcal case: 65 / 0 / 60.
5. **Custom at the edges.** Test: 0/40/60 at 1,990 and 2,380 kcal keeps fat at 132 and 158 g; 0/0/100, 100/0/0 and 0/100/0 never exceed the calories; 95 % total is refused with the message; a fat share under the floor returns `fatFloor`.
6. **Invariants.** Test: a loop over a few thousand bodies and all styles asserting 4P + 4C + 9F is at most kcal and within 12 of it, nothing negative, fat at or above min(floorF, floor(kcal ÷ 9)), Keto carbs at most 50, Lower carb at most 150.
7. **Storage and backup.** Test: a styled record with `worked.applied` as a string passes `checkTarget`; the same with an array fails (so nobody reintroduces it); a record with `style: 'somethingNew'` passes and shows no name; a Custom record with a bad `split` fails; a backup with styled records restores, and restores a second time adding nothing; a record with no `style` and `inputs` reads as Balanced; a typed record has none.
8. **Old code meeting new files.** A phone still on the pre-styles code restores a styled backup: it must keep the numbers. Test: run today's `checkTarget` (before the change) on a styled record with the string form: true.
9. **The limit label on Home.** "32 / 50 g limit" is longer than "32 / 50 g" in a fixed-height card. Test by eye at 320, 360 and 375 px: the card stays 289 px (306 px under 360), nothing below moves. If it cannot fit, Home keeps the word in the text equivalent only.
10. **Edits per style.** Test: on Keto, calories down by 300 lowers fat and leaves carbs; calories far down lowers carbs before protein; a macro edit changes calories; carbs edited to 80 keeps the name, shows "edited by you" and the over-limit line; Save holds one tap when the linked edit changed a number.
11. **Wrong reasons under the numbers.** Test: `targetReasons` for each style names that style's rule; the low-carbs note is absent for Lower carb and Keto.
12. **Under 18.** Test: the same answers at 17 and 30 with body fat given return the same six splits; the result shows exactly the one sentence, once, and no other age-dependent text.
13. **Sequencing.** `calculateTargets` is being edited now for body fat. Build this only after that is committed, in two commits: the pure functions, checks and tests; then the sheet, the lines and the label. Run `node tools/stamp-offline.cjs` and update the test counts.

Estimate: about 200 lines in `nutrition-data.js`, 150 in `nutrition.js`, 30 in `nutrition.css`, 300 in tests (about 45), no edit to `home-nutrition.js`. A day and a half to two days with review, not one.

## 6. A note for the owner

- **Carnivore is not on the list.** You named it first, then said the exact ones were not required; no nutrition body defines it, and its numbers would be Keto with fewer carbs. Say the word and it becomes a seventh row (Q7).
- **Under 18.** The design does what you asked: one sentence, nothing else. You should know that I think **Keto is a real concern for a 14 to 17 year old**, and Lower carb a smaller one. The sports nutrition stand on ketogenic diets left adolescents out of its evidence; the side effects reported only in children (low blood sugar, ketoacidosis, kidney stones) come from medically supervised use; paediatric guidance (seen in news coverage only) warns about growth and disordered eating on restrictive diets; and both styles sit outside the published macro ranges for that age. This is not a design change. If you ever want one, hiding Keto under 18 is a one-line rule. The Targets note already lists "revisit what under-18 users see before any public release".
- **For many people who are losing weight, Higher protein and Higher carb will show the same numbers as Balanced**, because the targets already give the most protein and the least fat the rules allow. The picker will say so. This is honest, not a fault.
- The range all of this leans on for "35 % protein" and "20 % fat" (the AMDR) was recommended for retirement by its own publisher in 2024. The fat line is also backed by the sports nutrition position; the protein cap is the softer of the two.

## 7. Verdict

Ready to build after the corrections in sections 1 to 3 are written into the three notes, and after the body-fat targets work is committed.
