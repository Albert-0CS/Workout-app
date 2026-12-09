# App Showcase review of Workout Optimizer

Reviewed: branch `run-merge` at dbd7896, against `main` at b616afe (the version on your phone). Date: 2026-12-08.
Rubric: Apple's App Showcase Evaluation Rubric (https://www.apple.com/au/education/docs/app-showcase-evaluation-rubric.pdf). It has six categories. Each is scored Novice (1 point), Intermediate (2 points), Proficient (3 points) or Mastered (4 points), and the points are added into a "Total score".

How I reviewed it: I served this worktree on port 8211 and used the app in headless Edge at 375 x 812 and 320 x 568 with touch emulation, as a new user and then with five weeks of data. I walked every journey you listed, looked at about 90 screenshots, ran the project's own tests and browser checks, measured loading, audited the accessibility tree, and installed `main` first and then published `run-merge` over it at the same address to see what your phone will go through. Open Food Facts was answered from the project's saved fixtures the whole time; the live service was never contacted. Nothing in the app was edited. This file is the only thing written to the project.

## 1. Grade

**Result in the rubric's terms: 10 points from the three categories that can be scored without you (User Interface 3, User Experience 3, Coding Concepts 4), out of 12 possible for those three. The two pitch categories are not scored, so there is no honest "Total score" out of 20 yet. The optional Technical Review cannot be applied as written.**

What that means: the app itself sits at Proficient, with the logger and the written record at Mastered. Two of the five required categories (40 % of the total) are about a pitch that does not exist yet, so the pitch is now the largest part of your score, not the app.

| Category | Level | Points | Reason in one line |
| --- | --- | --- | --- |
| "Pitch Content" | Not scored | none | Needs you. There is a product vision page (`planning/vision.html`) but no problem statement, audience, market demand or evidence written for a judge. |
| "Pitch Delivery" | Not scored | none | Needs you. It is about how you present. The levels also talk about team members, which cannot apply to one person. |
| "User Interface" | Proficient | 3 | "Elegant, concise, pleasing design with thoughtful use of colour, layout and readability" and a clear sense of place hold on every screen. The Mastered level ("uses animation, colour and layout to create a seamless, engaging experience") is met in the logger, library and profiles but not yet across the app. |
| "User Experience" | Proficient | 3 | "Adaptable to user needs; addresses accessibility, privacy and security" is met with evidence. It is not yet "a new kind of experience that sets it apart from competitors". |
| "Coding Concepts" | Mastered, provisional | 4 | The written record explains "the app's architecture, data structure, algorithms and features" and the decisions behind them. Provisional because a judge scores what you can explain out loud. |
| "Technical Review (Optional)" | Not applicable as written | none | The category is "For functional app prototypes in Xcode" and every level names Swift. Read for a web app instead, it would be Proficient (3). Left out of the total. |

How I handled what cannot be judged:

- **"Pitch Content" and "Pitch Delivery".** I did not invent a score. Section 3 says what a pitch needs to reach each level, using what the app can already prove. For one presenter, judges normally read the delivery levels by their first halves ("Confident and enthusiastic", "Engaging, with good use of visuals to support story", "Creative, memorable storytelling") and ignore the team clauses. Ask the organisers how they score a solo entry, and whether a web app installed on the Home Screen counts as "the prototype" the rubric names (it is written for Swift prototypes).
- **"Coding Concepts".** The levels describe what the team explains. I scored the written explanation in `AGENTS.md`, `CLAUDE.md` and the `planning/` reviews, which covers every part of the Mastered wording. It only counts on the day if you can say it yourself in two minutes without the files.
- **"Technical Review (Optional)".** No Swift and no Xcode, so no points. Translating Swift to JavaScript, iOS guidelines to web platform practice and Model-View-Controller to this app's split of pure logic, storage and page code: "Code runs without error in all cases" holds (no page error in any journey), and "Code is organised with clear ... naming conventions; strong evidence of abstraction; follows ... guidelines" holds. The Mastered level ("well documented with comments; effectively uses ... features; employs organisation, such as Model-View-Controller") is close: comments are good, but `workout.js` (2,901 lines) and `nutrition.js` (2,546 lines) mix drawing and deciding in one file each.

Where the total can go: with the "before showcasing" list done and a short motion pass, User Interface reaches 4. A pitch at Proficient in both pitch categories would then give 17 of 20; a pitch at Mastered, 19 of 20. The last point is User Experience at Mastered, which needs one feature a competitor does not have, shown well (section 4).

## 2. What's good

**The logger is showcase quality.** Done / Now / Up next reads at a glance. The set table starts on the target with last time beside it, the tick logs the row, the reps-left question sits right under the set, and the rest timer floats without covering the row. Finish exercise moves the box up with a banner that says what is next. A question that is still waiting stops Finish workout and takes you to it ("One question before you finish."). I did a full program workout with a warm-up, a new best, a swap, the in-page confirm and a Done pop-up, left it in the middle and came back through Home's Resume workout in a new browser session, and nothing was lost.

**One start flow that always does the right thing.** "+" resumes a workout in progress, offers today's program workout first, or opens an empty workout with Add exercise already open. An empty workout saves nothing until its first exercise, so opening the logger by accident leaves no mess.

**The exercise library and profiles.** 211 profiles, each with a movement picture and an anatomy figure you turn with a finger and tap for muscle details. Amber, cyan and violet mean the same thing on cards, tags, figures and the weekly sets figure. Search understands gym nicknames ("ohp" finds both overhead presses).

**Nutrition is careful where it matters.** "eggs" shows whole eggs at once from the bundled USDA list with no network request. Units convert without changing what is stored ("3.53 oz = 100 g"). Brands are searched only when you ask, after a notice in plain words. A scanned product opens a check screen ("Check the numbers against the label") instead of being trusted. Targets come with the reason for each number, a not-medical-advice note first, a calorie floor, and cautions that match the diet style. A day with nothing logged is never counted as 0 kcal.

**Accessibility is far above what a showcase expects.** Across 12 screens and states I found, in the accessibility tree and the computed styles: 0 controls without a name (about 1,800 checked), 0 pictures without a name, 0 text below 4.5:1 (3:1 large) in about 3,200 runs of text, 0 touch targets under 44 px, one h1 per screen, no skipped heading levels, no repeated ids. Every sheet is a real modal `<dialog>`. Every control I tabbed to showed a 2 px teal focus ring. Under reduced motion nothing animates and the page fades switch off. The project's own `s-a11y.cjs` passes too.

**Privacy and data safety are designed in, not added on.** No account, no server, no analytics, no cookies, no third-party script. The only outside requests are the Open Food Facts lookups you ask for, sent without cookies or referrer, rate limited, with the licence credit on screen. Photos are redrawn so location data is dropped. Download backup, wipe everything, Restore from file brought back every record (16 workouts, 25 weigh-ins, the program, 4 food entries, 3 foods, targets, water, steps). A broken file is refused with a plain sentence. Saved workouts that cannot be read are never overwritten: Home and Progress say so and the logger refuses to start.

**It works offline and it is fast.** With the server switched off, Home, the logger, Nutrition, Body, Progress, Program and the library (all 211 pictures) opened with no error, and "eggs" still found foods. Cold loads with no cache on a CPU slowed four times took 0.1 to 0.5 s with no layout shift. With 1,000 saved workouts Home still opened in 0.6 s. The first food search, including loading the 868 KB list, showed rows in 0.2 s; the next search took 0.05 s.

**Engineering discipline.** `node tools/verify-project.cjs` passes: 463 unit tests across 16 suites, structural checks of 211 profiles and 4,779 local references, the offline fingerprint, the font and the food list hash. There is mutation testing for the rules (`tools/mutate.cjs`), frozen copies of older app code to prove new records do not break an older copy, and browser checks for every feature. I ran 22 of those browser checks against this branch and every step in every one passed (details at the end of this file). Every judgment number lives in one named settings object. Every rule has a dated decision behind it.

## 3. Changes that need to be made

### Before showcasing

1. **There is no pitch.** Where: outside the app. What is wrong: "Pitch Content" and "Pitch Delivery" are two of the five required categories and nothing exists for them. Why it matters: up to 8 of 20 points. The fix: a three minute story with a live demo. Problem (strength training apps want an account, a subscription and your data, and they do not explain their targets), audience (lifters who follow a program and want to know why the bar goes up), the answer (one private, offline app for workouts, food and body), evidence (your own months of daily use: workouts logged, weeks of streak, sets per muscle; and a short test with three to five other lifters). For Mastered the rubric asks for "a persuasive pitch backed by evidence", so collect numbers: time to log a set here against another app, tasks completed without help, a quote. Practise the demo in the order Home, "+", one set with its tick, Finish exercise, the summary, a profile's rotating figure, "eggs", Body.

2. **Six fields are smaller than 16 px, so an iPhone zooms the page when you tap them.** Where: `workout.css:94` (`#exercise-search`, the search box in Add exercise, 14 px), `home.css:121` to `124` (Home's weight, unit and date fields), `home.css:146` (Home's "Stats for"), `history-page.css:87` (Progress's "Show"), `history.css:83` and `112` (a profile's unit and metric pickers). What is wrong: they take `font: inherit` from 14 px text. Safari on the iPhone zooms in on any field under 16 px and stays zoomed. I could not see that headless; check 1 in section 5 confirms it in ten seconds. The worst one is the first thing "+" opens. These are also on `main`, so you may already see it. Why it matters: it breaks "seamless" in "User Interface", and `planning/DESIGN_SYSTEM.md` line 9 already says "Keep editable inputs at 16px". The fix: `font-size: 1rem` on those rules, and one line in `s-a11y.cjs` that fails when any visible field computes under 16 px.

3. **A finished exercise's summary line is wrong when its sets were at different weights.** Where: `workout.js:1168` to `1173` (`doneSummary`), used by the Done pop-up's heading (`workout.js:1776`) and by "Last time" on an exercise you added (`workout.js:1182`). What is wrong: I logged 150 lb × 10, 135 lb × 9 and 135 lb × 8 and the pop-up said "Done · 3 × 10, 9, 8 @ 150 lb". The chips on the box and the table under the heading were right. Why it matters: a judge who opens a pop-up sees a wrong number in the centrepiece screen. The fix: build the line from `loggerOrder.setRuns` (the chips' text), or say "top set 150 lb × 10".

4. **After Add food closes on an iPhone, focus drops to the page.** Where: `nutrition.js:392` to `399` puts focus back on the opener only for the water, steps and weigh-in sheets (`extraKeys`); the sheet's other close handler (`nutrition.js:792`) does not. Add food relies on the browser, which only gives focus back when the tap focused the button, and Safari never focuses a tapped button. From the code the same holds for a meal's "+ Add", Set your targets and the ⋯ menu; I tested Add food. What is wrong: I opened Add food with nothing focused, pressed Done, and focus was on the page itself; the same test on the Steps sheet put it back on "Change steps". Why it matters: your own rule in `AGENTS.md` ("focus never falls to the page itself when ... a dialog closes"), and "addresses accessibility" is the gate for Proficient in "User Experience". A keyboard or VoiceOver user can lose their place after every food (check 9 in section 5 shows where VoiceOver really lands). The fix: remember the opener for every sheet and menu the way `extraOpener` does, and add the case to `s-a11y.cjs`.

5. **There is no document a person can read.** Where: the repository root has `CLAUDE.md`, `AGENTS.md` (90 KB, written for coding agents) and no README. What is wrong: a judge or visitor who opens the GitHub page finds no purpose, no picture, no way to run it and no map of the code. Why it matters: "Coding Concepts" at Mastered is "Explains the app's architecture, data structure, algorithms and features; discusses decision-making", and that has to be something you can show and say. The fix: a `README.md` of one page: what it is and who it is for, three screenshots, how to run and test (`node tools/serve.cjs`, `node tools/verify-project.cjs`), one diagram (pages, the pure rule modules such as `progression.js`, `program.js`, `nutrition-data.js`, the two storage modules, the service worker), the three or four algorithms worth telling (progression targets, the smoothed weight trend, targets from Mifflin-St Jeor or Katch-McArdle, barcode check digits), and five decisions with their reasons.

### Soon

6. **The tab labels run into each other when text is larger.** Where: `styles.css:195` (labels at `.6875rem`, `white-space: nowrap`, in a bar of fixed width). What is wrong: with the browser's text at 150 % the five labels overlap ("HomeNutritionProgress"). It should not happen on your iPhone as installed, but it does for anyone with larger text on Android or a desktop. Why: "Adaptable to user needs". The fix: show icons only whenever the labels do not fit (a container query, or the same rule as below 360 px), or cap the label size in px.

7. **Fast taps may zoom on an iPhone.** Where: `styles.css` gives buttons no `touch-action`; only the logger's ticks, − and + and the rest timer have `touch-action: manipulation` (`workout.css:181`, `189`, `499`). What is wrong: "+16 oz", the amount step's − and +, the calendar days and the tab bar can be read as a double tap. Check it on the phone (section 5); if it zooms, add `touch-action: manipulation` to `.button`, `.app-tab`, `.app-start` and the strip's day buttons.

8. **The offline page forgets two tabs.** Where: `offline.html:17` to `21` links Home, Program and Library. Nutrition and Progress also work offline and are not offered. The fix: add them, or draw the tab bar there too.

9. **The offline test is not part of the gate.** Where: `tools/test-offline.cjs` passes but `tools/verify-project.cjs` does not run it. The fix: add it to the list, so a change to `service-worker.js` cannot be published untested.

10. **A page that was open during an update can load a newer script.** Where: `app-navigation.js:95` to `112` fetches `program.js`, `workout-storage.js` and `start-flow.js` on the first tap of "+". What is wrong: I confirmed that a page opened before an update gets the new file for any script it asks for after the new worker takes over. Nothing breaks in this release (pages on `main` do not fetch scripts late), but from the next release on, an old Library page could run a newer `start-flow.js`. The fix: when the worker changes (`controllerchange`), make "+" go straight to `workout.html`, which is already its fallback.

11. **No Content Security Policy.** Where: the `<head>` of the six main pages and the profile template. The app holds weight, body fat and photos, so it is worth one line that allows scripts and styles only from the site itself and connections only to the site and `https://world.openfoodfacts.org`. Why: "privacy and security" in "User Experience". Test the scanner, photos and the ZIP export after adding it.

12. **Selected and unselected chips in program setup look alike.** Where: `program.css:13`, steps 2 and 3. Picked days are teal text with a teal outline; unpicked days are bright white text on the same fill, which reads as the stronger state. The fix: muted text for unpicked chips, as the Day | Body switch already does.

13. **Small layout slips.** In Set your targets, when "Height ft" shows its error the "in" field beside it stretches taller and sits lower (screen: Set your targets after Work it out with nothing typed). On Progress with no workouts, the 44 px link inside the sentence pushes the two lines far apart. At 320 px the logger's footer wraps to two rows, and with the rest timer and the tab bar it leaves about half the screen for the workout.

14. **Install details.** `manifest.webmanifest:11` and `12` declare each icon as "any maskable"; give the home screen its own padded maskable icon and a plain one. The main pages have no `theme-color` meta (only `offline.html` has it).

15. **Publishing has no automatic check.** Publishing is a push of `main`. A GitHub Action that runs `node tools/verify-project.cjs` on every push would stop a broken or unstamped build reaching your phone.

16. **Two very large page scripts.** `workout.js` and `nutrition.js` each draw the screen and hold the decisions. Moving the drawing of the pop-ups and the add sheet into their own files would make the next change safer and is what a technical judge looks for under "organisation".

## 4. Suggestions

Ranked by effect on the score against effort.

1. **A motion pass outside the logger (User Interface 3 to 4, about a day).** All animation in the app lives in `workout.css` (21 animations). `nutrition.css`, `home.css`, `library.css`, `history-page.css` and `program.css` have none: sheets, the ⋯ menu, the start sheet and toasts appear with no movement, and bars and goal circles jump to their value. Add a 160 to 200 ms rise for `dialog.sheet`, `dialog.menu`, `dialog.start-sheet` and `.toast`, and let the calorie bar, macro bars and goal circles fill once when the numbers land, all inside `@media (prefers-reduced-motion: no-preference)`. This is the single change that makes the Mastered sentence true for the whole app.

2. **An About screen in the app (helps Pitch Content, Coding Concepts and User Experience, half a day).** One screen from Home's "Your data" or the ⋯ menu: what the app is for, the privacy promise in three lines, how targets and progression are worked out, the data sources and licences. It is also your pitch's backup slide.

3. **Make the explaining coach the thing nobody else has (User Experience 3 to 4, a few days).** The app's real difference is that every target has a reason and nothing changes without asking. Show it: a "Why this target" pop-up on the open exercise that draws the last three sessions and the rule that fired, and a "Next time" card on the summary that says what each exercise will ask for and why. That is "a new kind of experience" a judge can see in ten seconds.

4. **A sound when rest ends on the iPhone (delight, half a day).** `navigator.vibrate` does nothing on an iPhone, so "Rest over" is silent and only visible. A short tone through Web Audio, started by the tick's tap, fixes the moment people look away most.

5. **A shareable card for a finished workout or a new best (delight, one to two days).** Draw the summary to a canvas and hand it to the share sheet, the same way the photo export already does.

6. **Light theme and stronger contrast on request (adaptability, two days).** The app is dark only (`color-scheme: dark`) and ignores `prefers-contrast`. The tokens in `styles.css` make a light set a contained job.

7. **A first-open welcome with an install hint (half a day).** Three lines and "Add to Home Screen", because an installed app keeps its data where a Safari tab may lose it after a week unused. Home's "Your data" already explains backups; this explains why to install.

8. **Download all exercise guides (a day).** Offline, a profile you have never opened shows "This page needs a connection". A button that saves all 211 pages and pictures (about 23 MB) would make the library complete in a gym with no signal.

9. **Forgive spelling in food search (half a day).** "chiken brest" finds nothing. One edit of distance on each word would catch it. USDA's serving names are also long ("1 medium (7" to 7-7/8" long) (118 g)"); `tools/build-usda-foods.cjs` could shorten them.

10. **Evidence for the pitch from the app itself (an hour).** A hidden "numbers" line on the About screen (workouts logged, weeks of streak, sets logged, foods logged) gives you true figures to quote.

## 5. What to check on the iPhone

I could not verify any of these headless.

1. **Zoom on focus.** Tap "+", then the search box in Add exercise. Tap Home's weight field, "Stats for", Progress's "Show", and a profile's unit picker. If the page zooms, change 2 above is confirmed.
2. **Fast taps.** Tap "+16 oz" four times quickly, the amount step's + six times, and two calendar days in a row. The page must not zoom.
3. **The update.** Before publishing, make a backup. After publishing, open the app, wait about a minute on Wi-Fi, close it and open it again: the round "+" should be in the bar, a workout in progress should still be there with its sets and anything typed in the row, and today's food should be unchanged.
4. **Download backup and Restore from file in the installed app.** Check the file really lands in Files and can be picked again. This is your only other copy, so see it work once on the phone.
5. **The font.** Open `planning/font-preview.html` on the phone, as `AGENTS.md` asks, before dropping the TTF.
6. **The installed look.** The status bar colour at the top, the gap between the tab bar and the home indicator, the page fade between tabs (it needs iOS 18.2 or later; without it check there is no flash), and landscape.
7. **Keyboards.** Weight shows the decimal pad, reps the number pad, the food search shows a Search key that starts the brand search, and the rest timer stays above the keyboard.
8. **The logger's animations** (tick, row flash, Finish exercise banner, Workout complete) run smoothly, and with Reduce Motion on they are still.
9. **VoiceOver.** Log one set and rate it, finish an exercise, open and close a Done pop-up, add a food and press Done (where does VoiceOver land?), and listen for the toast.
10. **The camera.** Scan a real EAN-13 and a small UPC-E pack, deny the camera once, and scan with no signal.
11. **Photos.** The list in `AGENTS.md` still stands: Take Photo and Photo Library, HEIC, a 48 MP photo, the export through the share sheet and a cancelled share.
12. **Storage.** Home's "Your data" should say the device has agreed not to clear your data once the app is installed.
13. **Food search speed** on the first search after an update, and "eggs" in aeroplane mode.

## 6. Release safety

**Verdict: `run-merge` is safe to become `main`. I found no blocker.**

What I tested. I installed `main` (b616afe) in a clean browser, let its offline worker finish, and made data the way your phone has it: a program, nine finished workouts, a weigh-in, water, a food entry, and a workout in progress in the old logger with two sets logged and a third typed but not logged. Then I switched the same address to `run-merge` and opened the app as a phone would.

- **The update arrives in the background and takes over cleanly.** The first open after publishing still showed the old app from its saved copy. Behind it the new worker fetched the 67 files of the app's offline set and the food list (about 1 MB as GitHub Pages sends it, plus 0.2 MB for the list; none of the 211 thumbnails or the barcode reader again), took over, and removed the old saved set within a second. The next open was the new app. No page error at any point, including on the old page that was still open.
- **Every record survived.** The workout in progress and its typed row were identical byte for byte before and after. The nine workouts, the program, the weigh-in, the unit, the food entry and the water all read back the same. The new logger opened the old draft with its two sets under Now, said "Unlogged set restored." and had 165 and 7 in the row; I logged it and carried on.
- **The storage code did not change.** `workout-storage.js`, `nutrition-storage.js`, `progression.js`, `program.js`, `coach.js`, `records.js`, `home-data.js` and `nutrition-progress.js` are identical to `main`. No saved key was renamed or reshaped; the IndexedDB name and version and the backup version (2) are the same.
- **Backups made on either side work on the other.** New food records carry only optional extras (`shown`, `per.gPerMl`, `usdaId`), and the project's tests run the frozen copies of `main`'s code in `tools/fixtures/old-app/` against every new record. The new draft's `done` mark is one the old logger does not read. So going back to `main` should not lose data either.
- **Offline after the update.** With the server off: every tab opened, the library showed all pictures, the font loaded, and food search worked.

Do these around the release:

1. Download a backup on the phone first, and keep it off the phone.
2. Run `node tools/verify-project.cjs` on the exact commit you push. It passes on dbd7896. This report is not in the offline set, so adding it does not change the fingerprint.
3. Publish while on Wi-Fi, then open the app twice (check 3 in section 5).
4. Know the two things this release does not fix: the 14 px fields (change 2, already on `main`) and the wrong summary line in the Done pop-up (change 3, new in this release, display only, nothing saved is wrong).

## How this was tested

- `node tools/verify-project.cjs`: PASS. `node tools/test-offline.cjs`: PASS (not part of verify; change 9).
- Journeys in headless Edge with touch emulation at 375 x 812 and 320 x 568, plus 812 x 375 and 1280 x 800: first open, program setup, a full workout, a day of food, targets and a diet style, weigh-ins and Body, Progress, library and a profile, backup and restore, damaged storage, offline, the update from `main`. No sideways scroll on any screen at 320 or 375. No page error in any journey.
- The project's own browser checks, run from copies so their screenshots stayed out of the project: `s-a11y`, `s-start`, `s-logger-redesign`, `s-logger-extras`, `s-home`, `s-backup`, `s-backup-reminder`, `s-data-safety`, `s-history`, `s-history-nutrition`, `s-setup`, `s-coach`, `s-edit`, `s-stats`, `s-required`, `s-review`, `s-builder-sets`, `s-plate`, `s-logger`, `s-logger2` and `s-workout-redesign` all pass. `s-nutrition` (13 minutes; it runs the diet styles, Body, body-fat goal, photos, food search, units, water and steps and barcode checks) passed every one of its roughly 1,300 steps. Its exit code was 1 only because it looks for an optional copy of an older app at `/old/` and my server did not serve one, so the browser logged one 404; that is my set-up, not the app.
- Sizes: the offline set is 67 files, 2.5 MB (about 1 MB as GitHub Pages sends it), plus 5.9 MB of thumbnails, the 354 KB barcode reader and the 868 KB food list (217 KB compressed), each saved once. The app's own code is 23,000 lines in 39 files with 13 % comment lines, and 9,900 lines of tests.
- Scratch files (scripts, logs, screenshots) are in the session's scratch folder under `showcase`; nothing was left in the project or in `C:\Claude\.tools`.
