# Feel Run 2, G2 review 1: saved data and phone use

Reviewer 1 (Opus 5.5 extra-high), 2026-12-21. Read only: no app file edited, nothing committed. Worktree `feel2-food`,
uncommitted on `fa9a335`. Security is review 2 (`FEEL2_G2_REVIEW_2.md`).

## Verdict
The copy is right about the day, the unit and the data. In every case I tried, a copy from another day, unit, a
restore or a dropped database was never shown, and each paint was corrected by the read. The dot key stays out of
first-run counting, the backup and the size line, in this build and in `ec47b60`. One Must: on Nutrition the copy makes
the bars and circles jump on every open. Four Shoulds: taps on the inert screen are lost, the 2 kg prompt pushes water
and steps down, the page goes blank if `food-glance.js` is missing, and the builder's browser check depends on timing.

## Checks run (port 8512, one browser, stopped after)
- `node tools/test-food-glance.cjs`: PASS, 9.
- `g2-food-at-once.cjs` as delivered: **failed twice** at 375, on line 120 ("yesterday's copy: no day screen in the first
  frame", got "1,300"). Not a wrong day: the copy and the real day had the same number, and the read landed before the
  first frame (Mac load average about 9). A copy of the check in my scratch (`review-g2a/checks/g2-review.cjs`) gives the
  stale copy another number (9,999) and asserts that it is never shown. It passes with 70 checks at 375 and 320.
- My probes (`review-g2a/checks/probe-g2a.cjs`, `probe-g2a-2.cjs`, with `indexedDB.open` held back 300 to 900 ms):
  - With yesterday's copy (9,999) and the read held 400 ms, neither Home nor Nutrition showed 9,999. Nutrition's day
    screen waited for the read.
  - Moved to a time zone a day ahead, Home showed dashes, then that day's 0, then 1,000 again on return.
  - Home's +16 oz tapped before the read added once: 25.4 to 41.4 oz, copy 1,223.2 ml.
  - With IndexedDB failing, Home cleared the copy.
  - Bars, inert taps and Nutrition on a failing IndexedDB: see below.
- `s-nutrition.cjs`: first run 1,317 ok, every step passed. It exited 1 only because my server had no `/old/` copy (a 404
  on the probe for it). Rerun with `OLD_ROOT=old-2dcf8ed`: PASS, 1,326 ok (end of this file).

## Must
**M1. Nutrition's bars and goal circles jump when the read lands** (`nutrition.js:315-329` fillTo, called from
`renderSummary`/`renderExtras` in the early block at `:2972-2975`).
- What happens: the early paint starts each fill animation from 0 (450 ms). The read then redraws with new nodes, and
  `from === to` (`:319`) sets them straight to the end.
- Measured kcal bar `--fill` per frame, read at its own speed: 0%, -1.1%, then 41.7% (a jump at 61 ms). With the read
  held 300 ms: a smooth rise to 39.9%, then 41.7%. Without a copy, the old behaviour: one smooth 0 to 41.7% fill.
- On the phone the read lands at about 50 to 150 ms, so every Nutrition open shows the kcal bar, the three macro bars
  and both circles jumping partway through their fill.
- Fix: draw from the copy without animating. In the early block, set `lastFill` to the copy's values and `--fill`
  directly, or pass a "no motion" flag to `bar`/`ring`. The read then animates only a real correction, from the copy's
  value.
- Pre-existing, Could: `:324` doesn't clamp `t` at 0. The rAF time comes before `start`, which gives the -1.1%.

## Should
**S1. The inert day screen drops taps** (`nutrition.js:2970`).
- Measured: with the read held 900 ms, a real tap on "+ Add food" at 450 ms did nothing, and no sheet opened after the
  read. Water +, Undo, Steps, the date row and the menu are the same. The page gives no pressed state and no sign.
- Before G2 the screen was hidden, so nothing could be tapped. Now the buttons can be seen and they ignore taps.
- Fix: keep the dock out of `inert`, and while `state.loaded` is unset, have Add food set `askedToAdd = true` (the
  `?add=1` path at `:176`). Or catch `pointerup` on the early day screen and replay that one control's click after
  `render()`.

**S2. The 2 kg prompt pushes water and steps down at every Nutrition open while it stands** (`nutrition.html:84`, the
box between the totals and the extras; `renderRecheck` at `nutrition.js:433` is not in the early block).
- The notes call it rare, but it shows until Not now, so for days it can jump at every open. The brief asks that
  nothing pops in.
- Fix: keep `recheck: 'weight' | 'lowFat' | null` in the copy (a kind, no numbers) and in the early paint reserve the
  prompt's box at its one-prompt height. Or move the prompt below the extras. Or at least list it in the phone list in
  the notes and the brief as a known jump.

**S3. No guard for a missing `food-glance.js`.**
- `nutrition.js:2963` calls `G.read` with `G` undefined. That throws before `S.open()` (`:2984`), so Nutrition stays
  blank with no message. `home-nutrition.js:293` shows "Nutrition log is not available in this browser".
- When: an old page with the new scripts. That is the S1 case that `home.js:138` and `nutrition.js:2331` already handle
  (`skipWaiting` + `clients.claim`). Here it would hit the phone's own update from `ec47b60`, whose pages have no
  `food-glance.js` tag. It also hits if the merge with G1 drops the tag.
- The early block has no `try`, so any throw while painting from the copy leaves the day screen inert and unopened
  forever.
- Fix: `const G = window.foodGlance ?? null`. With no `G`, reload once on the `home-markup-reload` flag, else
  `showMessage(updated)`. Wrap the early block in `try { … } catch { un-inert, hide, G?.clear() }`.

**S4. `g2-food-at-once.cjs` tests a race, not the copy.**
- The asserts at lines 96, 120, 125, 130 and 152 need the read to land after the first frame. They fail on a loaded Mac,
  and they can't tell a stale copy from a fast read, because the copy and the data hold the same numbers.
- Fix: hold `indexedDB.open` back as my probe does (`probe-g2a.cjs`, `test:idbdelay`). Give stale copies a number of
  their own (9,999) and assert that it is never shown. Add a bar `--fill` monotonic check for M1.

## Could
- C1. On a failing IndexedDB, Nutrition keeps the copy (`showMessage`, `:71`; open failure at `:2989`). Each visit shows
  1,000 for a frame, then the error (measured twice), until Home clears it. Fix: `G.clear()` in `showMessage`.
- C2. `home-nutrition.js` `refresh()` has no catch. If anything after the read throws (new on Home: `styleOf`,
  `fibreOffText`, `targetsOffOn`), the copy stays painted, is never corrected, and is kept for the next load. Fix: wrap
  the part after the read, and on error `G.clear(); fail(); failExtras()`.
- C3. A read that hangs after `S.open()` leaves the inert screen up for good: the 5 s `slow` timer (`:2981`) covers only
  `open`. Before G2 the screen was blank in this case too. Fix: clear `slow` after the first `render()`, not on open.
- C4. `tools/test-food-glance.cjs:185-187` checks `ec47b60` only if the scratch snapshot exists, and otherwise passes
  quietly. Keep the two files it reads under `tools/fixtures/old-app/` (as with c262570).
- C5. The order test (`:210`) checks only positions. Also assert that `nutrition-data.js`, `home-nutrition.js` and
  `nutrition.js` stay plain `defer`, with no `data-late` (G1's `late-scripts.js`).

## Checked, no finding
- **Day.** Both screens read only `day === today`. Home writes only if `D.dayKey() === day` after the read
  (`home-nutrition.js:290`). Nutrition writes only for shown = loaded = today = `D.dayKey()` (`nutrition.js:868`).
  `render()` is called only from `load()` (`:171`), so it never writes from stale state. Midnight with the app open:
  the 30 s ticks re-read, and the old copy is never used.
- **Unit.** Only water depends on the unit. The copy is used only when its unit matches, and after a change Home reads
  and rewrites in the new unit (no oz shown in kg, measured).
- **Edits and deletes in another tab.** The next read corrects in place, and a write that crosses another tab's write is
  corrected by the next read. No path paints without a read after it.
- **Restore.** The copy is cleared before `restoreBackup` (`home-data.js:147`), and `workout-data-changed` re-reads.
- **Wipe.** A browser clear removes both. IndexedDB dropped alone shows the old numbers until the read gives 0, then
  0. That meets "ignored after a wipe" as well as anything can before IndexedDB answers. `first-run.js` and
  `readHistoryLog` abort their upgrade, so `oldVersion === 0` (`nutrition-storage.js:24`) stays a true "made from
  nothing".
- **Dot key** (this build and `ec47b60`, read in code):
  - `first-run.js:13-21` counts only `workout-optimizer:`.
  - `workout-storage.js:626-627` (the size line) counts only `workout-optimizer:`.
  - `exportAll` is built field by field, and no backup or request path names the key.
  - Every `storage` listener filters by key. `first-run.js:244` re-checks, which is harmless.
- **Home water before the read.** It works, adds once, and `run()` retries a connection closed under it.

## s-nutrition rerun (with /old/)
`OLD_ROOT=old-2dcf8ed` on port 8512: **PASS**, 1,326 ok, exit 0, no page errors, including the older app's steps
(stores, photos, entries in grams). Server stopped after.

## Fix check (2026-12-21, reviewer 1; changed lines only)
**Ready.** Every fix holds, and I found no new fault. Checks on port 8512, one browser at a time, server stopped after:
- `test-food-glance`: PASS, 12 tests.
- `g2-food-at-once`: PASS, 96 checks at 375 and 320. Now deterministic: it passes on a loaded Mac.
- `s-nutrition` (`OLD_ROOT` = 2dcf8ed): PASS, 1,326 ok, exit 0.
- My probes: `review-g2a/checks2/probe-fix.cjs`.

What holds:
- **M1, the bars.** From the copy they stand still at 41.7% (`still`, `nutrition.js:376`). A real change still
  animates: with 200 kcal added elsewhere, the bar went 41.7% to 50% over 20 frames, with no jump. `t` is clamped at 0.
- **S1, held taps.**
  - The tap runs once. `replayTap` nulls `heldTap` before it clicks, and `endEarly()` in `render()` runs first, so the
    replayed click is not held again.
  - Only the last tap is kept: two taps on + water before the read added 473.2 ml once.
  - It can't act on the wrong screen. It is dropped on `?add=1`, `?water=1` and other address asks, on a failed read
    (`showMessage`), and when the control is gone, disabled or hidden after the read. Every day-screen control has a
    unique first `data-` mark, and the strip's days use `data-date`.
- **S3, the reload-once.** I served `ec47b60`'s own `nutrition.html` and `index.html` in front of the new scripts:
  - Served once (the update landing): exactly one reload, then the new page works.
  - Served every time: 2 loads in total, then "The app was updated. Reload to continue." on Nutrition, and dashes with
    the card's message on Home. No loop.
  - The mark is set before the reload, never cleared, and a blocked `sessionStorage` counts as "again". So offline (the
    reload comes from the saved set) it can't loop either.
- **S2, the prompt's room.** Without the prompt `promptRoom()` gives null (block layout, extras' margin taken off), so
  nothing is reserved. The check covers the room, Home keeping it and Not now clearing it.
- **IndexedDB failing.** `showMessage` clears the copy. Home's drawing after the read and both early paints are in
  `try`.

Could (new, small):
- Clear `heldTap` on `pagehide`. A tap made just before leaving, with the page restored from the back/forward cache
  before its read, would be replayed on return.
- Undo's fallback without its value (`nutrition.js:168`) can undo an add other than the one the copy showed. The toast
  names it and offers Put back.
- My earlier Could 3 still stands: the `slow` timer covers only `open`.
- The reload mark is never cleared, so a second mismatch in the same session gets the message, not a reload. That is
  acceptable.
