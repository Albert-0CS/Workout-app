// Refresh the browser catalog after editing library.html. Works on file:// as well as HTTP.
const fs = require('node:fs');
const path = require('node:path');
const assert = require('node:assert/strict');
const root = path.resolve(__dirname, '..');

function catalogSource(html) {
  const filters = html.match(/<aside\b[^>]*class="library-filters"[^>]*>[\s\S]*?<\/aside>/)?.[0];
  const cards = html.match(/<ul class="exercise-results">[\s\S]*?<\/section>/)?.[0].replace(/\s*<\/section>$/, '');
  assert.ok(filters && cards, 'library.html must include the filter sections and exercise cards');
  const lines = (filters + '\n' + cards).split(/\r?\n/).map(line => line.trim()).filter(Boolean);
  return '// Generated from library.html by node tools/build-exercise-catalog.cjs.\n' +
    'window.exerciseCatalogMarkup = [\n' +
    lines.map(line => '  ' + JSON.stringify(line) + ',').join('\n') +
    "\n].join('\\n');\n";
}

if (require.main === module) {
  fs.writeFileSync(path.join(root, 'exercise-catalog-data.js'), catalogSource(fs.readFileSync(path.join(root, 'library.html'), 'utf8')));
}
module.exports = catalogSource;
