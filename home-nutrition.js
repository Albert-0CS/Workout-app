// Home's Nutrition preview (2026-12-03, the owner's direction; named Food today until 2026-12-04; a compact preview
// since 2026-12-09): today's calories against the target, and protein, carbs and fat. The whole card opens the Nutrition
// tab (its title link covers the card, home.css); Add food opens the tab's add sheet; water and steps are one compact
// row at the foot. It reads through nutritionStorage and words the numbers with nutritionData.daySummary, as the
// Nutrition tab does, then closes the database so Home stays light.
// The card's markup is in index.html with a fixed structure, so nothing below it moves when the numbers land: dashes
// first, then the numbers, never a flash of 0. Bars fill from where they were (home.css, only with motion allowed).
// Since 2026-12-21 (Feel run 2, G2) the first frame already has today's numbers as the card last showed them, from the
// small copy in food-glance.js, and the read corrects them in place; with no copy for today, dashes as before.
// Hidden in the sample preview: it shows your own data only.
(() => {
  'use strict';

  if (new URLSearchParams(location.search).get('preview') === 'sample') return;
  const card = document.querySelector('[data-food]');
  // An older index.html with this script (the moment an update lands; review 2, S1): its card has no compact water row,
  // so nothing is drawn here; home.js reloads the page once to get the matching markup.
  if (!card || !card.querySelector('[data-food-extra-notice]')) return;
  const D = window.nutritionData;
  const S = window.nutritionStorage;
  const G = window.foodGlance ?? null;
  const $ = selector => card.querySelector(selector);
  const names = { protein: 'Protein', carbs: 'Carbs', fat: 'Fat' };
  card.hidden = false;

  function setBar(bar, progress) {
    // The bar row is always there; with no target it is kept invisible, so the card keeps one height.
    bar.classList.toggle('is-empty', !progress);
    bar.classList.toggle('is-over', Boolean(progress?.isOver));
    bar.style.setProperty('--fill', `${progress ? progress.fill : 0}%`);
  }
  function setName(block, name) {
    const head = block.querySelector('.home-food-macro-name');
    if (head && head.textContent !== name) head.textContent = name;
  }
  // The row under the calories holds "left / over" or the note, never both. The note is a live region, so its
  // text is only set when it changes: a refresh with the same words says nothing again.
  function setNote(text) {
    const note = $('[data-food-note]');
    if (note.textContent !== text) note.textContent = text;
  }

  // A macro line too long for its third of the card (four-digit numbers, D43 allows them) gets smaller text, down to
  // 10 px, never a second line: the line height is fixed in home.css, so the card keeps one height.
  // All three are reset first and measured together, so the card is laid out once, not once a line; only a line that
  // overflows is measured again (G1's measure, item 6: 24 ms at 4x CPU slow-down).
  function fit(...lines) {
    for (const nums of lines) nums.style.fontSize = '';
    const over = lines.filter(nums => nums.scrollWidth > nums.clientWidth + 0.5);
    for (const nums of over) for (let size = 14; size >= 10 && nums.scrollWidth > nums.clientWidth + 0.5; size--) nums.style.fontSize = `${size}px`;
  }
  const fitAll = () => fit(...card.querySelectorAll('[data-food-macro] .home-food-macro-nums'));
  window.addEventListener('resize', fitAll);

  function draw(summary, skipped) {
    const { kcal } = summary;
    $('[data-food-value]').textContent = kcal.text;
    $('[data-food-of]').textContent = kcal.of;
    const rest = $('[data-food-rest]');
    rest.textContent = kcal.rest ?? '';
    rest.classList.toggle('is-over', Boolean(kcal.progress?.isOver));
    $('[data-food-kcal-label]').setAttribute('aria-label', kcal.label);
    setBar($('[data-food-kcal] [data-food-bar]'), kcal.progress);
    for (const line of summary.macros) {
      const block = $(`[data-food-macro="${line.key}"]`);
      // Keto and Lower carb count net carbs (D128): the line is named so, seen and spoken (final review, optional 4).
      // "Net carbs" fits the third of the card on one line (home.css keeps the name to one line), so the card keeps its height.
      const name = line.net ? 'Net carbs' : names[line.key];
      setName(block, name);
      block.setAttribute('aria-label', line.net ? line.label.replace(/^Carbs\b/, 'Net carbs') : line.label);
      block.querySelector('[data-food-macro-value]').textContent = line.text;
      block.querySelector('[data-food-macro-unit]').textContent = line.unit;
      setBar(block.querySelector('[data-food-bar]'), line.progress);
    }
    // Records that fail their check are left out of the totals (D31); say so rather than lose them silently.
    const unread = skipped === 1 ? '1 saved record could not be read.' : skipped ? `${skipped} saved records could not be read.` : '';
    const note = summary.empty && !skipped ? 'Nothing logged yet today.' : unread;
    setNote(kcal.rest ? (unread ? ` · ${unread}` : '') : note);
    fitAll();
    card.dataset.state = summary.hasTarget ? 'target' : 'plain';
  }

  // Back to dashes, never yesterday's numbers or zeros, which would look like a real day.
  function fail() {
    $('[data-food-value]').textContent = '–';
    $('[data-food-of]').textContent = 'kcal eaten';
    const rest = $('[data-food-rest]');
    rest.textContent = '';
    rest.classList.remove('is-over');
    $('[data-food-kcal-label]').setAttribute('aria-label', 'Calories today, not read yet');
    setBar($('[data-food-kcal] [data-food-bar]'), null);
    for (const [key, name] of Object.entries(names)) {
      const block = $(`[data-food-macro="${key}"]`);
      setName(block, name);
      block.setAttribute('aria-label', `${name}, not read yet`);
      block.querySelector('[data-food-macro-value]').textContent = '–';
      block.querySelector('[data-food-macro-unit]').textContent = 'g';
      setBar(block.querySelector('[data-food-bar]'), null);
    }
    fitAll();
    setNote('Nutrition log is not available in this browser.');
    card.dataset.state = 'failed';
  }

  // ---------- water and steps (2026-12-04; one compact row since 2026-12-09) ----------
  // Today's water and steps, each built like a macro (a dot, the name, "32 / 64 oz", a thin bar), under Add food. Water
  // has its quick add here (+500 ml, or +16 oz with lb) and Undo; the Water cell opens the Nutrition day screen's water
  // sheet, and the Steps cell its steps sheet. The logic is main's, unchanged.
  const unitNow = () => { try { return window.workoutStorage?.readUnit() === 'kg' ? 'kg' : 'lb'; } catch { return 'lb'; } };
  const extra = key => card.querySelector(`[data-food-extra="${key}"]`);
  const quickButton = card.querySelector('[data-food-water-quick]');
  // Undo (D100, 2026-12-05, your direction): takes back today's most recent add; a second tap, the add before.
  const undoButton = card.querySelector('[data-food-water-undo]');
  const noticeLine = card.querySelector('[data-food-extra-notice]');
  let lastAdd = null;   // the add Undo would take back, in ml, from the last read
  const status = card.querySelector('[data-food-extra-status]');
  let adding = false;   // a quick add is being saved
  // The button's words follow the unit at once, before the read, so the row never changes width when it lands.
  function setQuick() {
    const quick = D?.waterQuick(unitNow());
    if (!quick) return;
    quickButton.textContent = quick.text;
    quickButton.setAttribute('aria-label', `${quick.text} of water`);
  }
  function setNums(cell, text, rest) {
    const nums = cell.querySelector('[data-food-extra-nums]');
    const small = document.createElement('small');
    small.textContent = rest;
    nums.replaceChildren(text, ...(rest ? [' ', small] : []));
    fit(nums);
  }
  function setUndo() {
    const shownIn = D.waterUnit(unitNow());
    undoButton.disabled = adding || lastAdd === null;
    undoButton.setAttribute('aria-label', lastAdd === null ? 'Undo the last water add: nothing to undo' : `Undo the last water add, ${D.waterSpoken(lastAdd, shownIn)}`);
  }
  // A refused or failed add: one line across both cells for a few seconds, in the row's own height (M3, 2026-12-04).
  let notice = null;
  let noticeTimer = 0;
  const noticeMs = 4000;
  function show(text) {
    notice = { text, until: Date.now() + noticeMs };
    clearTimeout(noticeTimer);
    noticeTimer = setTimeout(() => { notice = null; refresh(); }, noticeMs);
  }
  function drawNotice() {
    const on = Boolean(notice && notice.until > Date.now());
    noticeLine.hidden = !on;
    noticeLine.textContent = on ? notice.text : '';
  }
  // view: foodGlance.build's, from the read or from the copy (water, steps and the last add's size).
  function drawExtras(view) {
    const { water, steps } = view;
    lastAdd = view.lastAdd;
    const waterCell = extra('water');
    const stepsCell = extra('steps');
    setBar(waterCell.querySelector('[data-food-bar]'), water);
    setNums(waterCell, water.text, `/ ${water.goalText} ${water.unit}`);
    waterCell.setAttribute('aria-label', `${water.label}. Add or change water`);
    setBar(stepsCell.querySelector('[data-food-bar]'), steps);
    setNums(stepsCell, steps.text, `/ ${steps.goalText}`);
    stepsCell.setAttribute('aria-label', `${steps.label}. Enter steps`);
    drawNotice();
    setQuick();
    quickButton.disabled = adding;
    setUndo();
  }
  function failExtras() {
    lastAdd = null;
    undoButton.disabled = true;
    for (const [key, name] of [['water', 'Water'], ['steps', 'Steps']]) {
      const cell = extra(key);
      setBar(cell.querySelector('[data-food-bar]'), null);
      setNums(cell, '–', '');
      cell.setAttribute('aria-label', `${name}, not read yet`);
    }
    drawNotice();
    quickButton.disabled = true;
  }
  function say(text) {
    // Spoken once: cleared first, so the same words twice are said twice.
    status.textContent = '';
    setTimeout(() => { status.textContent = text; }, 50);
  }
  // P1: the water number gives a short bump when an add lands (home.css, only with motion allowed).
  function bump() {
    const nums = extra('water').querySelector('[data-food-extra-nums]');
    nums.classList.remove('is-bumped');
    void nums.offsetWidth;
    nums.classList.add('is-bumped');
  }
  // A button pressed with focus on it is turned off while it saves, and focus would fall to the page: after the read,
  // focus goes back to it, or to the other one when it is off (review 2026-12-05, S6), so a second press starts there.
  function refocus(focused, pressed, other) {
    if (!focused) return;
    if (pressed && !pressed.disabled) pressed.focus();
    else if (other && !other.disabled) other.focus();
  }
  // +500 ml: added to today in one transaction (nutritionStorage.addWater), then the card reads again. One at a time.
  quickButton.addEventListener('click', async () => {
    if (adding || !S) return;
    adding = true;
    const focused = document.activeElement === quickButton;
    quickButton.disabled = true;
    undoButton.disabled = true;
    const unit = unitNow();
    const quick = D.waterQuick(unit);
    const day = D.dayKey();
    let added = false;
    try {
      const done = await S.addWater(day, quick.ml, new Date().toISOString());
      if (done.error) {
        say(done.error);
        show(/20,000/.test(done.error) ? `Not added: over ${D.waterUnit(unit) === 'oz' ? '676.2 oz' : '20,000 ml'} today` : 'Not added: today\'s water can\'t be read');
      } else {
        added = true;
        say(`Added ${quick.text.slice(1)} of water. ${D.waterText(done.record.value, D.waterUnit(unit))} today.`);
      }
      // The backup's food part (home-data.js) is read again, so a Download straight after has this water in it.
      window.dispatchEvent(new Event('nutrition-data-changed'));
    } catch (error) {
      console.warn('Water could not be saved.', error);
      say('That could not be saved. Try again.');
      show('Not saved. Try again.');
    } finally {
      adding = false;
      await refresh();
      if (added) bump();
      refocus(focused, quickButton, undoButton);
    }
  });

  // Undo: today's most recent add taken back in one transaction, said aloud and on the row. One at a time, and never at
  // the same time as an add.
  undoButton.addEventListener('click', async () => {
    if (adding || !S || lastAdd === null) return;
    const focused = document.activeElement === undoButton;
    adding = true;
    undoButton.disabled = true;
    quickButton.disabled = true;
    const shownIn = D.waterUnit(unitNow());
    try {
      const done = await S.undoLastWater(D.dayKey(), new Date().toISOString());
      if (done.error) { say(done.error); show('Nothing to undo'); }
      else {
        say(`Took back ${D.waterText(done.ml, shownIn)}. ${D.waterText(done.record ? done.record.value : 0, shownIn)} today.`);
        window.dispatchEvent(new Event('nutrition-data-changed'));
      }
    } catch (error) {
      console.warn('Water could not be changed.', error);
      say('That could not be saved. Try again.');
      show('Not saved. Try again.');
    } finally {
      adding = false;
      await refresh();
      refocus(focused, undoButton, quickButton);
    }
  });

  let shownDay = null;
  let reading = 0;
  async function refresh() {
    const day = D.dayKey();
    const ticket = ++reading;
    shownDay = day;
    // Every read is allowed to finish before the connection is closed, so a read that fails alone never leaves
    // another one holding a connection opened after the close.
    const [entries, target, extras, waterGoal, stepGoal, targetsOff] = await Promise.allSettled([S.entriesForDay(day), S.targetFor(day), S.dayExtras(day),
      S.readSetting('waterGoal'), S.readSetting('stepGoal'), S.targetsOffOn(day)]);
    // Closed after reading, so Home stays eligible for the back/forward cache and never holds up an update.
    if (ticket === reading) S.close();
    if (ticket !== reading) return;
    try { drawRead({ day, entries, target, extras, waterGoal, stepGoal, targetsOff }); } catch (error) {
      // Anything going wrong in the drawing: dashes, and no copy kept of numbers the read never confirmed (review 1, could 2).
      console.warn('The food card could not be drawn.', error);
      G.clear();
      fail();
      failExtras();
    }
  }
  function drawRead({ day, entries, target, extras, waterGoal, stepGoal, targetsOff }) {
    if (entries.status === 'rejected' || target.status === 'rejected') {
      console.warn('The food log could not be read.', entries.reason ?? target.reason);
      G.clear();
      fail();
      failExtras();
      return;
    }
    // targetFor checks the record first (2c): a bad one is no target, counted with the skipped entries; so is a bad
    // water or steps record (2026-12-04).
    const extrasRead = [extras, waterGoal, stepGoal].every(read => read.status === 'fulfilled');
    // targetsOff is only for the Nutrition tab's note, which shares the copy; it never stops the card drawing.
    const view = G.build(D, { day, unit: unitNow(), entries: entries.value, target: target.value, todayTarget: target.value,
      targetsOff: targetsOff.status === 'fulfilled' && targetsOff.value, extras: extrasRead ? extras.value : null,
      waterGoal: extrasRead ? waterGoal.value : null, stepGoal: extrasRead ? stepGoal.value : null });
    if (extrasRead) drawExtras(view);
    else { console.warn('Water and steps could not be read.', extras.reason ?? waterGoal.reason ?? stepGoal.reason); failExtras(); }
    const skipped = S.skipped();
    draw(view, skipped.entries + (skipped.targets ?? 0) + (extrasRead ? skipped.extras ?? 0 : 0));
    // The copy the next page paints from at once (food-glance.js): kept only when everything it holds was read, and
    // only for the day still shown.
    if (extrasRead && targetsOff.status === 'fulfilled' && D.dayKey() === day) G.write(view); else G.clear();
  }

  // No food-glance.js (an older index.html with this script, as the phone's ec47b60 page has no tag for it; review 1, S3):
  // the page is read again once a visit to get its match (a mark of its own: home.js clears its mark on every good page).
  // A second miss: dashes and the card's message, as with no database.
  if (D && S && !G) {
    const mark = 'workout-optimizer:food-glance-reload';
    let again = false;
    try { again = sessionStorage.getItem(mark) === '1'; if (!again) sessionStorage.setItem(mark, '1'); } catch { again = true; }
    if (!again) { location.reload(); return; }
  }
  if (!D || !S || !G) {
    fail();
    failExtras();
    return;
  }
  setQuick();
  // Today's numbers as the card last showed them, before the first frame (food-glance.js, G2): the read below corrects
  // them. No copy for today in this unit: dashes, as before.
  const early = G.read(D.dayKey(), unitNow());
  if (early) {
    try {
      drawExtras(early);
      draw(early, 0);
      card.dataset.early = '';
    } catch (error) {
      console.warn('The saved food numbers could not be drawn.', error);
      G.clear();
      fail();
      failExtras();
    }
  }
  // A read that never answers (a stuck database; Fable review, C3): after 5 s the card stops waiting. The copy's numbers
  // stay (they are today's, as last shown), no message is added (before G2 the card stayed on its dashes without one), and
  // the read still draws if it comes.
  const slow = early ? setTimeout(() => {
    if (!card.hasAttribute('data-early')) return;
    console.warn('The food log is taking too long to read; the card keeps the numbers it last showed.');
    delete card.dataset.early;
  }, 5000) : null;
  refresh().finally(() => { clearTimeout(slow); delete card.dataset.early; });
  // Back from the Nutrition tab through the back/forward cache, back in the foreground, or a new day.
  window.addEventListener('pageshow', event => { if (event.persisted) refresh(); });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') refresh(); });
  // A restore on Home (home-data.js) changes the data: read again.
  window.addEventListener('workout-data-changed', refresh);
  setInterval(() => { if (D.dayKey() !== shownDay) refresh(); }, 30000);
})();
