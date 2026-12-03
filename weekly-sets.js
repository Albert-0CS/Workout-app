// Weekly sets per muscle and calendar weeks (added 2026-12-03, Stage 4), plus the program naming and totals that
// Home's "Stats for" and the History page share. Plain arithmetic on saved workouts and the library's tags, with no
// storage or page access, like progression.js. Tests: node tools/test-history.cjs.
//
// - A week runs Monday to Sunday, as Home's Recent stats (home.js startOfWeek) and program.js (Monday first).
// - Only working sets count: a set marked as a warm-up never does.
// - Each working set counts for every muscle tagged on its exercise in the library: 1 for each primary (main) muscle
//   and 0.5 for each secondary (helper) muscle (settings below). So 3 sets of Romanian Deadlift are 3 for Hamstrings
//   and 1.5 each for Glutes and Lower Back. Totals are shown with the half: "1½ sets", "½ set". A muscle tagged twice on
//   one exercise counts once, in its main role if either tag is main.
// - A set of an exercise the library doesn't list (a page newer than this copy) is counted apart, not guessed.
// - Calendar months for the exercise history (Decision - Month Definition, 2026-12-02): the month's own days, shown
//   week by week, Monday to Sunday, with the first and last weeks cut at the month's edges.
((root) => {
  const settings = { primary: 1, secondary: 0.5 };

  // Dates are 'YYYY-MM-DD' and are worked out as day numbers in UTC, so a clock change never moves a day.
  const dayNumber = iso => { const [y, m, d] = iso.split('-').map(Number); return Date.UTC(y, m - 1, d) / 86400000; };
  const isoOf = number => new Date(number * 86400000).toISOString().slice(0, 10);
  const addDays = (iso, days) => isoOf(dayNumber(iso) + days);
  // The Monday on or before a date.
  const weekStart = iso => isoOf(dayNumber(iso) - (new Date(dayNumber(iso) * 86400000).getUTCDay() + 6) % 7);

  // A library exercise's muscle groups: [{ key: 'muscle-group:chest', label: 'Chest', role: 'primary' | 'secondary' }].
  function muscleTags(exercise) {
    const byKey = new Map();
    for (const tag of exercise?.tags ?? []) {
      if (typeof tag?.key !== 'string' || !tag.key.startsWith('muscle-group:')) continue;
      const role = tag.muscleRole === 'secondary' ? 'secondary' : 'primary';
      if (!byKey.has(tag.key) || role === 'primary') byKey.set(tag.key, { key: tag.key, label: tag.label, role });
    }
    return [...byKey.values()];
  }

  // workouts: saved workouts. catalog: the library (loadExerciseCatalog(), [{ id, tags }]). day: any date in the week.
  // Returns { start, end (the next Monday), workouts, sets, unknown, muscles } with muscles sorted by sets, most first:
  // { key, label, sets, primarySets, secondarySets, role } (role 'primary' when it was a main muscle at least once).
  function weekSets(workouts, catalog, day) {
    const start = weekStart(day);
    const end = addDays(start, 7);
    const byId = new Map((catalog ?? []).map(exercise => [exercise.id, muscleTags(exercise)]));
    const muscles = new Map();
    let count = 0;
    let sets = 0;
    let unknown = 0;
    for (const workout of workouts ?? []) {
      if (typeof workout?.date !== 'string' || workout.date < start || workout.date >= end) continue;
      count++;
      for (const exercise of workout.exercises ?? []) {
        const working = (exercise?.sets ?? []).filter(set => set && set.warmup !== true).length;
        if (!working) continue;
        sets += working;
        const tags = byId.get(exercise.exerciseId);
        if (!tags) { unknown += working; continue; }
        for (const tag of tags) {
          const entry = muscles.get(tag.key) ?? { key: tag.key, label: tag.label, sets: 0, primarySets: 0, secondarySets: 0, role: 'secondary' };
          if (tag.role === 'primary') { entry.primarySets += working; entry.role = 'primary'; } else entry.secondarySets += working;
          entry.sets = entry.primarySets * settings.primary + entry.secondarySets * settings.secondary;
          muscles.set(tag.key, entry);
        }
      }
    }
    const list = [...muscles.values()].sort((a, b) => b.sets - a.sets || a.label.localeCompare(b.label));
    return { start, end, workouts: count, sets, unknown, muscles: list };
  }

  // A weekly total as shown, with the half: 2.5 is "2½", 0.5 is "½". Anything finer (not made by today's counts) gets one decimal.
  function shown(value) {
    const whole = Math.floor(value);
    if (value === whole) return String(whole);
    if (value - whole === 0.5) return (whole ? String(whole) : '') + '½';
    return String(Math.round(value * 10) / 10);
  }
  const setsLabel = value => `${shown(value)} set${value === 1 || value === 0.5 ? '' : 's'}`;

  // The weeks of a calendar month (month 1 to 12), Monday to Sunday, cut at the month's edges:
  // [{ start, end }] with end the day after the week's last day in the month.
  function monthWeeks(year, month) {
    const first = `${year}-${String(month).padStart(2, '0')}-01`;
    const next = month === 12 ? `${year + 1}-01-01` : `${year}-${String(month + 1).padStart(2, '0')}-01`;
    const weeks = [];
    for (let start = first; start < next;) {
      const monday = addDays(weekStart(start), 7);
      const end = monday < next ? monday : next;
      weeks.push({ start, end });
      start = end;
    }
    return weeks;
  }

  // The library's muscle groups drawn on the rotating figure (anatomy-turntable.js atlas names). Upper Back paints
  // the traps and rhomboids, Calves the calves and soleus; the others are the same muscle by name.
  const figureRegions = {
    'Upper Back': ['Traps', 'Rhomboids'],
    Calves: ['Calves', 'Soleus'],
    'Tibialis Anterior': ['Tibialis anterior'],
  };
  // The figure's muscles for a week: [[name, 'Primary' | 'Secondary']], primaries first (amber where a muscle was a
  // main muscle this week, cyan where it was only a helper).
  function figureMuscles(muscles) {
    const ordered = [...muscles].sort((a, b) => (b.role === 'primary') - (a.role === 'primary'));
    return ordered.flatMap(muscle => (figureRegions[muscle.label] ?? [muscle.label])
      .map(name => [name, muscle.role === 'primary' ? 'Primary' : 'Secondary']));
  }

  // ---------- stats for one split (Home's "Stats for", and the History page's full view) ----------
  // The programs that saved workouts belong to: [{ id, name, count, first, skipped }], in the order first met.
  // current: the program in use (workoutStorage.readProgram()), which names a program saved before names were kept
  // and gives its skips. Moved here from home.js on 2026-12-03 so Home and History name programs the same way.
  function programsIn(workouts, current = null) {
    const found = new Map();
    for (const workout of workouts ?? []) {
      if (typeof workout?.programId !== 'string' || !workout.programDayId) continue;
      const entry = found.get(workout.programId) ?? { id: workout.programId, name: null, count: 0, first: workout.date, skipped: 0 };
      entry.count++;
      if (workout.date < entry.first) entry.first = workout.date;
      if (typeof workout.programName === 'string' && workout.programName) entry.name = workout.programName;
      found.set(workout.programId, entry);
    }
    for (const entry of found.values()) {
      const inUse = current?.id === entry.id;
      entry.name ??= inUse && typeof current.name === 'string' ? current.name : 'An earlier program';
      if (inUse && Array.isArray(current.skipped)) entry.skipped = current.skipped.length;
    }
    return [...found.values()];
  }

  // Totals for a list of workouts: { workouts, sets, reps, volume (lb), weeks (Monday weeks with a workout) }.
  // Warm-ups are left out, as everywhere in the stats.
  function totals(workouts) {
    let sets = 0;
    let reps = 0;
    let volume = 0;
    const weeks = new Set();
    for (const workout of workouts ?? []) {
      weeks.add(weekStart(workout.date));
      for (const exercise of workout.exercises ?? []) {
        for (const set of exercise?.sets ?? []) {
          if (!set || set.warmup === true) continue;
          sets++;
          reps += Number(set.reps) || 0;
          volume += (set.unit === 'kg' ? set.weight * 2.20462 : set.weight) * (Number(set.reps) || 0);
        }
      }
    }
    return { workouts: (workouts ?? []).length, sets, reps, volume, weeks: weeks.size };
  }

  // A program's name in a list, told apart from another of the same name by its first workout's date, and by a
  // number if that matches too (as Home has done since 2026-11-27). formatDate: 'YYYY-MM-DD' -> text.
  function programLabel(entry, programs, formatDate) {
    const sameName = programs.filter(other => other.name === entry.name);
    if (sameName.length === 1) return entry.name;
    const dated = `${entry.name}, from ${formatDate(entry.first)}`;
    const sameDate = sameName.filter(other => other.first === entry.first);
    return sameDate.length === 1 ? dated : `${dated} (${sameDate.indexOf(entry) + 1})`;
  }

  const api = {
    settings, weekStart, addDays, muscleTags, weekSets, shown, setsLabel, monthWeeks, figureRegions, figureMuscles,
    programsIn, programLabel, totals,
  };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.weeklySets = api;
})(typeof window === 'object' ? window : globalThis);
