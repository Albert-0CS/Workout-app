// Personal bests (added 2026-12-03). The one definition every page uses: Home's stats, the logger's marker, the
// workout summary, the History page and each exercise's history. Plain arithmetic on saved workouts, with no storage
// or page access, like progression.js. Tests: node tools/test-history.cjs.
//
// What counts as a personal best (Decision - Strength Definition, 2026-11-28: strength is the heaviest set):
// - Only working sets count. A set marked as a warm-up never does, nor one without a weight of 0 or more and 1 rep or more.
// - Weights are compared in pounds (kg x 2.20462, as workout-storage.js), to the nearest 0.01 lb, so 100 kg and
//   220.46 lb are the same weight.
// - One set is stronger than another when it is heavier. At the same weight, the one with more reps is stronger.
//   Same weight and same reps is a tie, and a tie is not a best: you have to beat your best, not match it.
// - A workout's personal best for an exercise is its strongest set of that exercise, when that set is stronger than
//   every set of the exercise in your earlier workouts. So there is at most one per exercise per workout, and when two
//   sets in the workout tie, the first one is marked.
// - The first time you do an exercise there is nothing to beat, so it is not a personal best.
// - "Earlier" is by workout date, then by the time it was finished. A workout in progress comes after every saved
//   workout on or before its date.
// - Assisted exercises (an id starting "assisted-", such as Assisted Pull-Up and Assisted Dip) have no personal bests:
//   the weight logged there is the help, so more of it is not progress (review ruling A3, 2026-12-03). Their pages and
//   any saved sets of them stay; they are only left out here, until the app can record help as help.
// - A workout you answered "No, a typo" about (the answers' setAside list, see workout-storage.js) is left out until
//   you fix it: a mistyped 720 lb neither shows as a best nor blocks your later ones. Pass those ids as { setAside }.
((root) => {
  const KG_TO_LB = 2.20462;
  const pounds = set => set.unit === 'kg' ? set.weight * KG_TO_LB : set.weight;
  // Hundredths of a pound, so a weight typed in kg and the same weight in lb compare equal.
  const load = set => Math.round(pounds(set) * 100);

  function counts(set) {
    return Boolean(set) && set.warmup !== true && typeof set.weight === 'number' && Number.isFinite(set.weight) && set.weight >= 0 &&
      ['lb', 'kg'].includes(set.unit ?? 'lb') && Number.isSafeInteger(set.reps) && set.reps > 0;
  }

  // Above 0 when a is stronger than b, below 0 when weaker, 0 on a tie.
  const compare = (a, b) => load(a) - load(b) || a.reps - b.reps;

  // The strongest working set in a list, with its index, or null. On a tie the first one wins.
  function strongest(sets) {
    let best = null;
    (Array.isArray(sets) ? sets : []).forEach((set, index) => {
      if (counts(set) && (!best || compare(set, best.set) > 0)) best = { set, index };
    });
    return best;
  }

  // No personal bests where the weight logged is the help (see above).
  const assisted = exerciseId => /^assisted-/.test(exerciseId);

  const finished = workout => Date.parse(workout?.finishedAt) || 0;
  // Oldest first, by date and then by the time it was finished (as Home sorts). The list itself is not changed.
  const chronological = workouts => [...workouts].sort((a, b) => a.date.localeCompare(b.date) || finished(a) - finished(b));

  // Each exercise's strongest set in one workout: Map exerciseId -> { set, exerciseIndex, setIndex }.
  function workoutTops(workout) {
    const tops = new Map();
    (workout?.exercises ?? []).forEach((exercise, exerciseIndex) => {
      if (typeof exercise?.exerciseId !== 'string' || assisted(exercise.exerciseId)) return;
      const top = strongest(exercise.sets);
      if (!top) return;
      const known = tops.get(exercise.exerciseId);
      if (!known || compare(top.set, known.set) > 0) tops.set(exercise.exerciseId, { set: top.set, exerciseIndex, setIndex: top.index });
    });
    return tops;
  }

  // Folds one workout's tops into the running bests (Map exerciseId -> set).
  function remember(bests, tops) {
    for (const [exerciseId, top] of tops) {
      const known = bests.get(exerciseId);
      if (!known || compare(top.set, known) > 0) bests.set(exerciseId, top.set);
    }
  }

  // Every personal best in a list of workouts, oldest first:
  // { workoutId, date, exerciseId, set, exerciseIndex, setIndex, previous } (previous: the set it beat).
  // setAside: ids of workouts to leave out (typo answers).
  const keeper = setAside => { const ids = new Set(setAside ?? []); return workout => !(typeof workout?.id === 'string' && ids.has(workout.id)); };

  function personalBests(workouts, { setAside } = {}) {
    const bests = new Map();
    const records = [];
    for (const workout of chronological(workouts).filter(keeper(setAside))) {
      const tops = workoutTops(workout);
      for (const [exerciseId, top] of tops) {
        const previous = bests.get(exerciseId);
        if (previous && compare(top.set, previous) > 0) {
          records.push({ workoutId: typeof workout.id === 'string' ? workout.id : null, date: workout.date, exerciseId, ...top, previous });
        }
      }
      remember(bests, tops);
    }
    return records;
  }

  // The personal bests in one workout, judged against the workouts before it in `workouts` (the saved list; the
  // workout itself may be in it, or be a workout in progress that is not saved yet).
  // Map exerciseId -> { set, exerciseIndex, setIndex, previous }.
  function bestsIn(workout, workouts, { setAside } = {}) {
    const keep = keeper(setAside);
    if (!keep(workout)) return new Map();
    const sorted = chronological(workouts).filter(saved => saved === workout || keep(saved));
    const at = sorted.findIndex(saved => saved === workout || (typeof workout.id === 'string' && saved.id === workout.id));
    const before = at >= 0 ? sorted.slice(0, at) : sorted.filter(saved => saved.date <= workout.date);
    const bests = new Map();
    for (const saved of before) remember(bests, workoutTops(saved));
    const found = new Map();
    for (const [exerciseId, top] of workoutTops(workout)) {
      const previous = bests.get(exerciseId);
      if (previous && compare(top.set, previous) > 0) found.set(exerciseId, { ...top, previous });
    }
    return found;
  }

  const api = { counts, compare, strongest, chronological, personalBests, bestsIn, assisted };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.workoutRecords = api;
})(typeof window === 'object' ? window : globalThis);
