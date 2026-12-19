# UX U1 Structure: review (2026-12-19)

Reviewer: Fable, read-only on app files. Branch `ux-structure` against `main` 8002f23 (uncommitted work plus the new
`settings.html` / `settings.js` / `settings.css`).

**Verdict: 2 Must, 9 Should, 9 Could.** The structure is right and the saved data is untouched. Both Musts are wrong
back targets from real entry points; each is a few lines in `app-navigation.js`.

How it was checked: the diff and the three new files read in full; `node tools/verify-project.cjs` run here (PASS,
app shell 15 tests, 223 pages under the policy); the worktree served on port 8415 and driven in headless Chrome at
320 x 568, 375 x 812, 430 x 932 and 1280 x 800 with my own probes (scratch folder `u1-review`, test data only);
`ux-structure.cjs`, `s-home.cjs`, `h-home-previews.cjs` and `s-backup-reminder.cjs` run here and pass (exit 0, no
page errors); the other edited checks were read as diffs against the originals, not run. The installed-app layout cannot be emulated in headless Chrome
(`display-mode` emulation did not take), so I forced the same rules without the media condition, as the builder did.
Not checked: a real iPhone, VoiceOver speech, the keyboard open over the bar.

## Must

### M1. Back from a profile drops the Library's muscle filter and scroll position
`app-navigation.js:209` (the opener is `pathname + search`; a referrer never carries the hash) and
`app-navigation.js:237` (`entries[at - 1]?.url === link.href`).

The Library keeps its tag filters in the hash (`library.js:93`, `:122`: `library.html#any-muscle-group:chest`). So with
a muscle picked, the link's target is plain `library.html`, the page before is `library.html#any-muscle-group:chest`,
the two are not equal, and the link opens a fresh, unfiltered Library at the top. Measured: Library, tap Chest, open
Flat Bench Press, tap "‹ Library": lands on `library.html`, no filter, scroll 0. With `?q=press#muscle-group:chest`
the search survives and the muscle is lost. This is the commonest way into a profile, and the builder's note and check
both say the filters are kept. The check passes only because it uses `?tag=`, an address the Library's own buttons
never produce.

Fix: compare the page before with the link ignoring the hash, then go back in history:
`const same = (a, b) => { const x = new URL(a), y = new URL(b); return x.origin === y.origin && x.pathname === y.pathname && x.search === y.search; };`
and `if (same(entries[at - 1].url, link.href) && ...) { event.preventDefault(); history.back(); }`. Change
`ux-structure.cjs` to pick the filter by tapping a real filter button, and assert the address with its hash and a
non-zero scroll after Back. Where the Navigation API is missing (iPhones before iOS 26.2) the filter is still lost;
say so in the notes, or have the fallback use `history.back()` when the referrer's page is the link's page and no
in-page hash was added since.

### M2. Back from a profile opened from a finished workout opens an empty new workout
`app-navigation.js:42`: `if (fromPage === 'workout.html') return { href: 'workout.html', ... }`.

The workout summary (`workout.html?summary=<id>`, reached from Progress, Workout and after Finish) links each exercise
to its profile (`workout.js:2047`). From there the link reads "‹ Workout" and opens plain `workout.html`, which with no
workout in progress is a new empty one: "Add your first exercise ... Discard workout". Measured from
`workout.html?summary=ux-w1`. Nothing is saved by it, but the person asked to go back and was put in a new workout.
It is the only route from Progress to a profile, now that Exercise history left Home.

Fix: keep the summary address, and only that: when the opener is `workout.html` with a `summary` parameter, return
`{ href: 'workout.html?summary=' + id, label: 'Workout' }`; every other query is still dropped (so `?exercise=` can
never add twice). With the M1 comparison this then goes back in history to the summary as it was left. Add the case to
`tools/test-app-shell.cjs` and to `ux-structure.cjs`.

## Should

### S1. Settings: "Nutrition targets" opens Nutrition and nothing else
`settings.html:58` links `nutrition.html?targets=1`, which `nutrition.js` does not read (measured: no sheet, the
address keeps `?targets=1`). The builder lists it under "Needs at merge" for U4. It must be closed before this run is
released: until then the first row under Nutrition does not do what it says. If U4 slips, point the row at the screen
without the parameter and say "In Nutrition, under ···" in its second line.

### S2. Settings: "Water goal" and "Step goal" open the logging sheet, with the goal below the fold
`settings.html:59-60`. `?water=1` opens the Water sheet at "Amount to add"; "Daily goal" is its third part and at
375 x 812 sits under the sticky Add water button. The row is named for the goal and lands on logging. Fix (in
`nutrition.js`, U4's file): a value such as `?water=goal` / `?steps=goal` that opens the sheet scrolled to the goal
with focus in its field. Until then, name the rows "Water" and "Steps" with "Log and daily goal" under them.

### S3. Settings: "Export and import photos" lands at the top of Progress, Body
`settings.html:78` links `history.html?view=body#progress-photos`. The Photos card is drawn after the page loads, so
the browser finds no such id when it looks and does not scroll: measured, the heading sits 1,154 px down with the page
at 0. Fix (in `progress-page.js` or `nutrition-photos.js`, not U1's files, so "Needs at merge"): once the card is
drawn, if `location.hash === '#progress-photos'`, scroll it into view and focus its heading.

### S4. About and the AI Coach go back to their opener only for two openers
`app-navigation.js:45`. The rule knows Settings and Program. Measured: About opened from the Library's "About this app"
(`library.html:2518`) reads "‹ Home"; the AI Coach opened from About's own link (`about.html:41`, after Settings, About)
reads "‹ Home" and skips two screens. Fix: treat every tab page, Settings and About as an opener
(`if (fromPage !== page && fromPage in backNames) return { href: fromPage, label: backNames[fromPage] }`, with Nutrition,
Progress and About added to `backNames`), else Home. Add both cases to the unit test.

### S5. The back link is a full-width tap target on About and the AI Coach
`styles.css:266`. Those pages' `main` is a grid, so the inline-flex link stretches: 347 px wide at 375 (85 px on a
profile). A tap anywhere along that row, far from the words, leaves the page. Fix: add
`justify-self: start; width: fit-content;` to `.app-back`.

### S6. Settings does not redraw Units and Coach after a restore on the same page
`settings.js:84-85` listens for `storage` (other tabs) and `pageshow` only. A restore with "use the file's program"
writes the unit and the program (`workout-storage.js` restoreBackup) and `home-data.js:24` then fires
`workout-data-changed`, which nothing in Settings hears. Measured: after such a change kg stays unpressed and the Coach
row still says "Set up a program first" until the page is reloaded. Fix: one line,
`window.addEventListener('workout-data-changed', () => { drawUnit(); drawCoach(); });`.

### S7. Home: after Download backup the button is gone even when the message says to download again
`home-data.js:302`: with a message, `due` is never worked out, so the line and the button are removed. Two messages ask
for another try: "... it was still being read. Download again in a moment to include it." and "Your data could not be
read from this browser, so no backup was made." Fix: always work out `due` (drop `if (!message)`). After a full backup
`reminderDue()` is null by itself, so the line and button still go; after a backup without food it returns `no-food`
and they stay.

### S8. On Home the bar repeats the Workout card, and at 320 x 568 covers its button
With a workout in progress Home already leads with "Workout in progress, Push A, Resume workout". The bar adds the same
name and a second Resume, and "+" a third. At 320 x 568 the bar sits on top of the card's own Resume button when Home
opens. The brief says every page but the logger, so this is the owner's call (see Decisions). Suggested: no bar on Home
while the card's Resume button is on screen (an IntersectionObserver in `app-navigation.js`, or simply no bar on Home),
keeping the ring on "+".

### S9. The shared checks: what the edits stopped testing
The edits are mostly a move of the page under test from `index.html` to `settings.html`, and those still test what they
did. Four things to put right:
- `ux-structure.cjs` tests the Library filter with `?tag=`, which hid M1, and has no case for the summary (M2), the
  Library's About link or About's Coach link (S4), nor for 430 px.
- `s-backup.cjs` line 128 (before): "Food today reads the restored day at once, on the same page" is now read after
  going to Home. That is right for Home, but nothing now tests that the page holding Restore redraws after a restore,
  and it does not (S6). Add that assertion for Settings' Units and Coach rows.
- `s-backup-reminder.cjs` now watches the reminder only on the Settings card. Home's line, the place a person meets it,
  is covered for "never backed up" alone (`ux-structure.cjs`). Add one "N days old" and one "no nutrition data" case
  on Home.
- `p-day-extras.cjs`, `p-progress.cjs` and `s-progress.cjs` were edited too (the page moved to Settings) and are not in
  the builder's list of changed checks. The lead should know when restoring the folder for a run on `main`.
`h-home-previews.cjs` and `s-home.cjs`: the removed assertions were all about Exercise history and Your data, which
left Home; the 44 px check moved from the About link to the gear; `s-home`'s "did anything move" measure now uses the
foot of the Last workout card, which still catches a shift. Sound.

## Could

- **C1. "Log this exercise →" is a button with a link's arrow.** `history.js:11` adds " →". A filled button does not
  need it; drop the arrow there (one line in the shared profile script, which the brief allows).
- **C2. The bar's name has no context for VoiceOver.** It reads "Push A, 23 min, Resume, link". A hidden lead-in
  ("Workout in progress, ") before the name would say what Push A is. `app-navigation.js:254-267`.
- **C3. The bar is the last thing in the page and outside every landmark** (`app-navigation.js:268`). VoiceOver reaches
  it after the whole page. "+" is named "Resume workout" and comes early, so there is an equal way; moving the bar into
  the tab bar's `nav`, before the tabs, would put the two together.
- **C4. The gear has no pressed state.** `home.css:6-8` gives hover only, and not inside `@media (hover: hover)`, so on
  a phone the hover colour can stick after a tap. Add `.home-settings:active` (brighter, or the scale the tabs use) and
  wrap the hover.
- **C5. "‹ Workout" when the workout has ended meanwhile** opens an empty logger. The draft is read on that page
  anyway; fall back to "‹ Library" when there is none.
- **C6. Home's status line after Download** has `role="status"` and also takes focus (`home-data.js:304-312`), so
  VoiceOver may read it twice. Check on the phone; if so, drop the role on Home.
- **C7. On-device coach as two radios.** A switch is the phone's idiom for on or off. It matches the Program page
  today, so leave it unless both change together.
- **C8. `tools/test-history.cjs`: the new pattern `records\.strongest\(` is sound** (home.js's `topLift` and
  `previousSet` take `records`, passed `window.workoutRecords` at `home.js:242`), but it would also match any variable
  called `records`. Add `assert.ok(/records = window\.workoutRecords/.test(home))` beside it to keep the old strength.
- **C9. Desktop, Nutrition:** the bar floats above the Add food dock over the Water and Steps cards at 1280 px. It
  scrolls clear; a desktop detail only.

## Checked and sound

- **Saved data.** `workout-storage.js` and `nutrition-storage.js` are not in the diff. `settings.js` writes only through
  `saveUnit` and `setCoach`, the logger's and Program's own calls. `app-navigation.js` has no write: the bar reads
  `readDraft().workout` and `isWorkoutChange` only, and `readDraft` itself writes nothing. Measured: nine pages opened
  with a draft leave it byte for byte the same; About, the Library, a profile, the Coach and Settings on empty storage
  write no key; IndexedDB stays `workout-optimizer-nutrition` version 1. Backup format untouched.
- **Back targets that are right:** a profile by itself or from Home (Library); from the Library with no filter or with
  search or equipment (same address, the page as left); from the logger's name link (plain `workout.html`, the draft
  unchanged, the logger as left); Settings (Home); About and Coach from Settings; Coach from Program; tabs, the logger
  and `offline.html` have none.
- **Targets and size.** Back link 44 px tall at all three widths; gear 44 x 44; the bar 48 px; every Settings row 52 px
  or more; no page wider than the screen at 320, 375 or 430.
- **Contrast** (measured): Settings headings 7.7:1, row details 7.3:1 at 12 px, the bar's time 6.8:1, Resume 7.3:1, the
  back link 10:1, the gear 7.7:1.
- **Names and order.** "Library, back", "Settings" on the gear, "Resume workout" on "+", "Push A, 23 min, Resume" on
  the bar. Tab order on Settings: skip link, tabs, "+", back, lb, kg, rows in reading order. Units is a labelled group
  with `aria-pressed`; both status lines are `role="status"`.
- **Reduced motion.** The bar, the back link and Log this exercise have no transition under `reduce`; the press shows
  as brightness. The page fade is already off under `reduce`.
- **The bar never covers a sheet** (sheets are modal dialogs, in the top layer) and every page's last line scrolls
  clear of it (About, Coach, Library, Program, Progress, a profile, Settings, Nutrition above the dock).
- **The bar is there at first paint** on every page, including the three that fetch `workout-storage.js`.
- **Installed layout (forced):** header 0 px, the title or back link leads, nothing overlaps. No `viewport-fit=cover`,
  so the phone's status bar stays above the page.
- **`tools/test-home-previews.cjs`** edit: sound; it now asserts Home links to Settings and Settings to About.
- **Service worker list and stamp:** the three Settings files are in; `verify-project.cjs` passes.
- **Brief's deliverables:** unit tests for the back target and the bar's rule are there (6 new tests);
  `ux-structure.cjs` exists and passes; the named checks were updated. Home's order is title, week strip, Workout,
  coach row, Nutrition today, Last workout, then the backup line when due.

## Decisions worth the owner's attention

1. **About and the AI Coach go back to their opener, not always Home** (the builder's ruling; the brief said Home).
   I agree: a back link that skips the screen you came from is not a way back. It should hold for every opener (S4).
2. **A profile opened in a workout goes back to plain `workout.html`.** I agree for a workout in progress: any
   `?exercise=` would add the exercise again. I disagree for a finished workout's summary, where plain `workout.html`
   is a new workout (M2); there the summary's own address is the right target.
3. **A profile always says "‹ Library" unless it came from a workout.** That is the brief. After M2, a profile opened
   from Progress goes back to the workout it was opened from, which is what a person expects.
4. **The bar on Home.** Home already shows the workout in progress at the top. Bar, card and ring are three ways to
   do one thing on one screen (S8). Keep it everywhere as the brief says, or leave it off Home?
5. **Nutrition on the smallest phone.** At 320 x 568 the tab bar, Add food and the workout bar together take 202 px,
   36% of the screen. Nothing is covered and it all works. If that is too much, the ring on "+" alone could stand for
   the workout on Nutrition.
6. **Settings rows that leave Settings.** Nutrition targets, the two goals and Photos open a tab page, where there is
   no way back to Settings except Home, then the gear. That is this step's scope (entry points only). A later step
   could let Settings hold those forms itself, as the phone's Settings does.
7. **"Back as you left it" needs iOS 26.2 or later** (the Navigation API). Older iPhones get the page opened anew.
8. **The installed-app layout was not seen on a phone** by the builder or by me. Check the space under the status bar
   (the first line starts 12 px from the top of the page) and that losing "History ↓" on profiles is acceptable.
9. **The shared browser-checks folder was edited in place** and is not versioned. On `main` the backup checks now fail
   until this merges; three more files were edited than the builder's notes list (S9).

## Fix check (2026-12-19, changed lines only)

**Verdict: ready.** Both Musts and all nine Shoulds are fixed, and C1, C2, C4 and C8 with them. Nothing the fixes
touch is broken. One new Could (N1). C3, C5, C6, C7 and C9 stay on the later list, as the builder says.

Checked by reading the changed lines, `node tools/verify-project.cjs` (PASS, stamp 4128fb900e), and my own probes on
port 8415 (this branch) beside `main` 8002f23 on 8416, at 320 x 568, 375 x 812 and 1280 x 800, each back-link case run
twice: with the Navigation API and with it removed. Test data only; both servers stopped afterwards.

| Finding | State | What was seen |
| --- | --- | --- |
| M1 Library filter lost | Fixed | Chest picked, scrolled to 500, a card, "‹ Library": back on `library.html#any-muscle-group:chest` at 500. Same after two in-page jumps and after a reload (with the API). |
| M2 summary opens a new workout | Fixed | Back to `workout.html?summary=<id>`, the summary showing; `?exercise=` still dropped. |
| S1 Nutrition targets | Fixed | `?targets=1` opens "Set your targets"; closing it puts focus on the page's own button. |
| S2 Water and Step goal | Fixed | `?water=goal` / `?steps=goal` open the sheet with the goal field focused and in view. |
| S3 Photos | Fixed | Lands on the Photos card, heading focused, no outline drawn, the # gone from the address. |
| S4 openers | Fixed | About from the Library says "‹ Library"; the Coach from About says "‹ About" and returns to About as left. |
| S5 full-width back link | Fixed | 85 px wide on About, 81 px on the Coach (was 347). |
| S6 Settings after a restore | Fixed | kg pressed and the coach's two choices drawn after `workout-data-changed`. (My first probe used the wrong unit key; the finding stood on the code and on the Coach row, and is now measured with `workout-optimizer:weight-unit`.) |
| S7 Home's Download button | Fixed | Read in the code; `s-backup-reminder.cjs` has the "Download again" case and passes here (22 checks). |
| S8 the bar on Home | Fixed | See below. |
| S9 the checks | Fixed | `ux-structure.cjs` now taps a real filter, covers the summary, the openers and 430 px: 225 checks pass here. `s-backup.cjs` passes too (48 checks, with Units and Coach redrawn after a restore). The notes list all twelve edited files. |
| C1 arrow on the button | Fixed | "Add to current workout", no arrow, no `aria-label` needed, 44 px. |
| C2 the bar's name | Fixed | "Workout in progress, Push A, 23 min, Resume". |
| C4 gear pressed state | Fixed | `home.css:8-9`: hover only where there is hover, and an `:active` state. |
| C8 test-history | Fixed | `tools/test-history.cjs:127` asserts the records are `window.workoutRecords`. |

### The four things asked about

**M1's `history.back()` fallback (no Navigation API): it cannot leave the app or reach a wrong page.** It goes back one
step only when all four hold: the page was loaded by a link (`navigate`, not a reload or a Back), the tab has a page
before it, no in-page jump was made since, and the referrer is the link's own page, compared by origin, path and query.
A referrer from another site, another folder on the same site, a typed address or a new tab all fail the last test and
get an ordinary link. The only way the referrer and the page before could differ is a page that replaces itself on the
way (`location.replace`); the app has two, and neither leads to a page with a back link (`nutrition.js:51` to Progress,
`workout.js:2519` to Home). No profile, About, Coach or Settings script adds a history entry of its own. Measured with
the API removed: the filter and scroll come back in the plain case; after a jump or a reload the Library opens anew,
unfiltered, which is the limit the builder states. With the API, in-page jumps are passed over and it works in every
case tried, including a profile brought back by Back from the logger.

**M2, odd ids and a summary that is gone.** An id of `w 1&x=y#z?é/+%` went through the app's own links and came back
to the same summary, with and without the API. A summary deleted meanwhile: the link still names it; opened fresh, the
logger says "That workout summary isn't saved in this browser" with a Start workout button, and no draft is made. One
nit, not worth a change: `from.split('?')[1]` would cut an id at a raw `?`, which only a hand-typed address can hold
(the app encodes it).

**S8, Home's bar.** At 320 x 568 and 375 x 812, short and two-line workout names: the bar is hidden from before the
first paint while any of the card's Resume is above the tab bar (one state recorded, at 47 to 58 ms, first paint at 64
to 80 ms: no flash), shows once the button has left the top of the screen (at 320, scrolled to 540), and hides again
on the way back up. The ring and "Resume workout" on "+" stay throughout. Back from another page out of the
back/forward cache: hidden at the top, right when returned scrolled, and right when the workout ended or started
meanwhile (ring and name follow). A reload while scrolled: right. Desktop: hidden with the button in view. The Library
still shows its bar before first paint.

**S1 to S3: entry points only.** The diff adds no storage call. Measured: every localStorage key and the whole
nutrition export are identical before and after opening `?water=1`, `?steps=1`, `?add=1`, `?water=goal`, `?steps=goal`
and `?targets=1`. `?water=1`, `?steps=1` and `?add=1` behave exactly as on `main`: same sheet, same focus (its Done
button), same scroll, address cleaned to `nutrition.html`. Unknown values (`?water=2`, `?targets=goal`) do nothing.
Progress, Body without the # does not jump; the # on another view does nothing until Body is shown.

### New, Could

- **N1. About or the Coach opened from a searched Library goes back to the Library without the search.**
  `app-navigation.js:51` uses the opener's file name only, so from `library.html?q=press` the link is `library.html`,
  which is not the page before, and it opens anew. Muscle filters survive (they are after the #). A profile keeps the
  whole address; the same would do here: `href: from`. Small: the About link is at the foot of the Library.

### Still not seen
A real iPhone: the installed layout, VoiceOver, and the fallback on iOS before 26.2 (tested here by removing the API
from Chrome).
