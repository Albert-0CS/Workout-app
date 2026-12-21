# Feel Run 2, G3 review: the moves (`feel2-moves`, uncommitted on `fa9a335`)

Reviewer: Opus 5.5, extra-high effort, read only, 2026-12-21. Read: the brief (G3, owner's decisions), Feel Plan Release 2 ("One move per tap" to "How it is built"), the overseer's record (G3), `FEEL2_G3_NOTES.md`, the F4 notes and review, the full diff. Checks from a copy of `browser-checks-feel2-moves` on port 8513 (my probes `r1` to `r7` and shots in `/private/tmp/claude-501/s/965652555607/scratchpad/review-g3/`); server and browser stopped after.

**Result: 1 Must, 2 Should, 5 Could.** The moves follow the plan's table and numbers, the readout is off, saved data is untouched, the drawer keeps unsaved changes, and an interrupted move never leaves anything stuck. The Must is the matched picture's way back: each page decides alone whether to name its picture, and when only one does, a picture floats loose over the other page for the whole move, on paths used every day.

## Must

### M1 Each page names the picture alone: a loose picture floats over the page on common paths
- Where: `app-navigation.js:236-246` (the page left, `pageswap`), `:262-271` (`libraryPicture`, `profilePicture`), `:329-335` (the page arriving, `pagereveal`).
- What: the page left names its picture when it finds it; the page arriving names its own when it finds it. Neither knows what the other did. Old side only: the picture stays where it was and fades out over the arriving page while that page moves (the plan's own warning: "it lands nowhere"). New side only: the picture fades in standing still while its page slides.
- Seen (375×667, slow-motion shots in the scratch folder `shots/`):
  - A profile opened from Home, Program, Progress or the AI Coach, then its back link "Library": the Library opens anew at the top, so the card is out of sight. Old side only: the exercise's big picture lies over the list for 350 ms (`back-fresh-library-1500.png`).
  - A tag chip or joint action on any profile (Flat Bench Press → Triceps): same.
  - The two retired profiles (`assisted-dip.html`, `assisted-pull-up.html`) have no card: same on their back link.
  - Back to a Library the browser did not keep (Chrome with `--disable-back-forward-cache`, standing in for a phone short of memory): the list comes back scrolled, but the card's lazy thumbnail has not loaded at the first frame, so `libraryPicture` gives null even for the 6th card. Old side only (`nobfcache-back-mid.png`: the One-Arm Row picture lies across the next card).
  - An iPhone before iOS 26.2 (no Navigation API, simulated): the edge-swipe Back from a profile has no link tap, so the profile names nothing and the Library names its card. New side only: the card's picture fades in fixed while its card slides 30 % (`oldios-back-mid.png`). This is the Home Screen app's only Back.
  - The builder's check uses a top card of a filtered Library kept in the back/forward cache, so it passes all of this.
- Fix:
  1. The page left writes in its note whether it named the picture (`picture: true` in `feel-from`, after naming at `pageswap`); the page arriving names its own only when that is true. No note or no name: the plain move, no picture.
  2. When the page left named it and the page arriving cannot (out of sight, no card), mark `html[data-picture="alone"]` and send the lone picture out with its page, e.g. `html[data-picture="alone"]::view-transition-group(exercise-picture) { animation: picture-out-right var(--move-page) var(--ease-page) both; }` with `@keyframes picture-out-right { to { translate: 100vw 0; } }` (`translate` adds to the group's own `transform`), or at least a 100 ms fade.
  3. On the Library side, a card in sight whose thumbnail has not loaded is still named (`:266` drops `complete`/`naturalWidth` for the arriving side) with `data-picture="early"`: the profile's picture is carried into the card's box (the pseudo's `object-fit: contain` fits it).
  4. Cheaper, optional: the profile names its picture for the way back only when the Library is the entry returned to (`activation.navigationType === 'traverse'`, or the back link's `stepsBack()` > 0); a Library opened anew starts at the top.
- Add to `g3-moves.cjs`: the paths above; pass = never an `old(exercise-picture)` or `new(exercise-picture)` without the group's animation (see `r1-picture.cjs`, `r6-nobfcache.cjs`, `r7-oldios.cjs`).

## Should

### S1 The figure's marks lie under the moving picture and pop in at the end (grey cover on 11 profiles, line and dot on all)
- Where: `app-navigation.js:268-271` (`profilePicture` names `.profile-movement > img`), `styles.css:170` (the picture's layer above the page), `anatomy-rotation.css:218-232` (`.paint-cover`, a `mix-blend-mode: color` over the picture).
- What: only the `<img>` is named. The grey cover, the leader line and its dot are its siblings in the figure, so they stay in the page's own picture, under the moving one. During the push the 11 covered profiles show the cyan paint the tags no longer support, which turns grey at the end; on every profile the line and dot appear only at the end (and vanish first on the way back). Shots: `push-pullups-cover-3500.png` (cyan on both arms) against `push-pullups-cover-end.png` (grey, dot); `push-bench-3500.png` against `push-bench-end.png`. The overseer asked for this; the builder's check only reads the cover's `display` after the move.
- Fix: on the profile side, name the figure (`.profile-movement`), not its img. The cover, line and dot then move with the picture, and the blend stays inside the figure. Its box is the img's (`.profile-figure img { width: 100% }`); the action caption above it is overflow and comes along. Recheck the group's start and end sizes against the card's drawn picture, and take a mid-move shot of Pull-Ups.

### S2 `pageshow` clears the picture on fresh pages too, halfway through the move
- Where: `app-navigation.js:294` (`addEventListener('pageshow', clearPicture)`), its comment at `:293`.
- What: the comment is about a page kept for Back, but `pageshow` also fires on every fresh page, after `load`. Measured on a fresh profile: `pageshow` at 53 to 90 ms, the move ending at 417 to 465 ms. So the arriving picture loses its name, and `data-picture="early"` is dropped, mid-move. Chrome keeps drawing it (an element is tracked once captured); whether Safari does is unknown, and if it reads names again, the picture drops into the page mid-move. And if Safari fires `pagereveal` before `pageshow` on a kept page, this undoes the Library's arriving name (M1's old-side-only case).
- Fix: clear at `pageshow` only a kept page (`event.persisted`), and only a name given when it was left (note which side named it). `pagereveal` already clears first.

## Could
- **C1 The drawer ends on Done and Back only.** Save changes and Discard keep the editor open (notes, Decisions; `program-setup.js:1350`, `:1377`). The plan names Discard and Save changes as how it ends. Keeping Release 1's "the page stays where it is" is defensible (the save bar is the whole program's, also on the week and workout pages). Owner's call; raise it at the check-in. The rise uses the cover's 350 ms curve, not the sheets' spring (`sheet-motion.js:23`, response .25) that the plan's "Drawer: as built" points at. Fine; note it.
- **C2 A broken profile picture is matched on the way back.** `profilePicture` (`:268-271`) does not ask that the picture loaded, so its alt text is captured and shrinks over the card's title (`failed-picture-back-mid.png`). Ask `complete && naturalWidth` as on the Library side. Rare (offline, picture not saved).
- **C3 Taps during a move are lost.** In Chrome a real tap on Done 60 ms into the rise did nothing (the screen is the transition's picture until it ends). The plan accepts moves as films, but the glide (350 ms, was 300) now sets how long every tab change holds the screen. If a quick second tab tap is lost on the phone, a 300 ms glide shows no difference (the spring is within 1 % at 317 ms).
- **C4 Library filters and period switches.** The table's Fade row names them; they are not in the brief's G3 list and are not built. Lead to place them, or say they stay.
- **C5 Test gaps.** `g3-moves.cjs` lacks the M1 paths, the `early` path (hold the picture with `Fetch` and `Network.setBypassServiceWorker`, as `r3-edges.cjs` does), no Navigation API (`r7-oldios.cjs`), and a mid-move shot of a covered profile.

## Checked and fine
- Numbers: push and reverse 350 ms; the picture's group 350 ms on the page's curve; the glide's `linear()` samples are 1−(1+ωt)e^−ωt, ω = 2π/0.3, every 25 ms (.097, .282 … .995; within 0.5 % at 355 ms); tab fade 180 ms; the pill on the same spring; Reduce Motion: no picture, no pill, fades of 150 ms or less. Rerun here: `g3-moves` 159 ok, `f4-moves` 183 ok, `f4-zoom` 42 ok.
- Library → exercise and back, by the back link and by Back, when the Library was kept: the group runs from the card's drawn picture to the profile's and back (within 1.5 px); nothing left on either page.
- All 213 profiles (211 and the 2 retired): one movement picture each, in sight at the top at 375×667 (top 304 to 438 px) and 320×568 (324 to 458 px); each card's picture has the profile picture's shape (211 of 211 within 2 %); no page errors. The new click listener only notes links; no profile behaves differently.
- Interrupted: Back 100 ms into the push; Back twice 120 ms apart (lands on Home); Back then Forward 40 ms apart; Edit then Done 60 ms in; Done then Back 60 ms in. Never stuck, blank or doubled; `data-move`, `data-picture` and the inline sizes always gone after.
- A profile picture that fails or loads late on the push: `early` carries the card's picture to the end; the end is what the page shows without moves.
- Program's drawer: rises and lowers; a change made in the editor survives Done and Back mid-move and Forward; Save changes writes it (sets 4/3/3); the program otherwise byte for byte. A swipe inside Program skips its move through popstate's `hasUAVisualTransition` (prototype).
- Edge swipe: every `navigate` resets the flag in Chrome, a cross-document Back included (a stale `true` is not carried).
- Readout: off unless `?timing=1`; never on `*.github.io`.
- Old addresses: `history.html?view=body|workout|nutrition` (and `workouts`) open with the pill on the right button; the address keeps the view.
- Offline: no new file or key; `service-worker.js` re-stamped; `verify-project.cjs` PASS (page moves 13). The sizes and the pill are set through `element.style` (allowed by the Content Security Policy); no violations logged.
- Builder's decisions: covered profiles matched (right once S1 lands); the pill a CSS transition that can be caught mid-way (good); the drawer only for an existing program's editor (fine, see C1); the `navigate` flag the only swipe signal (right; old iPhones are a phone question).
- Merge: the `service-worker.js` stamp conflicts with G2 and G4 (overseer); re-stamp once.

## Try on the phone (only Safari can answer)
1. Library → an exercise: does the picture grow out of its card and land on the profile's, once, with the page? The back link: back into the card?
2. Program → an exercise → "‹ Library" (after M1's fix): the exercise's picture must not stay over the list.
3. Edge swipe from a profile to the Library: one move or two? On iOS 26.2 or newer, does the page's own move stay away? Which iOS is the phone on?
4. Pull-Ups (grey cover), after S1: no cyan flash on the arms during the move.
5. A profile never opened before, while offline: no loose picture, no alt text sliding.
6. The tab highlight: a spring (fast start, soft stop, no bounce)? The glass frosted for the 350 ms? A quick second tab tap: lost?
7. Progress: tap Body, Workout, Nutrition quickly: one pill, turning mid-way on the second tap?
8. Program → a workout → Edit: rises from the bottom over the dimmed page; Done drops it. Swipe back from the editor: one move, not two.
9. Reduce Motion: every one of these a short fade, no picture moving, no pill.
10. The readout is off now and the Home Screen app has no address bar: to time G1's 100 ms target, open the app in a Safari tab with `?timing=1`.

## Fix check (2026-12-21)
Only the changed lines (`app-navigation.js` picture code, `styles.css` picture rules, `g3-picture.cjs`, `cdp.cjs`), against each finding. Checks from a fresh copy on port 8513; server and browser stopped after. `verify-project.cjs` PASS (page moves 13); `g3-picture` 83 ok, with `CDP_NO_BFCACHE=1` 82 ok, with `OLD_IOS=1` 82 ok; `g3-moves` 159 ok; `f4-moves` 183 ok. My probes `r8-fixshots.cjs` and `r9-forward.cjs` (scratch `review-g3/fix/`).

**Ready: every Must and Should holds, no new fault that blocks. Two small leftovers (Could).**

| Finding | Result |
| --- | --- |
| M1 the two sides agree | Fixed. The note carries `picture` only when the page left named a loaded picture; the page arriving names its own only then, else `alone`. Seen: the back link to a Library opened anew is `alone` and the picture slides out right with its page (`fix-back-alone-mid.png`); Back to a kept Library matched; no Navigation API: Back names nothing. A card in sight not yet loaded is named with `early` (82 ok without the back/forward cache). |
| S1 the figure's marks | Fixed. The whole figure is named: mid-push on Pull-Ups the arms are grey and the dot is on the lats (`fix-push-pullups-mid.png`). Its caption ("Shoulder Adduction") now rides along with the picture, small, and lands in place: fine. |
| S2 `pageshow` on fresh pages | Fixed for fresh pages: on a fresh profile `pageshow` (69 ms) leaves the name and the move runs to its end. |
| C2 a broken picture | Fixed (`pictureLoaded` on the side left). |
| `cdp.cjs` | Only an opt-in flag (`CDP_NO_BFCACHE`); without it the browser starts as before, so no other check is weakened. |

Leftovers (Could, not blocking):
- **F1 A lone picture on a push disappears.** `styles.css:168` puts it under the pages (z-index -1), but the page left is opaque there (the card's own background is drawn where the picture was), so the card shows no picture for the move (`fix-push-alone-mid.png`, the figure hidden to stand in). Reached by Forward to a profile left scrolled down (`r9-forward.cjs`: push, `alone`) or an offline fallback page. Accept, or let it fade out above in 100 ms instead.
- **F2 S2's second half.** `pageshow` (`app-navigation.js:304`) still clears when `leftPicture` is true, and `pagereveal` (`:305`) does not reset it. If Safari fires `pagereveal` before `pageshow` on a kept page (Chrome does not: `pageshow` first), the Library's arriving name is taken and the profile's picture is left alone, unmoved. One line: `leftPicture = false` after `clearPicture()` at the top of `pagereveal`. Phone list item 1 shows it if it happens.
