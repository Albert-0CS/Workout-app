// Open Food Facts: the food database search (step 2e) and the barcode lookup the scanner (2f) shares (scanLookup).
// Spec: "Nutrition - Food Database and Barcode" in the vault (D19, D20) and D120 to D139 in "Nutrition - Decisions".
// Two halves. The pure half (settings, the rate limiter, the URLs, the mapper that reads both response shapes, the
// barcode rules, the check screen's draft) touches no page and no network. The client half sends the requests, through
// a fetch it is given, so the tests run it on fixtures and never reach the real service.
// Text from the service is only ever data: the page puts it on screen with textContent (D31).
// Tests: node tools/test-food-search.cjs
(function (root) {
  'use strict';

  // Every number and address is here, so a change is one edit.
  const settings = {
    origin: 'https://world.openfoodfacts.org',
    timeoutMs: 8000,              // then "No answer from Open Food Facts."
    // A barcode lookup, its second try (D172) included, ends within this, under the scanner's own 15 s
    // (nutritionBarcode.settings.lookupMs). The second try gets what is left, and is skipped under secondLeastMs.
    lookupTotalMs: 14000,
    secondLeastMs: 3000,
    windowMs: 60000,              // the limits are per minute (the service's documented limits, D121)
    reads: 15,                    // product reads a minute
    searches: 10,                 // searches a minute
    pausedMs: 60000,              // after the service answers 429 (too many requests), when it gives no Retry-After
    pausedMostMs: 300000,         // the longest a 429 holds a kind back, whatever Retry-After says (review 2026-12-08)
    pageSize: 20,
    wordsLength: 100,             // the most characters of search words sent (whole characters, never half an emoji)
    kjPerKcal: 4.184,
    nameLength: 120,              // as nutritionData.settings.nameLength
    servingMost: 5000,            // the largest named serving, as nutritionData.settings.servingSize
    // "These numbers don't add up" (as nutritionData.settings): used to drop a fibre guess the calories contradict (D138).
    mismatchShare: 0.2,
    mismatchKcal: 30,
    // Fields asked for (D19): only what the mapper reads. countries_tags is for the fibre guess (D127).
    // product_quantity (D180): the pack's weight in g or ml, offered as "1 pack" beside the label's serving.
    fields: ['code', 'product_name', 'product_name_en', 'brands', 'nutriments', 'nutrition', 'serving_size', 'serving_quantity',
      'nutrition_data_per', 'quantity', 'product_quantity', 'product_quantity_unit', 'countries_tags'],
    // A pack with no serving on the label is one serving, and the default, when it looks single: up to 200 g and 600 kcal
    // (a 150 g pot, not a 250 g block of butter) or up to 500 ml (a 330 ml can, a 500 ml bottle). Packs under 5 g or ml
    // are not read (review 2, S6 and O9).
    singlePack: { grams: 200, kcal: 600, ml: 500, least: 5 },
    // The searches sent in the last minute are kept for the tab (sessionStorage), so a reload never resets the count.
    limiterKey: 'workout-optimizer:off-limiter',
    // Where a label's "carbohydrate" already leaves fibre out (EU Regulation 1169/2011, Annex I: carbohydrate is what is
    // metabolised; fibre is its own line, at 2 kcal a gram in Annex XIV; the UK kept the same rule, and the EEA follows it;
    // Australia and New Zealand: FSANZ Standard 1.2.8 with Schedule 11 takes dietary fibre off, D138), and where the carbs
    // include it (US 21 CFR 101.9(c)(6): total carbohydrate is by difference, fibre listed under it; Canada: carbohydrate
    // includes fibre, starch and sugars). Anywhere else, and a product sold in both, is not guessed.
    fibreApart: ['austria', 'belgium', 'bulgaria', 'croatia', 'cyprus', 'czech-republic', 'denmark', 'estonia', 'finland', 'france',
      'germany', 'greece', 'hungary', 'ireland', 'italy', 'latvia', 'lithuania', 'luxembourg', 'malta', 'netherlands', 'poland',
      'portugal', 'romania', 'slovakia', 'slovenia', 'spain', 'sweden', 'united-kingdom', 'norway', 'iceland', 'liechtenstein',
      'australia', 'new-zealand'],
    fibreIncluded: ['united-states', 'canada'],
  };

  // ---------- numbers and text ----------
  const clean = n => Number(Number(n).toPrecision(12));
  const round0 = n => Math.round(clean(n));
  const round1 = n => Math.round(clean(n * 10)) / 10;
  const tidy = text => (typeof text === 'string' ? text : '').replace(/\s+/g, ' ').trim();
  // The first characters of a text, counted in whole characters, so an emoji is never cut in half (a lone half of one
  // makes encodeURIComponent throw).
  const cut = (text, most) => Array.from(text).slice(0, most).join('');
  // A number the service gave: a finite number at or above 0 (a numeric string too), else null (not given).
  function amount(value) {
    if (typeof value === 'string' && /^\s*\d+(?:\.\d+)?\s*$/.test(value)) value = Number(value);
    return typeof value === 'number' && Number.isFinite(value) && value >= 0 ? value : null;
  }

  // ---------- the rate limiter (D121) ----------
  // A sliding minute per kind ('read' or 'search'): a request is let through only when fewer than the limit were let
  // through in the last 60 seconds. pause() holds a kind back until a time (after a 429). now: milliseconds.
  // A clock set back (the phone's time changed) never locks it: times after now are dropped, and a pause longer than
  // the longest a 429 can give ends (review 2026-12-08).
  // store (optional): { load(), save(state) }, so the count outlives a reload (review 2, M1); a store that fails is
  // ignored (the page's own count still holds).
  function makeLimiter({ reads = settings.reads, searches = settings.searches, windowMs = settings.windowMs, store = null } = {}) {
    const most = { read: reads, search: searches };
    const sent = { read: [], search: [] };
    const pausedUntil = { read: 0, search: 0 };
    try {
      const saved = store?.load();
      for (const kind of ['read', 'search']) {
        if (Array.isArray(saved?.sent?.[kind])) sent[kind] = saved.sent[kind].filter(at => typeof at === 'number' && Number.isFinite(at)).slice(-most[kind]);
        if (typeof saved?.pausedUntil?.[kind] === 'number' && Number.isFinite(saved.pausedUntil[kind])) pausedUntil[kind] = saved.pausedUntil[kind];
      }
    } catch { /* nothing saved */ }
    const keep = () => { try { store?.save({ sent, pausedUntil }); } catch { /* the page's count still holds */ } };
    return {
      take(kind, now) {
        if (!Object.hasOwn(most, kind)) throw new Error(`Unknown kind ${kind}`);
        if (pausedUntil[kind] - now > settings.pausedMostMs) pausedUntil[kind] = 0;
        if (now < pausedUntil[kind]) return { ok: false, waitMs: pausedUntil[kind] - now };
        sent[kind] = sent[kind].filter(at => at > now - windowMs && at <= now);
        if (sent[kind].length >= most[kind]) return { ok: false, waitMs: sent[kind][0] + windowMs - now };
        sent[kind].push(now);
        keep();
        return { ok: true };
      },
      pause(kind, until) { pausedUntil[kind] = Math.max(pausedUntil[kind], until); keep(); },
      count: (kind, now) => sent[kind].filter(at => at > now - windowMs && at <= now).length,
    };
  }
  // The page's store: sessionStorage, one key (never in a backup; nothing else on the Nutrition tab uses it).
  const sessionStore = () => {
    const storage = root.sessionStorage;
    if (!storage) return null;
    return { load: () => JSON.parse(storage.getItem(settings.limiterKey) || 'null'), save: state => storage.setItem(settings.limiterKey, JSON.stringify(state)) };
  };

  // ---------- addresses (D19) ----------
  const fieldList = () => settings.fields.join(',');
  const searchWords = words => cut(tidy(words), settings.wordsLength);
  const searchUrl = words => `${settings.origin}/cgi/search.pl?search_terms=${encodeURIComponent(searchWords(words))}&search_simple=1&action=process&json=1&page_size=${settings.pageSize}&fields=${fieldList()}`;
  const productUrl = code => `${settings.origin}/api/v2/product/${encodeURIComponent(code)}.json?fields=${fieldList()}`;

  // ---------- barcodes (D21, D131; one rule with the scanner since the merge, D171) ----------
  // Every code rule is nutrition-barcode.js's (nutritionBarcode.read: the check digit, the 13-digit GTIN form, UPC-E
  // number system 0 only, expanded to its UPC-A); this file only asks it. nutrition.html loads it first; Node requires it.
  const B = root.nutritionBarcode ?? (typeof module === 'object' && typeof require === 'function' ? require('./nutrition-barcode.js') : null);
  // The GS1 check digit holds for 8, 12 or 13 digits (EAN-8, UPC-A, EAN-13).
  const checkDigitOk = code => typeof code === 'string' && /^\d{8}$|^\d{12,13}$/.test(code) && B.checkDigit(code.slice(0, -1)) === code.slice(-1);
  // A typed or scanned code read by the scanner's rule (spaces and dashes ignored), or null.
  const readCode = code => { const read = B.read(String(code ?? '')); return read.ok ? read : null; };
  // A code as the app stores it: the 13-digit GTIN form (UPC-A gets a leading 0, an EAN-8 is left-padded, a UPC-E is
  // expanded to its UPC-A first), or null when it is not a food barcode with a good check digit, or all zeros.
  const barcodeKey = code => readCode(code)?.gtin ?? null;
  // The code as sent to the service (D139, D171): an EAN-8 as scanned (8 digits), a UPC-E as its UPC-A, anything else as
  // the 13 digits it is kept as (Open Food Facts files a 12-digit UPC-A under the same 13 digits).
  const sentCode = code => { const read = readCode(code); return !read ? null : read.format === 'ean_8' ? read.lookup : read.gtin; };
  // The 8 digits a UPC-A pack may also be listed under at Open Food Facts (its UPC-E, as contributors type it; checked
  // live on 2026-12-08: 04963406 and 0049000006346 are two entries for one can), or null. Only a UPC-E that is not also
  // a good EAN-8, so the second try can never find another product (D171).
  function upcEAlias(gtin) {
    if (typeof gtin !== 'string' || !/^0\d{12}$/.test(gtin)) return null;
    const eight = B.compressUpcE(gtin.slice(1));
    return eight && !checkDigitOk(eight) ? eight : null;
  }

  // ---------- the mapper: both response shapes (D19, D122) ----------
  // v2 (and search.pl): nutriments["energy-kcal_100g"] and so on. v3.6: nutriments is empty and the values are in
  // nutrition.aggregated_set.nutrients.<name>.value, per aggregated_set.per ("100g", "100ml" or "serving").
  // Gives the numbers per 100 (or per serving when only that is known): { per: '100' | 'serving', values: { kcal,
  // protein, carbs, carbsTotal, fat, fibre } } with null for a number not given. carbsTotal is Open Food Facts'
  // "carbohydrates-total" (total carbohydrate, fibre included, from US labels; D135).
  const keys = { protein: 'proteins', carbs: 'carbohydrates', carbsTotal: 'carbohydrates-total', fat: 'fat', fibre: 'fiber' };
  function kcalOf(read) {
    const kcal = read('energy-kcal');
    const kj = read('energy-kj') ?? read('energy');   // energy on its own is kJ on Open Food Facts
    // A kcal of 0 beside a real kJ value is a missing kcal, not a food with no energy (review 2026-12-08).
    if (kcal !== null && !(kcal === 0 && kj > 0)) return kcal;
    return kj === null ? null : kj / settings.kjPerKcal;
  }
  function v2Values(n, suffix) {
    const read = name => amount(n[`${name}${suffix}`]);
    const values = { kcal: kcalOf(read) };
    for (const [key, name] of Object.entries(keys)) values[key] = read(name);
    return values;
  }
  function v3Values(set) {
    const nutrients = set?.nutrients && typeof set.nutrients === 'object' ? set.nutrients : {};
    const read = name => {
      const item = nutrients[name];
      const value = amount(item?.value);
      if (value === null) return null;
      // Units read in any case; none given means the nutrient's own unit.
      const unit = typeof item.unit === 'string' ? item.unit.toLowerCase() : null;
      // An energy given in kJ under the kcal name is converted; anything else must be in grams.
      if (name === 'energy-kcal') return unit === 'kj' ? value / settings.kjPerKcal : (unit === null || unit === 'kcal' ? value : null);
      if (name === 'energy-kj' || name === 'energy') return unit === null || unit === 'kj' ? value : (unit === 'kcal' ? value * settings.kjPerKcal : null);
      if (unit === 'mg') return value / 1000;
      return unit === null || unit === 'g' ? value : null;
    };
    const values = { kcal: kcalOf(read) };
    for (const [key, name] of Object.entries(keys)) values[key] = read(name);
    return values;
  }
  const anyValue = values => Object.values(values).some(value => value !== null);
  // v3's per: "100g", "100 ml", 100 (per 100), "serving", or anything else (not read).
  function v3Per(per) {
    if (per === undefined || per === null || per === 100 || /^100\s*(g|ml)?$/i.test(String(per).trim())) return '100';
    return /^serving$/i.test(String(per).trim()) ? 'serving' : null;
  }

  // Which numbers a product has, per 100 or per serving.
  function numbersOf(product) {
    const n = product.nutriments && typeof product.nutriments === 'object' ? product.nutriments : {};
    const per100 = v2Values(n, '_100g');
    if (anyValue(per100)) return { per: '100', values: per100 };
    const set = product.nutrition?.aggregated_set;
    if (set && typeof set === 'object') {
      const values = v3Values(set);
      const per = v3Per(set.per);
      if (anyValue(values) && per) return { per, values };
    }
    const perServing = v2Values(n, '_serving');
    if (anyValue(perServing)) return { per: 'serving', values: perServing };
    return { per: '100', values: per100 };
  }

  // g or ml (D122): from the product's unit first (g or kg says g), then v3's set, the serving text ("100 ml", "25 cl",
  // "8 fl oz", "0,25 l") and the quantity. The check screen lets you switch.
  const liquid = /\d\s*(ml|cl|dl|l|fl\.?\s*oz)\b/i;
  function baseOf(product) {
    const unit = tidy(product.product_quantity_unit).toLowerCase();
    if (['ml', 'cl', 'dl', 'l'].includes(unit)) return 'ml';
    if (['g', 'kg'].includes(unit)) return 'g';
    if (/^100\s*ml$/i.test(String(product.nutrition?.aggregated_set?.per ?? ''))) return 'ml';
    if (/^100\s*ml$/i.test(String(product.nutrition_data_per ?? ''))) return 'ml';
    if (liquid.test(tidy(product.serving_size))) return 'ml';
    if (liquid.test(tidy(product.quantity))) return 'ml';
    return 'g';
  }

  // The fibre guess (D127): true when every country the product is sold in counts fibre in its carbs (US, Canada),
  // false when every one leaves it out (the EU, the UK, the EEA, Australia, New Zealand), else null: not guessed.
  function fibreGuess(product) {
    const countries = (Array.isArray(product.countries_tags) ? product.countries_tags : [])
      .filter(tag => typeof tag === 'string').map(tag => tag.replace(/^en:/, ''));
    if (!countries.length) return null;
    if (countries.every(country => settings.fibreIncluded.includes(country))) return true;
    if (countries.every(country => settings.fibreApart.includes(country))) return false;
    return null;
  }
  // Whether the calories fit the macros with the fibre on one side (D138): the same rule as nutritionData's "don't add
  // up" check, with fibre at 2 kcal a gram.
  function kcalFits({ kcal, protein, carbs, fat, fibre }, included) {
    if ([kcal, protein, carbs, fat, fibre].some(value => value === null)) return null;
    const digested = included ? Math.max(0, carbs - fibre) : carbs;
    const worked = 4 * protein + 4 * digested + 2 * fibre + 9 * fat;
    const gap = Math.abs(kcal - worked);
    return !(gap > settings.mismatchKcal && gap > settings.mismatchShare * kcal);
  }

  // The pack in g or ml (review 2, S6), or null. Open Food Facts gives product_quantity in g or ml already ("18 oz (510 g)"
  // reads 510.29 g); a number that is plainly in the unit named (1 with "l", 33 with "cl") is converted. A unit that is
  // not the food's, a pack over the largest serving or under 5 is not read.
  const packUnits = { g: ['g', 1], kg: ['g', 1000], ml: ['ml', 1], cl: ['ml', 10], dl: ['ml', 100], l: ['ml', 1000] };
  function packSize(quantity, unitText, base) {
    let value = amount(quantity);
    const unit = tidy(unitText).toLowerCase();
    if (value === null || value <= 0) return null;
    if (unit) {
      const known = packUnits[unit];
      if (!known || known[0] !== base) return null;
      if (known[1] > 1 && value * known[1] <= settings.servingMost && value < (known[1] >= 1000 ? 20 : 200)) value *= known[1];
    }
    return value >= settings.singlePack.least && value <= settings.servingMost ? value : null;
  }

  // One product as the app reads it, or null when it has neither a name nor a single number.
  // Gives { code, barcode, name, brand, base, per: '100' | 'serving', nutrients: { kcal, protein, carbs, fat, fibre } (each a
  // rounded number or null: not given), missing: ['fat', ...] (of kcal, protein, carbs, fat), servings: [{ label, size }],
  // fibreInCarbs: true | false | null, fibreGuessed: true when fibreInCarbs came from where it is sold (D138) }.
  // Nothing is ever filled in that the service did not give (D125).
  function mapProduct(product) {
    if (!product || typeof product !== 'object' || Array.isArray(product)) return null;
    const name = tidy(product.product_name) || tidy(product.product_name_en);
    const brand = typeof product.brands === 'string' ? tidy(product.brands.split(',')[0]) : '';
    const base = baseOf(product);
    const servingSize = amount(product.serving_quantity);
    const servingText = tidy(product.serving_size);
    let { per, values } = numbersOf(product);
    // Per serving with a known serving weight: brought to per 100, as every label outside the US prints it.
    if (per === 'serving' && servingSize > 0) {
      values = Object.fromEntries(Object.entries(values).map(([key, value]) => [key, value === null ? null : value / servingSize * 100]));
      per = '100';
    }
    // Carbohydrates and the total (D135): only the total given, the carbs are the total and include the fibre (known);
    // both given and the total larger, the carbs already leave fibre out (known, whatever the country); else as before.
    let carbs = values.carbs;
    let known = null;
    if (carbs === null && values.carbsTotal !== null) { carbs = values.carbsTotal; known = true; }
    else if (carbs !== null && values.carbsTotal !== null && round1(values.carbsTotal) > round1(carbs)) known = false;
    const nutrients = {
      kcal: values.kcal === null ? null : round0(values.kcal),
      protein: values.protein === null ? null : round1(values.protein),
      carbs: carbs === null ? null : round1(carbs),
      fat: values.fat === null ? null : round1(values.fat),
      fibre: values.fibre === null ? null : round1(values.fibre),
    };
    if (!name && !anyValue(nutrients)) return null;
    // The fibre's label rule: known from the carbohydrate fields, else guessed from where it is sold, unless the calories
    // fit the other side and not the guessed one (D138).
    let fibreInCarbs = null;
    let fibreGuessed = false;
    if (nutrients.fibre !== null) {
      if (known !== null) fibreInCarbs = known;
      else {
        const guess = fibreGuess(product);
        if (guess !== null && !(kcalFits(nutrients, guess) === false && kcalFits(nutrients, !guess) === true)) {
          fibreInCarbs = guess;
          fibreGuessed = true;
        }
      }
    }
    // The serving's name: a label that is only a weight ("39g") reads "1 serving", and a weight in brackets at its end
    // ("1 bar (45 g)") is left off when the weight is kept, since the amount step adds it (review 2026-12-08).
    const sized = servingSize > 0 && servingSize <= settings.servingMost;
    let labelText = /^[\d.,\s]+(g|gr|ml)\.?$/i.test(servingText) ? '' : servingText;
    if (per !== 'serving' && sized) labelText = labelText.replace(/\s*\(\s*[\d.,]+\s*(g|gr|ml)\.?\s*\)\s*$/i, '').trim();
    labelText = cut(labelText, settings.nameLength) || '1 serving';
    const servings = per === 'serving' ? [{ label: labelText, size: null }] : sized ? [{ label: labelText, size: round1(servingSize) }] : [];
    // The pack (D180): after the label's serving as "1 pack" when it is bigger; with no serving on the label, a pack that
    // looks single (settings.singlePack) is the serving and the default. Only in the food's own unit (a pack in g on a
    // drink is not read).
    const pack = packSize(product.product_quantity, product.product_quantity_unit, base);
    if (per !== 'serving' && pack !== null) {
      const size = round1(pack);
      const kcal = values.kcal === null ? null : values.kcal * size / 100;
      const single = base === 'ml' ? size <= settings.singlePack.ml : size <= settings.singlePack.grams && (kcal === null || kcal <= settings.singlePack.kcal);
      if (servings.length && size > servings[0].size + 1) servings.push({ label: '1 pack', size });
      else if (!servings.length && single) servings.push({ label: '1 pack', size });
    }
    const code = tidy(String(product.code ?? ''));
    return {
      code, barcode: barcodeKey(code), name: cut(name, settings.nameLength), brand: cut(brand, settings.nameLength) || null,
      base: per === 'serving' ? 'serving' : base, per, nutrients,
      missing: ['kcal', 'protein', 'carbs', 'fat'].filter(key => nutrients[key] === null),
      servings, fibreInCarbs, fibreGuessed,
    };
  }

  // A search.pl answer: { count, products: [mapped] }. A product that cannot be read is left out.
  function readSearch(json) {
    const list = json && Array.isArray(json.products) ? json.products : null;
    if (!list) return null;
    const products = list.map(mapProduct).filter(Boolean);
    return { count: typeof json.count === 'number' ? json.count : products.length, products };
  }
  // A product answer: v2 { status: 1, product } (found) or { status: 0 } (not found, even with HTTP 404, D19), and v3
  // { status: 'success' | 'failure', product }. Gives { product } (mapped), { notFound: true } or null (not an answer).
  function readProduct(json) {
    if (!json || typeof json !== 'object') return null;
    const found = json.status === 1 || json.status === 'success' || json.status === 'success_with_warnings';
    if (found && json.product && typeof json.product === 'object') {
      const product = mapProduct(json.product);
      return product ? { product } : { notFound: true };
    }
    if (json.status === 0 || json.status === 'failure') return { notFound: true };
    return null;
  }

  // ---------- the check screen (D125) ----------
  // The food form's fields as text, from a mapped product: a number not given stays blank, so you type it from the label.
  function draftOf(mapped) {
    const text = value => (value === null || value === undefined ? '' : String(value));
    const n = mapped.nutrients;
    return {
      name: mapped.name, brand: mapped.brand ?? '', base: mapped.base,
      kcal: text(n.kcal), protein: text(n.protein), carbs: text(n.carbs), fat: text(n.fat), fibre: text(n.fibre), fibreInCarbs: mapped.fibreInCarbs,
      servings: mapped.servings.map(serving => ({ label: serving.label, size: serving.size === null ? '' : String(serving.size) })),
    };
  }
  const missingNames = { kcal: 'calories', protein: 'protein', carbs: 'carbs', fat: 'fat' };
  // "Not given: fat. Check the label." or "Not given: protein and fat. ..." or null.
  function missingText(missing) {
    const names = missing.map(key => missingNames[key]).filter(Boolean);
    if (!names.length) return null;
    const list = names.length === 1 ? names[0] : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;
    return `Not given: ${list}. Check the label.`;
  }
  // The food as My foods keeps it (D126): read is nutritionData.readFood(...).food, after your checks. A product whose
  // code is not a barcode (a shop's own code) keeps that code as offCode, so picking it again finds it (D130).
  const offCodeOf = mapped => (!mapped.barcode && /^\d{1,40}$/.test(mapped.code ?? '') ? mapped.code : null);
  const savedFood = (read, mapped, { id, now }) => ({
    id, v: 1, ...read, lastAmount: null, barcode: mapped.barcode, source: 'off',
    ...(offCodeOf(mapped) ? { offCode: offCodeOf(mapped) } : {}),
    createdAt: now, updatedAt: now, lastUsedAt: null, useCount: 0,
  });
  // Your own food for a result, if you saved it before: by barcode, matched as the scanner matches (its other 13-digit
  // forms too, D161, D171), or by the shop's own code (D130).
  const ownFood = (mapped, foods) => (mapped.barcode ? B.findOwn(foods, B.read(mapped.barcode))
    : offCodeOf(mapped) ? foods.find(food => food.offCode === offCodeOf(mapped)) : null) ?? null;
  // The search results' line: "539 kcal per 100 g", "140 kcal per serving", "Calories not given".
  function resultLine(mapped) {
    if (mapped.nutrients.kcal === null) return 'Calories not given';
    const per = mapped.base === 'serving' ? 'per serving' : `per 100 ${mapped.base}`;
    return `${mapped.nutrients.kcal.toLocaleString('en-US')} kcal ${per}`;
  }
  // The results' count line (D139): "3 results." or, when the service found more than it sent, "Showing 20 of 1,596."
  function countLine(shown, count) {
    const check = shown === 1 ? 'Check its numbers before you save it.' : 'Check the numbers before you save one.';
    if (count > shown) return `Showing ${shown} of ${count.toLocaleString('en-US')}. Add a brand or another word to narrow it. ${check}`;
    return `${shown === 1 ? '1 result' : `${shown} results`}. ${check}`;
  }

  // ---------- messages (D123) ----------
  const messages = {
    // Since D182 your foods and USDA's generic foods show offline; only brands need a signal.
    offline: 'No signal. Brands need a signal; foods saved on this phone still show.',
    // On the results screen, where your own foods are one step back (review 2026-12-08).
    offlineResults: 'No signal. Try again when you have it, or go back to your own foods.',
    timeout: 'No answer from Open Food Facts. Try again, or add the food yourself.',
    busy: 'Open Food Facts is busy. Try again in a minute, or add the food yourself.',
    unreachable: 'Couldn\'t reach Open Food Facts. It may be busy. Try again in a minute, or add the food yourself.',
    bad: 'Open Food Facts sent an answer this app can\'t read. Try again later, or add the food yourself.',
  };
  const waitWords = ms => { const s = Math.max(1, Math.ceil(ms / 1000)); return s === 1 ? '1 second' : `${s} seconds`; };
  const limitText = (kind, ms) => `That's the most ${kind === 'search' ? 'searches' : 'lookups'} for a minute. Try again in ${waitWords(ms)}.`;

  // A lookupBarcode answer as the scanner's outcome (the contract in planning/PROGRESSION_HANDOFF.md, 2026-12-08):
  // { status: 'found', food } | { status: 'not-found' } | { status: 'offline' } | { status: 'error', message }.
  function scanOutcome(answer) {
    if (answer?.ok && answer.product) return { status: 'found', food: answer.product };
    if (answer?.ok && answer.notFound) return { status: 'not-found' };
    if (answer?.error === 'offline') return { status: 'offline' };
    return { status: 'error', message: typeof answer?.message === 'string' ? answer.message : null };
  }

  // ---------- the client ----------
  // fetch, now (ms) and onLine are given, so the tests run it on fixtures with a clock they move.
  // Every answer is { ok: true, ... } or { ok: false, error, message, waitMs? }; it never throws.
  function makeClient({ fetch = root.fetch?.bind(root), now = () => Date.now(), onLine = () => root.navigator?.onLine !== false,
    limiter = makeLimiter(), timeoutMs = settings.timeoutMs, lookupTotalMs = settings.lookupTotalMs,
    secondLeastMs = settings.secondLeastMs } = {}) {
    const fail = (error, extra = {}) => ({ ok: false, error, message: messages[error], ...extra });

    // waitMs: this request's own limit, when less than timeoutMs (the second try of a lookup).
    // cancel (D182): an AbortSignal from the caller. A search cancelled before it is sent costs nothing; once sent it
    // still counts in the limit, and its answer is dropped ({ ok: false, error: 'aborted' }, no message).
    async function get(url, kind, allow404, waitMs = timeoutMs, cancel = null) {
      if (cancel?.aborted) return fail('aborted', { message: null });
      if (!onLine()) return fail('offline');
      const taken = limiter.take(kind, now());
      if (!taken.ok) return fail('limit', { waitMs: taken.waitMs, message: limitText(kind, taken.waitMs) });
      const stop = typeof AbortController === 'function' ? new AbortController() : null;
      let timedOut = false;
      let timer;
      let dropped;
      const late = new Promise(resolve => { timer = setTimeout(() => { timedOut = true; stop?.abort(); resolve('late'); }, waitMs); });
      const gone = new Promise(resolve => { dropped = () => { stop?.abort(); resolve('aborted'); }; cancel?.addEventListener?.('abort', dropped, { once: true }); });
      try {
        // No cookies, no page address (D19); no extra headers, so no preflight (D124).
        const response = await Promise.race([fetch(url, { method: 'GET', mode: 'cors', credentials: 'omit', referrerPolicy: 'no-referrer', cache: 'no-store', signal: stop?.signal }), late, gone]);
        if (response === 'aborted' || cancel?.aborted) return fail('aborted', { message: null });
        if (response === 'late') return fail('timeout');
        if (response.status === 429) {
          // Retry-After is read when the service lets a page see it, and held to 5 minutes at most.
          const after = Number(response.headers?.get?.('Retry-After'));
          const waitMs = Number.isFinite(after) && after > 0 ? Math.min(after * 1000, settings.pausedMostMs) : settings.pausedMs;
          limiter.pause(kind, now() + waitMs);
          return fail('limit', { waitMs, message: limitText(kind, waitMs) });
        }
        if (response.status >= 500) return fail('busy');
        if (!response.ok && !(allow404 && response.status === 404)) return fail('unreachable');
        const body = await Promise.race([response.json().catch(() => 'bad'), late, gone]);
        if (body === 'aborted' || cancel?.aborted) return fail('aborted', { message: null });
        if (body === 'late') return fail('timeout');
        if (body === 'bad') return fail('bad');
        return { ok: true, body };
      } catch {
        // A rejected fetch: no network, or a 503 sent without its CORS header (D19), which the page can't tell apart.
        if (cancel?.aborted) return fail('aborted', { message: null });
        if (timedOut) return fail('timeout');
        return fail(onLine() ? 'unreachable' : 'offline');
      } finally {
        clearTimeout(timer);
        cancel?.removeEventListener?.('abort', dropped);
      }
    }

    return {
      limiter,
      // Search by words (after a pause in typing, D182). Gives { ok, count, products } or a failure; never throws.
      // signal: cancels it (a newer search replaced it).
      async search(words, { signal = null } = {}) {
        let url;
        try {
          if (!searchWords(words)) return { ok: true, count: 0, products: [] };
          url = searchUrl(words);
        } catch {
          return fail('bad');
        }
        const got = await get(url, 'search', false, timeoutMs, signal);
        if (!got.ok) return got;
        const read = readSearch(got.body);
        return read ? { ok: true, ...read } : fail('bad');
      },
      // Looks a barcode up (shared with the scanner, 2f). A code that is not 8, 12 or 13 digits with a good check
      // digit is refused before any request. An EAN-8 is sent as scanned (D139). Gives { ok, product } or
      // { ok, notFound: true, barcode } or a failure. The barcode kept is always the code asked for, as 13 digits.
      // A UPC-A not found is asked for once more under its 8-digit UPC-E (upcEAlias), as one more read of the same
      // limit; when the limit or the network says no to that second read, the answer is the first one: not found.
      // The whole lookup ends within lookupTotalMs: the second read gets only what is left, and is not sent when less
      // than secondLeastMs is left, so the scanner's own limit never gives up on an answer still on its way.
      async lookupBarcode(code) {
        const barcode = barcodeKey(code);
        if (!barcode) return { ok: false, error: 'code', message: 'That number doesn\'t look right. Check the last digit.' };
        const started = now();
        const ask = async (sent, waitMs) => {
          const got = await get(productUrl(sent), 'read', true, waitMs);
          if (!got.ok) return got;
          const read = readProduct(got.body);
          return read ? { ok: true, ...read } : fail('bad');
        };
        let got = await ask(sentCode(code), Math.min(timeoutMs, lookupTotalMs));
        const left = lookupTotalMs - (now() - started);
        if (got.ok && got.notFound && upcEAlias(barcode) && left >= secondLeastMs) {
          const again = await ask(upcEAlias(barcode), Math.min(timeoutMs, left));
          if (again.ok) got = again;
        }
        if (!got.ok) return got;
        if (got.notFound) return { ok: true, notFound: true, barcode };
        return { ok: true, product: { ...got.product, barcode } };
      },
      // The scanner's lookup (2f, nutrition-scan.js's ctx.lookup): the same lookup, its answer in the scanner's four
      // outcomes (D171). A failure's message is the client's own words.
      async scanLookup(code) {
        return scanOutcome(await this.lookupBarcode(code));
      },
    };
  }

  // The page's one client, made on first use, so every search and lookup shares one limiter.
  let shared = null;
  // Its limiter keeps its count in the tab's sessionStorage, so a reload never resets it (review 2, M1).
  const client = () => (shared ??= makeClient({ limiter: makeLimiter({ store: sessionStore() }) }));

  const api = {
    settings, makeLimiter, searchUrl, productUrl, searchWords, checkDigitOk, barcodeKey, sentCode, upcEAlias, scanOutcome,
    mapProduct, readSearch, readProduct, fibreGuess, kcalFits, draftOf, missingText, savedFood, ownFood, resultLine, countLine, messages, limitText,
    makeClient, client, packSize,
    search: (words, options) => client().search(words, options),
    lookupBarcode: code => client().lookupBarcode(code),
    // The scanner's adapter (D171): through the page's one client and its limiter; lookups and searches are counted
    // apart (15 lookups and 10 searches a minute, D121), so a scan never uses up a search.
    scanLookup: code => client().scanLookup(code),
    attribution: 'Food data from Open Food Facts (openfoodfacts.org), available under the Open Database License.',
    sourceLine: 'From Open Food Facts, entered by its contributors. Check the numbers against the label.',
    guessLine: 'Guessed from where it\'s sold. Check your label.',
    noticeTitle: 'Searching online',
    // D20's notice, with the browser's own details named (D139, review 2026-12-08).
    // Since D187 (review 1, S7) it says when words are sent; a phone that agreed to the earlier wording sees it once more
    // (noticeVersion).
    noticeVersion: 2,
    noticeText: 'Your foods and the generic foods are searched on this phone; nothing is sent for them. To find brands, this app sends your search words to Open Food Facts, a free public food database, only when you tap Search brands or your keyboard\'s Search key, and the barcode you scan when it is not in your foods. Nothing else from the app is sent: not your log, your targets, your weight or anything about you. Like any website, their server sees your internet address, and your browser also sends its usual details, like its type, language and this app\'s web address. Foods you pick are saved on this phone, so they work offline next time.',
  };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.nutritionOnline = api;
})(typeof window === 'object' ? window : globalThis);
