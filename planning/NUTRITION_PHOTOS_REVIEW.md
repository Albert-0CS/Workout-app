# Review: progress photos and the ZIP export (step 2d, second commit)

Reviewed 2026-12-05: the uncommitted changes on `nutrition-run` (head 6bc1b2f) plus the new files `nutrition-photos.js`, `nutrition-zip.js`, `tools/test-photos.cjs` and the browser check `s-photos.cjs`. Read-only: nothing in the repo was edited except this file.

## Verdict

Not ready to commit as it is: two Must fix items, both small. The storage work is sound. I found no way for the change to lose or alter an existing record: every photo write is one transaction over `photos`, `photoImages` and `deleted`, the backup part and the restore are untouched, the database stays at version 1, and the older app (2dcf8ed) reads, backs up and leaves photo records alone.

## What was run

| Check | Result |
|---|---|
| `node tools/verify-project.cjs` | PASS (16 photo tests, 34 backup tests, the rest unchanged) |
| `s-photos.cjs` (with 2dcf8ed served under `/old/`) | PASS, every line, at 375 and 320 px |
| `s-home`, `s-backup`, `s-backup-reminder`, `s-data-safety`, `s-history-nutrition` | PASS |
| `s-nutrition` (runs `s-photos` again at its end) | PASS, 1,045 lines, no page errors |
| `s-a11y` | FAILS on three stale expectations in the check itself (finding S9) |
| The ZIP opened outside the app | A file made by the writer opens with Windows `Expand-Archive`, `tar` and .NET `ZipFile` (names, sizes, CRC accepted) |
| My own probes (scratch scripts, not in the repo) | Results quoted in the findings below |

Not checked, because it needs the phone: a 48 MP library photo, HEIC, decode memory, a 200 MB export and import, the download in the installed app, the ZIP in Files. These are already listed in the spec as phone checks.

## Must fix

### M1. The date sticks at the day of your last Add tap, so later photos are filed under an old date
- Where: `nutrition-photos.js:317` (`state.day = date.value || null` on every Add tap), `:311`, read back at `:309` and `:108`.
- What happens: tapping Add a photo stores today's date as a fixed string. An installed app stays in memory for days (D30). The next day the date field still shows the old date, and the photo is saved under it. Probe: after one add, with the clock moved to 2026-12-06, the field showed `2026-12-05` (max `2026-12-06`).
- Why it matters: weekly photos are the normal use, so this is the main path. The wrong date feeds compare and the trend weight, and a photo's date cannot be changed afterwards (the only fix is Delete, which loses the only copy).
- Fix: keep `state.day` null unless the picked date is not today (`state.day = date.value && date.value !== today() ? date.value : null`), in both places. Add a unit or browser check that moves the day forward.

### M2. Export is marked done at the Save tap, even when nothing was saved (D111)
- Where: `nutrition-photos.js:203-214` (`saved`), `:384-385` (the link's `onclick`).
- What happens: the tap marks every photo exported, clears the not-exported count and the only-copy note, removes the link, and says "Saved workout-optimizer-photos-….zip". On the iPhone a download tap always goes through a system prompt or sheet that can be cancelled, so a cancel is an ordinary path. Probe: with the download prevented, the count went from "6 photos not exported yet." to nothing and the status said "Saved …".
- Why it matters: the count is the owner's required signal that this app holds the only copy. After a cancelled save it says everything is safe, and the 200 MB note then tells you to delete old photos. "The next export holds every photo anyway" is true, but nothing prompts a next export.
- Fix (smallest): do not mark at the tap. After it, keep the link and ask in the status area "Did the ZIP file save?" with **Yes, it saved** (marks the photos, sets `lastPhotoExport`, shows the keep-it-elsewhere line) and **No** (leaves the count and the link). Unanswered means not exported, which is the safe side. Never say "Saved" before the answer.
- Worth trying on the phone, optional: where `navigator.canShare({ files })` accepts the ZIP, Save could call `navigator.share({ files })`. Its promise resolves when the share finishes and rejects when cancelled, which is a real answer instead of a question. Keep the link as the fallback.

## Should fix

### S1. The file inputs are rebuilt on every redraw, so a redraw while the picker is open can drop the photo
- Where: `nutrition-photos.js:294-299`, used at `:312` and `:378`; redraws come from `nutrition-progress.js:38` and `:54` (every return to the page calls `foodPhotos.refresh()`, and `load()` always draws).
- What happens: if the page becomes visible again while the picker or camera is up (you switched apps or the phone locked), the card is redrawn and the input that owns the open picker is no longer in the page. Probe: after a `visibilitychange`, the old input was detached and a new one stood in its place. Chrome still delivers `change` to a detached input; WebKit has a history of not doing so, and nothing else holds the old element. A photo taken with the camera through the picker is in no camera roll, so it is gone.
- Fix: create the two inputs once at module level (as the viewer dialog is) and re-append the same nodes in `addBlock` and `exportBlock`.

### S2. Import can never bring back a photo you deleted, though the app tells you to export and then delete
- Where: `nutrition-data.js:2262` (`photoImportPlan`), `nutrition-storage.js:517-526` (`importPhoto`), and the warning text `photoWarnText`.
- What happens: above 200 MB the card says "Export your photos, then delete old ones you no longer need." Each delete leaves a tombstone, and the tombstones travel in the backup. Importing the ZIP later, here or on a new phone restored from the backup, answers "N you deleted were not brought back" with no way round it. Probe: confirmed, no control offers it.
- Fix: keep the default (skip them), then offer one button under the result, "Bring back the N photos you deleted", that adds them and removes their tombstones in the same per-photo transaction. Picking a file and tapping that is a clear enough wish.

### S3. A backup's photo tombstone is added even when that photo is live here
- Where: `nutrition-data.js:2098` (`live` covers foods, meals and entries only), `nutrition-storage.js:191-200` (`keysHere` reads no photo keys).
- What happens: the 2026-12-03 ruling is "the live record wins". For photos it does not: restoring a file that holds a tombstone for a photo still on this phone adds the tombstone. Probe: `restoreNutrition` reported `deleted: 1` and the stone sat beside the live photo. The photo stays visible, but the next backup carries the stone, and a later import on a new phone refuses that photo.
- Fix: read the `photos` keys in `keysHere` (add the store to that transaction, read-only use) and include them in `live`. Add a unit test beside the existing live-record test.

### S4. The reminder fix misses nutrition settings for 14 days
- Where: `nutrition-data.js:2127-2136` (the `no-food` branch counts foods, meals, entries and measurements), `workout-storage.js:484-485` and `:491` (settings are looked at only after 14 days).
- What happens: with targets, a goal or a profile saved but no food record changed, a Download made without the food part gives no reminder for 14 days, then the "old" one. Probe: both sides returned null a day later; `{ reason: 'old', days: 20 }` after 20 days. Those settings are in no backup during that time.
- Fix: carry the nutrition fingerprint of the last backup that held the food part in the marks, next to `food`, and let `backupReminder` compare against it at once when the last backup had none (reason `no-food`). Simpler and also correct: when the last backup had no food part and `hasSettings` is true with no food-holding backup on record, give `no-food` at once.

### S5. Show photos stays open after the page is hidden or the view is left (D115)
- Where: `nutrition-photos.js:24` (`open` lives for the page load), `:422-423`.
- What happens: "closed on every page load" is weaker than it reads, because an installed app rarely reloads. Probe: the grid stayed open after Day then Progress, and after hidden then visible. A phone handed over the next day opens on the pictures.
- Fix: set `state.open = false` (and close the viewer) when the page becomes hidden and when Progress is left.

### S6. Focus drops to the page after every failed or refused action
- Where: `nutrition-photos.js:117`, `:128`, `:182`, `:193`, `:231`, `:240` call `done(...)` with no focus target; `busy()` disables the button that had focus (`:316`, `:375`, `:379`).
- What happens: the busy redraw disables the focused button, so focus falls to `<body>`, and the error paths never put it back. Probe: after an unreadable picture, `document.activeElement` was `BODY`. With VoiceOver or a keyboard you are thrown to the top of a long page exactly when something went wrong.
- Fix: give `done` a focus key (`add`, `export`, `import`) and use it on every path, as the success paths already do.

### S7. The status line is a new element on every redraw, so it may not be spoken
- Where: `nutrition-photos.js:419-420`, `nutrition.css:252` (`.progress-status:empty { display: none }`).
- What happens: a live region is announced when its text changes, not when a new region arrives already filled. Probe: the status node after a redraw was not the node before it. `nutrition.js:69` makes this point about the toast. The weigh-in card has the same pattern, but here the status is the only word on a long job ("The file is ready", the import result, every refusal).
- Fix: create the status and progress lines once, keep them in the card across redraws, and change only their text.

### S8. Deleting a photo that was never exported has only a 6-second Undo, and a failed delete says so where it cannot be seen (D116)
- Where: `nutrition-photos.js:141-155`, `:455`; toast timing at `nutrition.js:98`; `placeToast` at `nutrition.js:77-81` knows only the sheet and the menu.
- What happens: (a) one tap and six seconds remove the only copy of a photo, and S2 means no import brings it back. (b) When `deletePhoto` fails, `F.saveFailed()` shows its toast under the open modal view. Probe: the toast was outside the dialog and covered by the picture; its words are "That could not be saved", for a delete.
- Fix: (a) when `photo.exported !== true`, make Delete a two-step button ("Delete photo", then "Not exported: delete the only copy?"). (b) On failure write "That photo could not be deleted. Try again." into the view's own note (`data-viewer-note`), with `role="status"`.

### S9. `s-a11y.cjs` is stale in three places; fix the check, not the app
- Where: `C:\Claude\.tools\browser-checks\s-a11y.cjs:504`, `:505`, `:528`.
- What happens: all three come from the previous commit (75e7708), not from photos. Line 504 wants a button named exactly "Edit water"; the circle is now the button, named "Water 16 of 64 fluid ounces, 25 %. Edit water". Line 505 wants the water circle as an image (it is now inside that button, so its numbers are in the button's name) and steps "of 7,000" (the default is 8,000 now). Line 528 wants "of 7,000" on Home.
- Ruling: the app is right. The name starts with the visible word "Water", carries the numbers and ends with the action, the same shape as "Last weigh-in: … Open Progress", which the check already accepts. Change the expectations to a button matching `/^Water .+\. Edit water$/`, steps `8,000` in both places. With those three lines changed in a scratch copy, the whole day pass goes through.
- Small tidy in the app: `nutrition.js:415` keeps `role="img"` and an `aria-label` on a span inside that button. Nothing reaches it any more; remove both and keep `data-water-total`.
- Add a pass for the Photos card and its full-size view to `s-a11y.cjs`. I ran `screen()` on both in a scratch copy: names, labels, live region, field outlines, 44 px targets and contrast all pass.

## Optional

1. **65,535 files: the writer makes a file its own reader refuses.** `nutrition-zip.js:12` and `:83` allow a count of 65,535; `:188` reads `0xffff` as the ZIP64 marker. Probe: 65,535 entries gave `zip64`, 65,534 read back. Set `limits.files` to 65,534 (photos plus `photos.json`) and move the test with it. `limits.name` is never used.
2. **"Export them in parts" names something the card cannot do** (`nutrition-zip.js:26-27`). Memory will fail long before 4 GB, and then the message is "try again" (`nutrition-photos.js:193`), which will not help. An "Export only the N not exported yet" choice would give real parts and smaller files.
3. **A made file is held for ten minutes after it is replaced** (`nutrition-photos.js:196-202`). Export tapped twice keeps two full copies alive. Revoke at once when the link was never tapped; keep the delay only after a Save tap.
4. **No way to correct a photo's pose or date.** After M1 this matters less, but a wrong pose still means Delete. Two controls in the full-size view would do it.
5. **A blank picture would be saved without a word.** If the phone cannot draw a very large photo, the canvas stays white and "Saved a front photo" follows, with the grid closed. Check on the 48 MP phone test; if it happens, refuse a canvas whose sampled pixels are all the fill colour.
6. **The body-fat goal is not in the backup marks** (`workout-storage.js:441-449`). Not from this change (it came with the merge of 5fb6003 and 64f9fac): setting or changing it never raises the reminder. If S4 changes the marks, add `fatGoal` then and raise `MARKS_VERSION`.
7. **`s-photos.cjs` gaps.** The compare pose row is never drawn (only one pose has two photos); the view's Close and Delete are outside the `[data-card="photos"]` sweep; `/old/` missing only prints a note, so the D104 proof can pass in its weaker form unnoticed. I measured the first two by hand: 83 x 44, 65 x 44 and 114 x 44 px at 320, no sideways scroll.
8. **Wording.** "this app holds the only copy" is not true of a photo picked from the library; "A photo you take here is not saved to your camera roll" is exact. "Files on iCloud Drive" reads better as "iCloud Drive in Files". The grid `ul` takes focus after a delete with its outline removed (`nutrition.css:332`).
9. **Every redraw rebuilds every thumbnail** (`nutrition-photos.js:390-434`), including on a compare picker change. Fine at 20 photos, a flicker at 300.

## What I looked hard at and found sound

- **Existing records.** `addPhoto`, `importPhoto`, `deletePhoto`, `restorePhoto` and `markPhotosExported` each run in one transaction and touch only `photos`, `photoImages`, `deleted` and the `lastPhotoExport` setting. A record that fails its check is never written or rewritten. `backupStores` has no photo store; `lastPhotoExport` is not a backup setting.
- **Running out of space in an import.** Probe with the second save failing: "Added 1 photo. The rest could not be saved: this phone may be out of space.", one photo stored whole, and the same file again added the other two.
- **The ZIP.** Header layout, offsets, CRC-32 (known values), the UTF-8 flag, the 4 GB guard, safe names both ways, the end record found behind a comment. The reader takes the last 64 KB, the directory, then one file at a time, and the import refuses any entry over 5 MB before reading it.
- **Memory.** One image decoded at a time, both canvases set to 0 x 0 and the `<img>` emptied in `finally`; export reads ten images a batch and hands each to a Blob at once.
- **EXIF and location.** The redraw drops them; the browser check finds no `Exif` and no location text in the stored image or thumbnail, and the orientation is applied.
- **The reminder marks.** Carried through backups without the food part, not believed when later than the backup, older marks and marks of another version fall back as D108 says. The one gap is S4.
- **The older app.** Its tombstone list already has `photos`, so a new backup with photo tombstones reads there with nothing skipped.
- **Service worker.** Both new files are in the shell list and the stamp is current (verify-project checks it).
- **Names and the dialog.** Every control and picture has a name, the selects and the date have labels, the dialog is named by its title, opens on Close, closes on Escape and returns focus to the photo that opened it.

## Rulings on D104 to D119

| Decision | Ruling | Reason |
|---|---|---|
| D104 no version change | Keep | Version 1 already has both stores. Proven by the unit test and by the browser check against 2dcf8ed. Make a missing `/old/` copy fail the check (Optional 7). |
| D105 several photos of a pose a day | Keep | As the lead ruled; the "1 of 2" names are right and in order added. |
| D106 Home's note only with a photo | Keep | As the lead ruled; uses `count()`, so no thumbnails are read on Home. |
| D107 restore confirm always names photos | Keep | A new phone is where it matters. |
| D108 the food-part mark | Keep, with S4 | The logic and fallbacks hold; settings still wait 14 days. |
| D109 a photo tombstone does not raise the reminder | Keep | Photos are not in the file, so a reminder would mislead. The stone still travels in the backup. Fix S3 so a live photo wins over it. |
| D110 `photos.json` header | Keep | Foreign ZIPs are refused clearly; a later version is read line by line with each line checked. |
| D111 marked exported at the Save tap | **Change** (M2) | Two taps and a real link are right. Marking at the tap is not: a cancel is routine on the phone and it empties the one count that protects the only copies. Mark on a confirmed save. |
| D112 import | Keep the default, **change** one part (S2) | By id, never over a photo here, own bytes kept, one transaction a photo, counted as exported: all right. But "never one you deleted" needs an explicit way back, because the app itself says export then delete. |
| D113 compare | Keep | First and latest, full images, trend within 7 days. Tested at both edges. |
| D114 only-copy note and count | Keep | Depends on M2: the note leaves at the first export, so that export must be real. Wording in Optional 8. |
| D115 closed on every page load | Keep, and extend (S5) | Also close when the page is hidden or the view is left, or the privacy point is lost in an installed app. |
| D116 delete in the full-size view | Keep, with S8 | One place to delete is right. Add the second step for a photo not yet exported, and show a failed delete inside the view. |
| D117 storage request at the first photo | Keep | Asked once, on a save or an import, never shown; the check counts exactly one call. |
| D118 unreadable picture | Keep | Message is clear and nothing is saved. HEIC stays a phone check. |
| D119 limits | Keep, with Optional 1 and 2 | 5 MB and 512 KB are generous for a 1,280 px JPEG. Use 65,534 files. Not building the JSON fallback is right until the phone says the ZIP fails. |

## Still open

- The phone checks listed in the spec. Add two to that list: whether a cancelled save in the installed app is told apart (M2), and whether a photo picked after switching apps with the picker open still arrives (S1).
