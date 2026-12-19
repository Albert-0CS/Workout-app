// The targets setup, one question a screen (2026-12-19, UX run U4): which screens there are and what holds you on one.
// The fields, their checks and the maths stay in nutrition-data.js (readSetup, calculateTargets); nutrition.js draws the
// screens. Pure, tested by tools/test-first-run.cjs.
(function (root) {
  'use strict';
  // Maintaining your weight has no pace to pick. goalGiven: the first run asked the goal a moment ago.
  const list = draft => ['sex', 'birthYear', 'height', 'weight', 'bodyFat', 'activity', ...(draft.goalGiven ? [] : ['goal']), ...(draft.goal === 'hold' ? [] : ['pace'])];
  const at = (draft, key) => Math.max(0, list(draft).indexOf(key));
  const move = (draft, key, by) => { const steps = list(draft); return steps[Math.min(steps.length - 1, Math.max(0, at(draft, key) + by))]; };
  const isLast = (draft, key) => at(draft, key) === list(draft).length - 1;
  // Only this screen's own message: the ones ahead have not been asked yet. errors: readSetup's.
  const errorsOn = (errors, key) => (errors[key] ? { [key]: errors[key] } : {});
  // The first screen with something to fix, or null.
  const firstWrong = (draft, errors) => list(draft).find(key => errors[key]) ?? null;
  const api = { list, at, move, isLast, errorsOn, firstWrong };
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.targetSteps = api;
})(typeof window === 'object' ? window : globalThis);
