// Tests for motion.js (springs, throws, the soft edge, the finger's speed) and for what sheet-motion.js promises the pages:
// a sheet always closes, once, and a save's close can't be taken back (UX run U3, 2026-12-19).
// Run: node tools/test-motion.cjs
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const root = path.join(__dirname, '..');
const M = require('../motion.js');
const tests = [];
const test = (name, run) => tests.push([name, run]);
const near = (actual, wanted, by, why) => assert.ok(Math.abs(actual - wanted) <= by, `${why ?? ''} ${actual} is not within ${by} of ${wanted}`);

// A clock the tests turn by hand: frames every 16 ms, timers in order.
function clock() {
  let time = 0, id = 0, frames = [], timers = [];
  return {
    now: () => time,
    frame: run => { frames.push(run); },
    later: (run, ms) => { timers.push({ id: ++id, at: time + ms, run }); return id; },
    forget: gone => { timers = timers.filter(timer => timer.id !== gone); },
    get timers() { return timers.length; },
    go(ms, { draw = true } = {}) {
      const end = time + ms;
      while (time < end) {
        time = Math.min(end, time + 16);
        for (const timer of timers.filter(timer => timer.at <= time)) { timers = timers.filter(other => other !== timer); timer.run(); }
        if (draw) { const due = frames; frames = []; due.forEach(run => run()); }
      }
    },
  };
}

test('a spring starts where it is, at the speed it is given', () => {
  for (const damping of [1, .8, .5]) {
    const spring = { from: 120, to: 0, velocity: 900, damping, response: .3 };
    near(M.springAt(spring, 0).value, 120, 1e-9);
    near(M.springAt(spring, 0).velocity, 900, 1e-6);
    near((M.springAt(spring, 1e-5).value - 120) / 1e-5, 900, 2, 'its first step follows the speed');
    for (const t of [.05, .2]) near(M.springAt(spring, t).velocity, (M.springAt(spring, t + 1e-6).value - M.springAt(spring, t - 1e-6).value) / 2e-6, .1, 'speed is the slope');
  }
});
test('it comes to rest; damping 1 never passes its place, .8 does a little', () => {
  const run = damping => Array.from({ length: 200 }, (_, i) => M.springAt({ from: 600, to: 0, damping, response: .3 }, i / 100).value);
  near(run(1).at(-1), 0, .001); near(run(.8).at(-1), 0, .001);
  assert.ok(Math.min(...run(1)) >= 0);
  assert.ok(Math.min(...run(.8)) < 0 && Math.min(...run(.8)) > -12);
});
test('a throw goes on as scrolling does, and decides between close and stay', () => {
  near(M.project(1000), 499, .01); near(M.project(-1000), -499, .01); assert.equal(M.project(0), 0);
  assert.equal(M.landsPast(40, 0, 500), false); assert.equal(M.landsPast(260, 0, 500), true);
  assert.equal(M.landsPast(40, 900, 500), true, 'a short flick closes');
  assert.equal(M.landsPast(300, -900, 500), false, 'thrown back up, it stays');
});
test('the soft edge gives less and less, the same both ways, and never past its limit', () => {
  assert.equal(M.rubberband(0, 120), 0);
  near(M.rubberband(-50, 120), -M.rubberband(50, 120), 1e-9);
  assert.ok(M.rubberband(50, 120) < 50 && M.rubberband(1e6, 120) < 120);
  assert.ok(M.rubberband(20, 120) - M.rubberband(10, 120) > M.rubberband(110, 120) - M.rubberband(100, 120));
});
test('the finger\'s speed is that of its last 100 ms; a finger that stopped has none', () => {
  const speed = M.tracker();
  assert.equal(speed.velocity(0), 0);
  for (let t = 0; t <= 200; t += 10) speed.add(t < 100 ? 0 : t - 100, t);
  near(speed.velocity(200), 1000, 1);
  assert.equal(speed.velocity(400), 0);
  speed.clear(); speed.add(0, 0); speed.add(40, 0);
  assert.ok(Number.isFinite(speed.velocity(0)));
});
test('aimed again in mid-flight it goes on from the same place at the same speed', () => {
  const c = clock(); const seen = []; let ended = 0;
  const y = M.mover({ value: 500, onUpdate: value => seen.push(value), ...c });
  y.aim(0, { done: () => ended++ });
  c.go(64);
  const value = y.value, velocity = y.velocity;
  assert.ok(velocity < 0);
  y.aim(500, { damping: .8 });
  near(y.value, value, .01); near(y.velocity, velocity, 1);
  c.go(1200);
  assert.equal(y.value, 500); assert.equal(ended, 0, 'the first aim never says it arrived'); assert.equal(c.timers, 0);
  for (let i = 1; i < seen.length; i++) assert.ok(Math.abs(seen[i] - seen[i - 1]) < 140, 'no jump');
});
test('stopped, what it says and what was drawn agree', () => {
  const c = clock(); let drawn = null;
  const y = M.mover({ value: 500, onUpdate: value => { drawn = value; }, ...c });
  y.aim(0); c.go(48); y.stop(); assert.equal(drawn, y.value); assert.equal(y.moving, false);
  c.go(500); assert.equal(drawn, y.value);
});
test('it arrives even when no frame is drawn, and done runs once', () => {
  const c = clock(); let ended = 0;
  const y = M.mover({ value: 0, onUpdate() {}, ...c });
  y.aim(300, { limit: 500, done: () => ended++ });
  c.go(600, { draw: false });
  assert.deepEqual([y.value, ended], [300, 1]); c.go(600); assert.equal(ended, 1);
});
test('reduced motion: a 200 ms fade', () => {
  const c = clock(); let at = null;
  const alpha = M.mover({ value: 0, onUpdate() {}, ...c });
  alpha.aim(1, { reduced: true, done: () => { at = c.now(); } });
  c.go(96); near(alpha.value, .48, .05); c.go(300); near(at, 200, 16);
});

// ---------- sheet-motion.js with a stand-in page ----------
function page({ wide = false, reduced = false, height = 400, broken = false, styles = true } = {}) {
  const c = clock();
  const target = () => {
    const heard = [];
    return {
      addEventListener: (type, run, capture) => heard.push({ type, run, capture: capture === true }),
      fire(type, extra = {}) {
        let stopped = false;
        const event = { type, target: this, cancelable: true, defaultPrevented: false, isPrimary: true, button: 0, pointerId: 1, clientX: 100, detail: 1, timeStamp: c.now(),
          preventDefault() { this.defaultPrevented = true; }, stopImmediatePropagation() { stopped = true; }, ...extra };
        for (const item of heard.filter(item => item.type === type).sort((a, b) => b.capture - a.capture)) if (!stopped) item.run(event);
        return event;
      },
    };
  };
  const window = Object.assign(target(), { innerWidth: wide ? 900 : 375, innerHeight: 800, console: { warn() {} }, Element: Object,
    matchMedia: query => ({ matches: query.includes('reduced-motion') ? reduced : !wide }),
    performance: { now: c.now }, requestAnimationFrame: c.frame, setTimeout: c.later, clearTimeout: c.forget, Event: class { constructor(type) { this.type = type; } },
    getComputedStyle: () => ({ getPropertyValue: name => (name === '--sheet-motion' && styles ? ' 1' : '') }) });
  window.document = Object.assign(target(), { visibilityState: 'visible' });
  window.window = window;
  vm.createContext(window);
  for (const file of ['motion.js', 'sheet-motion.js']) vm.runInContext(fs.readFileSync(path.join(root, file), 'utf8'), window, { filename: file });
  const dialog = () => {
    const classes = new Set(), props = {};
    const node = Object.assign(target(), {
      open: false, isConnected: true, closes: 0, scrollTop: 0, classes,
      classList: { add: name => classes.add(name), remove: name => classes.delete(name), contains: name => classes.has(name), toggle: (name, on) => { if (on) classes.add(name); else classes.delete(name); } },
      style: { transform: '', opacity: '', setProperty: (key, value) => { props[key] = value; }, removeProperty: key => { delete props[key]; } }, props,
      getBoundingClientRect() { if (broken) throw new Error('no box'); return { top: 800 - height + this.y }; },
      contains: other => other?.home === node,
      setPointerCapture() {}, releasePointerCapture() {},
      closest: selector => (selector.includes('.sheet-top') ? {} : null),
      dispatchEvent(event) { this.fire(event.type, { isTrusted: false }); },
      showModal() { this.open = true; },
      close() { assert.ok(this.open, 'close() on a closed dialog'); this.open = false; this.closes++; },
    });
    return Object.defineProperty(node, 'y', { get() { return Number(/, (-?[\d.]+)px, 0\)/.exec(this.style.transform)?.[1] ?? 0); } });
  };
  const drag = (sheet, steps, { end = 'pointerup', from = 420 } = {}) => {
    sheet.fire('pointerdown', { clientY: from });
    let y = from;
    for (const by of steps) { c.go(16); y += by; sheet.fire('pointermove', { clientY: y }); }
    if (end) sheet.fire(end, { clientY: y });
  };
  return { c, window, SM: window.sheetMotion, dialog, drag };
}
const opened = (p, options) => { const sheet = p.dialog(); p.SM.open(sheet, options); p.c.go(1000); return sheet; };
const atRest = sheet => { assert.deepEqual([sheet.style.transform, sheet.style.opacity, sheet.props['--sheet-dim'], sheet.classes.has('sheet-moving'), sheet.classes.has('sheet-leaving')], ['', '', undefined, false, false]); };

test('a sheet opens at once, below the edge, and comes to rest in its place', () => {
  const p = page(); const sheet = p.dialog();
  p.SM.open(sheet);
  assert.deepEqual([sheet.open, sheet.y], [true, 400]);
  p.c.go(1000); atRest(sheet);
});
test('another view slides in: forward from the right, Back from the left; the first one and a redraw stay still', () => {
  const p = page(); const sheet = p.dialog();
  const turn = name => { const node = p.dialog(); p.SM.turn(sheet, name, [node]); return node.classes.has('swap-in') ? node.props['--swap-from'] : null; };
  assert.equal(turn('Add food'), null); p.SM.open(sheet); p.c.go(1000);
  assert.deepEqual(['Rice', 'Rice', 'Edit', 'Rice', 'Add food', 'Rice'].map(turn), ['16px', null, '16px', '-16px', '-16px', '16px']);
  p.SM.closeNow(sheet); assert.equal(turn('Rice'), null, 'opened again: it starts over');
});
test('closeSheet leaves first, closes once, and the promise comes after the close', async () => {
  const p = page(); const sheet = opened(p);
  let told = null;
  const gone = p.SM.close(sheet).then(value => { told = [value, sheet.open]; });
  p.SM.close(sheet);   // asked twice
  p.c.go(64); assert.ok(sheet.open && sheet.y > 0 && p.SM.leaving(sheet));
  p.c.go(400); await gone;
  assert.deepEqual([told, sheet.closes], [[true, false], 1]); atRest(sheet);
});
test('while it leaves, a second tap on Save does nothing', () => {
  const p = page(); const sheet = opened(p); let saves = 0;
  sheet.addEventListener('click', () => saves++);
  sheet.fire('click'); p.SM.close(sheet, { final: true }); sheet.fire('click'); sheet.fire('click', { detail: 0 });
  assert.equal(saves, 1);
});
test('it closes at once when it cannot move: a wide window, a hidden page, no stylesheet, an error', async () => {
  for (const kind of ['wide', 'hidden', 'unstyled', 'broken']) {
    const p = page({ wide: kind === 'wide', broken: kind === 'broken', styles: kind !== 'unstyled' }); const sheet = p.dialog();
    p.SM.open(sheet); assert.ok(sheet.open, kind);
    if (kind === 'unstyled') assert.deepEqual([sheet.y, sheet.classes.has('sheet-moves')], [0, false], 'it steps aside');
    if (kind === 'hidden') p.window.document.visibilityState = 'hidden';
    const closed = p.SM.close(sheet);
    assert.equal(sheet.open, false, kind); assert.equal(await closed, true); assert.equal(sheet.closes, 1);
  }
});
test('with no frames drawn it still closes', () => {
  const p = page(); const sheet = opened(p); p.SM.close(sheet); p.c.go(600, { draw: false }); assert.equal(sheet.open, false);
});
test('a slow short drag follows the finger and returns; a flick closes', () => {
  const p = page(); const sheet = opened(p);
  p.drag(sheet, [20, 20, 20], { end: null }); assert.equal(sheet.y, 50, 'the finger\'s way less the 10 px threshold'); assert.ok(p.SM.held(sheet));
  p.c.go(200); sheet.fire('pointerup', { clientY: 480 }); assert.equal(p.SM.held(sheet), false); p.c.go(1000); assert.ok(sheet.open); atRest(sheet);
  p.drag(sheet, [20, 40, 40]); p.c.go(500); assert.equal(sheet.open, false);
});
test('pulled up it stretches, never more than 120 px', () => {
  const p = page(); const sheet = opened(p); p.drag(sheet, [-200, -150], { end: null }); assert.ok(sheet.y < -20 && sheet.y > -120);
});
test('unsaved typing: the drag asks the guard and the sheet springs back; Escape asks it too', () => {
  const p = page(); let asked = 0; const sheet = opened(p, { guard: () => { asked++; return false; } });
  p.drag(sheet, [60, 80, 80]); p.c.go(1000); assert.ok(sheet.open); assert.equal(asked, 1); atRest(sheet);
  sheet.fire('cancel'); p.c.go(1000); assert.deepEqual([sheet.open, asked], [true, 2]);
});
test('a guard that closes the sheet itself, then gives true: one close, at the finger\'s speed', () => {
  for (const wide of [false, true]) {
    const p = page(); const sheet = p.dialog(); let asked = 0;
    p.SM.open(sheet, { guard: () => { asked++; if (wide) p.SM.closeNow(sheet); else p.SM.close(sheet); return true; } }); p.c.go(1000);
    p.drag(sheet, [60, 80, 80]); p.c.go(600); assert.deepEqual([sheet.open, sheet.closes, asked], [false, 1, 1]); atRest(sheet);
    p.SM.open(sheet); p.c.go(1000); assert.ok(sheet.open);
  }
});
test('Escape at the key asks once, and the page\'s own handler comes first', () => {
  const p = page(); let asked = 0; const sheet = p.dialog(); let mine = true;
  sheet.addEventListener('keydown', event => { if (mine) event.preventDefault(); });
  p.SM.open(sheet, { guard: () => { asked++; return false; } }); p.c.go(1000);
  sheet.fire('keydown', { key: 'Escape' }); assert.equal(asked, 0); mine = false;
  assert.ok(sheet.fire('keydown', { key: 'Escape' }).defaultPrevented); assert.deepEqual([asked, sheet.open], [1, true]);
});
test('a guard that throws keeps the typing', () => {
  const p = page(); const sheet = opened(p, { guard: () => { throw new Error('x'); } }); p.drag(sheet, [60, 80, 80]); p.c.go(1000); assert.ok(sheet.open);
});
test('touched on its way out, or tapped twice, it goes on leaving; only a finger that moves brings it back', async () => {
  for (const end of ['pointerup', 'pointercancel']) {
    const p = page(); const sheet = opened(p); const going = p.SM.close(sheet); p.c.go(80); const y = sheet.y;
    sheet.fire('pointerdown', { clientY: 700 }); p.c.go(64); near(sheet.y, y, 12, 'it stops under the finger'); assert.ok(p.SM.held(sheet));
    sheet.fire('pointermove', { clientY: 705 }); sheet.fire(end, { clientY: 705 }); p.c.go(600);
    assert.deepEqual([await going, sheet.open, sheet.closes], [true, false, 1]); atRest(sheet);
  }
});
test('caught on its way out it stays, and the promise says so; after a save it can\'t be caught', async () => {
  const p = page(); const sheet = opened(p);
  const first = p.SM.close(sheet); p.c.go(80);
  const y = sheet.y; sheet.fire('pointerdown', { clientY: 700 }); near(sheet.y, y, 1);
  sheet.fire('pointermove', { clientY: 660 }); p.c.go(200); sheet.fire('pointerup', { clientY: 660 });
  assert.equal(await first, false); p.c.go(1000); assert.ok(sheet.open); atRest(sheet);
  const last = p.SM.close(sheet, { final: true }); p.c.go(80); sheet.fire('pointerdown', { clientY: 700 }); p.c.go(500);
  assert.equal(await last, true); assert.equal(sheet.open, false);
});
test('opened again on its way out: it comes back, with no close in between', async () => {
  const p = page(); const sheet = opened(p); const going = p.SM.close(sheet); p.c.go(60); p.SM.open(sheet);
  assert.equal(await going, false); p.c.go(1000); assert.deepEqual([sheet.open, sheet.closes], [true, 0]); atRest(sheet);
});
test('a drag the browser takes away, a hidden page and a turned phone leave nothing half way', () => {
  const p = page(); const sheet = opened(p);
  p.drag(sheet, [200, 100], { end: 'pointercancel' }); p.c.go(1000); assert.ok(sheet.open); atRest(sheet);
  p.drag(sheet, [60, 100], { end: null }); p.window.document.fire('visibilitychange'); assert.ok(sheet.open); atRest(sheet);
  p.drag(sheet, [60, 100], { end: null }); p.window.innerWidth = 800; p.window.fire('resize'); atRest(sheet);
  p.SM.close(sheet); p.c.go(40); p.window.document.fire('visibilitychange'); assert.equal(sheet.open, false); atRest(sheet);
});
test('a catch whose end never comes does not leave the sheet stuck', () => {
  const p = page(); const sheet = opened(p); p.SM.close(sheet); p.c.go(80); sheet.fire('pointerdown', { clientY: 700 });
  sheet.fire('pointerdown', { clientY: 10, pointerId: 2 }); p.c.go(1000); assert.ok(!sheet.open && !p.SM.leaving(sheet)); atRest(sheet);
});
test('a direct close() in mid-flight settles the promise and tidies up', async () => {
  const p = page(); const sheet = opened(p); const going = p.SM.close(sheet); p.c.go(40); sheet.close(); sheet.fire('close');
  assert.equal(await going, true); atRest(sheet); p.c.go(600); assert.equal(sheet.closes, 1);
});
test('the close listeners hear it once, at the close: a sheet opened again in that moment is not emptied', async () => {
  const p = page(); const sheet = opened(p); const heard = [];
  sheet.addEventListener('close', () => heard.push(sheet.open));
  const going = p.SM.close(sheet); p.c.go(500); assert.deepEqual(heard, [false]); await going;
  p.SM.open(sheet); sheet.fire('close', { isTrusted: true });   // the browser's own, late
  assert.deepEqual(heard, [false]);
  p.c.go(1000); sheet.close(); sheet.fire('close', { isTrusted: true }); assert.deepEqual(heard, [false, false], 'a direct close() is still heard');
});
test('Escape closes; a second one at once', () => {
  const p = page(); const sheet = opened(p);
  assert.ok(sheet.fire('cancel').defaultPrevented); assert.ok(sheet.open); sheet.fire('cancel'); assert.equal(sheet.open, false);
});
test('a question is not dragged; with the keyboard up the first pull only puts it away', () => {
  const p = page(); const ask = opened(p, { drag: false }); p.drag(ask, [60, 100, 100]); assert.equal(ask.y, 0);
  p.window.visualViewport = { height: 480 }; const sheet = opened(p); let blurs = 0;
  p.window.document.activeElement = { home: sheet, matches: () => true, blur() { blurs++; p.window.visualViewport.height = 800; } };
  p.drag(sheet, [-60, -60]); assert.equal(blurs, 0, 'only a pull down');
  p.drag(sheet, [60, 100, 100]); p.c.go(1000); assert.deepEqual([blurs, sheet.open, sheet.y], [1, true, 0], 'the first pull puts the keyboard away');
  p.drag(sheet, [60, 100, 100]); p.c.go(600); assert.equal(sheet.open, false, 'the next moves the sheet');
});
test('reduced motion: no sliding, a fade each way', () => {
  const p = page({ reduced: true }); const sheet = p.dialog(); p.SM.open(sheet); assert.deepEqual([sheet.y, sheet.style.opacity], [0, '0.000']); p.c.go(400); atRest(sheet);
  p.SM.close(sheet); p.c.go(96); assert.equal(sheet.y, 0); assert.ok(Number(sheet.style.opacity) < .7); p.c.go(300); assert.equal(sheet.open, false);
  p.SM.open(sheet); p.c.go(400); p.SM.close(sheet, { final: true }); assert.equal(sheet.open, false, 'after a save: at once'); atRest(sheet);
});
test('after a save the field lets go of the keyboard at once and the sheet is gone in 150 ms; any other way out keeps its pace', () => {
  const p = page(); const sheet = opened(p); let blurs = 0;
  p.window.document.activeElement = { home: sheet, matches: () => true, blur() { blurs++; } };
  p.SM.close(sheet); assert.equal(blurs, 0); p.c.go(160); assert.ok(sheet.open); p.c.go(200); assert.equal(sheet.open, false);
  p.SM.open(sheet); p.c.go(1000); p.SM.close(sheet, { final: true }); assert.equal(blurs, 1); p.c.go(150); assert.equal(sheet.open, false);
});
test('the rise is nearly there in 0.2 s and never passes its place', () => {
  const p = page(); const sheet = p.dialog(); p.SM.open(sheet); const seen = [];
  for (let i = 0; i < 30; i++) { p.c.go(16); seen.push(sheet.y); }
  assert.ok(seen[11] < 8 && Math.min(...seen) >= 0, String(seen)); atRest(sheet);
  const still = p.dialog(); p.SM.open(still); p.c.go(464, { draw: false }); atRest(still);
});
test('a finger on the header stops a sheet that is moving in; a tap there still counts', () => {
  const p = page(); const sheet = p.dialog(); let taps = 0; sheet.addEventListener('click', () => taps++);
  for (const end of ['pointerup', 'pointercancel']) {
    p.SM.open(sheet); p.c.go(48); sheet.fire('pointerdown', { clientY: 700 }); const y = sheet.y; assert.ok(y > 0);
    p.c.go(200); assert.equal(sheet.y, y); sheet.fire(end, { clientY: 700 }); sheet.fire('click'); p.c.go(600); assert.ok(sheet.open); atRest(sheet);
    p.SM.closeNow(sheet);
  }
  assert.equal(taps, 2);
  p.SM.open(sheet); p.c.go(48); sheet.fire('pointerdown', { clientY: 700 }); sheet.fire('pointermove', { clientY: 700, clientX: 160 }); p.c.go(600); atRest(sheet);
});
test('a fast flick up never shows the page under the sheet', () => {
  const p = page(); const sheet = opened(p); p.drag(sheet, [-50, -50, -60]); let top = 0;
  for (let i = 0; i < 60; i++) { p.c.go(16); top = Math.min(top, sheet.y); } assert.ok(top > -120, String(top)); atRest(sheet);
});
test('a close event the browser never sent does not swallow a later one', () => {
  const p = page(); const sheet = opened(p); let heard = 0; sheet.addEventListener('close', () => heard++);
  p.SM.closeNow(sheet); assert.equal(heard, 1); p.SM.open(sheet); p.c.go(1200); sheet.close(); sheet.fire('close', { isTrusted: true }); assert.equal(heard, 2);
});
test('every page that loads sheet-motion.js has motion.js before it and its styles after the page\'s own', () => {
  for (const file of ['index.html', 'workout.html', 'nutrition.html', 'program.html', 'history.html']) {
    const html = fs.readFileSync(path.join(root, file), 'utf8');
    assert.ok(html.indexOf('src="motion.js"') > 0 && html.indexOf('src="motion.js"') < html.indexOf('src="sheet-motion.js"'), file);
    assert.equal([...html.matchAll(/<link rel="stylesheet" href="([^"]+)"/g)].at(-1)[1], 'sheet-motion.css', file);
  }
});

(async () => {
  for (const [name, run] of tests) { try { await run(); } catch (error) { console.error(`FAIL: ${name}`); throw error; } }
  console.log(`PASS: ${tests.length} motion tests (springs, throws, the soft edge, sheets that always close).`);
})().catch(error => { console.error(error); process.exitCode = 1; });
