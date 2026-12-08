# Barcode scan: general review

Reviewer: general pass. A second reviewer covers the ZXing UPC-E runtime mend, the service worker cache and the camera lifecycle in depth (`planning/BARCODE_REVIEW_2.md`); I looked at those only as far as a general review needs.
Worktree `C:\Claude\.worktrees\barcode`, branch `barcode`, head 6bc1b2f plus the uncommitted changes and the new files.
Date: 2026-12-07. I changed no repo file except this one.

## Verdict

**One fix before this is committed (M1), three more before it is merged with the food search (M2 to M4).** Nothing found loses or damages saved data.

The owner's four requirements are met:

| Requirement | Result |
| --- | --- |
| The reader in its own cache, not in the offline shell list | Met. `barcode-zxing-0.23.0`, filled after install and on first use, kept by `activate`; a test asserts nothing under `vendor/` is in `shellFiles`. A scan with the network off worked in the browser check. |
| EAN-13, EAN-8, UPC-A and UPC-E only | Met. Other formats are refused by name and the reader is only told about the four. One wrong read is possible inside these four (M1). |
| Typing the number is always offered | Met. **Type the number** is on the scanner from the first moment, and the typed field opens by itself with the reason for all five failures (denied, no camera, busy, no camera API, reader not loaded). I confirmed the fifth by hand; the browser check does not cover it (S3). |
| An unknown barcode opens the new-food form with the code attached | Met, and the food is found by the next scan. Two cases break "the next scan finds it" (M1, S1). |

The standards: verify-project passes (19 barcode tests); 375 and 320 px have no sideways scroll, and every control is at least 44 px and named in every state the check visits; existing data and old backups are untouched, since the food's `barcode` field and its check were already in `main` (I read 2dcf8ed's line); the licence is credited and its text ships beside the file.

## Must fix

**M1. Part of an EAN-13 reads, every frame, as a valid UPC-E. Refuse UPC-E number system 1.**
`nutrition-barcode.js:249` (the mend tries number systems 0 and 1), also `:43`, `:71`, `:196-197`.
The first half of every EAN-13 that starts with 1 to 9 is, bar for bar, a UPC-E with number system 1 whose check digit is the EAN-13's first digit: the two parity tables are the same table. The EAN-13's centre guard plus the first bar of its right half looks like the UPC-E end guard. When the right half is not read and the left half is, the reader returns a UPC-E, and for about 1 code in 10 its check digit passes.
Measured in Node with the vendored reader and the mend, on barcodes drawn from the GS1 patterns (every one read correctly when whole and centred):
- 387 of 4,000 EAN-13 codes starting 1 to 9 have a left half that checks as a UPC-E.
- For 70 of those 387 (about 2 % of all such codes; by the bar patterns, mostly ones whose seventh digit is 3 or 7) **the wrong code is read whenever the right end is not fully in the picture**. I took four such codes and cut the picture at ten places: on three of them the wrong UPC-E came back at every cut from module 57 (just past the middle) to the last bar, and also with only the white margin on the right missing. The fourth gave no read. Example: 7893471742448 reads as 0 189100 003477.
- For the other candidates it needs the right half lost exactly from its first bar (glare with a sharp edge): 347 of 387. Rarer in life.
- Hiding every possible part of the code, either way up: 14 of 150 EAN-13 codes gave a wrong read as built; **1 of 150 with number system 1 refused** (tried in a scratch copy), a freak inside a code full of zeros.
Failure for the owner: an imported pack held a little too close, so the right end of its barcode is at the edge of the frame. The same wrong code reads twice in a row ("twice in a row" cannot help; the read is identical every frame). New food opens with a code that is not the pack's. Saved, the food carries the wrong code, and a later clean scan of the pack does not find it. After the merge the wrong code is also sent online. For the affected packs this is the normal outcome, not a rare one. UPC-A packs (US goods) are not affected: an all-odd left half is not a UPC-E.
Fix: accept only number system 0 for UPC-E, from the camera and typed. `for (let system = 0; system <= 0; ...)` in the mend, `/^0\d{7}$/` in `expandUpcE`, `/^0/` at `:71`, and a unit test that draws an EAN-13 with its right side cut off and expects no read. Number system 1 was in the old UPC rule book, but as far as I know GS1 issues zero-suppressed codes only for prefixes starting 0, so nothing real is lost; I could not check the GS1 text online from here. The second reviewer owns the mend and should confirm.
What stays after the fix is ordinary for this kind of reader and not the mend's doing: a code hidden at one exact spot can read as another format with a passing check digit (4 of 150 UPC-A codes gave an EAN-8 at some spot). No change asked for; it is one reason the form shows the code it read.

### Must fix before the merge with the food search

These cannot go wrong today, because this branch has no online lookup. They go live the moment `window.nutritionLookup` exists.

**M2. A typed barcode holds the page's write lock for the whole lookup, so a Log tap is silently ignored.**
`nutrition-scan.js:283-289`. `find` awaits `handle(code)`, and `T.action` runs it inside `once()` (`nutrition.js:837-848`), whose `busy` flag is shared by every save on the page. `handle` awaits the lookup (up to 15 s; 8 s with the food search's own limit).
Failure, reproduced in the browser with a stand-in lookup that takes 4 s: type a code, tap Find, tap Back while it looks, pick a food from the list, tap **Log**. Nothing happens: no entry, no message, the sheet stays open. A second tap after the lookup ends works. On a slow signal in a shop this is just what a person does.
Fix (small, do it on this branch now): do not await the lookup inside `once`. `const find = () => { const code = B.read(input.value); if (!code.ok) { typeView(problem, input.value, code.error); return; } handle(code); };`. The camera path already calls `handle` outside `once`. Add the case to `s-barcode.cjs`.

**M3. The privacy notice (D20) has no place in the contract.**
The spec shows the notice the first time you tap the scan button. The builder deferred it to the merge (D153), which is right for this branch: the two new scripts send nothing but the request for the reader file (checked). But the adapter cannot show it. `handle` (`nutrition-scan.js:239-248`) drops the lookup's answer when its "Looking up" line is no longer on screen, so an adapter that swaps the view for the notice has its answer thrown away. The food search's `lookupBarcode` does not check the notice either; its notice lives in `nutrition.js` (food-search branch, lines 941-953).
Fix at merge, one of:
- At the Scan tap, as the spec says: `openScan` shows the food search's notice when `onlineNoticeSeen` is not set. Continue opens the scanner. Not now opens the scanner with the lookup off for that scan (your own foods still work; an unknown code goes to the form with the plain "Add the food once" line).
- Or before the first lookup: `handle` awaits a `ctx.allowLookup()` before it draws "Looking up".
Either way the scanner must take the lookup (or "no lookup") from `ctx`, not from the global. This is an owner-visible choice; see the last section.

**M4. A food found by a scan must go to the food search's check screen, with the scanned code. D151 says "should"; it is a must.**
`nutrition.js:1138-1143` and `:1192`, `nutrition-barcode.js:160-172`. `formDraft` leaves a number the service did not give blank, and the plain New food form reads a blank macro as 0. Checked with the food search's own product shape: a product with fat not given saves as `fat: 0`, `source: 'off'`, with no warning. That breaks the food search's D125 and D126 (a number not given is never 0; each macro must be typed; "Not given: fat. Check the label."). Fibre and the label rule are dropped too.
Fix at merge: on `found`, use the food search's `showFoodForm(null, showMain, '', product)` path, and force the saved barcode to the scanner's `code.gtin`. The food search's `lookupBarcode` keeps the service's own code when it has one (`nutrition-online.js:328`; its comment says the opposite of what the code does), so a product the service files under another code would be saved under a code the next scan does not produce. Then delete `formDraft`, the `found` branch and this branch's copies of the two Open Food Facts lines.

## Should fix

**S1. Eight digits that check both as an EAN-8 and a UPC-E: typed first, scanned later, the food is not found.**
`nutrition-barcode.js:91-95`. A typed 8-digit code that checks both ways is stored in the EAN-8 form, and My foods is searched for both forms. A scanned code is searched for one form only. About 1 UPC-E in 10 also checks as an EAN-8.
Failure, reproduced in the browser: the camera fails on a small can, so you type `00000116`. It is saved as `0000000000116`. Next week the camera reads the same can as the UPC-E it is: `0000100000016`. Not found; New food opens again. The form's promise, "the next scan of this barcode finds it", is false here, and a duplicate follows.
The same gap sits between the two branches: the food search stores an 8-digit code from the service in the EAN-8 form (its `barcodeKey` does not know UPC-E), and the scanner reads that pack as the expanded form.
Fix: give a scanned code its other form too. For a scanned UPC-E whose 8 digits check as an EAN-8, add `00000` + the 8 digits to `also`. For a scanned EAN-8 starting with 0 that checks as a UPC-E, add the expanded form. The mended ZXing hands back the 12-digit form, so this needs a small `compressUpcE` (the reverse of `expandUpcE`) with a round-trip test over every rule. `findOwn` already follows the list's order. At merge, make the food search's `barcodeKey` call `nutritionBarcode.read`, so there is one rule, not two.

**S2. Typing a barcode leaves the sheet's "not saved yet" guard on for the next screen.**
`nutrition.js:775` sets `dirty` on any typing in the sheet; nothing clears it when the typed code is accepted.
Reproduced: type the code of a food you already have; its amount step opens. A tap outside the sheet, or Escape, now answers "Not saved yet. Use Back or Done to leave without saving." and stays open. The same amount step reached from the list closes on that tap. The same on the scanner itself after **Try the camera again** with something typed, where the camera then stays on behind the message.
Fix: clear the guard when the scanner hands over. In `openScan` (`nutrition.js:960-963`): `showAmount: food => { dirty = false; showAmount(food); }`, the same for `newFood`, and when the typed view goes back to the camera. Add the amount-step case to `s-barcode.cjs`.

**S3. Tests: three gaps against "a test for every new rule".**
I broke 49 rules of `nutrition-barcode.js` one at a time in a scratch copy; the unit tests caught 46. That is good. The gaps:
- `tools/test-barcode.cjs:76`: `'512345000062'` is meant to prove that 12 digits with number system 5 are never a UPC-E, but its check digit is wrong (it should end in 0), so it is refused for that and the rule is not tested. Removing the `/^[01]/` test at `nutrition-barcode.js:71` passes every test. Use `512345000060`.
- "The reader could not load" is in no test. I ran it by hand (a wrong file name, then the right one and **Try the camera again**): the right words show and it recovers. Add it to `s-barcode.cjs`.
- `problemText` (which words for which failure) and the band that is read (90 % by 40 %, at most 960 px, D146) live in `nutrition-scan.js`, which Node cannot load, so neither has a unit test. Move both into `nutrition-barcode.js` as pure functions and test them there.
The mutant that survives on the mend's self-check (always answering "it works") is hard to test; I would leave it.

## Optional

- **O1. Put the cursor in the field after "Type the number".** `nutrition-scan.js:296` focuses the field only when there is a problem or an error. When you chose to type, focus goes to the heading and it takes one more tap to get the keypad.
- **O2. The hint under the field.** "The 8, 12 or 13 digits under the bars." On a US pack the first and last digits are small and sit beside the bars, and people leave them out. "All the digits by the bars, including the small ones at each end." would save some refusals.
- **O3. No way to put a scanned code on a food you already have.** The owner has foods from before the scanner. Scanning one of them opens New food; the only choices are a duplicate or Back. A "This is one of my foods" choice on that form, or "Add barcode" on the edit form, would close it. A follow-up for the owner to rule on, not for this step.
- **O4. Shop-printed codes.** A code starting with 2 (or 02 as a UPC-A) is printed in the shop and often holds the weight or price, so the next pack has a different code. Saving one promises a match that will not come. Low priority.
- **O5. The "Looking up" screen is titled "Scan barcode" for a typed code too.** `nutrition-scan.js:243`.
- **O6. The hash test proves only that the file has not changed since the builder saved it.** `tools/test-barcode.cjs:401-402`. "Unchanged from npm" needs one comparison against the registry's copy. The registry was not reachable from here, so this is not verified by me. Same for whether the package ships a NOTICE file; the vendored licence file is the Apache text plus the jai-imageio notice.
- **O7. Publishing check.** There is no `.nojekyll`. As far as I know GitHub Pages' Jekyll leaves out only `vendor/bundle`, `vendor/cache`, `vendor/gems` and `vendor/ruby`, so `vendor/zxing-0.23.0.min.js` should be published, but nothing here proves it. After the first push, open the reader's address once. If it were missing the app would stay safe (the typed field with "The barcode reader couldn't load"), but the camera would never read on the iPhone. Add it to the phone list.
- **O8. The worker saves whatever answers 200 for the reader and then serves it first for ever.** A check that the answer is JavaScript before saving would rule out a bad copy. The second reviewer's area; noted only.
- **O9. One source line, two wordings.** "Check the numbers against the label." here, "Check them against the label." in the food search. Falls out of M4.
- **O10. The credit.** Under the camera is fine for now. When the credits page exists (Stage 7), list ZXing there with a link to the licence file.

## Rulings on D140 to D153

| # | Ruling |
| --- | --- |
| D140 | **Upheld.** One file, in the repo with its licence, loaded only on Scan and only without a full native detector (the browser check confirms nothing under `vendor/` is asked for until Scan). Not verified by me: the hash against the registry (O6). |
| D141 | **Upheld.** The expansion and the padding are right; I checked the four expansion rules by hand and against a real pack (UPC-E 04963406 gives UPC-A 049000006346). Sending a UPC-E as its UPC-A stands for now; see the open question in the contract section. |
| D142 | **Upheld with changes.** Trying EAN-8 first is a fair guess, but the guess must not break the match: scanned codes need both forms too (S1). Number system 1 goes (M1). |
| D143 | **Upheld with a change**, subject to the second reviewer. Mending at run time and proving it on a drawn code is the right shape, and the vendored file stays as published. Take number system 1 out (M1). |
| D144 | **Upheld.** |
| D145 | **Upheld.** This is the owner's requirement, and it is met and tested. |
| D146 | **Upheld, with a note for the owner.** The spec says a full-screen scanner and a button called "Scan barcode"; the build is inside the add sheet and the button says "Scan". Both read well at 375 and 320 and the buttons sit in thumb reach. The phone test should decide whether the camera box is big enough; M1 shows why framing matters. |
| D147 | **Upheld** (the second reviewer goes deeper). Every stop the browser check tries held. |
| D148 | **Upheld.** The words are plain and each says what to do. Test the fifth one (S3). |
| D149 | **Upheld with a change** (S1). A follow-up worth the owner's eye: O3. |
| D150 | **Upheld with changes.** One seam is right and its outcomes are well tested. It needs: no write lock across the lookup (M2), a place for the notice (M3), and the scanned code kept on a found food (M4). |
| D151 | **Changed.** "A found food should go to the check screen at merge" becomes "must" (M4). The other lines stand. |
| D152 | **Upheld.** `main`'s rule (2dcf8ed, `nutrition-data.js:1836`) is the same line; `main` does not check `source`, so `'off'` is safe there; the index was in version 1. Old backups restore unchanged; `main` keeps a code on edit and on logging. |
| D153 | **Upheld for this branch.** No torch, no photo fallback, and nothing is sent, so no notice is owed yet. The notice becomes a merge blocker (M3). |

## The lookup contract and what the merge adapter must do

**The contract is sound as a seam.** The scanner asks `window.nutritionLookup.lookupBarcode(code)` and understands `{ status: 'found', food }`, `{ status: 'not-found' }`, `{ status: 'offline' }`, `{ status: 'error', message }`; anything else, a throw or 15 s of silence is handled and tested. The food search answers `{ ok, product }`, `{ ok, notFound, barcode }` or `{ ok: false, error, message }`. Both store the same 13 digits for EAN-13, UPC-A and EAN-8. The codes the scanner sends (8, 12 or 13 digits, a UPC-E already expanded to 12) all pass the food search's own check.

The adapter itself is small:

```js
window.nutritionLookup = {
  async lookupBarcode(code) {
    const r = await window.nutritionOnline.lookupBarcode(code);
    if (r?.ok && r.product) return { status: 'found', food: r.product };
    if (r?.ok && r.notFound) return { status: 'not-found' };
    if (r?.error === 'offline') return { status: 'offline' };
    return { status: 'error', message: r?.message ?? null };
  },
};
```

The food search's messages ("Open Food Facts is busy...", "That's the most lookups for a minute. Try again in 12 seconds.") are all under 200 characters and read correctly on the form.

What the merge must do beyond those lines:

1. **M2**: free the write lock (fix it on this branch now).
2. **M3**: the privacy notice before the first lookup, and the lookup taken from `ctx` so "Not now" can switch it off for a scan.
3. **M4**: `found` goes to the food search's check screen; the saved barcode is the scanner's `code.gtin`; `formDraft` and the duplicate lines go.
4. **One rule for codes** (S1): the food search's `barcodeKey` and `checkDigitOk` call `nutritionBarcode`, so an 8-digit UPC-E from the service and from the camera end in the same 13 digits.
5. **The same lines of `nutrition.js` are edited on both branches**: `showFoodForm`'s fourth argument (`from` here, `online` there), its save line and its heading, and the `ways` row. Also `service-worker.js` (the shell list, then a restamp), `nutrition.html`, `verify-project.cjs`, `CLAUDE.md`, `AGENTS.md`. Merge by hand, then run both `s-barcode.cjs` and `s-food-search.cjs`.
6. **An open question to settle with two live requests** (the service was not reachable from here): is a UPC-E pack listed in Open Food Facts under its 8 digits, under its 12-digit UPC-A, or sometimes each? The scanner sends only the UPC-A. If packs are listed under the 8 digits, a real product comes back "not in Open Food Facts". Try 04963406 and 0049000006346 (the same can). If both forms are in use, the contract needs a second code, `lookupBarcode(code, { also })`, tried only on not-found. It costs one more of the 15 reads a minute.

## Checks run

- `node tools/verify-project.cjs` in the worktree: **PASS** (211 profiles, 4,768 references, 19 barcode tests, every other suite as before).
- Served on port 8152 from a scratch copy of `tools/serve.cjs` with its root set to the worktree; stopped afterwards.
- Browser checks against that server (`node cdp.cjs <script>`, `APP_BASE_URL=http://127.0.0.1:8152/`), every one exit 0 with no page errors:
  - `s-barcode.cjs`: 108 checks pass.
  - `s-nutrition.cjs`: 1,041 checks pass, with `s-barcode.cjs` chained at its end.
  - `s-home.cjs`, `s-backup.cjs`, `s-data-safety.cjs`: pass.
  - `s-a11y.cjs`: passes here in full (256 checks), including the water and steps naming line it was expected to stop at.
- My own probes, kept in the scratchpad, not in the repo:
  - a mutation run over `nutrition-barcode.js` (49 rules broken, 46 caught; S3);
  - partly hidden barcodes through the mended reader in Node, as built and with number system 1 refused (M1);
  - a browser scenario for the reader failing to load, focus, the guard after typing (S2), the write lock (M2), the 8-digit case (S1) and the four ways at 320 px (the words fit: 56 px in 66 px buttons, 13 px type).
- Read by eye: the scanner, the found form, the denied screen and the four ways at 320 px. No clipping; the buttons are in reach.
- Not done, and not possible here: anything on the iPhone; any live request to Open Food Facts or the package registry (both fetches were blocked).

## Decisions I made myself that change what the owner sees or does

I changed nothing in the app. These are the calls in this review that would change what the owner sees if the lead takes them, so they should not pass unseen:

1. **UPC-E with number system 1 is refused** (M1), from the camera and typed. An 8-digit number starting with 1 that is not a valid EAN-8 would get "That number doesn't look right. Check the last digit." I believe no real pack is affected.
2. **Where the privacy notice appears** (M3). I recommend the Scan tap, as the spec says, with "Not now" still opening the scanner but looking nothing up online for that scan. The other choice is to ask only when an unknown code is about to be sent.
3. **The scanner inside the add sheet, not full screen** (D146). I ruled it acceptable. The spec said full screen; the phone test should confirm it.
4. **Wording I suggested**: the hint under the typed field (O2). Not applied.
5. **A follow-up I raised**: attaching a scanned code to a food you already have (O3). Not built, not decided.
