# Exercise profiles

Use the Stiff-Legged Deadlift profile in `stiff-legged-deadlift.html` as the layout template for all exercise profiles. Put the title and short form caption above two unframed figures, the movement and a rotating anatomy figure. Match the visible heights and align the baselines when the figures sit side by side. Place the main muscle action alongside the movement. Use amber for primary muscles and cyan for secondary muscles. Show muscle details on hover, tap, or keyboard focus.

Reuse the grayscale anatomy model and the shared turntable views throughout the library. Let users drag directly on the figure to rotate it. Keep visible rotation arrows and angle controls off the profile.

Keep optional form cues and exercise history below the figures. History includes session dates and Week, Month, and Year trends for volume and strength.

Include a short tap hint below the muscle diagrams and check the hotspots at phone widths. Show one muscle tooltip at a time across the figures. In exercise history, show daily sets in a grid of square cards, link the last-session summary to its sets, and let users open a period's workouts from the chart or its values table.

Place search tags above the title on exercise cards and profiles. Always order them as joint action first, primary muscle groups second, and secondary muscle groups last. Use purple for joint actions, amber for primary muscle groups and cyan for secondary muscle groups, on both library cards and full profiles, so a tag's color matches the anatomy figure everywhere. Body-section colors (lower body lime, upper body blue, arms pink, core green) appear only in the library sidebar, where muscle filters match either role. Link each muscle tag to a library view of exercises that primarily target that muscle group. Link joint-action tags to their own facet.

## Future exercise library

Let users stack exercise tags as filters. Results must match every active filter. Show a folder-style breadcrumb trail, such as **All exercises → Hamstrings → Hip Extension**. Selecting an earlier step keeps the filters through that step and clears the later ones, so users can continue browsing from that point.

Group sidebar tags by body section. A muscle filter in the sidebar matches either muscle role. Keep tag links clickable on exercise cards, and let users open the exercise profile from the rest of the card.

Use the Upper Back tag for traps and rhomboids. Keep the individual muscle names on their anatomy hotspots.

Use Front Delts, Rear Delts, or Side Delts for shoulder tagging. Tag Lats and Upper Back by name for the upper torso.

Tag Glutes as a primary muscle group, with Hip Extension as a joint action, in every squat, lunge, split squat, step-up and leg press. Keep it secondary in Leg Extension, Barbell Push Press, Cossack Squat and the lateral lunges, whose second primary is Adductors (decided 2026-12-03; see `planning/ANATOMY_REVIEW.md`, A15).

## Anatomy figure

The rotating figure is built by `anatomy-turntable.js` from the page's `data-anatomy-muscles` and one shared atlas of ellipses. Besides the tag names, the atlas has individual regions such as `Traps`, `Upper Traps`, `Rhomboids` and `Lower Traps` (the Upper Back tag, painted as `Lower Traps` where an exercise mainly works the lower traps, such as Cable Y Raise), and `Calves` and `Soleus`. Each region is two spans: `.rotation-muscle-overlay` (`mix-blend-mode: color`, which keeps the skin's shading) and `.rotation-muscle-lift` (`lighten` with a deep amber or cyan, so paint on the dark shorts reads clearly while paint on skin is unchanged). Paint is drawn secondaries first, so a primary is never covered; hotspots stay in the page's order (primary first for keyboard and screen readers), with primaries raised above secondaries. On a tie in primaries shown, a profile opens on the front or back view that shows its first-listed primary.

A `.paint-cover` span in a movement figure (`anatomy-rotation.css`) greys out paint baked into an illustration that the tags no longer support, until the image is repainted. Remove the span when its master is replaced. The list is under "Artwork to regenerate" in `planning/ANATOMY_REVIEW.md`.

# Images

The PNGs at the project root are masters. They stay on this computer and are not published (`.gitignore`). Pages, scripts and CSS use WebP copies only: `<name>.webp` (up to 1200 px) on profiles and the anatomy figure, and `thumbs/<name>.webp` (up to 480 px) on library cards, the logger and the picker. After adding or replacing a PNG, run `node tools/make-images.cjs`. It converts only new or changed masters with headless Edge or Chrome, points the references at the copies and rewrites `thumbs/offline-images.json`, the list the offline worker saves at install. `verify-project.cjs` fails on any PNG reference outside `assets/` and on an out-of-date thumbnail list. The app icons in `assets/` stay PNG.

# Offline and publishing

`service-worker.js` serves the app's own pages, scripts and styles (its `shellFiles` list) from a saved set at once, with no network wait, so tab switches are instant. The set is named by `shellVersion`, a fingerprint of those files. **After changing any of them, run `node tools/stamp-offline.cjs` before publishing**, or phones keep the old set; `verify-project.cjs` fails until you do. A new fingerprint makes phones download the whole new set in the background and use it from the next page opened. Exercise pages and pictures keep the network-first behavior with the 3 s weak-signal fallback. Pages fade into each other (`@view-transition` in `styles.css`), and `app-navigation.js` is `blocking="render"` so the tab bar is there at first paint. Publishing is a commit and push of `main`; GitHub Pages redeploys in about a minute. git is not on PATH on this computer: use the git bundled with GitHub Desktop (`%LOCALAPPDATA%\GitHubDesktop\app-<version>\resources\app\git\cmd\git.exe`).

# Homepage

`index.html` is the homepage (`home.css`, `home.js`), the first screen users see. Keep it welcoming and beginner-friendly, with useful detail for experienced lifters. The month calendar strip sits at the very top, and the next-workout card leads the Workout section. Keep the sections in this order: **Workout** (Start new workout, Last workout, Exercise history), **Recent stats**, then **Exercise library**. Last workout and Exercise history sit side by side on desktop and stack on phones.

**Start new workout** opens the logger. Show **Resume workout** with the workout name, start date and logged set count when a draft exists. Show friendly empty states until the first workout is logged. Use the labeled `?preview=sample` mode for sample numbers.

Below the stats, `home-data.js` draws two more sections, hidden in `?preview=sample`: **Body weight** (the owner's own weigh-ins, one per date, through `workoutStorage.readBodyweight` / `saveBodyweight` / `removeBodyweight`) and, after the library, **Your data** (**Download backup** and **Restore from file**). A backup holds workouts, program, answers, unit and weigh-ins, and never the unfinished workout or a coach key. A restore merges: it adds what the browser lacks, deletes nothing, and replaces the program and unit only when asked and no workout is unfinished. `node tools/test-backup.cjs` covers it.

Recent stats open on the current week (Monday–Sunday) and can switch to 2 weeks, Month (calendar month, weekly bars) and Year (last 12 months, monthly bars). Show workouts logged, weight lifted (weight × reps, in lb), sets, reps, personal bests and the week streak, with a graph that can switch between weight lifted, workouts and sets.

# Workout logger

`workout.html` (`workout.css`, `workout.js`, `workout-storage.js`). **Finish exercise** closes the open exercise (the draft's `active` becomes `null`) and asks for the next one: **+ Add exercise** or **Finish workout**. The closed card keeps **+ Add set** to go back to it. **Finish workout** shows the green completion checklist. Its animation plays only right after finishing, and only when reduced motion is off; a saved summary link shows it without animation.

The summary page is the one place a finished workout is changed. It offers **Edit workout** and **Delete workout** under Back to home. The editor is drawn by `workout-edit.js`, and saves through `workoutStorage.updateWorkout`. Delete goes through `deleteWorkout`, which remembers the id so a restore doesn't bring it back. Both drop the owner's typo answer about that workout. `workout.html?summary=<id>&edit=1` opens the editor, and the logger links to it with **Fix it now** after a **No, a typo** answer. A working set still needs its rating, except an old unrated set left as it was.

**The code coach** (built 2026-11-28, off by default) is `coach.js`: pure like `progression.js`, it reads history only through `progression.js` (`sessions`, `nextTargets`, `stall`) and keeps every judgment number in its `settings`. The owner turns it on in Home's **Coach** section (`home-data.js`, hidden in `?preview=sample`), which also has **Export coach log**. With it on, `planFields` in `workout.js` asks `workoutCoach.advise` at Start, after the break check and the owner's answers. A target it changes shows its reason on the card with **Use the rule's target instead**, and the coach's table then owns the stall question. It may add a "Raise the top of the range?" question, which widens the range in the program. Each exercise saves `targetSource` (`rules`, `coach`, `rule-chosen`, `back-off`) and `backedOff`. The switch (`workout-optimizer:coach`) and the log (`workout-optimizer:coach-log`, newest 500) are never in a backup. Every coach save fails quietly, and a draft or finish that doesn't fit drops the oldest coach log records first. No AI call, key or network code. That is the owner's decision after 6 to 8 weeks of log. Spec: Coach Table and Coach Limits in the vault. Tests: `node tools/test-coach.cjs`.

Every working set needs a reps-left (effort) rating before the next set can be logged, the exercise finished or the workout finished (owner's decision, 2026-11-28). Warm-up sets are exempt. The ask is worked out from the saved sets, so it survives a reload.

# Color system

Use the palette in `styles.css`: neutral graphite surfaces, borders and text (owner's decision, 2026-11-29), with teal as the one accent. **Teal** (`--primary`) identifies the main action, links, focus and selection. **Amber** (`--amber`) identifies primary muscles, **cyan** secondary muscles, and **violet** joint actions. Keep those tag colors consistent with the artwork, and keep body-section colors in the library sidebar. **Green** (`--green`) identifies workout completion. Graph bars use their metric's `--chart-*` token. On the homepage graph only the bar for the current day, week or month carries that color, and the other bars sit in a neutral step (`current` in `chart.js`). Stat cards are numbers only, with no glyphs: three lead figures (workouts logged, weight lifted, week streak) and a strip of supporting counts (sets, reps, personal bests). Titles and row text use `--text`. A row that opens something uses a teal `›`. Use tonal card surfaces and the shared `--primary-hover` and `--primary-border` tokens for control states.

# Graphs

Every graph in the app uses the shared bar chart in `chart.js` / `chart.css` (`window.WorkoutChart.render`): the same layout, a labeled vertical axis on the left, and a details tooltip on hover, tap or keyboard focus (arrow keys move between bars). The homepage graph covers all workouts; a profile's history graph covers only that exercise. Don't add a separately drawn chart.

The brand link on every page goes to the homepage. Exercise names and the catalog count on the homepage come from `library.html`, and exercise IDs are the profile file names (e.g. `romanian-deadlift`).

# Progression rules

`progression.js` (`window.workoutProgression`) works out the next target for every set of an exercise: `nextTargets`, `asksToLower`, `warmupGuess` and `stall`. It also holds the three guards the owner approved on 2026-11-26: the break check (it needs today's date), the typo question and the guess at warm-ups in workouts saved before warm-up marks. It is plain arithmetic on saved workouts, with no storage or page access. `index.html` and `workout.html` load it (since 2026-11-27). Its spec is `Knowledge Base/8 Intelligence/Progression Rules.md` in the vault one level up; change the note and the code together. Every judgment number sits in the `settings` object at the top of the file. Run `node tools/test-progression.cjs` after any change; `node tools/verify-project.cjs` runs it too. `planning/PROGRESSION_HANDOFF.md` records what is built, what the interface needs, and who owns which file.

# Programs

`program.js` (`window.workoutProgram`) holds the splits (grouped by `frequency`, plus custom splits), the shape of a saved program (version 2: each day carries its muscle tags, and the program its `schedule`: `weekly`, `rotation` or `flexible`), the template changes (`addExercise`, `removeExercise`, `moveExercise`, `setSets`, `setExercise`, `replaceExercise`, `copyDay`), `check` (everything wrong with a program), and the order of workouts: `agenda` (which workout is open on a date), `calendar`, `upcoming`, `skip`, `skipMissed` and `moveDay` (a training day moved to another weekday; the weekdays it replaces are kept in `program.earlier` with the date they ran until, so earlier dates stay as they were planned) and `settleMove` (the builder calls it on save, in case today's workout was done after a day was moved). A missed workout stays pending until it is done or skipped, and no workout can be started before its date. `plans` turns a program day into the plans `progression.js` takes. It is plain data and arithmetic, with no storage or page access. `index.html`, `workout.html` and `program.html` load it; `equipment.js` (`window.workoutEquipment`) lists each exercise's one equipment tag by name (barbell, dumbbell, machine, plate, cable, smith, bodyweight; settled by the owner on 2026-11-28, and `verify-project.cjs` checks every library exercise has one), read by the Program page and the logger for the equipment filter and an exercise's starting weight jump (`jumpsFor`, `jumpQuestion`; plate-loaded machines offer plate pairs). A variant with other equipment becomes an exercise of its own; `program-setup.js` draws setup and the builder, and the program is saved through `workoutStorage.readProgram` / `saveProgram`. A saved workout fills a slot through `programId`, `programDayId` and `programDate`. Its spec is the Programs notes in `Vision Board/2 Roadmap/Phase 3 Programs/` in the vault one level up. The muscle names on each split day must be muscle-group tags that `library.html` really uses, and a day's id is saved with each workout, so no two splits may share one and an existing id must never be renamed; the tests check both. Run `node tools/test-program.cjs` after any change; `node tools/verify-project.cjs` runs it too.

After changing `progression.js`, `program.js`, `coach.js` or their tests, also run `node tools/mutate.cjs`. It breaks one rule at a time in a throwaway copy and confirms the tests fail. A `SKIPPED` line means an entry in that file no longer matches the code and needs updating.
