# Progress photos, ZIP export and import

**Progress photos (2d, second commit, built 2026-12-05; D104 to D119 in `Nutrition - Decisions.md`, changed after two reviews on 2026-12-07 with D154 to D159; the reviews are `planning/NUTRITION_PHOTOS_REVIEW.md` and `_REVIEW_2.md`).**
The last card on Progress, Body is `nutrition-photos.js` (`window.foodPhotos`: `node()` gives the card, which it keeps across Progress's redraws, `refresh()` reads again; Progress calls both), with `nutrition-zip.js` (`window.nutritionZip`, pure: a store-only ZIP writer that hands back parts, a reader that reads a source by slices, CRC-32; it refuses encrypted, split, ZIP64, damaged and cut-short files and names that leave their folder; deflated files are read through `DecompressionStream('deflate-raw')` where the browser has it, else refused with "This ZIP was compressed again after export.
Use the file the app saved."; at most 65,534 files).
Pick the pose (Front, Side, Back) and a date up to today (it follows today unless another day is picked, D157), then **Add a photo**: a file input with `accept="image/*"` and **no** `capture` (the iPhone offers Take Photo and Photo Library);
it is decoded through `<img>` and `decode()` (the browser applies the EXIF orientation), drawn on white to a canvas at 1,280 px on the long edge (never larger, `fitSize`) and saved as a JPEG at 0.82 with a 320 px thumbnail;
the redraw drops EXIF and location;
canvases are emptied after.
More than one photo of a pose a day is allowed (named "Front photo, Dec 5, 1 of 2").
Records (`checkPhoto`, `checkPhotoImage`): `photos` `{ id, v: 1, day, pose, thumb, thumbType, width, height, bytes, exported, createdAt }` and `photoImages` `{ id, image, type }`, ArrayBuffers, written together in one transaction; ids letters, digits, `-` and `_`.
**No database version change**: version 1 already made both stores (`tools/test-photos.cjs` checks every store and index; `s-photos.cjs` reads back a record in every store made by the older app).
Always in view: the add form, "4 photos not exported yet.", the only-copy note (before the first photo and until the first export, `settings.lastPhotoExport`), "Photos: 38 MB on this phone." (above 200 MB, a suggestion to export and delete old ones) and Export and import.
The two file inputs and the status and progress lines are made once and kept across redraws (D158); every action ends with focus on a named control.
Behind **Show photos (n)**, closed on every load and whenever the page is hidden or Progress is left (D115): **Compare** (poses with two photos; the first and the latest, a date picker each, the full images side by side, under each the date and the weight trend from a weigh-in at most 7 days before) and the grid (newest first; each button named by its picture's alt text).
A tap opens a modal `<dialog>` (Done, Escape, focus back on the photo) with **Delete photo** (both records and a tombstone, one transaction, Undo; a photo never exported asks first, "Delete the only copy"; a failed delete is a toast placed inside the open view, as `placeToast` does for any open dialog).
The Undo right after adding removes the photo with no tombstone.
A photo added or imported asks `navigator.storage.persist()` while `persisted()` is false (D117).
**Export** is two taps: Export photos (about 40 MB, `exportBytes`, exact) makes `workout-optimizer-photos-YYYY-MM-DD.zip` (one `day-pose-id.jpg` per photo, oldest first, and `photos.json` with a header `{ app, kind: 'progress-photos', version: 1, exportedAt, photos }`), reading images 10 at a time into Blobs;
then **Save the ZIP file**, never marked at the tap (D111): where `navigator.canShare({ files })` accepts the file it is a button that calls `navigator.share` (resolved marks the photos exported and sets `lastPhotoExport`; `AbortError` does not), else a real `<a download>` after whose tap the card asks "Did the ZIP file save?"
(**Yes, it saved** marks them, **Not yet** keeps the link and the count).
**Import** reads the ZIP by slices (files inside one folder too, `__MACOSX/` ignored), adds photos this phone lacks by id, never one deleted here unless you then tap **Bring back the N photos you deleted** (D112: the tombstone goes and the photo is added in one transaction a photo), mends a photo here whose full image is missing (D156), checked again in `importPhoto`'s transaction, keeps an image's own JPEG bytes when it is at most 1,280 px, makes the thumbnail again, counts them as exported, and says "Added 12 photos.
3 were already here.
1 you deleted was not brought back.".
Photos are never in the backup file.
Tests: `node tools/test-photos.cjs` (run by `verify-project.cjs`); browser check `s-photos.cjs` (run by `s-nutrition.cjs` on branches that have photos; it uses an older app served under `/old/` when the server has one).
Phone checks still to do (listed in `Nutrition - Weight Tracking.md`): Save in the installed app and in a Safari tab, and cancelled; the share sheet cancelled; the picker after switching apps; a 48 MP photo; HEIC; orientation; a 200 MB export and import; the ZIP in Files, on a Mac and on Windows.
