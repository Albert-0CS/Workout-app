# Colours and graphs

## Colours

Use the palette in `styles.css`: neutral graphite surfaces, borders and text (owner's decision, 2026-11-29), with teal as the one accent.
**Teal** (`--primary`) identifies the main action, links, focus, selection and the joint action.
**Amber** (`--amber`) identifies primary muscles, and **cyan** secondary muscles.
Keep those tag colors consistent with the artwork, and keep body-section colors in the library sidebar.
**Green** (`--green`) identifies workout completion.
On the Nutrition day screen and Home's card, the goal circles use `--water` (sky blue, `#38bdf8`, close to `--cyan` but always labelled "Water") and `--steps` (`--green`), each with its percent written inside (2026-12-04).
Graph bars use their metric's `--chart-*` token.
On the homepage graph only the bar for the current day, week or month carries that color, and the other bars sit in a neutral step (`current` in `chart.js`).
Stat cards are numbers only, with no glyphs: three lead figures (workouts logged, weight lifted, week streak) and a strip of supporting counts (sets, reps, personal bests).
Titles and row text use `--text`.
A row that opens something uses a teal `›`.
Use tonal card surfaces and the shared `--primary-hover` and `--primary-border` tokens for control states.

## Graphs

Every graph in the app uses the shared bar chart in `chart.js` / `chart.css` (`window.WorkoutChart.render`): the same layout, a labeled vertical axis on the left, and a details tooltip on hover, tap or keyboard focus (arrow keys move between bars).
The graph on Progress, Workout covers the workouts Show picks; a profile's history graph covers only that exercise.
Don't add a separately drawn chart.
The one line chart is `WorkoutChart.renderLine` (2d, D33, Progress, Body): dots for readings and a line for a trend over dates, on an axis that starts near the values, with the same axis classes, tip and keys.
`render` takes an optional `include`, a value the axis must reach (the Nutrition section's target; without it the axis is as before), and leaves `container.woChartY`, the axis's value-to-height function, for a line drawn over it.
A chart draws itself in once per container (`animate: false` skips it), so keep one container and render into it again (a pixel compare of Home's and a profile's chart before and after is `Workout-app.tools/browser-checks/d2d-chart-pixels.cjs`).

The brand link on every page goes to the homepage.
Exercise names and the catalog count on the homepage come from `library.html`, and exercise IDs are the profile file names (e.g. `romanian-deadlift`).
