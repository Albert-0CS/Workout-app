# Page moves, matched picture, moves inside a page, speed after a tap, bottom sheets

**The rule (the owner, 2026-12-22): nothing a tap changes swaps in place.**
Another page moves (below), another view of the same page slides, a list that changes glides, and a picture that is on both screens flows from one to the other.
A new screen or button uses the kit under "Moves inside a page"; check it with `tap-audit.cjs` (names every tap with no motion) and `film.cjs` (photographs a move slowed down), both beside the browser checks.

**One move per tap (Release 2, 2026-12-21).**
`app-navigation.js` works out the move from the two pages, never from the browser's history (`pagePlace`, `pageMove`, pure; `tools/test-page-moves.cjs`), and `styles.css` draws it as a view transition.
Depth 0 is the five tabs and `offline.html`, 1 Settings and a finished workout's summary (`workout.html?summary=`), 2 About, the AI Coach and every exercise profile; any page not in `pageDepths` counts as a profile, so a new page that is not one goes in that list.
A deeper page is a **push**, a shallower one a **reverse**.
The five tabs stand side by side in the tab bar's order: another tab is **next** or **prev**, so the page itself slides the way the highlight does.
Tapping the tab bar from a deeper page goes the highlight's way too (`tab`; a profile stands at Library, Settings, About, the coach and a summary at Home), and its own tab is a reverse.
Two pages of the same depth are a push, Back between them a reverse (`back`); only `offline.html` and the same page at another address fade.
Tapping the tab you are on never reloads: the page scrolls to its top and takes `tab-again` (Home and Nutrition go to today, the Library clears its filters).
The logger (`workout.html` without `?summary`) is a cover: it **rises** from any page and **lowers** back; a profile opened from it is a push on top, and its way back a reverse.
The page being left writes where it was opened (sessionStorage `feel-from`, at `pageswap`; the address it opened at, not one it rewrote); the new page reads it at `pagereveal` and sets `<html data-move>`.
Without the note, `navigation.activation.from` is used, else a fade.
Push, reverse, rise and lower take 350 ms on `cubic-bezier(.32, .72, 0, 1)`, with no bounce; the page underneath moves 30 % and dims.
A tab's slide and the highlight's glide are one move: 420 ms on a spring (`--move-glide`, `--spring-glide`, a `linear()` curve).
Under Reduce Motion every move is a fade of 150 ms.
When the browser has already animated the change (the iPhone's edge-swipe Back: `hasUAVisualTransition` on the Navigation API's `navigate` event), the page's own move is skipped; without the Navigation API (iPhones before iOS 26.2) it plays.
A tapped tab, card or row shows pressed from touch-down until the next page shows, at most 1 s (`.is-pressed`; rows after 80 ms, so a scroll does not flash them).
Browser checks `f4-moves.cjs`, `g3-moves.cjs`.

**The matched picture.**
An exercise's picture flows into its picture on the next page, named `exercise-picture`: any push to a profile (its movement figure `.profile-movement`, grey cover, leader line and dot included), any reverse from one, and any rise or lower of the logger, so Home's workout picture becomes the open exercise's (`matchesPicture`; never profile to profile, never under Reduce Motion).
A picture takes part when it stands in an element with `data-exercise-picture="<exercise id>"` or is a Library card's; the one in the tapped element comes first (`findPicture`).
Home's calorie ring flows into Nutrition's and back the same way (`calorie-ring`, `matchesRing`).
The page being left names its picture only when it is in sight and loaded, and says so in its note (`picture`, the exercise's id); the arriving page names its own only then.
When it cannot (the card out of sight, the Library opened anew, a retired profile with no card), it sets `html[data-picture="alone"]` as a mark.
A lone old picture is caught by a safety net in `styles.css`, `::view-transition-old(exercise-picture):only-child`, which a real match never meets: on the way back it goes out right with its page, on a push it drifts and dims with its page and is gone in 80 ms, and on any other move it fades in 80 ms where it is.
A card in sight whose thumbnail has not loaded is still named, with `data-picture="early"`, and the picture that is there is shown to the end.
`pageswap` clears any earlier name before naming, and the tapped link is used once; if the `feel-from` note cannot be written, the page left un-names its picture.
Names and sizes are cleared at the move's end, and at `pageshow` on a page restored from the back/forward cache that had named its picture.
Without the Navigation API, Back names nothing (a plain move).
The bars stay above the picture.
Browser check `g3-picture.cjs` (`CDP_NO_BFCACHE=1` and `OLD_IOS=1` run its other paths).

**Moves inside a page** (`window.pageMotion`, `app-navigation.js`, on every page): 380 ms on `--spring-glide`, drawn by `element.animate`.
`slide(box, draw, forward, { frame, soft, to })` is for another day, week, range or section: a still copy leaves as the new one comes in, and the frame's height follows; `soft` is a 32 px slide with a fade.
`shift(root, draw, { items, key, pop })` is for a list that is redrawn: what stays glides to its new place, what is new opens, what is gone closes; `pop` is for cards.
`pop(...nodes)` is for something small that changes where it stands.
`page(move, draw)` is for a whole screen swapped inside one page (finishing, editing or deleting a workout, Program's steps): it moves as pages do.
Every `<details>` opens and closes by its height with no work.
Call the page's own drawing function inside `draw`; it runs at once (in `page`, just after), and focus set in it is kept.
The copies carry `data-motion-ghost`, are `inert` and hidden from screen readers, and go at the end of the move.
A second tap part-way starts from what is on the screen; under Reduce Motion the new content fades in over 150 ms.
The page never gets wider while something slides past its edge: `html, body { overflow-x: clip; }`, and the copy is placed from its own frame.

**Safari needs its stylesheets first (2026-12-22).**
`blocking="render"` on `app-navigation.js` makes Safari stop waiting for ordinary stylesheets: it showed pages unstyled, found no `@view-transition` rule and dropped the move, on a phone nearly every time.
So every page has `<script src="styles-ready.js"></script>`, an empty plain script, right after its last stylesheet and before every other script (`tools/test-page-moves.cjs`).
Chrome never shows this fault: check page moves in WebKit too, with the stylesheets held back about 80 ms.
Where there is no page-to-page transition at all (before iOS 18.2, or one the browser gave up), the new page slides in by itself (`arriveAlone`).

**The timing readout.**
`?timing=1` shows, for the session, each tab's time from the finger's lift to the new page's first frame, the hold beside it, with the median and count (sessionStorage `feel-timing` and `feel-timing-log`, the last 60).
`?timing=0` hides and clears it.
It is off by default and never shows on the live host (`*.github.io`).
Only the tabs are timed.

**Speed after the tap.**
Every script is `defer`, and `app-navigation.js` (last, `blocking="render"`) holds the first frame until all have run, so moving a tag changes nothing: the wait after a tap is the new page's style, layout and paint.
So, before the first frame, read no sizes (each read forces a layout) and make no formatter per call.
`sheet-motion.js` reads the window's width only when the first sheet opens (just after `showModal()`, whose layout it shares) or the window changes size.
`calendar-strip.js` reads no sizes on its first drawing and centres the picked day in the next frame, still before the first paint; a redraw before then keeps that wait (`g1-strip.cjs`).
Home's and Nutrition's date words come from `Intl.DateTimeFormat`s made once, with `timeZone: 'UTC'`, formatting `Date.UTC` of the date's own day (as `history.js` does), so they stay right when the phone changes time zone with the page open.
Home's three macro lines are measured in one layout.
The Library's cost is laying out its 211 cards; `content-visibility` on them was tried and dropped, because a reload far down the list landed 270 px off.

## Bottom sheets

**Bottom sheets (2026-12-19)** open and close through `sheet-motion.js` (`window.sheetMotion`: `open`, `close`, `closeNow`, `dismiss`), which rises, drags by the header and leaves on the springs of `motion.js` (no DOM, tested by `tools/test-motion.cjs`); `sheet-motion.css` stays the last stylesheet on a page.
Never call `dialog.close()` on one: `close()` gives a promise and the dialog stays open until it has left, so after a save write `await close(dialog, { final: true })` before drawing or moving focus, and use `closeNow()` when another dialog opens in the same breath.
Pass a `guard` to `open` when something can be typed.
The header (`.sheet-top`, `.sheet-head`) is sticky with the sheet's own background; a new view in an open sheet slides in through `turn(dialog, name, nodes)`.
The way out is **Done**, or **Cancel** where something is being picked or asked, never Close or ✕.
In `nutrition.js` that is `leaveSheet()`, the one way out for a tap outside, Escape and a drag: it closes, asks the view's own question, or says the typing is not saved.
