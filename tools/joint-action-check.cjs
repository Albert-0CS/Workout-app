// What an exercise's joint action has to look like on its library card and its profile (2026-12-17). Used by
// verify-project.cjs for the project, and by test-joint-actions.cjs for what apply-joint-actions.cjs would write.
// tools/joint-actions.json says whether every exercise has exactly one ("oneEach"). The script sets it once that is so,
// and from then on a second joint action on an exercise fails the checks.
const assert = require('node:assert/strict');

const keyOf = label => `movement-action:${label.toLowerCase().replace(/[^a-z]+/g, '-')}`;
const listed = labels => labels.length < 2 ? labels.join('') : `${labels.slice(0, -1).join(', ')} and ${labels.at(-1)}`;

// The joint actions in the line right under the name. card: the markup is a library card, whose links are also the data.
function linesOf(markup, where, card) {
  const line = markup.match(/<\/h[12]>\s*<p class="joint-actions">([\s\S]*?)<\/p>/);
  assert.ok(line, `${where}: missing joint action under the name`);
  assert.equal(markup.split('class="joint-actions"').length, 2, `${where}: more than one joint-action line`);
  const links = [...line[1].matchAll(/<a ([^>]*)>([^<]*)<\/a>/g)].map(([, attributes, label]) => {
    const key = keyOf(label);
    const is = (name, value) => assert.equal(attributes.match(new RegExp(`(?:^| )${name}="([^"]*)"`))?.[1], value, `${where}: ${name} of the joint action ${label}`);
    is('href', `library.html?tag=${key}`);
    is('data-tag', card ? key : undefined);
    is('aria-label', `${label}, joint action`);
    return label;
  });
  assert.ok(links.length > 0, `${where}: no joint action`);
  return links;
}

// Throws when the exercise's card, profile and figure caption don't say the same joint action. Gives its joint actions.
function checkExercise({ id, card, profile, oneEach }) {
  const actions = linesOf(card, `the library card of ${id}`, true);
  assert.deepEqual(linesOf(profile, `${id}.html`, false), actions, `${id}: the profile and the library card have different joint actions`);
  const captions = [...profile.matchAll(/<figcaption class="movement-action">([^<]*)<\/figcaption>/g)].map(match => match[1]);
  assert.equal(captions.length, 1, `${id}.html: one caption on the movement figure`);
  // Some captions leave out a helper action until the exercise has one action. Then it is the same words.
  if (actions.length === 1) assert.equal(captions[0].toLowerCase(), listed(actions).toLowerCase(), `${id}.html: the figure's caption is its joint action`);
  if (oneEach) assert.equal(actions.length, 1, `${id}: an exercise has exactly one joint action, not ${actions.join(' + ')}`);
  return actions;
}

module.exports = { checkExercise, keyOf };
