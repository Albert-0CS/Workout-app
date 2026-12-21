# Feel F4 review: the Release 2 prototype (branch `feel-proto`)

Reviewer: Fable, high effort, 2026-12-21. Read only: no app file edited, nothing committed.
Reviewed: the uncommitted F4 changes on the open merge of `feel-program` (`e7a6619`): `git diff e7a6619` for the files F1 touched, everything else against `ec47b60`.

**Verdict: safe to put on the phone. Fix the one Must first, or the readout cannot be seen where the plan asks for it.** 1 Must, 6 Should, 11 Could.

## What was run
- `tools/test-page-moves.cjs`: 8 pass. `tools/verify-project.cjs`: passes except `test-coach-ai`'s clock failure (known, also on `ec47b60`).
- The builder's browser checks from a copy, on port 8456: `f4-moves`, `f4-burst`, `f4-zoom`, `f1-program-tab` all PASS.
- 23 faults put into the depth rule by hand (scratch copy): the unit tests caught 17. The six that got through are in Could 2.
- My own probes (headless Chrome 159, touch, 375 px): moves from a profile, taps during a slow page, the old page while it waits, the zoom's catcher over time, late taps on the zoom, a caught zoom on a scrolled page, Back twice during a zoom, a tab tap during a zoom, the readout with a 40 ms and a 200 ms finger hold, the pressed state on a scroll, the app over plain http on a non-local name (as the phone gets it), and the serve command's paths.
- Not measured: anything on an iPhone or in Safari. Findings that rest on iPhone behaviour say so.

## What holds (checked, no finding)
- **No saved data.** The prototype writes only `sessionStorage` `feel-from`, `feel-timing`, `feel-timing-log`. Nothing new in `localStorage` or IndexedDB; the zoom left saved data the same byte for byte (builder's check).
- **Nothing sticks.** With the next page held back 5 s (no offline worker, as on the phone), the old page kept running, the pressed tab let go after 1 s, and a tap on another tab went there. With `app-navigation.js` or `styles.css` held 6 s the page arrived with a plain change and worked. `data-move` was always cleared. The zoom ends by a 1.2 s timer even if no frame is drawn, and at once on a page change.
- **Back, links, old addresses.** Browser Back, the back links, Back through the logger, `history.html?view=body`, a tab tap in the middle of a zoom and Back after it: all right.
- **Plain http on a non-local name** (not a secure context): no offline worker, every page loads, a set is logged and saved, no errors. The notes' claim holds.
- **Older browsers.** The new code is all inside listeners that never fire, or rules that are dropped; no page transition means today's plain change. Read, not run (Chrome would not turn the feature off).
- **Numbers.** Push, reverse, rise, lower 350 ms, no bounce, the page underneath 30 % and dimmed; tab fade 180 ms; highlight glide 300 ms; zoom spring response .38, no bounce, can be caught; burst 400 ms, starts with the tick, never moves the row, once per exercise; Reduce Motion: 150 ms fades, no slide, no glide, no zoom. The tab bar and the workout bar do not slide. Nothing new sits between a tick and the next set.
- **Serve command.** Runs only while the owner runs it, in the foreground. Paths outside the checkout are refused (`..`, encoded `..`, absolute, another worktree: 400 or 404). No folder listings, GET and HEAD only, no symlinks in the tree. What it does expose is in Should 6.

## Must

### M1. The readout cannot be turned on in the Home Screen app
`planning/FEEL_F4_NOTES.md:37`, `app-navigation.js:145-148`, `manifest.webmanifest` (`start_url`).
- The notes say: open `http://<address>:8444/?timing=1` in Safari, Add to Home Screen, open the icon. The page has a manifest with `"start_url": "./index.html"`, and an iPhone opens a Home Screen app at the manifest's start address, not at the address Safari was on. The Home Screen app also has its own, empty `sessionStorage`. So the app opens with no `?timing=1` and no flag, and it has no address bar to type one.
- Result: no readout in the one place the plan asks for the number ("opened as a Home Screen app, not a Safari tab"). The owner's trial cannot answer prototype question 1. Sample data (`?preview=sample`) is out of reach the same way.
- Basis: read from the manifest and how iOS treats `start_url`; not tried on a phone.
- Fix (either): on this branch, turn the readout on by default when the page is not on the live host (`location.hostname !== 'albert-0cs.github.io'`), with `?timing=0` still turning it off; or add two plain links on About ("Tap timing on", "Sample data") so both can be reached from inside the app.

## Should

### S1. From an exercise profile, the logger slides in from the left instead of rising
`app-navigation.js:104`; asserted as right by `tools/test-page-moves.cjs:58`.
- `pageMove` gives `reverse` for any profile to the logger. That is right only when the profile was opened from the logger. Measured: Library → a profile → **Log this exercise**: `reverse`. Library → a profile → **"+"**: `reverse`. Profile → the running workout's bar: `reverse`.
- The owner's decision is that the logger rises as a full cover from "+", Home and the workout's bar. Starting a workout from a profile now reads as going back.
- Fix: `reverse` only when the profile sits on the logger. The profile knows it at `pagereveal` (the page it came from was a cover); keep that in a variable and write it into its own leaving note (`overCover`), next to `cover`. `pageMove(profile, logger, { overCover })` gives `reverse`, otherwise `rise`. Change the test to both cases.

### S2. For about 300 ms after a card looks open, a tap on its page closes it
`program-setup.js:245` (`WHOLE = 1000`), `:292-296`.
- The catcher stays until the spring is within 0.04 % of its end. Measured: the catcher is up 634 ms; the page is within 12 px of whole at 300 ms and within 2 px at 420 ms. A tap on **Edit** at 300, 420 and 520 ms after the card tap went Back to the program each time.
- So the first thing a quick user taps on the opened page undoes the open. A catch is meant for a move still in flight.
- Fix: end the move once it is within about 3 % of its target (call `settle()` from `onUpdate`, about 320 ms in). The last 3 % cannot be seen; the catcher then lives as long as the move looks alive.

### S3. The still copy sits 24 px higher than the page it copies
`program-setup.js:249-259`, `styles.css:454` (`main { padding-block: … }`).
- The copy is a `div` with `main`'s classes, so rules written for the `main` tag do not reach it; its top padding is missing. Measured: cards at 176, 254, 332 px before the tap are at 152, 230, 308 in the copy, at the top of the page and scrolled.
- On open, the program underneath jumps up 24 px on the first frame. On close, the page on top jumps up 24 px before it shrinks. It shows in the builder's own `f4-zoom-mid-375.png` ("All programs" at 71 px, not 95) and will show in the slow-motion recording.
- Fix: copy the padding (`copy.style.padding = getComputedStyle(node).padding`), or make the copy a `main` element (it is already `aria-hidden` and `inert`).

### S4. A card caught while opening on a scrolled program lands somewhere else
`program-setup.js:180` (`scrollIntoView({ block: 'center' })`), `:224-228`, `:330`.
- Measured at 375 × 560 with the page scrolled to 296 px and the last card at 36 px: tap the card, touch at 120 ms. During the move the page on top scrolls to 42 px (the browser restores the old entry's scroll on a page of another height). At the end the program is drawn at 126 px with the card at 206 px: a 170 px jump against the still copy that was on screen.
- A plain Back after a full open is fine (ends at 296 px). Only the caught move is wrong, and being catchable is the reason this move is a spring.
- Fix: note `scrollY` in `zoom.open` before drawing; when a reversed open ends, restore that position instead of centring the card. Set `history.scrollRestoration = 'manual'` for the length of the zoom so the page on top does not shift.

### S5. The readout counts how long the finger rested
`app-navigation.js:160` (start at `pointerdown`), `:203`.
- It measures touch-down to the first animation frame after the new page's move is ready. A page change starts when the finger lifts, so the hold is in the number. Measured: 40 ms hold: 123 to 129 ms; 200 ms hold: 269 to 329 ms; same pages.
- The plan's target is 100 ms and a tab that misses "is made lighter". A real tap rests 60 to 120 ms, so every tab will miss by the hold alone and the reading cannot say whether the page is heavy.
- It also reads about one frame late (the frame after the first), which is fine once said.
- Fix: also note the lift (`click` on the tab). Show the time from the lift as the main number and the hold beside it: `Home 86 ms (+ 70 held)`. Write in the notes what each means.

### S6. The serve command serves more than the app, and one request stops it
`tools/serve.cjs:11-21`, `:33`.
- With `HOST=0.0.0.0` anything on the Wi-Fi can read every file in the checkout: `/.git` (200: the Mac's folder path with the owner's user name), `/.gitignore`, `/AGENTS.md`, `/CLAUDE.md`, `/planning/*.md`, `/tools/*`. No secrets are among them (no `.env`; the remote address has no token), so this is small, but it is not "only the app files".
- `GET /index.html%00.png` makes `fs.stat` throw and the server exits (seen: `ERR_INVALID_ARG_VALUE`, process gone). Old fault, harmless on 127.0.0.1; on the Wi-Fi any device can end the trial.
- Fix: refuse a path with a part that starts with `.`, a NUL, or (when `HOST` is not this computer) one under `planning/`, `tools/`, `archive/` or ending `.md`; wrap the `fs.stat` call in the existing `try`.

## Could

1. **Back twice during a zoom** (`program-setup.js:213`): the list is drawn inside the closing clip and fades to nothing, then appears at the end with no reverse push. It ends right. Fix: `zoom.settle()` before `openAddress()`.
2. **Test gaps in the depth rule.** These faults passed the tests: a profile at depth 3; `offline.html` at depth 1; the `#` part not removed; `?summary=` with no value; the same-page check removed; the same-page check skipped for a leaving cover. The wiring (`openedAt`, the 5 s freshness, the note) has browser checks only.
3. **About ⇄ AI Coach is a fade**, though the Coach's back link then says "About". With the Coach at depth 3 every page that links to it pushes and its two links out (Settings, Home) reverse. The lead ruled depth 2; raise only if it looks wrong on the phone.
4. **A scroll that starts on a row presses it** (`app-navigation.js:154-164`, `styles.css:915`): the row goes lighter and to 98 % until the finger has moved 16 px. The iPhone's own lists wait a moment before showing a press. Tabs should stay instant; rows in a scrolling list could wait about 80 ms. Look on the phone first.
5. **A stale tap in the readout** (`app-navigation.js:160`, `:199`): touch a tab, slide off, then reach that tab's page by an edge swipe: one huge reading. Clear `lastTap` on `pointercancel`, and drop a tap older than 5 s.
6. **Eleven extra pictures per page change** (`styles.css:292-302`): each tab's icon and label is its own picture so the fill can glide under them. Each costs time before the first frame. Try the fill as a pseudo-element of the tab (one picture) and compare with the readout.
7. **`data-move` can be cleared by the wrong move** (`app-navigation.js:194-196`, `program-setup.js:351-354`): arrive on Program by a reverse push and tap "All programs" within 350 ms; the first move's end removes the second's mark, which then fades. Rare. Compare by a token, not the move's name.
8. **The printed address is `http://0.0.0.0:8444/`** (`tools/serve.cjs:34`), which is not what to type. Bind to the Mac's Wi-Fi address instead of every interface, and print it.
9. **If Safari ignores `html[data-move]` set at `pagereveal`** (the builder's open point): also add the move to `event.viewTransition.types` and select with `:active-view-transition-type()`.
10. **The readout box covers Home's gear.** Taps pass through it, but the gear cannot be seen. Move it to the top left or make it one line.
11. **The burst can show again after a reload** (`workout.js:66`). It could be worked out from the workout's own sets (was an earlier set in this exercise already a best?), with no new storage.

## Try on the phone
(Updated after the fix check, 2026-12-21.)
Start: `HOST=0.0.0.0 PORT=8444 node tools/serve.cjs` in the worktree; stop it with Ctrl+C when done. When adding to the Home Screen, name the icon "Feel test" so it is not mistaken for the real app.

1. **Readout there?** Open the Home Screen icon. A small dark box should sit at the top left, under the top bar, headed "Lift to first frame (+ finger held)". It lies over the page's title; taps go through it. If it is missing, tell the lead.
2. **Tabs.** Tap each tab five times. Note the box's numbers: the first is from lifting the finger to the first frame (the plan's 100 ms target), `+… held` is how long the finger rested. The first tap after the phone was locked may not be counted. Does the fade feel instant, and does the highlight glide? Once more in Low Power Mode.
3. **Push.** Home → gear → About, then Back twice. Does the page slide over and the old one stay dim underneath? Is the tab bar's glass still frosted while it moves, or does it flash clear?
4. **Edge swipe.** On About, swipe from the left edge. Does the page move once, or twice?
5. **Logger.** "+" from Home: does it rise from the bottom? Tap a tab: does it drop away? Then Library → an exercise → "Log this exercise": it should rise too (S1, fixed), and Back should drop it away to the exercise.
6. **Program card.** Tap a card; touch it again part-way: does it turn back smoothly? Tap a card and then Edit at once: Edit should open (S2, fixed). The page behind the card should not jump at the start (S3, fixed). Scroll down, tap the last card and touch it part-way: the program should end where it was; the page on top may still twitch once (fix check, F2).
7. **Scroll.** Scroll the Library starting with the finger on a row: the row should no longer flash. Tap a row: does the press still show soon enough?
8. **Burst.** Log a set heavier than last time: a short flash on the row, and the next set's boxes stay free.
9. **Settings → Nutrition targets.** The Nutrition tab comes in from the left. Right or odd?
10. **Home's food card.** After any move to Home, do the food numbers pop in late?
11. **Reduce Motion** (Settings → Accessibility → Motion): every move is a short fade, nothing slides.
12. Record the screen for steps 3 to 6 so the lead can step through it.

## Fix check (2026-12-21, round 3)
Only the changed lines, against each finding. Rerun on port 8456 from a fresh copy of the checks: `f4-moves` PASS, `f4-zoom` PASS; `test-serve` 4 pass, `test-page-moves` 10 pass; verify passes except the known `test-coach-ai` clock failure. My own probes rerun for S1 to S5, Could 1 and 4, and the serve command's paths. Server and browsers stopped.

**All of M1 and S1 to S5 are fixed. S6 is fixed but for one hole (F1). Two small leftovers, no new Must.**

| Finding | Result |
| --- | --- |
| M1 readout in the Home Screen app | Fixed. On by default off `*.github.io`, never on the live host; `?timing=0` hides it for the session. The box is at the left under the top bar (4, 56 to 227, 142 at 375 px); Home's gear is clear. |
| S1 logger from a profile | Fixed. Measured: profile → "Log this exercise", "+", workout bar: `rise`; Back to that profile: `lower`; a profile opened on the logger → back link, or a tab: `reverse`. |
| S2 late tap closes the card | Fixed. Catcher up 300 ms (open) and 334 ms (close), was 634. A tap on Edit at 330, 400, 520 ms opens the editor; at 150 and 250 ms it still catches, as it should. |
| S3 copy 24 px high | Fixed. Copy and page match to the pixel, at the top and scrolled, open and close. |
| S4 caught open on a scrolled page | The end is fixed (scroll 296 → 296, card 36 → 36). The page on top still shifts during the move: F2. |
| S5 readout counts the hold | Fixed. 40 ms hold: 90 to 107 ms `+43`; 200 ms hold: 100 to 127 ms `+204`. The header and the notes say what each number is. |
| S6 serve command | Dot files, `planning/`, `tools/`, `archive/`, `.md`, control characters, bad escapes, `..`: all 404, and the server stays up (`%00`, a 5,000-character path, a bare `GET *`). One hole: F1. |
| Coulds 1, 4, 5, 7, 8, 10 | Done and checked: Back twice during a zoom brings the list with its reverse push; rows press after 80 ms and not at all on a scroll; a tap older than 5 s or turned into a scroll is dropped; each move clears only its own mark; the Mac's addresses are printed. Could 2: the six faults that got through are now tested. |
| Saved data | Nothing written: `localStorage` empty after every flow, `sessionStorage` holds only `feel-*`, the Program's saved data byte for byte the same after the zoom probes. |

### F1 (Should, one line). `tools/` and `planning/` are still served under another capital
`tools/serve.cjs:22` (`closed.has(parts[0])`).
- The Mac's disk ignores capitals in names; the check does not. Measured: `/Tools/serve.cjs` 200, `/TOOLS/verify-project.cjs` 200, `/Tools/exercise-ids.lock.json` 200. `/Planning/…` and `/Archive/…` are open the same way for files that are not `.md` (`planning/coach-preview.html`, the `.patch`).
- Nothing secret is there, and dot files and notes stay closed (they are matched without regard to capitals). But "the app's files only" is not yet true.
- Fix: `closed.has(parts[0].toLowerCase())`, and one more line in `tools/test-serve.cjs` (`/Tools/serve.cjs`, `/PLANNING/x.html`).

### F2 (Could). A caught open still moves the page on top once
`program-setup.js:304-305` (`history.scrollRestoration = 'manual'` in `start`).
- The setting belongs to one history entry. It is set after the workout's entry is made, so it lands on that entry; the program's entry, the one gone back to, is still `auto`, and the browser restores its scroll on the shorter page. Measured: at 205 ms the page on top jumps from 0 to 42 px for the rest of the move. The workout's entry is also left `manual` afterwards (seen after Forward).
- Fix: set it in `zoom.open` before the page is drawn (the new entry inherits it), or drop it and pin the scroll in `reverse()` (`scrollTo(0, 0)` on the next `scroll` event while the zoom runs).

### Notes for the lead (no change asked)
- The readout is now on for every page not on `*.github.io`, so also on 127.0.0.1 in every browser check and screenshot of this branch. Take the default out before Release 2 proper is built on it.
- The first tab tap after the phone was locked may be dropped: the page's clock stops while the phone sleeps, so the tap looks older than 5 s. A missing count, not a wrong one.
- `docs/` is served (README pictures only).
