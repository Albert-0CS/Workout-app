// The Nutrition tab (named Food until 2026-12-04): the day screen, the add sheet, the amount step, quick add, My foods, saved meals, Copy yesterday,
// and (2c) calorie and macro targets: the setup, the result, typing your own, About your targets, the training-day
// chip and the 2 kg prompt.
// Spec: "Nutrition - Day Log", "Nutrition - Food Entry" and "Nutrition - Targets" in the vault one level up.
// workout-storage.js and program.js are only read here (the unit, weigh-ins, the program calendar).
// Every name, brand and typed text is put on screen with textContent, never parsed as markup (D31).
(() => {
  'use strict';

  const D = window.nutritionData;
  const S = window.nutritionStorage;
  // food-glance.js (G2): its copy paints the first frame, and its build words the day. Missing (an older page with this
  // script), the page is read again once, at the start below.
  const G = window.foodGlance ?? null;
  const $ = selector => document.querySelector(selector);

  // ---------- building elements ----------
  // h('button', { class, text, onclick, ... }, ...children). Text always goes in as textContent.
  function h(tag, attrs = {}, ...children) {
    const node = document.createElement(tag);
    for (const [key, value] of Object.entries(attrs)) {
      if (value === null || value === undefined || value === false) continue;
      if (key === 'class') node.className = value;
      else if (key === 'text') node.textContent = value;
      else if (key === 'value') node.value = value;
      // Through the style object, never a style attribute: the page's Content Security Policy (style-src 'self') blocks
      // inline style attributes, but not styles set from script (2026-12-09; the photo card's choice row uses it).
      else if (key === 'style') node.style.cssText = value;
      else if (key.startsWith('on')) node.addEventListener(key.slice(2), value);
      else node.setAttribute(key, value === true ? '' : String(value));
    }
    for (const child of children.flat(Infinity)) if (child !== null && child !== undefined && child !== false) node.append(child);
    return node;
  }
  const icon = name => h('span', { class: 'app-icon', 'data-icon': name, 'aria-hidden': 'true' });
  const put = (node, ...kids) => node.replaceChildren(...kids.flat(Infinity).filter(kid => kid !== null && kid !== undefined && kid !== false));
  const newId = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`);
  const nowIso = () => new Date().toISOString();
  const { fmtInt, fmtGrams } = D;

  // ---------- state ----------
  // yesterday: the day before the shown day's entries, for Copy yesterday.
  // target: the shown day's targets; todayTarget: today's (the menu, the 2 kg prompt and the setup start from them);
  // profile: your setup answers (settings.profile).
  // bodyFats: your body-fat readings (2d), for the re-check card and the setup's body-fat field.
  // view: 'day' or 'progress' (D27: Progress is the Food tab's second view; ?view=progress opens on it).
  // dots: the days of the strip's month with food logged; extras: the shown day's water and steps records;
  // waterGoal, stepGoal: the settings (null: the defaults). (2026-12-04)
  const state = { today: D.dayKey(), shown: D.dayKey(), latest: null, entries: [], yesterday: [], foods: [], meals: [], target: null, todayTarget: null, profile: null,
    bodyFats: [], dots: [], extras: { water: null, steps: null }, waterGoal: null, stepGoal: null,
    view: 'day' };
  // The Body view (weight, goal, body fat, measurements, photos) moved to the Progress tab on 2026-12-09: an old address
  // or bookmark (nutrition.html?view=progress) goes to history.html?view=body, and nothing else here runs.
  if (new URLSearchParams(location.search).get('view') === 'progress') { location.replace('history.html?view=body'); return; }
  const day = $('[data-day]');
  // The Day | Body switch and the Body panel left this page with it; these stand-ins keep the day screen's code as it was.
  const views = $('[data-views]') ?? document.createElement('div');
  const progressBox = $('[data-progress]') ?? Object.assign(document.createElement('div'), { hidden: true });
  const dock = $('[data-dock]');
  const message = $('[data-message]');
  const menuButton = $('[data-open-menu]');
  const sheet = $('[data-sheet]');
  const body = $('[data-sheet-body]');
  const menu = $('[data-menu]');
  const skippedLine = $('[data-skipped]');
  // The sheet opens and closes through sheet-motion.js; without it, as any dialog. closeSheet gives a promise: after a save
  // wait for it (final: the sheet can't be brought back), so what follows finds the sheet closed.
  const SM = window.sheetMotion;
  let leftAt = 0;   // when the sheet was last told to close: the taps ignored after that count from here
  const closeSheet = options => { leftAt = Date.now(); return SM ? SM.close(sheet, options) : Promise.resolve(sheet.close()).then(() => true); };
  const closeNow = () => { if (SM) SM.closeNow(sheet); else if (sheet.open) sheet.close(); };

  function showMessage(text) {
    // A food log that cannot be read: its copy is not painted again on the next visit (review 1, could 1).
    G?.clear();
    endEarly();
    heldTap = null;
    message.textContent = text;
    message.hidden = false;
    day.hidden = true;
    dock.hidden = true;
    views.hidden = true;
    progressBox.hidden = true;
    menuButton.hidden = true;
    closeNow();
  }

  // ---------- toast with Undo ----------
  // The toast stays rendered as a live region and only its text changes, so screen readers announce it.
  // While a sheet or the menu is open (a modal dialog: the rest of the page is inert and drawn under it),
  // the toast moves inside that dialog, so its message and Undo can be seen and tapped.
  const toastBox = $('[data-toast]');
  const toastText = $('[data-toast-text]');
  const undoButton = $('[data-undo]');
  let undoAction = null;
  let toastTimer = 0;
  // Any other open dialog too (the photo view, 2d): a failed delete there is said where it can be seen (review 2026-12-05).
  function placeToast() {
    const open = [sheet, menu, ...document.querySelectorAll('dialog')].find(dialog => dialog.open);
    const home = open || document.body;
    if (toastBox.parentElement !== home) home.append(toastBox);
  }
  let leaveTimer = 0;
  function clearToast() {
    clearTimeout(leaveTimer);
    toastBox.classList.remove('is-leaving');
    toastBox.setAttribute('data-empty', '');
    toastText.textContent = '';
    undoButton.hidden = true;
    undoAction = null;
  }
  // When its time is up the message leaves with a short exit (.is-leaving, about 140 ms, D1's --motion-exit) before it is
  // emptied; anything else that clears it (a new sheet, a new view) does so at once.
  function toastTimeUp() {
    if (calm()) { clearToast(); return; }
    toastBox.classList.add('is-leaving');
    leaveTimer = setTimeout(clearToast, 140);
  }
  // label: the button's word; "Put back" after water's Undo button, so two buttons named Undo never do opposite things
  // (review 2026-12-05, S3).
  function toast(text, undo = null, label = 'Undo') {
    placeToast();
    undoAction = undo;
    undoButton.hidden = !undo;
    undoButton.textContent = label;
    clearTimeout(leaveTimer);
    toastBox.classList.remove('is-leaving');
    toastBox.removeAttribute('data-empty');
    toastText.textContent = text;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(toastTimeUp, 6000);
  }
  undoButton.addEventListener('click', async () => {
    const run = undoAction;
    if (!run) return;
    undoAction = null;
    clearTimeout(toastTimer);
    clearToast();
    try {
      await run();
    } catch (error) {
      console.warn(error);
      // Kept, so Undo can be tried again.
      toast('That could not be undone. Try again.', run);
    }
  });
  const saveFailed = () => toast('That could not be saved. Try again.');

  // ---------- painted from the copy, before the read (G2) ----------
  // A tap on the day screen, the dock or the menu button while it shows the copy is held (the controls need the read) and
  // made once after the read: only the last one, found again by its own mark.
  let heldTap = null;
  const isEarly = () => day.hasAttribute('data-early');
  function endEarly() {
    if (!isEarly()) return;
    delete day.dataset.early;
    day.removeAttribute('aria-busy');
    $('[data-recheck]').style.minHeight = '';
  }
  document.addEventListener('click', event => {
    if (!isEarly()) return;
    const control = event.target.closest?.('button, a, [role="button"]');
    if (!control || !(day.contains(control) || dock.contains(control) || control === menuButton)) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    const attr = [...control.attributes].find(a => a.name.startsWith('data-'));
    // By its mark and value (a day in the strip, a step), else by its mark alone (Undo's value is the add it takes back).
    heldTap = attr ? [`[${attr.name}${attr.value ? `="${CSS.escape(attr.value)}"` : ''}]`, `[${attr.name}]`] : null;
  }, true);
  // A tap held on a screen you then left is not made when you come back (the back/forward cache keeps the page as it was).
  window.addEventListener('pagehide', () => { heldTap = null; });
  function replayTap() {
    const selectors = heldTap;
    heldTap = null;
    const node = selectors ? selectors.map(selector => document.querySelector(selector)).find(Boolean) : null;
    if (node && !node.disabled && node.getClientRects().length) node.click();
  }
  // The room the 2 kg prompt takes between the totals and water and steps (0 without it), kept with the copy.
  function promptRoom() {
    try {
      const extras = $('[data-extras]');
      const gap = extras.getBoundingClientRect().top - $('[data-summary]').getBoundingClientRect().bottom - parseFloat(getComputedStyle(extras).marginTop);
      return gap > 0.5 ? { height: Math.round(gap * 10) / 10, width: innerWidth } : null;
    } catch {
      return null;
    }
  }

  // ---------- loading a day ----------
  // Home's Add food links to nutrition.html?add=1: the add sheet opens once, after the first day has loaded.
  let askedToAdd = new URLSearchParams(location.search).get('add') === '1';
  // Home's links say ?water=1 or ?steps=1; Settings' rows (2026-12-19) say ?targets=1, ?water=goal and ?steps=goal.
  const askedWith = key => new URLSearchParams(location.search).get(key);
  let askedFor = ['water', 'steps'].find(key => ['1', 'goal'].includes(askedWith(key))) ?? (askedWith('targets') === '1' ? 'targets' : null);
  // The first run (first-run.js) also sends the goal picked there, and then=program when the program setup comes next.
  // Since 2026-12-21 it comes after '#' (never sent to the host); an older address with ?goal= still works.
  const sentAim = new URLSearchParams(location.hash.slice(1)).get('goal') ?? askedWith('goal');
  const askedAim = askedFor === 'targets' && D.goals.includes(sentAim) ? sentAim : null;
  let goOn = null;   // opens the first run's next page, while its targets sheet is open
  const askedThen = askedFor === 'targets' && askedWith('then') === 'program';
  let cameWith = '';   // the address the targets were asked for with: the setup's one reload goes back to it
  const askedGoal = askedFor !== null && askedWith(askedFor) === 'goal';
  let loadCount = 0;
  async function load() {
    const ticket = ++loadCount;
    const shown = state.shown;
    renderDate();
    try {
      // The strip runs from its lead-in (in a month's first week) to the month's end, so its food days are read for all of it.
      const month = D.stripRange(shown, shown);
      const [entries, latest, target, foods, meals, yesterday, todayTarget, profile, targetsOff, notNow, bodyFats, dots, extras, waterGoal, stepGoal] = await Promise.all([S.entriesForDay(shown), S.latestEntryDay(), S.targetFor(shown), S.allFoods(),
        S.allMeals(), S.entriesForDay(D.addDays(shown, -1), { count: false }), S.targetFor(state.today, { count: false }), S.readSetting('profile'),
        S.targetsOffOn(state.today), S.readSetting('recheckNotNow'), S.bodyFatReadings(), S.entryDaysBetween(month.from, month.monthEnd), S.dayExtras(shown),
        S.readSetting('waterGoal'), S.readSetting('stepGoal')]);
      if (ticket !== loadCount) return;
      const was = isEarly() ? null : state.loaded;
      Object.assign(state, { entries, latest, target, foods, meals, yesterday, todayTarget, profile, targetsOff, notNow, bodyFats, dots, extras, waterGoal, stepGoal, loaded: shown });
      // Another day slides in from its side; a change to the day shown glides: a new food opens, a deleted one closes.
      const dayBody = $('[data-day-body]');
      if (!window.pageMotion || !dayBody || !was) render();
      else if (was !== shown) pageMotion.slide(dayBody, render, shown > was, { frame: null });
      else pageMotion.shift(dayBody, render, { items: ':scope > *, .slot, .slot > *, .entries > *' });
      // Records that failed their check are left out (D31); say so quietly rather than lose them silently.
      const skipped = Object.values(S.skipped()).reduce((sum, count) => sum + count, 0);
      skippedLine.hidden = !skipped;
      skippedLine.textContent = skipped === 1 ? '1 saved record could not be read, so it is not shown.' : `${skipped} saved records could not be read, so they are not shown.`;
      // A tap held while the copy showed (G2) gives way to what the address asked for.
      if (askedToAdd || askedFor) heldTap = null; else if (heldTap) replayTap();
      if (askedToAdd) {
        askedToAdd = false;
        // The slot comes from the clock now, not from Home (its page may be hours old). The address loses ?add=1,
        // so a reload or a return through Back does not open the sheet again.
        openAdd();
        history.replaceState(null, '', 'nutrition.html');
      } else if (askedFor) {
        // Home's water and steps links (2026-12-04): ?water=1 or ?steps=1 opens that sheet once, on today. ?targets=1
        // opens the targets the same way, and =goal opens the water or steps sheet at its daily goal.
        const open = askedFor;
        askedFor = null;
        if (open === 'targets') cameWith = location.search + location.hash;
        history.replaceState(null, '', 'nutrition.html');
        // Done then leaves focus on the card's own button, never the page (review 2026-12-04, optional 5).
        if (state.view === 'day' && state.shown === state.today) {
          extraOpener = open === 'targets' ? (state.todayTarget ? 'data-open-menu' : 'data-set-targets') : open === 'water' ? 'data-water-edit' : 'data-steps-edit';
          begin();
          if (open === 'targets') {
            // Saved or not, closing the sheet goes on to the program setup picked in the first run.
            if (askedThen && window.targetSteps) {
              const go = () => { location.href = 'program.html?new=1'; };
              const onClose = () => { goOn = null; go(); };
              sheet.addEventListener('close', onClose, { once: true });
              goOn = () => {
                sheet.removeEventListener('close', onClose);
                goOn = null;
                window.addEventListener('pagehide', closeNow, { once: true });
                go();
              };
            }
            showTargetSetup(setupDraft(askedAim));
          } else if (open === 'water') showWater(); else showSteps();
          const goal = askedGoal ? body.querySelector(`[data-${open}-goal]`) : null;
          goal?.focus({ preventScroll: true });
          goal?.scrollIntoView({ block: 'center' });
        }
      }
    } catch (error) {
      if (ticket !== loadCount) return;
      console.warn('Food log could not be read.', error);
      showMessage('Your nutrition log could not be read in this browser. Reload the page to try again. Your workouts are not affected.');
    }
  }

  const lastDay = () => D.lastDay(state.today, state.latest);
  function goTo(key) {
    if (!D.isDay(key)) return;
    state.shown = key > lastDay() ? lastDay() : key;
    load();
  }

  // The Nutrition tab, on Nutrition: today again.
  window.addEventListener('tab-again', event => {
    event.preventDefault();
    if (state.shown !== state.today) goTo(state.today);
  });

  // D30: an installed app stays in memory overnight. Back in the foreground on a new date, a screen that
  // showed today moves to the new today; a day picked on purpose stays (its "Today" label still updates).
  function checkToday() {
    const now = D.dayKey();
    if (now === state.today) return;
    state.shown = D.dayAfterReturn(state.shown, state.today, now);
    state.today = now;
    if (!day.hidden) load();
    if (!progressBox.hidden) window.foodProgress?.open();
  }
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') checkToday(); });
  // Back to this page from the back/forward cache (from Home, where water or a weigh-in may have been added): read the
  // day, or Progress, again (M1, review 2026-12-04).
  window.addEventListener('pageshow', event => {
    const before = state.today;
    checkToday();
    if (!event.persisted || state.today !== before) return;
    if (!day.hidden) load();
    if (!progressBox.hidden) window.foodProgress?.open();
  });
  window.addEventListener('focus', checkToday);
  setInterval(checkToday, 30000);

  // ---------- the day screen ----------
  function renderDate() {
    const { shown, today } = state;
    $('[data-date-title]').textContent = D.dayTitle(shown, today);
    $('[data-date-sub]').textContent = D.dayDate(shown, today);
    $('[data-pick-date]').setAttribute('aria-label', `${D.dayTitle(shown, today)}, ${D.dayDate(shown, today)}. Pick a day`);
    $('[data-step="1"]').disabled = shown >= lastDay();
    put($('[data-under-date]'), shown !== today
      ? h('button', { class: 'button button-link', type: 'button', text: 'Back to today', 'data-back-today': true, onclick: () => goTo(state.today) })
      : null);
    renderStrip();
  }

  // ---------- the calendar strip (2026-12-04, D80, D81) ----------
  // Home's strip (calendar-strip.js), for the month of the day shown, up to the last day you can open. A dot marks a day
  // with food logged (entries only; never water, steps or weigh-ins). A tap moves the day log to that day.
  const strip = $('[data-strip-days]');
  let stripMonth = null;
  // The strip's words, from formatters made once (G1's measure, item 6: a toLocaleDateString call per day of the month was
  // the largest item on this page's first screen). Each gives what toLocaleDateString gave with the same options. A
  // formatter keeps the time zone it was made in, so these work in UTC on the calendar date at UTC midnight (as
  // history.js does): the words are the date's own in every zone, and stay right after a zone change with the page open.
  const dateWords = {
    long: new Intl.DateTimeFormat('en-US', { weekday: 'long', month: 'long', day: 'numeric', timeZone: 'UTC' }),
    weekday: new Intl.DateTimeFormat('en-US', { weekday: 'short', timeZone: 'UTC' }),
    month: new Intl.DateTimeFormat('en-US', { month: 'short', timeZone: 'UTC' }),
    monthYear: new Intl.DateTimeFormat('en-US', { month: 'long', year: 'numeric', timeZone: 'UTC' }),
  };
  const utcDate = key => { const [y, m, d] = key.split('-').map(Number); return new Date(Date.UTC(y, m - 1, d || 1)); };
  const longDay = key => dateWords.long.format(utcDate(key));
  const stripRangeNow = () => D.stripRange(state.shown, lastDay());
  function renderStrip() {
    if (!strip || !window.calendarStrip) return;
    const { first, from, last, monthEnd } = stripRangeNow();
    const dots = new Set(state.dots);
    const days = [];
    for (let date = from; date <= monthEnd; date = D.addDays(date, 1)) {
      const d = Number(date.slice(8));
      const when = utcDate(date);
      const off = date > last;
      // The lead-in from the month before is drawn as Home draws the next month's first days; the month's 1st then
      // shows its month's name in place of the weekday.
      const before = date < first;
      days.push({ date, next: before, weekday: from < first && date === first ? dateWords.month.format(when) : dateWords.weekday.format(when),
        number: String(d), dot: !off && dots.has(date), off,
        label: [longDay(date), date === state.today ? 'today' : null, off ? 'not yet' : dots.has(date) ? 'food logged' : null].filter(Boolean).join(', ') });
    }
    const month = first.slice(0, 7);
    const monthName = dateWords.monthYear.format(utcDate(month));
    $('[data-strip-month]').textContent = monthName;
    $('[data-strip]').setAttribute('aria-label', `${monthName}. Pick a day to see its food.`);
    // A new month (or the first drawing) brings the day shown to the middle; otherwise the strip stays where it was
    // scrolled, moving only as far as needed to keep the day shown in sight (never the page).
    const laidOut = strip.clientWidth > 0;
    const recenter = laidOut && stripMonth !== month;
    if (laidOut) stripMonth = month;
    window.calendarStrip.render(strip, { days, selected: state.shown, today: state.today, controls: 'food-day', recenter, keepInView: true, onPick: pickDay });
  }
  function pickDay(date) {
    goTo(date);
    window.calendarStrip.show(strip, state.shown);
  }
  if (strip && window.calendarStrip) {
    // The arrows cross a month's edge as Previous and Next do (optional 9); Home and End stay within the strip.
    window.calendarStrip.keys(strip, { range: () => { const r = stripRangeNow(); return { first: r.from, last: r.last }; }, onPick: pickDay,
      beyond: (date, step) => D.addDays(date, step) });
    window.calendarStrip.drag(strip);
  }

  // ---------- motion (design principles P1 to P3, 2026-12-09) ----------
  // Bars and goal circles fill from the value they last showed to the new one (P3), from empty the first time, so a
  // number landing is seen to move (450 ms); under reduced motion they show the new value at once. key: which bar or
  // circle, kept across redraws. unit: '%' for a bar, '' for a circle.
  const calm = () => { try { return window.matchMedia('(prefers-reduced-motion: reduce)').matches; } catch { return true; } };
  // still: painting from the copy (G2, review 1 M1). The bars and circles are drawn at the copy's values with no fill
  // movement, so the read moves one only when its number changed, from where the copy put it.
  const lastFill = new Map();
  let still = false;
  function fillTo(node, key, to, unit) {
    const from = lastFill.get(key) ?? 0;
    lastFill.set(key, to);
    node.style.setProperty('--fill', `${to}${unit}`);
    if (still || from === to || calm()) return;
    node.style.setProperty('--fill', `${from}${unit}`);
    const start = performance.now();
    const step = now => {
      if (!node.isConnected) return;
      // A frame's time can be a little before start: never below the starting value.
      const t = Math.min(1, Math.max(0, (now - start) / 450));
      node.style.setProperty('--fill', `${Math.round((from + (to - from) * (1 - (1 - t) ** 3)) * 10) / 10}${unit}`);
      if (t < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }
  // A short pulse on what just changed (P1): the meal's totals, a new row, the water circle, a saved food's name. The
  // class is taken off and put back, so a second log replays it; CSS runs it only without reduced motion.
  function pulse(node, name = 'is-bumped') {
    if (!node) return;
    node.classList.remove(name);
    void node.offsetWidth;
    node.classList.add(name);
    node.addEventListener('animationend', () => node.classList.remove(name), { once: true });
  }

  function bar(progress, extra = '', key = null) {
    const node = h('div', { class: `bar${extra ? ' ' + extra : ''}${progress.isOver ? ' is-over' : ''}`, 'aria-hidden': 'true' }, h('i'));
    if (key) fillTo(node, `bar-${key}`, progress.fill, '%');
    else node.style.setProperty('--fill', `${progress.fill}%`);
    return node;
  }

  // The numbers and words come from nutritionData.daySummary, which Home will share.
  function macroBlock(line) {
    return h('div', { class: 'macro', 'data-macro': line.key, role: 'img', 'aria-label': line.label },
      h('p', { class: 'macro-head', text: line.name, 'aria-hidden': 'true' }),
      h('p', { class: 'macro-nums', 'aria-hidden': 'true' }, h('span', { text: line.text }), ' ', h('small', { text: line.unit })),
      line.progress ? bar(line.progress, '', line.key) : null,
      line.progress ? h('p', { class: `macro-left${line.progress.isOver ? ' is-over' : ''}`, text: line.rest, 'aria-hidden': 'true' }) : null);
  }

  // view: foodGlance.build's, from the read, or (before the read, today only) the copy it saved (G2, 2026-12-21).
  function renderSummary(view) {
    const summary = view;
    const { kcal } = summary;
    // The day's diet style in small type next to "of 2,370 kcal" (DS15); an unknown id shows no name.
    const styleName = view.style;
    const top = h('div', { 'data-kcal': kcal.eaten, role: 'img', 'aria-label': styleName ? `${kcal.label}. Diet style: ${styleName}` : kcal.label },
      h('p', { class: 'kcal-line', 'aria-hidden': 'true' },
        h('span', { class: 'kcal-value', text: kcal.text, 'data-total-kcal': true }),
        h('span', { class: 'kcal-of', text: kcal.of }),
        styleName ? h('span', { class: 'kcal-style', 'data-day-style': true, text: styleName }) : null),
      kcal.progress ? h('p', { class: `kcal-left${kcal.progress.isOver ? ' is-over' : ''}`, text: kcal.rest, 'aria-hidden': 'true' }) : null,
      kcal.progress ? bar(kcal.progress, 'bar-kcal kcal-ring', 'kcal') : null);
    // No targets for this day: plain totals, no bars and no "left" (the words are worked out in food-glance.js).
    const { note } = view;
    // With no targets today, Set your targets opens the setup; About your targets is always there (Day Log note).
    const links = h('div', { class: 'target-links' },
      view.setTargets ? h('button', { class: 'button', type: 'button', text: 'Set your targets', 'data-set-targets': true, onclick: () => { begin(); showTargetSetup(); } }) : null,
      h('button', { class: 'button button-link', type: 'button', text: 'About your targets', 'data-about-targets': true, onclick: () => { begin(); showTargetsAbout(); } }));
    // Keto and Lower carb count net carbs (D128): the fibre taken off is named, so the carbs line can be checked.
    const fibreOff = view.fibre;
    put($('[data-summary]'), top, h('div', { class: 'macros' }, summary.macros.map(macroBlock)),
      fibreOff ? h('p', { class: 'summary-note', 'data-fibre-off': true, text: fibreOff }) : null,
      note ? h('p', { class: 'summary-note', text: note }) : null, links);
  }

  // ---------- the training-day chip (D24) ----------
  // From your program, read only: "Training day: Upper A" or "Rest day" on a dated schedule; on your own schedule only
  // a day with a workout logged ("Trained today: Push"). Hidden with no program, before it starts, or if anything
  // cannot be read. Information only: there is no training-day target.
  function chipText(day) {
    const WS = window.workoutStorage;
    const P = window.workoutProgram;
    if (!WS || !P) return null;
    try {
      const program = WS.readProgram();
      if (!program) return null;
      const workouts = WS.readWorkouts();
      if (program.schedule === 'flexible') {
        const done = workouts.filter(workout => workout.date === day);
        if (!done.length) return null;
        const name = done[0].name || program.days?.find(programDay => programDay.id === done[0].programDayId)?.name || 'Workout';
        return `${day === state.today ? 'Trained today' : 'Trained'}: ${name}`;
      }
      if (typeof program.startDate !== 'string' || day < program.startDate) return null;
      const [entry] = P.calendar({ program, workouts, from: day, to: day, today: state.today }) ?? [];
      if (!entry) return null;
      // What happened on the day, not only the plan (review 2026-12-03): a workout logged on a rest day says so, and
      // "done" needs this day's own workout for the slot (a missed one done later is done, but not on this day).
      const logged = workouts.filter(workout => workout.date === day);
      const trained = logged.length ? (logged[0].name || program.days?.find(programDay => programDay.id === logged[0].programDayId)?.name || 'Workout') : null;
      if (entry.status === 'rest') return trained ? `Rest day, trained: ${trained}` : 'Rest day';
      if (entry.status === 'skipped') return trained ? `Rest day: ${entry.name} skipped, trained: ${trained}` : `Rest day: ${entry.name} skipped`;
      if (logged.some(workout => workout.programDayId === entry.dayId && workout.programDate === day)) return `Training day: ${entry.name}, done`;
      return trained ? `Training day: ${entry.name}, trained: ${trained}` : `Training day: ${entry.name}`;
    } catch {
      return null;
    }
  }
  function renderChip() {
    const chip = $('[data-chip]');
    const text = chipText(state.shown);
    chip.hidden = !text;
    chip.textContent = text ?? '';
  }

  // ---------- the 2 kg prompt ----------
  // When the latest weigh-in since today's targets were set is more than 2 kg (4.4 lb) from the weight they were
  // worked out from, a gentle offer to work them out again. It never changes the targets by itself. From 2d it
  // compares the weight trend instead.
  const unitNow = () => { try { return window.workoutStorage?.readUnit() === 'kg' ? 'kg' : 'lb'; } catch { return 'lb'; } };
  const weighIns = () => { try { return window.workoutStorage?.readBodyweight() ?? []; } catch { return []; } };
  // Also when Lose is in force and your saved body fat is under the line for your sex (D49). Not now hides it until a
  // weigh-in on another date, or another body fat (remembered in settings, recheckNotNow, which is never in a backup).
  // 2d: the body fat is the newer of your latest logged reading and the one saved with your answers (review 2026-12-03,
  // optional 5), and the weight is your trend, as the Targets note says.
  const fatNow = () => D.bodyFatNow({ records: state.bodyFats, profile: state.profile && typeof state.profile === 'object' ? state.profile : null, target: state.todayTarget });
  function renderRecheck() {
    const box = $('[data-recheck]');
    const now = fatNow();
    const profile = { ...(state.profile && typeof state.profile === 'object' ? state.profile : {}), bodyFat: now ? now.value : null };
    const check = state.shown === state.today ? D.recheck(state.todayTarget, weighIns(), profile) : null;
    if (!check || check.date === state.notNow) { put(box); return; }
    const unit = unitNow();
    const text = check.kind === 'lowFat'
      ? `Your ${now?.from === 'log' ? 'latest body fat reading' : 'saved body fat'} is ${check.bodyFat} %, under ${check.line} %. Losing weight isn't offered at this body fat. You can maintain or gain. Work your targets out again?`
      : `Your weight trend is ${D.weekly(check.kg, unit)} ${check.kg > 0 ? 'up' : 'down'} from when you set your targets. Work them out again with your new weight?`;
    const notNow = async () => {
      try {
        await S.saveSetting('recheckNotNow', check.date);
      } catch (error) {
        console.warn(error);
        saveFailed();
        return;
      }
      state.notNow = check.date;
      renderRecheck();
      // The prompt is gone: the next first frame keeps no room for it (G2).
      if (state.shown === state.today) G.setHold(null);
      $('[data-about-targets]')?.focus();
    };
    put(box, h('div', { class: 'recheck', 'data-recheck-prompt': check.kind, role: 'region', 'aria-label': 'Your targets' },
      h('p', { text }),
      h('div', { class: 'recheck-actions' },
        h('button', { class: 'button', type: 'button', text: 'Work it out again', 'data-recheck-go': true, onclick: () => { begin(); showTargetSetup(); } }),
        h('button', { class: 'button button-link', type: 'button', text: 'Not now', 'data-recheck-later': true, onclick: notNow }))));
  }

  // ---------- water, steps and the last weigh-in (2026-12-04, D79 to D92) ----------
  // Standalone: none of them counts toward calories, macros or the diet style. Water and steps are one record a day in
  // the measurements store (the day's total), with no tombstones (D9), so clearing a day is honest about a backup.
  // A goal circle: filled to the share of the goal, with the percent inside, so it never relies on colour alone.
  // Its words are on the element that holds it (role img), so a screen reader hears "Water 1,200 of 1,893 ml, 63 %".
  function ring(progress, kind) {
    const node = h('span', { class: `goal-ring goal-ring-${kind}${progress.done ? ' is-done' : ''}`, 'aria-hidden': 'true' },
      h('span', { class: `goal-ring-text${D.ringText(progress.percent).length > 4 ? ' is-long' : ''}`, text: D.ringText(progress.percent) }));
    fillTo(node, `ring-${kind}`, progress.fill, '');
    return node;
  }
  const whenText = day => (day === state.today ? 'today' : `on ${D.dayDate(day, state.today)}`);
  const clearNote = 'A backup made before you clear a day still has it, and restoring that backup brings it back.';

  // Focus is kept where it was when the cards are drawn again (after a save), and comes back to the button that opened
  // a sheet when the sheet closes with focus nowhere, so it never falls to the page itself.
  const extraKeys = ['data-water-quick', 'data-water-undo', 'data-water-edit', 'data-steps-edit', 'data-last-weight'];
  let extraOpener = null;
  const focusExtra = key => document.querySelector(`[${key}]`)?.focus({ preventScroll: true });
  sheet.addEventListener('close', () => {
    const key = extraOpener;
    extraOpener = null;
    if (key) setTimeout(() => { if (!sheet.open && (document.activeElement === document.body || !document.activeElement)) focusExtra(key); }, 0);
  });
  function renderExtras(view) {
    const box = $('[data-extras]');
    if (!box) return;
    const had = extraKeys.find(key => document.activeElement?.hasAttribute?.(key) && box.contains(document.activeElement)) ?? null;
    const unit = unitNow();
    const { water, steps, lastAdd } = view;
    const quick = D.waterQuick(unit);
    const weight = D.lastWeighIn(weighIns(), state.shown, unit);
    const words = (name, text, rest, go = false) => h('span', { class: 'extra-words', 'aria-hidden': 'true' },
      h('span', { class: 'extra-name' }, name, go ? h('span', { class: 'extra-name-go', text: ' ›' }) : null), h('span', { class: 'extra-nums' }, h('span', { text }), h('small', { text: rest })));
    const weightLabel = weight ? `Last weigh-in: ${weight.text} on ${D.dayDate(weight.day, state.today)}. Open Body` : 'Last weigh-in: no weigh-in yet. Open Body';
    put(box,
      h('div', { class: 'extra-cards' },
        h('div', { class: 'extra', 'data-extra': 'water' },
          // The circle and numbers open the Water sheet, as Home's row does, so the card keeps one row of buttons and its
          // height (D91, changed 2026-12-05 with the Undo button; before: an Edit button beside the quick add).
          h('button', { class: 'extra-open', type: 'button', 'aria-label': `${water.label}. Edit water`, 'data-water-edit': true, onclick: () => { extraOpener = 'data-water-edit'; begin(); showWater(); } },
            // No role or name of its own: its words are in the button's name (review 2026-12-05).
            h('span', { class: 'extra-top', 'data-water-total': water.ml }, ring(water, 'water'), words('Water', water.text, ` / ${water.goalText} ${water.unit}`, true))),
          h('div', { class: 'extra-actions' },
            h('button', { class: 'button extra-quick', type: 'button', text: quick.text, 'aria-label': `${quick.text} of water`, 'data-water-quick': true, onclick: quickWater }),
            // Undo (D100, 2026-12-05, your direction): takes back the day's most recent add; again, the one before. Always
            // there, so the card never shifts; off (and drawn faint) when there is no add to take back.
            h('button', { class: 'button button-link extra-undo', type: 'button', text: 'Undo', 'data-water-undo': lastAdd === null ? '' : String(lastAdd), disabled: lastAdd === null,
              'aria-label': lastAdd === null ? 'Undo the last water add: nothing to undo' : `Undo the last water add, ${D.waterSpoken(lastAdd, water.unit)}`, onclick: undoLastWater }))),
        h('div', { class: 'extra', 'data-extra': 'steps' },
          h('div', { class: 'extra-top', role: 'img', 'aria-label': steps.label, 'data-steps-total': steps.steps }, ring(steps, 'steps'), words('Steps', steps.text, ` / ${steps.goalText}`)),
          h('div', { class: 'extra-actions' },
            h('button', { class: 'button', type: 'button', text: steps.steps ? 'Change steps' : 'Enter steps', 'data-steps-edit': true, onclick: () => { extraOpener = 'data-steps-edit'; begin(); showSteps(); } })))),
      h('button', { class: 'row extra-weight', type: 'button', 'data-last-weight': weight ? weight.day : '', 'aria-label': weightLabel, onclick: () => showView('progress') },
        h('span', { class: 'row-main' }, h('span', { class: 'row-name', text: 'Last weigh-in' }),
          h('span', { class: 'row-sub', text: weight ? D.dayDate(weight.day, state.today) : 'No weigh-in yet' })),
        h('span', { class: 'row-nums' }, weight ? h('span', { text: weight.text }) : null, h('span', { class: 'extra-go', 'aria-hidden': 'true', text: '›' }))));
    // The Undo button turns off when nothing is left to take back: focus then goes to the quick add, not the page.
    if (had) { focusExtra(had); if (!box.contains(document.activeElement)) focusExtra('data-water-quick'); }
    // P1: water just added, the circle pulses once as it fills (2026-12-09).
    if (waterBumped) pulse(box.querySelector('.goal-ring-water'));
    waterBumped = false;
  }
  let waterBumped = false;

  const putBack = (before, id) => S.changeMeasurements(before ? { put: [before] } : { remove: [id] });
  // Undo of an add takes off what was added, in one transaction, so water added meanwhile (Home, another window) stays,
  // and says so when the day changed since (review 2026-12-04, optional 3).
  const undoAdd = (day, ml, wrote, shownIn) => async () => {
    const done = await S.undoWater(day, ml, wrote);
    await load();
    if (done.error) toast(done.error);
    else if (done.changed) toast(`Took ${D.waterText(ml, shownIn)} off. Water added or changed since then is kept.`);
  };
  // The Undo button (D100): the day shown's most recent add taken back, in one transaction; its message can put it back.
  const undoLastWater = () => once(async () => {
    if (state.loaded !== state.shown) return;
    const day = state.loaded;
    const shownIn = D.waterUnit(unitNow());
    let done;
    try {
      done = await S.undoLastWater(day, nowIso());
    } catch (error) {
      console.warn(error);
      saveFailed();
      return;
    }
    await load();
    if (done.error) { toast(done.error); return; }
    toast(`Took back ${D.waterText(done.ml, shownIn)}. ${D.waterText(done.record ? done.record.value : 0, shownIn)} ${whenText(day)}.`, async () => {
      const again = await S.addWater(day, done.ml, nowIso());
      await load();
      if (again.error) toast(again.error);
    }, 'Put back');
  });
  // +500 ml (or +16 oz): one tap adds to the day shown, in one transaction, with Undo.
  const quickWater = () => once(async () => {
    if (state.loaded !== state.shown) return;
    const day = state.loaded;
    const unit = unitNow();
    const quick = D.waterQuick(unit);
    let done;
    try {
      done = await S.addWater(day, quick.ml, nowIso());
    } catch (error) {
      console.warn(error);
      saveFailed();
      return;
    }
    if (done.error) { toast(done.error); return; }
    waterBumped = true;
    await load();
    toast(`Added ${quick.text.slice(1)} of water. ${D.waterText(done.record.value, D.waterUnit(unit))} ${whenText(day)}.`, undoAdd(day, quick.ml, done.record, D.waterUnit(unit)));
  });

  // The water sheet: add an amount, change the day's total (0 clears the day), and the daily goal.
  // One sheet, three saves: each refuses while another field holds something not saved, so a tap never throws typing
  // away (review 2026-12-04, optional 1). opened: what the total and goal fields opened with.
  function showWater(typed = {}, errors = {}, opened = null) {
    const day = sheetDay;
    const unit = unitNow();
    const shownIn = D.waterUnit(unit);
    const record = day === state.loaded ? state.extras.water : null;
    const summary = D.waterSummary(record, state.waterGoal, unit);
    const start = opened ?? { total: summary.ml ? D.waterNumber(summary.ml, shownIn).replace(/,/g, '') : '0', goal: D.waterNumber(summary.goalMl, shownIn).replace(/,/g, '') };
    const amount = numberInput(typed.amount ?? '', 'decimal', { 'data-water-amount': true });
    const total = numberInput(typed.total ?? start.total, 'decimal', { 'data-water-total-field': true });
    const goal = numberInput(typed.goal ?? start.goal, 'decimal', { 'data-water-goal': true });
    const now = () => ({ amount: amount.value, total: total.value, goal: goal.value });
    const again = problems => { showWater(now(), problems, start); body.querySelector('[aria-invalid="true"]')?.focus(); };
    const pending = { amount: () => amount.value.trim() !== '', total: () => total.value.trim() !== start.total, goal: () => goal.value.trim() !== start.goal };
    const names = { amount: 'Amount to add', total: 'The day\'s total', goal: 'The goal' };
    // The other fields that hold something not saved, as words for the field being saved, or null.
    const others = self => {
      const left = Object.keys(pending).filter(key => key !== self && pending[key]());
      return left.length ? `${left.map((key, i) => (i ? names[key].replace(/^The /, 'the ') : names[key])).join(' and ')} ${left.length === 1 ? 'is' : 'are'} not saved yet. Save ${left.length === 1 ? 'it' : 'them'} or clear ${left.length === 1 ? 'it' : 'them'} first.` : null;
    };
    const add = async () => {
      if (others('amount')) { again({ amount: others('amount') }); return; }
      const read = D.readWater(amount.value, shownIn);
      if (read.error) { again({ amount: read.error }); return; }
      let done;
      try {
        done = await S.addWater(day, read.ml, nowIso());
      } catch (error) {
        console.warn(error);
        saveFailed();
        return;
      }
      if (done.error) { again({ amount: done.error }); return; }
      await closeSheet({ final: true });
      waterBumped = true;
      await load();
      toast(`Added ${D.waterText(read.ml, shownIn)} of water. ${D.waterText(done.record.value, shownIn)} ${whenText(day)}.`, undoAdd(day, read.ml, done.record, shownIn));
    };
    const saveTotal = async () => {
      if (others('total')) { again({ total: others('total') }); return; }
      // The field still holds what it opened with: nothing is written (the shown number is rounded, so writing it would
      // change the day; review 2026-12-04, optional 2).
      if (!pending.total()) { await closeSheet({ final: true }); toast(`The day's total was not changed.`); return; }
      const read = D.readWater(total.value, shownIn, { zero: true });
      if (read.error) { again({ total: read.error }); return; }
      const id = `${day}:${D.waterSite}`;
      const made = D.makeWater({ day, ml: read.ml, now: nowIso(), before: record });
      let done;
      try {
        // Never over a record that could not be read (optional 4).
        done = await S.setExtra(id, made);
      } catch (error) {
        console.warn(error);
        saveFailed();
        return;
      }
      if (done.error) { again({ total: done.error }); return; }
      await closeSheet({ final: true });
      await load();
      toast(made ? `Water ${whenText(day)}: ${D.waterText(made.value, shownIn)}.` : `Cleared water ${whenText(day)}.`, async () => { await putBack(done.before, id); await load(); });
    };
    const saveGoal = async () => {
      if (others('goal')) { again({ goal: others('goal') }); return; }
      const read = D.readWaterGoal(goal.value, shownIn);
      if (read.error) { again({ goal: read.error }); return; }
      const previous = state.waterGoal;
      try {
        await S.saveSetting('waterGoal', read.goal);
      } catch (error) {
        console.warn(error);
        saveFailed();
        return;
      }
      await closeSheet({ final: true });
      await load();
      toast(`Water goal: ${D.waterText(read.goal.ml, shownIn)} a day.`, async () => { await S.saveSetting('waterGoal', previous); await load(); });
    };
    const unitWord = shownIn === 'oz' ? 'fl oz' : 'ml';
    show(top('Water', null),
      h('p', { class: 'note', 'data-water-sofar': true, text: `${D.waterText(summary.ml, shownIn)} so far ${whenText(day)}, of ${D.waterText(summary.goalMl, shownIn)}. Water does not count toward your calories or macros.` }),
      field(`Amount to add, in ${unitWord}`, amount, errors.amount),
      h('div', { class: 'extra-form' },
        h('h3', { text: 'Change the day\'s total' }),
        field(`Total ${whenText(day)}, in ${unitWord}`, total, errors.total),
        h('p', { class: 'note', text: `0 clears the day. ${clearNote}` }),
        h('button', { class: 'button', type: 'button', text: 'Save total', 'data-action': true, 'data-water-save-total': true, onclick: () => once(saveTotal) })),
      h('div', { class: 'extra-form' },
        h('h3', { text: 'Daily goal' }),
        field(`Goal, in ${unitWord}`, goal, errors.goal),
        h('p', { class: 'note', text: `Half a US gallon (64 fl oz, about 1,893 ml) unless you change it. It applies to every day.` }),
        h('button', { class: 'button', type: 'button', text: 'Save goal', 'data-action': true, 'data-water-save-goal': true, onclick: () => once(saveGoal) })),
      actions(action('Add water', 'data-water-add', add)));
  }

  // The steps sheet: the day's steps, typed by hand (0 clears the day), and the daily goal.
  function showSteps(typed = {}, errors = {}) {
    const day = sheetDay;
    const record = day === state.loaded ? state.extras.steps : null;
    const summary = D.stepsSummary(record, state.stepGoal, state.todayTarget);
    const count = numberInput(typed.count ?? (summary.steps ? String(summary.steps) : ''), 'numeric', { 'data-steps-field': true });
    // With no goal saved the field opens empty, the default as its placeholder, so Save goal with nothing typed never pins
    // the default (review 2026-12-05, S5): the default keeps following your targets (D101). A saved goal opens in it.
    const saved = D.checkStepGoal(state.stepGoal);
    const goal = numberInput(typed.goal ?? (saved ? String(state.stepGoal.steps) : ''), 'numeric', { 'data-steps-goal': true, placeholder: String(D.stepGoalDefault(state.todayTarget)) });
    const now = () => ({ count: count.value, goal: goal.value });
    const again = problems => { showSteps(now(), problems); body.querySelector('[aria-invalid="true"]')?.focus(); };
    const save = async () => {
      const read = D.readSteps(count.value);
      if (read.error) { again({ count: read.error }); return; }
      const made = D.makeSteps({ day, steps: read.steps, now: nowIso(), before: record });
      const id = `${day}:${D.stepsSite}`;
      let done;
      try {
        // Never over a record that could not be read (optional 4).
        done = await S.setExtra(id, made);
      } catch (error) {
        console.warn(error);
        saveFailed();
        return;
      }
      if (done.error) { again({ count: done.error }); return; }
      await closeSheet({ final: true });
      await load();
      toast(made ? `Steps ${whenText(day)}: ${fmtInt(made.value)}.` : `Cleared steps ${whenText(day)}.`, async () => { await putBack(done.before, id); await load(); });
    };
    const saveGoal = async () => {
      // Nothing typed and no goal saved: nothing is written; the default stays yours.
      if (!saved && !goal.value.trim()) { await closeSheet({ final: true }); toast('The goal was not changed.'); return; }
      const read = D.readStepGoal(goal.value);
      if (read.error) { again({ goal: read.error }); return; }
      const previous = state.stepGoal;
      try {
        await S.saveSetting('stepGoal', read.goal);
      } catch (error) {
        console.warn(error);
        saveFailed();
        return;
      }
      await closeSheet({ final: true });
      await load();
      toast(`Step goal: ${fmtInt(read.goal.steps)} a day.`, async () => { await S.saveSetting('stepGoal', previous); await load(); });
    };
    // Use the default (S5): clears the saved goal, with Undo, so the default (8,000, or 10,000 on a cut) applies again.
    const useDefault = async () => {
      const previous = state.stepGoal;
      try {
        await S.saveSetting('stepGoal', null);
      } catch (error) {
        console.warn(error);
        saveFailed();
        return;
      }
      await closeSheet({ final: true });
      await load();
      toast(`Step goal: the default, ${fmtInt(D.stepGoalDefault(state.todayTarget))} a day.`, async () => { await S.saveSetting('stepGoal', previous); await load(); });
    };
    show(top('Steps', null),
      field(`Steps ${whenText(day)}`, count, errors.count),
      h('p', { class: 'note', text: `Type the number from your phone or watch. A web app can't read Apple Health, so it can't fill this in for you. 0 clears the day. ${clearNote}` }),
      h('div', { class: 'extra-form' },
        h('h3', { text: 'Daily goal' }),
        field('Goal, in steps', goal, errors.goal),
        h('p', { class: 'note', 'data-steps-goal-note': true, text: D.stepGoalNote(state.stepGoal, state.todayTarget) }),
        h('div', { class: 'extra-goal-actions' },
          h('button', { class: 'button', type: 'button', text: 'Save goal', 'data-action': true, 'data-steps-save-goal': true, onclick: () => once(saveGoal) }),
          saved ? h('button', { class: 'button button-link', type: 'button', text: 'Use the default', 'data-action': true, 'data-steps-default': true, onclick: () => once(useDefault) }) : null)),
      actions(action('Save steps', 'data-steps-save', save)));
  }

  function entryRow(entry) {
    const amount = D.amountText(entry);
    const sub = entry.kind === 'quick' && entry.name === 'Quick add' ? 'Typed numbers' : amount;
    return h('li', {}, h('button', { class: 'row', type: 'button', 'data-entry': entry.id,
      'aria-label': `${entry.name}, ${sub}, ${fmtInt(entry.kcal)} kcal, ${fmtGrams(entry.protein)} grams protein. Edit`,
      onclick: () => openEdit(entry) },
    h('span', { class: 'row-main' }, h('span', { class: 'row-name', text: entry.name }), h('span', { class: 'row-sub', text: sub })),
    h('span', { class: 'row-nums' }, h('span', { text: `${fmtInt(entry.kcal)} kcal` }), h('small', { text: `${fmtGrams(entry.protein)} g protein` }))));
  }

  // A meal's items, logged together, sit under the meal's name with one Remove meal action (Food Entry note).
  const mealName = group => group.entries[0].mealName ?? state.meals.find(meal => meal.id === group.mealId)?.name ?? 'Meal';
  function mealGroup(group) {
    const total = D.sumTotals(group.entries);
    const name = mealName(group);
    return h('li', { class: 'meal-run', 'data-meal-run': group.run },
      h('div', { class: 'meal-run-head' },
        h('p', {}, h('span', { class: 'meal-run-name', text: name }), h('span', { class: 'meal-run-sub', text: ` · ${D.itemsText(group.entries.length)} · ${fmtInt(total.kcal)} kcal` })),
        h('button', { class: 'button button-link', type: 'button', text: 'Remove meal', 'aria-label': `Remove ${name}, ${D.itemsText(group.entries.length)}`, 'data-remove-meal': group.run,
          onclick: () => removeRun(group.entries, name) })),
      h('ul', { class: 'entries' }, group.entries.map(entryRow)));
  }

  // A meal's own totals in its header (2026-12-09): kcal and its share of the day (P16), then protein, carbs and fat, in
  // small type that fits at 320 px; one spoken line. After a log they pulse once (P1), and the new rows glow.
  // bumped: { slot, ids } of the last log, used by the next draw.
  let bumped = null;
  function renderSlots() {
    const grouped = D.bySlot(state.entries);
    const before = D.bySlot(state.yesterday);
    const bump = bumped;
    bumped = null;
    put($('[data-slots]'), D.slots.map(slot => {
      const list = grouped[slot];
      const total = D.slotTotals(list, state.entries, state.target);
      const earlier = before[slot];
      const name = D.slotNames[slot];
      return h('section', { class: 'slot', 'aria-labelledby': `slot-${slot}`, 'data-slot': slot },
        h('div', { class: 'slot-head' }, h('h2', { id: `slot-${slot}`, text: name }),
          list.length ? h('div', { class: 'slot-totals', role: 'img', 'aria-label': `${name}: ${total.label}`, 'data-slot-totals': slot },
            h('p', { class: 'slot-total-line', 'aria-hidden': 'true' }, h('span', { class: 'slot-kcal', text: total.kcalText, 'data-slot-kcal': total.kcal }),
              total.shareText ? h('span', { class: 'slot-share', text: ` · ${total.shareText}` }) : null),
            h('p', { class: 'slot-macros', 'aria-hidden': 'true', 'data-slot-macros': true, text: total.macroText })) : null),
        list.length ? h('ul', { class: 'entries' }, D.slotGroups(list).map(group => (group.run ? mealGroup(group) : entryRow(group.entries[0])))) : null,
        h('div', { class: 'slot-actions' },
          h('button', { class: 'button button-link', type: 'button', text: '+ Add', 'aria-label': `Add to ${name}`, 'data-add-slot': slot, onclick: () => openAdd(slot) }),
          // An empty slot offers yesterday's, when the day before had something there.
          !list.length && earlier.length ? h('button', { class: 'button button-link', type: 'button', 'data-copy-yesterday': slot,
            text: `Copy yesterday (${fmtInt(D.sumTotals(earlier).kcal)} kcal)`, 'aria-label': `Copy yesterday's ${name.toLowerCase()}: ${D.itemsText(earlier.length)}`,
            onclick: () => copyYesterday(slot) }) : null,
          list.length ? h('button', { class: 'button button-link', type: 'button', 'data-save-meal': slot, text: 'Save as meal', 'aria-label': `Save ${name} as a meal`,
            onclick: () => { begin(); showMealForm(null, null, { name: '', items: list.map(D.mealItemFromEntry) }); } }) : null));
    }));
    if (bump && state.loaded === bump.day) {
      pulse($(`[data-slot-totals="${bump.slot}"]`));
      for (const id of bump.ids ?? []) pulse(document.querySelector(`[data-entry="${CSS.escape(id)}"]`), 'is-new');
    }
  }

  // Removes several entries (a logged meal) in one transaction, with one Undo for all of them.
  const removeRun = (entries, name) => once(() => removeEntries(entries, name));
  async function removeEntries(entries, name) {
    let records;
    try {
      records = await S.deleteEntries(entries.map(entry => entry.id));
    } catch (error) {
      console.warn(error);
      saveFailed();
      return;
    }
    await load();
    if (records.length) toast(`Removed ${name}.`, async () => { await S.restoreEntries(records); await load(); });
  }

  // Copy yesterday: every entry of yesterday's slot, as new entries in the shown day's slot. Undo removes the copy.
  // Through the same one-write-at-a-time guard as Log, and only when the day on screen is the day loaded: after
  // Previous, or a new date, the old screen's button never copies onto another day.
  const copyYesterday = slot => once(() => copySlot(slot));
  async function copySlot(slot) {
    if (state.loaded !== state.shown) return;
    const day = state.loaded;
    const source = D.bySlot(state.yesterday)[slot];
    if (!source.length || D.bySlot(state.entries)[slot].length) return;
    const copies = D.copyEntries(source, { day, now: nowIso(), makeId: newId });
    try {
      await S.addEntries(copies);
    } catch (error) {
      console.warn(error);
      saveFailed();
      return;
    }
    bumped = { day, slot, ids: copies.map(entry => entry.id) };
    await load();
    toast(`Copied yesterday's ${D.slotNames[slot].toLowerCase()}: ${D.itemsText(copies.length)}.`, async () => {
      await S.deleteEntries(copies.map(entry => entry.id));
      await load();
    });
  }

  function render() {
    // A control on the day screen that had focus (the one a sheet just gave it back to, say) keeps it when the day is
    // drawn again: the new control in its place is focused (review item 4).
    const keep = day.contains(document.activeElement) ? finderOf(document.activeElement) : null;
    message.hidden = true;
    views.hidden = false;
    day.hidden = state.view !== 'day';
    dock.hidden = state.view !== 'day';
    menuButton.hidden = false;
    // The day screen drawn from the copy (early) is now the read's (G2).
    endEarly();
    const view = G.build(D, { day: state.shown, isToday: state.shown === state.today, unit: unitNow(), entries: state.entries, target: state.target,
      todayTarget: state.todayTarget, targetsOff: state.targetsOff, extras: state.extras, waterGoal: state.waterGoal, stepGoal: state.stepGoal });
    renderDate();
    renderChip();
    renderSummary(view);
    renderRecheck();
    renderExtras(view);
    renderSlots();
    // Today's numbers as drawn, for the next page's first frame (food-glance.js), with the room the 2 kg prompt takes;
    // another day shown leaves it alone.
    if (state.shown === state.today && state.loaded === state.today && D.dayKey() === state.today) G.write({ ...view, hold: promptRoom() });
    if (keep && focusLost() && !sheet.open && !menu.open) focusFinder(keep);
  }

  // Previous and next, and the date itself opens the browser's date picker.
  document.querySelectorAll('[data-step]').forEach(button => button.addEventListener('click', () => goTo(D.addDays(state.shown, Number(button.dataset.step)))));
  const dateInput = $('[data-date-input]');
  $('[data-pick-date]').addEventListener('click', () => {
    dateInput.max = lastDay();
    dateInput.value = state.shown;
    try {
      dateInput.showPicker();
    } catch {
      dateInput.focus();
      dateInput.click();
    }
  });
  dateInput.addEventListener('change', () => { if (dateInput.value) goTo(dateInput.value); });

  // ---------- sheets ----------
  let addSlot = 'snacks';
  let query = '';
  // The day the sheet logs to, fixed when it opens: if the date rolls over while it is open, what you
  // were adding still goes to the day you were looking at.
  let sheetDay = state.shown;
  // Typed into a form (not the search) since the sheet opened: a backdrop tap or Escape then keeps it open.
  let dirty = false;
  body.addEventListener('input', event => { if (event.target.type !== 'search') dirty = true; });
  const keepTyping = () => toast('Not saved yet. Use Back or Done to leave without saving.');
  // The one way out of the sheet for a tap outside, Escape and a drag down: it closes, or a view that has its own question
  // asks it (the targets setup), or it says how to leave. True when the sheet closed, so a drag knows to spring back.
  // from: what has focus, which Keep editing gives back. A press takes focus before its click comes, so for one it is
  // what had it as the press began (heldFocus).
  let heldFocus = null;
  sheet.addEventListener('pointerdown', () => { heldFocus = document.activeElement; }, true);
  function leaveSheet(from = document.activeElement) {
    const asking = body.querySelector('[data-leave-keep]');
    if (asking) { asking.focus(); return false; }
    if (!dirty) { closeSheet(); return true; }
    const text = body.querySelector('[data-leave-ask]')?.dataset.leaveAsk;
    if (text) askLeave(() => closeSheet(), from, text); else keepTyping();
    return false;
  }
  sheet.addEventListener('click', event => { if (event.target === sheet) leaveSheet(heldFocus); });
  // Escape is taken at the key: Chrome lets a page refuse only the first cancel, so a second Escape would close the sheet.
  sheet.addEventListener('keydown', event => {
    if (event.key !== 'Escape' || event.isComposing || !dirty) return;
    event.preventDefault();
    leaveSheet();
  });
  sheet.addEventListener('cancel', event => {
    // While "Leave without saving?" is showing, Escape does nothing: the question is already on screen (review 1, Could 4).
    if (body.querySelector('[data-leave-confirm]')) { event.preventDefault(); return; }
    if (!dirty) return;
    event.preventDefault();
    leaveSheet();
  });
  sheet.addEventListener('close', () => { dirty = false; placeToast(); quiet(Date.now() - leftAt < 1000 ? leftAt : undefined); });

  // A double tap never does two things (review 1, Must 2): for about a third of a second after a sheet's action ends, the
  // sheet closes or its view changes, a real tap (isTrusted) is ignored, so the second tap of Save my food never lands
  // on Log, nor the second tap of Log on the tab bar under the closed sheet, nor an entry's Save on Add food. The logger
  // guards its ticks the same way (guardTaps). Taps made by script are never held.
  let quietUntil = 0;
  // Quick taps on the setup's Back all count. Its Next is held like the rest, so a double tap never passes a question
  // unseen (body fat may be left blank).
  let quietFrom = null;
  const quiet = (from = Date.now()) => {
    quietUntil = from + 350;
    quietFrom = pressed?.matches('[data-setup-back]') ? '[data-setup-back]' : null;
  };
  document.addEventListener('click', event => {
    if (!event.isTrusted || Date.now() >= quietUntil) return;
    if (quietFrom && event.target.closest?.(quietFrom)) return;
    event.preventDefault();
    event.stopImmediatePropagation();
  }, true);
  // Its press does not move focus either, so focus stays where the sheet gave it back.
  document.addEventListener('mousedown', event => { if (event.isTrusted && Date.now() < quietUntil) event.preventDefault(); }, true);
  menu.addEventListener('click', event => { if (event.target === menu) menu.close(); });
  menu.addEventListener('close', placeToast);

  // ---------- focus back on the opener (showcase review item 4, 2026-12-09) ----------
  // Safari never focuses a tapped button, so the browser has nothing to give focus back to when a sheet or the menu
  // closes, and focus (and VoiceOver) fell to the page. So the control pressed last is remembered (on pointer down and
  // click, so a tap and a key both count), and a sheet opened from the page keeps it as its opener: Add food, a meal's
  // + Add, a food row, Set your targets, and the menu's items (whose opener is the ⋯ button). When the sheet or the menu
  // closes with focus nowhere, focus goes back to the opener, or to the control drawn in its place (the day is drawn
  // again after a save), found by its data attribute; else the meal's + Add, else Add food.
  let pressed = null;
  let pressedAt = 0;
  const remember = event => {
    const control = event.target?.closest?.('button, a, summary, [role="button"], input, select');
    if (!control) return;
    pressed = control;
    pressedAt = Date.now();
  };
  document.addEventListener('pointerdown', remember, true);
  document.addEventListener('click', remember, true);
  const focusLost = () => !document.activeElement || document.activeElement === document.body || !document.activeElement.isConnected;
  // A way to find a control again: itself while it is on the page, else its first data attribute (with its value), else
  // its tag and name; then its meal's + Add; then Add food.
  function finderOf(control) {
    if (!control || control === document.body || control === document.documentElement) return null;
    const attr = [...control.attributes].find(a => a.name.startsWith('data-') && a.name !== 'data-action');
    const label = control.getAttribute('aria-label');
    const own = attr ? `[${attr.name}${attr.value ? `="${CSS.escape(attr.value)}"` : ''}]` : label ? `${control.tagName.toLowerCase()}[aria-label="${CSS.escape(label)}"]` : null;
    const slot = control.closest?.('[data-slot]')?.dataset.slot;
    return { control, list: [own, slot ? `[data-add-slot="${slot}"]` : null, '[data-open-add]'].filter(Boolean) };
  }
  const usable = node => node && node.isConnected && !node.disabled && node.getClientRects().length > 0 && !node.closest('dialog:not([open])');
  function focusFinder(finder) {
    if (!finder) return false;
    const node = usable(finder.control) ? finder.control : finder.list.map(selector => document.querySelector(selector)).find(usable);
    node?.focus({ preventScroll: true });
    return Boolean(node);
  }
  // The opener of a sheet opening now: the focused control (a keyboard), else the one just pressed; a press inside the
  // menu means the ⋯ button.
  function openerNow() {
    const active = document.activeElement;
    const control = active && active !== document.body && !sheet.contains(active) ? active
      : pressed && Date.now() - pressedAt < 2000 && !sheet.contains(pressed) ? pressed : null;
    return finderOf(control && menu.contains(control) ? menuButton : control);
  }
  let sheetOpener = null;
  sheet.addEventListener('close', () => {
    const back = sheetOpener;
    sheetOpener = null;
    // Opened with no control pressed (Home's Add food link, ?add=1): Add food.
    setTimeout(() => { if (!sheet.open && !menu.open && focusLost()) focusFinder(back ?? { control: null, list: ['[data-open-add]'] }); }, 0);
  });
  menu.addEventListener('close', () => {
    setTimeout(() => { if (!sheet.open && !menu.open && (focusLost() || menu.contains(document.activeElement))) menuButton.focus({ preventScroll: true }); }, 0);
  });

  // The on-screen keyboard: lift the sheet above it, so the Log button stays in sight.
  const viewport = window.visualViewport;
  function fitKeyboard() {
    if (!viewport) return;
    const keyboard = Math.max(0, Math.round(window.innerHeight - viewport.height - viewport.offsetTop));
    document.documentElement.style.setProperty('--keyboard', `${keyboard}px`);
    document.documentElement.style.setProperty('--view-height', `${Math.round(viewport.height)}px`);
  }
  viewport?.addEventListener('resize', fitKeyboard);
  viewport?.addEventListener('scroll', fitKeyboard);

  // Opens the sheet on a new view. When the sheet was already open, focus moves to the new heading,
  // so it never drops to the page behind (the first opening focuses Done, so the keyboard stays shut).
  // The sticky action row can grow (the caution and the hold message sit in it): the sheet's scroll padding follows its
  // real height, and a focused field the row would now cover is brought back above it (M1, second review).
  const rowWatch = 'ResizeObserver' in window ? new ResizeObserver(entries => {
    const row = entries[0]?.target;
    if (!row?.isConnected) return;
    sheet.style.scrollPaddingBottom = `${Math.ceil(row.getBoundingClientRect().height) + 16}px`;
    const active = document.activeElement;
    if (active?.matches?.('input') && body.contains(active) && active.getBoundingClientRect().bottom > row.getBoundingClientRect().top) active.scrollIntoView({ block: 'nearest' });
  }) : null;
  function show(...nodes) {
    const wasOpen = sheet.open;
    // A brand search on its way is for the view being left: cancelled, so no request goes out for nothing (review 2, S5).
    cancelBrand();
    put(body, nodes);
    // Another view in the open sheet slides in under its header; the action row stays.
    SM?.turn?.(sheet, body.querySelector('#sheet-title')?.textContent ?? '', [...body.children].filter(node => !node.matches('.sheet-top, .sheet-actions')));
    rowWatch?.disconnect();
    const row = body.querySelector('.sheet-actions');
    if (row) rowWatch?.observe(row); else sheet.style.scrollPaddingBottom = '';
    body.scrollTop = 0;
    sheet.scrollTop = 0;
    if (!wasOpen) {
      sheetOpener = openerNow();
      // A message from the day screen does not follow into a new sheet (its Undo ends when you start something else).
      clearTimeout(toastTimer);
      clearToast();
      if (SM) SM.open(sheet, { guard: leaveSheet }); else sheet.showModal();
      placeToast();
    } else {
      SM?.open(sheet, { guard: leaveSheet });   // on its way out: a new view brings it back
      body.querySelector('#sheet-title')?.focus({ preventScroll: true });
      quiet();
    }
  }
  // Starts a sheet from the day screen: fixes its day and forgets earlier typing.
  function begin() {
    sheetDay = state.shown;
    dirty = false;
  }

  // One write at a time: while a save runs, a second tap is ignored and the sheet's buttons are off.
  let busy = false;
  async function once(work) {
    if (busy) return;
    busy = true;
    const buttons = [...body.querySelectorAll('[data-action]')];
    buttons.forEach(button => { button.disabled = true; });
    try {
      await work();
    } finally {
      busy = false;
      buttons.forEach(button => { button.disabled = false; });
      quiet();
    }
  }

  // The primary button (and any others) in a row kept in sight at the bottom of the sheet, above the keyboard.
  const actions = (...buttons) => h('div', { class: 'sheet-actions' }, buttons);
  const action = (text, data, run, extra = '') => h('button', { class: `button ${extra || 'button-primary big'}`, type: 'button', text, [data]: true, 'data-action': true, onclick: () => once(run) });

  // The sheet's heading, with Back (to the previous view) or Done.
  // line: a line under the title in place of the day (the targets views always say "From today": they save from
  // today whatever day is shown).
  // ask (P15, 2026-12-09): on a food's form, Back or Done with changes typed first asks "Leave without saving?" in the
  // sheet (Keep editing, Discard changes), saying honestly what would be lost; nothing is thrown away silently.
  // ask as a text: that question, also for a tap outside, Escape and a drag down (leaveSheet).
  function top(title, back, line = null, { ask = false } = {}) {
    const forDay = line ?? (sheetDay === state.today ? null : `For ${D.dayDate(sheetDay, state.today)}`);
    const leave = () => {
      // What was typed stays marked until the sheet is closed: a finger can still bring it back (sheet-motion.js).
      if (!back) { closeSheet(); return; }
      dirty = false;
      back();
    };
    const go = event => {
      if (ask && dirty) { askLeave(leave, event.detail ? heldFocus : event.currentTarget, ask === true ? undefined : ask); return; }
      leave();
    };
    return h('div', { class: 'sheet-top' },
      h('div', {}, h('h2', { id: 'sheet-title', tabindex: '-1', text: title }), forDay ? h('p', { text: forDay }) : null),
      // Back leaves the view without saving, so what was typed there no longer holds the sheet open.
      h('button', { class: 'button button-quiet', type: 'button', text: back ? 'Back' : 'Done', autofocus: true, 'data-sheet-leave': true, 'data-leave-ask': typeof ask === 'string' ? ask : null, onclick: go }));
  }
  function askLeave(leave, from, text = 'Leave without saving? The changes you made to this food will be lost.') {
    body.querySelector('[data-leave-confirm]')?.remove();
    const keep = h('button', { class: 'button', type: 'button', text: 'Keep editing', 'data-leave-keep': true, onclick: () => {
      box.remove();
      // Gone (a choice is drawn again at each pick) or no control: the first one of the screen.
      const controls = [...body.querySelectorAll('input, select, textarea, button, a[href]')].filter(usable);
      (controls.includes(from) ? from : controls.find(node => !node.closest('.sheet-top')) ?? controls[0])?.focus();
    } });
    const box = h('div', { class: 'leave-confirm', role: 'group', 'aria-labelledby': 'leave-confirm-text', 'data-leave-confirm': true },
      // No alert role: the group's name is the question, spoken once as focus moves into it (review 1, Could 4).
      h('p', { id: 'leave-confirm-text', text }),
      h('div', { class: 'leave-actions' }, keep,
        h('button', { class: 'button button-danger', type: 'button', text: 'Discard changes', 'data-leave-discard': true, onclick: leave })));
    body.querySelector('.sheet-top')?.after(box);
    keep.focus();
  }

  // A visible four-way choice of meal slot.
  function slotChoice(get, set) {
    const group = h('div', { class: 'slot-choice', role: 'group', 'aria-label': 'Meal' });
    const draw = () => put(group, D.slots.map(slot => h('button', { class: 'button', type: 'button', 'aria-pressed': String(slot === get()), text: D.slotNames[slot],
      onclick: () => { set(slot); draw(); } })));
    draw();
    return [h('p', { class: 'choice-label', text: 'Adding to', 'aria-hidden': 'true' }), group];
  }

  function field(label, input, error) {
    const id = input.id || `field-${newId()}`;
    input.id = id;
    const note = h('span', { class: 'field-error', id: `${id}-error`, hidden: !error, text: error || '' });
    if (error) {
      input.setAttribute('aria-invalid', 'true');
      input.setAttribute('aria-describedby', note.id);
    }
    return h('label', { class: 'field', for: id }, h('span', { text: label }), input, note);
  }
  const numberInput = (value, mode = 'decimal', extra = {}) => h('input', { type: 'text', inputmode: mode, autocomplete: 'off', enterkeyhint: 'done', value: value ?? '', ...extra });

  async function logged(entry, food, label) {
    const before = state.loaded === entry.day ? state.entries : null;
    try {
      await S.addEntry(entry, food);
    } catch (error) {
      console.warn(error);
      saveFailed();
      return;
    }
    await closeSheet({ final: true });
    bumped = { day: entry.day, slot: entry.slot, ids: [entry.id] };
    await load();
    toast(`Logged ${label} in ${D.slotNames[entry.slot]}.${winLine(before, entry.day)}`);
  }

  // P2, a small win said once a day: the food that takes the day's protein to its target adds "Protein target reached"
  // to its message (a polite live region, never a dialog) and the protein bar pulses. Remembered for the tab's session,
  // so taking a food off and logging it again does not say it twice.
  const winStore = 'workout-optimizer:nutrition-wins';
  function firstWin(day, key) {
    try {
      const seen = JSON.parse(sessionStorage.getItem(winStore) || '{}');
      if (seen[day]?.includes(key)) return false;
      sessionStorage.setItem(winStore, JSON.stringify({ [day]: [...(seen[day] ?? []), key] }));
    } catch { /* no storage: said this once anyway */ }
    return true;
  }
  function winLine(before, day) {
    if (!before || state.loaded !== day || !D.winCrossed(before, state.entries, state.target) || !firstWin(day, 'protein')) return '';
    pulse($('.macro[data-macro="protein"]'), 'is-won');
    return ` Protein target reached: ${fmtGrams(D.sumTotals(state.entries).protein)} of ${fmtGrams(state.target.protein)} g.`;
  }

  // ---------- the add sheet ----------
  // The local list (D181): your foods and USDA's generic foods, searched on this phone. The USDA list loads once, when
  // the sheet first opens (its own offline cache, D186); until then, and if it can't load, your foods still show.
  const L = window.nutritionLocal;
  let usda = null;
  let usdaState = 'idle';   // idle, loading, ready or failed
  // Redraws the results on screen when the list arrives, the signal comes or goes, or the notice's answer is read.
  let refreshResults = null;
  function loadUsda() {
    if (!L || usdaState === 'loading' || usdaState === 'ready') return;
    usdaState = 'loading';
    L.load().then(got => {
      if (got.ok) { usda = got.data; usdaState = 'ready'; } else usdaState = 'failed';
      refreshResults?.();
    });
  }
  // Whether this phone agreed to the privacy notice (D20) in its current wording (D187: a phone that agreed to the
  // earlier wording sees it once more), and whether brand search is turned off (D187). Read when the sheet opens.
  let onlineAgreed = false;
  let brandOff = false;
  async function readAgreed() {
    try {
      const [version, off] = await Promise.all([S.readSetting('onlineNoticeVersion'), S.readSetting('brandSearch')]);
      onlineAgreed = version === (window.nutritionOnline?.noticeVersion ?? 2);
      brandOff = off === 'off';
    } catch { onlineAgreed = false; }
    return onlineAgreed;
  }
  // onlineNoticeSeen is kept too, as before (older copies of the app read it).
  async function agree() {
    onlineAgreed = true;
    try {
      await S.saveSetting('onlineNoticeVersion', window.nutritionOnline?.noticeVersion ?? 2);
      await S.saveSetting('onlineNoticeSeen', true);
    } catch (error) { console.warn(error); }
  }

  function openAdd(slot = D.slotFromTime()) {
    begin();
    addSlot = slot;
    query = '';
    loadUsda();
    showMain();
    readAgreed().then(() => refreshResults?.());
  }
  $('[data-open-add]').addEventListener('click', () => openAdd());

  function perLine(food) {
    const n = food.nutrients;
    const per = food.base === 'serving' ? `per ${food.servings[0]?.label ?? '1 serving'}` : `per 100 ${food.base}`;
    return `${per}: ${fmtInt(n.kcal)} kcal · ${fmtGrams(n.protein)} g protein`;
  }

  // ---------- result rows (D184) ----------
  // Every row: the name, then the default amount (the label's serving, else 100 g or ml) with its source, then that
  // amount's calories, protein, carbs and fat. Its spoken name says all of it.
  const sourceNames = { usda: 'USDA', off: 'Open Food Facts' };
  function pickRow({ name, sub, numbers, label, data, onclick, go = false }) {
    return h('li', {}, h('button', { class: 'row', type: 'button', ...data, 'aria-label': label, onclick },
      h('span', { class: 'row-main' }, h('span', { class: 'row-name', text: name }),
        sub ? h('span', { class: 'row-sub', text: sub }) : null,
        numbers ? h('span', { class: 'row-sub row-numbers', 'data-row-numbers': true, text: numbers.text }) : null),
      go ? h('span', { class: 'row-go', 'aria-hidden': 'true', text: '›' }) : h('span', { class: 'pick-plus', 'aria-hidden': 'true' }, icon('plus'))));
  }
  function foodPick(food, onPick = () => showAmount(food), verb = 'Choose an amount') {
    const numbers = L?.rowNumbers(food) ?? null;
    // A food you made from another (Save as my food, or a database food you changed) says so where the source goes (P14).
    const sub = [food.brand, numbers ? numbers.amount : perLine(food), food.copiedFrom ? 'Your copy' : sourceNames[food.source]].filter(Boolean).join(' · ');
    return pickRow({ name: food.name, sub, numbers, data: { 'data-food': food.id }, onclick: onPick,
      label: `${food.name}${food.brand ? ', ' + food.brand : ''}. ${numbers ? `${numbers.amount}: ${numbers.spoken}. ` : ''}${verb}` });
  }
  function genericPick(record, onPick, verb = 'Choose an amount') {
    const numbers = L.rowNumbers(L.foodOf(record));
    return pickRow({ name: record.name, sub: `${numbers.amount} · USDA`, numbers, data: { 'data-usda': record.id }, onclick: onPick,
      label: `${record.name}. ${numbers.amount}: ${numbers.spoken}. Generic food from USDA. ${verb}` });
  }
  // A brand result already in My foods (by barcode) says so, and a tap opens your own food: your numbers win, and it
  // works offline (D130).
  function brandPick(mapped, onPick) {
    const ON = window.nutritionOnline;
    const own = ON.ownFood(mapped, state.foods);
    const name = mapped.name || 'Unnamed product';
    const numbers = L?.rowNumbers(mapped) ?? null;
    const sub = [mapped.brand, numbers?.amount ?? ON.resultLine(mapped), own ? 'In My foods' : 'Open Food Facts'].filter(Boolean).join(' · ');
    return pickRow({ name, sub, numbers, data: { 'data-online-pick': mapped.code }, go: !own, onclick: () => (own ? showAmount(own) : onPick(mapped)),
      label: `${name}${mapped.brand ? ', ' + mapped.brand : ''}. ${numbers ? `${numbers.amount}: ${numbers.spoken}.` : ON.resultLine(mapped) + '.'}${own ? ' In My foods. Choose an amount' : ' From Open Food Facts. Check and add'}` });
  }

  // ---------- Open Food Facts (2e; D120 to D139; one search a tap again since D187) ----------
  // The credit the licence asks for, wherever its data is shown (D129): its text, with the two names as links.
  const ext = (href, text) => h('a', { href, text, target: '_blank', rel: 'noopener noreferrer' });
  const credit = () => h('p', { class: 'note online-credit', 'data-online-credit': true },
    'Food data from Open Food Facts (', ext('https://world.openfoodfacts.org/', 'openfoodfacts.org'), '), available under the ',
    ext('https://opendatacommons.org/licenses/odbl/1-0/', 'Open Database License'), '.');
  // USDA's data is public domain; the source is named anyway (D186).
  const usdaCredit = () => h('p', { class: 'note online-credit', 'data-usda-credit': true }, 'Generic foods from ', ext('https://fdc.nal.usda.gov/', 'USDA FoodData Central'), ', in the public domain.');
  const onLine = () => navigator.onLine !== false;
  window.addEventListener('online', () => refreshResults?.());
  window.addEventListener('offline', () => refreshResults?.());

  // Brand results (D187, changing D182 back): Open Food Facts' API rules say "don't use it for a search-as-you-type
  // feature, you would be blocked very quickly" (10 searches a minute per address, then an address ban). So a search is
  // sent only when you ask: the Search brands button, or the keyboard's Search key. lastBrand: the last answer, shown
  // again for the same words with no request; pendingBrand: the search on its way, cancelled when another view opens, the
  // sheet closes or other words are searched (review 2, S5).
  let lastBrand = null;
  let pendingBrand = null;
  let brandAfterAgree = null;
  let brandScroll = false;
  function cancelBrand() {
    pendingBrand?.stop.abort();
    pendingBrand = null;
    brandScroll = false;
  }
  sheet.addEventListener('close', cancelBrand);
  async function runBrand(words, { scroll = false } = {}) {
    const ON = window.nutritionOnline;
    const sent = ON?.searchWords(words);
    if (!sent || pendingBrand?.words === sent) return;
    cancelBrand();
    const stop = typeof AbortController === 'function' ? new AbortController() : { signal: null, abort() {} };
    const mine = { words: sent, stop };
    pendingBrand = mine;
    lastBrand = lastBrand?.words === sent ? null : lastBrand;
    brandScroll = scroll;
    refreshResults?.();
    const got = await ON.search(sent, { signal: stop.signal });
    if (pendingBrand !== mine) return;
    pendingBrand = null;
    if (got.error === 'aborted') return;
    lastBrand = { words: sent, got };
    refreshResults?.();
  }
  // A tap on Search brands (or the Search key): the notice first, once; then the search. returnTo: the view to come back
  // to, where the search then runs and the brands part is brought into sight.
  function searchBrands(words, returnTo) {
    if (brandOff || !window.nutritionOnline) return;
    if (!onlineAgreed) {
      brandAfterAgree = words;
      showBrandNotice(returnTo);
      return;
    }
    runBrand(words);
  }
  // The notice (D20) before the first request, with Continue and Not now; back: the view to return to.
  function showBrandNotice(back) {
    const ON = window.nutritionOnline;
    show(top(ON.noticeTitle, () => { brandAfterAgree = null; back(); }), h('p', { class: 'online-notice', 'data-online-notice': true, text: ON.noticeText }),
      actions(action('Continue', 'data-online-continue', async () => {
        await agree();
        const words = brandAfterAgree;
        brandAfterAgree = null;
        back();
        if (words) runBrand(words, { scroll: true });
      }), action('Not now', 'data-online-not-now', () => { brandAfterAgree = null; back(); }, 'button-quiet big')));
  }

  // The brands part for some words: a Search brands button, the search on its way, or its answer. returnTo: the view
  // to come back to after the notice.
  function brandSection(words, onPick, { returnTo }) {
    const ON = window.nutritionOnline;
    if (!ON) return null;
    const title = h('p', { class: 'list-title', id: 'brands-title', text: 'Brands from Open Food Facts' });
    const status = h('p', { class: 'note online-status', role: 'status', 'data-online-status': true });
    const list = h('ul', { class: 'picks', 'data-brands': true, 'aria-labelledby': 'brands-title' });
    const box = h('section', { class: 'result-section', 'data-brand-section': true, 'aria-labelledby': 'brands-title' }, title, status, list);
    const sent = ON.searchWords(words);
    if (brandOff) {
      status.textContent = 'Brand search is off. Turn it on in More, at the top of the page.';
      status.setAttribute('data-brands-off', '');
      return box;
    }
    if (!onLine()) {
      status.textContent = ON.messages.offline;
      status.setAttribute('data-online-offline', '');
      return box;
    }
    const button = h('li', {}, h('button', { class: 'button online-search', type: 'button', 'data-online-search': true, onclick: () => searchBrands(sent, returnTo) },
      icon('magnifying-glass'), h('span', { text: `Search brands for “${sent}”` })));
    if (brandScroll && (pendingBrand?.words === sent || lastBrand?.words === sent)) {
      // The flag is spent only when the scroll happens: when the answer comes back before the next frame, this box is
      // replaced and the new one scrolls instead (a race seen once the search grew a little slower, 2026-12-13).
      requestAnimationFrame(() => { if (box.isConnected && brandScroll) { brandScroll = false; box.scrollIntoView({ block: 'start' }); } });
    }
    if (pendingBrand?.words === sent) {
      status.textContent = 'Searching Open Food Facts.';
      box.append(credit());
      return box;
    }
    const got = lastBrand?.words === sent ? lastBrand.got : null;
    if (!got) {
      status.textContent = onlineAgreed ? 'Brands are searched online when you ask.' : 'Brand-name foods come from Open Food Facts, a free online database.';
      put(list, button);
      return box;
    }
    box.append(credit());
    status.classList.toggle('is-warning', !got.ok);
    if (!got.ok) {
      status.textContent = got.error === 'offline' ? ON.messages.offline : got.message;
      put(list, h('li', {}, h('button', { class: 'button', type: 'button', text: 'Try again', 'data-online-retry': true, onclick: () => { lastBrand = null; runBrand(sent); } })));
      return box;
    }
    if (!got.products.length) { status.textContent = `No brands found for “${sent}”.`; return box; }
    status.textContent = ON.countLine(got.products.length, got.count);
    put(list, got.products.map(mapped => brandPick(mapped, onPick)));
    return box;
  }

  // Your foods (and, in the add sheet, your saved meals) and USDA's generic foods for some words (D183). picks: what a
  // tap does for each kind. first: rows of each shown before Show more (review 1, M1: so the brands part is in reach);
  // more: what Show more opened for these words.
  let moreShown = { words: null, mine: false, generic: false };
  function localSections(words, { mine, generic, meals = null, emptyMine = null, verb = undefined, first = L?.settings.firstRows ?? 6 }) {
    const found = L ? L.search({ query: words, foods: state.foods, usda, nowMs: Date.now() }) : { mine: D.searchFoods(state.foods, words, Date.now()), generic: [] };
    const mealsFound = meals ? D.searchFoods(state.meals, words, Date.now()).slice(0, 10) : [];
    if (moreShown.words !== words) moreShown = { words, mine: false, generic: false };
    const moreButton = (kind, count, text) => h('li', {}, h('button', { class: 'button button-link more-rows', type: 'button', [`data-more-${kind}`]: true, text: `${text} (${count} more)`,
      onclick: event => {
        moreShown[kind] = true;
        const list = event.currentTarget.closest('ul');
        refreshResults?.();
        // Focus stays in the list it opened: on its first new row.
        requestAnimationFrame(() => document.querySelectorAll(`[data-${kind === 'mine' ? 'picks' : 'generic'}] .row`)[first]?.focus());
        return list;
      } }));
    const mineRows = [...mealsFound.map(meal => mealPick(meal, 'log')), ...found.mine.map(food => foodPick(food, () => mine(food), verb))];
    const mineList = h('ul', { class: 'picks', 'data-picks': true, 'aria-labelledby': 'mine-title' },
      moreShown.mine ? mineRows : mineRows.slice(0, first), !moreShown.mine && mineRows.length > first ? moreButton('mine', mineRows.length - first, 'Show more of your foods') : null);
    if (!mineRows.length && emptyMine) put(mineList, emptyMine);
    const mineBox = h('section', { class: 'result-section', 'aria-labelledby': 'mine-title' },
      h('p', { class: 'list-title', id: 'mine-title', text: meals ? 'Your foods and meals' : 'Your foods' }), mineList);
    if (!L) return [mineBox];
    // None of yours match but generic foods do: your part is left out, so the best matches are the first rows in sight.
    const mineShown = mineRows.length || usdaState !== 'ready' || !found.generic.length;
    const status = usdaState === 'ready' ? null : h('p', { class: 'note', 'data-usda-status': true,
      text: usdaState === 'failed' ? 'The generic food list is not on this phone yet. Open Nutrition once with a signal to save it.' : 'Loading the generic food list.' });
    const genericRows = found.generic.map(record => genericPick(record, () => generic(record), verb));
    const genericList = h('ul', { class: 'picks', 'data-generic': true, 'aria-labelledby': 'generic-title' },
      moreShown.generic ? genericRows : genericRows.slice(0, first), !moreShown.generic && genericRows.length > first ? moreButton('generic', genericRows.length - first, 'Show more generic foods') : null);
    if (usdaState === 'ready' && !found.generic.length) put(genericList, h('li', { class: 'empty-state', text: 'No generic foods match.' }));
    const genericBox = h('section', { class: 'result-section', 'data-generic-section': true, 'aria-labelledby': 'generic-title' },
      h('p', { class: 'list-title', id: 'generic-title', text: 'Generic foods (USDA)' }), status, genericList, usdaState === 'ready' ? usdaCredit() : null);
    return [mineShown ? mineBox : null, genericBox];
  }

  // A USDA food picked: the amount step on it, saved into My foods when you log it (D181), with the same check as
  // every food; already in My foods, that food.
  const pickGeneric = record => showAmount(state.foods.find(food => food.usdaId === record.id) ?? L.savedFood(record, { id: newId(), now: nowIso() }));

  function showMain() {
    const results = h('div', { class: 'results', 'data-results': true });
    const search = h('input', { class: 'search-input', type: 'search', placeholder: 'Search foods', 'aria-label': 'Search foods', autocomplete: 'off', enterkeyhint: 'search', value: query, 'data-search': true });
    const way = (glyph, label, run) => h('button', { class: 'button way', type: 'button', 'data-way': label, onclick: run }, icon(glyph), h('span', { text: label }));
    const ways = h('div', { class: 'ways' }, way('barcode', 'Scan', openScan), way('lightning', 'Quick add', showQuick), way('stack', 'Meals', () => showMeals('log')), way('plus', 'New food', () => showFoodForm(null, showMain, '')));
    const fill = () => {
      query = search.value;
      const words = query.trim();
      // While you type, the four ways step aside, so the results sit right under the search box, above the keyboard
      // (review 1, S1); they come back when the box is empty.
      ways.hidden = Boolean(words);
      if (!words) {
        const found = D.searchFoods(state.foods, '', Date.now());
        const list = h('ul', { class: 'picks', 'data-picks': true }, found.slice(0, 50).map(food => foodPick(food)));
        if (!state.foods.length) {
          put(list, h('li', { class: 'empty-state', 'data-first-use': true },
            h('span', { text: 'No foods yet. Search above for any food, add one you eat often, or use Quick add for plain numbers.' }),
            h('button', { class: 'button button-primary', type: 'button', text: 'New food', onclick: () => showFoodForm(null, showMain, '') })));
        }
        put(results, state.foods.length ? h('p', { class: 'list-title', text: 'Recent and frequent' }) : null, list);
        return;
      }
      put(results, localSections(words, { mine: food => showAmount(food), generic: pickGeneric, meals: true,
        emptyMine: h('li', { class: 'empty-state' }, h('span', { text: `None of your foods match “${words}”.` }),
          h('button', { class: 'button', type: 'button', text: 'New food', onclick: () => showFoodForm(null, showMain, words) })) }),
      brandSection(words, mapped => showFoodForm(null, showMain, '', { online: mapped }), { returnTo: showMain }));
    };
    refreshResults = () => { if (results.isConnected) fill(); };
    search.addEventListener('input', fill);
    // The keyboard's Search key closes the keyboard and searches brands for the words (D187), the notice first.
    search.addEventListener('keydown', event => {
      if (event.key !== 'Enter') return;
      event.preventDefault();
      search.blur();
      const words = search.value.trim();
      if (words && onLine()) searchBrands(words, showMain);
      results.scrollIntoView({ block: 'nearest' });
    });
    show(top('Add food'), slotChoice(() => addSlot, slot => { addSlot = slot; }), search, ways, results);
    fill();
  }
  // Scan (2f): the scanner is nutrition-scan.js. A code found in My foods opens its amount step (offline too); any other
  // is looked up on Open Food Facts through the food search's client (D171): found goes to the check screen (D125) with
  // the scanned code as the food's barcode; not found, offline or an error opens the new food form with the code and a
  // line saying which. settle: the scanner hands over (or goes back to the camera), so the typed number no longer holds
  // the sheet open (review 1, S2).
  function openScan() {
    if (!window.foodScan) { toast('The scanner could not be loaded. Reload the page to try again.'); return; }
    const ON = window.nutritionOnline;
    // Whether this scan may look a code up online: the privacy notice (D20) agreed to, now or before.
    let agreed = false;
    window.foodScan.open({
      foods: () => state.foods, showAmount, back: showMain, settle: () => { dirty = false; },
      newFood: from => showFoodForm(null, showMain, '', { barcode: from.barcode, note: from.note }),
      // The notice at the Scan tap (the lead's ruling, D171): Continue is remembered, as from the search; Not now still
      // opens the camera, with no online lookup for this scan. With no signal it is not shown: nothing could be sent, and
      // an unknown code says only your own foods were checked.
      // Brand search off (D187) covers scans too (security pass, 2026-12-18): no notice, no lookup, a line saying so.
      beforeLookup: async () => {
        if (!ON) return false;
        const known = await readAgreed();
        if (brandOff) return false;
        if (known) { agreed = true; return true; }
        if (!onLine()) return true;
        return new Promise(resolve => {
          const go = async () => {
            await agree();
            agreed = true;
            resolve(true);
          };
          // Back leaves the scan altogether: the add sheet, no camera (the promise is simply never answered).
          show(top(ON.noticeTitle, showMain), h('p', { class: 'online-notice', 'data-online-notice': true, text: ON.noticeText }),
            actions(action('Continue', 'data-online-continue', go), action('Not now', 'data-online-not-now', () => resolve(false), 'button-quiet big')));
        });
      },
      // Never sends a code unless the notice was agreed to; offline it answers at once, from no request.
      onlineOff: () => brandOff,
      lookup: async code => {
        if (!ON || brandOff) return { status: brandOff ? 'off' : 'unavailable' };
        if (!agreed) return onLine() ? { status: 'unavailable' } : { status: 'offline' };
        return ON.scanLookup(code);
      },
      found: (product, gtin) => showFoodForm(null, showMain, '', { online: product, barcode: gtin }),
    });
  }

  // ---------- the amount step: units (D175 to D179) ----------
  // choices: nutritionData.unitChoices (the food's servings, then g, oz, lb, and mL, fl oz, tsp, tbsp and cups where
  // they fit). start: { choice, value }. perFor(choice): the numbers to count with. A serving is counted with − and +;
  // any other unit is typed (fractions too, "1/2"). Switching the unit keeps the same amount of food, in the new unit.
  // Gives the controls and read(): { amount, unit, servingIndex, shown, choice, totals } or { error }.
  const optionText = (choice, base) => (choice.kind === 'serving'
    ? `${choice.label}${base !== 'serving' && choice.size ? ` (${fmtGrams(choice.size)} ${base})` : ''}`
    : D.measures[choice.unit].names);
  const typedText = n => String(n).replace(/,/g, '');
  // gap: one line under the calories when the food has no cups or spoons yet (nutritionData.unitGap), or null; tied to
  // the picker. onCustom: "Custom amount…", the picker's last option, opens the custom amount form (review 1, S3); the
  // picker stays on the unit it had.
  function amountControls({ choices, start, base, perFor, onSubmit, gap = null, onCustom = null }) {
    let choice = choices.find(item => item.key === start?.choice?.key) ?? choices[0];
    let count = choice.kind === 'serving' ? start.value : 1;
    // The exact amount of food in g or ml, kept while you only switch units (review 2, S2): the field shows it rounded,
    // and until you type, what is logged is this, never the rounded number read back. written: what the app wrote.
    // start.exact: an entry or food whose unit was switched that way before opens on the same exact amount.
    let exact = choice.kind === 'measure' && start?.exact > 0 ? start.exact : null;
    let written = exact !== null ? typedText(start.value) : null;
    const amountInput = numberInput(choice.kind === 'measure' ? typedText(start.value) : '', 'decimal', { 'data-grams': true, 'data-amount': true });
    amountInput.addEventListener('keydown', event => { if (event.key === 'Enter') { event.preventDefault(); onSubmit(); } });
    const select = h('select', { class: 'unit-select', 'data-unit': true }, choices.map(item => h('option', { value: item.key, text: optionText(item, base) })),
      onCustom ? h('option', { value: 'custom', text: 'Custom amount…', 'data-unit-custom': true }) : null);
    select.value = choice.key;
    const unitField = choices.length > 1 || onCustom ? field('Unit', select) : null;
    const output = h('output', { 'aria-live': 'polite', 'data-count': true });
    const liveId = `live-${newId()}`;
    const live = h('div', { class: 'live', 'aria-live': 'polite', 'data-live': true, id: liveId });
    const gapId = `gap-${newId()}`;
    const gapNote = gap ? h('p', { class: 'note', 'data-unit-gap': true, id: gapId, text: gap }) : null;
    if (gapNote) select.setAttribute('aria-describedby', gapId);
    const minus = h('button', { class: 'button', type: 'button', 'aria-label': 'Half a serving less', text: '−', 'data-less': true, onclick: () => { count = D.stepServings(count, -1); update(); } });
    const plus = h('button', { class: 'button', type: 'button', 'aria-label': 'Half a serving more', text: '+', 'data-more': true, onclick: () => { count = D.stepServings(count, 1); update(); } });
    const stepper = h('div', { class: 'stepper' }, minus, output, plus);
    const amountField = field('Amount', amountInput);
    const amountLabel = amountField.querySelector('span');
    // The iPhone's decimal keypad has no "/" (review 1, S2): a quarter, a third, a half and three quarters as buttons, for
    // cups, spoons, fl oz and lb.
    const parts = h('div', { class: 'fraction-row', role: 'group', 'aria-label': 'Part of one' },
      [['0.25', '¼', 'A quarter'], ['0.333', '⅓', 'A third'], ['0.5', '½', 'A half'], ['0.75', '¾', 'Three quarters']].map(([value, text, name]) =>
        h('button', { class: 'button', type: 'button', text, 'aria-label': name, 'data-fraction': value, onclick: () => { amountInput.value = value; exact = null; update(); } })));

    function read() {
      if (choice.kind === 'serving') {
        const stored = D.storedAmount(choice, count, base);
        const totals = D.totalsFor(perFor(choice), stored.amount, stored.unit);
        return totals ? { ...stored, choice, totals, baseAmount: choice.size ? count * choice.size : null } : { error: 'This amount does not fit this food.' };
      }
      const typed = D.readUnitAmount(amountInput.value, choice);
      if (typed.error) return { error: typed.error };
      const stored = exact !== null && amountInput.value === written && D.round1(exact) > 0
        ? D.keptAmount(choice, typed.value, exact, base)
        : D.storedAmount(choice, typed.value, base);
      const totals = D.totalsFor(perFor(choice), stored.amount, stored.unit);
      return totals ? { ...stored, choice, totals, baseAmount: exact !== null && amountInput.value === written ? exact : typed.value * choice.toBase } : { error: 'That amount gives numbers too large to save.' };
    }
    function update() {
      const serving = choice.kind === 'serving';
      stepper.hidden = !serving;
      amountField.hidden = serving;
      parts.hidden = serving || ['g', 'ml', 'oz'].includes(choice.unit);
      amountLabel.textContent = serving ? 'Amount' : `Amount in ${D.measures[choice.unit].names}`;
      // The serving's weight as the picker shows it, to 0.1 (review 1, S3).
      const size = base !== 'serving' && choice.size ? ` (${fmtGrams(choice.size * count)} ${base})` : '';
      put(output, h('span', { text: D.fmtCount(count) }), h('small', { text: `× ${serving ? choice.label : '1 serving'}${serving ? size : ''}` }));
      minus.disabled = count <= D.settings.servingStep;
      const now = read();
      // A typed amount that cannot be logged (empty, not a number) is marked on its field, its reason in the live line
      // (review 1, Could 6).
      if (!serving && now.error) { amountInput.setAttribute('aria-invalid', 'true'); amountInput.setAttribute('aria-describedby', liveId); }
      else { amountInput.removeAttribute('aria-invalid'); amountInput.removeAttribute('aria-describedby'); }
      // In a unit other than the food's own, the line also says what that is in g or ml ("= 355 g").
      const same = !now.error && now.shown ? `${D.unitText(now.shown.amount, now.shown.unit)} = ${fmtGrams(now.amount)} ${base}` : null;
      put(live, now.error
        ? h('span', { class: 'note', text: now.error })
        : [h('strong', { text: `${fmtInt(now.totals.kcal)} kcal`, 'data-live-kcal': now.totals.kcal }),
          h('span', { class: 'row-sub', text: `${fmtGrams(now.totals.protein)} g protein · ${fmtGrams(now.totals.carbs)} g carbs · ${fmtGrams(now.totals.fat)} g fat` }),
          same ? h('span', { class: 'row-sub', 'data-live-same': true, text: same }) : null]);
    }
    // Switching keeps the exact amount of food: a serving's count to 0.01 (− and + still step in halves), another unit's
    // number to 0.01 (0.1 in g or ml) shown, the exact g or ml kept until you type.
    select.addEventListener('change', () => {
      if (select.value === 'custom') { select.value = choice.key; onCustom?.(); return; }
      const before = read();
      const next = choices.find(item => item.key === select.value) ?? choice;
      const amount = exact ?? (before.error ? null : before.baseAmount);
      if (next.kind === 'serving') {
        if (amount && next.size) count = Math.min(D.settings.mostServings, Math.max(0.01, Math.round(amount / next.size * 100) / 100));
        else if (choice.kind !== 'serving') count = 1;
        exact = null;
      } else {
        const value = amount ? amount / next.toBase : 1;
        amountInput.value = typedText(next.toBase === 1 ? D.round1(value) : Math.round(value * 100) / 100);
        written = amountInput.value;
        exact = amount || null;
      }
      choice = next;
      update();
    });
    amountInput.addEventListener('input', () => { exact = null; update(); });
    update();
    // where(): the unit and number on screen, to open the step on them again (back from Save as my food).
    const where = () => {
      if (choice.kind === 'serving') return { key: choice.key, value: count };
      const typed = D.readUnitAmount(amountInput.value, choice);
      return typed.error ? null : { key: choice.key, value: typed.value, ...(exact !== null && amountInput.value === written ? { exact } : {}) };
    };
    return { nodes: [unitField, stepper, amountField, parts, live, gapNote], read, where, focusGrams: () => (choice.kind === 'measure' ? amountInput : select).focus(), choice: () => choice };
  }

  // A custom amount saved on the food (D185): "1 bowl" = 320 g, or "1 cup" = 240 g, which also lets the food be logged in
  // cups and spoons. Gives { serving } or { errors }.
  function readCustom(label, size, base) {
    const errors = {};
    const name = String(label ?? '').replace(/\s+/g, ' ').trim();
    const value = D.parseNumber(size);
    if (!name) errors.label = 'Give it a name, like 1 bowl.';
    else if (name.length > D.settings.nameLength) errors.label = 'Keep it shorter.';
    if (value === null) errors.size = `Type its weight in ${base}.`;
    else if (Number.isNaN(value) || D.round1(value) <= 0) errors.size = 'Use a number above 0, like 320.';
    else if (value > D.settings.servingSize) errors.size = `That is more than ${fmtInt(D.settings.servingSize)} ${base}.`;
    return Object.keys(errors).length ? { errors } : { serving: { label: name, size: D.round1(value) } };
  }

  // The amount step: after a food is picked. food may not be in My foods yet (a USDA pick): it is saved with the entry.
  // The entry's id is made when the view opens, so a repeated write is the same record, never a second one.
  // start: { key, value } to open on (after a custom amount is added).
  function showAmount(food, { back = showMain, start = null, custom = null } = {}) {
    const id = newId();
    const saved = state.foods.some(item => item.id === food.id);
    const choices = D.foodUnits(food);
    const opening = start ? { choice: choices.find(item => item.key === start.key), value: start.value, exact: start.exact } : D.startUnit(food, choices);
    const log = async () => {
      const now = controls.read();
      if (now.error) { controls.focusGrams(); return; }
      const entry = D.makeEntry({ food, amount: now.amount, unit: now.unit, servingIndex: now.servingIndex, day: sheetDay, slot: addSlot, id, now: nowIso(), shown: now.shown });
      if (!entry) return;
      const used = D.usedFood(food, now, nowIso());
      // A food new to My foods passes the backup file's food check first (D126), as every food does.
      if (!saved && !D.checkFoodRecord(used)) { toast('These numbers can\'t be saved. Check them and try again.'); return; }
      await logged(entry, used, food.name);
    };
    // Custom amount (D185): not for a per-serving food, whose numbers are per its one serving. It opens from the link or
    // from the picker's last option, "Custom amount…" (review 1, S3).
    let openCustom = null;
    const controls = amountControls({ choices, start: opening, base: food.base, perFor: choice => D.perOf(food, choice.kind === 'serving' ? choice.index : 0), onSubmit: () => once(log),
      gap: D.unitGap(choices, food.base, { canAdd: food.base !== 'serving' }), onCustom: food.base !== 'serving' ? () => openCustom?.() : null });
    let customPart = null;
    if (food.base !== 'serving') {
      const draft = custom ?? { open: false, label: '', size: '', errors: {} };
      const labelInput = h('input', { type: 'text', autocomplete: 'off', maxlength: D.settings.nameLength, placeholder: '1 piece', value: draft.label, 'data-custom-label': true });
      const sizeInput = numberInput(draft.size, 'decimal', { placeholder: food.base === 'g' ? '240' : '330', 'data-custom-size': true });
      const addCustom = async () => {
        const read = readCustom(labelInput.value, sizeInput.value, food.base);
        if (read.errors) { showAmount(food, { back, start: null, custom: { open: true, label: labelInput.value, size: sizeInput.value, errors: read.errors } }); return; }
        const next = { ...food, servings: [...food.servings, read.serving], ...(saved ? { updatedAt: nowIso() } : {}) };
        if (!D.checkFoodRecord(next) && saved) { toast('That amount can\'t be saved on this food.'); return; }
        if (saved) {
          try {
            await S.putFood(next);
            state.foods = await S.allFoods();
          } catch (error) {
            console.warn(error);
            saveFailed();
            return;
          }
        }
        dirty = false;
        showAmount(next, { back, start: { key: `serving-${next.servings.length - 1}`, value: 1 } });
        toast(saved ? `Saved ${read.serving.label} on ${food.name}.` : `Added ${read.serving.label}. It is saved with the food when you log it.`);
      };
      const hint = food.base === 'g' && !D.densityOf(food) ? h('p', { class: 'note', text: 'Name it 1 cup, 1 tbsp or 1 tsp with its weight, and you can log this food in cups and spoons too.' }) : null;
      const form = h('div', { class: 'custom-amount', 'data-custom-form': true, hidden: !draft.open },
        h('div', { class: 'grid-2' }, field('Name', labelInput, draft.errors.label), field(`Weight in ${food.base}`, sizeInput, draft.errors.size)), hint,
        h('button', { class: 'button', type: 'button', text: 'Save amount', 'data-custom-save': true, 'data-action': true, onclick: () => once(addCustom) }));
      const opener = h('button', { class: 'button button-link', type: 'button', text: '+ Custom amount', 'aria-expanded': String(draft.open), 'data-custom-open': true,
        onclick: () => { form.hidden = !form.hidden; opener.setAttribute('aria-expanded', String(!form.hidden)); if (!form.hidden) labelInput.focus(); } });
      openCustom = () => { form.hidden = false; opener.setAttribute('aria-expanded', 'true'); form.scrollIntoView?.({ block: 'nearest' }); labelInput.focus(); };
      customPart = [opener, form];
    }
    const source = food.source === 'usda' && !saved ? h('p', { class: 'note', 'data-usda-note': true, text: 'A generic food from USDA. It is saved in My foods when you log it.' }) : null;
    // Save as my food (P14, 2026-12-09): your own copy of this food, with your amount first and your name for it. The
    // database's entry (and the food it came from) is never changed.
    const database = food.source === 'usda' || food.source === 'off';
    const saveCopy = h('button', { class: 'button button-link', type: 'button', text: database ? 'Save as my food' : 'Save a copy as a new food', 'data-save-copy': true,
      onclick: () => showOwnCopy(food, { amount: controls.read(), where: controls.where(), back }) });
    show(top(food.name, back), food.brand ? h('p', { class: 'note', text: food.brand }) : null, source,
      slotChoice(() => addSlot, slot => { addSlot = slot; }), controls.nodes, customPart, saveCopy,
      actions(action('Log', 'data-log', log)));
    if (custom?.errors && Object.keys(custom.errors).length) body.querySelector('[data-custom-form] [aria-invalid="true"]')?.focus();
  }

  // Save as my food: a name (yours to change) and, for a food weighed in g or ml, your amount as its first serving ("1
  // medium" = 100 g, where the database says 118 g), with the numbers that amount gives, live. Save puts a new food in My
  // foods (source own, copiedFrom naming the original) and opens its amount step on your amount. Back asks first once
  // something was typed (P15). from: { amount: the amount step's read(), where: its unit and number, back }.
  function showOwnCopy(food, from, typed = null, errors = {}) {
    // Typing on the amount step is not this form's: Back with nothing changed here goes straight back, and the amount
    // step comes back with what was typed there still holding the sheet open (review 1, Could 7).
    if (!typed) { from.dirty = dirty; dirty = false; }
    const reopen = () => { showAmount(food, { back: from.back, start: from.where }); dirty = Boolean(from.dirty); };
    const perServing = food.base === 'serving';
    const reading = from.amount && !from.amount.error ? from.amount : null;
    const one = reading?.choice?.kind === 'serving' && reading.amount === 1;
    const startLabel = one ? reading.choice.label : '1 serving';
    const startSize = reading?.baseAmount ? String(D.round1(reading.baseAmount)) : (food.servings?.[0]?.size ? String(food.servings[0].size) : '100');
    const values = typed ?? { name: food.name, label: startLabel, size: startSize };
    const nameInput = h('input', { type: 'text', autocomplete: 'off', maxlength: D.settings.nameLength, value: values.name, 'data-copy-name': true });
    const labelInput = h('input', { type: 'text', autocomplete: 'off', maxlength: D.settings.nameLength, value: values.label, placeholder: '1 medium', 'data-copy-label': true });
    const sizeInput = numberInput(values.size, 'decimal', { 'data-copy-size': true });
    const now = () => ({ name: nameInput.value, label: labelInput.value, size: sizeInput.value });
    const live = h('p', { class: 'live', 'aria-live': 'polite', 'data-copy-live': true });
    const update = () => {
      if (perServing) { put(live); return; }
      const size = D.parseNumber(sizeInput.value);
      const totals = size > 0 && !Number.isNaN(size) ? D.totalsFor(D.perOf({ ...food, servings: [] }, 0), D.round1(size), food.base) : null;
      put(live, totals ? [h('strong', { text: `${labelInput.value.trim() || 'Your amount'} (${fmtGrams(size)} ${food.base}): ${fmtInt(totals.kcal)} kcal` }),
        h('span', { class: 'row-sub', text: `${fmtGrams(totals.protein)} g protein · ${fmtGrams(totals.carbs)} g carbs · ${fmtGrams(totals.fat)} g fat` })] : null);
    };
    [labelInput, sizeInput].forEach(input => input.addEventListener('input', update));
    const save = async () => {
      const read = D.readOwnCopy(now(), food.base);
      if (!read.ok) { showOwnCopy(food, from, now(), read.errors); body.querySelector('[aria-invalid="true"]')?.focus(); return; }
      const copy = D.ownCopy(food, { id: newId(), now: nowIso(), name: read.name, serving: read.serving });
      if (!D.checkFoodRecord(copy)) { toast('These numbers can\'t be saved. Check them and try again.'); return; }
      try {
        await S.putFood(copy);
        state.foods = await S.allFoods();
      } catch (error) {
        console.warn(error);
        saveFailed();
        return;
      }
      dirty = false;
      showAmount(copy, { back: from.back });
      // P1: the new food's name glows once; the message names where it is kept.
      pulse(body.querySelector('#sheet-title'), 'is-saved');
      toast(`Saved ${copy.name} in My foods.${food.source === 'usda' ? ' The USDA food is unchanged.' : food.source === 'off' ? ' The Open Food Facts entry is unchanged.' : ''}`);
    };
    const whose = food.source === 'usda' ? 'The USDA food' : food.source === 'off' ? 'The Open Food Facts food' : `${food.name}`;
    show(top(food.source === 'usda' || food.source === 'off' ? 'Save as my food' : 'Save a copy', reopen, null, { ask: true }),
      h('p', { class: 'note', 'data-copy-note': true, text: `Your own copy, in My foods, with the same numbers ${perServing ? 'per serving' : `per 100 ${food.base}`}. ${whose} stays as it is.` }),
      field('Name', nameInput, errors.name),
      perServing ? null : h('div', { class: 'grid-2' }, field('Your amount', labelInput, errors.label), field(food.base === 'g' ? 'Weight in g' : 'Amount in ml', sizeInput, errors.size)),
      perServing ? null : h('p', { class: 'note', text: 'Your amount comes first when you log this food. Its other servings are kept after it.' }),
      live,
      actions(action('Save my food', 'data-save-copy-go', save)));
    update();
  }

  // Quick add: plain numbers, never saved as a food.
  function quickFields(values, errors, onInput) {
    const input = (key, mode) => {
      const node = numberInput(values[key], mode, { 'data-q': key, placeholder: key === 'kcal' ? 'from macros' : '0' });
      node.addEventListener('input', onInput);
      return node;
    };
    const nameInput = h('input', { type: 'text', autocomplete: 'off', placeholder: 'Quick add', value: values.name ?? '', 'data-q': 'name', maxlength: D.settings.nameLength });
    return [field('Name (optional)', nameInput, errors.name),
      h('div', { class: 'grid-2' }, field('Calories', input('kcal', 'numeric'), errors.kcal), field('Protein g', input('protein', 'decimal'), errors.protein),
        field('Carbs g', input('carbs', 'decimal'), errors.carbs), field('Fat g', input('fat', 'decimal'), errors.fat))];
  }
  const readQuickFields = () => Object.fromEntries(['name', 'kcal', 'protein', 'carbs', 'fat'].map(key => [key, body.querySelector(`[data-q="${key}"]`)?.value ?? '']));

  function quickNote(note) {
    const read = D.readQuick(readQuickFields());
    note.textContent = read.workedKcal && read.values.kcal ? `Calories worked out from the macros: ${fmtInt(read.values.kcal)}.` : 'Leave calories blank and they are worked out from the macros.';
  }

  function showQuick(values = {}, errors = {}, id = newId()) {
    const note = h('p', { class: 'note', 'data-quick-note': true });
    const save = async () => {
      const read = D.readQuick(readQuickFields());
      if (!read.ok) return showQuick(readQuickFields(), read.errors, id);
      await logged(D.makeQuickEntry({ values: read.values, day: sheetDay, slot: addSlot, id, now: nowIso() }), null, read.values.name);
    };
    show(top('Quick add', showMain), slotChoice(() => addSlot, slot => { addSlot = slot; }),
      quickFields(values, errors, () => quickNote(note)), note,
      actions(action('Log it', 'data-log', save)));
    quickNote(note);
    body.querySelector('[aria-invalid="true"]')?.focus();
  }

  // ---------- editing an entry ----------
  function openEdit(entry) {
    begin();
    let slot = entry.slot;
    const remove = async () => {
      let record;
      try {
        record = await S.deleteEntry(entry.id);
      } catch (error) {
        console.warn(error);
        saveFailed();
        return;
      }
      await closeSheet({ final: true });
      await load();
      if (record) toast(`Deleted ${record.name}.`, async () => { await S.restoreEntry(record); await load(); });
    };
    const store = async updated => {
      try {
        await S.putEntry(updated);
      } catch (error) {
        console.warn(error);
        saveFailed();
        return;
      }
      await closeSheet({ final: true });
      bumped = { day: updated.day, slot: updated.slot, ids: [updated.id] };
      await load();
      toast(`Saved ${updated.name}.`);
    };
    const editActions = save => actions(action('Save', 'data-save', save), action('Delete', 'data-delete', remove, 'button-danger'));
    const choice = slotChoice(() => slot, value => { slot = value; });
    choice[0].textContent = 'Meal';

    if (entry.kind === 'quick') {
      const draw = (values, errors = {}) => {
        const note = h('p', { class: 'note', 'data-quick-note': true });
        const save = async () => {
          const read = D.readQuick(readQuickFields());
          if (!read.ok) return draw(readQuickFields(), read.errors);
          await store({ ...entry, ...read.values, slot, updatedAt: nowIso() });
        };
        show(top(entry.name), choice, quickFields(values, errors, () => quickNote(note)), note, editActions(save));
        quickNote(note);
      };
      draw({ name: entry.name === 'Quick add' ? '' : entry.name, kcal: String(entry.kcal), protein: String(entry.protein), carbs: String(entry.carbs), fat: String(entry.fat) });
      return;
    }
    // The same units as when logging (D178): the entry's own copy's (its serving, g or ml, cups with its weight per ml),
    // and the food's other servings while it is in My foods. The numbers are always the entry's own copy (D8).
    const food = state.foods.find(item => item.id === entry.foodId) ?? null;
    const choices = D.entryUnits(entry, food);
    const perFor = choice => (choice.kind === 'serving' && entry.per.base !== 'serving' && choice.size > 0 ? { ...entry.per, servingSize: choice.size } : entry.per);
    const save = async () => {
      const now = controls.read();
      if (now.error) { controls.focusGrams(); return; }
      const serving = now.choice.kind === 'serving' && entry.per.base !== 'serving' ? { label: now.choice.label, size: now.choice.size } : null;
      const updated = D.reamount(entry, now.amount, now.unit, nowIso(), { shown: now.shown, serving, gPerMl: food ? D.densityOf(food) : null });
      if (!updated) { toast('That amount gives numbers too large to save.'); return; }
      await store({ ...updated, slot });
    };
    const controls = amountControls({ choices, start: D.entryStart(entry, choices), base: entry.per.base, perFor, onSubmit: () => once(save),
      gap: D.unitGap(choices, entry.per.base, { canAdd: false }) });
    show(top(entry.name), choice, controls.nodes,
      h('p', { class: 'note', text: 'Uses the numbers this food had when you logged it.' }), editActions(save));
  }

  // ---------- new food and editing a food ----------
  // back: the view to return to. A food made from the add sheet goes straight to its amount step.
  // from: where a new food comes from, or null. from.online: a product from Open Food Facts (2e, nutritionOnline.mapProduct),
  // picked from the search or found by a scan: the form becomes the check screen (D125), filled with its numbers (a
  // number not given stays blank), saved with source 'off'. from.barcode (2f, a scan): the scanned 13-digit code, kept
  // on the food whatever code the service files it under. from.note: the scanner's line on what the lookup said.
  // New food's search (D186): type to find a food, pick one, and the form is filled in from it. A scanned code and its
  // line go with the pick.
  // The same rules as Add food's search (D187): brands only when you ask. Three rows of each part, so the form's Name
  // field stays close (review 1, M1). words: what to open with (back from the notice).
  function foodFinder({ back, barcode, note, words: opening = '' }) {
    loadUsda();
    readAgreed().then(() => refreshResults?.());
    const results = h('div', { class: 'results', 'data-prefill-results': true });
    const input = h('input', { class: 'search-input', type: 'search', placeholder: 'Search foods to fill this in', 'aria-label': 'Start from a food: search foods to fill this in', autocomplete: 'off', enterkeyhint: 'search', value: opening, 'data-prefill-search': true });
    const keep = { barcode, note };
    const reopen = () => showFoodForm(null, back, '', { ...keep, finderWords: input.value.trim() });
    const fill = () => {
      const words = input.value.trim();
      if (!words) { cancelBrand(); put(results); return; }
      put(results, localSections(words, { first: 3, verb: 'Fill in the form from it', mine: picked => showFoodForm(null, back, '', { copy: picked, ...keep }), generic: record => showFoodForm(null, back, '', { usda: record, ...keep }) }),
        brandSection(words, mapped => showFoodForm(null, back, '', { online: mapped, barcode }), { returnTo: reopen }));
    };
    refreshResults = () => { if (results.isConnected) fill(); };
    input.addEventListener('input', fill);
    input.addEventListener('keydown', event => {
      if (event.key !== 'Enter') return;
      event.preventDefault();
      input.blur();
      if (input.value.trim() && onLine()) searchBrands(input.value.trim(), reopen);
    });
    if (opening) queueMicrotask(fill);
    return h('section', { class: 'prefill', 'data-prefill': true }, h('p', { class: 'list-title', text: 'Start from a food (optional)' }), input, results);
  }

  // from.usda (D186): a USDA record picked in New food's search, the form filled in from it (saved with source 'usda');
  // from.copy: one of your foods picked there, its numbers copied into a new food of your own.
  function showFoodForm(food, back, name = '', from = null) {
    const editing = Boolean(food);
    const B = window.nutritionBarcode;
    const online = !editing && from?.online ? from.online : null;
    const usdaPick = !editing && !online && from?.usda ? from.usda : null;
    const copyFrom = !editing && !online && !usdaPick && from?.copy ? from.copy : null;
    const fibreText = n => (typeof n.fibre === 'number' ? String(n.fibre) : '');
    const draftFrom = item => ({ name: item.name, brand: item.brand ?? '', base: item.base, kcal: String(item.nutrients.kcal), protein: String(item.nutrients.protein), carbs: String(item.nutrients.carbs), fat: String(item.nutrients.fat),
      fibre: fibreText(item.nutrients), fibreInCarbs: item.nutrients.fibreInCarbs ?? null,
      servings: item.servings.map(serving => ({ label: serving.label, size: serving.size === null ? '' : String(serving.size) })) });
    const draft = editing ? draftFrom(food)
      : online ? window.nutritionOnline.draftOf(online)
        : usdaPick ? draftFrom(L.foodOf(usdaPick))
          : copyFrom ? draftFrom(copyFrom)
            : { name, brand: '', base: 'g', kcal: '', protein: '', carbs: '', fat: '', fibre: '', fibreInCarbs: null, servings: [{ label: '', size: '' }] };
    if (!draft.servings.length) draft.servings.push({ label: '', size: '' });
    if (online) draft.needMacros = true;
    // A food's barcode is kept as it is when you edit it, unless you remove it. A new one takes the scanned code (only a
    // checked one), else the product's own (a search pick), else none.
    const scanned = !editing && B?.isGtin(from?.barcode) ? from.barcode : null;
    let barcode = editing ? food.barcode ?? null : scanned ?? online?.barcode ?? null;
    let errors = {};
    // Made when the form opens, so a repeated save writes the same food.
    const id = editing ? food.id : newId();
    const createdAt = editing ? food.createdAt : nowIso();
    // The fibre choice came from where the product is sold (D138): said under it until you tap one.
    let guessed = Boolean(online?.fibreGuessed);
    // An unnamed product puts the cursor in Name once, not on every redraw (review 2026-12-08, O4).
    let namedFocus = false;
    // Start from a match (D186): the same search as Add food (your foods, USDA, and brands once you agreed to the notice)
    // fills this form in from a picked food. Made once, so a redraw keeps what you typed in it.
    const finder = !editing && !online && !usdaPick && !copyFrom ? foodFinder({ back, barcode: from?.barcode ?? null, note: from?.note ?? null, words: from?.finderWords ?? '' }) : null;

    const draw = () => {
      const bind = (node, set) => { node.addEventListener('input', () => { set(node.value); check(); }); return node; };
      const text = (key, extra = {}) => bind(h('input', { type: 'text', autocomplete: 'off', value: draft[key], 'data-f': key, maxlength: D.settings.nameLength, ...extra }), value => { draft[key] = value; });
      // A number Open Food Facts did not give shows no 0 that could pass for its value (D125).
      const placeholder = key => (online?.missing.includes(key) && key !== 'kcal' ? 'From the label' : key === 'kcal' ? 'from macros' : key === 'fibre' ? '' : '0');
      const number = (key, mode) => bind(numberInput(draft[key], mode, { 'data-f': key, placeholder: placeholder(key) }), value => { draft[key] = value; });
      const unit = draft.base === 'serving' ? 'serving' : `100 ${draft.base}`;
      const note = h('p', { class: 'note', 'data-food-note': true });
      // Fibre's label rule (D127): shown once a fibre is typed. A pressed choice tapped again goes back to "not sure".
      // Worded in review 2026-12-08 (S10): a question with yes and no.
      const guessNote = h('p', { class: 'note is-warning', 'data-fibre-guess': true, text: window.nutritionOnline?.guessLine ?? '' });
      const fibreChoice = h('div', { class: 'fibre-choice', 'data-fibre-choice': true },
        h('p', { class: 'choice-label', id: 'fibre-choice-label', text: 'Do the carbs on this label include the fibre?' }),
        h('div', { class: 'segmented', role: 'group', 'aria-labelledby': 'fibre-choice-label' },
          [[false, 'No (EU, UK)'], [true, 'Yes (US, Canada)']].map(([value, label]) => h('button', { class: 'button', type: 'button', 'aria-pressed': String(draft.fibreInCarbs === value), text: label, 'data-fibre-in': String(value),
            onclick: event => {
              draft.fibreInCarbs = draft.fibreInCarbs === value ? null : value;
              guessed = false;
              fibreChoice.querySelectorAll('[data-fibre-in]').forEach(button => button.setAttribute('aria-pressed', String(String(draft.fibreInCarbs) === button.dataset.fibreIn)));
              dirty = true;
              event.currentTarget.focus();
              check();
            } }))),
        guessNote,
        h('p', { class: 'note', text: 'This only matters for the carbs limit on Keto and Lower carb. Not sure? Leave both off (tap a pressed one again), and the carbs count as given.' }));
      const check = () => {
        fibreChoice.hidden = !String(draft.fibre ?? '').trim();
        guessNote.hidden = !(guessed && draft.fibreInCarbs !== null);
        // A number not given stops being marked once you type it (review 2026-12-08, O2).
        if (online) for (const key of online.missing) {
          const input = body.querySelector(`[data-f="${key}"]`);
          input?.closest('.field')?.classList.toggle('is-missing', !String(draft[key] ?? '').trim());
        }
        const read = D.readFood(draft);
        note.classList.toggle('is-warning', read.disagree);
        note.textContent = read.disagree ? 'These numbers don\'t add up. Check the label. You can still save.'
          : read.workedKcal && read.food.nutrients.kcal ? `Calories worked out from the macros: ${fmtInt(read.food.nutrients.kcal)} per ${unit === 'serving' ? 'serving' : unit}.`
            : 'Leave calories blank and they are worked out from the macros.';
      };
      const baseSwitch = h('div', { class: 'segmented', role: 'group', 'aria-label': 'The numbers are' },
        [['g', 'Per 100 g'], ['ml', 'Per 100 ml'], ['serving', 'Per serving']].map(([value, label]) => h('button', { class: 'button', type: 'button', 'aria-pressed': String(value === draft.base), text: label,
          onclick: () => { draft.base = value; draw(); } })));
      let servingPart;
      if (draft.base === 'serving') {
        servingPart = field('Serving name', bind(h('input', { type: 'text', autocomplete: 'off', placeholder: '1 slice', value: draft.servings[0].label, 'data-f': 'serving-0-label', maxlength: D.settings.nameLength }),
          value => { draft.servings[0].label = value; }), errors['serving-0-label']);
      } else {
        servingPart = h('div', { class: 'serving-rows' },
          h('p', { class: 'list-title', text: 'Servings (optional)' }),
          draft.servings.map((serving, index) => h('div', { class: 'serving-row' },
            field('Name', bind(h('input', { type: 'text', autocomplete: 'off', placeholder: '1 bar', value: serving.label, 'data-f': `serving-${index}-label`, maxlength: D.settings.nameLength }), value => { serving.label = value; }), errors[`serving-${index}-label`]),
            field(`Weight ${draft.base}`, bind(numberInput(serving.size, 'decimal', { 'data-f': `serving-${index}-size`, placeholder: '45' }), value => { serving.size = value; }), errors[`serving-${index}-size`]),
            h('button', { class: 'button', type: 'button', text: '×', 'aria-label': `Remove serving ${index + 1}`, onclick: () => {
              draft.servings.splice(index, 1);
              if (!draft.servings.length) draft.servings.push({ label: '', size: '' });
              errors = {};
              draw();
            } }))),
          h('button', { class: 'button button-link', type: 'button', text: '+ Add a serving', onclick: () => { draft.servings.push({ label: '', size: '' }); draw(); } }));
      }
      const save = async () => {
        const read = D.readFood(draft);
        if (!read.ok) { errors = read.errors; draw(); return; }
        const now = nowIso();
        const saved = editing
          // A database food whose numbers you changed becomes yours from this save on (review 1, Must 1).
          ? D.editedFood(food, { ...food, ...read.food, barcode, updatedAt: now, lastAmount: food.base === read.food.base ? food.lastAmount : null })
          : online ? { ...window.nutritionOnline.savedFood(read.food, online, { id, now: createdAt }), barcode }
            : { id, v: 1, ...read.food, lastAmount: null, barcode, source: usdaPick ? 'usda' : 'own', ...(usdaPick ? { usdaId: usdaPick.id } : {}), createdAt, updatedAt: now, lastUsedAt: null, useCount: 0 };
        if (online) saved.updatedAt = now;
        // Every food passes the same check a backup file's food must pass before it is written (D126), so a food from the
        // network, or a form this code got wrong, can never put a record in the log that a restore would refuse.
        if (!D.checkFoodRecord(saved)) { toast('These numbers can\'t be saved. Check them and try again.'); return; }
        try {
          await S.putFood(saved);
          state.foods = await S.allFoods();
        } catch (error) {
          console.warn(error);
          saveFailed();
          return;
        }
        dirty = false;
        if (online) showAmount(saved);
        else if (editing || back !== showMain) {
          showMyFoods();
          toast(`Saved ${saved.name}.`);
        } else showAmount(saved);
      };
      const remove = async () => {
        let record;
        try {
          record = await S.deleteFood(food.id);
          state.foods = await S.allFoods();
        } catch (error) {
          console.warn(error);
          saveFailed();
          return;
        }
        showMyFoods();
        if (record) toast(`Deleted ${record.name}.`, async () => { await S.restoreFood(record); state.foods = await S.allFoods(); if (sheet.open && !SM?.leaving(sheet) && body.querySelector('[data-my-foods]')) showMyFoods(); });
      };
      const ON = window.nutritionOnline;
      // The check screen (D125): where the numbers came from, which were not given, and the licence's credit.
      const missing = online ? ON.missingText(online.missing) : null;
      const fromOff = online || (editing && food.source === 'off');
      const numbers = h('div', { class: 'grid-2' }, field('Calories', number('kcal', 'numeric'), errors.kcal), field('Protein g', number('protein', 'decimal'), errors.protein),
        field('Carbs g', number('carbs', 'decimal'), errors.carbs), field('Fat g', number('fat', 'decimal'), errors.fat),
        field('Fibre g (optional)', number('fibre', 'decimal'), errors.fibre));
      // A number Open Food Facts did not give is marked until you type it.
      // Each is tied to the line that names it, for a screen reader (review 2026-12-08, O3), unless an error is shown.
      if (online) for (const key of online.missing) {
        const input = numbers.querySelector(`[data-f="${key}"]`);
        input?.closest('.field')?.classList.add('is-missing');
        if (input && !input.hasAttribute('aria-describedby')) input.setAttribute('aria-describedby', 'online-missing');
      }
      // 2f: the code this food is found by (a scanned one, or a food you edit, with Remove barcode).
      const barcodePart = barcode && (editing || scanned) ? h('div', { class: 'barcode-line', 'data-barcode': barcode },
        h('p', { class: 'note', text: `Barcode ${B ? B.show(barcode) : barcode}` }),
        editing ? h('button', { class: 'button button-link', type: 'button', text: 'Remove barcode', 'data-remove-barcode': true, onclick: () => { barcode = null; dirty = true; draw(); } }) : null) : null;
      show(top(editing ? 'Edit food' : online ? 'Check the numbers' : 'New food', back, null, { ask: true }),
        online ? h('p', { class: 'note', 'data-online-source': true, text: ON.sourceLine }) : null,
        usdaPick ? h('p', { class: 'note', 'data-usda-source': true, text: L.sourceLine }) : null,
        copyFrom ? h('p', { class: 'note', 'data-copy-source': true, text: `Copied from ${copyFrom.name}. Change what you need.` }) : null,
        !editing && !online && from?.note ? h('p', { class: 'note', 'data-barcode-note': true, text: from.note }) : null,
        barcodePart, finder,
        field('Name', text('name', { placeholder: 'Cottage cheese', required: true }), errors.name),
        field('Brand (optional)', text('brand'), errors.brand),
        baseSwitch,
        h('p', { class: 'list-title', text: draft.base === 'serving' ? 'Nutrition per serving' : `Nutrition per 100 ${draft.base}` }),
        missing ? h('p', { class: 'note is-warning', id: 'online-missing', 'data-online-missing': true, text: missing }) : null,
        numbers, fibreChoice,
        note, servingPart,
        editing ? h('p', { class: 'note', text: 'Days you already logged keep the numbers they were logged with.' }) : null,
        fromOff ? credit() : null,
        usdaPick || (editing && food.source === 'usda') ? usdaCredit() : null,
        actions(action(online ? 'Save and choose amount' : editing || back !== showMain ? 'Save food' : 'Save and choose amount', 'data-save-food', save),
          editing ? action('Delete food', 'data-delete-food', remove, 'button-danger') : null));
      check();
      const firstName = online && !draft.name && !namedFocus;
      namedFocus = true;
      (body.querySelector('[aria-invalid="true"]') ?? (firstName ? body.querySelector('[data-f="name"]') : null))?.focus();
    };
    draw();
  }

  // ---------- My foods, from the page menu ----------
  function showMyFoods() {
    const foods = [...state.foods].sort((a, b) => a.name.localeCompare(b.name, 'en', { sensitivity: 'base' }));
    show(top('My foods'),
      h('button', { class: 'button', type: 'button', text: '+ New food', onclick: () => showFoodForm(null, showMyFoods) }),
      foods.length
        ? h('ul', { class: 'picks', 'data-my-foods': true }, foods.map(food => h('li', {}, h('button', { class: 'row', type: 'button', 'data-food': food.id, 'aria-label': `${food.name}. Edit`, onclick: () => showFoodForm(food, showMyFoods) },
          h('span', { class: 'row-main' }, h('span', { class: 'row-name', text: food.name }),
            h('span', { class: 'row-sub', text: [food.brand, perLine(food), food.base !== 'serving' ? food.servings.filter(s => s.size).map(s => `${s.label} = ${fmtGrams(s.size)} ${food.base}`).join(', ') : ''].filter(Boolean).join(' · ') })),
          h('span', { class: 'row-go', 'aria-hidden': 'true', text: '›' })))))
        : h('p', { class: 'empty-state', 'data-my-foods': true, text: 'No foods yet. Foods you add are kept here, on this phone, and work offline.' }));
  }

  // ---------- saved meals (2b, second commit) ----------
  // mode 'log': from the add sheet, a tap logs the meal into the chosen slot. mode 'manage': from the page menu, a tap
  // opens the meal to edit or delete.
  function mealPick(meal, mode = 'log') {
    const logging = mode === 'log';
    return h('li', {}, h('button', { class: 'row', type: 'button', 'data-meal': meal.id,
      'aria-label': `${meal.name}, ${D.mealLine(meal)}. ${logging ? 'Log it' : 'Edit'}`,
      onclick: () => (logging ? once(() => logMeal(meal)) : showMealForm(meal, () => showMeals('manage'))) },
    h('span', { class: 'row-main' }, h('span', { class: 'row-name', text: meal.name }), h('span', { class: 'row-sub', text: `Meal · ${D.mealLine(meal)}` })),
    logging ? h('span', { class: 'pick-plus', 'aria-hidden': 'true' }, icon('plus')) : h('span', { class: 'row-go', 'aria-hidden': 'true', text: '›' })));
  }

  // One tap logs every item as its own entry in the chosen slot (D8 copies), with one Undo for the whole meal.
  async function logMeal(meal) {
    const now = nowIso();
    const entries = D.mealEntries(meal, { day: sheetDay, slot: addSlot, now, makeId: newId });
    const before = state.loaded === sheetDay ? state.entries : null;
    try {
      await S.addEntries(entries, D.usedMeal(meal, now));
    } catch (error) {
      console.warn(error);
      saveFailed();
      return;
    }
    await closeSheet({ final: true });
    bumped = { day: sheetDay, slot: addSlot, ids: entries.map(entry => entry.id) };
    await load();
    toast(`Logged ${meal.name} in ${D.slotNames[addSlot]}.${winLine(before, entries[0]?.day)}`, async () => {
      await S.deleteEntries(entries.map(entry => entry.id));
      await load();
    });
  }

  function showMeals(mode) {
    const meals = D.foodOrder(state.meals, Date.now());
    const back = mode === 'log' ? showMain : null;
    show(top('Meals', back),
      mode === 'log' ? slotChoice(() => addSlot, slot => { addSlot = slot; }) : null,
      h('button', { class: 'button', type: 'button', text: '+ New meal', 'data-new-meal': true, onclick: () => showMealForm(null, () => showMeals(mode)) }),
      meals.length
        ? h('ul', { class: 'picks', 'data-meals': true }, meals.map(meal => mealPick(meal, mode)))
        : h('p', { class: 'empty-state', 'data-meals': true, text: 'No meals yet. Save a slot as a meal from the day screen (Save as meal), or build one here from your foods.' }),
      mode === 'log' && meals.length ? h('p', { class: 'note', text: 'A tap logs the whole meal. Each item gets its own entry, so you can still change one.' }) : null);
  }

  // Making or editing a meal: its name and items. An item comes from a slot (Save as meal) or from your foods with an
  // amount. back: the view to return to; null when it was opened from a slot (the sheet then closes when saved).
  // draft carries the typing between the form and the food picker.
  function showMealForm(meal, back, draft = null) {
    const editing = Boolean(meal);
    const work = draft ?? { name: meal?.name ?? '', items: meal ? meal.items.map(item => ({ ...item })) : [] };
    const id = work.id ?? (work.id = meal?.id ?? newId());
    const errors = work.errors ?? {};
    work.errors = null;
    // A draft that differs from the saved meal holds the sheet open (backdrop and Escape), even after Back from the
    // food picker, which clears the typing flag of the view it leaves.
    if (work.name !== (meal?.name ?? '') || JSON.stringify(work.items) !== JSON.stringify(meal?.items ?? [])) dirty = true;
    const nameInput = h('input', { type: 'text', autocomplete: 'off', placeholder: 'Usual breakfast', value: work.name, maxlength: D.settings.nameLength, 'data-meal-name': true });
    nameInput.addEventListener('input', () => { work.name = nameInput.value; });
    const total = D.sumTotals(work.items);
    const save = async () => {
      const read = D.readMeal(work);
      if (!read.ok) {
        work.errors = read.errors;
        return showMealForm(meal, back, work);
      }
      const saved = D.makeMeal({ id, name: read.name, items: work.items, now: nowIso(), before: meal });
      try {
        await S.putMeal(saved);
        state.meals = await S.allMeals();
        renderSlots();
      } catch (failure) {
        console.warn(failure);
        saveFailed();
        return;
      }
      dirty = false;
      if (back) {
        back();
        toast(`Saved ${saved.name}.`);
      } else {
        await closeSheet({ final: true });
        toast(`Saved the meal ${saved.name}. Find it under Meals when you add food.`);
      }
    };
    const remove = async () => {
      let record;
      try {
        record = await S.deleteMeal(meal.id);
        state.meals = await S.allMeals();
        renderSlots();
      } catch (failure) {
        console.warn(failure);
        saveFailed();
        return;
      }
      dirty = false;
      (back ?? (() => showMeals('manage')))();
      if (record) toast(`Deleted ${record.name}.`, async () => { await S.restoreMeal(record); state.meals = await S.allMeals();
        renderSlots(); if (sheet.open && !SM?.leaving(sheet) && body.querySelector('[data-meals]')) showMeals('manage'); });
    };
    show(top(editing ? 'Edit meal' : 'New meal', back),
      field('Meal name', nameInput, errors.name),
      h('p', { class: 'list-title', text: work.items.length ? `${D.itemsText(work.items.length)} · ${fmtInt(total.kcal)} kcal · ${fmtGrams(total.protein)} g protein` : 'No items yet' }),
      work.items.length ? h('ul', { class: 'picks', 'data-meal-items': true }, work.items.map((item, index) => h('li', { class: 'meal-item' },
        h('span', { class: 'row-main' }, h('span', { class: 'row-name', text: item.name }),
          h('span', { class: 'row-sub', text: `${D.amountText({ ...item, kind: item.per ? 'food' : 'quick' })} · ${fmtInt(item.kcal)} kcal` })),
        h('button', { class: 'button', type: 'button', text: '×', 'aria-label': `Remove ${item.name} from the meal`, 'data-remove-item': index,
          onclick: () => { work.items.splice(index, 1); dirty = true; showMealForm(meal, back, work); } })))) : null,
      errors.items ? h('p', { class: 'field-error', 'data-meal-items-error': true, text: errors.items }) : null,
      h('button', { class: 'button', type: 'button', text: '+ Add a food', 'data-meal-add-food': true, onclick: () => showMealFoodPick(meal, back, work) }),
      editing ? h('p', { class: 'note', text: 'Days you already logged keep the numbers they were logged with.' }) : null,
      actions(action('Save meal', 'data-save-meal-form', save), editing ? action('Delete meal', 'data-delete-meal', remove, 'button-danger') : null));
    // After a refused save, focus goes to what needs fixing: the name, else the items.
    if (errors.name) nameInput.focus();
    else if (errors.items) body.querySelector('[data-meal-add-food]')?.focus();
  }

  // A food for the meal: pick one of your foods, then its amount.
  function showMealFoodPick(meal, back, work) {
    const list = h('ul', { class: 'picks', 'data-meal-food-picks': true });
    const search = h('input', { class: 'search-input', type: 'search', placeholder: 'Search your foods', 'aria-label': 'Search your foods', autocomplete: 'off', 'data-search': true });
    const toForm = () => showMealForm(meal, back, work);
    const fill = () => {
      const found = D.searchFoods(state.foods, search.value.trim(), Date.now());
      put(list, found.length ? found.slice(0, 50).map(food => h('li', {}, h('button', { class: 'row', type: 'button', 'data-food': food.id, onclick: () => showMealAmount(food) },
        h('span', { class: 'row-main' }, h('span', { class: 'row-name', text: food.name }), h('span', { class: 'row-sub', text: perLine(food) })),
        h('span', { class: 'pick-plus', 'aria-hidden': 'true' }, icon('plus')))))
        : h('li', { class: 'empty-state', text: state.foods.length ? 'None of your foods match.' : 'No foods yet. Add one with New food first.' }));
    };
    const showMealAmount = food => {
      const add = () => {
        const now = controls.read();
        if (now.error) { controls.focusGrams(); return; }
        const item = D.mealItemFromFood(food, now.amount, now.unit, now.servingIndex, now.shown);
        if (!item) return;
        work.items.push(item);
        dirty = true;
        toForm();
      };
      const choices = D.foodUnits(food);
      const controls = amountControls({ choices, start: D.startUnit(food, choices), base: food.base, perFor: choice => D.perOf(food, choice.kind === 'serving' ? choice.index : 0), onSubmit: add,
        gap: D.unitGap(choices, food.base, { canAdd: false }) });
      show(top(food.name, () => showMealFoodPick(meal, back, work)), controls.nodes,
        actions(h('button', { class: 'button button-primary big', type: 'button', text: 'Add to meal', 'data-add-to-meal': true, onclick: add })));
    };
    search.addEventListener('input', fill);
    show(top('Add a food', toForm), search, list);
    fill();
  }

  // ---------- targets (2c) ----------
  // Spec: "Nutrition - Targets". The setup asks one question a screen (2026-12-19, target-steps.js), the result shows each number with its
  // reason and lets you change any of them, and Save writes a targets record from today (earlier days keep theirs).
  // The arithmetic is nutritionData's (calculateTargets, editTargets, readSetup, readTargetNumbers).
  const T = D.targetSettings;
  const thisYear = () => new Date().getFullYear();
  const advice = () => h('div', { class: 'advice', 'data-advice': true },
    h('p', { class: 'advice-title', text: 'An estimate, not medical advice' }),
    h('p', { text: 'These targets come from a standard formula and your answers. They are a starting point, not medical or dietary advice, and your real needs may differ. If you are pregnant or breastfeeding, have or have had an eating disorder, or have a medical condition such as diabetes or kidney disease, talk to a doctor or registered dietitian before following a calorie target.' }));
  const sexNames = { male: 'Male', female: 'Female', unsaid: 'Prefer not to say' };
  // Under 14 by the strict count (D50): typing your own only.
  const underAgeText = 'Calculated targets are for ages 14 and up. You can type your own targets.';
  const goalNames = { lose: 'Lose', hold: 'Maintain', gain: 'Gain' };
  const lowFatText = 'Losing weight isn\'t offered at this body fat. You can maintain or gain.';
  const fmtPercent = n => n.toLocaleString('en-US', { maximumFractionDigits: 2 });

  // Where the setup starts: your earlier answers, and the weight from your latest weigh-in (in the app's unit, D6).
  // aim: the goal picked in the first run; targets you already have keep theirs.
  function setupDraft(aim = null) {
    const unit = unitNow();
    const profile = state.profile && typeof state.profile === 'object' ? state.profile : {};
    const before = state.todayTarget?.inputs ?? {};
    const latest = weighIns().at(-1);
    const draft = { unit, touched: false, sex: D.sexes.includes(profile.sex) ? profile.sex : null, birthYear: Number.isInteger(profile.birthYear) ? String(profile.birthYear) : '',
      cm: '', ft: '', inch: '', weight: '', weightFrom: null,
      // From your latest logged body fat (2d), else your saved answers.
      bodyFat: typeof profile.bodyFat === 'number' && Number.isFinite(profile.bodyFat) ? String(profile.bodyFat) : '', bodyFatFrom: null,
      activity: D.activities.some(a => a.key === profile.activity) ? profile.activity : null,
      // goalGiven: the first run has just asked it, so it is not asked again (target-steps.js).
      goalGiven: aim !== null && !D.goals.includes(before.goal),
      goal: D.goals.includes(before.goal) ? before.goal : aim ?? 'lose', pace: before.pacePercent > 0 ? before.pacePercent : null };
    const cm = typeof profile.heightCm === 'number' && profile.heightCm > 0 ? profile.heightCm : null;
    if (cm && unit === 'kg') draft.cm = String(D.round1(cm));
    if (cm && unit === 'lb') {
      const inches = Math.round(cm / T.cmPerInch);
      draft.ft = String(Math.floor(inches / 12));
      draft.inch = String(inches % 12);
    }
    if (latest) {
      draft.weight = String(D.round1(latest.unit === unit ? latest.weight : D.weightIn(D.kgFrom(latest.weight, latest.unit), unit)));
      draft.weightFrom = latest.date;
    } else if (before.weightKg > 0) draft.weight = String(D.round1(D.weightIn(before.weightKg, unit)));
    draft.pace ??= draft.goal === 'hold' ? null : T.startPace[draft.goal];
    const now = fatNow();
    if (now?.from === 'log') {
      draft.bodyFat = String(now.value);
      draft.bodyFatFrom = now.day;
    }
    // With your answers already saved it opens on a short list of them (listed), so changing one takes a tap or two.
    const ready = D.readSetup(draft, { unit, year: thisYear() });
    draft.listed = Boolean(state.todayTarget?.inputs) || (ready.ok && !ready.underAge);
    draft.step = draft.listed ? 'list' : 'sex';
    return draft;
  }

  // Typing again in a field (or either height field) takes its message away until the next check.
  function clearError(input) {
    const box = input.closest('.target-height') ?? input.closest('.field');
    box?.querySelectorAll('.field-error').forEach(note => { note.hidden = true; });
    box?.querySelectorAll('[aria-invalid]').forEach(node => { node.removeAttribute('aria-invalid'); node.removeAttribute('aria-describedby'); });
  }

  // A labelled choice: buttons with aria-pressed, redrawn in place (so a tap never scrolls the sheet).
  // options() gives [{ value, name, text?, unavailable? }]. An unavailable one stays focusable and says why elsewhere.
  function choice({ label, key, options, get, set, error, list = false, after = () => {} }) {
    const errorNode = h('span', { class: 'field-error', id: `choice-${key}-error`, hidden: !error, text: error || '' });
    const group = h('div', { class: list ? 'choice-list' : 'choice-row', role: 'group', 'aria-labelledby': `choice-${key}-label`, 'data-choice': key,
      'aria-describedby': error ? errorNode.id : null, 'aria-invalid': error ? 'true' : null });
    const draw = () => {
      const all = options();
      group.style.setProperty('--count', String(all.length));
      put(group, all.map(option => h('button', { class: 'button', type: 'button', 'aria-pressed': String(option.value === get()), 'data-value': String(option.value),
        'aria-disabled': option.unavailable ? 'true' : null,
        onclick: () => {
          if (option.unavailable) return;
          set(option.value);
          dirty = true;
          errorNode.hidden = true;
          group.removeAttribute('aria-invalid');
          draw();
          after();
        } }, h('span', { class: 'choice-name', text: option.name }), option.text ? h('small', { text: option.text }) : null)));
    };
    draw();
    return { node: h('div', { class: 'target-q' }, h('p', { class: 'target-q-label', id: `choice-${key}-label`, text: label }), group, errorNode), draw };
  }

  // draft.step: the screen shown, kept in the draft, so Back from the result returns to it. from: the way it slides in
  // ('16px' going on, '-16px' going back), null when it only redraws.
  // A first setup goes one question a screen. With draft.listed it opens on the list of answers ('list'): a row opens its
  // screen, where Back drops what was changed there and Keep answer keeps it, and both return to the list.
  function showTargetSetup(draft = setupDraft(), errors = {}, from = null) {
    const steps = window.targetSteps;
    // An older nutrition.html with this script (the moment an update lands): the page is read again to get its match, once
    // a visit (Home's mark for the same thing, home.js), then it says so.
    if (!steps) {
      const mark = 'workout-optimizer:home-markup-reload';
      let again = false;
      try { again = sessionStorage.getItem(mark) === '1'; if (!again) sessionStorage.setItem(mark, '1'); } catch { again = true; }
      if (again) { toast(updated); return; }
      if (cameWith) history.replaceState(null, '', `nutrition.html${cameWith}`);
      location.reload();
      return;
    }
    // A goal these answers rule out (losing, at a low body fat) is asked after all.
    if (draft.goalGiven && D.readSetup(draft, { unit: draft.unit, year: thisYear() }).errors.goal) draft.goalGiven = false;
    const onList = draft.step === 'list';
    const step = draft.step = onList ? 'list' : steps.move(draft, draft.step, 0);
    const unit = draft.unit;
    const bind = (node, key) => { node.addEventListener('input', () => { draft[key] = node.value; draft.touched = true; clearError(node); update(); }); return node; };
    const typed = (key, mode, attrs = {}) => bind(numberInput(draft[key], mode, { 'data-t': key, enterkeyhint: 'next', ...attrs }), key);
    const ask = options => choice({ error: errors[options.key], ...options, set: value => { options.set(value); draft.touched = true; } });
    const note = (text, attrs = {}) => h('p', { class: 'note', ...attrs, text });
    const read = () => D.readSetup(draft, { unit, year: thisYear() });
    const nav = h('div', { class: 'setup-nav' });
    const count = h('span', { 'data-setup-count': true, role: 'status' });
    // As you type or pick: the notes that depend on the answers so far. A screen adds its own.
    let onChange = () => {};
    const handLink = () => h('button', { class: 'button button-link', type: 'button', text: 'Type your own targets instead', 'data-hand-entry': true, onclick: () => toHand() });
    // The list: each answer's name and value. One with something to fix says so; Work it out opens it.
    const answers = {
      sex: () => ['Sex', sexNames[draft.sex]],
      birthYear: () => ['Birth year', draft.birthYear],
      height: () => ['Height', unit === 'kg' ? `${draft.cm} cm` : `${draft.ft} ft ${draft.inch || 0} in`],
      weight: () => ['Weight', `${draft.weight} ${unit}`],
      bodyFat: () => ['Body fat', draft.bodyFat ? `${draft.bodyFat} %` : 'Not given'],
      activity: () => ['Activity', D.activities.find(level => level.key === draft.activity)?.name],
      goal: () => ['Goal', goalNames[draft.goal]],
      pace: () => ['Pace', `${fmtPercent(draft.pace)} % a week`],
    };
    const screens = {
      list: () => {
        const wrong = read().errors;
        return [h('div', { class: 'setup-answers', role: 'group', 'aria-label': 'Your answers' }, steps.list(draft).map(key => {
          const [name, value] = answers[key]();
          return h('button', { class: 'button setup-answer', type: 'button', 'data-answer': key, onclick: () => openAnswer(key) },
            h('span', { text: name }), ' ', h('span', { class: 'setup-answer-value', text: wrong[key] ? 'Needs an answer' : value }));
        })), handLink()];
      },
      sex: () => [draft.listed ? null : note('A few questions, and the app works out a daily calorie target and a protein, carbs and fat split. You can change any number after.'),
        ask({ label: 'Sex used by the formula', key: 'sex', get: () => draft.sex, set: value => { draft.sex = value; }, options: () => D.sexes.map(value => ({ value, name: sexNames[value] })) }).node,
        draft.listed ? null : handLink()],
      birthYear: () => {
        const underAgeNote = note(underAgeText, { 'data-under-14': true, hidden: true });
        onChange = now => { underAgeNote.hidden = !now.underAge; };
        return [field('Birth year', typed('birthYear', 'numeric', { maxlength: 4 }), errors.birthYear), underAgeNote];
      },
      height: () => [unit === 'kg' ? field('Height in cm', typed('cm', 'decimal'), errors.height)
        : h('div', { class: 'target-height' }, h('div', { class: 'grid-2' }, field('Height ft', typed('ft', 'numeric'), errors.height), field('in', typed('inch', 'decimal'))))],
      weight: () => [field(`Current weight in ${unit}`, typed('weight', 'decimal'), errors.weight),
        draft.weightFrom ? note(`From your weigh-in on ${D.dayDate(draft.weightFrom, state.today)}. Change it if it is not right now.`) : null],
      // Body fat (D53): optional. With it, resting energy and protein come from your lean mass.
      bodyFat: () => [field('Body fat % (optional)', typed('bodyFat', 'decimal'), errors.bodyFat),
        note(draft.bodyFatFrom ? `From your body fat reading on ${D.dayDate(draft.bodyFatFrom, state.today)}. Leave blank if you don't know it.` : 'Leave blank if you don\'t know it.', { 'data-fat-from': draft.bodyFatFrom ? true : null })],
      activity: () => [ask({ label: 'How active are you?', key: 'activity', list: true, get: () => draft.activity, set: value => { draft.activity = value; },
        options: () => D.activities.map(level => ({ value: level.key, name: level.name, text: level.text })) }).node,
        note('Your workouts are already counted in this, so calories burned in training are not added back.')],
      // Lose is struck through under the body-fat line (D54). The pick is kept, and Next refuses it there (M3, second review).
      goal: () => [ask({ label: 'Your goal', key: 'goal', error: errors.goal && read().lowFat ? lowFatText : errors.goal, get: () => (draft.goal === 'lose' && read().lowFat ? null : draft.goal),
        set: value => { draft.goal = value; draft.pace = value === 'hold' ? null : T.startPace[value]; }, after: () => update(),
        options: () => D.goals.map(value => ({ value, name: goalNames[value], unavailable: value === 'lose' && read().lowFat })) }).node,
        read().lowFat ? note(lowFatText, { 'data-low-fat': true }) : null],
      pace: () => {
        const paceText = note('', { 'data-pace-text': true });
        onChange = now => { paceText.textContent = draft.pace && now.values.weightKg ? `${fmtPercent(draft.pace)} % = ${D.paceText(draft.pace, now.values.weightKg, unit)}.` : 'The pace in your unit shows once your weight is in.'; };
        return [ask({ label: `How fast to ${draft.goal}, as a share of your weight a week`, key: 'pace', get: () => draft.pace, set: value => { draft.pace = value; }, after: () => update(),
          options: () => T.paces[draft.goal].map(value => ({ value, name: `${fmtPercent(value)} %` })) }).node, paceText];
      },
    };
    const go = (key, way, wrong = {}) => { draft.step = key; showTargetSetup(draft, wrong, way); };
    const openAnswer = (key, wrong) => { draft.opened = key; draft.before = { ...draft, before: null }; go(key, '16px', wrong); };
    function toHand(underAge = false) {
      dirty = Boolean(draft.touched);
      showTargetHand({ underAge, sex: draft.sex, back: () => showTargetSetup(draft) });
    }
    const work = async () => {
      const now = read();
      if (now.underAge) { toHand(true); return; }
      const wrong = steps.firstWrong(draft, now.errors);
      if (wrong && onList) { openAnswer(wrong, steps.errorsOn(now.errors, wrong)); return; }
      if (wrong) { go(wrong, wrong === step ? null : steps.at(draft, wrong) < steps.at(draft, step) ? '-16px' : '16px', steps.errorsOn(now.errors, wrong)); return; }
      showTargetResult({ inputs: now.values, calc: D.calculateTargets(now.values), draft });
    };
    // Only this screen's answer holds you here; under 14 (D50) nothing more is asked, as no target is worked out.
    const next = async () => {
      const now = read();
      if (step === 'birthYear' && now.underAge) { toHand(true); return; }
      const wrong = steps.errorsOn(now.errors, step);
      if (wrong[step]) go(step, null, wrong); else if (draft.listed) go('list', '-16px'); else go(steps.move(draft, step, 1), '16px');
    };
    const back = async () => {
      if (draft.listed) { Object.assign(draft, draft.before); go('list', '-16px'); } else go(steps.move(draft, step, -1), '-16px');
    };
    let lastDrawn = null;
    function update() {
      const last = onList || (!draft.listed && steps.isLast(draft, step));
      const place = draft.listed ? '' : `Question ${steps.at(draft, step) + 1} of ${steps.list(draft).length}`;
      if (count.textContent !== place) count.textContent = place;
      // Only Maintain changes the button (there is no pace screen after it); else it stays, so a tap on it is never lost.
      if (last !== lastDrawn) put(nav, !onList && (draft.listed || steps.at(draft, step)) ? action('Back', 'data-setup-back', back, 'big') : null,
        last ? action('Work it out', 'data-work-out', work) : draft.listed ? action('Keep answer', 'data-setup-keep', next) : action('Next', 'data-setup-next', next));
      lastDrawn = last;
      onChange(read());
    }
    const box = h('div', { class: 'setup-step', 'data-setup-step': step }, screens[step]());
    // Enter (a keyboard's Next key) goes to the next field of the screen, the inches after the feet, and on from the last.
    box.addEventListener('keydown', event => {
      if (event.key !== 'Enter' || !event.target.matches('input')) return;
      event.preventDefault();
      const fields = [...box.querySelectorAll('input')];
      const after = fields[fields.indexOf(event.target) + 1];
      if (after) after.focus(); else nav.lastElementChild.click();
    });
    const head = top(state.todayTarget ? 'Change your targets' : 'Set your targets', null, 'From today', { ask: 'Leave without saving? Your answers will be lost.' });
    if (!draft.listed) head.querySelector('p').append(' · ', count);
    show(head, box, actions(nav));
    update();
    // Back from the result or another screen: what was typed is still not saved.
    dirty = Boolean(draft.touched);
    if (from !== null) {
      box.style.setProperty('--swap-from', from);
      box.classList.add('swap-in');
    }
    // A new screen, or one with something to fix: focus goes to its field, or to the pick of its choice (else the first).
    // Back on the list: the row that was opened, or the first when it is gone (no pace on Maintain).
    if (onList && from !== null) (box.querySelector(`[data-answer="${draft.opened}"]`) ?? box.querySelector('[data-answer]')).focus();
    else if (from !== null || Object.keys(errors).length) (box.querySelector('input') ?? box.querySelector('[data-choice] [aria-pressed="true"]') ?? box.querySelector('[data-choice] button'))?.focus({ preventScroll: true });
  }

  // The four numbers as editable fields. With calc (the worked-out result), editing calories rescales carbs and
  // editing a macro changes calories to match (Targets note), applied when you leave a field; typed by hand (no calc)
  // they are free, and must not add up to more than the calories when saved.
  // M1 (reviews 2026-12-03): the caution under the floor, the carbs-below-0 line and the hold message sit in the sticky
  // Save row above the button, which stays in sight above the keyboard, as live regions. Save holds for one tap when the
  // linked rule changed a number during the tap, or did so (or the caution appeared) less than about half a second
  // before it, so nothing is saved unseen. No pointer event is needed: a screen reader's click holds too.
  // edit: the linked rule for the diet style (nutritionData.editStyled), editTargets when not given.
  // seed: the lowered line the start numbers already carry ({ lowered, fatRest }), else calc's.
  function targetFields({ start, calc, reasons, sex, onChange, edit = null, seed = null }) {
    let current = { ...start };
    const inputs = {};
    const notes = {};
    const names = { kcal: 'Calories', protein: 'Protein g', carbs: 'Carbs g', fat: 'Fat g' };
    // Live regions stay in the page and are empty when there is nothing to say (CSS hides them then), so a new
    // message is announced once.
    const status = data => h('p', { class: 'note is-warning target-status', [data]: true, role: 'status' });
    const lowered = status('data-lowered');
    const floorNote = status('data-below-floor');
    const holdNote = h('p', { class: 'hold-note target-status', 'data-hold': true, role: 'status' });
    const editedNote = h('p', { class: 'note', 'data-edited': true, hidden: true, text: 'Edited by you. The reasons for protein, carbs and fat are for the worked-out numbers.' });
    const sumNote = h('p', { class: 'note', 'data-sum': true, hidden: Boolean(calc) });
    const say = (node, text) => { if (node.textContent !== text) node.textContent = text; };
    const typed = () => Object.fromEntries(Object.entries(inputs).map(([key, input]) => [key, input.value]));
    const floorOf = () => D.floorFor(sex);
    // M3 (first review): a number the app worked out is an estimate under the floor, not "below what the app would set".
    const floorText = kcal => (!(kcal > 0) || !D.belowFloor(kcal, sex) ? ''
      : calc && kcal === calc.kcal ? `This estimate is under ${fmtInt(floorOf())} kcal a day. Please check it with a professional before following it.`
        : 'This is below what the app would set. Please check it with a professional.');
    // When the linked rule last changed another number, or the caution last appeared (ms), for the hold.
    let changedAt = 0;
    let recentChanged = [];
    const fill = (values, low = [], rest = []) => {
      for (const key of ['kcal', 'protein', 'carbs', 'fat']) if (values[key] !== null && values[key] !== undefined) inputs[key].value = String(values[key]);
      // The carbs-below-0 rule, or (Lower carb and Keto) fat held at its lowest while calories went down.
      say(lowered, D.loweredText(low, values) ?? D.fatRestText(rest, values) ?? '');
    };
    const refresh = () => {
      const read = D.readTargetNumbers(typed());
      const caution = floorText(read.values.kcal);
      if (caution && !floorNote.textContent) changedAt = Date.now();
      say(floorNote, caution);
      editedNote.hidden = !calc || ['kcal', 'protein', 'carbs', 'fat'].every(key => read.values[key] === calc[key]);
      if (!calc) {
        const fromMacros = D.kcalFromMacros(read.values.protein, read.values.carbs, read.values.fat);
        sumNote.textContent = fromMacros ? `Protein, carbs and fat come to ${fmtInt(fromMacros)} kcal.` : 'Leave a macro blank for no target on it.';
      }
      onChange?.(read, notes);
    };
    // A field you left: the linked rule, once (never while typing, so a half-typed number never moves the others).
    const apply = key => {
      if (!calc) { refresh(); return; }
      const read = D.readTargetNumbers(typed());
      const value = read.values[key];
      if (read.errors[key] && key !== 'kcal') { refresh(); return; }
      if (value === null || value === undefined || (key === 'kcal' && !(value > 0))) { refresh(); return; }
      if (value === current[key]) { refresh(); return; }
      const next = edit ? edit({ ...current, [key]: value }, key) : D.editTargets({ ...current, [key]: value }, key, calc.fatFloor);
      const others = ['kcal', 'protein', 'carbs', 'fat'].filter(other => other !== key && next[other] !== current[other]);
      current = { kcal: next.kcal, protein: next.protein, carbs: next.carbs, fat: next.fat };
      if (others.length) { changedAt = Date.now(); recentChanged = others; }
      fill(current, next.lowered, next.fatRest);
      refresh();
    };
    const rows = ['kcal', 'protein', 'carbs', 'fat'].map(key => {
      const input = numberInput(start[key] ?? '', 'numeric', { 'data-target': key, placeholder: key === 'kcal' ? '2000' : calc ? '0' : 'none' });
      inputs[key] = input;
      input.addEventListener('change', () => apply(key));
      input.addEventListener('input', () => { clearError(input); say(holdNote, ''); refresh(); });
      input.addEventListener('keydown', event => { if (event.key === 'Enter') { event.preventDefault(); input.blur(); } });
      notes[key] = reasons ? h('p', { class: 'note target-why', 'data-why': key, text: reasons[key] }) : null;
      return h('div', { class: `target-row${key === 'kcal' ? ' target-row-kcal' : ''}`, 'data-target-row': key }, field(names[key], input), notes[key]);
    });
    // Before a save: a field still focused (its change not fired yet, as on an iPhone) is applied first.
    const settle = () => { for (const key of Object.keys(inputs)) if (D.readTargetNumbers(typed()).values[key] !== current[key]) apply(key); };
    const heldText = (changed, values) => {
      const under = D.belowFloor(values.kcal, sex) ? ` ${fmtInt(values.kcal)} kcal is under the ${fmtInt(floorOf())} the app would set.` : '';
      if (changed.includes('kcal')) return `Calories are now ${fmtInt(values.kcal)} to match.${under} Check them, then tap Save again.`;
      const words = { protein: 'protein', carbs: 'carbs', fat: 'fat' };
      const parts = changed.filter(key => key !== 'kcal').map(key => `${words[key]} ${fmtInt(values[key])} g`);
      if (parts.length) return `Now ${parts.join(', ')}, to match the calories.${under} Check them, then tap Save again.`;
      return `Check the calories, then tap Save again.${under}`;
    };
    const holdWindow = 600;
    const read = () => {
      const before = typed();
      const recent = Date.now() - changedAt < holdWindow;
      settle();
      const result = D.readTargetNumbers(typed());
      const now = typed();
      const changed = ['kcal', 'protein', 'carbs', 'fat'].filter(key => now[key] !== before[key]);
      if (result.ok && (changed.length || recent)) {
        // What changed in this tap, or in the last moment before it (a blur's change event comes just before a click).
        const shown = changed.length ? changed : recentChanged;
        changedAt = 0;
        recentChanged = [];
        say(holdNote, heldText(shown, result.values));
        return { ...result, ok: false, held: true };
      }
      say(holdNote, '');
      return result;
    };
    const setErrors = errors => {
      for (const [key, input] of Object.entries(inputs)) {
        const label = input.closest('.field');
        const error = label.querySelector('.field-error');
        error.textContent = errors[key] ?? '';
        error.hidden = !errors[key];
        if (errors[key]) { input.setAttribute('aria-invalid', 'true'); input.setAttribute('aria-describedby', error.id); } else { input.removeAttribute('aria-invalid'); input.removeAttribute('aria-describedby'); }
      }
      body.querySelector('[data-target][aria-invalid="true"]')?.focus();
    };
    if (seed) { if (seed.lowered?.length || seed.fatRest?.length) fill(current, seed.lowered ?? [], seed.fatRest ?? []); } else if (calc?.lowered?.length) fill(current, calc.lowered);
    refresh();
    changedAt = 0;
    // peek: the numbers as typed, with no hold and no linked rule (the Diet style row works the split out from them).
    const peek = () => D.readTargetNumbers(typed()).values;
    return { nodes: [rows, editedNote, sumNote], rows, editedNote, statusNodes: [floorNote, lowered, holdNote], notes, read, setErrors, peek };
  }
  async function saveTargetRecord(record, profile = null) {
    try {
      await S.saveTargets(record, profile);
    } catch (error) {
      console.warn(error);
      saveFailed();
      return;
    }
    dirty = false;
    // From the first run the sheet stays until the next page is there, so Nutrition does not show for a moment.
    if (goOn) { goOn(); return; }
    await closeSheet({ final: true });
    await load();
    // The button that opened the sheet may be gone (Set your targets): focus goes to About your targets.
    $('[data-about-targets]')?.focus();
    toast('Targets saved. They count from today.');
  }

  // The Save row: the caution, the lowered line and the hold message above the button, all kept in sight in the
  // sticky action row above the keyboard (M1).
  function saveRow(fields, save, extra = []) {
    return actions(fields.statusNodes, extra, action('Save targets', 'data-save-targets', save));
  }

  // ---------- diet styles (Diet Styles note) ----------
  // The style the next setup starts on: today's targets record's own (D48, DS16), else Balanced.
  function startStyle() {
    const record = state.todayTarget;
    const id = D.styleOf(record);
    if (id === 'custom' && D.checkSplit(record?.split).ok) return { style: 'custom', split: { ...record.split } };
    return { style: id && id !== 'custom' && D.styleById(id) ? id : 'balanced', split: null };
  }
  const gramsText = values => `${fmtInt(values.protein)} P · ${fmtInt(values.carbs)} C · ${fmtInt(values.fat)} F`;
  const gramsLabel = values => `${fmtInt(values.protein)} grams protein, ${fmtInt(values.carbs)} grams carbs, ${fmtInt(values.fat)} grams fat`;

  // The sheet that lists the styles with their grams for your calories (DS1, DS14). inputs: your answers, or null for
  // targets you typed (only Custom then). kcal: the calories the split is for. current: { style, split, values }.
  // onPick(style, split) is called with the choice; back returns to where the sheet came from.
  // guard: whether the "Not saved yet" guard is on for this list (on when it came from an unsaved result, M3); kept
  // when Custom's Back returns here.
  function showStylePicker({ inputs, kcal, current, back, onPick, guard = dirty }) {
    dirty = guard;
    const base = D.styleBase(inputs, kcal);
    const typed = base.typed;
    const list = h('div', { class: 'choice-list style-list', role: 'group', 'aria-labelledby': 'style-list-label' });
    const rows = D.dietStyles.filter(style => !typed || style.id === 'custom').map(style => {
      const split = style.id === 'custom' ? (current.style === 'custom' ? current.split : null) : null;
      const styled = style.id === 'custom' ? (split ? D.splitMacros(kcal, base, 'custom', split) : null) : D.splitMacros(kcal, base, style.id);
      const same = styled?.applied.includes('sameAsBalanced');
      const grams = !styled ? null : same ? D.sameText : gramsText(styled);
      const pressed = style.id === current.style;
      return h('button', { class: 'button style-pick', type: 'button', 'aria-pressed': String(pressed), 'data-style': style.id,
        'aria-label': `${style.name}. ${style.line}${styled ? ` ${same ? D.sameText : gramsLabel(styled) + '.'}` : ''}`,
        onclick: () => {
          if (style.id === 'custom') { showCustomSplit({ inputs, kcal, current, back: () => showStylePicker({ inputs, kcal, current, back, onPick, guard }), onPick }); return; }
          onPick(style.id, null);
        } },
      h('span', { class: 'choice-name', text: style.name }),
      h('small', { text: style.line }),
      grams ? h('small', { class: `style-grams${same ? ' is-same' : ''}`, 'data-style-grams': true, text: grams }) : null);
    });
    put(list, rows);
    show(top('Diet style', back, `For ${fmtInt(kcal)} kcal a day`),
      h('p', { class: 'note', id: 'style-list-label', text: 'A style changes how your calories are split into protein, carbs and fat. Your calories stay the same.' }),
      typed ? h('p', { class: 'note', 'data-style-typed': true, text: 'Other styles need your body details. Use Change targets.' }) : null,
      list,
      h('p', { class: 'note', 'data-style-foot': true, text: D.mediterraneanText }));
  }

  // Custom: three whole percents that add up to 100, with the grams under each as you type (DS10). Opens on the current
  // split (Q4).
  function showCustomSplit({ inputs, kcal, current, back, onPick }) {
    const base = D.styleBase(inputs, kcal);
    const start = current.style === 'custom' && current.split ? current.split : D.splitOf({ kcal, protein: current.values?.protein, fat: current.values?.fat });
    const names = { carbs: 'Carbs %', protein: 'Protein %', fat: 'Fat %' };
    const inputsBy = {};
    const grams = {};
    const total = h('p', { class: 'note', 'data-split-total': true });
    const status = h('p', { class: 'note is-warning target-status', 'data-split-status': true, role: 'status' });
    const typedNow = () => Object.fromEntries(Object.entries(inputsBy).map(([key, input]) => [key, input.value]));
    const update = () => {
      const read = D.readSplit(typedNow());
      const styled = read.ok ? D.splitMacros(kcal, base, 'custom', read.split) : null;
      for (const key of ['carbs', 'protein', 'fat']) {
        const pct = read.values[key];
        // Before the three add up, each field shows its own share; once they do, the split as it will be.
        const g = styled ? styled[key] : pct === null ? null : Math.floor((pct * kcal) / (key === 'fat' ? 900 : 400));
        const text = g === null ? '' : `${fmtInt(g)} g${styled && key === 'fat' && styled.applied.includes('fatFloor') ? ', the lowest for your size' : ''}`;
        if (grams[key].textContent !== text) grams[key].textContent = text;
      }
      const sum = ['carbs', 'protein', 'fat'].reduce((n, key) => n + (read.values[key] ?? 0), 0);
      const text = `Total ${sum} %`;
      if (total.textContent !== text) total.textContent = text;
    };
    const rows = ['carbs', 'protein', 'fat'].map(key => {
      const input = numberInput(String(start[key]), 'numeric', { 'data-split': key, maxlength: 3 });
      inputsBy[key] = input;
      grams[key] = h('span', { class: 'note split-grams', 'data-split-grams': key });
      input.addEventListener('input', () => { if (status.textContent) status.textContent = ''; update(); });
      input.addEventListener('keydown', event => { if (event.key === 'Enter') { event.preventDefault(); input.blur(); } });
      return h('div', { class: 'target-row' }, field(names[key], input), grams[key]);
    });
    const use = async () => {
      const read = D.readSplit(typedNow());
      if (!read.ok) { status.textContent = read.message; return; }
      // dirty is left as it is: a result reached this way is still not saved (build review M3).
      onPick('custom', read.split);
    };
    show(top('Custom split', back, `For ${fmtInt(kcal)} kcal a day`),
      h('p', { class: 'note', text: 'Type whole percents that add up to 100. Fat never goes under the lowest amount for your size, and carbs are what is left.' }),
      h('div', { class: 'split-fields' }, rows), total,
      actions(status, action('Use this split', 'data-use-split', use)));
    update();
  }

  // The result: the note first (the Targets note puts it above the result), then each number with its reason.
  // The pace line and the calories line follow the calories in the field (M2, review 2026-12-03).
  // style and split: the diet style (DS14: a row above the macro numbers); kcal: the calories the split was worked out
  // for when you changed style after editing the calories.
  function showTargetResult({ inputs, calc, draft, style = null, split = null, kcal = null, picked = false }) {
    const unit = draft.unit;
    if (!style) ({ style, split } = startStyle());
    // The worked-out numbers on this style (the reference for "edited by you" and the reasons), and the split for the
    // calories shown, which the fields start on and the style's line, caution and lowered line describe (build review M2).
    let ref = D.styledCalc(calc, inputs, style, split);
    if (!ref) { style = 'balanced'; split = null; ref = D.styledCalc(calc, inputs, 'balanced'); }
    const start = kcal && kcal !== calc.kcal ? D.styledCalc(calc, inputs, style, split, kcal) : ref;
    const limited = D.limitStyles.includes(style);
    const reasons = D.targetReasons(inputs, ref, unit);
    const lines = D.styleLines({ styleId: style, split, styled: { ...start }, base: start.base, unit });
    const paceLine = h('p', { class: 'target-pace', 'data-pace': true, text: reasons.pace });
    const lowCarbs = h('p', { class: 'note is-warning', 'data-low-carbs': true, hidden: !reasons.lowCarbs, text: reasons.lowCarbs ?? '' });
    const overNote = h('p', { class: 'note is-warning target-status', 'data-over-limit': true, role: 'status' });
    const styleSub = h('small', { 'data-style-edited': true, text: 'Change' });
    const name = D.styleName(style);
    const view = [];
    // The style button is described by the row's label, the style's line and its caution, so a screen reader hears them
    // when focus lands on it after a pick (build review M1).
    const describedBy = (withLine = true) => ['style-row-label', withLine && lines.did ? 'style-row-did' : null, lines.caution ? 'style-row-caution' : null].filter(Boolean).join(' ');
    const styleButton = h('button', { class: 'button style-row', type: 'button', 'data-open-styles': true, 'aria-describedby': describedBy(),
      onclick: () => {
        // The split is worked out again from the calories shown (Diet Styles note, Changing style). The result is still
        // not saved, so the "Not saved yet" guard stays on in the list (build review M3).
        const now = fields.peek();
        const shownKcal = now.kcal > 0 ? now.kcal : calc.kcal;
        showStylePicker({ inputs, kcal: shownKcal, current: { style, split, values: now },
          back: () => { show(...view); dirty = true; placeStyleRow(); },
          onPick: (next, nextSplit) => showTargetResult({ inputs, calc, draft, style: next, split: nextSplit, kcal: shownKcal, picked: true }) });
      } },
    h('span', { class: 'choice-name', 'data-style-name': true, text: name }), styleSub);
    const styleRow = h('div', { class: 'target-q', 'data-style-row': true },
      h('p', { class: 'target-q-label', id: 'style-row-label', text: 'Diet style' }), styleButton);
    const didLine = lines.did ? h('p', { class: 'note', id: 'style-row-did', 'data-style-did': true, text: lines.did }) : null;
    const cautionLine = lines.caution ? h('p', { class: 'note is-warning', id: 'style-row-caution', 'data-style-caution': true, text: lines.caution }) : null;
    const startValues = { kcal: start.kcal, protein: start.protein, carbs: start.carbs, fat: start.fat };
    const fields = targetFields({ start: startValues, calc: ref, reasons, sex: inputs.sex,
      // The lowered line as the shown split has it: the carbs-below-0 rule, or fat held at its floor (M2).
      seed: { lowered: start.lowered ?? [], fatRest: limited ? (start.applied ?? []).filter(code => /Lowered$/.test(code)) : [] },
      edit: (values, key) => D.editStyled(values, key, ref.fatFloor, style),
      onChange: (read, notes) => {
        // The note's words come from nutritionData (written once); the fat floor is the cause only while fat is on it.
        // Not shown for Lower carb and Keto: low carbs is what they are.
        const text = limited ? null : D.lowCarbsText(read.values.carbs, ref.fatFloorApplied && read.values.fat === ref.fat);
        lowCarbs.hidden = !text;
        if (text && lowCarbs.textContent !== text) lowCarbs.textContent = text;
        const kcalNow = read.values.kcal > 0 ? read.values.kcal : calc.kcal;
        const paceLines = D.resultLines(inputs, calc, kcalNow, unit);
        if (paceLine.textContent !== paceLines.pace) paceLine.textContent = paceLines.pace;
        if (notes.kcal && notes.kcal.textContent !== paceLines.kcal) notes.kcal.textContent = paceLines.kcal;
        // The style name stays, with "edited by you"; carbs over the style's own limit say so and block nothing (DS13).
        const edited = ['kcal', 'protein', 'carbs', 'fat'].some(key => read.values[key] !== ref[key]);
        const sub = edited ? 'Edited by you. Change' : 'Change';
        if (styleSub.textContent !== sub) styleSub.textContent = sub;
        // The style's line names numbers: it goes once you change any of them by hand (M2), as About does.
        if (didLine) {
          const moved = ['kcal', 'protein', 'carbs', 'fat'].some(key => read.values[key] !== startValues[key]);
          didLine.hidden = moved;
          styleButton.setAttribute('aria-describedby', describedBy(!moved));
        }
        const over = D.overLimitText(style, kcalNow, read.values.carbs) ?? '';
        if (overNote.textContent !== over) overNote.textContent = over;
      } });
    const save = async () => {
      const read = fields.read();
      if (read.held) return;
      if (!read.ok) { fields.setErrors(read.errors); return; }
      // What the rules did, for the split shown (M2, optional 7).
      const record = D.styleRecord(D.targetRecord({ from: state.today, now: nowIso(), values: read.values, calc: ref, inputs }), style, split, start.applied);
      await saveTargetRecord(record, { sex: inputs.sex, birthYear: inputs.birthYear, heightCm: D.round1(inputs.heightCm), activity: inputs.activity, bodyFat: inputs.bodyFat ?? null });
    };
    const [kcalRow, ...macroRows] = fields.rows;
    view.push(top('Your targets', () => showTargetSetup(draft), 'From today'), advice(),
      // Under 18 (D52, the owner's direction): one sentence above the numbers, nothing else.
      reasons.underEighteen ? h('p', { class: 'target-message', 'data-under-18': true, text: reasons.underEighteen }) : null,
      // Optional 2 (second review): your body fat echoed back, so a mistyped one shows.
      reasons.bodyFat ? h('p', { class: 'note', 'data-body-fat-line': true, text: reasons.bodyFat }) : null,
      paceLine,
      kcalRow, styleRow, didLine, cautionLine, macroRows, fields.editedNote, lowCarbs,
      h('p', { class: 'note', text: `Every number can be changed. Changing calories changes ${limited ? 'fat (carbs never go up)' : 'carbs'}; changing protein, carbs or fat changes calories to match.` }),
      saveRow(fields, save, [overNote]));
    show(...view);
    // After a pick: the Diet style row at the top of the sheet's visible area, so the style's line and caution are in
    // sight above Save, and focus on the style button (M1). The result is not saved yet (M3).
    if (picked) { dirty = true; placeStyleRow(); }
  }
  // Scrolls the sheet so the Diet style row is at the top of what shows; if the caution would still reach under the
  // sticky Save row (a short screen, the keyboard), it scrolls on until the caution's last line is above it.
  function placeStyleRow() {
    const row = body.querySelector('[data-style-row]');
    if (!row) return;
    const gap = 8;
    sheet.scrollTop += row.getBoundingClientRect().top - sheet.getBoundingClientRect().top - gap;
    const last = body.querySelector('[data-style-caution]') ?? body.querySelector('[data-style-did]:not([hidden])');
    const bar = body.querySelector('.sheet-actions');
    if (last && bar) {
      const under = last.getBoundingClientRect().bottom - bar.getBoundingClientRect().top + gap;
      if (under > 0) sheet.scrollTop += under;
    }
    body.querySelector('[data-open-styles]')?.focus({ preventScroll: true });
  }

  // A new targets record from today on another style, from today's record (About your targets): the same calories and
  // answers, the split worked out again (DS14). The start day is fixed at Save (optional 6), so a screen left open
  // over midnight saves from the new day.
  function showStyleCompare(target, style, split) {
    const unit = unitNow();
    const next = D.restyle(target, style, split, { from: state.today, now: nowIso() });
    const about = D.styleAbout(next, unit);
    const oldName = D.styleName(D.styleOf(target));
    // Under 18: the one sentence, once, above the numbers, as on the result (optional 10).
    const underEighteen = D.aboutLines(target, unit, thisYear())?.underEighteen ?? null;
    const cell = (record, key) => (record[key] === null || record[key] === undefined ? '–' : key === 'kcal' ? fmtInt(record.kcal) : `${fmtGrams(record[key])} g`);
    const names = { kcal: 'Calories', protein: 'Protein', carbs: 'Carbs', fat: 'Fat' };
    const table = h('table', { class: 'style-compare', 'data-style-compare': true },
      h('thead', {}, h('tr', {}, h('th', { scope: 'col', text: '' }), h('th', { scope: 'col', text: oldName ? `Now: ${oldName}` : 'Now' }), h('th', { scope: 'col', text: `New: ${D.styleName(style)}` }))),
      h('tbody', {}, ['kcal', 'protein', 'carbs', 'fat'].map(key => h('tr', {}, h('th', { scope: 'row', text: names[key] }), h('td', { text: cell(target, key) }), h('td', { text: cell(next, key) })))));
    const save = async () => {
      const record = D.restyle(target, style, split, { from: state.today, now: nowIso() });
      try {
        await S.saveTargets(record);
      } catch (error) {
        console.warn(error);
        saveFailed();
        return;
      }
      dirty = false;
      await closeSheet({ final: true });
      await load();
      $('[data-about-targets]')?.focus();
      toast('Diet style saved. It counts from today.');
    };
    show(top('Change diet style', () => openStylesFromAbout(), 'From today'),
      underEighteen ? h('p', { class: 'target-message', 'data-under-18': true, text: underEighteen }) : null,
      table,
      about?.did ? h('p', { class: 'note', 'data-style-did': true, text: about.did }) : null,
      about?.caution ? h('p', { class: 'note is-warning', 'data-style-caution': true, text: about.caution }) : null,
      h('p', { class: 'note', text: 'Your calories stay the same. Earlier days keep the targets they had.' }),
      actions(action('Save from today', 'data-save-style', save)));
  }
  function openStylesFromAbout() {
    const target = state.todayTarget;
    const id = D.styleOf(target);
    showStylePicker({ inputs: target.inputs ?? null, kcal: target.kcal, current: { style: id, split: target.split ?? null, values: target },
      back: () => showTargetsAbout(), onPick: (style, split) => showStyleCompare(target, style, split) });
  }

  // Typed by hand: under 14 by the strict count (D50), or by choice. A blank macro is no target on that line.
  function showTargetHand({ underAge = false, sex = null, back = null } = {}) {
    // Starts from today's targets when there are some, else blank.
    const fields = targetFields({ start: state.todayTarget ?? { kcal: null, protein: null, carbs: null, fat: null }, calc: null, reasons: null, sex: sex ?? state.profile?.sex });
    const save = async () => {
      const read = fields.read();
      if (read.held) return;
      if (!read.ok) { fields.setErrors(read.errors); return; }
      await saveTargetRecord(D.targetRecord({ from: state.today, now: nowIso(), values: read.values }));
    };
    show(top('Type your targets', back, 'From today'),
      underAge ? h('p', { class: 'target-message', 'data-type-own': true, text: underAgeText }) : null,
      advice(), fields.nodes,
      saveRow(fields, save));
  }

  // About your targets: the note, today's targets and where they came from (as stored, M2 and optional 9), and the
  // ways to change or stop them.
  function showTargetsAbout() {
    const target = state.todayTarget;
    const unit = unitNow();
    let detail;
    if (target) {
      const line = ['kcal', 'protein', 'carbs', 'fat'].map(key => (target[key] === null || target[key] === undefined ? null
        : key === 'kcal' ? `${fmtInt(target.kcal)} kcal` : `${fmtGrams(target[key])} g ${key}`)).filter(Boolean).join(' · ');
      const lines = D.aboutLines(target, unit, thisYear());
      // The diet style, what it did and its caution, as on the result (Diet Styles note).
      const style = D.styleAbout(target, unit);
      const styleLine = style?.name ? `Diet style: ${style.name}${target.edited && target.inputs ? ', edited by you' : ''}.` : null;
      detail = h('div', { class: 'target-about', 'data-target-about': true },
        lines?.underEighteen ? h('p', { class: 'target-message', 'data-under-18': true, text: lines.underEighteen }) : null,
        h('p', { class: 'target-about-line', text: line }),
        h('p', { class: 'note', text: `In force from ${D.dayDate(target.from, state.today)}. ${!target.inputs ? 'You typed these yourself.' : target.edited ? 'Worked out from your answers, then edited by you.' : 'Worked out from your answers.'}` }),
        styleLine ? h('p', { class: 'note', 'data-about-style': true, text: styleLine }) : null,
        style?.did ? h('p', { class: 'note', 'data-style-did': true, text: style.did }) : null,
        style?.over ? h('p', { class: 'note is-warning', 'data-over-limit': true, text: style.over }) : null,
        style?.caution ? h('p', { class: 'note is-warning', 'data-style-caution': true, text: style.caution }) : null,
        style?.net ? h('p', { class: 'note', 'data-net-carbs': true, text: style.net }) : null,
        lines?.bodyFat ? h('p', { class: 'note', 'data-body-fat-line': true, text: lines.bodyFat }) : null,
        lines ? [h('p', { class: 'note', 'data-about-kcal': true, text: lines.kcal }), h('p', { class: 'note', 'data-about-pace': true, text: lines.pace })] : null);
    } else {
      detail = h('p', { class: 'note', 'data-target-about': true, text: state.targetsOff ? 'Your targets are turned off. The day screen shows what you ate, with no bars.' : 'You have no targets today. The day screen shows what you ate, with no bars.' });
    }
    // M2 (second review): true to the record: from lean mass or from height, weight and age.
    // A style other than Balanced splits the calories its own way: said after the Balanced split it replaces.
    const styleId = D.styleOf(target);
    const styleThen = styleId && styleId !== 'balanced' && D.styleById(styleId) ? ` Your diet style, ${D.styleName(styleId)}, then splits the calories its own way: ${D.styleById(styleId).line}` : '';
    const how = h('p', { class: 'note', 'data-about-how': true, text: (D.aboutLines(target, unit, thisYear())?.how ?? D.howText(null)) + styleThen });
    const turnOff = async () => {
      // The day is fixed now, so an Undo after midnight puts back the day it turned off.
      const day = state.today;
      let before;
      try {
        before = await S.targetFrom(day);
        await S.putTarget(D.offTarget({ from: day, now: nowIso() }));
      } catch (error) {
        console.warn(error);
        saveFailed();
        return;
      }
      await closeSheet({ final: true });
      await load();
      $('[data-about-targets]')?.focus();
      // Undo puts back exactly what that day had: its own record, or nothing (so earlier targets apply again).
      toast('Targets turned off from today.', async () => {
        if (before) await S.putTarget(before); else await S.deleteTarget(day);
        await load();
      });
    };
    show(top('About your targets'), advice(), detail, how,
      actions(target ? action('Change diet style', 'data-change-style', async () => openStylesFromAbout(), 'big') : null,
        action(target ? 'Change targets' : 'Set your targets', 'data-change-targets', async () => showTargetSetup()),
        target ? action('Turn targets off', 'data-targets-off', turnOff, 'button-danger') : null));
  }
  menuButton.addEventListener('click', async () => {
    await readAgreed();
    put($('[data-menu-list]'), h('li', {}, h('button', { class: 'button', type: 'button', text: 'My foods', onclick: () => { menu.close(); begin(); showMyFoods(); } })),
      h('li', {}, h('button', { class: 'button', type: 'button', text: 'Meals', onclick: () => { menu.close(); begin(); showMeals('manage'); } })),
      h('li', {}, h('button', { class: 'button', type: 'button', text: state.todayTarget ? 'Change targets' : 'Set your targets', onclick: () => { menu.close(); begin(); showTargetSetup(); } })),
      h('li', {}, h('button', { class: 'button', type: 'button', text: 'About your targets', onclick: () => { menu.close(); begin(); showTargetsAbout(); } })),
      // Brand search on or off (D187, review 1, S7): off, the food search and barcode scans send nothing to Open Food
      // Facts (scans since the security pass, 2026-12-18).
      h('li', {}, h('button', { class: 'button', type: 'button', text: brandOff ? 'Turn brand search on' : 'Turn brand search off', 'data-brand-toggle': true, onclick: async () => {
        menu.close();
        const off = !brandOff;
        try { await S.saveSetting('brandSearch', off ? 'off' : 'on'); } catch (error) { console.warn(error); saveFailed(); return; }
        brandOff = off;
        toast(off ? 'Brand search is off. The food search and barcode scans send nothing to Open Food Facts.' : 'Brand search is on. Brands are searched only when you ask.');
      } })));
    clearTimeout(toastTimer);
    clearToast();
    menu.showModal();
    placeToast();
  });

  // ---------- Body is on the Progress tab (2026-12-09) ----------
  // The Body view (2d: weight, goal, body fat, measurements, photos) moved to history.html?view=body, where
  // progress-body-ui.js gives nutrition-progress.js the sheet, toast and fields this page gave it. The last weigh-in row
  // still opens it, there.
  function showView(view) {
    if (view === 'progress') location.href = 'history.html?view=body';
  }
  // The scanner (nutrition-scan.js) still uses these helpers here; on Progress, progress-body-ui.js gives the same set.
  window.foodTab = Object.freeze({
    h, put, nowIso, toast, saveFailed, placeToast, show, begin, top, actions, action, field, numberInput, choice, unitNow, weighIns,
    closeSheet, leaveSheet, refreshDay: () => load(),
  });

  // ---------- start ----------
  const updated = 'The app was updated. Reload to continue.';
  // No food-glance.js (an older nutrition.html with this script, the moment an update lands, as the phone's ec47b60 page
  // has no tag for it; review 1, S3): the page is read again once a visit to get its match, then it says so.
  if (!G) {
    const mark = 'workout-optimizer:food-glance-reload';
    let again = false;
    try { again = sessionStorage.getItem(mark) === '1'; if (!again) sessionStorage.setItem(mark, '1'); } catch { again = true; }
    if (again) showMessage(updated); else location.reload();
    return;
  }
  // Before the first frame (G2, 2026-12-21): today's totals, water and steps as this screen or Home last showed them, from
  // the copy in food-glance.js, so they are there as the page arrives, bars and circles already at their values. The meals
  // come with the read, which draws the whole screen again and corrects the numbers in place. A tap made before the read
  // is held and made once the read has drawn the screen (review 1, S1), so + Add food always opens. The room the 2 kg
  // prompt took is kept for it, so water and steps don't move when it comes. No copy for today in this unit: the screen
  // waits for the read, as before. Anything going wrong here gives the screen back to the read.
  const early = state.view === 'day' && state.shown === state.today ? G.read(state.today, unitNow()) : null;
  if (early) {
    try {
      message.hidden = true;
      views.hidden = false;
      day.hidden = false;
      dock.hidden = false;
      menuButton.hidden = false;
      day.dataset.early = '';
      day.setAttribute('aria-busy', 'true');
      still = true;
      renderDate();
      renderChip();
      renderSummary(early);
      renderExtras(early);
      if (early.hold && early.hold.width === innerWidth) $('[data-recheck]').style.minHeight = `${early.hold.height}px`;
    } catch (error) {
      console.warn('The saved food numbers could not be drawn.', error);
      G.clear();
      endEarly();
      day.hidden = true;
      dock.hidden = true;
      menuButton.hidden = true;
    } finally {
      still = false;
    }
  }
  S.onUpdate(() => showMessage('The app was updated in another window. Reload to continue.'));
  let opened = false;
  // A database that never answers (another window holding it, a stuck browser) would leave a blank page.
  const slow = setTimeout(() => {
    if (!opened) showMessage('Your nutrition log is taking too long to open. Close other windows of this app, then reload.');
  }, 5000);
  S.open().then(() => {
    opened = true;
    clearTimeout(slow);
    load();
  }, error => {
    opened = true;
    clearTimeout(slow);
    console.warn('The food database could not be opened.', error);
    // A database newer than this code: another window already runs the updated app.
    showMessage(error?.name === 'VersionError' ? updated
      : 'Logging food needs this browser\'s database, and it could not be opened here. Private browsing can block it. Your workouts are not affected.');
  });
})();
