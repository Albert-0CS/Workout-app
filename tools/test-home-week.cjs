// Tests for Home's reasons to come back (2026-12-19, UX run U5): the week's count and streak (weekly-sets.js, shared with
// Progress and the AI coach), the line and the Last week card (home-week.js), the week in Progress's address
// (progress-data.js) and Repeat (start-flow.js). Run: node tools/test-home-week.cjs (it runs itself again in other time zones)
const assert = require('node:assert/strict');
const path = require('node:path');
const fs = require('node:fs');
const { spawnSync } = require('node:child_process');
const root = path.join(__dirname, '..');
const file = name => require(path.join(root, name));
const [HW, W, P, PD, D, flow, G, WHY] = ['home-week.js', 'weekly-sets.js', 'program.js', 'progress-data.js', 'nutrition-data.js', 'start-flow.js', 'progression.js', 'workout-why.js'].map(file);

let passed = 0;
const test = (name, run) => { try { run(); passed++; } catch (error) { error.message = `${name}: ${error.message}`; throw error; } };
const step = { value: 5, unit: 'lb' };
const steps = { barbell: step, dumbbell: step, smith: step };
// 2026-12-14 is a Monday. Monday, Wednesday, Friday and Saturday: four days a week.
const TODAY = '2026-12-19';
const weekly = (id = 'p1', startDate = '2026-11-30', weekdays = [1, 3, 5, 6]) => P.newProgram({ ...P.defaults(), id, unit: 'lb', steps, startDate, splitId: 'custom',
  custom: { name: 'Mine', key: 'k', schedule: 'weekly', days: weekdays.map((weekday, i) => ({ name: `Day ${i + 1}`, muscles: ['chest'] })) }, weekdays });
let n = 0;
const ex = (exerciseId, ...sets) => ({ exerciseId, sets: sets.map(([weight, reps, extra]) => ({ weight, unit: 'lb', reps, ...extra })) });
const free = (date, exercises = [ex('flat-bench-press', [135, 8])]) => ({ id: `w${++n}`, format: 2, date, finishedAt: `${date}T18:00:00.000Z`, exercises });
const slot = (program, planned, date = planned, exercises) => {
  const day = P.calendar({ program, from: planned, to: planned, today: date })[0];
  assert.ok(day.dayId, `${planned} is a training day`);
  return { ...free(date, exercises), programId: program.id, programDayId: day.dayId, programDate: planned };
};
const line = (workouts, program = null, today = TODAY) => HW.consistency({ workouts, program, today });

// ---------- the line ----------
test('a program: done of planned, and planned alone before the first; never a word of blame', () => {
  const program = weekly();
  assert.deepEqual(P.check(program).map(p => p.code).filter(code => code !== 'day-empty'), []);
  assert.equal(line([], program, '2026-12-14'), '4 planned this week');
  assert.equal(line([], program, '2026-12-20'), '4 planned this week', 'all missed reads the same');
  const three = ['2026-12-14', '2026-12-16', '2026-12-18'].map(date => slot(program, date));
  assert.equal(line(three, program), '3 of 4 workouts this week');
  assert.equal(line([...three, slot(program, '2026-12-19')], program), '4 of 4 workouts this week');
});
test('no program, own schedule, a program not started or not readable: just the count; nothing at all says nothing', () => {
  const two = [free('2026-12-14'), free('2026-12-16')];
  const flexible = P.newProgram({ ...P.defaults(), id: 'f', startDate: '2026-11-30', splitId: 'full-body-3', schedule: 'flexible' });
  for (const program of [null, flexible, weekly('later', '2026-12-28'), { id: 'bad', days: 'broken' }]) assert.equal(line(two, program), '2 workouts this week');
  assert.equal(line([free(TODAY)]), '1 workout this week');
  for (const program of [null, flexible, { id: 'bad' }]) assert.equal(line([], program), '');
});
test('a line too long for a 320 px phone leaves the word "workouts" out, so it stays on one line', () => {
  const list = [...Array.from({ length: 104 }, (unused, i) => free(W.addDays('2026-12-14', -7 * i))), ...Array.from({ length: 9 }, () => free('2026-12-15'))];
  const said = line(list, weekly(), '2026-12-15');
  assert.match(said, /^10 of 1\d this week · 104-week streak$/);
  assert.ok(said.length <= HW.settings.lineLength);
  assert.equal(line([free('2026-12-07'), free('2026-12-14')]), '1 workout this week · 2-week streak', 'a usual line keeps it');
});
test('a skipped day leaves the plan; a missed one done late in the week counts once; an extra one adds to both', () => {
  let program = weekly();
  const monday = P.calendar({ program, from: '2026-12-14', to: '2026-12-14', today: TODAY })[0];
  assert.equal(line([slot(program, '2026-12-16')], P.skip(program, monday.dayId, '2026-12-14')), '1 of 3 workouts this week');
  assert.equal(line([slot(program, '2026-12-14', '2026-12-15')], program), '1 of 4 workouts this week');
  assert.equal(line([slot(program, '2026-12-14'), free('2026-12-15')], program), '2 of 5 workouts this week');
  let none = program;
  for (const date of ['2026-12-14', '2026-12-16', '2026-12-18', '2026-12-19']) none = P.skip(none, P.calendar({ program, from: date, to: date, today: TODAY })[0].dayId, date);
  assert.equal(line([], none), '', 'all skipped: nothing to say');
});
test('a workout done the week after its day: it counts in the week it was done, and stays open in its own', () => {
  const program = weekly();
  const late = slot(program, '2026-12-12', '2026-12-14');
  const count = monday => W.weekCount({ workouts: [late], program, plans: P, monday, today: TODAY });
  assert.deepEqual(count('2026-12-07'), { done: 0, planned: 4 });
  assert.deepEqual(count('2026-12-14'), { done: 1, planned: 5 });
});
test('two programs: a swap in the middle of the week keeps the old one\'s workouts and counts only what is still to do', () => {
  const old = weekly('old');
  const workouts = [slot(old, '2026-12-14')];
  const other = P.resume(P.pause(weekly('new', '2026-11-30'), '2026-12-01', []), '2026-12-16');
  assert.equal(line(workouts, other, '2026-12-16'), '1 of 4 workouts this week', 'one done, then Wednesday, Friday and Saturday of the new one');
});
test('the streak: this week or last week carries it, a missed week ends it quietly, and it shows from 2 weeks', () => {
  const weeks = [free('2026-11-23'), free('2026-11-30'), free('2026-12-07')];
  assert.equal(W.weekStreak(weeks, '2026-12-20'), 3, 'this week is not over');
  assert.equal(W.weekStreak(weeks, '2026-12-21'), 0);
  assert.equal(line(weeks, null, '2026-12-14'), '3-week streak');
  assert.equal(line([...weeks, free('2026-12-14')]), '1 workout this week · 4-week streak');
  assert.equal(line([free('2026-12-14')]), '1 workout this week');
  assert.equal(line(weeks, null, '2026-12-28'), '');
  assert.equal(W.weekStreak([], TODAY), 0);
});
test('a week the program planned as rest only never ends the streak; one before it, away from it or missed does', () => {
  // One workout, then 13 days of rest. The cycle starts on Monday 2026-11-02, so every other week is rest only.
  const rotation = { ...weekly('r', '2026-11-02', [1]), schedule: 'rotation' };
  rotation.days = rotation.days.map(day => ({ ...day, weekday: null }));
  rotation.cycle = [rotation.days[0].id, ...Array(13).fill(null)];
  assert.deepEqual(P.blocking(rotation), []);
  const done = ['2026-11-02', '2026-11-16', '2026-11-30', '2026-12-14'].map(date => slot(rotation, date));
  const streak = (workouts, program, today = TODAY) => W.weekStreak(workouts, today, W.restWeeks(program, P, today));
  assert.equal(streak(done, rotation), 4);
  assert.equal(streak(done, rotation, '2026-12-27'), 4, 'in a rest week too');
  assert.equal(streak(done.filter(w => w.date !== '2026-11-16'), rotation), 2, 'a planned workout not done ends it');
  assert.equal(streak(done, null), 1);
  assert.equal(streak([free('2026-10-12'), free('2026-10-26'), ...done], rotation), 5, 'before the program nothing was planned');
  assert.equal(streak(done, { ...rotation, away: [{ from: '2026-12-07', until: '2026-12-10' }] }), 1);
});

// ---------- weeks, time zones and the clock change ----------
test('weeks run Monday to Sunday over a year\'s end, a leap day and both clock changes', () => {
  assert.equal(W.weekStart('2026-12-20'), '2026-12-14');
  assert.equal(W.weekStart('2026-12-21'), '2026-12-21');
  assert.equal(W.weekStart('2027-01-01'), '2026-12-28');
  assert.equal(line([free('2026-12-28'), free('2027-01-03')], null, '2027-01-03'), '2 workouts this week');
  for (const today of ['2026-03-08', '2026-03-29', '2026-10-25', '2026-11-01', '2028-02-29']) {
    const list = Array.from({ length: 10 }, (unused, i) => free(W.addDays(today, -7 * i)));
    assert.equal(W.weekStreak(list, today), 10, today);
    assert.equal(HW.consistency({ workouts: list, today }), '1 workout this week · 10-week streak');
  }
  assert.deepEqual(HW.cardWeek('2026-11-02'), { from: '2026-10-26', to: '2026-11-01' }, 'the week the clocks changed in');
});
test('the card shows on Monday and Tuesday only, about the week before', () => {
  for (const day of ['2026-12-14', '2026-12-15']) assert.deepEqual(HW.cardWeek(day), { from: '2026-12-07', to: '2026-12-13' });
  for (const day of ['2026-12-13', '2026-12-16', '2026-12-17', '2026-12-18', '2026-12-19', '2026-12-20']) assert.equal(HW.cardWeek(day), null, day);
});
test('Progress\'s ?week=: weeks back from this one; anything else is this week', () => {
  assert.equal(PD.weekOffset('2026-12-07', '2026-12-14'), -1);
  assert.equal(PD.weekOffset('2026-12-13', '2026-12-15'), -1);
  assert.equal(PD.weekOffset('2025-12-15', '2026-12-14'), -52);
  for (const bad of [null, '', 'x', '2026-13-40', '2026-02-31', '2026-12-20', '2026-12-07x']) assert.equal(PD.weekOffset(bad, '2026-12-14'), 0, String(bad));
});

// ---------- the card ----------
const week = HW.cardWeek('2026-12-14');
const rows = data => HW.weekRows({ week, today: '2026-12-14', ...data }).map(row => [row.key, row.value]);
test('nothing saved, or nothing that week: no row, so no card; a week of no workouts is not mentioned', () => {
  assert.deepEqual(rows({}), []);
  assert.deepEqual(rows({ program: weekly(), workouts: [free('2026-12-01'), free('2026-12-14')] }), []);
  assert.equal(HW.foodRow({ week, today: '2026-12-14' }), null);
});
test('workouts against the plan, and new bests that week only, without a typo or a warm-up', () => {
  const program = weekly();
  const list = [free('2026-12-01', [ex('leg-press', [300, 8]), ex('flat-bench-press', [135, 8])]),
    slot(program, '2026-12-07', '2026-12-07', [ex('leg-press', [310, 8], [500, 3, { warmup: true }])]), slot(program, '2026-12-09', '2026-12-09', [ex('flat-bench-press', [140, 8])]),
    free('2026-12-14', [ex('leg-press', [400, 8])])];
  assert.deepEqual(rows({ program, workouts: list }), [['workouts', '2 of 4'], ['bests', '2']]);
  assert.deepEqual(rows({ workouts: list }), [['workouts', '2'], ['bests', '2']]);
  assert.deepEqual(rows({ workouts: list, setAside: [list[1].id] }), [['workouts', '2'], ['bests', '1']]);
});
const weigh = (unit, ...list) => list.map(([date, weight]) => ({ date, weight, unit }));
test('the weight trend in lb and in kg; only with 3 weigh-ins and one close before the week', () => {
  const lb = weigh('lb', ['2026-12-01', 180], ['2026-12-04', 180], ['2026-12-08', 178], ['2026-12-12', 178]);
  assert.deepEqual(rows({ weighIns: lb, unit: 'lb' }).map(([key, value]) => [key, /^Down \d+(\.\d)? lb$/.test(value)]), [['weight', true]]);
  assert.match(rows({ weighIns: lb, unit: 'kg' })[0][1], /^Down \d+(\.\d)? kg$/);
  assert.match(rows({ weighIns: weigh('kg', ['2026-12-01', 80], ['2026-12-04', 80], ['2026-12-08', 82]), unit: 'kg' })[0][1], /^Up .* kg$/);
  assert.deepEqual(rows({ weighIns: weigh('kg', ['2026-12-01', 80], ['2026-12-04', 80], ['2026-12-08', 80]), unit: 'kg' }), [['weight', 'Steady']]);
  assert.deepEqual(rows({ weighIns: lb.slice(1, 3) }), [], 'two weigh-ins');
  assert.deepEqual(rows({ weighIns: lb.slice(0, 2).concat(weigh('lb', ['2026-11-20', 181])) }), [], 'none that week');
  assert.deepEqual(rows({ weighIns: weigh('lb', ['2026-09-01', 190], ['2026-09-02', 190], ['2026-12-08', 178], ['2026-12-09', 178]) }), [], 'across a break the change is not the week\'s');
});
const eat = (day, kcal, i = 0) => D.makeQuickEntry({ values: { name: 'Meal', kcal, protein: 10, carbs: 10, fat: 10 }, day, slot: 'lunch', id: `e-${day}-${i}`, now: `${day}T12:00:00.000Z` });
test('average calories from 4 logged days; the target only when every logged day had one', () => {
  const days = ['2026-12-07', '2026-12-08', '2026-12-10', '2026-12-13'];
  const entries = [...days.map(day => eat(day, 2000)), eat(days[0], 400, 1)];
  const row = extra => HW.foodRow({ week, today: '2026-12-14', entries, ...extra });
  assert.equal(row().value, '2,100', '8,400 over the four logged days, never over seven');
  const target = { kcal: 2200, protein: null, carbs: null, fat: null };
  assert.equal(row({ targetOf: () => target }).value, '2,100 / 2,200');
  assert.equal(row({ targetOf: () => target }).said, '2,100 calories a day on average, target 2,200');
  assert.equal(row({ targetOf: day => (day > '2026-12-08' ? target : null) }).value, '2,100');
  assert.equal(HW.foodRow({ week, today: '2026-12-14', entries: entries.slice(0, 3) }), null, '3 days');
  assert.equal(HW.foodRow({ week, today: '2026-12-14', entries: [...entries.slice(0, 3), eat('2026-12-14', 2000), eat('2026-12-06', 2000)] }), null, 'days of other weeks');
});
test('at most four rows, and the card opens that week in the section it is about', () => {
  assert.equal(HW.cardHref(week, [{ key: 'workouts' }, { key: 'food' }]), 'history.html?view=workout&week=2026-12-07');
  assert.equal(HW.cardHref(week, [{ key: 'weight' }, { key: 'food' }]), 'history.html?view=nutrition&week=2026-12-07');
  assert.equal(HW.cardHref(week, [{ key: 'weight' }]), 'history.html?view=body&week=2026-12-07');
});
test('20 years of workouts: worked out in well under a second, and nothing it is given is changed', () => {
  const program = weekly('p1', '2006-12-18');
  const workouts = Array.from({ length: 7300 }, (unused, i) => free(W.addDays('2026-12-14', -i), [ex('flat-bench-press', [100 + i % 90, 8], [100, 8]), ex('leg-press', [200 + i % 70, 8])]));
  const weighIns = Array.from({ length: 7300 }, (unused, i) => ({ date: W.addDays('2026-12-14', -i), weight: 180 + i % 3, unit: 'lb' })).reverse();
  const before = JSON.stringify([program, workouts, weighIns]);
  const started = process.hrtime.bigint();
  assert.equal(line(workouts, program, '2026-12-14'), '1 of 5 this week · 1,044-week streak');
  assert.equal(rows({ workouts, program, weighIns }).length >= 2, true);
  const ms = Number(process.hrtime.bigint() - started) / 1e6;
  assert.ok(ms < 1000, `${ms} ms`);
  assert.equal(JSON.stringify([program, workouts, weighIns]), before);
});
test('one definition each: Progress, the coach and Home use the shared maths; home-week.js saves nothing', () => {
  const read = name => fs.readFileSync(path.join(root, name), 'utf8');
  assert.match(read('progress-workout-stats.js'), /W\.weekStreak\(workouts, day, W\.restWeeks\(/);
  assert.match(read('coach-ai-data.js'), /W\.weekCount\(/);
  assert.ok(!/setItem|localStorage|sessionStorage|fetch\(|putEntry|indexedDB/.test(read('home-week.js')));
  for (const page of ['index.html', 'history.html']) { const html = read(page); assert.ok(html.indexOf('"program.js"') < html.indexOf('"workout-storage.js"') || page === 'index.html'); assert.ok(html.includes('src="program.js"') && html.includes('src="weekly-sets.js"'), page); }
});

// ---------- Repeat ----------
test('a workout in progress is never replaced: Resume is offered, with no second choice', () => {
  const busy = flow.decideRepeat({ draft: { id: 'd' }, id: 'w1' });
  assert.deepEqual([busy.kind, busy.href, busy.label, busy.emptyHref], ['busy', 'workout.html', 'Resume workout', undefined]);
  assert.deepEqual(flow.decideRepeat({ id: 'a b&c' }), { kind: 'repeat', href: 'workout.html?repeat=a%20b%26c' });
});
test('the same exercises in order: the program\'s plan where it has one, that day\'s sets where it had a target, else its name alone', () => {
  let program = weekly();
  const [a, b] = program.days;
  program = P.addExercise(program, a.id, 'flat-bench-press', { step, sets: 3 });
  program = P.addExercise(program, b.id, 'flat-bench-press', { sets: 5 });
  const source = { ...free(TODAY, [ex('leg-press', [300, 10, { warmup: true }], [400, 8], [400, 7]), ex('flat-bench-press', [135, 8]), ex('lat-pulldown', [100, 8]), ex('gone', [1, 1]), ex('lat-pulldown', [90, 8])]), programId: 'p1', programDayId: b.id };
  Object.assign(source.exercises[0], { plannedSets: 3, repRange: [6, 10] });
  const before = JSON.stringify(source);
  const repeat = extra => flow.repeatItems({ source, program, plans: P, known: id => id !== 'gone', ...extra });
  const { items, left } = repeat();
  assert.equal(left, 1);
  assert.deepEqual(items.map(item => item.exerciseId), ['leg-press', 'flat-bench-press', 'lat-pulldown']);
  assert.deepEqual(items[0].targets, [[400, 8], [400, 7], [400, 7]].map(([weight, reps]) => ({ weight, unit: 'lb', reps })));
  assert.equal(items[1].plan.sets, 5, 'the day it was');
  assert.equal(repeat({ source: { ...source, programId: 'other' } }).items[1].plan.sets, 3, 'another program\'s day: the first that holds it');
  assert.deepEqual(items[2], { exerciseId: 'lat-pulldown' });
  assert.deepEqual(repeat({ program: null }).items[1], { exerciseId: 'flat-bench-press' });
  assert.deepEqual(repeat({ program: { id: 'p1', days: 'broken' } }).items[1], { exerciseId: 'flat-bench-press' });
  assert.equal(JSON.stringify(source), before);
  assert.ok(G.nextTargets({ workouts: [source], exerciseId: 'flat-bench-press', plan: items[1].plan, today: TODAY }).targets.length === 5);
  assert.equal(WHY.explainTarget(items[0], null).source, 'repeat');
  // Two sets done of three planned: the third target is a copy, so the words never say "the same sets".
  for (const words of [items[0].targetNote, WHY.explainTarget(items[0], null).rule]) assert.equal(words, 'From the workout you repeated.');
});
test('a repeat has no program day, so the program stays where it is, on weekdays and on your own schedule', () => {
  const program = weekly();
  const again = free(TODAY);
  const stand = (p, workouts) => JSON.stringify(P.agenda({ program: p, workouts, date: TODAY }));
  const flexible = P.newProgram({ ...P.defaults(), id: 'f', startDate: '2026-11-30', splitId: 'full-body-3', schedule: 'flexible' });
  for (const p of [program, flexible]) assert.equal(stand(p, [again]), stand(p, []));
  const logger = fs.readFileSync(path.join(root, 'workout.js'), 'utf8');
  const body = logger.slice(logger.indexOf('async function startRepeat'), logger.indexOf('// The question waiting on one exercise'));
  assert.ok(!/programDayId|programId|programDate/.test(body), 'startRepeat saves no program day');
});

console.log(`PASS: ${passed} Home week and Repeat tests (${process.env.TZ || 'this time zone'})`);
if (!process.env.U5_ZONE) for (const TZ of ['Pacific/Kiritimati', 'America/New_York', 'Pacific/Pago_Pago', 'Europe/London']) {
  const run = spawnSync(process.execPath, [__filename], { env: { ...process.env, TZ, U5_ZONE: '1' }, encoding: 'utf8' });
  assert.equal(run.status, 0, `${TZ}: ${run.stderr}`);
}
