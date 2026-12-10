# Muscle stimulus figure: review 2 (how it looks and reads on an iPhone)

Reviewer 2 of track S, 2026-12-09. Focus: reading the ramp on the figure, the legend, accessibility, motion, and how it fits track P's Progress page. No app file was edited.

Reviewed: `muscle-stimulus.js`, `muscle-stimulus.css`, `tools/test-muscle-stimulus.cjs` (uncommitted), against `history-page.js`, `anatomy-turntable.js`, `anatomy-rotation.js`, and track P's `progress-muscles.js` and `history.html` as they stand in `C:\Claude\.worktrees\progress-page`.

## Verdict

The ramp works: at 375 and 320 px the most-trained muscle is obvious at a glance, a helper is clearly weaker than a main muscle, and reduced motion, the aria wiring and the canvas sizing all hold. **Two things must change before merge**, both seen on the real Progress page with S's module laid over it: the legend can name a different "most-trained muscle" than the box right under it, and the figure always opens on its back, so a chest or quads week looks untrained.

## How it was checked

All on port 8312 (a scratch copy of `tools/serve.cjs`), headless Edge through `cdp.cjs`. Scripts and screenshots are in `C:\Users\alber\AppData\Local\Temp\claude\228ea1fcc1fcb7ea\cf83df4a-635d-45f0-87be-4ad925d334d8\scratchpad\review-s2\`.

- **Sample weeks** (`demo.html`, `shots.cjs`): pull-heavy, balanced, single exercise, one helper set against a 20-set top, 20 / 15 / 12 / 8 sets, glutes on top, push. Front and back, 375 px at device scale 3 and 320 px at scale 2. Contact sheets: `sheet-375-a.png`, `sheet-375-b.png`, `sheet-375-c.png`, `sheet-320.png`.
- **Color blindness** (`Emulation.setEmulatedVisionDeficiency`): protanopia, deuteranopia, tritanopia, achromatopsia (greyscale). Sheets: `cvd-pull-back.png`, `cvd-balanced-front.png`, `cvd-helper1-front.png`, `cvd-glutes-back.png`.
- **The merge** (`merged.cjs`): track P's worktree served with S's two files and the two tags added on the fly, nothing written. `merged-pull-375.png`, `merged-push-375.png`, `merged-bench-320.png`, `merged-wide-768.png`.
- **Motion, pixels, text size** (`misc.cjs`), and **two tuning variants** in a scratch copy of the module (`ms-variant.js`): `sheet-floor.png`, `sheet-shorts.png`, `sheet-shorts2.png`.
- `stim-figure.cjs` passes against 8312. `node tools/test-muscle-stimulus.cjs` passes (15 tests).

Not checked, because it cannot be here: VoiceOver on a real iPhone, and Safari's canvas memory behavior (see S2).

## What holds up

| Question | Result |
| --- | --- |
| Most-trained muscle at a glance | Yes. Pull week: lats are the only deep violet (OKLab distance 0.254 from bare skin, measured on the canvas). |
| Helper visible but clearly weaker | Yes for a real helper share: 3 helper sets beside 3 main sets measure 0.126 against 0.254. Not for the faintest case, see S3. |
| Muscles within about 5 sets | Slight difference, as asked (20 / 15 / 12 on `sheet-375-c.png`). |
| Violet against figure, shorts, page | Reads on skin and on the shorts in normal vision. Never sits straight on the page except at a limb's edge, where the outline survives. |
| Protanopia, deuteranopia | Fine: the ramp turns blue and keeps its order. |
| Tritanopia, greyscale | Fine on skin. Fails on the shorts, see S4. |
| Screen reader wiring | The stage keeps its group name; the turn button is described by the hidden paragraph; the wiring survives `anatomy-rotation.js` clearing `aria-describedby` (first paint runs before it on P's page: confirmed). The scale is one named image, its word labels hidden. |
| Reduced motion | No transition, layers swapped at once (the check asserts it). |
| Device scale 3 | Canvas 450 x 900 for the 150 px stage; 268 x 536 at 320 px scale 2; aligned with the image, no sideways scroll. |
| Repaint on period change | 12 quick steps with the CPU slowed 4 times end with one layer per view, nothing stuck mid-fade, the right period described. The view in sight is drawn in 47 ms; longest stall 165 ms (both at the 4 times slowdown). |

## Must

### M1. The legend names a "most-trained muscle" that contradicts the box under it
`muscle-stimulus.js:165` (`muscleWords`), `:172` (`describe`), `:179` (`legendText`).

The scale ranks by stimulus (main sets plus a quarter of helper sets) but the words show only the main sets. One ordinary push workout (bench 5, overhead press 4, pushdowns 4) gives, on the merged page (`merged-push-375.png`):

- legend: "up to your most-trained muscle: **Triceps (4 sets)**"
- track P's line, directly below: "4 muscles trained. **Most: Chest, 5 sets.**"
- the figure's description: "Most trained: Triceps (4 sets), Front Delts (4 sets), and Chest (5 sets)", which reads as a wrong order.

Triceps really is darkest (4 main + 9 helper = 6.25 against 5), so the color is right and the words are what mislead.

Fix: when the muscle has helper sets, say both counts, in weekly-sets.js's own words. `muscleWords` gives "Triceps (4 sets and 9 as a helper)", "Biceps (9 sets as a helper)", "Lats (18 sets)". Legend sentence: "Darker color means more sets. Darkest here: Triceps, 4 sets and 9 as a helper. A helper set colors a muscle a quarter as much as a main set." Add a test with that push workout asserting the helper count appears in both texts.

### M2. The figure always opens on its back
`muscle-stimulus.js:325-327` (builds a bare stage with no muscles), and track P's `progress-muscles.js:133` and `:167` (same).

`anatomyTurntable.build(stage, [])` ties front against back and falls to the back. On `main`, `history-page.js:135` builds with the week's muscles, so a chest week opens on the front. After the merge a bench-only week shows a grey back with two faint triceps while the legend says the chest was trained most (`merged-bench-320.png`). The same happens for any quads, chest, abs or biceps week. This is a regression and defeats "at a glance".

Fix, in S's `paint()`, once per stage and only while the turn button (`.rotation-tap`) is not there yet (after that `anatomy-rotation.js` owns the view and it must stay where the user turned it): show the front if the darkest muscle has a shape on the front and none on the back; if it shows on both or neither, the side with the larger summed ramp value; a tie keeps the back. Set `hidden` on the frames accordingly. On P's page the first paint does run before `anatomy-rotation.js` (measured), so P needs no change. Extend `stim-figure.cjs`: a bench-only week opens on Front, a lat pulldown week on Back.

## Should

### S1. Colors that leave are cut, not faded
`muscle-stimulus.js:300-310`, `muscle-stimulus.css:15-16`.

The new layer fades in over the old one, then the old one is removed. Where the new period has no paint (last week's lats, this week none) the old color stays at full strength for 450 ms and vanishes in one frame. Measured going from the pull week to an empty week: old layer opacity 1.00 at 50, 200 and 400 ms, gone at 440 ms. The stylesheet's comment says colors "fade across".

Fix: at `settle`, give the old layers a `data-leaving` attribute with `opacity: 0` over 200 ms (inside the same `no-preference` block) and remove them after it. Muscles under the new layer do not change, departing ones fade.

### S2. Each repaint makes 16 new canvases; nothing is reused or released
`muscle-stimulus.js:226` (grey read), `:256` (strength map), `:281` (layer), `:304` (removal).

At device scale 3 each canvas is 1.54 MB. One repaint makes 16 (24 the first time); 13 quick steps made 138 canvases, about 213 MB, in a few seconds (measured). Edge collects them. Safari on the iPhone frees canvas memory late and caps the total; past the cap a new canvas draws nothing, and the figure would go grey after a burst of taps on "Earlier". I could not reproduce this without a device, so it is a risk, not a seen failure.

Fix: one module-level scratch canvas for the strength map and the grey read (resized only when the width changes); before removing an old layer set `width = height = 0`, which releases its memory at once. Keep scale 3: the painted pixels replace the image's own shading, so a coarser canvas would look soft beside it.

### S3. The faintest paint cannot be found at phone size
`muscle-stimulus.js:37` (`floor: 0.15`).

One helper set against a 20-set top measures 0.053 from bare skin at the centre of a soft 12 px blob. At true size I could not find the biceps on `sheet-375-b.png` (helper1, front). The legend shows the same thing: its "A few sets" end looks like the grey "No sets" chip.

Ruling: raise the floor to **0.22**. All 15 of the builder's tests still pass (0.25 looked right in `sheet-floor.png` but fails two of them by a hair: the legend-step and the dozen-steps assertions). The top of the ramp does not move, and a 5-set gap stays slight.

### S4. On the shorts, more sets is not darker, and it disappears in greyscale
`muscle-stimulus.js:25-33` (the comment), `:149` (`shade`), test at `tools/test-muscle-stimulus.cjs:218-224`.

The shorts keep their lightness and only gain color. In normal vision that reads (vivid violet glutes on `sheet-375-c.png`). In greyscale the quads on the shorts at 0.875 of the top are invisible and top-level glutes show slightly lighter than untrained shorts, the reverse of the legend (`cvd-balanced-front.png`, `cvd-glutes-back.png`); tritanopia is weak in the same places. The header comment's claim that the order "is carried by lightness alone" and is "safe for every kind of color blindness" is not true for glutes, hip muscles and the tops of the quads and hamstrings. The list still names muscles with main sets, so this is not an accessibility blocker.

Ruling: darken the shorts too, so the owner's sentence holds everywhere. Tried in a scratch copy: for pixels darker than OKLab lightness 0.55, lower lightness by a further 0.10 at the top of the ramp. Still plainly violet in color (`sheet-shorts.png`, `v-glutes-drop`, `v-bal-drop`), and the discs show as darker in greyscale (`v-glutes-drop-gray`). Change the shorts test to assert "darker at the top", and correct the comment either way.

### S5. The description points to a list that does not have those muscles
`muscle-stimulus.js:171`.

"4 more muscles trained, in the list." On P's page the box lists only muscles with main sets (the owner's rule), so helper-only muscles are colored on the figure and named nowhere: the box says "3 muscles trained" while the description counts 7. Fix: "4 more muscles are colored more lightly."

### S6. Nothing says the figure turns any more
The old legend paragraph ended "Drag to turn." (`history.html:74` on `main`). S's legend replaces it and P's page has the words only in its fallback (`progress-muscles.js:149`). Even with M2 fixed, half the muscles are on the other side.

Ruling: S's legend ends with "Drag the figure to turn it." in place of "Muscles with no sets stay grey.", which the chip labelled "No sets" already says. The legend stays four lines at 375 px.

## Could

- **C1. Legend labels collide at 200 % text.** `muscle-stimulus.css:22`, `:30`. "No sets" is held on one line in a 52 px column and runs 26 px into "A few sets" (`legend-200pct-320.png`). Remove `white-space: nowrap` from `.stimulus-legend-none-label`; "No" and "sets" then stack and fit.
- **C2. End labels.** "A few sets" reads as a count, but the pale end is relative to the top (3 helper sets in a 3-set week). "Fewer sets" and "Most sets" pair better. `muscle-stimulus.js:407`.
- **C3. Shapes are read by asking the turntable to paint and parsing its inline styles** (`muscle-stimulus.js:205-219`). If `anatomy-turntable.js` changes how it paints, the figure silently goes grey. The pixel assertions in `stim-figure.cjs` catch it; keep that check in the merged run.
- **C4. For track P, at merge** (not S's files): the fallback after a failed paint clears the turntable's spans but leaves S's old layers (`progress-muscles.js:136`); the `.is-painted` rule in P's `history-page.css:214` animates spans that no longer exist; the bars under the figure are teal, and `--chart-sets` violet would tie the list to the figure.

## Integration notes for track P, as they now stand

P already calls `compute`, `paint` and `renderLegend(legend, result)` on every draw and catches a failed paint, so the builder's three notes are done on P's side. The merged page needs only the two tags (`muscle-stimulus.css` after `history-page.css`, `muscle-stimulus.js` after `anatomy-turntable.js` and before `progress-muscles.js`), both files in the offline set, and M1 and M2 fixed in S. At 768 px the legend sits in P's 200 px column and still fits (`merged-wide-768.png`).

## Rulings

1. Words name both counts for a muscle with helper sets (M1).
2. First paint picks front or back by the darkest muscle; afterwards the view stays where it was turned (M2).
3. Floor 0.22 (S3).
4. Shorts darken as well as color (S4).
5. Old colors fade out after the new ones are in (S1).
6. Keep the continuous ramp with a separate "No sets" chip, and keep violet: it is the app's color for sets, and joint-action tags, the other violet, never appear on Progress.
7. Keep scale-3 canvases, reuse and release them (S2).
8. Helper-only muscles stay colored but unlisted, per the owner's "primary only" rule; the description stops claiming otherwise (S5).

## Decisions worth the owner's attention

1. **The darkest muscle is not always the one with the most sets in the list.** With helpers at a quarter each, a push day colors the triceps (4 sets, 9 as a helper) darker than the chest (5 sets). That is the rule as given; the legend will now say so in words. If you would rather the figure follow the list exactly, helpers would have to count for nothing.
2. **The shorts.** Glutes and the tops of the thighs sit on dark shorts, where "darker" has little room. I ruled to darken them a little as well as color them; the alternative is to accept "stronger color" there.
3. **How faint is too faint.** One helper set in a 20-set week is now findable but still very pale (floor 0.22). A higher floor makes every trained muscle obvious and flattens the difference between small and large weeks.
4. **Muscles that only helped are colored but not listed.** A screen reader user hears how many, not which. Naming them would need a line under the box.
5. **Not verified on a real iPhone:** VoiceOver's reading of the figure, and Safari's canvas memory when stepping fast through periods (S2).
