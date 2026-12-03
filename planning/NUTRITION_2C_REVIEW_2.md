Nutrition step 2c second review, 2026-12-03, by the Fable reviewer

# Nutrition step 2c (calorie and macro targets): second review and rulings

Reviewed: the uncommitted changes in `C:\Claude\Workout app` on `main`, on top of `d6d8c66` (12 files, 1,478 lines added), after the first review's fixes and the owner's two directions of 2026-12-03 (body fat in place of BMI, the age gate at 14, one sentence under 18). Read-only: nothing in the repo or the vault was changed except this file. Scratch work is in the reviewer's session temp folder, every file prefixed `rev2c2-`. The server on port 8000 was left running and `C:\Claude\.worktrees\` was not touched.

**Short version.** The arithmetic is right: my own implementation, written from the Targets note before I read `calculateTargets`, agrees with the app on every one of 741,570 cases, and examples 1 to 10 check to the number. The age gate, the one sentence and the removal of BMI are done as the owner asked. Three things on the screens are still wrong and one set of notes still describes rules the owner removed, so four items are to be fixed before the commit. On the provisional numbers I keep all of them and change two rules: the fat floor should use lean mass when body fat is given, and the 35 % protein cap should apply in both paths.

## Must fix before commit

### M1. The caution under the floor is still out of sight while you type in Calories on a phone, and can stay cut off after Save holds
`nutrition.js` 1203 to 1212 (the caution and the lowered line are placed after the reason line of the Calories row), 1201 (the scroll into sight runs only for a macro edit), 1237 (`scrollIntoView({ block: 'nearest' })` at the hold); `nutrition.css` 115 (`scroll-padding-bottom: 120px`, while the Save row is 143 px with the hold message, 162 px at 320 px).

This is the third scenario of the first review's M1. The other two are fixed (see "The first review's fixes"). What I ran, with real key and pointer events and no test-side scrolling unless the field itself was hidden (a browser does not centre a field that is already in sight):

| Screen | 1000 or 1400 typed in Calories (male, floor 1,500): the caution | After the Save tap that holds |
| --- | --- | --- |
| 375 x 800, no keyboard | in sight | caution in sight; 1000: the lowered line is partly behind the row (635 to 673, the row starts at 657) |
| 390 x 844, no keyboard | in sight | in sight |
| 375 x 667, no keyboard | behind the Save row (576 to 614, the row starts at 586) | 1400: still cut by the Save row; 1000: caution in sight, the lowered line behind the row |
| 320 x 568, no keyboard | behind the Save row | 1400: cut; 1000: lowered line behind the row |
| 375 x 667 with a 300 px keyboard | behind the Save row | 1400: cut; 1000: lowered line behind the row |
| 390 x 844 with a 336 px keyboard | behind the Save row | 1400: its first line shows, the rest is behind the row (picture `rev2c2-m1-held-390.png`) |
| 430 x 932 with a 346 px keyboard | behind the Save row | the same |
| 320 x 568 with a 260 px keyboard | behind the Save row | caution and lowered line both behind the row, also after a Carbs edit |

That is the same pattern the first review measured (in sight only on a tall screen with no keyboard), and a phone always has the keyboard up while you type. Run to the end at 390 x 844 with the keyboard: 1400 typed, Save, "Now carbs 31 g, to match the calories. Check them, then tap Save again.", Save: **1,400 kcal saved, under the 1,500 floor, with the caution never whole on screen**. The hold message does not mention the floor.

Why the builder's check passes: `s-nutrition.cjs` 1264 to 1267 (`point`) scrolls the field to the middle of the sheet before every real tap, which leaves room under it. Limit of my run: the keyboard is simulated by setting `--keyboard` and `--view-height`, as the builder's own check does; I cannot reproduce how iOS scrolls a focused field.

Fix (any one is enough; the first is the surest):
- Show the caution in the sticky Save row, above the button, where the hold message already is; that row is in sight in every case above. Keep `role="status"`.
- Or put the caution and the lowered line directly under the Calories input, above the reason line, and whenever either goes from empty to text (typing in Calories included) scroll that note into sight with room for the real height of the Save row (measure the row; do not rely on 120 px).
- Add checks that do not centre the field first: 375 x 667 and 390 x 844 with the keyboard variables set, 1400 typed, the caution whole and on top while typing and at the hold.

### M2. "How they are worked out" in About your targets is not true once body fat is given
`nutrition.js` 1346. Run: male, 30, 180 cm, 85 kg, 7 % body fat, Hold, saved; About shows "Your body uses about 3,220 kcal a day: 2,077 at rest (from your lean mass)..." and two lines below "How they are worked out: the energy your body uses (the Mifflin-St Jeor estimate and your activity)... Protein comes from your weight, fat is a quarter of the calories, and carbs are the rest." For that record resting energy is Katch-McArdle and protein comes from lean mass. For every record the sentence also leaves out the 35 % hold and the fat floor. This is the same class as the first review's M3 (an untrue sentence on an advice screen), and no test reads it.

Fix: word it from the record, for example with body fat "the energy your body uses (worked out from your lean mass, and your activity)... Protein comes from your lean mass", without it "from your height, weight and age... Protein comes from your weight, held at 35 % of the calories", and "fat is a quarter of the calories, with a lowest amount for your size". One unit test for each wording.

### M3. Typing your body fat unpicks Lose and forgets the pace
`nutrition.js` 1112 to 1119 (`update`, line 1116), run on every keystroke. Run with real keys: male, Lose at 0.75 % picked, body fat typed "30": after "3" the goal is none, the pace is gone and the note shows; after "30" Lose is offered again but nothing is picked; Work it out says "Pick a goal." The same for a woman typing "32". Lose is the starting goal (D48), so a first-time user who never touched the goal meets this too. It happens whenever the first digit alone is a valid body fat under the line: 3 to 7 for Male, 3 to 9 for Female and Prefer not to say, which covers everyone at 30 % or more. The builder's check sets the whole value at once, so it never sees the half-typed number.

Fix: do not unpick while typing. Either only strike Lose through and show the note as you type (Work it out already refuses it with the sentence), or unpick when the field is left, or remember the pick and pace and put them back when the body fat is no longer under the line. A check that types digit by digit.

### M4. Notes that still describe rules the owner removed
- `Vision Board/5 Notes/Roadmap Run Status.md` line 39 says the age gate comes "with guardrails under 18 that Claude added (slowest pace, 10 % deficit cap, higher floors, a line about a parent or doctor)" and that the thresholds "need a Fable review". None of those guardrails exists now, at the owner's direction. It also mentions BMI outside a "Before:" line.
- `Nutrition - Decisions.md` D44 (line 78) and `Nutrition - Build Order.md` line 78 say typing your own is for "under 18". It is under 14 by the count.
- `Nutrition - Decisions.md` line 101: the heading and the first bullet are joined ("## Notes- If you overturn D1"), so the Notes heading does not render.
- `Nutrition - Decisions.md` D43 and `nutrition-data.js` 503 to 504 say the setup's largest result without body fat is 9,920 kcal with 1,605 g of carbs at age 18. With calculated targets from a count of 15 it is **9,950 kcal, 480 P, 276 F, 1,386 C** (male, 15, 230 cm, 300 kg, extremely active, Gain 0.5 %), and the age 18 case is 1,379 g of carbs, not 1,605. Still inside 10,000 kcal and 2,500 g, so only the words are wrong; `test-nutrition.cjs` 635 to 638 calls the age 18 case "the largest".

## Optional (ranked; the first four are recommended)

1. **Save's hold depends on a `pointerdown` on the button** (`nutrition.js` 1215 to 1216, 1226 to 1243). A click that arrives with no pointer event saves at once. Run: example 3, carbs 20 typed and still focused, `button.click()`: the screen showed 1200 at the click and **824 kcal was saved** with no hold; the same after `focus()` then `click()` (864 saved). A mouse click, a touch tap (event order measured: pointerdown, touchstart, mousedown, change, blur, click) and a field still focused all hold correctly. Screen-reader activation commonly sends a click without pointer events; I could not run VoiceOver, so this is a stated risk, not an observed failure on the phone. Fix: do not rely on `pointerdown`. In `read()`, take the values before `settle()` and compare after; and in `apply`, note the time when the linked rule changed another number or the caution appeared, and hold when that was less than about half a second before the click.
2. **A body fat typed wrong is not echoed anywhere.** Run: 85 kg, 45 % typed: the result says "from your lean mass" and "2.5 g per kg of lean mass (46.8 kg)", never "45 %". See "A body fat typed wrong" below for what it costs. Recommended: one plain line on the result and in About, "Worked out from 45 % body fat: about 47 kg lean, 38 kg fat." For the owner to decide, because it brings height and weight back as a check (never as an index and never as a gate): one more line, only in the unsafe direction, when the lean-mass resting estimate is more than 20 % under the height, weight and age one ("From your height, weight and age it would be 1,830 kcal at rest; with 45 % body fat it is 1,380. Check your body fat."). Honest bodies I tried run from 17 % under (150 kg at 58 %) to 20 % over (a 100 kg bodybuilder at 8 %); the wrong entries that cut food ran 25 to 40 % under. It can never flag a muscular person, which was the owner's objection to BMI.
3. **Impossible lean mass is accepted at the low end.** 30 kg at 60 % (12 kg lean) gives a Hold target of 760 kcal with 24 g protein, with only the under-the-floor caution. The high end is already refused (over 10,000 kcal, "Check both numbers"). Mirror it: refuse a lean mass under about 20 kg with the same sentence.
4. **"This split is low in carbs. You may want to lower the protein."** is the wrong advice when the fat floor is the cause (111 kg at 55 %: 125 P, 67 F, 49 C) and reads oddly beside "Protein was lowered to 209 g. Carbs are 0 g." (210 kg at 60 %). Both cases disappear with ruling 1 below, even without ruling 2 (0 of 398,867 body-fat results then fall under 50 g of carbs; today 5,279 do). The text is also written twice (`nutrition-data.js` 769 and `nutrition.js` 1288); only the page's copy is used.
5. **About's under-18 sentence follows the age stored at setup** (`aboutLines`, `isMinor(inputs.age)`), so a record made at 17 still says "You're under 18" years later until the targets are redone. Use the stored birth year and this year on the page.
6. **`settings.profile.bodyFat` from a backup file is not range checked** (`readNutrition` only checks plain values). A hand-edited file with `bodyFat: 2` would show "Your saved body fat is 2 %" on the re-check card. Check it like `inputs.bodyFat`.
7. **The builder's mutation script cannot fail a mutant as saved.** `C:\Claude\.tools\browser-checks\c2c-mutate.cjs` copies seven files but `test-nutrition.cjs` 695 also reads `home-nutrition.js`, so the unmodified test already fails in the copy (run: ENOENT) and every mutant counts as killed. With the file added, all 116 really are killed (rerun from a scratch copy), so the number in `PROGRESSION_HANDOFF.md` is true; add the file and a baseline run that must pass.
8. Small: comments that are no longer true (`nutrition-data.js` 534 to 536 "only hand edits reach this ... carbs are 0", 601 "only at a very great age"; `test-nutrition.cjs` 635 "age 18 is still growing, but that only changes Lose", a leftover of a removed under-18 rule); lines joined by an edit (`nutrition-data.js` 528, `test-nutrition.cjs` 698 and 732, `s-nutrition.cjs` 1050, 1060, 1198); leftover names from the gate at 18 (`data-adults`, `adultNote`); `Nutrition - Data and Storage.md` line 35 lists the settings keys without `recheckNotNow`; the Targets note's extreme example names 120 cm, which plays no part once body fat is given.
9. Outside this change, for whoever owns them: `Nutrition - Diet Styles.md` line 62 still assumes "the Targets rule's reference weight for protein" (removed) and line 165 mentions BMI outside a "Before:" line.

## Rulings

### The three concerns
1. **Fat floor on lean mass when body fat is given: yes, change.** With body fat, the floor is **0.75 g per kg of lean mass**; without, it stays 0.6 g per kg of body weight. Reason: 0.75 is 0.6 x 1.25, the same step the protein numbers already take from body weight to lean mass (2.0 to 2.5, 1.6 to 2.0), so both paths agree for a person at about 20 % body fat, and fat needs follow lean tissue, not stored fat. Source: Helms, Aragon and Fitschen 2014 give fat as 15 to 30 % of calories and say the lower end is right "if higher percentages would reduce carbohydrate or protein below ideal ranges"; Iraki et al. 2019 give 0.5 to 1.5 g per kg for lean athletes. The floor on body weight does the opposite for heavy bodies (67 g is 46 % of 1,300 kcal). Effect: example 8 becomes 1,680 / 145 P / **47 F / 169 C** (from 60 F, 140 C); the builder's case becomes 1,300 / 125 P / 37 F / 116 C; 210 kg at 60 % becomes 1,970 / 210 P / 63 F / 140 C; examples 7, 7b and 9 do not move. No worked-out result reaches the carbs-below-0 rule any more, with or without body fat (0 of 398,867, where today 966 do, and 0 of 294,300), so that sentence in the Targets note and the unit test at 931 to 938 change to hand edits only.
2. **The 35 % cap in both paths: yes, apply it with body fat too.** Reason: the same person should not get more protein for the same calories because they filled in one more field. Today, mostly sitting on Lose 0.5 %: 85 kg at 20 % gets 170 g with body fat (39 % of calories) and 151 g without; 110 kg at 32 % gets 187 g (42 %) against 165 g. Source: the 10 to 35 % range for protein (US National Academies, the range the ISSN stand cites). Cost, stated plainly: a lean lifter dieting on a mostly sitting target drops under the 2.5 g figure (85 kg at 12 %: 187 to 168 g, 2.25 g per kg of lean mass, just under Helms's 2.3 to 3.1 range; the lowest I found for ordinary bodies is about 2.0). At lightly active and above the cap rarely binds: example 7 stays 187 g. Keeping it uncapped is defensible too (there is no upper limit for protein in healthy people); I rule for one rule in both paths. With both rulings: the builder's case 1,300 / 113 P / 37 F / 128 C; 120 kg woman at 50 % 1,500 / 131 P / 45 F / 142 C (today 150 P, 72 F, 63 C). Reason line: "Held at 35 % of your calories (2.5 g per kg of lean mass would be 125 g)."
3. **The body-fat re-check card: keep, and say in the notes that it cannot show before 2d.** I confirmed it is unreachable through the app in 2c: Lose saved at 10 % (male), setup reopened, 7 % typed, Lose becomes unavailable, Hold saved: profile 7 %, record Hold, no card. The profile is only written together with a new record, and a new record cannot be Lose under the line. The function and its tests are small, correct at the exact boundaries (7.9 and 8, 15.9 and 16, 11.9 and 12), change nothing by themselves, and 2d only has to write the logged value. Taking it out now and putting it back in 2d costs more than it saves. Add one sentence to D49 and the Targets note: "This card first appears in 2d, when body fat is logged."

### Every provisional number
| Number | Ruling | Reason and source |
| --- | --- | --- |
| Resting energy with body fat: 370 + 21.6 x lean kg | **Keep** | It is the Katch-McArdle formula as published (checked against two references; Cunningham's 500 + 22 x lean kg is the close relative). |
| Protein with body fat, losing: 2.5 g per kg lean | **Keep** | Inside 2.3 to 3.1 g per kg of fat-free mass (Helms et al. 2014, both papers; ISSN stand 2017 for dieting, resistance-trained people). |
| Protein with body fat, holding or gaining: 2.0 g per kg lean | **Keep** | About 1.6 to 1.8 g per kg of body weight at 10 to 20 % body fat, inside the ISSN's 1.4 to 2.0 and Iraki's 1.6 to 2.2. |
| Protein without body fat: 2.0 and 1.6 g per kg | **Keep** | Same sources. |
| Protein cap: 35 % of calories | **Keep the number, apply it in both paths** | Concern 2. |
| Fat: 25 % of calories | **Keep** | Middle of 20 to 35 % (National Academies) and of Helms's 15 to 30 %. |
| Fat floor: 0.6 g per kg of body weight | **Keep without body fat; 0.75 g per kg of lean mass with it** | Concern 1. |
| Carbs the remainder, the carbs-below-0 rule | **Keep** | Unchanged from the first review; with ruling 1 only hand edits reach it. |
| Lose line, Male: 8 % | **Keep** | Above essential fat (2 to 5 %), in the lower part of the athlete band (6 to 13 %) of the ACE chart. |
| Lose line, Female: 16 % | **Keep** | Above essential fat (10 to 13 %), in the athlete band (14 to 20 %). |
| Lose line, Prefer not to say: 12 % | **Keep** | The cautious choice would be 16, but it would refuse every man between 12 and 16 % who does not give a sex, the commonest cutting range, and the 1,500 floor and the 25 % cap still apply. Record this trade in D54. |
| Body fat field: 3 to 60 % | **Keep** | 3 % is the bottom of essential fat for men; add the lean-mass check of optional 3. |
| Floors 1,200 (Female) and 1,500 (everyone else), limiting only a deficit | **Keep** | Unchanged from the first review. Not checked online today. |
| Deficit cap: 25 % of daily energy | **Keep** | With the paces it keeps losses at or under about 1 % a week (Helms 2014: 0.5 to 1 %). |
| Paces: Lose 0.25 to 1 %, Gain 0.25 and 0.5 % | **Keep** | Helms 2014 (0.5 to 1 % a week), Iraki 2019 (gain 0.25 to 0.5 % a week). |
| Results over 10,000 kcal refused | **Keep** | Only reachable with body fat at extreme answers; without it the largest is 9,950. |
| Calculated targets from a count of 15; the sentence under a count of 19 | **Keep** | The owner's direction; both boundaries are strict by birth year (below). |
| The sentence | **Keep, word for word** | "You're under 18, so treat these numbers as a rough guide and check them with a parent or doctor." |

## The body-fat rules as advice

### The two paths for the same person (age 30; app output)
Resting energy agrees where body fat is typical for the build: at 20.5 % for a man of 85 kg and 180 cm, 13.8 % for 70 kg and 175 cm, 31 % for 110 kg at 45; at 27 % for a woman of 60 kg, 38 % for 80 kg at 45, 44 % for 100 kg at 50. Each 5 points of body fat moves resting energy by 5 to 7 %.

| Person, Lose 0.5 %, moderately active | Without body fat | With body fat | Daily energy |
| --- | --- | --- | --- |
| Man 180 cm, 85 kg, 20 % | 2,370 / 170 P / 66 F / 274 C | 2,380 / 170 / 66 / 276 | +0.5 % |
| Man 180 cm, 85 kg, 12 % | 2,370 / 170 / 66 / 274 | 2,610 / 187 / 73 / 301 | +8.5 % |
| Man 180 cm, 110 kg, 32 % | 2,620 / 220 / 73 / 270 | 2,470 / 187 / 69 / 275 | -4.5 % |
| Man 175 cm, 130 kg, 40 % | 2,770 / 242 / 78 / 275 | 2,470 / 195 / 78 / 247 | -8.6 % |
| Woman 165 cm, 62 kg, 26 % | 1,740 / 124 / 48 / 203 | 1,770 / 115 / 49 / 217 | +1.5 % |
| Woman 165 cm, 70 kg, 32 % | 1,820 / 140 / 51 / 200 | 1,780 / 119 / 49 / 215 | -1.6 % |
| Woman 165 cm, 100 kg, 45 % | 2,120 / 185 / 60 / 210 | 1,860 / 138 / 60 / 192 | -9.4 % |
| Woman 160 cm, 120 kg, 50 % | 2,270 / 198 / 72 / 207 | 1,940 / 150 / 72 / 173 | -11.8 % |

Reading: for ordinary body fat the paths agree within 2 % on energy. They part where they should: a lean lifter gets about 240 kcal and 17 g of protein more, a person with a lot of fat gets 150 to 330 kcal and 33 to 48 g of protein less. On Hold the protein gap is widest (120 kg woman at 50 %: 120 g against 192 g), which is the point of using lean mass. Where they part for no good reason is the mostly sitting Lose target, because only one path has the cap and the body-weight fat floor squeezes carbs: 110 kg man at 32 %: 1,790 / 187 P / 66 F / **112 C** with body fat against 1,890 / 165 / 66 / 159 without; 120 kg woman at 50 %: 1,500 / 150 / 72 / **63 C** against 1,700 / 148 / 72 / 115. Rulings 1 and 2 remove that.

### A body fat typed wrong
| Entry | Target given | What really happens |
| --- | --- | --- |
| Man 85 kg, really 30 %, types 5 % (Hold; Lose is refused) | 3,280 kcal, 162 P | 714 kcal a day over his needs: a gain of about 0.65 kg a week |
| The same, types 8 %, Lose 0.5 % | 2,720 kcal, 196 P | still 154 kcal over: no loss |
| Woman 70 kg, really 35 %, types 16 %, Lose 0.5 % | 1,870 kcal, 147 P | 10 kcal over: no loss |
| Man 85 kg, really 15 %, types 45 %, Lose 0.5 % | 1,670 kcal, 117 P | a real deficit of 1,322 kcal: 1.2 kg a week, 1.41 % of body weight, with protein at 1.4 g per kg |
| The same, types 60 %, Lose 1 % | 1,500 kcal (the floor), 85 P | 1,492 kcal: 1.36 kg a week, 1.6 % |
| Boy 17, 70 kg, really 14 %, types 41 %, Lose 0.5 % | 1,790 kcal, 103 P | 1,091 kcal: 1.0 kg a week, 1.42 % |
| Woman 58 kg, really 22 %, types 52 %, Lose 0.5 % | 1,200 kcal (the floor), 70 P | 888 kcal: 0.8 kg a week, 1.39 % |

Too low a number errs toward more food and is annoying, not dangerous. Too high a number is the unsafe direction: a faster loss than any pace the setup offers, with less protein. The floors hold in every case, so nothing catastrophic comes out, which is why I do not make a check a condition of the commit; but the entry is not shown back to the user at all, so optional 2 is recommended.

### The range ends and the floors
- 3 % (male) is accepted for Hold and Gain and refused for Lose; 300 kg at 3 % is refused over 10,000 kcal with the message on the body-fat field.
- 60 % at 210 kg or more reaches the carbs-below-0 rule today (1,970 / 209 P / 126 F / 0 C); gone with ruling 1.
- 60 % at a low weight gives very low targets from an impossible lean mass (optional 3).
- At the floors the paths agree: a woman of 55 kg, mostly sitting, Lose 1 %: 1,200 / 105 P / 33 F / 120 C without body fat, 1,230 / 116 / 34 / 115 at exactly 16 %.

## The numbers, recomputed
- My implementation uses exact fractions (BigInt), so there is no float noise on my side.
- **741,570 cases through `readSetup` and `calculateTargets` as typed strings**: 425,250 on a kg and cm grid (3 sexes x birth years 2012, 2011, 2010, 2009, 2008, 2007, 2006, 1996, 1981, 1956, 1926, 1906 x 10 heights x 15 weights x 5 activities x 7 goal and pace choices without body fat, and body fat 3, 7.9, 8, 11.9, 12, 15.9, 16, 30, 45, 60 on a smaller age and height set), a lb and ft + in grid, and 150,000 random.
- **Disagreements in calories, protein, fat, carbs, the real pace, resting and daily energy, the cap, held and no-deficit flags, the lowered list, the under-14 and under-18 flags, the Lose refusal and the over-10,000 refusal: 0.** 239 cases are exact ties at a 5 and all round up on both sides.
- One difference of definition, not of result: I had counted "floor applied" only when the floor, not the daily energy, was the limit; the app also sets it when no deficit is set. The pace sentence checks no-deficit first, so nothing on screen differs. I aligned mine and reran.
- Refused: 78,896 Lose cases under a body-fat line, 5,426 over 10,000 kcal. Held at 35 %: 99,089. Worked-out results reaching the carbs-below-0 rule: 443, all with body fat. Highest protein share: 48.4 % (300 kg at 8 %, mostly sitting).
- Worked examples, by my implementation and by hand:
  1. 850 + 1,125 - 150 + 5 = 1,830; x 1.55 = 2,836.5; less 467.5 = 2,369, so 2,370; P 170; F 65.8, so 66; C (2,370 - 680 - 594) / 4 = 274; pace 0.424. Match.
  2. 1,370.25; 1,884.09; 1,880; P 112; F 52; C 241. Match.
  3. 1,132.75; 1,359.3; wanted 660, cap 339.8, 1,019.5, floor 1,200; P 120 held at floor(105) = 105; F max(33.3, 36) = 36; C (1,200 - 420 - 324) / 4 = 114; pace 0.145. Match.
  4. 1,673.75; 2,887.22; plus 192.5 = 3,079.72, so 3,080; P 112; F 85.6, so 86; C 464.5 down to 464; pace -0.175. Match.
  5. 2,073.75; 2,488.5; wanted 660, cap 622.1, 1,866.4, so 1,870; P 240 held at floor(163.6) = 163; F max(51.9, 72) = 72; C 142.5 down to 142; pace 0.562. Match.
  6. 876.5; 1,051.8; the floor is above it, so 1,050; P 90; F 29; C 107; pace 0.002. On Hold 72 P, 125 C. Match.
  7. Lean 74.8; 1,985.68; 3,077.80; less 467.5 = 2,610.3, so 2,610; P 187; F 72.5, so 73; C 301.25 down to 301; pace 0.425. 7b: 3,311.55, so 3,310; P 149.6, so 150; F 91.9, so 92; C 470.5 down to 470; pace -0.211. Match.
  8. Lean 58; 1,622.8; 2,231.35; less 550 = 1,681.35, so 1,680; P 145; F max(46.7, 60) = 60; C 140; pace 0.501. Match.
  9. 6 % (male): Lose refused. Hold: lean 65.8; 1,791.28; 3,089.96, so 3,090; P 131.6, so 132; F 85.8, so 86; C 447. Match.
  10. 1,334; 1,600.8; wanted 412.5, cap 400.2, 1,200.6, so 1,200; P 150 held at 105; F max(33.3, 45) = 45; C 93.75 down to 93; pace 0.364. Match.
  - 187.4 lb and 5 ft 11 in: 85.0033 kg, 180.34 cm, 1,832.16, 2,839.85, 2,370 / 170 / 66 / 274. Prefer not to say: 1,453.25, 1,998.22, 2,000 / 112 / 56 / 262. The tie: exactly 1,725, saved as 1,730. All match.
- The change to examples 3 and 5 from the 35 % cap is right as the note now states it.

## The first review's fixes
| Item | Result | What I ran |
| --- | --- | --- |
| M1, a macro edit then Save (scenarios 1 and 2) | **Fixed** | Example 3, carbs 20 with real keys, real tap on Save: held, "Calories are now 824 to match. Check them, then tap Save again.", 824 and the caution on screen and on top, nothing saved; second tap saves 824. Example 1, protein 200: held at 2,490, then saved. Also with focus kept in the field, and with a touch tap. |
| M1, the caution in sight under Calories (scenario 3) | **Not fixed** | M1 above. |
| M1, live regions | **Fixed** | The caution, the lowered line and the hold message are `role="status"` and empty when there is nothing to say. |
| M1, a click with no pointer event | **Gap** | Optional 1. |
| M2, pace line and About after an edit | **Fixed** | 1500 typed: "At this target you would lose about 1.22 kg a week." and "Your own target is 1,337 under that." while typing; About the same from the stored value, no "Less 468". Example 3 edited to 1,000: the floor sentence goes. |
| M3, the two sentences | **Fixed** | Example 6 on Lose, Hold and Gain and Prefer not to say on Hold (1,430): "This estimate is under 1,200 (or 1,500) kcal a day. Please check it with a professional before following it." About: "It never cuts a target below 1,200 kcal (Female) or 1,500 kcal (everyone else). If your estimated needs are already lower, it sets no deficit." A new untrue sentence sits beside it: M2 above. |
| M4, the age gate | **Replaced by the owner's direction** | Below. |
| Optional 1, the 2 kg prompt | **Fixed** | Weigh-in today 85, 88 typed in the setup, saved: no card. Not now, its memory across a reload and its return on a new weigh-in pass in the builder's check. |
| Optional 2, "From today" | **Fixed** | From yesterday: "Change your targets / From today", the result too. |
| Optional 5, lowered on a worked-out result | **Fixed** | 210 kg at 60 %: the line shows and is on top. |
| Optional 6, decimal marks | **Fixed** | "1.800", "1,5", "1,800", "1800.5" in Calories, "150.500" in Protein, "5.11" feet and "1996.5" are all refused with a message. |
| Optional 7, Home's card | **Fixed** | 288.9 px at 390 and 375, 306.3 px at 344 and 320, the same with "1,000.5 / 1,005 g" and "1,234.5 / 1,500 g", no line cut. |
| Optional 8, the chip | **Fixed** | "Rest day, trained: Arms extra", "Training day: Full Body, done" only for that day's own workout, "Rest day: Full Body skipped" (the builder's check, rerun). |
| Optional 9, About from stored values | **Fixed** | Unit tests and the About runs above. |
| Optional 10, a 0 g target | **Fixed** | "/ 0 g" with a bar; "10 g over" once eaten. |
| Optional 3, low BMI later | **Replaced** by the body-fat re-check card (concern 3). |
| Optional 4 and 11 | **Fixed**, apart from M4 and optional 8 here. |

## The age gate and the one sentence
- **The boundary, by birth year in 2026** (run in the browser): 2013 and 2012 show "Calculated targets are for ages 14 and up. You can type your own targets." as you type and Work it out opens typing your own; 2011, 2010, 2009 and 2008 get calculated targets with the sentence; 2007 and older get them without it. So calculated targets need `year - birthYear >= 15` and the sentence shows while it is under 19, both as specified, and both agree with my implementation on the whole grid.
- **Identical numbers.** With 14 % body fat the result is 2,160 / 151 P / 254 C / 60 F with the same pace and reason lines at counts 15, 17, 18, 19 and 30. Without body fat only the formula's age term moves it (2,250 at 15, 2,230 at 19, 2,160 at 30). Every goal and every pace is offered at every age; no option is unavailable; floors and cap are the adult ones.
- **The sentence** is exact, shown once on the result (one node, above the numbers) and once in About, and nowhere else: not on the setup screen, the day screen, Home, the re-check card or typing your own. There is no other under-18 card, limit or setting in the code (`targetSettings` holds only the two ages and the sentence).
- **One thing for the owner to decide, not a defect:** the standing not-medical-advice note, shown to everyone, lists "under 18" among the people who should talk to a doctor. Someone under 18 therefore reads two under-18 sentences one after the other (picture `rev2c2-result-375.png`). If the owner's "only one sentence" is meant literally, take "under 18," out of the note; the unit test and the browser check both count two today.
- In the notes: M4 above. D50, D52, the Targets note, the Day Log and Data and Storage notes are true to the code.

## No BMI left
- Code, tests, `AGENTS.md`, `CLAUDE.md`: no BMI, no reference weight, no 18.5 rule (the only "18.5" is the example in the body-fat field's messages). `nutrition-data.js` 474 and `AGENTS.md` say "height-and-weight index" to state that none is used.
- Nutrition notes: every mention is in a "Before:" line (Decisions D12, D29, D48, D51; Targets line 105; Weight Tracking line 52; Build Order line 76). Exceptions: Roadmap Run Status line 39 (M4) and Diet Styles line 165 (optional 9). The Work Log's dated entry and the review files are history.

## Tests
- `node tools/test-nutrition.cjs`: 38 tests pass.
- **My unit mutants (73 real ones on throwaway copies, baseline checked first): 69 killed, 4 survived.** Killed: both Katch-McArdle constants, lean mass, each lean and body-weight protein number, the cap at 34 and 36 %, removed, rounded, and applied with body fat; each Lose line one point either way and at equality; the body-fat range at both ends one point either way; the over-10,000 refusal; the gate at counts 14 and 16 and at equality; the adult age at 18 and 20 and at equality; every under-18 limit I put back (floor, cap, pace, Lose, protein); the sentence reworded, missing or shown to adults, on the result and in About; the reason lines; the re-check card's goal, sex, order and Not now key. Survived: the cap worked from unrounded calories; "too high" at exactly 10,000; body fat missing from the stored record (the browser check catches this one); the unused copy of the low-carbs text.
- **My browser mutants (15, each served from memory on its own port, `s-nutrition.cjs` run against it; the unchanged control passed with 421 checks): 12 killed, 3 survived.** Survived: the sentence not drawn in About; the sentence drawn in About for an adult's record; a second age line on the result that avoids the words "under 18" ("Because of your age, go slowly.").
- **Required behaviour with no test:**
  - the caution whole and on top without the test centring the field, with the keyboard variables set, while typing in Calories and at the hold (M1);
  - a Save activated with no pointer event (optional 1);
  - body fat typed digit by digit with Lose picked (M3);
  - About's "How they are worked out" against the record's method (M2);
  - the under-18 sentence in About, in the browser;
  - nothing else under-18 on the result: compare the whole visible text at 17 with the text at 30 plus the one sentence, not a count of the words "under 18";
  - the cap from the rounded calories; a result of exactly 10,000 kcal; the largest result at a count of 15;
  - `profile.bodyFat` from a file.

## What I verified online, and from where
- **Helms, Zinn, Rowlands, Brown 2014** (Int J Sport Nutr Exerc Metab 24:127, PubMed 24092765): protein for lean, resistance-trained people in a deficit is likely 2.3 to 3.1 g per kg of fat-free mass, higher with a harder deficit and a leaner body. Six studies. Read as the abstract in search results.
- **Helms, Aragon, Fitschen 2014** (J Int Soc Sports Nutr 11:20, PMC4033492, page fetched): 2.3 to 3.1 g per kg of lean body mass, 15 to 30 % of calories from fat, the lower 15 to 20 % when more would cut carbs or protein, losses of 0.5 to 1 % of body weight a week; no fat minimum per kg.
- **ISSN position stand, Jäger et al. 2017** (PubMed 28642676): 1.4 to 2.0 g per kg a day for most exercising people; 2.3 to 3.1 may be needed when dieting. Abstract and summary points only.
- **Iraki et al. 2019** (Sports 7:154, PubMed 31247944): off-season fat 0.5 to 1.5 g per kg, protein 1.6 to 2.2 g per kg, gain 0.25 to 0.5 % of body weight a week.
- **Katch-McArdle**: 370 + 21.6 x lean kg, from two secondary references (a physiology course text and a dietitians' site); the original text was not read.
- **Body-fat bands**: essential 2 to 5 % men and 10 to 13 % women, athletes 6 to 13 % and 14 to 20 %, from pages that reproduce the ACE chart; ACE's own page was not fetched, and one source gives 9 to 13 % for women.
- **Acceptable ranges** (US National Academies): protein 10 to 35 % and fat 20 to 35 % of energy for adults; fat 25 to 35 % for ages 4 to 18. A 2024 report is revisiting them; I did not read its outcome.
- **American Academy of Pediatrics 2016** (Golden, Schneider, Wood): dieting is a risk factor for both obesity and eating disorders in adolescents.
- **Not verified online today:** the 1,200 and 1,500 floors, 7,700 kcal per kg, Mifflin-St Jeor's source sample, and the US calorie ranges for teenagers.

## A note for the owner
Yes, I think the adult floors and paces for a 14 to 17 year old are a real concern. The formulas, the 1,200 and 1,500 floors and losses up to 1 % of body weight a week were made for adults; a girl with a birth-year count of 15 (160 cm, 50 kg, lightly active, Lose 1 %) is given 1,300 kcal and a boy (170 cm, 55 kg, mostly sitting) 1,500, at an age when the body is still growing and when the paediatric guidance names dieting itself as a risk. One sentence does not change those numbers, so this is worth another look before anyone that age other than you uses the app.

## Check outputs
- `node tools/verify-project.cjs`: PASS (29 progression, 18 program, 11 coach, 38 nutrition, 7 lock, 211 profiles and 4,746 references, 21 logger extras, 26 backup). The offline stamp is current.
- From scratch copies through a scratch copy of `cdp.cjs`: `s-nutrition.cjs` exit 0, 421 checks; `s-home.cjs` exit 0, 100 checks; `s-backup.cjs` exit 0, 47 checks.
- **The two shared files.** `home.css`: the two `home-food-` rules give the same sizes as before at normal length (`.8em` of 15 px is the old 12 px) and `s-home.cjs` passes at 390, 375, 344 and 320 px with one card height in every state. `cdp.cjs`: the change only adds `send` to the page object; only `s-nutrition.cjs` and the builder's scratch `c2c-s-targets.cjs` call it, and `s-home.cjs` and `s-backup.cjs` run unchanged.
- No sideways scroll and no control under 44 px at 375 and 320 px on the day screen, the setup (with Lose unavailable), the result, About and typing your own.
- All 12 changed files and the first review file: LF only, no BOM, no em dash, no tab; `git diff --check` clean; no `innerHTML` or similar in any added line.
- Vault: `check-vault.cjs` reports 0 broken links and only the 6 known em-dash hits in notes Claude did not write. The Nutrition notes have LF endings, no em dash, ISO dates, callouts from the allowed set only (abstract, important, warning, success, note, tip), and the owner's words are paraphrased without quotation marks in the targets notes; the one direct quotation (Diet Styles Decisions, line 10) matches the owner's words exactly.
- `AGENTS.md`, `CLAUDE.md` and the `PROGRESSION_HANDOFF.md` log are true to the code, except that the log's "116 of 116" rests on a script that cannot fail (optional 7; the number itself is right).

## Verdict
The numbers are correct and the owner's directions are carried out, but do not commit yet: fix M1 to M4 (the caution's place, one About sentence, the unpicked Lose, four stale notes), apply the two rule changes (fat floor on lean mass, the cap in both paths) with their examples and tests, and it is ready.
