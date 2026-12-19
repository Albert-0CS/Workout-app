(() => {
  // The tab bar (changed 2026-12-08): Home, Nutrition, Progress, Program and Library, and a round "+" that starts a
  // workout through start-flow.js. Log left the bar: "+" is the one way in, and the logger marks no tab.
  // Progress is history.html (Body | Workout | Nutrition).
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
  // Settings (2026-12-19, UX run U1) marks none either: it is reached from Home's gear.
  const unmarked = ['workout.html', 'about.html', 'coach.html', 'settings.html'];
  const currentTab = page => destinations.some(([href]) => href === page) ? page : unmarked.includes(page) ? null : 'library.html';
  // What "+" does once the logger's own Add exercise has said no (2026-12-09, review item 10). A page that was open while
  // a new version of the app took over (the offline worker changed: controllerchange) would fetch the new version's
  // scripts for the start flow and run them beside its own older ones, so it opens the logger instead, which is the
  // flow's own fallback (it resumes a workout in progress or opens an empty one). A page that already has the three
  // scripts (Home) runs its own copies, which match it, so it keeps the flow. The logger loads program.js and
  // workout-storage.js but not start-flow.js, so a stale logger takes the logger route; with a workout open there "+"
  // is Add exercise before any of this runs (review D1-2 C3).
  const plusRoute = ({ stale, loaded }) => (stale && !loaded ? 'logger' : 'flow');

  // The way back (2026-12-19, UX run U1): every page that is not a tab has a link at its top left, named for where it
  // goes, since the Home Screen app has no browser bar. A profile goes back to the Library (to the same filters when it
  // came from there), or to the logger when it was opened from a workout (to the summary when that was open); Settings
  // goes to Home; About and the AI Coach go back to the tab, Settings or About page they were opened from, else Home.
  // Tabs and the logger have none.
  // page: this page's file name. from: the page it was opened from, as "file.html?query" when it is one of the app's
  // own pages (same site), else null.
  const backNames = { ...Object.fromEntries(destinations.map(([href, label]) => [href, label])), 'settings.html': 'Settings', 'about.html': 'About' };
  function backLink(page, from = null) {
    if (destinations.some(([href]) => href === page) || page === 'workout.html' || page === 'offline.html') return null;
    const fromPage = typeof from === 'string' ? from.split(/[?#]/)[0] : null;
    if (page === 'settings.html') return { href: 'index.html', label: backNames['index.html'] };
    if (currentTab(page) === 'library.html') {
      // A profile. The library keeps its address (the filters picked); the logger opens as it is (it resumes the workout
      // in progress), never with an ?exercise= that would add one again. A finished workout's summary keeps its own
      // address, since the plain logger would be a new, empty workout (review M2).
      if (fromPage === 'library.html') return { href: from, label: backNames[fromPage] };
      if (fromPage === 'workout.html') {
        const summary = new URLSearchParams(from.split('#')[0].split('?')[1] ?? '').get('summary');
        return { href: summary ? `workout.html?summary=${encodeURIComponent(summary)}` : 'workout.html', label: 'Workout' };
      }
      return { href: 'library.html', label: backNames['library.html'] };
    }
    // Opened from the logger is not a case: its plain address may be a new workout, so that goes to Home.
    if (fromPage !== page && Object.hasOwn(backNames, fromPage ?? '')) return { href: fromPage, label: backNames[fromPage] };
    return { href: 'index.html', label: backNames['index.html'] };
  }

  // The running workout (2026-12-19, UX run U1): with a workout in progress, every page but the logger shows a small bar
  // above the tab bar with its name, the time since it started and Resume. draft: workoutStorage.readDraft().workout
  // (null when there is none, or it can't be read). now: the time in ms. Gives null when no bar shows.
  const NB = '\u00a0';
  function elapsedText(ms) {
    const minutes = Math.floor(ms / 60000);
    if (minutes < 60) return `${minutes}${NB}min`;
    return `${Math.floor(minutes / 60)}${NB}h ${minutes % 60}${NB}min`;
  }
  function workoutBar({ page, draft, now }) {
    if (page === 'workout.html' || !draft || typeof draft !== 'object') return null;
    const name = typeof draft.name === 'string' && draft.name.trim() ? draft.name.trim() : 'Workout';
    const start = typeof draft.startedAt === 'string' ? Date.parse(draft.startedAt) : NaN;
    // No start time (an older draft), or one in the future (a clock moved back): the bar names the workout only. After a
    // day, the time running is no longer the useful fact: the day it started is.
    if (!Number.isFinite(start) || start > now + 60000) return { name, time: null };
    const ms = Math.max(0, now - start);
    if (ms >= 864e5) {
      const date = new Date(start).toLocaleDateString('en-US', { month: 'short', day: 'numeric' }).replace(' ', NB);
      return { name, time: `Started ${date}` };
    }
    return { name, time: elapsedText(ms) };
  }

  // Node (tools/test-start-flow.cjs, tools/test-app-shell.cjs) reads the list and the rules; a page builds the bar.
  if (typeof module === 'object' && module.exports) {
    module.exports = { destinations, currentTab, startLabel, plusRoute, backLink, workoutBar, elapsedText };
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

  // ---------- the way back (backLink above) ----------
  // The page it came from counts only when it is one of the app's own pages, in the same folder as this one.
  const fromPage = (() => {
    try {
      const from = new URL(document.referrer);
      const here = location.pathname.replace(/[^/]*$/, '');
      if (from.origin !== location.origin || from.pathname.replace(/[^/]*$/, '') !== here) return null;
      return (from.pathname.split('/').pop() || 'index.html') + from.search;
    } catch {
      return null;
    }
  })();
  // The same page, whatever its in-page part: the Library keeps its muscle filters after the # (library.js), which a
  // referrer never carries, so the link can't name them (review M1).
  const samePage = (a, b) => {
    try {
      const [x, y] = [new URL(a), new URL(b)];
      return x.origin === y.origin && x.pathname === y.pathname && x.search === y.search;
    } catch {
      return false;
    }
  };
  // How many steps back the link's own page is, or 0 when it is not the page before this one. In-page jumps on this page
  // (History, the skip link) are entries of their own and are passed over. Without the Navigation API (iPhones before
  // iOS 26.2) only the referrer is known, so it counts only while nothing can stand between: this page was opened by a
  // link, in this tab, and no in-page jump was made since.
  const openedInTab = history.length > 1;   // false in a new tab: there is nothing to go back to
  let jumped = false;
  window.addEventListener('hashchange', () => { jumped = true; });
  const stepsBack = href => {
    const entries = window.navigation?.entries?.();
    const at = window.navigation?.currentEntry?.index;
    if (entries && typeof at === 'number') {
      let i = at - 1;
      while (i >= 0 && samePage(entries[i].url, location.href)) i -= 1;
      return i >= 0 && samePage(entries[i].url, href) ? at - i : 0;
    }
    const opened = performance.getEntriesByType?.('navigation')[0]?.type;
    return opened === 'navigate' && !jumped && openedInTab && samePage(document.referrer, href) ? 1 : 0;
  };
  const main = document.getElementById('main-content');
  const back = backLink(page, fromPage);
  if (back && main) {
    const link = document.createElement('a');
    link.className = 'app-back';
    link.href = back.href;
    link.dataset.appBack = '';
    const chevron = document.createElement('span');
    chevron.className = 'app-back-chevron';
    chevron.setAttribute('aria-hidden', 'true');
    const words = document.createElement('span');
    words.textContent = back.label;
    // Its name starts with its visible word and then says what it does: "Library, back".
    const said = document.createElement('span');
    said.className = 'app-sr';
    said.textContent = ', back';
    link.append(chevron, words, said);
    // Where the page before this one is the link's own page, Back is the browser's: that page comes back as it was left
    // (its scroll, its filters, an open list). Otherwise the link opens its page anew.
    link.addEventListener('click', event => {
      if (event.metaKey || event.ctrlKey || event.shiftKey) return;
      const steps = stepsBack(link.href);
      if (!steps) return;
      event.preventDefault();
      history.go(-steps);
    });
    // A profile's row ends with the jump to its History (styles.css shows it in the installed app only).
    if (current === 'library.html' && document.getElementById('history')) {
      const row = document.createElement('div');
      row.className = 'app-back-row';
      const jump = document.createElement('a');
      jump.className = 'history-link';
      jump.href = '#history';
      jump.dataset.appHistory = '';
      const arrow = document.createElement('span');
      arrow.setAttribute('aria-hidden', 'true');
      arrow.textContent = '↓';
      jump.append('History ', arrow);
      row.append(link, jump);
      main.prepend(row);
    } else main.prepend(link);
  }

  // ---------- the running workout (workoutBar above) ----------
  // Read only through workout-storage.js (readDraft); nothing is saved. Pages that don't load it fetch it once (it is in
  // the offline set), after the page is drawn; the bar is fixed, so it moves nothing when it lands.
  if (page === 'workout.html') return;
  const bar = document.createElement('a');
  bar.className = 'workout-bar';
  bar.href = 'workout.html';
  bar.dataset.workoutBar = '';
  bar.hidden = true;
  const sep = () => { const comma = document.createElement('span'); comma.className = 'app-sr'; comma.textContent = ', '; return comma; };
  const barName = document.createElement('span');
  barName.className = 'workout-bar-name';
  const barTime = document.createElement('span');
  barTime.className = 'workout-bar-time';
  const barText = document.createElement('span');
  barText.className = 'workout-bar-text';
  const barTimeWords = document.createElement('span');
  barTime.append(sep(), barTimeWords);
  // Said before the name, so "Push A" has a meaning for a screen reader (review C2).
  const barLead = document.createElement('span');
  barLead.className = 'app-sr';
  barLead.textContent = 'Workout in progress, ';
  barText.append(barLead, barName, barTime);
  const barGo = document.createElement('span');
  barGo.className = 'workout-bar-go';
  barGo.textContent = 'Resume';
  bar.append(barText, sep(), barGo);
  document.body.append(bar);
  let ticking = null;
  // Home's Workout card has its own Resume button: while any of it is in sight above the tab bar, the bar stays away, so
  // it neither repeats the button nor covers it (review S8). Measured as the bar is drawn, so nothing flashes; after that
  // an observer says when the button comes or goes, and it is found again when home.js draws the card again.
  const card = page === 'index.html' ? document.querySelector('[data-workout-panel]') : null;
  const cardResume = () => card?.querySelector('a.start-workout-button[href="workout.html"]') ?? null;
  const viewFoot = () => { const top = tabs.getBoundingClientRect().top; return top > window.innerHeight / 2 ? top : window.innerHeight; };
  const cardResumes = () => {
    const box = cardResume()?.getBoundingClientRect();
    return Boolean(box && box.height && box.bottom > 0 && box.top < viewFoot());
  };
  let cardWatch = null;
  function watchCard() {
    cardWatch?.disconnect();
    cardWatch = null;
    const button = cardResume();
    if (!button || !('IntersectionObserver' in window)) return;
    cardWatch = new IntersectionObserver(drawBar, { rootMargin: `0px 0px -${Math.max(0, Math.round(window.innerHeight - viewFoot()))}px 0px` });
    cardWatch.observe(button);
  }
  function drawBar() {
    let draft = null;
    try { draft = window.workoutStorage.readDraft().workout; } catch { draft = null; }
    const shown = workoutBar({ page, draft, now: Date.now() });
    const inSight = Boolean(shown) && !cardResumes();
    bar.hidden = !inSight;
    document.documentElement.classList.toggle('has-workout-bar', inSight);
    // "+" resumes the workout in progress (start-flow.js), so it says so, and shows a ring.
    plus.classList.toggle('is-running', Boolean(shown));
    if (!window.workoutLogger?.canAddExercise?.()) plus.setAttribute('aria-label', shown ? 'Resume workout' : startLabel);
    if (!shown) { clearInterval(ticking); ticking = null; return; }
    barName.textContent = shown.name;
    barTimeWords.textContent = shown.time ?? '';
    barTime.hidden = !shown.time;
    if (!ticking) ticking = setInterval(() => { if (document.visibilityState === 'visible') drawBar(); }, 15000);
  }
  function watchBar() {
    drawBar();
    if (card) {
      watchCard();
      new MutationObserver(() => { drawBar(); watchCard(); }).observe(card, { childList: true });
      window.addEventListener('resize', () => { drawBar(); watchCard(); });
    }
    window.addEventListener('storage', event => { if (window.workoutStorage.isWorkoutChange(event)) drawBar(); });
    window.addEventListener('pageshow', event => { if (event.persisted) drawBar(); });
    document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') drawBar(); });
  }
  if (window.workoutStorage) watchBar();
  else load(() => window.workoutStorage, 'workout-storage.js').then(watchBar, () => { /* no bar: the page works as before */ });
})();
