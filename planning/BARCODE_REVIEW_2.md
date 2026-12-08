# Barcode scanner: second review (deep dive)

Reviewer 2, 2026-12-07. Scope: the uncommitted barcode change in the `barcode` worktree (head 6bc1b2f).
Three areas: the ZXing UPC-E mend (D143), the service worker's reader cache, the camera lifecycle on iOS Safari.
Read-only: no repo file was edited except this one. Independent of `BARCODE_REVIEW.md` (not read).

Status: COMPLETE.

**Verdict: not ready to merge as it is.** One must-fix: the mended UPC-E reader returns wrong codes that pass every
check, the same on every frame, so the two-reads rule does not catch them. The fix is small and was tested here. The
service worker part is sound (one copy and retry gap). The camera lifecycle is sound on every exit path that could be
tested; the open risks there are iPhone-only and need the phone.

"PROVED" below means reproduced in Node or the headless browser, or read directly in the code. "BELIEVED" means
reasoned from how iOS Safari behaves and not testable here.

---

## Must fix

### M1. The mended UPC-E reader gives wrong codes that pass every check (PROVED)

`nutrition-barcode.js:237-257` (the replacement `decodeMiddle`). Three weaknesses add up:

1. **It accepts number system 1** (line 249), whose odd/even table is exactly EAN-13's left-half table. So the left
   half of any ordinary EAN-13 with first digit 1 to 9 is a well-formed "UPC-E, number system 1". GS1 defines UPC-E for
   number system 0 only.
2. **It checks only half of UPC-E's end guard** (line 254 skips one space and one bar of any width; the shared row
   reader then searches forward for bar, space, bar and asks for a 3-module white margin). Java ZXing demands all six
   modules of the guard and a 6-module margin. The cause is upstream: `UPCEANReader.decodeRow` calls the static
   `decodeEnd` and `checkChecksum`, so UPC-E's own `decodeEnd` (6-module guard) is never used.
3. **ZXing reads each row left to right first, then reversed.** An upside-down UPC-E read left to right is garbage
   that sometimes passes, and it wins because it is tried first.

Measured on drawn barcodes, random valid codes, the builder's mend as it is (20,000 per case):

| Case | Right | Nothing | WRONG code |
| --- | --- | --- | --- |
| UPC-E number system 0, right way up | 20,000 | 0 | 0 |
| UPC-E number system 0, **upside down** | 19,786 | 0 | **214 (1.1 %)** |
| UPC-E number system 1, right way up | 18,054 | 1,915 | 31 (see S2) |
| EAN-13 whole, either way up | 20,000 | 0 | 0 |
| EAN-13, **right end outside the picture** | 0 | 19,613 | **387 (1.9 %)** |
| EAN-13, **one module scratched in the last digit** | 0 | 19,613 | **387 (1.9 %)** |
| EAN-13, glare over the last 30 modules | 0 | 19,619 | **381 (1.9 %)** |
| UPC-A, glare over the last or first 30 modules | 0 | about 19,988 | 10 to 14 as UPC-E |
| EAN-8, right end outside the picture | 0 | 19,989 | 11 as UPC-E |

The wrong read depends on the code, not on noise, so it is the same on every frame and `steady()` (two identical
reads) accepts it. Examples, each confirmed through `nutritionBarcode.read` to the 13 digits the app would keep:

- EAN-13 `7542375750294` with its right end out of the frame: read as UPC-E `154237000057`, kept as `0154237000057`.
- EAN-13 `2179276567789` with one module scratched: UPC-E `117000008766`.
- UPC-E `00297370` held upside down: `183100007749` (right answer `002973000070`).
- UPC-E `04255806` held upside down: `160702000071` (right answer `042000005586`).

On soft pictures the same shows: with the builder's mend, about 0.4 to 1.4 % of single frames of a valid UPC-E at
2.5 to 4 px per module came back wrong (half of the drawings were upside down); with the fix below, 0.

**Failure on the phone.** About 1 EAN-13 pack in 50 gives a wrong 12-digit code whenever its right end is not yet in
the frame, which is the normal moment while the phone moves into place (two frames, a third of a second, is enough).
About 1 UPC-E pack in 100 does so when held upside down. The app then says the barcode is not known and opens the new
food form with the wrong code attached. A food saved that way is not found by the next correct scan, and the wrong
code is in the backup. Nothing is lost, but the scanner's main promise (the next scan finds it) breaks for that food.

**Fix (tested here, zero wrong reads in the same runs).** Keep the mend, make it as strict as Java ZXing, and read
number system 0 only:

```js
// Number system 0 only (GS1 defines UPC-E for it alone; number system 1's table is EAN-13's left half).
// Odd/even pattern by check digit, G = 1. Written here: the library's second table has 0x01 where 0x1A belongs.
const upcEParity = [0x38, 0x34, 0x32, 0x31, 0x2C, 0x26, 0x23, 0x2A, 0x29, 0x25];

UpcE.prototype.decodeMiddle = function decodeMiddle(row, startRange) {
  const notFound = () => Z.NotFoundException.getNotFoundInstance();
  const counters = new Int32Array(4);
  const end = row.getSize();
  let offset = startRange[1];
  let digits = '';
  let parity = 0;
  let least = Infinity;
  let most = 0;
  for (let x = 0; x < 6 && offset < end; x++) {
    const best = UpcE.decodeDigit(row, counters, offset, UpcE.L_AND_G_PATTERNS);
    digits += String(best % 10);
    let width = 0;
    for (const w of counters) width += w;
    offset += width;
    least = Math.min(least, width);
    most = Math.max(most, width);
    if (best >= 10) parity |= 1 << (5 - x);
  }
  if (digits.length !== 6) throw notFound();
  // Every digit is 7 modules wide: six digits of very different widths are not a UPC-E.
  if (most > least * 1.25 + 1) throw notFound();
  // UPC-E's whole end guard (space bar space bar space bar), starting where the sixth digit ends, then a white margin
  // as wide as the guard, as Java ZXing asks. (The shared row reader only looks for bar, space, bar.)
  const guard = UpcE.findGuardPattern(row, offset, true, UpcE.MIDDLE_END_PATTERN, new Int32Array(6));
  if (guard[0] !== row.getNextUnset(offset) || guard[0] - offset > 1) throw notFound();
  const guardWidth = guard[1] - guard[0];
  if (guard[1] + guardWidth >= end || !row.isRange(guard[1], guard[1] + guardWidth, false)) throw notFound();
  const digit = (least + most) / 2;
  if (guardWidth > digit * 6 / 7 * 1.3 + 1 || guardWidth < digit * 6 / 7 * 0.7 - 1) throw notFound();
  const check = upcEParity.indexOf(parity);
  if (check < 0) throw notFound();
  const upcA = expandUpcE(`0${digits}${check}`);
  if (!upcA) throw notFound();
  return { rowOffset: row.getNextUnset(row.getNextSet(offset)), resultString: upcA };
};
```

Also add `UpcE.MIDDLE_END_PATTERN` and `UpcE.findGuardPattern` to the "is this the class I expect" test on line 230,
and narrow line 71 (`asFormat`, a scanned 12-digit UPC-E) from `/^[01]/` to `/^0/`.

The same runs with this version (8,000 per case): UPC-E number system 0 right way up 8,000 right; upside down 8,000
right, 0 wrong; every EAN-13, UPC-A and EAN-8 case above: 0 read as UPC-E. Whole EAN-13, UPC-A and EAN-8 are unchanged
(all right, both ways up). On soft pictures it reads as often as the builder's version or a little more often (99.0 %
against 98.1 % at 2.5 px per module with blur) because the right read is no longer beaten by a wrong one.
Each part measured on its own: number system 0 alone removes the upside-down errors (0 of 8,000) and cuts the EAN-13
errors from 1.9 % to under 0.1 % (1 to 6 of 8,000 per case); the whole guard and margin take the rest to 0.

**The other way out:** leave UPC-E out of the camera on the ZXing path (`readerFor(['EAN_13', 'EAN_8', 'UPC_A'])`,
`nutrition-scan.js:73-77`); typing still reads it. Zero risk, but small US packs need typing on the iPhone. That is
the owner's call; the strict mend is recommended because it measured clean.

**Tests to add** to `tools/test-barcode.cjs` (the self-test and the present tests only ever show a whole, upright
code, so none of this was seen): the four examples above must give the right code or nothing; a UPC-E drawn upside
down must read right; an EAN-13 drawn without its last 10 modules must read nothing.

---

## Should fix

### S1. Stock ZXing also misreads a partly seen long code as EAN-8 (PROVED; not caused by this change's mend)

The library's own EAN-8 reader, untouched: UPC-A with its right end outside the picture came back as an EAN-8 in 60 of
20,000 (0.3 %), and with one module scratched in 126 of 20,000 (0.6 %). Example: UPC-A `717556450561` reads as EAN-8
`71754505`, kept as `0000071754505`. Same on every frame, so two reads accept it. Java ZXing has the same weakness;
it is why scanner apps often switch the short formats off.

Fix, tested: after ZXing answers with a **short** format (EAN-8 or UPC-E), check the white margin on both sides of the
symbol on the row it was read from, and drop the read if either side is under about 5.5 modules or runs off the
picture. Inside any EAN or UPC symbol the longest white run is 4 modules, and GS1 asks for 7 around a short code, so a
real short code passes and a piece of a long code cannot. In `nutrition-scan.js:78-89`, keep the `BinaryBitmap`, then:

```js
const span = { EAN_8: 64, UPC_E: 48 }[Z.BarcodeFormat[result.getBarcodeFormat()]]; // modules between the two result points
if (span) {
  const [a, b] = result.getResultPoints();
  const left = Math.min(a.getX(), b.getX()), right = Math.max(a.getX(), b.getX());
  const module = (right - left) / span;
  const row = bitmap.getBlackRow(Math.round(a.getY()), null);
  const from = Math.floor(left - 1.5 * module - 1), to = Math.ceil(right + 1.5 * module + 1), margin = Math.round(5.5 * module);
  if (from - margin < 0 || to + margin > row.getSize() || !row.isRange(from - margin, from, false) || !row.isRange(to, to + margin, false)) return null;
}
```

Measured with the strict mend (8,000 per case): whole EAN-8 and UPC-E with 7-module margins, both ways up: 32,000 of
32,000 still read; UPC-A partly seen or scratched: 50 EAN-8 misreads refused, 0 wrong left.
A weaker, simpler choice: ask for four identical reads instead of two when the format is short.

### S2. D143 misses a third upstream defect, and the mend inherits it (PROVED)

`NUMSYS_AND_CHECK_DIGIT_PATTERNS[1]` in the library ends in `0x1` where Java has `0x1A` (in the vendored file:
`...,21,22,1]`). The mend reads that table (`nutrition-barcode.js:250`), so every UPC-E with number system 1 and check
digit 9 is unreadable right way up (1,915 of 20,000 number-system-1 codes) and then falls to the reversed-row garbage
(31 wrong). M1's fix removes the dependence (own table, number system 0 only). Update D143 and the comment at
`nutrition-barcode.js:185-188` to list all the upstream defects, and include this one in the report to the library.

### S3. The camera asks for 1280 x 720, which leaves too few pixels across the barcode in portrait (band maths PROVED, phone effect BELIEVED)

`nutrition-scan.js:159` asks for 1280 x 720 and `grab()` (lines 131-137) reads 90 % of the width, at most 960 px.
A phone held upright delivers the frame turned, 720 wide by 1280 high, so the band is **648 px** wide.
Measured here: ZXing needs about **2.5 px per module** (EAN-13 drawn sharp: 81 % of reads at 2.0, 100 % at 2.5; with a
slight blur 43 % at 2.0, 100 % at 2.5). An EAN-13 is 95 modules, so its bars must cover about 240 px, which is
**37 % of the frame width**. For a normal 31 mm barcode that puts the phone roughly 9 to 11 cm from the pack, at or
inside the closest focus of recent iPhone main cameras (about 15 to 20 cm on the Pro models). The likely result on the
owner's phone: the barcode is either sharp but too small, or big enough but out of focus, and "Looking for a barcode."
never ends.

Fix: ask for `width: { ideal: 1920 }, height: { ideal: 1080 }` and raise the 960 cap to about 1280. Upright that gives
a 972 px band, so the barcode needs 25 % of the width and the phone can sit about 1.5 times further away. The cost is
small: ZXing reads 25 rows of the band, and the grey conversion of 972 x 768 is under a megapixel six times a second.
The band can also be made less tall (a 1D code needs few rows) to win the cost back. **Test on the phone before and
after**; this is the single most likely reason a scan "does not work" on an iPhone.

### S4. The reader is saved only at install or by a scan with signal; the message promises more (PROVED)

`saveBarcodeReader()` runs only in `install` (`service-worker.js:114`). If that one download fails (weak signal, the
30 s limit), install still succeeds (proved in a sandbox: rejected, 404, 500 and redirected downloads all leave the
install fine and save nothing), and from then on only tapping Scan with a signal saves the reader. But
`nutrition-scan.js:100` tells the owner: "Open the app once with a signal so it's saved on this phone". Opening the
app does not save it.

Fix, either: (a) retry in the worker when the Nutrition page is opened, one cache lookup when it is already there:
in the `fetch` handler, `if (request.mode === 'navigate' && path === 'nutrition.html') event.waitUntil(saveBarcodeReader());`
or (b) change the words to "Tap Scan once with a signal ...". (a) is better: the promise in D145 ("a first scan in the
gym works offline") then holds after any online visit to Nutrition.

### S5. The frame canvas is resized on every frame (PROVED by reading; cost on iOS BELIEVED)

`nutrition-scan.js:136-137` assigns `frame.width` and `frame.height` six times a second. By the canvas rules every
assignment, even of the same number, throws the bitmap away and makes a new one. On iOS Safari canvas memory is
limited and freed lazily, so this is the classic slow leak in camera loops. Fix: assign only when the number changed
(`if (frame.width !== w) frame.width = w;`, same for height); `drawImage` covers the whole canvas anyway.

### S6. A camera that iOS takes away mid-scan is not noticed (BELIEVED)

Nothing listens for the video track's `ended` (or a long `mute`). When iOS interrupts capture without hiding the page
(a call banner, Siri, another app's camera in Split View, some returns from the background in a home-screen app), the
loop in `nutrition-scan.js:186-206` keeps reading the last frozen or black frame six times a second and the screen
still says "Looking for a barcode." Fix: on the track's `ended`, if this scan is still the running one, `stopCamera()`
and ask for a fresh stream once (or open the typed view with "The camera couldn't start ...").

---

## Optional

1. **bfcache.** `pagehide` stops the camera, and `resume` waits for `visibilitychange`. If Safari restores the page
   from its back/forward cache without that event, the scanner shows a dead picture. Add
   `window.addEventListener('pageshow', e => { if (e.persisted && resume) resume(); })`. BELIEVED; hard to reach in
   the home-screen app (no back gesture across pages while the sheet is open).
2. **An error inside `tick`** (for example `drawImage` throwing on a video in a bad state) ends the loop quietly with
   the camera still on until the owner leaves the view. Wrap the body in `try { ... } catch { code = null; }` so it
   reschedules. PROVED by reading; no way found to trigger it.
3. **`video.play()` refused** (`nutrition-scan.js:178-182`; iOS Low Power Mode can refuse autoplay): the code carries
   on and says "Looking for a barcode." over a black box. On a rejection that is not an abort, show a "Tap to start
   the camera" button that calls `video.play()`. BELIEVED.
4. **Words for a refused camera** (`nutrition-scan.js:104`): "allow the camera for this app in your phone's settings".
   A home-screen web app has no entry of its own in iOS Settings; the switch is Settings, Apps, Safari, Camera (Ask or
   Allow). Also, a home-screen app asks again on every launch, which the owner may take for a fault. BELIEVED; check
   on the phone, then change the words. This changes what the owner reads, so it is the owner's decision.
5. **`history.replaceState`** (`nutrition.js:144, 149, 2034`): older iOS versions asked for the camera again after the
   page's address changed. At most one extra prompt after switching Day and Progress. BELIEVED; watch for it on the phone.
6. **`steady()` skips empty frames**, so the two identical reads need not be next to each other; a read from ten
   seconds ago still counts as the first. Let the count lapse after about 1.5 s without that code. PROVED by reading
   (`nutrition-barcode.js:114-125`); low risk once M1 and S1 are in.
7. **Sideways video** (desktop, a phone held sideways): the band read is 90 % of the frame width, but the 4:3 box shows
   only the middle 75 %, so a code outside the picture on screen can be read. Harmless; narrow the band to what shows.
8. **After publishing, open** `https://albert-0cs.github.io/Workout-app/vendor/zxing-0.23.0.min.js` once. The repo has
   no `.nojekyll`; Jekyll leaves out only `vendor/bundle`, `vendor/cache`, `vendor/gems` and `vendor/ruby`, so the file
   should be served. BELIEVED. If it were missing, the app still installs (proved) and the scanner says the reader
   could not load.
9. **1D only, level only.** ZXing reads rows, so a barcode turned more than about 20 degrees is not read. The guide
   box already suggests level; one more line ("Keep the bars upright") would save a puzzled minute. Owner's decision.

---

## What was checked, and what is sound

### 1. The UPC-E mend (D143)

- **The vendored file is the published one. PROVED.** `vendor/zxing-0.23.0.min.js` is 362,150 bytes, SHA-256
  `3ede9415...0937ea6`, byte for byte the `umd/index.min.js` inside the npm tarball `@zxing/library-0.23.0.tgz`,
  whose SHA-1 (`cc1a341f...`) matches the registry's. The licence file equals the tarball's `LICENSE`. No source-map
  line at the end of the file (no stray 404).
- **The upstream bug is real. PROVED.** With the untouched file: no UPC-E is read with UPC-E alone or with all four
  formats, while EAN-13, UPC-A and EAN-8 drawn the same way read. `UPCEReader.decodeMiddle` returns a number (195)
  where `decodeRow` expects `{ rowOffset, resultString }`. `convertUPCEtoUPCA('04252614')` never returns:
  `StringBuilder.appendChars` loops on `offset < offset + len`, and Node died out of memory at a 64 MB heap.
- **No version escapes it. PROVED.** `UPCEReader.js` in 0.18.6, 0.19.1, 0.20.0, 0.21.3, 0.22.0 and 0.23.0 has all
  three defects (the number return, the endless loop, the 0x1 table entry); 0.17.1 has no UPC-E reader. 0.23.0 is the
  latest (2026-04-29).
- **The expansion is right. PROVED.** `expandUpcE` against an expansion written separately from the GS1 rules, all
  2,000,000 (number system, six digits) pairs, each with its check digit: 0 differences. Every last digit (0 to 2, 3,
  4, 5 to 9) and all ten check digits were read from drawings, drawn with an encoder written for this review.
- **The check digit is checked. PROVED.** The mended step hands back the 12-digit UPC-A and the shared row reader runs
  the standard check on it (the replaced `convertUPCEtoUPCA` is in fact never called by a read; replacing it is only
  a safety net against the endless loop).
- **EAN-13, EAN-8 and UPC-A whole codes are untouched. PROVED.** 18,000 drawings, both ways up: the mended four-format
  reader and a three-format reader gave the same answer every time, all right. They are affected only through M1 (a
  partly seen code that the EAN reader fails on can now come back as UPC-E).
- **The self-test guards what it claims, and no more. PROVED.** It gave false with a missing pattern table, with a
  digit step that answers nonsense, and for a reader without UPC-E; true on a second reader after the class was
  already mended. It reads one upright number-system-0 code, so it cannot see M1 or S2.
- **A simpler, safer path?** Not another version of this library (above). `zxing-wasm` 3.1.8 (MIT, 2026-11-24, built
  from the C++ ZXing, the reader behind the `barcode-detector` stand-in) has a 946 KB reader file, the "second choice"
  of D140; `@ericblade/quagga2` 1.14.1 (MIT, 159 KB) is pure JavaScript. Neither was run here (downloaded code was not
  executed), so their accuracy is BELIEVED, not measured. Recommendation: keep ZXing with M1 and S1 for now; they
  measured clean and change nothing else. If phone testing still shows wrong or missing reads, `zxing-wasm` drops into
  the same own-cache design.

### 2. The service worker's reader cache

Read whole, before and after (`git diff`), and run in a Node sandbox with stand-in caches and network (15 checks, all
passed), plus the builder's browser check. All PROVED:

- The reader is in `barcode-zxing-0.23.0`, never in the shell list; the shell version is a fingerprint of the shell
  list only (`tools/stamp-offline.cjs`), so the reader cannot change it.
- Install succeeds when the reader download rejects, answers 404 or 500, or comes through a redirect, and saves
  nothing in those cases. A stall is aborted after 30 s. The only cost is that a new version's takeover can wait up
  to 30 s longer, as the thumbnails already allow.
- An app update (new shell name) keeps the reader cache and does not fetch the reader again; a reader cache under
  another name is deleted on activate; caches without the app's prefix are left alone.
- Fetch: saved copy first with no network; a query string reads the same saved file; nothing saved and offline gives
  a network error (the page then shows the "couldn't load" message), never a saved error page; online it is fetched,
  answered and saved, and the next offline read works. 404, 500, 206 and redirected answers are passed on and never
  saved; opaque answers cannot occur (same origin only, line 153). A Range request and the licence file are left to
  the browser.
- The existing shell logic is unchanged: the new branch returns before it and touches none of its state.
- Browser check `s-barcode.cjs` on port 8153: all passed, including "filled in the background after install",
  "not in the shell cache", "fills the cache on first use" and "offline: the reader loads from its cache".
- One gap: S4.

### 3. The camera lifecycle

- **Every exit path stops the stream. PROVED** by reading and by `s-barcode.cjs` (live tracks counted after each): a
  read, Cancel, Back, Type the number, closing the sheet, Escape, the page hidden, `pagehide`; back in view asks for
  one fresh stream ("one live stream only: 1").
- **Leaving during start. PROVED by reading.** A ticket per start plus `mine()` (still this ticket, video still in the
  page, sheet open, page visible) is checked after the reader loads and after `getUserMedia` answers; a stream that
  arrives late is stopped at once (`nutrition-scan.js:164-168`). Two quick starts: the first sees a newer ticket and
  stops its own stream. The sheet's `close` bumps the ticket. A view swapped in by other code without `stopCamera()`
  is caught within one tick by `video.isConnected`.
- **Constraints.** `facingMode: { ideal: 'environment' }` with ideal sizes can never fail as over-constrained; audio
  is off. Sound. Resolution: S3.
- **`playsinline` and `muted`. PROVED.** Set as attributes at creation and as properties before `srcObject`
  (`muted` must be the property; it is).
- **CPU.** One shared canvas with `willReadFrequently`, one timer chain (never overlapping, since the next tick is
  set after the decode ends), the middle band only, at most 960 px wide: light. Two notes: S5 (resizing) and S3
  (the cap is too low for an upright phone).
- **Two identical reads.** Right against noise: on soft pictures single frames do come back wrong with a valid check
  digit (EAN-13 at 2 px per module with blur: 10 of 600), and those differ from frame to frame. Not enough against
  M1 and S1, where the wrong read repeats.
- **Not testable here (the phone):** the permission prompt in the home-screen app, the stream after switching apps,
  focus distance and read rate (S3), Low Power Mode (Optional 3).

### Commands run

- `node tools/verify-project.cjs` in the worktree: PASS (barcodes, 19 tests; all other suites pass).
- `node cdp.cjs s-barcode.cjs` with `APP_BASE_URL=http://127.0.0.1:8153/` (a scratch copy of `tools/serve.cjs` rooted
  at the worktree): all `ok`, exit 0. Server stopped afterwards; port closed.
- Review scripts (Node, in the session scratchpad, not in the repo):
  `C:\Users\alber\AppData\Local\Temp\claude\b0147d3e513e77ed\bb85dc41-3008-47b3-9b57-0433059b1454\scratchpad\scripts\`
  `a-upstream.cjs`, `a2-oom.cjs` (the upstream bug), `b-mend.cjs` (expansion, check digits, other formats, the guard),
  `c-false.cjs` (false reads, by variant), `strict.cjs` (the stricter mend tested), `d-quiet.cjs` (the margin check),
  `e-worker.cjs` (the worker sandbox), `f-resolution.cjs` and `g-strict-rate.cjs` (pixels per module),
  `h-examples.cjs` (the examples quoted above). The scratchpad can be cleared by a reboot; the code that matters is
  quoted in M1 and S1.

Limits of the proof: the barcodes were drawn, not photographed. The wrong reads in M1 and S1 come from the structure
of the codes (which bars exist), so real frames show them too, but the percentages on a real camera will differ.

---

## Decisions this reviewer made that change what the owner sees or does

None in the app: no code was changed.

One side effect of testing: running `s-barcode.cjs` rewrote its screenshots (`barcode-*.png`) in
`C:\Claude\.tools\browser-checks\` with fresh copies of the same screens.

Recommendations above that **would** change what the owner sees or does, if taken, and so are the owner's (or the lead's) to decide:

1. **M1: the camera would read UPC-E with number system 0 only.** A UPC-E starting with 1 would need typing. Such
   codes are outside the GS1 standard and are not expected on food packs.
2. **M1, the other way out: no UPC-E by camera at all** on the iPhone (typing still works).
3. **S1: a short code (EAN-8, UPC-E) must be fully in the picture with white on both sides** before it counts; a short
   code printed with almost no margin would need typing.
4. **S3: a sharper camera picture** (1920 x 1080 asked for); the phone can be held further from the pack.
5. **S4: either new words** ("Tap Scan once with a signal ...") **or the reader also saved when Nutrition is opened.**
6. **Optional 4 and 9: changed or added words** for a refused camera and for holding the bars upright.
