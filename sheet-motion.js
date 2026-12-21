// Bottom sheets that move like a thing in your hand (UX run U3, 2026-12-19). Any bottom-sheet <dialog> opts in by opening
// and closing through here: it rises from the bottom edge and leaves the way it came, and can be dragged by its header.
//   open(dialog, { drag, guard })  showModal() at once, then the rise. Already open: stays (a sheet on its way out comes back).
//                    drag: false for a question. guard: called before a drag, Escape or the backdrop closes the sheet;
//                    false keeps it open (something typed is not saved; the guard says so itself). A guard may also call
//                    close() itself before it gives true: the drag's speed is then added to that.
//   close(dialog, { final })       leaves, then calls dialog.close(). Gives a promise: true once it is really closed, false if a
//                    finger or open() brought it back. final: after a save or a delete: a finger can't bring it back, the
//                    keyboard goes with it, and it leaves faster (at once under reduced motion), as the page waits for it.
//   closeNow(dialog) dialog.close() at once, for code that goes on in the same breath (another dialog opens next).
//   dismiss(dialog)  as Escape: asks the guard, then closes.
//   leaving(dialog), settled(dialog)   on its way out now; a promise for when that is decided.
//   held(dialog)     under a finger that drags or stopped it.
// The dialog stays open (modal, `dialog.open`) until it has left, so 'close' listeners, focus return and code that waits for
// 'close' run as before, about 0.2 s later (the listeners have run when the promise or closeNow() comes back). While it leaves, its buttons and fields do nothing.
// It always closes: wider than 559 px, with the page hidden, without sheet-motion.css, or if anything here fails, close() is a
// plain dialog.close().
(function (root) {
  'use strict';

  const M = root.motion;
  const SPRING = { damping: .8, response: .3 };   // Apple's sheet: a throw may settle with a little give
  const RISE = { damping: 1, response: .25, limit: 450 };   // no finger threw it: no bounce
  const FINAL = { damping: .8, response: .2 };    // after a save: the page is waiting
  const THRESHOLD = 10;    // px before a press becomes a drag
  const STRETCH = 120;     // px it can be pulled up past its place, at most
  const FASTEST = 6000;    // px/s
  const doc = root.document;
  const sheets = new Map();
  const matches = query => Boolean(root.matchMedia?.(query).matches);
  const reduced = () => matches('(prefers-reduced-motion: reduce)');
  // sheet-motion.css says it is there (--sheet-motion); without it the dialogs keep their own opening and closing.
  let styled = false;
  let width = null;   // the window's width when the first sheet opened, or when the window last changed size
  const hasStyles = () => styled ||= root.getComputedStyle(doc.documentElement).getPropertyValue('--sheet-motion').trim() === '1';
  const canMove = () => Boolean(M) && doc.visibilityState !== 'hidden' && matches('(max-width: 559.98px)') && hasStyles();
  // The on-screen keyboard (or a page zoomed in): no drag. The first pull puts the keyboard away.
  const keyboardUp = () => Boolean(root.visualViewport) && root.innerHeight - root.visualViewport.height > 80;

  function dropField(s) {
    const field = doc.activeElement;
    if (field && field !== s.dialog && s.dialog.contains(field) && field.matches('input, textarea, select, [contenteditable]')) field.blur();
  }

  function draw(s) {
    const y = s.y.value;
    const alpha = s.alpha.value;
    const still = y === 0 && alpha === 1;
    s.dialog.style.transform = y === 0 ? '' : `translate3d(0, ${y.toFixed(2)}px, 0)`;
    s.dialog.style.opacity = alpha === 1 ? '' : alpha.toFixed(3);
    if (still) s.dialog.style.removeProperty('--sheet-dim');
    else s.dialog.style.setProperty('--sheet-dim', (Math.min(1, Math.max(0, 1 - y / s.way)) * alpha).toFixed(3));
    s.dialog.classList.toggle('sheet-moving', !still);
  }

  // How far down the sheet is out of sight, measured from its place.
  function measure(s) {
    s.way = Math.max(1, root.innerHeight - (s.dialog.getBoundingClientRect().top - s.y.value));
  }

  function letGo(s) {
    const id = s.pointer;
    s.pointer = null;
    s.dragging = false;
    s.held = false;
    if (id !== null) try { s.dialog.releasePointerCapture(id); } catch { /* not held */ }
  }

  // Back in its place, at rest, nothing pending.
  function rest(s) {
    letGo(s);
    s.y.set(0);
    s.alpha.set(1);
  }

  function decide(s, closed) {
    const tell = s.tell;
    s.leaving = false;
    s.final = false;
    s.pending = null;
    s.tell = null;
    s.dialog.classList.remove('sheet-leaving');
    tell?.(closed);
  }

  // The one place a sheet really closes. Close first, tidy after: the sheet never shows in its place for a frame.
  // The browser sends its 'close' event a moment later. A tap in that moment could open the sheet again, and the listeners
  // would then empty the new view; so they are told here, at once, and the browser's own event is held back (attach).
  function finish(s) {
    const was = s.dialog.open;
    try { if (was) { s.dialog.close(); s.owed++; s.owedAt = root.performance.now(); } } finally {
      rest(s);
      decide(s, true);
    }
    if (was) s.dialog.dispatchEvent(new root.Event('close'));
  }

  // Into its place: after opening, a drag that did not close it, or one that brought it back.
  function settle(s, spring, velocity) {
    const was = s.leaving;
    if (reduced()) {
      const part = s.y.value !== 0 ? .6 : s.alpha.value;
      s.y.set(0);
      s.alpha.set(part);
      s.alpha.aim(1, { reduced: true, limit: 400 });
    } else {
      s.alpha.set(1);
      s.y.aim(0, { limit: 900, ...spring, velocity });
    }
    if (was) decide(s, false);
  }

  function leave(s, velocity) {
    if (!s.leaving) {
      s.leaving = true;
      s.pending = new Promise(resolve => { s.tell = resolve; });
      s.dialog.classList.add('sheet-leaving');
    }
    letGo(s);
    measure(s);
    const done = () => finish(s);
    if (reduced()) s.alpha.aim(0, { reduced: true, limit: 400, done });
    else s.y.aim(s.way, { ...(s.final ? FINAL : SPRING), velocity, until: y => y >= s.way, limit: 500, done });
    return s.pending;
  }

  // ---------- the finger ----------
  function inHeader(s, event) {
    if (!s.drag || !(event.target instanceof root.Element)) return false;
    return Boolean(event.target.closest('.sheet-top, .sheet-head, .start-sheet > h2'));
  }
  function down(s, event) {
    s.swallow = false;
    if (!event.isPrimary || event.button !== 0 || !s.dialog.classList.contains('sheet-moves') || !canMove()) return;
    if (s.pointer !== null) release(s);   // a press whose end never came
    const onSheet = event.clientY >= s.dialog.getBoundingClientRect().top;
    const caught = s.leaving && !s.final && s.drag && onSheet;
    if (!caught && (s.leaving || !inHeader(s, event))) return;
    s.pointer = event.pointerId;
    s.startX = event.clientX;
    s.startY = event.clientY;
    s.speed.clear();
    s.speed.add(event.clientY, event.timeStamp);
    if (!caught) {
      // On its way in, or springing back: it stops under the finger. Not yet a drag, so a tap on Done still counts.
      if (s.y.moving) { s.y.stop(); s.held = true; }
      return;
    }
    // Caught on its way out: it stops under the finger at once.
    s.alpha.set(1);
    s.y.stop();
    measure(s);
    grab(s, event, event.clientY, false);
  }
  // from: the finger's height that stands for where the sheet is now.
  function grab(s, event, from, moved) {
    s.y.stop();
    s.alpha.set(1);
    s.dragging = true;
    s.swallow = true;
    s.from = s.y.value;
    s.startY = from;
    s.moved = moved;
    try { s.dialog.setPointerCapture(event.pointerId); } catch { /* the press has just ended */ }
  }
  function move(s, event) {
    if (event.pointerId !== s.pointer) return;
    s.speed.add(event.clientY, event.timeStamp);
    if (!s.dragging) {
      const x = Math.abs(event.clientX - s.startX);
      const y = Math.abs(event.clientY - s.startY);
      if (Math.max(x, y) < THRESHOLD) return;
      if (x > y || keyboardUp()) {
        if (y >= x && event.clientY > s.startY) dropField(s);
        release(s);
        return;
      }
      measure(s);
      grab(s, event, s.startY + Math.sign(event.clientY - s.startY) * THRESHOLD, true);
    }
    const to = s.from + event.clientY - s.startY;
    if (Math.abs(event.clientY - s.startY) >= THRESHOLD) s.moved = true;
    s.y.set(to >= 0 ? to : -M.rubberband(-to, STRETCH));
  }
  // A press that ends without a throw. A leaving sheet that was only touched goes on leaving, so a double tap on its Cancel
  // closes it; any other goes to its place.
  function release(s) {
    const { dragging, held, moved } = s;
    letGo(s);
    if (dragging && s.leaving && !moved) leave(s, 0);
    else if (dragging) settle(s, SPRING, 0);
    else if (held) settle(s, RISE, 0);
  }
  function up(s, event) {
    if (event.pointerId !== s.pointer) return;
    if (!s.dragging || !s.moved) { release(s); return; }
    s.speed.add(event.clientY, event.timeStamp);
    let velocity = Math.max(-FASTEST, Math.min(FASTEST, s.speed.velocity(event.timeStamp)));
    if (s.y.value < 0) velocity *= (1 - Math.abs(s.y.value) / STRETCH) ** 2;   // above its place it moved slower than the finger
    letGo(s);
    if (M.landsPast(s.y.value, velocity, s.way) && (s.leaving || allowed(s))) {
      if (s.dialog.open) leave(s, velocity);   // a guard may have closed it itself
    } else settle(s, SPRING, velocity);
  }
  // The browser took the press away (a call, a system gesture): never a reason to close.
  function lost(s, event) {
    if (event.pointerId === s.pointer) release(s);
  }
  function allowed(s) {
    try { return s.guard ? s.guard() !== false : true; } catch (error) { console.warn(error); return false; }
  }

  function attach(dialog, options) {
    let s = sheets.get(dialog);
    if (!s) {
      for (const old of sheets.keys()) if (!old.isConnected) sheets.delete(old);
      s = { dialog, way: 1, pointer: null, dragging: false, held: false, moved: false, swallow: false, leaving: false, final: false, pending: null, tell: null, owed: 0, owedAt: 0, drag: true, guard: null, speed: M.tracker() };
      s.y = M.mover({ value: 0, onUpdate: () => draw(s) });
      s.alpha = M.mover({ value: 1, onUpdate: () => draw(s) });
      sheets.set(dialog, s);
      // While it leaves, nothing in it answers: a second tap on Save must not save twice. After a drag, its click is not a tap.
      const held = event => {
        if (!s.leaving && !(s.swallow && event.type === 'click' && event.detail > 0)) return;
        event.preventDefault();
        event.stopImmediatePropagation();
        if (event.type === 'keydown' && event.key === 'Escape') finish(s);
      };
      for (const type of ['click', 'submit', 'keydown', 'beforeinput']) dialog.addEventListener(type, held, true);
      dialog.addEventListener('close', event => {
        if (event.target !== dialog || !event.isTrusted || !s.owed) return;
        // Held back only for a moment: an event the browser never sent must not swallow a later close of its own.
        if (root.performance.now() - s.owedAt > 1000) { s.owed = 0; return; }
        s.owed--;
        event.stopImmediatePropagation();
      }, true);
      dialog.addEventListener('dragstart', event => { if (s.pointer !== null) event.preventDefault(); });
      dialog.addEventListener('pointerdown', event => down(s, event));
      dialog.addEventListener('pointermove', event => move(s, event));
      dialog.addEventListener('pointerup', event => up(s, event));
      dialog.addEventListener('pointercancel', event => lost(s, event));
      dialog.addEventListener('lostpointercapture', event => { if (event.target === dialog) lost(s, event); });
      // Escape, Android's back and closedby="any". Already leaving: closes at once. Attached at the first opening, so the
      // page's own listeners have had their say before the second one here.
      dialog.addEventListener('cancel', event => {
        if (event.target !== dialog || !s.leaving) return;
        event.stopImmediatePropagation();
        event.preventDefault();
        finish(s);
      }, true);
      dialog.addEventListener('cancel', event => {
        if (event.target !== dialog || event.defaultPrevented || !event.cancelable) return;
        event.preventDefault();
        dismiss(dialog);
      });
      // Escape is taken at the key: Chrome lets a page refuse only the first cancel, so a second Escape would lose the typing.
      dialog.addEventListener('keydown', event => {
        if (event.key !== 'Escape' || event.defaultPrevented || event.isComposing) return;
        event.preventDefault();
        dismiss(dialog);
      });
      // Closed by anything else (a direct close(), the browser): nothing is left half way.
      dialog.addEventListener('close', event => {
        if (event.target !== dialog || dialog.open) return;
        rest(s);
        decide(s, true);
      });
    }
    if (options) {
      s.drag = options.drag !== false;
      s.guard = options.guard ?? null;
    }
    dialog.classList.toggle('sheet-moves', canMove());
    dialog.classList.toggle('sheet-drags', s.drag);
    return s;
  }

  function open(dialog, options = {}) {
    let s = null;
    try { if (M) s = attach(dialog, options); } catch (error) { console.warn(error); }
    if (dialog.open) {
      width ??= root.innerWidth;
      if (s?.leaving) settle(s, RISE, undefined);
      return;
    }
    if (s) rest(s);
    dialog.showModal();
    width ??= root.innerWidth;   // after showModal: read before it, it costs one more layout on the tap (Chrome)
    if (!s || !canMove()) return;
    try {
      measure(s);
      if (reduced()) s.alpha.set(0); else s.y.set(s.way);
      settle(s, RISE, -s.way * 2 * Math.PI / RISE.response);   // already moving, so it is nearly there at once
    } catch (error) {
      console.warn(error);
      rest(s);
    }
  }

  function close(dialog, { final = false } = {}) {
    if (!dialog.open) return Promise.resolve(true);
    let s = sheets.get(dialog) ?? null;
    try {
      if (s?.leaving && !s.dragging) { s.final ||= final; return s.pending; }
      if (canMove() && !(final && reduced())) {
        s = attach(dialog);
        width ??= root.innerWidth;   // a dialog opened with a plain showModal() is first attached here
        s.final = final;
        if (final) dropField(s);   // the keyboard goes down with the sheet, not after it
        return leave(s);
      }
      if (!canMove()) dialog.classList.remove('sheet-moves');   // the browser's own way out (styles.css), where it has one
    } catch (error) {
      console.warn(error);
    }
    closeNow(dialog);
    return Promise.resolve(true);
  }

  function closeNow(dialog) {
    const s = sheets.get(dialog);
    if (s) finish(s);
    else if (dialog.open) dialog.close();
  }

  function dismiss(dialog) {
    const s = sheets.get(dialog);
    if (s && !s.leaving && !allowed(s)) return Promise.resolve(false);
    return close(dialog);
  }

  const leaving = dialog => Boolean(sheets.get(dialog)?.leaving);
  const held = dialog => { const s = sheets.get(dialog); return Boolean(s?.dragging || s?.held); };
  const settled = dialog => sheets.get(dialog)?.pending ?? Promise.resolve(!dialog.open);

  // The sheet's content became another view, called name: its nodes slide in, from the left when that view was open before
  // in this opening (Back). Called before open(), so the first view of an opening stays still, as does a redraw.
  const views = new WeakMap();
  function turn(dialog, name, nodes) {
    const path = dialog.open ? views.get(dialog) ?? [] : [];
    views.set(dialog, path);
    for (const node of nodes) node.classList.remove('swap-in');
    const last = path.at(-1);
    if (last === name) return;
    const at = path.lastIndexOf(name);
    if (at >= 0) path.length = at + 1; else path.push(name);
    if (last === undefined) return;
    for (const node of nodes) {
      node.style.setProperty('--swap-from', at >= 0 ? '-16px' : '16px');
      node.classList.add('swap-in');
    }
  }

  // The page goes to the background, is left, or comes back, or the phone is turned: nothing stays half way. A sheet that was
  // leaving is closed; any other is in its place.
  const tidy = () => {
    for (const s of sheets.values()) {
      if (s.leaving) finish(s);
      else if (s.pointer !== null || s.y.value !== 0 || s.alpha.value !== 1 || s.y.moving || s.alpha.moving) rest(s);
    }
  };
  if (doc) {
    doc.addEventListener('visibilitychange', tidy);
    root.addEventListener('pagehide', tidy);
    root.addEventListener('pageshow', event => { if (event.persisted) tidy(); });
    // The width is first read when a sheet opens (or at the first resize), never while the page loads: read then, it
    // forces a whole layout before the page is drawn (Feel Run 2, G1). Before a sheet has opened there is nothing to tidy.
    root.addEventListener('resize', () => { const now = root.innerWidth; if (width !== null && now !== width) tidy(); width = now; });
    // The keyboard came up under a drag: the sheet goes back to its place.
    root.visualViewport?.addEventListener('resize', () => {
      if (keyboardUp()) for (const s of sheets.values()) if (s.dragging) release(s);
    });
  }

  root.sheetMotion = Object.freeze({ open, close, closeNow, dismiss, leaving, held, settled, turn });
})(window);
