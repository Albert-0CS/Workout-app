// The Workout section's muscles (2026-12-09): the rotating figure coloured by training stimulus (muscle-stimulus.js, track
// S: window.muscleStimulus compute / paint / renderLegend), for this week (P11), the last 4 weeks or this month, each
// stepping back to your first workout; under it a small box with the top 3 muscles by whole working sets as a main muscle
// (primarySets), which opens to the full list. Without muscle-stimulus.js (an older cached copy) the figure stays
// neutral and the list is counted by progress-data.js's rangeSets, the same rule. It only reads.
(() => {
  'use strict';

  const P = window.progressData;
  const W = window.weeklySets;
  const $ = selector => document.querySelector(selector);
  const section = $('[data-week]');
  if (!P || !W || !section) return;
  const el = (tag, attrs = {}, ...children) => {
    const node = document.createElement(tag);
    for (const [key, value] of Object.entries(attrs)) {
      if (key === 'class') node.className = value;
      else node.setAttribute(key, value);
    }
    node.append(...children.filter(child => child !== null && child !== undefined && child !== false));
    return node;
  };
  const plural = (count, word) => `${count.toLocaleString('en-US')} ${word}${count === 1 ? '' : 's'}`;
  const isoDate = date => `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`;

  let catalog = null;
  const readCatalog = () => {
    if (catalog === null) { try { catalog = window.loadExerciseCatalog(); } catch { catalog = []; } }
    return catalog;
  };

  const stage = $('[data-week-stage]');
  const turntable = window.anatomyTurntable;
  const legend = $('[data-week-legend]');
  const list = $('[data-week-muscles]');
  const toggle = $('[data-week-more]');
  const rest = $('[data-week-rest]');
  const state = { key: 'week', offset: P.weekOffset(new URLSearchParams(location.search).get('week'), isoDate(new Date())), workouts: [], open: false };

  // ---------- the period picker ----------
  const picker = $('[data-week-periods]');
  picker.replaceChildren(...P.figurePeriods.map(period => {
    const button = el('button', { class: 'button', type: 'button', 'data-week-period': period.key, 'aria-pressed': String(period.key === state.key) }, period.name);
    button.addEventListener('click', () => {
      if (state.key === period.key) return;
      const keys = P.figurePeriods.map(each => each.key);
      const forward = keys.indexOf(period.key) > keys.indexOf(state.key);
      state.key = period.key;
      state.offset = 0;
      glide($('[data-week-shown]'), draw, forward, { soft: true });
    });
    return button;
  }));

  const glide = (box, draw, forward, options) => (window.pageMotion ? pageMotion.slide(box, draw, forward, options) : draw());   // app-navigation.js
  function step(by) {
    const today = isoDate(new Date());
    const first = state.workouts.at(-1)?.date ?? null;
    const next = state.offset + by;
    if (next > 0 || next < P.firstOffset(state.key, today, first)) return;
    state.offset = next;
    glide($('[data-week-shown]'), draw, by > 0);
    // A button that just became unusable hands focus to the other one, so the keyboard isn't lost.
    const used = $(`[data-week-step="${by}"]`);
    if (used.disabled) $(`[data-week-step="${-by}"]`).focus();
  }
  for (const button of document.querySelectorAll('[data-week-step]')) button.addEventListener('click', () => step(Number(button.dataset.weekStep)));

  // ---------- the box: the top 3, then all of them ----------
  toggle.addEventListener('click', () => {
    state.open = !state.open;
    showRest();
  });
  function showRest() {
    toggle.setAttribute('aria-expanded', String(state.open));
    toggle.querySelector('[data-week-more-text]').textContent = state.open ? 'Show fewer' : toggle.dataset.more;
    // Height animates from 0 to the list's own (grid rows 0fr to 1fr, history-page.css), inside reduced-motion rules.
    rest.classList.toggle('is-open', state.open);
    rest.toggleAttribute('inert', !state.open);
  }

  const row = (muscle, most) => {
    const item = el('li', { 'data-muscle': muscle.key },
      el('span', { class: 'week-muscle-name' }, muscle.name),
      el('span', { class: 'week-muscle-sets' }, plural(muscle.primarySets, 'set')),
      el('span', { class: 'week-muscle-bar', 'aria-hidden': 'true' }, el('i')));
    item.dataset.sets = String(muscle.primarySets);
    // Each bar against the most-trained muscle (P16), filled from 0 once drawn (P3).
    const fill = item.querySelector('i');
    const share = most ? muscle.primarySets / most : 0;
    fill.style.setProperty('--share', String(share));
    return item;
  };

  function draw() {
    const today = isoDate(new Date());
    const first = state.workouts.at(-1)?.date ?? null;
    const window_ = P.figureWindow(state.key, today, state.offset);
    const words = P.windowWords(window_);
    for (const button of picker.children) button.setAttribute('aria-pressed', String(button.dataset.weekPeriod === state.key));
    $('[data-week-range]').textContent = P.windowLabel(window_, today);
    $('[data-week-step="-1"]').disabled = state.offset <= P.firstOffset(state.key, today, first);
    $('[data-week-step="1"]').disabled = state.offset >= 0;

    // The counts: muscle-stimulus.js's when it is on the page (its primarySets), else the same rule here.
    const counted = P.rangeSets(state.workouts, readCatalog(), window_.from, window_.to, W.muscleTags);
    const S = window.muscleStimulus;
    let result = null;
    if (S?.compute) {
      try { result = S.compute(state.workouts, { from: window_.from, to: window_.to }, readCatalog()); } catch (error) { console.warn(error); result = null; }
    }
    const box = P.condensed(result?.muscles ?? counted.muscles);
    const parts = counted.workouts ? [plural(counted.workouts, 'workout'), plural(counted.sets, 'working set')] : [`No workouts ${words}.`];
    if (counted.unknown) parts.push(`${plural(counted.unknown, 'set')} not counted: the exercise isn't in this copy of the library`);
    if (counted.sets && !readCatalog().length) parts.push('The exercise library could not load, so the sets could not be counted by muscle.');
    $('[data-week-summary]').textContent = parts.join(' · ');
    stage?.setAttribute('aria-label', `Figure of the muscles you trained ${words}, darker for more; the list names them`);
    list.setAttribute('aria-label', `Working sets per muscle ${words}`);

    // The box (P7: an empty frame says so; only the frame holding today offers Start a workout, which cannot fill a past
    // one, review 1, S3). The note on how sets are counted shows only with sets to explain.
    $('[data-week-line]').textContent = box.line;
    const empty = $('[data-week-empty]');
    const current = state.offset === 0;
    empty.hidden = Boolean(box.trained.length) || !current;
    $('[data-week-empty-text]').textContent = `No sets as a main muscle ${words} yet.`;
    $('[data-week-start]').hidden = !current;
    $('[data-week-note]').hidden = !box.trained.length;
    list.replaceChildren(...box.top.map(muscle => row(muscle, box.most)));
    $('[data-week-rest-list]').replaceChildren(...box.rest.map(muscle => row(muscle, box.most)));
    toggle.hidden = !box.more;
    toggle.dataset.more = box.more;
    if (!box.more) state.open = false;
    showRest();
    section.classList.remove('is-filled');
    requestAnimationFrame(() => requestAnimationFrame(() => section.classList.add('is-filled')));

    // The figure: painted by stimulus (darker for more), or neutral without muscle-stimulus.js.
    if (stage && turntable) {
      if (!stage.querySelector('[data-rotation-frame]')) turntable.build(stage, []);
      // muscle-stimulus.js paints the stage itself (a canvas per view) and answers with a promise.
      const neutral = () => {
        for (const layer of stage.querySelectorAll('.stimulus-layer')) layer.remove();   // an earlier frame's colors
        turntable.paint(stage, []);
      };
      if (S?.paint && result) {
        const failed = error => { console.warn(error); neutral(); };
        try { Promise.resolve(S.paint(stage, result)).catch(failed); } catch (error) { failed(error); }
      } else neutral();
    }
    drawLegend(result);
  }

  // The legend says in words that darker means more sets, against the most-trained muscle of the frame (P5, P16), from
  // muscle-stimulus.js; without it, a plain line.
  function drawLegend(result) {
    if (!legend) return;
    if (window.muscleStimulus?.renderLegend) {
      try { window.muscleStimulus.renderLegend(legend, result); return; } catch (error) { console.warn(error); }
    }
    // Honest when the figure cannot be colored (review 1, C2).
    legend.textContent = 'The figure is not colored in this copy of the app. The list has the numbers.';
  }
  drawLegend(null);

  window.progressMuscles = Object.freeze({
    // workouts: the ones Show keeps, newest first. The frame you picked stays when the page draws again.
    render(workouts) {
      state.workouts = workouts;
      section.hidden = !workouts.length;
      if (!workouts.length) return;
      const today = isoDate(new Date());
      if (state.offset < P.firstOffset(state.key, today, workouts.at(-1)?.date ?? null)) state.offset = 0;
      draw();
    },
    // Show picked another program: its own frames, from this week again.
    reset() { state.offset = 0; },
  });
  // anatomy-rotation.js, which runs after, turns a stage that has its views: with no workouts yet, a bare figure.
  if (stage && turntable && !stage.querySelector('[data-rotation-frame]')) turntable.build(stage, []);
})();
