# Feel run, Release 1 and 2 merged: final review (2026-12-22)

Reviewed: branch `feel2-merge` at `42583e4`. The phone has `ec47b60`. Release 1 is `ec47b60..a3ac92c` (its own final
review is `FEEL_FINAL_REVIEW.md`; only what Release 2 changed around it was looked at again). Release 2 is
`a3ac92c..42583e4`: G1 speed, G2 the copy of today's food numbers, G3 the moves, G4 the logger, and the prototype F4.
Read only: no app file edited, nothing committed. This file is the only thing I wrote in the worktree.

## Verdict

**Ready for the phone: no Must, and no fault found in the app. Before the push, get the full run green with the
corrected checks (S1), and tell the owner S2 and S3 in plain words.**

No Must. Three Shoulds (one about the checks, two for the owner to know). Eight Coulds.

## What was read and run

- The whole Release 2 diff, the plan (Release 2), the brief, every `FEEL2_G*_REVIEW*.md`, both security reviews, both
  overseer records.
- `node tools/verify-project.cjs` at `42583e4`: PASS, exit 0.
- The full browser run (`r2-full.log`, finished 00:41): 71 PASS, 7 FAIL lines from 5 checks. Each failure was followed to
  its cause: all four causes are in the checks or the run's set-up, none in the app (S1).
- My own spot checks, one headless Chrome on port 8553, 375 and 320 px, touch taps (scripts and logs in
  `/private/tmp/claude-501/s/965652555607/scratchpad/final2/`): the seams between the four steps, with motion and under
  Reduce Motion; first frames; taps during a move, on this build and on `ec47b60`; the lone picture with its rules
  taken out; offline; then corrected copies of the failed checks. The server is stopped; nothing of mine is running.

## Must

None.

## Should

### S1. The full run is not green. Every cause is on the checks' side, and one check still fails in the rerun.

Nothing below is an app fault, but until these are fixed the run does not say so, and parts of it never ran.
State of the lead's reruns when this was written (00:57) is in the last column.

| Check | Why it failed | Proof it is not the app | Still to do |
|---|---|---|---|
| `phone-update.cjs` (3 lanes) | `deviceOnly` (line 18) did not know the new key `workout-optimizer.food-shown`, so the check stopped at its first step. Fixed in the checks folder at 00:31. | Run by me on 8553 under `/Workout-app/` (the phone's address shape) against `ec47b60`: 10 of 10 steps ok (17 pages, every saved byte the same, both versions read each other's data, backups restore both ways); `d3-sw-update.cjs` there: 11 ok. Security reviewer 1: root lane ok. | Second rerun: root lane 10 ok. The `/Workout-app/` lane and the lane from `c50f1a1` were still running. |
| `s-a11y.cjs`, `n-a11y.cjs` | Line 663 asked for `navigation: none` under Reduce Motion; the plan now says every move is a 150 ms fade. **The check throws there, so the five passes after it never ran**: the Progress switch (the new pill), the Nutrition strip and Home's card (G1, G2), photos, the showcase fixes, Settings. | A corrected copy (`final2/s-a11y-r2.cjs`) run whole: **603 ok at 375 px and 603 ok at 320 px**, exit 0. | **Still failing in both reruns, at the same line, so the five passes have still not run there.** First the new regular expression lost its backslashes inside the back-ticked page script; now it asks for the text `animation: none`, but Chrome writes that rule back as `animation: auto ease 0s 1 normal none running none`. Take line 663 from the corrected copy. |
| `ux-final.cjs` | "C1: closed parts found 6". The seventh is Home's "View exercises" (`home.js:383`), shown only on a workout day. The check seeds Monday (line 151); the run was on a Tuesday. | With the program on today's weekday Home shows it (my probe). | Passes in the rerun with the count lowered to 5 or more. Seeding today's weekday would keep the seventh part under test. |
| `f4-moves.cjs` | 183 ok, 0 failed, then one page error: `ERR_EMPTY_RESPONSE .../offline-guides.json`. `g1-offline.cjs` ("needs a server of its own", its line 3) is in the 3-job lane on the shared server 8461 (`full-run.sh:24`). While it had the server switched off, the Library page open in `f4-moves` could not get its guide list. | The two logs' times overlap; `f4-moves` passed in every earlier round. | Move `g1-offline` to lane 2 on 8462, beside `d3-offline-guides`. As it stands any lane-1 check can fail this way on another night. |

The first rerun (00:47) had one more set-up fault, gone in the second: its checks were started without
`APP_ROOT=<worktree>`, so `paths.cjs:8` read the main checkout, which is the phone's version ("the phone's version
(917c852d26) is not this one", "timed out: the new offline set"). `full-run.sh:4` exports it; a hand-started rerun must too.

### S2. After every page change the page takes no taps until the move ends. On a tab change that is now about 350 ms; on the phone today it is about 260 ms.

- Where: `styles.css:337` (the bar's glide, `--move-glide` 350 ms) outlasts the tab fade (`styles.css:139`, 180 ms). The
  browser keeps the move's picture over the whole page until the longest part ends.
- Measured, a second tap after a tab change (`final2/probe-d.cjs`): on `ec47b60` taps 185 and 237 ms after the page
  showed went nowhere and taps from 286 ms landed (the move ended at 250 to 268 ms). On this build taps up to 348 ms went
  nowhere and the first to land was at 437 ms (the move ended at 350 to 368 ms). The same holds for the logger rising (a
  tap on Discard before the move's end, about 360 ms, does nothing; after it the menu opens) and for Program's drawer (a
  tap 100 or 250 ms after Edit is lost; one at 330 ms lands).
- Failure: tap Nutrition, then from habit "+ water" or Add food at once: nothing happens. Tap the wrong tab, then the
  right one quickly: the second tap is lost. The page looks ready after 180 ms but is deaf for 170 ms more.
- Known as G3 review C3 and left for the owner. What is new is the number against the phone: about 90 to 100 ms more
  deaf time after every tab tap, in a release whose first goal is the wait after the tap.
- Fix (owner's call): end the glide with the fade on a tab change (the `tab-glide` group and the icon and label groups
  at `var(--move-tab)` under `html[data-move="fade"]`), which gives up the spring's tail; or keep it and try it on the
  phone first. `pointer-events: none` on `::view-transition` did not let taps through in my trial, so that is not a fix.
  If taps are ever let through, G4's double-tap guard needs its wait with motion on too (C8).

### S3. The plan's first promise, the wait after the tap, is not shown on the phone and cannot be measured on the installed app.

- G1's late loading was dropped by the lead's ruling. No tab loads fewer scripts than `ec47b60`; Home and Nutrition load
  one more (`food-glance.js`). The gains measured at 4x slower CPU: Home 30 to 45 ms, Nutrition about 10 ms, the other
  tabs inside the noise. The food copy is the real gain: Home's card and Nutrition show the numbers in their first frame.
- The 100 ms target on the iPhone is unmeasured. The readout never runs on the live address
  (`app-navigation.js:164-168`), and the Wi-Fi trial is plain http with no offline worker, so its numbers are not the
  installed app's.
- Failure: the owner is told "speed done", opens the update and feels the tabs as before.
- Fix: say it plainly in the hand-over (what got faster, what did not, what is unmeasured). To measure for real, either
  serve a trial over https or allow the readout on the live address behind `?timing=1` (it writes sessionStorage only;
  weigh security review 2, C3).

## Could

- **C1. The lone picture's rules hang on `:only-child` alone** (`styles.css:172-174`). `data-picture="alone"` is still set
  on the page but no rule reads it. If the phone's Safari did not match `:only-child` on this part, the everyday path (a
  profile opened from Home, its Back link to a Library opened anew) would show the old picture fading in place for
  350 ms, which is M1 again. WebKit's own test list has it passing; the phone's iOS version is unconfirmed. Fix: the same
  three declarations again as separate rules keyed on `html[data-picture="alone"]` (separate, so an unknown selector
  cannot drop both).
- **C2. Settings rows to Nutrition targets and Progress photos come in from the left** (`reverse`), because Settings is
  depth 1 and the tabs depth 0 (`app-navigation.js:89-105`, `settings.html:59,79`). The plan says a row pushes. Already
  item 9 on F4's phone list. The targets sheet opens correctly on arrival.
- **C3. Plan items not built**: "Fade: Library filters, period switches" (G3 review C4). The drawer "ends in Discard or
  Save changes": built as Edit rises, Done or Back lowers; Program's Discard is still the browser's own `confirm()`
  (`program-setup.js:117`).
- **C4. The prototype's four phone answers were never written into the plan** before the rest was built (the brief's
  order). They belong at the top of the phone list.
- **C5. One page view with the pill unstyled.** In the moment an update lands, a new `progress-page.js:25` can meet the
  old `styles.css` (no `.history-views-pill` rule): the pill is an empty grid cell until the next page. Rare, harmless.
- **C6. Session notes without the app's prefix**: `feel-from`, `feel-timing`, `feel-timing-log`
  (`app-navigation.js:166-167, 236`; security review 2, C3). `workout-optimizer:food-glance-reload`
  (`home-nutrition.js:309`, `nutrition.js:3027`) is never cleared on a good page.
- **C7. `g3-picture.cjs` could keep my mutant**: serve `styles.css` without lines 172-174 and expect "loose". That turns
  the judgement below into a standing test.
- **C8. The double-tap guard leans on S2.** With motion on, `workout.js:2654-2665` opens Home at once and trusts the
  move to swallow a second tap (`DOUBLE_TAP_MS`, `workout.js:27`, waits only under Reduce Motion). Sound today; it must
  change together with S2 if taps are ever let through.

## The widened loose test in `g3-picture.cjs` (lines 54-66): does it still guard M1?

Yes, in Chrome, and shown by taking the rules away (`final2/probe-c.cjs`, no offline worker so the changed styles reach
the page; the path is M1's: a profile opened from Home, its Back link to a Library opened anew):

| `styles.css` as served | The old picture | The check's formula |
|---|---|---|
| As built | `picture-out-right`, 350 ms | not loose |
| Lines 172-174 removed | the browser's own fade, 350 ms, in place | **loose** |
| Only line 172 (reverse) removed | the browser's own fade, 350 ms, in place | **loose** |

Line 174 is not a catch-all (it excludes push and reverse), so a reverse cannot slip through as an in-place 80 ms
`picture-gone`. What the test cannot say is whether Safari matches `:only-child` here: that is C1 and a phone item.
Sources: [WebKit's expected results for the `:only-child` test](https://raw.githubusercontent.com/WebKit/WebKit/main/LayoutTests/imported/w3c/web-platform-tests/css/css-view-transitions/only-child-old-expected.txt),
[the CSS view transitions draft](https://drafts.csswg.org/css-view-transitions/).

## Between the steps: looked at and fine

- **Summary moment and the page moves.** Finish puts the summary on the same page (no move), `.celebrate` on, the address
  `?summary=...`, scrolled to the top, focus on the title, no sideways overflow at 320. Leaving mid-moment by "Back to
  home" or a tab is `lower` and nothing is left behind; Back to the summary is `rise` with no second moment.
- **Discard sheet, sheet-motion's lazy width and the moves.** The menu opens at the bottom with its line and focus on
  "Keep going"; Discard goes to Home as `lower`, the draft gone, the body not inert, Forward ends on Home with no
  workout. The full run's `f3-discard` (101 ok) and `g4-logger` (97 ok) agree.
- **Food copy with the moves and the tab speed.** After a tab change the first frame of Home and of Nutrition already has
  the calories and the water, marked busy until the read, at 375 and 320, and the rows below do not move when the real
  read lands (same top in the first frame and 900 ms later). Water added on Nutrition is in the copy at once and in
  Home's early paint.
- **Program's zoom and drawer.** No copies, no `data-move`, no inert body left after any step; focus lands on the day
  editor's heading.
- **Progress pill.** Exactly on the pressed button at 375 and 320, `aria-hidden`, the address keeps `?view=`.
- **Reduce Motion.** Every part of every move is a 150 ms fade with nothing moving; the pill is off; the moment is one
  150 ms fade of the badge (`g4-logger`); the double-tap wait holds.
- **Offline.** All five tabs open and draw, Home and Nutrition with the copy in the first frame. A Library card whose
  page was never saved shows "This page needs a connection" in 120 ms, as a push, the picture leaving with its page, the
  Library tab lit and a Back link to the Library.
- **Saved data from `ec47b60`.** The only new saved key is the device-only food copy; it is not in a backup and the
  phone's version ignores it. The update check passes whole once it knows the key (S1).
- **VoiceOver, by the accessibility tree.** The corrected a11y check passes whole at both widths (S1).
- **Release 1 around Release 2.** The Release 1 final review's fix is still in place (`workout.js:746`).

## Check on the iPhone

1. The prototype's four questions (C4).
2. Tap a tab, then at once a button on the new page; tap two tabs quickly (S2).
3. A profile opened from Home, then its Back link: the picture leaves with the page, no fade in place (C1).
4. Edge swipe back from a profile and from Settings: no second move after the swipe.
5. Settings, Nutrition targets: the direction it comes from (C2).
6. Finish a workout: the moment, then a tab mid-moment.
7. Home and Nutrition after a tab change: the numbers are there at once, nothing jumps.
8. With Reduce Motion on: a tab, a profile, the logger, Edit on Program.
