# Barcode scanner

**Barcode scan (step 2f, built 2026-12-05, changed in review 2026-12-08, wired to the food search at the merge of 2026-12-08; D21, D140 to D153, D160 to D170 and D171 to D174 in `Nutrition - Decisions.md`).**
**Scan** is the first of four ways in on the add sheet.
`nutrition-scan.js` (`window.foodScan`) opens the camera in the sheet (`getUserMedia` with the back camera at 1920 x 1080, a 4:3 box and a frame guide, **Type the number** and **Cancel** at the bottom) and reads the middle band (up to 1,280 px wide) about 6 times a second; a code must read the same twice within 1.5 s.
The reader is the browser's `BarcodeDetector` when it reads all four formats (Android Chrome), else ZXing for JavaScript 0.23.0 (`vendor/`, Apache-2.0, its licence beside it), loaded by a script tag only when you scan.
**ZXing 0.23.0's UPC-E reader is broken** (it reads nothing, its UPC-E to UPC-A step runs out of memory, and a table entry is wrong): `nutritionBarcode.fixZxingUpcE` mends it at run time as strictly as Java ZXing (number system 0 only, its own parity table, the whole end guard and its margin) and proves it on a UPC-E drawn in memory, else UPC-E is left out of the camera; never edit the vendored file.
A short code (EAN-8, UPC-E) read by ZXing counts only with white on both sides (`decodeZxing`), so a partly seen long code is never read as one; the unit tests draw cut, scratched, glared and upside-down codes and expect the right code or nothing.
Only EAN-13, EAN-8, UPC-A and UPC-E are read.
UPC-E is number system 0 only.
A code is stored in the GS1 13-digit form (UPC-A with a leading 0, EAN-8 left-padded, UPC-E expanded to UPC-A first; `nutrition-barcode.js`, pure, `window.nutritionBarcode`); 8 digits that check both as an EAN-8 and as a UPC-E are looked for under both forms (`compressUpcE`).
Your own foods are checked first (offline; the amount step opens), then the online lookup, which the scanner takes from its caller (the contract is at the end of this file): `openScan` in `nutrition.js` passes `ctx.lookup` (`nutritionOnline.scanLookup`, the food search's client and its limit of 15 reads a minute), `ctx.beforeLookup` (the food search's privacy notice at the Scan tap, only while this phone has not agreed and has a signal; Continue is remembered, Not now scans with no lookup) and `ctx.found` (the food search's check screen, with the scanned 13 digits as the food's barcode, never the service's own code; D173).
Not found, offline or an error opens the New food form with the code attached and one line on why, so the next scan finds it.
One rule for codes (D171): the food search reads every code with `nutritionBarcode.read`, and a UPC-A not found is asked for once more under its 8-digit UPC-E when that is not also a good EAN-8 (D172).
The stand-in `window.nutritionLookup` and `formDraft` are gone (D174).
The camera stops on success, on leaving the view, on closing the sheet and when the page is hidden (pagehide too), and starts again fresh when the page comes back to the scanner; a camera taken away mid-scan is asked for again once.
Find runs outside the sheet's write lock.
Denied, no camera, a busy camera, no camera API or a reader that could not load open the typed field with the reason; typing takes 8, 12 or 13 digits and checks the last digit.
A food's `barcode` (13 digits or `null`) was already in the data contract and in `main`'s checks, so `nutrition-data.js` did not change; the food form shows it and, when editing, **Remove barcode**.
Credit: "Barcode reading by ZXing, under the Apache License 2.0." under the camera when ZXing reads.
Tests: `node tools/test-barcode.cjs` (run by `verify-project.cjs`; it also decodes the four formats with the vendored ZXing in Node); browser check `s-barcode.cjs` (a fake camera from a canvas; run by `s-nutrition.cjs` on branches that have the scanner).
Not yet seen on an iPhone.

## Contract between the scanner and its caller

`window.foodScan.open(ctx)` takes, from `openScan` in `nutrition.js`: `foods()`, `showAmount(food)`, `newFood({ barcode, found, note })`, `back()`, `settle()`, and three optional hooks. Without them the scanner behaves as on this branch (the global `window.nutritionLookup`, if any; a found food fills the New food form).
- `lookup(code)`: the online lookup. `code` is the code as scanned (8, 12 or 13 digits; a UPC-E is sent as its 12-digit UPC-A), already checked, and not in My foods. It must answer `{ status: 'found', food } | { status: 'not-found' } | { status: 'offline' } | { status: 'error', message }`; anything else is "unavailable", a throw or 15 s of silence an error, and `message` is shown only as text of at most 200 characters. For the food search: `lookup: async code => { const r = await nutritionOnline.lookupBarcode(code); if (r?.ok && r.product) return { status: 'found', food: r.product }; if (r?.ok && r.notFound) return { status: 'not-found' }; if (r?.error === 'offline') return { status: 'offline' }; return { status: 'error', message: r?.message ?? null }; }`.
- `beforeLookup()`: awaited once at the Scan tap, before the camera opens (the lead's ruling: the privacy notice, D20, shows there). It may show its own view in the sheet; resolve `true` to allow the lookup for this scan, `false` (Not now) to scan without it (your own foods still work; an unknown code opens the form with the plain line). If the sheet was closed meanwhile, the scanner does nothing.
- `found(food, gtin)`: where a found food goes, the food search's check screen (D125), given the product and **the scanned 13-digit code**, which must be the barcode saved (never the service's own code).
