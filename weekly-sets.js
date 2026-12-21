// Weekly sets per muscle and calendar weeks (added 2026-12-03, Stage 4), plus the program naming and totals that
// Home's "Stats for" and the History page share. Plain arithmetic on saved workouts and the library's tags, with no
// storage or page access, like progression.js. Tests: node tools/test-history.cjs.
//
// - A week runs Monday to Sunday, as Home's Recent stats (home.js startOfWeek) and program.js (Monday first).
// - Only working sets count: a set marked as a warm-up never does.
// - A muscle's number for the week is the whole count of working sets where it was a primary (main) muscle of the
//   exercise. Sets where it was only a secondary (helper) muscle are counted on their own and shown beside it, never
//   added in, so there are no half sets (you asked for half sets to be removed, 2026-12-03). So 3 sets of Romanian
//   Deadlift are 3 sets for Hamstrings, and 3 as a helper for Glutes and Lower Back. A muscle tagged twice on one
//   exercise counts once, in its main role if either tag is main.
// - A set of an exercise the library doesn't list (a page newer than this copy) is counted apart, not guessed.
// - Calendar months for the exercise history (Decision - Month Definition, 2026-12-02): the month's own days, shown
//   week by week, Monday to Sunday, with the first and last weeks cut at the month's edges.
// - The program builder's check (planSets, 2026-12-05) counts a program's planned sets by the same rule.
((root) => {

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
  // Returns { start, end (the next Monday), workouts, sets, unknown, muscles }. muscles: { key, label, sets (= primarySets,
  // the whole sets as a main muscle), primarySets, secondarySets, role } (role 'primary' when it was a main muscle at
  // least once), sorted by main sets, then helper sets, most first, then by name; muscles only helped come last.
  function weekSets(workouts, catalog, day) {
    const start = weekStart(day);
    const end = addDays(start, 7);
    let count = 0;
    const done = [];
    for (const workout of workouts ?? []) {
      if (typeof workout?.date !== 'string' || workout.date < start || workout.date >= end) continue;
      count++;
      for (const exercise of workout.exercises ?? []) {
        done.push({ exerciseId: exercise?.exerciseId, working: (exercise?.sets ?? []).filter(set => set && set.warmup !== true).length });
      }
    }
    return { start, end, workouts: count, ...tally(done, catalog) };
  }

  // The count both the history and the program builder use. items: [{ exerciseId, working (whole sets) }].
  // Returns { sets, unknown, muscles } as weekSets describes them.
  function tally(items, catalog) {
    const byId = new Map((catalog ?? []).map(exercise => [exercise.id, muscleTags(exercise)]));
    const muscles = new Map();
    let sets = 0;
    let unknown = 0;
    for (const { exerciseId, working } of items) {
      if (!working) continue;
      sets += working;
      const tags = byId.get(exerciseId);
      if (!tags) { unknown += working; continue; }
      for (const tag of tags) {
        const entry = muscles.get(tag.key) ?? { key: tag.key, label: tag.label, sets: 0, primarySets: 0, secondarySets: 0, role: 'secondary' };
        if (tag.role === 'primary') { entry.primarySets += working; entry.role = 'primary'; } else entry.secondarySets += working;
        entry.sets = entry.primarySets;
        muscles.set(tag.key, entry);
      }
    }
    const list = [...muscles.values()].sort(byMostSets);
    return { sets, unknown, muscles: list };
  }
  const byMostSets = (a, b) => b.primarySets - a.primarySets || b.secondarySets - a.secondarySets || a.label.localeCompare(b.label);

  // ---------- the program builder's sets-per-muscle check (added 2026-12-05) ----------
  // The working sets a program plans for each muscle, by the same whole-set rule as the history: main sets counted,
  // helper sets shown apart, never added in, no half sets. A program is counted once through its schedule:
  //   weekly    every day once (each has its own weekday), so the numbers are a week's;
  //   rotation  each day as often as it comes up in the cycle (rest days add nothing), so a round of `days` days;
  //   flexible  every day once, so one time through the workouts, whenever they fall.
  // A round is never scaled to 7 days, which would give part sets. program: as program.js saves it.
  // catalog: the library. Returns { per: 'week' | 'rotation' | 'round', days (the rotation's length, else null),
  // sets, unknown, muscles (as weekSets, plus the muscles the days are meant to train with no sets at all,
  // { primarySets: 0, secondarySets: 0, role: 'none' }, last), missing ([{ key, label }]: muscles the days are meant
  // to train with no main sets, in the order the days list them), noSets (those with no sets at all), helperOnly (those
  // only helped) }.
  function planSets(program, catalog) {
    const days = Array.isArray(program?.days) ? program.days.filter(day => day && typeof day === 'object') : [];
    const rotation = program?.schedule === 'rotation' && Array.isArray(program.cycle);
    const times = day => rotation ? program.cycle.filter(id => id === day.id).length : 1;
    const items = days.flatMap(day => (Array.isArray(day.exercises) ? day.exercises : []).map(entry => ({
      exerciseId: entry?.exerciseId, working: Number.isInteger(entry?.sets) && entry.sets > 0 ? entry.sets * times(day) : 0 })));
    const counted = tally(items, catalog);
    // The label the library gives a muscle tag; a muscle it doesn't tag is named from its key.
    const labels = new Map();
    for (const exercise of catalog ?? []) for (const tag of muscleTags(exercise)) if (!labels.has(tag.key)) labels.set(tag.key, tag.label);
    const nameOf = key => labels.get(key) ?? key.slice('muscle-group:'.length).split('-').map(word => word.charAt(0).toUpperCase() + word.slice(1)).join(' ');
    const meant = [];
    for (const day of rotation ? days.filter(day => times(day) > 0) : days) {
      for (const muscle of Array.isArray(day.muscles) ? day.muscles : []) {
        const key = `muscle-group:${muscle}`;
        if (typeof muscle === 'string' && muscle && !meant.includes(key)) meant.push(key);
      }
    }
    const found = new Map(counted.muscles.map(muscle => [muscle.key, muscle]));
    const missing = meant.filter(key => !found.get(key)?.primarySets).map(key => ({ key, label: nameOf(key) }));
    // Of those, the ones with no sets at all, and the ones only helped (named apart, 2026-12-05 review).
    const noSets = missing.filter(muscle => !found.has(muscle.key));
    const helperOnly = missing.filter(muscle => found.has(muscle.key));
    const untouched = meant.filter(key => !found.has(key)).map(key => ({ key, label: nameOf(key), sets: 0, primarySets: 0, secondarySets: 0, role: 'none' }));
    return {
      per: rotation ? 'rotation' : program?.schedule === 'flexible' ? 'round' : 'week',
      days: rotation ? program.cycle.length : null,
      sets: counted.sets, unknown: counted.unknown, muscles: [...counted.muscles, ...untouched], missing, noSets, helperOnly,
    };
  }

  // The builder's words for a planSets result: { lead, noSets, helperOnly, done }, each '' when it has nothing to say.
  // Up to five muscles are named; more are counted, with the first three named. Only noSets is a warning (amber on
  // the page): a muscle a day is meant to train with no sets of any kind. Helper-only muscles are information.
  const listWords = list => new Intl.ListFormat('en-US').format(list.map(muscle => muscle.label));
  const them = list => (list.length === 1 ? 'it' : 'them');
  function planText(counted) {
    const per = counted.per === 'rotation' ? (counted.days === 1 ? 'each day' : `each ${counted.days}-day rotation`)
      : counted.per === 'round' ? 'each time through your workouts' : 'each week';
    const lead = `Working sets ${per}. Counted for main muscles. Helper sets are shown beside them, not added in.`;
    const few = list => list.length <= 5;
    const noSets = !counted.noSets.length ? ''
      : few(counted.noSets) ? `No sets yet for ${listWords(counted.noSets)}. Add an exercise for ${them(counted.noSets)} if you want to train ${them(counted.noSets)} directly.`
        : `${counted.noSets.length} muscles your days are meant to train have no sets yet, such as ${listWords(counted.noSets.slice(0, 3))}. The list below shows each one.`;
    const helperOnly = !counted.helperOnly.length ? ''
      : few(counted.helperOnly) ? `Only helper sets for ${listWords(counted.helperOnly)}.`
        : `${counted.helperOnly.length} muscles get only helper sets, such as ${listWords(counted.helperOnly.slice(0, 3))}. The list below shows each one.`;
    const done = counted.missing.length ? '' : 'Every muscle your days are meant to train has main sets.';
    return { lead, noSets, helperOnly, done };
  }

  // A muscle's row in words, whole sets only: { headline, detail }.
  //   main only:        "6 sets"      and no detail
  //   main and helper:  "6 sets"      and "4 more as a helper"
  //   helper only:      "Helper only" and "4 sets as a helper"
  const plural = (count, word) => `${count} ${word}${count === 1 ? '' : 's'}`;
  //   neither (planSets):  "No sets"   and no detail
  function rowText(muscle) {
    if (!muscle.primarySets && !muscle.secondarySets) return { headline: 'No sets', detail: '' };
    if (!muscle.primarySets) return { headline: 'Helper only', detail: `${plural(muscle.secondarySets, 'set')} as a helper` };
    return { headline: plural(muscle.primarySets, 'set'), detail: muscle.secondarySets ? `${muscle.secondarySets} more as a helper` : '' };
  }

  // The Program tab's list of sets per muscle (Feel Plan, 2026-12-21): only muscles with main sets, most first, as
  // [{ key, label, sets }]. Helper sets and muscles with none stay in planSets, for the coach; the list doesn't show them.
  function planList(counted) {
    return (counted?.muscles ?? []).filter(muscle => muscle.primarySets > 0).sort(byMostSets)
      .map(muscle => ({ key: muscle.key, label: muscle.label, sets: muscle.primarySets }));
  }

  // The Program tab's cards (Feel Plan, 2026-12-21): one per different workout, from P.workoutGroups (program.js), so a
  // workout that repeats is one card and A/B variations are a card each. In the order the program is trained (P.outline),
  // with the days each comes up on. P: window.workoutProgram. Returns
  //   [{ id (the first day's id, the one its page and editor open), name, dayIds, when: ["Monday", ...], short: ["Mon", ...] }]
  // kind is the schedule's ('weekly', 'rotation', 'flexible'): only a weekly card names its days on the page.
  function workoutCards(program, P) {
    const { kind, cards } = P.outline(program);
    const groups = P.workoutGroups(program).filter(group => group.length && group[0]);
    const placeOf = group => { const at = cards.findIndex(card => group.includes(card.day)); return at < 0 ? cards.length : at; };
    return groups.map((group, order) => ({ group, order, place: placeOf(group) }))
      .sort((a, b) => a.place - b.place || a.order - b.order)
      .map(({ group }) => {
        const places = cards.filter(card => group.includes(card.day));
        return { id: group[0].id, name: String(group[0].name ?? ''), kind, dayIds: group.map(day => day.id),
          when: places.map(card => card.when), short: places.map(card => card.short) };
      });
  }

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
  // The calendar month `offset` months from a month (month 1 to 12): { year, month }. Exercise history's previous and
  // next month steps (added 2026-12-05).
  function shiftMonth(year, month, offset) {
    const index = year * 12 + (month - 1) + offset;
    return { year: Math.floor(index / 12), month: index - Math.floor(index / 12) * 12 + 1 };
  }
  // The next month with something logged, stepping from `from` by `step` (-1 back, 1 forward): offsets are the months
  // with a session, counted from the last session's month (0). Null when there is none that way. Empty months are
  // skipped (review, 2026-12-05).
  function stepMonth(offsets, from, step) {
    const ahead = [...new Set(offsets)].filter(offset => (step < 0 ? offset < from : offset > from));
    if (!ahead.length) return null;
    return step < 0 ? Math.max(...ahead) : Math.min(...ahead);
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

  // ---------- weeks of workouts (shared since 2026-12-19, UX run U5) ----------
  // One definition for Home, Progress and the AI coach. Weeks run Monday to Sunday, in UTC day numbers as above.

  // Weeks in a row with at least one workout, counting this week or last week: this week is not over, so it never ends
  // a streak. restWeek: monday => true for a week the program planned as rest only; it is passed over, neither counted
  // nor ending the streak (restWeeks below).
  function weekStreak(workouts, today, restWeek = () => false) {
    const weeks = new Set((workouts ?? []).map(workout => weekStart(workout.date)));
    if (!weeks.size) return 0;
    let first = null;
    for (const week of weeks) if (first === null || week < first) first = week;
    let week = weekStart(today);
    if (!weeks.has(week)) week = addDays(week, -7);
    let streak = 0;
    for (; week >= first; week = addDays(week, -7)) {
      if (weeks.has(week)) streak++;
      else if (!restWeek(week)) break;
    }
    return streak;
  }

  // Which weeks the program in use planned as rest from Monday to Sunday (a rotation with a long rest). A week before its
  // start, or with days it was not in use, was not planned at all, so it is not one. plans: program.js.
  function restWeeks(program, plans, today) {
    if (!program || !plans || program.schedule === 'flexible') return () => false;
    return monday => {
      const sunday = addDays(monday, 6);
      if (!(program.startDate <= monday)) return false;
      if ((Array.isArray(program.away) ? program.away : []).some(entry => entry?.from <= sunday && !(entry.until <= monday))) return false;
      try {
        const days = plans.calendar({ program, from: monday, to: sunday, today });
        return Boolean(days?.length) && days.every(day => day.status === 'rest');
      } catch { return false; }
    };
  }

  // Workouts done and planned in the week that starts on a Monday. done: every workout dated in it, planned or not.
  // planned: those, plus the program's workouts of that week not done in it (still to do, or missed); a skipped one is
  // left out. So an extra workout or a change of program never hides one still to do, and done is never above planned.
  // null with no program, on your own schedule, or when the program planned nothing that week.
  function weekCount({ workouts, program, plans, monday, today }) {
    const end = addDays(monday, 7);
    const list = (workouts ?? []).filter(workout => workout.date >= monday && workout.date < end);
    const done = list.length;
    if (!program || !plans || program.schedule === 'flexible') return { done, planned: null };
    const slots = (plans.calendar({ program, workouts, from: monday, to: addDays(end, -1), today }) ?? [])
      .filter(slot => slot.dayId && slot.status !== 'skipped');
    const inWeek = slot => list.some(workout => (workout.programId ?? null) === (program.id ?? null) &&
      workout.programDayId === slot.dayId && workout.programDate === slot.date);
    return { done, planned: slots.length ? done + slots.filter(slot => !inWeek(slot)).length : null };
  }

  const api = {
    weekStreak, restWeeks, weekCount,
    weekStart, addDays, muscleTags, weekSets, planSets, planText, planList, workoutCards, rowText, monthWeeks, shiftMonth, stepMonth, figureRegions, figureMuscles,
    programsIn, programLabel, totals,
  };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.weeklySets = api;
})(typeof window === 'object' ? window : globalThis);
