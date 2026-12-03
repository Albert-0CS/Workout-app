// The Food tab: the day screen, the add sheet, the amount step, quick add, My foods, saved meals and Copy yesterday.
// Spec: "Nutrition - Day Log" and "Nutrition - Food Entry" in the vault one level up.
// Every name, brand and typed text is put on screen with textContent, never parsed as markup (D31).
(() => {
  'use strict';

  const D = window.nutritionData;
  const S = window.nutritionStorage;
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
  const state = { today: D.dayKey(), shown: D.dayKey(), latest: null, entries: [], yesterday: [], foods: [], meals: [], target: null };
  const day = $('[data-day]');
  const dock = $('[data-dock]');
  const message = $('[data-message]');
  const menuButton = $('[data-open-menu]');
  const sheet = $('[data-sheet]');
  const body = $('[data-sheet-body]');
  const menu = $('[data-menu]');
  const skippedLine = $('[data-skipped]');

  function showMessage(text) {
    message.textContent = text;
    message.hidden = false;
    day.hidden = true;
    dock.hidden = true;
    menuButton.hidden = true;
    if (sheet.open) sheet.close();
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
  function placeToast() {
    const open = [sheet, menu].find(dialog => dialog.open);
    const home = open || document.body;
    if (toastBox.parentElement !== home) home.append(toastBox);
  }
  function clearToast() {
    toastBox.setAttribute('data-empty', '');
    toastText.textContent = '';
    undoButton.hidden = true;
    undoAction = null;
  }
  function toast(text, undo = null) {
    placeToast();
    undoAction = undo;
    undoButton.hidden = !undo;
    toastBox.removeAttribute('data-empty');
    toastText.textContent = text;
    clearTimeout(toastTimer);
    toastTimer = setTimeout(clearToast, 6000);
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

  // ---------- loading a day ----------
  // Home's Add food links to nutrition.html?add=1: the add sheet opens once, after the first day has loaded.
  let askedToAdd = new URLSearchParams(location.search).get('add') === '1';
  let loadCount = 0;
  async function load() {
    const ticket = ++loadCount;
    const shown = state.shown;
    renderDate();
    try {
      const [entries, latest, target, foods, meals, yesterday] = await Promise.all([S.entriesForDay(shown), S.latestEntryDay(), S.targetFor(shown), S.allFoods(),
        S.allMeals(), S.entriesForDay(D.addDays(shown, -1), { count: false })]);
      if (ticket !== loadCount) return;
      Object.assign(state, { entries, latest, target, foods, meals, yesterday, loaded: shown });
      render();
      // Records that failed their check are left out (D31); say so quietly rather than lose them silently.
      const skipped = Object.values(S.skipped()).reduce((sum, count) => sum + count, 0);
      skippedLine.hidden = !skipped;
      skippedLine.textContent = skipped === 1 ? '1 saved record could not be read, so it is not shown.' : `${skipped} saved records could not be read, so they are not shown.`;
      if (askedToAdd) {
        askedToAdd = false;
        // The slot comes from the clock now, not from Home (its page may be hours old). The address loses ?add=1,
        // so a reload or a return through Back does not open the sheet again.
        openAdd();
        history.replaceState(null, '', 'nutrition.html');
      }
    } catch (error) {
      if (ticket !== loadCount) return;
      console.warn('Food log could not be read.', error);
      showMessage('Your food log could not be read in this browser. Reload the page to try again. Your workouts are not affected.');
    }
  }

  const lastDay = () => D.lastDay(state.today, state.latest);
  function goTo(key) {
    if (!D.isDay(key)) return;
    state.shown = key > lastDay() ? lastDay() : key;
    load();
  }

  // D30: an installed app stays in memory overnight. Back in the foreground on a new date, a screen that
  // showed today moves to the new today; a day picked on purpose stays (its "Today" label still updates).
  function checkToday() {
    const now = D.dayKey();
    if (now === state.today) return;
    state.shown = D.dayAfterReturn(state.shown, state.today, now);
    state.today = now;
    if (!day.hidden) load();
  }
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') checkToday(); });
  window.addEventListener('pageshow', checkToday);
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
  }

  function bar(progress, extra = '') {
    const node = h('div', { class: `bar${extra ? ' ' + extra : ''}${progress.isOver ? ' is-over' : ''}`, 'aria-hidden': 'true' }, h('i'));
    node.style.setProperty('--fill', `${progress.fill}%`);
    return node;
  }

  // The numbers and words come from nutritionData.daySummary, which Home will share.
  function macroBlock(line) {
    return h('div', { class: 'macro', 'data-macro': line.key, role: 'img', 'aria-label': line.label },
      h('p', { class: 'macro-head', text: line.name, 'aria-hidden': 'true' }),
      h('p', { class: 'macro-nums', 'aria-hidden': 'true' }, h('span', { text: line.text }), ' ', h('small', { text: line.unit })),
      line.progress ? bar(line.progress) : null,
      line.progress ? h('p', { class: `macro-left${line.progress.isOver ? ' is-over' : ''}`, text: line.rest, 'aria-hidden': 'true' }) : null);
  }

  function renderSummary() {
    const summary = D.daySummary(state.entries, state.target);
    const { kcal } = summary;
    const top = h('div', { 'data-kcal': kcal.eaten, role: 'img', 'aria-label': kcal.label },
      h('p', { class: 'kcal-line', 'aria-hidden': 'true' },
        h('span', { class: 'kcal-value', text: kcal.text, 'data-total-kcal': true }),
        h('span', { class: 'kcal-of', text: kcal.of })),
      kcal.progress ? h('p', { class: `kcal-left${kcal.progress.isOver ? ' is-over' : ''}`, text: kcal.rest, 'aria-hidden': 'true' }) : null,
      kcal.progress ? bar(kcal.progress, 'bar-kcal') : null);
    let note = null;
    // No targets yet (they arrive with the setup in step 2c): plain totals, no bars and no "left".
    if (summary.empty) {
      note = state.shown === state.today ? 'Nothing logged yet today. Tap Add food after you eat, and it adds up here.' : 'Nothing logged on this day.';
    } else if (!summary.hasTarget) {
      note = 'Totals for the day. Calorie and macro targets are not set up yet.';
    }
    put($('[data-summary]'), top, h('div', { class: 'macros' }, summary.macros.map(macroBlock)),
      note ? h('p', { class: 'summary-note', text: note }) : null);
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

  function renderSlots() {
    const grouped = D.bySlot(state.entries);
    const before = D.bySlot(state.yesterday);
    put($('[data-slots]'), D.slots.map(slot => {
      const list = grouped[slot];
      const total = D.sumTotals(list);
      const earlier = before[slot];
      const name = D.slotNames[slot];
      return h('section', { class: 'slot', 'aria-labelledby': `slot-${slot}`, 'data-slot': slot },
        h('div', { class: 'slot-head' }, h('h2', { id: `slot-${slot}`, text: name }),
          list.length ? h('span', { class: 'slot-kcal', text: `${fmtInt(total.kcal)} kcal`, 'data-slot-kcal': total.kcal }) : null),
        list.length ? h('ul', { class: 'entries' }, D.slotGroups(list).map(group => (group.run ? mealGroup(group) : entryRow(group.entries[0])))) : null,
        h('div', { class: 'slot-actions' },
          h('button', { class: 'button button-link', type: 'button', text: '+ Add', 'aria-label': `Add to ${name}`, onclick: () => openAdd(slot) }),
          // An empty slot offers yesterday's, when the day before had something there.
          !list.length && earlier.length ? h('button', { class: 'button button-link', type: 'button', 'data-copy-yesterday': slot,
            text: `Copy yesterday (${fmtInt(D.sumTotals(earlier).kcal)} kcal)`, 'aria-label': `Copy yesterday's ${name.toLowerCase()}: ${D.itemsText(earlier.length)}`,
            onclick: () => copyYesterday(slot) }) : null,
          list.length ? h('button', { class: 'button button-link', type: 'button', 'data-save-meal': slot, text: 'Save as meal', 'aria-label': `Save ${name} as a meal`,
            onclick: () => { begin(); showMealForm(null, null, { name: '', items: list.map(D.mealItemFromEntry) }); } }) : null));
    }));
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
    await load();
    toast(`Copied yesterday's ${D.slotNames[slot].toLowerCase()}: ${D.itemsText(copies.length)}.`, async () => {
      await S.deleteEntries(copies.map(entry => entry.id));
      await load();
    });
  }

  function render() {
    message.hidden = true;
    day.hidden = false;
    dock.hidden = false;
    menuButton.hidden = false;
    renderDate();
    renderSummary();
    renderSlots();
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
  sheet.addEventListener('click', event => {
    if (event.target !== sheet) return;
    if (dirty) keepTyping();
    else sheet.close();
  });
  sheet.addEventListener('cancel', event => {
    if (!dirty) return;
    event.preventDefault();
    keepTyping();
  });
  sheet.addEventListener('close', () => { dirty = false; placeToast(); });
  menu.addEventListener('click', event => { if (event.target === menu) menu.close(); });
  menu.addEventListener('close', placeToast);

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
  function show(...nodes) {
    const wasOpen = sheet.open;
    put(body, nodes);
    body.scrollTop = 0;
    sheet.scrollTop = 0;
    if (!wasOpen) {
      // A message from the day screen does not follow into a new sheet (its Undo ends when you start something else).
      clearTimeout(toastTimer);
      clearToast();
      sheet.showModal();
      placeToast();
    } else body.querySelector('#sheet-title')?.focus({ preventScroll: true });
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
    }
  }

  // The primary button (and any others) in a row kept in sight at the bottom of the sheet, above the keyboard.
  const actions = (...buttons) => h('div', { class: 'sheet-actions' }, buttons);
  const action = (text, data, run, extra = '') => h('button', { class: `button ${extra || 'button-primary big'}`, type: 'button', text, [data]: true, 'data-action': true, onclick: () => once(run) });

  // The sheet's heading, with Back (to the previous view) or Done.
  function top(title, back) {
    const forDay = sheetDay === state.today ? null : `For ${D.dayDate(sheetDay, state.today)}`;
    return h('div', { class: 'sheet-top' },
      h('div', {}, h('h2', { id: 'sheet-title', tabindex: '-1', text: title }), forDay ? h('p', { text: forDay }) : null),
      // Back leaves the view without saving, so what was typed there no longer holds the sheet open.
      back ? h('button', { class: 'button button-quiet', type: 'button', text: 'Back', autofocus: true, onclick: () => { dirty = false; back(); } })
        : h('button', { class: 'button button-quiet', type: 'button', text: 'Done', autofocus: true, onclick: () => sheet.close() }));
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
    try {
      await S.addEntry(entry, food);
    } catch (error) {
      console.warn(error);
      saveFailed();
      return;
    }
    sheet.close();
    await load();
    toast(`Logged ${label} in ${D.slotNames[entry.slot]}.`);
  }

  // ---------- the add sheet ----------
  function openAdd(slot = D.slotFromTime()) {
    begin();
    addSlot = slot;
    query = '';
    showMain();
  }
  $('[data-open-add]').addEventListener('click', () => openAdd());

  function perLine(food) {
    const n = food.nutrients;
    const per = food.base === 'serving' ? `per ${food.servings[0]?.label ?? '1 serving'}` : `per 100 ${food.base}`;
    return `${per}: ${fmtInt(n.kcal)} kcal · ${fmtGrams(n.protein)} g protein`;
  }

  function foodPick(food) {
    return h('li', {}, h('button', { class: 'row', type: 'button', 'data-food': food.id, 'aria-label': `${food.name}${food.brand ? ', ' + food.brand : ''}. Choose an amount`, onclick: () => showAmount(food) },
      h('span', { class: 'row-main' }, h('span', { class: 'row-name', text: food.name }),
        h('span', { class: 'row-sub', text: food.brand ? `${food.brand} · ${perLine(food)}` : perLine(food) })),
      h('span', { class: 'pick-plus', 'aria-hidden': 'true' }, icon('plus'))));
  }

  function showMain() {
    const list = h('ul', { class: 'picks', 'data-picks': true });
    const title = h('p', { class: 'list-title' });
    const search = h('input', { class: 'search-input', type: 'search', placeholder: 'Search your foods and meals', 'aria-label': 'Search your foods and meals', autocomplete: 'off', enterkeyhint: 'search', value: query, 'data-search': true });
    const fill = () => {
      query = search.value;
      const words = query.trim();
      const found = D.searchFoods(state.foods, words, Date.now());
      // Typing also finds your saved meals, listed first; a tap logs the meal (with Undo).
      const meals = words ? D.searchFoods(state.meals, words, Date.now()) : [];
      title.textContent = words ? 'Your foods and meals' : 'Recent and frequent';
      title.hidden = !state.foods.length && !meals.length;
      if (meals.length) {
        put(list, meals.slice(0, 10).map(meal => mealPick(meal, 'log')), found.slice(0, 50).map(foodPick));
        return;
      }
      if (!state.foods.length) {
        put(list, h('li', { class: 'empty-state', 'data-first-use': true },
          h('span', { text: 'No foods yet. Add one you eat often, or use Quick add for plain numbers.' }),
          h('button', { class: 'button button-primary', type: 'button', text: 'New food', onclick: () => showFoodForm(null, showMain, words) })));
      } else if (!found.length) {
        put(list, h('li', { class: 'empty-state' },
          h('span', { text: `None of your foods match “${words}”.` }),
          h('button', { class: 'button', type: 'button', text: 'New food', onclick: () => showFoodForm(null, showMain, words) })));
      } else {
        put(list, found.slice(0, 50).map(foodPick));
      }
    };
    search.addEventListener('input', fill);
    const way = (glyph, label, run) => h('button', { class: 'button way', type: 'button', 'data-way': label, onclick: run }, icon(glyph), h('span', { text: label }));
    show(top('Add food'), slotChoice(() => addSlot, slot => { addSlot = slot; }), search,
      h('div', { class: 'ways' }, way('lightning', 'Quick add', showQuick), way('stack', 'Meals', () => showMeals('log')), way('plus', 'New food', () => showFoodForm(null, showMain, ''))),
      title, list);
    fill();
  }

  // Servings with − and +, or grams (ml for a drink) typed. per(servingIndex) gives the numbers to count.
  // Gives the controls and read(), which returns { amount, unit, servingIndex, totals } or { error }.
  function amountControls({ base, servings, per, start, onSubmit }) {
    const canGrams = base !== 'serving';
    const canServings = base === 'serving' ? servings.length > 0 : servings.some(serving => serving.size > 0);
    let unit = start.unit === 'serving' && canServings ? 'serving' : canGrams ? base : 'serving';
    let servingIndex = servings[start.servingIndex] ? start.servingIndex : 0;
    let count = start.unit === 'serving' ? start.amount : 1;
    const gramsStart = start.unit === base ? start.amount : (servings[servingIndex]?.size ? D.round1(servings[servingIndex].size * (start.unit === 'serving' ? start.amount : 1)) : 100);
    const gramsInput = numberInput(D.fmtCount(gramsStart).replace(/,/g, ''), 'decimal', { 'data-grams': true });
    gramsInput.addEventListener('keydown', event => { if (event.key === 'Enter') { event.preventDefault(); onSubmit(); } });
    const unitWord = base === 'ml' ? 'ml' : 'grams';
    const output = h('output', { 'aria-live': 'polite', 'data-count': true });
    const live = h('div', { class: 'live', 'aria-live': 'polite', 'data-live': true });
    const minus = h('button', { class: 'button', type: 'button', 'aria-label': 'Half a serving less', text: '−', 'data-less': true, onclick: () => { count = D.stepServings(count, -1); update(); } });
    const plus = h('button', { class: 'button', type: 'button', 'aria-label': 'Half a serving more', text: '+', 'data-more': true, onclick: () => { count = D.stepServings(count, 1); update(); } });
    const stepper = h('div', { class: 'stepper' }, minus, output, plus);
    const gramsField = field(`Amount in ${base === 'ml' ? 'ml' : 'g'}`, gramsInput);
    const switcher = canGrams && canServings ? h('div', { class: 'segmented', role: 'group', 'aria-label': 'Measure by' }) : null;
    const sized = servings.map((serving, index) => [serving, index]).filter(([serving]) => base === 'serving' || serving.size > 0);
    const servingPick = sized.length > 1 ? h('div', { class: 'segmented', role: 'group', 'aria-label': 'Serving' }) : null;

    function read() {
      if (unit === 'serving') {
        const totals = D.totalsFor(per(servingIndex), count, 'serving');
        return totals ? { amount: count, unit, servingIndex, totals } : { error: 'This amount does not fit this food.' };
      }
      const typed = D.readAmount(gramsInput.value, base);
      if (typed.error) return { error: typed.error };
      return { amount: typed.value, unit, servingIndex: 0, totals: D.totalsFor(per(0), typed.value, unit) };
    }
    function update() {
      stepper.hidden = unit !== 'serving';
      gramsField.hidden = unit === 'serving';
      if (switcher) put(switcher, [['serving', 'Servings'], [base, base === 'ml' ? 'ml' : 'Grams']].map(([value, label]) => h('button', { class: 'button', type: 'button', 'aria-pressed': String(value === unit), text: label,
        onclick: () => { unit = value; update(); } })));
      if (servingPick) {
        servingPick.hidden = unit !== 'serving';
        put(servingPick, sized.map(([serving, index]) => h('button', { class: 'button', type: 'button', 'aria-pressed': String(index === servingIndex), text: serving.label,
          onclick: () => { servingIndex = index; update(); } })));
      }
      const serving = servings[servingIndex];
      const size = base !== 'serving' && serving?.size ? ` (${fmtInt(serving.size * count)} ${base})` : '';
      put(output, h('span', { text: D.fmtCount(count) }), h('small', { text: `× ${serving?.label ?? '1 serving'}${size}` }));
      minus.disabled = count <= D.settings.servingStep;
      const now = read();
      put(live, now.error
        ? h('span', { class: 'note', text: now.error })
        : [h('strong', { text: `${fmtInt(now.totals.kcal)} kcal`, 'data-live-kcal': now.totals.kcal }),
          h('span', { class: 'row-sub', text: `${fmtGrams(now.totals.protein)} g protein · ${fmtGrams(now.totals.carbs)} g carbs · ${fmtGrams(now.totals.fat)} g fat` })]);
    }
    gramsInput.addEventListener('input', update);
    update();
    return { nodes: [switcher, servingPick, stepper, gramsField, live], read, focusGrams: () => gramsInput.focus(), unitWord };
  }

  // The amount step: after a food is picked.
  // The entry's id is made when the view opens, so a repeated write is the same record, never a second one.
  function showAmount(food) {
    const id = newId();
    const log = async () => {
      const now = controls.read();
      if (now.error) { controls.focusGrams(); return; }
      const entry = D.makeEntry({ food, amount: now.amount, unit: now.unit, servingIndex: now.servingIndex, day: sheetDay, slot: addSlot, id, now: nowIso() });
      if (!entry) return;
      await logged(entry, D.usedFood(food, now, nowIso()), food.name);
    };
    const controls = amountControls({ base: food.base, servings: food.servings, per: index => D.perOf(food, index), start: D.startAmount(food), onSubmit: () => once(log) });
    show(top(food.name, showMain), food.brand ? h('p', { class: 'note', text: food.brand }) : null,
      slotChoice(() => addSlot, slot => { addSlot = slot; }), controls.nodes,
      actions(action('Log', 'data-log', log)));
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
      sheet.close();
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
      sheet.close();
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
    const servings = entry.per.base === 'serving' || entry.per.servingSize > 0 ? [{ label: entry.servingLabel || '1 serving', size: entry.per.servingSize }] : [];
    const save = async () => {
      const now = controls.read();
      if (now.error) { controls.focusGrams(); return; }
      const updated = D.reamount(entry, now.amount, now.unit, nowIso());
      if (!updated) { toast('That amount gives numbers too large to save.'); return; }
      await store({ ...updated, slot });
    };
    const controls = amountControls({ base: entry.per.base, servings, per: () => entry.per, start: { amount: entry.amount, unit: entry.unit, servingIndex: 0 }, onSubmit: () => once(save) });
    show(top(entry.name), choice, controls.nodes,
      h('p', { class: 'note', text: 'Uses the numbers this food had when you logged it.' }), editActions(save));
  }

  // ---------- new food and editing a food ----------
  // back: the view to return to. A food made from the add sheet goes straight to its amount step.
  function showFoodForm(food, back, name = '') {
    const editing = Boolean(food);
    const draft = editing
      ? { name: food.name, brand: food.brand ?? '', base: food.base, kcal: String(food.nutrients.kcal), protein: String(food.nutrients.protein), carbs: String(food.nutrients.carbs), fat: String(food.nutrients.fat),
        servings: food.servings.map(serving => ({ label: serving.label, size: serving.size === null ? '' : String(serving.size) })) }
      : { name, brand: '', base: 'g', kcal: '', protein: '', carbs: '', fat: '', servings: [{ label: '', size: '' }] };
    if (!draft.servings.length) draft.servings.push({ label: '', size: '' });
    let errors = {};
    // Made when the form opens, so a repeated save writes the same food.
    const id = editing ? food.id : newId();
    const createdAt = editing ? food.createdAt : nowIso();

    const draw = () => {
      const bind = (node, set) => { node.addEventListener('input', () => { set(node.value); check(); }); return node; };
      const text = (key, extra = {}) => bind(h('input', { type: 'text', autocomplete: 'off', value: draft[key], 'data-f': key, maxlength: D.settings.nameLength, ...extra }), value => { draft[key] = value; });
      const number = (key, mode) => bind(numberInput(draft[key], mode, { 'data-f': key, placeholder: key === 'kcal' ? 'from macros' : '0' }), value => { draft[key] = value; });
      const unit = draft.base === 'serving' ? 'serving' : `100 ${draft.base}`;
      const note = h('p', { class: 'note', 'data-food-note': true });
      const check = () => {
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
          ? { ...food, ...read.food, updatedAt: now, lastAmount: food.base === read.food.base ? food.lastAmount : null }
          : { id, v: 1, ...read.food, lastAmount: null, barcode: null, source: 'own', createdAt, updatedAt: now, lastUsedAt: null, useCount: 0 };
        try {
          await S.putFood(saved);
          state.foods = await S.allFoods();
        } catch (error) {
          console.warn(error);
          saveFailed();
          return;
        }
        dirty = false;
        if (editing || back !== showMain) {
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
        if (record) toast(`Deleted ${record.name}.`, async () => { await S.restoreFood(record); state.foods = await S.allFoods(); if (sheet.open && body.querySelector('[data-my-foods]')) showMyFoods(); });
      };
      show(top(editing ? 'Edit food' : 'New food', back),
        field('Name', text('name', { placeholder: 'Cottage cheese', required: true }), errors.name),
        field('Brand (optional)', text('brand'), errors.brand),
        baseSwitch,
        h('p', { class: 'list-title', text: draft.base === 'serving' ? 'Nutrition per serving' : `Nutrition per 100 ${draft.base}` }),
        h('div', { class: 'grid-2' }, field('Calories', number('kcal', 'numeric'), errors.kcal), field('Protein g', number('protein', 'decimal'), errors.protein),
          field('Carbs g', number('carbs', 'decimal'), errors.carbs), field('Fat g', number('fat', 'decimal'), errors.fat)),
        note, servingPart,
        editing ? h('p', { class: 'note', text: 'Days you already logged keep the numbers they were logged with.' }) : null,
        actions(action(editing || back !== showMain ? 'Save food' : 'Save and choose amount', 'data-save-food', save),
          editing ? action('Delete food', 'data-delete-food', remove, 'button-danger') : null));
      check();
      body.querySelector('[aria-invalid="true"]')?.focus();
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
    try {
      await S.addEntries(entries, D.usedMeal(meal, now));
    } catch (error) {
      console.warn(error);
      saveFailed();
      return;
    }
    sheet.close();
    await load();
    toast(`Logged ${meal.name} in ${D.slotNames[addSlot]}.`, async () => {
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
        sheet.close();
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
        renderSlots(); if (sheet.open && body.querySelector('[data-meals]')) showMeals('manage'); });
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
        const item = D.mealItemFromFood(food, now.amount, now.unit, now.servingIndex);
        if (!item) return;
        work.items.push(item);
        dirty = true;
        toForm();
      };
      const controls = amountControls({ base: food.base, servings: food.servings, per: index => D.perOf(food, index), start: D.startAmount(food), onSubmit: add });
      show(top(food.name, () => showMealFoodPick(meal, back, work)), controls.nodes,
        actions(h('button', { class: 'button button-primary big', type: 'button', text: 'Add to meal', 'data-add-to-meal': true, onclick: add })));
    };
    search.addEventListener('input', fill);
    show(top('Add a food', toForm), search, list);
    fill();
  }

  menuButton.addEventListener('click', () => {
    put($('[data-menu-list]'), h('li', {}, h('button', { class: 'button', type: 'button', text: 'My foods', onclick: () => { menu.close(); begin(); showMyFoods(); } })),
      h('li', {}, h('button', { class: 'button', type: 'button', text: 'Meals', onclick: () => { menu.close(); begin(); showMeals('manage'); } })));
    clearTimeout(toastTimer);
    clearToast();
    menu.showModal();
    placeToast();
  });

  // ---------- start ----------
  const updated = 'The app was updated. Reload to continue.';
  S.onUpdate(() => showMessage('The app was updated in another window. Reload to continue.'));
  let opened = false;
  // A database that never answers (another window holding it, a stuck browser) would leave a blank page.
  const slow = setTimeout(() => {
    if (!opened) showMessage('Your food log is taking too long to open. Close other windows of this app, then reload.');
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
