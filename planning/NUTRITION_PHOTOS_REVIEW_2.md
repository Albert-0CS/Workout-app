# Progress photos: second review (data safety, the ZIP file, iPhone Safari)

2026-12-05. Reviewer 2, independent of `NUTRITION_PHOTOS_REVIEW.md` (not read). Scope: the uncommitted progress-photo change on `nutrition-run` (head 6bc1b2f): `nutrition-photos.js`, `nutrition-zip.js`, the photo parts of `nutrition-storage.js`, `nutrition-data.js`, `home-data.js`, and the `food` time in `workout-storage.js`. No repo file was changed except this one.

## Verdict

The storage work is sound. I could not make any path half-write a photo, orphan an image, or change a record that is not a photo, and the ZIP file is a correct, plain ZIP that 7-Zip, .NET, Python and bsdtar all read. Nothing I found loses data that is already saved.

One thing should change before this ships: **the photos are marked exported on the Save tap whether or not a file was saved** (M1). Two more need a decision or a phone check before the owner relies on the export: how Save behaves in the installed iPhone app (S1), and that a re-zipped copy of the export cannot be imported (S4).

Every finding says whether it was **proved** (a test I ran here, in Node or headless Chromium) or is **believed** (reasoning about iPhone Safari, which I could not run).

## What I ran

| Check | Result |
|---|---|
| `node tools/verify-project.cjs` | PASS, all suites, 16 photo tests |
| `s-photos.cjs` on port 8132, with `/old/` served from a scratch checkout of 2dcf8ed | PASS, every line, exit 0 |
| My ZIP tests in Node (`zip-independent.cjs`) | 11 pass, 1 fail (O1) |
| The app's ZIP read by 7-Zip, .NET `Expand-Archive`, Python `zipfile`, bsdtar | All read it; every byte identical |
| ZIPs made by 7-Zip, PowerShell 5.1, Python and bsdtar, read by the app's reader | Stored ones read; compressed ones refused with a clear message (S4) |
| My data-safety scenario in headless Chromium (`r2-safety.cjs`) | 44 checks, all as expected, no page errors; they include the proofs of M1, S3 and O2 |
| The file input after a redraw (`r2-input.cjs`) | Shows S2's mechanism |
| 1,150 photos, 204 MB, export and import in headless Chromium (`r2-scale.cjs`) | Works: export 1.1 s, import 24 s |

The test files are in the session scratchpad, which is temporary: `C:\Users\alber\AppData\Local\Temp\claude\b0147d3e513e77ed\bb85dc41-3008-47b3-9b57-0433059b1454\scratchpad\zt\` (Node) and `...\scratchpad\cdp\` (browser). Copy them out if you want to keep them. The servers and browsers are stopped.

## Must fix

### M1. Save marks every photo exported even when no file was saved (D111)

`nutrition-photos.js:384-385` (the link's `onclick`), `:203-214` (`saved`), `:196-202` (`dropPrepared`).

**Proved (Chromium).** With the browser set to refuse downloads, one tap on **Save the ZIP file** gave: a download begun and never completed, all 6 photos `exported: true`, the "6 photos not exported yet" line gone, the only-copy note gone for good (`lastPhotoExport` is set), the Save link removed, and the status line "Saved workout-optimizer-photos-2026-12-05.zip." stated as fact.

**Believed (iPhone).** In Safari the tap opens a prompt with a way out other than Download; in the installed app the link may not save at all (S1). Either way the tap alone proves nothing.

**Why it matters.** D111's reason is that the next export holds every photo anyway. That is true, but the count is the thing that makes the owner export again, and after a cancelled save it reads zero. The card then says nothing is at risk while the app still holds the only copy. The 200 MB advice makes it worse: "Export your photos, then delete old ones you no longer need" (`nutrition-data.js:2222`). A delete after a save that did not happen is a real loss, and Undo lasts 6 seconds.

**Fix, smallest first.**
1. Do not mark on the tap. After the tap keep the link on screen and ask once: "Is the file saved?" with **Yes, it is saved** (marks the photos) and **Save again**. One extra tap, only at export.
2. Where `navigator.canShare({ files })` is true, share the file from the tap (S1) and mark when `share()` resolves; leave the photos unmarked when it rejects with `AbortError`.
3. At the least, if D111 stands: change "Saved ..." to words that do not claim it ("If the file was saved, keep it somewhere other than this phone"), and keep the Save link until the card is reloaded so a failed save can be tried again without making the file again.

This reverses part of a ruled decision, so it is the deciders' call. My answer to the question asked: no, as built it is not safe to rely on the count.

## Should fix

### S1. Save in the installed iPhone app is unproven; Web Share is the better path

`nutrition-photos.js:384` (`<a href="blob:..." download>`).

**Believed.** A blob link with `download` works in an iPhone Safari tab (a prompt, then Downloads in Files). In a home-screen app the same link has a poor history: on some iOS versions it does nothing or opens a preview with no clear way to save. Home's JSON backup uses the same mechanism (`home-data.js:168-170`), and I found no record in the vault of a test of it inside the installed app. (The vault's App Store note says download links do nothing in a wrapped iPhone app; a home-screen app is a different host, so that is a warning sign, not proof.)

**Fix.** On the Save tap, when `navigator.canShare?.({ files: [file] })` is true, call `navigator.share({ files: [new File([blob], name, { type: 'application/zip' })] })` and fall back to the link otherwise. The two-tap design already fits: the file is made before the tap, so the share call is inside the tap. The share sheet offers Save to Files, AirDrop and iCloud Drive, and its promise tells a save from a cancel, which also answers M1.

**Phone check, in the installed app and in a Safari tab:** tap Save, see what opens, confirm the file is in Files, then repeat and cancel.

### S2. The file inputs are made again on every redraw, and the page redraws when it comes back into view

`nutrition-photos.js:294-299` (`fileInput`), `:312`, `:378`; `nutrition-progress.js:54` and `:38`.

**Proved (Chromium).** With the picker open on the card's input, a `visibilitychange` (a banner pulled down, the app switcher, the lock screen) redraws the card: the input the picker was opened on is no longer in the page and a new one has taken its place. A pose tap does the same to the import input. In Chromium the pick still lands, because the detached input's own listener runs.

**Believed.** WebKit may drop a detached input that nothing else refers to while the picker is open, and then the chosen photo is silently lost. Nothing stored is harmed; the owner would see nothing happen and try again.

**Fix.** Make the two inputs once, beside `viewer` (`:437`), and append the same nodes on each draw.

### S3. A JSON restore puts a tombstone on a photo that is live here

`nutrition-data.js:2098-2099` (`live` covers foods, meals and entries only), `nutrition-storage.js:191-200` (`keysHere` reads no photo keys).

**Proved.** Restoring a backup part whose `deleted` list names a photo that is live on this phone: preview says 1, restore adds 1, and the photo and its tombstone then sit side by side. The photo is untouched. The next backup from this phone carries the tombstone, and a new phone that restores that backup and then imports the ZIP reports "Added 5 photos. 1 you deleted was not brought back." for a photo the old phone still shows.

**How it happens.** Delete a photo on phone A after exporting it, download a backup, then on phone B import the ZIP first and restore the backup second. The 2026-12-03 rule (the live record wins, here and in the next backup) is not applied to photos.

**Fix.** Read the photo keys in `keysHere` (preview and restore then need `photos` in their transaction; keep `backupStores` as it is for the export) and add `photos` to `live`. One unit test in `test-photos.cjs`.

### S4. A re-zipped copy of the export cannot be imported

`nutrition-zip.js:211` (`compressed`), `nutrition-photos.js:225` (`photos.json` by its exact name).

**Proved.** Read by the app's reader:

| Made by | Result |
|---|---|
| 7-Zip `-mx0`, Python stored, bsdtar `zip:compression=store` (data descriptors, extra fields), Python streamed, Python stored with ZIP64 extras | Read, both photos found |
| PowerShell 5.1 `Compress-Archive -CompressionLevel NoCompression` | Refused, `compressed` (it writes method 8 even at no compression) |
| PowerShell Optimal, 7-Zip default, bsdtar default, Python deflated | Refused, `compressed` |
| Stored, but inside a folder (`workout-optimizer-photos-2026-12-05/photos.json`) | Refused as "not a photo export from this app, or it is not complete" |
| 7-Zip with a password; a split archive | Refused, `encrypted`; `not-zip` or `truncated` |

Every refusal is clean and the words are right, except the folder case, where the message is misleading.

**Believed.** Finder's Compress, Windows Explorer's Send to, and the iPhone Files app's Compress all write compressed entries, usually inside a folder. Tapping a ZIP in Files unpacks it; if the original is later tidied away, the owner holds only a folder or a re-compressed ZIP, and the app refuses it.

**Fix.** Read method 8 with `DecompressionStream('deflate-raw')` (Safari 16.4 and later), accept one leading folder, and skip `__MACOSX/` entries; the CRC check stays. If that is too much for now: give the folder case its own words, and add "Keep the ZIP file as it is; do not unpack and re-zip it" to the export note. On a computer, 7-Zip in store mode makes a file the app reads.

### S5. A photo you deleted can never be imported again, and the card advises deleting (decision for the owner)

`nutrition-storage.js:517-526`, `nutrition-data.js:2222`, D112.

**Proved.** After a delete, importing a ZIP that holds the photo gives "1 you deleted was not brought back", and there is no way round it. The tombstone travels in the JSON backup too (D109), so it holds on a new phone.

The 200 MB line tells the owner to export and then delete old photos. Read with the tombstone rule, that makes archiving one-way: old photos moved out to free space can never be put back in the app for a compare. A backup restore that quietly revived deleted photos would be wrong, but choosing a ZIP file and tapping Import is a deliberate act. Suggest: when an import skips deleted photos, offer **Bring back the N photos you deleted**. If one-way is what you want, say so in the warning line.

## Optional

- **O1. The writer makes a file its own reader refuses at exactly 65,535 entries.** **Proved:** `limits.files` is 65535 (`nutrition-zip.js:12`, `:83`), but a count of 0xFFFF means ZIP64 and the reader says `zip64` (`:188`). The same holds for a directory offset of exactly 0xFFFFFFFF. Make the limits 65,534 and 0xFFFFFFFE. Out of reach in practice (20 GB of photos). Related: the `too-many` and `too-big` words say "Export them in parts", and there is no way to do that.
- **O2. A photo whose image is missing cannot be mended by an import.** **Proved:** its id counts as already here, so the image is not put back, and deleting it first tombstones it. Atomic writes mean this should only follow corruption. `importPhoto` could put the image when the photo is here and its image is missing.
- **O3. The words when an import stops blame space.** A lost connection after the app sat in the background stops it the same way. Add "Import the same file again to finish." **Proved:** the second run finishes it, every image byte for byte.
- **O4. Export only the photos not exported yet.** Each export is the whole set, 200 MB each time at the warning line. Import merges by id, so small files add up. This would also make "in parts" real.
- **O5. The storage request is made only at the first photo** (`nutrition-photos.js:131`, `:273`). If the browser said no then (a Safari tab before installing), the photo code never asks again. Asking on each add while `persisted()` is false costs nothing on the iPhone, which never prompts.
- **O6. A made file is held for 10 minutes after Save, and until reload if Save is never tapped** (`:201`). Two taps on Export hold two files. At 200 MB that is memory worth giving back sooner once the save path is known to work.
- **O7. Undo after adding a photo leaves a tombstone** for an id that exists nowhere else (`:137`). Harmless; it takes one of the 5,000 places.
- **O8. "The file is ready: 1150 photos"** has no thousands separator (`:188`); the card says "1,150" elsewhere.
- **O9. Home shows that photos are not in the backup, but not how many are not exported.** The count the owner relies on is only on Progress.
- **O10. `markExported` writes two keys** (`workout-storage.js:392-393`). If the second write fails, the marks no longer match the time, and the food log counts as backed up by that backup. Very unlikely.

## What I proved safe

**Existing data.** After adding, failed saves, deleting, failed deletes, Undo, a failed Undo, export, Save, three kinds of import, a JSON restore and odd records, a dump of foods, meals, entries, targets, measurements, settings, the other stores' tombstones, localStorage and the database version was identical to the dump at the start. The only shared store a photo touches is `deleted`: a photo delete writes its tombstone there and prunes the oldest beyond 5,000 (D9).

**One transaction a photo.** A write made to fail (as a request error and as a thrown quota error) in `photos`, `photoImages` or `deleted`, during a save, a delete, an Undo or an import, never left a photo without its image or an image without its photo. The messages were right each time, and a failed Undo is offered again.

**A half-finished import.** A write failing on the third photo: "Added 2 photos. The rest could not be saved", two whole photos, and the same file again added the other four. The page torn down 0, 15, 40, 90, 160 and 260 ms into an import (by leaving it; a true process kill hung my harness): whatever was saved was whole every time (2, 3, 3, 6, 6, 6 of 6), and the same file again finished it with every image byte for byte.

**The old app.** `s-photos.cjs` with 2dcf8ed under `/old/`: no version change, every record unchanged after the older Progress, History and Home ran over photo records.

**Odd records.** A record from a later version is shown as unreadable and is not written over by an import. A photo with no image is named as missing from the export and stays not exported after Save.

**The ZIP writer.**
- CRC-32 equals `zlib.crc32` on 400 random buffers from 0 bytes to 5 MB, and when carried across pieces.
- 5,003 entries from 0 bytes to 20 MB: my own parser, walking the file from byte 0, found every local header agreeing with its directory entry (flags 0x0800 only, method 0, time, date, CRC, sizes, name), offsets right, no data descriptors, the end record right.
- 7-Zip `t`: Everything is Ok, on 304 and 5,003 files. Python `testzip`: none bad. .NET and Python extracted every file byte for byte, a UTF-8 name included, with the right date. bsdtar extracted 303 of 304; it could not read my non-ASCII test name on this Windows locale. The app only writes ASCII names.
- Past 2 GB with no memory used: offsets beyond 2^31 are written unsigned, a file that would pass 4 GB is refused and leaves the writer as it was, and `exportBytes` equals the writer's size exactly at 4.1 GB.

**The ZIP reader.**
- It asks only for the last 64 KB, the directory in one piece, 30-byte headers and one file at a time.
- It reads stored files with data descriptors, extra fields of different lengths in the two headers, a 60,000-byte comment, and a comment that holds an end-record signature.
- Every cut of a small file (each length) and every single flipped byte, with three masks, plus 3,000 random double changes: always a `ZipError` or the true bytes, never wrong bytes, never another kind of error. 20,000 single-bit flips in a 300 KB photo: all caught by the CRC.
- Names that climb or are absolute are refused: `../x`, `..`, `./x`, `a/../b`, `/abs`, `\abs`, `a\b`, `C:x`, control characters, empty, over 255, not UTF-8, and an overlong encoding of `../`. It accepts `folder/`, `folder/a.jpg`, `a//b` and `__MACOSX/._a`, which is harmless: a name is never used as a path, only looked up against the name the app works out from a checked id, day and pose.

**Size.** 1,150 photos, 204 MB, in Chromium: file made in 1.1 s with the JavaScript heap peaking at 83 MB; all 1,151 entries read back with good CRCs in 2.1 s; the size shown before export equal to the size made; import of all 1,150 in 24 s with the heap at 57 MB. This shows the Blob-of-Blobs design keeps the page's memory small. It says nothing about Safari's limits.

**The `food` mark (D108).** Read through, and exercised by the unit tests and `s-photos.cjs`: a backup without the food part carries the earlier time forward; a `food` time later than the backup is not believed; marks from before today with no food part give the reminder rather than silence.

## Believed, for the phone check

I could not run Safari. These are my reading of the code against what I know of iPhone Safari.

- **48 MP decode.** The code never makes a full-size canvas: it draws the `<img>` straight onto a 1,280 px canvas (`nutrition-photos.js:56-67`, `:79`), so the 16.7 million pixel canvas limit does not apply. `img.decode()` may hold about 190 MB for a moment for an 8064 x 6048 picture; phones that take such photos have the memory. If decode fails, the owner sees the "could not be read" line and nothing is saved. If iOS kills the page instead, it reloads with no message and nothing is harmed. Canvases are zeroed and the object URL revoked in `finally`, also on each photo of an import, which is right for iOS's canvas memory cap.
- **HEIC.** The photo picker normally hands a web page a JPEG for `accept="image/*"`. A HEIC chosen through Choose File decodes in recent Safari and otherwise gives the "could not be read" line.
- **`persist()`.** No prompt on the iPhone; usually granted in the installed app and refused in a Safari tab. The code never throws on either (`:95-102`). See O5.
- **The 200 MB Blob.** In Safari the bytes sit in the browser's network process, not the page, so the page should stay small, as in Chromium. Whether a 200 MB blob link saves is the open question (S1).
- **A long import.** If the phone locks or the app goes to the background, the import pauses or stops with the out-of-space words; running it again finishes it (proved above).

Check on the phone, in the installed app unless said otherwise:

1. Export, then Save: what opens, and is the file in Files? Then again, and cancel. The same in a Safari tab.
2. Add a photo with Take Photo, and one from the library at Actual Size from a 48 MP original.
3. Open the picker, lock the phone, unlock, pick: does the photo save (S2)?
4. A HEIC picked through Choose File.
5. A large export and import; switch apps in the middle of the import, come back, import again.
6. The ZIP opened in Files and on a Mac. On Windows, .NET, 7-Zip and Python read it here; Explorer itself was not tried.
7. Home's Your data line after the first photo: does it say the browser keeps the data?
