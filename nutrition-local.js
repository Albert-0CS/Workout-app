// The local food search (D181 to D186): your own foods and USDA FoodData Central's generic foods, searched on this phone,
// offline, with nothing sent anywhere. The list is a data file (data/usda-foods-<version>.json, built by
// tools/build-usda-foods.cjs from USDA's bulk download, public domain), loaded when the add sheet first opens and kept
// in its own offline cache (service-worker.js, foodDataCache).
// Pure, apart from load(), which is given a fetch. Tests: node tools/test-food-units.cjs
(function (root) {
  'use strict';

  const D = root.nutritionData ?? (typeof module === 'object' && typeof require === 'function' ? require('./nutrition-data.js') : null);

  const settings = {
    // The file, its version and build, and its hash: tools/build-usda-foods.cjs writes all three here and in
    // service-worker.js; verify-project checks the file still has this hash (a changed list needs a new name).
    dataFile: 'data/usda-foods-2026-10-29-2.json',
    dataHash: 'ae2158a9c4db9d71',
    shownMine: 30,          // rows of your own foods found for some words
    shownGeneric: 30,       // rows of USDA generic foods found
    firstRows: 6,           // rows of each shown before "Show more" (review 1, M1), so brands are in reach
    minPrefix: 2,           // letters a word needs to match the start of a longer word
    minInside: 4,           // letters a word needs to match inside a word ("milk" in "buttermilk")
    commonWeight: 3,        // points for each step of a USDA food's common step (0, 1 or 3), only for whole-word matches
  };
  const credit = 'Generic foods from USDA FoodData Central, in the public domain.';
  const sourceLine = 'From USDA FoodData Central, measured per 100 g. Check them against your label if you have one.';

  // ---------- words ----------
  const plain = text => String(text ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  // One word's stem, so "eggs" finds "Egg" and "berries" finds "berry": -ies to -y, -oes to -o, -ches, -shes, -sses
  // and -xes lose -es, any other -s goes (not -ss or -us).
  function stem(word) {
    if (word.length > 4 && word.endsWith('ies')) return `${word.slice(0, -3)}y`;
    if (word.length > 4 && /(oes|ches|shes|sses|xes)$/.test(word)) return word.slice(0, -2);
    if (word.length > 3 && word.endsWith('s') && !/(ss|us|is)$/.test(word)) return word.slice(0, -1);
    return word;
  }
  const wordsOf = text => plain(text).split(/[^a-z0-9%]+/).filter(Boolean);

  // Other names and common misspellings, read as the word the list uses (review 1, S4). A typed word is looked up whole.
  const otherNames = {
    chiken: 'chicken', chickin: 'chicken', chikin: 'chicken', yoghurt: 'yogurt', yoghurts: 'yogurt', yogourt: 'yogurt', yougurt: 'yogurt',
    coke: 'cola', pepsi: 'cola', oatmeal: 'oats', porridge: 'oats', brocoli: 'broccoli', brocolli: 'broccoli', bannana: 'banana', banan: 'banana',
    avacado: 'avocado', tomatoe: 'tomato', potatoe: 'potato', spinnach: 'spinach', salmom: 'salmon', tunna: 'tuna', cheeze: 'cheese',
    mayo: 'mayonnaise', aubergine: 'eggplant', courgette: 'zucchini', prawn: 'shrimp', prawns: 'shrimp', garbanzo: 'chickpeas', mince: 'ground',
  };
  const queryOf = text => wordsOf(text).map(word => otherNames[word] ?? word);

  // How well some typed words match a name (and brand): null when a word matches nothing; else { score, whole } where a
  // whole word beats the start of a word, which beats the inside of one, the first word of the name counts most (USDA
  // names lead with the food: "Egg, whole, raw"), and whole is true when every typed word is a whole word of the name.
  // The length penalty (a shorter name above a longer one with the same words) is the caller's.
  function matchInfo(nameWords, queryWords) {
    if (!queryWords.length) return { score: 0, whole: false };
    const stems = nameWords.map(stem);
    let score = 0;
    let whole = true;
    for (const word of queryWords) {
      const want = stem(word);
      let best = null;
      stems.forEach((have, index) => {
        const first = index === 0;
        let points = null;
        if (have === want || nameWords[index] === word) points = first ? 7 : 3;
        else if (want.length >= settings.minPrefix && (have.startsWith(want) || nameWords[index].startsWith(word))) points = first ? 4 : 2;
        else if (want.length >= settings.minInside && nameWords[index].includes(want)) points = 1;
        if (points !== null && (best === null || points > best)) best = points;
      });
      if (best === null) return null;
      if (best !== 7 && best !== 3) whole = false;
      score += best;
    }
    return { score, whole };
  }
  const lengthPenalty = (nameWords, queryWords) => 0.15 * Math.max(0, nameWords.length - queryWords.length);
  // The score alone, with the length penalty (your own foods, and the tests).
  function matchScore(nameWords, queryWords) {
    const info = matchInfo(nameWords, queryWords);
    return info === null ? null : info.score - lengthPenalty(nameWords, queryWords);
  }

  // ---------- the USDA list ----------
  // One record of the file, [fdcId, name, kcal, protein, carbs, fat, fibre, common, portions], as the app reads it.
  function readRecord(row) {
    if (!Array.isArray(row) || row.length < 9) return null;
    const [id, name, kcal, protein, carbs, fat, fibre, common, portions] = row;
    const amount = n => typeof n === 'number' && Number.isFinite(n) && n >= 0;
    if (!Number.isInteger(id) || id <= 0 || typeof name !== 'string' || !name || name.length > D.settings.nameLength) return null;
    if (![kcal, protein, carbs, fat].every(amount) || kcal > D.settings.per100.kcal || [protein, carbs, fat].some(n => n > D.settings.per100.grams)) return null;
    const servings = (Array.isArray(portions) ? portions : [])
      .filter(p => Array.isArray(p) && typeof p[0] === 'string' && p[0] && p[0].length <= D.settings.nameLength && amount(p[1]) && p[1] > 0 && p[1] <= D.settings.servingSize)
      .map(([label, size]) => ({ label, size }));
    return { id: String(id), name, kcal, protein, carbs, fat, fibre: amount(fibre) && fibre <= carbs ? fibre : null,
      common: Number.isInteger(common) ? common : 0, servings, words: wordsOf(name) };
  }
  // The whole file: { about, foods } with every record read once (a bad one is left out and counted).
  function readData(json) {
    const list = json && Array.isArray(json.foods) ? json.foods : null;
    if (!list) return null;
    const foods = [];
    let skipped = 0;
    for (const row of list) {
      const record = readRecord(row);
      if (record) foods.push(record); else skipped++;
    }
    return { about: json.about ?? null, foods, skipped };
  }

  // A USDA food as My foods would keep it (D181): per 100 g; carbohydrate "by difference" includes fibre, as on every US
  // label, so fibreInCarbs is true (D127); its household portions as servings, the default first.
  function foodOf(record) {
    const nutrients = { kcal: record.kcal, protein: record.protein, carbs: record.carbs, fat: record.fat,
      ...(record.fibre !== null ? { fibre: record.fibre, fibreInCarbs: true } : {}) };
    return { name: record.name, brand: null, base: 'g', nutrients, servings: record.servings.map(s => ({ ...s })), source: 'usda', usdaId: record.id };
  }
  // The record to write: passes nutritionData.checkFoodRecord, as every food does (D126).
  const savedFood = (record, { id, now }) => ({
    id, v: 1, ...foodOf(record), lastAmount: null, barcode: null, createdAt: now, updatedAt: now, lastUsedAt: null, useCount: 0,
  });

  // ---------- one search over your foods and the USDA list (D183) ----------
  // Gives { mine: [food], generic: [record] }: every word must match (other names and misspellings read first); your
  // foods first, ordered by how well they match, then recent and frequent (nutritionData.foodOrder); USDA foods by how
  // well they match, plus a bonus for common foods only when every typed word is a whole word of the name (so
  // "chocolate" never wins "cola", nor "watermelon" "water"; review 1, S4), then the earlier common food, then the shorter
  // name. Foods on the common list keep no length penalty, so their own order decides between them (white rice before
  // brown). A USDA food already in My foods (by usdaId) is not listed twice.
  const commonStep = common => (common >= 2 ? 3 : common);
  function search({ query, foods = [], usda = null, nowMs = Date.now() }) {
    const queryWords = queryOf(query);
    if (!queryWords.length) return { mine: [], generic: [] };
    const ordered = D.foodOrder(foods, nowMs);
    const mine = ordered.map((food, place) => ({ food, place, score: matchScore(wordsOf(`${food.name} ${food.brand ?? ''}`), queryWords) }))
      .filter(item => item.score !== null)
      .sort((a, b) => Math.round(b.score) - Math.round(a.score) || a.place - b.place)
      .slice(0, settings.shownMine).map(item => item.food);
    const have = new Set(foods.map(food => food.usdaId).filter(Boolean));
    const generic = [];
    for (const record of usda?.foods ?? []) {
      if (have.has(record.id)) continue;
      const info = matchInfo(record.words, queryWords);
      if (info === null) continue;
      const step = commonStep(record.common);
      const score = info.score + (info.whole ? settings.commonWeight * step : 0) - (step === 3 ? 0 : lengthPenalty(record.words, queryWords));
      generic.push({ record, score });
    }
    generic.sort((a, b) => b.score - a.score || b.record.common - a.record.common || a.record.name.length - b.record.name.length || a.record.name.localeCompare(b.record.name));
    return { mine, generic: generic.slice(0, settings.shownGeneric).map(item => item.record) };
  }

  // ---------- each row's numbers (D184) ----------
  // A row shows the calories, protein, carbs and fat of the food's default amount (the label's serving, else 100 g or
  // ml), worked out by the same totalsFor as the amount step. food: anything with base, nutrients and servings (a numbers
  // not given is null, as from Open Food Facts: it shows as "?"). Gives { amount: "1 large (50 g)", kcal, protein, carbs,
  // fat, text } with null for a number not given.
  function rowNumbers(food) {
    const n = food.nutrients ?? {};
    const filled = { ...food, nutrients: { kcal: n.kcal ?? 0, protein: n.protein ?? 0, carbs: n.carbs ?? 0, fat: n.fat ?? 0 }, lastAmount: null };
    const start = D.startUnit(filled);
    const choice = start.choice;
    if (!choice) return null;
    const stored = D.storedAmount(choice, start.value, food.base);
    const totals = D.totalsFor(D.perOf(filled, stored.servingIndex), stored.amount, stored.unit);
    if (!totals) return null;
    const amount = choice.kind === 'serving'
      ? `${choice.label}${food.base !== 'serving' && choice.size ? ` (${D.fmtGrams(choice.size)} ${food.base})` : ''}`
      : `${D.fmtGrams(stored.amount)} ${food.base}`;
    const value = (key, got) => (n[key] === null || n[key] === undefined ? null : got);
    const out = { amount, kcal: value('kcal', totals.kcal), protein: value('protein', totals.protein), carbs: value('carbs', totals.carbs), fat: value('fat', totals.fat) };
    const g = v => (v === null ? '?' : `${D.fmtGrams(v)} g`);
    out.text = `${out.kcal === null ? '? kcal' : `${D.fmtInt(out.kcal)} kcal`} · P ${g(out.protein)} · C ${g(out.carbs)} · F ${g(out.fat)}`;
    out.spoken = `${out.kcal === null ? 'calories not given' : `${D.fmtInt(out.kcal)} kilocalories`}, protein ${out.protein === null ? 'not given' : `${D.fmtGrams(out.protein)} grams`}, carbs ${out.carbs === null ? 'not given' : `${D.fmtGrams(out.carbs)} grams`}, fat ${out.fat === null ? 'not given' : `${D.fmtGrams(out.fat)} grams`}`;
    return out;
  }

  // ---------- loading the list ----------
  // Once per page; a failure is remembered only until the next try. fetchFn: window.fetch. Gives { ok, data } or
  // { ok: false } (offline before the file was saved on this phone, or a bad file).
  let loading = null;
  function load(fetchFn = root.fetch?.bind(root)) {
    if (loading) return loading;
    loading = (async () => {
      try {
        const response = await fetchFn(settings.dataFile, { credentials: 'same-origin' });
        if (!response.ok) throw new Error(`HTTP ${response.status}`);
        const data = readData(await response.json());
        if (!data) throw new Error('Not the food list');
        return { ok: true, data };
      } catch (error) {
        loading = null;
        return { ok: false, error: String(error?.message ?? error) };
      }
    })();
    return loading;
  }
  const reset = () => { loading = null; };

  const api = { settings, credit, sourceLine, plain, stem, wordsOf, otherNames, queryOf, matchInfo, matchScore, readRecord, readData, foodOf, savedFood, search, rowNumbers, load, reset };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.nutritionLocal = api;
})(typeof window === 'object' ? window : globalThis);
