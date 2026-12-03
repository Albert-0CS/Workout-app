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
})(window);
