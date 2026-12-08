// A store-only ZIP writer and reader for the progress photo export (D11, 2d's second commit). No library and no
// compression: the photos are JPEGs, already compressed. Pure: it works on bytes (Uint8Array) and touches no page or
// storage, so tools/test-photos.cjs runs it in Node.
// The writer hands back the file as a list of parts (headers and the photos' own bytes), so the page can join them in a
// Blob and memory stays near the photos' size. The reader is given a source that reads a slice at a time
// ({ size, read(offset, length) }), so a large file is never read whole: the end record, then the central directory, then
// each file. It reads only what this writer makes: stored (method 0) files with sizes in their central directory entries,
// one disk, no ZIP64, no encryption; and (review 2026-12-05) deflated files where the browser can inflate them, so a copy
// compressed again on a computer still imports. Anything else is refused with a code (zipErrors gives the words).
(function (root) {
  'use strict';

  // 65,535 entries and 0xFFFFFFFF bytes are the ZIP64 markers, so this writer stops one short of each (review 2026-12-05).
  const limits = { files: 65534, bytes: 0xfffffffe };
  const SIG = { local: 0x04034b50, central: 0x02014b50, end: 0x06054b50 };
  const UTF8 = 0x0800;   // general purpose flag 11: the names are UTF-8

  // The words for each refusal, as the Progress view shows them.
  const zipErrors = {
    'not-zip': 'That file is not a photo export from this app, or it is not complete.',
    truncated: 'That file is not complete. Export the photos again, or copy the file again.',
    'multi-disk': 'That ZIP file is split into parts. Use the single file the app exported.',
    zip64: 'That ZIP file is too large for this app to read.',
    encrypted: 'That ZIP file has a password, so it cannot be read.',
    compressed: 'This ZIP was compressed again after export. Use the file the app saved.',
    crc: 'A photo in that file is damaged, so it was not read.',
    name: 'That ZIP file has a file name this app cannot read.',
    'too-many': 'There are more photos than one ZIP file can hold, so no file was made. The app cannot split an export yet.',
    'too-big': 'Your photos are more than one ZIP file can hold (4 GB), so no file was made. The app cannot split an export yet.',
  };
  class ZipError extends Error {
    constructor(code) {
      super(zipErrors[code] || code);
      this.name = 'ZipError';
      this.code = code;
    }
  }

  // CRC-32 (the ZIP one, polynomial 0xEDB88320), its table made once.
  const table = (() => {
    const t = new Uint32Array(256);
    for (let n = 0; n < 256; n++) {
      let c = n;
      for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
      t[n] = c >>> 0;
    }
    return t;
  })();
  // crc: the CRC so far, to go on over more bytes.
  function crc32(bytes, crc = 0) {
    let c = ~crc >>> 0;
    for (let i = 0; i < bytes.length; i++) c = table[(c ^ bytes[i]) & 0xff] ^ (c >>> 8);
    return ~c >>> 0;
  }

  const asBytes = data => (data instanceof Uint8Array ? data : ArrayBuffer.isView(data) ? new Uint8Array(data.buffer, data.byteOffset, data.byteLength) : new Uint8Array(data));
  const encoder = new TextEncoder();

  // The date and time in a ZIP header (MS-DOS form, local time, 2-second steps, 1980 to 2107).
  function dosStamp(date) {
    const year = Math.min(2107, Math.max(1980, date.getFullYear()));
    const early = date.getFullYear() < 1980;
    return {
      time: early ? 0 : (date.getHours() << 11) | (date.getMinutes() << 5) | (date.getSeconds() >> 1),
      date: early ? (1 << 5) | 1 : ((year - 1980) << 9) | ((date.getMonth() + 1) << 5) | date.getDate(),
    };
  }

  // A file name this writer puts in (and the reader takes out): not empty, no folder steps, no backslash, no drive.
  const safeName = name => typeof name === 'string' && name.length > 0 && name.length <= 255 && !/^[\\/]|\\|^[A-Za-z]:|(^|\/)\.\.?(\/|$)|[\u0000-\u001f]/.test(name);

  // Writes a ZIP one file at a time. add(name, data) gives that file's parts (its local header, then its bytes as given);
  // finish() gives the central directory and the end record. Refuses more than 65,535 files or 4 GB (no ZIP64).
  function zipWriter({ date = new Date() } = {}) {
    const stamp = dosStamp(date);
    const central = [];
    const names = new Set();
    let offset = 0;
    let count = 0;
    let finished = false;
    return {
      add(name, data) {
        if (finished) throw new Error('The ZIP file is already finished.');
        if (!safeName(name) || names.has(name)) throw new ZipError('name');
        if (count + 1 > limits.files) throw new ZipError('too-many');
        const bytes = asBytes(data);
        const nameBytes = encoder.encode(name);
        const size = bytes.length;
        if (offset + 30 + nameBytes.length + size > limits.bytes) throw new ZipError('too-big');
        const crc = crc32(bytes);
        const local = new Uint8Array(30 + nameBytes.length);
        const l = new DataView(local.buffer);
        l.setUint32(0, SIG.local, true);
        l.setUint16(4, 20, true);          // version needed: 2.0
        l.setUint16(6, UTF8, true);
        l.setUint16(8, 0, true);           // method 0: stored
        l.setUint16(10, stamp.time, true);
        l.setUint16(12, stamp.date, true);
        l.setUint32(14, crc, true);
        l.setUint32(18, size, true);
        l.setUint32(22, size, true);
        l.setUint16(26, nameBytes.length, true);
        l.setUint16(28, 0, true);
        local.set(nameBytes, 30);
        const entry = new Uint8Array(46 + nameBytes.length);
        const c = new DataView(entry.buffer);
        c.setUint32(0, SIG.central, true);
        c.setUint16(4, 20, true);          // made by: 2.0 (MS-DOS attributes)
        c.setUint16(6, 20, true);
        c.setUint16(8, UTF8, true);
        c.setUint16(10, 0, true);
        c.setUint16(12, stamp.time, true);
        c.setUint16(14, stamp.date, true);
        c.setUint32(16, crc, true);
        c.setUint32(20, size, true);
        c.setUint32(24, size, true);
        c.setUint16(28, nameBytes.length, true);
        // extra 0, comment 0, disk 0, internal 0, external 0
        c.setUint32(42, offset, true);
        entry.set(nameBytes, 46);
        central.push(entry);
        names.add(name);
        count++;
        offset += local.length + size;
        return [local, bytes];
      },
      finish() {
        if (finished) throw new Error('The ZIP file is already finished.');
        finished = true;
        const directorySize = central.reduce((sum, entry) => sum + entry.length, 0);
        if (offset + directorySize + 22 > limits.bytes) throw new ZipError('too-big');
        const end = new Uint8Array(22);
        const e = new DataView(end.buffer);
        e.setUint32(0, SIG.end, true);
        e.setUint16(8, count, true);
        e.setUint16(10, count, true);
        e.setUint32(12, directorySize, true);
        e.setUint32(16, offset, true);
        return [...central, end];
      },
      get size() { return offset; },
    };
  }

  // The whole ZIP as parts, for a list of { name, data }. Gives { parts, size }.
  function writeZip(files, options = {}) {
    const writer = zipWriter(options);
    if (files.length > limits.files) throw new ZipError('too-many');
    const parts = files.flatMap(file => writer.add(file.name, file.data));
    parts.push(...writer.finish());
    return { parts, size: parts.reduce((sum, part) => sum + part.length, 0) };
  }
  // The parts joined into one Uint8Array (for tests; the page joins them in a Blob).
  function joinParts(parts) {
    const out = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
    let at = 0;
    for (const part of parts) { out.set(part, at); at += part.length; }
    return out;
  }

  // Sources: bytes in memory (tests), or a Blob read by slices (the page).
  const bytesSource = bytes => ({ size: bytes.length, read: async (offset, length) => bytes.subarray(offset, offset + length) });
  const blobSource = blob => ({ size: blob.size, read: async (offset, length) => new Uint8Array(await blob.slice(offset, offset + length).arrayBuffer()) });

  const decoder = new TextDecoder('utf-8', { fatal: true });
  function decodeName(bytes) {
    try { return decoder.decode(bytes); } catch { throw new ZipError('name'); }
  }

  // Reads the central directory. Gives [{ name, size, crc, offset }] (offset: of the file's local header). The end record
  // is looked for in the last 64 KB and 22 bytes, so a file comment does not hide it.
  async function readZip(source) {
    if (!source || !(source.size >= 22)) throw new ZipError('not-zip');
    const tailLength = Math.min(source.size, 22 + 0xffff);
    const tailStart = source.size - tailLength;
    const tail = await source.read(tailStart, tailLength);
    if (tail.length !== tailLength) throw new ZipError('truncated');
    const t = new DataView(tail.buffer, tail.byteOffset, tail.byteLength);
    let at = -1;
    for (let i = tail.length - 22; i >= 0; i--) {
      if (t.getUint32(i, true) === SIG.end && i + 22 + t.getUint16(i + 20, true) === tail.length) { at = i; break; }
    }
    if (at < 0) throw new ZipError('not-zip');
    const disk = t.getUint16(at + 4, true);
    const directoryDisk = t.getUint16(at + 6, true);
    const onDisk = t.getUint16(at + 8, true);
    const count = t.getUint16(at + 10, true);
    const directorySize = t.getUint32(at + 12, true);
    const directoryOffset = t.getUint32(at + 16, true);
    if (count === 0xffff || directorySize === 0xffffffff || directoryOffset === 0xffffffff) throw new ZipError('zip64');
    if (disk !== 0 || directoryDisk !== 0 || onDisk !== count) throw new ZipError('multi-disk');
    const endOffset = tailStart + at;
    if (directoryOffset + directorySize > endOffset) throw new ZipError('truncated');
    const directory = await source.read(directoryOffset, directorySize);
    if (directory.length !== directorySize) throw new ZipError('truncated');
    const d = new DataView(directory.buffer, directory.byteOffset, directory.byteLength);
    const entries = [];
    let p = 0;
    for (let i = 0; i < count; i++) {
      if (p + 46 > directory.length || d.getUint32(p, true) !== SIG.central) throw new ZipError('not-zip');
      const flags = d.getUint16(p + 8, true);
      const method = d.getUint16(p + 10, true);
      const crc = d.getUint32(p + 16, true);
      const packed = d.getUint32(p + 20, true);
      const size = d.getUint32(p + 24, true);
      const nameLength = d.getUint16(p + 28, true);
      const extraLength = d.getUint16(p + 30, true);
      const commentLength = d.getUint16(p + 32, true);
      const offset = d.getUint32(p + 42, true);
      if (p + 46 + nameLength > directory.length) throw new ZipError('not-zip');
      if (packed === 0xffffffff || size === 0xffffffff || offset === 0xffffffff) throw new ZipError('zip64');
      if (flags & 0x41) throw new ZipError('encrypted');
      // A copy compressed again on a computer or a phone (method 8, deflate) is read where the browser can inflate it.
      if (!(method === 0 && packed === size) && !(method === 8 && canInflate())) throw new ZipError('compressed');
      const name = decodeName(directory.subarray(p + 46, p + 46 + nameLength));
      if (!safeName(name)) throw new ZipError('name');
      if (offset + 30 + nameLength + packed > directoryOffset) throw new ZipError('truncated');
      entries.push({ name, size, crc, offset, method, packed });
      p += 46 + nameLength + extraLength + commentLength;
    }
    return entries;
  }

  // Deflate (method 8) through the browser's own DecompressionStream('deflate-raw'), where it has one (Safari 16.4 on).
  const canInflate = () => {
    if (typeof globalThis.DecompressionStream !== 'function') return false;
    try { new globalThis.DecompressionStream('deflate-raw'); return true; } catch { return false; }
  };
  // Inflates into exactly size bytes; more or fewer, or data that is not deflate, is a damaged file (never a zip bomb).
  async function inflate(bytes, size) {
    const out = new Uint8Array(size);
    let at = 0;
    try {
      const reader = new Blob([bytes]).stream().pipeThrough(new globalThis.DecompressionStream('deflate-raw')).getReader();
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        if (at + value.length > size) { reader.cancel().catch(() => {}); throw new ZipError('crc'); }
        out.set(value, at);
        at += value.length;
      }
    } catch (error) {
      throw error instanceof ZipError ? error : new ZipError('crc');
    }
    if (at !== size) throw new ZipError('crc');
    return out;
  }

  // Reads one file's bytes and checks them against its CRC. Gives a Uint8Array.
  async function readEntry(source, entry) {
    if (entry.offset + 30 > source.size) throw new ZipError('truncated');
    const head = await source.read(entry.offset, 30);
    if (head.length !== 30) throw new ZipError('truncated');
    const h = new DataView(head.buffer, head.byteOffset, head.byteLength);
    if (h.getUint32(0, true) !== SIG.local) throw new ZipError('not-zip');
    if (h.getUint16(6, true) & 0x41) throw new ZipError('encrypted');
    const method = entry.method ?? 0;
    const packed = entry.packed ?? entry.size;
    if (h.getUint16(8, true) !== method) throw new ZipError('compressed');
    const start = entry.offset + 30 + h.getUint16(26, true) + h.getUint16(28, true);
    if (start + packed > source.size) throw new ZipError('truncated');
    const stored = await source.read(start, packed);
    if (stored.length !== packed) throw new ZipError('truncated');
    const data = method === 8 ? await inflate(stored, entry.size) : stored;
    if (crc32(data) !== entry.crc) throw new ZipError('crc');
    return data;
  }

  const api = { limits, zipErrors, ZipError, crc32, canInflate, dosStamp, safeName, zipWriter, writeZip, joinParts, bytesSource, blobSource, readZip, readEntry };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.nutritionZip = api;
})(typeof window === 'object' ? window : globalThis);
