# Feel Run 2, G2: food numbers at once (Fable review)

Reviewer: Fable, high effort, read only. Code: `feel2-food` at `44faeaa`, diff `fa9a335..44faeaa`.
Scope: use and security, after the two Opus reviews (`FEEL2_G2_REVIEW.md`, `FEEL2_G2_REVIEW_2.md`) and their fix round.
Own pass first; what those reviews found and was fixed is left out.

Status: **done**. No Must. One Should (new, the lead's time-zone question). Four Coulds. No app file edited, nothing
committed. Browser runs on port 8544, one headless browser at a time, server stopped after. Probes:
`/private/tmp/claude-501/s/965652555607/scratchpad/fable-g2/checks/` (`probe-a.cjs` to `probe-e.cjs`) and
`/private/tmp/claude-501/s/965652555607/scratchpad/fable-g2/hold.cjs`.

## Verdict
The copy does what the brief asks. I could not make either screen show another day's, another unit's or a restored-over
number, lose saved data, loop on the reload, or move anything at 320 or 375. The one thing to fix before the owner's
check-in is not in the copy at all: the date formatters made once in `nutrition.js` (G1's item 6, done in this step)
give the Nutrition strip the wrong weekday, date and month after a move east with the app left open.

## Must
None.

## Should

### S1. The Nutrition strip says the wrong weekday, date and month after a time-zone change with the app left open (the lead's question)
`nutrition.js:316-322`, used at `:336` and `:342` (G1's item 6, done in this step).

- The four `Intl.DateTimeFormat`s are made once, when the script runs. A formatter keeps the time zone of the moment it
  was made. The dates it is given are made as local midnight (`new Date(y, m - 1, d)`), which follows the phone's zone
  now. After a move **east** (any flight east, or the zone set by hand) local midnight is the evening before in the old
  zone, so every word comes out one day back. A move west is not affected. A reload puts it right.
- Reproduced in headless Chrome (`probe-b.cjs`, zone changed with `Emulation.setTimezoneOverride` while the page stayed
  open, Los Angeles to New York, then Tokyo):
  - the month heading over December's days reads **"November 2026"**;
  - today's button shows **"Sun"** over **21** on Monday 21 December;
  - its spoken label is **"Sunday, December 20, today"**; the 1st reads "Monday, November 30";
  - the date row just under it (`nutrition-data.js:94,98`, `toLocaleDateString` on each call) says "Mon, Dec 21", so the
    screen disagrees with itself.
  The same in Node: a formatter made under `TZ=America/Los_Angeles` gives "Monday, December 21" for
  `new Date(2026, 11, 22)` once `TZ` is `America/New_York`.
- What is **not** wrong: the day itself. `D.dayKey()` (`nutrition-data.js:84`) reads the local date from `Date`'s own
  getters, never a formatter, so the day shown, the day food is logged on, and the copy's day check
  (`food-glance.js:127`, `nutrition.js:3035`, `home-nutrition.js:322`) all follow the new zone. In the probe the copy's
  day moved to 2026-12-22 with Tokyo, in place of the old day's copy. The strip's buttons still carry the right
  `data-date`, so a tap opens the right day. Only the words are wrong.
- Why it matters: a Home Screen app stays in memory for days. A VoiceOver user has only the label, and hears every day
  as the day before. `fa9a335` and `ec47b60` do not have this (they call `toLocaleDateString` on each use).
- Fix (keeps G1's saving): make the words independent of the zone. Give the four formatters `timeZone: 'UTC'` and format
  `new Date(Date.UTC(y, m - 1, d))` in `longDay`, `renderStrip`'s `when` and the month name. A calendar date then always
  gives its own words. Add a test line that formats under two `TZ` values.

## Could

### C1. A held tap is still made after you leave and come back (open from review 1's fix check, reproduced)
`nutrition.js:152-175` (`heldTap` is dropped by `showMessage` and by an address ask, never on leaving).
- Reproduced (`probe-c.cjs`, read held 1.5 s): + Add food tapped while the copy shows, then the Home tab before the read.
  Back to Nutrition (from the back/forward cache, `persisted: true`): the Add food sheet is open, unasked.
- On the phone the gap is the read time (about 50 to 300 ms), so it needs two fast taps. Small, but it is a tap made on
  a screen the user had left.
- Fix: `window.addEventListener('pagehide', () => { heldTap = null; });`.

### C2. The room kept for the 2 kg prompt is lost every new day when Home opens first
`food-glance.js:127` (a copy of another day is removed) and `:138-139` (Home keeps `hold` only from a copy of the same
day).
- Each morning Home's read drops yesterday's copy and its write starts a new one with `hold: null`. The first Nutrition
  open that day paints from it with no room kept, so water and steps move down once when the prompt lands. After that
  the room is saved again. Shown in Node with a stand-in store (`hold.cjs`): day 1 `{ height: 141.5, width: 375 }`,
  Home's write on day 2 gives `null`.
- So review 1's S2 is fixed within a day, not across days. Home is the start page, so this is the usual order.
- Fix, either: (a) `read` leaves a copy that passes `check` but is for another day in place (still returns null, so it
  is never shown; the next write replaces it), and `write` keeps its `hold` when the view has none; or (b) accept one
  move a day while the prompt stands, and say so in the notes' Decisions, which now reads as if it never moves.

### C3. Home has no end for a read that never answers
`home-nutrition.js:262-272` and `:335`.
- Nutrition has the 5 s timer (`nutrition.js:3065`), though only for the open (review 1, C3, still open). Home has none.
  If `indexedDB.open` never answers, the card keeps the copy's numbers for good, `data-early` stays set, and nothing
  says they were not confirmed. Before G2 it stayed on dashes, which was honest.
- The numbers are today's and were right when last shown, so this is small. Not reproduced on a phone; headless, a
  held-back open keeps the copy up for as long as it is held.
- Fix: a timer as on Nutrition. After 5 s without the read, `fail(); failExtras();` (dashes), and let the read draw
  when it comes.

### C4. For the phone list: a held tap is made without the tap's own permission
`nutrition.js:174` (`node.click()` after the read), with `:935-944` (the date picker) and Add food's search field.
- iPhone Safari lets a page open a date picker or raise the keyboard only inside a tap. The made tap comes later, from
  the read. In headless Chrome the picker still opened 2.2 s after the tap (`probe-c.cjs`: `showPicker` "opened"). On
  the iPhone the date label may do nothing (`showPicker()` refused, and the fallback `focus(); click()` opens nothing
  there), and Add food may open without the keyboard.
- No fix asked: try both on the phone within the first moment after opening Nutrition. If the date label is dead,
  leave that one control out of the hold (it only needs `state.shown`, which is known).

## Checked and fine
- **The lead's question, second half.** The copy's day check uses `D.dayKey()` (`Date`'s local getters), not the
  formatters. See S1.
- **Another day or unit.** Read in code and run: the copy is used only for `D.dayKey()` in the unit now, and written
  only when the day read is still today (`home-nutrition.js:302`, `nutrition.js:928`). After a zone change that moved
  the day, the new day's copy took the old one's place.
- **Home's bars.** `home.css:185` moves a bar's width. From the copy every bar is at its value in the first frame and
  never moves (`probe-a.cjs`, 89 frames: kcal 41.7, protein 44.4, water 39.7, one value each). The same with Reduce
  Motion on. The macro text size is one value throughout.
- **Nothing moves at 375 x 812 and 320 x 568** on Nutrition from the copy (`probe-e.cjs`): the strip's place and
  scroll, date row, totals, water and steps, last weigh-in and the dock keep one position each; layout shift 0. What
  comes with the read: the strip's dots and the meals (below 833 px, under the dock), as the notes say.
- **Held taps run once.** Two taps on + water before the read: one real add (473.2 ml), one made click. Undo held: one
  made click. Two taps on Previous day: one day back (the last tap only, as decided). Home's + water is not held and
  worked before the read: 25.4 to 41.4 oz, said once, the copy updated.
- **The reload-once, with `ec47b60`'s own `index.html` and `nutrition.html` in front of the new scripts and the service
  worker active** (`probe-d.cjs`). Always mismatched, the worst case: Home 2 loads, then dashes; Nutrition 2 loads, then
  "The app was updated. Reload to continue."; the same offline. No loop. No copy is written without `food-glance.js`.
  The mark is shared, so after Home's reload Nutrition goes straight to the message in that visit (known, accepted).
- **Saved data.** The step removes only its own key (restore, a database made from nothing, a full browser). No
  IndexedDB store or other key is written differently. `run()` retries a connection closed under Home's + water.
- **Security view.** Every copied value reaches the page as text, a checked number or a checked key. The copy is in no
  backup field, no request and no cache. Nothing lists localStorage but the two colon-key counters. I add nothing to
  review 2.
- `node tools/test-food-glance.cjs`: PASS, 12 tests. `g2-food-at-once.cjs`: PASS, 96 checks, exit 0, on `44faeaa`.

## Left out (found before, fixed or ruled on)
Review 1's M1 and S1 to S4, review 2's C2 and C3: fixed, and I saw them hold. Still open from review 1 and not repeated
above: the `slow` timer covers only the open; Undo's fallback; the reload mark is never cleared; the `ec47b60` part of
`test-food-glance.cjs` reads a scratch folder and is skipped with one printed line when it is gone.

## Not tested
- A real iPhone: the read time there, C4, and whether a Home Screen app that slept through a flight keeps its old
  formatters (the fix for S1 does not depend on the answer).
- VoiceOver itself. In code: `aria-busy` is set while the copy shows; a copy that is out of date is read as it stands and
  then changes without a word. That needs a change made and the page left within the same moment, so it is rare.
- `tools/verify-project.cjs` and the long checks (`s-nutrition`, `ux-first-run`, `s-backup`): not rerun, to keep this
  Mac free; the fix check ran them on these lines.

## Fix check (2026-12-22, changed lines only)
**Ready.** Every fix holds and I found no new fault. Uncommitted on `44faeaa`; no app file edited by me. Port 8544, one
headless browser at a time, server stopped after.

Run:
- `node tools/test-food-glance.cjs`: PASS, 13 tests.
- `g2-food-at-once.cjs` (the builder's, from the checks copy): PASS, 111 checks, exit 0.
- My probes again, and `/private/tmp/claude-501/s/965652555607/scratchpad/fable-g2/hold2.cjs` for C2.

What holds:
- **S1** (`nutrition.js:320-327`, `:335-336`, `:346`). `probe-b.cjs`, Los Angeles to New York to Tokyo with the page
  open: the month heading stays "December 2026", today's weekday, number and spoken label match the new zone's date
  each time, and the 1st reads "Tuesday, December 1". `utcDate('2026-12')` gives the 1st (`d || 1`). No local-midnight
  date is left in the strip.
- **C1** (`nutrition.js:171`). `probe-c.cjs`: + Add food held, Home, Back with `persisted: true`: no sheet. A held tap
  with no leaving is still made once (the date picker opened; two taps on Previous went one day back).
- **C3** (`home-nutrition.js:338-343`). The timer is set only when the copy was painted, is cleared when the read ends,
  and only takes `data-early` off and logs. The numbers stay, as you ruled. The builder's check covers the 7 s hold.
- **C4**: a note only.

**C2, with the security view** (`food-glance.js:124-132`, `:143`):
- **Never painted.** The only two readers ask for today (`home-nutrition.js:322`, `nutrition.js:3039`), and `read`
  gives null for any other day. In Node: a copy of the 21st with 9,999, asked for on the 22nd, gives null twice and
  stays in place. Asked for a day it is not, in either direction, null.
- **Nothing of it reaches the new day but the two layout numbers.** Home's write on the 22nd gives `2026-12-22`, 250,
  the old `hold`, and no "9,999" anywhere in the stored text. Nutrition's own write sets `hold` from its own measure.
- **Never backed up or sent.** No change there: the backup is still built field by field, no file but the four that
  name the key touches it, and `food-glance.js` still has no network call (tested).
- **Still removed** on a restore and on a database made from nothing (both remove the key by name, whatever its day),
  on a full browser (`makeRoom`), on another unit (read on the 22nd in kg: gone at once), on a bad shape (gone), and on
  a failed read (`G.clear()` on Home, `showMessage` on Nutrition).
- **How long it stays.** Before, yesterday's copy went at the first read of the new day. Now it goes at the write that
  follows that read, a moment later. Both before and now it sits in localStorage until Home or Nutrition is next
  opened. The one longer case: Home's read never answers, so no write comes; the copy stays, unshown, until a later
  read. It holds nothing IndexedDB does not hold for that day. I see no security cost.
- `setHold(null)` on a kept copy leaves it yesterday's and unshown.

Could (small, none stops the merge):
- **Words now out of date.** `food-glance.js:10` still says the copy is "ignored and removed when its day is not
  today", and the list in `FEEL2_G2_NOTES.md:61-62` says the same. Now: ignored, and replaced by the next write. The
  line H2 wrote for `AGENTS.md` should match.
- **A room kept for a prompt that has gone.** If the prompt ends away from Nutrition (a weigh-in on Progress brings the
  weight back within 2 kg), Home keeps the old room into the next day, and water and steps move up once on the next
  Nutrition open. This was already so within a day; one read puts it right.
- The service worker stamp (`13aa33afe1`) needs redoing after the merge, as the notes say.
