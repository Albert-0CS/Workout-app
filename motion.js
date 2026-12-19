// Motion that can be caught (UX run U3, 2026-12-19): springs with Apple's two parameters, where a flick is going, the
// soft edge, and the finger's speed. No dependency, no DOM: sheet-motion.js draws with it. Tests: tools/test-motion.cjs.
(function (root) {
  'use strict';

  const FADE_MS = 200;   // under reduced motion every spring is a fade this long

  // Where a spring is t seconds after leaving `from` at `velocity` (px/s) for `to`. damping is the ratio (1: no bounce),
  // response how fast it answers, in seconds. Worked out exactly, so a late frame never makes it jump or blow up.
  function springAt({ from, to, velocity = 0, damping = 1, response = .3 }, t) {
    const x = from - to;
    const w = 2 * Math.PI / response;
    if (damping >= 1) {
      const b = velocity + w * x;
      const fall = Math.exp(-w * t);
      return { value: to + (x + b * t) * fall, velocity: (b - w * (x + b * t)) * fall };
    }
    const wd = w * Math.sqrt(1 - damping * damping);
    const b = (velocity + damping * w * x) / wd;
    const fall = Math.exp(-damping * w * t);
    const cos = Math.cos(wd * t);
    const sin = Math.sin(wd * t);
    return { value: to + fall * (x * cos + b * sin), velocity: fall * ((b * wd - damping * w * x) * cos - (x * wd + damping * w * b) * sin) };
  }

  // How much further a throw at this speed (px/s) travels, as scrolling slows down.
  const project = (velocity, rate = .998) => velocity / 1000 * rate / (1 - rate);

  // Let go `y` px down a way out that is `way` px long: does the throw come to rest past the middle?
  const landsPast = (y, velocity, way) => y + project(velocity) > way / 2;

  // How far something follows a finger that is `overshoot` past its edge: less and less, never more than `dimension`.
  const rubberband = (overshoot, dimension, constant = .55) => overshoot * dimension * constant / (dimension + constant * Math.abs(overshoot));

  // The finger's speed over its last 100 ms, in px/s. A finger that stopped before it lifted has none.
  function tracker(span = 100) {
    let points = [];
    return {
      add(value, time) {
        points.push({ value, time });
        points = points.filter(point => time - point.time <= span);
      },
      velocity(now) {
        const recent = points.filter(point => now - point.time <= span);
        if (recent.length < 2) return 0;
        return (recent.at(-1).value - recent[0].value) / Math.max(now - recent[0].time, 8) * 1000;
      },
      clear() { points = []; },
    };
  }

  // A value that moves. aim() may be called at any moment: it starts from where the value is, at the speed it has unless
  // told another, so nothing jumps. until(value): ends early (a sheet that is off the screen). done runs once, at the end
  // of the last aim only. limit: the longest it may take, kept by a timer, so it ends even when no frame is drawn.
  function mover({ value = 0, onUpdate, now = () => performance.now(), frame = run => requestAnimationFrame(run), later = (run, ms) => setTimeout(run, ms), forget = id => clearTimeout(id) }) {
    let velocity = 0;
    let run = null;
    let ticket = 0;
    const at = time => {
      const t = Math.max(0, time - run.start);
      if (run.reduced) {
        const share = Math.min(1, t / FADE_MS);
        return { value: run.from + (run.to - run.from) * share, velocity: 0, over: share === 1 };
      }
      const state = springAt(run, t / 1000);
      return { ...state, over: Boolean(run.until?.(state.value)) || (Math.abs(state.value - run.to) < .4 && Math.abs(state.velocity) < 12) };
    };
    const end = () => {
      const { to, done, timer } = run;
      forget(timer);
      run = null;
      ticket++;
      value = to;
      velocity = 0;
      onUpdate(value);
      done?.();
    };
    const step = mine => {
      if (mine !== ticket || !run) return;
      const state = at(now());
      if (state.over) { end(); return; }
      value = state.value;
      velocity = state.velocity;
      onUpdate(value);
      frame(() => step(mine));
    };
    const stop = () => {
      if (!run) return;
      const state = at(now());
      forget(run.timer);
      run = null;
      ticket++;
      value = state.value;
      velocity = state.velocity;
      onUpdate(value);
    };
    return {
      aim(to, { velocity: given, damping = 1, response = .3, reduced = false, until = null, limit = 1000, done = null } = {}) {
        stop();
        const mine = ++ticket;
        run = { from: value, to, velocity: given ?? velocity, damping, response, reduced, until, done, start: now() };
        run.timer = later(() => { if (mine === ticket && run) end(); }, limit);
        frame(() => step(mine));
      },
      // Holds it where it is now (a finger caught it).
      stop,
      set(next) { stop(); value = next; velocity = 0; onUpdate(value); },
      get value() { return value; },
      get velocity() { return velocity; },
      get moving() { return Boolean(run); },
    };
  }

  const api = { FADE_MS, springAt, project, landsPast, rubberband, tracker, mover };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.motion = api;
})(typeof window === 'object' ? window : globalThis);
