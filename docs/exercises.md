# Exercise profiles, library, tags and anatomy

Use the Stiff-Legged Deadlift profile in `stiff-legged-deadlift.html` as the layout template for all exercise profiles.
Put the title and short form caption above two unframed figures, the movement and a rotating anatomy figure.
Match the visible heights and align the baselines when the figures sit side by side.
Place the main muscle action alongside the movement.
Use amber for primary muscles and cyan for secondary muscles.
Show muscle details on hover, tap, or keyboard focus.

Reuse the grayscale anatomy model and the shared turntable views throughout the library.
Let users drag directly on the figure to rotate it.
Keep visible rotation arrows and angle controls off the profile.

Keep optional form cues and exercise history below the figures.
History includes session dates and Week, Month, and Year trends for volume and strength.
Month is the calendar month of the last session, week by week (Monday to Sunday, the first and last weeks cut at the month's edges).

Include a short tap hint below the muscle diagrams and check the hotspots at phone widths.
Show one muscle tooltip at a time across the figures.
In exercise history, show daily sets in a grid of square cards, link the last-session summary to its sets, and let users open a period's workouts from the chart or its values table.

Place muscle tags above the title on exercise cards and profiles, primary muscle groups first and secondary last.
Use amber for primary and cyan for secondary, on both library cards and full profiles, so a tag's color matches the anatomy figure everywhere.
Put the joint action right under the title as one teal link.
Every exercise has exactly one, chosen by its first-listed primary muscle (owner's table, 2026-12-17, `planning/JOINT_ACTIONS_2026-12-17.md`; Parallel-Bar Dip is Elbow Extension by his choice).
Body-section colors (lower body lime, upper body blue, arms pink, core green) appear only in the library sidebar, where muscle filters match either role.
Link each muscle tag to a library view of exercises that primarily target that muscle group.
Link each joint action to its own facet.
In the logger's Add exercise list it is plain words, so a tap anywhere on a row adds the exercise.

## Future exercise library

Let users stack exercise tags as filters.
Results must match every active filter.
A tag on a card filters the Library where it stands (`pushState`, no page load), and the cards glide to their new places.
Joint actions are the exception: an exercise has only one, so picking another replaces the first, and an old link with two shows exercises with either.
Show a folder-style breadcrumb trail, such as **All exercises → Hamstrings → Hip Extension**.
Selecting an earlier step keeps the filters through that step and clears the later ones, so users can continue browsing from that point.

Group sidebar tags by body section.
A muscle filter in the sidebar matches either muscle role.
Keep tag links clickable on exercise cards, and let users open the exercise profile from the rest of the card.

Use the Upper Back tag for traps and rhomboids.
Keep the individual muscle names on their anatomy hotspots.

Use Front Delts, Rear Delts, or Side Delts for shoulder tagging.
Tag Lats and Upper Back by name for the upper torso.

Tag Glutes as a primary muscle group in every squat, lunge, split squat, step-up and leg press.
Their joint action is Knee Extension, or Hip Extension where Glutes is listed first (2026-12-17).
Keep it secondary in Leg Extension, Barbell Push Press, Cossack Squat and the lateral lunges, whose second primary is Adductors (decided 2026-12-03; see `planning/ANATOMY_REVIEW.md`, A15).

## Anatomy figure

The rotating figure is built by `anatomy-turntable.js` from the page's `data-anatomy-muscles` and one shared atlas of ellipses.
Besides the tag names, the atlas has individual regions such as `Traps`, `Upper Traps`, `Rhomboids` and `Lower Traps` (the Upper Back tag, painted as `Lower Traps` where an exercise mainly works the lower traps, such as Cable Y Raise), and `Calves` and `Soleus`.
Each region is two spans: `.rotation-muscle-overlay` (`mix-blend-mode: color`, which keeps the skin's shading) and `.rotation-muscle-lift` (`lighten` with a deep amber or cyan, so paint on the dark shorts reads clearly while paint on skin is unchanged).
Paint is drawn secondaries first, so a primary is never covered; hotspots stay in the page's order (primary first for keyboard and screen readers), with primaries raised above secondaries.
On a tie in primaries shown, a profile opens on the front or back view that shows its first-listed primary.

A `.paint-cover` span in a movement figure (`anatomy-rotation.css`) greys out paint baked into an illustration that the tags no longer support, until the image is repainted.
Remove the span when its master is replaced.
The list is under "Artwork to regenerate" in `planning/ANATOMY_REVIEW.md`.

## Retired profiles

`archive/` holds files that no page, script, style, offline list or tool uses (moved 2026-12-03): `exercise.js` (an early history script), `anatomy-rotation-preview.html` (the approved rotation prototype; its links point one folder up, so its figures still show, though its chart styles and log link do not work from there), `home-workout-art.webp` and the 2026-11-21 handoff snapshot (`archive/handoff/`).
Nothing in the app may link to `archive/`; move a file there only when nothing requests it, and never a page a saved workout or bookmark could open.
`verify-project.cjs` fails if `exercise.js` or the preview page come back to the root.

`assisted-dip.html` and `assisted-pull-up.html` left the catalog on purpose (EXPANSION_REVIEW P9) but stay at their addresses: a summary shows a retired exercise's name without a link, but a bookmark, the browser's history or the phone's saved copy can still open them.
Each shows "This exercise is no longer in the library.
Workouts you logged with it stay saved."
(`.profile-retired` in `styles.css`), and its history section says the workouts are in All workouts (`history.html?view=workout`), since these pages don't load `history.js`.
Keep them in place.
