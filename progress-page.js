// The Progress page's switch (2026-12-09): Body | Workout | Nutrition, three aria-pressed buttons in a named group, as the
// two-way switch before it. ?view=body|workout|nutrition keeps the choice on reload and Back (replaceState: a switch is
// not a page); the old ?view=workouts opens Workout; with no view the page opens on the section used last on this device
// (P11), else Workout. Switching slides the new section in from the side the switch moved toward (P8), never under
// reduced motion. Body's cards read the food log only when Body is first shown.
(() => {
  'use strict';

  const P = window.progressData;
  const buttons = [...document.querySelectorAll('[data-history-view]')];
  const panels = Object.fromEntries(['body', 'workout', 'nutrition'].map(key => [key, document.querySelector(`[data-view-panel="${key}"]`)]));
  if (!P || !buttons.length || Object.values(panels).some(panel => !panel)) return;
  const bodyBox = document.querySelector('[data-progress]');
  // Device-only (never in a backup): the section used last. A browser that refuses storage just opens on Workout.
  const key = 'workout-optimizer:progress-view';
  const remembered = () => { try { return localStorage.getItem(key); } catch { return null; } };
  const remember = view => { try { localStorage.setItem(key, view); } catch { /* not kept */ } };
  const reduced = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  let current = null;
  // The switch's pill (Release 2, G3; styles.css "The Progress switch's pill"): one fill that glides to the button
  // pressed, a matched move, instead of each button lighting on its own. Drawn in place first, gliding from the next frame.
  const group = buttons[0].closest('[data-history-views]');
  const pill = group ? document.createElement('span') : null;
  if (pill) {
    pill.className = 'history-views-pill';
    pill.setAttribute('aria-hidden', 'true');
    group.prepend(pill);
    group.classList.add('has-pill');
    requestAnimationFrame(() => requestAnimationFrame(() => group.classList.add('pill-ready')));
  }

  function show(view, { animate = false } = {}) {
    const from = current;
    current = view;
    for (const button of buttons) button.setAttribute('aria-pressed', String(button.dataset.historyView === view));
    if (pill) group.style.setProperty('--pill', String(Math.max(0, buttons.findIndex(button => button.dataset.historyView === view))));
    for (const [name, panel] of Object.entries(panels)) {
      panel.hidden = name !== view;
      panel.classList.remove('is-entering-forward', 'is-entering-back');
    }
    // Body's box is hidden with its section, so its cards stop listening and its photos close (D115).
    if (bodyBox) bodyBox.hidden = view !== 'body';
    if (animate && from && !reduced()) {
      const forward = P.sections.indexOf(view) > P.sections.indexOf(from);
      const panel = panels[view];
      void panel.offsetWidth;
      panel.classList.add(forward ? 'is-entering-forward' : 'is-entering-back');
      panel.addEventListener('animationend', () => panel.classList.remove('is-entering-forward', 'is-entering-back'), { once: true });
    }
    const url = new URL(location.href);
    url.searchParams.set('view', view);
    if (url.href !== location.href) history.replaceState(history.state, '', url);
    remember(view);
    // A message from Body (its Undo) does not follow into another section, as on the Nutrition tab before.
    if (from === 'body' && view !== 'body') {
      const toast = document.querySelector('[data-toast]');
      if (toast && !toast.hasAttribute('data-empty')) {
        toast.setAttribute('data-empty', '');
        toast.querySelector('[data-toast-text]').textContent = '';
        toast.querySelector('[data-undo]').hidden = true;
      }
    }
    if (view === 'body') window.foodProgress?.open();
    if (view === 'nutrition') window.progressNutrition?.show(); else window.progressNutrition?.hide();
  }
  for (const button of buttons) button.addEventListener('click', () => { if (current !== button.dataset.historyView) show(button.dataset.historyView, { animate: true }); });

  // A new day while Body stays open (a phone on a stand, a tab left overnight): Body reads again, so its date fields move
  // to the new today (review 2, S1; the Nutrition tab's checkToday did this before the move). Not while a sheet is open.
  const dayNow = () => (window.nutritionData?.dayKey ? window.nutritionData.dayKey() : null);
  let today = dayNow();
  function checkToday() {
    const now = dayNow();
    if (!now || now === today || document.querySelector('[data-sheet]')?.open) return;
    today = now;
    if (current === 'body' && bodyBox && !bodyBox.hidden) window.foodProgress?.open();
  }
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') checkToday(); });
  window.addEventListener('focus', checkToday);
  window.addEventListener('pageshow', checkToday);
  setInterval(checkToday, 30000);

  // A link that means the workouts (?program=, #history-scope) opens Workout when it names no view.
  const params = new URLSearchParams(location.search);
  show(P.pickSection(params.get('view'), remembered(), params.has('program') || location.hash === '#history-scope'));
})();
