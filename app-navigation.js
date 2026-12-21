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
  // scripts (Home) runs its own copies, which match it, so it keeps the flow. The logger has all three too
  // since Repeat (2026-12-19), so it keeps the flow; with a workout open there "+" is Add exercise before any of this
  // runs (review D1-2 C3).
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

  // ---------- One move per tap (Feel plan, Release 2 prototype, 2026-12-21) ----------
  // Every page has a depth: the five tabs 0; Settings and a finished workout's summary 1 (lead's ruling: the summary
  // opened from Home is a push); About, the AI Coach and an exercise profile 2 (each is opened from a depth-1 page or a
  // Settings row as well as from a tab, so each is a push from all of them). The logger (workout.html without ?summary)
  // is not in the stack: it is a cover that rises from the bottom and leaves the same way (owner's decision). A profile
  // opened from the logger is a push on top of it, and coming back from the profile is the reverse.
  // The move is worked out from the two pages, never from the browser's history: iPhones before iOS 26.2 cannot say
  // which way a page change went. from, to: "file.html?query" or a full address. leavingCover: the old page opened as
  // the logger, which may since have turned into its summary in place (workout.js replaceState), so it still leaves
  // as a cover. Gives 'push', 'reverse', 'fade', 'rise' or 'lower'.
  const pageDepths = { 'index.html': 0, 'nutrition.html': 0, 'history.html': 0, 'program.html': 0, 'library.html': 0, 'offline.html': 0,
    'settings.html': 1, 'about.html': 2, 'coach.html': 2 };
  function pagePlace(address) {
    const text = String(address);
    const [pathPart, query = ''] = text.split('#')[0].split('?');
    const file = pathPart.split('/').pop() || 'index.html';
    if (file === 'workout.html') return new URLSearchParams(query).get('summary') ? { file: 'summary', depth: 1 } : { file, cover: true };
    if (Object.hasOwn(pageDepths, file)) return { file, depth: pageDepths[file] };
    return { file, depth: 2, profile: true };   // any other page is an exercise profile
  }
  // overCover: the old page is a profile opened on top of the logger (from it, or from another such profile), so the
  // logger is under it and going to it is the way back. A profile opened from anywhere else starts the logger as a
  // cover, which rises (review S1). belowCover: the new page is a profile the logger was opened from, so coming back to
  // it from the logger lowers the cover.
  // uaVisual (Release 2, G3): the browser has already animated this change itself (the iPhone's edge-swipe Back,
  // hasUAVisualTransition), so the page's own move is skipped: 'none'.
  function pageMove(from, to, { leavingCover = false, overCover = false, belowCover = false, uaVisual = false } = {}) {
    if (uaVisual) return 'none';
    if (from == null || to == null) return 'fade';
    const a = pagePlace(from), b = pagePlace(to);
    const fromCover = Boolean(a.cover || leavingCover);
    if (a.file === b.file) return 'fade';   // the same page at another address
    if (b.cover) return a.profile && overCover ? 'reverse' : fromCover ? 'fade' : 'rise';
    if (fromCover) return b.profile && !belowCover ? 'push' : 'lower';
    return b.depth > a.depth ? 'push' : b.depth < a.depth ? 'reverse' : 'fade';
  }
  // The exercise picture (Release 2, G3): Library to a profile is a push with the picture matched, the card's picture
  // growing into the profile's, and the way back the reverse. Only between the Library and a profile, only for a push
  // or its reverse, never under Reduce Motion (the page then fades and the picture with it).
  function matchesPicture(from, to, move) {
    if (from == null || to == null) return false;
    const [a, b] = [pagePlace(from), pagePlace(to)];
    return (move === 'push' && a.file === 'library.html' && b.profile === true)
      || (move === 'reverse' && a.profile === true && b.file === 'library.html');
  }

  // Node (tools/test-start-flow.cjs, tools/test-app-shell.cjs, tools/test-page-moves.cjs) reads the list and the rules;
  // a page builds the bar.
  if (typeof module === 'object' && module.exports) {
    module.exports = { destinations, currentTab, startLabel, plusRoute, backLink, workoutBar, elapsedText, pageMove, pagePlace, matchesPicture };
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

  // ---------- The move (pageMove above), and the tap-to-first-frame readout ----------
  // The page being left writes where it was (and the tap that left it) for this tab only, in sessionStorage, which is
  // gone when the app closes: no saved data. The page arriving reads it at pagereveal, before its first frame, and
  // marks <html data-move> for the rules in styles.css. Where the browser knows the page before (the Navigation API,
  // Chrome and iOS 26.2) that is used when the note is missing. A browser without page-to-page transitions has no
  // viewTransition here and changes page plainly, as before.
  const placeOf = (where = location) => (where.pathname.split('/').pop() || 'index.html') + where.search;
  // The address this page was opened at: a page may change its own before it shows (the logger drops a summary it
  // cannot find, Progress adds ?view=), and the move is for the page that was asked for.
  const openedAt = (() => { try { return placeOf(new URL(performance.getEntriesByType('navigation')[0].name)); } catch { return placeOf(); } })();
  const openedAsCover = pagePlace(openedAt).cover === true;
  const note = {
    read(key) { try { return JSON.parse(sessionStorage.getItem(key)); } catch { return null; } },
    // true when written: storage blocked (Safari's settings, private mode) gives no move and no readout.
    write(key, value) { try { if (value === null) sessionStorage.removeItem(key); else sessionStorage.setItem(key, JSON.stringify(value)); return true; } catch { return false; } },
  };
  // The readout is off unless asked for (Release 2 proper, owner's decision): ?timing=1 shows it for this session,
  // ?timing=0 hides it again and clears it. Never on the live host (*.github.io), whatever the address says.
  const liveHost = /(^|\.)github\.io$/.test(location.hostname);
  const timingFlag = new URLSearchParams(location.search).get('timing');
  if (timingFlag === '1') note.write('feel-timing', true);
  if (timingFlag === '0') { note.write('feel-timing', false); note.write('feel-timing-log', null); }
  const timing = !liveHost && note.read('feel-timing') === true;
  // A tap on a tab: { href, down, at } in ms since the epoch: touch-down, and the lift (click) the page change starts
  // from (review S5). A touch that turns into a scroll is dropped, and so is a tap older than 5 s.
  let lastTap = null;
  let tabDown = null;
  // Pressed at touch-down (styles.css .is-pressed): the tapped tab, row or card shows pressed from the first touch,
  // before anything loads, and one that opens a page stays pressed until that page shows (at most 1 s). :active alone
  // can come late on an iPhone and ends with the touch, long before the next page is ready. A scroll (pointercancel)
  // lets go of it.
  // Tabs and the bars press at once; rows and cards, which sit in lists that scroll, wait 80 ms, as an iPhone's own
  // lists do, so a scroll that starts on a row does not flash it (review Could 4).
  const pressables = '.app-tab, .app-back, .workout-bar, .settings-link, .exercise-result, .home-preview, .program-card, .program-box, .program-exercise-open, .history-page .row';
  const instant = '.app-tab, .app-back, .workout-bar';
  let pressed = null;
  let pressTimer = 0;
  let pressWait = 0;
  const release = () => { clearTimeout(pressTimer); clearTimeout(pressWait); pressed?.classList.remove('is-pressed'); pressed = null; };
  document.addEventListener('pointerdown', event => {
    const tab = event.target.closest?.('a.app-tab');
    tabDown = tab ? { href: tab.getAttribute('href'), down: performance.timeOrigin + event.timeStamp } : null;
    release();
    if (event.button > 0) return;
    const target = event.target.closest?.(pressables) ?? null;
    if (!target) return;
    pressed = target;
    if (target.matches(instant)) target.classList.add('is-pressed');
    else pressWait = setTimeout(() => { if (pressed === target) target.classList.add('is-pressed'); }, 80);
  }, { capture: true, passive: true });
  document.addEventListener('click', event => {
    const tab = event.target.closest?.('a.app-tab');
    const href = tab?.getAttribute('href');
    const at = performance.timeOrigin + event.timeStamp;
    lastTap = tab ? { href, down: tabDown?.href === href ? tabDown.down : at, at } : null;
    tabDown = null;
  }, { capture: true });
  document.addEventListener('pointerup', event => {
    if (!pressed) return;
    const opens = event.target.closest?.('a[href]') && !event.target.closest('a[href^="#"]');
    if (opens) pressTimer = setTimeout(release, 1000);
    else release();
  }, { capture: true, passive: true });
  document.addEventListener('pointercancel', () => { release(); tabDown = null; }, { capture: true, passive: true });
  window.addEventListener('pageshow', release);
  // pagehide too, in case a browser has the transition but not pageswap: the old page is hidden before the new one shows.
  let overCover = false;   // this page is a profile on top of the logger (pageMove), worked out at its first reveal
  let revealed = false;
  // The browser's own move (Release 2, G3): an iPhone's edge-swipe Back is animated by the browser itself, which says
  // so on the navigate event (hasUAVisualTransition, where the Navigation API is). The page's move is then skipped on
  // both sides, so it never plays twice. Without the API nothing is known and the move plays as before.
  let uaVisual = false;
  window.navigation?.addEventListener?.('navigate', event => { uaVisual = Boolean(event.hasUAVisualTransition); });
  // Where this page is going, for the matched picture: the browser's word for it where it has one, else the last link
  // or Back link tapped (a link's click comes before the page change it starts).
  let lastLink = null;
  document.addEventListener('click', event => {
    const link = event.target.closest?.('a[href]');
    lastLink = link && !link.getAttribute('href').startsWith('#') ? { href: link.href, at: Date.now() } : null;
  }, { capture: true });
  const goingTo = event => {
    try {
      const to = new URL(event?.activation?.entry?.url ?? (lastLink && Date.now() - lastLink.at < 5000 ? lastLink.href : ''));
      return to.origin === location.origin ? placeOf(to) : null;
    } catch { return null; }
  };
  // leftPicture: this page named its picture as it was left (review M1). The page arriving names its own only then.
  let leftPicture = false;
  const leaving = () => {
    // pagehide after pageswap writes the same note again; the browser's own move and the picture are kept from the first.
    const written = note.write('feel-from', { from: openedAt, cover: openedAsCover, overCover, at: Date.now(), ua: uaVisual, picture: leftPicture,
      tap: lastTap && Date.now() - lastTap.at < 5000 ? lastTap : null });
    // A link is used once (Fable review S2): a page kept for Back must not take its old link for where it goes next.
    lastLink = null;
    return written;
  };
  window.addEventListener('pageswap', event => {
    // A name left by an earlier change that did not happen (a second tap while the page was being left) or by a move
    // still arriving goes first: the browser's picture of this page holds only what this change named (Fable review S1).
    clearPicture();
    leftPicture = false;
    if (event.viewTransition && uaVisual) event.viewTransition.skipTransition();
    else if (event.viewTransition) {
      // The old side of the matched picture, named before the browser takes its picture of this page. Only a picture
      // that has loaded: a broken one would carry its words (review C2).
      const to = goingTo(event);
      const move = to && pageMove(openedAt, to, { overCover });
      if (to && matchesPicture(openedAt, to, move) && !calmMotion()) {
        const picture = pagePlace(openedAt).profile ? profilePicture() : libraryPicture(to);
        if (picture && pictureLoaded(picture)) { namePicture(picture); leftPicture = true; }
      }
    }
    // The page arriving names its side only from the note: if the note could not be written, nothing is named here
    // either, so no picture goes loose (Fable review C2).
    if (!leaving() && leftPicture) { clearPicture(); leftPicture = false; }
  });
  window.addEventListener('pagehide', leaving);
  // ---------- the matched picture (matchesPicture above) ----------
  // The card's picture in the Library and the movement picture on the profile get one name for the length of the move,
  // so the browser draws one picture changing size and place between them. The card draws its picture inside a box
  // (object-fit: contain), so for the move it is given the picture's own size, centred where it was: the two then have
  // the same shape and nothing stretches. On the profile the whole movement figure is named (review S1), so its grey
  // cover (.paint-cover, AGENTS.md), leader line and dot move with the picture; its box is the picture's.
  // The two sides agree (review M1): the page left says in its note whether it named its picture, and the page arriving
  // names its own only then. When it cannot (its card out of sight, not in the list, or no card at all), the lone picture
  // leaves with the page it was on (styles.css, an old picture with no new one: :only-child, whatever the script did;
  // data-picture="alone" marks it). A card in sight whose picture has not loaded yet
  // is still named: the profile's picture is carried into it (data-picture="early").
  const PICTURE = 'exercise-picture';
  const calmMotion = () => Boolean(window.matchMedia?.('(prefers-reduced-motion: reduce)').matches);
  const inSight = node => {
    const box = node.getBoundingClientRect();
    return box.width > 0 && box.height > 0 && box.bottom > 0 && box.top < innerHeight && box.right > 0 && box.left < innerWidth;
  };
  function libraryPicture(profile) {
    const file = pagePlace(profile).file;
    const link = [...document.querySelectorAll('.exercise-result-link')].find(each => each.getAttribute('href') === file);
    const picture = link?.closest('.exercise-result')?.querySelector(':scope > img');
    return picture && inSight(picture) ? picture : null;
  }
  function profilePicture() {
    const figure = document.querySelector('.profile-movement');
    return figure?.querySelector(':scope > img') && inSight(figure) ? figure : null;
  }
  const pictureLoaded = node => { const img = node.matches('img') ? node : node.querySelector(':scope > img'); return Boolean(img?.complete && img.naturalWidth); };
  let named = null;
  function namePicture(picture) {
    clearPicture();
    if (picture.closest('.exercise-result') && picture.naturalWidth && picture.naturalHeight) {
      // Its laid-out size, not as drawn: a pressed card is scaled down a little (.is-pressed), and the move keeps that.
      const box = { width: picture.offsetWidth, height: picture.offsetHeight };
      const ratio = picture.naturalWidth / picture.naturalHeight;
      let width = box.width, height = width / ratio;
      if (height > box.height) { height = box.height; width = height * ratio; }
      Object.assign(picture.style, { width: `${width.toFixed(2)}px`, height: `${height.toFixed(2)}px`,
        marginBlock: `${((box.height - height) / 2).toFixed(2)}px`, marginInline: `${((box.width - width) / 2).toFixed(2)}px` });
    }
    picture.style.viewTransitionName = PICTURE;
    named = picture;
  }
  function clearPicture() {
    delete document.documentElement.dataset.picture;
    if (!named) return;
    for (const property of ['view-transition-name', 'width', 'height', 'margin-block', 'margin-inline']) named.style.removeProperty(property);
    named = null;
  }
  // A page kept by the browser (Back to it) still carries the name it had when it was left. Only such a page: on a fresh
  // one pageshow comes mid-move, and would take the arriving picture's name (review S2).
  window.addEventListener('pageshow', event => { if (event.persisted && leftPicture) { clearPicture(); leftPicture = false; } });
  window.addEventListener('pagereveal', event => {
    // Safari may reveal a kept page before its pageshow: the name is cleared here, so pageshow must not clear again (fix check F2).
    clearPicture();
    leftPicture = false;
    const left = note.read('feel-from');
    note.write('feel-from', null);
    const fresh = left && Date.now() - left.at < 5000 ? left : null;
    // A profile is on the logger when it was opened from it (not come back to by Back: then the logger was opened from it).
    const isProfile = pagePlace(openedAt).profile === true;
    if (!revealed) {
      revealed = true;
      const traversed = performance.getEntriesByType?.('navigation')[0]?.type === 'back_forward';
      overCover = isProfile && !traversed && Boolean(fresh && (fresh.cover || (fresh.overCover && pagePlace(fresh.from).profile)));
    }
    const transition = event.viewTransition;
    let move = null;
    if (transition) {
      let from = fresh?.from ?? null;
      if (!from) {
        try {
          const before = new URL(window.navigation?.activation?.from?.url);
          if (before.origin === location.origin) from = placeOf(before);
        } catch { /* not known: a plain fade */ }
      }
      move = pageMove(from, openedAt, { leavingCover: Boolean(fresh?.cover), overCover: Boolean(fresh?.overCover),
        belowCover: isProfile && !overCover && Boolean(fresh?.cover), uaVisual: Boolean(fresh?.ua) });
      if (move === 'none') transition.skipTransition();
      else {
        const root = document.documentElement;
        // Each move has its own mark, so the end of an earlier one never clears a later one's (review Could 7).
        const mark = `page-${performance.now()}`;
        root.dataset.move = move;
        root.dataset.moveId = mark;
        transition.types?.add?.(move);
        // The new side of the matched picture. A profile's picture that has not loaded yet has nothing to show, so the
        // card's picture is carried to its place and stays until the move ends (data-picture="early", styles.css).
        if (fresh?.picture && matchesPicture(from, openedAt, move) && !calmMotion()) {
          const picture = isProfile ? profilePicture() : libraryPicture(from);
          if (picture) {
            namePicture(picture);
            if (!pictureLoaded(picture)) root.dataset.picture = 'early';
          } else root.dataset.picture = 'alone';
        }
        const done = () => { if (root.dataset.moveId === mark) { delete root.dataset.move; delete root.dataset.moveId; clearPicture(); } };
        transition.finished.then(done, done);
      }
    }
    // The readout: from touch-down on a tab to the first frame of the page it opened (its move's first frame).
    const tap = fresh?.tap;
    if (timing && tap && tap.href === placeOf().split('?')[0]) {
      const started = transition ? transition.ready.catch(() => {}) : Promise.resolve();
      started.then(() => requestAnimationFrame(() => {
        const ms = Math.round(performance.timeOrigin + performance.now() - tap.at);
        const held = Math.max(0, Math.round(tap.at - tap.down));
        const log = (note.read('feel-timing-log') ?? []).concat({ tab: tap.href, ms, held, move: move ?? 'none' }).slice(-60);
        note.write('feel-timing-log', log);
        drawTiming();
      }));
    }
  });
  function drawTiming() {
    if (!timing || !document.body) return;
    let box = document.querySelector('.feel-timing');
    if (!box) {
      box = document.createElement('div');
      box.className = 'feel-timing';
      box.setAttribute('aria-hidden', 'true');
      document.body.append(box);
    }
    const log = note.read('feel-timing-log') ?? [];
    const median = list => { const s = [...list].sort((x, y) => x - y); return s[Math.floor((s.length - 1) / 2)]; };
    // The main number runs from the finger's lift (when the page change starts) to the first frame drawn after the new
    // page's move is ready (about one frame after the move's own first frame). The hold, touch-down to lift, is beside it.
    const lines = destinations.map(([href, label]) => {
      const runs = log.filter(entry => entry.tab === href);
      if (!runs.length) return `${label} –`;
      const last = runs.at(-1);
      return `${label} ${last.ms} ms (+${last.held ?? 0} held) · median ${median(runs.map(entry => entry.ms))}, ${runs.length}×`;
    });
    box.textContent = ['Lift to first frame (+ finger held)', ...lines].join('\n');
  }
  if (timing) {
    if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', drawTiming, { once: true });
    else drawTiming();
  }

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
