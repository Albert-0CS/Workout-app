Polish and accessibility review, 2026-12-03, by the Fable reviewer

# Stage 5 polish: independent review of branch `stage5-polish`

Reviewed: `main...stage5-polish` (`b6d18a0`, `1357804`, `95d3629`, `642441b`) in `C:\Claude\.worktrees\stage5-polish`, against `main` at `e8598db`. I read the whole diff, dumped the accessibility tree of every screen and state on both sides, ran the existing checks, and put each old behaviour back in a scratch copy to see what `s-a11y.cjs` notices. Nothing in either checkout, the vault or `.tools` was changed; every script, server and screenshot of mine ran from `%TEMP%\rev5-work`. The server on port 8000 was left running; my four scratch servers are stopped.

**In short:** the accessibility fixes do what the log says, and the tree differs from `main` only where it was meant to. Two things should be fixed before the merge: the logger no longer brings the set form into view at the start of a program day when the first card has a question or the coach's line, and the two retired pages now contradict themselves. `s-a11y.cjs` is a useful guard but misses 11 of the 32 regressions I tried. Housekeeping is safe. The 89 is argued honestly.

## Must fix before merge

### M1. The start of a program day lost the "set form in view" scroll (and focus now lands on the coach's opt-out)

`workout.js:2009` now calls `focusCard(draft.active)` where `main` called `focusForm()`. `focusCard` (`workout.js:451` to 459) focuses the first `.exercise-question button` and only scrolls the question "nearest", so the page stays at the top. `.exercise-question` is also the class of the coach's line (`coachBlock`, `workout.js:426`), so on a coach day with no question the starting focus is the button "Use the rule's target instead".

Scenario I ran (Home, Start workout, touch emulation, measured 1.3 s after the tap; numbers are top and bottom in px, the tab bar starts at 597 on the 667 screen and 774 on the 844 screen):

| Screen | Card | `main` | Branch |
| --- | --- | --- | --- |
| 390 x 844 | typo question | scrollY 363, question 93 to 210, Log set 714 to 766: both in view | scrollY 0, question 456 to 573, Log set 1077 to 1129: about 300 px below the tab bar |
| 390 x 844 | coach's line | scrollY 370, line 86 to 209, Log set 714 to 766: both in view | scrollY 0, Log set 1084 to 1136: below the screen; focus on "Use the rule's target instead" |
| 375 x 667 | typo question | scrollY 561, question at -105 to 12: hidden above the top, form in view | scrollY 0, question 456 to 573, weight field at 744: nothing of the form in view |
| any | no question, no coach line | unchanged | identical (byte-identical screenshots) |

So on a phone the size of a current iPhone, every program day whose first card carries a question or the coach's line now needs a scroll before the first set can be logged, where `main` showed the question and the whole form. That is a step added for everyone, not only for keyboard and screen-reader users. (The branch does fix a real fault of `main` on a small phone: there the question was scrolled off the top and never seen.)

The fix, which I ran from a scratch overlay (`rev5-fix-start.cjs`): keep `main`'s positioning, then move focus, then make sure whatever sits above the form is on screen.

```js
if (!draft.active) heading.focus();
else {
  focusForm();   // the screen as on main: the form through Log set, least scroll
  const card = $('#exercise-stack').children[draft.exercises.findIndex(exercise => exercise.exerciseId === draft.active)];
  const above = card?.querySelector('.exercise-question');   // a question or the coach's line
  card?.querySelector('.exercise-question:not(.exercise-coach) button')?.focus({ preventScroll: true });
  if (above && above.getBoundingClientRect().top < 0) above.scrollIntoView({ block: 'start' });
}
```

Measured with that change: 390 x 844 is the same view as `main` (question 93 to 210, Log set 714 to 766) with focus on "Yes, it's right"; 375 x 667 has the question at the top (0 to 117), the weight field at 288 and Log set at 642 to 694, a short scroll instead of a hidden question; a coach-only card keeps focus on "Log set 1 of 3" with the coach's line on screen; a plain card is unchanged; `s-a11y.cjs` still passes 116 of 116. Add `aria-describedby` from the coach's button to its sentence, as the answers now have, so the button explains itself when focus does reach it after an answer.

### M2. The retired pages now say two opposite things

`assisted-dip.html:36` and `assisted-pull-up.html:36` add "This exercise is no longer in the library. Workouts you logged with it stay saved." Line 87 of both pages still says "No workouts recorded for this exercise." These two pages do not load `history.js`, so that sentence is fixed text.

Scenario I ran: a saved workout with two sets of Assisted Dip and one of Assisted Pull-Up. The History page lists it and its summary shows the sets, so the banner is true. `assisted-dip.html` then shows the banner and, under Exercise history, "No workouts recorded for this exercise."

Fix: on both pages replace line 87 with a true sentence, for example `<p>Workouts you logged with this exercise are in <a href="history.html">All workouts</a>.</p>`. The header's "History" jump link can stay.

## To do at merge time (not defects of the branch)

- **Four files are changed on both sides now.** The main checkout has uncommitted edits to `service-worker.js`, `AGENTS.md`, `CLAUDE.md` and `planning/PROGRESSION_HANDOFF.md` (seen in `git status` at the end of this review; I did not touch them). The stamp line will conflict. After merging run `node tools/stamp-offline.cjs`, then `node tools/verify-project.cjs`. On the branch alone the stamp `930a3f6adf` is current (the verifier passes).
- **Three vault links break when `handoff/` moves in the main checkout.** `Workout app/Workout App Reference/5 Technical/handoff/PROJECT_CONTEXT.md.md`, `.../START_HERE.md.md` and `6 Quality/Handoff/handoff/VALIDATION.md.md` each have a "Live file" link to `[[Workout app/handoff/...]]`. Point them at `Workout app/archive/handoff/...` and run `node C:\Claude\.tools\check-vault.cjs` (0 broken today).
- `CLAUDE.md:11` still says 4,770 local references; the verifier now reports 4,752 (the archived preview's 18 are gone).
- The Work Log and Roadmap Run Status in the vault do not mention this branch yet.

## Optional, most useful first

1. **`s-a11y.cjs` misses 11 of 32 regressions** (details under "Does the check guard this"). The cheapest additions: visit the deleted screen, an empty History and a retired page; use two sets in the editor; assert the refused-weight words; tighten the warm-up regex.
2. **The four arrow links grew by 5.8 px.** `.history-link` is `display: inline-flex` with `gap: 8px` (`styles.css:89`), so moving the arrow into a span (`workout.html:42`, 215, 228; `history.js:10`; `history-page.js:255`) turned a 4 px space into an 8 px gap: "← Home" is 55.2 px wide against 49.4 on `main`, "All workouts →" 91.7 against 85.9, "Log this exercise →" 119.5 against 113.8. Home's own arrow links and "View exercise guide →" on the same screen keep the old spacing. Zero-pixel alternative, the same one the guide link already uses: leave the arrow in the text and set `aria-label` to the words without it (`setLog` then sets both).
3. **The summary's 44 px links overlap the tag row above by 3 px** (`workout.css:186`). Link box 510 to 558, tags end at 513; a tap in that band opens the exercise, not the tag (checked with `elementFromPoint`). No layout shift: the `h3` and the row heights are identical to `main` at 320 and 375 px, also for names that wrap to two lines. `padding-block: 8px 13px; margin-block: -8px -13px` clears the tags; what lies below is text.
4. **Editor names: put the field first.** "Barbell Back Squat set 1 Weight" is heard in full on four controls per set before the one word that differs, and a voice-control user says the visible label, which a name should start with. Build them as "Weight, Barbell Back Squat set 1" (`workout-edit.js:75` and the four `which()` calls: visible text first, hidden text after). The check's regex still matches.
5. **Editor error marks can go stale** (`workout-edit.js:190`). The mark is cleared only by an `input` event on that field. Scenario I ran: set 2's weight is refused, then set 1's reps are emptied and Save is tapped. The message is now "Enter whole reps of 1 or more for Barbell Back Squat, set 1.", and set 2's weight is still `aria-invalid` and described by that sentence. Clear every mark at the start of each save. A visible cue would help sighted users too: `.edit-set input[aria-invalid="true"] { border-color: var(--error); }`, as the Food tab does (the message sits at the bottom of the form while focus jumps up to the field).
6. **The picker's count is written on every keystroke** (`workout.js:1631`). Typing c, u, r, l, s at 120 ms each wrote "195 exercises", "24 exercises", "24 exercises", "24 exercises", "24 exercises". A polite region queues behind the key echo, so this may be heard as a stutter. Clear the line on input and write it 400 to 500 ms after the last key (the check then needs a longer wait). Decide after the VoiceOver run.
7. **The coach message's 80 ms timer** (`program-setup.js:195` to 207). It works in the tree (empty at 2 ms, text at 82 ms) but nothing proves 80 ms is long enough for VoiceOver to register a region that was only just inserted. Sturdier: do not replace the section. Its only moving parts are two radios, the Export button, the hint and the status line; update those in place, or keep one status line outside the redrawn section and write to it the way `announce()` does. That also removes the focus restore and a small flicker: when a message replaces another, the section is 20 px shorter for 80 ms (510, then 530).
8. **The summary chevron** (`workout.css:188`). `content: ' ›' / ''` is honoured from Safari 17.4. iOS 16 and 17.0 to 17.3 drop that line and use the fallback, so the chevron stays in the link's name there, exactly as on `main` (no worse). Since `workout.js` builds that link anyway, an `aria-hidden` span would cover every version. Sources: [caniuse](https://caniuse.com/mdn-css_properties_content_alt_text), [tempertemper](https://www.tempertemper.net/blog/alt-text-for-css-generated-content).
9. **A tapped second hotspot leaves the named one unpressed.** Tapping the hidden Quads area opens the tooltip with `aria-pressed="true"` on the hidden button and `"false"` on the named one. In `showMuscle` (`anatomy.js`), also set the state on the first button of the same muscle and role in that figure.
10. **Enter in a note** now parks focus on a wrapper with no role and no ring (`workout.css:328`), and Tab from there goes back into the note (on `main` Tab went on to Finish exercise, because browsers remember where focus was). Give the wrapper `role="group"` and `aria-labelledby` its label. Whether VoiceOver's cursor follows is for the iPhone.
11. **The archived preview half works.** `archive/anatomy-rotation-preview.html` opens with all 9 pictures and 8 frames, but requests `archive/chart.css` (404) and its "Log this exercise" link points at `archive/workout.html`. It is an archive, so either leave it or soften "so it still opens" in `AGENTS.md` and the log.
12. **Docs.** `AGENTS.md:91` to 95: the new Accessibility heading now swallows the brand-link paragraph that followed Graphs. "`s-a11y.cjs` checks all of this for each screen and state" overstates it. "Saved workouts ... may point at them" is not quite so: a summary shows a retired exercise's name with no link, so the ways in are a bookmark, the browser's history and the phone's saved copy (still a good reason to keep the pages).
13. **Older than this branch, seen on the way:** "Fix it now" is named "Fix the mistyped workout now" (`workout.js:441`), so its name does not contain its visible words.

## Each claimed fix, checked

Tree diffs are between `main` (a clean export, port 8772) and the branch (port 8771), 375 x 800, same seeded data.

| Claim | Result |
| --- | --- |
| Focus starts on the question, answers described by it | True: focus on "Yes, it's right", both answers carry the question as their description. See M1 for the cost. |
| Guide links unique | True: "View exercise guide for Barbell Back Squat", "... for Flat Bench Press". Names start with the visible words. |
| Arrows not read | True for "Home", "All workouts", "Log this exercise", "Start a workout" and the summary's "Barbell Back Squat". No arrow is left in any link or button name in 32 dumps. Side effect: optional 2. |
| Note keeps focus after Enter | True in both the logger and the editor (focus on the wrapper, not the page; the editor stays open). See optional 10. |
| Picker count, focus back on close | True: `status` inside the dialog; after Escape, and after a tap-open with no focus then Close, focus is on "+ Add exercise" and the page has not moved (scrollY 1404, as on `main`). Choosing an exercise still ends on the set form. |
| Refused weight spoken | True: "Enter a weight of 0 or greater." reaches the status line 80 ms later. Chrome also exposes its own bubble as an assertive alert with the same words, so there it is said twice. See rulings. |
| 44 px summary links | True (48 px tall), no layout shift. See optional 3. |
| Editor per-set names, `aria-invalid` | True: "Barbell Back Squat set 1 Weight", "... Reps", group "... Reps left in the tank", checkbox "... Warm-up set"; a refused field is `invalid` and described by the message, cleared on typing. The error text is 5.07:1 on the page. Copying the editor's text now includes the hidden words. See optional 4 and 5. |
| A two-sided muscle named once | True on every figure of the squat page. Across all 213 pages with figures: 225 pairs of same-muscle, same-role hotspots in movement figures, none with a different label or description, so nothing distinct is hidden. The hidden area still opens the tooltip by tap. |
| Chart and period buttons keep focus | True: after Enter on a bar focus is on the chart (`main`: the page); after a unit change it stays on the period button. |
| Coach message spoken | Structurally true (empty, then text 80 ms later; focus stays on the switch). Unproven without VoiceOver. |
| Rest timer silent, one "Rest over." | True: one "Set logged..." in 3.3 s of rest, the timer is a named group and not a live region, "Rest over." once. This code is unchanged from `main`; the check now guards it. |

No file the brief said not to touch is in the diff. LF only in all 26 changed files, `git diff --check` clean, no `innerHTML` added (new text goes through `textContent`, `replaceChildren` and attributes).

## Rulings

**Focus on the question at the start of a program day: keep it, with the M1 fix.** A question changes the targets on the card, it sits before the form in reading order, and on `main` a screen reader skipped it and a small phone hid it. The cost to a keyboard user is two more Tab presses on days that have a question. But focus must not decide what a thumb sees: the form stays in view as on `main` whenever it fits, and the question goes to the top when it does not. The coach's line is information with an undo, not a question, so it does not take starting focus.

**Field outlines (`--border-strong` #4c5054): fix, as its own small change after the Food tab work in the main checkout is committed, not in this branch.** Computed: 2.29:1 on the page (#121314), 2.16:1 on a card (#18191b), 2.01:1 on a raised surface (#1f2022). The note quotes only the first; most fields sit on cards. Do not raise the shared token: it also draws cards, chips, the picker, the set cards and the retired banner, which need no 3:1 and would all get heavier. Add `--field-border: #696d72` to `styles.css` (3.57:1 page, 3.38:1 card, 3.13:1 raised; #666a6f falls to 2.99 on raised) and use it for text fields, number fields, selects and textareas only: `workout.css` 38, 102, 252, 261, 278, 331; `program.css` 46; `library.css` 23; `history-page.css` 87; `home.css` 114, 138; `nutrition.css` 131. One commit for all tabs, so the Food tab and the logger never differ. Nothing moves; outlines get one step lighter.

**A tag's role shown by colour only: leave.** The order is fixed (joint action, primary, secondary), a profile's figure and tooltips say Primary and Secondary in words, and screen readers get the role in the name. Amber #ffb34d and cyan #4dc7f5 differ in hue along the blue and yellow axis that red-green colour blindness keeps; they are nearly the same lightness (1.09:1), so only someone with no colour vision loses the cue. A mark on every tag of 211 cards is a design change for the owner's eyes, not polish. If one is wanted later, the least noisy is a different outline for secondary tags, at no width.

**Joint-action tags with no role in their name: leave.** "Hip Extension" and "Elbow Flexion" say what they are, they always come first, and every tag that is a muscle says so. Adding ", joint action" touches 213 pages, the library, the catalog data and the verifier for little gain. If it is ever done, do it in the generator.

**Error red on a raised surface: leave.** #f43f5e is 5.07:1 on the page, 4.79:1 on a card and 4.44:1 on a raised surface. It is text only in the editor's message (measured on the page, 5.07) and in the Food tab's field errors and danger buttons (on sheets that use the card surface, by reading `nutrition.css`). Rule to keep: no error text on `--surface-raised`. If that is ever needed, #f75572 gives 5.04:1 there.

**Refused weight said twice in Chrome: keep for now.** If the iPhone says it twice, delete the `announce(message)` line in `refuse` (`workout.js:1769`); if once, it is right.

**`aria-hidden` with `tabIndex -1` on the second hotspot: sound.** It is out of the Tab order, so no keyboard or switch user can land on a hidden control, and the same muscle with the same words is reachable through the first area in every frame where it shows. A VoiceOver user exploring by touch finds nothing on the second leg, which is the price of not hearing every muscle twice.

**The other details:** picker debounce after the VoiceOver run (optional 6); the 80 ms timer is acceptable, the in-place update is better (optional 7); the CSS chevron is acceptable, a span is better (optional 8); editor names reordered (optional 4).

## Does the check guard this

`s-a11y.cjs` passes 116 of 116 on the branch, on the branch files served over the main checkout's current uncommitted Home and Food tab (the merged state), and on my scratch fix for M1. On `main` (clean export and port 8000) it stops after 11 checks at the repeated "View exercise guide" names, as it should. It never audits Home or the Food tab; it only uses Home to seed data and tap Start (`[data-workout-panel] a.button-primary`), so their state cannot fail it. 81 of the 116 are five generic checks on 13 screens plus the live-region and unique-name lines; 35 are specific.

Mutation run: 32 old behaviours put back one at a time in a scratch overlay. 20 caught, 12 passed.

Caught: start focus (M01), answer descriptions (M02), guide names (M03), "← Home" (M04), summary "All workouts →" (M05), summary chevron (M06), logger note Enter (M07), picker count missing or not live (M08, M09), picker close focus (M10), summary link height (M12), editor weight and reps names (M13, M30), `aria-invalid` (M15), movement figure names (M19), chart focus (M20), period focus (M21), profile log link arrow (M22), a live rest timer (M25).

Missed:

| Mutant | Why | Add |
| --- | --- | --- |
| M11 refused weight not spoken | never tried | type "abc", Log set, expect the words in `#logger-status` |
| M14 reps-left legend without the set | the editor under test has one set, so "all different" is always true | edit a workout with two sets |
| M31 warm-up box without the set | the regex accepts any name containing "warm-up" | require `/ set \d/` on every field |
| M16 invalid mark never cleared | not checked | type in the field, expect the mark gone |
| M17 editor note Enter | only the logger's note is tried | the same check in the editor |
| M23 empty History's arrow | that state is never opened | open History with no workouts |
| M27 deleted screen's arrow | never opened | delete a workout, read the tree |
| M24 coach message with its region | invisible to a tree read 300 ms later | only VoiceOver can tell |
| M26 note wrapper not focusable | "not on the page" passes when focus never leaves the input; `s-logger-extras` passes too | expect focus to have left the input |
| M28, M29 picker fallbacks | "not on the page" cannot tell the opening button from the set title | expect `.footer-add` after the tap-open case |
| M32 retired banner link height | retired pages never opened; links inside a paragraph are exempt | open `assisted-dip.html` |
| M18 turntable `aria-hidden` | not a gap: `anatomy.js` hides the same button again on every profile | none |

Brittle parts: exact strings ("No, a typo", "Set logged", "Rest over.", "Coach on", "720", the dialog name "Add exercise"); the rest ending is set 2.2 s ahead with a 0.9 s page load and a 2.6 s wait, so a slow machine could miss it (it never did in my runs, including the mutation run at three browsers at a time); the library's `unique` pattern `[^,]+\s$` can never match a trimmed name, so that line checks nothing (the DOM check after it does the work).

## Check outputs

| Check | Against | Result |
| --- | --- | --- |
| `node tools/verify-project.cjs` | worktree | PASS: 211 profiles, 4,752 references, 29 + 18 + 11 + 58 + 7 + 30 + 21 + 26 tests |
| `node tools/test-offline.cjs` | worktree | PASS |
| `s-a11y` | branch; merged state; scratch M1 fix | 116 of 116 each |
| `s-a11y` | `main` export; port 8000 | fails after 11, as expected |
| `s-logger`, `s-logger2`, `s-logger-extras` (81), `s-edit`, `s-required`, `s-setup`, `s-coach` (70), `s-history`, `s-workout-redesign`, `s-stats`, `s-backup` | branch | all exit 0 |
| `s-home`, `s-nutrition` | branch | exit 1: "Home's weigh-in on Progress" and the weigh-in prompt. The same two failures, at the same check, on the clean export of `main`: the check scripts were updated today for work that is not committed yet |
| `s-home`, `s-nutrition` | merged state | exit 0 (151 and 632 ok lines) |
| `view-order.cjs` | branch, 211 profiles | 0 pages with a secondary before a primary |
| `movement-centres.cjs` | branch | 681 centres, 0 failing |
| `profile-sheets.cjs`, `PROFILES=all` | branch | 4,164 centres, 0 off their colour, 0 wrong clicks, 1 dull (the known side-view Erector spinae, A20) |
| Screenshots, `main` against branch, 375 and 320 px | library, Program page, setup, History, picker, plain logger start | byte-identical |
| | logger, summary, editor, profile | differ only at the arrow links (optional 2), the clock, and the start scroll (M1) |
| `node C:\Claude\.tools\check-vault.cjs` | vault | 0 broken links; the 6 banned hits are the known older notes |

The check scripts were run from copies in the temp folder, so their screenshots and browser profiles did not land in `.tools`.

## Housekeeping

- **Nothing references the archived files.** Searched every page, script, style, JSON, the service worker's `shellFiles` and its rules, `thumbs/offline-images.json`, the verifier, `make-images.cjs`, `stamp-offline.cjs`, the catalog builder and the manifest for `exercise.js`, `anatomy-rotation-preview`, `home-workout-art` and `handoff/`: the only hits are the two docs and the verifier's guard. `make-images.cjs` will not bring `home-workout-art.webp` back to the root: it remakes a picture only when a served file names it or its copy is already at the root (the PNG master is still in the main checkout, git-ignored).
- **Old addresses:** `exercise.js`, `anatomy-rotation-preview.html`, `home-workout-art.webp` and `handoff/START_HERE.md` now answer 404 and nothing in the app requests them. The saved-link shapes (`workout.html?exercise=`, `?summary=`, `?day=`, `library.html?tag=`, `<id>.html`) are untouched. A phone that once opened the preview keeps its saved copy until it is pushed out.
- **Instructions:** `CLAUDE.md` no longer sends a reader to the old snapshot first and says where it is; `WORKOUT_LIBRARY_HANDOFF.md` never referred to `handoff/`.
- **Retired pages:** the banner sits above the tags, 343 px wide at 375, its link 44 px tall, no overflow at 320 or 375, clear of the tags below. `workout.html?exercise=assisted-dip` still answers that Assisted Dip isn't in the exercise library, so it wasn't added, and starts nothing; the catalog lists neither page. Through the real service worker with the server shut down: a retired page opened once before opens offline with its banner, figure and 9 of 9 pictures; one never opened gets "This page needs a connection", like any profile. `.profile-retired` matches only these two pages. A phone still on the old saved `styles.css` shows the banner as a plain paragraph until the new set installs.
- **The stray edit:** `git -C "C:\Claude\Workout app" diff -- workout.html` is empty, the file hashes to HEAD's blob `87279fe` and is byte-for-byte the `main` export (13,838 bytes, no CR). It is identical to HEAD.

## The re-score

89 against 91.5 is argued from the same five dimensions and weights, the sum is right (22 + 22.5 + 17.5 + 14 + 13), and the note says plainly that the scope grew from a 47-profile reference to the whole workout side. Its numbers check out: 15.76, 7.71, 9.99, 10.46, 9.57 and 5.07:1 on the page, 4.44:1 for the red on a raised surface, 2.29:1 for the field outline, eight test suites, `workout.js` at 118,420 bytes. Two phrases are too strong: "all held by `s-a11y.cjs`" (see the 11 gaps), and the field outline is 2.16 and 2.01:1 where most fields sit. As the branch stands I would take half a point off Usability for M1 (88.5); with M1 fixed, 89 is fair, and nothing argues for more until VoiceOver has been run. The note follows the vault's rules: H1 is the file name, `Up:` on the next line, one `important` callout, no em dashes, ISO dates, no `## Notes` and no checkboxes, and System · Quality lists it.

## What still needs VoiceOver on the iPhone

1. Program day with a question: is the question read first, with "Yes, it's right" described by it, and is the description tiresome when swiping between the answers?
2. Does a teal focus ring appear on "Yes, it's right" at the start, or on "+ Add exercise" after closing the picker by touch? Headless Chrome showed none on the first and one on the second, but my clicks there were scripted, which Chrome treats like a keyboard; Safari decides this its own way.
3. A refused weight (type letters, Log set): said once or twice? The editor's error on Save: once or twice?
4. The picker: is the count read after each letter, and does it stutter? Does closing it leave the cursor on the button that opened it?
5. Enter in a note: where is the cursor afterwards, and is anything read?
6. The coach switch on the Program page: is "Coach on. It takes effect from the next workout you start." spoken at all?
7. The rest timer: silent while counting, "Rest over." once.
8. A figure: each muscle read once; exploring the second leg by touch reads nothing.
9. The summary's exercise link: is the chevron read? What does the installed iOS version say?
10. Voice Control: "Tap Weight" in the editor, "Tap View exercise guide" in the logger.
11. The editor: are the per-set names too long to live with?

## Verdict

Merge after M1 and M2, both small; the accessibility work is real and nothing else was broken, and the optional items can follow.
