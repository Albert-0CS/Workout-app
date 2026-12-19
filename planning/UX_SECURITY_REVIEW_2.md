# UX release, security pass, reviewer 2: data leaving the device

Commit reviewed: acf5127 (the merged UX release), against the released 8002f23, 2026-12-19. Read only: no app file edited,
nothing committed. Scope: only what `git diff 8002f23 acf5127` changed (31 app files, `planning/`, `tools/`).
Reviewer 1 covers data on the device. The builder's work on `sheet-motion.js` in another worktree was not looked at.

## Verdict

**No Must. One Should, six Coulds.** The release sends nothing new anywhere. Every new script, style, link, picture and
address in the diff is a file of the app's own, and in a browser no changed page made a request to another host.
The one Should is wording: Settings says the AI Coach is off when it is on.

## Findings

### Must

None.

### Should

**S1. Settings says "AI Coach: Off until you turn it on" while the AI Coach is on.**
Where: `settings.js:68` (the row's second line is fixed text); beside it `settings.js:60` ("On-device coach: It looks at how
your last sessions went, on this device.") with no line about the AI Coach, which the Program page has
(`program-setup.js:294`: "Nothing is sent anywhere, unless you turn on the AI coach.").
Seen in a browser: with the AI Coach on (a made-up key, all four tasks on), the Coach card in Settings reads word for word
as it does with it off.
Failure: the owner turned the AI Coach on last week and opens Settings, the one screen for what is on, to check. It says
"Off". He takes it that nothing is sent, while Home and the logger go on sending Anthropic his sets, program and food
averages. Worse together: with close calls on in the AI Coach, picking "On-device coach" in Settings is what starts the
close-call requests (`coach-ai-tasks.js:59-64` needs both), and the two lines he reads there say "on this device" and "Off".
Nothing is switched on wrongly and no consent is skipped (he agreed on the Coach page); the words are untrue.
Fix: in `settings.js` read `localStorage['workout-optimizer:coach-ai']` (`.on === true`; no coach file and no key need
loading) and write the row's second line from it: off, as now; on, "On. Open it to see what is sent, or to turn it off."
Draw it again on a `storage` event for that key and on `pageshow`. Under the on-device choice add the Program page's line.

### Could

**C1. A barcode read while the scanner sheet is held under a finger is still looked up.** (takes a minute; the builder is in this file now)
Where: `nutrition-scan.js:187` waits only when `sheetMotion.leaving(sheet)`; a sheet being dragged is not "leaving"
(`sheet-motion.js:298`) until the finger lifts.
Seen in a browser: scanner open, sheet pulled 410 px down and held, a barcode in view: one request to
`world.openfoodfacts.org/api/v2/product/<code>.json` goes out 270 ms later, with the sheet still held nearly off the
screen; on letting go the sheet leaves and the answer is dropped.
Failure: the owner starts to throw the scanner away and the pack is still in front of the camera: its barcode is sent
for a lookup he no longer wants. One barcode, to the service he agreed to, with brand search on. Not after the sheet closed.
Fix: give `sheetMotion` a `held(dialog)` (true while `s.dragging`) and, in the scanner's tick, drop a read made while
held and read again on the next frame; a sheet that springs back then reads the code afresh.

**C2. `settings.html:5` allows requests to Open Food Facts, and Settings never makes one.** The same as C2(b) of the first
pass, on a new page. `connect-src 'self'` is enough there (checked: Settings loads 6 scripts, none with a request).

**C3. `coach-ai-page.js:354` still says "Needs the coach on the Program page".** The switch is in Settings too now;
`about.html:60` was updated, this line was not. "in Programs or Settings".

**C4. The back link reads `document.referrer` (`app-navigation.js:210-219`).** If C2(c) of the first pass is taken up
(a referrer policy on every page), it must be `same-origin`, not `no-referrer`: with `no-referrer` every back link
quietly falls back to its default (Library or Home) and the browser's Back is no longer used.

**C5. The first run's first line: "Everything stays on this phone unless you turn on the AI coach."** (`first-run.js:150`;
the same words as the released welcome, `index.html:68`.) Brand searches and barcode lookups you ask for also leave the
phone, as About and the food notice say. Not new, but it is now the first sentence a new user reads. If the words are
touched: "...unless you look up a brand or a barcode, or turn on the AI coach."

**C6. Planning notes name a local scratch folder** (`planning/UX_U3A_REVIEW_2.md:7`, `UX_U2_REVIEW.md:147`, and this
file). A session folder under `/private/tmp`, with no name in it. Harmless; the earlier notes do the same.

## What was checked and found sound

Nothing new is sent (code, then a browser)
- Every added line with an address, `src`, `href`, `fetch`, `location`, form, frame, font or picture was read: all are
  files of the app. The new CSS masks (gear, chevrons) are `data:` pictures, which `img-src` allows. No `coach-ai*.js`,
  `nutrition-online.js`, `nutrition-barcode.js` or `workout-storage.js` line changed.
- In headless Chrome, 17 addresses (Home, Settings, Nutrition with `?add=1`, `?targets=1`, `?targets=1&goal=lose&then=program`,
  `?water=goal`, `?steps=goal`, Progress, Progress with `#progress-photos`, Program, the logger, About, Coach, Library, a
  profile), each on a fresh phone and on a seeded one: 0 requests to another host, 0 policy violations, and the stand-in
  model service saw 0 requests. Every https request from the browser was stopped there; none was tried.
- `settings.html` has the policy every other page has (no Anthropic in it). No wildcard anywhere.

AI Coach and the on-device coach
- The on-device choice in Settings calls `setCoach`, as the Program page does. After it: only `workout-optimizer:coach`
  changed; no AI Coach setting and no key was written; nothing was sent, with the AI Coach off and with it on.
- The AI Coach row is a plain link to `coach.html`. Followed with the coach off: the notice ("Before you turn it on"),
  still off, nothing sent. Settings loads no coach file, and the key is not in its page.
- With the AI Coach on, only `coach.html` sent anything (its overview, to the stand-in); Settings, About, Nutrition, the
  targets, Progress, Program, Library and a profile sent nothing. The key was only in the header.
- About's two changed lines are true: the backup is in Settings, and the coach can be turned on in Programs or Settings.
  The consent screen and About's list of what is sent are untouched, and so is what is sent.

Food search and barcode (every Open Food Facts request stopped in the browser, with the sheet's state as the page asked)
- `?add=1` opens the add sheet and sends nothing; typing sends nothing; the Search key before the notice shows the notice;
  Not now sends nothing; Continue sends one search (no cookies, no referrer, no added headers).
- A tap outside while the search is awaited: taps and the Search key do nothing while the sheet leaves; the search is
  cancelled the moment it has left (0.2 s later); opened again with the same words, nothing goes until a tap.
- Brand search off: typing, the Search key, a scanned unknown code and a typed one send nothing; the form says so.
- Brand search on: a code read with the sheet at rest is looked up once. A barcode coming into view 0, 120, 150 and
  250 ms before a tap outside: no lookup, camera off. The same with reduced motion and at 800 px wide.
- The camera stops when the scanner is dragged away, when the page is hidden, when it is hidden while leaving (closed at
  once, and it does not come back by itself), when the phone's camera question is answered after the sheet left, and
  when Add food is opened again before that answer. A short pull that springs back keeps the scanner and one camera.
- `?targets=1&then=program` goes on to `program.html?new=1`, a fixed address; `goal` is one of three words or ignored.

Share card and photos
- The summary opened, the share sheet opened and the picture made: nothing shared or saved. Dragged away: closed, nothing
  shared. Share tapped while the sheet leaves: nothing. Share tapped: one share, the picture and its title only.
- Settings, Export and import photos: lands on Progress, Body with focus on Photos; nothing exported. The export code is
  unchanged but for words. Settings opened: no backup made; Download backup: one file.

The back link
- 15 crafted addresses as the page before (`//evil.example`, `javascript:`, `https://` in the query, a tag, line breaks,
  a hostile `summary`): the link always stayed on the app's own address, and no script ran. Only `library.html` keeps its
  query, as a relative address; every other case is a fixed file name; `summary` is encoded. A referrer from another
  site or folder is not used (`app-navigation.js:214`, by reading).

Planning and tools (public once pushed)
- Added lines searched for names, home paths, keys, mail addresses, web addresses and pictures: none. No picture or
  binary file was added. `tools/fixtures/targets-before-u4.json` is made-up people (round numbers, several of each sex).
  The new tests make no request. `.nojekyll` is still there. `node tools/verify-project.cjs` passes.

## What could not be tested

- A real phone: a finger (the drags here were a mouse in headless Chrome), the camera light, the iPhone's swipe back, and
  the back link's older path for iPhones before iOS 26.2, which has only the referrer to go by.
- The real Open Food Facts and Anthropic services: never called. No real key, no real data, no paid request.
- A referrer from another site, and a private Pages repository that would share the address: by reading only.
- Exporting real photos: read, not run (the code is as released).
- The offline worker's own requests are not in a page's log; its change is the file list only.
- The builder's changes to `sheet-motion.js` now in hand: not this commit. C1 belongs with them.

Scratch: `/private/tmp/claude-501/s/186991934463/scratchpad/sec-ux-2/` (`a-sweep.cjs`, `b-food.cjs`, `c-more.cjs` and their
`.txt` output). The server on port 8431 was stopped. Other sessions' browsers were left alone.
