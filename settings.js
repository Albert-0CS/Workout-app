// Settings (2026-12-19, UX run U1): the unit and the on-device coach switch, through the same workout-storage.js calls
// the logger and the Program page make (saveUnit, setCoach). Nothing new is saved: the same keys, the same values.
// The backup card is home-data.js; the other rows are links to where each setting lives (settings.html).
(() => {
  const storage = window.workoutStorage;
  const $ = selector => document.querySelector(selector);
  const el = (tag, attrs = {}, ...children) => {
    const node = document.createElement(tag);
    for (const [key, value] of Object.entries(attrs)) {
      if (key === 'class') node.className = value;
      else if (key.startsWith('on')) node.addEventListener(key.slice(2), value);
      else if (value === true) node.setAttribute(key, '');
      else if (value !== false && value !== null && value !== undefined) node.setAttribute(key, value);
    }
    node.append(...children.filter(child => child !== null && child !== undefined && child !== false));
    return node;
  };
  // A status line speaks when its words change; cleared first, so the same words are said again (as program-setup.js).
  const say = (line, words) => {
    line.textContent = '';
    setTimeout(() => { line.textContent = words; }, 70);
  };

  // ---------- units ----------
  const unitGroup = $('[data-settings-unit]');
  const unitStatus = $('[data-settings-unit-status]');
  function drawUnit() {
    let unit = 'lb';
    try { unit = storage.readUnit() === 'kg' ? 'kg' : 'lb'; } catch { /* lb, the default */ }
    for (const button of unitGroup.querySelectorAll('[data-unit]')) button.setAttribute('aria-pressed', String(button.dataset.unit === unit));
  }
  unitGroup.addEventListener('click', event => {
    const button = event.target.closest('[data-unit]');
    if (!button || button.getAttribute('aria-pressed') === 'true') return;
    try {
      storage.saveUnit(button.dataset.unit);
    } catch {
      return say(unitStatus, 'Your weight unit could not be saved in this browser.');
    }
    drawUnit();
    say(unitStatus, button.dataset.unit === 'kg' ? 'New weights are in kilograms.' : 'New weights are in pounds.');
  });

  // ---------- the coach ----------
  // The on-device coach works only in program workouts, so without a program there is no switch (as on the Program
  // page). Its words are the Program page's.
  const coachBox = $('[data-settings-coach]');
  const coachStatus = $('[data-settings-coach-status]');
  // The AI Coach's own switch (coach.html), only read here. A setting that can't be read is not on, as in coach-ai.js.
  const AI_KEY = 'workout-optimizer:coach-ai';
  const aiOn = () => { try { return JSON.parse(localStorage.getItem(AI_KEY))?.on === true; } catch { return false; } };
  function drawCoach() {
    let program = null;
    let on = false;
    try { program = storage.readProgram(); on = storage.readCoach().on === true; } catch { /* shown as off */ }
    const focused = document.activeElement?.closest?.('[data-settings-coach]') ? document.activeElement.value : null;
    const choice = (value, label, detail) => el('label', { class: 'settings-row settings-choice' },
      el('input', { type: 'radio', name: 'coach-mode', value, checked: on === (value === 'on'), 'data-coach-mode': value }),
      el('span', { class: 'settings-row-text' }, el('span', { class: 'settings-row-name' }, label), el('span', { class: 'settings-row-detail' }, detail)));
    const modes = program
      ? el('fieldset', { class: 'settings-choices' }, el('legend', { class: 'app-sr' }, 'On-device coach'),
        choice('off', 'Off', 'The progression rules set every target.'),
        choice('on', 'On-device coach', 'It looks at how your last sessions went, on this device. Nothing is sent anywhere, unless you turn on the AI coach.'))
      : el('a', { class: 'settings-row settings-link', href: 'program.html' },
        el('span', { class: 'settings-row-text' }, el('span', { class: 'settings-row-name' }, 'On-device coach'),
          el('span', { class: 'settings-row-detail' }, 'It coaches program workouts. Set up a program first.')));
    coachBox.replaceChildren(
      modes,
      el('a', { class: 'settings-row settings-link', href: 'coach.html', 'data-settings-go': 'coach' },
        el('span', { class: 'settings-row-text' }, el('span', { class: 'settings-row-name' }, 'AI Coach'),
          el('span', { class: 'settings-row-detail' }, aiOn() ? 'On. Open it to see what is sent, or to turn it off.' : 'Off until you turn it on. It needs your own Anthropic key.'))));
    if (focused) coachBox.querySelector(`[data-coach-mode="${focused}"]`)?.focus();
  }
  coachBox.addEventListener('change', event => {
    const radio = event.target.closest('[data-coach-mode]');
    if (!radio) return;
    let saved = false;
    try { saved = storage.setCoach(radio.value === 'on'); } catch { saved = false; }
    drawCoach();
    say(coachStatus, !saved ? 'The setting could not be saved in this browser.'
      : radio.value === 'on' ? 'Coach on. It takes effect from the next workout you start.' : 'Coach off. Every target comes from the rules.');
  });

  drawUnit();
  drawCoach();
  // Changed in another tab, or on another page before Back brought this one back.
  window.addEventListener('storage', event => { if (storage.isWorkoutChange(event) || storage.isCoachChange(event) || event.key === AI_KEY) { drawUnit(); drawCoach(); } });
  // A restore on this page (home-data.js) can bring a unit and a program (review S6).
  window.addEventListener('workout-data-changed', () => { drawUnit(); drawCoach(); });
  window.addEventListener('pageshow', event => { if (event.persisted) { drawUnit(); drawCoach(); } });
})();
