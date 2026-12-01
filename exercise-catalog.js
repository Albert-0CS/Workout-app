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

window.loadExerciseCatalog = () => {
  if (!window.exerciseCatalogMarkup) throw new Error('Exercise library unavailable');
  const library = new DOMParser().parseFromString(window.exerciseCatalogMarkup, 'text/html');
  const exercises = [...library.querySelectorAll('.exercise-result')].flatMap(card => {
    const link = card.querySelector('.exercise-result-link');
    const image = card.querySelector('img');
    if (!link || !image) return [];
    const tags = [...card.querySelectorAll('.exercise-tags a[data-tag]')].map(tag => ({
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
