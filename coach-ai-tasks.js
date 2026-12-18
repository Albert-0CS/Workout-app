// The AI coach's four tasks in the page (2026-12-17, step E): reads what is saved, builds each request (coach-ai-data.js),
// runs it (coach-ai-client.js), and keeps what came back. Used by the Coach page and Home's slot (coach-ai-home.js).
// It never opens the photo store: the food log is read through readHistoryLog (entries and targets) and, for steps only,
// allMeasurements. Nothing here writes to your training: change cards go through coach-ai-program.js after a Yes.
(() => {
  'use strict';
  const { coachAi: A, coachAiData: T, coachAiClient: client, coachAiProgram: cards, workoutStorage: storage, workoutEquipment: E, nutritionStorage: N, nutritionData: D, weeklySets: W } = window;
  const today = () => A.dayOf(new Date());
  const newId = () => crypto.randomUUID();
  let catalog = null;

  // Everything the builders may read, fresh each time.
  async function gather() {
    catalog ??= [...window.loadExerciseCatalog()];
    let food = null;
    let steps = [];
    try {
      const log = await N.readHistoryLog({ timeoutMs: 4000 });
      if (log.exists) {
        food = { entries: log.entries.map(({ day, kcal, protein }) => ({ day, kcal, protein })), targets: log.targets };
        steps = (await N.allMeasurements()).filter(entry => entry.site === D.stepsSite).map(({ day, value }) => ({ day, value }));
      }
    } catch { /* the coach goes on without the food log */ }
    return { today: today(), workouts: storage.readWorkouts(), program: storage.readProgram(), answers: storage.readAnswers(), coach: storage.readCoach(), unit: storage.readUnit(),
      bodyweight: storage.readBodyweight(), food, steps, catalog, closePick: A.savedPick };
  }
  const cardContext = () => ({ catalog, stepOf: (program, name) => E.startingStep(program, name) });

  // What the tasks made: { welcome: { mark, line }, picks: { exerciseId: { mark, pick } }, weeks: [{ monday, ... }], tries }.
  function readMade() {
    let saved = null;
    try { saved = JSON.parse(client.read('made')); } catch { /* nothing yet */ }
    return { welcome: saved?.welcome ?? null, picks: A.readPicks(client.read('made')), weeks: Array.isArray(saved?.weeks) ? saved.weeks.filter(week => typeof week?.monday === 'string') : [], tries: saved?.tries && typeof saved.tries === 'object' ? saved.tries : {} };
  }
  const saveMade = changes => client.write('made', { ...readMade(), ...changes });
  const ready = task => { const state = client.state(); return state.supported && state.on && state.hasKey && state.tasks[task] && !state.problem; };

  // ---------- the welcome ----------
  // { facts, line }: facts from the app (null when today is no training day), line the model's words when there are any.
  function savedWelcome(snap) {
    const facts = T.welcome(snap);
    const { welcome } = readMade();
    return { facts, line: facts && welcome?.mark === facts.mark && typeof welcome.line === 'string' ? welcome.line : null };
  }
  async function welcome(snap) {
    const have = savedWelcome(snap);
    if (!have.facts || have.line || !ready('welcome')) return have;
    const result = await client.run('welcome', () => {
      const again = savedWelcome(snap);
      return again.line ? null : { body: A.body('welcome', { data: have.facts.text }), read: reply => A.readAnswer('welcome', reply, have.facts) };
    });
    if (!result.ok) return savedWelcome(snap);
    try { saveMade({ welcome: { mark: have.facts.mark, line: result.value.line, at: new Date().toISOString() } }); } catch { /* shown this once */ }
    return { facts: have.facts, line: result.value.line };
  }

  // ---------- close calls ----------
  // A card whose answer was bad, refused or cut off is kept with no pick, so it is never asked again until it changes (review 2 S4).
  async function closeCalls(snap, { signal } = {}) {
    if (!ready('close') || !T.closeCalls(snap, readMade().picks)) return;
    let sent = null;
    const result = await client.run('close', () => {
      sent = T.closeCalls(snap, readMade().picks);
      return sent && { body: A.body('close', { data: sent.text, cards: sent.cards }), read: reply => A.readAnswer('close', reply, { cards: sent.cards }) };
    }, { signal });
    const answered = result.ok || ['bad-answer', 'refused', 'cut-off'].includes(result.why);
    if (!answered || !sent) return;
    const picks = { ...readMade().picks };
    for (const card of sent.cards) picks[card.exerciseId] = { mark: card.mark, pick: result.ok ? result.value.picks[card.letter] ?? null : null, at: new Date().toISOString() };
    try { saveMade({ picks }); } catch { /* the table's picks stand */ }
  }

  // ---------- cards ----------
  const readCards = () => client.readList('cards').filter(card => card && typeof card.id === 'string' && card.change);
  const saveCards = list => client.write('cards', list.slice(-20));
  function keepCard(card) { saveCards([...readCards().filter(other => other.id !== card.id), card]); return card; }
  // A suggestion made into a card the app stands behind, or null.
  function offer(change, from) {
    if (!change) return null;
    const program = storage.readProgram();
    if (change.kind === 'lighter' && cards.lighterOn(readCards(), program?.id ?? null)) return null;
    const card = cards.makeCard(program, storage.programSnapshot(), change, cardContext(), { id: newId(), at: new Date().toISOString(), from });
    try { return card && keepCard(card); } catch { return null; }
  }
  // One answer at a time for every card, in this tab and the others, and each reads the card again first, so two taps
  // in the same moment do one thing and the card shows what was done (review 2 M2, S2).
  const answering = new Set();
  const oneAtATime = (id, run) => {
    if (answering.has(id)) return Promise.resolve({ ok: false, busy: true, message: '' });
    answering.add(id);
    const go = () => Promise.resolve().then(run);
    const locked = navigator.locks ? navigator.locks.request('workout-optimizer:coach-ai-card', go) : go();
    return locked.finally(() => answering.delete(id));
  };
  // Writes the result's card only while the saved one is still as it was read.
  const keepIf = (before, after) => {
    const now = readCards().find(other => other.id === before.id);
    if (now && now.state === before.state) keepCard(after);
  };
  const answerCard = (id, yes) => oneAtATime(id, async () => {
    const card = readCards().find(other => other.id === id);
    if (!card) return { ok: false, message: 'That card is no longer here.' };
    if (card.state !== 'open') return { ok: false, message: 'This card was already answered.' };
    if (!yes) { keepCard({ ...card, state: 'declined' }); return { ok: true, message: 'Left as it was.' }; }
    const result = await cards.apply(card, { storage, ctx: cardContext(), today: today(), addDays: W.addDays });
    try { keepIf(card, result.card); } catch { /* the program is saved; only the undo is lost */ }
    return result;
  });
  const undoCard = id => oneAtATime(id, async () => {
    const card = readCards().find(other => other.id === id);
    if (!card) return { ok: false, message: 'That card is no longer here.' };
    if (card.state !== 'done' || !card.undo) return { ok: false, message: 'There is nothing to undo.' };
    const result = await cards.undo(card, { storage });
    try { keepIf(card, result.card); } catch { /* the program is put back; the card says done until the next look */ }
    return result;
  });
  // The app's own card at the end of a lighter week.
  function endLighterWeek() {
    const found = cards.restoreCard(readCards(), storage.readProgram(), storage.programSnapshot(), cardContext(), today(), { id: newId(), at: new Date().toISOString() });
    if (!found) return null;
    keepCard(found.light);
    return found.card && keepCard(found.card);
  }

  // ---------- the week ----------
  const weekOf = monday => readMade().weeks.find(week => week.monday === monday) ?? null;
  // Makes the overview of the last week that ended. byHand: from the button, past the two tries it makes by itself.
  async function overview(snap, { byHand = false, signal } = {}) {
    const monday = T.lastWeek(snap);
    if (!monday) return { ok: false, why: 'no-week' };
    const have = weekOf(monday);
    if (have) return { ok: true, value: have };
    if (!byHand && (!ready('overview') || (readMade().tries[monday] ?? 0) >= 2)) return { ok: false, why: 'not-now' };
    const facts = T.overview(snap, monday);
    if (!facts) return { ok: false, why: 'no-week' };
    const result = await client.run('overview', () => {
      if (weekOf(monday)) return null;
      saveMade({ tries: { [monday]: (readMade().tries[monday] ?? 0) + 1 } });
      return { body: A.body('overview', { data: facts.text }), read: reply => A.readAnswer('overview', reply, facts) };
    }, { tries: 2, signal });
    if (!result.ok) return weekOf(monday) ? { ok: true, value: weekOf(monday) } : result;
    const { change, removed, ...words } = result.value;
    const week = { monday, ...words, removed, facts: facts.week, at: new Date().toISOString(), seen: false, cardId: offer(change, 'overview')?.id ?? null };
    try { saveMade({ weeks: [...readMade().weeks.filter(other => other.monday !== monday), week].slice(-8) }); } catch { /* shown this once */ }
    return { ok: true, value: week };
  }
  const seeWeeks = () => { const { weeks } = readMade(); if (weeks.some(week => !week.seen)) try { saveMade({ weeks: weeks.map(week => ({ ...week, seen: true })) }); } catch { /* shown as new again */ } };

  // ---------- chat ----------
  const readChat = () => client.readList('chat').filter(entry => ['you', 'coach'].includes(entry?.from) && typeof entry.text === 'string');
  const saveChat = list => client.write('chat', list.slice(-40));
  const entry = (from, text, more = {}) => ({ id: newId(), from, text, at: new Date().toISOString(), ...more });
  // Sends one message. Gives { ok: true } once both sides are kept, or { ok: false, why }.
  async function ask(message, { signal } = {}) {
    const question = String(message).replace(/\s+/g, ' ').trim().slice(0, A.settings.messageMost);
    if (!question) return { ok: false, why: 'empty' };
    if (!client.readSettings().tasks.chat) return { ok: false, why: 'chat-off' };
    if (A.notAllowed(question)) return { ok: false, why: 'not-allowed' };
    const unsafe = A.unsafe(question);
    if (unsafe) {
      saveChat([...readChat(), entry('you', question, { local: true }), entry('coach', unsafe === 'health' ? A.healthAnswer : A.foodAnswer, { local: true })]);
      return { ok: true };
    }
    const snap = await gather();
    const facts = T.chat(snap, question);
    // Messages the app answered itself are never sent along later either.
    const result = await client.run('chat', () => ({ body: A.body('chat', { data: facts.text, history: readChat().filter(other => !other.local), question, extra: facts.swaps }),
      read: reply => A.readAnswer('chat', reply, facts) }), { tries: 3, signal });
    if (!result.ok) return result;
    const { reply, change, fixed, removed } = result.value;
    const card = offer(change, 'chat');
    saveChat([...readChat(), entry('you', question, fixed ? { local: true } : {}), entry('coach', reply, { ...(fixed ? { local: true } : {}), ...(removed ? { removed } : {}), ...(card ? { cardId: card.id } : change ? { refused: true } : {}) })]);
    return { ok: true };
  }

  // What would be sent now, for every task, word for word. Nothing is sent.
  async function preview() {
    const snap = await gather();
    const question = 'Why is my next target what it is?';
    const welcomeFacts = T.welcome(snap);
    const close = T.closeCalls(snap, {});
    const monday = T.lastWeek(snap);
    const week = monday ? T.overview(snap, monday) : null;
    return [
      { task: 'welcome', body: welcomeFacts && A.body('welcome', { data: welcomeFacts.text }), none: 'Today is not a training day, so nothing.' },
      { task: 'close', body: close && A.body('close', { data: close.text, cards: close.cards }), none: 'Your next workout has no close call, so nothing.' },
      { task: 'overview', body: week && A.body('overview', { data: week.text }), none: 'No workout in the last full week, so nothing.' },
      { task: 'chat', body: A.body('chat', { data: T.chat(snap, question).text, question }), none: '' },
    ];
  }

  // The order matters: close calls are settled first, so the welcome names the targets the logger will show.
  // signal: the page stops it when the owner sends a message, so a message never waits behind it (review 1 S6).
  async function background(snap, { signal } = {}) {
    await closeCalls(snap, { signal });
    if (signal?.aborted) return { ok: false, why: 'stopped' };
    return overview(snap, { signal });
  }

  window.coachAiTasks = { gather, ready, savedWelcome, welcome, closeCalls, overview, seeWeeks, readMade, readCards, answerCard, undoCard, endLighterWeek, readChat, clearChat: () => saveChat([]), ask, preview, background, today };
})();
