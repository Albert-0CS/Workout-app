// Progression rules: the next target for every set of an exercise.
// Spec: "Knowledge Base/8 Intelligence/Progression Rules.md" in the vault one level up.
// Plain arithmetic on saved workouts. It reads no storage, touches no page and changes nothing it is given.
// Tests: node tools/test-progression.cjs
(function (root) {
  'use strict';

  // Every judgment number is here, so a different answer is one edit.
  const settings = {
    usualEffort: 1,        // RIR assumed for a set that wasn't rated, unless the plan says otherwise
    stallSessions: 3,      // flat sessions in a row that make a stall (decided 2026-11-26)
    backoffShare: 0.1,     // a back-off is the whole number of steps closest to this share of the weight
    weightTolerance: 0.05, // 99.99 and 100 are the same weight
    lbPerKg: 2.20462,      // the same factor workout-storage.js uses
    heaviest: 100000,      // a set heavier than this, or with more reps than mostReps, is not believed
    mostReps: 1000,
    mostSets: 20,          // the most sets a plan can ask for
    // Back from a break, in days since the exercise was last trained (approved 2026-11-26).
    breakRepeat: 14,       // from here last time is repeated, with no progress asked
    breakLighter: 21,      // from here the target is a back-off lighter
    breakRestart: 42,      // from here you pick the weight again
    // The typo question (widened 2026-11-28, in place of the limits approved on 2026-11-26). A weight is asked about
    // before it is built on when it is more than typoRise above the heaviest that set has been in the typoSessions
    // sessions before AND more than typoSteps steps above it (with no step, the share alone), or when it is at or
    // under typoBelow times the lightest. So 315 typed for 225, and 360 for 180 (both sides for one side), are asked.
    typoRise: 0.25,
    typoSteps: 3,
    typoBelow: 0.5,
    typoSessions: 3,
    // Old warm-ups (approved 2026-11-26). In a workout saved before warm-up marks existed, leading sets
    // under this share of that day's heaviest set are guessed to be warm-ups.
    warmupShare: 0.85,
    marksFormat: 2,        // a workout saved with this format number, or a later one, had warm-up marks
  };
  const slack = 1e-9;      // room for floating-point error and nothing more

  const isRir = rir => Number.isInteger(rir) && rir >= 0 && rir <= 4;
  const isRange = range => Array.isArray(range) && range.length === 2 &&
    Number.isInteger(range[0]) && Number.isInteger(range[1]) &&
    range[0] >= 1 && range[1] >= range[0] && range[1] <= settings.mostReps;
  // Three decimals is finer than any plate.
  const tidy = weight => Math.round(weight * 1000) / 1000;
  // A step has to be more than twice the tolerance, so one step up or down can never pass for the same weight.
  const isStep = step => typeof step === 'object' && step !== null && Number.isFinite(step.value) &&
    tidy(step.value) === step.value && step.value > 2 * settings.weightTolerance && step.value <= settings.heaviest &&
    ['lb', 'kg'].includes(step.unit);
  // No weight is no weight in either unit, so a bodyweight set saved under lb matches one saved under kg.
  const sameWeight = (a, b) => (a.unit === b.unit || (a.weight === 0 && b.weight === 0)) &&
    Math.abs(a.weight - b.weight) <= settings.weightTolerance + slack;

  // A date is 'YYYY-MM-DD', as workouts save it. Days are counted on the calendar, so a clock change never moves one.
  // NaN for anything that isn't a real date.
  function dayNumber(text) {
    if (typeof text !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(text)) return NaN;
    const number = Date.parse(text + 'T00:00:00Z') / 86400000;
    return Number.isFinite(number) && new Date(number * 86400000).toISOString().slice(0, 10) === text ? number : NaN;
  }

  // plan: { repRange: [bottom, top], sets, step: { value, unit } | null, usualEffort? }
  // A null step means bodyweight: nothing to add or take off. A missing step is refused.
  function readPlan(plan) {
    if (!isRange(plan?.repRange)) throw new TypeError('plan.repRange must be [bottom, top]');
    if (!Number.isInteger(plan.sets) || plan.sets < 1 || plan.sets > settings.mostSets) {
      throw new TypeError(`plan.sets must be a whole number from 1 to ${settings.mostSets}`);
    }
    if (plan.step !== null && !isStep(plan.step)) {
      throw new TypeError('plan.step must be { value, unit } with a value above 0.1 in thousandths at most, or null for bodyweight');
    }
    return {
      bottom: plan.repRange[0], top: plan.repRange[1], sets: plan.sets, step: plan.step,
      effort: isRir(plan.usualEffort) ? plan.usualEffort : settings.usualEffort,
    };
  }

  // A weight logged in the other unit is converted and rounded to a whole step first.
  // A real weight never rounds down to nothing.
  function weightIn(step, set) {
    if (!step || set.unit === step.unit) return set.weight;
    const converted = set.unit === 'kg' ? set.weight * settings.lbPerKg : set.weight / settings.lbPerKg;
    return tidy(Math.max(Math.round(converted / step.value), set.weight > 0 ? 1 : 0) * step.value);
  }

  // Only a real warm-up mark hides a set.
  const isWorking = set => set.warmup !== true;
  // Warm-ups are dropped first, then only the planned sets count.
  const working = (sets, planned) => sets.filter(isWorking).slice(0, planned);
  // A number nobody lifts is a slip of the finger or damaged data. A session holding one is not built on.
  const believable = set => set.weight <= settings.heaviest && set.reps <= settings.mostReps;
  // Weights in the step's unit, only a real rating kept, and what was typed kept beside them.
  const inStepUnit = (sets, step) => sets.map(set => ({
    weight: weightIn(step, set), unit: step?.unit ?? set.unit, reps: set.reps, rir: isRir(set.rir) ? set.rir : null,
    logged: { weight: set.weight, unit: set.unit },
  }));
  // The sets that count, in the step's unit. null when there are none or one of them isn't believable,
  // as logged or once converted, where the number can be more than twice as big.
  function countedSets(sets, planned, step) {
    const counted = working(sets, planned);
    if (!counted.length || !counted.every(believable)) return null;
    const converted = inStepUnit(counted, step);
    return converted.every(believable) ? converted : null;
  }

  // Could the logger that saved this workout mark a warm-up? Yes from the marks format on, and yes if any set
  // anywhere in the workout is marked.
  const hadMarks = workout => (Number.isInteger(workout.format) && workout.format >= settings.marksFormat) ||
    (workout.exercises ?? []).some(entry => Array.isArray(entry?.sets) && !entry.sets.every(isWorking));

  // Old warm-ups. A workout saved before warm-up marks existed can hold warm-ups that read as working sets.
  // When it has more sets than planned, its leading sets under a share of that day's heaviest set are guessed
  // to be warm-ups, and never more of them than the surplus. Gives back how many.
  function guessWarmups(workout, entry, planned, step) {
    const surplus = entry.sets.length - planned;
    // With no step the weights stay as typed, so they can only be compared in one unit.
    if (surplus <= 0 || hadMarks(workout) || (!step && entry.sets.some(set => set.unit !== entry.sets[0].unit))) return 0;
    const weights = entry.sets.map(set => weightIn(step, set));
    // A set that isn't believed, as logged or once converted, is not that day's heaviest set.
    const heaviest = weights.filter((weight, i) => believable(entry.sets[i]) && weight <= settings.heaviest)
      .reduce((a, b) => Math.max(a, b), 0);
    const light = settings.warmupShare * heaviest - slack;
    let guessed = 0;
    while (guessed < surplus && weights[guessed] < light) guessed++;
    return guessed;
  }

  // "Last time" goes by when a workout was finished. A workout with no finish time goes by its date,
  // and counts as earlier than a timed workout on the same day. A tie after that goes to the workout saved later.
  function finishTime(workout) {
    const finished = typeof workout.finishedAt === 'string' ? Date.parse(workout.finishedAt) : NaN;
    const timed = Number.isFinite(finished);
    return { time: timed ? finished : Date.parse(workout.date + 'T00:00:00'), timed };
  }
  const newestFirst = workouts => workouts
    .map((workout, saved) => ({ workout, saved, ...finishTime(workout) }))
    .sort((a, b) => b.time - a.time || b.timed - a.timed || b.saved - a.saved);

  // One finished workout's counted sets for the exercise, or null when it has none to build on.
  // lowerNext is the answer to "Lower the weight next time?": true, false, or null when not answered.
  // guessed holds the sets taken for warm-ups in a workout saved before warm-up marks, as logged.
  function readSession(workout, exerciseId, plan, time, order, guess) {
    // The logger keeps an exercise to one entry per workout. If a file holds two, the first usable one counts.
    for (const [place, entry] of (workout.exercises ?? []).entries()) {
      if (entry?.exerciseId !== exerciseId || !Array.isArray(entry.sets)) continue;
      // A workout saved before programs existed counts as logged with today's set count and range.
      // So does one whose saved set count is not a count a plan could have.
      const planned = Number.isInteger(entry.plannedSets) && entry.plannedSets > 0 && entry.plannedSets <= settings.mostSets
        ? entry.plannedSets : plan.sets;
      const warmups = guess ? guessWarmups(workout, entry, planned, plan.step) : 0;
      const sets = countedSets(entry.sets.slice(warmups), planned, plan.step);
      if (!sets) continue;
      const [bottom, top] = isRange(entry.repRange) ? entry.repRange : [plan.bottom, plan.top];
      const lowerNext = typeof entry.lowerNext === 'boolean' ? entry.lowerNext : null;
      const guessed = entry.sets.slice(0, warmups).map(({ weight, unit, reps }) => ({ weight, unit, reps }));
      // place, date and backedOff are read by the coach (coach.js): where the exercise came in the workout, the day,
      // and whether a back-off you accepted set its targets.
      return { workoutId: workout.id, time, order, planned, bottom, top, lowerNext, guessed, sets,
        place, date: workout.date, backedOff: entry.backedOff === true };
    }
    return null;
  }

  // The exercise's sessions from a newest-first list, read one at a time.
  // setAside holds ids of workouts not to build on. guess: whether old warm-ups are guessed.
  function* sessionsOf(sorted, exerciseId, plan, setAside, guess) {
    const skipped = setAside ?? [];
    for (let order = 0; order < sorted.length; order++) {
      const { workout, time } = sorted[order];
      const session = skipped.includes(workout.id) ? null : readSession(workout, exerciseId, plan, time, order, guess);
      if (session) yield session;
    }
  }

  // The typo question. A set is odd when its weight is more than typoRise above the heaviest that set has been in
  // the few sessions before it and more than typoSteps steps above it, or at or under typoBelow times the lightest.
  // Weights are in the step's unit, rounded to a whole step as everywhere else. earlier: those sessions, newest
  // first. step: the plan's step, or null, when the share alone decides.
  // Gives back the first odd set, or null. before is the weight it was measured against: the heaviest or the
  // lightest that set has been, and of equal weights the newest. Both weights are as they were typed.
  function oddWeight(session, earlier, step) {
    for (let i = 0; i < session.sets.length; i++) {
      const set = session.sets[i];
      // With no step the weights stay as typed, so only sets in the same unit can be compared.
      // No weight is no weight in either unit.
      const before = earlier.map(other => other.sets[i])
        .filter(other => other && (other.unit === set.unit || set.weight === 0 || other.weight === 0));
      if (!before.length) continue;
      const heaviest = before.reduce((a, b) => b.weight > a.weight ? b : a);
      const lightest = before.reduce((a, b) => b.weight < a.weight ? b : a);
      // Added weight after none is a change of kind, not a slip. A jump of a few steps is ordinary progress, however
      // large a share of a light weight it is, so it needs both the share and the steps.
      const tooHeavy = heaviest.weight > 0 && set.weight > (1 + settings.typoRise) * heaviest.weight + slack &&
        (!step || set.weight - heaviest.weight > settings.typoSteps * step.value + slack);
      // No weight after no weight is not a slip.
      const tooLight = lightest.weight > 0 && set.weight <= settings.typoBelow * lightest.weight + slack;
      const against = tooHeavy ? heaviest : tooLight ? lightest : null;
      if (against) return { workoutId: session.workoutId, set: i, ...set.logged, before: { ...against.logged } };
    }
    return null;
  }

  // What the targets and the stall count both read: the exercise's sessions to build on, newest first.
  // setAside: ids of workouts not to build on, because you said a weight in them was mistyped.
  // confirmed: ids of workouts whose weight you said was right.
  // oldWarmups: false once you have said the light leading sets of old workouts were not warm-ups.
  // typo: the question waiting about the newest session, or null.
  function history({ workouts, exerciseId, setAside, confirmed, oldWarmups }, plan) {
    const sorted = newestFirst(workouts);
    const all = [...sessionsOf(sorted, exerciseId, plan, setAside, oldWarmups !== false)];
    const sure = confirmed ?? [];
    // Worked through oldest first. A session is trusted when its weights aren't odd beside the trusted sessions
    // before it, or when you said they were right. One the question was never answered about stays out, so it is
    // never built on and never makes a later session look odd. Nothing is remembered between calls: the sessions
    // are judged afresh under today's plan, so one stays out for as long as its counted sets still look odd.
    const trusted = [];
    let typo = null;
    for (let i = all.length - 1; i >= 0; i--) {
      const before = trusted.slice(-settings.typoSessions).reverse();
      typo = sure.includes(all[i].workoutId) ? null : oddWeight(all[i], before, plan.step);
      if (!typo) trusted.push(all[i]);
    }
    return { sorted, sessions: trusted.reverse(), typo };
  }

  // The day the exercise was last trained: the latest date of a workout holding a working set of it.
  // Every workout counts here, built on or not, because you did train that day. A workout belongs to the
  // date it was started on. NaN when there is none.
  function lastTrainedDay(workouts, exerciseId) {
    const days = workouts
      .filter(workout => (workout.exercises ?? []).some(entry =>
        entry?.exerciseId === exerciseId && Array.isArray(entry.sets) && entry.sets.some(isWorking)))
      .map(workout => dayNumber(workout.date)).filter(Number.isFinite);
    return days.length ? days.reduce((a, b) => Math.max(a, b)) : NaN;
  }

  const sameRange = (session, plan) => session.bottom === plan.bottom && session.top === plan.top;
  const everySetAtTop = session => session.sets.length >= session.planned && session.sets.every(set => set.reps >= session.top);
  // One full step lighter has to leave at least one step. So a weight under two steps has nothing lighter.
  const hasLighter = (set, step) => Boolean(step) && set.weight - step.value >= step.value - slack;
  // A back-off needs every set to have something lighter to go to.
  const canBackOff = (sets, step) => sets.every(set => hasLighter(set, step));
  // One set's back-off weight: lighter by whole steps, as close to the share as possible and at least one step.
  // A tie goes to the smaller drop.
  function backoffWeight(set, step) {
    const exact = set.weight * settings.backoffShare / step.value;
    const fewer = Math.floor(exact);
    const steps = Math.max(1, exact - fewer <= Math.ceil(exact) - exact + slack ? fewer : fewer + 1);
    return tidy(set.weight - steps * step.value);
  }

  // The target for every planned set. Each target is { weight, unit, reps, rule }.
  // rule is 1 to 5, 'start' when there was nothing to judge, or 'break'. A null weight means "you choose".
  // kind: 'first' (no session to build on), 'break' (the break check decided), 'new-range' (the rep range changed) or 'rules'.
  // today: 'YYYY-MM-DD', the day the workout is started. Leave it out and the break check doesn't run.
  // setAside, confirmed, oldWarmups: your saved answers to the typo and warm-up questions. See history() above.
  // break: null, or { days, band: '14-20' | '21-41' | '42+', outcome: 'repeat' | 'lighter' | 'restart' }.
  // typo: null, or the question waiting about the newest session:
  //       { workoutId, set, weight, unit, before: { weight, unit } }, with weights as they were typed.
  // last: the session the targets were built from, with weights in the step's unit, or null.
  function nextTargets({ workouts, exerciseId, plan: rawPlan, today, setAside, confirmed, oldWarmups }) {
    const plan = readPlan(rawPlan);
    const { step } = plan;
    if (today != null && Number.isNaN(dayNumber(today))) throw new TypeError('today must be YYYY-MM-DD');
    const { sessions: [last = null], typo } = history({ workouts, exerciseId, setAside, confirmed, oldWarmups }, plan);
    const result = { exerciseId, kind: 'rules', rule: null, lowered: false, offers: [], break: null, typo, last };
    const start = (weight, unit) => ({ weight, unit, reps: plan.bottom, rule: 'start' });
    if (!last) return { ...result, kind: 'first', targets: Array.from({ length: plan.sets }, () => start(null, step?.unit ?? null)) };

    // Only as many of last time's sets as are planned today become targets.
    const sets = last.sets.slice(0, plan.sets);
    const forEachPlannedSet = fromLast => {
      const targets = sets.map(fromLast);
      // A planned set with no match last time starts at the weight of the set before it.
      while (targets.length < plan.sets) {
        const before = targets[targets.length - 1];
        targets.push(start(before.weight, before.unit));
      }
      return targets;
    };
    const keep = (set, rule) => ({ weight: set.weight, unit: set.unit, reps: set.reps, rule });

    // Added weight with no step yet: the app has to ask for one.
    if (!step && last.sets.some(set => set.weight > 0)) result.offers.push('set-step');

    // A Yes to "Lower the weight next time?" counts when a set really fell under the range it was logged in
    // and one of today's sets has something lighter to go to. A set with nothing lighter keeps its weight.
    const lowered = last.lowerNext === true && last.sets.some(set => set.reps < last.bottom) && sets.some(set => hasLighter(set, step));
    const lighter = set => hasLighter(set, step) ? tidy(set.weight - step.value) : set.weight;

    // Back from a break. It comes before everything else because it is the only step that knows what day it is,
    // and it never asks for more than last time.
    const days = today == null ? NaN : dayNumber(today) - lastTrainedDay(workouts, exerciseId);
    if (days >= settings.breakRepeat) {
      const band = days >= settings.breakRestart ? '42+' : days >= settings.breakLighter ? '21-41' : '14-20';
      const back = (outcome, targets, yes = false) =>
        ({ ...result, kind: 'break', lowered: yes, break: { days, band, outcome }, targets });
      // Six weeks or more: you pick the weight again. Last time's numbers are still handed over, to show.
      if (band === '42+') {
        return back('restart', Array.from({ length: plan.sets }, () => ({ ...start(null, step?.unit ?? null), rule: 'break' })));
      }
      // Three weeks or more: a back-off, when one is possible. Otherwise, and under three weeks, last time is
      // repeated, and a Yes to lowering still takes its step off. Reps stay as they were, even under the range.
      // If the rep range changed as well, they start at the bottom of the new one.
      const backedOff = band === '21-41' && canBackOff(sets, step);
      const reps = sameRange(last, plan) ? set => set.reps : () => plan.bottom;
      const targets = forEachPlannedSet(set => ({
        weight: backedOff ? backoffWeight(set, step) : lowered ? lighter(set) : set.weight, unit: set.unit, reps: reps(set), rule: 'break',
      }));
      // The outcome is read off the targets, so the line you see can never say "lighter" over a repeat.
      const wentLighter = sets.some((set, i) => targets[i].weight < set.weight);
      return back(wentLighter ? 'lighter' : 'repeat', targets, lowered && !backedOff);
    }

    // A changed rep range: last time's weight, or one step lighter after a Yes, with reps at the bottom of the new range.
    if (!sameRange(last, plan)) {
      return { ...result, kind: 'new-range', lowered, targets: forEachPlannedSet(set => start(lowered ? lighter(set) : set.weight, set.unit)) };
    }

    // Rule 1: every planned set reached the top. Up one step, reps back to the bottom.
    if (everySetAtTop(last)) {
      if (!step) {
        // Bodyweight has nothing to add, so the target holds and the app offers two ways on.
        // With added weight already logged, the one thing missing is a step.
        if (!result.offers.length) result.offers.push('add-weight', 'raise-range');
        return { ...result, rule: 1, targets: forEachPlannedSet(set => keep(set, 1)) };
      }
      // A set already at the heaviest weight believed has nowhere to go, so it holds.
      return { ...result, rule: 1, targets: forEachPlannedSet(set => set.weight + step.value > settings.heaviest
        ? keep(set, 1)
        : { weight: tidy(set.weight + step.value), unit: set.unit, reps: plan.bottom, rule: 1 }) };
    }

    // Rule 2: a set fell below the range. A Yes lowers every set one step. Otherwise every set repeats.
    if (last.sets.some(set => set.reps < plan.bottom)) {
      return { ...result, rule: 2, lowered, targets: forEachPlannedSet(set => lowered
        ? { weight: lighter(set), unit: set.unit, reps: plan.bottom, rule: 2 }
        : keep(set, 2)) };
    }

    // Rules 3 to 5, each set by itself. Rule 3 comes first, so a set is never pushed past the top.
    return { ...result, targets: forEachPlannedSet(set => {
      if (set.reps >= plan.top) return keep(set, 3);
      if ((set.rir ?? plan.effort) === 0) return keep(set, 4);
      return { weight: set.weight, unit: set.unit, reps: set.reps + 1, rule: 5 };
    }) };
  }

  // Should the logger ask "Lower the weight next time?" about the sets just logged?
  // Only when a counted set is under the range and there is something lighter to go to.
  // Never about sets the rules wouldn't build on.
  function asksToLower({ sets, plan: rawPlan }) {
    const plan = readPlan(rawPlan);
    const counted = countedSets(sets, plan.sets, plan.step);
    return counted !== null && counted.some(set => set.reps < plan.bottom) && counted.some(set => hasLighter(set, plan.step));
  }

  // The warm-up question, asked once per exercise: the newest session where warm-ups were guessed,
  // as { workoutId, sets }, with the guessed sets as they were logged. null when there is none.
  function warmupGuess({ workouts, exerciseId, plan: rawPlan }) {
    const plan = readPlan(rawPlan);
    for (const session of sessionsOf(newestFirst(workouts), exerciseId, plan, null, true)) {
      if (session.guessed.length) return { workoutId: session.workoutId, sets: session.guessed };
    }
    return null;
  }

  // A session is flat when no set got more reps than the same set the session before,
  // at the same weights and range. Never flat: a session with every planned set at the top,
  // or one with more sets than the session before, because the extra set is a gain in itself.
  function isFlat(session, before) {
    if (session.bottom !== before.bottom || session.top !== before.top || everySetAtTop(session)) return false;
    if (session.sets.length > before.sets.length) return false;
    return session.sets.every((set, i) => sameWeight(set, before.sets[i]) && set.reps <= before.sets[i].reps);
  }

  // A back-off for today's planned sets. Same reps, raised to the bottom of the range if under it.
  // null when there is no step, or a weight is under two steps.
  function backoffTargets(session, plan) {
    const planned = session.sets.slice(0, plan.sets);
    if (!canBackOff(planned, plan.step)) return null;
    const targets = planned.map(set => ({ weight: backoffWeight(set, plan.step), unit: set.unit, reps: Math.max(set.reps, plan.bottom) }));
    while (targets.length < plan.sets) {
      const before = targets[targets.length - 1];
      targets.push({ weight: before.weight, unit: before.unit, reps: plan.bottom });
    }
    return targets;
  }

  // flat: how many sessions in a row, ending with the last one, were flat.
  // resetAfter: the id of the workout that was "last time" when a suggestion was accepted or
  // dismissed. That workout and everything before it don't count, even if it was later set aside.
  // setAside, confirmed, oldWarmups: as for nextTargets, so both read the same sessions.
  // backoff: what a back-off would be from the last session, or null.
  function stall({ workouts, exerciseId, plan: rawPlan, setAside, confirmed, oldWarmups, resetAfter }) {
    const plan = readPlan(rawPlan);
    const { sorted, sessions: all } = history({ workouts, exerciseId, setAside, confirmed, oldWarmups }, plan);
    const resetOrder = resetAfter == null ? -1 : sorted.findIndex(({ workout }) => workout.id === resetAfter);
    const counts = session => resetOrder < 0 || session.order < resetOrder;
    let flat = 0;
    if (all.length && sameRange(all[0], plan)) {
      while (flat + 1 < all.length && counts(all[flat]) && isFlat(all[flat], all[flat + 1])) flat++;
    }
    return { flat, stalled: flat >= settings.stallSessions, backoff: all.length ? backoffTargets(all[0], plan) : null };
  }

  // The sessions the rules build on, newest first, for the coach (coach.js), so it never reads history a second way.
  // Weights are in the plan's step unit. Gives { sessions, typo } as history() does.
  function sessions({ workouts, exerciseId, plan: rawPlan, setAside, confirmed, oldWarmups }) {
    const { sessions: list, typo } = history({ workouts, exerciseId, setAside, confirmed, oldWarmups }, readPlan(rawPlan));
    return { sessions: list, typo };
  }

  // Small helpers the coach shares, so a weight means the same thing in both files.
  const helpers = { sameWeight, hasLighter, backoffWeight, tidy, dayNumber, readPlan, slack };

  const api = { settings, nextTargets, asksToLower, warmupGuess, stall, sessions, helpers };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.workoutProgression = api;
})(typeof window === 'object' ? window : globalThis);
