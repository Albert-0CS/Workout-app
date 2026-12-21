// Home: backing up or restoring your data (added 2026-11-28). It works on your own data only, so it is hidden in the
// sample preview. A restore tells home.js to draw the page again with the "workout-data-changed" event.
// Body weight left Home on 2026-12-09 (Progress, Body has the weigh-ins); the backup still holds and counts them.
// Since 2026-12-19 (UX run U1) the whole card is in Settings (settings.html, [data-backup-panel]); Home keeps only the
// reminder, when one is due, as one line with Download backup ([data-backup-reminder-home]). The same code does both.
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
  const dateWord = (iso, year = false) => new Date(iso + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric', ...(year ? { year: 'numeric' } : {}) });
  const count = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`;
  const changed = () => window.dispatchEvent(new Event('workout-data-changed'));

  // ---------- backup ----------
  const dataPanel = $('[data-backup-panel]');
  const homeSlot = dataPanel ? null : $('[data-backup-reminder-home]');
  if (!dataPanel && !homeSlot) return;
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
        photoCount = photos;
        updateReminder();
      }
    } catch (error) {
      console.warn('The food log could not be read for a backup.', error);
      if (ticket === foodReads) food = { state: 'failed', part: null };
    } finally {
      if (ticket === foodReads) S.close();
    }
  }
  // Said after Download. The Photos row, right under this card in Settings, says it the rest of the time.
  const photoWords = 'Progress photos are not in the backup file. Export them from Progress, Body.';
  const foodCount = part => part.entries.length;
  const entriesWord = n => (n === 1 ? '1 food entry' : `${n} food entries`);

  function download() {
    let data;
    try {
      data = storage.exportAll();
    } catch {
      return say('Your data could not be read from this browser, so no backup was made.');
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
    say(`Downloaded ${storage.backupName()}: ${count(data.workouts.length, 'workout')}${data.program ? ', your program' : ''}` +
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
    let before = null;
    try { before = storage.readProgram(); } catch { /* none */ }
    // The copy of today's food numbers (food-glance.js, G2) is dropped before anything changes, so no screen paints numbers
    // from before the restore; the next read writes it again. Settings has no food-glance.js: the key is named here too.
    try { window.foodGlance ? window.foodGlance.clear() : localStorage.removeItem('workout-optimizer.food-shown'); } catch { /* nothing to clear */ }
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
        done.program ? 'the program' : null, done.programs ? count(done.programs, 'saved program') : null, ...(foodDone ? foodParts(foodDone) : [])].filter(Boolean);
      const skipped = done.skipped ? ` ${count(done.skipped, 'workout')} you deleted ${done.skipped === 1 ? 'was' : 'were'} left out.` : '';
      // Nothing of your programs is lost (2026-12-17): the one in use until now, and a version edited here, are saved.
      const aside = done.program && before && (before.id ?? null) !== (backup.program.id ?? null) ? ` Your program until now, “${before.name ?? 'Unnamed program'}”, is under Programs.` : '';
      const kept = done.kept ? ` The version you had here is under Programs as “${done.kept}”.` : '';
      const deletions = done.deletions ? ` ${count(done.deletions, 'deleted workout')} ${done.deletions === 1 ? 'is' : 'are'} now noted here, so an older backup won't bring ${done.deletions === 1 ? 'it' : 'them'} back.` : '';
      const unread = fileFood?.total ? ` ${count(fileFood.total, 'nutrition record')} in the file could not be read and ${fileFood.total === 1 ? 'was' : 'were'} left out.` : '';
      const lead = foodFailed
        ? `${parts.length ? `Restored ${joinWords(parts)}. ` : ''}Your nutrition data could not be restored; nothing of it was changed. Try Restore again: it only adds what is missing.`
        : parts.length ? `Restored ${joinWords(parts)}. Nothing in this browser was deleted.` : 'Nothing new to add. Everything in the file is already here.';
      renderBackup(lead + aside + kept + skipped + deletions + (foodFailed ? '' : (foodDone?.blocked ? blockedWords(foodDone.blocked) : '') + unread));
      changed();
      readFood();
    } catch (error) {
      renderBackup(error?.message === 'unfinished-workout'
        ? 'Finish or discard your unfinished workout first, then restore with its program. Or restore without the program.'
        : error?.message === 'no-room'
          ? 'This file would leave too little room on this phone to save a workout. Nothing was restored.'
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
    if (summary.programs) lines.push(`It has ${summary.programs} ${summary.program ? 'other ' : ''}saved ${summary.programs === 1 ? 'program' : 'programs'} (${share(summary.newPrograms, summary.programs)}).`);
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
    lines.push('Restoring adds what is missing here. Nothing here is deleted.');
    // Always, even with no photo here (D107): a new phone is where photos are missed, and they are never in this file.
    lines.push('Progress photos are never in a backup file. Import them in Progress, Body.');
    let programChoice = null;
    if (summary.program) {
      let current = null;
      let saved = [];
      try { current = storage.readProgram(); saved = storage.readSavedPrograms(); } catch { /* none */ }
      const hasProgram = Boolean(current);
      const idOf = program => program?.id ?? null;
      const inFile = idOf(pending.backup.program);
      const here = [current, ...saved].some(program => program && idOf(program) === inFile);
      const busy = storage.hasDraft();
      programChoice = el('label', { class: 'home-data-check' },
        el('input', { type: 'checkbox', 'data-backup-program': '', checked: !hasProgram && !busy, disabled: busy }),
        el('span', {}, `Also use its program, “${summary.program}”${summary.unit ? `, and its unit (${summary.unit})` : ''}.` +
          (hasProgram && idOf(current) !== inFile ? ` Your program now, “${current.name ?? 'Unnamed program'}”, is kept under Programs.` : '') +
          (summary.ownVersion ? ` The version you have here is different. It is kept under Programs as “${summary.ownVersion}”.` : '') +
          (here ? '' : ' If this is off, the file\'s program is added under Programs.') +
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
  const cardWords = risk => `Your workouts and nutrition log are saved only in this browser${risk ? ', which can clear them. Keep a backup somewhere safe' : ''}.`;
  const keepWords = {
    kept: 'Your browser has agreed to keep your data when space runs low. A backup is still your only other copy.',
    'may-clear': 'This device may clear your data if it runs low on space. Keep a backup.',
    unknown: 'This browser doesn\'t say whether it keeps your data. Keep a backup.',
  };
  // Whether the browser keeps the data. Hidden until it is known, and while nothing is saved yet unless it is kept.
  // It is under How this works, except "may clear": that one goes in sight, right under the card's line, which then
  // ends at "this browser", so neither the risk nor the advice is said twice in a row.
  function keepLine(card) {
    const line = el('p', { class: 'home-data-note', 'data-backup-keep': '', hidden: true });
    askedToKeep.then(() => storage.keepState()).then(state => {
      if (state !== 'kept' && !savedWorkouts().length) return;
      line.textContent = keepWords[state];
      line.dataset.backupKeep = state;
      line.hidden = false;
      if (state !== 'may-clear') return;
      card.textContent = cardWords(false);
      card.after(line);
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
    if (homeSlot) return renderHome();
    const slot = dataPanel.querySelector('[data-backup-reminder-slot]');
    if (slot) slot.replaceWith(reminderLine());
  }

  // Home (2026-12-19): the reminder as one line with Download backup, only while one is due. After Download, a line says
  // what the file holds; the reminder and its button go when nothing is due any more, and stay when the message asks for
  // another try (review S7).
  let homeMessage = '';
  function renderHome(message = homeMessage) {
    homeMessage = message;
    let due = null;
    try { due = reminderDue(); } catch (error) { console.warn('The backup reminder could not be worked out.', error); }
    const hadFocus = homeSlot.contains(document.activeElement);
    const status = homeSlot.querySelector('[data-backup-home-status]') ?? el('p', { class: 'home-backup-status', role: 'status', tabindex: '-1', 'data-backup-home-status': '' });
    // The status line stays in the page while the rest is drawn again, so a change of its words is spoken.
    if (!status.isConnected) homeSlot.append(status);
    for (const node of [...homeSlot.children]) if (node !== status) node.remove();
    if (due) {
      status.before(el('p', { class: 'home-backup-line', 'data-backup-reminder': due.reason }, reminderWords(due)),
        el('button', { class: 'button home-backup-download', type: 'button', 'data-backup-download': '', onclick: download }, 'Download backup'));
    }
    homeSlot.hidden = !due && !message;
    if (status.textContent !== message) status.textContent = message;
    // Focus never falls to the page: to the button while there is one, else to what it did.
    if (hadFocus && !homeSlot.contains(document.activeElement)) (homeSlot.querySelector('[data-backup-download]') ?? status).focus({ preventScroll: true });
  }
  // A message after Download or a failed one: in Settings the card is drawn again with it, on Home the line says it.
  const say = message => (homeSlot ? renderHome(message) : renderBackup(message));
  function sizeLine() {
    const size = storage.storageUsed();
    if (size === null) return null;
    return el('p', { class: 'home-data-note', 'data-backup-size': '' }, `Your workouts use ${storage.sizeText(size)} of the roughly 5 MB a browser allows.`);
  }

  function renderBackup(message = '') {
    const input = el('input', { type: 'file', accept: '.json,application/json', hidden: true, 'data-backup-file': '',
      onchange: event => { choose(event.target.files?.[0]); event.target.value = ''; } });
    const card = el('p', { class: 'home-data-note', 'data-backup-card': '' }, cardWords(true));
    // One line on the card (UX run U2, 2026-12-19); the rest is under How this works, which stays open across redraws.
    const how = el('details', { class: 'form-details', 'data-backup-how': '', open: dataPanel.querySelector('[data-backup-how]')?.open === true },
      el('summary', {}, 'How this works'),
      el('p', { class: 'home-data-note' }, 'A backup is one file with your workouts, weigh-ins, measurements, programs and nutrition log. Restoring it adds what is missing here and deletes nothing.'),
      keepLine(card), sizeLine());
    dataPanel.replaceChildren(
      card, reminderLine(),
      el('div', { class: 'home-data-actions' },
        el('button', { class: 'button button-primary', type: 'button', 'data-backup-download': '', onclick: download }, 'Download backup'),
        el('button', { class: 'button', type: 'button', 'data-backup-restore': '', disabled: Boolean(pending), onclick: () => input.click() }, 'Restore from file'),
        input),
      ...(pending ? [confirmBlock()] : []),
      // About and the AI Coach, linked here until 2026-12-19, are rows of their own in Settings.
      el('p', { class: 'home-data-status', role: 'status' }, message),
      how);
  }

  if (homeSlot) renderHome();
  else {
    $('[data-backup]').hidden = false;
    renderBackup();
  }
  // Back to Home from the back/forward cache (home.js redraws the dashboard the same way): a workout finished or a
  // backup made meanwhile changes the data safety lines. A restore waiting for Restore or Cancel is left as it is.
  // The food part is read once every script has run (nutrition-storage.js loads after this file), and again when
  // Home comes back into view, so it is ready before Download is tapped.
  document.addEventListener('DOMContentLoaded', readFood);
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') readFood(); });
  // A click into this window (from another one where food was logged) reads before the click lands.
  window.addEventListener('focus', readFood);
  // Water added on Home's Nutrition card (home-nutrition.js, 2026-12-04): the part read before is stale.
  window.addEventListener('nutrition-data-changed', readFood);
  window.addEventListener('pageshow', event => {
    if (event.persisted) readFood();
    if (!event.persisted || pending) return;
    askedToKeep = storage.askToKeep();
    if (homeSlot) renderHome('');
    else renderBackup(dataPanel.querySelector('.home-data-status')?.textContent ?? '');
  });

  window.addEventListener('storage', event => {
    if (storage.isWorkoutChange(event)) {
      // A workout finished or a weigh-in added or deleted in another tab counts for the backup reminder (review 2, C4).
      updateReminder();
      // A backup read before another tab changed the data is read again, so its counts stay right.
      if (pending) {
        pending = null;
        renderBackup('Your data changed in another tab. Choose the file again to restore it.');
      }
    }
  });
})();
