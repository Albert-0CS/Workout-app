// Home's previews (2026-12-09): the pure parts, worked out here and tested under Node by tools/test-home-previews.cjs.
// The Last workout preview's words and the first-open welcome's rule. The page code below them draws Home.
(function (root) {
  'use strict';
  const KG_TO_LB = 2.20462;
  const NB = ' ';   // a no-break space keeps "135 lb", "× 8" and "Dec 8" whole, as in the logger
  const pounds = set => set.unit === 'kg' ? set.weight * KG_TO_LB : set.weight;
  const plural = (n, word) => `${n.toLocaleString('en-US')} ${word}${n === 1 ? '' : 's'}`;

  // "185 lb × 8"; a set at 0 (pull-ups, dips) is "Bodyweight × 8".
  function setText(set) {
    if (!set) return '';
    return set.weight === 0 ? `Bodyweight${NB}×${NB}${set.reps}` : `${Number(set.weight).toLocaleString('en-US', { maximumFractionDigits: 2 })}${NB}${set.unit === 'kg' ? 'kg' : 'lb'}${NB}×${NB}${set.reps}`;
  }

  // The top lift of a workout (the rule, 2026-12-09): a new personal best when the workout has one, else its heaviest
  // working set. Among several bests, or among plain sets, the heaviest wins; at the same weight more reps; then the
  // earlier one. Strength is records.js's (heaviest, then reps; warm-ups never count). Assisted exercises are left out:
  // their weight is the help. bests: records.bestsIn(workout, ...), a Map exerciseId -> { set }.
  function topLift(workout, records, bests = new Map()) {
    let top = null;
    (workout?.exercises ?? []).forEach(exercise => {
      const id = exercise?.exerciseId;
      if (typeof id !== 'string' || records.assisted(id)) return;
      const found = records.strongest(exercise.sets);
      if (!found) return;
      const best = bests.has(id) && records.compare(found.set, bests.get(id).set) === 0;
      const candidate = { exerciseId: id, set: found.set, best };
      if (!top || (best && !top.best) || (best === top.best && records.compare(found.set, top.set) > 0)) top = candidate;
    });
    return top;
  }

  // The strongest set of an exercise in the latest workout before this one that has a working set of it, or null.
  // Workouts set aside as a typo are skipped. workouts: any order; the workout itself may be in it.
  function previousSet(workouts, workout, exerciseId, records, setAside = []) {
    const skip = new Set(setAside);
    const sorted = records.chronological(workouts);
    let at = sorted.findIndex(saved => saved === workout || (typeof workout.id === 'string' && saved.id === workout.id));
    if (at < 0) at = sorted.filter(saved => saved.date <= workout.date).length;
    for (let i = at - 1; i >= 0; i--) {
      const saved = sorted[i];
      if (typeof saved?.id === 'string' && skip.has(saved.id)) continue;
      const sets = (saved.exercises ?? []).filter(exercise => exercise?.exerciseId === exerciseId).flatMap(exercise => Array.isArray(exercise.sets) ? exercise.sets : []);
      const found = records.strongest(sets);
      if (found) return found.set;
    }
    return null;
  }

  // The anchor beside the top lift (P16): "+5 lb vs last time", "+2 reps vs last time", "Same as last time", or
  // "First time logged". The weight change is in the top set's unit, to 0.01 with trailing zeros dropped, as the weight
  // beside it is (review 2, S2: 41.25 kg after 40 kg is "+1.25 kg"); a change under 0.005 counts as the same weight.
  function changeText(set, before) {
    if (!set) return null;
    if (!before) return 'First time logged';
    const lb = pounds(set) - pounds(before);
    const amount = set.unit === 'kg' ? lb / KG_TO_LB : lb;
    const shown = Math.round(Math.abs(amount) * 100) / 100;
    if (shown === 0) {
      const reps = set.reps - before.reps;
      return reps === 0 ? 'Same as last time' : `${reps > 0 ? '+' : '−'}${plural(Math.abs(reps), 'rep')} vs last time`;
    }
    return `${amount > 0 ? '+' : '−'}${shown.toLocaleString('en-US', { maximumFractionDigits: 2 })}${NB}${set.unit === 'kg' ? 'kg' : 'lb'} vs last time`;
  }

  const parse = iso => { const [y, m, d] = iso.split('-').map(Number); return new Date(y, m - 1, d); };
  // "Today", "Yesterday", "Tue, Dec 8", with the year when it is not this year's.
  function dayText(iso, today) {
    const date = parse(iso);
    const now = parse(today);
    const days = Math.round((now - date) / 864e5);
    if (days === 0) return 'Today';
    if (days === 1) return 'Yesterday';
    return date.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', ...(date.getFullYear() === now.getFullYear() ? {} : { year: 'numeric' }) })
      .replace(/ (\d)/g, `${NB}$1`);
  }

  // Everything the Last workout preview says, or null with no workout. workouts: the saved list (any order); the last is
  // the latest by date, then by the time it was finished (as Home sorts). name(id): an exercise's name.
  function lastWorkout(workouts, { records, setAside = [], today, name = id => id }) {
    if (!Array.isArray(workouts) || !workouts.length) return null;
    const sorted = records.chronological(workouts);
    const last = sorted[sorted.length - 1];
    // Only sets records.js counts (no warm-ups, no 0-rep or broken sets; review 2, C2).
    const counted = list => (Array.isArray(list) ? list : []).filter(set => records.counts(set));
    const exercises = (last.exercises ?? []).filter(exercise => counted(exercise?.sets).length);
    const sets = exercises.reduce((sum, exercise) => sum + counted(exercise.sets).length, 0);
    const anySet = (last.exercises ?? []).some(exercise => Array.isArray(exercise?.sets) && exercise.sets.length > 0);
    const kept = typeof last.id === 'string' && setAside.includes(last.id);
    const bests = kept ? new Map() : records.bestsIn(last, workouts, { setAside });
    const top = topLift(last, records, bests);
    // A workout set aside as a typo is shown, but with nothing compared against it.
    const change = top && !kept ? changeText(top.set, previousSet(workouts, last, top.exerciseId, records, setAside)) : null;
    const lift = top ? { exercise: name(top.exerciseId), set: setText(top.set), best: top.best, change } : null;
    const title = typeof last.name === 'string' && last.name.trim() ? last.name.trim() : 'Workout';
    // A workout of warm-ups only has nothing to count: it says so (review 1, C7); one with no set at all says that (review 2, C3).
    const meta = `${dayText(last.date, today)} · ${exercises.length ? `${plural(exercises.length, 'exercise')} · ${plural(sets, 'set')}` : anySet ? 'Warm-ups only' : 'No sets logged'}`;
    // The label says why the lift was picked (review 1, S3): "New best" when it is one, else "Top lift".
    const label = lift?.best ? 'New best' : 'Top lift';
    const spoken = [`${title}, ${meta.replace(/ · /g, ', ')}`,
      lift ? `${label}: ${lift.exercise}, ${lift.set.replace(/ × /, ' for ').replace(/ /g, ' ')} reps${change ? `, ${change.replace(/^−/, 'minus ').replace(/ /g, ' ')}` : ''}` : null]
      .filter(Boolean).join('. ') + '.';
    return { id: typeof last.id === 'string' ? last.id : null, title, meta, lift: lift ? { ...lift, label } : null, spoken };
  }

  // The first-open welcome (2026-12-09): shown on every visit to Home until Got it (review 1, S1), never in the
  // installed app (it is the install hint) or the sample preview. The key is written only by Got it.
  const welcomeKey = 'workout-optimizer:welcome';
  // stored: what the key holds (null when nothing). Only a record with dismissed: true counts; anything else shows it.
  function welcomeDismissed(stored) {
    if (stored === null || stored === undefined) return false;
    try { return JSON.parse(stored)?.dismissed === true; } catch { return false; }
  }
  function showWelcome({ dismissed, installed, preview }) {
    return !preview && !installed && !dismissed;
  }
  // Which install instruction to show: 'ios' (iPhone, iPad, or an iPad that says it is a Mac), 'android', or 'both'.
  function platformOf(userAgent = '', touchPoints = 0) {
    if (/iPhone|iPad|iPod/.test(userAgent) || (/Macintosh/.test(userAgent) && touchPoints > 1)) return 'ios';
    if (/Android/.test(userAgent)) return 'android';
    return 'both';
  }

  const api = { setText, topLift, previousSet, changeText, dayText, lastWorkout, welcomeKey, welcomeDismissed, showWelcome, platformOf };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.homePreviews = api;
})(typeof window === 'object' ? window : globalThis);

if (typeof document === 'object') (() => {
  const { workoutStorage, workoutProgram: P, workoutProgression: G, homePreviews: H } = window;
  const preview = new URLSearchParams(location.search).get('preview') === 'sample';
  const exerciseNames = new Map();

  // An older index.html with these new scripts (the moment an update lands: the page came from the old saved set and
  // its scripts from the new one; review 2, S1): reload once to get the matching page. A sessionStorage flag makes it
  // once only, so it can never loop; a second miss stops here and draws nothing rather than throwing half way.
  const reloadFlag = 'workout-optimizer:home-markup-reload';
  // Since 2026-12-19 (UX run U1) the marks are also the gear to Settings and the first run's box (U4) and the Last week card (U5), which only the new page has.
  if (!document.querySelector('[data-last-workout-body]') || !document.querySelector('[data-settings-link]') || !document.querySelector('[data-first-run]') || !document.querySelector('[data-last-week]')) {
    let again = false;
    try { again = sessionStorage.getItem(reloadFlag) === '1'; if (!again) sessionStorage.setItem(reloadFlag, '1'); } catch { again = true; }
    if (!again) location.reload();
    return;
  }
  try { sessionStorage.removeItem(reloadFlag); } catch { /* nothing to clear */ }

  const $ = selector => document.querySelector(selector);
  const el = (tag, attrs = {}, ...children) => {
    const node = document.createElement(tag);
    for (const [key, value] of Object.entries(attrs)) {
      if (key === 'class') node.className = value;
      else node.setAttribute(key, value);
    }
    node.append(...children.filter(child => child !== null && child !== undefined));
    return node;
  };

  // ---------- dates ----------
  const parseDate = iso => { const [y, m, d] = iso.split('-').map(Number); return new Date(y, m - 1, d); };
  const startOfDay = date => new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const addDays = (date, days) => new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
  // One formatter per set of options: toLocaleDateString makes a new one on every call, and Home's strip asks for dozens
  // before its first frame (Feel Run 2, G1). A formatter keeps the time zone it was made in, so they work in UTC on the
  // date's own day, month and year (as history.js does): the words stay right after the phone changes zone with Home
  // open. Date-only options only.
  const formats = new Map();
  const fmt = (date, options) => {
    const key = JSON.stringify(options);
    if (!formats.has(key)) formats.set(key, new Intl.DateTimeFormat('en-US', { ...options, timeZone: 'UTC' }));
    return formats.get(key).format(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  };
  const iso = date => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

  // ---------- first open: the welcome and the install hint (2026-12-09) ----------
  // The install card is drawn before the first paint (this script runs before app-navigation.js, which holds the render),
  // so it never pushes Home down after it is drawn. It shows on every visit until Got it, which writes the key.
  function setUpWelcome() {
    const box = $('[data-welcome]');
    const steps = $('[data-first-run]');
    if (!box || !steps) return;
    const installed = Boolean(window.matchMedia?.('(display-mode: standalone)').matches || window.matchMedia?.('(display-mode: fullscreen)').matches || navigator.standalone === true);
    // A browser whose storage cannot be read cannot keep Got it either: it is not shown there, so it never nags.
    const dismissed = () => { try { return H.welcomeDismissed(localStorage.getItem(H.welcomeKey)); } catch { return true; } };
    const dismiss = () => {
      try { localStorage.setItem(H.welcomeKey, JSON.stringify({ v: 1, dismissedAt: new Date().toISOString(), dismissed: true })); } catch { /* hidden for now */ }
    };
    // Focus continues at the page's main action (C9), or the main content.
    const leave = () => ($('[data-workout-panel] :is(a.button, button)') ?? $('#main-content')).focus({ preventScroll: true });
    // Only this device's own instruction; on a computer, "this device" rather than "this phone" (review 1, S2, C8).
    const platform = H.platformOf(navigator.userAgent, navigator.maxTouchPoints || 0);
    const how = [...box.querySelectorAll('[data-welcome-how]')].filter(line => platform === 'both' || line.dataset.welcomeHow === platform);
    for (const line of box.querySelectorAll('[data-welcome-how]')) line.hidden = !how.includes(line);
    const device = platform === 'both' ? 'device' : 'phone';
    box.querySelector('[data-welcome-device]').textContent = device;
    const showInstall = on => { box.hidden = !on || !H.showWelcome({ dismissed: dismissed(), installed, preview }); };
    box.querySelector('[data-welcome-done]').addEventListener('click', () => {
      const close = () => { dismiss(); box.hidden = true; };
      if (window.pageMotion) pageMotion.shift($('#main-content'), close); else close();
      leave();
    });
    // With nothing saved here, the three steps of the first run (first-run.js, 2026-12-19); else this install card.
    if (window.firstRun) window.firstRun.start({ box: steps, preview, installed, dismissed, device, how, showInstall, dismiss, leave });
    else showInstall(true);
  }

  // ---------- data ----------
  function sampleWorkouts() {
    const plan = [
      ['romanian-deadlift', 135], ['leg-press', 270], ['lat-pulldown', 110],
      ['flat-bench-press', 155], ['seated-row', 120], ['lateral-raise', 20],
    ];
    const today = startOfDay(new Date());
    const workouts = [];
    // Ends on today, so the preview's Last workout is today's.
    for (let back = 330, n = 0; back >= 0; back = Math.max(back - (n % 3 === 0 ? 3 : 2), back === 0 ? -1 : 0), n++) {
      const date = addDays(today, -back);
      const progress = Math.floor((330 - back) / 21) * 5;
      const picks = [plan[n % 6], plan[(n + 2) % 6], plan[(n + 4) % 6]];
      workouts.push({
        id: `sample-${n}`,
        date: iso(date),
        finishedAt: date.toISOString(),
        exercises: picks.map(([exerciseId, base]) => ({
          exerciseId,
          sets: [0, 1, 2].map(i => ({ weight: base + progress, unit: 'lb', reps: 10 - i * 2 + (n % 2) })),
        })),
      });
    }
    return workouts;
  }

  const everySet = workout => workout.exercises.flatMap(exercise => Array.isArray(exercise.sets) ? exercise.sets : []);
  const setLabel = set => `${set.weight} ${set.unit} × ${set.reps}`;
  // A logged set in words, the same as the Last workout preview ("Bodyweight × 10", review 1, S5).
  const loggedSet = set => H.setText(set);
  const countLabel = (count, label) => `${count} ${label}${count === 1 ? '' : 's'}`;

  // Pictures and main muscles for the workout card (2026-12-22), from the library's own list. The thumbnails are the ones
  // saved for offline use, so the card looks the same with no signal.
  const exerciseLook = new Map();   // exercise id -> { image, muscles }
  const picture = (id, className) => {
    const box = el('span', { class: className, 'aria-hidden': 'true', 'data-exercise-picture': id });
    const src = exerciseLook.get(id)?.image;
    if (src) {
      const image = el('img', { src, alt: '', decoding: 'async' });
      image.addEventListener('error', () => image.remove());
      box.append(image);
    }
    return box;
  };
  // The main muscles of a workout in its exercises' order, at most four.
  const mainMuscles = slot => [...new Set(slot.exercises.flatMap(({ exerciseId }) => exerciseLook.get(exerciseId)?.muscles ?? []))].slice(0, 4).join('\u00a0· ');   // the dot stays at a line's end

  function exerciseName(id) {
    return exerciseNames.get(id) || id.split('-').map(word => word.charAt(0).toUpperCase() + word.slice(1)).join(' ');
  }

  // ---------- Last workout preview (2026-12-09) ----------
  // Name, day, exercises and sets, and the top lift with its change since last time (homePreviews.lastWorkout). The
  // whole card opens Progress, Workout through its title link, which covers the card (home.css). Every line keeps one
  // height (long names end in "..."), so exercise names landing from the library never move what is below.
  const lastBody = () => $('[data-last-workout-body]');
  const lastEmpty = [...lastBody().childNodes];
  function renderLastWorkout(workouts) {
    const card = $('[data-last-workout]');
    const head = card.querySelector('.home-preview-head');
    const records = window.workoutRecords;
    let setAside = [];
    if (!preview) { try { setAside = workoutStorage.readAnswers().setAside ?? []; } catch { /* none */ } }
    const shown = workouts.length && records ? H.lastWorkout(workouts, { records, setAside, today: iso(new Date()), name: exerciseName }) : null;
    // The sample preview opens nothing: Progress shows your own workouts.
    const linked = Boolean(shown) && !preview;
    card.classList.toggle('is-linked', linked);
    // The link is followed in reading order by the card's sentence, so it needs no description of its own (review 1, S4).
    const title = linked ? el('a', { class: 'home-preview-link', href: 'history.html?view=workout' }, 'Last workout') : 'Last workout';
    // put(): replaceChildren would print a null as the text "null" (review 1, M1), so nothing empty is passed to it.
    // The head is left as it is when it would not change, so keyboard focus on the link survives a redraw from another
    // tab's save (review 2, C5).
    if (linked !== Boolean(head.querySelector('a.home-preview-link'))) {
      put(head, el('h2', { class: 'home-card-title', id: 'last-workout-title' }, title),
        linked ? el('span', { class: 'home-preview-go', 'aria-hidden': 'true' }, '›') : null);
    }
    // Repeat (2026-12-19) stays the same button, so focus survives a redraw. A very old workout without an id, or one with
    // no exercise in it, can't be repeated. The sample preview's workouts aren't saved.
    const again = card.querySelector('[data-repeat]');
    const last = shown?.id && !preview ? workouts.find(workout => workout.id === shown.id) : null;
    // Nor can one whose exercises have all left the library, once that list is in.
    const known = last?.exercises.some(entry => !exerciseNames.size || exerciseNames.has(entry.exerciseId));
    again.hidden = !known || !window.startFlow?.repeat;
    again.setAttribute('aria-label', `Repeat workout: ${shown?.title ?? ''}`);
    again.onclick = () => window.startFlow.repeat(shown.id, again);
    if (!shown) {
      // P7: what will show here. The Workout card above holds the way to start (review 1, C1: one start, not three).
      put(lastBody(), ...lastEmpty);
      card.removeAttribute('data-state');
      return;
    }
    const { lift } = shown;
    put(lastBody(),
      el('p', { class: 'home-last-name', 'aria-hidden': 'true' }, shown.title),
      el('p', { class: 'home-last-meta', 'aria-hidden': 'true' }, shown.meta),
      lift ? el('p', { class: 'home-last-top', 'aria-hidden': 'true' },
        el('span', { class: lift.best ? 'home-last-label home-last-best' : 'home-last-label' }, lift.label), ' ', lift.exercise) : null,
      lift ? el('p', { class: 'home-last-weight', 'aria-hidden': 'true' }, lift.set) : null,
      // The change always has its own line, so the card keeps one height (C6).
      lift ? el('p', { class: 'home-last-change', 'aria-hidden': 'true' }, lift.change ?? '') : null,
      // The card's words in one sentence, for a screen reader (the lines above are for the eye).
      el('p', { class: 'home-sr', id: 'last-workout-said' }, shown.spoken));
    card.dataset.state = lift ? 'top' : 'plain';
  }
  const put = (parent, ...children) => parent.replaceChildren(...children.filter(child => child !== null && child !== undefined));


  // ---------- calendar strip and workout panel ----------
  // The strip covers the current month, and runs on into the next one only as far as the 7 days that show targets.
  // The panel shows the day picked in it. The schedule and the order of
  // workouts come from program.js, and the targets from progression.js. Nothing is worked out here.
  const view = { today: null, selected: null, previewOpen: true, model: null };   // dates are 'YYYY-MM-DD'
  const STATUS = { done: 'Done', skipped: 'Skipped', missed: 'Missed', due: 'Planned', planned: 'Planned', rest: 'Rest' };
  const longDate = text => fmt(parseDate(text), { weekday: 'long', month: 'long', day: 'numeric' });
  const weekdayWord = text => fmt(parseDate(text), { weekday: 'long' });

  function readModel(saved, draft) {
    const today = iso(new Date());
    const now = parseDate(today);
    const monthEnd = iso(new Date(now.getFullYear(), now.getMonth() + 1, 0));
    const ahead = iso(new Date(now.getFullYear(), now.getMonth(), now.getDate() + P.settings.ahead));
    const model = { today, saved, draft, first: iso(new Date(now.getFullYear(), now.getMonth(), 1)), last: ahead > monthEnd ? ahead : monthEnd, program: null, answers: { confirmed: [], setAside: [], oldWarmups: {} }, agenda: { kind: 'none' }, month: new Map(), upcoming: [], byDate: new Map() };
    for (const workout of saved) model.byDate.set(workout.date, [...(model.byDate.get(workout.date) ?? []), workout]);
    try {
      model.program = workoutStorage.readProgram();
      model.answers = workoutStorage.readAnswers();
      model.agenda = P.agenda({ program: model.program, workouts: saved, date: today });
      if (model.agenda.kind === 'program') {
        for (const entry of P.calendar({ program: model.program, workouts: saved, from: model.first, to: model.last, today }) ?? []) model.month.set(entry.date, entry);
        model.upcoming = P.upcoming({ program: model.program, workouts: saved, date: today });
      }
    } catch {
      model.agenda = { kind: 'broken', problems: [] };
    }
    return model;
  }

  // The strip's buttons, scrolling and keys are calendar-strip.js, shared with the Nutrition day screen (2026-12-04);
  // what each day says and which days get a dot are worked out here, as before.
  function renderCalendar(model, recenter) {
    const now = parseDate(model.today);
    const count = Math.round((parseDate(model.last) - parseDate(model.first)) / 86400000) + 1;
    $('[data-calendar-month]').textContent = fmt(now, { weekday: 'short', month: 'short', day: 'numeric' });   // beside the page's h1, Today
    $('[data-calendar]').setAttribute('aria-label', `${fmt(now, { month: 'long', year: 'numeric' })}. Pick a day to see its workout.`);
    const days = Array.from({ length: count }, (unused, i) => {
      const day = new Date(now.getFullYear(), now.getMonth(), i + 1);
      const date = iso(day);
      const nextMonth = day.getMonth() !== now.getMonth();
      const entry = model.month.get(date);
      const logged = model.byDate.has(date);
      const status = entry && entry.status !== 'open' && !(entry.status === 'rest' && logged) ? STATUS[entry.status] : logged ? 'Logged' : '';
      // A teal dot marks a planned or logged workout. The exact status is in the button's label.
      return { date, next: nextMonth, weekday: fmt(day, nextMonth && day.getDate() === 1 ? { month: 'short' } : { weekday: 'short' }), number: String(day.getDate()),
        label: [longDate(date), date === model.today ? 'today' : null, entry?.name, status].filter(Boolean).join(', '),
        dot: logged || ['done', 'due', 'planned', 'missed'].includes(entry?.status) };
    });
    window.calendarStrip.render($('[data-calendar-days]'), { days, selected: view.selected, today: model.today, controls: 'workout-day', recenter, onPick: date => selectDate(date) });
  }

  function selectDate(date, recenter = false) {
    const forward = date >= view.selected;
    const same = date === view.selected;
    view.selected = date;
    renderCalendar(view.model, recenter);
    // Another day slides in from its side of the calendar, inside the card.
    const draw = () => renderPanel(view.model);
    if (window.pageMotion && !same) pageMotion.slide($('[data-workout-panel]'), draw, forward, { frame: $('.workout-feature') }); else draw();
    window.calendarStrip.show($('[data-calendar-days]'), date);
  }

  // The Home tab, on Home: today again.
  window.addEventListener('tab-again', event => {
    event.preventDefault();
    if (view.model && view.selected !== view.model.today) selectDate(view.model.today, true);
  });

  // What the rules ask for next time, in a line. null when they can't say.
  // date: the day the workout will be done, because a break is counted up to that day.
  function targetText(model, exerciseId, plan, date) {
    let result;
    try {
      result = G.nextTargets({ workouts: model.saved, exerciseId, plan, today: date,
        setAside: model.answers.setAside, confirmed: model.answers.confirmed, oldWarmups: model.answers.oldWarmups[exerciseId] });
    } catch {
      return null;
    }
    const sets = countLabel(plan.sets, 'set');
    if (!result.targets.length || result.targets.every(target => target.weight === null)) return `${sets} · you pick the weight · ${plan.repRange[0]}–${plan.repRange[1]} reps`;
    const texts = result.targets.map(target => target.weight === null ? `your weight × ${target.reps}`
      : plan.step === null && target.weight === 0 ? `bodyweight × ${target.reps}` : setLabel(target));
    return texts.every(text => text === texts[0]) ? `${sets} · ${texts[0]}` : texts.join(' · ');
  }

  // The exercises of one planned workout. Targets show only when asked for, and only where they are known:
  // an exercise that also comes up in an earlier workout shows its rep range until that one is done.
  function previewList(model, slot, withTargets) {
    if (!slot.exercises.length) return el('p', { class: 'workout-feature-detail' }, 'This day has no exercises yet.');
    const items = slot.exercises.map(({ exerciseId, plan, waitsOn }) => {
      const planned = `${countLabel(plan.sets, 'set')} · ${plan.repRange[0]}–${plan.repRange[1]} reps`;
      const target = withTargets && !waitsOn ? targetText(model, exerciseId, plan, slot.date > model.today ? slot.date : model.today) : null;
      const waits = withTargets && waitsOn ? `Target set after ${waitsOn.date ? `${weekdayWord(waitsOn.date)}'s` : 'your next'} ${waitsOn.name}` : null;
      return el('li', { class: 'has-picture' }, picture(exerciseId, 'workout-preview-picture'), el('span', { class: 'exercise-name' }, exerciseName(exerciseId)),
        el('span', { class: 'workout-preview-detail' }, target ? `Target: ${target}` : planned),
        waits ? el('span', { class: 'workout-preview-note' }, waits) : null);
    });
    const details = el('details', { class: 'workout-preview' }, el('summary', {}, 'View exercises'), el('ul', { class: 'workout-preview-list' }, ...items));
    details.open = view.previewOpen;
    details.addEventListener('toggle', () => { view.previewOpen = details.open; });
    return details;
  }

  // Under a planned workout's name: how much it is, and its main muscles in the colour they have on the figures. The line
  // of muscles is there before the library is read, so nothing moves when it lands.
  const about = slot => slot.exercises.length ? [
    detail(`${countLabel(slot.exercises.length, 'exercise')} · ${countLabel(slot.exercises.reduce((sum, { plan }) => sum + plan.sets, 0), 'set')}`),
    el('p', { class: 'workout-feature-muscles' }, mainMuscles(slot))] : [];

  const planOf = (model, dayId) => {
    try { return P.plans(model.program, dayId).map(entry => ({ ...entry, waitsOn: null })); } catch { return []; }
  };
  // Every start goes through start-flow.js (2026-12-08), the same path as the tab bar's "+": its addresses and wording.
  // If start-flow.js is ever missing (an old page meeting new scripts mid-update), the same addresses, so Home still draws
  // the rest of the page rather than stopping at the panel (review 2, O1).
  const flow = window.startFlow ?? { EMPTY: 'workout.html?quick=1', RESUME: 'workout.html',
    dayHref: (program, agenda, slot) => `workout.html?day=${encodeURIComponent(slot.dayId)}${slot.date ? `&date=${slot.date}` : ''}&program=${encodeURIComponent(program?.id ?? '')}${agenda?.schedule === 'flexible' ? `&turn=${agenda.turn}` : ''}` };
  const startHref = (model, slot) => flow.dayHref(model.program, model.agenda, slot);
  const primaryLink = (href, label) => el('a', { class: 'button button-primary start-workout-button', href }, el('span', {}, label), el('span', { 'aria-hidden': 'true' }, '→'));
  const textLink = (href, label) => el('a', { class: 'history-link', href }, label);
  const plainButton = (label, run) => {
    const button = el('button', { class: 'button', type: 'button' }, label);
    button.addEventListener('click', run);
    return button;
  };
  const status = text => el('p', { class: 'workout-feature-status' }, text);
  const detail = text => el('p', { class: 'workout-feature-detail' }, text);
  const nextLine = next => next ? `Next workout is ${next.name}${next.date ? ` on ${weekdayWord(next.date)}` : ''}.` : null;

  // A skip is made on the program and the workouts as they are saved now, not as they were when the panel was drawn:
  // another tab may have edited the program or finished a workout since. make(program, workouts, agenda) gives the
  // changed program, or null to leave it. A program that was replaced meanwhile is left alone.
  async function changeProgram(model, make) {
    let failed = false;
    try {
      await workoutStorage.changeProgram(model.program.id ?? null, (latest, workouts) => make(latest, workouts, P.agenda({ program: latest, workouts, date: model.today })));
    } catch {
      failed = true;
    }
    renderDashboard();
    if (failed) {
      $('[data-storage-error]').textContent = 'That change could not be saved in this browser.';
      $('[data-storage-error]').hidden = false;
    }
    $('[data-workout-panel] :is(a.button, button)')?.focus();
  }

  // Today: the draft, a missed workout, today's own workout, or a rest day.
  function todayPanel(model) {
    const { agenda, draft } = model;
    const custom = textLink(flow.EMPTY, 'Start an empty workout');
    // The program as a week; a day of it opens from there.
    const edit = textLink(`program.html${model.program?.id ? `?program=${encodeURIComponent(model.program.id)}` : ''}`, 'View program');
    if (draft) {
      // A quick-start workout is named "Workout", the card's own heading: then the title says it is in progress, once,
      // instead of "Workout / Workout in progress / Workout" (review 1, optional 1).
      const plain = !draft.name || draft.name === 'Workout';
      // The exercise it is on stands behind the name, so Resume and the way back carry its picture (app-navigation.js).
      const on = draft.exercises.find(entry => entry.exerciseId === draft.active) ?? draft.exercises.find(entry => !entry.sets?.length) ?? draft.exercises[0];
      return { art: on ? { exercises: [on] } : null, children: [plain ? null : status('Workout in progress'), el('h3', {}, plain ? 'Workout in progress' : draft.name),
        detail(`Started ${fmt(parseDate(draft.date), { month: 'short', day: 'numeric', year: 'numeric' })} · ${countLabel(draft.exercises.length, 'exercise')} · ${countLabel(everySet(draft).length, 'set')} logged`),
        on ? el('p', { class: 'workout-feature-muscles' }, mainMuscles(draft)) : null,
        el('div', { class: 'workout-feature-actions' }, primaryLink(flow.RESUME, 'Resume workout'))] };
    }
    if (agenda.kind === 'none') {
      return { children: [el('h3', {}, 'Ready to train?'), detail(`Pick ${model.saved?.length ? 'an' : 'your first'} exercise and log sets as you go.`),
        el('div', { class: 'workout-feature-actions' }, primaryLink(flow.EMPTY, 'Start a new workout')),
        el('div', { class: 'workout-feature-links' }, textLink('program.html', 'Set up a program'))] };
    }
    if (agenda.kind === 'broken') {
      return { children: [el('h3', {}, 'Your program needs a look'), detail('Something in it can\'t be read, so no workout is planned. You can still log a workout.'),
        el('div', { class: 'workout-feature-actions' }, primaryLink(flow.EMPTY, 'Start a new workout')),
        el('div', { class: 'workout-feature-links' }, textLink('program.html', 'Set up a program'))] };
    }
    const { open, pending, today, next } = agenda;
    if (open) {
      const slot = model.upcoming.find(entry => entry.dayId === open.dayId && entry.date === open.date) ?? { exercises: planOf(model, open.dayId) };
      const missed = pending.filter(entry => entry.missed);
      const waiting = pending.find(entry => !entry.missed);
      const actions = [primaryLink(startHref(model, open), 'Start workout')];
      if (open.missed || agenda.schedule === 'flexible') actions.push(plainButton(open.missed ? 'Skip' : 'Skip this workout', () => changeProgram(model, (latest, workouts, now) => {
        // Only the workout this button was drawn for is skipped. If it was done or skipped meanwhile, nothing is.
        const still = now.kind === 'program' && now.open && now.open.dayId === open.dayId && (now.open.date ?? null) === (open.date ?? null) && (now.turn ?? null) === (agenda.turn ?? null);
        return still ? P.skip(latest, open.dayId, open.date ?? model.today, agenda.turn) : null;
      })));
      if (missed.length > 1) actions.push(plainButton(`Skip all ${missed.length} missed`, () => changeProgram(model, (latest, workouts) => P.skipMissed({ program: latest, workouts, date: model.today }))));
      const line = open.missed
        ? `Planned for ${longDate(open.date)}. Do it or skip it${missed.length > 1 ? ' to reach the next one' : waiting ? `, and today's ${waiting.name} opens` : ' to move on'}.`
        : agenda.schedule === 'flexible' ? 'You train on your own schedule. This is the next one in order.' : null;
      return { art: slot, children: [status(open.missed ? (missed.length > 1 ? `Missed workout, 1 of ${missed.length}` : 'Missed workout') : agenda.schedule === 'flexible' ? 'Your next workout' : 'Today\'s workout'),
        el('h3', {}, open.name), ...about(slot), line ? detail(line) : null,
        el('div', { class: 'workout-feature-actions' }, ...actions), el('div', { class: 'workout-feature-links' }, custom, edit),
        previewList(model, slot, true)] };
    }
    const heading = today.status === 'done' ? `${today.name} is done` : today.status === 'skipped' ? `${today.name} skipped` : 'Rest day';
    return { rest: true, children: [status(today.status === 'rest' ? 'Today' : 'Today\'s workout'), el('h3', {}, heading),
      nextLine(next) ? detail(nextLine(next)) : null,
      el('div', { class: 'workout-feature-actions' }, primaryLink(flow.EMPTY, 'Start a new workout')),
      el('div', { class: 'workout-feature-links' }, edit)] };
  }

  // A day before today: what was done.
  function pastPanel(model, date) {
    const entry = model.month.get(date);
    // A workout done late shows on the day it was planned for too. Only this program's workouts fill its slots.
    const filled = entry?.status === 'done' ? model.saved.filter(workout => (workout.programId ?? null) === (model.program.id ?? null) &&
      workout.programDayId === entry.dayId && workout.programDate === date && workout.date !== date) : [];
    const done = [...(model.byDate.get(date) ?? []), ...filled];
    const children = [status(longDate(date))];
    if (!done.length) {
      const nothing = entry?.status === 'missed' ? [`Missed: ${entry.name}`, 'It is waiting on today\'s panel. Do it or skip it there.']
        : entry?.status === 'skipped' ? [`Skipped: ${entry.name}`, 'You chose to skip this one.']
          : entry?.status === 'rest' ? ['Rest day', 'Nothing was planned.'] : ['Nothing logged', 'No workout was saved on this day.'];
      children.push(el('h3', {}, nothing[0]), detail(nothing[1]));
    }
    done.forEach((workout, i) => {
      const sets = everySet(workout);
      children.push(el(i ? 'h4' : 'h3', {}, workout.name || entry?.name || 'Workout'),
        detail(`${workout.date !== date ? `Done on ${longDate(workout.date)} · ` : ''}${countLabel(workout.exercises.length, 'exercise')} · ${countLabel(sets.length, 'set')}`),
        workout.note ? detail(`Note: ${workout.note}`) : null,
        el('ul', { class: 'workout-preview-list' }, ...workout.exercises.map(exercise => el('li', {},
          el('span', { class: 'exercise-name' }, exerciseName(exercise.exerciseId)),
          el('span', { class: 'workout-preview-detail' }, exercise.sets.map(set => `${loggedSet(set)}${set.warmup ? ' (warm-up)' : ''}`).join(' · ') +
            (typeof exercise.note === 'string' && exercise.note ? ` · Note: ${exercise.note}` : ''))))),
        workout.id ? el('div', { class: 'workout-feature-links' }, textLink('workout.html?summary=' + encodeURIComponent(workout.id), 'View workout summary →')) : null);
    });
    return { rest: !done.length, children };
  }

  // A day after today: what is planned. Targets show for the next 7 days only.
  function futurePanel(model, date) {
    const entry = model.month.get(date);
    const children = [status(longDate(date))];
    if (model.agenda.kind !== 'program') {
      children.push(el('h3', {}, 'Nothing planned'), detail('Set up a program to plan your days ahead.'));
      return { rest: true, children };
    }
    if (model.agenda.schedule === 'flexible') {
      const { open } = model.agenda;
      children.push(el('h3', {}, `Next: ${open.name}`), detail('You train on your own schedule, so no day is set. This is the next workout in order.'),
        previewList(model, model.upcoming[0] ?? { exercises: planOf(model, open.dayId) }, true));
      return { children };
    }
    if (!entry || entry.status === 'rest') {
      children.push(el('h3', {}, 'Rest day'), detail('Nothing is planned.'),
        el('div', { class: 'workout-feature-actions' }, primaryLink(flow.EMPTY, 'Start a new workout today')));
      return { rest: true, children };
    }
    const soon = model.upcoming.find(slot => slot.dayId === entry.dayId && slot.date === date);
    const slot = soon ?? { exercises: planOf(model, entry.dayId) };
    children.push(el('h3', {}, entry.name), ...about(slot), detail(`Planned for ${weekdayWord(date)}. A workout can't be started before its day, or before a missed one is done or skipped.`),
      previewList(model, slot, Boolean(soon)),
      soon ? null : detail('Targets show for the next 7 days.'));
    return { art: slot, children };
  }

  function renderPanel(model) {
    const date = view.selected;
    const panel = date === model.today ? todayPanel(model) : date < model.today ? pastPanel(model, date) : futurePanel(model, date);
    if (date !== model.today) {
      if (model.draft) panel.children.push(el('div', { class: 'workout-feature-actions' }, primaryLink(flow.RESUME, 'Resume workout')));
      const back = el('button', { class: 'button button-quiet', type: 'button' }, 'Back to today');
      back.addEventListener('click', () => selectDate(model.today, true));
      panel.children.push(el('div', { class: 'workout-feature-links' }, back));
    }
    // The Nutrition card always shows today's food. Its heading says so: "today" while the strip shows today, and
    // today's own day name while another day is picked, so it never reads as that day's (lead's ruling, 2026-12-08).
    const foodTitle = $('#food-title');
    if (foodTitle) foodTitle.textContent = date === model.today ? 'Nutrition today' : `Nutrition, ${weekdayWord(model.today)}`;
    const feature = $('.workout-feature');
    feature.classList.toggle('workout-feature--rest', Boolean(panel.rest));
    // The first exercise's picture stands behind the workout's name.
    const lead = panel.art?.exercises[0]?.exerciseId;
    feature.classList.toggle('has-art', Boolean(lead));
    $('[data-workout-panel]').replaceChildren(...[lead ? picture(lead, 'workout-art') : null, ...panel.children].filter(Boolean));
  }

  function renderDashboard(recenter = false) {
    let saved = [];
    let draft = null;
    let storageError = false;
    try {
      saved = workoutStorage.readWorkouts();
      draft = workoutStorage.readDraft(saved).workout;
    } catch {
      storageError = true;
    }
    $('[data-storage-error]').hidden = !storageError || preview;

    const model = readModel(saved, draft);
    view.model = model;
    // A new day, or a day picked that the strip no longer holds, goes back to today.
    const newDay = view.today !== model.today;
    if (newDay || view.selected < model.first || view.selected > model.last) view.selected = model.today;
    view.today = model.today;
    // The strip is always at the top of Home, before any program or workout exists too.
    const calendar = $('[data-calendar]');
    const calendarWasHidden = calendar.hidden;
    calendar.hidden = false;
    renderCalendar(model, recenter || newDay || calendarWasHidden);
    renderPanel(model);

    const time = workout => Date.parse(workout.finishedAt) || 0;
    const workouts = (preview ? sampleWorkouts() : [...saved]).sort((a, b) => a.date.localeCompare(b.date) || time(a) - time(b));
    // Exercise history left Home on 2026-12-19 (UX run U1): it is on each exercise's profile and on Progress.
    renderLastWorkout(workouts);
    renderWeek(model, workouts);
  }

  // This week's line under the date and the Last week card (home-week.js, 2026-12-19). Home stands without them.
  function renderWeek(model, workouts) {
    let weighIns = [];
    let unit = 'lb';
    try { weighIns = workoutStorage.readBodyweight(); unit = workoutStorage.readUnit(); } catch { /* no weight row */ }
    try {
      window.homeWeek?.draw({ workouts, program: preview ? null : model.program, today: model.today, setAside: model.answers.setAside ?? [], weighIns, unit, preview });
    } catch (error) { console.warn(error); }
  }

  // Exercise names come from the library, so they stay correct as exercises are added. Falls back quietly if
  // the fetch fails (for example when the page is opened straight from disk).
  async function loadLibrary() {
    try {
      const catalog = await window.loadExerciseCatalog();
      for (const { id, name, image, tags } of catalog) {
        exerciseNames.set(id, name);
        exerciseLook.set(id, { image, muscles: tags.filter(tag => tag.key.startsWith('muscle-group:') && tag.muscleRole !== 'secondary').map(tag => tag.label) });
      }
    } catch {
      // Keep the readable fallback names.
    }
  }

  async function init() {
    $('[data-preview-banner]').hidden = !preview;
    setUpWelcome();
    const strip = $('[data-calendar-days]');
    window.calendarStrip.keys(strip, { range: () => view.model, onPick: date => selectDate(date) });
    window.calendarStrip.drag(strip);
    renderDashboard();
    await loadLibrary();
    renderDashboard();
  }

  window.addEventListener('pageshow', event => {
    if (event.persisted) renderDashboard();
  });
  window.addEventListener('storage', event => {
    if (workoutStorage.isWorkoutChange(event)) renderDashboard();
  });
  // home-data.js says so after a restore in this tab (a storage event only reaches other tabs).
  window.addEventListener('workout-data-changed', () => renderDashboard());
  // Back in view on a new day (the installed app left open overnight; review 2, S3): the title, the strip, the workout
  // card and "Last workout: Today" move to the new day, as the Nutrition card already does. Checked every 30 s too.
  const newDay = () => { if (view.today && iso(new Date()) !== view.today) renderDashboard(); };
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') newDay(); });
  setInterval(newDay, 30000);
  init();
})();
