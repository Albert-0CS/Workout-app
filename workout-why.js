// The explaining coach (2026-12-09, run D2; the showcase review's suggestion 3): why today's target is what it is, the
// last three sessions it stands on, and what each exercise will ask for next time and why. It only puts into words
// what progression.js and coach.js decided: it never decides a target, and it reads saved workouts, never writes them.
// Plain functions on what they are given (window.workoutWhy in the page, module.exports under Node for
// tools/test-logger-coach.cjs). The page draws the words (workout-sheets.js, workout-summary.js).
// Changed after the two reviews (2026-12-13): break words from the band, the typo question said, no "built on" mark
// for a target the rules no longer give, Next time on today's date and on the program as it is now, short reasons.
(root => {
  'use strict';

  const LB_PER_KG = 2.20462;
  const isWorking = set => set?.warmup !== true;
  const plural = (count, word, words = word + 's') => count + ' ' + (count === 1 ? word : words);
  const rangeText = range => range[0] + '–' + range[1] + ' reps';
  const stepText = step => step ? step.value + ' ' + step.unit : '';
  // "Bodyweight" only for a bodyweight exercise; an empty plate-loaded sled is "0 lb" (the lead's ruling, 2026-12-13).
  const weightText = (target, bodyweight) => target.weight === null ? 'You pick the weight'
    : target.weight === 0 && bodyweight ? 'Bodyweight' : target.weight + ' ' + target.unit;
  // The one honest line about who moves what (review 1, S7; matches coach.js: the coach may set a different target
  // and says why, and asks before it changes your program's range).
  const PROMISE = 'Targets move only by these rules (and the coach, when it is on, says why it changed one). Your program never changes without asking.';
  // Targets in runs at one weight, like the logger's chips: "140 lb × 9, 9, 8". "You pick the weight · 3 sets of 8" when
  // the rules leave the weight to you.
  function targetsText(targets, bodyweight = false) {
    const list = Array.isArray(targets) ? targets : [];
    if (!list.length) return '';
    if (list.every(target => target.weight === null)) return 'You pick the weight · ' + plural(list.length, 'set') + ' of ' + list[0].reps;
    const runs = [];
    for (const target of list) {
      const last = runs.at(-1);
      if (last && last.weight === target.weight && last.unit === target.unit) last.reps.push(target.reps);
      else runs.push({ weight: target.weight, unit: target.unit, reps: [target.reps] });
    }
    return runs.map(run => weightText(run, bodyweight) + ' × ' + run.reps.join(', ')).join(' · ');
  }
  const sameTargets = (a, b) => Array.isArray(a) && Array.isArray(b) && a.length === b.length &&
    a.every((target, i) => target.weight === b[i].weight && target.unit === b[i].unit && target.reps === b[i].reps);
  // The typo question still waiting about the newest session (review 2, S6).
  const typoLine = typo => typo ? 'Your newest session is not built on yet: the logger first asks whether ' + typo.weight + ' ' + typo.unit + ' was right.' : null;

  // The rule that set the targets, in plain words. result: progression.js nextTargets' result. plan: the plan it was
  // given ({ repRange, sets, step }). Gives { rule, lines, short }: rule is one sentence naming the rule; lines say what
  // it did to each set, when that helps; short is the few words a Next time card shows.
  function ruleWords(result, plan) {
    const [bottom, top] = plan.repRange;
    const step = plan.step ?? null;
    const last = result.last;
    if (result.kind === 'first') {
      return { rule: 'First time in your program, so there is nothing to build on yet.', short: 'First time: pick your weight',
        lines: ['Pick a weight you can lift for ' + rangeText(plan.repRange) + '. Next time builds on what you log.'] };
    }
    if (result.kind === 'break') {
      // The words follow the band and your answer, never only the outcome (review 2, S3): a Yes to lowering inside two
      // to three weeks is one step, not 10%.
      const { days, band, outcome } = result.break;
      const sameRange = last && last.bottom === bottom && last.top === top;
      const reps = sameRange ? 'with the same reps' : 'with reps from ' + bottom + ', the bottom of your new range';
      if (outcome === 'restart') {
        return { rule: 'Back after ' + days + ' days, six weeks or more away.', short: 'Back after ' + days + ' days: you pick the weight',
          lines: ['You pick the weight again, as your strength may have changed. Start with ' + bottom + ' reps.'] };
      }
      if (result.lowered) {
        return { rule: 'Back after ' + days + ' days.', short: 'Back after ' + days + ' days: one step lighter, as you asked',
          lines: ['One step lighter (' + stepText(step) + '), as you asked last time, ' + reps + '.'] };
      }
      if (band === '21-41' && outcome === 'lighter') {
        return { rule: 'Back after ' + days + ' days, three weeks or more away.', short: 'Back after ' + days + ' days: about 10% lighter',
          lines: ['About 10% lighter than last time, ' + reps + ', to ease back in.'] };
      }
      return { rule: 'Back after ' + days + ' days.', short: 'Back after ' + days + ' days: repeat last time',
        lines: [sameRange ? 'Last time is repeated, with no progress asked. No need to beat it today.'
          : 'Last time\'s weight, ' + reps + '. No progress asked today.'] };
    }
    if (result.kind === 'new-range') {
      return { rule: 'Your rep range is now ' + rangeText(plan.repRange) + ', so the reps start at the bottom of it.', short: 'New range: reps start at ' + bottom,
        lines: [result.lowered ? 'One step lighter than last time (' + stepText(step) + '), as you asked.' : 'Same weight as last time, at ' + bottom + ' reps.'] };
    }
    if (result.rule === 1) {
      if (!step) {
        return { rule: 'Last time every set reached ' + top + ' reps, the top of your range.', short: 'Every set reached ' + top + ': add weight or raise the range',
          lines: ['With no weight to add, the target holds. Add weight or raise the top of the range to keep moving.'] };
      }
      return { rule: 'Last time every set reached ' + top + ' reps, the top of your range, so the weight goes up.', short: '+' + stepText(step) + ': every set reached ' + top,
        lines: ['One step heavier (+' + stepText(step) + '), and the reps start again at ' + bottom + '.'] };
    }
    if (result.rule === 2) {
      return result.lowered
        ? { rule: 'A set fell under ' + bottom + ' reps last time, and you asked to lower the weight.', short: 'One step lighter, as you asked',
          lines: ['Every set is one step lighter (' + stepText(step) + '), from ' + bottom + ' reps.'] }
        : { rule: 'A set fell under ' + bottom + ' reps last time, so last time is repeated.', short: 'Repeat: a set fell under ' + bottom,
          lines: ['Same weight and reps, to win those reps back before adding more.'] };
    }
    // Rules 3 to 5, set by set: one more rep until every set reaches the top, then the weight goes up.
    const holds = [];
    const lines = result.targets.map((target, i) => {
      const before = last?.sets?.[i];
      const name = 'Set ' + (i + 1) + ': ';
      if (target.rule === 5 && before) return name + 'one more rep than last time (' + before.reps + ' → ' + target.reps + ').';
      if (target.rule === 4 && before) {
        holds.push('set ' + (i + 1) + ' holds (no reps left)');
        // An unrated set counts as the plan's usual effort (review 2, C3).
        return name + 'same as last time, as ' + (before.rir === null ? 'it was counted as no reps left' : 'you had no reps left') + ' (' + before.reps + ').';
      }
      if (target.rule === 3) {
        holds.push('set ' + (i + 1) + ' holds at ' + top);
        return name + 'already at ' + top + ', so it holds while the others catch up.';
      }
      return name + 'new today, at the weight of the set before, from ' + bottom + ' reps.';
    });
    const adds = result.targets.some(target => target.rule === 5);
    const short = (adds ? 'One more rep per set' : 'Same reps') + (holds.length ? (adds ? '; ' : ': ') + holds.join(', ') : '');
    return { rule: 'Add a rep: each set asks for one more rep than last time until every set reaches ' + top + '. Then the weight goes up.', lines, short };
  }

  // Why the open exercise's targets are what they are. item: the draft's exercise (plan, targets, targetSource, coach,
  // backedOff, targetNote, sets). result: nextTargets worked out again with what the logger gave it at the start, or
  // null when that failed. bodyweight: whether the exercise is a bodyweight one. Gives { targets, rule, lines, source }:
  // source 'rules', 'coach', 'back-off', 'none' or 'started' (the targets no longer match what the rules give now, so
  // only the note saved at the start is shown).
  function explainTarget(item, result, { bodyweight = false } = {}) {
    const targets = Array.isArray(item?.targets) ? item.targets : [];
    const today = targetsText(targets, bodyweight);
    if (item?.repeated && !item.plan && targets.length) {
      return { source: 'repeat', targets: today, rule: 'From the workout you repeated.',
        lines: ['This exercise isn\'t in your program, so no new target is worked out for it.'] };
    }
    if (!item?.plan || !targets.length) {
      return { source: 'none', targets: today, rule: 'This exercise has no target: it is not planned in your program.',
        lines: ['Your sets from last time show in the Last column.'] };
    }
    if (item.targetSource === 'back-off') {
      return { source: 'back-off', targets: today, rule: 'You chose to back off for today.',
        lines: ['No rep was gained for a few sessions in a row, so today is about 10% lighter with the same reps. The next target builds on what you log.'] };
    }
    const started = (item.sets ?? []).some(isWorking);
    if (item.targetSource === 'coach' && item.coach?.changed) {
      return { source: 'coach', targets: today, rule: 'The coach set today\'s target.',
        lines: [item.coach.reason, 'The rule alone would ask for ' + targetsText(item.coach.ruleTargets, bodyweight) + '.' +
          // The ⋯ menu offers it only before the first working set (review 2, C1).
          (started ? '' : ' "Use the rule\'s target instead" is in the ⋯ menu.')].filter(Boolean) };
    }
    if (!result || !sameTargets(result.targets.map(({ weight, unit, reps }) => ({ weight, unit, reps })), targets)) {
      return { source: 'started', targets: today, rule: 'Today\'s target was set when this workout started.',
        lines: [item.targetNote || 'It came from an earlier session of this exercise, by the progression rules.'] };
    }
    const words = ruleWords(result, item.plan);
    const extra = item.targetSource === 'rule-chosen' && item.coach?.changed && item.coach?.coachTargets?.length
      ? ['The coach suggested ' + targetsText(item.coach.coachTargets, bodyweight) + '; you chose the rule\'s target.'] : [];
    return { source: 'rules', targets: today, rule: words.rule, lines: [...words.lines, ...extra, ...[typoLine(result.typo)].filter(Boolean)] };
  }

  // The session today's target builds on, to mark in the list: only when the words say the rules (or the coach, or a
  // back-off, which start from the same session) set it; never in the fallback, and never when you pick the weight
  // again (review 2, S2).
  function builtOnId(explain, result) {
    if (!result?.last || !['rules', 'coach', 'back-off'].includes(explain?.source)) return null;
    if (result.kind === 'break' && result.break?.outcome === 'restart') return null;
    return result.last.workoutId ?? null;
  }

  // The rules' order: newest finished first; a workout with no finish time counts at the start of its day and before
  // a timed one that day; then the one saved later (progression.js finishTime; review 2, C5).
  function finishTime(workout) {
    const finished = typeof workout?.finishedAt === 'string' ? Date.parse(workout.finishedAt) : NaN;
    const timed = Number.isFinite(finished);
    return { time: timed ? finished : Date.parse(workout?.date + 'T00:00:00'), timed };
  }
  const newestFirst = workouts => (Array.isArray(workouts) ? workouts : [])
    .map((workout, saved) => ({ workout, saved, ...finishTime(workout) }))
    .sort((a, b) => b.time - a.time || b.timed - a.timed || b.saved - a.saved)
    .map(entry => entry.workout);
  // Whether a finished workout is the newest one saved, by the rules' order.
  const isNewest = (workout, workouts) => newestFirst([...(workouts ?? []).filter(other => other.id !== workout.id), workout])[0] === workout;

  // The last `count` sessions of an exercise, newest first: { workoutId, date, text, warmups, built }. text: the working
  // sets in runs ("150 lb × 10 · 135 lb × 9, 8"). A workout you said holds a typo (setAside) is left out, as the rules
  // leave it out. builtOn: the id of the session the targets came from (builtOnId), marked built.
  function recentSessions(workouts, exerciseId, { setAside = [], count = 3, builtOn = null, summary } = {}) {
    const out = [];
    for (const workout of newestFirst(workouts)) {
      if (setAside.includes(workout.id)) continue;
      const entry = (workout.exercises ?? []).find(exercise => exercise?.exerciseId === exerciseId && Array.isArray(exercise.sets) && exercise.sets.some(isWorking));
      if (!entry) continue;
      out.push({ workoutId: workout.id, date: workout.date, text: summary(entry.sets), warmups: entry.sets.filter(set => !isWorking(set)).length,
        built: workout.id === builtOn });
      if (out.length >= count) break;
    }
    return out;
  }

  // The plan an exercise of a finished workout will have next time: the program's own range and step, and the sets a
  // day of the program as it is now plans for it: the day this workout was, when it still plans it, else the first day
  // that does (a new program has new ids, review 2 S4; an exercise swapped in for one workout may be planned on another
  // day, S5). null when no day plans it now, or there is no program.
  function planNextTime(program, workout, entry) {
    if (!program || !Number.isInteger(entry?.plannedSets)) return null;
    const own = program.exercises && Object.hasOwn(program.exercises, entry.exerciseId) ? program.exercises[entry.exerciseId] : null;
    if (!own || !Array.isArray(own.repRange) || own.step === undefined) return null;
    const days = Array.isArray(program.days) ? program.days : [];
    const setsOn = day => day?.exercises?.find(candidate => candidate?.exerciseId === entry.exerciseId)?.sets;
    const same = (program.id ?? null) === (workout.programId ?? null) ? days.find(day => day?.id === workout.programDayId) : null;
    const day = Number.isInteger(setsOn(same)) ? same : days.find(candidate => Number.isInteger(setsOn(candidate)));
    if (!day) return null;
    return { repRange: [...own.repRange], sets: setsOn(day), step: own.step ? { ...own.step } : null,
      ...(program.usualEffort !== undefined ? { usualEffort: program.usualEffort } : {}) };
  }

  // What each exercise of a finished workout will ask for next time, and why. G: progression.js; C: coach.js, given only
  // when the coach is on. workouts: every finished workout (this one included). today: 'YYYY-MM-DD', so a break counts
  // as the logger will count it (review 2, S1). answers: the saved answers (setAside, confirmed, oldWarmups,
  // stallReset). bodyweight(id): whether an exercise is a bodyweight one. Gives [{ exerciseId, kind, targets, rule,
  // short, lines }]: kind 'target', 'free' (added by you, no plan) or 'left' (no day of the program asks for it now).
  // Never throws.
  function nextTime({ workout, workouts, program, answers = {}, G, C = null, coachDeclined = {}, today, bodyweight = () => false }) {
    const setAside = answers.setAside ?? [];
    const confirmed = answers.confirmed ?? [];
    const oldWarmups = answers.oldWarmups ?? {};
    const stallReset = answers.stallReset ?? {};
    return (workout?.exercises ?? []).map(entry => {
      const exerciseId = entry.exerciseId;
      const bw = bodyweight(exerciseId);
      if (!Number.isInteger(entry.plannedSets)) {
        return { exerciseId, kind: 'free', targets: '', rule: 'Added by you, so there is no target.', short: 'Added by you: no target', lines: [] };
      }
      const plan = planNextTime(program, workout, entry);
      if (!plan) return { exerciseId, kind: 'left', targets: '', rule: 'No day of your program asks for it now, so there is no target.', short: 'Not in your program now', lines: [] };
      try {
        const result = G.nextTargets({ workouts, exerciseId, plan, today, setAside, confirmed, oldWarmups: oldWarmups[exerciseId] });
        const typo = typoLine(result.typo);
        if (C) {
          try {
            const advice = C.advise({ workouts, exerciseId, plan, today, answers: { setAside, confirmed, oldWarmups: oldWarmups[exerciseId],
              stallReset: stallReset[exerciseId], declined: coachDeclined[exerciseId] } });
            if (advice.changed && advice.reason) {
              return { exerciseId, kind: 'target', source: 'coach', targets: targetsText(advice.targets, bw), rule: 'The coach: ' + advice.reason,
                short: 'The coach: ' + advice.reason, lines: ['The rule alone would ask for ' + targetsText(result.targets, bw) + '.', ...(typo ? [typo] : [])] };
            }
          } catch { /* the rule's target stands */ }
        }
        const words = ruleWords(result, plan);
        return { exerciseId, kind: 'target', source: 'rules', targets: targetsText(result.targets, bw), rule: words.rule, short: words.short,
          lines: typo ? [typo] : [] };
      } catch {
        return { exerciseId, kind: 'left', targets: '', rule: 'The next target could not be worked out.', short: 'No target worked out', lines: [] };
      }
    });
  }

  // What the Next time card shows (review 1, S3): only the exercises with a target, then one line for the rest. Hidden
  // (show false) when nothing has a target.
  function nextTimeCard(items) {
    const list = Array.isArray(items) ? items : [];
    const targets = list.filter(item => item.kind === 'target');
    const free = list.filter(item => item.kind === 'free').length;
    const left = list.filter(item => item.kind === 'left').length;
    const notes = [...(free ? [plural(free, 'exercise') + ' you added ' + (free === 1 ? 'has' : 'have') + ' no target.'] : []),
      ...(left ? [plural(left, 'exercise') + (left === 1 ? ' has' : ' have') + ' no target now: no day of your program asks for ' + (left === 1 ? 'it.' : 'them.')] : [])];
    return { show: targets.length > 0, items: targets, note: notes.join(' ') };
  }

  // The words on the share card (workout-summary.js draws them). workout: the finished workout. name(id): an exercise's
  // name. bests: Map exerciseId -> { exerciseIndex, setIndex } (records.js). summary(sets, id): the working sets' words.
  // unit: the unit you use, for weight lifted (review 1, M3). bodyweight(id): whether an exercise is a bodyweight one.
  // Gives { title, date, stats, rows, bests }: every row; the picture works out how many fit (workout-summary.js layout).
  function shareCard(workout, { name, bests = new Map(), summary, duration = '', dateText = '', unit = 'lb', bodyweight = () => false }) {
    const exercises = (workout?.exercises ?? []).filter(entry => Array.isArray(entry.sets) && entry.sets.length);
    const sets = exercises.reduce((total, entry) => total + entry.sets.filter(isWorking).length, 0);
    const toUnit = set => set.unit === unit ? set.weight : unit === 'kg' ? set.weight / LB_PER_KG : set.weight * LB_PER_KG;
    const lifted = exercises.reduce((total, entry) => total + entry.sets.filter(isWorking).reduce((sum, set) => sum + toUnit(set) * set.reps, 0), 0);
    const bestRows = [];
    const rows = exercises.map(entry => {
      const best = bests.get(entry.exerciseId);
      const set = best && best.exerciseIndex === workout.exercises.indexOf(entry) ? entry.sets[best.setIndex] : null;
      if (set) bestRows.push({ name: name(entry.exerciseId), text: weightText(set, bodyweight(entry.exerciseId)) + ' × ' + set.reps });
      return { name: name(entry.exerciseId), text: summary(entry.sets, entry.exerciseId), best: Boolean(set) };
    });
    return {
      title: workout?.name || 'Workout',
      date: dateText,
      stats: [
        { value: String(exercises.length), label: exercises.length === 1 ? 'exercise' : 'exercises' },
        { value: String(sets), label: sets === 1 ? 'working set' : 'working sets' },
        ...(duration ? [{ value: duration, label: 'workout time' }] : [{ value: Math.round(lifted).toLocaleString('en-US') + ' ' + unit, label: 'lifted' }]),
      ],
      rows,
      bests: bestRows,
    };
  }

  const api = { PROMISE, targetsText, sameTargets, ruleWords, explainTarget, builtOnId, finishTime, newestFirst, isNewest, recentSessions,
    planNextTime, nextTime, nextTimeCard, shareCard };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.workoutWhy = api;
})(typeof window === 'object' ? window : globalThis);
