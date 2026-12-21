// Programs: the splits, a program's template, its schedule, and which workout is open on a date.
// Spec: the "Programs" notes in the vault one level up (Vision Board/2 Roadmap/Phase 3 Programs).
// Plain data and arithmetic. It reads no storage, touches no page and changes nothing it is given.
// Tests: node tools/test-program.cjs
(function (root) {
  'use strict';

  // Every judgment is here, so a different answer is one edit.
  const settings = {
    startingSets: 3,   // an added exercise starts with this many sets
    mostDays: 7,       // the most workout days a program can have
    mostCycle: 49,     // the longest rotation, in days: 7 days with 6 rest days after each
    ahead: 7,          // how many days ahead a target is worth showing
  };
  const mostSets = 20;   // the same limits progression.js puts on a plan
  const mostReps = 1000;

  // The library's muscle tags, which are also the logger's focus tags.
  const upper = ['chest', 'upper-chest', 'front-delts', 'side-delts', 'rear-delts', 'lats', 'upper-back', 'biceps', 'triceps', 'forearms'];
  const lower = ['quads', 'hamstrings', 'glutes', 'calves', 'adductors', 'abductors', 'lower-back', 'tibialis-anterior', 'hip-flexors'];
  const push = ['chest', 'upper-chest', 'front-delts', 'side-delts', 'triceps'];
  const pull = ['lats', 'upper-back', 'rear-delts', 'biceps', 'forearms'];
  const anyDay = ['abs', 'obliques'];   // these fit every day
  const everything = [...upper, ...lower, ...anyDay];
  // Drafts for the newer splits (2026-11-27). Every split still covers every muscle between its days.
  const chest = ['chest', 'upper-chest'];
  const back = ['lats', 'upper-back', 'rear-delts'];
  const shoulders = ['front-delts', 'side-delts', 'rear-delts'];
  const arms = ['biceps', 'triceps', 'forearms'];
  const chestBack = [...chest, 'lats', 'upper-back'];
  const shouldersArms = [...shoulders, ...arms];
  const chestTriceps = [...chest, 'triceps'];
  const backBiceps = [...back, 'biceps', 'forearms'];
  const pushLegs = [...push, 'quads', 'calves', 'adductors'];                     // push / pull over the whole body
  const pullLegs = [...pull, 'hamstrings', 'glutes', 'abductors', 'lower-back', 'tibialis-anterior', 'hip-flexors'];
  const anterior = [...chest, 'front-delts', 'side-delts', 'biceps', 'quads', 'adductors', 'tibialis-anterior', 'hip-flexors'];   // the front of the body
  const posterior = ['lats', 'upper-back', 'rear-delts', 'triceps', 'forearms', 'hamstrings', 'glutes', 'calves', 'abductors', 'lower-back'];
  const day = (id, name, muscles) => ({ id, name, muscles });
  const repeatDay = (id, name, muscles, variation) => ({ ...day(id, name, muscles), variation });
  const repeated = (prefix, kinds, count) => ['a', 'b', 'c'].slice(0, count).flatMap((suffix, index) => kinds.map(([slug, name, muscles]) =>
    repeatDay(`${prefix}-${slug}-${suffix}`, name, muscles, index)));

  // frequency: how many times a week each muscle is trained, which is how the selector groups the splits.
  // schedule: 'weekly' ties each day to a weekday. 'rotation' repeats a cycle of days and rest days from a start date;
  // cycle holds an index into days, or null for a rest day. perWeek is the line shown under the name.
  // A day's id is saved with each workout, so no two splits share one.
  const split = (frequency, id, name, perWeek, days, more = {}) => ({ id, name, frequency, perWeek, schedule: 'weekly', days, ...more });
  const splits = [
    split(1, 'full-body-1', 'Full body, 1 day', '1 workout a week', [day('fb1-full', 'Full Body', everything)]),
    split(1, 'ppl-3', 'Push / pull / legs', '3 workouts a week', [
      day('ppl3-push', 'Push', push), day('ppl3-pull', 'Pull', pull), day('ppl3-legs', 'Legs', lower)]),
    split(1, 'body-part-5', 'Body-part split', '5 workouts a week', [
      day('bp5-chest', 'Chest', chest), day('bp5-back', 'Back', back), day('bp5-shoulders', 'Shoulders', shoulders),
      day('bp5-arms', 'Arms', arms), day('bp5-legs', 'Legs', lower)]),
    split(1, 'upper-lower-2', 'Upper / lower, 2 days', '2 workouts a week', [
      day('ul2-upper', 'Upper', upper), day('ul2-lower', 'Lower', lower)]),

    split(2, 'full-body-2', 'Full body, 2 days', '2 workouts a week', [
      repeatDay('fb2-a', 'Full Body', everything, 0), repeatDay('fb2-b', 'Full Body', everything, 1)]),
    split(2, 'upper-lower', 'Upper / lower', '4 workouts a week', [
      repeatDay('upper-a', 'Upper', upper, 0), repeatDay('lower-a', 'Lower', lower, 0),
      repeatDay('upper-b', 'Upper', upper, 1), repeatDay('lower-b', 'Lower', lower, 1)]),
    split(2, 'ppl-twice', 'Push / pull / legs, twice', '6 workouts a week', [
      repeatDay('push-a', 'Push', push, 0), repeatDay('pull-a', 'Pull', pull, 0), repeatDay('legs-a', 'Legs', lower, 0),
      repeatDay('push-b', 'Push', push, 1), repeatDay('pull-b', 'Pull', pull, 1), repeatDay('legs-b', 'Legs', lower, 1)]),
    split(2, 'arnold-6', 'Arnold split', '6 workouts a week',
      repeated('arnold', [['chest-back', 'Chest + Back', chestBack], ['shoulders-arms', 'Shoulders + Arms', shouldersArms], ['legs', 'Legs', lower]], 2)),
    split(2, 'ppl-upper-lower', 'Push / pull / legs + upper / lower', '5 workouts a week', [
      day('push', 'Push', push), day('pull', 'Pull', pull), day('legs', 'Legs', lower), day('upper', 'Upper', upper), day('lower', 'Lower', lower)]),
    split(2, 'ppl-rolling', 'Push / pull / legs, rolling', '3 days on, 1 day off', [
      day('rolling-push', 'Push', push), day('rolling-pull', 'Pull', pull), day('rolling-legs', 'Legs', lower)],
    { schedule: 'rotation', cycle: [0, 1, 2, null] }),
    split(2, 'upper-lower-full-3', 'Upper / lower / full body', '3 workouts a week', [
      day('ulf-upper', 'Upper', upper), day('ulf-lower', 'Lower', lower), day('ulf-full', 'Full Body', everything)]),

    split(3, 'full-body-3', 'Full body, 3 days', '3 workouts a week', [
      repeatDay('full-body-a', 'Full Body', everything, 0), repeatDay('full-body-b', 'Full Body', everything, 1),
      repeatDay('full-body-c', 'Full Body', everything, 2)]),
    split(3, 'upper-lower-6', 'Upper / lower, 6 days', '6 workouts a week',
      repeated('ul6', [['upper', 'Upper', upper], ['lower', 'Lower', lower]], 3)),
    split(3, 'anterior-posterior-6', 'Anterior / posterior', '6 workouts a week',
      repeated('ap', [['anterior', 'Anterior', anterior], ['posterior', 'Posterior', posterior]], 3)),
    split(3, 'full-body-every-other-day', 'Full body, every other day', '3 or 4 workouts a week', [
      repeatDay('every-other-day-a', 'Full Body', everything, 0), repeatDay('every-other-day-b', 'Full Body', everything, 1)],
    { schedule: 'rotation', cycle: [0, null, 1, null] }),
  ];
  // Keep retired presets readable for programs and workouts that already use their IDs.
  const retiredSplits = [
    split(1, 'body-part-4', 'Body-part split, 4 days', '4 workouts a week', [
      day('bp4-chest-triceps', 'Chest + Triceps', chestTriceps), day('bp4-back-biceps', 'Back + Biceps', backBiceps),
      day('bp4-shoulders', 'Shoulders', shoulders), day('bp4-legs', 'Legs', lower)]),
    split(2, 'phul-4', 'Power + hypertrophy, upper / lower', '4 workouts a week', [
      day('phul-upper-power', 'Upper Power', upper), day('phul-lower-power', 'Lower Power', lower),
      day('phul-upper-hypertrophy', 'Upper Hypertrophy', upper), day('phul-lower-hypertrophy', 'Lower Hypertrophy', lower)]),
    split(2, 'push-pull-4', 'Push / pull, whole body', '4 workouts a week',
      repeated('pp4', [['push', 'Push', pushLegs], ['pull', 'Pull', pullLegs]], 2)),
  ];
  const frequencies = [1, 2, 3];
  const allSplits = [...splits, ...retiredSplits];
  const splitOf = id => allSplits.find(candidate => candidate.id === id) ?? null;
  const canVaryWorkouts = splitId => Boolean(splitOf(splitId)?.days.some(day => day.variation !== undefined));
  const presetDayName = (day, vary) => vary && day.variation !== undefined ? `${day.name} ${'ABC'[day.variation]}` : day.name;

  function workoutGroups(program) {
    const groups = new Map();
    const preset = program.varyWorkouts === false ? splitOf(program.splitId) : null;
    for (const slot of program.days) {
      const match = preset?.days.find(day => day.id === slot?.id);
      const key = match?.variation !== undefined ? match.name : slot;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(slot);
    }
    return [...groups.values()];
  }

  function sameWorkout(a, b) {
    return Array.isArray(a) && Array.isArray(b) && a.length === b.length &&
      a.every((entry, index) => entry?.exerciseId === b[index]?.exerciseId && entry?.sets === b[index]?.sets);
  }

  function setWorkoutVariations(program, varyWorkouts) {
    if (!canVaryWorkouts(program.splitId) || program.varyWorkouts === varyWorkouts) return program;
    const preset = splitOf(program.splitId);
    const changed = { ...program, varyWorkouts };
    const days = new Map();
    for (const group of workoutGroups(changed)) {
      const exercises = group[0]?.exercises;
      for (const slot of group) {
        const day = preset.days.find(day => day.id === slot?.id);
        if (!day || day.variation === undefined) continue;
        days.set(slot.id, { ...slot, name: presetDayName(day, varyWorkouts),
          exercises: slot === group[0] || !Array.isArray(exercises) ? slot.exercises : exercises.map(copy) });
      }
    }
    return { ...changed, days: program.days.map(slot => days.get(slot?.id) ?? slot) };
  }

  // Older programs had separate lists. Preserve any worked-out differences when choosing their mode.
  function restoreWorkoutVariations(program) {
    if (typeof program?.varyWorkouts === 'boolean' || !canVaryWorkouts(program?.splitId) || !Array.isArray(program.days)) return program;
    const vary = workoutGroups({ ...program, varyWorkouts: false })
      .some(group => group.slice(1).some(slot => !sameWorkout(group[0]?.exercises, slot?.exercises)));
    return setWorkoutVariations(program, vary);
  }
  // The weekdays a weekly split starts on, by how many days it has. 0 is Sunday.
  const usualWeekdays = { 1: [1], 2: [1, 4], 3: [1, 3, 5], 4: [1, 2, 4, 5], 5: [1, 2, 3, 5, 6], 6: [1, 2, 3, 4, 5, 6], 7: [1, 2, 3, 4, 5, 6, 0] };
  const defaultWeekdays = count => [...(usualWeekdays[count] ?? [])];

  const isRange = range => Array.isArray(range) && range.length === 2 &&
    Number.isInteger(range[0]) && Number.isInteger(range[1]) && range[0] >= 1 && range[1] >= range[0] && range[1] <= mostReps;
  const isStep = step => typeof step === 'object' && step !== null && Number.isFinite(step.value) &&
    Math.round(step.value * 1000) / 1000 === step.value && step.value > 0.1 && step.value <= 100000 && ['lb', 'kg'].includes(step.unit);
  const isRir = rir => Number.isInteger(rir) && rir >= 0 && rir <= 4;
  const isWeekday = weekday => Number.isInteger(weekday) && weekday >= 0 && weekday <= 6;   // 0 is Sunday
  const isId = id => typeof id === 'string' && /^[a-z0-9-]+$/.test(id);   // the rule workout-storage.js has for an exercise id
  const isName = name => typeof name === 'string' && name.trim() !== '';
  // A list or an object is copied. Anything else is kept as it is, for check() to judge.
  const copy = value => Array.isArray(value) ? [...value] : typeof value === 'object' && value !== null ? { ...value } : value;
  // An exercise's own rep range and weight step. Only what the program itself holds: "constructor" is not an exercise.
  const settingsOf = (program, exerciseId) =>
    program.exercises && Object.hasOwn(program.exercises, exerciseId) ? program.exercises[exerciseId] : undefined;
  const dayOf = (program, dayId) => (Array.isArray(program?.days) ? program.days : []).find(candidate => candidate?.id === dayId);

  // A date is 'YYYY-MM-DD', as workouts save it. Days are counted on the calendar, so a clock change never moves one.
  const dateOf = number => new Date(number * 86400000).toISOString().slice(0, 10);
  const weekdayOf = number => new Date(number * 86400000).getUTCDay();
  function dayNumber(text) {
    if (typeof text !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(text)) return NaN;
    const number = Date.parse(text + 'T00:00:00Z') / 86400000;
    return Number.isFinite(number) && dateOf(number) === text ? number : NaN;   // 2026-02-30 is not a date
  }

  // What each setup question starts on. These are assumptions, flagged in "Programs - Onboarding".
  function defaults(unit = 'lb') {
    const step = unit === 'kg' ? { value: 2.5, unit: 'kg' } : { value: 5, unit: 'lb' };
    return {
      unit: step.unit, splitId: 'full-body-3', weekdays: [1, 3, 5], startDate: null, repRange: [8, 12], usualEffort: 1,
      steps: { barbell: { ...step }, dumbbell: { ...step }, smith: { ...step } },
    };
  }

  // A custom split, in the shape the presets have. custom: { name?, key, schedule, days: [{ name, muscles, restAfter? }] }.
  // key keeps its day ids apart from every other program's: letters and digits. schedule is 'weekly', 'rotation' or 'flexible'.
  // In a rotation, restAfter is how many rest days follow that day.
  function customSplit(custom) {
    const days = Array.isArray(custom?.days) ? custom.days : [];
    if (days.length < 1 || days.length > settings.mostDays) throw new TypeError(`a custom split has 1 to ${settings.mostDays} days`);
    const key = typeof custom.key === 'string' && /^[a-z0-9]+$/.test(custom.key) ? custom.key : 'x';
    const rests = entry => Number.isInteger(entry?.restAfter) && entry.restAfter > 0 ? Math.min(entry.restAfter, 6) : 0;
    return {
      id: 'custom', name: isName(custom.name) ? custom.name.trim() : 'Custom split', frequency: null, perWeek: null,
      schedule: ['rotation', 'flexible'].includes(custom.schedule) ? custom.schedule : 'weekly',
      days: days.map((entry, i) => day(`custom-${key}-${i + 1}`, isName(entry?.name) ? entry.name.trim() : `Day ${i + 1}`,
        Array.isArray(entry?.muscles) ? entry.muscles.filter(isId) : [])),
      cycle: days.flatMap((entry, i) => [i, ...Array(rests(entry)).fill(null)]),
    };
  }

  // A program with its days laid out and no exercises yet. It carries everything it needs: each day's muscle tags,
  // and how it is scheduled. answers: what setup collected, in the shape defaults() gives, plus
  //   id: a name for this program, saved with each of its workouts
  //   schedule: 'flexible' runs any split on your own schedule, with no dates
  //   custom: the days of a custom split, when splitId is 'custom'
  //   varyWorkouts: independently edit the workout on each repeated preset day
  // schedule: 'weekly' (days tied to weekdays, in week order, Monday first), 'rotation' (cycle holds day ids and
  // null for rest, repeated from the start date) or 'flexible' (the next day opens whenever you train).
  // startDate is the first day the program counts from. repRange is the range an added exercise starts with.
  // Refused: an unknown split, and more weekdays than the split has days. Anything else wrong is for check() to say.
  function newProgram(answers) {
    const chosen = answers?.splitId === 'custom' ? customSplit(answers.custom) : splitOf(answers?.splitId);
    if (!chosen) throw new TypeError('unknown split');
    const schedule = answers.schedule === 'flexible' ? 'flexible' : chosen.schedule;
    const picked = schedule === 'weekly' && Array.isArray(answers.weekdays) ? answers.weekdays : [];
    // Anything that isn't a weekday goes last, and is left for check() to report.
    const place = weekday => isWeekday(weekday) ? (weekday + 6) % 7 : 7;
    const weekdays = [...picked].sort((a, b) => place(a) - place(b));
    if (weekdays.length > chosen.days.length) throw new TypeError('more weekdays than the split has days');
    const varyWorkouts = canVaryWorkouts(chosen.id) && answers.varyWorkouts === true;
    return {
      version: 2, id: answers.id ?? null, unit: answers.unit, splitId: chosen.id, name: chosen.name, frequency: chosen.frequency,
      varyWorkouts,
      schedule, cycle: schedule === 'rotation' ? chosen.cycle.map(index => index === null ? null : chosen.days[index].id) : null,
      startDate: answers.startDate ?? null,
      repRange: copy(answers.repRange), usualEffort: answers.usualEffort,
      steps: { barbell: copy(answers.steps?.barbell), dumbbell: copy(answers.steps?.dumbbell), smith: copy(answers.steps?.smith) },
      exercises: {},
      days: chosen.days.map((splitDay, i) => ({
        id: splitDay.id, name: presetDayName(splitDay, varyWorkouts), muscles: [...splitDay.muscles],
        weekday: schedule === 'weekly' ? weekdays[i] ?? null : null, exercises: [],
      })),
      skipped: [],
    };
  }

  // Everything wrong with a program, as [{ code, where, message }]. Empty when it can be locked in.
  // 'day-empty' only matters at the confirm step, so the builder can ignore that code until then.
  // A program is judged by what it holds itself, so a custom split is checked the same way as a preset.
  function check(program) {
    if (program?.splitId !== 'custom' && !splitOf(program?.splitId)) return [{ code: 'split', where: null, message: 'Pick a split.' }];
    const problems = [];
    const add = (code, message, where = null) => problems.push({ code, where, message });
    if (!['lb', 'kg'].includes(program.unit)) add('unit', 'Pick pounds or kilograms.');
    if (!isRange(program.repRange)) add('rep-range', 'The rep range needs a bottom and a top, such as 8 to 12.');
    if (!isRir(program.usualEffort)) add('usual-effort', 'Pick how many reps you usually have left, F, 1, 2 or 3+.');
    for (const equipment of ['barbell', 'dumbbell', 'smith']) {
      if (!isStep(program.steps?.[equipment])) add('step', 'Enter the smallest weight jump you can make.', { equipment });
    }
    const days = Array.isArray(program.days) ? program.days : [];
    // 1 to 7 days, each with an id of its own, a name to show and a list of muscle tags.
    const isDay = programDay => isId(programDay?.id) && isName(programDay.name) && Array.isArray(programDay.muscles);
    const ids = days.map(programDay => programDay?.id);
    if (days.length < 1 || days.length > settings.mostDays || !Array.from(days, isDay).every(Boolean) || new Set(ids).size !== ids.length) {
      add('days', 'The days of this program can\'t be read.');
      return problems;
    }
    if (program.schedule === 'weekly') {
      const weekdays = days.map(programDay => programDay.weekday);
      if (!weekdays.every(isWeekday) || new Set(weekdays).size !== weekdays.length) add('weekdays', `Pick ${days.length} different training days.`);
    } else if (program.schedule === 'rotation') {
      // Every day has its turn, and nothing is in the cycle but those days and rest.
      const cycle = Array.isArray(program.cycle) ? program.cycle : [];
      const known = cycle.length <= settings.mostCycle && cycle.every(entry => entry === null || ids.includes(entry));
      if (!known || !ids.every(id => cycle.includes(id))) add('cycle', 'The rotation needs every workout day in it.');
    } else if (program.schedule !== 'flexible') add('schedule', 'Pick fixed weekdays, a rotation or your own schedule.');
    if (Number.isNaN(dayNumber(program.startDate))) add('start-date', 'Pick a start date.');
    for (const group of workoutGroups(program)) {
      if (group.slice(1).some(slot => !sameWorkout(group[0].exercises, slot.exercises))) {
        add('workout-repeat', `All ${group[0].name} days must use the same workout.`, { dayId: group[0].id });
      }
    }
    const judged = new Set();
    for (const programDay of days) {
      const { name } = programDay;
      // A list that isn't a list is damage. An empty list is a day still to fill.
      if (!Array.isArray(programDay.exercises)) { add('exercise', `The exercises on ${name} can't be read.`, { dayId: programDay.id }); continue; }
      if (!programDay.exercises.length) add('day-empty', `${name} has no exercises yet.`, { dayId: programDay.id });
      const seen = new Set();
      for (const entry of programDay.exercises) {
        if (!isId(entry?.exerciseId)) {
          add('exercise', `An exercise on ${name} can't be read.`, { dayId: programDay.id });
          continue;
        }
        const where = { dayId: programDay.id, exerciseId: entry.exerciseId };
        if (seen.has(entry.exerciseId)) add('exercise-twice', `An exercise is on ${name} twice.`, where);
        seen.add(entry.exerciseId);
        if (!Number.isInteger(entry.sets) || entry.sets < 1 || entry.sets > mostSets) add('sets', `An exercise needs 1 to ${mostSets} sets.`, where);
        // A rep range and a weight step belong to the exercise, so they are judged once.
        if (judged.has(entry.exerciseId)) continue;
        judged.add(entry.exerciseId);
        const own = settingsOf(program, entry.exerciseId);
        if (!isRange(own?.repRange)) add('exercise-range', 'An exercise needs a rep range.', where);
        // null means bodyweight. A step that was never given is a question still to ask.
        if (!own || (own.step !== null && !isStep(own.step))) add('exercise-step', 'An exercise needs its weight jump, or none for bodyweight.', where);
      }
    }
    return problems;
  }

  // What stops a program being used. A day still empty doesn't: it just has nothing to do.
  const blocking = program => check(program).filter(problem => problem.code !== 'day-empty');
  const plansOf = (program, programDay) => programDay.exercises.map(({ exerciseId, sets }) => {
    const own = settingsOf(program, exerciseId);
    return { exerciseId, plan: { repRange: [...own.repRange], sets, step: copy(own.step), usualEffort: program.usualEffort } };
  });

  // What progression.js needs for each exercise of a day, in order. An unknown day has none.
  // Refused: a program with anything wrong that check() reports, apart from days still empty.
  function plans(program, dayId) {
    if (blocking(program).length) throw new TypeError('the program does not pass check()');
    const programDay = dayOf(program, dayId);
    return programDay ? plansOf(program, programDay) : [];
  }

  // ---------- the schedule ----------
  // A slot is one planned workout: a program day on a date. The order is strict (decided 2026-11-27):
  // a slot can't be started before its date, and a missed one stays pending until it is done or skipped.
  // A workout fills a slot when it carries this program's id, the day's id and the slot's date (programId,
  // programDayId, programDate). Which day it was really done on doesn't matter.

  const mine = (program, workout) => (workout?.programId ?? null) === (program.id ?? null) && isId(workout?.programDayId);
  const slotKey = (dayId, date) => `${dayId} ${date}`;
  const skips = program => (Array.isArray(program.skipped) ? program.skipped : []).filter(entry => isId(entry?.dayId));

  // The weekdays a fixed-weekday program had before a training day was moved (see moveDay). program.earlier is
  // [{ until, weekdays: { dayId: weekday } }]: each entry stands for the dates before `until` that no older entry
  // covers. They are read oldest first, and an entry that can't be read is passed over.
  const earlierWeeks = program => (Array.isArray(program.earlier) ? program.earlier : [])
    .filter(entry => !Number.isNaN(dayNumber(entry?.until)) && typeof entry.weekdays === 'object' && entry.weekdays !== null)
    .sort((a, b) => dayNumber(a.until) - dayNumber(b.until));

  // The stretches a program was not the one in use (see pause and resume). program.away is [{ from, until }]: nothing
  // was planned from `from` up to the day before `until`. One with no `until` is still open: the program is saved, not
  // in use. An open one, or one that can't be read, plans nothing away here, so a program in use always has its days.
  const awayOf = program => (Array.isArray(program?.away) ? program.away : [])
    .filter(entry => !Number.isNaN(dayNumber(entry?.from)) && dayNumber(entry.until) > dayNumber(entry.from));
  const openAway = program => (Array.isArray(program?.away) ? program.away : [])
    .find(entry => entry && entry.until === undefined && !Number.isNaN(dayNumber(entry.from))) ?? null;

  // The program day a date calls for on a dated schedule, or null for a rest day, a date the program was not in use or
  // a date before the start. A rotation stands still while it is away, so it carries on where it was left.
  function slotDay(program, number) {
    const start = dayNumber(program.startDate);
    if (number < start) return null;
    const away = awayOf(program).map(entry => [Math.max(dayNumber(entry.from), start), dayNumber(entry.until)]);
    if (away.some(([from, until]) => number >= from && number < until)) return null;
    if (program.schedule === 'weekly') {
      // A date keeps the weekdays that were in force on it, so moving a day never rewrites what was planned before.
      const then = earlierWeeks(program).find(entry => number < dayNumber(entry.until));
      const weekdayThen = programDay => then ? then.weekdays[programDay.id] : programDay.weekday;
      return program.days.find(programDay => weekdayThen(programDay) === weekdayOf(number)) ?? null;
    }
    const gone = away.reduce((days, [from, until]) => until <= number && until > from ? days + until - from : days, 0);
    const id = program.cycle[(number - start - gone) % program.cycle.length];
    return id === null ? null : dayOf(program, id);
  }

  // One entry for every date from one day number to another, on a dated schedule: { date, dayId, name, status }.
  // status: 'rest', or for a slot 'done', 'skipped', 'missed' (before today), 'due' (today) or 'planned' (after today).
  function span(program, workouts, from, to, today) {
    const done = new Set(workouts.filter(workout => mine(program, workout)).map(workout => slotKey(workout.programDayId, workout.programDate)));
    const skipped = new Set(skips(program).map(entry => slotKey(entry.dayId, entry.date)));
    const entries = [];
    for (let number = from; number <= to; number++) {
      const date = dateOf(number);
      const programDay = slotDay(program, number);
      if (!programDay) { entries.push({ date, dayId: null, name: null, status: 'rest' }); continue; }
      const key = slotKey(programDay.id, date);
      const status = done.has(key) ? 'done' : skipped.has(key) ? 'skipped' : number < today ? 'missed' : number === today ? 'due' : 'planned';
      entries.push({ date, dayId: programDay.id, name: programDay.name, status });
    }
    return entries;
  }

  const readDate = (text, label) => {
    const number = dayNumber(text);
    if (Number.isNaN(number)) throw new TypeError(`${label} must be YYYY-MM-DD`);
    return number;
  };
  // Dates past the year 9999 can't be written, so nothing is planned there.
  const lastDay = dayNumber('9999-12-31');

  // What each date from `from` to `to` holds, for the calendar strip. today is the date it is being looked at on.
  // On your own schedule nothing has a date, so every entry is { date, dayId: null, name: null, status: 'open' }.
  // null when there is no program or it fails check().
  function calendar({ program, workouts = [], from, to, today }) {
    const [first, last, now] = [readDate(from, 'from'), readDate(to, 'to'), readDate(today, 'today')];
    if (!program || blocking(program).length) return null;
    if (program.schedule === 'flexible') {
      return Array.from({ length: Math.max(last - first + 1, 0) }, (unused, i) => ({ date: dateOf(first + i), dayId: null, name: null, status: 'open' }));
    }
    return span(program, workouts, first, last, now);
  }

  // Where the program stands on a date.
  //   { kind: 'none' }                  no program yet
  //   { kind: 'broken', problems }      the program fails check(), apart from days still empty
  //   { kind: 'program', schedule, open, pending, today, next }   and on your own schedule, turn: how many turns have gone by
  // pending: every slot up to this date that is neither done nor skipped, oldest first: { dayId, name, date, missed }.
  // open: the one workout that can be started now, which is the first of them, or null.
  // today: this date's own slot, as { dayId, name, status }, with status as in calendar().
  // next: the first slot after this date, as { dayId, name, date }, or null.
  // On your own schedule the days take turns in order. A workout done or skipped moves to the next one, there are
  // no dates, and nothing is ever missed: open is the day whose turn it is, with date null.
  function agenda({ program, workouts = [], date }) {
    if (!program) return { kind: 'none' };
    const now = readDate(date, 'date');
    const problems = blocking(program);
    if (problems.length) return { kind: 'broken', problems };
    const brief = (programDay, on) => ({ dayId: programDay.id, name: programDay.name, date: on });
    if (program.schedule === 'flexible') {
      const ids = program.days.map(programDay => programDay.id);
      const turns = workouts.filter(workout => mine(program, workout) && ids.includes(workout.programDayId)).length + skips(program).length;
      const open = { ...brief(program.days[turns % ids.length], null), missed: false };
      const doneToday = workouts.some(workout => mine(program, workout) && workout.date === date);
      return {
        kind: 'program', schedule: 'flexible', turn: turns, open, pending: [open],
        today: { dayId: open.dayId, name: open.name, status: doneToday ? 'done' : 'open' },
        next: brief(program.days[(turns + 1) % ids.length], null),
      };
    }
    const start = dayNumber(program.startDate);
    const entries = span(program, workouts, start, now, now);
    const pending = entries.filter(entry => entry.status === 'missed' || entry.status === 'due')
      .map(entry => ({ dayId: entry.dayId, name: entry.name, date: entry.date, missed: entry.status === 'missed' }));
    const own = entries.length ? entries[entries.length - 1] : { dayId: null, name: null, status: 'rest' };
    let next = null;
    // A week holds every weekday and a cycle every turn, so the next slot is never further off than that. Where a
    // training day was moved, the weekdays change on a date, so the search starts again from each such date.
    const reach = program.schedule === 'weekly' ? 7 : program.cycle.length;
    const from = Math.max(now + 1, start);
    const changes = earlierWeeks(program).map(entry => dayNumber(entry.until)).filter(until => until > from);
    for (const first of [from, ...changes]) {
      for (let number = first; number < first + reach && number <= lastDay && !next; number++) {
        const programDay = slotDay(program, number);
        if (programDay) next = brief(programDay, dateOf(number));
      }
    }
    return {
      kind: 'program', schedule: program.schedule, open: pending[0] ?? null, pending,
      today: { dayId: own.dayId, name: own.name, status: own.status }, next,
    };
  }

  // The slots still to do, in the order they will be done: everything pending, then what is planned for the days
  // ahead. Each is { dayId, name, date, status, exercises: [{ exerciseId, plan, waitsOn }] }.
  // waitsOn: null when this is the first of them to hold the exercise, so its target can be worked out now.
  // Otherwise the earlier slot that holds it, as { dayId, name, date }: the target isn't known until that one is done.
  // days: how many days ahead of the date to look. On your own schedule it is the open workout alone.
  function upcoming({ program, workouts = [], date, days = settings.ahead }) {
    const now = readDate(date, 'date');
    if (!program || blocking(program).length) return [];
    let slots;
    if (program.schedule === 'flexible') {
      const { open } = agenda({ program, workouts, date });
      slots = [{ dayId: open.dayId, name: open.name, date: null, status: 'open' }];
    } else {
      const start = dayNumber(program.startDate);
      slots = span(program, workouts, start, Math.min(now + days, lastDay), now).filter(entry => ['missed', 'due', 'planned'].includes(entry.status));
    }
    const first = new Map();
    return slots.map(slot => ({
      ...slot,
      exercises: plansOf(program, dayOf(program, slot.dayId)).map(entry => {
        const waitsOn = first.get(entry.exerciseId) ?? null;
        if (!waitsOn) first.set(entry.exerciseId, { dayId: slot.dayId, name: slot.name, date: slot.date });
        return { ...entry, waitsOn };
      }),
    }));
  }

  // Skips one slot: the program with that slot marked skipped. A slot is skipped once, however often it is asked for.
  // date is the slot's date. skip() doesn't judge it: agenda() only ever offers what is pending.
  // On your own schedule a skip passes the turn on, and there the slot is the turn: pass agenda()'s turn, so the same
  // day can be skipped again on a later lap, even on the same date. date is then the day of the skip.
  function skip(program, dayId, date, turn) {
    if (!dayOf(program, dayId)) return program;
    const byTurn = program.schedule === 'flexible' && Number.isInteger(turn);
    const taken = byTurn ? entry => entry.turn === turn : entry => entry.dayId === dayId && entry.date === date;
    if (skips(program).some(taken)) return program;
    return { ...program, skipped: [...skips(program), byTurn ? { dayId, date, turn } : { dayId, date }] };
  }

  // A finished workout of this program is being deleted (2026-11-28). On a dated schedule nothing needs to change:
  // its slot is simply not done any more. On your own schedule a turn is "workouts done plus skips", so the skips
  // recorded after it hold turn numbers one too high, and the turn after a delete would collide with one of them.
  // Gives the program with those skips moved down one turn, or null when nothing changes.
  // Turns were given in time order: each skip holds its own turn, and the workouts done fill the turns left, in the
  // order they were finished.
  function afterDelete(program, workouts, workoutId) {
    if (!program || program.schedule !== 'flexible' || !Array.isArray(program.days)) return null;
    const ids = program.days.map(programDay => programDay.id);
    const counts = workout => ids.includes(workout.programDayId) && mine(program, workout);
    const when = workout => { const time = Date.parse(workout.finishedAt); return Number.isFinite(time) ? time : Date.parse(workout.date + 'T00:00:00'); };
    const done = workouts.filter(counts).map((workout, saved) => ({ workout, saved }))
      .sort((a, b) => when(a.workout) - when(b.workout) || a.saved - b.saved).map(entry => entry.workout);
    const rank = done.findIndex(workout => workout.id === workoutId);
    if (rank < 0) return null;
    const taken = new Set(skips(program).map(entry => entry.turn).filter(Number.isInteger));
    let turn = -1;
    for (let seen = -1; seen < rank;) if (!taken.has(++turn)) seen++;
    let moved = false;
    const skipped = (Array.isArray(program.skipped) ? program.skipped : []).map(entry => {
      if (!Number.isInteger(entry?.turn) || entry.turn <= turn) return entry;
      moved = true;
      return { ...entry, turn: entry.turn - 1 };
    });
    return moved ? { ...program, skipped } : null;
  }

  // "Skip all missed": every missed slot before the date is skipped. Today's own workout stays.
  function skipMissed({ program, workouts = [], date }) {
    const state = agenda({ program, workouts, date });
    const missed = state.kind === 'program' ? state.pending.filter(slot => slot.missed) : [];
    return missed.reduce((changed, slot) => skip(changed, slot.dayId, slot.date), program);
  }

  // Whether the workout a date called for is done or skipped. programDay: the day planned on it, or null for none.
  const settledOn = (program, programDay, date, workouts) => Boolean(programDay) && (
    workouts.some(workout => mine(program, workout) && workout.programDayId === programDay.id && workout.programDate === date) ||
    skips(program).some(entry => entry.dayId === programDay.id && entry.date === date));

  // Moves a training day to another weekday, on a fixed-weekday schedule. A weekday that another day holds is
  // swapped with it. The new weekdays apply from today. When today's workout is already done or skipped they apply
  // from tomorrow, so today isn't opened again. Every earlier date keeps the weekdays it was planned with
  // (program.earlier), so what was done, skipped or missed stays where it was, and a missed workout still waits.
  // today: 'YYYY-MM-DD'. workouts: the saved workouts, to see whether today's is done.
  // Nothing changes for a rotation, your own schedule, an unknown day or the weekday it already has.
  function moveDay(program, dayId, weekday, today, workouts = []) {
    const now = readDate(today, 'today');
    const moved = dayOf(program, dayId);
    if (program?.schedule !== 'weekly' || !moved || !isWeekday(weekday) || moved.weekday === weekday) return program;
    const days = program.days.map(programDay => programDay === moved ? { ...programDay, weekday }
      : programDay?.weekday === weekday ? { ...programDay, weekday: moved.weekday } : programDay);
    const from = settledOn(program, slotDay(program, now), today, workouts) ? now + 1 : now;
    const earlier = earlierWeeks(program);
    // The weekdays being replaced are kept for the dates they covered. With none (a program not started yet, or a
    // second move on the same day) there is nothing to keep.
    const covered = Math.max(dayNumber(program.startDate), earlier.length ? dayNumber(earlier.at(-1).until) : -Infinity) < from;
    const replaced = { until: dateOf(from), weekdays: Object.fromEntries(program.days.map(programDay => [programDay.id, programDay.weekday])) };
    return { ...program, days, earlier: covered ? [...earlier, replaced] : earlier };
  }

  // A move made earlier today, looked at again before it is saved. If the workout today had before the move has been
  // done or skipped since, the new weekdays wait until tomorrow, as moveDay would have had it.
  function settleMove(program, today, workouts = []) {
    const now = readDate(today, 'today');
    if (program?.schedule !== 'weekly') return program;
    const earlier = earlierWeeks(program);
    const last = earlier.at(-1);
    if (!last || dayNumber(last.until) !== now) return program;
    const before = program.days.find(programDay => last.weekdays[programDay.id] === weekdayOf(now)) ?? null;
    if (!settledOn(program, before, today, workouts)) return program;
    return { ...program, earlier: [...earlier.slice(0, -1), { ...last, until: dateOf(now + 1) }] };
  }

  // ---------- several programs (2026-12-17) ----------
  // One program is in use at a time. The others are saved beside it (workout-storage.js). Swapping one out must lose
  // nothing of it, and the time it was away must not come back as missed workouts.

  // A program being put aside on a date, for another one. What was planned up to then stays as it was, missed workouts
  // included. Nothing more is planned from tomorrow, or from today when today's own workout is still to do: it was not
  // missed, so it doesn't wait as if it were. Back on the same day it is today's again, a rotation comes back to it,
  // and fixed weekdays go on with the day you come back (the same rule for both since 2026-12-17).
  // On your own schedule there are no dates, so nothing changes: the next turn is simply the next turn.
  // unstarted: the program was saved without ever being used, so it starts on the day it is first used.
  function pause(program, today, workouts = [], { unstarted = false } = {}) {
    const now = readDate(today, 'today');
    if (!program || blocking(program).length || program.schedule === 'flexible' || openAway(program)) return program;
    const due = slotDay(program, now);
    const from = unstarted ? program.startDate : dateOf(due && !settledOn(program, due, today, workouts) ? now : now + 1);
    return { ...program, away: [...awayOf(program), { from }] };
  }

  // A saved program being put back in use on a date. The time away is closed, so it was never planned. One that was
  // away since before its first day starts now instead (or on its own start date, if that is still to come).
  function resume(program, today) {
    const now = readDate(today, 'today');
    const open = openAway(program);
    if (!open) return program;
    const { away, ...rest } = program;
    const start = dayNumber(program.startDate);
    if (dayNumber(open.from) <= start) return { ...rest, startDate: dateOf(Math.max(start, now)) };
    const closed = [...awayOf(program), ...(now > dayNumber(open.from) ? [{ from: open.from, until: today }] : [])];
    return closed.length ? { ...rest, away: closed } : rest;
  }

  // A copy to change without touching the first: the same days, exercises and settings, with nothing done, skipped or
  // missed in it. It is saved, not in use.
  function duplicate(program, { id, name, today }) {
    const { away, earlier, ...rest } = JSON.parse(JSON.stringify(program));
    return pause({ ...rest, id, name, startDate: today, skipped: [] }, today, [], { unstarted: true });
  }

  // A name no other program here has: "Upper / lower", then "Upper / lower 2".
  function uniqueName(name, taken) {
    const used = new Set(taken.map(other => String(other ?? '').trim().toLowerCase()));
    let candidate = name;
    for (let n = 2; used.has(candidate.toLowerCase()); n++) candidate = `${name} ${n}`;
    return candidate;
  }

  // The program as a week to look at, in the order it is trained:
  //   { kind: 'weekly' | 'rotation' | 'flexible', cards: [{ day, when, short }], rest: [when] }
  // when: "Monday", "Day 1" or "Workout 1". short: "Mon", "Day 1" or "1". rest: the days with nothing planned, short.
  // Only for a program that passes check() (empty days aside).
  const WEEK = [[1, 'Monday'], [2, 'Tuesday'], [3, 'Wednesday'], [4, 'Thursday'], [5, 'Friday'], [6, 'Saturday'], [0, 'Sunday']];
  function outline(program) {
    if (program.schedule === 'flexible') {
      return { kind: 'flexible', rest: [], cards: program.days.map((day, i) => ({ day, when: `Workout ${i + 1}`, short: String(i + 1) })) };
    }
    const places = program.schedule === 'weekly'
      ? WEEK.map(([weekday, name]) => ({ day: program.days.find(day => day.weekday === weekday), when: name, short: name.slice(0, 3) }))
      : program.cycle.map((id, i) => ({ day: dayOf(program, id), when: `Day ${i + 1}`, short: `Day ${i + 1}` }));
    return { kind: program.schedule, cards: places.filter(place => place.day), rest: places.filter(place => !place.day).map(place => place.short) };
  }

  // The template changes below never change the program they are given. Each gives back a new one,
  // or the one it was given when the day or the exercise it names isn't there.
  // They don't judge the values they are handed, and they step around damage. check() reports both.

  const has = (list, exerciseId) => list.some(entry => entry?.exerciseId === exerciseId);
  // A new program with one day's exercise list replaced by what change() gives. Nothing from change(): no change.
  function onDay(program, dayId, change) {
    const programDay = dayOf(program, dayId);
    const exercises = Array.isArray(programDay?.exercises) ? change(programDay.exercises) : null;
    if (!exercises) return program;
    const group = workoutGroups(program).find(group => group.includes(programDay));
    return { ...program, days: program.days.map(candidate => group.includes(candidate)
      ? { ...candidate, exercises: candidate === programDay ? exercises : exercises.map(copy) } : candidate) };
  }

  // The program's exercise settings with one exercise's filled in. What the program already holds for it is kept,
  // and only what it lacks is taken from what was given: a range it has none of, a step that was never given.
  // A step of null is a setting: bodyweight. A step that is wrong is kept, for check() to report.
  // A record that can't be read is replaced.
  function withSettings(program, exerciseId, { step, repRange }) {
    const held = settingsOf(program, exerciseId);
    const own = typeof held === 'object' && held !== null && !Array.isArray(held) ? held : {};
    return { ...program.exercises, [exerciseId]: {
      ...own,
      repRange: own.repRange != null ? own.repRange : copy(repRange),
      step: own.step !== undefined ? own.step : copy(step),
    } };
  }

  // Adds an exercise to the end of a day. An exercise can be on a day once: a second add changes nothing.
  // Its rep range and weight step belong to the exercise, so they are set the first time it is added
  // and kept after that. step: { value, unit }, or null for bodyweight. Leave it out and check() asks for it.
  // A step that was never given is filled in when the exercise is added to another day with one.
  // On the day it is already on, setExercise is the way.
  function addExercise(program, dayId, exerciseId, options = {}) {
    const { step, repRange = program.repRange, sets = settings.startingSets } = options;
    const added = onDay(program, dayId, list => has(list, exerciseId) ? null : [...list, { exerciseId, sets }]);
    return added === program ? added : { ...added, exercises: withSettings(program, exerciseId, { step, repRange }) };
  }

  // Takes an exercise off a day. Its rep range and step are kept, in case it comes back.
  function removeExercise(program, dayId, exerciseId) {
    return onDay(program, dayId, list => has(list, exerciseId) ? list.filter(entry => entry?.exerciseId !== exerciseId) : null);
  }

  // Moves an exercise to another place in its day's order. toIndex counts from 0. Past the end means last.
  function moveExercise(program, dayId, exerciseId, toIndex) {
    return onDay(program, dayId, list => {
      const from = list.findIndex(entry => entry?.exerciseId === exerciseId);
      if (from < 0 || !Number.isInteger(toIndex)) return null;
      const to = Math.min(Math.max(toIndex, 0), list.length - 1);
      if (to === from) return null;
      const moved = [...list];
      moved.splice(to, 0, ...moved.splice(from, 1));
      return moved;
    });
  }

  // Changes how many sets an exercise has on one day.
  function setSets(program, dayId, exerciseId, sets) {
    return onDay(program, dayId, list => has(list, exerciseId)
      ? list.map(entry => entry?.exerciseId === exerciseId ? { ...entry, sets } : entry) : null);
  }

  // Changes an exercise's rep range, its weight step, or both. They belong to the exercise, so every day changes at once.
  // changes: { repRange?, step? }. Leave one out to keep it. step: { value, unit }, or null for bodyweight.
  function setExercise(program, exerciseId, changes = {}) {
    const own = settingsOf(program, exerciseId);
    if (!own) return program;
    const changed = { ...own };
    if (changes.repRange !== undefined) changed.repRange = copy(changes.repRange);
    if (changes.step !== undefined) changed.step = copy(changes.step);
    return { ...program, exercises: { ...program.exercises, [exerciseId]: changed } };
  }

  // The whole-split swap: puts one exercise in another's place on every day that holds it, keeping its place
  // and its set count. (A swap for one workout only changes nothing here. The logger does that inside the workout.)
  // On a day that already holds the new exercise the old one is just taken off, because an exercise is on a day once.
  // The new exercise keeps the rep range and step the program already has for it, on a day or not. What it lacks is
  // filled in: its range starts as the old exercise's, and its step is the one given: { value, unit }, or null for
  // bodyweight. Leave the step out and check() asks for it. The old exercise's settings are kept, in case it comes back.
  function replaceExercise(program, fromId, toId, options = {}) {
    const days = Array.isArray(program?.days) ? program.days : [];
    const holds = (programDay, exerciseId) => Array.isArray(programDay?.exercises) && has(programDay.exercises, exerciseId);
    if (fromId === toId || !days.some(programDay => holds(programDay, fromId))) return program;
    const swapped = { ...program, days: days.map(programDay => {
      if (!holds(programDay, fromId)) return programDay;
      const exercises = holds(programDay, toId)
        ? programDay.exercises.filter(entry => entry?.exerciseId !== fromId)
        : programDay.exercises.map(entry => entry?.exerciseId === fromId ? { ...entry, exerciseId: toId } : entry);
      return { ...programDay, exercises };
    }) };
    const { step, repRange = settingsOf(program, fromId)?.repRange ?? program.repRange } = options;
    return { ...swapped, exercises: withSettings(program, toId, { step, repRange }) };
  }

  // Makes one day's exercise list a copy of another's, set counts included. What that day held before is replaced.
  function copyDay(program, fromDayId, toDayId) {
    const from = dayOf(program, fromDayId);
    if (!Array.isArray(from?.exercises) || fromDayId === toDayId) return program;
    return onDay(program, toDayId, () => from.exercises.map(copy));
  }

  const api = {
    settings, frequencies, splits, anyDay, defaults, defaultWeekdays, newProgram, check, plans,
    canVaryWorkouts, workoutGroups, setWorkoutVariations, restoreWorkoutVariations,
    calendar, agenda, upcoming, skip, skipMissed, afterDelete, moveDay, settleMove,
    pause, resume, duplicate, uniqueName, outline, blocking,
    addExercise, removeExercise, moveExercise, setSets, setExercise, replaceExercise, copyDay,
  };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.workoutProgram = api;
})(typeof window === 'object' ? window : globalThis);
