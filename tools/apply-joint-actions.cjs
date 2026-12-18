// Applies the owner's approved table of joint actions and title fixes (planning/JOINT_ACTIONS_2026-12-17.md) to the
// exercise profiles, the library cards and the catalog.
//
//   node tools/apply-joint-actions.cjs            dry run: says what would change, writes nothing
//   node tools/apply-joint-actions.cjs --apply    writes the approved groups, then rebuilds the catalog and the stamp
//
// The table is the source. A group is applied only when its box is ticked ("- [x] Approved"). The box belongs to the
// heading above it; a "###" group without a box uses the one under its "#" part. Edit a row's Proposed cell to change
// one exercise, also after the script has run. Everything is worked out and checked before the first file is written,
// and nothing is written unless every exercise in the library has exactly one readable row. Running it twice is safe.
// Exercise ids and addresses never change: a title fix changes the words only, so saved workouts keep their exercise.
const fs = require('node:fs');
const path = require('node:path');
const { execFileSync } = require('node:child_process');

const tableFile = 'planning/JOINT_ACTIONS_2026-12-17.md';
const stateFile = 'tools/joint-actions.json';
const { keyOf } = require('./joint-action-check.cjs');
// Joint actions no exercise has any more once the table is applied. The owner may still go back to one.
const RETIRED = ['Hip External Rotation', 'Forearm Supination', 'Forearm Pronation'];
const escapeHtml = text => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// The table's groups: [{ title, approved, actions: [{ id, name, now: [], to }], titles: [{ id, from, to }] }]. Pure.
// Throws, with every line it can't read, so a row or a box is never passed over in silence.
function parseTable(markdown) {
  const groups = [];
  const unread = [];
  let part = { approved: false };
  let group = null;
  let columns = null;
  for (const [index, line] of markdown.split(/\r?\n/).entries()) {
    const bad = why => unread.push(`line ${index + 1}: ${why}: ${line.trim().slice(0, 80)}`);
    const heading = line.match(/^(#{1,3}) (.+)$/);
    if (heading) {
      columns = null;
      group = { title: heading[2], approved: heading[1] === '###' && part.approved, boxes: 0, actions: [], titles: [] };
      if (heading[1] !== '###') part = group;
      groups.push(group);
      continue;
    }
    if (/^\s*(?:[-*+]\s*)?\[[^\]]{0,3}\](?!\()|^\s*[-*+]\s*approved\b/i.test(line)) {
      const box = line.match(/^\s*[-*+]\s*\[([ xX])\]\s*approved\b/i);
      if (!box) bad('a box that can\'t be read, write "- [x] Approved"');
      else if (!group || group.boxes++) bad('a second box under one heading');
      else group.approved = box[1] !== ' ';
      continue;
    }
    if (!line.startsWith('|')) {
      if (/^\s+\|/.test(line)) bad('a table row with a space in front');
      columns = null;
      continue;
    }
    const cells = line.split('|').slice(1, -1).map(cell => cell.trim());
    if (!columns) {
      columns = cells;
      if (cells.some(cell => /^`[^`]+`$/.test(cell))) bad('a row with no table heading above it');
      continue;
    }
    if (cells.every(cell => /^:?-+:?$/.test(cell))) continue;
    const isAction = columns.includes('Proposed'), isTitle = columns.includes('New title');
    if (!isAction && !isTitle) {
      if (cells.some(cell => /^`[^`]+`$/.test(cell))) bad('a row in a table with no Proposed or New title column');
      continue;
    }
    const needed = isAction ? ['Exercise', 'Id', 'Now', 'Proposed'] : ['Id', 'Title now', 'New title'];
    if (needed.some(name => columns.filter(column => column === name).length !== 1)) { bad(`a row in a table without the columns ${needed.join(', ')}`); continue; }
    if (cells.length !== columns.length) { bad(`a row with ${cells.length} cells, not ${columns.length}`); continue; }
    const cell = name => cells[columns.indexOf(name)];
    const id = cell('Id').replace(/`/g, '');
    if (!id) { bad('a row without an id'); continue; }
    if (isAction) group?.actions.push({ id, name: cell('Exercise'), now: cell('Now').split(' + '), to: cell('Proposed') });
    else group?.titles.push({ id, from: cell('Title now'), to: cell('New title') });
  }
  if (unread.length) throw new Error(`Nothing was written. The table has ${unread.length} line(s) the script can't read:\n- ${unread.join('\n- ')}`);
  return groups.filter(item => item.actions.length || item.titles.length);
}

const actionLine = /<p class="joint-actions">([\s\S]*?)<\/p>/g;
function actionsOf(markup, where) {
  const lines = [...markup.matchAll(actionLine)];
  if (lines.length !== 1) throw new Error(`${where}: expected one joint-action line, found ${lines.length}`);
  return [...lines[0][1].matchAll(/<a [^>]*>([^<]+)<\/a>/g)].map(match => match[1].trim());
}
function withAction(markup, label, card) {
  const key = keyOf(label);
  return markup.replace(actionLine, () => `<p class="joint-actions"><a href="library.html?tag=${key}"${card ? ` data-tag="${key}"` : ''} aria-label="${label}, joint action">${label}</a></p>`);
}

// Works out every file's new text. Throws, with every problem listed, before anything is written.
// Gives { files: Map(file -> text), actions: [{ id, name, from, to }], titles, done, waiting }.
function plan(root, markdown) {
  const read = file => fs.readFileSync(path.join(root, file), 'utf8');
  const groups = parseTable(markdown);
  const library = read('library.html');
  const marker = '<li class="exercise-result">';
  const cards = library.split(marker);
  const at = new Map(cards.map((card, index) => [card.match(/class="exercise-result-link" href="([^"]+)\.html"/)?.[1], index]).filter(([id]) => id));
  const known = new Set(RETIRED);
  for (const [, label] of library.matchAll(/data-tag="movement-action:[^"]*"[^>]*>([^<]+)</g)) known.add(label.trim());
  const problems = [];
  const files = new Map();
  const page = file => files.get(file) ?? read(file);
  const result = { files, actions: [], titles: [], done: 0, waiting: [], groups };
  const seen = new Set();
  const check = (row, kind) => {
    if (!at.has(row.id)) { problems.push(`${row.id}: not in the library`); return false; }
    if (seen.has(kind + row.id)) { problems.push(`${row.id}: in the table twice`); return false; }
    seen.add(kind + row.id);
    return true;
  };
  const rows = new Set(groups.flatMap(group => group.actions.map(row => row.id)));
  const missing = [...at.keys()].filter(id => !rows.has(id));
  if (missing.length) problems.push(`${missing.length} exercise(s) in the library have no row in the table: ${missing.join(', ')}`);
  for (const group of groups) {
    const open = [];
    for (const row of group.actions) {
      if (!check(row, 'action ')) continue;
      if (!known.has(row.to)) { problems.push(`${row.id}: "${row.to}" is not a joint action the library knows`); continue; }
      const file = `${row.id}.html`;
      const now = actionsOf(page(file), file);
      const card = actionsOf(cards[at.get(row.id)], `the library card of ${row.id}`);
      if (now.join() !== card.join()) { problems.push(`${row.id}: its profile says ${now.join(' + ')} and its card ${card.join(' + ')}`); continue; }
      if (now.length === 1 && now[0] === row.to) { result.done++; continue; }
      // Several actions have to be the ones the table knows. A single one may be from an earlier run of this script.
      if (now.length > 1 && now.join() !== row.now.join()) { problems.push(`${row.id}: the table says ${row.now.join(' + ')} now, the profile ${now.join(' + ')}`); continue; }
      if (!group.approved) { open.push(row); continue; }
      const captions = page(file).match(/<figcaption class="movement-action">[^<]*<\/figcaption>/g) ?? [];
      if (captions.length !== 1) { problems.push(`${row.id}: expected one figure caption, found ${captions.length}`); continue; }
      files.set(file, withAction(page(file), row.to, false).replace(captions[0], () => `<figcaption class="movement-action">${row.to}</figcaption>`));
      cards[at.get(row.id)] = withAction(cards[at.get(row.id)], row.to, true);
      result.actions.push({ id: row.id, name: row.name, from: now, to: row.to });
    }
    for (const row of group.titles) {
      if (!check(row, 'title ')) continue;
      const file = `${row.id}.html`;
      const from = escapeHtml(row.from), to = escapeHtml(row.to);
      const title = page(file).match(/<h1 id="exercise-name">([^<]*)<\/h1>/)?.[1];
      if (!row.to) { problems.push(`${row.id}: no new title`); continue; }
      if (title === to) { result.done++; continue; }
      if (title !== from) { problems.push(`${row.id}: the table says the title is "${row.from}", the profile "${title}"`); continue; }
      if ([...at.values()].some(index => cards[index].includes(`>${to}&nbsp;`))) { problems.push(`${row.id}: another exercise is already called ${row.to}`); continue; }
      if (!group.approved) { open.push(row); continue; }
      files.set(file, page(file).replaceAll(from, () => to));
      cards[at.get(row.id)] = cards[at.get(row.id)].replaceAll(from, () => to);
      // equipment.js lists equipment by name: the new name joins the old one, which stays for anything that still says it.
      const equipment = page('equipment.js');
      const listed = [`'${row.from}'`, `"${row.from}"`].find(text => equipment.includes(text));
      if (!listed) { problems.push(`${row.id}: equipment.js does not list ${row.from}`); continue; }
      if (/['"\\]/.test(row.to)) { problems.push(`${row.id}: a title can't have quotes`); continue; }
      files.set('equipment.js', equipment.replace(listed, () => `${listed}, '${row.to}'`));
      // Two test files look exercises up by the title on their page. Their own made-up exercises keep their names.
      for (const test of ['tools/test-logger-extras.cjs', 'tools/test-offline.cjs']) {
        const text = page(test).split('\n').map(line => line.includes('S.labels(') ? line : line.replaceAll(row.from, () => row.to)).join('\n');
        if (text !== page(test)) files.set(test, text);
      }
      result.titles.push({ id: row.id, from: row.from, to: row.to });
    }
    if (open.length) result.waiting.push({ title: group.title, count: open.length });
  }
  if (problems.length) throw new Error(`Nothing was written. ${problems.length} problem(s):\n- ${problems.join('\n- ')}`);
  const nextLibrary = cards.join(marker);
  if (nextLibrary !== library) {
    files.set('library.html', nextLibrary);
    files.set('exercise-catalog-data.js', require('./build-exercise-catalog.cjs')(nextLibrary));
  }
  const ids = html => [...html.matchAll(/class="exercise-result-link" href="([^"]+)"/g)].map(match => match[1]).join();
  if (ids(nextLibrary) !== ids(library)) throw new Error('Nothing was written: an exercise id would change');
  // From the first time every exercise has one joint action, the project's checks hold it there.
  if (!JSON.parse(read(stateFile)).oneEach && [...at.values()].every(index => actionsOf(cards[index], 'a card').length === 1)) files.set(stateFile, '{ "oneEach": true }\n');
  return result;
}

module.exports = { parseTable, plan, tableFile, stateFile };

if (require.main === module) {
  const root = path.resolve(__dirname, '..');
  const apply = process.argv.includes('--apply');
  try {
    if (!fs.existsSync(path.join(root, tableFile))) throw new Error(`Nothing was written. There is no ${tableFile}`);
    const result = plan(root, fs.readFileSync(path.join(root, tableFile), 'utf8'));
    for (const change of result.actions) console.log(`${change.name}: ${change.from.join(' + ')} -> ${change.to}`);
    for (const change of result.titles) console.log(`Title: ${change.from} -> ${change.to} (${change.id})`);
    console.log(`\n${result.actions.length} joint actions and ${result.titles.length} titles ${apply ? 'changed' : 'would change'} in ${result.files.size} files${result.files.size ? ' (and the two the stamp writes)' : ''}. ${result.done} rows already match.`);
    for (const group of result.waiting) console.log(`Not approved yet: ${group.title}, ${group.count} row(s)`);
    if (!apply) console.log('Dry run: nothing was written. Add --apply to write it.');
    else if (result.files.size) {
      for (const [file, text] of result.files) fs.writeFileSync(path.join(root, file), text);
      execFileSync(process.execPath, [path.join(__dirname, 'stamp-offline.cjs')], { stdio: 'inherit' });
      console.log('Now run node tools/verify-project.cjs and look at a few pages.');
    }
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
