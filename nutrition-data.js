// Nutrition: the arithmetic and the checks behind the Food tab.
// Spec: the Nutrition notes in the vault one level up (Vision Board/2 Roadmap/Nutrition), decisions D1 to D58.
// Plain data and arithmetic. It reads no storage, touches no page and changes nothing it is given.
// Tests: node tools/test-nutrition.cjs
(function (root) {
  'use strict';

  // Every judgment number is here, so a different answer is one edit.
  const settings = {
    servingStep: 0.5,         // − and + on the amount step
    mostServings: 100,
    mostGrams: 10000,          // one entry, in g or ml
    recentDays: 14,            // "recent" in the food list: used in the last 14 days
    tombstones: 5000,          // the newest kept (D9)
    nameLength: 120,
    // A new food's numbers: per 100 g or ml, and per serving.
    per100: { kcal: 1000, grams: 100 },
    perServing: { kcal: 5000, grams: 500 },
    servingSize: 5000,         // the largest named serving, in g or ml
    quick: { kcal: 10000, grams: 1000 },
    mealItems: 100,            // the most items one meal holds
    backupRemindDays: 14,      // Home's backup reminder, as for workouts
    // "These numbers don't add up": kcal and 4P + 4C + 9F differ by more than both of these.
    mismatchShare: 0.2,
    mismatchKcal: 30,
  };

  // The largest totals one entry can have: the most servings of the largest per-serving food.
  const limits = { entryKcal: settings.perServing.kcal * settings.mostServings, entryGrams: settings.perServing.grams * settings.mostServings };

  const slots = ['breakfast', 'lunch', 'dinner', 'snacks'];
  const slotNames = { breakfast: 'Breakfast', lunch: 'Lunch', dinner: 'Dinner', snacks: 'Snacks' };
  const bases = ['g', 'ml', 'serving'];
  const macros = ['protein', 'carbs', 'fat'];

  // ---------- numbers ----------
  // Rounding through 12 significant digits first, so 1.005-style float noise never flips a digit.
  const clean = n => Number(Number(n).toPrecision(12));
  const round0 = n => Math.round(clean(n));
  const round1 = n => Math.round(clean(n * 10)) / 10;
  const isAmount = n => typeof n === 'number' && Number.isFinite(n) && n >= 0;

  // A typed number. A decimal comma works as well as a point ("12,5" is 12.5), for phones set to
  // European formats. Blank gives null; anything else that is not a plain number gives NaN.
  function parseNumber(text) {
    if (typeof text === 'number') return Number.isFinite(text) ? text : NaN;
    if (text === null || text === undefined) return null;
    const trimmed = String(text).trim();
    if (!trimmed) return null;
    if (!/^(?:\d+(?:[.,]\d*)?|[.,]\d+)$/.test(trimmed)) return NaN;
    return Number(trimmed.replace(',', '.'));
  }

  const kcalFromMacros = (protein, carbs, fat) => round0(4 * (protein || 0) + 4 * (carbs || 0) + 9 * (fat || 0));

  // ---------- fibre and net carbs (D127, D128) ----------
  // A food may carry its fibre (nutrients.fibre, grams per 100 or per serving) and whether its label's carbs include
  // that fibre (nutrients.fibreInCarbs): true on US and Canadian labels ("Total carbohydrate"), false on EU and UK labels
  // (EU Regulation 1169/2011, Annex I: carbohydrate is what the body metabolises; fibre is its own line), null when you
  // are not sure. Net carbs take the fibre off only when the label's carbs include it; otherwise the carbs are already net
  // (EU) or counted as given (not sure: the stricter count).
  const isFibre = n => n && isAmount(n.fibre);
  const netCarbsOf = n => (isFibre(n) && n.fibreInCarbs === true ? round1(Math.max(0, (n.carbs || 0) - n.fibre)) : round1(n?.carbs || 0));
  // Calories from the macros, with fibre at 2 kcal a gram (EU Annex XIV) when it is known which side of the carbs it is on.
  function foodKcal(n) {
    if (!isFibre(n) || (n.fibreInCarbs !== true && n.fibreInCarbs !== false)) return kcalFromMacros(n.protein, n.carbs, n.fat);
    const digested = n.fibreInCarbs ? Math.max(0, (n.carbs || 0) - n.fibre) : (n.carbs || 0);
    return round0(4 * (n.protein || 0) + 4 * digested + 2 * n.fibre + 9 * (n.fat || 0));
  }

  // True when the typed calories and 4P + 4C + 9F differ by more than 20 percent of the typed
  // calories and by more than 30 kcal. Only a quiet note: fibre and alcohol make real labels differ.
  // fibre: { fibre, fibreInCarbs } when the food has them, so the fibre counts at 2 kcal a gram (D128).
  function numbersDisagree(kcal, protein, carbs, fat, fibre = null) {
    const worked = fibre ? foodKcal({ protein, carbs, fat, ...fibre }) : kcalFromMacros(protein, carbs, fat);
    const gap = Math.abs(kcal - worked);
    return gap > settings.mismatchKcal && gap > settings.mismatchShare * kcal;
  }

  // ---------- days (D4) ----------
  const pad = n => String(n).padStart(2, '0');
  const isDay = key => typeof key === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(key) && dayKey(fromDay(key)) === key;
  // The phone's local calendar date, as Home's weigh-ins use it.
  const dayKey = (date = new Date()) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
  const fromDay = key => { const [y, m, d] = key.split('-').map(Number); return new Date(y, m - 1, d, 12); };
  const addDays = (key, count) => { const date = fromDay(key); date.setDate(date.getDate() + count); return dayKey(date); };

  // "Today", "Yesterday", "Tomorrow" or the weekday; and the date in the app's en-US style, "Wed, Dec 2"
  // (with the year when it is not this year's).
  function dayTitle(key, today) {
    if (key === today) return 'Today';
    if (key === addDays(today, -1)) return 'Yesterday';
    if (key === addDays(today, 1)) return 'Tomorrow';
    return fromDay(key).toLocaleDateString('en-US', { weekday: 'long' });
  }
  function dayDate(key, today) {
    const sameYear = key.slice(0, 4) === today.slice(0, 4);
    return fromDay(key).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', ...(sameYear ? {} : { year: 'numeric' }) });
  }
  // Next goes up to today, or up to the latest day with entries when that is later (a backup from
  // another time zone, say).
  const lastDay = (today, latestEntryDay) => (isDay(latestEntryDay) && latestEntryDay > today ? latestEntryDay : today);
  // D30: back in the foreground on a new date, a screen that showed "today" moves to the new today.
  // A day picked on purpose stays.
  const dayAfterReturn = (shown, todayBefore, todayNow) => (shown === todayBefore ? todayNow : shown);

  // ---------- meal slots (D3) ----------
  // 04:00 to 10:59 breakfast, 11:00 to 15:59 lunch, 17:00 to 20:59 dinner, the rest snacks.
  function slotAt(hours, minutes = 0) {
    const at = hours * 60 + minutes;
    if (at >= 4 * 60 && at < 11 * 60) return 'breakfast';
    if (at >= 11 * 60 && at < 16 * 60) return 'lunch';
    if (at >= 17 * 60 && at < 21 * 60) return 'dinner';
    return 'snacks';
  }
  const slotFromTime = (date = new Date()) => slotAt(date.getHours(), date.getMinutes());

  // ---------- amounts and totals (D7, D8) ----------
  // A food's numbers as an entry keeps them: per 100 g or ml, or per 1 serving when base is 'serving'.
  // gPerMl (D175): a gram food's weight per ml, when one of its servings is a cup or a spoon, so the entry can still be
  // shown and edited in cups later. Kept only when known; older copies of the app ignore it.
  function perOf(food, servingIndex = 0) {
    const serving = food.servings?.[servingIndex];
    const n = food.nutrients;
    // The fibre and its label rule go with the entry's own copy (D8), so net carbs stay right after the food changes.
    const fibre = isFibre(n) ? { fibre: n.fibre, fibreInCarbs: n.fibreInCarbs === true || n.fibreInCarbs === false ? n.fibreInCarbs : null } : {};
    const density = densityOf(food);
    return {
      base: food.base,
      nutrients: { kcal: n.kcal, protein: n.protein, carbs: n.carbs, fat: n.fat, ...fibre },
      servingSize: food.base === 'serving' ? null : (serving?.size ?? null),
      ...(density ? { gPerMl: density } : {}),
    };
  }

  // ---------- units (D175 to D180) ----------
  // What is stored never changes: an entry's amount is in g, ml or servings, as before, so backups and older copies of
  // the app keep working. Every other unit is a conversion to those, done once when you log, plus a display note on the
  // entry (shown: { amount, unit }) that older copies ignore.
  // Weights and volumes: US customary, exact (NIST Handbook 44): 1 oz = 28.349523125 g, 1 lb = 453.59237 g,
  // 1 fl oz = 29.5735295625 ml, 1 tsp = 1/6 fl oz, 1 tbsp = 1/2 fl oz, 1 cup = 8 fl oz.
  const measures = {
    g: { dim: 'g', size: 1, name: 'g', names: 'g' },
    oz: { dim: 'g', size: 28.349523125, name: 'oz', names: 'oz' },
    lb: { dim: 'g', size: 453.59237, name: 'lb', names: 'lb' },
    ml: { dim: 'ml', size: 1, name: 'mL', names: 'mL' },
    'fl-oz': { dim: 'ml', size: 29.5735295625, name: 'fl oz', names: 'fl oz' },
    tsp: { dim: 'ml', size: 4.92892159375, name: 'tsp', names: 'tsp' },
    tbsp: { dim: 'ml', size: 14.78676478125, name: 'tbsp', names: 'tbsp' },
    cup: { dim: 'ml', size: 236.5882365, name: 'cup', names: 'cups' },
  };
  const unitSettings = {
    mostShown: 100000,   // the largest number a display note may hold
    shownSlack: 0.05,    // a display note counts only when it converts to the stored amount within this (in g or ml)
    densityLeast: 0.02,  // g per ml: anything outside these is a typing error, never a food (popcorn is 0.034)
    densityMost: 5,
    densitySpread: 1.15, // a food's cup and spoon servings that disagree by more than this give no cups or spoons
  };
  const isMeasure = unit => typeof unit === 'string' && Object.hasOwn(measures, unit);
  // A serving name that is a volume, "1 cup", "0.5 cup, chopped", "2 tbsp", "1 1/2 tsp", "100 ml": { count, unit } or null.
  const volumeName = /^\s*(\d+(?:[.,]\d+)?|\d+\s*\/\s*\d+|\d+\s+\d+\s*\/\s*\d+)\s*(cups?|c\.|tbsps?|tbs|tablespoons?|tsps?|teaspoons?|fl\.?\s*oz|fluid\s+ounces?|ml|millilit(?:er|re)s?)(?![a-z])/i;
  function readCount(text) {
    const t = String(text).replace(',', '.').trim();
    const mixed = t.match(/^(\d+)\s+(\d+)\s*\/\s*(\d+)$/);
    if (mixed) return Number(mixed[3]) > 0 ? Number(mixed[1]) + Number(mixed[2]) / Number(mixed[3]) : NaN;
    const fraction = t.match(/^(\d+)\s*\/\s*(\d+)$/);
    if (fraction) return Number(fraction[2]) > 0 ? Number(fraction[1]) / Number(fraction[2]) : NaN;
    return Number(t);
  }
  // plain: nothing after the unit but perhaps its size in brackets ("1 cup", "1 cup (8 fl oz)"); "1 cup, whipped" or
  // "1 cup, with hulls" is not plain.
  const plainRest = /^\s*(\(\s*[\d.,/ ]+\s*(fl\.?\s*oz|ml|g|oz)\s*\))?\s*$/i;
  function volumeOf(label) {
    const text = String(label ?? '');
    const match = volumeName.exec(text);
    if (!match) return null;
    const count = readCount(match[1]);
    const word = match[2].toLowerCase().replace(/\s+/g, ' ');
    const unit = /^c/.test(word) ? 'cup' : /^(tbs|tablespoon)/.test(word) ? 'tbsp' : /^(tsp|teaspoon)/.test(word) ? 'tsp' : /^(fl|fluid)/.test(word) ? 'fl-oz' : 'ml';
    return Number.isFinite(count) && count > 0 ? { count, unit, plain: plainRest.test(text.slice(match[0].length)) } : null;
  }
  const isDensity = d => typeof d === 'number' && Number.isFinite(d) && d >= unitSettings.densityLeast && d <= unitSettings.densityMost;
  // A gram food's weight per ml (review 2, M2): from its servings named as a volume, the plain ones ("1 cup", "1 tbsp")
  // when it has any, else all of them; when those disagree by more than 15 % (cheddar's cup diced, shredded and melted)
  // there is none, so the food offers its named cups but no bare cups or spoons; else the first by cups, spoons, fl oz,
  // ml. "1 cup = 240 g" gives 1.0144. Null for an ml or per-serving food, or when no serving says.
  function densityOf(food) {
    if (!food || food.base !== 'g' || !Array.isArray(food.servings)) return null;
    const order = ['cup', 'tbsp', 'tsp', 'fl-oz', 'ml'];
    const all = food.servings.map(serving => ({ serving, volume: volumeOf(serving?.label) }))
      .filter(item => item.volume && isAmount(item.serving.size) && item.serving.size > 0)
      .map(item => ({ ...item, density: clean(item.serving.size / (item.volume.count * measures[item.volume.unit].size)) }));
    const candidates = all.some(item => item.volume.plain) ? all.filter(item => item.volume.plain) : all;
    if (!candidates.length) return null;
    const values = candidates.map(item => item.density);
    if (Math.max(...values) / Math.min(...values) > unitSettings.densitySpread) return null;
    const found = [...candidates].sort((a, b) => order.indexOf(a.volume.unit) - order.indexOf(b.volume.unit))[0];
    return isDensity(found.density) ? Math.round(found.density * 10000) / 10000 : null;
  }

  // Every unit a food (or an entry's own copy) can be logged in. source: { base, servings, gPerMl }.
  // Gives [{ key, kind: 'serving', index, label, size } | { key, kind: 'measure', unit, label, toBase }], servings first
  // (the label's serving is servings[0]). A gram food offers g, oz and lb, and cups and spoons only with a weight per ml
  // (D176); an ml food offers mL, fl oz, tsp, tbsp and cup, and weights only with a weight per ml; a per-serving food
  // offers its servings only.
  // A bare unit is left out when the food has its own plain serving of one of it ("1 tbsp (15 g)" beside "tbsp"): the
  // food's own tablespoon is the one to use (review 2, M2; review 1, O1). A per-serving food with no usable serving
  // still offers "1 serving" (review 2, S3: a restored record the checks accept).
  function unitChoices({ base, servings = [], gPerMl = null }) {
    const choices = [];
    const list = Array.isArray(servings) ? servings : [];
    list.forEach((serving, index) => {
      if (!serving || !isText(serving.label)) return;
      if (base === 'serving' || (isAmount(serving.size) && serving.size > 0)) choices.push({ key: `serving-${index}`, kind: 'serving', index, label: serving.label, size: base === 'serving' ? null : serving.size });
    });
    if (base === 'serving' && !choices.length) choices.push({ key: 'serving-0', kind: 'serving', index: 0, label: '1 serving', size: null });
    if (base !== 'g' && base !== 'ml') return choices;
    const density = isDensity(gPerMl) ? gPerMl : null;
    const ownUnits = new Set(choices.map(choice => volumeOf(choice.label)).filter(v => v && v.plain && v.count === 1).map(v => v.unit));
    for (const [unit, m] of Object.entries(measures)) {
      let toBase = null;
      if (m.dim === base) toBase = m.size;
      else if (density) toBase = base === 'g' ? m.size * density : m.size / density;
      if (toBase && (unit === base || !ownUnits.has(unit))) choices.push({ key: unit, kind: 'measure', unit, label: m.name, toBase });
    }
    // The food's own unit first among the measures (g on a gram food, mL on a drink).
    const own = choices.findIndex(choice => choice.key === base);
    const firstMeasure = choices.findIndex(choice => choice.kind === 'measure');
    if (own > firstMeasure) choices.splice(firstMeasure, 0, ...choices.splice(own, 1));
    return choices;
  }
  const foodUnits = food => unitChoices({ base: food.base, servings: food.servings, gPerMl: densityOf(food) });

  // A typed amount in a unit: "1.5", "1,5", "1/2" or "1 1/2" (cups and spoons are often fractions). Servings and the
  // food's own unit keep to 0.1 as before; other units to 0.001, so a quarter cup stays a quarter cup. The iPhone's
  // decimal keypad has no "/", so the amount step also has quarter, third, half and three-quarter buttons.
  function readUnitAmount(text, choice) {
    const raw = String(text ?? '').trim();
    if (!raw) return { error: choice.kind === 'serving' ? 'Type how many servings.' : `Type the amount in ${choice.label}.` };
    const value = /^\d+(?:[.,]\d*)?$|^[.,]\d+$|^\d+\s*\/\s*\d+$|^\d+\s+\d+\s*\/\s*\d+$/.test(raw) ? readCount(raw) : NaN;
    if (!Number.isFinite(value)) return { error: 'Use a number, like 1.5 or 0.25.' };
    const fine = choice.kind === 'measure' && choice.toBase !== 1;
    // Three decimals for other units, so a third or an eighth of a cup is exact enough (review 2, O6).
    const rounded = fine ? Math.round(clean(value * 1000)) / 1000 : round1(value);
    if (rounded <= 0) return { error: 'Use a number above 0.' };
    if (choice.kind === 'serving' && rounded > settings.mostServings) return { error: `That is more than ${fmtInt(settings.mostServings)} servings.` };
    if (choice.kind === 'measure' && round1(rounded * choice.toBase) > settings.mostGrams) return { error: 'That is more than this app can log at once.' };
    if (choice.kind === 'measure' && round1(rounded * choice.toBase) <= 0) return { error: 'That amount is too small to log.' };
    return { value: rounded };
  }

  // What is stored for a typed amount in a unit (D175): { amount, unit, servingIndex, shown } with unit 'g', 'ml' or
  // 'serving' as always; shown is the display note, only for a unit other than the stored one.
  function storedAmount(choice, value, base) {
    if (choice.kind === 'serving') return { amount: value, unit: 'serving', servingIndex: choice.index, shown: null };
    const amount = round1(value * choice.toBase);
    return { amount, unit: base, servingIndex: 0, shown: choice.unit === base ? null : { amount: value, unit: choice.unit } };
  }

  // An entry's (or meal item's) display note, when it still describes the stored amount (D177): a known unit, the entry
  // in g or ml, and the note converting to the stored amount. Anything else (an older copy changed the amount, a copy
  // without gPerMl) gives null, and the entry shows in g or ml as before.
  // of (2026-12-17): the unit was switched and nothing typed, so the exact g or ml was kept and the note is that amount
  // rounded as the field shows it (to 0.01, to 0.1 in g or ml: "0.22 lb" for 100 g). It holds only while the stored amount is still exactly of.
  // Notes without it are judged as before; older copies ignore it and show g or ml.
  const noteHolds = (shown, amount, toBase) => Math.abs(round1(shown.amount * toBase) - amount) <= unitSettings.shownSlack;
  const noteKept = (shown, amount, toBase) => isAmount(shown.of) && shown.of === amount
    && Math.abs(shown.amount - amount / toBase) <= (['g', 'ml'].includes(shown.unit) ? 0.0501 : 0.0051) + 0.05 / toBase;
  // What the amount step stores when only the unit was switched: exact, in the base unit, and value, the number on screen.
  function keptAmount(choice, value, exact, base) {
    const amount = round1(exact);
    if (choice.unit === base) return { amount, unit: base, servingIndex: 0, shown: null };
    const shown = { amount: value, unit: choice.unit };
    return { amount, unit: base, servingIndex: 0, shown: noteHolds(shown, amount, choice.toBase) ? shown : { ...shown, of: amount } };
  }
  function shownOf(record) {
    const shown = record?.shown;
    const per = record?.per;
    if (!shown || typeof shown !== 'object' || !per || !isMeasure(shown.unit) || record.unit !== per.base || (per.base !== 'g' && per.base !== 'ml')) return null;
    if (!isAmount(shown.amount) || shown.amount <= 0 || shown.amount > unitSettings.mostShown || shown.unit === per.base) return null;
    const choice = unitChoices({ base: per.base, servings: [], gPerMl: per.gPerMl }).find(item => item.key === shown.unit);
    if (!choice || !isAmount(record.amount)) return null;
    if (noteHolds(shown, record.amount, choice.toBase)) return { amount: shown.amount, unit: shown.unit };
    return noteKept(shown, record.amount, choice.toBase) ? { amount: shown.amount, unit: shown.unit, of: shown.of } : null;
  }
  // "1.5 cups", "0.25 cup", "3 oz": plural only above 1.
  const unitText = (amount, unit) => `${round1(amount) === amount ? fmtCount(amount) : amount.toLocaleString('en-US', { maximumFractionDigits: 2 })} ${!isMeasure(unit) ? unit : amount <= 1 ? measures[unit].name : measures[unit].names}`;

  // The unit choice and the typed amount the amount step opens on for an entry being edited (D178): its display note when
  // it still holds, its serving, else its g or ml. choices: unitChoices of the entry's copy.
  function entryStart(entry, choices) {
    const shown = shownOf(entry);
    if (shown) {
      const choice = choices.find(item => item.key === shown.unit);
      if (choice) return { choice, value: shown.amount, ...(shown.of ? { exact: shown.of } : {}) };
    }
    if (entry.unit === 'serving') {
      const choice = choices.find(item => item.kind === 'serving' && item.label === (entry.servingLabel || '1 serving') && (entry.per.base === 'serving' || item.size === entry.per.servingSize))
        ?? choices.find(item => item.kind === 'serving');
      if (choice) return { choice, value: entry.amount };
    }
    const own = choices.find(item => item.key === entry.per.base) ?? choices[0];
    return { choice: own, value: own?.kind === 'serving' ? 1 : entry.amount };
  }
  // The units an entry can be edited in: its own copy's (its serving, g or ml, cups with a weight per ml), plus the
  // food's other servings when the food is still in My foods (food may be null).
  function entryUnits(entry, food = null) {
    if (!entry?.per) return [];
    const own = entry.per.base === 'serving' || entry.per.servingSize > 0 ? [{ label: entry.servingLabel || '1 serving', size: entry.per.base === 'serving' ? null : entry.per.servingSize }] : [];
    const more = food && food.base === entry.per.base && Array.isArray(food.servings)
      ? food.servings.filter(serving => serving && isText(serving.label) && (entry.per.base === 'serving' ? false : serving.size > 0) &&
        !own.some(o => o.label === serving.label && o.size === serving.size)) : [];
    return unitChoices({ base: entry.per.base, servings: [...own, ...more], gPerMl: isDensity(entry.per.gPerMl) ? entry.per.gPerMl : densityOf(food) });
  }

  // How many times the stored numbers count for an amount, or null when the unit does not fit.
  function factor(per, amount, unit) {
    if (!per || !isAmount(amount)) return null;
    if (per.base === 'serving') return unit === 'serving' ? amount : null;
    if (unit === 'serving') return per.servingSize > 0 ? amount * per.servingSize / 100 : null;
    return unit === per.base ? amount / 100 : null;
  }

  // Rounded as an entry stores them: kcal whole, grams to 0.1 (D8).
  function totalsFor(per, amount, unit) {
    const times = factor(per, amount, unit);
    if (times === null) return null;
    const totals = {
      kcal: round0(per.nutrients.kcal * times),
      protein: round1(per.nutrients.protein * times),
      carbs: round1(per.nutrients.carbs * times),
      fat: round1(per.nutrients.fat * times),
    };
    // The fibre eaten, only for a food that has it (D128): the entry keeps it next to its carbs.
    if (isFibre(per.nutrients)) totals.fibre = round1(per.nutrients.fibre * times);
    // Numbers too large to be real (or not numbers at all) are never written: no Infinity or NaN in a record.
    return Object.values(totals).every(value => Number.isFinite(value) && value <= limits.entryKcal) ? totals : null;
  }

  // Day and slot totals are sums of the stored, rounded values, so the rows add up to what is shown.
  function sumTotals(entries) {
    const total = { kcal: 0, protein: 0, carbs: 0, fat: 0 };
    for (const entry of entries) {
      total.kcal += entry.kcal || 0;
      for (const key of macros) total[key] += entry[key] || 0;
    }
    total.kcal = round0(total.kcal);
    for (const key of macros) total[key] = round1(total[key]);
    return total;
  }

  // The day's entries by slot, oldest first. An entry with an unknown slot shows under Snacks.
  function bySlot(entries) {
    const out = Object.fromEntries(slots.map(slot => [slot, []]));
    for (const entry of entries) out[slots.includes(entry.slot) ? entry.slot : 'snacks'].push(entry);
    for (const slot of slots) out[slot].sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt)));
    return out;
  }

  // ---------- entries ----------
  // shown (D175): the unit you typed the amount in, when it is not g, ml or a serving ({ amount: 1.5, unit: 'cup' }). It
  // is kept only when it converts to the stored amount.
  function makeEntry({ food, amount, unit, servingIndex = 0, day, slot, id, now, shown = null }) {
    const per = perOf(food, servingIndex);
    const totals = totalsFor(per, amount, unit);
    if (!totals) return null;
    // The serving's name is kept whatever the unit, so an entry logged in grams can still be edited
    // as "1 pot" later (it goes with per.servingSize).
    const serving = food.servings?.[servingIndex];
    const entry = {
      id, v: 1, day, slot, kind: 'food', foodId: food.id, mealId: null, mealRun: null, mealName: null,
      name: food.name, amount, unit, servingLabel: serving ? serving.label : null,
      per, ...totals, createdAt: now, updatedAt: now,
    };
    const note = shownOf({ ...entry, shown });
    return note ? { ...entry, shown: note } : entry;
  }

  function makeQuickEntry({ values, day, slot, id, now }) {
    return {
      id, v: 1, day, slot, kind: 'quick', foodId: null, mealId: null, mealRun: null, mealName: null,
      name: values.name, amount: null, unit: null, servingLabel: null, per: null,
      kcal: values.kcal, protein: values.protein, carbs: values.carbs, fat: values.fat, createdAt: now, updatedAt: now,
    };
  }

  // A new amount is worked out from the entry's own copy of the food's numbers, never from the food,
  // so editing or deleting the food later never changes a past day.
  // serving (D178): another serving of the food picked while editing ({ label, size }); shown: the new display note.
  // An old display note never stays on a changed amount.
  // gPerMl: the food's weight per ml, for an older entry whose copy has none, so a note in cups can be kept (review 2, O5).
  function reamount(entry, amount, unit, now, { shown = null, serving = null, gPerMl = null } = {}) {
    let per = serving && entry.per.base !== 'serving' && serving.size > 0 ? { ...copyPer(entry.per), servingSize: serving.size } : entry.per;
    if (shown && isDensity(gPerMl) && !isDensity(per.gPerMl) && per.base === 'g') per = { ...copyPer(per), gPerMl };
    const totals = totalsFor(per, amount, unit);
    if (!totals) return null;
    const { shown: before, ...rest } = entry;
    const next = { ...rest, per, ...(serving ? { servingLabel: serving.label } : {}), amount, unit, ...totals, updatedAt: now };
    const note = shownOf({ ...next, shown });
    return note ? { ...next, shown: note } : next;
  }

  const fmtInt = n => round0(n).toLocaleString('en-US');
  const fmtGrams = n => round1(n).toLocaleString('en-US', { maximumFractionDigits: 1 });
  const fmtCount = n => round1(n).toLocaleString('en-US', { maximumFractionDigits: 2 });

  // "180 g", "250 ml", "1.5 × 1 bar (68 g)", "2 × 1 slice".
  // With a display note (D175): "1.5 cups (355 g)", "3 oz (85 g)".
  function amountText(entry) {
    if (entry.kind === 'quick' || entry.unit === null) return 'Quick add';
    const shown = entry.per ? shownOf(entry) : null;
    if (shown) return `${unitText(shown.amount, shown.unit)} (${fmtGrams(entry.amount)} ${entry.unit})`;
    if (entry.unit !== 'serving') return `${fmtGrams(entry.amount)} ${entry.unit}`;
    const label = entry.servingLabel || '1 serving';
    const size = entry.per?.servingSize;
    return `${fmtCount(entry.amount)} × ${label}${size ? ` (${fmtInt(entry.amount * size)} ${entry.per.base})` : ''}`;
  }

  // ---------- my foods ----------
  const words = text => String(text ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
  const time = value => { const at = Date.parse(value); return Number.isFinite(at) ? at : 0; };

  // Recent first (used in the last 14 days, latest first), then by how often used, then by name.
  function foodOrder(foods, nowMs) {
    const since = nowMs - settings.recentDays * 864e5;
    const recent = foods.filter(food => time(food.lastUsedAt) >= since && time(food.lastUsedAt) > 0)
      .sort((a, b) => time(b.lastUsedAt) - time(a.lastUsedAt));
    const rest = foods.filter(food => !recent.includes(food))
      .sort((a, b) => (b.useCount || 0) - (a.useCount || 0) || words(a.name).localeCompare(words(b.name)));
    return [...recent, ...rest];
  }

  // Every typed word must appear in the name or brand. Accents and case are ignored.
  function searchFoods(foods, query, nowMs) {
    const wanted = words(query).split(/\s+/).filter(Boolean);
    const found = wanted.length ? foods.filter(food => {
      const text = words(`${food.name} ${food.brand ?? ''}`);
      return wanted.every(word => text.includes(word));
    }) : foods;
    return foodOrder(found, nowMs);
  }

  // The amount the step opens on: the one used last time for this food, if it still fits.
  function startAmount(food) {
    const last = food.lastAmount;
    if (last && isAmount(last.amount) && last.amount > 0) {
      if (last.unit === 'serving' && food.servings?.[last.servingIndex ?? 0] && (food.base === 'serving' || food.servings[last.servingIndex ?? 0].size > 0)) {
        return { amount: last.amount, unit: 'serving', servingIndex: last.servingIndex ?? 0 };
      }
      if (last.unit === food.base && food.base !== 'serving') return { amount: last.amount, unit: food.base, servingIndex: 0 };
    }
    if (food.base === 'serving') return { amount: 1, unit: 'serving', servingIndex: 0 };
    if (food.servings?.[0]?.size > 0) return { amount: 1, unit: 'serving', servingIndex: 0 };
    return { amount: 100, unit: food.base, servingIndex: 0 };
  }

  // A food after it is logged: its last amount, when, and how often. shown: the unit typed, when not g, ml or a serving
  // (D175), so the next time opens on "1.5 cups" again; older copies of the app ignore it.
  const usedFood = (food, { amount, unit, servingIndex = 0, shown = null }, now) => ({
    ...food, lastAmount: { amount, unit, servingIndex: unit === 'serving' ? servingIndex : 0, ...(shown ? { shown: { amount: shown.amount, unit: shown.unit, ...(shown.of ? { of: shown.of } : {}) } } : {}) },
    lastUsedAt: now, useCount: (food.useCount || 0) + 1,
  });

  // The unit and typed amount the amount step opens on (D179): the one used last time (in the unit you typed it in, when
  // that unit still fits the food), else the label's serving (servings[0], "1 pot (150 g)", "1 large (50 g)"), else 100 g
  // or ml. Gives { choice, value } from foodUnits(food).
  function startUnit(food, choices = foodUnits(food)) {
    const last = food.lastAmount;
    const shown = last?.shown;
    if (last && last.unit === food.base && shown && isMeasure(shown.unit)) {
      const choice = choices.find(item => item.key === shown.unit);
      if (choice && isAmount(shown.amount) && shown.amount > 0) {
        if (noteHolds(shown, last.amount, choice.toBase)) return { choice, value: shown.amount };
        if (noteKept(shown, last.amount, choice.toBase)) return { choice, value: shown.amount, exact: shown.of };
      }
    }
    const start = startAmount(food);
    if (start.unit === 'serving') {
      const choice = choices.find(item => item.kind === 'serving' && item.index === start.servingIndex) ?? choices.find(item => item.kind === 'serving');
      if (choice) return { choice, value: start.amount };
    }
    const own = choices.find(item => item.key === food.base) ?? choices[0];
    return { choice: own, value: own?.kind === 'serving' ? 1 : start.unit === food.base ? start.amount : 100 };
  }

  // ---------- editing a food as you log it (2026-12-09) ----------
  // The one line under the calories when a gram food offers no cups or spoons (review 1, S2), or null: only where a
  // custom amount can be added (canAdd; not the entry editor nor the meal picker), and not when the food already names a
  // cup or spoon among its servings ("1 cup, mashed"). A drink and a per-serving food get no line. choices: what the
  // amount step offers (foodUnits).
  function unitGap(choices, base, { canAdd = true } = {}) {
    if (!canAdd || base !== 'g') return null;
    const list = choices ?? [];
    if (list.some(choice => choice.kind === 'measure' && measures[choice.unit]?.dim === 'ml')) return null;
    if (list.some(choice => choice.kind === 'serving' && volumeOf(choice.label))) return null;
    return 'No cups or spoons for this food yet. Add one with Custom amount.';
  }

  // A food from a database (USDA or Open Food Facts) changed in My foods' form becomes yours from that save on (review
  // 1, Must 1): its numbers or base changed, so it is no longer the database's. USDA: source 'own', copiedFrom naming
  // the original, no usdaId (the generic list shows the untouched original again). Open Food Facts: the barcode stays
  // (a scan still opens yours), source 'own' and copiedFrom. Anything else (a name, a serving added) keeps the record as
  // it was. Foods already stored are never rewritten until you save an edit. before: the stored food; after: the record
  // the form would save.
  function editedFood(before, after) {
    const fromDb = before && (before.source === 'usda' || before.source === 'off');
    if (!fromDb) return after;
    const numbers = ['kcal', 'protein', 'carbs', 'fat', 'fibre', 'fibreInCarbs'].some(key => (before.nutrients?.[key] ?? null) !== (after.nutrients?.[key] ?? null));
    if (!numbers && before.base === after.base) return after;
    const id = before.source === 'usda' ? before.usdaId : before.barcode || before.offCode;
    const { usdaId, offCode, ...rest } = after;
    const kept = before.source === 'off' && offCode !== undefined ? { offCode } : {};
    return { ...rest, ...kept, source: 'own', ...(typeof id === 'string' && /^[A-Za-z0-9._:-]{1,200}$/.test(id) ? { copiedFrom: { source: before.source, id } } : {}) };
  }

  // Save as my food (P14): what you typed for the copy. raw: { name, label, size } (size in the food's g or ml; a
  // per-serving food keeps its servings, so label and size are not asked). Gives { ok, name, serving } or { ok: false, errors }.
  function readOwnCopy(raw, base) {
    const errors = {};
    const name = tidy(raw?.name);
    if (!name) errors.name = 'Give your food a name.';
    else if (name.length > settings.nameLength) errors.name = `Keep it under ${settings.nameLength} characters.`;
    let serving = null;
    if (base !== 'serving') {
      const label = tidy(raw?.label);
      const size = parseNumber(raw?.size);
      if (!label) errors.label = 'Name your amount, like 1 medium.';
      else if (label.length > settings.nameLength) errors.label = 'Keep it shorter.';
      if (size === null || Number.isNaN(size) || round1(size) <= 0) errors.size = 'Use a number above 0.';
      else if (size > settings.servingSize) errors.size = `That is more than ${fmtInt(settings.servingSize)} ${base}.`;
      if (!errors.label && !errors.size) serving = { label, size: round1(size) };
    }
    return Object.keys(errors).length ? { ok: false, errors } : { ok: true, name, serving };
  }

  // Your own copy of a food (USDA, Open Food Facts or one of yours): the same numbers, your name for it, your amount
  // first (the default next time), its other servings after; a new id, source 'own', no barcode or USDA id (so a scan or
  // the generic list still finds the original), and copiedFrom naming the original. The original is never changed: a
  // new record is made from copies of its parts. Passes checkFoodRecord.
  function ownCopy(food, { id, now, name, serving = null }) {
    const servings = (Array.isArray(food.servings) ? food.servings : []).map(s => ({ label: s.label, size: s.size }));
    const list = serving && food.base !== 'serving'
      ? [{ label: serving.label, size: serving.size }, ...servings.filter(s => s.label.toLowerCase() !== serving.label.toLowerCase())]
      : servings;
    const fromId = food.source === 'usda' && food.usdaId ? food.usdaId
      : food.source === 'off' && (food.barcode || food.offCode) ? food.barcode || food.offCode : food.id;
    // The food's own id is always named as one of yours (review 2, C1).
    const copiedFrom = typeof fromId === 'string' && /^[A-Za-z0-9._:-]{1,200}$/.test(fromId) ? { source: fromId === food.id || !isText(food.source, 40) ? 'own' : food.source, id: fromId } : null;
    return {
      id, v: 1, name, brand: isText(food.brand) ? food.brand : null, base: food.base, nutrients: JSON.parse(JSON.stringify(food.nutrients)),
      servings: list, lastAmount: null, barcode: null, source: 'own', ...(copiedFrom ? { copiedFrom } : {}),
      createdAt: now, updatedAt: now, lastUsedAt: null, useCount: 0,
    };
  }

  // A meal's totals in its header (2026-12-09): kcal, protein, carbs (net carbs on a Keto or Lower carb day, as the
  // day's line counts them) and fat, and a reference for its kcal (P16; review 1, S1): with a calorie target, its share
  // of the target ("8 % of target", stable all day); with none, its share of what was eaten, only when two or more meals
  // have food (one meal alone would always say 100 %). entries: the meal's; day: the whole day's; target: the day's
  // targets record or null.
  function slotTotals(entries, day = entries, target = null) {
    const totals = sumTotals(entries);
    const summary = daySummary(day, target);
    const net = summary.macros.find(line => line.key === 'carbs')?.net ? netCarbsTotal(entries) : null;
    const carbs = net ?? totals.carbs;
    const goal = summary.hasTarget ? target.kcal : null;
    const meals = new Set(day.map(entry => (slots.includes(entry.slot) ? entry.slot : 'snacks'))).size;
    let share = null;
    let of = null;
    if (entries.length && goal > 0) { share = round0(totals.kcal / goal * 100); of = 'target'; }
    else if (entries.length && meals >= 2 && summary.totals.kcal > 0) { share = round0(totals.kcal / summary.totals.kcal * 100); of = 'day'; }
    const carbWord = net !== null ? 'Net C' : 'C';
    return {
      kcal: totals.kcal, protein: totals.protein, carbs, fat: totals.fat, net: net !== null, share, of,
      kcalText: `${fmtInt(totals.kcal)} kcal`,
      macroText: `P ${fmtGrams(totals.protein)} g · ${carbWord} ${fmtGrams(carbs)} g · F ${fmtGrams(totals.fat)} g`,
      shareText: share === null ? null : of === 'target' ? `${share} % of target` : `${share} % of the day`,
      label: `${fmtInt(totals.kcal)} kcal${share === null ? '' : of === 'target' ? `, ${share} percent of your calorie target` : `, ${share} percent of the day's calories`}; protein ${fmtGrams(totals.protein)} grams, ${net !== null ? 'net carbs' : 'carbs'} ${fmtGrams(carbs)} grams, fat ${fmtGrams(totals.fat)} grams`,
    };
  }

  // A small win (P2): whether a day's total of key went from under its target to at or over it, so the line "Protein
  // target reached" shows once, on the food that reached it. before, after: the day's entries.
  function winCrossed(before, after, target, key = 'protein') {
    const aim = target && isAmount(target[key]) ? target[key] : null;
    if (!(aim > 0) || !(target.kcal > 0)) return false;
    return sumTotals(before)[key] < aim && sumTotals(after)[key] >= aim;
  }

  // − and + move along the half-serving grid, from 0.5 to 100.
  function stepServings(count, direction) {
    const step = settings.servingStep;
    const grid = direction > 0 ? Math.floor(clean(count / step)) * step + step : Math.ceil(clean(count / step)) * step - step;
    return Math.min(settings.mostServings, Math.max(step, round1(grid)));
  }

  // ---------- reading what was typed ----------
  const tidy = text => String(text ?? '').replace(/\s+/g, ' ').trim();

  // One typed number: blank is null; a bad or too large number is an error message.
  // integer: a field where a decimal can only be a typo (calories as a target, feet, a year): refused, not rounded.
  function readNumber(text, most, whole, integer = false) {
    // "1,200" in a whole-number field is a thousands comma, not 1.2: refused rather than read as 1. "1.800" is the
    // same number written with a thousands point (much of Europe): refused rather than read as 2 (review 2026-12-03).
    if (whole && /^\s*\d{1,3},\d{3}\s*$/.test(String(text ?? ''))) return { error: 'Type it without a comma, like 1200.' };
    if (whole && /^\s*\d{1,3}\.\d{3}\s*$/.test(String(text ?? ''))) return { error: 'Type it without a point, like 1200.' };
    const value = parseNumber(text);
    if (value === null) return { value: null };
    if (Number.isNaN(value)) return { error: 'Use a number, like 12.5.' };
    if (integer && !Number.isInteger(value)) return { error: 'Use a whole number.' };
    if (value > most) return { error: `That is more than ${fmtInt(most)}.` };
    return { value: whole ? round0(value) : round1(value) };
  }

  // The new food form. raw: { name, brand, base, kcal, protein, carbs, fat, servings: [{ label, size }] }, all as typed,
  // and (2e) fibre (optional, as typed), fibreInCarbs (true, false or null: the label's carbs include the fibre) and
  // needMacros (a food from Open Food Facts: protein, carbs and fat must each be typed, 0 included, never taken as 0, D125).
  // Gives { ok, errors: { field: message }, food: { name, brand, base, nutrients, servings }, workedKcal, disagree }.
  // nutrients has fibre and fibreInCarbs only when a fibre was typed, so a food without it is exactly as before.
  function readFood(raw) {
    const errors = {};
    const name = tidy(raw.name);
    const brand = tidy(raw.brand);
    const base = bases.includes(raw.base) ? raw.base : 'g';
    if (!name) errors.name = 'Give the food a name.';
    else if (name.length > settings.nameLength) errors.name = `Keep the name under ${settings.nameLength} characters.`;
    if (brand.length > settings.nameLength) errors.brand = `Keep the brand under ${settings.nameLength} characters.`;
    const limit = base === 'serving' ? settings.perServing : settings.per100;
    const typed = {};
    for (const key of ['kcal', ...macros]) {
      const read = readNumber(raw[key], key === 'kcal' ? limit.kcal : limit.grams, key === 'kcal');
      if (read.error) errors[key] = read.error;
      typed[key] = read.value ?? null;
    }
    if (!Object.keys(errors).some(key => key !== 'name' && key !== 'brand') && Object.values(typed).every(value => value === null)) {
      errors.kcal = 'Type the calories, or at least one of protein, carbs and fat.';
    }
    if (raw.needMacros) {
      for (const key of macros) if (typed[key] === null && !errors[key]) errors[key] = 'Not given. Type it from the label (0 is fine).';
    }
    const nutrients = { kcal: typed.kcal, protein: typed.protein ?? 0, carbs: typed.carbs ?? 0, fat: typed.fat ?? 0 };
    // Fibre (2e, D128): optional. With a label that counts it in the carbs, it can't be more than the carbs.
    const fibreRead = readNumber(raw.fibre, limit.grams, false);
    if (fibreRead.error) errors.fibre = fibreRead.error;
    else if (fibreRead.value !== null) {
      const inCarbs = raw.fibreInCarbs === true || raw.fibreInCarbs === false ? raw.fibreInCarbs : null;
      nutrients.fibre = fibreRead.value;
      nutrients.fibreInCarbs = inCarbs;
      if (inCarbs && fibreRead.value > nutrients.carbs && !errors.carbs) errors.fibre = 'This label counts fibre in the carbs, so fibre can\'t be more than the carbs.';
    }
    const workedKcal = typed.kcal === null;
    if (workedKcal) nutrients.kcal = foodKcal(nutrients);
    if (workedKcal && nutrients.kcal > limit.kcal && !errors.kcal) errors.kcal = `That is more than ${fmtInt(limit.kcal)} kcal.`;
    const disagree = !workedKcal && typed.kcal !== null &&
      numbersDisagree(nutrients.kcal, nutrients.protein, nutrients.carbs, nutrients.fat, isFibre(nutrients) ? { fibre: nutrients.fibre, fibreInCarbs: nutrients.fibreInCarbs } : null);

    const servings = [];
    const rows = Array.isArray(raw.servings) ? raw.servings : [];
    if (base === 'serving') {
      servings.push({ label: tidy(rows[0]?.label) || '1 serving', size: null });
      if (servings[0].label.length > settings.nameLength) errors['serving-0-label'] = 'Keep it shorter.';
    } else {
      rows.forEach((row, index) => {
        const label = tidy(row.label);
        const size = parseNumber(row.size);
        if (!label && size === null) return; // an empty row is ignored
        if (size === null) errors[`serving-${index}-size`] = `Type the serving's weight in ${base}.`;
        else if (Number.isNaN(size) || round1(size) <= 0) errors[`serving-${index}-size`] = 'Use a number above 0, like 45.';
        else if (size > settings.servingSize) errors[`serving-${index}-size`] = `That is more than ${fmtInt(settings.servingSize)} ${base}.`;
        if (label.length > settings.nameLength) errors[`serving-${index}-label`] = 'Keep it shorter.';
        servings.push({ label: label || '1 serving', size: Number.isFinite(size) ? round1(size) : null });
      });
    }
    const ok = Object.keys(errors).length === 0;
    return { ok, errors, food: { name, brand: brand || null, base, nutrients, servings }, workedKcal, disagree };
  }

  // Quick add. raw: { name, kcal, protein, carbs, fat } as typed. At least one number is needed, and
  // blank calories are worked out from the macros. Quick adds are never saved as foods.
  function readQuick(raw) {
    const errors = {};
    const typed = {};
    for (const key of ['kcal', ...macros]) {
      const read = readNumber(raw[key], key === 'kcal' ? settings.quick.kcal : settings.quick.grams, key === 'kcal');
      if (read.error) errors[key] = read.error;
      typed[key] = read.value ?? null;
    }
    const name = tidy(raw.name) || 'Quick add';
    if (name.length > settings.nameLength) errors.name = `Keep the name under ${settings.nameLength} characters.`;
    const values = { name, kcal: typed.kcal, protein: typed.protein ?? 0, carbs: typed.carbs ?? 0, fat: typed.fat ?? 0 };
    const workedKcal = typed.kcal === null;
    if (workedKcal) values.kcal = kcalFromMacros(values.protein, values.carbs, values.fat);
    if (!errors.kcal && !values.kcal && !values.protein && !values.carbs && !values.fat) {
      errors.kcal = 'Type at least one number above 0.';
    }
    return { ok: Object.keys(errors).length === 0, errors, values, workedKcal };
  }

  // The amount field: grams or ml, or a number of servings.
  function readAmount(text, unit) {
    const value = parseNumber(text);
    const most = unit === 'serving' ? settings.mostServings : settings.mostGrams;
    if (value === null) return { error: unit === 'serving' ? 'Type how many servings.' : `Type the amount in ${unit}.` };
    if (Number.isNaN(value)) return { error: 'Use a number, like 120.5.' };
    if (round1(value) <= 0) return { error: 'Use a number above 0.' };
    if (value > most) return { error: `That is more than ${fmtInt(most)}${unit === 'serving' ? ' servings' : ` ${unit}`}.` };
    return { value: round1(value) };
  }

  // ---------- saved meals (2b, second commit) ----------
  // A meal is a named list of items. Each item keeps its own copy of the numbers it was made with (per, and its
  // rounded totals, D8), so a meal still works if a food in it is edited or deleted. Logging a meal gives every item
  // its own entry with the same copy, sharing one mealRun id, so one item can still be changed or removed that day.
  // The weight per ml goes with the copy (D177), so a meal or Copy yesterday still shows "1.5 cups".
  const copyPer = per => (per ? { base: per.base, nutrients: { ...per.nutrients }, servingSize: per.servingSize ?? null, ...(isDensity(per.gPerMl) ? { gPerMl: per.gPerMl } : {}) } : null);
  // A record's display note, copied, when it still holds; else nothing.
  const shownCopy = record => { const note = shownOf(record); return note ? { shown: note } : {}; };
  const mealItemFromEntry = entry => ({
    foodId: entry.foodId ?? null, name: entry.name, amount: entry.per ? entry.amount : null, unit: entry.per ? entry.unit : null,
    servingLabel: entry.servingLabel ?? null, per: copyPer(entry.per), kcal: entry.kcal, protein: entry.protein, carbs: entry.carbs, fat: entry.fat,
    ...(isAmount(entry.fibre) ? { fibre: entry.fibre } : {}),
    ...shownCopy(entry),
  });
  function mealItemFromFood(food, amount, unit, servingIndex = 0, shown = null) {
    const entry = makeEntry({ food, amount, unit, servingIndex, day: '2000-01-01', slot: 'snacks', id: 'item', now: '', shown });
    return entry ? mealItemFromEntry(entry) : null;
  }
  function readMealName(text) {
    const name = tidy(text);
    if (!name) return { error: 'Give the meal a name.' };
    if (name.length > settings.nameLength) return { error: `Keep the name under ${settings.nameLength} characters.` };
    return { value: name };
  }
  // The meal form: a name and 1 to 100 items. Gives { ok, errors: { name, items }, name }.
  function readMeal({ name, items }) {
    const errors = {};
    const named = readMealName(name);
    if (named.error) errors.name = named.error;
    if (!items.length) errors.items = 'Add at least one item.';
    else if (items.length > settings.mealItems) errors.items = `A meal can hold up to ${settings.mealItems} items.`;
    return { ok: !Object.keys(errors).length, errors, name: named.value ?? null };
  }
  // A new meal, or an edited one when before is the meal as it was (its creation, use and id are kept).
  const makeMeal = ({ id, name, items, now, before = null }) => ({
    id: before?.id ?? id, v: 1, name, items: items.map(item => ({ ...item, per: copyPer(item.per) })),
    createdAt: before?.createdAt ?? now, updatedAt: now, lastUsedAt: before?.lastUsedAt ?? null, useCount: before?.useCount ?? 0,
  });
  const usedMeal = (meal, now) => ({ ...meal, lastUsedAt: now, useCount: (meal.useCount || 0) + 1 });
  // A millisecond apart, so the items keep the meal's order in the slot.
  const later = (now, step) => new Date(Date.parse(now) + step).toISOString();
  function mealEntries(meal, { day, slot, now, makeId }) {
    const run = makeId();
    return meal.items.map((item, index) => ({
      id: makeId(), v: 1, day, slot, kind: item.per ? 'food' : 'quick', foodId: item.foodId ?? null, mealId: meal.id, mealRun: run, mealName: meal.name,
      name: item.name, amount: item.per ? item.amount : null, unit: item.per ? item.unit : null, servingLabel: item.servingLabel ?? null,
      per: copyPer(item.per), kcal: item.kcal, protein: item.protein, carbs: item.carbs, fat: item.fat,
      ...(isAmount(item.fibre) ? { fibre: item.fibre } : {}),
      ...(item.per ? shownCopy(item) : {}),
      createdAt: later(now, index), updatedAt: later(now, index),
    }));
  }
  const mealTotals = meal => sumTotals(meal.items);
  const itemsText = count => `${count} ${count === 1 ? 'item' : 'items'}`;
  function mealLine(meal) {
    const total = mealTotals(meal);
    return `${itemsText(meal.items.length)} · ${fmtInt(total.kcal)} kcal · ${fmtGrams(total.protein)} g protein`;
  }

  // Copy yesterday: every entry of a slot, as new entries on another day. Each keeps its own numbers; items logged
  // together as a meal stay together under a new mealRun of their own.
  function copyEntries(entries, { day, now, makeId }) {
    const runs = new Map();
    return [...entries].sort((a, b) => String(a.createdAt).localeCompare(String(b.createdAt))).map((entry, index) => {
      if (entry.mealRun && !runs.has(entry.mealRun)) runs.set(entry.mealRun, makeId());
      // The display note goes with the copy when it still holds (D177); a stale one is not copied.
      const { shown, ...rest } = entry;
      return { ...rest, id: makeId(), day, mealRun: entry.mealRun ? runs.get(entry.mealRun) : null, per: copyPer(entry.per),
        ...(entry.per ? shownCopy(entry) : {}), createdAt: later(now, index), updatedAt: later(now, index) };
    });
  }

  // A slot's entries in the order logged, with a meal's items kept together: [{ run, mealId, entries }] where run is
  // null for an entry logged on its own.
  function slotGroups(entries) {
    const groups = [];
    const byRun = new Map();
    for (const entry of entries) {
      if (entry.mealRun && byRun.has(entry.mealRun)) { byRun.get(entry.mealRun).entries.push(entry); continue; }
      const group = { run: entry.mealRun ?? null, mealId: entry.mealId ?? null, entries: [entry] };
      if (entry.mealRun) byRun.set(entry.mealRun, group);
      groups.push(group);
    }
    return groups;
  }

  // ---------- targets on screen (2c fills them; the bars are ready) ----------
  // How much of a target is eaten. Going over is shown full and in a neutral colour (D25).
  // A macro target of 0 g is a real target (review 2026-12-03): empty until something is eaten, then full and over.
  function progress(eaten, goal, whole, zeroIsTarget = false) {
    if (!(goal > 0) && !(zeroIsTarget && goal === 0)) return null;
    const rest = whole ? round0(goal - eaten) : round1(goal - eaten);
    const fill = goal === 0 ? (eaten > 0 ? 100 : 0) : Math.min(100, round1(eaten / goal * 100));
    return { fill, left: Math.max(0, rest), over: Math.max(0, -rest), isOver: rest < 0 };
  }

  // Everything a summary of a day shows, as numbers and words, so the Food tab and Home say the same thing.
  // target: { kcal, protein, carbs, fat } or null. Calories that are missing or not above 0 are no target; a macro
  // that is missing (null) is no target for that line, so it shows plain grams with no bar and no "left". A macro
  // target of 0 g is a target (the carbs-below-0 rule can set one): "0 / 0 g", and over once anything is eaten.
  // Gives { totals, empty, hasTarget, kcal: { eaten, text, of, rest, progress, label }, macros: [{ key, name, eaten,
  // text, unit, rest, progress, label }] }. rest is "1,264 left", "120 over", or null with no target.
  const macroNames = { protein: 'Protein', carbs: 'Carbs', fat: 'Fat' };
  function daySummary(entries, target = null) {
    const totals = sumTotals(entries);
    const goal = key => (target && isAmount(target[key]) && (target[key] > 0 || (key !== 'kcal' && target[key] === 0)) ? target[key] : null);
    const kcalGoal = goal('kcal');
    const kcalProgress = progress(totals.kcal, kcalGoal, true);
    const kcalRest = kcalProgress ? (kcalProgress.isOver ? `${fmtInt(kcalProgress.over)} over` : `${fmtInt(kcalProgress.left)} left`) : null;
    const kcal = {
      eaten: totals.kcal,
      text: fmtInt(totals.kcal),
      of: kcalProgress ? `of ${fmtInt(kcalGoal)} kcal` : 'kcal eaten',
      rest: kcalRest,
      progress: kcalProgress,
      label: kcalProgress ? `${fmtInt(totals.kcal)} of ${fmtInt(kcalGoal)} kcal, ${kcalRest}` : `${fmtInt(totals.kcal)} kcal eaten`,
    };
    // Keto and Lower carb: carbs are a limit, a ceiling and not a goal (DS15): "32 / 50 g limit" here and on Home.
    const limited = Boolean(kcalProgress) && limitStyles.includes(styleOf(target));
    // There the carbs line counts net carbs (D128): fibre is taken off only for entries whose label counts it in the carbs.
    const net = limited ? netCarbsTotal(entries) : null;
    const macroLines = macros.map(key => {
      const eaten = key === 'carbs' && net !== null ? net : totals[key];
      const aim = goal(key);
      const line = progress(eaten, aim, false, true);
      const rest = line ? (line.isOver ? `${fmtGrams(line.over)} g over` : `${fmtGrams(line.left)} g left`) : null;
      const limit = line && limited && key === 'carbs';
      return {
        key, name: macroNames[key], eaten, text: fmtGrams(eaten),
        unit: line ? `/ ${fmtGrams(aim)} g${limit ? ' limit' : ''}` : 'g',
        rest, progress: line, limit,
        // net: this line counts net carbs (Keto and Lower carb, D128), so Home can name it "Net carbs".
        net: key === 'carbs' && net !== null,
        // "Protein 89 of 170 grams, 81 left", as the Day Log note words it; "Carbs 32 of 50 gram limit, 18 left".
        label: line ? `${macroNames[key]} ${fmtGrams(eaten)} of ${fmtGrams(aim)} ${limit ? 'gram limit' : 'grams'}, ${line.isOver ? fmtGrams(line.over) + ' over' : fmtGrams(line.left) + ' left'}`
          : `${macroNames[key]} ${fmtGrams(eaten)} grams`,
      };
    });
    // fibreOff: the grams of fibre taken off the carbs that day (0 when none), for the day screen's line (D128).
    return { totals, empty: entries.length === 0, hasTarget: Boolean(kcalProgress), kcal, macros: macroLines, fibreOff: net === null ? 0 : round1(totals.carbs - net) };
  }
  // An entry's net carbs (D128): its carbs, less its fibre when its own copy of the food's numbers says the label counts
  // fibre in the carbs. A quick add, or an entry whose copy has no fibre, counts its carbs as given. The fibre is worked
  // out from that copy and the amount, never taken from the entry's stored fibre, which an older copy of the app leaves
  // as it was when it changes the amount (D136).
  function entryNetCarbs(entry) {
    const n = entry?.per?.nutrients;
    if (!n || n.fibreInCarbs !== true || !isAmount(n.fibre)) return round1(entry?.carbs || 0);
    const fibre = totalsFor(entry.per, entry.amount, entry.unit)?.fibre;
    return isAmount(fibre) ? round1(Math.max(0, (entry.carbs || 0) - fibre)) : round1(entry?.carbs || 0);
  }
  const netCarbsTotal = entries => round1(entries.reduce((sum, entry) => sum + entryNetCarbs(entry), 0));
  // "6 g of fibre taken off your carbs." under the day's totals, on Keto and Lower carb (D128).
  const fibreOffText = grams => (grams > 0 ? `Net carbs: ${fmtGrams(grams)} g of fibre taken off.` : null);

  // ---------- targets (2c) ----------
  // Spec: "Nutrition - Targets" (D12 to D14, D29, D49 to D58). Every function takes the age, never the clock, so the
  // tests never depend on today's date. All maths in kg and cm; the page converts what you type.
  // Body fat, not a height-and-weight index, guides Lose and protein (the owner's direction, 2026-12-03). Numbers marked "provisional" are the lead's
  // rulings on that direction, waiting for a senior reviewer: each is one edit here.
  const targetSettings = {
    lbPerKg: 2.20462,          // the factor workout-storage.js already uses
    cmPerInch: 2.54,
    kcalPerKg: 7700,           // the usual estimate for 1 kg of body weight
    capShare: 0.25,            // a deficit is at most a quarter of your daily energy
    floors: { male: 1500, female: 1200, unsaid: 1500 }, // only ever limits a deficit (D13)
    sexOffset: { male: 5, female: -161, unsaid: -78 },  // Mifflin-St Jeor; prefer not to say is the midpoint (D14)
    // Katch-McArdle when you give your body fat: resting energy = 370 + 21.6 x lean mass in kg (D51).
    leanBase: 370,
    leanPerKg: 21.6,
    bodyFat: [3, 60],          // the field's range in percent; blank is allowed
    proteinPerKg: { lose: 2.0, hold: 1.6, gain: 1.6 },          // per kg of body weight, with no body fat
    proteinPerLeanKg: { lose: 2.5, hold: 2.0, gain: 2.0 },      // per kg of lean mass, with body fat (provisional)
    proteinShare: 0.35,        // protein is never more than this share of the calories, with or without body fat (D60)
    fatShare: 0.25,
    fatFloorPerKg: 0.6,        // per kg of body weight, with no body fat
    fatFloorPerLeanKg: 0.75,   // per kg of lean mass, with body fat (D59)
    leanMinKg: 20,             // a lean mass under this is refused as a typing error (D61)
    lowCarbs: 50,              // under this, a note says the split is low in carbs
    lowBodyFat: { male: 8, female: 16, unsaid: 12 }, // with body fat under this, Lose is not offered (provisional)
    // The age as counted is this year minus the birth year, one year high before your birthday, so each gate asks for
    // the age you are certainly: 15 by the count is certainly 14, 19 is certainly 18 (the owner's direction, D50, D52).
    calculatedFromAge: 15,     // under this, no calculated targets: typing your own only
    adultFromAge: 19,          // under this, one sentence above the numbers; the maths is the same as for an adult
    underEighteenText: 'You\'re under 18, so treat these numbers as a rough guide and check them with a parent or doctor.',
    oldestAge: 120,
    heightCm: [120, 230], heightIn: [47, 90], weightKg: [30, 300], weightLb: [66, 661],
    paces: { lose: [0.25, 0.5, 0.75, 1], gain: [0.25, 0.5] },
    startPace: { lose: 0.5, gain: 0.25 },
    // The largest target a record may hold. 2,500 g is all of 10,000 kcal as protein or carbs. Without body fat the
    // setup's largest result is 9,950 kcal (a count of 15, 230 cm, 300 kg, extremely active, Gain 0.5 %); with body fat
    // a result over 10,000 kcal is refused in the setup (D55).
    most: { kcal: 10000, grams: 2500 },
    recheckKg: 2,              // the "work it out again" prompt, when your weight has moved more than this
    // Diet styles (Diet Styles note, DS1 to DS19, built 2026-12-03). A style never changes calories, only the split.
    styles: {
      // Higher protein: per kg of body weight with no body fat, per kg of lean mass with it (DS5); never over
      // proteinShare of the calories, never under base protein.
      higherProteinPerKg: { lose: 2.4, hold: 2.2, gain: 2.2 },
      higherProteinPerLeanKg: { lose: 3.0, hold: 2.75, gain: 2.75 },
      higherCarbFatShare: 0.20,  // Higher carb: fat a fifth of the calories (DS6), with the fat floor
      lowerCarb: { share: 0.25, most: 150 },   // carbs a quarter of the calories, at most 150 g (DS7)
      keto: { share: 0.10, most: 50 },         // carbs 10 % of the calories, at most 50 g (DS8)
      acsmCarbsPerKg: [5, 7],    // ACSM's carbs for about an hour of training a day, shown next to Higher carb's
      customKetoCarbs: 10,       // Custom with carbs at or under this percent takes Keto's caution (DS10)
      customLowCarbs: 25,        // ... at or under this, Lower carb's
      customHighProtein: 35,     // ... else protein over this percent takes Higher protein's (build review 2026-12-03)
      customLowFat: 20,          // ... else fat under this percent takes the fat line
      idLength: 40,              // the longest style id a record may hold
      appliedLength: 200,        // the longest worked.applied string (the file check's text limit)
    },
  };
  const activities = [
    { key: 'sitting', name: 'Mostly sitting', text: 'Desk job, little walking. Lifting counts here if it is under 3 hours a week.', factor: 1.2 },
    { key: 'light', name: 'Lightly active', text: 'On your feet some of the day, or lifting 3 to 4 times a week.', factor: 1.375 },
    { key: 'moderate', name: 'Moderately active', text: 'Lifting 4 to 5 times a week, or a job on your feet.', factor: 1.55 },
    { key: 'very', name: 'Very active', text: 'Hard training most days, or a physical job.', factor: 1.725 },
    { key: 'extreme', name: 'Extremely active', text: 'A physical job and hard training, or two sessions a day.', factor: 1.9 },
  ];
  const sexes = ['male', 'female', 'unsaid'];
  const goals = ['lose', 'hold', 'gain'];
  const round2 = n => Math.round(clean(n * 100)) / 100;
  const round3 = n => Math.round(clean(n * 1000)) / 1000;
  const round10 = n => Math.round(clean(n / 10)) * 10;
  const kgFrom = (weight, unit) => (unit === 'lb' ? weight / targetSettings.lbPerKg : weight);
  const weightIn = (kg, unit) => (unit === 'lb' ? kg * targetSettings.lbPerKg : kg);
  const hasBodyFat = bodyFat => typeof bodyFat === 'number' && Number.isFinite(bodyFat);
  const leanKgOf = (weightKg, bodyFat) => weightKg * (1 - bodyFat / 100);
  // Under 18: not certainly 18 by the count. Only the one sentence changes (D52).
  const isMinor = age => typeof age === 'number' && age < targetSettings.adultFromAge;
  const floorFor = sex => targetSettings.floors[sexes.includes(sex) ? sex : 'unsaid'];
  // Body fat under the line for your sex (Prefer not to say: the middle one): Lose is not offered.
  const lowBodyFat = (bodyFat, sex) => hasBodyFat(bodyFat) && bodyFat < targetSettings.lowBodyFat[sexes.includes(sex) ? sex : 'unsaid'];
  // Real pace, everywhere a pace is shown after the cap and the floor: kg a week, negative for a gain.
  const realPace = (tdee, kcal) => round3((tdee - kcal) * 7 / targetSettings.kcalPerKg);
  // The rounded age the formula takes: this year minus the birth year (one year high before your birthday).
  const ageFrom = (birthYear, year) => year - birthYear;

  // Protein, carbs and fat for a calorie target. Carbs are what is left, rounded down, so the three never add up to
  // more than the target. When carbs would be below 0 (only hand edits reach this: no worked-out result does since the
  // fat floor follows lean mass, D59): fat drops to its floor, and if protein and fat still come to more than the
  // target, protein is lowered; carbs are what is then left, which is 0 unless dropping the fat alone made room (D42).
  // lowered names what went down, in order.
  function fitMacros({ kcal, protein, fat, fatFloor }) {
    const rest = (p, f) => Math.floor(clean((kcal - 4 * p - 9 * f) / 4));
    if (rest(protein, fat) >= 0) return { protein, carbs: rest(protein, fat), fat, lowered: [] };
    const lowered = [];
    const lowest = round0(fatFloor || 0);
    if (fat > lowest) { fat = lowest; lowered.push('fat'); }
    // A fat floor bigger than the whole target (a tiny hand-typed number): fat takes it all.
    if (9 * fat > kcal) { fat = Math.floor(kcal / 9); if (!lowered.includes('fat')) lowered.push('fat'); }
    if (4 * protein + 9 * fat > kcal) { protein = Math.max(0, Math.floor(clean((kcal - 9 * fat) / 4))); lowered.push('protein'); }
    return { protein, carbs: Math.max(0, rest(protein, fat)), fat, lowered };
  }

  // The targets from your answers. inputs: { sex, age, heightCm, weightKg, activity, goal, pacePercent, bodyFat }, with
  // bodyFat a percent or null. Gives the worked numbers and the final, rounded targets.
  function calculateTargets({ sex, age, heightCm, weightKg, activity, goal, pacePercent, bodyFat = null }) {
    const t = targetSettings;
    const level = activities.find(a => a.key === activity);
    if (!sexes.includes(sex) || !level || !goals.includes(goal)) return null;
    // Resting energy: from your lean mass when you give your body fat (Katch-McArdle), else from your height, weight
    // and age (Mifflin-St Jeor).
    const lean = hasBodyFat(bodyFat) ? leanKgOf(weightKg, bodyFat) : null;
    const bmr = lean !== null ? t.leanBase + t.leanPerKg * lean : 10 * weightKg + 6.25 * heightCm - 5 * age + t.sexOffset[sex];
    const tdee = bmr * level.factor;
    // Under 18 (D52): the same maths as for an adult; only the sentence above the numbers differs.
    const minor = isMinor(age);
    const pace = goal === 'hold' ? 0 : pacePercent;
    const wanted = pace / 100 * weightKg * t.kcalPerKg / 7;   // a day, before the cap and the floor
    const floor = floorFor(sex);
    let raw = tdee;
    let capApplied = false;
    let floorApplied = false;
    let noDeficit = false;
    if (goal === 'lose') {
      const cap = t.capShare * tdee;
      capApplied = wanted > cap;
      const lowest = Math.min(floor, tdee);
      const cut = tdee - Math.min(wanted, cap);
      raw = Math.max(cut, lowest);
      floorApplied = cut < lowest;
      noDeficit = floor >= tdee;
    } else if (goal === 'gain') raw = tdee + wanted;
    const kcal = round10(raw);
    // The fat floor follows lean mass when you give your body fat, else body weight (D59, review 2026-12-03).
    const fatFloor = lean !== null ? t.fatFloorPerLeanKg * lean : t.fatFloorPerKg * weightKg;
    // Protein: per kg of lean mass with body fat, else per kg of body weight; in both, never more than 35 % of the
    // rounded calories (D60, review 2026-12-03).
    const proteinWanted = lean !== null ? round0(t.proteinPerLeanKg[goal] * lean) : round0(t.proteinPerKg[goal] * weightKg);
    const proteinMost = Math.floor(clean(t.proteinShare * kcal / 4));
    const protein = Math.min(proteinWanted, proteinMost);
    const fat = round0(Math.max(kcal * t.fatShare / 9, fatFloor));
    const fit = fitMacros({ kcal, protein, fat, fatFloor });
    const fatFloorApplied = fatFloor > kcal * t.fatShare / 9;
    return {
      method: lean !== null ? 'lean' : 'size', leanKg: lean === null ? null : round3(lean), minor,
      bmr: round2(bmr), tdee: round2(tdee), factor: level.factor, wanted: round2(goal === 'lose' ? -wanted : wanted), change: round2(raw - tdee),
      floor, capApplied, floorApplied, noDeficit, kcal, protein: fit.protein, carbs: fit.carbs, fat: fit.fat,
      // Hold is not a pace: it shows 0 however the rounding falls.
      realPaceKg: goal === 'hold' ? 0 : realPace(tdee, kcal),
      proteinCapped: proteinWanted > proteinMost, proteinWanted, fatFloor: round3(fatFloor),
      fatFloorApplied, lowCarbs: fit.carbs < t.lowCarbs,
      // What the carbs-below-0 rule lowered: kept for safety; no worked-out result reaches it (D59).
      lowered: fit.lowered,
      // More than a record may hold (only with body fat at extreme answers): the setup refuses it (D55).
      tooHigh: kcal > t.most.kcal,
    };
  }

  // ---------- diet styles (Diet Styles note, built 2026-12-03) ----------
  // A style only splits the calorie target into protein, carbs and fat. Base protein (P0), the fat floor and the 35 %
  // cap are calculateTargets' own (committed targets code: the cap applies with and without body fat, and the fat
  // floor is 0.75 g per kg of lean mass with body fat, 0.6 g per kg of body weight without), so Balanced is
  // calculateTargets to the gram.
  const dietStyles = [
    { id: 'balanced', name: 'Balanced', line: 'Protein for your goal, a quarter of calories from fat, the rest carbs.', caution: null },
    { id: 'higherProtein', name: 'Higher protein', line: 'More protein, up to 35 % of calories. Fat stays at a quarter, carbs are the rest.',
      caution: 'If you have kidney disease, check with your doctor before eating more protein.' },
    { id: 'higherCarb', name: 'Higher carb', line: 'Fat at a fifth of calories, the lowest advised for long. The rest carbs.', caution: null },
    { id: 'lowerCarb', name: 'Lower carb', line: 'Carbs at a quarter of calories, at most 150 g; the rest fat.',
      caution: 'If you take medicine for diabetes, check with your doctor first, as your dose may need to change.' },
    { id: 'keto', name: 'Keto', line: 'Carbs at most 50 g. Protein for your goal, the rest fat.',
      caution: 'Check with your doctor first if you take medicine for diabetes or blood pressure, are pregnant or breastfeeding, or have kidney or liver disease.' },
    { id: 'custom', name: 'Custom', line: 'Your own split in percent.', caution: null },
  ];
  const styleById = id => dietStyles.find(style => style.id === id) ?? null;
  const limitStyles = ['lowerCarb', 'keto'];   // carbs are a limit, fat the remainder
  const lowFatLine = 'Fat under 20 % of calories for a long time makes it hard to get some vitamins and essential fats.';
  const sameText = 'Same as Balanced at your calories.';
  const mediterraneanText = 'Mediterranean, vegetarian and vegan eating are about which foods you choose, so any style here works with them.';
  // Changed with 2e (D128): fibre now comes off when the app knows it. The first sentence is kept as it was.
  // Reworded in review 2026-12-08 (S5), so it no longer starts by saying the opposite.
  const netCarbsText = 'This limit counts net carbs (carbs minus fibre). When a food has its fibre and its label counts fibre in the carbs (US and Canadian labels), the fibre is taken off. EU and UK labels already leave fibre out of the carbs, so those count as given. A quick add, or a food with no fibre given, counts its carbs as typed.';

  // What every style starts from, for a calorie target and your answers (a record's inputs or readSetup's values).
  // inputs null (targets you typed): no base protein and no fat floor; only Custom is offered.
  function styleBase(inputs, kcal) {
    const t = targetSettings;
    const cap35 = Math.floor(clean(t.proteinShare * kcal / 4));
    if (!inputs || !goals.includes(inputs.goal) || !(inputs.weightKg > 0)) return { typed: true, kcal, cap35, p0: null, p0Wanted: null, fatFloor: 0, floorF: 0, goal: null, weightKg: null, leanKg: null };
    const lean = hasBodyFat(inputs.bodyFat) ? leanKgOf(inputs.weightKg, inputs.bodyFat) : null;
    const p0Wanted = lean !== null ? round0(t.proteinPerLeanKg[inputs.goal] * lean) : round0(t.proteinPerKg[inputs.goal] * inputs.weightKg);
    const fatFloor = lean !== null ? t.fatFloorPerLeanKg * lean : t.fatFloorPerKg * inputs.weightKg;
    return { typed: false, kcal, cap35, p0: Math.min(p0Wanted, cap35), p0Wanted, fatFloor, floorF: round0(fatFloor), goal: inputs.goal, weightKg: inputs.weightKg, leanKg: lean };
  }

  // Fat as the remainder (Lower carb, Keto), rounded down. Under its floor: fat is the floor, carbs go down first,
  // protein only once carbs reach 0 (DS12).
  function fatRest(kcal, protein, carbs, floorF) {
    const fat = Math.floor(clean((kcal - 4 * protein - 4 * carbs) / 9));
    if (fat >= floorF) return { protein, carbs, fat, applied: [] };
    const low = Math.max(0, Math.min(floorF, Math.floor(clean(kcal / 9))));
    const less = Math.floor(clean((kcal - 4 * protein - 9 * low) / 4));
    if (less >= 0) return { protein, carbs: less, fat: low, applied: ['carbsLowered'] };
    return { protein: Math.max(0, Math.floor(clean((kcal - 9 * low) / 4))), carbs: 0, fat: low, applied: ['carbsLowered', 'proteinLowered'] };
  }
  // Carbs as the remainder: fitMacros, unchanged (fat to its floor, then protein lowered, when carbs would go below 0).
  function carbsRest(kcal, protein, fat, fatFloor) {
    const fit = fitMacros({ kcal, protein, fat, fatFloor });
    const applied = [];
    if (fit.lowered.includes('fat')) applied.push('fatLowered');
    if (fit.lowered.includes('protein')) applied.push('proteinLowered');
    return { protein: fit.protein, carbs: fit.carbs, fat: fit.fat, applied, lowered: fit.lowered };
  }
  // The carbs limit of Lower carb or Keto at a calorie target, or null for the other styles.
  function carbLimit(styleId, kcal) {
    const rule = { lowerCarb: targetSettings.styles.lowerCarb, keto: targetSettings.styles.keto }[styleId];
    return rule ? Math.min(rule.most, Math.floor(clean(rule.share * kcal / 4))) : null;
  }
  // Custom's split: whole percents 0 to 100 that add up to 100. Gives { ok, message, total }.
  function checkSplit(split) {
    const keys = ['carbs', 'protein', 'fat'];
    if (!split || typeof split !== 'object' || Array.isArray(split)) return { ok: false, message: 'Type a percent for carbs, protein and fat.', total: null };
    if (!keys.every(key => Number.isInteger(split[key]) && split[key] >= 0 && split[key] <= 100)) return { ok: false, message: 'Use whole numbers from 0 to 100.', total: null };
    const total = keys.reduce((sum, key) => sum + split[key], 0);
    return total === 100 ? { ok: true, message: null, total } : { ok: false, message: `These add up to ${total} %. They need to add up to 100 %.`, total };
  }
  // The three fields of Custom as typed. Gives { ok, message, split, values: { carbs, protein, fat } (null when not
  // a whole number) }.
  function readSplit(raw) {
    const values = {};
    for (const key of ['carbs', 'protein', 'fat']) {
      const read = readNumber(raw?.[key], 100, true, true);
      values[key] = read.error || read.value === null ? null : read.value;
    }
    if (['carbs', 'protein', 'fat'].some(key => values[key] === null)) return { ok: false, message: 'Type a whole percent from 0 to 100 in each.', split: null, values };
    const split = { carbs: values.carbs, protein: values.protein, fat: values.fat };
    const checked = checkSplit(split);
    return { ok: checked.ok, message: checked.message, split: checked.ok ? split : null, values };
  }
  // Where Custom opens: your current split, protein and fat percent to the nearest whole number, carbs the rest (Q4).
  function splitOf({ kcal, protein, fat }) {
    if (!(kcal > 0)) return { carbs: 50, protein: 25, fat: 25 };
    const p = Math.min(100, Math.max(0, round0((protein ?? 0) * 4 / kcal * 100)));
    const f = Math.min(100 - p, Math.max(0, round0((fat ?? 0) * 9 / kcal * 100)));
    return { carbs: 100 - p - f, protein: p, fat: f };
  }

  // The split for a style: { protein, carbs, fat, applied: [codes], want } (Diet Styles note, the rules table).
  // base: styleBase(inputs, kcal). split: Custom's percents. applied codes: proteinAtBase, proteinCap, fatFloor,
  // carbsLowered, proteinLowered, fatLowered, sameAsBalanced. Unknown styles are worked out as Balanced.
  function splitMacros(kcal, base, styleId = 'balanced', split = null) {
    const t = targetSettings;
    const s = t.styles;
    const share = sh => round0(Math.max(kcal * sh / 9, base.fatFloor));
    const shareCode = sh => (base.fatFloor > kcal * sh / 9 ? ['fatFloor'] : []);
    let out;
    if (styleId === 'custom') {
      const checked = checkSplit(split);
      if (!checked.ok) return null;
      const protein = Math.floor(clean(split.protein * kcal / 400));
      const fatShare = Math.floor(clean(split.fat * kcal / 900));
      const fat = Math.max(fatShare, base.floorF);
      const rest = carbsRest(kcal, protein, fat, base.fatFloor);
      out = { ...rest, applied: [...(base.floorF > fatShare ? ['fatFloor'] : []), ...rest.applied], want: null };
    } else if (base.typed) return null;
    else if (styleId === 'higherProtein') {
      const perKg = base.leanKg !== null ? s.higherProteinPerLeanKg[base.goal] * base.leanKg : s.higherProteinPerKg[base.goal] * base.weightKg;
      const want = round0(perKg);
      const protein = Math.max(base.p0, Math.min(want, base.cap35));
      const rest = carbsRest(kcal, protein, share(t.fatShare), base.fatFloor);
      const codes = [...(protein <= base.p0 ? ['proteinAtBase'] : []), ...(want > base.cap35 ? ['proteinCap'] : []), ...shareCode(t.fatShare)];
      out = { ...rest, applied: [...codes, ...rest.applied], want };
    } else if (styleId === 'higherCarb') {
      const rest = carbsRest(kcal, base.p0, share(s.higherCarbFatShare), base.fatFloor);
      out = { ...rest, applied: [...shareCode(s.higherCarbFatShare), ...rest.applied], want: null };
    } else if (limitStyles.includes(styleId)) {
      out = { ...fatRest(kcal, base.p0, carbLimit(styleId, kcal), base.floorF), want: null };
    } else {
      const rest = carbsRest(kcal, base.p0, share(t.fatShare), base.fatFloor);
      out = { ...rest, applied: [...shareCode(t.fatShare), ...rest.applied], want: null };
    }
    if (styleId !== 'balanced' && styleById(styleId) && !base.typed) {
      const balanced = splitMacros(kcal, base, 'balanced');
      if (['protein', 'carbs', 'fat'].every(key => balanced[key] === out[key])) out.applied.push('sameAsBalanced');
    }
    return { protein: out.protein, carbs: out.carbs, fat: out.fat, applied: out.applied, want: out.want };
  }

  // The style a targets record is on: its own style, else Balanced when it was worked out from your answers; none for
  // targets you typed or an "off" record (DS16). An unknown id is kept (shown with no name).
  function styleOf(record) {
    if (!record || typeof record !== 'object' || record.off === true) return null;
    if (typeof record.style === 'string' && record.style) return record.style;
    return record.inputs && typeof record.inputs === 'object' ? 'balanced' : null;
  }
  const styleName = id => styleById(id)?.name ?? null;

  // A style's caution: one sentence, the same for everyone (DS19). Custom's comes from its split, plus the protein
  // line when it gives less protein than Balanced at the same calories (balancedProtein, null when unknown).
  // Custom's one sentence (DS10 and DS19, changed in build review 2026-12-03): from the typed percents, unless the fat
  // floor or the carbs-below-0 rule changed the split (styled.applied has fatFloor, fatLowered or proteinLowered); then
  // from the grams that came out (carbs x 4 / kcal, fat x 9 / kcal, protein x 4 / kcal). Carbs 10 % or less: Keto's;
  // 25 % or less: Lower carb's; else protein over 35 %: Higher protein's; else fat under 20 %: the fat line.
  function customShares(split, styled = null, kcal = null) {
    const changed = styled && kcal > 0 && ['fatFloor', 'fatLowered', 'proteinLowered'].some(code => (styled.applied ?? []).includes(code));
    if (changed) return { carbs: styled.carbs * 4 / kcal * 100, protein: styled.protein * 4 / kcal * 100, fat: styled.fat * 9 / kcal * 100, fromGrams: true };
    return split ? { ...split, fromGrams: false } : null;
  }
  function styleCaution(styleId, split = null, protein = null, balancedProtein = null, styled = null, kcal = null) {
    const s = targetSettings.styles;
    if (styleId !== 'custom') return styleById(styleId)?.caution ?? null;
    const parts = [];
    const shares = customShares(split, styled, kcal);
    if (shares) {
      if (shares.carbs <= s.customKetoCarbs) parts.push(styleById('keto').caution);
      else if (shares.carbs <= s.customLowCarbs) parts.push(styleById('lowerCarb').caution);
      else if (shares.protein > s.customHighProtein) parts.push(styleById('higherProtein').caution);
      else if (shares.fat < s.customLowFat) parts.push(lowFatLine);
    }
    if (typeof protein === 'number' && typeof balancedProtein === 'number' && protein < balancedProtein) parts.push(`This gives less protein than the ${fmtInt(balancedProtein)} g Balanced sets.`);
    return parts.length ? parts.join(' ') : null;
  }

  // The result's style lines, two at most: what the style did (1) and its caution (2) (Diet Styles note).
  // styled: splitMacros' result; values: the numbers as they stand ({ kcal, protein, carbs, fat }); base: styleBase.
  function styleLines({ styleId, split = null, styled, base, unit = 'kg' }) {
    if (!styled) return { did: null, caution: null };
    const applied = styled.applied ?? [];
    const has = code => applied.includes(code);
    const same = has('sameAsBalanced') ? sameText : null;
    let did = null;
    if (has('carbsLowered') && has('proteinLowered')) did = 'Carbs and protein were lowered to fit your calories.';
    else if (has('carbsLowered')) did = `Fat is at its lowest for your size, so carbs were lowered to ${fmtInt(styled.carbs)} g to fit your calories.`;
    else if (styleId === 'higherProtein') did = has('proteinCap') ? `Protein is held at ${round0(targetSettings.proteinShare * 100)} % of your calories, ${fmtInt(styled.protein)} g.` : `Protein is ${fmtInt(styled.protein)} g.`;
    else if (styleId === 'higherCarb' && base?.weightKg > 0) {
      const [low, high] = targetSettings.styles.acsmCarbsPerKg;
      const perKg = round1(styled.carbs / base.weightKg).toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 1 });
      did = `That is ${perKg} g of carbs per kg of body weight. ACSM suggests ${low} to ${high} g per kg for about an hour of training a day.`;
    } else if (limitStyles.includes(styleId)) did = `Carbs are at most ${fmtInt(styled.carbs)} g; fat is the rest.`;
    else if (styleId === 'custom' && split) did = `Your split: ${split.carbs} % carbs, ${split.protein} % protein, ${split.fat} % fat.${has('fatFloor') ? ` Fat is held at its lowest for your size, ${fmtInt(styled.fat)} g.` : ''}`;
    if (has('proteinLowered') && !has('carbsLowered')) did = `${did ? did + ' ' : ''}Protein was lowered to fit your calories.`;
    if (same) did = did ? `${did} ${same}` : same;
    const balanced = base && !base.typed ? splitMacros(base.kcal, base, 'balanced').protein : null;
    return { did, caution: styleCaution(styleId, split, styled.protein, balanced, styled, base?.kcal ?? null) };
  }

  // A hand edit of the result on a style (DS13): calories move the style's remainder (carbs, or fat for Lower carb and
  // Keto); a macro changes calories, as before. On Lower carb and Keto a calorie edit sets carbs to the smaller of the
  // carbs in the field and the style's limit for the new calories, then fat is the rest (changed in build review
  // 2026-12-03): carbs never rise, and the app's own split is never over its limit.
  function editStyled(values, key, fatFloor = 0, styleId = 'balanced') {
    if (key === 'kcal' && limitStyles.includes(styleId)) {
      const carbs = Math.min(values.carbs ?? 0, carbLimit(styleId, values.kcal));
      const fit = fatRest(values.kcal, values.protein ?? 0, carbs, round0(fatFloor || 0));
      return { kcal: values.kcal, protein: fit.protein, carbs: fit.carbs, fat: fit.fat, lowered: [], fatRest: fit.applied };
    }
    return editTargets(values, key, fatFloor);
  }
  // The words for what fatRest lowered during a hand edit.
  function fatRestText(applied, values) {
    if (!applied?.length) return null;
    if (applied.includes('proteinLowered')) return `Fat is at its lowest, ${fmtInt(values.fat)} g, so carbs went down to 0 and protein was lowered to ${fmtInt(values.protein)} g.`;
    return `Fat is at its lowest, ${fmtInt(values.fat)} g, so carbs went down to ${fmtInt(values.carbs)} g.`;
  }
  // calculateTargets' result on a style: the same calories and workings, the style's protein, carbs and fat, and what
  // the reasons need (style, split, applied, want, base). kcal: the calories the split is worked out for (the field's
  // number when you changed it; calc.kcal otherwise). Balanced gives calc's own numbers.
  function styledCalc(calc, inputs, styleId = 'balanced', split = null, kcal = calc.kcal) {
    const id = styleId ?? 'balanced';
    const base = styleBase(inputs, kcal);
    const styled = splitMacros(kcal, base, id, split);
    if (!styled) return null;
    const lowered = limitStyles.includes(id) ? [] : [...(styled.applied.includes('fatLowered') ? ['fat'] : []), ...(styled.applied.includes('proteinLowered') ? ['protein'] : [])];
    const fatFloorApplied = styled.applied.includes('fatFloor') || (limitStyles.includes(id) && styled.applied.includes('carbsLowered'));
    // The base protein and its cap for these calories (build review M2: not the worked-out calories' when you typed others).
    const capped = base.typed ? calc.proteinCapped : base.p0Wanted > base.cap35;
    return { ...calc, kcal, protein: styled.protein, carbs: styled.carbs, fat: styled.fat, style: id, split: id === 'custom' ? { ...split } : null,
      proteinCapped: capped, proteinWanted: base.typed ? calc.proteinWanted : base.p0Wanted,
      applied: styled.applied, want: styled.want, base, lowered, fatFloorApplied, lowCarbs: !limitStyles.includes(id) && styled.carbs < targetSettings.lowCarbs };
  }
  // A targets record with its style (DS16): style and split at the top level, what the rules did in worked.applied as
  // a comma-joined string (an array would fail the file check). Nothing goes into settings.profile.
  function styleRecord(record, styleId, split = null, applied = []) {
    if (!styleId || record.off === true) return record;
    const out = { ...record, style: styleId, split: styleId === 'custom' && split ? { carbs: split.carbs, protein: split.protein, fat: split.fat } : null };
    if (out.worked) out.worked = { ...out.worked, applied: (applied ?? []).join(',').slice(0, targetSettings.styles.appliedLength) };
    return out;
  }
  // Change diet style from About your targets: a new record from `from` with the same calories, answers and workings,
  // the split worked out again for the new style with today's constants (Diet Styles note, Changing style). Still
  // "edited by you" only when its calories are not the worked-out ones. Null when the style cannot be worked out
  // (a typed record offers Custom only; a bad split).
  function restyle(record, styleId, split, { from, now }) {
    if (!record || record.off === true) return null;
    const inputs = record.inputs && typeof record.inputs === 'object' ? { ...record.inputs } : null;
    const styled = splitMacros(record.kcal, styleBase(inputs, record.kcal), styleId, split);
    if (!styled) return null;
    const worked = inputs && record.worked && typeof record.worked === 'object' ? { ...record.worked } : null;
    if (worked) delete worked.applied;
    // An unedited record stays unedited (build review, optional 2: the stored workings are rounded, so testing them
    // could call a worked-out target "edited"); an edited one is edited unless its calories are the worked-out ones.
    const edited = !worked ? true : record.edited === true ? record.kcal !== round10(worked.tdee + worked.change) : false;
    return styleRecord({ from, v: 1, kcal: record.kcal, protein: styled.protein, carbs: styled.carbs, fat: styled.fat, edited, inputs, worked, createdAt: now },
      styleId, split, styled.applied);
  }
  // About your targets' style part, from the record: { id, name, did, caution, net, over }, or null (no style).
  function styleAbout(record, unit = 'kg') {
    const id = styleOf(record);
    if (!id || !checkTarget(record)) return null;
    const known = Boolean(styleById(id));
    const base = styleBase(record.inputs, record.kcal);
    const applied = typeof record.worked?.applied === 'string' && record.worked.applied ? record.worked.applied.split(',') : [];
    const lines = known ? styleLines({ styleId: id, split: record.split ?? null, styled: { protein: record.protein, carbs: record.carbs, fat: record.fat, applied }, base, unit }) : { did: null, caution: null };
    // Targets you typed are always "edited" (no workings), so only a worked-out record hides the line once edited.
    return { id, name: styleName(id), did: record.edited === true && record.inputs ? null : lines.did, caution: lines.caution,
      net: limitStyles.includes(id) ? netCarbsText : null, over: overLimitText(id, record.kcal, record.carbs) };
  }

  // Carbs over the style's own limit for the calories saved: one line, blocking nothing (DS13).
  function overLimitText(styleId, kcal, carbs) {
    const limit = carbLimit(styleId, kcal);
    if (limit === null || !(carbs > limit)) return null;
    return `Carbs are above ${styleName(styleId)}'s ${fmtInt(limit)} g limit.`;
  }

  // The low-carbs note, written once (the page uses this). Lowering protein is only suggested when the fat floor is
  // not what squeezed the carbs.
  function lowCarbsText(carbs, fatAtFloor = false) {
    if (carbs === null || carbs === undefined || !(carbs < targetSettings.lowCarbs)) return null;
    return fatAtFloor ? 'This split is low in carbs, because fat is at its lowest for your size.' : 'This split is low in carbs. You may want to lower the protein.';
  }

  // "Worked out from 45 % body fat: about 47 kg lean, 38 kg fat." in your unit, so a mistyped body fat shows.
  function bodyFatLine(weightKg, bodyFat, unit) {
    if (!hasBodyFat(bodyFat) || !(weightKg > 0)) return null;
    const lean = leanKgOf(weightKg, bodyFat);
    const amount = kg => `${fmtInt(weightIn(kg, unit))} ${unit}`;
    return `Worked out from ${bodyFat.toLocaleString('en-US', { maximumFractionDigits: 1 })} % body fat: about ${amount(lean)} lean, ${amount(weightKg - lean)} fat.`;
  }

  // "How they are worked out" in About, true to the record: from lean mass or from height, weight and age.
  // method: 'lean', 'size' or null (no worked-out targets).
  function howText(method) {
    const floors = `It never cuts a target below ${fmtInt(targetSettings.floors.female)} kcal (Female) or ${fmtInt(targetSettings.floors.male)} kcal (everyone else). If your estimated needs are already lower, it sets no deficit.`;
    const share = `${round0(targetSettings.proteinShare * 100)} %`;
    if (method === 'lean') return `How they are worked out: the energy your body uses (from your lean mass, and your activity), less or plus calories for your goal and pace. Protein comes from your lean mass, held at ${share} of the calories. Fat is a quarter of the calories, with a lowest amount for your size, and carbs are the rest. ${floors}`;
    if (method === 'size') return `How they are worked out: the energy your body uses (from your height, weight and age, and your activity), less or plus calories for your goal and pace. Protein comes from your weight, held at ${share} of the calories. Fat is a quarter of the calories, with a lowest amount for your size, and carbs are the rest. ${floors}`;
    return `How they are worked out: the energy your body uses (from your lean mass if you give your body fat, else from your height, weight and age, and your activity), less or plus calories for your goal and pace. Protein comes from your lean mass or your weight, held at ${share} of the calories. Fat is a quarter of the calories, with a lowest amount for your size, and carbs are the rest. ${floors}`;
  }
  // A hand edit of the result. values: { kcal, protein, carbs, fat } as whole numbers, with key the one just typed.
  // Editing calories rescales carbs only (with the carbs-below-0 rule); editing a macro changes calories to match.
  function editTargets(values, key, fatFloor = 0) {
    if (key === 'kcal') {
      const fit = fitMacros({ kcal: values.kcal, protein: values.protein, fat: values.fat, fatFloor });
      return { kcal: values.kcal, protein: fit.protein, carbs: fit.carbs, fat: fit.fat, lowered: fit.lowered };
    }
    return { ...values, kcal: kcalFromMacros(values.protein, values.carbs, values.fat), lowered: [] };
  }

  // The four target numbers as typed. Calories are needed; a blank macro is no target for that line (hand entry).
  // Protein, carbs and fat must not come to more than the calories. Gives { ok, errors, values }.
  function readTargetNumbers(raw) {
    const errors = {};
    const values = {};
    const most = targetSettings.most;
    for (const key of ['kcal', ...macros]) {
      const read = readNumber(raw[key], key === 'kcal' ? most.kcal : most.grams, true, key === 'kcal');
      if (read.error) errors[key] = read.error;
      values[key] = read.value ?? null;
    }
    if (!errors.kcal && values.kcal === null) errors.kcal = 'Type a calorie target.';
    else if (!errors.kcal && values.kcal <= 0) errors.kcal = 'Use a number above 0.';
    if (!Object.keys(errors).length) {
      const fromMacros = kcalFromMacros(values.protein, values.carbs, values.fat);
      if (fromMacros > values.kcal) errors.kcal = `Protein, carbs and fat come to ${fmtInt(fromMacros)} kcal, more than ${fmtInt(values.kcal)}. Lower one of them, or raise the calories.`;
    }
    return { ok: !Object.keys(errors).length, errors, values };
  }

  // A calorie target under the floor is allowed when typed by hand, with a caution, never blocked.
  const belowFloor = (kcal, sex) => kcal > 0 && kcal < floorFor(sex);

  // The setup's answers as typed. raw: { sex, birthYear, cm, ft, inch, weight, bodyFat, activity, goal, pace }; unit
  // 'kg' or 'lb' (height in cm with kg, ft + in with lb); year: this year.
  // Gives { ok, errors, values, underAge, minor, lowFat }. values: { sex, birthYear, age, heightCm, weightKg, bodyFat,
  // activity, goal, pacePercent }, unrounded (the lb example); bodyFat is null when left blank.
  function readSetup(raw, { unit, year }) {
    const t = targetSettings;
    const errors = {};
    const values = { sex: null, birthYear: null, age: null, heightCm: null, weightKg: null, bodyFat: null, activity: null, goal: null, pacePercent: null };
    if (sexes.includes(raw.sex)) values.sex = raw.sex; else errors.sex = 'Pick one. Prefer not to say is fine.';
    const born = readNumber(raw.birthYear, 99999, true, true);
    if (born.error) errors.birthYear = born.error;
    else if (born.value === null) errors.birthYear = 'Type the year you were born.';
    else if (born.value > year || year - born.value > t.oldestAge) errors.birthYear = `Use a year from ${year - t.oldestAge} to ${year}.`;
    else { values.birthYear = born.value; values.age = ageFrom(born.value, year); }
    if (unit === 'lb') {
      const ft = readNumber(raw.ft, 99, true, true);
      const inch = readNumber(raw.inch, 99, false);
      const [low, high] = t.heightIn;
      if (ft.error || inch.error) errors.height = 'Use whole feet, then inches, like 5 ft 11 in.';
      else if (ft.value === null) errors.height = 'Type your height.';
      else if ((inch.value ?? 0) >= 12) errors.height = 'Inches go from 0 to 11.';
      else {
        const inches = ft.value * 12 + (inch.value ?? 0);
        if (inches < low || inches > high) errors.height = 'Use a height from 3 ft 11 in to 7 ft 6 in.';
        else values.heightCm = inches * t.cmPerInch;
      }
    } else {
      const cm = readNumber(raw.cm, 9999, false);
      const [low, high] = t.heightCm;
      if (cm.error) errors.height = cm.error;
      else if (cm.value === null) errors.height = 'Type your height.';
      else if (cm.value < low || cm.value > high) errors.height = `Use a height from ${low} to ${high} cm.`;
      else values.heightCm = cm.value;
    }
    // The weight is not rounded before the formula: 187.4 lb is 85.0033 kg, not 85.
    const typedWeight = parseNumber(raw.weight);
    const [low, high] = unit === 'lb' ? t.weightLb : t.weightKg;
    if (typedWeight === null) errors.weight = 'Type your weight.';
    else if (Number.isNaN(typedWeight)) errors.weight = 'Use a number, like 72.5.';
    else if (typedWeight < low || typedWeight > high) errors.weight = `Use a weight from ${low} to ${high} ${unit}.`;
    else values.weightKg = kgFrom(round1(typedWeight), unit);
    // Body fat: optional, whole or one decimal, 3 to 60 %.
    const typedFat = parseNumber(raw.bodyFat);
    const [fatLow, fatHigh] = t.bodyFat;
    if (Number.isNaN(typedFat)) errors.bodyFat = 'Use a number, like 18.5, or leave it blank.';
    else if (typedFat !== null && round1(typedFat) !== typedFat) errors.bodyFat = 'Use a whole number or one decimal, like 18.5.';
    else if (typedFat !== null && (typedFat < fatLow || typedFat > fatHigh)) errors.bodyFat = `Use a body fat from ${fatLow} to ${fatHigh} %, or leave it blank.`;
    else values.bodyFat = typedFat;
    if (activities.some(a => a.key === raw.activity)) values.activity = raw.activity; else errors.activity = 'Pick how active you are.';
    const lowFat = lowBodyFat(values.bodyFat, values.sex);
    if (!goals.includes(raw.goal)) errors.goal = 'Pick a goal.';
    else if (raw.goal === 'lose' && lowFat) errors.goal = 'Losing weight isn\'t offered at this body fat. You can maintain or gain.';
    else values.goal = raw.goal;
    if (values.goal === 'hold') values.pacePercent = 0;
    else if (values.goal) {
      const pace = Number(raw.pace);
      if (t.paces[values.goal].includes(pace)) values.pacePercent = pace; else errors.pace = 'Pick a pace.';
    }
    // The gates use the age you are certainly (the count is one year high before your birthday): calculated targets
    // from certainly 14 (D50), the one sentence until certainly 18 (D52).
    const underAge = values.age !== null && values.age < t.calculatedFromAge;
    const minor = values.age !== null && isMinor(values.age);
    // Extreme answers with body fat can come to more than a record may hold (D55).
    if (!Object.keys(errors).length && !underAge && calculateTargets(values)?.tooHigh) {
      errors.bodyFat = `With this weight and body fat the estimate is over ${fmtInt(t.most.kcal)} kcal a day, more than the app can set. Check both numbers.`;
    }
    // A lean mass too small to be real is a typing error, as at the high end (D61).
    if (!errors.bodyFat && !errors.weight && values.bodyFat !== null && values.weightKg && leanKgOf(values.weightKg, values.bodyFat) < t.leanMinKg) {
      errors.bodyFat = `With this weight and body fat your lean mass would be under ${fmtInt(weightIn(t.leanMinKg, unit))} ${unit}, which cannot be right. Check both numbers.`;
    }
    return { ok: !Object.keys(errors).length, errors, values, underAge, minor, lowFat };
  }
  // A pace in your unit: "0.56 kg" or "0.3 lb" (kg to 2 decimals, lb to 1).
  function weekly(kg, unit) {
    const value = Math.abs(weightIn(kg, unit));
    return `${(unit === 'lb' ? round1(value) : round2(value)).toLocaleString('en-US', { maximumFractionDigits: 2 })} ${unit}`;
  }
  // "0.5 % = about 0.9 lb a week", for the pace choices.
  const paceText = (pacePercent, weightKg, unit) => `about ${weekly(pacePercent / 100 * weightKg, unit)} a week`;

  // The pace sentence, from the real pace (kg a week, negative for a gain) of the calories as they stand. The cap,
  // floor and no-deficit sentences are only true of the app's own number: once you change the calories (edited), only
  // the plain sentence is said (M2, review 2026-12-03).
  function paceSentence({ goal, realPaceKg, edited = false, noDeficit = false, floorApplied = false, capApplied = false, floor = 0 }, unit) {
    const lose = `At this target you would lose about ${weekly(realPaceKg, unit)} a week.`;
    const gain = `At this target you would gain about ${weekly(realPaceKg, unit)} a week.`;
    if (!edited) {
      if (goal === 'hold') return 'This is your estimated daily energy, so your weight should hold steady.';
      if (goal === 'gain') return gain;
      if (noDeficit) return 'Your estimated needs are already at or below the lowest target this app sets, so it has not set a deficit.';
      if (floorApplied) return `Your target is held at ${fmtInt(floor)} kcal, the lowest this app sets. ${lose}`;
      if (capApplied) return `Your deficit is capped at a quarter of your daily energy. ${lose}`;
      return lose;
    }
    if (weekly(realPaceKg, unit) === `0 ${unit}`) return 'At this target your weight should hold steady.';
    return realPaceKg > 0 ? lose : gain;
  }

  // The calories line: your daily energy and where its resting part came from (method 'lean': your lean mass; 'size':
  // your height, weight and age), then what the app took off or added, or (edited) how far your own number is from
  // that energy. level: an entry of activities.
  function kcalSentence({ tdee, bmr, level, goal, change, method = 'size', noDeficit = false, edited = false, kcal = null }) {
    const from = method === 'lean' ? 'from your lean mass' : 'from your height, weight and age';
    const energy = `Your body uses about ${fmtInt(tdee)} kcal a day: ${fmtInt(bmr)} at rest (${from}), times ${level.factor} for ${level.name.toLowerCase()}.`;
    if (edited) {
      const gap = round0(Math.abs(tdee - kcal));
      if (!gap) return `${energy} Your target is that.`;
      return `${energy} Your own target is ${fmtInt(gap)} ${kcal < tdee ? 'under' : 'over'} that.`;
    }
    const day = round0(Math.abs(change));
    if (goal === 'hold') return `${energy} Your target is that, to maintain your weight.`;
    if (goal === 'gain') return `${energy} Plus ${fmtInt(day)} a day for your pace.`;
    return noDeficit ? energy : `${energy} Less ${fmtInt(day)} a day for your pace.`;
  }

  // The one sentence shown above the numbers under 18 (D52), on the result and in About.
  const underEighteenText = targetSettings.underEighteenText;

  // The one-line reasons under each number, in plain words (the Targets note). inputs as readSetup gives them.
  function targetReasons(inputs, calc, unit) {
    const t = targetSettings;
    const level = activities.find(a => a.key === inputs.activity);
    const goalWord = { lose: 'losing', hold: 'maintaining', gain: 'gaining' }[inputs.goal];
    // The base protein would be: per kg of lean mass with body fat, else per kg of body weight.
    const base = calc.method === 'lean' ? `${t.proteinPerLeanKg[inputs.goal].toFixed(1)} g per kg of lean mass` : `${t.proteinPerKg[inputs.goal].toFixed(1)} g per kg of body weight`;
    const held = text => `Held at ${round0(t.proteinShare * 100)} % of your calories (${text} would be ${fmtInt(calc.proteinWanted)} g).`;
    const baseProtein = calc.proteinCapped ? held(base)
      : calc.method === 'lean' ? `${base} (${fmtGrams(weightIn(calc.leanKg, unit))} ${unit}), for ${goalWord}.` : `${base}, for ${goalWord}.`;
    // The style's own reasons (Diet Styles note); a record with no style is Balanced.
    const style = calc.style ?? 'balanced';
    const applied = calc.applied ?? [];
    const per = n => n.toLocaleString('en-US', { minimumFractionDigits: 1, maximumFractionDigits: 2 });
    let protein = baseProtein;
    if (style === 'higherProtein') {
      const s = t.styles;
      const more = calc.method === 'lean' ? `${per(s.higherProteinPerLeanKg[inputs.goal])} g per kg of lean mass` : `${per(s.higherProteinPerKg[inputs.goal])} g per kg of body weight`;
      if (applied.includes('proteinCap')) protein = `Held at ${round0(t.proteinShare * 100)} % of your calories (${more} would be ${fmtInt(calc.want)} g).`;
      else if (!applied.includes('proteinAtBase')) protein = calc.method === 'lean' ? `${more} (${fmtGrams(weightIn(calc.leanKg, unit))} ${unit}), for ${goalWord}.` : `${more}, for ${goalWord}.`;
    } else if (style === 'custom' && calc.split) protein = applied.includes('proteinLowered') ? 'Lowered to fit your calories.' : `${calc.split.protein} % of your calories.`;
    else if (applied.includes('proteinLowered')) protein = 'Lowered to fit your calories.';
    const floorText = calc.method === 'lean' ? `At least ${t.fatFloorPerLeanKg} g per kg of lean mass.` : `At least ${t.fatFloorPerKg} g per kg of body weight.`;
    const fatShareText = { higherCarb: 'A fifth of your calories.', custom: calc.split ? `${calc.split.fat} % of your calories.` : 'A quarter of your calories.' }[style] ?? 'A quarter of your calories.';
    const limited = limitStyles.includes(style);
    const fat = calc.fatFloorApplied ? floorText : limited ? 'The rest of your calories.' : fatShareText;
    const carbs = !limited ? 'The rest of your calories.' : applied.includes('carbsLowered') ? 'Lowered so fat stays at its lowest.'
      : style === 'keto' ? `At most ${fmtInt(t.styles.keto.most)} g, or a tenth of your calories.` : `At most ${fmtInt(t.styles.lowerCarb.most)} g, or a quarter of your calories.`;
    return {
      kcal: kcalSentence({ tdee: calc.tdee, bmr: calc.bmr, level, goal: inputs.goal, change: calc.change, method: calc.method, noDeficit: calc.noDeficit }),
      pace: paceSentence({ goal: inputs.goal, realPaceKg: calc.realPaceKg, noDeficit: calc.noDeficit, floorApplied: calc.floorApplied, capApplied: calc.capApplied, floor: calc.floor }, unit),
      protein, fat, carbs,
      // The low-carbs note is not shown for Lower carb or Keto: low carbs is what they are.
      lowCarbs: limited ? null : lowCarbsText(calc.carbs, calc.fatFloorApplied),
      bodyFat: bodyFatLine(inputs.weightKg, inputs.bodyFat, unit),
      lowered: loweredText(calc.lowered, calc),
      underEighteen: calc.minor ? underEighteenText : null,
    };
  }

  // The calories and pace lines for the numbers in the fields as they stand: the worked-out lines while the calories
  // are the app's own, the plain ones once you changed them. Gives { kcal, pace, edited }.
  function resultLines(inputs, calc, kcal, unit) {
    const level = activities.find(a => a.key === inputs.activity);
    const edited = kcal !== calc.kcal;
    if (!edited) { const reasons = targetReasons(inputs, calc, unit); return { kcal: reasons.kcal, pace: reasons.pace, edited }; }
    return {
      kcal: kcalSentence({ tdee: calc.tdee, bmr: calc.bmr, level, goal: inputs.goal, change: calc.change, method: calc.method, edited, kcal }),
      pace: paceSentence({ goal: inputs.goal, realPaceKg: realPace(calc.tdee, kcal), edited }, unit),
      edited,
    };
  }

  // About your targets, from what the record stored (worked), so an old record keeps its reasons when the formula
  // changes. Null for targets typed by hand or a record whose workings cannot be read. year: this year, for the
  // sentence under 18 (from the stored birth year, so it goes once you are certainly 18).
  function aboutLines(record, unit, year) {
    if (!checkTarget(record) || record.off === true || !record.inputs || !record.worked) return null;
    const { inputs, worked } = record;
    const level = activities.find(a => a.key === inputs.activity);
    const edited = record.edited === true;
    const floor = floorFor(inputs.sex);
    const noDeficit = typeof worked.noDeficit === 'boolean' ? worked.noDeficit : inputs.goal === 'lose' && floor >= worked.tdee;
    return {
      kcal: kcalSentence({ tdee: worked.tdee, bmr: worked.bmr, level, goal: inputs.goal, change: worked.change, method: hasBodyFat(inputs.bodyFat) ? 'lean' : 'size', noDeficit, edited, kcal: record.kcal }),
      pace: paceSentence({ goal: inputs.goal, realPaceKg: worked.realPaceKg, edited, noDeficit, floorApplied: worked.floorApplied, capApplied: worked.capApplied, floor }, unit),
      underEighteen: isMinor(ageFrom(inputs.birthYear, year)) ? underEighteenText : null,
      bodyFat: bodyFatLine(inputs.weightKg, inputs.bodyFat, unit),
      how: howText(hasBodyFat(inputs.bodyFat) ? 'lean' : 'size'),
    };
  }
  // The words for what the carbs-below-0 rule lowered.
  function loweredText(lowered, values) {
    if (!lowered?.length) return null;
    const parts = ['Carbs would have gone below 0.'];
    if (lowered.includes('fat')) parts.push(`Fat went down to its lowest, ${fmtInt(values.fat)} g.`);
    if (lowered.includes('protein')) parts.push(`Protein was lowered to ${fmtInt(values.protein)} g.`);
    parts.push(`Carbs are ${fmtInt(values.carbs)} g.`);
    return parts.join(' ');
  }

  // The targets record (Data and Storage note). calc and inputs are null for targets typed by hand.
  function targetRecord({ from, now, values, calc = null, inputs = null }) {
    const edited = !calc || ['kcal', ...macros].some(key => values[key] !== calc[key]);
    return {
      from, v: 1, kcal: values.kcal, protein: values.protein, carbs: values.carbs, fat: values.fat, edited,
      inputs: calc && inputs ? { sex: inputs.sex, birthYear: inputs.birthYear, age: inputs.age, heightCm: round2(inputs.heightCm), weightKg: round3(inputs.weightKg),
        activity: inputs.activity, goal: inputs.goal, pacePercent: inputs.pacePercent, bodyFat: hasBodyFat(inputs.bodyFat) ? inputs.bodyFat : null } : null,
      worked: calc ? { bmr: calc.bmr, tdee: calc.tdee, change: calc.change, realPaceKg: inputs?.goal === 'hold' && !edited ? 0 : realPace(calc.tdee, values.kcal),
        floorApplied: calc.floorApplied, capApplied: calc.capApplied, noDeficit: calc.noDeficit } : null,
      createdAt: now,
    };
  }
  // Targets turned off from a day: a record of its own, so earlier days keep the targets they had.
  const offTarget = ({ from, now }) => ({ from, v: 1, off: true, createdAt: now });

  // A targets record as stored or restored: checked before it is drawn (targetFor returns it raw). An "off" record
  // is valid and means no targets from that day. Limits match what the setup and a hand edit can save.
  function checkTarget(record) {
    if (!record || typeof record !== 'object' || Array.isArray(record) || record.v !== 1 || !isDay(record.from)) return false;
    if (record.createdAt !== undefined && !isTime(record.createdAt)) return false;
    if (record.off === true) return true;
    if (record.off !== undefined && record.off !== false) return false;
    const most = targetSettings.most;
    if (!isAmount(record.kcal) || record.kcal <= 0 || record.kcal > most.kcal) return false;
    if (!macros.every(key => record[key] === null || record[key] === undefined || (isAmount(record[key]) && record[key] <= most.grams))) return false;
    if (record.edited !== undefined && typeof record.edited !== 'boolean') return false;
    // Diet styles (DS16): style absent, null or a short string (an unknown id is kept, shown with no name); split
    // absent, null, or three whole percents that add up to 100. Anything else fails, as a bad "edited" does.
    if (record.style !== undefined && record.style !== null && !(typeof record.style === 'string' && record.style.length <= targetSettings.styles.idLength)) return false;
    if (record.split !== undefined && record.split !== null && !(checkSplit(record.split).ok && Object.keys(record.split).length === 3)) return false;
    if (!['inputs', 'worked'].every(key => record[key] === null || record[key] === undefined || plainValues(record[key]))) return false;
    // Inside them, the types the setup writes (review 2026-12-03): a damaged file never prints NaN in About.
    const i = record.inputs;
    const finite = (n, low, high) => typeof n === 'number' && Number.isFinite(n) && n >= low && n <= high;
    if (i && !(sexes.includes(i.sex) && Number.isInteger(i.birthYear) && finite(i.age, 0, 200) && finite(i.heightCm, 119, 231) &&
      finite(i.weightKg, 29.9, 300.1) && activities.some(a => a.key === i.activity) && goals.includes(i.goal) && finite(i.pacePercent, 0, 1) &&
      (i.bodyFat === undefined || i.bodyFat === null || finite(i.bodyFat, targetSettings.bodyFat[0], targetSettings.bodyFat[1])))) return false;
    const w = record.worked;
    if (w && !(['bmr', 'tdee', 'change', 'realPaceKg'].every(key => finite(w[key], -1e5, 1e5)) && w.tdee > 0 &&
      typeof w.floorApplied === 'boolean' && typeof w.capApplied === 'boolean' && (w.noDeficit === undefined || typeof w.noDeficit === 'boolean'))) return false;
    return true;
  }
  // The targets a day is judged against: a good record that is not "off", or null.
  const targetInForce = record => (checkTarget(record) && record.off !== true ? record : null);

  // The 2 kg prompt: your weight trend (2d: the smoothed average of every weigh-in, as the Progress view shows it) on
  // your latest weigh-in, against the weight the targets were worked out from, once that latest weigh-in is dated after
  // the day the targets start from. A weigh-in on that day itself does not set it off (D46, changed in review
  // 2026-12-03): the setup may have corrected it. weighIns: as workoutStorage.readBodyweight gives them. Gives
  // { kg, date } (kg signed; date: the latest weigh-in, the key for Not now) or null. Before 2d: the latest weigh-in.
  function weightMoved(record, weighIns) {
    const was = record?.inputs?.weightKg;
    if (!(typeof was === 'number' && was > 0) || !isDay(record.from)) return null;
    const latest = weightTrend(weighIns).at(-1);
    if (!latest || latest.day <= record.from) return null;
    const moved = latest.trend - was;
    // Both the trend and the latest weigh-in more than 2 kg away, on the same side (review 2026-12-03, optional 1): the
    // setup's weight is a weigh-in, so a trend that lags behind it alone must not set the card off the day after.
    const weighed = latest.value - was;
    const limit = targetSettings.recheckKg;
    return Math.abs(moved) > limit && Math.abs(weighed) > limit && Math.sign(moved) === Math.sign(weighed) ? { kg: round2(moved), date: latest.day } : null;
  }

  // The re-check card: Lose in force while your saved body fat (settings.profile, from the setup now and from 2d's log
  // later) is under the line for your sex (D49); else the 2 kg prompt. It never changes the targets.
  // Gives { kind: 'lowFat', bodyFat, line, date } (date: a key for Not now) or { kind: 'moved', kg, date } or null.
  function recheck(record, weighIns, profile = null) {
    if (record?.inputs?.goal === 'lose' && lowBodyFat(profile?.bodyFat, profile?.sex ?? record.inputs.sex)) {
      const sex = sexes.includes(profile?.sex) ? profile.sex : sexes.includes(record.inputs.sex) ? record.inputs.sex : 'unsaid';
      return { kind: 'lowFat', bodyFat: profile.bodyFat, line: targetSettings.lowBodyFat[sex], date: `body-fat-${profile.bodyFat}` };
    }
    const moved = weightMoved(record, weighIns);
    return moved ? { kind: 'moved', ...moved } : null;
  }

  // ---------- progress (2d, first commit): weight trend, weekly change, goal, body fat, measurements ----------
  // Spec: "Nutrition - Weight Tracking" (D16, D17, D33). All maths in kg: weigh-ins saved in lb are converted with
  // / 2.20462 first, and results converted back for the screen. The kg thresholds are the rule in every unit.
  const progressSettings = {
    smoothing: 0.1,            // each day's trend moves 10 % of the way from yesterday's trend to the weigh-in
    lineFrom: 3,               // the trend line (and the body-fat trend) shows from 3 readings
    rateSpanDays: 14,          // weekly change: from the trend at the last weigh-in 14 or more days before the latest,
                               // divided by the real days between them, times 7 (D16, changed in review 2026-12-03)
    enoughDays: 28,            // weekly change and the goal date need this run's first weigh-in 28 days before the latest (D16)
    enoughCount: 8,            // ... and 8 or more weigh-ins in this run
    breakDays: 7,              // a break of more than this between two weigh-ins starts a new run (review 2026-12-03, M1)
    recentDays: 7,             // ... and 2 or more in the last 7 days: today and the 6 days before
    recentCount: 2,
    freshDays: 7,              // the goal's dates need a weigh-in at most this many days old (M2); older, "as of" the trend
    chartBreakDays: 14,        // the chart's trend line is dashed across a gap longer than this (optional 6)
    jumpPoints: 10,            // a body fat this many points from the last by the same method asks "Save it anyway?"
    flatKg: 0.05,              // under this a week, no goal date: "Your weight is holding steady" (D17)
    atGoalKg: 0.5,             // within this of the goal: "You're at your goal."
    atGoalPoints: 0.5,         // a body-fat goal (D73): within this many points, at it; past it by more, past it
    leanSameKg: 0.5,           // "Lean mass about the same since" under this change (review 2026-12-05, S6)
    massSpanKg: 2,             // the lean and fat mass charts share one span, at least this (review 2026-12-05, S3)
    farDays: 730,              // a goal date more than 2 years out is not shown (D17)
    weightKg: [20, 300],       // a weigh-in or goal typed on Progress (Home's own form keeps its own limit)
    nearDays: 30,              // lean and fat mass use the weight trend nearest the reading, within this many days
    measureCm: [5, 300],       // a measurement typed in cm, and in inches
    measureIn: [2, 120],
    ranges: [{ key: 'month', name: '1 month', days: 30 }, { key: 'quarter', name: '3 months', days: 91 },
      { key: 'year', name: '1 year', days: 365 }, { key: 'all', name: 'All', days: null }],
  };
  const sites = [{ key: 'waist', name: 'Waist', hint: 'At the navel.' }, { key: 'hips', name: 'Hips' }, { key: 'chest', name: 'Chest' },
    { key: 'neck', name: 'Neck' }, { key: 'upper-arm', name: 'Upper arm' }, { key: 'thigh', name: 'Thigh' }];
  // Body fat is kept in the measurements store as its own site, one reading per day, with how it was measured.
  const bodyFatSite = 'body-fat';
  const bodyFatMethods = [{ key: 'scale', name: 'Smart scale' }, { key: 'calipers', name: 'Calipers' }, { key: 'scan', name: 'Scan' }, { key: 'estimate', name: 'Estimate' }];

  // Whole days from one day key to another, on the calendar (a clock change never makes a day 23 or 25 hours).
  const dayNumber = key => { const [y, m, d] = key.split('-').map(Number); return Date.UTC(y, m - 1, d) / 864e5; };
  const daysBetween = (from, to) => dayNumber(to) - dayNumber(from);
  const byDay = (a, b) => (a.day < b.day ? -1 : a.day > b.day ? 1 : 0);

  // The smoothed average (The Hacker's Diet): the first trend is the first reading; a reading n days after the last
  // one moves the trend (1 - 0.9^n) of the way to it, so a gap of one day is the ordinary 10 % step, and days without
  // a reading keep the last trend. points: [{ day, value }] oldest first, one a day. Gives each with its trend.
  function smooth(points) {
    const keep = 1 - progressSettings.smoothing;
    let trend = null;
    let last = null;
    return points.map(point => {
      trend = trend === null ? point.value : trend + (1 - keep ** daysBetween(last, point.day)) * (point.value - trend);
      last = point.day;
      return { ...point, trend };
    });
  }
  // Weigh-ins as workoutStorage.readBodyweight gives them ({ date, weight, unit }), in kg, oldest first, one a day.
  function weightPoints(weighIns) {
    const found = new Map();
    for (const w of Array.isArray(weighIns) ? weighIns : []) {
      if (!w || !isDay(w.date) || !['kg', 'lb'].includes(w.unit) || !(typeof w.weight === 'number' && Number.isFinite(w.weight) && w.weight > 0)) continue;
      found.set(w.date, { day: w.date, value: kgFrom(w.weight, w.unit), weight: w.weight, unit: w.unit });
    }
    return [...found.values()].sort(byDay);
  }
  const weightTrend = weighIns => smooth(weightPoints(weighIns));
  // "Trend on a date": the trend after the last reading on or before it, or null.
  function trendOn(series, day) {
    let found = null;
    for (const point of series) if (point.day <= day) found = point; else break;
    return found ? found.trend : null;
  }
  // Weekly change in kg (negative: down), D16 as changed in review 2026-12-03 (M1): the anchor is the last weigh-in on or
  // before 14 days before the latest, and the change is divided by the real days between the two, times 7. With daily
  // weigh-ins that is (trend now - trend 14 days before) / 2, as before; after a gap it is never stretched over 14 days.
  function weeklyChange(series) {
    const latest = series.at(-1);
    if (!latest) return null;
    const limit = addDays(latest.day, -progressSettings.rateSpanDays);
    let anchor = null;
    for (const point of series) if (point.day <= limit) anchor = point; else break;
    return anchor === null ? null : (latest.trend - anchor.trend) / daysBetween(anchor.day, latest.day) * 7;
  }
  // The current run of weigh-ins: those since the last break of more than 7 days between two weigh-ins (M1).
  function currentRun(series) {
    let start = series.length - 1;
    while (start > 0 && daysBetween(series[start - 1].day, series[start].day) <= progressSettings.breakDays) start--;
    return series.slice(Math.max(0, start));
  }
  // What a weekly change and a goal date still wait for (D16, changed in review 2026-12-03): in the current run, the
  // first weigh-in at least 28 days before the latest and 8 or more weigh-ins; and 2 or more in the last 7 days (today
  // and the 6 days before). A weigh-in dated after today never counts. Gives [] when ready, else the missing parts in
  // order: 'span', 'count', 'recent'.
  function rateMissing(series, today) {
    const p = progressSettings;
    const known = series.filter(point => point.day <= today);
    if (!known.length) return ['span', 'count', 'recent'];
    const run = currentRun(known);
    const missing = [];
    if (daysBetween(run[0].day, run.at(-1).day) < p.enoughDays) missing.push('span');
    if (run.length < p.enoughCount) missing.push('count');
    if (known.filter(point => daysBetween(point.day, today) < p.recentDays).length < p.recentCount) missing.push('recent');
    return missing;
  }
  const rateReady = (series, today) => rateMissing(series, today).length === 0;
  // The line that says what is missing (optional 7), or null when ready.
  function rateWait(series, today) {
    const missing = rateMissing(series, today);
    if (!missing.length) return null;
    const p = progressSettings;
    const run = currentRun(series.filter(point => point.day <= today));
    const broke = run.length < series.filter(point => point.day <= today).length;
    if (missing.includes('span') || missing.includes('count')) {
      const from = run.length ? run[0].day : today;
      const since = broke ? ` since your break (from ${shortDay(from, today)})` : '';
      const span = run.length ? daysBetween(run[0].day, run.at(-1).day) : 0;
      const have = `You have ${run.length} ${run.length === 1 ? 'weigh-in' : 'weigh-ins'}${span ? ` over ${span} ${span === 1 ? 'day' : 'days'}` : ''}.`;
      return `Weekly change and a goal date show once your weigh-ins${since} cover ${p.enoughDays} days, with ${p.enoughCount} or more and ${p.recentCount} in the last ${p.recentDays} days. ${have}`;
    }
    return `Weigh in ${p.recentCount === 2 ? 'twice' : `${p.recentCount} times`} this week to see your weekly change.`;
  }

  // The goal date at a pace (kg a week, negative: down) from a trend on a day. Gives { kind: 'atGoal' } (within
  // 0.5 kg), 'flat' (under 0.05 kg a week), 'away' (moving away from the goal), 'far' (more than 2 years) or
  // { kind: 'date', days, date }. Rounded to the day.
  function projectGoal({ day, trendKg, goalKg, weeklyKg }) {
    const p = progressSettings;
    const left = goalKg - trendKg;
    if (Math.abs(left) <= p.atGoalKg) return { kind: 'atGoal' };
    if (!(Math.abs(weeklyKg) >= p.flatKg)) return { kind: 'flat' };
    if (Math.sign(left) !== Math.sign(weeklyKg)) return { kind: 'away' };
    const days = Math.round(clean(left / weeklyKg * 7));
    if (days > p.farDays) return { kind: 'far', days };
    return { kind: 'date', days, date: addDays(day, days) };
  }

  // Words. Dates in the app's en-US style: "Nov 28", with the year when it is not this year's; a goal date always with it.
  const shortDay = (key, today = null) => fromDay(key).toLocaleDateString('en-US', { month: 'short', day: 'numeric', ...(today && key.slice(0, 4) !== today.slice(0, 4) ? { year: 'numeric' } : {}) });
  const longDay = key => fromDay(key).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' });
  const fmt1 = n => round1(n).toLocaleString('en-US', { maximumFractionDigits: 1 });
  // A weight in your unit, to 0.1: "81.4 kg".
  const weightText = (kg, unit) => `${fmt1(weightIn(kg, unit))} ${unit}`;
  // "Down 0.5 kg a week", in your unit to 0.1. Under 0.05 kg a week (the goal's own "holding steady", D17) it says so in
  // every unit, so the two lines never disagree (optional 12).
  function rateLine(weeklyKg, unit) {
    if (!(Math.abs(weeklyKg) >= progressSettings.flatKg)) return 'Holding steady';
    const amount = round1(Math.abs(weightIn(weeklyKg, unit)));
    return `${weeklyKg < 0 ? 'Down' : 'Up'} ${fmt1(amount)} ${unit} a week`;
  }
  // Before the 28-day rule: "Trend down 0.9 kg since Nov 28" (the first weigh-in's date).
  function sinceLine(series, unit, today = null, word = 'Trend') {
    const first = series[0];
    const change = series.at(-1).trend - first.trend;
    const amount = round1(Math.abs(weightIn(change, unit)));
    return amount === 0 ? `${word} unchanged since ${shortDay(first.day, today)}` : `${word} ${change < 0 ? 'down' : 'up'} ${fmt1(amount)} ${unit} since ${shortDay(first.day, today)}`;
  }
  const projectionWords = { atGoal: 'You\'re at your goal.', flat: 'Your weight is holding steady.', away: 'Your trend is moving away from your goal.', far: 'More than two years at this pace.' };
  const projectionLine = projection => (projection.kind === 'date' ? `At this pace: around ${longDay(projection.date)}.` : projectionWords[projection.kind]);

  // The goal weight (settings.goal): { weight, unit, setOn, startTrendKg, goal: 'lose' | 'gain' }, or { cleared: true,
  // setOn } once cleared (so a restore of an older file does not bring a cleared goal back: settings come from a file
  // only when this phone has none).
  function checkGoal(goal) {
    if (!goal || typeof goal !== 'object' || Array.isArray(goal) || !isDay(goal.setOn)) return false;
    if (goal.cleared === true) return true;
    if (!['kg', 'lb'].includes(goal.unit) || !(typeof goal.weight === 'number' && Number.isFinite(goal.weight))) return false;
    const kg = kgFrom(goal.weight, goal.unit);
    const [low, high] = progressSettings.weightKg;
    if (kg < low - 0.05 || kg > high + 0.05) return false;
    return (goal.startTrendKg === null || goal.startTrendKg === undefined || (typeof goal.startTrendKg === 'number' && Number.isFinite(goal.startTrendKg))) &&
      (goal.goal === undefined || goal.goal === null || ['lose', 'gain'].includes(goal.goal));
  }
  const goalKgOf = goal => (checkGoal(goal) && goal.cleared !== true ? kgFrom(goal.weight, goal.unit) : null);
  const makeGoal = ({ weight, unit, setOn, startTrendKg }) => ({ weight, unit, setOn, startTrendKg: startTrendKg === null ? null : round3(startTrendKg),
    goal: startTrendKg !== null && kgFrom(weight, unit) > startTrendKg ? 'gain' : 'lose' });

  // A weight typed on Progress (a weigh-in or a goal), in your unit, to 0.1. Gives { ok, value, error }.
  function readWeight(text, unit) {
    const n = parseNumber(text);
    const [low, high] = progressSettings.weightKg.map(kg => round0(weightIn(kg, unit)));
    if (n === null) return { ok: false, error: `Type a weight in ${unit}.` };
    if (Number.isNaN(n)) return { ok: false, error: `Type a number, like ${unit === 'lb' ? '180.5' : '81.5'}.` };
    const value = round1(n);
    if (value < low || value > high) return { ok: false, error: `Type a weight between ${low} and ${high} ${unit}.` };
    return { ok: true, value };
  }
  // A body fat percentage: whole or one decimal, 3 to 60 (the setup's range).
  // blank: the words for an empty field (a goal asks for "a goal").
  function readBodyFat(text, { blank = 'Type your body fat %.' } = {}) {
    const n = parseNumber(text);
    const [low, high] = targetSettings.bodyFat;
    if (n === null) return { ok: false, error: blank };
    if (Number.isNaN(n)) return { ok: false, error: 'Type a number, like 18.5.' };
    const value = round1(n);
    if (value < low || value > high) return { ok: false, error: `Type a body fat between ${low} and ${high} %.` };
    return { ok: true, value };
  }
  // A measurement in cm or inches, to 0.1.
  function readMeasure(text, unit) {
    const n = parseNumber(text);
    const [low, high] = unit === 'in' ? progressSettings.measureIn : progressSettings.measureCm;
    if (n === null) return { ok: false, error: `Type it in ${unit}.` };
    if (Number.isNaN(n)) return { ok: false, error: `Type a number, like ${unit === 'in' ? '33.5' : '84.5'}.` };
    const value = round1(n);
    if (value < low || value > high) return { ok: false, error: `Type a number between ${low} and ${high} ${unit}.` };
    return { ok: true, value };
  }
  // Measurements follow the app's unit (D6): inches when it is lb, cm when it is kg.
  const measureUnit = unit => (unit === 'kg' ? 'cm' : 'in');
  const measureIn = (value, from, to) => (from === to ? value : to === 'in' ? value / targetSettings.cmPerInch : value * targetSettings.cmPerInch);

  // A measurement or body-fat reading as stored: { id: 'day:site', v: 1, day, site, value, unit, createdAt, updatedAt },
  // body fat with unit '%' and its method. before: the record it replaces, which keeps its createdAt.
  const makeMeasurement = ({ day, site, value, unit, now, before = null, method = undefined }) => ({
    id: `${day}:${site}`, v: 1, day, site, value, unit, ...(site === bodyFatSite ? { method: method ?? null } : {}),
    createdAt: before?.createdAt ?? now, updatedAt: now });
  // A stored or restored measurement (D31). Body fat: '%' within 3 to 60 and a known method; any other site: cm or in,
  // above 0 and at most 1,000 (review 2026-12-03).
  function checkMeasurement(m) {
    if (!m || typeof m !== 'object' || Array.isArray(m) || m.v !== 1 || !isDay(m.day) || typeof m.site !== 'string' || !/^[a-z-]{1,40}$/.test(m.site)) return false;
    if (m.id !== `${m.day}:${m.site}` || !isAmount(m.value) || m.value <= 0) return false;
    if (![m.createdAt, m.updatedAt].every(at => at === undefined || isTime(at))) return false;
    if (m.site === bodyFatSite) {
      const [low, high] = targetSettings.bodyFat;
      return m.unit === '%' && m.value >= low && m.value <= high && (m.method === undefined || m.method === null || bodyFatMethods.some(way => way.key === m.method));
    }
    // Water and steps (2026-12-04, the lead's data contract): one record per day, the day's total. Water in ml to one
    // decimal, at most 20,000; steps a whole number, at most 200,000, typed by hand ('manual') or, in a native version
    // later, read from Apple Health ('health').
    // adds (D100, 2026-12-05) is not looked at here, as main's code does not (review 2026-12-05, S1): the total is the
    // day's water, so a list this version cannot use (a later version's, say) never hides the day or locks it. waterAdds
    // decides whether a list is usable; an unusable one only turns Undo off.
    if (m.site === waterSite) return m.unit === 'ml' && m.value <= extraSettings.waterMostMl && round1(m.value) === m.value;
    if (m.site === stepsSite) return m.unit === 'steps' && Number.isInteger(m.value) && m.value <= extraSettings.stepsMost && stepSources.includes(m.source);
    return ['cm', 'in'].includes(m.unit) && m.value <= 1000;
  }

  // The weight report for the Progress view. weighIns as stored; today: the day key; goal: settings.goal; target: the
  // targets in force today (its worked.realPaceKg is the real pace after the cap and the floor). Gives the series
  // (each weigh-in with its trend, in kg) and every line to show, or { count: 0 }.
  // The way a goal points: its stored direction (D66), else from the trend it was set at, else none.
  function goalDirection(goal, goalKg) {
    if (goal?.goal === 'lose' || goal?.goal === 'gain') return goal.goal;
    if (typeof goal?.startTrendKg === 'number' && Number.isFinite(goal.startTrendKg)) return goalKg > goal.startTrendKg ? 'gain' : 'lose';
    return null;
  }
  function weightReport({ weighIns, today, unit, goal = null, target = null }) {
    const p = progressSettings;
    // A weigh-in dated after today (a time zone change, a restored file) is not shown or counted (optional 12).
    const all = weightTrend(weighIns);
    const series = all.filter(point => point.day <= today);
    if (!series.length) return { series, count: 0, future: all.length };
    const latest = series.at(-1);
    const showTrend = series.length >= p.lineFrom;
    const ready = rateReady(series, today);
    const weeklyKg = ready ? weeklyChange(series) : null;
    const age = daysBetween(latest.day, today);
    const report = { series, count: series.length, future: all.length - series.length, latest, trendKg: latest.trend, showTrend, ready, weeklyKg,
      rate: weeklyKg === null ? null : rateLine(weeklyKg, unit), since: showTrend ? sinceLine(series, unit, today) : null,
      // Over 7 days old, the trend is "as of" its date (optional 7), and the goal's dates wait for a weigh-in (M2).
      age, stale: age > p.freshDays, asOf: age > p.freshDays ? shortDay(latest.day, today) : null,
      wait: ready || !showTrend ? null : rateWait(series, today) };
    const goalKg = goalKgOf(goal);
    if (goalKg === null) return report;
    const left = goalKg - latest.trend;
    const direction = goalDirection(goal, goalKg);
    report.goalKg = goalKg;
    report.direction = direction;
    // Past the goal in its own direction by more than 0.5 kg (M5): said plainly, with no date lines.
    // left = goal - trend: a Lose goal is passed when the trend is under it (left above 0), a Gain goal when over it.
    const past = direction === 'lose' ? left > p.atGoalKg : direction === 'gain' ? -left > p.atGoalKg : false;
    if (past) {
      report.past = true;
      report.left = `You're ${fmt1(Math.abs(weightIn(left, unit)))} ${unit} past your goal.`;
      return report;
    }
    if (Math.abs(left) <= p.atGoalKg) { report.left = projectionWords.atGoal; report.atGoal = true; return report; }
    report.left = `${fmt1(Math.abs(weightIn(left, unit)))} ${unit} to go`;
    // Both dates count from today, and need a weigh-in at most 7 days old (M2), so neither is ever before today.
    if (report.stale) { report.datesWait = 'Weigh in to see your dates.'; return report; }
    if (weeklyKg !== null) {
      report.projection = projectGoal({ day: today, trendKg: latest.trend, goalKg, weeklyKg });
      report.projectionText = projectionLine(report.projection);
    }
    // The planned pace: the targets' real pace (kg lost a week; negative is a gain), compared on the same footing.
    const pace = target?.worked?.realPaceKg;
    if (typeof pace === 'number' && Number.isFinite(pace) && pace !== 0) {
      const planned = projectGoal({ day: today, trendKg: latest.trend, goalKg, weeklyKg: -pace });
      const at = `At your planned pace (${pace > 0 ? 'down' : 'up'} ${weekly(pace, unit)} a week)`;
      report.planned = planned.kind === 'date' ? `${at}: around ${longDay(planned.date)}.` : planned.kind === 'far' ? `${at}: more than two years.`
        : planned.kind === 'away' ? `${at}, your targets move you away from your goal.` : null;
    }
    return report;
  }

  // Body-fat readings: the measurements with site 'body-fat', oldest first.
  const bodyFatReadings = records => (Array.isArray(records) ? records : []).filter(m => m?.site === bodyFatSite && checkMeasurement(m)).sort(byDay);
  // The latest logged body fat (the setup fills from it, and the re-check card reads it), or null.
  const latestBodyFat = records => bodyFatReadings(records).at(-1) ?? null;
  // The weight trend nearest a day (the last weigh-in on or before it, or the first after), within 30 days: { kg, day }.
  function weightNear(series, day) {
    let best = null;
    for (const point of series) {
      const gap = Math.abs(daysBetween(point.day, day));
      if (gap <= progressSettings.nearDays && (!best || gap < best.gap)) best = { kg: point.trend, day: point.day, gap };
    }
    return best ? { kg: best.kg, day: best.day } : null;
  }
  // Lean and fat mass from a weight and a body fat (lean = weight x (1 - body fat)).
  const leanAndFat = (weightKg, bodyFat) => ({ leanKg: leanKgOf(weightKg, bodyFat), fatKg: weightKg - leanKgOf(weightKg, bodyFat) });
  // Lean and fat mass over time (D73, built 2026-12-05): each reading in the body-fat line (one method, with its trend)
  // paired with the weight trend nearest it, within 30 days (D67's pairing); a reading with no weigh-in that near is left
  // out. The dots come from the reading, the line from the body-fat trend, as on the body-fat chart. All in kg.
  function massPoints(series, weights) {
    const out = [];
    for (const point of series) {
      const near = weightNear(weights, point.day);
      if (!near) continue;
      const reading = leanAndFat(near.kg, point.value);
      const trend = leanAndFat(near.kg, point.trend);
      out.push({ day: point.day, weightKg: near.kg, weightDay: near.day, leanKg: reading.leanKg, fatKg: reading.fatKg, leanTrendKg: trend.leanKg, fatTrendKg: trend.fatKg });
    }
    return out;
  }
  // The two mass charts' axes (review 2026-12-05, S3): each around its own values, both with the same span, at least
  // 2 kg, so a kilogram is the same height on both and a change too small to measure is not drawn as a plunge. In the
  // unit shown. Gives { lean: { min, max }, fat: { min, max }, span }.
  // The chart (chart.js, niceRange) rounds its axis out to a tick step of 1, 2, 2.5 or 5 times a power of 10, a quarter of
  // the range or more; so each end here sits on that step and the span is a whole number of steps, and both charts get
  // exactly this span.
  const tickStep = range => { const rough = range / 4; const magnitude = 10 ** Math.floor(Math.log10(rough)); return [1, 2, 2.5, 5, 10].map(m => m * magnitude).find(s => s >= rough); };
  function massAxes(mass, unit) {
    const ends = keys => { const values = mass.flatMap(point => keys.map(key => weightIn(point[key], unit))); return [Math.min(...values), Math.max(...values)]; };
    const both = [ends(['leanKg', 'leanTrendKg']), ends(['fatKg', 'fatTrendKg'])];
    let span = Math.max(weightIn(progressSettings.massSpanKg, unit), ...both.map(([low, high]) => high - low));
    for (let tries = 0; tries < 20; tries++) {
      const step = tickStep(span);
      const whole = Math.ceil(span / step - 1e-9) * step;
      const axes = both.map(([low, high]) => { const min = Math.floor(((low + high) / 2 - whole / 2) / step + 1e-9) * step; return { min: round3(min), max: round3(min + whole), high }; });
      if (tickStep(whole) === step && axes.every(axis => axis.max >= axis.high - 1e-9)) return { lean: { min: axes[0].min, max: axes[0].max }, fat: { min: axes[1].min, max: axes[1].max }, span: round3(whole) };
      span = whole + step;
    }
    const mid = ([low, high]) => ({ min: (low + high) / 2 - span / 2, max: (low + high) / 2 + span / 2 });
    return { lean: mid(both[0]), fat: mid(both[1]), span };
  }

  // The body-fat report. Only readings by the latest reading's method are in one line, so methods are never mixed; from
  // 3 of them the trend (the same smoothing as weight) is what is shown, not the last reading. Lean and fat mass come
  // from the weight trend nearest the latest reading and the body fat shown.
  function bodyFatReport({ records, weighIns, unit, today = null }) {
    const all = bodyFatReadings(records);
    if (!all.length) return { count: 0 };
    const latest = all.at(-1);
    const method = latest.method ?? null;
    const same = all.filter(m => (m.method ?? null) === method);
    const series = smooth(same.map(m => ({ day: m.day, value: m.value })));
    const showTrend = series.length >= progressSettings.lineFrom;
    const percent = showTrend ? series.at(-1).trend : latest.value;
    // A weigh-in dated after today is left out, as weightReport does (review 2026-12-05, optional 4).
    const weights = weightTrend(weighIns).filter(point => !today || point.day <= today);
    const weightNow = weightNear(weights, latest.day);
    const report = { count: all.length, latest, method, series, showTrend, percent: round1(percent), others: all.length - same.length };
    // Lean and fat mass as lines (D73): only from 3 readings by one method, each with a weigh-in near it.
    report.mass = massPoints(series, weights);
    report.showMass = showTrend && report.mass.length >= progressSettings.lineFrom;
    if (weightNow) {
      const now = leanAndFat(weightNow.kg, percent);
      Object.assign(report, { leanKg: now.leanKg, fatKg: now.fatKg, weightDay: weightNow.day,
        lean: `Lean mass ${weightText(now.leanKg, unit)}`, fat: `Fat mass ${weightText(now.fatKg, unit)}` });
      // "Lean mass up or down since" only from 3 readings by one method, so one odd reading is not shown as a fact
      // (optional 8).
      const first = series[0];
      const weightThen = series.length >= progressSettings.lineFrom ? weightNear(weights, first.day) : null;
      if (weightThen) {
        // Under 0.5 kg (the rule in kg, in every unit) it is "about the same": the body-fat trend runs behind the
        // readings, and a change that small is under what any method can measure (review 2026-12-05, S6).
        const change = now.leanKg - leanAndFat(weightThen.kg, first.trend).leanKg;
        const amount = round1(Math.abs(weightIn(change, unit)));
        report.leanSince = Math.abs(change) < progressSettings.leanSameKg ? `Lean mass about the same since ${shortDay(first.day, today)}`
          : `Lean mass ${change < 0 ? 'down' : 'up'} ${fmt1(amount)} ${unit} since ${shortDay(first.day, today)}`;
      }
    }
    return report;
  }

  // The goal-weight guard (Weight Tracking note, changed 2026-12-03 at your direction: body fat, not a height-and-weight
  // index). With a body fat logged, a goal under your weight that would leave your body fat under the Lose line for your
  // sex, with your lean mass held, is refused. No body fat: no check. leanKg: the lean mass the body-fat card shows (its
  // reading paired with the weight trend nearest it, D67; review 2026-12-03, optional 2), else today's weight x the body
  // fat. The refusal says the number (optional 4).
  function goalGuard({ goalKg, weightKg, bodyFat, sex, leanKg = null }) {
    if (!hasBodyFat(bodyFat) || !(weightKg > 0) || !(goalKg > 0) || goalKg >= weightKg) return { ok: true };
    const line = targetSettings.lowBodyFat[sexes.includes(sex) ? sex : 'unsaid'];
    const lean = typeof leanKg === 'number' && leanKg > 0 ? leanKg : leanKgOf(weightKg, bodyFat);
    const atGoal = clean((1 - lean / goalKg) * 100);
    return atGoal < line ? { ok: false, atGoal: round1(atGoal), line, error: 'That goal would take your body fat lower than the app sets targets for, so it won\'t set it.' }
      : { ok: true, atGoal: round1(atGoal), line };
  }
  // "At 68 kg, with your lean mass held, your body fat would be about 6 %."
  const goalGuardNumber = (guard, goalKg, unit) => `At ${weightText(goalKg, unit)}, with your lean mass held, your body fat would be about ${fmtInt(Math.max(0, guard.atGoal))} %.`;
  // A body fat more than 10 points from the last reading by the same method (not the one being edited) asks "Save it
  // anyway?" (optional 8). Gives that last reading, or null.
  function bodyFatJump(records, { value, method, id = null }) {
    const last = bodyFatReadings(records).filter(m => (m.method ?? null) === (method ?? null) && m.id !== id).at(-1);
    return last && Math.abs(value - last.value) > progressSettings.jumpPoints ? last : null;
  }
  // The body fat the re-check card and the setup use (optional 5): the newer of your latest reading (its updatedAt) and
  // the one saved with your answers (when today's targets were saved, their createdAt). Gives { value, day, from:
  // 'log' | 'setup' } or null.
  function bodyFatNow({ records, profile = null, target = null }) {
    const reading = latestBodyFat(records);
    const saved = hasBodyFat(profile?.bodyFat) ? profile.bodyFat : null;
    const savedAt = typeof target?.createdAt === 'string' ? Date.parse(target.createdAt) : NaN;
    const readAt = reading ? Date.parse(reading.updatedAt ?? reading.createdAt ?? '') : NaN;
    if (reading && (saved === null || !Number.isFinite(savedAt) || !(readAt < savedAt))) return { value: reading.value, day: reading.day, from: 'log' };
    return saved === null ? null : { value: saved, day: null, from: 'setup' };
  }

  // ---------- a goal as a body fat (D73, built 2026-12-05) ----------
  // settings.fatGoal: { percent, setOn, startPercent, method, goal: 'lose' | 'gain' }: the goal, the day it was set, the
  // body fat shown then and that line's method, and its direction. Cleared: { cleared: true, setOn }, as the weight goal
  // (D66). Its own key beside settings.goal, so the weight goal is untouched, and an older copy of the app ignores it.
  function checkFatGoal(goal) {
    if (!goal || typeof goal !== 'object' || Array.isArray(goal) || !isDay(goal.setOn)) return false;
    if (goal.cleared === true) return true;
    const [low, high] = targetSettings.bodyFat;
    const inRange = n => typeof n === 'number' && Number.isFinite(n) && n >= low && n <= high;
    return inRange(goal.percent) && (goal.startPercent === null || goal.startPercent === undefined || inRange(goal.startPercent)) &&
      (goal.method === null || goal.method === undefined || bodyFatMethods.some(way => way.key === goal.method)) &&
      (goal.goal === null || goal.goal === undefined || ['lose', 'gain'].includes(goal.goal));
  }
  const fatGoalOf = goal => (checkFatGoal(goal) && goal.cleared !== true ? goal.percent : null);
  const makeFatGoal = ({ percent, setOn, startPercent = null, method = null }) => ({ percent, setOn, startPercent: hasBodyFat(startPercent) ? round1(startPercent) : null,
    method: method ?? null, goal: hasBodyFat(startPercent) && percent > startPercent ? 'gain' : 'lose' });
  // The guard, as the weight goal's (D65): a goal under the Lose line for your sex (8 % male, 16 % female, 12 % not said,
  // D54) is refused when it is under the body fat shown now. One above it (back up toward the line) is not.
  function fatGoalGuard({ percent, nowPercent = null, sex = null }) {
    const line = targetSettings.lowBodyFat[sexes.includes(sex) ? sex : 'unsaid'];
    if (percent >= line || (hasBodyFat(nowPercent) && percent >= nowPercent)) return { ok: true, line };
    return { ok: false, line, error: `That goal is under ${line} %, lower than the app sets targets for, so it won't set it.` };
  }
  const pointsText = n => `${fmt1(n)} ${round1(n) === 1 ? 'point' : 'points'}`;
  const fatProjectionWords = { flat: 'Your weight is holding steady.', away: 'Your weight trend is moving away from this goal.', far: 'More than two years at this pace.',
    atGoal: 'Your weight is near the weight for this goal. Log your body fat to see where you are.' };

  // The body-fat goal's lines. goal: settings.fatGoal; fat: bodyFatReport(...); weight: weightReport(...). The amount
  // left is in points of body fat (from the body fat the card shows), and as a weight with the card's lean mass held
  // (lean / (1 - goal)). The date uses the weight's own weekly change, so the same 28-day rule (D16), the same fresh
  // weigh-in (D74), and a reading at most 30 days old. Gives null without a goal.
  // sex: as the guard takes it; a goal under the line (one saved before a new reading, or from a file) is never counted
  // down (review 2026-12-05, S2).
  function fatGoalReport({ goal, fat, weight = null, unit, today, sex = null }) {
    const p = progressSettings;
    const percent = fatGoalOf(goal);
    if (percent === null) return null;
    const report = { percent };
    if (!fat?.count) { report.wait = 'Log your body fat to see how far you have to go.'; return report; }
    // Both are to one decimal; rounded so 16.1 - 15.6 is 0.5, at the goal, not a hair over (S1).
    const left = round1(percent - fat.percent);   // below 0: down to go
    const direction = goal.goal === 'lose' || goal.goal === 'gain' ? goal.goal : hasBodyFat(goal.startPercent) ? (percent > goal.startPercent ? 'gain' : 'lose') : null;
    report.direction = direction;
    if (goal.method && fat.method && goal.method !== fat.method) {
      const name = key => (bodyFatMethods.find(way => way.key === key)?.name ?? '').toLowerCase();
      report.otherMethod = `You set this goal from ${name(goal.method)} readings. Your latest reading is by ${name(fat.method)}, so the two may not compare.`;
    }
    // Past it in its own direction by more than 0.5 points: said plainly, with no date (as D75).
    const past = direction === 'lose' ? left > p.atGoalPoints : direction === 'gain' ? -left > p.atGoalPoints : false;
    if (past) { report.past = true; report.left = `You're ${pointsText(Math.abs(left))} past your goal.`; return report; }
    if (Math.abs(left) <= p.atGoalPoints) { report.atGoal = true; report.left = 'You\'re at your goal.'; return report; }
    report.left = `${pointsText(Math.abs(left))} to go`;
    const guard = fatGoalGuard({ percent, nowPercent: fat.percent, sex });
    if (!guard.ok) {
      report.underLine = `This goal is under ${guard.line} %, lower than the app sets targets for. Change it to see a weight and a date.`;
      return report;
    }
    if (typeof fat.leanKg === 'number' && fat.leanKg > 0) {
      const goalKg = fat.leanKg / (1 - percent / 100);
      const changeKg = fat.leanKg + fat.fatKg - goalKg;   // the weight paired with the reading, less the goal's: fat to lose
      Object.assign(report, { goalKg, changeKg });
      report.weightLine = `With your lean mass held, that is about ${weightText(goalKg, unit)}: about ${weightText(Math.abs(changeKg), unit)} of fat to ${changeKg > 0 ? 'lose' : 'gain'}.`;
    } else { report.dateWait = 'Log a weigh-in near your body fat reading to see a date.'; return report; }
    if (!weight?.count) report.dateWait = 'Log a weigh-in to see a date.';
    else if (weight.stale) report.dateWait = 'Weigh in to see a date.';
    else if (daysBetween(fat.latest.day, today) > p.nearDays) report.dateWait = `Log your body fat to see a date. Your latest reading is more than ${p.nearDays} days old.`;
    else if (weight.weeklyKg === null || weight.weeklyKg === undefined) report.dateWait = 'A date shows once there is enough data for a weekly change.';
    else if (report.changeKg > 0 ? weight.trendKg < report.goalKg - p.atGoalKg : weight.trendKg > report.goalKg + p.atGoalKg) {
      // The weight trend has already gone past the goal's weight, the way it had to move (M1): the reading is behind
      // the scale, so no date and never "moving away".
      report.projection = { kind: 'passedWeight' };
      report.projectionText = `Your weight is now ${report.changeKg > 0 ? 'under' : 'over'} the weight for this goal. Log your body fat to see where you are.`;
    } else {
      report.projection = projectGoal({ day: today, trendKg: weight.trendKg, goalKg: report.goalKg, weeklyKg: weight.weeklyKg });
      report.projectionText = report.projection.kind === 'date' ? `At your weight's pace, with your lean mass held: around ${longDay(report.projection.date)}.` : fatProjectionWords[report.projection.kind];
    }
    return report;
  }

  // A measurement site's report in your unit: its readings oldest first (each in the unit shown), the latest and its
  // change since the first ("Waist down 3.5 cm since Dec 2"). No smoothing: measurements are raw points.
  function measureReport(records, site, unit, today = null) {
    const shownIn = measureUnit(unit);
    const list = (Array.isArray(records) ? records : []).filter(m => m?.site === site && checkMeasurement(m)).sort(byDay)
      .map(m => ({ ...m, shown: measureIn(m.value, m.unit, shownIn) }));
    const name = sites.find(s => s.key === site)?.name ?? site;
    if (!list.length) return { site, name, unit: shownIn, count: 0, list };
    const latest = list.at(-1);
    const report = { site, name, unit: shownIn, count: list.length, list, latest, latestText: `${fmt1(latest.shown)} ${shownIn}` };
    if (list.length > 1) {
      const change = latest.shown - list[0].shown;
      const amount = round1(Math.abs(change));
      report.since = amount === 0 ? `${name} unchanged since ${shortDay(list[0].day, today)}` : `${name} ${change < 0 ? 'down' : 'up'} ${fmt1(amount)} ${shownIn} since ${shortDay(list[0].day, today)}`;
    }
    return report;
  }

  // The first day a chart range shows (1 month, 3 months, 1 year), or null for all.
  const rangeStart = (key, today) => { const days = progressSettings.ranges.find(range => range.key === key)?.days; return days ? addDays(today, -days) : null; };

  // ---------- water, steps and the last weigh-in on the day screen (2026-12-04, D79 to D92) ----------
  // Water and steps are records in the measurements store, one per day: { id: 'day:water', site: 'water', unit: 'ml',
  // value: the day's total in ml } and { id: 'day:steps', site: 'steps', unit: 'steps', value, source }. Neither counts
  // toward calories, macros or the diet style. Every number is here.
  const extraSettings = {
    mlPerFlOz: 29.5735295625,  // one US fluid ounce
    waterGoalMl: 1892.7,       // half a US gallon, 64 fl oz (D83)
    waterQuickMl: 500,         // the one quick-add button with kg (D84)
    waterQuickOz: 16,          // and with lb: 16 fl oz, saved as 473.2 ml (D84)
    waterMostMl: 20000,        // one day's total (the data contract)
    waterGoalRange: [250, 10000],
    stepGoal: 8000,            // D86, changed 2026-12-05 at your direction (D101): 8,000 a day by default (before: 7,000)
    stepGoalLose: 10000,       // ... and 10,000 while today's targets are to lose weight (a cut)
    waterUndoMost: 10,         // the last adds a day's water record keeps, so Undo can take them back one at a time (D100)
    stepsMost: 200000,         // one day (the data contract)
    stepGoalRange: [1000, 100000],
    leadInDays: 7,             // the strip's lead-in from the month before, in a month's first week
  };
  const waterSite = 'water';
  const stepsSite = 'steps';
  // 'manual': typed here. 'health': kept for a native version that reads Apple Health (D88); a web app cannot.
  const stepSources = ['manual', 'health'];

  // Water follows the app's unit (D6, D82): fluid ounces with lb, millilitres with kg.
  const waterUnit = unit => (unit === 'lb' ? 'oz' : 'ml');
  const mlFrom = (value, shownIn) => round1(shownIn === 'oz' ? value * extraSettings.mlPerFlOz : value);
  const waterIn = (ml, shownIn) => (shownIn === 'oz' ? ml / extraSettings.mlPerFlOz : ml);
  // ml shown whole ("1,893"); ounces to one decimal ("16.9", "64").
  const waterNumber = (ml, shownIn) => (shownIn === 'oz' ? round1(waterIn(ml, 'oz')).toLocaleString('en-US', { maximumFractionDigits: 1 }) : fmtInt(ml));
  const waterText = (ml, shownIn) => `${waterNumber(ml, shownIn)} ${shownIn}`;
  // The most a day holds, in the unit shown, rounded down so the number said is one that is allowed (676.2 oz, not 676.3).
  const mostText = shownIn => (shownIn === 'oz' ? `${(Math.floor(clean(waterIn(extraSettings.waterMostMl, 'oz') * 10)) / 10).toLocaleString('en-US')} oz` : waterText(extraSettings.waterMostMl, 'ml'));
  const waterSpoken = (ml, shownIn) => `${waterNumber(ml, shownIn)} ${shownIn === 'oz' ? 'fluid ounces' : 'ml'}`;
  // The quick-add button: +500 ml, or +16 oz with lb (473.2 ml is what is saved: what was really added).
  function waterQuick(unit) {
    const shownIn = waterUnit(unit);
    return shownIn === 'oz'
      ? { ml: mlFrom(extraSettings.waterQuickOz, 'oz'), text: `+${extraSettings.waterQuickOz} oz`, spoken: `${extraSettings.waterQuickOz} fluid ounces` }
      : { ml: extraSettings.waterQuickMl, text: `+${fmtInt(extraSettings.waterQuickMl)} ml`, spoken: `${fmtInt(extraSettings.waterQuickMl)} ml` };
  }

  // A day's water record, or null when the total is 0 (a day with no water has no record). before: the record it
  // replaces, which keeps its createdAt. adds (D100, 2026-12-05): the day's last adds in ml, oldest first, at most 10,
  // kept so Undo can take back the most recent one; a total set by hand has none, so an add from before it can never be
  // taken off it. The total (value) is always the day's water: adds only say how the last of it came.
  const makeWater = ({ day, ml, now, before = null, adds = [] }) => (round1(ml) > 0
    ? { id: `${day}:${waterSite}`, day, site: waterSite, unit: 'ml', value: round1(ml), v: 1, ...(adds.length ? { adds } : {}), createdAt: before?.createdAt ?? now, updatedAt: now }
    : null);
  // The adds a stored record holds, when its list is one this version can use: 1 to 10 amounts above 0, each in tenths
  // of a ml, adding up to no more than the total. Else none (no list, as every record before 2026-12-05, or one this
  // version can't use), so Undo is off and the next add or typed total writes a fresh list (S1).
  const usableAdds = (adds, value) => Array.isArray(adds) && adds.length >= 1 && adds.length <= extraSettings.waterUndoMost &&
    adds.every(ml => isAmount(ml) && ml > 0 && round1(ml) === ml) && round1(adds.reduce((sum, ml) => sum + ml, 0)) <= value;
  const waterAdds = record => (record && checkMeasurement(record) && record.site === waterSite && usableAdds(record.adds, record.value) ? record.adds : []);
  // A water record as this version writes it: readable, with a usable list or none (storage never puts anything else, S2).
  const checkWater = record => Boolean(record) && checkMeasurement(record) && record.site === waterSite && (record.adds === undefined || waterAdds(record).length > 0);
  // Adding ml to a day: the new record (the add joins its list), or an error when the amount is not above 0 or the day
  // would go over 20,000 ml.
  function addWater(before, ml, { day, now }) {
    if (!(round1(ml) > 0)) return { error: 'Type an amount above 0.' };
    const total = round1((before && checkMeasurement(before) ? before.value : 0) + ml);
    if (total > extraSettings.waterMostMl) return { error: `That would make more than ${fmtInt(extraSettings.waterMostMl)} ml in one day. Check the amount.` };
    return { record: makeWater({ day, ml: total, now, before, adds: [...waterAdds(before), round1(ml)].slice(-extraSettings.waterUndoMost) }) };
  }
  // The most recent add Undo would take back, in ml, or null (no add since the day was set by hand, or none at all).
  const lastWaterAdd = record => waterAdds(record).at(-1) ?? null;
  // Undo of the most recent add (D100): the total less that add (never under 0), and the list without it, so a second
  // Undo takes back the add before. Gives { record (null when the day is back to 0), ml } or { error }.
  function undoLastWater(record, { day, now }) {
    const ml = lastWaterAdd(record);
    if (ml === null) return { error: record && checkMeasurement(record) ? 'There is no add to take back. The total was typed, or the adds are older than the last 10.' : 'There is no water to take back.' };
    return { ml, record: makeWater({ day, ml: Math.max(0, round1(record.value - ml)), now, before: record, adds: waterAdds(record).slice(0, -1) }) };
  }
  // Undo from the message after one add (a toast): takes that amount off, with its place in the list, so water added
  // since (Home, another window) stays. Refused when the list no longer has it (the total was set by hand since).
  function takeWaterAdd(record, ml, { day, now }) {
    const adds = waterAdds(record);
    const at = adds.lastIndexOf(round1(ml));
    if (at < 0) return { error: record && checkMeasurement(record) ? 'That add can no longer be taken off: the day\'s total was typed, or the add was already taken back.' : 'The day\'s water was cleared since, so there is nothing to take off.' };
    return { record: makeWater({ day, ml: Math.max(0, round1(record.value - ml)), now, before: record, adds: adds.filter((_, i) => i !== at) }) };
  }
  const makeSteps = ({ day, steps, now, before = null, source = 'manual' }) => (steps > 0
    ? { id: `${day}:${stepsSite}`, day, site: stepsSite, unit: 'steps', value: steps, source, v: 1, createdAt: before?.createdAt ?? now, updatedAt: now }
    : null);

  // A typed amount of water in the unit shown. zero: whether 0 is allowed (a day's total; 0 clears the day).
  // In ml, "1,500" or "1.500" would read as 1.5: refused, as everywhere a thousands mark can only be a typo (D58). In
  // ounces a day holds at most 676.2, so a thousands mark is impossible: "33.814" and "0.125" are decimals (review
  // 2026-12-04, optional 6).
  function readWater(text, shownIn, { zero = false } = {}) {
    const raw = String(text ?? '').trim();
    if (shownIn !== 'oz' && /^\d{1,3}[.,]\d{3}$/.test(raw)) return { error: `Type it without a ${raw.includes(',') ? 'comma' : 'point'}, like ${shownIn === 'oz' ? '16' : '1500'}.` };
    const n = parseNumber(raw);
    if (n === null) return { error: zero ? 'Type the total, or 0 to clear the day.' : 'Type an amount.' };
    if (Number.isNaN(n)) return { error: `Type a number, like ${shownIn === 'oz' ? '12.5' : '250'}.` };
    const ml = mlFrom(n, shownIn);
    if (!zero && ml <= 0) return { error: 'Type an amount above 0.' };
    if (ml > extraSettings.waterMostMl) return { error: `That is more than ${mostText(shownIn)} in a day.` };
    return { ml };
  }
  // Steps are whole, so "8,500", "8.500" and "8 500" can only mean 8500 (D87): read as thousands, not refused.
  function readSteps(text, { most = extraSettings.stepsMost, least = 0, blank = 'Type your steps, or 0 to clear the day.' } = {}) {
    const raw = String(text ?? '').trim();
    if (!raw) return { error: blank };
    const grouped = /^\d{1,3}(?:[.,\s  ]\d{3})+$/.test(raw) ? raw.replace(/[.,\s  ]/g, '') : raw;
    if (!/^\d+$/.test(grouped)) return { error: 'Type a whole number, like 8500.' };
    const steps = Number(grouped);
    if (steps > most) return { error: `That is more than ${fmtInt(most)}.` };
    if (steps < least) return { error: `Type at least ${fmtInt(least)}.` };
    return { steps };
  }

  // Goals (D85): one each, in settings, used for every day shown. waterGoal: { ml }, stepGoal: { steps }.
  const checkWaterGoal = goal => Boolean(goal) && typeof goal === 'object' && !Array.isArray(goal) && typeof goal.ml === 'number' && Number.isFinite(goal.ml) &&
    goal.ml >= extraSettings.waterGoalRange[0] && goal.ml <= extraSettings.waterGoalRange[1];
  const checkStepGoal = goal => Boolean(goal) && typeof goal === 'object' && !Array.isArray(goal) && Number.isInteger(goal.steps) &&
    goal.steps >= extraSettings.stepGoalRange[0] && goal.steps <= extraSettings.stepGoalRange[1];
  const waterGoalOf = goal => (checkWaterGoal(goal) ? goal.ml : extraSettings.waterGoalMl);
  // The step goal (D101, 2026-12-05, your direction): a goal you saved always; else 8,000, or 10,000 while the targets
  // in force today are to lose weight (worked out with Lose; targets typed by hand or turned off say no goal, so 8,000).
  const onCut = target => Boolean(target) && target.off !== true && target.inputs?.goal === 'lose';
  const stepGoalDefault = target => (onCut(target) ? extraSettings.stepGoalLose : extraSettings.stepGoal);
  const stepGoalOf = (goal, target = null) => (checkStepGoal(goal) ? goal.steps : stepGoalDefault(target));
  // The Steps sheet's line under the goal: whether yours is saved or the default, and which default.
  const stepGoalNote = (goal, target = null) => (checkStepGoal(goal)
    ? `You set ${fmtInt(goal.steps)}. It applies to every day.`
    : onCut(target) ? `${fmtInt(extraSettings.stepGoalLose)} while your targets were worked out with Lose, unless you change it; ${fmtInt(extraSettings.stepGoal)} otherwise. It applies to every day.`
      : `${fmtInt(extraSettings.stepGoal)} unless you change it, or ${fmtInt(extraSettings.stepGoalLose)} while your targets were worked out with Lose. It applies to every day.`);
  function readWaterGoal(text, shownIn) {
    const read = readWater(text, shownIn);
    if (read.error) return read;
    const [low, high] = extraSettings.waterGoalRange;
    if (read.ml < low || read.ml > high) return { error: `Type a goal between ${waterText(low, shownIn)} and ${waterText(high, shownIn)}.` };
    return { goal: { ml: read.ml } };
  }
  function readStepGoal(text) {
    const [low, high] = extraSettings.stepGoalRange;
    const read = readSteps(text, { most: high, least: low, blank: 'Type a goal, like 8000.' });
    return read.error ? read : { goal: { steps: read.steps } };
  }

  // How far a day is toward its goal: fill 0 to 100 for the circle, the whole percent (past 100 once the goal is reached)
  // and done.
  function goalProgress(value, goal) {
    const share = goal > 0 ? Math.max(0, value) / goal : 0;
    // The percent is rounded, but never says 100 before the goal is reached (6,999 of 7,000 is 99 %, not 100 %).
    const done = goal > 0 && value >= goal;
    return { fill: Math.min(100, round1(share * 100)), percent: done ? Math.floor(clean(share * 100)) : Math.min(99, Math.round(clean(share * 100))), done };
  }
  // The water and steps cards' words. record: the day's record or null; goal: from the setting.
  function waterSummary(record, goalSetting, unit) {
    const shownIn = waterUnit(unit);
    const ml = record && checkMeasurement(record) && record.site === waterSite ? record.value : 0;
    const goalMl = waterGoalOf(goalSetting);
    // Judged from the numbers as shown (ounces to one decimal, whole ml), so "64 / 64 oz" is the goal reached (M2, review
    // 2026-12-04): each amount is stored to 0.1 ml, and glasses that add up to the goal in ounces can land a few tenths
    // of a millilitre under it.
    const shown = n => (shownIn === 'oz' ? round1(waterIn(n, 'oz')) : round0(n));
    const p = goalProgress(shown(ml), shown(goalMl));
    return { ml, goalMl, unit: shownIn, text: waterNumber(ml, shownIn), goalText: waterNumber(goalMl, shownIn), ...p,
      label: `Water ${waterNumber(ml, shownIn)} of ${waterSpoken(goalMl, shownIn)}, ${p.percent} %${p.done ? ', goal reached' : ''}` };
  }
  // target: the targets in force today, for the default goal (D101).
  function stepsSummary(record, goalSetting, target = null) {
    const steps = record && checkMeasurement(record) && record.site === stepsSite ? record.value : 0;
    const goal = stepGoalOf(goalSetting, target);
    const p = goalProgress(steps, goal);
    return { steps, goal, text: fmtInt(steps), goalText: fmtInt(goal), source: steps ? record.source : null, ...p,
      label: `Steps ${fmtInt(steps)} of ${fmtInt(goal)}, ${p.percent} %${p.done ? ', goal reached' : ''}` };
  }

  // D88, for a native version later: a day's steps from Apple Health and a hand entry are one record. The larger count
  // is kept, with its source: Health only ever counts up during a day, and a hand entry above it is a walk the phone
  // missed (no phone on the treadmill), so neither ever lowers the other. Gives the record to keep (null: none).
  function mergeSteps(record, healthSteps, { day, now }) {
    const here = record && checkMeasurement(record) && record.site === stepsSite ? record : null;
    if (!Number.isInteger(healthSteps) || healthSteps <= 0 || healthSteps > extraSettings.stepsMost) return here;
    if (here && here.value >= healthSteps) return here;
    return makeSteps({ day, steps: healthSteps, now, before: here, source: 'health' });
  }

  // The calendar strip on the day screen (D80, D81): the month of the day shown, from the 1st to the month's end or the
  // last day you can open, whichever comes first. dots: the days in it with food logged (entries only, never water,
  // steps or weigh-ins), from entries that pass their check.
  // from: where the strip starts. In the first week of a month it leads in with the last 7 days of the month before, as
  // Home's strip runs on into the next month, so yesterday is always on it (review 2026-12-04). monthEnd: the month's
  // last day, drawn even when it cannot be opened yet.
  function stripRange(shown, last) {
    const first = `${shown.slice(0, 8)}01`;
    const [y, m, d] = shown.split('-').map(Number);
    const monthEnd = dayKey(new Date(y, m, 0, 12));
    return { first, from: d <= extraSettings.leadInDays ? addDays(first, -extraSettings.leadInDays) : first, last: last < monthEnd ? last : monthEnd, monthEnd };
  }
  // The text inside a goal circle: the percent, or "999%+" past 999, so it never overflows the ring (optional 7).
  const ringText = percent => (percent > 999 ? '999%+' : `${percent}%`);
  const foodDots = entries => [...new Set((Array.isArray(entries) ? entries : []).filter(checkEntry).map(entry => entry.day))].sort();

  // The last weigh-in on or before a day (D90), from workoutStorage.readBodyweight's list, in the app's unit (D6).
  // Gives { day, text } or null.
  function lastWeighIn(weighIns, day, unit) {
    const before = weightPoints(weighIns).filter(point => point.day <= day);
    const last = before.at(-1);
    if (!last) return null;
    const shown = last.unit === unit ? last.weight : weightIn(last.value, unit);
    return { day: last.day, weight: round1(shown), unit, text: `${round1(shown).toLocaleString('en-US', { maximumFractionDigits: 1 })} ${unit}` };
  }

  // ---------- records ----------
  // Tombstones beyond the newest 5,000 are pruned on write (D9).
  const tombstonesToDrop = count => Math.max(0, count - settings.tombstones);

  const isText = (text, most = settings.nameLength) => typeof text === 'string' && text.length > 0 && text.length <= most;
  // fibre and fibreInCarbs (2e) are optional: absent, or a number at or above 0 and true, false or null.
  const isNutrients = n => n && typeof n === 'object' && ['kcal', ...macros].every(key => isAmount(n[key])) &&
    (n.fibre === undefined || isAmount(n.fibre)) && [undefined, null, true, false].includes(n.fibreInCarbs);

  // Checks the shape of a stored or restored record before it is drawn (D31: bad ones are skipped).
  function checkFood(food) {
    if (!food || typeof food !== 'object' || !isText(food.id, 200) || !isText(food.name)) return false;
    if (!bases.includes(food.base) || !isNutrients(food.nutrients) || !Array.isArray(food.servings)) return false;
    return food.servings.every(serving => serving && isText(serving.label) && (serving.size === null || (isAmount(serving.size) && serving.size > 0)));
  }
  function checkEntry(entry) {
    if (!entry || typeof entry !== 'object' || !isText(entry.id, 200) || !isDay(entry.day) || !slots.includes(entry.slot)) return false;
    if (!isText(entry.name) || !['food', 'quick'].includes(entry.kind) || !['kcal', ...macros].every(key => isAmount(entry[key]))) return false;
    if (entry.fibre !== undefined && !isAmount(entry.fibre)) return false;
    if (![entry.servingLabel, entry.mealName].every(label => label === null || label === undefined || isText(label))) return false;
    if (entry.kind === 'quick') return true;
    return Boolean(isAmount(entry.amount) && entry.amount > 0 && entry.per && bases.includes(entry.per.base) && isNutrients(entry.per.nutrients) &&
      factor(entry.per, entry.amount, entry.unit) !== null);
  }
  // A record written by an older version of this code is brought up to date in memory (the v field).
  // Every record is still v1.
  const upgrade = record => record;

  function checkMeal(meal) {
    if (!meal || typeof meal !== 'object' || !isText(meal.id, 200) || !isText(meal.name) || !Array.isArray(meal.items)) return false;
    if (!meal.items.length || meal.items.length > settings.mealItems) return false;
    // A food item needs what checkEntry needs of the entry it logs: an amount above 0 that fits its numbers.
    return meal.items.every(item => item && typeof item === 'object' && isText(item.name) && ['kcal', ...macros].every(key => isAmount(item[key])) &&
      (item.fibre === undefined || isAmount(item.fibre)) &&
      (item.servingLabel === null || item.servingLabel === undefined || isText(item.servingLabel)) &&
      (item.per === null || (item.per && isAmount(item.amount) && item.amount > 0 && bases.includes(item.per.base) && isNutrients(item.per.nutrients) &&
        factor(item.per, item.amount, item.unit) !== null)));
  }

  // ---------- backup (D10, D31) ----------
  // The nutrition part of a backup file: { foods, meals, entries, targets, measurements, settings: { profile, goal },
  // deleted: [{ store, id, at }] }. Photos are not in it (2d exports them on their own).
  const idPattern = /^[A-Za-z0-9._:-]{1,200}$/;
  const isId = id => typeof id === 'string' && idPattern.test(id);
  const tombstoneStores = ['foods', 'meals', 'entries', 'photos'];
  const plainValues = value => value && typeof value === 'object' && !Array.isArray(value) &&
    Object.values(value).every(item => item === null || ['string', 'number', 'boolean'].includes(typeof item)) &&
    Object.values(value).every(item => typeof item !== 'string' || item.length <= 200) &&
    Object.values(value).every(item => typeof item !== 'number' || Number.isFinite(item));
  const isTime = value => typeof value === 'string' && Number.isFinite(Date.parse(value));
  const maybeId = id => id === null || id === undefined || isId(id);
  // { source: 'usda' | 'off' | 'own' (or a later one's), id: the FDC id, the barcode or the food's own id }; a later
  // version may add plain fields.
  const isCopiedFrom = from => plainValues(from) && isText(from.source, 40) && isId(from.id);
  // A food's numbers within what the new food form allows; an entry's or a meal item's totals within what the
  // largest amount of the largest food could give (so nothing the app can make is ever refused).
  const nutrientsWithin = (n, base) => {
    const most = base === 'serving' ? settings.perServing : settings.per100;
    return n.kcal <= most.kcal && macros.every(key => n[key] <= most.grams) && (n.fibre === undefined || n.fibre <= most.grams);
  };
  const totalsWithin = record => record.kcal <= limits.entryKcal && macros.every(key => record[key] <= limits.entryGrams) &&
    (record.fibre === undefined || record.fibre <= limits.entryGrams);
  const amountWithin = (amount, unit) => amount === null || amount === undefined || amount <= (unit === 'serving' ? settings.mostServings : settings.mostGrams);
  const perWithin = per => !per || (nutrientsWithin(per.nutrients, per.base) && (per.servingSize === null || per.servingSize === undefined || per.servingSize <= settings.servingSize));
  const checks = {
    foods: food => food?.v === 1 && isId(food.id) && checkFood(food) && (food.brand === null || food.brand === undefined || isText(food.brand)) &&
      (food.barcode === null || food.barcode === undefined || /^\d{13}$/.test(food.barcode)) && nutrientsWithin(food.nutrients, food.base) &&
      food.servings.every(serving => serving.size === null || serving.size <= settings.servingSize) &&
      // A source this version does not know (a later one's) is kept, as an unknown diet style is (D129).
      (food.source === undefined || food.source === null || isText(food.source, 40)) &&
      // A shop's own code from Open Food Facts, kept so picking it again finds it (D130).
      (food.offCode === undefined || (typeof food.offCode === 'string' && /^\d{1,40}$/.test(food.offCode))) &&
      // A generic food from USDA FoodData Central keeps its FDC id, so picking it again finds it (D181).
      (food.usdaId === undefined || (typeof food.usdaId === 'string' && /^\d{1,12}$/.test(food.usdaId))),
    // copiedFrom (a food saved from another, 2026-12-09) is information only and never costs a food: undefined, null or
    // a good one is kept; readNutrition drops any other value and keeps the food (review 2, S4).
    meals: meal => meal?.v === 1 && isId(meal.id) && checkMeal(meal) &&
      meal.items.every(item => maybeId(item.foodId) && totalsWithin(item) && amountWithin(item.amount, item.unit) && perWithin(item.per)),
    entries: entry => entry?.v === 1 && isId(entry.id) && checkEntry(entry) && [entry.foodId, entry.mealId, entry.mealRun].every(maybeId) &&
      totalsWithin(entry) && amountWithin(entry.amount, entry.unit) && perWithin(entry.per) && (entry.createdAt === undefined || isTime(entry.createdAt)),
    // The same check as on read (2c): what the setup and a hand edit can save, and "off" records.
    targets: checkTarget,
    // Measurements and (2d) body-fat readings, the same check as on read.
    measurements: checkMeasurement,
  };
  const keyOf = { foods: r => r.id, meals: r => r.id, entries: r => r.id, targets: r => r.from, measurements: r => r.id };
  // The settings a backup carries: your answers, the weight goal, and (2026-12-04) the water and step goals.
  // recheckNotNow is never in a backup. The body-fat goal (2026-12-05, D73) joins them; a file without it reads as before.
  const backupSettings = ['profile', 'goal', 'waterGoal', 'stepGoal', 'fatGoal'];

  const MAX_RESTORE_RECORD = 64 * 1024;
  const MAX_RESTORE_RECORDS = 200000;
  // Checks every record of a file's nutrition part. A bad record is left out and counted, never thrown (D31); a
  // record that appears twice is kept once. Gives { data, skipped: { per part }, total }.
  function readNutrition(raw) {
    const data = { foods: [], meals: [], entries: [], targets: [], measurements: [], settings: { profile: null, goal: null }, deleted: [] };
    const skipped = { foods: 0, meals: 0, entries: 0, targets: 0, measurements: 0, settings: 0, deleted: 0 };
    const part = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
    for (const store of Object.keys(checks)) {
      const list = part[store];
      if (list === undefined || list === null) continue;
      if (!Array.isArray(list)) { skipped[store]++; continue; }
      const kept = new Map();
      // A record larger than any the app makes, or more of them than years of logging, is left out and counted (security
      // pass, 2026-12-18): a record is copied whole, so a file could otherwise carry megabytes no screen shows.
      skipped[store] += Math.max(list.length - MAX_RESTORE_RECORDS, 0);
      for (const record of list.slice(0, MAX_RESTORE_RECORDS)) {
        if (!checks[store](record) || JSON.stringify(record).length > MAX_RESTORE_RECORD) { skipped[store]++; continue; }
        if (kept.has(keyOf[store](record))) continue;
        const copy = JSON.parse(JSON.stringify(record));
        // A water day's list this version can't use is dropped and the day kept: the total is the water (D103, S1).
        if (store === 'measurements' && copy.site === waterSite && copy.adds !== undefined && !waterAdds(copy).length) delete copy.adds;
        // A food's copiedFrom this version cannot read is dropped and the food kept (review 2, S4).
        if (store === 'foods' && copy.copiedFrom !== undefined && copy.copiedFrom !== null && !isCopiedFrom(copy.copiedFrom)) delete copy.copiedFrom;
        kept.set(keyOf[store](record), copy);
      }
      data[store] = [...kept.values()];
    }
    const settingsPart = part.settings && typeof part.settings === 'object' && !Array.isArray(part.settings) ? part.settings : {};
    for (const key of backupSettings) {
      const value = settingsPart[key];
      if (value === undefined || value === null) continue;
      // The water and step goals (2026-12-04): held to their own checks; an older copy of the app ignores them.
      if (key === 'waterGoal' || key === 'stepGoal') {
        if ((key === 'waterGoal' ? checkWaterGoal : checkStepGoal)(value) && plainValues(value)) data.settings[key] = { ...value };
        else skipped.settings++;
        continue;
      }
      // A body fat in your answers is held to the setup's range (review 2026-12-03), so a file cannot show "2 %".
      const fatOk = key !== 'profile' || value.bodyFat === undefined || value.bodyFat === null ||
        (typeof value.bodyFat === 'number' && value.bodyFat >= targetSettings.bodyFat[0] && value.bodyFat <= targetSettings.bodyFat[1]);
      // A goal is held to checkGoal (review 2026-12-03, optional 9): a bad one is skipped and counted, so it never stands
      // in for a good goal from a later file.
      const goalOk = (key !== 'goal' || checkGoal(value)) && (key !== 'fatGoal' || checkFatGoal(value));
      if (plainValues(value) && fatOk && goalOk) data.settings[key] = { ...value };
      else skipped.settings++;
    }
    if (Array.isArray(part.deleted)) {
      const latest = new Map();
      for (const stone of part.deleted) {
        if (!stone || !tombstoneStores.includes(stone.store) || !isId(stone.id) || !isTime(stone.at)) { skipped.deleted++; continue; }
        const key = `${stone.store}\n${stone.id}`;
        if (!latest.has(key) || latest.get(key).at < stone.at) latest.set(key, { store: stone.store, id: stone.id, at: stone.at });
      }
      data.deleted = [...latest.values()];
    } else if (part.deleted !== undefined && part.deleted !== null) skipped.deleted++;
    return { data, skipped, total: Object.values(skipped).reduce((sum, n) => sum + n, 0) };
  }

  // What restoring a file's nutrition part adds to this browser. Add-only: a record is added when its key is not here
  // and (for foods, meals and entries) neither side has a tombstone for it. Targets and measurements have natural
  // keys and no tombstones (D9), so a measurement deleted and entered again is never blocked. The file's tombstones
  // this browser lacks are added, except one for a record that is live here (changed in review 2026-12-03): the
  // live record wins, here and in the next backup. Settings are taken only when this browser has none. Restoring the same file twice
  // adds nothing the second time.
  // here: { foods, meals, entries, measurements: [ids], targets: [from days], deleted: [{ store, id, at }],
  //         settings: { profile, goal } (true when set here) }. file: readNutrition(...).data.
  function mergePlan(here, file) {
    const tomb = stone => `${stone.store}\n${stone.id}`;
    const gone = new Set([...(here.deleted ?? []), ...file.deleted].map(tomb));
    const plan = { foods: [], meals: [], entries: [], targets: [], measurements: [], deleted: [], settings: {}, blocked: { foods: 0, meals: 0, entries: 0 } };
    for (const store of ['foods', 'meals', 'entries']) {
      const have = new Set(here[store] ?? []);
      for (const record of file[store]) {
        if (have.has(record.id)) continue;
        if (gone.has(`${store}\n${record.id}`)) { plan.blocked[store]++; continue; }
        plan[store].push(record);
      }
    }
    for (const store of ['targets', 'measurements']) {
      const have = new Set(here[store] ?? []);
      plan[store] = file[store].filter(record => !have.has(keyOf[store](record)));
    }
    const stonesHere = new Set((here.deleted ?? []).map(tomb));
    // Photos too (review 2026-12-05, S3): a file's tombstone for a photo live here is not taken, as for the others.
    const live = new Set(['foods', 'meals', 'entries', 'photos'].flatMap(store => (here[store] ?? []).map(id => `${store}\n${id}`)));
    plan.deleted = file.deleted.filter(stone => !stonesHere.has(tomb(stone)) && !live.has(tomb(stone)));
    for (const key of backupSettings) if (!here.settings?.[key] && file.settings[key]) plan.settings[key] = file.settings[key];
    plan.counts = { foods: plan.foods.length, meals: plan.meals.length, entries: plan.entries.length, targets: plan.targets.length,
      measurements: plan.measurements.length, settings: Object.keys(plan.settings).length, deleted: plan.deleted.length };
    // water and steps (2026-12-04): days of each among the measurements added (counted in measurements too), so a message
    // can name them. Only when there are some, so the counts of a file without them read exactly as before.
    const water = plan.measurements.filter(m => m.site === waterSite).length;
    const steps = plan.measurements.filter(m => m.site === stepsSite).length;
    if (water) plan.counts.water = water;
    if (steps) plan.counts.steps = steps;
    plan.counts.blocked = plan.blocked.foods + plan.blocked.meals + plan.blocked.entries;
    plan.adds = Object.entries(plan.counts).some(([key, n]) => key !== 'deleted' && key !== 'blocked' && n > 0);
    return plan;
  }

  // ---------- Home's backup reminder (ruled in review 2026-12-03) ----------
  // Whether the food log has changed since the last backup made here; Home joins it with the workouts' own reminder
  // (workoutStorage.backupReminder). Pure. part: the food part as nutritionStorage.exportNutrition gives it.
  // Gives null, { reason: 'never' } (no backup on record, and a food, meal, entry, measurement or body-fat reading
  // saved), or { reason: 'old', days } (the last backup is more than 14 days old, and one of those was saved, or a record
  // deleted, after it). Measurements and body fat count from 2d; they have no tombstones, so deleting one does not.
  // foodExport (2026-12-05, D108): the time of the last backup that held the food part (workoutStorage.lastFoodExport).
  // It defaults to lastExport, as before. When the last backup left the food part out (it was still being read, or could
  // not be read), the food log counts as backed up only up to foodExport: anything saved or deleted after it, or anything
  // at all when no backup with the food part is on record (null), gives { reason: 'no-food' } at once, with no 14 days.
  // A deleted photo's tombstone does not count (D109): photos are never in the backup file.
  function foodBackupDue({ lastExport = null, foodExport = lastExport, part = null, now = new Date() } = {}) {
    if (!part) return null;
    const records = [...(part.foods ?? []), ...(part.meals ?? []), ...(part.entries ?? []), ...(part.measurements ?? [])];
    const stones = (part.deleted ?? []).filter(stone => stone?.store !== 'photos');
    const exported = typeof lastExport === 'string' ? Date.parse(lastExport) : NaN;
    if (!Number.isFinite(exported)) return records.length ? { reason: 'never' } : null;
    const times = [...records.map(record => record.updatedAt ?? record.createdAt), ...stones.map(stone => stone.at)];
    const changedAfter = time => times.some(at => Date.parse(at) > time);
    const foodAt = typeof foodExport === 'string' ? Date.parse(foodExport) : NaN;
    if (!(foodAt >= exported)) {
      const due = Number.isFinite(foodAt) ? changedAfter(foodAt) : records.length > 0 || stones.length > 0;
      return due ? { reason: 'no-food' } : null;
    }
    const age = now.getTime() - exported;
    if (age <= settings.backupRemindDays * 864e5) return null;
    return changedAfter(exported) ? { reason: 'old', days: Math.floor(age / 864e5) } : null;
  }

  // ---------- progress photos (2d, second commit; D18, D11, D104 to D116) ----------
  // A photo is two records in two stores (D9): `photos` { id, v: 1, day, pose, thumb: ArrayBuffer, thumbType, width,
  // height, bytes, exported, createdAt } (the grid reads only these) and `photoImages` { id, image: ArrayBuffer, type }.
  // Every number the photos use is here.
  const photoSettings = {
    longEdge: 1280,                        // the stored image's long edge, px (D18)
    thumbEdge: 320,                        // the thumbnail's long edge, px
    quality: 0.82,                         // JPEG quality of both
    maxImageBytes: 5 * 1024 * 1024,        // a stored image above this fails its check (a 1280 px JPEG is about 0.3 MB)
    maxThumbBytes: 512 * 1024,
    warnBytes: 200 * 1024 * 1024,          // above this, the card suggests exporting and deleting old ones (D18)
    nearDays: 7,                           // a compared photo's trend weight comes from a weigh-in at most this many days before
    metaBytes: 5 * 1024 * 1024,            // photos.json in a ZIP file is refused above this
    exportVersion: 1,                      // photos.json's version
  };
  const poses = ['front', 'side', 'back'];
  const poseNames = { front: 'Front', side: 'Side', back: 'Back' };
  // Photo ids go into file names, so they are plainer than other ids: letters, digits, - and _ only.
  const photoIdPattern = /^[A-Za-z0-9_-]{1,64}$/;
  const isPhotoId = id => typeof id === 'string' && photoIdPattern.test(id);
  const isBuffer = value => Object.prototype.toString.call(value) === '[object ArrayBuffer]';
  const isWhole = (n, low, high) => Number.isInteger(n) && n >= low && n <= high;

  // The size to draw a picture at so its long edge is at most `longest`, never made larger. Gives { width, height } or null.
  function fitSize(width, height, longest) {
    if (!(width > 0 && height > 0 && longest > 0) || ![width, height, longest].every(Number.isFinite)) return null;
    const scale = Math.min(1, longest / Math.max(width, height));
    return { width: Math.max(1, Math.round(width * scale)), height: Math.max(1, Math.round(height * scale)) };
  }
  // A JPEG starts with FF D8 FF.
  const isJpeg = bytes => Boolean(bytes && bytes.length >= 3 && bytes[0] === 0xff && bytes[1] === 0xd8 && bytes[2] === 0xff);

  function checkPhoto(photo) {
    const s = photoSettings;
    return Boolean(photo && typeof photo === 'object' && !Array.isArray(photo) && photo.v === 1 && isPhotoId(photo.id) && isDay(photo.day) &&
      poses.includes(photo.pose) && isBuffer(photo.thumb) && photo.thumb.byteLength > 0 && photo.thumb.byteLength <= s.maxThumbBytes &&
      photo.thumbType === 'image/jpeg' && isWhole(photo.width, 1, s.longEdge) && isWhole(photo.height, 1, s.longEdge) &&
      isWhole(photo.bytes, 1, s.maxImageBytes) && typeof photo.exported === 'boolean' && isTime(photo.createdAt));
  }
  // photo: when given, the image must be that photo's (same id, and its size what the photo says).
  function checkPhotoImage(record, photo = null) {
    if (!record || typeof record !== 'object' || !isPhotoId(record.id) || record.type !== 'image/jpeg' || !isBuffer(record.image)) return false;
    if (!(record.image.byteLength > 0 && record.image.byteLength <= photoSettings.maxImageBytes)) return false;
    return !photo || (photo.id === record.id && photo.bytes === record.image.byteLength);
  }

  // Newest day first; on one day, the latest added first.
  const photoOrder = (a, b) => (a.day !== b.day ? (a.day < b.day ? 1 : -1) : a.createdAt < b.createdAt ? 1 : a.createdAt > b.createdAt ? -1 : 0);
  // Each photo's name, for its alt text and buttons: "Front photo, Dec 5", and ", 2 of 2" when that pose has more than
  // one photo that day (D105), counted in the order they were added. Gives { id: name }.
  function photoNames(photos, today = null) {
    const groups = new Map();
    for (const photo of photos) {
      const key = `${photo.day}|${photo.pose}`;
      if (!groups.has(key)) groups.set(key, []);
      groups.get(key).push(photo);
    }
    const names = {};
    for (const group of groups.values()) {
      group.sort((a, b) => (a.createdAt < b.createdAt ? -1 : a.createdAt > b.createdAt ? 1 : 0));
      group.forEach((photo, i) => {
        names[photo.id] = `${poseNames[photo.pose]} photo, ${shortDay(photo.day, today)}${group.length > 1 ? `, ${i + 1} of ${group.length}` : ''}`;
      });
    }
    return names;
  }

  const unexportedCount = photos => photos.filter(photo => photo.exported !== true).length;
  const unexportedText = n => (n === 1 ? '1 photo not exported yet.' : `${fmtInt(n)} photos not exported yet.`);
  // Bytes on this phone: each image and its thumbnail.
  const photoBytes = photos => photos.reduce((sum, photo) => sum + (photo.bytes || 0) + (photo.thumb?.byteLength || 0), 0);
  // "less than 0.1 MB", "3.2 MB", "38 MB" (MB of 1,048,576 bytes, as the backup's size line).
  function mbText(bytes) {
    const mb = bytes / 1048576;
    if (mb < 0.1) return 'less than 0.1 MB';
    return mb < 10 ? `${round1(mb).toLocaleString('en-US', { maximumFractionDigits: 1 })} MB` : `${fmtInt(Math.round(mb))} MB`;
  }
  const photoStorageText = bytes => `Photos: ${mbText(bytes)} on this phone.`;
  const photoWarn = bytes => bytes > photoSettings.warnBytes;
  const photoWarnText = 'That is a lot for a browser to keep. Export your photos and keep the file, then delete old ones you no longer need here. Import can bring them back.';

  // The ZIP export (D11): one JPEG per photo and photos.json.
  const photoFileName = photo => `${photo.day}-${photo.pose}-${photo.id}.jpg`;
  const photoZipName = (now = new Date()) => `workout-optimizer-photos-${dayKey(now)}.zip`;
  // photos.json: what each file is. A small header names it, so a ZIP from elsewhere is told apart (D110).
  const photoMeta = (photos, exportedAt) => ({ app: 'workout-optimizer', kind: 'progress-photos', version: photoSettings.exportVersion, exportedAt,
    photos: photos.map(photo => ({ id: photo.id, day: photo.day, pose: photo.pose, width: photo.width, height: photo.height, createdAt: photo.createdAt, file: photoFileName(photo) })) });
  // photos.json as written in the file.
  const photoMetaText = (photos, exportedAt) => JSON.stringify(photoMeta(photos, exportedAt), null, 1);
  // How large the ZIP file will be: the images, a header and a directory entry for each, photos.json and the end record.
  function exportBytes(photos, exportedAt = '2026-01-01T00:00:00.000Z') {
    const meta = new TextEncoder().encode(photoMetaText(photos, exportedAt)).length;
    const names = photos.reduce((sum, photo) => sum + 76 + 2 * photoFileName(photo).length + (photo.bytes || 0), 0);
    return names + meta + 76 + 2 * 'photos.json'.length + 22;
  }
  // "About 40 MB", or "Less than 0.1 MB".
  const exportSizeText = bytes => (bytes / 1048576 < 0.1 ? 'Less than 0.1 MB' : `About ${mbText(bytes)}`);

  // One photo's line in photos.json, checked.
  const checkPhotoMeta = item => Boolean(item && typeof item === 'object' && !Array.isArray(item) && isPhotoId(item.id) && isDay(item.day) &&
    poses.includes(item.pose) && isWhole(item.width, 1, photoSettings.longEdge) && isWhole(item.height, 1, photoSettings.longEdge) &&
    item.file === photoFileName(item) && (item.createdAt === undefined || isTime(item.createdAt)));
  // Reads photos.json (text). Gives { ok: true, items, bad } (a bad line is left out and counted; an id seen twice is kept
  // once), or { ok: false } when it is not this app's photo list.
  function readPhotoMeta(text) {
    let raw;
    try { raw = typeof text === 'string' ? JSON.parse(text) : text; } catch { return { ok: false }; }
    if (!raw || typeof raw !== 'object' || Array.isArray(raw) || raw.app !== 'workout-optimizer' || raw.kind !== 'progress-photos' ||
      !Number.isInteger(raw.version) || raw.version < 1 || !Array.isArray(raw.photos)) return { ok: false };
    const items = new Map();
    let bad = 0;
    for (const item of raw.photos) {
      if (!checkPhotoMeta(item)) { bad++; continue; }
      if (!items.has(item.id)) items.set(item.id, { id: item.id, day: item.day, pose: item.pose, width: item.width, height: item.height, file: item.file, createdAt: item.createdAt ?? null });
    }
    return { ok: true, items: [...items.values()], bad };
  }
  // What an import adds (D11, D112): the photos this phone does not have, by id, and not one you deleted here (its
  // tombstone). ids: the photo ids here; deleted: the ids of photo tombstones here. Gives { add, here, deleted }.
  // missing: ids of photos here whose full image is missing; the file's copy mends them (review 2026-12-05). Gives { add,
  // mend, here, deleted, gone } (gone: the items you deleted, for Bring back, D112).
  function photoImportPlan({ ids = [], deleted = [], missing = [], items = [] } = {}) {
    const have = new Set(ids);
    const gone = new Set(deleted);
    const broken = new Set(missing);
    const plan = { add: [], mend: [], here: 0, deleted: 0, gone: [] };
    for (const item of items) {
      if (broken.has(item.id)) plan.mend.push(item);
      else if (have.has(item.id)) plan.here++;
      else if (gone.has(item.id)) { plan.deleted++; plan.gone.push(item); }
      else plan.add.push(item);
    }
    return plan;
  }
  // "Added 12 photos. 3 were already here. 1 you deleted was not brought back. 1 could not be read."
  // mended: photos here whose missing full image the file put back. revived: photos you deleted, brought back on request.
  function photoImportText({ added = 0, here = 0, deleted = 0, bad = 0, mended = 0, revived = 0 } = {}) {
    const was = n => (n === 1 ? 'was' : 'were');
    const photos = n => (n === 1 ? '1 photo' : `${fmtInt(n)} photos`);
    const parts = [revived ? `Brought back ${photos(revived)} you deleted.` : added ? `Added ${photos(added)}.` : mended ? null : 'No photos were added.'];
    if (revived && added) parts.push(`Added ${photos(added)}.`);
    if (mended) parts.push(`Put back the full picture of ${photos(mended)}.`);
    if (here) parts.push(`${fmtInt(here)} ${was(here)} already here.`);
    if (deleted) parts.push(`${fmtInt(deleted)} you deleted ${was(deleted)} not brought back.`);
    if (bad) parts.push(`${fmtInt(bad)} could not be read.`);
    return parts.filter(Boolean).join(' ');
  }

  // Compare (D18): the poses with at least two photos, and a pose's photos oldest first (the default pair is the first
  // and the latest).
  const comparePoses = photos => poses.filter(pose => photos.filter(photo => photo.pose === pose).length >= 2);
  const poseOrder = (photos, pose) => photos.filter(photo => photo.pose === pose).sort((a, b) => -photoOrder(a, b));
  // The weight trend under a compared photo (D113): the trend at the last weigh-in on or before its day, when that is at
  // most 7 days before. series: weightTrend(...). Gives kg or null.
  function photoTrendKg(series, day) {
    let found = null;
    for (const point of series) if (point.day <= day) found = point; else break;
    return found && daysBetween(found.day, day) <= photoSettings.nearDays ? found.trend : null;
  }
  const photoTrendText = (kg, unit) => (kg === null ? 'No weigh-in in the week before' : `Trend ${weightText(kg, unit)}`);

  const api = {
    settings, slots, slotNames, bases,
    parseNumber, round0, round1, kcalFromMacros, numbersDisagree,
    dayKey, addDays, isDay, dayTitle, dayDate, lastDay, dayAfterReturn,
    slotAt, slotFromTime,
    perOf, factor, totalsFor, sumTotals, bySlot, makeEntry, makeQuickEntry, reamount, amountText,
    fmtInt, fmtGrams, fmtCount,
    foodOrder, searchFoods, startAmount, usedFood, stepServings,
    readFood, readQuick, readAmount, progress, daySummary,
    tombstonesToDrop, checkFood, checkEntry, checkMeal, upgrade,
    mealItemFromEntry, mealItemFromFood, readMealName, makeMeal, usedMeal, mealEntries, mealTotals, mealLine, itemsText, copyEntries, slotGroups,
    readNutrition, mergePlan, readMeal, foodBackupDue,
    // 2e: fibre, net carbs, and the file's food check, which every food passes before it is saved (D126).
    foodKcal, netCarbsOf, entryNetCarbs, netCarbsTotal, fibreOffText, checkFoodRecord: food => Boolean(checks.foods(food)),
    targetSettings, activities, sexes, goals, ageFrom, kgFrom, weightIn, leanKgOf, isMinor, floorFor, lowBodyFat, underEighteenText, lowCarbsText, bodyFatLine, howText, realPace, fitMacros, calculateTargets, editTargets,
    readTargetNumbers, belowFloor, readSetup, weekly, paceText, targetReasons, loweredText, targetRecord, offTarget, checkTarget,
    targetInForce, weightMoved, recheck, paceSentence, kcalSentence, resultLines, aboutLines,
    dietStyles, styleById, styleName, styleAbout, limitStyles, styleBase, fatRest, carbsRest, carbLimit, checkSplit, readSplit, splitOf, splitMacros, styleOf,
    styleCaution, styleLines, editStyled, fatRestText, overLimitText, styleRecord, styledCalc, restyle, sameText, mediterraneanText, netCarbsText, round10,
    progressSettings, sites, bodyFatSite, bodyFatMethods, daysBetween, smooth, weightPoints, weightTrend, trendOn, weeklyChange, rateReady, projectGoal,
    currentRun, rateMissing, rateWait, goalDirection, goalGuardNumber, bodyFatJump, bodyFatNow,
    massPoints, massAxes, checkFatGoal, fatGoalOf, makeFatGoal, fatGoalGuard, fatGoalReport,
    shortDay, longDay, weightText, rateLine, sinceLine, projectionLine, checkGoal, goalKgOf, makeGoal, readWeight, readBodyFat, readMeasure, measureUnit,
    measureIn, makeMeasurement, checkMeasurement, weightReport, bodyFatReadings, latestBodyFat, weightNear, leanAndFat, bodyFatReport, goalGuard,
    measureReport, rangeStart,
    extraSettings, waterSite, stepsSite, stepSources, waterUnit, mlFrom, waterIn, waterNumber, waterText, waterSpoken, waterQuick, makeWater, addWater, makeSteps,
    waterAdds, checkWater, lastWaterAdd, undoLastWater, takeWaterAdd, onCut, stepGoalDefault, stepGoalNote,
    readWater, readSteps, checkWaterGoal, checkStepGoal, waterGoalOf, stepGoalOf, readWaterGoal, readStepGoal, goalProgress, waterSummary, stepsSummary,
    mergeSteps, stripRange, ringText, foodDots, lastWeighIn, backupSettings,
    photoSettings, poses, poseNames, isPhotoId, fitSize, isJpeg, checkPhoto, checkPhotoImage, photoOrder, photoNames, unexportedCount, unexportedText,
    photoBytes, mbText, photoStorageText, photoWarn, photoWarnText, photoFileName, photoZipName, photoMeta, photoMetaText, exportBytes, exportSizeText, checkPhotoMeta,
    readPhotoMeta, photoImportPlan, photoImportText, comparePoses, poseOrder, photoTrendKg, photoTrendText,
    // Units (D175 to D180).
    measures, unitSettings, volumeOf, densityOf, unitChoices, foodUnits, readUnitAmount, storedAmount, keptAmount, shownOf, unitText, entryStart, entryUnits, startUnit, copyPer,
    // Editing a food as you log it, Save as my food, meal totals and small wins (2026-12-09).
    unitGap, readOwnCopy, ownCopy, editedFood, isCopiedFrom, slotTotals, winCrossed,
  };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.nutritionData = api;
})(typeof window === 'object' ? window : globalThis);
