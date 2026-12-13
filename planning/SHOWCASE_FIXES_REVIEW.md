# Track D1 (showcase fixes and polish): review 1, the visible changes

Reviewer 1 of 2, written 2026-12-13 against the uncommitted worktree `C:\Claude\.worktrees\showcase-fixes` (base `c262570`). Focus: motion, tab bar, pressed states, program chips, offline page, chart draw-in, README. No app file was edited; this file is the only thing written to the project.

## Verdict

The work is sound and safe to merge. Nothing here breaks a screen, and every motion is off under reduced motion. **No Must in D1's own code; one Must in the README, to do at merge.**

**Does the motion pass lift "User Interface" to Mastered? Not by itself.** What D1 built in is real and quick: sheets, the menu and the start sheet rise in (200 ms), toasts rise, every `.button`, tab and tag presses in, charts draw in, the selected tab gets a filled icon. But the half of the showcase review's suggestion that a judge notices most ("bars and goal circles fill when the numbers land") is only offered as classes, and in this worktree nothing uses them. Mastered needs the four items under "What is still missing for Mastered" checked at merge.

## How this was tested

- Served on port 8315 from a scratch copy of `tools/serve.cjs`; headless Edge through `cdp.cjs` at 375 x 812 and 320 x 568 with touch emulation, device scale 2 and 3. Scripts `r1` to `r7` and about 70 screenshots are in `C:\Users\alber\AppData\Local\Temp\claude\228ea1fcc1fcb7ea\cf83df4a-635d-45f0-87be-4ad925d334d8\scratchpad\review-d1a\` (screenshots in its `shots` folder).
- Motion was measured frame by frame (computed `opacity`, `translate`, `scale` each frame) and frozen mid-way for screenshots. Pressed states used real pointer presses.
- `node tools/verify-project.cjs`: PASS (19 PASS lines). `d1-showcase.cjs`: all 28 steps pass.
- `s-a11y.cjs` **does not complete in this worktree**. It stops at the new 16 px rule on fields other tracks own (`#exercise-search` 14 px, D2's `workout.css:94`; Progress's "Show" select 14 px, P's `history-page.css:87`), and with those let through, "Next week turning off keeps focus on the week buttons" fails (focus on BODY) and a later step throws. `history-page.js` is identical to `main`, so D1's diff is not the cause; I ran on Sunday 2026-12-13, four days after the build, and did not establish whether the date matters. D1's appended block at the end of the script therefore never ran here. Run it after merge.
- Not verifiable headless: anything Safari-only (see "Decisions worth the owner's attention").

## What holds up (measured)

- **Sheets, menu, start sheet.** In: opacity 0 to 1 and 24 px (menu 8 px) over 200 ms, 93 % done by 76 ms, so it feels quick. Out in Edge: 140 ms, the content stays in the sheet while it leaves, the page under it is tappable at once, focus returns to "+" after Cancel.
- **Reduced motion.** With `prefers-reduced-motion: reduce`, `document.getAnimations()` is empty after opening and closing each dialog, the toast, a press and a chart; page fades are off. Fully off.
- **Pressed state.** `scale: .97` lands in 100 ms. The box of every other element on the page is unchanged while a button is pressed (no layout shift, no sideways scroll), and text stays sharp at device scale 3. No `.button` sits inside a sideways scroller on Home, Nutrition, Program, Library, Progress or the logger, and the chart and the turntable are not `.button`, so no drag or scroll control is affected.
- **Line icons against filled icons.** Same 256 grid, same outer bounds to the pixel for four of five (books differ by 6 units on two sides), one 16-unit stroke. At device scale 3 they read as one family, and the filled tab is clearly the selected one even with icons only at 320 px.
- **Labels at larger text.** No label runs past its tab at 100, 110, 115, 125, 150 or 200 % at 320, 360, 375, 390 or 430 px. Labels drop to icons only at 110 % on 360 and 375, at 115 % on 390, at 150 % on 430.
- **Chips.** Unpicked: `#a4a7ac` on `#1f2022`, 6.76:1. Picked: teal on tint, 7.57:1, with a border at 4.0 to 4.2:1 against what is around it, so the picked state does not rest on hue alone. Review item 12 is fixed.
- **Offline page.** One h1, all five tabs and "+", Library marked, no sideways scroll at 320, text 7.7:1.
- **Chart draw-in.** Bars grow from the axis with a 16 ms stagger (12 bars finish in 776 ms); the line wipes in from the left and the dots follow. A profile's chart and Body's weight line do not animate again on a range switch, a unit change or a resize.
- **README facts checked against code and correct:** 7,713 foods, 211 exercises, 15 presets plus 2 custom kinds (the "17 splits"), port 8000 and `no-cache`, the three progression rules and their order, stall at 3 flat sessions, back-off share 0.1, breaks at 14 / 21 / 42 days, smoothing 0.1 with `1 - 0.9^n`, 28 days / 8 weigh-ins / 2 in 7 days, Mifflin-St Jeor and Katch-McArdle, the 35 % protein cap, the fat floor, the check digit, the 1.5 s second read, the two storage modules, the workflow file. No pitch content: no market, no evidence, no problem statement.

## Must

**M1. The README describes the middle of this run and links to a file that is not in the repository.** `README.md:14`: "This run adds a Progress tab ... (being built in parallel; see `planning/RUN_2026-12-09_BRIEF.md`)". That file is untracked in the main checkout and absent from this worktree. Failure: a judge opens the GitHub page, reads a note about work in progress and clicks a dead link. Fix at merge: say what shipped ("Progress has Body, Workout and Nutrition; a figure shades each muscle by the work it got") and drop the link. In the same edit, retake `docs/readme/home.webp`: it shows Home before track H trims it.

## Should

**S1. On an iPhone, sheets and menus rise in but close at once.** `styles.css:629` gates the way out on `overlay`, which Safari does not have. The gate itself is right: without it a closing dialog would drop out of the top layer and jump, so it degrades cleanly. But the showcase device is an iPhone, so P4's "leave the same way" is not what a judge sees. Ruling: accept for this release. A Safari-safe exit needs a class added before `close()` and a 140 ms wait in each page's close path (`nutrition.js`, `start-flow.js`), which is other tracks' code. `planning/DESIGN_SYSTEM.md:33` already says so.

**S2. The pressed state may not show on an iPhone at all.** `styles.css:646`. Safari on iOS has long ignored `:active` on a tap unless the page has a touch listener, and no file in the app has one (0 matches for `touchstart`). I could not test this. Fix: one line in `app-navigation.js`, `document.addEventListener('touchstart', () => {}, { passive: true })`, and add "does a button press in?" to the phone checks.

**S3. A profile's chart draws in where nobody sees it.** `chart.js:42` adds the class when the chart is rendered. On `barbell-back-squat.html` the chart sits 1,548 px down an 812 px screen and has finished in 776 ms, long before anyone scrolls to it (Home's was at 1,867 px). Only Body's line was in view. Fix: in `enter()`, add `.wo-chart-enter` from an `IntersectionObserver` the first time the chart is on screen, still once per container.

**S4. Home's chart animates again on every period, metric and resize.** `home.js:281` makes a new `plot` element for each render, so `drawn` never matches; I saw `wo-chart-enter` after "Month", after "Sets" and after a resize to 320. `chart.css:46` says a redraw does not animate. H deletes this chart and P rebuilds it from the same code, so the behaviour will move to Progress. Fix at merge: P keeps one plot element, or passes `animate: false` on a redraw.

**S5. The line's wipe leaves a clip on the trend for good.** `chart.css:56` uses `both`, and after the animation the group still computes `clip-path: inset(-12px calc(0% - 12px) -12px -12px)`. It is harmless in Edge. If Safari places that box differently on an SVG group, the weight trend would be cut or hidden on the phone, permanently. Fix: `backwards` instead of `both` on `.wo-line-paths`, so the clip exists only while it animates.

**S6. Forced colours: the selected tab and the picked chip look like the rest, and D1's rule brings back the label overlap.** `styles.css:251` to `258`. In forced colours the masked icons vanish (background forced to the bar's own colour), every tab is the same yellow with no outline, and "3× a week" looks like its unpicked neighbours. At 375 px with text at 200 % the labels return at 18 px and are cut mid-word into one run ("HomeNutritiProgrePrograr", `shots/tabs-forced-375-200.png`), which is review item 6 again. Fix: in forced colours give `.app-icon` `forced-color-adjust: none; background: CanvasText`, so the line and filled icons survive and both label rules can go; add a 2 px `Highlight` border to `.app-tab[aria-current]` and to `[aria-pressed="true"]`.

**S7. Program setup changes step with no motion.** `program-setup.js:117` replaces the whole page for each of the four steps; `getAnimations()` is empty after every Continue. These are D1's own files and P8 names "sections switching". Fix: add `.swap-in` to the new step's first section when the step changes (not on a re-render inside a step).

**S8. The offline page tells you to reload, and an installed iPhone app has no reload.** `offline.html:30`. Fix: a second button, `<a class="button" href="">Try again</a>`; an empty `href` reloads the same address with no script, so the policy line is untouched.

**S9. README, three inaccuracies a technical judge would catch.** (a) `README.md:5` "no dependencies", while line 76 credits the bundled ZXing reader: say "no build step and nothing to install". (b) `README.md:27` "about 500 unit tests in 20 suites": today it is 472 in 17 suites plus the structure and offline checks; restate after merge. (c) `README.md:72` "never added in as half sets" will sit beside this run's stimulus figure, which weights helper work at 0.25: say that counts are whole sets and only the shading weights helper work.

## Could

- **C1.** A press held in the outer 1.5 % of a button loses the click with a mouse: the button shrinks from under the pointer and the click goes to the parent. Measured: "Skip for now" (343 px) loses it 2.5 px inside the left edge; 44 px tall buttons lose it 0.5 px inside the bottom edge. The primary button on `main` does the same at 2 %. A finger rarely lands there. Leave it.
- **C2.** Under reduced motion a non-primary button gives no pressed feedback at all, while `styles.css:180` and `278` still scale the primary and "+". Add a colour change on `:active` outside the motion block for all of them.
- **C3.** Calendar days (`styles.css:533`) and the split rows in program setup have no pressed state; P6 says every button.
- **C4.** `program.css:16`: on a touch screen `:hover` sticks to the last chip tapped, so a chip you just unpicked stays bright white. Wrap it in `@media (hover: hover)`.
- **C5.** The whole sheet fades as it rises, so page text shows through it for about 80 ms (`shots/start-sheet-in-60ms-375.png`). Shortening only the opacity to 100 ms would end that sooner.
- **C6.** The line fork-and-knife reads as "ψ4" at 22 px. It matches the family; a closed blade would read better.
- **C7.** `chart.css:56` hard-codes 700 ms; use `--motion-fill`. `planning/DESIGN_SYSTEM.md:17` says labels go "at 125 % or more"; at 375 px it is 110 %.
- **C8.** README: pictures are 390 x 844 at scale 1 and look soft; retake at scale 2. "Algorithms worth telling" reads oddly; "How the main rules work" is plainer. The diagram is `flowchart LR` with six pages in a row and will be small on a phone; I could not render it here.

## What is still missing for Mastered (check at merge)

1. **Bars and goal circles fill.** Tapping "+16 oz" twice: the water circle jumped 25 to 50 with no transition, because `nutrition.js` on `main` builds a new circle each time, so `styles.css:651` never sees the same element. `.fill-on-land` and `.just-changed` are used nowhere in this worktree. Track N's worktree does use the classes; confirm the circle and the calorie and macro bars move after merge.
2. **One motion language.** Tracks H, P, D3 and D2 each wrote their own keyframes and none uses the `--motion-*` tokens (0 uses in `home.css`, `history-page.css`, `progress-body.css`, `about.css`). Durations and curves will differ from screen to screen unless the final reviewer moves them onto the tokens.
3. **S3 and S7 above**: the chart nobody sees draw, and program setup's still steps.
4. **The phone**: S1, S2 and S5 are the difference between "animated in Edge" and "animated on the device a judge holds".

With 1 to 3 done and S2 confirmed on the phone, the Mastered sentence is true across the app.

## Decisions (ruled)

- **Hand-drawn line icons: keep.** They match the filled set in grid, bounds and weight. If more line icons are ever needed, ship Phosphor's own Regular set (same licence) rather than drawing more.
- **Labels drop to icons at 110 % on a 375 px phone: accept.** Icons only is the right fallback and each tab keeps its name for a screen reader.
- **`scale: .97` on every `.button`: accept.** No layout shift, no blur, no drag control touched.
- **600 ms fills and a staggered chart, outside P8's 150 to 300 ms: accept.** P3's fills are a different kind of motion and the curve does most of its travel early.
- **Draw in once per container: keep the rule, change the trigger** to first time on screen (S3).
- **No exit animation in Safari for this release: accept** (S1).
- **README carries no pitch: confirmed.** The audience sentence in its first paragraph is what review item 5 asked for.

## Decisions worth the owner's attention

1. **Your iPhone will not show everything Edge shows.** Sheets close at once (S1, by design), and the pressed state (S2) and the weight line's wipe (S5) are unconfirmed in Safari. Ten seconds each on the phone: tap "+" and Cancel, press and hold any grey button, open Body and watch the weight line.
2. **Whether to spend the effort on a closing animation for iPhone** (S1). It touches every page's close code. I ruled no for this release.
3. **The README is the first thing a judge reads and it is not final** (M1, S9): one sentence about unfinished work with a dead link, a Home picture from before this run, and "no dependencies". All three are five-minute edits after merge.
4. **Mastered depends on the merge, not on this track.** D1 supplied the tokens and classes; whether bars and circles move, and whether the tracks' separate animations are brought onto one set of timings, is decided when the lead merges (list above).
5. **`s-a11y.cjs` could not finish in this worktree** for reasons outside D1's files. It needs one clean run after merge before anything is published.
