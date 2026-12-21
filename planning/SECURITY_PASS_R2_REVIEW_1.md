# Security pass, Release 2 (Feel run 2), reviewer 1: data on the device (2026-12-22)

Reviewed: branch `feel2-merge` at `4fabfb8` (app code; `42583e4` on top of it changes notes only). The diff is
`git diff a3ac92c 4fabfb8`: G1 speed, G2 the copy of today's food numbers, G3 the moves, G4 the logger. The phone has
`ec47b60`. Read only: no app file edited, nothing committed by me; this file is the only thing I wrote in the worktree.
Data leaving the device is reviewer 2's (`SECURITY_PASS_R2_REVIEW_2.md`, not read by me). The step reviews
(`FEEL2_G*_REVIEW*.md`) were read so their findings are not repeated.

Every test payload in this file is inside a code span on purpose.

## Verdict

**No Must. One Should. Four Coulds. Status: done.**

- Nothing saved is lost, changed or wrongly restored by Release 2. With the one new device-only key set aside, the
  update check passes whole against the phone's `ec47b60` through the service worker: every saved byte the same after
  17 pages, the same reads, a workout finished on the new version, the phone's version reading it back, and backups
  restoring both ways.
- The Should is about the check, not the app: the update check in the full run **fails at its first step** on this
  code because it does not know the new key, so in that run nothing after that step was checked (S1).
- Release 2 adds one localStorage key (`workout-optimizer.food-shown`), one field on the typed-row entry (`ticked`,
  now also while W is on), and four sessionStorage keys. None is in a backup, none is restored, none reaches a saved
  workout. No new cache, no new IndexedDB store, no new outside address.
- The lead's question (yesterday's copy now stays until the next write): **confirmed, no security cost** on the merged
  app. Details below.

## The lead's question: yesterday's copy kept until the next write

G2's last fix (`6baca3d`, `food-glance.js:124-132`) no longer removes a whole copy of another day at the read; it stays
in localStorage, unshown, until Home or Nutrition next writes. Run on the merged app (`r2-sec.cjs`, headless Chrome),
with a copy of yesterday that passes the copy's own check and carries `9,999` and
`<img src=x onerror=window.__xss=1>SECRETX` in every text field, plus a room of 150.9 px at width 375:

| Case | Result |
|---|---|
| 10 pages with no `food-glance.js` (Progress three views, Program, Library, Settings, About, AI Coach, a summary, a profile) | The key stays byte for byte; nothing of it is ever in the page |
| Download backup with it in storage | The file has no key, no `9,999`, no payload, no `hold`. The size line does not count it (4,427 with and without) |
| `ec47b60` Home, Nutrition, a summary (`/old/`) | Ignored, kept, not in its backup, no error |
| Home first on the new day | Never in the page (watched from before the page's scripts), no script ran. After the read the key is today's, with none of yesterday's numbers or texts; only `{"height":150.9,"width":375}` carried over |
| Nutrition first on the new day | Never shown; its own write replaces the copy whole, `hold` measured again (null) |
| The unit changed overnight | Removed whole, room and all |
| The food database cannot be opened (Home, Nutrition) | Removed; Home shows dashes, Nutrition its message |
| A backup file chosen, not confirmed | Still there |
| The restore confirmed | Removed |
| A full browser, the logger saving a workout | The copy goes first; the draft and the set are saved; both coach logs untouched |

So what the change costs is this: one day's totals, water and steps, as worded on the screen, can sit in localStorage
longer than before when the person opens neither Home nor Nutrition (before: until the first read of the new day;
both: until one of the two screens is opened). IndexedDB holds the same day in full beside it. It is never painted,
never backed up, never sent, and every way of removing it still works. `tools/test-food-glance.cjs` (13) and the
builder's `g2-food-at-once.cjs` (111 checks, run by me on the merged app on port 8551) pass.

One wording note, no finding: `food-glance.js:10` and `AGENTS.md` say "kept only until Home's first write of the new
day". Nutrition's write replaces it too, and with neither screen opened it stays.

## Findings

### Must

None.

### Should

**S1. The check that saved data survives the phone's update fails on the merged app, at its first step, so the full
run has not checked the update for Release 2.**

- Where: `phone-update.cjs:18` and `:31` in the checks copy (`browser-checks-feel2-merge2`): its `deviceOnly` list
  names three keys; every other localStorage key must be byte-identical after each page. The new Home writes
  `workout-optimizer.food-shown` after its first read (`home-nutrition.js:302`).
- Seen: the full run now going, `r2-full/d`, `e` and `f` (root, under `/Workout-app/`, and from `c50f1a1`): all three
  `FAIL phone-update.cjs`, "saved data changed by opening index.html". The diff printed is one added line, that key,
  and nothing else.
- Failure: no saved byte moved, but the check stops there. In that run nothing checked the new version writing over
  the phone's data, the phone going back to `ec47b60`, or a backup from one version restoring on the other. The
  skill's gate ("full checks, including saved data surviving the update") is red, and a real change to saved data in
  a later fix round would hide behind the same failure.
- What I ran: a copy of the check with the key added to `deviceOnly` (`phone-update-r2.cjs`), `ec47b60` as the phone,
  port 8551: **all 10 steps pass**, the same lines as Release 1's run.
- Fix: add `'workout-optimizer.food-shown'` to `deviceOnly` in `phone-update.cjs` (the checks' main copy too), and run
  lanes d, e and f again before the final review. One line; no app file changes.

### Could

**C1. A full browser does not make room for the typed row and its tick.** `workout-storage.js:221` writes the
typed-row entry with a plain `setItem`; `withRoom` (`:1012`) is only around the draft, the finished workout and the
programs. Reproduced: localStorage full, a set typed and ticked, the RIR menu closed with no pick: the entry is not
saved (`draft-entry` null), the box asks, and the page asks before leaving. A reload by iOS at that moment loses the
row and its tick, which is the case Release 1's S1 was fixed for. Release 2 makes it a little likelier to matter (the
tick is now kept under W as well) and a little easier to fix (the 1.1 KB copy is there to give up). Fix: the same
`withRoom` around that `setItem`. It joins the standing item "saves that do not make room on a full phone".

**C2. The moves' sessionStorage keys do not carry the app's name.** `app-navigation.js:166-167, 236, 319, 369`:
`feel-from`, `feel-timing`, `feel-timing-log`. Every other key of the app starts `workout-optimizer`. On an address
shared with other sites, a page of another site opened in the same tab reads and writes the same names. What the note
holds: the page left with its query (a workout's id in `?summary=`, a program's id), a tap's time, four switches;
removed at the next page. What a wrong one can do (run below): a different move, or none. Fix: the prefix (sessionStorage
is not counted as saved data by `first-run.js`). Four checks name the keys (`f4-moves`, `g1-timing`, `g1-trace`,
`g3-moves`), so it is for the later list.

**C3. The timing readout trusts the shape of its own log.** `app-navigation.js:384-389`: a `feel-timing-log` that is
not a list, or has an entry that is not an object, throws on every page while the readout is on ("log.filter is not a
function", reproduced with a number, an object, a string, and a list holding `null`). It is never on at
`*.github.io`, so only the Mac's preview and the Wi-Fi trial address can see it; the box is written with
`textContent`, and the HTML payload in a log made nothing. Also `?timing=1` on the live host still writes
`feel-timing` (`:166` runs before the host is asked); it is never read there. Fix: `Array.isArray` and an object test
before the filter; write the switch only when not on the live host.

**C4. The Wi-Fi preview would hand out a key file.** `tools/serve.cjs:20-27` refuses dot files, `planning/`,
`tools/`, `archive/` and `.md`, and serves anything else in the folder. `.gitignore` names `*.key` ("a coach key must
never be committed") and `*.log` as local files; `fileFor('/coach.key')`, `/debug.log`, `/x.env` and
`/Workout%20App%20Reference/workout.js` all answer with the file (probed in Node). No such file is there today.
Failure: with `HOST=0.0.0.0`, a key saved in the folder is readable by any device on the same Wi-Fi. Fix: serve only
the endings in the server's own `types` list, or refuse `.key`, `.log` and `.env`.

**Still open from the earlier passes, unchanged code:** no "erase everything on this phone", the backup read whole
before its size is checked, and the rest of this morning's C list.

## What is stored where: new in Release 2

| What | Store | Written | Read | In a backup | On a restore | Removed |
|---|---|---|---|---|---|---|
| `workout-optimizer.food-shown`: today's totals, water, steps as worded, two layout numbers | localStorage | Home and Nutrition after a whole read of today (`home-nutrition.js:302`, `nutrition.js:932`), Not now (`setHold`) | The first frame of Home and Nutrition, only for today in this unit, only if `check` passes | No (run) | Removed at the confirm (`home-data.js:147`) | Another unit, a bad shape, a failed read, a restore, the food database made from nothing (`nutrition-storage.js:25`), first on a full browser (`workout-storage.js:1002`) |
| `ticked: true` on the typed row, now also with `warmup: true` | localStorage `workout-optimizer:draft-entry`, tied to one draft id and revision | `workout.js:933-935` | `:1115-1118` | No | No | When the row is logged, the workout finished or discarded; ignored for any other revision |
| `workout-optimizer:food-glance-reload` | sessionStorage | A page with no `food-glance.js` | The same | No | n/a | With the tab |
| `feel-from` | sessionStorage | The page left (`app-navigation.js:236`) | The page arriving, then removed (`:319-320`) | No | n/a | At the next page; with the tab |
| `feel-timing`, `feel-timing-log` | sessionStorage | `?timing=1` or `0`; the readout | The readout, never at `*.github.io` | No | n/a | `?timing=0` clears the log; with the tab |

Keys seen on the merged app over the whole run: thirteen localStorage keys the phone's version also writes, plus `food-shown`;
sessionStorage `feel-timing` only (from my `?timing=0`). The offline list gained `food-glance.js`
(`service-worker.js:71`) and a new stamp; verify's offline test passes. `index.html` and `nutrition.html` gained one
script tag each and keep their policy; the policy test passes on 223 pages.

## Checked and found sound

Scratch: `/private/tmp/claude-501/s/965652555607/scratchpad/sec2-1/` (`r2-sec.cjs`, `r2-notes.cjs`, `r2-tabs.cjs`,
`phone-update-r2.cjs`, each with its `.out`; `g2-merged.out`, `verify.out`). One headless Chrome at a time through the
checks' `cdp.cjs`, the merged app at `/` and `ec47b60` at `/old/` on port 8551. The server is stopped.

- **The update from `ec47b60`** (`phone-update-r2.cjs`): see S1. Through the real service worker, data in every
  store, a draft and a program made by the phone's own pages.
- **A full browser** (`r2-sec.cjs` part 2). localStorage filled to the last character by another key (5,236,856
  characters). A workout started and a set logged: saved; the copy was the first thing given up, the AI coach's
  record (645) and the rules coach's log (3,021) untouched. Home and Nutrition: numbers from the read, no copy
  written, no half copy left, nothing painted early on the next page, no error. sessionStorage filled (5,242,871):
  five page changes, no note written, no error.
- **The tick kept on a draft row** (part 3). Tick, Escape, W on: the entry holds `ticked` and `warmup`. `ec47b60`
  opens that draft with no error and logs nothing; back on the new version the draft is byte for byte as it was.
  Finished: saved set fields `weight,unit,reps,rir`; "ticked" in no key and not in a backup.
- **Two tabs** (`r2-tabs.cjs`; the other tab is a same-origin frame writing through its own localStorage). A tick
  resting under W in tab A, then tab B logs a set: tab A says "This workout changed in another tab", and its W off,
  RIR pick, tick, Finish exercise and Finish workout change nothing; tab B's draft is byte for byte as saved. After a
  reload both sets are there and the old tick is not carried onto the new revision. The food copy rewritten by tab B
  (other numbers, junk, removed) while Nutrition is open in tab A: tab A's screen takes none of it; a copy left with
  wrong numbers for today is corrected by Home's read and written back. Every `storage` listener in the app filters
  by key; none takes the new key. The page's policy refused `eval` in the frame.
- **A crafted note of the moves** (`r2-notes.cjs`). `feel-from` as a string, a number, a list, `true`, broken JSON,
  a fresh note with the HTML payload as the page, objects in every field, a profile on the logger, the Library with
  a picture, the browser's own move, and 300,000 characters; each on five pages reached by a real page change. Every
  time: the note read and removed, no error, no script, no element from the payload, nothing left marked on the page
  after the move, saved workouts untouched. The worst outcome is the wrong move or none.
- **Injection.** No added line writes HTML: the zoom's still copy is `cloneNode` (`program-setup.js:251-257`), the
  readout and both food screens use `textContent` and attributes, the held tap's selector is built with `CSS.escape`
  (`nutrition.js:168`), the picture is found by comparing `href`, not by a selector (`app-navigation.js:282`).
- **The repo.** No home path, name, email or key shape in any added line, in the notes of `42583e4`, or in the
  planning files not yet committed; no `.key` or `.env` file in the folder.
- `node tools/verify-project.cjs` on this code: exit 0, 36 PASS lines (food numbers at once 13, backup 44, app shell
  with the policy on 223 pages, the local server 4, offline).

## Could not test

- A real iPhone or any WebKit: how long sessionStorage lives in the installed app, Safari's smaller storage limits
  and its own clearing, the copy after iOS reloads the app, the moves' note under the edge swipe.
- The real update on the phone (here the two versions were switched on one address, as the check does).
- Two real tabs (a frame stood in: the same localStorage and storage events, but it shares sessionStorage).
- C4 over a network: the file rule was probed in Node, the server was not opened to the Wi-Fi.
- The full browser checks beyond `phone-update` and `g2-food-at-once`: running on ports 8461 to 8470 during this
  review, not run by me. That run also shows `n-a11y` and `s-a11y` failing, which I did not look into.
