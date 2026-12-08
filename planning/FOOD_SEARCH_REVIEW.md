# Food search review (general reviewer)

Date: 2026-12-07 to 08. Branch `food-search`, head 6bc1b2f, uncommitted changes plus untracked files.
Status: COMPLETE.
Scope: everything, with weight on UX, wording, privacy, the add-sheet flow, accessibility and requirement coverage. The mapper's numbers, the net-carb maths and data safety belong to the second reviewer (`FOOD_SEARCH_REVIEW_2.md`); I note only what I ran into there.

Verdict: no Must fix. The build does what the brief asks and every browser check that touches it passes. One of the owner's standards is not met as written (unit tests for every new rule, S1), and I would not commit before S1 to S4. S5 to S11 are wording and reach, small and cheap.

## Checks run

| Check | Result |
| --- | --- |
| `node tools/verify-project.cjs` (worktree) | PASS, all suites, food search 26 tests |
| `s-food-search.cjs` (port 8142) | PASS, exit 0 |
| `s-nutrition.cjs` | 980 ok lines, no scenario failure, s-food-search chained inside it. Exit 1 only because the check's own HEAD probe for `nutrition-scan.js` (`s-nutrition.cjs:1749`) is logged by the browser as a 404 page error on a branch without the scanner. Not this change. |
| `s-home.cjs`, `s-backup.cjs`, `s-data-safety.cjs` | PASS, exit 0 each |
| `s-a11y.cjs` | FAILS at "profile, Month: the month steps are named and at least 44 px" (`history.js`, `history.css`, both identical to HEAD, not in this change). This is not the water and steps failure the brief expected, and it stops the script before its History, Nutrition and Home passes. Not counted. |
| `s-a11y.cjs` with `A11Y_DAY_EXTRAS_ONLY=1` (Nutrition day, Water and Steps sheets, Home) | PASS |
| s-a11y's own `screen()` checks run by me on the new screens (add sheet with the online row, notice, results, check screen with a missing number, after a refused save, an error) at 375 and 320 | all PASS: names, labels, live status, field outlines, 44 px, contrast |
| My probes (scratchpad, every request answered locally): 20 results with an unbroken name at 320, an unnamed product, a "1 bar (45 g)" serving, Back while a search is in flight, offline on the results screen, editing a picked food, a 100-character unbroken search | findings below |
| Mutation probe of `tools/test-food-search.cjs` (47 rule breaks in a scratch copy) | 26 caught, 21 survive (S1) |
| Open Food Facts, live | Two manual requests only (a product read), both timed out from this PC at 20 s and 45 s. Nothing learned; could be this machine's network. No automated traffic. |

Service worker: `service-worker.js:126` returns before `respondWith` for any other origin, and the request is sent with `cache: 'no-store'` (`nutrition-online.js:284`). No API answer can be cached. The frozen "old app" in the tests says 64f9fac; `nutrition-data.js`, `nutrition-storage.js` and `nutrition.js` are identical between 64f9fac and main 2dcf8ed, so it stands for main.

The scratch server on 8142 is stopped. I edited no repo file but this one.

## Must fix

None.

## Should fix

**S1. Unit tests do not cover every new rule (the owner's standard).** `tools/test-food-search.cjs`. I broke 47 rules one at a time; 21 breaks pass the suite. Two are harmless (kJ fallback order when both are kJ; a guess set on a product with no fibre). The rest are real rules with no test:
- `fibreGuess` with no `countries_tags` must give null (`nutrition-online.js:160`). Without the guard `[].every()` is true and every such product is guessed "fibre included", so fibre comes off carbs on Keto. The most important one.
- Canada in `fibreIncluded` (`:34`).
- `baseOf`: ml from `product_quantity_unit`, from v3's `per`, from `nutrition_data_per`, and from `quantity` ("1 l", "33 cl") (`:147` to `:151`). Only the serving-text branch is tested.
- Per 100 wins over per serving when a product has both and they disagree (`:134`).
- `readProduct`: `success_with_warnings` (`:216`). `lookupBarcode`: the asked code is kept when the product has none (`:328`).
- The limiter's `pause` keeps the later time (`:64`). A 404 on a search is "unreachable", not read as an answer (`:312`).
- `resultLine`: "Calories not given" (`:251`). `waitWords`: "1 second" (`:264`).
- `checkEntry` refuses a bad `fibre` (`nutrition-data.js:2018`); the file check's fibre limit on an entry (`:2056` to `2057`).
- `entryNetCarbs`: an entry with no `fibre` of its own counts carbs as given (without the guard the day's carbs become NaN), and never goes below 0 (`:517` to `:521`).
- `perOf` keeps `fibreInCarbs` only as true, false or null (`:124`).
- `numbersDisagree` with fibre: the assertion at `test-food-search.cjs:355` to `357` passes with or without the rule (158.5 against 140 kcal is under the 30 kcal gap either way), so its comment is wrong. Use a high-fibre food where 4 against 2 kcal a gram decides it.
Fix: one assertion each. My probe is `mutate-food-search.cjs` in the session scratchpad; the list above is all that is needed to redo it.

**S2. The fibre choice is pressed by a guess and nothing says so.** `nutrition.js:1253` to `1264`, `nutrition-online.js:157` to `164` and `:201`. Scenario: a product tagged only "United States" whose numbers were entered from an EU label (an import, or a contributor's mistake). The check screen opens with "Fibre included" already pressed, looking like a fact from the database. On Keto, fibre is then taken off carbs that already left it out: a crispbread with 58 g carbs and 17 g fibre counts as 41 g. The owner is told to check the numbers, not this button. Fix: when the choice came from the guess, say so under the buttons, for example "Guessed from where it is sold (United States). Check your label.", and drop the line once a button is tapped. `mapProduct` needs to pass the countries or a `fibreGuessed` flag.

**S3. "20 results" when 1,596 match.** `nutrition.js:993`; `count` is read at `nutrition-online.js:210` and never shown. Scenario: the owner searches "oat milk", his carton is not in the first 20, and the screen says "20 results." with no sign there are more or what to do. Verified with a 1,596-count answer. Fix: when `count` is larger than the list, "Showing 20 of 1,596. Add a brand or another word to narrow it. Check the numbers before you save one."

**S4. A serving label that carries its weight shows the weight twice.** `nutrition-online.js:192` to `195`. Open Food Facts' usual `serving_size` is "1 bar (45 g)" or "1 serving (100 ml)" (the oat drink fixture itself). The amount step then reads "1× 1 bar (45 g) (45 g)", at two servings "2× 1 bar (45 g) (90 g)", the day row the same (`amountText`, `nutrition-data.js:217`), and My foods "1 bar (45 g) = 45 g". Verified in the browser. Fix: when a serving size is kept, strip a trailing bracketed weight from the label, for example `servingText.replace(/\s*\(\s*[\d.,]+\s*(g|gr|ml)\.?\s*\)\s*$/i, '')`, and fall back to "1 serving" if nothing is left. The search fixture's expected labels become "1 serving". Add a test.

**S5. About your targets contradicts itself.** `nutrition-data.js:703`: "Carbs are counted as food labels give them; on US labels that includes fibre. This limit counts net carbs (carbs minus fibre): ..." The first sentence was kept only because `s-diet-styles.cjs:318` and `test-food-search.cjs:342` pin it. Proposed: "This limit counts net carbs (carbs minus fibre). When a food has its fibre and its label counts fibre in the carbs (US and Canadian labels), the fibre is taken off. EU and UK labels already leave fibre out of the carbs, so those count as given. A quick add, or a food with no fibre given, counts its carbs as typed." Update the two checks with it.

**S6. Offline on the results screen says the wrong thing and offers no way on.** `nutrition.js:980` to `985`, `nutrition-online.js:258`. Scenario: the signal drops after the tap (while the notice is up, or before Try again). The results screen shows "No signal. Showing your own foods only." but shows no foods, and the only button is New food; Try again is withheld. Verified. Fix: on this screen, "No signal. Try again when you have it, or go back to your own foods.", and keep Try again (offline it sends nothing).

**S7. "Check them against the label." has nothing for "them".** `nutrition-online.js:344`. The line sits above the Name field, before any number. Use "From Open Food Facts, entered by its contributors. Check the numbers against the label."

**S8. Sideways scroll on the results screen with a long unbroken search word.** `nutrition.css:126` (`.sheet-top p`), `.online-status` and the empty state's text have no `overflow-wrap`. With 100 characters and no space (a pasted link does it) the sheet scrolls 1,056 px sideways at 320: "Results for ...", "Nothing found for ..." and the card under them all run off the edge. Fix: `overflow-wrap: anywhere` on `.sheet-top p`, `.online-status` and `.empty-state span`. `s-food-search.cjs` types its long search only on the Add food view and with spaces; add the unbroken case to its 320 results step.

**S9. The online button is easy to miss with the keyboard up.** `nutrition.js:1037` to `1054`, `:1008`. Scenario: the owner types "oat milk" on the phone. None of his foods match, so the "None of your foods match" card with New food sits above the keyboard and the online button is under it, out of sight. The keyboard's key says "search" (`enterkeyhint`) and does nothing. He has to know to scroll. Fix, keeping D124's "sent only on a tap": when no food or meal matches, put the online button first in that card (or straight under the search field); and make Enter in the search field close the keyboard and scroll the online row into view, sending nothing. Needs a look on the phone.

**S10. The fibre question reads badly, and "Leave both off" does not fit a pressed guess.** `nutrition.js:1254` to `1264`. "On this label, the carbs are / Fibre listed apart / Fibre included" reads as "the carbs are fibre listed apart", and nothing says a pressed button can be tapped again to clear it. Proposed: question "Do the carbs on this label include the fibre?", buttons "No (EU, UK)" and "Yes (US, Canada)", note "This only matters for the carbs limit on Keto and Lower carb. Not sure? Leave both off (tap a pressed one again), and the carbs count as given." Owner's words to choose.

**S11. The privacy notice: one clause short.** `nutrition-online.js:346` (D20's text, unchanged by the builder). "Nothing else is sent" is true of the app's data, but the browser also sends its usual headers: which browser and device, and the language. D20 was already reworded once for the same reason (the web address). Suggested: "Like any website, their server sees your internet address and which browser and language you use." Also worth the owner knowing: "the web address of this app" is the GitHub Pages address, which contains his GitHub user name. Owner's call, since the wording is his.

## Optional

- **O1. The remembered answer can be replaced by a late one.** `nutrition.js:999` stores the answer before the ticket check. Search A (slow), Back, search B: A's answer lands later and replaces B's, so Back from a B result searches again. Also, Back and a second tap on the same words while the first is in flight sends a second request (verified: 2 of the 10). Store only when `ticket === onlineTicket`, or key by words.
- **O2. A field marked missing stays amber after you type it.** `nutrition.js:1342`; the comment says "until you type it". Verified.
- **O3. The missing field is not tied to its reason for a screen reader.** Before a refused save the Fat field has only the placeholder "From the label". Add `aria-describedby` to the "Not given: fat." line (`nutrition.js:1349`).
- **O4. An unnamed product pulls focus to Name on every redraw.** `nutrition.js:1357`. Tapping Per 100 ml or + Add a serving reopens the keyboard on Name each time. Focus Name on the first draw only.
- **O5. A product with no barcode (a shop's own code) is never "In My foods".** `nutrition.js:961`. Picking it a second time saves a second copy. Could also match on name and brand, or accept it.
- **O6. The same words held twice.** The credit is built in `nutrition.js:928` to `930` and also kept as `attribution` (`nutrition-online.js:343`); "Searching online" at `nutrition.js:953` and as `noticeTitle` (`:345`). Only the tests read the constants. Build from them or drop them.
- **O7. History averages can mix net and total carbs** across a change of diet style (`nutrition-history.js:103`, `:125` to `129`). Rare. Accept or say so in History.
- **O8. On a Keto day with only EU-label foods nothing says net carbs are in use** (no fibre is taken off, so no line). About your targets explains it. Accept.
- **O9. The limiter starts again on a reload** (`nutrition-online.js:334`). Stated in D121. Could keep the times in `sessionStorage`. Accept.
- **O10. Results drawn from the remembered answer set the status in the same tick as the screen** (`nutrition.js:996`), so a screen reader may not speak the count. Focus is on the heading, which gives the context. Accept.
- **O11. The 8 second timeout.** My two manual product reads from this PC got no answer in 20 and 45 seconds (unverified whether that was the service or this network). Watch it on the phone; raise `timeoutMs` if search is often slower.
- **O12. An EAN-8 is sent zero-padded to 13 digits** (`nutrition-online.js:322`, D131), where the spec says "The lookup sends the code as scanned". Verified by the spec only for UPC-A. Whether the service finds an EAN-8 product by its padded form is unverified (my requests to check it timed out). Check once at the 2f merge, or send 8 digits for an EAN-8.
- **O13. At the 2f merge keep one barcode rule**, not this file's (`nutrition-online.js:78` to `92`) and the barcode branch's side by side.
- **O14. `s-nutrition.cjs:1749`** exits 1 on any branch without the scanner because of its own 404 probe. Drop that line from the page errors as `s-food-search.cjs:307` does for its own. (`.tools`, not the repo.)
- **O15. For the second reviewer.** Old main's `reamount` spreads the entry and overwrites four totals only, so an entry made here and re-amounted there keeps its old `fibre`, and net carbs here then use a stale fibre. `entryNetCarbs` (`nutrition-data.js:517`) could work the fibre out from `per.nutrients.fibre` and the amount instead of trusting the stored total.
- **O16. The credit's two links are 16 px tall.** Links in running text are exempt under the project's own a11y check. Accept, or give the credit line more height.
- **O17. Editing a picked food later, a cleared macro counts as 0** (`needMacros` is only on the check screen). Verified. Accept: by then it is the owner's food.

## Requirement coverage

| Requirement | Met | Where and note |
| --- | --- | --- |
| Search with `search.pl` | Yes | `nutrition-online.js:72`, 20 results, only the fields read |
| v2 product endpoint | Built and tested, not reachable from any screen yet | `lookupBarcode`, `:319`. A picked result uses the search answer's numbers, with no second request. The scanner (2f) is its first caller. |
| Mapper reads both shapes | Yes | v2 and v3.6 fixtures of the same product give the same food |
| 15 reads and 10 searches a minute | Yes | Sliding minute, counted apart, refused before sending; a 429 holds a minute. Per page load (O9). |
| Privacy notice the first time | Yes | No request can leave before Continue; Not now remembers nothing; the answer is not in a backup. Wording note S11. |
| Per 100 g numbers to confirm | Yes | The check screen; a number not given is blank, named, and must be typed. S2, S7, S10 are about its words. |
| Every picked food saved into My foods, works offline | Yes | Saved on "Save and choose amount", `source: 'off'`, barcode kept; found offline by the add sheet. Nothing is saved before that tap, as the spec says. |
| Fibre for net carbs on Keto and Lower carb, after checking EU labels | Yes | EU and UK labels leave fibre out, so only US and Canadian labels have it taken off. The cited rules match what I know of them; I did not re-read the legal texts. S2, S5. |
| Open Database License credit | Yes | Under the results, on the check screen, when editing a picked food; two links, new tab, no referrer |
| Unit tests for every new rule | Not fully | S1 |
| `verify-project` passes | Yes | |
| 375 and 320, no sideways scroll | Yes for real content | S8 for an unbroken 100-character word |
| Targets at least 44 px | Yes | Except the credit's inline links (O16) |
| Every control named | Yes | Read from the accessibility tree |
| Existing data, old backups | Checks pass | `s-backup`, `s-data-safety`, the suite. Depth is the second reviewer's. |
| Old app meeting new foods | Tests pass | O15 is the one gap I saw |
| No API answers cached | Yes | `service-worker.js:126`, `cache: 'no-store'` |

## Rulings on D120 to D134

| # | Ruling | Reason |
| --- | --- | --- |
| D120 | **Keep** (departs from the spec: the mapper is in `nutrition-online.js`, not `nutrition-data.js`) | D22 already planned the file. The client and the pure half it feeds are tested together in Node, and `nutrition-data.js` only gains food rules. Condition: one barcode rule after the 2f merge (O13). |
| D121 | **Keep** | The documented limits, refused before sending, tested with a moved clock. |
| D122 | **Keep, change the serving label** (S4) | The numbers are the second reviewer's. The label rule misses the commonest form. |
| D123 | **Keep, change the offline words on the results screen** (S6) | The messages are clear and each offers a way on, except that one. |
| D124 | **Keep** (departs from the spec: the row shows whenever words are typed, not only when little matches) | Nothing is sent before the tap, and a typed word often matches one of your foods while the packaged one is missing. Change how it is reached (S9) and the count line (S3). |
| D125 | **Keep** (departs from the spec three ways: a missing number is blank and must be typed, where the spec counted it as 0 and flagged it; a missing name is left blank, where the spec filled "Unnamed product"; the button says "Save and choose amount", not "Save and log") | Each is safer or plainer than the spec: no made-up 0 can be saved, no made-up name, and the button says what happens. Change the source line (S7); O2 to O4. |
| D126 | **Keep** | One check for typed, picked and restored foods. A food that fails it could not be restored either. |
| D127 | **Keep the rule and the lists, change what the screen says** (S2, S10) | Guessing only when every country agrees is the cautious choice. A guess must be shown as one. |
| D128 | **Keep, change the About text** (S5) | The line stays "Carbs" with the fibre named under it; Home and History count the same. O7 and O8 accepted. |
| D129 | **Keep** | Credit with links wherever the database's data is shown as such. |
| D130 | **Keep** | Your numbers win and nothing is saved twice. O5 for products with no barcode. |
| D131 | **Keep, verify EAN-8 at the 2f merge** (O12) | The one place it leaves the spec's "sends the code as scanned" without a live check. |
| D132 | **Keep** | Per phone, never in a backup. S11 is about D20's words, not this. |
| D133 | **Keep** | Verified in the worker and the request. |
| D134 | **Keep** | Tests pass against main's code. O15 for the second reviewer. |

## Decisions the reviewer made that change what the owner sees or how data is counted

None applied: this review changed no code and no wording.

Recommendations that would change what the owner sees if taken, for him to accept or refuse:
- S2: a "Guessed from where it is sold" line under the fibre choice.
- S3: "Showing 20 of 1,596. Add a brand or another word to narrow it."
- S4: picked foods' serving names lose a bracketed weight ("1 bar (45 g)" becomes "1 bar"). Display only; no number changes.
- S5: new About your targets text for Keto and Lower carb.
- S6, S7, S10, S11: new words on the results screen offline, the source line, the fibre question and the privacy notice (the last is D20's text, his to change).
- S9: the online button moves up when nothing of yours matches, and Enter closes the keyboard.

None of my recommendations changes how any number is counted. O15, if taken, would change how an entry's net carbs are worked out after an old copy of the app re-amounted it; that one is for the second reviewer to rule.
