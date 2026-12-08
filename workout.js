(() => {
  const { workoutStorage, workoutProgram: P, workoutProgression: G, workoutEquipment: E, workoutCoach: C,
    restTimer: R, exerciseNotes: N, exerciseSearch: S, loggerOrder: O } = window;
  const $ = selector => document.querySelector(selector);
  const picker = $('#exercise-picker');
  const search = $('#exercise-search');
  const weightInput = $('#set-weight');
  const repsInput = $('#set-reps');
  const unitSelect = $('#set-unit');
  const setInputs = [weightInput, repsInput, unitSelect];
  const form = $('#set-form');
  const heading = $('#workout-title');
  const setup = $('#workout-setup');
  const nameInput = $('#workout-name');
  const params = new URLSearchParams(location.search);
  const names = new Map();
  const dateFormat = new Intl.DateTimeFormat('en-US', { dateStyle: 'full' });
  const timeFormat = new Intl.DateTimeFormat('en-US', { timeStyle: 'short' });
  const dayTimeFormat = new Intl.DateTimeFormat('en-US', { weekday: 'short', month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' });
  const shortDate = new Intl.DateTimeFormat('en-US', { month: 'short', day: 'numeric' });
  const KG_TO_LB = 2.20462;
  // A stopwatch past this point is a forgotten draft, not a workout in progress.
  const MAX_CLOCK_MS = 12 * 60 * 60 * 1000;
  const fromDisk = location.protocol === 'file:';
  const catalogError = fromDisk
    ? 'Open Workout Optimizer through the local server (run node tools/serve.cjs, then visit http://127.0.0.1:8000/). Browsers block the exercise library when the page is opened as a file.'
    : 'The exercise library could not load. Reload the page to add exercises.';
  const staleError = 'This workout changed in another tab. Reload to get the latest saved workout.';
  const notOpen = 'That workout isn’t open right now. Start it from Home, or log a custom workout here.';
  // Focus values saved before the picker used library muscle groups.
  const focusLabels = new Map([
    ['full-body', 'Full Body'], ['upper-body', 'Upper Body'], ['lower-body', 'Lower Body'],
    ['legs', 'Legs'], ['arms', 'Arms'], ['core', 'Core'],
  ]);
  let catalog = [];
  let workouts = [];
  let draft;
  let draftSnapshot;
  let entrySnapshot;
  let entrySaved = true;
  let unit = 'lb';
  let editing = null;
  let saving = false;
  let weightSource;
  let initialSetValues = [];
  let announcement;
  let clockTimer;
  let lastSubmit = -Infinity;
  let lastTickClick = null;
  let tapGuard = { until: -Infinity, x: 0, y: 0 };
  let lightDismissTimer;
  let pickerOpener = null;
  let pickerCountTimer;      // the picker's spoken count waits for a pause in typing   // the button that opened the picker, for focus when it closes without a choice
  let leaving = false;
  // The exercise just closed with Finish exercise, named when no exercise is open (not saved).
  let finishedId = null;
  // Logger redesign (2026-12-08). None of these are saved.
  // The open exercise has one more row than planned, after "+ Add set" (its id), until that set is logged.
  let extraRowFor = null;
  // The set just logged, { exerciseId, index }, and the exercise just finished: drawn once with their animation.
  let justLogged = null;
  let justFinished = null;
  // "Bench Press done. Next: Overhead Press": shown at the next draw after Finish exercise, then dropped.
  let finishBanner = null;
  // The pop-up shown: { id, kind: 'menu' | 'details', edit: null | set index | 'new' }, or null.
  let sheetView = null;
  let sheetOpener = null;
  // An empty workout opened with no exercise is held here, not saved, until its first exercise is added (2026-12-08),
  // so a look at the logger never leaves a workout in progress behind it (Home, today's program day).
  let draftUnsaved = false;
  // The reps-left choice for the set being typed, 0 to 4, or null for no choice.
  let rirChoice = null;
  // The set just logged with no reps-left choice, as { exerciseId, index }: the form asks for it once.
  let askEffort = null;
  // Finish workout was held back once so a waiting question could be seen.
  let finishAsked = false;
  // The saved program as it was when the page opened, for an exercise's own weight jump. null without one.
  let program = null;
  // A swap being made: { fromId, toId }. toId is null while the picker is open, and set once an exercise is picked.
  let swap = null;
  // The set just logged with 3 or more reps left, as { exerciseId, index }: the form shows the reminder for it.
  let nudge = null;
  // The reps-left choice and warm-up tick the form opened with, so a change to either counts as typed.
  let initialExtras = { rir: null, warmup: false };
  // The form opened on a target's numbers, and ticking Warm-up set took them out again.
  let targetFilled = false;
  let clearedForWarmup = false;
  let clearedSource = null;
  // After "No, a typo": { exerciseId, workoutId }, so the card can offer to fix that workout.
  let fixOffer = null;
  // The rest timer and the note on the open exercise (added 2026-12-02). The timer is held at the top of the screen.
  // The note box waits in #editor-parts and is moved onto the open card, like the set form.
  const restBox = $('#rest-timer');
  const noteBox = $('#exercise-note');
  const noteInput = $('#exercise-note-input');
  // { timer, lengths } as saved on this device (logger-extras.js). Read when the logger opens.
  let rest = { timer: null, lengths: R ? R.readLengths(null) : null };
  let restTicker;
  // The rest was still running when last drawn, so the next draw that finds it over is the moment it ended.
  let restRunning = false;
  // The exercise whose note box was opened with "+ Add a note", so it stays open while empty.
  let noteOpenFor = null;

  function element(tag, properties, ...children) {
    const node = Object.assign(document.createElement(tag), properties);
    node.append(...children);
    return node;
  }
  const sheet = $('#exercise-sheet');
  // The warm-up toggle is a button ("W" in the table) with aria-pressed.
  const warmupButton = $('#set-warmup');
  const warmupOn = () => warmupButton.getAttribute('aria-pressed') === 'true';
  const setWarmup = on => warmupButton.setAttribute('aria-pressed', String(Boolean(on)));
  // An exercise's box, found by its id (never by its place on screen, which changes as exercises are done).
  const boxFor = id => [...document.querySelectorAll('#exercise-stack [data-exercise-id]')].find(box => box.dataset.exerciseId === id) ?? null;
  const findItem = id => draft?.exercises.find(exercise => exercise.exerciseId === id) ?? null;

  const titleCase = id => id.split('-').map(word => word.charAt(0).toUpperCase() + word.slice(1)).join(' ');
  const exerciseName = id => names.get(id)?.name || titleCase(id);
  const focusLabel = id => focusLabels.get(id) ?? titleCase(id);
  // Link to a profile only when it is known to exist (or the catalog is unavailable to check).
  const hasProfile = id => names.has(id) || !catalog.length;
  const plural = (count, label) => count + ' ' + label + (count === 1 ? '' : 's');
  // No-break spaces keep "135 lb" and "× 8" together, so the only possible wrap is between them.
  const setLabel = set => set.weight + ' ' + set.unit + ' × ' + set.reps;
  const totals = workout => [
    plural(workout.exercises.length, 'exercise'),
    plural(workout.exercises.reduce((total, exercise) => total + exercise.sets.length, 0), 'set'),
  ].join(' · ');

  function localDate() {
    const now = new Date();
    return [now.getFullYear(), String(now.getMonth() + 1).padStart(2, '0'), String(now.getDate()).padStart(2, '0')].join('-');
  }

  function formatElapsed(ms) {
    const seconds = Math.max(0, Math.floor(ms / 1000));
    const h = Math.floor(seconds / 3600);
    const m = Math.floor(seconds / 60) % 60;
    const s = String(seconds % 60).padStart(2, '0');
    return h ? h + ':' + String(m).padStart(2, '0') + ':' + s : m + ':' + s;
  }

  const newId = () => globalThis.crypto?.randomUUID?.() || Date.now().toString(36) + '-' + Math.random().toString(36).slice(2);
  const isWorking = set => set.warmup !== true;
  const setNote = set => isWorking(set) && Number.isInteger(set.rir) ? (set.rir === 4 ? '4+' : set.rir) + ' left' : '';
  // Sets are numbered without the warm-ups, so "set 1" is the first one that counts.
  const workingBefore = (sets, index) => sets.slice(0, index).filter(isWorking).length;
  const setName = (sets, index) => isWorking(sets[index]) ? 'Set ' + (workingBefore(sets, index) + 1) : 'Warm-up';
  const rangeText = range => range[0] + '–' + range[1] + ' reps';

  // ---------- the program ----------
  // What the rules say about one planned exercise, worked out when the workout starts and held until it ends.
  // plan is program.js's: { repRange, sets, step, usualEffort }. typo and warmups are questions still to answer.
  // date: the day the workout was started, because a break is counted up to that day.
  // known: the answers to go by, when they are being saved in the same step. Otherwise the saved ones are read.
  // ---------- the coach (built 2026-11-28) ----------
  // Off unless it was turned on in program setup or on the Program page (moved there from Home on 2026-12-03).
  // It reads workouts only as this page has them from workoutStorage.
  // Each card it builds is logged once the workout holding it is saved (coachPending), with what you then did.
  let coachPending = [];
  const coachTarget = ({ weight, unit: targetUnit, reps }) => ({ weight, unit: targetUnit, reps });
  // Gives true when the coach decided this exercise, even with nothing to change: its table then owns the stall
  // question too, so the rules' own stall check isn't asked on top of it.
  function coachFields(fields, exerciseId, plan, date, answers, history = workouts) {
    if (!C) return false;
    const coach = workoutStorage.readCoach();
    if (!coach.on) return false;
    const advice = C.advise({ workouts: history, exerciseId, plan, today: date, answers: { setAside: answers.setAside, confirmed: answers.confirmed,
      oldWarmups: answers.oldWarmups[exerciseId], stallReset: answers.stallReset[exerciseId], declined: coach.declined[exerciseId] } });
    if (!advice.card && !advice.changed && !advice.question) return true;
    const logId = newId();
    const question = advice.question ? { kind: advice.question.kind, why: advice.question.why ?? null, lastId: advice.question.lastId,
      ...(advice.question.range ? { range: advice.question.range } : {}),
      ...(advice.question.backoff ? { backoff: advice.question.backoff.map(coachTarget) } : {}), flat: advice.facts?.flat ?? 0 } : null;
    fields.coach = { logId, row: advice.row, plan: advice.plan, changed: advice.changed, reason: advice.reason,
      ruleTargets: advice.ruleTargets.map(coachTarget), coachTargets: advice.targets.map(coachTarget), question };
    if (advice.changed) {
      fields.targets = fields.coach.coachTargets;
      fields.targetSource = 'coach';
    }
    coachPending.push({ id: logId, at: new Date().toISOString(), version: advice.version, exerciseId, row: advice.row,
      card: advice.card ? { kind: advice.card.kind, pick: advice.card.pick, close: advice.card.close, plans: advice.card.plans } : null,
      shown: { plan: advice.plan, changed: advice.changed, targets: fields.coach.coachTargets, ruleTargets: fields.coach.ruleTargets,
        reason: advice.reason, question: question?.kind ?? null },
      actions: [] });
    return true;
  }
  // The coach's question, put where the logger asks its own. A back-off or a swap goes in the stall question,
  // unless the rules already ask it. A wider range is its own question.
  function coachQuestion(fields) {
    const asked = fields.coach?.question;
    if (!asked) return;
    if (asked.kind === 'raise-range') fields.range = { range: asked.range, why: asked.why, lastId: asked.lastId };
    else if (!fields.stall) fields.stall = { flat: asked.flat, lastId: asked.lastId, backoff: asked.backoff ?? null, why: asked.kind === 'swap' ? asked.why : 'flat' };
  }
  // Adds what you did to the log records of these exercises. Quiet: it never stops anything, even on a log it can't read.
  function coachDid(items, action) {
    try {
      const log = workoutStorage.readCoachLog();
      const changes = {};
      for (const item of items) {
        if (!item?.coach?.logId) continue;
        const before = log.find(entry => entry.id === item.coach.logId)?.actions;
        changes[item.coach.logId] = { actions: [...(Array.isArray(before) ? before : []), { at: new Date().toISOString(), ...action(item) }] };
      }
      if (Object.keys(changes).length) workoutStorage.logCoach([], changes);
    } catch { /* the log is optional */ }
  }

  // An exercise worked out again (after an answer) keeps your "Use the rule's target instead": when the coach still
  // changes its target, the rule's is used.
  // It stays the rule's even while the coach happens to agree, so a later answer can't bring the coach's back.
  const keepChoice = (old, fresh) => old.targetSource === 'rule-chosen'
    ? { ...old, ...fresh, targets: fresh.coach?.changed ? fresh.coach.ruleTargets : fresh.targets, targetSource: 'rule-chosen' } : { ...old, ...fresh };
  // The workouts as they would read had this exercise always had range `to` where it had `from`: after a wider range
  // (answerRange), the rules carry on from the reps you've reached instead of starting the new range at the bottom.
  const widenHistory = (exerciseId, from, to) => workouts.map(workout => ({ ...workout, exercises: workout.exercises.map(entry =>
    entry.exerciseId === exerciseId && Array.isArray(entry.repRange) && JSON.stringify(entry.repRange) === JSON.stringify(from)
      ? { ...entry, repRange: [...to] } : entry) }));
  // An exercise not yet started, worked out again after an answer. A range raised in this workout is kept in mind.
  const replan = (exercise, answers) => keepChoice(exercise, planFields(exercise.exerciseId, exercise.plan, draft.date, answers,
    exercise.rangeRaised ? widenHistory(exercise.exerciseId, exercise.rangeRaised.from, exercise.rangeRaised.to) : workouts));

  // targetSource says where the targets came from, and is saved with the workout: 'rules', 'coach', 'rule-chosen'
  // (the coach's were changed back with "Use the rule's target instead") or 'back-off' (you chose one).
  // history: the workouts to go by. Only a wider range (answerRange) gives other than the stored ones.
  function planFields(exerciseId, plan, date = localDate(), known = null, history = workouts) {
    const fields = { plannedSets: plan.sets, repRange: plan.repRange, plan, targets: [], targetNote: '', typo: null, warmups: null, stall: null,
      targetSource: 'rules', coach: null, range: null };
    try {
      const answers = known ?? workoutStorage.readAnswers();
      const result = G.nextTargets({ workouts: history, exerciseId, plan, today: date,
        setAside: answers.setAside, confirmed: answers.confirmed, oldWarmups: answers.oldWarmups[exerciseId] });
      fields.targets = result.targets.map(({ weight, unit: targetUnit, reps }) => ({ weight, unit: targetUnit, reps }));
      // The coach, when it is on. It takes the break check and your answers as the rules give them, and changes a
      // target only where its table says so. A changed target says why. An unchanged one has no coach line.
      // If the coach fails, the rules' targets stand.
      let coached = false;
      if (!result.break) {
        try {
          coached = coachFields(fields, exerciseId, plan, date, answers, history);
        } catch {
          coached = false;
          Object.assign(fields, { targets: result.targets.map(coachTarget), targetSource: 'rules', coach: null });
        }
      }
      fields.typo = result.typo;
      if (result.break) {
        fields.targetNote = 'Back after ' + result.break.days + ' days. ' + ({ repeat: 'Repeat last time. No need to beat it today.',
          lighter: 'About 10% lighter, same reps.', restart: 'Pick your weight again.' })[result.break.outcome];
      } else if (result.kind === 'first') fields.targetNote = 'First time in your program. Pick a weight you can lift for ' + rangeText(plan.repRange) + '.';
      // A target the coach changed says why on its card (coachBlock), so it has no note here.
      else if (result.lowered && !fields.coach?.changed) fields.targetNote = 'One step lighter, as you asked last time.';
      if (answers.oldWarmups[exerciseId] === undefined) fields.warmups = G.warmupGuess({ workouts: history, exerciseId, plan });
      // Three flat sessions in a row are a stall (decided 2026-11-26). Coming back from a break is its own case.
      // With the coach on, its table decides the stall question instead (coachQuestion).
      if (!result.break && result.last && !coached) {
        const count = G.stall({ workouts: history, exerciseId, plan, setAside: answers.setAside, confirmed: answers.confirmed,
          oldWarmups: answers.oldWarmups[exerciseId], resetAfter: answers.stallReset[exerciseId] });
        if (count.stalled) {
          fields.stall = { flat: count.flat, lastId: result.last.workoutId,
            backoff: count.backoff ? count.backoff.map(({ weight, unit: targetUnit, reps }) => ({ weight, unit: targetUnit, reps })) : null };
        }
      }
      coachQuestion(fields);
    } catch { /* No target is better than a wrong one. The exercise can still be logged. */ }
    return fields;
  }

  // Starts the program day Home asked for. Only the workout that is open can be started: not a future one,
  // and not one behind a missed workout. program.js decides which that is.
  // Everything is read again here, because another tab may have done this workout while the library was loading.
  // turn: on your own schedule, the turn Home showed. A link drawn before that turn was done or skipped is refused.
  async function startProgramDay(dayId, slotDate, programId, turn) {
    // The workout to start, or null when it isn't the one that is open.
    const build = () => {
      workouts = workoutStorage.readWorkouts().sort((a, b) => a.date.localeCompare(b.date));
      const stored = workoutStorage.readDraft(workouts);
      if (stored.workout || stored.snapshot !== draftSnapshot) return null;
      program = workoutStorage.readProgram();
      if ((program?.id ?? '') !== (programId ?? '')) return null;
      const agenda = P.agenda({ program, workouts, date: localDate() });
      const open = agenda.kind === 'program' ? agenda.open : null;
      if (!open || open.dayId !== dayId || (open.date ?? null) !== (slotDate || null)) return null;
      if (agenda.schedule === 'flexible' && String(agenda.turn) !== turn) return null;
      const planned = P.plans(program, dayId);
      const programDay = program.days.find(day => day.id === dayId);
      return {
        id: newId(), date: localDate(), name: programDay.name,
        // A full body day names every muscle, which is no focus at all.
        focusTags: programDay.muscles.length <= 8 ? [...programDay.muscles] : [],
        startedAt: new Date().toISOString(),
        programId: program.id ?? null, programName: program.name, programDayId: dayId, programDate: open.date ?? null,
        exercises: planned.map(({ exerciseId, plan }) => ({ exerciseId, sets: [], ...planFields(exerciseId, plan) })),
        active: planned[0]?.exerciseId ?? null,
      };
    };
    try {
      if (!build()) return false;
    } catch {
      return false;
    }
    // It is built again as it is saved: the save may have had to wait, and the workout may have been skipped or
    // started somewhere else in that time.
    return saveWith(() => {
      const workout = build();
      if (!workout) throw refusal(notOpen);
      return { draft: workout };
    }, notOpen);
  }

  // The question waiting on one exercise, or null. The typo and warm-up questions come before its first set,
  // because the answer can change its targets. "Lower the weight next time?" comes once its sets are in.
  function questionFor(item) {
    if (!item.plan) return null;
    // A warm-up doesn't close these two: they wait until the first set that counts.
    if (!item.sets.some(isWorking)) {
      if (item.typo) {
        const { weight, unit: typed, before } = item.typo;
        return { kind: 'typo', text: 'Last time says ' + weight + ' ' + typed + '. Before that, ' + before.weight + ' ' + before.unit + '. Is ' + weight + ' right?',
          yes: 'Yes, it\'s right', no: 'No, a typo' };
      }
      if (item.warmups?.sets?.length) {
        return { kind: 'warmups', text: 'An earlier workout starts with ' + item.warmups.sets.map(setLabel).join(', ') + '. Were these warm-ups?',
          yes: 'Yes, warm-ups', no: 'No, they count' };
      }
      if (item.stall) {
        const { flat, backoff, why } = item.stall;
        const weights = backoff ? [...new Set(backoff.map(target => target.weight + ' ' + target.unit))].join(' and ') : '';
        // why is the coach's, when it asked: under the range twice with nothing lighter, or stuck again soon after a back-off.
        const text = why === 'under' && C ? C.lines.swapUnder(exerciseName(item.exerciseId))
          : why === 'again' && C ? C.lines.swapAgain(exerciseName(item.exerciseId))
          : 'No rep gained on ' + exerciseName(item.exerciseId) + ' for ' + flat + ' sessions in a row. ' +
            (backoff ? 'Go a little lighter, swap it, or carry on?' : 'Swap it, or carry on?');
        return { kind: 'stall', text,
          choices: [...(backoff ? [{ label: 'Back off to ' + weights, value: 'backoff' }] : []), { label: 'Swap exercise', value: 'swap' }, { label: 'Not now', value: 'no' }] };
      }
      // The coach's wider range: asked before the first set, because the answer changes the targets.
      if (item.range && C && draft.programDayId) {
        const name = exerciseName(item.exerciseId);
        const line = { 'big-step': C.lines.raiseRangeBigStep, bodyweight: C.lines.raiseRangeBodyweight }[item.range.why] ?? C.lines.raiseRange;
        return { kind: 'range', text: line(name, item.range.range),
          yes: 'Yes, raise it to ' + item.range.range[1], no: 'Not now' };
      }
      return null;
    }
    const working = item.sets.filter(isWorking);
    const ready = item.exerciseId !== draft.active || working.length >= item.plannedSets || finishAsked;
    if (!ready || typeof item.lowerNext === 'boolean') return null;
    let asks = false;
    try { asks = G.asksToLower({ sets: working, plan: item.plan }); } catch { /* no question */ }
    return asks ? { kind: 'lower', text: 'You ended under ' + item.repRange[0] + ' reps. Lower the weight next time?', yes: 'Yes, lower it', no: 'No, keep it' } : null;
  }

  async function answerQuestion(item, question, yes, event) {
    // A swap is its own path: the suggestion is only answered once the swap is made.
    if (question.kind === 'stall' && yes === 'swap') {
      return startSwap(item.exerciseId, event, true);
    }
    if (saving || !confirmDiscardSet()) return;
    const withChange = change => ({ ...draft, exercises: draft.exercises.map(exercise => exercise.exerciseId === item.exerciseId ? { ...exercise, ...change } : exercise) });
    if (question.kind === 'range') return answerRange(item, yes, withChange);
    // The answer and the workout are saved together or not at all, so an answer from a tab that has fallen behind
    // is refused whole: the workout it was about may have moved on.
    const saved = question.kind === 'lower' ? await save(withChange({ lowerNext: yes })) : await saveWith(() => {
      const answers = workoutStorage.readAnswers();
      if (question.kind === 'typo') {
        // One answer per workout: a new one replaces the old one.
        const id = item.typo.workoutId;
        // The workout may have been edited or deleted in another tab since the question was asked. The answer is
        // only saved while the weight it is about is still there (checked under the lock, as this runs in commit).
        const { weight, unit: typed } = item.typo;
        const still = workoutStorage.readWorkouts().some(workout => workout.id === id && workout.exercises.some(entry =>
          entry.exerciseId === item.exerciseId && entry.sets.some(set => set.weight === weight && set.unit === typed)));
        if (!still) throw Object.assign(new Error('typo-gone'), { shown: 'That workout was changed in another tab, so this question is out of date. Your answer wasn\'t saved. Reload the page to see the latest.' });
        answers.confirmed = answers.confirmed.filter(other => other !== id);
        answers.setAside = answers.setAside.filter(other => other !== id);
        (yes ? answers.confirmed : answers.setAside).push(id);
      } else if (question.kind === 'stall') answers.stallReset[item.exerciseId] = item.stall.lastId;   // Accepted or not, the count starts again.
      else answers.oldWarmups[item.exerciseId] = yes;
      // The typo answer is about a whole workout, so every exercise not yet started is worked out again with it:
      // two cards can ask about the same workout, and the last answer has to hold on both.
      if (question.kind === 'typo') {
        const again = exercise => exercise.plan && !exercise.sets.some(isWorking) && !exercise.backedOff;
        return { draft: { ...draft, exercises: draft.exercises.map(exercise => again(exercise)
          ? replan(exercise, answers) : exercise) }, answers };
      }
      // A back-off holds for this workout: same reps, about 10% lighter. The next target then builds on what you log.
      const change = question.kind !== 'stall' ? replan(item, answers)
        : { stall: null, ...(yes === 'backoff' ? { backedOff: true, targets: item.stall.backoff, targetSource: 'back-off', targetNote: 'About 10% lighter, as you chose. Same reps.' } : {}) };
      return { draft: withChange(change), answers };
    }, 'Your answer could not be saved. Try again.');
    if (!saved) return;
    // A coach's swap you said Not now to rests for four sessions. The log keeps every answer to a coach question.
    if (question.kind === 'stall' && yes === 'no' && item.stall?.why && item.stall.why !== 'flat') workoutStorage.declineCoach(item.exerciseId, 'swap', item.stall.lastId);
    if (question.kind === 'stall') coachDid([item], () => ({ question: 'stall', answer: String(yes) }));
    // "No, a typo": the workout can be fixed now, so its numbers count again once they are right.
    fixOffer = question.kind === 'typo' && yes === false ? { exerciseId: item.exerciseId, workoutId: item.typo.workoutId } : null;
    render();
    announce(fixOffer ? 'Answer saved. That workout won\'t be built on. You can fix it now.' : 'Answer saved.');
    focusCard(item.exerciseId);
  }

  // The coach's "Raise the top of the range?". Yes widens the range in your program, as the program page would, and
  // this exercise's targets are worked out again on it. Not now rests the question for four sessions.
  async function answerRange(item, yes, withChange) {
    const { range, lastId } = item.range;
    const saved = yes ? await saveWith(() => {
      const stale = refusal('Your program changed in another tab, so the range wasn\'t changed. Reload the page to see the latest.');
      const saved = workoutStorage.readProgram();
      // Only the range this question was about is widened: not one changed since, in another tab.
      if (!saved || (saved.id ?? null) !== (draft.programId ?? null) ||
        JSON.stringify(saved.exercises?.[item.exerciseId]?.repRange) !== JSON.stringify(item.plan.repRange)) throw stale;
      const changed = P.setExercise(saved, item.exerciseId, { repRange: range });
      if (changed === saved || P.check(changed).some(problem => problem.code !== 'day-empty')) throw refusal('This range can\'t be used in your program, so it wasn\'t changed.');
      // The rules carry on from the reps you've reached (Coach Table, Suggestions). rangeRaised keeps that in mind
      // when this exercise is worked out again later in the workout.
      const rangeRaised = { from: [...item.plan.repRange], to: [...range] };
      const raised = { ...item, plan: { ...item.plan, repRange: [...range] }, rangeRaised };
      return { draft: withChange({ ...replan(raised, workoutStorage.readAnswers()), range: null }), program: changed };
    }, 'The range could not be changed. Try again.') : await save(withChange({ range: null }));
    if (!saved) return;
    if (yes) program = workoutStorage.readProgram();
    else workoutStorage.declineCoach(item.exerciseId, 'raise-range', lastId);
    coachDid([item], () => ({ question: 'raise-range', answer: String(yes) }));
    render();
    announce(yes ? 'Range raised to ' + rangeText(range) + '.' : 'Answer saved.');
    focusCard(item.exerciseId);
  }

  // "Use the rule's target instead", and back: the coach's targets and the rule's, for an exercise not yet started.
  async function chooseTargets(item, useRule) {
    if (saving || !item.coach || item.sets.some(isWorking) || !confirmDiscardSet()) return;
    const change = { targets: useRule ? item.coach.ruleTargets : item.coach.coachTargets, targetSource: useRule ? 'rule-chosen' : 'coach' };
    const saved = await save({ ...draft, exercises: draft.exercises.map(exercise => exercise.exerciseId === item.exerciseId ? { ...exercise, ...change } : exercise) });
    if (!saved) return;
    coachDid([item], () => ({ chose: useRule ? 'rule' : 'coach' }));
    render();
    if (sheet.open) drawSheet();
    announce(useRule ? 'Using the rule\'s target.' : 'Using the coach\'s target.');
    (sheet.open ? sheet : boxFor(item.exerciseId))?.querySelector('.coach-choice')?.focus();
  }

  // The coach's line on a card whose target it changed, until a working set is logged.
  function coachBlock(item) {
    const coachOwn = item.targetSource === 'coach';
    const button = element('button', { className: 'button coach-choice', type: 'button' }, coachOwn ? C.lines.useRule(item.coach.ruleTargets) : 'Use the coach\'s target');
    button.addEventListener('click', () => chooseTargets(item, coachOwn));
    // The button is described by the coach's sentence, so it explains itself when focus reaches it.
    const textId = 'coach-' + item.exerciseId;
    button.setAttribute('aria-describedby', textId);
    const block = element('div', { className: 'exercise-question exercise-coach' },
      element('p', { id: textId }, coachOwn ? 'Coach: ' + item.coach.reason : 'Using the rule\'s target. The coach suggested ' +
        item.coach.coachTargets.map(setLabel).join(' · ') + '.'), button);
    block.setAttribute('role', 'group');
    block.setAttribute('aria-label', 'The coach\'s target for ' + exerciseName(item.exerciseId));
    return block;
  }

  // Shown on the card after "No, a typo", until a working set is logged on it.
  function fixBlock(offer) {
    const link = element('a', { href: 'workout.html?summary=' + encodeURIComponent(offer.workoutId) + '&edit=1' }, 'Fix it now');
    // Named by its own words (so voice control can say them), described by the sentence before it.
    link.setAttribute('aria-describedby', 'fix-text');
    const block = element('div', { className: 'exercise-question exercise-fix' },
      element('p', { id: 'fix-text' }, 'Marked as a typo, so that workout isn\'t built on. Fix the weight and it counts again. Your workout here stays open. '), link);
    block.setAttribute('role', 'group');
    block.setAttribute('aria-label', 'Fix a mistyped workout');
    return block;
  }

  // Where focus goes once a card has been drawn again: the next question on it, the set form when it is the open
  // card, or the closed card's own button.
  function focusCard(exerciseId) {
    const card = boxFor(exerciseId);
    const next = card?.querySelector('.exercise-question button, .exercise-fix a');
    if (next) {
      next.focus({ preventScroll: true });
      next.closest('.exercise-question').scrollIntoView({ block: 'nearest' });
    } else if (draft.active === exerciseId) focusForm();
    else card?.querySelector('.ex-open')?.focus();
  }

  function questionBlock(item, question) {
    const choices = question.choices ?? [{ label: question.yes, value: true }, { label: question.no, value: false }];
    // Each answer is described by the question, so a screen reader that lands on an answer hears what it answers.
    const textId = 'question-' + item.exerciseId;
    const button = ({ label, value }) => {
      const choice = element('button', { className: 'button', type: 'button' }, label);
      choice.setAttribute('aria-describedby', textId);
      choice.addEventListener('click', event => answerQuestion(item, question, value, event));
      return choice;
    };
    const block = element('div', { className: 'exercise-question' }, element('p', { id: textId }, question.text),
      element('div', { className: 'question-actions' }, ...choices.map(button)));
    block.setAttribute('role', 'group');
    block.setAttribute('aria-label', 'A question about ' + exerciseName(item.exerciseId));
    return block;
  }

  // ---------- swapping an exercise (decided 2026-11-26) ----------
  // A planned exercise can be swapped for another at any time before its planned sets are done: for this workout
  // only, or in the whole split. Sets already logged stay on the exercise they were done with, and the new one
  // takes the sets still to do.
  const workingCount = item => item.sets.filter(isWorking).length;
  const swappable = item => Boolean(draft.programDayId && item?.plan && workingCount(item) < item.plannedSets);
  const stepKnown = id => program?.exercises?.[id]?.step !== undefined;
  // A weight jump the rules can work with: above 0.1, in thousandths at most. Asked of the rules themselves.
  const stepWorks = step => {
    try {
      G.nextTargets({ workouts: [], exerciseId: 'any', plan: { repRange: [8, 12], sets: 1, step }, today: localDate() });
      return true;
    } catch {
      return false;
    }
  };

  // fromStall: the swap answers a stall suggestion, which offers exercises for the same main muscle.
  function startSwap(fromId, event, fromStall = false) {
    if (saving || !catalog.length || !confirmDiscardSet()) return;
    // The coach's log notes a swap picker opened from its question. Whether a swap was made shows in what you did.
    if (fromStall) coachDid([draft.exercises.find(exercise => exercise.exerciseId === fromId)], () => ({ question: 'stall', answer: 'swap-opened' }));
    swap = { fromId, toId: null, stall: fromStall };
    openPicker(event);
  }

  // The choice shown on the card once the other exercise is picked.
  function swapBlock(item) {
    const toName = exerciseName(swap.toId);
    const block = element('div', { className: 'exercise-question exercise-swap' }, element('p', {}, 'Swap ' + exerciseName(item.exerciseId) + ' for ' + toName + '?' +
      (item.sets.length ? ' Your ' + plural(item.sets.length, 'logged set') + ' ' + (item.sets.length === 1 ? 'stays' : 'stay') + ' on ' + exerciseName(item.exerciseId) + '.' : '') +
      (item.splitExercise ? ' In your whole split, it would take the place of ' + exerciseName(item.splitExercise) + '.' : '')));
    block.setAttribute('role', 'group');
    block.setAttribute('aria-label', 'Swap ' + exerciseName(item.exerciseId));
    // A machine or cable the program hasn't met is asked about once: only you know how much its weight goes up by.
    const start = E.startingStep(program ?? { unit, steps: {} }, toName);
    if (start.guessed && !stepKnown(swap.toId)) {
      const input = element('input', { id: 'swap-jump', type: 'number', inputMode: 'decimal', min: '0', step: 'any', value: String(start.step.value) });
      input.dataset.unit = start.step.unit;
      input.addEventListener('input', () => input.setCustomValidity(''));
      block.append(element('label', { className: 'swap-jump' },
        E.of(toName) === 'plate' ? 'How much do you add to it each time? Count both sides.' : 'How much does the weight go up by on it?', input, start.step.unit));
    }
    const button = (label, run, quiet) => {
      const choice = element('button', { className: quiet ? 'button button-quiet' : 'button', type: 'button' }, label);
      choice.addEventListener('click', run);
      return choice;
    };
    // Cancel puts the card back by hand, with no redraw, so a set being typed in the form below stays as it is.
    const cancel = () => {
      swap = null;
      const question = questionFor(item);
      const back = question && question.kind !== 'lower' ? questionBlock(item, question) : null;
      if (back) block.replaceWith(back); else block.remove();
      announce('Swap cancelled.');
      (back?.querySelector('button') ?? $('#now-title') ?? heading).focus({ preventScroll: true });
    };
    block.append(element('div', { className: 'question-actions' }, button('Just this workout', () => completeSwap(false)),
      button('My whole split', () => completeSwap(true)), button('Cancel', cancel, true)));
    return block;
  }

  // whole: true changes the program on every day that has the exercise. false leaves the program alone.
  // The workout, the program and the stall answer are saved together or not at all.
  async function completeSwap(whole) {
    if (saving || !swap?.toId) return;
    const { fromId, toId } = swap;
    const item = draft.exercises.find(exercise => exercise.exerciseId === fromId);
    if (!swappable(item) || draft.exercises.some(exercise => exercise.exerciseId === toId)) {
      // Taken away by hand, with no redraw, so a set being typed stays.
      swap = null;
      $('.exercise-swap')?.remove();
      return;
    }
    // A typed weight jump is judged before anything is saved, by the rule the targets use.
    const typed = $('#swap-jump');
    const typedStep = typed ? { value: Number(typed.value), unit: typed.dataset.unit } : null;
    if (typedStep && !stepWorks(typedStep)) {
      typed.setCustomValidity('Enter a weight jump above 0.1, with no more than three decimals.');
      typed.reportValidity();
      return;
    }
    // The swap draws the card again, so a set typed but not logged is asked about first.
    if (!confirmDiscardSet()) return;
    const done = workingCount(item);
    let changed;
    const saved = await saveWith(() => {
      const latest = workoutStorage.readProgram();
      const sameProgram = Boolean(latest) && (latest.id ?? null) === (draft.programId ?? null);
      // An exercise the program already knows keeps its own rep range and weight jump. A new one starts on the old
      // exercise's range, with the jump its equipment calls for.
      const held = sameProgram ? latest.exercises?.[toId] : null;
      let step = held && held.step !== undefined ? held.step : E.startingStep(latest ?? { unit, steps: {} }, exerciseName(toId)).step;
      if (typedStep && step) step = typedStep;
      // The new exercise takes the sets still to do.
      let plan = { ...item.plan, sets: Math.max(item.plannedSets - done, 1), repRange: Array.isArray(held?.repRange) ? [...held.repRange] : item.plan.repRange, step };
      changed = undefined;
      // The exercise the split has in this place. After a swap for this workout only, that is not the one on the card.
      const inSplit = item.splitExercise ?? fromId;
      if (whole) {
        if (!sameProgram) throw refusal('Your program was replaced after this workout started, so the swap can only be for this workout.');
        if (!latest.days?.some(programDay => programDay.exercises?.some(entry => entry.exerciseId === inSplit))) {
          throw refusal(exerciseName(inSplit) + ' is no longer in your split, so the swap can only be for this workout.');
        }
        changed = P.replaceExercise(latest, inSplit, toId, { step });
        if (P.check(changed).some(problem => problem.code !== 'day-empty')) throw refusal('The swap could not be saved to your program. Try again.');
        const own = changed.exercises[toId];
        plan = { ...plan, repRange: [...own.repRange], step: own.step === null ? null : { ...own.step } };
      }
      // A swap answers a stall suggestion, so the count of flat sessions starts again.
      const answers = workoutStorage.readAnswers();
      if (item.stall?.lastId) answers.stallReset[fromId] = item.stall.lastId;
      const fresh = { exerciseId: toId, sets: [], ...planFields(toId, plan, draft.date, answers), ...(whole ? {} : { splitExercise: inSplit }) };
      // Sets already logged stay where they were done. With a working set in, the old exercise is closed at what
      // was done. With warm-ups only, it stays as a plain entry with no plan.
      // The closed one counts as done (logger redesign, 2026-12-08), so it goes to Done.
      const kept = !item.sets.length ? [] : done
        ? [{ ...item, plannedSets: done, plan: { ...item.plan, sets: done }, typo: null, warmups: null, stall: null, done: true }]
        : [{ exerciseId: fromId, sets: item.sets, ...(typeof item.note === 'string' && item.note ? { note: item.note } : {}), done: true }];
      const active = draft.active === fromId ? toId : draft.active;
      const exercises = O.ordered(draft.exercises.flatMap(exercise => exercise === item ? [...kept, fresh] : [exercise]), active);
      return { draft: { ...draft, exercises, active }, program: changed, answers: item.stall?.lastId ? answers : undefined };
    }, 'The swap could not be saved. Try again.');
    if (!saved) return;
    if (changed) program = changed;
    swap = null;
    editing = null;
    render();
    announce(exerciseName(fromId) + ' swapped for ' + exerciseName(toId) + (whole ? ' in your whole split.' : ' for this workout.'));
    focusCard(toId);
  }

  // The line under the open exercise's name: why its targets are what they are (a break, a first time, a back-off),
  // until a set is logged. The targets themselves fill the table's rows.
  function renderTarget(current, target) {
    const line = $('#set-target');
    const pick = target && target.weight === null ? 'You pick the weight. ' + rangeText(current.repRange) + '.' : '';
    const note = !current.sets.length && editing === null ? current.targetNote : '';
    line.textContent = note || pick;
    line.hidden = !line.textContent;
  }

  // The reps-left choices go with a logged set being changed (a new set is rated right after it is logged).
  function renderEffort() {
    const warmup = warmupOn();
    $('#set-effort').hidden = warmup;
    form.querySelectorAll('[data-rir]').forEach(button => {
      button.setAttribute('aria-pressed', String(!warmup && Number(button.dataset.rir) === rirChoice));
      button.disabled = warmup;
    });
    // The W toggle shows W while on, otherwise the set's number. In the editor of a logged set it says its word.
    const inEditor = Boolean(warmupButton.closest('.set-editor'));
    warmupButton.textContent = inEditor ? 'Warm-up' : warmup ? 'W' : warmupButton.dataset.number ?? '';
  }

  // A working set logged with no reps-left choice is asked about right after it (decided 2026-11-26), and the rating
  // is required (decided 2026-11-28): the next set, Finish exercise and Finish workout wait until it is picked.
  // Warm-ups are exempt. The ask is worked out from the saved sets, so it comes back after a reload.
  const unratedIndex = item => item ? item.sets.findIndex(set => isWorking(set) && !Number.isInteger(set.rir)) : -1;
  function renderEffortAsk(current) {
    const index = unratedIndex(current);
    const show = index >= 0 && editing === null;
    askEffort = show ? { exerciseId: current.exerciseId, index } : null;
    $('#effort-ask').hidden = !show;
    if (show) $('#effort-ask-text').textContent = setName(current.sets, index) + ' logged. How many more reps could you have done?';
  }
  // When a rating is still owed on the open exercise: says so, puts the focus on the choices, and gives true.
  function effortOwed() {
    if (!askEffort || askEffort.exerciseId !== draft.active || $('#effort-ask').hidden) return false;
    const current = draft.exercises.find(exercise => exercise.exerciseId === draft.active);
    closeSheet();
    announce('Pick how many reps you had left on ' + setName(current.sets, askEffort.index).toLowerCase() + ' first.');
    $('#effort-ask').scrollIntoView({ block: 'nearest' });
    $('#effort-ask button')?.focus({ preventScroll: true });
    return true;
  }

  // "We recommend 0 to 2 reps left": a line under the set just logged with 3 or more left. It asks for nothing.
  function renderNudge(current) {
    const set = nudge && nudge.exerciseId === current?.exerciseId ? current.sets[nudge.index] : null;
    const show = Boolean(set) && editing === null && nudge.index === current.sets.length - 1 && isWorking(set) && set.rir >= 3;
    if (!show) nudge = null;
    $('#effort-nudge').hidden = !show;
  }

  // The ask stays up until the rating is saved. A save that fails leaves it there, so the tap can be made again.
  // event: the tap, so its second half (a double tap) can't land on the − and + row that moves up under the finger.
  async function answerEffort(rir, event) {
    if (saving) return;
    const asked = askEffort;
    if (!asked || !Number.isInteger(rir)) return;
    const typed = hasUnsavedSet();
    const exercises = draft.exercises.map(exercise => exercise.exerciseId !== asked.exerciseId ? exercise
      : { ...exercise, sets: exercise.sets.map((set, index) => index === asked.index ? { ...set, rir } : set) });
    if (!await save({ ...draft, exercises })) return;
    const current = draft.exercises.find(exercise => exercise.exerciseId === draft.active);
    // The nudge belongs under the newest set only.
    nudge = rir >= 3 && current && asked.index === current.sets.length - 1 ? asked : null;
    // Drawn again for the logged row, keeping a set being typed as it is.
    render({ keepTyped: typed });
    guardTaps(event);
    announce('Saved. ' + (rir === 4 ? '4 or more' : rir) + ' left.' + (nudge ? ' We recommend stopping 0 to 2 reps short.' : '') +
      (askEffort ? ' ' + $('#effort-ask-text').textContent : ''));
    if (askEffort) $('#effort-ask button')?.focus();
    else focusEntry();
  }

  // Focus on the next thing to tap in the open exercise: the next row's tick, else Finish exercise or + Add set.
  function focusEntry() {
    const next = $('#set-rows .tick-log') ?? [$('#finish-exercise'), $('#add-set')].find(button => button?.isConnected && !button.hidden && !$('#editor-parts').contains(button));
    next?.focus({ preventScroll: true });
    next?.closest('tr, .ex-now > *')?.scrollIntoView({ block: 'nearest' });
  }

  const startTime = workout => typeof workout.startedAt === 'string' ? Date.parse(workout.startedAt) : NaN;

  function stopClock() {
    clearInterval(clockTimer);
    document.querySelectorAll('#workout-clock, .footer-clock').forEach(clock => { clock.hidden = true; });
  }

  // Stopwatch from the workout's start time. Drafts saved before start times existed show no clock;
  // a draft left open for many hours shows when it started instead of a runaway timer.
  function startClock(workout) {
    stopClock();
    const start = startTime(workout);
    if (!Number.isFinite(start)) return;
    const clock = $('#workout-clock');
    const forgotten = Date.now() - start > MAX_CLOCK_MS;
    $('#workout-started').textContent = 'Started ' + (forgotten ? dayTimeFormat : timeFormat).format(start);
    clock.querySelectorAll('.workout-clock-label, [data-elapsed]').forEach(part => { part.hidden = forgotten; });
    clock.hidden = false;
    if (forgotten) return;
    const displays = document.querySelectorAll('[data-elapsed]');
    const tick = () => {
      const elapsed = Date.now() - start;
      if (elapsed > MAX_CLOCK_MS) {
        startClock(workout); // Switches to the 'Started <day, time>' display and stops ticking.
        return;
      }
      const text = formatElapsed(elapsed);
      displays.forEach(display => {
        display.textContent = text;
        display.style.minWidth = text.length + 'ch';
        display.dateTime = 'PT' + Math.max(0, Math.floor(elapsed / 1000)) + 'S';
      });
    };
    $('.footer-clock').hidden = false;
    tick();
    clockTimer = setInterval(tick, 1000);
  }

  function showError(message, reload = false) {
    const error = $('#logger-error');
    error.hidden = !message;
    error.querySelector('[role=alert]').textContent = message;
    $('#reload-workout').hidden = !reload;
  }

  // A plain reload can reuse stale cached scripts, so fetch fresh copies of this page's files first.
  async function reloadFresh() {
    if (!entrySaved && !confirmLeave()) return;
    leaving = true;
    const assets = [...document.querySelectorAll('script[src], link[rel=stylesheet]')].map(node => node.src || node.href);
    const refresh = Promise.allSettled([...assets, 'library.html'].map(url => fetch(url, { cache: 'reload' })));
    await Promise.race([refresh, new Promise(resolve => setTimeout(resolve, 4000))]);
    location.reload();
  }

  function announce(message) {
    const status = $('#logger-status');
    clearTimeout(announcement);
    status.textContent = '';
    announcement = setTimeout(() => { status.textContent = message; }, 70);
  }

  // A quick second tap lands on whatever a tap just moved under the finger (the picker that opened,
  // a new card, the set form moved to another card). So for half a second after such a tap, ignore
  // pointer input near the same spot; see bindLogger. Taps elsewhere and keyboard activation
  // (event.detail 0) are never blocked. The window counts from the tap itself, so a confirm() in
  // between uses it up.
  const guardTaps = event => {
    if (!event?.detail) return;
    tapGuard = { until: Math.min(event.timeStamp, performance.now()) + 500, x: event.clientX, y: event.clientY };
  };

  // Focus the open exercise's name and scroll the least needed to show it through the row being typed,
  // above the sticky footer (html's scroll-padding-bottom in workout.css reserves its height).
  // leads: what should also be in view above the name when it fits, the nearest to the name last (after Finish exercise,
  // the finished Done box and the "done. Next:" banner, so the celebration is seen).
  function focusForm(leads = []) {
    const title = $('#now-title');
    if (!title) return;
    title.focus({ preventScroll: true });
    // The visible part of the page (smaller than the window when a phone is pinch-zoomed).
    const view = window.visualViewport;
    // The rest timer floats over the top of the screen, so the box counts as in view only below it.
    const viewTop = Math.max(view ? view.offsetTop : 0, restBox.hidden ? 0 : restBox.getBoundingClientRect().bottom + 8);
    const viewBottom = (view ? view.offsetTop + view.height : innerHeight) -
      (parseFloat(getComputedStyle(document.documentElement).scrollPaddingBottom) || 0);
    const room = viewBottom - viewTop;
    // The row being typed (with its row of − and + under it), else the whole table.
    const rows = [...document.querySelectorAll('#set-rows .row-entry, #set-rows .set-editor, #set-rows .row-steps')];
    const last = rows.at(-1) ?? form;
    const bottom = last.getBoundingClientRect().bottom;
    const head = title.closest('.ex-now')?.querySelector('.now-head') ?? title;
    // The highest lead that fits with the row, else the name; leave the name out when it doesn't fit with the row, and
    // on a short screen keep just the heading in view.
    const fits = node => node?.isConnected && !node.hidden && bottom - node.getBoundingClientRect().top <= room;
    const lead = leads.find(fits);
    const first = lead ?? (fits(head) ? head : rows[0] ?? form);
    if (lead) {
      window.scrollBy(0, lead.getBoundingClientRect().top - viewTop);
      return;
    }
    const top = first.getBoundingClientRect().top;
    if (bottom - top > room) title.scrollIntoView({ block: 'nearest' });
    else if (top < viewTop) first.scrollIntoView({ block: 'start' });
    else if (bottom > viewBottom) last.scrollIntoView({ block: 'end' });
  }

  // True when the row being typed shows values the user typed but has not logged.
  // (A half-typed number such as "-" reads as '' but sets validity.badInput.)
  const hasUnsavedSet = () => !!draft && !$('#logger').hidden && !$('#editor-parts').contains(form) && !$('#set-parts').contains(weightInput) &&
    (repsInput.validity.badInput || setInputs.some((input, index) => input.value !== initialSetValues[index]) ||
      rirChoice !== initialExtras.rir || warmupOn() !== initialExtras.warmup);
  // What is typed in that row, as the draft entry keeps it for a reload.
  const typedEntry = () => ({
    exerciseId: draft.active, editing, values: setInputs.map(input => input.value),
    rir: rirChoice, warmup: warmupOn(), weightSource, clearedSource, clearedForWarmup,
  });
  const confirmDiscardSet = () => !hasUnsavedSet() || confirm('Discard the set you entered but did not log?');

  const beforeLeaving = event => { if (!leaving) event.preventDefault(); };
  const confirmLeave = () => confirm('Some workout input could not be saved for later. Leave this page anyway?');

  // ---------- the note on each exercise (added 2026-12-02) ----------
  // What is typed in the open exercise's note box and not yet saved with the workout, as { exerciseId, text }, or null.
  function typedNote() {
    const id = noteInput.dataset.exerciseId;
    if (!draft || !id || $('#logger').hidden) return null;
    const saved = draft.exercises.find(exercise => exercise.exerciseId === id)?.note;
    return workoutStorage.cleanNote(noteInput.value) !== workoutStorage.cleanNote(saved) ? { exerciseId: id, text: noteInput.value } : null;
  }
  // The workout with the typed note put in, so every save takes it along, as save() does the workout note.
  function withTypedNote(workout) {
    const typed = typedNote();
    return typed ? { ...workout, exercises: workout.exercises.map(exercise => exercise.exerciseId === typed.exerciseId
      ? workoutStorage.withExerciseNote(exercise, typed.text) : exercise) } : workout;
  }
  // The box is open when it holds a note, or after "+ Add a note".
  function renderNoteBox() {
    const open = noteOpenFor === noteInput.dataset.exerciseId || noteInput.value !== '';
    $('#exercise-note-field').hidden = !open;
    noteBox.hidden = !open;
    $('#exercise-note-open').hidden = open;
  }
  // The note from earlier workouts, beside Last time. Shown as it was written: it never changes a target.
  function renderLastNote(exerciseId) {
    const line = $('#last-exercise-note');
    const last = N ? N.lastNote(workouts, exerciseId) : null;
    line.textContent = last ? 'Your note on this exercise' + (last.latest ? '' : ', ' + shortDate.format(new Date(last.date + 'T12:00:00'))) + ': ' + last.note : '';
    line.hidden = !last;
  }

  // ---------- the rest timer (decided 2026-12-02) ----------
  // It counts down from a saved end time, so a reload or a locked phone shows the right time when you come back.
  // Nothing here can stop a set being logged: every step fails quietly.
  const restState = () => R && draft && !$('#logger').hidden ? R.state(rest.timer, { workoutId: draft.id, now: Date.now() }) : null;
  function stopRest() {
    clearInterval(restTicker);
    restTicker = undefined;
    restRunning = false;
    restBox.hidden = true;
  }
  function renderRest() {
    let shown = null;
    let popup = false;
    try { shown = restState(); } catch { /* no timer */ }
    if (!shown) {
      stopRest();
      return;
    }
    restBox.hidden = false;
    restBox.classList.toggle('rest-done', shown.done);
    // Running: the length your rests are set to, and the time left. Over: plain words, as iPhones can't buzz.
    $('#rest-label').textContent = shown.done ? 'Time for your next set' : 'Rest · ' + R.clock(rest.lengths[rest.timer.kind] * 1000);
    $('#rest-left').textContent = shown.done ? 'Rest over' : R.clock(shown.remaining);
    restBox.style.setProperty('--rest-left', String(shown.remaining / shown.total));
    // − and + go once the rest is over. If one of them had focus, it moves to the dismiss button beside them.
    const steps = [...restBox.querySelectorAll('[data-rest-step]')];
    const stepFocused = shown.done && steps.includes(document.activeElement);
    steps.forEach(button => { button.hidden = shown.done; });
    if (stepFocused) $('#rest-dismiss').focus({ preventScroll: true });
    // The moment it ends while you're looking: a buzz where the phone has one (iPhones don't), and a spoken line.
    if (shown.done && restRunning) {
      if (Date.now() - rest.timer.endsAt < 5000) {
        try { navigator.vibrate?.([200, 100, 200]); } catch { /* no buzz */ }
      }
      announce('Rest over.');
    }
    restRunning = !shown.done;
    // It keeps checking while shown, so a finished rest also goes away by itself after 15 minutes.
    restTicker ??= setInterval(renderRest, 250);
  }
  // Starts a rest after a new set. A rest already running starts again from the full length.
  function startRest(warmup) {
    try {
      if (!R || !draft) return;
      rest.timer = R.start({ workoutId: draft.id, warmup, lengths: rest.lengths, now: Date.now() });
      R.saveTimer(localStorage, rest.timer);
      restRunning = false;
      renderRest();
    } catch { /* the timer is a help, never in the way */ }
  }
  function clearRest() {
    rest.timer = null;
    try { R?.saveTimer(localStorage, null); } catch { /* nothing to clear */ }
    stopRest();
  }
  function dismissRest() {
    const hadFocus = restBox.contains(document.activeElement);
    clearRest();
    announce('Rest timer dismissed.');
    if (hadFocus) {
      if (draft.active) focusEntry();
      else $('#next-title').focus({ preventScroll: true });
    }
  }
  // − and + move this rest and the length of the next ones (remembered on this device).
  function stepRest(delta) {
    const shown = restState();
    if (!shown || shown.done) return;
    rest = R.adjust(rest.timer, rest.lengths, delta, Date.now());
    R.saveTimer(localStorage, rest.timer);
    R.saveLengths(localStorage, rest.lengths);
    renderRest();
    const now = restState();
    announce(!now || now.done ? 'Rest over.' : R.spoken(Math.ceil(now.remaining / 1000)) + ' left. Your rests are now ' + R.spoken(rest.lengths[rest.timer.kind]) + '.');
  }

  // The workout's name and muscle focus as typed in This workout. They go into the draft with the next save of any kind,
  // as the notes do (a save of their own would swallow the next tap), and a reload brings them back (persistEntry).
  function typedDetails() {
    const boxes = [...document.querySelectorAll('#focus-groups input[name=focus]')];
    const saved = Array.isArray(draft.focusTags) ? draft.focusTags : [];
    // A saved focus with no box here (an older value) stays; the rest follow the boxes, in their saved order first.
    const box = id => boxes.find(item => item.value === id);
    const focusTags = boxes.length ? [...saved.filter(id => !box(id) || box(id).checked), ...boxes.filter(item => item.checked && !saved.includes(item.value)).map(item => item.value)] : saved;
    return { name: nameInput.value.trim().slice(0, 80) || 'Workout', focusTags };
  }
  const withDetails = workout => $('#logger').hidden ? workout : { ...workout, ...typedDetails() };
  const detailsChanged = () => {
    const typed = typedDetails();
    return typed.name !== (draft.name || 'Workout') || JSON.stringify(typed.focusTags) !== JSON.stringify(Array.isArray(draft.focusTags) ? draft.focusTags : []);
  };

  function persistEntry() {
    // An empty workout not yet saved (nothing added) has no draft for an entry to belong to.
    if (!draft || $('#logger').hidden || draftUnsaved) return;
    const note = $('#workout-note').value;
    const set = hasUnsavedSet() ? typedEntry() : null;
    const noteChanged = note !== (draft.note ?? '') || detailsChanged();
    const details = detailsChanged() ? typedDetails() : null;
    // A note on the exercise typed but not yet saved is kept here too, so a reload brings it back.
    const exerciseNote = typedNote();
    try {
      if (set || noteChanged || exerciseNote || entrySnapshot) {
        entrySnapshot = workoutStorage.saveDraftEntry(draft, draftSnapshot, entrySnapshot,
          set || noteChanged || exerciseNote ? { note, set, ...(exerciseNote ? { exerciseNote } : {}), ...(details ? { details } : {}) } : null);
      }
      entrySaved = !repsInput.validity.badInput || !set;
    } catch {
      entrySaved = false;
    }
    if (entrySaved) window.removeEventListener('beforeunload', beforeLeaving);
    else window.addEventListener('beforeunload', beforeLeaving);
  }

  function restoreEntry(set, current) {
    if (set?.exerciseId !== current.exerciseId || $('#set-parts').contains(weightInput) || !Array.isArray(set.values) ||
      typeof set.values[0] !== 'string' || typeof set.values[1] !== 'string' || !['lb', 'kg'].includes(set.values[2])) return false;
    for (const [index, input] of setInputs.entries()) input.value = set.values[index];
    unitSelect.dataset.previous = unitSelect.value;
    // A new set is rated after it is logged, so only a logged set being changed brings its rating back.
    rirChoice = editing !== null && Number.isInteger(set.rir) && set.rir >= 0 && set.rir <= 4 ? set.rir : null;
    setWarmup(set.warmup === true);
    const usableSource = source => Number.isFinite(source?.weight) && ['lb', 'kg'].includes(source.unit) ? source : null;
    weightSource = usableSource(set.weightSource);
    clearedSource = usableSource(set.clearedSource);
    clearedForWarmup = set.clearedForWarmup === true;
    renderEffort();
    return true;
  }

  async function changeDraft(change, failure) {
    if (saving) return false;
    saving = true;
    // Coach cards built before this change (a check made outside it) are not the ones saved with it.
    coachPending = [];
    try {
      await change();
      // The coach's new cards are logged once the workout holding them is saved. Quietly: a full log never stops this.
      if (coachPending.length && draft) workoutStorage.logCoach(coachPending.map(record => ({ ...record, workoutId: draft.id })));
      coachPending = [];
      // '+ Add exercise' stays disabled until a reload when the library failed to load, so keep saying why.
      showError(catalog.length ? '' : catalogError, !catalog.length && !fromDisk);
      return true;
    } catch (error) {
      coachPending = [];
      const stale = error.message === 'Draft changed in another tab';
      showError(stale ? staleError : error.shown ?? failure, stale);
      $('#logger-error').scrollIntoView({ block: 'nearest' });
      // The page's message is behind an open pop-up, so the pop-up says it too.
      if (sheet.open) sheetAlert(stale ? staleError : error.shown ?? failure, stale);
      return false;
    } finally {
      saving = false;
    }
  }

  function save(nextDraft) {
    // The note box is part of the unfinished workout once the logger is open.
    // So is the note box of the open exercise.
    nextDraft = withDetails(withTypedNote({ ...nextDraft, revision: newId() }));
    if (!$('#logger').hidden) nextDraft.note = $('#workout-note').value.trim().slice(0, 500);
    // An empty workout is first saved with its first exercise; its clock starts then.
    const first = draftUnsaved;
    if (first) nextDraft.startedAt = new Date().toISOString();
    return changeDraft(async () => {
      draftSnapshot = await workoutStorage.saveDraft(nextDraft, draftSnapshot);
      draft = nextDraft;
      if (first) {
        draftUnsaved = false;
        startClock(draft);
      }
    }, 'This change could not be saved. Check that your browser allows site storage and try again.');
  }

  // Saves the draft together with a program or answers, all or nothing (see workoutStorage.commit). make runs once
  // the saved draft is known to be the one on this page, and gives { draft, program?, answers? }. It refuses by
  // throwing refusal(message), which is then the message shown.
  const refusal = message => Object.assign(new Error(message), { shown: message });
  function saveWith(make, failure) {
    let next;
    return changeDraft(async () => {
      draftSnapshot = await workoutStorage.commit(draftSnapshot, () => {
        next = make();
        next = { ...next, draft: withDetails(withTypedNote({ ...next.draft, revision: newId() })) };
        // The note box is part of the unfinished workout once the logger is open, as in save().
        if (!$('#logger').hidden) next = { ...next, draft: { ...next.draft, note: $('#workout-note').value.trim().slice(0, 500) } };
        return next;
      });
      draft = next.draft;
    }, failure);
  }

  // A picked exercise joins the workout: it opens when no exercise is open, otherwise it waits at the foot of Up next.
  function withExercise(workout, id) {
    if (workout.exercises.some(exercise => exercise.exerciseId === id)) return workout;
    const active = workout.active ?? id;
    return { ...workout, active, exercises: O.ordered([...workout.exercises, { exerciseId: id, sets: [] }], active) };
  }

  // The last workout that has this exercise (a workout called a typo is passed over): its sets, warm-ups included, its
  // date, the workout's note and your note on the exercise. null when there is none.
  function lastSession(id) {
    let setAside = [];
    try { setAside = workoutStorage.readAnswers().setAside; } catch { /* show every workout */ }
    for (let index = workouts.length - 1; index >= 0; index--) {
      if (setAside.includes(workouts[index].id)) continue;
      const entry = workouts[index].exercises.find(exercise => exercise.exerciseId === id);
      if (entry?.sets.length) return { sets: entry.sets, working: entry.sets.filter(isWorking), date: workouts[index].date,
        workoutNote: workouts[index].note, note: typeof entry.note === 'string' ? entry.note : '' };
    }
    return null;
  }

  function lastSessionSet(id, setIndex) {
    // A workout whose weight was called a typo is passed over, as the rules pass over it.
    let setAside = [];
    try { setAside = workoutStorage.readAnswers().setAside; } catch { /* show every workout */ }
    for (let index = workouts.length - 1; index >= 0; index--) {
      if (setAside.includes(workouts[index].id)) continue;
      // Warm-ups are left out, so "set 1" is the first set that counted.
      const sets = workouts[index].exercises.find(exercise => exercise.exerciseId === id)?.sets.filter(isWorking);
      if (sets?.length) return { set: sets[setIndex] || sets.at(-1), index: Math.min(setIndex, sets.length - 1), note: workouts[index].note };
    }
    return null;
  }

  function convertedWeight(weight, from, to) {
    if (from === to) return weight;
    const converted = to === 'lb' ? weight * KG_TO_LB : weight / KG_TO_LB;
    return Number(converted.toFixed(2));
  }

  function enteredWeight() {
    const value = weightInput.value.trim().replace(',', '.');
    return /^(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?$/i.test(value) ? Number(value) : NaN;
  }

  // Personal bests (records.js, added 2026-12-03): a workout's strongest set of an exercise, when it beats every set of it
  // in your earlier workouts, is marked "New best" on its card, in the logger the moment it is logged and on the summary.
  // Map exerciseId -> { exerciseIndex, setIndex }. Without the script (an older cached copy) nothing is marked.
  let liveBests = new Map();
  function bestsFor(workout) {
    // A workout you answered "No, a typo" about is left out until fixed (records.js).
    try { return window.workoutRecords?.bestsIn(workout, workouts, { setAside: workoutStorage.readAnswers().setAside }) ?? new Map(); } catch { return new Map(); }
  }
  // The index of the marked set in this exercise of the workout, or -1.
  function bestIndex(bests, workout, item) {
    const best = bests.get(item.exerciseId);
    return best && workout.exercises[best.exerciseIndex] === item ? best.setIndex : -1;
  }

  // The summary's read-only set cards (the logger itself shows sets as a table since 2026-12-08).
  // range: the rep range the exercise was planned with, when it had one. A set under it says so.
  // best: the index of the set that is a new personal best, or -1.
  function setCards(sets, range, best = -1) {
    return sets.map((set, index) => {
      const under = Array.isArray(range) && isWorking(set) && set.reps < range[0] ? 'Under your ' + range[0] + '–' + range[1] + ' range' : '';
      const isBest = index === best;
      const card = element('div', { className: 'set-card' + (isBest ? ' set-card-best' : '') },
        element('span', {}, setName(sets, index)), element('strong', {}, setLabel(set)), ...(setNote(set) ? [element('small', {}, setNote(set))] : []),
        ...(under ? [element('small', {}, under)] : []), ...(isBest ? [element('small', { className: 'set-best' }, 'New best')] : []));
      return element('li', {}, card);
    });
  }

  // A logged set of the open exercise opens for changes in its row. event: the tap that asked for it.
  function editSet(index, event) {
    if (saving || index === editing || !confirmDiscardSet()) return;
    editing = index;
    extraRowFor = null;
    render();
    weightInput.focus({ preventScroll: true });
    $('#set-rows .set-editor')?.scrollIntoView({ block: 'nearest' });
    guardTaps(event);
  }

  // The same tags, order, colors and labels as the exercise's library card (AGENTS.md: tags above the title).
  function exerciseTags(info, name) {
    const tags = info?.tags ?? [];
    if (!tags.length) return [];
    const list = element('ul', { className: 'exercise-tags' }, ...tags.map(tag => {
      const link = element('a', { href: tag.href }, tag.label);
      if (tag.key.startsWith('movement-action:')) link.className = 'movement-action-tag';
      if (tag.muscleRole) link.dataset.muscleRole = tag.muscleRole;
      if (tag.ariaLabel) link.setAttribute('aria-label', tag.ariaLabel);
      return element('li', {}, link);
    }));
    list.setAttribute('aria-label', name + ' tags');
    return [list];
  }

  // ---------- the session screen (logger redesign, 2026-12-08) ----------
  // Done exercises above, the open one (Now) in the middle, Up next below, each in its own rounded box. The groups are
  // worked out from the draft each time (logger-extras.js loggerOrder). The name is a link to the exercise's profile;
  // a tap anywhere else on a Done or Up next box opens its pop-up and never leaves the workout.
  function nameLink(id) {
    const name = exerciseName(id);
    return hasProfile(id) ? element('a', { className: 'ex-name', href: id + '.html' }, name) : element('span', { className: 'ex-name' }, name);
  }
  const inPounds = set => set.unit === 'kg' ? set.weight * KG_TO_LB : set.weight;
  // "3 × 8, 8, 7 @ 185 lb": the working sets' reps, at the heaviest of them.
  function doneSummary(item) {
    const sets = item.sets.filter(isWorking);
    if (!sets.length) return item.sets.length ? plural(item.sets.length, 'warm-up set') : 'No sets logged';
    const top = sets.reduce((best, set) => inPounds(set) > inPounds(best) ? set : best);
    return sets.length + ' × ' + sets.map(set => set.reps).join(', ') + ' @ ' + top.weight + ' ' + top.unit;
  }
  function targetWeightText(item, target) {
    if (!target || target.weight === null) return '';
    return item.plan?.step === null && target.weight === 0 ? 'bodyweight' : target.weight + ' ' + target.unit;
  }
  // "3 sets · 8–12 reps · 135 lb" for a planned exercise; last time's sets for one you added.
  function planSummary(item) {
    if (!item.plannedSets) {
      const last = lastSession(item.exerciseId);
      return last?.working.length ? 'Last time ' + doneSummary({ sets: last.working }) : 'Added by you';
    }
    const logged = workingCount(item);
    const weight = targetWeightText(item, item.targets?.[logged] ?? item.targets?.[0]);
    return (logged ? logged + ' of ' + plural(item.plannedSets, 'set') + ' logged' : plural(item.plannedSets, 'set')) +
      ' · ' + rangeText(item.repRange) + (weight ? ' · ' + weight : '');
  }
  const svgNode = (tag, attributes) => {
    const node = document.createElementNS('http://www.w3.org/2000/svg', tag);
    for (const [key, value] of Object.entries(attributes)) node.setAttribute(key, value);
    return node;
  };
  // The check mark on a tick and on a Done badge. pathLength lets the animation draw it.
  const checkIcon = () => {
    const svg = svgNode('svg', { viewBox: '0 0 24 24', 'aria-hidden': 'true', focusable: 'false' });
    svg.append(svgNode('path', { d: 'M5 12.5l4.5 4.5L19 7.5', pathLength: '1' }));
    return svg;
  };
  const hidden = node => {
    node.setAttribute('aria-hidden', 'true');
    return node;
  };

  // The open exercise's muscle and movement tags, compact (the owner's direction, 2026-12-08: on the Now exercise only,
  // never on Done or Up next boxes): the same order and colours as its library card, as plain words. Its ⋯ menu has the
  // linked tags.
  function compactTags(id) {
    const tags = names.get(id)?.tags ?? [];
    if (!tags.length) return [];
    const list = element('ul', { className: 'ex-tags' }, ...tags.map(tag => {
      const chip = element('span', { className: tag.key.startsWith('movement-action:') ? 'movement-action-tag' : '' }, tag.label);
      if (tag.muscleRole) chip.dataset.muscleRole = tag.muscleRole;
      return element('li', {}, chip);
    }));
    list.setAttribute('aria-label', exerciseName(id) + ' tags');
    return [list];
  }
  // A Done box's sets as chips (2026-12-08; the reviewer's ruling): one chip for each run of sets in a row at the same
  // weight, "185 lb × 8, 8, 7", the unit inside; warm-ups muted with a W; the chip holding the new best outlined and
  // marked "best". A screen reader hears each set whole, one by one.
  function setChips(item) {
    const best = bestIndex(liveBests, draft, item);
    const chips = O.setRuns(item.sets).map(run => {
      const hasBest = run.indexes.includes(best);
      const seen = hidden(element('span', {}, ...(run.warmup ? [element('b', {}, 'W')] : []),
        run.weight + ' ' + run.unit + ' × ' + run.reps.join(', '), ...(hasBest ? [element('small', {}, 'best')] : [])));
      const said = run.indexes.map(index => element('span', { className: 'logger-sr' }, (run.warmup ? 'Warm-up, ' : 'Set ' + (workingBefore(item.sets, index) + 1) + ', ') +
        setLabel(item.sets[index]) + (index === best ? ', a new personal best' : '') + '. '));
      return element('li', { className: 'set-chip' + (run.warmup ? ' chip-warmup' : '') + (hasBest ? ' chip-best' : '') }, seen, ...said);
    });
    const list = element('ul', { className: 'set-chips' }, ...chips);
    list.setAttribute('aria-label', 'Sets logged');
    return list;
  }
  // A Done or Up next exercise: one line with its name, its sets or its plan, and a button for its pop-up.
  function collapsedBox(item, kind) {
    const name = exerciseName(item.exerciseId);
    const open = element('button', { className: 'ex-open', type: 'button' }, hidden(element('span', {}, '›')));
    open.setAttribute('aria-label', 'Details for ' + name);
    open.setAttribute('aria-haspopup', 'dialog');
    open.addEventListener('click', event => openSheet(item.exerciseId, 'details', event));
    const badge = hidden(element('span', { className: 'ex-badge' }, ...(kind === 'done' ? [checkIcon()] : [])));
    const box = element('li', { className: 'ex-box ex-' + kind + (kind === 'done' && justFinished === item.exerciseId ? ' just-finished' : '') },
      element('div', { className: 'ex-row' }, badge,
        element('div', { className: 'ex-info' }, element('h3', {}, nameLink(item.exerciseId)),
          kind === 'done' && item.sets.length ? setChips(item) : element('p', { className: 'ex-sub' }, kind === 'done' ? doneSummary(item) : planSummary(item))),
        open));
    box.dataset.exerciseId = item.exerciseId;
    // A tap anywhere on the box but its name (or a question's answer) opens its pop-up: the owner's direction, 2026-12-08.
    box.addEventListener('click', event => {
      if (event.target.closest('a, button, input, select, textarea, label, .exercise-question')) return;
      openSheet(item.exerciseId, 'details', event, open);
    });
    // "Lower the weight next time?" waits on the exercise it is about.
    const question = item.sets.length ? questionFor(item) : null;
    // Swap exercise is left out of a stall question here: the swap's choice is made on the open exercise.
    if (question) box.append(questionBlock(item, question.kind === 'stall' ? { ...question, choices: question.choices.filter(choice => choice.value !== 'swap') } : question));
    return box;
  }

  // The Last column: last time's working set of the same number, "185 × 8" (with its unit when it isn't today's).
  function lastText(last, workingIndex) {
    const set = last?.working[workingIndex];
    return set ? (set.unit === unitSelect.value ? set.weight : set.weight + ' ' + set.unit) + ' × ' + set.reps : '–';
  }
  const setCell = (className, ...children) => element('td', { className }, ...children);

  // A logged set: its numbers, and a green tick that opens it for changes (as a tap on the row does).
  function loggedRow(current, index, last, best) {
    const set = current.sets[index];
    const working = isWorking(set);
    const under = Array.isArray(current.repRange) && working && set.reps < current.repRange[0];
    const isBest = index === best;
    const weight = setCell('col-weight', element('span', {}, set.unit === unitSelect.value ? String(set.weight) : set.weight + ' ' + set.unit),
      ...(isBest ? [element('small', { className: 'set-best' }, 'New best')] : []));
    const reps = setCell('col-reps', element('span', {}, String(set.reps)), ...(setNote(set) ? [element('small', {}, setNote(set))] : []),
      ...(under ? [element('small', {}, 'Under range')] : []));
    const popped = justLogged?.exerciseId === current.exerciseId && justLogged.index === index;
    const tick = element('button', { className: 'tick tick-on' + (popped ? ' tick-pop' : ''), type: 'button' }, checkIcon());
    tick.setAttribute('aria-label', 'Edit ' + setName(current.sets, index).toLowerCase() + ', ' + setLabel(set) + (setNote(set) ? ', ' + setNote(set) : '') +
      (under ? ', under your range' : '') + (isBest ? ', a new personal best' : ''));
    tick.addEventListener('click', event => editSet(index, event));
    const row = element('tr', { className: 'set-row row-logged' + (working ? '' : ' row-warmup') + (isBest ? ' row-best' : '') + (popped ? ' row-pop' : '') },
      element('th', { scope: 'row', className: 'col-set' }, working ? String(workingBefore(current.sets, index) + 1) : 'W'),
      setCell('col-last', working ? lastText(last, workingBefore(current.sets, index)) : '–'), weight, reps, setCell('col-tick', tick));
    if (index === editing) row.setAttribute('aria-current', 'true');
    row.addEventListener('click', event => { if (!event.target.closest('button, a, input, select')) editSet(index, event); });
    return row;
  }

  // The set to log next: the W toggle, the weight and reps (filled from the target), and the tick that logs it.
  // The − and + row goes under it.
  function entryRow(current, number, last) {
    warmupButton.dataset.number = String(number);
    warmupButton.setAttribute('aria-label', 'Warm-up, set ' + number);
    weightInput.setAttribute('aria-label', 'Weight, set ' + number);
    repsInput.setAttribute('aria-label', 'Reps, set ' + number);
    const tick = element('button', { className: 'tick tick-log', type: 'submit' }, checkIcon());
    tick.dataset.number = String(number);
    tick.setAttribute('aria-label', 'Log set ' + number);
    return [
      element('tr', { className: 'set-row row-entry' }, element('th', { scope: 'row', className: 'col-set' }, warmupButton),
        setCell('col-last', lastText(last, number - 1)), setCell('col-weight', weightInput), setCell('col-reps', repsInput), setCell('col-tick', tick)),
      element('tr', { className: 'row-steps' }, element('td', { colSpan: 5 }, $('#set-steps'))),
    ];
  }

  // A planned set still to come: the target's numbers, quietly.
  function plannedRow(current, number, last) {
    const target = current.targets?.[number - 1];
    const weight = !target || target.weight === null ? '–' : target.unit === unitSelect.value ? String(target.weight) : target.weight + ' ' + target.unit;
    const row = element('tr', { className: 'set-row row-planned' }, element('th', { scope: 'row', className: 'col-set' }, String(number)),
      setCell('col-last', lastText(last, number - 1)), setCell('col-weight', weight), setCell('col-reps', target ? String(target.reps) : rangeText(current.repRange).replace(' reps', '')),
      setCell('col-tick', hidden(element('span', { className: 'tick-empty' }))));
    return row;
  }

  // A logged set opened for changes: under its row, with the reps-left choices and Save, Cancel and Delete set.
  function editorRow(current, index) {
    const label = setName(current.sets, index).toLowerCase();
    weightInput.setAttribute('aria-label', 'Weight, ' + label);
    repsInput.setAttribute('aria-label', 'Reps, ' + label);
    warmupButton.removeAttribute('aria-label');
    const fields = element('div', { className: 'editor-fields' },
      element('label', {}, hidden(element('span', {}, 'Weight')), weightInput),
      element('label', {}, hidden(element('span', {}, 'Reps')), repsInput), warmupButton);
    return element('tr', { className: 'set-editor' }, element('td', { colSpan: 5 }, element('div', { className: 'set-editor-box' },
      element('p', { className: 'editor-title' }, 'Change ' + label), fields, $('#set-steps'), $('#set-effort'), form.querySelector('.edit-actions'))));
  }

  // The open exercise's table. Gives true when it has a row for the next set.
  function renderRows(current) {
    // Everything that moves into a row starts back in its waiting place.
    $('#set-parts').append(warmupButton, weightInput, repsInput, $('#set-steps'), $('#set-effort'), form.querySelector('.edit-actions'), $('#effort-ask'));
    const last = lastSession(current.exerciseId);
    const best = bestIndex(liveBests, draft, current);
    const planned = current.plannedSets ?? 0;
    const doneWorking = workingCount(current);
    const entry = editing === null && (!planned || doneWorking < planned || extraRowFor === current.exerciseId);
    const rows = [];
    current.sets.forEach((set, index) => {
      rows.push(loggedRow(current, index, last, best));
      if (index === editing) rows.push(editorRow(current, index));
      // The required reps-left rating, as one row of choices right under the set it is about.
      if (askEffort?.exerciseId === current.exerciseId && askEffort.index === index) {
        rows.push(element('tr', { className: 'row-ask' }, element('td', { colSpan: 5 }, $('#effort-ask'))));
      }
    });
    if (entry) rows.push(...entryRow(current, doneWorking + 1, last));
    for (let number = doneWorking + (entry ? 2 : 1); number <= planned; number++) rows.push(plannedRow(current, number, last));
    $('#set-rows').replaceChildren(...rows);
    $('#set-caption').textContent = 'Sets for ' + exerciseName(current.exerciseId);
    return entry;
  }

  // The weight buttons say how far they move: "−5 lb", "+5 lb".
  function renderSteps() {
    const jump = weightJump();
    const [less, more] = $('#set-steps').querySelectorAll('[data-step="weight"]');
    less.textContent = '−' + jump + ' ' + unitSelect.value;
    more.textContent = '+' + jump + ' ' + unitSelect.value;
  }

  // The open exercise: name and plan, one question at a time, the table, then + Add set, Note and Finish exercise.
  function nowBox(item) {
    const name = exerciseName(item.exerciseId);
    const more = element('button', { className: 'button now-more', type: 'button' }, hidden(element('span', {}, '⋯')));
    more.setAttribute('aria-label', 'More for ' + name);
    more.setAttribute('aria-haspopup', 'dialog');
    more.addEventListener('click', event => openSheet(item.exerciseId, 'menu', event));
    const coached = C && item.coach?.changed && item.targetSource === 'coach' && !item.sets.some(isWorking);
    const plan = item.plannedSets ? [element('p', { className: 'now-plan' }, 'Today: ' + plural(item.plannedSets, 'set') + ' · ' + rangeText(item.repRange) +
      (coached ? ' · the coach\'s target' : ''))] : [];
    const box = element('section', { className: 'ex-box ex-now' },
      element('header', { className: 'now-head' },
        element('div', { className: 'ex-info' }, element('h3', { id: 'now-title', tabIndex: -1 }, nameLink(item.exerciseId)), ...compactTags(item.exerciseId), ...plan, $('#set-target')), more));
    box.dataset.exerciseId = item.exerciseId;
    box.setAttribute('aria-labelledby', 'now-title');
    // One question at a time, above the table: the swap being made, else a question, else "Fix it now".
    const swapping = Boolean(swap?.toId) && swap.fromId === item.exerciseId;
    const question = swapping ? null : questionFor(item);
    if (swapping) box.append(swapBlock(item));
    else if (question) box.append(questionBlock(item, question));
    else if (fixOffer?.exerciseId === item.exerciseId && !item.sets.some(isWorking)) box.append(fixBlock(fixOffer));
    box.append(form, $('#warmup-hint'), $('#effort-nudge'), noteBox, $('#last-exercise-note'), $('#last-note'), $('#now-actions'), $('#finish-exercise'));
    return box;
  }

  // In the Now place when no exercise is open: every exercise is done, or the next one is still to start.
  function renderNextPrompt(show, next) {
    $('#next-exercise').hidden = !show;
    if (!show) return;
    const nextUp = next[0] ?? null;
    let planned = $('#next-planned');
    if (!planned) {
      planned = element('button', { id: 'next-planned', className: 'button button-primary', type: 'button' });
      planned.addEventListener('click', event => {
        const id = planned.dataset.exercise;
        if (id) switchCurrent(id, () => O.switchTo(draft.exercises, draft.active, id), event);
      });
      $('.next-actions').prepend(planned);
    }
    planned.hidden = !nextUp;
    planned.dataset.exercise = nextUp?.exerciseId ?? '';
    planned.textContent = nextUp ? 'Start ' + exerciseName(nextUp.exerciseId) : '';
    $('#next-title').textContent = nextUp ? 'Ready for the next exercise?' : 'All exercises done';
    $('.next-actions [data-pick]').classList.toggle('button-primary', !nextUp);
    const done = draft.exercises.find(exercise => exercise.exerciseId === finishedId);
    $('#next-done').textContent = (done?.sets.length ? exerciseName(done.exerciseId) + ' done · ' + plural(done.sets.length, 'set') + '. ' : '') +
      (nextUp ? 'Start it, or add another exercise.' : 'Finish your workout, or add another exercise.');
  }

  // keepTyped: a set typed in the open exercise's row stays as it is (the draw was for something else).
  function render({ opening = false, entry = null, keepTyped = false } = {}) {
    labelPlus();
    // A swap choice whose exercise can no longer be swapped (its planned sets are in, or it is gone) is dropped.
    if (swap?.toId && !swappable(findItem(swap.fromId))) swap = null;
    const kept = keepTyped && hasUnsavedSet() ? typedEntry() : null;
    const { done, now: current, next } = O.groups(draft.exercises, draft.active);
    const started = draft.exercises.length > 0;
    const parts = $('#editor-parts');
    // With no open exercise, the table and its buttons wait (hidden) in #editor-parts.
    if (!current) parts.append(form, $('#warmup-hint'), $('#effort-nudge'), noteBox, $('#last-exercise-note'), $('#last-note'), $('#now-actions'), $('#finish-exercise'), $('#set-target'));
    parts.append($('#next-exercise'), $('#finish-banner'));
    liveBests = bestsFor(draft);
    // Build every box before changing visibility, so a failure can't leave an empty stack on screen.
    const doneBoxes = done.map(item => collapsedBox(item, 'done'));
    const nextBoxes = next.map(item => collapsedBox(item, 'next'));
    const nowNode = current ? nowBox(current) : $('#next-exercise');
    const banner = $('#finish-banner');
    // Its own check, drawn as it rises, so the celebration is seen even when the finished box is off screen.
    banner.replaceChildren(...(finishBanner ? [hidden(element('span', { className: 'banner-check' }, checkIcon())), element('span', {}, finishBanner)] : []));
    banner.hidden = !finishBanner;
    $('#done-list').replaceChildren(...doneBoxes);
    $('#now-slot').replaceChildren(...(finishBanner ? [banner] : []), nowNode);
    $('#next-list').replaceChildren(...nextBoxes);
    finishBanner = null;
    justFinished = null;
    $('#done-label').hidden = $('#done-list').hidden = !done.length;
    $('#next-label').hidden = $('#next-list').hidden = !next.length;
    $('#workout-empty').hidden = started;
    $('#exercise-stack').hidden = !started;
    // This workout (name, muscle focus, note, + Add exercise) shows from the start, before any exercise.
    $('.workout-exercises').hidden = false;
    $('.logger-footer').hidden = !started;
    renderNextPrompt(started && !current, next);
    $('#session-totals').textContent = done.length + ' of ' + plural(draft.exercises.length, 'exercise') + ' done · ' +
      plural(draft.exercises.reduce((total, exercise) => total + exercise.sets.length, 0), 'set');
    const finishable = editing === null && draft.exercises.some(exercise => exercise.sets.length);
    $('#finish-workout').disabled = $('#next-finish').disabled = !finishable;

    if (!current) {
      initialSetValues = [];
      askEffort = null;
      nudge = null;
      justLogged = null;
      $('#set-parts').append(warmupButton, weightInput, repsInput);
      // Every save took the typed note along, so the box can be emptied.
      noteInput.dataset.exerciseId = '';
      noteInput.value = '';
      renderRest();
      if (!opening) persistEntry();
      return;
    }
    // The note box shows this exercise's saved note. While it stays open, what you typed stays (every save takes it).
    if (noteInput.dataset.exerciseId !== current.exerciseId) {
      noteInput.dataset.exerciseId = current.exerciseId;
      noteInput.value = typeof current.note === 'string' ? current.note : '';
      noteOpenFor = null;
    }
    renderNoteBox();
    renderLastNote(current.exerciseId);
    renderRest();

    const setIndex = workingBefore(current.sets, editing ?? current.sets.length);
    const last = lastSessionSet(current.exerciseId, setIndex);
    const selected = editing === null ? null : current.sets[editing];
    // A new set starts on its target, when the rules have one. Typing over it is always allowed.
    const target = editing === null ? current.targets?.[setIndex] ?? null : null;
    // When the rules say "you pick the weight" (a first time, or back after a long break), the row starts empty.
    const yourPick = target && target.weight === null && !current.sets.some(isWorking);
    weightSource = selected || (target && target.weight !== null ? target : null) || (yourPick ? null : current.sets.at(-1) || last?.set || null);
    targetFilled = Boolean(target && target.weight !== null);
    clearedForWarmup = false;

    renderTarget(current, target);
    $('#last-note').textContent = last?.note ? 'Workout note last time: ' + last.note : '';
    $('#last-note').hidden = !last?.note;
    rirChoice = selected && Number.isInteger(selected.rir) ? selected.rir : null;
    setWarmup(selected?.warmup === true);
    unitSelect.value = selected?.unit || unit;
    unitSelect.dataset.previous = unitSelect.value;
    renderEffortAsk(current);
    const hasEntry = renderRows(current);
    renderEffort();
    initialExtras = { rir: rirChoice, warmup: warmupOn() };
    renderNudge(current);
    weightInput.value = weightSource ? convertedWeight(weightSource.weight, weightSource.unit, unitSelect.value) : '';
    // A warm-up row and a reps target that is a range start with no reps.
    repsInput.value = weightSource?.reps ?? '';
    initialSetValues = setInputs.map(input => input.value);
    weightInput.setCustomValidity('');
    repsInput.setCustomValidity('');
    renderSteps();
    // Finishing an exercise needs a logged set; while a set is open for changes, Save or Cancel comes first.
    $('#finish-exercise').hidden = editing !== null || !current.sets.length;
    $('#add-set').hidden = editing !== null || hasEntry;
    $('#warmup-hint').hidden = editing !== null || !O.warmupHint(draft.exercises, draft.active);
    $('#entry-restored').hidden = !restoreEntry(entry, current);
    if (kept) restoreEntry(kept, current);
    justLogged = null;
    if (!opening) persistEntry();
  }

  async function updateSets(change, status) {
    const exercises = draft.exercises.map(exercise => {
      if (exercise.exerciseId !== draft.active) return exercise;
      const sets = [...exercise.sets];
      change(sets);
      return { ...exercise, sets };
    });
    if (await save({ ...draft, exercises })) {
      editing = null;
      render();
      announce(status);
      return true;
    }
    return false;
  }

  // ---------- the pop-ups (logger redesign, 2026-12-08) ----------
  // A Done exercise: everything about it, and its sets to change, add or delete right there. An Up next exercise: today's
  // target (or last time's sets and note when it has none) and Swap with current exercise. The open exercise: the ⋯
  // menu (guide, coach, swap, move, remove). A modal <dialog>: focus stays inside, Escape and the backdrop close it,
  // and focus goes back to what opened it.
  let sheetDismissTimer;
  // Set by an action that closes the pop-up and moves focus itself.
  let sheetHandsFocus = false;
  const closeSheet = () => {
    if (!sheet.open) return;
    sheetHandsFocus = true;
    sheet.close();
  };
  function openSheet(id, kind, event, opener) {
    if (saving) return;
    sheetOpener = opener ?? (event?.currentTarget instanceof HTMLElement ? event.currentTarget : document.activeElement);
    sheetView = { id, kind, edit: null };
    drawSheet();
    if (!sheet.open) {
      // As for the picker: the second tap of a double tap must not land on the backdrop and close it again.
      if ('closedBy' in sheet) {
        clearTimeout(sheetDismissTimer);
        sheet.closedBy = event?.detail ? 'closerequest' : 'any';
        if (event?.detail) sheetDismissTimer = setTimeout(() => { sheet.closedBy = 'any'; }, 500);
      }
      sheet.showModal();
    }
    guardTaps(event);
    $('#sheet-title')?.focus({ preventScroll: true });
  }
  const sheetButton = (label, run, className = 'button') => {
    const button = element('button', { className, type: 'button' }, label);
    button.addEventListener('click', run);
    return button;
  };
  const readOnlyRir = set => !isWorking(set) ? '–' : Number.isInteger(set.rir) ? (set.rir === 4 ? '4+' : String(set.rir)) : '–';
  // Every set of a past or planned list, read-only: Set | Weight × reps | Reps left.
  function readOnlyTable(sets, caption) {
    return element('table', { className: 'sheet-sets' }, element('caption', { className: 'logger-sr' }, caption),
      element('thead', {}, element('tr', {}, ...['Set', 'Weight × reps', 'Reps left'].map(text => element('th', { scope: 'col' }, text)))),
      element('tbody', {}, ...sets.map((set, index) => element('tr', {},
        element('th', { scope: 'row' }, isWorking(set) ? String(workingBefore(sets, index) + 1) : 'W'),
        element('td', {}, setLabel(set), ...(isWorking(set) ? [] : [element('small', {}, 'Warm-up')])), element('td', {}, readOnlyRir(set))))));
  }
  const noteCard = (title, text) => element('div', { className: 'sheet-note' }, element('span', {}, title), text);
  function lastTimeParts(item, withNotes) {
    const last = lastSession(item.exerciseId);
    if (!last) return [element('h3', {}, 'Last time'), element('p', { className: 'sheet-empty' }, 'No earlier sets for this exercise.')];
    return [element('h3', {}, 'Last time · ' + shortDate.format(new Date(last.date + 'T12:00:00'))), readOnlyTable(last.sets, 'Last time\'s sets'),
      ...(withNotes && last.note ? [noteCard('Your note', last.note)] : []), ...(withNotes && last.workoutNote ? [noteCard('Workout note', last.workoutNote)] : [])];
  }
  // Working sets, top weight and weight lifted (in your unit), for a Done exercise.
  function setStats(item) {
    const sets = item.sets.filter(isWorking);
    if (!sets.length) return [];
    const top = sets.reduce((best, set) => inPounds(set) > inPounds(best) ? set : best);
    const lifted = sets.reduce((total, set) => total + convertedWeight(set.weight, set.unit, unit) * set.reps, 0);
    const stat = (value, label) => element('div', { className: 'sheet-stat' }, element('strong', {}, value), element('span', {}, label));
    return [element('div', { className: 'sheet-stats' }, stat(String(sets.length), sets.length === 1 ? 'working set' : 'working sets'),
      stat(top.weight + ' ' + top.unit, 'top weight'), stat(Math.round(lifted).toLocaleString('en-US') + ' ' + unit, 'lifted'))];
  }

  // Today's sets of a Done or Up next exercise, each with Edit, and (on Done) + Add set. The set being changed shows
  // its fields in place, with the same checks as the table: a working set needs its reps-left rating.
  function sheetSetTable(item, canAdd) {
    const name = exerciseName(item.exerciseId);
    const best = bestIndex(liveBests, draft, item);
    const rows = item.sets.flatMap((set, index) => {
      const under = Array.isArray(item.repRange) && isWorking(set) && set.reps < item.repRange[0];
      const edit = sheetButton('Edit', () => { sheetView.edit = index; drawSheet(); sheet.querySelector('.sheet-editor input')?.focus(); }, 'button sheet-edit');
      edit.dataset.editIndex = String(index);
      edit.setAttribute('aria-label', 'Edit ' + setName(item.sets, index).toLowerCase() + ', ' + name);
      edit.disabled = sheetView.edit !== null;
      const row = element('tr', { className: index === best ? 'row-best' : '' },
        element('th', { scope: 'row' }, isWorking(set) ? String(workingBefore(item.sets, index) + 1) : 'W'),
        element('td', {}, setLabel(set), ...(isWorking(set) ? [] : [element('small', {}, 'Warm-up')]),
          ...(index === best ? [element('small', { className: 'set-best' }, 'New best')] : []), ...(under ? [element('small', {}, 'Under range')] : [])),
        element('td', {}, readOnlyRir(set)), element('td', { className: 'sheet-edit-cell' }, edit));
      return sheetView.edit === index ? [row, sheetEditorRow(item, index)] : [row];
    });
    if (sheetView.edit === 'new') rows.push(sheetEditorRow(item, 'new'));
    const table = element('table', { className: 'sheet-sets' }, element('caption', { className: 'logger-sr' }, 'Sets today, ' + name),
      element('thead', {}, element('tr', {}, ...['Set', 'Weight × reps', 'Reps left'].map(text => element('th', { scope: 'col' }, text)),
        element('th', { scope: 'col' }, element('span', { className: 'logger-sr' }, 'Change')))),
      element('tbody', {}, ...rows));
    const add = canAdd && sheetView.edit === null
      ? [sheetButton('+ Add set', () => { sheetView.edit = 'new'; drawSheet(); sheet.querySelector('.sheet-editor input')?.focus(); }, 'button sheet-add')] : [];
    add[0]?.setAttribute('aria-label', '+ Add set to ' + name);
    return element('div', { className: 'sheet-sets-wrap' }, table, ...add);
  }

  // The fields for one set in a pop-up. index: the set's place, or 'new'.
  function sheetEditorRow(item, index) {
    const name = exerciseName(item.exerciseId);
    const set = index === 'new' ? null : item.sets[index];
    // A new set starts on the last working set's numbers.
    const base = set ?? item.sets.filter(isWorking).at(-1) ?? item.sets.at(-1) ?? null;
    const label = index === 'new' ? 'New set' : setName(item.sets, index);
    const hiddenWords = ', ' + name + ' ' + label.toLowerCase();
    const weight = element('input', { id: 'sheet-weight', type: 'text', inputMode: 'decimal', autocomplete: 'off', value: base ? String(base.weight) : '' });
    const unitPick = element('select', { id: 'sheet-unit' }, element('option', { value: 'lb' }, 'lb'), element('option', { value: 'kg' }, 'kg'));
    unitPick.value = base?.unit ?? unit;
    const reps = element('input', { id: 'sheet-reps', type: 'number', inputMode: 'numeric', min: '1', step: '1', autocomplete: 'off', value: base ? String(base.reps) : '' });
    // Each field's name starts with its visible word, then says which exercise and set (as the editor's do).
    weight.setAttribute('aria-label', 'Weight' + hiddenWords);
    unitPick.setAttribute('aria-label', 'Weight unit' + hiddenWords);
    reps.setAttribute('aria-label', 'Reps' + hiddenWords);
    let warm = set?.warmup === true;
    let rir = set && Number.isInteger(set.rir) ? set.rir : null;
    const warmButton = sheetButton('Warm-up', () => { warm = !warm; draw(); }, 'button sheet-warmup');
    const chips = [0, 1, 2, 3, 4].map(value => {
      const chip = sheetButton(value === 4 ? '4+' : String(value), () => { rir = rir === value ? null : value; error.hidden = true; draw(); });
      chip.dataset.rir = String(value);
      if (value === 4) chip.setAttribute('aria-label', '4 or more');
      return chip;
    });
    const effort = element('fieldset', { className: 'set-effort' }, element('legend', {}, 'Reps left in the tank'), element('div', { className: 'effort-options' }, ...chips));
    const error = element('p', { className: 'edit-error', id: 'sheet-error' });
    error.hidden = true;
    const draw = () => {
      warmButton.setAttribute('aria-pressed', String(warm));
      effort.hidden = warm;
      chips.forEach(chip => chip.setAttribute('aria-pressed', String(Number(chip.dataset.rir) === rir)));
    };
    const back = () => {
      sheetView.edit = null;
      drawSheet();
      (sheet.querySelector(index === 'new' ? '.sheet-add' : '[data-edit-index="' + index + '"]') ?? $('#sheet-title')).focus();
    };
    const actions = [element('button', { className: 'button button-primary', type: 'submit' }, index === 'new' ? 'Add set' : 'Save'), sheetButton('Cancel', back, 'button button-quiet')];
    if (index !== 'new') {
      actions.push(sheetButton('Delete set', async () => {
        if (saving || !confirm('Delete this set?')) return;
        await saveSheetSet(item.exerciseId, index, null);
      }, 'button button-quiet'));
    }
    const editor = element('form', { className: 'sheet-editor', noValidate: true },
      element('p', { className: 'editor-title' }, index === 'new' ? 'New set' : 'Change ' + label.toLowerCase()),
      element('div', { className: 'editor-fields' },
        element('label', { htmlFor: 'sheet-weight' }, 'Weight'), weight,
        element('label', { htmlFor: 'sheet-unit', className: 'logger-sr' }, 'Weight unit'), unitPick,
        element('label', { htmlFor: 'sheet-reps' }, 'Reps'), reps),
      warmButton, effort, error, element('div', { className: 'edit-actions' }, ...actions));
    [weight, reps].forEach(field => field.addEventListener('input', () => { field.removeAttribute('aria-invalid'); error.hidden = true; }));
    editor.addEventListener('submit', async event => {
      event.preventDefault();
      if (saving) return;
      const read = O.readTypedSet({ weight: weight.value, reps: reps.valueAsNumber, unit: unitPick.value, warmup: warm, rir, needRating: true }, workoutStorage.validSet);
      if (read.field) {
        const field = read.field === 'reps' ? reps : read.field === 'rir' ? chips[0] : weight;
        if (read.field !== 'rir') {
          field.setAttribute('aria-invalid', 'true');
          field.setAttribute('aria-describedby', 'sheet-error');
        }
        error.textContent = read.message;
        error.hidden = false;
        announce(read.message);
        field.focus();
        return;
      }
      await saveSheetSet(item.exerciseId, index === 'new' ? null : index, read.set);
    });
    draw();
    return element('tr', { className: 'sheet-editor-row' }, element('td', { colSpan: 4 }, editor));
  }

  // Saves a set changed in a pop-up (set null deletes it). The table of the open exercise keeps what is typed in it.
  async function saveSheetSet(id, index, set) {
    const exercises = O.changeSet(draft.exercises, id, index, set);
    if (!await save({ ...draft, exercises: O.ordered(exercises, draft.active) })) return;
    const item = findItem(id);
    const at = index === null ? item.sets.length - 1 : index;
    sheetView = sheetView && { ...sheetView, edit: null };
    render({ keepTyped: true });
    drawSheet();
    const best = set && item && bestIndex(liveBests, draft, item) === at ? ' A new personal best.' : '';
    announce((set ? (index === null ? 'Set added. ' : 'Set saved. ') + setLabel(set) + '.' : 'Set deleted.') + best);
    if (sheet.open) (sheet.querySelector(set ? '[data-edit-index="' + at + '"]' : '.sheet-add, .sheet-edit') ?? $('#sheet-title')).focus();
  }

  function targetTable(item) {
    const rows = [];
    for (let number = workingCount(item) + 1; number <= item.plannedSets; number++) {
      const target = item.targets[number - 1] ?? item.targets.at(-1);
      rows.push(element('tr', {}, element('th', { scope: 'row' }, String(number)),
        element('td', {}, targetWeightText(item, target) || 'You pick'), element('td', {}, target ? String(target.reps) : rangeText(item.repRange))));
    }
    return element('table', { className: 'sheet-sets' }, element('caption', { className: 'logger-sr' }, 'Today\'s target'),
      element('thead', {}, element('tr', {}, ...['Set', 'Weight', 'Reps'].map(text => element('th', { scope: 'col' }, text)))), element('tbody', {}, ...rows));
  }

  // The ⋯ menu of the open exercise: its picture and tags, the guide, the coach's target, Swap exercise.
  function menuParts(item) {
    const name = exerciseName(item.exerciseId);
    const info = names.get(item.exerciseId);
    const parts = [];
    if (info) parts.push(element('div', { className: 'sheet-figure' }, element('img', { src: info.image, alt: '', width: 72, height: 72, loading: 'lazy' }), element('div', {}, ...exerciseTags(info, name))));
    if (item.plannedSets) parts.push(element('p', { className: 'sheet-line' }, 'Today: ' + plural(item.plannedSets, 'set') + ' · ' + rangeText(item.repRange) + '.' + (item.targetNote ? ' ' + item.targetNote : '')));
    if (hasProfile(item.exerciseId)) {
      const guide = element('a', { className: 'button sheet-link', href: item.exerciseId + '.html' }, 'View exercise guide');
      guide.setAttribute('aria-label', 'View exercise guide for ' + name);
      parts.push(guide);
    }
    if (C && item.coach?.changed && ['coach', 'rule-chosen'].includes(item.targetSource) && !item.sets.some(isWorking)) parts.push(coachBlock(item));
    if (swappable(item)) {
      parts.push(sheetButton('Swap exercise', event => {
        closeSheet();
        startSwap(item.exerciseId, event);
      }, 'button swap-exercise'));
    }
    return parts;
  }

  // Swap with current exercise (or Start this exercise), Move up, Move down, Remove from workout and Close.
  function sheetActions(item, kind) {
    const can = O.moves(draft.exercises, draft.active, item.exerciseId);
    const list = [];
    if (kind === 'next') {
      list.push(sheetButton(draft.active ? 'Swap with current exercise' : 'Start this exercise',
        event => switchCurrent(item.exerciseId, () => O.switchTo(draft.exercises, draft.active, item.exerciseId), event), 'button button-primary sheet-switch'));
    }
    // Only the moves this exercise can make. While one of its sets is open for changes they wait (a move would redraw
    // the pop-up and lose what is typed), as Edit and + Add set do.
    for (const [label, direction] of [['Move up', -1], ['Move down', 1]]) {
      if (!can[direction < 0 ? 'up' : 'down']) continue;
      const button = sheetButton(label, event => moveExercise(item.exerciseId, direction, event));
      button.dataset.move = String(direction);
      button.disabled = sheetView.edit !== null;
      list.push(button);
    }
    list.push(sheetButton('Remove from workout', event => removeExercise(item.exerciseId, event), 'button button-quiet sheet-remove'));
    return element('div', { className: 'sheet-actions' }, ...list);
  }

  function drawSheet() {
    const item = sheetView && findItem(sheetView.id);
    if (!item) {
      if (sheet.open) sheet.close();
      return;
    }
    const { done, now } = O.groups(draft.exercises, draft.active);
    const kind = item === now ? 'menu' : done.includes(item) ? 'done' : 'next';
    const close = sheetButton(hidden(element('span', {}, '✕')), () => sheet.close(), 'button sheet-close');
    close.setAttribute('aria-label', 'Close');
    const sub = kind === 'done' ? 'Done · ' + doneSummary(item)
      : kind === 'next' ? 'Up next · ' + (item.plannedSets ? 'in today\'s program' : 'added by you')
        : 'Now · ' + (item.sets.length ? plural(item.sets.length, 'set') + ' logged' : 'nothing logged yet');
    const parts = [element('header', { className: 'sheet-head' },
      element('div', { className: 'ex-info' }, element('h2', { id: 'sheet-title', tabIndex: -1 }, nameLink(item.exerciseId)), element('p', {}, sub)), close)];
    if (kind === 'done') {
      parts.push(...setStats(item), element('h3', {}, 'Sets today'), sheetSetTable(item, true), sheetNote(item), ...lastTimeParts(item, false));
    } else if (kind === 'next') {
      if (item.sets.length) parts.push(element('h3', {}, 'Sets today'), sheetSetTable(item, false));
      // Today's target when it has one; otherwise last time's sets and note.
      if (item.plannedSets && item.targets?.length && workingCount(item) < item.plannedSets) {
        parts.push(element('h3', {}, 'Today\'s target'), targetTable(item), ...(item.targetNote ? [element('p', { className: 'sheet-line' }, item.targetNote)] : []));
      } else parts.push(...lastTimeParts(item, true));
    } else parts.push(...menuParts(item));
    parts.push(sheetActions(item, kind));
    sheet.replaceChildren(element('div', { className: 'sheet-body' }, ...parts));
  }

  // A Done exercise's note, changed in its pop-up (it can't come back to Now). Saved with its own button.
  function sheetNote(item) {
    const name = exerciseName(item.exerciseId);
    const input = element('input', { id: 'sheet-note', type: 'text', maxLength: 140, autocomplete: 'off', enterKeyHint: 'done', value: typeof item.note === 'string' ? item.note : '',
      placeholder: 'e.g. Seat on 4, wide grip' });
    const saveNote = async () => {
      if (saving) return;
      const text = input.value;
      if (workoutStorage.cleanNote(text) === workoutStorage.cleanNote(item.note)) return;
      const exercises = draft.exercises.map(exercise => exercise.exerciseId === item.exerciseId ? workoutStorage.withExerciseNote(exercise, text) : exercise);
      if (!await save({ ...draft, exercises })) return;
      render({ keepTyped: true });
      drawSheet();
      announce('Note saved.');
      $('#sheet-note')?.focus();
    };
    input.addEventListener('keydown', event => {
      if (event.key !== 'Enter') return;
      event.preventDefault();
      saveNote();
    });
    const button = sheetButton('Save note', saveNote, 'button sheet-note-save');
    button.setAttribute('aria-label', 'Save note on ' + name);
    return element('div', { className: 'sheet-note-field' }, element('label', { htmlFor: 'sheet-note' }, 'Your note on this exercise ', element('span', {}, '(optional)')),
      element('div', { className: 'sheet-note-row' }, input, button));
  }

  // A save that failed while a pop-up is open: the page's message is behind the pop-up, so it says it too, at its top.
  function sheetAlert(message, reload) {
    const body = sheet.querySelector('.sheet-body');
    if (!body) return;
    body.querySelector('.sheet-alert')?.remove();
    const alert = element('div', { className: 'sheet-alert' }, element('p', { role: 'alert' }, message));
    if (reload) alert.append(sheetButton('Reload page', reloadFresh));
    body.prepend(alert);
    alert.scrollIntoView({ block: 'nearest' });
  }

  // After another exercise opened (Finish exercise, or a swap or move that finished one): focus on it, and the screen
  // shows the finished Done box and the banner above it when they fit, else the banner.
  function focusOpened(id, finished) {
    focusForm(finished ? [boxFor(finished), $('#finish-banner')] : [$('#finish-banner')]);
    const question = boxFor(id)?.querySelector('.exercise-question button, .exercise-fix a');
    question?.focus({ preventScroll: true });
  }

  // The logger's own yes-or-no question (no browser confirm). Gives true for yes. Escape and Cancel give false.
  function askConfirm({ title, text, yes }) {
    const dialog = $('#logger-confirm');
    return new Promise(resolve => {
      let answer = false;
      $('#confirm-title').textContent = title;
      $('#confirm-text').textContent = text;
      $('#confirm-yes').textContent = yes;
      const before = document.activeElement;
      const onYes = () => {
        answer = true;
        dialog.close();
      };
      const onNo = () => dialog.close();
      const onClose = () => {
        $('#confirm-yes').removeEventListener('click', onYes);
        $('#confirm-no').removeEventListener('click', onNo);
        dialog.removeEventListener('close', onClose);
        if (!answer && before?.isConnected) before.focus({ preventScroll: true });
        resolve(answer);
      };
      $('#confirm-yes').addEventListener('click', onYes);
      $('#confirm-no').addEventListener('click', onNo);
      dialog.addEventListener('close', onClose);
      dialog.showModal();
      $('#confirm-no').focus();
    });
  }

  // Another exercise becomes the open one (Swap with current exercise, Start this exercise, or a move across the open
  // one). An open exercise with sets in but not every planned one asks first; yes finishes it with its sets as they are,
  // and they can still be changed from its Done pop-up (the owner's direction, 2026-12-08). make() gives loggerOrder's
  // { exercises, active, left } from the draft as it then is.
  async function switchCurrent(toId, make, event) {
    if (saving) return;
    const current = draft.active ? findItem(draft.active) : null;
    // A required rating comes first, as for Finish exercise.
    if (current && effortOwed()) return;
    const typed = hasUnsavedSet();
    const inProgress = O.inProgress(current);
    if (inProgress || typed) {
      const name = current ? exerciseName(current.exerciseId) : '';
      const yes = await askConfirm({
        title: inProgress ? 'You have a current exercise in progress.' : 'You typed a set you did not log.',
        text: 'Do you want to do this?' + (inProgress ? ' ' + name + ' will be finished with its ' + plural(current.sets.length, 'logged set') +
          (current.sets.length === 1 ? ' as it is. You can still change it from Done.' : ' as they are. You can still change them from Done.') : '') + (typed ? ' The set you typed but did not log will be discarded.' : ''),
        yes: inProgress ? 'Yes, finish ' + name : 'Yes, discard it',
      });
      if (!yes || saving) return;
    }
    const result = make();
    if (!result) return;
    if (!await save({ ...draft, exercises: result.exercises, active: result.active })) return;
    editing = null;
    extraRowFor = null;
    nudge = null;
    const left = result.left && findItem(result.left);
    if (left?.done) {
      finishedId = left.exerciseId;
      justFinished = left.exerciseId;
    }
    // Seen as well as said: the banner, and the finished box's check, kept in view (as after Finish exercise).
    finishBanner = left?.done ? exerciseName(left.exerciseId) + ' done. Now: ' + exerciseName(result.active) : null;
    closeSheet();
    render();
    announce((left?.done ? exerciseName(left.exerciseId) + ' done. ' : '') + 'Now: ' + exerciseName(result.active) + '.');
    focusOpened(result.active, left?.done ? left.exerciseId : null);
    guardTaps(event);
  }

  // Move up and Move down. Within Done or within Up next only the order changes; a move across the open exercise
  // changes which one is open, as Swap with current exercise does.
  async function moveExercise(id, direction, event) {
    if (saving) return;
    const how = O.moves(draft.exercises, draft.active, id)[direction < 0 ? 'up' : 'down'];
    if (!how) return;
    if (how === 'switch') return switchCurrent(id, () => O.move(draft.exercises, draft.active, id, direction), event);
    const result = O.move(draft.exercises, draft.active, id, direction);
    if (!result || !await save({ ...draft, exercises: result.exercises })) return;
    render({ keepTyped: true });
    if (sheet.open) drawSheet();
    announce(exerciseName(id) + ' moved ' + (direction < 0 ? 'up.' : 'down.'));
    const again = sheet.querySelector('[data-move="' + direction + '"]');
    (again && !again.disabled ? again : sheet.querySelector('[data-move]:not(:disabled)') ?? $('#sheet-title'))?.focus();
  }

  // Remove from workout, from any exercise's pop-up. The open one hands its place to the first of Up next.
  async function removeExercise(id, event) {
    if (saving) return;
    const item = findItem(id);
    if (!item) return;
    const name = exerciseName(id);
    const isCurrent = id === draft.active;
    if (item.sets.length ? !confirm('Remove ' + name + ' and its logged sets?') : isCurrent && !confirmDiscardSet()) return;
    const { next } = O.groups(draft.exercises, draft.active);
    const active = isCurrent ? next[0]?.exerciseId ?? null : draft.active;
    const exercises = O.ordered(draft.exercises.filter(exercise => exercise !== item), active);
    if (!await save({ ...draft, exercises, active })) return;
    if (isCurrent) {
      editing = null;
      extraRowFor = null;
    }
    closeSheet();
    render({ keepTyped: !isCurrent });
    announce(name + ' removed.');
    if (draft.active) focusForm();
    else if (exercises.length) $('#next-title').focus({ preventScroll: true });
    else $('#workout-empty [data-pick]').focus();
    guardTaps(event);
  }

  function pickerGroup(title, exercises) {
    const list = element('ul', {});
    for (const exercise of exercises) {
      const detail = element('span', {}, exercise.name, element('small', {}, exercise.muscles || ''));
      const pick = element('button', { className: 'button picker-item', type: 'button' },
        element('img', { src: exercise.image, alt: '', loading: 'lazy' }), detail, element('span', {}, '+'));
      pick.lastElementChild.setAttribute('aria-hidden', 'true');
      pick.addEventListener('click', async event => {
        if (swap && !swap.toId) {
          // The swap is made on the card, where it asks: just this workout, or the whole split.
          swap = { ...swap, toId: exercise.id };
          picker.close();
          render();
          $('.exercise-swap')?.scrollIntoView({ block: 'nearest' });
          $('.exercise-swap button')?.focus({ preventScroll: true });
          guardTaps(event);
          return;
        }
        if (saving) return;
        // With an exercise open, the new one waits in Up next and what is typed in the table stays.
        const opens = !draft.active;
        if (await save(withExercise(draft, exercise.id))) {
          picker.close();
          render({ keepTyped: !opens });
          if (opens) focusForm();
          else {
            announce(exercise.name + ' added to Up next.');
            boxFor(exercise.id)?.querySelector('.ex-open')?.focus({ preventScroll: true });
            boxFor(exercise.id)?.scrollIntoView({ block: 'nearest' });
          }
          guardTaps(event); // A quick second tap would land on the new box under the finger.
        } else {
          picker.close();
          $('#logger-error').scrollIntoView({ block: 'nearest' });
        }
      });
      list.append(element('li', {}, pick));
    }
    return [element('h3', {}, title), list];
  }

  // The library's own search (exercise-search.js): the name, file name, equipment and every tag (primary, secondary,
  // joint action), with gym nicknames such as "ohp" or "bss". Each exercise's labels are made once.
  const searchLabels = new Map();
  function labelsOf(exercise) {
    if (!searchLabels.has(exercise.id)) {
      const tags = exercise.tags?.map(tag => tag.label) ?? [exercise.muscles ?? ''];
      searchLabels.set(exercise.id, S.labels({ name: exercise.name, id: exercise.id, equipment: E?.labels?.[E.of(exercise.name)], tags }));
    }
    return searchLabels.get(exercise.id);
  }
  // Without the shared search (an old cached copy), every typed word has to be in the name or a tag, as before.
  const found = (exercise, query) => S ? S.matches(query, labelsOf(exercise))
    : query.toLowerCase().split(/\s+/).every(word => (exercise.name + ' ' + (exercise.tags?.map(tag => tag.label).join(' ') ?? '')).toLowerCase().includes(word));

  function renderPicker() {
    const results = $('#picker-results');
    const query = search.value.trim().toLowerCase();
    const inWorkout = new Set(draft.exercises.map(exercise => exercise.exerciseId));
    const available = catalog.filter(exercise => !inWorkout.has(exercise.id) && found(exercise, query));
    if (swap && !swap.toId) {
      const isMain = tag => tag.key.startsWith('muscle-group:') && tag.muscleRole !== 'secondary';
      const mains = new Set((names.get(swap.fromId)?.tags ?? []).filter(isMain).map(tag => tag.key));
      const fits = exercise => (exercise.tags ?? []).some(tag => isMain(tag) && mains.has(tag.key));
      const same = available.filter(fits);
      // A stall suggests another exercise for the same main muscle (decided 2026-11-25), so only those are listed
      // when the library has any. The Swap exercise button lists everything.
      const onlySame = swap.stall && catalog.some(exercise => !inWorkout.has(exercise.id) && fits(exercise));
      const others = onlySame ? [] : available.filter(exercise => !same.includes(exercise));
      results.replaceChildren(...(same.length ? pickerGroup('Same main muscle', same) : []),
        ...(others.length ? pickerGroup(same.length ? 'Other exercises' : 'Exercise library', others) : []));
      if (!same.length && !others.length) results.append(element('p', { className: 'picker-empty' }, 'No exercises match your search.'));
      results.scrollTop = 0;
      return;
    }
    const recent = new Set();
    if (!query) {
      for (const workout of [...workouts].reverse()) {
        for (const exercise of workout.exercises) recent.add(exercise.exerciseId);
        if ([...recent].filter(id => !inWorkout.has(id)).length >= 4) break;
      }
    }
    const recentMatches = [...recent].map(id => available.find(exercise => exercise.id === id)).filter(Boolean).slice(0, 4);
    const recentIds = new Set(recentMatches.map(exercise => exercise.id));
    const otherMatches = available.filter(exercise => !recentIds.has(exercise.id));
    results.replaceChildren(
      ...(recentMatches.length ? pickerGroup('Recent exercises', recentMatches) : []),
      ...(otherMatches.length ? pickerGroup(query ? 'Search results' : 'Exercise library', otherMatches) : []),
    );
    if (!available.length) {
      results.append(element('p', { className: 'picker-empty' }, query ? 'No exercises match your search.' : 'All library exercises are in this workout.'));
    }
    results.scrollTop = 0;
  }

  // Opens the picker: to add an exercise, or (while a swap waits for its exercise) to choose the one to swap in.
  // event: the tap that opened it.
  function openPicker(event) {
    if (saving) return;
    $('#picker-title').textContent = swap && !swap.toId ? 'Swap ' + exerciseName(swap.fromId) + ': choose another' : 'Add exercise';
    search.value = '';
    clearTimeout(pickerCountTimer);
    $('#picker-status').textContent = '';
    pickerOpener = event?.currentTarget instanceof HTMLElement ? event.currentTarget
      : document.activeElement !== document.body ? document.activeElement : null;
    renderPicker();
    // The second tap of a double tap would pick whatever item opened under the finger, or
    // light-dismiss the picker from its backdrop, so hold off both briefly (Escape still closes it).
    if ('closedBy' in picker) {
      clearTimeout(lightDismissTimer);
      picker.closedBy = event?.detail ? 'closerequest' : 'any';
      if (event?.detail) lightDismissTimer = setTimeout(() => { picker.closedBy = 'any'; }, 500);
    }
    picker.showModal();
    guardTaps(event);
    (matchMedia('(pointer: coarse), (max-width: 600px)').matches ? $('#picker-title') : search).focus();
  }

  // The weight buttons move by the exercise's own jump, when it has one in the unit shown. An exercise your program
  // doesn't have (a free workout) moves by the jump for its equipment. See equipment.js loggerJump.
  function weightJump() {
    const item = draft.exercises.find(exercise => exercise.exerciseId === draft.active);
    const step = item?.plan ? item.plan.step : program?.exercises?.[draft.active]?.step;
    const known = Boolean(item?.plan) || Object.hasOwn(program?.exercises ?? {}, draft.active);
    try {
      return E.loggerJump({ step, known, name: exerciseName(draft.active), unit: unitSelect.value, program });
    } catch {
      return step && step.unit === unitSelect.value && step.value > 0 ? step.value : unitSelect.value === 'kg' ? 2.5 : 5;
    }
  }

  // Focus options are the library sidebar's muscle groups, in the same sections and order.
  function renderFocusOptions() {
    const muscles = new Map();
    for (const exercise of catalog) {
      for (const tag of exercise.tags ?? []) {
        if (tag.key.startsWith('muscle-group:')) muscles.set(tag.key.slice('muscle-group:'.length), tag);
      }
    }
    const sorted = [...muscles].sort((a, b) => a[1].label.localeCompare(b[1].label));
    sorted.forEach(([id, tag]) => focusLabels.set(id, tag.label));
    const sections = catalog.sections?.length ? catalog.sections
      : ['lower-body', 'upper-body', 'arms', 'core'].map(id => ({ id, label: titleCase(id).replace(' B', ' b') }));
    const groups = sections.filter(section => section.id !== 'movement-action').flatMap(section => {
      const options = sorted.filter(([, tag]) => (tag.section ?? window.exerciseTagSection?.(tag.key)) === section.id);
      if (!options.length) return [];
      const title = element('p', { className: 'focus-group-title', id: 'focus-' + section.id }, section.label);
      const list = element('div', { className: 'focus-options' }, ...options.map(([id, tag]) =>
        element('label', { className: 'focus-option' },
          element('input', { name: 'focus', type: 'checkbox', value: id }), element('span', {}, tag.label))));
      list.setAttribute('role', 'group');
      list.setAttribute('aria-labelledby', title.id);
      return [element('div', { className: 'focus-group' }, title, list)];
    });
    $('#focus-groups').replaceChildren(...groups);
    $('.setup-focus').hidden = !groups.length;
  }

  function renderWorkoutHeading(workout) {
    const name = workout.name || 'Workout';
    heading.textContent = name;
    document.title = name + ' · Workout Optimizer';
    const date = $('#workout-date');
    date.textContent = dateFormat.format(new Date(workout.date + 'T12:00:00'));
    date.hidden = false;
    const focus = $('#workout-focus');
    const ids = Array.isArray(workout.focusTags) ? workout.focusTags.filter(id => typeof id === 'string' && id) : [];
    focus.replaceChildren(...ids.map(id => element('li', {}, element('span', {}, focusLabel(id)))));
    focus.hidden = !ids.length;
  }

  function openLogger() {
    setup.hidden = true;
    $('#setup-exercise').hidden = true;
    $('#discard-workout').hidden = false;
    $('#logger').hidden = false;
    renderWorkoutHeading(draft);
    // An empty workout not yet saved has no clock until its first exercise (it starts then).
    if (draftUnsaved) stopClock(); else startClock(draft);
    const { snapshot, entry } = draftUnsaved ? { snapshot: null, entry: null } : workoutStorage.readDraftEntry(draft);
    entrySnapshot = snapshot;
    const note = entry?.note ?? draft.note;
    $('#workout-note').value = typeof note === 'string' ? note.slice(0, 500) : '';
    const set = entry?.set;
    const current = draft.exercises.find(exercise => exercise.exerciseId === draft.active);
    if (set?.exerciseId === current?.exerciseId && Number.isInteger(set?.editing) && current.sets[set.editing]) editing = set.editing;
    // A set typed past the planned ones (after + Add set) gets its row back.
    else if (set && set.exerciseId === current?.exerciseId && O.complete(current)) extraRowFor = current.exerciseId;
    // The workout's name and muscle focus, optional fields in the workout itself (2026-12-08: no setup step first).
    nameInput.value = typeof draft.name === 'string' && draft.name !== 'Workout' ? draft.name : '';
    const focusTags = Array.isArray(draft.focusTags) ? draft.focusTags : [];
    document.querySelectorAll('#focus-groups input[name=focus]').forEach(box => { box.checked = focusTags.includes(box.value); });
    // A name or focus typed but not yet saved with the workout comes back after a reload.
    const details = entry?.details;
    if (typeof details?.name === 'string') nameInput.value = details.name === 'Workout' ? '' : details.name.slice(0, 80);
    if (Array.isArray(details?.focusTags)) document.querySelectorAll('#focus-groups input[name=focus]').forEach(box => { box.checked = details.focusTags.includes(box.value); });
    if (details) renderWorkoutHeading(withDetails(draft));
    // The rest timer and its lengths, as saved on this device.
    try { if (R) rest = R.load(localStorage); } catch { /* no timer */ }
    render({ opening: true, entry: set });
    // A note typed on the open exercise but not saved before the page closed comes back.
    const typed = entry?.exerciseNote;
    if (current && typed?.exerciseId === current.exerciseId && typeof typed.text === 'string') {
      noteInput.value = typed.text.slice(0, 140);
      renderNoteBox();
    }
    if (set && !$('#entry-restored').hidden) announce('Unlogged set restored.');
    if (!catalog.length && $('#logger-error').hidden) showError(catalogError, !fromDisk);
  }

  async function startCustomWorkout(exerciseId, name = 'Workout', focusTags = [], openFirstPicker = false) {
    const workout = {
      id: newId(), date: localDate(), name, focusTags, startedAt: new Date().toISOString(), exercises: [], active: null,
    };
    if (exerciseId) {
      if (!await save(withExercise(workout, exerciseId))) return false;
    } else {
      // Held in memory: saved with its first exercise (save()), so opening the logger and leaving saves nothing.
      draft = workout;
      draftUnsaved = true;
    }
    history.replaceState(null, '', 'workout.html');
    openLogger();
    if (exerciseId) focusForm();
    else if (openFirstPicker) {
      $('#workout-empty [data-pick]').focus();
      openPicker();
    } else heading.focus();
    return true;
  }

  // The fallback start screen (the library didn't load, or a program day link is out of date).
  function bindSetup(exerciseId) {
    const context = $('#setup-exercise');
    if (exerciseId) {
      context.textContent = 'Start your workout to log ' + exerciseName(exerciseId) + '.';
      context.hidden = false;
    }
    setup.addEventListener('submit', async event => {
      event.preventDefault();
      if (!catalog.length || saving) return;
      await startCustomWorkout(exerciseId, 'Workout', [], !exerciseId);
    });
    setup.querySelector('[type=submit]').disabled = !catalog.length;
  }

  // celebrate: animate the completion screen (only right after Finish workout, not for a saved summary link).
  function showSummary(workout, celebrate = false) {
    $('#discard-workout').hidden = true;
    $('#logger').hidden = true;
    labelPlus();
    const summary = $('#workout-summary');
    summary.classList.toggle('celebrate', celebrate);
    summary.hidden = false;
    showError(''); // Notices about adding exercises don't apply to a finished workout.
    stopClock();
    stopRest();   // No rest timer once a workout is finished.
    renderWorkoutHeading(workout);
    const duration = Date.parse(workout.finishedAt) - startTime(workout);
    $('#summary-totals').textContent = totals(workout) +
      (duration >= 0 && duration <= MAX_CLOCK_MS ? ' · ' + formatElapsed(duration) + ' workout time' : '');
    $('#summary-note').textContent = workout.note ? 'Note: ' + workout.note : '';
    $('#summary-note').hidden = !workout.note;
    const bests = bestsFor(workout);
    // A checklist: each finished exercise gets a check, ticked off in turn when celebrating.
    $('#summary-exercises').replaceChildren(...workout.exercises.map((exercise, index) => {
      const name = exerciseName(exercise.exerciseId);
      // The chevron is decoration, kept out of the link's name on every iOS version.
      const chevron = element('span', { className: 'summary-chevron' }, ' ›');
      chevron.setAttribute('aria-hidden', 'true');
      const title = element('h3', {}, hasProfile(exercise.exerciseId)
        ? element('a', { href: exercise.exerciseId + '.html#history' }, name, chevron)
        : name);
      const check = element('span', { className: 'summary-check' });
      check.setAttribute('aria-hidden', 'true');
      const note = typeof exercise.note === 'string' && exercise.note ? [element('p', { className: 'exercise-card-note' }, 'Note: ' + exercise.note)] : [];
      const item = element('li', { className: 'summary-exercise' }, check,
        element('div', {}, ...exerciseTags(names.get(exercise.exerciseId), name), title, ...note,
          element('ul', { className: 'set-cards' }, ...setCards(exercise.sets, exercise.repRange, bestIndex(bests, workout, exercise)))));
      item.style.setProperty('--i', Math.min(index, 8)); // Animation order, capped so long lists don't drag.
      return item;
    }));
    $('#edit-workout').onclick = () => openEdit(workout);
    $('#delete-workout').onclick = () => deleteFinished(workout);
  }

  // ---------- editing and deleting a finished workout (added 2026-11-28) ----------
  // The summary page is the one place a finished workout is changed. workout-edit.js draws the editor.
  function openEdit(shown) {
    // The editor starts from what is saved now, as every page reads it, so a save can tell if another tab changed it.
    let workout = null;
    try { workout = workoutStorage.readWorkouts().find(saved => saved.id === shown.id) ?? null; } catch { /* below */ }
    if (!workout) {
      alert('This workout is no longer saved in this browser. It may have been deleted in another tab.');
      return;
    }
    $('#workout-summary').hidden = true;
    window.workoutEdit.open({
      form: $('#workout-edit'), workout, name: exerciseName,
      onSaved: updated => {
        workouts = workouts.map(saved => saved.id === updated.id ? updated : saved);
        showSummary(updated);
        announce('Changes saved.');
        $('#summary-title').focus();
      },
      onCancel: () => {
        $('#workout-summary').hidden = false;
        $('#edit-workout').focus();
      },
    });
  }

  async function deleteFinished(workout) {
    let current = null;
    try { current = workoutStorage.readProgram(); } catch { /* no program */ }
    const flexible = current?.schedule === 'flexible' && (workout.programId ?? null) === (current.id ?? null);
    if (!confirm(window.workoutEdit.deleteText(workout, dateFormat.format(new Date(workout.date + 'T12:00:00')), flexible))) return;
    let deleted = false;
    try {
      // On your own schedule the skips after it move down one turn, so its turn comes back (program.js afterDelete).
      deleted = await workoutStorage.deleteWorkout(workout.id, { reprogram: (saved, all) => P.afterDelete(saved, all, workout.id) });
    } catch {
      announce('The workout could not be deleted. Nothing was changed.');
      alert('The workout could not be deleted. This browser may be out of space. Nothing was changed.');
      return;
    }
    workouts = workouts.filter(saved => saved.id !== workout.id);
    $('#workout-summary').hidden = true;
    $('#workout-deleted').hidden = false;
    $('#workout-deleted p').textContent = deleted ? 'It no longer counts in your history, stats or personal bests.'
      : 'It was already deleted, perhaps in another tab.';
    $('#workout-focus').hidden = true;
    document.title = 'Workout deleted · Workout Optimizer';
    history.replaceState(null, '', 'workout.html');
    $('#deleted-title').focus();
  }

  function bindLogger() {
    // Only interrupt navigation if this browser could not preserve the entry.
    document.addEventListener('click', event => {
      const link = event.target.closest('a[href]');
      // In-page anchors (the skip link) don't leave the page.
      if (!link || link.getAttribute('href').startsWith('#') || link.target === '_blank' || event.defaultPrevented ||
        event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      if (!entrySaved && !confirmLeave()) {
        event.preventDefault();
        return;
      }
      // beforeunload fires as the navigation starts; if it never does (cancelled), re-arm the warning.
      leaving = true;
      setTimeout(() => { leaving = false; }, 1500);
    });
    window.addEventListener('pageshow', () => { leaving = false; });
    // While the tap guard is on (see guardTaps), swallow pointer presses and clicks. Cancelling the
    // press also keeps it from moving focus (a label would focus its input and open the keyboard).
    let pressIgnored = false;
    const ignoreTap = event => {
      const guarded = performance.now() < tapGuard.until &&
        Math.hypot(event.clientX - tapGuard.x, event.clientY - tapGuard.y) < 48;
      // A press caught by the guard keeps its click caught, even if the finger lifts after the window.
      if (event.type === 'pointerdown') pressIgnored = guarded;
      const ignore = event.type === 'click' ? event.detail > 0 && (guarded || pressIgnored) : guarded;
      if (event.type === 'click') pressIgnored = false;
      if (ignore) {
        event.preventDefault();
        event.stopPropagation();
      }
    };
    ['pointerdown', 'mousedown', 'click'].forEach(type => document.addEventListener(type, ignoreTap, true));
    // Escape (or a backdrop tap) dismissed the picker on purpose, so the next tap is deliberate too.
    picker.addEventListener('cancel', () => { tapGuard.until = -Infinity; });
    // Tapping the dimmed backdrop closes the picker. Browsers with closedby="any" do this natively;
    // elsewhere, close only when the press both started and ended outside the dialog box.
    if (!('closedBy' in HTMLDialogElement.prototype)) {
      const outside = event => {
        const box = picker.getBoundingClientRect();
        return event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom;
      };
      let pressedOutside = false;
      picker.addEventListener('pointerdown', event => { pressedOutside = event.target === picker && outside(event); });
      picker.addEventListener('click', event => {
        if (pressedOutside && event.target === picker && outside(event)) picker.close();
        pressedOutside = false;
      });
    }
    picker.addEventListener('close', () => {
      if (swap && !swap.toId) swap = null;
      // Closed without a choice: focus goes back to the button that opened it. A tap on an iPhone doesn't focus that
      // button, so without this focus would be left on the page itself.
      const lost = document.activeElement === document.body || picker.contains(document.activeElement);
      if (lost && pickerOpener?.isConnected && !pickerOpener.closest('[hidden]')) pickerOpener.focus({ preventScroll: true });
      else if (lost) ($('#now-title') ?? heading).focus({ preventScroll: true });
      pickerOpener = null;
    });
    // The pop-up: Escape (or a backdrop tap) is on purpose, as for the picker. The backdrop closes it where the browser
    // has no closedby="any".
    sheet.addEventListener('cancel', () => { tapGuard.until = -Infinity; });
    if (!('closedBy' in HTMLDialogElement.prototype)) {
      const outside = event => {
        const box = sheet.getBoundingClientRect();
        return event.clientX < box.left || event.clientX > box.right || event.clientY < box.top || event.clientY > box.bottom;
      };
      let pressedOutside = false;
      sheet.addEventListener('pointerdown', event => { pressedOutside = event.target === sheet && outside(event); });
      sheet.addEventListener('click', event => {
        if (pressedOutside && event.target === sheet && outside(event)) sheet.close();
        pressedOutside = false;
      });
    }
    // Closed: focus goes back to what opened it, or to the same exercise's box when that was drawn again.
    sheet.addEventListener('close', () => {
      const view = sheetView;
      sheetView = null;
      sheet.replaceChildren();
      // An action that closed it (a swap, a removal) has put focus where it belongs already.
      const handled = sheetHandsFocus;
      sheetHandsFocus = false;
      const back = sheetOpener?.isConnected && !sheetOpener.closest('[hidden]') ? sheetOpener
        : view && boxFor(view.id)?.querySelector(view.kind === 'menu' ? '.now-more' : '.ex-open');
      sheetOpener = null;
      if (!handled) (back ?? $('#now-title') ?? heading).focus({ preventScroll: true });
    });
    document.querySelectorAll('[data-pick]').forEach(button => button.addEventListener('click', openPicker));
    $('#add-set').addEventListener('click', event => {
      if (saving || !draft.active) return;
      extraRowFor = draft.active;
      render({ keepTyped: true });
      weightInput.focus({ preventScroll: true });
      $('#set-rows .row-entry')?.scrollIntoView({ block: 'nearest' });
      guardTaps(event);
    });
    search.addEventListener('input', () => {
      renderPicker();
      // A screen reader hears how many exercises match what is typed, once typing pauses (about half a second), so
      // the count doesn't stutter after every letter.
      clearTimeout(pickerCountTimer);
      $('#picker-status').textContent = '';
      pickerCountTimer = setTimeout(() => {
        const count = $('#picker-results').querySelectorAll('.picker-item').length;
        $('#picker-status').textContent = count ? plural(count, 'exercise') : $('#picker-results .picker-empty')?.textContent ?? '';
      }, 450);
    });
    form.querySelectorAll('[data-rir]').forEach(button => button.addEventListener('click', () => {
      const rir = Number(button.dataset.rir);
      rirChoice = rirChoice === rir ? null : rir;   // A second tap takes the choice back.
      renderEffort();
      persistEntry();
    }));
    // A warm-up isn't the working set's target, so a form still showing the target's numbers is emptied, and filled
    // again if the tick is cleared with nothing typed.
    warmupButton.addEventListener('click', () => {
      setWarmup(!warmupOn());
      const warmup = warmupOn();
      if (warmup && targetFilled && weightInput.value === initialSetValues[0] && repsInput.value === initialSetValues[1]) {
        clearedSource = weightSource;
        weightInput.value = repsInput.value = '';
        weightSource = null;
        clearedForWarmup = true;
      } else if (!warmup && clearedForWarmup) {
        if (!weightInput.value && !repsInput.value && clearedSource) {
          // The target goes back in the unit now chosen, which may have changed while the form was empty.
          weightSource = clearedSource;
          weightInput.value = convertedWeight(weightSource.weight, weightSource.unit, unitSelect.value);
          repsInput.value = initialSetValues[1];
          initialSetValues = setInputs.map(input => input.value);
        }
        clearedForWarmup = false;
      }
      renderEffort();
      const tick = $('#set-rows .tick-log');
      tick?.setAttribute('aria-label', warmup ? 'Log warm-up set' : 'Log set ' + tick.dataset.number);
      persistEntry();
    });
    document.querySelectorAll('[data-ask-rir]').forEach(button => button.addEventListener('click', event => answerEffort(Number(button.dataset.askRir), event)));
    $('#workout-note').addEventListener('input', persistEntry);
    // The workout's name and muscle focus, changed in the workout (no setup step since 2026-12-08). They have no save of
    // their own (it would swallow a tap on a tick, as the note's would): the heading follows as you type, a reload keeps
    // them (persistEntry), and the next save of any kind, or Finish workout, takes them along (withDetails).
    const detailsTyped = () => {
      if (!draft || $('#logger').hidden) return;
      renderWorkoutHeading(withDetails(draft));
      persistEntry();
    };
    nameInput.addEventListener('input', detailsTyped);
    nameInput.addEventListener('keydown', event => {
      if (event.key !== 'Enter') return;
      // Closes the keyboard, keeping focus on the field's own group rather than the page.
      event.preventDefault();
      nameInput.closest('.workout-name-field').focus({ preventScroll: true });
    });
    $('#focus-groups').addEventListener('change', detailsTyped);
    // The note on the open exercise: kept for a reload as you type (persistEntry), and saved with the workout by the
    // next save of any kind: Log set, another exercise, Finish exercise or Finish workout. It has no save of its own,
    // because a save running when you tap Log set would make that tap do nothing.
    $('#exercise-note-open').addEventListener('click', () => {
      noteOpenFor = noteInput.dataset.exerciseId;
      renderNoteBox();
      noteInput.focus();
    });
    noteInput.addEventListener('input', persistEntry);
    noteInput.addEventListener('keydown', event => {
      if (event.key === 'Enter') {
        event.preventDefault();
        // Closes the keyboard. Focus stays on the note's box rather than falling to the page, so a screen reader
        // and the Tab key carry on from here.
        $('#exercise-note-field').focus({ preventScroll: true });
      }
    });
    // The rest timer: one tap dismisses it, − and + change this rest and the next ones.
    $('#rest-dismiss').addEventListener('click', dismissRest);
    restBox.querySelectorAll('[data-rest-step]').forEach(button => button.addEventListener('click', () => stepRest(Number(button.dataset.restStep))));
    // A phone that was locked or in another app shows the right time as soon as you're back.
    document.addEventListener('visibilitychange', () => { if (!document.hidden) renderRest(); });
    // On iPhone the keyboard can move the visible part of the page down, which would leave a timer fixed to the
    // top of the page above the screen. It follows the visible part instead, where the browser reports it.
    const view = window.visualViewport;
    if (view) {
      const follow = () => { restBox.style.transform = view.offsetTop > 0 ? `translateY(${Math.round(view.offsetTop)}px)` : ''; };
      view.addEventListener('resize', follow);
      view.addEventListener('scroll', follow);
    }
    window.addEventListener('storage', event => {
      if (!R || event.storageArea !== localStorage || ![R.keys.timer, R.keys.lengths, null].includes(event.key)) return;
      try { rest = R.load(localStorage); } catch { /* keep what is shown */ }
      renderRest();
    });
    weightInput.addEventListener('input', () => {
      weightSource = null;
      weightInput.setCustomValidity('');
      persistEntry();
    });
    // The weight × reps limit is reported on Weight, so changing either field clears it.
    repsInput.addEventListener('input', () => {
      repsInput.setCustomValidity('');
      weightInput.setCustomValidity('');
      persistEntry();
    });
    form.querySelectorAll('[data-step]').forEach(button => button.addEventListener('click', () => {
      const isWeight = button.dataset.step === 'weight';
      const input = isWeight ? weightInput : repsInput;
      const entered = isWeight ? enteredWeight() : input.valueAsNumber;
      const value = Number.isFinite(entered) ? entered : 0;
      const increment = isWeight ? weightJump() : 1;
      const next = Math.max(isWeight ? 0 : 1, value + increment * Number(button.dataset.direction));
      input.value = Number(next.toFixed(3));
      input.setCustomValidity('');
      weightInput.setCustomValidity('');
      if (isWeight) weightSource = null;
      persistEntry();
    }));
    unitSelect.addEventListener('change', () => {
      const nextUnit = unitSelect.value;
      // A new set's unit is a saved preference, so switching it on an untouched form isn't typed data.
      // (While editing a logged set it is a real change, so the discard prompt stays.)
      const untouched = editing === null && weightInput.value === initialSetValues[0] &&
        repsInput.value === initialSetValues[1] && unitSelect.dataset.previous === initialSetValues[2];
      if (editing === null) {
        try {
          workoutStorage.saveUnit(nextUnit);
          unit = nextUnit;
        } catch {
          unitSelect.value = unitSelect.dataset.previous;
          showError('Your weight preference could not be saved.');
          return;
        }
      }
      const weight = enteredWeight();
      if (Number.isFinite(weight)) {
        weightSource ??= { weight, unit: unitSelect.dataset.previous };
        weightInput.value = convertedWeight(weightSource.weight, weightSource.unit, nextUnit);
      }
      weightInput.setCustomValidity('');
      unitSelect.dataset.previous = nextUnit;
      if (untouched) initialSetValues = setInputs.map(input => input.value);
      // The other rows are drawn again, so a set, Last or a target in the other unit says its unit (what is typed stays).
      render({ keepTyped: true });
    });
    // The tap on a tick, kept for guardTaps once its set is saved (a submit event has no place of its own).
    form.addEventListener('click', event => { if (event.target.closest('.tick-log, .log-set')) lastTickClick = event; });
    // Holding Enter repeats it about every 33 ms; only the first press may log a set.
    form.addEventListener('keydown', event => {
      if (event.key === 'Enter' && event.repeat) event.preventDefault();
    });
    form.addEventListener('submit', async event => {
      event.preventDefault();
      // A double tap would log the same set again (after "Save changes", as a new copy).
      // Only an unchanged repeat is ignored, so a quick deliberate edit-and-log still goes through.
      // Since the table (2026-12-08) a double tap on a tick is held off by place (guardTaps below), so this only guards
      // Save on a logged set, whose button stays where it was.
      const repeat = editing !== null && event.timeStamp - lastSubmit < 600 && !hasUnsavedSet();
      if (saving || repeat) return;
      // Only a row with the fields in it can be logged (none while every planned set is in).
      if ($('#set-parts').contains(weightInput)) return;
      // A new set waits for the rating owed on the last one. What is typed stays in the row.
      if (editing === null && effortOwed()) return;
      const exerciseId = draft.active;
      // The browser's bubble is not read out everywhere, so the same words go to the status line too.
      const refuse = (input, message) => {
        input.setCustomValidity(message);
        input.reportValidity();
        announce(message);
      };
      // The same checks as before the table (logger-extras.js readTypedSet). A new set is rated right after it.
      const read = O.readTypedSet({ weight: weightInput.value, reps: repsInput.valueAsNumber, unit: unitSelect.value, warmup: warmupOn(),
        rir: editing === null ? null : rirChoice }, workoutStorage.validSet);
      if (read.field) return refuse(read.field === 'reps' ? repsInput : weightInput, read.message);
      const set = read.set;
      const adding = editing === null;
      let loggedIndex = null;
      if (await updateSets(sets => {
        if (editing === null) {
          sets.push(set);
          loggedIndex = sets.length - 1;
          askEffort = isWorking(set) && set.rir === undefined ? { exerciseId, index: sets.length - 1 } : null;
          nudge = set.rir >= 3 ? { exerciseId, index: sets.length - 1 } : null;
          // The tick pops and the row flashes green once (workout.css), and the next row is the one to type.
          justLogged = { exerciseId, index: sets.length - 1 };
          extraRowFor = null;
        } else sets[editing] = set;
      }, (editing === null ? 'Set logged. ' : 'Set updated. ') + setLabel(set))) {
        lastSubmit = event.timeStamp;
        // The logged row's green tick now sits where this tick was: a second tap must not open it for changes.
        guardTaps(lastTickClick);
        lastTickClick = null;
        // A new set starts the rest timer, from the full length again if one was running. An edit doesn't.
        if (adding) startRest(set.warmup === true);
        // A new personal best is said quietly with the rest of the message; the card shows "New best".
        const best = liveBests.get(exerciseId);
        const newBest = loggedIndex !== null && best && draft.exercises[best.exerciseIndex]?.exerciseId === exerciseId && best.setIndex === loggedIndex
          ? ' A new personal best.' : '';
        if (askEffort) {
          announce('Set logged. ' + setLabel(set) + '.' + newBest + ' How many more reps could you have done?');
          $('#effort-ask button')?.focus();
        } else {
          if (nudge) announce('Set logged. ' + setLabel(set) + '.' + newBest + ' We recommend stopping 0 to 2 reps short.');
          else if (newBest) announce('Set logged. ' + setLabel(set) + '.' + newBest);
          focusEntry();
        }
      } else askEffort = nudge = justLogged = null;
    });
    $('#cancel-edit').addEventListener('click', event => {
      if (saving) return;
      editing = null;
      render();
      focusForm();
      guardTaps(event);
    });
    $('#delete-set').addEventListener('click', async () => {
      if (saving || editing === null || !confirm('Delete this set?')) return;
      if (await updateSets(sets => sets.splice(editing, 1), 'Set deleted.')) focusForm();
    });
    // Finish exercise: the exercise is done (it moves up to Done, with a check that pops) and the first of Up next
    // opens, with "Bench Press done. Next: Overhead Press" shown and said. Its sets stay changeable from its pop-up.
    $('#finish-exercise').addEventListener('click', async event => {
      if (saving || editing !== null) return;
      const current = draft.exercises.find(exercise => exercise.exerciseId === draft.active);
      if (!current?.sets.length || effortOwed() || !confirmDiscardSet()) return;
      const result = O.finish(draft.exercises, draft.active);
      if (await save({ ...draft, exercises: result.exercises, active: result.active })) {
        askEffort = null;
        nudge = null;
        extraRowFor = null;
        finishedId = current.exerciseId;
        justFinished = current.exerciseId;
        const name = exerciseName(current.exerciseId);
        finishBanner = name + ' done. ' + (result.next ? 'Next: ' + exerciseName(result.next) : 'That was the last one.');
        const spoken = finishBanner + (questionFor(findItem(current.exerciseId)) ? ' One question waits on ' + name + ', under Done.' : '');
        render();
        announce(spoken);
        if (result.next) focusOpened(result.next, current.exerciseId);
        else {
          $('#next-title').focus({ preventScroll: true });
          // The finished box (its check pops) and the banner above the last prompt.
          boxFor(current.exerciseId)?.scrollIntoView({ block: 'start' });
          $('#next-exercise').scrollIntoView({ block: 'nearest' });
        }
        guardTaps(event); // The next exercise's controls can land under the finger.
      }
    });
    $('#discard-workout').addEventListener('click', async () => {
      if (saving || !confirm('Discard “' + (draft.name || 'Workout') + '”? Any sets logged in this workout will be deleted.')) return;
      if (await changeDraft(() => workoutStorage.discard(draftSnapshot), 'This workout could not be discarded. Try again.')) {
        clearRest();
        leaving = true;
        location.replace('index.html');
      }
    });
    const finishWorkout = async () => {
      if (saving) return;
      // The name and focus as typed in This workout (they have no save of their own).
      const { id, date, focusTags, startedAt } = withDetails(draft);
      const name = withDetails(draft).name || 'Workout';
      // What is saved of an exercise: its sets, what was planned, the answer about lowering, a back-off you chose, and
      // where its targets came from (the rules or the coach). The targets themselves are not kept.
      // And your note on it, typed in its box or saved before (added 2026-12-02).
      // In the order on screen (Done, then the open one, then Up next), which a draft from before the redesign may not be in.
      const exercises = O.ordered(withTypedNote(draft).exercises, draft.active).filter(exercise => exercise.sets.length).map(({ exerciseId, sets, plannedSets, repRange, lowerNext, backedOff, targetSource, note }) => ({
        exerciseId, sets, ...(plannedSets ? { plannedSets, repRange } : {}), ...(typeof lowerNext === 'boolean' ? { lowerNext } : {}),
        ...(backedOff === true ? { backedOff: true } : {}), ...(plannedSets && typeof targetSource === 'string' ? { targetSource } : {}),
        ...(workoutStorage.cleanNote(note) ? { note: workoutStorage.cleanNote(note) } : {}) }));
      if (!exercises.length || editing !== null) return;
      // A rating still owed comes first, on any exercise: that exercise opens with its ask (decided 2026-11-28).
      if (effortOwed()) return;
      const owing = draft.exercises.find(item => unratedIndex(item) >= 0);
      if (owing) {
        // On a Done or Up next exercise: its pop-up opens on that set, with the choices.
        const index = unratedIndex(owing);
        openSheet(owing.exerciseId, 'details');
        sheetView.edit = index;
        drawSheet();
        announce('Pick how many reps you had left on ' + setName(owing.sets, index).toLowerCase() + ' of ' + exerciseName(owing.exerciseId) + ' first.');
        sheet.querySelector('.sheet-editor [data-rir]')?.focus();
        return;
      }
      // A question still waiting is shown once before the workout can end. A second tap ends it unanswered.
      if (!finishAsked) {
        finishAsked = true;
        if (draft.exercises.some(item => item.sets.length && questionFor(item))) {
          // Showing the question draws the form again, so a set typed but not logged is asked about first.
          if (!confirmDiscardSet()) {
            finishAsked = false;
            return;
          }
          render();
          announce('One question before you finish.');
          $('.exercise-question')?.scrollIntoView({ block: 'center' });
          $('.exercise-question button')?.focus({ preventScroll: true });
          return;
        }
      }
      const note = $('#workout-note').value.trim().slice(0, 500);
      const completed = { id, date, name, focusTags, exercises, format: workoutStorage.format, ...(note ? { note } : {}),
        ...(draft.programDayId ? { programId: draft.programId ?? null, programDayId: draft.programDayId, programDate: draft.programDate ?? null,
          ...(typeof draft.programName === 'string' ? { programName: draft.programName } : {}) } : {}) };
      // Ending early is allowed: what wasn't done is skipped, and the rules see fewer sets than planned.
      const undone = draft.exercises.reduce((count, item) => count + Math.max((item.plannedSets ?? 0) - item.sets.filter(isWorking).length, 0), 0);
      const omitted = (exercises.length < draft.exercises.length ? '\nExercises without logged sets will be left out.' : '') +
        (undone ? '\n' + plural(undone, 'planned set') + ' not done will be skipped.' : '');
      const unlogged = hasUnsavedSet() ? '\nThe set you entered but did not log will be discarded.' : '';
      if (!confirm('Finish “' + name + '”?\n' + totals(completed) + omitted + unlogged)) return;
      // A finish time is always saved. The rules order a day's workouts by it.
      completed.finishedAt = new Date().toISOString();
      if (startedAt) completed.startedAt = startedAt;
      if (!await changeDraft(() => workoutStorage.finish(completed, draftSnapshot),
        'This workout could not be finished. Try again. Your draft is still available.')) return;
      clearRest();
      // The coach's log keeps what you did on each card. Quietly, after the workout is safe.
      coachDid(draft.exercises, item => ({ did: item.sets.filter(isWorking).map(({ weight, unit: setUnit, reps, rir }) => ({ weight, unit: setUnit, reps, rir: rir ?? null })),
        targetSource: item.targetSource ?? 'rules', finished: true }));
      window.removeEventListener('beforeunload', beforeLeaving);
      history.replaceState(null, '', '?summary=' + encodeURIComponent(id));
      showSummary(completed, true);
      heading.focus();
      announce('Workout complete. ' + totals(completed) + '.');
    };
    $('#finish-workout').addEventListener('click', finishWorkout);
    $('#next-finish').addEventListener('click', finishWorkout);
  }

  async function init() {
    $('#reload-workout').addEventListener('click', reloadFresh);
    // New code with an older cached copy of this page or its scripts can't work; say so instead of failing silently.
    // (An old catalog script defines the loader but not the shared section helper; a missing one
    // defines neither and falls through to the 'library could not load' path below.)
    const outdated = () => {
      // Every element the session screen moves or fills (logger redesign, 2026-12-08), so an older cached page is caught.
      const missing = ['#effort-nudge', '#entry-restored', '#set-effort', '#workout-note', '#exercise-stack', '#editor-parts', '#workout-clock', '.footer-clock', '#focus-groups', '#finish-exercise',
        '#next-exercise', '.summary-badge', '#rest-timer', '#exercise-note-input', '#last-exercise-note', '#done-list', '#now-slot', '#next-list', '#set-rows',
        '#set-parts', '#set-steps', '#set-target', '#add-set', '#warmup-hint', '#now-actions', '#finish-banner', '#exercise-sheet', '#logger-confirm', 'button#set-warmup'].find(selector => !$(selector));
      if (missing) return `page ${missing}`;
      // An older cached logger-extras.js has no loggerOrder.
      if (!O) return 'logger-extras';
      // An older cached styles.css lacks the completion green, which would hide the checks.
      if (!getComputedStyle(document.documentElement).getPropertyValue('--green')) return 'styles';
      if (typeof window.loadExerciseCatalog === 'function' && typeof window.exerciseTagSection !== 'function') return 'catalog';
      // An older cached workout-storage.js can't save a note on an exercise.
      if (typeof workoutStorage.cleanNote !== 'function') return 'storage';
      return '';
    };
    let problem = outdated();
    // A phone can run this before the styles have finished loading. Check again once they have.
    if (problem && document.readyState !== 'complete') {
      await new Promise(resolve => window.addEventListener('load', resolve, { once: true }));
      problem = outdated();
    }
    if (problem) {
      showError(`This page is out of date. Reload it to get the latest version. (${problem})`, true);
      return;
    }
    try {
      workouts = workoutStorage.readWorkouts().sort((a, b) => a.date.localeCompare(b.date));
      const stored = workoutStorage.readDraft(workouts);
      draftSnapshot = stored.snapshot;
      draft = stored.workout;
      unit = workoutStorage.readUnit();
      program = workoutStorage.readProgram();
    } catch {
      showError('Could not read workout data from browser storage. Check that site storage is available and reload.', true);
      return;
    }

    const summaryId = params.get('summary');
    try {
      catalog = (await window.loadExerciseCatalog()).sort((a, b) => a.name.localeCompare(b.name));
      catalog.forEach(exercise => names.set(exercise.id, exercise));
    } catch { /* Saved workouts remain available using their exercise IDs. */ }

    if (summaryId) {
      const completed = workouts.find(workout => workout.id === summaryId);
      if (completed) {
        showSummary(completed);
        // "Fix it now" after a typo answer opens the editor straight away.
        if (params.get('edit') === '1') {
          history.replaceState(null, '', '?summary=' + encodeURIComponent(summaryId));
          openEdit(completed);
        }
        return;
      }
      // An unknown summary link falls through to the normal start/resume screen.
      history.replaceState(null, '', 'workout.html');
    }

    let notice = params.has('summary') ? 'That workout summary isn’t saved in this browser.' : '';
    if (!catalog.length) {
      notice = catalogError;
      document.querySelectorAll('[data-pick]').forEach(button => { button.disabled = true; });
    }

    bindLogger();
    // The muscle focus choices live in the workout itself (This workout), so they are drawn before it opens.
    renderFocusOptions();
    const requested = params.get('exercise');
    const exerciseId = names.has(requested) ? requested : null;
    if (requested && !exerciseId && catalog.length) {
      notice = '“' + titleCase(requested) + '” isn’t in the exercise library, so it wasn’t added.';
      history.replaceState(null, '', 'workout.html');
    }
    // Home's Start workout: workout.html?day=<program day>&date=<the date it was planned for>.
    const dayId = params.get('day');
    if (dayId) {
      history.replaceState(null, '', 'workout.html');
      if (!draft && catalog.length) {
        if (await startProgramDay(dayId, params.get('date'), params.get('program'), params.get('turn'))) {
          openLogger();
          if (!draft.active) heading.focus();
          else {
            // The screen as before: the set form through Log set, with the least scroll.
            focusForm();
            // A question on the card comes before its set form, so focus moves to its first answer (reading order),
            // without moving the screen. The coach's line is information with an undo, so it never takes this focus.
            const card = boxFor(draft.active);
            const above = card?.querySelector('.exercise-question');   // a question or the coach's line
            card?.querySelector('.exercise-question:not(.exercise-coach) button')?.focus({ preventScroll: true });
            // On a short screen the form fills it: bring whatever sits above it back into view at the top.
            if (above && above.getBoundingClientRect().top < 0) above.scrollIntoView({ block: 'start' });
          }
          return;
        }
        notice = notice || notOpen;
      }
    }
    if (!draft) {
      // No setup step (2026-12-08): a bare workout.html, a profile's ?exercise= link, ?quick=1 (the picker opens) and the
      // offline page's link start an empty workout at once (with that exercise). A program day link that is out of date
      // and an unknown summary link still stop at the start screen, with their message.
      if (!dayId && !params.has('summary') && catalog.length && await startCustomWorkout(exerciseId, 'Workout', [], !exerciseId && params.get('quick') === '1')) {
        if (notice) showError(notice);
        return;
      }
      setup.hidden = false;
      bindSetup(exerciseId);
      if (notice) showError(notice, !catalog.length && !fromDisk);
      return;
    }
    if (params.get('quick') === '1') history.replaceState(null, '', 'workout.html');
    openLogger();
    // An exercise asked for by link (a profile's Log this exercise): it opens when none is open; a new one otherwise joins
    // Up next and is shown; one already in the workout but not open has its pop-up opened.
    let shown = null;
    let popup = false;
    if (exerciseId) {
      history.replaceState(null, '', 'workout.html');
      const opens = !draft.active;
      if (!findItem(exerciseId) && await save(withExercise(draft, exerciseId))) {
        render({ keepTyped: !opens });
        if (!opens) {
          announce(exerciseName(exerciseId) + ' added to Up next.');
          shown = exerciseId;
        }
      } else if (findItem(exerciseId) && exerciseId !== draft.active) {
        shown = exerciseId;
        popup = true;
      }
    }
    if (notice) showError(notice, !catalog.length && !fromDisk);
    if (popup) openSheet(shown, 'details', null, boxFor(shown)?.querySelector('.ex-open'));
    else if (shown) {
      boxFor(shown)?.scrollIntoView({ block: 'center' });
      boxFor(shown)?.querySelector('.ex-open')?.focus({ preventScroll: true });
    } else if (draft.active && !$('#effort-ask').hidden) $('#effort-ask button')?.focus();
    else if (draft.active) focusForm();
  }

  function checkForChanges(restored = false) {
    if (saving || draftSnapshot === undefined || !$('#workout-summary').hidden) return;
    try {
      if (workoutStorage.readDraft().snapshot === draftSnapshot) return;
      if (restored && entrySaved) {
        leaving = true;
        location.reload();
        return;
      }
      stopClock();
      showError(staleError, true);
    } catch {
      showError('Could not read the latest workout from browser storage.', true);
    }
  }
  window.addEventListener('storage', event => {
    if (workoutStorage.isWorkoutChange(event)) checkForChanges();
  });
  window.addEventListener('pageshow', event => {
    if (event.persisted) checkForChanges(true);
  });
  // Any unexpected failure gets a visible message and a reload that fetches fresh files.
  const crashed = () => showError('Something went wrong. Reload the page to get the latest version of the app.', true);
  window.addEventListener('error', crashed);
  window.addEventListener('unhandledrejection', crashed);

  // For the tab bar's "+" (app-navigation.js and start-flow.js): on this page with a workout open, "+" opens Add
  // exercise instead of starting anything, and is named "Add exercise". addExercise gives true when it did; false when
  // there is no open workout here (the caller then goes on as on any other page). An empty workout held in memory
  // (draftUnsaved) counts as open: its first exercise saves it.
  const canAddExercise = () => !!draft && !$('#logger').hidden && catalog.length > 0;
  function labelPlus() {
    const plus = document.querySelector('.app-start');
    if (plus) plus.setAttribute('aria-label', canAddExercise() ? 'Add exercise' : 'Start a workout');
  }
  window.workoutLogger = Object.freeze({
    canAddExercise,
    addExercise() {
      if (!canAddExercise() || saving) return false;
      if (sheet.open) sheet.close();
      if (!picker.open) openPicker();
      return true;
    },
  });

  init();
})();
