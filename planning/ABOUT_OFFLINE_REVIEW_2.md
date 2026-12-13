# About, offline guides and library: review 2 (track D3)

Reviewer 2, 2026-12-09. Focus: About's accuracy and tone, the library's guides card and empty state, design principles and accessibility. No app file was edited.

How it was checked: every About sentence was read against `progression.js`, `coach.js`, `workout.js`, `nutrition-data.js`, `nutrition-online.js`, `service-worker.js` and the licence files; the code was searched for every kind of network request; both pages were driven in headless Edge at 375 x 812 and 320 x 568 from a scratch server on port 8318. Scripts, logs and screenshots are in `C:\Users\alber\AppData\Local\Temp\claude\228ea1fcc1fcb7ea\cf83df4a-635d-45f0-87be-4ad925d334d8\scratchpad\review-d3b\` (`about-check.cjs`, `library-check.cjs`, `library-check2.cjs` and their `.log` files).

**Verdict:** not ready to merge as it stands. Three Must fixes: two are one-sentence wording changes on About, one is a missing confirmation on Remove saved guides. The rest of the page is accurate and reads plainly.

## Claims on About, checked

| Claim (`about.html`) | Verdict | Evidence |
| --- | --- | --- |
| Every set at the top: up one step, reps back to the bottom (:52) | True | `progression.js:318-328` (bodyweight holds and offers two ways on instead) |
| A set below the range: same weight, or one step lighter on a yes (:53) | True | `progression.js:332-335`, `asksToLower` :349 |
| Otherwise one more rep, unless at the top or rated 0 reps left (:54) | True | `progression.js:339-343` |
| Three sessions with no rep gained: suggests lighter or a swap, asks first (:55) | True with the coach off. With the coach on the card comes at 2 | `progression.js:11`, `workout.js:256-263, 334-337`; `coach.js:22` (`stallAt: 2`) |
| Break: 2 weeks repeat, 3 weeks lighter, 6 weeks you choose (:56) | True (14, 21, 42 days, counted per exercise; lighter is about 10 %) | `progression.js:19-21, 290-310` |
| Warm-ups never count; a typing slip is asked about (:58) | True | `progression.js:84-86, 172-221` |
| "Nothing changes without asking you" (:46) | **False** | See M3 |
| "each target shows why it was set" (:46), "every number comes with its reason" (:33) | Not true on this branch; true once D2's "Why this target?" merges | See S2 |
| Resting energy from Mifflin-St Jeor, or Katch-McArdle with body fat (:65) | True | `nutrition-data.js:852-853` |
| Times activity, then lowered or raised for goal and pace (:66) | True, but leaves out the cap and the calorie floor | `nutrition-data.js:753-754, 864-872`; see S4 |
| Protein from weight or lean mass, fat floor, carbs the rest, a style splits the same calories (:67) | True | `nutrition-data.js:760-765, 875-882`, `styles` :784 |
| Estimates, every number can be changed, earlier days keep theirs (:69) | True | `AGENTS.md` Targets; `targetFor` |
| No account, no analytics (:38) | True | No analytics, beacon, XHR, WebSocket or third-party script anywhere in the code |
| "no server", "nothing about you is counted or sent anywhere" (:38) | Loose, and at odds with the third promise | See S1 |
| Data saved in this browser only (:39) | True | `localStorage` and IndexedDB only |
| "Download a backup from Home to keep a copy somewhere else" right after naming photos (:39) | **Misleading** | Photos are never in the backup; see M2 |
| "The only outside requests are food lookups you ask for" (:40) | True for other sites; not literally true as a person reads it | See S1 |
| "no cookies and no account" for the lookups (:40) | True | `nutrition-online.js:433` (`credentials: 'omit'`, `no-referrer`, `no-store`) |
| Works with no signal; guides are about 23 MB (:76) | True | `offline-guides.json` `bytes` 22,896,089; an unvisited guide opened offline after the download with 9 of 9 pictures |
| USDA, public domain (:85) | True | `nutrition-local.js`, D186 |
| Open Food Facts, Open Database License (:89) | True, same wording as the app's reviewed credit | `nutrition.js:998-999` |
| ZXing 0.23.0, Apache 2.0 (:93) | True | `vendor/zxing-0.23.0-LICENSE.txt` |
| Plus Jakarta Sans, its Project Authors, OFL 1.1 (:97) | True | `assets/type/OFL.txt:1-3` |
| Phosphor Icons, MIT (:101) | True | `assets/phosphor/LICENSE.txt` |

**Network search, in full.** Seven `fetch` call sites: six ask for the app's own files (`library-offline.js:202, 267`, `service-worker.js:91, 102, 131, 211, 241, 248`, `workout.js:766`), one is cross-origin (`nutrition-online.js:433`, Open Food Facts). No `XMLHttpRequest`, `sendBeacon`, `WebSocket`, `EventSource` or `importScripts`. Every `img.src` and `script.src` set from code is a local path or a blob. No CSS `url()` or `@import` leaves the site; the font and icons are local. Across 221 HTML files the only outside addresses are the three credit links on About. Loading About made 128 requests, none to another site, and the CSP line logged no violation. Barcode lookups and brand search both go through the one client.

**Pitch content:** none found. No numbers line (showcase suggestion 10), no claims about other apps. The two sentences in M3 and S2 are the only ones that read as slogans, and they are the two that are not accurate.

## Must

**M1. Remove saved guides deletes 23 MB at once, and the page puts it under your finger.** `library-offline.js:161-165` (`keepFocus`), `:395-406` (the handler), `library.css:208`.
When a download finishes, Cancel is hidden and focus moves to the next shown button, which is Remove saved guides. On a phone it also appears where Cancel was (Cancel at x 28, y 280, 74 x 44; Remove at x 28, y 268, 173 x 44; the element under Cancel's old centre is Remove). Measured: one Enter on the focused control right after the download ended removed everything, with no question (`library-check2.log`, `library-320-after-enter.png`).
Scenario: you start the download in the car park, reach for Cancel as it ends (or a VoiceOver user double-taps the button they are on), and the guides are gone. Inside the gym there is no signal to get them back, which is the one case the feature exists for.
Fix: (a) when a download ends, focus goes to the status line (it already has `tabindex="-1"`), never to Remove; (b) Remove asks first, in the page: "Remove the saved guides? You will need a signal to download them again." with Remove and Keep; (c) ignore presses on the card's buttons for 400 ms after they change, as the start sheet does. (c) also stops a double tap on Cancel landing on Continue.

**M2. About implies the backup holds your photos.** `about.html:39`.
"Workouts, food, weigh-ins, measurements and photos are saved in this browser only. Download a backup from Home to keep a copy somewhere else." Photos are never in a backup file (`AGENTS.md`, Progress photos; `home-data.js` says so on Home).
Scenario: someone reads About before changing phones, downloads the backup, and loses every progress photo.
Fix: "Download a backup from Home to keep a copy of everything except photos. Photos are exported on their own, as a ZIP file, from the photos card in Body." Use the section name the Progress track ends up with.

**M3. "Nothing changes without asking you" is not true.** `about.html:46`.
The app changes targets without asking in ordinary use: the weight goes up a step when every set reached the top (`progression.js:326`), a 3-week break takes about 10 % off (`:302-305`; the logger tells you, it does not ask, `workout.js:250`), and with the coach on a short set takes a step off and an easy session adds one early (`coach.js:180, 183, 287, 323`). What it never does without asking is lower a weight after a set under the range (coach off), back off after a stall, swap an exercise or widen a rep range.
Scenario: a user reads the sentence, then sees 185 become 190 with no question, and stops trusting the page that was meant to earn trust.
Fix: "Plain rules, the same every time. The app sets a target, and you can always type something else. It asks before it backs off, swaps an exercise or changes your program."

## Should

**S1. The privacy promises are looser than the app's own notice.** `about.html:38, 40`; compare `nutrition-online.js:535`.
"No server" and "nothing about you is … sent anywhere" sit two lines above a promise that describes sending your search words to Open Food Facts. And the app does talk to a server: its own files, each exercise guide you open, the update check and `offline-guides.json` come from the site that hosts it (GitHub Pages), which sees your internet address like any website. None of that carries anything you logged. The existing brand-search notice already says this properly; About should not promise more than it does.
Fix, three lines:
- "**No account, no analytics.** Nothing to sign up for, and nothing you do is counted."
- (the M2 wording)
- "**Nothing you log leaves this phone.** The app's own pages and pictures are downloaded from the site that hosts it, like any website. The only other requests are food lookups you ask for: searching brands or scanning a barcode sends those words or that barcode to Open Food Facts, with no cookies and no account. Their server sees your internet address, as any website does."

**S2. "Every number comes with its reason" depends on another track.** `about.html:33, 46`.
On this branch the logger shows a reason only for a break, a first time, a step you asked to lower and a target the coach changed (`workout.js:249-254`). A plain "one more rep" or "up one step" shows nothing. Track D2 adds "Why this target?" on each exercise (`logger-coach\workout.js:1407`), which makes the sentence true. At merge: keep the sentence only if D2's button is merged; otherwise say "and you can see how each number was worked out".

**S3. The coach is not mentioned, and it changes three of the rules as stated.** `about.html:50-58`.
With the coach on (Program, Edit program), the stall card comes after 2 flat sessions, not 3 (`coach.js:22`), a set under the range can take a step off without the question (`coach.js:287`), and a very easy session can go up early (`coach.js:323`). Add one sentence after the list: "If you turn the coach on in Edit program, it may change a target sooner. It says why each time and offers the rule's target instead."

**S4. The food section leaves out the two limits a user is most likely to meet.** `about.html:66`; `nutrition-data.js:753-754, 762`.
A cut is capped at a quarter of your daily energy and never goes under 1,500 kcal (1,200 for women), so the pace you get can be slower than the pace you picked. Protein is capped at 35 % of calories. Add: "A cut is never more than a quarter of what you burn in a day and never goes under 1,500 kcal (1,200 for women), so your real pace can be slower than the one you picked."

**S5. The guides card takes the library's best space for good.** `library.html:40-56`, `library.css:104-116`.
The card is 164 px tall before the download and 200 px after it, plus 16 px of margin, above the search box on every visit. The search box now starts at y 328 (364 once saved). At 320 x 568 the first exercise starts at y 436 to 472 with the tab bar at 498, so no whole result is in view, and the new empty state starts at y 464 and is hidden behind the tab bar (`library-320-empty-fold.png`); with the keyboard up it is out of sight at 375 too. A one-time setup should not outrank search and results (`DESIGN_SYSTEM.md`: one primary task; results easy to reach).
Fix: before the download, one compact row (title, "211 guides, 23 MB", the button; about 72 px), with the long sentence left to About. Once saved, one line of about 44 px: a check, "All 211 guides saved for no signal" and a quiet "Manage" that opens the note and Remove.

**S6. The card jumps 76 px when its check lands.** `library.css:103-104, 116`.
The comment says the card does not jump. With the guide list answering after 1.5 s (a weak signal), the card grew from 88 to 164 px and the search box moved from y 252 to 328 at both widths; the browser scored the shift 0.06 to 0.07 (`library-check2.log`, `library-375-checking.png`). The reserved two lines do not cover a three-line sentence and a 44 px button. A tap aimed at the search box lands on Download all guides.
Fix: with S5's compact row the height is fixed. Otherwise reserve the ready state's height from the start (three lines and the button row).

**S7. The licence links are dead ends.** `about.html:93, 97, 101`; `service-worker.js:223-231`.
Each opens a raw text file: no viewport, so the text is about 5 px tall on a phone (`about-licence-txt-375.png`), no tab bar, and in the installed app no visible way back. With no signal they show the browser's error page, because the three files are not in `shellFiles` and the worker lets `.txt` through. Apache 2.0 asks that a copy of the licence reach the user; a link that fails offline is a weak way to do it.
Fix: put the three texts on About itself, each in a `<details>` like the two explanations (about 19 KB in all), or on one `licences.html` in `shellFiles`.

**S8. The tab bar marks Library on About. Ruling: mark no tab.** `app-navigation.js:14` (track D1's file).
About falls into the rule "any page not listed is an exercise profile", so Library carries `aria-current="location"` and VoiceOver reads it as the current place. About is reached from Home's "Your data" and from the library's foot, and belongs to neither. The logger is the precedent for no tab.
**Needs at merge:** `const currentTab = page => destinations.some(([href]) => href === page) ? page : page === 'workout.html' || page === 'about.html' ? null : 'library.html';` and one line in `tools/test-start-flow.cjs` after :88: `assert.equal(nav.currentTab('about.html'), null);`.

**S9. "Your data stays on this phone" leaves out that the browser can clear it.** `about.html:39`.
The guides card says this honestly about the guides; About says nothing about the log itself. Add: "A browser can clear a site's data when the phone runs low on space or the site goes unused. Adding the app to your Home Screen and keeping a backup protects it."

## Could

- **C1. Version line.** `about.js:46`. "published Dec 9, 2026" is the day the files were stamped (`tools/stamp-offline.cjs`), which can be a day before the push. Say "Version 6419cb35a7, built Dec 9, 2026." The fingerprint is fine as it is: it is the one thing to quote when something looks wrong.
- **C2. Progress line wraps at 320.** `library-offline.js:116-118`. "Saving guides: 26 of 211 · 3.1 MB of 23 MB" breaks before "MB" (`library-320-busy.png`). Use "26 of 211 guides · 3.1 of 23 MB".
- **C3. The card's title.** `library.html:42`. "Guides with no signal" can be read as guides that have no signal. "Save guides for no signal" says what the card does.
- **C4. Plainer words on About (P5).** "lean mass" appears three times with no gloss: add "(your weight without the fat)" once. "Back after a break" is counted per exercise: "An exercise you have not done for 2 weeks…". The formula names are fine in brackets.
- **C5. Five named regions on About.** `about.html:35, 44, 74, 80, 106`. Each `section` with `aria-labelledby` becomes a landmark; the headings already give the outline. Drop the attribute from all but Your privacy, or from all.
- **C6. The link to About in the library is 44,575 px down** at 320 px, after 211 cards (`library.html:2613`). Harmless, since Home has the real way in; it shows only when a search leaves a short list.
- **C7. Credits.** Name the USDA releases (SR Legacy 2018-04, Foundation Foods 2026-10-29), which the app already knows. Add a line for the exercise guides and pictures; see the owner's list.
- **C8. Two buttons, one action.** With no match, "Clear all" and "Show all exercises" sit 60 px apart and do the same thing. Keep both; the second is the one a person looks for.
- **C9. Older than this track, in a D3 file:** at 320 px the placeholder "Name or muscle" and "Any equipment" are cut at the right edge (`library-320-ready-fold.png`).

## What passed

- **About, both widths:** no sideways scroll; one h1 and five h2 in order; lead at 16 px, body 14 px, labels 12 px, as the design system asks; text contrast 7.3:1 (muted) to 14.9:1 on the card, links 9.5:1; summaries 48 px tall, the button 44 px; inline links are in sentences, which is allowed. The two explanations are `details` and read as "Your next sets, collapsed". Tab order follows the page; the focus ring is the app's 2 px teal. Under reduced motion the opened text has no animation and the chevron no transition. The last card clears the tab bar. About opens with no signal and still shows its version.
- **Version line:** shows the fingerprint and day from the worker; falls back to the cache's name; says so when the copy is not saved yet.
- **Guides card:** every state's sentence is true and plain (ready, low space with "Try anyway", saving, stopped, signal dropped, saved, no signal, removed). Buttons are 44 px tall. The bar is a named `progressbar` with a text value; one polite live region speaks the start, each quarter and the end, and nothing else. The "browser may clear them" note appears only when storage is not persistent. Cancel keeps what is saved. From About, `library.html#offline-guides` lands on the card and leaves the filters alone.
- **Empty state:** three messages, each right for its case; "Show all exercises" clears search, equipment and tags, and puts focus in the search box. The count ("0 of 211 exercises") is the live region, so the state is spoken once. Fields are 16 px.
- **Reduced motion in the library:** the empty state, the bar and the buttons are all still.

## Decisions worth the owner's attention

1. **Remove saved guides gets a confirmation (M1).** I ruled yes. It costs one more tap on an action used perhaps once.
2. **How About describes hosting (S1).** I ruled that it says the app's files come from the site that hosts it, without naming GitHub. Naming it is more exact; say if you prefer that.
3. **Whether About mentions the coach (S3).** I ruled one sentence. It is off by default, but while it is on, three statements on the page are not what the app does.
4. **The guides card shrinks (S5).** I ruled a compact row, then one line once saved. The alternative is the builder's full card, which keeps the feature easy to find and costs 180 to 216 px above search on every visit.
5. **About marks no tab (S8).** Home would be the second choice. It needs a one-line change in D1's `app-navigation.js` at merge.
6. **A credit for the exercise pictures and guides (C7).** `planning/ANATOMY_REVIEW.md` speaks of generated figures. If the pictures were made with an image tool, a plain line such as "Exercise pictures were made for this app with an image tool and checked by hand" belongs under credits. Only you know the source, so nothing was added.
7. **Merge order (S2).** "Every number comes with its reason" is only true with D2's "Why this target?" in the same release.
