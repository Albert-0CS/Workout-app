# Feel Run 2, G3: the moves (branch `feel2-moves`, from `fa9a335`, not committed)

Brief: vault `Vision Board/5 Notes/Feel Run 2 Brief 2026-12-21.md` (G3); spec: `Feel Plan.md`, Release 2, "One move per tap".
Port 8503. Checks copy `~/Projects/Workout-app.tools/browser-checks-feel2-moves`. Built 2026-12-21.

## What is built, and where
| Piece | Files |
| --- | --- |
| Library → an exercise: a push with the picture matched, and back (back link and browser Back) | `app-navigation.js` (`matchesPicture`, pure and exported; `libraryPicture`, `profilePicture`, `namePicture`, `clearPicture`; pageswap names the old side, pagereveal the new), `styles.css` (`::view-transition-group(exercise-picture)`, `data-picture="early"`) |
| Tab highlight glide on a spring (response 0.3, no bounce) | `styles.css` (`--spring-glide`, a `linear()` sampled from 1-(1+wt)e^-wt, `--move-glide` 350 ms) |
| Progress switch: one pill that glides to the button pressed | `progress-page.js` (adds `.history-views-pill`, sets `--pill`), `styles.css` (foot, "The Progress switch's pill") |
| Home cards that lead to a tab: tab fades | Already so by the depth rule (Home 0 → Progress/Program 0); tested in `tools/test-page-moves.cjs` and in the browser |
| Program's Edit as a drawer: rises over the workout's page, lowers on Done / Back | `program-setup.js` `stepMove` (rise to `day`, lower from it; not in a new program's setup) |
| The readout off by default, on with `?timing=1` (for the session), off again with `?timing=0` | `app-navigation.js` |
| Edge-swipe Back: the page's move is skipped when the browser animated the change (`hasUAVisualTransition`) | `app-navigation.js`: the old page's `navigation` `navigate` event gives the flag; pageswap skips its transition, the note carries `ua`, pagereveal skips (`pageMove(..., { uaVisual })` gives `'none'`) |
| Tests | `tools/test-page-moves.cjs` (13, three new: uaVisual, Home cards, matchesPicture) |
| Offline fingerprint | `service-worker.js` re-stamped (`stamp-offline.cjs`) |

No new script or stylesheet, no new storage key. The pill and the picture use `element.style` only (CSP allows it).

## How the matched picture works
- Library side: the card's picture (`.exercise-result > img`, `object-fit: contain` in its box) is given its drawn size and centring margins for the move (laid-out size, `offsetWidth`, so a pressed card's .98 scale is kept as a transform), then named `exercise-picture`. Profile side: `.profile-movement > img`. Only in sight, only for push / reverse between the Library and a profile, never under Reduce Motion.
- If the profile's picture has not loaded by the first frame, `html[data-picture="early"]` keeps the card's picture shown to the end and hides the empty new one.
- Names and sizes are cleared at the end of the move, at `pageshow` and at the next `pagereveal` (a page kept for Back).
- The bars stay over the picture: `::view-transition-group(*)` z-index 2, root auto, the picture 1.
- Profiles with a `.paint-cover` are matched too: the Library's thumbnail already shows the picture uncovered; the cover shows after the move.

## Decisions
- Profiles with a `.paint-cover` (11) are matched like the rest (first built as not matched, changed the same day; overseer round 2 saw the older code): a lone old picture left on the Library side looked worse, and the card's thumbnail is uncovered anyway. Code, comment, notes and `g3-moves.cjs` (Pull-Ups) agree.
- The tab highlight already glided in the prototype (300 ms `--ease`); now on the plan's spring, 350 ms (when it settles within 0.6 %).
- The pill is a CSS transition, not a view transition: it can be caught mid-way (a second tap retargets it) and needs no snapshot. Under Reduce Motion there is no pill: the pressed button's own fill fades in 150 ms.
- The drawer is only for an existing program's day editor; a new program's setup keeps its step slide. Discard redraws in place (no move), Save changes stays (as before).
- `navigate` for a cross-document change with `hasUAVisualTransition` is the only signal; without the Navigation API (iPhones before iOS 26.2) nothing is known and the move plays as before. Only the phone can say if the move plays twice there.

## Checks (2026-12-21)
- `verify-project.cjs`: PASS (all suites, incl. test-page-moves 13).
- New `g3-moves.cjs` (159 ok, 375 and 320 with touch, and Reduce Motion at 375): the picture group starts at the card's drawn picture (size and place) and ends at the profile's, 350 ms with the push; back link and Back match it back into the card; nothing left on either page after; a covered profile; the glide 350 ms on `linear(`; Home → Program card a fade with the glide (the Progress card was hidden with no history: covered by the unit test only); the pill sits on, travels to and ends on the pressed button, address keeps `?view=`, `?view=nutrition` opens on it; Edit rises (page-in-bottom 350 ms, page-dim), Done lowers, Forward rises, Back lowers; the saved program byte for byte; a change with `hasUAVisualTransition` skipped, without it a push; Reduce Motion: no picture group, no pill, no slide, fades ≤150 ms. Screenshot `g3-pill-body-375.png`.
- `f4-moves.cjs` updated for the readout's new default (183 ok); `f4-zoom` 42 ok, `f1-program-tab` 180 ok, `ux-return` 91 ok, `nds-tabs` and `s-history` PASS. Server on 8503 stopped. Fingerprint re-stamped last (`65d5969d81`), verify PASS after it.
- Not exercised in the browser: the `data-picture="early"` path (the profile picture always loaded in time on localhost).

## Only the phone can answer
- Whether Safari honours the matched picture (cross-document view-transition names) and the `linear()` spring.
- Whether the edge swipe still plays twice on iOS before 26.2 (no Navigation API there).

## Fix round (2026-12-21, `planning/FEEL2_G3_REVIEW.md`)
- **M1** The two sides now agree. The page being left writes `picture: true` in its `feel-from` note only when it named its picture (`leftPicture`; only a picture that has loaded, which also covers C2). The arriving page names its own only then. If it can't (card out of sight, Library opened anew, no card for the 2 retired profiles), it sets `html[data-picture="alone"]` and the lone picture leaves with its page. On the way back it goes out to the right (`picture-out-right`, `translate` added to the group's own place). On a push it goes under the new page, drifting 30 % and dimming (`picture-under-left`, z-index -1). A card that is in sight but whose thumbnail hasn't loaded is still named, with `data-picture="early"`. Without the Navigation API, Back names nothing (the profile can't know where it goes), so it is a plain move.
- **S1** The profile names the whole `.profile-movement` figure, so the grey cover, leader line and dot move with the picture (mid-move shot `g3-pullups-mid-375.png`: grey arms, dot in place).
- **S2** `pageshow` clears only a page restored from the back/forward cache that had named its picture (`event.persisted && leftPicture`).
- **C2** done (above). C1, C3, C4 left for the lead or the owner; C5 is covered by `g3-picture.cjs`, except the hold-the-picture `early` path on a push.
- New check `g3-picture.cjs` (375 and 320). It fails if any picture is drawn without its group moving for 350 ms. Paths: back link from a profile opened from Home, Program and Progress; a tag chip; both retired profiles; Back from the 6th card; Forward. Runs: plain 83 ok; `CDP_NO_BFCACHE=1` 82 ok (Back matched with `early` at 375); `OLD_IOS=1` 82 ok (Back: no picture). `cdp.cjs` in the checks copy gained the `CDP_NO_BFCACHE` flag. `g3-moves.cjs` now compares against the figure's box.
- Re-stamped `service-worker.js`.

## Fable fix round (2026-12-21, `planning/FEEL2_G3_REVIEW_FABLE.md`)
- **S1** `pageswap` clears any earlier name first (`clearPicture()` before `leftPicture = false`): a change that never happened (a card, then a tab as the page is left) or a move still arriving leaves nothing in the browser's picture of the page. `g3-picture.cjs`: card then Home tab (two `pageswap`s) gives Home no picture. Against the old code the same check fails (Home got the card's picture).
- **S2** `lastLink` is used once: cleared at the end of `leaving()`. `g3-picture.cjs`: Home → Library → card → Back → Back (about 3 s after the tap) gives Home no picture; under `OLD_IOS=1` the old code fails it.
- **C1** Safety net in `styles.css`, keyed on `::view-transition-old(exercise-picture):only-child` (an old picture with no new one, so a real match, `early` included, is never touched), not on `data-picture`: on the way back it goes out right with its page; on a push it drifts and dims with its page; on any other move it fades in 80 ms where it is. The old `data-picture="alone"` group rules are folded into it (the attribute stays as a mark). Unit test in `test-page-moves.cjs` (14); `g3-picture.cjs` names a card's picture by hand on a Library → Home change: it fades in 80 ms.
- **C2** `note.write` returns whether it wrote; if the `feel-from` note is refused, the page left un-names its picture in the same `pageswap`. `g3-picture.cjs`: storage refusing `feel-` keys, Library → card: no picture.
- **C3** A lone picture on a push is above the pages now (no z-index -1): it drifts -30vw and dims with its page and is gone in 80 ms, before the page coming on top reaches it (at 375 and 320 the incoming edge meets the drifting thumbnail at about 85-110 ms). `g3-picture.cjs`: Forward to a profile left scrolled down: `picture-under-left` 350 ms plus `picture-gone` 80 ms.
- **C4** Real: a new program's day left straight for the list (a jump back in history, `openAddress`) lowered like a drawer, as `go()`/`openAddress` reset the mode before `stepMove` read it. `stepMove` now takes the mode before the change (rise reads the mode after, lower the mode before). `g3-moves.cjs`: new setup → a day (no rise) → `history.go` to the list: no `lower` (old code: `lower`).
- Checks: `verify-project.cjs` PASS; `g3-picture` plain 135 ok, `CDP_NO_BFCACHE=1` 132 ok (Forward to a profile left scrolled down matched: a fresh page shows at the top first), `OLD_IOS=1` 120 ok; `g3-moves` 168 ok (C4 at 375, 320 and under Reduce Motion); `f4-moves` 183, `f4-zoom` 42, `f1-program-tab` 180 ok. Port 8503, one headless browser, stopped after. Fingerprint re-stamped last (`9e3f5a8641`), verify PASS after it.
