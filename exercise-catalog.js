// Body-section grouping for muscle-group tags. The library sidebar and the workout
// logger's focus picker both use this, so the two lists can never drift apart.
window.exerciseTagSection = (() => {
  const bySection = {
    'upper-body': ['chest', 'front-delts', 'lats', 'rear-delts', 'side-delts', 'upper-back', 'upper-chest'],
    arms: ['biceps', 'forearms', 'triceps'],
    core: ['abs', 'obliques'],
  };
  const byMuscle = new Map(Object.entries(bySection).flatMap(([section, muscles]) => muscles.map(muscle => [muscle, section])));
  return tag => {
    const [facet, value] = tag.split(':');
    return facet === 'movement-action' ? 'movement-action' : byMuscle.get(value) ?? 'lower-body';
  };
})();

// How joint actions filter (2026-12-17). Each exercise is moving to one joint action, so the rules work for a library
// where some have several and for one where none does. Pure, used by library.js.
window.exerciseFilters = (() => {
  // Joint actions an exercise had before 2026-12-17. A saved link to one opens the nearest action still in the library.
  const retired = {
    'movement-action:spinal-flexion': 'movement-action:trunk-flexion',
    'movement-action:hip-external-rotation': 'movement-action:hip-abduction',
    'movement-action:forearm-supination': 'movement-action:elbow-flexion',
    'movement-action:forearm-pronation': 'movement-action:elbow-flexion',
  };
  const isAction = tag => tag.startsWith('movement-action:');
  // The tag a link means today. known: whether the library has a tag.
  const current = (tag, known) => !known(tag) && Object.hasOwn(retired, tag) ? retired[tag] : tag;
  // True when no exercise has more than one joint action. list: each exercise's tag keys.
  const oneAction = list => list.every(tags => [...tags].filter(isAction).length <= 1);
  // Whether an exercise's tags (a Set) pass the picked ones. Every filter has to match, except that when each exercise
  // has one joint action, two picked actions (an old bookmark) match either one: no exercise could match both.
  function matches(tags, picked, single) {
    const actions = picked.filter(isAction);
    if (!single || actions.length < 2) return picked.every(tag => tags.has(tag));
    return picked.every(tag => isAction(tag) || tags.has(tag)) && actions.some(tag => tags.has(tag));
  }
  return { isAction, current, oneAction, matches };
})();

window.loadExerciseCatalog = () => {
  if (!window.exerciseCatalogMarkup) throw new Error('Exercise library unavailable');
  const library = new DOMParser().parseFromString(window.exerciseCatalogMarkup, 'text/html');
  const exercises = [...library.querySelectorAll('.exercise-result')].flatMap(card => {
    const link = card.querySelector('.exercise-result-link');
    const image = card.querySelector('img');
    if (!link || !image) return [];
    // The muscle tags sit above the name and the joint action under it; here the joint action comes first, as always.
    const links = [...card.querySelectorAll('a[data-tag]')];
    const actionLinks = links.filter(tag => window.exerciseFilters.isAction(tag.dataset.tag));
    const tags = [...actionLinks, ...links.filter(tag => !actionLinks.includes(tag))].map(tag => ({
      key: tag.dataset.tag,
      label: tag.textContent.trim(),
      href: tag.getAttribute('href'),
      muscleRole: tag.dataset.muscleRole,
      ariaLabel: tag.getAttribute('aria-label'),
      section: window.exerciseTagSection(tag.dataset.tag),
    }));
    const primary = tags.filter(tag => tag.key.startsWith('muscle-group:') && tag.muscleRole !== 'secondary');
    return [{
      id: link.getAttribute('href').replace(/\.html$/, ''),
      name: link.textContent.replace(/[→›]/g, '').trim(),
      image: image.getAttribute('src'),
      muscles: primary.map(tag => tag.label).join(' · '),
      tags,
    }];
  });
  // Section order and headings come from the library sidebar itself.
  const sections = [...library.querySelectorAll('.library-filters [data-tag-group]')].map(list => ({
    id: list.dataset.tagGroup,
    label: library.getElementById(list.getAttribute('aria-labelledby'))?.textContent.trim() || list.dataset.tagGroup,
  }));
  return Object.assign(exercises, { sections });
};
