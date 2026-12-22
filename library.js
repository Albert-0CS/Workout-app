const breadcrumb = document.querySelector('.library-path');
const pathList = breadcrumb.querySelector('ol');
const filters = document.querySelector('.library-filters');
const resultCount = document.querySelector('.result-count');
const filtersToggle = document.querySelector('.filters-toggle');
const clearFilters = document.querySelector('.clear-filters');
const discovery = document.querySelector('.library-discovery');
const search = document.getElementById('library-search');
const equipment = document.getElementById('library-equipment');
const equipmentLabels = window.workoutEquipment?.labels ?? {};
const results = document.querySelector('.library-results');
const mobileLayout = window.matchMedia('(max-width: 650px)');
let filtersExpanded = false;
let renderedPath = null;
// The empty state (P7, 2026-12-09): a line that says why and one button that shows every exercise again.
const emptyState = document.querySelector('.library-empty');
const emptyText = emptyState.querySelector('.library-empty-text');
const emptyReset = emptyState.querySelector('.library-empty-reset');
const defaultEmptyMessage = emptyText.textContent;
const tagLabels = new Map();
const sidebarTags = new Set();
const filterButtons = [];
const deltGroups = new Set(['front-delts', 'rear-delts', 'side-delts']);
const filterLists = new Map(
  [...filters.querySelectorAll('[data-tag-group]')].map(list => [list.dataset.tagGroup, list])
);

function sidebarTag(tag) {
  return tag.replace(/^(?:secondary-)?muscle-group:/, 'any-muscle-group:');
}

// Section membership is shared with the workout logger (exercise-catalog.js). If that script
// failed to load, filters still work, with every muscle listed under the first section.
const tagGroup = tag => window.exerciseTagSection?.(tag) ??
  (tag.startsWith('movement-action:') ? 'movement-action' : 'lower-body');

// The search itself, nicknames included, is exercise-search.js, shared with the logger's add-exercise picker.
// If that file failed to load, a plain search stands in: every typed word inside the name, file name, equipment or a tag.
const plainWords = text => String(text ?? '').toLowerCase().normalize('NFKD').replace(/\p{Mark}/gu, '').match(/[a-z0-9]+/g) ?? [];
const finder = window.exerciseSearch ?? {
  words: plainWords,
  labels: ({ name, id, equipment, tags = [] }) => [name, id, equipment, ...tags].filter(Boolean).map(text => plainWords(text).join('')),
  matches: (text, labels) => plainWords(text).every(word => labels.some(label => label.includes(word))),
};

// How joint actions filter and which old ones have a new name: exercise-catalog.js, shared with the logger.
// If that file failed to load, every filter has to match, as before.
const rules = window.exerciseFilters ?? {
  isAction: tag => tag.startsWith('movement-action:'),
  current: tag => tag,
  oneAction: () => false,
  matches: (tags, picked) => picked.every(tag => tags.has(tag)),
};

const exercises = [...document.querySelectorAll('.exercise-result')].map(card => {
  const tags = new Set();
  const link = card.querySelector('.exercise-result-link');
  const name = link.textContent.replace(/›/g, '').trim();
  const kind = window.workoutEquipment?.of(name);
  const searchLabels = [];
  for (const link of card.querySelectorAll('[data-tag]')) {
    const { tag, muscleRole } = link.dataset;
    const [facet, value] = tag.split(':');
    const filterFacet = muscleRole === 'secondary' ? 'secondary-muscle-group' : facet;
    const filterTag = `${filterFacet}:${value}`;
    const label = link.textContent.trim();
    searchLabels.push(label);
    const browseTag = sidebarTag(tag);
    link.classList.add(`${tagGroup(tag)}-tags`);
    tagLabels.set(tag, label);
    tagLabels.set(filterTag, label);
    tagLabels.set(browseTag, label);
    sidebarTags.add(browseTag);
    tags.add(filterTag);
    tags.add(browseTag);
    if (facet === 'muscle-group' && deltGroups.has(value)) {
      // Older shoulder links still match the combined delt groups.
      tags.add(`${filterFacet}:shoulders`);
      tags.add('any-muscle-group:shoulders');
      tagLabels.set(`${filterFacet}:shoulders`, 'Delts');
      tagLabels.set('any-muscle-group:shoulders', 'Delts');
    }
  }
  // Each label is kept separate so a single word can also match across a hyphen, as in pullup.
  const labels = finder.labels({ name, id: link.getAttribute('href').replace(/\.html$/, ''), equipment: equipmentLabels[kind], tags: searchLabels });
  return { card, tags, kind, searchLabels: labels };
});

// Each exercise has one joint action (after the table of 2026-12-17 is applied), so picking another one swaps it.
const singleAction = rules.oneAction(exercises.map(exercise => exercise.tags));

// In-page anchors such as the skip link's #main-content are not filter paths.
const filterPath = () => (location.hash.includes(':') || location.hash === '#all' ? location.hash.slice(1) : '');

function activeTags() {
  const path = filterPath() || new URLSearchParams(location.search).get('tag') || '';
  const aliases = { back: 'lats', traps: 'upper-back', rhomboids: 'upper-back', 'spinal-erectors': 'lower-back' };
  const tags = path.split('/').map(tag => rules.current(tag, known => tagLabels.has(known)).replace(
    /^((?:(?:any|secondary)-)?muscle-group:)(traps|rhomboids|back|spinal-erectors)$/,
    (_, facet, muscle) => facet + aliases[muscle]
  ));
  return [...new Set(tags.filter(tag => tagLabels.has(tag)))];
}

function toggleTag(tags, tag) {
  if (tags.some(active => sidebarTag(active) === tag)) return tags.filter(active => sidebarTag(active) !== tag);
  const kept = singleAction && rules.isAction(tag) ? tags.filter(active => !rules.isAction(active)) : tags;
  return [...kept, tag];
}

function filterHash(tags) {
  return tags.length ? `#${tags.join('/')}` : '#all';
}

const sortedTags = [...sidebarTags].sort((a, b) => tagLabels.get(a).localeCompare(tagLabels.get(b)));
for (const tag of sortedTags) {
  const item = document.createElement('li');
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = tagLabels.get(tag);
  button.addEventListener('click', () => {
    location.hash = filterHash(toggleTag(activeTags(), tag));
  });
  filterButtons.push({ tag, button });
  item.append(button);
  filterLists.get(tagGroup(tag)).append(item);
}

function renderPath(tags) {
  const path = tags.join('/');
  if (path === renderedPath) return;
  renderedPath = path;
  const focusWasInPath = pathList.contains(document.activeElement);
  breadcrumb.hidden = !tags.length;
  if (breadcrumb.hidden) {
    pathList.replaceChildren();
    if (focusWasInPath) search.focus({ preventScroll: true });
    return;
  }
  // Two joint actions from an old bookmark match either one, so the second reads "or Hip Extension".
  const either = (tag, index) => singleAction && rules.isAction(tag) && tags.slice(0, index).some(rules.isAction);
  const labels = ['All exercises', ...tags.map((tag, index) => (either(tag, index) ? 'or ' : '') + tagLabels.get(tag))];
  const steps = labels.map((label, index) => {
    const item = document.createElement('li');
    if (index > 0) {
      const divider = document.createElement('span');
      divider.className = 'path-divider';
      divider.setAttribute('aria-hidden', 'true');
      divider.textContent = '→';
      item.append(divider);
    }

    const current = index === tags.length;
    const step = document.createElement(current ? 'span' : 'a');
    step.textContent = label;
    if (current) {
      step.setAttribute('aria-current', 'location');
      step.tabIndex = -1;
    } else {
      step.href = filterHash(tags.slice(0, index));
    }
    item.append(step);
    return item;
  });
  pathList.replaceChildren(...steps);
  if (focusWasInPath) pathList.querySelector('[aria-current]').focus({ preventScroll: true });
}

function renderLibrary() {
  const tags = activeTags();
  const words = finder.words(search.value);
  const kind = equipment.value;
  const filtered = tags.length || words.length || kind;
  const focusedCard = document.activeElement?.closest('.exercise-result');
  renderPath(tags);

  const selected = new Set(tags.map(sidebarTag));
  for (const { tag, button } of filterButtons) {
    button.setAttribute('aria-pressed', String(selected.has(tag)));
  }

  let matches = 0;
  for (const exercise of exercises) {
    exercise.card.hidden = Boolean((kind && exercise.kind !== kind) ||
      !rules.matches(exercise.tags, tags, singleAction) ||
      !finder.matches(search.value, exercise.searchLabels));
    if (!exercise.card.hidden) matches++;
  }
  if (focusedCard?.hidden) search.focus({ preventScroll: true });
  const count = filtered ? `${matches} of ${exercises.length} exercises` : `${matches} exercises`;
  if (resultCount.textContent !== count) resultCount.textContent = count;
  clearFilters.hidden = !filtered && !search.value;
  filtersToggle.textContent = tags.length ? `Filters (${tags.length})` : 'Filter exercises';
  const singleMuscle = tags.length === 1 && tags[0].startsWith('muscle-group:') && !words.length && !kind;
  let emptyMessage = defaultEmptyMessage;
  if (singleMuscle) emptyMessage = `No exercises in the library primarily target ${tagLabels.get(tags[0]).toLowerCase()} yet.`;
  else if (words.length || kind) emptyMessage = 'No exercises match. Try another search or remove a filter.';
  if (emptyText.textContent !== emptyMessage) emptyText.textContent = emptyMessage;
  emptyState.hidden = matches > 0;
}

for (const [kind, label] of Object.entries(equipmentLabels)) equipment.add(new Option(label, kind));
equipment.closest('[data-library-equipment]').hidden = equipment.options.length === 1;

function readLocation() {
  const params = new URLSearchParams(location.search);
  const kind = params.get('equipment');
  search.value = params.get('q') ?? '';
  equipment.value = Object.hasOwn(equipmentLabels, kind) ? kind : '';
  glideLibrary();
}
// Another choice of exercises: the cards that stay glide to their new place, new ones grow in, the rest go (pageMotion).
let shownOnce = false;
function glideLibrary() {
  if (shownOnce && window.pageMotion) pageMotion.shift(document.querySelector('.library-layout, .library') ?? results, renderLibrary, { items: '.exercise-result', key: node => node, pop: true });
  else renderLibrary();
  shownOnce = true;
}

function writeLocation(changes, { replace = false, clearTags = false } = {}) {
  const url = new URL(location.href);
  for (const [key, value] of Object.entries(changes)) {
    if (value) url.searchParams.set(key, value);
    else url.searchParams.delete(key);
  }
  if (clearTags && filterPath()) url.hash = '';
  if (url.href !== location.href) {
    if (replace) history.replaceState(history.state, '', url);
    else history.pushState(history.state, '', url);
  }
}

// Update the bookmark as the user types without adding every keystroke to the Back history.
search.addEventListener('input', () => {
  writeLocation({ q: search.value.trim() }, { replace: true });
  glideLibrary();
});
equipment.addEventListener('change', () => {
  writeLocation({ equipment: equipment.value });
  glideLibrary();
});
discovery.addEventListener('submit', event => event.preventDefault());
// A card's muscle or joint action filters this page in place, as the filters do; the address is the link's own.
results.addEventListener('click', event => {
  const link = event.target.closest('a[data-tag]');
  if (!link || event.metaKey || event.ctrlKey || event.shiftKey || event.button) return;
  event.preventDefault();
  if (link.href !== location.href) history.pushState(null, '', link.href);
  readLocation();
  window.scrollTo(0, 0);
});
// The Library tab, on the Library: every exercise again.
window.addEventListener('tab-again', event => {
  event.preventDefault();
  if (!activeTags().length && !search.value && !equipment.value) return;
  writeLocation({ q: '', equipment: '', tag: '' }, { clearTags: true });
  readLocation();
});

const showResults = document.createElement('button');
showResults.type = 'button';
showResults.className = 'button library-show-results';
showResults.textContent = 'View results';
filters.append(showResults);

function renderFilterPanel() {
  const focusWasInPanel = filters.contains(document.activeElement);
  filtersToggle.hidden = !mobileLayout.matches;
  filtersToggle.setAttribute('aria-expanded', String(filtersExpanded));
  filters.hidden = mobileLayout.matches && !filtersExpanded;
  showResults.hidden = !mobileLayout.matches;
  if (filters.hidden && focusWasInPanel) filtersToggle.focus({ preventScroll: true });
}
filtersToggle.addEventListener('click', () => {
  filtersExpanded = !filtersExpanded;
  foldFilters();
});
// The filters open and close by their height, and the exercises under them glide.
function foldFilters() {
  const layout = filters.parentElement;
  if (window.pageMotion) pageMotion.shift(layout, renderFilterPanel, { items: ':scope > *' }); else renderFilterPanel();
}
showResults.addEventListener('click', () => {
  filtersExpanded = false;
  results.focus({ preventScroll: true });
  foldFilters();
  results.scrollIntoView({ block: 'start' });
});
clearFilters.addEventListener('click', () => {
  const focus = mobileLayout.matches && !search.value ? filtersToggle : search;
  focus.focus({ preventScroll: true });
  writeLocation({ q: '', equipment: '', tag: '' }, { clearTags: true });
  readLocation();
});
// Show all exercises: the same as Clear all, with focus on the search box, so typing again is one step.
emptyReset.addEventListener('click', () => {
  search.focus({ preventScroll: true });
  writeLocation({ q: '', equipment: '', tag: '' }, { clearTags: true });
  readLocation();
});
// The page's hash holds the filter path, so the skip link moves focus without changing it.
document.querySelector('.skip-link').addEventListener('click', event => {
  event.preventDefault();
  document.getElementById('main-content').focus();
});
mobileLayout.addEventListener('change', renderFilterPanel);
window.addEventListener('popstate', readLocation);
window.addEventListener('hashchange', readLocation);
document.querySelector('.library-controls').hidden = false;
renderFilterPanel();
readLocation();
