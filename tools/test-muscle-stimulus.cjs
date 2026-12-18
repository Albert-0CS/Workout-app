// Tests for the muscle stimulus figure (muscle-stimulus.js, track S, 2026-12-09): the weighting (a main muscle 1 a
// set, a helper 0.25), the counting (weekly-sets.js's own rules, whole sets only), the scale (level = stimulus / max,
// with a faint floor for any trained muscle) and the color ramp (one violet hue, even perceptual steps, contrast).
// Run: node tools/test-muscle-stimulus.cjs. verify-project.cjs runs it too.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const S = require(path.join(root, 'muscle-stimulus.js'));
const W = require(path.join(root, 'weekly-sets.js'));

const tests = [];
const test = (name, run) => tests.push([name, run]);

// The real library, read from exercise-catalog-data.js as loadExerciseCatalog reads it in a page: [{ id, tags }].
const catalog = (() => {
  const sandbox = { window: {} };
  vm.runInNewContext(fs.readFileSync(path.join(root, 'exercise-catalog-data.js'), 'utf8'), sandbox);
  const markup = [].concat(sandbox.window.exerciseCatalogMarkup).join('\n');
  return markup.split('<li class="exercise-result">').slice(1).flatMap(card => {
    const id = card.match(/class="exercise-result-link" href="([^"]+)\.html"/)?.[1];
    if (!id) return [];
    const tags = [...card.matchAll(/<a ([^>]*data-tag="[^"]+"[^>]*)>([^<]+)<\/a>/g)].map(([, attrs, label]) => ({
      key: attrs.match(/data-tag="([^"]+)"/)[1], label: label.trim(),
      ...(/data-muscle-role="secondary"/.test(attrs) ? { muscleRole: 'secondary' } : {}),
    }));
    return [{ id, tags }];
  });
})();

const set = (more = {}) => ({ weight: 100, unit: 'lb', reps: 10, ...more });
const sets = (n, more) => Array.from({ length: n }, () => set(more));
let n = 0;
const workout = (date, exercises) => ({ id: 'w' + (++n), date, exercises });
const ex = (exerciseId, list) => ({ exerciseId, sets: list });
const byName = result => Object.fromEntries(result.muscles.map(m => [m.name, m]));
const tag = (label, role = 'primary') => ({ key: 'muscle-group:' + label.toLowerCase().replace(/ /g, '-'), label, ...(role === 'secondary' ? { muscleRole: 'secondary' } : {}) });
// A made-up library, for exact numbers: each exercise works one main muscle and maybe one helper.
const lab = [
  { id: 'a', tags: [tag('Chest')] }, { id: 'b', tags: [tag('Quads')] }, { id: 'c', tags: [tag('Lats')] },
  { id: 'twice', tags: [tag('Chest', 'secondary'), tag('Chest'), tag('Triceps', 'secondary')] },
];

// Color helpers: OKLab distance, WCAG contrast.
const rgb = hex => [1, 3, 5].map(i => parseInt(hex.slice(i, i + 2), 16));
const dE = (a, b) => { const p = S.rgbToOklab(rgb(a)); const q = S.rgbToOklab(rgb(b)); return Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]); };
const lin = c => (c / 255 <= 0.04045 ? c / 255 / 12.92 : ((c / 255 + 0.055) / 1.055) ** 2.4);
const luminance = hex => { const [r, g, b] = rgb(hex).map(lin); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const contrast = (a, b) => { const [x, y] = [luminance(a), luminance(b)].sort((p, q) => q - p); return (x + 0.05) / (y + 0.05); };
const hueOf = hex => { const [, a, b] = S.rgbToOklab(rgb(hex)); return (Math.atan2(b, a) * 180 / Math.PI + 360) % 360; };
const NEUTRAL = S.color(0);
const PAGE = '#121314'; // --bg in styles.css
const JND = 0.02;       // about the smallest OKLab difference the eye can see

// ---------- weighting ----------
test('weights: a main muscle gets 1 a set, a helper 0.25, four times less', () => {
  assert.deepEqual({ ...S.WEIGHTS }, { primary: 1, secondary: 0.25 });
  assert.ok(Object.isFrozen(S.WEIGHTS));
  assert.equal(S.stimulusOf({ primarySets: 3, secondarySets: 0 }), 3);
  assert.equal(S.stimulusOf({ primarySets: 2, secondarySets: 4 }), 3);
});

test('lat pulldown x3 (the real library): lats level 1, biceps level 0.25; counts stay whole', () => {
  const result = S.compute([workout('2026-12-07', [ex('lat-pulldown', sets(3))])], { from: '2026-12-07', to: '2026-12-13' }, catalog);
  const m = byName(result);
  assert.deepEqual(Object.keys(m), ['Lats', 'Biceps']);
  assert.equal(result.max, 3);
  assert.deepEqual([m.Lats.primarySets, m.Lats.secondarySets, m.Lats.stimulus, m.Lats.level], [3, 0, 3, 1]);
  assert.deepEqual([m.Biceps.primarySets, m.Biceps.secondarySets, m.Biceps.stimulus, m.Biceps.level], [0, 3, 0.75, 0.25]);
  // The lats darken a lot, the biceps only a little: well over twice as far from grey (2.4 times with the 0.22 floor).
  assert.ok(dE(S.color(m.Lats.level), NEUTRAL) >= 2.3 * dE(S.color(m.Biceps.level), NEUTRAL));
  assert.ok(dE(S.color(m.Biceps.level), NEUTRAL) >= 2 * JND, 'the biceps still show');
});

test('the list shows main sets only: the helper weighting changes only the color', () => {
  const result = S.compute([workout('2026-12-07', [ex('lat-pulldown', sets(3)), ex('dumbbell-curl', sets(2))])], {}, catalog);
  const m = byName(result);
  assert.equal(m.Biceps.primarySets, 2);
  assert.equal(m.Biceps.sets, 2, 'sets (what weeklySets.rowText shows) is the main sets');
  assert.equal(m.Biceps.secondarySets, 3);
  assert.equal(m.Biceps.stimulus, 2.75);
  assert.deepEqual(W.rowText(m.Biceps), { headline: '2 sets', detail: '3 more as a helper' });
});

// ---------- counting: weekly-sets.js's rules ----------
test('counted as weekly-sets.js counts: warm-ups never, a muscle tagged twice once as main, unknown exercises apart', () => {
  const result = S.compute([workout('2026-12-08', [
    ex('twice', [set({ warmup: true }), set(), set()]),
    ex('mystery', sets(4)),
  ])], {}, lab);
  const m = byName(result);
  assert.deepEqual([m.Chest.primarySets, m.Chest.secondarySets], [2, 0], 'a muscle tagged twice counts once, as main');
  assert.deepEqual([m.Triceps.primarySets, m.Triceps.secondarySets], [0, 2]);
  assert.equal(result.unknown, 4);
  assert.equal(result.sets, 6);
  // The same numbers weekSets gives for that week.
  const week = W.weekSets([workout('2026-12-08', [ex('twice', [set({ warmup: true }), set(), set()]), ex('mystery', sets(4))])], lab, '2026-12-08');
  assert.deepEqual(result.muscles.map(x => [x.key, x.primarySets, x.secondarySets]).sort(), week.muscles.map(x => [x.key, x.primarySets, x.secondarySets]).sort());
});

test('a period over several weeks adds the weeks up; from and to both count, days outside do not', () => {
  const list = [
    workout('2026-11-29', [ex('a', sets(9))]),  // the day before: out
    workout('2026-11-30', [ex('a', sets(2))]),  // from
    workout('2026-12-09', [ex('a', sets(3))]),  // the next week
    workout('2026-12-27', [ex('a', sets(1))]),  // to
    workout('2026-12-28', [ex('a', sets(9))]),  // the day after: out
    { date: 'not a date', exercises: [ex('a', sets(9))] },
  ];
  const result = S.compute(list, { from: '2026-11-30', to: '2026-12-27' }, lab);
  assert.equal(byName(result).Chest.primarySets, 6);
  assert.equal(result.workouts, 3);
  assert.equal(S.compute(list, {}, lab).muscles[0].primarySets, 24, 'no period: every dated workout');
});

test('a period with mid-week edges counts only its own days, in the same weeks as days outside it', () => {
  // Wednesday 2026-12-02 to Tuesday 2026-12-08: Tuesday 12-01 and Wednesday 12-09 sit in the same Monday weeks.
  const list = [
    workout('2026-12-01', [ex('a', sets(7))]), workout('2026-12-02', [ex('a', sets(1))]),
    workout('2026-12-08', [ex('a', sets(2))]), workout('2026-12-09', [ex('a', sets(7))]),
  ];
  const result = S.compute(list, { from: '2026-12-02', to: '2026-12-08' }, lab);
  assert.equal(byName(result).Chest.primarySets, 3);
  assert.equal(result.workouts, 2);
  assert.equal(result.sets, 3);
});

test('helper sets add up across weeks, as main sets do', () => {
  const list = [workout('2026-11-30', [ex('twice', sets(2))]), workout('2026-12-08', [ex('twice', sets(3))]), workout('2026-12-15', [ex('twice', sets(4))])];
  const m = byName(S.compute(list, {}, lab));
  assert.deepEqual([m.Triceps.primarySets, m.Triceps.secondarySets, m.Triceps.stimulus], [0, 9, 2.25]);
  assert.deepEqual([m.Chest.primarySets, m.Chest.secondarySets], [9, 0]);
});

test('bad period edges throw, so a wrong date never quietly counts everything', () => {
  for (const bad of ['2026-12-13T23:59:59Z', new Date('2026-12-13'), '12/13/2026', 20261213, '']) {
    assert.throws(() => S.compute([], { from: '2026-12-07', to: bad }, lab), TypeError);
    assert.throws(() => S.compute([], { from: bad }, lab), TypeError);
  }
  assert.doesNotThrow(() => S.compute([], { from: null, to: undefined }, lab));
  assert.doesNotThrow(() => S.compute([], undefined, lab));
});

test('a push day (the real library): assisting sets can make a muscle darkest; the list keeps main sets first; the words name by color', () => {
  // Flat Bench Press 8, Overhead Press 6, Incline Barbell Bench Press 4 (review 1, M1).
  const result = S.compute([workout('2026-12-08', [ex('flat-bench-press', sets(8)), ex('overhead-press', sets(6)), ex('incline-barbell-bench-press', sets(4))])], {}, catalog);
  assert.equal(result.max, 9, 'max is the largest stimulus (Front Delts 6 + 12 / 4), not the most main sets');
  const m = byName(result);
  assert.deepEqual([m['Front Delts'].primarySets, m['Front Delts'].secondarySets, m['Front Delts'].level], [6, 12, 1]);
  assert.equal(m.Chest.level, 8 / 9);
  assert.equal(m.Triceps.level, 0.5);
  // List order, as weekly-sets.js: most main sets, then most helper sets, then by name.
  assert.deepEqual(result.muscles.map(x => x.name), ['Chest', 'Front Delts', 'Side Delts', 'Upper Chest', 'Triceps']);
  // The words name muscles by color, with no numbers to contradict the list's main sets.
  assert.equal(S.describe(result), 'Darkest on the figure: Front Delts, Chest, Side Delts. 2 more muscles are colored more lightly. Darker color means more training.');
  // Review 2, M1: bench 5, overhead press 4, pushdowns 4: the triceps are darkest; the legend explains why in words.
  const push = S.compute([workout('2026-12-08', [ex('flat-bench-press', sets(5)), ex('overhead-press', sets(4)), ex('tricep-pushdowns', sets(4))])], {}, catalog);
  assert.match(S.describe(push), /^Darkest on the figure: Triceps, Front Delts, Chest\./);
  assert.match(S.legendText(push), /a quarter for the muscles that assist/);
  assert.equal(push.muscles[0].name, 'Chest', 'the list still leads with the most main sets');
});

test('order: most main sets first, then most helper sets, then by name (weekly-sets.js), whatever the stimulus', () => {
  // Quads 3 main; Triceps 0 main and 16 helper (stimulus 4, darker than Quads); Lats 3 main; Chest 16 main.
  const result = S.compute([workout('2026-12-08', [ex('b', sets(3)), ex('c', sets(3)), ex('twice', sets(16))])], {}, lab);
  assert.deepEqual(result.muscles.map(m => m.name), ['Chest', 'Lats', 'Quads', 'Triceps']);
  assert.ok(byName(result).Triceps.stimulus > byName(result).Quads.stimulus);
  assert.match(S.describe(result), /^Darkest on the figure: Chest, Triceps, Lats\./);
});

// ---------- the scale ----------
test('level = stimulus / max, proportional; 0 for no sets; max 0 leaves everything neutral', () => {
  assert.equal(S.levelOf(20, 20), 1);
  assert.equal(S.levelOf(5, 20), 0.25);
  assert.equal(S.levelOf(0, 20), 0);
  assert.equal(S.levelOf(0, 0), 0);
  assert.equal(S.levelOf(3, 0), 0);
  // Nothing counted (only warm-ups, only unknown exercises, nothing in the period): no muscles, max 0.
  for (const list of [[workout('2026-12-08', [ex('a', sets(3, { warmup: true }))])], [workout('2026-12-08', [ex('mystery', sets(3))])], []]) {
    const result = S.compute(list, {}, lab);
    assert.equal(result.max, 0);
    assert.deepEqual(result.muscles, []);
  }
  assert.equal(S.color(0), NEUTRAL);
  assert.equal(S.rampOf(0), 0);
});

test('12 and 8 sets with 20 at the top differ by a small step; 20 and 4 differ strongly', () => {
  const result = S.compute([workout('2026-12-08', [ex('c', sets(20)), ex('a', sets(12)), ex('b', sets(8))])], {}, lab);
  const m = byName(result);
  assert.deepEqual([m.Lats.level, m.Chest.level, m.Quads.level], [1, 0.6, 0.4]);
  const small = dE(S.color(0.6), S.color(0.4));
  const strong = dE(S.color(1), S.color(0.2));
  assert.ok(small >= 2 * JND && small <= 0.08, `12 vs 8: visible but slight (${small.toFixed(3)})`);
  assert.ok(strong >= 0.18, `20 vs 4: plainly different (${strong.toFixed(3)})`);
  assert.ok(strong >= 3.5 * small, 'a big gap stands out far more than a small one');
  // Within about 5 sets of each other at a 20-set top: at most a slight difference.
  for (let a = 1; a + 5 <= 20; a++) assert.ok(dE(S.color(a / 20), S.color((a + 5) / 20)) <= 0.1, `${a} vs ${a + 5}`);
});

test('a 5-set gap is slight only with a big top: the scale is proportional to the most-trained muscle (kept as asked)', () => {
  // OKLab distance of a 5-set gap, by the most-trained muscle's sets. The ramp is even, so it is the same anywhere on it.
  const gap = max => {
    const all = [];
    for (let a = 1; a + 5 <= max; a++) all.push(dE(S.color(a / max), S.color((a + 5) / max)));
    return [Math.min(...all), Math.max(...all)];
  };
  const within = ([low, high], from, to, top) => assert.ok(low >= from && high <= to, `top ${top}: ${low.toFixed(3)} to ${high.toFixed(3)}`);
  within(gap(6), 0.18, 0.23, 6);    // nearly the two ends of the scale
  within(gap(12), 0.09, 0.12, 12);  // clearly different
  within(gap(20), 0.05, 0.07, 20);  // slight
  within(gap(40), 0.025, 0.04, 40); // barely there
});

test('a trained muscle never looks untrained: one helper set at a 20-set top is faint but distinct', () => {
  const faint = S.color(0.25 / 20);
  assert.notEqual(faint, NEUTRAL);
  assert.ok(dE(faint, NEUTRAL) >= 2 * JND, `distinct from grey (${dE(faint, NEUTRAL).toFixed(3)})`);
  assert.ok(dE(faint, NEUTRAL) < dE(S.color(0.25), NEUTRAL), 'and fainter than a muscle at a quarter of the top');
  assert.ok(Math.abs(S.rampOf(1e-9) - S.settings.floor) < 1e-6);
  assert.equal(S.rampOf(1), 1);
});

test('no half sets: every count is a whole number, whatever the mix', () => {
  const ids = ['a', 'b', 'c', 'twice', 'lat-pulldown', 'barbell-back-squat', 'romanian-deadlift', 'flat-bench-press'];
  let seed = 7;
  const random = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let round = 0; round < 50; round++) {
    const list = Array.from({ length: 1 + Math.floor(random() * 6) }, (_, i) => workout(`2026-12-${String(1 + i).padStart(2, '0')}`,
      ids.filter(() => random() < 0.5).map(id => ex(id, Array.from({ length: 1 + Math.floor(random() * 5) }, () => set({ warmup: random() < 0.2 }))))));
    const result = S.compute(list, {}, [...lab, ...catalog]);
    for (const m of result.muscles) {
      for (const key of ['primarySets', 'secondarySets', 'sets']) assert.ok(Number.isInteger(m[key]), `${m.name} ${key} ${m[key]}`);
      assert.ok(m.level > 0 && m.level <= 1);
      assert.equal(m.stimulus, m.primarySets + m.secondarySets / 4);
    }
    assert.ok(!/\d\.\d/.test(S.describe(result)), 'the description never shows a part set: ' + S.describe(result));
    assert.ok(!/\d\.\d/.test(S.legendText(result)), 'nor the legend');
  }
});

// ---------- the ramp ----------
test('the ramp: one violet hue, darker and more saturated as it rises, in even perceptual steps', () => {
  const steps = Array.from({ length: 41 }, (_, i) => S.color(i / 40 || 1e-9));
  const labs = steps.map(hex => S.rgbToOklab(rgb(hex)));
  for (let i = 1; i < labs.length; i++) {
    assert.ok(labs[i][0] < labs[i - 1][0] + 1e-3, 'lightness falls');
    assert.ok(Math.hypot(labs[i][1], labs[i][2]) > Math.hypot(labs[i - 1][1], labs[i - 1][2]) - 2e-3, 'chroma rises');
  }
  for (const hex of steps.slice(4)) assert.ok(Math.abs(hueOf(hex) - S.settings.hue) < 6, `one hue: ${hex} ${hueOf(hex).toFixed(1)}`);
  // --chart-sets (#a78bfa), the app's color for sets, has the same hue.
  assert.ok(Math.abs(hueOf('#a78bfa') - S.settings.hue) < 2);
  const gaps = steps.slice(1).map((hex, i) => dE(hex, steps[i]));
  assert.ok(Math.max(...gaps) / Math.min(...gaps) < 2.2, 'even steps (rounding to whole sRGB values aside)');
  // Continuous: no step of the many-stop ramp is a jump, yet the whole ramp spans many visible steps.
  assert.ok(Math.max(...S.rampStops(16).slice(1).map((hex, i) => dE(hex, S.rampStops(16)[i]))) < JND * 1.2);
  assert.ok(dE(S.color(1), S.color(1e-9)) / JND >= 12, 'at least a dozen steps the eye can tell apart');
});

test('contrast: the top of the ramp against the figure\'s grey and the page; the legend steps are told apart', () => {
  assert.ok(contrast(S.color(1), NEUTRAL) >= 3, `top vs grey ${contrast(S.color(1), NEUTRAL).toFixed(2)}:1`);
  assert.ok(contrast(NEUTRAL, PAGE) >= 4.5, 'the grey on the page');
  // The legend bar has a --field-border outline (3:1 on the page), so its deep end is seen on the dark page too.
  assert.ok(contrast('#696d72', PAGE) >= 3);
  const steps = S.legend();
  assert.deepEqual(steps.map(step => step.level), [0, 0.25, 0.5, 0.75, 1]);
  assert.deepEqual(steps.map(step => step.label), ['No sets', 'Fewer sets', 'Some', 'More', 'Most sets']);
  for (let i = 1; i < steps.length; i++) assert.ok(dE(steps[i].color, steps[i - 1].color) >= 3 * JND, `${steps[i - 1].label} vs ${steps[i].label}`);
  for (const step of steps) assert.match(step.color, /^#[0-9a-f]{6}$/);
});

test('on the figure: painting keeps the shading, darkens skin, and darkens and colors the dark shorts', () => {
  assert.deepEqual(S.shade(140, 0), [140, 140, 140], 'unpainted pixels are untouched');
  for (const gray of [120, 156, 190]) {
    const [lo, hi] = [S.shade(gray, 0.2), S.shade(gray, 1)].map(c => S.rgbToOklab(c));
    assert.ok(hi[0] < lo[0], `skin ${gray} darkens as it rises`);
  }
  // Shading: lighter skin stays lighter than darker skin at every level.
  for (const t of [0.15, 0.5, 1]) assert.ok(S.rgbToOklab(S.shade(190, t))[0] > S.rgbToOklab(S.shade(120, t))[0]);
  // The shorts (grey 65 to 85): darker as the ramp rises, so "darker means more" holds there too (and in greyscale),
  // and plainly violet at the top.
  for (const gray of [65, 83]) {
    const base = S.rgbToOklab([gray, gray, gray]);
    const [low, mid, top] = [0.22, 0.6, 1].map(t => S.rgbToOklab(S.shade(gray, t)));
    assert.ok(top[0] <= base[0] - 0.08, `shorts ${gray} darker at the top (${base[0].toFixed(3)} to ${top[0].toFixed(3)})`);
    assert.ok(low[0] > mid[0] && mid[0] > top[0], 'darker step by step');
    assert.ok(Math.hypot(top[1], top[2]) > 0.12, 'and take the color');
  }
  // The reference skin grey is not treated as shorts: its ramp is exactly the documented one.
  assert.ok(Math.abs(S.rgbToOklab(rgb(S.color(1)))[0] - (0.693 - 0.85 * (0.693 - S.settings.targetL))) < 0.01);
  assert.equal(S.color(0.5), '#' + S.shade(S.settings.neutralGray, S.rampOf(0.5)).map(c => c.toString(16).padStart(2, '0')).join(''));
});

// ---------- words ----------
test('the figure\'s description and legend name the darkest muscles without numbers, and never say "helper"', () => {
  const result = S.compute([workout('2026-12-08', [ex('lat-pulldown', sets(3)), ex('flat-bench-press', sets(2)), ex('barbell-back-squat', sets(1))])], {}, catalog);
  const text = S.describe(result);
  assert.match(text, /^Darkest on the figure: Lats, Chest, [A-Z][a-z]+\. \d+ more muscles? (is|are) colored more lightly\. Darker color means more training\.$/);
  assert.ok(!/list|\d+ sets?/.test(text), 'no set counts, no pointer to the list');
  assert.equal(S.describe(S.compute([], {}, lab)), 'No sets in this period, so no muscle is colored.');
  assert.equal(S.describe(S.compute([workout('2026-12-08', [ex('twice', sets(1))])], {}, lab)), 'Darkest on the figure: Chest, Triceps. Darker color means more training.');
  const meaning = 'Darker color means more training. A set counts fully for the muscles it mainly works and a quarter for the muscles that assist. Drag the figure to turn it.';
  assert.equal(S.legendText(result), meaning);
  assert.equal(S.legendText(), meaning);
  assert.equal(S.legendText(S.compute([], {}, lab)), 'No sets in this period, so the figure stays grey. Drag the figure to turn it.');
  // The word "helper" appears nowhere the module can show (lead's ruling, 2026-12-09).
  const js = fs.readFileSync(path.join(root, 'muscle-stimulus.js'), 'utf8');
  assert.ok(!/helper/i.test(js), 'no "helper" in muscle-stimulus.js');
});

// ---------- the files ----------
test('motion only without reduced motion; the module paints the turntable\'s figure and uses weekly-sets.js', () => {
  const css = fs.readFileSync(path.join(root, 'muscle-stimulus.css'), 'utf8');
  const outside = css.replace(/@media \(prefers-reduced-motion: no-preference\) \{[\s\S]*?\n\}/g, '');
  assert.ok(!/transition|animation/.test(outside), 'every transition sits inside prefers-reduced-motion: no-preference');
  assert.ok(/transition: opacity/.test(css), 'the colors fade in');
  assert.ok(/\[data-leaving\] \{ opacity: 0; transition-duration: var\(--motion-rise\); \}/.test(css), 'and the old colors fade out');
  assert.ok(!/nowrap/.test(css), 'legend words may wrap at large text sizes');
  assert.equal(S.settings.floor, 0.22);
  const js = fs.readFileSync(path.join(root, 'muscle-stimulus.js'), 'utf8');
  assert.ok(/W\.weekSets\(/.test(js), 'counts through weekly-sets.js');
  assert.ok(/anatomyTurntable/.test(js) && /\[data-rotation-stage\]/.test(js), 'paints the turntable\'s stage');
  assert.ok(!/localStorage|indexedDB/.test(js), 'reads no storage');
  assert.ok(!/innerHTML/.test(js), 'text goes in as text');
});

// ---------- run ----------
let failed = 0;
for (const [name, run] of tests) {
  try { run(); } catch (error) { failed++; console.error(`FAIL: ${name}\n  ${error.message}`); }
}
if (failed) { console.error(`${failed} of ${tests.length} muscle stimulus tests failed.`); process.exitCode = 1; }
else console.log(`PASS: ${tests.length} muscle stimulus tests (weights, counting, scale, ramp, contrast, words).`);
