// Program setup and the template builder (program.html). The rules are in program.js. This file only draws them.
// Steps: split (by how often a muscle is trained, or Custom), schedule, the short questions, then the builder.
// With a program already saved, the page opens on the builder: "Edit program".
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
  const state = {
    step: 'split', editing: false, replacing: false, problems: [],
    frequency: 3, splitId: 'full-body-3',
    custom: { name: '', schedule: 'weekly', days: [{ name: '', muscles: [], restAfter: 0 }, { name: '', muscles: [], restAfter: 0 }] },
    own: false, weekdays: [1, 3, 5], startDate: todayIso(),
    unit, repRange: [8, 12], customRange: false, usualEffort: 1, steps: stepsFor(unit),
    program: null, picker: null, openSettings: new Set(), moved: null, unitNote: null, original: null, originalSnapshot,
    // The coach question in step 3. Until it is answered in this setup it shows the stored switch, read again on
    // every drawing, and nothing is written: a stale value can never overwrite a switch turned elsewhere.
    // Only an answer given here is written, when the new program is saved.
    coach: null,
    brokenProgram: false,
    setsOpen: false,   // the builder's Sets per muscle list, open or closed across redraws
  };
  let programDirty = false;
  let savingProgram = false;

  function warnBeforeLeaving(event) {
    event.preventDefault();
    event.returnValue = true;
  }

  function setProgramDirty(dirty) {
    if (programDirty === dirty) return;
    programDirty = dirty;
    if (dirty) window.addEventListener('beforeunload', warnBeforeLeaving);
    else window.removeEventListener('beforeunload', warnBeforeLeaving);
  }

  function discardProgramEdits() {
    if (programDirty && !confirm('Discard the changes you have made on this page?')) return false;
    setProgramDirty(false);
    return true;
  }

  main.addEventListener('input', event => {
    if (state.step !== 'builder' || event.target.closest('.program-exercise-settings')) setProgramDirty(true);
  });

  function stepsFor(chosenUnit) {
    const value = P.defaults(chosenUnit).steps.barbell.value;
    return { barbell: value, dumbbell: value, smith: value };
  }
  const preset = () => P.splits.find(split => split.id === state.splitId);
  const isCustom = () => state.splitId === 'custom';
  const dayCount = () => isCustom() ? state.custom.days.length : preset().days.length;
  const baseSchedule = () => isCustom() ? state.custom.schedule : preset().schedule;

  function render(focus) {
    const steps = { split: splitStep, schedule: scheduleStep, questions: questionsStep, builder: builderStep, confirm: confirmStep };
    // A stored program that fails its check opens setup: its Coach section (switch and export) shows on the first step.
    const coachToo = state.step === 'split' && state.brokenProgram ? [coachSection()] : [];
    main.replaceChildren(...steps[state.step]().flat().filter(Boolean), ...coachToo);
    const target = focus ? main.querySelector(focus) : null;
    // A button that has just been turned off can't take focus, so it goes to the next one in its row.
    const usable = target?.disabled ? target.closest('.program-exercise-actions')?.querySelector('button:not(:disabled)') : target;
    if (usable) usable.focus();
  }
  const stepOrder = ['split', 'schedule', 'questions', 'builder', 'confirm'];
  function go(step) {
    if (step !== 'split') setProgramDirty(true);
    const forward = stepOrder.indexOf(step) >= stepOrder.indexOf(state.step);
    state.step = step;
    state.problems = [];
    state.picker = null;
    render('h1');
    // A new step slides in from the side it comes from (P8; review D1-1 S7): from the right going on, from the left
    // going back. Only a change of step moves, not a redraw inside one; styles.css runs it only without reduced motion.
    for (const child of main.children) {
      child.style.setProperty('--swap-from', forward ? '16px' : '-16px');
      child.classList.add('swap-in');
    }
    window.scrollTo(0, 0);
  }
  const heading = (text, count) => [count ? el('p', { class: 'program-step-count' }, `Step ${count} of 4`) : null, el('h1', { tabindex: '-1' }, text)];
  const problemList = () => state.problems.length
    ? el('ul', { class: 'program-problems', role: 'alert', tabindex: '-1' }, ...[...new Set(state.problems)].map(message => el('li', {}, message))) : null;
  const actions = (...buttons) => el('div', { class: 'program-actions' }, ...buttons);
  const primary = (label, onclick) => el('button', { class: 'button button-primary', type: 'button', onclick }, label);
  const quiet = (label, onclick, key) => el('button', { class: 'button button-quiet', type: 'button', onclick, 'data-key': key }, label);

  // ---------- the coach (moved here from Home on 2026-12-03, the owner's direction) ----------
  // Off unless turned on. Its switch and its log stay in this browser and are not in a backup. A new program asks
  // in step 3 and writes the answer when the program is saved; an existing program has a Coach section in the
  // builder that saves at once. The coach only acts in program workouts, so without a program there is no switch.
  const coachChoices = (on, pick) => {
    const choice = (value, label, detail) => el('label', { class: 'program-split-option' },
      el('input', { type: 'radio', name: 'coach-mode', value, checked: on === (value === 'on'), 'data-key': `coach-${value}`, onchange: () => pick(value) }),
      el('span', { class: 'program-split-copy' }, el('span', { class: 'program-split-name' }, label), el('span', { class: 'program-split-detail' }, detail)));
    return el('fieldset', { class: 'program-split-picker program-coach-modes' }, el('legend', {}, 'Coaching'),
      choice('off', 'Off', 'The progression rules set every target.'),
      choice('on', 'On-device coach', 'It looks at how your last sessions went, on this device.'));
  };
  const coachNotice = () => el('div', { class: 'program-coach-notice' },
    el('p', {}, 'By itself, the coach can only change a target in three ways: one step lighter, one more rep at the same weight, or one step heavier early when every set was easy. Each change says why, with a button to use the rule\'s target instead.'),
    el('p', {}, 'A back-off, a swap or a wider rep range it only asks about. Nothing is sent anywhere.'));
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
      el('div', { class: 'program-coach-actions' },
        el('button', { class: 'button', type: 'button', 'data-coach-export': true, 'data-key': 'coach-export', disabled: !logged, onclick: downloadCoachLog }, 'Export coach log'),
        el('span', { class: 'program-hint' }, logged ? `${cardCount(logged)} logged, newest 500 kept.` : 'No cards logged yet.')),
      el('p', { class: 'program-coach-status', role: 'status' }, coachMessage));
  }
  // The Coach section is updated in place (its switch, Export button, count and status line), so the builder around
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
      el('p', { class: 'program-lead' }, 'First pick how often you want to train each muscle. The splits for that are listed underneath.'),
      tabs,
      isCustom() ? customEditor() : el('fieldset', { class: 'program-split-picker' },
        el('legend', {}, `Each muscle about ${state.frequency}× a week`), ...options),
      problemList(),
      actions(primary('Continue', () => {
        if (state.weekdays.length !== dayCount()) state.weekdays = P.defaultWeekdays(dayCount());
        go('schedule');
      }), state.replacing ? quiet('Back to current program', () => {
        if (discardProgramEdits()) location.reload();
      }) : el('a', { class: 'button button-quiet', href: 'index.html' }, 'Skip for now')),
    ];
  }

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
      el('p', { class: 'program-lead' }, 'Name your own days and pick what each one trains. After that it works like any other split.'),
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
      }), quiet('Back', () => go('split'))),
    ];
  }

  // ---------- step 3: the short questions ----------
  function questionsStep() {
    const question = (title, ...content) => el('div', { class: 'program-question' }, el('h2', {}, title), ...content);
    const sameRange = range => !state.customRange && range[0] === state.repRange[0] && range[1] === state.repRange[1];
    const number = (value, onchange, label) => el('input', { type: 'number', inputmode: 'decimal', min: '0', step: 'any', value: String(value), 'aria-label': label, onchange });
    const jump = (kind, label) => el('label', { class: 'program-field' }, el('span', {}, label),
      el('span', { class: 'program-inline' }, number(state.steps[kind], event => { state.steps[kind] = Number(event.target.value); }, `${label}, in ${state.unit}`), state.unit));
    return [
      heading('A few quick questions', 3),
      el('p', { class: 'program-lead' }, 'Each one starts on a sensible answer, so you can go straight on.'),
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
        ...[0, 1, 2, 3, 4].map(rir => toggle(rir === 4 ? '4+' : String(rir), state.usualEffort === rir, () => { state.usualEffort = rir; render(byKey(`effort-${rir}`)); }, `effort-${rir}`))),
      el('p', { class: 'program-hint' }, 'We recommend stopping 0–2 reps short of failure. This is what the app assumes for a set you don\'t rate.')),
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
        go('builder');
      }), quiet('Back', () => go('schedule'))),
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
    if (!old) return fresh;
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

  // ---------- step 4: the builder ----------
  function scheduleLine(program, slots) {
    const places = slots.map(slot => String(program.days.indexOf(slot) + 1));
    const place = slots.length === 1 ? `Workout ${places[0]} of ${program.days.length}` : `Workouts ${listNames.format(places)} of ${program.days.length}`;
    return program.schedule === 'rotation' ? `${place} in the rotation` : `${place}, in order, whenever you train`;
  }
  const change = (program, focus) => {
    if (program !== state.program) setProgramDirty(true);
    state.program = program;
    state.problems = [];
    render(focus);
  };
  const defaultStep = program => ({ ...P.defaults(program.unit).steps.barbell });

  function addToDay(program, day, exerciseId) {
    const { step, guessed } = E.startingStep(program, exerciseName(exerciseId));
    // A machine or cable starts on a guess, so its settings open for you to set the real jump.
    if (guessed && !program.exercises[exerciseId]) state.openSettings.add(`${day.id}--${exerciseId}`);
    return P.addExercise(program, day.id, exerciseId, { step });
  }
  // The whole-split swap: the new exercise takes the old one's place on every day that has it.
  function swapIn(program, day, fromId, toId) {
    const { step, guessed } = E.startingStep(program, exerciseName(toId));
    if (guessed && !program.exercises[toId]) state.openSettings.add(`${day.id}--${toId}`);
    return P.replaceExercise(program, fromId, toId, { step });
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
      if (state.editing && stored?.id === current.id && Array.isArray(stored.skipped)) current = { ...current, skipped: stored.skipped };
    } catch { /* with nothing to read, the move applies from today */ }
    let moved = P.moveDay(current, day.id, weekday, todayIso(), workouts);
    // A program that isn't saved yet has no history to keep, so its days simply have their new weekdays.
    if (!state.editing) moved = (({ earlier, ...rest }) => rest)(moved);
    state.moved = moved.earlier?.at(-1)?.until ?? null;
    state.weekdays = moved.days.map(other => other.weekday);
    change(moved, byKey(`weekday-${day.id}`));
  }

  function exerciseRow(program, day, entry, index) {
    const id = entry.exerciseId;
    const name = exerciseName(id);
    const own = program.exercises[id] ?? {};
    const range = Array.isArray(own.repRange) ? own.repRange : program.repRange;
    const key = `${day.id}--${id}`;
    const perDumbbell = equipmentOf(id) === 'dumbbell';
    const jumpText = own.step === null ? 'bodyweight' : own.step ? `${own.step.value} ${own.step.unit} jumps${perDumbbell ? ' per dumbbell' : ''}` : 'jump not set';
    const icon = (symbol, label, disabled, run, part) => el('button', { class: 'button', type: 'button', 'aria-label': label, disabled, 'data-key': `${key}-${part}`,
      onclick: () => change(run(state.program), byKey(`${key}-${part}`)) }, symbol);
    const whole = value => Number.isInteger(Number(value)) ? Number(value) : NaN;
    const quietly = (event, changes) => {
      setProgramDirty(true);
      state.program = P.setExercise(state.program, id, changes(event.target.closest('details')));
      // The list of problems is about the program as it was, so it goes until the next check.
      state.problems = [];
      main.querySelector('.program-problems')?.remove();
      // The settings belong to the exercise, so every day that has it shows the change.
      const now = state.program.exercises[id];
      for (const row of main.querySelectorAll('.program-exercise')) {
        if (row.dataset.exercise !== id) continue;
        const sets = Number(row.dataset.sets);
        row.querySelector('.program-exercise-detail').textContent = `${sets} ${sets === 1 ? 'set' : 'sets'} · ${now.repRange[0]}–${now.repRange[1]} reps · ${now.step === null ? 'bodyweight' : `${now.step.value} ${now.step.unit} jumps${perDumbbell ? ' per dumbbell' : ''}`}`;
        for (const [selector, value] of [['[data-reps="from"]', now.repRange[0]], ['[data-reps="to"]', now.repRange[1]], ['[data-jump]', now.step?.value]]) {
          const input = row.querySelector(selector);
          if (input && input !== event.target && Number.isFinite(value)) input.value = String(value);
        }
        for (const button of row.querySelectorAll('[data-stack]')) button.setAttribute('aria-pressed', String(Number(button.dataset.stack) === now.step?.value));
      }
    };
    // A machine, a plate-loaded machine or a cable: how much its weight goes up by, as one-tap answers (asked for in
    // the Template Builder note). A plate-loaded machine offers pairs of plates.
    const kind = equipmentOf(id);
    const stack = E.hasStack(kind) && own.step !== null;
    const stackChoices = stack ? [el('p', { class: 'program-muscle-label', id: `${key}-stack` }, E.jumpQuestion(kind)),
      el('div', { class: 'program-chips', role: 'group', 'aria-labelledby': `${key}-stack` }, ...E.jumpsFor(kind, program.unit).map(value =>
        el('button', { class: 'button', type: 'button', 'aria-pressed': String(own.step?.value === value), 'data-stack': String(value), 'data-key': `${key}-stack-${value}`,
          onclick: () => change(P.setExercise(state.program, id, { step: { value, unit: program.unit } }), byKey(`${key}-stack-${value}`)) }, `${value} ${program.unit}`)))] : [];
    const bothReps = details => ({ repRange: [whole(details.querySelector('[data-reps="from"]').value), whole(details.querySelector('[data-reps="to"]').value)] });
    const settings = el('details', { class: 'program-exercise-settings', open: state.openSettings.has(key),
      ontoggle: event => { if (event.target.open) state.openSettings.add(key); else state.openSettings.delete(key); } },
    el('summary', { 'data-key': `${key}-settings` }, `Reps and weight jump for ${name}`),
    el('p', { class: 'program-inline program-field' },
      el('input', { type: 'number', inputmode: 'numeric', min: '1', step: '1', value: String(range[0]), 'aria-label': `Fewest reps for ${name}`, 'data-reps': 'from',
        onchange: event => quietly(event, bothReps) }), 'to',
      el('input', { type: 'number', inputmode: 'numeric', min: '1', step: '1', value: String(range[1]), 'aria-label': `Most reps for ${name}`, 'data-reps': 'to',
        onchange: event => quietly(event, bothReps) }), 'reps'),
    ...stackChoices,
    own.step === null ? null : el('label', { class: 'program-field' }, el('span', {}, stack ? 'Or type your own' : perDumbbell ? 'Weight jump per dumbbell' : 'Smallest weight jump'),
      el('span', { class: 'program-inline' }, el('input', { type: 'number', inputmode: 'decimal', min: '0', step: 'any', value: String(own.step?.value ?? ''), 'data-jump': '',
        onchange: event => quietly(event, () => ({ step: { value: Number(event.target.value), unit: program.unit } })) }), program.unit)),
    el('label', { class: 'program-check' }, el('input', { type: 'checkbox', checked: own.step === null, 'data-key': `${key}-bodyweight`,
      onchange: event => change(P.setExercise(state.program, id, { step: event.target.checked ? null : defaultStep(program) }), byKey(`${key}-bodyweight`)) }), 'Bodyweight, with no weight to add'),
    el('p', { class: 'program-hint' }, 'These belong to the exercise, so they are the same on every day that has it.'));
    return el('li', { class: 'program-exercise', 'data-exercise': id, 'data-sets': String(entry.sets) },
      el('div', { class: 'program-exercise-row' },
        el('div', { class: 'program-exercise-main' },
          el('span', { class: 'program-exercise-name' }, name),
          el('span', { class: 'program-exercise-detail' }, `${entry.sets} ${entry.sets === 1 ? 'set' : 'sets'} · ${range[0]}–${range[1]} reps · ${jumpText}`)),
        el('div', { class: 'program-exercise-actions' },
          icon('−', `One set fewer of ${name}`, entry.sets <= 1, latest => P.setSets(latest, day.id, id, entry.sets - 1), 'fewer'),
          icon('+', `One more set of ${name}`, entry.sets >= 20, latest => P.setSets(latest, day.id, id, entry.sets + 1), 'more'),
          icon('↑', `Move ${name} up`, index === 0, latest => P.moveExercise(latest, day.id, id, index - 1), 'up'),
          icon('↓', `Move ${name} down`, index === day.exercises.length - 1, latest => P.moveExercise(latest, day.id, id, index + 1), 'down'),
          el('button', { class: 'button button-quiet', type: 'button', 'aria-label': `Remove ${name} from ${day.name}`,
            onclick: () => change(P.removeExercise(state.program, day.id, id), byKey(`add-${day.id}`)) }, 'Remove'),
          el('button', { class: 'button button-quiet', type: 'button', 'aria-label': `Swap ${name} for another exercise, on every day that has it`, 'data-key': `${key}-swap`,
            onclick: () => openPicker(day, `${key}-swap`, id) }, 'Swap'))),
      settings);
  }

  // swapFrom: the exercise being swapped out. The picker then starts on its main muscles, so the nearest matches come first.
  function openPicker(day, origin, swapFrom = null) {
    const mainMuscles = (catalog.get(swapFrom)?.tags ?? []).filter(tag => tag.key.startsWith('muscle-group:') && tag.muscleRole !== 'secondary').map(tag => tag.key.slice('muscle-group:'.length));
    state.picker = {
      dayId: day.id, muscle: mainMuscles.length ? 'similar' : '', mainMuscles, query: '',
      equipment: '', resultsOpen: Boolean(swapFrom), origin, swapFrom,
    };
    render(byKey('picker-search'));
  }
  function closePicker() {
    const { origin } = state.picker;
    state.picker = null;
    render(byKey(origin));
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
      change(swapped, byKey(`${day.id}--${exercise.id}-swap`));
    };
    const result = exercise => {
      const added = !swapFrom && day.exercises.some(entry => entry.exerciseId === exercise.id);
      return el('li', {}, el('button', { class: 'program-picker-result', type: 'button', 'aria-disabled': String(added), 'data-key': `pick-${exercise.id}`,
        onclick: () => { if (!added) pick(exercise); } },
      el('span', { class: 'program-exercise-main' }, el('span', { class: 'program-exercise-name' }, exercise.name), el('span', { class: 'program-exercise-detail' }, exercise.muscles)),
      el('span', { class: 'program-picker-add' }, added ? 'Added' : swapFrom ? 'Swap in' : 'Add')));
    };
    const fill = (showResults = false) => {
      const words = plain(picker.query);
      const chosen = picker.muscle === 'similar' ? picker.mainMuscles : picker.muscle ? [picker.muscle] : [];
      const pool = [...catalog.values()].filter(exercise => exercise.id !== swapFrom && plain(exercise.name).includes(words) && (!picker.equipment || equipmentOf(exercise.id) === picker.equipment));
      const main = chosen.length ? pool.filter(exercise => chosen.some(muscle => works(exercise, muscle, true))) : pool;
      const also = chosen.length ? pool.filter(exercise => !main.includes(exercise) && chosen.some(muscle => works(exercise, muscle, false))) : [];
      const group = (title, list) => list.length ? [title ? el('h4', { class: 'program-picker-group' }, title) : null, el('ul', { class: 'program-picker-results' }, ...list.map(result))] : [];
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
      el('h3', {}, title),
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

  function daySection(program, slots) {
    const [day] = slots;
    const picking = state.picker?.dayId === day.id;
    const others = P.workoutGroups(program).map(([other]) => other).filter(other => other.id !== day.id && other.exercises.length);
    const headingId = `day-${day.id}`;
    const weekdayPicker = (slot, index) => field(slots.length === 1 ? 'Trains on' : `Training day ${index + 1}`,
      el('select', { 'data-key': `weekday-${slot.id}`, 'aria-label': slots.length === 1 ? `${day.name} trains on` :
        `${day.name} training day ${index + 1}`, onchange: event => moveTo(slot, Number(event.target.value)) },
        ...WEEKDAYS.map(([number, , long]) => {
          const holder = program.days.find(other => other.id !== slot.id && other.weekday === number);
          return el('option', { value: String(number), selected: slot.weekday === number },
            holder ? `${long} (swaps with ${holder.name === day.name ? weekdayName(slot.weekday) : holder.name})` : long);
        })));
    return el('section', { class: 'program-day', 'aria-labelledby': headingId },
      el('h2', { id: headingId }, day.name),
      program.schedule === 'weekly'
        ? el('div', { class: 'program-day-schedule program-day-weekdays' }, ...slots.map(weekdayPicker))
        : el('p', { class: 'program-day-schedule' }, scheduleLine(program, slots)),
      picking ? pickerPanel(program, day) : null,
      day.exercises.length
        ? el('ol', { class: 'program-exercises' }, ...day.exercises.map((entry, i) => exerciseRow(program, day, entry, i)))
        : el('p', { class: 'program-day-empty' }, 'No exercises yet.'),
      el('div', { class: 'program-day-tools' },
        picking ? null : el('button', { class: 'button', type: 'button', 'data-key': `add-${day.id}`, onclick: () => openPicker(day, `add-${day.id}`) }, 'Add exercise'),
        others.length && !day.exercises.length ? field(`Or copy another day into ${day.name}`, el('select', { onchange: event => {
          if (event.target.value) change(P.copyDay(state.program, event.target.value, day.id), byKey(`add-${day.id}`));
        } }, el('option', { value: '' }, 'Choose a day'), ...others.map(other => el('option', { value: other.id }, other.name)))) : null));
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

  // Sets per muscle for the whole program (added 2026-12-05; Programs - Template Builder, "Consider"), counted by
  // weeklySets.planSets: whole sets where a muscle is a main muscle, helper sets beside them, never added in. The words
  // are weeklySets.planText: muscles the days are meant to train with no sets at all (amber, the one warning), muscles
  // only helped (plain text, information). Shown once a day has an exercise.
  function setsCheck(program) {
    if (catalogFailed || !window.weeklySets || !program.days.some(day => day.exercises.length)) return null;
    const W = window.weeklySets;
    const counted = W.planSets(program, [...catalog.values()]);
    const words = W.planText(counted);
    return el('section', { class: 'program-sets', 'aria-labelledby': 'program-sets-title', 'data-sets-check': '' },
      el('h2', { id: 'program-sets-title' }, 'Sets per muscle'),
      el('p', { class: 'program-hint', 'data-sets-lead': '' }, words.lead),
      words.noSets ? el('p', { class: 'program-sets-missing', 'data-sets-none': '' }, words.noSets) : null,
      words.helperOnly ? el('p', { class: 'program-sets-note', 'data-sets-helper': '' }, words.helperOnly) : null,
      words.done ? el('p', { class: 'program-sets-note', 'data-sets-done': '' }, words.done) : null,
      counted.unknown ? el('p', { class: 'program-hint' }, `${counted.unknown} ${counted.unknown === 1 ? 'set is' : 'sets are'} of exercises the library here doesn't list, so ${counted.unknown === 1 ? 'it isn\'t' : 'they aren\'t'} counted for a muscle.`) : null,
      el('details', { class: 'program-sets-details', open: state.setsOpen, ontoggle: event => { state.setsOpen = event.target.open; } },
        el('summary', { 'data-key': 'sets-check' }, `Sets for each muscle (${counted.muscles.length})`),
        el('ul', { class: 'program-sets-list' }, ...counted.muscles.map(muscle => {
          const words = W.rowText(muscle);
          return el('li', { 'data-muscle': muscle.key.slice('muscle-group:'.length), class: muscle.primarySets ? null : 'program-sets-none' },
            el('span', { class: 'program-sets-name' }, muscle.label), ' ',
            el('span', { class: 'program-sets-count' }, el('strong', {}, words.headline), words.detail ? [' ', el('span', {}, words.detail)] : null));
        }))));
  }

  // A program without its skips, as text: what the builder edits, for telling whether another tab changed it.
  const template = program => JSON.stringify({ ...program, skipped: undefined });
  const reviewLabel = program => program.schedule === 'weekly' ? 'Check your week' : 'Check your plan';

  // Saves the program and goes Home.
  async function commitProgram() {
    if (savingProgram) return;
    let latest = state.program;
    state.problems = P.check(latest).map(problem => problem.message);
    if (state.problems.length) return render('.program-problems');

    savingProgram = true;
    main.setAttribute('aria-busy', 'true');
    main.inert = true;
    try {
      const snapshot = storage.programSnapshot();
      const stored = storage.readProgram();
      // A skip on Home can coexist with a builder edit. A replaced or altered template cannot.
      if (snapshot !== state.originalSnapshot && (!stored || template(stored) !== state.original)) {
        throw new Error('program-changed');
      }
      if (state.editing) {
        if (!stored || template(stored) !== state.original) throw new Error('program-changed');
        if (Array.isArray(stored.skipped)) latest = { ...latest, skipped: stored.skipped };
        latest = P.settleMove(latest, todayIso(), inHand());
      }
      await storage.saveProgramAndUnit(latest, latest.unit, snapshot);
      // A new program's answer to the coach question, written only now that the program is saved, so setup left
      // halfway changes nothing, and only if it was answered in this setup.
      if (!state.editing && state.coach !== null) {
        try {
          if (!storage.setCoach(state.coach)) console.warn('The coach setting could not be saved.');
        } catch (error) {
          console.warn('The coach setting could not be saved.', error);
        }
      }
    } catch (error) {
      const messages = {
        'program-changed': 'Your program changed while this page was open. Reload the page to edit the latest version.',
        'unfinished-program-workout': 'Finish or discard your current program workout before starting a different program.',
      };
      state.problems = [messages[error.message] ?? 'The program could not be saved in this browser.'];
    } finally {
      savingProgram = false;
      main.inert = false;
      main.removeAttribute('aria-busy');
    }
    if (state.problems.length) return render('.program-problems');
    state.original = template(latest);
    setProgramDirty(false);
    location.href = 'index.html';
  }

  function builderStep() {
    const program = state.program;
    // A new program is shown whole before it starts. An edit is saved straight away.
    const save = () => {
      state.problems = P.check(state.program).map(problem => problem.message);
      if (state.problems.length) return render('.program-problems');
      if (state.editing) return commitProgram();
      go('confirm');
    };
    return [
      heading(state.editing ? 'Edit program' : 'Build your workouts', state.editing ? null : 4),
      el('p', { class: 'program-lead' }, state.editing
        ? `${program.name}. Changes apply from your next workout. Your saved workouts stay as they are.`
        : `${program.name}. Add exercises to each workout.`),
      state.moved ? el('p', { class: 'program-hint', role: 'status' }, state.moved === todayIso()
        ? 'You moved a training day. The new weekdays apply from today, and everything before today stays as it was planned.'
        : `You moved a training day. Today's workout is already settled, so the new weekdays apply from ${longDate(state.moved)}. Everything before then stays as it was planned.`) : null,
      state.unitNote ? el('p', { class: 'program-hint', role: 'status' }, `You changed to ${state.unitNote}, so each exercise's weight jump was set again. Check the ones you had changed.`) : null,
      workoutMode(program),
      ...P.workoutGroups(program).map(slots => daySection(program, slots)),
      setsCheck(program),
      problemList(),
      actions(primary(state.editing ? 'Save changes' : reviewLabel(program), save),
        state.editing ? quiet('Cancel', () => {
          if (discardProgramEdits()) location.href = 'index.html';
        }) : quiet('Back', () => go('questions')),
        state.editing ? quiet('Choose a different split', () => {
          if (!discardProgramEdits()) return;
          state.editing = false;
          state.replacing = true;
          state.program = null;
          go('split');
        }) : null),
      state.editing ? coachSection() : null,
    ];
  }

  // The last look before a new program starts: every day of the week or the rotation, with what is on it.
  function confirmStep() {
    const program = state.program;
    const exercisesOf = day => el('ul', { class: 'program-week-list' }, ...day.exercises.map(entry => {
      const own = program.exercises[entry.exerciseId];
      return el('li', {}, el('span', { class: 'program-exercise-name' }, exerciseName(entry.exerciseId)),
        el('span', { class: 'program-exercise-detail' }, `${entry.sets} ${entry.sets === 1 ? 'set' : 'sets'} · ${own.repRange[0]}–${own.repRange[1]} reps`));
    }));
    const block = (when, day) => day
      ? el('section', { class: 'program-week-day' }, el('h2', {}, `${when} · ${day.name}`), exercisesOf(day))
      : el('p', { class: 'program-week-rest' }, `${when} · Rest`);
    const byId = id => program.days.find(day => day.id === id);
    const blocks = program.schedule === 'weekly' ? WEEKDAYS.map(([number, , long]) => block(long, program.days.find(day => day.weekday === number)))
      : program.schedule === 'rotation' ? program.cycle.map((id, i) => block(`Day ${i + 1}`, id === null ? null : byId(id)))
        : program.days.map((day, i) => block(`Workout ${i + 1}`, day));
    const dated = program.schedule !== 'flexible';
    const start = dated ? P.agenda({ program, date: program.startDate }) : null;
    const first = start?.open ?? start?.next;
    const repeats = program.schedule === 'weekly' ? 'Repeats each week.' : `Repeats every ${program.cycle?.length} days.`;
    const timing = dated ? repeats : 'Your workouts follow this order whenever you train.';
    return [
      heading(reviewLabel(program)),
      el('p', { class: 'program-lead' }, `${program.name}. ${timing}`),
      first ? el('p', { class: 'program-hint' }, `First workout is ${first.name} on ${longDate(first.date)}.`) : null,
      first?.date < todayIso() ? el('p', { class: 'program-hint' }, 'Workouts scheduled before today stay pending until you do or skip them.') : null,
      ...blocks,
      problemList(),
      actions(primary('Start program', commitProgram), quiet('Back to the builder', () => go('builder'))),
    ];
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

  const saved = storage.readProgram();
  state.original = saved ? template(saved) : null;
  if (saved && !P.check(saved).some(problem => problem.code !== 'day-empty')) {
    Object.assign(state, { program: saved, editing: true, step: 'builder', unit: saved.unit });
  } else if (saved) {
    // A saved program that no longer passes its check opens setup; its coach switch and log stay reachable there.
    state.brokenProgram = true;
  }
  loadCatalog();
  render();
})();
