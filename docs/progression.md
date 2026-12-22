# Progression rules

`progression.js` (`window.workoutProgression`) works out the next target for every set of an exercise: `nextTargets`, `asksToLower`, `warmupGuess` and `stall`.
It also holds the three guards the owner approved on 2026-11-26: the break check (it needs today's date), the typo question and the guess at warm-ups in workouts saved before warm-up marks.
It is plain arithmetic on saved workouts, with no storage or page access.
`index.html` and `workout.html` load it (since 2026-11-27).
Its spec is `10-Projects/workout-app/specs/coach/Progression Rules.md` in the vault; change the note and the code together.
Every judgment number sits in the `settings` object at the top of the file.
Run `node tools/test-progression.cjs` after any change; `node tools/verify-project.cjs` runs it too.
Function shapes: `docs/progression-api.md`.
