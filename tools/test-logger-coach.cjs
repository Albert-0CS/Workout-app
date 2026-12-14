// Tests for the logger's run D2 (2026-12-09): the finished exercise's line built from its runs at one weight (the showcase
// review's item 3), the change from last time (P16), the tone at the end of a rest and its switch (logger-extras.js),
// the explaining coach's words ("Why this target", "Next time", workout-why.js) on real progression.js and coach.js
// decisions, the share card's words, and the Add exercise lists moved into workout-sheets.js (item 16).
// Run: node tools/test-logger-coach.cjs. Prints its own PASS line, and sets a failing exit code itself.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const window = {};
vm.runInNewContext(read('logger-extras.js'), { window });
const O = window.loggerOrder;
const RS = window.restSound;
const W = require(path.join(root, 'workout-why.js'));
const SH = require(path.join(root, 'workout-sheets.js'));
const G = require(path.join(root, 'progression.js'));
const C = require(path.join(root, 'coach.js'));
const p = value => JSON.parse(JSON.stringify(value)); // a sandbox object, made plain for comparing

let passed = 0;
const failures = [];
function test(name, run) {
  try {
    run();
    passed++;
  } catch (error) {
    failures.push(name + ': ' + error.message);
  }
}

const set = (weight, reps, extra = {}) => ({ weight, unit: 'lb', reps, rir: 1, ...extra });
const warm = (weight, reps) => ({ weight, unit: 'lb', reps, warmup: true });

// ---------- the finished exercise's line (item 3) ----------
test('sets all at one weight read as one run', () => {
  assert.equal(O.workingSummary([set(135, 10), set(135, 9), set(135, 8)]), '135 lb × 10, 9, 8');
});
test('sets at different weights read as their runs, as the chips do (the review\'s own case)', () => {
  assert.equal(O.workingSummary([set(150, 10), set(135, 9), set(135, 8)]), '150 lb × 10 · 135 lb × 9, 8');
  // and never at the top weight for every set, as before
  assert.ok(!O.workingSummary([set(150, 10), set(135, 9), set(135, 8)]).includes('@'));
});
test('a weight that comes back after another is its own run', () => {
  assert.equal(O.workingSummary([set(100, 8), set(110, 6), set(100, 8)]), '100 lb × 8 · 110 lb × 6 · 100 lb × 8');
});
test('bodyweight sets say Bodyweight on a bodyweight exercise only; an empty plate-loaded sled stays 0 lb (S8)', () => {
  const bw = (reps) => ({ weight: 0, unit: 'lb', reps, rir: 2 });
  assert.equal(O.workingSummary([bw(12), bw(10), bw(9)], true), 'Bodyweight × 12, 10, 9');
  assert.equal(O.workingSummary([bw(12), set(25, 8)], true), 'Bodyweight × 12 · 25 lb × 8');
  assert.equal(O.workingSummary([bw(12), bw(10)]), '0 lb × 12, 10');
  assert.equal(O.weightWords(0, 'kg', true), 'Bodyweight');
  assert.equal(O.weightWords(0, 'kg', false), '0 kg');
  assert.equal(W.targetsText([{ weight: 0, unit: 'lb', reps: 9 }], false), '0 lb × 9');
});
test('no weight in kg then lb is one run (review 2, C7)', () => {
  assert.equal(O.workingSummary([{ weight: 0, unit: 'kg', reps: 12 }, { weight: 0, unit: 'lb', reps: 10 }], true), 'Bodyweight × 12, 10');
});
test('warm-ups are left out, as before', () => {
  assert.equal(O.workingSummary([warm(95, 8), warm(115, 5), set(135, 10), set(135, 10)]), '135 lb × 10, 10');
});
test('only warm-ups are counted, nothing logged says so', () => {
  assert.equal(O.workingSummary([warm(95, 8), warm(115, 5)]), '2 warm-up sets');
  assert.equal(O.workingSummary([warm(95, 8)]), '1 warm-up set');
  assert.equal(O.workingSummary([]), 'No sets logged');
});
test('kg and lb at the same number are different runs', () => {
  assert.equal(O.workingSummary([set(60, 8), { weight: 60, unit: 'kg', reps: 8, rir: 1 }]), '60 lb × 8 · 60 kg × 8');
});
test('a chip\'s words are the same text', () => {
  const runs = O.setRuns([warm(95, 8), set(150, 10), set(135, 9), set(135, 8)]);
  assert.deepEqual(p(runs.map(O.runText)), ['95 lb × 8', '150 lb × 10', '135 lb × 9, 8']);
});

// ---------- the change from last time (P16) ----------
test('heavier top set: + the difference in today\'s unit', () => {
  assert.deepEqual(p(O.changeFromLast([set(140, 8), set(140, 8)], [set(135, 10), set(135, 9)])), { change: 'up', text: '+5 lb on your top set since last time' });
});
test('lighter top set: − the difference', () => {
  assert.deepEqual(p(O.changeFromLast([set(130, 8)], [set(135, 10)])), { change: 'down', text: '−5 lb on your top set since last time' });
});
test('same top weight: the reps on it', () => {
  assert.deepEqual(p(O.changeFromLast([set(135, 11), set(135, 9)], [set(135, 10), set(135, 10)])), { change: 'up', text: '+1 rep on your top set since last time' });
  assert.deepEqual(p(O.changeFromLast([set(135, 8)], [set(135, 10)])), { change: 'down', text: '−2 reps on your top set since last time' });
  assert.deepEqual(p(O.changeFromLast([set(135, 10)], [set(135, 10)])), { change: 'same', text: 'Same top set as last time' });
});
test('the top set is the heaviest, more reps winning a tie; warm-ups never count', () => {
  assert.deepEqual(p(O.topSet([warm(200, 3), set(150, 8), set(150, 10), set(140, 12)])), set(150, 10));
});
test('kg against lb is converted to today\'s unit, to 0.1', () => {
  assert.equal(O.changeFromLast([{ weight: 65, unit: 'kg', reps: 8 }], [set(135, 8)]).text, '+3.8 kg on your top set since last time');
});
test('bodyweight against bodyweight compares reps', () => {
  const bw = reps => ({ weight: 0, unit: 'lb', reps });
  assert.equal(O.changeFromLast([bw(12)], [bw(10)]).text, '+2 reps on your top set since last time');
});
test('no last time, or no working set today: nothing', () => {
  assert.equal(O.changeFromLast([set(135, 10)], null), null);
  assert.equal(O.changeFromLast([warm(95, 8)], [set(135, 10)]), null);
});

// ---------- the tone at the end of a rest ----------
const store = (initial = {}) => {
  const data = { ...initial };
  return { data, getItem: key => (key in data ? data[key] : null), setItem: (key, value) => { data[key] = String(value); }, removeItem: key => { delete data[key]; } };
};
test('the sound switch has its own new key, never one the app already saves', () => {
  assert.equal(RS.key, 'workout-optimizer:rest-sound');
  assert.ok(![window.restTimer.keys.timer, window.restTimer.keys.lengths].includes(RS.key));
  const storage = read('workout-storage.js');
  assert.ok(!storage.includes('rest-sound'), 'workout-storage.js knows nothing of it, so it is never in a backup');
});
test('the sound is on until switched off, and the switch is remembered', () => {
  const s = store();
  assert.equal(RS.readSoundOn(s), true);
  assert.equal(RS.saveSoundOn(s, false), true);
  assert.equal(s.data[RS.key], 'off');
  assert.equal(RS.readSoundOn(s), false);
  RS.saveSoundOn(s, true);
  assert.equal(RS.readSoundOn(s), true);
  assert.equal(RS.readSoundOn(store({ [RS.key]: 'junk' })), true);
});
test('storage that throws: on, and saving fails quietly', () => {
  const broken = { getItem() { throw new Error('blocked'); }, setItem() { throw new Error('full'); } };
  assert.equal(RS.readSoundOn(broken), true);
  assert.equal(RS.saveSoundOn(broken, false), false);
});
test('no Web Audio: no switch, and nothing plays or throws', () => {
  const none = RS.chime({});
  assert.equal(none.available, false);
  assert.equal(none.unlock(), false);
  assert.equal(none.play(), false);
  assert.equal(RS.chime(null).play(), false);
});
// A stand-in for AudioContext that records what is made.
function fakeAudio({ failOn } = {}) {
  const made = { contexts: 0, oscillators: [], resumed: 0, buffers: 0 };
  class FakeContext {
    constructor() {
      if (failOn === 'construct') throw new Error('no audio');
      made.contexts++;
      made.lastContext = this;
      this.state = 'suspended';
      this.currentTime = 10;
      this.destination = {};
    }
    resume() { made.resumed++; this.state = 'running'; return Promise.resolve(); }
    createBuffer() { made.buffers++; return {}; }
    createBufferSource() { return { connect() {}, start() {} }; }
    createOscillator() {
      if (failOn === 'oscillator') throw new Error('broken');
      const tone = { type: '', frequency: { value: 0 }, connect() {}, start(at) { tone.at = at; }, stop(at) { tone.until = at; } };
      made.oscillators.push(tone);
      return tone;
    }
    createGain() { return { gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {} }, connect() {} }; }
  }
  return { made, win: { AudioContext: FakeContext } };
}
test('the tone plays only after a tap has unlocked the audio', () => {
  const { made, win } = fakeAudio();
  const chime = RS.chime(win);
  assert.equal(chime.available, true);
  assert.equal(chime.play(), false, 'no tap yet: nothing to play on');
  assert.equal(chime.unlock(), true);
  assert.equal(made.contexts, 1);
  assert.equal(made.resumed, 1, 'a suspended context is woken by the tap');
  assert.equal(chime.play(), true);
  assert.deepEqual(made.oscillators.map(tone => tone.frequency.value), [880, 1318.5]);
  assert.ok(made.oscillators.every(tone => tone.until - tone.at < 0.5), 'each note is short');
  chime.unlock();
  assert.equal(made.contexts, 1, 'one context is kept');
});
test('webkitAudioContext works too, and a failing audio stays silent without throwing', () => {
  const { made, win } = fakeAudio();
  assert.equal(RS.chime({ webkitAudioContext: win.AudioContext }).unlock(), true);
  assert.equal(made.contexts, 1);
  assert.equal(RS.chime(fakeAudio({ failOn: 'construct' }).win).unlock(), false);
  const broken = RS.chime(fakeAudio({ failOn: 'oscillator' }).win);
  broken.unlock();
  assert.equal(broken.play(), false);
});

// ---------- "Why this target" on real decisions of progression.js ----------
const step5 = { value: 5, unit: 'lb' };
const plan = (extra = {}) => ({ repRange: [8, 12], sets: 3, step: step5, ...extra });
let n = 0;
const done = (date, sets, extra = {}) => ({ id: 'w' + (++n), date, finishedAt: date + 'T18:00:00.000Z', format: 2,
  exercises: [{ exerciseId: 'bench', plannedSets: sets.length, repRange: [8, 12], sets, ...extra }] });
const item = (result, thePlan, extra = {}) => ({ exerciseId: 'bench', plan: thePlan, plannedSets: thePlan.sets, repRange: thePlan.repRange,
  targets: result.targets.map(({ weight, unit, reps }) => ({ weight, unit, reps })), targetSource: 'rules', sets: [], ...extra });
const decide = (workouts, thePlan = plan(), today = '2026-12-09', more = {}) => G.nextTargets({ workouts, exerciseId: 'bench', plan: thePlan, today, ...more });

test('first time: nothing to build on, pick a weight in the range', () => {
  const result = decide([]);
  const why = W.explainTarget(item(result, plan()), result);
  assert.equal(why.source, 'rules');
  assert.match(why.rule, /First time/);
  assert.match(why.lines[0], /8–12 reps/);
  assert.equal(why.targets, 'You pick the weight · 3 sets of 8');
});
test('rule 1: every set at the top, so one step heavier and back to the bottom', () => {
  const result = decide([done('2026-12-05', [set(135, 12), set(135, 12), set(135, 12)])]);
  assert.equal(result.rule, 1);
  const why = W.explainTarget(item(result, plan()), result);
  assert.match(why.rule, /every set reached 12 reps/);
  assert.match(why.lines[0], /\+5 lb/);
  assert.match(why.lines[0], /start again at 8/);
  assert.equal(why.targets, '140 lb × 8, 8, 8');
});
test('rule 1 with no step (bodyweight): the target holds, with the two ways on', () => {
  const bw = plan({ step: null });
  const result = decide([done('2026-12-05', [0, 0, 0].map(() => ({ weight: 0, unit: 'lb', reps: 12, rir: 1 })))], bw);
  const why = W.explainTarget(item(result, bw), result, { bodyweight: true });
  assert.match(why.lines[0], /no weight to add/i);
  assert.equal(why.targets, 'Bodyweight × 12, 12, 12');
});
test('rule 2: a set under the range repeats last time, or goes a step lighter after a yes', () => {
  const under = [set(135, 9), set(135, 8), set(135, 6)];
  const repeat = decide([done('2026-12-05', under)]);
  assert.equal(repeat.rule, 2);
  assert.match(W.explainTarget(item(repeat, plan()), repeat).rule, /under 8 reps.*repeated/);
  const lowered = decide([done('2026-12-05', under, { lowerNext: true })]);
  const why = W.explainTarget(item(lowered, plan()), lowered);
  assert.match(why.rule, /you asked to lower/);
  assert.match(why.lines[0], /one step lighter \(5 lb\)/);
});
test('rules 3 to 5: one line a set, the rep added, held at 0 left, or held at the top', () => {
  const result = decide([done('2026-12-05', [set(135, 12), set(135, 10, { rir: 0 }), set(135, 9, { rir: 2 })])]);
  const why = W.explainTarget(item(result, plan()), result);
  assert.match(why.rule, /^Add a rep/);
  assert.deepEqual(why.lines, [
    'Set 1: already at 12, so it holds while the others catch up.',
    'Set 2: same as last time, as you had no reps left (10).',
    'Set 3: one more rep than last time (9 → 10).']);
});
test('a break: repeat, lighter or pick again, by how long', () => {
  const last = [done('2026-11-20', [set(135, 10), set(135, 10), set(135, 10)])];
  const repeat = decide(last, plan(), '2026-12-05');
  assert.match(W.explainTarget(item(repeat, plan()), repeat).rule, /Back after 15 days/);
  const lighter = decide(last, plan(), '2026-12-12');
  assert.match(W.explainTarget(item(lighter, plan()), lighter).lines[0], /10% lighter/);
  const restart = decide(last, plan(), '2027-01-05');
  assert.match(W.explainTarget(item(restart, plan()), restart).rule, /six weeks/);
});
test('a new rep range: reps start at its bottom', () => {
  const result = decide([done('2026-12-05', [set(135, 10), set(135, 10), set(135, 10)])], plan({ repRange: [6, 10] }));
  assert.equal(result.kind, 'new-range');
  assert.match(W.explainTarget(item(result, plan({ repRange: [6, 10] })), result).rule, /now 6–10 reps/);
});
test('the coach\'s target: its own reason and the rule\'s target beside it', () => {
  const result = decide([done('2026-12-05', [set(135, 10), set(135, 10), set(135, 10)])]);
  const coached = item(result, plan(), { targetSource: 'coach', coach: { changed: true, reason: 'Every set had 3 or more reps left, so up one step early: 140 lb.',
    ruleTargets: result.targets, coachTargets: [{ weight: 140, unit: 'lb', reps: 8 }] }, targets: [{ weight: 140, unit: 'lb', reps: 8 }] });
  const why = W.explainTarget(coached, result);
  assert.equal(why.source, 'coach');
  assert.match(why.lines[0], /up one step early/);
  assert.match(why.lines[1], /135 lb × 11, 11, 11/);
});
test('the rule\'s target chosen over the coach\'s says so', () => {
  const result = decide([done('2026-12-05', [set(135, 10), set(135, 10), set(135, 10)])]);
  const chosen = item(result, plan(), { targetSource: 'rule-chosen', coach: { changed: true, coachTargets: [{ weight: 140, unit: 'lb', reps: 8 }] } });
  assert.match(W.explainTarget(chosen, result).lines.at(-1), /you chose the rule's target/);
});
test('a back-off you chose', () => {
  const result = decide([done('2026-12-05', [set(135, 10), set(135, 10), set(135, 10)])]);
  assert.equal(W.explainTarget(item(result, plan(), { targetSource: 'back-off' }), result).source, 'back-off');
});
test('targets that no longer match the rules never get a made-up reason', () => {
  const result = decide([done('2026-12-05', [set(135, 10), set(135, 10), set(135, 10)])]);
  const changed = item(result, plan(), { targets: [{ weight: 200, unit: 'lb', reps: 5 }], targetNote: '' });
  const why = W.explainTarget(changed, result);
  assert.equal(why.source, 'started');
  assert.equal(W.explainTarget(changed, null).source, 'started');
});
test('an exercise with no plan has no target', () => {
  assert.equal(W.explainTarget({ exerciseId: 'curl', sets: [] }, null).source, 'none');
});

// ---------- the last three sessions ----------
test('the last three sessions, newest first, a typo workout left out, the one built on marked', () => {
  n = 0;
  const workouts = [done('2026-11-01', [set(125, 10)]), done('2026-11-08', [set(130, 10)]), done('2026-11-15', [warm(95, 8), set(135, 10), set(130, 9)]),
    done('2026-11-22', [set(400, 10)]), done('2026-11-29', [set(140, 9)])];
  const out = W.recentSessions(workouts, 'bench', { setAside: ['w4'], builtOn: 'w5', summary: O.workingSummary });
  assert.deepEqual(p(out), [
    { workoutId: 'w5', date: '2026-11-29', text: '140 lb × 9', warmups: 0, built: true },
    { workoutId: 'w3', date: '2026-11-15', text: '135 lb × 10 · 130 lb × 9', warmups: 1, built: false },
    { workoutId: 'w2', date: '2026-11-08', text: '130 lb × 10', warmups: 0, built: false }]);
  assert.deepEqual(W.recentSessions([], 'bench', { summary: O.workingSummary }), []);
});

// ---------- Next time ----------
const program = { id: 'p1', usualEffort: 1, exercises: { bench: { repRange: [8, 12], step: step5 } },
  days: [{ id: 'push', exercises: [{ exerciseId: 'bench', sets: 3 }] }] };
test('Next time: the rules\' next target for a program exercise, and the rule in words', () => {
  n = 0;
  const finished = { ...done('2026-12-09', [set(135, 12), set(135, 12), set(135, 12)]), programId: 'p1', programDayId: 'push' };
  const [next] = W.nextTime({ workout: finished, workouts: [finished], program, G });
  assert.equal(next.kind, 'target');
  assert.equal(next.targets, '140 lb × 8, 8, 8');
  assert.match(next.rule, /weight goes up/);
});
test('Next time: an exercise you added has no target; one no longer in the program says so', () => {
  const finished = { id: 'x', date: '2026-12-09', programId: 'p1', programDayId: 'push', exercises: [
    { exerciseId: 'curl', sets: [set(30, 10)] }, { exerciseId: 'fly', plannedSets: 3, repRange: [8, 12], sets: [set(30, 10)] }] };
  const out = W.nextTime({ workout: finished, workouts: [finished], program, G });
  assert.deepEqual(out.map(entry => entry.kind), ['free', 'left']);
  assert.deepEqual(W.nextTime({ workout: { ...finished, programId: 'other' }, workouts: [], program, G }).map(entry => entry.kind), ['free', 'left']);
});
test('Next time follows your typo answers, as the rules do', () => {
  n = 0;
  const before = done('2026-12-01', [set(135, 10), set(135, 10), set(135, 10)]);
  const finished = { ...done('2026-12-09', [set(1350, 10), set(1350, 10), set(1350, 10)]), programId: 'p1', programDayId: 'push' };
  const [aside] = W.nextTime({ workout: finished, workouts: [before, finished], program, G, answers: { setAside: [finished.id] } });
  assert.equal(aside.targets, '135 lb × 11, 11, 11');
});
test('Next time with the coach on shows the coach\'s changed target and reason', () => {
  n = 0;
  const easy = [set(135, 10, { rir: 4 }), set(135, 10, { rir: 4 }), set(135, 10, { rir: 4 })];
  const history = [done('2026-11-25', easy), done('2026-12-02', easy)];
  const finished = { ...done('2026-12-09', easy), programId: 'p1', programDayId: 'push' };
  const all = [...history, finished];
  const advice = C.advise({ workouts: all, exerciseId: 'bench', plan: W.planNextTime(program, finished, finished.exercises[0]) });
  const [next] = W.nextTime({ workout: finished, workouts: all, program, G, C });
  if (advice.changed && advice.reason) {
    assert.equal(next.source, 'coach');
    assert.ok(next.rule.includes(advice.reason));
  } else assert.equal(next.source, 'rules');
  // A coach that fails leaves the rule's target.
  const [fallback] = W.nextTime({ workout: finished, workouts: all, program, G, C: { advise() { throw new Error('x'); } } });
  assert.equal(fallback.source, 'rules');
});
test('planNextTime: the program\'s own range and step, the day\'s sets', () => {
  const finished = { programId: 'p1', programDayId: 'push' };
  assert.deepEqual(p(W.planNextTime(program, finished, { exerciseId: 'bench', plannedSets: 4 })), { repRange: [8, 12], sets: 3, step: step5, usualEffort: 1 });
  assert.equal(W.planNextTime(null, finished, { exerciseId: 'bench', plannedSets: 4 }), null);
});

// ---------- the fixes after the two reviews (2026-12-13) ----------
const addDays = (date, n) => new Date(Date.parse(date + 'T00:00:00Z') + n * 86400000).toISOString().slice(0, 10);
test('Next time on today\'s date: after 15 days it repeats, after 43 you pick the weight (review 2, S1)', () => {
  n = 0;
  const finished = { ...done('2026-12-09', [set(135, 12), set(135, 12), set(135, 12)]), programId: 'p1', programDayId: 'push' };
  const at = today => W.nextTime({ workout: finished, workouts: [finished], program, G, today })[0];
  assert.match(at('2026-12-09').short, /^\+5 lb/);
  const later = at(addDays('2026-12-09', 15));
  assert.match(later.rule, /Back after 15 days/);
  assert.equal(later.targets, '135 lb × 12, 12, 12');
  const restart = at(addDays('2026-12-09', 43));
  assert.match(restart.short, /Back after 43 days: you pick the weight/);
});
test('the "built on" mark only when the rules set today\'s target, never in the fallback or a restart (review 2, S2)', () => {
  n = 0;
  const last = done('2026-12-05', [set(135, 10), set(135, 10), set(135, 10)]);
  const result = decide([last]);
  const ok = item(result, plan());
  assert.equal(W.builtOnId(W.explainTarget(ok, result), result), last.id);
  const fallback = item(result, plan(), { targets: [{ weight: 200, unit: 'lb', reps: 5 }] });
  assert.equal(W.builtOnId(W.explainTarget(fallback, result), result), null);
  const restart = decide([last], plan(), '2027-01-30');
  assert.equal(W.builtOnId(W.explainTarget(item(restart, plan()), restart), restart), null);
});
test('a break\'s words follow its band and your answer (review 2, S3)', () => {
  n = 0;
  const under = [set(100, 9), set(100, 8), set(100, 6)];
  const lowered = decide([done('2026-11-20', under, { lowerNext: true })], plan(), '2026-12-05');
  assert.equal(lowered.break.band, '14-20');
  const why = ruleWordsOf(lowered);
  assert.ok(!/three weeks|10%/.test(why.rule + why.lines.join(' ')), why.rule + why.lines.join(' '));
  assert.match(why.lines[0], /One step lighter \(5 lb\), as you asked last time, with the same reps/);
  const lighter = decide([done('2026-11-20', [set(135, 10), set(135, 10), set(135, 10)])], plan(), '2026-12-15');
  assert.match(ruleWordsOf(lighter).lines[0], /About 10% lighter/);
  assert.match(ruleWordsOf(lighter).rule, /three weeks/);
  const newRange = decide([done('2026-11-20', [set(135, 10), set(135, 10), set(135, 10)])], plan({ repRange: [6, 10] }), '2026-12-05');
  assert.match(ruleWordsOf(newRange, plan({ repRange: [6, 10] })).lines[0], /reps from 6/);
});
function ruleWordsOf(result, thePlan = plan()) { return W.ruleWords(result, thePlan); }
test('Next time after a new program: found by exercise on any day that plans it (review 2, S4)', () => {
  n = 0;
  const finished = { ...done('2026-12-09', [set(135, 10), set(135, 10), set(135, 10)]), programId: 'old', programDayId: 'old-day' };
  const fresh = { ...program, id: 'new', days: [{ id: 'upper', exercises: [{ exerciseId: 'bench', sets: 4 }] }] };
  const [next] = W.nextTime({ workout: finished, workouts: [finished], program: fresh, G, today: '2026-12-09' });
  assert.equal(next.kind, 'target');
  assert.equal(next.targets, '135 lb × 11, 11, 11, 8', 'the new day\'s fourth set starts at the bottom, as the rules do');
});
test('Next time: no target when no day asks for it; the sets of the day that does (review 2, S5)', () => {
  n = 0;
  const finished = { ...done('2026-12-09', [set(135, 10), set(135, 10)]), programId: 'p1', programDayId: 'push' };
  const removed = { ...program, days: [{ id: 'push', exercises: [] }] };
  assert.equal(W.nextTime({ workout: finished, workouts: [finished], program: removed, G })[0].kind, 'left');
  const elsewhere = { ...program, days: [{ id: 'push', exercises: [] }, { id: 'pull', exercises: [{ exerciseId: 'bench', sets: 4 }] }] };
  assert.equal(W.planNextTime(elsewhere, finished, finished.exercises[0]).sets, 4);
});
test('a waiting typo question is said, in Why and Next time (review 2, S6)', () => {
  n = 0;
  const before = [done('2026-11-20', [set(135, 10), set(135, 10), set(135, 10)]), done('2026-11-27', [set(135, 10), set(135, 10), set(135, 10)])];
  const typo = { ...done('2026-12-09', [set(315, 8), set(315, 8), set(315, 8)]), programId: 'p1', programDayId: 'push' };
  const [next] = W.nextTime({ workout: typo, workouts: [...before, typo], program, G, today: '2026-12-09' });
  assert.match(next.lines.join(' '), /not built on yet.*315 lb was right/);
  const result = decide([...before, typo]);
  assert.match(W.explainTarget(item(result, plan()), result).lines.join(' '), /315 lb was right/);
});
test('the Next time card: only exercises with a target, a line for the rest, hidden when none (review 1, S3)', () => {
  const none = W.nextTimeCard([{ kind: 'free' }, { kind: 'free' }]);
  assert.equal(none.show, false);
  const mixed = W.nextTimeCard([{ kind: 'target', exerciseId: 'a' }, { kind: 'free' }, { kind: 'free' }, { kind: 'left' }]);
  assert.equal(mixed.show, true);
  assert.equal(mixed.items.length, 1);
  assert.equal(mixed.note, '2 exercises you added have no target. 1 exercise has no target now: no day of your program asks for it.');
});
test('short reasons for the cards (review 1, S4)', () => {
  n = 0;
  const words = r => W.ruleWords(r, plan()).short;
  assert.equal(words(decide([done('2026-12-05', [set(135, 12), set(135, 12), set(135, 12)])])), '+5 lb: every set reached 12');
  assert.equal(words(decide([done('2026-12-05', [set(135, 9), set(135, 8), set(135, 6)])])), 'Repeat: a set fell under 8');
  assert.equal(words(decide([done('2026-12-05', [set(150, 11), set(135, 11), set(135, 8, { rir: 0 })])])), 'One more rep per set; set 3 holds (no reps left)');
});
test('"newest" goes by finish time, as the rules do (review 2, C5)', () => {
  const longDraft = { id: 'a', date: '2026-12-03', finishedAt: '2026-12-09T18:00:00.000Z', exercises: [] };
  const middle = { id: 'b', date: '2026-12-05', finishedAt: '2026-12-05T18:00:00.000Z', exercises: [] };
  assert.equal(W.isNewest(middle, [longDraft, middle]), false);
  assert.equal(W.isNewest(longDraft, [longDraft, middle]), true);
});
test('an unrated set is "counted as no reps left" (review 2, C3); the coach\'s menu line only before a working set (C1)', () => {
  n = 0;
  const result = decide([done('2026-12-05', [set(135, 10, { rir: undefined }), set(135, 10, { rir: undefined }), set(135, 10, { rir: undefined })])], plan({ usualEffort: 0 }));
  assert.match(W.ruleWords(result, plan({ usualEffort: 0 })).lines[0], /counted as no reps left/);
  const coached = item(result, plan(), { targetSource: 'coach', coach: { changed: true, reason: 'x', ruleTargets: result.targets }, sets: [set(135, 10)] });
  assert.ok(!/⋯ menu/.test(W.explainTarget(coached, result).lines.join(' ')));
});
test('between units, under 1 lb (0.5 kg) is the same weight (review 2, C6)', () => {
  assert.equal(O.changeFromLast([set(225, 8)], [{ weight: 102, unit: 'kg', reps: 8 }]).text, 'Same top set as last time');
});
test('the tone wakes an interrupted context and asks for an ambient session (review 2, S9)', () => {
  const { made, win } = fakeAudio();
  win.navigator = { audioSession: { type: 'auto' } };
  const chime = RS.chime(win);
  chime.unlock();
  assert.equal(win.navigator.audioSession.type, 'ambient');
  // Locked, a call: Safari says 'interrupted'.
  const resumedBefore = made.resumed;
  made.lastContext.state = 'interrupted';
  assert.equal(chime.play(), true);
  assert.equal(made.resumed, resumedBefore + 1);
});

// ---------- the share card's words ----------
test('the share card: title, date, numbers, every exercise in runs, the bests first', () => {
  const workout = { name: 'Push A', exercises: [
    { exerciseId: 'bench', sets: [warm(95, 8), set(150, 10), set(135, 9), set(135, 8)] },
    { exerciseId: 'fly', sets: [set(30, 12)] }, { exerciseId: 'empty', sets: [] }] };
  const card = W.shareCard(workout, { name: id => id.toUpperCase(), bests: new Map([['bench', { exerciseIndex: 0, setIndex: 1 }]]),
    summary: O.workingSummary, duration: '52:10', dateText: 'Dec 9' });
  assert.equal(card.title, 'Push A');
  assert.deepEqual(p(card.stats), [{ value: '2', label: 'exercises' }, { value: '4', label: 'working sets' }, { value: '52:10', label: 'workout time' }]);
  assert.deepEqual(p(card.rows.map(row => [row.name, row.text, row.best])), [['BENCH', '150 lb × 10 · 135 lb × 9, 8', true], ['FLY', '30 lb × 12', false]]);
  assert.deepEqual(p(card.bests), [{ name: 'BENCH', text: '150 lb × 10' }]);
  const long = W.shareCard({ exercises: Array.from({ length: 9 }, (_, i) => ({ exerciseId: 'e' + i, sets: [set(10, 10)] })) },
    { name: id => id, summary: O.workingSummary });
  assert.equal(long.title, 'Workout');
  assert.equal(long.rows.length, 9, 'every row; the picture decides how many fit');
  assert.deepEqual(p(long.stats[2]), { value: '900 lb', label: 'lifted' });
});
test('the share card says weight lifted in your unit (review 1, M3)', () => {
  const kg = W.shareCard({ exercises: [{ exerciseId: 'squat', sets: [{ weight: 100, unit: 'kg', reps: 5 }, set(220.462, 5)] }] },
    { name: id => id, summary: O.workingSummary, unit: 'kg' });
  assert.deepEqual(p(kg.stats[2]), { value: '1,000 kg', label: 'lifted' });
});
const SM = require(path.join(root, 'workout-summary.js'));
const cardOf = (rows, bests) => ({ rows: Array.from({ length: rows }, (_, i) => ({ name: 'e' + i, text: 'x' })), bests: Array.from({ length: bests }, (_, i) => ({ name: 'b' + i, text: 'y' })) });
test('the share picture counts the rows it really draws (review 1, M1)', () => {
  const seven = SM.layout(cardOf(7, 2));
  assert.deepEqual([seven.rows, seven.more], [4, 3]);
  const twelve = SM.layout(cardOf(12, 0));
  assert.deepEqual([twelve.rows, twelve.more], [5, 7]);
  const six = SM.layout(cardOf(6, 2));
  assert.equal(six.rows + six.more, 6);
  assert.ok(six.more > 0, 'six with two bests do not all fit, and say so');
  assert.deepEqual([SM.layout(cardOf(3, 1)).rows, SM.layout(cardOf(3, 1)).more], [3, 0]);
  // Every drawn row and the "and N more" line stay above the mark at the foot.
  for (const plan of [seven, twelve, six]) assert.ok(plan.rowsTop + (plan.rows - 1) * 116 + 100 + (plan.more ? 44 : 0) <= SM.CARD.height - SM.CARD.pad - 70);
});
test('the new-bests box is 84 + 52 a line, two named then "and N more" inside it (review 1, M2)', () => {
  assert.deepEqual(p(SM.layout(cardOf(1, 1)).bests), { top: 438, height: 136, shown: 1, more: 0 });
  assert.deepEqual(p(SM.layout(cardOf(4, 4)).bests), { top: 438, height: 84 + 3 * 52, shown: 2, more: 2 });
  assert.equal(SM.layout(cardOf(4, 0)).bests, null);
});

// ---------- Add exercise's lists (moved out of workout.js, unchanged) ----------
const tag = (key, role) => ({ key, label: key, ...(role ? { muscleRole: role } : {}) });
const catalog = [
  { id: 'bench', name: 'Bench Press', tags: [tag('muscle-group:chest')] },
  { id: 'fly', name: 'Dumbbell Flyes', tags: [tag('muscle-group:chest')] },
  { id: 'dip', name: 'Parallel Bar Dip', tags: [tag('muscle-group:triceps'), tag('muscle-group:chest', 'secondary')] },
  { id: 'curl', name: 'Dumbbell Curl', tags: [tag('muscle-group:biceps')] },
  { id: 'squat', name: 'Back Squat', tags: [tag('muscle-group:quads')] },
];
const found = (exercise, query) => !query || exercise.name.toLowerCase().includes(query);
const lists = extra => SH.pickerLists({ catalog, query: '', inWorkout: new Set(), workouts: [], found, ...extra });
const titles = out => out.groups.map(group => [group.title, group.exercises.map(exercise => exercise.id)]);
test('the picker: recent exercises first, then the library, none already in the workout', () => {
  const workouts = [{ exercises: [{ exerciseId: 'curl' }] }, { exercises: [{ exerciseId: 'squat' }, { exerciseId: 'bench' }] }];
  assert.deepEqual(titles(lists({ workouts, inWorkout: new Set(['bench']) })), [['Recent exercises', ['squat', 'curl']], ['Exercise library', ['fly', 'dip']]]);
});
test('the picker: typed words list search results only, and say when nothing matches', () => {
  assert.deepEqual(titles(lists({ query: 'dumbbell', workouts: [{ exercises: [{ exerciseId: 'curl' }] }] })), [['Search results', ['fly', 'curl']]]);
  assert.equal(lists({ query: 'zzz' }).empty, 'No exercises match your search.');
  assert.equal(lists({ inWorkout: new Set(catalog.map(exercise => exercise.id)) }).empty, 'All library exercises are in this workout.');
});
test('the picker in a swap: the same main muscle first; from a stall, only those', () => {
  const fromTags = catalog[0].tags;
  assert.deepEqual(titles(lists({ swap: { fromId: 'bench', stall: false }, fromTags, inWorkout: new Set(['bench']) })),
    [['Same main muscle', ['fly']], ['Other exercises', ['dip', 'curl', 'squat']]]);
  assert.deepEqual(titles(lists({ swap: { fromId: 'bench', stall: true }, fromTags, inWorkout: new Set(['bench']) })), [['Same main muscle', ['fly']]]);
  assert.deepEqual(titles(lists({ swap: { fromId: 'curl', stall: true }, fromTags: [tag('muscle-group:calves')], inWorkout: new Set(['curl']) })),
    [['Exercise library', ['bench', 'fly', 'dip', 'squat']]]);
  assert.equal(lists({ swap: { fromId: 'bench', stall: false }, fromTags, query: 'zzz' }).empty, 'No exercises match your search.');
});

// ---------- the page loads its new files, before workout.js, with the CSP line ----------
test('workout.html loads the new files before workout.js and has the CSP and theme-color lines', () => {
  const html = read('workout.html');
  const at = name => html.indexOf('src="' + name + '"');
  for (const name of ['workout-why.js', 'workout-sheets.js', 'workout-summary.js']) assert.ok(at(name) > 0 && at(name) < at('workout.js'), name);
  assert.ok(at('logger-extras.js') < at('workout.js'));
  const csp = html.indexOf('http-equiv="Content-Security-Policy"');
  assert.ok(csp > 0 && csp < html.indexOf('<script'), 'the CSP line comes before any script');
  assert.match(html, /<meta name="theme-color" content="#[0-9a-f]{6}">/i);
  assert.ok(!/\sstyle="/.test(html) && !/<script>/.test(html), 'no inline style attribute or inline script');
});

if (failures.length) {
  console.error('FAIL: ' + failures.length + ' logger coach test(s)\n' + failures.join('\n'));
  process.exitCode = 1;
} else console.log('PASS: ' + passed + ' logger coach tests (item 3 summary line, change from last time, rest tone, Why this target, Next time, share card, picker lists)');
