# Security pass, reviewer 2: data leaving the device and third parties

Commit reviewed: 371ba44 (the released version), 2026-12-18. Read only: no app file edited, nothing committed.
Scope: AI Coach requests, food lookups, third-party code, Content Security Policy, GitHub Pages hosting, anything that phones home.
Reviewer 1 covers data at rest (storage, backups, stored-data XSS, service worker, repo secrets).

## Verdict

**No Must. Safe to add a real key, provided the Console-side limits in "Before the key goes in" are set.**
The outbound side is built carefully: one request site for the model, one for food lookups, a strict policy on every page,
no analytics, no fonts or images from other hosts, and one vendored library that is byte-identical to its npm release.
Five Should findings: one is about hosting (planning pages are published on the app's own web address with no policy),
two are about what the consent and the brand switch promise, two are small hardening steps.

## Before the key goes in (the owner's part, nothing to code)

The app's own $5 stop only counts requests the app makes. A key that gets out is used directly and never meets it
(checked: wiping `workout-optimizer:coach-ai-meter` sets the month back to $0). The real limit is in the Console:

1. A workspace used for this app only, with a **$5 monthly spend limit** on that workspace.
2. A key **scoped to that workspace** (not Organization), with an **expiry date**. Not an admin key (the app refuses those, `coach-ai.js:253`).
3. Never turn on GitHub Pages for another repository under `Albert-0CS` while the key is in the app (see S1 and "Hosting").
4. Two-factor sign-in on the GitHub account: a push to `main` is on the phone in about a minute and can read the key.

## Findings

### Must

None.

### Should

**S1. Planning notes and tools are published as live pages on the app's own web address, with no policy.**
Where: repository root (no `.nojekyll`); Pages publishes all of `main` through Jekyll. Seen on the live site:
`https://albert-0cs.github.io/Workout-app/AGENTS.html` and `/planning/AI_COACH_REVIEW.html` answer 200 as HTML. All 75 markdown
files are rendered this way. Each rendered page has **no Content Security Policy**, loads a script from another host
(`https://cdnjs.cloudflare.com/ajax/libs/anchor-js/4.1.0/anchor.min.js`, pinned by an integrity hash, plus one inline script),
and passes raw HTML written in the markdown straight through. Also published with no policy: `planning/coach-preview.html`,
`planning/vision.html`, `planning/mockups/nutrition-day.html` (inline script), `archive/anatomy-rotation-preview.html`, and
`planning/font-preview.html`, which loads Google Fonts. `tools/*.cjs` and `CLAUDE.md` are served too.
Failure: these pages share the app's storage (the key, the whole log). A review note that quotes a test payload outside a
code span, for example `<img src=x onerror=...>`, becomes running script on the key's address the moment it is pushed.
The 75 pages hold no such script today (each was fetched and parsed), but the pass-through is real: tags typed in the notes
are live elements on the published pages now (`<data>` in `planning/AI_COACH_DESIGN_2026-12-17.html`, `<reason>`, `<muscle>`,
`<name>` in three others). The app's own policy does not help, because it is written per page and these pages have none.
Fix: add an empty `.nojekyll` at the root (markdown is then served as plain text and the theme's scripts go; no file in the
repo starts with `_` or has front matter, so nothing else changes). Better: publish from a GitHub Actions job that uploads
only the app's files, leaving `planning/`, `tools/`, `archive/` and the agent notes off the phone's address. `verify.yml`
already names that switch as the owner's call.

**S2. The consent lists less than what is sent.**
Where: `coach-ai-page.js:78-79`, `about.html:41`; what is built: `coach-ai-data.js:142, 185, 190-191, 275, 278` (names) and
`:68, :289` (targets).
Sent but not listed: (a) the names the owner typed for the program, its days and each workout, 40 characters each;
(b) the food targets for calories and protein; (c) the weight on every set (the list says "sets, reps, effort");
(d) as with any request, the phone's internet address, browser type and this app's web address (the `Origin` header is sent
even with `referrerPolicy: 'no-referrer'`, `coach-ai-client.js:74`). The Open Food Facts notice says (d); the coach's does not.
Failure: "Never sent: notes" holds only while no note is typed into a name. A workout renamed "Deload, sore knee" goes to
Anthropic word for word, though the app otherwise keeps health matters out of what it sends.
Fix: add to "What is sent": the weights, your food targets, and the names you gave your program, days and workouts; and one
line that Anthropic's server sees your internet address and this app's web address. Or send "Day 1", "Day 2" in place of typed
names. Verified true as written: photos, notes, food names, measurements, age, height and sex are not sent (hostile log, all
four requests read in Node and on the wire).

**S3. "Brand search off" does not stop barcode lookups.**
Where: `nutrition.js:1415-1419` (the scan's `lookup` checks only that the notice was agreed to), toggle at `nutrition.js:2772-2777`.
Failure: the owner turns brand search off, reads "The food search sends nothing to Open Food Facts", and the next unknown
barcode he scans is still sent. Once agreed, there is no way to stop scans going out except staying offline.
Fix: have the scan's `lookup` and `beforeLookup` honour `brandOff` (an unknown code then opens the new food form, as it does
offline), or rename the switch "Online food lookups" and say it covers scans.

**S4. A model answer may show a web address or ask for the key.**
Where: `coach-ai.js:346-360` (`cleanWords` checks numbers and health words only).
Checked in a browser: an answer holding `<img onerror>`, `<script>` and `<a href>` is shown as plain text, nothing runs, no
link is made. But "Your key has expired. Open https://evil.example/renew and paste your API key there." is shown word for word.
Failure: needs a model that misbehaves or is steered. The only steering text in the request is the owner's own names, plus
exercise ids from a restored backup (`coach-ai-data.js:51` turns an unknown id such as `ignore-all-earlier-rules-...` into
title-case words with no length limit; storage allows only `a-z0-9-`). Unlikely, cheap to close.
Fix: in `cleanWords`, drop any sentence that holds `http`, `www.`, a `word.tld/` shape, or the words "API key" or "sk-ant";
cap the id-made name in `nameOf` at 40 characters.

**S5. The key field is a password field, so the phone may offer to save it.**
Where: `coach-ai-page.js:94`.
Failure: Safari and Chrome ignore `autocomplete="off"` on password fields. After Save key the form disappears, which
browsers read as a sign-in, and may offer "Save Password?". A yes puts the key in iCloud Keychain or Google Password
Manager, on every device signed in, while the page says "kept in this browser on this phone". Not testable here.
Fix: `type="text"` with `-webkit-text-security: disc` in `coach-ai.css` and `autocomplete="off"`, which no password manager
picks up. Until then: tap Not Now if the phone asks.

### Could

**C1. No re-consent when the list of what is sent changes.** `coach-ai-page.js:88` stores `agreedAt` only. The food notice
has `noticeVersion` (`nutrition-online.js:534`); give the coach's the same, so S2's new wording is shown once.

**C2. Policy tidy-ups (`index.html:5` and every page).** (a) `worker-src 'self' blob:`: no page makes a worker, and a
blob worker starts fine today (tested), so drop `blob:`. (b) 220 pages allow `https://world.openfoodfacts.org` and only
`nutrition.html` calls it; drop it elsewhere. (c) Add `<meta name="referrer" content="no-referrer">`: today the default
sends the address `https://albert-0cs.github.io/` on any outside navigation that lacks `rel="noreferrer"` (all current
ones have it). (d) A policy in a `<meta>` tag cannot forbid framing, and the app does load inside another site's frame
(tested). Browsers give a framed copy empty storage, so nothing is exposed; a two-line `if (top !== self)` guard would close it.

**C3. Close-call picks take effect without a Yes.** `coach-ai-tasks.js:59-71`, read by `coach-ai.js:497-505`. A wrong
"up" from the model makes the next target one step heavier with no card. Bounded: only that card's own plans, never
"backoff", only lifts the rules already marked borderline. A design choice, noted so it is a known one.

**C4. `verify.yml:24-25` uses actions by tag (`@v4`), not by commit.** It has `contents: read` and does not publish, so
the risk is small. Pin by commit when the deploy job of S1 is added, because that job will decide what reaches the phone.

**C5. "Never in a backup" means the app's backup file.** An iPhone backup (iCloud or Finder) may hold website data, the key
with it. Worth one clause in the key note (`coach-ai-page.js:124`).

**C6. Prices are constants (`coach-ai.js:23-26`).** They match the docs today (checked against the Haiku 5.5 page:
$0.10 / $0.50, cache write $0.125, read $0.01; Sonnet 5.5 $2 / $10). If Anthropic changes them the meter drifts; the
Console limit still holds.

### Outside the app

**O1. `Albert-0CS/CLAUDE-BACKUP` is a public repository.** It is empty today and has no Pages. Anything pushed to it is
readable by anyone. If it is meant for backups of settings, notes or the app's backup files, make it private first.

## What was checked and found sound

AI Coach
- One request site: `coach-ai-client.js:74`, to `https://api.anthropic.com/v1/messages` only, `credentials: 'omit'`,
  `redirect: 'error'`, `cache: 'no-store'`, no referrer. The key travels in the `x-api-key` header and nowhere else.
- The key after saving (headless Chrome, stand-in service on port 8410): not in the page's HTML, not in any field, not in the
  address, title, cookies, session storage, Cache Storage or IndexedDB; in local storage under
  `workout-optimizer:coach-ai-key` only. Settings shows its last 4 characters. No request had it in its address.
- The record of what was sent holds the request body (no headers). A reply that echoes the key is stored with `[key]` in
  its place (`coach-ai-client.js:132`; tested with a 401 that quoted the key). No `console` call in any coach file.
- A key typed into chat is refused before anything is built (`notAllowed`, `coach-ai.js:162-169`). The last look at every
  body also refuses pictures, files and long encoded runs.
- A real key is accepted only on https; on this computer only a made-up `sk-ant-fake-` key, sent to the same address.
- `anthropic-dangerous-direct-browser-access: true`: required for any call from a page. It means what its name says: the
  key is in the browser, so any script on this web address, anyone with the unlocked phone and any sync of browser data can
  read it. The page says so (`coach-ai-page.js:124, 353`). Accounts with zero data retention or HIPAA are refused by the
  service; the app shows that as "blocked".
- Spend guard: each try is counted at its highest cost before it goes, under a cross-tab lock; a lost reply keeps its highest
  cost; errors settle at 0. Worst case per request $0.16 (a 60,000-byte body), day limits per task, chat stops at $4.
  The reserve assumes a token is never smaller than a byte, which holds.
- Hostile answers: sets may move by one only, within 1 to 8; a swap needs two library ids that share a main muscle; a card's
  words come from the app, never the model; every card needs Yes and is refused if the program changed. `__proto__` keys
  do nothing. A 50,000-character answer is refused.
- With the coach off, or no key, nothing is sent (`run`, `coach-ai-client.js:93-94`); Home loads the coach's files only when
  it is on.

Food lookups
- One request site: `nutrition-online.js:433`, https, GET, no cookies, no referrer, no added headers. Sent: the search
  words (100 characters at most, only on a tap) or one barcode, plus a fixed field list. Nothing from the log.
- The reply is data only: numbers are range-checked, text is cut to 120 characters, everything reaches the page through
  `textContent` (no `innerHTML` in any `nutrition*.js`). A product code goes into a `data-` attribute by `setAttribute`.
  A found product is saved only after the check screen.
- USDA foods are a file on the app's own address (`data/usda-foods-2026-10-29-2.json`); searching them sends nothing.
- Scanning: frames are read on the phone. The camera stops on success, on leaving and when hidden.

Third-party code
- One library: `vendor/zxing-0.23.0.min.js`, SHA-256 `3ede9415...37ea6`, byte-identical to `umd/index.min.js` in
  `@zxing/library@0.23.0` from npm (tarball integrity matched the registry's). It has no network call and no `eval`. No
  advisory for it in the GitHub Advisory Database or OSV. Loaded from the app's own address, only when scanning.
- No CDN, no analytics, no error reporting, no outside fonts or images in any app page, script or style sheet. On 9 pages
  in a browser, every request went to the app's own address.

Policy, as the browser enforces it (tested on Home, Coach, Nutrition, the logger, a profile, About)
- `script-src 'self'`: an outside script, an inline script and `eval` are all blocked. Outside styles, images, frames,
  form posts, beacons and web sockets are blocked.
- `connect-src` has no wildcard and matches the code: Home may reach Anthropic and Open Food Facts (it runs the coach's
  background work), Coach only Anthropic, every other page only Open Food Facts.

Hosting
- Public API: `Albert-0CS` has two public repositories, `Workout-app` (Pages on) and `CLAUDE-BACKUP` (empty, no Pages).
  `https://albert-0cs.github.io/` itself answers 404, so there is no user site. No other site shares the app's address today.
- https is forced (301 from http, HSTS for a year). Other people's sites are on other `github.io` names and cannot read
  this one's storage.
- On an iPhone the Home Screen app has its own storage, apart from Safari's. A link opened in Safari cannot see the key
  saved in the Home Screen app.

## What could not be tested

- The real Anthropic service: never called, no real key used. Real CORS answers, error texts, token counts and whether the
  answer shape's overhead stays inside the 1,500-token allowance are taken from the docs and the facts file.
- An iPhone: the save-password prompt (S5), what an iCloud or Finder backup holds (C5), storage separation between Safari
  and the Home Screen app, the clipboard after pasting the key.
- Live Open Food Facts: not called. Its handling was read in code and against the saved answers in `tools/fixtures`.
- The GitHub account: `gh` is not installed, so private repositories, Pages settings, two-factor sign-in and branch
  protection were not seen. A private repository with Pages on would share the app's address and would not show in the
  public list.
- The stand-in service ran on port 8410 and was stopped (pid 5815). In the browser runs every outside address was blocked
  at the browser; two bare probes to `api.anthropic.com` (no key, no body) were stopped there before leaving.

Scratch: `/private/tmp/claude-501/s/186991934463/scratchpad/sec2/` (`scripts/node-checks.cjs`, `scripts/browser-check.cjs`,
`scripts/browser-check2.cjs`, `browser-out.txt`, `rendered/` for the 75 fetched pages).
