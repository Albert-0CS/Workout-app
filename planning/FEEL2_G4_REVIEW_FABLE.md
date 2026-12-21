# Feel Run 2, G4 (the logger): Fable review

Reviewer: Fable, high effort, 2026-12-21. Branch `feel2-logger` at `062d6d5`, diff `git diff fa9a335 062d6d5`.
Read only: no app file edited, nothing committed. This file is the only thing added.

Second review, after the Opus review and its fix check (`planning/FEEL2_G4_REVIEW.md`). I did my own pass first and
read that review afterwards. Everything it found and saw fixed is left out here.

**Counts: Must 0 · Should 1 · Could 3.** No finished or logged set or workout is lost or saved wrongly on any path I
tried. The Should is a blank logger; the first Could is a question that goes missing before a done-but-not-logged set
is dropped.

## Must

None.

## Should

**S1. A reload while the Discard menu is open can leave the logger blank.**
`workout.js:2873-2880` (the stale-menu path in `init`), with `discard-sheet.js:64` (the `pageshow` Back).
- The path takes `history.state.discardSheet` with no saved draft to mean "Forward after a discard", hides
  `#main-content` and returns, trusting the Back from `discard-sheet.js` to load Home.
- That Back only loads another page when the entry before is another page. After a reload the entry before is this
  page's own (the menu's entry was a `pushState`), so the Back stays inside the page: the state goes to `null`, nothing
  loads, and the page stays hidden.
- Two ways there, both seen (probe `fable-p1.cjs`, 375 px, headless Chrome):
  - "+" opens an empty workout (held in memory, not saved), Discard opens the menu, the page reloads (the browser's
    reload, or a phone bringing a Safari tab back from memory).
  - A saved workout with the menu open, the workout is discarded or finished in another tab, then this tab reloads.
- Result: only the header and the tab bar show (`main` hidden, the logger hidden, no message). Screenshot:
  `/private/tmp/claude-501/s/965652555607/scratchpad/fable-g4/shots/p1-empty-unsaved.png`.
- On `fa9a335` the same reload opened a new empty logger. The fix for the earlier review's C3 (hide `#main-content`)
  is what turned its "still usable" fallback into a blank page.
- Nothing is lost, and the tab bar and "+" still work, so it is a Should.
- Fix: in that path, treat a Back that stays in the page as "start over":
  `window.addEventListener('popstate', () => location.reload(), { once: true });` before the `return`. A Back that
  leaves for Home never fires it.
  - Tried from outside the app (probe `fable-p3.cjs` part a, the same line injected): the reload then opens the empty
    logger as before, and Discard followed by Forward still ends on Home with no workout started.
- Add to `g4-logger.cjs`: empty workout, open the menu, reload, the logger must show.

## Could

**C1. The remembered tick (`tickBeforeWarmup`) does not survive a redraw that keeps what is typed, so the question
before dropping a done set can still go missing.**
`workout.js:931-934` (`typedEntry` saves `ticked` only from `tickWaiting`), `:1580`, `:1661`, `:1674`.
- `render({ keepTyped: true })` takes `typedEntry()`, clears both flags at `:1660-1661`, and restores from the entry.
  While W is on the entry has no `ticked`, so the remembered tick is gone.
- Seen (probe `fable-p3.cjs` part d): set 2 on set 1's numbers, tick with no RIR, Escape, W on, unit to kg and back,
  W off. No outline, and Finish exercise asks nothing: 1 set saved, not 2. This is the earlier review's S1 again, with
  one more step in the middle.
- Other redraws of this kind while W is on: one unit switch, "+" adding an exercise to Up next (`:1945`), moving an
  exercise, saving a set or note in a Done exercise's pop-up. A reload while W is on does the same (the builder's notes
  accept that one).
- It needs a mistaken W, another action and W off, so it is a Could.
- Fix, one place for both the redraw and the reload: save the tick while W is on, and read it back.
  - `typedEntry`: `...(tickWaiting || tickBeforeWarmup ? { ticked: true } : {})`.
  - `restoreEntry` (`:1113`): also `tickBeforeWarmup = set.ticked === true && warmupOn();`.
  - Saved data: the same existing field of the unsaved row, now also kept with `warmup: true`. Release 1 and `ec47b60`
    read that as no tick.

**C2. After the remembered tick comes back, a RIR pick logs whatever is in the row now.**
`workout.js:2400-2403`, with the pick at `:746`.
- Seen (probe `fable-p2.cjs` part c): tick on 185 × 8 with no RIR, Escape, W on, type 95 × 10, W off. The outline is
  back, and the next RIR pick logs 95 × 10 as a working set at once, with no tick on those numbers.
- The tick was given for other numbers. Rare, and the set can be changed afterwards.
- Fix: forget the remembered tick when weight or reps are typed while W is on (in the inputs' `input` handler:
  `if (warmupOn()) tickBeforeWarmup = false;`).

**C3. A discard that fails leaves keyboard and VoiceOver focus on nothing.**
`workout.js:2643` and `:2655`.
- `inert` on the body takes focus off the Discard button, which `discard-sheet.js` had just given back. When the
  discard fails (the workout changed in another tab), `inert` is undone but focus stays on `<body>`.
- Seen (probe `fable-p3.cjs` part c): `document.activeElement` is `BODY` after the failure. On `fa9a335` it stayed on
  Discard. The message itself is read out (`role=alert`), so only the place is lost.
- Fix: `else { document.body.inert = false; event.currentTarget?.focus({ preventScroll: true }); }` (keep the button in
  a variable before the first `await`: `currentTarget` is gone by then).

## To try on the phone (cannot be shown headless)

- **Taps during the page move to Home.** With motion on, the double-tap guard has no wait and relies on the leaving
  page covering Home while it moves (the lead's ruling on the earlier S2). That was measured in Chrome only. On the
  iPhone: double tap "Discard workout" at a normal pace and see that nothing on Home is pressed. If something is, the
  wait must also apply with motion, or the guard moves to Home.
- **Forward after a discard, in Safari (not the Home Screen app).** Headless Chrome loads the menu's old entry fresh
  and goes back to Home. With page moves on, that is a blank cover rising and lowering. Safari may instead bring the
  old logger page back from its page cache for a moment (frozen, showing the discarded workout) before the Back.

## Checked and fine

- **Finish.** The workout is saved and the address is `?summary=` before the moment starts. A reload mid-moment shows
  the plain summary. `finishWorkout` itself is unchanged.
- **The moment on the screen.** From a logger scrolled to its end, the page is at the top on the summary's first frame
  at 320 × 568 and 375 × 812: the badge, title, totals and the new best are in view and at full size. No sideways
  overflow at 320. On 320 × 568 the checks start just under the fold, so the moment there is the badge and title.
- **VoiceOver during the moment.** Focus goes to the page heading and "Workout complete. …" is said, as before. The
  moment changes one class and no content, every moving part is `aria-hidden`, and the skip listeners are passive and
  swallow nothing.
- **Reduce Motion.** Only the badge fades (150 ms). The wait before Home applies only here (and where the browser has
  no page moves).
- **Discard.**
  - A discard that fails (the draft changed behind the menu): the page is live again, the message shows, the workout
    is kept.
  - An empty workout not yet saved: Discard goes Home, and Forward comes back to Home with no workout started.
  - The wait under Reduce Motion comes after the discard is saved, so closing the app during it loses nothing.
- **Two tabs.** Discard or finish in one tab still gives the other its "changed in another tab" message. The only new
  fault is S1's second way in.
- **Keyframe names.** `settle` and `mark-pop` are defined once across the three stylesheets the logger loads.
- **Saved data.** No new keys or fields in the diff.
- `tools/verify-project.cjs`: PASS at `062d6d5` (exit 0).

## Checks run

A copy of the `.cjs` checks in `/private/tmp/claude-501/s/965652555607/scratchpad/fable-g4/checks`, the app served
from the worktree on port 8541 (stopped after), one headless browser at a time, three short runs:
- `fable-p1.cjs`: a reload with the menu open, for an empty workout, a saved one, and one discarded elsewhere.
- `fable-p2.cjs`: where the screen is when the moment starts (320 and 375), a discard that fails, W with other numbers.
- `fable-p3.cjs`: Discard and Forward on an empty workout, focus after a failed discard, the remembered tick through a
  unit switch, and S1's fix stood in for from outside.

## Fix check (2026-12-21)

Scope: only the lines changed in the Fable fix round (`git diff 062d6d5`: `workout.js`, and the re-stamp in
`service-worker.js`), uncommitted. **Ready.** Every fix holds and I found no new fault. One optional hardening (N1).

**How each fix holds**
- **S1** (`workout.js:2893-2899`): holds, and cannot loop.
  - Counted page loads (probe `fable-p4.cjs`): a reload with the menu open over an empty workout, or over one
    discarded in another tab, gives two loads (the reload and the page's own one) and no more in the next 1.5 s. It
    ends on the empty logger. With a saved workout it is one load, and the logger opens on it.
  - Forward after a discard: two loads (the old entry, then Home). The page's own reload never runs there.
  - Why no loop: the path needs the menu's mark on the entry when the page starts. The page's reload only runs once
    the entry no longer has it, or after a Back, and each Back is one entry further from the menu's.
  - No draft can be lost: the path runs only with no saved draft, and nothing is typed on a hidden page.
- **C1** (`:934-935`, `:1116-1118`): holds.
  - The builder's `c1` part passes for a unit switch, an exercise added and a reload, each while W is on.
  - The saved tick logs nothing by itself (probe part 4c): a row saved as `warmup: true, ticked: true` comes back with
    W on, no outline and nothing logged. After W off the outline shows and still nothing is logged. Only a RIR pick
    logs it, as for any ticked row.
  - Old rows load: with no `ticked` (the shape `ec47b60` saves), W on or off, the row comes back with no outline and no
    tick. Release 1's `ticked` with W off comes back outlined, as before.
- **C2** (`:2484-2495`): holds. W on, new numbers, W off gives no outline; a RIR pick logs nothing; a tick logs the new
  numbers. A unit switch sets the value without an `input` event, so it keeps the tick, as the rule says.
- **C3** (`:2650`, `:2666-2670`): holds. After a discard that fails, focus is on `#discard-workout`, the page is live
  and the workout is kept.

**N1 (optional, not blocking).** `workout.js:2895` tests whether the entry has any menu mark, not whether it is still
the same one.
- Only matters after Keep going, Forward onto the menu's old entry, Discard again, then a reload on an empty workout.
  If the Back then lands before `init` gets here, it lands on an entry that also has a mark, and the page would wait
  blank. In my run (probe part 3) the order was the other one and it ended on the logger after three loads.
- Fix if wanted: keep the mark read at the top of `init` and reload when `history.state?.discardSheet` differs from it.

**Runs**, port 8541 (stopped), one headless browser at a time:
- `tools/verify-project.cjs`: PASS (exit 0, re-stamped).
- The builder's `g4-logger.cjs`, parts `c2, save, c7, reload, c1, c2w, c3`: PASS, 46 checks, no page errors. The
  `moment` and `c8` parts were not run again: their code is unchanged.
- `fable-p4.cjs` in `/private/tmp/claude-501/s/965652555607/scratchpad/fable-g4/checks`.
