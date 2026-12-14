// Writes the fingerprint of the app's own files into service-worker.js (shellVersion), and the list of exercise guides
// the library can save for use with no signal (offline-guides.json).
//
//   node tools/stamp-offline.cjs
//
// Run it after changing any page, script or style the worker saves (its shellFiles list), or any exercise profile or
// its pictures, before publishing. Phones open the shell files from their saved copy, so without a new fingerprint they
// would keep the old ones. verify-project.cjs fails when the fingerprint is out of date, and test-offline.cjs (run by
// verify-project.cjs) fails when offline-guides.json is.
//
// offline-guides.json (2026-12-09, track D3): every profile the library links to, each with the pictures it shows that
// are not already in the shell, and for every file its size in bytes and a short hash of its contents. The library's
// "Download all guides" (library-offline.js) reads it to show the size before starting and to save only what is missing
// or changed. It is not in the shell, so a changed profile never makes phones download the whole app again.
// When the shell's fingerprint changes, shellStamped is set to today's date: the About page shows it with the version.
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.resolve(__dirname, '..');
const workerFile = path.join(root, 'service-worker.js');
const guidesFile = path.join(root, 'offline-guides.json');
// The one shape a guide's file name may have: the library's ids and the WebP copies (AGENTS.md, Images).
const guidePath = /^[a-z0-9][a-z0-9-]*\.(?:html|webp)$/;

function shellList(worker = fs.readFileSync(workerFile, 'utf8')) {
  const list = worker.match(/const shellFiles = (\[[\s\S]*?\]);/);
  if (!list) throw new Error('service-worker.js: shellFiles list not found');
  return vm.runInNewContext(list[1]);
}

function shellFingerprint(worker = fs.readFileSync(workerFile, 'utf8')) {
  const hash = crypto.createHash('sha256');
  for (const file of shellList(worker)) {
    hash.update(file + '\0');
    hash.update(fs.readFileSync(path.join(root, file)));
    hash.update('\0');
  }
  return hash.digest('hex').slice(0, 10);
}

const shortHash = contents => crypto.createHash('sha256').update(contents).digest('hex').slice(0, 12);

// The pictures a profile shows: src, srcset and the url() of an inline style, local only.
function pagePictures(markup) {
  const found = [];
  const add = value => {
    const file = value.trim().replace(/^['"]|['"]$/g, '').split(/[?#]/)[0];
    if (/\.(?:webp|png|jpe?g|svg|gif)$/i.test(file) && !/^(?:[a-z]+:|\/\/|\/)/i.test(file)) found.push(file);
  };
  for (const [, value] of markup.matchAll(/\s(?:src|data-src|poster)="([^"]+)"/g)) add(value);
  for (const [, value] of markup.matchAll(/\ssrcset="([^"]+)"/g)) for (const part of value.split(',')) add(part.trim().split(/\s+/)[0]);
  for (const [, value] of markup.matchAll(/url\(([^)]+)\)/g)) add(value.replace(/&quot;|&#39;/g, ''));
  return [...new Set(found)];
}

function guideList(worker = fs.readFileSync(workerFile, 'utf8')) {
  const shell = new Set(shellList(worker));
  const library = fs.readFileSync(path.join(root, 'library.html'), 'utf8');
  const pages = [...new Set([...library.matchAll(/class="exercise-result-link" href="([^"]+)"/g)].map(match => match[1]))];
  if (pages.length < 200) throw new Error(`library.html links ${pages.length} profiles; expected the whole library`);
  const files = {};
  const describe = file => {
    if (files[file]) return;
    if (!guidePath.test(file)) throw new Error(`offline guides: unexpected file name ${file}`);
    const contents = fs.readFileSync(path.join(root, file));
    files[file] = [contents.length, shortHash(contents)];
  };
  const guides = pages.map(page => {
    describe(page);
    const pictures = pagePictures(fs.readFileSync(path.join(root, page), 'utf8')).filter(file => !shell.has(file));
    pictures.forEach(describe);
    return [page, ...pictures];
  });
  const bytes = Object.values(files).reduce((sum, [size]) => sum + size, 0);
  return { format: 1, bytes, guides, files };
}

// One guide and one file a line, so a change reads clearly in a diff.
function guideText(list) {
  const guides = list.guides.map(guide => JSON.stringify(guide)).join(',\n');
  const files = Object.keys(list.files).sort().map(file => `${JSON.stringify(file)}:${JSON.stringify(list.files[file])}`).join(',\n');
  return `{"format":${list.format},"bytes":${list.bytes},\n"guides":[\n${guides}\n],\n"files":{\n${files}\n}}\n`;
}

module.exports = { shellFingerprint, guideList, guideText, pagePictures, guidesFile };

if (require.main === module) {
  const worker = fs.readFileSync(workerFile, 'utf8');
  const version = shellFingerprint(worker);
  let next = worker.replace(/const shellVersion = '[^']*';/, `const shellVersion = '${version}';`);
  if (next === worker) console.log(`Already current: ${version}`);
  else {
    const today = new Date();
    const day = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, '0')}-${String(today.getDate()).padStart(2, '0')}`;
    next = next.replace(/const shellStamped = '[^']*';/, `const shellStamped = '${day}';`);
    fs.writeFileSync(workerFile, next);
    console.log(`service-worker.js: shellVersion is now ${version}`);
  }
  const list = guideList(next);
  const text = guideText(list);
  const before = fs.existsSync(guidesFile) ? fs.readFileSync(guidesFile, 'utf8') : '';
  if (before === text) console.log(`Already current: offline-guides.json (${list.guides.length} guides, ${list.bytes} bytes)`);
  else {
    fs.writeFileSync(guidesFile, text);
    console.log(`offline-guides.json: ${list.guides.length} guides, ${Object.keys(list.files).length} files, ${list.bytes} bytes`);
  }
}
