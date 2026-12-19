# Security pass: fixes (2026-12-18)

Fix round for the Shoulds in `SECURITY_PASS_REVIEW_1.md` (R1) and `SECURITY_PASS_REVIEW_2.md` (R2), on branch
`security-pass` from 371ba44. Line numbers are after the change.

## 1. Notes served as pages (R1 S1 = R2 S1)

- `.nojekyll` (empty) at the root: Pages no longer runs Jekyll, so `*.md` is served as plain text with no theme script
  and no raw HTML passed through.
- Checked nothing served depends on Jekyll: no file or folder starts with `_`, no `.html` holds front matter or Liquid
  (`{{`, `{%`).
- `tools/verify-project.cjs:104-106`: fails when `.nojekyll` is missing.
- Not done (owner's call, as the reviewers say): publishing only the app's files through an Actions job.

## 2. Restore takes anything (R1 S2)

`workout-storage.js`:
- `:674-736` new: `plainId`, `restorableProgram` also refuses a program over 200 KB; `copyWorkout` copies a workout
  field by field (`workoutFields`, `exerciseFields`, `setFields`): only the fields the logger and the editor save, each
  held to a type and length (name 200, note 500, exercise note 140, ids 200, times 40, set values a number, boolean,
  null or text of 40 at most, so an old text weight still restores). At most 100 exercises, 200 sets each, 30 tags.
  Key order is kept, so a workout copied unchanged is byte for byte the one here, and the answers check still matches.
  `copyAnswers` keeps the four kinds of answer, plain ids only. **One departure from "ignore unknown fields", for the
  lead to rule on:** up to 20 other answer keys of 4 KB at most each are kept, because `phone-update.cjs` checks that
  a later version's own answer (`later: 'kept'`) survives a backup round trip; it failed with them dropped. Larger
  ones are left out (test below). `BROWSER_ROOM` 5 MB, `KEEP_FREE` 500 KB, `roomLeft`.
- `readBackup`: workouts through `copyWorkout`; the program in use through `restorableProgram(withId(...))` (one with
  no id, as older versions made, is still kept as it was); at most 100 saved programs; deleted ids must be plain ids;
  answers through `copyAnswers`. Then what the restore would add (new workouts, weigh-ins, deleted ids, programs) is
  counted, and a file that adds something and would leave under 500 KB is refused at the confirm step: "This file would
  leave too little room on this phone to save a workout. It adds N KB, and N KB is free. Nothing was restored."
- `restoreBackup`: deleted ids from the file must be plain ids; just before writing, the exact growth of what is
  written is checked against the same room, and `Error('no-room')` is thrown with nothing written.
- `home-data.js:176-181`: the `no-room` message.
- `nutrition-data.js` `readNutrition`: a food record over 64 KB, or past 200,000 in one part, is left out and counted
  (records were already checked field by field, but copied whole).

Tests (`tools/test-backup.cjs`, 37 to 43; one is the answers' limits): every field the logger saves comes back byte for byte and unknown fields at
any level are dropped; reviewer payload 1 (one workout with a 4.8 MB unread field: restored without it, under 2 KB used,
not in the next backup; a 4 MB name is cut to 200); reviewer payload 2 (a 4 MB deleted entry: refused as "nothing to
restore", phone unchanged; beside a real id only the real one is kept); a file that would leave too little room is
refused with the phone unchanged, your own backup again is never refused, and the second check at Restore throws
`no-room` with nothing written; the program in use is checked. `tools/test-nutrition.cjs`: a 100 KB entry is skipped.
One-off (`scratchpad/secfix/old-backups.cjs`): backups made by c50f1a1, c262570 and this version from 300 workouts with
every field, programs, answers, deleted ids and weigh-ins restore whole, byte for byte, and a second restore changes nothing.

## 3. Surname in paths (R1 S3)

- `CLAUDE.md:9`, `AGENTS.md:117`: home paths written as `~/...`. `git grep` finds no other tracked copy. History unchanged.

## 4. Consent list (R2 S2)

- `coach-ai-page.js:78`, `about.html:41`: "What is sent" now names each set's weight, the names you gave your program,
  its days and your workouts (word for word, keep anything private out of them), your calorie and protein targets, and
  that Anthropic's server sees the phone's internet address and the app's web address. Nothing sent was reduced.
  "Never sent" (photos, notes, food names, body measurements) is unchanged and still true.

## 5. Brand search off covers scans (R2 S3)

- `nutrition.js` `openScan`: `beforeLookup` returns false when brand search is off (no notice, no lookup), `lookup`
  answers `{ status: 'off' }` as a second guard, and `onlineOff()` tells the scanner. The menu toast now says the food
  search and barcode scans send nothing.
- `nutrition-scan.js`: with `onlineOff()`, the scan and typed views show "Online lookup is off, so only your own foods
  are checked. A new food opens a form to type it in. Brand search in the menu turns it back on." Your own foods are
  still found by barcode; an unknown code opens the new food form with the code.
- `nutrition-barcode.js` `outcomeNote`: an `off` note for that form. Test: `tools/test-barcode.cjs:297`.

## 6. Links or key requests in model answers (R2 S4)

- `coach-ai.js` `cleanWords`: a sentence with a web address (`http`, `www.`, `word.tld/`, a common TLD) or one that
  asks for or speaks of the key, an API key, `sk-ant`, a password or credentials is dropped and counted in `removed`,
  as the number check does, so the page's "A line was left out" note shows (its words now name a web address or your
  key too). A chat answer left empty says so.
- `coach-ai-data.js:51` `nameOf`: a name made from an unknown exercise id is cut to 40 characters.
- Tests (`tools/test-coach-ai.cjs`, 42 to 43): 14 plain coaching lines pass untouched ("Keep...", "Link up...", "The key
  is consistency.", "Your key lifts...", "Monkey bars..."), 15 link or key lines are dropped, the reviewer's answer keeps
  only its coaching sentences, and a chat answer with nothing left says why.

## 7. Key field (R2 S5)

- `coach-ai-page.js` `keyForm`: `type="text"` with `autocomplete="off"`, `autocapitalize="off"`, `autocorrect="off"`,
  `spellcheck="false"` and the password-manager ignore marks; masked by `.coach-key-input { -webkit-text-security: disc }`
  in `coach-ai.css`, with a Show / Hide button (`aria-pressed`). The field is still emptied as soon as the key is
  saved, so the key is never in the page after saving.
- Browser check `e-ai-coach.cjs` (outside the repo) now expects type `text`, the disc mask and `autocomplete` off.

## Checks

- `node tools/verify-project.cjs`: PASS (backup 43, AI coach 43, barcodes 23, nutrition 89; every suite passes).
  `node tools/stamp-offline.cjs` run after the last app change.
- Browser checks (`Workout-app.tools/browser-checks`, ports 8411 to 8413, fake coach service only, no real key):
  `e-ai-coach` 33 of 33; `s-barcode`; `phone-update` and `d3-sw-update` from c50f1a1 under `/Workout-app/`;
  `s-backup`, `s-data-safety`, and `s-nutrition` (805 s, all its sub-checks) with `OLD_ROOT` = the c50f1a1 extract.
  `s-nutrition` failed twice before that on "About controls are 44 px" (`Done 62x44`, a sub-pixel height on the
  targets' About sheet, which nothing here touches; it passed at the same step in two other runs), and once on `/old/`
  missing (the server needs `OLD_ROOT`). Worth a look as a flaky check, not a fix of this round.
- A scenario of its own (`scratchpad/secfix/secfix-shots.cjs`), at 375 and 320: with the notice agreed and brand search
  off, Scan shows no notice and the off line, Type the number shows it too, an unknown code typed or scanned opens the
  new food form with the off note, and no request leaves the app; the key field is `type=text`, masked with `disc`,
  `autocomplete` off, no password field on the page, Show unmasks (`aria-pressed`), controls 44 px, no sideways scroll.
  Screenshots: `key-field-masked-*`, `key-field-shown-*`, `barcode-off-scan-*`, `barcode-off-typed-*`,
  `barcode-off-new-food-*` (375, 320) in `/private/tmp/claude-501/s/186991934463/scratchpad/secfix/`.

## Fix check (2026-12-18, replacement reviewer; checks the fixes only)

Worktree `security-pass`, HEAD 371ba44 plus the uncommitted diff. No app file edited. Scratch:
`/private/tmp/claude-501/s/186991934463/scratchpad/secfixcheck/` (the stopped reviewer's scripts, checked before use: its
`head-*.js` and `hist/ws-*.js`, `hist/program-*.js` copies are byte for byte `git show <commit>:<file>` for all 12 commits that
touched `workout-storage.js`) and `.../scratchpad/fixcheck2/` (mine).

### Restore (R1 S2), saved-data code first

(a) **Every real backup restores byte for byte.** `diff-restore.cjs`: 96 files made by the real `finish`, `updateWorkout`,
`deleteWorkout`, `saveBodyweight` and `exportAll` of all 12 git versions of `workout-storage.js` plus the c50f1a1, c262570 and
2dcf8ed snapshots and this worktree (40 to 260 workouts each, old text weights, no-unit sets, edited and deleted workouts, a
program with and without an id, saved programs, answers, weigh-ins), restored by the released code and by the fix onto a fresh
phone, the same phone and a half phone, with and without the program: every storage key is identical between the two, the
confirm summary and Restore's report are identical, workouts on a fresh phone equal the file byte for byte, and a second
restore changes nothing the released code doesn't change too. PASS.
The field list in `workoutFields` / `exerciseFields` / `setFields` (`workout-storage.js:710-721`) matches every field any
version writes: the logger's `completed` object and exercise map (`workout.js:2531-2568`, the same shape at 301bebd, e36f9f9,
99ed657, 1cfa81d, 87a9bbe, b7e1d92, 4755ad8 and in the old vault copy), `finishedAt`/`startedAt`, and `editedAt` from
`updateWorkout` (same line in all 15 versions and snapshots). Limits sit far above what the app makes: names are cut at 80
(`workout.html:207`, `workout.js:987`), program names 40 and day names 30 (`program-setup.js:413, 427, 806`), notes 500 and
140, 21 muscle tags exist (cap 30), ids are UUIDs or `time36-random`, program ids `p<time36>` or none.

(b) **A refused restore changes nothing.** `hostile-room.cjs`: six refusals at the confirm step, `no-room` at Restore with and
without the program, and a real quota error half way through the writes: storage byte for byte unchanged each time.
`readBackup` writes nothing; `restoreBackup` throws at `:934` before `writeTogether`; `home-data.js:143-176` restores the
workout part first, so a `no-room` never reaches the food part. Twelve hostile files (prototype keys, 5,000 sets, 3,000
exercises, 10,000 tags, 300 KB fields, 500 answer keys, 400 programs) restore without throwing and store under 106 KB.

(c) **The 500 KB room check.** Cannot strand the owner in any near-term case: your own backup on the same phone adds 0 and
is never refused (checked at 4.8 MB used); a healthy phone (1.3 MB with full coach logs) merges 600 workouts from another.
It does refuse at the edge: a fresh phone takes at most about 3,570 ordinary workouts (4.5 MB, 13 years at five a week),
and a phone already past 4.5 MB produces a backup that no other phone will take, where the released code took it. See
Could C1 below.

(d) **Food records over 64 KB or past 200,000.** The largest record the app can make is a 100-item meal
(`nutrition-data.js:21`) with 120-character names (`:15`): 56,000 characters, 57,200 with serving labels, under the 65,536
cap (`:2430, :2447`). Only names full of `"` or `\` (escaped in JSON) pass the cap: 80,120 characters with 120 quotes in every
name. An ordinary food part of 20,000 entries reads identically in the released and fixed code. 200,000 records in one part
is 27 years at 20 entries a day. Nothing real is dropped.

(e) **No field silently dropped** for any field a current or older version writes (see (a)). A later version's workout
field is dropped on restore by design. See Should F1 below.

### The other fixes

- **Notes as pages (R1 S1 = R2 S1): closed** for the failure named (a quoted tag in a note running on the app's address):
  `.nojekyll` is in place and `tools/verify-project.cjs:104-106` fails without it. No tracked file starts with `_`, no
  `.html` holds Liquid, and turning Jekyll off only adds files (dotfiles `.gitattributes`, `.github/`, `.gitignore`,
  already public in the repo). **`.nojekyll` is untracked: it must be in the commit** (CI's verify would fail without it).
  The static HTML in `planning/`, `archive/`, `tools/` is still served with no policy; publishing only the app stays the
  owner's call, as both reviewers said.
- **Surname (R1 S3): closed** in the files to be committed: `git grep -i` over tracked files and a grep of the untracked
  ones find no surname. History unchanged (owner's call).
- **Consent list (R2 S2): closed.** `coach-ai-page.js:78` and `about.html:41` now name each set's weight, the typed names,
  the calorie and protein targets (`coach-ai-data.js:68, 289` send only those two) and the internet and web address. No
  other copy of the list exists.
- **Brand search off covers scans (R2 S3): closed.** `nutrition.js:1401-1404` reads the setting fresh at each Scan tap and
  returns false before the notice; `:1421` refuses a lookup a second time; `nutrition-scan.js:234` then has no lookup at
  all. In Chrome on this worktree (port 8421, every request outside the app held and counted): with brand search on, a
  typed unknown code makes one Open Food Facts request (the control); off, a typed code, a camera scan after a reload and a
  food search with Enter make none, and the new food form shows the off note.
- **Key field (R2 S5): closed.** `type="text"`, `autocomplete="off"`, masked with `disc` (`coach-ai.css:37`), no password
  field on the page. In Chrome: the key is in no input, attribute or text of the page at once after Save
  (`coach-ai-page.js:112`) and after the check, nor after Replace, a typed Replace then Cancel, Home and Back, or a reload
  with a typed but unsaved key; it is in storage only. Not testable here: whether VoiceOver reads a masked text field's
  characters aloud while the key is typed.
- **Links or key requests in answers (R2 S4): half open, and the change adds a bug.** See Should F2.

### Findings of this check

**Must:** none.

**Should**

- **F1. The restore's field list is a second copy of the logger's, with nothing tying them.** `workoutFields`,
  `exerciseFields`, `setFields` (`workout-storage.js:709-721`) must change whenever `finishWorkout` (`workout.js:2531-2568`)
  or `updateWorkout` saves a new field, but neither place says so, `AGENTS.md`'s backup section doesn't mention it, and the
  new test (`tools/test-backup.cjs`, "every field the logger saves") hard-codes today's list. The next field added to a
  workout would be dropped by every restore, silently, with every test passing. Fix: a comment at both save sites and in
  `AGENTS.md`, and a test that reads the field names from `workout.js`'s finish map and `completed` object and fails when
  one is missing from the restore's list.
- **F2. The key rule in `cleanWords` drops ordinary coaching and misses key requests** (`coach-ai.js:349`). It drops any
  "the / a / your / this ... key" not followed by a short allow-list: 12 of 30 natural coaching lines I wrote ("Consistency
  has been..." passes, but "Showing up on a busy week is the key.", "The key question for next week is...", "Hitting every
  planned session was the key win.", "Your key compound movements all went up.") and 30 of 96 in the stopped reviewer's
  list. Effects: a welcome holding one such line is thrown away as `bad-answer` (`:404`; a paid request, nothing shown); a
  chat answer of two such lines becomes "That answer named a number the app has not checked, a web address or your key"
  (`:423`), which reads as if the coach asked for the key. Meanwhile the allow-list's `to` and `here` let "Send your key to
  this address." and "Paste the key here to renew." through. A narrower rule, key words only beside a handing-over verb or
  an expiry word, drops 1 contrived line of the 126 and catches all 10 key requests tried
  (`scratchpad/fixcheck2/alt-regex.cjs`):
  `/\bapi[\s_-]*keys?\b|\bsk-ant|\bpass(?:word|code|phrase)s?\b|\b(?:api|access|auth)[\s_-]*tokens?\b|\bcredentials?\b|\b(?:paste|enter|re-?enter|type|send|share|e-?mail|submit|copy|renew|reset|verify|confirm|update)\b[^.!?]{0,30}\bkeys?\b|\bkeys?\b[^.!?]{0,25}\b(?:expired?|invalid|revoked|renew(?:ed|al)?|reset)\b/i`.
  The web-address rule (`:348`) is fine on real prose; it only catches a missing space after a full stop before a TLD-like
  word ("Well done.Top marks").

**Could**

- **C1. The room check's edge.** It counts the coach logs (`coach-log`, up to 500 records; `coach-ai-log`, up to 150 KB) as
  used, though `withRoom` drops them for a workout, and its "adds" counts workouts the phone deleted, which Restore skips.
  The real limit is a guess (Chrome may allow more than 5 MB). A refusal also blocks the food part, which goes to IndexedDB.
  The result: a phone past about 4.5 MB makes backups no other phone takes (the released code took them), roughly 3,200 to
  3,570 ordinary workouts, over 12 years at five a week. Cheap remedies: leave the coach logs out of `used`, or on a phone
  with no workouts refuse only what can't fit at all.
- **C2. Unknown answer keys add up per restore, not per phone.** Ten files of 20 keys of 4 KB leave 800 KB that no screen
  shows and every later backup carries (`scratchpad/fixcheck2/accumulate.cjs`). Bounded by the room check, and the logger
  drops them at the next answered question (`workout.js:384` writes `readAnswers()`, the four kinds only), so this is
  within the lead's ruling; noted only.
- **C3. Programs from a file are still copied whole** (up to 100 of 200 KB each), bounded by the room check, and visible and
  deletable under Programs.
- **C4. The 64 KB food cap has about 8 KB of headroom** over the largest meal (56,000 to 57,200 characters). If
  `mealItems` or `nameLength` grow, the cap must too; a test pinning the largest meal under the cap would catch it.

### Verdict

Ready to commit once F2 is fixed (it is the fix's own regression, in a paid feature) and `.nojekyll` and the three planning
files are added. F1 can be the comment and test now or a tracked follow-up; the lead's call. The restore changes are sound:
every real backup restores byte for byte, a refused restore changes nothing, and nothing real is dropped.
`node tools/verify-project.cjs`: PASS (27 suites), no app file edited, server on 8421 stopped.

## Fix round 2 (after the fix check): F1 and F2

**F2, the key rule** (`coach-ai.js:345-359`). Replaced by the fix check's narrower rule: `api key`, `sk-ant` and anything
shaped like a key (`sk-` and 12 or more characters), password / passcode / passphrase, api / access / auth / bearer token,
credentials (not "credentials as a lifter"), a handing-over verb (paste, enter, re-enter, type, send, share, email,
submit, copy, renew, reset, verify, confirm, update) within 30 characters before "key" or "token", or "key" within 25
characters before an expiry word (expired, invalid, revoked, renewed, reset, leaked, stolen). "Key" as an adjective or a
noun in coaching passes. The web-address rule is unchanged.
- `cleanWords` also returns `links`, the sentences dropped for a link or the key. A welcome (`:404`) is no longer thrown
  away when only such sentences went: the rest is shown. One with an unchecked number or a health matter still goes whole,
  as before. A chat answer keeps its other sentences; with nothing left it says "That answer held a web address or asked
  for your key, which the coach never needs, so it isn't shown." The number message is back to naming numbers only.
- Tests (`tools/test-coach-ai.cjs`, the link and key test): the fix check's 30 natural coaching lines and 14 more pass
  untouched; its 10 key requests and 13 more are dropped; a welcome keeps its line around a dropped request and still
  fails on an unchecked number; chat keeps the other sentence, and both empty-answer messages. Of the first reviewer's 96
  ordinary lines, 5 contrived ones are dropped (four with no space after a full stop before a TLD-like word, one
  "password-free mindset").

**F1, the restore's field list.** `workout-storage.js` exposes `restoreFields` (the keys of `workoutFields`,
`exerciseFields`, `setFields`), with a KEEP IN STEP comment naming every writer. Comments at the save sites: the finish's
exercise map and `completed` (`workout.js`), `readTypedSet` (`logger-extras.js`) and `updateWorkout`. `AGENTS.md`, under
Your data, says a new saved field must join the lists. New test in `tools/test-backup.cjs` (43 to 44) reads the fields the
writers save from the source (`completed` and its later `completed.x =`, the exercise map, `readTypedSet`'s set,
`updateWorkout`'s `updated`, `editedSets`' `clean`) and fails naming the missing field. Checked by mutation: a `mood`
field added to `completed`, and a `tempo` field added to a set, each failed the test; both reverted.

Checks: `node tools/stamp-offline.cjs`, then `node tools/verify-project.cjs` PASS (backup 44, AI coach 43); `e-ai-coach` 33 of 33 (fake service, port 8412, stopped). The c50f1a1 /
c262570 / current backups still restore byte for byte.

### Fix check, round 2 (F1 and F2 only)

- **F1: closed, no bug added.** `restoreFields` (`workout-storage.js:727`) and the test at `tools/test-backup.cjs:909`.
  Mutated in a scratch copy, one at a time (`scratchpad/fixcheck2/mutate-f1.sh`); the test fails naming the kind of field each
  time: a field in `completed`, a later `completed.x =`, a field in the exercise map's output, one only destructured,
  a field in `readTypedSet`'s set and a later `set.x =` (`logger-extras.js`), one in `updateWorkout`'s `updated`, and in
  `editedSets`' `clean` both ways. Taking `editedAt` or `warmup` out of the lists fails the byte-for-byte tests. The
  unchanged copy passes (44). What it can't see: a field added through `Object.assign` or a spread from a helper (both
  pass). Fine as a guard, given the comments at every writer. The differential restore (96 files, 16 versions) still passes.
- **F2: closed, no bug added.** The 30 natural lines all pass, and so do 91 of the stopped reviewer's 96: the 5 it drops have
  no space after a full stop, or say "password-free". The 10 key requests are all dropped. A welcome loses only the
  link or key sentence (`coach-ai.js:414`). A chat answer keeps its other sentences, and with nothing left it gives the
  link-or-key message (`:433`). An overview keeps its other lines.
  Fresh lines, written to hit the rule's edges: 7 of 19 ordinary ones are dropped, each now one sentence with the note, not
  the whole answer: a handing-over verb before "key" ("Confirm the key lifts in your program", "Enter the key sets in your
  log") and "reset" after it ("After the deload your key lifts reset"), the likeliest in this app. 5 of 12 fresh key requests
  pass, all with a verb not on the list and no link ("Tell me your key", "Write your key in the box below", "Post your
  secret key here"). Both are Could: an allow-list of verbs can't be complete either way. Also Could: a welcome whose
  dropped sentence holds both a key word and an unchecked number is kept without it, where a number alone still costs the
  whole welcome. Nothing is shown that shouldn't be.

**Verdict, round 2: ready to commit** with `.nojekyll` and the three planning files added. `node tools/verify-project.cjs`
PASS (backup 44, AI coach 43). No app file edited, nothing committed, no server left running.
