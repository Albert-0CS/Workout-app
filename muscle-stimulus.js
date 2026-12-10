// The muscle stimulus figure (track S, 2026-12-09): the rotating anatomy figure colored by how much each muscle was
// trained in a period. The more sets, the deeper the color; a muscle with no sets stays the figure's own grey.
// The maths is pure and tested (node tools/test-muscle-stimulus.cjs); paint() draws it on the figure that
// anatomy-turntable.js builds (the Progress page's [data-week-stage]). It reads nothing from storage.
//
// Counting (owner's rule, 2026-12-09). Sets are counted exactly as weekly-sets.js counts them, through its own weekSets:
// only working sets (never a warm-up), a muscle tagged twice on one exercise counts once in its main role, a set of an
// exercise the library doesn't list is counted apart. Then, per muscle:
//   stimulus = primarySets x 1 + secondarySets x 0.25      (WEIGHTS: a main muscle gets 4 times an assisting muscle's color)
// so 3 sets of Lat Pulldown give the lats 3 and the biceps 0.75. The stimulus only sets the color. Every count shown
// in words is a whole number of sets: primarySets (the list under the figure shows these) and secondarySets. There
// are no half sets anywhere (2026-12-03).
//
// The scale. The ramp is scaled against the most-trained muscle of the period (the owner's rule, kept by the lead):
//   level = stimulus / max                         0 for no sets; 1 for the most-trained muscle; proportional between
//   t     = level > 0 ? FLOOR + (1 - FLOOR) x level : 0      the place on the color ramp
// FLOOR (0.22) is the faintest color a trained muscle can get, so a single assisting set is findable on a phone, faintly.
// The ramp, as it looks on the figure's reference skin grey (NEUTRAL, OKLab lightness 0.69), in OKLCH:
//   L(t) = 0.69 - 0.27 t      lightness falls: more sets look darker on the figure
//   C(t) = 0.16 t             chroma rises: more sets look more saturated
//   h    = 293                one hue, the violet of the app's "sets" chart color (--chart-sets)
// L and C are both linear in t, so every step of t is the same perceptual distance: grey to top is OKLab 0.315, the
// trained part (floor to top) 0.245, about 12 steps the eye can tell apart on a flat patch (a "just noticeable"
// difference is about 0.02); the ramp itself is continuous. A 5-set gap is slight only when the top is large: it is
// 0.245 x 5 / max of the trained ramp, so about 0.06 with a 20-set top (slight), 0.10 at 12 (clear) and 0.21 at 6
// (nearly the two ends). With a 20-set top, muscles at 12 and 8 sets are OKLab 0.049 apart, at 20 and 4 0.20.
// The floor sits 0.07 from grey.
// Color blindness: one hue, no red against green. On skin both lightness and chroma rise, so the order holds in
// greyscale too; on the dark shorts the lightness change is smaller (see below), so there the order leans more on
// chroma, which still holds for protanopia and deuteranopia (the ramp turns blue) but is weaker for tritanopia.
//
// On the figure (shade): every painted pixel keeps the figure's shading. A pixel of grey lightness Lb becomes
//   L' = Lb + (TARGET_L - Lb) x PULL x t - SHORTS_DROP x t x dark(Lb),   C' = C(t)    (TARGET_L 0.372, PULL 0.85)
// dark(Lb) is 1 for the dark shorts (Lb 0.48 or less), 0 for skin (0.62 or more), smooth between; SHORTS_DROP 0.10.
// That gives the ramp above on the reference grey, darkens lighter skin a little more, and keeps 15 % of the shading
// at the top of the scale (so a muscle in shadow looks a little darker than its sets alone make it). On the shorts
// (glutes, hip muscles, the tops of the thighs) more sets are both more violet and darker, by 0.10 at the top.
// Regions are combined by their strongest value, never added, so two muscles that overlap (chest and upper chest)
// never look darker than either.
((root) => {
  const WEIGHTS = Object.freeze({ primary: 1, secondary: 0.25 });
  const settings = Object.freeze({
    floor: 0.22,         // t of the least-trained trained muscle (a level just above 0)
    neutralGray: 156,    // the figure's reference skin grey (sRGB 0..255), the color of "no sets"
    hue: 293,            // OKLCH hue: the violet of --chart-sets
    chroma: 0.16,        // C at the top of the ramp
    targetL: 0.372,      // the lightness every painted pixel is pulled toward...
    pull: 0.85,          // ...by this share at the top of the ramp
    shortsDrop: 0.10,    // the dark shorts' extra fall in lightness at the top of the ramp...
    darkFrom: 0.62,      // ...starting below this grey lightness (skin is above)...
    darkFull: 0.48,      // ...and whole at this one (the shorts are below)
    describeTop: 3,      // muscles named in the figure's description
  });

  // ---------- counting ----------
  const isDate = value => typeof value === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(value);
  function weekly() {
    if (root.weeklySets) return root.weeklySets;
    if (typeof require === 'function') return require('./weekly-sets.js');
    throw new Error('weekly-sets.js is needed');
  }
  // The page's library, parsed once (loadExerciseCatalog parses about 220 KB of markup each call).
  let pageCatalog = null;
  function defaultCatalog() {
    if (pageCatalog) return pageCatalog;
    try { pageCatalog = typeof root.loadExerciseCatalog === 'function' ? root.loadExerciseCatalog() : null; } catch { pageCatalog = null; }
    return pageCatalog ?? [];
  }
  // A period's edge: 'YYYY-MM-DD', or null / undefined for none. Anything else (a Date, a time stamp) is a mistake that
  // would otherwise quietly count every workout, so it throws.
  function edge(value, which) {
    if (value === null || value === undefined) return null;
    if (!isDate(value)) throw new TypeError(`muscleStimulus.compute: ${which} must be 'YYYY-MM-DD', got ${String(value)}`);
    return value;
  }

  // workouts: saved workouts. from, to: 'YYYY-MM-DD', both days counted (either may be left out; any other value throws
  // a TypeError). catalog: the library ([{ id, tags }]); in a page it defaults to loadExerciseCatalog().
  // Returns { muscles: [{ key, name, label, primarySets, secondarySets, sets, role, stimulus, level }], max, from, to,
  // workouts, sets, unknown }. muscles are in the list's order, as weekly-sets.js sorts them: most main sets first, then
  // most assisting (secondary) sets, then by name (describe and legendText sort by stimulus themselves). label, sets (= the main sets)
  // and role are weekly-sets.js's names, so weeklySets.rowText(muscle) words a row the same way.
  function compute(workouts, period = {}, catalog) {
    const W = weekly();
    const list = catalog === undefined ? defaultCatalog() : (catalog ?? []);
    const from = edge(period?.from, 'from');
    const to = edge(period?.to, 'to');
    const shown = (Array.isArray(workouts) ? workouts : []).filter(workout => isDate(workout?.date)
      && (!from || workout.date >= from) && (!to || workout.date <= to));
    // weekly-sets.js counts a Monday week at a time; the period's workouts are counted week by week and added up.
    const weeks = [...new Set(shown.map(workout => W.weekStart(workout.date)))].sort();
    const byKey = new Map();
    let count = 0;
    let sets = 0;
    let unknown = 0;
    for (const monday of weeks) {
      const week = W.weekSets(shown, list, monday);
      count += week.workouts;
      sets += week.sets;
      unknown += week.unknown;
      for (const muscle of week.muscles) {
        const entry = byKey.get(muscle.key) ?? { key: muscle.key, name: muscle.label, label: muscle.label, primarySets: 0, secondarySets: 0 };
        entry.primarySets += muscle.primarySets;
        entry.secondarySets += muscle.secondarySets;
        byKey.set(muscle.key, entry);
      }
    }
    const muscles = [...byKey.values()].filter(muscle => muscle.primarySets || muscle.secondarySets).map(muscle => ({
      ...muscle,
      sets: muscle.primarySets,
      role: muscle.primarySets ? 'primary' : 'secondary',
      stimulus: stimulusOf(muscle),
    }));
    const max = muscles.reduce((top, muscle) => Math.max(top, muscle.stimulus), 0);
    for (const muscle of muscles) muscle.level = levelOf(muscle.stimulus, max);
    muscles.sort(listOrder);
    return { muscles, max, from, to, workouts: count, sets, unknown };
  }
  const listOrder = (a, b) => b.primarySets - a.primarySets || b.secondarySets - a.secondarySets || a.name.localeCompare(b.name);
  const darkestFirst = (a, b) => b.stimulus - a.stimulus || listOrder(a, b);
  const stimulusOf = muscle => muscle.primarySets * WEIGHTS.primary + muscle.secondarySets * WEIGHTS.secondary;
  // 0..1, proportional to the most-trained muscle; 0 for no sets and when nothing was trained.
  const levelOf = (stimulus, max) => (max > 0 && stimulus > 0 ? Math.min(1, stimulus / max) : 0);
  // The place on the color ramp: 0 for no sets, else from the floor up to 1.
  const rampOf = level => (level > 0 ? settings.floor + (1 - settings.floor) * Math.min(1, level) : 0);

  // ---------- color (OKLab / OKLCH, Bjorn Ottosson's matrices) ----------
  const toLinear = c => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
  const toGamma = c => (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055);
  function oklchToLinear(L, C, h) {
    const a = C * Math.cos(h * Math.PI / 180);
    const b = C * Math.sin(h * Math.PI / 180);
    const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
    const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
    const s = (L - 0.0894841775 * a - 1.2914855480 * b) ** 3;
    return [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
      -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
      -0.0041960863 * l - 0.7034186147 * m + 1.7076147010 * s];
  }
  const inGamut = rgb => rgb.every(c => c >= -1e-6 && c <= 1 + 1e-6);
  // An OKLCH color as sRGB 0..255, its chroma lowered (hue and lightness kept) if sRGB cannot show it.
  function oklchToRgb(L, C, h) {
    let rgb = oklchToLinear(L, C, h);
    if (!inGamut(rgb)) {
      let low = 0;
      let high = C;
      for (let i = 0; i < 20; i++) {
        const mid = (low + high) / 2;
        if (inGamut(oklchToLinear(L, mid, h))) low = mid; else high = mid;
      }
      rgb = oklchToLinear(L, low, h);
    }
    return rgb.map(c => Math.round(Math.min(1, Math.max(0, toGamma(c))) * 255));
  }
  // sRGB 0..255 -> OKLab [L, a, b], for distances and tests.
  function rgbToOklab([r, g, b]) {
    const [R, G, B] = [r, g, b].map(c => toLinear(c / 255));
    const l = Math.cbrt(0.4122214708 * R + 0.5363325363 * G + 0.0514459929 * B);
    const m = Math.cbrt(0.2119034982 * R + 0.6806995451 * G + 0.1073969566 * B);
    const s = Math.cbrt(0.0883024619 * R + 0.2817188376 * G + 0.6299787005 * B);
    return [0.2104542553 * l + 0.7936177850 * m - 0.0040720468 * s,
      1.9779984951 * l - 2.4285922050 * m + 0.4505937099 * s,
      0.0259040371 * l + 0.7827717662 * m - 0.8086757660 * s];
  }
  const grayL = gray => Math.cbrt(toLinear(gray / 255));
  const NEUTRAL_L = grayL(settings.neutralGray);

  // A pixel of the figure, grey value 0..255, painted at ramp place t (0..1): sRGB [r, g, b] 0..255.
  function shade(gray, t) {
    const Lb = grayL(gray);
    if (!(t > 0)) return [gray, gray, gray];
    const place = Math.min(1, t);
    const dark = Math.min(1, Math.max(0, (settings.darkFrom - Lb) / (settings.darkFrom - settings.darkFull)));
    const L = Lb + (settings.targetL - Lb) * settings.pull * place - settings.shortsDrop * place * dark;
    return oklchToRgb(L, settings.chroma * place, settings.hue);
  }
  const hex = rgb => '#' + rgb.map(c => c.toString(16).padStart(2, '0')).join('');
  // The color a muscle at this level shows on the figure's reference grey, as '#rrggbb'. Level 0 is that grey.
  const color = level => hex(shade(settings.neutralGray, rampOf(level)));

  // The legend's steps, from no sets to the most-trained muscle. The words say what the colors mean (P5).
  const legendSteps = [[0, 'No sets'], [0.25, 'Fewer sets'], [0.5, 'Some'], [0.75, 'More'], [1, 'Most sets']];
  const legend = () => legendSteps.map(([level, label]) => ({ level, color: color(level), label }));
  // The continuous ramp for a gradient: n + 1 colors from the faintest trained muscle to the most trained.
  const rampStops = (n = 16) => Array.from({ length: n + 1 }, (_, i) => color(i / n || Number.EPSILON));

  // ---------- words ----------
  const plural = (count, word) => `${count} ${word}${count === 1 ? '' : 's'}`;
  // The figure's words name muscles without numbers (lead's ruling, 2026-12-09: the counts under the figure are main
  // sets only, and the Workout section shows no count of assisting sets). So the darkest muscles are named in the
  // order of their color (stimulus), and nothing can contradict the list's numbers.
  const darkest = result => (result?.muscles ?? []).filter(muscle => muscle.level > 0).sort(darkestFirst);
  // The figure's description: the darkest muscles by name, then how many more are colored, then what the color means.
  function describe(result, top = settings.describeTop) {
    const muscles = darkest(result);
    if (!muscles.length) return 'No sets in this period, so no muscle is colored.';
    const named = muscles.slice(0, top).map(muscle => muscle.name).join(', ');
    const rest = muscles.length - top;
    const more = rest > 0 ? ` ${plural(rest, 'more muscle')} ${rest === 1 ? 'is' : 'are'} colored more lightly.` : '';
    return `Darkest on the figure: ${named}.${more} Darker color means more training.`;
  }
  // The legend's sentence: what the color means, how a set counts toward it, and that the figure turns.
  const turn = 'Drag the figure to turn it.';
  const meaning = `Darker color means more training. A set counts fully for the muscles it mainly works and a quarter for the muscles that assist. ${turn}`;
  function legendText(result) {
    if (result && !darkest(result).length) return `No sets in this period, so the figure stays grey. ${turn}`;
    return meaning;
  }

  // ---------- painting (browser only) ----------
  // The figure: anatomy-turntable.js builds a stage of eight frames ([data-rotation-frame]), one per view, each an
  // <img> of the grey model. paint() puts one <canvas class="stimulus-layer"> over each frame's image: the pixels of
  // the model under the painted muscles, colored by shade(). The turntable's own amber and cyan spans are removed.
  // The muscles' shapes are the turntable's own atlas, read by asking it to paint each muscle once (cached).
  const LEVELS = 64;            // ramp places kept in the lookup table (finer than the eye can tell apart)
  let lut = null;               // [gray * LEVELS + place] -> r, g, b
  function lookup() {
    if (lut) return lut;
    lut = new Uint8ClampedArray(256 * LEVELS * 3);
    for (let gray = 0; gray < 256; gray++) {
      for (let place = 0; place < LEVELS; place++) {
        const [r, g, b] = shade(gray, place / (LEVELS - 1));
        lut.set([r, g, b], (gray * LEVELS + place) * 3);
      }
    }
    return lut;
  }
  const figureNames = muscle => {
    const regions = root.weeklySets?.figureRegions ?? {};
    return regions[muscle.name] ?? [muscle.name];
  };
  const shapes = new Map(); // `${view}|${name}` -> [[x, y, w, h]] in percent of the frame (centre, full size)
  function readShapes(stage, names) {
    const turntable = root.anatomyTurntable;
    const missing = names.filter(name => !shapes.has(`${stage.querySelector('[data-rotation-frame]')?.dataset.rotationFrame}|${name}`));
    if (!missing.length) return true;
    if (!turntable?.paint) return false;
    for (const name of missing) {
      turntable.paint(stage, [[name, 'Primary']]);
      for (const frame of stage.querySelectorAll('[data-rotation-frame]')) {
        shapes.set(`${frame.dataset.rotationFrame}|${name}`, [...frame.querySelectorAll('.rotation-muscle-overlay')]
          .map(span => ['left', 'top', 'width', 'height'].map(side => parseFloat(span.style[side]) || 0)));
      }
    }
    turntable.paint(stage, []);
    return true;
  }

  const reduced = () => root.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? true;
  // One scratch canvas for every read (the image's greys, the strength map), resized only when needed: iPhone Safari
  // caps the memory all canvases may hold and frees dropped ones late, so none is made per paint but the layers.
  let scratch = null;
  function scratchContext(width, height) {
    scratch ??= document.createElement('canvas');
    if (scratch.width !== width || scratch.height !== height) { scratch.width = width; scratch.height = height; }
    const context = scratch.getContext('2d', { willReadFrequently: true });
    context.setTransform(1, 0, 0, 1, 0, 0);
    context.globalCompositeOperation = 'source-over';
    context.clearRect(0, 0, width, height);
    return context;
  }
  // A layer taken off the figure gives its memory back at once.
  const release = layer => { layer.remove(); layer.width = 0; layer.height = 0; };
  const figureGray = new WeakMap(); // frame -> { size, gray, alpha } of its image at that size
  function grayOf(frame, image, width, height) {
    const kept = figureGray.get(frame);
    if (kept && kept.size === width) return kept;
    const context = scratchContext(width, height);
    if (frame.classList.contains('rotation-mirrored')) { context.translate(width, 0); context.scale(-1, 1); }
    context.drawImage(image, 0, 0, width, height);
    const data = context.getImageData(0, 0, width, height).data;
    const gray = new Uint8Array(width * height);
    const alpha = new Uint8Array(width * height);
    for (let i = 0, p = 0; p < gray.length; i += 4, p++) {
      // The page shows the model through CSS grayscale(1): the same weights on the sRGB values.
      gray[p] = Math.round(0.2126 * data[i] + 0.7152 * data[i + 1] + 0.0722 * data[i + 2]);
      alpha[p] = data[i + 3];
    }
    const made = { size: width, gray, alpha };
    figureGray.set(frame, made);
    return made;
  }

  // One frame's layer. regions: [[x, y, w, h, t]]. Resolves once drawn (after its image has loaded).
  function drawFrame(frame, regions, width, token) {
    const height = width * 2;
    const image = frame.querySelector('img');
    // A broken image is complete too (naturalWidth 0): that view is left unpainted rather than waited for.
    const ready = !image || image.complete ? Promise.resolve()
      : new Promise(resolve => { image?.addEventListener('load', resolve, { once: true }); image?.addEventListener('error', resolve, { once: true }); if (!image) resolve(); });
    return ready.then(() => {
      if (token !== paintToken.get(frame.closest('[data-rotation-stage]')) || !image?.naturalWidth) return;
      const { gray, alpha } = grayOf(frame, image, width, height);
      // The strength map: each region a soft ellipse (solid to half its radius, fading to its edge, as the
      // turntable's own paint), combined by the strongest ('lighten'), never added.
      const context = scratchContext(width, height);
      context.fillStyle = '#000';
      context.fillRect(0, 0, width, height);
      context.globalCompositeOperation = 'lighten';
      for (const [x, y, w, h, t] of regions) {
        const value = Math.round(t * 255);
        const gradient = context.createRadialGradient(0, 0, 0, 0, 0, 1);
        gradient.addColorStop(0, `rgba(${value},${value},${value},1)`);
        gradient.addColorStop(0.5, `rgba(${value},${value},${value},1)`);
        gradient.addColorStop(1, `rgba(${value},${value},${value},0)`);
        context.save();
        context.translate(x / 100 * width, y / 100 * height);
        context.scale(Math.max(w / 200 * width, 0.5), Math.max(h / 200 * height, 0.5));
        context.fillStyle = gradient;
        context.beginPath();
        context.arc(0, 0, 1, 0, Math.PI * 2);
        context.fill();
        context.restore();
      }
      const strength = context.getImageData(0, 0, width, height).data;
      const table = lookup();
      const layer = document.createElement('canvas');
      layer.width = width;
      layer.height = height;
      layer.className = 'stimulus-layer';
      layer.setAttribute('aria-hidden', 'true');
      const out = layer.getContext('2d');
      const pixels = out.createImageData(width, height);
      const data = pixels.data;
      for (let p = 0, i = 0; p < gray.length; p++, i += 4) {
        const value = strength[i];
        if (value < 2 || !alpha[p]) continue;
        const at = (gray[p] * LEVELS + Math.round(value / 255 * (LEVELS - 1))) * 3;
        data[i] = table[at];
        data[i + 1] = table[at + 1];
        data[i + 2] = table[at + 2];
        data[i + 3] = alpha[p];
      }
      out.putImageData(pixels, 0, 0);
      // The colors fade in (P3); once the new layer is in, the old one fades out (200 ms), so a muscle the new period
      // did not train fades away rather than vanishing. Reduced motion, or a view out of sight: at once.
      const old = [...frame.querySelectorAll('.stimulus-layer')];
      const still = reduced() || frame.hidden;
      if (!still) layer.dataset.entering = '';
      frame.append(layer);
      if (still) { old.forEach(release); return; }
      layer.getBoundingClientRect(); // the start state is laid out, so the change to opacity 1 is a transition
      requestAnimationFrame(() => {
        delete layer.dataset.entering;
        setTimeout(() => {
          for (const node of old) node.dataset.leaving = '';
          setTimeout(() => old.forEach(release), 220);
        }, 420);
      });
    });
  }

  const paintToken = new WeakMap();
  let describedCount = 0;
  // figureRoot: the stage ([data-rotation-stage], the Progress page's [data-week-stage]) or an element holding it.
  // result: compute()'s. Clears any earlier paint (this module's or the turntable's amber and cyan), colors the
  // muscles, and sets the figure's description in words. Returns a promise that settles once every view is drawn
  // (false when there was no figure to paint).
  function paint(figureRoot, result) {
    const stage = figureRoot?.matches?.('[data-rotation-stage]') ? figureRoot : figureRoot?.querySelector?.('[data-rotation-stage]');
    if (!stage || typeof document === 'undefined') return Promise.resolve(false);
    const trained = (result?.muscles ?? []).filter(muscle => muscle.level > 0);
    // A stage nobody built yet gets the turntable's eight views first (the opening view as a profile picks it).
    if (!stage.querySelector('[data-rotation-frame]') && root.anatomyTurntable?.build) {
      root.anatomyTurntable.build(stage, []);
    }
    const token = {};
    paintToken.set(stage, token);
    describeFigure(stage, result);
    const names = trained.flatMap(figureNames);
    if (!readShapes(stage, names)) return Promise.resolve(false);
    for (const span of stage.querySelectorAll('.rotation-muscle-overlay, .rotation-muscle-lift')) span.remove();
    const frames = [...stage.querySelectorAll('[data-rotation-frame]')];
    if (!frames.length) return Promise.resolve(false);
    const box = stage.getBoundingClientRect().width;
    const width = Math.min(480, Math.max(200, Math.round((box || 150) * Math.min(root.devicePixelRatio || 1, 3) / 2) * 2));
    const regionsOf = frame => trained.flatMap(muscle => figureNames(muscle).flatMap(name =>
      (shapes.get(`${frame.dataset.rotationFrame}|${name}`) ?? []).map(shape => [...shape, rampOf(muscle.level)])));
    openOnDarkest(stage, frames, trained);
    // The view in sight first, the others one at a time after, so the page never stalls. A view that fails is left
    // unpainted; the others still draw.
    const ordered = [...frames.filter(frame => !frame.hidden), ...frames.filter(frame => frame.hidden)];
    let chain = Promise.resolve();
    const drawn = ordered.map((frame, index) => {
      chain = chain.then(() => new Promise(resolve => (index ? setTimeout(resolve, 0) : resolve())))
        .then(() => (paintToken.get(stage) === token ? drawFrame(frame, regionsOf(frame), width, token) : null))
        .catch(error => { console.warn('muscleStimulus: a view could not be painted', error); });
      return chain;
    });
    return Promise.all(drawn).then(() => paintToken.get(stage) === token);
  }

  // The opening view: until anatomy-rotation.js has added its turn button (it then owns the view, which stays where you
  // turned it), show the front or the back by the darkest muscle: the side that shows it, else the side with more
  // paint (the sum of its regions' ramp places); a tie keeps the back, as the turntable does.
  function openOnDarkest(stage, frames, trained) {
    if (stage.querySelector(':scope > .rotation-tap') || !trained.length) return;
    const front = frames.find(frame => frame.dataset.rotationFrame === 'Front');
    const back = frames.find(frame => frame.dataset.rotationFrame === 'Back');
    if (!front || !back) return;
    const [top] = [...trained].sort(darkestFirst);
    const shows = (frame, muscle) => figureNames(muscle).some(name => shapes.get(`${frame.dataset.rotationFrame}|${name}`)?.length);
    const weight = frame => trained.reduce((sum, muscle) => sum + figureNames(muscle)
      .reduce((n, name) => n + (shapes.get(`${frame.dataset.rotationFrame}|${name}`)?.length ?? 0), 0) * rampOf(muscle.level), 0);
    const [onFront, onBack] = [shows(front, top), shows(back, top)];
    const chosen = onFront !== onBack ? (onFront ? front : back) : (weight(front) > weight(back) ? front : back);
    for (const frame of frames) frame.hidden = frame !== chosen;
  }

  // The figure's accessible description: a hidden paragraph beside the stage, named by aria-describedby on the stage
  // (a named group) and on the turn button anatomy-rotation.js puts in it (what has focus). anatomy-rotation.js
  // clears the stage's aria-describedby when it starts (and takes over the element it names as its tap hint), so on
  // a page still loading the names are set once every deferred script has run.
  function describeFigure(stage, result) {
    let note = stage.parentElement?.querySelector(':scope > [data-stimulus-description]');
    if (!note) {
      note = document.createElement('p');
      note.hidden = true;
      note.dataset.stimulusDescription = '';
      note.id = `stimulus-description-${++describedCount}`;
      stage.after(note);
    }
    note.textContent = describe(result);
    const name = () => {
      for (const node of [stage, stage.querySelector(':scope > .rotation-tap')]) {
        if (!node) continue;
        const ids = new Set((node.getAttribute('aria-describedby') ?? '').split(/\s+/).filter(Boolean));
        ids.add(note.id);
        node.setAttribute('aria-describedby', [...ids].join(' '));
      }
    };
    if (pageReady) name(); else waiting.push(name);
  }
  // Deferred scripts run while readyState is already 'interactive', so readiness is DOMContentLoaded itself (or load,
  // for a copy of this file added after it).
  let pageReady = typeof document === 'undefined' || document.readyState === 'complete';
  const waiting = [];
  const ready = () => { if (pageReady) return; pageReady = true; for (const run of waiting.splice(0)) run(); };
  if (!pageReady) {
    document.addEventListener('DOMContentLoaded', ready, { once: true });
    root.addEventListener?.('load', ready, { once: true });
  }

  // The legend: a "No sets" grey chip, then the continuous ramp from a few sets to the most-trained muscle, with
  // words at both ends and a sentence on what it means. result (optional) names the muscle the scale is measured to.
  function renderLegend(container, result) {
    if (!container || typeof document === 'undefined') return null;
    const make = (tag, className, text) => {
      const node = document.createElement(tag);
      if (className) node.className = className;
      if (text) node.textContent = text;
      return node;
    };
    const steps = legend();
    const scale = make('div', 'stimulus-legend-scale');
    scale.setAttribute('role', 'img');
    scale.setAttribute('aria-label', 'Color scale: grey for no sets, then pale to deep violet from fewer sets to the most sets.');
    const none = make('span', 'stimulus-legend-none');
    none.style.backgroundColor = steps[0].color;
    const bar = make('span', 'stimulus-legend-bar');
    bar.style.backgroundImage = `linear-gradient(to right, ${rampStops().join(', ')})`;
    scale.append(none, bar);
    const words = make('div', 'stimulus-legend-words');
    words.setAttribute('aria-hidden', 'true');
    const ends = make('span', 'stimulus-legend-ends');
    ends.append(make('span', '', steps[1].label), make('span', '', steps.at(-1).label));
    words.append(make('span', 'stimulus-legend-none-label', steps[0].label), ends);
    const text = make('p', 'stimulus-legend-text', legendText(result));
    const box = make('div', 'stimulus-legend');
    box.append(scale, words, text);
    container.replaceChildren(box);
    return box;
  }

  const api = {
    WEIGHTS, settings, compute, color, legend, paint, renderLegend,
    describe, legendText, stimulusOf, levelOf, rampOf, shade, rampStops, rgbToOklab, oklchToRgb,
  };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.muscleStimulus = api;
})(typeof window === 'object' ? window : globalThis);
