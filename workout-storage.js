window.workoutStorage = (() => {
  const keys = {
    workouts: 'workout-optimizer:workouts',
    draft: 'workout-optimizer:draft',
    draftEntry: 'workout-optimizer:draft-entry',
    unit: 'workout-optimizer:weight-unit',
    program: 'workout-optimizer:program',   // the one program in use: its days, muscle tags, schedule and skips
    // The other saved programs (added 2026-12-17). `program` above always holds the one in use, in the shape it has
    // always had, and wins over any copy here with the same id. See "several programs" below.
    programs: 'workout-optimizer:programs',
    answers: 'workout-optimizer:answers',   // answers to the rules' questions, kept beside the workouts
    bodyweight: 'workout-optimizer:bodyweight', // your own body weight, one entry per date (added 2026-11-28)
    deleted: 'workout-optimizer:deleted',   // ids of finished workouts you deleted, so a restore doesn't bring them back
    // The coach (built 2026-11-28): the switch and the suggestions you said Not now to, and the coach's log.
    // Neither is in a backup: they are about how this browser coached you, not your training.
    coach: 'workout-optimizer:coach',
    coachLog: 'workout-optimizer:coach-log',
    // Data safety (added 2026-12-02). Both are about this device, not your training, so neither is in a backup.
    lastExport: 'workout-optimizer:last-export', // when Download backup last made a file here (ISO time)
    exportMarks: 'workout-optimizer:last-export-marks', // fingerprints of what that file held (added 2026-12-05)
    keepAsked: 'workout-optimizer:keep-asked',   // when the browser was asked to keep the data (navigator.storage.persist)
  };
  const MAX_COACH_LOG = 500;
  const COACH_QUESTIONS = ['swap', 'raise-range'];
  const MAX_DELETED = 5000;
  // A saved workout carries this once the logger can mark warm-ups. progression.js reads it.
  const format = 2;

  const read = (key, fallback) => JSON.parse(localStorage.getItem(keys[key])) ?? fallback;
  const write = (key, value) => localStorage.setItem(keys[key], JSON.stringify(value));
  const readAll = () => {
    const workouts = read('workouts', []);
    if (!Array.isArray(workouts)) throw new Error('Invalid saved workouts');
    return workouts;
  };

  function isWorkout(workout) {
    if (typeof workout?.date !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(workout.date)) return false;
    const date = new Date(workout.date + 'T00:00:00Z');
    return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === workout.date &&
      Array.isArray(workout.exercises);
  }

  const pounds = set => set.unit === 'kg' ? set.weight * 2.20462 : set.weight;
  const validSet = set => Number.isFinite(set?.weight) && set.weight >= 0 &&
    ['lb', 'kg'].includes(set.unit) && Number.isSafeInteger(set.reps) && set.reps > 0 &&
    Number.isFinite(pounds(set) * set.reps);

  // The new fields on a set are optional. A rating is 0 to 4 (4 means "4 or more"), and only true marks a warm-up.
  // Anything else is dropped, so nothing downstream has to doubt them.
  function readSet(set) {
    const { rir, warmup, ...rest } = set;
    return {
      ...rest, weight: Number(set.weight), unit: set.unit ?? 'lb', reps: Number(set.reps),
      ...(Number.isInteger(rir) && rir >= 0 && rir <= 4 ? { rir } : {}), ...(warmup === true ? { warmup: true } : {}),
    };
  }

  function readExercises(exercises) {
    return exercises.filter(exercise => typeof exercise?.exerciseId === 'string' && /^[a-z0-9-]+$/.test(exercise.exerciseId) &&
      Array.isArray(exercise.sets)).map(exercise => ({
      ...exercise,
      sets: exercise.sets.filter(set => set?.weight != null && set?.reps != null && set.weight !== '' && set.reps !== '')
        .map(readSet).filter(validSet),
    }));
  }

  // The program, or null when there is none or it can't be read. program.js judges what is inside it.
  function readProgram() {
    try {
      const program = JSON.parse(localStorage.getItem(keys.program));
      if (typeof program !== 'object' || program === null || Array.isArray(program)) return null;
      return window.workoutProgram?.restoreWorkoutVariations(program) ?? program;
    } catch {
      return null;
    }
  }

  // ---------- several programs (added 2026-12-17) ----------
  // `programs` holds { version: 1, programs: [program, ...] }, newest put aside first. The program in use is the one in
  // `program`, always. This list may also hold an older copy of it, from when it was last swapped in: that copy is
  // never shown while the program is in use, and only matters if `program` is lost or replaced by an older app version,
  // which knows nothing of this key. So at every moment, also between the two writes of a swap, each program is in at
  // least one of the two places.
  const isProgram = program => typeof program === 'object' && program !== null && !Array.isArray(program);
  const idOf = program => program?.id ?? null;
  const restored = program => window.workoutProgram?.restoreWorkoutVariations(program) ?? program;
  function readShelf() {
    let saved = null;
    try { saved = JSON.parse(localStorage.getItem(keys.programs)); } catch { /* nothing that can be read */ }
    const seen = new Set();
    return (Array.isArray(saved?.programs) ? saved.programs : [])
      .filter(program => isProgram(program) && !seen.has(idOf(program)) && seen.add(idOf(program)));
  }
  const shelfText = list => JSON.stringify({ version: 1, programs: list });
  const putFirst = (list, program) => [program, ...list.filter(other => idOf(other) !== idOf(program))];
  const replaceIn = (list, program) => list.map(other => idOf(other) === idOf(program) ? program : other);
  // The saved programs other than the one in use.
  function readSavedPrograms() {
    const current = readProgram();
    return readShelf().filter(program => !current || idOf(program) !== idOf(current)).map(restored);
  }
  const localDay = (now = new Date()) => `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  // A program put aside keeps its place (program.js pause). One that can't be worked out is kept exactly as it is.
  function paused(program, now, workouts = readWorkouts()) {
    try { return window.workoutProgram?.pause?.(program, localDay(now), workouts) ?? program; } catch { return program; }
  }

  // Puts a saved program in use, and puts the one in use aside. fromId: the program that was in use when this was
  // asked, so a swap made meanwhile in another tab is never undone by surprise.
  // Throws 'unfinished-program-workout', 'program-changed'. Nothing is changed then, or when a write fails.
  // The unit the logger starts in changes only when the two programs use different ones.
  const swapProgram = (id, { fromId = null, now = new Date() } = {}) => withLock(() => {
    const current = readProgram();
    const shelf = readShelf();
    const target = shelf.find(program => idOf(program) === id);
    if (idOf(current) !== fromId || !target || (current && idOf(current) === id)) throw new Error('program-changed');
    if (readDraft().workout?.programDayId) throw new Error('unfinished-program-workout');
    const next = window.workoutProgram?.resume?.(restored(target), localDay(now)) ?? restored(target);
    const list = replaceIn(current ? putFirst(shelf, paused(current, now)) : shelf, next);
    const unit = ['lb', 'kg'].includes(next.unit) && next.unit !== current?.unit ? next.unit : null;
    // The list goes first: it then holds both programs before the one in use is written over.
    withRoom(() => writeTogether([[keys.programs, shelfText(list)], [keys.program, JSON.stringify(next)], ...(unit ? [[keys.unit, JSON.stringify(unit)]] : [])]));
    return next;
  });

  // Saves a program that is not in use. opened: the program as the page read it (readSavedPrograms), or null for a
  // new one. Throws 'program-changed' when it changed, was deleted or came into use meanwhile.
  const storeProgram = (program, opened = null) => withLock(() => {
    const here = readSavedPrograms().find(other => idOf(other) === idOf(program)) ?? null;
    const taken = !isId(program?.id) || program.id === readProgram()?.id;
    if (taken || JSON.stringify(here) !== JSON.stringify(opened)) throw new Error('program-changed');
    const shelf = readShelf();
    withRoom(() => localStorage.setItem(keys.programs, shelfText(here ? replaceIn(shelf, program) : putFirst(shelf, program))));
    return program;
  });

  // Deletes a saved program, never the one in use. The workouts logged with it stay. Gives false when it wasn't here.
  const deleteProgram = id => withLock(() => {
    const current = readProgram();
    if (current && idOf(current) === id) throw new Error('program-in-use');
    const shelf = readShelf();
    const left = shelf.filter(program => idOf(program) !== id);
    if (left.length === shelf.length) return false;
    localStorage.setItem(keys.programs, shelfText(left));
    return true;
  });

  // Changes the program in use as it is saved now, under the lock, so a swap in another tab can't be written over.
  // make(program, workouts) gives the changed program, or null to leave it. Gives whether anything was saved.
  const changeProgram = (id, make) => withLock(() => {
    const latest = readProgram();
    if (!latest || idOf(latest) !== (id ?? null)) return false;
    const changed = make(latest, readWorkouts());
    if (!changed || changed === latest) return false;
    write('program', changed);
    return true;
  });

  // Answers to the rules' questions. confirmed and setAside hold workout ids (the typo question: Yes and No).
  // oldWarmups holds false for each exercise where "Were these warm-ups?" was answered No.
  // stallReset holds, for each exercise, the id of the workout that was "last time" when a stall suggestion was
  // answered: the count of flat sessions starts again after it.
  function readAnswers() {
    let saved = null;
    try { saved = JSON.parse(localStorage.getItem(keys.answers)); } catch { /* start again from nothing */ }
    const ids = list => Array.isArray(list) ? list.filter(id => typeof id === 'string') : [];
    const oldWarmups = {};
    for (const [exerciseId, answer] of Object.entries(saved?.oldWarmups ?? {})) if (typeof answer === 'boolean') oldWarmups[exerciseId] = answer;
    const stallReset = {};
    for (const [exerciseId, workoutId] of Object.entries(saved?.stallReset ?? {})) if (typeof workoutId === 'string') stallReset[exerciseId] = workoutId;
    return { confirmed: ids(saved?.confirmed), setAside: ids(saved?.setAside), oldWarmups, stallReset };
  }

  // A saved workout as every page reads it: only exercises and sets the app can read.
  const readWorkout = workout => ({ ...workout, exercises: readExercises(workout.exercises).filter(exercise => exercise.sets.length) });
  function readWorkouts() {
    return readAll().filter(isWorkout).map(readWorkout).filter(workout => workout.exercises.length);
  }

  function readDraft(workouts = readWorkouts()) {
    const snapshot = localStorage.getItem(keys.draft);
    let workout;
    try {
      workout = JSON.parse(snapshot);
    } catch {
      return { snapshot, workout: null };
    }
    if (!isWorkout(workout) || typeof workout.id !== 'string' || workouts.some(saved => saved.id === workout.id)) {
      return { snapshot, workout: null };
    }
    const exercises = readExercises(workout.exercises);
    // null means "between exercises" (after Finish exercise); a missing or unknown ID opens the first exercise.
    const active = workout.active === null || exercises.some(exercise => exercise.exerciseId === workout.active)
      ? workout.active : exercises[0]?.exerciseId ?? null;
    return { snapshot, workout: { ...workout, active, exercises } };
  }

  function checkDraft(previous) {
    if (localStorage.getItem(keys.draft) !== previous) throw new Error('Draft changed in another tab');
  }

  // Unsubmitted input belongs to one exact draft revision. It never enters history or a backup.
  function readDraftEntry(workout) {
    const snapshot = localStorage.getItem(keys.draftEntry);
    let entry;
    try { entry = JSON.parse(snapshot); } catch { /* Ignore unreadable input. */ }
    const matches = entry?.id === workout.id && entry.revision === (workout.revision ?? null);
    return { snapshot, entry: matches ? entry : null };
  }

  function saveDraftEntry(workout, previous, expected, input) {
    checkDraft(previous);
    const current = readDraftEntry(workout);
    if (current.entry && current.snapshot !== expected) throw new Error('Draft input changed in another tab');
    if (!input) {
      if (current.snapshot !== null) localStorage.removeItem(keys.draftEntry);
      return null;
    }
    const snapshot = JSON.stringify({ id: workout.id, revision: workout.revision ?? null, ...input });
    if (snapshot !== current.snapshot) localStorage.setItem(keys.draftEntry, snapshot);
    return snapshot;
  }

  function removeDraft() {
    localStorage.removeItem(keys.draft);
    localStorage.removeItem(keys.draftEntry);
  }

  // Every change that touches the saved workouts or the draft runs under one lock, so two tabs take turns.
  // Without the Locks API the change still runs at once, inside the call, as it always has.
  const withLock = run => navigator.locks ? navigator.locks.request(keys.draft, run) : (async () => run())();

  async function changeDraft(previous, change) {
    return withLock(() => {
      checkDraft(previous);
      return change();
    });
  }

  // Writes several values, all or nothing. pairs: [[storage key, text or null to remove]]. If any write fails, what was
  // written is put back as it was and the error is thrown. Only keys that were written are touched, and an old value is
  // never removed on the way (2026-12-17): in a browser that refuses every write, removing first lost it for good.
  // The values the save made larger go back first (putting them back frees room), then the ones it made smaller.
  function writeTogether(pairs) {
    const before = [];
    try {
      for (const [key, text] of pairs) {
        const old = localStorage.getItem(key);
        if (text === null) localStorage.removeItem(key); else localStorage.setItem(key, text);
        before.push([key, old, (old?.length ?? 0) - (text?.length ?? 0)]);
      }
    } catch (error) {
      for (const [key, old] of before.sort((a, b) => a[2] - b[2])) {
        try {
          if (old === null) localStorage.removeItem(key); else localStorage.setItem(key, old);
        } catch { /* nothing more can be done */ }
      }
      throw error;
    }
  }

  // ---------- editing and deleting a finished workout (added 2026-11-28) ----------
  const isId = id => typeof id === 'string' && id.length > 0;
  // The ids of workouts you deleted, oldest first. Anything that can't be read is left out.
  function readDeleted() {
    let saved = null;
    try { saved = JSON.parse(localStorage.getItem(keys.deleted)); } catch { /* start again from nothing */ }
    return Array.isArray(saved) ? [...new Set(saved.filter(isId))] : [];
  }
  const addDeleted = (list, ids) => [...new Set([...list, ...ids])].slice(-MAX_DELETED);

  // The answers without any that are about the workout id: the typo answers (confirmed, setAside) and a stall count
  // started after it. oldWarmups is an answer about an exercise, not a workout, so it stays.
  function answersWithout(id) {
    let saved = null;
    try { saved = JSON.parse(localStorage.getItem(keys.answers)); } catch { return null; }
    if (!saved || typeof saved !== 'object' || Array.isArray(saved)) return null;
    const drop = list => Array.isArray(list) ? list.filter(other => other !== id) : list;
    const stallReset = saved.stallReset && typeof saved.stallReset === 'object'
      ? Object.fromEntries(Object.entries(saved.stallReset).filter(([, workoutId]) => workoutId !== id)) : saved.stallReset;
    const next = { ...saved, confirmed: drop(saved.confirmed), setAside: drop(saved.setAside), stallReset };
    return JSON.stringify(next) === JSON.stringify(saved) ? null : next;
  }

  // The sets of an edited exercise, read as the logger saves them. Gives null when one can't be saved: a set the
  // app can't read, or a working set with no rating. A working set that was already saved with no rating (before the
  // rating was required) may stay as it was, as long as its weight, unit and reps are unchanged.
  // original: the exercise's saved sets as the app reads them (readExercises), which is what the editor showed.
  function editedSets(sets, original) {
    if (!Array.isArray(sets)) return null;
    const unrated = original.filter(set => set.warmup !== true && !Number.isInteger(set.rir))
      .map(set => `${set.weight}|${set.unit}|${set.reps}`);
    const out = [];
    for (const set of sets) {
      if (!set || typeof set !== 'object') return null;
      const clean = { weight: set.weight, unit: set.unit, reps: set.reps };
      if (set.warmup === true) clean.warmup = true;
      else if (Number.isInteger(set.rir) && set.rir >= 0 && set.rir <= 4) clean.rir = set.rir;
      else if (set.rir !== undefined && set.rir !== null) return null;
      else {
        const at = unrated.indexOf(`${set.weight}|${set.unit}|${set.reps}`);
        if (at < 0) return null;
        unrated.splice(at, 1);
      }
      if (!validSet(clean)) return null;
      out.push(clean);
    }
    return out;
  }

  // A note on one exercise in a workout (added 2026-12-02): one short line, saved as exercise.note only when there is
  // one. It is a reminder for you, and nothing reads it to set a target.
  const cleanNote = text => typeof text === 'string' ? text.replace(/\s+/g, ' ').trim().slice(0, 140) : '';
  // note: the new text ('' removes it), or anything else to leave the exercise's note as it is.
  function withExerciseNote(exercise, note) {
    if (typeof note !== 'string') return exercise;
    const { note: old, ...rest } = exercise;
    return cleanNote(note) ? { ...rest, note: cleanNote(note) } : rest;
  }

  // Changes a finished workout's sets and notes.
  // change: { exercises: [{ exerciseId, sets, note? }], note, opened }. exercises holds one entry for each exercise the
  // workout shows (readWorkouts), in that order, so an exercise that appears twice in an old file is still edited
  // where it is. One left with no sets is dropped. opened: the workout as the editor read it (readWorkouts). If it
  // has changed since, in another tab, the edit is refused rather than undoing that change.
  // Everything else about the workout (id, date, name, program fields, finish time, targets) is kept, and editedAt is
  // stamped. When a set changed, your typo answer about it is dropped, so the question is judged again on the new numbers.
  // Gives the workout as readWorkouts would. Rejects with a RangeError: 'no-sets' when nothing would be left (delete
  // it instead), 'bad-set' for a set that can't be saved; and with an Error: 'not-found' when the workout isn't saved
  // here, 'changed' when it changed after the editor opened.
  function updateWorkout(id, change, now = new Date()) {
    return withLock(() => {
      const workouts = readAll();
      const index = workouts.findIndex(saved => saved?.id === id);
      if (index < 0 || !isWorkout(workouts[index])) throw new Error('not-found');
      const old = workouts[index];
      const shown = readWorkout(old);
      if (change?.opened !== undefined && JSON.stringify(change.opened) !== JSON.stringify(shown)) throw new Error('changed');
      const edits = Array.isArray(change?.exercises) ? change.exercises : [];
      // The saved exercises the workout shows, by their place in it.
      const places = old.exercises.map((exercise, place) => place).filter(place => readExercises([old.exercises[place]])[0]?.sets.length);
      if (edits.length !== places.length || edits.some((entry, i) => entry?.exerciseId !== old.exercises[places[i]].exerciseId)) throw new Error('changed');
      const exercises = [];
      // Only a changed set (weight, unit, reps, warm-up or rating), or an exercise left with none, makes your answers
      // about this workout out of date. A note alone leaves them, and so the next targets, as they were.
      const setKey = set => [set.weight, set.unit, set.reps, set.warmup === true, Number.isInteger(set.rir) ? set.rir : null].join('|');
      let setsChanged = false;
      old.exercises.forEach((exercise, place) => {
        const i = places.indexOf(place);
        if (i < 0) { exercises.push(exercise); return; }
        const sets = editedSets(edits[i].sets, shown.exercises[i].sets);
        if (!sets) throw new RangeError('bad-set');
        if (sets.map(setKey).join(',') !== shown.exercises[i].sets.map(setKey).join(',')) setsChanged = true;
        if (sets.length) exercises.push(withExerciseNote({ ...exercise, sets }, edits[i].note));
      });
      if (!readExercises(exercises).some(exercise => exercise.sets.length)) throw new RangeError('no-sets');
      const note = typeof change?.note === 'string' ? change.note.trim().slice(0, 500) : old.note;
      const { note: oldNote, ...rest } = old;
      // A new field here must be in the restore's field list too (workoutFields; tools/test-backup.cjs checks it).
      const updated = { ...rest, exercises, ...(note ? { note } : {}), editedAt: now.toISOString() };
      const next = workouts.slice();
      next[index] = updated;
      const answers = setsChanged ? answersWithout(id) : null;
      writeTogether([[keys.workouts, JSON.stringify(next)], ...(answers ? [[keys.answers, JSON.stringify(answers)]] : [])]);
      return readWorkout(updated);
    });
  }

  // Deletes a finished workout, with your answers about it, and remembers its id so a restore skips it.
  // reprogram(program, workouts): the program to save with the delete, or null for no change. It runs under the
  // lock with what is saved now (program.js afterDelete, for a program on your own schedule).
  // Gives true when it was deleted, false when it wasn't saved here.
  function deleteWorkout(id, { reprogram } = {}) {
    return withLock(() => {
      const workouts = readAll();
      if (!isId(id) || !workouts.some(saved => saved?.id === id)) return false;
      const answers = answersWithout(id);
      // The program sees the workouts as every page does (readWorkouts), so its turns match the agenda's.
      const shown = workouts.filter(isWorkout).map(readWorkout).filter(workout => workout.exercises.length);
      const program = typeof reprogram === 'function' ? reprogram(readProgram(), shown) : null;
      // The same for a saved program on your own schedule: its turns must be right when it is used again.
      const shelf = typeof reprogram === 'function' ? readShelf() : [];
      const turned = shelf.map(saved => { try { return reprogram(saved, shown) ?? saved; } catch { return saved; } });
      writeTogether([
        [keys.workouts, JSON.stringify(workouts.filter(saved => saved?.id !== id))],
        [keys.deleted, JSON.stringify(addDeleted(readDeleted(), [id]))],
        ...(answers ? [[keys.answers, JSON.stringify(answers)]] : []),
        ...(program ? [[keys.program, JSON.stringify(program)]] : []),
        ...(turned.some((saved, i) => saved !== shelf[i]) ? [[keys.programs, shelfText(turned)]] : []),
      ]);
      return true;
    });
  }

  // ---------- body weight ----------
  // One entry per date: { date: 'YYYY-MM-DD', weight, unit }. A weight is above 0 and under 1,500 lb (about 680 kg).
  // A real calendar date. 2026-13-01 or 2026-02-30 is not, and is refused without throwing.
  const isDate = text => {
    if (typeof text !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(text)) return false;
    const date = new Date(text + 'T00:00:00Z');
    return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === text;
  };
  // The weight is rounded to one decimal first, and the limit applies to what is kept.
  function readWeighIn(entry) {
    const weight = Math.round(Number(entry?.weight) * 10) / 10;
    if (!isDate(entry?.date) || !['lb', 'kg'].includes(entry?.unit) || !Number.isFinite(weight) || weight <= 0) return null;
    if ((entry.unit === 'kg' ? weight * 2.20462 : weight) >= 1500) return null;
    return { date: entry.date, weight, unit: entry.unit };
  }
  // Your weigh-ins, oldest first. Anything that can't be read is left out.
  function readBodyweight() {
    let saved = null;
    try { saved = JSON.parse(localStorage.getItem(keys.bodyweight)); } catch { /* start again from nothing */ }
    if (!Array.isArray(saved)) return [];
    const byDate = new Map();
    for (const entry of saved.map(readWeighIn).filter(Boolean)) byDate.set(entry.date, entry);
    return [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date));
  }
  // Saves a weigh-in. One on a date that already has one takes its place. Rejects a weight that can't be right with
  // a RangeError. Saving and deleting run under the same lock as a restore, so neither can undo the other.
  function saveBodyweight(entry) {
    const clean = readWeighIn(entry);
    if (!clean) return Promise.reject(new RangeError('Enter a body weight above 0 and under 1,500 lb (about 680 kg).'));
    return withLock(() => {
      const list = readBodyweight().filter(saved => saved.date !== clean.date);
      write('bodyweight', [...list, clean].sort((a, b) => a.date.localeCompare(b.date)));
      return clean;
    });
  }
  const removeBodyweight = date => withLock(() => write('bodyweight', readBodyweight().filter(saved => saved.date !== date)));

  // ---------- backup ----------
  // A backup holds your finished workouts, your program, your answers, your unit and your weigh-ins. It never holds an
  // unfinished workout, and it will never hold a coach key. Restoring merges: nothing in this browser is deleted.
  // Version 2 (2026-12-03) adds a nutrition part, which home-data.js joins to the file and this file only passes through.
  const BACKUP = { app: 'workout-optimizer', kind: 'backup', version: 2 };
  const MAX_BACKUP = 25 * 1024 * 1024;

  // `programs` (added 2026-12-17) is optional: the saved programs other than the one in use, left out when there are
  // none. An app from before it reads the rest of the file as it always did and passes it over.
  function exportAll(now = new Date()) {
    const saved = readSavedPrograms();
    let answers = null;
    try { answers = JSON.parse(localStorage.getItem(keys.answers)); } catch { /* left out */ }
    return {
      ...BACKUP, exportedAt: now.toISOString(),
      workouts: readAll().filter(workout => isWorkout(workout) && typeof workout.id === 'string'),
      program: readProgram(),
      ...(saved.length ? { programs: saved } : {}),
      answers: answers && typeof answers === 'object' && !Array.isArray(answers) ? answers : null,
      unit: readUnit(),
      bodyweight: readBodyweight(),
      deleted: readDeleted(),
    };
  }

  const readUnit = () => localStorage.getItem(keys.unit) === '"kg"' ? 'kg' : 'lb';
  const backupName = (now = new Date()) =>
    `workout-optimizer-backup-${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}.json`;

  // ---------- data safety (added 2026-12-02) ----------
  // None of this is in a backup, and every save here fails quietly: it must never stand between you and a workout.
  const DAY = 24 * 60 * 60 * 1000;
  const REMIND_AFTER_DAYS = 14;
  // See backupMarks. 2 since 2026-12-05 (review of the photos step): the nutrition fingerprint covers the body-fat goal too.
  const MARKS_VERSION = 2;
  const readTime = text => {
    if (typeof text !== 'string') return null;
    const time = Date.parse(text);
    return Number.isFinite(time) ? time : null;
  };
  // The time Download backup last made a file in this browser, as an ISO string, or null.
  const readLastExport = () => {
    try {
      const time = readTime(JSON.parse(localStorage.getItem(keys.lastExport)));
      return time === null ? null : new Date(time).toISOString();
    } catch {
      return null;
    }
  };
  // marks: backupMarks of what the file held, kept beside the time so the reminder can tell what changed since.
  // Without marks (an older caller) any marks kept before are dropped, so they are never read against a later backup.
  // Since 2026-12-05 (D108) the marks also keep `food`: the time of the latest backup that held the food part. A file made
  // without it (nutrition: null) carries the time from the marks before, so the food log is never counted as backed up by
  // a file that left it out.
  const markExported = (now = new Date(), marks = null) => quietly(() => {
    const before = { lastExport: readLastExport(), marks: readExportMarks() };
    const food = marks?.nutrition ? now.toISOString() : marks ? lastFoodExport(before) : null;
    // foodSettings: the nutrition fingerprint of that same backup, so the settings after a backup without the food part
    // are compared with the last file that held them.
    const foodSettings = typeof marks?.nutrition === 'string' ? marks.nutrition : marks ? lastFoodSettings(before) : null;
    localStorage.setItem(keys.lastExport, JSON.stringify(now.toISOString()));
    if (marks) localStorage.setItem(keys.exportMarks, JSON.stringify({ v: MARKS_VERSION, at: now.toISOString(), weighIns: marks.weighIns ?? null, nutrition: marks.nutrition ?? null, food, foodSettings }));
    else localStorage.removeItem(keys.exportMarks);
  });
  // The time of the latest backup that held the food part (D108), as an ISO string, or null when none is on record. Pure.
  // marks: readExportMarks(). Marks kept with that backup decide: a food part in it (nutrition set) means that backup;
  // none means the `food` time they carry (null when they carry none: marks from before 2026-12-05 cannot tell). With no
  // marks for that backup (one made before marks were kept) it cannot be told, and the backup's own time is used, as before.
  function lastFoodExport({ lastExport = null, marks = null } = {}) {
    const exported = readTime(lastExport);
    if (exported === null) return null;
    // The food time means the same in marks of version 1 and 2.
    const kept = marks && typeof marks === 'object' && (marks.v === 1 || marks.v === MARKS_VERSION) && readTime(marks.at) === exported ? marks : null;
    if (!kept || typeof kept.nutrition === 'string') return new Date(exported).toISOString();
    const food = readTime(kept.food);
    return food !== null && food <= exported ? new Date(food).toISOString() : null;
  }
  // The nutrition fingerprint of the latest backup that held the food part, from marks of this version, or null.
  function lastFoodSettings({ lastExport = null, marks = null } = {}) {
    const exported = readTime(lastExport);
    const kept = exported !== null && marks && typeof marks === 'object' && marks.v === MARKS_VERSION && readTime(marks.at) === exported ? marks : null;
    if (!kept) return null;
    return typeof kept.nutrition === 'string' ? kept.nutrition : typeof kept.foodSettings === 'string' ? kept.foodSettings : null;
  }
  // { v, at, weighIns, nutrition, food, foodSettings } as markExported kept them, or null.
  const readExportMarks = () => {
    try {
      const marks = JSON.parse(localStorage.getItem(keys.exportMarks));
      return marks && typeof marks === 'object' && typeof marks.at === 'string' ? marks : null;
    } catch {
      return null;
    }
  };

  // ---------- what a backup holds with no saved-at time (added 2026-12-05) ----------
  // A weigh-in carries only its date, and the nutrition settings (calorie targets, the goal weight, the water and step
  // goals, the profile the targets were worked out from) carry no time they were saved. So Download keeps a short
  // fingerprint of each as the file held them, and a different fingerprint later means one was added, changed or
  // deleted since that backup. The same data in another key order gives the same fingerprint.
  const canonical = value => Array.isArray(value) ? `[${value.map(canonical).join(',')}]`
    : value && typeof value === 'object' ? `{${Object.keys(value).sort().filter(key => value[key] !== undefined).map(key => `${JSON.stringify(key)}:${canonical(value[key])}`).join(',')}}`
      : JSON.stringify(value ?? null);
  // FNV-1a over the text, with its length: a short string to compare, not a secret.
  function fingerprint(value) {
    const text = canonical(value);
    let hash = 0x811c9dc5;
    for (let i = 0; i < text.length; i++) hash = Math.imul(hash ^ text.charCodeAt(i), 0x01000193) >>> 0;
    return `${hash.toString(16).padStart(8, '0')}-${text.length}`;
  }
  // Weigh-ins as readBodyweight gives them: the readable ones, one per date, oldest first.
  const cleanWeighIns = list => {
    const byDate = new Map();
    for (const entry of (Array.isArray(list) ? list : []).map(readWeighIn).filter(Boolean)) byDate.set(entry.date, entry);
    return [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date));
  };
  // The nutrition settings in a food part (nutritionStorage.exportNutrition): { targets, profile, goal, waterGoal,
  // stepGoal }, the targets in a fixed order. Null without a part.
  function nutritionSettings(part) {
    if (!part || typeof part !== 'object') return null;
    const targets = (Array.isArray(part.targets) ? part.targets : []).filter(record => record && typeof record === 'object')
      .map(record => ({ record, key: `${record.from ?? ''}|${record.createdAt ?? ''}|${canonical(record)}` }))
      .sort((a, b) => (a.key < b.key ? -1 : a.key > b.key ? 1 : 0)).map(({ record }) => record);
    const settings = part.settings && typeof part.settings === 'object' ? part.settings : {};
    // fatGoal since marks version 2 (the body-fat goal, D94).
    return { targets, profile: settings.profile ?? null, goal: settings.goal ?? null, waterGoal: settings.waterGoal ?? null, stepGoal: settings.stepGoal ?? null,
      fatGoal: settings.fatGoal ?? null };
  }
  const hasSettings = set => Boolean(set && (set.targets.length || set.profile || set.goal || set.waterGoal || set.stepGoal || set.fatGoal));
  // What markExported keeps for a backup file: { v, weighIns, nutrition } fingerprints. nutrition is null when the file
  // had no food part (it was still being read, or could not be read). v is what the fingerprints cover: a later change
  // to that (a new nutrition setting, say) raises it. Marks of version 1 are still read for what they cover (see
  // backupReminder); marks of any other version are not used (the dates decide), so nobody gets a false reminder.
  const backupMarks = ({ weighIns = [], nutrition = null } = {}) =>
    ({ v: MARKS_VERSION, weighIns: fingerprint(cleanWeighIns(weighIns)), nutrition: nutrition ? fingerprint(nutritionSettings(nutrition)) : null });

  // When a workout was last saved or changed: editedAt, else finishedAt. One saved with neither has only its date, and
  // counts as the end of that day: a workout dated the day of a backup is taken as made after it, because it may have
  // been. When unsure, remind.
  const endOfDay = date => Date.parse(date + 'T23:59:59.999');
  function savedTime(workout) {
    const stamps = [readTime(workout?.editedAt), readTime(workout?.finishedAt)].filter(time => time !== null);
    if (stamps.length) return Math.max(...stamps);
    return isWorkout(workout) ? endOfDay(workout.date) : null;
  }

  // Whether Home should remind you to download a backup. Pure: it is given everything it looks at.
  // Gives null (no reminder), or { reason: 'never' } when no backup was made here and a workout, a weigh-in or a
  // nutrition setting is saved, or { reason: 'old', days } when the last backup is more than 14 days old and since it
  //   - a workout was saved or changed;
  //   - the weigh-ins differ from the file's (marks: readExportMarks, kept with that backup). A backup made before
  //     marks were kept has none, so a weigh-in dated on or after its day counts, as a workout with only a date does;
  //   - the nutrition settings differ from the file's (nutrition: the food part read now; leave it out when it could
  //     not be read). Without marks: a targets record made after the backup, or a goal weight set or cleared on or
  //     after its day. A water, step or profile change made before marks were kept cannot be told, and does not count.
  //     Marks that say the file had no food part (nutrition: null) count any saved setting: no backup holds it.
  // The food log's own records are foodBackupDue's (nutrition-data.js); Home joins the two.
  function backupReminder({ lastExport = null, workouts = [], weighIns = [], nutrition = null, marks = null, now = new Date() } = {}) {
    const list = Array.isArray(workouts) ? workouts : [];
    const weights = cleanWeighIns(weighIns);
    const settings = nutritionSettings(nutrition);
    const exported = readTime(lastExport);
    if (exported === null) return list.some(isWorkout) || weights.length || hasSettings(settings) ? { reason: 'never' } : null;
    // Marks of version 1 (main's, before the body-fat goal) are used for the parts they hold (final review 2026-12-08,
    // optional 1): the weigh-ins' fingerprint is the same in both versions, and their nutrition fingerprint covers the
    // settings without the body-fat goal, so it is compared with that while no body-fat goal is saved (one saved counts
    // as a change: no version 1 backup held it). So the update never shows a reminder that a Download would clear.
    const kept = marks && (marks.v === 1 || marks.v === MARKS_VERSION) && readTime(marks.at) === exported ? marks : null;
    const settingsPrint = set => {
      if (kept?.v !== 1) return fingerprint(set);
      if (set.fatGoal !== null) return null;
      const { fatGoal, ...before } = set;
      return fingerprint(before);
    };
    // The last backup had no food part (review 2026-12-05): the nutrition settings are compared at once with the last
    // backup that held it (foodSettings), or count when there is none, as foodBackupDue's 'no-food' does for the food log.
    // Only marks of this version say so at once; version 1 marks with no food part count after 14 days, below, as before.
    if (kept && kept.v === MARKS_VERSION && kept.nutrition === null && settings &&
      (typeof kept.foodSettings === 'string' ? fingerprint(settings) !== kept.foodSettings : hasSettings(settings))) return { reason: 'no-food' };
    const age = now.getTime() - exported;
    if (age <= REMIND_AFTER_DAYS * DAY) return null;
    const trained = list.some(workout => (savedTime(workout) ?? -Infinity) > exported);
    const weighed = typeof kept?.weighIns === 'string' ? fingerprint(weights) !== kept.weighIns
      : weights.some(entry => endOfDay(entry.date) > exported);
    const changed = !settings ? false : typeof kept?.nutrition === 'string' ? settingsPrint(settings) !== kept.nutrition
      : kept && kept.nutrition === null ? (typeof kept.foodSettings === 'string' ? fingerprint(settings) !== kept.foodSettings : hasSettings(settings))
      : settings.targets.some(record => (readTime(record.createdAt) ?? -Infinity) > exported) ||
        (typeof settings.goal?.setOn === 'string' && endOfDay(settings.goal.setOn) > exported);
    if (!trained && !weighed && !changed) return null;
    return { reason: 'old', days: Math.floor(age / DAY) };
  }

  // How much of this browser's storage the app's own keys take, in characters of text (one byte each for the plain
  // text the app saves). entries: [[key, value]]. Pure, so it can be tested; storageUsed reads the real storage.
  const dataSize = entries => entries.reduce((sum, [key, value]) =>
    String(key).startsWith('workout-optimizer:') ? sum + String(key).length + String(value ?? '').length : sum, 0);
  function storageUsed(store = localStorage) {
    try {
      const entries = [];
      for (let i = 0; i < store.length; i++) {
        const key = store.key(i);
        if (key !== null) entries.push([key, store.getItem(key)]);
      }
      return dataSize(entries);
    } catch {
      return null;
    }
  }
  // 240 KB, 1.2 MB, or "less than 1 KB".
  const sizeText = size => size < 1024 ? 'less than 1 KB' : size < 1024 * 1024 ? `${Math.round(size / 1024)} KB` : `${(size / 1024 / 1024).toFixed(1)} MB`;

  // Asks the browser to keep the app's data rather than clear it when space runs low. It asks only once a workout is
  // saved, and never throws: without the API, or if the browser refuses, nothing happens.
  // Gives true when the browser said yes, false otherwise.
  // A browser that said no is asked again, at most once every 7 days, while it still hasn't agreed (decided 2026-12-02).
  const ASK_AGAIN_DAYS = 7;
  async function askToKeep(given, now = new Date()) {
    try {
      const api = given === undefined ? globalThis.navigator?.storage : given;
      if (typeof api?.persist !== 'function') return false;
      let asked = null;
      try { asked = readTime(JSON.parse(localStorage.getItem(keys.keepAsked))); } catch { /* unreadable: ask as if never asked */ }
      if (asked !== null && now.getTime() - asked < ASK_AGAIN_DAYS * DAY) return false;
      if (!readWorkouts().length) return false;
      if (typeof api.persisted === 'function' && await api.persisted()) return true;
      // Noted before asking, so a page closed mid-ask doesn't ask again before the 7 days are up.
      if (!quietly(() => localStorage.setItem(keys.keepAsked, JSON.stringify(now.toISOString())))) return false;
      return (await api.persist()) === true;
    } catch {
      return false;
    }
  }
  // 'kept' when the browser has agreed to keep the data, 'may-clear' when it hasn't, 'unknown' without the API.
  async function keepState(given) {
    try {
      const api = given === undefined ? globalThis.navigator?.storage : given;
      if (typeof api?.persisted !== 'function') return 'unknown';
      return (await api.persisted()) === true ? 'kept' : 'may-clear';
    } catch {
      return 'unknown';
    }
  }

  // A workout from a file counts when it has a plain id (letters, digits and . _ : -, as this app makes them, so it
  // is always safe in a link), a real date and at least one set this app can read.
  const plainId = id => typeof id === 'string' && /^[A-Za-z0-9._:-]{1,200}$/.test(id);
  const restorable = workout => isWorkout(workout) && plainId(workout.id) &&
    readExercises(workout.exercises).some(exercise => exercise.sets.length);
  // A program from a file counts when it has a plain id, as this app makes them, and a list of days. program.js judges
  // the rest when it is opened. One larger than any program the app makes (a few KB) is left out (security pass).
  const MAX_PROGRAM = 200 * 1024;
  const MAX_PROGRAMS = 100;
  const restorableProgram = program => isProgram(program) && plainId(program.id) && Array.isArray(program.days) &&
    JSON.stringify(program).length <= MAX_PROGRAM;

  // ---------- what a restore copies (security pass, 2026-12-18) ----------
  // A file's workout is copied field by field: only the fields this app saves, each held to its type and a length, so
  // a file can't fill the phone with something no screen shows (a 4.8 MB field nothing reads). The fields keep their
  // order, so a workout copied unchanged still matches the one here (restoreBackup's answers check).
  const MAX_EXERCISES = 100;
  const MAX_SETS = 200;
  const MAX_TAGS = 30;
  const fitText = max => value => typeof value === 'string' && value.length <= max ? value : undefined;
  const cutText = max => value => typeof value === 'string' ? value.slice(0, max) : undefined;
  // A number, true or false, null, or a short text (older versions may have saved a weight as text).
  const plainValue = value => value === null || typeof value === 'boolean' || (typeof value === 'number' && Number.isFinite(value)) ||
    (typeof value === 'string' && value.length <= 40) ? value : undefined;
  const orNull = check => value => value === null ? null : check(value);
  const listOf = (max, check) => value => Array.isArray(value) ? value.slice(0, max).map(check).filter(item => item !== undefined) : undefined;
  const pick = (object, fields) => {
    const out = {};
    for (const [key, value] of Object.entries(object)) {
      if (!Object.prototype.hasOwnProperty.call(fields, key)) continue;
      const kept = fields[key](value);
      if (kept !== undefined) out[key] = kept;
    }
    return out;
  };
  const setFields = { weight: plainValue, unit: plainValue, reps: plainValue, rir: plainValue, warmup: plainValue };
  const exerciseFields = {
    exerciseId: fitText(100), sets: listOf(MAX_SETS, set => (isProgram(set) ? pick(set, setFields) : undefined)),
    plannedSets: plainValue, repRange: listOf(4, plainValue), lowerNext: plainValue, backedOff: plainValue,
    targetSource: fitText(40), note: cutText(140),
  };
  const workoutFields = {
    id: fitText(200), date: fitText(10), name: cutText(200), focusTags: listOf(MAX_TAGS, fitText(60)),
    exercises: listOf(MAX_EXERCISES, exercise => (isProgram(exercise) ? pick(exercise, exerciseFields) : undefined)),
    format: plainValue, note: cutText(500), programId: orNull(fitText(200)), programDayId: fitText(200), programDate: orNull(fitText(40)),
    programName: cutText(200), startedAt: fitText(40), finishedAt: fitText(40), editedAt: fitText(40),
  };
  const copyWorkout = workout => pick(workout, workoutFields);
  // KEEP IN STEP with every writer of a saved workout (fix check F1): the logger's finish (workout.js, the completed
  // object, its exercise map, finishedAt and startedAt), its sets (logger-extras.js readTypedSet) and updateWorkout and
  // editedSets here. A field missing from these lists is dropped by every restore. tools/test-backup.cjs reads the
  // writers and fails when one is missing.
  const restoreFields = Object.freeze({ workout: Object.keys(workoutFields), exercise: Object.keys(exerciseFields), set: Object.keys(setFields) });
  // The answers in a file: the four this app keeps, each id plain, and no more of them than a restore of deleted ids.
  // A later version's own kind of answer has always been kept through a restore (phone-update.cjs checks it), so up to
  // 20 other keys are kept too, each 4 KB at most as text; anything larger is left out.
  function copyAnswers(answers) {
    if (!isProgram(answers)) return null;
    const ids = list => (Array.isArray(list) ? list.filter(plainId).slice(-MAX_DELETED) : []);
    const entries = (map, ok) => Object.fromEntries(Object.entries(isProgram(map) ? map : {})
      .filter(([exerciseId, value]) => /^[a-z0-9-]{1,100}$/.test(exerciseId) && ok(value)).slice(0, 2000));
    const own = ['confirmed', 'setAside', 'oldWarmups', 'stallReset'];
    const later = Object.entries(answers).filter(([key, value]) => !own.includes(key) && /^[A-Za-z0-9_-]{1,40}$/.test(key) &&
      value !== undefined && JSON.stringify(value).length <= 4096).slice(0, 20);
    return { ...Object.fromEntries(later), confirmed: ids(answers.confirmed), setAside: ids(answers.setAside),
      oldWarmups: entries(answers.oldWarmups, value => typeof value === 'boolean'), stallReset: entries(answers.stallReset, plainId) };
  }
  // The room a restore leaves: a browser holds about 5 MB for a site (counted in characters, keys too). A restore that
  // would leave less than 500 KB free is refused before anything is written, so a file can never leave the phone unable
  // to save today's workout. 500 KB is some 450 workouts; 200 real workouts take about 220 KB.
  const BROWSER_ROOM = 5 * 1024 * 1024;
  const KEEP_FREE = 500 * 1024;
  const roomLeft = (added, used = storageUsed()) => (used === null ? Infinity : BROWSER_ROOM - used - added);
  // The programs a restore adds to the saved ones: every one in the file that isn't here by id. The file's program in
  // use is among them when it isn't taken as the one in use here.
  // A program with no id at all (none made by any version since 2026-12-01) is given one from its own content, so it is
  // restored like the others, and the same file restored again finds it here (final review, 2026-12-18).
  const contentId = program => {
    let hash = 2166136261;
    for (const char of JSON.stringify(program)) hash = Math.imul(hash ^ char.charCodeAt(0), 16777619) >>> 0;
    return `r${hash.toString(36)}`;
  };
  const withId = program => (isProgram(program) && (program.id === undefined || program.id === null) && Array.isArray(program.days) ? { ...program, id: contentId(program) } : program);
  function newPrograms(backup, useProgram) {
    const here = new Set([readProgram(), ...readShelf()].filter(Boolean).map(idOf));
    if (useProgram && backup.program) here.add(idOf(backup.program));
    return [...(useProgram ? [] : [backup.program]), ...(backup.programs ?? [])].map(withId)
      .filter(program => restorableProgram(program) && !here.has(program.id) && here.add(program.id));
  }
  // The id of the unfinished workout, if any. A restore never adds a workout with that id: it would hide the draft.
  // A draft the logger can't read (readDraft gives no workout for it) holds back no id.
  function draftId() {
    try {
      const draft = JSON.parse(localStorage.getItem(keys.draft));
      return isWorkout(draft) && typeof draft.id === 'string' ? draft.id : null;
    } catch {
      return null;
    }
  }

  // Reads a backup file's text. Gives { ok: false, error } or { ok: true, backup, summary }. Nothing is saved yet.
  // summary: { workouts, newWorkouts, weighIns, newWeighIns, program (its name or null), unit, exportedAt }, and for a
  // file with other saved programs { programs, newPrograms }: how many, and how many of those aren't here. ownVersion:
  // what the version edited here would be called, when the file's program is used and both are kept (restoreBackup).
  function readBackup(text) {
    if (typeof text !== 'string' || !text.trim()) return { ok: false, error: 'The file is empty.' };
    if (text.length > MAX_BACKUP) return { ok: false, error: 'The file is too large to be a backup from this app.' };
    let data;
    try { data = JSON.parse(text); } catch { return { ok: false, error: 'The file isn\'t a backup from this app. It can\'t be read as one.' }; }
    if (data?.app !== BACKUP.app || data?.kind !== BACKUP.kind) return { ok: false, error: 'The file isn\'t a backup from this app.' };
    if (!Number.isInteger(data.version) || data.version > BACKUP.version) return { ok: false, error: 'The backup was made by a newer version of the app.' };
    const unique = new Map();
    // Each workout is copied field by field (copyWorkout), and judged on its copy.
    for (const workout of (Array.isArray(data.workouts) ? data.workouts : []).filter(isProgram).map(copyWorkout)) if (restorable(workout) && !unique.has(workout.id)) unique.set(workout.id, workout);
    const weighIns = new Map();
    for (const entry of (Array.isArray(data.bodyweight) ? data.bodyweight : []).map(readWeighIn).filter(Boolean)) weighIns.set(entry.date, entry);
    // The program in use is held to the same check as the saved ones (security pass); one with no id is kept as it is.
    const program = isProgram(data.program) && restorableProgram(withId(data.program)) ? data.program : null;
    const listed = new Set([idOf(program)]);   // each program once, also in a file that names one twice
    const programs = (Array.isArray(data.programs) ? data.programs : []).map(withId).filter(other => restorableProgram(other) && !listed.has(other.id) && listed.add(other.id)).slice(0, MAX_PROGRAMS);
    const answers = copyAnswers(data.answers);
    // Only ids as this app makes them: no screen lists deleted ids, so nothing else could ever be removed (security pass).
    const deleted = Array.isArray(data.deleted) ? [...new Set(data.deleted.filter(plainId))].slice(-MAX_DELETED) : [];
    // The food log's part is passed through untouched; nutrition-data.js reads it (readNutrition).
    const nutrition = data.nutrition && typeof data.nutrition === 'object' && !Array.isArray(data.nutrition) ? data.nutrition : null;
    const backup = { workouts: [...unique.values()], program, answers, unit: ['lb', 'kg'].includes(data.unit) ? data.unit : null, bodyweight: [...weighIns.values()], deleted, nutrition, ...(programs.length ? { programs } : {}),
      ...(typeof data.exportedAt === 'string' ? { exportedAt: data.exportedAt } : {}) };
    const own = ownVersion(backup);
    const hasFood = Boolean(nutrition) && Object.values(nutrition).some(part => (Array.isArray(part) ? part.length : part && typeof part === 'object' && Object.values(part).some(Boolean)));
    if (!backup.workouts.length && !program && !programs.length && !backup.bodyweight.length && !deleted.length && !hasFood) return { ok: false, error: 'The backup has nothing in it to restore.' };
    let here = [];
    try { here = readAll(); } catch { /* treated as none */ }
    const ids = new Set([...here.map(workout => workout?.id), draftId()]);
    const gone = new Set([...readDeleted(), ...deleted]);
    const dates = new Set(readBodyweight().map(entry => entry.date));
    // What the restore would add to this browser's storage, at most (the food log is kept elsewhere, in IndexedDB).
    const size = value => JSON.stringify(value).length + 1;
    const goneHere = new Set(readDeleted());
    const added = backup.workouts.filter(workout => !ids.has(workout.id)).reduce((sum, workout) => sum + size(workout), 0) +
      backup.bodyweight.filter(entry => !dates.has(entry.date)).reduce((sum, entry) => sum + size(entry), 0) +
      deleted.filter(id => !goneHere.has(id)).reduce((sum, id) => sum + size(id), 0) +
      newPrograms(backup, false).reduce((sum, other) => sum + size(other), 0);
    const left = roomLeft(added);
    if (added > 0 && left < KEEP_FREE) {
      return { ok: false, error: `This file would leave too little room on this phone to save a workout. It adds ${sizeText(added)}, and ` +
        `${sizeText(Math.max(left + added, 0))} is free. Nothing was restored.` };
    }
    return { ok: true, backup, summary: {
      workouts: backup.workouts.length,
      newWorkouts: backup.workouts.filter(workout => !ids.has(workout.id) && !gone.has(workout.id)).length,
      skipped: backup.workouts.filter(workout => !ids.has(workout.id) && gone.has(workout.id)).length,
      weighIns: backup.bodyweight.length, newWeighIns: backup.bodyweight.filter(entry => !dates.has(entry.date)).length,
      program: program ? String(program.name ?? 'Unnamed program') : null, unit: backup.unit,
      exportedAt: typeof data.exportedAt === 'string' ? data.exportedAt : null,
      ...(programs.length ? { programs: programs.length, newPrograms: newPrograms(backup, true).length } : {}),
      ...(own ? { ownVersion: own.name } : {}),
    } };
  }

  // The answers in this browser come first. The file only fills gaps, and a workout can't end up both confirmed and
  // set aside: the browser's answer about it stands. A file that gives both answers about one workout gives neither,
  // so the typo question is asked again. stale: ids of workouts the file's answers can't speak for, because this
  // browser's copy differs from the file's (it was edited) or the workout was deleted. The file's answers about them
  // are left out.
  function mergeAnswers(here, file, stale = new Set()) {
    const ids = list => Array.isArray(list) ? list.filter(id => typeof id === 'string') : [];
    const mine = here && typeof here === 'object' ? here : {};
    const given = file && typeof file === 'object' ? file : {};
    const current = list => ids(list).filter(id => !stale.has(id));
    const theirs = { ...given, confirmed: current(given.confirmed), setAside: current(given.setAside),
      stallReset: given.stallReset && typeof given.stallReset === 'object' && !Array.isArray(given.stallReset)
        ? Object.fromEntries(Object.entries(given.stallReset).filter(([, workoutId]) => !stale.has(workoutId))) : given.stallReset };
    const answered = new Set([...ids(mine.confirmed), ...ids(mine.setAside)]);
    const fileSetAside = new Set(ids(theirs.setAside));
    const fileBoth = new Set(ids(theirs.confirmed).filter(id => fileSetAside.has(id)));
    const join = key => [...new Set([...ids(mine[key]), ...ids(theirs[key]).filter(id => !answered.has(id) && !fileBoth.has(id))])];
    const fill = key => ({ ...(typeof theirs[key] === 'object' && theirs[key] && !Array.isArray(theirs[key]) ? theirs[key] : {}),
      ...(typeof mine[key] === 'object' && mine[key] && !Array.isArray(mine[key]) ? mine[key] : {}) });
    return { ...theirs, ...mine, confirmed: join('confirmed'), setAside: join('setAside'), oldWarmups: fill('oldWarmups'), stallReset: fill('stallReset') };
  }

  // What of a program you edit, as text: not its place (what was skipped, when it started, when it was away).
  const editedPart = program => {
    const { skipped, startDate, away, earlier, ...rest } = restored(program);
    return JSON.stringify(rest);
  };
  // The file's program is here too, in use or saved, and was edited since: { program: the one here, name: what it is
  // called when both are kept }. null when there is nothing to keep apart.
  function ownVersion(backup) {
    if (!backup.program) return null;
    const all = [readProgram(), ...readShelf()].filter(Boolean);
    const program = all.find(other => idOf(other) === idOf(backup.program));
    if (!program || editedPart(program) === editedPart(backup.program)) return null;
    const wanted = `${program.name ?? 'Unnamed program'} (saved here)`;
    return { program, name: window.workoutProgram?.uniqueName?.(wanted, [...all, ...(backup.programs ?? [])].map(other => other.name)) ?? wanted };
  }
  // That version as a program of its own, with an id of its own: the logged workouts and the place in the week stay
  // with the file's program, so this one starts on the day it is first used, like a copy (program.js duplicate).
  function ownCopy({ program, name }, now) {
    const used = new Set([readProgram(), ...readShelf()].map(idOf));
    let id = `p${now.getTime().toString(36)}`;
    while (used.has(id)) id += 'x';
    try { return window.workoutProgram.duplicate(restored(program), { id, name, today: localDay(now) }); } catch { return { ...program, id, name }; }
  }

  // Restores a backup read by readBackup, all or nothing. Workouts and weigh-ins this browser doesn't have are added,
  // and answers are merged. useProgram: also take the file's program and unit, which is refused while a workout is
  // unfinished, because it may belong to the program being replaced. A workout you deleted, here or on the device the
  // file came from, is skipped, and the two lists of deleted ids are joined. Nothing in this browser is deleted.
  // Programs (2026-12-17): the file's programs that aren't here by id are added to the saved ones. With useProgram the
  // file's program comes into use and the one in use here is put aside, not lost (before, it was replaced). A saved
  // program here that the file holds too stays as it is here. Only useProgram takes the file's version of one, its program
  // in use: when that one is also here, in use or saved, and was edited, the version here is kept as a program of its own
  // ("... (saved here)"), so a restore never drops an edit. A difference in its place only is not an edit: then the
  // file's place is taken.
  // Gives { workouts, weighIns, program, skipped, deletions }: what was added, how many deleted workouts were left
  // out, and how many deletions from the file were newly recorded here. Also programs, when saved ones were added: how many;
  // and kept, the name the version edited here was kept under.
  function restoreBackup(backup, { useProgram = false } = {}) {
    return withLock(() => {
      if (useProgram && localStorage.getItem(keys.draft) !== null) throw new Error('unfinished-workout');
      const here = readAll();
      const ids = new Set([...here.map(workout => workout?.id), draftId()]);
      const deletedHere = readDeleted();
      const fileDeleted = Array.isArray(backup.deleted) ? backup.deleted.filter(plainId) : [];
      const gone = new Set([...deletedHere, ...fileDeleted]);
      const fresh = backup.workouts.filter(workout => !ids.has(workout.id));
      const added = fresh.filter(workout => !gone.has(workout.id));
      const skipped = fresh.length - added.length;
      const weighIns = readBodyweight();
      const dates = new Set(weighIns.map(entry => entry.date));
      const newWeighIns = backup.bodyweight.filter(entry => !dates.has(entry.date));
      let answers = null;
      try { answers = JSON.parse(localStorage.getItem(keys.answers)); } catch { /* replaced by the merge */ }
      const pairs = [];
      if (added.length) pairs.push([keys.workouts, JSON.stringify([...here, ...added])]);
      if (newWeighIns.length) pairs.push([keys.bodyweight, JSON.stringify([...weighIns, ...newWeighIns].sort((a, b) => a.date.localeCompare(b.date)))]);
      // The file's answers speak only for a workout the file holds in the same version as this browser, or one it
      // adds. Not for one edited since, one the file leaves out, or one deleted: those answers were about other numbers.
      const fileById = new Map(backup.workouts.map(workout => [workout.id, JSON.stringify(workout)]));
      const stale = new Set([...gone, ...here.filter(workout => isId(workout?.id) && fileById.get(workout.id) !== JSON.stringify(workout)).map(workout => workout.id)]);
      if (backup.answers) pairs.push([keys.answers, JSON.stringify(mergeAnswers(answers, backup.answers, stale))]);
      const program = useProgram && backup.program !== null;
      const current = readProgram();
      const now = new Date();
      const shelf = readShelf();
      // The file's program, when it is only saved, was last in use on the day of the backup: nothing after it was missed.
      const made = new Date(backup.exportedAt ?? NaN);
      const left = made < now ? made : now;
      const fileProgramId = idOf(withId(backup.program));
      const joined = newPrograms(backup, program).map(other => other === backup.program || (fileProgramId !== null && idOf(other) === fileProgramId && !isId(backup.program?.id)) ? paused(other, left, [...here, ...added].filter(isWorkout)) : other);
      const own = program ? ownVersion(backup) : null;
      let keep = program && current && idOf(current) !== idOf(backup.program) ? putFirst(shelf, paused(current, now)) : shelf;
      if (own) keep = [ownCopy(own, now), ...replaceIn(keep, backup.program)];
      // The list goes first, so the program in use is in it before it is written over.
      if (joined.length || keep !== shelf) pairs.push([keys.programs, shelfText([...keep, ...joined])]);
      if (program) pairs.push([keys.program, JSON.stringify(backup.program)]);
      if (program && backup.unit) pairs.push([keys.unit, JSON.stringify(backup.unit)]);
      const deletions = fileDeleted.filter(id => !deletedHere.includes(id)).length;
      if (deletions) pairs.push([keys.deleted, JSON.stringify(addDeleted(deletedHere, fileDeleted))]);
      // Checked again here, on exactly what is written: a restore that would leave too little room writes nothing.
      const grows = pairs.reduce((sum, [key, text]) => {
        const old = localStorage.getItem(key);
        return sum + text.length - (old === null ? -key.length : old.length);
      }, 0);
      if (grows > 0 && roomLeft(grows) < KEEP_FREE) throw new Error('no-room');
      writeTogether(pairs);
      return { workouts: added.length, weighIns: newWeighIns.length, program, skipped, deletions, ...(joined.length ? { programs: joined.length } : {}), ...(own ? { kept: own.name } : {}) };
    });
  }

  // ---------- the coach (built 2026-11-28) ----------
  // Every coach save fails quietly and gives false, so a full browser never stands between you and Start or Finish.
  // They are not under the workout lock: two tabs saving at the same moment can lose a log record, never a workout.
  const quietly = run => {
    try {
      run();
      return true;
    } catch {
      return false;
    }
  };
  // { on, declined: { exerciseId: { 'swap' | 'raise-range': the workout that was last time when you said Not now } } }
  function readCoach() {
    let saved = null;
    try { saved = JSON.parse(localStorage.getItem(keys.coach)); } catch { /* off */ }
    const declined = {};
    for (const [exerciseId, kinds] of Object.entries(saved?.declined ?? {})) {
      if (!kinds || typeof kinds !== 'object') continue;
      const own = {};
      for (const kind of COACH_QUESTIONS) if (typeof kinds[kind] === 'string') own[kind] = kinds[kind];
      declined[exerciseId] = own;
    }
    return { on: saved?.on === true, declined };
  }
  const writeCoach = coach => quietly(() => localStorage.setItem(keys.coach, JSON.stringify(coach)));
  const setCoach = on => writeCoach({ ...readCoach(), on: on === true });
  function declineCoach(exerciseId, kind, workoutId) {
    if (!COACH_QUESTIONS.includes(kind) || typeof workoutId !== 'string') return false;
    const coach = readCoach();
    coach.declined[exerciseId] = { ...(coach.declined[exerciseId] ?? {}), [kind]: workoutId };
    return writeCoach(coach);
  }
  function readCoachLog() {
    try {
      const log = JSON.parse(localStorage.getItem(keys.coachLog));
      return Array.isArray(log) ? log.filter(record => record && typeof record === 'object' && typeof record.id === 'string') : [];
    } catch {
      return [];
    }
  }
  // records: new records, oldest first. changes: { record id: fields to add } for records already in the log,
  // such as what you did. The newest 500 are kept.
  const logCoach = (records = [], changes = {}) => quietly(() => {
    const log = [...readCoachLog(), ...records].map(record => changes[record.id] ? { ...record, ...changes[record.id] } : record);
    localStorage.setItem(keys.coachLog, JSON.stringify(log.slice(-MAX_COACH_LOG)));
  });
  // A workout comes before the coaches' logs. When a draft or a finished workout doesn't fit, the least valuable goes
  // first and the write is tried again: the AI coach's record of what it sent (2026-12-18, final review S1; read only,
  // and coach-ai-client.js drops it itself when it can't be written), then the oldest half of the rules coach's log, then
  // the rest of it. Nothing you typed or logged is ever dropped. Only a full browser is answered this way.
  const isFull = error => /quota/i.test(`${error?.name} ${error?.message}`) || error?.code === 22 || error?.code === 1014;
  const aiLog = 'workout-optimizer:coach-ai-log';
  // First of all, the copy of today's food numbers (food-glance.js, G2, 2026-12-21; security review C2): about 1 KB that
  // the next food read writes again. Its key has a dot, so it is named here, not in keys.
  const foodShown = 'workout-optimizer.food-shown';
  const makeRoom = [
    () => { if (localStorage.getItem(foodShown) === null) return false; localStorage.removeItem(foodShown); return true; },
    () => { if (localStorage.getItem(aiLog) === null) return false; localStorage.removeItem(aiLog); return true; },
    () => {
      if (localStorage.getItem(keys.coachLog) === null) return false;
      const kept = readCoachLog();
      try { localStorage.setItem(keys.coachLog, JSON.stringify(kept.slice(Math.ceil(kept.length / 2)))); } catch { localStorage.removeItem(keys.coachLog); }
      return true;
    },
    () => { if (localStorage.getItem(keys.coachLog) === null) return false; localStorage.removeItem(keys.coachLog); return true; },
  ];
  function withRoom(run) {
    let step = 0;
    for (;;) {
      try {
        return run();
      } catch (error) {
        if (!isFull(error)) throw error;
        let dropped = false;
        while (!dropped && step < makeRoom.length) dropped = makeRoom[step++]();
        if (!dropped) throw error;
      }
    }
  }
  const coachLogName = (now = new Date()) => `workout-coach-log-${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}.json`;

  return {
    readWorkouts, readDraft, readDraftEntry, saveDraftEntry, pounds, validSet,
    readCoach, setCoach, declineCoach, readCoachLog, logCoach, coachLogName,
    isCoachChange: event => event.storageArea === localStorage && [null, keys.coach].includes(event.key),
    saveDraft: (workout, previous) => changeDraft(previous, () => {
      const snapshot = JSON.stringify(workout);
      withRoom(() => localStorage.setItem(keys.draft, snapshot));
      return snapshot;
    }),
    // Saves the draft together with a program or answers, all or nothing. make runs once the saved draft is known
    // to be the one this tab last saw, and gives { draft, program?, answers? }. If it throws, or a write fails,
    // nothing is left changed. So a change refused as stale never leaves half of itself behind.
    commit: (previous, make) => changeDraft(previous, () => {
      const { draft, ...also } = make();
      const snapshot = JSON.stringify(draft);
      const others = Object.entries(also).filter(([key, value]) => ['program', 'answers'].includes(key) && value !== undefined);
      withRoom(() => writeTogether([...others.map(([key, value]) => [keys[key], JSON.stringify(value)]), [keys.draft, snapshot]]));
      return snapshot;
    }),
    finish: (workout, previous) => changeDraft(previous, () => {
      const workouts = readAll();
      if (!workouts.some(saved => saved?.id === workout.id)) withRoom(() => write('workouts', [...workouts, workout]));
      removeDraft();
    }).then(result => {
      // A workout is saved now, so ask the browser to keep the data (once; Home asks too). Not waited for.
      askToKeep();
      return result;
    }),
    discard: previous => changeDraft(previous, removeDraft),
    format, readProgram, readAnswers,
    programSnapshot: () => localStorage.getItem(keys.program),
    saveProgramAndUnit: (program, unit, previous) => withLock(() => {
      if (localStorage.getItem(keys.program) !== previous) throw new Error('program-changed');
      const current = readProgram();
      if ((current?.id ?? null) !== (program?.id ?? null) && readDraft().workout?.programDayId) {
        throw new Error('unfinished-program-workout');
      }
      // A different program takes its place: the one in use is put aside first, never lost (2026-12-17).
      const aside = current && idOf(current) !== idOf(program) ? [[keys.programs, shelfText(putFirst(readShelf(), paused(current, new Date())))]] : [];
      withRoom(() => writeTogether([...aside, [keys.program, JSON.stringify(program)], [keys.unit, JSON.stringify(unit)]]));
    }),
    readSavedPrograms, swapProgram, storeProgram, deleteProgram, changeProgram,
    saveProgram: program => write('program', program),
    clearProgram: () => localStorage.removeItem(keys.program),
    saveAnswers: answers => write('answers', answers),
    isWorkoutChange: event => event.storageArea === localStorage &&
      [null, keys.workouts, keys.draft, keys.program, keys.programs, keys.answers, keys.unit, keys.bodyweight, keys.deleted].includes(event.key),
    readUnit, updateWorkout, deleteWorkout, readDeleted, cleanNote, withExerciseNote,
    saveUnit: unit => write('unit', unit),
    hasDraft: () => localStorage.getItem(keys.draft) !== null,
    readBodyweight, saveBodyweight, removeBodyweight,
    exportAll, backupName, readBackup, restoreBackup, restoreFields,
    readLastExport, markExported, readExportMarks, lastFoodExport, lastFoodSettings, backupMarks, fingerprint, nutritionSettings, backupReminder, dataSize, storageUsed, sizeText, askToKeep, keepState,
  };
})();
