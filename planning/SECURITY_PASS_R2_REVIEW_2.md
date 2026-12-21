# Security pass, Release 2 (Feel run 2), reviewer 2: data leaving the device

Code: `feel2-merge` at `4fabfb8`, 2026-12-22. Diff reviewed: `git diff a3ac92c 4fabfb8` (Release 1 to Release 2).
The phone runs `ec47b60`. While this review ran the branch moved to `42583e4`, which changes notes only (`AGENTS.md`,
`CLAUDE.md`, the handoff and `planning/`); no app file differs from `4fabfb8`.
Scope: requests, AI coach prompts, food lookups, keys, cost, injection, the Content Security Policy, the offline cache.
Read only: no app file edited, nothing committed. Release 1's pass is `SECURITY_PASS_MERGED_REVIEW_2.md` (in the
`feel-merge` worktree); G2 had its own data security review (`FEEL2_G2_REVIEW_2.md`), not repeated here.

Status: DONE.

## Verdict

**No Must. No Should. Four Coulds, none of them on the live app's path.**
Release 2 sends nothing new. No added line makes a request, names a host, loads a file from another address or writes
HTML from text. The AI coach, the food lookups, the barcode reader, `vendor/` and the share card did not change. The
policy line of every page is the same as in Release 1. What is new is kept on the phone: two notes for the length of a
tab's life (`sessionStorage`), and the copy of today's food numbers (`localStorage`, reviewed in G2), and none of it is
read by anything that sends.

## Findings

### Must

None.

### Should

None.

### Could

**C1. The local server's closed folders can be opened with a look-alike letter (`tools/serve.cjs:24-25`).**
The filter lower-cases each part of the path and compares it with `planning`, `tools`, `archive`, `node_modules`. The
Mac's disk also treats the old long s (`ſ`, U+017F) as an `s`; JavaScript's `toLowerCase()` does not.
Reproduced (the worktree's own `fileFor`, then `fs.statSync`): `/tool%C5%BF/serve.cjs` gives `./toolſ/serve.cjs`, and
the disk answers with `tools/serve.cjs`. `.git`, `planning/`, `archive/` and `*.md` have no such letter and stayed
closed (`/TOOLS/`, `%2F..%2F`, `/assets/../.git/config`, `.gıt`, zero-width letters, a trailing space or dot: all
refused or not found). No link in the folder points outside it.
Failure: with `HOST=0.0.0.0`, a device on the Wi-Fi reads `tools/*`. Nothing there is private (the folder is published
with the site), so this is a gap in the rule, not a leak.
Fix (a minute): in `fileFor`, refuse any path with a letter outside plain ASCII (`/[^\x20-\x7e]/`). Every tracked file
has a plain name (0 of them has another letter). One more line in `tools/test-serve.cjs`.

**C2. The trial on the phone runs over plain http, and no note says what must stay out of it
(`planning/FEEL_F4_NOTES.md:30-40`, `AGENTS.md`/`CLAUDE.md` on `HOST=0.0.0.0`).**
The notes say the Wi-Fi address has its own, empty storage and suggest sample data or a test workout. They do not say
never to type the real AI key there or restore the real backup there.
Failure: to feel the release on real numbers, the owner restores his backup on `http://192.168.x.x:8444` and turns the
AI coach on with his key. The pages arrive over plain http, so another device on the Wi-Fi that puts itself between
the phone and the Mac can change a script and read the key and the body data; the page's policy does not help, since
the changed script comes from the app's own address. It needs someone hostile on the home network, so it is unlikely.
The data also stays on the phone under that address after the trial.
Fix: one line in the trial notes and beside the `HOST=0.0.0.0` line in `AGENTS.md`: sample or made-up data only, never
the real key or the real backup; delete the "Feel test" icon (which clears its data) when the trial is over.

**C3. The readout trusts its own log (`app-navigation.js:384-389`, `:369`); two tidy-ups beside it (`:166`, `:159-168`).**
Only where the readout is on, which is never on `*.github.io` (`:168`).
Reproduced in a browser: with `feel-timing` on and `feel-timing-log` set to `"text"`, `7` or an object, `drawTiming`
throws at `:389` (`log.filter is not a function`). It is called while the script starts (`:398`), before the tab bar
is built, so the page has no tab bar until the tab is closed or `?timing=0` is opened. Nothing in the app writes such a
log; it takes another script at the same address, or a hand edit.
Fix: `const log = [].concat(note.read('feel-timing-log') ?? []).filter(entry => entry && typeof entry === 'object')`
at both reads, or wrap the `if (timing)` block in `try`. While there: `:166` writes `feel-timing` on the live host too,
where it is never read (put `!liveHost &&` before it); and the three keys (`feel-from`, `feel-timing`,
`feel-timing-log`) have no `workout-optimizer` prefix, so another site ever put on the same address could meet them.

**C4. A published planning note names the Mac's address on the home network (`planning/FEEL_F4_NOTES.md:35`,
`192.168.x.x`).** A private address, of no use from outside the Wi-Fi. Write `192.168.x.x` when the notes are next
edited. Nothing else personal is in the added lines of `planning/` and `tools/` (no surname, home folder, mail address
or key; `tools/test-page-moves.cjs` uses a made-up `192.168.1.5`).

Carried and unchanged by this diff: the older `?goal=` still read from the query (`nutrition.js:197`, Release 1's C1),
the static pages under `planning/` and `archive/` published with no policy, no re-consent when the list of what is sent
changes, the policy tidy-ups, `verify.yml` using actions by tag.

## What was checked and found sound

Nothing new is sent
- Every added line of the app's files was searched for `fetch`, a request object, a beacon, a socket, `import`, an
  address, `src`, `href`, `location`, `history`, `postMessage`, a share, the clipboard, an HTML sink, `eval`, `url(`,
  `@import`, `@font-face`, an inline `style=` or handler, the console and every kind of storage. No request, no host,
  no HTML sink. The hits: three `location.reload()` (an older page with a newer script, G2 S3; the Discard menu's old
  entry, G4), `location.replace('index.html')` after a discard, `history.scrollRestoration`, `history.back()` and
  `forward()` for the zoom, four `console.warn` with fixed words and the caught error, and the storage below.
- The list of outside hosts named in the app's files is identical at `a3ac92c` and `4fabfb8` (Open Food Facts, the
  Anthropic API and its two help pages, USDA and licence links).
- Not in the diff at all: `coach-ai*.js`, `coach.js`, `progression.js`, `nutrition-online.js`, `nutrition-scan.js`,
  `nutrition-barcode.js`, `nutrition-local.js`, `vendor/`, `workout-summary.js` (the share card), `about.html`,
  `coach.html`, the manifest, `.github/`. Pages changed: `index.html` and `nutrition.html`, one
  `<script src="food-glance.js" defer>` each.
- The AI coach: what it reads did not change. `coach-ai-data.js` and the rest never read the draft, `sessionStorage`,
  the address or the new `workout-optimizer.food-shown` key; no file of the app lists the keys in storage. G4's
  `ticked` mark is in the draft's typed row only, as in Release 1. Release 1's Should (what `@3` means) is in
  (`coach-ai.js:60`, `coach-ai-data.js:7-8`).
- Cost: nothing new starts a request. The one new reload of Home (`home-nutrition.js:306-312`) happens as the script
  starts; the coach's Home requests wait until Home has been open and in view for 3 s (`coach-ai-home.js:4`), so the
  reload spends nothing and uses up no try.

What the new code keeps, and where it goes
- `feel-from` (`app-navigation.js:236`): the page left (file and query, never the part after `#`, so never the first
  run's goal), three true/false marks, a time, and the last tab tap's times. Written as a page is left, read and
  removed by the next page before its first frame (`:319-320`). In a browser: after every tab change, a Library card
  to its profile and back, and a finished workout to Home, `sessionStorage` held no `feel-from`. In a browser with no
  page moves (an iPhone before iOS 18.2) the note stays until the tab closes; it is read by nothing else.
- `?timing=1`: compared with `'1'` and `'0'` only; never painted. `?summary=`: only whether it is there (`pagePlace`).
  The readout is drawn with `textContent` (`:394`). In a browser, a log holding `<img src=x onerror=...>` as its
  numbers and its tab showed as those letters, 0 elements in the box, nothing ran. `?timing=0` took the box and the
  log away.
- A made-up `feel-from` (HTML in every field, a time in the future, a `from` that is not text, a bare number, text that
  is not JSON): `data-move` is only ever one of the five fixed words, the page drew, nothing ran. A `from` that cannot
  be turned into text throws inside the reveal listener, after the note is removed: that one move is plain, no more.
- Where a page is going (`goingTo`, `:148-153`) and came from (`:255-259`) are used only when their origin is the
  app's own; a link to another site names no picture and gets no move.
- The matched picture and the program zoom use `element.style` and `cloneNode` (no HTML text). The Library card is
  found by comparing `href` with the file's name, not by building a selector from it. `pageDepths` is read with
  `Object.hasOwn`.
- The copy of today's food numbers (G2, reviewed then): on this merged build, a whole copy with
  `<img src=x onerror=...>` in every text field was painted as letters on Home and on Nutrition while `data-early`
  stood, nothing ran, and the read replaced it with the real day (`0`, `kcal eaten`).
- The logger: a workout named `Push <img src=x onerror=...>` finished into its summary. The summary moment
  (`celebrate`) was on at once and gone 1.6 s later; the name showed as letters; the address became
  `workout.html?summary=<id>` as in Release 1.

Policies, the offline worker, outside code
- The policy line of all 223 pages is byte for byte the same at `a3ac92c` and `4fabfb8` (`script-src 'self'`,
  `style-src 'self'`, no wildcard; only Home and the AI Coach page name Anthropic). `test-app-shell` passes (15).
- `service-worker.js`: the version stamp, its date, and `food-glance.js` added to the saved set. The fetch rules did
  not change: the app's own address and folder only, `GET` only, the saved copy keyed by the file's path with the query
  dropped, so `?timing=1` or `?summary=` adds nothing to a cache. `test-offline` passes (it also fails when a saved
  page needs a file outside the set).
- Headless Chrome, 375 px, a fresh profile (`c-browser.cjs`): Home, Nutrition, Progress, Program, Library, a profile,
  the logger and its summary, `program.html?new=1`, Settings, About, the AI Coach page. 0 policy violations, 0 requests
  to another host. The only page errors were the ones made on purpose for C3.
- With the worker in control, the server saw no address with a query and no Referer with one after the finish: the
  pages came from the saved set. (On a first visit with no worker, a page's own address goes to the app's host as
  before; nothing in Release 2 adds to an address.) No page sets a referrer policy; the browser's default sends other
  hosts the origin only, as in Release 1.
- No new library, font, picture host or script from another address. `motion.js` and `sheet-motion.js` are the app's.
- `tools/serve.cjs` (F4 S6's fix): dot files, `planning/`, `tools/`, `archive/`, `*.md`, control characters, `..` in
  any spelling and a path that throws are all refused; see C1 for the one letter it misses. Default host is still
  `127.0.0.1`.

Tests run (read only): `test-coach-ai` 44, `test-coach` 11, `test-app-shell` 15, `test-offline`, `test-food-glance` 13,
`test-page-moves` 14, `test-serve` 4: all PASS.

## What could not be tested

- A real phone: Safari's page moves, the edge-swipe Back, an iPhone before iOS 18.2 (where `feel-from` stays until
  the tab closes: read in code only).
- The live host: that the readout stays off on `*.github.io` is read in code (`app-navigation.js:164-168`), not seen;
  the browser run was on `127.0.0.1`.
- Real model answers and real food lookups: no real key, no real data, no paid request; Anthropic, Open Food Facts and
  USDA were never called (no code that calls them changed).
- The program's card zoom with a saved program, and the 2 kg prompt's kept room: not driven here (G3's and G2's
  reviews did); here only that a copy of a styled node keeps its style under the policy.
- The phone trial over Wi-Fi (C2): not run; no server was opened to the network.
- The published site and the GitHub account's settings were not looked at.

Scratch: `/private/tmp/claude-501/s/965652555607/scratchpad/sec2-2/` (`c-browser.cjs` and its output `c-browser.txt`;
`fake-server.cjs`, the stand-in server with an address log; `hosts-a3ac92c.txt`, `hosts-4fabfb8.txt`). One headless
browser, once; the server on port 8552 was started once and stopped (pid 70929). Other sessions' browsers and servers
were left alone.
