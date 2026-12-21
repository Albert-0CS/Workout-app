# Feel F4: Release 2 prototype (branch `feel-proto`, not merged)

Spec: "Release 2" in the vault's `Vision Board/5 Notes/Feel Plan.md`; brief: `Feel Run Brief 2026-12-21.md`.
Built 2026-12-21 from `ec47b60`. Not committed. The Program card zoom is not in this round (it needs F1's cards).

## What is built, and where
| Piece | Files |
| --- | --- |
| Depth rule `pageMove(from, to, { leavingCover })` and `pagePlace` (exported for Node) | `app-navigation.js` |
| Its tests, registered in verify | `tools/test-page-moves.cjs`, `tools/verify-project.cjs` (2 lines) |
| Wiring: `pageswap` notes the page being left (sessionStorage `feel-from`), `pagereveal` sets `<html data-move>` | `app-navigation.js` |
| The moves (push, reverse, fade, rise, lower), Reduce Motion as 150 ms fades, tab highlight glide | `styles.css` (top "One move per tap", and the phone tab bar block) |
| Pressed at touch-down (`.is-pressed`, held until the next page shows, at most 1 s) | `app-navigation.js`, `styles.css` (foot) |
| Set-row burst for a new best | `workout.js` (`bursts`, `loggedRow`), `workout.css` |
| `?timing=1` readout | `app-navigation.js`, `styles.css` (foot) |
| `HOST`/`PORT` for the local server | `tools/serve.cjs` |
| Offline fingerprint | `service-worker.js` (re-stamped) |

### Depths and moves
- Depth 0: the five tabs (and offline.html). 1: Settings, a finished workout's summary (`workout.html?summary=`; lead's ruling). 2: About, the AI Coach, every exercise profile.
- Deeper: push. Shallower: reverse. Same depth or same page at another address: fade.
- The logger (`workout.html` without `?summary`) is a cover: from any page it rises, back to any page it lowers. A profile from the logger is a push on top, its way back a reverse.
- A logger that turned into its summary in place (finishing replaces the address) still leaves as a cover (`leavingCover`, from the page's own note).
- The move uses the address the page was opened at (`performance` navigation entry), not one the page rewrote while loading (Progress adds `?view=`, the logger drops a summary it cannot find).
- Where the note is missing, Chrome's and iOS 26.2's `navigation.activation.from` is used; else a plain fade.

### Numbers
Push/reverse/rise/lower 350 ms, `cubic-bezier(.32, .72, 0, 1)`, no bounce; the page underneath moves 30 % and dims to `brightness(.6)`; a soft shadow on the moving edge. Tab fade 180 ms; highlight glide 300 ms (`--ease`). Unknown: 150 ms fade. Reduce Motion: every picture fades 150 ms, no group moves. Burst 400 ms.

## Trying it on the iPhone (over this Mac's Wi-Fi)
```
cd ~/Projects/Workout-app.worktrees/feel-proto
export PATH="$HOME/.nvm/versions/node/v26.15.0/bin:$PATH"
HOST=0.0.0.0 PORT=8444 node tools/serve.cjs      # Ctrl+C to stop
ipconfig getifaddr en0                          # the Mac's address, e.g. 192.168.100.169 on 2026-12-21
```
On the iPhone, same Wi-Fi: Safari → `http://<that address>:8444/` (the server prints it) → Share → Add to Home Screen (name it "Feel test"), then open it from the Home Screen icon. The readout is on by default there (round 3). macOS may ask once to allow incoming connections for node. The server serves the app's own files only (no `.git`, `planning/`, `tools/`, `archive/`, notes) and survives bad paths.
- It is a different address from the live app (`albert-0cs.github.io`), so it has its own, empty storage: the live app and its saved data are never touched. Plain http on a local address is not a secure context, so no offline worker installs: every open loads this branch fresh.
- Sample data to look at: `http://<address>:8444/index.html?preview=sample`, or log a test workout in it (it stays in that address's storage only).
- If the phone cannot reach the Mac (guest Wi-Fi, client isolation): the fallback is a separate preview folder on Pages, which needs the owner's yes (it is a push).
- `?timing=0` hides the readout for the session and clears it; `?timing=1` shows it again. It is never on at the live host (`*.github.io`).

## The readout (`?timing=1`)
Box at the top right, one line per tab: last tap-to-first-frame, median and count. Measured from touch-down on the tab (pointerdown) to the first animation frame after the new page's transition is ready (or after it shows, where there is no transition). Kept in sessionStorage (`feel-timing`, `feel-timing-log`, last 60), so it is gone when the app is closed. The tabs only: other links are not timed.

## Checks (2026-12-21)
- `tools/verify-project.cjs`: passes except `test-coach-ai` (the clock failure, also on `ec47b60`; the lead fixes it at merge). `test-page-moves.cjs`: 8 tests pass (every pair of 19 addresses gives one of the five moves, and the way back gives the opposite one).
- New browser checks in `browser-checks-feel-proto`: `f4-moves.cjs` (167 ok, 375 and 320, touch taps: tabs fade 180 ms with the glide, Library → profile push and its back link reverse, Home → Settings → About pushes, browser Back reverses, Home → summary push and back, "+" → logger rise, logger → tab lower, Back through a cover, `history.html?view=body` opens Body, Reduce Motion: no slide, all ≤150 ms, nothing of the prototype in localStorage) and `f4-burst.cjs` (starts on the tick's animation start time, ≤400 ms, row never moves, clipped to its cell, once per exercise, calm under Reduce Motion). Screenshots: `f4-push-mid-375.png` / `-320` (frozen at 175 ms of 350), `f4-burst-375.png`.
- Existing checks, all pass: nds-tabs, ux-bars, ux-return, s-start, s-history, ux-structure, s5-flows, s-logger-redesign, d2-logger-coach, ux-sheets.
- Headless Chrome tap-to-first-frame, medians of 5 (M-series Mac, no GPU, includes a 40 ms touch hold): Home 147, Nutrition 107, Progress 149, Program 121, Library 139 ms. A rough guide only; the phone's numbers decide.

## Decisions
- About, the AI Coach and profiles are depth 2 (the plan's table had the Coach at 1): the Coach is opened from a Settings row and the plan lists Settings rows as pushes. About → AI Coach (a link in About's text) is then a fade.
- Settings' goal rows open the Nutrition tab with a sheet: by the rule that is a reverse push (1 → 0). Left as the rule says; worth a look on the phone.
- The empty logger opens its exercise picker as soon as it has risen; unchanged.
- The tab highlight glides as its own picture: the current tab's fill is named `tab-glide`, each tab's icon and label have names of their own (phone layout only), so the icons stay crisp over the moving fill.
- Pressed state is a class set on pointerdown, because `:active` ends with the touch, long before the next page shows; a scroll lets go of it.
- Burst once per exercise per workout is kept in memory only (no new storage), so a reload mid-workout may show one more.
- sessionStorage holds the page note and the readout; it is not saved data (gone when the app closes, never in a backup). Release 2 proper may prefer `navigation.activation` only, once iOS 26.2 is the floor.

## Only the phone can answer
1. Tap to first frame per tab on the owner's iPhone (also in Low Power Mode).
2. Whether the edge-swipe Back plays twice (Safari's own swipe animation plus the page's reverse push).
3. Whether the glass holds for the 350 ms move (headless Chrome runs without a GPU; the frozen half-way screenshot shows the bar in place).
4. Whether Home's food card still pops in after a move (expected: yes; the food-number copy is Release 2 proper).
Also: whether Safari 18.2+ honours the `html[data-move]` rules set at `pagereveal` (Chrome does).

## Round 2 (2026-12-21): F1 merged in, the Program card zoom
- `feel-program` (`e7a6619`) merged with `git merge --no-commit --no-ff` (MERGE_HEAD set, nothing committed). One conflict: `service-worker.js`'s fingerprint, re-stamped.
- **Zoom** (`program-setup.js`, the `zoom` object, replaces F1's `morph` and its same-page view transition; CSS in `program.css` replaces `html.program-morph`): the page on top is clipped from the card's rectangle to the whole screen while the program under it dims to `brightness(.65)`; one of the two views is a still copy (aria-hidden, inert) for the length of the move. Driven by `motion.js`'s `mover`, response .38, damping 1 (no bounce), run from 0 to 1000 (the mover stops within .4 of its end). A catcher over the page takes a touch mid-move and goes Back (or Forward) through the history, and `popstate` turns the zoom back from where it is, at the speed it has, so the address and Back stay right. The iPhone's own swipe (`hasUAVisualTransition`) ends it at once. A page change (`pageswap`) ends it where it was going. Reduce Motion: no zoom, the step's 120 ms fade.
- **No double moves**: the zoom is script-drawn, not a view transition, so it never meets a page move. Program → "All programs" is a reverse push and the list → a program a push (`stepMove`: a same-page view transition with `html[data-move]`, the rules in `styles.css`), also on Back (`openAddress`); it never starts while the zoom runs. Card ⇄ workout page is the zoom only.
- Checks: `f4-zoom.cjs` (new): starts on the card's rectangle, ends with no copy or clip; Back closes into the card; a touch mid-close turns it back to the page; a touch mid-open turns it back to the program (clip heights 242 → 75, no jump), Forward reopens; All programs reverse push, list → program push, Back reverse; saved data unchanged byte for byte; at 375 and 320; Reduce Motion: no zoom, fades ≤150 ms. `f1-program-tab.cjs` adapted: it counted view transitions, now counts zooms (`.program-zoom-copy`).
- Results (2026-12-21): verify passes except test-coach-ai's clock (31 suites PASS, Program tab 62, page moves 8). Browser: f4-zoom 34 ok, f1-program-tab 180 ok, f4-moves 167 ok, f4-burst 17 ok, all PASS. Screenshot `f4-zoom-mid-375.png`.

## Round 3 (2026-12-21): fixes from `planning/FEEL_F4_REVIEW.md`
- **M1** readout on by default wherever the host is not `*.github.io` (the Home Screen app opens at the manifest's start address, so no flag reaches it); `?timing=0` hides it for the session; never on at the live host. Moved to the left under the top bar, smaller, so Home's gear shows (Could 10).
- **S5** the main number now runs from the finger's lift (`click`, when the page change starts) to the first frame drawn after the new page's move is ready (about one frame after the move's own first frame); the hold (touch-down to lift) is shown beside it: `Home 86 ms (+70 held) · median …`. The header says "Lift to first frame (+ finger held)". A touch that turns into a scroll, or a tap older than 5 s, is dropped (Could 5).
- **S1** the logger rises from a profile that is not on it ("+", Log this exercise, the workout bar); `reverse` only for a profile opened on the logger (`overCover`, carried in the leaving note), and Back from the logger to a profile it rose from lowers (`belowCover`). Tests updated (10 page move tests, incl. the reviewer's mutations, Could 2).
- **S2** the zoom ends within 3 % of its end, so its catcher goes as soon as it looks still (gone by 380 ms); a quick tap on Edit reaches Edit.
- **S3** the still copy takes `main`'s padding: no 24 px jump.
- **S4** `history.scrollRestoration = 'manual'` during a zoom; an open turned back ends at the scroll it started from.
- **S6** `tools/serve.cjs` serves the app's files only, answers any bad path with 404 (no crash on `%00`), prints the Mac's addresses; `tools/test-serve.cjs` (4 tests, in verify).
- Coulds done: 1 (zoom settles before leaving the program), 2, 4 (rows press after 80 ms, tabs and bars at once), 5, 7 (each move clears only its own mark), 8, 10; the move also goes into `viewTransition.types` (half of 9; no `:active-view-transition-type()` rules yet). Not done: 3 (the Coach's depth, lead's ruling stands), 6 (one picture for the glide: measure on the phone first), 11 (burst after a reload).
- Round 3 results: verify passes except test-coach-ai's clock (test-offline's 200 ms timing failed once under load from the parallel builders, passes alone twice); test-page-moves 10, test-serve 4. Browser, all PASS: f4-moves, f4-burst, f4-zoom (S2-S4 checks added), f1-program-tab, nds-tabs, s-start, ux-return, ux-bars, ux-structure. Headless lift-to-first-frame (Mac busy with other runs): Home 161, Nutrition 92, Progress 130, Program 100, Library 136 ms medians, ~45 ms held beside.
- Fix check F1: serve.cjs compares paths lower-cased (/Tools/, /PLANNING/, .Md, /.GIT refused); test-serve covers them. F2 (the page on top shifting during a caught move) not done.
