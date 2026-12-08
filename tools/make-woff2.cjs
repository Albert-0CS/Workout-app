// Makes the app's WOFF2 font from its TTF master, with Node alone (no packages): every table is kept byte for byte
// ("null transform", WOFF2 spec 5.1, glyf and loca included) and the lot is Brotli-compressed.
//
//   node tools/make-woff2.cjs [in.ttf] [out.woff2]
//
// Defaults: assets/type/PlusJakartaSans.ttf to assets/type/PlusJakartaSans.woff2. Run it again only when the TTF
// changes. Without the glyf transform the file is a little larger than a full encoder's, still well under the TTF.
// Two things the spec asks of an encoder are left out on purpose: head.flags bit 11 is not set (that would end
// "byte for byte") and a DSIG table would be kept (this font has none). No browser checks either.
// verify-project.cjs checks the WOFF2's tables match the TTF's (readWoff2 below).
const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');

// The 63 known tags of the WOFF2 table directory, in the spec's order (index = flags & 63).
const KNOWN = ['cmap', 'head', 'hhea', 'hmtx', 'maxp', 'name', 'OS/2', 'post', 'cvt ', 'fpgm', 'glyf', 'loca', 'prep', 'CFF ', 'VORG', 'EBDT',
  'EBLC', 'gasp', 'hdmx', 'kern', 'LTSH', 'PCLT', 'VDMX', 'vhea', 'vmtx', 'BASE', 'GDEF', 'GPOS', 'GSUB', 'EBSC', 'JSTF', 'MATH', 'CBDT',
  'CBLC', 'COLR', 'CPAL', 'SVG ', 'sbix', 'acnt', 'avar', 'bdat', 'bloc', 'bsln', 'cvar', 'fdsc', 'feat', 'fmtx', 'fvar', 'gvar', 'hsty',
  'just', 'lcar', 'mort', 'morx', 'opbd', 'prop', 'trak', 'Zapf', 'Silf', 'Glat', 'Gloc', 'Feat', 'Sill'];

function readSfnt(buffer) {
  const flavor = buffer.readUInt32BE(0);
  const count = buffer.readUInt16BE(4);
  const tables = [];
  for (let i = 0; i < count; i++) {
    const at = 12 + i * 16;
    const tag = buffer.toString('latin1', at, at + 4);
    const offset = buffer.readUInt32BE(at + 8);
    const length = buffer.readUInt32BE(at + 12);
    tables.push({ tag, data: buffer.subarray(offset, offset + length) });
  }
  return { flavor, tables };
}

function base128(value) {
  const bytes = [value & 0x7f];
  for (value = Math.floor(value / 128); value > 0; value = Math.floor(value / 128)) bytes.unshift((value & 0x7f) | 0x80);
  return Buffer.from(bytes);
}

function encode(ttf) {
  const { flavor, tables } = readSfnt(ttf);
  if (flavor !== 0x00010000) throw new Error('only TrueType outlines are handled');
  tables.sort((a, b) => (a.tag < b.tag ? -1 : a.tag > b.tag ? 1 : 0));
  const directory = [];
  for (const { tag, data } of tables) {
    const index = KNOWN.indexOf(tag);
    // glyf and loca: transform version 3 is the null transform. Every other table: version 0 is.
    const version = tag === 'glyf' || tag === 'loca' ? 3 : 0;
    const flags = Buffer.from([(index === -1 ? 63 : index) | (version << 6)]);
    directory.push(flags, index === -1 ? Buffer.from(tag, 'latin1') : Buffer.alloc(0), base128(data.length));
  }
  const stream = Buffer.concat(tables.map(table => table.data));
  const compressed = zlib.brotliCompressSync(stream, { params: {
    [zlib.constants.BROTLI_PARAM_QUALITY]: 11, [zlib.constants.BROTLI_PARAM_LGWIN]: 24, [zlib.constants.BROTLI_PARAM_MODE]: zlib.constants.BROTLI_MODE_FONT,
    [zlib.constants.BROTLI_PARAM_SIZE_HINT]: stream.length } });
  const dir = Buffer.concat(directory);
  const sfntSize = 12 + 16 * tables.length + tables.reduce((sum, table) => sum + Math.ceil(table.data.length / 4) * 4, 0);
  const head = tables.find(table => table.tag === 'head').data;
  const header = Buffer.alloc(48);
  header.write('wOF2', 0, 'latin1');
  header.writeUInt32BE(flavor, 4);
  // The file ends on a 4-byte boundary: the stream is followed by up to three zero bytes, counted in the length field
  // but not in totalCompressedSize (browsers reject an unpadded file; review 2, S1).
  const padding = (4 - ((48 + dir.length + compressed.length) % 4)) % 4;
  header.writeUInt32BE(48 + dir.length + compressed.length + padding, 8);
  header.writeUInt16BE(tables.length, 12);
  header.writeUInt32BE(sfntSize, 16);
  header.writeUInt32BE(compressed.length, 20);
  header.writeUInt16BE(head.readUInt16BE(4), 24);   // the font's own revision, as majorVersion.minorVersion
  header.writeUInt16BE(head.readUInt16BE(6), 26);
  return Buffer.concat([header, dir, compressed, Buffer.alloc(padding)]);
}

// Reads a file made by encode() back into its tables (null transforms only), for the check in verify-project.cjs.
function readWoff2(buffer) {
  if (buffer.toString('latin1', 0, 4) !== 'wOF2') throw new Error('not a WOFF2 file');
  if (buffer.readUInt32BE(8) !== buffer.length) throw new Error('WOFF2 length field is wrong');
  if (buffer.length % 4) throw new Error('WOFF2 file does not end on a 4-byte boundary (node tools/make-woff2.cjs)');
  const count = buffer.readUInt16BE(12);
  let at = 48;
  const readBase128 = () => {
    let value = 0;
    for (let i = 0; i < 5; i++) {
      const byte = buffer[at++];
      value = value * 128 + (byte & 0x7f);
      if (!(byte & 0x80)) return value;
    }
    throw new Error('bad UIntBase128');
  };
  const entries = [];
  for (let i = 0; i < count; i++) {
    const flags = buffer[at++];
    const index = flags & 63;
    const tag = index === 63 ? buffer.toString('latin1', at, (at += 4)) : KNOWN[index];
    const version = flags >> 6;
    const length = readBase128();
    const transformed = (tag === 'glyf' || tag === 'loca') ? version !== 3 : version !== 0;
    if (transformed) throw new Error(`${tag}: transformed tables are not read here`);
    entries.push({ tag, length });
  }
  const stream = zlib.brotliDecompressSync(buffer.subarray(at, at + buffer.readUInt32BE(20)));
  let offset = 0;
  return entries.map(({ tag, length }) => ({ tag, data: stream.subarray(offset, (offset += length)) }));
}

module.exports = { encode, readWoff2, readSfnt };

if (require.main === module) {
  const root = path.resolve(__dirname, '..');
  const input = path.resolve(root, process.argv[2] ?? 'assets/type/PlusJakartaSans.ttf');
  const output = path.resolve(root, process.argv[3] ?? 'assets/type/PlusJakartaSans.woff2');
  const ttf = fs.readFileSync(input);
  const woff2 = encode(ttf);
  fs.writeFileSync(output, woff2);
  console.log(`${path.relative(root, output)}: ${woff2.length.toLocaleString('en-US')} bytes (TTF ${ttf.length.toLocaleString('en-US')})`);
}
