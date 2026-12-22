// The first run (2026-12-19, UX run U4): on a phone with nothing saved, Home's welcome is three short steps instead of
// paragraphs: your goal, a program, food targets. Each can be skipped, and skipping leaves the app as it is. After them
// comes the install hint as one line. The setups themselves are the existing ones (program.html, nutrition.html).
//   Who sees it: only someone with nothing saved. Anything saved, and any read that fails or is slow, counts as data.
//   What it keeps: nothing in the backup and no new saved record. How far you are is kept for the visit (sessionStorage);
//   Got it writes the welcome key that was already there.
// The rules are pure (tests: tools/test-first-run.cjs). start() draws the card; home.js calls it.
(function (root) {
  'use strict';

  // ---------- who sees it ----------
  // Keys of this app that are not something you saved: switches and notes the app keeps for itself. Any other key with
  // something in it counts as data, so a key added later is safe without a change here.
  const prefix = 'workout-optimizer:';
  const notData = new Set(['welcome', 'keep-asked', 'progress-view', 'rest-sound', 'weight-unit'].map(name => prefix + name));
  const emptyValue = value => value === null || ['', 'null', '[]', '{}'].includes(value.trim());
  // store: localStorage. true when anything is saved in it, or when it cannot be read.
  function hasSavedKeys(store) {
    try {
      for (let i = 0; i < store.length; i++) {
        const key = store.key(i);
        if (key.startsWith(prefix) && !notData.has(key) && !emptyValue(store.getItem(key))) return true;
      }
      return false;
    } catch {
      return true;
    }
  }

  // The nutrition database (food, water, steps, targets, measurements, photos): false only when every store was counted
  // and is empty, or the database does not exist. It is opened with no version, so nothing is created or upgraded here
  // (as readHistoryLog in nutrition-storage.js), and it counts rather than reads, so a record the app can't show counts.
  const databaseName = 'workout-optimizer-nutrition';
  const waitMs = 1000;
  function hasSavedFood({ idb, timeoutMs = waitMs }) {
    return new Promise(resolve => {
      let settled = false;
      let fresh = false;
      const finish = value => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve(value);
      };
      const timer = setTimeout(() => finish(true), timeoutMs);
      let request;
      try { request = idb.open(databaseName); } catch { finish(true); return; }
      request.onupgradeneeded = () => {
        fresh = true;
        try { request.transaction.abort(); } catch { /* already gone */ }
      };
      request.onerror = event => { if (fresh) event?.preventDefault?.(); finish(!fresh); };
      request.onsuccess = () => {
        const db = request.result;
        const close = () => { try { db.close(); } catch { /* closed already */ } };
        if (settled || fresh) { close(); finish(!fresh); return; }
        db.onversionchange = close;
        try {
          const names = [...db.objectStoreNames];
          const tx = db.transaction(names, 'readonly');
          let records = 0;
          for (const name of names) {
            const count = tx.objectStore(name).count();
            count.onsuccess = () => { records += count.result; };
          }
          tx.oncomplete = () => { close(); finish(records > 0); };
          tx.onabort = tx.onerror = () => { close(); finish(true); };
        } catch { close(); finish(true); }
      };
    });
  }

  // What the top of Home shows. 'steps': the first run. 'line': the install hint as one line, after the steps in this
  // visit. 'install': the install card. 'none': nothing. dismissed: Got it was pressed, once, for good. The installed app
  // needs no install hint, but a new one starts empty (an iPhone gives it storage of its own), so it gets the steps.
  function shows({ preview = false, dismissed = false, installed = false, done = false, data = true }) {
    if (preview || dismissed) return 'none';
    if (!data && !done) return 'steps';
    if (installed) return 'none';
    return done ? 'line' : 'install';
  }

  // ---------- the steps ----------
  const goals = [{ key: 'lose', name: 'Lose weight' }, { key: 'hold', name: 'Maintain' }, { key: 'gain', name: 'Gain' }, { key: 'log', name: 'Just log' }];
  // Just log wants no targets, so it is not asked about them.
  const stepsFor = goal => (goal === 'log' ? ['goal', 'program'] : ['goal', 'program', 'targets']);
  // Where the answers lead once the steps are over, or null to stay on Home. With both picked, the targets come first and
  // the program setup follows them (nutrition.js, then=program): a program saved first would end the first run early.
  function destination({ goal = null, program = false, targets = false }) {
    if (!targets) return program ? 'program.html?new=1' : null;
    // The goal goes after '#', which a browser never sends to a server: before the offline worker is in control (a first
    // visit), the page is fetched from the host, and the answer must not go with it (security pass 2026-12-21, S1).
    const aim = ['lose', 'hold', 'gain'].includes(goal) ? `#goal=${goal}` : '';
    return `nutrition.html?targets=1${program ? '&then=program' : ''}${aim}`;
  }
  // How far this visit got, checked. Anything else starts at the first step.
  const visitKey = 'workout-optimizer:first-run';
  function readVisit(text) {
    let saved = null;
    try { saved = JSON.parse(text); } catch { /* start again */ }
    const goal = goals.some(({ key }) => key === saved?.goal) ? saved.goal : null;
    return { step: stepsFor(goal).includes(saved?.step) ? saved.step : 'goal', goal, program: saved?.program === true, done: saved?.done === true };
  }

  const api = { hasSavedKeys, hasSavedFood, shows, goals, stepsFor, destination, readVisit, visitKey, waitMs };
  if (typeof module === 'object' && module.exports) { module.exports = api; return; }

  // ---------- the card ----------
  const doc = root.document;
  function el(tag, attrs = {}, ...children) {
    const node = doc.createElement(tag);
    for (const [key, value] of Object.entries(attrs)) {
      if (key === 'onclick') node.addEventListener('click', value);
      else node.setAttribute(key, value);
    }
    node.append(...children.filter(Boolean));
    return node;
  }

  // box: [data-first-run]. preview, installed, dismissed: as home.js reads them. device: "phone" or "device".
  // how: the paragraphs with this device's way to install. showInstall(on): the install card, shown or hidden.
  // dismiss(): writes the welcome key. leave(): focus to the page's main action.
  function start({ box, preview, installed, dismissed, device, how, showInstall, dismiss, leave }) {
    let visit = readVisit(null);
    try { visit = readVisit(root.sessionStorage.getItem(visitKey)); } catch { /* starts at the first step */ }
    const keep = change => {
      Object.assign(visit, change);
      try { root.sessionStorage.setItem(visitKey, JSON.stringify(visit)); } catch { /* kept on this page only */ }
    };
    let showing = null;
    // The second tap of a double tap never answers the next step, and its press does not move focus off the title.
    let changedAt = -Infinity;
    // Back, then Back again at once, are both meant: only a tap landing on another button is held.
    let wentBack = false;
    const early = event => event.isTrusted && root.performance.now() - changedAt < 350 && !(wentBack && event.target.closest('[data-first-run-back]'));
    const tapped = run => event => { if (!early(event)) { wentBack = event.currentTarget.hasAttribute('data-first-run-back'); run(); } };
    box.addEventListener('mousedown', event => { if (early(event)) event.preventDefault(); });
    const button = (text, data, run, kind = '') => el('button', { class: `button ${kind}`.trim(), type: 'button', [`data-first-run-${data}`]: '', onclick: tapped(run) }, text);

    function draw(nodes, from = null) {
      box.replaceChildren(...nodes);
      box.hidden = false;
      if (from === null) return;
      changedAt = root.performance.now();
      for (const node of nodes) {
        node.style.setProperty('--swap-from', from);
        node.classList.add('swap-in');
      }
      box.querySelector('h2, [data-first-run-line]').focus({ preventScroll: true });
    }
    const views = {
      goal: () => ({ title: 'What\'s your goal?',
        // An iPhone gives the installed app storage of its own: what is set up in the browser would stay behind.
        hint: device === 'phone' && !installed && 'Planning to add it to your Home Screen? Do that first: the installed app keeps its own data.',
        note: `Everything stays on this ${device} unless you turn on the AI coach or look up a food online. No account.`,
        choices: goals.map(({ key, name }) => {
          const choice = button(name, 'goal', () => next({ goal: key }));
          choice.dataset.firstRunGoal = key;
          if (visit.goal) choice.setAttribute('aria-pressed', String(visit.goal === key));
          return choice;
        }) }),
      program: () => ({ title: 'Follow a program?', text: 'It plans your training days and sets your next weights. You can add one at any time.',
        choices: [button('Set up a program', 'yes', () => next({ program: true })), button('I\'ll just log', 'no', () => next({ program: false }))] }),
      targets: () => ({ title: 'Set food targets?',
        text: `Daily calories and protein${{ lose: ' to lose weight', hold: ' to maintain your weight', gain: ' to gain weight' }[visit.goal] ?? ''}, from a few questions.${visit.program ? ' Your program comes next.' : ''}`,
        choices: [button('Set food targets', 'yes', () => finish(true)), button('Later', 'no', () => finish(false))] }),
    };
    function drawStep(from = null) {
      const steps = stepsFor(visit.goal);
      const at = steps.indexOf(visit.step);
      const { title, text, hint, note, choices } = views[visit.step]();
      box.dataset.firstRun = visit.step;
      draw([
        el('div', { class: 'home-welcome-head' },
          // The count is part of the heading, so it is spoken as focus comes to it.
          el('h2', { class: 'home-card-title', id: 'first-run-title', tabindex: '-1' },
            el('span', { class: 'first-run-count' }, `${at === 0 ? 'Welcome · ' : ''}Step ${at + 1} of ${steps.length}`), ' ', el('span', { id: 'first-run-question' }, title)),
          // Skip ends the steps at once.
          at === 0 ? button('Skip', 'skip', () => { keep({ goal: null, program: false }); finish(false); }, 'button-quiet') : button('Back', 'back', () => { keep({ step: steps[at - 1] }); drawStep('-16px'); }, 'button-quiet')),
        text && el('p', {}, text),
        el('div', { class: 'first-run-choices', role: 'group', 'aria-labelledby': 'first-run-question' }, ...choices),
        hint && el('p', { class: 'first-run-note', 'data-first-run-hint': '' }, hint),
        note && el('p', { class: 'first-run-note' }, note),
      ].filter(Boolean), from);
    }
    function next(change) {
      keep(change);
      const steps = stepsFor(visit.goal);
      const after = steps[steps.indexOf(visit.step) + 1];
      if (!after) { finish(false); return; }
      keep({ step: after });
      drawStep('16px');
    }
    // Got it, or the installed app's end: written for good, so this visit's note is not needed any more.
    function over() {
      dismiss();
      if (dismissed()) try { root.sessionStorage.removeItem(visitKey); } catch { /* goes with the tab */ }
    }
    function finish(targets) {
      keep({ done: true });
      const href = destination({ goal: visit.goal, program: visit.program, targets });
      // The installed app has no install hint to end on, so the steps are over for good.
      if (installed) over();
      // Drawn before leaving too, so Back never shows a step already answered.
      if (installed) hide(); else drawLine(href === null);
      if (href) root.location.href = href;
      else if (installed) leave();
    }
    function drawLine(moved = false) {
      showing = 'line';
      box.dataset.firstRun = 'line';
      const line = el('p', { 'data-first-run-line': '', tabindex: '-1' }, 'A browser tab can lose your data if left unopened. Add the app to your Home Screen: ');
      // how's words ("In Safari, tap Share ..., then Add to Home Screen.") go on from the colon, so the first letter is small.
      how.forEach((way, i) => {
        const nodes = [...way.childNodes].map(node => node.cloneNode(true));
        if (nodes[0]?.nodeType === 3) nodes[0].data = i ? ` ${nodes[0].data}` : nodes[0].data.replace(/^\s*./, first => first.toLowerCase());
        line.append(...nodes);
      });
      draw([el('div', { class: 'home-welcome-head first-run-line' }, line,
        button('Got it', 'done', () => {
          over();
          if (root.pageMotion) root.pageMotion.shift(box.parentElement, hide); else hide();
          leave();
        }))], moved ? '16px' : null);
    }
    function hide() {
      showing = 'none';
      box.hidden = true;
      box.replaceChildren();
    }

    function show(data) {
      const now = shows({ preview, dismissed: dismissed(), installed, done: visit.done, data });
      if (now === showing) return;
      showing = now;
      showInstall(now === 'install');
      if (now === 'steps') drawStep();
      else if (now === 'line') drawLine();
      else hide();
    }
    const hasFood = () => hasSavedFood({ idb: root.indexedDB });
    // Saved meanwhile (another tab, or before coming Back to this page): the steps go.
    async function checkAgain() {
      if (showing !== 'steps') return;
      if (hasSavedKeys(root.localStorage) || await hasFood()) { if (showing === 'steps') show(true); }
    }
    root.addEventListener('pageshow', event => { if (event.persisted) checkAgain(); });
    root.addEventListener('storage', checkAgain);
    root.addEventListener('workout-data-changed', checkAgain);

    // The quick answers need no wait, so the card is there at the first paint.
    if (shows({ preview, dismissed: dismissed(), installed, done: visit.done, data: false }) !== 'steps' || hasSavedKeys(root.localStorage)) { show(true); return; }
    // Nothing in localStorage: the food database is asked, which takes a moment. Home under the title is held back until
    // then (first-run.css), so the card never pushes it down after it is seen.
    const page = doc.documentElement;
    page.classList.add('first-run-wait');
    hasFood().then(show).finally(() => page.classList.remove('first-run-wait'));
  }

  root.firstRun = { ...api, start };
})(typeof window === 'object' ? window : globalThis);
