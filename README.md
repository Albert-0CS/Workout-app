# Workout Optimizer

A private strength-training and nutrition log that works offline on a phone. It is for people who lift with a program and want to know **why** the bar goes up: every target it sets comes with its reason, and nothing changes without asking. There is no account, no server and no tracking; everything stays in the phone's browser, with a backup file you keep.

It is a web app installed to the Home Screen (published on GitHub Pages: <https://albert-0cs.github.io/Workout-app/>), written in plain HTML, CSS and JavaScript: no build step and nothing to install. The one third-party library, the ZXing barcode reader, is bundled in `vendor/`.

<!-- For the lead: retake the three screenshots after the merge (Home is trimmed in this release), at 390 x 844 and device scale 2. -->

| Home: today's workout | The logger: one exercise at a time | An exercise profile |
| --- | --- | --- |
| ![Home with today's program workout, its targets and the calendar strip](docs/readme/home.webp) | ![The logger: Barbell Back Squat open, its sets as a table with last time beside each, the tick to log a set](docs/readme/logger.webp) | ![The Barbell Back Squat profile: the movement picture and the anatomy figure you turn with a finger](docs/readme/profile.webp) |

**What it does**

- **Programs and the logger.** 17 splits (weekly, rotation or your own schedule). The logger starts each set on its target with last time beside it; a tick logs it, a one-tap "reps left" rating follows, and a rest timer runs. Done / Now / Up next keeps the whole workout in view.
- **Progress.** One tab with **Body | Workout | Nutrition**. Body has the weight trend, body fat, measurements and progress photos; Workout has the history, personal bests, stats and sets per muscle for the week; Nutrition has calories, macros and statistics over time. A stimulus figure shades each muscle by the work it got in the week: each working set counts fully for the muscles it mainly trains and a quarter for the muscles that assist.
- **Nutrition.** A food log with 7,700 generic foods on the phone (USDA), Open Food Facts brands and barcode scans only when you ask, units that convert without changing what is stored, calorie and macro targets with the reason for each number, water, steps, weigh-ins, body fat, measurements and progress photos.
- **The library.** 211 exercises, each with a movement picture and an anatomy figure (amber for main muscles, cyan for helpers, violet for the joint action).

## Run it and test it

Needs only [Node.js](https://nodejs.org/) (version 26 is what the checks run on). Nothing to install.

```sh
node tools/serve.cjs            # then open http://127.0.0.1:8000/
node tools/verify-project.cjs   # every unit test and structural check; must print PASS
```

`serve.cjs` sends `Cache-Control: no-cache`, so the browser never mixes edited and cached files. Keep the same host and port: saved data belongs to that address. Add `?preview=sample` to Home for labelled sample numbers. `verify-project.cjs` runs 472 unit tests in 17 suites plus the offline worker's test, and checks the 211 profiles and every local reference, the offline fingerprint, the font and the food list. <!-- For the lead: recount after the merge (add the PASS lines' numbers). --> A GitHub Action (`.github/workflows/verify.yml`) runs the same on every push to `main` and every pull request. It reports; it does not stop publishing: GitHub Pages publishes `main` on its own, so run the checks before pushing. After changing any file the offline worker saves, run `node tools/stamp-offline.cjs`.

## How it is built

```mermaid
flowchart LR
  subgraph Pages
    H[index.html<br>Home] --- L[workout.html<br>logger]
    L --- N[nutrition.html<br>Nutrition]
    N --- P[history.html<br>Progress]
    P --- G[program.html<br>Program] --- B[library.html<br>+ 211 profiles]
  end
  subgraph Rules["Pure rule modules (no storage, no page; unit tested)"]
    PR[progression.js<br>next targets]
    PG[program.js<br>splits, schedule]
    CO[coach.js]
    ND[nutrition-data.js<br>targets, trend, checks]
    BC[nutrition-barcode.js]
    RW[records.js, weekly-sets.js]
  end
  subgraph Storage
    WS[workout-storage.js<br>localStorage: workouts,<br>program, weigh-ins, backup]
    NS[nutrition-storage.js<br>IndexedDB: food, targets,<br>measurements, photos]
  end
  SW[service-worker.js<br>offline set, stamped<br>by fingerprint]
  Pages --> Rules
  Pages --> Storage
  SW -. serves every page and script offline .-> Pages
```

Every page reads and writes through the two storage modules only, and asks the pure modules for every decision, so each rule is tested in Node without a browser. Every judgment number lives in one `settings` object at the top of its module.

## How the main rules work

- **Progression targets** (`progression.js`). From the last session of an exercise, with a rep range such as 8 to 12: if every planned set reached the top, add one weight step and go back to the bottom of the range; if a set fell below the range, repeat (or, if you agree, go one step lighter); otherwise each set on its own adds one rep, unless it was rated 0 reps left or is already at the top. Three flat sessions in a row are a stall, answered with a back-off of about 10 % in whole steps. A break of 14, 21 or 42 days repeats, lightens or asks you to choose again. A weight far above recent ones ("315 for 225") is asked about before anything is built on it.
- **Smoothed weight trend** (`nutrition-data.js`, `smooth`). An exponential moving average with α = 0.1 per day, in kilograms; a gap of *n* days moves the trend 1 − 0.9ⁿ of the way to the new weigh-in, so missing days neither freeze nor jolt it. The weekly change and a goal date are shown only once the run of weigh-ins is long and recent enough (28 days, 8 weigh-ins, 2 in the last week).
- **Calorie and macro targets** (`calculateTargets`). Resting energy by **Mifflin-St Jeor** from weight, height, age and sex, or by **Katch-McArdle** from lean mass when you give a body fat %; times an activity factor; plus or minus the pace you pick. Protein is per kg of body weight (or of lean mass), fat has a floor, carbs take the rest, and protein is capped at 35 % of calories. No BMI anywhere.
- **Barcode check digits** (`nutrition-barcode.js`). EAN-13, EAN-8, UPC-A and UPC-E are read, UPC-E is expanded to UPC-A, and every code is stored in the 13-digit GS1 form. The last digit must equal (10 − (sum of digits weighted 3, 1, 3, 1 … from the right) mod 10) mod 10, and a camera read counts only after the same code is read twice within 1.5 s.

## Five decisions and why

1. **No account and no server.** Body data and food logs are sensitive; keeping them on the phone removes the biggest privacy risk and every running cost. The price is backups, so the app makes a backup file and reminds you when something changed since the last one.
2. **Rules, not a model, decide the targets.** A rule can be explained in one sentence on screen and tested; the coach (`coach.js`) is also rules only, off by default, and every change it suggests says why and can be refused.
3. **Saved data never changes shape.** Fields are only ever added, never renamed; older copies of the code are frozen in `tools/fixtures/old-app/` and tested against every new record, so an update or going back a version never loses a workout.
4. **Offline first, with a fingerprinted set.** The phone is used in gyms with no signal. The worker serves the app's own files from a saved set at once; its name is a fingerprint of those files, so a phone can never mix old and new code, and `verify-project.cjs` fails until it is stamped.
5. **Whole sets in every count, and plain words.** A muscle's weekly set count is the sets where it was a main muscle; sets where it only assisted are listed beside it, never added in as half sets, because a number you cannot explain is not useful. Only the stimulus figure's shading weights assisting work (a quarter of a set), and its list still shows whole sets. The same goes for words: "reps left" rather than "RIR", "weight lifted" rather than "volume".

## More

`AGENTS.md` and `CLAUDE.md` hold the full working notes (every rule, check and decision, written for the people and agents who change the code); `planning/` holds the design system (`DESIGN_SYSTEM.md`) and the reviews. Fonts and icons are Plus Jakarta Sans (OFL) and Phosphor (MIT), shipped locally; the barcode reader is ZXing (Apache-2.0); generic foods are from USDA FoodData Central (public domain); brands from Open Food Facts (ODbL).
