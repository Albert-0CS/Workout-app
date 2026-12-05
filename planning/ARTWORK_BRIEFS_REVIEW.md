# Review of the artwork briefs (B1 to B21)

Reviewer: Claude (Fable), 2026-12-05, branch `followups`. Read-only review of the rewritten "Artwork to regenerate" section of `planning/ANATOMY_REVIEW.md`. No image was generated and no app file was changed. The owner's requirement: the briefs are complete and ready, and what is needed to do them is noted.

## Verdict

The facts in the briefs are right: every file name, size, page, cover count, hotspot and alt text I checked matches the files. Two instructions would produce a wrong result if followed as written (the Stiff-Legged Deadlift's rotation hotspots under the hinge decision, and the Side Plank repaint), and eleven gaps would slow down or trip the person doing the work. With the two must-fix items and the rulings below written into the briefs, they are ready.

## What I checked, and the result

| Check | Result |
| --- | --- |
| 31 existing masters in `C:\Claude\Workout app`: size from the PNG header, RGBA | All 31 match the briefs; all are 8-bit RGBA |
| 31 WebP copies and 28 thumbnails (the three rotation pictures have none), in the worktree and in the main copy | All sizes match the briefs and what `make-images.cjs` computes (1200 and 480 on the long side); the two copies agree |
| The 3 new files of B13 | None exists, as the brief says |
| Pages that use each image (every `.html`, `.js`, `.css`, `.json` at the root) | Each movement image is used by its one profile, its `library.html` card and `exercise-catalog-data.js` only. `seated-calf-raise-movement` is used by `seated-calf-raise.html` alone |
| `<img width height>` on each page against the master | All match |
| Every hotspot named (muscle, role, centre) against the page | All match, including the `tabindex="-1"` second regions |
| Hotspots to restore, in `git show e36f9f9:<page>` | All there with the centres the briefs give: Hack Squat `42.50,55.00`, Leg Press `39.50,66.00`, Smith Machine Split Squat `46.5,69`, Barbell Hack Squat `36.5,59.3` (`Gluteus maximus`, with a description) |
| Covers | 16 `.paint-cover` spans on 11 pages, exactly the pages of B1 to B6 and B8, with the counts in the B8 table |
| Alt texts quoted | All match the pages (B1, B5, B7, B8, B9, B10, B11, B15 to B21) |
| "The three deadlift rotation pictures are shared frames" | True. `anatomy-turntable.js` lines 7 to 16: `frames` uses `deadlift-rotation-rear`, `-rear-quarter` and `-side` for Back, Rear left/right and Left/Right side. Every profile except Stiff-Legged Deadlift builds its figure from `frames`, and so does the History page (`history-page.js` calls `anatomyTurntable.build`). The old "Stiff-Legged Deadlift page only" was wrong and the correction is right |
| B12, "the front quarter has no baked paint" | True. `deadlift-rotation-front-quarter.png` and `anatomy-model-front.png` have 0 coloured pixels; the other three have 20,000 to 103,000 |
| `service-worker.js` `shellFiles` and `tools/test-history.cjs` | Both list the five rotation pictures (lines 45 to 46, and line 319). Adding the three new files to both, then `stamp-offline.cjs`, is the right step |
| `make-images.cjs` | Does what the process says: converts a master found at the checkout root, rewrites `.png` references to `.webp` in root pages, scripts and CSS (so `anatomy-model-rear.png` written in `anatomy-turntable.js` becomes `.webp`), rewrites `thumbs/offline-images.json` |
| `stamp-offline.cjs`, `verify-project.cjs` | As described. Profile pages and movement pictures are not shell files; the rotation pictures, `anatomy-turntable.js`, `library.html` and `exercise-catalog-data.js` are |
| "A phone shows the old picture once more at most" | True for pictures and thumbnails (`service-worker.js` lines 154 to 170: saved copy first, refreshed in the background on every request) |
| Scripts in `C:\Claude\.tools\anatomy-review\` | All named scripts exist and take the options the notes give (`IDS`, `NOCOVER`, `ZOOM`, `PROFILES`, `WORKOUT_APP`, `REVIEW_BASE`). They read `frames` from the app's script, so they follow B13 without a change. `C:\Claude\.tools\browser-checks\s-a11y.cjs` exists |
| By eye (masters, enlarged crops) | Neutral-Grip Lat Pulldown, T-Bar Row, Single-Arm Cable Row, Seated Row, Barbell Back Squat, Side Plank, Copenhagen Plank, Cable Reverse Crunch, Seated Calf Raise, Belt Squat, Dip, Romanian Deadlift, Hip Abduction Machine, the rear and side rotation pictures |

## Must fix

**M1. B9 and B14: the Stiff-Legged Deadlift has no `data-anatomy-muscles`; its rotation hotspots are not in the brief.**
Where: B9, last bullet ("change the tags (profile tags, `data-anatomy-muscles`, ...)"), and B14's "Page" line.
`stiff-legged-deadlift.html` writes its 8 frames by hand. Gluteus maximus has 8 rotation hotspots there (Back 2, Rear left 2, Left side 1, Right side 1, Rear right 2), each with `data-role="Secondary"`, `aria-label="Gluteus maximus, secondary"` and the description "Assists hip extension on the way up." (twice each, in `data-muscle-description` and `aria-description`). With Glutes primary (ruled below), a person following the brief would leave 8 hotspots calling amber glutes secondary.
Fix: in B9 say that `data-anatomy-muscles` is on `romanian-deadlift.html` only, and add to B14's page line: on the 8 Gluteus maximus rotation hotspots set `data-role="Primary"`, `aria-label="Gluteus maximus, primary"`, and both description attributes to "Extends the hips as you stand." Add the full list of what the role change touches (see ruling 1).

**M2. B19, Side Plank: the brief asks for paint on the oblique that is not doing the work.**
Where: B19, first bullet.
In a side plank gravity pulls the hips toward the floor, and the side of the trunk facing the floor holds them up. The floor-side oblique is the one already amber, with its hotspot at `70.17,63.1` on it. The upper oblique mostly steadies. Painting it amber and adding a second primary hotspot would make the picture less accurate, and the app already paints only the working side elsewhere (Single-Leg Leg Press, Single-Leg Extension). Copenhagen Plank does paint both obliques; that is not a reason to copy it here, and it needs no edit.
Fix: withdraw this half of B19 (ruling 4). Keep the Copenhagen Plank half.

## Should fix

**S1. Process step 2: `make-images.cjs` can skip an edited master without saying so.**
It converts a master only when the WebP is missing or older than the PNG (a worktree has no `tools/.make-images-state.json`). If the master was edited before the worktree was checked out, the WebP is newer and nothing is converted. For B8 nothing else would catch it: covers gone, old cyan arms showing.
Fix: add "The run must end with `N converted` for the N masters you changed. If it says 0, delete `<name>.webp` and `thumbs/<name>.webp` and run it again."

**S2. Rules: nothing says how to keep "every other pixel identical" with an AI tool.**
An inpainting tool usually returns the whole picture re-encoded, often at another size and without transparency. The rule and the pixel-difference check are there, but not the step that makes the check pass.
Fix: add "If the tool returns a whole picture, take only the pixels inside the named area from its result and put them over the original master at the master's size. Outside the area keep the original pixels and the original transparency."

**S3. Rules: "the named area" has no numbers for most briefs.**
The pixel-difference check needs an area. Fix: say that for B2 to B6 and B8 the area is the page's own `--cover-area` shape (16 spans on 11 pages). For B1 it is the cover `ellipse(6% 8% at 28% 59%)` plus the two thigh undersides; all cyan in that master lies inside x 25.6 to 58.9%, y 52.0 to 68.7%, and all of it goes. For the others give a box in percent when the edit is drawn (B7, B9, B11, B13, B14, B20, B21).

**S4. Rules: redraws must not change the drawing's outer edges.**
Each page's `--movement-content` and `--movement-bottom` are the height and the bottom edge of the opaque drawing as a share of the image (Hack Squat: rows 46 to 1189 of 1199 give `0.954128` and `0.992494`). The brief names `--movement-ratio` only. B11, B15, B17 and B18 redraw equipment and could move the top or bottom edge.
Fix: add "Keep the drawing's top and bottom edges where they are. If an edit must move them, work out `--movement-content` and `--movement-bottom` again for that page and check the two figures still match in height and baseline."

**S5. B11: the two options are one layout, and it does not fit as drawn.**
"Pivot at the far end beyond the plates" and "the plates between the pivot and the pad" both mean pad, plates, pivot. In the master the plates already end 30 px from the right edge (opaque to x 1188 of 1218), so a pivot beyond them needs the plates moved toward the pad.
Fix: one instruction, for example: "Lever in the order pad, plates, pivot. Put an upright at the far right inside the present right edge, pivot the lever on it, hang the plates on the lever between that upright and the knee pad, and remove the pivot now at about 68%, 60% (right of and below the knee pad). Lifter, seat, pad, foot block and base unchanged." Give the edit box (about x 52 to 100%, y 42 to 82%). This is the largest required redraw; say so.

**S6. B14: the changes are not the same for the three pictures.**
The amber stops at the shorts hem in the rear and rear-quarter pictures only (amber ends at y 60.5% and 61.6%). In the side picture it already runs down the thigh to above the knee (y 66.8%). The thin lumbar rim is in the side picture only.
Fix: "Rear and rear quarter: extend the amber to just above the knee. Side: make the lumbar cyan a visible patch; its amber needs nothing. All three: glutes amber (ruling 1); the lumbar stripes stay cyan."

**S7. B13: say that removing the colour is not enough.**
The app already shows these pictures through `grayscale(1)`, and the fault is that the painted areas are lighter than the shorts and tank top around them. A desaturated copy would reproduce the fault exactly.
Fix: add "Redraw the painted areas to the tone and texture around them: dark shorts over the glutes and upper hamstrings, tank-top grey over the lumbar stripes, skin grey on the back of the thigh in the side picture. Accept when the master has no coloured pixel (as `deadlift-rotation-front-quarter.png` has none) and no lighter patch shows on any atlas profile's Back, Rear and Side views." Also say whether the three deadlift entries stay in `shellFiles` and the test list (they should: the Stiff-Legged Deadlift page still uses them) and update the worker's comment "five pictures (about 290 KB)".

**S8. Checks: how to serve a worktree and run the two harnesses is missing.**
`tools/serve.cjs` always serves its own checkout on port 8000. The notes use port 8010 but never say how to start it, and `s-a11y.cjs` is named without its command.
Fix: add "Either stop any other server and run the worktree's own `node tools/serve.cjs` (port 8000, no `REVIEW_BASE` needed), or start the no-cache Python line from `CLAUDE.md` in the worktree folder with `port=8010` and set `$env:REVIEW_BASE='http://127.0.0.1:8010'`. Always set `$env:WORKOUT_APP` to the worktree. Accessibility: `$env:APP_BASE_URL='http://127.0.0.1:<port>/'; node cdp.cjs s-a11y.cjs` in `C:\Claude\.tools\browser-checks\`." Also list what must be installed: Node, and Microsoft Edge or Google Chrome (`make-images.cjs` and both harnesses run it headless).

**S9. B1: the new alt keeps "Side view", but the picture is a front three-quarter view.**
The brief's own text calls it a front-quarter view, and the picture shows the lifter's face and both thighs from the front left. Fix: new alt "Front three-quarter view of the bottom of a high-bar back squat. The quads are highlighted in amber."

**S10. B9: "the strip either side of the spine" cannot be drawn in a side view.**
Both pictures are side views. Fix: "one short cyan patch along the top of the lower back, from the top of the shorts to about a third of the way up the back, wider than the rim; nothing above it."

**S11. B6: the restored description is worded for a helper.**
The hotspot in `e36f9f9` says "Helps extend the hips from the bottom." As a primary it should read like the other primary glutes ("Extends your hips as you rise." on Pendulum Squat). Fix: give the new text for both `data-muscle-description` and `aria-description`, for example "Extends the hips from the bottom."

## Optional

- **O1. Group the briefs by the kind of work**, since that is what decides who or what can do them. Recolour only, exact in any editor with a hue change on a selection, no drawing: B3, B4, B5, B6, B20, and the glutes of B9 and B14. Paint to plain grey: B1, B2, B8, B21. New paint on a muscle: B7, B9 (lumbar patch), B14. Paint out and rebuild the surface: B13. Equipment redraw: B11, then the deferred B15 to B18.
- **O2. Restored hotspots, ready to paste.** Hack Squat: `--area: inset(49.24% 54.67% 38.76% 38.33%); --touch-area: inset(46.88% 50.53% 36.4% 34.19%); --tip-y: 55.24%`. Smith Machine Split Squat: `--area: inset(64.25% 50.26% 25.75% 42.74%); --touch-area: inset(62.02% 46.09% 23.52% 38.57%); --tip-y: 69.25%`. Put each restored button back in its old place, after the Quads hotspots and before any secondary one.
- **O3. Same file name: say what the one stale view looks like.** The page is fetched fresh but the picture comes from the saved copy first, so for one view a phone can show the new page (no cover, "Glutes, primary" hotspot) over the old picture. It corrects itself on the next view. Acceptable; worth one sentence.
- **O4. Step 3, copying the master back.** Do it when the branch is merged, not before, and then run `make-images.cjs` once in the main copy and confirm git shows no changed file. The main copy keeps a fingerprint of each master and will remake the WebP when it sees the new one.
- **O5. The `-vN` path** should also say: delete the old `<name>.webp` and `thumbs/<name>.webp`, place every hotspot again, and work out the three `--movement-*` values again.
- **O6. Step 5** names `anatomy-turntable.js` and the rotation pictures as the shell files. `library.html`, `exercise-catalog-data.js` and `weekly-sets.js` are shell files too (touched by ruling 1). Running `stamp-offline.cjs` every time, as the step says, covers it. Add `audit-data.cjs` to the checks for B9 (tags against card and turntable).
- **O7. B10: T-Bar Row's far arm** also has unlabelled cyan on its inner face, like Seated Row's. Second-round item 4 points to `out\cover\rows-zoom-labelled.png`, which is no longer in that folder.
- **O8. After B13,** update line 101 of `ANATOMY_REVIEW.md` ("8 frames from 5 shared images") and the reference count in `CLAUDE.md`.

## Rulings (the owner delegated these)

**1. B9 and B14, hinge family: Glutes becomes primary on Romanian Deadlift and Stiff-Legged Deadlift.**
Reason: both are pure hip extension under load through a long range, and the gluteus maximus is a prime mover of hip extension together with the hamstrings. Straighter knees put more stretch on the hamstrings, which is why Hamstrings stays first; they do not take the glutes out of the lift. This is the A15 reasoning ("the hip extends through a large range under load") applied to the movement where it is most true. In the library today 46 profiles have Glutes primary: every squat, lunge, split squat, step-up and leg press (A15), and every deadlift, hip thrust, glute bridge, kickback, the pull-through, the good morning, the reverse hyperextension and the Dumbbell, Smith Machine and Single-Leg Dumbbell Romanian Deadlift. Among the 16 profiles with a Glutes tag whose only joint action is Hip Extension, these two are the only ones with Glutes secondary. It also changes numbers the user sees: weekly sets count a muscle's main sets only, so 3 sets of the barbell lift count 0 main sets for Glutes while the dumbbell version counts 3.
Timing: change the tags in the same change as the repaints, not before. The Stiff-Legged Deadlift's rotation frames have cyan glutes baked in and no cover exists for them, and the two lifts should not be split. Because the weekly glute count is low for these two until then, B13, B14 and B9 go first in the artwork batch, in that order.
What it touches:
- `romanian-deadlift.html`: Glutes tag to the primary form (no `data-muscle-role`, `aria-label="Glutes, primary muscle group"`); `data-anatomy-muscles` to `[["Hamstrings","Primary"],["Glutes","Primary"],["Lower Back","Secondary"]]`; movement hotspot `14.50,32.50` to Primary, "Glutes, primary".
- `stiff-legged-deadlift.html`: the same tag change; movement hotspot `17.91,31.64` to Primary, "Gluteus maximus, primary"; the 8 rotation hotspots as in M1; movement alt "…with hamstrings and glutes in amber and spinal erectors in cyan."
- Both cards in `library.html`, then `node tools/build-exercise-catalog.cjs`.
- Pictures: glutes amber in `romanian-deadlift-movement.png`, `stiff-legged-deadlift-movement-model.png` (B9) and the three `deadlift-rotation-*.png` (B14, after B13).
- Words: the Glutes rule in `AGENTS.md` (add the hinges), the "Hinge family" paragraph in `ANATOMY_REVIEW.md`, and the example in `weekly-sets.js` lines 9 to 10 ("3 as a helper for Glutes and Lower Back").
- Then `stamp-offline.cjs`, `verify-project.cjs`, `audit-data.cjs`, `movement-centres.cjs`, `profile-sheets.cjs`.

**2. B10, the three rows: the paint stays. No repaint, hotspots and alt texts unchanged.**
Reason: I enlarged all three masters. In each, the lifter is seen from the side or the rear quarter, and the cyan lies on the front (flexor) side of the upper arm, the side that faces the forearm: under the pulled-back upper arm on T-Bar Row, a crescent on its front edge on Single-Arm Cable Row, a sliver on its front edge on Seated Row. That is where the biceps and brachialis are. The back of the arm, the triceps, is grey in all three. This is the opposite of the five A9 views, where the cyan covers the back of the arm. The elbow flexors do help in every row, so the tag and the tooltip are right. The unlabelled cyan on the far arm of Seated Row and T-Bar Row is on the same front side and can stay. Mark B10 "checked, no change", like B12.

**3. B21, Neutral-Grip Lat Pulldown: repaint, and treat it as A9 until then.**
Reason: on the left-hand arm the cyan is on the outer back of the upper arm seen from behind, which is the triceps, and its hotspot says "Biceps, secondary". That is the A9 fault, rated high there and fixed on five pages; leaving a sixth is inconsistent. The right-hand arm is raised and turned, its cyan is on the side facing the forearm, and it is correct. So: paint the left-hand patch plain grey and remove the hotspot at `23.62,51.89` only. It is a `tabindex="-1"` second region, so keyboard and screen-reader users lose nothing; the Biceps hotspot at `46.38,49.62` stays.
Until the repaint, do what A9 did, in code only: remove that hotspot now and put a `.paint-cover` over the patch (same method as the other 16, checked with `cover-check.cjs`). The repaint then removes the cover. Alt unchanged.

**4. B15 to B20: one goes into the batch, one is withdrawn, the rest wait.**
- **B20 (two off-tone ambers): do it with the batch.** It is a colour change inside paint that is already in the right place, with no drawing and no risk to hotspots, and amber is the app's one signal for "primary".
- **B19, Side Plank: withdrawn.** See M2.
- **B15, B16, B17, B18 and B19's Copenhagen Plank foot: later**, after the required batch is done and checked. Reason: all five redraw equipment or a pose, which is the kind of edit that needed repeated rounds in the expansion review and can add a new mechanics fault. None changes what the app says about muscles: paint, tags, hotspots and tooltips are right on all of them, and the load resists in each picture as drawn. When they are picked up, the order is B17 first (the only one where the picture disagrees with the page's words, "low pulley"), then B16, B15, B18, B19.

## The work after these rulings

| Group | Briefs | Image files |
| --- | --- | --- |
| Required batch, in this order: B13, B14, B9, then the rest | B1 to B9, B11, B13, B14, B20, B21 | 24 (21 edits, 3 new) |
| Checked, no change | B10, B12 | 3 named in B10 |
| Later | B15, B16, B17, B18, B19 (Copenhagen Plank) | 6 |
| Withdrawn | B19 (Side Plank) | 1 |

The opening paragraph of the section ("20 briefs ... 34 image files: 31 edits ... and 3 new") and "What only the owner can decide" should be rewritten to match.
