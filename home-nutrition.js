// Home's Food today card (2026-12-03, the owner's direction): today's calories, protein, carbs and fat, and an
// Add food button that opens the Food tab's add sheet. It reads through nutritionStorage and words the numbers
// with nutritionData.daySummary, as the Food tab does, then closes the database so Home stays light.
// The card's markup is in index.html with a fixed structure, so nothing below it moves when the numbers land.
// Hidden in the sample preview: it shows your own data only.
(() => {
  'use strict';

  if (new URLSearchParams(location.search).get('preview') === 'sample') return;
  const card = document.querySelector('[data-food]');
  if (!card) return;
  const D = window.nutritionData;
  const S = window.nutritionStorage;
  const $ = selector => card.querySelector(selector);
  const names = { protein: 'Protein', carbs: 'Carbs', fat: 'Fat' };
  card.hidden = false;

  function setBar(bar, progress) {
    // The bar row is always there; with no target it is kept invisible, so the card keeps one height.
    bar.classList.toggle('is-empty', !progress);
    bar.classList.toggle('is-over', Boolean(progress?.isOver));
    bar.style.setProperty('--fill', `${progress ? progress.fill : 0}%`);
  }
  // The row under the calories holds "left / over" or the note, never both. The note is a live region, so its
  // text is only set when it changes: a refresh with the same words says nothing again.
  function setNote(text) {
    const note = $('[data-food-note]');
    if (note.textContent !== text) note.textContent = text;
  }

  // A macro line too long for its third of the card (four-digit numbers, D43 allows them) gets smaller text, down to
  // 10 px, never a second line: the line height is fixed in home.css, so the card keeps one height.
  function fit(nums) {
    nums.style.fontSize = '';
    for (let size = 14; size >= 10 && nums.scrollWidth > nums.clientWidth + 0.5; size--) nums.style.fontSize = `${size}px`;
  }
  const fitAll = () => card.querySelectorAll('[data-food-macro] .home-food-macro-nums').forEach(fit);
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
      block.setAttribute('aria-label', line.label);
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
      block.setAttribute('aria-label', `${name}, not read yet`);
      block.querySelector('[data-food-macro-value]').textContent = '–';
      block.querySelector('[data-food-macro-unit]').textContent = 'g';
      setBar(block.querySelector('[data-food-bar]'), null);
    }
    fitAll();
    setNote('Food log is not available in this browser.');
    card.dataset.state = 'failed';
  }

  let shownDay = null;
  let reading = 0;
  async function refresh() {
    const day = D.dayKey();
    const ticket = ++reading;
    shownDay = day;
    // Both reads are allowed to finish before the connection is closed, so a read that fails alone never leaves
    // the other one holding a connection opened after the close.
    const [entries, target] = await Promise.allSettled([S.entriesForDay(day), S.targetFor(day)]);
    // Closed after reading, so Home stays eligible for the back/forward cache and never holds up an update.
    if (ticket === reading) S.close();
    if (ticket !== reading) return;
    if (entries.status === 'rejected' || target.status === 'rejected') {
      console.warn('The food log could not be read.', entries.reason ?? target.reason);
      fail();
      return;
    }
    // targetFor checks the record first (2c): a bad one is no target, counted with the skipped entries.
    const skipped = S.skipped();
    draw(D.daySummary(entries.value, target.value), skipped.entries + (skipped.targets ?? 0));
  }

  if (!D || !S) {
    fail();
    return;
  }
  refresh();
  // Back from the Food tab through the back/forward cache, back in the foreground, or a new day.
  window.addEventListener('pageshow', event => { if (event.persisted) refresh(); });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') refresh(); });
  // A restore on Home (home-data.js) changes the data: read again.
  window.addEventListener('workout-data-changed', refresh);
  setInterval(() => { if (D.dayKey() !== shownDay) refresh(); }, 30000);
})();
