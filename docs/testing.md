# Testing

`node tools/verify-project.cjs` runs every `tools/test-*.cjs` suite plus the checks on profiles, references, the offline stamp, the font and the food list. Run one suite alone with `node tools/test-<name>.cjs`. It does not replace looking at the screen in a browser: check 320 and 375 px first.

No test may reach a live service or use a real key.

## Browser checks

They are beside the checkouts, in `~/Projects/Workout-app.tools/browser-checks` (not in this repository).
Each drives a headless Chrome of its own with an empty profile and throws on a wrong value.
From that folder: start `APP_ROOT=<checkout> PORT=<port> node serve-check.cjs` in the background, then `APP_ROOT=<checkout> APP_BASE_URL=http://127.0.0.1:<port>/ SHOTS=<folder> node cdp.cjs s-home.cjs`, or `node run-checks.cjs s-home.cjs s-logger.cjs ...` for several at a time.
`paths.cjs` finds Chrome and the checkout.
`s-photos.cjs`, `s-units.cjs` and `n-food-edit.cjs` want an older app served beside it (`OLD_ROOT`), and the `d3-*` checks and `phone-update.cjs` (the phone's update with data in every store, and backups both ways) a server of their own with `PHONE_ROOT` (the header of `serve-check.cjs` says how).
`MOUNT=/Workout-app` serves everything under that path, as published; run `phone-update.cjs` and `d3-sw-update.cjs` that way too.
`s-nutrition.cjs` runs the other Nutrition checks.
`full-run.sh <checkout> <out folder>` runs them all in two lanes on servers of its own; run it in the background.

## Mutation tests

After changing `progression.js`, `program.js`, `coach.js` or their tests, also run `node tools/mutate.cjs`.
It breaks one rule at a time in a throwaway copy and confirms the tests fail.
A `SKIPPED` line means an entry in that file no longer matches the code and needs updating.
