# Feel Run 2, G3 (the moves): Fable review

Reviewer: Fable, high effort, read only, 2026-12-21. Reviewed `feel2-moves` at `1937a4d` (`git diff fa9a335 1937a4d`): no app file edited, nothing committed.
Read: the brief (G3, owner's decisions, Reviewers), Feel Plan Release 2 ("One move per tap" to "How it is built"), `FEEL2_G3_NOTES.md`, the full diff and the code around it. Own pass first, then `FEEL2_G3_REVIEW.md`; what that review found and the fix round fixed is left out.
Browser: headless Chrome from a copy of the checks (`cdp.cjs`, `serve-check.cjs`) on port 8542, 375×667, touch. My scenarios, logs and shots are in `/private/tmp/claude-501/s/965652555607/scratchpad/fable-g3/` (`checks/fable-a.cjs`, `checks/patch.cjs`, `shots/`). Server and browser stopped after.

**Result: 0 Must, 2 Should, 4 Could.** The matched picture can still float loose on three paths the fix round did not reach. All three are the same fault as the first review's M1 (the page left has a named picture and the page arriving does not answer for it), reached another way. Each is a picture standing still and fading for 350 ms over the next page; nothing is saved, lost or stuck. Two one-line fixes and one style rule close them; I tried all three in the browser (served to the browser only, nothing on disk changed) and the builder's `g3-picture.cjs` still gives 83 ok with them.

## Must
None.

## Should

### S1 A name left on the picture by a page change that did not happen goes into the next one
- Where: `app-navigation.js:238-252` (the `pageswap` handler). Line 239 sets `leftPicture = false` but does not call `clearPicture()`. The name is only cleared inside `namePicture` (`:283`), which runs only when this change is a matched one.
- What: `pageswap` can fire for a change that is then cancelled by a second tap, because the page stays live for a frame or two while the browser takes its picture. The first `pageswap` names the card's picture. The second `pageswap` (for the change that really happens) finds no match, names nothing, writes `picture: false`, and leaves the first name on the card. The browser's picture of the page then holds a named picture that the arriving page was told is not there.
- Seen: Library, a card tapped, then the Home tab tapped as the page is being left (scenario G2: two `pageswap` events, the second with the card's `IMG` still named). Home shows `old(exercise-picture)` fading for 350 ms with no group animation, over a 180 ms tab fade. Also seen once by chance with two cards clicked 5 ms apart, when the second card was out of sight.
- How likely: a second tap inside the one or two frames between `pageswap` and the page going. Rare with one finger, possible with two (a card and a tab), more likely on a slow phone where taking the picture takes longer.
- The same line also leaves a name from a move that is still arriving (Back to the Library, then Back again inside 350 ms). In Chrome the arriving move's end clears it just in time (scenario G1: clean), which is timing, not a rule; Safari may differ.
- Fix: `clearPicture();` as the first line of the `pageswap` handler, before `leftPicture = false`. Tried: G2 and the 5 ms case are then clean, and Back 120 ms into a push still matches the picture back into its card.

### S2 On an iPhone before iOS 26.2, Back twice within 5 s of tapping a card leaves the card's picture over Home
- Where: `app-navigation.js:220-230` (`lastLink`, `goingTo`). The last link tapped is trusted for 5 s and is never cleared when it has been used. The Library kept by the browser for Back still holds it.
- What: without the Navigation API the page left guesses where it is going from the last link tapped. Home → Library → tap a card → Back → Back again. On the second Back the Library still holds the card's link (tapped under 5 s ago), takes the change to be the push to that profile, names the card's picture and writes `picture: true`. The page arriving is Home, a fade, where `matchesPicture` is false, so it neither names a picture nor marks `alone` (`:341-347`).
- Seen: with the builder's `OLD_IOS=1` stand-in, second Back 1.9 s after the card tap: Home shows `old(exercise-picture)` fading for 350 ms, no group animation, over the 180 ms fade. With the Navigation API the same path is clean.
- How likely: this is the Home Screen app's only Back on those iPhones. It needs a quick look at an exercise and two swipes inside 5 s of the tap: an "oops, wrong one, out" path.
- Fix: use the link once. `lastLink = null;` at the end of `leaving()` (`:237`; `goingTo` has already read it at `pageswap`, and `pagehide` does not need it). Tried under `OLD_IOS=1`: clean.

## Could

- **C1 A safety net in the styles, so a disagreement never shows.** S1, S2 and C2 are all "an old picture with no new one, and the arriving page said nothing". One rule ends the whole class, whatever the script did: `html:not([data-picture])::view-transition-old(exercise-picture):only-child { animation: none; opacity: 0; }` beside `styles.css:170`. `:only-child` is true when the arriving page named nothing. Tried a rule of this shape (`:only-child`, hidden) on C2's path: the old picture is no longer drawn. Worth having even with S1 and S2 fixed, since Safari's event order is not known.
- **C2 If the note cannot be written, every Library → exercise push has a loose picture.** `app-navigation.js:159` swallows a failed write ("private mode: no move, no readout"), but the page left has already named its picture (`:248`). With the Navigation API the arriving page still works out the push from the browser's word, sees no `picture` in the note and names nothing. Seen with `sessionStorage.setItem` made to refuse the `feel-` keys: `old(exercise-picture)` fading alone on a push. Real cause would be storage blocked in Safari's settings, where the rest of the app cannot save either, so it is rare. C1 covers it; or name the picture only after the note is known to be written.
- **C3 The first review's leftover F1 is still open.** A lone picture on a push is hidden, not "under the new page, drifting and dimming" as the notes and the comment at `styles.css:166-167` say: at z-index -1 it is under the opaque page it came from. My shot `shots/b-alone-push-early.png` (Forward to a profile left scrolled down): the Barbell Hip Thrust card has no picture while its neighbours keep theirs. Accept it and correct the comment, or fade it out above the page in 100 ms.
- **C4 A new program's setup may leave as a drawer (read, not run).** `program-setup.js:370` reads `state.mode` after `go()` has reset it (`:186`, `mode: null` when the step is `list`). A setup that goes from its day step straight to the list (`:862`, `:1444`) would then lower like a drawer though it did not rise as one. I did not find out whether a setup can save from the day step. If it can, decide `drawer` from the mode before the change.

## Checked and found sound
- **Program's drawer.** Two taps on Edit 60 ms apart make one history entry, not two (`history.length` 5 → 6). Done lowers and puts focus on Edit; Edit puts focus on the title. Back twice 120 ms apart from the editor, and twice in one task, ends on the program's page with focus on the workout's card, no copy or catcher left, no `data-move` left. Forward twice returns to the editor. The edge swipe inside Program is already skipped through `popstate`'s `hasUAVisualTransition` (`program-setup.js:226-232`). G3 changed only `stepMove`, so what keeps unsaved edits (the save bar, the question on leaving) is as before.
- **Interrupted picture moves** with the Navigation API: Back 120 ms into the push (matched back into the card), the back link 120 ms into the push then Forward, Home → Library → card → Back → Back. Nothing named, no `data-picture`, no inline sizes left after any of them.
- **The two sides compute the same move** for Library ⇄ profile (`pageMove` with the same `from`, `to` and `overCover` on both), so `matchesPicture` cannot differ between them when the destination is known.
- **The 213 profile pages** all load `app-navigation.js` with `defer blocking="render"` (so `pagereveal` is heard before the first frame) and each has exactly one `figure.profile-movement`. The new click listener only records a link. The picture's sizes go through `element.style`, which the Library's Content Security Policy allows.
- **The Progress pill.** The switch is three equal columns (`history-page.css:110`, `minmax(0, 1fr)`), so the pill's width and steps are exact at any width. `--pill` is set before the first frame; `.pill-ready` comes two frames later, so the page opens with the pill in place. Under Reduce Motion the pill is `display: none` and the button's own fill returns (`styles.css:999` only applies with motion). The pill is `aria-hidden`; `aria-pressed` still carries the state for VoiceOver.
- **Reduce Motion** is asked on both sides before any picture is named; all picture rules are inside the motion media query.
- **Readout**: on only when the session's note is exactly `true`; never on `*.github.io`.
- **Offline**: no new file or key. `verify-project.cjs` ran to its last suite (offline) with PASS.

## Not checked
- Safari. Everything above is Chrome, with the builder's stand-in for an iPhone without the Navigation API. Whether Safari keeps a page live between `pageswap` and unload (S1) and in what order it fires `pageshow` and `pagereveal` is a phone question; C1 makes the answer not matter.
- 320 px and the old addresses, beyond reading: the first review and the builder's checks cover them, and nothing I read contradicts them.

## Fix check (2026-12-21)
Only the changed lines of the Fable fix round (uncommitted on `1937a4d`: `app-navigation.js`, `styles.css`, `program-setup.js`, `tools/test-page-moves.cjs`, the stamp), against each finding. Headless Chrome on port 8542 with my scenarios from the review (`fable-a.cjs`, parts A to J; shots in `shots2/`) and the builder's updated `g3-picture.cjs` once; server and browser stopped after. `verify-project.cjs` exit 0 (page moves 14).

**Ready: every Should and Could holds, and I found no new fault. One thing only the phone can answer (below).**

| Finding | Result |
| --- | --- |
| S1 a leftover name at `pageswap` | Fixed (`clearPicture()` first). A card tapped, then the Home tab as the page is left: two `pageswap`s, Home gets no picture. Back 120 ms into a push, and the back link 120 ms in then Forward, still match the picture. |
| S2 the link used twice | Fixed (`lastLink = null` in `leaving()`). No Navigation API, Home → Library → card → Back → Back 1.9 s after the tap: Home gets no picture. |
| C1 the safety net | Holds, and it does not hide a real match. In every matched move I logged (push, Back, Forward, with and without the back/forward cache, with and without the Navigation API) the old picture keeps the browser's own 350 ms cross-fade with its group moving; the new rules appear only when there is no new picture. `early` has both pictures by construction, so `:only-child` cannot apply. The builder's `g3-picture.cjs`: 135 ok. |
| C2 the note refused | Fixed. `sessionStorage` refusing the `feel-` keys, Library → card: a plain push, no picture, nothing left named. |
| C3 a lone picture on a push | Fixed. Forward to a profile left scrolled down: the card's picture is drawn, dimmed and drifting with its page, and is gone in 80 ms (`shots2/b-alone-push-early.png`). A lone picture on the way back goes out right with its page (`picture-out-right` 350 ms on the old picture). |
| C4 a new program's setup | Fixed, and it was real (the builder reproduced it). Edit's drawer is unchanged: Edit and Forward rise (`page-in-bottom` 350 ms), Done and Back lower (`page-out-bottom` 350 ms), two taps on Edit make one history entry, Back twice 120 ms apart ends on the program with focus on the card. An existing program's editor left for the list by a jump in history still lowers. A new program's day opens and leaves for the list with no move. |

Leftover (Could, a phone question):
- **The lone picture now rests on `:only-child` alone.** The rules keyed on `data-picture="alone"` were folded into the `:only-child` rules (`styles.css:166-174`). Chrome honours them. If Safari on the phone does not match `:only-child` on a view transition's picture, the everyday path of the first review's M1 (a profile's back link to a Library opened anew) shows a still, fading picture again. The first review's phone list item 2 shows it. If it happens, add the same three declarations again under `html[data-picture="alone"]...::view-transition-old(exercise-picture)` as separate rules (a selector list would drop both if one part is not understood); they set the same properties on the same picture, so nothing doubles.
