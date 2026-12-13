// Tests for the one way to start a workout (start-flow.js) and the tab list (app-navigation.js), 2026-12-08.
// Run: node tools/test-start-flow.cjs
const assert = require('node:assert/strict');
const path = require('node:path');
const flow = require(path.join(__dirname, '..', 'start-flow.js'));
const nav = require(path.join(__dirname, '..', 'app-navigation.js'));
const plans = require(path.join(__dirname, '..', 'program.js'));

const passed = [];
const test = (name, run) => { run(); passed.push(name); };
// 2026-11-30 is a Monday. Full body 3x a week trains Monday, Wednesday and Friday by default.
const START = '2026-11-30';
const weekly = () => ({ ...plans.newProgram({ ...plans.defaults(), id: 'p1', startDate: START, splitId: 'full-body-3', weekdays: plans.defaultWeekdays(3) }) });
const flexible = () => ({ ...plans.newProgram({ ...plans.defaults(), id: 'p2', startDate: START, splitId: 'full-body-3', schedule: 'flexible' }) });
const draft = { id: 'd1', date: START, name: 'Workout', exercises: [] };

test('a workout in progress is resumed, whatever the program says', () => {
  for (const program of [null, weekly(), flexible()]) {
    const choice = flow.decide({ draft, program, workouts: [], date: START, plans });
    assert.deepEqual([choice.kind, choice.href], ['resume', 'workout.html']);
  }
});

test('no program: straight into an empty workout, the logger\'s quick start (no setup form)', () => {
  const choice = flow.decide({ program: null, workouts: [], date: START, plans });
  assert.deepEqual([choice.kind, choice.href], ['empty', 'workout.html?quick=1']);
  assert.equal(flow.EMPTY, 'workout.html?quick=1');
  // Without program.js (a page that hasn't loaded it) the same.
  assert.equal(flow.decide({ program: weekly(), date: START }).kind, 'empty');
});

test('a program day due today: the sheet, today\'s workout first and an empty workout second', () => {
  const program = weekly();
  const choice = flow.decide({ program, workouts: [], date: START, plans });
  const day = program.days.find(entry => entry.weekday === 1);
  assert.equal(choice.kind, 'choose');
  assert.equal(choice.label, `Start today's workout: ${day.name}`);
  assert.equal(choice.href, `workout.html?day=${day.id}&date=${START}&program=p1`);
  assert.deepEqual([choice.emptyHref, choice.emptyLabel], ['workout.html?quick=1', 'Start an empty workout']);
});

test('the href is the one Home has always built, for the logger\'s ?day= start', () => {
  const program = weekly();
  const agenda = plans.agenda({ program, workouts: [], date: START });
  assert.equal(flow.dayHref(program, agenda, agenda.open), `workout.html?day=${agenda.open.dayId}&date=${START}&program=p1`);
  const free = flexible();
  const turn = plans.agenda({ program: free, workouts: [], date: START });
  assert.equal(flow.dayHref(free, turn, turn.open), `workout.html?day=${turn.open.dayId}&program=p2&turn=0`);
  assert.equal(flow.dayHref({ id: 'a b' }, { schedule: 'weekly' }, { dayId: 'x&y', date: null }), 'workout.html?day=x%26y&program=a%20b');
});

test('a rest day or today\'s workout already done: straight into an empty workout', () => {
  const program = weekly();
  const agenda = plans.agenda({ program, workouts: [], date: START });
  const done = { id: 'w1', date: START, programId: 'p1', programDayId: agenda.open.dayId, programDate: START, exercises: [] };
  assert.equal(flow.decide({ program, workouts: [done], date: START, plans }).kind, 'empty', 'Monday, done');
  assert.equal(flow.decide({ program, workouts: [done], date: '2026-12-01', plans }).kind, 'empty', 'Tuesday is a rest day');
});

test('a missed workout and your own schedule say so in the first choice', () => {
  const program = weekly();
  const monday = program.days.find(entry => entry.weekday === 1);
  const missed = flow.decide({ program, workouts: [], date: '2026-12-01', plans });
  assert.deepEqual([missed.kind, missed.label, missed.missed, missed.href], ['choose', `Start your missed workout: ${monday.name}`, true, `workout.html?day=${monday.id}&date=${START}&program=p1`]);
  const next = flow.decide({ program: flexible(), workouts: [], date: START, plans });
  assert.equal(next.kind, 'choose');
  assert.match(next.label, /^Start your next workout: /);
  assert.match(next.href, /&turn=0$/);
});

test('a program that can\'t be read, or a rule that throws, never blocks a start', () => {
  assert.equal(flow.decide({ program: { days: 'broken' }, workouts: [], date: START, plans }).kind, 'empty');
  assert.equal(flow.decide({ program: weekly(), date: START, plans: { agenda: () => { throw new Error('boom'); } } }).kind, 'empty');
});

test('the tab list: Home, Nutrition, Progress, Program, Library; no Log; Progress is History', () => {
  assert.deepEqual(nav.destinations.map(([, label]) => label), ['Home', 'Nutrition', 'Progress', 'Program', 'Library']);
  assert.deepEqual(nav.destinations.map(([href]) => href), ['index.html', 'nutrition.html', 'history.html', 'program.html', 'library.html']);
  assert.ok(!nav.destinations.some(([href]) => href === 'workout.html'), 'the logger has no tab: "+" starts it');
  assert.equal(nav.startLabel, 'Start a workout');
});

test('the tab each page marks: History marks Progress, the logger none, a profile Library', () => {
  assert.equal(nav.currentTab('history.html'), 'history.html');
  assert.equal(nav.currentTab('index.html'), 'index.html');
  assert.equal(nav.currentTab('nutrition.html'), 'nutrition.html');
  assert.equal(nav.currentTab('workout.html'), null);
  assert.equal(nav.currentTab('about.html'), null);   // About marks no tab (2026-12-13, the lead's ruling)
  assert.equal(nav.currentTab('flat-bench-press.html'), 'library.html');
});

console.log(`PASS: ${passed.length} start flow and tab bar tests`);
