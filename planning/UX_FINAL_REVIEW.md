# UX run: final review of the merged release (2026-12-19)

Reviewed: `7a35e06` (worktree `ux-final`) against `8002f23` (on the phone). The reviewer edited no app file and committed
nothing.

Scope: what a step's own reviewer could not see: the five parts together, whole journeys at 375 and 320, saved data,
going back to the released version, whether the app became simpler, accessibility of the whole, and iPhone Safari risks.
The step reviews' own lists are not repeated here.

## Verdict

**Ready for the phone.** No Must. In every journey tried nothing saved was written, changed or lost that the released
version would not; nothing is blocked or covered at 375 or 320; the released version reads what this one saves.

**Score on this morning's rubric: 80 / 100** (was 72). That is short of the 90 the owner set. The parts built today score
8 to 8.5; two areas were not in this run and hold the total down: "Reasons to come back" (4.5, nothing built) and the taps
in the two core flows (8, unchanged). See "Score" for the way to 90.

Five Shoulds follow. S1 is the one the owner will meet in the first minute in Settings. S5 only touches a new person.

## Score

The same eight areas as `UX_REVIEW_72.md`, each out of 10. Scored on what is in `7a35e06`, not on the plan.

| Area | This morning | Now | Why | Evidence |
| --- | --- | --- | --- | --- |
| Look and consistency | 8.5 | **8.5** | The new parts follow the tokens and every sheet now looks and moves the same, but the release added a third "back" look and a second kind of disclosure. Still dark only | S3, C1, C3; `styles.css:282`, `workout.html:52`, `program.css:123`; shots `m2-375-standalone-*.png` |
| Accessibility | 9 | **9** | Held. New parts name their controls, move focus and answer to reduced motion, transparency and contrast. One new miss: a sheet that opens with no title in sight (S1) | Sweep of 15 screens: nothing unnamed, nothing new under 44 px (`a1-a11y.cjs`); `nutrition.js:196` |
| Core flows (log a set, log a food) | 8 | **8** | The same taps as this morning: tick, then reps left; Add food, pick, Log it. A save in Nutrition answers about 0.15 s later because the sheet leaves first | `o2`, `o4`, `o5` probes: sheet leaving at 129 ms, closed with its message by 253 ms |
| Clarity (how much you must read) | 6.5 | **8.5** | Sentences of explanation on Home 5 down to 1 (83 words to 9); Progress, Workout 68 words to 29; Body 157 to 96. Not 9: Settings, Backup still reads four lines, Photos two warnings, one goal has four names | `w1-words.cjs` (same data, old beside new); S4, C2 |
| Navigation and finding things | 6 | **8.5** | The three High findings are built and work: the back link (it returns to the same place in the list), the running-workout bar on all ten pages, one Settings screen. Not 9: an exercise's history is further away than before (S2), Water goal opens headless (S1), and the Library, period-switch and "+" items were not built | `o2`, `o4`, `i1`, `f1` probes; `styles.css:380-382` |
| Feel (Apple-style motion) | 6 | **8** | Sheets follow the finger from the header, spring back and can be caught on the way out; bars are glass; iPhone gets the exit it lacked. No haptics, the drag is header-only, and none of it has been felt on a phone yet, so read 8 as plus or minus half a point | `sheet-motion.js:129` and its springs; glass measured `blur(20px) saturate(1.8)` on a 0.72 bar in `o5` |
| First run | 5.5 | **8** | Three short steps you can skip, one question a screen, handing over to targets and program with no dead end, at 320 too. Not higher: the install hint comes last, after the data is made (S5); the goal is asked twice; the "saved" message is never seen | `n1` to `n4` probes; `first-run.js:73-80` |
| Reasons to come back | 4.5 | **4.5** | Nothing on its list was in this run: no week card, no streak or "3 of 4" on Home, no Repeat, no reminders | "streak" appears 0 times in `home.js`, `home-data.js`, `index.html`; nothing repeats a workout |
| **Overall** | **72** | **80 / 100** | | |

**How the areas are weighed.** The original gave no weights. A plain average of its eight scores is 67.5, not 72. Core
flows x3, Look x1.5, Accessibility x1.5 and the other five x1 gives 71.6, so that is taken as its judgement: what you do
most counts most. The same weights on today's scores give 79.8; a plain average gives 79.4. Either way, **80**.

The original said "about 85 is realistic" with all its changes. This run built its Run A, Run B and the first-run half of
Run C. The other half (week card, consistency chip, Repeat) and its "Later, your call" list are the missing points.

### What would raise each area (smallest change first)

**Look and consistency, 8.5**
- small fix: one look for all back controls (S3). +0.25
- small fix: one disclosure marker in cards (C1), one word for closing a sheet (C3). +0.25, to 9
- owner's decision: a light theme that follows the system (finding 13). +0.5, to 9.5

**Accessibility, 9**
- small fix: keep the sheet header in sight (S1). +0.25
- small fix: the running-workout bar before the tab bar in reading order (U1-C3, known). +0.1
- owner's phone: five minutes of VoiceOver on the bar, the back link and a sheet. A clean run plus the two fixes is 9.5.
  A script cannot give this.

**Core flows, 8** (weighs three times: each half point here is 1.4 on the total)
- owner's decision: pre-select last time's "reps left", so the tick alone logs a set (finding 8). +0.5 to +1
- owner's decision: "+" is Add food on the Nutrition tab (finding 12). +0.25
- new feature: "Do this workout again" on Last workout. +0.25
- small fix: none that moves the number. These are the only taps left to take out.

**Clarity, 8.5**
- small fix: Settings, Backup down to one "Keep a backup" and no repeated photos line (S4). +0.25
- small fix: one name for the "Maintain" goal (C2); the Photos card down to one warning. +0.25, to 9
- owner's decision: Progress, Body leads with the trend and one "+ Log" (finding 10). +0.5, to 9.5

**Navigation, 8.5**
- small fix: the sheet header stays (S1); the History jump stays in the installed app (S2). +0.5, to 9
- owner's decision: a way back to Settings after a row opened a sheet on another page (U1 decision 6). +0.1
- owner's decision: compact Library rows with muscle chips (finding 9); one period control on Progress, Workout
  (finding 11). +0.5, to 9.5

**Feel, 8**
- owner's phone: drag, flick and blur tried and found right. This confirms the 8; it adds nothing by itself.
- small fix: the same swap motion inside every sheet (C5). +0.1
- new feature: drag the sheet from its content when scrolled to the top, as iOS sheets do (the original's "second step
  after the phone check"). +0.5
- No web app on an iPhone goes much further: see below. Ceiling about 9.

**First run, 8**
- small fix (the order is the owner's decision): say "add it to your Home Screen first" before step 1 in a phone browser
  (S5). +0.5
- small fix: leave Question 7 out when the first run already asked the goal (C7); go from Save to the program with no
  flash of Nutrition between (C6). +0.5, to 9
- new feature: after the first workout Home says something other than "Ready to train? Pick your first exercise" (a
  first best, a first week). +0.5, to 9.5

**Reasons to come back, 4.5**
- new feature: "3 of 4 workouts this week" and the streak beside the date on Home (the streak is already worked out for
  Progress). +1
- new feature: the rules-only "Your week" card. +1
- new feature: Repeat workout; personal bests and small milestones shown once. +1
- new feature: program days as a calendar file with alerts. +0.5, to about 8
- No web app without a server goes further: see below. Ceiling about 8.5.

### The way to 90

| Step | Total |
| --- | --- |
| Now | 79.8 |
| All the small fixes above (S1 to S5, C1 to C3, C5 to C7) | 82.8 |
| + the retention features (Reasons to come back 4.5 to 8) | 86.0 |
| + reps-left default, "+" as Add food, Repeat (Core flows 8 to 9) | 88.7 |
| + sheet drag from content, right on the phone (Feel 8.1 to 8.6) | 89.2 |
| + compact Library and one period control, Body "+ Log", light theme | 90.8 |

So 90 cannot be reached by polishing what was built today. It needs the retention features **and** the owner's decision
on reps left, and then most of the owner's-call list.

### What no web app on an iPhone can reach

- **Haptics.** iPhone Safari has no vibration (`navigator.vibrate` does nothing there; `workout.js:108`,
  `logger-extras.js:84`). The switch trick is undocumented.
- **Native sheet physics.** The springs here run from script, frame by frame. A native sheet is moved by the system,
  with its own hand-over between scrolling and dragging and at the screen's full refresh rate; to my knowledge Safari
  holds script animation at 60 a second on a 120 Hz iPhone (not checked today).
- **Reminders without a server.** A Home Screen web app can show notifications (iOS 16.4 and later), but only when a push
  server sends them, and this app has no server by design.
- **Apple Health, a rest timer on the lock screen, widgets, Siri.** Native only.
- **Storage the phone promises to keep.** iOS may clear a web app's data and nothing syncs it to another device. Backup
  files are the only cover.

With everything above built the ceiling is about 94: Feel about 9, Reasons to come back about 8.5, the rest 9.5.

### What only the owner's phone can confirm

The scores above count these as "built, and right in headless Chrome". If the phone disagrees, Feel and Look move.

- The drag: does the sheet stay under the finger, does a flick feel thrown, does a caught sheet come back. (Feel)
- The blur while a long list scrolls under the tab bar, and on a page change. (Feel, Look)
- The top of each page in the installed app: is the title or back link clear of the status bar. The pages do not ask for
  `viewport-fit=cover`, so it should be, but headless Chrome has no status bar. (Look)
- The three typed questions in the targets setup with the number pad up: is Next above the keyboard. (First run, Core)
- Done with the keyboard up: the sheet leaves behind the keyboard, which drops after. Right, or a stumble?
- VoiceOver. (Accessibility)
- Whether a save that answers 0.15 s later is felt at all. (Core flows)

## Must

None.

## Should

**S1. Settings, Water goal opens a sheet with no title, no Done and no grabber in sight.** `nutrition.js:196`
(`goal?.scrollIntoView({ block: 'center' })`), `nutrition.css:135` (`.sheet-top` scrolls away with the content),
`sheet-motion.js:129` (only the header drags), `settings.html:60-61`.
Scenario: Home, gear, Water goal. Measured (`s1-water-goal.cjs`): at 375 x 812 the sheet scrolls 134 px and its header is
wholly out; at 320 x 568 it scrolls 373 px; at 430 x 932 it scrolls 26 px and cuts the header's top. At 320 the Step goal
sheet does the same (117 px). What the person sees first is half of "Amount to add", then "Change the day's total", a
small "Save goal" and a large "Add water". Nothing says "Water"; the two ways out (Done, the grabber) are above the fold;
the big button is not what they came for. Shot: `s1-375-water-goal.png`. Two steps meet here: U1's "open at the goal" and
U3's "the header is the handle".
Fix: keep the header in sight in every long sheet, the way `.sheet-actions` already stays at the foot
(`nutrition.css:196`): `.sheet-top { position: sticky; top: 0; z-index: 1; }` with the sheet's background. The grabber is
drawn on the header, so it stays too, and this also ends U3a's decision 7 (a long sheet that cannot be dragged once
scrolled). Narrower: `block: 'nearest'` for these two links.

**S2. An exercise's history became harder to reach, and the installed app hides the last short way to it.**
`index.html:164`, `home.js:559` (Exercise history left Home), `styles.css:380-382` (the installed app hides
`.header-nav`, which on a profile is the "History ↓" jump).
Measured with 45 workouts, old beside new (`f1-find.cjs`): in 8002f23 Home listed the five latest exercises, each one tap
from that exercise's chart (`...#history`). In 7a35e06 no page links to `#history` (Home 0, Progress 0, Library 0). The
comment at `home.js:559` says history "is on each exercise's profile and on Progress"; Progress has the workout list, not
a history per exercise. The way now: Library, find the exercise among 211, open it, scroll about 1,140 px (1.4 screens).
"How is my bench going" is a weekly question for a lifter. Both changes were asked for in the brief, so this is the
owner's call, but plainly: this got slower.
Fix, smallest first: keep the History jump in the installed app, at the end of the back link's row
(`app-navigation.js:249-274`); let the exercise names in the finished-workout summary go to `...#history`.

**S3. Three "back" controls in three looks, now the first thing on the screen in the installed app.**
New: `.app-back`, teal, 16 px, drawn chevron (`styles.css:282`). Untouched: the logger's "← Home", 14 px with an arrow
(`workout.html:52`); Program's "‹ Programs", grey, a typed chevron (`program-setup.js:596-597`, `program.css:123`). With
the brand row gone in the installed app each leads its page (shots `m2-375-standalone-*.png`, `i1-01-popup.png`).
Fix: give the two older ones the `.app-back` look. No behaviour changes.

**S4. Settings, Backup and restore: four lines before the buttons, and the photos sentence three times on one screen.**
`home-data.js:248-249` (`cardWords`, `keepWords`), `:61` (`photoWords`), `:342`, `settings.html:73-79`.
With data, a photo and a browser that has not agreed to keep storage, the card reads: "...saved only in this browser. Keep
a backup somewhere safe." / "This device may clear your data if it runs low on space. Keep a backup." / the backup line /
"Progress photos are not in the backup file. Export them from Progress, Body." After Download the message says the photos
sentence again, and the Photos row under the card says it a third time (shot `o6-375-03-settings-after-download.png`).
U1 built the card and the row, U2 shortened each line; the card was not read whole in this state.
Fix: with "may clear", the first line ends at "this browser". On Settings drop the photos line from the card (the Photos
row is the next thing on screen); keep it in the message after Download.

**S5. A new person is told to install last, after their data is made, and the installed app then starts empty.**
`first-run.js:73-80` (the line comes after the steps; the installed app "starts empty ... so it gets the steps"),
`first-run.js:92`, `nutrition.js:150`.
Scenario, iPhone Safari (`n4-program-end.cjs`): first open, Gain, "Set up a program", "Set food targets", eight
questions, Save, four program steps. Back on Home the line says "A browser tab can lose your data if left unopened. Add
the app to your Home Screen..." (shot `n4-375-03-home-after-setup.png`). They do. An iPhone gives the installed app
storage of its own, so it opens with the three steps again, and the targets and program they just made stay behind in
Safari. In 8002f23 the welcome card, with the same install advice, was the first thing on the first screen, before
anything was saved. The owner's phone is not affected (installed, with data). U4's review looked at the line's words
(its C7), not at where it comes.
Fix, smallest: in a phone browser, one line under step 1: "Planning to add it to your Home Screen? Do that first: the
installed app keeps its own data." Or show the install line before the steps there. The order was the brief's, so the
owner decides.

## Could

- **C1. Disclosures on one page open two ways.** The five "How this works" have the shared chevron after the words
  (`styles.css:533-538`), in three text styles (Settings 15.2 px / 600, Progress Body 14 px / 600, Progress Workout
  14 px / 400). Their neighbours keep the browser's triangle before the words: "More measurements" (on the page with two
  "How this works"), "Day by day", "Sets for each muscle", "Program settings", "View exercises", "Chart values". One
  rule for every `details > summary` in a card would finish it. Shots `h1-375-*.png`.
- **C2. One goal, four names.** "Maintain" (`first-run.js:84`, `nutrition.js:2232`), "to stay at your weight"
  (`first-run.js:160`), "to hold your weight" (`nutrition-data.js:1454`), "Holding steady" (`nutrition-data.js:1760`).
  The first run's choices read "Lose weight / Maintain / Gain / Just log": uneven.
- **C3. Four names for closing a sheet.** "Done" (Nutrition, Body), "✕" plus a "Close" button (the logger's pop-up),
  "Cancel" (the start sheet), "Close" (share). Not new, but every sheet now shares one grabber and one motion, so the odd
  ones stand out.
- **C4. Nutrition during a workout: 274 of 812 px is fixed chrome**, and list rows show through the 20 px between the bar
  (ends at 658) and Add food (starts at 678). `styles.css:335-337`. The original's finding 12 (three "add" controls
  stacked) is now four layers: message, bar, Add food, tabs. They never overlap (`o5`), nor at 320 x 568.
- **C5. Inside one sheet some views slide and some jump.** The targets screens use `.swap-in` (`nutrition.js:2437`); Add
  food to Quick add and Back swap with no motion.
- **C6. From the first run, "Targets saved" is never seen.** `nutrition.js:150`, `:2577`. Save, Nutrition shows for about
  a quarter of a second, then Program opens (seen at 144 ms and 254 ms). It works; it reads as a flicker.
- **C7. The goal is asked twice on the full first run:** step 1, then Question 7 with the answer already picked (`n4`).

## Is it simpler? What got slower, hidden or harder to find

Easier, measured on the same data in both versions:

- Home is 1,658 px tall, was 2,505; one sentence of explanation, was five.
- Back to a running workout from any page: one tap on the bar. It was Home, then Resume.
- Back from an exercise: one tap, and the Library is where you left it (scroll 1,800, back at 1,818). There was no
  control before.
- Units, targets, water and step goals, coach, backup, photos and About are one list behind the gear.
- A first targets setup cannot be left half-filled, and each screen fits 320 x 568 with its buttons in view.

Slower or further away. None of these blocks anything; the owner should hear them before finding them:

- **An exercise's history**: one tap from Home before; Library, search, open, scroll now (S2).
- **Download backup, About, AI Coach**: one tap further (gear first). The Home line with its own Download button still
  shows when a backup is due.
- **Changing one targets answer**: list, row, Keep answer, Work it out, Save. The old form was one screen.
- **A first targets setup**: eight Next taps in place of one long form. Better for a new person, longer in taps.
- **Saves in Nutrition** show their message about 0.15 s later, and a sheet takes about 165 ms to seat, was about 65.
- **After a Settings row that opens a sheet** (targets, goals, photos) you are on that tab's page; Settings is Home, gear,
  or the edge swipe (U1 decision 6, known).

## Decisions worth the owner's attention

1. **Exercise history** (S2): keep it off Home and accept the longer way, or bring a jump back.
2. **Where the install hint comes** (S5). It only matters once someone else uses the app.
3. **Header-only drag.** On an iPhone people pull a sheet by its body. Try it; if the hand keeps going to the middle, drag
   from content is the next step, and the largest gain left in Feel.
4. **Reps left** (the original's finding 8). It is the most repeated tap in the app and weighs most in the score. It
   touches the progression rules' input, so it was left for the owner.
5. **The retention list was not in this run.** It is the biggest gap to 90, and all of it can be built on the phone's own
   data with no server: week card, "3 of 4 this week", streak, Repeat, bests.
6. **Glass was not seen by most checks.** This Mac has Reduce Transparency on and headless Chrome obeys it, so every
   check but `ux-bars.cjs` and `s-a11y.cjs` took its pictures with solid bars. The probes here asked for normal
   transparency, and the bars measured as glass together with sheets, the first run and Settings. U3b's review (its D2)
   notes that iPhone Safari does not answer to that setting, so expect glass on the phone either way.
7. **Bottom chrome on Nutrition during a workout** (C4): a third of the screen. "+" as Add food on that tab would take
   one layer out.

## What to try on the phone

1. Open the installed app after the update. Your data is there; Home is today only; the gear is at the top right. Is the
   page title clear of the clock?
2. Start a workout, tick a set, go to Nutrition. The bar sits above Add food. Tap Resume: the same workout, the rest
   timer still counting.
3. Add food, type something in Quick add, pull the sheet down by its top. It should come back and ask once. Then flick
   an empty sheet away. Then try pulling from the middle (nothing happens: does that feel wrong?).
4. Settings, Nutrition targets, change your weight with the number pad. Is Next above the keyboard?
5. Settings, Water goal (S1): can you tell where you are and how to leave?
6. From the workout tap an exercise's name, then "‹ Workout". From the Library, scrolled far down, open one and go back.
7. Scroll a long list under the tab bar. Is the blur smooth?
8. Settings, Download backup, then Restore from file with that file: "Nothing new to add."
9. Two minutes with VoiceOver: the bar, the back link, a sheet's Done.
10. With Reduce Motion on: sheets fade, nothing slides.

## Checked and sound (this review's own probes)

- **Saved data, targets.** The same answers through the released one-screen setup and the new eight screens store the
  same targets record and the same profile, byte for byte apart from the time (`d1-targets-record.cjs`).
- **Going back.** The new app opening the released app's data writes nothing. The released app then reads what the new
  one saved, shows it, and reports no error.
- **Saved data, backup.** A backup made in Settings has the same parts as one made on the released Home (foods, meals,
  149 entries, targets, 56 measurements, settings). Restoring it changes nothing saved (`o6`, `o7`). In both versions a
  probe's first tap got "no nutrition data: it was still being read. Download again": the probe's tap refocuses the
  window, which starts a fresh read. It is the same in 8002f23, so not from this release.
- **What the release writes.** Only what was there: session storage for the first run's place, the welcome key, the
  unit, the coach switch. No new key, store or field.
- **New person, 375 and 320:** first open, three steps, eight questions, the result, Save, program setup; or Just log,
  "+", a first exercise, a set, Finish, the summary, the first food sheet. No sideways scroll, nothing covered, focus on
  each new step's heading.
- **Owner with 45 workouts, 40 weigh-ins and a month of food, 375 and 320:** Home, start, log, leave; the bar on all ten
  pages, above the Add food dock on Nutrition with the message above it; Resume from the bar, the card and "+"; a
  profile opened from the workout says "‹ Workout" and returns to the same draft with the rest timer running.
- **The leave question with a drag** (U3 and U4 together): one question, never two, at 375 and 320; Keep editing returns
  focus to the row.
- **As an iPhone would run it** (no `dialog.closedBy`, no Navigation API, touch only; `i1-no-closedby.cjs`): the
  logger's pop-up closes on a tap outside and gives focus back to "⋯"; the back link returns to the Library at the same
  place; the install line shows the Safari words only. Every `backdrop-filter` has its `-webkit-` twin; the sheet header
  has `touch-action: none`.
- **The installed layout** (the rule forced, 375): no header on any page; the title or back link leads; nothing overlaps.
- **Accessibility sweep** of 15 screens: every control named, no duplicate id, no broken `aria-labelledby`, nothing new
  under 44 px.

## Not checked here

- The update on the phone through the service worker (the lead's update checks cover it).
- A real iPhone: see "What only the owner's phone can confirm".
- Journeys at 430 and 1280 (only S1 was measured at 430).
- The check suites (run by the lead), and the last fixes' changed lines (another reviewer).

## What was checked, and how

Twenty small probes (scratch `final-ux/probes/`, shots in `final-ux/shots/`), headless Chrome at 375 x 812 and 320 x 568
through the checks' `cdp.cjs`, port 8432, with the released version served beside the new one under `/old/`. The seeded
data is made up: 45 workouts, 40 weigh-ins, a program, a month of food, water and steps, one photo. No real key, no real
data, and the probes tap nothing that goes online (no brand search, barcode lookup or AI coach). Read with the apple-design skill's points on response, interruption, springs,
materials, reduced motion and wayfinding.
