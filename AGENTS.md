# Workout Optimizer

Offline workout and nutrition web app. Plain HTML, CSS and JavaScript: no build step, packages, backend or accounts. Live at https://albert-0cs.github.io/Workout-app/ from `main`.

## Safeguards
1. **Ask before pushing `main`.** A push updates the live app on the owner's phone.
2. **Never break saved data.** Only add optional fields. Never rename or reshape a saved key, store, field, exercise id or program day id.
3. **Test before release.** `node tools/verify-project.cjs` must pass, plus the browser checks for screens you changed (`docs/testing.md`).

## Find what you need
Open only the file for your task. Each line in `docs/` holds about one fact, so search first: `grep -rn "<word>" docs`.

| Working on | Read | Main code |
| --- | --- | --- |
| Exercise pages, library, tags, anatomy figure | `docs/exercises.md` | `library.*`, `anatomy*.js`, `<exercise>.html` |
| Adding an exercise | `docs/adding-an-exercise.md` | `library.html`, a new profile page |
| Home, first run, Settings, starting a workout | `docs/home.md` | `home*.js`, `first-run.js`, `settings.js`, `start-flow.js` |
| Workout logger, summary, rest timer | `docs/logger.md` | `workout*.js`, `logger-extras.js` |
| Next targets, stalls, breaks | `docs/progression.md` | `progression.js` |
| Programs, splits, schedule | `docs/programs.md` | `program.js`, `program-setup.js` |
| Function shapes for the two above | `docs/progression-api.md` | same |
| Coach (rules) | `docs/coach.md` | `coach.js` |
| AI Coach (model) | `docs/ai-coach.md` | `coach-ai*.js`, `coach.html` |
| Progress tab, personal bests, weekly sets | `docs/progress.md` | `progress-*.js`, `records.js`, `weekly-sets.js` |
| Food log | `docs/nutrition/day-log.md` | `nutrition.js`, `nutrition-data.js` |
| Calorie targets, diet styles | `docs/nutrition/targets.md` | `nutrition-data.js`, `target-steps.js` |
| Weight, body fat, measurements | `docs/nutrition/body.md` | `nutrition-progress.js` |
| Progress photos | `docs/nutrition/photos.md` | `nutrition-photos.js`, `nutrition-zip.js` |
| Water, steps, calendar strip | `docs/nutrition/water-steps.md` | `nutrition-data.js`, `calendar-strip.js` |
| Barcode scan | `docs/nutrition/barcode.md` | `nutrition-scan.js`, `nutrition-barcode.js` |
| Food search (online) | `docs/nutrition/food-search.md` | `nutrition-online.js` |
| Units, USDA foods | `docs/nutrition/units-and-usda.md` | `nutrition-local.js`, `data/` |
| Backup, restore, stored fields | `docs/data-and-backup.md` | `workout-storage.js`, `nutrition-storage.js`, `home-data.js` |
| Page moves, sheets, animation | `docs/motion.md` | `app-navigation.js`, `sheet-motion.js`, `motion.js` |
| Colours, charts | `docs/design.md` | `styles.css`, `chart.js` |
| Spacing, type, motion tokens, screen layouts | `docs/design-system.md`, `docs/design-principles.md` | `styles.css` |
| Accessibility | `docs/accessibility.md` | |
| Images, offline worker, tab bar, publishing | `docs/offline-and-publishing.md` | `service-worker.js`, `tools/` |
| Tests | `docs/testing.md` | `tools/test-*.cjs` |

## Commands
```sh
node tools/serve.cjs            # http://127.0.0.1:8000/ (add ?preview=sample to Home for sample data)
node tools/verify-project.cjs   # all unit tests and structure checks, about 10 seconds
node tools/stamp-offline.cjs    # after changing any app file, profile or picture
node tools/make-images.cjs      # after adding or replacing a PNG master
```

## Easy to get wrong
- A new app file also goes in `shellFiles` in `service-worker.js`.
- A new field on a saved workout also goes in the restore lists in `workout-storage.js`.
- Two copies of the sheet, toast and field helpers exist: `nutrition.js` / `.css` and `progress-body-ui.js` / `.css`. Change both.
- Close a bottom sheet through `sheet-motion.js`, never `dialog.close()`.
- The security policy blocks inline scripts, `<style>` tags and script-written style attributes.
- The root PNGs are masters that exist only on this Mac and are ignored by git. Never delete them.

## Where the rest is
- `planning/`: open work only (artwork to redraw, new exercise drafts, the joint action table, the font check).
- Status, plans and decisions: the vault, `10-Projects/workout-app/`.
- Old reviews and briefs: git history, for example `git show cc84dcf:planning/<name>`. Code comments that name a missing `planning/` file mean that history.

## Keeping this fast
Update the one `docs/` file your change affects: current behaviour only, one sentence a line. Dates, reviews and progress go in the vault, not here.
