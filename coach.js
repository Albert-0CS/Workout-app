// The coach's table: the code coach (built 2026-11-28). Spec: "Knowledge Base/8 Intelligence/Coach Table.md" and
// "Coach Limits.md" in the vault one level up. No model is called here. Close calls are marked and logged; since
// 2026-12-17 a saved pick of the AI coach may settle one (advise, closePick), from the same plans and limits.
// Pure like progression.js: it reads no storage, touches no page and changes nothing it is given. It reads history
// only through progression.js (sessions, nextTargets, stall), so the two can never disagree about what happened.
// Tests: node tools/test-coach.cjs
(function (root) {
  'use strict';
  const G = typeof module === 'object' && module.exports ? require('./progression.js') : root.workoutProgression;
  const { sameWeight, hasLighter, tidy, dayNumber, readPlan, slack } = G.helpers;

  // Every judgment number is here, under one version saved with each log record.
  const settings = {
    version: 1,
    backDays: 14,          // a session after this many days away is "the first back" (row 6)
    latePlaces: 2,         // "late": two or more places later in the workout than the time before, with reps lost
    bounceWindow: 6,       // sessions looked at for a bounce
    bounceAt: 2,           // bounces that make row 7
    holdSessions: 3,       // row 7 holds the lower weight for the session that set it off and two more
    downMemory: 6,         // a step down remembers your reps at that weight from this many sessions
    stallAt: 2,            // flat sessions that make a stall card
    backoffAt: 3,          // flat sessions from which a back-off is offered
    downBackoffSteps: 2,   // from backoffAt, down is offered only when the back-off is at least this many steps
    repeatWindow: 10,      // sessions within which an accepted back-off means "ask about a swap instead"
    restSessions: 4,       // a declined suggestion rests this many sessions
    easyRating: 2,         // every set rated at least this for an easy card
    lotsRating: 3,         // every set rated at least this for "lots left"
    stepShare: 0.1,        // a step above this share of the weight is a big step, and rules out an early step up
    widenSmall: 2,         // a wider range: the top goes up by 2 when it is widenAt or less, by 5 above
    widenLarge: 5,
    widenAt: 10,
  };

  // ---------- small pieces ----------
  const strip = target => ({ weight: target.weight, unit: target.unit, reps: target.reps });
  const total = session => session.sets.reduce((sum, set) => sum + set.reps, 0);
  const heaviest = session => session.sets.reduce((most, set) => Math.max(most, set.weight), 0);
  const near = (a, b) => Math.abs(a - b) <= G.settings.weightTolerance + slack;
  // Every counted set of `session` at the same weight as in `other`.
  const atWeight = (session, other) => session.sets.length > 0 && session.sets.every((set, i) => other.sets[i] && sameWeight(set, other.sets[i]));
  const samePlan = (a, b) => Boolean(a && b) && a.length === b.length &&
    a.every((target, i) => target.weight === b[i].weight && target.unit === b[i].unit && target.reps === b[i].reps);
  const rated = set => Number.isInteger(set.rir);

  // ---------- the facts (Coach Table, "What the app notices") ----------
  // Whether list[k] was late (two or more places later than the session before it, with reps lost) or the first back
  // (14 days or more after it). Such a session counts toward neither a stall nor a bounce (row 6).
  function lateOrBack(list, k) {
    const [session, before] = [list[k], list[k + 1]];
    if (!session || !before) return false;
    return (session.place >= before.place + settings.latePlaces && total(session) < total(before)) ||
      dayNumber(session.date) - dayNumber(before.date) >= settings.backDays;
  }
  // Up one step, a set under the range at that higher weight, back down: counted in the bounceWindow sessions
  // starting at list[from]. A late or first-back session in the middle doesn't count.
  function bounces(list, from, step) {
    const window = list.slice(from, from + settings.bounceWindow);
    let count = 0;
    // Judged set by set, so a set at another weight from the others can bounce on its own. One per session at most.
    for (let k = 1; k + 1 < window.length; k++) {
      const [newer, mid, older] = [window[k - 1], window[k], window[k + 1]];
      if (!step || lateOrBack(list, from + k)) continue;
      if (mid.sets.some((set, i) => older.sets[i] && newer.sets[i] && near(set.weight, older.sets[i].weight + step.value) &&
        set.reps < mid.bottom && near(newer.sets[i].weight, older.sets[i].weight))) count++;
    }
    return count;
  }

  // list: the sessions the rules build on, newest first. plan: read. flat: from progression.js stall().
  function factsOf(list, plan, flatCount) {
    // The flat count starts again after a late or first-back session (Coach Table, "What starts the flat count again").
    const restart = list.findIndex((session, k) => k > 0 && lateOrBack(list, k));
    // The late or first-back session isn't flat itself; the ones after it can be, against it.
    const flat = restart > 0 ? Math.min(flatCount, restart) : flatCount;
    const [last, before] = list;
    const counted = last.sets.slice(0, plan.sets);
    const step = plan.step;
    const short = counted.filter(set => set.reps < plan.bottom);
    const earlier = list.slice(1).find(session => atWeight(last, session)) ?? null;
    const under = short.length ? {
      just: short.every(set => plan.bottom - set.reps === 1),
      worst: Math.max(...short.map(set => plan.bottom - set.reps)),
      first: !earlier || !earlier.sets.slice(0, plan.sets).some(set => set.reps < plan.bottom),
      allOut: short.every(set => set.rir === 0),
      stoppedEarly: short.every(set => rated(set) && set.rir >= 2),
      again: Boolean(before) && before.sets.slice(0, plan.sets).some(set => set.reps < before.bottom),
    } : null;
    const late = Boolean(before) && last.place >= before.place + settings.latePlaces && total(last) < total(before);
    const back = Boolean(before) && dayNumber(last.date) - dayNumber(before.date) >= settings.backDays;
    const bodyweightTop = !step && counted.length >= plan.sets && counted.every(set => set.reps >= plan.top);
    const steady = (a, b) => Boolean(a && b) && atWeight(a, b);
    const falling = list.length >= 3 && steady(list[0], list[1]) && steady(list[1], list[2]) &&
      total(list[0]) < total(list[1]) && total(list[1]) < total(list[2]);
    const fellOnce = !falling && steady(list[0], list[1]) && total(list[0]) < total(list[1]);
    const underTop = counted.filter(set => set.reps < plan.top);
    const ratedUnderTop = underTop.filter(rated);
    const effort = !ratedUnderTop.length ? 'not-rated' : ratedUnderTop.every(set => set.rir === 0) ? 'all-out'
      : ratedUnderTop.some(set => set.rir >= 2) ? 'reps-left' : 'hard';
    const nothingLighter = !counted.some(set => hasLighter(set, step));
    const bounce = bounces(list, 0, step);
    const bigStep = Boolean(step) && counted.some(set => set.weight > 0 && step.value > settings.stepShare * set.weight + slack);
    const smallStep = Boolean(step) && counted.every(set => set.weight > 0 && step.value <= settings.stepShare * set.weight + slack);
    const gained = earlier ? total(last) > total(earlier) : true;   // or the first session at this weight
    const easy = counted.length >= plan.sets && counted.every(rated) && !short.length &&
      counted.every(set => set.rir >= settings.easyRating && set.reps + set.rir >= plan.top + 1) &&
      !counted.every(set => set.reps >= plan.top) && gained && !late && !back && bounce === 0 && smallStep
      ? (counted.every(set => set.rir >= settings.lotsRating) ? 'lots' : 'some') : null;
    return { under, late, back, flat, falling, fellOnce, effort, nothingLighter, bounce, easy, bigStep, bodyweightTop };
  }

  // ---------- the plans (Coach Limits, "The plans") ----------
  // Each is a full list of targets { weight, unit, reps }, or null when it can't be made.
  function plansOf(list, plan, rules, backoff) {
    const last = list[0];
    const step = plan.step;
    const counted = last.sets.slice(0, plan.sets);
    // A planned set with no match starts at the weight of the set before it, as in the rules.
    const fill = targets => {
      while (targets.length < plan.sets) {
        const prior = targets[targets.length - 1];
        targets.push({ weight: prior.weight, unit: prior.unit, reps: plan.bottom });
      }
      return targets;
    };
    const keep = set => ({ weight: set.weight, unit: set.unit, reps: set.reps });
    const plans = { rule: rules.targets.map(strip) };
    plans.same = fill(counted.map(keep));
    plans.rep = fill(counted.map(set => ({ ...keep(set), reps: set.reps < plan.top ? set.reps + 1 : set.reps })));
    // One step lighter. Reps are what that set last did at that weight within the last downMemory sessions,
    // otherwise the bottom of the range, never above the top. A set with nothing lighter keeps its weight and reps.
    if (counted.some(set => hasLighter(set, step))) {
      plans.down = fill(counted.map((set, i) => {
        if (!hasLighter(set, step)) return keep(set);
        const weight = tidy(set.weight - step.value);
        const there = list.slice(1, settings.downMemory).map(session => session.sets[i]).find(other => other && near(other.weight, weight));
        return { weight, unit: set.unit, reps: Math.min(there ? there.reps : plan.bottom, plan.top) };
      }));
    } else plans.down = null;
    plans.up = step ? fill(counted.map(set => ({ weight: tidy(set.weight + step.value), unit: set.unit, reps: plan.bottom }))) : null;
    plans.backoff = backoff ? backoff.map(strip) : null;
    return plans;
  }

  // The limits (Coach Limits, "The limits" 1 to 4 and 7), checked on every plan before it is used.
  // name: the plan's name. easyCard: whether a step up ahead of the rule is allowed.
  function withinLimits(targets, name, last, plan, easyCard = false) {
    if (!Array.isArray(targets) || targets.length !== plan.sets) return false;
    const step = plan.step;
    return targets.every((target, i) => {
      const set = last.sets[i];
      if (!Number.isInteger(target.reps) || target.reps < 1) return false;
      if (!set) return true;   // a planned set with no match: the rules' own starting point
      if (target.unit !== set.unit) return false;   // a weight is changed in its own unit
      const diff = target.weight - set.weight;
      // Lighter by one step at most, except a back-off (about 10%, in whole steps).
      if (step && name !== 'backoff' && diff < -(step.value + slack)) return false;
      if (step) {
        if (Math.abs(diff / step.value - Math.round(diff / step.value)) > 1e-6) return false;   // whole steps from a logged weight
        if (target.weight < step.value - slack && set.weight >= step.value - slack) return false;   // never under one step
      } else if (!near(target.weight, set.weight)) return false;
      if (diff > (step ? step.value : 0) + slack) return false;   // never more than one step above
      if (diff > slack && target.reps > set.reps) return false;   // never more weight and more reps
      if (diff > slack && target.reps !== plan.bottom && name !== 'rule') return false;   // heavier: the bottom
      if (diff > slack && name === 'up' && !easyCard) return false;   // an early step up only on an easy card
      if (near(diff, 0) && (target.reps > set.reps + 1 || (target.reps > plan.top && target.reps > set.reps))) return false;
      if (diff < -slack && name === 'backoff' && target.reps !== Math.max(set.reps, plan.bottom)) return false;
      if (diff < -slack && name !== 'backoff' && target.reps > Math.max(plan.top, set.reps)) return false;
      return true;
    });
  }

  // ---------- the sentences ----------
  // Every line the coach can show, in plain text. A weight is always shown as a weight, never a percentage.
  // One per table row and per plan that changes a target. An unchanged target shows no coach line.
  const weights = targets => [...new Set(targets.map(target => target.weight + ' ' + target.unit))].join(' and ');
  const lines = {
    lowerYes: targets => 'One step lighter, as you asked: ' + weights(targets) + '. Reps as you last did them at that weight.',
    hold: targets => 'You went up and came back down twice lately, so this stays at ' + weights(targets) + ' for now.',
    stoppedEarly: () => 'You stopped with reps left on the short sets, so the same weight and one more rep.',
    shortDown: (targets, plan) => 'You finished under ' + plan.bottom + ' reps last time, so one step lighter: ' + weights(targets) + '.',
    stallDown: (targets, facts) => (facts.falling ? 'Your reps have fallen two sessions running'
      : 'No rep gained for ' + facts.flat + ' sessions, and your sets were all-out') + ', so one step lighter: ' + weights(targets) + '.',
    easyUp: targets => 'Every set had 3 or more reps left, so up one step early: ' + weights(targets) + '.',
    closeCall: (name, targets) => 'A close call. The AI coach picked one step ' + (name === 'up' ? 'up' : 'lighter') + ': ' + weights(targets) + '.',
    stall: targets => 'No rep gained lately. Same target, while you decide on the question below.',
    useRule: targets => 'Use the rule\'s target instead (' + targets.map(target => target.weight + ' ' + target.unit + ' × ' + target.reps).join(' · ') + ')',
    // The questions. name: the exercise's name, given by the page.
    raiseRange: (name, range) => 'You\'ve gone up and come back down on ' + name + '. Raise the top of the range to ' + range[1] + ' reps first?',
    raiseRangeBigStep: (name, range) => 'One step on ' + name + ' is a big jump. Raise the top of the range to ' + range[1] + ' reps first?',
    raiseRangeBodyweight: (name, range) => 'Every set of ' + name + ' reached the top of the range. Raise the top to ' + range[1] + ' reps?',
    swapUnder: name => 'Under your range two sessions running on ' + name + ', with nothing lighter to go to. Swap it?',
    swapFlat: name => 'No rep gained on ' + name + ' for a while, with nothing lighter to go to. Swap it?',
    swapAgain: name => 'Stuck again on ' + name + ' soon after a back-off. Swap it?',
  };

  // The rep range one wider (Coach Table, Suggestions).
  const widened = plan => [plan.bottom, Math.min(G.settings.mostReps,
    plan.top + (plan.top <= settings.widenAt ? settings.widenSmall : settings.widenLarge))];

  // ---------- the cards and their close calls (Coach Table, "The three cards", "Close calls") ----------
  // plans: the candidates. pick: the table's pick. other: the plan a close call is between. close: its reason.
  // Plans that fail the limits are left off. Gives { kind, plans, pick, close } with close null when not a close call.
  function card(kind, candidates, pick, other, close, last, plan) {
    const plans = {};
    for (const [name, targets] of Object.entries(candidates)) {
      if (targets && withinLimits(targets, name, last, plan, kind === 'easy')) plans[name] = targets;
    }
    if (!plans[pick]) pick = 'rule';
    const distinct = new Set(Object.values(plans).map(targets => JSON.stringify(targets))).size;
    // A close call needs both plans on the card with different numbers, and is never about a back-off.
    const isClose = Boolean(close) && pick !== 'backoff' && distinct >= 2 && plans[pick] && plans[other] && !samePlan(plans[pick], plans[other]);
    return { kind, plans, pick, close: isClose ? close : null, choices: distinct };
  }

  // How many sessions you've logged since a suggestion was declined, or Infinity when it never was.
  function since(list, workoutId) {
    if (!workoutId) return Infinity;
    const index = list.findIndex(session => session.workoutId === workoutId);
    return index < 0 ? Infinity : index;
  }

  // ---------- the table ----------
  // What the coach sets for one planned exercise, worked out fresh when you tap Start.
  // answers: { setAside, confirmed, oldWarmups (this exercise's), stallReset (this exercise's workout id),
  //            declined: { kind: workout id that was last time when you said Not now } }.
  // Gives { version, row, rules, facts, card, plan, targets, changed, reason, question }:
  //   row: the table row that decided (1 to 11). rules: nextTargets' result. card: null or as card().
  //   plan: the plan used ('rule' and so on). targets: the coach's targets. changed: whether they differ from the rule.
  //   reason: the one line shown with a changed target, or null. question: null or
  //   { kind: 'backoff' | 'swap' | 'raise-range', backoff?, range?, why, flat?, lastId }.
  function table({ workouts, exerciseId, plan: rawPlan, today, answers = {} }) {
    const plan = readPlan(rawPlan);
    const common = { workouts, exerciseId, plan: rawPlan, setAside: answers.setAside, confirmed: answers.confirmed, oldWarmups: answers.oldWarmups };
    const rules = G.nextTargets({ ...common, today });
    const ruleTargets = rules.targets.map(strip);
    const declined = answers.declined ?? {};
    const result = (row, extra = {}) => {
      const targets = extra.targets ?? ruleTargets;
      const changed = !samePlan(targets, ruleTargets);
      return { version: settings.version, exerciseId, row, rules, facts: null, card: null, plan: 'rule', question: null, reason: null,
        ...extra, targets, changed, ruleTargets };
    };
    // Rows 1 to 3: the rules already decide them (first time, a break, a changed range).
    if (rules.kind === 'first') return result(1);
    if (rules.kind === 'break') return result(2);
    if (rules.kind === 'new-range') return result(3);

    const { sessions: list } = G.sessions(common);
    const last = list[0];
    const count = G.stall({ ...common, resetAfter: answers.stallReset });
    const facts = factsOf(list, plan, count.flat);
    const plans = plansOf(list, plan, rules, count.backoff);
    const lastId = last.workoutId;
    const resting = kind => since(list, declined[kind]) < settings.restSessions;
    const canWiden = plan.top < G.settings.mostReps && !resting('raise-range');
    const at = (row, extra) => result(row, { facts, ...extra });

    // Row 4: your Yes to "Lower the weight next time?". One step lighter, with your reps there (the owner's answer
    // 4 of 2026-11-26), on every set that has something lighter.
    if (last.lowerNext === true) {
      if (rules.lowered && plans.down && withinLimits(plans.down, 'down', last, plan)) {
        return at(4, { plan: 'down', targets: plans.down, reason: lines.lowerYes(plans.down) });
      }
      return at(4);
    }
    // Row 5: your No. Every set repeats, as the rule says.
    if (last.lowerNext === false) return at(5);
    // Row 6: a late session, or the first session back. The rule's target, nothing lighter.
    if (facts.late || facts.back) return at(6);
    // Row 7: a bounce, and the rule says go up again. Hold, and ask about a wider range.
    // The hold is counted from the first session held, and the bounces from there too, so a bounce that leaves the
    // six-session window during the hold doesn't end it early.
    const held = list.findIndex(session => !atWeight(last, session) || session.sets.slice(0, plan.sets).some(set => set.reps < plan.top));
    const sessionsHeld = held < 0 ? list.length : held;
    // Only while the hold lasts: once it has run out, the bounces are the last six sessions' again.
    const bounced = Math.max(facts.bounce, sessionsHeld > 0 && sessionsHeld < settings.holdSessions ? bounces(list, sessionsHeld - 1, plan.step) : 0);
    if (bounced >= settings.bounceAt && rules.rule === 1 && canWiden) {
      const question = { kind: 'raise-range', range: widened(plan), why: 'bounce', lastId };
      if (sessionsHeld < settings.holdSessions) return at(7, { plan: 'same', targets: plans.same, reason: lines.hold(plans.same), question });
      return at(7, { question });
    }
    // Row 8: a set under the range, and no answer.
    if (facts.under) {
      if (facts.under.stoppedEarly) return at(8, { plan: 'rep', targets: plans.rep, reason: lines.stoppedEarly() });
      if (facts.nothingLighter) {
        return at(8, facts.under.again && !resting('swap') ? { question: { kind: 'swap', why: 'under', lastId } } : {});
      }
      const pick = facts.under.just && facts.under.first ? 'rule' : 'down';
      const close = facts.under.just && facts.under.first && facts.under.allOut ? ['down', 'all-out']
        : !facts.under.just && facts.under.first && facts.under.worst === 2 ? ['rule', 'missed by two'] : [null, null];
      const shortCard = card('short', { rule: plans.rule, down: plans.down }, pick, close[0], close[1], last, plan);
      return settleCard(at(8, { card: shortCard }), shortCard, plans, plan, facts, lastId);
    }
    // Row 9: flat 2 or more.
    if (facts.flat >= settings.stallAt) {
      if (facts.effort === 'reps-left') return at(9);
      if (facts.effort === 'not-rated' && facts.flat < settings.backoffAt) return at(9);
      if (facts.nothingLighter) {
        return at(9, facts.flat >= settings.backoffAt && !resting('swap') ? { question: { kind: 'swap', why: 'flat', lastId } } : {});
      }
      const step = plan.step.value;
      const backoffSteps = plans.backoff ? Math.round((last.sets[0].weight - plans.backoff[0].weight) / step) : 0;
      const recentBackoff = list.slice(0, settings.repeatWindow).some(session => session.backedOff);
      const W = heaviest(last);
      const window = list.slice(1, settings.repeatWindow);
      const cameOff = window.some((session, i) => heaviest(session) < W - slack && window.slice(i + 1).some(older => near(heaviest(older), W)));
      const offerBackoff = !recentBackoff && (facts.flat >= settings.backoffAt || (facts.flat === settings.stallAt && cameOff));
      const offerDown = facts.effort !== 'not-rated' && (facts.flat < settings.backoffAt || backoffSteps >= settings.downBackoffSteps);
      const candidates = { rule: plans.rule, down: offerDown ? plans.down : null, backoff: offerBackoff ? plans.backoff : null };
      const pick = candidates.backoff ? 'backoff' : (facts.effort === 'all-out' || facts.falling) && candidates.down ? 'down' : 'rule';
      // Close calls: the pick is rule, no back-off, not falling.
      const underTop = last.sets.slice(0, plan.sets).filter(set => set.reps < plan.top);
      const nearlyAllOut = facts.effort === 'hard' && underTop.filter(set => set.rir === 1).length === 1 && underTop.every(set => set.rir === 0 || set.rir === 1);
      const close = pick === 'rule' && !facts.falling && !candidates.backoff
        ? (nearlyAllOut ? ['down', 'nearly all-out'] : facts.fellOnce ? ['down', 'fell once'] : [null, null]) : [null, null];
      const stallCard = card('stall', candidates, pick, close[0], close[1], last, plan);
      // Within ten sessions of a back-off you accepted, the swap question is asked where the back-off would have been.
      const repeat = recentBackoff && (facts.flat >= settings.backoffAt || (facts.flat === settings.stallAt && cameOff)) && !resting('swap')
        ? { kind: 'swap', why: 'again', lastId } : null;
      return settleCard(at(9, { card: stallCard, question: repeat }), stallCard, plans, plan, facts, lastId, facts.flat);
    }
    // Row 10: easy.
    if (facts.easy) {
      const pick = facts.easy === 'lots' ? 'up' : 'rule';
      const ratings = last.sets.slice(0, plan.sets).map(set => set.rir);
      const close = facts.easy === 'lots' && Math.min(...ratings) === settings.lotsRating ? ['rule', 'lots left, barely']
        : facts.easy === 'some' && ratings.filter(rir => rir === 2).length === 1 && ratings.every(rir => rir >= 2) ? ['up', 'one set at 2'] : [null, null];
      const easyCard = card('easy', { rule: plans.rule, up: plans.up }, pick, close[0], close[1], last, plan);
      return settleCard(at(10, { card: easyCard }), easyCard, plans, plan, facts, lastId);
    }
    // Row 11: the rule. A step up that is a big jump asks about a wider range first, and so does a bodyweight
    // exercise with every set at the top.
    if (((rules.rule === 1 && facts.bigStep) || facts.bodyweightTop) && canWiden) {
      return at(11, { question: { kind: 'raise-range', range: widened(plan), why: facts.bodyweightTop ? 'bodyweight' : 'big-step', lastId } });
    }
    return at(11);
  }

  // Turns a card's pick into targets. A back-off pick is a question, not a target: until you say Yes, the target is
  // what the card picks without it (down when all-out or falling, otherwise the rule).
  function settleCard(base, decided, plans, plan, facts, lastId, flat) {
    let name = decided.pick;
    let question = base.question;
    if (name === 'backoff') {
      question = { kind: 'backoff', backoff: decided.plans.backoff, flat, lastId };
      name = (facts.effort === 'all-out' || facts.falling) && decided.plans.down ? 'down' : 'rule';
    }
    const targets = decided.plans[name] ?? plans.rule;
    const reason = samePlan(targets, plans.rule) ? null
      : name === 'down' ? (decided.kind === 'short' ? lines.shortDown(targets, plan) : lines.stallDown(targets, { ...facts, flat }))
      : name === 'up' ? lines.easyUp(targets) : null;
    return { ...base, plan: name, targets, changed: !samePlan(targets, plans.rule), reason, question };
  }

  // ---------- a close call settled by the AI coach (2026-12-17) ----------
  // closePick({ advice, sessions, plan }) gives the name of a plan on the card, or null (coach-ai.js savedPick). It is asked
  // only about a close call. Its word is turned back into the app's own numbers, which pass the limits once more; a back-off,
  // an unknown plan or a plan that fails leaves the table's pick. Without closePick, this is the table, as before.
  function advise(input) {
    const base = table(input);
    if (!base.card?.close || typeof input.closePick !== 'function') return base;
    const { sessions: list } = G.sessions({ workouts: input.workouts, exerciseId: input.exerciseId, plan: input.plan,
      setAside: input.answers?.setAside, confirmed: input.answers?.confirmed, oldWarmups: input.answers?.oldWarmups });
    let name = null;
    try { name = input.closePick({ advice: base, sessions: list, plan: input.plan }); } catch { /* the table's pick stands */ }
    return settleClose(base, name, list[0], input.plan);
  }
  // The four guards between a model's word and a target, on their own so the tests can reach each one: only a close call,
  // never a back-off, only a plan on the card, and the plan passes the limits again. Anything else: the table's pick.
  function settleClose(base, name, last, plan) {
    if (!base.card?.close) return base;
    if (typeof name !== 'string' || name === 'backoff' || name === base.plan || !Object.hasOwn(base.card.plans, name)) return base;
    const targets = base.card.plans[name];
    if (!withinLimits(targets, name, last, readPlan(plan), base.card.kind === 'easy')) return base;
    const changed = !samePlan(targets, base.ruleTargets);
    return { ...base, plan: name, targets, changed, reason: changed ? lines.closeCall(name, targets) : null, closeBy: 'ai' };
  }

  const api = { settings, advise, settleClose, factsOf, plansOf, withinLimits, lines, widened };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.workoutCoach = api;
})(typeof window === 'object' ? window : globalThis);
