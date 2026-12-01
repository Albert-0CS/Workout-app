// Writes the fingerprint of the app's own files into service-worker.js (shellVersion).
//
//   node tools/stamp-offline.cjs
//
// Run it after changing any page, script or style the worker saves (its shellFiles list), before
// publishing. Phones open those files from their saved copy, so without a new fingerprint they
// would keep the old ones. verify-project.cjs fails when the fingerprint is out of date.
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.resolve(__dirname, '..');
const workerFile = path.join(root, 'service-worker.js');

function shellFingerprint(worker = fs.readFileSync(workerFile, 'utf8')) {
  const list = worker.match(/const shellFiles = (\[[\s\S]*?\]);/);
  if (!list) throw new Error('service-worker.js: shellFiles list not found');
  const files = vm.runInNewContext(list[1]);
  const hash = crypto.createHash('sha256');
  for (const file of files) {
    hash.update(file + '\0');
    hash.update(fs.readFileSync(path.join(root, file)));
    hash.update('\0');
  }
  return hash.digest('hex').slice(0, 10);
}

module.exports = { shellFingerprint };

if (require.main === module) {
  const worker = fs.readFileSync(workerFile, 'utf8');
  const version = shellFingerprint(worker);
  const next = worker.replace(/const shellVersion = '[^']*';/, `const shellVersion = '${version}';`);
  if (next === worker) console.log(`Already current: ${version}`);
  else {
    fs.writeFileSync(workerFile, next);
    console.log(`service-worker.js: shellVersion is now ${version}`);
  }
}
