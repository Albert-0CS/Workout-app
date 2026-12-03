Home changes review, 2026-12-03, by the Fable reviewer

# Review: Home changes (uncommitted, on top of `ec97b1b`)

**Verdict: not ready to commit. One real bug (the coach can be silently switched), one false claim (the card's "one height" breaks below 360 px once targets exist), and a size ruling that changes the card. All are small fixes; everything else holds up.**

Working tree untouched (17 status lines, same diffstat at the end as at the start). My scripts, screenshots and outputs are in `C:\Users\alber\AppData\Local\Temp\claude\b0147d3e513e77ed\bb85dc41-3008-47b3-9b57-0433059b1454\scratchpad\` (`r1-home.cjs` to `r4-shift.cjs`, `mutate-browser.cjs`, `mutate-unit.cjs`, `shots\`, `out\`).

---

## Must fix before commit

### 1. Setup silently overwrites the coach switch with a stale value
`C:\Claude\Workout app\program-setup.js` line 73 (`coach: readCoachOn()` read once at page load), 331-334 (question drawn from `state.coach`), 658-664 (`storage.setCoach(state.coach)`), 706-712 ("Choose a different split").

Reproduced in the browser (`r3-add.cjs`, lines C1 to C7 of `out\r3.txt`):
1. Program exists, coach off. Open the Program tab.
2. Turn the coach **on** in the new Coach section. Stored: on. Status says "Coach on."
3. Tap **Choose a different split** (the button directly above the Coach section), go through setup without touching the coach question.
4. Step 3 shows the question on **Off** while storage says on.
5. **Start program** writes `on: false`. The coach is off, nothing said.

The mirror case turns a coach you just switched off back on. The same stale value is written when another tab changed the switch while setup was open (the storage listener only redraws the builder's section, never `state.coach`).

Fix: remember whether the question was answered in this setup. While unanswered, draw it from `readCoachOn()` each render and do not write at save (the stored switch simply stays). Write only an answer the owner actually gave. That removes every stale path at once. Add browser tests: coach on plus a replacement program with the question untouched stays on; coach turned on in the section, then "Choose a different split", stays on. Both mutations "question always starts off" and "an edit save also writes the coach" currently survive `s-coach`, `s-setup` and `test-coach.cjs`.

### 2. The card is not one height below 360 px once a target exists
`C:\Claude\Workout app\home.css` 209-215. Measured with a 3.5 s delayed read (`out\r4.txt`):

| Width | Before read | After read, target 2370/170/274 |
| --- | --- | --- |
| 375, 360 | 341.5 | 341.5 |
| 344 | 341.5 | **363.3** |
| 320 | 341.5 | **363.3** (everything below moves 21.8 px) |

"139.6 / 274 g" wraps, leaving "g" alone on a second line and that macro's bar lower than the other two (`shots\shift-320-target.png`, `shots\home-320-target-card.png`). An iPhone with Display Zoom on is 320 px wide. Not reachable until 2c writes a targets record, but `AGENTS.md`, the handoff log and the Day Log note state "one height in every state" as fact, and `s-home.cjs` clears the targets (line 127) before its 320 px loop, so nothing tests it. Fix with the resize in ruling A (smaller numbers or a deliberate two-line layout under 360 px), and add a 320 px target-state check with three-digit decimals in all three macros.

### 3. A failed read after a good one leaves the old numbers on screen
`C:\Claude\Workout app\home-nutrition.js` 45-48. `fail()` sets the message and nothing else. After one good read, a failing refresh shows "640 kcal eaten" plus "Food log is not available in this browser." If the day changed in between (app left open overnight, the WebKit lost-connection case), those are **yesterday's** totals under "Food today", with yesterday's `aria-label`s (`out\r2.txt` C and D). Spec: dashes on failure. Fix: `fail()` resets the values to "–", hides the bars, clears the left/over line and restores the "not read yet" labels.

### 4. Formatting slip
`program-setup.js:664`: `      }    } catch (error) {` (two statements run together). Split the line.

### 5. Vault notes
- **Invented quotes.** Four notes print a reworded sentence in quotation marks as "Your words": `Nutrition - Day Log.md:55`, `Nutrition - Build Order.md:57`, `System - Home Page.md:11`, `Home - Workout Section.md:20`, and `Home - Library Section.md:11` quotes "is removed completely" where the owner said "can be moved completely". Quote exactly or drop the marks ("You asked for..."), as the Work Log already does.
- **Notes that still send the owner to Home for the coach:** `Knowledge Base\1 Product\Feature Status.md:27`, `Knowledge Base\8 Intelligence\Coach Table.md:11`, `Coach Playbook.md:12` and `:207` ("Export coach log on Home"), `AI Coach.md:11`, `Vision Board\1 Direction\Current Snapshot.md:24`, `Phase 3 Programs\Programs - Onboarding.md:52` ("The coach step is not in setup"), `5 Notes\Work Log.md:31` (the Stage 6 instruction) and `:56` (still "Being built now").
- No em dashes, ISO dates and allowed callouts in everything the builder edited.

---

## Optional

- **Connection can stay open on a split failure** (`home-nutrition.js:57-64`): if one read rejects before the shared `open()` resolves, `close()` runs with nothing to close and the other read then opens a connection nobody closes (`out\r2.txt` C: "1 of 3" left open). Needs one read failing alone, so unlikely; `Promise.allSettled` then close fixes it. `onversionchange` still closes it, so it cannot block an upgrade.
- **Screen reader, unverified here:** calories and macros are `role="group"` with an `aria-label` and every child `aria-hidden`. I believe iOS VoiceOver does not stop on a non-focusable group with no exposed children, so it may read nothing. The committed Food tab uses the same pattern, so this is not a regression. Check on the phone; `role="img"` with the same label is the dependable form. Also the `role="status"` note is rewritten with the same text on every refresh and may be re-announced each time the app returns to the foreground.
- **Skipped records:** an entry that fails its check is left out of Home's totals with no word; the Food tab says "1 saved record could not be read".
- **Coach reachability edge:** a stored program that fails `P.check` opens setup, so there is no Coach section and no export until a program is saved. And a failed `setCoach` after a successful program save is only a console warning.
- **Two windows side by side:** Home does not update until it is hidden and shown again. Fine on a phone.
- `s-nutrition.cjs:10` hard-codes `http://127.0.0.1:8000/`; the handoff says every `s-*.cjs` takes `APP_BASE_URL`.
- Double blank lines left at `index.html:127-128` and `home.css:102-103`.

## Required behaviour with no test (mutations that survived)
- Card: refresh on a new day; `pageshow` and `visibilitychange` each (one covers for the other in the Back test); target state at 320 px; script order before `app-navigation.js`; stale-ticket guard; exercise names in Last workout (printed, never asserted).
- Coach: items in finding 1; Coach section absent from a new program's builder; redraw on a change from another tab; unsaved builder edits surviving a switch change (I checked by hand: they do).
- `?add=1`: the sheet reopening on later loads in the same page (never resetting `askedToAdd` survives); any other `?add` value; `pushState` instead of `replaceState` survives `s-nutrition` and dies in `s-home` only by an unrelated error.

Killed correctly (24 browser, 6 unit): close after read, failure zeros, preview hiding, wrong day, dashes in markup, over marking, labels, 44 px, reserved bar and note rows, Add food link, address cleanup, clock slot, library box back, coach written early or never, question position, section missing, switch not saving, switch marking dirty, export count, notice.

---

## Rulings

**A. Card size: too tall, shrink it. Content is right.** 341.5 px is 40% of a 390x844 screen, 51% of 375x667, 60% of 320x568. With no program, Add food sits half under the tab bar at first view (`shots\home-390-empty-top.png`). The waste is the note row: two reserved lines (40.6 px plus a 12 px gap) that are empty whenever food is logged, leaving a 65 px hole above the button (`shots\home-390-logged-full.png`). Ruling: drop the separate note row. "Nothing logged yet today." and the failure message share the row of the "left / over" line, which is blank before targets; only one has text at a time (with a target and nothing logged, "2,370 left" is enough). Keep the reserved bar rows. Target about 290 px. The failure message may wrap to a second line under 360 px; that state alone may be one line taller.
Keep: calories, three macros, Add food, the title row link, no per-macro "left" on Home.

**B. Card inside the Workout section with its own h2: accepted.** The spec's position forces it. Heading order reads H1 Workout, H2 workout card, H2 Food today, H2 Last workout.

**C. `hidden` in markup, unhidden by script before first paint: accepted.** It is what the spec asked. Measured in Chromium: unhidden at 23 to 32 ms, first paint at 36 to 52 ms, no layout-shift entry from the card appearing. Safari before 18.2 ignores `blocking="render"`, so confirm on the phone. Without JavaScript the card stays hidden, which is right.

**D. Two reserved note lines on phones: rejected,** replaced by A.

**E. `tools/test-coach.cjs` edit: accepted.** The old assertion protected "the sample preview never draws the switch", which no longer exists. The new ones check Home has no switch (kills a re-added `data-coach`) and the write order by text position (kills a write moved before the save, misses an extra earlier write and the `!state.editing` guard). `s-setup` covers the behaviour; finding 1's tests close the rest.

**F. "Moved completely" read as removed: accepted** (Library tab plus the header link), subject to the note fix in 5.

**G. Coach section placement at the bottom of Edit program: accepted as specified.** At 320 px with a one-exercise program it starts 1,256 px down; fix the Work Log's Stage 6 pointer so the export can be found.

## What I confirmed works
- `?add=1`: opens once on the clock's slot with focus on Done, address cleaned with no extra history entry, no reopen on reload or Back, forward from the back/forward cache restores the sheet as left, extra parameters and hash dropped, `?add=0` ignored, no sheet in the no-database message state, Food tab highlighted.
- Card: correct after Back (cache return re-reads), overlapping refreshes leave no open connection, new day gives zeros and the note, bad or partial target records degrade to plain grams without breaking, future-dated targets ignored, no sideways scroll at 390, 375, 320 with five-digit numbers, hidden in the sample preview.
- Coach: wording and notice carried over word for word; on stays on and can be turned off and exported with an existing program; the switch does not mark the builder dirty; unsaved builder edits survive a switch change and a change from another tab; abandoned setup, Skip for now and an edit save write nothing; the coach only runs inside `planFields` (program workouts).
- Library removal: nothing references the removed selectors; exercise names still resolve.
- LF only in all 14 changed files, `diff --check` clean, `workout-storage.js` untouched, `home-nutrition.js` in `shellFiles`, stamp current.
- `AGENTS.md` and `CLAUDE.md` accurate apart from "both states are one height" (finding 2); test counts match my run.

## Check outputs
- `node tools/verify-project.cjs`: PASS. Progression 29, programs 18, coach 11, nutrition 18, lock 7, logger extras 21, backup 25; 211 profiles, 4,724 references.
- `s-home` exit 0 (27 ok), `s-nutrition` exit 0 (211 ok), `s-coach` exit 0 (40 ok), `s-setup` exit 0 (11 ok), `s-backup`, `s-data-safety`, `s-logger-extras`, `s-logger` all exit 0, no page errors.
- Running the first four from `C:\Claude\.tools\browser-checks\` rewrote the builder's screenshots there, as the checks always do. The other four and all mutation runs ran from scratch copies.
- I ran `node tools/stamp-offline.cjs` expecting a check mode; it reported "Already current: 310b423cea" and wrote nothing (`service-worker.js` timestamp unchanged).
- Mutation runs served the real checkout read-only with one file replaced in memory, so the repo was never written. My first `s-nutrition` mutation pass was invalid because of its hard-coded URL; I reran it with a patched scratch copy and the results above are from the rerun.
