// The barcode scanner on the Nutrition tab's add sheet (step 2f, built 2026-12-05, changed in review 2026-12-08). Spec:
// "Nutrition - Food Database and Barcode" in the vault (D21, D140 onward, D160 onward). The codes' rules, the reader's
// mend, the band read and the problem words are pure, in nutrition-barcode.js.
//
// Scan opens the camera in the sheet. Frames are read about 6 times a second from the middle band, by the browser's own
// BarcodeDetector when it reads all four formats (Android Chrome), else by ZXing (vendor/, Apache-2.0), loaded only now
// and kept by the offline worker in a cache of its own, never in the app's shell. A code that reads the same twice in a
// row counts; the camera stops at once. Then: your own foods first (offline), then the online lookup, then the new food
// form with the code attached, so the next scan finds your food, offline too. Type the number is always there, and is
// what opens when the camera can't be used. The camera stops on success, on leaving the view, on closing the sheet,
// when the page is hidden and when the camera is taken away.
//
// The caller (nutrition.js) hands open() its context: foods(), showAmount(food), newFood({ barcode, note }),
// back(), and optionally settle() (the sheet's "not saved yet" guard is cleared), and the merge hooks: lookup(code)
// (the online lookup, nutritionOnline.scanLookup; without it, no online lookup), beforeLookup() (awaited at the Scan
// tap, for the privacy notice; false means no online lookup for this scan) and found(food, gtin) (where a food the
// lookup found goes: the food search's check screen; without it, newFood with the code and the plain line), and
// onlineOff() (true when brand search is off: no lookup, and a line saying so; security pass). The contract is written
// out in planning/PROGRESSION_HANDOFF.md. Uses window.foodTab (nutrition.js) for the sheet; every text goes on screen
// as textContent.
(() => {
  'use strict';

  const B = window.nutritionBarcode;
  const sheet = document.querySelector('[data-sheet]');
  if (!B || !sheet) return;

  // ---------- the reader ----------
  let libraryLoad = null;
  // Loads vendor/zxing-<version>.min.js once, when it is first needed. Offline, the worker answers from its own cache.
  function loadLibrary() {
    if (window.ZXing?.MultiFormatReader) return Promise.resolve(window.ZXing);
    if (libraryLoad) return libraryLoad;
    libraryLoad = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = B.library.file;
      script.async = true;
      script.dataset.barcodeLibrary = B.library.version;
      const fail = error => {
        clearTimeout(timer);
        script.remove();
        libraryLoad = null;
        reject(error);
      };
      const timer = setTimeout(() => fail(new Error('The barcode reader took too long to load.')), 20000);
      script.addEventListener('load', () => {
        clearTimeout(timer);
        if (window.ZXing?.MultiFormatReader) resolve(window.ZXing); else fail(new Error('The barcode reader did not start.'));
      });
      script.addEventListener('error', () => fail(new Error('The barcode reader could not be loaded.')));
      document.head.append(script);
    });
    return libraryLoad;
  }

  // Gives { kind: 'native' | 'zxing', decode(canvas) } where decode gives a code read by nutritionBarcode.read, or null.
  let decoderMade = null;
  async function makeDecoder() {
    if (typeof window.BarcodeDetector === 'function') {
      try {
        const supported = await window.BarcodeDetector.getSupportedFormats();
        if (B.formats.every(format => supported.includes(format))) {
          const detector = new window.BarcodeDetector({ formats: B.formats });
          return { kind: 'native', decode: async canvas => {
            const found = await detector.detect(canvas);
            return found.map(item => B.read(String(item.rawValue ?? ''), item.format)).find(code => code.ok) ?? null;
          } };
        }
      } catch {
        // Fall back to ZXing.
      }
    }
    const Z = await loadLibrary();
    const readerFor = formats => {
      const hints = new Map();
      hints.set(Z.DecodeHintType.POSSIBLE_FORMATS, formats.map(name => Z.BarcodeFormat[name]));
      const made = new Z.MultiFormatReader();
      made.setHints(hints);
      return made;
    };
    let reader = readerFor(['EAN_13', 'EAN_8', 'UPC_A', 'UPC_E']);
    // D143: ZXing 0.23.0's UPC-E reader reads nothing as published. It is mended inside the reader made above (strictly:
    // number system 0, the whole end guard and its margin) and must then read a UPC-E drawn in memory; if not (a
    // different build), UPC-E is left out of the camera, and typing the number still reads it.
    if (!B.fixZxingUpcE(reader, Z)) reader = readerFor(['EAN_13', 'EAN_8', 'UPC_A']);
    // A short code counts only with white on both sides (D163), in decodeZxing.
    return { kind: 'zxing', decode: canvas => B.decodeZxing(reader, Z, new Z.HTMLCanvasElementLuminanceSource(canvas)) };
  }
  const decoder = () => {
    decoderMade ??= makeDecoder().catch(error => { decoderMade = null; throw error; });
    return decoderMade;
  };

  // ---------- the camera ----------
  // The scan running now, or null: { video, stream, timer, ticket }.
  let running = null;
  let ticketCount = 0;
  function stopCamera() {
    if (!running) return;
    const { video, stream, timer } = running;
    running = null;
    clearTimeout(timer);
    for (const track of stream?.getTracks() ?? []) track.stop();
    if (video) {
      video.pause?.();
      video.srcObject = null;
    }
  }

  // The middle band of the frame (where the guide is; nutritionBarcode.band) onto a canvas the reader reads. The canvas
  // is resized only when the size changes: every resize makes a new bitmap, which iOS frees slowly.
  const frame = document.createElement('canvas');
  const frameContext = frame.getContext('2d', { willReadFrequently: true });
  function grab(video) {
    const part = B.band(video.videoWidth, video.videoHeight);
    if (!part) return false;
    if (frame.width !== part.w) frame.width = part.w;
    if (frame.height !== part.h) frame.height = part.h;
    frameContext.drawImage(video, part.sx, part.sy, part.sw, part.sh, 0, 0, part.w, part.h);
    return true;
  }

  // Starts the camera into video and reads frames until a code counts. onCode(code) once; onProblem(error) if it can't;
  // onEnded() if the camera is taken away while it runs (a call, another app's camera).
  async function startCamera(video, { onCode, onProblem, onReady, onEnded }) {
    stopCamera();
    const ticket = ++ticketCount;
    const mine = () => ticket === ticketCount && video.isConnected && sheet.open && document.visibilityState !== 'hidden';
    let made;
    try {
      made = await decoder();
    } catch (error) {
      if (ticket === ticketCount) onProblem({ name: 'LibraryError', error });
      return;
    }
    if (!mine()) return;
    const media = navigator.mediaDevices;
    if (!media?.getUserMedia) { onProblem({ name: 'NoApi' }); return; }
    let stream;
    try {
      // 1920 x 1080 (D164): upright, the band is then about 970 px wide, so the phone can be held further from the pack.
      stream = await media.getUserMedia({ audio: false, video: { facingMode: { ideal: 'environment' }, width: { ideal: 1920 }, height: { ideal: 1080 } } });
    } catch (error) {
      if (ticket === ticketCount) onProblem(error);
      return;
    }
    if (!mine()) {
      // The view was left while the phone asked: never leave the camera on.
      for (const track of stream.getTracks()) track.stop();
      return;
    }
    const track = stream.getVideoTracks()[0];
    if (!track) {
      for (const each of stream.getTracks()) each.stop();
      onProblem({ name: 'NoCamera' });
      return;
    }
    running = { video, stream, timer: 0, ticket };
    // Our own stop() fires no 'ended'; this is the camera taken away from under the page.
    track.addEventListener('ended', () => {
      if (running?.ticket !== ticket) return;
      stopCamera();
      onEnded();
    });
    video.muted = true;
    video.playsInline = true;
    video.srcObject = stream;
    try {
      await video.play();
    } catch {
      // autoplay with muted and playsinline normally plays; frames are still read if it does.
    }
    if (running?.ticket !== ticket) return;
    onReady(made.kind);
    const same = B.steady();
    const tick = async () => {
      if (running?.ticket !== ticket) return;
      if (!mine()) { stopCamera(); return; }
      let code = null;
      try {
        if (video.readyState >= 2 && grab(video)) code = await made.decode(frame);
      } catch {
        code = null; // a frame that can't be read; the next one may
      }
      if (running?.ticket !== ticket) return;
      // Under a finger the sheet may be on its way out: nothing read now counts, so nothing is looked up (security pass, C1).
      if (window.sheetMotion?.held(sheet)) code = null;
      const counted = same.push(code);
      if (counted && window.sheetMotion?.leaving(sheet)) {
        // Read while the sheet was on its way out: it counts only if the sheet is brought back.
        await window.sheetMotion.settled(sheet);
        if (running?.ticket !== ticket) return;
        if (!mine()) { stopCamera(); return; }
      }
      if (counted) {
        stopCamera();
        onCode(counted);
        return;
      }
      running.timer = setTimeout(tick, B.settings.frameMs);
    };
    running.timer = setTimeout(tick, B.settings.frameMs);
  }

  // Never leave the camera on behind the app: stop when the page is hidden or left; the scanner view starts it again
  // when the page is back (WebKit can freeze a stream after switching apps, so a fresh one is asked for).
  let resume = null;
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'hidden') { if (running) stopCamera(); return; }
    const again = resume;
    if (again) again();
  });
  window.addEventListener('pagehide', stopCamera);
  window.addEventListener('pageshow', event => { if (event.persisted && resume && !running) resume(); });
  sheet.addEventListener('close', () => { stopCamera(); resume = null; ticketCount++; });

  // ---------- the views ----------
  let lookupCount = 0;
  let openCount = 0;
  async function open(ctx) {
    const T = window.foodTab;
    if (!T) return;
    const { h, show, top, actions, field, numberInput } = T;
    const settle = () => ctx.settle?.();
    const ticket = ++openCount;

    // The privacy notice (D20), at the Scan tap, when the caller has one (the food search, wired at merge). It may show
    // its own view; false means no online lookup for this scan (your own foods still work).
    let allowed = true;
    if (typeof ctx.beforeLookup === 'function') {
      try {
        allowed = (await ctx.beforeLookup()) !== false;
      } catch {
        allowed = false;
      }
      await window.sheetMotion?.settled(sheet);   // on its way out: wait, it may come back
      if (ticket !== openCount || !sheet.open) return;
    }
    // Only the caller's lookup (since the merge with the food search, D171; the stand-in global is gone).
    const api = allowed && typeof ctx.lookup === 'function' ? { lookupBarcode: ctx.lookup } : null;
    // Online lookup turned off (brand search off, security pass 2026-12-18): a line on the scan and typed views says
    // so, and an unknown code opens the new food form with a note saying only your own foods were checked.
    const off = !api && typeof ctx.onlineOff === 'function' && ctx.onlineOff() === true;
    const offLine = () => (off ? h('p', { class: 'note', 'data-scan-online-off': true,
      text: 'Online lookup is off, so only your own foods are checked. A new food opens a form to type it in. Brand search in the menu turns it back on.' }) : null);

    // Your own foods first, then the online lookup, then the new food form (or the caller's check screen).
    // typed: the code was typed, so the waiting view keeps the typed view's title.
    async function handle(code, typed = false) {
      stopCamera();
      resume = null;
      const mine = ++lookupCount;
      const own = B.findOwn(ctx.foods(), code);
      if (own) {
        settle();
        ctx.showAmount(own);
        T.toast(`Found in your foods: ${own.name}.`);
        return;
      }
      const online = typeof api?.lookupBarcode === 'function';
      let waiting = null;
      if (online) {
        waiting = h('p', { class: 'note', role: 'status', 'data-barcode-looking': true, text: `Looking up ${B.show(code.gtin)}…` });
        show(top(typed ? 'Type the barcode' : 'Scan barcode', () => { lookupCount++; ctx.back(); }), waiting);
      }
      const outcome = await B.lookup(code.lookup, api);
      // Left while it looked (Back, Done, another view): its answer is dropped.
      await window.sheetMotion?.settled(sheet);
      if (mine !== lookupCount || !sheet.open || (waiting && !waiting.isConnected)) return;
      settle();
      // The scanned code is the one kept, whatever code the service files the product under (review 1, M4).
      if (outcome.status === 'found' && typeof ctx.found === 'function') ctx.found(outcome.food, code.gtin);
      else ctx.newFood({ barcode: code.gtin, note: B.outcomeNote(off ? { status: 'off' } : outcome) });
    }

    function scanView() {
      settle();
      const video = h('video', { class: 'scan-video', playsinline: true, muted: true, autoplay: true, 'aria-hidden': 'true', 'data-scan-video': true });
      const status = h('p', { class: 'note scan-status', role: 'status', 'data-scan-status': true, text: 'Starting the camera…' });
      const credit = h('p', { class: 'note scan-credit', hidden: true, 'data-scan-credit': true, text: 'Barcode reading by ZXing, under the Apache License 2.0.' });
      const leave = () => { stopCamera(); resume = null; ctx.back(); };
      show(top('Scan barcode', leave),
        h('div', { class: 'scan-box', 'data-scan-box': true }, video, h('div', { class: 'scan-guide', 'aria-hidden': 'true' })),
        status,
        h('p', { class: 'note', text: 'Hold the barcode level, inside the frame. Your own foods are checked first, so foods you saved work offline.' }),
        offLine(),
        credit,
        actions(h('div', { class: 'scan-actions' },
          h('button', { class: 'button', type: 'button', text: 'Type the number', 'data-scan-type': true, onclick: () => { stopCamera(); resume = null; typeView(); } }),
          h('button', { class: 'button', type: 'button', text: 'Cancel', 'data-scan-cancel': true, onclick: leave }))));
      let restarted = false;
      const problem = error => {
        if (!video.isConnected) return;
        resume = null;
        typeView(B.problemText(error?.name));
      };
      const start = () => startCamera(video, {
        onReady: kind => {
          status.textContent = 'Looking for a barcode.';
          credit.hidden = kind !== 'zxing';
        },
        onCode: code => handle(code),
        onProblem: problem,
        // The camera taken away: ask once for a fresh one, then say so.
        onEnded: () => {
          if (!video.isConnected) return;
          if (restarted) { problem({ name: 'Ended' }); return; }
          restarted = true;
          status.textContent = 'Starting the camera…';
          start();
        },
      });
      resume = () => { if (video.isConnected && sheet.open) start(); else resume = null; };
      start();
    }

    // The typed fallback: always one tap away, and what opens when the camera can't be used (problem: why). Find runs
    // outside the sheet's write lock, so a slow lookup never blocks a Log tap elsewhere (review 1, M2).
    function typeView(problem = null, typed = '', error = null) {
      const input = numberInput(typed, 'numeric', { 'data-barcode-input': true, maxlength: 24, enterkeyhint: 'search', autocapitalize: 'off', spellcheck: 'false' });
      const find = () => {
        const code = B.read(input.value);
        if (!code.ok) { typeView(problem, input.value, code.error); return; }
        handle(code, true);
      };
      input.addEventListener('keydown', event => { if (event.key === 'Enter') { event.preventDefault(); find(); } });
      show(top('Type the barcode', problem ? ctx.back : scanView),
        problem ? h('p', { class: 'note is-warning', role: 'alert', 'data-scan-problem': true, text: problem }) : null,
        field('Barcode number', input, error),
        h('p', { class: 'note', text: 'The 8, 12 or 13 digits under the bars.' }),
        offLine(),
        problem ? h('button', { class: 'button', type: 'button', text: 'Try the camera again', 'data-scan-retry': true, onclick: scanView }) : null,
        actions(h('button', { class: 'button button-primary big', type: 'button', text: 'Find', 'data-barcode-find': true, onclick: find })));
      input.focus();
    }

    scanView();
  }

  window.foodScan = Object.freeze({ open, stop: stopCamera, running: () => Boolean(running) });
})();
