// The AI coach's change cards (2026-12-17, step E): the one place that turns a suggestion into a change to the program.
// A suggestion is checked here against the program and the library, shown as before and after, and does nothing until Yes.
// Yes reads the program again and refuses when anything in it changed since the card was made. Saving and undo go through
// workoutStorage.saveProgramAndUnit, which checks the same thing once more under its own lock. Nothing else writes a program.
// The pure half (build, makeCard) is tested under Node: node tools/test-coach-ai.cjs
(function (root) {
  'use strict';
  const node = typeof module === 'object' && module.exports;
  const A = node ? require('./coach-ai.js') : root.coachAi;
  const P = node ? require('./program.js') : root.workoutProgram;
  const T = node ? require('./coach-ai-data.js') : root.coachAiData;

  const plural = (count, word) => `${count} ${word}${count === 1 ? '' : 's'}`;
  const has = (day, id) => (day.exercises ?? []).some(entry => entry.exerciseId === id);
  const find = (program, change) => program.days.find(day => day.id === change.day) ?? program.days.find(day => typeof day.name === 'string' && day.name.toLowerCase() === change.day.toLowerCase());
  const healthy = program => Boolean(program) && !P.check(program).some(problem => problem.code !== 'day-empty');
  const listWords = list => list.length < 2 ? list.join('') : `${list.slice(0, -1).join(', ')} and ${list[list.length - 1]}`;
  const lighter = sets => Math.max(1, Math.round(sets * 2 / 3));
  const setsByDay = program => Object.fromEntries(program.days.map(day => [day.id, Object.fromEntries((day.exercises ?? []).map(entry => [entry.exerciseId, entry.sets]))]));
  // The program with other set counts: { dayId: { exerciseId: sets } }. An exercise no longer there is passed over.
  const withSets = (program, counts) => ({ ...program, days: program.days.map(day => ({ ...day, exercises: (day.exercises ?? []).map(entry => Number.isInteger(counts[day.id]?.[entry.exerciseId]) ? { ...entry, sets: counts[day.id][entry.exerciseId] } : entry) })) });

  // The program a suggestion would give, with the card's words, or null when it may not be offered.
  // change: coach-ai.js readChange, or { kind: 'restore', counts } for the end of a lighter week. ctx: { catalog, stepOf(program, name) }.
  function build(program, change, ctx) {
    if (!healthy(program) || !change) return null;
    const name = id => T.nameOf(ctx, id);
    let next;
    let card;
    if (change.kind === 'sets') {
      const day = find(program, change);
      const entry = day?.exercises.find(other => other.exerciseId === change.exercise);
      if (!entry || !Number.isInteger(change.sets) || Math.abs(change.sets - entry.sets) !== 1 || change.sets < 1 || change.sets > A.settings.setsMost) return null;
      next = P.setSets(program, day.id, entry.exerciseId, change.sets);
      card = { title: change.sets > entry.sets ? 'Add a set' : 'Drop a set', where: `${name(entry.exerciseId)}, ${T.cleanName(day.name)}`, before: plural(entry.sets, 'set'), after: plural(change.sets, 'set') };
    } else if (change.kind === 'swap') {
      const [from, to] = [change.exercise, change.with].map(id => ctx.catalog.find(entry => entry.id === id));
      const days = program.days.filter(day => from && has(day, from.id));
      if (!from || !to || from.id === to.id || !days.length || days.some(day => has(day, to.id))) return null;
      const main = T.mainMuscles(from);
      if (!T.mainMuscles(to).some(muscle => main.includes(muscle))) return null;
      const { step, guessed } = ctx.stepOf(program, to.name);
      next = P.replaceExercise(program, from.id, to.id, { step });
      card = { title: 'Swap an exercise', where: listWords([...new Set(days.map(day => T.cleanName(day.name)))]), before: from.name, after: to.name,
        note: `Same sets and rep range. You pick the first weight${guessed && !program.exercises[to.id] ? ', and check its weight jump on the Program page' : ''}.` };
    } else if (change.kind === 'lighter' || change.kind === 'restore') {
      const counts = change.kind === 'restore' ? change.counts : Object.fromEntries(Object.entries(setsByDay(program)).map(([day, list]) => [day, Object.fromEntries(Object.entries(list).map(([id, sets]) => [id, lighter(sets)]))]));
      if (!counts) return null;
      next = withSets(program, counts);
      const total = (from, day) => from.days.find(other => other.id === day.id)?.exercises.reduce((sum, entry) => sum + entry.sets, 0) ?? 0;
      const rows = program.days.filter(day => total(program, day) !== total(next, day));
      if (!rows.length) return null;
      card = { title: change.kind === 'restore' ? 'End the lighter week' : 'A lighter week', where: 'Every day of your program',
        before: rows.map(day => `${T.cleanName(day.name)}: ${plural(total(program, day), 'set')}`).join('\n'), after: rows.map(day => `${T.cleanName(day.name)}: ${plural(total(next, day), 'set')}`).join('\n'),
        note: change.kind === 'restore' ? 'Puts back the sets you had before.' : 'Same exercises and weights, fewer sets. In 7 days the Coach page offers to put them back.' };
    } else return null;
    return healthy(next) && JSON.stringify(next) !== JSON.stringify(program) ? { next, card } : null;
  }

  // A card for a suggestion, or null. raw: the program as it is stored (workoutStorage.programSnapshot()). The program itself
  // isn't kept on the card, only its fingerprint.
  function makeCard(program, raw, change, ctx, { id, at, from }) {
    const built = raw ? build(program, change, ctx) : null;
    return built && { id, at, from, change, ...built.card, base: A.fingerprint(raw), programId: program.id ?? null, state: 'open' };
  }

  // ---------- in the page ----------
  const stale = 'Your program changed since this was suggested, so it was not used. Ask again for a new one.';
  // Gives { ok, card, message }. storage: workoutStorage. today: 'YYYY-MM-DD'.
  async function apply(card, { storage, ctx, today, addDays }) {
    if (card.state !== 'open') return { ok: false, card, message: 'This card was already answered.' };
    const raw = storage.programSnapshot();
    const program = storage.readProgram();
    const gone = message => ({ ok: false, card: { ...card, state: 'stale' }, message });
    if (!raw || !program || A.fingerprint(raw) !== card.base || (program.id ?? null) !== card.programId) return gone(stale);
    const built = build(program, card.change, ctx);
    if (!built) return gone(stale);
    try {
      await storage.saveProgramAndUnit(built.next, storage.readUnit(), raw);
    } catch (error) {
      return error?.message === 'program-changed' ? gone(stale) : { ok: false, card, message: 'That change could not be saved. Nothing was changed.' };
    }
    const done = { ...card, state: 'done', undo: { program: raw, after: A.fingerprint(storage.programSnapshot()) } };
    if (card.change.kind === 'lighter') done.light = { counts: setsByDay(program), back: addDays(today, 7) };
    return { ok: true, card: done, message: 'Done. It starts with your next workout.' };
  }
  async function undo(card, { storage }) {
    const raw = storage.programSnapshot();
    if (card.state !== 'done' || !card.undo) return { ok: false, card, message: 'There is nothing to undo.' };
    if (!raw || A.fingerprint(raw) !== card.undo.after) return { ok: false, card: { ...card, undo: null }, message: 'Your program changed since, so this can\'t be undone here. Change it on the Program page.' };
    try {
      await storage.saveProgramAndUnit(JSON.parse(card.undo.program), storage.readUnit(), raw);
    } catch { return { ok: false, card, message: 'That could not be undone. Try again.' }; }
    return { ok: true, card: { ...card, state: 'undone', undo: null, light: null }, message: 'Undone. Your program is as it was.' };
  }
  // The card that ends a lighter week, once its 7 days are over, or null. cards: every saved card.
  function restoreCard(cards, program, raw, ctx, today, made) {
    // Each program has its own: a lighter week on a program not in use waits until it is in use again (review 2 S3).
    const light = cards.find(card => card.state === 'done' && card.light && !card.light.offered && card.programId === (program?.id ?? null));
    if (!light || today < light.light.back) return null;
    const card = makeCard(program, raw, { kind: 'restore', counts: light.light.counts }, ctx, { ...made, from: 'app' });
    return { card, light: { ...light, light: { ...light.light, offered: true } } };
  }
  const lighterOn = (cards, programId) => cards.some(card => card.state === 'done' && card.light && !card.light.offered && card.programId === programId);

  const api = { build, makeCard, apply, undo, restoreCard, lighterOn };
  if (node) module.exports = api;
  else root.coachAiProgram = api;
})(typeof window === 'object' ? window : globalThis);
