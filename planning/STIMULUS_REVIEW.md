# Muscle stimulus figure: review 1 (counting, weighting, color scale, tests)

Reviewer 1 of track S, 2026-12-09. Files reviewed, uncommitted in this worktree: `muscle-stimulus.js`, `muscle-stimulus.css`, `tools/test-muscle-stimulus.cjs`, one line in `tools/verify-project.cjs`. No app file was edited.

## Verdict

The arithmetic is right and the color ramp does what its comments say. One thing must change before merge: the figure's own words contradict the set counts in an ordinary week (Must 1). The rest are gaps in the tests, one silent failure for the page that will call this module, and wording in the comments that claims more than the numbers show.

On the owner's "within about 5 sets look only slightly different": it is true only when the most-trained muscle has about 16 to 20 sets or more. In a normal single week (top muscle 8 to 12 sets) a 5-set gap is 40 to 60 % of the whole ramp and looks clearly different. I rule to keep the scale as built (against the most-trained muscle, as the owner asked) and to say so honestly. Details under "Rulings".

## What I ran

- `node tools/test-muscle-stimulus.cjs`: 15 pass. `node tools/verify-project.cjs`: exit 0.
- `C:\Claude\.tools\browser-checks\stim-figure.cjs` against a scratch server: pass at 375 and 320.
- My own scripts, all in `C:\Users\alber\AppData\Local\Temp\claude\228ea1fcc1fcb7ea\cf83df4a-635d-45f0-87be-4ad925d334d8\scratchpad\review-s1\`: `arith.cjs` (hand tally against `compute` on the real 211-exercise library), `color.cjs` (independent OKLab, the ramp, 5-set gaps, floor, shading), `mutate.cjs` (25 mutations on a scratch copy), `browser.cjs`, `browser2.cjs`, `browser3.cjs` (overlap, mirrored views, timing, storage, screenshots in `shots\`).

## Verified correct

- **Weighting on real exercises** (3 working sets and 1 warm-up each). Lat Pulldown: Lats 3 main, stimulus 3, level 1; Biceps 3 helper, stimulus 0.75, level 0.25. Flat Bench Press: Chest 3; Front Delts and Triceps 0.75 each. Barbell Back Squat (two main muscles): Quads 3 and Glutes 3, both level 1; Hamstrings 0.75. Romanian Deadlift: Hamstrings 3; Glutes and Lower Back 0.75. Overhead Press: Front Delts 3 and Side Delts 3; Triceps 0.75. The warm-up is never counted.
- **Against an independent tally**: a random 12-week history (real library, warm-ups, unknown exercises), 300 random periods: 0 mismatches in main sets, helper sets, workouts and total sets.
- **weekly-sets.js rules carry through**: warm-ups out; a muscle tagged twice counts once as main; a set of an unknown exercise goes to `unknown` and colors nothing; drafts never arrive (they live under their own key; `readWorkouts` gives finished workouts only). The real library has no exercise without a main muscle and none that tags a muscle twice.
- **Periods**: `from` and `to` both counted; a period that starts or ends mid-week is cut correctly; a week across New Year adds up; `from` after `to` gives nothing; dates are compared as text and weeks are worked out in UTC from the date's own parts, so no time zone or clock change can move a day. The input is not changed.
- **Whole numbers**: `primarySets`, `secondarySets` and `sets` are always whole; `describe` and `legendText` never print a part set.
- **Color maths**: the module's OKLab matches my own (red 0.6280, 0.2249, 0.1258). The ramp on the reference grey is linear: L 0.651 to 0.421, C 0.024 to 0.159, hue 292 to 294, no chroma lost to sRGB. Grey to top 0.315; floor to top 0.267.
- **Overlap**: Chest and Upper Chest both at level 0.25 give no pixel stronger than 0.25 (max chroma 0.0597, expected 0.058). The result does not depend on the order drawn. Never added.
- **Mirrored views**: Side Delts sits at x 68.0 % on Front left and 31.8 % on Front right, with the same pixels painted. All eight pictures are 600 x 1200, so the layer lines up.
- **All 21 muscle groups of the library** have a shape on the figure.
- **Saved data**: `localStorage` is byte-for-byte the same before and after compute, paint and legend (many repaints); no IndexedDB database appears; the file has no storage or network call.
- **Speed** (desktop Edge, 3x pixel ratio, layer 450 x 900): `compute` for a week 0.09 ms with the library passed in, 2 ms for a year, 17 ms for five years (Node). `paint`: 2.4 ms before it yields, about 100 ms for all eight views, 60 ms to repaint 21 muscles; 12 repaints fired at once finish in 48 ms because the stale ones stop. No long task during paint. A phone will be a few times slower, still in eight separate steps.

## Must

**M1. The figure's words name a "most-trained muscle" with fewer sets than another muscle in the list.** `muscle-stimulus.js:165` (`muscleWords`), `:167-173` (`describe`), `:175-180` (`legendText`), `:95` (order).
Scenario, real library, one push day: Flat Bench Press 8 sets, Overhead Press 6, Incline Barbell Bench Press 4. Front Delts: 6 main and 12 helper, stimulus 9, level 1. Chest: 8 main, stimulus 8. The legend says "up to your most-trained muscle: Front Delts (6 sets)" and the description says "Most trained: Front Delts (6 sets), Chest (8 sets), and Side Delts (6 sets)", while the list shows Chest with 8 sets. Triceps (helper only, 18 helper sets, level 0.50) also sorts above Upper Chest (4 sets). The maths is the owner's rule working; the words hide why.
Fix:
1. `muscleWords` gives both whole counts, as `weeklySets.rowText` does: "Front Delts (6 sets, 12 more as a helper)", "Triceps (18 sets as a helper)", "Chest (8 sets)".
2. `legendText` says "the muscle with the deepest color" or keeps "most-trained" with both counts.
3. Order (my ruling): `compute` returns `muscles` in the order the list shows them, the same as `weekly-sets.js` (`byMostSets`: main sets, then helper sets, then name). `describe` and `legendText` sort by stimulus themselves. The list then never shows "6 sets" above "8 sets".
4. Add a test with this exact week.

## Should

**S1. A period the module cannot read silently becomes "all time".** `muscle-stimulus.js:65-68`. `compute(list, { from: '2026-12-07', to: '2026-12-13T23:59:59Z' })` ignores `to` and counts every later workout (measured: 14 sets, not 6); a `Date` object does the same. Track P would then show all-time colors under a "This week" heading, and nothing fails. Fix: throw a `TypeError` when `from` or `to` is given (not `null` or `undefined`) and is not `'YYYY-MM-DD'`; add a test.

**S2. Tests miss four real regressions** (each mutation passed all 15 tests):
- weeks counted from all workouts, not the period's (`:76`, `shown` changed to `workouts`). The period test uses a Monday `from` and a Sunday `to`, so a mid-week edge is never tried. Add a Wednesday-to-Tuesday period with workouts on the days just outside it, in the same weeks.
- helper sets not added across weeks (`:83`, `+=` changed to `=`). Add helper sets in two weeks.
- `max` taken from main sets, not stimulus (`:93`). Add the M1 week: `max` 9, Chest level 8/9.
- order by main sets or by stimulus (`:95`): the one order test gives the same answer under both. Pin whichever rule M1 settles.
Also `test-muscle-stimulus.cjs:73` reads `> 3 * dE / 2`, which is 1.5 times; the real ratio is 2.7. Make it `>= 2.5 *` so "lats a lot, biceps slightly" is really tested.

**S3. The "5 sets" claim is only pinned at a top of 20, and the comments overstate the ramp.** `test-muscle-stimulus.cjs:140-151`, `muscle-stimulus.js:22-26`. Add a test that states the truth at tops of 6, 12, 20 and 40 (table below) so nobody later "fixes" it by accident. In the header: the trained ramp spans 0.267 (about 13 steps the eye can tell apart on a flat patch), not 0.314 (that is grey to top); and "the order is carried by lightness alone" is true only on the reference grey (see C2).

**S4. Canvases are made and dropped on every paint; iPhone Safari may run out.** `muscle-stimulus.js:226-228`, `:256-258`, `:281-283`, `:304`. Each paint makes 16 canvases of up to 480 x 960 (about 30 MB) and leaves them to the garbage collector. Safari has a total canvas memory limit and frees dropped canvases late; a dozen quick period changes could pass it, `getContext` then returns `null`, `:260` throws and the figure stays unpainted. Not reproduced (no iPhone here). Fix: one module-level scratch canvas for the strength map and for the grey read; set `width = 0` on old layers when they are removed.

**S5. The browser check paints one exercise only.** `stim-figure.cjs` has no overlap, no mirrored view and no middle level. Changing `'lighten'` (`:262`) to an adding mode would pass every test and check. Add: two overlapping muscles at one level (no pixel stronger than that level), Side Delts on Front left and Front right, and three muscles at levels 0.25, 0.5, 1 with rising chroma.

## Could

**C1. The faint end is weaker on the front of the shorts.** Measured on the figure: one helper set at a 20-set top is 0.051 from the skin under it (biceps), visible as a faint tint in the 2x screenshot; Quads with 1 set of 20 on the dark shorts is 0.033, where only the color changes, not the lightness. If the owner finds helper-only glutes or quads too faint on the phone, give chroma its own floor (for example `C = 0.045 + 0.115 t`), which keeps lightness proportional.

**C2. Shading competes with the scale at middle levels.** `:146-151`. At t 0.5 the skin's own shading still spreads lightness from 0.45 to 0.66 (greys 100 to 210), about as wide as the whole ramp (0.27). In the back view Lower Back at level 0.5, in the spine's shadow, looks nearly as dark as Lats at 1. Chroma is what stays true (measured 0.058, 0.091, 0.127, 0.160 for levels 0.25, 0.5, 0.75, 1 whatever the grey). I rule to keep the shading (the figure still looks like a body); only correct the comment.

**C3. The default library is parsed again on every `compute`.** `:53-55`, `:64`. 3.2 ms on desktop for the 220 KB library. Keep it in a module variable, or have track P pass its own copy.

**C4. A muscle that drops out of the period keeps its color for 450 ms and then vanishes at once.** `:299-310`. The new layer fades in; the old one is not faded out.

**C5. One view that throws stops the views after it** (`:342-348`), and `paint` then rejects. Catch per view.

## Rulings

**The 5-set gap against "scale against the most-trained muscle".** OKLab distance of a 5-set gap (the whole trained ramp is 0.267; about 0.02 is the smallest step the eye sees on flat patches):

| Sets of the most-trained muscle | 5-set gap | Share of the ramp | How it looks |
| --- | --- | --- | --- |
| 6 | 0.222 | 83 % | nearly the two ends of the scale |
| 10 | 0.134 | 50 % | clearly different |
| 12 | 0.110 | 42 % | clearly different |
| 16 | 0.083 | 31 % | a moderate step |
| 20 | 0.066 | 25 % | slight |
| 40 | 0.032 | 13 % | barely there |

So with a top of 6, 6 sets against 1 looks like "far more", which it is (six times). The two sentences of the requirement cannot both hold for small tops. I keep the scale as built, for three reasons: the owner said to scale against the most-trained muscle; a fixed minimum top (say 20 sets) would leave every ordinary week pale and no muscle would ever reach "Most trained" on the legend; and a proportional scale is the one a person can explain in a sentence. The cost: on "This week", muscles 5 sets apart do not look "only slightly different". The owner should confirm (see below).

**Floor.** 0.15 is enough: every trained muscle is told apart from grey (0.048 on the reference grey, visible in the screenshots), and a helper set stays fainter than a main set until the top passes about 100 sets. Keep.

**Overlap.** Strongest wins is the right rule. Its cost: Upper Chest lies almost wholly inside Chest's shape, so with Chest at 12 sets and Upper Chest at 3 the upper chest looks as dark as the chest. Drawing the smaller shape on top would be worse (0 sets would look dark and 3 sets pale). Keep.

**Continuous ramp, not steps.** Right for "big gaps stand out, small gaps stay subtle". The 64-place lookup never merges two neighbouring set counts up to a top of 40.

## Needs at merge (files track S does not own)

- `history-page.js:131-137`: the page's own weekly listener paints amber and cyan again after the module has painted (measured: 98 spans back after one week step, drawn over the layer). Track P must drop that listener where it calls `muscleStimulus.paint`.
- `history.html` must load `muscle-stimulus.css` and `muscle-stimulus.js` after `weekly-sets.js` and `anatomy-turntable.js`; `service-worker.js:55` must list both files, or the figure has no color offline.
- Track P must never print `stimulus` or `max` (they hold part sets, such as 7.75); must pass local dates as `'YYYY-MM-DD'`; and should show `result.unknown` in words as the week summary does today.

## Decisions worth the owner's attention

1. **5 sets apart is "slight" only from a top of about 16 to 20 sets.** In a normal week it is a clear difference. Kept as built because you asked for a scale against the most-trained muscle. The other choice is a scale that never goes below a 20-set top; ordinary weeks would then look pale.
2. **Helper sets can make a muscle the darkest while another has more main sets** (Front Delts 6 and 12 helper beat Chest 8). The list will be ordered by main sets and the figure's words will give both counts (M1).
3. **On the shorts, more sets shows as more color, not darker**, because the cloth is already dark (quads, glutes, hip muscles).
4. **Where two muscles share a place on the figure, the stronger one shows** (the upper chest inside the chest).
5. **Skin shading is kept**, so a muscle in shadow looks a little darker than its sets alone would make it.
6. **The faintest tint** (one helper set in a big week) is deliberate and very light; worth a look on the phone itself.
