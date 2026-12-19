// What the AI coach is told (2026-12-17, step E). Every line is written here, field by field, from the app's own arithmetic;
// nothing is copied whole from storage. Notes, photos, measurements, water and ids of workouts are never read. Pure: the page
// gives a snapshot of what is saved (coach-ai-tasks.js), and each builder gives { text, known, ... }: text is what is sent, word
// for word, and known holds the weights and numbers in it, which the answer is checked against (coach-ai.js cleanWords).
(function (root) {
  'use strict';
  const node = typeof module === 'object' && module.exports;
  const A = node ? require('./coach-ai.js') : root.coachAi;
  const G = node ? require('./progression.js') : root.workoutProgression;
  const P = node ? require('./program.js') : root.workoutProgram;
  const C = node ? require('./coach.js') : root.workoutCoach;
  const W = node ? require('./weekly-sets.js') : root.weeklySets;
  const D = node ? require('./nutrition-data.js') : root.nutritionData;

  const tidy = value => String(Math.round(value * 100) / 100);
  const plural = (count, word) => `${count} ${word}${count === 1 ? '' : 's'}`;
  // A name the owner typed (a day, a program): one short line with nothing that could close the data block.
  const cleanName = (value, fallback = 'Workout') => {
    const name = typeof value === 'string' ? value.replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2066-\u2069<>{}|"`]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 40) : '';
    return name || fallback;
  };

  // Collects the lines and what they may be quoted for.
  function writer() {
    const lines = [];
    const weights = new Set();
    return {
      add: (...values) => lines.push(...values.filter(Boolean)),
      weight(value, unit) { weights.add(`${Number(tidy(value))}|${unit}`); return `${tidy(value)} ${unit}`; },
      // "175 lb x 8, 8, 7": sets at one weight share it. Warm-ups are already out.
      sets(list) {
        const groups = [];
        for (const set of list) {
          const last = groups[groups.length - 1];
          if (last && last.weight === set.weight && last.unit === set.unit) last.reps.push(set.reps);
          else groups.push({ weight: set.weight, unit: set.unit, reps: [set.reps] });
        }
        return groups.map(group => `${group.weight === 0 ? 'bodyweight' : group.weight === null ? 'your own weight' : this.weight(group.weight, group.unit)} x ${group.reps.join(', ')}`).join('; ');
      },
      done(extra = {}) {
        const text = lines.join('\n');
        return { text, known: { weights, numbers: new Set((text.match(/\d+(?:\.\d+)?/g) ?? []).map(value => String(Number(value)))) }, ...extra };
      },
    };
  }

  const isWorking = set => set && set.warmup !== true && Number.isFinite(set.weight) && set.reps > 0;
  const time = workout => Date.parse(workout.finishedAt) || 0;
  const sorted = workouts => [...workouts].sort((a, b) => a.date.localeCompare(b.date) || time(a) - time(b));
  const between = (list, from, to, field = 'date') => list.filter(entry => entry[field] >= from && entry[field] < to);
  const nameOf = (snap, id) => snap.catalog.find(entry => entry.id === id)?.name ?? id.split('-').map(word => word.charAt(0).toUpperCase() + word.slice(1)).join(' ').slice(0, 40);
  const average = list => list.reduce((sum, value) => sum + value, 0) / list.length;

  // ---------- food, weight, steps: averages only ----------
  function foodLine(snap, from, to, words) {
    if (!snap.food) return null;
    const days = new Map();
    for (const entry of between(snap.food.entries, from, to, 'day')) {
      const day = days.get(entry.day) ?? { kcal: 0, protein: 0 };
      day.kcal += Number(entry.kcal) || 0;
      day.protein += Number(entry.protein) || 0;
      days.set(entry.day, day);
    }
    if (!days.size) return `food, ${words}: nothing logged`;
    const target = targetOn(snap, W.addDays(to, -1));
    const kcal = Math.round(average([...days.values()].map(day => day.kcal)));
    const protein = Math.round(average([...days.values()].map(day => day.protein)));
    return `food, ${words}: ${plural(days.size, 'day')} logged, average ${kcal} kcal${target ? ` (target ${Math.round(target.kcal)})` : ''}, protein ${protein} g${target?.protein ? ` (target ${Math.round(target.protein)})` : ''}`;
  }
  // The food target in force on a day: the latest record from that day or before.
  function targetOn(snap, day) {
    const record = [...(snap.food?.targets ?? [])].filter(entry => entry?.from <= day).sort((a, b) => b.from.localeCompare(a.from))[0];
    return record ? D.targetInForce(record) : null;
  }
  const kcalFloor = snap => A.settings.kcalFloor[targetOn(snap, snap.today)?.inputs?.sex === 'female' ? 'female' : 'other'];
  function weightLine(out, snap, from, to, words) {
    const unit = snap.unit;
    const inUnit = entry => entry.unit === unit ? entry.weight : unit === 'lb' ? entry.weight * 2.20462 : entry.weight / 2.20462;
    const now = between(snap.bodyweight, from, to).map(inUnit);
    if (!now.length) return null;
    const before = between(snap.bodyweight, W.addDays(from, -7), from).map(inUnit);
    const show = list => out.weight(Math.round(average(list) * 10) / 10, unit);
    return `body weight, ${words}: average ${show(now)} from ${plural(now.length, 'weigh-in')}${before.length ? `, the 7 days before ${show(before)}` : ''}`;
  }
  function stepsLine(snap, from, to, words) {
    const days = between(snap.steps ?? [], from, to, 'day').map(entry => entry.value).filter(value => value > 0);
    return days.length ? `steps, ${words}: average ${Math.round(average(days))} on ${plural(days.length, 'day')}` : null;
  }

  // ---------- targets ----------
  // What the app asks for next on one exercise, with the code coach when it is on. null when it can't say.
  function nextOf(snap, exerciseId, plan, date = snap.today) {
    try {
      const { answers } = snap;
      const rules = G.nextTargets({ workouts: snap.workouts, exerciseId, plan, today: date, setAside: answers.setAside, confirmed: answers.confirmed, oldWarmups: answers.oldWarmups[exerciseId] });
      const advice = snap.coach.on && !rules.break ? adviceFor(snap, exerciseId, plan, date) : null;
      const targets = advice?.targets ?? rules.targets;
      const last = rules.last?.sets ?? null;
      let change = 'same as last time';
      if (rules.break) change = `back after ${rules.break.days} days`;
      else if (rules.kind === 'first' || !last) change = 'first time';
      else {
        const first = targets[0];
        const was = last[0];
        if (first.unit === was.unit && first.weight > was.weight) change = 'heavier';
        else if (first.unit === was.unit && first.weight < was.weight) change = 'lighter';
        else if (targets.some((target, i) => last[i] && target.reps > last[i].reps)) change = 'more reps';
      }
      return { targets, last, change, advice };
    } catch { return null; }
  }
  function adviceFor(snap, exerciseId, plan, today) {
    const { answers, coach } = snap;
    return C.advise({ workouts: snap.workouts, exerciseId, plan, today, closePick: snap.closePick, answers: { setAside: answers.setAside, confirmed: answers.confirmed,
      oldWarmups: answers.oldWarmups[exerciseId], stallReset: answers.stallReset[exerciseId], declined: coach.declined[exerciseId] } });
  }
  // The workout that can be started now, or null.
  function openSlot(snap) {
    const agenda = P.agenda({ program: snap.program, workouts: snap.workouts, date: snap.today });
    if (agenda.kind !== 'program' || !agenda.open) return null;
    return { ...agenda.open, schedule: agenda.schedule, doneToday: agenda.today.status === 'done', exercises: P.plans(snap.program, agenda.open.dayId) };
  }
  // Workouts done and planned in the calendar week of a date. planned is null on your own schedule.
  function weekCount(snap, monday) {
    const end = W.addDays(monday, 7);
    const done = between(snap.workouts, monday, end).length;
    if (!snap.program || snap.program.schedule === 'flexible') return { done, planned: null };
    const slots = P.calendar({ program: snap.program, workouts: snap.workouts, from: monday, to: W.addDays(end, -1), today: snap.today }) ?? [];
    return { done, planned: slots.filter(slot => slot.dayId && slot.status !== 'skipped').length || null };
  }
  const weekWords = ({ done, planned }) => planned ? `${done} of ${planned} workouts done` : `${plural(done, 'workout')} done`;

  // ---------- the welcome ----------
  // null when today is not a training day: nothing can be started, or a workout was already done today.
  function welcome(snap) {
    const slot = openSlot(snap);
    if (!slot || !slot.exercises.length || snap.workouts.some(workout => workout.date === snap.today)) return null;
    const out = writer();
    const monday = W.weekStart(snap.today);
    const week = weekCount(snap, monday);
    const day = cleanName(slot.name);
    out.add(`today's workout: ${day}${slot.missed ? ' (missed earlier, still to do)' : ''}`, `this week so far: ${weekWords(week)}`, 'targets today:');
    const up = [];
    for (const { exerciseId, plan } of slot.exercises.slice(0, 8)) {
      const next = nextOf(snap, exerciseId, plan);
      if (!next || next.change === 'first time' || next.targets.some(target => target.weight === null)) { out.add(`${nameOf(snap, exerciseId)}: no target yet, he picks the weight`); continue; }
      const asked = out.sets(next.targets);
      out.add(`${nameOf(snap, exerciseId)}: ${asked} (${next.change}; last time ${out.sets(next.last.slice(0, plan.sets))})`);
      if (next.change === 'heavier') up.push(`${nameOf(snap, exerciseId)} to ${tidy(next.targets[0].weight)}\u00a0${next.targets[0].unit}`);
    }
    // The welcome is kept for the day while these lines hold; the food line moves with every meal, so it isn't part of that.
    const mark = A.fingerprint(`${snap.today}\n${out.done().text}`);
    if (W.addDays(monday, 2) <= snap.today) out.add(foodLine(snap, monday, snap.today, 'this week until yesterday'));
    // The app's own line: there at once, and the whole welcome when no answer comes.
    const own = `${day} today. ${!up.length ? 'Your targets are ready in the logger.' : up.length === 1 ? `Going up: ${up[0]}.` : `Going up: ${up[0]} and ${up.length === 2 ? up[1] : `${up.length - 1} more`}.`}`;
    return out.done({ mark, own, week: weekWords(week), kcalFloor: kcalFloor(snap) });
  }

  // ---------- close calls ----------
  // The close calls of the next workout that have no saved pick: cards lettered a to h. null when there are none.
  function closeCalls(snap, picks = {}) {
    const slot = snap.coach.on ? openSlot(snap) : null;
    if (!slot) return null;
    const cards = [];
    for (const { exerciseId, plan } of slot.exercises) {
      if (cards.length >= A.settings.cardsMost) break;
      let advice;
      let list;
      try {
        advice = adviceFor({ ...snap, closePick: null }, exerciseId, plan, snap.today);
        if (!advice.card?.close) continue;
        list = G.sessions({ workouts: snap.workouts, exerciseId, plan, setAside: snap.answers.setAside, confirmed: snap.answers.confirmed, oldWarmups: snap.answers.oldWarmups[exerciseId] }).sessions;
      } catch { continue; }
      const card = A.cardText(advice, list, plan);
      if (!card || picks[exerciseId]?.mark === A.cardMark(card)) continue;
      cards.push({ letter: 'abcdefgh'[cards.length], exerciseId, mark: A.cardMark(card), plans: Object.keys(advice.card.plans).filter(name => name !== 'backoff'), text: card });
    }
    return cards.length ? { text: cards.map(card => `card ${card.letter}\n${card.text}`).join('\n'), cards } : null;
  }

  // ---------- the program, as the model reads it ----------
  function programLines(out, snap, withNext) {
    const { program } = snap;
    if (!program || P.check(program).some(problem => problem.code !== 'day-empty')) { out.add('program: none'); return; }
    out.add(`program: ${cleanName(program.name, 'Program')}, ${program.schedule === 'flexible' ? 'days in order on his own schedule' : program.schedule === 'rotation' ? 'a rotation of days' : `${program.days.length} days a week`}`);
    const told = new Set();
    const groups = P.workoutGroups(program);
    for (const day of program.days) {
      const group = groups.find(list => list.includes(day));
      if (group && group[0] !== day) { out.add(`day ${day.id} "${cleanName(day.name)}": the same workout as day ${group[0].id}`); continue; }
      out.add(`day ${day.id} "${cleanName(day.name)}":`);
      for (const { exerciseId, plan } of P.plans(program, day.id)) {
        let line = `- ${exerciseId} (${nameOf(snap, exerciseId)}): ${plural(plan.sets, 'set')} of ${plan.repRange[0]}-${plan.repRange[1]}`;
        if (withNext && !told.has(exerciseId)) {
          told.add(exerciseId);
          const next = nextOf(snap, exerciseId, plan);
          if (next && next.change !== 'first time' && next.targets.every(target => target.weight !== null)) {
            const flat = flatOf(snap, exerciseId, plan);
            line += `; next ${out.sets(next.targets)} (${next.change})${flat >= 2 ? `; no rep gained for ${flat} sessions` : ''}`;
            if (plan.step) out.weight(plan.step.value, plan.step.unit);
          }
        }
        out.add(line);
      }
    }
  }
  function flatOf(snap, exerciseId, plan) {
    try {
      return G.stall({ workouts: snap.workouts, exerciseId, plan, setAside: snap.answers.setAside, confirmed: snap.answers.confirmed,
        oldWarmups: snap.answers.oldWarmups[exerciseId], resetAfter: snap.answers.stallReset[exerciseId] }).flat;
    } catch { return 0; }
  }

  // Exercises that could take one's place: the same main muscles, not in the program, most shared helper muscles first.
  const mainMuscles = entry => entry.tags.filter(tag => tag.key.startsWith('muscle-group:') && tag.muscleRole !== 'secondary').map(tag => tag.key);
  function swapsFor(snap, exerciseId, most = 4) {
    const from = snap.catalog.find(entry => entry.id === exerciseId);
    if (!from) return [];
    const main = mainMuscles(from);
    const used = new Set((snap.program?.days ?? []).flatMap(day => (day.exercises ?? []).map(entry => entry.exerciseId)));
    const keys = new Set(from.tags.map(tag => tag.key));
    return snap.catalog.filter(entry => !used.has(entry.id) && main.length && main.every(tag => mainMuscles(entry).includes(tag)))
      .map(entry => ({ id: entry.id, shared: entry.tags.filter(tag => keys.has(tag.key)).length })).sort((a, b) => b.shared - a.shared).slice(0, most).map(entry => entry.id);
  }

  // ---------- the week ----------
  // monday: the first day of a week that has ended. null when no workout was done in it.
  function overview(snap, monday) {
    const end = W.addDays(monday, 7);
    const done = between(sorted(snap.workouts), monday, end);
    if (!done.length || end > snap.today) return null;
    const out = writer();
    const count = weekCount(snap, monday);
    const list = [];
    for (const workout of done) for (const exercise of workout.exercises) {
      const sets = exercise.sets.filter(isWorking);
      if (sets.length) list.push({ exerciseId: exercise.exerciseId, date: workout.date, sets });
    }
    const latest = new Map();
    for (const entry of list) latest.set(entry.exerciseId, entry);
    out.add(`week: ${monday} to ${W.addDays(end, -1)}`, `workouts: ${weekWords(count)}, ${plural(list.reduce((sum, entry) => sum + entry.sets.length, 0), 'working set')}`, 'lifts, newest session of the week, then the session before it:');
    const stuck = [];
    for (const [exerciseId, entry] of [...latest].slice(0, 24)) {
      const before = sorted(snap.workouts).filter(workout => workout.date < entry.date).reverse().flatMap(workout => workout.exercises)
        .find(exercise => exercise.exerciseId === exerciseId && exercise.sets.some(isWorking));
      const plan = planOf(snap, exerciseId);
      const flat = plan ? flatOf(snap, exerciseId, plan) : 0;
      if (flat >= 2) stuck.push(exerciseId);
      out.add(`- ${nameOf(snap, exerciseId)}: ${out.sets(entry.sets)}; before ${before ? out.sets(before.sets.filter(isWorking)) : 'nothing logged'}${flat >= 2 ? `; no rep gained for ${flat} sessions` : ''}`);
    }
    const muscles = W.weekSets(snap.workouts, snap.catalog, monday).muscles.filter(muscle => muscle.primarySets);
    if (muscles.length) out.add(`main sets by muscle: ${muscles.map(muscle => `${muscle.label} ${muscle.primarySets}`).join(', ')}`);
    out.add(foodLine(snap, monday, end, 'that week'), weightLine(out, snap, monday, end, 'that week'), stepsLine(snap, monday, end, 'that week'));
    programLines(out, snap, false);
    for (const exerciseId of stuck.slice(0, 3)) { const swaps = swapsFor(snap, exerciseId); if (swaps.length) out.add(`swaps for ${exerciseId}: ${swaps.join(', ')}`); }
    return out.done({ monday, week: weekWords(count), kcalFloor: kcalFloor(snap) });
  }
  function planOf(snap, exerciseId) {
    try { for (const day of snap.program?.days ?? []) { const found = P.plans(snap.program, day.id).find(entry => entry.exerciseId === exerciseId); if (found) return found.plan; } } catch { /* none */ }
    return null;
  }
  // The last week that has ended and had a workout in it: its Monday, or null.
  function lastWeek(snap) {
    const monday = W.addDays(W.weekStart(snap.today), -7);
    return between(snap.workouts, monday, W.addDays(monday, 7)).length ? monday : null;
  }

  // ---------- chat ----------
  function chat(snap, question) {
    const out = writer();
    const monday = W.weekStart(snap.today);
    out.add(`today: ${snap.today}`);
    programLines(out, snap, true);
    const slot = openSlot(snap);
    if (slot) out.add(`next workout: ${cleanName(slot.name)}${slot.date ? `, planned for ${slot.date}` : ''}`);
    out.add('last 2 workouts:');
    for (const workout of sorted(snap.workouts).slice(-2).reverse()) {
      out.add(`${workout.date} "${cleanName(workout.name)}": ${workout.exercises.map(exercise => ({ name: nameOf(snap, exercise.exerciseId), sets: exercise.sets.filter(isWorking) }))
        .filter(entry => entry.sets.length).map(entry => `${entry.name} ${out.sets(entry.sets)}${entry.sets.every(set => Number.isInteger(set.rir)) ? `, reps left ${entry.sets.map(set => set.rir).join(', ')}` : ''}`).join(' | ') || 'no working sets'}`);
    }
    const weeks = [0, 1, 2, 3].map(back => W.addDays(monday, -7 * back)).map(start => {
      const list = between(snap.workouts, start, W.addDays(start, 7));
      return `${start} ${plural(list.length, 'workout')}, ${plural(list.flatMap(workout => workout.exercises).flatMap(exercise => exercise.sets.filter(isWorking)).length, 'set')}`;
    });
    out.add(`weeks (from Monday, this one first): ${weeks.join('; ')}`);
    const tomorrow = W.addDays(snap.today, 1);
    out.add(foodLine(snap, W.addDays(snap.today, -7), snap.today, 'the last 7 days'), weightLine(out, snap, W.addDays(tomorrow, -7), tomorrow, 'the last 7 days'), stepsLine(snap, W.addDays(snap.today, -7), snap.today, 'the last 7 days'));
    const target = targetOn(snap, snap.today);
    if (target) out.add(`food target now: ${Math.round(target.kcal)} kcal${target.protein ? `, protein ${Math.round(target.protein)} g` : ''}`);
    return out.done({ kcalFloor: kcalFloor(snap), swaps: swapLines(snap, question) });
  }
  // Swap choices go with the question, not the data, so the cached data stays the same from one message to the next.
  function swapLines(snap, question) {
    if (!/\b(?:swap|replace|instead|alternative|switch|substitut\w*|change)\b/i.test(question)) return '';
    const words = new Set(question.toLowerCase().match(/[a-z]{3,}/g) ?? []);
    const inProgram = [...new Set((snap.program?.days ?? []).flatMap(day => (day.exercises ?? []).map(entry => entry.exerciseId)))];
    const scored = inProgram.map(id => ({ id, hits: nameOf(snap, id).toLowerCase().split(/[^a-z]+/).filter(word => word.length > 2 && [...words].some(other => other === word || other === `${word}s` || `${other}s` === word)).length }))
      .filter(entry => entry.hits).sort((a, b) => b.hits - a.hits).slice(0, 2);
    return scored.map(({ id }) => ({ id, swaps: swapsFor(snap, id) })).filter(entry => entry.swaps.length).map(entry => `swaps for ${entry.id}: ${entry.swaps.join(', ')}`).join('\n');
  }

  const api = { welcome, closeCalls, overview, chat, lastWeek, openSlot, weekCount, weekWords, swapsFor, mainMuscles, cleanName, nameOf, nextOf, kcalFloor };
  if (node) module.exports = api;
  else root.coachAiData = api;
})(typeof window === 'object' ? window : globalThis);
