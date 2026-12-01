// Makes the phone-sized images the app serves, from the PNG masters, and points the pages at them.
//
//   node tools/make-images.cjs
//
// For every PNG the app's pages and scripts use (not the app icons in assets/):
//   <name>.webp         up to 1200 px on the long side, for exercise pages and the anatomy figure
//   thumbs/<name>.webp  up to 480 px, for the library cards, the logger and the exercise picker
// The PNGs stay as the masters and are not published (see .gitignore). Run this again after adding
// or replacing a PNG: it converts only what is new or changed, then updates the references and
// thumbs/offline-images.json, which the offline worker uses to save every thumbnail.
// It needs Microsoft Edge or Google Chrome, which it runs headless to encode WebP. Nothing is installed.
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { spawn } = require('node:child_process');

const root = path.resolve(__dirname, '..');
const DISPLAY = { max: 1200, quality: 0.82 };
const THUMB = { max: 480, quality: 0.8 };
// Files whose <img> tags are library cards (the catalog data holds the same cards as strings).
const cardFiles = new Set(['library.html', 'exercise-catalog-data.js']);

const servedFiles = () => [
  ...fs.readdirSync(root).filter(file => /\.(html|js|css)$/.test(file)),
  ...(fs.existsSync(path.join(root, 'planning')) ? fs.readdirSync(path.join(root, 'planning')).filter(file => file.endsWith('.html')).map(file => `planning/${file}`) : []),
];
// A PNG reference: a bare file name, optionally after ../, never in assets/ (the app icons stay PNG).
const pngReference = /(?<![\w/-])((?:\.\.\/)?)([a-z0-9][a-z0-9-]*)\.png\b/gi;
// A reference already converted: thumbs/<name>.webp or <name>.webp. Used to remake a copy that went missing.
const webpReference = /(?<![\w-])(thumbs\/)?([a-z0-9][a-z0-9-]*)\.webp\b/gi;
// What each master was when its copies were last made, so a replaced master is noticed even when its
// date is older (a copied file keeps its date). Kept on this computer only (see .gitignore).
const stateFile = path.join(__dirname, '.make-images-state.json');
const state = (() => { try { return JSON.parse(fs.readFileSync(stateFile, 'utf8')); } catch { return {}; } })();
const fingerprint = file => { const stat = fs.statSync(file); return `${stat.size}:${Math.round(stat.mtimeMs)}`; };

function referencedPngs() {
  const names = new Set();
  const cardNames = new Set();
  for (const file of servedFiles()) {
    const text = fs.readFileSync(path.join(root, file), 'utf8');
    for (const [, , name] of text.matchAll(pngReference)) {
      if (!fs.existsSync(path.join(root, `${name}.png`))) continue;
      names.add(name);
      if (cardFiles.has(file)) cardNames.add(name);
    }
    for (const [, thumbs, name] of text.matchAll(webpReference)) {
      if (!fs.existsSync(path.join(root, `${name}.png`))) continue;
      names.add(name);
      if (thumbs) cardNames.add(name);
    }
  }
  // Already converted earlier: keep their copies current with the masters too.
  for (const file of fs.readdirSync(root)) {
    const name = file.replace(/\.webp$/, '');
    if (file.endsWith('.webp') && fs.existsSync(path.join(root, `${name}.png`))) names.add(name);
  }
  if (fs.existsSync(path.join(root, 'thumbs'))) {
    for (const file of fs.readdirSync(path.join(root, 'thumbs'))) {
      const name = file.replace(/\.webp$/, '');
      if (file.endsWith('.webp') && fs.existsSync(path.join(root, `${name}.png`))) { names.add(name); cardNames.add(name); }
    }
  }
  return { names: [...names].sort(), cardNames };
}

const stale = (target, source) => !fs.existsSync(target) || fs.statSync(target).mtimeMs < fs.statSync(source).mtimeMs ||
  (state[path.basename(source)] !== undefined && state[path.basename(source)] !== fingerprint(source));

async function startBrowser() {
  const candidates = [
    'C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe', 'C:/Program Files/Microsoft/Edge/Application/msedge.exe',
    'C:/Program Files/Google/Chrome/Application/chrome.exe', 'C:/Program Files (x86)/Google/Chrome/Application/chrome.exe',
    '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome', '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
  ];
  const exe = candidates.find(candidate => fs.existsSync(candidate));
  if (!exe) throw new Error('Needs Microsoft Edge or Google Chrome to encode WebP.');
  const profile = fs.mkdtempSync(path.join(require('node:os').tmpdir(), 'make-images-'));
  const port = 9900 + Math.floor(Math.random() * 400);
  const browser = spawn(exe, ['--headless=new', `--remote-debugging-port=${port}`, `--user-data-dir=${profile}`, '--no-first-run', '--disable-gpu', 'about:blank'], { stdio: 'ignore' });
  let target;
  for (let i = 0; i < 80 && !target; i++) {
    await new Promise(resolve => setTimeout(resolve, 250));
    try { target = (await (await fetch(`http://127.0.0.1:${port}/json`)).json()).find(entry => entry.type === 'page'); } catch { /* starting */ }
  }
  if (!target) { browser.kill(); throw new Error('The browser did not start.'); }
  const socket = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = reject; });
  let nextId = 1;
  const waiting = new Map();
  socket.onmessage = event => {
    const message = JSON.parse(event.data);
    if (waiting.has(message.id)) { waiting.get(message.id)(message); waiting.delete(message.id); }
  };
  const send = (method, params) => new Promise(resolve => {
    const id = nextId++;
    waiting.set(id, resolve);
    socket.send(JSON.stringify({ id, method, params }));
  });
  const evaluate = async expression => {
    const reply = await send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (reply.result?.exceptionDetails) throw new Error(reply.result.exceptionDetails.exception?.description ?? 'evaluate failed');
    return reply.result.result.value;
  };
  const close = () => {
    socket.close();
    browser.kill();
    setTimeout(() => fs.rmSync(profile, { recursive: true, force: true }), 1500);
  };
  return { send, evaluate, close };
}

// Shrinks in halving steps, so large reductions stay sharp, then encodes WebP.
const encoder = `window.encode = async (url, sizes) => {
  const image = new Image();
  image.src = url;
  await image.decode();
  const out = [];
  for (const { max, quality } of sizes) {
    const scale = Math.min(1, max / Math.max(image.naturalWidth, image.naturalHeight));
    const width = Math.max(1, Math.round(image.naturalWidth * scale));
    const height = Math.max(1, Math.round(image.naturalHeight * scale));
    let source = image, sw = image.naturalWidth, sh = image.naturalHeight;
    while (sw / 2 >= width && sh / 2 >= height) {
      const step = document.createElement('canvas');
      step.width = Math.round(sw / 2); step.height = Math.round(sh / 2);
      const context = step.getContext('2d');
      context.imageSmoothingQuality = 'high';
      context.drawImage(source, 0, 0, step.width, step.height);
      source = step; sw = step.width; sh = step.height;
    }
    const canvas = document.createElement('canvas');
    canvas.width = width; canvas.height = height;
    const context = canvas.getContext('2d');
    context.imageSmoothingQuality = 'high';
    context.drawImage(source, 0, 0, width, height);
    const data = canvas.toDataURL('image/webp', quality);
    if (!data.startsWith('data:image/webp')) throw new Error('This browser cannot encode WebP');
    out.push(data.slice(data.indexOf(',') + 1));
  }
  return out;
}`;

function rewriteReferences(names, cardNames) {
  const converted = new Set(names);
  let changedFiles = 0;
  for (const file of servedFiles()) {
    const full = path.join(root, file);
    const text = fs.readFileSync(full, 'utf8');
    const next = text.replace(pngReference, (match, up, name) => {
      if (!converted.has(name)) return match;
      return cardFiles.has(file) && cardNames.has(name) ? `${up}thumbs/${name}.webp` : `${up}${name}.webp`;
    });
    if (next !== text) { fs.writeFileSync(full, next); changedFiles++; }
  }
  return changedFiles;
}

(async () => {
  const { names, cardNames } = referencedPngs();
  fs.mkdirSync(path.join(root, 'thumbs'), { recursive: true });
  const jobs = names.map(name => {
    const source = path.join(root, `${name}.png`);
    const display = path.join(root, `${name}.webp`);
    const thumb = path.join(root, 'thumbs', `${name}.webp`);
    return { name, display: stale(display, source) ? display : null, thumb: cardNames.has(name) && stale(thumb, source) ? thumb : null };
  }).filter(job => job.display || job.thumb);

  if (jobs.length) {
    const server = http.createServer((request, response) => {
      const name = decodeURIComponent(new URL(request.url, 'http://x').pathname.slice(1));
      const file = path.join(root, name);
      if (!/^[a-z0-9-]+\.png$/i.test(name) || !fs.existsSync(file)) return response.writeHead(name ? 404 : 200, { 'Content-Type': 'text/html' }).end('<!doctype html>');
      response.writeHead(200, { 'Content-Type': 'image/png' });
      fs.createReadStream(file).pipe(response);
    });
    await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
    let browser;
    try {
      browser = await startBrowser();
      await browser.send('Page.navigate', { url: `http://127.0.0.1:${server.address().port}/` });
      await new Promise(resolve => setTimeout(resolve, 500));
      await browser.evaluate(encoder);
      let done = 0;
      for (const job of jobs) {
        const sizes = [job.display && DISPLAY, job.thumb && THUMB].filter(Boolean);
        const results = await browser.evaluate(`encode(${JSON.stringify(`${job.name}.png`)}, ${JSON.stringify(sizes)})`);
        const targets = [job.display, job.thumb].filter(Boolean);
        targets.forEach((target, index) => fs.writeFileSync(target, Buffer.from(results[index], 'base64')));
        if (++done % 25 === 0 || done === jobs.length) console.log(`converted ${done} of ${jobs.length}`);
      }
    } finally {
      browser?.close();
      server.close();
    }
  }
  for (const name of names) state[`${name}.png`] = fingerprint(path.join(root, `${name}.png`));
  fs.writeFileSync(stateFile, JSON.stringify(state, null, 1) + '\n');

  const changedFiles = rewriteReferences(names, cardNames);
  const thumbs = fs.readdirSync(path.join(root, 'thumbs')).filter(file => file.endsWith('.webp')).sort().map(file => `thumbs/${file}`);
  fs.writeFileSync(path.join(root, 'thumbs', 'offline-images.json'), JSON.stringify(thumbs, null, 1) + '\n');

  const size = files => files.reduce((sum, file) => sum + (fs.existsSync(file) ? fs.statSync(file).size : 0), 0);
  const mb = bytes => `${(bytes / 1048576).toFixed(1)} MB`;
  console.log(`${names.length} images: masters ${mb(size(names.map(name => path.join(root, `${name}.png`))))}, ` +
    `page copies ${mb(size(names.map(name => path.join(root, `${name}.webp`))))}, thumbnails ${mb(size(thumbs.map(file => path.join(root, file))))}. ` +
    `${jobs.length} converted, ${changedFiles} files updated.`);
})().catch(error => {
  console.error(error);
  process.exitCode = 1;
});
