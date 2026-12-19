// One way to start a workout (2026-12-08): the tab bar's "+" button and Home's start buttons both go through here.
//   A workout in progress: resume it.
//   A program workout open now (today's, a missed one, or the next one on your own schedule): a small sheet offers
//   it first and an empty workout second.
//   Anything else (no program, a rest day, a program that can't be read): straight into an empty workout.
// decide() and dayHref() are pure (tests: tools/test-start-flow.cjs). open() draws the sheet; it is only called on a tap.
(function (root) {
  'use strict';

  // The logger's own addresses (workout.js): ?quick=1 starts an empty workout named "Workout" (held in memory until its
  // first exercise) with Add exercise open, and resumes the draft when there is one; ?day= starts a program day.
  const EMPTY = 'workout.html?quick=1';
  const RESUME = 'workout.html';

  // Repeat (2026-12-19): a finished workout's exercises again, as a new workout of its own (workout.js startRepeat).
  const repeatHref = id => `workout.html?repeat=${encodeURIComponent(id)}`;

  // The address that starts one program workout, as Home has always built it.
  function dayHref(program, agenda, slot) {
    return `workout.html?day=${encodeURIComponent(slot.dayId)}${slot.date ? `&date=${slot.date}` : ''}` +
      `&program=${encodeURIComponent(program?.id ?? '')}${agenda?.schedule === 'flexible' ? `&turn=${agenda.turn}` : ''}`;
  }

  // draft: the workout in progress or null. program: the saved program or null. plans: program.js (workoutProgram).
  // date: today, 'YYYY-MM-DD'. Gives { kind: 'resume' | 'choose' | 'empty', href, ... }.
  function decide({ draft = null, program = null, workouts = [], date, plans = null }) {
    if (draft) return { kind: 'resume', href: RESUME, label: 'Resume workout' };
    let agenda = { kind: 'none' };
    if (program && plans) {
      try { agenda = plans.agenda({ program, workouts, date }); } catch { agenda = { kind: 'broken' }; }
    }
    const open = agenda.kind === 'program' ? agenda.open : null;
    if (!open) return { kind: 'empty', href: EMPTY, label: 'Start a new workout' };
    const label = open.missed ? `Start your missed workout: ${open.name}`
      : agenda.schedule === 'flexible' ? `Start your next workout: ${open.name}` : `Start today's workout: ${open.name}`;
    return { kind: 'choose', href: dayHref(program, agenda, open), label, name: open.name, missed: Boolean(open.missed), emptyHref: EMPTY, emptyLabel: 'Start an empty workout' };
  }

  const today = () => {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
  };

  // What to do now, from what this browser has saved. Anything unreadable falls back to an empty workout, which the
  // logger itself turns into a resume if a draft turns out to exist.
  function current() {
    const storage = root.workoutStorage;
    if (!storage) return { kind: 'empty', href: EMPTY, label: 'Start a new workout' };
    try {
      const workouts = storage.readWorkouts();
      const draft = storage.readDraft(workouts).workout;
      return decide({ draft, program: storage.readProgram(), workouts, date: today(), plans: root.workoutProgram ?? null });
    } catch {
      return { kind: 'empty', href: EMPTY, label: 'Start a new workout' };
    }
  }

  // The sheet moves through sheet-motion.js. Pages without its tags (a profile, the library) fetch it here, with "+"; until it
  // is there, or if it never comes, the sheet opens and closes as any dialog.
  function fetchMotion(doc) {
    if (root.sheetMotion) return;
    const look = doc.createElement('link');
    look.rel = 'stylesheet';
    look.href = 'sheet-motion.css';
    const take = () => { if (sheet?.open) root.sheetMotion?.open(sheet); };
    look.onload = take;
    doc.head.append(look);
    for (const src of ['motion.js', 'sheet-motion.js']) {
      const script = doc.createElement('script');
      script.src = src;
      script.async = false;
      script.onload = take;
      doc.head.append(script);
    }
  }
  const shut = dialog => { if (root.sheetMotion) root.sheetMotion.close(dialog); else dialog.close(); };

  let sheet = null;
  function buildSheet() {
    const doc = root.document;
    const dialog = doc.createElement('dialog');
    dialog.className = 'start-sheet';
    dialog.setAttribute('aria-labelledby', 'start-sheet-title');
    dialog.innerHTML = '<h2 id="start-sheet-title"></h2>' +
      '<div class="start-sheet-actions">' +
      '<a class="button button-primary" data-start-day></a>' +
      '<a class="button" data-start-empty></a>' +
      '<button class="button button-quiet" type="button" data-start-cancel>Cancel</button>' +
      '</div>';
    // On a phone Cancel sits where "+" is, so the second tap of a double tap would close the sheet at once: presses
    // in the first moment after it opens are ignored (review 2, S3).
    dialog.addEventListener('click', event => {
      if (root.performance.now() - openedAt < GUARD_MS) { event.preventDefault(); event.stopPropagation(); }
    }, true);
    dialog.querySelector('[data-start-cancel]').addEventListener('click', () => shut(dialog));
    // A tap on the dimmed page around the sheet closes it, as Escape does. The dialog itself is also the target of a tap
    // on its own padding, so the press position decides (review 2, S4). A keyboard click has no position (0, 0).
    dialog.addEventListener('click', event => {
      if (event.target !== dialog || (event.clientX === 0 && event.clientY === 0)) return;
      const box = dialog.getBoundingClientRect();
      const inside = event.clientX >= box.left && event.clientX <= box.right && event.clientY >= box.top && event.clientY <= box.bottom;
      if (!inside) shut(dialog);
    });
    doc.body.append(dialog);
    fetchMotion(doc);
    // Leaving the page (a start link, Back) closes it, so a page restored from the back/forward cache never shows a
    // sheet made for a moment that has passed (review 2, S5).
    root.addEventListener('pagehide', () => { if (root.sheetMotion) root.sheetMotion.closeNow(dialog); else if (dialog.open) dialog.close(); });
    return dialog;
  }
  const GUARD_MS = 400;
  let openedAt = -Infinity;

  // Shows the sheet for a 'choose' decision. Focus goes to the first choice; closing gives it back to the opener.
  function open(choice, opener) {
    if (!sheet || !sheet.isConnected) sheet = buildSheet();
    sheet.querySelector('#start-sheet-title').textContent = choice.title ?? 'Start a workout';
    const day = sheet.querySelector('[data-start-day]');
    day.href = choice.href;
    day.textContent = choice.label;
    const empty = sheet.querySelector('[data-start-empty]');
    empty.hidden = !choice.emptyHref;
    if (choice.emptyHref) empty.href = choice.emptyHref; else empty.removeAttribute('href');
    empty.textContent = choice.emptyLabel ?? '';
    sheet.onclose = () => { if (opener?.isConnected) opener.focus({ preventScroll: true }); };
    if (!sheet.open) {
      openedAt = root.performance.now();
      if (root.sheetMotion) root.sheetMotion.open(sheet); else sheet.showModal();
    } else root.sheetMotion?.open(sheet);   // on its way out: it comes back
    day.focus();
    return sheet;
  }

  // What Repeat does: start the copy, or, with a workout in progress, offer Resume and nothing else. It never replaces one.
  function decideRepeat({ draft = null, id }) {
    if (draft) return { kind: 'busy', href: RESUME, label: 'Resume workout', title: 'You have a workout in progress' };
    return { kind: 'repeat', href: repeatHref(id) };
  }
  // The exercises of a repeated workout, in its order: { items, left }. left: how many the library no longer has.
  //   An exercise the program in use holds: { exerciseId, plan }, so it gets today's target by the rules. The plan is the one
  //   on the day the workout was, else on the first day that holds it.
  //   One that had a target but is in no program now: that day's working sets as its targets, with its rep range.
  //   Any other: { exerciseId } alone, as if you added it; the logger shows its last sets.
  // plans: program.js. known(id): whether the library has it.
  function repeatItems({ source, program = null, plans = null, known = () => true }) {
    const planned = new Map();
    try {
      const same = (program?.id ?? null) === (source.programId ?? null);
      const days = [...(program?.days ?? [])].sort((a, b) => (same && b.id === source.programDayId) - (same && a.id === source.programDayId));
      for (const day of days) for (const { exerciseId, plan } of plans.plans(program, day.id)) if (!planned.has(exerciseId)) planned.set(exerciseId, plan);
    } catch { planned.clear(); /* a program that can't be read plans nothing */ }
    const seen = new Set();
    const items = [];
    let left = 0;
    for (const entry of source.exercises) {
      const { exerciseId, plannedSets, repRange } = entry;
      if (seen.has(exerciseId)) continue;
      seen.add(exerciseId);
      if (!known(exerciseId)) { left++; continue; }
      const plan = planned.get(exerciseId);
      const done = entry.sets.filter(set => set.warmup !== true);
      const ranged = Array.isArray(repRange) && repRange.length === 2 && repRange.every(reps => Number.isInteger(reps) && reps > 0) && repRange[0] <= repRange[1];
      if (plan) items.push({ exerciseId, plan });
      else if (done.length && ranged && Number.isInteger(plannedSets) && plannedSets > 0 && plannedSets <= 20) {
        items.push({ exerciseId, plannedSets, repRange: [...repRange], repeated: true, targetNote: 'From the workout you repeated.',
          targets: Array.from({ length: plannedSets }, (unused, i) => { const { weight, unit, reps } = done[i] ?? done.at(-1); return { weight, unit, reps }; }) });
      } else items.push({ exerciseId });
    }
    return { items, left };
  }
  function repeat(id, opener) {
    let draft = null;
    // A read that fails here is judged by the logger, which checks for a workout in progress again as it saves.
    try { draft = root.workoutStorage.readDraft().workout; } catch { /* the logger says */ }
    const choice = decideRepeat({ draft, id });
    if (choice.kind === 'busy') open(choice, opener);
    else root.location.assign(choice.href);
    return choice;
  }

  // The "+" button: add an exercise (in the logger with a workout open), resume, offer the sheet, or start an empty
  // workout.
  function start(opener) {
    const onLogger = /(^|\/)workout\.html$/.test(root.location.pathname) && !new URLSearchParams(root.location.search).has('summary');
    // The logger (workout.js) opens Add exercise when a workout is open on the page, including an empty one held in
    // memory until its first exercise; it gives false otherwise, and the usual flow follows.
    if (onLogger && root.workoutLogger?.addExercise?.()) return { kind: 'add', href: null, label: 'Add exercise' };
    const choice = current();
    if (choice.kind === 'resume' && onLogger) {
      // Already in the workout but it can't take an exercise just now: like tapping the current tab, back to the top.
      root.scrollTo({ top: 0 });
      return choice;
    }
    if (choice.kind === 'choose') open(choice, opener);
    else root.location.assign(choice.href);
    return choice;
  }

  const api = { EMPTY, RESUME, dayHref, repeatHref, decide, decideRepeat, repeatItems, current, open, start, repeat };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.startFlow = api;
})(typeof window === 'object' ? window : globalThis);
