// Nutrition: the arithmetic and the checks behind the Food tab.
// Spec: the Nutrition notes in the vault one level up (Vision Board/2 Roadmap/Nutrition), decisions D1 to D33.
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
    // "These numbers don't add up": kcal and 4P + 4C + 9F differ by more than both of these.
    mismatchShare: 0.2,
    mismatchKcal: 30,
  };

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

  // True when the typed calories and 4P + 4C + 9F differ by more than 20 percent of the typed
  // calories and by more than 30 kcal. Only a quiet note: fibre and alcohol make real labels differ.
  function numbersDisagree(kcal, protein, carbs, fat) {
    const worked = kcalFromMacros(protein, carbs, fat);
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
  function perOf(food, servingIndex = 0) {
    const serving = food.servings?.[servingIndex];
    return {
      base: food.base,
      nutrients: { kcal: food.nutrients.kcal, protein: food.nutrients.protein, carbs: food.nutrients.carbs, fat: food.nutrients.fat },
      servingSize: food.base === 'serving' ? null : (serving?.size ?? null),
    };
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
    return {
      kcal: round0(per.nutrients.kcal * times),
      protein: round1(per.nutrients.protein * times),
      carbs: round1(per.nutrients.carbs * times),
      fat: round1(per.nutrients.fat * times),
    };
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
  function makeEntry({ food, amount, unit, servingIndex = 0, day, slot, id, now }) {
    const per = perOf(food, servingIndex);
    const totals = totalsFor(per, amount, unit);
    if (!totals) return null;
    // The serving's name is kept whatever the unit, so an entry logged in grams can still be edited
    // as "1 pot" later (it goes with per.servingSize).
    const serving = food.servings?.[servingIndex];
    return {
      id, v: 1, day, slot, kind: 'food', foodId: food.id, mealId: null, mealRun: null,
      name: food.name, amount, unit, servingLabel: serving ? serving.label : null,
      per, ...totals, createdAt: now, updatedAt: now,
    };
  }

  function makeQuickEntry({ values, day, slot, id, now }) {
    return {
      id, v: 1, day, slot, kind: 'quick', foodId: null, mealId: null, mealRun: null,
      name: values.name, amount: null, unit: null, servingLabel: null, per: null,
      kcal: values.kcal, protein: values.protein, carbs: values.carbs, fat: values.fat, createdAt: now, updatedAt: now,
    };
  }

  // A new amount is worked out from the entry's own copy of the food's numbers, never from the food,
  // so editing or deleting the food later never changes a past day.
  function reamount(entry, amount, unit, now) {
    const totals = totalsFor(entry.per, amount, unit);
    if (!totals) return null;
    return { ...entry, amount, unit, ...totals, updatedAt: now };
  }

  const fmtInt = n => round0(n).toLocaleString('en-US');
  const fmtGrams = n => round1(n).toLocaleString('en-US', { maximumFractionDigits: 1 });
  const fmtCount = n => round1(n).toLocaleString('en-US', { maximumFractionDigits: 2 });

  // "180 g", "250 ml", "1.5 × 1 bar (68 g)", "2 × 1 slice".
  function amountText(entry) {
    if (entry.kind === 'quick' || entry.unit === null) return 'Quick add';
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

  // A food after it is logged: its last amount, when, and how often.
  const usedFood = (food, { amount, unit, servingIndex = 0 }, now) => ({
    ...food, lastAmount: { amount, unit, servingIndex: unit === 'serving' ? servingIndex : 0 }, lastUsedAt: now, useCount: (food.useCount || 0) + 1,
  });

  // − and + move along the half-serving grid, from 0.5 to 100.
  function stepServings(count, direction) {
    const step = settings.servingStep;
    const grid = direction > 0 ? Math.floor(clean(count / step)) * step + step : Math.ceil(clean(count / step)) * step - step;
    return Math.min(settings.mostServings, Math.max(step, round1(grid)));
  }

  // ---------- reading what was typed ----------
  const tidy = text => String(text ?? '').replace(/\s+/g, ' ').trim();

  // One typed number: blank is null; a bad or too large number is an error message.
  function readNumber(text, most, whole) {
    // "1,200" in a whole-number field is a thousands comma, not 1.2: refused rather than read as 1.
    if (whole && /^\s*\d{1,3},\d{3}\s*$/.test(String(text ?? ''))) return { error: 'Type it without a comma, like 1200.' };
    const value = parseNumber(text);
    if (value === null) return { value: null };
    if (Number.isNaN(value)) return { error: 'Use a number, like 12.5.' };
    if (value > most) return { error: `That is more than ${fmtInt(most)}.` };
    return { value: whole ? round0(value) : round1(value) };
  }

  // The new food form. raw: { name, brand, base, kcal, protein, carbs, fat, servings: [{ label, size }] }, all as typed.
  // Gives { ok, errors: { field: message }, food: { name, brand, base, nutrients, servings }, workedKcal, disagree }.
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
    const nutrients = { kcal: typed.kcal, protein: typed.protein ?? 0, carbs: typed.carbs ?? 0, fat: typed.fat ?? 0 };
    const workedKcal = typed.kcal === null;
    if (workedKcal) nutrients.kcal = kcalFromMacros(nutrients.protein, nutrients.carbs, nutrients.fat);
    if (workedKcal && nutrients.kcal > limit.kcal && !errors.kcal) errors.kcal = `That is more than ${fmtInt(limit.kcal)} kcal.`;
    const disagree = !workedKcal && typed.kcal !== null && numbersDisagree(nutrients.kcal, nutrients.protein, nutrients.carbs, nutrients.fat);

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

  // ---------- targets on screen (2c fills them; the bars are ready) ----------
  // How much of a target is eaten. Going over is shown full and in a neutral colour (D25).
  function progress(eaten, goal, whole) {
    if (!(goal > 0)) return null;
    const rest = whole ? round0(goal - eaten) : round1(goal - eaten);
    return { fill: Math.min(100, round1(eaten / goal * 100)), left: Math.max(0, rest), over: Math.max(0, -rest), isOver: rest < 0 };
  }

  // Everything a summary of a day shows, as numbers and words, so the Food tab and Home say the same thing.
  // target: { kcal, protein, carbs, fat } or null. A target number that is missing or not above 0 is no
  // target for that line, so it shows plain grams with no bar and no "left".
  // Gives { totals, empty, hasTarget, kcal: { eaten, text, of, rest, progress, label }, macros: [{ key, name, eaten,
  // text, unit, rest, progress, label }] }. rest is "1,264 left", "120 over", or null with no target.
  const macroNames = { protein: 'Protein', carbs: 'Carbs', fat: 'Fat' };
  function daySummary(entries, target = null) {
    const totals = sumTotals(entries);
    const goal = key => (target && isAmount(target[key]) && target[key] > 0 ? target[key] : null);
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
    const macroLines = macros.map(key => {
      const eaten = totals[key];
      const aim = goal(key);
      const line = progress(eaten, aim, false);
      const rest = line ? (line.isOver ? `${fmtGrams(line.over)} g over` : `${fmtGrams(line.left)} g left`) : null;
      return {
        key, name: macroNames[key], eaten, text: fmtGrams(eaten),
        unit: line ? `/ ${fmtGrams(aim)} g` : 'g',
        rest, progress: line,
        // "Protein 89 of 170 grams, 81 left", as the Day Log note words it.
        label: line ? `${macroNames[key]} ${fmtGrams(eaten)} of ${fmtGrams(aim)} grams, ${line.isOver ? fmtGrams(line.over) + ' over' : fmtGrams(line.left) + ' left'}`
          : `${macroNames[key]} ${fmtGrams(eaten)} grams`,
      };
    });
    return { totals, empty: entries.length === 0, hasTarget: Boolean(kcalProgress), kcal, macros: macroLines };
  }

  // ---------- records ----------
  // Tombstones beyond the newest 5,000 are pruned on write (D9).
  const tombstonesToDrop = count => Math.max(0, count - settings.tombstones);

  const isText = (text, most = settings.nameLength) => typeof text === 'string' && text.length > 0 && text.length <= most;
  const isNutrients = n => n && typeof n === 'object' && ['kcal', ...macros].every(key => isAmount(n[key]));

  // Checks the shape of a stored or restored record before it is drawn (D31: bad ones are skipped).
  function checkFood(food) {
    if (!food || typeof food !== 'object' || !isText(food.id, 200) || !isText(food.name)) return false;
    if (!bases.includes(food.base) || !isNutrients(food.nutrients) || !Array.isArray(food.servings)) return false;
    return food.servings.every(serving => serving && isText(serving.label) && (serving.size === null || (isAmount(serving.size) && serving.size > 0)));
  }
  function checkEntry(entry) {
    if (!entry || typeof entry !== 'object' || !isText(entry.id, 200) || !isDay(entry.day) || !slots.includes(entry.slot)) return false;
    if (!isText(entry.name) || !['food', 'quick'].includes(entry.kind) || !['kcal', ...macros].every(key => isAmount(entry[key]))) return false;
    if (entry.kind === 'quick') return true;
    return Boolean(isAmount(entry.amount) && entry.amount > 0 && entry.per && bases.includes(entry.per.base) && isNutrients(entry.per.nutrients) &&
      factor(entry.per, entry.amount, entry.unit) !== null);
  }
  // A record written by an older version of this code is brought up to date in memory (the v field).
  // Every record is still v1.
  const upgrade = record => record;

  const api = {
    settings, slots, slotNames, bases,
    parseNumber, round0, round1, kcalFromMacros, numbersDisagree,
    dayKey, addDays, isDay, dayTitle, dayDate, lastDay, dayAfterReturn,
    slotAt, slotFromTime,
    perOf, factor, totalsFor, sumTotals, bySlot, makeEntry, makeQuickEntry, reamount, amountText,
    fmtInt, fmtGrams, fmtCount,
    foodOrder, searchFoods, startAmount, usedFood, stepServings,
    readFood, readQuick, readAmount, progress, daySummary,
    tombstonesToDrop, checkFood, checkEntry, upgrade,
  };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.nutritionData = api;
})(typeof window === 'object' ? window : globalThis);
