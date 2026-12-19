# UX U1 Structure: builder notes (2026-12-19)

Branch `ux-structure` from `main` 8002f23. Brief: vault note "UX Run Brief 2026-12-19", section U1.
Old-version snapshot for the update check: scratch `ux-u1/old` (git archive of 8002f23).

## Plan
1. Back link on pages that are not tabs (app-navigation.js).
2. Running-workout bar above the tab bar (app-navigation.js + styles.css).
3. settings.html / settings.js / settings.css, gear on Home.
4. Home today only: week strip, Workout, coach row, Nutrition today, Last workout. History and Your data leave Home; backup reminder line stays.
5. Standalone phones: brand row hidden, page title leads with gear.
6. "Log this exercise" becomes a button.

## Progress
- Read brief and house docs.
- app-navigation.js: `backLink(page, from)` and `workoutBar({ page, draft, now })` (pure, tested in tools/test-app-shell.cjs);
  the page part puts `.app-back` first in main and a fixed `.workout-bar` link in body; "+" gets `.is-running` and
  the name "Resume workout" while a draft exists. Pages without workout-storage.js fetch it (offline set) to read the draft.
- styles.css: `.app-sr`, `.app-back`, `.workout-bar` (+ `html.has-workout-bar` padding and the bottom bars it lifts),
  the gear icon, standalone phone header, a profile's Log this exercise as a button (CSS only, `#rotation-hint + a.history-link`).
- Home: gear (`[data-settings-link]`) beside Today; Exercise history and Your data removed; `[data-backup-reminder-home]`
  line with Download backup when due (home-data.js renders either the full card in Settings or this line on Home).
  home.js reload guard now also needs `[data-settings-link]` (an older index.html reloads once).
- settings.html / settings.js / settings.css: Units (saveUnit), Nutrition targets / Water goal / Step goal (links),
  Coach (setCoach radios when a program exists, else a link to Program; AI Coach row), Backup and restore (home-data.js),
  Photos (link to Progress, Body), About and privacy. In service-worker.js's list; stamped.
- verify-project.cjs: PASS.
- Browser checks (folder `Workout-app.tools/browser-checks`, which is not under git; originals copied to scratch
  `ux-u1/checks-before/`): new `ux-structure.cjs` (114 checks, 375 and 320). Updated for the move of Your data to
  Settings: s-home, h-home-previews, s-backup, s-backup-reminder, s-data-safety, s-day-extras, s-diet-styles, s-photos,
  phone-update (picks Settings or Home by version). PASS: ux-structure, s-home, h-home-previews, s-backup,
  s-backup-reminder, s-data-safety, s-start, s-a11y, s-progress, p-progress, s-history, s-coach, s-logger.
  Also PASS: s-nutrition (1,100+ checks, with its sub-checks), s-day-extras, s-diet-styles, s-photos (served with OLD_ROOT = 2dcf8ed, the older app it expects),
  phone-update (PHONE_ROOT = c50f1a1, the phone's version, MOUNT=/Workout-app: 17 pages opened incl. settings.html,
  every saved byte unchanged, backups both ways). Against 8002f23 as PHONE_ROOT phone-update fails at the going-back
  step only because 8002f23 already knows saved programs (the check assumes the phone's version does not).
  (The first version of these notes said e-ai-coach and p-day-extras fail on main too: wrong for e-ai-coach, see "Fix round".)

## Decisions
- Back link: in main, first, on every page that is not a tab (not the logger, not offline.html). Visible "‹ Library";
  its name "Library, back". A profile goes to the Library (keeping the filters when it came from there) or to the logger
  (always plain `workout.html`, never `?exercise=`, which would add the exercise again); Settings to Home; About and the
  AI Coach back to Settings or Program when they came from there, else Home (brief said Home; Settings is now where
  About is reached from). Where the page before is the link's own page (Navigation API), the link does `history.back()`
  so the page comes back as left; elsewhere it opens the page.
- Running-workout bar: one link to the logger, 48 px, green edge and a green Resume (green is the workout's colour);
  time in whole minutes ("23 min", "1 h 5 min"), updated every 15 s; after 24 h "Started Dec 18"; no time for a draft
  without startedAt. "+" gets a green ring and the name "Resume workout". The bar sits above the tab bar on phones, a
  floating pill at the foot on desktop, and above the Add food dock on Nutrition (the dock keeps its place). The page
  gets the bar's height as bottom padding; Program's save bar, the Coach's message field and toasts move up by it.
- Settings: grouped rows like the phone's Settings. Units is lb | kg via `saveUnit` (the logger's call). The coach
  switch is the Program page's (same words, `setCoach`), shown only with a program; without one the row opens Program.
  Nutrition targets / Water goal / Step goal / Photos / About are links. The backup card is home-data.js unchanged
  (its About and AI Coach links left it: they are Settings rows).
- Home's backup reminder: at the foot of Home, one line + Download backup (downloads in place, as before); after it the
  line says what the file holds and focus moves to that line.
- Installed app on phones: the brand row and the header links are hidden (so a profile's "History ↓" jump is not there
  in the installed app; its history is below the figures).
- Log this exercise: CSS only (`#rotation-hint + a.history-link` in styles.css), a tonal button; no profile page changed.
- Gear: no Phosphor gear in the repo, so a line gear in the tab icons' style is drawn in styles.css (`--icon-gear-line`).

## Needs at merge
- The browser-checks folder is shared and not versioned: the edits above are live for everyone. On main (before this
  merges) the updated backup checks fail; restore from scratch `ux-u1/checks-before/` if a run on main is needed.
- `s-a11y.cjs` (U3 owns) has no Settings page yet; worth adding settings.html to its pages.
- `nutrition.js` (U4 owns): done in the fix round (`?targets=1`, `?water=goal`, `?steps=goal`); U4 builds on it.
- Out-of-ownership one-line test edits made so verify passes (please confirm): `tools/test-history.cjs` (home.js reads
  `records.strongest(` through its parameter, since the exercise history that used `workoutRecords?.strongest(` left),
  `tools/test-home-previews.cjs` (Home links to Settings, Settings links to About, instead of Your data linking to About).
- `about.html` (U2 owns): "Download a backup from Home" is now Settings.

## Not done
- Standalone (installed) layout checked by forcing the media rule in headless Chrome, which cannot emulate
  display-mode; the phone check is the owner's.
- A ring on "+" and the bar's look on the phone, VoiceOver reading of the bar and the back link: owner's phone test.
- d3-sw-update.cjs not run (phone-update covers the update with data).

## Fix round (2026-12-19)
Finding -> file:line (both Musts, all nine Shoulds, C1, C2, C4, C8). Left for the later list: C3, C5, C6, C7, C9.
- M1 -> app-navigation.js:222 `samePage` (ignores the #) and :237 `stepsBack`. It also passes over in-page jumps on the
  profile (History, skip link). Without the Navigation API it goes back only when this page was opened by a link, in this
  tab, from the link's page, with no in-page jump since. Limit there: after a jump, or after a reload, the Library opens
  anew without its muscle filter (a referrer never carries the #).
- M2 -> app-navigation.js:45 (only `summary` is kept from the logger's query).
- S1, S2 -> nutrition.js:140-142 and :179; settings.html:59-60. `?water=1` / `?steps=1` unchanged.
- S3 -> nutrition-photos.js:509-510: card scrolled to and heading focused once drawn, then the # leaves the address.
  progress-page.js needed no change.
- S4 -> app-navigation.js:34 and :51. The logger is not an opener for About or the Coach (goes Home): its plain address
  can be a new workout.
- S5 -> styles.css:266. S6 -> settings.js:86.
- S7 -> home-data.js:300: the line and button stay while something is due; the status line is no longer taken out of the
  page when it changes; focus goes to the button while there is one, else to the status.
- S8 -> app-navigation.js:312 (measured as the bar is drawn), :317 (observer), :329. "In sight" means any part of Resume
  above the tab bar. The "+" ring and name are unchanged.
- S9 -> ux-structure.cjs (real filter button, # and scroll after Back, summary, Library > About > Coach, 430 px),
  s-backup.cjs (Units and Coach redraw after a restore), s-backup-reminder.cjs (Home: old backup, no nutrition data,
  "Download again"), and the full list below.
- C1 -> history.js:9. C2 -> app-navigation.js:297. C4 -> home.css:8-9. C8 -> tools/test-history.cjs:127.

Every shared check file changed by U1 (originals in scratch `ux-u1/checks-before/`): s-home, h-home-previews, s-backup,
s-backup-reminder, s-data-safety, s-day-extras, p-day-extras, s-diet-styles, s-progress, p-progress, s-photos,
phone-update (all .cjs). New: ux-structure.cjs.

Correction, e-ai-coach: my claim that it fails on 8002f23 was wrong. I ran it through run-checks.cjs with APP_BASE_URL,
which that check ignores; it uses BASE, default http://127.0.0.1:8404. Port 8404 was another session's fake server for the
`run3-merge` worktree, so neither run tested 8002f23 or this branch. The line that failed: "key: refused, saved with one
tiny test, shown as four characters", `'password' !== 'text'` (e-ai-coach.cjs:77). Why that run failed was not looked into.
Both runs saved only the check's made-up key in a throwaway browser. Rerun properly, each on its own fake server (8412
this branch, 8413 the 8002f23 extract; BASE set): 33 of 33 on both.

p-day-extras: run with APP_BASE_URL (which it does use), the original against the 8002f23 extract on 8412 and the edited
one against this branch on 8411. Both stop at p-day-extras.cjs:429 ("Home agrees"): `[data-food-extra="steps"]
[data-food-extra-label]` finds nothing (TypeError, getAttribute of null). It is the older copy that s-day-extras.cjs
replaced on 2026-12-09, when Home's cell became the link itself; s-day-extras.cjs has the current selector. Not a fault of
the app.

Fix round results (stamp 4128fb900e). PASS: verify-project.cjs; ux-structure (375 x 812, 320 x 568, 430 x 932), s-home,
h-home-previews, s-start, s-a11y, s-history, s-progress, p-progress, s-photos, s-day-extras, s-diet-styles, s-data-safety,
s-coach, s-logger, s-backup, s-backup-reminder, s-nutrition, phone-update (PHONE_ROOT c50f1a1, MOUNT=/Workout-app),
e-ai-coach (33 of 33). Not run again: p-day-extras (old copy, see above); d3-sw-update never run.
Not seen on a phone: the installed layout, VoiceOver, and the back link on an iPhone before iOS 26.2 (tested here by
removing the Navigation API from Chrome).
