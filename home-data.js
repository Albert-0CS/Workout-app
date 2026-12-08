// Home: your body weight, and backing up or restoring your data (added 2026-11-28).
// Both work on your own data only, so they are hidden in the sample preview. A change made here tells home.js
// to draw the page again with the "workout-data-changed" event.
(() => {
  const storage = window.workoutStorage;
  if (new URLSearchParams(location.search).get('preview') === 'sample') return;

  const $ = selector => document.querySelector(selector);
  const el = (tag, attrs = {}, ...children) => {
    const node = document.createElement(tag);
    for (const [key, value] of Object.entries(attrs)) {
      if (key === 'class') node.className = value;
      else if (key.startsWith('on')) node.addEventListener(key.slice(2), value);
      else if (value === true) node.setAttribute(key, '');
      else if (value !== false && value !== null && value !== undefined) node.setAttribute(key, value);
    }
    node.append(...children.filter(child => child !== null && child !== undefined && child !== false));
    return node;
  };
  const pad = number => String(number).padStart(2, '0');
  const todayIso = () => { const now = new Date(); return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`; };
  const dateWord = (iso, year = false) => new Date(iso + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric', ...(year ? { year: 'numeric' } : {}) });
  const count = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
  const changed = () => window.dispatchEvent(new Event('workout-data-changed'));

  // ---------- body weight ----------
  const weightSection = $('[data-bodyweight]');
  const weightPanel = $('[data-bodyweight-panel]');
  const weighInText = entry => `${entry.weight} ${entry.unit}`;
  // A save or a delete waiting on the lock. It belongs to the panel, not one drawing of the form, so a form drawn
  // again meanwhile (another tab's weigh-in) can't send a second one.
  let busy = false;

  // typed: { weight, unit, date } to put back in the form, when it is drawn again over something being typed.
  function renderBodyweight(message = '', typed = null) {
    const entries = storage.readBodyweight();
    const latest = entries[entries.length - 1];
    const before = entries.length > 1 ? entries[entries.length - 2] : null;
    const children = [];
    if (latest) {
      const difference = before && before.unit === latest.unit ? Math.round((latest.weight - before.weight) * 10) / 10 : null;
      children.push(el('p', { class: 'bodyweight-latest' }, el('span', { class: 'bodyweight-value' }, weighInText(latest)),
        el('span', { class: 'bodyweight-date' }, ` on ${dateWord(latest.date, true)}`)));
      if (difference !== null) {
        children.push(el('p', { class: 'home-data-note' }, difference === 0 ? `The same as on ${dateWord(before.date)}.`
          : `${difference > 0 ? 'Up' : 'Down'} ${Math.abs(difference)} ${latest.unit} since ${dateWord(before.date)}.`));
      }
    } else {
      children.push(el('p', { class: 'home-empty' }, 'Log what you weigh to keep track of it over time.'));
    }

    const unit = typed?.unit ?? latest?.unit ?? storage.readUnit();
    const weightInput = el('input', { id: 'bodyweight-weight', type: 'number', inputmode: 'decimal', min: '0.1', step: '0.1', required: true,
      placeholder: latest ? String(latest.weight) : '', 'aria-describedby': 'bodyweight-status' });
    weightInput.value = typed?.weight ?? '';
    const unitSelect = el('select', { id: 'bodyweight-unit', 'aria-label': 'Unit' },
      ...['lb', 'kg'].map(option => el('option', { value: option, selected: option === unit }, option)));
    const dateInput = el('input', { id: 'bodyweight-date', type: 'date', max: todayIso(), required: true });
    dateInput.value = typed?.date ?? todayIso();
    const form = el('form', { class: 'home-data-form', novalidate: true, onsubmit: async event => {
      event.preventDefault();
      if (busy) return;
      const date = dateInput.value;
      if (!date || date > todayIso()) return renderBodyweight('Pick a date up to today.');
      const existing = storage.readBodyweight().find(entry => entry.date === date);
      busy = true;
      const sent = weightInput.value;
      // What the form on screen holds now. It may be a new drawing of the form, with something else typed in it.
      const onScreen = () => ({ weight: $('#bodyweight-weight')?.value ?? '', unit: $('#bodyweight-unit')?.value, date: $('#bodyweight-date')?.value });
      try {
        const saved = await storage.saveBodyweight({ date, weight: Number(sent), unit: unitSelect.value });
        const now = onScreen();
        renderBodyweight(`${existing ? 'Changed' : 'Saved'}: ${weighInText(saved)} on ${dateWord(saved.date)}.`, now.weight && now.weight !== sent ? now : null);
        changed();
        updateReminder();
      } catch (error) {
        // A refused weight keeps what was typed, so it can be corrected.
        renderBodyweight(error instanceof RangeError ? error.message : 'It could not be saved in this browser.', onScreen());
      }
      busy = false;
      $('#bodyweight-weight')?.focus();
    } },
    el('label', { class: 'home-data-field', for: 'bodyweight-weight' }, el('span', {}, 'Weight'),
      el('span', { class: 'home-data-inline' }, weightInput, unitSelect)),
    el('label', { class: 'home-data-field', for: 'bodyweight-date' }, el('span', {}, 'Date'), dateInput),
    el('button', { class: 'button button-primary', type: 'submit', 'data-focus': 'save' }, 'Save weight'));
    children.push(form, el('p', { id: 'bodyweight-status', class: 'home-data-status', role: 'status' }, message));

    if (entries.length) {
      const recent = entries.slice(-10).reverse();
      children.push(el('details', { class: 'home-data-history' },
        el('summary', { 'data-focus': 'history' }, entries.length > 10 ? `Last 10 of ${entries.length} weigh-ins` : entries.length === 1 ? 'Your weigh-in' : `All ${entries.length} weigh-ins`),
        el('ul', { class: 'home-data-list' }, ...recent.map(entry => el('li', {},
          el('span', {}, dateWord(entry.date, true)), el('span', { class: 'home-data-amount' }, weighInText(entry)),
          el('button', { class: 'button button-quiet', type: 'button', 'aria-label': `Delete ${weighInText(entry)} on ${dateWord(entry.date, true)}`,
            'data-focus': `delete-${entry.date}`,
            onclick: async () => {
              if (busy) return;
              busy = true;
              try {
                await storage.removeBodyweight(entry.date);
                renderBodyweight(`Deleted the weigh-in on ${dateWord(entry.date)}.`);
                changed();
                updateReminder();
              } catch {
                renderBodyweight('It could not be deleted in this browser.');
              }
              busy = false;
              weightPanel.querySelector('details')?.setAttribute('open', '');
              weightPanel.querySelector('summary')?.focus();
            } }, 'Delete'))))));
    }
    weightPanel.replaceChildren(...children);
  }

  // ---------- backup ----------
  const dataPanel = $('[data-backup-panel]');
  let pending = null;   // a backup read from a file, waiting for Restore or Cancel

  // The food log is in IndexedDB, which only answers after an await. A download that starts after an await may not
  // start on the iPhone (the tap's permission can lapse), so the food part is read ahead of the tap: when Home opens,
  // when it comes back into view, and after a restore. Download then joins it with no wait.
  // food: { state: 'reading' | 'ready' | 'failed', part }.
  let food = { state: 'reading', part: null };
  // How many progress photos there are (2d, D106): Your data says photos are not in the backup file only when there is
  // one. Read with the food part; 0 until known, and when it cannot be read.
  let photoCount = 0;
  let foodReads = 0;
  async function readFood() {
    const S = window.nutritionStorage;
    const ticket = ++foodReads;
    if (!S) { food = { state: 'failed', part: null }; return; }
    // The part read before is not used once a new read has started: food may have been logged meanwhile.
    food = { state: 'reading', part: null };
    try {
      const [part, photos] = await Promise.all([S.exportNutrition(), typeof S.countPhotos === 'function' ? S.countPhotos().catch(() => 0) : 0]);
      if (ticket === foodReads) {
        food = { state: 'ready', part };
        if (photos !== photoCount) { photoCount = photos; updatePhotoNote(); }
        updateReminder();
      }
    } catch (error) {
      console.warn('The food log could not be read for a backup.', error);
      if (ticket === foodReads) food = { state: 'failed', part: null };
    } finally {
      if (ticket === foodReads) S.close();
    }
  }
  const photoWords = 'Progress photos are not in the backup file. Export them on their own from Nutrition, Progress.';
  const photoNote = () => el('div', { 'data-backup-photos-slot': '' }, photoCount > 0 ? el('p', { class: 'home-data-note', 'data-backup-photos': '' }, photoWords) : null);
  function updatePhotoNote() {
    const slot = dataPanel.querySelector('[data-backup-photos-slot]');
    if (slot) slot.replaceWith(photoNote());
  }
  const foodCount = part => part.entries.length;
  const entriesWord = n => (n === 1 ? '1 food entry' : `${n} food entries`);

  function download() {
    let data;
    try {
      data = storage.exportAll();
    } catch {
      return renderBackup('Your data could not be read from this browser, so no backup was made.');
    }
    const withFood = food.state === 'ready';
    if (withFood) data.nutrition = food.part;
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const link = el('a', { href: URL.createObjectURL(blob), download: storage.backupName() });
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(link.href), 10000);
    // What the file holds that has no saved-at time (weigh-ins, nutrition settings) is fingerprinted beside the time.
    storage.markExported(new Date(), storage.backupMarks({ weighIns: data.bodyweight, nutrition: withFood ? food.part : null }));
    const foodWords = withFood && foodCount(food.part) ? `, ${entriesWord(foodCount(food.part))}` : '';
    renderBackup(`Downloaded ${storage.backupName()}: ${count(data.workouts.length, 'workout')}${data.program ? ', your program' : ''}` +
      `${data.bodyweight.length ? `, ${count(data.bodyweight.length, 'weigh-in')}` : ''}${foodWords}. Keep it somewhere other than this phone.` +
      (withFood ? '' : food.state === 'reading'
        ? ' This backup has no nutrition data: it was still being read. Download again in a moment to include it.'
        : ' This backup has no nutrition data: it could not be read in this browser.') +
      (photoCount > 0 ? ` ${photoWords}` : ''));
  }

  async function choose(file) {
    if (!file) return;
    let text;
    try {
      text = await file.text();
    } catch {
      return renderBackup('That file could not be opened.');
    }
    const read = storage.readBackup(text);
    if (!read.ok) return renderBackup(read.error);
    // The food part is checked record by record (D31); what it would add is worked out without changing anything.
    if (read.backup.nutrition && window.nutritionData) {
      const checked = window.nutritionData.readNutrition(read.backup.nutrition);
      let adds = null;
      try { adds = await window.nutritionStorage.previewNutrition(checked.data); } catch { /* shown as unknown */ }
      read.food = { ...checked, adds };
    }
    pending = read;
    renderBackup();
    dataPanel.querySelector('.home-data-confirm')?.focus();
  }

  // The food part's additions, in words: "412 food entries, 20 foods and 3 meals".
  // Water and steps (2026-12-04) are measurements; they are named on their own (counts.water, counts.steps), so the
  // measurement count here is the rest.
  const daysOf = (n, what) => (n === 1 ? `1 day of ${what}` : `${n} days of ${what}`);
  const foodParts = done => {
    const others = (done.measurements ?? 0) - (done.water ?? 0) - (done.steps ?? 0);
    return [done.entries ? entriesWord(done.entries) : null, done.foods ? count(done.foods, 'food') : null,
      done.meals ? count(done.meals, 'meal') : null, done.targets ? count(done.targets, 'target') : null,
      others > 0 ? count(others, 'measurement') : null, done.water ? daysOf(done.water, 'water') : null, done.steps ? daysOf(done.steps, 'steps') : null,
      done.settings ? 'your nutrition settings' : null].filter(Boolean);
  };
  const joinWords = parts => parts.join(', ').replace(/, ([^,]*)$/, ' and $1');
  const blockedWords = n => ` ${count(n, 'food record')} you deleted ${n === 1 ? 'was' : 'were'} left out.`;

  // The workout part first, then the food part (D10): the likeliest failures (an unfinished workout, a full
  // localStorage) happen before anything is written to the food log, and the message names what was and wasn't restored.
  let restoring = false;
  async function restore(useProgram) {
    if (restoring || !pending) return;
    restoring = true;
    dataPanel.querySelectorAll('.home-data-confirm button').forEach(button => { button.disabled = true; });
    try {
      await restoreNow(useProgram);
    } finally {
      restoring = false;
    }
  }
  async function restoreNow(useProgram) {
    const { backup, food: fileFood } = pending;
    try {
      const done = await storage.restoreBackup(backup, { useProgram });
      pending = null;
      askedToKeep = storage.askToKeep();
      let foodDone = null;
      let foodFailed = false;
      if (fileFood) {
        try {
          foodDone = await window.nutritionStorage.restoreNutrition(fileFood.data);
        } catch (error) {
          console.warn('The food part could not be restored.', error);
          foodFailed = true;
        } finally {
          window.nutritionStorage?.close();
        }
      }
      const parts = [done.workouts ? count(done.workouts, 'workout') : null, done.weighIns ? count(done.weighIns, 'weigh-in') : null,
        done.program ? 'the program' : null, ...(foodDone ? foodParts(foodDone) : [])].filter(Boolean);
      const skipped = done.skipped ? ` ${count(done.skipped, 'workout')} you deleted ${done.skipped === 1 ? 'was' : 'were'} left out.` : '';
      const deletions = done.deletions ? ` ${count(done.deletions, 'deleted workout')} ${done.deletions === 1 ? 'is' : 'are'} now noted here, so an older backup won't bring ${done.deletions === 1 ? 'it' : 'them'} back.` : '';
      const unread = fileFood?.total ? ` ${count(fileFood.total, 'nutrition record')} in the file could not be read and ${fileFood.total === 1 ? 'was' : 'were'} left out.` : '';
      const lead = foodFailed
        ? `${parts.length ? `Restored ${joinWords(parts)}. ` : ''}Your nutrition data could not be restored; nothing of it was changed. Try Restore again: it only adds what is missing.`
        : parts.length ? `Restored ${joinWords(parts)}. Nothing in this browser was deleted.` : 'Nothing new to add. Everything in the file is already here.';
      renderBackup(lead + skipped + deletions + (foodFailed ? '' : (foodDone?.blocked ? blockedWords(foodDone.blocked) : '') + unread));
      changed();
      renderBodyweight();
      readFood();
    } catch (error) {
      renderBackup(error?.message === 'unfinished-workout'
        ? 'Finish or discard your unfinished workout first, then restore with its program. Or restore without the program.'
        : 'The backup could not be restored. This browser may be out of space. Nothing was changed.');
    }
    dataPanel.querySelector('[data-backup-download]')?.focus();
  }

  function confirmBlock() {
    const { summary } = pending;
    const lines = [];
    const share = (fresh, total) => fresh === total ? (total === 1 ? 'new' : 'all new') : fresh === 0 ? (total === 1 ? 'already here' : 'all already here') : `${fresh} new`;
    lines.push(`It has ${count(summary.workouts, 'workout')}` + (summary.workouts ? ` (${share(summary.newWorkouts, summary.workouts)})` : '') +
      (summary.weighIns ? ` and ${count(summary.weighIns, 'weigh-in')} (${share(summary.newWeighIns, summary.weighIns)})` : '') + '.');
    if (summary.skipped) lines.push(`${count(summary.skipped, 'workout')} in it ${summary.skipped === 1 ? 'was' : 'were'} deleted, and won't be brought back.`);
    const fileFood = pending.food;
    if (fileFood) {
      const fileData = fileFood.data;
      const site = name => fileData.measurements.filter(m => m.site === name).length;
      const has = foodParts({ entries: fileData.entries.length, foods: fileData.foods.length, meals: fileData.meals.length, targets: fileData.targets.length,
        measurements: fileData.measurements.length, water: site('water'), steps: site('steps'),
        settings: ['profile', 'goal', 'waterGoal', 'stepGoal', 'fatGoal'].some(key => fileData.settings[key]) });
      if (has.length) {
        const fresh = fileFood.adds ? joinWords(foodParts(fileFood.adds)) : null;
        lines.push(`Nutrition: ${joinWords(has)}` + (fileFood.adds ? (fresh ? ` (new here: ${fresh})` : ' (all already here)') : '') + '.');
      }
      if (!fileFood.adds) lines.push('The nutrition log in this browser could not be read, so the nutrition part may not restore here.');
      if (fileFood.adds?.blocked) lines.push(`${count(fileFood.adds.blocked, 'food record')} in it ${fileFood.adds.blocked === 1 ? 'was' : 'were'} deleted here, and won't be brought back.`);
      if (fileFood.total) lines.push(`${count(fileFood.total, 'nutrition record')} in it could not be read and will be left out.`);
    } else if (pending.backup.nutrition === null) lines.push('It has no nutrition data.');
    lines.push('Restoring adds what this browser doesn\'t have yet. Nothing here is deleted.');
    // Always, even with no photo here (D107): a new phone is where photos are missed, and they are never in this file.
    lines.push('Progress photos are never in a backup file. Bring them back with Import photos in Nutrition, Progress.');
    let programChoice = null;
    if (summary.program) {
      let hasProgram = false;
      try { hasProgram = Boolean(storage.readProgram()); } catch { /* none */ }
      const busy = storage.hasDraft();
      programChoice = el('label', { class: 'home-data-check' },
        el('input', { type: 'checkbox', 'data-backup-program': '', checked: !hasProgram && !busy, disabled: busy }),
        el('span', {}, `Also use its program, “${summary.program}”${summary.unit ? `, and its unit (${summary.unit})` : ''}.` +
          (hasProgram ? ' Your program in this browser would be replaced.' : '') +
          (busy ? ' Not while a workout is unfinished.' : '')));
    }
    const block = el('div', { class: 'home-data-confirm', tabindex: '-1', role: 'group', 'aria-labelledby': 'backup-confirm-title' },
      el('h3', { id: 'backup-confirm-title' }, summary.exportedAt ? `Backup from ${dateWord(summary.exportedAt.slice(0, 10), true)}` : 'Backup file'),
      ...lines.map(line => el('p', { class: 'home-data-note' }, line)),
      programChoice,
      el('div', { class: 'home-data-actions' },
        el('button', { class: 'button button-primary', type: 'button', onclick: () => restore(Boolean(block.querySelector('[data-backup-program]')?.checked)) }, 'Restore'),
        el('button', { class: 'button', type: 'button', onclick: () => { pending = null; renderBackup('Restore cancelled. Nothing was changed.'); dataPanel.querySelector('[data-backup-restore]')?.focus(); } }, 'Cancel')));
    return block;
  }

  // ---------- data safety (added 2026-12-02) ----------
  // Asked once a workout is saved (the logger's Finish asks too), and again at most every 7 days while the browser says no.
  // The line waits for the answer. A restore asks again (restore), so the line is right after restoring onto an empty browser.
  let askedToKeep = storage.askToKeep();
  const savedWorkouts = () => { try { return storage.readWorkouts(); } catch { return []; } };
  const keepWords = {
    kept: 'This device has agreed not to clear your data when it runs low on space. A backup is still your only other copy.',
    'may-clear': 'This device may clear your data if it runs low on space. Keep a backup.',
    unknown: 'This browser doesn\'t say whether it keeps your data. Keep a backup.',
  };
  // Whether the browser keeps the data. Hidden until it is known, and while nothing is saved yet unless it is kept.
  function keepLine() {
    const line = el('p', { class: 'home-data-note', 'data-backup-keep': '', hidden: true });
    askedToKeep.then(() => storage.keepState()).then(state => {
      if (state !== 'kept' && !savedWorkouts().length) return;
      line.textContent = keepWords[state];
      line.dataset.backupKeep = state;
      line.hidden = false;
    });
    return line;
  }
  // Workouts, weigh-ins and the nutrition settings (workoutStorage.backupReminder, 2026-12-05: weigh-ins and goals
  // against the fingerprints kept with the last backup) and the food log (nutritionData.foodBackupDue), from the part
  // read ahead, each say whether there is something new since the last backup; either one is enough for the reminder.
  const savedWeighIns = () => { try { return storage.readBodyweight(); } catch { return []; } };
  // The food log counts as backed up only by a backup that held it (D108): workoutStorage.lastFoodExport, from the marks.
  function reminderDue() {
    const lastExport = storage.readLastExport();
    const marks = storage.readExportMarks();
    const workouts = storage.backupReminder({ lastExport, workouts: savedWorkouts(), weighIns: savedWeighIns(),
      nutrition: food.state === 'ready' ? food.part : null, marks });
    const meals = food.state === 'ready' && window.nutritionData
      ? window.nutritionData.foodBackupDue({ lastExport, foodExport: storage.lastFoodExport({ lastExport, marks }), part: food.part }) : null;
    return [workouts, meals].find(due => due?.reason === 'never') ?? [workouts, meals].find(due => due?.reason === 'no-food') ?? workouts ?? meals;
  }
  const reminderWords = due => due.reason === 'never' ? 'There\'s no backup from this device on record yet.'
    : due.reason === 'no-food' ? 'Your last backup has no nutrition data. Download a new backup to include it.'
      : `Your last backup is ${due.days} days old, and you've added or changed data since.`;
  function reminderLine() {
    // The reminder must never stop Your data from being drawn (Download, Restore): if it fails, there is no line.
    let due = null;
    try { due = reminderDue(); } catch (error) { console.warn('The backup reminder could not be worked out.', error); }
    const slot = el('div', { 'data-backup-reminder-slot': '' });
    if (due) slot.append(el('p', { class: 'home-data-note home-data-reminder', 'data-backup-reminder': due.reason }, reminderWords(due)));
    return slot;
  }
  // The food part lands after Home is drawn: only the reminder line is drawn again, so focus and typing stay put.
  function updateReminder() {
    const slot = dataPanel.querySelector('[data-backup-reminder-slot]');
    if (slot) slot.replaceWith(reminderLine());
  }
  function sizeLine() {
    const size = storage.storageUsed();
    if (size === null) return null;
    return el('p', { class: 'home-data-note', 'data-backup-size': '' }, `Your workouts take up ${storage.sizeText(size)} of the roughly 5 MB a browser allows.`);
  }

  function renderBackup(message = '') {
    const input = el('input', { type: 'file', accept: '.json,application/json', hidden: true, 'data-backup-file': '',
      onchange: event => { choose(event.target.files?.[0]); event.target.value = ''; } });
    dataPanel.replaceChildren(
      el('p', { class: 'home-data-note' }, 'Your workouts and nutrition log are saved only in this browser, and a browser can clear them. Download a backup now and then, and keep the file somewhere safe.'),
      ...[keepLine(), reminderLine(), sizeLine(), photoNote()].filter(Boolean),
      el('div', { class: 'home-data-actions' },
        el('button', { class: 'button button-primary', type: 'button', 'data-backup-download': '', onclick: download }, 'Download backup'),
        el('button', { class: 'button', type: 'button', 'data-backup-restore': '', disabled: Boolean(pending), onclick: () => input.click() }, 'Restore from file'),
        input),
      ...(pending ? [confirmBlock()] : []),
      el('p', { class: 'home-data-status', role: 'status' }, message));
  }

  weightSection.hidden = false;
  $('[data-backup]').hidden = false;
  renderBodyweight();
  renderBackup();
  // Back to Home from the back/forward cache (home.js redraws the dashboard the same way): a workout finished or a
  // backup made meanwhile changes the data safety lines. A restore waiting for Restore or Cancel is left as it is.
  // The food part is read once every script has run (nutrition-storage.js loads after this file), and again when
  // Home comes back into view, so it is ready before Download is tapped.
  document.addEventListener('DOMContentLoaded', readFood);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') readFood(); });
  // A click into this window (from another one where food was logged) reads before the click lands.
  window.addEventListener('focus', readFood);
  // Water added on Home's Nutrition today card (home-nutrition.js, 2026-12-04): the part read before is stale.
  window.addEventListener('nutrition-data-changed', readFood);
  window.addEventListener('pageshow', event => {
    if (event.persisted) readFood();
    if (!event.persisted || pending) return;
    askedToKeep = storage.askToKeep();
    renderBackup(dataPanel.querySelector('.home-data-status')?.textContent ?? '');
  });

  window.addEventListener('storage', event => {
    if (storage.isWorkoutChange(event)) {
      // Only a change to the weigh-ins redraws them, and what is being typed (and where the focus was) is kept.
      if (event.key === null || event.key === 'workout-optimizer:bodyweight') {
        // Every control has an id or a data-focus name, so the focus finds its way back. A Delete for a weigh-in the
        // other tab removed has nothing to go back to, and the focus goes to the list's summary instead.
        const active = weightPanel.contains(document.activeElement) ? document.activeElement : null;
        const focusKey = active ? (active.id ? `#${active.id}` : active.dataset.focus ? `[data-focus="${active.dataset.focus}"]` : null) : null;
        const typed = { weight: $('#bodyweight-weight')?.value ?? '', unit: $('#bodyweight-unit')?.value, date: $('#bodyweight-date')?.value };
        const open = weightPanel.querySelector('details')?.open;
        renderBodyweight($('#bodyweight-status')?.textContent ?? '', typed);
        if (open) weightPanel.querySelector('details')?.setAttribute('open', '');
        if (focusKey) (weightPanel.querySelector(focusKey) ?? weightPanel.querySelector('[data-focus="history"]') ?? $('#bodyweight-weight'))?.focus();
        updateReminder();
      }
      // A backup read before another tab changed the data is read again, so its counts stay right.
      if (pending) {
        pending = null;
        renderBackup('Your data changed in another tab. Choose the file again to restore it.');
      }
    }
  });
})();
