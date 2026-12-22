// The Program page (program.html). The rules are in program.js. This file only draws them.
//   list:  one box per saved program, the one in use first (program.html, or ?list=1)
//   week:  a program, one collapsed card per different workout (?program=<id>)
//   workout: one workout to look at, with Edit (?program=<id>&workout=<day id>; Feel Plan, 2026-12-21)
//   day:   one day of it to edit. An exercise's controls show when it is tapped (?program=<id>&day=<day id>)
//   new:   split, schedule, the short questions, then the same week and day views to fill it in (?new=1)
// With no program at all the page opens on the first step of a new one. With one in use, program.html opens on it,
// also when others are saved, and "All programs" above it leads to the list (program.html?list=1).
(() => {
  const { workoutStorage: storage, workoutProgram: P } = window;
  const main = document.querySelector('[data-setup]');
  const catalog = new Map();   // exercise id -> { id, name, tags } from the library
  let muscleSections = [];
  let catalogFailed = false;

  // el('button', { class: 'button', onclick: fn, disabled: false }, 'Text'). true sets a bare attribute, false and null set none.
  function el(tag, attrs = {}, ...children) {
    const node = document.createElement(tag);
    for (const [key, value] of Object.entries(attrs)) {
      if (value === false || value === null || value === undefined) continue;
      if (key.startsWith('on')) node.addEventListener(key.slice(2), value);
      else if (key === 'class') node.className = value;
      else if (key === 'value') node.value = value;
      else node.setAttribute(key, value === true ? '' : value);
    }
    node.append(...children.flat().filter(child => child !== null && child !== undefined && child !== false));
    return node;
  }
  const toggle = (label, pressed, onclick, key, extra = '') =>
    el('button', { class: `button ${extra}`.trim(), type: 'button', 'aria-pressed': String(pressed), 'data-key': key,
      onclick: () => { setProgramDirty(true); onclick(); } }, label);
  const field = (label, control, hint) => el('label', { class: 'program-field' }, el('span', {}, label), control, hint ? el('span', { class: 'program-hint' }, hint) : null);
  const byKey = key => `[data-key="${key}"]`;

  const pad = number => String(number).padStart(2, '0');
  const todayIso = () => { const now = new Date(); return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`; };
  const WEEKDAYS = [[1, 'Mon', 'Monday'], [2, 'Tue', 'Tuesday'], [3, 'Wed', 'Wednesday'], [4, 'Thu', 'Thursday'], [5, 'Fri', 'Friday'], [6, 'Sat', 'Saturday'], [0, 'Sun', 'Sunday']];
  const weekdayName = weekday => WEEKDAYS.find(([number]) => number === weekday)?.[2] ?? 'No day';
  const RANGES = [[4, 6], [6, 8], [8, 12], [12, 15]];
  const everyMuscle = P.splits.find(split => split.id === 'full-body-3').days[0].muscles;   // all 19, in body order
  const titleCase = id => id.split('-').map(word => word.charAt(0).toUpperCase() + word.slice(1)).join(' ');
  const muscleLabels = new Map();
  const muscleLabel = muscle => muscleLabels.get(muscle) ?? titleCase(muscle);
  const exerciseName = id => catalog.get(id)?.name ?? titleCase(id);
  const listNames = new Intl.ListFormat('en-US');

  // Each exercise's equipment comes from equipment.js: a first draft, kept by exercise name. It picks the weight jump
  // an added exercise starts with, and feeds the picker's Equipment filter.
  const E = window.workoutEquipment;
  const EQUIPMENT_LABELS = E.labels;
  const plain = text => text.toLowerCase().replace(/[^a-z0-9]/g, '');
  const equipmentOf = id => E.of(exerciseName(id));
  const longDate = text => new Intl.DateTimeFormat('en-US', { weekday: 'long', month: 'long', day: 'numeric' }).format(new Date(text + 'T12:00:00'));

  function readCoachOn() {
    try {
      return storage.readCoach().on === true;
    } catch {
      return false;
    }
  }
  let unit, originalSnapshot;
  try {
    unit = storage.readUnit();
    originalSnapshot = storage.programSnapshot();
  } catch {
    main.querySelector('.program-lead').textContent = 'This browser cannot access saved programs.';
    return;
  }
  // What a new program's setup starts on.
  const freshSetup = () => ({
    frequency: 3, splitId: 'full-body-3',
    custom: { name: '', schedule: 'weekly', days: [{ name: '', muscles: [], restAfter: 0 }, { name: '', muscles: [], restAfter: 0 }] },
    own: false, weekdays: [1, 3, 5], startDate: todayIso(),
    unit, repRange: [8, 12], customRange: false, usualEffort: 1, steps: stepsFor(unit),
    // The coach question in step 3. Until it is answered in this setup it shows the stored switch, read again on
    // every drawing, and nothing is written: a stale value can never overwrite a switch turned elsewhere.
    // Only an answer given here is written, when the new program is started.
    coach: null,
  });
  const state = {
    step: 'list', problems: [], ...freshSetup(),
    // What is being worked on: mode 'new', 'active' (the program in use) or 'saved' (another one), the program as it
    // is on the page, and the day open in it.
    mode: null, program: null, dayId: null, openExercise: null, picker: null, moved: null, unitNote: null,
    // As it was read: original is its template (no skips), opened the whole program, originalSnapshot the stored text.
    original: null, opened: null, originalSnapshot,
    coachHowOpen: false, // the coach's How this works, open or closed across redraws
    manageOpen: false,
  };
  let programDirty = false;
  let savingProgram = false;
  const EDIT_STEPS = ['week', 'workout', 'day'];   // the views of a program, where its save bar shows

  // Shown above the tab bar while a saved program has changes that aren't saved yet.
  const saveBar = el('div', { class: 'program-save', role: 'group', 'aria-label': 'Unsaved changes', hidden: true },
    el('p', {}, 'Not saved'),
    el('button', { class: 'button', type: 'button', 'data-key': 'discard', onclick: () => discard() }, 'Discard'),
    el('button', { class: 'button button-primary', type: 'button', 'data-key': 'save', onclick: () => commitProgram() }, 'Save changes'));

  function warnBeforeLeaving(event) {
    event.preventDefault();
    event.returnValue = true;
  }

  function setProgramDirty(dirty) {
    if (programDirty === dirty) return;
    programDirty = dirty;
    saveBar.hidden = !dirty || state.mode === 'new' || !EDIT_STEPS.includes(state.step);
    if (dirty) say('');
    tell(dirty && !saveBar.hidden ? 'Not saved. Save changes is at the end of the page.' : '');
    if (dirty) window.addEventListener('beforeunload', warnBeforeLeaving);
    else window.removeEventListener('beforeunload', warnBeforeLeaving);
  }

  function discardProgramEdits() {
    if (programDirty && !confirm('Discard the changes you have made on this page?')) return false;
    setProgramDirty(false);
    return true;
  }

  main.addEventListener('input', event => {
    if (event.target.closest('.program-picker, .program-coach')) return;
    setProgramDirty(true);
  });

  function stepsFor(chosenUnit) {
    const value = P.defaults(chosenUnit).steps.barbell.value;
    return { barbell: value, dumbbell: value, smith: value };
  }
  const preset = () => P.splits.find(split => split.id === state.splitId);
  const isCustom = () => state.splitId === 'custom';
  const dayCount = () => isCustom() ? state.custom.days.length : preset().days.length;
  const baseSchedule = () => isCustom() ? state.custom.schedule : preset().schedule;

  // ---------- moving between the views ----------
  // Every view is an entry in the browser's history, so Back goes from a day to its week to the list. work says what an
  // entry is about: moving inside one piece of work keeps its unsaved changes, and leaving it asks first.
  const stepOrder = ['list', 'split', 'schedule', 'questions', 'week', 'workout', 'day'];
  const workNow = () => state.mode === 'new' ? 'new' : state.mode ? `program:${state.program.id ?? ''}` : null;
  const addressOf = () => state.step === 'list' ? 'program.html?list=1' : state.mode === 'new' ? 'program.html?new=1'
    : `program.html?program=${encodeURIComponent(state.program.id ?? '')}${state.step === 'day' ? `&day=${encodeURIComponent(state.dayId)}`
      : state.step === 'workout' ? `&workout=${encodeURIComponent(state.dayId)}` : ''}`;
  // What the page is about, for the browser's tab and its history: each view is an entry of its own there.
  function nameThePage() {
    const { step, mode, program } = state;
    const day = ['day', 'workout'].includes(step) ? program?.days.find(other => other.id === state.dayId)?.name : null;
    document.title = [day, step === 'list' ? 'Programs' : mode === 'new' ? 'New program' : program?.name, 'Workout Optimizer'].filter(Boolean).join(' · ');
  }
  const entryOf = () => ({ step: state.step, dayId: state.dayId, work: workNow() });

  // The step drawn last: a redraw inside it glides what stays, opens what is new and closes what is gone (pageMotion).
  let drawnStep = null;
  function render(focus) {
    const again = drawnStep === `${state.step} ${state.dayId}` && !morphing;
    drawnStep = `${state.step} ${state.dayId}`;
    if (again && window.pageMotion) pageMotion.shift(main, () => drawStep(focus), { items: MOVING }); else drawStep(focus);
  }
  const MOVING = ':scope > *, .program-exercise, .program-exercise > *, .program-exercise-edit > *, .program-custom-day, .program-card, .program-box, fieldset > *';
  function drawStep(focus) {
    const steps = { list: listStep, split: splitStep, schedule: scheduleStep, questions: questionsStep, week: weekStep, workout: workoutStep, day: dayStep };
    for (const kept of [statusLine, spoken, saveBar]) kept.classList.remove('swap-in');   // kept across redraws, and must not slide again
    main.replaceChildren(...steps[state.step]().flat().filter(Boolean), statusLine, spoken, saveBar);
    saveBar.hidden = !programDirty || state.mode === 'new' || !EDIT_STEPS.includes(state.step);
    const target = focus ? main.querySelector(focus) : null;
    // A button that has just been turned off can't take focus, so it goes to the next one in its row.
    const usable = target?.disabled ? target.closest('.program-exercise-edit')?.querySelector('button:not(:disabled)') : target;
    if (usable) usable.focus();
  }
  // Draws a step that has just been come to. focus: where focus goes, the title unless said otherwise.
  function arrive(before, focus = 'h1') {
    const moving = before !== null;   // null: the page just opened, or the same view is read again
    const forward = stepOrder.indexOf(state.step) >= stepOrder.indexOf(before);
    state.problems = [];
    state.picker = null;
    state.openExercise = null;
    if (state.step !== 'list') say('');
    nameThePage();
    render(focus);
    // A new step slides in from the side it comes from (P8; review D1-1 S7): from the right going on, from the left
    // going back. Only a change of step moves, not a redraw inside one; styles.css runs it only without reduced motion.
    if (moving && !morphing) for (const child of main.children) {
      child.style.setProperty('--swap-from', forward ? '16px' : '-16px');
      child.classList.add('swap-in');
    }
    // Back from a day, its card is where you were.
    if (focus === 'h1') window.scrollTo(0, 0);
    else main.querySelector(focus)?.scrollIntoView({ block: 'center' });
  }
  function go(step, { dayId = null, focus, replace = false } = {}) {
    if (['schedule', 'questions'].includes(step)) setProgramDirty(true);
    const before = state.step;
    const modeBefore = state.mode;
    Object.assign(state, { step, dayId });
    if (step === 'list') Object.assign(state, { mode: null, program: null });
    history[replace ? 'replaceState' : 'pushState']({ ...entryOf(), inside: !replace || Boolean(history.state?.inside) }, '', addressOf());
    if (morphing) arrive(before, focus);   // drawn inside the zoom
    else stepMove(before, step, () => arrive(before, focus), modeBefore);
  }
  // A Back button on the page: the browser's own Back when this page made the entry, so the history never piles up.
  // step: where it leads when there is nothing behind it (the page was opened there by a link).
  function back(step, dayId = null) {
    if (history.state?.inside) return history.back();
    if (step === 'list' && !discardProgramEdits()) return;
    go(step, { replace: true, dayId });
  }
  window.addEventListener('popstate', event => {
    const entry = event.state ?? {};
    const here = workNow();
    const inside = here !== null && entry.work === here;
    // Leaving a piece of work with changes in it asks first. Staying puts the entry back.
    if (!inside && !discardProgramEdits()) {
      history.pushState({ ...entryOf(), inside: true }, '', addressOf());
      return;
    }
    // A step of a setup that is over: its program was started or saved, or the setup was left. It is passed over, and
    // where that setup began is the list now.
    if (!inside && entry.work === 'new') {
      if (entry.inside) return history.back();
      if (anyProgram()) return go('list', { replace: true });
    }
    // Leaving the program (Back twice during a zoom): the zoom ends first, so the list comes with its own move (review Could 1).
    if (!inside) { zoom.settle(); return openAddress(); }
    const before = state.step;
    const from = state.dayId;
    // The state changes at once, so a second Back before the page is drawn finds it as it is (review 2, C4); the
    // transition only draws it.
    Object.assign(state, { step: entry.step, dayId: entry.dayId ?? null });
    const card = cardOf(from);
    const update = () => arrive(before, ['day', 'workout'].includes(before) && state.step === 'week' ? byKey(`open-${card}`)
      : before === 'day' && state.step === 'workout' ? byKey('edit') : 'h1');
    // Back or forward while the zoom moves (a touch on it goes this way too): it turns back from where it is.
    // The iPhone's own swipe has already drawn its move: the zoom ends at once instead.
    if (zoom.running()) {
      if (event.hasUAVisualTransition) { zoom.settle(); return update(); }
      return void zoom.reverse(update);
    }
    // Back from a workout, its page closes into its card again, unless the browser has already animated it (the
    // iPhone's edge swipe: hasUAVisualTransition, review 1 S2).
    if (before === 'workout' && entry.step === 'week' && !event.hasUAVisualTransition) zoom.close(main.querySelector('[data-workout-page]'), update, () => main.querySelector(`[data-card="${CSS.escape(card ?? '')}"]`));
    else if (event.hasUAVisualTransition) update();
    else stepMove(before, state.step, update);
  });

  // The zoom (Feel plan, Release 2 prototype, 2026-12-21): a workout's card grows into its page and the page closes
  // back into it, drawn with the springs in motion.js (response .38, no bounce), so it can be caught and turned back
  // part-way: a touch while it moves, or Back, reverses it from where it is, at the speed it has. The page on top is
  // clipped from the card's rectangle to the whole page while the program under it dims; one of the two is the page
  // itself and the other a still copy (aria-hidden, inert) that goes when the move ends. A catcher above the page takes
  // the touch, so nothing under it is pressed by it; the tab bar stays tappable. Reduce Motion, or no motion.js: the
  // page is drawn at once and the step's own short fade shows it (program.css).
  let morphing = false;   // a step drawn by the zoom or a page move: the step's own slide stays off
  const zoom = (() => {
    const RESPONSE = .38;
    const WHOLE = 1000;   // the move runs from 0 to 1000 (motion.js ends a spring within .4 of its end: on 0 to 1 that would be too soon)
    let run = null;   // { mover, real: 'top' | 'under', topEl, underEl, copy, catcher, card, target, pending }
    const calm = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches || !window.motion;
    const drawn = draw => { morphing = true; try { draw(); } finally { morphing = false; } };
    function copyOf(node, className) {
      const box = node.getBoundingClientRect();
      const copy = document.createElement('div');
      copy.className = `${node.className} program-zoom-copy ${className}`;
      copy.setAttribute('aria-hidden', 'true');
      copy.inert = true;
      for (const child of node.children) copy.append(child.cloneNode(true));
      // A div does not get the rules written for main (its padding): it takes main's own, so nothing shifts (review S3).
      const own = getComputedStyle(node);
      Object.assign(copy.style, { top: `${box.top}px`, left: `${box.left}px`, width: `${box.width}px`, height: `${box.height}px`,
        padding: own.padding, boxSizing: own.boxSizing });
      document.body.append(copy);
      return copy;
    }
    function apply(p) {
      const { topEl, underEl, card } = run;
      const box = topEl.getBoundingClientRect();
      const k = 1 - p;
      const view = { top: Math.max(box.top, 0), bottom: Math.min(box.bottom, innerHeight), left: box.left, right: box.right };
      const edge = (from, to) => from + (to - from) * p;
      const inset = [edge(card.top, view.top) - box.top, box.right - edge(card.right, view.right), box.bottom - edge(card.bottom, view.bottom), edge(card.left, view.left) - box.left]
        .map(v => `${Math.max(0, v).toFixed(1)}px`).join(' ');
      topEl.style.clipPath = `inset(${inset} round ${(16 * k).toFixed(1)}px)`;
      topEl.style.opacity = Math.min(1, Math.max(0, p * 2.5)).toFixed(3);
      underEl.style.filter = `brightness(${(1 - .35 * Math.max(0, Math.min(1, p))).toFixed(3)})`;
    }
    function cleanup() {
      const r = run;
      run = null;
      if (r.restoration) history.scrollRestoration = r.restoration;
      r.copy.remove();
      r.catcher.remove();
      for (const node of [main]) { node.style.removeProperty('clip-path'); node.style.removeProperty('opacity'); node.style.removeProperty('filter'); }
      main.classList.remove('program-zoom-top', 'program-zoom-under');
    }
    function finish() {
      if (!run) return;
      const showing = run.mover.value >= WHOLE / 2 ? 'top' : 'under';
      const pending = showing !== run.real ? run.pending : null;
      // An open turned back ends where the program was, not on its card centred (review S4).
      const scroll = pending && showing === 'under' ? run.scrollY : null;
      cleanup();
      if (pending) drawn(pending);
      if (scroll !== null) window.scrollTo(0, scroll);
    }
    function start(r) {
      run = r;
      r.catcher = document.createElement('div');
      r.catcher.className = 'program-zoom-catch';
      r.catcher.setAttribute('aria-hidden', 'true');
      r.catcher.addEventListener('pointerdown', event => { event.preventDefault(); catchIt(); });
      document.body.append(r.catcher);
      main.classList.add(r.real === 'top' ? 'program-zoom-top' : 'program-zoom-under');
      // The browser must not move the page on top when the history is walked during the move (review S4).
      r.restoration = history.scrollRestoration;
      history.scrollRestoration = 'manual';
      // Within 3 % of its end the move is over to the eye: it ends there, so the catcher goes as soon as the move looks
      // still, and a quick tap on the opened page reaches it (review S2).
      r.mover = window.motion.mover({ value: r.target ? 0 : WHOLE, onUpdate: value => {
        if (run !== r) return;
        apply(value / WHOLE);
        if (Math.abs(value - r.target * WHOLE) < WHOLE * .03) queueMicrotask(() => { if (run === r) zoomApi.settle(); });
      } });
      r.mover.aim(r.target * WHOLE, { response: RESPONSE, damping: 1, limit: 1200, done: finish });
    }
    // A touch while it moves: the way back, through the history, so Back and the address stay right (popstate then
    // calls reverse).
    function catchIt() {
      if (!run) return;
      if (run.target === 1) history.back();
      else history.forward();
    }
    const zoomApi = {
      running: () => Boolean(run),
      // card: the card's element; draw: draws the workout's page.
      open(card, draw) {
        this.settle();
        if (calm() || !card) return draw();
        const rect = card.getBoundingClientRect();
        const scrollY = window.scrollY;
        const copy = copyOf(main, 'is-under');
        drawn(draw);
        start({ real: 'top', topEl: main, underEl: copy, copy, card: rect, target: 1, pending: null, scrollY });
      },
      // page: the workout's page now showing; draw: draws the program; cardNow: finds its card once drawn.
      close(page, draw, cardNow) {
        this.settle();
        if (calm() || !page) return draw();
        const copy = copyOf(main, 'is-top');
        drawn(draw);
        const card = cardNow();
        if (!card) { copy.remove(); return; }
        start({ real: 'under', topEl: copy, underEl: main, copy, card: card.getBoundingClientRect(), target: 0, pending: null });
      },
      // Turns the move back from where it is. draw: draws the step the move now ends on, when the page is not on it.
      reverse(draw) {
        if (!run) return false;
        run.target = run.target ? 0 : 1;
        run.pending = (run.target ? 'top' : 'under') !== run.real ? draw : null;
        run.mover.aim(run.target * WHOLE, { response: RESPONSE, damping: 1, limit: 1200, done: finish });
        return true;
      },
      // Ends it at once where it is going (a page change, another move, the iPhone's own swipe).
      settle() {
        if (!run) return;
        run.mover.stop();
        run.mover.set(run.target * WHOLE);
        finish();
      },
    };
    return zoomApi;
  })();
  window.addEventListener('pageswap', () => zoom.settle());
  // Program ⇄ All programs is a page move (Feel plan: the list is above the program in use), drawn by the same rules as
  // moving between pages (styles.css, html[data-move]) in a same-page view transition: never with the zoom.
  // Edit is a drawer (Release 2, G3; Feel plan: a side task that ends in Discard or Save changes): a program's day editor
  // rises from the bottom over its workout's page and leaves the same way (Done, Back). A new program's setup steps
  // through its days as before, so there it is no drawer. modeBefore: what was being worked on before the change, as the
  // list resets the mode (Fable review C4): a new program's day left for the list lowers nothing it did not raise.
  // From one day's editor to another's: sideways, in the program's order. The same view read again does not move.
  function besides() {
    const days = state.program?.days.map(day => String(day.id)) ?? [];
    const [was, is] = [days.indexOf(drawnStep?.split(' ').slice(1).join(' ')), days.indexOf(String(state.dayId))];
    return was < 0 || is < 0 || was === is ? null : is > was ? 'next' : 'prev';
  }
  function stepMove(before, after, draw, modeBefore = state.mode) {
    const drawer = before !== after && (after === 'day' ? state.mode !== 'new' : before === 'day' && modeBefore !== 'new');
    const move = drawer ? (after === 'day' ? 'rise' : 'lower')
      : before === null ? null : before === after ? besides()
      : stepOrder.indexOf(after) > stepOrder.indexOf(before) ? 'push' : 'reverse';
    if (!move || !window.pageMotion || typeof document.startViewTransition !== 'function' || zoom.running()) return draw();
    pageMotion.page(move, () => { morphing = true; try { draw(); } finally { morphing = false; } });
  }
  // The card a day is on: its group's first day.
  const cardOf = dayId => {
    if (!state.program || dayId === null) return dayId;
    return W().workoutCards(state.program, P).find(card => card.dayIds.includes(dayId))?.id ?? dayId;
  };
  const W = () => window.weeklySets;

  // Opens what the address asks for: a program, a new one, or the list.
  function openAddress(focus = 'h1', moving = true) {
    const before = moving ? state.step : null;
    const modeBefore = state.mode;
    const params = new URLSearchParams(location.search);
    const id = params.get('program');
    const { active, saved } = readPrograms();
    const found = id === null ? null : [active, ...saved].find(program => program && (program.id ?? '') === id);
    if (found && !P.blocking(found).length) {
      load(found, found === active ? 'active' : 'saved');
      const day = found.days.find(other => other.id === params.get('day'));
      const workout = found.days.find(other => other.id === params.get('workout'));
      Object.assign(state, { step: day ? 'day' : workout ? 'workout' : 'week', dayId: day?.id ?? workout?.id ?? null });
    } else if ((params.has('new') && !setupOver) || (!active && !saved.length)) startNew();
    else if (active && !params.has('list') && !params.has('new') && id === null && !P.blocking(active).length) {
      load(active, 'active');
      Object.assign(state, { step: 'week', dayId: null });
    }
    else Object.assign(state, { step: 'list', mode: null, program: null, dayId: null });
    history.replaceState({ ...entryOf(), inside: Boolean(history.state?.inside) }, '', addressOf());
    stepMove(before, state.step, () => arrive(before, focus), modeBefore);   // Back to the list: a reverse push
  }
  function load(program, mode) {
    const again = state.mode === mode && (state.program?.id ?? null) === (program.id ?? null);
    Object.assign(state, { mode, program, opened: program, original: template(program), originalSnapshot: storage.programSnapshot(),
      unit: program.unit, moved: null, unitNote: null, manageOpen: again && state.manageOpen });
    setProgramDirty(false);
  }
  let setupOver = false;   // the last new program was started or saved, so going back must not open its setup again
  function startNew() {
    setupOver = false;
    Object.assign(state, freshSetup(), { step: 'split', mode: 'new', program: null, dayId: null, opened: null, original: null,
      originalSnapshot: storage.programSnapshot(), moved: null, unitNote: null });
  }
  const readPrograms = () => {
    try { return { active: storage.readProgram(), saved: storage.readSavedPrograms() }; } catch { return { active: null, saved: [] }; }
  };

  // One status line for the whole page, kept in place so a screen reader reads each new message. It stays above the tab
  // bar (program.css), where the save bar was, and goes after a while.
  const statusLine = el('p', { class: 'program-status', role: 'status', 'data-program-status': true });
  // For a screen reader only: that there are changes, and where to save them. The save bar shows it to everyone else.
  const spoken = el('p', { class: 'program-sr', role: 'status', 'data-program-spoken': true });
  let telling;
  function tell(message) {
    clearTimeout(telling);
    spoken.textContent = '';
    if (message) telling = setTimeout(() => { spoken.textContent = message; }, 70);
  }
  let speech;
  function say(message) {
    clearTimeout(speech);
    statusLine.textContent = '';
    if (!message) return;
    speech = setTimeout(() => {
      statusLine.textContent = message;
      speech = setTimeout(() => { statusLine.textContent = ''; }, 8000);
    }, 70);
  }

  const heading = (text, count) => [count ? el('p', { class: 'program-step-count' }, `Step ${count} of 4`) : null, el('h1', { tabindex: '-1' }, text)];
  const problemList = () => state.problems.length
    ? el('ul', { class: 'program-problems', role: 'alert', tabindex: '-1' }, ...[...new Set(state.problems)].map(message => el('li', {}, message))) : null;
  const actions = (...buttons) => el('div', { class: 'program-actions' }, ...buttons);
  const primary = (label, onclick) => el('button', { class: 'button button-primary', type: 'button', onclick }, label);
  const quiet = (label, onclick, key) => el('button', { class: 'button button-quiet', type: 'button', onclick, 'data-key': key }, label);

  // ---------- the coach (moved here from Home on 2026-12-03, the owner's direction) ----------
  // Off unless turned on. Its switch and its log stay in this browser and are not in a backup. A new program asks
  // in step 3 and writes the answer when the program is saved; with a program in use the list
  // of programs has a Coach section that saves at once. The coach only acts in program workouts, so without a program there is no switch.
  const coachChoices = (on, pick) => {
    const choice = (value, label, detail) => el('label', { class: 'program-split-option' },
      el('input', { type: 'radio', name: 'coach-mode', value, checked: on === (value === 'on'), 'data-key': `coach-${value}`, onchange: () => pick(value) }),
      el('span', { class: 'program-split-copy' }, el('span', { class: 'program-split-name' }, label), el('span', { class: 'program-split-detail' }, detail)));
    return el('fieldset', { class: 'program-split-picker program-coach-modes' }, el('legend', {}, 'Coaching'),
      choice('off', 'Off', 'The progression rules set every target.'),
      choice('on', 'On-device coach', 'It looks at how your last sessions went, on this device.'));
  };
  const coachNotice = () => el('div', { class: 'program-coach-notice' },
    el('p', {}, 'It can nudge a target and says why. It asks before bigger changes. Nothing is sent anywhere, unless you turn on the AI coach.'),
    el('details', { class: 'program-sets-details', 'data-coach-how': '', open: state.coachHowOpen === true, ontoggle: event => { state.coachHowOpen = event.target.open; } }, el('summary', { 'data-key': 'coach-how' }, 'How this works'),
      el('p', {}, 'By itself it can change a target in only three ways: one step lighter, one more rep at the same weight, or one step heavier early when every set was easy. Each change has a button to use the rule\'s target instead.'),
      el('p', {}, 'It asks before a back-off, a swap or a wider rep range.')));
  const cardCount = n => `${n} ${n === 1 ? 'card' : 'cards'}`;
  let coachMessage = '';
  function downloadCoachLog() {
    let records;
    try {
      records = storage.readCoachLog();
    } catch {
      return redrawCoach('The coach log could not be read in this browser.', 'coach-export');
    }
    const blob = new Blob([JSON.stringify({ app: 'workout-optimizer', kind: 'coach-log', exportedAt: new Date().toISOString(), records }, null, 2)], { type: 'application/json' });
    const link = el('a', { href: URL.createObjectURL(blob), download: storage.coachLogName() });
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(link.href), 10000);
    redrawCoach(`Downloaded ${storage.coachLogName()}: ${cardCount(records.length)}.`, 'coach-export');
  }
  function coachSection() {
    let on = false;
    let logged = 0;
    try {
      on = storage.readCoach().on === true;
      logged = storage.readCoachLog().length;
    } catch {
      // Shown as off with nothing logged.
    }
    const pick = value => {
      let saved = false;
      try { saved = storage.setCoach(value === 'on'); } catch { saved = false; }
      redrawCoach(!saved ? 'The setting could not be saved in this browser.'
        : value === 'on' ? 'Coach on. It takes effect from the next workout you start.' : 'Coach off. Every target comes from the rules.', `coach-${value}`);
    };
    return el('section', { class: 'program-coach', 'aria-labelledby': 'coach-title', 'data-coach-section': true },
      el('h2', { id: 'coach-title' }, 'Coach'),
      coachChoices(on, pick),
      coachNotice(),
      el('p', {}, el('a', { class: 'history-link', href: 'coach.html' }, 'Open the AI Coach')),
      el('div', { class: 'program-coach-actions' },
        el('button', { class: 'button', type: 'button', 'data-coach-export': true, 'data-key': 'coach-export', disabled: !logged, onclick: downloadCoachLog }, 'Export coach log'),
        el('span', { class: 'program-hint' }, logged ? `${cardCount(logged)} logged, newest 500 kept.` : 'No cards logged yet.')),
      el('p', { class: 'program-coach-status', role: 'status' }, coachMessage));
  }
  // The Coach section is updated in place (its switch, Export button, count and status line), so the list around
  // it and the focus stay as they are, and the status line stays the same live region, which a screen reader reads
  // when its words change. speak: the message is new (a switch turned or a log exported here), so it is said again
  // even when the words are the same as last time.
  let coachSpeech;
  function redrawCoach(message = coachMessage, focusKey = null, speak = true) {
    coachMessage = message;
    const section = main.querySelector('[data-coach-section]');
    if (!section) return;
    let on = false;
    let logged = 0;
    try {
      on = storage.readCoach().on === true;
      logged = storage.readCoachLog().length;
    } catch {
      // Shown as off with nothing logged.
    }
    for (const radio of section.querySelectorAll('input[name="coach-mode"]')) radio.checked = (radio.value === 'on') === on;
    section.querySelector('[data-coach-export]').disabled = !logged;
    section.querySelector('.program-coach-actions .program-hint').textContent = logged ? `${cardCount(logged)} logged, newest 500 kept.` : 'No cards logged yet.';
    const status = section.querySelector('.program-coach-status');
    clearTimeout(coachSpeech);
    if (!speak) {
      status.textContent = message;
    } else {
      status.textContent = '';
      coachSpeech = setTimeout(() => { status.textContent = message; }, 70);
    }
    // A button turned off can't keep focus; the switch keeps it.
    if (focusKey && !section.contains(document.activeElement)) main.querySelector(byKey(focusKey))?.focus();
  }
  // The switch turned or the log written in another tab.
  window.addEventListener('storage', event => {
    if (!storage.isCoachChange(event) && event.key !== 'workout-optimizer:coach-log') return;
    const section = main.querySelector('[data-coach-section]');
    // An unanswered setup question shows the stored switch, so it is drawn again too.
    if (state.step === 'questions' && state.coach === null) render(document.activeElement?.dataset.key ? byKey(document.activeElement.dataset.key) : null);
    else redrawCoach(coachMessage, section?.contains(document.activeElement) ? document.activeElement.dataset.key : null, false);
  });

  // ---------- step 1: the split ----------
  function splitStep() {
    const pickFrequency = frequency => () => {
      state.frequency = frequency;
      state.splitId = P.splits.find(split => split.frequency === frequency).id;
      render(byKey(`frequency-${frequency}`));
    };
    const tabs = el('div', { class: 'program-frequency', role: 'group', 'aria-label': 'How often each muscle is trained' },
      ...P.frequencies.map(frequency => toggle(`${frequency}× a week`, !isCustom() && state.frequency === frequency, pickFrequency(frequency), `frequency-${frequency}`)),
      toggle('Custom', isCustom(), () => { state.splitId = 'custom'; render(byKey('frequency-custom')); }, 'frequency-custom'));
    const options = P.splits.filter(split => split.frequency === state.frequency).map(split => el('label', { class: 'program-split-option' },
      el('input', { type: 'radio', name: 'split', value: split.id, checked: split.id === state.splitId, onchange: () => { state.splitId = split.id; } }),
      el('span', { class: 'program-split-copy' },
        el('span', { class: 'program-split-name' }, split.name),
        el('span', { class: 'program-split-detail' }, `${split.perWeek} · ${[...new Set(split.days.map(day => day.name))].join(', ')}`))));
    return [
      heading('Which split fits your schedule?', 1),
      el('p', { class: 'program-lead' }, 'Pick how often to train each muscle, then a split.'),
      tabs,
      isCustom() ? customEditor() : el('fieldset', { class: 'program-split-picker' },
        el('legend', {}, `Each muscle about ${state.frequency}× a week`), ...options),
      problemList(),
      actions(primary('Continue', () => {
        if (state.weekdays.length !== dayCount()) state.weekdays = P.defaultWeekdays(dayCount());
        go('schedule');
      }), anyProgram() ? quiet('Back to Programs', () => back('list')) : el('a', { class: 'button button-quiet', href: 'index.html' }, 'Skip for now')),
    ];
  }

  const anyProgram = () => { const { active, saved } = readPrograms(); return Boolean(active || saved.length); };

  function customEditor() {
    const custom = state.custom;
    const dayEditor = (day, i) => el('fieldset', { class: 'program-custom-day' },
      el('legend', {}, `Day ${i + 1}`),
      field('Name', el('input', { type: 'text', maxlength: '30', placeholder: `Day ${i + 1}`, value: day.name, oninput: event => { day.name = event.target.value; } })),
      el('div', { class: 'program-day-muscles', role: 'group', 'aria-label': `Muscles trained on day ${i + 1}` },
        ...everyMuscle.map(muscle => toggle(muscleLabel(muscle), day.muscles.includes(muscle), () => {
          day.muscles = day.muscles.includes(muscle) ? day.muscles.filter(other => other !== muscle) : [...day.muscles, muscle];
          render(byKey(`custom-${i}-${muscle}`));
        }, `custom-${i}-${muscle}`, 'program-muscle-tag'))),
      custom.schedule === 'rotation' ? field('Rest days after it', el('select', { onchange: event => { day.restAfter = Number(event.target.value); } },
        ...[0, 1, 2, 3, 4, 5, 6].map(count => el('option', { value: String(count), selected: count === day.restAfter }, String(count))))) : null,
      custom.days.length > 1 ? quiet(`Remove day ${i + 1}`, () => { custom.days.splice(i, 1); render(byKey('custom-add')); }) : null);
    const schedule = (value, name, detail) => el('label', { class: 'program-split-option' },
      el('input', { type: 'radio', name: 'custom-schedule', value, checked: custom.schedule === value, onchange: () => { custom.schedule = value; render(`input[value="${value}"]`); } }),
      el('span', { class: 'program-split-copy' }, el('span', { class: 'program-split-name' }, name), el('span', { class: 'program-split-detail' }, detail)));
    return el('div', { class: 'program-custom' },
      el('p', { class: 'program-lead' }, 'Name your days and pick what each one trains.'),
      field('Split name', el('input', { type: 'text', maxlength: '40', placeholder: 'Custom split', value: custom.name, oninput: event => { custom.name = event.target.value; } })),
      el('fieldset', { class: 'program-split-picker program-question' }, el('legend', {}, 'How are the days scheduled?'),
        schedule('weekly', 'Fixed weekdays', 'The same weekdays every week'),
        schedule('rotation', 'A rotation', 'The days repeat in order, with the rest days you set')),
      ...custom.days.map(dayEditor),
      custom.days.length < P.settings.mostDays
        ? el('button', { class: 'button', type: 'button', 'data-key': 'custom-add', onclick: () => { custom.days.push({ name: '', muscles: [], restAfter: 0 }); render(byKey('custom-add')); } }, 'Add a day')
        : el('p', { class: 'program-hint' }, `A split has at most ${P.settings.mostDays} days.`));
  }

  // ---------- step 2: the schedule ----------
  function scheduleStep() {
    const weekly = baseSchedule() === 'weekly';
    const count = dayCount();
    const timing = (own, name, detail) => el('label', { class: 'program-split-option' },
      el('input', { type: 'radio', name: 'timing', value: String(own), checked: state.own === own, onchange: () => { state.own = own; render(`input[name="timing"][value="${own}"]`); } }),
      el('span', { class: 'program-split-copy' }, el('span', { class: 'program-split-name' }, name), el('span', { class: 'program-split-detail' }, detail)));
    const cycleWords = () => {
      if (isCustom()) return state.custom.days.flatMap((day, i) => [day.name.trim() || `Day ${i + 1}`, ...Array(day.restAfter).fill('rest')]).join(', ');
      return preset().cycle.map(index => index === null ? 'rest' : preset().days[index].name).join(', ');
    };
    const weekdays = el('div', { class: 'program-chips', role: 'group', 'aria-label': `Training days. Pick ${count}.` },
      ...WEEKDAYS.map(([weekday, short, long]) => el('button', {
        class: 'button', type: 'button', 'aria-pressed': String(state.weekdays.includes(weekday)), 'aria-label': long, 'data-key': `weekday-${weekday}`,
        onclick: () => {
          state.weekdays = state.weekdays.includes(weekday) ? state.weekdays.filter(other => other !== weekday) : [...state.weekdays, weekday];
          render(byKey(`weekday-${weekday}`));
        },
      }, short)));
    return [
      heading('When do you train?', 2),
      el('fieldset', { class: 'program-split-picker' }, el('legend', {}, 'How your workouts are scheduled'),
        timing(false, weekly ? 'On fixed weekdays' : 'On a rotation', weekly ? 'The same weekdays every week' : `${cycleWords()}, then again`),
        timing(true, 'Train on your own schedule', 'No dates. Your next workout opens whenever you train.')),
      !state.own && weekly ? el('div', { class: 'program-question' },
        el('h2', {}, `Which ${count === 1 ? 'day' : `${count} days`} do you train?`), weekdays,
        el('p', { class: 'program-hint', role: 'status' }, `${state.weekdays.length} of ${count} picked.`)) : null,
      !state.own ? field('Start on', el('input', { type: 'date', value: state.startDate, onchange: event => { state.startDate = event.target.value; } }),
        'Your first workout is the first training day on or after this date.') : null,
      problemList(),
      actions(primary('Continue', () => {
        state.problems = [];
        if (!state.own && weekly && state.weekdays.length !== count) state.problems.push(`Pick ${count} training ${count === 1 ? 'day' : 'days'}. You have ${state.weekdays.length}.`);
        if (!state.own && !/^\d{4}-\d{2}-\d{2}$/.test(state.startDate)) state.problems.push('Pick a start date.');
        if (state.problems.length) render('.program-problems'); else go('questions');
      }), quiet('Back', () => back('split'))),
    ];
  }

  // ---------- step 3: the short questions ----------
  // The usual effort: the same four choices as the logger's RIR (Feel Plan, 2026-12-21). F is 0 reps left (failure),
  // 3+ is saved as 3, and an older answer of 4 shows as 3+ (it is kept as it is until another is picked).
  const EFFORTS = [[0, 'F'], [1, '1'], [2, '2'], [3, '3+']];
  const effortShown = rir => (rir >= 3 ? 3 : rir);
  function questionsStep() {
    const question = (title, ...content) => el('div', { class: 'program-question' }, el('h2', {}, title), ...content);
    const sameRange = range => !state.customRange && range[0] === state.repRange[0] && range[1] === state.repRange[1];
    const number = (value, onchange, label) => el('input', { type: 'number', inputmode: 'decimal', min: '0', step: 'any', value: String(value), 'aria-label': label, onchange });
    const jump = (kind, label) => el('label', { class: 'program-field' }, el('span', {}, label),
      el('span', { class: 'program-inline' }, number(state.steps[kind], event => { state.steps[kind] = Number(event.target.value); }, `${label}, in ${state.unit}`), state.unit));
    return [
      heading('A few quick questions', 3),
      el('p', { class: 'program-lead' }, 'Sensible answers are already picked. Change any you like.'),
      question('Pounds or kilograms?', el('div', { class: 'program-chips', role: 'group', 'aria-label': 'Weight unit' },
        ...['lb', 'kg'].map(choice => toggle(choice, state.unit === choice, () => {
          if (state.unit === choice) return;
          state.unit = choice;
          state.steps = stepsFor(choice);
          render(byKey(`unit-${choice}`));
        }, `unit-${choice}`)))),
      question('What rep range do you like?', el('div', { class: 'program-chips', role: 'group', 'aria-label': 'Rep range' },
        ...RANGES.map(range => toggle(`${range[0]}–${range[1]}`, sameRange(range), () => { state.repRange = [...range]; state.customRange = false; render(byKey(`range-${range[0]}`)); }, `range-${range[0]}`)),
        toggle('Custom', state.customRange, () => { state.customRange = true; render(byKey('range-custom')); }, 'range-custom')),
      state.customRange ? el('p', { class: 'program-inline program-field' },
        number(state.repRange[0], event => { state.repRange[0] = Number(event.target.value); }, 'Fewest reps'), 'to',
        number(state.repRange[1], event => { state.repRange[1] = Number(event.target.value); }, 'Most reps'), 'reps') : null,
      el('p', { class: 'program-hint' }, 'Every exercise starts on this range. You can change it for one exercise in the next step.')),
      question('When you stop a set, how many more reps could you usually do?', el('div', { class: 'program-chips', role: 'group', 'aria-label': 'Reps usually left' },
        ...EFFORTS.map(([rir, label]) => {
          const button = toggle(label, effortShown(state.usualEffort) === rir, () => { state.usualEffort = rir; render(byKey(`effort-${rir}`)); }, `effort-${rir}`, rir === 0 ? 'program-effort-failure' : '');
          if (rir === 0) button.setAttribute('aria-label', 'Failure');
          if (rir === 3) button.setAttribute('aria-label', '3 or more');
          return button;
        })),
      el('p', { class: 'program-hint' }, 'We recommend stopping 0–2 reps short of failure.')),
      question('What\'s the smallest jump in weight you can make?',
        jump('barbell', 'Barbell'), jump('dumbbell', 'Dumbbells, per dumbbell'), jump('smith', 'Smith machine'),
        el('p', { class: 'program-hint' }, 'Machines and cables differ, so you set their jump when you add one.')),
      question('Do you want the on-device coach?',
        coachChoices(state.coach ?? readCoachOn(), value => { state.coach = value === 'on'; render(byKey(`coach-${value}`)); }),
        coachNotice(),
        el('p', { class: 'program-hint' }, 'You can change this later on the Program page.')),
      problemList(),
      actions(primary('Continue', () => {
        let fresh;
        try { fresh = buildProgram(); } catch { state.problems = ['Those answers don\'t make a program. Go back and check the days.']; return render('.program-problems'); }
        state.problems = P.check(fresh).filter(problem => problem.code !== 'day-empty').map(problem => problem.message);
        if (state.problems.length) return render('.program-problems');
        state.program = fresh;
        go('week');
      }), quiet('Back', () => back('schedule'))),
    ];
  }

  // The program the answers make. Exercises already placed are kept on every day that is still there.
  function buildProgram() {
    const key = Date.now().toString(36);
    const stepOf = kind => ({ value: state.steps[kind], unit: state.unit });
    const old = state.program;
    const fresh = P.newProgram({
      id: `p${key}`, unit: state.unit, splitId: state.splitId, schedule: state.own ? 'flexible' : undefined,
      varyWorkouts: old?.splitId === state.splitId && old.varyWorkouts,
      weekdays: state.weekdays, startDate: state.own ? todayIso() : state.startDate,
      repRange: [...state.repRange], usualEffort: state.usualEffort,
      steps: { barbell: stepOf('barbell'), dumbbell: stepOf('dumbbell'), smith: stepOf('smith') },
      custom: isCustom() ? { ...state.custom, key } : undefined,
    });
    // Two programs on one split would have one name, so the second gets a number. You can rename it.
    const { active, saved } = readPrograms();
    if (!old) return { ...fresh, name: P.uniqueName(fresh.name, [active, ...saved].filter(Boolean).map(program => program.name)) };
    fresh.name = old.splitId === fresh.splitId && !isCustom() ? old.name : P.uniqueName(fresh.name, [active, ...saved].filter(Boolean).map(program => program.name));
    // Custom days get new ids each time, so they are matched by place. Preset days are matched by id.
    const before = (day, i) => isCustom() && old.splitId === 'custom' ? old.days[i] : old.days.find(other => other.id === day.id);
    // A day moved to another weekday in the builder stays there, as long as the same weekdays are still picked.
    const picked = program => program.days.map(day => day.weekday).sort().join();
    const sameWeek = old.schedule === 'weekly' && fresh.schedule === 'weekly' && old.days.length === fresh.days.length && picked(old) === picked(fresh);
    // A weight jump belongs to its unit. After a change of units each one is set again from the answers, not relabeled.
    const jumpNow = (id, own) => own?.step && own.step.unit !== fresh.unit ? { ...own, step: E.startingStep(fresh, exerciseName(id)).step } : own;
    const exercises = Object.fromEntries(Object.entries(old.exercises).map(([id, own]) => [id, jumpNow(id, own)]));
    if (Object.keys(exercises).some(id => exercises[id] !== old.exercises[id])) state.unitNote = fresh.unit;
    return { ...fresh, exercises,
      days: fresh.days.map((day, i) => ({ ...day, weekday: sameWeek ? before(day, i)?.weekday ?? day.weekday : day.weekday,
        exercises: (before(day, i)?.exercises ?? []).map(entry => ({ ...entry })) })) };
  }

  // ---------- words the views share ----------
  const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
  const dayMonth = text => new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric' }).format(new Date(text + 'T12:00:00'));
  const setsOf = day => day.exercises.reduce((sum, entry) => sum + entry.sets, 0);
  const per = { weekly: 'a week', rotation: 'a round', flexible: 'a round' };
  const readSaved = () => { try { return storage.readWorkouts(); } catch { return []; } };
  function scheduleWords(program) {
    const { kind, cards } = P.outline(program);
    if (kind === 'weekly') return `${plural(cards.length, 'day')} a week · ${cards.map(card => card.short).join(', ')}`;
    if (kind === 'rotation') return `${plural(cards.length, 'workout')} every ${program.cycle.length} days`;
    return `${plural(cards.length, 'workout')}, on your own schedule`;
  }
  const sizeWords = program => `${plural(new Set(program.days.flatMap(day => day.exercises.map(entry => entry.exerciseId))).size, 'exercise')} · ${plural(program.days.reduce((sum, day) => sum + setsOf(day), 0), 'set')} ${per[program.schedule]}`;
  // What comes up in the program in use: "Today: Upper", "Missed: Push, Monday", "Next: Lower, Thursday".
  function nextWords(program, workouts) {
    let agenda;
    try { agenda = P.agenda({ program, workouts, date: todayIso() }); } catch { return ''; }
    if (agenda.kind !== 'program') return '';
    const { open, next } = agenda;
    const on = date => (date ? `, ${longDate(date)}` : '');
    if (open) return open.missed ? `Missed: ${open.name}${on(open.date)}` : open.date ? `Today: ${open.name}` : `Next: ${open.name}`;
    return next ? `Next: ${next.name}${on(next.date)}` : '';
  }
  const shortList = (words, most) => words.length > most ? `${words.slice(0, most).join(', ')} +${words.length - most}` : words.join(', ');
  // The muscles a day trains: the main muscles of its exercises, most sets first. An empty day says what it is meant to
  // train. Muscles only, never joint actions.
  function dayMuscles(day) {
    const sets = new Map();
    for (const entry of day.exercises) {
      for (const tag of catalog.get(entry.exerciseId)?.tags ?? []) {
        if (tag.key.startsWith('muscle-group:') && tag.muscleRole !== 'secondary') sets.set(tag.label, (sets.get(tag.label) ?? 0) + entry.sets);
      }
    }
    if (sets.size) return [...sets].sort((a, b) => b[1] - a[1]).map(([label]) => label);
    return day.muscles.length >= everyMuscle.length ? ['All muscles'] : day.muscles.map(muscleLabel);
  }
  const rangeOf = (program, id) => {
    const own = program.exercises[id];
    return Array.isArray(own?.repRange) ? own.repRange : program.repRange;
  };
  const backLink = (label, step, dayId = null) => el('button', { class: 'app-back program-back', type: 'button', 'data-key': 'back', onclick: () => back(step, dayId) },
    el('span', { class: 'app-back-chevron', 'aria-hidden': 'true' }), el('span', {}, label), label === 'Back' ? null : el('span', { class: 'app-sr' }, ', back'));

  // ---------- the question sheet ----------
  // A small sheet (styles.css .start-sheet) with one question. choices: [{ label, value, primary }]. Gives the value
  // picked, or null when it is closed. Focus goes back to what opened it.
  const GUARD_MS = 400;   // the second tap of a double tap must not answer (as start-flow.js)
  function ask(title, lines, choices) {
    return new Promise(resolve => {
      const opener = document.activeElement;
      const opened = performance.now();
      let picked = null;
      // Through sheet-motion.js: a question is not dragged. The answer is given by 'close', once the sheet has left.
      const SM = window.sheetMotion;
      const shut = options => { if (SM) SM.close(sheet, options); else sheet.close(); };
      const sheet = el('dialog', { class: 'start-sheet program-sheet', 'aria-labelledby': 'program-sheet-title' },
        el('h2', { id: 'program-sheet-title', tabindex: '-1' }, title), ...lines.filter(Boolean).map(line => el('p', {}, line)),
        el('div', { class: 'start-sheet-actions' }, ...choices.map(({ label, value, primary: main }) => el('button', {
          class: `button${main ? ' button-primary' : ''}`, type: 'button', 'data-choice': value ?? 'close',
          onclick: () => { if (performance.now() - opened < GUARD_MS) return; picked = value; shut({ final: true }); } }, label))));
      sheet.addEventListener('click', event => {
        if (event.target !== sheet || (event.clientX === 0 && event.clientY === 0) || performance.now() - opened < GUARD_MS) return;
        const box = sheet.getBoundingClientRect();
        if (event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom) shut();
      });
      sheet.addEventListener('close', () => {
        if (opener?.isConnected) opener.focus({ preventScroll: true });
        setTimeout(() => sheet.remove(), 400);   // after its way out
        resolve(picked);
      });
      document.body.append(sheet);
      if (SM) SM.open(sheet, { drag: false }); else sheet.showModal();
      sheet.querySelector('h2').focus();
    });
  }
  const FAILED = {
    'program-changed': 'Your programs changed while this page was open. Reload the page to see the latest.',
    'program-in-use': 'This program came into use while this page was open, so it was not deleted. Reload the page to see the latest.',
    'unfinished-program-workout': 'Finish or discard your current program workout before swapping programs.',
  };
  const failure = error => FAILED[error?.message] ?? 'That could not be saved in this browser. It may be out of space. Nothing was changed.';
  const problem = message => { state.problems = [message]; render('.program-problems'); };

  // The program workout being done now, or null. Programs can't be swapped until it is finished or discarded: its
  // targets and its place belong to the program in use. An empty workout, outside the program, doesn't stand in the way.
  const unfinished = () => { try { const { workout } = storage.readDraft(); return workout?.programDayId ? workout : null; } catch { return null; } };
  async function blocked(more) {
    const workout = unfinished();
    if (!workout) return false;
    const pick = await ask('Finish your workout first', [
      `${workout.name || 'A workout'}${workout.programName ? ` from ${workout.programName}` : ''} is still open, so programs can't be swapped yet. Finish or discard it, then swap.`, more,
    ], [{ label: 'Go to workout', value: 'go', primary: true }, { label: 'Not now', value: null }]);
    if (pick === 'go') location.href = 'workout.html';
    return true;
  }
  // The question before another program comes into use. With none in use there is nothing to swap, so nothing is asked.
  async function sureToSwap(program, verb) {
    const { active } = readPrograms();
    if (!active) return true;
    const next = nextWords(P.resume(program, todayIso()), readSaved());
    return await ask('Swapping programs, are you sure?', [
      `${program.name} becomes your program. ${active.name} is saved with its place, so you can swap back.`,
      next ? `${next}.` : null,
      'Finished workouts stay under the program they were logged with.',
    ], [{ label: `${verb} ${program.name}`, value: 'yes', primary: true }, { label: `Keep ${active.name}`, value: null }]) === 'yes';
  }
  let busy = false;
  // Runs one change to the saved programs at a time, then shows the list with what was done.
  async function act(run, message) {
    if (busy) return;
    busy = true;
    try {
      await run();
    } catch (error) {
      busy = false;
      return problem(failure(error));
    }
    busy = false;
    setProgramDirty(false);
    if (history.state?.inside && state.step === 'week') {
      // Back to the list this program was opened from, and the message with it.
      window.addEventListener('popstate', () => setTimeout(() => say(message)), { once: true });
      return history.back();
    }
    go('list', { replace: true });
    say(message);
  }
  async function swapTo(program) {
    if (programDirty) return problem('Save or discard your changes first.');
    // As Start program: a program in use has something on every day, or no edit to it could be saved.
    if (!passes(program, false, 'Add exercises to it, then swap.')) return;
    if (await blocked()) return;
    const { active } = readPrograms();
    if (!await sureToSwap(program, 'Swap to')) return;
    await act(() => storage.swapProgram(program.id ?? null, { fromId: active ? active.id ?? null : null }), `${program.name} is your program now.`);
  }
  async function deleteSaved(program) {
    const count = readSaved().filter(workout => (workout.programId ?? null) === (program.id ?? null) && workout.programDayId).length;
    const pick = await ask(`Delete ${program.name}?`, [
      'Its days, exercises and settings are deleted from this browser. This can\'t be undone.',
      count ? `The ${plural(count, 'workout')} you logged with it ${count === 1 ? 'stays' : 'stay'} in Progress.` : null,
    ], [{ label: `Delete ${program.name}`, value: 'yes' }, { label: 'Keep it', value: null, primary: true }]);
    if (pick === 'yes') await act(() => storage.deleteProgram(program.id ?? null), `${program.name} was deleted.`);
  }
  const newId = () => `p${Date.now().toString(36)}`;
  async function duplicate(program) {
    if (programDirty) return problem('Save or discard your changes first.');
    const { active, saved } = readPrograms();
    const copy = P.duplicate(program, { id: newId(), today: todayIso(), name: P.uniqueName(`${program.name} copy`, [active, ...saved].filter(Boolean).map(other => other.name)) });
    await act(() => storage.storeProgram(copy), `${copy.name} was saved. ${program.name} is unchanged.`);
  }

  // ---------- the list ----------
  function programBox(program, inUse, workouts) {
    const name = String(program.name ?? 'Unnamed program');
    const chip = inUse ? el('span', { class: 'program-chip' }, 'Active') : null;
    if (P.blocking(program).length) {
      return el('li', { class: 'program-box is-broken', 'data-program': program.id ?? '' },
        el('div', { class: 'program-box-head' }, el('h2', {}, name), chip),
        el('p', {}, `Something in it can't be read, so it can't be opened.${inUse ? ' Start a new program, or swap to a saved one.' : ''}`),
        inUse ? null : el('button', { class: 'button', type: 'button', 'aria-label': `Delete ${name}`, onclick: () => deleteSaved(program) }, 'Delete'));
    }
    const mine = workouts.filter(workout => (workout.programId ?? null) === (program.id ?? null) && workout.programDayId);
    const last = mine.reduce((latest, workout) => workout.date > latest ? workout.date : latest, '');
    const empty = program.days.filter(day => !day.exercises.length).length;
    const now = inUse ? nextWords(program, workouts) : mine.length ? `${plural(mine.length, 'workout')} logged, last on ${dayMonth(last)}` : 'No workouts logged yet';
    return el('li', { class: `program-box${inUse ? ' is-active' : ''}`, 'data-program': program.id ?? '' },
      el('div', { class: 'program-box-head' },
        el('h2', {}, el('button', { class: 'program-open', type: 'button', 'data-key': `program-${program.id ?? ''}`, onclick: () => { load(program, inUse ? 'active' : 'saved'); go('week'); } }, name)),
        chip, el('span', { class: 'program-go', 'aria-hidden': 'true' }, '›')),
      el('p', {}, scheduleWords(program)),
      el('p', {}, sizeWords(program), empty ? ` · ${plural(empty, 'day')} still empty` : null),
      now ? el('p', { class: 'program-box-now' }, now) : null);
  }
  function listStep() {
    const { active, saved } = readPrograms();
    const workouts = readSaved();
    return [
      heading('Programs'),
      !active ? el('p', { class: 'program-lead' }, 'No program is in use. Open one to use it.') : null,
      el('ul', { class: 'program-list' }, active ? programBox(active, true, workouts) : null, ...saved.map(program => programBox(program, false, workouts))),
      problemList(),
      el('button', { class: `button program-new${saved.length || active ? '' : ' button-primary'}`, type: 'button', 'data-key': 'new', onclick: () => { startNew(); go('split'); } }, 'New program'),
      active ? coachSection() : null,
    ];
  }

  // ---------- the week ----------
  const change = (program, focus) => {
    if (program !== state.program) setProgramDirty(true);
    state.program = program;
    state.problems = [];
    render(focus);
  };
  const defaultStep = program => ({ ...P.defaults(program.unit).steps.barbell });

  // Which days to point out in the program in use: a missed one that waits, today's own, or on your own schedule the
  // next one. Gives { day id: word }.
  function markedDays(program) {
    if (state.mode !== 'active') return {};
    try {
      const agenda = P.agenda({ program, workouts: readSaved(), date: todayIso() });
      if (agenda.kind !== 'program') return {};
      if (agenda.schedule === 'flexible') return { [agenda.open.dayId]: 'Next' };
      const { open, today } = agenda;
      return { ...(open?.missed ? { [open.dayId]: 'Missed' } : {}), ...(today.dayId ? { [today.dayId]: today.status === 'done' ? 'Done today' : 'Today' } : {}) };
    } catch {
      return {};
    }
  }
  // One collapsed card per different workout (Feel Plan, 2026-12-21): its name, the days it comes up on (a weekly
  // program's weekdays) and the mark of today's, a missed or the next one. The whole card opens the workout's page; in
  // a new program's setup it opens the day to fill in.
  const MARK_ORDER = ['Missed', 'Today', 'Done today', 'Next'];
  // An exercise's picture from the library, on a soft tile; nothing for a screen reader, and nothing if it cannot load.
  const picture = id => {
    const tile = el('span', { class: 'program-picture', 'aria-hidden': 'true', 'data-exercise-picture': id });
    const src = catalog.get(id)?.image;
    if (src) {
      const image = el('img', { src, alt: '', loading: 'lazy', decoding: 'async' });
      image.addEventListener('error', () => image.remove());
      tile.append(image);
    }
    return tile;
  };
  const PICTURES = 4;   // on a card; the rest are counted
  const pictures = exercises => exercises.length ? el('div', { class: 'program-pictures', 'aria-hidden': 'true' },
    ...exercises.slice(0, PICTURES).map(entry => picture(entry.exerciseId)),
    exercises.length > PICTURES ? el('span', { class: 'program-pictures-more' }, `+${exercises.length - PICTURES}`) : null) : null;
  function workoutCard(program, card, marked) {
    const fresh = state.mode === 'new';
    const mark = MARK_ORDER.find(word => card.dayIds.some(id => marked[id] === word)) ?? null;
    const days = card.kind === 'weekly' ? card.short.join(' · ') : '';
    const spokenDays = card.kind === 'weekly' ? listNames.format(card.when) : '';
    const day = program.days.find(other => other.id === card.id);
    const empty = !day?.exercises.length;
    const open = event => fresh ? go('day', { dayId: card.id }) : zoom.running() || state.step !== 'week' ? null
      : zoom.open(event.currentTarget.closest('.program-card'), () => go('workout', { dayId: card.id }));
    return el('li', { class: `program-card${mark ? ' is-marked' : ''}`, 'data-day': card.id, 'data-card': card.id, 'data-days': card.dayIds.join(' ') },
      el('div', { class: 'program-card-head' },
        el('h2', {}, el('button', { class: 'program-open', type: 'button', 'data-key': `open-${card.id}`, onclick: open },
          el('span', { class: 'program-card-name' }, card.name),
          days ? el('span', { class: 'program-card-days' }, el('span', { 'aria-hidden': 'true' }, days), el('span', { class: 'program-sr' }, `, ${spokenDays}`)) : null,
          fresh && empty ? el('span', { class: 'program-card-empty' }, el('span', { class: 'program-sr' }, ', '), 'Add exercises') : null)),
        mark ? el('span', { class: 'program-chip' }, mark) : null,
        el('span', { class: 'program-go', 'aria-hidden': 'true' }, '›')),
      pictures(day?.exercises ?? []));
  }

  function weekStep() {
    const program = state.program;
    const fresh = state.mode === 'new';
    const { kind, cards: places, rest } = P.outline(program);
    const marked = markedDays(program);
    const agenda = fresh && kind !== 'flexible' ? P.agenda({ program, date: program.startDate }) : null;
    const first = agenda?.open ?? agenda?.next;
    return [
      fresh ? null : state.mode === 'saved' ? backLink('All programs', 'list')
        : el('button', { class: 'program-all', type: 'button', 'data-key': 'all-programs', onclick: () => { if (discardProgramEdits()) go('list'); } }, 'All programs'),
      fresh ? heading('Build your week', 4) : el('div', { class: 'program-title' }, heading(program.name), state.mode === 'active' ? el('span', { class: 'program-chip' }, 'Active') : null),
      el('p', { class: 'program-summary' }, fresh ? `${program.name}. Tap a day to add its exercises.` : `${kind === 'weekly' ? `${plural(places.length, 'day')} a week` : scheduleWords(program)} · ${plural(program.days.reduce((sum, day) => sum + setsOf(day), 0), 'set')}`),
      state.mode === 'saved' ? el('button', { class: 'button button-primary program-swap', type: 'button', 'data-key': 'swap', onclick: () => swapTo(program) }, readPrograms().active ? 'Swap to this program' : 'Use this program') : null,
      state.unitNote ? el('p', { class: 'program-hint', role: 'status' }, `You changed to ${state.unitNote}, so each exercise's weight jump was set again. Check the ones you had changed.`) : null,
      el('ol', { class: 'program-cards' }, ...window.weeklySets.workoutCards(program, P).map(card => workoutCard(program, card, marked))),
      rest.length ? el('p', { class: 'program-rest' }, `Rest: ${rest.join(', ')}`) : null,
      fresh ? [workoutMode(program), nameField(program)] : null,
      setsCheck(program),
      fresh ? [
        first ? el('p', { class: 'program-hint' }, `First workout: ${first.name}, ${longDate(first.date)}.`) : null,
        first?.date < todayIso() ? el('p', { class: 'program-hint' }, 'Workouts scheduled before today stay pending until you do or skip them.') : null,
      ] : null,
      problemList(),
      fresh ? actions(primary('Start program', startProgram), el('button', { class: 'button', type: 'button', 'data-key': 'later', onclick: saveForLater }, 'Save for later'), quiet('Back', () => back('questions')))
        : manage(program),
    ];
  }

  const nameField = program => field('Program name', el('input', { type: 'text', maxlength: '40', value: program.name, 'data-key': 'name', onchange: event => {
    const name = event.target.value.replace(/\s+/g, ' ').trim();
    if (!name) { event.target.value = state.program.name; return; }
    setProgramDirty(true);
    state.program = { ...state.program, name };
  } }));
  // What is done to the program as a whole, out of the way of its days.
  function manage(program) {
    return el('details', { class: 'program-manage', open: state.manageOpen, ontoggle: event => { state.manageOpen = event.target.open; } },
      el('summary', { 'data-key': 'manage' }, 'Program settings'),
      nameField(program), workoutMode(program),
      el('div', { class: 'program-manage-actions' },
        el('button', { class: 'button', type: 'button', 'data-key': 'duplicate', onclick: () => duplicate(state.program) }, 'Make a copy'),
        state.mode === 'saved' ? el('button', { class: 'button', type: 'button', 'data-key': 'delete', onclick: () => deleteSaved(state.opened) }, 'Delete program')
          : el('p', { class: 'program-hint' }, 'To delete this program, swap to another one first.')));
  }

  function workoutMode(program) {
    if (!P.canVaryWorkouts(program.splitId)) return null;
    const slotsOf = day => JSON.stringify(day.exercises.map(({ exerciseId, sets }) => [exerciseId, sets]));
    const changesVariations = () => P.workoutGroups({ ...state.program, varyWorkouts: false })
      .some(([first, ...repeats]) => repeats.some(day => slotsOf(day) !== slotsOf(first)));
    const choice = (vary, label, detail) => el('label', { class: 'program-split-option' },
      el('input', { type: 'radio', name: 'workout-mode', checked: program.varyWorkouts === vary,
        'data-key': `workout-mode-${vary}`, onchange: () => {
          if (!vary && changesVariations() && !confirm('Use the first variation’s exercises and sets for each repeat? This replaces the other variations.')) {
            render(byKey('workout-mode-true'));
            return;
          }
          state.picker = null;
          change(P.setWorkoutVariations(state.program, vary), byKey(`workout-mode-${vary}`));
        } }),
      el('span', { class: 'program-split-copy' }, el('span', { class: 'program-split-name' }, label),
        el('span', { class: 'program-split-detail' }, detail)));
    return el('fieldset', { class: 'program-split-picker program-workout-mode' },
      el('legend', {}, 'When the same workout comes up again'),
      choice(false, 'Repeat the same workout', program.varyWorkouts
        ? 'Keep the first variation’s exercises and sets for every repeat.'
        : 'Build it once. Every repeat uses the same exercises, order, and sets.'),
      choice(true, 'Build separate variations', 'Edit each scheduled workout separately as A/B or A/B/C.'));
  }


  // Sets per muscle for the whole program (added 2026-12-05; plain since the Feel Plan, 2026-12-21): "Chest 9", main
  // sets only, most first, from weeklySets.planSets by its whole-set rule. No lead, no helper lines, no muscles with
  // none and no warning: those stay in planSets for the coach. Shown once a day has an exercise.
  function setsCheck(program) {
    if (catalogFailed || !window.weeklySets || !program.days.some(day => day.exercises.length)) return null;
    const W = window.weeklySets;
    const counted = W.planSets(program, [...catalog.values()]);
    const rows = W.planList(counted);
    if (!rows.length) return null;
    return el('section', { class: 'program-sets', 'aria-labelledby': 'program-sets-title', 'data-sets-check': '' },
      el('h2', { id: 'program-sets-title' }, 'Sets per muscle'),
      el('ul', { class: 'program-sets-list' }, ...rows.map(row => el('li', { 'data-muscle': row.key.slice('muscle-group:'.length) },
        el('span', { class: 'program-sets-name' }, row.label), ' ',
        el('span', { class: 'program-sets-count' }, String(row.sets), el('span', { class: 'program-sr' }, row.sets === 1 ? ' set' : ' sets'))))));
  }


  // ---------- one day ----------
  function addToDay(program, day, exerciseId) {
    const { step, guessed } = E.startingStep(program, exerciseName(exerciseId));
    // A machine or cable starts on a guess, so its controls open for you to set the real jump.
    if (guessed && !program.exercises[exerciseId]) state.openExercise = exerciseId;
    return P.addExercise(program, day.id, exerciseId, { step });
  }
  // The whole-split swap: the new exercise takes the old one's place on every day that has it.
  function swapIn(program, day, fromId, toId) {
    return P.replaceExercise(program, fromId, toId, { step: E.startingStep(program, exerciseName(toId)).step });
  }
  // The saved workouts, and the one in progress: a workout being done today settles today's slot as a finished one does.
  function inHand() {
    const workouts = storage.readWorkouts();
    const doing = storage.readDraft(workouts).workout;
    return doing?.programDayId ? [...workouts, doing] : workouts;
  }

  // Moves a day to another weekday. In a program that has started, the new weekdays apply from today, or from
  // tomorrow when today's workout is already done or skipped. Earlier dates keep their weekdays (see program.js).
  function moveTo(day, weekday) {
    let workouts = [];
    let current = state.program;
    try {
      workouts = inHand();
      // Today's workout may have been skipped on Home since this page opened. Saving keeps those skips, so the move sees them.
      const stored = storage.readProgram();
      if (state.mode === 'active' && stored?.id === current.id && Array.isArray(stored.skipped)) current = { ...current, skipped: stored.skipped };
    } catch { /* with nothing to read, the move applies from today */ }
    let moved = P.moveDay(current, day.id, weekday, todayIso(), workouts);
    // A program that isn't saved yet has no history to keep, so its days simply have their new weekdays.
    if (state.mode === 'new') moved = (({ earlier, ...rest }) => rest)(moved);
    state.moved = state.mode === 'active' ? moved.earlier?.at(-1)?.until ?? null : null;
    state.weekdays = moved.days.map(other => other.weekday);
    change(moved, byKey(`weekday-${day.id}`));
  }

  const detailWords = (entry, own, range, perDumbbell) => `${plural(entry.sets, 'set')} · ${range[0]}–${range[1]} reps · ${own.step === null ? 'bodyweight'
    : own.step ? `${own.step.value} ${own.step.unit} jumps${perDumbbell ? ' per dumbbell' : ''}` : 'jump not set'}`;
  // One exercise: its name and plan. Tapped, its controls open under it, and the one open before closes.
  function exerciseRow(program, day, entry, index) {
    const id = entry.exerciseId;
    const name = exerciseName(id);
    const own = program.exercises[id] ?? {};
    const range = rangeOf(program, id);
    const perDumbbell = equipmentOf(id) === 'dumbbell';
    const open = state.openExercise === id;
    const panelId = `edit-${id}`;
    const toggleRow = el('button', { class: 'program-exercise-open', type: 'button', 'aria-expanded': String(open), 'aria-controls': open ? panelId : null, 'data-key': `${id}-open`,
      onclick: () => {
        state.openExercise = open ? null : id;
        render(byKey(`${id}-open`));
        // The controls come into view with the row, above the tab bar and the save bar (the page's scroll padding).
        if (!open) main.querySelector('.program-exercise.is-open')?.scrollIntoView({ block: 'nearest' });
      } },
    el('span', { class: 'program-exercise-main' }, el('span', { class: 'program-exercise-name' }, name), ' ',
      el('span', { class: 'program-exercise-detail' }, detailWords(entry, own, range, perDumbbell))),
    el('span', { class: 'program-go', 'aria-hidden': 'true' }, '›'));
    return el('li', { class: `program-exercise${open ? ' is-open' : ''}`, 'data-exercise': id }, toggleRow,
      open ? exerciseControls(program, day, entry, index, { id, name, own, range, perDumbbell, panelId }) : null);
  }

  function exerciseControls(program, day, entry, index, { id, name, own, range, perDumbbell, panelId }) {
    const icon = (symbol, label, disabled, run, part) => el('button', { class: 'button', type: 'button', 'aria-label': label, disabled, 'data-key': `${id}-${part}`,
      onclick: () => change(run(state.program), byKey(`${id}-${part}`)) }, symbol);
    const whole = value => Number.isInteger(Number(value)) ? Number(value) : NaN;
    // A typed number is kept without drawing the row again, so focus and the keyboard stay.
    const quietly = (event, changes) => {
      setProgramDirty(true);
      const row = event.target.closest('.program-exercise');
      state.program = P.setExercise(state.program, id, changes(row));
      // The list of problems is about the program as it was, so it goes until the next check.
      state.problems = [];
      main.querySelector('.program-problems')?.remove();
      const now = state.program.exercises[id];
      row.querySelector('.program-exercise-detail').textContent = detailWords(entry, now, now.repRange, perDumbbell);
      for (const button of row.querySelectorAll('[data-stack]')) button.setAttribute('aria-pressed', String(Number(button.dataset.stack) === now.step?.value));
    };
    // A machine, a plate-loaded machine or a cable: how much its weight goes up by, as one-tap answers (asked for in
    // the Template Builder note). A plate-loaded machine offers pairs of plates.
    const kind = equipmentOf(id);
    const stack = E.hasStack(kind) && own.step !== null;
    const bothReps = row => ({ repRange: [whole(row.querySelector('[data-reps="from"]').value), whole(row.querySelector('[data-reps="to"]').value)] });
    const reps = (edge, value, label) => el('input', { type: 'number', inputmode: 'numeric', min: '1', step: '1', value: String(value), 'aria-label': `${label} for ${name}`, 'data-reps': edge,
      onchange: event => quietly(event, bothReps) });
    const shared = program.days.filter(other => other.exercises.some(held => held.exerciseId === id)).length > 1;
    return el('div', { class: 'program-exercise-edit', id: panelId, role: 'group', 'aria-label': `Change ${name}` },
      el('div', { class: 'program-edit-row' }, el('span', { class: 'program-edit-label' }, 'Sets'),
        icon('−', `One set fewer of ${name}, now ${entry.sets}`, entry.sets <= 1, latest => P.setSets(latest, day.id, id, entry.sets - 1), 'fewer'),
        el('strong', { class: 'program-edit-count' }, String(entry.sets)),
        icon('+', `One more set of ${name}, now ${entry.sets}`, entry.sets >= 20, latest => P.setSets(latest, day.id, id, entry.sets + 1), 'more')),
      el('div', { class: 'program-edit-row program-inline' }, el('span', { class: 'program-edit-label' }, 'Reps'), reps('from', range[0], 'Fewest reps'), 'to', reps('to', range[1], 'Most reps')),
      stack ? [el('p', { class: 'program-muscle-label', id: `${id}-stack` }, E.jumpQuestion(kind)),
        el('div', { class: 'program-chips', role: 'group', 'aria-labelledby': `${id}-stack` }, ...E.jumpsFor(kind, program.unit).map(value =>
          el('button', { class: 'button', type: 'button', 'aria-pressed': String(own.step?.value === value), 'data-stack': String(value), 'data-key': `${id}-stack-${value}`,
            onclick: () => change(P.setExercise(state.program, id, { step: { value, unit: program.unit } }), byKey(`${id}-stack-${value}`)) }, `${value} ${program.unit}`)))] : null,
      own.step === null ? null : el('label', { class: 'program-field' }, el('span', {}, stack ? 'Or type your own' : perDumbbell ? 'Weight jump per dumbbell' : 'Smallest weight jump'),
        el('span', { class: 'program-inline' }, el('input', { type: 'number', inputmode: 'decimal', min: '0', step: 'any', value: String(own.step?.value ?? ''), 'data-jump': '', 'aria-label': `${perDumbbell ? 'Weight jump per dumbbell' : 'Weight jump'} for ${name}, in ${program.unit}`,
          onchange: event => quietly(event, () => ({ step: { value: Number(event.target.value), unit: program.unit } })) }), program.unit)),
      el('label', { class: 'program-check' }, el('input', { type: 'checkbox', checked: own.step === null, 'data-key': `${id}-bodyweight`,
        onchange: event => change(P.setExercise(state.program, id, { step: event.target.checked ? null : defaultStep(program) }), byKey(`${id}-bodyweight`)) }), 'Bodyweight, with no weight to add'),
      shared ? el('p', { class: 'program-hint' }, 'Reps and weight jump are the same on every day that has it.') : null,
      el('div', { class: 'program-edit-row program-edit-actions' },
        icon('↑', `Move ${name} up`, index === 0, latest => P.moveExercise(latest, day.id, id, index - 1), 'up'),
        icon('↓', `Move ${name} down`, index === day.exercises.length - 1, latest => P.moveExercise(latest, day.id, id, index + 1), 'down'),
        el('button', { class: 'button', type: 'button', 'aria-label': `Swap ${name} for another exercise, on every day that has it`, 'data-key': `${id}-swap`,
          onclick: () => openPicker(day, `${id}-swap`, id) }, 'Swap'),
        el('button', { class: 'button', type: 'button', 'aria-label': `Remove ${name} from ${day.name}`, 'data-key': `${id}-remove`,
          onclick: () => { state.openExercise = null; change(P.removeExercise(state.program, day.id, id), byKey('add')); } }, 'Remove')));
  }

  // swapFrom: the exercise being swapped out. The picker then starts on its main muscles, so the nearest matches come first.
  function openPicker(day, origin, swapFrom = null) {
    const mainMuscles = (catalog.get(swapFrom)?.tags ?? []).filter(tag => tag.key.startsWith('muscle-group:') && tag.muscleRole !== 'secondary').map(tag => tag.key.slice('muscle-group:'.length));
    state.picker = {
      dayId: day.id, muscle: mainMuscles.length ? 'similar' : '', mainMuscles, query: '',
      equipment: '', resultsOpen: Boolean(swapFrom), origin, swapFrom,
    };
    render(byKey('picker-search'));
    main.querySelector('.program-picker')?.scrollIntoView({ block: 'start' });
  }
  function closePicker() {
    const { origin } = state.picker;
    state.picker = null;
    render(byKey(origin));
  }

  // The search the library and the logger use (exercise-search.js): the name, file name, equipment and tags, old names
  // and gym nicknames included. Each exercise's labels are made once. Without it (an old cached copy), the name only.
  const S = window.exerciseSearch;
  const searchLabels = new Map();
  function found(exercise, query) {
    if (!S) return plain(exercise.name).includes(plain(query));
    if (!searchLabels.has(exercise.id)) {
      searchLabels.set(exercise.id, S.labels({ name: exercise.name, id: exercise.id, equipment: EQUIPMENT_LABELS[equipmentOf(exercise.id)], tags: exercise.tags.map(tag => tag.label) }));
    }
    return S.matches(query, searchLabels.get(exercise.id));
  }

  function pickerPanel(program, day) {
    const picker = state.picker;
    const resultCount = el('span', { 'aria-live': 'polite' });
    const matches = el('div', { class: 'program-picker-matches', role: 'region', 'aria-label': 'Matching exercises', tabindex: '0' });
    const results = el('details', { class: 'program-picker-disclosure', open: picker.resultsOpen,
      ontoggle: event => { picker.resultsOpen = event.target.open; } }, el('summary', {}, resultCount), matches);
    const works = (exercise, muscle, primary) => exercise.tags.some(tag => tag.key === `muscle-group:${muscle}` && (tag.muscleRole !== 'secondary') === primary);
    const swapFrom = picker.swapFrom;
    const pick = exercise => {
      if (!swapFrom) return change(addToDay(state.program, day, exercise.id), byKey(`pick-${exercise.id}`));
      const swapped = swapIn(state.program, day, swapFrom, exercise.id);
      state.picker = null;
      state.openExercise = exercise.id;
      change(swapped, byKey(`${exercise.id}-open`));
    };
    const result = exercise => {
      const added = !swapFrom && day.exercises.some(entry => entry.exerciseId === exercise.id);
      return el('li', {}, el('button', { class: 'program-picker-result', type: 'button', 'aria-disabled': String(added), 'data-key': `pick-${exercise.id}`,
        onclick: () => { if (!added) pick(exercise); } },
      el('span', { class: 'program-exercise-main' }, el('span', { class: 'program-exercise-name' }, exercise.name), el('span', { class: 'program-exercise-detail' }, exercise.muscles)),
      el('span', { class: 'program-picker-add' }, added ? 'Added' : swapFrom ? 'Swap in' : 'Add')));
    };
    const fill = (showResults = false) => {
      const chosen = picker.muscle === 'similar' ? picker.mainMuscles : picker.muscle ? [picker.muscle] : [];
      const pool = [...catalog.values()].filter(exercise => exercise.id !== swapFrom && found(exercise, picker.query) && (!picker.equipment || equipmentOf(exercise.id) === picker.equipment));
      const main = chosen.length ? pool.filter(exercise => chosen.some(muscle => works(exercise, muscle, true))) : pool;
      const also = chosen.length ? pool.filter(exercise => !main.includes(exercise) && chosen.some(muscle => works(exercise, muscle, false))) : [];
      const group = (title, list) => list.length ? [title ? el('h3', { class: 'program-picker-group' }, title) : null, el('ul', { class: 'program-picker-results' }, ...list.map(result))] : [];
      const shown = [...group(chosen.length ? 'Primary muscle' : '', main), ...group('Secondary muscle', also)].filter(Boolean);
      const count = main.length + also.length;
      resultCount.textContent = `${count} matching ${count === 1 ? 'exercise' : 'exercises'}`;
      matches.replaceChildren(...(shown.length ? shown : [el('p', { class: 'program-day-empty' }, 'No exercises match these filters.')]));
      if (showResults) {
        results.open = picker.resultsOpen = true;
        matches.scrollTop = 0;
      }
    };
    fill();
    const filter = key => event => { picker[key] = event.target.value; fill(true); };
    const option = (key, value, label) => el('option', { value, selected: picker[key] === value }, label);
    const muscles = [...muscleLabels.keys()].sort((a, b) => muscleLabel(a).localeCompare(muscleLabel(b)));
    const title = swapFrom ? `Swap ${exerciseName(swapFrom)} for another exercise` : `Add exercise to ${day.name}`;
    return el('section', { class: 'program-picker', 'aria-label': title },
      el('h2', {}, title),
      swapFrom ? el('p', { class: 'program-hint' }, 'The swap applies to every day. If the replacement is already on a day, it keeps its existing sets.') : null,
      catalogFailed ? el('p', { class: 'program-day-empty', role: 'status' }, 'The exercise library could not be loaded. Reload the page to try again.') : [
        el('div', { class: 'program-picker-controls' },
          field('Search exercises', el('input', { type: 'search', value: picker.query, 'data-key': 'picker-search', oninput: filter('query') })),
          field('Find exercises by muscle', el('select', { onchange: filter('muscle') },
            option('muscle', '', 'Any muscle'),
            picker.mainMuscles.length ? option('muscle', 'similar', 'Same primary muscles') : null,
            ...muscleSections.map(({ id, label }) => el('optgroup', { label },
              ...muscles.filter(muscle => window.exerciseTagSection(`muscle-group:${muscle}`) === id)
                .map(muscle => option('muscle', muscle, muscleLabel(muscle))))))),
          field('Equipment', el('select', { onchange: filter('equipment') },
            option('equipment', '', 'Any equipment'),
            ...Object.entries(EQUIPMENT_LABELS).map(([kind, label]) => option('equipment', kind, label))))),
        results,
      ],
      el('div', { class: 'program-actions' }, el('button', { class: 'button', type: 'button', onclick: closePicker }, swapFrom ? 'Cancel' : 'Done adding')));
  }


  // ---------- one workout, to look at (Feel Plan, 2026-12-21) ----------
  // Each exercise with its sets and reps, large enough to read, and Edit, which opens the day's editor. A change there
  // reaches every repeat of the workout (program.js onDay).
  function workoutStep() {
    const program = state.program;
    const card = window.weeklySets.workoutCards(program, P).find(other => other.dayIds.includes(state.dayId));
    const day = program.days.find(other => other.id === (card?.id ?? state.dayId)) ?? program.days[0];
    const marked = markedDays(program);
    const mark = MARK_ORDER.find(word => (card?.dayIds ?? [day.id]).some(id => marked[id] === word)) ?? null;
    const days = card?.kind === 'weekly' ? card.when.join(' · ') : '';
    const edit = el('button', { class: `button${day.exercises.length ? '' : ' button-primary'} program-edit`, type: 'button', 'data-key': 'edit',
      'aria-label': `Edit ${day.name}`, onclick: () => go('day', { dayId: day.id }) }, 'Edit');
    return [
      backLink(program.name, 'week'),
      el('section', { class: 'program-workout', 'data-workout-page': day.id, 'aria-labelledby': 'program-workout-title' },
        el('div', { class: 'program-workout-head' },
          el('h1', { tabindex: '-1', id: 'program-workout-title' }, day.name),
          mark ? el('span', { class: 'program-chip' }, mark) : null),
        days ? el('p', { class: 'program-workout-days' }, days) : null,
        day.exercises.length
          ? el('ol', { class: 'program-workout-list' }, ...day.exercises.map(entry => {
            const range = rangeOf(program, entry.exerciseId);
            return el('li', {}, picture(entry.exerciseId), el('span', { class: 'program-workout-name' }, exerciseName(entry.exerciseId)),
              el('span', { class: 'program-workout-plan' }, `${entry.sets} × ${range[0]}–${range[1]}`));
          }))
          : el('p', { class: 'program-day-empty' }, 'No exercises yet.'),
        edit),
    ];
  }

  function dayStep() {
    const program = state.program;
    const { cards } = P.outline(program);
    const at = Math.max(cards.findIndex(card => card.day.id === state.dayId), 0);
    const { day, when } = cards[at];
    const repeats = P.workoutGroups(program).find(group => group.includes(day)) ?? [day];
    const others = P.workoutGroups(program).map(([other]) => other).filter(other => !repeats.includes(other) && other.exercises.length);
    const whenOf = other => cards.find(card => card.day === other)?.when ?? other.name;
    const picking = Boolean(state.picker);
    const step = (card, label, arrow) => card ? el('button', { class: 'button', type: 'button', 'data-key': `day-${label}`, 'aria-label': `${label === 'next' ? 'Next' : 'Previous'} day: ${card.day.name}, ${card.when}`,
      onclick: () => go('day', { dayId: card.day.id, replace: true }) }, arrow < 0 ? '‹ ' : null, `${card.short} ${card.day.name}`, arrow > 0 ? ' ›' : null) : el('span');
    const fresh = state.mode === 'new';
    // A program's day is edited from its workout's page, and goes back there (Feel Plan, 2026-12-21). In a new
    // program's setup it is reached from the week, and steps through the days.
    const done = () => back('workout', repeats[0].id);
    const trainsOn = other => {
      const whenNow = whenOf(other);
      return el('select', { 'data-key': `weekday-${other.id}`, 'aria-label': repeats.length > 1 ? `${other.name} on ${whenNow}, trains on` : `${other.name} trains on`,
        onchange: event => moveTo(other, Number(event.target.value)) },
      ...WEEKDAYS.map(([number, , long]) => {
        const holder = program.days.find(another => another.id !== other.id && another.weekday === number);
        // A day of the same workout: swapping with it would change nothing, so it is shown plain and can't be picked.
        if (holder && repeats.includes(holder)) return el('option', { value: String(number), disabled: true }, long);
        const holderWhen = holder ? cards.find(card => card.day === holder)?.when ?? holder.name : '';
        return el('option', { value: String(number), selected: other.weekday === number }, holder ? `${long} (swaps with ${holder.name === other.name ? holderWhen : holder.name})` : long);
      }));
    };
    return [
      fresh ? backLink('Week', 'week') : backLink('Back', 'workout', repeats[0].id),
      heading(day.name),
      el('p', { class: 'program-summary' }, `${when}${day.exercises.length ? ` · ${plural(day.exercises.length, 'exercise')} · ${plural(setsOf(day), 'set')}` : ''}`),
      el('p', { class: 'program-card-muscles' }, shortList(dayMuscles(day), 6)),
      repeats.length > 1 ? el('p', { class: 'program-hint' }, `The same workout on ${listNames.format(repeats.map(whenOf))}. A change here changes each of them.`) : null,
      picking ? pickerPanel(program, day) : null,
      day.exercises.length
        ? el('ol', { class: 'program-exercises' }, ...day.exercises.map((entry, i) => exerciseRow(program, day, entry, i)))
        : picking ? null : el('p', { class: 'program-day-empty' }, 'No exercises yet.'),
      picking ? null : el('div', { class: 'program-day-tools' },
        el('button', { class: `button${day.exercises.length ? '' : ' button-primary'}`, type: 'button', 'data-key': 'add', onclick: () => openPicker(day, 'add') }, 'Add exercise'),
        others.length && !day.exercises.length ? field(`Or copy another day into ${day.name}`, el('select', { onchange: event => {
          if (event.target.value) change(P.copyDay(state.program, event.target.value, day.id), byKey('add'));
        } }, el('option', { value: '' }, 'Choose a day'), ...others.map(other => el('option', { value: other.id }, other.name)))) : null),
      // Every day the workout comes up on can be moved here, since the week shows the workout once.
      program.schedule === 'weekly' ? (repeats.length === 1 ? field('Trains on', trainsOn(day))
        : el('div', { class: 'program-field program-trains' }, el('span', {}, 'Trains on'), ...repeats.map(trainsOn))) : null,
      state.moved ? el('p', { class: 'program-hint', role: 'status' }, state.moved === todayIso()
        ? 'You moved a training day. The new weekdays apply from today, and everything before today stays as it was planned.'
        : `You moved a training day. Today's workout is already settled, so the new weekdays apply from ${longDate(state.moved)}. Everything before then stays as it was planned.`) : null,
      problemList(),
      fresh ? el('div', { class: 'program-day-nav' }, step(cards[at - 1], 'previous', -1), cards[at + 1] ? step(cards[at + 1], 'next', 1)
        : el('button', { class: `button${day.exercises.length ? ' button-primary' : ''}`, type: 'button', 'data-key': 'to-week', onclick: () => back('week') }, 'Back to the week'))
        : el('div', { class: 'program-day-nav' }, el('span'), el('button', { class: 'button', type: 'button', 'data-key': 'done', onclick: done }, 'Done')),
      fresh && !cards[at + 1] ? el('p', { class: 'program-hint' }, 'Start or save the program from the week.') : null,
    ];
  }

  // ---------- saving ----------
  // A program without its skips, as text: what is edited here, for telling whether another tab changed it.
  function template(program) { return JSON.stringify({ ...program, skipped: undefined }); }
  function discard() {
    if (!discardProgramEdits()) return;
    openAddress(state.dayId ? byKey('back') : 'h1');
    say('Changes discarded.');
  }
  // True when the program can be saved. empty: days with nothing on them are allowed (a program not in use).
  // then: what to do about it, added under the list.
  function passes(program, empty, then = null) {
    state.problems = P.check(program).filter(found => !empty || found.code !== 'day-empty').map(found => found.message);
    if (state.problems.length && then) state.problems.push(then);
    if (state.problems.length) render('.program-problems');
    return !state.problems.length;
  }
  async function saving(run) {
    if (savingProgram) return false;
    savingProgram = true;
    main.setAttribute('aria-busy', 'true');
    main.inert = true;
    let failed = null;
    try { await run(); } catch (error) { failed = failure(error); }
    savingProgram = false;
    main.inert = false;
    main.removeAttribute('aria-busy');
    if (failed) problem(failed);
    return !failed;
  }

  // Save changes: to the program in use, from the next workout on, or to a saved one. The page stays where it is.
  async function commitProgram() {
    const saved = state.mode === 'saved';
    if (!passes(state.program, saved)) return;
    let latest = state.program;
    const done = await saving(async () => {
      if (saved) return storage.storeProgram(latest, state.opened);
      const snapshot = storage.programSnapshot();
      const stored = storage.readProgram();
      // A skip on Home can coexist with an edit here. A replaced or altered template cannot.
      if (!stored || template(stored) !== state.original) throw new Error('program-changed');
      if (Array.isArray(stored.skipped)) latest = { ...latest, skipped: stored.skipped };
      latest = P.settleMove(latest, todayIso(), inHand());
      await storage.saveProgramAndUnit(latest, latest.unit, snapshot);
    });
    if (!done) return;
    // You stay where you were: the same scroll, the same exercise open, focus on what was being changed. The save bar
    // goes, so from its button focus goes to the open exercise, or to the title.
    const { scrollY } = window;
    const key = state.openExercise ? `${state.openExercise}-open` : state.manageOpen && state.step === 'week' ? 'manage' : state.step === 'day' ? 'back' : null;
    load(latest, state.mode);
    render();
    (key ? main.querySelector(byKey(key)) : main.querySelector('h1'))?.focus({ preventScroll: true });
    window.scrollTo(0, scrollY);
    say(saved ? 'Saved.' : 'Saved. Changes apply from your next workout.');
  }

  // A new program comes into use now. The one in use until then is saved with its place.
  async function startProgram() {
    if (!passes(state.program, false)) return;
    if (await blocked('You can save this program for later now, and swap to it then.')) return;
    if (!await sureToSwap(state.program, 'Start')) return;
    const started = await saving(async () => {
      if (storage.programSnapshot() !== state.originalSnapshot) {
        // A skip or an edit of the program in use since setup began is fine: that program is put aside as it is now.
        // A program swapped in meanwhile is not the one this was asked about.
        const before = JSON.parse(state.originalSnapshot ?? 'null')?.id ?? null;
        if ((storage.readProgram()?.id ?? null) !== before) throw new Error('program-changed');
      }
      await storage.saveProgramAndUnit(state.program, state.program.unit, storage.programSnapshot());
      writeCoachAnswer();
    });
    if (!started) return;
    setProgramDirty(false);
    // The setup is over. Back from Home comes to the program, also when the browser kept this page as it was (pageshow).
    setupOver = true;
    Object.assign(state, { step: 'list', mode: null, program: null, dayId: null });
    history.replaceState({ ...entryOf(), inside: Boolean(history.state?.inside) }, '', 'program.html');
    location.href = 'index.html';
  }
  // The answer to the coach question, written only now that the program is saved, so setup left halfway changes
  // nothing, and only if it was answered in this setup.
  function writeCoachAnswer() {
    if (state.coach === null) return;
    try {
      if (!storage.setCoach(state.coach)) console.warn('The coach setting could not be saved.');
    } catch (error) {
      console.warn('The coach setting could not be saved.', error);
    }
  }
  // Saves a new program beside the one in use. Days may still be empty: they can be filled in later.
  async function saveForLater() {
    if (!passes(state.program, true)) return;
    const kept = P.pause(state.program, todayIso(), [], { unstarted: true });
    if (!await saving(() => storage.storeProgram(kept))) return;
    setProgramDirty(false);
    setupOver = true;
    go('list', { replace: true });
    say(`${kept.name} was saved. Open it to swap to it.`);
  }

  function loadCatalog() {
    try {
      const exercises = window.loadExerciseCatalog();
      muscleSections = exercises.sections.filter(section => section.id !== 'movement-action');
      for (const exercise of exercises) {
        catalog.set(exercise.id, exercise);
        for (const tag of exercise.tags) if (tag.key.startsWith('muscle-group:')) muscleLabels.set(tag.key.slice('muscle-group:'.length), tag.label);
      }
      catalogFailed = !catalog.size;
    } catch {
      catalogFailed = true;
    }
  }

  loadCatalog();
  openAddress(null, false);
  // Saved or swapped in another tab, or the page is back from the browser's cache: what is shown is read again, unless
  // there are changes here that aren't saved. Saving those says so if the program changed underneath.
  const reread = () => {
    if (programDirty || savingProgram || document.querySelector('dialog[open]')) return;
    if (state.step === 'list' || (state.mode !== 'new' && state.mode)) {
      const key = document.activeElement?.dataset?.key;
      openAddress(key ? byKey(key) : null, false);
    }
  };
  window.addEventListener('storage', event => { if (storage.isWorkoutChange(event)) reread(); });
  window.addEventListener('pageshow', event => { if (event.persisted) reread(); });
})();
