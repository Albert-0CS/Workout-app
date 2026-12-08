// Barcodes for the Nutrition tab (step 2f, built 2026-12-05): pure functions, no page and no storage, so Node can test
// them (node tools/test-barcode.cjs). Spec: "Nutrition - Food Database and Barcode" in the vault (D21, D140 onward).
//
// Four formats only: EAN-13, EAN-8, UPC-A and UPC-E. A code is checked (its last digit), then kept in one form, the
// GS1 GTIN-13 form: 13 digits, left-padded with zeros. So UPC-A 036000291452 is 0036000291452, EAN-8 40170725 is
// 0000040170725, and UPC-E 04252614 is first expanded to UPC-A 042100005264, then 0042100005264. The same product read
// as EAN-13 or as UPC-A, scanned or typed, always gives the same 13 digits, and that is what a food's `barcode` holds.
//
// The online lookup is not here: nutrition-scan.js calls `window.nutritionLookup.lookupBarcode(code)` (built with the
// food search, 2e) through lookup() below, which turns whatever it answers into one of five outcomes.
(root => {
  'use strict';

  // The names BarcodeDetector uses; ZXing's names (EAN_13 ...) are lowered to these.
  const formats = ['ean_13', 'ean_8', 'upc_a', 'upc_e'];
  const lengths = { ean_13: 13, ean_8: 8, upc_a: 12, upc_e: 8 };

  // The vendored reader for browsers without BarcodeDetector (iOS Safari). Its file name and its cache name carry its
  // version, so a new version is a new file and a new cache (service-worker.js holds the same two names).
  const library = { version: '0.23.0', file: 'vendor/zxing-0.23.0.min.js', cache: 'barcode-zxing-0.23.0' };

  const settings = {
    sameReads: 2,        // a code must read the same this many times in a row to count
    frameMs: 160,        // about 6 frames a second
    lookupMs: 15000,     // the lookup's own limit is 8 s (2e); this only stops a lookup that never answers
    messageLength: 200,  // the longest message from the lookup shown as it is
    sameWithinMs: 1500,  // the second read must come this soon after the first (review 2, optional 6)
    bandMostPx: 1280,    // the widest band read (D164: from 960, with the camera asked for 1920 x 1080)
    quietModules: 5.5,   // white needed each side of a short code (EAN-8, UPC-E) before it counts (D163)
  };

  const digitsOnly = text => /^\d+$/.test(text);

  // The GS1 check digit for the digits before it (EAN-13, EAN-8, UPC-A and an expanded UPC-E all use it): from the
  // right, weights 3, 1, 3, 1 ...
  function checkDigit(body) {
    let sum = 0;
    for (let i = 0; i < body.length; i++) sum += Number(body[body.length - 1 - i]) * (i % 2 === 0 ? 3 : 1);
    return String((10 - (sum % 10)) % 10);
  }
  const checks = code => digitsOnly(code) && code.length >= 2 && checkDigit(code.slice(0, -1)) === code.slice(-1);

  // UPC-E (8 digits: number system 0, six digits, the check digit) to the UPC-A it stands for (12 digits), or null.
  // The check digit is UPC-A's, so it is kept as it is and checked on the expanded code. Number system 0 only (D160):
  // GS1 issues zero-suppressed codes for it alone, and number system 1's odd and even table is EAN-13's left half, so
  // half an EAN-13 would read as a "UPC-E".
  function expandUpcE(code) {
    if (typeof code !== 'string' || !/^0\d{7}$/.test(code)) return null;
    const ns = code[0];
    const [d1, d2, d3, d4, d5, d6] = code.slice(1, 7);
    const check = code[7];
    let body;
    if (d6 <= '2') body = `${d1}${d2}${d6}0000${d3}${d4}${d5}`;
    else if (d6 === '3') body = `${d1}${d2}${d3}00000${d4}${d5}`;
    else if (d6 === '4') body = `${d1}${d2}${d3}${d4}00000${d5}`;
    else body = `${d1}${d2}${d3}${d4}${d5}0000${d6}`;
    return `${ns}${body}${check}`;
  }

  // Every UPC-E (8 digits) that expands to this UPC-A (12 digits), or [] when none does. Some UPC-A have more than one (for
  // example 0ab0000000c from "ab00000c" and "ab00003c"); the first is the usual one.
  function upcEForms(upcA) {
    if (typeof upcA !== 'string' || !/^0\d{11}$/.test(upcA)) return [];
    const m = upcA.slice(1, 6);
    const p = upcA.slice(6, 11);
    const c = upcA[11];
    const tries = [`${m[0]}${m[1]}${p[2]}${p[3]}${p[4]}${m[2]}`, `${m[0]}${m[1]}${m[2]}${p[3]}${p[4]}3`, `${m.slice(0, 4)}${p[4]}4`, `${m}${p[4]}`];
    return [...new Set(tries.map(six => `0${six}${c}`).filter(code => expandUpcE(code) === upcA))];
  }
  // The reverse of expandUpcE: the usual UPC-E for a UPC-A, or null when it has none.
  const compressUpcE = upcA => upcEForms(upcA)[0] ?? null;

  // One way to read a string of digits as a format. Gives { format, gtin, lookup } or null.
  // lookup: the code sent to the online lookup: as scanned (Open Food Facts takes 8, 12 and 13 digits and normalises a
  // UPC-A itself), except a UPC-E, sent as its UPC-A, since 8 digits there would be taken for an EAN-8.
  function asFormat(digits, format) {
    if (format === 'ean_13' && digits.length === 13 && checks(digits)) return { format, gtin: digits, lookup: digits };
    if (format === 'upc_a') {
      // A reader may give a UPC-A as 13 digits with a leading 0.
      const twelve = digits.length === 13 && digits[0] === '0' ? digits.slice(1) : digits;
      if (twelve.length === 12 && checks(twelve)) return { format, gtin: `0${twelve}`, lookup: twelve };
    }
    if (format === 'ean_8' && digits.length === 8 && checks(digits)) return { format, gtin: `00000${digits}`, lookup: digits };
    if (format === 'upc_e' && digits.length === 8) {
      const upcA = expandUpcE(digits);
      if (upcA && checks(upcA)) return { format, gtin: `0${upcA}`, lookup: upcA };
    }
    // A reader may give a UPC-E already expanded to its UPC-A (the ZXing fix below does, D143).
    if (format === 'upc_e' && digits.length === 12 && /^0/.test(digits) && checks(digits)) return { format, gtin: `0${digits}`, lookup: digits };
    return null;
  }

  // A scanned or typed code. format: the reader's format name ('ean_13', 'EAN_13', ...), or null for typed digits.
  // Gives { ok: true, gtin, lookup, format, also } or { ok: false, error }. also: the other 13-digit forms the same
  // typed digits may stand for (8 digits can be an EAN-8 and a UPC-E at once); My foods is searched for those too.
  // Typed: spaces and hyphens are ignored; 13 digits are an EAN-13, 12 a UPC-A, 8 an EAN-8 or else a UPC-E.
  function read(text, format = null) {
    if (typeof text !== 'string') return { ok: false, error: 'Type the barcode number.' };
    const scanned = format !== null && format !== undefined;
    const name = scanned ? String(format).toLowerCase().replace(/-/g, '_') : null;
    if (scanned && !formats.includes(name)) return { ok: false, error: 'Only food barcodes can be read: EAN-13, EAN-8, UPC-A and UPC-E.' };
    const digits = scanned ? text.trim() : text.replace(/[\s-]/g, '');
    if (!digits) return { ok: false, error: 'Type the barcode number.' };
    if (!digitsOnly(digits) || !(scanned ? [lengths[name], name === 'upc_a' ? 13 : name === 'upc_e' ? 12 : 0] : [8, 12, 13]).includes(digits.length)) {
      return { ok: false, error: 'Type the 8, 12 or 13 digits under the bars.' };
    }
    // All zeros passes the check digit but is never a product.
    if (/^0+$/.test(digits)) return { ok: false, error: 'That number doesn\'t look right. Check the last digit.' };
    const ways = scanned ? [name] : digits.length === 13 ? ['ean_13'] : digits.length === 12 ? ['upc_a'] : ['ean_8', 'upc_e'];
    const found = ways.map(way => asFormat(digits, way)).filter(Boolean);
    if (!found.length) return { ok: false, error: 'That number doesn\'t look right. Check the last digit.' };
    const [first, ...rest] = found;
    const also = [...rest.map(way => way.gtin), ...otherForms(first.gtin)];
    return { ok: true, ...first, also: [...new Set(also)].filter(gtin => gtin !== first.gtin) };
  }

  // The other 13-digit forms one pack's code can be kept under (D161): some 8 digits check both as an EAN-8 and as a
  // UPC-E, so a pack typed as one and scanned as the other must still find the same food. From a UPC-A (a 13-digit form
  // starting 0), each UPC-E it comes from whose 8 digits also check as an EAN-8; from an EAN-8 (starting 00000), the
  // UPC-A its 8 digits stand for as a UPC-E, when that checks.
  function otherForms(gtin) {
    const out = [];
    if (gtin.startsWith('00000')) {
      const upcA = expandUpcE(gtin.slice(5));
      if (upcA && checks(upcA)) out.push(`0${upcA}`);
    }
    if (gtin.startsWith('0')) for (const eight of upcEForms(gtin.slice(1))) if (checks(eight)) out.push(`00000${eight}`);
    return out.filter(form => form !== gtin && !/^0+$/.test(form));
  }

  // Groups the 13 digits for reading aloud and on screen: "5 000159 407236".
  const show = gtin => (typeof gtin === 'string' && /^\d{13}$/.test(gtin) ? `${gtin[0]} ${gtin.slice(1, 7)} ${gtin.slice(7)}` : String(gtin ?? ''));
  const isGtin = value => typeof value === 'string' && /^\d{13}$/.test(value) && checks(value) && !/^0+$/.test(value);

  // Your own food for a code, or null: the one with that barcode, or one of `also`; of several, the one used last (then
  // changed last). foods: as read (they passed their check).
  function findOwn(foods, code) {
    if (!code?.ok || !Array.isArray(foods)) return null;
    const wanted = [code.gtin, ...(code.also ?? [])];
    const time = value => (typeof value === 'string' ? Date.parse(value) || 0 : 0);
    const matches = foods.filter(food => food && typeof food.barcode === 'string' && wanted.includes(food.barcode));
    matches.sort((a, b) => wanted.indexOf(a.barcode) - wanted.indexOf(b.barcode) || time(b.lastUsedAt) - time(a.lastUsedAt) || time(b.updatedAt) - time(a.updatedAt));
    return matches[0] ?? null;
  }

  // Two reads in a row of the same code count; a different code starts again. A frame with nothing read is skipped, but
  // a first read older than settings.sameWithinMs no longer counts. now: the time in ms (Date.now() when left out).
  function steady(need = settings.sameReads) {
    let last = null;
    let count = 0;
    let at = 0;
    return {
      push(code, now = Date.now()) {
        if (!code?.ok) return null;
        if (code.gtin === last && now - at <= settings.sameWithinMs) count++; else { last = code.gtin; count = 1; }
        at = now;
        return count >= need ? code : null;
      },
      reset() { last = null; count = 0; at = 0; },
    };
  }

  // The part of a camera frame the reader reads (D146, D164): the middle band, 90 % of the width and 40 % of the height
  // (a little more than the guide shows), scaled to at most settings.bandMostPx wide. Gives the source rectangle and the
  // canvas size, or null for a frame with no size yet.
  function band(width, height) {
    if (!(width > 0 && height > 0)) return null;
    const sx = Math.round(width * 0.05);
    const sw = width - 2 * sx;
    const sy = Math.round(height * 0.3);
    const sh = height - 2 * sy;
    const scale = Math.min(1, settings.bandMostPx / sw);
    return { sx, sy, sw, sh, w: Math.max(1, Math.round(sw * scale)), h: Math.max(1, Math.round(sh * scale)) };
  }

  // What went wrong with the camera, in words, by the error's name (D148).
  function problemText(name) {
    if (name === 'LibraryError') return 'The barcode reader couldn\'t load. Open Nutrition once with a signal so it\'s saved on this phone, or type the barcode.';
    if (['NoCamera', 'NotFoundError', 'DevicesNotFoundError', 'OverconstrainedError'].includes(name)) return 'No camera was found. Type the barcode instead.';
    if (name === 'NoApi') return 'The camera can\'t be used in this browser. Type the barcode instead.';
    if (['NotAllowedError', 'SecurityError', 'PermissionDeniedError'].includes(name)) {
      return 'Camera access is off. You can type the barcode instead, or allow it in Settings, Apps, Safari, Camera.';
    }
    return 'The camera couldn\'t start. It may be in use by another app. Type the barcode instead, or try again.';
  }

  // The online lookup, through one adapter: api.lookupBarcode(code) answers { status: 'found', food } |
  // { status: 'not-found' } | { status: 'offline' } | { status: 'error', message }. Gives one of those, or
  // { status: 'unavailable' } when there is no lookup (or it answers something else). Never throws.
  async function lookup(code, api, ms = settings.lookupMs) {
    const run = api && typeof api.lookupBarcode === 'function' ? api.lookupBarcode : null;
    if (!run) return { status: 'unavailable' };
    let timer;
    let answer;
    try {
      answer = await Promise.race([
        Promise.resolve().then(() => run.call(api, code)),
        new Promise(resolve => { timer = setTimeout(resolve, ms, { status: 'error', message: null, late: true }); }),
      ]);
    } catch (error) {
      return { status: 'error', message: null };
    } finally {
      clearTimeout(timer);
    }
    const status = answer && typeof answer === 'object' ? answer.status : null;
    if (status === 'found') {
      const food = answer.food;
      return food && typeof food === 'object' && !Array.isArray(food) ? { status, food } : { status: 'error', message: null };
    }
    if (status === 'not-found' || status === 'offline') return { status };
    if (status === 'error') {
      const message = typeof answer.message === 'string' ? answer.message.trim() : '';
      return { status, message: message && message.length <= settings.messageLength ? message : null };
    }
    return { status: 'unavailable' };
  }

  // The new food form's starting values (all text, as typed) from a food the lookup found. Anything missing or odd is
  // left blank for you to fill; the form checks everything again on Save.
  function formDraft(found) {
    const f = found && typeof found === 'object' ? found : {};
    const text = (value, most = 120) => (typeof value === 'string' ? value.trim().slice(0, most) : '');
    const number = value => (typeof value === 'number' && Number.isFinite(value) && value >= 0 ? String(Math.round(value * 10) / 10) : '');
    const n = f.nutrients && typeof f.nutrients === 'object' ? f.nutrients : {};
    const base = ['g', 'ml', 'serving'].includes(f.base) ? f.base : 'g';
    const servings = (Array.isArray(f.servings) ? f.servings : [])
      .filter(serving => serving && typeof serving === 'object' && text(serving.label))
      .slice(0, 5)
      .map(serving => ({ label: text(serving.label), size: base === 'serving' ? '' : number(serving.size) }));
    return { name: text(f.name), brand: text(f.brand), base, kcal: number(n.kcal), protein: number(n.protein), carbs: number(n.carbs), fat: number(n.fat),
      servings: servings.length ? servings : [{ label: '', size: '' }] };
  }

  // What the new food form says about the code, by the lookup's outcome. Every line is plain text.
  function outcomeNote(outcome) {
    switch (outcome?.status) {
      case 'found': return 'From Open Food Facts, entered by its contributors. Check the numbers against the label.';
      case 'not-found': return 'This barcode isn\'t in Open Food Facts. Add the food once, and the next scan finds it.';
      case 'offline': return 'No signal, so only your own foods were checked. Add the food once, and the next scan finds it, offline too.';
      case 'error': return outcome.message || 'Open Food Facts didn\'t answer. Add the food yourself, or go back and try again.';
      default: return 'Add the food once, and the next scan of this barcode finds it, offline too.';
    }
  }

  // ---------- ZXing 0.23.0's UPC-E reader, mended (D143, changed in review 2026-12-08) ----------
  // The published UPC-E reader has three defects (all of 0.18.6 to 0.23.0 have them): its middle step hands the shared
  // row reader a number where an object is expected and loses the number system and check digit, so no UPC-E is ever
  // read; its UPC-E to UPC-A step works on character codes instead of digits and runs out of memory if called; and its
  // number-system-1 table ends in 0x1 where 0x1A belongs. The shared row reader also never uses UPC-E's own end guard.
  // The mend below replaces the middle step with one as strict as Java ZXing's: number system 0 only, its own table,
  // six digits of about the same width, the whole six-module end guard and a white margin as wide as the guard.
  // Nothing else in the library is touched; the vendored file is never edited.
  //
  // upcEForZxing stands in for the UPC-E to UPC-A step (a read never calls it; it guards against the endless loop):
  // text is number system 0, six digits and the check digit (or no check digit). Gives the UPC-A (12 digits, or 11
  // without a check digit); for anything else, 12 digits whose check fails, so ZXing drops the read.
  function upcEForZxing(text) {
    const s = typeof text === 'string' ? text : String(text ?? '');
    const refused = '000000000001';
    if (/^0\d{7}$/.test(s)) return expandUpcE(s) ?? refused;
    if (/^0\d{6}$/.test(s)) return expandUpcE(`${s}0`)?.slice(0, 11) ?? refused;
    return refused;
  }

  // UPC-E's odd and even pattern for number system 0, by check digit (G, even, is 1), from GS1; written here rather
  // than read from the library's table.
  const upcEParity = [0x38, 0x34, 0x32, 0x31, 0x2C, 0x26, 0x23, 0x2A, 0x29, 0x25];

  // The bars of a UPC-E (1 a bar module, 0 a space), from the GS1 patterns: for the reader's self-check below.
  function upcEBars(code) {
    const L = ['0001101', '0011001', '0010011', '0111101', '0100011', '0110001', '0101111', '0111011', '0110111', '0001011'];
    const G = L.map(p => [...p].map(b => (b === '1' ? '0' : '1')).reverse().join(''));
    const parity = upcEParity[code[7]];
    return `101${[...code.slice(1, 7)].map((d, i) => ((parity >> (5 - i)) & 1 ? G : L)[d]).join('')}010101`;
  }

  // Mends the UPC-E reader inside a ZXing MultiFormatReader whose hints include UPC_E (the reader's class is not
  // exported, so it is found among the reader's own readers), then reads a UPC-E drawn in memory to prove it. Z: the
  // ZXing library. Gives true when the reader reads UPC-E (then a UPC-E comes out as its UPC-A, 12 digits, with the
  // format UPC_E); false means leave UPC-E out of the reader's formats.
  function fixZxingUpcE(reader, Z) {
    const seen = new Set();
    const find = node => {
      if (!node || typeof node !== 'object' || seen.has(node)) return null;
      seen.add(node);
      try {
        if (typeof node.getBarcodeFormat === 'function' && node.getBarcodeFormat() === Z.BarcodeFormat.UPC_E) return node;
      } catch {
        // not a reader with a fixed format
      }
      for (const child of Array.isArray(node.readers) ? node.readers : []) {
        const found = find(child);
        if (found) return found;
      }
      return null;
    };
    const UpcE = find(reader)?.constructor;
    if (!UpcE || typeof UpcE.decodeDigit !== 'function' || typeof UpcE.findGuardPattern !== 'function' || !UpcE.L_AND_G_PATTERNS || !UpcE.MIDDLE_END_PATTERN) return false;
    try {
      UpcE.convertUPCEtoUPCA = upcEForZxing;
      // The six digits, then the check digit from their odd and even pattern. The shared row reader then looks for the
      // usual end guard (bar, space, bar) after the offset given back, so that offset skips the first space and bar of
      // UPC-E's end guard; the guard itself and its margin are checked here first. The check digit is checked by the
      // shared row reader on the UPC-A given back.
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
        // The whole end guard (space, bar, space, bar, space, bar) where the sixth digit ends, then a white margin as
        // wide as the guard, as Java ZXing asks.
        const guard = UpcE.findGuardPattern(row, offset, true, UpcE.MIDDLE_END_PATTERN, new Int32Array(6));
        if (guard[0] !== row.getNextUnset(offset) || guard[0] - offset > 1) throw notFound();
        const guardWidth = guard[1] - guard[0];
        if (guard[1] + guardWidth >= end || !row.isRange(guard[1], guard[1] + guardWidth, false)) throw notFound();
        const digit = (least + most) / 2;
        if (guardWidth > (digit * 6) / 7 * 1.3 + 1 || guardWidth < (digit * 6) / 7 * 0.7 - 1) throw notFound();
        const check = upcEParity.indexOf(parity);
        if (check < 0) throw notFound();
        const upcA = expandUpcE(`0${digits}${check}`);
        if (!upcA) throw notFound();
        return { rowOffset: row.getNextUnset(row.getNextSet(offset)), resultString: upcA };
      };
      // The proof: a UPC-E drawn in memory must read as its UPC-A.
      const bars = upcEBars('04252614');
      const unit = 2;
      const width = bars.length * unit + 40;
      const height = 8;
      const pixels = new Uint8ClampedArray(width * height).fill(255);
      for (let y = 0; y < height; y++) [...bars].forEach((bit, i) => { if (bit === '1') pixels.fill(0, y * width + 20 + i * unit, y * width + 20 + (i + 1) * unit); });
      const result = reader.decodeWithState(new Z.BinaryBitmap(new Z.HybridBinarizer(new Z.RGBLuminanceSource(pixels, width, height))));
      reader.reset();
      return result.getBarcodeFormat() === Z.BarcodeFormat.UPC_E && result.getText() === '042100005264';
    } catch {
      return false;
    }
  }

  // One ZXing read of a luminance source (D163): the reader's answer through read(), or null. A short code (EAN-8 or
  // UPC-E) counts only with white on both sides of it, at least settings.quietModules modules, on the row it was read
  // from: inside any EAN or UPC symbol the longest white run is 4 modules, so a piece of a longer code cannot pass, and
  // GS1 asks for 7 around a short code. reader: a MultiFormatReader with its hints set.
  function decodeZxing(reader, Z, source) {
    let result;
    let bitmap;
    try {
      bitmap = new Z.BinaryBitmap(new Z.HybridBinarizer(source));
      result = reader.decodeWithState(bitmap);
    } catch {
      return null; // nothing read
    } finally {
      try { reader.reset(); } catch { /* nothing to reset */ }
    }
    const name = Z.BarcodeFormat[result.getBarcodeFormat()];
    const format = fromZxing(name);
    if (!format) return null;
    const span = { EAN_8: 64, UPC_E: 48 }[name]; // modules between the two result points
    if (span) {
      try {
        const [a, b] = result.getResultPoints();
        const left = Math.min(a.getX(), b.getX());
        const right = Math.max(a.getX(), b.getX());
        const module = (right - left) / span;
        const row = bitmap.getBlackRow(Math.round(a.getY()), null);
        const from = Math.floor(left - 1.5 * module - 1);
        const to = Math.ceil(right + 1.5 * module + 1);
        const margin = Math.round(settings.quietModules * module);
        if (from - margin < 0 || to + margin > row.getSize() || !row.isRange(from - margin, from, false) || !row.isRange(to, to + margin, false)) return null;
      } catch {
        return null;
      }
    }
    const code = read(result.getText(), format);
    return code.ok ? code : null;
  }

  // The reader's format name for a ZXing format (its BarcodeFormat enum name), or null for one not read here.
  const fromZxing = name => {
    const lower = typeof name === 'string' ? name.toLowerCase() : '';
    return formats.includes(lower) ? lower : null;
  };

  const api = { formats, library, settings, checkDigit, expandUpcE, upcEForms, compressUpcE, read, show, isGtin, findOwn, steady, lookup, formDraft, outcomeNote, fromZxing, upcEForZxing, fixZxingUpcE, decodeZxing, band, problemText };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.nutritionBarcode = api;
})(typeof window === 'object' ? window : globalThis);
