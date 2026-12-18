# Step A, the paused update: fixes after the two reviews (2026-12-17)

1. **"+ Add exercise"** (`workout.html:223`): the words are one item of the flex button, so the space stays. `d2-logger-coach.cjs` measures the gap between the words at 375 px and checks for "+ Add" alone at 320 px.
2. **README** (lines 3, 13, 68, 72): 15 ready-made splits or your own; it asks before it backs off, swaps an exercise or changes your program; no server of its own; the program builder lists assisting sets separately. `DESIGN_SYSTEM.md` said 17 splits too.
3. **Unit kept after a switch** (`nutrition-data.js` `keptAmount`, `noteKept`, `shownOf`; `nutrition.js` `amountControls`): 100 g switched to lb shows 0.22 lb, which alone is 99.8 g, so the unit was dropped. The note now also has an optional `of`, the exact g or ml kept: `{ amount: 0.22, unit: 'lb', of: 100 }`. The stored amount, unit and totals are as before. `c262570` accepts the entry, food and meal, and shows "100 g". Notes without `of` are judged exactly as before.
4. **Long names** (`nutrition.css:87`): two lines at most on the day. The saved name, the button's name and the edit sheet keep all of it.
5. **Out of space** (`library-offline.js` `savedOrder`, `start`): this run's guides are taken off first, then earlier runs', until about 6 MB is free. The card says how many, and still says it on the next visit (`gaveBack` in the guides record). A full set that lost guides this way becomes a partial one, so nothing is downloaded again without a tap.
6. **`writeTogether`** (`workout-storage.js`, `tools/test-backup.cjs`): both diffs applied. The order comment now says what the sort does: values the save made larger go back first.
7. **Browser checks**: `serve-check.cjs` takes `MOUNT=/Workout-app`. `d3-sw-update.cjs`, `d3-offline-guides.cjs` and `phone-update.cjs` take the cache names from `APP_BASE_URL`. `phone-update.cjs` finishes a workout and begins another on the new version, and goes back through a real revert: the older files are served and the worker changes by itself. `n-food-edit.cjs` sets aside only its own 404. `n-a11y.cjs` was an older copy of `s-a11y.cjs` and now runs that one.
8. **Body when the database never opens** (`nutrition-progress.js:43`): after 8 seconds it says so; if the database answers later, the cards replace the message. `n-merge-fixes.cjs` checks this and item 4.

## Results (stamp `4e726ab21f`, version date 2026-12-17)

- `verify-project`: passed, 607 tests in 22 suites (3 new in this round: 2 backup, 1 units), plus new assertions in the offline worker's test.
- Browser checks: 40 of 40 passed, `s-data-safety`, `s-backup`, `s-nutrition`, `phone-update` and `d3-sw-update` included. `phone-update` and `d3-sw-update` passed again under `/Workout-app/`.
- Not run: `nds-measure` and `nds-ring`, print-only probes of Home's removed water circles.
