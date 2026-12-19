# Security pass, reviewer 1: data at rest and between versions

Reviewed: commit 371ba44, the released version (the live site answers with the same `shellVersion`, `f1e91fedd5`), in
worktree `security-pass`. Read only: no app file edited, nothing committed. Scope: what is stored on the device, backups
and restore, HTML injection, the Content Security Policy, the service worker, photos, and anything sensitive in the
public repo or on the published site. Data leaving the device is reviewer 2's (`SECURITY_PASS_REVIEW_2.md`).

Every test payload in this file is inside a code span on purpose: this file is published as a web page too (S1).

## Verdict

**No Must. The data on the phone is handled soundly; three Shoulds, none of them urgent enough to hold a release.**

- No way was found for typed, restored or model text to become HTML or script. Reproduced in headless Chrome: a backup
  with an HTML payload in every free-text field, restored through the real Restore button, then 15 pages opened. Nothing
  ran, nothing was planted, the policy blocked nothing because nothing tried; the text is shown as text.
- A backup never holds the AI key, the chat, the record of what was sent or an unfinished workout (reproduced).
- A restore cannot write outside its seven data keys, cannot overwrite the AI key or switch the AI coach on, and cannot
  pollute prototypes (reproduced).
- Photos live only in IndexedDB. They are never in the backup file, never in Cache Storage, and leave the phone only
  through the ZIP export you tap.
- Git history (90 commits, every branch) holds no real key, no `.env`, no email except GitHub's no-reply address, no
  photo and none of the owner's training or body data.

The three Shoulds: the notes published as live pages on the app's own address (S1, also reviewer 2's S1), a restore that
stores whatever a file holds at any size (S2), and the owner's surname in two public files (S3).

## Storage map

| Data | Where | In the backup file? |
|---|---|---|
| Finished workouts, program in use, saved programs, answers, unit, weigh-ins, deleted ids | `localStorage`, `workout-optimizer:workouts / program / programs / answers / weight-unit / bodyweight / deleted` (`workout-storage.js:2-22`) | Yes (`exportAll`, `workout-storage.js:441`) |
| Unfinished workout and typed, unsaved input | `localStorage` `:draft`, `:draft-entry` | No |
| Rules coach switch and log (newest 500) | `localStorage` `:coach`, `:coach-log` | No (the log has its own Download, `program-setup.js:305`) |
| AI Coach key | `localStorage` `:coach-ai-key`, plain text (`coach-ai.js:483`) | No |
| AI Coach chat (last 40), record of what was sent (30 records, 150,000 characters, key cut out at `coach-ai-client.js:132`), weekly overviews (8), cards (20), month meter, switches | `localStorage` `:coach-ai-chat / -log / -made / -cards / -meter`, `:coach-ai` | No |
| Backup bookkeeping, rest timer, welcome card, Progress view | `localStorage`, small | No |
| Food log, foods, meals, targets, measurements (body fat, tape, water, steps), settings, tombstones | IndexedDB `workout-optimizer-nutrition` (`nutrition-storage.js:21-36`) | Yes (`exportNutrition`, `nutrition-storage.js:375`) |
| Progress photos: thumbnail in `photos`, full image in `photoImages` | IndexedDB, same database | No. Own ZIP export only (`nutrition-photos.js:213-249`) |
| Search limiter count, one-reload flag, toasts seen | `sessionStorage` | No |
| The app's own files, thumbnails, guide pages and pictures, the barcode reader, the USDA food list | Cache Storage, names starting `workout-optimizer:/Workout-app/:` (`service-worker.js:11-41`) | n/a |

Nothing the user typed is in Cache Storage: the worker answers only same-origin GET requests (`service-worker.js:209`),
so Open Food Facts and Anthropic answers are never saved there.

## Findings

### Must

None.

### Should

**S1. The repository's notes are served as live pages on the app's own address, with no policy.** Reviewer 2 has this
as their S1 with the full list; I found it independently and agree with the fix. What I add from the storage side:

- Checked on the live site: `CLAUDE.html`, `AGENTS.html` and every `planning/*.md` come back as Jekyll pages (75 of 76;
  `README` is the one that does not). They carry no Content Security Policy and run on the same origin as the app, so a
  script on any of them can read `workout-optimizer:coach-ai-key`, every workout and the food database, and can also
  rewrite Cache Storage, the saved copy of the app that opens with no signal. That last one would outlive the page visit.
- I fetched all 75 rendered pages: none holds a script besides the theme's three, no event-handler attribute, no
  `javascript:` link. So nothing is wrong today.
- Failure: a later note quotes a payload such as `<img src=x onerror=...>` outside a code span and is pushed. It is then
  running script at `https://albert-0cs.github.io/Workout-app/planning/<name>.html`. This pass is exactly when such
  notes get written.
- Fix: an empty `.nojekyll` file at the root (no file in the repo starts with `_`, so the app is unchanged). Better:
  publish only the app's files. Also not needed on the phone's address: `planning/*.html`, `planning/mockups/`,
  `archive/`, `tools/` (5 HTML pages there have no policy; `planning/font-preview.html` loads Google Fonts).

**S2. Restore stores whatever a file holds, at any size and of any type.** The file's checks look at a few fields and
keep the whole object.

- Where: `workout-storage.js:676-677` (`restorable`: id, date, one readable set), `:720` and `:828` (the whole workout
  object is kept and written), `:723` (the program in use: any object passes, `restorableProgram` at `:680` is applied
  to the saved programs only, so its id and days are not checked), `:726` and `:762-771` (answers: unknown keys kept),
  `:264` and `:727` (`isId` is "a non-empty string", so a deleted id may be any length), `:714` (the only size check: the
  whole file under 25 MB, five times what `localStorage` holds). The food side checks its known fields well but copies
  the whole record too (`nutrition-data.js:2444`) and has no limit on how many.
- Reproduced in node against the real file (`restore-fill.cjs`): 200 real workouts use 218 KB. A file with one workout
  carrying one unread 4.8 MB field restores with "1 workout, 1 new". After it: 5.000 MB of 5 used, **saving today's
  workout is refused** (QuotaExceededError), and the next Download backup is 5 MB and carries the field along.
  Deleting that one workout frees the space, if you can tell which one it is.
- Worse case, also reproduced: a file whose only content is one 4 MB text in `deleted` is restored (4.00 MB used). No
  screen lists deleted ids, so nothing in the app can remove it, and `exportAll` (`:453`) writes it into every later
  backup: clearing the site's data and restoring your own backup brings it back.
- In Chrome, wrong types did no harm: a workout whose name is an object shows as `[object Object]`, a program whose
  days are not a list shows "Something in it can't be read", every page opened with no error (10 cases, 7 pages each).
- How it could happen: a file someone sends ("try my program"), or one edited by hand. Your own backups cannot do it.
  It costs no data and runs no code, which is why this is a Should and not a Must.
- Fix: copy field by field on restore. Known fields only, each with its type and a length (a name, a 500-character
  note as `updateWorkout` already cuts it at `:358`, the 140-character exercise note of `cleanNote` at `:314`, times
  that parse, sets through `readSet` with its known fields). Hold ids in `deleted` to the workout id pattern at `:676`.
  Put the program in use through `restorableProgram`. Refuse, in the confirm step, a file that would leave less than
  some room free (say 500 KB), and say how much it adds.

**S3. The owner's surname is in two public files.** `CLAUDE.md:9` and `AGENTS.md:117` give the Mac's home folder, whose
name is the owner's first name and surname, and `CLAUDE.md:9` adds the iCloud vault path. Both files are in the public
repository and on the published site. About 20 planning notes also name the old Windows user folder (first name only).
- Failure: the public address of a personal health app is tied to a full name by a search for that name.
- Fix: write `~/Projects/...` in both files. The old lines stay in git history unless it is rewritten; for a name
  alone I would not rewrite it, but it is the owner's call. Nothing else personal was found (see "Checked and sound").

### Could

**C1. The file is read whole before its size is checked.** `home-data.js:92-96` calls `file.text()`, and only then does
`readBackup` compare the length with 25 MB (`workout-storage.js:714`). Picking the photo ZIP or a video by mistake reads
all of it into memory. Fix: `if (file.size > 25 MB)` first, same message.

**C2. A file's deleted ids push out the phone's own.** `workout-storage.js:271` keeps the last 5,000 and `:852` puts
the file's after the phone's. A file with 5,000 ids makes the phone forget its own deletions, so an older backup could
bring those workouts back. Fix: keep the phone's own first when cutting.

**C3. Guide pages allow inline style attributes.** The 213 exercise pages add `style-src-attr 'unsafe-inline'`
(line 5 of each) for 3 to 7 `style="--area: ..."` attributes per page. It needs an HTML injection first, and none was
found. Tidy-up only: carry the values in `data-` attributes or classes. The other policy tidy-ups are reviewer 2's C2.

**C4. The saved set's fingerprint names the cache but is not checked against the files.** `service-worker.js:8, 154`:
install downloads the shell with `cache: 'reload'`, which skips the browser's cache, not GitHub's. A phone that updates
in the minute a push is spreading could save a mixed set under the new name and keep it until the next release.
`library-offline.js:362-383` already checks each guide against a hash; `tools/stamp-offline.cjs` could write the same
for the shell. A correctness risk more than a security one.

**C5. Saved guide pages keep the policy they were saved with.** Pages in `profiles-v2` and `guides-v1` are stored
whole, `<meta>` policy included. If this pass tightens the guide pages' policy, a saved copy shows the old one until it
is refreshed (a visit with a signal; for downloaded guides, the hash refresh on opening the Library). Nothing to fix,
just do not expect the change offline at once.

**C6. There is no "erase everything on this phone".** The key has Delete key, the chat and the sent list have Clear;
workouts, food and photos go only by clearing the site's data or deleting the Home Screen app. Worth a line on About
saying so, for the day the phone is handed on.

**C7. An imported photo no larger than 1280 px is kept byte for byte** (`nutrition-photos.js:109`), so metadata inside
a JPEG that did not come from this app would stay in it and be exported again. Photos taken or picked in the app are
redrawn on a canvas, which drops metadata (location, device). No change needed.

**C8. The backup file is plain text.** It holds body weight, measurements and the food log, wherever it is saved
(Files, iCloud Drive, mail). By design, and Home says to keep it safe; noted so it is a known choice.

## Checked and found sound

- **HTML sinks.** In the app's own code: `start-flow.js:61` and `app-navigation.js:114` (fixed text),
  `history.js:196, 331, 438, 443` (numbers through `Intl.NumberFormat`, reps that `readSet` made a Number, a
  `<select>` value, dates), `exercise-catalog.js:43` (`DOMParser` over the generated catalog, never inserted). All
  other screens build elements with `createElement` and `append`. No `eval`, `document.write`, `outerHTML` or
  `insertAdjacentHTML` anywhere.
- **Links.** Every link built from a stored id is guarded by the catalog (`workout.js:131, 1212`, `home.js:233`) or by
  the id patterns (`workout-storage.js:60, 676`), and values put into addresses go through `encodeURIComponent`.
  Address parameters are only compared or looked up; none deletes or discards anything.
- **Browser run, HTML payloads** (`browser-restore.cjs`, Chrome through `cdp.cjs`, port 8431). Payload
  `<img src=x onerror=window.__xss=1>` in: workout name and note, exercise notes, program and day names, food name,
  brand and serving label, meal name, entry names, answers, and (planted in storage, as if the model had answered) the
  coach's chat and sent list. Pages: Home, Progress (three views), summary, edit, Programs, Nutrition, its add sheet,
  AI Coach, an exercise guide, Library, About, a new workout. Result on all: `ran=null planted=0 cspBlocks=0`.
- **Policy.** All 222 root pages have one before any script (line 5; `workout.html` line 7): `script-src 'self'`, no
  inline script, no `unsafe-eval`, `object-src 'none'`, `base-uri 'self'`, `form-action 'self'`.
- **Restore, node** (`restore-attack.cjs`, `nutrition-attack.cjs`). Keys written by a full restore: the seven data keys
  only; a key seeded as the AI key is unchanged. `__proto__` in the file, in workouts, sets, answers and the food part:
  nothing polluted. A 26 MB file is refused; 200,000 nested lists are read without a crash. Food records: a
  5,000-character name and a 1e12 kcal entry are refused; settings a backup does not carry are ignored; a file's
  tombstone for a photo that is live here is not taken.
- **Photos.** ZIP import: sizes are checked before anything is read (`nutrition-photos.js:303, 318`), inflate stops at
  the stated size (`nutrition-zip.js:231-246`), names are held to a pattern, every image is decoded and its thumbnail
  redrawn. Blob addresses only; the worker never sees them.
- **Service worker.** Scope is the app's folder; only same-origin GETs; a reply is saved only at status 200 and not
  redirected (`service-worker.js:141, 221, 251, 259`); the address's query is dropped from the key, which is safe for static files; thumbnail
  and guide names are held to patterns (`:103`, `library-offline.js:43`) and guides to hashes; old shell caches are
  deleted on activate; registered with `updateViaCache: 'none'` (`app-navigation.js:71`).
- **Between versions.** Storage is shared by every version; the released code reads tolerantly (unknown keys ignored,
  bad records skipped and counted). Wrong-typed stored values did not break any page (browser run above).
- **Repository and history.** Patterns searched over `git log --all -p` (14 MB): Anthropic, OpenAI, GitHub, AWS,
  Google and Slack key shapes, private keys, `x-api-key`, `password`, `secret`, emails, phone numbers, user folders.
  Only made-up test keys (`sk-ant-fake-...`, `'sk-ant-api03-' + 'aB3_'.repeat(10)`). File types ever tracked: no
  `.jpg`, `.heic`, `.zip`, `.env`, `.key`. The two PNG mock-ups say "made-up data". `.gitignore` already lists `.env`
  and `*.key`. The workflow has `contents: read` and no secrets.
- **Other sites on the same origin.** `albert-0cs.github.io` has no site at its root and the account's only Pages
  site is this one, so nothing else shares the app's storage today. The key note and About already say it could.

## Could not test

- A real iPhone: Safari's actual `localStorage` limit and its message when full, the Home Screen app's own storage,
  whether an iCloud or Finder backup of the phone includes the site's data (reviewer 2's C5), the 7-day clearing.
- The storage-full case of S2 in a browser: it was run in node against the real `workout-storage.js` with a 5 MB
  stand-in store, not in Safari.
- A mixed set during a real deploy (C4): reasoned from the code and the response headers (`cache-control: max-age=600`).
- GitHub account settings (two-factor sign-in, who can push): a push to `main` is what reaches the phone.

## Scratch files

`/private/tmp/claude-501/s/186991934463/scratchpad/sec1/`: `restore-attack.cjs`, `restore-fill.cjs`,
`nutrition-attack.cjs` (node), `browser-restore.cjs`, `browser-types.cjs` and `browser-restore.out` (Chrome),
`rendered/` (the 75 published note pages), `history.patch` (the whole git history as text).
