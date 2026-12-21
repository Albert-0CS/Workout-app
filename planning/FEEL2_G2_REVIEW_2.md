# Feel Run 2, G2 review 2: data security (Opus 5.5, extra-high)

Reviewer 2 of 2 for G2 (food numbers at once), read only. Worktree `feel2-food`, uncommitted on `fa9a335`.
Rules: data-security-pass (both reviewer scopes, as they apply). Started 2026-12-21.

## Status
Done. **No Must, no Should.** Three Coulds. App files not edited, nothing committed.


## Read so far (code)
- `food-glance.js` build/pack/check: every string in the copy is built from fixed words (`daySummary` macro names,
  the `dietStyles` list's names, the note and fibre templates) plus numbers formatted by `fmtInt`/`fmtGrams`. No field
  takes a food name, brand, meal, typed note or a stored style id (an unknown id gives null). `pack` copies named
  fields only.
- Painting: Home `draw`/`drawExtras` use `textContent`, `setAttribute`, `replaceChildren` with strings; Nutrition uses
  `h()` (text as `textContent`, attributes by `setAttribute`). No `innerHTML` in any changed file. The selector
  `[data-food-macro="${line.key}"]` takes only the three checked keys. `--fill` takes a checked number 0 to 100.
- Nothing enumerates localStorage except `first-run.js` and `storageUsed` (both only `workout-optimizer:` keys), here
  and in `ec47b60`. `exportAll` and the download build the file field by field. No coach file names the key or reads
  the food card's DOM. No `fetch`, beacon, `postMessage` or console log of the copy in any changed file.
- Hosting (earlier pass, `SECURITY_PASS_REVIEW_2.md` 169-173): no other site on `albert-0cs.github.io`. Any future one
  could already read the `workout-optimizer-nutrition` IndexedDB, which holds all of this and more.

## Tested (headless Chrome, port 8522, stopped after; scenario `scratchpad/review-g2b/g2-security.cjs`, 76 checks, all ok, no page errors)
- **What the key holds.** Entries logged with the name `<img src=x onerror=...>SECRETFOOD`, brand and note fields, a
  Keto target and 750 ml of water. The copy written by Home and by Nutrition (1,100 characters) holds only the 14
  documented fields. No name, brand, note, id or `<`. Nutrition's own screen did show the name, so the entries were read.
- **Injection.** A copy of the right shape for today, with `<img src=x onerror="window.__pwn=1"><b>X</b>` in every
  text field (style, note and fibre included), passes `check` and is painted in the first frame on Home and Nutrition
  as plain text. No element with an `on*` attribute was ever added (MutationObserver from before the page's scripts),
  `window.__pwn` stayed unset, and the read replaced the copy with the real one.
- **Crafted and oversized values.** Extreme numbers that pass the check (1e308 kcal, water, steps and last add, percent
  2^53, 200-character texts): no page error on either page, corrected by the read. Not JSON, a 3 MB string, 200,000
  levels of nesting, `__proto__` (no pollution), a 201-character text, macros out of order, fill 101, another day, an
  array, a number: each ignored and removed (Home showed dashes), no page error, the real copy written after the read.
- **Never sent, never cached.** 1,643 requests over the run, all to the app's own address. None carried the key, a
  number word or a name. No Cache Storage entry holds a copy.
- **Wipe.** Food database deleted with localStorage kept: opening Settings (no `food-glance.js`) removed the key by
  name. Home after the same wipe showed the old 1,100 for 2 frames, then 0, and the copy became 0.
- `node tools/test-food-glance.cjs`: PASS, 9 tests.

## Checked in code, not in a browser
- Backup: `exportAll` (`workout-storage.js:442-456`) and `download` (`home-data.js:66-75`) name their fields; the
  builder's check also read the downloaded file. Restore clears first (`home-data.js:147`), on Home or in Settings.
- AI coach: no coach file names the key, `foodGlance` or the food card's DOM. Logs: the changed files log only error
  reasons, never the copy.
- `storage` events: each write sends the copy to other same-origin tabs. Every listener in the app filters by key, and
  `first-run.js`'s re-check counts only colon keys.
- `ec47b60`: enumerates localStorage only in `first-run.js` and `storageUsed`, both colon keys only.
- No `delete all data` exists in the app. A wipe is the browser's own clearing (both stores together) or the database
  going alone, which `nutrition-storage.js:22-26` covers.

## Findings

### Must
None.

### Should
None.

### Could
1. **Old numbers for about 2 frames after the food database alone is wiped** (`home-nutrition.js:300-306`,
   `nutrition.js:2963-2976`). Scenario: Chrome's storage eviction or DevTools removes IndexedDB but keeps localStorage
   (Chrome's quota eviction does not cover localStorage). The next Home shows the old kcal for about 33 ms, then 0.
   These are the same person's numbers for today, on the same device, as shown before, and the read removes them. A
   full clear (Safari's site data, the 7-day rule, deleting the Home Screen app, Chrome's Clear site data) removes both
   stores, so nothing shows. My ruling on the overseer's question: this meets "ignored after a wipe" for data
   security. Fix: none needed. Keep the note in the Decisions. No synchronous check exists before the first frame.
2. **The copy is not on the storage-full list** (`workout-storage.js:998-1006`, not one of G2's files). Scenario: the
   browser's storage is full and a workout draft won't fit. `withRoom` drops the AI coach's record of what it sent,
   then the rules coach's log, but keeps the 1.1 KB copy, which can be thrown away and rebuilt. Fix: add a first
   `makeRoom` step, `localStorage.removeItem('workout-optimizer.food-shown')`, returning true if the key was there.
   Later list, or at the merge.
3. **`check` accepts unknown fields** (`food-glance.js:65-77`). Scenario: a copy with an extra field
   (`"secret": "..."`) passes, is painted from its known fields, and stays in localStorage until the read's write
   replaces it (tested: it was replaced). Nothing paints, backs up or sends an extra field, so nothing leaks. Fix
   (about a minute): reject a copy whose top-level and nested keys are not exactly the packed ones, so "used only whole"
   holds strictly.

## Not tested
- A real iPhone: Home Screen app storage, and what an iCloud or Finder device backup holds. It would hold this key
  along with the IndexedDB that already has all of it.
- Real Anthropic and Open Food Facts requests: not made. The coach was checked in code only.
- The GitHub account's private repositories with Pages (gh not used). The earlier pass found no other site on the
  address.

## Fix check (2026-12-21, changed lines only; no browser needed)
**Ready.** No new Must, Should or Could for data security.
- **`hold`** (`food-glance.js:74-80`, measured by `nutrition.js:177-185`): only `{ height, width }`, two layout numbers in
  CSS pixels (height up to 600, width a whole number up to 10,000), or null. It holds no words and no weight. A non-null
  value says only that the 2 kg prompt is on the screen, which the screen already shows. The body weights it comes from
  are already in `workout-optimizer:bodyweight`. Probed in Node: a `hold` with an extra field, a text height or a height
  over 600 is refused.
- **C3:** `keysAre` requires exactly the packed keys at every level. Probed: an extra top-level key, an extra key in
  `water`, an own `__proto__` key and a missing `hold` are all refused; the exact copy is accepted.
  `test-food-glance.cjs`: PASS, 12 tests.
- **S3 mark** (`home-nutrition.js:308-312`, `nutrition.js:3022-3027`): `sessionStorage`
  `workout-optimizer:food-glance-reload` = `'1'`. It holds nothing personal and stays in that tab only, gone when the
  tab closes. It is never removed by code, which is fine: it is "once a visit" by design. `first-run.js`'s
  `hasSavedKeys` and `storageUsed` read only localStorage, and `exportAll` names its fields, so the mark is never counted
  as saved data and never goes in a backup.
- **C2** (`workout-storage.js:998-1003`): the new first `makeRoom` step removes only `workout-optimizer.food-shown`,
  and returns false when the key isn't there, so the next step runs. No real data is touched before the AI log, as
  before.
- **IndexedDB failing:** `showMessage` (`nutrition.js:73-75`) clears the copy, and Home's failed read and drawing
  errors clear it too. A cleared copy only means dashes or a wait on the next visit.
