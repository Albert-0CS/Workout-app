// The logger's pop-ups and the Add exercise list, drawn (moved out of workout.js on 2026-12-09, run D2; the showcase
// review's item 16). workout.js keeps the workout itself, its saves and every decision about it; this file only draws:
//   workoutSheets.create(ctx) gives { draw, alert, drawPicker } for the exercise pop-up (dialog#exercise-sheet):
//     a Done exercise (its sets to change, add or delete, its note, last time), an Up next exercise (today's target or
//     last time, Swap with current exercise), the open exercise's ⋯ menu, and "Why this target" (2026-12-09).
//   workoutSheets.pickerLists(...) is pure: which exercises Add exercise (or a swap) lists, in which groups.
// ctx is the logger's side of the contract (see workout.js, sheetContext): what the pop-up shows (draft, view, unit,
// bests), how names and sets are worded, and the actions, which all run in workout.js (saves, moves, focus).
(root => {
  'use strict';

  // ---------- what Add exercise lists (pure) ----------
  // catalog: the library's exercises ({ id, name, tags }). query: the typed words, trimmed and lowercased. inWorkout:
  // a Set of ids already in the workout. workouts: finished workouts, oldest first. swap: null, or { fromId, stall }
  // while a swap waits for its exercise; fromTags: that exercise's tags. found(exercise, query): the shared search.
  // Gives { groups: [{ title, exercises }], empty: the line to show when nothing is listed, or null }.
  function pickerLists({ catalog, query, inWorkout, workouts, swap = null, fromTags = [], found }) {
    const available = catalog.filter(exercise => !inWorkout.has(exercise.id) && found(exercise, query));
    if (swap) {
      const isMain = tag => tag.key.startsWith('muscle-group:') && tag.muscleRole !== 'secondary';
      const mains = new Set(fromTags.filter(isMain).map(tag => tag.key));
      const fits = exercise => (exercise.tags ?? []).some(tag => isMain(tag) && mains.has(tag.key));
      const same = available.filter(fits);
      // A stall suggests another exercise for the same main muscle (decided 2026-11-25), so only those are listed
      // when the library has any. The Swap exercise button lists everything.
      const onlySame = swap.stall && catalog.some(exercise => !inWorkout.has(exercise.id) && fits(exercise));
      const others = onlySame ? [] : available.filter(exercise => !same.includes(exercise));
      const groups = [...(same.length ? [{ title: 'Same main muscle', exercises: same }] : []),
        ...(others.length ? [{ title: same.length ? 'Other exercises' : 'Exercise library', exercises: others }] : [])];
      return { groups, empty: groups.length ? null : 'No exercises match your search.' };
    }
    const recent = new Set();
    if (!query) {
      for (const workout of [...workouts].reverse()) {
        for (const exercise of workout.exercises) recent.add(exercise.exerciseId);
        if ([...recent].filter(id => !inWorkout.has(id)).length >= 4) break;
      }
    }
    const recentMatches = [...recent].map(id => available.find(exercise => exercise.id === id)).filter(Boolean).slice(0, 4);
    const recentIds = new Set(recentMatches.map(exercise => exercise.id));
    const otherMatches = available.filter(exercise => !recentIds.has(exercise.id));
    const groups = [...(recentMatches.length ? [{ title: 'Recent exercises', exercises: recentMatches }] : []),
      ...(otherMatches.length ? [{ title: query ? 'Search results' : 'Exercise library', exercises: otherMatches }] : [])];
    return { groups, empty: available.length ? null : query ? 'No exercises match your search.' : 'All library exercises are in this workout.' };
  }

  // ---------- the drawing ----------
  function create(ctx) {
    const { sheet, element, plural, rangeText, setLabel, setName, workingBefore, isWorking } = ctx;
    const $ = selector => document.querySelector(selector);
    const view = () => ctx.view();
    const sheetButton = (label, run, className = 'button') => {
      const button = element('button', { className, type: 'button' }, label);
      button.addEventListener('click', run);
      return button;
    };
    // RIR as the set row shows it (logger-extras.js rirMenu): F, 1, 2, 3+ (an old 4 too), '–' for a warm-up or none.
    const RM = root.rirMenu;
    const readOnlyRir = set => !isWorking(set) ? '–' : RM.text(set.rir) || '–';
    // Shown "F" / "3+", said "Failure" / "3 or more reps left" (review F2-1 S6); the header is said "Reps in reserve".
    const srOnly = text => element('span', { className: 'logger-sr' }, text);
    const shownOnly = text => { const span = element('span', {}, text); span.setAttribute('aria-hidden', 'true'); return span; };
    const rirCell = set => element('td', { className: isWorking(set) && set.rir === 0 ? 'rir-fail' : '' },
      ...(isWorking(set) && RM.text(set.rir) ? [shownOnly(RM.text(set.rir)), srOnly(RM.spoken(set.rir))] : [readOnlyRir(set)]));
    const rirHead = () => element('th', { scope: 'col' }, shownOnly('RIR'), srOnly('Reps in reserve'));
    // Every set of a past or planned list, read-only: Set | Weight × reps | RIR.
    function readOnlyTable(sets, caption, id) {
      return element('table', { className: 'sheet-sets' }, element('caption', { className: 'logger-sr' }, caption),
        element('thead', {}, element('tr', {}, ...['Set', 'Weight × reps'].map(text => element('th', { scope: 'col' }, text)), rirHead())),
        element('tbody', {}, ...sets.map((set, index) => element('tr', {},
          element('th', { scope: 'row' }, isWorking(set) ? String(workingBefore(sets, index) + 1) : 'W'),
          element('td', {}, setLabel(set, id), ...(isWorking(set) ? [] : [element('small', {}, 'Warm-up')])), rirCell(set)))));
    }
    const noteCard = (title, text) => element('div', { className: 'sheet-note' }, element('span', {}, title), text);
    function lastTimeParts(item, withNotes) {
      const last = ctx.lastSession(item.exerciseId);
      if (!last) return [element('h3', {}, 'Last time'), element('p', { className: 'sheet-empty' }, 'No earlier sets for this exercise.')];
      return [element('h3', {}, 'Last time · ' + ctx.shortDate(last.date)), readOnlyTable(last.sets, 'Last time\'s sets', item.exerciseId),
        ...(withNotes && last.note ? [noteCard('Your note', last.note)] : []), ...(withNotes && last.workoutNote ? [noteCard('Workout note', last.workoutNote)] : [])];
    }
    // Working sets, top weight and weight lifted (in your unit), for a Done exercise.
    function setStats(item) {
      const sets = item.sets.filter(isWorking);
      if (!sets.length) return [];
      const top = sets.reduce((best, set) => ctx.inPounds(set) > ctx.inPounds(best) ? set : best);
      const unit = ctx.unit();
      const lifted = sets.reduce((total, set) => total + ctx.convertedWeight(set.weight, set.unit, unit) * set.reps, 0);
      const stat = (value, label) => element('div', { className: 'sheet-stat' }, element('strong', {}, value), element('span', {}, label));
      // A bodyweight exercise at no added weight: "Bodyweight", and no weight lifted to count (review 1, S11).
      const bare = top.weight === 0 && ctx.isBodyweight(item.exerciseId);
      return [element('div', { className: 'sheet-stats' + (lifted > 0 ? '' : ' sheet-stats-two') }, stat(String(sets.length), sets.length === 1 ? 'working set' : 'working sets'),
        stat(bare ? 'Bodyweight' : top.weight + ' ' + top.unit, 'top weight'), ...(lifted > 0 ? [stat(Math.round(lifted).toLocaleString('en-US') + ' ' + unit, 'lifted')] : []))];
    }

    // Opens a set of the pop-up for changes (index), a new set ('new'), or closes it (null), and draws again.
    const editIn = index => {
      ctx.setEdit(index);
      draw();
      sheet.querySelector('.sheet-editor input')?.focus();
    };
    // Today's sets of a Done or Up next exercise, each with Edit, and (on Done) + Add set. The set being changed shows
    // its fields in place, with the same checks as the table: a working set needs its reps-left rating.
    function sheetSetTable(item, canAdd) {
      const name = ctx.exerciseName(item.exerciseId);
      const best = ctx.bestIndex(item);
      const editing = view().edit;
      const rows = item.sets.flatMap((set, index) => {
        const under = Array.isArray(item.repRange) && isWorking(set) && set.reps < item.repRange[0];
        const edit = sheetButton('Edit', () => editIn(index), 'button sheet-edit');
        edit.dataset.editIndex = String(index);
        edit.setAttribute('aria-label', 'Edit ' + setName(item.sets, index).toLowerCase() + ', ' + name);
        edit.disabled = editing !== null;
        const row = element('tr', { className: index === best ? 'row-best' : '' },
          element('th', { scope: 'row' }, isWorking(set) ? String(workingBefore(item.sets, index) + 1) : 'W'),
          element('td', {}, setLabel(set, item.exerciseId), ...(isWorking(set) ? [] : [element('small', {}, 'Warm-up')]),
            ...(index === best ? [element('small', { className: 'set-best' }, 'New best')] : []), ...(under ? [element('small', {}, 'Under range')] : [])),
          rirCell(set), element('td', { className: 'sheet-edit-cell' }, edit));
        return editing === index ? [row, sheetEditorRow(item, index)] : [row];
      });
      if (editing === 'new') rows.push(sheetEditorRow(item, 'new'));
      const table = element('table', { className: 'sheet-sets' }, element('caption', { className: 'logger-sr' }, 'Sets today, ' + name),
        element('thead', {}, element('tr', {}, ...['Set', 'Weight × reps'].map(text => element('th', { scope: 'col' }, text)), rirHead(),
          element('th', { scope: 'col' }, element('span', { className: 'logger-sr' }, 'Change')))),
        element('tbody', {}, ...rows));
      const add = canAdd && editing === null ? [sheetButton('+ Add set', () => editIn('new'), 'button sheet-add')] : [];
      add[0]?.setAttribute('aria-label', '+ Add set to ' + name);
      return element('div', { className: 'sheet-sets-wrap' }, table, ...add);
    }

    // The fields for one set in a pop-up. index: the set's place, or 'new'.
    function sheetEditorRow(item, index) {
      const name = ctx.exerciseName(item.exerciseId);
      const set = index === 'new' ? null : item.sets[index];
      // A new set starts on the last working set's numbers.
      const base = set ?? item.sets.filter(isWorking).at(-1) ?? item.sets.at(-1) ?? null;
      const label = index === 'new' ? 'New set' : setName(item.sets, index);
      const hiddenWords = ', ' + name + ' ' + label.toLowerCase();
      const weight = element('input', { id: 'sheet-weight', type: 'text', inputMode: 'decimal', autocomplete: 'off', value: base ? String(base.weight) : '' });
      const unitPick = element('select', { id: 'sheet-unit' }, element('option', { value: 'lb' }, 'lb'), element('option', { value: 'kg' }, 'kg'));
      unitPick.value = base?.unit ?? ctx.unit();
      const reps = element('input', { id: 'sheet-reps', type: 'number', inputMode: 'numeric', min: '1', step: '1', autocomplete: 'off', value: base ? String(base.reps) : '' });
      // Each field's name starts with its visible word, then says which exercise and set (as the editor's do).
      weight.setAttribute('aria-label', 'Weight' + hiddenWords);
      unitPick.setAttribute('aria-label', 'Weight unit' + hiddenWords);
      reps.setAttribute('aria-label', 'Reps' + hiddenWords);
      let warm = set?.warmup === true;
      let rir = set && Number.isInteger(set.rir) ? set.rir : null;
      const warmButton = sheetButton('Warm-up', () => { warm = !warm; drawEditor(); }, 'button sheet-warmup');
      // The RIR box and its menu, as in the set row: F, 1, 2, 3+. An old 4 shows as 3+ and stays 4 unless picked again.
      // With no RIR on a working set, Save (or Add set) opens the menu, and the pick saves the set.
      const rirBox = element('button', { className: 'rir-box', type: 'button', id: 'sheet-rir' });
      rirBox.setAttribute('aria-haspopup', 'menu');
      rirBox.setAttribute('aria-expanded', 'false');
      const openRir = (saveAfter = false) => RM.open({ anchor: rirBox, value: rir, label: 'Reps in reserve' + hiddenWords, onPick: value => {
        // The choice already shown (an old 4 on 3+) changes nothing (review F2-2 C1).
        if (RM.choiceOf(rir) !== value) rir = value;
        error.hidden = true;
        drawEditor();
        if (saveAfter) editor.requestSubmit();
        else rirBox.focus({ preventScroll: true });
      } });
      rirBox.addEventListener('click', () => openRir(false));
      const effort = element('div', { className: 'sheet-rir' }, element('label', { htmlFor: 'sheet-rir' }, 'RIR'), rirBox);
      const error = element('p', { className: 'edit-error', id: 'sheet-error' });
      error.hidden = true;
      const drawEditor = () => {
        warmButton.setAttribute('aria-pressed', String(warm));
        effort.hidden = warm;
        if (warm && RM.isOpen(rirBox)) RM.close();
        rirBox.textContent = RM.text(rir);
        rirBox.classList.toggle('rir-fail', rir === 0);
        rirBox.setAttribute('aria-label', (RM.text(rir) ? RM.text(rir) + ', RIR: ' + RM.spoken(rir) : 'RIR not picked') + hiddenWords);
      };
      const back = () => {
        ctx.setEdit(null);
        draw();
        (sheet.querySelector(index === 'new' ? '.sheet-add' : '[data-edit-index="' + index + '"]') ?? $('#sheet-title')).focus();
      };
      const actions = [element('button', { className: 'button button-primary', type: 'submit' }, index === 'new' ? 'Add set' : 'Save'), sheetButton('Cancel', back, 'button button-quiet')];
      if (index !== 'new') {
        actions.push(sheetButton('Delete set', async () => {
          if (ctx.saving() || !confirm('Delete this set?')) return;
          await ctx.saveSet(item.exerciseId, index, null);
        }, 'button button-quiet'));
      }
      const editor = element('form', { className: 'sheet-editor', noValidate: true },
        element('p', { className: 'editor-title' }, index === 'new' ? 'New set' : 'Change ' + label.toLowerCase()),
        element('div', { className: 'editor-fields' },
          element('label', { htmlFor: 'sheet-weight' }, 'Weight'), weight,
          element('label', { htmlFor: 'sheet-unit', className: 'logger-sr' }, 'Weight unit'), unitPick,
          element('label', { htmlFor: 'sheet-reps' }, 'Reps'), reps),
        warmButton, effort, error, element('div', { className: 'edit-actions' }, ...actions));
      [weight, reps].forEach(field => field.addEventListener('input', () => { field.removeAttribute('aria-invalid'); error.hidden = true; }));
      editor.addEventListener('submit', async event => {
        event.preventDefault();
        if (ctx.saving()) return;
        const read = ctx.readTypedSet({ weight: weight.value, reps: reps.valueAsNumber, unit: unitPick.value, warmup: warm, rir, needRating: true });
        if (read.field === 'rir') {
          ctx.announce('Pick the RIR to save this set.');
          openRir(true);
          return;
        }
        if (read.field) {
          const field = read.field === 'reps' ? reps : weight;
          field.setAttribute('aria-invalid', 'true');
          field.setAttribute('aria-describedby', 'sheet-error');
          error.textContent = read.message;
          error.hidden = false;
          ctx.announce(read.message);
          field.focus();
          return;
        }
        await ctx.saveSet(item.exerciseId, index === 'new' ? null : index, read.set);
      });
      drawEditor();
      const typed = () => JSON.stringify([weight.value, unitPick.value, reps.value, warm, rir]);
      const opened = typed();
      setChanged = () => typed() !== opened;
      return element('tr', { className: 'sheet-editor-row' }, element('td', { colSpan: 4 }, editor));
    }

    function targetTable(item) {
      const rows = [];
      for (let number = ctx.workingCount(item) + 1; number <= item.plannedSets; number++) {
        const target = item.targets[number - 1] ?? item.targets.at(-1);
        rows.push(element('tr', {}, element('th', { scope: 'row' }, String(number)),
          element('td', {}, ctx.targetWeightText(item, target) || 'You pick'), element('td', {}, target ? String(target.reps) : rangeText(item.repRange))));
      }
      return element('table', { className: 'sheet-sets' }, element('caption', { className: 'logger-sr' }, 'Today\'s target'),
        element('thead', {}, element('tr', {}, ...['Set', 'Weight', 'Reps'].map(text => element('th', { scope: 'col' }, text)))), element('tbody', {}, ...rows));
    }

    // The ⋯ menu of the open exercise: its picture and tags, the guide, the coach's target, Swap exercise.
    function menuParts(item) {
      const name = ctx.exerciseName(item.exerciseId);
      const info = ctx.names.get(item.exerciseId);
      const parts = [];
      if (info) parts.push(element('div', { className: 'sheet-figure' }, element('img', { src: info.image, alt: '', width: 72, height: 72, loading: 'lazy' }), element('div', {}, ...ctx.jointActions(info), ...ctx.exerciseTags(info, name))));
      if (item.plannedSets) parts.push(element('p', { className: 'sheet-line' }, 'Today: ' + plural(item.plannedSets, 'set') + ' · ' + rangeText(item.repRange) + '.' + (item.targetNote ? ' ' + item.targetNote : '')));
      if (ctx.hasProfile(item.exerciseId)) {
        const guide = element('a', { className: 'button sheet-link', href: item.exerciseId + '.html' }, 'View exercise guide');
        guide.setAttribute('aria-label', 'View exercise guide for ' + name);
        parts.push(guide);
      }
      const coach = ctx.coachBlock(item);
      if (coach) parts.push(coach);
      if (ctx.swappable(item)) parts.push(sheetButton('Swap exercise', event => ctx.startSwap(item.exerciseId, event), 'button swap-exercise'));
      return parts;
    }

    // Swap with current exercise (or Start this exercise), Move up, Move down, Remove from workout and Close.
    function sheetActions(item, kind) {
      const can = ctx.moves(item.exerciseId);
      const list = [];
      if (kind === 'next') {
        list.push(sheetButton(ctx.draft().active ? 'Swap with current exercise' : 'Start this exercise',
          event => ctx.switchTo(item.exerciseId, event), 'button button-primary sheet-switch'));
      }
      // Only the moves this exercise can make. While one of its sets is open for changes they wait (a move would redraw
      // the pop-up and lose what is typed), as Edit and + Add set do.
      for (const [label, direction] of [['Move up', -1], ['Move down', 1]]) {
        if (!can[direction < 0 ? 'up' : 'down']) continue;
        const button = sheetButton(label, event => ctx.move(item.exerciseId, direction, event));
        button.dataset.move = String(direction);
        button.disabled = view().edit !== null;
        list.push(button);
      }
      list.push(sheetButton('Remove from workout', event => ctx.remove(item.exerciseId, event), 'button button-quiet sheet-remove'));
      return element('div', { className: 'sheet-actions' }, ...list);
    }

    // A Done exercise's note, changed in its pop-up (it can't come back to Now). Saved with its own button.
    function sheetNote(item) {
      const name = ctx.exerciseName(item.exerciseId);
      const input = element('input', { id: 'sheet-note', type: 'text', maxLength: 140, autocomplete: 'off', enterKeyHint: 'done', value: typeof item.note === 'string' ? item.note : '',
        placeholder: 'e.g. Seat on 4, wide grip' });
      const saveNote = () => ctx.saveNote(item, input.value);
      const opened = input.value;
      noteChanged = () => input.value !== opened;
      input.addEventListener('keydown', event => {
        if (event.key !== 'Enter') return;
        event.preventDefault();
        saveNote();
      });
      const button = sheetButton('Save note', saveNote, 'button sheet-note-save');
      button.setAttribute('aria-label', 'Save note on ' + name);
      return element('div', { className: 'sheet-note-field' }, element('label', { htmlFor: 'sheet-note' }, 'Your note on this exercise ', element('span', {}, '(optional)')),
        element('div', { className: 'sheet-note-row' }, input, button));
    }

    // "Why this target" (2026-12-09): today's target, the rule that set it in plain words, and the last three sessions.
    // why: { explain, sessions } from workout.js (workout-why.js's explainTarget and recentSessions). Read-only.
    function whyParts(item) {
      const { explain, sessions, promise } = ctx.why(item);
      const parts = [];
      if (explain.targets) parts.push(element('div', { className: 'why-target' }, element('span', {}, 'Today\'s target'), element('strong', {}, explain.targets)));
      parts.push(element('h3', {}, explain.source === 'coach' ? 'The coach' : 'The rule'), element('p', { className: 'why-rule' }, explain.rule));
      if (explain.lines.length) parts.push(element('ul', { className: 'why-lines' }, ...explain.lines.map(line => element('li', {}, line))));
      parts.push(element('h3', {}, !sessions.length ? 'Earlier sessions' : sessions.length === 1 ? 'Last session' : 'Last ' + sessions.length + ' sessions'));
      if (!sessions.length) parts.push(element('p', { className: 'sheet-empty' }, 'No earlier sessions of this exercise yet.'));
      else {
        parts.push(element('table', { className: 'sheet-sets why-sessions' }, element('caption', { className: 'logger-sr' }, 'Last sessions of ' + ctx.exerciseName(item.exerciseId)),
          element('thead', {}, element('tr', {}, element('th', { scope: 'col' }, 'Date'), element('th', { scope: 'col' }, 'Working sets'))),
          element('tbody', {}, ...sessions.map(session => element('tr', { className: session.built ? 'why-built' : '' },
            element('th', { scope: 'row' }, ctx.shortDate(session.date)),
            element('td', {}, session.text, ...(session.warmups ? [element('small', {}, plural(session.warmups, 'warm-up') + ' not shown')] : []),
              ...(session.built ? [element('small', { className: 'why-built-note' }, 'Today\'s target builds on this one')] : [])))))));
      }
      if (promise) parts.push(element('p', { className: 'sheet-line' }, promise));
      const done = sheetButton('Done', () => shut(), 'button');
      parts.push(element('div', { className: 'sheet-actions' }, done));
      return parts;
    }

    // Through sheet-motion.js where it is loaded.
    const shut = options => { if (root.sheetMotion) root.sheetMotion.close(sheet, options); else sheet.close(); };
    // Something typed in the pop-up that is not saved: a set open for changes that differs from how it opened, or the note.
    // A drag down, Escape and the backdrop then keep the pop-up open (mayClose), and so does the first tap on Done; once the message shows, Done leaves.
    let setChanged = null;
    let noteChanged = null;
    const unsaved = () => Boolean(setChanged?.() || noteChanged?.());
    function mayClose() {
      if (!unsaved()) return true;
      alert('Not saved yet. Save it, or tap Done to leave without saving.');
      const said = sheet.querySelector('.sheet-alert');
      if (said) {
        said.dataset.unsaved = '';
        // More typing after the message: it warned about less, so Done warns again.
        sheet.addEventListener('input', () => { delete said.dataset.unsaved; }, { once: true });
      }
      return false;
    }

    // The pop-up as it should look now. Closes it when its exercise is gone.
    function draw() {
      RM?.close();
      setChanged = null;
      noteChanged = null;
      const shown = view();
      const item = shown && ctx.findItem(shown.id);
      if (!item) {
        if (sheet.open) shut({ final: true });
        return;
      }
      const { done, now } = ctx.groups();
      const why = shown.kind === 'why';
      const kind = why ? 'why' : item === now ? 'menu' : done.includes(item) ? 'done' : 'next';
      const close = sheetButton('Done', () => { if (sheet.querySelector('[data-unsaved]') || mayClose()) shut(); }, 'button button-quiet sheet-close');
      const sub = kind === 'done' ? 'Done · ' + ctx.workingSummary(item.sets, item.exerciseId)
        : kind === 'next' ? 'Up next · ' + (item.plannedSets ? 'in today\'s program' : 'added by you')
          : kind === 'why' ? ctx.exerciseName(item.exerciseId)
            : 'Now · ' + (item.sets.length ? plural(item.sets.length, 'set') + ' logged' : 'nothing logged yet');
      // P16: a finished exercise's top set beside last time's.
      const change = kind === 'done' ? ctx.changeFromLast(item) : null;
      const title = why ? element('h2', { id: 'sheet-title', tabIndex: -1 }, 'Why this target') : element('h2', { id: 'sheet-title', tabIndex: -1 }, ctx.nameLink(item.exerciseId));
      const parts = [element('header', { className: 'sheet-head' },
        element('div', { className: 'ex-info' }, title, element('p', {}, sub),
          ...(change ? [element('p', { className: 'ex-change ex-change-' + change.change }, change.text)] : [])), close)];
      if (kind === 'done') {
        parts.push(...setStats(item), element('h3', {}, 'Sets today'), sheetSetTable(item, true), sheetNote(item), ...lastTimeParts(item, false));
      } else if (kind === 'next') {
        if (item.sets.length) parts.push(element('h3', {}, 'Sets today'), sheetSetTable(item, false));
        // Today's target when it has one; otherwise last time's sets and note.
        if (item.plannedSets && item.targets?.length && ctx.workingCount(item) < item.plannedSets) {
          parts.push(element('h3', {}, 'Today\'s target'), targetTable(item), ...(item.targetNote ? [element('p', { className: 'sheet-line' }, item.targetNote)] : []));
        } else parts.push(...lastTimeParts(item, true));
      } else if (kind === 'why') parts.push(...whyParts(item));
      else parts.push(...menuParts(item));
      if (kind !== 'why') parts.push(sheetActions(item, kind));
      sheet.classList.toggle('why-sheet', why);
      sheet.replaceChildren(element('div', { className: 'sheet-body' }, ...parts));
      root.sheetMotion?.turn?.(sheet, why ? 'why' : item.exerciseId, parts.slice(1));
    }

    // A save that failed while a pop-up is open: the page's message is behind the pop-up, so it says it too, at its top.
    function alert(message, reload) {
      const body = sheet.querySelector('.sheet-body');
      if (!body) return;
      body.querySelector('.sheet-alert')?.remove();
      const box = element('div', { className: 'sheet-alert' }, element('p', { role: 'alert' }, message));
      if (reload) box.append(sheetButton('Reload page', ctx.reload));
      const head = body.querySelector('.sheet-head');   // under the header, which holds the grabber
      if (head) head.after(box); else body.prepend(box);
      box.scrollIntoView({ block: 'nearest' });
    }

    // Add exercise's list: the groups from pickerLists, each exercise a button that calls pick(exercise, event). Under
    // the name, one line: the joint action in teal, as under a library card's name, then the main muscles. Plain words:
    // a tap anywhere on the row adds the exercise (2026-12-17).
    function drawPicker(results, lists, pick) {
      const group = ({ title, exercises }) => {
        const list = element('ul', {});
        for (const exercise of exercises) {
          const actions = (exercise.tags ?? []).filter(tag => tag.key.startsWith('movement-action:')).map(tag => tag.label).join(' · ');
          const about = [...(actions ? [element('span', { className: 'picker-action' }, actions)] : []), ...(exercise.muscles ? [(actions ? ' · ' : '') + exercise.muscles] : [])];
          const detail = element('span', {}, exercise.name, element('small', {}, ...about));
          const button = element('button', { className: 'button picker-item', type: 'button' },
            element('img', { src: exercise.image, alt: '', loading: 'lazy' }), detail, element('span', {}, '+'));
          button.lastElementChild.setAttribute('aria-hidden', 'true');
          button.addEventListener('click', event => pick(exercise, event));
          list.append(element('li', {}, button));
        }
        return [element('h3', {}, title), list];
      };
      results.replaceChildren(...lists.groups.flatMap(group));
      if (lists.empty) results.append(element('p', { className: 'picker-empty' }, lists.empty));
      results.scrollTop = 0;
    }

    return { draw, alert, drawPicker, mayClose };
  }

  const api = { create, pickerLists };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.workoutSheets = api;
})(typeof window === 'object' ? window : globalThis);
