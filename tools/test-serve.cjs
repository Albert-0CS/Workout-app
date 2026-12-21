// Tests for the local server (tools/serve.cjs): it serves the app's own files only, and a bad request never stops it
// (review F4 S6, 2026-12-21; with HOST=0.0.0.0 anything on the Wi-Fi can ask). Run: node tools/test-serve.cjs
const assert = require('node:assert/strict');
const http = require('node:http');
const path = require('node:path');
const { server, fileFor } = require('./serve.cjs');
const root = path.resolve(__dirname, '..');

const passed = [];
const test = (name, run) => { run(); passed.push(name); };
test('the app\'s files are served', () => {
  assert.equal(fileFor('/'), path.join(root, 'index.html'));
  for (const name of ['index.html', 'styles.css', 'app-navigation.js', 'manifest.webmanifest', 'assets/app-icon-192.png', 'thumbs/offline-images.json'])
    assert.equal(fileFor('/' + name), path.join(root, name), name);
});
test('never a dot file or folder, planning/, tools/, archive/, a note, or a path outside', () => {
  for (const bad of ['/.git', '/.git/config', '/.gitignore', '/assets/.hidden', '/planning/FEEL_F4_NOTES.md', '/tools/serve.cjs', '/archive/x.html',
    '/AGENTS.md', '/CLAUDE.md', '/README.MD', '/../secret', '/%2e%2e/secret', '/%2E%2E%2Fx', '/x/%2e%2e/%2e%2e/y', '/%2egit/config',
    '/Tools/serve.cjs', '/TOOLS/serve.cjs', '/Planning/FEEL_F4_NOTES.md', '/PLANNING/x.html', '/Archive/x.html', '/agents.Md', '/.GIT/config'])
    assert.equal(fileFor(bad), null, bad);
});
test('never a control character or a bad escape', () => {
  for (const bad of ['/index.html%00.png', '/index%0a.html', '/a%7f', '/%E0%A4%A', '/a%5c..%5cb']) assert.equal(fileFor(bad), null, bad);
});

const get = (port, url) => new Promise(resolve => {
  http.get({ host: '127.0.0.1', port, path: url }, res => { res.resume(); res.on('end', () => resolve(res.statusCode)); }).on('error', error => resolve(error.code));
});
server.listen(0, '127.0.0.1', async () => {
  const { port } = server.address();
  try {
    const answers = {};
    for (const url of ['/index.html', '/index.html%00.png', '/.git/HEAD', '/AGENTS.md', '/planning/', '/%E0%A4%A', '/index.html']) answers[url] = await get(port, url);
    assert.deepEqual(answers, { '/index.html': 200, '/index.html%00.png': 404, '/.git/HEAD': 404, '/AGENTS.md': 404, '/planning/': 404, '/%E0%A4%A': 404 });
    assert.equal(await get(port, '/index.html'), 200, 'still up after the bad requests');
    passed.push('a running server answers bad requests and stays up');
    console.log(`PASS: ${passed.length} local server tests (the app's files only, no crash on a bad path).`);
  } catch (error) {
    console.error('FAILED: local server', error);
    process.exitCode = 1;
  } finally {
    server.close();
  }
});
