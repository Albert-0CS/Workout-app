// Dependency-free local preview server. Run from any directory with Node.js.
//   node tools/serve.cjs                          this computer only, http://127.0.0.1:8000/
//   HOST=0.0.0.0 PORT=8444 node tools/serve.cjs   also a phone on the same Wi-Fi (Feel prototype, 2026-12-21;
//                                                 planning/FEEL_F4_NOTES.md); it prints the addresses to open
// It serves the app's own files only (review F4 S6): never a dot file or folder (.git), planning/, tools/, archive/ or a
// markdown note, and never a path with a control character; a request it cannot read is answered, never a crash.
// Tests: tools/test-serve.cjs.
const http = require('node:http');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const root = path.resolve(__dirname, '..');
const types = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.png': 'image/png', '.webp': 'image/webp','.svg': 'image/svg+xml', '.ttf': 'font/ttf', '.woff2': 'font/woff2', '.json': 'application/json; charset=utf-8', '.webmanifest': 'application/manifest+json' };
const closed = new Set(['planning', 'tools', 'archive', 'node_modules']);

// The file a request's path names, or null when it is not one of the app's files to serve.
function fileFor(pathname) {
  let decoded;
  try { decoded = decodeURIComponent(pathname); } catch { return null; }
  if (/[\u0000-\u001f\u007f\\]/.test(decoded)) return null;
  const parts = (decoded === '/' ? '/index.html' : decoded).split('/').filter(Boolean);
  // Compared lower-cased: the Mac's disk ignores case, so /Tools/ is tools/ (review F4 fix check F1).
  const lower = parts.map(part => part.toLowerCase());
  if (!lower.length || lower.some(part => part.startsWith('.')) || closed.has(lower[0]) || lower.at(-1).endsWith('.md')) return null;
  const file = path.resolve(root, ...parts);
  return file.startsWith(root + path.sep) ? file : null;
}

const server = http.createServer((req, res) => {
  if (!['GET', 'HEAD'].includes(req.method)) {
    res.writeHead(405).end('Method not allowed');
    return;
  }
  let file = null;
  try { file = fileFor(new URL(req.url, 'http://localhost').pathname); } catch { file = null; }
  if (!file) {
    res.writeHead(404).end('Not found');
    return;
  }
  fs.stat(file, (error, stat) => {
    if (error || !stat.isFile()) return res.writeHead(404).end('Not found');
    // no-cache: the browser must revalidate every file, so edited HTML, JS and CSS can never mix with stale cached copies.
    res.writeHead(200, { 'Content-Type': types[path.extname(file)] || 'application/octet-stream', 'Content-Length': stat.size, 'Cache-Control': 'no-cache' });
    if (req.method === 'HEAD') return res.end();
    fs.createReadStream(file).on('error', () => res.destroy()).pipe(res);
  });
});
server.on('error', error => { console.error(error.message); process.exitCode = 1; });

if (require.main === module) {
  const port = Number(process.env.PORT) || 8000;
  const host = process.env.HOST || '127.0.0.1';
  server.listen(port, host, () => {
    // On every interface, the addresses a phone types are this computer's own on the network, not 0.0.0.0.
    const shown = ['0.0.0.0', '::'].includes(host)
      ? Object.values(os.networkInterfaces()).flat().filter(entry => entry && entry.family === 'IPv4' && !entry.internal).map(entry => entry.address)
      : [host];
    for (const address of shown.length ? shown : ['127.0.0.1']) console.log(`Workout Optimizer: http://${address}:${port}/`);
    console.log('Ctrl+C to stop');
  });
}
module.exports = { server, fileFor };
