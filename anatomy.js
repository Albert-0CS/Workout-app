(() => {
  let active = null;
  let pinned = false;
  const musclesByButton = new Map();

  function muscleAt(event, button) {
    const original = musclesByButton.get(button);
    if (!original || !button.dataset.hitCenter || event.pointerType !== 'touch') return original;

    // Expanded phone targets can overlap. Pick the closest marked muscle.
    const candidates = document.elementsFromPoint(event.clientX, event.clientY);
    let closest = original;
    let bestDistance = Infinity;
    for (const candidate of candidates) {
      const muscle = musclesByButton.get(candidate);
      if (!muscle || muscle.diagram !== original.diagram || !candidate.dataset.hitCenter) continue;

      const [x, y] = candidate.dataset.hitCenter.split(',').map(Number);
      const bounds = muscle.diagram.getBoundingClientRect();
      const dx = bounds.left + bounds.width * x / 100 - event.clientX;
      const dy = bounds.top + bounds.height * y / 100 - event.clientY;
      const distance = dx * dx + dy * dy;
      if (distance >= bestDistance) continue;
      closest = muscle;
      bestDistance = distance;
    }
    return closest;
  }

  function showMuscle(next, pin = false) {
    if (active && active !== next) {
      active.button.removeAttribute('data-active');
      (active.named ?? active.button).setAttribute('aria-pressed', 'false');
      active.tooltip.hidden = true;
    }

    active = next;
    pinned = pin;
    if (!active) return;

    const { button, tooltip } = active;
    button.setAttribute('data-active', '');
    // A tap on a muscle's second area shows the state on its first, named button, which is what a screen reader reads.
    (active.named ?? button).setAttribute('aria-pressed', String(pinned));
    tooltip.querySelector('strong').textContent = button.dataset.muscle;
    tooltip.querySelector('span').textContent = button.dataset.role;
    const description = tooltip.querySelector('.muscle-tooltip-description');
    if (description) description.textContent = button.dataset.muscleDescription ?? '';
    tooltip.dataset.role = button.dataset.role;
    tooltip.style.setProperty('--tip-y', getComputedStyle(button).getPropertyValue('--tip-y'));
    tooltip.hidden = false;
    window.pageMotion?.pop(tooltip);
  }

  for (const diagram of document.querySelectorAll('.anatomy-art')) {
    const tooltip = diagram.querySelector('.muscle-tooltip');
    const named = new Map();
    for (const button of diagram.querySelectorAll('.muscle-hit')) {
      const muscle = { button, diagram, tooltip };
      // A muscle drawn in two places (both legs, say) keeps both areas for touch and mouse, but keyboard and
      // screen-reader users meet it once, as on the rotating figure.
      const name = button.dataset.muscle + '|' + button.dataset.role;
      if (named.has(name)) {
        button.tabIndex = -1;
        button.setAttribute('aria-hidden', 'true');
        muscle.named = named.get(name);
      } else named.set(name, button);
      musclesByButton.set(button, muscle);

      button.addEventListener('pointerenter', event => {
        if (event.pointerType !== 'touch' && active !== muscle) showMuscle(muscle);
      });
      button.addEventListener('pointerleave', () => {
        if (active === muscle && !pinned && !button.matches(':focus-visible')) showMuscle(null);
      });
      button.addEventListener('focus', () => {
        if (button.matches(':focus-visible') && active !== muscle) showMuscle(muscle);
      });
      button.addEventListener('blur', () => {
        if (active === muscle && !pinned && !button.matches(':hover')) showMuscle(null);
      });
      button.addEventListener('click', event => {
        const next = muscleAt(event, button);
        if (active === next && pinned) showMuscle(null);
        else showMuscle(next, true);
      });
    }
  }

  document.addEventListener('pointerdown', event => {
    if (active && muscleAt(event, event.target.closest('.muscle-hit')) !== active) showMuscle(null);
  });
  document.addEventListener('keydown', event => {
    if (active && event.key === 'Escape') showMuscle(null);
  });
  document.addEventListener('anatomy:reset', () => showMuscle(null));
})();
