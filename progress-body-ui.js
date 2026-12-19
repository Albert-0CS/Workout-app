// The Body section of the Progress tab (history.html?view=body, moved from the Nutrition tab on 2026-12-09): the helpers
// nutrition-progress.js and nutrition-photos.js used from nutrition.js, given here as the same frozen window.foodTab, so
// those two files run unchanged against the same stored data. The bottom sheet, the toast with Undo, the one-write-at-a-
// time guard and the fields work as on the Nutrition tab, and use the same classes (copied into progress-body.css).
// Every name and typed text goes on screen with textContent, never parsed as markup (D31).
(() => {
  'use strict';

  const $ = selector => document.querySelector(selector);
  const sheet = $('[data-sheet]');
  const body = $('[data-sheet-body]');
  const toastBox = $('[data-toast]');
  const toastText = $('[data-toast-text]');
  const undoButton = $('[data-undo]');
  if (!sheet || !body || !toastBox || !toastText || !undoButton) return;

  // h('button', { class, text, onclick, ... }, ...children), as nutrition.js builds elements. A style given as text is
  // set through the element's style object (a style attribute would be refused by the page's Content Security Policy).
  function h(tag, attrs = {}, ...children) {
    const node = document.createElement(tag);
    for (const [key, value] of Object.entries(attrs)) {
      if (value === null || value === undefined || value === false) continue;
      if (key === 'class') node.className = value;
      else if (key === 'text') node.textContent = value;
      else if (key === 'value') node.value = value;
      else if (key === 'style') node.style.cssText = String(value);
      else if (key.startsWith('on')) node.addEventListener(key.slice(2), value);
      else node.setAttribute(key, value === true ? '' : String(value));
    }
    for (const child of children.flat(Infinity)) if (child !== null && child !== undefined && child !== false) node.append(child);
    return node;
  }
  const put = (node, ...kids) => node.replaceChildren(...kids.flat(Infinity).filter(kid => kid !== null && kid !== undefined && kid !== false));
  const newId = () => (crypto.randomUUID ? crypto.randomUUID() : `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`);
  const nowIso = () => new Date().toISOString();
  const unitNow = () => { try { return window.workoutStorage?.readUnit() === 'kg' ? 'kg' : 'lb'; } catch { return 'lb'; } };
  const weighIns = () => { try { return window.workoutStorage?.readBodyweight() ?? []; } catch { return []; } };

  // ---------- toast with Undo ----------
  // Stays rendered as a live region (only its text changes, so it is spoken). While a dialog is open (the sheet, the
  // photo view) it moves inside it, so its message and Undo can be seen and tapped there.
  let undoAction = null;
  let toastTimer = 0;
  let leaveTimer = 0;
  function placeToast() {
    const open = [sheet, ...document.querySelectorAll('dialog')].find(dialog => dialog.open);
    const home = open || document.body;
    if (toastBox.parentElement !== home) home.append(toastBox);
  }
  function clearToast() {
    clearTimeout(leaveTimer);
    toastBox.classList.remove('is-leaving');
    toastBox.setAttribute('data-empty', '');
    toastText.textContent = '';
    undoButton.hidden = true;
    undoAction = null;
  }
  // Its time up, the message leaves with the app's short exit (.is-leaving in styles.css), as on the Nutrition tab.
  function toastTimeUp() {
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) { clearToast(); return; }
    toastBox.classList.add('is-leaving');
    leaveTimer = setTimeout(clearToast, 140);
  }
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
      toast('That could not be undone. Try again.', run);
    }
  });
  const saveFailed = () => toast('That could not be saved. Try again.');

  // ---------- the sheet ----------
  // Typed into a form since the sheet opened: a backdrop tap or Escape then keeps it open.
  let dirty = false;
  // The control that opened the sheet gets focus back when it closes (Safari never focuses a tapped button, so the
  // browser alone would leave focus on the page; showcase review item 4).
  let opener = null;
  // The control last tapped, for a browser that does not focus a tapped button.
  let lastPressed = null;
  document.addEventListener('click', event => {
    const node = event.target?.closest?.('button, a[href]');
    if (node && !sheet.contains(node)) lastPressed = { node, at: Date.now() };
  }, true);
  body.addEventListener('input', () => { dirty = true; });
  // The sheet opens and closes through sheet-motion.js; without it, as any dialog (as nutrition.js).
  const SM = window.sheetMotion;
  let leftAt = 0;   // when the sheet was last told to close: the taps ignored after that count from here
  const closeSheet = options => { leftAt = Date.now(); return SM ? SM.close(sheet, options) : Promise.resolve(sheet.close()).then(() => true); };
  const mayClose = () => {
    if (dirty) keepTyping();
    return !dirty;
  };
  const keepTyping = () => toast('Not saved yet. Use Back or Done to leave without saving.');
  sheet.addEventListener('click', event => {
    if (event.target !== sheet) return;
    if (dirty) keepTyping();
    else closeSheet();
  });
  sheet.addEventListener('cancel', event => {
    if (!dirty) return;
    event.preventDefault();
    keepTyping();
  });
  // A Save redraws the Body cards after the sheet closes, so the opener is replaced by a new button with the same data-
  // name: focus follows it there (for a few seconds), never falling to the page.
  let refocus = null;
  const selectorOf = node => {
    const [key] = Object.keys(node?.dataset ?? {});
    if (!key) return null;
    const name = key.replace(/[A-Z]/g, c => '-' + c.toLowerCase());
    return `[data-${name}${node.dataset[key] ? `="${CSS.escape(node.dataset[key])}"` : ''}]`;
  };
  // A double tap on Save never lands on what is under the closed sheet (as on the Nutrition tab): a real tap is ignored for
  // about a third of a second after the sheet closes. Taps made by script are never held.
  let quietUntil = 0;
  document.addEventListener('click', event => {
    if (!event.isTrusted || Date.now() >= quietUntil) return;
    event.preventDefault();
    event.stopImmediatePropagation();
  }, true);
  document.addEventListener('mousedown', event => { if (event.isTrusted && Date.now() < quietUntil) event.preventDefault(); }, true);
  sheet.addEventListener('close', () => {
    dirty = false;
    placeToast();
    quietUntil = (Date.now() - leftAt < 1000 ? leftAt : Date.now()) + 350;
    const back = opener;
    opener = null;
    if (!back) return;
    if (back.isConnected) back.focus({ preventScroll: true });
    const selector = selectorOf(back);
    refocus = selector ? { selector, until: Date.now() + 4000 } : null;
  });
  const progressBox = $('[data-progress]');
  if (progressBox && 'MutationObserver' in window) {
    new MutationObserver(() => {
      if (!refocus) return;
      if (Date.now() > refocus.until) { refocus = null; return; }
      const active = document.activeElement;
      if (active && active !== document.body && active.isConnected) return;
      const again = progressBox.querySelector(refocus.selector);
      if (again) { again.focus({ preventScroll: true }); refocus = null; }
    }).observe(progressBox, { childList: true, subtree: true });
  }

  // The on-screen keyboard: the sheet is lifted above it, so the Save button stays in sight.
  const viewport = window.visualViewport;
  function fitKeyboard() {
    if (!viewport) return;
    const keyboard = Math.max(0, Math.round(window.innerHeight - viewport.height - viewport.offsetTop));
    document.documentElement.style.setProperty('--keyboard', `${keyboard}px`);
    document.documentElement.style.setProperty('--view-height', `${Math.round(viewport.height)}px`);
  }
  viewport?.addEventListener('resize', fitKeyboard);
  viewport?.addEventListener('scroll', fitKeyboard);

  // The sticky action row can grow: the sheet's scroll padding follows its real height.
  const rowWatch = 'ResizeObserver' in window ? new ResizeObserver(entries => {
    const row = entries[0]?.target;
    if (!row?.isConnected) return;
    sheet.style.scrollPaddingBottom = `${Math.ceil(row.getBoundingClientRect().height) + 16}px`;
    const active = document.activeElement;
    if (active?.matches?.('input') && body.contains(active) && active.getBoundingClientRect().bottom > row.getBoundingClientRect().top) active.scrollIntoView({ block: 'nearest' });
  }) : null;
  // Opens the sheet on a new view. When it was already open, focus moves to the new heading, so it never drops to the
  // page behind (the first opening focuses Done or Back, so the keyboard stays shut).
  function show(...nodes) {
    const wasOpen = sheet.open;
    put(body, nodes);
    // Another view in the open sheet slides in under its header; the action row stays.
    SM?.turn?.(sheet, body.querySelector('#sheet-title')?.textContent ?? '', [...body.children].filter(node => !node.matches('.sheet-top, .sheet-actions')));
    rowWatch?.disconnect();
    const row = body.querySelector('.sheet-actions');
    if (row) rowWatch?.observe(row); else sheet.style.scrollPaddingBottom = '';
    body.scrollTop = 0;
    sheet.scrollTop = 0;
    if (!wasOpen) {
      clearTimeout(toastTimer);
      clearToast();
      const active = document.activeElement;
      const tapped = lastPressed && Date.now() - lastPressed.at < 1000 ? lastPressed.node : null;
      // The control just tapped first (a tap may leave focus on a field it did not move), else what has focus.
      opener = tapped ?? (active && active !== document.body && !sheet.contains(active) ? active : null);
      if (SM) SM.open(sheet, { guard: mayClose }); else sheet.showModal();
      placeToast();
    } else {
      SM?.open(sheet, { guard: mayClose });   // on its way out: a new view brings it back
      body.querySelector('#sheet-title')?.focus({ preventScroll: true });
    }
  }
  // Starts a sheet: forgets earlier typing.
  function begin() { dirty = false; }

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
  const actions = (...buttons) => h('div', { class: 'sheet-actions' }, buttons);
  const action = (text, data, run, extra = '') => h('button', { class: `button ${extra || 'button-primary big'}`, type: 'button', text, [data]: true, 'data-action': true, onclick: () => once(run) });

  // The sheet's heading, with Back (to the previous view) or Done. line: a line under the title (Body's sheets save
  // for the date in their own fields, so none by default).
  function top(title, back, line = null) {
    return h('div', { class: 'sheet-top' },
      h('div', {}, h('h2', { id: 'sheet-title', tabindex: '-1', text: title }), line ? h('p', { text: line }) : null),
      back ? h('button', { class: 'button button-quiet', type: 'button', text: 'Back', autofocus: true, onclick: () => { dirty = false; back(); } })
        : h('button', { class: 'button button-quiet', type: 'button', text: 'Done', autofocus: true, onclick: () => closeSheet() }));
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

  // A labelled choice: buttons with aria-pressed, redrawn in place (so a tap never scrolls the sheet).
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

  // A database another window updated (it closed this page's connection): say so in the Body section, where the cards are.
  window.nutritionStorage?.onUpdate?.(() => {
    if (SM) SM.closeNow(sheet); else if (sheet.open) sheet.close();
    const box = $('[data-progress]');
    if (box) put(box, h('p', { class: 'food-message', role: 'status', text: 'The app was updated in another window. Reload to continue.' }));
  });

  // Only what nutrition-progress.js and nutrition-photos.js use (the same names nutrition.js gave them). refreshDay:
  // there is no day screen here.
  window.foodTab = Object.freeze({
    h, put, nowIso, toast, saveFailed, placeToast, show, begin, top, actions, action, field, numberInput, choice, unitNow, weighIns,
    closeSheet, refreshDay: () => {},
  });
})();
