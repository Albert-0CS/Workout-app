// The logger's Discard workout question (Feel run F3, 2026-12-21; Feel Plan, Release 1, Part 4). It replaces the browser's
// plain confirm() with the app's own menu: the start sheet's look (styles.css), a bottom sheet on phones that rises and
// leaves through sheet-motion.js, a small centred panel wider than that, a fade under Reduce Motion.
//   line(workout, now)   pure: the personal line, "Push A · 42 min · 9 sets logged" ({ parts, text }). Tests:
//                        tools/test-discard-sheet.cjs.
//   ask(workout, opener) shows the menu; a promise of true for Discard workout, false for Keep going, a tap on the dim
//                        area, Escape or the browser's Back. Keep going is the default (focus starts on it), and focus goes
//                        back to opener when it closes. What discarding does is the logger's (workoutStorage.discard).
//   answeredAt()         performance.now() of the last tap on Discard workout: the logger holds Home back until a second
//                        tap of a double tap has had its moment (review C8).
// Back: opening adds a history entry (same address), so Back closes the menu and keeps the workout instead of leaving the
// page. Any other way of closing takes that entry away again, so the history never piles up.
(function (root) {
  'use strict';

  const MAX_CLOCK_MS = 12 * 60 * 60 * 1000;   // as the logger's clock: longer than this, the time is not a duration any more

  // "42 min", "1 h 5 min", "2 h"; under a minute "just started". null when the start is unknown or 12 hours ago or more.
  function duration(startedAt, now) {
    const start = typeof startedAt === 'string' ? Date.parse(startedAt) : NaN;
    if (!Number.isFinite(start) || !Number.isFinite(now)) return null;
    const ms = Math.max(0, now - start);
    if (ms >= MAX_CLOCK_MS) return null;
    const minutes = Math.floor(ms / 60000);
    if (minutes < 1) return 'just started';
    const h = Math.floor(minutes / 60);
    const m = minutes % 60;
    return h ? h + ' h' + (m ? ' ' + m + ' min' : '') : m + ' min';
  }

  // Every set in the workout, warm-ups too: all of them go when it is discarded.
  function setCount(workout) {
    const exercises = Array.isArray(workout?.exercises) ? workout.exercises : [];
    return exercises.reduce((sum, exercise) => sum + (Array.isArray(exercise?.sets) ? exercise.sets.length : 0), 0);
  }

  function line(workout, now = Date.now()) {
    const name = (typeof workout?.name === 'string' && workout.name.trim()) || 'Workout';
    const sets = setCount(workout);
    const time = duration(workout?.startedAt, now);
    const parts = [name, time, sets ? sets + (sets === 1 ? ' set logged' : ' sets logged') : 'no sets logged'].filter(Boolean);
    return { parts, text: parts.join(' · '), sets };
  }

  // What is lost, said once under the line.
  const loss = sets => sets ? (sets === 1 ? 'The set you logged is deleted.' : 'The sets you logged are deleted.') + ' This can\u2019t be undone.'
    : 'Nothing has been logged yet.';

  if (typeof module === 'object' && module.exports) {
    module.exports = { line, duration, setCount, loss };
    return;
  }

  const doc = root.document;
  const GUARD_MS = 400;   // a double tap on Discard must not answer the menu it opens
  let sheet = null;
  let state = null;       // the open question: { resolve, answer, opener, entry }
  let openedAt = -Infinity;
  let yesAt = -Infinity;  // when Discard workout was last tapped (performance.now()), for the logger's guard (review C8)
  let popping = null;     // a Back of our own on its way (history.back() answers later)
  let token = 0;
  // Back to this page (from another, or a reload) on the menu's old entry with no question open: it is taken away, so no
  // Back does nothing (review C1). Here, not in build(): a freshly loaded page has built no menu yet.
  root.addEventListener('pageshow', () => { if (!state && !popping && root.history.state?.discardSheet) root.history.back(); });

  const motion = () => root.sheetMotion ?? null;
  const shut = (dialog, final) => { if (motion()) motion().close(dialog, { final }); else if (dialog.open) dialog.close(); };

  // Takes our history entry away (it is the one showing): resolves once the browser has gone back.
  function dropEntry() {
    if (!state?.entry || root.history.state?.discardSheet !== state.entry) return Promise.resolve();
    state.entry = null;
    popping = new Promise(done => {
      const finish = () => { root.removeEventListener('popstate', finish); clearTimeout(timer); popping = null; done(); };
      const timer = setTimeout(finish, 600);   // a browser that never says: go on
      root.addEventListener('popstate', finish);
      root.history.back();
    });
    return popping;
  }

  function build() {
    const dialog = doc.createElement('dialog');
    dialog.className = 'start-sheet discard-sheet';
    dialog.setAttribute('aria-labelledby', 'discard-sheet-title');
    dialog.setAttribute('aria-describedby', 'discard-sheet-line discard-sheet-loss');
    dialog.innerHTML = '<h2 id="discard-sheet-title">Discard this workout?</h2>' +
      '<p id="discard-sheet-line" class="discard-sheet-line"></p>' +
      '<p id="discard-sheet-loss" class="discard-sheet-loss"></p>' +
      '<div class="start-sheet-actions">' +
      '<button class="button discard-sheet-discard" type="button" data-discard-yes>Discard workout</button>' +
      '<button class="button button-primary" type="button" data-discard-keep>Keep going</button>' +
      '</div>';
    dialog.addEventListener('click', event => {
      // stopImmediatePropagation: the dim-area listener below is on the same element (review C3).
      if (root.performance.now() - openedAt < GUARD_MS) { event.preventDefault(); event.stopImmediatePropagation(); }
    }, true);
    dialog.querySelector('[data-discard-yes]').addEventListener('click', () => answer(true));
    dialog.querySelector('[data-discard-keep]').addEventListener('click', () => answer(false));
    // A tap on the dim area keeps the workout. The dialog is also the target of a tap on its own padding, so the press
    // position decides (as start-flow.js); a keyboard click has no position.
    dialog.addEventListener('click', event => {
      if (event.target !== dialog || (event.clientX === 0 && event.clientY === 0)) return;
      const box = dialog.getBoundingClientRect();
      const inside = event.clientX >= box.left && event.clientX <= box.right && event.clientY >= box.top && event.clientY <= box.bottom;
      if (!inside) answer(false);
    });
    // Escape and Android's back (sheet-motion.js closes it, or the browser does): keep.
    dialog.addEventListener('close', () => settle());
    doc.body.append(dialog);
    // Back: our entry went, so the menu closes and the workout stays.
    root.addEventListener('popstate', () => {
      if (popping || !state?.entry) return;
      state.entry = null;
      if (dialog.open) shut(dialog, false);
    });
    // Leaving the page: nothing is left open for a page brought back from the back/forward cache.
    // No Back of our own while the page leaves: the browser would carry it out after the next page loaded (review S1).
    root.addEventListener('pagehide', () => {
      if (!dialog.open) return;
      if (state) state.entry = null;
      if (motion()) motion().closeNow(dialog); else dialog.close();
    });
    return dialog;
  }

  // The menu has closed, however: focus goes back, the history entry goes, and the question has its answer.
  function settle() {
    if (!state) return;
    const current = state;
    if (current.opener?.isConnected) current.opener.focus({ preventScroll: true });
    const done = popping ?? dropEntry();
    state = null;
    if (current.answer) done.then(() => current.resolve(true));
    else current.resolve(false);
  }

  function answer(yes) {
    if (!state || !sheet?.open) return;
    state.answer = yes;
    if (yes) yesAt = root.performance.now();
    // Discard: the menu's entry goes now, while the sheet leaves and the page behind is still inert, so there is no moment
    // between the menu closing and the discard where a tap on the logger lands (review C5).
    if (yes) dropEntry();
    shut(sheet, yes);
  }

  async function ask(workout, opener = null) {
    if (popping) await popping;
    if (state) return false;   // one question at a time
    try {
      if (!sheet || !sheet.isConnected) sheet = build();
    } catch (error) {
      console.warn(error);
      return root.confirm('Discard \u201c' + line(workout).parts[0] + '\u201d? Any sets logged in this workout will be deleted.');
    }
    const { parts, sets } = line(workout);
    const text = sheet.querySelector('#discard-sheet-line');
    text.replaceChildren();
    parts.forEach((part, i) => {
      if (i) {
        const dot = doc.createElement('span');
        dot.setAttribute('aria-hidden', 'true');
        dot.textContent = ' \u00b7 ';
        const pause = doc.createElement('span');
        pause.className = 'app-sr';
        pause.textContent = ', ';
        text.append(dot, pause);
      }
      const piece = doc.createElement('span');
      piece.textContent = part;
      text.append(piece);
    });
    sheet.querySelector('#discard-sheet-loss').textContent = loss(sets);
    return new Promise(resolve => {
      state = { resolve, answer: false, opener, entry: null };
      try {
        const entry = 'discard-' + (++token);
        root.history.pushState({ ...(root.history.state ?? {}), discardSheet: entry }, '');
        state.entry = entry;
      } catch { /* no Back of its own: Escape, the dim area and Keep going still keep */ }
      openedAt = root.performance.now();
      if (motion()) motion().open(sheet, { drag: false }); else sheet.showModal();
      sheet.querySelector('[data-discard-keep]').focus();
    });
  }

  root.discardSheet = Object.freeze({ line, ask, answeredAt: () => yesAt });
})(typeof window === 'object' ? window : globalThis);
