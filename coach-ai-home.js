// Home's row for the AI coach (2026-12-17, step E; review fixes 2026-12-18): <section data-ai-coach hidden> in index.html, under
// the Workout card, so it never pushes Start down. With the coach off or no key it stays hidden and nothing else is loaded.
// What it shows is decided before the first paint from what is saved; later only its words change, never its size. Requests
// start only after Home has been open and visible for 3 seconds, so leaving at once costs nothing and uses up no tries.
(() => {
  'use strict';
  const slot = document.querySelector('[data-ai-coach]');
  if (!slot || new URLSearchParams(location.search).get('preview')) return;
  const el = (tag, className, ...children) => { const node = document.createElement(tag); if (className) node.className = className; node.append(...children.filter(Boolean)); return node; };
  const saved = name => { try { return JSON.parse(localStorage.getItem(`workout-optimizer:${name}`)); } catch { return null; } };
  // The offline worker that served this page (final review S2): the coach's files are loaded late, so if a newer version
  // took over meanwhile they would be that version's, beside this page's storage code. Then the row keeps its saved lines
  // and the next visit to Home does the work. The same test as the "+" button's (app-navigation.js isStale).
  const servedBy = typeof navigator !== 'undefined' && navigator.serviceWorker ? navigator.serviceWorker.controller : null;
  const isStale = () => Boolean(servedBy) && navigator.serviceWorker.controller !== servedBy;
  const isOn = () => saved('coach-ai')?.on === true && Boolean(localStorage.getItem('workout-optimizer:coach-ai-key'));
  const files = [['weeklySets', 'weekly-sets.js'], ['workoutCoach', 'coach.js'], ['workoutEquipment', 'equipment.js'], ['coachAi', 'coach-ai.js'], ['coachAiData', 'coach-ai-data.js'],
    ['coachAiClient', 'coach-ai-client.js'], ['coachAiProgram', 'coach-ai-program.js'], ['coachAiTasks', 'coach-ai-tasks.js']];
  const load = () => Promise.all(files.filter(([name]) => !window[name]).map(([, src]) => new Promise((resolve, reject) => {
    const script = document.createElement('script');
    script.src = src;
    script.async = false;   // in this order
    script.onload = resolve;
    script.onerror = reject;
    document.head.append(script);
  })));
  const todayIso = () => { const now = new Date(); return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`; };
  const shortDay = iso => { const [y, m, d] = iso.split('-').map(Number); return new Date(y, m - 1, d).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' }); };

  // Is there a workout to do today? The app's own first line, or null.
  function trainingLine() {
    try {
      const { workoutStorage: storage, workoutProgram: P } = window;
      const workouts = storage.readWorkouts();
      const today = todayIso();
      const agenda = P.agenda({ program: storage.readProgram(), workouts, date: today });
      return agenda.kind === 'program' && agenda.open && !storage.hasDraft?.() && !workouts.some(workout => workout.date === today) ? `${String(agenda.open.name).trim()} today. Your targets are ready in the logger.` : null;
    } catch { return null; }
  }
  // A lighter week on the program in use: { over: true } once its 7 days are past, { until } while it runs, or null.
  function lighterWeek() {
    const programId = saved('program')?.id ?? null;
    const cards = saved('coach-ai-cards');
    const light = Array.isArray(cards) ? cards.find(card => card?.state === 'done' && card.light && !card.light.offered && card.programId === programId && typeof card.light.back === 'string') : null;
    if (!light) {
      const offer = Array.isArray(cards) && cards.find(card => card?.from === 'app' && card.state === 'open' && card.programId === programId);
      return offer ? { over: true } : null;
    }
    return todayIso() >= light.light.back ? { over: true } : { until: light.light.back };
  }
  const unreadWeek = () => { const weeks = saved('coach-ai-made')?.weeks; const last = Array.isArray(weeks) ? weeks.at(-1) : null; return last && !last.seen ? last : null; };

  const title = el('h2', 'home-coach-title', 'Coach');
  title.id = 'home-coach-title';
  const link = el('a', 'history-link', 'Ask the coach');
  link.href = 'coach.html';
  const line = el('p', 'home-coach-line');
  line.id = 'home-coach-line';
  // A welcome longer than its three lines: the header's Read all opens it, so its arrival never moves the page (fix check F2).
  const more = el('button', 'home-coach-more', 'Read all');
  more.type = 'button';
  more.hidden = true;
  more.setAttribute('aria-controls', line.id);
  more.setAttribute('aria-expanded', 'false');
  more.addEventListener('click', () => {
    const open = line.classList.toggle('is-open');
    more.textContent = open ? 'Show less' : 'Read all';
    more.setAttribute('aria-expanded', String(open));
  });
  const fits = () => { line.classList.remove('is-open'); more.textContent = 'Read all'; more.setAttribute('aria-expanded', 'false'); more.hidden = !line.classList.contains('is-welcome') || line.scrollHeight <= line.clientHeight + 1; };
  const meta = el('p', 'home-coach-meta');
  slot.setAttribute('aria-labelledby', title.id);
  slot.replaceChildren(el('div', 'home-coach-head', title, el('div', '', more, link)), line, meta);

  let welcome = null;   // the app's own line for today, when today is a training day
  // Everything visible is set here, from what is saved, before the first paint.
  function drawSaved() {
    if (!isOn()) { slot.hidden = true; return false; }
    welcome = trainingLine();
    const light = lighterWeek();
    const week = unreadWeek();
    link.textContent = light?.over ? 'Put sets back' : week ? 'Read your week' : 'Ask the coach';
    link.href = light?.over || week ? 'coach.html?view=week' : 'coach.html';
    line.textContent = light?.over ? 'Your lighter week is over. Put your sets back?' : welcome ?? (week ? week.headline || 'Your weekly overview is ready.' : '');
    meta.textContent = light?.until ? `Lighter week: your sets go back on ${shortDay(light.until)}.` : week && (welcome || light) ? 'Your weekly overview is ready.' : '';
    line.hidden = !line.textContent;
    line.classList.toggle('is-welcome', Boolean(welcome) && !light?.over);
    meta.hidden = !meta.textContent;
    slot.hidden = false;
    fits();
    return true;
  }

  let timer = 0;
  let running = false;
  async function work() {
    if (running || document.visibilityState !== 'visible' || !isOn() || isStale()) return;
    running = true;
    try {
      await load();
      const tasks = window.coachAiTasks;
      const snap = await tasks.gather();
      await tasks.closeCalls(snap);   // first, so the welcome names the targets the logger will show
      if (welcome && !lighterWeek()?.over && tasks.ready('welcome')) {
        const now = await tasks.welcome(snap);
        if (now.line && line.textContent !== now.line && document.visibilityState === 'visible') {
          line.textContent = now.line;
          fits();
          line.classList.remove('fade-in'); void line.offsetWidth; line.classList.add('fade-in');
        }
      }
      const made = await tasks.overview(snap);
      // An overview written now changes only the link's words here; its own line comes with the next visit.
      if (made.ok && !made.value.seen && !lighterWeek()?.over) { link.textContent = 'Read your week'; link.href = 'coach.html?view=week'; }
    } catch { /* the saved lines stay */ } finally { running = false; }
  }
  const later = () => { clearTimeout(timer); if (document.visibilityState === 'visible' && isOn()) timer = setTimeout(work, 3000); };
  if (drawSaved()) later();
  document.addEventListener('visibilitychange', () => document.visibilityState === 'visible' ? later() : clearTimeout(timer));
  window.addEventListener('pagehide', () => clearTimeout(timer));
  window.addEventListener('pageshow', event => { if (event.persisted && drawSaved()) later(); });
})();
