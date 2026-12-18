# Step A, the paused update: review 2 (the merged app as used on a phone)

Reviewer 2 of step A, 2026-12-17. Scope: `run2-merge` at `086b697` plus the uncommitted integration edits, compared with `c262570` (the phone). Focus: the whole app at 375 x 812 and 320 x 568, the owner's request of 2026-12-09, seams between the seven tracks, design principles, accessibility, and whether the earlier track reviews' findings were really closed. No app file was edited and nothing was committed.

Everything below was run or read. Where something was not checked, it says so.

## Verdict

**Release after one small fix (M1); fix the README (S1) and the two stale checks (S4) in the same commit.** One Must, and it is a one-line wording fix. Everything the owner asked for on 2026-12-09 is built and works end to end on a phone-sized screen, with realistic data and with none. All 22 Musts from the fourteen track reviews are closed in the code: 20 fixed, 2 settled by a ruling. Two things to fix before the push: the logger's footer button reads "+ Addexercise" at the owner's phone width (M1), and the README states three things that are not true (S1). The rest are small.

Several fixes live only in the uncommitted edits (the seven Progress files in the offline list, the target line's axis, the five `?view=workout` links, the README and its pictures, the motion tokens). They must all be in the commit that is pushed.

## How it was checked

- Served the worktree on port 8421 (a scratch copy of `tools/serve.cjs`), headless Chrome with a throwaway profile, touch emulation on, through a copy of the shared `cdp.cjs`. Scripts, output and screenshots: `/private/tmp/claude-501/s/432179624025/scratchpad/r2/` (`t1` to `t11`, `out-*.txt`, `shots/`).
- `node tools/verify-project.cjs`: PASS (211 profiles, 4,798 local references, 22 suites, the offline test).
- **Empty app:** Home, Nutrition, Progress (Body, Workout, Nutrition), Program, Library, About and the logger at both sizes. No page error, no Content Security Policy report, no sideways scroll, no field under 16 px, no control under 44 px other than links inside sentences on About.
- **A real day** with seeded history (a 3-day program, 11 earlier workouts, 20 days of food with two days skipped, 9 weigh-ins, targets of 2,300 kcal), every step tapped on the screen, at both sizes: Home, "+", Start today's workout, Why this target, all 15 sets with their effort rating, Finish exercise five times, Finish workout, the summary, Share workout, Back to home, Last workout to Progress; Add food from Home, search "chicken breast", a USDA food, two servings, unit to grams, Log; water, steps; Last weigh-in to Progress, Body; Save weight; Progress, Nutrition (this week, last week, Statistics, Day by day); Progress, Workout (Week, earlier weeks back to the first, 4 weeks, Month).
- **Reduced motion** (emulated): no CSS animation or transition longer than 1 ms ran on any of 8 pages, on a section switch, a sheet opening, water, a logged set or the Why sheet. The script-driven bar fill checks the setting itself (`nutrition.js:273-279`).
- **Larger text** (root font size 130 % and 160 %, both widths, 9 pages): no page scrolls sideways. One table is cut (C4).
- **Layout shift** on load with data, 8 pages: 0 on every page (nothing jumps when the numbers land).
- **Links:** every link to Progress from another page names its section (`?view=workout` or `?view=body`); only the tab bar uses the plain address, as designed. `nutrition.html?view=progress` still goes to Body. Home's two preview cards are tappable over their whole area.
- **Earlier reviews:** two helpers read all fourteen track reviews and `APP_SHOWCASE_REVIEW.md` and checked every Must, Should and "Needs at merge" in the working tree; I checked their open items and a sample of the closed ones myself. Results below.
- **Shared browser checks:** ten run against port 8421, eight pass and two fail for reasons in the check (S4); see "Shared checks".

## Must

**M1. The logger's footer button reads "+ Addexercise" at 360 px and wider.**
- Where: `workout.html:223` (`+ Add<span class="footer-add-more"> exercise</span>`); the button is a flex box (`.button`, shown by `workout.css:398`).
- What happens: "+ Add" and the span are two flex items, so the space at the start of the span is dropped. Measured gap between the two words: 0 px at 360, 375, 390 and 430 px. At 320 and 359 px the span is hidden on purpose and the button reads "+ Add", which is right. Pictures: `shots/day-08-alldone-375.png`. On `c262570` the button was plain text and read "+ Add exercise". It came in with the fix for logger review 1, S9, and no check reads the visible words.
- Fix: keep the words in one flex item, `<span>+ Add<span class="footer-add-more"> exercise</span></span>`, so the space is ordinary text again and the spoken name stays "+ Add exercise". (A CSS `gap` without the space would fix the look but make the spoken name "+ Addexercise".) Add an assertion on the gap at 375 px to `d2-logger-coach.cjs`; it passes today because it never reads the visible words.
- Why it is a Must: it is a regression from the version on the phone, on the screen used most, at the owner's phone width, on every workout. Nothing breaks; the button works.

## Should

**S1. The README says three things that are not true.**
- `README.md:13` "17 splits": `program.js` has 15 preset splits, plus your own. Say "15 splits and your own".
- `README.md:3` "nothing changes without asking": targets move by the rules without asking; only the program, a back-off and a swap ask. About review 2 (M3) had this sentence corrected on the About page (`about.html:46`); the README kept the old claim. Use About's wording: "It asks before it backs off, swaps an exercise or changes your program."
- `README.md:72` (decision 5) "sets where it only assisted are listed beside it": true only in the program builder now. Progress shows main-muscle sets only, as the owner asked. Say so.
- Smaller: `README.md:3` "no server" sits beside GitHub Pages and Open Food Facts lookups. "No server of its own" is exact.

**S2. Two Shoulds from Nutrition review 2 are still open (that review put both off as follow-ups).**
- S7: switching the unit without typing an amount loses the unit you chose on the logged row (`nutrition-data.js:270`, the tolerance in `shownOf`). The helper ran it: the oz note is lost for 641 of 991 gram amounts from 5 to 500 g.
- S5: long USDA names stay long on saved rows. Seen on the day screen at 320 px: "Chicken, broilers or fryers, breast, meat only, cooked, roasted" takes four lines in its meal (`shots/food-08-day-full-320.png`); `nutrition.js:1430-1432` prints the stored name.
- Ruling: neither blocks this release. Do S7 in the next Nutrition change (it loses something the owner chose); S5 is cosmetic.

**S3. Out of space during "Download all guides" can still leave too little room for an app update (About review 1, S2, partly fixed).**
- Where: `library-offline.js:476-482` (`giveBack(list, finishedPages)`). Guides are given back only if they were saved in the run that hit the limit; a Continue run that stops after a few guides frees less than the 6 MB an update needs.
- Not reproduced in a browser (a headless profile has no real storage limit); read in the code by the helper and by me.
- Fix: on a space error, give back guides until 6 MB is free, whichever run saved them, and say how many were removed. Fine to ship without it if the owner's phone has room: the 211 guides are 23 MB.

**S4. Two shared browser checks fail, both for reasons in the check, not the app.** (Step A owns the shared checks.)
- `n-a11y.cjs:628` still looks for the old switch, "Workouts" and "Nutrition"; the buttons are now Body, Workout, Nutrition. The run stops there after 265 passing lines, so its last 145 lines (the accessibility tree of Progress, Nutrition, written for the old time-frame view: `[data-nh-frames]`, three charts) never run. This is also what Nutrition review 1, S5 asked for and did not get. Fix: update the names and rewrite that block for the week view, or delete it if `s-a11y.cjs` and `p-progress-page.cjs` cover the section.
- `n-food-edit.cjs:368` asks the server for `old/nutrition.html` to see if an older copy is there. Without one it prints "skip", but the 404 from its own question is counted as a page error and the run fails. All 80 of its real lines pass. Fix: serve the frozen copy under `/old/` in the documented command, or ask in a way that does not log (a list from the server, or an environment variable).

## Could

- **C1. No line for the water or step goal (P2).** The fourth +16 oz says "Added 16 oz of water. 64 oz today." and the circle reads 100 %; "goal reached" exists only in the spoken label (`nutrition-data.js:2276`, `:2284`). Protein has its line (`nutrition.js:1091`). Add ", goal reached" to the toast once a day.
- **C2. This week's nutrition average counts today's unfinished day.** At 10 am with only breakfast logged, Progress, Nutrition said "1,619 kcal a day on average, on 4 logged days" with three earlier days near 2,050, and "Near your calorie target: 1 of 4 days". It was the same on `c262570`. Either leave today out of the average until the day ends, or say "so far today" beside it. See Decisions.
- **C3. After Save weight the cursor stays in the weight field** (`#progress-weight-input` keeps focus), so on a phone the keyboard may stay up over the "Saved: 181.2 lb" line and the graph. Unchanged from `c262570`. Blur the field after a good save; check on the phone first (checklist 6).
- **C4. Day by day table is cut at larger text.** With text at 130 % and a 320 px screen, or 160 % at 375 px, the table under Progress, Nutrition, Day by day is wider than its card (right edge 331 px on a 320 px screen) and the Fat column is cut, with no way to scroll to it. Normal text is fine at both widths. Give `.nh-values` `overflow-x: auto`.
- **C5. The backup reminder does not name what is at risk (P15).** Home says "There's no backup from this device on record yet." The principle's example names the count ("12 workouts and 40 days of food are only on this phone").
- **C6. "All exercises done" makes "+ Add exercise" the filled button and "Finish workout" the quiet one**, and both buttons appear twice on that screen (the card and the sticky footer). Unchanged from `c262570`, so outside this update; the likely next tap is Finish.
- **C7. A rest timer starts after the last set of the last exercise** ("That was the last one." with "Rest · 2:00" above it). Unchanged from `c262570`.
- **C8. Home's title is 28 px; every other page's is 24 px.** Deliberate or not, it is the only difference found in headings, gutters (16 px everywhere), card radius (16 px) and the selected look of every switch (same colors, 44 px, 12 px radius on Progress, Program and Body).
- **C9. Spoken labels say "carbs 1 grams"** in food search results (`aria-label` on a result row).
- **C10. The ruling that removed set counts from the figure's legend (stimulus reviews, M1) is written only in a code comment** (`muscle-stimulus.js:190-193`) and a test title. Add a line to `AGENTS.md`.
- **C11. Where focus lands in a sheet differs:** the title in the logger's sheets and on a food's screen, the Done button on Add food, steps and Body's sheets. Both are valid; a screen reader user hears the title first in one and "Done" first in the other.
- **C12. Words for starting differ by a word:** "Start a new workout" (Home), "Start a workout" (Progress's empty state, the "+" button's name and its sheet's title), "Start workout" (today's card). All lead to the same flow; fine, but one phrase for the empty states would be tidier.

## What the owner asked for on 2026-12-09, against what is built

| Asked | Built? | Notes |
| --- | --- | --- |
| Progress tab with Body, Workout, Nutrition | Yes | One switch, opens on the section used last, the address keeps it. |
| Body moved from the Nutrition tab; "Day, Body" goes away | Yes | Weight, goal weight, body fat, measurements, photos. The Nutrition tab has no switch; its Last weigh-in row opens Body. The body-fat goal card was not exercised by me. |
| Workout without helper sets | Yes | No "helper" wording anywhere on Progress. |
| Figure colored by stimulus, 1.0 main and 0.25 assisting, scaled to the most-trained muscle, unit tested | Yes | 20 tests pass. I saw one violet ramp with a legend sentence; I did not judge the shades by eye beyond that (checklist 3). |
| Set counts under the figure for main muscles only | Yes | "10 muscles worked, 7 as a main muscle", then each with its sets. |
| Weekly sets list as a small box that expands | Yes | Top 3, then "Show all 7 muscles". |
| Home's graphs on Progress | Yes | Stats with its graph in Workout, the weight graph in Body; none on Home. |
| Nutrition: simple 7-day calorie and macro graphs, statistics in a dropdown | Yes | One week at a time with a target line; Statistics closed until tapped. |
| Home: today's workout or Start a new workout, a small Nutrition preview, a Last workout preview | Yes, with more | Also on Home: the calendar strip, water and steps in the Nutrition card (the lead's ruling), **Exercise history** and Your data. With a 5-exercise day Home is 2,686 px tall at 375 px, about 3.3 screens. See Decisions. |
| Database foods editable when logging: amount and unit, macros live, Save as my food, the database entry never changes | Yes | Units offered depend on the food: its own servings, g, oz, lb, and where the food has a cup or spoon measure also mL, fl oz, tsp, tbsp and cups (chicken had them, a banana did not); "Custom amount". Macros changed as I tapped. Save as my food opens its form ("The USDA food stays as it is"). |
| Totals for each meal | Yes | "Breakfast 281 kcal · 12 % of target, P 52.7 g · C 0 g · F 6.1 g". |
| Every non-pitch item of the showcase review | Yes, two left by choice | Not done: a light theme (a suggestion), and `nutrition.js` is still one file of 2,817 lines. The CI action reports and does not block (the lead's ruling). |
| The design principles across the app | Mostly | Table below. |

## Earlier track reviews: were Must and Should findings closed?

All 14 reviews of the seven tracks, read in full and checked in the working tree.

| Track | Must | Should | Left |
| --- | --- | --- | --- |
| Progress page (2 reviews) | 5 of 5 fixed | 15 of 15 fixed | Nothing. |
| Stimulus figure (2) | 3: 1 fixed, 2 ruled (the legend names muscles, no counts) | 11 of 11 fixed | The ruling is recorded only in code (C10). |
| Home previews (2) | 3 of 3 fixed | 10 of 10 fixed | Nothing. The welcome is 204 px tall at 375 px (the review asked for under 270). |
| Nutrition edit (2) | 2 of 2 fixed | 12: 10 fixed, 2 open | S2 above. |
| Showcase fixes (2) | 1 of 1 fixed | 13 fixed or ruled | The logger keeps its own celebration timings (recorded in `DESIGN_SYSTEM.md`); sheets close at once on iPhone (ruled, accepted); the Action reports and does not block (ruled). |
| Logger coach (2) | 4 of 4 fixed | 22 of 22 fixed | The S9 fix caused M1 above. One edge the helper read in the code and I did not run: an exercise set to bodyweight in the program but not tagged bodyweight in the library still shows "0 lb" on its Done line (`workout.js:136-140`). |
| About and offline (2) | 4 of 4 fixed | 15: 13 fixed, 2 partly | S3 above; the guides card can still grow by one row under 480 px when a partial download shows Continue (read in the CSS, not measured). |

Some of those Shoulds asked for a browser check to be added or changed; the checks are outside the repository, and the ones I ran are under "Shared checks".

Where two reviews of a track disagreed, the code took the stricter one each time (stimulus floor 0.22 and darker shorts; the tighter spelling rule in food search; "Bodyweight" only on bodyweight exercises).

## Shared checks

Ten of the shared checks in `Workout-app.tools/browser-checks`, run through `run-checks.cjs` with `APP_ROOT` set to this worktree and `APP_BASE_URL=http://127.0.0.1:8421/`. Logs: `scratchpad/r2/sharedlogs/`.

| Check | Result |
| --- | --- |
| `s-a11y.cjs` | PASS (453 lines) |
| `h-home-previews.cjs` | PASS (99) |
| `p-progress-page.cjs` | PASS (90) |
| `d2-logger-coach.cjs` | PASS (58); it does not read the footer's visible words (M1) |
| `stim-figure.cjs` | PASS |
| `d1-showcase.cjs` | PASS (33) |
| `s-start.cjs` | PASS (200 checks) |
| `s-home.cjs` | PASS (118) |
| `n-food-edit.cjs` | FAIL for a check reason: 80 lines pass, then its own probe for `/old/` is counted as a page error (S4) |
| `n-a11y.cjs` | FAIL for a check reason: 265 lines pass, then it looks for the old "Workouts" switch (S4) |

No app defect came out of the ten. The other shared checks were not run by me.

## README, AGENTS.md, About

- **README:** true apart from S1. Verified: 604 tests in 22 suites (the verifier's own output), 7,713 generic foods ("7,700"), 211 profiles, the Progress description, the Action that reports and does not block, the retaken pictures show the new Home and logger.
- **AGENTS.md and CLAUDE.md:** the Home, Progress, Body, start flow and Mac sections match what I saw on screen (order of Home's sections, the whole-card links, `?view=` rules, the last-section key, the two copies of the sheet helpers). No leftover "Workouts | Nutrition", "Day | Body" or Windows path stated as current. I did not read every paragraph of the 131 lines against the code.
- **About:** true as far as I could test: no account; backup holds everything except photos; brand search and barcode are the only outside requests; the rules for next sets match what Why this target showed me (one more rep per set, 9 to 10, 8 to 9). "Every number comes with its reason" now holds for workout targets (Why this target) and food targets (About your targets).

## Design principles P1 to P16

| | Applied? | Where seen, where not |
| --- | --- | --- |
| P1 feedback on repeated actions | Yes | Set tick; "Logged ... in Breakfast" with Undo; water and steps toasts; "Saved: 181.2 lb" under the button. |
| P2 small wins | Partly | Workout complete, new bests (summary, Done box, Home), protein target line. Not for water or steps (C1), nor a muscle reaching a weekly range. |
| P3 progress that moves | Yes | Bars and circles fill, graphs draw in once, figure colors fade; all off under reduced motion. |
| P4 polish | Yes | 0 layout shift on 8 pages; one sheet and toast style on Nutrition and Body. Sheets close at once on iPhone (ruled). M1 is the one visible slip. |
| P5 plain words | Yes | "reps left", "weight lifted", the legend sentence, "Tap a bar to see that day's workouts." |
| P6 tactile charts, pressed states | Yes in code | Bars have tap areas; pressed states need the phone (checklist 2). |
| P7 empty states | Yes | Each Progress section, Home's cards, the food sheet: a line, what to do, a button that does it. |
| P8 motion in small steps | Yes | Section slide by direction, chevrons, sheets; tokens on every page but the logger's celebration (recorded). |
| P9 physical feedback | Yes | 10 ms buzz on a logged set where the browser has one; visual press elsewhere. |
| P10 one icon style, heavier when selected | Yes | The selected tab's icon is filled and teal. |
| P11 smart defaults | Yes | Breakfast preselected at 10 am, Progress on the last section, Week first, today's date in Body's date fields. |
| P12 never start at zero | Yes | "281 of 2,300 kcal", "52.7 / 170 g", circles at 50 % and 81 %. |
| P13 value before asking | Yes | Body shows the trend from weigh-ins already saved; Nutrition shows the week before Statistics. |
| P14 ownership | Yes | Save as my food, with your own name and amount first. |
| P15 honest loss framing | Partly | The reminder is true and calm but names no count (C5). |
| P16 context for every number | Mostly | Calories against target, meal against target, sets and weight against last week, top lift against last time. A muscle's sets are set against the most-trained muscle only, not a weekly range. |

## Accessibility

- Focus: moves into a sheet that opens (its title on Why this target and on a food's screen, the Done button on Add food and on Body's sheets) and back to its opener on Escape (Why this target, weigh-ins, goal weight, waist); to "+ Add food" after a food is logged; to the workout's name after Finish; stays on the section switch when a section changes.
- Names: the tab bar, "+", the section switch (a named group of three), weigh-in rows ("181.6 lb, Wed, Dec 16. Edit"), water ("Water 32 of 64 fluid ounces, 50 %. Edit water"), the Last workout card (one sentence).
- Headings run h1, h2, h3 in order on Progress.
- Not tested: VoiceOver itself, forced colors, contrast by measurement (earlier reviews measured it; I looked only at the screenshots).

## Decisions worth the owner's attention

1. **Is Home short enough?** You asked for today's workout, a Nutrition preview and a Last workout preview. Home also keeps the calendar strip, water and steps, Exercise history and Your data, and "View exercises" starts open, so a 5-exercise day is about 3.3 screens tall at 375 px (5.3 at 320 px). Options: start "View exercises" closed (the biggest saving, about 300 px), and move Exercise history to Progress, Workout. Nothing is wrong today; it is a matter of taste.
2. **Should this week's food average include today before the day is over?** (C2) It makes every morning look like a poor week.
3. **Water and step goals get no "goal reached" line** (C1). Say if you want one.
4. **A light theme** was a showcase suggestion and is not built. Say if you still want it.
5. **Sheets close without an exit motion on iPhone** (the lead accepted this). You will notice it most on Add food. Say if it bothers you on the phone.
6. **The unit you pick can be lost when you do not type an amount** (S2). It is planned as a follow-up, not part of this release.

## Not checked

- The update from `c262570` on a real install, saved data read by both versions, the backup round trip, and offline use with the service worker. Reviewer 1 has correctness and saved data; I ran none of it.
- Anything only a real iPhone shows: the checklist below.
- Program setup and the program page beyond opening them empty and with a program; the Library and the 211 profiles beyond the Library page; barcode scan and brand search (no camera, no network use); progress photos (no camera or file).
- Coach on; kg; a custom split; a year of data.
- VoiceOver, forced colors, measured contrast.
- The shared browser checks not listed under "Shared checks".

## Phone checklist for the owner (only what a headless browser cannot check)

After the update reaches the phone (open the app, close it, open it again so the new version is in use; About shows the date 2026-12-17):

1. **Your data is all there.** Home shows your last workout; Progress, Workout lists every workout; Progress, Body shows your weigh-ins, measurements and photos; Nutrition shows yesterday's food.
2. **Taps feel alive.** Press and hold a button and a Home card: each darkens or shrinks a little while held.
3. **The figure.** Progress, Workout: drag the figure to turn it. It should follow the finger without the page scrolling, and the muscles you trained most this week should be clearly the darkest.
4. **Add food with the keyboard up.** Nutrition, + Add food, type a food: the search field does not zoom the page, the results stay visible above the keyboard, and the Log button can be reached.
5. **Sheets.** Open and close Add food and Why this target. Opening rises in; closing is instant (known). Say if the close feels abrupt.
6. **Save a weigh-in.** Progress, Body: type a weight, Save weight. Does the keyboard stay up and hide "Saved"? (C3)
7. **Rest timer sound.** Log a set with music playing: when the rest ends the tone plays and the music keeps playing. Then lock the phone during a rest and note whether the tone still plays.
8. **Share workout.** Finish a workout, Share workout, Share: the iPhone share sheet opens with the picture; Save Image puts it in Photos.
9. **The notch and the home bar.** The tab bar and the logger's footer sit above the home bar; nothing hides under the notch or the clock.
10. **No signal.** Turn on airplane mode, open the app from the Home Screen, visit all five tabs and start a workout.
11. **Larger text.** If you use a larger text size on the phone, look at Home and the logger once: nothing cut or overlapping.
12. **The logger's footer** reads "+ Add exercise" with a space (M1, after the fix).
