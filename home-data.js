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

  function download() {
    let data;
    try {
      data = storage.exportAll();
    } catch {
      return renderBackup('Your data could not be read from this browser, so no backup was made.');
    }
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
    const link = el('a', { href: URL.createObjectURL(blob), download: storage.backupName() });
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(link.href), 10000);
    storage.markExported();
    renderBackup(`Downloaded ${storage.backupName()}: ${count(data.workouts.length, 'workout')}${data.program ? ', your program' : ''}` +
      `${data.bodyweight.length ? `, ${count(data.bodyweight.length, 'weigh-in')}` : ''}. Keep it somewhere other than this phone.`);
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
    pending = read;
    renderBackup();
    dataPanel.querySelector('.home-data-confirm')?.focus();
  }

  async function restore(useProgram) {
    const { backup } = pending;
    try {
      const done = await storage.restoreBackup(backup, { useProgram });
      pending = null;
      askedToKeep = storage.askToKeep();
      const parts = [done.workouts ? count(done.workouts, 'workout') : null, done.weighIns ? count(done.weighIns, 'weigh-in') : null,
        done.program ? 'the program' : null].filter(Boolean);
      const skipped = done.skipped ? ` ${count(done.skipped, 'workout')} you deleted ${done.skipped === 1 ? 'was' : 'were'} left out.` : '';
      const deletions = done.deletions ? ` ${count(done.deletions, 'deleted workout')} ${done.deletions === 1 ? 'is' : 'are'} now noted here, so an older backup won't bring ${done.deletions === 1 ? 'it' : 'them'} back.` : '';
      renderBackup((parts.length ? `Restored ${parts.join(', ').replace(/, ([^,]*)$/, ' and $1')}. Nothing in this browser was deleted.`
        : 'Nothing new to add. Everything in the file is already here.') + skipped + deletions);
      changed();
      renderBodyweight();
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
    lines.push('Restoring adds what this browser doesn\'t have yet. Nothing here is deleted.');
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
  function reminderLine() {
    const due = storage.backupReminder({ lastExport: storage.readLastExport(), workouts: savedWorkouts() });
    if (!due) return null;
    return el('p', { class: 'home-data-note home-data-reminder', 'data-backup-reminder': due.reason },
      due.reason === 'never' ? 'There\'s no backup from this device on record yet.' : `Your last backup is ${due.days} days old, and you've trained since.`);
  }
  function sizeLine() {
    const size = storage.storageUsed();
    if (size === null) return null;
    return el('p', { class: 'home-data-note', 'data-backup-size': '' }, `Your data takes up ${storage.sizeText(size)} of the roughly 5 MB a browser allows.`);
  }

  function renderBackup(message = '') {
    const input = el('input', { type: 'file', accept: '.json,application/json', hidden: true, 'data-backup-file': '',
      onchange: event => { choose(event.target.files?.[0]); event.target.value = ''; } });
    dataPanel.replaceChildren(
      el('p', { class: 'home-data-note' }, 'Your workouts are saved only in this browser, and a browser can clear them. Download a backup now and then, and keep the file somewhere safe.'),
      ...[keepLine(), reminderLine(), sizeLine()].filter(Boolean),
      el('div', { class: 'home-data-actions' },
        el('button', { class: 'button button-primary', type: 'button', 'data-backup-download': '', onclick: download }, 'Download backup'),
        el('button', { class: 'button', type: 'button', 'data-backup-restore': '', disabled: Boolean(pending), onclick: () => input.click() }, 'Restore from file'),
        input),
      ...(pending ? [confirmBlock()] : []),
      el('p', { class: 'home-data-status', role: 'status' }, message));
  }

  // ---------- the coach (built 2026-11-28) ----------
  // Off unless turned on here. Its switch and its log stay in this browser and are not in a backup.
  const coachPanel = $('[data-coach-panel]');
  function downloadCoachLog() {
    const records = storage.readCoachLog();
    const blob = new Blob([JSON.stringify({ app: 'workout-optimizer', kind: 'coach-log', exportedAt: new Date().toISOString(), records }, null, 2)], { type: 'application/json' });
    const link = el('a', { href: URL.createObjectURL(blob), download: storage.coachLogName() });
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(link.href), 10000);
    renderCoach(`Downloaded ${storage.coachLogName()}: ${count(records.length, 'card')}.`);
  }
  function renderCoach(message = '') {
    const { on } = storage.readCoach();
    const logged = storage.readCoachLog().length;
    const choice = (value, label, detail) => el('label', { class: 'home-data-check' },
      el('input', { type: 'radio', name: 'coach-mode', value, checked: on === (value === 'on'), 'data-focus': `coach-${value}`,
        onchange: () => {
          const saved = storage.setCoach(value === 'on');
          renderCoach(!saved ? 'The setting could not be saved in this browser.' : value === 'on' ? 'Coach on. It takes effect from the next workout you start.' : 'Coach off. Every target comes from the rules.');
          coachPanel.querySelector(`[data-focus="coach-${value}"]`)?.focus();
        } }),
      el('span', {}, el('strong', {}, label), ` ${detail}`));
    coachPanel.replaceChildren(
      el('fieldset', { class: 'coach-modes' }, el('legend', {}, 'Coaching'),
        choice('off', 'Off.', 'The progression rules set every target.'),
        choice('on', 'On-device coach.', 'It looks at how your last sessions went, on this device.')),
      el('div', { class: 'coach-notice home-data-note' },
        el('p', {}, 'By itself, the coach can only change a target in three ways: one step lighter, one more rep at the same weight, or one step heavier early when every set was easy. Each change says why, with a button to use the rule\'s target instead.'),
        el('p', {}, 'A back-off, a swap or a wider rep range it only asks about. Nothing is sent anywhere.')),
      el('div', { class: 'home-data-actions' },
        el('button', { class: 'button', type: 'button', 'data-coach-export': '', disabled: !logged, onclick: downloadCoachLog }, 'Export coach log'),
        el('span', { class: 'home-data-note' }, logged ? `${count(logged, 'card')} logged, newest 500 kept.` : 'No cards logged yet.')),
      el('p', { class: 'home-data-status', role: 'status' }, message));
  }

  weightSection.hidden = false;
  $('[data-backup]').hidden = false;
  $('[data-coach]').hidden = false;
  renderBodyweight();
  renderBackup();
  renderCoach();
  // Back to Home from the back/forward cache (home.js redraws the dashboard the same way): a workout finished or a
  // backup made meanwhile changes the data safety lines. A restore waiting for Restore or Cancel is left as it is.
  window.addEventListener('pageshow', event => {
    if (!event.persisted || pending) return;
    askedToKeep = storage.askToKeep();
    renderBackup(dataPanel.querySelector('.home-data-status')?.textContent ?? '');
  });
  window.addEventListener('storage', event => {
    if (!storage.isCoachChange(event) && event.key !== 'workout-optimizer:coach-log') return;
    const focus = coachPanel.contains(document.activeElement) ? document.activeElement.dataset.focus : null;
    renderCoach(coachPanel.querySelector('[role="status"]')?.textContent ?? '');
    if (focus) coachPanel.querySelector(`[data-focus="${focus}"]`)?.focus();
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
      }
      // A backup read before another tab changed the data is read again, so its counts stay right.
      if (pending) {
        pending = null;
        renderBackup('Your data changed in another tab. Choose the file again to restore it.');
      }
    }
  });
})();
