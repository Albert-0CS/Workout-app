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

  // ---------- the tone when a rest ends (2026-12-09, run D2) ----------
  // An iPhone can't buzz (navigator.vibrate does nothing in Safari), so "Rest over" also plays a short two-note tone
  // through Web Audio. Safari only lets a page make sound after a tap, so the logger calls unlock() from the tap on a
  // set's tick (and the sound switch); play() then works when the rest ends while the page is open. The switch is
  // remembered on this device under its own key (never in a backup): 'off' mutes it; anything else, or nothing, is on.
  // Nothing here throws: a phone with no audio, or a blocked one, simply stays silent.
  const soundKey = 'workout-optimizer:rest-sound';
  const readSoundOn = store => {
    try { return store.getItem(soundKey) !== 'off'; } catch { return true; }
  };
  const saveSoundOn = (store, on) => quietly(() => store.setItem(soundKey, on ? 'on' : 'off'));
  // The two notes: a fifth up, soft, about half a second in all. [frequency in Hz, start in s, length in s].
  const NOTES = [[880, 0, 0.22], [1318.5, 0.16, 0.34]];
  const PEAK = 0.22;
  function chime(win) {
    const Context = win ? win.AudioContext || win.webkitAudioContext : null;
    let context = null;
    const usable = () => context && context.state !== 'closed';
    // Safari leaves a context 'suspended' before a tap and 'interrupted' after a lock, a call or another app's sound:
    // anything but 'running' is woken (review 2, S9).
    const wake = () => {
      if (context.state !== 'running') context.resume().catch(() => {});
    };
    return {
      available: typeof Context === 'function',
      // Called from a tap. Makes (or wakes) the audio and plays one silent sample, which is what unlocks it on an iPhone.
      // Where Safari has navigator.audioSession (16.4 on), the page asks for 'ambient' first: the tone mixes with music
      // from another app instead of pausing it, and the ringer switch silences it (the lead's ruling, 2026-12-13).
      unlock() {
        if (typeof Context !== 'function') return false;
        try {
          const session = win.navigator?.audioSession;
          if (session && session.type !== 'ambient') session.type = 'ambient';
        } catch { /* the default session */ }
        try {
          if (!usable()) context = new Context();
          wake();
          const buffer = context.createBuffer(1, 1, 22050);
          const source = context.createBufferSource();
          source.buffer = buffer;
          source.connect(context.destination);
          source.start(0);
          return true;
        } catch {
          return false;
        }
      },
      // The tone. Gives false when there is nothing to play it on (never unlocked, or no audio).
      play() {
        if (!usable()) return false;
        try {
          wake();
          const at = context.currentTime + 0.02;
          for (const [frequency, start, length] of NOTES) {
            const tone = context.createOscillator();
            const gain = context.createGain();
            tone.type = 'sine';
            tone.frequency.value = frequency;
            gain.gain.setValueAtTime(0.0001, at + start);
            gain.gain.exponentialRampToValueAtTime(PEAK, at + start + 0.015);
            gain.gain.exponentialRampToValueAtTime(0.0001, at + start + length);
            tone.connect(gain);
            gain.connect(context.destination);
            tone.start(at + start);
            tone.stop(at + start + length + 0.02);
          }
          return true;
        } catch {
          return false;
        }
      },
    };
  }
  root.restSound = { key: soundKey, NOTES, readSoundOn, saveSoundOn, chime };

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
    // A saved set's fields. A new one must be in the restore's setFields too (workout-storage.js; tools/test-backup.cjs).
    const set = { weight: number, unit, reps };
    if (warmup) set.warmup = true;
    else if (Number.isInteger(rir) && rir >= 0 && rir <= 4) set.rir = rir;
    // The weight and reps are checked before the rating is asked for, so a weight over the limit is said at the tick,
    // not after a pick (final review C5).
    if (typeof valid === 'function' && !valid(set)) return { field: 'weight', message: 'Enter a smaller weight or number of reps.' };
    if (!warmup && !('rir' in set) && needRating) return { field: 'rir', message: 'Pick how many more reps you could have done.' };
    return { set };
  }

  // A Done box's chips (2026-12-08, the reviewer's ruling): one chip for each run of sets in a row at the same weight,
  // unit and kind (warm-up or working), "185 lb × 8, 8, 7". Gives [{ weight, unit, warmup, reps: [..], indexes: [..] }].
  // No weight is no weight in either unit (as progression.js sameWeight has it), so 0 kg then 0 lb is one run.
  function setRuns(sets) {
    const runs = [];
    (Array.isArray(sets) ? sets : []).forEach((set, index) => {
      const warmup = set.warmup === true;
      const last = runs.at(-1);
      if (last && last.weight === set.weight && (last.unit === set.unit || set.weight === 0) && last.warmup === warmup) {
        last.reps.push(set.reps);
        last.indexes.push(index);
      } else runs.push({ weight: set.weight, unit: set.unit, warmup, reps: [set.reps], indexes: [index] });
    });
    return runs;
  }

  // A weight's words: "185 lb", or "Bodyweight" for no weight on a bodyweight exercise (the lead's ruling, 2026-12-13:
  // only there; an empty plate-loaded sled stays "0 lb"). bodyweight: whether the exercise is one.
  const weightWords = (weight, unit, bodyweight = false) => weight === 0 && bodyweight ? 'Bodyweight' : weight + ' ' + unit;
  // One run's words, as its chip shows them: "185 lb × 8, 8, 7", "Bodyweight × 12, 10".
  const runText = (run, bodyweight = false) => weightWords(run.weight, run.unit, bodyweight) + ' × ' + run.reps.join(', ');
  // A finished exercise's line (2026-12-09, the showcase review's item 3): its working sets in runs at one weight, the
  // same words as the Done box's chips, "150 lb × 10 · 135 lb × 9, 8". Warm-ups are left out; with only warm-ups it
  // counts them; with nothing logged it says so.
  function workingSummary(sets, bodyweight = false) {
    const list = Array.isArray(sets) ? sets : [];
    const working = list.filter(isWorkingSet);
    if (!working.length) return list.length ? list.length + ' warm-up set' + (list.length === 1 ? '' : 's') : 'No sets logged';
    return setRuns(working).map(run => runText(run, bodyweight)).join(' · ');
  }

  // Today's top set against last time's (2026-12-09, P16: a number beside the one before it). The top set is the
  // heaviest working set (in pounds, to 0.01), more reps winning a tie. Gives { text, change: 'up' | 'down' | 'same' },
  // or null when either day has no working set. Weights are said in today's unit. Between units, less than 1 lb (or
  // 0.5 kg) is the same weight, so 225 lb after 102 kg is not "+0.1 lb" (review 2, C6). The page leaves it out for an
  // assisted exercise, whose weight is the help (review 2, S7).
  const LB_PER_KG = 2.20462;
  const inLb = set => set.unit === 'kg' ? set.weight * LB_PER_KG : set.weight;
  const topSet = sets => sets.filter(isWorkingSet).reduce((best, set) => {
    if (!best) return set;
    const diff = Math.round((inLb(set) - inLb(best)) * 100);
    return diff > 0 || (diff === 0 && set.reps > best.reps) ? set : best;
  }, null);
  const tenth = value => Math.round(value * 10) / 10;
  function changeFromLast(today, last) {
    const now = topSet(Array.isArray(today) ? today : []);
    const before = topSet(Array.isArray(last) ? last : []);
    if (!now || !before) return null;
    const beforeWeight = now.unit === before.unit ? before.weight : now.unit === 'kg' ? before.weight / LB_PER_KG : before.weight * LB_PER_KG;
    const weight = tenth(now.weight - beforeWeight);
    const least = now.unit === before.unit ? 0.1 : now.unit === 'kg' ? 0.5 : 1;
    if (Math.abs(weight) >= least && !(now.weight === 0 && before.weight === 0)) {
      return { change: weight > 0 ? 'up' : 'down', text: (weight > 0 ? '+' : '−') + Math.abs(weight) + ' ' + now.unit + ' on your top set since last time' };
    }
    const reps = now.reps - before.reps;
    if (!reps) return { change: 'same', text: 'Same top set as last time' };
    return { change: reps > 0 ? 'up' : 'down', text: (reps > 0 ? '+' : '−') + Math.abs(reps) + (Math.abs(reps) === 1 ? ' rep' : ' reps') + ' on your top set since last time' };
  }

  // "Tap the set number to mark a warm-up.": shown on the open exercise before its first set, until a warm-up has been
  // logged anywhere in the workout (so someone who uses W stops seeing it).
  function warmupHint(exercises, active) {
    const list = Array.isArray(exercises) ? exercises : [];
    const now = list.find(item => item.exerciseId === active);
    return Boolean(now) && !now.sets.length && !list.some(item => item.sets.some(set => set.warmup === true));
  }

  root.loggerOrder = { isDone, complete, groups, ordered, leaving, inProgress, finish, switchTo, moves, move, changeSet, readTypedSet, setRuns, warmupHint,
    weightWords, runText, workingSummary, topSet, changeFromLast };

  // ---------- RIR in the set row (Feel plan, Part 2, 2026-12-21) ----------
  // Reps in reserve is picked from a small menu at the row's RIR box: F (failure), 1, 2 and 3+. What is saved is as
  // before: F is 0, then 1, 2 and 3. A set saved as 4 ("4 or more", before this change) still reads, shows as "3+" and
  // keeps its 4 until a new pick is made, so progression.js and coach.js see the same numbers (lotsRating is 3).
  const CHOICES = Object.freeze([
    Object.freeze({ value: 0, text: 'F', spoken: 'Failure' }),
    Object.freeze({ value: 1, text: '1', spoken: '1' }),
    Object.freeze({ value: 2, text: '2', spoken: '2' }),
    Object.freeze({ value: 3, text: '3+', spoken: '3 or more' }),
  ]);
  // A saved rating: a whole number from 0 to 4 (4 only from before this change).
  const isRating = rir => Number.isInteger(rir) && rir >= 0 && rir <= 4;
  // The choice a saved rating shows as: 0 to 3 as they are, an old 4 as 3+. null for none.
  const choiceOf = rir => isRating(rir) ? Math.min(rir, 3) : null;
  // The box's text: "F", "1", "2", "3+", or '' for none.
  const rirText = rir => isRating(rir) ? CHOICES[choiceOf(rir)].text : '';
  // Its words for a screen reader: "Failure", "1 rep left", "2 reps left", "3 or more reps left", or ''.
  const rirSpoken = rir => !isRating(rir) ? '' : rir === 0 ? 'Failure' : CHOICES[choiceOf(rir)].spoken + (rir === 1 ? ' rep left' : ' reps left');
  // A working set logged with no rating (a draft from before this change can hold one): it is still owed.
  const owed = set => Boolean(set) && set.warmup !== true && !isRating(set.rir);

  // The menu, drawn at its box. One is open at a time. anchor: the box (a button); value: the saved or picked rating;
  // onPick(value, event) runs after it closes on a pick; onClose() after it closes any other way. In a modal dialog it is
  // drawn inside the dialog, so it can be reached. Escape, a tap outside it and Tab close it; arrows move between
  // choices. Its look and its short fade are workout.css's (.rir-menu); under reduced motion it only fades.
  let openMenu = null;
  // After a pick, a see-through shield lies where the menu was for SHIELD_MS, so the second half of a double tap never
  // reaches what was under the menu (review F2-1 M1). A new menu takes it away at once, so fast logging is never slowed.
  const SHIELD_MS = 400;
  let shield = null;
  function dropShield() {
    if (!shield) return;
    clearTimeout(shield.timer);
    try { shield.node.hidePopover?.(); } catch { /* gone */ }
    shield.node.remove();
    shield = null;
  }
  function raiseShield(menuNode, container, usePopover) {
    dropShield();
    const doc = menuNode.ownerDocument;
    const node = doc.createElement('div');
    node.className = 'rir-shield';
    node.setAttribute('aria-hidden', 'true');
    for (const prop of ['left', 'top']) node.style[prop] = menuNode.style[prop];
    node.style.width = menuNode.offsetWidth + 'px';
    node.style.height = menuNode.offsetHeight + 'px';
    const swallow = event => { event.preventDefault(); event.stopPropagation(); };
    for (const type of ['pointerdown', 'pointerup', 'mousedown', 'mouseup', 'touchstart', 'touchend', 'click', 'dblclick']) node.addEventListener(type, swallow);
    if (usePopover) node.popover = 'manual';
    container.append(node);
    if (usePopover) node.showPopover();
    shield = { node, timer: setTimeout(dropShield, SHIELD_MS) };
  }
  // closeMenu({ picked }): onClose runs only when it closes without a pick.
  function closeMenu({ focus = false, picked = false } = {}) {
    const menu = openMenu;
    if (!menu) return;
    openMenu = null;
    menu.cleanup();
    if (focus && menu.anchor.isConnected) menu.anchor.focus({ preventScroll: true });
    if (!picked) menu.onClose?.();
  }
  function openRirMenu({ anchor, value = null, onPick, onClose = null, label = 'Reps in reserve' }) {
    const doc = anchor.ownerDocument;
    const win = doc.defaultView;
    const reopening = openMenu?.anchor === anchor;
    closeMenu();
    dropShield();
    if (reopening) return null;   // a second tap on the box closes it
    const node = doc.createElement('div');
    node.className = 'rir-menu';
    node.setAttribute('role', 'menu');
    node.setAttribute('aria-label', label);
    const chosen = choiceOf(value);
    const container = anchor.closest('dialog') ?? doc.body;
    const usePopover = typeof node.showPopover === 'function';
    const items = CHOICES.map(choice => {
      const item = doc.createElement('button');
      item.type = 'button';
      item.className = 'rir-choice' + (choice.value === 0 ? ' rir-fail' : '');
      item.textContent = choice.text;
      item.dataset.rirPick = String(choice.value);
      item.setAttribute('role', 'menuitemradio');
      item.setAttribute('aria-checked', String(choice.value === chosen));
      if (choice.text !== choice.spoken) item.setAttribute('aria-label', choice.spoken);
      item.tabIndex = -1;
      item.addEventListener('click', event => {
        const pick = openMenu?.pick;
        if (event.detail > 0) raiseShield(node, container, usePopover);
        closeMenu({ picked: true });
        pick?.(choice.value, event);
      });
      return item;
    });
    node.append(...items);
    if (usePopover) node.popover = 'manual';
    container.append(node);
    if (usePopover) node.showPopover();
    // Above the box when there is room, otherwise under it; its right edge on the box's, kept 8 px inside the screen.
    const place = () => {
      const box = anchor.getBoundingClientRect();
      const width = node.offsetWidth;
      const height = node.offsetHeight;
      const viewWidth = doc.documentElement.clientWidth || win.innerWidth;
      const left = Math.max(8, Math.min(box.right - width, viewWidth - width - 8));
      const top = box.top - height - 6 >= 8 ? box.top - height - 6 : box.bottom + 6;
      node.style.left = Math.round(left) + 'px';
      node.style.top = Math.round(top) + 'px';
    };
    place();
    // A tap outside closes the menu and does nothing else, as an iPhone menu does (review F2-1 C1). A scroll that starts
    // outside it closes it too (no click follows a scroll).
    const onDown = event => {
      // A press the page held off (workout.js's tap guard) is not a tap outside.
      if (event.defaultPrevented || node.contains(event.target) || anchor.contains(event.target)) return;
      closeMenu();
      // The click of this same press is eaten; nothing else (a new press, or 600 ms, ends it).
      const down = event.target;
      if (!(down instanceof win.Element)) return;
      const stop = () => { doc.removeEventListener('click', eat, true); doc.removeEventListener('pointerdown', stop, true); };
      const eat = click => { if (down.contains(click.target)) { click.preventDefault(); click.stopPropagation(); } stop(); };
      win.setTimeout(() => {
        doc.addEventListener('click', eat, true);
        doc.addEventListener('pointerdown', stop, true);
      });
      win.setTimeout(stop, 600);
    };
    const onKey = event => {
      const at = items.indexOf(doc.activeElement);
      if ((event.key === 'Enter' || event.key === ' ') && event.repeat) event.preventDefault();   // a held key picks nothing
      else if (event.key === 'Escape') {
        event.preventDefault();
        event.stopPropagation();
        closeMenu({ focus: true });
      } else if (event.key === 'Tab') closeMenu();
      else if (['ArrowRight', 'ArrowDown', 'ArrowLeft', 'ArrowUp', 'Home', 'End'].includes(event.key)) {
        event.preventDefault();
        const forward = event.key === 'ArrowRight' || event.key === 'ArrowDown';
        const next = event.key === 'Home' || (at < 0 && forward) ? 0 : event.key === 'End' || at < 0 ? items.length - 1
          : (at + (forward ? 1 : -1) + items.length) % items.length;
        items[next].focus();
      }
    };
    doc.addEventListener('pointerdown', onDown, true);
    node.addEventListener('keydown', onKey);
    win.addEventListener('resize', place);
    win.addEventListener('scroll', place, true);
    anchor.setAttribute('aria-expanded', 'true');
    openMenu = {
      anchor, pick: onPick, onClose,
      cleanup() {
        doc.removeEventListener('pointerdown', onDown, true);
        win.removeEventListener('resize', place);
        win.removeEventListener('scroll', place, true);
        anchor.setAttribute('aria-expanded', 'false');
        try { if (usePopover) node.hidePopover(); } catch { /* already hidden */ }
        node.remove();
      },
    };
    // Focus goes to the choice already made, else to the menu itself (arrows move in): never straight onto F, so an Enter
    // pressed twice or held in the reps box cannot log a set as Failure unasked (review F2-2 S2).
    node.tabIndex = -1;
    (chosen === null ? node : items[chosen]).focus({ preventScroll: true });
    return node;
  }
  const menuOpenFor = anchor => Boolean(openMenu) && (anchor === undefined || openMenu.anchor === anchor);

  root.rirMenu = { CHOICES, isRating, choiceOf, text: rirText, spoken: rirSpoken, owed, open: openRirMenu, close: closeMenu, isOpen: menuOpenFor };
})(window);
