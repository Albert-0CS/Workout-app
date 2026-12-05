(() => {
  // The fade between pages (styles.css) is skipped when a page changes its address straight away
  // or opts out. The browser reports that as an error; it is expected, so it is ignored here.
  const quietTransition = event => {
    const transition = event.viewTransition;
    if (!transition) return;
    for (const step of [transition.ready, transition.finished, transition.updateCallbackDone]) step?.catch(() => {});
  };
  window.addEventListener('pageswap', quietTransition);
  window.addEventListener('pagereveal', quietTransition);
  // The page can show before this script runs, so its fade is not always reachable above.
  window.addEventListener('unhandledrejection', event => {
    if (event.reason?.name === 'InvalidStateError' && /Transition/.test(event.reason.message)) event.preventDefault();
  });

  const header = document.querySelector('.site-header .header-inner');
  if (!header) return;

  const servedPage = /^https?:$/.test(location.protocol);
  if (servedPage) {
    const manifest = document.createElement('link');
    manifest.rel = 'manifest';
    manifest.href = 'manifest.webmanifest';
    const touchIcon = document.createElement('link');
    touchIcon.rel = 'apple-touch-icon';
    touchIcon.href = 'assets/app-icon-192.png';
    document.head.append(manifest, touchIcon);
  }

  if (servedPage && window.isSecureContext && 'serviceWorker' in navigator) {
    const prepareOffline = () => {
      navigator.serviceWorker.register('service-worker.js', { updateViaCache: 'none' }).catch(error => {
        console.warn('Offline setup is unavailable.', error);
      });
    };
    if (document.readyState === 'complete') prepareOffline();
    else window.addEventListener('load', prepareOffline, { once: true });
  }

  const page = location.pathname.split('/').pop() || 'index.html';
  const destinations = [
    ['index.html', 'Home', 'house'],
    ['workout.html', 'Log', 'barbell'],
    ['nutrition.html', 'Nutrition', 'fork-knife'],
    ['program.html', 'Program', 'calendar'],
    ['library.html', 'Library', 'books'],
  ];
  const current = destinations.some(([href]) => href === page) ? page : 'library.html';
  const tabs = document.createElement('nav');
  tabs.className = 'app-tabs';
  tabs.setAttribute('aria-label', 'App navigation');

  for (const [href, label, icon] of destinations) {
    const link = document.createElement('a');
    link.className = 'app-tab';
    link.href = href;
    if (href === current) link.setAttribute('aria-current', href === page ? 'page' : 'location');

    const glyph = document.createElement('span');
    glyph.className = 'app-icon';
    glyph.dataset.icon = icon;
    glyph.setAttribute('aria-hidden', 'true');
    link.append(glyph, label);
    tabs.append(link);
  }

  const secondary = header.querySelector('.header-nav');
  if (secondary) {
    secondary.querySelector('a[href="library.html"]')?.remove();
    secondary.hidden = !secondary.querySelector('a');
    header.insertBefore(tabs, secondary);
  } else {
    header.append(tabs);
  }
})();
