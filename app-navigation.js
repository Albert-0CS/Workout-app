(() => {
  // The tab bar (changed 2026-12-08): Home, Nutrition, Progress, Program and Library, and a round "+" that starts a
  // workout through start-flow.js. Log left the bar: "+" is the one way in, and the logger marks no tab.
  // Progress is history.html (workout history and stats, with its Workouts | Nutrition switch).
  const destinations = [
    ['index.html', 'Home', 'house'],
    ['nutrition.html', 'Nutrition', 'fork-knife'],
    ['history.html', 'Progress', 'chart'],
    ['program.html', 'Program', 'calendar'],
    ['library.html', 'Library', 'books'],
  ];
  const startLabel = 'Start a workout';   // the name of "+"
  // The tab a page marks: its own, none on the logger or the About page (2026-12-13, the lead's ruling: About is reached
  // from Home's Your data, not a tab), and Library on an exercise profile (any other page not listed).
  const unmarked = ['workout.html', 'about.html'];
  const currentTab = page => destinations.some(([href]) => href === page) ? page : unmarked.includes(page) ? null : 'library.html';
  // What "+" does once the logger's own Add exercise has said no (2026-12-09, review item 10). A page that was open while
  // a new version of the app took over (the offline worker changed: controllerchange) would fetch the new version's
  // scripts for the start flow and run them beside its own older ones, so it opens the logger instead, which is the
  // flow's own fallback (it resumes a workout in progress or opens an empty one). A page that already has the three
  // scripts (Home) runs its own copies, which match it, so it keeps the flow. The logger loads program.js and
  // workout-storage.js but not start-flow.js, so a stale logger takes the logger route; with a workout open there "+"
  // is Add exercise before any of this runs (review D1-2 C3).
  const plusRoute = ({ stale, loaded }) => (stale && !loaded ? 'logger' : 'flow');
  // Node (tools/test-start-flow.cjs, tools/test-app-shell.cjs) reads the list and the rules; a page builds the bar.
  if (typeof module === 'object' && module.exports) {
    module.exports = { destinations, currentTab, startLabel, plusRoute };
    return;
  }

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

  // A page served by an earlier offline worker that a new one replaces while it is open is stale (see plusRoute).
  // The first worker taking control of a page it did not serve is not a new version, so it does not count. Compared at
  // the tap, so a page that missed controllerchange (restored from the back/forward cache) is caught too (review D1-2 C2).
  const servedBy = 'serviceWorker' in navigator ? navigator.serviceWorker.controller : null;
  const isStale = () => Boolean(servedBy) && navigator.serviceWorker.controller !== servedBy;

  // Safari on the iPhone shows :active (the pressed state of every button, styles.css) only on a page with a touch
  // listener; this one does nothing else (review D1-1 S2).
  document.addEventListener('touchstart', () => {}, { passive: true });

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
  const current = currentTab(page);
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
    // The label is its own element so the narrowest phones can hide it from sight (styles.css, below 360 px) while it
    // stays the tab's name for a screen reader. It is the last child, as the browser checks read it.
    const text = document.createElement('span');
    text.className = 'app-tab-label';
    text.textContent = label;
    link.append(glyph, text);
    tabs.append(link);
  }

  // "+": start-flow.js decides (resume, the sheet, or an empty workout). Pages that don't load it or the storage
  // scripts fetch them on the first tap (all in the offline set). If one fails or doesn't answer within 3 s, the logger
  // opens as it is (review 2, O2 and O3): it resumes a workout in progress, and otherwise opens an empty workout held in
  // memory only (since the logger redesign there is no setup step), so nothing is saved until an exercise is added.
  // On the logger with a workout open (workout.js's window.workoutLogger), "+" opens Add exercise instead and is named
  // "Add exercise"; workout.js keeps the name in step as the workout opens and finishes.
  const plus = document.createElement('button');
  plus.type = 'button';
  plus.className = 'app-start';
  plus.setAttribute('aria-label', window.workoutLogger?.canAddExercise?.() ? 'Add exercise' : startLabel);
  plus.innerHTML = '<span class="app-start-glyph" aria-hidden="true"></span>';
  const load = (ready, src) => ready() ? Promise.resolve() : new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = src;
    script.onload = resolve;
    script.onerror = reject;
    setTimeout(() => reject(new Error('timed out: ' + src)), 3000);
    document.head.append(script);
  });
  let busy = false;
  plus.addEventListener('click', async () => {
    if (busy) return;
    if (window.workoutLogger?.addExercise()) return;
    if (plusRoute({ stale: isStale(), loaded: Boolean(window.workoutProgram && window.workoutStorage && window.startFlow) }) === 'logger') {
      location.assign('workout.html');
      return;
    }
    busy = true;
    try {
      await load(() => window.workoutProgram, 'program.js');
      await load(() => window.workoutStorage, 'workout-storage.js');
      await load(() => window.startFlow, 'start-flow.js');
      window.startFlow.start(plus);
    } catch {
      location.assign('workout.html');
    } finally {
      busy = false;
    }
  });
  tabs.append(plus);

  const secondary = header.querySelector('.header-nav');
  if (secondary) {
    secondary.querySelector('a[href="library.html"]')?.remove();
    secondary.hidden = !secondary.querySelector('a');
    header.insertBefore(tabs, secondary);
  } else {
    header.append(tabs);
  }
})();
