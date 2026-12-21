# Feel F1 review 1: phone use and the plan

Reviewer 1 (Fable), 2026-12-21. Worktree `feel-program`, uncommitted changes on `ec47b60`. Read only: no app file edited, nothing committed.
Status: **finished**. 0 Must, 6 Should, 9 Could.

Verdict: the tab matches Part 1 of the plan and is no longer a jumble. It opens on the program in use, shows one collapsed card per workout (name, days, mark), a card opens into a view-only page with Edit, the sets list is plain, and nothing overflows at 320 or 375. The Shoulds are about feel (the closing animation, the iPhone's edge swipe, Reduce Motion), one 44 px miss in the effort question, and leftover words.

## How it was checked
- Own server on port 8451 (stopped), own copy of the checks in `/private/tmp/claude-501/s/965652555607/scratchpad/review-f1a/checks/`, headless Chrome with touch at 375×667 and 320×568.
- The builder's `f1-program-tab.cjs` run again here: 147 checks pass. `tools/test-program-tab.cjs`: 59 pass.
- Own probes `r1-probe.cjs` to `r1-probe4.cjs`: sizes of every control, overflow, the accessibility tree, the animation frozen at set times, quick Back, double tap, unsaved changes, Reduce Motion, a repeated workout, a rotation, a long program name, the effort question, a new program's week. Logs in `.../review-f1a/logs/`.
- Screenshots in `/private/tmp/claude-501/s/965652555607/scratchpad/review-f1a/shots/`: the tab with PPL A/B `r1-tab-pplab-375.png`, `r1-tab-pplab-320.png` (whole page: `-full.png`), an open workout `r1-workout-pplab-375.png`, `r1-workout-pplab-320.png`.
- Not checked: a real iPhone. Safari's view transition, the edge swipe and VoiceOver's reading were not run; S2 says what to try on the phone.

## Must
None.

## Should

### S1. Closing a workout page shows an enlarged piece of the card's label
`program.css:155` (`height: 100%; object-fit: cover; object-position: top` on both pictures of `program-workout`).
- What happens: on Back, the page's box shrinks to the card. The card's picture (343×70) is stretched to cover the box while it is still tall, so it is drawn 3.5× too large at 60 ms (already 78 % opaque), 1.8× at 110 ms, 1.4× at 160 ms. The label is cut off at the sides, so a large "A" (from "Pull A") and "To" (from "Today") flash at the edges for about 150 ms. Seen in a live capture (`r1-morph-close-375.png`) and in frozen frames (`r1-frame-open-pull-a-out-150.png`). On opening, the same stretch makes the card's label vanish at once instead of fading.
- Why it matters: this is the one animation of the step, and the owner's complaint was "twitchy".
- Fix: do not stretch the pictures. Both are the same width, so `height: auto; object-fit: none;` in place of `height: 100%; object-fit: cover; object-position: top;` keeps each at its real size, top-aligned, and the group's `overflow: clip` crops it. Tried in the test browser only (`r1-natural-out-60.png`): the card's label fades in at its real size and place. Check the fix with frames frozen at 60, 110 and 160 ms.

### S2. On the iPhone, the edge swipe back will animate twice
`program-setup.js:221` (the `popstate` handler always starts the morph).
- What happens: in the installed app, a swipe from the left edge already slides the old screen away. `popstate` then starts the page-to-card morph on top, so the workout page reappears and closes a second time. Not testable here; it follows from how Safari runs a swipe.
- Fix: skip the morph when the browser already animated: `if (before === 'workout' && entry.step === 'week' && !event.hasUAVisualTransition) morph(...) else update();`. Safari has had `hasUAVisualTransition` on `popstate` since 18.0; where it is missing the value is `undefined` and the morph runs as now. The owner's phone check should include: open a card, swipe back from the edge.

### S3. Under Reduce Motion the page appears with no fade at all
`program-setup.js:229-231` (`morph` returns `update()`), `styles.css:833` (`.swap-in` exists only inside `prefers-reduced-motion: no-preference`).
- What happens: with Reduce Motion on, a tap on a card swaps the screen in one frame: `document.getAnimations()` is empty 40 ms after the tap, and after Back. The brief's rule 5 says motion becomes a short fade. The builder's notes say "the step's own short fade shows it"; there is none.
- Fix: in `program.css`, `@media (prefers-reduced-motion: reduce) { .program-setup .swap-in { animation: motion-fade 120ms linear backwards; } }` (`motion-fade` is opacity only, `styles.css:773`). `arrive` already adds `swap-in` on this path. Add a check that one opacity animation runs and nothing moves.

### S4. The effort choices F, 1 and 2 are 32 to 34 px wide
`program-setup.js:547-551`, `program.css:25` (`.program-chips`).
- What happens: measured at 375 and 320: F 34×44, 1 32×44, 2 34×44, 3+ 44×44, with 8 px between them. The brief asks for 44 px targets. F sits next to 1, and they mean opposite things.
- Fix: `.program-chips .button { min-width: 44px; }` (four chips still fit at 320: 4×44 + 3×8 = 200 px). The builder's check tests the height only; add the width.

### S5. A repeated workout's "Trains on" menus offer swaps that change nothing, worded "Wednesday (swaps with Wednesday)"
`program-setup.js:1171-1179`.
- What happens: full body on Mon, Wed, Fri as one workout. Each of the three menus lists the other two days as "Wednesday (swaps with Wednesday)" and "Friday (swaps with Friday)". Picking one swaps two identical days: the week is the same, but the menus now read Wednesday, Monday, Friday, the summary says "Wednesday · 3 exercises", "Not saved" appears and the hint says "You moved a training day" (`r1-trains-on-after-320.png`).
- Fix: for a weekday held by a day of the same workout (`repeats.includes(holder)`), show the plain weekday and set `disabled` on the option. Keep "(swaps with Pull)" for other workouts.

### S6. The line under the title repeats the days the cards already show
`program-setup.js:847` (uses `scheduleWords`, `program-setup.js:611`).
- What happens: "6 days a week · Mon, Tue, Wed, Thu, Fri, Sat · 78 sets", directly above six cards that each name their day, and "Rest: Sun" below them. At 320 the line wraps to two lines (`r1-tab-pplab-320.png`). The owner asked for few words.
- Fix: on the program's own page, for a weekly program, leave the weekday list out: "6 days a week · 78 sets". The list of programs keeps `scheduleWords` as it is.

## Could
- **C1. Edit is at the end of the page** (`program-setup.js:1136`, `program.css:151`). With 5 exercises at 320×568 it is under the tab bar until you scroll (`r1-workout-pplab-320.png`). Putting it in the head row, right of the name, keeps it in reach at any length.
- **C2. The morph does not expect a second one while it runs** (`program-setup.js:229-247`). Back within 380 ms of opening: the first morph's clean-up removes the class and the name the second one needs, so it falls back to a plain fade, and `transition.ready` rejects unhandled ("AbortError: Transition was skipped" in the console; nothing shown to the user). Two clicks in the same frame push the workout page twice, so one Back lands on the same page (two taps 120 ms apart are fine: checked). Fix: catch `transition.ready`, clean up only if this is the latest transition, ignore a card tap while one is pending.
- **C3. A long program name as the back label** (`program-setup.js:1139`): at 320 a 40-character name wraps to two centred lines (`r1-workout-longname-320.png`). `text-align: start`, or one line with an ellipsis.
- **C4. The mark is not part of the card button's name** (`program-setup.js:829-832`). A screen reader says "Push A, Monday, button" and "Today" only on the next swipe. Add it to the hidden text (", today").
- **C5. "3 × 8–12" is read as symbols** (`program-setup.js:1148`). Hidden text "3 sets of 8 to 12 reps" with the visible text `aria-hidden` would read cleanly. The old cards had the same.
- **C6. F's red is slightly low in contrast** (`program.css:24`): 4.4:1 on the plain chip, 3.8:1 on the picked chip. Bold weight or the lighter error colour for the picked state, the same as F2's menu uses.
- **C7. "All programs" and the list** (`program-setup.js:845`, `771`): the active program has "All programs" without a chevron, a saved one has it as a back link with one. The list has no way back except the Active box or the tab, and each round trip adds two history entries. Works; a back link on the list when a program is in use would tidy it.
- **C8. Two days with the same name in an own rotation or flexible program** give two identical cards (no days shown there, `program-setup.js:820`). Rare; "Day 1"-style words are ruled out by the plan, so leave it unless the owner meets it.
- **C9. Effort question words** (`program-setup.js:552`): "This is what the app assumes for a set you don't rate" will be out of date once F2 makes RIR required. `effortShown` (`program-setup.js:522`) can never see a 4 here, since setup always starts at 1; harmless.

## The builder's decisions
1. **Days on a card only for a weekly program.** Agree. The plan rules out "Day 1", and the summary line says the rhythm. See C8 for the one gap.
2. **One mark per card: Missed, Today, Done today, Next.** Agree.
3. **In a new program's setup a card opens the editor; a program in use or saved gets Back and Done in place of previous and next.** Agree. Back and Done do the same thing, which is fine after a long list.
4. **A "Trains on" menu for each day of a repeated workout.** Agree it is needed, since the week shows the workout once. Its option words need S5.
5. **The sets list drops the "not counted" line; the section hides with no main sets.** Agree, it is what "plain list" means.
6. **Program settings stay below the sets list, closed.** Agree. One closed row does not crowd the list.
7. **F read as "Failure"; an older 4 shows as 3+.** Agree. The accessibility tree gives "Failure, pressed".

## Checked and fine
- Opens on the program in use, also with others saved; `?list=1` still opens the list; Home's "View program" and the tab both land on the program.
- Cards: name, days ("Mon · Wed · Fri"), mark, chevron. No exercise lines, no "Day 1". Push A to Legs B for PPL twice; one card for full body three times; name only for a rotation.
- Fit: no sideways overflow at 320 or 375 on the tab, the workout page, the editor, the list, the questions and a new program's week. 5 of 6 cards are on the first screen at 375×667, 3 at 320×568.
- Targets: every new control is at least 44 px tall and wide except S4 ("All programs" 85×44, cards 70 tall, Edit and Done 44, the weekday menus 44). The 20 px radios sit inside large labels and are older.
- Opening: one view transition, 380 ms, the page drawn 38 ms after the tap; nothing left behind afterwards (no stray `view-transition-name`, no class on `html`).
- Back paths: editor to page (focus on Edit), page to program (focus on the card, which scrolls into view), list to program; a link straight to the editor goes Back to the page, then the program.
- Unsaved changes: the "Not saved" bar shows on the page and the program too, the page shows the new sets, and "All programs" asks before discarding.
- Screen reader names: cards "Push A, Monday" as headings and buttons, "Edit Push A", back links say ", back", the sets list "Lats 12 sets", weekday menus "Full Body on Monday, trains on".
- Sets per muscle: plain rows, most first, no lead, no helper lines, no amber warning.

## Fix check (reviewer 1, 2026-12-21)
**Ready.** No new Must or Should. Only the changed lines were read; the full review was not redone.

Run on port 8451 (stopped): `f1-program-tab.cjs` passes, 180 checks. Own probe `r1-fix.cjs` (scratch `review-f1a/checks/`, log `logs/r1-fix.log`, frames in `shots2/`), no page errors.

| Finding | Fixed | How it was checked |
| --- | --- | --- |
| S1 stretched pictures | Yes | `program.css:158` is `height: auto; object-fit: none`. Frozen frames: the card's picture stays 343×70 at 60, 110 and 160 ms of the close, the page's 343×419 on opening. No enlarged letters (`fix-out-110.png`, `fix-out-160.png`). |
| S2 edge swipe | In code | `program-setup.js:223` skips the morph when `event.hasUAVisualTransition`. Still needs the owner's phone: open a card, swipe back from the edge. |
| S3 Reduce Motion | Yes | `program.css:156`. Opening and Back each run `motion-fade`, 120 ms, opacity only; no view transition starts. |
| S4 effort chips | Yes | `program.css:25`. F, 1, 2, 3+ are each 44×44 at 320. The rule also reaches the other chip rows (training days, unit, rep range, weight jumps): all at least 44 wide, no overflow at 320 on the schedule and questions steps. |
| S5 "swaps with" options | Yes | `program-setup.js:1185`. The same workout's other days are plain and disabled; each menu still shows its own day; moving Monday to Tuesday works and shows "Not saved". |
| S6 summary line | Yes | `program-setup.js:854`: "6 days a week · 78 sets". A rotation keeps its words; the list of programs is unchanged. |
| C2 second transition | Yes | Back 100 ms after opening keeps the morph's styling and cleans up; no unhandled error; two clicks in one frame push one entry; a tap during the opening is ignored; the next card opens straight after a close. |
| Review 2 C4, two Backs at once | Yes | `history.back(); history.back()` and `history.go(-2)` from the editor land on the program with the right title and nothing left on `html`. |

Storage: no line that reads or writes storage differs from `ec47b60` in `program-setup.js` or `weekly-sets.js` (the diff has none). After every step of the probe (open, close, quick Back, double click, Edit, two Backs) `localStorage` was byte for byte what was seeded.

Left open, as the builder lists: C1 and C3 to C9. None blocks the merge.
