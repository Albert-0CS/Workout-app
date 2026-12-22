// Editing a finished workout on its summary page (workout.html?summary=<id>), added 2026-11-28.
// The logger's set form belongs to the unfinished workout, so a finished one gets this smaller editor. It uses the
// logger's field styles and the same checks: workoutStorage.validSet, a rating on every working set, a warm-up mark.
// Saving goes through workoutStorage.updateWorkout, which checks everything again under the workout lock.
window.workoutEdit = (() => {
  // RIR (Feel plan, 2026-12-21): F, 1, 2, 3+ (logger-extras.js rirMenu), saved as 0 to 3. A set saved as 4 before shows
  // on 3+ and keeps its 4 unless another choice is tapped.
  const RM = window.rirMenu;
  const RATINGS = RM.CHOICES;
  const WEIGHT = /^(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i;   // as the logger reads a typed weight

  function element(tag, properties = {}, ...children) {
    const node = Object.assign(document.createElement(tag), properties);
    node.append(...children);
    return node;
  }
  const isWorking = set => set.warmup !== true;
  const key = set => `${set.weight}|${set.unit}|${set.reps}`;

  // What a delete confirmation says. A program workout counts as not done once deleted: on a dated schedule Home
  // shows its day as missed, and on your own schedule the rotation steps back one turn. flexible: your own schedule.
  function deleteText(workout, dateText, flexible = false) {
    return 'Delete “' + (workout.name || 'Workout') + '” from ' + dateText + '?\n' +
      'Its sets leave your history, stats and personal bests, and the next targets are worked out without it.' +
      (workout.programDayId ? (flexible ? '\nIt was a program workout, so your rotation steps back one turn: Home\'s next workout moves back one day in the order.'
        : '\nIt was a program workout, so that day counts as not done again: Home shows it as missed.') : '') +
      '\nThis can\'t be undone.';
  }

  // form: the <form> to fill. workout: the saved workout. name: exercise id to its name.
  // onSaved(updated) and onCancel() are called when the editor closes.
  // leave(draw): how the page goes from the editor back to the summary (workout.js moves it).
  function open({ form, workout, name, onSaved, onCancel, leave = async draw => draw() }) {
    let busy = false;
    let dirty = false;
    // A working copy. Each set keeps the saved set it started as, so an old unrated set may stay unrated.
    // place: the exercise's position in the workout, which also names its fields (an old file can hold one twice).
    const exercises = workout.exercises.map((exercise, place) => ({
      place, exerciseId: exercise.exerciseId,
      original: exercise.sets,
      sets: exercise.sets.map(set => ({ ...set, weight: String(set.weight) })),
      // The note on this exercise (added 2026-12-02), as typed. Sent only when changed, so an untouched one stays as saved.
      note: typeof exercise.note === 'string' ? exercise.note : '',
      noteChanged: false,
    }));
    const status = element('p', { className: 'edit-error', id: 'edit-error' });
    status.setAttribute('role', 'alert');
    const note = element('textarea', { id: 'edit-note', className: 'workout-note-input', rows: 3, maxLength: 500, value: workout.note ?? '' });
    note.addEventListener('input', () => { dirty = true; });

    function setRow(exercise, index) {
      const set = exercise.sets[index];
      const working = exercise.sets.slice(0, index).filter(isWorking).length;
      const label = isWorking(set) ? 'Set ' + (working + 1) : 'Warm-up';
      const what = name(exercise.exerciseId) + ' ' + label.toLowerCase();
      const id = `edit-${exercise.place}-${index}`;
      const weight = element('input', { id: id + '-weight', type: 'text', inputMode: 'decimal', value: set.weight, required: true });
      const unit = element('select', {}, ...['lb', 'kg'].map(value => element('option', { value }, value)));
      unit.value = set.unit === 'kg' ? 'kg' : 'lb';
      unit.setAttribute('aria-label', what + ' weight unit');
      const reps = element('input', { id: id + '-reps', type: 'number', inputMode: 'numeric', min: 1, step: 1,
        value: Number.isFinite(set.reps) ? String(set.reps) : '', required: true });
      weight.addEventListener('input', () => { set.weight = weight.value; dirty = true; weight.setCustomValidity(''); });
      unit.addEventListener('change', () => { set.unit = unit.value; dirty = true; });
      reps.addEventListener('input', () => { set.reps = reps.value === '' ? NaN : Number(reps.value); dirty = true; reps.setCustomValidity(''); });
      const ratings = element('div', { className: 'effort-options' }, ...RATINGS.map(({ value: rir, text, spoken }) => {
        const button = element('button', { className: 'button' + (rir === 0 ? ' rir-fail' : ''), type: 'button', disabled: !isWorking(set) }, text);
        if (rir === 0) button.id = id + '-rir';
        button.setAttribute('aria-pressed', String(RM.choiceOf(set.rir) === rir));
        if (text !== spoken) button.setAttribute('aria-label', spoken);
        button.addEventListener('click', () => {
          // The choice already shown (an old 4 on 3+) changes nothing.
          if (RM.choiceOf(set.rir) !== rir) set.rir = rir;
          dirty = true;
          ratings.querySelectorAll('button').forEach(other => other.setAttribute('aria-pressed', String(other === button)));
        });
        return button;
      }));
      // Every set has the same fields, so each one's spoken name is its visible word, then which exercise and set:
      // 'Weight, Barbell Back Squat set 1'. (aria-label, so it isn't copied with the page's text.)
      const named = (node, words) => { node.setAttribute('aria-label', words + ', ' + what); return node; };
      named(weight, 'Weight');
      named(reps, 'Reps');
      const effort = named(element('fieldset', { className: 'set-effort' }, element('legend', {}, 'RIR (reps in reserve)'), ratings), 'RIR');
      const warm = element('input', { type: 'checkbox', checked: set.warmup === true });
      warm.addEventListener('change', () => {
        dirty = true;
        if (warm.checked) { set.warmup = true; delete set.rir; } else delete set.warmup;
        draw(`${id}-warmup`);
      });
      warm.id = id + '-warmup';
      const remove = element('button', { className: 'button button-quiet', type: 'button' }, 'Remove set');
      remove.setAttribute('aria-label', 'Remove set, ' + what);
      remove.addEventListener('click', () => {
        exercise.sets.splice(index, 1);
        dirty = true;
        draw(exercise.sets.length ? `edit-${exercise.place}-${Math.min(index, exercise.sets.length - 1)}-weight` : `edit-${exercise.place}-add`);
      });
      const row = element('li', { className: 'edit-set' },
        element('h4', {}, label),
        element('div', { className: 'set-fields' },
          element('div', {}, element('div', { className: 'field-heading' }, element('label', { htmlFor: weight.id }, 'Weight'), unit), weight),
          element('div', {}, element('div', { className: 'field-heading' }, element('label', { htmlFor: reps.id }, 'Reps')), reps)),
        effort,
        element('div', { className: 'edit-set-actions' },
          element('label', { className: 'warmup-toggle' }, named(warm, 'Warm-up set'), ' Warm-up set'), remove));
      row.setAttribute('aria-label', what);
      return row;
    }

    function exerciseBlock(exercise) {
      const add = element('button', { id: `edit-${exercise.place}-add`, className: 'button add-set', type: 'button' }, '+ Add set');
      add.addEventListener('click', () => {
        // A new set starts as a copy of the last one, without its rating: you pick that for the new set.
        const last = exercise.sets.at(-1);
        exercise.sets.push(last ? { weight: last.weight, unit: last.unit, reps: last.reps } : { weight: '', unit: workout.exercises[0]?.sets[0]?.unit ?? 'lb', reps: NaN });
        dirty = true;
        draw(`edit-${exercise.place}-${exercise.sets.length - 1}-weight`);
      });
      const noteId = `edit-${exercise.place}-note`;
      const noteInput = element('input', { id: noteId, className: 'exercise-note-input', type: 'text', maxLength: 140, value: exercise.note,
        autocomplete: 'off', enterKeyHint: 'done' });
      noteInput.addEventListener('input', () => { exercise.note = noteInput.value; exercise.noteChanged = true; dirty = true; });
      // Enter closes the keyboard, as in the logger. It doesn't save and close the editor. Focus stays on the note's
      // box rather than falling to the page.
      noteInput.addEventListener('keydown', event => {
        if (event.key === 'Enter') {
          event.preventDefault();
          noteField.focus({ preventScroll: true });
        }
      });
      const noteField = element('div', { className: 'exercise-note-field', tabIndex: -1 },
        element('label', { htmlFor: noteId, id: noteId + '-label' }, 'Note on ' + name(exercise.exerciseId) + ' ', element('span', {}, '(optional)')), noteInput);
      // A named group, so the place focus waits after Enter is announced as the note.
      noteField.setAttribute('role', 'group');
      noteField.setAttribute('aria-labelledby', noteId + '-label');
      return element('section', { className: 'edit-exercise' },
        element('h3', {}, name(exercise.exerciseId)),
        exercise.sets.length ? element('ol', { className: 'edit-sets' }, ...exercise.sets.map((_, index) => setRow(exercise, index)))
          : element('p', { className: 'field-hint' }, 'No sets. Saved like this, the exercise is left out of the workout.'),
        add, noteField);
    }

    // The sets as they will be saved, or a message and the field to fix.
    function collect() {
      const out = [];
      for (const exercise of exercises) {
        const unrated = exercise.original.filter(set => isWorking(set) && !Number.isInteger(set.rir)).map(key);
        const sets = [];
        for (const [index, draft] of exercise.sets.entries()) {
          const id = `edit-${exercise.place}-${index}`;
          const text = String(draft.weight).trim().replace(',', '.');
          const set = { weight: WEIGHT.test(text) ? Number(text) : NaN, unit: draft.unit, reps: draft.reps };
          const where = name(exercise.exerciseId) + ', ' + (isWorking(draft) ? 'set ' + (exercise.sets.slice(0, index).filter(isWorking).length + 1) : 'warm-up');
          if (!Number.isFinite(set.weight)) return { error: 'Enter a weight of 0 or more for ' + where + '.', field: id + '-weight' };
          if (!Number.isSafeInteger(set.reps) || set.reps < 1) return { error: 'Enter whole reps of 1 or more for ' + where + '.', field: id + '-reps' };
          if (draft.warmup === true) set.warmup = true;
          else if (Number.isInteger(draft.rir)) set.rir = draft.rir;
          else {
            const at = unrated.indexOf(key(set));
            if (at < 0) return { error: 'Pick the RIR for ' + where + '.', field: id + '-rir' };
            unrated.splice(at, 1);
          }
          if (!workoutStorage.validSet(set)) return { error: 'Enter a smaller weight or number of reps for ' + where + '.', field: id + '-weight' };
          sets.push(set);
        }
        out.push({ exerciseId: exercise.exerciseId, sets, ...(exercise.noteChanged ? { note: exercise.note } : {}) });
      }
      if (!out.some(exercise => exercise.sets.length)) return { error: 'A workout needs at least one set. To remove it, delete the workout instead.', field: null };
      return { exercises: out };
    }

    const save = element('button', { className: 'button button-primary', type: 'submit' }, 'Save changes');
    const cancel = element('button', { className: 'button button-quiet', type: 'button' }, 'Cancel');
    cancel.addEventListener('click', () => {
      if (busy || (dirty && !confirm('Discard your changes to this workout?'))) return;
      busy = true;
      leave(() => { close(); onCancel(); });
    });

    // A set added or removed: it opens or closes, and the rest glides (pageMotion, app-navigation.js).
    function draw(focusId) {
      if (!window.pageMotion || !form.childElementCount) return drawForm(focusId);
      pageMotion.shift(form, () => drawForm(focusId), { items: ':scope > *, .edit-exercise > *, .edit-set', key: node => node.getAttribute('aria-label')
        ?? `${node.localName}.${node.className}:${node.closest('.edit-exercise')?.querySelector('h3')?.textContent ?? ''}` });
    }
    function drawForm(focusId) {
      form.replaceChildren(
        element('h2', { id: 'edit-title', tabIndex: -1 }, 'Edit workout'),
        element('p', { className: 'field-hint' }, 'Fix a set, add one or remove one, or change a note. Your targets, stats and personal bests are worked out again from what you save.'),
        ...exercises.map(exerciseBlock),
        element('label', { className: 'workout-note', htmlFor: note.id }, 'Note for this workout ', element('span', {}, '(optional)')), note,
        status,
        element('div', { className: 'edit-actions' }, save, cancel));
      if (focusId) document.getElementById(focusId)?.focus();
    }

    async function submit(event) {
      event.preventDefault();
      if (busy) return;
      // Each save starts with no field marked, so an old mark never points at a newer message.
      for (const marked of form.querySelectorAll('[aria-invalid="true"]')) {
        marked.removeAttribute('aria-invalid');
        marked.removeAttribute('aria-describedby');
      }
      const result = collect();
      if (result.error) {
        status.textContent = result.error;
        const field = result.field ? document.getElementById(result.field) : null;
        // A typed field that needs fixing is marked invalid and described by the message, until it is changed.
        if (field?.matches('input')) {
          field.setAttribute('aria-invalid', 'true');
          field.setAttribute('aria-describedby', status.id);
          field.addEventListener('input', () => { field.removeAttribute('aria-invalid'); field.removeAttribute('aria-describedby'); }, { once: true });
        }
        field?.focus();
        return;
      }
      busy = true;
      save.disabled = true;
      form.inert = true;   // nothing can be changed while the save waits, so nothing typed is lost
      let message = '';
      try {
        const updated = await workoutStorage.updateWorkout(workout.id, { exercises: result.exercises, note: note.value, opened: workout });
        await leave(() => { close(); onSaved(updated); });
        return;
      } catch (error) {
        message = error?.message === 'changed' ? 'This workout was changed in another tab. Cancel and open it again to see the latest. Your changes here weren\'t saved.'
          : error?.message === 'not-found' ? 'This workout is no longer saved in this browser. It may have been deleted in another tab.'
          : error?.message === 'no-sets' ? 'A workout needs at least one set. To remove it, delete the workout instead.'
          : error?.message === 'bad-set' ? 'One of the sets can\'t be saved. Check each weight, reps and rating.'
          : 'Your changes could not be saved. This browser may be out of space. Nothing was changed.';
      } finally {
        busy = false;
        save.disabled = false;
        form.inert = false;
      }
      // Still open: the save failed. The message is shown once the form is back in reach of a screen reader, and
      // focus goes back to Save, beside it.
      if (!form.hidden) {
        status.textContent = message;
        save.focus();
      }
    }

    const warn = event => { if (dirty) { event.preventDefault(); event.returnValue = ''; } };
    function close() {
      form.removeEventListener('submit', submit);
      window.removeEventListener('beforeunload', warn);
      form.replaceChildren();
      form.hidden = true;
    }

    form.addEventListener('submit', submit);
    window.addEventListener('beforeunload', warn);
    form.hidden = false;
    draw('edit-title');
    return { close, isDirty: () => dirty };
  }

  return { open, deleteText };
})();
