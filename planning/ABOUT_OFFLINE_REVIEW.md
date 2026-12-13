# Track D3 review 1: the offline worker and Download all guides

Reviewer 1 of 2. Focus: update safety, cache logic, storage limits, failure paths. No app file was edited.

This reviews the worktree as it stands after the builder's fix round from review 2 (compact card, Manage, Remove asks first; `shellVersion` 88f1f3109a). Every check below was run again on that state.

## Verdict

The update from `main` c262570 is safe for saved data, and the worker change is small and correct. The download has one fault to fix before merge (a partial download cannot be removed) and five that should be fixed. None puts saved workouts or food at risk.

## What I ran

- `node tools/verify-project.cjs`: PASS, `test-offline.cjs` included.
- The builder's `d3-sw-update.cjs` and `d3-offline-guides.cjs`, against my own server and my own `git archive` extract of c262570: both pass.
- Three checks of my own in headless Edge (`r1-update.cjs`, `r2-guides.cjs`, `r3-quota.cjs`, server `serve-review.cjs` on port 8317), in `C:\Users\alber\AppData\Local\Temp\claude\228ea1fcc1fcb7ea\cf83df4a-635d-45f0-87be-4ad925d334d8\scratchpad\review-d3a\`. Numbers marked "measured" come from them.
- Not run: the builder's `mutate-offline.cjs`. It rewrites app files, and the permission system refused it for a reviewer.
- Nothing was tested on an iPhone. The iPhone points rest on WebKit's published storage rules and say so.

## The update from c262570 (data safety rule 3): safe

Measured in `r1-update.cjs`: the old worker installed, three saved workouts, the nutrition database made, a visited profile, then the old logger open with one set logged and a second typed. The branch was published and the browser's update check ran with the logger still open.

- The new worker took over the open page without reloading it. The typed weight and reps stayed. `localStorage` was byte for byte the same after the swap.
- The update asked for 73 files: the shell only. No thumbnail, no food list, no barcode reader, no guide, no guide list. Updating makes no guides cache.
- Offline at once: the typed set logged in the open (old) page, Add exercise worked, the new logger resumed the same workout unchanged, and Home, Nutrition, Progress, Program, Library and About opened. About read "Version 88f1f3109a, built Dec 9, 2026."
- The nutrition database kept its name and version 1. A profile visited under the old app opened offline; one never opened said it needs a connection.
- My check prints one FAIL line: it expected only the draft keys to change and also saw `rest-timer` and `keep-asked`. Both are the app's normal writes. My check was too strict; it is not a finding.

## The worker's fetch path: correct for every request type

Read line by line, and confirmed in the browser where a browser can show it. The fix round changed only the version line in `service-worker.js`.

| Request | Path | Result |
| --- | --- | --- |
| Shell files, `about.*` and `library-offline.js` included | saved set first | unchanged; offline verified |
| Profile page (navigation) | network, 3 s, then the visit's copy, then the guides copy | verified offline |
| Full-size picture | visit's copy, then guides copy, then network | verified |
| Thumbnail | `thumbs-v1` only; `readSaved` never looks in guides for it (`service-worker.js:172`) | correct |
| Food list, barcode reader | their own branch, before anything else (`:205`) | untouched |
| Open Food Facts | another origin, left alone (`:200`) | never intercepted, never cached |
| `offline-guides.json` | not intercepted; asked of the network with `no-cache` | correct |
| The page's own guide downloads | `fetch()` is neither a navigation nor an image request, so not intercepted | measured: `profiles-v2` and `images-v2` gained no entry during a full download |

Also confirmed: every script, style and picture a profile names is in the shell or in its guide (0 missing across 211 pages). `activate` keeps `guides-v1` across a later app version (measured: 423 entries before and after). The cache holds 422 files and one record and is pruned to the list, so it cannot grow without bound.

## Must

**M1. A partial or outdated download cannot be removed.** `library-offline.js:200` hides Manage whenever the row shows a button, so Remove is reachable only when everything is saved. Measured after a Cancel at 88 of 211 and after an out-of-space stop at 77 of 211: the card's only control was Continue. Someone who stops part way and changes their mind keeps up to 23 MB with no way to delete it except clearing the site's data in the browser, which also deletes their workouts. It is worst in the out-of-space case (S2), where the card says "Free some space" and will not let go of its own 9 MB. This came in with the fix round's one-button row. Fix: show Manage whenever anything is saved and no download is running, beside Continue or Update. Add a step to `d3-offline-guides.cjs` that removes a partial download.

## Should

**S1. An interrupted update turns a complete download into a partial one, and the quiet refresh never runs again.** `writeRecord` defaults `complete` to false (`library-offline.js:223`), the write every 10 guides uses that default (`:396`), and the final write drops `complete` on any stop (`:409`). Measured with all 211 pages changed: the record read `complete: false` 12 guides in. After leaving for Home, the next Library visit showed "211 of 211 saved · 1.3 MB left" with Continue and asked for nothing. A quiet update takes several seconds on a phone and people open the library to tap an exercise, so this is the usual case. Fix: `writeRecord(cache, saved.complete)` at `:396` and `finished || saved.complete` at `:409`. Add a unit test and a browser step that leaves mid-update.

**S2. Running out of space leaves the app's storage full, and the next app update cannot install.** Measured with a real storage limit: the stop is clean (the message, the record and Continue are right). Afterwards a later app version could not save its files. Its shell cache stayed at 0 files, the old version kept running, and each page opened tried the 71-file download again. Once the guides cache was deleted, it installed. A 300 KB IndexedDB write and a `localStorage` write still worked in Edge, so I saw no data loss. Fix: when a run stops for space, delete the guides saved last until about 6 MB is free (two shells' worth) and say how many remain; make `roomFor` (`:130`) require the size plus that reserve instead of the size times 1.1. Note: the DevTools limit did not show in `navigator.storage.estimate()`, so "Try anyway" is proven only with the builder's stand-in.

**S3. On a weak signal the card stays on "Checking…".** `readList` (`:229`) has no time limit and `refresh` waits for it (`:260`). Measured with the list not answering: still "Checking…" after 8 seconds, with nothing saved and with all 211 saved, and no Manage button. That is the gym case the feature is for, and the card never says the guides are there. Fix: show the record's state first (the offline words), replace it when the list arrives, and give up on the list after about 4 seconds.

**S4. Nothing says that leaving the Library stops the download, and the screen-reader line says the opposite.** `:465` stops it on `pagehide`; this is a multi-page app, so any tab, any exercise card and "+" leave the page. Measured: 0 guide files asked for after going to Home; back on Library, "100 of 211 saved · 12 MB left". Locking the phone or switching apps stops it too. The visible sentence is gone since the fix round, but the status line still announces "You can keep using the app." (`:349`). Scenario: tap Download, start a workout, and in the gym most guides need a connection. Fix: while saving, show "Keep this page open until it finishes." under the row and announce the same. Ruling: keep the download in the page for this release.

**S5. The note in Manage does not tell an iPhone user the truth.** `library.html:58`: "Your browser may clear them if the phone runs low on space. Adding the app to your Home Screen helps keep them." It shows when storage is not persistent, which on an iPhone means a Safari tab. By WebKit's published rules (not tested on a phone), Safari can also delete a site's data after seven days of Safari use without a visit, and the Home Screen app has its own separate storage. Adding the app after downloading gives an app with no guides and none of the workouts logged in Safari. `about.html:39` gives the same advice about all data. Fix for the note: "Safari can clear saved guides when the phone is low on space or this site goes unused for a week. The Home Screen app keeps its own copy: open it from your Home Screen and download the guides there."

**S6. Two presses before the browser answers start two downloads, and Cancel stops only one.** `:317` checks `running`, but `running` is set at `:337`, after the awaits at `:322` and `:326`. Measured: two presses 150 ms apart started one download (the first had claimed the run), so an ordinary double tap in Edge is safe. Two presses in the same tick started two: 14 of 33 files were asked for twice, and after Cancel 30 more files were fetched in 3 seconds while the row counted on above a Continue button. The window is as long as `persist()` takes to answer, which on Firefox is as long as its permission prompt stays open. Fix: claim the run before the first await and clear it on each early return.

## Could

- **C1. A stop can leave a page without its picture.** The page is fetched before its picture (`:385`; list order from `tools/stamp-offline.cjs:74`). Measured after stops: 3 guides had the page and no picture, and open offline with a broken picture instead of the clear "needs a connection" page. Fetch pictures first, the page last.
- **C2. `readSaved` order (`service-worker.js:170`).** The visit's copy comes first, though it can be older than a guide refreshed yesterday. Neither order is always newer, and an older profile still works with a newer shell. Ruling: keep it. Note in `AGENTS.md` that a profile change an older page cannot survive needs a new `profiles` name and a new `guides` name together.
- **C3. Publishing a worker from before this branch deletes the guides.** Measured: after a rollback to c262570, `guides-v1` was gone, since the old `activate` deletes names it does not know. Nothing to fix; one line in `AGENTS.md`.
- **C4. `cache: 'no-cache'` (`library-offline.js:298`)** lets the browser's HTTP cache hold a second copy for a while. `no-store` avoids it and loses nothing.
- **C5. The automatic refresh acts as if the user had pressed.** It calls `persist()` (`:322`, a prompt on Firefox with no press) and announces progress on page load (`:349`). Skip both when `automatic`.
- **C6. Files in the cache but not in the record are never pruned** (`:77` reads the record only). At most the last few files of a killed run. Prune from the cache's own keys.
- **C7. No `.gitattributes`.** The list's hashes come from the working files. Every file is LF today (`core.autocrlf` false), so they match what GitHub Pages serves. A checkout with `autocrlf` on would stamp hashes that never match, and each Library visit would fetch the pages again. Add `* -text`.
- **C8. `AGENTS.md` (Offline and publishing) does not mention the guides cache, `offline-guides.json`, or that `stamp-offline.cjs` must run after a profile or picture changes.** The lead should add it at merge. The comments in `service-worker.js:32` and `library-offline.js:11` still describe the card as it was before the fix round.

## Rulings on the open decisions

- **Will D1's CSP edit to all 211 profiles force a 23 MB download?** No. Hashes are per file and the pictures do not change. Measured with one line added to every profile: 1,355,485 bytes, shown as "1.4 MB", fetched quietly. Nobody has saved guides before this release, so this merge costs users nothing. The lead must run `node tools/stamp-offline.cjs` after merging D1, or `test-offline.cjs` fails the gate.
- **Is the 5 MB quiet-refresh rule right?** Yes, keep it. All pages together are 1.35 MB, so any template change passes; 5 MB also covers about 35 repainted pictures. An iPhone gives no save-data signal, so the refresh also runs on mobile data; 5 MB is below the 6 MB of thumbnails the app already saves without asking. It works as designed only once S1 is fixed.
- **Stamp tool hash against served files.** Sound. The page records the hash of what it received, so a download that crosses a deploy ends as Continue and heals on the next run. It never marks a wrong file as current.
- **Naming the cache by format (`guides-v1`), never by app version.** Right.
- **The version message.** Right. The old worker gives no answer and About falls back to the cache name; during an update About says so and corrects itself on `controllerchange`.
- **Remove asks first, behind Manage (fix round).** Right, and it holds offline (measured). It needs M1 so that it is reachable in every state.
- **About's link `library.html#offline-guides`.** Does not disturb the library's filters (measured before the fix round: 211 shown, card at the top; the id is unchanged).

## Decisions worth the owner's attention

1. **Install first, then download.** On an iPhone the Home Screen app and Safari keep separate storage. Guides and workouts saved in a Safari tab are not in the installed app; a backup file is the way to move the workouts. The note and About should say so (S5). One check on the real phone is needed: download in the installed app, confirm storage is persistent there, and open a never-visited guide in airplane mode.
2. **The download stops when you leave the Library or lock the phone.** I ruled to keep that and say it on the card (S4). If you would rather tap Download and walk away, moving the work into the offline worker is a follow-up.
3. **Quiet updates use up to 5 MB of mobile data without asking**, because an iPhone does not tell a web app about Low Data Mode. Say if you want a lower limit.
4. **On a full phone, the guides should give way to the app.** With S2 the app keeps about 6 MB back so app updates still install, and saves fewer guides. Without it, a full phone can stay on an old app version until the guides go.
5. **Rolling back to a version from before this release deletes saved guides** (C3). Harmless to data; they download again.
