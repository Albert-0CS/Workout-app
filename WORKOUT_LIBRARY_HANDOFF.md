# Workout library handoff

Extend the app with the exercises named in the next task. Start with `AGENTS.md` for the standing design and behavior rules. The app uses local HTML, CSS, JavaScript, and PNG assets. Open `library.html` as the catalog entry point.

## Profile templates

| Exercise | Profile | Joint action | Primary muscle | Secondary muscles |
| --- | --- | --- | --- | --- |
| Stiff-Legged Deadlift | `stiff-legged-deadlift.html` | Hip Extension | Hamstrings | Glutes, Lower Back |
| Barbell Hip Thrust | `barbell-hip-thrust.html` | Hip Extension | Glutes | Hamstrings |

`stiff-legged-deadlift.html` sets the layout. `barbell-hip-thrust.html` is the example for adding a separate exercise page with its own illustrations and history data.

The catalog has 47 linked profiles, including Calf Raises and Pull-Ups. The latest batch added 12 machine, 7 cable, and 5 barbell exercises.

The profiles share the rotating anatomy model. `incline-db-press.html` opens on a front view for its chest and shoulder targets. `romanian-deadlift.html` opens on a back view for its hamstrings and supporting muscles. The deadlift template uses the painted turntable assets.

## Adding an exercise

1. Create a profile HTML page and an `.exercise-result` card in `library.html`. Link the card's title to the profile and use its movement image as the thumbnail. The title link covers the card surface, with the tag links and the joint action independently clickable. Keep the thumbnail as the card's own `img` (`.exercise-result > img`) and the movement art as the `img` directly inside the profile's `.profile-movement`: the Library-to-profile push grows one into the other ("Page moves" in `AGENTS.md`). A new profile needs nothing else for its move, since any page not in `pageDepths` (`app-navigation.js`) counts as a profile.
2. Keep only muscle tags above the title, **Primary** first and then **Secondary**, on both surfaces. Secondary links use `data-muscle-role="secondary"`. Library cards, full profiles and the workout logger use amber for primary and cyan for secondary; the body-section colors appear only in the library sidebar. Put the **joint action** right under the title as one teal link in `<p class="joint-actions">`. Every exercise has exactly one, chosen by its first-listed primary muscle. Match the same tags, joint action and spelling in the card and on the profile, and use the joint action as the movement figure's caption.
3. Add `data-tag` to each card tag and to the card's joint action. Use the existing key patterns, such as `movement-action:hip-extension` and `muscle-group:glutes`. Link to the corresponding `library.html?tag=…` view. A muscle tag link opens the exercises that primarily target that muscle, including when the muscle is secondary on its source card.
4. Keep the short form caption, movement illustration, rotating anatomy figure, and joint action callout. Put the tap hint, optional form cues, and history below the figures. Reuse the shared styles, anatomy scripts, and history scripts. Load `anatomy-turntable.js` before `anatomy-rotation.js` and `anatomy.js`.
5. Use transparent movement art with accurate dimensions and alt text. Set `--movement-ratio` to width divided by height, `--movement-content` to the visible vertical fraction, and `--movement-bottom` to the normalized last visible row. The rotation CSS uses these values to match the silhouettes and line them up. Put the exercise's muscle name and role pairs on the stage in `data-anatomy-muscles`. The shared region geometry in `anatomy-turntable.js` assigns amber and cyan highlights and creates the details for each viewing angle.
6. Map the interactive muscle buttons to the new image coordinates. Use `--area` for pointer hit regions and `--touch-area` for larger phone targets. Set the muscle name, role, and accessible label. Use the shared tooltip code, which supports hover, tap, keyboard focus, and Escape. Check that a new selection replaces the open tooltip across figures.
7. Use the history section for workout dates, day-by-day sets, and Week, Month, and Year trend views for volume and strength. The original two profiles show labeled sample data. The profiles added from the draft explicitly use an empty `history-sample-sessions` JSON array so they show no workouts. For sample data, use a `date` in YYYY-MM-DD format and a `sets` array of `[pounds, reps]` pairs per session. Check that the last-session summary, chart points, and values table open the relevant workouts when data exists.

## Catalog and filter behavior

- `library.js` builds filter choices from card tags. Muscle tags appear once under **Lower body**, **Upper body**, **Arms**, or **Core**. **Joint action** has a separate teal group. The section lists live in `exercise-catalog.js` (`window.exerciseTagSection`), shared by the library sidebar and the workout logger's focus picker; update them there when adding a new upper-body, arm, or core muscle tag.
- A sidebar muscle filter matches either muscle role. A direct muscle link from a card or profile matches the primary role. Joint-action filters match the tagged action.
- Active sidebar filters stack with AND matching. Joint actions are the exception: an exercise has only one, so picking another in the sidebar replaces the first, and an old link with two matches either one. The breadcrumb follows selection order. Clicking an earlier step keeps filters through that step and clears the later ones. Keep existing direct links and bookmarked filters working.
- Use the existing exercise names and slugs for shared tags so the same filter applies across exercises.

## Verification

- Open the library, select a card, then try its tag links and the profile's library navigation.
- **Glutes + Hip Extension** includes Stiff-Legged Deadlift and Barbell Hip Thrust. The direct **Glutes** tag includes Barbell Hip Thrust and other primary Glutes entries. **Glutes + Lower Back** in the sidebar includes Stiff-Legged Deadlift and Romanian Deadlift. (The Spinal Erectors tag was merged into Lower Back; old links still resolve. The anatomy hotspot keeps its own name, Erector spinae.)
- Test the new profile at widths of 320, 375, and 430 px. Check direct rotation, touch targets, tooltip fit, and that only one tooltip appears. Check keyboard focus and dismissal. At desktop widths, check that the figures share a baseline and their visible heights match.
- Prior checks covered both existing profiles' tap-target geometry and tooltip logic at those widths. The in-app browser blocked direct local `file:` pages, so the existing profiles still need live mobile verification.
