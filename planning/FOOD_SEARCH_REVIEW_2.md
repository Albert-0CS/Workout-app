# Food search review 2 (numbers and data)

Second, independent review of the uncommitted Open Food Facts search on branch `food-search` (head 6bc1b2f), 2026-12-07. Scope: the mapper's numbers, fibre and net carbs, data safety, the rate limiter and client. Read-only: this file is the only one I wrote in the repo.

**Verdict:** no must-fix found. The pipeline from the service's answer to the saved food held up under every probe: nothing missing becomes 0, nothing is stored before Save, nothing saved fails the backup check, and old foods are untouched. Four should-fix items, all about net carbs being counted or shown wrongly in narrow cases. S1 is the one to do before merge.

"Proved" below means I ran it (script or browser) and saw it. "Believed" means I reasoned it from the code or from a source I could not run.

## Must fix

None.

## Should fix

### S1. `carbohydrates-total` is not read: fibre can come off twice, and carbs can read "not given" when the label has them

`nutrition-online.js:99` (`keys`), `:106-127` (`v2Values`, `v3Values`), `:201` (`fibreInCarbs`).

Open Food Facts has a second carbohydrate nutrient, `carbohydrates-total` ("Total carbohydrates (includes fiber)"), which is in its US nutrient table. The mapper only reads `carbohydrates`. D127 did not know about this field: the Cheerios fixture was trimmed to the nutrients the app reads, so it would not show there.

- **Proved (script and browser):** a product tagged US only with `carbohydrates-total_100g: 50`, `carbohydrates_100g: 30`, `fiber_100g: 20` opens the check screen with carbs 30 and "Fibre included" pressed. Saved and logged at 50 g, the entry is carbs 15, fibre 10, so Keto counts 5 g net. The label's net is 15 g. The unsafe direction for a carbs limit.
- **Proved:** a product with only `carbohydrates-total_100g` shows "Not given: carbs" although the number is in the answer. Safe (you must type it), but it is the label's own number.
- **Believed, not proved:** how many live records have both fields with `carbohydrates` already net. The only source I could reach is a third-party tracker issue dated 2026-11-24: about 4,500 records carry `carbohydrates-total`, some with no `carbohydrates`; one example has both at the same value; US entries usually put the label's total in `carbohydrates` (which matches D127). I sent nothing to Open Food Facts, so I could not look. Likely rare, but the fix is small and removes the guess where the answer is known.

**Fix:** read `carbohydrates-total` in both shapes (it arrives inside `nutriments` and `aggregated_set.nutrients` already, no new field to ask for). Then in `mapProduct`:
- only the total given: carbs = the total, `fibreInCarbs = true` (known, not guessed);
- both given and the total is larger: carbs = `carbohydrates`, `fibreInCarbs = false` whatever the country (the carbs are already without fibre);
- both given and equal, or only `carbohydrates`: as now.

Add the three cases to `tools/test-food-search.cjs`, and one fixture of a real US product that has the field (a manual capture, as the others were).

### S2. An entry's net carbs trust the stored `entry.fibre`, which an older copy of the app leaves stale

`nutrition-data.js:517-521` (`entryNetCarbs`).

- **Proved (main's own `nutrition-data.js` at 2dcf8ed, run against new records):** the old `reamount` spreads totals without fibre over the entry, so `fibre` keeps its old value while carbs change. Cheerios logged as 1 serving (carbs 29, fibre 4), edited to 0.5 serving in the old app: carbs 14.5, fibre still 4. The new app then counts 10.5 g net; the right number is 12.5. At 0.1 serving it counts 0 against 2.5. The entry still passes every check, here and in a backup file.
- **Proved:** a backup file's entry check does not tie `fibre` to the entry's own copy. `fibre: 29` beside carbs 29 (the copy says 4) restores and counts 0 net.
- This needs an old copy to write after new data exists: a second device, a restore into an older copy, or a rollback of this feature on `main`. Unlikely on one phone, but it is the one place where D134's "counts carbs as given, and ignores fibre" does not hold, and it errs toward undercounting.

**Fix:** work the fibre out from the entry's own copy at count time and stop trusting the stored field:

```js
function entryNetCarbs(entry) {
  const n = entry?.per?.nutrients;
  if (!n || n.fibreInCarbs !== true || !isAmount(n.fibre)) return round1(entry?.carbs || 0);
  const fibre = totalsFor(entry.per, entry.amount, entry.unit)?.fibre;
  return isAmount(fibre) ? round1(Math.max(0, (entry.carbs || 0) - fibre)) : round1(entry?.carbs || 0);
}
```

**Proved safe for today's data:** over 200,000 made-up entries the fibre worked out this way equals the stored one every time. One side effect to accept: a meal saved by the old app from a new entry (the copy has the fibre, the item has no `fibre`) would then have its fibre taken off, where today it counts as given. That is the right count; it is listed under decisions below.

### S3. History mixes net-carb days and as-logged days in one number, with no word that any of it is net

`nutrition-history.js:100-104` (`dailyTotals`), `:125-130` (`averageOf`), `:191-202` (`againstTarget`); shown at `history-page.js:531`, `:543-545`, `:556`.

D128 says History's days on a limit count net. What it did not cover is a time frame that spans a change of style, or a reader who does not know the number is net.

- **Proved:** the same food every day for 14 days, Balanced for the first 7 and Keto for the last 7, gives daily carbs of 102.4 then 92.1, an average of 97 g, and "against target" 97 g eaten against 125 g with `limit: false`. The carbs graph steps down on the day the style changed though the eating did not.
- **Proved (reading):** the page says "Carbs" for the average, the graph and the table. Nothing says "net", even when every day is a limit day. Shown calories no longer match the shown macros either (489 kcal against 4P + 4C + 9F = 491 on a Keto day in the probe; the gap grows with fibre).

**Fix (pick one, it is a product call):**
- (a) keep the graph, table and "Average a day" on carbs as logged, and use net only in "Against your target" on limit days, with "net" in that sentence; or
- (b) keep net on limit days everywhere, and say so: "Net carbs" in the label when every counted day is a limit day, and "Some days count net carbs" when the frame mixes both.

I would take (a): one measure per graph, and the limit sentence is the only place net matters.

### S4. The fibre guess is shown as a fact

`nutrition-online.js:157-164` (`fibreGuess`), `nutrition.js:1253-1264` (the choice).

- **Proved (browser):** a product tagged US only opens with "Fibre included" already pressed. Nothing says it was guessed from where the product is sold, and it is the one choice on the screen that changes a Keto count.
- **Believed:** the tag is where contributors say it is sold, not which label was photographed. An import scanned in the US (a UK cereal in a US shop) can be tagged US only with EU-style numbers. Then fibre comes off carbs that never included it.
- **Proved:** the calories on the screen can tell the two apart when fibre is high. In the S1 probe the "don't add up" note fires with "included" (286 worked against 400) and not with "apart" (366).

**Fix:** say it is a guess, next to the choice, only when the form came from a product: "Guessed from where it is sold (United States). Check your label." Optional on top: when the calories fit "apart" and not "included" (or the reverse), do not guess (leave both off). A wrong "apart" or "not sure" never undercounts, so only a "true" guess needs the care.

## Optional

1. **Australia and New Zealand can join `fibreApart`** (`nutrition-online.js:31`). Checked: FSANZ Standard 1.2.8 with Schedule 11 (S11-3) works out carbohydrate by taking dietary fibre off, so the panel's carbohydrate leaves fibre out, as in the EU. It changes no net-carb count (not guessed and "apart" count the same); it only puts fibre at 2 kcal a gram when calories are blank. D127 said these were not checked.
2. **The limiter and a clock that moves back** (`nutrition-online.js:59-60`). Proved: after 10 searches, a clock set back an hour gives "Try again in 3500 seconds" until a reload. Use `performance.now()`, or drop times later than `now`. Also: a `Retry-After` of a day is taken whole (`:288`, proved: "Try again in 86400 seconds"); cap it at a few minutes. The count is per page, so a reload starts it again (D121 accepts this); keeping the times in `sessionStorage` would close it. 10 searches is exactly the service's limit, per internet address, so two phones on one Wi-Fi share it; 8 would leave room.
3. **`search()` can throw** (`nutrition-online.js:71-72`, `nutrition.js:998`). Proved: search words cut at 100 characters through the middle of an emoji make `encodeURIComponent` throw, `search()` rejects, and the sheet stays on "Searching Open Food Facts." Cut by code points (`Array.from(text).slice(0, 100).join('')`), or build the URL inside the `try`. The same cut can leave half an emoji at the end of a 120-character name (`:198`); harmless.
4. **g or ml** (`nutrition-online.js:146-153`). Proved misses, all read as g: a serving of "8 fl oz", "25 cl" or "0,25 l"; a quantity of "330 ml (11.2 fl oz)" or "12 fl oz"; a unit of "l". And a serving text with "ml" wins over a product unit of g. Only the unit's name is wrong (the numbers are the same), and the check screen lets you switch. Asking for `serving_quantity_unit` would settle most of them.
5. **Energy** (`nutrition-online.js:100-105`). Proved: `energy-kcal_100g: 0` beside a real kJ value gives 0 kcal (take the kJ when kcal is 0 and kJ is not). A kJ number in the kcal field above 1,000 is refused by the form; between about 150 and 1,000 the "don't add up" note catches it (proved for 250 against 63 and 180 against 42); a small one (25 against 6) passes unflagged, an error of 19 kcal per 100. When both kcal and kJ are given and are the same number, or differ by far more than 4.184 times, the mapper could say so. None of this stores a number you did not see.
6. **v3.6 strictness** (`nutrition-online.js:112-127`, `:138`). Proved: a unit of `null`, "kj" or "KCAL" makes the value "not given" (safe, but if live answers ever send those, every number goes blank). A `per` that is the number 100, or "1kg", is treated as per serving and divided by the serving weight (600 g protein per 100 in the probe; the form refuses it). Accept `per` case-insensitively with a number, and treat anything unknown as "not given".
7. **Mixed keys** (`nutrition-online.js:131-143`). Proved: `energy-kcal_100g` beside macros that exist only as `_serving` gives calories and three blanks, though the serving weight is known. Safe; per-key fallback would fill them.
8. **Per-100 rounding on large servings.** Proved: a 355 ml can whose label says 140 kcal is kept as 39 kcal per 100 ml and logs as 138; a 240 ml cup at 150 kcal, 8 P, 12 C, 8 F logs as 151, 7.9, 12, 7.9. Within 1.5 %, and it is the form's own precision (whole kcal per 100), not the mapper's. Worth knowing when a logged can does not match its label.
9. **Odd shapes.** Proved: `brands` as an object gives the brand "[object Object]" (`:173`; check for a string first). `lookupBarcode`'s comment says the code asked for is kept, but a valid code in the answer wins (`:328`); the two only differ if the service answers with another product's code, and then My foods would not match the next scan. An all-zero code passes the check digit and is sent.
10. **Meal items accept `fibre: null`** from a file (`nutrition-data.js:2056`), where entries refuse it (`:2018`). It is ignored when the meal is logged, so nothing is miscounted; one rule for both would be tidier.
11. **D126's wording.** "Every food passes `checkFoodRecord` before it is written" is true of the form (`nutrition.js:1305`, the only place a new or changed food is written). The use count after logging (`nutrition-storage.js:312-316`) and Undo of a delete (`:324`) write an existing food again without it. Fine in practice; the decision could say "every new or edited food".
12. **The Keto limit of 50 g was set when carbs were counted as logged** (Diet Styles: "this limit can be a little stricter than theirs"). With net counting on US-label foods it is now at the loose end of the usual 20 to 50 g net range. D128 kept the targets on purpose; I only note that the old reason no longer holds.
13. **Cosmetic:** a serving label that already has its size reads "1 × 1 cup (240 ml) (240 ml)" on the amount step.

## Checked and found sound

Proved, unless marked.

- **`node tools/verify-project.cjs`** passes in the worktree: all suites, 26 food search tests.
- **The existing browser scenario** (`s-food-search.cjs`) passes against the worktree at 375 and 320 px.
- **Nothing missing becomes 0; nothing saved fails the file check.** 300,000 made-up answers (both shapes, odd types, negative, NaN, text, huge, per serving with and without a weight): `mapProduct` never threw; of 18,063 the check screen accepted, none had a macro the service left out, every one passed `checkFoodRecord`, every one restored from a backup with its entry and nothing skipped, and no number differed between what the screen showed and what was saved.
- **Energy:** kcal first, then `energy-kj`, then `energy` (kJ), divided by 4.184 and rounded to whole kcal. A decimal comma or "1e3" in a text value is "not given", never a wrong number.
- **Per serving:** with a serving weight the numbers go to per 100 and round-trip to the label (Cheerios: 29 g and 140 kcal back from 74.4 and 359); without one the food is per serving. A weight of 0 or a text weight with a comma is "no weight". A bad weight (1 g, 0.04 g) gives numbers the form refuses.
- **Serving labels:** "30 g", "30g", "37,5 g", "30 gr.", "100 ML" read "1 serving" with the weight; "1 cup (240 ml)", "2 biscuits (25g)", "1 oz (28 g)" keep their words. The weight always comes from the service's `serving_quantity`; the app never parses the text for a number.
- **The label rule:** EU 1169/2011 Annex I and XIV, 21 CFR 101.9(c)(6) and Canada are as D127 says (from memory of the texts; FSANZ looked up). "Apart" and "not sure" count the same net carbs, so only a "true" guess can lower a count. US with UK, US with Mexico, US with "world", an unknown tag, upper case and a non-list value are all "not guessed". The fixture's tags (`en:czech-republic`, `en:united-kingdom`) match the list's spelling.
- **Net carbs:** never below 0; a quick add, an EU food, an unsure label and a food with no fibre count as given; a day's `fibreOff` is the carbs as logged less the net; Balanced and no-target days are unchanged; calories on a day never change. Fibre above carbs on an "included" label is refused by the form (browser).
- **Old foods are untouched:** for a food without fibre, main's code (2dcf8ed) and this code give the same `readFood` result, the same entry and the same Keto day summary. `nutrition-storage.js` is unchanged, so there is no database upgrade.
- **The old app meeting new records** (main's real code, not the frozen copy): it restores a new food, entry and meal whole with nothing skipped, shows and logs them with carbs as given, and re-exports the fields it does not know. Editing the food there drops `fibre` and `fibreInCarbs` and keeps `source` and the barcode; the result passes today's check. Dropping the fibre is acceptable (D134): from then on that food counts as given, the stricter side, and days already logged keep their own copy. The one exception is S2.
- **Backups:** the nutrition part carries the new fields; reading it back skips nothing and gives the same foods and entries (browser). Its settings are `profile, goal, waterGoal, stepGoal, fatGoal`; `onlineNoticeSeen` is in the settings store and not in the export, and a restore cannot set it. Merge is still add-only by id.
- **Nothing from the network is stored before Save:** the only write is `putFood` after `readFood` and `checkFoodRecord`. The last answer is kept in memory only. Closing the check screen untouched saves nothing (browser). `nutrition-online.js` uses no storage.
- **Editing a picked food** (browser): changing only the brand changes `brand` and `updatedAt` and nothing else; clearing the fibre removes both fibre keys; the entry logged before keeps carbs 15, fibre 10 and its rule.
- **The limiter:** a sliding 60 seconds, the 11th search and 16th read refused with no request, the oldest leaving at exactly 60 s, searches and reads counted apart, a 429 holding only its own kind. In the browser: 10 requests went out, then "Try again in 52 seconds" with no 11th.
- **Double taps** with real input events: one request for a double tap on the row, on Continue and on Try again. (A scripted `dispatchEvent` gets past the disabled button; a finger cannot.) A slow double tap on the row at four screen sizes never accepted the notice.
- **No request** while typing, on Enter, with no words, offline, or for a code that fails its check digit.
- **Aborts and late answers:** 8 seconds without an answer shows the timeout and the late answer changes nothing; an answer that arrives after you went Back is not drawn, and is reused for the same words with no second request.
- **The offline worker:** with the worker in control of the page and a search made, no cache holds an entry from another origin; the fetch handler returns before `respondWith` for any other origin, and the request is `no-store`.

## Decisions I made myself

None that change the app: I edited no code.

Decisions the fixes above would make, for the owner or the lead, because each changes what is seen or counted:

1. **S1:** when both carbohydrate fields are given and differ, the food opens as "Fibre listed apart" even for a US-only product; when only the total is given, carbs are filled from it with "Fibre included".
2. **S2:** net carbs are worked out from each entry's own copy of the food. Same numbers for everything logged by this version; a meal saved by an older copy from a new entry would start having its fibre taken off.
3. **S3:** whether History's carbs graph and average show carbs as logged (my pick) or net on limit days with a label.
4. **S4:** a line saying the label rule was guessed, and whether to drop the guess when the calories disagree with it.
5. **Optional 1:** Australia and New Zealand as "fibre listed apart".
6. **Optional 12:** whether 50 g is still the Keto limit you want now that it counts net.

## How I tested

- Read the full diff, `nutrition-online.js`, the changed parts of `nutrition-data.js`, `nutrition-history.js`, `nutrition.js`, `nutrition-storage.js`, `service-worker.js`, the tests and fixtures, D120 to D134 and the Diet Styles note.
- Scratch scripts (in the session's scratch folder, not the repo): about 150 hand-made mapper cases; a 300,000-answer fuzz from answer to saved food to backup; main's `nutrition-data.js` at 2dcf8ed (from `git show`) run against new foods, entries and meals; the limiter's edges.
- Browser: the worktree served on port 8143 from a scratch copy of `tools/serve.cjs`; the existing scenario, plus three of mine (the worker's caches, double taps with real input, late answers, the 8-second timeout, US products with `carbohydrates-total`, edit and export). Every request to openfoodfacts.org was answered inside the test; none left the machine. The server is stopped.
- **No traffic to Open Food Facts.** The `carbohydrates-total` facts come from a web search and one third-party GitHub issue (cyanheads/openfoodfacts-mcp-server #90, 2026-11-24); the server's own source would not load. FSANZ from a search of legislation.gov.au.
- **Not tested:** a real iPhone, the live service's real 429 and its CORS headers, and real v3.6 answers beyond the one fixture.
