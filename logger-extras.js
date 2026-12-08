// Two small helpers for the logger, added 2026-12-02: the rest timer (window.restTimer) and the note on each exercise
// (window.exerciseNotes). Both are plain arithmetic on what they are given, so tools/test-logger-extras.cjs can test them.
//
// The rest timer (decided 2026-12-02, "Decision - Rest Timer" in the vault). It starts when you log a set, counts
// down in the logger, and one tap dismisses it. It is worked out from a saved end time, never from a ticking count,
// so a reload or a locked phone can't throw it off. The arithmetic here is pure; the two save functions are quiet
// (a full or blocked storage never stops a set being logged). Neither key is in a backup: they are about this device.
(root => {
  const keys = { timer: 'workout-optimizer:rest-timer', lengths: 'workout-optimizer:rest-lengths' };
  // How long a rest is, in seconds, until you change it with − and +. A warm-up needs less.
  const DEFAULTS = { work: 120, warmup: 60 };
  const STEP = 15;
  const MIN = 15;
  const MAX = 600;
  // A finished rest stays on screen this long (unless dismissed), then goes away by itself.
  const KEEP_DONE_MS = 15 * 60 * 1000;

  const kindOf = warmup => warmup === true ? 'warmup' : 'work';
  // A length in seconds, on the 15-second steps, from 15 seconds to 10 minutes. Anything else gives fallback.
  const cleanLength = (value, fallback) => Number.isFinite(value)
    ? Math.min(MAX, Math.max(MIN, Math.round(value / STEP) * STEP)) : fallback;
  // The lengths saved on this device, with the defaults for any missing or unreadable.
  const readLengths = saved => ({
    work: cleanLength(saved?.work, DEFAULTS.work),
    warmup: cleanLength(saved?.warmup, DEFAULTS.warmup),
  });

  // A new rest, started at now (ms). warmup: the set just logged was a warm-up.
  function start({ workoutId, warmup = false, lengths, now }) {
    const kind = kindOf(warmup);
    return { workoutId, kind, startedAt: now, endsAt: now + readLengths(lengths)[kind] * 1000 };
  }

  // What to show at now, for the workout that is open: null (nothing), or { remaining, total, done }, in ms.
  // A rest from another workout, one that can't be read, or one finished more than 15 minutes ago shows nothing.
  function state(timer, { workoutId, now }) {
    if (!timer || typeof timer !== 'object' || typeof workoutId !== 'string' || timer.workoutId !== workoutId) return null;
    const { startedAt, endsAt } = timer;
    if (!Number.isFinite(startedAt) || !Number.isFinite(endsAt) || endsAt <= startedAt || endsAt - startedAt > MAX * 1000 + 60000) return null;
    if (now - endsAt > KEEP_DONE_MS) return null;
    const total = endsAt - startedAt;
    // A clock moved back shows the whole rest, never more.
    const remaining = Math.min(total, Math.max(0, endsAt - now));
    return { remaining, total, done: remaining === 0 };
  }

  // − or + on a running rest: it moves the end by delta seconds (never past now, never over 10 minutes from now),
  // and the length for that kind of set moves too, so the next rest starts on it. Gives { timer, lengths }.
  function adjust(timer, lengths, delta, now) {
    const own = readLengths(lengths);
    const endsAt = Math.min(now + MAX * 1000, Math.max(now, timer.endsAt + delta * 1000));
    // The start moves up when the rest would be longer than 10 minutes in all, and is always before the end.
    const startedAt = Math.min(Math.max(timer.startedAt, endsAt - MAX * 1000), endsAt - 1000);
    return { timer: { ...timer, startedAt, endsAt }, lengths: { ...own, [timer.kind]: cleanLength(own[timer.kind] + delta, own[timer.kind]) } };
  }

  // 2:00, 1:05, 0:09. Seconds round up, so 0:00 shows only once the rest is over.
  function clock(ms) {
    const seconds = Math.max(0, Math.ceil(ms / 1000));
    return Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0');
  }
  // For a screen reader: "1 minute 30 seconds".
  function spoken(seconds) {
    const m = Math.floor(seconds / 60);
    const s = seconds % 60;
    return [m ? m + (m === 1 ? ' minute' : ' minutes') : '', s ? s + (s === 1 ? ' second' : ' seconds') : ''].filter(Boolean).join(' ') || '0 seconds';
  }

  // Quiet storage. store: localStorage, or a stand-in in the tests.
  const readJson = (store, key) => {
    try { return JSON.parse(store.getItem(key)); } catch { return null; }
  };
  const quietly = run => {
    try { run(); return true; } catch { return false; }
  };
  const load = store => ({ timer: readJson(store, keys.timer), lengths: readLengths(readJson(store, keys.lengths)) });
  const saveTimer = (store, timer) => quietly(() => timer ? store.setItem(keys.timer, JSON.stringify(timer)) : store.removeItem(keys.timer));
  const saveLengths = (store, lengths) => quietly(() => store.setItem(keys.lengths, JSON.stringify(readLengths(lengths))));

  root.restTimer = { keys, DEFAULTS, STEP, MIN, MAX, KEEP_DONE_MS, kindOf, cleanLength, readLengths, start, state, adjust, clock, spoken,
    load, saveTimer, saveLengths };

  // ---------- the note on each exercise ----------
  // The note to show the next time you log an exercise: the newest one on it, from the last 5 times you did it, as
  // { note, date, latest }. latest: it is from the last time. null when none of those 5 has a note.
  // workouts: finished workouts, oldest first, as the logger holds them. A note never changes a target: only this reads it.
  const LOOK_BACK = 5;
  function lastNote(workouts, exerciseId) {
    let seen = 0;
    for (let i = (Array.isArray(workouts) ? workouts.length : 0) - 1; i >= 0 && seen < LOOK_BACK; i--) {
      const entries = (Array.isArray(workouts[i]?.exercises) ? workouts[i].exercises : [])
        .filter(entry => entry?.exerciseId === exerciseId && Array.isArray(entry.sets) && entry.sets.length);
      if (!entries.length) continue;
      const note = entries.map(entry => typeof entry.note === 'string' ? entry.note.trim() : '').find(Boolean);
      if (note) return { note, date: workouts[i].date, latest: seen === 0 };
      seen++;
    }
    return null;
  }

  root.exerciseNotes = { LOOK_BACK, lastNote };

  // ---------- the order of a workout's exercises (logger redesign, 2026-12-08) ----------
  // The logger draws three groups: Done (above), Now (the open exercise, draft.active) and Up next (below). Which group
  // an exercise is in is worked out from the draft each time it is drawn. "Done" is saved as an optional done: true on
  // the draft's exercise: you tapped Finish exercise, or you moved on from it with its sets logged. A draft saved by an
  // older version has no such field, so there an exercise you left with all its planned sets in (or, with no plan, with
  // any set in) counts as done. Older versions ignore the field, and a finished workout never keeps it.
  // These functions never change what they are given; each gives a new list of exercises.
  const isWorkingSet = set => set?.warmup !== true;
  const workingSets = item => (Array.isArray(item?.sets) ? item.sets : []).filter(isWorkingSet).length;
  // Every planned set is in. An exercise with no plan is never complete by itself.
  const complete = item => Number.isInteger(item?.plannedSets) && item.plannedSets > 0 && workingSets(item) >= item.plannedSets;
  function isDone(item, active) {
    if (!item || item.exerciseId === active) return false;
    if (item.done === true) return true;
    if (item.done !== undefined) return false;
    return item.sets.length > 0 && (!item.plannedSets || complete(item));
  }
  function groups(exercises, active) {
    const list = Array.isArray(exercises) ? exercises : [];
    const now = list.find(item => item.exerciseId === active) ?? null;
    return { done: list.filter(item => isDone(item, active)), now, next: list.filter(item => item !== now && !isDone(item, active)) };
  }
  // The order on screen, which is the order the workout is saved in.
  const ordered = (exercises, active) => {
    const { done, now, next } = groups(exercises, active);
    return [...done, ...(now ? [now] : []), ...next];
  };
  const withoutDone = item => {
    if (!('done' in item)) return item;
    const { done, ...rest } = item;
    return rest;
  };
  // An exercise as it stops being the open one: done once anything is logged on it, otherwise back to Up next.
  const leaving = item => item.sets.length ? { ...item, done: true } : withoutDone(item);
  // Moving on from it needs your yes first: it has sets in, but not every planned one (or it has no plan).
  const inProgress = item => Boolean(item) && item.sets.length > 0 && !complete(item);

  // Finish exercise: the open exercise is done, it goes to the foot of Done, and the first of Up next opens.
  function finish(exercises, active) {
    const { done, now, next } = groups(exercises, active);
    if (!now) return { exercises: ordered(exercises, active), active, next: null };
    const opened = next[0] ? withoutDone(next[0]) : null;
    return { exercises: [...done, { ...now, done: true }, ...(opened ? [opened] : []), ...next.slice(1)],
      active: opened?.exerciseId ?? null, next: opened?.exerciseId ?? null };
  }

  // Makes an Up next exercise the open one. The open one takes its place in Up next, or goes to Done when it has sets
  // ("Swap with current exercise", and Move up / Move down across the open exercise). With no open exercise, it opens.
  // Gives null when toId is not in Up next. left: the exercise that stopped being the open one, or null.
  function switchTo(exercises, active, toId) {
    const { done, now, next } = groups(exercises, active);
    const at = next.findIndex(item => item.exerciseId === toId);
    if (at < 0) return null;
    const opened = withoutDone(next[at]);
    const left = now ? leaving(now) : null;
    const rest = next.filter((item, index) => index !== at);
    if (left && !left.done) rest.splice(at, 0, left);
    return { exercises: [...done, ...(left?.done ? [left] : []), opened, ...rest], active: opened.exerciseId, left: now?.exerciseId ?? null };
  }

  // What Move up and Move down can do for one exercise: false (can't), 'order' (only the order changes) or 'switch'
  // (the open exercise changes). Done exercises move among Done; Up next among Up next, and the first one up takes
  // the open exercise's place; the open exercise moves down into Up next's first place. Nothing moves above Done.
  function moves(exercises, active, id) {
    const { done, now, next } = groups(exercises, active);
    const inDone = done.findIndex(item => item.exerciseId === id);
    if (inDone >= 0) return { up: inDone > 0 && 'order', down: inDone < done.length - 1 && 'order' };
    if (now?.exerciseId === id) return { up: false, down: next.length > 0 && 'switch' };
    const inNext = next.findIndex(item => item.exerciseId === id);
    if (inNext < 0) return { up: false, down: false };
    return { up: inNext > 0 ? 'order' : now ? 'switch' : false, down: inNext < next.length - 1 && 'order' };
  }
  // direction: -1 (up) or 1 (down). Gives { exercises, active, left } or null when it can't move that way.
  function move(exercises, active, id, direction) {
    const can = moves(exercises, active, id)[direction < 0 ? 'up' : 'down'];
    if (!can) return null;
    const { done, now, next } = groups(exercises, active);
    if (can === 'switch') return switchTo(exercises, active, now.exerciseId === id ? next[0].exerciseId : id);
    const swapIn = list => {
      const copy = [...list];
      const at = copy.findIndex(item => item.exerciseId === id);
      [copy[at], copy[at + direction]] = [copy[at + direction], copy[at]];
      return copy;
    };
    const inDone = done.some(item => item.exerciseId === id);
    return { exercises: [...(inDone ? swapIn(done) : done), ...(now ? [now] : []), ...(inDone ? next : swapIn(next))], active, left: null };
  }

  // A set changed outside the open exercise (the Done and Up next pop-ups). index null adds the set at the end; set
  // null deletes the set at index. An exercise left with no sets is no longer done.
  function changeSet(exercises, id, index, set) {
    return exercises.map(item => {
      if (item.exerciseId !== id) return item;
      const sets = [...item.sets];
      if (index === null) sets.push(set);
      else if (set === null) sets.splice(index, 1);
      else sets[index] = set;
      const next = { ...item, sets };
      return sets.length ? next : withoutDone(next);
    });
  }

  // The typed set, checked as the logger checks Log set. weight: the text typed; reps: the number typed (NaN when not a
  // number); unit 'lb' or 'kg'; rir 0 to 4 or null; needRating: a working set must have its rating (the pop-ups ask for
  // it with the set). valid: workoutStorage.validSet. Gives { set } or { field: 'weight' | 'reps' | 'rir', message }.
  function readTypedSet({ weight, reps, unit, warmup, rir, needRating = false }, valid) {
    const text = String(weight ?? '').trim().replace(',', '.');
    const number = /^(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(text) ? Number(text) : NaN;
    if (!Number.isFinite(number)) return { field: 'weight', message: 'Enter a weight of 0 or greater.' };
    if (!Number.isFinite(reps) || reps < 1) return { field: 'reps', message: 'Enter the reps, 1 or more.' };
    if (!Number.isInteger(reps)) return { field: 'reps', message: 'Enter whole reps.' };
    if (!Number.isSafeInteger(reps)) return { field: 'reps', message: 'Enter a smaller number of reps.' };
    const set = { weight: number, unit, reps };
    if (warmup) set.warmup = true;
    else if (Number.isInteger(rir) && rir >= 0 && rir <= 4) set.rir = rir;
    else if (needRating) return { field: 'rir', message: 'Pick how many more reps you could have done.' };
    if (typeof valid === 'function' && !valid(set)) return { field: 'weight', message: 'Enter a smaller weight or number of reps.' };
    return { set };
  }

  // A Done box's chips (2026-12-08, the reviewer's ruling): one chip for each run of sets in a row at the same weight,
  // unit and kind (warm-up or working), "185 lb × 8, 8, 7". Gives [{ weight, unit, warmup, reps: [..], indexes: [..] }].
  function setRuns(sets) {
    const runs = [];
    (Array.isArray(sets) ? sets : []).forEach((set, index) => {
      const warmup = set.warmup === true;
      const last = runs.at(-1);
      if (last && last.weight === set.weight && last.unit === set.unit && last.warmup === warmup) {
        last.reps.push(set.reps);
        last.indexes.push(index);
      } else runs.push({ weight: set.weight, unit: set.unit, warmup, reps: [set.reps], indexes: [index] });
    });
    return runs;
  }

  // "Tap the set number to mark a warm-up.": shown on the open exercise before its first set, until a warm-up has been
  // logged anywhere in the workout (so someone who uses W stops seeing it).
  function warmupHint(exercises, active) {
    const list = Array.isArray(exercises) ? exercises : [];
    const now = list.find(item => item.exerciseId === active);
    return Boolean(now) && !now.sets.length && !list.some(item => item.sets.some(set => set.warmup === true));
  }

  root.loggerOrder = { isDone, complete, groups, ordered, leaving, inProgress, finish, switchTo, moves, move, changeSet, readTypedSet, setRuns, warmupHint };
})(window);
