Nutrition design review, 2026-12-02, by the Fable reviewer

## Verdict

**2b is ready to build once six note corrections are made (marked "blocks 2b" below). No redesign is needed.** The other corrections block 2c, 2d, 2e or 2f, not 2b.

How I checked: recomputed every worked example with a script; measured a five-tab bar in a headless browser against the real `styles.css` and font from 320 to 800 px; opened and screenshotted the mock at 375 and 320 px; made live requests to Open Food Facts; read the package registries for the barcode libraries. Nothing in the app or vault was changed; my scratch files are in the session scratchpad under `review\`.

**All worked numbers recompute exactly:** the five target rows, the prefer-not-to-say check (1453.25, 1998.2, 2000), the lb conversion (85.003 kg, 180.34 cm), the trend table (79.96, 79.984, 79.9256, 79.749736), the projected date (2027-01-27), the day totals (767 / 50.3 / 112.6 / 18.8), the slot times and the three barcodes. The errors are in the rules around them.

## 1. Errors to correct in the notes

**Nutrition - Targets.md**
- **Line 65, example 5 real pace.** It uses the capped deficit before rounding (0.566), while line 64 uses TDEE minus the final target. Use one rule: real pace = (TDEE − final target) × 7 / 7700. Example 5 becomes (2488.5 − 1870) × 7 / 7700 = **0.562 kg a week**. Example 3 stays 0.145.
- **Line 45, the floor can raise a target above maintenance.** Female, 70, 150 cm, 45 kg, sitting: BMR 876.5, TDEE 1051.8. The note's rule gives 1,200 kcal on Lose and on Hold, a surplus of 148 kcal a day. Correct rule: the floor only limits a deficit, `target = max(TDEE − deficit, min(floor, TDEE))`; Hold and Gain are never floored. Add this as example 6: **1050 kcal, 90 P, 29 F, 107 C**, with the message "Your estimated needs are already at or below the lowest target this app sets, so it has not set a deficit."
- **Line 52, carbs below 0.** Dropping fat to its floor and showing 0 carbs can still leave 4P + 9F above the target, which breaks the promise in the same line. Add: protein is then lowered to `floor((kcal − 9 × fat) / 4)`. Only hand edits can reach this.
- **Line 66, lb example has no expected output.** Add it: the conversion is not rounded before the formula; BMR 1832.16, TDEE 2839.85, **2370 kcal, 170 P, 66 F, 274 C**.
- **Line 23.** "Moves the result by 5 kcal" is BMR only; the target moves 6 to 9.5 kcal and can flip the rounded figure by 10. The pure function must take the age, so tests do not depend on the clock.
- **Line 72.** The 2 kg prompt needs the trend, which is 2d. In 2c compare the latest weigh-in; switch to the trend in 2d.

**Nutrition - Weight Tracking.md**
- **Lines 36 to 38, weekly change reads low for the first month.** The trend starts at the first weigh-in with no lag, then builds a 9-day lag. Under a steady true loss of 0.5 kg a week with daily weigh-ins, "trend difference over 14 days ÷ 2" shows −0.25 on day 14 (50 %), −0.38 on day 21 (76 %), −0.44 on day 28 (89 %), −0.47 on day 35 (95 %). At the note's 14-day threshold the projected date is about twice too far. See D16.
- **Lines 43 and 44.** 0.05 kg is not 0.1 lb (0.045 kg), and 0.5 kg is not 1 lb. State that the tests are in kg and lb is display only.
- **Lines 14 (Day Log) and 42.** "Wed 2 Dec" and "27 Jan 2027" do not match the app, which formats dates as en-US ("Dec 2", "Jan 27, 2027", `dateWord` in `home-data.js`).
- **Line 45.** "Planned pace" must be the real pace after cap and floor.

**Nutrition - Data and Storage.md**
- **Line 22 against Build Order line 65 (blocks 2b).** One says entries store rounded numbers, the other says day totals are sums of unrounded values. Both cannot hold, because the day is rebuilt from stored entries. 3 × 50 g of a 389 kcal food gives 585 from stored values and 584 from unrounded. See D8.
- **Lines 23 and 35, tombstones on natural keys (blocks 2b).** Delete a waist measurement, back up, enter it again, back up again; restoring both files onto a new phone drops the re-entered value, because the first file's tombstone blocks it. See D9.
- **Line 75 (blocks 2b, the schema is created then).** Image and thumbnail in one record means the photo grid loads every full image. See D9.
- **Lines 94 and 95, restore order (blocks 2b).** Nutrition first is the wrong way round. `restoreBackup` can throw `unfinished-workout` (`workout-storage.js` line 520) or hit the quota, and `home-data.js` line 168 then says "Nothing was changed" after food was already merged. See D10.
- **Build Order line 34 (blocks 2b).** "`exportAll` gains the nutrition part (async)" would break the synchronous contract that `tools/test-backup.cjs` uses 40 times. See D10.
- **Line 106.** An entry is 396 bytes compact and 599 as `download()` writes it (indented). 15 a day is 2.2 MB or 3.3 MB a year, not 1.6. The 25 MB limit is about 7.5 years away.
- **Line 20.** `toISOString()` is UTC, not "with time zone".

**Nutrition - Food Database and Barcode.md** (details in section 5)
- **Line 22.** Product lookups are limited to **15 a minute**, not 100.
- **Line 18.** An unknown barcode answers **HTTP 404** with `status: 0` in the body; the code must not treat 404 as a network failure.
- **Line 53, privacy notice.** "Nothing else is sent" is not true: every cross-origin `fetch` also sends the `Origin` header, which is this app's web address, and `referrerPolicy: 'no-referrer'` does not remove it. See D20.

**Nutrition - Food Entry.md**
- **Lines 13 to 18 (blocks 2b).** The add sheet has no way to create a food. On first use the list is empty and the form is only reachable through an unknown barcode. See D28.
- **Line 13.** The logger's picker is a centred dialog (`workout.css` line 191), not a bottom sheet. Say the sheet is a new presentation of the same `<dialog>`.

**Nutrition - Decisions.md, D2 reason.** "Nutrition" measures **50.0 px** at 12 px, the same as "Program" (49.8), and fits the 57 px. Keep "Food" because it is the plainer word.

**Nutrition - Build Order.md**
- **Line 42.** Measured at 701 px: brand 172.3 + gap 16 + five tabs 482.1 = **670.4 px against 637 px**. The row overflows from **701 to 734 px**, not 715. Profile pages carry an extra History link and need more. Simplest fix: hide the tab icons in the header layout below 900 px (one rule, saves 140 px), not a breakpoint move, which touches ten places in `styles.css` and `workout.css`.
- **Line 33.** The barcode library must not go in `shellFiles`. See D21.
- **Missing.** `.segmented` lives in `home.css` lines 71 to 73, so `nutrition.html` does not get it from `styles.css`. Copy `index.html`'s viewport meta, not the mock's (`viewport-fit=cover` changes the bottom inset).

## 2. Rulings

**Unchanged:** D1, D3, D5, D6, D7, D14, D15, D17, D22, D23, D24, D25, D26, D27. D2, D4, D19 and D20 stand with the corrections here.

**Changed**
- **D8.** Entries store rounded totals (kcal whole, grams to 0.1) plus the food's per-100 or per-serving numbers at the time. Day and slot totals are sums of stored values. Editing an amount recomputes from the entry's own copy. *Reason: the rows on screen must add up to the total shown.*
- **D9.** All stores are created at version 1 in 2b. Photos are two stores: `photos` (fields and thumbnail) and `photoImages` (id to full image). Images are stored as `ArrayBuffer`, not `Blob`. Tombstones only for foods, meals, entries and photos, keyed by store and id, newest 5,000 kept; measurements and targets have none, as weigh-ins do today. Delete and Undo are each one transaction, and Undo removes the tombstone. *Reason: fixes the re-entry loss and the grid memory cost, and bounds tombstone growth.*
- **D10.** `workout-storage.js` stays synchronous with three small edits: version 2, pass `nutrition` through `readBackup`, count it in the empty check. Validation and the merge plan are pure functions in `nutrition-data.js`, unit tested in Node. `nutrition-storage.js` applies the plan in one transaction. `home-data.js` runs the **workout part first, then nutrition**, and its message names what was and was not restored. One version number; drop `nutrition.version`. *Reason: the likeliest failures then happen before anything is written, and the existing tests keep their contract.* A version 1 file restores unchanged; the same file restored twice adds nothing.
- **D11, overturned.** Photos export as a **store-only ZIP** written by the app (about 100 lines, no library): real JPEG files plus a small `photos.json`. Import reads it by slices. *Reason: base64 JSON needs three to five times the photo size in memory on export and import, so it fails near the note's own 200 MB warning line, and you only find out on a new phone.* Fallback if the ZIP fails its phone test: JSON in parts of 60 photos.
- **D12.** As designed, plus the three corrections above, and Activity has no starting choice (must pick). *Reason: a preset of 1.55 inflates the estimate for anyone who taps through.*
- **D13.** Prefer not to say gets the **1,500** floor. The floor only limits a deficit. *Reason: an unknown answer should get the cautious limit; it costs only pace.*
- **D16.** The trend line stays as designed. Weekly change and projected date show only when the first weigh-in is at least **28 days** before the latest, with 8 or more weigh-ins and 2 in the last 7 days. Before that: "Trend down 0.9 kg since Nov 28".
- **D18.** Decode through an `<img>` and `decode()`, not `createImageBitmap` (orientation is reliable that way). Progress shows how many photos are not yet exported. Ask the browser to keep storage when the first photo is saved (`askToKeep` does nothing without a workout, line 422).
- **D20.** Add to the notice: "and the web address of this app".
- **D21.** Candidates and the phone test stand. The library goes in its own cache named by its version, filled in the background after install the way thumbnails are and on first use, with a new branch in the worker's fetch handler (today a non-shell script is never cached, line 131). Read EAN-13, EAN-8, UPC-A and UPC-E only. Store barcodes as 13 digits. Cut the photo-of-barcode fallback unless live video fails on the phone. *Reason: the shell is 1.23 MB and re-downloaded whole on every update; the library adds 362 KB, the wasm option 946 KB, and one failed file fails the whole update.*

**Added**
- **D28.** The add sheet has a **New food** button and a first-use empty state. In 2b the row is Quick add, Meals, New food; Scan joins in 2f.
- **D29.** Under 18: no calculated targets, hand entry only. BMI under 18.5: Lose is unavailable, and a goal weight under BMI 18.5 is refused with a plain message. Inputs limited to 120 to 230 cm and 30 to 300 kg.
- **D30.** When the app returns to the foreground on a new date, a screen that was on "today" moves to the new today. Next is enabled up to today or the latest day with entries. *Reason: an installed app stays in memory overnight and would log breakfast to yesterday.*
- **D31.** Text from Open Food Facts and from backup files is only ever set with `textContent`. Every record from a file is validated; bad ones are skipped and counted.
- **D32.** 2b ships as two reviewed commits (tab, storage, day log, my foods, quick add; then saved meals, copy yesterday, backup). 2d as two (trend, goal, measurements; then photos and export). "Copy a day..." moves to later.
- **D33.** The line chart is a new `WorkoutChart.renderLine`; `render` is left untouched.

## 3. Risks to carry into the build

- **2b. Download backup after an `await` may not start on the iPhone.** Test in the installed app with 1,000 entries. Fallback: read the nutrition part when the card is drawn.
- **2b. IndexedDB connection lost after the app sits in the background** (a known WebKit failure). Reopen and retry once. Test: log a food, lock the phone 30 minutes, log another without reloading.
- **2b. Half-finished restore.** Unit and headless test: make the nutrition write fail after workouts succeed; check the message, then restore again and check nothing is added twice.
- **2b. Export when IndexedDB cannot open.** The backup must say plainly that it has no food data. Test with IndexedDB blocked.
- **2b. Keyboard covers the Log button; decimal comma.** Phone check; parse "12,5".
- **2b. 320 px.** "Program" is 49.8 px in a 54 px cell: it fits with 2 px to spare each side. Walk through at 320, and the header at 701 to 900 on Food, Home and one profile page.
- **2b. Backup reminder ignores food** (`backupReminder` looks at workouts only). Accept for now or extend.
- **2c. Home's Food today card appears after an async read and pushes the stats down.** Keep a small flag so the space is reserved; screenshot Home at load.
- **2d. Photos on the phone.** A 48 MP library photo, HEIC, orientation, a 200 MB ZIP export and import, and the ZIP opening in Files and on Windows.
- **2d. Photos taken through the picker are not saved to the camera roll,** so the app holds the only copy.
- **2d. Chart regression.** Screenshot Home and a profile chart before and after.
- **2e. Open Food Facts.** Fixture tests for both nutrient shapes, 404, and a 503 with no CORS header (fetch rejects).
- **2f. Camera in the installed app.** Permission asked again, and the stream freezing after switching apps (WebKit bugs 215884, 275527).

## 4. Corrections to the mock

The colours, radii, buttons and tab bar rules match `styles.css` and `home.css` exactly. Problems:
1. **Quick add overflows:** the Protein and Fat fields run off the right edge at 375 px (inputs need `width: 100%; min-width: 0`).
2. **Page content shows through** between the Add food button and the tab bar. Give the dock a solid or fading backdrop.
3. **Three controls are under the 44 px the notes require:** the slot switch (63 × 26), "+ Add" (40 high), "About your targets" (19 high).
4. **Missing from the add sheet:** New food, and the amount step (servings or grams), which is the core of what you asked for.
5. **Missing from the day screen:** the page menu (My foods), a tappable date, "Back to today", and the no-target state.
6. The slot switch cycles on tap with no hint; use a visible choice of four. Remove the grabber unless swipe-to-close is built.
7. Rows are built with `innerHTML`; the build must not copy that (D31).
8. It has no `@font-face`, so on the phone it shows the system font, not the app's.

Screenshots: `C:\Users\alber\AppData\Local\Temp\claude\b0147d3e513e77ed\bb85dc41-3008-47b3-9b57-0433059b1454\scratchpad\review\mock-375-quick.png` (the overflow) and `C:\Users\alber\AppData\Local\Temp\claude\b0147d3e513e77ed\bb85dc41-3008-47b3-9b57-0433059b1454\scratchpad\review\tabs-701.png` (the header overflow). Copies are kept in `planning/mockups/review/`.

## 5. Verified online, and not

**Verified with live requests (2026-12-02)**
- `GET /api/v2/product/{code}.json?fields=...` works and answers `Access-Control-Allow-Origin: *`. Found: `status: 1`. Unknown code: HTTP 404, `status: 0`. Invalid code: HTTP 200, `status: 0`.
- Field names hold on v2: `energy-kcal_100g`, `energy-kj_100g`, `energy_100g` (kJ), `proteins_100g`, `carbohydrates_100g`, `fat_100g`, `serving_quantity`, `serving_size`, `product_quantity_unit`, `brands`, `code`. `nutrition_data_per` was not returned for the test product.
- **The shape is moving.** `/api/v3.6/product/{code}` returns an empty `nutriments` and puts values in `nutrition.aggregated_set.nutrients.<name>.value`. The docs call v3 current and v2 "deprecated, still supported". Ruling for D19: call v2, and make the mapper read both shapes.
- Text search: `/cgi/search.pl?search_terms=...&json=1` works with CORS `*`. `search.openfoodfacts.org/search?q=...` also works, with a different shape (`hits`, brands as a list). Stay on `search.pl`.
- A 12-digit UPC-A is normalised by the service to 13 digits.
- Docs: 15 product reads and 10 searches a minute per IP, no search-as-you-type, HTTP 503 on global limits, User-Agent `AppName/Version (email)`. Licences: ODbL for the database, Database Contents License for entries, CC BY-SA for images, attribution with a link, data "must not be used for medical purposes".
- Libraries: `@zxing/library` 0.23.0, `umd/index.min.js` 362,150 bytes (108 KB gzipped), Apache-2.0. `barcode-detector` 3.2.5 has plain-script builds (45 KB) on `zxing-wasm` 3.1.8, whose `zxing_reader.wasm` is 946,307 bytes, MIT.
- `BarcodeDetector` is off by default in Safari through version 26. Camera access works in home-screen apps since iOS 13.4. Home-screen apps get the 60 % origin quota, and storage granted as persistent is skipped by eviction.

**Not verified**
- Whether a browser app can identify itself. The docs give no alternative to User-Agent; CORS allows an `X-User-Agent` header (preflight answered 204), but I could not confirm the server reads it. Ask Open Food Facts at the start of 2e.
- Which field marks a drink reliably.
- Everything that needs the phone: camera permission behaviour, IndexedDB with large binary data, photo decode memory, large downloads in the installed app, scan speed per library.
- Whether home-screen apps are exempt from Safari's 7-day clearing; the page I could read does not say, and the WebKit post timed out.

## 6. One line

**Ready to build 2b after the six "blocks 2b" corrections (D8 rounding, D9 tombstones and photo stores, D10 restore order and synchronous `workout-storage.js`, D28 New food, D30 day rollover); nothing else blocks it.**
