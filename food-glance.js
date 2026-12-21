// Food numbers at once (Feel run 2, G2, 2026-12-21; the owner's yes, through the data security pass).
// Home's food card and the Nutrition day screen wait for IndexedDB, which answers after the first frame, so their numbers
// used to land a moment after the page. This keeps a small copy of what those two screens last showed for today in
// localStorage, which can be read at once: the screen paints from it, then reads the food log and corrects.
//
// What the copy holds is only what the screens show for today, as they word it: the calories and three macros, their
// targets and bars, the day's diet style name, the line under the totals, whether "Set your targets" shows, water and
// steps with their goals, and the size of the last water add (Undo's name). No food names, meals, entries, times, body
// weight or profile. It is never in a backup (workout-storage.js and home-data.js build the file field by field) and never
// sent anywhere. When its day is not today it is never shown, and kept only until Home's first write of the new day, so
// the 2 kg prompt's room carries over. It is removed when the weight unit changed, when it fails its check, after a restore (home-data.js) and when the food database is created from nothing (nutrition-storage.js: the
// browser's data was wiped). Its key has a dot, not the app's colon prefix: first-run.js (and the phone's ec47b60) count
// any "workout-optimizer:" key as saved data, and the backup's size line counts only those.
// build() is pure (it takes nutritionData), so tools/test-food-glance.cjs checks it and the check without a page.
(() => {
  'use strict';

  const KEY = 'workout-optimizer.food-shown';
  const VERSION = 1;
  const MACROS = ['protein', 'carbs', 'fat'];
  const MAX_TEXT = 200;
  const DAY = /^\d{4}-\d{2}-\d{2}$/;

  // Everything both screens show for a day, from the reads. todayTarget: today's targets (the "Set your targets" button and
  // the notes ask about today); targetsOff: today's targets are turned off. isToday: the day shown is today.
  function build(D, { day, isToday = true, unit, entries, target, todayTarget, targetsOff, extras, waterGoal, stepGoal }) {
    const summary = D.daySummary(entries, target);
    const bar = progress => (progress ? { fill: progress.fill, isOver: Boolean(progress.isOver) } : null);
    let note = null;
    // No targets for this day: plain totals, no bars and no "left".
    if (summary.empty) {
      note = isToday ? 'Nothing logged yet today. Tap Add food after you eat, and it adds up here.' : 'Nothing logged on this day.';
    } else if (!summary.hasTarget) {
      note = todayTarget ? 'Totals for the day. No targets were set for this day.'
        : targetsOff ? 'Totals for the day. Your targets are turned off.' : 'Totals for the day. Calorie and macro targets are not set up yet.';
    }
    const water = D.waterSummary(extras?.water ?? null, waterGoal, unit);
    const steps = D.stepsSummary(extras?.steps ?? null, stepGoal, todayTarget);
    const { kcal } = summary;
    return {
      day, unit,
      kcal: { eaten: kcal.eaten, text: kcal.text, of: kcal.of, rest: kcal.rest, label: kcal.label, progress: bar(kcal.progress) },
      macros: summary.macros.map(line => ({ key: line.key, name: line.name, text: line.text, unit: line.unit, rest: line.rest, label: line.label,
        net: Boolean(line.net), progress: bar(line.progress) })),
      empty: summary.empty, hasTarget: summary.hasTarget,
      // The day's diet style next to "of 2,370 kcal" (DS15); an unknown id shows no name.
      style: summary.hasTarget ? D.styleName(D.styleOf(target)) ?? null : null,
      fibre: D.fibreOffText(summary.fibreOff),
      note, setTargets: !todayTarget,
      water: { ml: water.ml, unit: water.unit, text: water.text, goalText: water.goalText, label: water.label, fill: water.fill, percent: water.percent, done: water.done },
      lastAdd: D.lastWaterAdd(extras?.water ?? null),
      steps: { steps: steps.steps, text: steps.text, goalText: steps.goalText, label: steps.label, fill: steps.fill, percent: steps.percent, done: steps.done },
    };
  }

  // ---------- the check ----------
  const isText = value => typeof value === 'string' && value.length <= MAX_TEXT;
  const isTextOrNull = value => value === null || isText(value);
  const isNumber = value => typeof value === 'number' && Number.isFinite(value);
  const isFill = value => isNumber(value) && value >= 0 && value <= 100;
  const isBar = value => value === null || (Boolean(value) && typeof value === 'object' && isFill(value.fill) && typeof value.isOver === 'boolean');
  const isRing = (ring, count) => Boolean(ring) && typeof ring === 'object' && isNumber(ring[count]) && ring[count] >= 0 && ['text', 'goalText', 'label'].every(key => isText(ring[key]))
    && isFill(ring.fill) && Number.isInteger(ring.percent) && ring.percent >= 0 && typeof ring.done === 'boolean';
  // Exactly these keys, no more and no fewer (security review C3): a copy with anything else in it is not used.
  const isObject = value => Boolean(value) && typeof value === 'object' && !Array.isArray(value);
  const keysAre = (value, keys) => isObject(value) && Object.keys(value).length === keys.length && keys.every(key => Object.hasOwn(value, key));
  const KEYS = {
    copy: ['v', 'day', 'unit', 'kcal', 'macros', 'empty', 'hasTarget', 'style', 'fibre', 'note', 'setTargets', 'water', 'lastAdd', 'steps', 'hold'],
    kcal: ['eaten', 'text', 'of', 'rest', 'label', 'progress'],
    macro: ['key', 'name', 'text', 'unit', 'rest', 'label', 'net', 'progress'],
    bar: ['fill', 'isOver'],
    water: ['ml', 'unit', 'text', 'goalText', 'label', 'fill', 'percent', 'done'],
    steps: ['steps', 'text', 'goalText', 'label', 'fill', 'percent', 'done'],
    hold: ['height', 'width'],
  };
  const isBarShape = value => value === null || keysAre(value, KEYS.bar);
  // hold: the room the Nutrition screen's 2 kg prompt took, in CSS pixels at that window width, so water and steps are
  // painted where they will stay while the prompt stands (review 1, S2). Two layout numbers: nothing about the prompt.
  const isHold = value => value === null || (keysAre(value, KEYS.hold) && isNumber(value.height) && value.height > 0 && value.height <= 600
    && Number.isInteger(value.width) && value.width > 0 && value.width <= 10000);
  // A copy is used only whole: the right version, a real day, every field of the right kind, the macros in order.
  function check(copy) {
    if (!keysAre(copy, KEYS.copy) || copy.v !== VERSION) return false;
    if (!keysAre(copy.kcal, KEYS.kcal) || !isBarShape(copy.kcal.progress) || !Array.isArray(copy.macros)
      || !copy.macros.every(line => keysAre(line, KEYS.macro) && isBarShape(line.progress)) || !keysAre(copy.water, KEYS.water) || !keysAre(copy.steps, KEYS.steps)) return false;
    if (!isHold(copy.hold)) return false;
    if (typeof copy.day !== 'string' || !DAY.test(copy.day) || !['lb', 'kg'].includes(copy.unit)) return false;
    const { kcal, macros, water, steps } = copy;
    if (!kcal || typeof kcal !== 'object' || !isNumber(kcal.eaten) || !['text', 'of', 'label'].every(key => isText(kcal[key])) || !isTextOrNull(kcal.rest) || !isBar(kcal.progress)) return false;
    if (!Array.isArray(macros) || macros.length !== MACROS.length) return false;
    if (!macros.every((line, i) => line && typeof line === 'object' && line.key === MACROS[i] && ['name', 'text', 'unit', 'label'].every(key => isText(line[key]))
      && isTextOrNull(line.rest) && typeof line.net === 'boolean' && isBar(line.progress))) return false;
    if (typeof copy.empty !== 'boolean' || typeof copy.hasTarget !== 'boolean' || typeof copy.setTargets !== 'boolean') return false;
    if (![copy.style, copy.fibre, copy.note].every(isTextOrNull)) return false;
    if (!isRing(water, 'ml') || !['ml', 'oz'].includes(water.unit) || !isRing(steps, 'steps')) return false;
    return copy.lastAdd === null || (isNumber(copy.lastAdd) && copy.lastAdd > 0);
  }
  // Only the fields above go in, whatever else the view carries.
  function pack(view) {
    const copy = {
      v: VERSION, day: view.day, unit: view.unit,
      kcal: { eaten: view.kcal.eaten, text: view.kcal.text, of: view.kcal.of, rest: view.kcal.rest ?? null, label: view.kcal.label, progress: view.kcal.progress },
      macros: view.macros.map(line => ({ key: line.key, name: line.name, text: line.text, unit: line.unit, rest: line.rest ?? null, label: line.label, net: line.net, progress: line.progress })),
      empty: view.empty, hasTarget: view.hasTarget, style: view.style ?? null, fibre: view.fibre ?? null, note: view.note ?? null, setTargets: view.setTargets,
      water: { ml: view.water.ml, unit: view.water.unit, text: view.water.text, goalText: view.water.goalText, label: view.water.label, fill: view.water.fill, percent: view.water.percent, done: view.water.done },
      lastAdd: view.lastAdd ?? null,
      steps: { steps: view.steps.steps, text: view.steps.text, goalText: view.steps.goalText, label: view.steps.label, fill: view.steps.fill, percent: view.steps.percent, done: view.steps.done },
      hold: view.hold ? { height: view.hold.height, width: view.hold.width } : null,
    };
    return check(copy) ? copy : null;
  }

  // ---------- the stored copy ----------
  // store: localStorage, or a stand-in in the tests. Nothing here ever throws: a full or blocked storage only means the
  // numbers land with the read, as before.
  const storeOf = store => { try { return store ?? globalThis.localStorage ?? null; } catch { return null; } };
  function clear(store) {
    try { storeOf(store)?.removeItem(KEY); } catch { /* nothing to clear */ }
  }
  // The copy for today in this unit, or null. A copy of another unit or shape is removed, so it is never shown. A whole
  // copy of another day is never shown either, but stays until the next write replaces it (Fable review, C2): Home opens
  // first each morning, and its write keeps the room the 2 kg prompt took from it (no new data: the same copy, kept until
  // the read that follows).
  function read(day, unit, store) {
    const where = storeOf(store);
    if (!where) return null;
    let copy = null;
    try { copy = JSON.parse(where.getItem(KEY)); } catch { copy = undefined; }
    if (copy === null) return null;
    if (!check(copy) || copy.unit !== unit) { clear(where); return null; }
    return copy.day === day ? copy : null;
  }
  const stored = where => { try { const copy = JSON.parse(where.getItem(KEY)); return check(copy) ? copy : null; } catch { return null; } };
  // Saved only when it differs, so a screen reading again with the same numbers writes nothing. A view that does not say
  // (hold undefined: Home, which has no 2 kg prompt) keeps the room the Nutrition screen last saved, also from the day
  // before (the prompt stands across days until Not now; Nutrition's next read measures it again).
  function write(view, store) {
    const where = storeOf(store);
    if (!where) return false;
    let copy = null;
    try {
      const before = view && view.hold === undefined ? stored(where) : null;
      copy = view ? pack({ ...view, hold: view.hold === undefined ? before?.hold ?? null : view.hold ?? null }) : null;
    } catch { copy = null; }
    if (!copy) { clear(where); return false; }
    try {
      const text = JSON.stringify(copy);
      if (where.getItem(KEY) !== text) where.setItem(KEY, text);
      return true;
    } catch {
      clear(where);
      return false;
    }
  }

  // The 2 kg prompt was answered (Not now) or appeared outside a full read: the room kept for it changes, the numbers not.
  function setHold(hold, store) {
    const where = storeOf(store);
    const copy = where ? stored(where) : null;
    if (!copy) return false;
    return write({ ...copy, hold: hold ?? null }, where);
  }

  window.foodGlance = Object.freeze({ KEY, VERSION, build, check, pack, read, write, clear, setHold });
})();
