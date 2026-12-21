# Feel Run 2, H2: notes for Release 2 (merge worktree `feel2-merge`, not committed)

Brief: vault `Vision Board/5 Notes/Feel Run 2 Brief 2026-12-21.md`, "Added: merge helpers", H2. Owns `AGENTS.md`, `CLAUDE.md`, `WORKOUT_LIBRARY_HANDOFF.md` and this file. Written 2026-12-21 against `ffd1fff`. Brought up to date on 2026-12-22 with the final code, `4fabfb8`: all four steps and their fix rounds (Opus and Fable) merged.

## Sources
- The code in this worktree and `planning/FEEL2_G1_NOTES.md` to `FEEL2_G4_NOTES.md` here, their "Fix round" and "Fable fix round" sections included.
- The prototype (F4, in `fa9a335`) had left the docs untouched, so its depth rule, readout, burst and Program zoom are written up too: G3 and G4 build on them.

## What changed
### `AGENTS.md`
- Offline and publishing: "Pages fade into each other" now points to the new section.
- New section **Page moves** (after Offline and publishing):
  - One move per tap: depths, push / reverse / fade / rise / lower, the `feel-from` note, the numbers, the spring glide, Reduce Motion, `hasUAVisualTransition`, pressed at touch-down.
  - The matched picture: the handshake (`picture: true`, `alone`, `early`), clearing, no Navigation API.
  - The timing readout: off by default, `?timing=1` / `?timing=0`, never on `*.github.io`.
  - Speed after the tap (G1): no size reads or per-call formatters before the first frame; `sheet-motion.js`, `calendar-strip.js`, the cached date formatters, Home's macro lines in one layout (G2), the Library's `content-visibility` tried and dropped.
- Homepage: the food card starts as dashes only with no copy; a new paragraph **Food numbers at once** (G2): `food-glance.js`, the `workout-optimizer.food-shown` key and why it has a dot, its fields and what it never holds, when it is ignored and removed (restore, database made from nothing, failed read, the storage-full order in `makeRoom`), Nutrition's early paint and held taps, the early `defer`, the sessionStorage reload mark, `ec47b60`.
- Progress: the switch's pill.
- Nutrition tab: one pointer to the copy.
- Logger: C7 (`tickBeforeWarmup`), the set-row burst, C2 and C8 beside Discard, the summary moment in place of the old "Its animation plays only right after finishing" line, `g4-logger.cjs`.
- Program tab: the card zoom and Edit as a drawer.
- Browser checks: the Release 2 checks folder `browser-checks-feel2-merge2` and its `full-run.sh` (replaces the `browser-checks-feel-merge-fix` note under the logger).
- Accessibility: "animations and page fades stop under reduced motion" now says what does happen (fades of 150 ms at most, or the still state).

### `CLAUDE.md`
- The suite list gains `test-page-moves.cjs`, `test-serve.cjs` and `test-food-glance.cjs`. The "last result" counts are unchanged, for the lead to fill in after the full verify.
- `HOST=0.0.0.0 PORT=<port>` for opening the app from a phone on the same Wi-Fi.

### `WORKOUT_LIBRARY_HANDOFF.md`
- Adding an exercise, step 1: keep the card's `img` and the profile's `.profile-movement > img`, which the matched picture needs; a new profile needs no other change for its move.

## Second pass (2026-12-22, the fix rounds)
- G1 and G2: the date formatters are made once with `timeZone: 'UTC'` and format `Date.UTC` of the day; `sheet-motion.js` reads the width just after the first `showModal()`.
- G2: a copy of another day is never shown and is kept until Home's first write of the new day; a held tap is dropped on leaving; Home stops waiting after 5 s and keeps the numbers.
- G3: the `:only-child` safety net for a lone picture (the `alone` attribute is now only a mark), `pageswap` clearing first, the tapped link used once, an unwritten note un-names the picture, no drawer for a new program's day even when it leaves through the history.
- G4: the remembered tick saved on the draft row with `warmup: true` (kept over a redraw or reload while W is on); new numbers typed with W on forget it; a Back that stays in the page after a discard reloads once.

## For the lead
- Not changed, outside the four steps but stale: `WORKOUT_LIBRARY_HANDOFF.md` still says "The catalog has 47 linked profiles" (it is 211).
- The burst, the Program zoom and `serve.cjs`'s `HOST` are the prototype's. I wrote them up because nothing described them. Cut them if the brief means the four steps only.
- No checks were run: these are docs only.
