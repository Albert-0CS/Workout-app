// About this app (2026-12-09, track D3): the one live line is the version. The offline worker answers with the
// fingerprint of the saved app (shellVersion) and the day it was stamped (shellStamped); see service-worker.js.
// A worker from before 2026-12-09 does not answer, so the line then names the saved set from the cache's name.
(() => {
  const line = document.querySelector('[data-about-version]');
  if (!line) return;
  const dateText = day => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(day ?? '')) return '';
    const date = new Date(`${day}T12:00:00`);
    return Number.isNaN(date.getTime()) ? '' : date.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  };
  const show = text => { if (line.textContent !== text) line.textContent = text; };

  function askWorker(worker) {
    return new Promise(resolve => {
      const channel = new MessageChannel();
      const timer = setTimeout(() => resolve(null), 1500);
      channel.port1.onmessage = event => { clearTimeout(timer); resolve(event.data); };
      try { worker.postMessage({ type: 'version' }, [channel.port2]); } catch { clearTimeout(timer); resolve(null); }
    });
  }
  // The saved set's name ends in its fingerprint: workout-optimizer:/path/:shell-<version>.
  async function fromCaches() {
    try {
      const prefix = `workout-optimizer:${new URL('./', location.href).pathname}:shell-`;
      const names = (await caches.keys()).filter(name => name.startsWith(prefix));
      return names.length === 1 ? names[0].slice(prefix.length) : null;
    } catch {
      return null;
    }
  }

  async function read() {
    const worker = navigator.serviceWorker?.controller;
    if (!worker) {
      show('This copy is not saved for use with no signal yet. It saves itself the first time the app opens with a signal.');
      return;
    }
    const answer = await askWorker(worker);
    const version = typeof answer?.version === 'string' && /^[0-9a-f]{6,16}$/.test(answer.version) ? answer.version : await fromCaches();
    if (!version) {
      show('An update is being saved in the background. Open About again in a minute to see the version.');
      return;
    }
    const day = dateText(answer?.stamped);
    show(day ? `Version ${version}, built ${day}.` : `Version ${version}.`);
  }
  read();
  // A new version takes over while About is open: say so.
  navigator.serviceWorker?.addEventListener('controllerchange', () => read());
})();
