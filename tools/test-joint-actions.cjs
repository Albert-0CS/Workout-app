// Tests for one joint action per exercise (2026-12-17): how joint actions filter and load (exercise-catalog.js), Add
// exercise's rows (workout-sheets.js), the search, the checks (joint-action-check.cjs) and the script that applies the
// owner's table (apply-joint-actions.cjs). They hold before and after the table is applied, and without the owner's
// planning file. Nothing here writes a file. Run: node tools/test-joint-actions.cjs
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const root = path.join(__dirname, '..');
const read = file => fs.readFileSync(path.join(root, file), 'utf8');
const sandbox = { window: {} };
vm.runInNewContext(read('exercise-catalog.js'), sandbox);
const F = sandbox.window.exerciseFilters;
const { create } = require('../workout-sheets.js');
const { parseTable, plan, tableFile, stateFile } = require('./apply-joint-actions.cjs');
const { checkExercise } = require('./joint-action-check.cjs');
const buildCatalog = require('./build-exercise-catalog.cjs');

let passed = 0;
const failures = [];
function test(name, run) {
  try { run(); passed++; } catch (error) { failures.push(`- ${name}: ${error.message}`); }
}
const knee = 'movement-action:knee-extension', hip = 'movement-action:hip-extension', quads = 'muscle-group:quads';

test('an old joint action opens the nearest one, and only when the library no longer has it', () => {
  assert.equal(F.current('movement-action:hip-external-rotation', () => false), 'movement-action:hip-abduction');
  assert.equal(F.current('movement-action:hip-external-rotation', () => true), 'movement-action:hip-external-rotation');
  assert.equal(F.current('movement-action:spinal-flexion', () => false), 'movement-action:trunk-flexion');
  assert.equal(F.current('constructor', () => false), 'constructor');
});
test('with several joint actions an exercise, every filter has to match, as before', () => {
  const squat = new Set([knee, hip, quads]), extension = new Set([knee, quads]);
  assert.equal(F.oneAction([squat, extension]), false);
  assert.ok(F.matches(squat, [knee, hip], false));
  assert.ok(!F.matches(extension, [knee, hip], false));
});
test('with one each, an old link with two joint actions matches either, and muscles still have to match', () => {
  const squat = new Set([knee, quads]), thrust = new Set([hip]);
  assert.equal(F.oneAction([squat, thrust]), true);
  assert.ok(F.matches(squat, [knee, hip], true) && F.matches(thrust, [knee, hip], true));
  assert.ok(!F.matches(thrust, [quads, knee, hip], true));
  assert.ok(!F.matches(squat, [hip], true) && F.matches(squat, [], true));
});

test('the four old joint actions open the action their exercise has now', () => {
  const gone = { 'spinal-flexion': 'trunk-flexion', 'hip-external-rotation': 'hip-abduction', 'forearm-supination': 'elbow-flexion', 'forearm-pronation': 'elbow-flexion' };
  for (const [from, to] of Object.entries(gone)) assert.equal(F.current(`movement-action:${from}`, () => false), `movement-action:${to}`);
});

// ---------- the catalog, Add exercise and the search, on the library as it is ----------
// Just enough of a page for exercise-catalog.js: its selectors, answered from the cards' own markup.
const library = read('library.html');
const cardsOf = html => html.split('<li class="exercise-result">').slice(1);
const cardFor = (html, id) => cardsOf(html).find(card => card.includes(`class="exercise-result-link" href="${id}.html"`));
const idOf = card => card.match(/class="exercise-result-link" href="([^"]+)\.html"/)[1];
const libraryIds = cardsOf(library).map(idOf);
const decode = text => text.replace(/<[^>]*>/g, '').replace(/&nbsp;/g, '\u00a0').replace(/&amp;/g, '&');
function node(attributes, text) {
  const value = name => attributes.match(new RegExp(`(?:^| )${name}="([^"]*)"`))?.[1];
  return { textContent: decode(text), getAttribute: name => value(name) ?? null, dataset: { tag: value('data-tag'), muscleRole: value('data-muscle-role') } };
}
const links = (html, wanted = () => true) => [...html.matchAll(/<a ([^>]*)>([\s\S]*?)<\/a>/g)].filter(match => wanted(match[1])).map(match => node(match[1], match[2]));
const cardNode = card => ({
  querySelector(selector) {
    if (selector === '.exercise-result-link') return links(card, text => text.includes('exercise-result-link'))[0];
    if (selector === 'img') return node(card.match(/<img ([^>]*)>/)[1], '');
    throw new Error('not in the test page: ' + selector);
  },
  querySelectorAll(selector) {
    const tagged = text => text.includes('data-tag=');
    if (selector === 'a[data-tag]') return links(card, tagged);
    if (selector === '.exercise-tags a[data-tag]') return links(card.match(/<ul class="exercise-tags"[^>]*>([\s\S]*?)<\/ul>/)[1], tagged);
    if (selector === '.joint-actions a[data-tag]') return links(card.match(/<p class="joint-actions">([\s\S]*?)<\/p>/)[1], tagged);
    throw new Error('not in the test page: ' + selector);
  },
});
function loadCatalog(html) {
  const page = { window: {}, DOMParser: class { parseFromString(text) { return { querySelectorAll: selector => selector === '.exercise-result' ? cardsOf(text).map(cardNode) : [], getElementById: () => null }; } } };
  vm.runInNewContext(read('exercise-catalog.js'), page);
  page.window.exerciseCatalogMarkup = html;
  return [...page.window.loadExerciseCatalog()];
}
const catalog = loadCatalog(library);
const isAction = tag => tag.key.startsWith('movement-action:');

test('the catalog has every exercise with its joint action first, then its muscles', () => {
  assert.deepEqual(catalog.map(exercise => exercise.id), libraryIds);
  for (const exercise of catalog) {
    const line = cardFor(library, exercise.id).match(/<p class="joint-actions">([\s\S]*?)<\/p>/)[1];
    const actions = [...line.matchAll(/data-tag="([^"]*)"/g)].map(match => match[1]);
    const keys = [...exercise.tags].map(tag => tag.key);
    assert.ok(actions.length > 0 && keys.length > actions.length, exercise.id);
    assert.deepEqual(keys.slice(0, actions.length), actions, exercise.id);
    assert.ok(keys.slice(actions.length).every(key => key.startsWith('muscle-group:')), exercise.id);
  }
});

// A stand-in for the page's element(): what was asked for, and its words.
const element = (name, properties = {}, ...children) => {
  const made = { name, ...properties, children, attributes: {}, listeners: {}, setAttribute: (key, value) => { made.attributes[key] = value; },
    addEventListener: (key, run) => { made.listeners[key] = run; }, append: (...more) => { made.children.push(...more); },
    replaceChildren: (...more) => { made.children = more; }, get lastElementChild() { return made.children.filter(child => child?.name).at(-1); } };
  return made;
};
const textOf = item => typeof item === 'string' ? item : item.children.map(textOf).join('');
const all = (item, wanted) => typeof item === 'string' ? [] : [...(wanted(item) ? [item] : []), ...item.children.flatMap(child => all(child, wanted))];

test('a row in Add exercise is one button: the name, the joint action in its own words, then the main muscles', () => {
  const results = element('div'), picked = [];
  create({ element }).drawPicker(results, { groups: [{ title: 'Exercise library', exercises: catalog }], empty: null }, exercise => picked.push(exercise.id));
  const rows = all(results, item => item.name === 'li');
  assert.equal(rows.length, libraryIds.length);
  rows.forEach((row, index) => {
    const exercise = catalog[index], buttons = all(row, item => ['button', 'a'].includes(item.name));
    assert.equal(buttons.length, 1, exercise.id);
    const words = [...exercise.tags].filter(isAction).map(tag => tag.label).join(' · ');
    assert.equal(all(row, item => item.className === 'picker-action').map(textOf).join(), words, exercise.id);
    assert.equal(textOf(row), exercise.name + words + ' · ' + exercise.muscles + '+', exercise.id);
    buttons[0].listeners.click({});
  });
  assert.deepEqual(picked, libraryIds);
});

const searchWindow = {};
new Function('window', read('exercise-search.js'))(searchWindow);
const S = searchWindow.exerciseSearch;
const search = (query, list) => list.filter(exercise => S.matches(query, S.labels({ name: exercise.name, id: exercise.id, tags: [...exercise.tags].map(tag => tag.label) }))).map(exercise => exercise.id);
test('typing a joint action finds its exercises, and an old one still finds the exercise that had it', () => {
  const having = catalog.filter(exercise => [...exercise.tags].some(tag => tag.key === knee)).map(exercise => exercise.id);
  assert.ok(having.length > 20);
  // All of them; the words may also sit apart in another exercise ("knee" is in Half-Kneeling).
  const found = new Set(search('knee extension', catalog));
  assert.ok(having.every(id => found.has(id)));
  // Without the old tags, as after the table is applied.
  const after = catalog.map(exercise => ({ ...exercise, tags: [...exercise.tags].filter(tag => !/supination|pronation|external-rotation/.test(tag.key)) }));
  for (const words of ['supination', 'pronation', 'forearm supination']) assert.deepEqual(search(words, after), ['dumbbell-zottman-curl'], words);
  assert.deepEqual(search('hip external rotation', after), ['clamshell']);
});

// ---------- the script, on a table made here from the library, so no test needs the owner's dated file ----------
const actionsNow = id => [...cardFor(library, id).match(/<p class="joint-actions">([\s\S]*?)<\/p>/)[1].matchAll(/<a [^>]*>([^<]+)</g)].map(match => match[1]);
const head = '| Exercise | Id | Now | Proposed |\n| --- | --- | --- | --- |';
const changed = { 'leg-press': 'Knee Flexion', 'hack-squat': 'Hip Adduction', clamshell: 'Hip External Rotation', 'cable-kickbacks': 'Knee Extension' };
const proposal = id => changed[id] ?? actionsNow(id)[0];
const rowOf = id => `| ${id} | \`${id}\` | ${actionsNow(id).join(' + ')} | ${proposal(id)} |`;
// Two groups, each with exercises to change.
const second = new Set(['clamshell', 'hack-squat', ...libraryIds.slice(120).filter(id => id !== 'leg-press')]);
const firstIds = libraryIds.filter(id => !second.has(id)), lastIds = [...second];
const titleRow = '| `leg-extension` | Leg Extension | Seated Leg Extension |';
const table = (boxes = 'xxx') => `# Changes\n\n### First\n\n- [${boxes[0]}] Approved\n\n${head}\n${firstIds.map(rowOf).join('\n')}\n\n### Last\n\n- [${boxes[1]}] Approved\n\n${head}\n${lastIds.map(rowOf).join('\n')}\n\n`
  + `### Titles\n\n- [${boxes[2]}] Approved\n\n| Id | Title now | New title |\n| --- | --- | --- |\n${titleRow}\n`;
const keysAllowed = new Set([...library.matchAll(/data-tag="(movement-action:[^"]*)"/g)].map(match => match[1]).concat('movement-action:hip-external-rotation'));

// What every applied table has to give: one whole, right joint action on each card and profile, and a matching catalog.
function checkApplied(result, proposed) {
  const next = result.files.get('library.html') ?? library;
  assert.deepEqual(cardsOf(next).map(idOf), libraryIds);
  for (const card of cardsOf(next)) {
    const id = idOf(card);
    assert.deepEqual(checkExercise({ id, card, profile: result.files.get(`${id}.html`) ?? read(`${id}.html`), oneEach: true }), [proposed(id)], id);
    assert.ok(keysAllowed.has(card.match(/<p class="joint-actions"><a [^>]*data-tag="([^"]*)"/)[1]), id);
  }
  assert.equal(result.files.get('exercise-catalog-data.js') ?? read('exercise-catalog-data.js'), buildCatalog(next));
  for (const exercise of loadCatalog(next)) assert.deepEqual([...exercise.tags].filter(isAction).map(tag => tag.label), [proposed(exercise.id)]);
  assert.deepEqual(JSON.parse(result.files.get(stateFile) ?? read(stateFile)), { oneEach: true });
  assert.equal(result.waiting.length, 0);
}

test('an approved table gives every card, profile and caption its one joint action', () => {
  const result = plan(root, table());
  checkApplied(result, proposal);
  for (const id of ['leg-press', 'hack-squat']) assert.ok(result.actions.some(change => change.id === id), id);
});
test('a title fix changes the page, the card and equipment.js, never the id', () => {
  const result = plan(root, table());
  const page = result.files.get('leg-extension.html');
  assert.match(page, /<title>Seated Leg Extension /);
  assert.match(page, /<h1 id="exercise-name">Seated Leg Extension<\/h1>/);
  assert.match(cardFor(result.files.get('library.html'), 'leg-extension'), /href="leg-extension\.html">Seated Leg Extension&nbsp;/);
  assert.ok(result.files.get('equipment.js').includes("'Leg Extension', 'Seated Leg Extension'"));
  const odd = plan(root, table().replace('Seated Leg Extension', () => 'Leg $& Extension'));
  assert.match(odd.files.get('leg-extension.html'), /<h1 id="exercise-name">Leg \$&amp; Extension<\/h1>/);
  assert.ok(odd.files.get('equipment.js').includes("'Leg Extension', 'Leg $& Extension'"));
});
test('a group is applied only when its box is ticked', () => {
  const none = plan(root, table('   '));
  assert.equal(none.files.size + none.actions.length + none.titles.length, 0);
  const one = plan(root, table(' x '));
  assert.ok(one.actions.length > 0 && one.actions.every(change => second.has(change.id)) && !one.titles.length);
  for (const box of ['- [X] Approved', '* [x] Approved', '  - [x] approved', '-[x] Approved']) {
    assert.equal(plan(root, table(' x ').replace('- [x] Approved', box)).actions.length, one.actions.length, box);
  }
  assert.equal(plan(root, table().replace(/\n/g, '\r\n')).actions.length, plan(root, table()).actions.length);
});
test('a second thought after the table was applied is allowed, old facts about several actions are not', () => {
  const single = lastIds.find(id => actionsNow(id).length === 1 && !changed[id]);
  const edited = table().replace(rowOf(single), `| x | \`${single}\` | Knee Extension + Hip Extension | Hip Adduction |`);
  assert.equal(plan(root, edited).actions.find(change => change.id === single).to, 'Hip Adduction');
  const several = libraryIds.find(id => actionsNow(id).length > 1);
  if (several) assert.throws(() => plan(root, table().replace(rowOf(several), rowOf(several).replace(actionsNow(several).join(' + '), 'Wrist Flexion'))), /the table says Wrist Flexion now/);
});
test('nothing is written when a row or a box can\'t be read', () => {
  const whole = table(), row = rowOf('leg-press'), other = rowOf('hack-squat');
  const refused = (name, edited, why) => {
    assert.notEqual(edited, whole, name);
    assert.throws(() => plan(root, edited), error => /^Nothing was written/.test(error.message) && why.test(error.message), name);
  };
  refused('a row with a space in front', whole.replace(row, ' ' + row), /space in front/);
  refused('a blank line inside a table', whole.replace(row, '\n' + row), /no table heading above it/);
  refused('words inside a table', whole.replace(row, 'a note\n' + row), /no table heading above it/);
  refused('Proposed renamed', whole.replace('| Now | Proposed |', '| Now | New |'), /no Proposed/);
  refused('Id renamed', whole.replace('| Exercise | Id | Now |', '| Exercise | Page | Now |'), /without the columns/);
  refused('the heading row deleted', whole.replace(head + '\n', ''), /no table heading/);
  refused('a row deleted', whole.replace(row + '\n', ''), /1 exercise\(s\) in the library have no row in the table: leg-press/);
  refused('a row twice', whole.replace(row, row + '\n' + row), /leg-press: in the table twice/);
  refused('a row twice, in two groups', whole.replace(other, other + '\n' + row), /leg-press: in the table twice/);
  refused('no last pipe', whole.replace(row, row.replace(/ \|$/, '')), /a row with 3 cells/);
  refused('one pipe too many', whole.replace(row, row + ' x |'), /a row with 5 cells/);
  refused('an empty id', whole.replace(row, row.replace('`leg-press`', '')), /a row without an id/);
  refused('a wrong id', whole.replace(row, row.replace('`leg-press`', '`leg-presses`')), /leg-presses: not in the library/);
  refused('a misspelled action', whole.replace(row, row.replace('Knee Flexion', 'Knee Flexon')), /"Knee Flexon" is not a joint action/);
  refused('an action in lower case', whole.replace(row, row.replace('Knee Flexion', 'knee flexion')), /is not a joint action/);
  refused('two actions', whole.replace(row, row.replace('Knee Flexion', 'Knee Flexion + Hip Flexion')), /is not a joint action/);
  refused('no action', whole.replace(row, row.replace('Knee Flexion', '')), /is not a joint action/);
  refused('a title row after a blank line', whole.replace(titleRow, '\n' + titleRow), /no table heading above it/);
  refused('New title renamed', whole.replace('| New title |', '| Title |'), /no Proposed or New title/);
  refused('a title that is taken', whole.replace('Seated Leg Extension', 'Leg Press'), /already called Leg Press/);
  refused('a title with quotes', whole.replace('Seated Leg Extension', 'Leg \'Extension\''), /can't have quotes/);
  refused('a box that can\'t be read', whole.replace('- [x] Approved', '- [yes] Approved'), /a box that can't be read/);
  refused('a heading deleted', whole.replace('### Last\n', ''), /a second box/);
  refused('an empty file', '', /have no row in the table/);
});
test('the checks stop a second joint action, a lost filter key and a caption that says something else', () => {
  const result = plan(root, table());
  const id = 'leg-press', card = cardFor(result.files.get('library.html'), id), profile = result.files.get(`${id}.html`);
  const check = (edited, oneEach = true) => () => checkExercise({ id, card, profile, oneEach, ...edited });
  check({})();
  assert.throws(check({ card: card.replace(/(class="joint-actions".*?) data-tag="[^"]*"/, '$1') }), /data-tag/);
  assert.throws(check({ card: card.replaceAll('knee-flexion', 'kneeflexion'), profile: profile.replaceAll('knee-flexion', 'kneeflexion') }), /href/);
  assert.throws(check({ profile: profile.replace('<figcaption class="movement-action">Knee Flexion', '<figcaption class="movement-action">Hip Extension') }), /caption/);
  const twice = text => text.replace(/<a [^>]*>Knee Flexion<\/a>/, found => found + ' ' + found.replaceAll('knee-flexion', 'hip-extension').replaceAll('Knee Flexion', 'Hip Extension'));
  check({ card: twice(card), profile: twice(profile) }, false)();
  assert.throws(check({ card: twice(card), profile: twice(profile) }), /exactly one joint action/);
});

// The owner's own table, only while it is here and not applied yet. After that, verify-project.cjs holds the result.
const waiting = fs.existsSync(path.join(root, tableFile)) && !JSON.parse(read(stateFile)).oneEach;
if (waiting) test('the owner\'s table has every exercise once and, all approved, gives each its one joint action', () => {
  const ticked = read(tableFile).replace(/^- \[[ xX]\] Approved/gm, '- [x] Approved');
  const rows = new Map(parseTable(ticked).flatMap(group => group.actions.map(row => [row.id, row.to])));
  assert.deepEqual([...rows.keys()].sort(), [...libraryIds].sort());
  checkApplied(plan(root, ticked), id => rows.get(id));
});

if (failures.length) {
  console.error(`FAIL: ${failures.length} joint action test(s)\n${failures.join('\n')}`);
  process.exitCode = 1;
} else console.log(`PASS: ${passed} joint action tests (filters, catalog, Add exercise, search, the checks and the script${waiting ? ', and the owner\'s table' : ''})`);
