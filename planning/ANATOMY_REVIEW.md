# Anatomy highlight review

Reviewer: Claude, 2026-12-02. Task: Phase 6 "Review each exercise's highlights at all 8 angles" (`Vision Board/2 Roadmap/Phase 6 - Accuracy and Polish.md`). Nothing in the app was changed by the review; the fixes made on 2026-12-03 are under "Fix status" below, and what still needs artwork is under "Artwork to regenerate" at the end. Scripts are in `C:\Claude\.tools\anatomy-review\` and are read-only against the app.

## Summary

- 24 findings: **9 high, 7 medium, 8 low**.
- The biggest problems are in the shared rotating figure, so each one repeats across many exercises: in the two side views the Quads paint sits on the **hand** (40 exercises) and the Lats paint sits on the **back of the upper arm** (26 exercises); paint over the dark shorts (Quads, Adductors, Hip Flexors, Abductors) shows as a dull brown or navy smudge instead of amber or cyan (51 exercises).
- Tags on the turntable match the library tags exactly for all 211. Two original presses are missing an obvious Triceps tag.
- Every movement-figure hotspot in the 164 expansion profiles still lands on paint of the right colour. 10 in the original 47 do not.

## Fix status, 2026-12-03 (branch `stage5-anatomy-fixes`)

Everything that could be fixed in code or data is fixed; what needs new artwork is listed under "Artwork to regenerate" at the end. The senior reviewer confirmed the A15 rule on 2026-12-03; the follow-ups from that review are under "Second round" below.

**Script results, before and after** (all run against the worktree, served on port 8010 with `REVIEW_BASE`):

| Check | Before | After |
| --- | --- | --- |
| `profile-sheets.cjs`, all 211 x 8 angles: hotspot centres not on their role's colour | 22 of 4,102 | **0** of 4,164 |
| same: right colour but dull | 411 | **1** (Stiff-Legged Deadlift, Left side, Erector spinae: its baked paint, see artwork list) |
| same: centres where a mouse click opens another muscle | 40 | **0** |
| `movement-centres.cjs`: movement hotspot centres failing | 10 of 696 | **0** of 681 (15 hotspots removed on purpose, see A9 and A15) |
| `render-atlas.cjs`: regions with centre off the body or core under 90% on it | 2 of 124 | **0** of 130 |
| `audit-data.cjs`: T5 / T5b overlap predictions (now in the app's draw order) | 18 / 40 | **0 / 0** |

**Paint on skin is unchanged.** Matched centre by centre against the run before the fix (`compare-blend.cjs` in the session scratchpad, copied numbers here): on skin, mean hue 34 and 196 degrees before and after, mean chroma 177/167 before and 178/167 after, 3 of 3,053 skin centres lost more than 20 chroma. On the shorts, chroma rose from about 117 to 176 and brightness from about 118 to 177.

| ID | Outcome | How, and the check that shows it |
| --- | --- | --- |
| A1 | Fixed | `Quads` `[side]` is `[[44.6, 61.2, 2.6, 4.2]]`, the bare front of the thigh below the hand. `atlas-Quads.png`; 0 wrong centres. |
| A2 | Fixed | `Lats` has no `[side]` region (the lat is behind the arm from the side). By design, lat exercises show no Lats at the two side views: 17 lat exercises show only their secondaries there, and Straight-Arm Cable Pulldown shows nothing at Front and both sides. That is true to what can be seen from the side, so it is not a defect (senior review, 2026-12-03). `atlas-Lats.png`; the Lats/Triceps click conflict on Dumbbell Pullover is gone. |
| A3 | Fixed | `Upper Chest` `[side]` `[[41.8, 19.8, 2, 1.8]]` (the review's `[41.3, 19.6, 2.2, 1.8]` moved 0.5 inward because 14% of its core fell off the chest edge); `Chest` `[side]` `[[41, 22.6, 2.4, 2.6]]`. The 12 cyan centres and 12 click conflicts are 0. |
| A4 | Fixed, differently from the suggestion | See "A4 decision" below. Dull 411 to 1. |
| A5 | Fixed | `Tibialis anterior` `[frontQuarter]` `[[36.5, 77.7, 2.2, 6.2], [57.6, 78.4, 2.4, 6.2]]`. Both regions now fully on the shin (`atlas-coverage.json`). |
| A6 | Fixed | Triceps secondary added to Flat Bench Press and Incline DB Press (tags, `data-anatomy-muscles`, library cards, catalog). Turntable only; their movement images have no triceps paint, so no movement hotspot was added. |
| A7 | Hotspot removed; artwork listed | The cyan Glutes movement hotspot on the outer thigh is removed from `barbell-back-squat.html` (Glutes stays on the turntable, now primary). The paint itself needs a repaint; until then a `.paint-cover` greys it (second round, item 4). |
| A8 | Left; artwork listed | The hotspots sit on the faint amber that is there; moving them would not make the paint clearer. |
| A9 | Hotspots removed; artwork listed | The Biceps movement hotspots are removed from Lat Pulldown (2), Pull-Ups (1), Chest-Supported Machine Row (2), Machine High Row (2) and Bent-Over Barbell Row (2), so no tooltip calls the back of the arm "Biceps". Biceps stays on the turntable. Until repainted, a `.paint-cover` greys the cyan on the back of the arm (second round, item 4), including the unlabelled patch on the other arm of Pull-Ups. |
| A10 | Fixed | `anatomy-turntable.js` draws secondaries first, primaries last. That on its own moved 58 centres under another muscle's hotspot (a secondary's centre under a primary), so 6 regions were also tightened until no muscle's centre lies inside another muscle's region at any angle, for every pair that appears together: `Front Delts` `[front]` `pair(29.5, 20.7, 4, 4.5)`; near-side `Upper Chest` and `Chest` `[frontQuarter]` `[41, 19.6, 6, 2.4]` and `[41, 22, 6, 3.8]`; `Abs` `[side]` `[[38.8, 34.4, 2, 6.1]]`; `Obliques` `[side]` `[[42, 35.5, 1.6, 5.5]]` (widened after review to `[[42.3, 35.5, 2.2, 5.8]]`); `Quads` `[frontQuarter]` `[[36.1, 53, 5.7, 6.6], [54.7, 54, 6.8, 7]]`. 0 click conflicts in the render. |
| A11 | Fixed | Stiff-Legged Deadlift: Back Hamstrings, Glutes and Erector spinae, and Rear left/right Hamstrings and Glutes, are each split into a left and a right hotspot on their own paint (the second one `tabindex="-1"`, as the generated figure does). 0 wrong centres on that page. |
| A12 | Fixed (6), superseded (2) | Moved, with the same shift to `--area`, `--touch-area` and `--tip-y`: Overhead Press Triceps `67,32.42`, Lat Pulldown Lats `25,51.5`, Seated Row Biceps `27.33,38`, Barbell Curls Biceps `29,26.25`, Machine Chest Press Triceps `66.6,33.25`, Pec Deck Fly Front Delts `67.68,29.92`. Hack Squat and Smith Machine Split Squat Glutes were removed instead (A15). `movement-centres.cjs`: 0 failing. |
| A13 | Hotspot moved; artwork listed | Romanian Deadlift Lower Back centre `31.19,24.5`, Stiff-Legged Deadlift Erector spinae `data-hit-center="31.34,22.5"`: both now pass. The thin rim of paint still needs a repaint. |
| A14 | Left; artwork listed | Machine mechanics, drawing only. |
| A15 | Decided; confirmed by the senior reviewer 2026-12-03 | See "A15 rule" below. |
| A16 | Fixed | Front Delts secondary added to Dumbbell Flyes (turntable only; no movement paint). |
| A17 | Fixed | `Calves` moved up and `Soleus` down at rear, rear-quarter and side views (for example rear `pair(37.4, 75.5, 6.6, 6)` and `pair(38.4, 83.5, 4, 4.2)`), `Obliques` `[side]` as in A10. No centre inside the other; 0 click conflicts. |
| A18 | Fixed | Calves secondary added to Lying Leg Curl, like the other four leg curls (turntable only). |
| A19 | Left; artwork listed | No safe CSS fix: the patches are differences in the grey itself, which a filter cannot remove without flattening the rest of the figure. With the A4 lift, paint on the glutes and hamstrings now looks the same on the lighter patches as on the dark shorts; the patches still show where nothing is painted. |
| A20 | Left; artwork listed | Baked into the deadlift rotation masters. |
| A21 | Left; artwork listed | Part of the A7 repaint. |
| A22 | Fixed | New atlas region `Lower Traps` (rear `pair(47, 27.5, 2.5, 3.2)`, widened after review to `pair(46, 27, 3.5, 4)`; rear quarter `[[51.5, 28, 3.2, 3], [56, 28, 2, 2.8]]`); Cable Y Raise paints its Upper Back tag with it instead of `Traps`. `lib.cjs` maps Upper Back to it too. |
| A23 | Half fixed | `Calves` gained front `pair(41.8, 75.5, 1.6, 3.5)` and front-quarter `[[41.3, 75.5, 1.8, 3.6]]` (the inner calf). Left: Quads at the rear quarters, because the visible outer thigh there is a thin strip at the body's edge where an ellipse would fall half off the figure. |
| A24 | Fixed | The three Stiff-Legged Deadlift movement hotspots have `data-hit-center` (Hamstrings `20,47`, Glutes `17.91,31.64`, Erector as A13). The same gap on Barbell Hip Thrust (2 polygon hotspots) is fixed the same way (`49.63,56`, `73.13,52.88`). |

### A4 decision: `color` plus a lift, not `hard-light`

`hard-light` was run on all 211 profiles at all 8 angles first (sheets in `out\hardlight\`). It fixed the shorts (dull 411 to 5) but harmed the skin: on the 3,669 skin centres, brightness rose from a mean of about 216 to 250, 637 centres lost more than 20 chroma, and hue moved 2 to 3 degrees toward yellow on average. In the sheets the chest, delts and arms read as a pale, glowing yellow or ice blue instead of shaded amber or cyan, and the worst cases (light skin under two overlapping regions) went almost white.

What is used instead: each overlay keeps `mix-blend-mode: color` (true hue, the skin's own shading) and is followed by a second span, `.rotation-muscle-lift`, with the same ellipse, `mix-blend-mode: lighten` and a deep, fully saturated tone of the same hue (`#b36500` for amber, 34 degrees; `#0080af` for cyan, 196 degrees, the hues of `--amber` and `--cyan`). `lighten` keeps the brighter value per channel, so it only changes pixels darker than that tone: the near-black shorts become a clear mid amber or cyan, and lit skin, already brighter in every channel, is left exactly as before. A first try with a darker mix of the token itself (`color-mix(... 80%, black)`) kept some blue in the amber, raised the blue channel of shaded skin and lost chroma on 1,361 primary skin centres, so the lift tones have a zero channel. Results on all 211 x 8: see the table above (dull 411 to 1, skin unchanged). The app has one theme (dark, `color-scheme: dark` on every page); the figure is an isolated group (`.rotation-generated { isolation: isolate }`), so the page background never enters the blend.

### A15 rule: Glutes primary in every squat-pattern exercise

**Rule:** in a bilateral or split-stance squat, lunge, step-up or leg press, the hip extends through a large range under load, so Glutes is **primary** next to Quads. Glutes stays **secondary** only where the hips barely move under load (Leg Extension), where the legs only assist (Barbell Push Press), and in the side-to-side patterns (Cossack Squat, Barbell and Dumbbell Lateral Lunge), whose second primary is Adductors because the working hip moves mainly toward and away from the midline. Front-loaded or upright squats are not exceptions: their glute work out of the bottom is still large, and a "quad-biased" line has no clear edge (the library already had Zercher Squat, Landmine Squat and Pendulum Squat as Glutes primary).

**Changed** (Glutes secondary to primary, in the profile tags, `data-anatomy-muscles`, library card and catalog): Barbell Back Squat, Hack Squat, Leg Press, Sumo Squat, Smith Machine Split Squat, Barbell Front Squat, Dumbbell Goblet Squat, Barbell Hack Squat. The Glutes filter now lists them. Six of them (all but Sumo Squat and Barbell Front Squat) had a cyan Glutes movement hotspot on cyan paint; those hotspots are removed so no tooltip calls Glutes secondary, and the six illustrations are in the artwork list to repaint the glutes amber. Until then a `.paint-cover` greys that cyan (second round, item 4), so the figure no longer shows cyan glutes next to an amber Glutes tag. The senior reviewer confirmed the rule on 2026-12-03; Leg Press, Hack Squat and Sumo Squat also gained the Hip Extension joint action so the rule is applied in full (second round, item 2).

**Hinge family, decided 2026-12-05 (no tags changed yet):** Romanian Deadlift and Stiff-Legged Deadlift have Glutes secondary, while Dumbbell Romanian Deadlift, Smith Machine Romanian Deadlift, Single-Leg Dumbbell Romanian Deadlift and Barbell Good Morning have it primary. Ruled on the owner's behalf: Glutes becomes primary on both, by the A15 reasoning. Both have cyan glutes baked into their illustrations and the Stiff-Legged Deadlift rotation masters, so the tags change in the same change as the repaints (B13, B14, B9 under "Artwork to regenerate", first in the batch).

## Second round, 2026-12-03 (after the senior review)

The review is `C:\Claude\.tools\anatomy-review\out\review2\ANATOMY_FIXES_REVIEW.md`. Each item it raised:

1. **Keyboard and screen-reader order (must fix): fixed.** Paint spans are still appended secondaries first; hotspot buttons are now appended in the page's own order (primary first), with `style.zIndex = 1` on primaries so a click on a primary's paint still opens the primary. The sort expression is unchanged, so `audit-data.cjs` still detects it. New check `view-order.cjs`: on every page and every frame, every focusable primary hotspot comes before every secondary one. Result: 0 of 211 pages out of order (the reviewer measured 106 pages out of order on their opening frame alone before the fix).
2. **Hip Extension on Leg Press, Hack Squat and Sumo Squat (must fix): fixed.** Tag after Knee Extension, caption "Knee Extension and Hip Extension", library card, catalog.
3. **Opening view: built.** On a tie in primaries shown, a profile opens on the front or back view that shows its first-listed primary; otherwise Back, as before. `view-order.cjs` lists the pages that differ from the old rule: 28, all from Back to Front, all opening on the Quads, Chest or Front Delts they list first. The 8 A15 squats (Leg Press, Hack Squat, Sumo Squat, Smith Machine Split Squat, Barbell Back Squat, Barbell Front Squat, Dumbbell Goblet Squat, Barbell Hack Squat), 17 other squat-pattern pages that list Quads first (Dumbbell and Barbell Bulgarian Split Squat, Horizontal Leg Press, Landmine Squat, Single-Leg Leg Press, Cable Belt Squat, Pendulum Squat, Machine Belt Squat, Smith Machine Squat, Barbell and Dumbbell Walking Lunge, Barbell and Dumbbell Step-Up, Barbell Box Squat, Bodyweight Squat, Bodyweight Reverse Lunge, Zercher Squat), and Parallel Bar Dip, Barbell Push Press and Dumbbell Floor Press. Pages that list Glutes first (Barbell Reverse Lunge, Dumbbell Reverse Lunge, the hip thrusts) still open on Back. Now 97 pages open on Front and 114 on Back.
4. **Cover for unlabelled or mislabelled paint: built for 11 illustrations.** `.paint-cover` in `anatomy-rotation.css`, inside `@supports (mix-blend-mode: color)`: a grey (`#8a8a8a`) span with `mix-blend-mode: color` over the movement figure, clipped by `--cover-area` and masked by the illustration itself (`--cover-image`), so only the illustration's own pixels inside the area lose their colour and keep their shading. The areas are the paint's own outline: a script flood-fills the connected cyan from the old hotspot centre, takes its convex hull and pushes it out by 1%; where the paint ran into correctly labelled cyan, the hull is cut there (Smith Machine Split Squat at y 73% above the hamstrings, Barbell Hack Squat at x 44.8% before the forearm, Chest-Supported Machine Row at x 24.5% and Bent-Over Barbell Row at x 39.4% before the lats). Barbell Back Squat keeps the reviewer's `ellipse(6% 8% at 28% 59%)`, because its glute cyan joins the hamstring cyan. Pull-Ups covers both arms (the second arm's cyan had no hotspot). `cover-check.cjs` renders each at phone width (390 px), with and without the covers, plus close-ups, and counts changed pixels outside the covers: 0 on the figure itself for all 11, apart from anti-aliasing at the cover edges (at most 9 pixels, difference 5 or less) and on Smith Machine Split Squat 219 pixels of difference 10 or less at the top edge; the other changes are in the caption text and leader line above the figure, whose text smoothing shifts slightly once a blend layer is on the page (not visible). The close-ups show the wrong paint gone with no halo and the labelled paint next to it (hamstrings, forearm, adductors, lats) unchanged. One speck of about a pixel at phone size remains at the top edge of the Hack Squat cover. Before and after images: `C:\Claude\.tools\anatomy-review\out\cover\<id>-before.png`, `-after.png`, `-zoom-<n>-before.png`, `-zoom-<n>-after.png`. Alt texts updated where they named the covered colour (Barbell Back Squat, Smith Machine Split Squat, the three rows) or promised cyan that is no longer shown (Hack Squat, Leg Press, Lat Pulldown, Pull-Ups). Library cards, the logger and the picker use the uncovered thumbnails; their `alt` is empty and they are small, so they were left.
   - **T-Bar Row, Single-Arm Cable Row, Seated Row: not covered, hotspots kept.** On the labelled close-ups (`out\cover\rows-zoom-labelled.png`, no longer in that folder on 2026-12-05) the cyan sits on the underside or inner edge of the upper arm, against the torso, where the biceps is seen edge-on in these poses; the broad back of the arm (the triceps) is grey. That is unlike the five A9 views, where the cyan covers the back of the arm. They are on the artwork list to check when the batch is redrawn.
5. **Elbow Extension on Flat Bench Press, Incline DB Press and Machine Chest Press: added** (tag, caption, card, catalog).
6. **Wider regions: done at the reviewer's values.** `Obliques` `[side]` `[[42.3, 35.5, 2.2, 5.8]]`, `Lower Traps` rear `pair(46, 27, 3.5, 4)`. No muscle's centre lies inside another's region; scripts below.
7. **Unknown atlas name: guarded.** A name missing from the atlas paints nothing instead of stopping the figure. As the reviewer says, this cannot help a phone still holding the previous script on its first open of the new Cable Y Raise page; the next page load fixes it.
8. **Housekeeping: done.** The off-body A2 sliver suggestion is withdrawn; A2 says the side views show no Lats by design; `AGENTS.md` records the Glutes rule, the `Lower Traps` region, the lift and the covers. `anatomy-rotation-preview.html` is not linked from any page (only from the handoff notes and `verify-project.cjs`'s legacy list), so its hotspots were left as they are. `CLAUDE.md` is outside this branch's files and was not edited: after main's merge it says 4,712 local references; the count is now 4,740 (the paint covers add image references).

**Script results after the second round and the merge of main** (all 211, port 8010; outputs in `out\after2\`):

| Check | Result |
| --- | --- |
| `profile-sheets.cjs`: wrong-colour centres / dull / click conflicts | 0 of 4,164 / 1 (the same baked Stiff-Legged Deadlift centre) / 0 |
| `movement-centres.cjs` | 681 centres, 0 failing |
| `render-atlas.cjs` | 130 regions, 0 off the body |
| `audit-data.cjs` | T5 0, T5b 0 (T2 1 and T4 390 are info lines) |
| `view-order.cjs` (new) | 0 pages with a secondary before a primary in tab order; 28 opening views changed, as listed |
| `cover-check.cjs` (new) | 11 pages, covers change only the paint inside them |
| Skin paint against the first baseline | unchanged (hue 34 and 196, chroma 178 and 167; 3 of 3,053 centres lost over 20 chroma) |
| `node tools/verify-project.cjs` | PASS, 211 profiles, 4,740 local references, 29 + 18 + 11 + 18 + 7 + 21 + 25 tests |

## How the figure is built (what the user sees)

- **Movement figure** (left): one illustration per exercise (`<id>-movement*.webp`) with the paint baked into the image. Its hotspots are `<button class="muscle-hit">` elements written in each profile page, with `data-hit-center` and a `--area` clip shape in percent of the image.
- **Rotating anatomy figure** (right): built at load time by `anatomy-turntable.js` from the page's `data-anatomy-muscles` list (for example `[["Front Delts","Primary"],["Triceps","Secondary"]]`).
  - 8 frames from 5 shared images: Back, Rear left, Left side, Front left, Front, then Front right, Right side and Rear right, which are the quarter and side images mirrored. The images are `deadlift-rotation-rear.webp`, `-rear-quarter.webp`, `-side.webp`, `-front-quarter.webp` and `anatomy-model-front.webp`, shown through `filter: grayscale(1)`.
  - Paint is a CSS ellipse per atlas region (`.rotation-muscle-overlay` in `anatomy-rotation.css`): a radial gradient in amber or cyan with `mix-blend-mode: color`. The hotspot is an ellipse button with the same centre and radii, so its centre is always the centre of the paint.
  - The regions come from one shared `atlas` in `anatomy-turntable.js` (24 muscles, 124 regions, coordinates in percent: centre x, centre y, radius x, radius y). `Glutes` and `Lower Back` are aliases. Tag `Upper Back` is painted as `Traps`, `Upper Traps` or `Rhomboids`; `Calves` as `Calves` and/or `Soleus`.
  - Later entries in `data-anatomy-muscles` are drawn on top of earlier ones, both paint and hotspot.
  - Stiff-Legged Deadlift is the one exception: its 8 frames are hand-written in the page and use the deadlift images with their own baked paint, not the atlas.
- So the turntable for 210 exercises is the shared atlas plus each page's muscle list. Reviewing the atlas at all 8 angles, then checking every page's list and every rendered hotspot centre, covers what every user sees.

## Scope: what had not been reviewed at 8 angles

- I read `planning/EXPANSION_REVIEW.md`. That review checked tags, links, equipment and the **movement illustration** of each of the 164 expansion profiles, by eye and with a hotspot-centre script. It did not review the rotating figure at its 8 angles: the only turntable checks were the P1 render of the new Hip Flexors and Tibialis regions in two profiles.
- The original 47 profiles are not in that review at all (identified as library profiles not listed in `planning/exercise-expansion.json`; this matches the 47 in `handoff/EXERCISE_INVENTORY.json`).
- So: **no exercise's rotating figure had been reviewed at all 8 angles, and the original 47's movement figures had not been reviewed in the expansion pass.**

## Method

1. Read `anatomy-turntable.js`, `anatomy-rotation.js`, `anatomy.js`, `anatomy-rotation.css`, `styles.css` (hotspot rules) and the Arnold Press and Stiff-Legged Deadlift pages.
2. **Data audit, all 211** (`audit-data.cjs`): profile tags against the library card, turntable list against tags and roles, atlas names, per-angle paint, and overlaps where a later overlay or hotspot covers an earlier hotspot's centre.
3. **Atlas review, every region at all 8 angles** (`render-atlas.cjs`, `atlas-labels.cjs`): each muscle rendered across the 8 frames with the app's own CSS, plus labelled close-ups of each base view, checked by eye; and a script check that each region's centre and solid core sit on the figure.
4. **Rendered check, all 211 profiles x 8 angles** (`profile-sheets.cjs`): loads each real profile, lays the 8 frames side by side, screenshots them and reads the colour the page actually shows under all 4,102 hotspot centres. It reports centres that are not amber or cyan to match their role, centres that are the right hue but too dark to read, and centres where a mouse click opens a different muscle.
5. **Movement figures, all 211** (`movement-centres.cjs`): samples a 9 x 9 block of each illustration under every movement hotspot centre (696), and for misses finds the nearest solid paint.
6. **By eye**: the 8-angle sheets of all 47 originals and 24 sampled expansion profiles; the movement illustrations of all 47 originals with hotspot markers (`movement-sheets.cjs`), with zoomed crops of every miss and of the machines (`zoom.cjs`).
7. **Spot checks of the big claims**: Quads on the hand (Barbell Back Squat, Leg Press, Barbell Push Press, Dumbbell Lateral Lunge), Lats on the arm (Lat Pulldown, Dumbbell Pullover, Pull-Ups, Plate-Loaded Low Row), dull shorts paint (Barbell Back Squat, Standing Cable Hip Adduction, Copenhagen Plank), each confirmed by eye on the real page render.
8. **Fix trials** in the headless page only: proposed atlas regions (`atlas-labels.cjs` with `OVERRIDE`) and overlay blend modes (`blend-test.cjs`). The fixes below marked "tested" were rendered and checked.

The 24 sampled expansion profiles (turntable, all 8 angles): Cable Curl, Conventional Barbell Deadlift, Machine Incline Chest Press, Wall Tibialis Raise, Chin-Up, Dumbbell Reverse Fly, Cable Front Raise, Machine Back Extension, Copenhagen Plank, Hanging Knee Raise, Barbell Power Clean, Cable Y Raise, Machine Standing Calf Raise, Dumbbell Suitcase Carry, Multi-Hip Machine Abduction, Barbell Push Press, Smith Machine Calf Raise, Plate-Loaded Low Row, Pike Push-Up, Dumbbell Lateral Lunge, Machine Rotary Torso, Single-Leg Dumbbell Romanian Deadlift, Landmine Rotation and Barbell Hack Squat. They cover every muscle group in the atlas and all 7 equipment types.

## Findings

Severity: wrong anatomy or wrong tag = high; hotspot centre off its paint = medium; cosmetic = low. Mechanics problems are rated medium unless they are clearly impossible. "Turntable" means the rotating figure, "movement" the exercise illustration. Atlas coordinates are `[centre x, centre y, radius x, radius y]` in percent.

### High

| ID | Exercise | Angle(s) | Check failed | What is wrong | Exact fix |
| --- | --- | --- | --- | --- | --- |
| A1 | All 40 with Quads (for example Barbell Back Squat, Leg Press, Leg Extension, every squat and lunge, Barbell Push Press, Barbell Power Clean) | Left side, Right side | Paint on right anatomy | The Quads ellipse `[45, 53.6, 4.7, 8.3]` sits on the hand hanging at the thigh, so the brightest amber (or cyan) on the figure is the fingers. | `anatomy-turntable.js`, `Quads`, `[side]`: `[[44.6, 61.2, 2.6, 4.2]]` (front of the bare lower thigh, below the hand). Tested. |
| A2 | All 26 with Lats (Lat Pulldown, Pull-Ups, every row, Dumbbell Pullover, Machine Pullover, Barbell Rollout and others) | Left side, Right side | Paint on right anatomy | The Lats ellipse `[59.1, 28.1, 2.2, 5.3]` sits on the back of the upper arm, which is the triceps. Next to the cyan biceps on the front of the arm it reads as an arm exercise. In Dumbbell Pullover it also covers the Triceps hotspot. | `anatomy-turntable.js`, `Lats`: delete the `[side]` entry; the lat is hidden behind the arm in this view. (A sliver was suggested here at first; it is off the body, centre alpha 0 and 7% of its core on the figure, so it is withdrawn.) |
| A3 | 9 with Upper Chest (Incline DB Press, Machine Incline Chest Press, Incline Barbell Bench Press, Smith Machine Incline Press, Low-to-High Cable Fly, Incline Dumbbell Fly, Cable Front Raise, Dumbbell Front Raise, Half-Kneeling Landmine Press) and 19 with Chest | Left side, Right side | Paint on right anatomy; paint matches tags | Upper Chest `[44.4, 19.8, 3.2, 2.5]` sits on the front deltoid, almost on top of Front Delts `[45.6, 19.8, ...]`; Chest `[42.7, 21.9, 3.8, 3.3]` sits on the delt and arm junction rather than the pec. Because the two overlap, the 6 incline presses and flies show **cyan** at the Upper Chest (primary) centre, and the 3 front raises show cyan at the Front Delts (primary) centre (12 wrong-colour centres, confirmed in the render). | `anatomy-turntable.js`: `Upper Chest` `[side]`: `[[41.3, 19.6, 2.2, 1.8]]`; `Chest` `[side]`: `[[41, 22.6, 2.4, 2.6]]`. Tested; this also clears the side-view overlap with Front Delts. |
| A4 | 51 with Quads, Adductors, Hip Flexors or Abductors (worst: Hip Adduction Machine, Standing Cable Hip Adduction, Copenhagen Plank, Standing Cable Hip Flexion, Multi-Hip Machine Hip Flexion, Hip Abduction Machine) | Front, Front left, Front right (Abductors at all 8) | Paint matches tags | `mix-blend-mode: color` on the near-black shorts gives dark brown (about `120,70,1`) for amber and dark navy (about `1,82,113`) for cyan. The script finds 411 hotspot centres of the right hue but too dark to read, all on the shorts. For an adductor-only or hip-flexor-only exercise the figure shows no clear highlight at any angle. Glutes and Hamstrings escape this only because the rear images carry lighter baked patches there (A19). | `anatomy-rotation.css`, `.rotation-muscle-overlay`: change `mix-blend-mode: color` to `mix-blend-mode: hard-light`. Tested on Barbell Back Squat, Standing Cable Hip Adduction and Lat Pulldown: shorts paint reads as amber or cyan and skin paint stays natural. Re-run `profile-sheets.cjs` on all 211 afterwards and check that the "dull" count is near 0 and skin still looks right at all angles. |
| A5 | Wall Tibialis Raise, Cable Ankle Dorsiflexion, Machine Tibialis Raise | Front left, Front right | Paint on right anatomy; hotspot centre on paint | The first Tibialis region `[31.8, 77.7, 3.1, 6.4]` hangs off the outside of the near shin: its centre is on the background (alpha 0) and only 14% of its core is on the body. | `anatomy-turntable.js`, `Tibialis anterior`, `[frontQuarter]`: `[[36.5, 77.7, 2.2, 6.2], [57.6, 78.4, 2.4, 6.2]]`. Tested. |
| A6 | Flat Bench Press, Incline DB Press | all | Tag error | Neither has Triceps, although every other press in the library (Dumbbell Bench Press, Machine Chest Press, Incline Barbell Bench Press, Decline Barbell Bench Press, Push-Up and others) has Triceps as secondary. | In `flat-bench-press.html` and `incline-db-press.html`: add the Triceps secondary tag after Front Delts (same markup as `machine-chest-press.html`), add `["Triceps","Secondary"]` to `data-anatomy-muscles`, add the tag to both cards in `library.html`, then `node tools/build-exercise-catalog.cjs` and `node tools/verify-project.cjs`. The movement images have no triceps paint, so either leave Triceps off the movement figure (the turntable shows it) or repaint. |
| A7 | Barbell Back Squat | movement | Paint on right anatomy | Glutes cyan is painted on the outer side of the left thigh and hip in this front-quarter view; the glutes face away. This is the same fault as R9 on the Front Squat. | Repaint `barbell-back-squat-movement.png` without the outer-thigh cyan and remove the Glutes movement hotspot from `barbell-back-squat.html` (Glutes stays on the turntable), as was done for R9. Then `node tools/make-images.cjs`. |
| A8 | Hip Abduction Machine | movement | Paint matches tags | Abductors is the only tag, and the amber is a faint glow at the waistband on each hip; both hotspots sit at its edge. Same fault as R5 and R38. | Repaint `hip-abduction-machine-movement.png` with a clear amber gluteus medius patch on the upper outer hip of each leg, move both Abductors hotspots in `hip-abduction-machine.html` onto it, then `node tools/make-images.cjs`. |
| A9 | Lat Pulldown, Pull-Ups, Chest-Supported Machine Row, Machine High Row, Bent-Over Barbell Row | movement (rear views) | Paint on right anatomy | The cyan "biceps" sits on the back or outer edge of the upper arm, which from behind is the triceps. Same fault as R58 and R55 (fixed as required) and R26 (left optional); rated high here by the brief's rule, but the owner may treat it like R26. | Repaint the five movement PNGs with grey arms and remove their Biceps movement hotspots, keeping Biceps on the turntable, as was done for R58. Then `node tools/make-images.cjs`. |

### Medium

| ID | Exercise | Angle(s) | Check failed | What is wrong | Exact fix |
| --- | --- | --- | --- | --- | --- |
| A10 | Cable Front Raise, Dumbbell Front Raise, Half-Kneeling Landmine Press; Cable Y Raise; Standing Cable Hip Flexion, Multi-Hip Machine Hip Flexion | Front left/right (front raises); Front (Y raise); Front left/right (hip flexion) | Hotspot centre on paint | Overlays and hotspots are drawn in list order, so a secondary listed after a primary sits on top of it. A mouse click on the primary's centre opens the secondary: Front Delts opens Upper Chest; Side Delts opens Front Delts; Hip Flexors opens Quads. Phones are not affected, because a touch picks the nearest centre. | `anatomy-turntable.js`, before `const views = frames.map(...)`: build from `muscles` sorted with Secondary first and Primary last, for example `const ordered = [...muscles].sort((a, b) => (a[1] === 'Primary') - (b[1] === 'Primary'));`, and pass `ordered` to `buildFrame`. Keep the initial-view logic as it is. |
| A11 | Stiff-Legged Deadlift | Back, Rear left, Rear right | Hotspot centre on paint | Its hand-written frames use one hotspot spanning both legs or both sides of the spine, so the centres fall on the midline: Hamstrings on the gap between the thighs, Lower Back between the two cyan stripes. Both read grey. | In `stiff-legged-deadlift.html`, split each of these into a left and a right hotspot, each centred on its own paint (for example Back: Hamstrings about `40.5,57.8` and `59.5,57.8`; Erector about `46.2,34.9` and `53.8,34.9`). Alternatively move the page to `data-anatomy-muscles` like the other 210, accepting the generic atlas paint. |
| A12 | Overhead Press, Lat Pulldown, Seated Row, Hack Squat, Barbell Curls, Machine Chest Press, Pec Deck Fly, Smith Machine Split Squat | movement | Hotspot centre on paint | One hotspot centre each sits off or on the edge of its paint. Overhead Press Triceps `68.5,33` is on the background beside the arm; Hack Squat Glutes `42.5,55`, Barbell Curls Biceps `28,26` and Machine Chest Press Triceps `66.67,32.6` are on grey; the other four are on paint edges (34 to 38 of 81 pixels). | In each page, change that button's `data-hit-center`, and the centre inside its `--area`, `--touch-area` and `--tip-y`, to the nearest solid paint found by the script: Overhead Press Triceps (the right-hand one) `67,32.42`; Lat Pulldown Lats (the left one) about `25,51.5` (the script's nearest passing point is `23.9,51.5`, but the figure's edge is close); Seated Row Biceps `27.33,38`; Hack Squat Glutes `41.83,55.24`; Barbell Curls Biceps `29,26.25`; Machine Chest Press Triceps `66.6,33.25`; Pec Deck Fly Front Delts `67.68,29.92`; Smith Machine Split Squat Glutes `46.24,69.25`. Re-run `movement-centres.cjs`. |
| A13 | Romanian Deadlift, Stiff-Legged Deadlift | movement | Paint on right anatomy; hotspot centre on paint | Lower Back is a thin cyan rim along the whole back outline from the hips to the shoulder blades, and the hotspot sits on that rim at mid-back (`31,24` RDL; polygon centre about `31.1,22` SLDL), mostly on background. The lumbar area just above the glutes is not distinct. Same fault as R1 and R51. | Repaint both PNGs with a short cyan patch on the lumbar erectors just above the glutes, put the Lower Back / Erector spinae hotspot inside it, and give the SLDL buttons `data-hit-center`. Minimum without repainting: RDL `31.19,24.5`, SLDL `31.34,22.5`. |
| A14 | Seated Calf Raise | movement | Machine mechanics | The knee pad links to a lever whose pivot sits between the pad and the plate horn, so the plates would lift the pad (a seesaw, as in R21) rather than press it down. | Redraw `seated-calf-raise-movement.png` with the load pressing the pad down: the plates between the pivot and the pad, or the pivot at the far end beyond the plates. |
| A15 | Barbell Back Squat, Hack Squat, Leg Press, Sumo Squat, Smith Machine Split Squat (also Barbell Front Squat, Dumbbell Goblet Squat, Barbell Hack Squat) against 19 squats, lunges, step-ups and leg presses tagged Glutes primary | all | Tag error (consistency) | The same movement pattern has Glutes as secondary in these 8 and as primary in Smith Machine Squat, Horizontal Leg Press, Bodyweight Squat and most lunges. The Glutes filter ("primarily target Glutes") therefore lists Bodyweight Squat but not Barbell Back Squat. | **Owner decision.** Pick one rule (for example Glutes primary for full-depth squats, lunges and leg presses; secondary for front-loaded, quad-biased squats) and apply it in the profile tags, `library.html` cards and `data-anatomy-muscles`; then rebuild the catalog. |
| A16 | Dumbbell Flyes | all | Tag error | Front Delts is missing; every other fly (Pec Deck Fly, Standing Cable Fly, High-to-Low and Low-to-High Cable Fly, Incline Dumbbell Fly) has it as secondary. | Add Front Delts secondary to `dumbbell-flyes.html` (tags and `data-anatomy-muscles`) and its `library.html` card, rebuild the catalog. |

### Low

| ID | Exercise | Angle(s) | Check failed | What is wrong | Exact fix |
| --- | --- | --- | --- | --- | --- |
| A17 | Machine Standing Calf Raise; Dumbbell Suitcase Carry | Back, Rear left/right, sides; Left and Right side | Hotspot centre (mouse only) | Same-role overlaps: the Calves centre lies inside the Soleus hotspot, so a click there opens "Soleus" with its bent-knee description; in side views the Obliques centre lies inside the Forearms hotspot. | `anatomy-turntable.js`: move `Calves` up and `Soleus` down so they no longer contain each other's centre (for example rear `Calves` `pair(37.4, 75.5, 6.6, 6)`, rear `Soleus` `pair(38.4, 83.5, 4, 4.2)`, and the same shift at the side and rear-quarter views); `Obliques` `[side]`: `[[42.5, 35, 2.5, 6]]`. Check with `atlas-labels.cjs`. |
| A18 | Lying Leg Curl | all | Tag consistency | No Calves secondary, while Seated, Kneeling, Standing Machine and Standing Cable Leg Curl all have it. | Add Calves secondary to `lying-leg-curl.html` and its card, or remove it from the others; rebuild the catalog. |
| A19 | All 210 atlas-based exercises | Back, Rear left, Left side, Right side, Rear left/right | Cosmetic | The rear, rear-quarter and side images are the deadlift's painted images. Through the grayscale filter the old paint shows as lighter patches on the shorts (glutes, upper hamstrings) and faint lumbar stripes on every exercise. | Make unpainted grayscale versions of the three images (for example `anatomy-model-rear.webp`, `-rear-quarter.webp`, `-side.webp`) and point `frames` in `anatomy-turntable.js` at them; keep the painted ones for the Stiff-Legged Deadlift page. Re-check A4 afterwards, because rear Glutes and Hamstrings paint will then sit on dark shorts too. |
| A20 | Stiff-Legged Deadlift | Back, Rear left/right | Cosmetic | The baked hamstring amber stops at the shorts hem; the bare back of the thigh down to the knee is grey. | Extend the amber to just above the knee in the deadlift rotation masters if they are redrawn. |
| A21 | Barbell Back Squat | movement | Paint on right anatomy (minor) | Hamstrings cyan runs along the underside of both thighs, which a camera above the front cannot really see. | Drop it when A7 is repainted; keep Hamstrings on the turntable. |
| A22 | Cable Y Raise | Back, Rear left/right | Paint on right anatomy (minor) | Upper Back is painted with the `Traps` region, centred high near the neck, while the Y raise mainly works the lower traps. | Optional: add a `Lower Traps` atlas region (rear about `pair(46, 27, 3.5, 4)`) and use it here. |
| A23 | Exercises with Calves or Quads | Front, Front left/right (Calves); Rear left/right (Quads) | Coverage (minor) | The atlas has no Calves region at the front views although the inner calf shows, and no Quads region at the rear quarters although the near outer thigh shows. Not wrong, just blank. | Optional atlas additions; check with `atlas-labels.cjs`. |
| A24 | Stiff-Legged Deadlift | movement | Hotspot data | The 3 movement hotspots use polygons with no `data-hit-center`, so the phone "nearest centre" choice in `anatomy.js` skips them. | Add `data-hit-center` to each (see A13 for the Erector value). |

### Known, left open (from the expansion review, not re-reported)

R15 (dip uprights), R26 (Neutral-Grip Pulldown near-arm cyan), R29 (belt-squat chain angle), R34 (reverse-crunch pulley height, glute-kickback sneakers, GHR footplate), R46 (side-plank upper oblique, Copenhagen foot), R54 (goblet-squat glute wrap) and L2 (amber tone).

Checked again on 2026-12-03 (stage 5 polish) for anything code or data could fix:
- **R54 is done**: the goblet-squat glute wrap is under the A15 paint cover in `dumbbell-goblet-squat.html`, and its repaint is in "Artwork to regenerate".
- **R26's other two items were already done** (Cable Rear Delt Fly hotspot, Single-Leg Leg Press glute). The Neutral-Grip Lat Pulldown arm is a judgment on the picture ("confirm it, or drop it") like A9; no cover was added, so the owner can decide. Its brief is below.
- **R15, R29, R34 (all three), R46 (both), L2** are drawing faults only: the paint, tags, hotspots and text match the tags. The Cable Reverse Crunch's words describe the right exercise (a low pulley), so the picture changes, not the words. Briefs are below under "Artwork to regenerate".

Also known non-defects: colour stored in fully transparent pixels, and style drift in the generated figures (the originals' sneakers and faces).

## Exercises reviewed and found clean

"Clean" means no high or medium finding on either figure. All of them still share the low cosmetic A19 at the rear and side angles; three also have one other low item, noted in brackets.

**Original (fully reviewed, 18):** Barbell Hip Thrust, Lateral Raise, Face Pulls, Lying Leg Curl (A18), Cable Kickbacks, Skullcrushers, Tricep Pushdowns, Machine Shoulder Press, Reverse Pec Deck, Seated Leg Curl, Machine Preacher Curl, Single-Arm Cable Lateral Raise, Overhead Cable Triceps Extension, Cable Crunch, Cable Wood Chop, Barbell Shrug, Barbell Wrist Curl, Calf Raises.

The other 29 originals each have at least one high or medium finding above: most through A1 to A4 at the atlas level, and the rest through A5 to A16.

**Expansion (81):** Machine Standing Calf Raise (A17), Dumbbell Suitcase Carry (A17), Cable Curl, Cable Pull-Through, Cable Pallof Press, Machine Lateral Raise, Dumbbell Hammer Curl, Nordic Hamstring Curl, Cable Wrist Extension, Machine Back Extension, Machine Ab Crunch, Dumbbell Side Bend, Dumbbell Reverse Fly, Dumbbell Seated Calf Raise, Dumbbell Overhead Triceps Extension, Dumbbell Romanian Deadlift, Seated Dumbbell Shoulder Press, Dumbbell Curl, Barbell Good Morning, Kneeling Machine Leg Curl, Machine Hip Thrust, Cable Bayesian Curl, Bodyweight Glute Bridge, Front Plank, Prone Trunk Extension, Barbell Glute Bridge, Barbell Standing Calf Raise, Cable Rear Delt Fly, Rope Hammer Curl, Barbell Seated Calf Raise, Barbell Rear Delt Row, Machine Donkey Calf Raise, Smith Machine Hip Thrust, Dumbbell Triceps Kickback, Dumbbell Farmer Carry, Pike Push-Up, Wide-Grip Seated Cable Row, Cable Rear Delt Row, Cable Upright Row, Cable Shrug, Reverse Cable Curl, Single-Arm Cable Triceps Pushdown, Cable Triceps Kickback, Cable Reverse Crunch, Machine Glute Kickback, Glute-Ham Raise, Reverse Hyperextension, Cable Standing Calf Raise, Standing Cable Leg Curl, Cross-Body Cable Triceps Extension, Cable Side Bend, Dumbbell Wrist Extension, Arnold Press, Barbell Wrist Extension, Reverse Barbell Curl, Barbell Preacher Curl, Machine Rotary Torso, Leg Press Calf Raise, Smith Machine Calf Raise, Machine Shrug, Machine Overhead Triceps Extension, Barbell Upright Row, Seated Barbell Overhead Press, Standing Barbell Triceps Extension, Landmine Rotation, Dumbbell Shrug, Incline Dumbbell Curl, Dumbbell Concentration Curl, Dumbbell Preacher Curl, Dumbbell Zottman Curl, Dumbbell Lying Triceps Extension, Dumbbell Single-Leg Calf Raise, Sliding Leg Curl, Reverse Crunch, Overhead Cable Curl, Cable Wrist Curl, Smith Machine Romanian Deadlift, Dumbbell Hip Thrust, Barbell Rack Pull, Plate-Loaded Gripper, Standing Machine Leg Curl.

For expansion profiles, "clean" rests on the script checks (tags, atlas use, every rendered turntable centre, every movement centre) plus the atlas review. Of these 81, 9 were also among the 24 viewed by eye at all 8 angles.

## Coverage

- **Fully reviewed, 47 originals**: rotating figure at all 8 angles by eye and by script, movement figure by eye (with zoomed crops of every miss and every machine) and by script, tags by hand.
- **All 211 at the atlas level**: every atlas region at every angle reviewed by eye; every page's muscle list checked against its tags; all 4,102 rendered turntable hotspot centres and 696 movement hotspot centres checked by script.
- **Sampled, 24 of the 164 expansion profiles**: turntable at all 8 angles by eye. Their movement figures were not re-reviewed by eye, since the expansion review did that; the centre script re-checked all of them (0 misses).

## What I could not check, and why

- **Real phones** (drag against scroll, pinch zoom, finger-sized taps): the headless browser emulates widths, not touch. The A10 and A17 tap conflicts are mouse-only by code reading (`muscleAt` in `anatomy.js` picks the nearest centre on touch); a phone test should confirm.
- **Whether `hard-light` (A4) looks right on every exercise and angle**: tested on three profiles only. Re-run `profile-sheets.cjs` on all 211 after the change.
- **Machine High Row lever**: as a flat drawing the pivot, plate horn and handle positions are hard to judge; I read it as resisting and did not report it.
- **Anatomy depth**: the atlas uses simple ellipses, so a region is "right" when it sits on the visible muscle belly at that angle. Exact muscle borders were not judged.
- **The 164 expansion movement illustrations by eye**: covered by the expansion review on 2026-11-29 and not repeated, beyond the script re-check and the samples above.

## Scripts (re-run after fixes)

In `C:\Claude\.tools\anatomy-review\`. All are read-only against the app and write only to `out\`. The browser ones need the app served on port 8000 (`node tools/serve.cjs` from the app folder) and use `harness.cjs`, a copy of `..\browser-checks\cdp.cjs` that also lets a script take clipped screenshots. In PowerShell set options first, for example `$env:PROFILES='all'; node harness.cjs profile-sheets.cjs`.

| Script | What it does | Run |
| --- | --- | --- |
| `audit-data.cjs` | Tags against cards, turntable list against tags and roles, atlas names, per-angle overlap predictions (T5, T5b). | `node audit-data.cjs` (add `--json out\audit-data.json`, `--all` for info lines) |
| `profile-sheets.cjs` | Renders real profiles at all 8 angles; colour under every hotspot centre; dull paint; click conflicts. | `$env:PROFILES='all'` (or ids), optional `$env:SHEETS='0'`; `node harness.cjs profile-sheets.cjs` |
| `movement-centres.cjs` | 9 x 9 colour sample under every movement hotspot centre, with the nearest solid paint for misses. | `node harness.cjs movement-centres.cjs` |
| `render-atlas.cjs` | One sheet per atlas muscle at all 8 angles; centre and core-on-body check for every region. | `node harness.cjs render-atlas.cjs` (optional `$env:ATLAS_ONLY='Quads,Lats'`) |
| `atlas-labels.cjs` | Labelled close-ups of each base view; trial regions with `OVERRIDE`. | `$env:VIEWS='Left side'; $env:CROP='25,10,75,62'; $env:OVERRIDE='{"Quads":{"Left side":[[44.6,61.2,2.6,4.2]]}}'; node harness.cjs atlas-labels.cjs` |
| `blend-test.cjs` | Compares overlay blend modes on three profiles (page CSS injected in the headless page only). | `node harness.cjs blend-test.cjs` |
| `movement-sheets.cjs`, `zoom.cjs`, `compose.cjs`, `probe.cjs` | Contact sheets of illustrations with markers, zoomed crops, 4-to-a-page packs of the 8-angle sheets, raw pixel probe. | `$env:GROUP='original'` or `$env:IDS=...`; `$env:CROPS='id:x:y:half;...'`; `$env:PROBE='file.webp:x:y'` |
| `view-order.cjs` | Tab order of the rotating figure's hotspots (primary before secondary) on every page and frame, and the view each page opens on against the old tie rule. | `node harness.cjs view-order.cjs` |
| `cover-check.cjs` | Movement figures at phone width with and without their `.paint-cover` spans, close-ups, and changed pixels outside the covers. | `$env:IDS='leg-press,hack-squat'; node harness.cjs cover-check.cjs` (`NOCOVER=1` and `ZOOM=x,y,half` to judge paint) |
| `list.cjs`, `affected.cjs`, `survey.cjs`, `lib.cjs` | Tag listing, exercises per atlas muscle, name survey, shared parsers. | `node list.cjs original`, `node affected.cjs "Quads" "Lats"` |

Expected results once fixed: `profile-sheets.cjs` with 0 wrong-colour centres, 0 click conflicts and a dull count near 0; `movement-centres.cjs` with 0 failing; `render-atlas.cjs` with 0 regions off the body.

To run them against another copy (a worktree): `$env:WORKOUT_APP='C:/Claude/.worktrees/<name>'` makes the scripts read that copy's files, and `$env:REVIEW_BASE='http://127.0.0.1:8010'` makes `harness.cjs` load pages from a server on that port instead of the hardcoded 8000 (the default is unchanged). `render-atlas.cjs` and `atlas-labels.cjs` draw the overlay span only, not the lift added for A4, so paint on the shorts looks dull there; `profile-sheets.cjs` loads the real pages and shows what the user sees. `audit-data.cjs` follows the app's draw order (secondaries first) when `anatomy-turntable.js` sorts. The 2026-12-03 outputs are in `out\baseline\` (before), `out\hardlight\` and `out\lift\`, `out\lift2\` (A4 trials) and `out\after\` (after); `out\before-review\` keeps the review's own outputs.

## Artwork to regenerate

Briefs checked and completed 2026-12-05 (branch `followups`), then reviewed the same day (`planning/ARTWORK_BRIEFS_REVIEW.md`) and corrected here. Every file name, size, page, alt text and hotspot below was read from the files themselves: the master's size from the PNG header in `C:\Claude\Workout app` (all 8-bit RGBA), the served copy's size from the WebP header in the repo, the rest from each page's movement `<figure>`. Nothing has been generated yet.

| Group | Briefs | Image files |
| --- | --- | --- |
| **Required batch**, in this order: B21's code-only step, then B13, B14, B9, then the rest | B1 to B9, B11, B13, B14, B20, B21 | 24: 21 edits of existing masters and 3 new files (B13) |
| Checked, no change | B10, B12 | 4 (the three rows, the deadlift front quarter) |
| Later, after the required batch is done and checked, B17 first | B15, B16, B17, B18, B19 (Copenhagen Plank only) | 6 |
| Withdrawn | B19 (Side Plank) | 1 |

### What's needed to do them

**Who or what makes them.** An image editor used by a person (Photoshop, Affinity Photo, Krita or GIMP), or an AI image tool used **only as masked inpainting on the existing master**, never as a fresh generation: a new picture moves the figure, so every hotspot, cover and leader line on the page would be wrong. The one exception is B13, three new images that must match an existing camera exactly. Decided 2026-12-05: in-place edits over regeneration, because the pages' hotspots are percentages of the current pictures and most briefs only recolour or redraw one area.

**By kind of work** (which decides who or what can do each one):
- Recolour only, exact in any editor with a hue change on a selection, no drawing: B3, B4, B5, B6, B20, and the glutes of B9 and B14.
- Paint to plain grey: B1, B2, B8, B21.
- New paint on a muscle: B7, B9 (lumbar patch), B14 (hamstrings, lumbar).
- Paint out and rebuild the surface underneath: B13.
- Equipment redraw: B11 (the largest required redraw), then the later B15 to B18.

**What must be installed:** Node, and Microsoft Edge or Google Chrome (`make-images.cjs` and both test harnesses run it headless). Nothing else.

**Style references.** The master being edited is its own reference: match its line weight, grey skin shading, lighting and the flat light-grey machines. For the paint, look at correct paint in the same batch, for example `hack-squat-movement` (amber quads), `copenhagen-plank-movement` (amber obliques), `machine-high-row-movement` (amber lats, cyan traps). Colours: amber `#ffb34d` for a primary muscle, cyan `#4dc7f5` for a secondary one (the app's `--amber` and `--cyan`), laid over the muscle so the grey shading still shows through, as in the existing paint. For B13 the references are the current `deadlift-rotation-*.png` and `anatomy-model-front.png` masters (same model in a grey tank top and dark shorts, barefoot, no hair).

**Rules for every image.**
- Work on a copy. Before editing, copy the current master out of the repo (for example to `C:\Claude\.tools\anatomy-review\out\masters-before\`), so the old one can be compared and restored.
- Keep the master's exact pixel size (given per image), PNG, RGBA with its transparent background, sRGB. The page's `<img width height>` is the master's size and the figure's layout ratio (`--movement-ratio` on the page) comes from it, so a different size breaks the layout.
- Keep the drawing's top and bottom edges where they are. Each page's `--movement-content` and `--movement-bottom` are the height and bottom edge of the opaque drawing as a share of the image (Hack Squat: opaque rows 46 to 1189 of 1199 give `0.954128` and `0.992494`), and they line the two figures up. If an edit must move them (B11, and the later B15, B17 and B18 are the ones that could), work the two values out again for that page and check the figures still match in height and baseline.
- Change only inside the named area. Every other pixel stays identical, so the other paint, the hotspots and the covers still line up. Check it with a pixel difference of old against new (any image tool): every changed pixel must sit inside the named area.
  - The named area: for B2 to B6 and B8, the page's own `--cover-area` shape (16 spans on 11 pages). For B1, the cover `ellipse(6% 8% at 28% 59%)` plus the two thigh undersides; all cyan in that master lies inside x 25.6 to 58.9 %, y 52.0 to 68.7 %, and all of it goes. For B11, x 52 to 100 %, y 42 to 82 %. For B7, B9, B13, B14, B20 and B21, the area is drawn as part of the edit: record its box in percent in "Fix status" and check the difference against it.
  - If an AI tool returns a whole picture, take only the pixels inside the named area from its result and put them over the original master at the master's size. Outside the area keep the original pixels and the original transparency. A re-encoded whole picture never passes the difference check.
- Keep the file name. Decided 2026-12-05: same name, because the pages, the library card, `exercise-catalog-data.js` and `thumbs/offline-images.json` all name the file, and the offline worker serves pictures from its saved copy first and refreshes it in the background. So for one view a phone can show the new page (no cover, the "Glutes, primary" hotspot) over the old picture; the next view corrects itself. Acceptable.
  - Only if a brief turns into a full redraw that moves the figure, give it the next `-vN` name (as `lat-pulldown-movement-v2` did): point the page and the library card at `<new name>.png`, run `make-images.cjs` (it rewrites the references to `.webp`) and `node tools/build-exercise-catalog.cjs`, delete the old `<name>.webp` and `thumbs/<name>.webp`, place every hotspot again, and work out `--movement-ratio`, `--movement-content` and `--movement-bottom` again.
- No new mechanics faults (the expansion review's lessons): the load must resist, a lever's pivot sits where the machine turns, a cable runs straight from its pulley; no hair, shirts or shoes added unless the reference has them.

**Process for each image.**
1. Edit the master as the brief says.
2. Put it at the root of the checkout you are working in. The masters are git-ignored and live only in `C:\Claude\Workout app`; a worktree has none, so copy the edited one in. Then run `node tools/make-images.cjs` there: it remakes `<name>.webp` (1200 px on the long side) and, for an image with a library card, `thumbs/<name>.webp` (480 px), and rewrites `thumbs/offline-images.json`. The WebP sizes below are what it gives for each master. **The run must end with `N converted` for the N masters you changed.** It converts a master only when its WebP is missing or older (a worktree has no `tools/.make-images-state.json`), so a master edited before the worktree was checked out is skipped silently. If it says 0, delete `<name>.webp` and `thumbs/<name>.webp` and run it again.
3. When the branch is merged (not before), copy the edited masters to `C:\Claude\Workout app\<name>.png`, so the one set of masters stays complete, then run `make-images.cjs` once in the main copy and confirm git shows no changed file. The main copy keeps a fingerprint of each master and remakes the WebP when it sees a new one.
4. Make the page changes in the brief: remove the `<span class="paint-cover" ...>` spans in that page's movement figure, restore or move hotspots, change the alt text. A restored hotspot is a `<button class="muscle-hit">` in the movement figure; the removed ones are in git at commit `e36f9f9` (`git show e36f9f9:<page>`), and each brief gives the role, label and centre to use now. Put a restored button back in its old place, after the primary hotspots before it and before any secondary one. Moving a hotspot means changing `data-hit-center` and shifting the centre of `--area`, `--touch-area` and `--tip-y` by the same amount (as in A12); `aria-label` is "<Muscle>, primary" or "<Muscle>, secondary" to match `data-role`.
5. `node tools/stamp-offline.cjs` every time (the shell files touched by this batch include `anatomy-turntable.js`, the rotation pictures, `library.html`, `exercise-catalog-data.js` and `weekly-sets.js`), then `node tools/verify-project.cjs`.

**Serving a checkout for the checks.** `tools/serve.cjs` always serves its own checkout on port 8000. Either stop any other server and run the checkout's own `node tools/serve.cjs` (port 8000, no `REVIEW_BASE` needed), or start the no-cache Python line from `CLAUDE.md` in the checkout folder with `port=8010` and set `$env:REVIEW_BASE='http://127.0.0.1:8010'`. Always set `$env:WORKOUT_APP` to the checkout (for example `C:/Claude/.worktrees/<name>`) so the scripts read its files.

**Checks after** (scripts in `C:\Claude\.tools\anatomy-review\`, run with `node harness.cjs <script>` as in "Scripts" above):
- `movement-centres.cjs`: every movement hotspot centre on paint of its role's colour, 0 failing.
- `cover-check.cjs` with `$env:IDS` set to the pages done: no cover left on them (once a page has no cover the script has nothing to check there; look at its render by eye).
- `movement-sheets.cjs` and `zoom.cjs` on the page ids: the paint against the tags (amber primary, cyan secondary), on the right anatomy, and the machine's mechanics.
- For B13 and B14: `render-atlas.cjs`, `profile-sheets.cjs` on all 211 (0 wrong-colour centres, dull count near 0, 0 click conflicts) and `view-order.cjs`.
- For B9: `node audit-data.cjs` (tags against the card and the turntable list).
- In the app: open the page at 375 and 320 px, tap each hotspot and read its tooltip. Accessibility: in `C:\Claude\.tools\browser-checks\`, `$env:APP_BASE_URL='http://127.0.0.1:<port>/'; node cdp.cjs s-a11y.cjs` still passes.
- Record what was done, with each edit's box, in "Fix status" above and in the vault's `Phase 6 - Accuracy and Polish.md`.

**Decided on the owner's behalf (2026-12-05).** The owner delegated these; the reviewer ruled and the lead confirmed.
1. **Glutes becomes primary on Romanian Deadlift and Stiff-Legged Deadlift (B9, B14), changed in the same change as their repaints.** Both are hip extension under load through a long range, where the gluteus maximus is a prime mover with the hamstrings (Hamstrings stays first). In the library 46 profiles already have Glutes primary, including every other hinge (Dumbbell, Smith Machine and Single-Leg Dumbbell Romanian Deadlift, Barbell Good Morning); these two are the only hip-extension-only profiles with it secondary, and the weekly sets count 0 main glute sets for 3 sets of them. Not before the repaints, because the Stiff-Legged Deadlift's rotation pictures have cyan glutes baked in with no cover, and the two lifts should not be split. So the batch starts with B13, B14, B9, in that order.
2. **B10, the three rows: the paint stays.** Enlarged, the cyan lies on the front (flexor) side of the upper arm in all three, where the biceps and brachialis are, and the back of the arm is grey: the opposite of the five A9 views. The elbow flexors help in every row, so tag and tooltip are right.
3. **B21, Neutral-Grip Lat Pulldown: repaint, and remove the hotspot at `23.62,51.89`.** Its cyan is on the outer back of the left-hand upper arm, the A9 fault fixed on five other pages. The reviewer also asked to remove that hotspot and add a cover now; the lead ruled that this run was briefs only, so it is the first, code-only task of the batch (in B21).
4. **B20 is in the batch:** a colour change inside paint already in the right place, no drawing, no risk to hotspots, and amber is the app's one signal for "primary".
5. **B19's Side Plank half is withdrawn.** In a side plank the floor-side oblique holds the hips up; it is already amber with its hotspot on it. Painting the upper oblique would make the picture less accurate, and the app paints only the working side elsewhere (Single-Leg Leg Press, Single-Leg Extension).
6. **B15 to B18 and B19's Copenhagen foot wait** until the required batch is done and checked, B17 first (the only one whose picture disagrees with the page's words, "low pulley"), then B16, B15, B18, B19. All five redraw equipment or a pose, the kind of edit that needed repeated rounds in the expansion review and can add a mechanics fault, and none changes what the app says about muscles.

### The briefs

Format: **file** (master size; served WebP size) · pages that use it (each movement image is used by its one profile, its `library.html` card and `exercise-catalog-data.js` only) · finding.

**B1. `barbell-back-squat-movement.png`** (1218 x 1292; WebP 1131 x 1200, thumbnail 453 x 480) · `barbell-back-squat.html` · A7, A21, A15
- Wrong now: cyan "glutes" on the outer side of the left thigh and hip, which face away in this front three-quarter view (under a `.paint-cover` today); cyan hamstrings on the underside of both thighs, which the camera cannot see.
- Change: remove all glute paint (the glutes cannot be seen from here) and the cyan on the outer thigh, hip and thigh undersides; leave those areas plain grey. Amber quads unchanged. Area: see the rules (all cyan in x 25.6 to 58.9 %, y 52.0 to 68.7 % goes).
- Page: remove the one cover span. Remove both Hamstrings hotspots (`36,65` and `57,65.5`, secondary); keep the two Quads hotspots (`42,57.5`, `62.5,57`, primary). No Glutes hotspot. Glutes and Hamstrings stay on the turntable.
- Alt now: "Side view of the bottom of a high-bar back squat. The quads are highlighted in amber and the hamstrings in cyan." New: "Front three-quarter view of the bottom of a high-bar back squat. The quads are highlighted in amber."

**B2. `dumbbell-goblet-squat-movement-v2.png`** (1286 x 1223; WebP 1200 x 1141, thumbnail 480 x 456) · `dumbbell-goblet-squat.html` · A15, R54
- Wrong now: cyan "glutes" wraps the outer thigh and hip in a front view (covered today).
- Change: as B1, no glute paint. Amber quads and cyan adductors unchanged. Area: the page's `--cover-area`.
- Page: remove the cover span. Hotspots unchanged (Quads `66.72,58.51` and `33.97,60.33` primary; Adductors `56.72,66.49` and `39.48,68.3` secondary). No Glutes hotspot.
- Alt: unchanged ("A low goblet squat holding one dumbbell vertically at chest height.").

**B3. `hack-squat-movement.png`** (1312 x 1199; WebP 1200 x 1097, thumbnail 480 x 439) · `hack-squat.html` · A15
- Wrong now: Glutes is primary, its paint is cyan (covered today).
- Change: recolour only that glute patch amber, same shape and place. Area: the page's `--cover-area`.
- Page: remove the cover span. Restore the Glutes hotspot from `e36f9f9` (`data-hit-center="42.50,55.00"` there) as primary, `aria-label="Glutes, primary"`, moved to `data-hit-center="41.83,55.24"` (A12: the old centre is on grey), ready to paste: `--area: inset(49.24% 54.67% 38.76% 38.33%); --touch-area: inset(46.88% 50.53% 36.4% 34.19%); --tip-y: 55.24%`. Quads hotspots `52,45` and `70,45.5` unchanged.
- Alt: unchanged ("Hack Squat movement with the primary muscles in amber.", true once the glutes are amber).

**B4. `leg-press-movement.png`** (1536 x 1024; WebP 1200 x 800, thumbnail 480 x 320) · `leg-press.html` · A15
- As B3: the cyan glute patch recoloured amber. Area: the page's `--cover-area`.
- Page: remove the cover span; restore the Glutes hotspot from `e36f9f9` at its old centre `39.50,66.00` and its old `--area`, `--touch-area` and `--tip-y`, with `data-role="Primary"` and `aria-label="Glutes, primary"`. Quads `42.5,37.5` unchanged.
- Alt: unchanged ("Leg Press movement with the primary muscles in amber.").

**B5. `smith-machine-split-squat-movement.png`** (1218 x 1292; WebP 1131 x 1200, thumbnail 453 x 480) · `smith-machine-split-squat.html` · A15
- As B3; keep the cyan hamstrings directly below the glute (the current cover is cut at y 73 % to spare them). Area: the page's `--cover-area`.
- Page: remove the cover span; restore the Glutes hotspot from `e36f9f9` (old centre `46.5,69`, on a paint edge) as primary, "Glutes, primary", at `data-hit-center="46.24,69.25"`, ready to paste: `--area: inset(64.25% 50.26% 25.75% 42.74%); --touch-area: inset(62.02% 46.09% 23.52% 38.57%); --tip-y: 69.25%`. Quads `62,67` and Hamstrings `46,79` unchanged.
- Alt now: "Side view of a Smith machine split squat. The lead leg’s quads are amber, with cyan on the hamstrings." New: "Side view of a Smith machine split squat. The lead leg’s quads and glutes are amber, with cyan on the hamstrings."

**B6. `barbell-hack-squat-movement.png`** (1312 x 1199; WebP 1200 x 1097, thumbnail 480 x 439) · `barbell-hack-squat.html` · A15
- As B3; keep the cyan forearm beside the glute (the cover is cut at x 44.8 % to spare it). Area: the page's `--cover-area`.
- Page: remove the cover span; restore the `Gluteus maximus` hotspot from `e36f9f9` at its old centre `36.5,59.3` and old area, with `data-role="Primary"`, `aria-label="Gluteus maximus, primary"`, and both `data-muscle-description` and `aria-description` changed from "Helps extend the hips from the bottom." (a helper's wording) to "Extends the hips from the bottom." Quads `60.52,58.68` and Forearms `47.3,57.6` unchanged.
- Alt: unchanged ("A free-barbell hack squat with the loaded bar held behind the legs.").

**B7. `hip-abduction-machine-movement.png`** (1218 x 1292; WebP 1131 x 1200, thumbnail 453 x 480) · `hip-abduction-machine.html` · A8
- Wrong now: Abductors, the only tag, shows only as a faint glow at the waistband on each hip.
- Change: a clear amber patch on the gluteus medius of both legs: the upper outer hip, below the iliac crest and above the hip joint, visible against the pads. Record the box.
- Page: move both Abductors hotspots (now `32,48` with `--area: inset(46% 65% 50% 29%)`, and `52.5,49` with `inset(47% 45% 49% 50%)`, both primary) to the middle of the new patches. No cover on this page.
- Alt: unchanged ("Front view of a seated hip abduction machine. The outer hip muscles are highlighted in amber.").

**B8. The five A9 rear views** · A9
| File | Master | WebP (thumbnail) | Page | Covers | Hotspots that stay |
| --- | --- | --- | --- | --- | --- |
| `lat-pulldown-movement-v2.png` | 1145 x 1374 | 1000 x 1200 (400 x 480) | `lat-pulldown.html` | 2 | Lats `25,51.5`, `38.5,51.5` |
| `pull-ups-movement.png` | 1024 x 1536 | 800 x 1200 (320 x 480) | `pull-ups.html` | 2 | Lats `41,24`, `53,27` |
| `chest-supported-machine-row-movement.png` | 1254 x 1254 | 1200 x 1200 (480 x 480) | `chest-supported-machine-row.html` | 2 | Traps and Rhomboids `31,36.75`; Lats `27.35,43`, `35.95,44.3` |
| `machine-high-row-movement.png` | 1254 x 1254 | 1200 x 1200 (480 x 480) | `machine-high-row.html` | 2 | Lats `34.05,47.5`, `45.45,48.55`; Traps and Rhomboids `39.3,40.45` |
| `bent-over-barbell-row-movement.png` | 1254 x 1254 | 1200 x 1200 (480 x 480) | `bent-over-barbell-row.html` | 2 | Traps and Rhomboids `48.4,25.35`; Lats `40.7,30`, `52,31.65` |
- Wrong now: from behind, the cyan "biceps" is on the back or outer edge of the upper arm, which is the triceps (Pull-Ups: both arms, one patch never had a hotspot). All covered today.
- Change: the upper arms plain grey inside each page's `--cover-area`. Back paint unchanged.
- Page: remove both cover spans on each page. Do not restore the Biceps hotspots (Biceps stays on the turntable).
- Alt: unchanged on all five; none names the biceps.

**B9. `romanian-deadlift-movement.png`** (1069 x 1471; WebP 872 x 1200, thumbnail 349 x 480) · `romanian-deadlift.html`; **`stiff-legged-deadlift-movement-model.png`** (1068 x 1472; WebP 871 x 1200, thumbnail 348 x 480) · `stiff-legged-deadlift.html` · A13, ruling 1. Do after B13 and B14.
- Wrong now: Lower Back is a thin cyan rim along the whole back outline from the hips to the shoulder blades, not a muscle area; and Glutes is primary from this change (ruling 1) but painted cyan.
- Change: remove the rim; paint one short cyan patch along the top of the lower back (both pictures are side views), from the top of the shorts to about a third of the way up the back, wider than the rim; nothing above it. Recolour the glutes amber. Record the box.
- Page, lower back: put the Lower Back hotspot (RDL, now `31.19,24.5` with `--area: inset(20.5% 59.81% 71.5% 22.19%)`, secondary) and the Erector spinae hotspot (SLDL, a polygon with `data-hit-center="31.34,22.5"`) centre in the middle of the new patch; on the SLDL also redraw its polygon `--area` around the patch.
- Page, Glutes primary (ruling 1), everything it touches:
  - `romanian-deadlift.html`: the Glutes tag to the primary form (drop `data-muscle-role="secondary"`, `aria-label="Glutes, primary muscle group"`, as on `dumbbell-romanian-deadlift.html`); `data-anatomy-muscles` to `[["Hamstrings","Primary"],["Glutes","Primary"],["Lower Back","Secondary"]]`; the movement hotspot at `14.50,32.50` to `data-role="Primary"`, "Glutes, primary". Only this page has `data-anatomy-muscles`.
  - `stiff-legged-deadlift.html`: the same tag change; the movement hotspot at `17.91,31.64` to Primary, "Gluteus maximus, primary"; its 8 hand-written rotation hotspots (see B14); the movement alt.
  - Both cards in `library.html`, then `node tools/build-exercise-catalog.cjs`.
  - Words: the Glutes rule in `AGENTS.md` (add the hinges), the "Hinge family" paragraph above (A15 section), and the example in `weekly-sets.js` lines 9 to 10 ("3 as a helper for Glutes and Lower Back").
  - Then `stamp-offline.cjs`, `verify-project.cjs`, `audit-data.cjs`, `movement-centres.cjs`, `profile-sheets.cjs`.
- Other hotspots unchanged (RDL Hamstrings `20,48` primary; SLDL Hamstrings `20,47` primary).
- Alt: RDL unchanged ("Romanian Deadlift movement with primary muscles in amber and secondary muscles in cyan.", still true: the lower back stays cyan). SLDL now "Stiff-legged deadlift at the bottom of the hip hinge, with hamstrings in amber and glutes and spinal erectors in cyan." New: "Stiff-legged deadlift at the bottom of the hip hinge, with hamstrings and glutes in amber and spinal erectors in cyan."

**B10. Checked, no change (ruling 2).** `t-bar-row-movement.png` (1246 x 1263; WebP 1184 x 1200, thumbnail 474 x 480), `single-arm-cable-row-movement.png` (1254 x 1254; WebP 1200 x 1200, thumbnail 480 x 480), `seated-row-movement.png` (1536 x 1024; WebP 1200 x 800, thumbnail 480 x 320). Their Biceps hotspots (T-Bar `72,26`; Single-Arm `27.65,32.6`; Seated Row `27.33,38`) sit on cyan on the front of the upper arm. The unlabelled cyan on the far arm of Seated Row and T-Bar Row is on the same front side and stays. Hotspots and alts unchanged.

**B11. `seated-calf-raise-movement.png`** (1218 x 1292; WebP 1131 x 1200, thumbnail 453 x 480) · `seated-calf-raise.html` (the barbell and dumbbell seated calf raises have their own pictures) · A14. The largest required redraw.
- Wrong now: the lever's pivot sits between the knee pad and the plate horn, so the plates would lift the pad.
- Change: the lever in the order pad, plates, pivot. Put an upright at the far right, inside the present right edge (the plates already end 30 px from it: opaque to x 1188 of 1218), pivot the lever on it, hang the plates on the lever between that upright and the knee pad, and remove the pivot now at about 68 %, 60 % (right of and below the knee pad). Lifter, seat, pad, foot block and base unchanged. Area: x 52 to 100 %, y 42 to 82 %. Keep the drawing's top and bottom edges.
- Page: no change if the figure does not move. Soleus hotspots `38.5,68.5` and `49,67.5` (primary) must still sit on paint. Alt unchanged ("Side view of a seated calf raise at the top with the calves highlighted in amber.").

**B12. `deadlift-rotation-front-quarter.png`: checked, no change.** It has no coloured pixel (nor has `anatomy-model-front.png`); the other three rotation pictures have 20,000 to 103,000.

**B13. (A19) New unpainted rotation images** · used by every atlas profile (210) and the History page's weekly figure. First in the batch.
- New files: `anatomy-model-rear.png`, `anatomy-model-rear-quarter.png`, `anatomy-model-side.png`, each **887 x 1774** (WebP 600 x 1200, no thumbnail), transparent background. Checked: none exists yet.
- Why: `anatomy-turntable.js` (lines 7 to 16, `frames`) uses `deadlift-rotation-rear`, `-rear-quarter` and `-side` for the Back, Rear left/right and Left/Right side frames, shown through `grayscale(1)`; their painted areas are lighter than the shorts and tank top around them, so they show as light patches and faint lumbar stripes on every exercise.
- Change: copies of `deadlift-rotation-rear.png`, `-rear-quarter.png` and `-side.png` with the painted areas **redrawn to the tone and texture around them**: dark shorts over the glutes and upper hamstrings, tank-top grey over the lumbar stripes, skin grey on the back of the thigh in the side picture. Removing the colour is not enough: the app already shows them in grey, so a desaturated copy keeps the fault exactly. Same model, pose, camera, canvas and position to the pixel. The pixel difference against each deadlift master must sit only where its paint is.
- Accept when the new master has no coloured pixel (as `deadlift-rotation-front-quarter.png` has none) and no lighter patch shows on any atlas profile's Back, Rear and Side views (`profile-sheets.cjs` sheets).
- Code: in `anatomy-turntable.js` point those frames at `anatomy-model-*.png` (then `make-images.cjs` makes the `.webp` and rewrites the names); keep the deadlift images for the Stiff-Legged Deadlift page, which writes its own frames. Add the three new `.webp` files to `shellFiles` in `service-worker.js` and to the list in `tools/test-history.cjs` ("the History page, its scripts and the figure's pictures are saved for offline use"), keeping the deadlift entries in both (the Stiff-Legged Deadlift page still uses them), and update the worker's comment about the "five pictures" and their size. Then `stamp-offline.cjs`. These frames' alt comes from the script, unchanged.
- Words afterwards: "How the figure is built" above ("8 frames from 5 shared images") and the local reference count in `CLAUDE.md`.
- Checks: `render-atlas.cjs`, `profile-sheets.cjs` on all 211 (A4: rear Glutes and Hamstrings paint now sits on dark shorts; the dull count must stay near 0), `view-order.cjs`. The scripts read `frames` from the app, so they follow without a change.

**B14. (A20) `deadlift-rotation-rear.png`, `-rear-quarter.png`, `-side.png`** (887 x 1774 each; WebP 600 x 1200) · the Stiff-Legged Deadlift page's own frames, and every atlas profile until B13 is done · ruling 1. Second in the batch, after B13: while the shared figure still uses these images, any paint added here becomes a new light patch on 210 pages.
- Change, per picture:
  - Rear and rear quarter: the amber hamstrings stop at the shorts hem (y 60.5 % and 61.6 %); extend the amber down the bare back of the thigh to just above the knee.
  - Side: its amber already runs down the thigh to above the knee (y 66.8 %), nothing to do there; make the thin lumbar rim (the one dull centre left in `profile-sheets.cjs`) a visible cyan patch.
  - All three: the glutes amber (ruling 1); the lumbar stripes stay cyan.
  - Record each box.
- Page, `stiff-legged-deadlift.html`'s hand-written rotation hotspots (split left and right per A11):
  - The 8 Gluteus maximus ones (Back 2, Rear left 2, Left side 1, Right side 1, Rear right 2): `data-role="Primary"`, `aria-label="Gluteus maximus, primary"`, and both `data-muscle-description` and `aria-description` from "Assists hip extension on the way up." to "Extends the hips as you stand."
  - Hamstrings, Gluteus maximus and Erector spinae must still sit on the paint; move any that do not.
  - The frames' alts ("Back view of the anatomy model with highlighted muscles." and so on) stay.
- `stamp-offline.cjs` (these are shell files).

**B15. `parallel-bar-dip-movement-v2.png`** (1159 x 1358; WebP 1024 x 1200, thumbnail 410 x 480) · `parallel-bar-dip.html` · R15, later (third of the later group)
- Wrong now: each of the two bars has one upright, at opposite ends, so the frame looks odd.
- Change: give each bar two uprights (front and back), or one at the same end of each. Figure and paint unchanged; hotspots and alt unchanged.

**B16. `machine-belt-squat-movement-v2.png`** (1312 x 1199; WebP 1200 x 1097, thumbnail 480 x 439) · `machine-belt-squat.html` · R29, later (second)
- Wrong now: the chain runs about 40 degrees off vertical instead of hanging straight under the hips.
- Change: hang the chain straight down from the belt to its clip on the lever. Paint, hotspots and alt unchanged.

**B17. `cable-reverse-crunch-movement.png`** (1881 x 836; WebP 1200 x 533, thumbnail 480 x 213) · `cable-reverse-crunch.html` · R34, later (first)
- Wrong now: the pulley is about halfway up the column; the page says a low pulley, which is right for this exercise.
- Change: move the pulley to the bottom of the column, the cable straight from it to the ankles. Paint, hotspots and alt unchanged.

**B18. `machine-glute-kickback-movement.png`** (1536 x 1024; WebP 1200 x 800, thumbnail 480 x 320) and **`glute-ham-raise-movement.png`** (1536 x 1024; WebP 1200 x 800, thumbnail 480 x 320) · `machine-glute-kickback.html`, `glute-ham-raise.html` · R34, later (fourth)
- Kickback: the figure wears sneakers; the others are barefoot. Change: bare feet.
- Glute-ham raise: no footplate behind the feet. Change: add the footplate the feet press against.
- Paint, hotspots and alts unchanged.

**B19. `copenhagen-plank-movement.png`** (2172 x 724; WebP 1200 x 400, thumbnail 480 x 160) · `copenhagen-plank.html` · R46, later (fifth)
- Wrong now: the lower foot touches the bench pad. Change: let it hang clear of the bench. Paint, hotspots and alt unchanged.
- `side-plank-movement.png` (1774 x 887): **withdrawn** (ruling 5). Its floor-side oblique is the working one, already amber, with the Obliques hotspot `70.17,63.1` on it. No change.

**B20. `standing-cable-hip-abduction-movement-v2.png`** (1199 x 1312; WebP 1097 x 1200, thumbnail 439 x 480) and **`cable-front-raise-movement-v2.png`** (1199 x 1312; WebP 1097 x 1200, thumbnail 439 x 480) · their two pages · L2, in the batch (ruling 4)
- Wrong now: the amber is off-tone, yellow-gold (about `247,206,72`) and pale tan (about `233,179,104`).
- Change: the app's amber `#ffb34d` on the same areas, shading kept. Area: the amber areas themselves (record the box). Hotspots and alts unchanged.

**B21. `neutral-grip-lat-pulldown-movement.png`** (1312 x 1199; WebP 1200 x 1097, thumbnail 480 x 439) · `neutral-grip-lat-pulldown.html` · R26, ruling 3
- Now: two Biceps hotspots (secondary). The one at `23.62,51.89` (`--area: ellipse(0.98% 1.96% at 23.62% 51.89%)`, a `tabindex="-1"` second region) sits on cyan on the outer back of the left-hand upper arm, which from behind is the triceps (the A9 fault). The one at `46.38,49.62` is on the right-hand arm, raised and turned so the side facing the forearm shows; it is right and stays.
- **First task of the batch, code only (lead's ruling 2026-12-05):** remove the hotspot at `23.62,51.89` and add a `.paint-cover` over the left-hand arm's cyan, made as the other 16 were (second round, item 4: flood-fill the cyan from the old centre, convex hull, out by 1 %, cut before the cyan rhomboids and amber lats beside it), checked with `$env:IDS='neutral-grip-lat-pulldown'; node harness.cjs cover-check.cjs`. Keyboard and screen-reader users lose nothing (a second region). Then `movement-centres.cjs` and `verify-project.cjs`.
- Change (the repaint): the left-hand upper arm's cyan to plain grey, inside that cover's area; nothing else.
- Page after the repaint: remove the cover span. Alt unchanged ("A neutral-grip pulldown with a close V-handle and the thighs held under a pad.").

### Changes to these briefs on 2026-12-05
- **First pass.** B14 (A20) was wrong about its scope: it said "Stiff-Legged Deadlift page only", but the three deadlift rotation images are also the shared figure's frames on 210 profiles and the History page; it must wait for B13. B13 gained what dropping the new files in needs. Every brief got both sizes read from the files (the eight optional briefs had none; the old sizes were right), exact hotspots (restore, remove, move, stay) and exact alt texts.
- **After the review** (`planning/ARTWORK_BRIEFS_REVIEW.md`):
  - M1: B9 and B14 now list everything the Glutes change touches, including the Stiff-Legged Deadlift's 8 rotation hotspots and their descriptions, and say that only `romanian-deadlift.html` has `data-anatomy-muscles`.
  - M2: B19's Side Plank repaint withdrawn.
  - S1 to S11: the `N converted` check in step 2; how to use an AI tool's output; the named area for each brief; the drawing's edges and `--movement-content` / `--movement-bottom`; B11 as one layout with its box; B14 per picture; B13 "redraw, not desaturate", its accept test and the offline lists; serving a checkout and the commands; B1's alt says front three-quarter; B9's lumbar patch for a side view; B6's description.
  - Optional taken: O1 (by kind of work), O2 (paste-ready hotspots), O3 (the one stale view), O4 (copy masters back at merge), O5 (the `-vN` path), O6 (all shell files, `audit-data.cjs` for B9), O7 (T-Bar's far arm in B10; the close-up named in the second round's item 4 is no longer in `out\cover\`), O8 (words after B13).
  - Rulings written in as decided (above), with B21's code-only first task.
