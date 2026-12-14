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
    minFuzzy: 4,            // letters a typed word (and the name's word) needs before one typo is forgiven ("brest")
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

  // One typo between two words (review suggestion 9, 2026-12-09): a letter changed, added, left out, or two side by side
  // swapped ("brest" and "breast", "chcken" and "chicken", "banaan" and "banana"). Not for the same word.
  function oneEdit(a, b) {
    if (a === b || Math.abs(a.length - b.length) > 1) return false;
    let i = 0;
    while (i < a.length && i < b.length && a[i] === b[i]) i++;
    if (a.length === b.length) {
      return a.slice(i + 1) === b.slice(i + 1) || (a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2));
    }
    return a.length < b.length ? a.slice(i) === b.slice(i + 1) : a.slice(i + 1) === b.slice(i);
  }

  // How well some typed words match a name (and brand): null when a word matches nothing; else { score, whole, typo }
  // where a whole word beats the start of a word, which beats the inside of one, the first word of the name counts most
  // (USDA names lead with the food: "Egg, whole, raw"), and whole is true when every typed word is a whole word of the
  // name. With fuzzy, a typed word of 4 letters or more that matches no word may be one typo away from a whole word of the
  // name (4 letters or more): it counts as that word, and typo is true, so the caller ranks it after every match without a
  // typo ("chiken brest" finds chicken breast; exact and prefix matches still come first). stems: the name's word stems,
  // when the caller has them. The length penalty (a shorter name above a longer one with the same words) is the caller's.
  function matchInfo(nameWords, queryWords, { fuzzy = false, stems = null } = {}) {
    if (!queryWords.length) return { score: 0, whole: false, typo: false };
    const have = stems ?? nameWords.map(stem);
    let score = 0;
    let whole = true;
    let typo = false;
    for (const word of queryWords) {
      const want = stem(word);
      const canTypo = fuzzy && word.length >= settings.minFuzzy;
      let best = null;
      let near = null;
      for (let index = 0; index < have.length; index++) {
        const first = index === 0;
        const own = nameWords[index];
        let points = null;
        if (have[index] === want || own === word) points = first ? 7 : 3;
        else if (want.length >= settings.minPrefix && (have[index].startsWith(want) || own.startsWith(word))) points = first ? 4 : 2;
        else if (want.length >= settings.minInside && own.includes(want)) points = 1;
        if (points !== null) { if (best === null || points > best) best = points; }
        // Same first letter (people rarely miss it), and stems compared only at 4 letters or more, so "oats" never finds
        // "Fats" nor "peas" "Teas" (review 2, S2).
        else if (canTypo && best === null && own.length >= settings.minFuzzy && own[0] === word[0] &&
          ((want.length >= settings.minFuzzy && have[index].length >= settings.minFuzzy && oneEdit(want, have[index])) || oneEdit(word, own))) near = Math.max(near ?? 0, first ? 6 : 2.5);
      }
      if (best === null) {
        if (near === null) return null;
        typo = true;
        score += near;
        continue;
      }
      if (best !== 7 && best !== 3) whole = false;
      score += best;
    }
    return { score, whole, typo };
  }
  const lengthPenalty = (nameWords, queryWords) => 0.15 * Math.max(0, nameWords.length - queryWords.length);
  // The score alone, with the length penalty (your own foods, and the tests).
  function matchScore(nameWords, queryWords) {
    const info = matchInfo(nameWords, queryWords);
    return info === null ? null : info.score - lengthPenalty(nameWords, queryWords);
  }

  // ---------- shorter serving names (review suggestion 9, 2026-12-09) ----------
  // USDA's names often carry the piece's size in inches ("1 medium (7" to 7-7/8" long)") or a note on how it was
  // weighed ("(average weight of 1 slice)"). The weight is shown beside every serving anyway, so that bracket is left off:
  // "1 medium (118 g)". A name is shortened only when it still reads as the same volume (cups and spoons are worked out
  // from these names: "1 cup (1/2" cubes)" stays, since "1 cup" would read as a plain cup) and its short name is unique in
  // the food: every short name is worked out first, and one is used only when no other serving would have the same short
  // name or already has it as its full name, so the result never depends on the order ("1 pancake" beside "1 pancake (6"
  // dia)" keeps the sized one's full name; review 2, S3). tools/build-usda-foods.cjs writes the same names in a new
  // build; the app also shortens them as it reads the file, so the file on phones (and its hash) stays as it is.
  const dropBracket = /\s*\((?=[^()]*(?:"|\b(?:average|mean|approximate|approx\.?)\s+(?:serving|weight)\b))[^()]*\)/gi;
  const shortLabel = label => String(label ?? '').replace(dropBracket, '').replace(/\s+/g, ' ').replace(/[\s,;]+$/, '').trim();
  function shortServings(servings) {
    const key = text => String(text).toLowerCase();
    const shorts = servings.map(serving => shortLabel(serving.label));
    return servings.map((serving, index) => {
      const short = shorts[index];
      if (!short || short === serving.label) return { ...serving };
      if (JSON.stringify(D.volumeOf(short)) !== JSON.stringify(D.volumeOf(serving.label))) return { ...serving };
      const clash = servings.some((other, j) => j !== index && (key(shorts[j]) === key(short) || key(other.label) === key(short)));
      return clash ? { ...serving } : { ...serving, label: short };
    });
  }

  // ---------- the USDA list ----------
  // One record of the file, [fdcId, name, kcal, protein, carbs, fat, fibre, common, portions], as the app reads it.
  function readRecord(row) {
    if (!Array.isArray(row) || row.length < 9) return null;
    const [id, name, kcal, protein, carbs, fat, fibre, common, portions] = row;
    const amount = n => typeof n === 'number' && Number.isFinite(n) && n >= 0;
    if (!Number.isInteger(id) || id <= 0 || typeof name !== 'string' || !name || name.length > D.settings.nameLength) return null;
    if (![kcal, protein, carbs, fat].every(amount) || kcal > D.settings.per100.kcal || [protein, carbs, fat].some(n => n > D.settings.per100.grams)) return null;
    const servings = shortServings((Array.isArray(portions) ? portions : [])
      .filter(p => Array.isArray(p) && typeof p[0] === 'string' && p[0] && p[0].length <= D.settings.nameLength && amount(p[1]) && p[1] > 0 && p[1] <= D.settings.servingSize)
      .map(([label, size]) => ({ label, size })));
    const words = wordsOf(name);
    return { id: String(id), name, kcal, protein, carbs, fat, fibre: amount(fibre) && fibre <= carbs ? fibre : null,
      common: Number.isInteger(common) ? common : 0, servings, words, stems: words.map(stem) };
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
  // One typo forgiven in a word (2026-12-09): a match with a typo ranks after every match without one, in your foods and
  // in the generic list, so exact and prefix matches always come first.
  const commonStep = common => (common >= 2 ? 3 : common);
  function search({ query, foods = [], usda = null, nowMs = Date.now() }) {
    const queryWords = queryOf(query);
    if (!queryWords.length) return { mine: [], generic: [] };
    const fuzzy = queryWords.some(word => word.length >= settings.minFuzzy);
    const ordered = D.foodOrder(foods, nowMs);
    const found = ordered.map((food, place) => {
      const words = wordsOf(`${food.name} ${food.brand ?? ''}`);
      const info = matchInfo(words, queryWords, { fuzzy });
      return { food, place, tier: info?.typo ? 1 : 0, score: info === null ? null : info.score - lengthPenalty(words, queryWords) };
    })
      .filter(item => item.score !== null)
      .sort((a, b) => a.tier - b.tier || Math.round(b.score) - Math.round(a.score) || a.place - b.place);
    const list = found.map(item => item.food);
    // Your own copy of a food (copiedFrom) comes just above the food it was copied from (review 1, Could 3; P14).
    for (const copy of list.filter(food => food.copiedFrom && typeof food.copiedFrom === 'object')) {
      const from = copy.copiedFrom;
      const at = list.findIndex(food => food !== copy && (from.source === 'usda' ? food.usdaId === from.id
        : from.source === 'off' ? food.barcode === from.id || food.offCode === from.id : food.id === from.id));
      const here = list.indexOf(copy);
      if (at >= 0 && at < here) { list.splice(here, 1); list.splice(at, 0, copy); }
    }
    const strictMine = found.some(item => item.tier === 0);
    const have = new Set(foods.map(food => food.usdaId).filter(Boolean));
    const generic = [];
    for (const record of usda?.foods ?? []) {
      if (have.has(record.id)) continue;
      const info = matchInfo(record.words, queryWords, { fuzzy, stems: record.stems });
      if (info === null) continue;
      const step = commonStep(record.common);
      const score = info.score + (info.whole ? settings.commonWeight * step : 0) - (step === 3 ? 0 : lengthPenalty(record.words, queryWords));
      generic.push({ record, score, tier: info.typo ? 1 : 0 });
    }
    generic.sort((a, b) => a.tier - b.tier || b.score - a.score || b.record.common - a.record.common || a.record.name.length - b.record.name.length || a.record.name.localeCompare(b.record.name));
    // None of your foods match without a typo but a generic food does: your near-misses are not shown, so "milk" never
    // leads with your "Mild salsa" (review 2, S1; D183, the best matches first).
    const mine = !strictMine && generic.length ? [] : list.slice(0, settings.shownMine);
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

  const api = { settings, credit, sourceLine, plain, stem, wordsOf, otherNames, queryOf, oneEdit, matchInfo, matchScore, shortLabel, shortServings, readRecord, readData, foodOf, savedFood, search, rowNumbers, load, reset };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.nutritionLocal = api;
})(typeof window === 'object' ? window : globalThis);
