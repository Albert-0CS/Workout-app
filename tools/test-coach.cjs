// Tests for coach.js, the code coach. Run: node tools/test-coach.cjs
// The cases follow "Knowledge Base/8 Intelligence/Coach Table.md" and "Coach Limits.md".
const assert = require('node:assert/strict');
const path = require('node:path');
const C = require(path.join(__dirname, '..', 'coach.js'));
const G = require(path.join(__dirname, '..', 'progression.js'));

const EX = 'flat-bench-press';
let day = 0;
const passed = [];
const test = (name, run) => { day = 0; run(); passed.push(name); };

// "185x7@0" is weight x reps @ rating. Each workout is a day later than the one before.
function workout(sets, extra = {}) {
  const { range = [6, 8], place = 0, lowerNext, backedOff, gap = 1, id } = extra;
  day += gap;
  const date = new Date(Date.UTC(2026, 0, day)).toISOString().slice(0, 10);
  const exercises = Array.from({ length: place }, (_, i) => ({ exerciseId: 'filler-' + i, sets: [{ weight: 10, unit: 'lb', reps: 10, rir: 1 }] }));
  exercises.push({ exerciseId: EX, repRange: range, plannedSets: sets.length, sets: sets.map(text => {
    const [, weight, reps, rir] = text.match(/^([\d.]+)x(\d+)(?:@(\d))?$/);
    return { weight: Number(weight), unit: 'lb', reps: Number(reps), ...(rir === undefined ? {} : { rir: Number(rir) }) };
  }), ...(typeof lowerNext === 'boolean' ? { lowerNext } : {}), ...(backedOff ? { backedOff: true } : {}) });
  return { id: id ?? 'w' + day, format: 2, date, finishedAt: date + 'T18:00:00.000Z', exercises };
}
const many = (count, sets, extra) => Array.from({ length: count }, () => workout(sets, extra));
const plan = (range = [6, 8], step = 5, sets = 3) => ({ repRange: range, sets, step: step === null ? null : { value: step, unit: 'lb' } });
const advise = (workouts, p = plan(), answers = {}, today) => C.advise({ workouts, exerciseId: EX, plan: p, today, answers });
const show = targets => targets.map(t => `${t.weight}x${t.reps}`).join(' ');

test('Coach Table\'s worked example: Push A', () => {
  // Flat Bench Press: four sessions at 185 x 7 6 6, the last three all-out. Flat 3: a stall card.
  let r = advise([workout(['180x8@1', '180x8@1', '180x8@1']), workout(['185x7@1', '185x6@1', '185x6@1']), ...many(3, ['185x7@0', '185x6@0', '185x6@0'])]);
  assert.equal(r.row, 9);
  assert.equal(r.card.kind, 'stall');
  assert.deepEqual([show(r.card.plans.rule), show(r.card.plans.down), show(r.card.plans.backoff)], ['185x7 185x6 185x6', '180x8 180x8 180x8', '165x7 165x6 165x6']);
  assert.equal(r.card.pick, 'backoff', 'the pick is the back-off');
  assert.equal(r.card.close, null, 'a back-off pick is never a close call');
  assert.deepEqual([r.question.kind, show(r.question.backoff)], ['backoff', '165x7 165x6 165x6'], 'asked as a question');
  assert.deepEqual([r.plan, show(r.targets)], ['down', '180x8 180x8 180x8'], 'until you say Yes: all-out, so down, with the reps you did at 180');
  assert.match(r.reason, /all-out, so one step lighter: 180 lb/);

  // Incline DB Press: one rep up on the time before. Nothing flagged; the rule adds a rep where one was left.
  day = 0;
  r = advise([workout(['60x10@1', '60x9@1', '60x7@0'], { range: [8, 12] }), workout(['60x10@1', '60x9@1', '60x8@0'], { range: [8, 12] })], plan([8, 12]));
  assert.deepEqual([r.row, r.card, show(r.targets), r.changed, r.reason], [11, null, '60x11 60x10 60x8', false, null]);

  // Overhead Press: up from 95 to 100, set 3 one rep under for the first time. A short card, the pick is the rule.
  day = 0;
  const ohp = rating => advise([workout(['95x8@1', '95x8@1', '95x8@1']), workout(['100x7@1', '100x6@1', `100x5@${rating}`])]);
  r = ohp(1);
  assert.deepEqual([r.row, r.card.kind, r.card.pick, show(r.card.plans.down), r.card.close, r.changed], [8, 'short', 'rule', '95x8 95x8 95x8', null, false]);
  day = 0;
  assert.equal(ohp(0).card.close, 'all-out', 'sent only if set 3 had been rated 0');

  // Lateral Raise: up to 20 and back to 15, twice in six sessions. Hold at 15 and ask about 12-20.
  day = 0;
  const lat = (sets, extra) => workout(sets, { range: [12, 15], ...extra });
  r = advise([lat(['15x15@1', '15x15@1', '15x15@1']), lat(['20x11@0', '20x10@0', '20x10@0']), lat(['15x15@1', '15x15@1', '15x15@1']),
    lat(['20x11@0', '20x10@0', '20x10@0']), lat(['15x15@1', '15x15@1', '15x15@1'])], plan([12, 15]));
  assert.deepEqual([r.row, show(r.targets), r.question.kind, r.question.range], [7, '15x15 15x15 15x15', 'raise-range', [12, 20]]);
  assert.match(r.reason, /stays at 15 lb/);

  // Pec Deck Fly: every set at the top. The rule, 110 x 10.
  day = 0;
  r = advise([workout(['100x12@1', '100x12@1', '100x12@1'], { range: [10, 12] })], plan([10, 12], 10));
  assert.deepEqual([r.row, show(r.targets), r.question], [11, '110x10 110x10 110x10', null]);

  // Tricep Pushdowns: every set had 3 or more left, up from 80 x 10. An easy card, a close call.
  day = 0;
  r = advise([workout(['80x10@3', '80x10@3', '80x10@3'], { range: [10, 12] }), workout(['80x11@4', '80x11@3', '80x10@3'], { range: [10, 12] })], plan([10, 12]));
  assert.deepEqual([r.row, r.card.kind, r.card.pick, show(r.card.plans.rule), show(r.card.plans.up), r.card.close],
    [10, 'easy', 'up', '80x12 80x12 80x11', '85x10 85x10 85x10', 'lots left, barely']);
  assert.deepEqual([show(r.targets), r.changed], ['85x10 85x10 85x10', true]);
  assert.match(r.reason, /up one step early: 85 lb/);
});

test('rows 1 to 6: the rules and your answers decide', () => {
  assert.equal(advise([]).row, 1, 'first time');
  let r = advise([workout(['185x8@1', '185x7@1', '185x6@1'])], plan(), {}, '2026-01-25');
  assert.deepEqual([r.row, r.changed], [2, false], 'a break: the rules\' break check');
  day = 0;
  assert.equal(advise([workout(['185x8@1', '185x7@1', '185x6@1'])], plan([8, 12])).row, 3, 'a changed range');

  // Row 4: a Yes. With the coach on, the step down keeps the reps you last did at that weight (the owner's answer 4).
  day = 0;
  const yes = [workout(['225x8@1', '225x8@1', '225x8@1']), workout(['230x4@0', '230x4@0', '230x4@0'], { lowerNext: true })];
  r = advise(yes);
  assert.deepEqual([r.row, r.plan, show(r.targets), show(r.ruleTargets)], [4, 'down', '225x8 225x8 225x8', '225x6 225x6 225x6']);
  assert.match(r.reason, /as you asked: 225 lb/);
  // With nothing at that weight in the last six sessions, the bottom of the range: the same as the rule.
  day = 0;
  r = advise([workout(['230x4@0', '230x4@0', '230x4@0'], { lowerNext: true })]);
  assert.deepEqual([r.row, show(r.targets), r.changed, r.reason !== null], [4, '225x6 225x6 225x6', false, true]);

  // Row 5: a No repeats.
  day = 0;
  r = advise([workout(['225x8@1', '225x8@1', '225x8@1']), workout(['230x4@0', '230x4@0', '230x4@0'], { lowerNext: false })]);
  assert.deepEqual([r.row, show(r.targets), r.card], [5, '230x4 230x4 230x4', null]);

  // Row 6: late (two places later and fewer reps), or the first session back after 14 days.
  day = 0;
  r = advise([workout(['185x8@1', '185x8@1', '185x7@1']), workout(['185x6@0', '185x5@0', '185x5@0'], { place: 2 })]);
  assert.deepEqual([r.row, r.card], [6, null], 'late: no card, nothing lighter');
  day = 0;
  r = advise([workout(['185x6@0', '185x5@0', '185x5@0']), workout(['185x7@0', '185x6@0', '185x6@0'], { place: 2 })]);
  assert.notEqual(r.row, 6, 'later in the workout, but with more reps: not late');
  day = 0;
  r = advise([workout(['185x8@1', '185x8@1', '185x7@1']), workout(['185x6@0', '185x5@0', '185x5@0'], { gap: 15 })], plan(), {}, '2026-01-17');
  assert.equal(r.row, 6, 'the first session back');
});

test('row 8: a set under the range, and the short card', () => {
  const short = (lastSets, extra = {}) => { day = 0; return advise([workout(['95x8@1', '95x8@1', '95x8@1']), workout(lastSets, extra)]); };
  // Stopped early: every short set rated 2 or more. Same weight, one more rep.
  let r = short(['100x7@2', '100x6@2', '100x5@2']);
  assert.deepEqual([r.row, r.plan, show(r.targets), r.card], [8, 'rep', '100x8 100x7 100x6', null]);
  // Well under, first time: down. Missed by exactly two is a close call against the rule.
  r = short(['100x7@1', '100x6@1', '100x4@0']);
  assert.deepEqual([r.card.pick, show(r.targets), r.card.close], ['down', '95x8 95x8 95x8', 'missed by two']);
  assert.match(r.reason, /under 6 reps last time, so one step lighter: 95 lb/);
  r = short(['100x7', '100x6', '100x5']);
  assert.equal(r.card.kind, 'short', 'unrated short sets did not stop early: a card');
  day = 0;
  r = advise([workout(['95x9@1', '95x9@1', '95x9@1']), workout(['100x7@1', '100x6@1', '100x4@0'])]);
  assert.equal(show(r.targets), '95x8 95x8 95x8', 'the reps remembered at 95 are capped at the top');
  r = short(['100x7@1', '100x6@1', '100x3@0']);
  assert.deepEqual([r.card.pick, r.card.close], ['down', null], 'missed by three is not close');
  // Just under, again (the time before at this weight was under too): down, not close.
  day = 0;
  r = advise([workout(['95x8@1', '95x8@1', '95x8@1']), workout(['100x7@1', '100x6@1', '100x5@0']), workout(['100x7@1', '100x6@1', '100x5@0'])]);
  assert.deepEqual([r.card.pick, r.card.close], ['down', null]);
  // Nothing lighter, the first session under: the rule, no question yet.
  day = 0;
  r = advise([workout(['5x10@1', '5x10@1', '5x10@1'], { range: [8, 12] }), workout(['5x7@0', '5x7@0', '5x7@0'], { range: [8, 12] })], plan([8, 12]));
  assert.deepEqual([r.row, r.card, r.question], [8, null, null]);
  // Nothing lighter: the rule, and the second session running under, the swap question.
  day = 0;
  const light = s => workout(s, { range: [8, 12] });
  r = advise([light(['5x10@1', '5x10@1', '5x10@1']), light(['5x7@0', '5x7@0', '5x7@0']), light(['5x7@0', '5x6@0', '5x6@0'])], plan([8, 12]));
  assert.deepEqual([r.row, r.card, r.question.kind, r.question.why], [8, null, 'swap', 'under']);
  // Not now rests it four sessions.
  day = 0;
  r = advise([light(['5x10@1', '5x10@1', '5x10@1']), light(['5x7@0', '5x7@0', '5x7@0']), light(['5x7@0', '5x6@0', '5x6@0'])], plan([8, 12]), { declined: { swap: 'w3' } });
  assert.equal(r.question, null);
});

test('row 9: a stall, and the stall card', () => {
  const stalled = (n, sets, extra = {}) => { day = 0; return advise([workout(['180x8@1', '180x8@1', '180x8@1']), ...many(n, sets)], plan(), extra); };
  // Reps left: the rule, which already asks for the rep.
  assert.deepEqual([stalled(3, ['185x7@2', '185x6@1', '185x6@1']).row, stalled(3, ['185x7@2', '185x6@1', '185x6@1']).card], [9, null]);
  // Not rated at flat 2: the rule.
  assert.equal(stalled(3, ['185x7', '185x6', '185x6']).card, null);
  // Not rated from flat 3: a card, without down.
  let r = stalled(4, ['185x7', '185x6', '185x6']);
  assert.deepEqual([r.card.kind, 'down' in r.card.plans, r.card.pick], ['stall', false, 'backoff']);
  // Hard at flat 2: rule and down, no back-off. Exactly one set rated 1, the rest 0: nearly all-out, a close call.
  r = stalled(3, ['185x7@1', '185x6@0', '185x6@0']);
  assert.deepEqual([r.card.pick, Object.keys(r.card.plans).sort().join(), r.card.close], ['rule', 'down,rule', 'nearly all-out']);
  r = stalled(3, ['185x7@1', '185x6@1', '185x6@0']);
  assert.deepEqual([r.card.pick, r.card.close], ['rule', null], 'two sets at 1 is not nearly all-out');
  // All-out at flat 2: down.
  r = stalled(3, ['185x7@0', '185x6@0', '185x6@0']);
  assert.deepEqual([r.card.pick, show(r.targets)], ['down', '180x8 180x8 180x8']);
  // A recent accepted back-off: no back-off on the card, and the swap question instead.
  day = 0;
  r = advise([workout(['185x7@0', '185x6@0', '185x6@0']), workout(['165x7@1', '165x6@1', '165x6@1'], { backedOff: true }), ...many(4, ['165x7@0', '165x6@0', '165x6@0'])]);
  assert.deepEqual([r.card.plans.backoff, r.question?.kind, r.question?.why], [undefined, 'swap', 'again']);
  // Nothing lighter at flat 3: the rule and the swap question.
  day = 0;
  r = advise([workout(['5x10@1', '5x10@1', '5x10@1'], { range: [8, 12] }), ...many(4, ['5x9@0', '5x9@0', '5x8@0'], { range: [8, 12] })], plan([8, 12]));
  assert.deepEqual([r.row, r.card, r.question.kind, r.question.why], [9, null, 'swap', 'flat']);
});

test('row 10: easy, and the easy card', () => {
  const easy = (before, last, range = [10, 12]) => { day = 0; return advise([workout(before, { range }), workout(last, { range })], plan(range)); };
  // Some left, exactly one set at 2: the rule, a close call against up.
  let r = easy(['80x10@2', '80x10@2', '80x10@2'], ['80x11@3', '80x11@2', '80x10@3']);
  assert.deepEqual([r.card.pick, r.card.close, r.changed], ['rule', 'one set at 2', false]);
  // Lots left with every set at 4+: up, not close.
  r = easy(['80x10@3', '80x10@3', '80x10@3'], ['80x11@4', '80x11@4', '80x10@4']);
  assert.deepEqual([r.card.pick, r.card.close], ['up', null]);
  // No easy card: a step over 10% of the weight, a rating under 2, an unrated set, or no rep gained.
  assert.equal(easy(['40x10@3', '40x10@3', '40x10@3'], ['40x11@4', '40x11@4', '40x10@4']).card, null, '5 lb on 40 lb is a big step');
  assert.equal(easy(['80x10@3', '80x10@3', '80x10@3'], ['80x11@4', '80x11@1', '80x10@4']).card, null);
  assert.equal(easy(['80x10@3', '80x10@3', '80x10@3'], ['80x11@4', '80x11', '80x10@4']).card, null);
  assert.equal(easy(['80x11@3', '80x11@3', '80x10@3'], ['80x11@4', '80x11@4', '80x10@4']).card, null, 'no rep gained');
  assert.equal(easy(['80x10@3', '80x10@3', '80x10@3'], ['80x12@1', '80x11@3', '80x11@3']).card, null, 'a set rated 1, even with reps to spare');
  r = easy(['80x10@3', '80x10@3', '80x10@3'], ['80x11@2', '80x11@2', '80x10@3']);
  assert.deepEqual([r.card.pick, r.card.close], ['rule', null], 'two sets at 2 is not a close call');
});

test('row 7 and 11: the bounce, and a wider range after a big step', () => {
  const lat = (sets, extra) => workout(sets, { range: [12, 15], ...extra });
  const bounce = () => [lat(['15x15@1', '15x15@1', '15x15@1']), lat(['20x11@0', '20x10@0', '20x10@0']), lat(['15x15@1', '15x15@1', '15x15@1']),
    lat(['20x11@0', '20x10@0', '20x10@0'])];
  // Held for the session that set it off and two more, then the jump stands.
  const after = held => { day = 0; return advise([...bounce(), ...many(held, ['15x15@1', '15x15@1', '15x15@1'], { range: [12, 15] })], plan([12, 15])); };
  assert.deepEqual([after(1).plan, after(2).plan, after(3).plan], ['same', 'same', 'rule']);
  assert.equal(after(3).question.kind, 'raise-range', 'still asked');
  // Not now rests it.
  day = 0;
  const declined = advise([...bounce(), lat(['15x15@1', '15x15@1', '15x15@1'], { id: 'last' })], plan([12, 15]), { declined: { 'raise-range': 'last' } });
  assert.deepEqual([declined.question, declined.plan], [null, 'rule']);
  // Up and back down with no set under the range is no bounce.
  day = 0;
  const noBounce = advise([lat(['15x15@1', '15x15@1', '15x15@1']), lat(['20x12@0', '20x12@0', '20x12@0']), lat(['15x15@1', '15x15@1', '15x15@1']),
    lat(['20x12@0', '20x12@0', '20x12@0']), lat(['15x15@1', '15x15@1', '15x15@1'])], plan([12, 15]));
  assert.equal(noBounce.row, 11);
  // A big step at the top: ask first. 15 lb on 45 lb.
  day = 0;
  const r = advise([workout(['45x12@1', '45x12@1', '45x12@1'], { range: [10, 12] })], plan([10, 12], 15));
  assert.deepEqual([r.row, r.question.kind, r.question.why, r.question.range], [11, 'raise-range', 'big-step', [10, 17]], 'a top above 10 widens by 5');
});

test('review pass 1: bounces, the flat count, a repeat stall and a bodyweight range', () => {
  // A bounce is counted on the set that went up: a lighter set falling short doesn't make one.
  const pair = (a, b) => workout([a, b], { range: [6, 8] });
  let r = advise([pair('100x8@1', '80x8@1'), pair('105x8@1', '80x5@0'), pair('100x8@1', '80x8@1'), pair('105x8@1', '80x5@0'), pair('100x8@1', '80x8@1')], plan([6, 8], 5, 2));
  assert.notEqual(r.row, 7);
  // A late session in the middle isn't a bounce.
  day = 0;
  const top = extra => workout(['100x8@1', '100x8@1', '100x8@1'], extra);
  const short = extra => workout(['105x5@0', '105x5@0', '105x5@0'], extra);
  r = advise([top(), short({ place: 3 }), top(), short(), top()]);
  assert.equal(r.row, 11, 'one bounce, the other was late');
  // The hold counts its bounces from the first session held: one leaving the window during the hold doesn't end it.
  day = 0;
  r = advise([top(), short(), top(), top(), short(), top(), top()]);
  assert.deepEqual([r.row, r.plan], [7, 'same'], 'the second session of the hold still holds');
  // Review pass 2: once the hold has run out, a bounce from before it no longer asks.
  day = 0;
  r = advise([top(), short(), top(), short(), ...Array.from({ length: 6 }, () => top())]);
  assert.deepEqual([r.row, r.question], [11, null], 'six sessions at the top since: no bounce left to ask about');
  // A bounce is judged set by set: one set going up and back, with another set at a heavier weight throughout.
  day = 0;
  r = advise([pair('100x8@1', '80x8@1'), pair('100x8@1', '85x5@0'), pair('100x8@1', '80x8@1'), pair('100x8@1', '85x5@0'), pair('100x8@1', '80x8@1')], plan([6, 8], 5, 2));
  assert.deepEqual([r.row, r.facts.bounce], [7, 2]);
  // Up a step and short, then staying there and making it, is progress, not a bounce: a bounce comes back down.
  day = 0;
  const at = (weight, reps) => workout([`${weight}x${reps}@1`, `${weight}x${reps}@1`, `${weight}x${reps}@1`]);
  r = advise([at(100, 8), at(105, 5), at(105, 8), at(110, 5), at(110, 8)]);
  assert.equal(r.facts.bounce, 0);
  // A first session back restarts the flat count: it isn't flat itself, the ones after it can be.
  day = 0;
  r = advise([workout(['100x8@1', '100x8@1', '100x8@1']), workout(['100x7@0', '100x7@0', '100x7@0'], { gap: 15 }), workout(['100x7@0', '100x7@0', '100x7@0'])]);
  assert.deepEqual([r.row, r.facts.flat, r.card], [11, 1, null]);
  // A second stall soon after a back-off you accepted asks about a swap where the back-off would have been: at flat 2
  // too, when the exercise came off this weight once in the last ten sessions.
  day = 0;
  const at185 = () => workout(['185x7@0', '185x6@0', '185x6@0']);
  r = advise([at185(), workout(['165x7@1', '165x6@1', '165x6@1'], { backedOff: true }), at185(), at185(), at185()]);
  assert.deepEqual([r.facts.flat, r.card.plans.backoff, r.question?.kind, r.question?.why], [2, undefined, 'swap', 'again']);
  // A bodyweight exercise with every set at the top: ask about a wider range.
  day = 0;
  r = advise([workout(['0x12@2', '0x12@2', '0x12@1'], { range: [8, 12] })], plan([8, 12], null));
  assert.deepEqual([r.row, r.question.kind, r.question.why, r.question.range], [11, 'raise-range', 'bodyweight', [8, 17]]);
});

test('a wider range stays within the supported rep range', () => {
  const capped = top => {
    const range = [8, top];
    return advise([workout(Array(3).fill(`0x${top}@1`), { range })], plan(range, null));
  };
  const max = G.settings.mostReps;
  assert.deepEqual(capped(max - 1).question.range, [8, max]);
  assert.equal(capped(max).question, null);
});

test('the limits hold on every plan the coach builds', () => {
  const last = { sets: [{ weight: 100, unit: 'lb', reps: 8 }, { weight: 100, unit: 'lb', reps: 6 }] };
  const p = G.helpers.readPlan(plan([6, 8], 5, 2));
  const ok = (targets, name = 'rule', easy = false) => C.withinLimits(targets.map(([weight, reps]) => ({ weight, unit: 'lb', reps })), name, last, p, easy);
  assert.equal(ok([[100, 8], [100, 7]]), true);
  assert.equal(ok([[100, 8], [100, 8]]), false, 'two more reps on the second set');
  assert.equal(ok([[100, 8]]), false, 'exactly the planned number of sets');
  assert.equal(ok([[110, 6], [100, 7]]), false, 'never more than one step above');
  assert.equal(ok([[105, 7], [100, 7]], 'down'), false, 'heavier: reps at the bottom');
  assert.equal(ok([[100, 10], [100, 7]]), false, 'at the same weight, at most one more rep');
  assert.equal(ok([[105, 6], [100, 7]]), true, 'one step up at the bottom, on the rule');
  assert.equal(ok([[102, 6], [100, 7]]), false, 'whole steps from a logged weight');
  assert.equal(ok([[105, 6], [105, 6]], 'up'), false, 'an early step up only on an easy card');
  assert.equal(ok([[105, 6], [105, 6]], 'up', true), true);
  assert.equal(ok([[90, 8], [90, 6]], 'backoff'), true);
  assert.equal(ok([[90, 8], [100, 7]], 'down'), false, 'down is one step at most');
  assert.equal(ok([[95, 8], [100, 7]], 'down'), true);
  assert.equal(C.withinLimits([{ weight: 95, unit: 'kg', reps: 8 }, { weight: 100, unit: 'lb', reps: 7 }], 'down', last, p), false, 'the same unit');
  assert.equal(ok([[90, 9], [90, 7]], 'backoff'), false, 'a back-off keeps last session\'s reps');
  // Every plan on every card in the examples above passes, which the cards check as they are built.
  day = 0;
  const r = advise([workout(['180x8@1', '180x8@1', '180x8@1']), ...many(4, ['185x7@0', '185x6@0', '185x6@0'])]);
  const lastSession = G.sessions({ workouts: [], exerciseId: EX, plan: plan() });
  assert.deepEqual(lastSession.sessions, []);
  for (const [name, targets] of Object.entries(r.card.plans)) assert.equal(targets.length, 3, name);
});

test('every sentence is plain text, and a back-off is shown as a weight', () => {
  const targets = [{ weight: 165, unit: 'lb', reps: 7 }, { weight: 165, unit: 'lb', reps: 6 }];
  const all = [C.lines.lowerYes(targets), C.lines.hold(targets), C.lines.stoppedEarly(), C.lines.shortDown(targets, { bottom: 6 }),
    C.lines.stallDown(targets, { falling: true }), C.lines.stallDown(targets, { falling: false, flat: 3 }), C.lines.easyUp(targets), C.lines.useRule(targets),
    C.lines.raiseRange('<b>Bench</b>', [6, 10]), C.lines.raiseRangeBigStep('Bench', [6, 10]), C.lines.swapUnder('Bench'), C.lines.swapFlat('Bench'), C.lines.swapAgain('Bench')];
  for (const line of all) {
    assert.equal(typeof line, 'string');
    assert.ok(!/%/.test(line), 'no percentage: ' + line);
  }
  assert.match(C.lines.useRule(targets), /165 lb × 7 · 165 lb × 6/);
  assert.ok(C.lines.raiseRange('<b>Bench</b>', [6, 10]).includes('<b>'), 'a name is passed through as text; the page sets it with textContent');
});

test('the coach builds nothing from no workouts, and reads only what it is given', () => {
  const r = advise([]);
  assert.deepEqual([r.row, r.card, r.question, r.changed], [1, null, null, false]);
  // coach.js has no storage or page access.
  const source = require('node:fs').readFileSync(path.join(__dirname, '..', 'coach.js'), 'utf8');
  assert.ok(!/localStorage|document\.|sessionStorage|fetch\(|XMLHttpRequest|workoutStorage/.test(source), 'no storage, page or network access');
  // No card is built from sample data: the sample workouts live only in home.js, and Home never loads or calls the
  // coach. Only the logger does, on the workouts it reads from workoutStorage.
  const read = name => require('node:fs').readFileSync(path.join(__dirname, '..', name), 'utf8');
  for (const name of ['home.js', 'home-data.js', 'index.html']) assert.ok(!/workoutCoach|coach\.js|\.advise\(/.test(read(name)), name + ' never runs the coach');
  assert.ok(/sampleWorkouts/.test(read('home.js')) && !/sampleWorkouts|preview=sample/.test(read('workout.js')), 'the logger has no sample data');
  // It hands the coach the stored workouts (history defaults to them; a wider range only relabels their range).
  const logger = read('workout.js');
  assert.ok(/C\.advise\(\{ workouts: history,/.test(logger) && /coachFields\(fields, exerciseId, plan, date, answers, history = workouts\)/.test(logger) &&
    /const widenHistory = \(exerciseId, from, to\) => workouts\.map/.test(logger) && /workouts = workoutStorage\.readWorkouts\(\)/.test(logger), 'the logger hands the coach the stored workouts');
  // The switch moved from Home to the Program page on 2026-12-03 (the owner's direction): Home has none, and a new
  // program writes the setup answer only after the program itself is saved.
  for (const name of ['home.js', 'home-data.js', 'index.html']) assert.ok(!/setCoach|data-coach/.test(read(name)), name + ' has no coach switch');
  const setup = read('program-setup.js');
  assert.ok(setup.indexOf('await storage.saveProgramAndUnit(') < setup.indexOf('storage.setCoach(state.coach)'), 'setup writes the coach answer after the program is saved');
});

console.log(`PASS: coach, ${passed.length} tests.`);
