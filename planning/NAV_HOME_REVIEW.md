# Nav + Home review (general: UX, layout, accessibility, wording, requirement coverage)

Status: findings complete as of 2026-12-08. Read-only review; the only file written in the repo is this one.

Scope: uncommitted changes and untracked files in the `nav-home` worktree (branch `nav-home`, from main b616afe).
A second reviewer covers the start flow, the service worker / font delivery, and data safety in depth, so those are
only touched here where they show in the interface.

## Verdict

The bar, the "+" button, the start sheet and Home's new headings work and look right at 320, 375, 390, 430 and
1280 px. Nothing found breaks a page or loses data. One requirement is not met yet (the type rule is not app-wide)
and one doc line says it is, so that is the single Must fix. The rest are naming, wording and small target-size
points. Not ready to show the owner until the Must fix is either done or openly deferred, and the Progress / History
name is decided.

## Must fix

### M1. The type rule is not app-wide, and the design doc says it is
- Where: `nutrition.css` (17 lines still use 500 or 650: lines 22, 44, 55, 75, 162, 197, 199, 201, 207, 218, 237,
  245, 247, 260, 272, 274, 308, plus 600 on non-controls such as the meal headings) and `workout.css` (650 on lines
  15, 29, 65). `planning/DESIGN_SYSTEM.md:19` says "No other weight is used."
- What the owner sees: the Nutrition tab (one of the five tabs) and the logger (where "+" lands) keep the old
  weights. Measured in the browser on `nutrition.html`: the calorie figure is 650, "Protein / Carbs / Fat", "Water",
  "Steps" and "Last weigh-in" are 500, and the meal headings (h2 Breakfast, Lunch, Dinner, Snacks) are 600, not 700.
  Home's Nutrition card shows the same numbers at 700 and 400, so the two screens disagree about the same data.
- Why Must: the owner's rule is "app-wide", and the standard is "docs true". The builder's handoff note does say
  these two files are left for other tracks, so this is known, but the design doc claims the opposite.
- Fix: either apply the three tokens to `nutrition.css` and `workout.css` in this branch (a plain replacement, as was
  done for the other six stylesheets; headings to `--weight-title`, buttons to `--weight-control`, the rest to
  `--weight-text`), or, if those files belong to other tracks, change `DESIGN_SYSTEM.md:19` and the AGENTS.md "Type"
  sentence to say which two stylesheets are still to do. The lead decides which; the doc must be true either way.

## Should fix

### S1. The Progress tab opens a page called "History"
- Where: `history.html:8` (title), `history.html:42` (h1), `history.html:44` (`aria-label="History of"`),
  `app-navigation.js:8`.
- What the owner sees: taps Progress, lands on a page headed History. The Nutrition tab also has a "Day | Progress"
  switch (`nutrition.html:58`), so "Progress" names two different places, and one sentence on the Progress page
  points at the other one: "Log your weight on Home or on the Nutrition tab's Progress view to see your trend here."
  (`history-page.js:480`).
- Fix: see "Naming" below. Short version: page becomes Progress, the Nutrition view becomes Body.

### S2. "+" in the logger with a workout open jumps to the top of the page
- Where: `start-flow.js:92-97`.
- What the owner sees: mid-workout, the teal "+" sits directly under the teal "Log set" button and reads as "add".
  Tapping it throws the page to the top and loses the place at the set being logged. At the top it does nothing at
  all, with no feedback. Its name is "Start a workout" while a workout is already open.
- Fix: see ruling 3. Preferred: there, "+" opens the logger's Add exercise picker (the `[data-pick]` buttons,
  `workout.js:1639`) and is named "Add exercise". That needs the logger track's agreement. Until then the current
  behaviour is harmless to data and can stay.

### S3. The brand link is 36 px wide on a profile between 701 and 999 px
- Where: `styles.css:163-165`.
- Measured: with the words hidden the link is 36 x 44 px. The standard is 44 px both ways.
- Fix: in that rule add `min-width: 44px; justify-content: center;`.

### S4. "Start a workout" on the empty Progress page skips the start flow
- Where: `history-page.js:255` (`href: 'workout.html?quick=1'`). Not changed by this branch, but it now sits on the
  same screen as "+", which has the same name and does something different.
- Scenario: a new user sets up a program, opens Progress (no workouts yet) and taps "Start a workout". They get an
  empty workout, not day 1 of the program. "+" beside it would have offered day 1.
- Fix: on click, hand over to "+" (`document.querySelector('.app-start')?.click()` with `preventDefault`), keeping
  the href as the fallback. Or drop the link, since "+" is on the same screen.

### S5. A doc line still names the old button
- Where: `planning/DESIGN_SYSTEM.md:95`: "On a scheduled rest day, **Start a custom workout** opens free logging."
  Line 72 of the same file was updated to "Start a new workout"; this one was missed.
- Fix: same wording as line 72.

### S6. Preload covers four of the six main pages
- Where: `index.html`, `history.html`, `program.html`, `library.html` have the preload line; `nutrition.html`,
  `workout.html` and the 211 profiles do not (confirmed in the browser: no preload link on those three kinds of page).
- The builder's handoff notes this for later. Listed here because the owner's requirement is "WOFF2 and preload"
  with no exception, and Nutrition is a tab. The second reviewer covers font delivery in depth.
- Fix: add the same line to `nutrition.html` and `workout.html` when those files' owners allow; profiles can wait.

## Optional

1. **Home with a quick-start workout in progress reads "Workout / Workout in progress / Workout".** The card's new
   h2 is "Workout" and an empty workout is also named "Workout" (`home.js:500`). When the draft's name is the default,
   the h3 could be left out, or read "Started Dec 8".
2. **Nutrition card on Home no longer says "today".** With another day picked in the strip, the Workout card shows
   that day and the Nutrition card still shows today. "Nothing logged yet today." makes it clear when empty; with
   food logged it just reads "1,200 kcal eaten". The old heading "Nutrition today" carried that. Consider keeping
   "today" in the line under the number, not the heading.
3. **On a profile wider than 700 px "+" is not the rightmost item**: the profile's "History ↓" link follows it
   (`app-navigation.js:119` inserts the tabs before `.header-nav`). The owner will mostly look at the phone, where
   "+" is rightmost.
4. **A past workout's summary (`workout.html?summary=...`) marks no tab.** It is reached from Progress, so it could
   mark Progress. `currentTab` only gets the file name today.
5. **Rest day wording.** A program user sees "Start an empty workout" on a workout day and "Start a new workout" on
   a rest day for the same action. Both phrases come from the owner's brief, so this is only a note.
6. **`workout.js:29`** still says "log a custom workout here". Logger track; "an empty workout" would match.
7. **Stale comments** still say "Nutrition today": `home-nutrition.js:1`, `home-data.js:400`, `styles.css:510`.
8. **Forced colours below 360 px**: the tab icons are drawn with a mask and vanish in forced-colours mode, and the
   labels are hidden below 360 px, so the tabs would be blank. Only reachable in a very narrow Windows window in high
   contrast. `@media (forced-colors: active) and (max-width: 359px)`: show the labels again.
9. **"+" could be named "Resume workout" when one is open**, on pages that already load the storage scripts. Today
   it is always "Start a workout".
10. **`planning/font-preview.html`** loads its fonts from Google Fonts, the only page in the repo that calls an
    outside service on open. It says so in its own comment and is not linked from the app. Fine for a preview; say so
    to the owner when sending the link.

## Rulings on the builder's decisions

1. **Icons-only tabs below 360 px: accept.** Measured at 320 px: each tab is 44 px wide and "Nutrition", "Progress"
   and "Program" need 46 to 47.5 px at 11 px, so labels cannot fit without dropping to about 9 px. The labels stay
   in the page as each tab's name (checked in the browser's accessibility tree: link Home, Nutrition, Progress,
   Program, Library; button Start a workout). Note for the owner: an iPhone set to Display Zoom also reports 320 px,
   so this is not only very old phones. At 360 px the labels fit with 2.3 px to spare each side, and still fit with
   the fallback fonts (Segoe UI, Arial).
2. **Sheets for missed and flexible days: accept.** Home puts the missed workout first and names it; "+" now does
   the same ("Start your missed workout: ...", "Start your next workout: ..."). A 40-character day name wraps to
   three lines at 320 px and nothing is cut. The sheet has no Skip, which is right: "+" is for starting.
3. **"+" on the logger scrolls to the top: accept for this merge only, not as the lasting behaviour.** See S2.
   Recommended lasting behaviour: opens Add exercise, named "Add exercise". Second choice: hide "+" while a workout
   is open in the logger.
4. **Large display figures at 700: accept.** A card's calories, a stat and the body-weight figure are the headline of
   their tile; at 400 they would sit lighter than the 700 heading above them. Applied evenly in the six stylesheets
   done so far. The Nutrition tab's own calorie figure is still 650 (M1).
5. **Profile header brand icon-only from 701 to 999 px: accept, with S3.** The link keeps its name ("Workout
   Optimizer" in the accessibility tree at 760 px). The words would fit again from about 945 px; 999 is a safe round
   number and not worth tuning.

## Naming: "Progress" tab, "History" page, Nutrition "Progress" view

What is called what today:

| Place | Name now | What it holds |
|---|---|---|
| Tab 3 | Progress | opens `history.html` |
| That page's h1 and title | History | Workouts or Nutrition switch; lists, weekly sets, graphs, statistics |
| Nutrition tab, second view | Progress | weight, goal weight, body fat, measurements, photos |
| Profile header link and section, Home card | History ↓, Exercise history | one exercise's past sets |

Recommendation:

1. **The page takes the tab's name: Progress.** `history.html:42` h1 "Progress", `history.html:8` title
   "Progress · Workout Optimizer", `history.html:44` group label "Progress in". The owner asked for the word
   Progress, and a tab should open a page with the same name. File name, address and `?view=` stay as they are, so
   no link or saved data changes.
2. **The Nutrition tab's second view becomes "Body"**: "Day | Body" (`nutrition.html:58`, label only; `data-view`
   and file names unchanged). Everything in it is a body measure: weight, goal weight, body fat, measurements,
   photos. It is four letters, so it fits the switch at 320 px. Then `history-page.js:480` reads "Log your weight on
   Home or under Body on the Nutrition tab to see your trend here."
3. **"History" stays only where it means one exercise's past sets**: the profile's "History ↓" link and
   "Exercise history". With the page renamed, that word has one meaning again.
4. "Workouts | Nutrition" inside Progress stays. It reads as "progress in workouts, progress in nutrition".

Second choice for 2, if the owner dislikes "Body": "Measurements" (does not cover photos, and is long at 320 px).
Not recommended: renaming the tab to History, since the owner asked for Progress.

Browser checks that mention these names and need a look if they change (found by search, not each read):
`s-progress.cjs`, `s-photos.cjs`, `s-nutrition.cjs`, `s-day-extras.cjs`, `s-history-nutrition.cjs` and `s-start.cjs`.
`nds-tabs.cjs` asserts only the Nutrition page's title and h1, so it is unaffected.

## Requirement coverage

| Requirement | Result |
|---|---|
| Log removed from the bar | Met |
| Progress added, opens `history.html` | Met; the page is still titled History (S1) |
| Tabs to the left, slightly smaller | Met: 11 px labels, 22 px icons, 52 px tall |
| Round teal "+" on the right in `--primary` | Met on phones: 52 px, `rgb(45, 212, 191)`. On a profile wider than 700 px a link follows it (Optional 3) |
| Library stays; fits at 320 px | Met: bar 12 to 308 px, no sideways scroll |
| One start flow for "+" and Home | Met for "+" and Home. One other link on the Progress page bypasses it (S4). Depth: second reviewer |
| Home: today's workout, or "Start a new workout" with no program | Met |
| Inverted headings fixed | Met: h1 Today 28 px, h2 Workout / Nutrition 20 px, h3 card title 18 px, h4 for a second past workout |
| One font family | Met: one computed family on every page checked |
| 700 titles, 400 text, 600 buttons and tab labels | Met in six stylesheets; not in `nutrition.css` and `workout.css` (M1) |
| WOFF2 | Met: the browser loaded `PlusJakartaSans.woff2` only |
| Preload | Four pages; not Nutrition, the logger or profiles (S6) |
| 375 and 320 px, no sideways scroll | Met on Home, Progress, Nutrition, Program, Library, a profile and the logger |
| Targets at least 44 px | Met for every new control (tabs 44 to 66 x 52, "+" 52, sheet buttons 48). One miss: S3 |
| Names for every control | Met: tabs, "+", the sheet (named by its title), sheet buttons |
| Existing data untouched | Not assessed here (second reviewer) |
| Checks updated | Met: `verify-project.cjs` passes with 9 new tests; nine browser scripts pass |
| Docs true | Two lines are not (M1, S5) |

Other things checked and found fine: focus goes to the sheet's first choice and back to "+" on close; Escape, Cancel
and a tap outside close it; the sheet fits in landscape (667 x 375, 568 x 320) and at 320 x 480 with Cancel on
screen; the keyboard order is skip link, brand, five tabs, "+", then the page; the focus ring on "+" is visible;
the logger marks no tab, a profile marks Library, History marks Progress; the phone bar is still 62 px tall, so the
logger's footer and the Nutrition add button sit where they did.

## What was run

- `node tools/verify-project.cjs` in the worktree: PASS (211 profiles, 4,776 references, 9 start flow and tab bar
  tests, all other suites).
- Worktree served on port 8183 from a scratch copy of `tools/serve.cjs`; server stopped afterwards (port confirmed
  free).
- From `C:\Claude\.tools\browser-checks\`, all exit 0: `s-start` (187 checks), `nds-tabs`, `s-home`, `s-history`,
  `s-workout-redesign`, `s-a11y`, `s-backup`, `s-day-extras`, `s-nutrition`.
- Reviewer's own scenarios (in the session scratchpad, not in the repo): screenshots and measurements of seven pages
  at 320, 375, 390, 430 and 1280 px; the header at 701, 760, 899, 999 and 1000 px; the bar at 3x zoom at 320, 344,
  359, 360, 375, 390 and 430 px; the sheet for today, missed and a long day name; a computed font-weight audit per
  page; the accessibility tree; forced colours; short and landscape viewports.
- Not run: a real iPhone, Safari, VoiceOver. All browser work was headless Edge.
- Left alone: one browser still running from `C:\Claude\.tools\browser-checks\profile-1796758374742`. It was writing
  when checked and is most likely the second reviewer's run, so it was not stopped. Two older `profile-*` folders
  there predate this review.

## Decisions the reviewer made that change what the owner sees

None. Nothing in the app was edited. The recommendations above that would change what the owner sees, if the lead
takes them: the page name Progress and the Nutrition view name Body (S1), "+" opening Add exercise in the logger
(S2), and the weights on the Nutrition tab and logger (M1).

Builder's choices the owner will notice that were not in the brief, for the lead to pass on: Home's h1 is now
"Today" with the date beside it (it was "Workout"); the Nutrition card's heading lost "today"; the workout card's
title went from up to 40 px to 18 px and the card's corners and padding now match the Nutrition card; "Start a
custom workout" is now "Start an empty workout" (program day) or "Start a new workout" (rest day).
