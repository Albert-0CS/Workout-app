// Home's reasons to come back (2026-12-19, UX run U5): the line under the date ("3 of 4 workouts this week · 5-week
// streak") and the Last week card on the first two days of a new week. Rules only, from what is already saved: nothing is
// written, and there is no key or field for either. The week and streak maths is weekly-sets.js, calories
// progress-data.js and weight nutrition-history.js, as on Progress, so the numbers here are the ones Progress shows.
// The first part is pure (tests: node tools/test-home-week.cjs); home.js calls draw() each time it draws Home.
(function (root) {
  'use strict';
  const node = typeof module === 'object' && module.exports;
  const W = node ? require('./weekly-sets.js') : root.weeklySets;
  const P = node ? require('./program.js') : root.workoutProgram;
  const R = node ? require('./records.js') : root.workoutRecords;
  const D = node ? require('./nutrition-data.js') : root.nutritionData;
  const H = node ? require('./nutrition-history.js') : root.nutritionHistory;
  const PD = node ? require('./progress-data.js') : root.progressData;

  // Every judgment number is here, so a different answer is one edit.
  const settings = {
    streakFrom: 2,      // a streak is worth saying from 2 weeks
    cardDays: 2,        // the Last week card shows on the week's first two days (Monday and Tuesday), then ends by itself
    lineLength: 42,     // a longer line would wrap on a 320 px phone and push Start down, so it leaves the word "workouts" out
    foodDays: 4,        // average calories need food logged on 4 of the 7 days: fewer is not the week
    weighInGapDays: 7,  // the weight trend needs a weigh-in this close before the week, so the change is the week's own
  };
  const int = number => number.toLocaleString('en-US');
  const plural = (count, word) => `${int(count)} ${word}${count === 1 ? '' : 's'}`;
  const count = (workouts, program, monday, today) => {
    try { return W.weekCount({ workouts, program, plans: P, monday, today }); } catch { return W.weekCount({ workouts, program: null, plans: P, monday, today }); }
  };

  // The line under the date, or '' with nothing to say. Never a scolding: with nothing done yet it says what is planned,
  // a missed week only leaves the streak out, and with no program it is just the count.
  function consistency({ workouts = [], program = null, today }) {
    const { done, planned } = count(workouts, program, W.weekStart(today), today);
    const week = done ? (planned ? `${int(done)} of ${plural(planned, 'workout')} this week` : `${plural(done, 'workout')} this week`)
      : planned ? `${int(planned)} planned this week` : '';
    const streak = W.weekStreak(workouts, today, W.restWeeks(program, P, today));
    const said = [week, streak >= settings.streakFrom ? `${int(streak)}-week streak` : ''].filter(Boolean).join(' · ');
    return said.length > settings.lineLength ? said.replace(/ workouts? this week/, ' this week') : said;
  }

  // The week before, on the first days of a new one: { from, to } (Monday and Sunday), else null.
  function cardWeek(today) {
    const monday = W.weekStart(today);
    if (today >= W.addDays(monday, settings.cardDays)) return null;
    return { from: W.addDays(monday, -7), to: W.addDays(monday, -1) };
  }

  // The card's rows from the workouts and weigh-ins: [{ key, label, value, said }]. Only those with something to say.
  function weekRows({ week, workouts = [], program = null, today, setAside = [], weighIns = [], unit = 'lb' }) {
    const rows = [];
    const { done, planned } = count(workouts, program, week.from, today);
    if (done) rows.push({ key: 'workouts', label: 'Workouts', value: planned ? `${int(done)} of ${int(planned)}` : int(done), said: planned ? `${int(done)} of ${plural(planned, 'workout')}` : plural(done, 'workout') });
    const bests = done ? R.personalBests(workouts, { setAside }).filter(best => best.date >= week.from && best.date <= week.to).length : 0;
    if (bests) rows.push({ key: 'bests', label: bests === 1 ? 'New best' : 'New bests', value: int(bests), said: plural(bests, 'new best') });
    // The change over the week, as Nutrition's statistics word it. Not across a break: then it would not be the week's.
    const weight = H.weightAlong(weighIns, { ...week, buckets: [] });
    const before = D.weightTrend(weighIns).filter(point => point.day < week.from).at(-1);
    if (weight.count && weight.showTrend && before && D.daysBetween(before.day, week.from) <= settings.weighInGapDays) {
      const { text } = H.weightChange(weight.startKg, weight.endKg, unit);
      rows.push({ key: 'weight', label: 'Weight trend', value: text, said: `weight trend ${text.charAt(0).toLowerCase()}${text.slice(1)}` });
    }
    return rows;
  }

  // The calories row, or null under 4 logged days. entries: the week's food entries. targetOf: day => that day's target or
  // null. The target shows only when every logged day had one, so it never judges days that had none.
  function foodRow({ week, entries = [], targetOf = () => null, today }) {
    const days = H.dailyTotals(entries, targetOf).filter(day => day.day >= week.from && day.day <= week.to);
    if (days.length < settings.foodDays) return null;
    const { average, target } = PD.nutritionWeek({ days, today, offset: PD.weekOffset(week.from, today), targetOf });
    const all = target !== null && days.every(day => day.target.kcal !== null);
    return { key: 'food', label: 'Average calories', value: all ? `${int(average.kcal)} / ${int(target)}` : int(average.kcal),
      said: `${int(average.kcal)} calories a day on average${all ? `, target ${int(target)}` : ''}` };
  }

  // Where the card goes: that week on Progress, in the section its first row is about.
  const cardHref = (week, rows) => `history.html?view=${rows.some(row => row.key === 'workouts') ? 'workout' : rows.some(row => row.key === 'food') ? 'nutrition' : 'body'}&week=${week.from}`;

  const api = { settings, consistency, cardWeek, weekRows, foodRow, cardHref };
  if (node) { module.exports = api; return; }

  // ---------- the page ----------
  const doc = root.document;
  const make = (tag, className, text) => { const made = doc.createElement(tag); made.className = className; made.textContent = text; return made; };
  let food = null;     // { week: its Monday, row }: what the last read found, so drawing again keeps the row
  let reading = 0;

  function drawLine(data) {
    const line = doc.querySelector('[data-consistency]');
    if (!line) return;
    const text = consistency(data);
    if (line.textContent !== text) line.textContent = text;
    line.hidden = !text;
  }

  // The calories come last and keep their row from the start, so nothing under the card moves when they land. With no other
  // row the card waits for them and then stands after the previews, where it moves nothing either.
  function drawCard(card, week, rows, today) {
    const known = food?.week === week.from;
    const all = known && food.row ? [...rows, food.row] : rows;
    // No calories to come: the row kept for them goes, when the card's end is below the screen, so nothing in view moves.
    const kept = card.querySelector('[data-last-week-rows]');
    if (!known) kept.classList.remove('is-settled');
    else if (!food.row && (card.hidden || card.getBoundingClientRect().bottom >= root.innerHeight)) kept.classList.add('is-settled');
    const key = JSON.stringify([week, all]);
    if (card.dataset.drawn === key) return;
    card.dataset.drawn = key;
    card.hidden = !all.length;
    if (!all.length) return;
    const previews = doc.querySelector('.home-previews');
    const last = !rows.length;
    if (previews && (card.previousElementSibling === previews) !== last) { if (last) previews.after(card); else previews.before(card); }
    card.querySelector('[data-last-week-link]').href = cardHref(week, all);
    card.querySelector('[data-last-week-range]').textContent = PD.windowLabel({ key: 'week', offset: -1, ...week }, today).split(' · ')[1];
    card.querySelector('[data-last-week-rows]').replaceChildren(...all.map(row => {
      const line = make('p', 'home-week-row', '');
      line.dataset.row = row.key;
      line.append(make('span', 'home-week-label', row.label), make('span', 'home-week-value', row.value));
      return line;
    }));
    card.querySelector('[data-last-week-said]').textContent = `${all.map(row => row.said).join(', ')}.`;
  }

  async function readFood(week, today) {
    const S = root.nutritionStorage;
    if (!S) return null;
    const days = Array.from({ length: 7 }, (unused, i) => W.addDays(week.from, i));
    // Through the day screen's own reads, so a record that fails its check is left out; closed after, as home-nutrition.js does.
    const [entries, targets] = await Promise.all([Promise.all(days.map(day => S.entriesForDay(day, { count: false }))), Promise.all(days.map(day => S.targetFor(day, { count: false })))]);
    S.close();
    return foodRow({ week, entries: entries.flat(), targetOf: day => targets[days.indexOf(day)] ?? null, today });
  }

  // data: { workouts, program, today, setAside, weighIns, unit, preview }. Called by home.js each time it draws.
  function draw(data) {
    drawLine(data);
    const card = doc.querySelector('[data-last-week]');
    if (!card) return;
    const week = data.preview ? null : cardWeek(data.today);
    const ticket = ++reading;
    if (!week) { card.hidden = true; delete card.dataset.drawn; return; }
    const rows = weekRows({ ...data, week });
    drawCard(card, week, rows, data.today);
    readFood(week, data.today).then(row => {
      if (ticket !== reading) return;
      food = { week: week.from, row };
      drawCard(card, week, rows, data.today);
    }, error => console.warn('Last week\'s food could not be read.', error));
  }
  root.homeWeek = { ...api, draw };
})(typeof window === 'object' ? window : globalThis);
